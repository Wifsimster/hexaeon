import { along, ROPE, TAU, upright } from '../buildings.ts';
import { bar } from '../epochs.ts';
import { unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Les découvertes que seuls connaissent les peuples de la prairie, de la forêt et du marais, une par époque, en objets.
 *
 * Même méthode que les ordres (`orders.ts`) : on les voit d'abord grands comme un ongle, sur un bouton presque noir, d'un peu
 * haut. Chacun dit son époque par sa matière et son terrain par ce qui l'entoure : le blé, la mousse, l'eau verte.
 */

type Point = readonly [number, number];
type Line = readonly Point[];

const TURN = 0.62;
const front = (b: Builder, yaw: number, draw: () => void): Builder => b.turn(yaw - TURN, draw);

const CORD = '#f6e3b0';
const HEART = '#f3d09a';
const SOOT = '#3a2418';
const OCHRE = '#b8381a';
const GOLD = '#f2b84c';
const STEEL = '#cfd9de';
const MOSS = ['#7fa03e', '#a5c455'] as const;

// ------------------------------------------------------------ tailler

/** Une matière sans neige, dont la teinte ne varie presque pas. */
const dye = (b: Builder, color: string, vary = 0.02, glow: Glow = 0): Builder => b.use(color, { vary, glow, snow: 0 });

/** Une teinte tirée au sort autour de celle-ci, la même pour toute une pièce. */
const hue = (b: Builder, color: string, vary = 0.02): Vec3 => {
  const k = 1 + (b.random() - 0.5) * 2 * vary;
  const [x, y, z] = rgb(color);
  return [Math.min(255, x * k), Math.min(255, y * k), Math.min(255, z * k)];
};

/** Arrondit un contour : chaque coin est coupé, `times` fois. */
function soft(line: Line, times = 1): Line {
  if (times === 0) return line;
  const cut = line.flatMap(([x, y], k): Point[] => {
    const [u, v] = line[(k + 1) % line.length];
    return [[x * 0.75 + u * 0.25, y * 0.75 + v * 0.25], [x * 0.25 + u * 0.75, y * 0.25 + v * 0.75]];
  });
  return soft(cut, times - 1);
}

const turned = (a: Point, b: Point, c: Point): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

/** Un contour, même creux, en triangles. Il tourne à gauche, comme tous ceux d'ici. */
function ears(line: Line): Array<[number, number, number]> {
  const left = line.map((_, k) => k);
  const out: Array<[number, number, number]> = [];
  while (left.length > 2) {
    const n = left.length;
    const at = left.findIndex((_, k) => {
      const [i, j, l] = [left[(k + n - 1) % n], left[k], left[(k + 1) % n]];
      const [a, b, c] = [line[i], line[j], line[l]];
      if (turned(a, b, c) <= 1e-9) return false;
      return !left.some((q) => q !== i && q !== j && q !== l && turned(a, b, line[q]) > -1e-9 && turned(b, c, line[q]) > -1e-9 && turned(c, a, line[q]) > -1e-9);
    });
    const k = Math.max(0, at);
    if (at >= 0) out.push([left[(k + n - 1) % n], left[k], left[(k + 1) % n]]);
    left.splice(k, 1);
  }
  return out;
}

/** Le même contour, rentré de `by`. */
const inset = (line: Line, by: number): Line =>
  line.map(([x, y], k) => {
    const [a, c] = [line[(k + line.length - 1) % line.length], line[(k + 1) % line.length]];
    const side = (p: Point, q: Point): Point => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    };
    const [m, n] = [side(a, [x, y]), side([x, y], c)];
    const f = by / Math.max(0.35, 1 + m[0] * n[0] + m[1] * n[1]);
    return [x + (m[0] + n[0]) * f, y + (m[1] + n[1]) * f];
  });

/** Un aplat de peinture face à +z. */
function paint(b: Builder, line: Line, z: number, color: string, glow: Glow = 0): void {
  dye(b, color, 0, glow);
  const c = hue(b, color);
  for (const t of ears(line)) b.face(t.map((k): Vec3 => [line[k][0], line[k][1], z]), 1, c);
}

/** Une pièce découpée selon un contour, face à +z : ses arêtes rabattues prennent la lumière. */
function plate(b: Builder, line: Line, depth: number, color: string, o: { by?: number; edge?: string; side?: string; glow?: Glow } = {}): void {
  const { by = 0.022, edge = mix(color, '#fff4dc', 0.42), side = mix(color, '#6a3f20', 0.22), glow = 0 } = o;
  const z = depth / 2;
  const inner = inset(line, by);
  paint(b, inner, z, color, glow);
  const [rim, flank] = [hue(b, edge), hue(b, side)];
  const at = ([x, y]: Point, d: number): Vec3 => [x, y, d];
  line.forEach((p, k) => {
    const j = (k + 1) % line.length;
    b.face([at(p, z - by), at(line[j], z - by), at(inner[j], z), at(inner[k], z)], 1, rim);
    b.face([at(p, -z), at(line[j], -z), at(line[j], z - by), at(p, z - by)], 1, flank);
  });
  for (const t of ears(line)) b.face(t.map((k) => at(line[k], -z)).reverse(), 1, flank);
}

/** Une masse taillée à pans le long de y : rayon, hauteur, couleur de la bande qui y mène. */
function hewn(b: Builder, rows: ReadonlyArray<readonly [number, number, string]>, sides: number, o: { rough?: number; squash?: number; spin?: number } = {}): void {
  const { rough = 0.05, squash = 1, spin = 0 } = o;
  const luck = Array.from({ length: sides }, () => 1 + (b.random() - 0.5) * 2 * rough);
  const at = (k: number, s: number): Vec3 => {
    const a = spin + (s / sides) * TAU;
    const r = rows[k][0] * luck[s % sides];
    return [Math.sin(a) * r, rows[k][1], Math.cos(a) * r * squash];
  };
  for (let k = 1; k < rows.length; k++) {
    dye(b, rows[k][2], 0.045);
    for (let s = 0; s < sides; s++) {
      const quad = [at(k - 1, s), at(k - 1, s + 1), at(k, s + 1), at(k, s)];
      if (rows[k - 1][0] < 1e-4) quad.splice(0, 1);
      else if (rows[k][0] < 1e-4) quad.splice(2, 1);
      b.face(quad);
    }
  }
}

/** Une peinture qui épouse une surface courbe : recoupée en colonnes de `dx` et en rangs de `dy`, pour que chaque pan reste plat. */
function tattoo(b: Builder, line: Line, spot: (x: number, y: number) => Vec3, color: string, dx = 0.07, dy = 9): void {
  dye(b, color, 0);
  const c = hue(b, color);
  const cut = (poly: Line, axis: 0 | 1, at: number, keep: 1 | -1): Point[] => poly.flatMap((p, k): Point[] => {
    const q = poly[(k + 1) % poly.length];
    const [u, v] = [(p[axis] - at) * keep, (q[axis] - at) * keep];
    const f = u / (u - v);
    return [...(u >= 0 ? [p] : []), ...(u * v < 0 ? [[p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f] as Point] : [])];
  });
  for (const three of ears(line)) {
    const poly = three.map((k) => line[k]);
    const [xs, ys] = [poly.map((p) => p[0]), poly.map((p) => p[1])];
    for (let i = Math.floor(Math.min(...xs) / dx); i * dx < Math.max(...xs); i++) for (let j = Math.floor(Math.min(...ys) / dy); j * dy < Math.max(...ys); j++) {
      const cell = cut(cut(cut(cut(poly, 0, i * dx, 1), 0, (i + 1) * dx, -1), 1, j * dy, 1), 1, (j + 1) * dy, -1);
      if (cell.length > 2) b.face(cell.map(([x, y]) => spot(x, y)), 1, c);
    }
  }
}

// ------------------------------------------------------- tourner, lier

/** Une barre ronde aux bouts fermés. */
const rod = (b: Builder, from: Vec3, to: Vec3, r: number, n = 8, r1 = r): void => {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  upright(b, from, to, () => b.lathe([[0, 0], [r, 0], [r1, long], [0, long]], n));
};
const rod3 = (b: Builder, from: Vec3, to: Vec3, r: number, color: string, n = 8): void => rod(dye(b, color), from, to, r, n);
/** Un tube qui suit une ligne dressée dans le plan de l'image ; `flat` l'aplatit d'avant en arrière. */
const wire = (b: Builder, line: Line, r: number | readonly number[], n = 7, flat = 1): Builder =>
  b.pitch(-Math.PI / 2, () => b.size(1, flat, 1, () => b.tube(line.map(([x, y]): Vec3 => [x, 0, y]), r, n)));
/** Un cercle, ou un arc de `from` à `to`, dans le plan de l'image. */
const arc = (r: number, n: number, from = 0, to = TAU): Point[] => Array.from({ length: n + 1 }, (_, k): Point => { const a = from + ((to - from) * k) / n; return [Math.cos(a) * r, Math.sin(a) * r]; });
/** Un bourrelet autour de y : la moitié qui se voit d'un anneau. */
const bead = (b: Builder, r: number, t: number, n = 16): Builder => b.lathe([[r - t * 0.2, -t], [r + t * 0.85, 0], [r - t * 0.2, t]], n);

/** Une courbe souple qui passe par ces points, `n` pas entre deux. */
function curve(pts: readonly Vec3[], n = 4): Vec3[] {
  const out: Vec3[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [a, p, q, z] = [pts[Math.max(0, k - 1)], pts[k], pts[k + 1], pts[Math.min(pts.length - 1, k + 2)]];
    for (let i = 0; i < n; i++) {
      const f = i / n;
      out.push([0, 1, 2].map((c) => 0.5 * (2 * p[c] + (q[c] - a[c]) * f + (2 * a[c] - 5 * p[c] + 4 * q[c] - z[c]) * f * f + (3 * p[c] - a[c] - 3 * q[c] + z[c]) * f ** 3)) as unknown as Vec3);
    }
  }
  return [...out, pts[pts.length - 1]];
}
const cord = (b: Builder, path: readonly Vec3[], r: number, color = CORD): void => void dye(b, color, 0.04).tube(path, r, 6);

/** Quelques tours de lien autour de y. */
function wrap(b: Builder, y: number, r: number, turns: number, thick = 0.034, color = CORD): void {
  for (let k = 0; k < turns; k++) {
    dye(b, k % 2 ? mix(color, ROPE, 0.4) : color, 0.03);
    b.move(0, y + k * thick, 0, () => b.lathe([[r - thick * 0.25, 0], [r + thick * 0.3, thick * 0.5], [r - thick * 0.25, thick]], 9));
  }
}

/** Un manche épais, un peu tordu, écorcé, du pied vers le haut. */
function haft(b: Builder, long: number, r: number, color = '#c79a66'): void {
  dye(b, color, 0.03).tube([[0, 0, 0], [r * 0.25, long * 0.3, 0], [-r * 0.2, long * 0.65, 0], [0, long, 0]], [r * 1.18, r * 0.95, r * 0.95, r * 1.05], 9);
  dye(b, HEART, 0).move(0, long, 0, () => b.lathe([[r * 1.05, 0], [r * 0.8, r * 0.35], [0, r * 0.45]], 9));
  b.pitch(Math.PI, () => b.lathe([[r * 1.18, 0], [r * 0.8, r * 0.3], [0, r * 0.35]], 9));
}

/** Les cernes d'un bois coupé, à plat sur y = 0. */
function rings(b: Builder, r: number, bark: string, n = 11): void {
  const all: ReadonlyArray<readonly [number, number, string]> = [[r, r * 0.88, mix(bark, SOOT, 0.25)], [r * 0.88, r * 0.62, HEART], [r * 0.62, r * 0.5, '#d49a5c'], [r * 0.5, r * 0.26, HEART], [r * 0.26, 0, '#d49a5c']];
  for (const [r0, r1, c] of all) dye(b, c, 0).lathe([[r0, 0.002], [r1, 0.002]], n);
}

// ------------------------------------------------------------- planter

/** Un grain en losange, de `at` vers `dir`. */
const grain = (b: Builder, at: Vec3, dir: Vec3, long: number, r: number): void => {
  const d = unit(dir);
  upright(b, at, [at[0] + d[0], at[1] + d[1], at[2] + d[2]], () => b.lathe([[0, 0], [r, long * 0.42], [0, long]], 4, { smooth: false }));
};

/** Une longue feuille pliée sur sa nervure, qui part dans la direction `a`, monte puis retombe ; vue des deux côtés. */
function frond(b: Builder, at: Vec3, a: number, long: number, wide: number, rise: number, color: string, n = 5): void {
  const [x, z] = [Math.sin(a), Math.cos(a)];
  const spine = (f: number): Vec3 => [at[0] + x * long * f, at[1] + long * (rise * 2 * f - (rise * 1.1 + 0.35) * f * f), at[2] + z * long * f];
  const row = (k: number): readonly [Vec3, Vec3, Vec3] => {
    const f = k / n;
    const [p, w] = [spine(f), (wide / 2) * Math.sin(Math.PI * Math.min(1, 0.12 + f * 0.88)) ** 0.8];
    return [[p[0] - z * w, p[1] + w * 0.35, p[2] + x * w], p, [p[0] + z * w, p[1] + w * 0.35, p[2] - x * w]];
  };
  for (let k = 0; k < n; k++) {
    const [p, q] = [row(k), row(k + 1)];
    for (const s of [0, 1]) {
      const quad = [p[s], q[s], q[s + 1], p[s + 1]];
      dye(b, s ? color : mix(color, '#f4ffb0', 0.22), 0.02).face(quad).face([...quad].reverse(), 0.8);
    }
  }
}

/** Un épi : des grains en chevrons, sur les deux côtés et devant, et leurs barbes. */
function ear(b: Builder, foot: Vec3, dir: Vec3, long: number, r: number, o: { low?: string; high?: string; awn?: string; beard?: number; glow?: Glow; heart?: Glow } = {}): void {
  const { low = '#dd9a2e', high = '#ffd564', awn = '#ffe9a8', beard = 0.6, glow = 0, heart = glow } = o;
  const d = unit(dir);
  upright(b, foot, [foot[0] + d[0], foot[1] + d[1], foot[2] + d[2]], () => {
    const step = r * 0.95;
    const n = Math.max(2, Math.round(long / step) - 1);
    for (let k = 0; k <= n; k++) {
      const f = 1 - 0.45 * Math.abs((k / n) * 2 - 0.75) ** 1.8;
      const all: readonly Vec3[] = k === n ? [[0, 1, 0]] : ([[-0.62, 1, 0.1], [0.62, 1, 0.1], [0, 1, 0.6]] as const);
      all.forEach((way, s) => {
        const y = (k + (s === 1 ? 0.5 : s === 2 ? 0.25 : 0)) * step;
        const at: Vec3 = [way[0] * r * 0.3 * f, y, way[2] * r * 0.35 * f];
        dye(b, s === 2 ? high : mix(low, high, 0.25 + (0.55 * k) / n), 0.05, s === 2 ? heart : glow);
        grain(b, at, way, step * 2.1 * f, r * 0.44 * f);
        if (beard > 0 && s < 2) dye(b, awn, 0.03, glow).blade([at[0] + way[0] * r * f, y + step * 1.3 * f, at[2] + r * 0.2], [way[0] * 0.55, 1, 0.12], long * beard * (0.7 + 0.3 * f), r * 0.16, [0, 0.3, 1]);
      });
    }
  });
}

// ------------------------------------------------------------- prairie

/** Semences triées : le sac de peau ouvert, trois tas sur une pierre plate, l'épi d'où tout vient. */
const seeds = (): MeshData => {
  const b = new Builder(2101);
  front(b, -0.16, () => {
    b.move(-0.14, 0, -0.14, () => b.roll(0.05, () => {
      const hide = '#c98a50';
      dye(b, hide, 0.01).lathe([[0, 0], [0.27, 0], [0.37, 0.08], [0.41, 0.24], [0.37, 0.42], [0.28, 0.56], [0.27, 0.62]], 14, { rough: 0.035 });
      // Le poil clair du revers, roulé.
      dye(b, '#f7e6c4', 0.01).lathe([[0.27, 0.6], [0.37, 0.56], [0.41, 0.61], [0.38, 0.68], [0.3, 0.7], [0.27, 0.66]], 14, { rough: 0.03 });
      dye(b, '#d99a2c', 0.01).lathe([[0.29, 0.64], [0.2, 0.7], [0, 0.73]], 12);
      for (let k = 0; k < 20; k++) {
        const [a, f] = [k * 2.4, Math.sqrt((k + 0.5) / 20)];
        dye(b, k % 3 ? '#f6bf45' : '#ffdf8a', 0.05);
        grain(b, [Math.sin(a) * f * 0.25 - 0.02, 0.72 - f * f * 0.06, Math.cos(a) * f * 0.25], [Math.sin(a + 1), 0.35, Math.cos(a + 1)], 0.09, 0.03);
      }
      // La couture, et le lien dénoué qui pend.
      for (let k = 0; k < 5; k++) for (const s of [-1, 1]) {
        const [y, r] = [0.13 + k * 0.075, 0.42 - Math.abs(k - 1.3) * 0.013];
        const spot = (a: number, h: number): Vec3 => [Math.sin(a) * r, h, Math.cos(a) * r];
        cord(b, [spot(-0.62 - s * 0.08, y - 0.025), spot(-0.62, y), spot(-0.62 + s * 0.08, y + 0.025)], 0.011, '#fff0c6');
      }
      cord(b, Array.from({ length: 13 }, (_, k): Vec3 => { const a = -1.9 + k * 0.3; return [Math.sin(a) * 0.31, 0.535 - Math.max(0, k - 9) * 0.05, Math.cos(a) * 0.31 + Math.max(0, k - 9) * 0.03]; }), 0.022);
    }));
    // L'épi, planté dans le grain.
    dye(b, '#e0b850', 0).tube(curve([[-0.1, 0.6, -0.1], [-0.02, 0.76, -0.1], [0.1, 0.88, -0.08]], 3), 0.024, 6);
    ear(b, [0.08, 0.85, -0.09], [0.62, 1, 0.12], 0.58, 0.15, { low: '#ffbe45', high: '#ffe58c', beard: 0.4 });
    dye(b, '#e8c25c', 0).blade([-0.06, 0.72, -0.1], [-0.75, 1, 0.3], 0.42, 0.1, [0.3, 0.6, 0.8], 1, 0, 0.1);
    // La pierre plate et ses trois tas.
    b.move(0.05, 0.035, 0.4, () => b.pitch(-Math.PI / 2, () => plate(b, soft([[-0.58, -0.12], [-0.3, -0.24], [0.28, -0.25], [0.58, -0.1], [0.55, 0.14], [0.2, 0.22], [-0.34, 0.2]]), 0.07, '#bdb8ae', { edge: '#e4dfd2', side: '#98928a' })));
    const heaps: ReadonlyArray<readonly [number, number, string, string]> = [[-0.32, 0.4, '#a5301c', '#dc5a38'], [0.04, 0.48, '#eadba6', '#fffbe0'], [0.4, 0.38, '#5b7d2a', '#a2cb4a']];
    for (const [x, z, low, high] of heaps) b.move(x, 0.07, z, () => {
      dye(b, low, 0).lathe([[0.17, 0], [0.09, 0.09], [0, 0.14]], 9);
      for (let k = 0; k < 19; k++) {
        const [a, f] = [k * 2.4, Math.sqrt((k + 0.3) / 19)];
        dye(b, k % 3 ? mix(low, high, 0.6) : high, 0.06);
        grain(b, [Math.sin(a) * f * 0.16 - 0.02, 0.15 * (1 - f) + 0.005, Math.cos(a) * f * 0.16], [Math.sin(a + 1.2), 0.25, Math.cos(a + 1.2)], 0.085, 0.032);
      }
    });
  });
  return b.build(0.45);
};

/** Le rayon d'une poterie à cette hauteur. */
const girth = (pot: readonly Point[], y: number): number => {
  const k = Math.max(1, pot.findIndex((p, i) => i > 0 && p[1] >= y));
  const [[r0, y0], [r1, y1]] = [pot[k - 1], pot[k]];
  return r0 + (r1 - r0) * (y1 > y0 ? (y - y0) / (y1 - y0) : 0);
};
/** Une bande peinte autour d'une poterie. */
const stripe = (b: Builder, pot: readonly Point[], y0: number, y1: number, color: string, n = 18): void =>
  void dye(b, color, 0).lathe([y0, ...pot.map((p) => p[1]).filter((y) => y > y0 + 1e-3 && y < y1 - 1e-3), y1].map((y): Point => [girth(pot, y) + 0.005, y]), n);

/** Jarres scellées : le blé de l'an prochain, sous la cire. */
const jars = (): MeshData => {
  const b = new Builder(2102);
  const wax = '#d8321f';
  /** Le bouchon de cire, ses coulures, et le lien qui le tient. */
  const seal = (r: number, y: number, drips: readonly Point[]): void => {
    dye(b, wax, 0).lathe([[r * 0.9, y - 0.05], [r * 1.16, y - 0.035], [r * 1.18, y + 0.02], [r * 0.95, y + 0.07], [r * 0.45, y + 0.095], [0, y + 0.1]], 16);
    for (const [a, long] of drips) {
      const at = (h: number, q = 1.1): Vec3 => [Math.sin(a) * r * q, y - h, Math.cos(a) * r * q];
      dye(b, wax, 0).tube([at(0), at(long * 0.6, 1.08), at(long * 0.9, 1.05), at(long, 1.04), at(long + 0.025, 1.03)], [0.036, 0.024, 0.033, 0.03, 0.002], 6);
    }
    // L'empreinte d'un sceau : une roue.
    dye(b, '#ff8466', 0).move(0, y + 0.092, 0, () => b.lathe([[r * 0.5, 0], [r * 0.46, 0.018], [r * 0.34, 0.018], [r * 0.3, 0]], 12));
  };
  front(b, -0.1, () => {
    // La grande, noire et rouge.
    b.move(-0.2, 0, -0.14, () => {
      const pot: Line = [[0.15, 0], [0.2, 0.05], [0.32, 0.3], [0.355, 0.5], [0.31, 0.68], [0.17, 0.82], [0.145, 0.92], [0.18, 0.98]];
      dye(b, '#d5743c', 0.01).lathe([[0, 0], ...pot], 18);
      stripe(b, pot, 0.05, 0.12, SOOT);
      stripe(b, pot, 0.33, 0.37, SOOT);
      stripe(b, pot, 0.37, 0.56, '#ffe6b4');
      stripe(b, pot, 0.56, 0.6, SOOT);
      stripe(b, pot, 0.74, 0.78, SOOT);
      const at = (a: number, y: number, up: number): Vec3 => [Math.sin(a) * (girth(pot, y) + up), y, Math.cos(a) * (girth(pot, y) + up)];
      dye(b, OCHRE, 0);
      for (let k = 0; k < 12; k++) {
        const [a, w] = [(k / 12) * TAU, TAU / 24];
        b.face([at(a - w, 0.372, 0.014), at(a, 0.372, 0.018), at(a, 0.5, 0.014), at(a - w * 0.32, 0.5, 0.014)]).face([at(a, 0.372, 0.018), at(a + w, 0.372, 0.014), at(a + w * 0.32, 0.5, 0.014), at(a, 0.5, 0.014)]);
        b.face([at(a - w * 0.32, 0.5, 0.014), at(a + w * 0.32, 0.5, 0.014), at(a, 0.553, 0.012)]);
      }
      for (const s of [-1, 1]) dye(b, '#c2612f', 0).tube([[s * 0.15, 0.9, 0], [s * 0.27, 0.92, 0], [s * 0.35, 0.82, 0], [s * 0.31, 0.68, 0]], [0.034, 0.036, 0.036, 0.04], 7);
      seal(0.18, 0.98, [[0.35, 0.17], [-0.55, 0.1], [1.2, 0.12]]);
      dye(b, CORD, 0.02);
      for (const y of [0.845, 0.885]) b.move(0, y, 0, () => bead(b, 0.165, 0.024));
    });
    // La petite, claire, où court un cheval.
    b.move(0.3, 0, 0.2, () => {
      const pot: Line = [[0.16, 0], [0.24, 0.07], [0.3, 0.22], [0.29, 0.36], [0.2, 0.47], [0.16, 0.53], [0.18, 0.58]];
      dye(b, '#f3dfb6', 0.01).lathe([[0, 0], ...pot], 18);
      stripe(b, pot, 0.03, 0.08, OCHRE);
      stripe(b, pot, 0.415, 0.445, OCHRE);
      const horse: Line = [[-0.17, 0.02], [-0.14, 0.06], [-0.11, 0.0], [-0.1, -0.11], [-0.075, -0.11], [-0.07, -0.02], [0.03, -0.01], [0.05, -0.11], [0.075, -0.11], [0.085, 0.01], [0.13, 0.09], [0.18, 0.07], [0.19, 0.1], [0.14, 0.16], [0.12, 0.185], [0.11, 0.155], [0.05, 0.09], [-0.1, 0.09], [-0.15, 0.09]];
      tattoo(b, horse, (x, y) => { const h = 0.245 + y * 0.92; const r = girth(pot, h) + 0.012; const a = x * 3.4 - 0.12; return [Math.sin(a) * r, h, Math.cos(a) * r]; }, '#8e2f16', 0.075, 0.12);
      seal(0.18, 0.58, [[-0.3, 0.13], [0.75, 0.09]]);
      dye(b, CORD, 0.02).move(0, 0.505, 0, () => bead(b, 0.178, 0.026));
      // Le nœud, et son bout qui traîne.
      b.move(0.09, 0.5, 0.17, () => b.ball(0.052, 0.044, 0.044, { detail: 0 }));
      cord(b, curve([[0.1, 0.5, 0.18], [0.2, 0.4, 0.27], [0.27, 0.22, 0.26], [0.28, 0.06, 0.27], [0.18, 0.025, 0.37], [0.0, 0.025, 0.4], [-0.16, 0.025, 0.34], [-0.26, 0.025, 0.4]], 2), 0.024);
    });
    // La paille où elles sont calées.
    b.move(-0.2, 0.05, -0.14, () => {
      dye(b, '#dba548', 0).lathe([[0.35, -0.05], [0.33, 0.03], [0.24, 0.05], [0.12, 0]], 14);
      for (let k = 0; k < 26; k++) {
        const a = -2.2 + (k / 25) * 4.4;
        dye(b, k % 3 ? '#f4d68a' : '#e8b858', 0.05).blade([Math.sin(a) * 0.27, 0.03 + (k % 2) * 0.03, Math.cos(a) * 0.27], [Math.sin(a) + Math.cos(a) * (k % 2 ? 1.1 : -1.1), k % 4 ? 0.02 : 0.4, Math.cos(a) - Math.sin(a) * (k % 2 ? 1.1 : -1.1)], 0.24, 0.05, [0, 1, 0.4], 1, 0, 0.05);
      }
    });
  });
  return b.build(0.45);
};

/** Étriers : deux arches de fer au bout de leurs étrivières, sous un coin de selle. */
const stirrup = (): MeshData => {
  const b = new Builder(2103);
  const [seat, dark, wool] = ['#b4602c', '#7f3f1c', '#f6ead2'];
  front(b, -0.2, () => {
    // La selle, de flanc : le pommeau à droite, le troussequin à gauche.
    b.move(0, 0, -0.16, () => {
      const top = (q: number): number => 1.0 + 0.26 * Math.max(0, q) ** 3 + 0.2 * Math.max(0, -q) ** 2.4;
      const spot = (q: number, v: number, lift = 0): Vec3 => {
        const a = v * 1.75;
        const w = 0.2 + 0.05 * Math.cos(q * 2) + lift;
        return [q * (0.5 + lift * 0.6), top(q) + lift - (1 - Math.cos(a)) * 0.19 - Math.max(0, v - 0.6) * 0.42, Math.sin(Math.min(a, Math.PI / 2)) * w];
      };
      // Le tapis de laine, dessous, et ses mèches.
      const rug = (q: number, v: number): Vec3 => { const p = spot(q, v); return [p[0] * 1.16, p[1] - 0.05 - Math.max(0, v - 0.5) * 0.2, p[2] * 0.96]; };
      const cloth = (at: (q: number, v: number) => Vec3, nu: number, vs: readonly number[], color: (j: number) => string): void => {
        for (let i = 0; i < nu; i++) for (let j = 1; j < vs.length; j++) {
          const [q0, q1] = [-1 + (2 * i) / nu, -1 + (2 * (i + 1)) / nu];
          dye(b, color(j), 0.015).face([at(q0, vs[j]), at(q1, vs[j]), at(q1, vs[j - 1]), at(q0, vs[j - 1])]);
        }
      };
      cloth(rug, 8, [-1, -0.5, 0, 0.5, 0.8, 1], (j) => (j === 5 ? '#e9b949' : '#2f7f78'));
      for (let k = 0; k < 13; k++) {
        const [p, q] = [rug(-1 + (2 * k) / 13, 1), rug(-1 + (2 * (k + 1)) / 13, 1)];
        dye(b, k % 2 ? wool : '#ecd9b0', 0).face([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.11, p[2] + 0.02], q]);
      }
      cloth(spot, 10, [-0.9, -0.5, -0.2, 0.2, 0.5, 0.75, 1], (j) => (j > 5 ? dark : j > 4 ? mix(seat, dark, 0.35) : seat));
      // Les deux arçons, bordés, et leurs clous.
      for (const s of [-1, 1]) {
        dye(b, '#e3a268', 0).tube(Array.from({ length: 9 }, (_, k): Vec3 => spot(s, -0.9 + k * 0.2, 0.012)), 0.036, 7);
        for (let k = 0; k < 4; k++) { const p = spot(s * 0.86, 0.1 + k * 0.24, 0.012); dye(b, GOLD, 0).move(p[0], p[1], p[2], () => b.ball(0.022, 0.022, 0.022, { detail: 0 })); }
      }
      dye(b, GOLD, 0).move(0.53, 1.29, 0, () => b.ball(0.065, 0.06, 0.065));
    });
    // Les étrivières et les étriers.
    for (const [x, y, z, yaw, lean] of [[-0.27, 0.1, 0.1, 0.35, 0.05], [0.27, 0, 0.14, -0.3, -0.04]] as const) {
      b.move(x, y, z, () => b.roll(lean, () => {
        for (const s of [-1, 1]) b.move(0, 0.66, s * 0.018, () => plate(b, [[-0.052, -0.23], [0.052, -0.23], [0.052, 0.26], [-0.052, 0.26]], 0.024, s > 0 ? '#c8753a' : dark, { by: 0.01, edge: '#eab27c' }));
        // La boucle.
        b.move(0, 0.72, 0.042, () => {
          dye(b, GOLD, 0);
          wire(b, [[-0.075, -0.055], [0.075, -0.055], [0.075, 0.055], [-0.075, 0.055], [-0.075, -0.055]], 0.017, 5);
          b.move(0, 0, 0.012, () => b.box(0.018, 0.1, 0.018, { bevel: 0, middle: true }));
        });
        for (const h of [0.54, 0.59]) paint(b, [[-0.011, h - 0.011], [0.011, h - 0.011], [0.011, h + 0.011], [-0.011, h + 0.011]], 0.0305, SOOT);
        b.turn(yaw, () => {
          // L'œil, l'arche et la large planche.
          dye(b, '#aab6bd', 0).move(0, 0.41, 0, () => b.box(0.15, 0.07, 0.075, { bevel: 0.016 }));
          dye(b, STEEL, 0);
          const half: Point[] = [[0.205, 0.05], [0.222, 0.12], [0.205, 0.21], [0.16, 0.3], [0.09, 0.37], [0, 0.4]];
          wire(b, [...half, ...half.slice(0, 5).reverse().map(([p, q]): Point => [-p, q])], [0.034, 0.032, 0.03, 0.03, 0.033, 0.04, 0.033, 0.03, 0.03, 0.032, 0.034], 8, 1.5);
          b.move(0, 0.045, 0, () => b.pitch(-Math.PI / 2, () => plate(b, soft([[-0.25, -0.05], [-0.15, -0.105], [0.15, -0.105], [0.25, -0.05], [0.25, 0.05], [0.15, 0.105], [-0.15, 0.105], [-0.25, 0.05]]), 0.05, '#b3c0c7', { by: 0.014, edge: '#eef5f7', side: '#7f8d96' })));
          for (const q of [-0.1, 0, 0.1]) dye(b, '#6d7b84', 0).move(q, 0.071, 0, () => b.box(0.03, 0.006, 0.12, { bevel: 0 }));
        });
      }));
    }
  });
  return b.build(0.45);
};

/** Moissonneuse : le moulinet couche les blés sur la lame, l'andain attend devant. */
const reaper = (): MeshData => {
  const b = new Builder(2104);
  const [red, pale, wood, iron] = ['#d63a24', '#f0c88c', '#c98d4e', '#4d5a60'];
  front(b, 0.62, () => b.move(-0.02, 0, -0.1, () => {
    // Les deux flancs, en proue de bateau.
    for (const x of [-0.42, 0.44]) b.move(x, 0, 0, () => b.turn(-Math.PI / 2, () => plate(b, [[-0.36, 0.07], [0.3, 0.05], [0.56, 0.1], [0.36, 0.24], [0.1, 0.3], [-0.36, 0.34]], 0.05, red, { by: 0.014, edge: '#ff8f6c', side: '#9c2415' })));
    // Le tablier de planches, et la barre de coupe.
    for (let k = 0; k < 5; k++) dye(b, k % 2 ? wood : pale, 0.03).move(0.01, 0.1, -0.28 + k * 0.115, () => b.box(0.82, 0.035, 0.105, { bevel: 0.01 }));
    dye(b, iron, 0).move(0.01, 0.09, 0.28, () => b.box(0.84, 0.05, 0.06, { bevel: 0.01 }));
    for (let k = 0; k < 9; k++) b.move(-0.35 + k * 0.09, 0.125, 0.3, () => b.pitch(-Math.PI / 2, () => b.pitch(Math.PI, () => paint(b, [[0.036, 0], [-0.036, 0], [0, 0.13]].map(([x, y]): Point => [x, y]).reverse(), 0, '#dfe8ec'))));
    for (let k = 0; k < 9; k++) dye(b, '#e6eef1', 0.03).face([[-0.386 + k * 0.09, 0.125, 0.3], [-0.314 + k * 0.09, 0.125, 0.3], [-0.35 + k * 0.09, 0.11, 0.43]]);
    // Le moulinet : cinq ailes de bois entre deux étoiles rouges.
    b.move(0, 0.68, 0.12, () => {
      const r = 0.38;
      rod3(b, [-0.5, 0, 0], [0.5, 0, 0], 0.03, iron);
      for (let k = 0; k < 5; k++) b.pitch((k / 5) * TAU + 0.35, () => {
        for (const x of [-0.36, 0.38]) dye(b, red, 0.02).move(x, 0, 0, () => b.box(0.035, r, 0.05, { bevel: 0 }));
        dye(b, pale, 0.03).move(0.01, r, 0, () => b.box(0.88, 0.03, 0.12, { bevel: 0.01 }));
      });
      for (const x of [-0.38, 0.4]) b.move(x, 0, 0, () => b.roll(Math.PI / 2, () => b.move(0, -0.03, 0, () => dye(b, GOLD, 0).cylinder(0.07, 0.07, 0.06, 10))));
    });
    for (const x of [-0.45, 0.47]) { dye(b, red, 0); bar(b, [x, 0.28, -0.24], [x, 0.7, 0.12], 0.05, 0.05, [1, 0, 0], 0.012); }
    // La grande roue de fonte, du côté de l'œil.
    b.move(-0.56, 0.27, -0.14, () => b.turn(-Math.PI / 2, () => {
      b.pitch(Math.PI / 2, () => {
        dye(b, '#e8b23c', 0).lathe([[0.2, -0.04], [0.255, -0.045], [0.255, 0.045], [0.2, 0.04], [0.2, -0.04]], 18);
        dye(b, '#5b686e', 0).lathe([[0.25, -0.05], [0.275, -0.05], [0.275, 0.05], [0.25, 0.05]], 18);
        dye(b, '#e8b23c', 0).lathe([[0, -0.06], [0.06, -0.06], [0.05, 0.075], [0, 0.08]], 10);
      });
      for (let k = 0; k < 8; k++) b.roll((k / 8) * TAU, () => dye(b, '#f3c65a', 0.02).box(0.032, 0.21, 0.03, { bevel: 0 }));
    }));
    // Le siège de fer au bout de son ressort.
    dye(b, iron, 0).tube(curve([[-0.2, 0.12, -0.3], [-0.2, 0.42, -0.36], [-0.2, 0.56, -0.5]], 3), 0.022, 5);
    b.move(-0.2, 0.57, -0.5, () => { dye(b, red, 0).lathe([[0, -0.03], [0.1, -0.01], [0.15, 0.05], [0.13, 0.05], [0.08, 0.015], [0, 0]], 12); });
    // L'andain, couché devant.
    for (let k = 0; k < 7; k++) {
      const [x, y, z] = [-0.34 + (k % 4) * 0.19 + (k > 3 ? 0.1 : 0), 0.04 + (k > 3 ? 0.07 : 0), 0.66 + (k % 2) * 0.06];
      const way: Vec3 = [-1, 0.12 + (k % 3) * 0.05, 0.25 - (k % 3) * 0.2];
      dye(b, k % 2 ? '#f0cc72' : '#d9a94c', 0.03).tube([[x + 0.32, y - 0.02, z - way[2] * 0.3], [x, y + 0.02, z]], 0.018, 4);
      ear(b, [x, y + 0.02, z], way, 0.26, 0.08, { beard: 0.4, low: '#f2ae38', high: '#ffdc78' });
    }
  }));
  return b.build(0.45);
};

/** Engrais : le sac éventré, ses granulés bleus, et ce qu'ils font d'une pousse. */
const fertilizer = (): MeshData => {
  const b = new Builder(2105);
  const [kraft, light, green] = ['#d69c58', '#f8d9a6', '#2e9c8c'];
  const blue = ['#2f86d8', '#58b2f2', '#a5dcff'] as const;
  const bead3 = (at: Vec3, k: number): void => { dye(b, blue[k % 3], 0.05).move(...at, () => b.turn(k, () => b.lathe([[0, -0.034], [0.037, 0], [0, 0.034]], 5, { smooth: false }))); };
  front(b, -0.2, () => {
    b.move(-0.06, 0, -0.1, () => b.roll(0.05, () => {
      // Un sac de papier : deux faces bombées, pincées sur les côtés, plissées, les coins du bas en oreilles.
      const cols = [-1, -0.8, -0.58, -0.3, 0, 0.3, 0.58, 0.8, 1];
      const ys = [0, 0.07, 0.25, 0.46, 0.64, 0.78];
      const half = [0.4, 0.35, 0.37, 0.35, 0.36, 0.38];
      const deep = [0.1, 0.2, 0.24, 0.21, 0.19, 0.2];
      const spot = (i: number, j: number, s: number): Vec3 => {
        const q = cols[i];
        const crease = i % 8 ? Math.sin(i * 2.3 + j * 1.9) * 0.014 : 0;
        return [q * half[j], ys[j], s * (deep[j] * (1 - Math.abs(q) ** 2.6) + crease)];
      };
      const tone = [kraft, green, '#fff3da', kraft, kraft, '#fff3da', green, kraft];
      const gash = (i: number, j: number): boolean => (i === 5 && (j === 2 || j === 3)) || (i === 6 && j === 2);
      for (let j = 1; j < ys.length; j++) for (let i = 0; i < 8; i++) for (const s of [1, -1]) {
        if (s > 0 && gash(i, j)) continue;
        const quad = [spot(i, j - 1, s), spot(i + 1, j - 1, s), spot(i + 1, j, s), spot(i, j, s)];
        dye(b, tone[i], 0.035).face(s > 0 ? quad : quad.reverse());
      }
      // La déchirure : le papier s'y retourne, les granulés en sortent.
      const lip: readonly Vec3[] = [spot(5, 1, 1), spot(6, 1, 1), spot(7, 1, 1), spot(7, 2, 1), spot(6, 2, 1), spot(6, 3, 1), spot(5, 3, 1), spot(5, 2, 1)];
      lip.forEach((p, k) => {
        const q = lip[(k + 1) % lip.length];
        const m = along(p, q, 0.5);
        const tip: Vec3 = [m[0] + (m[0] - 0.17) * 0.45, m[1] + (m[1] - 0.24) * 0.4 - 0.01, m[2] + 0.09];
        dye(b, light, 0.02).face([p, q, tip]).face([q, p, tip]);
      });
      dye(b, blue[0], 0).tube([[0.17, 0.52, 0.04], [0.17, 0.38, 0.1], [0.18, 0.22, 0.17], [0.2, 0.04, 0.26]], [0.06, 0.12, 0.14, 0.2], 9);
      for (let k = 0; k < 11; k++) { const f = k / 10; bead3([0.18 + Math.sin(k * 2.4) * (0.06 + f * 0.06), 0.44 - f * 0.34, 0.19 + f * 0.15], k); }
      // Le haut, arraché : de grandes pointes rabattues.
      for (let i = 0; i < 8; i++) for (const s of [1, -1]) {
        const [p, q] = [spot(i, 5, s), spot(i + 1, 5, s)];
        const tip: Vec3 = [((p[0] + q[0]) / 2) * 1.16, 0.78 + [0.1, -0.05, 0.05, -0.09, 0.06, -0.07, 0.03, 0.12][i], ((p[2] + q[2]) / 2) * 1.2 + s * 0.05];
        const three: Vec3[] = s > 0 ? [p, q, tip] : [q, p, tip];
        dye(b, tone[i], 0.03).face(three);
        dye(b, light, 0.02).face([...three].reverse());
      }
      const brim = [...cols.map((_, i) => spot(i, 5, 1)), ...cols.slice(1, 8).map((_, i) => spot(7 - i, 5, -1))].map(([x, y, z]): Vec3 => [x, y - 0.03, z]);
      dye(b, blue[0], 0);
      brim.forEach((p, k) => {
        const q = brim[(k + 1) % brim.length];
        const up = ([x, , z]: Vec3): Vec3 => [x * 0.6, 0.805, z * 0.6];
        b.face([p, q, up(q), up(p)]).face([up(p), up(q), [0, 0.825, 0]]);
      });
      for (let k = 0; k < 22; k++) { const [a, f] = [k * 2.4, Math.sqrt((k + 0.5) / 22)]; bead3([Math.sin(a) * f * 0.3, 0.825 - f * f * 0.05, Math.cos(a) * f * 0.12], k); }
      // Une pastille : la pousse verte dans son soleil.
      b.move(-0.08, 0.5, 0.222, () => b.turn(-0.06, () => {
        paint(b, arc(0.15, 18).slice(0, 18), 0.012, '#f6c945');
        paint(b, arc(0.12, 18).slice(0, 18), 0.018, '#fff6de');
        paint(b, [[-0.013, -0.085], [0.013, -0.085], [0.013, 0.02], [-0.013, 0.02]], 0.024, '#2f8a3a');
        for (const s of [-1, 1]) { const leaf: Point[] = [[0, 0], [0.045, -0.01], [0.085, 0.045], [0.08, 0.08], [0.03, 0.06]]; paint(b, s > 0 ? leaf : leaf.map(([x, y]): Point => [-x, y]).reverse(), 0.03, '#3fa648'); }
      }));
    }));
    // Ce qui a coulé par terre.
    dye(b, blue[0], 0).move(0.2, 0, 0.26, () => b.size(1.3, 1, 0.85, () => b.lathe([[0.27, 0], [0.17, 0.09], [0, 0.17]], 10)));
    for (let k = 0; k < 36; k++) { const [a, f] = [k * 2.4, Math.sqrt((k + 0.4) / 36)]; bead3([0.2 + Math.sin(a) * f * 0.39, 0.17 * (1 - f) + 0.025, 0.26 + Math.cos(a) * f * 0.25], k); }
    // Le plant : une tige, de longues feuilles qui retombent.
    b.move(-0.1, 0.78, -0.1, () => {
      dye(b, '#79c043', 0).tube([[0, 0, 0], [0.01, 0.25, 0], [0, 0.44, 0]], [0.042, 0.036, 0.02], 7);
      const leaves: ReadonlyArray<readonly [number, number, number, number]> = [[-1.35, 0.08, 0.46, 0.5], [1.3, 0.12, 0.5, 0.52], [-0.5, 0.2, 0.36, 0.5], [0.75, 0.26, 0.4, 0.58], [-1.7, 0.3, 0.4, 0.66], [1.9, 0.36, 0.36, 0.72], [0.1, 0.4, 0.3, 0.9]];
      leaves.forEach(([a, y, long, rise], k) => frond(b, [0, y, 0], a, long, 0.17, rise, k % 2 ? '#8fd44e' : '#6dbb3c'));
    });
  });
  return b.build(0.45);
};

/** Blé d'étoiles : une gerbe qui éclaire toute seule, dans son bac blanc. */
const glowwheat = (): MeshData => {
  const b = new Builder(2106);
  const [shell, shade, aqua] = ['#f8f4ec', '#cfd9df', '#9ff0e6'];
  front(b, 0, () => {
    // Le bac : une coque d'alliage sur son socle, un fil de lumière froide, un gel où plongent les racines.
    const pot: Line = [[0.17, 0.08], [0.33, 0.13], [0.43, 0.25], [0.43, 0.36], [0.41, 0.4]];
    dye(b, shade, 0).lathe([[0, 0], [0.26, 0], [0.24, 0.04], [0.15, 0.09]], 20);
    dye(b, shell, 0).lathe([...pot, [0.365, 0.4], [0.345, 0.35]], 24);
    dye(b, aqua, 0, 3).lathe([[0.434, 0.275], [0.445, 0.285], [0.445, 0.325], [0.434, 0.335]], 24);
    dye(b, '#4fb7b4', 0, 3).lathe([[0.35, 0.36], [0, 0.375]], 14);
    // Les tiges s'ouvrent en gerbe, serrées par un anneau.
    const spots: ReadonlyArray<readonly [number, number, number]> = [[-0.42, 0.86, 0], [0.43, 0.85, 0], [-0.23, 1.04, -0.06], [0.24, 1.05, -0.05], [0, 0.93, 0.13]];
    spots.forEach(([x, y, z], k) => {
      dye(b, k % 2 ? '#f2ecc0' : '#dfe3a8', 0).tube(curve([[x * 0.35, 0.36, z], [x * 0.12, 0.6, z * 0.4], [x * 0.7, y - 0.1, z * 1.2], [x, y, z * 1.6]], 2), 0.021, 5);
      ear(b, [x, y, z * 1.6], [x * 1.2, 1, z * 0.6], 0.5, 0.15, { low: '#ffb52a', high: '#ffe882', awn: '#d2fff4', beard: 0.5, glow: 3, heart: 2 });
    });
    for (let k = 0; k < 8; k++) { const a = k * 0.8 + 0.3; dye(b, k % 2 ? '#8fdc9c' : '#c5eda0', 0).blade([Math.sin(a) * 0.06, 0.37, Math.cos(a) * 0.06], [Math.sin(a) * 0.9, 1, Math.cos(a) * 0.9], 0.42, 0.08, [Math.sin(a), 0.6, Math.cos(a)], 1, 0, 0.14); }
    dye(b, shell, 0).move(0, 0.59, 0, () => bead(b, 0.1, 0.045, 12));
    dye(b, aqua, 0, 3).move(0, 0.59, 0, () => bead(b, 0.128, 0.014, 12));
    // Le pollen, qui flotte et qui luit.
    for (const [x, y, z, r] of [[-0.2, 0.84, 0.25, 0.026], [0.26, 0.78, 0.26, 0.022], [-0.52, 0.74, 0.1, 0.02], [0.56, 0.7, 0.1, 0.024], [0.02, 1.62, 0, 0.028], [-0.5, 1.5, 0, 0.022], [0.52, 1.54, 0, 0.02]]) dye(b, '#ffe9a0', 0, 2).move(x, y - r, z, () => b.lathe([[0, 0], [r, r], [0, r * 2]], 4, { smooth: false }));
  });
  return b.build(0.4);
};

// -------------------------------------------------------------- forêt

/** Un coussin de mousse, piqué de brins. */
function moss(b: Builder, x: number, z: number, r: number, h: number, n = 14, y = 0): void {
  b.move(x, y, z, () => {
    dye(b, MOSS[0], 0.02).lathe([[r, 0], [r * 0.9, h * 0.5], [r * 0.55, h * 0.9], [0, h]], 11, { rough: 0.05 });
    for (let k = 0; k < n; k++) {
      const [a, f] = [k * 2.4, Math.sqrt((k + 0.5) / n)];
      const [s, c] = [Math.sin(a), Math.cos(a)];
      dye(b, k % 2 ? MOSS[1] : mix(MOSS[0], MOSS[1], 0.45), 0.05).blade([s * f * r * 0.86, h * (1 - f * f * 0.75), c * f * r * 0.86], [s * 0.8, 0.8, c * 0.8], r * 0.3, r * 0.17, [s * 0.4, 1, c * 0.4]);
    }
  });
}
/** Une feuille plate à lobes doux, sa nervure claire ; elle part de `at` vers `dir`. */
const leafy = (b: Builder, at: Vec3, dir: Vec3, long: number, color: string, wide = 0.55, up: Vec3 = [0, 0.4, 1]): void => void dye(b, color, 0.06).blade(at, dir, long, long * wide, up);
/** Un copeau qui s'enroule. */
const curl = (b: Builder, x: number, z: number, yaw: number, r: number, wide: number, y = 0): void => {
  b.move(x, y + r, z, () => b.turn(yaw, () => {
    const at = (k: number): Point => { const a = -1.9 + k * 0.72; const q = r * (1 - k * 0.06); return [Math.sin(a) * q, -Math.cos(a) * q]; };
    for (let k = 0; k < 7; k++) {
      const [[x0, y0], [x1, y1]] = [at(k), at(k + 1)];
      const quad: Vec3[] = [[x0, y0, wide / 2], [x1, y1, wide / 2], [x1, y1, -wide / 2], [x0, y0, -wide / 2]];
      dye(b, '#ffdca0', 0.03).face(quad).face([...quad].reverse(), 0.88);
    }
  }));
};

/** Pistes marquées : la flèche entaillée dans le tronc, le ruban de plumes, l'empreinte dans la mousse. */
const trails = (): MeshData => {
  const b = new Builder(2111);
  const bark = '#8a5a34';
  front(b, -0.14, () => {
    b.move(-0.06, 0, -0.16, () => {
      // Le tronc et ses racines, l'écorce à pans.
      const rows: ReadonlyArray<readonly [number, number, string]> = [[0.44, 0, bark], [0.35, 0.13, bark], [0.31, 0.34, mix(bark, '#b98352', 0.3)], [0.3, 0.75, bark], [0.32, 1.12, mix(bark, '#b98352', 0.45)]];
      hewn(b, rows, 15, { rough: 0.045 });
      for (const [a, long] of [[-1.25, 0.62], [0.95, 0.6], [2.4, 0.55]]) {
        const at = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
        dye(b, bark, 0.04).tube([at(long, -0.01), at(0.45, 0.07), at(0.28, 0.32)], [0.035, 0.09, 0.07], 7);
      }
      b.move(0, 1.12, 0, () => rings(b, 0.325, bark, 15));
      // Un rameau vivant, à gauche.
      dye(b, '#9a673c', 0).tube([[-0.24, 0.86, 0.04], [-0.42, 0.98, 0.08], [-0.52, 1.1, 0.08]], [0.05, 0.034, 0.02], 6);
      for (const [x, y, dx, dy] of [[-0.42, 0.98, -0.9, 0.1], [-0.46, 1.03, -0.3, 1], [-0.52, 1.1, -1, 0.7], [-0.52, 1.1, 0.1, 1], [-0.36, 0.94, -0.3, -0.9]]) leafy(b, [x, y, 0.09], [dx, dy, 0.25], 0.2, dy > 0.5 ? '#a8d350' : '#7fb53c');
      // L'entaille : le bois clair, puis la flèche creusée, peinte.
      const face = (x: number, y: number, up: number): Vec3 => { const r = 0.315 + up; const a = x / 0.33; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
      b.within([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0.012], () => {
        const cut = soft([[-0.32, 0.66], [-0.24, 0.5], [0.2, 0.5], [0.34, 0.68], [0.25, 0.92], [-0.22, 0.94]]);
        tattoo(b, cut, (x, y) => face(x, y, 0.014), '#ffe3b2', 0.11);
        const arrow: Line = [[0.27, 0.71], [0.06, 0.88], [0.06, 0.775], [-0.24, 0.79], [-0.2, 0.71], [-0.24, 0.63], [0.06, 0.645], [0.06, 0.54]];
        tattoo(b, arrow, (x, y) => face(x, y, 0.03), OCHRE, 0.11);
      });
      // Le ruban, et ses plumes.
      for (const y of [0.385, 0.42]) dye(b, y > 0.4 ? CORD : '#e2c284', 0.02).move(0, y, 0, () => bead(b, 0.318, 0.022, 15));
      const feathers: ReadonlyArray<readonly [number, number, string, string]> = [[-0.75, 0.22, '#fff6e2', '#4c3a30'], [-0.45, 0.28, '#5aa9d6', '#2c5f88'], [-0.15, 0.24, '#fff6e2', '#c2452a'], [0.72, 0.24, '#fff6e2', '#4c3a30']];
      for (const [a, long, light, tip] of feathers) {
        const [s, c] = [Math.sin(a), Math.cos(a)];
        const at = (h: number, q: number, side = 0): Vec3 => [s * q + c * side, 0.4 - h, c * q - s * side];
        const w = long * 0.17;
        dye(b, light, 0).face([at(0.0, 0.36), at(long * 0.35, 0.39, -w), at(long * 0.72, 0.41, -w), at(long * 0.72, 0.42, 0)]).face([at(0, 0.36), at(long * 0.72, 0.42, 0), at(long * 0.72, 0.41, w), at(long * 0.35, 0.39, w)], 0.88);
        dye(b, tip, 0).face([at(long * 0.72, 0.41, -w), at(long, 0.42), at(long * 0.72, 0.42)]).face([at(long * 0.72, 0.42), at(long, 0.42), at(long * 0.72, 0.41, w)], 0.88);
      }
      moss(b, -0.22, 0.02, 0.15, 0.06, 7, 1.1);
    });
    // La mousse, et le pas d'un cerf qui s'y est imprimé.
    moss(b, -0.44, 0.2, 0.2, 0.12, 9);
    b.move(0.24, 0, 0.34, () => {
      dye(b, MOSS[0], 0).lathe([[0.36, 0], [0.33, 0.07], [0.25, 0.13], [0, 0.17]], 13, { rough: 0.04 });
      for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU; dye(b, k % 2 ? MOSS[1] : '#93b64a', 0.05).blade([Math.sin(a) * 0.29, 0.08, Math.cos(a) * 0.29], [Math.sin(a), 0.75, Math.cos(a)], 0.11, 0.065, [Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4]); }
      b.move(0, 0.155, 0.02, () => b.turn(-0.4, () => b.pitch(-Math.PI / 2 + 0.16, () => {
        for (const s of [-1, 1]) {
          const hoof: Point[] = [[0.018, -0.1], [0.085, -0.11], [0.12, -0.03], [0.1, 0.08], [0.03, 0.17], [0.014, 0.06]];
          const line = s > 0 ? hoof : hoof.map(([x, y]): Point => [-x, y]).reverse();
          paint(b, inset(line, -0.016), 0.012, '#c9df78');
          paint(b, line, 0.02, '#3d4f22');
          const dew: Line = arc(0.026, 7).slice(0, 7).map(([x, y]): Point => [x + s * 0.06, y - 0.17]);
          paint(b, dew, 0.02, '#3d4f22');
        }
      })));
    });
  });
  return b.build(0.45);
};

/** Herminette : le bronze planté dans la poutre qu'il équarrit. */
const adze = (): MeshData => {
  const b = new Builder(2112);
  const [bark, wood] = ['#7a5232', '#eab878'];
  front(b, 0.42, () => {
    // La poutre : à gauche déjà carrée, à droite encore ronde et moussue.
    b.move(0, 0.2, 0, () => {
      b.move(-0.32, -0.17, 0, () => dye(b, wood, 0).box(0.66, 0.36, 0.38, { bevel: 0.02 }));
      for (const [y, x0, x1] of [[0.09, -0.6, -0.2], [-0.02, -0.5, -0.05], [-0.1, -0.62, -0.3]]) paint(b, [[x0, y - 0.006], [x1, y], [x0 + 0.1, y + 0.008]], 0.193, '#b87f45');
      // Les cernes au bout.
      b.move(-0.655, 0.01, 0, () => b.turn(-Math.PI / 2, () => {
        paint(b, [[-0.17, -0.16], [0.17, -0.16], [0.17, 0.16], [-0.17, 0.16]], 0.002, HEART);
        for (const [r, c] of [[0.14, '#d49a5c'], [0.115, HEART], [0.075, '#d49a5c'], [0.05, HEART]] as const) paint(b, arc(r, 14).slice(0, 14), 0.004 + (0.15 - r) * 0.05, c);
      }));
      b.move(0.38, 0.03, 0, () => b.roll(-Math.PI / 2, () => {
        hewn(b, [[0.2, -0.42, '#c98d52'], [0.235, -0.36, '#c98d52'], [0.25, -0.1, bark], [0.245, 0.2, bark], [0.255, 0.34, bark]], 13, { rough: 0.04 });
        b.move(0, 0.34, 0, () => rings(b, 0.255, bark, 13));
      }));
    });
    moss(b, 0.44, -0.02, 0.19, 0.07, 9, 0.44);
    moss(b, 0.6, 0.1, 0.1, 0.05, 5, 0.4);
    // L'herminette, plantée, le manche vers le haut.
    b.move(-0.16, 0.35, 0.02, () => b.turn(0.62, () => b.roll(0.16, () => {
      const [bronze, shine] = ['#e39a35', '#ffd98a'];
      // La lame, large, en travers du manche.
      const rows: ReadonlyArray<readonly [number, number, number, string]> = [[-0.05, 0.27, 0.006, shine], [0.04, 0.262, 0.022, shine], [0.12, 0.215, 0.032, bronze], [0.24, 0.145, 0.04, bronze], [0.5, 0.11, 0.045, bronze]];
      const at = (k: number, z: number, x: number): Vec3 => [x * rows[k][2] + (rows[k][0] - 0.2) ** 2 * 0.9, rows[k][0], z * rows[k][1]];
      for (let k = 1; k < rows.length; k++) {
        dye(b, rows[k][3], 0.01);
        b.face([at(k - 1, 1, 1), at(k - 1, -1, 1), at(k, -1, 1), at(k, 1, 1)]).face([at(k - 1, -1, -1), at(k - 1, 1, -1), at(k, 1, -1), at(k, -1, -1)]);
        for (const s of [-1, 1]) { const quad = [at(k - 1, s, -1), at(k - 1, s, 1), at(k, s, 1), at(k, s, -1)]; dye(b, shine, 0).face(s > 0 ? quad : quad.reverse()); }
      }
      // Le manche coudé, et la ligature.
      dye(b, '#d9a468', 0).tube(curve([[-0.1, 0.62, 0], [0.06, 0.63, 0], [0.24, 0.72, 0], [0.5, 0.92, 0], [0.72, 1.14, 0]], 3), [0.07, 0.075, 0.08, 0.08, 0.075, 0.07, 0.062, 0.058, 0.055, 0.055, 0.058, 0.062, 0.066], 9);
      upright(b, [0.72, 1.14, 0], [0.9, 1.33, 0], () => dye(b, HEART, 0).lathe([[0.066, 0], [0.05, 0.022], [0, 0.028]], 9));
      upright(b, [-0.1, 0.62, 0], [-0.5, 0.6, 0], () => dye(b, HEART, 0).lathe([[0.07, 0], [0.05, 0.022], [0, 0.028]], 9));
      dye(b, '#c08a50', 0).move(0.03, 0.4, 0, () => b.box(0.1, 0.26, 0.13, { bevel: 0.02 }));
      for (const y of [0.4, 0.445, 0.49, 0.535]) dye(b, y % 0.09 < 0.045 ? CORD : '#e0c07e', 0.02).move(0.025, y, 0, () => bead(b, 0.1, 0.026, 10));
    })));
    // Les copeaux.
    for (const [x, z, a, r, w, y] of [[-0.34, 0.42, 0.4, 0.09, 0.15, 0], [0.1, 0.46, -0.5, 0.11, 0.16, 0], [-0.46, 0.06, 0.7, 0.075, 0.14, 0.38], [0.5, 0.42, 0.9, 0.085, 0.14, 0]]) curl(b, x, z, a, r, w, y);
  });
  return b.build(0.45);
};

/** Un morceau de charbon : anguleux, presque bleu sur ses cassures. */
const coal = (b: Builder, x: number, y: number, z: number, k: number, s = 1): void => void b.move(x, y, z, () => b.turn(k * 1.7, () => b.roll(0.5 + k, () => {
  hewn(b, [[0, -0.065 * s, '#3c3945'], [0.045 * s, -0.06 * s, '#3c3945'], [0.06 * s, 0.04 * s, k % 3 ? '#514d5c' : '#6a6777'], [0.045 * s, 0.065 * s, '#8b8a9c'], [0, 0.066 * s, k % 2 ? '#5a5666' : '#7a788a']], 5, { rough: 0.12 });
})));

/** Meule à charbon : le bois cuit sous la terre, le panier attend devant. */
const charcoal = (): MeshData => {
  const b = new Builder(2113);
  const earth = '#a9713f';
  front(b, -0.1, () => {
    b.move(-0.1, 0, -0.14, () => {
      // Le pied : des rondins debout, serrés.
      const n = 17;
      for (let k = 0; k < n; k++) b.turn((k / n) * TAU, () => b.move(0, 0, 0.48, () => b.pitch(-0.12, () => {
        const h = 0.2 + (k % 3) * 0.035;
        dye(b, ['#9a6a3e', '#b98350', '#80532f'][k % 3], 0.04).lathe([[0.085, -0.03], [0.08, h]], 7);
        dye(b, HEART, 0.03).lathe([[0.08, h], [0, h + 0.004]], 7);
      })));
      // La chape de terre et de mousse.
      hewn(b, [[0.4, 0.22, earth], [0.44, 0.27, earth], [0.43, 0.34, earth], [0.37, 0.5, mix(earth, '#d29a5c', 0.35)], [0.24, 0.66, mix(earth, '#d29a5c', 0.6)], [0.13, 0.72, '#6b4227'], [0.1, 0.7, '#3a2015']], 14, { rough: 0.035 });
      dye(b, '#ff8a08', 0, 2).lathe([[0.115, 0.7], [0, 0.69]], 10);
      for (const [a, y, r] of [[-0.75, 0.42, 0.16], [0.2, 0.52, 0.15], [1.2, 0.4, 0.17], [2.6, 0.45, 0.17], [-2.1, 0.45, 0.16]]) {
        const q = 0.47 - Math.max(0, y - 0.28) * 0.62;
        b.move(Math.sin(a) * q, y - 0.03, Math.cos(a) * q, () => b.turn(a, () => b.pitch(0.85, () => moss(b, 0, 0, r, 0.045, 7))));
      }
      // Les évents, qui rougeoient.
      for (const [a, y] of [[-0.3, 0.42], [0.62, 0.41], [-1.2, 0.4]]) {
        const q = 0.462 - Math.max(0, y - 0.3) * 0.4;
        b.move(Math.sin(a) * q, y, Math.cos(a) * q, () => b.turn(a, () => b.pitch(-0.4, () => {
          dye(b, '#4a2a18', 0).pitch(Math.PI / 2, () => b.lathe([[0.062, -0.01], [0.055, 0.012], [0.04, 0.012]], 9));
          paint(b, arc(0.042, 9).slice(0, 9), 0.006, '#ff9a14', 2);
        })));
      }
      // La fumée, en boules, que le vent couche.
      for (const [x, y, r, c] of [[0.02, 0.82, 0.1, '#d9d2cb'], [0.09, 0.95, 0.135, '#e8e3dd'], [0.24, 1.08, 0.15, '#f4f1ec'], [0.42, 1.14, 0.11, '#fbf9f5'], [0.08, 1.12, 0.09, '#f4f1ec']] as const) dye(b, c, 0).move(x, y, 0, () => b.ball(r, r * 0.9, r, { detail: 1, flat: false, under: 0.86 }));
    });
    // Le panier d'osier, plein de charbon.
    b.move(0.36, 0, 0.32, () => {
      const pot: Line = [[0.17, 0], [0.2, 0.06], [0.215, 0.12], [0.225, 0.18], [0.235, 0.24]];
      for (let k = 1; k < pot.length; k++) dye(b, k % 2 ? '#e6bd78' : '#c8924e', 0.01).lathe([[pot[k - 1][0], pot[k - 1][1]], [pot[k][0] + 0.012, (pot[k - 1][1] + pot[k][1]) / 2], pot[k]], 14);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; dye(b, '#9c6a38', 0).face([[-0.28, 0.01, 0.182], [0.28, 0.01, 0.182], [0.28, 0.23, 0.244], [-0.28, 0.23, 0.244]].map(([w, y, r]): Vec3 => [Math.sin(a + w * 0.28) * r, y, Math.cos(a + w * 0.28) * r])); }
      dye(b, '#f2d08e', 0).lathe([[0.225, 0.225], [0.268, 0.23], [0.268, 0.265], [0.225, 0.272], [0.2, 0.24]], 14);
      dye(b, '#26222a', 0).lathe([[0.22, 0.22], [0, 0.3]], 9);
      for (let k = 0; k < 9; k++) {
        const [a, f] = [k * 2.4, Math.sqrt((k + 0.2) / 9)];
        coal(b, Math.sin(a) * f * 0.17, 0.33 - f * 0.07, Math.cos(a) * f * 0.17, k);
      }
    });
    for (const [x, z, k] of [[0.02, 0.5, 0], [-0.14, 0.44, 1], [0.62, 0.36, 2]]) coal(b, x, 0.04, z, k + 3);
  });
  return b.build(0.45);
};

/** Scie circulaire : la grande lame sur son banc de fonte, la bille déjà à moitié passée. */
const sawblade = (): MeshData => {
  const b = new Builder(2114);
  const [iron, light, brass] = ['#3f7468', '#6fa596', '#eab54a'];
  front(b, -0.34, () => {
    // Le banc : deux pieds de fonte ajourés, une table rainurée.
    for (const x of [-0.42, 0.46]) b.move(x, 0, -0.2, () => b.turn(Math.PI / 2, () => {
      for (const s of [-1, 1]) { dye(b, iron, 0.02); bar(b, [s * 0.24, 0, 0], [s * 0.1, 0.36, 0], 0.07, 0.075, [0, 0, 1], 0.014); b.move(s * 0.25, 0, 0, () => b.box(0.13, 0.05, 0.12, { bevel: 0.014 })); }
      dye(b, light, 0); bar(b, [-0.17, 0.17, 0], [0.17, 0.17, 0], 0.045, 0.05, [0, 0, 1], 0.01);
    }));
    dye(b, iron, 0).move(0.02, 0.34, -0.2, () => b.box(1.1, 0.075, 0.44, { bevel: 0.018 }));
    dye(b, light, 0).move(0.02, 0.412, -0.2, () => b.box(1.06, 0.012, 0.4, { bevel: 0.005 }));
    // La lame.
    const [cx, cy, r, z] = [-0.12, 0.55, 0.47, 0.065];
    b.move(cx, cy, z, () => {
      const n = 22;
      const rim = Array.from({ length: n }, (_, k): Point[] => { const [a, c] = [(k / n) * TAU, ((k + 0.72) / n) * TAU]; return [[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(c) * r * 0.885, Math.sin(c) * r * 0.885]]; }).flat();
      plate(b, rim, 0.034, '#c9d4da', { by: 0.012, edge: '#ffffff', side: '#8e9aa2' });
      // Un cercle poli, un autre terni, et les trous qui la refroidissent.
      paint(b, arc(r * 0.8, 28).slice(0, 28), 0.0195, '#e6eef1');
      paint(b, arc(r * 0.72, 28).slice(0, 28), 0.022, '#b4c1c9');
      paint(b, arc(r * 0.4, 20).slice(0, 20), 0.0245, '#d3dde2');
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.5; paint(b, arc(0.032, 8).slice(0, 8).map(([x, y]): Point => [x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.56]), 0.025, '#3b4a50'); }
      b.pitch(Math.PI / 2, () => {
        dye(b, brass, 0).lathe([[0.115, 0.02], [0.115, 0.04], [0.1, 0.05], [0.055, 0.05], [0.055, 0.09], [0.04, 0.1], [0, 0.1]], 12);
      });
    });
    // La bille, ouverte par le trait : l'essentiel derrière la lame, la dosse devant.
    const [lr, ly, lz] = [0.205, 0.625, -0.11];
    const bark = '#8f5d36';
    const [far, near] = [z - 0.022, z + 0.022];
    const slice = (from: number, to: number, a0: number, a1: number, n: number): void => {
      const at = (a: number, x: number): Vec3 => [x, ly + Math.cos(a) * lr, lz + Math.sin(a) * lr];
      for (let k = 0; k < n; k++) {
        const [p, q] = [a0 + ((a1 - a0) * k) / n, a0 + ((a1 - a0) * (k + 1)) / n];
        dye(b, k % 2 ? bark : mix(bark, '#b98352', 0.35), 0.04).face([at(p, from), at(q, from), at(q, to), at(p, to)]);
        for (const [x, s] of [[from, -1], [to, 1]]) {
          const [m, i, j]: Vec3[] = [[x, ly + ((Math.cos(a0) + Math.cos(a1)) / 2) * lr, lz + ((Math.sin(a0) + Math.sin(a1)) / 2) * lr], at(p, x), at(q, x)];
          dye(b, HEART, 0).face(s > 0 ? [m, i, j] : [m, j, i]);
          const ringed = (f: number): readonly [Vec3, Vec3] => [along(m, i, f), along(m, j, f)];
          const [[a, c], [d, e]] = [ringed(0.5), ringed(0.66)];
          dye(b, '#d49a5c', 0).face((s > 0 ? [d, e, c, a] : [a, c, e, d]).map(([u, v, w]): Vec3 => [u + s * 0.003, v, w]));
        }
      }
    };
    const open = Math.asin((far - lz) / lr);
    slice(-0.5, 0.62, Math.PI - open, TAU + open, 10);
    const shut = Math.asin((near - lz) / lr);
    slice(0.06, 0.62, shut, Math.PI - shut, 4);
    // La face sciée, blonde, où l'on voit passer la lame.
    dye(b, '#ffdca0', 0).face([[-0.5, ly - Math.cos(open) * lr, far], [0.62, ly - Math.cos(open) * lr, far], [0.62, ly + Math.cos(open) * lr, far], [-0.5, ly + Math.cos(open) * lr, far]]);
    b.move(0.43, ly + lr * 0.9, lz - 0.02, () => moss(b, 0, 0, 0.13, 0.06, 8));
    // La sciure.
    b.move(-0.08, 0, 0.1, () => {
      hewn(b, [[0.27, 0, '#e2b264'], [0.17, 0.08, '#eec079'], [0.07, 0.17, '#ffdc9c'], [0, 0.2, '#ffe9b8']], 11, { rough: 0.1, squash: 0.75 });
      for (let k = 0; k < 16; k++) { const a = k * 2.4; const f = 0.12 + (k % 4) * 0.05; dye(b, k % 2 ? '#fff0c4' : '#dba95a', 0.04).blade([Math.sin(a) * f, 0.17 - f * 0.55, Math.cos(a) * f * 0.75], [Math.sin(a), 0.35, Math.cos(a)], 0.1, 0.06, [0, 1, 0.5]); }
    });
  });
  return b.build(0.45);
};

/** Filet de camouflage : tendu entre deux piquets, le casque dessous. */
const camouflage = (): MeshData => {
  const b = new Builder(2115);
  const tones = ['#7d9a3c', '#b3c65a', '#5f7d34', '#b98d4c', '#94b04a'] as const;
  front(b, -0.18, () => {
    const spot = (u: number, v: number): Vec3 => {
      const sag = Math.sin(u * Math.PI) * 0.14 * (0.4 + v * 0.6);
      return [-0.56 + u * 1.12, 0.12 + v * (0.98 - u * 0.12) - sag - Math.sin(v * Math.PI) * 0.03, 0.44 - v * 0.62 + Math.sin(u * 7 + v * 3) * 0.02];
    };
    // Les piquets de tube peint, et leurs haubans.
    for (const [x, h] of [[-0.58, 1.24], [0.58, 1.12]]) {
      rod3(b, [x, 0, -0.2], [x, h, -0.18], 0.034, '#8a9560', 9);
      dye(b, '#dfe3bd', 0).move(x, h, -0.18, () => b.ball(0.05, 0.045, 0.05));
      dye(b, '#efe6c0', 0).tube([[x, h - 0.05, -0.18], [x * 1.18, 0.02, 0.22]], 0.009, 4);
      b.move(x * 1.18, 0, 0.22, () => b.roll(x > 0 ? -0.3 : 0.3, () => dye(b, '#c9cfa0', 0).cylinder(0.02, 0.026, 0.09, 6)));
    }
    // Les mailles.
    const [nu, nv] = [8, 6];
    for (let k = 0; k <= nu; k++) dye(b, '#d8cb98', 0).tube([0, 0.25, 0.5, 0.75, 1].map((v) => spot(k / nu, v)), 0.0095, 3);
    for (let k = 0; k <= nv; k++) dye(b, '#d8cb98', 0).tube([0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => spot(u, k / nv)), k === nv ? 0.016 : 0.0095, k === nv ? 5 : 3);
    // Les lambeaux et les feuilles, plus serrés vers le haut : le bas s'ouvre sur le casque.
    for (let i = 0; i < 11; i++) for (let j = 0; j < 7; j++) {
      const [u, v] = [(i + 0.5 + (b.random() - 0.5) * 0.5) / 11, 0.1 + (j + 0.5 + (b.random() - 0.5) * 0.5) / 7.6];
      if (v < 0.62 && Math.hypot((u - 0.5) * 1.45, (v - 0.1) * 1.1) < 0.46) continue;
      const p = spot(u, v);
      const a = b.random() * TAU;
      const tone = tones[Math.floor(Math.sin(u * 6 + v * 4) * 1.2 + Math.cos(v * 7 - u * 3) * 1.1 + 2.5) % 5] ?? tones[0];
      for (const s of [0, 2.3]) leafy(b, [p[0], p[1] + 0.01, p[2] + 0.025], [Math.cos(a + s), Math.sin(a + s) * 0.9, 0.22], 0.2, tone, 0.62, [0, 0.55, 0.85]);
    }
    // Le casque d'acier, son filet et son rameau.
    b.move(0.0, 0.07, 0.34, () => b.pitch(0.12, () => b.roll(0.09, () => b.size(1, 1, 1.12, () => {
      const steel = '#a9b096';
      dye(b, steel, 0).lathe([[0.27, 0], [0.292, 0.012], [0.262, 0.06], [0.262, 0.14], [0.235, 0.24], [0.165, 0.325], [0.075, 0.365], [0, 0.372]], 18);
      dye(b, '#e6e8d4', 0).lathe([[0.285, -0.004], [0.3, 0.004], [0.3, 0.018], [0.285, 0.026]], 18);
      for (let k = 0; k < 6; k++) b.turn((k / 6) * TAU + 0.26, () => dye(b, '#737c5c', 0).tube([[0, 0.05, 0.268], [0, 0.15, 0.266], [0, 0.248, 0.236], [0, 0.332, 0.162], [0, 0.378, 0]], 0.009, 3));
      dye(b, '#737c5c', 0).move(0, 0.24, 0, () => bead(b, 0.234, 0.01, 14));
      dye(b, '#c8894a', 0).move(0, 0.1, 0, () => bead(b, 0.263, 0.03, 18));
      for (const [x, dx, dy] of [[-0.13, -0.75, 1], [-0.12, 0.05, 1.2], [-0.1, 0.75, 0.8]]) leafy(b, [x, 0.1, 0.25], [dx, dy, 0.12], 0.22, dx > 0.5 ? '#d0e66a' : '#97c043', 0.5);
    }))));
    dye(b, '#d79a58', 0).tube(curve([[-0.27, 0.1, 0.4], [-0.3, 0.02, 0.56], [-0.08, 0.015, 0.68], [0.16, 0.02, 0.66]], 3), 0.02, 5);
  });
  return b.build(0.4);
};

/** Arbres-maisons : on ne l'a pas bâtie, on l'a fait pousser. */
const treehouse = (): MeshData => {
  const b = new Builder(2116);
  const [wood, pale, shell, aqua] = ['#b9794a', '#e2ab72', '#fbf6ec', '#8ff0e0'];
  front(b, -0.1, () => {
    // Le tronc renflé en maison, ses nervures, ses racines.
    const body: Line = [[0.33, 0], [0.32, 0.08], [0.37, 0.24], [0.385, 0.38], [0.34, 0.54], [0.24, 0.68], [0.16, 0.8], [0.14, 0.92]];
    dye(b, wood, 0).lathe(body, 16);
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * TAU + 0.5;
      dye(b, k % 2 ? pale : mix(wood, pale, 0.5), 0.01).tube(body.map(([, y], i): Vec3 => { const a = a0 + i * 0.13; const r = girth(body, y) + 0.004; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), body.map((_, i) => 0.038 - i * 0.002), 4);
    }
    // La sève qui luit, entre les nervures.
    for (const a0 of [-1.12, -0.12, 0.98]) dye(b, aqua, 0, 3).tube(body.slice(1).map(([, y], i): Vec3 => { const a = a0 + (i + 1) * 0.13; const r = girth(body, y) + 0.006; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), 0.014, 3);
    for (const [a, long] of [[-1.2, 0.58], [1.15, 0.6], [-0.55, 0.56], [2.6, 0.5], [0.62, 0.52]]) {
      const at = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
      dye(b, wood, 0.03).tube([at(long, 0.0), at(0.42, 0.05), at(0.3, 0.2)], [0.028, 0.07, 0.05], 6);
    }
    // Les fenêtres rondes, ourlées d'écorce claire, et la porte.
    const hole = (a: number, y: number, r: number, tilt: number): void => {
      const q = girth(body, y);
      b.turn(a, () => b.move(0, y, q - 0.012, () => b.pitch(tilt, () => {
        dye(b, shell, 0).pitch(Math.PI / 2, () => b.lathe([[r * 1.42, -0.03], [r * 1.42, 0.03], [r * 1.25, 0.055], [r * 1.02, 0.04]], 12));
        paint(b, arc(r * 1.06, 12).slice(0, 12), 0.036, '#ffbe4d', 2);
        for (const s of [0, 2.1, 4.2]) b.roll(s, () => paint(b, [[-r * 0.09, 0], [r * 0.09, 0], [r * 0.09, r * 1.04], [-r * 0.09, r * 1.04]], 0.0405, '#8a5330'));
      })));
    };
    hole(-0.55, 0.42, 0.088, 0.02);
    hole(0.62, 0.45, 0.075, -0.06);
    hole(0.08, 0.63, 0.06, -0.55);
    b.turn(0.06, () => b.move(0, 0, 0.345, () => {
      const door = (e: number): Point[] => [[0.1 + e, 0.0], ...arc(0.1 + e, 9, 0, Math.PI).map(([x, y]): Point => [x, y + 0.18]), [-0.1 - e, 0.0]];
      b.move(0, 0, 0.02, () => plate(b, door(0.035), 0.07, shell, { by: 0.014 }));
      paint(b, door(0), 0.0575, '#5cae8e');
      dye(b, GOLD, 0).move(0.055, 0.16, 0.065, () => b.ball(0.018, 0.018, 0.018, { detail: 0 }));
      dye(b, shell, 0).move(0, 0, 0.09, () => b.lathe([[0.15, 0], [0.14, 0.035], [0, 0.036]], 12));
    }));
    // Un balcon d'alliage blanc, et sa lumière froide.
    b.move(0, 0.79, 0, () => {
      dye(b, shell, 0).lathe([[0.15, -0.05], [0.31, 0], [0.33, 0.02], [0.33, 0.05], [0.3, 0.05], [0.28, 0.02], [0.13, 0.02]], 18);
      dye(b, aqua, 0, 3).lathe([[0.332, 0.024], [0.339, 0.03], [0.339, 0.042], [0.332, 0.048]], 18);
    });
    // Les branches tressées, puis la couronne en trois coupoles.
    for (const [x, z] of [[-0.3, 0.02], [0.3, 0.04], [0.02, -0.2], [0, 0.16]]) dye(b, wood, 0.03).tube([[x * 0.25, 0.85, z * 0.25], [x * 0.5, 1.0, z * 0.5], [x, 1.14, z]], [0.06, 0.05, 0.04], 6);
    const lobes: ReadonlyArray<readonly [number, number, number, number]> = [[-0.36, 1.16, 0.02, 0.27], [0.37, 1.13, 0.04, 0.26], [0, 1.32, -0.05, 0.34]];
    lobes.forEach(([x, y, z, r], i) => {
      dye(b, '#4f8d3a', 0).move(x, y, z, () => b.ball(r * 0.86, r * 0.7, r * 0.86, { detail: 1 }));
      const n = i === 2 ? 56 : 36;
      for (let k = 0; k < n; k++) {
        const up = 1 - (1.55 * (k + 0.5)) / n;
        const [a, f] = [k * 2.4 + 0.4, Math.sqrt(1 - up * up)];
        const out: Vec3 = [Math.sin(a) * f, up, Math.cos(a) * f];
        if (out[2] < -0.55) continue;
        dye(b, mix('#5f9f3c', '#c6e45e', Math.max(0, Math.min(1, 0.42 + up * 0.55))), 0.07).leaf([x + out[0] * r * 0.8, y + out[1] * r * 0.66, z + out[2] * r * 0.8], out, r * 0.62, 1, 0, 0.42);
      }
    });
    // Des fruits-lanternes.
    for (const [x, y, z] of [[-0.42, 0.9, 0.2], [0.45, 0.86, 0.18], [-0.2, 1.0, 0.27], [0.24, 0.98, 0.27]]) {
      dye(b, '#6f9f46', 0).tube([[x, y + 0.14, z - 0.02], [x, y + 0.03, z]], 0.008, 4);
      dye(b, aqua, 0, 3).move(x, y, z, () => b.lathe([[0, -0.052], [0.04, -0.022], [0.038, 0.02], [0, 0.05]], 8));
    }
  });
  return b.build(0.45);
};

// ------------------------------------------------------------- marais

const REED = ['#8f9a5e', '#c3c489'] as const;
/** Une flaque d'eau verte : la vase au bord, deux tons d'eau, des rides claires autour de ce qui y trempe. */
function pool(b: Builder, rx: number, rz: number, ripples: ReadonlyArray<readonly [number, number, number]>, o: { water?: string; pale?: string; mud?: string } = {}): void {
  const { water = '#3f9a86', pale = '#a9ecd2', mud = '#8a6c48' } = o;
  const n = 22;
  const reach = (k: number): number => 1 + 0.05 * Math.sin((k / n) * TAU * 3 + 1) + 0.035 * Math.sin((k / n) * TAU * 5);
  const at = (k: number, f: number, y: number): Vec3 => { const a = (k / n) * TAU; return [Math.sin(a) * rx * f * reach(k % n), y, Math.cos(a) * rz * f * reach(k % n)]; };
  const rows: ReadonlyArray<readonly [number, number, string]> = [[1.0, 0, mud], [0.97, 0.045, mix(mud, '#e2c08a', 0.25)], [0.91, 0.05, mix(mud, '#e2c08a', 0.45)], [0.88, 0.028, '#5b6b4a']];
  for (let r = 1; r < rows.length; r++) { dye(b, rows[r][2], 0.02); for (let k = 0; k < n; k++) b.face([at(k, rows[r - 1][0], rows[r - 1][1]), at(k + 1, rows[r - 1][0], rows[r - 1][1]), at(k + 1, rows[r][0], rows[r][1]), at(k, rows[r][0], rows[r][1])]); }
  dye(b, mix(water, pale, 0.3), 0, 1);
  for (let k = 0; k < n; k++) b.face([at(k, 0.89, 0.03), at(k + 1, 0.89, 0.03), at(k + 1, 0.74, 0.031), at(k, 0.74, 0.031)]);
  dye(b, water, 0, 1).face(Array.from({ length: n }, (_, k) => at(k, 0.75, 0.031)));
  for (const [x, z, r] of ripples) b.move(x, 0.034, z, () => b.size(1, 1, 0.8, () => { dye(b, pale, 0, 1).lathe([[r, 0], [r * 0.8, 0.001]], 14); dye(b, mix(water, pale, 0.55), 0, 1).lathe([[r * 1.6, 0], [r * 1.46, 0.001]], 14); }));
}
/** Un jonc : sa massette brune, sa pointe, deux longues feuilles. */
function rush(b: Builder, x: number, z: number, h: number, lean = 0, s = 1): void {
  b.move(x, 0, z, () => b.roll(lean, () => {
    dye(b, '#a5b45c', 0).tube([[0, 0, 0], [0, h * 0.6, 0], [0, h, 0]], 0.014 * s, 5);
    dye(b, '#9a5a2c', 0).move(0, h * 0.78, 0, () => b.lathe([[0, -0.01], [0.035 * s, 0], [0.045 * s, 0.04 * s], [0.045 * s, 0.19 * s], [0.032 * s, 0.23 * s], [0, 0.24 * s]], 9));
    dye(b, '#e6d79a', 0).move(0, h * 0.78 + 0.23 * s, 0, () => b.lathe([[0.013, 0], [0, 0.1 * s]], 5));
    for (const [q, long, color] of [[-1, 0.62, '#8fae45'], [1, 0.5, '#b4cf62']] as const) dye(b, color, 0.04).blade([q * 0.01, 0, 0.01], [q * 0.3, 1, 0.12], h * long, 0.07 * s, [q * 0.2, 0.3, 1], 1, 0, 0.02);
  }));
}
/** Une feuille de nénuphar, et sa fleur s'il y en a une. */
function pad(b: Builder, x: number, z: number, r: number, yaw: number, flower = ''): void {
  b.move(x, 0.042, z, () => b.turn(yaw, () => {
    const n = 11;
    for (let k = 0; k < n; k++) { const at = (i: number, q: number, y: number): Vec3 => { const a = 0.3 + (i / n) * (TAU - 0.6); return [Math.sin(a) * q, y, Math.cos(a) * q]; }; dye(b, k % 2 ? '#7fb04a' : '#91c257', 0.02).face([[0, 0.004, 0], at(k, r, 0.012), at(k + 1, r, 0.012)]); }
    if (flower) for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU; dye(b, k % 2 ? flower : mix(flower, '#ffffff', 0.5), 0).blade([Math.sin(a) * 0.012, 0.02, Math.cos(a) * 0.012], [Math.sin(a), k % 2 ? 0.55 : 1.1, Math.cos(a)], r * 0.75, r * 0.4, [-Math.sin(a) * 0.5, 1, -Math.cos(a) * 0.5]); }
  }));
}

/** Échasses : deux perches liées de roseau, plantées dans la vase entre les joncs. */
const stilts = (): MeshData => {
  const b = new Builder(2121);
  front(b, -0.1, () => {
    pool(b, 0.62, 0.46, [[-0.2, 0.1, 0.085], [0.2, 0.0, 0.085]]);
    const pair: ReadonlyArray<readonly [number, number, number, number, number]> = [[-0.2, 0.1, 0.13, 0.05, 1.42], [0.2, 0.0, -0.12, -0.02, 1.5]];
    pair.forEach(([x, z, lean, back, h], k) => b.move(x, 0, z, () => b.roll(lean, () => b.pitch(back, () => {
      haft(b, h, 0.06, k ? '#e8bb7e' : '#f2cb92');
      dye(b, '#6b5638', 0).lathe([[0.072, 0.0], [0.068, 0.12], [0.058, 0.17]], 9);
      // Le marchepied, taillé dans une fourche, et ses liens de roseau.
      const s = k ? 1 : -1;
      b.move(0, 0.56, 0.0, () => {
        const step = ([[0, -0.26], [0.07, -0.22], [0.31, -0.02], [0.31, 0.07], [0, 0.07]] as const).map(([p, q]): Point => [p * s, q]);
        plate(b, s > 0 ? step : [...step].reverse(), 0.2, '#e2ab6a', { by: 0.024, side: '#b97c43' });
        for (const y of [-0.2, -0.155, -0.11]) dye(b, y < -0.17 ? REED[1] : '#dfe0a4', 0.02).move(s * 0.02, y, 0, () => bead(b, 0.085, 0.028, 10));
        for (const y of [0.09, 0.135, 0.18]) dye(b, y > 0.16 ? REED[1] : '#dfe0a4', 0.02).move(0, y, 0, () => bead(b, 0.066, 0.028, 10));
        // La sangle où l'on passe le pied.
        dye(b, '#b8522a', 0).tube(curve([[s * 0.1, 0.05, 0.105], [s * 0.12, 0.17, 0.05], [s * 0.18, 0.2, 0], [s * 0.24, 0.17, -0.05], [s * 0.26, 0.05, -0.1]], 2), 0.026, 5);
        // Les bouts de roseau dépassent du nœud.
        for (const [dx, dy, l] of [[-0.8, 0.5, 0.2], [-0.9, -0.2, 0.17], [-0.6, 0.95, 0.16]]) dye(b, dy > 0.4 ? '#e8e6ac' : REED[1], 0).blade([-s * 0.05, 0.14, 0.03], [dx * s, dy, 0.25], l, 0.045, [0, 0.4, 1]);
      });
      for (const y of [1.18, 1.225, 1.27]) dye(b, y > 1.25 ? REED[1] : '#dfe0a4', 0.02).move(0, y, 0, () => bead(b, 0.063, 0.028, 10));
    }))));
    rush(b, 0.46, 0.0, 0.94, -0.1, 1.15);
    rush(b, 0.0, -0.3, 0.86, 0.04, 1.0);
    rush(b, -0.47, -0.04, 0.76, 0.12, 1.05);
    pad(b, -0.02, 0.27, 0.1, 0.6);
    pad(b, -0.36, 0.23, 0.075, 2.2);
  });
  return b.build(0.45);
};

/** Tourbe séchée : la pile croisée, la bêche à aileron, une brique déjà rouge. */
const peat = (): MeshData => {
  const b = new Builder(2122);
  const tones = ['#7a5436', '#6a472e', '#8a6242'] as const;
  front(b, -0.32, () => {
    const brick = (x: number, y: number, z: number, yaw: number, k: number, grass = false): void => {
      b.move(x, y, z, () => b.turn(yaw, () => {
        dye(b, tones[k % 3], 0.05).box(0.52, 0.125, 0.17, { bevel: 0.022 });
        // Les fibres, et l'herbe qui tient encore à la motte.
        dye(b, '#b98c5c', 0);
        for (const [u, v, l] of [[-0.18, 0.045, 0.14], [0.02, 0.085, 0.17], [0.05, 0.03, 0.12]]) b.face([[u, v, 0.0865], [u + l, v + 0.006, 0.0865], [u + l * 0.6, v + 0.014, 0.0865]]);
        for (const [u, v] of [[-0.04, 0.05], [0.0, 0.085]]) b.face([[0.2615, v, -u], [0.2615, v + 0.006, -u - 0.09], [0.2615, v + 0.014, -u - 0.05]]);
        if (grass) for (let i = 0; i < 9; i++) dye(b, i % 2 ? MOSS[1] : MOSS[0], 0.06).blade([-0.22 + i * 0.055, 0.12, ((i * 7) % 5) * 0.03 - 0.06], [((i * 3) % 5) * 0.2 - 0.4, 1, 0.3], 0.13, 0.05, [0, 0.5, 1]);
      }));
    };
    b.move(-0.12, 0, -0.08, () => {
      for (let row = 0; row < 5; row++) {
        const n = row === 4 ? 2 : 3;
        for (let k = 0; k < n; k++) {
          const q = (k - (n - 1) / 2) * 0.2;
          const j = (b.random() - 0.5) * 0.09;
          if (row % 2) brick(q + j * 0.2, row * 0.128, j * 0.3, Math.PI / 2 + j, k + row);
          else brick(j * 0.3, row * 0.128, q + j * 0.2, j, k + row * 2, row === 4);
        }
      }
    });
    // La brique qui se consume, appuyée devant.
    b.move(-0.3, 0.03, 0.36, () => b.turn(0.3, () => b.roll(0.1, () => {
      dye(b, '#4a3028', 0).box(0.5, 0.14, 0.18, { bevel: 0.024 });
      const crack = (line: Line, z: number): void => paint(b, line, z, '#ff8a08', 2);
      crack([[-0.21, 0.03], [-0.1, 0.055], [-0.02, 0.035], [0.08, 0.075], [0.21, 0.05], [0.09, 0.1], [-0.03, 0.065], [-0.1, 0.09]], 0.0915);
      b.move(0, 0.1415, 0, () => b.pitch(-Math.PI / 2, () => {
        crack([[-0.22, -0.02], [-0.12, -0.045], [0.0, -0.01], [0.12, -0.05], [0.22, 0.0], [0.11, 0.02], [0.02, 0.055], [-0.1, 0.015]], 0.001);
        paint(b, [[-0.1, -0.018], [0.0, 0.01], [0.1, -0.02], [0.02, 0.03]], 0.004, '#ffe04a', 2);
      }));
      for (const [x, h, c, z] of [[-0.09, 0.24, '#ff9a10', 0], [0.03, 0.31, '#f57a04', -0.02], [0.13, 0.2, '#ffa414', 0.01], [0.02, 0.18, '#ffe04a', 0.035]] as const) b.move(x, 0.13, z, () => dye(b, c, 0, 2).lathe([[0, 0], [0.05, h * 0.25], [0.034, h * 0.6], [0, h]], 6));
    })));
    // La bêche : lame et aileron de bronze, poignée en béquille.
    b.move(0.42, 0, 0.2, () => b.roll(0.13, () => b.pitch(-0.14, () => b.turn(-0.25, () => {
      const [bronze, shine] = ['#e39a35', '#ffd98a'];
      plate(b, [[-0.13, 0.06], [0.0, 0.0], [0.13, 0.06], [0.13, 0.4], [-0.13, 0.4]], 0.045, bronze, { by: 0.018, edge: shine, side: '#9c5f1e' });
      plate(b, [[-0.13, 0.09], [-0.1, 0.09], [-0.1, 0.33], [-0.13, 0.36]], 0.24, bronze, { by: 0.01, edge: shine });
      plate(b, [[-0.05, 0.3], [0.05, 0.3], [0.06, 0.52], [-0.06, 0.52]], 0.12, mix(bronze, '#8a4f18', 0.25), { by: 0.02, edge: shine });
      b.move(0, 0.44, 0, () => haft(b, 0.86, 0.043, '#e0b076'));
      b.move(0, 1.32, 0, () => { rod3(b, [-0.15, 0, 0], [0.15, 0, 0], 0.046, '#c98d50', 9); });
      wrap(b, 0.54, 0.05, 3, 0.032);
    }))));
    rush(b, 0.24, -0.36, 1.12, -0.03, 1.15);
    rush(b, -0.52, -0.2, 0.74, 0.1, 1.0);
  });
  return b.build(0.45);
};

/** Vannes : le tablier levé à la crémaillère, et l'eau verte qui file dessous. */
const sluice = (): MeshData => {
  const b = new Builder(2123);
  const [oak, pale, iron] = ['#8f6a45', '#c49662', '#59666b'];
  front(b, -0.36, () => {
    // Les berges de vase et leurs pierres, le seuil.
    for (const s of [-1, 1]) {
      hewnBank(b, s);
      for (const [x, z, r] of [[0.54, 0.42, 0.13], [0.47, 0.58, 0.09]]) b.move(s * x, 0, z, () => hewn(b, [[r, 0, '#a5a594'], [r * 1.05, r * 0.5, '#a5a594'], [r * 0.7, r * 0.95, '#c9c7b3'], [0, r, '#dedbc8']], 7, { rough: 0.1, spin: x + s }));
    }
    dye(b, oak, 0).move(0, 0, 0.02, () => b.box(0.84, 0.12, 0.16, { bevel: 0.02 }));
    // L'eau : elle passe sous le tablier, bombe sur le seuil et s'étale.
    const flow: ReadonlyArray<readonly [number, number, number, string]> = [[-0.3, 0.27, 0.36, '#2f8f7c'], [0.0, 0.25, 0.36, '#37a089'], [0.12, 0.21, 0.35, '#5cc3a6'], [0.24, 0.08, 0.37, '#8fe3c8'], [0.36, 0.045, 0.42, '#49ae96'], [0.62, 0.03, 0.46, '#3f9f8a']];
    for (let k = 1; k < flow.length; k++) for (let i = 0; i < 6; i++) {
      const at = ([z, y, w]: readonly [number, number, number, string], q: number): Vec3 => [(-1 + q / 3) * w, y + Math.sin(q * 2.1 + z * 9) * 0.008, z + Math.sin(q * 1.7) * 0.02];
      dye(b, i % 2 ? flow[k][3] : mix(flow[k][3], '#d6fff0', 0.2), 0.02, 1).face([at(flow[k], i), at(flow[k], i + 1), at(flow[k - 1], i + 1), at(flow[k - 1], i)]);
    }
    for (let i = 0; i < 6; i++) { const w = 0.46; const at = (q: number): number => (-1 + q / 3) * w; dye(b, '#2f8f7c', 0, 1).face([[at(i), 0, 0.64], [at(i + 1), 0, 0.64], [at(i + 1), 0.03, 0.62], [at(i), 0.03, 0.62]]); }
    for (let k = 0; k < 12; k++) { const x = -0.34 + k * 0.062; dye(b, k % 2 ? '#ffffff' : '#dcfff2', 0).move(x, 0.06 + (k % 3) * 0.012, 0.33 + Math.sin(k * 2.2) * 0.045, () => b.ball(0.05 + (k % 3) * 0.012, 0.04, 0.045, { detail: 0, flat: true })); }
    // Les deux montants et leur chapeau.
    for (const s of [-1, 1]) {
      dye(b, oak, 0.02).move(s * 0.43, 0, 0, () => b.box(0.14, 1.12, 0.17, { bevel: 0.022 }));
      dye(b, pale, 0).move(s * 0.43, 1.12, 0, () => b.box(0.17, 0.05, 0.2, { bevel: 0.016 }));
      for (const y of [0.42, 0.86]) dye(b, iron, 0).move(s * 0.43, y, 0, () => b.box(0.155, 0.045, 0.185, { bevel: 0.008 }));
    }
    dye(b, pale, 0).move(0, 0.92, 0, () => b.box(0.74, 0.13, 0.16, { bevel: 0.022 }));
    // Le tablier : cinq planches, deux pentures, relevé d'une main.
    for (let k = 0; k < 5; k++) dye(b, k % 2 ? '#b98451' : '#cf9c64', 0.02).move(-0.284 + k * 0.142, 0.36, -0.01, () => b.box(0.136, 0.44, 0.06, { bevel: 0.012 }));
    for (const y of [0.42, 0.68]) dye(b, iron, 0).move(0, y, 0.03, () => b.box(0.7, 0.05, 0.024, { bevel: 0.006 }));
    for (const x of [-0.28, -0.14, 0.14, 0.28]) for (const y of [0.445, 0.705]) dye(b, '#aebbc0', 0).move(x, y, 0.044, () => b.ball(0.015, 0.015, 0.012, { detail: 0 }));
    // La mousse mouillée au bas des planches.
    for (let k = 0; k < 9; k++) { const x = -0.33 + k * 0.074; dye(b, k % 2 ? '#6f9f4a' : '#8fbf52', 0.03).face([[x, 0.36 + 0.07 + (k % 3) * 0.03, 0.0225], [x, 0.355, 0.0225], [x + 0.076, 0.355, 0.0225], [x + 0.076, 0.41, 0.0225]]); }
    // La crémaillère, le pignon et sa manivelle.
    b.move(0, 0, 0.1, () => {
      const rack: Point[] = [[-0.05, 0.62], [0.03, 0.62]];
      for (let k = 0; k < 9; k++) rack.push([0.03, 0.66 + k * 0.08], [0.075, 0.68 + k * 0.08], [0.075, 0.7 + k * 0.08], [0.03, 0.72 + k * 0.08]);
      rack.push([0.03, 1.42], [-0.05, 1.42]);
      plate(b, rack, 0.045, '#8d9ba1', { by: 0.008, edge: '#d6e0e3', side: iron });
      b.move(0.175, 1.0, 0, () => {
        const cog = Array.from({ length: 10 }, (_, k): Point[] => [[0, 0.075], [0.18, 0.115], [0.42, 0.115], [0.6, 0.075]].map(([f, r]): Point => { const a = ((k + f) / 10) * TAU; return [Math.cos(a) * r, Math.sin(a) * r]; })).flat();
        plate(b, cog, 0.06, '#c98a3c', { by: 0.01, edge: '#ffd590', side: '#7d4f1c' });
        dye(b, iron, 0).pitch(Math.PI / 2, () => b.cylinder(0.034, 0.03, 0.2, 9));
        b.move(0, 0, 0.17, () => b.roll(-0.75, () => { dye(b, iron, 0).box(0.05, 0.26, 0.035, { bevel: 0.008 }); b.move(0, 0.24, 0, () => rod3(b, [0, 0, 0], [0, 0, 0.16], 0.034, '#e6b878', 8)); }));
      });
    });
    rush(b, -0.6, 0.2, 0.78, 0.1, 1.05);
    rush(b, 0.6, 0.06, 0.62, -0.14, 0.95);
  });
  return b.build(0.45);
};
/** Une berge de vase, du côté `s`. */
function hewnBank(b: Builder, s: number): void {
  b.move(s * 0.55, 0, 0.12, () => hewn(b, [[0.22, 0, '#7c6243'], [0.2, 0.12, '#8a6e4b'], [0.13, 0.2, '#8fa54c'], [0, 0.22, '#a9bf5c']], 9, { rough: 0.08, squash: 1.7 }));
}

/** Drague : la chaîne à godets qui remonte le fond du marais. */
const dredge = (): MeshData => {
  const b = new Builder(2124);
  const [lead, zinc, lip, iron, brass] = ['#c9573a', '#93a7ad', '#e9f2f3', '#3f565b', '#e6ae45'];
  const ores = ['#d9d5c6', '#e08a4c', '#b9bfb8', '#7fb6c9'] as const;
  const stone = (x: number, y: number, z: number, q: number, k: number): void => void b.move(x, y, z, () => b.turn(k * 1.3, () => dye(b, ores[k % 4], 0.05).ball(q, q * 0.8, q * 0.9, { detail: 0, flat: true, rough: 0.1, under: 0.8 })));
  front(b, -0.3, () => {
    b.move(-0.4, 0, 0.02, () => pool(b, 0.4, 0.36, [[-0.02, 0.05, 0.16]], { water: '#3c8f78' }));
    // Le ponton riveté, et le chevalet qui tient la tête.
    dye(b, iron, 0).move(0.3, 0, -0.04, () => b.box(0.66, 0.15, 0.56, { bevel: 0.026 }));
    dye(b, brass, 0).move(0.3, 0.1, 0.236, () => b.box(0.67, 0.02, 0.016, { bevel: 0 }));
    for (let k = 0; k < 4; k++) dye(b, '#a9bcc0', 0).move(0.03 + k * 0.1, 0.06, 0.24, () => b.ball(0.014, 0.014, 0.01, { detail: 0 }));
    const [ax, ay] = [0.3, 0.99];
    for (const z of [-0.2, 0.16]) for (const x of [0.06, 0.56]) { dye(b, lead, 0.02); bar(b, [x, 0.13, z], [ax, ay, z], 0.055, 0.045, [1, 0, 0], z > 0 ? 0.01 : 0); }
    for (const z of [0.16]) { dye(b, lead, 0); bar(b, [0.155, 0.45, z], [0.455, 0.45, z], 0.045, 0.04, [0, 1, 0], 0.008); }
    // L'élinde, à pente raide, ses tambours, ses godets.
    b.move(-0.42, 0.25, -0.02, () => b.roll(Math.atan2(ay - 0.25, ax + 0.42), () => {
      const long = Math.hypot(ay - 0.25, ax + 0.42);
      for (const z of [-0.115, 0.115]) {
        dye(b, lead, 0).move(long / 2, -0.045, z, () => b.box(long, 0.09, 0.035, { bevel: 0.01 }));
        for (const y of [-0.135, 0.135]) dye(b, iron, 0).move(long / 2, y, z * 0.7, () => b.box(long * 0.98, 0.026, 0.03, { bevel: 0, middle: true }));
      }
      for (const x of [0, long]) b.move(x, 0, -0.14, () => b.pitch(Math.PI / 2, () => { dye(b, iron, 0).cylinder(0.125, 0.125, 0.28, 12); }));
      const cup = (x: number, y: number, a: number, full: number, k: number): void => {
        b.move(x, y, 0, () => b.roll(a, () => b.size(0.92, 1, 1.12, () => {
          dye(b, k % 2 ? zinc : '#a7babf', 0).lathe([[0, 0], [0.1, 0.02], [0.14, 0.19]], 10);
          dye(b, lip, 0).lathe([[0.138, 0.17], [0.162, 0.2], [0.13, 0.218]], 10);
          dye(b, full ? '#8a7a66' : '#33464a', 0).lathe(full ? [[0.135, 0.19], [0, 0.23]] : [[0.13, 0.215], [0, 0.05]], 10);
          for (let i = 0; i < full; i++) { const q = i * 2.4 + k; const f = i ? 0.075 : 0; stone(Math.sin(q) * f, 0.24 - (i ? 0.015 : -0.02), Math.cos(q) * f, 0.052, i + k); }
        })));
      };
      for (let k = 0; k < 4; k++) cup(0.02 + k * 0.265, 0.17, -0.98, 3, k);
      for (let k = 0; k < 2; k++) cup(0.4 + k * 0.29, -0.17, Math.PI - 1.2, 0, k);
      cup(long + 0.17, 0.05, -2.3, 0, 1);
    }));
    // La roue de commande, en laiton, tournée vers l'œil.
    b.move(ax, ay, 0.225, () => {
      const cog = Array.from({ length: 10 }, (_, k): Point[] => [[0, 0.17], [0.2, 0.21], [0.45, 0.21], [0.65, 0.17]].map(([f, q]): Point => { const a = ((k + f) / 10) * TAU; return [Math.cos(a) * q, Math.sin(a) * q]; })).flat();
      plate(b, cog, 0.06, brass, { by: 0.012, edge: '#ffe09a', side: '#8a5a20' });
      for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU + 0.3; paint(b, arc(0.033, 8).slice(0, 8).map(([x, y]): Point => [x + Math.cos(a) * 0.105, y + Math.sin(a) * 0.105]), 0.032, '#5a3c18'); }
      dye(b, iron, 0).pitch(Math.PI / 2, () => b.lathe([[0.055, 0.02], [0.05, 0.06], [0, 0.065]], 10));
    });
    // Ce qu'elle a remonté.
    for (const [x, y, k] of [[0.6, 0.72, 0], [0.63, 0.55, 1], [0.58, 0.42, 3]]) stone(x, y, 0.0, 0.055, k);
    for (let k = 0; k < 12; k++) { const [a, f] = [k * 2.4, Math.sqrt((k + 0.2) / 12)]; stone(0.5 + Math.sin(a) * f * 0.2, 0.2 - f * 0.14 + (k % 2) * 0.02, 0.36 + Math.cos(a) * f * 0.15, 0.092 - (k % 3) * 0.012, k); }
    rush(b, -0.68, -0.12, 0.66, 0.12, 0.95);
  });
  return b.build(0.45);
};

/** Hydroglisseur : une coque plate, une grande hélice dans sa cage, deux gouvernails. */
const airboat = (): MeshData => {
  const b = new Builder(2125);
  const [mint, cream, coral, chrome, teak] = ['#5fc4b2', '#fdf2da', '#ee6248', '#dfe7ea', '#c98a50'];
  front(b, -0.5, () => {
    b.turn(0.5, () => pool(b, 0.66, 0.5, [[-0.25, 0.3, 0.1]]));
    b.move(0, 0.04, 0.02, () => {
      // La coque : fond plat, avant relevé.
      const hull: ReadonlyArray<readonly [number, number, number, number]> = [[-0.6, 0.3, 0.0, 0.2], [0.05, 0.325, 0.0, 0.2], [0.4, 0.31, 0.02, 0.215], [0.6, 0.27, 0.1, 0.25], [0.74, 0.2, 0.22, 0.3]];
      const band = (f0: number, f1: number, color: string, out: number): void => {
        for (let k = 1; k < hull.length; k++) for (const s of [-1, 1]) {
          const at = ([z, w, lo, hi]: readonly [number, number, number, number], f: number): Vec3 => [s * (w * (0.86 + 0.14 * f) + out), lo + (hi - lo) * f, z];
          const quad = [at(hull[k], f0), at(hull[k - 1], f0), at(hull[k - 1], f1), at(hull[k], f1)];
          dye(b, color, 0).face(s > 0 ? quad : quad.reverse());
        }
      };
      band(0, 0.62, mint, 0);
      band(0.62, 1, cream, 0.012);
      band(0.54, 0.66, coral, 0.016);
      for (let k = 1; k < hull.length; k++) {
        const [p, q] = [hull[k - 1], hull[k]];
        dye(b, k > 2 ? cream : teak, 0.02).face([[-q[1], q[3], q[0]], [q[1], q[3], q[0]], [p[1], p[3], p[0]], [-p[1], p[3], p[0]]]);
        dye(b, mint, 0).face([[-p[1] * 0.86, p[2], p[0]], [p[1] * 0.86, p[2], p[0]], [q[1] * 0.86, q[2], q[0]], [-q[1] * 0.86, q[2], q[0]]]);
      }
      const [z1, w1, lo1, hi1] = hull[4];
      dye(b, cream, 0).face([[-w1 * 0.86, lo1, z1], [w1 * 0.86, lo1, z1], [w1, hi1, z1], [-w1, hi1, z1]]);
      dye(b, mint, 0).face([[0.26, 0, -0.6], [-0.26, 0, -0.6], [-0.3, 0.2, -0.6], [0.3, 0.2, -0.6]]);
      // Le plat-bord chromé, un phare.
      for (const s of [-1, 1]) dye(b, chrome, 0, 1).tube(hull.map(([z, w, , hi]): Vec3 => [s * w, hi + 0.012, z]), 0.018, 5);
      b.move(0, 0.3, 0.56, () => { b.pitch(Math.PI / 2, () => dye(b, chrome, 0, 1).lathe([[0, -0.06], [0.05, -0.04], [0.062, 0.04], [0.046, 0.05]], 10)); b.move(0, 0, 0.028, () => b.pitch(Math.PI / 2, () => dye(b, '#ffe08a', 0, 2).lathe([[0.046, 0.022], [0, 0.034]], 10))); });
      // Le siège, haut perché, et le manche.
      for (const x of [-0.12, 0.12]) for (const z of [-0.02, 0.2]) rod3(b, [x * 1.25, 0.2, z], [x, 0.42, z * 0.9], 0.016, chrome, 5);
      dye(b, coral, 0).move(0, 0.4, 0.09, () => b.box(0.34, 0.085, 0.27, { bevel: 0.03 }));
      dye(b, coral, 0).move(0, 0.45, -0.05, () => b.pitch(-0.16, () => b.box(0.34, 0.27, 0.08, { bevel: 0.03 })));
      dye(b, cream, 0).move(0, 0.5, -0.006, () => b.pitch(-0.16, () => b.box(0.21, 0.15, 0.02, { bevel: 0.008 })));
      dye(b, chrome, 0, 1).tube([[0.22, 0.2, 0.16], [0.24, 0.42, 0.2], [0.23, 0.56, 0.18]], 0.016, 5);
      dye(b, '#33302e', 0).move(0.23, 0.58, 0.18, () => b.lathe([[0, -0.04], [0.032, -0.015], [0.03, 0.02], [0, 0.036]], 8));
      // Le moteur, l'hélice et sa cage.
      b.move(0, 0.76, -0.36, () => {
        const r = 0.46;
        for (const x of [-0.17, 0.17]) { dye(b, mint, 0); bar(b, [x * 1.3, -0.56, 0.0], [x * 0.35, -0.04, 0], 0.045, 0.05, [1, 0, 0], 0.01); }
        // Le moteur en étoile, derrière ; l'hélice tourne juste sous la grille.
        dye(b, cream, 0).move(0, 0, -0.1, () => b.pitch(Math.PI / 2, () => b.lathe([[0.09, -0.06], [0.1, 0.05], [0.055, 0.1], [0.05, 0.17], [0, 0.18]], 11)));
        for (let k = 0; k < 7; k++) b.roll((k / 7) * TAU + 0.5, () => dye(b, '#8d999e', 0).move(0, 0.08, -0.1, () => b.box(0.05, 0.08, 0.08, { bevel: 0 })));
        b.move(0, 0, -0.012, () => b.roll(0.7, () => {
          for (const s of [0, Math.PI]) b.roll(s, () => {
            plate(b, [[-0.03, 0.03], [0.03, 0.03], [0.085, 0.16], [0.08, 0.32], [-0.06, 0.32], [-0.055, 0.16]], 0.034, '#f0b160', { by: 0.012, edge: '#ffdfa8' });
            plate(b, [[-0.061, 0.31], [0.081, 0.31], [0.065, 0.395], [0.01, 0.42], [-0.044, 0.395]], 0.037, coral, { by: 0.01, edge: '#ff9f86' });
          });
        }));
        for (const [z, q] of [[-0.17, r], [0.02, r]]) b.move(0, 0, z, () => { dye(b, z > 0 ? cream : '#bcc8cc', 0); wire(b, arc(q, 24), z > 0 ? 0.03 : 0.018, z > 0 ? 6 : 4); });
        dye(b, chrome, 0);
        for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; b.tube([[Math.cos(a) * r, Math.sin(a) * r, -0.17], [Math.cos(a) * r, Math.sin(a) * r, 0.02]], 0.01, 3); }
        for (const q of [0.31, 0.17]) b.move(0, 0, 0.035, () => { dye(b, chrome, 0, 1); wire(b, arc(q, 16), 0.0075, 3); });
        for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.2; dye(b, chrome, 0, 1).tube([[Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.035], [Math.cos(a) * r, Math.sin(a) * r, 0.03]], 0.0075, 3); }
        // Les gouvernails.
        for (const x of [-0.19, 0.19]) b.move(x, -0.03, -0.3, () => b.turn(0.22, () => { dye(b, coral, 0).box(0.03, 0.66, 0.2, { bevel: 0.008, middle: true }); }));
      });
    });
    b.turn(0.5, () => { rush(b, 0.6, 0.02, 0.7, -0.1, 1.0); rush(b, 0.52, 0.18, 0.46, -0.05, 0.85); pad(b, 0.18, 0.4, 0.1, 1.2, '#ffa9bd'); });
  });
  return b.build(0.4);
};

/** Algues nourricières : elles tournent dans leur cylindre de lumière, on les mange au bol. */
const algae = (): MeshData => {
  const b = new Builder(2126);
  const [shell, shade, aqua] = ['#fbf6ee', '#ccd8dc', '#9ff5e4'];
  front(b, -0.1, () => {
    // Un nénuphar de céramique porte le tout.
    const n = 24;
    const leaf = (k: number, f: number, y: number): Vec3 => { const a = -0.42 + ((k / n) * (TAU - 0.34)); const q = 0.66 * f * (1 + 0.02 * Math.sin(k * 2)); return [Math.sin(a) * q, y, Math.cos(a) * q * 0.88]; };
    for (let k = 0; k < n; k++) {
      dye(b, k % 2 ? '#8fcfa6' : '#a4dbb4', 0).face([[0, 0.05, 0], leaf(k, 0.92, 0.05), leaf(k + 1, 0.92, 0.05)]);
      dye(b, '#d4f3d2', 0).face([leaf(k, 0.92, 0.05), leaf(k, 1, 0.085), leaf(k + 1, 1, 0.085), leaf(k + 1, 0.92, 0.05)]);
      dye(b, '#6fb58c', 0).face([leaf(k, 0.86, 0), leaf(k + 1, 0.86, 0), leaf(k + 1, 1, 0.085), leaf(k, 1, 0.085)]);
    }
    b.move(-0.14, 0.05, -0.1, () => {
      const [r, low, high] = [0.29, 0.17, 1.0];
      dye(b, shell, 0).lathe([[0.34, 0], [0.37, 0.05], [0.36, 0.12], [0.315, 0.17], [0.27, 0.175]], 22);
      dye(b, aqua, 0, 3).lathe([[0.372, 0.06], [0.38, 0.068], [0.38, 0.095], [0.37, 0.103]], 22);
      // Le verre ne se voit pas : on ne montre que la paroi du fond, et des reflets devant.
      dye(b, '#157a5c', 0, 3).lathe([[r, high], [r, 0.6], [r, low]], 22);
      dye(b, '#2fb98a', 0, 3).lathe([[r, low + 0.006], [0, low + 0.01]], 18);
      const wall = (a: number, y: number, q = r + 0.004): Vec3 => [Math.sin(a) * q, y, Math.cos(a) * q];
      for (const [a, w, y0, y1, c] of [[-0.72, 0.13, 0.26, 0.93, '#ffffff'], [-0.42, 0.05, 0.34, 0.93, '#dffcf3'], [0.95, 0.07, 0.22, 0.6, '#c9f7ea']] as const) dye(b, c, 0, 1).face([wall(a - w / 2, y0 + 0.03), wall(a + w / 2, y0), wall(a + w / 2, y1), wall(a - w / 2, y1 - 0.03)]);
      // Les algues : trois rubans qui montent en vrille, leurs frondes, des bulles.
      for (let s = 0; s < 3; s++) {
        const m = 22;
        const at = (k: number, side: number): Vec3 => { const f = k / m; const a = s * (TAU / 3) + f * 5.4; const q = 0.13 + 0.07 * Math.sin(f * Math.PI); const w = 0.06 * Math.sin(Math.PI * (0.08 + f * 0.9)); return [Math.sin(a) * q, low + 0.03 + f * 0.76 + side * w, Math.cos(a) * q]; };
        for (let k = 0; k < m; k++) {
          const quad = [at(k, -1), at(k + 1, -1), at(k + 1, 1), at(k, 1)];
          dye(b, ['#8dff4a', '#4fe07a', '#c9ff6a'][s], 0.06, 3).face(quad).face([...quad].reverse(), 0.85);
          if (k % 3 === 1) { const p = at(k, 1); const l = Math.hypot(p[0], p[2]); dye(b, '#d6ff7a', 0.05, 3).blade(p, [p[0] / l, 1.1, p[2] / l], 0.13, 0.05, [p[0], 0.3, p[2]]); }
        }
      }
      for (const [x, y, z, q] of [[0.1, 0.42, 0.2, 0.026], [-0.03, 0.62, 0.22, 0.034], [0.14, 0.78, 0.16, 0.024], [0.02, 0.88, 0.2, 0.03], [-0.12, 0.34, 0.18, 0.02]]) dye(b, '#eafff4', 0, 3).move(x, y, z, () => b.ball(q));
      // Le couvercle, son fil de lumière, son tuyau.
      dye(b, shell, 0).lathe([[0.27, high - 0.02], [0.32, high - 0.02], [0.335, high + 0.02], [0.32, high + 0.08], [0.2, high + 0.13], [0, high + 0.14]], 22);
      dye(b, aqua, 0, 3).lathe([[0.333, high + 0.016], [0.342, high + 0.024], [0.342, high + 0.046], [0.33, high + 0.054]], 22);
      dye(b, '#cf9a5f', 0).move(0, high + 0.13, 0, () => b.lathe([[0.075, 0], [0.085, 0.03], [0.05, 0.06], [0, 0.065]], 12));
      dye(b, shade, 0).tube(curve([[0.2, high + 0.1, 0.08], [0.32, high + 0.14, 0.14], [0.42, high + 0.02, 0.17], [0.42, 0.7, 0.17]], 3), 0.026, 6);
      dye(b, aqua, 0, 3).move(0.42, 0.67, 0.17, () => b.lathe([[0, -0.02], [0.034, 0], [0.034, 0.05], [0.026, 0.06]], 8));
    });
    // Le bol, sa crème verte, sa cuiller.
    b.move(0.34, 0.05, 0.28, () => {
      dye(b, shell, 0).lathe([[0.09, 0], [0.11, 0.02], [0.2, 0.1], [0.235, 0.2], [0.215, 0.2], [0.19, 0.15]], 20);
      dye(b, '#5ed65a', 0, 3).lathe([[0.2, 0.165], [0.12, 0.18], [0, 0.19]], 16);
      for (let k = 0; k < 9; k++) { const a = k * 0.72; const q = 0.03 + k * 0.012; dye(b, '#d8ff8a', 0, 3).face([[Math.sin(a) * q, 0.194, Math.cos(a) * q], [Math.sin(a + 0.1) * (q + 0.035), 0.192, Math.cos(a + 0.1) * (q + 0.035)], [Math.sin(a + 0.82) * (q + 0.047), 0.191, Math.cos(a + 0.82) * (q + 0.047)], [Math.sin(a + 0.72) * (q + 0.012), 0.194, Math.cos(a + 0.72) * (q + 0.012)]]); }
      dye(b, '#cf9a5f', 0).tube([[0.05, 0.2, -0.02], [0.18, 0.28, -0.06], [0.32, 0.38, -0.1]], [0.022, 0.018, 0.026], 6);
    });
  });
  return b.build(0.35);
};

export const GREEN_FINDS: Record<string, () => MeshData> = {
  'find:seeds': seeds,
  'find:jars': jars,
  'find:stirrup': stirrup,
  'find:reaper': reaper,
  'find:fertilizer': fertilizer,
  'find:glowwheat': glowwheat,
  'find:trails': trails,
  'find:adze': adze,
  'find:charcoal': charcoal,
  'find:sawblade': sawblade,
  'find:camouflage': camouflage,
  'find:treehouse': treehouse,
  'find:stilts': stilts,
  'find:peat': peat,
  'find:sluice': sluice,
  'find:dredge': dredge,
  'find:airboat': airboat,
  'find:algae': algae,
};
