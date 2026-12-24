import { along, facing, TAU, upright } from '../buildings.ts';
import { cross, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Ce que l'on découvre aux trois derniers âges, en objets : la fonte et le laiton, puis la tôle peinte, puis l'alliage blanc.
 *
 * Comme les ordres, ils se voient d'abord grands comme un ongle sur un fond presque noir : une silhouette, quatre couleurs,
 * des arêtes claires. `front` les met face à l'appareil du studio, x vers la droite de l'image et z vers l'œil.
 */

type Point = readonly [number, number];
type Line = readonly Point[];

const TURN = 0.62;
const front = (b: Builder, yaw: number, draw: () => void): Builder => b.turn(yaw - TURN, draw);

// Industriel : fonte, laiton, brique.
const IRON = '#5f727e';
const IRON_EDGE = '#a9bfca';
const STEEL = '#c3ced4';
const BRIGHT = '#f2f7f8';
const BRASS = '#e6a83e';
const BRASS_EDGE = '#ffe09a';
const COPPER = '#d9804a';
const WALNUT = '#a5602f';
const WALNUT_EDGE = '#dc9a5c';
const LEATHER = '#b06a38';
const EBONY = '#3b3432';
const ROPE = '#f6e3b0';
const PAPER = '#fff1d2';
const CREAM = '#fff1d6';

// Atomique : tôle peinte, chrome, bakélite.
const SHELLAC = '#fbf1dd';
const MINT = '#7fd0ba';
const CHROME = '#c9d4d9';

// Stellaire : alliage blanc, joints sombres.
const ALLOY = '#dde9f9';
const SHADE = '#a9bbd0';
const JOINT = '#36445a';

// ------------------------------------------------------------- outils

/** Une matière sans hasard ni neige. */
const dye = (b: Builder, color: string, glow: Glow = 0, vary = 0.012): Builder => b.use(color, { vary, snow: 0, glow });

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
  dye(b, color, glow, 0);
  const c = hue(b, color);
  for (const t of ears(line)) b.face(t.map((k): Vec3 => [line[k][0], line[k][1], z]), 1, c);
}

/** Une pièce découpée selon un contour, face à +z : ses arêtes rabattues prennent la lumière. */
function plate(b: Builder, line: Line, depth: number, color: string, o: { by?: number; edge?: string; side?: string; glow?: Glow; back?: boolean } = {}): void {
  const { by = 0.022, edge = mix(color, '#fff4dc', 0.42), side = mix(color, '#4a3a34', 0.2), glow = 0, back = true } = o;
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
  if (back) for (const t of ears(line)) b.face(t.map((k) => at(line[k], -z)).reverse(), 1, flank);
}

/** Une lame le long de y : à chaque hauteur sa demi-largeur et sa demi-épaisseur, le fil sur les bords. */
function blade(b: Builder, rows: ReadonlyArray<readonly [number, number, number]>, color: string, light: string): void {
  for (let k = 1; k < rows.length; k++) {
    const [[y0, w0, t0], [y1, w1, t1]] = [rows[k - 1], rows[k]];
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        const all: Vec3[] = [[0, y0, z * t0], [x * w0, y0, 0], [x * w1, y1, 0], [0, y1, z * t1]];
        const pts = all.filter((p, i) => i === 0 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1], p[2] - all[i - 1][2]) > 1e-5);
        if (pts.length > 2) dye(b, x < 0 ? light : color).face(x * z < 0 ? pts.reverse() : pts);
      }
    }
  }
}

/** Une pièce tournée autour de y, chaque bande de sa couleur : rayon, hauteur, couleur de la bande qui y mène. */
function spun(b: Builder, rows: ReadonlyArray<readonly [number, number, string?]>, n = 16, glow: Glow = 0): void {
  let color = '#ffffff';
  for (let k = 1; k < rows.length; k++) {
    color = rows[k][2] ?? color;
    dye(b, color, glow, 0.008);
    const [[r0, y0], [r1, y1]] = [rows[k - 1], rows[k]];
    if (r0 > 1e-4 && r1 > 1e-4) {
      b.lathe([[r0, y0], [r1, y1]], n);
      continue;
    }
    // Un fond plat est d'une seule pièce, une pointe est un éventail.
    const c = hue(b, color, 0.008);
    const at = (s: number): Vec3 => { const a = (s / n) * TAU; return r0 > r1 ? [Math.sin(a) * r0, y0, Math.cos(a) * r0] : [Math.sin(a) * r1, y1, Math.cos(a) * r1]; };
    const edge = Array.from({ length: n }, (_, s) => at(r0 > r1 ? s : n - s));
    if (Math.abs(y1 - y0) < 1e-4) b.face(edge, 1, c);
    else edge.forEach((p, s) => b.face([p, edge[(s + 1) % n], [0, r0 > r1 ? y1 : y0, 0]], 1, c));
  }
}

/** Une barre ronde de `a` à `c`, ses deux bouts chanfreinés. */
function rod(b: Builder, a: Vec3, c: Vec3, r: number, color: string, n = 10, edge = mix(color, '#ffffff', 0.4)): void {
  const l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  const e = Math.min(r * 0.35, l * 0.2);
  upright(b, a, c, () => spun(b, [[0, 0], [r - e, 0, edge], [r, e, edge], [r, l - e, color], [r - e, l, edge], [0, l, edge]], n));
}

/** Un fil le long d'un chemin. */
const wire = (b: Builder, path: readonly Vec3[], r: number, color: string, n = 5, glow: Glow = 0): void => void dye(b, color, glow).tube(path, r, n);

/** Un arc de points, pour les fils et les anses. */
const bend = (n: number, at: (f: number) => Vec3): Vec3[] => Array.from({ length: n + 1 }, (_, k) => at(k / n));

/** Un anneau dressé face à +z ; `deep` creuse son plan. Il est tracé à plat, puis relevé : le tube ne se vrille pas. Un pas de trop ferme la couture. */
const hoop = (b: Builder, rx: number, ry: number, r: number, color: string, n: number, around: number, deep: (x: number, y: number) => number = () => 0): void =>
  void b.pitch(Math.PI / 2, () => wire(b, bend(n + 1, (f) => { const a = ((f * (n + 1)) / n) * TAU; const [x, y] = [Math.cos(a) * rx, Math.sin(a) * ry]; return [x, deep(x, y), -y]; }), r, color, around));

/** Une courbe souple qui passe par ces points. */
const smooth = (pts: readonly Vec3[], n = 3): Vec3[] => {
  const q = (k: number): Vec3 => pts[Math.min(pts.length - 1, Math.max(0, k))];
  return pts.flatMap((p, k): Vec3[] => (k === pts.length - 1 ? [p] : Array.from({ length: n }, (_, i): Vec3 => {
    const t = i / n;
    const mix4 = (c: 0 | 1 | 2): number => 0.5 * (2 * q(k)[c] + (q(k + 1)[c] - q(k - 1)[c]) * t + (2 * q(k - 1)[c] - 5 * q(k)[c] + 4 * q(k + 1)[c] - q(k + 2)[c]) * t * t + (3 * q(k)[c] - q(k - 1)[c] - 3 * q(k + 1)[c] + q(k + 2)[c]) * t ** 3);
    return [mix4(0), mix4(1), mix4(2)];
  })));
};

/** Une boule posée là. */
const bead = (b: Builder, [x, y, z]: Vec3, r: number, color: string, detail = 1, glow: Glow = 0): void => void b.move(x, y, z, () => dye(b, color, glow).ball(r, r, r, { detail }));

/** Une sangle plate le long d'un chemin ; `side` donne le sens de sa largeur. */
function strap(b: Builder, path: readonly Vec3[], width: number, thick: number, color: string, side: Vec3 = [0, 0, 1]): void {
  const s = unit(side);
  const [face, edge] = [hue(b, color), hue(b, mix(color, '#fff4dc', 0.35))];
  dye(b, color);
  const rows = path.map((p, k) => {
    const d = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    const n = unit(cross(d, s));
    const at = (w: number, t: number): Vec3 => [0, 1, 2].map((q) => p[q] + s[q] * w * width * 0.5 + n[q] * t * thick * 0.5) as unknown as Vec3;
    return [at(-1, 1), at(1, 1), at(1, -1), at(-1, -1)];
  });
  for (let k = 1; k < rows.length; k++) for (let e = 0; e < 4; e++) {
    const f = (e + 1) % 4;
    b.face([rows[k - 1][f], rows[k - 1][e], rows[k][e], rows[k][f]], 1, e % 2 ? edge : face);
  }
  b.face([...rows[0]], 1, edge).face([...rows[rows.length - 1]].reverse(), 1, edge);
}

/** Un dessin posé sur une surface ronde : le contour est repris en anneaux vers son centre, pour en suivre la courbe. */
function decal(b: Builder, spot: (x: number, y: number) => Vec3, line: Line, color: string, glow: Glow = 0, rings = 3): void {
  const [cx, cy] = [line.reduce((s, p) => s + p[0], 0) / line.length, line.reduce((s, p) => s + p[1], 0) / line.length];
  const at = (k: number, f: number): Vec3 => { const [x, y] = line[k % line.length]; return spot(cx + (x - cx) * f, cy + (y - cy) * f); };
  dye(b, color, glow);
  const c = hue(b, color, 0);
  for (let r = 1; r <= rings; r++) for (let k = 0; k < line.length; k++) {
    const quad = [at(k, (r - 1) / rings), at(k, r / rings), at(k + 1, r / rings), at(k + 1, (r - 1) / rings)];
    b.face(r === 1 ? quad.slice(0, 3) : quad, 1, c);
  }
}

/** Un rond, comme contour. */
const round = (r: number, n = 14, x = 0, y = 0, squash = 1): Line => Array.from({ length: n }, (_, k): Point => [x + Math.cos((k / n) * TAU) * r, y + Math.sin((k / n) * TAU) * r * squash]);
const oblong = (w: number, h: number, x = 0, y = 0): Line => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];

// -------------------------------------------------------- âge industriel

/** Machine à vapeur : le foyer de brique, la chaudière, le cylindre, et la bielle qui lance le volant. */
const steam = (): MeshData => {
  const b = new Builder(2401);
  front(b, -0.32, () => {
    // Le massif de brique et sa dalle.
    const [w, d, high] = [1.2, 0.74, 0.2];
    dye(b, '#8f4630').move(0.05, 0, 0.03, () => b.box(w, high, d, { bevel: 0.012 }));
    const wall = (len: number): void => {
      for (let row = 0; row < 3; row++) {
        const n = Math.round(len / 0.15);
        for (let k = 0; k < n + (row % 2); k++) {
          const [x0, x1] = [k - (row % 2) / 2, k + 1 - (row % 2) / 2].map((q) => Math.min(len / 2, Math.max(-len / 2, (q / n - 0.5) * len)));
          dye(b, ['#cf6a48', '#bb5638', '#dd8058'][(k * 2 + row) % 3], 0, 0.05).face([[x0 + 0.007, row * 0.066 + 0.008, 0.006], [x1 - 0.007, row * 0.066 + 0.008, 0.006], [x1 - 0.007, row * 0.066 + 0.06, 0.006], [x0 + 0.007, row * 0.066 + 0.06, 0.006]]);
        }
      }
    };
    b.move(0.05, 0, 0.03 + d / 2, () => wall(w));
    b.move(0.05 + w / 2, 0, 0.03, () => b.turn(Math.PI / 2, () => wall(d)));
    dye(b, '#ecdcc0').move(0.05, high, 0.03, () => b.box(w + 0.07, 0.055, d + 0.07, { bevel: 0.014 }));
    // La gueule du foyer.
    b.move(-0.27, 0.012, 0.03 + d / 2, () => {
      const arch: Line = [[-0.15, 0], [0.15, 0], [0.15, 0.08], [0.1, 0.155], [0, 0.182], [-0.1, 0.155], [-0.15, 0.08]];
      plate(b, arch, 0.05, IRON, { by: 0.012, edge: IRON_EDGE, back: false });
      paint(b, inset(arch, 0.03), 0.027, '#ffc22e', 2);
      for (const x of [-0.05, 0, 0.05]) paint(b, oblong(0.016, 0.14, x, 0.082), 0.03, '#3d4c56');
    });
    const deck = high + 0.055;

    // La chaudière, couchée sur deux berceaux.
    b.move(0, deck + 0.29, -0.12, () => {
      const r = 0.225;
      b.move(-0.54, 0, 0, () => b.roll(-Math.PI / 2, () => {
        const green = '#3f8d74';
        spun(b, [[0, -0.05], [r * 0.6, -0.035, BRASS], [r * 0.94, 0, BRASS_EDGE], [r, 0.02, BRASS], [r, 0.66, green], [r * 0.94, 0.7, BRASS_EDGE], [r * 0.6, 0.735, BRASS], [0, 0.75, BRASS]], 16);
        for (const y of [0.05, 0.31, 0.6]) spun(b, [[r + 0.016, y], [r + 0.016, y + 0.042, BRASS], [r, y + 0.05, BRASS_EDGE]], 16);
      }));
      for (const x of [-0.36, 0]) dye(b, IRON).move(x, -0.29, 0, () => b.box(0.08, 0.16, 0.36, { bevel: 0.012 }));
      // La cheminée, sa couronne et sa vapeur.
      b.move(-0.37, 0.18, 0, () => {
        spun(b, [[0.13, 0], [0.09, 0.08, IRON_EDGE], [0.082, 0.33, IRON], [0.09, 0.33, BRASS_EDGE], [0.14, 0.41, BRASS], [0.146, 0.45, BRASS_EDGE], [0.112, 0.46, BRASS_EDGE], [0.09, 0.37, EBONY]], 13);
      });
      for (const [x, y, q] of [[-0.35, 0.67, 0.085], [-0.2, 0.74, 0.12], [0.03, 0.76, 0.135], [0.24, 0.83, 0.085]]) bead(b, [x, y, 0], q, '#f7f6f1');
      // Le dôme de prise de vapeur et son manomètre.
      b.move(-0.02, 0.2, 0, () => {
        spun(b, [[0.095, 0], [0.085, 0.03, BRASS_EDGE], [0.085, 0.09, BRASS], [0.06, 0.135, BRASS_EDGE], [0.02, 0.15, BRASS_EDGE], [0.018, 0.2, BRASS]], 12);
        b.move(0, 0.235, 0.02, () => b.pitch(Math.PI / 2 - 0.25, () => {
          spun(b, [[0, -0.02], [0.075, -0.02, BRASS], [0.075, 0.018, BRASS], [0.06, 0.026, BRASS_EDGE], [0, 0.022, '#fffaf0']], 13);
        }));
        b.move(0, 0.235, 0.02, () => b.pitch(-0.25, () => b.roll(-0.7, () => paint(b, [[-0.009, -0.015], [0.009, -0.015], [0, 0.045]], 0.025, '#c8321f'))));
      });
    });

    // Le volant, un peu détaché, et son palier.
    const [cx, cy, cz, big] = [0.33, deck + 0.41, 0.19, 0.39];
    dye(b, IRON).move(cx, deck, 0.03, () => b.box(0.16, 0.44, 0.09, { bevel: 0.014, taper: 0.6 }));
    b.move(cx, cy, cz, () => {
      const red = '#d8432c';
      b.pitch(Math.PI / 2, () => {
        spun(b, [[big * 0.79, -0.04], [big, -0.04, '#a92f1e'], [big, 0.04, '#f07a55'], [big * 0.96, 0.05, '#ffb08a'], [big * 0.82, 0.05, red], [big * 0.79, 0.04, '#ffb08a'], [big * 0.79, -0.04, '#a92f1e']], 24);
        spun(b, [[0.075, -0.09], [0.075, 0.07, BRASS], [0.055, 0.085, BRASS_EDGE], [0, 0.085, BRASS]], 12);
      });
      for (let k = 0; k < 5; k++) b.roll((k / 5) * TAU + 0.35, () => b.move(0, 0.05, 0, () => dye(b, red).box(0.062, big * 0.8 - 0.05, 0.05, { bevel: 0, taper: 0.72, taperZ: 1 })));
    });

    // Le cylindre, la tige, et la bielle jusqu'au maneton.
    const z = cz + 0.14;
    dye(b, IRON).move(-0.36, deck, z - 0.02, () => b.box(0.24, 0.34, 0.12, { bevel: 0.014, taper: 0.8, taperZ: 1 }));
    b.move(-0.52, cy, z, () => b.roll(-Math.PI / 2, () => spun(b, [[0, 0], [0.105, 0, BRASS], [0.115, 0.012, BRASS_EDGE], [0.115, 0.045, BRASS], [0.09, 0.045, BRASS_EDGE], [0.09, 0.27, COPPER], [0.115, 0.27, BRASS], [0.115, 0.305, BRASS], [0.1, 0.315, BRASS_EDGE], [0, 0.315, BRASS]], 13)));
    rod(b, [-0.21, cy, z], [-0.06, cy, z], 0.024, BRIGHT, 8);
    dye(b, BRASS).move(-0.05, cy - 0.055, z, () => b.box(0.09, 0.11, 0.09, { bevel: 0.014 }));
    const pin: Vec3 = [cx + 0.17, cy + 0.17, z + 0.03];
    const from: Vec3 = [-0.05, cy, z + 0.06];
    const l = Math.hypot(pin[0] - from[0], pin[1] - from[1]);
    b.move(from[0], from[1], z + 0.06, () => b.roll(Math.atan2(pin[1] - from[1], pin[0] - from[0]), () => {
      plate(b, [[0, -0.022], [l, -0.032], [l, 0.032], [0, 0.022]], 0.034, STEEL, { by: 0.01, edge: '#ffffff' });
      for (const [x, r] of [[0, 0.045], [l, 0.062]]) b.move(x, 0, -0.022, () => b.pitch(Math.PI / 2, () => spun(b, [[r, 0], [r, 0.045, STEEL], [r * 0.75, 0.056, '#ffffff'], [r * 0.45, 0.058, STEEL], [0, 0.066, BRASS]], 10)));
    }));
    rod(b, [pin[0], pin[1], cz], [pin[0], pin[1], z + 0.05], 0.03, STEEL, 8);
  });
  return b.build(0.4);
};

/** Une boîte de fer-blanc debout : ses bourrelets, son étiquette, et ce que l'on y a peint. */
function tin(b: Builder, r: number, h: number, label: string, draw: (spot: (lift: number) => (x: number, y: number) => Vec3) => void, open = false): void {
  const rim = r + 0.012;
  const n = 18;
  spun(b, [[0, 0], [rim, 0, STEEL], [rim, 0.034, STEEL], [r, 0.048, BRIGHT], [r, h * 0.2, STEEL], [r, h * 0.26, '#fff3cf'], [r, h * 0.74, label], [r, h * 0.8, '#fff3cf'], [r, h - 0.048, STEEL], [rim, h - 0.034, BRIGHT], [rim, h, STEEL], [r - 0.022, h, '#ffffff'], [r - 0.026, h - 0.03, STEEL]], n);
  if (!open) spun(b, [[r - 0.026, h - 0.03], [r * 0.7, h - 0.03, STEEL], [r * 0.62, h - 0.016, '#ffffff'], [0, h - 0.016, '#d4dee2']], n);
  draw((lift) => (x, y) => { const a = x / r; const q = r + 0.002 + lift; return [Math.sin(a) * q, h * 0.5 + y, Math.cos(a) * q]; });
}

/** Conserves : le poisson, les pois, et des pêches que l'on vient d'ouvrir. */
const cans = (): MeshData => {
  const b = new Builder(2402);
  front(b, -0.08, () => {
    const [r, h] = [0.285, 0.41];
    b.move(-0.3, 0, 0, () => b.turn(-0.1, () => tin(b, r, h, '#2f7fc4', (on) => {
      decal(b, on(0.002), [[-0.15, 0], [-0.1, -0.05], [-0.01, -0.07], [0.07, -0.035], [0.1, -0.012], [0.165, -0.07], [0.15, 0], [0.165, 0.07], [0.1, 0.012], [0.07, 0.035], [-0.01, 0.07], [-0.1, 0.05]], '#ffe9bd');
      decal(b, on(0.006), round(0.013, 7, -0.095, 0.014), '#20456b', 0, 1);
      for (const x of [-0.045, -0.005, 0.035]) decal(b, on(0.006), [[x, -0.035], [x + 0.014, 0], [x, 0.035], [x + 0.004, 0]], '#e8a657', 0, 1);
    })));
    b.move(0.31, 0, 0.02, () => b.turn(0.12, () => tin(b, r, h, '#e9b437', (on) => {
      decal(b, on(0.002), [[-0.17, 0.045], [-0.12, -0.03], [-0.03, -0.068], [0.06, -0.06], [0.13, -0.015], [0.175, 0.06], [0.1, 0.05], [0, 0.03], [-0.1, 0.045]], '#3f8f3c', 0, 3);
      for (const [x, y] of [[-0.085, 0.005], [-0.025, -0.013], [0.036, -0.012], [0.092, 0.012]]) decal(b, on(0.012), round(0.031, 9, x, y), '#b9e35c', 0, 1);
    })));
    b.move(0.0, h, 0.02, () => b.turn(0.04, () => {
      tin(b, r, h, '#d63c2a', (on) => {
        decal(b, on(0.001), round(0.098, 16, 0, 0), '#fff3cf');
        decal(b, on(0.006), round(0.066, 14, -0.004, -0.012, 0.95), '#f79a35');
        decal(b, on(0.01), [[0.004, 0.045], [0.03, 0.036], [0.075, 0.066], [0.036, 0.075]], '#4c9a3f', 0, 1);
      }, true);
      // Les pêches dans leur sirop.
      spun(b, [[r - 0.026, h - 0.045], [0, h - 0.045, '#e58a24']], 20);
      for (const [x, z, q] of [[-0.115, 0.07, 0.115], [0.115, 0.08, 0.115], [0.0, -0.1, 0.125]]) b.move(x, h - 0.055, z, () => dye(b, '#ffb53f', 0, 0.04).ball(q, q * 0.72, q, { detail: 1 }));
      // Le couvercle, relevé sur sa charnière, le bord en dents.
      b.move(0, h + 0.004, -r + 0.03, () => b.pitch(-1.36, () => b.move(0, 0, r, () => {
        const n = 28;
        const at = (k: number, y: number): Vec3 => { const q = r * (k % 2 ? 1.02 : 0.94); return [Math.sin((k / n) * TAU) * q, y, Math.cos((k / n) * TAU) * q]; };
        dye(b, '#e9f0f2');
        // Le dessus, puis le dessous, tourné vers nous : c'est lui que l'on voit.
        b.face(Array.from({ length: n }, (_, k) => at(k, 0.008)), 1, hue(b, STEEL, 0));
        const under = hue(b, '#f4f8f9', 0);
        const lip = (k: number): Vec3 => [Math.sin((k / n) * TAU) * r * 0.8, -0.008, Math.cos((k / n) * TAU) * r * 0.8];
        for (let k = 0; k < n; k++) b.face([at(k + 1, -0.008), at(k, -0.008), lip(k), lip(k + 1)], 1, under);
        for (let k = 0; k < n; k++) b.face([at(k, -0.008), at(k + 1, -0.008), at(k + 1, 0.008), at(k, 0.008)], 1, hue(b, '#ffffff', 0));
        spun(b, [[0, -0.026], [r * 0.7, -0.026, '#c9d5da'], [r * 0.8, -0.008, '#93a5af']], 18);
      })));
    }));
  });
  return b.build(0.4);
};

/** Le tour d'une botte : un lien qui passe autour de tous ses bâtons. */
const around = (spots: readonly Point[], r: number, n: number): Point[] =>
  Array.from({ length: n + 1 }, (_, k): Point => {
    // Le raccord est derrière.
    const [x, z] = [-Math.sin((k / n) * TAU), -Math.cos((k / n) * TAU)];
    const far = spots.reduce((best, p) => (p[0] * x + p[1] * z > best[0] * x + best[1] * z ? p : best));
    return [far[0] + x * r, far[1] + z * r];
  });

/** Dynamite : la botte ficelée, sa mèche qui crache, et le détonateur prêt à descendre. */
const dynamite = (): MeshData => {
  const b = new Builder(2403);
  front(b, -0.1, () => {
    // Le détonateur : une caisse ferrée, la crémaillère, la poignée en T.
    b.move(0.34, 0, -0.26, () => b.turn(-0.3, () => {
      const [w, h, d] = [0.5, 0.42, 0.36];
      dye(b, '#c98a4c').box(w, h, d, { bevel: 0.02 });
      for (const y of [0.13, 0.27]) dye(b, '#8f5a2c').move(0, y, 0, () => b.box(w + 0.004, 0.012, d + 0.004, { bevel: 0 }));
      for (const x of [-1, 1]) dye(b, BRASS).move(x * (w / 2 - 0.035), -0.002, 0, () => b.box(0.075, h + 0.012, d + 0.024, { bevel: 0.012 }));
      dye(b, IRON).move(0, h, 0, () => b.box(0.2, 0.035, 0.18, { bevel: 0 }));
      rod(b, [0, h, 0], [0, h + 0.4, 0], 0.032, STEEL, 9);
      for (let k = 0; k < 4; k++) dye(b, '#6d818c').move(0, h + 0.08 + k * 0.065, 0.026, () => b.box(0.036, 0.026, 0.022, { bevel: 0 }));
      rod(b, [-0.24, h + 0.41, 0], [0.24, h + 0.41, 0], 0.05, '#d8443a', 10, '#ff9c84');
      rod(b, [-0.05, h + 0.41, 0], [0.05, h + 0.41, 0], 0.062, BRASS, 10, BRASS_EDGE);
      for (const x of [-0.15, 0.15]) b.move(x, h + 0.01, 0.09, () => spun(b, [[0.03, 0], [0.024, 0.045, BRASS], [0.036, 0.05, BRASS], [0, 0.075, BRASS_EDGE]], 8));
    }));

    // La botte : trois bâtons devant, deux derrière et un au-dessus du creux.
    const [r, long] = [0.112, 0.82];
    const spots: Point[] = [[-0.225, 0.02], [0, 0.07], [0.225, 0.02], [-0.115, -0.165], [0.115, -0.165]];
    b.move(-0.12, 0.03, 0.2, () => b.roll(0.3, () => b.pitch(-0.1, () => {
      spots.forEach(([x, z], k) => b.move(x, [0.02, 0, 0.03, 0.05, 0.02][k], z, () => {
        const red = k > 2 ? '#c93422' : '#de3d28';
        // Le papier d'emballage se replie en bandes claires.
        spun(b, [[0, 0], [r * 0.8, 0, '#a92a1c'], [r, 0.025, '#e8604a'], ...(k > 2 ? [] : [[r, 0.075, red], [r, 0.105, '#ffd9a0']] as const), [r, long - 0.1, red], [r, long - 0.07, '#ffd9a0'], [r, long - 0.03, red], [r * 0.8, long, '#ff9a80'], [r * 0.66, long - 0.015, '#e9c88e'], [0, long - 0.015, PAPER]], 11);
      }));
      for (const y of [0.24, 0.52]) for (let k = 0; k < 2; k++) {
        const path = around(spots, r + 0.034, 17).map(([x, z], i): Vec3 => [x, y + k * 0.056 + Math.sin(i * 1.7) * 0.004, z]);
        wire(b, path, 0.034, k % 2 ? '#e2c283' : ROPE, 4);
      }
      // Le nœud, sur le devant.
      b.move(0.02, 0.56, 0.215, () => { dye(b, ROPE).ball(0.05, 0.042, 0.04); for (const s of [-1, 1]) wire(b, [[0, 0, 0], [s * 0.05, -0.05, 0.02], [s * 0.075, -0.13, 0.0]], 0.02, ROPE, 5); });
      // La mèche et sa gerbe.
      const tip: Vec3 = [-0.17, long + 0.3, 0.1];
      wire(b, [[0, long - 0.02, 0.07], [0.02, long + 0.08, 0.07], [-0.04, long + 0.18, 0.08], [-0.13, long + 0.21, 0.09], tip], 0.022, ROPE, 6);
      b.move(tip[0], tip[1], tip[2], () => {
        dye(b, '#ffffff', 2).ball(0.058, 0.058, 0.058, { detail: 0 });
        for (let k = 0; k < 13; k++) {
          const a = (k / 13) * TAU;
          const q = k % 2 ? 0.2 : 0.13;
          b.use(k % 2 ? '#ffc53a' : '#ff8a1f', { vary: 0, snow: 0, glow: 2 }).blade([0, 0, 0], [Math.sin(a), Math.cos(a), 0.3 * Math.sin(k * 2.1)], q, 0.06, [0, 0, 1]);
        }
      });
    })));
    // Le fil, de la caisse à la botte.
    wire(b, smooth([[0.46, 0.47, -0.2], [0.5, 0.45, -0.04], [0.55, 0.12, 0.08], [0.6, 0.022, 0.22], [0.5, 0.022, 0.4], [0.28, 0.022, 0.42], [0.06, 0.05, 0.3]]), 0.02, '#ffd24a', 5);
  });
  return b.build(0.4);
};

/** Baïonnette : le fusil dressé en travers, sa lame au canon, la cartouchière à ses pieds. */
const bayonet = (): MeshData => {
  const b = new Builder(2404);
  front(b, 0.0, () => {
    b.move(-0.66, 0.24, 0.0, () => b.pitch(-0.12, () => b.roll(0.7, () => b.size(0.96, 1.2, 1.15, () => {
      // Le fût, d'une seule pièce de noyer, et sa plaque de couche.
      const stock: Line = [[0.0, -0.2], [0.1, -0.2], [0.27, -0.135], [0.4, -0.07], [0.5, -0.08], [0.68, -0.08], [1.0, -0.06], [1.16, -0.045], [1.2, 0.02], [0.5, 0.045], [0.44, 0.05], [0.36, 0.015], [0.26, 0.03], [0.02, 0.045]];
      plate(b, stock, 0.13, WALNUT, { by: 0.024, edge: WALNUT_EDGE, side: '#7d4420' });
      plate(b, [[-0.035, -0.205], [0.012, -0.215], [0.03, 0.055], [-0.015, 0.055]], 0.14, BRASS, { by: 0.012, edge: BRASS_EDGE });
      for (const [x, y, u, v] of [[0.08, -0.05, 0.3, -0.03], [0.1, -0.11, 0.26, -0.075], [0.72, -0.03, 0.9, -0.022]]) paint(b, [[x, y - 0.006], [(x + u) / 2, (y + v) / 2 - 0.009], [u, v], [(x + u) / 2, (y + v) / 2 + 0.006]], 0.067, '#7d4420');
      // Le canon et ses trois bagues.
      rod(b, [0.44, 0.066, 0], [1.38, 0.066, 0], 0.036, '#9fb0ba', 10, BRIGHT);
      for (const [x, y] of [[0.74, -0.087], [0.96, -0.073], [1.15, -0.058]]) dye(b, BRASS).move(x, y, 0, () => b.box(0.05, 0.11 - y, 0.148, { bevel: 0.014 }));
      // La platine, le chien, la détente et son pontet.
      b.move(0, 0, 0.066, () => plate(b, soft([[0.4, -0.045], [0.62, -0.05], [0.67, -0.01], [0.6, 0.03], [0.42, 0.03]]), 0.026, STEEL, { by: 0.008, edge: '#ffffff', back: false }));
      b.move(0.5, 0.0, 0.088, () => plate(b, [[-0.03, -0.02], [0.03, -0.02], [0.025, 0.06], [0.055, 0.12], [0.02, 0.165], [-0.055, 0.15], [-0.02, 0.12], [-0.02, 0.06]], 0.03, '#8296a1', { by: 0.008, edge: BRIGHT }));
      wire(b, [[0.38, -0.07, 0], [0.4, -0.14, 0], [0.48, -0.165, 0], [0.56, -0.145, 0], [0.6, -0.075, 0]], 0.017, BRASS, 6);
      wire(b, [[0.5, -0.07, 0], [0.49, -0.13, 0]], 0.013, STEEL, 5);
      // La bretelle.
      strap(b, bend(10, (f) => [0.17 + f * 0.79, -0.17 + f * 0.08 - Math.sin(f * Math.PI) * 0.15, 0]), 0.075, 0.016, LEATHER);
      // La baïonnette : la douille, le coude, la lame.
      b.move(1.23, 0.066, 0, () => b.roll(-Math.PI / 2, () => {
        spun(b, [[0.037, 0], [0.054, 0.005, BRIGHT], [0.054, 0.13, STEEL], [0.037, 0.135, BRIGHT]], 10);
        b.move(-0.052, 0.09, 0, () => { dye(b, STEEL).box(0.05, 0.07, 0.045, { bevel: 0.01 }); });
        b.move(-0.06, 0.13, 0, () => blade(b, [[0, 0.03, 0.02], [0.05, 0.062, 0.03], [0.4, 0.052, 0.026], [0.6, 0, 0]], '#cfdbe1', '#ffffff'));
      }));
    }))));
    // La cartouchière : le rabat levé sur cinq cartouches.
    b.move(0.34, 0, 0.16, () => b.turn(-0.22, () => b.pitch(-0.06, () => b.size(1.2, 1.2, 1.2, () => {
      dye(b, LEATHER).box(0.5, 0.28, 0.19, { bevel: 0.03 });
      b.move(0, 0.045, 0.097, () => plate(b, soft([[-0.2, 0], [0.2, 0], [0.225, 0.15], [-0.225, 0.15]]), 0.03, '#c77f47', { by: 0.012, edge: '#f0b67c', back: false }));
      bead(b, [0, 0.09, 0.114], 0.028, BRASS_EDGE);
      for (let k = 0; k < 5; k++) b.move(-0.176 + k * 0.088, 0.2, 0.0, () => spun(b, [[0.036, 0], [0.036, 0.14, BRASS], [0.03, 0.155, BRASS_EDGE], [0.029, 0.18, COPPER], [0.018, 0.225, '#f0a070'], [0, 0.245, '#f0a070']], 10));
      strap(b, smooth([[-0.25, 0.17, 0], [-0.31, 0.18, 0], [-0.36, 0.08, 0], [-0.44, 0.012, 0.03], [-0.58, 0.012, 0.06]], 2), 0.1, 0.02, '#a86a38');
      strap(b, [[0.25, 0.17, 0], [0.3, 0.16, 0], [0.33, 0.06, 0], [0.36, 0.012, 0.02]], 0.1, 0.02, '#8f5429');
    }))));
  });
  return b.build(0.35);
};

/** Télégraphe : le manipulateur et ses bobines, et le poteau d'où part la ligne. */
const telegraph = (): MeshData => {
  const b = new Builder(2405);
  front(b, -0.3, () => {
    // Le poteau : la traverse, ses contrefiches, quatre isolateurs de verre.
    b.move(-0.1, 0, -0.38, () => {
      b.move(0, 0.11, 0, () => spun(b, [[0.125, 0], [0.125, 0.035, BRASS], [0.075, 0.05, BRASS_EDGE]], 10));
      rod(b, [0, 0, 0], [0, 0.97, 0], 0.075, '#a86c3c', 10, '#dba469');
      b.move(0, -0.18, 0, () => {
      dye(b, '#bd7d48').move(0, 1.0, 0.03, () => b.box(1.06, 0.105, 0.11, { bevel: 0.018 }));
      for (const s of [-1, 1]) strap(b, [[s * 0.01, 0.69, 0.082], [s * 0.36, 1.055, 0.092]], 0.05, 0.02, '#c3d3db', [-s * 0.7, 0.7, 0]);
      for (const y of [0.7, 1.05]) bead(b, [0, y, 0.09], 0.03, BRIGHT, 0);
      for (const x of [-0.44, -0.19, 0.19, 0.44]) b.move(x, 1.1, 0.03, () => {
        spun(b, [[0.09, 0], [0.096, 0.03, '#c8fff0'], [0.07, 0.095, '#4fc0b6'], [0.048, 0.105, '#c8fff0'], [0.048, 0.135, '#3fa5a0'], [0.07, 0.145, '#c8fff0'], [0.062, 0.19, '#62cfc3'], [0, 0.215, '#c8fff0']], 10);
      });
      for (const [x, s] of [[-0.44, 1], [0.44, -1]]) wire(b, bend(5, (f) => [x + s * 0.24 * f, 1.225 - Math.sin(f * Math.PI) * 0.05, 0.075]), 0.012, COPPER, 5);
      wire(b, bend(6, (f) => [-0.2 + 0.4 * f, 1.225 - Math.sin(f * Math.PI) * 0.06, 0.075]), 0.012, COPPER, 5);
      // La descente de ligne jusqu'à la borne.
      wire(b, smooth([[-0.44, 1.21, 0.095], [-0.5, 1.0, 0.13], [-0.42, 0.74, 0.24], [-0.3, 0.6, 0.33]], 2), 0.015, COPPER, 5);
      });
    });
    // Le socle mouluré.
    b.move(0.02, 0, 0.14, () => {
      dye(b, '#7d4420').move(0, 0, -0.17, () => b.box(1.12, 0.06, 0.94, { bevel: 0.018 }));
      dye(b, WALNUT).move(0, 0.055, -0.17, () => b.box(1.02, 0.06, 0.84, { bevel: 0.02 }));
      const top = 0.115;
      b.move(0, top, 0, () => b.size(1.08, 1.2, 1.12, () => b.move(0, -top, 0, () => {
      // Les deux bobines sous leur armature.
      for (const z of [-0.12, 0.12]) b.move(-0.32, top, z, () => {
        spun(b, [[0.115, 0], [0.115, 0.025, BRASS], [0.09, 0.03, BRASS_EDGE]], 11);
        for (let k = 0; k < 4; k++) spun(b, [[0.086, 0.03 + k * 0.047], [0.106, 0.053 + k * 0.047, '#46c79a'], [0.086, 0.077 + k * 0.047, '#2a8a69']], 11);
        spun(b, [[0.09, 0.22], [0.115, 0.222, BRASS], [0.115, 0.245, BRASS], [0.045, 0.255, BRASS_EDGE], [0.045, 0.285, STEEL]], 11);
      });
      dye(b, STEEL).move(-0.32, top + 0.29, 0, () => b.box(0.11, 0.04, 0.44, { bevel: 0.012 }));
      // Les tourillons, le levier, le bouton d'ébonite.
      for (const z of [-0.1, 0.1]) b.move(0.06, top, z, () => plate(b, [[-0.07, 0], [0.07, 0], [0.04, 0.17], [-0.04, 0.17]], 0.05, BRASS, { by: 0.01, edge: BRASS_EDGE }));
      rod(b, [0.06, top + 0.12, -0.16], [0.06, top + 0.12, 0.16], 0.024, STEEL, 8);
      b.move(0.06, top + 0.12, 0, () => b.roll(0.12, () => {
        dye(b, '#f0b648').move(0.1, -0.03, 0, () => b.box(0.62, 0.06, 0.075, { bevel: 0.014 }));
        b.move(0.37, 0.02, 0, () => {
          spun(b, [[0.034, 0], [0.034, 0.045, BRASS], [0.1, 0.045, EBONY], [0.118, 0.06, '#b5a9a4'], [0.118, 0.085, '#4a4342'], [0.1, 0.1, '#b5a9a4'], [0.05, 0.112, '#4a4342'], [0.042, 0.13, BRASS_EDGE], [0, 0.135, BRASS]], 15);
        });
        b.move(-0.15, 0.025, 0, () => spun(b, [[0.035, 0], [0.035, 0.03, BRASS], [0.02, 0.05, BRASS_EDGE], [0, 0.055, BRASS_EDGE]], 9));
      }));
      // L'enclume du contact, son ressort, et deux bornes.
      b.move(0.33, top, 0, () => spun(b, [[0.06, 0], [0.06, 0.03, BRASS], [0.03, 0.035, BRASS_EDGE], [0.03, 0.08, BRIGHT], [0, 0.085, BRIGHT]], 10));
      for (const z of [-0.19, 0.19]) b.move(0.42, top, z, () => spun(b, [[0.045, 0], [0.045, 0.02, BRASS], [0.022, 0.025, BRASS_EDGE], [0.022, 0.06, BRASS], [0.038, 0.065, BRASS_EDGE], [0, 0.095, BRASS_EDGE]], 8));
      wire(b, [[-0.32, top + 0.02, 0.23], [-0.16, top + 0.015, 0.23], [0.1, top + 0.015, 0.225], [0.3, top + 0.015, 0.215], [0.42, top + 0.05, 0.19]], 0.012, COPPER, 5);
      })));
    });
  });
  return b.build(0.4);
};

// ---------------------------------------------------------- âge atomique

/** Une barre carrée de `a` à `c`. */
function bar(b: Builder, a: Vec3, c: Vec3, w: number, color: string, h = w, side: Vec3 = [0, 0, 0], glow: Glow = 0): void {
  const d = sub(c, a);
  const l = Math.hypot(d[0], d[1], d[2]);
  const across: Vec3 = side[0] || side[1] || side[2] ? side : Math.hypot(d[0], d[2]) > 1e-4 ? [d[2], 0, -d[0]] : [1, 0, 0];
  facing(b, along(a, c, 0.5), across, d, () => dye(b, color, glow).box(w, h, l, { bevel: 0, middle: true }));
}

/** Une vitre vue des deux côtés. */
function pane(b: Builder, quad: readonly Vec3[], color: string): void {
  dye(b, color, 1, 0.03).face(quad).face([...quad].reverse());
}

/** Serre chauffée : la charpente d'acier, le verre du fond, les plants sous la lampe, la neige dehors. */
const greenhouse = (): MeshData => {
  const b = new Builder(2406);
  front(b, -0.42, () => {
    const [w, d, foot, eave, ridge] = [1.24, 0.84, 0.13, 0.5, 0.95];
    const [x1, z1] = [w / 2, d / 2];
    dye(b, '#e8775a').box(w + 0.07, foot - 0.03, d + 0.07, { bevel: 0.016 });
    dye(b, CREAM).move(0, foot - 0.035, 0, () => b.box(w + 0.1, 0.035, d + 0.1, { bevel: 0.01 }));
    dye(b, '#6b4226').face([[-x1 + 0.03, foot + 0.004, z1 - 0.03], [x1 - 0.03, foot + 0.004, z1 - 0.03], [x1 - 0.03, foot + 0.004, -z1 + 0.03], [-x1 + 0.03, foot + 0.004, -z1 + 0.03]]);
    // Le verre du fond et du pignon caché ; devant, on le devine à ses reflets.
    const cols = 4;
    const xs = Array.from({ length: cols + 1 }, (_, k) => -x1 + (k / cols) * w);
    for (let k = 0; k < cols; k++) {
      pane(b, [[xs[k], foot, -z1], [xs[k + 1], foot, -z1], [xs[k + 1], eave, -z1], [xs[k], eave, -z1]], k % 2 ? '#5fb3c4' : '#6cc0cf');
      pane(b, [[xs[k], eave, -z1], [xs[k + 1], eave, -z1], [xs[k + 1], ridge, 0], [xs[k], ridge, 0]], k % 2 ? '#7fd0da' : '#74c6d3');
    }
    pane(b, [[-x1, foot, z1], [-x1, foot, -z1], [-x1, eave, -z1], [-x1, eave, z1]], '#549fb4');
    dye(b, '#549fb4', 1).face([[-x1, eave, z1], [-x1, eave, -z1], [-x1, ridge, 0]]).face([[-x1, ridge, 0], [-x1, eave, -z1], [-x1, eave, z1]]);
    // La charpente.
    const steel = '#fbf6ea';
    const t = 0.034;
    for (const x of xs) {
      const q = x === -x1 || x === x1 ? t * 1.35 : t;
      bar(b, [x, foot, z1], [x, eave, z1], q, steel);
      bar(b, [x, foot, -z1], [x, eave, -z1], t, steel);
      bar(b, [x, eave, z1], [x, ridge, 0], q, steel);
      bar(b, [x, eave, -z1], [x, ridge, 0], t, steel);
    }
    for (const s of [-1, 1]) {
      bar(b, [-x1, eave, s * z1], [x1, eave, s * z1], t * 1.3, steel);
      bar(b, [-x1, (eave + ridge) / 2, (s * z1) / 2], [x1, (eave + ridge) / 2, (s * z1) / 2], t * 0.8, steel);
      bar(b, [s * x1, eave, -z1], [s * x1, eave, z1], t, steel);
    }
    bar(b, [x1, foot, -0.13], [x1, eave + 0.16, -0.13], t, steel);
    bar(b, [x1, foot, 0.13], [x1, eave + 0.16, 0.13], t, steel);
    bead(b, [x1 + 0.03, 0.34, 0.08], 0.022, BRASS, 0);
    bar(b, [-x1 - 0.03, ridge, 0], [x1 + 0.03, ridge, 0], t * 1.7, steel);
    // Les reflets.
    const glint = (at: (u: number, v: number) => Vec3, u: number, wide: number): void => {
      dye(b, '#e4fbff', 1).face([at(u, 0.12), at(u + wide, 0.12), at(u + wide + 0.34, 0.88), at(u + 0.34, 0.88)]);
    };
    const roof = (k: number) => (u: number, v: number): Vec3 => [xs[k] + (u * w) / cols, eave + (v * (ridge - eave)) / 2, z1 * (1 - v / 2) + 0.012];
    const wall = (k: number) => (u: number, v: number): Vec3 => [xs[k] + (u * w) / cols, foot + v * (eave - foot), z1 + 0.012];
    for (const k of [0]) { glint(roof(k), 0.14, 0.16); glint(roof(k), 0.42, 0.07); }
    for (const k of [1]) { glint(wall(k), 0.12, 0.16); glint(wall(k), 0.42, 0.07); }
    // Un vasistas entrouvert, sur sa béquille.
    const [hy, hz] = [(eave + ridge) / 2 + 0.02, z1 / 2 + 0.02];
    const [low, out] = [hy - 0.07, hz + 0.3];
    pane(b, [[xs[3], low, out], [xs[4], low, out], [xs[4], hy, hz], [xs[3], hy, hz]], '#b4eaf0');
    for (const x of [xs[3], xs[4]]) bar(b, [x, low, out], [x, hy, hz], t, steel);
    bar(b, [xs[3], low, out], [xs[4], low, out], t, steel);
    bar(b, [(xs[3] + xs[4]) / 2, low, out], [(xs[3] + xs[4]) / 2, eave, z1], 0.018, BRASS);
    // Les plants : des salades devant, des tomates sur leurs tuteurs derrière.
    const tuft = (x: number, y: number, z: number, r: number, n: number, low2: string, high: string): void => {
      dye(b, mix(low2, '#2c5a24', 0.35)).move(x, y, z, () => b.ball(r * 0.75, r * 0.7, r * 0.75, { detail: 0 }));
      for (let k = 0; k < n; k++) {
        const up2 = 1 - (1.3 * (k + 0.5)) / n;
        const a = k * 2.4;
        const f = Math.sqrt(1 - up2 * up2);
        const o = unit([Math.cos(a) * f, up2 + 0.2, Math.sin(a) * f]);
        dye(b, mix(low2, high, Math.min(1, 0.45 + up2 * 0.6)), 0, 0.06).leaf([x + o[0] * r * 0.55, y + o[1] * r * 0.5, z + o[2] * r * 0.55], o, r * 1.05, 1, 0, 0.42);
      }
    };
    for (const x of [-0.47, -0.16, 0.16, 0.47]) tuft(x, foot + 0.08, 0.2, 0.125, 11, '#5cae3a', '#c6ee62');
    for (const x of [-0.4, 0, 0.4]) {
      bar(b, [x, foot, -0.14], [x, 0.6, -0.14], 0.02, '#d9a066');
      tuft(x, 0.42, -0.14, 0.17, 13, '#3f9a3c', '#8bd04e');
      for (const [p, q, r] of [[-0.1, 0.34, 0.0], [0.1, 0.42, 0.02], [0.0, 0.5, 0.03]]) bead(b, [x + p, q, r - 0.02], 0.042, '#ff4a2e', 0);
    }
    // La lampe chaude, sous son abat-jour émaillé.
    bar(b, [-0.155, 0.72, 0.08], [-0.155, 0.93, 0], 0.018, EBONY);
    b.move(-0.155, 0.62, 0.16, () => b.pitch(-0.75, () => {
      spun(b, [[0.165, 0], [0.165, 0.014, '#ffd9a0'], [0.06, 0.09, '#f0702c'], [0.035, 0.13, '#f0702c'], [0, 0.135, '#f0702c']], 12);
      b.move(0, -0.01, 0, () => dye(b, '#ffd45a', 2).ball(0.12, 0.09, 0.12, { detail: 1 }));
    }));
    // La neige : une congère au pied du mur, et ce qui en reste sur le faîte.
    const snow = '#d6e6ff';
    const bank = (steps: number, foot2: (f: number) => Vec3, away: (f: number) => Vec3, high: (f: number) => number, wide: (f: number) => number): void => {
      const row = (f: number): Vec3[] => { const [p, o, h, q] = [foot2(f), away(f), high(f), wide(f)]; return [[0, h], [0.45, h * 0.88], [0.8, h * 0.5], [1, 0]].map(([u, y]): Vec3 => [p[0] + o[0] * u * q, y, p[2] + o[2] * u * q]); };
      for (let k = 0; k < steps; k++) { const [p, q] = [row(k / steps), row((k + 1) / steps)]; for (let e = 0; e < 3; e++) dye(b, snow, 0, 0.008).face([p[e + 1], q[e + 1], q[e], p[e]]); }
    };
    const [fx, fz] = [x1 + 0.03, z1 + 0.03];
    const wavy = (f: number, a: number, c: number): number => a + c * (0.5 + 0.5 * Math.sin(f * 17 + 1)) * (0.6 + 0.4 * Math.sin(f * 7));
    const ends = (f: number, p: number, q: number): number => Math.min(1, f / p, (1 - f) / q) ** 0.6;
    // Devant, le coin, puis le pignon : une seule nappe.
    const long2 = [2 * fx, 0.32, 2 * fz * 0.9];
    const total = long2[0] + long2[1] + long2[2];
    const leg = (f: number): readonly [number, number] => { const l = f * total; return l < long2[0] ? [0, l / long2[0]] : l < long2[0] + long2[1] ? [1, (l - long2[0]) / long2[1]] : [2, (l - long2[0] - long2[1]) / long2[2]]; };
    bank(26, (f) => { const [k, q] = leg(f); return k === 0 ? [-fx + q * 2 * fx, 0, fz] : k === 1 ? [fx, 0, fz] : [fx, 0, fz - q * long2[2]]; }, (f) => { const [k, q] = leg(f); const a = k === 0 ? 0 : k === 1 ? (q * Math.PI) / 2 : Math.PI / 2; return [Math.sin(a), 0, Math.cos(a)]; }, (f) => (0.045 + wavy(f, 0.03, 0.13)) * ends(f, 0.06, 0.12), (f) => 0.03 + wavy(f * 1.3, 0.12, 0.13) * ends(f, 0.06, 0.12));
    // Sur le faîte, la neige coule un peu le long du verre.
    const slope = Math.atan2(ridge - eave, z1);
    const drip = [0.09, 0.14, 0.08, 0.15, 0.09, 0.06, 0.1, 0.07, 0.12, 0.17, 0.09, 0.12, 0.08];
    const edge = (k: number, off: number, s: number, lift: number): Vec3 => [-x1 - 0.05 + (k / (drip.length - 1)) * (w + 0.1), ridge + 0.03 + lift - Math.sin(slope) * off, s * (Math.cos(slope) * off + 0.01)];
    for (let k = 1; k < drip.length; k++) for (const s of [1, -1]) {
      const [p, q] = [drip[k - 1], drip[k]];
      const top = [edge(k - 1, p, s, 0.03), edge(k, q, s, 0.03), edge(k, 0, s, 0.06), edge(k - 1, 0, s, 0.06)];
      const lip = [edge(k - 1, p + 0.012, s, -0.02), edge(k, q + 0.012, s, -0.02), edge(k, q, s, 0.03), edge(k - 1, p, s, 0.03)];
      dye(b, snow, 0, 0.008).face(s > 0 ? top : top.reverse()).face(s > 0 ? lip : lip.reverse());
    }
    dye(b, snow).face([edge(drip.length - 1, 0.17, 1, 0.0), edge(drip.length - 1, 0.17, -1, 0.0), edge(drip.length - 1, 0, 1, 0.06)]);
  });
  return b.build(0.3);
};

/** Pénicilline : le flacon que l'on pique, la dose dans la seringue, et la moisissure par qui tout a commencé. */
const penicillin = (): MeshData => {
  const b = new Builder(2407);
  front(b, 0, () => {
    const glass = '#cfeef0';
    const dose = '#ffc648';
    // Le flacon : le verre, ce qu'il contient, l'étiquette, le bouchon serti.
    b.move(-0.25, 0, -0.05, () => {
      const r = 0.3;
      dye(b, glass, 1);
      spun(b, [[0, 0], [r - 0.03, 0, glass], [r, 0.03, '#ffffff'], [r, 0.09, '#f0ab2c']], 20);
      spun(b, [[r, 0.09], [r, 0.12, '#f0ab2c'], [r + 0.004, 0.12, PAPER], [r + 0.004, 0.165, '#2fa58c'], [r + 0.004, 0.38, PAPER], [r + 0.004, 0.42, '#2fa58c'], [r, 0.42, PAPER], [r, 0.47, dose]], 20);
      spun(b, [[r, 0.47], [r, 0.52, glass], [r * 0.92, 0.585, '#f2feff'], [0.16, 0.635, glass], [0.145, 0.68, glass]], 20, 1);
      spun(b, [[0.165, 0.66], [0.175, 0.67, BRIGHT], [0.175, 0.735, STEEL], [0.16, 0.75, '#ffffff'], [0.125, 0.75, BRIGHT], [0.125, 0.765, '#d96a50'], [0.1, 0.785, '#f39a7c'], [0, 0.785, '#d96a50']], 16);
      const on = (x: number, y: number): Vec3 => { const a = x / r; return [Math.sin(a) * (r + 0.009), y, Math.cos(a) * (r + 0.009)]; };
      // Un pinceau de moisissure, peint sur l'étiquette.
      const leafy = (x: number, y: number, a: number, l: number): Line => [[0, -0.012], [l * 0.6, -0.02], [l, 0], [l * 0.6, 0.02], [0, 0.012]].map(([p, q]): Point => [x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a)]);
      for (const [a, l] of [[0.75, 0.115], [1.2, 0.13], [1.94, 0.13], [2.4, 0.115]]) decal(b, on, leafy(0.02, 0.245, a, l), '#2fa58c', 0, 2);
      decal(b, on, [[0.01, 0.19], [0.03, 0.19], [0.03, 0.25], [0.01, 0.25]], '#2fa58c', 0, 1);
    });
    // La seringue de verre et d'acier, piquée dans le bouchon.
    b.move(-0.25, 0.75, -0.05, () => b.roll(-0.92, () => b.pitch(0.08, () => {
      spun(b, [[0.014, -0.02], [0.014, 0.16, BRIGHT], [0.035, 0.165, BRASS], [0.045, 0.21, BRASS_EDGE], [0.075, 0.215, STEEL], [0.105, 0.235, BRIGHT], [0.105, 0.265, STEEL]], 12);
      spun(b, [[0.095, 0.265], [0.095, 0.47, dose]], 14);
      spun(b, [[0.095, 0.47], [0.095, 0.5, '#7f939d'], [0.095, 0.66, glass]], 14, 1);
      spun(b, [[0.105, 0.655], [0.105, 0.69, STEEL], [0.09, 0.7, BRIGHT], [0, 0.7, BRIGHT]], 12);
      for (let k = 0; k < 5; k++) { const y = 0.3 + k * 0.075; b.turn(-0.5, () => dye(b, '#4a5d68').move(0, y, 0.0955, () => b.face([[-0.035, 0, 0], [0.035, 0, 0], [0.035, 0.012, 0], [-0.035, 0.012, 0]]))); }
      b.turn(0.45, () => dye(b, '#ffffff', 1).face([[-0.012, 0.29, 0.0965], [0.014, 0.29, 0.0965], [0.014, 0.63, 0.0965], [-0.012, 0.63, 0.0965]]));
      // Les ailettes, la tige, l'anneau du pouce.
      for (const s of [-1, 1]) b.move(s * 0.155, 0.675, 0, () => hoop(b, 0.06, 0.06, 0.02, STEEL, 11, 5));
      rod(b, [0, 0.7, 0], [0, 0.89, 0], 0.028, BRIGHT, 8);
      b.move(0, 0.955, 0, () => hoop(b, 0.077, 0.077, 0.023, STEEL, 13, 6));
    })));
    // La boîte de Petri, tournée vers nous : autour de la moisissure, plus rien ne pousse.
    b.move(0.36, 0.1, 0.24, () => b.pitch(0.42, () => b.roll(-0.08, () => {
      const r = 0.34;
      spun(b, [[0, -0.03], [r - 0.02, -0.03, glass], [r, -0.01, '#ffffff'], [r + 0.005, 0.055, glass], [r - 0.005, 0.065, '#ffffff'], [r - 0.025, 0.065, '#ffffff'], [r - 0.03, 0.03, glass]], 22, 1);
      spun(b, [[r - 0.03, 0.03], [0.19, 0.03, '#f0b95a'], [0, 0.031, '#ffe3a0']], 22);
      const colony = (x: number, z: number, q: number, color: string, h: number, n = 8): void => void b.move(x, 0.03, z, () => spun(b, [[q, 0], [q * 0.75, h * 0.8, color], [0, h, color]], n));
      colony(-0.03, 0.0, 0.125, '#f4fbf2', 0.02, 14);
      colony(-0.03, 0.0, 0.1, '#46b39a', 0.045, 12);
      for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + 0.3; bead(b, [-0.03 + Math.sin(a) * 0.066, 0.062, Math.cos(a) * 0.066], 0.03, k % 2 ? '#2c8f7c' : '#5cc9ac', 0); }
      bead(b, [-0.03, 0.078, 0], 0.036, '#2c8f7c', 0);
      for (const [a, q, s] of [[0.2, 0.255, 0.026], [0.75, 0.27, 0.034], [1.35, 0.245, 0.024], [1.9, 0.265, 0.03], [2.6, 0.25, 0.028], [3.5, 0.262, 0.03], [4.2, 0.25, 0.024], [4.8, 0.268, 0.032], [5.6, 0.255, 0.028]]) colony(Math.sin(a) * q, Math.cos(a) * q, s, '#fff6dc', 0.02, 7);
    })));
  });
  return b.build(0.35);
};

/** Radar : la parabole en treillis sur sa couronne tournante, et l'écran rond où tourne le balayage. */
const radar = (): MeshData => {
  const b = new Builder(2408);
  front(b, 0, () => {
    b.move(-0.16, 0, -0.14, () => {
      // Le pied de tôle peinte et la couronne.
      spun(b, [[0, 0], [0.3, 0, MINT], [0.3, 0.035, MINT], [0.27, 0.05, '#e2fff4'], [0.17, 0.09, MINT], [0.115, 0.3, MINT], [0.16, 0.31, CHROME], [0.16, 0.35, CHROME], [0.14, 0.365, '#ffffff'], [0, 0.365, CHROME]], 18);
      for (let k = 0; k < 8; k++) b.turn((k / 8) * TAU + 0.2, () => bead(b, [0, 0.05, 0.235], 0.018, CHROME, 0));
      b.turn(0.3, () => {
        // La fourche, son contrepoids.
        for (const s of [-1, 1]) bar(b, [s * 0.09, 0.36, -0.02], [s * 0.09, 0.78, -0.06], 0.045, '#f7a23c', 0.08);
        rod(b, [-0.13, 0.74, -0.055], [0.13, 0.74, -0.055], 0.035, CHROME, 8);
        dye(b, '#54727a').move(0, 0.68, -0.2, () => b.box(0.16, 0.13, 0.14, { bevel: 0.02 }));
        b.move(0, 0.8, 0.02, () => b.pitch(-0.3, () => {
          const [rx, ry] = [0.62, 0.42];
          const deep = (x: number, y: number): number => (x * x + y * y) * 0.62;
          const at = (x: number, y: number): Vec3 => [x, y, deep(x, y)];
          for (let k = -4; k <= 4; k++) {
            const x = (k / 4.6) * rx;
            const h = ry * Math.sqrt(1 - (x / rx) ** 2);
            strap(b, bend(6, (f) => at(x, (f * 2 - 1) * h)), 0.024, 0.02, k === 0 ? '#f7a23c' : SHELLAC, [1, 0, 0]);
          }
          for (let k = -2; k <= 2; k++) {
            const y = (k / 2.8) * ry;
            const h = rx * Math.sqrt(1 - (y / ry) ** 2);
            strap(b, bend(8, (f) => at((f * 2 - 1) * h, y)), 0.024, 0.02, SHELLAC, [0, 1, 0]);
          }
          hoop(b, rx, ry, 0.032, '#ef6a3a', 28, 6, deep);
          // Le cornet, au foyer.
          for (const [x, y] of [[-0.4, -0.2], [0.4, -0.2], [0, 0.36]]) wire(b, [at(x, y), [0, 0, 0.42]], 0.013, CHROME, 5);
          b.move(0, 0, 0.36, () => b.pitch(Math.PI / 2, () => spun(b, [[0, 0], [0.075, 0, '#f7a23c'], [0.045, 0.09, '#f7a23c'], [0.045, 0.12, CHROME], [0, 0.13, '#ffffff']], 10)));
        }));
      });
    });
    // La console : tôle moutarde, pupitre de formica, écran vert.
    b.move(0.42, 0, 0.3, () => b.turn(-0.24, () => {
      const side: Line = [[-0.2, 0], [0.2, 0], [0.2, 0.2], [0.13, 0.24], [0.04, 0.56], [-0.2, 0.56]];
      const w = 0.5;
      const at = ([z, y]: Point, x: number): Vec3 => [x, y, z];
      const [skin, cheek] = [hue(b, '#efb83f', 0), hue(b, '#d99a2a', 0)];
      dye(b, '#efb83f');
      side.forEach((p, k) => { const q = side[(k + 1) % side.length]; b.face([at(p, w / 2), at(p, -w / 2), at(q, -w / 2), at(q, w / 2)].reverse(), 1, k === 2 || k === 1 ? hue(b, '#ffe9bd', 0) : skin); });
      for (const s of [-1, 1]) for (const t of ears(side)) { const f = t.map((k) => at(side[k], (s * w) / 2)); b.face(s > 0 ? f.reverse() : f, 1, cheek); }
      dye(b, CHROME).move(0, 0, 0, () => b.box(w + 0.03, 0.04, 0.43, { bevel: 0.008 }));
      // L'écran, dans le plan du pupitre.
      const lean = Math.atan2(0.09, 0.32);
      b.move(0, 0.405, 0.084, () => b.pitch(-lean, () => {
        b.pitch(Math.PI / 2, () => spun(b, [[0.19, 0], [0.185, 0.035, '#ffffff'], [0.155, 0.04, CHROME], [0.15, 0.02, '#5b6a70']], 20));
        paint(b, round(0.152, 20), 0.021, '#0d6b3a', 2);
        const ringOf = (r: number): void => { const n = 20; dye(b, '#3fd878', 2); for (let k = 0; k < n; k++) { const [p, q] = [(k / n) * TAU, ((k + 1) / n) * TAU]; b.face([[Math.cos(p) * r, Math.sin(p) * r, 0.024], [Math.cos(q) * r, Math.sin(q) * r, 0.024], [Math.cos(q) * (r - 0.01), Math.sin(q) * (r - 0.01), 0.024], [Math.cos(p) * (r - 0.01), Math.sin(p) * (r - 0.01), 0.024]]); } };
        ringOf(0.1);
        for (let k = 0; k < 5; k++) { const [p, q] = [0.55 + k * 0.2, 0.55 + (k + 1) * 0.2]; paint(b, [[0, 0], [Math.cos(p) * 0.147, Math.sin(p) * 0.147], [Math.cos(q) * 0.147, Math.sin(q) * 0.147]], 0.0225, mix('#a8ffb4', '#0d6b3a', k / 5), 2); }
        for (const [x, y] of [[-0.07, -0.04], [0.05, -0.08], [-0.09, 0.05]]) paint(b, round(0.014, 7, x, y), 0.026, '#eaffd8', 2);
      }));
      // Les boutons de bakélite, et un voyant.
      for (const [x, c] of [[-0.16, '#8a3f28'], [-0.055, '#8a3f28'], [0.055, '#8a3f28']] as const) b.move(x, 0.216, 0.168, () => b.pitch(0.52, () => spun(b, [[0.036, 0], [0.032, 0.035, c], [0, 0.04, '#d98a66']], 9)));
      b.move(0.16, 0.225, 0.168, () => dye(b, '#ff5a3a', 2).ball(0.028, 0.028, 0.028, { detail: 1 }));
    }));
  });
  return b.build(0.3);
};

/** Gilet renforcé : le matelassé, ses plaques et ses sangles, sur un buste de bois. */
const vest = (): MeshData => {
  const b = new Builder(2409);
  front(b, -0.3, () => {
    spun(b, [[0, 0], [0.3, 0, '#a8693a'], [0.31, 0.03, '#efb67c'], [0.26, 0.06, '#c58348'], [0.09, 0.08, '#c58348'], [0.06, 0.12, '#efb67c'], [0.06, 0.2, '#c58348']], 16);
    // Le buste : à chaque hauteur sa demi-largeur et sa demi-profondeur.
    const table: ReadonlyArray<readonly [number, number, number]> = [[0.2, 0.43, 0.25], [0.4, 0.43, 0.26], [0.62, 0.49, 0.29], [0.84, 0.51, 0.28], [0.98, 0.49, 0.22], [1.06, 0.42, 0.14], [1.11, 0.16, 0.12]];
    const at = (a: number, y: number, lift: number): Vec3 => {
      const k = Math.min(table.length - 2, table.filter((row) => row[0] < y).length - 1 < 0 ? 0 : table.filter((row) => row[0] < y).length - 1);
      const [p, q] = [table[k], table[k + 1]];
      const f = (y - p[0]) / (q[0] - p[0]);
      return [Math.sin(a) * (p[1] + (q[1] - p[1]) * f + lift), y, Math.cos(a) * (p[2] + (q[2] - p[2]) * f + lift)];
    };
    const wood = '#e0a566';
    const n = 14;
    for (let k = 3; k < table.length; k++) for (let s = 0; s < n; s++) {
      const [p, q] = [(s / n) * TAU, ((s + 1) / n) * TAU];
      dye(b, wood, 0, 0).face([at(p, table[k - 1][0], 0), at(q, table[k - 1][0], 0), at(q, table[k][0], 0), at(p, table[k][0], 0)]);
    }
    b.move(0, 1.1, 0, () => spun(b, [[0.16, 0], [0.115, 0.05, wood], [0.105, 0.11, wood], [0.13, 0.12, '#a8693a'], [0.13, 0.145, '#efb67c'], [0.05, 0.16, '#c58348'], [0.06, 0.19, '#c58348'], [0, 0.225, '#efb67c']], 14));

    // Chaque coussin : quatre pans de couture, un dessus bombé.
    const cloth = '#8c935a';
    const [seam, sheen] = ['#5d633c', '#c3c68a'];
    const pad = (low: readonly Vec3[], out: (p: Vec3) => Vec3, color: string, share = 0.13): Vec3[] => {
      const mid = [0, 1, 2].map((q) => low.reduce((s, p) => s + p[q], 0) / 4) as unknown as Vec3;
      const top = low.map((p) => out(along(p, mid, share * 1.6)));
      dye(b, color).face(top, 1, hue(b, color, 0.03));
      for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; b.face([low[e], low[f], top[f], top[e]], 1, hue(b, e === 2 ? mix(color, sheen, 0.7) : mix(color, seam, 0.55), 0)); }
      return top;
    };
    const puff = (lift: number) => ([x, y, z]: Vec3): Vec3 => { const l = Math.hypot(x, z * 1.8) || 1; return [x + (x / l) * lift, y, z + ((z * 1.8) / l) * lift]; };
    const cell = (a0: number, a1: number, c0: number, c1: number, y0: number, y1: number, s: number, color = cloth, rim = 0.02, lift = 0.035): Vec3[] => {
      const low = [at(a0 * s, y0, rim), at(a1 * s, y0, rim), at(c1 * s, y1, rim), at(c0 * s, y1, rim)];
      return pad(s > 0 ? low : [low[1], low[0], low[3], low[2]], puff(lift), color);
    };
    // Le bord du milieu et celui du bras, selon la hauteur : l'encolure en pointe, l'emmanchure creusée.
    const rows = [0.2, 0.345, 0.49, 0.635, 0.78, 0.91, 1.03];
    const [near, far] = [[0.05, 0.05, 0.05, 0.05, 0.05, 0.2, 0.42], [1.22, 1.22, 1.22, 1.22, 0.98, 0.93, 1.02]];
    for (const s of [-1, 1]) {
      for (let k = 1; k < rows.length; k++) {
        const cols = k > 4 ? 2 : 3;
        for (let c = 0; c < cols; c++) {
          const a = (r: number, q: number): number => near[r] + ((far[r] - near[r]) * q) / cols;
          if ((k === 3 || k === 4) && c < 2) continue;
          cell(a(k - 1, c), a(k - 1, c + 1), a(k, c), a(k, c + 1), rows[k - 1], rows[k], s);
        }
      }
      // Le flanc, le dos, puis l'épaule qui les joint.
      for (let k = 1; k < 4; k++) cell(1.22, 1.9, 1.22, 1.9, rows[k - 1], rows[k], s);
      for (let k = 1; k < 7; k++) cell(k > 4 ? 2.16 : 1.9, 3.14, k > 3 ? 2.16 : 1.9, k === 6 ? 2.7 : 3.14, rows[k - 1], rows[k], s, cloth, 0.045, 0.035);
      for (let c = 0; c < 2; c++) {
        const [a0, a1] = [0.42 + c * 0.3, 0.72 + c * 0.3];
        const [x0, x1] = [0.2 + c * 0.135, 0.335 + c * 0.135];
        for (const z of [1, -1]) {
          const low: Vec3[] = [at(z > 0 ? a0 * s : Math.PI - a0 * s, 1.03, 0.02), at(z > 0 ? a1 * s : Math.PI - a1 * s, 1.03, 0.02), [x1 * s, 1.115 - c * 0.02, 0], [x0 * s, 1.135, 0]];
          pad(s * z > 0 ? low : [low[1], low[0], low[3], low[2]], ([x, y, w]) => [x, y + 0.03, w + z * 0.012], cloth);
        }
      }
      // La plaque d'acier dans son gousset, et ses rivets.
      const mid = 0.05 + ((1.22 - 0.05) * 2) / 3;
      const steel = cell(0.06, mid, 0.06, 0.71, 0.5, 0.775, s, '#b4c8d2', 0.035, 0.05);
      for (let k = 0; k < 4; k++) bead(b, along(steel[k], steel[(k + 2) % 4], 0.12), 0.016, '#ffffff', 0);
      // La bretelle passe sur l'épaule ; sa boucle est devant.
      const [mx, my, mz] = at(0.55 * s, 0.86, 0.065);
      strap(b, smooth([[mx, my - 0.07, mz + 0.012], [mx, my + 0.05, mz + 0.006], [s * 0.31, 1.06, 0.145], [s * 0.32, 1.175, 0.02], [s * 0.31, 1.12, -0.14], ...[0.97, 0.8, 0.6, 0.36].map((y) => at((Math.PI - 0.62) * s, y, 0.085))], 1), 0.11, 0.026, '#eccb88', [1, 0, 0]);
      b.move(mx, my, mz + 0.02, () => b.turn(0.22 * s, () => b.pitch(-0.12, () => { plate(b, oblong(0.165, 0.09), 0.035, CHROME, { by: 0.012, edge: '#ffffff', back: false }); paint(b, oblong(0.095, 0.028), 0.02, '#4a4d30'); })));
    }
    // La fermeture, et la sangle de taille.
    const tie = at(0, 0.62, 0.045);
    for (let k = 0; k < 9; k++) { const [x, y, z] = at(0, 0.22 + k * 0.068, 0.036); dye(b, BRASS).move(x, y, z, () => b.box(0.036, 0.036, 0.02, { bevel: 0 })); }
    bead(b, [tie[0], 0.83, tie[2] + 0.02], 0.028, BRASS_EDGE, 0);
    strap(b, bend(22, (f) => at((f - 0.5) * TAU, 0.345, 0.07)).reverse(), 0.085, 0.024, '#eccb88', [0, 1, 0]);
    b.move(0, 0.345, at(0, 0.345, 0.1)[2], () => { plate(b, oblong(0.2, 0.145), 0.035, CHROME, { by: 0.014, edge: '#ffffff', back: false }); paint(b, oblong(0.12, 0.07), 0.02, '#4a4d30'); paint(b, oblong(0.024, 0.1), 0.023, '#ffffff'); });
  });
  return b.build(0.35);
};

/** Un conteneur : ses tôles ondulées, son cadre, ses coins, ses portes du côté +x. */
function freight(b: Builder, l: number, h: number, d: number, color: string): void {
  const [light, dark] = [mix(color, '#fff4dc', 0.35), mix(color, '#2a2430', 0.28)];
  const t = 0.05;
  for (const s of [-1, 1]) {
    // L'ondulation : creux, pan, bosse, pan.
    const n = 8;
    const step = (l - t * 2) / n;
    const line: Point[] = [];
    for (let k = 0; k < n; k++) for (const [f, z] of [[0, 0], [0.28, 0], [0.45, 0.032], [0.83, 0.032]]) line.push([-l / 2 + t + (k + f) * step, z]);
    line.push([l / 2 - t, 0]);
    for (let k = 1; k < line.length; k++) {
      const [[x0, z0], [x1, z1]] = [line[k - 1], line[k]];
      const c = z0 === z1 ? (z0 > 0 ? mix(color, light, 0.25) : mix(color, dark, 0.45)) : z1 > z0 ? light : dark;
      const quad: Vec3[] = [[x0, t, s * (d / 2 - 0.036 + z0)], [x1, t, s * (d / 2 - 0.036 + z1)], [x1, h - t, s * (d / 2 - 0.036 + z1)], [x0, h - t, s * (d / 2 - 0.036 + z0)]];
      dye(b, c, 0, 0.008).face(s > 0 ? quad : quad.reverse());
    }
    for (const y of [t / 2, h - t / 2]) bar(b, [-l / 2, y, s * (d / 2 - t / 2)], [l / 2, y, s * (d / 2 - t / 2)], t, light);
    for (const x of [-1, 1]) {
      bar(b, [x * (l / 2 - t / 2), 0, s * (d / 2 - t / 2)], [x * (l / 2 - t / 2), h, s * (d / 2 - t / 2)], t, light);
      for (const y of [0, h - 0.06]) dye(b, '#fff1d2').move(x * (l / 2 - t / 2 + 0.004), y + (y ? 0.006 : -0.004), s * (d / 2 - t / 2 + 0.004), () => b.box(t + 0.018, 0.062, t + 0.018, { bevel: 0 }));
    }
  }
  // Le toit, le fond, et leurs nervures.
  dye(b, mix(color, light, 0.3)).face([[-l / 2, h - 0.012, d / 2], [l / 2, h - 0.012, d / 2], [l / 2, h - 0.012, -d / 2], [-l / 2, h - 0.012, -d / 2]]);
  for (let k = 0; k < 5; k++) dye(b, light).move(-l / 2 + ((k + 0.5) / 5) * l, h - 0.014, 0, () => b.box(0.07, 0.012, d - 0.14, { bevel: 0 }));
  dye(b, dark).face([[-l / 2 + 0.02, 0, -d / 2], [-l / 2 + 0.02, 0, d / 2], [-l / 2 + 0.02, h, d / 2], [-l / 2 + 0.02, h, -d / 2]]);
  for (const x of [-1, 1]) for (const y of [t / 2, h - t / 2]) bar(b, [x * (l / 2 - t / 2), y, -d / 2 + t], [x * (l / 2 - t / 2), y, d / 2 - t], t, light);
  // Les portes et leurs crémones.
  b.move(l / 2, 0, 0, () => b.turn(Math.PI / 2, () => {
    for (const s of [-1, 1]) {
      const w = d / 2 - t;
      b.move(s * (w / 2), t, -0.02, () => dye(b, color).face([[-w / 2 + 0.005, 0, 0], [w / 2 - 0.005, 0, 0], [w / 2 - 0.005, h - t * 2, 0], [-w / 2 + 0.005, h - t * 2, 0]]));
      for (const x of [0.3, 0.74]) bar(b, [s * w * x, t * 0.6, 0.004], [s * w * x, h - t * 0.6, 0.004], 0.018, '#f2ead8');
      bar(b, [s * w * 0.3, h * 0.42, 0.018], [s * w * 0.74, h * 0.42, 0.018], 0.016, '#fff1d2');
    }
    dye(b, dark).face([[-0.005, t, -0.012], [0.005, t, -0.012], [0.005, h - t, -0.012], [-0.005, h - t, -0.012]]);
  }));
}

/** Conteneurs : deux caisses de tôle, celle du haut encore à ses élingues. */
const container = (): MeshData => {
  const b = new Builder(2410);
  front(b, -0.5, () => {
    const [l, h, d] = [1.26, 0.41, 0.48];
    b.move(-0.02, 0, 0, () => freight(b, l, h, d, '#2f86b8'));
    b.move(0.03, h + 0.012, 0.02, () => b.turn(0.36, () => {
      freight(b, l, h, d, '#e2582f');
      const top: Vec3 = [0, h + 0.27, 0];
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        wire(b, [[x * (l / 2 - 0.03), h, z * (d / 2 - 0.03)], [x * 0.02, top[1] - 0.02, z * 0.012]], 0.014, '#f2ead8', 5);
        bead(b, [x * (l / 2 - 0.03), h + 0.02, z * (d / 2 - 0.03)], 0.03, CHROME, 0);
      }
      // L'anneau, le croc, la moufle rayée, face à nous.
      b.move(top[0], top[1], top[2], () => b.turn(0.14, () => {
        hoop(b, 0.05, 0.05, 0.016, CHROME, 10, 5);
        plate(b, soft([[-0.115, 0.075], [-0.09, 0.0], [-0.03, -0.035], [0.05, -0.02], [0.095, 0.05], [0.075, 0.12], [0.03, 0.15], [0.03, 0.2], [-0.03, 0.2], [-0.03, 0.125], [0.03, 0.09], [0.035, 0.05], [0.005, 0.025], [-0.04, 0.035], [-0.065, 0.085], [-0.075, 0.13]]), 0.055, '#dfe7ea', { by: 0.012, edge: '#ffffff' });
        b.move(0, 0.175, 0, () => {
          plate(b, soft([[-0.125, 0], [0.125, 0], [0.145, 0.08], [0.11, 0.175], [-0.11, 0.175], [-0.145, 0.08]]), 0.14, '#f4b32c', { by: 0.016, edge: '#ffe08a' });
          for (const x of [-0.055, 0.02]) paint(b, [[x, 0.02], [x + 0.035, 0.02], [x + 0.07, 0.15], [x + 0.035, 0.15]], 0.072, EBONY);
          for (const x of [-0.05, 0.05]) wire(b, [[x, 0.165, 0], [x, 0.24, 0]], 0.014, '#f2ead8', 5);
        });
      }));
    }));
  });
  return b.build(0.35);
};

// --------------------------------------------------------- âge des étoiles

/** Un anneau de section quelconque autour de y, lisse, sans fond. */
const hoopOf = (b: Builder, line: Line, color: string, n: number, glow: Glow = 0): void => void dye(b, color, glow, 0.006).lathe(line, n);

/** Cœur de fusion : la gouttière d'alliage, l'anneau de lumière dedans, et les bobines qui l'enjambent. */
const fusion = (): MeshData => {
  const b = new Builder(2411);
  front(b, 0.1, () => {
    // Le socle et ses trois jambes.
    spun(b, [[0, 0], [0.4, 0, SHADE], [0.42, 0.03, '#ffffff'], [0.38, 0.06, ALLOY], [0.2, 0.075, ALLOY], [0.2, 0.09, JOINT], [0.16, 0.095, JOINT], [0.13, 0.3, SHADE], [0, 0.33, SHADE]], 20);
    for (let k = 0; k < 3; k++) b.turn((k / 3) * TAU + Math.PI / 3 + 0.35, () => { bar(b, [0, 0.05, 0.33], [0, 0.34, 0.47], 0.1, ALLOY, 0.07); bar(b, [0, 0.1, 0.392], [0, 0.29, 0.484], 0.03, '#b98aff', 0.012, [0, 0, 0], 2); });
    b.move(0, 0.5, 0, () => b.pitch(0.34, () => b.roll(-0.1, () => {
      const [big, r] = [0.5, 0.185];
      const ringAt = (from: number, to: number, steps: number, q: number): Point[] => bend(steps, (f) => { const a = ((from + (to - from) * f) * Math.PI) / 180; return [big + Math.cos(a) * q, Math.sin(a) * q, 0]; }).map(([x, y]): Point => [x, y]);
      const n = 26;
      hoopOf(b, ringAt(148, 392, 6, r), ALLOY, n);
      hoopOf(b, [...ringAt(150, 390, 4, r - 0.045)].reverse(), '#5a3f8c', n);
      const [[ax, ay], [cx, cy]] = [ringAt(148, 392, 1, r)[0], ringAt(148, 392, 1, r)[1]];
      const [[ex, ey], [gx, gy]] = [ringAt(150, 390, 1, r - 0.045)[0], ringAt(150, 390, 1, r - 0.045)[1]];
      hoopOf(b, [[ex, ey], [ax, ay]], '#ffffff', n);
      hoopOf(b, [[cx, cy], [gx, gy]], '#ffffff', n);
      // Le plasma : un anneau violet, son cœur blanc.
      const beam = (q: number, y: number, steps: number, color: string): void => hoopOf(b, bend(steps, (f) => { const a = -0.3 + f * (Math.PI + 0.6); return [big + Math.cos(a) * q, y + Math.sin(a) * q, 0]; }).map(([x, h]): Point => [x, h]), color, n, 2);
      beam(0.1, 0.02, 5, '#b45cff');
      beam(0.045, 0.092, 3, '#fdeaff');
      // Les bobines.
      for (let k = 0; k < 8; k++) b.turn(((k + 0.5) / 8) * TAU, () => {
        const [q0, q1, w] = [r - 0.012, r + 0.045, 0.048];
        const at = (f: number, q: number, x: number): Vec3 => { const a = ((-70 + f * 320) * Math.PI) / 180; return [x, Math.sin(a) * q, big + Math.cos(a) * q]; };
        const steps = 9;
        for (let i = 0; i < steps; i++) {
          const [p, s] = [i / steps, (i + 1) / steps];
          const color = i === 2 || i === 6 ? JOINT : ALLOY;
          dye(b, color).face([at(p, q1, -w), at(p, q1, w), at(s, q1, w), at(s, q1, -w)]);
          dye(b, i === 2 || i === 6 ? JOINT : SHADE).face([at(s, q0, w), at(s, q1, w), at(p, q1, w), at(p, q0, w)]).face([at(s, q1, -w), at(s, q0, -w), at(p, q0, -w), at(p, q1, -w)]);
          if (i > 1 && i < 7) dye(b, '#8a6fc4').face([at(s, q0, -w), at(s, q0, w), at(p, q0, w), at(p, q0, -w)]);
        }
      });
      // Le solénoïde du milieu.
      spun(b, [[0.11, -0.34], [0.13, -0.08, SHADE], [0.15, -0.08, JOINT], [0.15, -0.04, JOINT], [0.13, -0.04, ALLOY], [0.13, 0.05, ALLOY], [0.15, 0.05, JOINT], [0.15, 0.09, JOINT], [0.135, 0.09, ALLOY], [0.12, 0.17, '#ffffff'], [0.08, 0.19, ALLOY]], 14);
      spun(b, [[0.08, 0.185], [0.05, 0.225, '#d9a6ff'], [0, 0.24, '#fdeaff']], 12, 2);
    })));
  });
  return b.build(0.3);
};

/** Un membre de l'armature : une coque d'alliage entre deux articulations. */
function limb(b: Builder, a: Vec3, c: Vec3, w: number, color = ALLOY): void {
  const l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  upright(b, a, c, () => {
    dye(b, JOINT).box(w * 0.55, l, w * 0.6, { bevel: 0 });
    dye(b, color).move(0, l * 0.17, 0, () => b.box(w, l * 0.66, w * 1.05, { bevel: w * 0.2, taper: 1.12 }));
  });
}

/** Un vérin : le corps, la tige, les deux chapes. */
function ram(b: Builder, a: Vec3, c: Vec3, r: number): void {
  const mid = along(a, c, 0.55);
  const l = Math.hypot(mid[0] - a[0], mid[1] - a[1], mid[2] - a[2]);
  upright(b, a, mid, () => spun(b, [[r, 0], [r, l * 0.82, '#ffb545'], [r * 0.8, l, '#ffe2a0'], [0, l, '#ffe2a0']], 7));
  wire(b, [mid, c], r * 0.55, BRIGHT, 5);
}

/** Une articulation autour de x, son voyant du côté `s`. */
function pivot(b: Builder, [x, y, z]: Vec3, r: number, w: number, s: number): void {
  b.move(x - (s * w) / 2, y, z, () => b.roll((-s * Math.PI) / 2, () => {
    spun(b, [[0, 0], [r, 0, JOINT], [r, w * 0.72, '#4a5a6c'], [r * 0.82, w, ALLOY], [r * 0.45, w, '#ffffff']], 11);
    spun(b, [[r * 0.45, w], [0, w + 0.008, '#66e2ff']], 8, 2);
  }));
}

/** Exosquelette : personne dedans, il tient debout et porte sa caisse. */
const exosuit = (): MeshData => {
  const b = new Builder(2412);
  front(b, -0.62, () => {
    for (const s of [-1, 1]) {
      const x = s * 0.24;
      // Le pied, en deux pièces.
      dye(b, JOINT).move(x, 0, 0.05, () => b.box(0.2, 0.035, 0.4, { bevel: 0 }));
      dye(b, ALLOY).move(x, 0.03, 0.14, () => b.box(0.19, 0.075, 0.2, { bevel: 0.022, taper: 0.9 }));
      dye(b, SHADE).move(x, 0.03, -0.06, () => b.box(0.18, 0.09, 0.16, { bevel: 0, taper: 0.9 }));
      const [ankle, knee, hip]: Vec3[] = [[x, 0.13, -0.03], [x, 0.43, 0.1], [x, 0.74, -0.04]];
      limb(b, ankle, knee, 0.125);
      limb(b, knee, hip, 0.145);
      ram(b, [x, 0.16, -0.12], [x, 0.44, -0.03], 0.032);
      ram(b, [x + s * 0.09, 0.46, 0.05], [x + s * 0.09, 0.72, -0.1], 0.028);
      pivot(b, ankle, 0.06, 0.16, s);
      pivot(b, knee, 0.095, 0.19, s);
      pivot(b, hip, 0.095, 0.17, s);
      // Le bras de levage, de l'épaule au croc.
      const [shoulder, elbow, wrist]: Vec3[] = [[s * 0.33, 1.17, -0.17], [s * 0.36, 1.31, 0.2], [s * 0.27, 1.14, 0.5]];
      limb(b, shoulder, elbow, 0.115);
      limb(b, elbow, wrist, 0.1);
      ram(b, [s * 0.33, 1.02, -0.12], [s * 0.36, 1.23, 0.13], 0.028);
      pivot(b, shoulder, 0.095, 0.17, s);
      pivot(b, elbow, 0.072, 0.14, s);
      wire(b, [[wrist[0], 1.14, 0.5], [wrist[0], 1.05, 0.52]], 0.022, JOINT, 5);
      wire(b, bend(7, (f) => [wrist[0], 1.01 + Math.cos(f * 4.8) * 0.055, 0.52 + Math.sin(f * 4.8) * 0.055]), 0.022, '#ffb545', 5);
    }
    // La ceinture, l'échine, les épaules et leur bloc d'énergie.
    strap(b, bend(10, (f) => { const a = Math.PI * (0.5 + f); return [Math.sin(a) * 0.2, 0.77, Math.cos(a) * 0.17 - 0.04]; }), 0.1, 0.04, ALLOY, [0, 1, 0]);
    for (let k = 0; k < 4; k++) dye(b, k % 2 ? SHADE : ALLOY).move(0, 0.79 + k * 0.095, -0.2, () => b.box(0.15 + k * 0.012, 0.082, 0.1, { bevel: 0, taper: 0.88 }));
    dye(b, JOINT).move(0, 0.76, -0.2, () => b.box(0.08, 0.42, 0.07, { bevel: 0 }));
    bar(b, [-0.33, 1.17, -0.18], [0.33, 1.17, -0.18], 0.09, SHADE, 0.09);
    dye(b, ALLOY).move(0, 0.83, -0.3, () => b.box(0.38, 0.27, 0.14, { bevel: 0.03 }));
    dye(b, '#66e2ff', 2).move(0, 1.098, -0.3, () => b.box(0.24, 0.008, 0.035, { bevel: 0 }));
    for (const s of [-1, 1]) strap(b, smooth([[s * 0.11, 1.2, -0.13], [s * 0.12, 1.16, -0.02], [s * 0.13, 0.98, 0.0], [s * 0.15, 0.82, -0.1]], 2), 0.075, 0.022, '#ffb545', [1, 0, 0]);
    // La caisse, pendue aux deux crocs.
    b.move(0, 0.56, 0.53, () => {
      const [w, h, d] = [0.66, 0.38, 0.4];
      dye(b, '#f0782c').box(w, h, d, { bevel: 0.02 });
      for (const x of [-1, 1]) dye(b, '#ffe6c4').move(x * (w / 2 - 0.035), -0.008, 0, () => b.box(0.09, h + 0.016, d + 0.018, { bevel: 0.014 }));
      dye(b, '#8f3d16').move(0, h * 0.62, 0, () => b.box(w - 0.12, 0.02, d + 0.006, { bevel: 0 }));
      b.move(0, h * 0.34, d / 2 + 0.002, () => { for (const x of [-0.13, -0.03, 0.07]) paint(b, [[x, -0.05], [x + 0.045, -0.05], [x + 0.095, 0.05], [x + 0.05, 0.05]], 0.003, '#ffe6c4'); });
      for (const x of [-0.27, 0.27]) wire(b, bend(5, (f) => [x, h - 0.01 + Math.sin(f * Math.PI) * 0.06, -0.09 + f * 0.16]), 0.017, BRIGHT, 5);
    });
  });
  return b.build(0.35);
};

/** Bouclier d'énergie : l'émetteur, et sa coupole de lames, assez écartées pour voir au travers. */
const aegis = (): MeshData => {
  const b = new Builder(2413);
  front(b, 0, () => {
    // L'émetteur : trois patins, un disque, la lentille.
    spun(b, [[0, 0], [0.3, 0, SHADE], [0.32, 0.03, '#ffffff'], [0.3, 0.075, ALLOY], [0.255, 0.09, '#ffffff'], [0.25, 0.08, JOINT], [0.2, 0.08, JOINT], [0.17, 0.13, ALLOY], [0.1, 0.2, ALLOY], [0.085, 0.22, JOINT], [0.085, 0.25, JOINT], [0.13, 0.28, '#ffffff'], [0.14, 0.32, ALLOY], [0.11, 0.34, SHADE]], 18);
    spun(b, [[0.11, 0.335], [0.085, 0.4, '#8fe6ff'], [0, 0.44, '#f0fdff']], 14, 2);
    for (let k = 0; k < 3; k++) b.turn((k / 3) * TAU + 0.5, () => {
      dye(b, ALLOY).move(0, 0, 0.38, () => b.box(0.14, 0.075, 0.2, { bevel: 0.022, taper: 0.8 }));
      dye(b, '#66d8ff', 2).move(0, 0.075, 0.38, () => b.box(0.05, 0.008, 0.1, { bevel: 0 }));
    });
    // La coupole : des lames effilées aux deux bouts, un peu vrillées.
    const [r, low, high] = [0.72, 0.03, 0.86];
    const at = (a: number, v: number, q = r): Vec3 => { const t = (low + v * (high - low)) * (Math.PI / 2); return [Math.sin(a) * Math.cos(t) * q, 0.05 + Math.sin(t) * q * 1.2, Math.cos(a) * Math.cos(t) * q]; };
    const blades = 11;
    const steps = 7;
    for (let k = 0; k < blades; k++) {
      const spine = (v: number): number => (k / blades) * TAU + v * 0.42;
      const half = (v: number): number => ((TAU / blades) * 0.36 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) ** 0.7);
      for (let i = 0; i < steps; i++) {
        const [p, q] = [i / steps, (i + 1) / steps];
        for (const s of [-1, 1]) {
          const strip = (f0: number, f1: number, color: string, inner: string): void => {
            const quad = [at(spine(p) + s * half(p) * f0, p), at(spine(p) + s * half(p) * f1, p), at(spine(q) + s * half(q) * f1, q), at(spine(q) + s * half(q) * f0, q)];
            const out = s > 0 ? quad : [...quad].reverse();
            dye(b, color, 2, 0).face(out);
            dye(b, inner, 2, 0).face([...out].reverse());
          };
          strip(0, 0.62, mix('#2f9dff', '#59c8ff', p), '#1c5fae');
          strip(0.62, 1, '#c8f6ff', '#3f8fd8');
        }
      }
    }
    // Le pied de la coupole, et la clef où tout se rejoint.
    wire(b, bend(28, (f) => [Math.sin(f * TAU) * (r + 0.01), 0.03, Math.cos(f * TAU) * (r + 0.01)]), 0.02, '#8fe6ff', 4, 2);
    b.move(0, 0.05 + r * 1.2, 0, () => spun(b, [[0, -0.05], [0.1, -0.03, '#59c8ff'], [0.11, 0, '#c8f6ff'], [0, 0.05, '#f0fdff']], 12, 2));
  });
  return b.build(0.25);
};

/** Esprit de synthèse : un cristal suspendu au milieu de ses pensées, dans un berceau d'alliage. */
const mind = (): MeshData => {
  const b = new Builder(2414);
  front(b, 0, () => {
    spun(b, [[0, 0], [0.36, 0, SHADE], [0.38, 0.035, '#ffffff'], [0.34, 0.07, ALLOY], [0.24, 0.085, '#ffffff'], [0.235, 0.075, JOINT], [0.15, 0.075, JOINT], [0.13, 0.12, ALLOY], [0.1, 0.16, SHADE]], 20);
    spun(b, [[0.1, 0.155], [0.06, 0.19, '#8dffd6'], [0, 0.2, '#f2fff9']], 12, 2);
    const heart: Vec3 = [0, 0.74, 0];
    const r = 0.44;
    // Le berceau : quatre bras qui montent et se referment un peu.
    for (let k = 0; k < 4; k++) b.turn((k / 4) * TAU + 0.62, () => {
      const path = smooth([[0, 0.06, 0.29], [0, 0.17, 0.46], [0, 0.42, 0.59], [0, 0.72, 0.62], [0, 0.96, 0.54]], 2);
      const n = path.length;
      for (let i = 1; i < n; i++) {
        const w = 0.13 - 0.07 * ((i - 0.5) / n);
        const dark = i === 3 || i === 6;
        bar(b, path[i - 1], path[i], dark ? w * 0.82 : w, dark ? JOINT : ALLOY, dark ? 0.045 : 0.06, [1, 0, 0]);
      }
      bead(b, path[n - 1], 0.045, '#8dffd6', 1, 2);
      // Le filament qui va du bras au cristal.
      wire(b, smooth([path[n - 1], [0.05, 0.94, 0.4], [-0.04, 0.86, 0.26], [0, 0.8, 0.12]], 2), 0.011, '#8dffd6', 4, 2);
    });
    b.move(heart[0], heart[1], heart[2], () => {
      // Le cristal, sept pans et deux pointes.
      const sides = 7;
      const rows: ReadonlyArray<readonly [number, number]> = [[0, -0.33], [0.195, -0.1], [0.215, 0.05], [0, 0.35]];
      for (let k = 1; k < rows.length; k++) for (let s = 0; s < sides; s++) {
        const at = (q: number, i: number): Vec3 => [Math.sin((i / sides) * TAU + 0.2) * rows[q][0], rows[q][1], Math.cos((i / sides) * TAU + 0.2) * rows[q][0]];
        const quad = k === 1 ? [at(0, s), at(1, s + 1), at(1, s)] : k === 3 ? [at(2, s), at(2, s + 1), at(3, s)] : [at(1, s), at(1, s + 1), at(2, s + 1), at(2, s)];
        dye(b, ['#1fcf9a', '#7dffd0', '#3fe8b4', '#c9fff0'][(s * 3 + k) % 4], 3, 0).face(quad);
      }
      // Les pensées : des nœuds répartis sur une sphère, chacun relié à ses plus proches.
      const count = 19;
      const knots = Array.from({ length: count }, (_, k): Vec3 => { const y = 1 - ((k + 0.5) / count) * 2; const a = k * 2.39996 + 0.4; const q = Math.sqrt(1 - y * y); return [Math.cos(a) * q, y, Math.sin(a) * q]; });
      const linked = new Set<string>();
      knots.forEach((p, k) => {
        const near = knots.map((q, i) => [Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), i] as const).filter(([, i]) => i !== k).sort((x, y) => x[0] - y[0]).slice(0, 3);
        for (const [, i] of near) linked.add(`${Math.min(i, k)}-${Math.max(i, k)}`);
      });
      for (const key of linked) {
        const [p, q] = key.split('-').map((i) => knots[Number(i)]);
        wire(b, bend(3, (f) => { const m = unit(along(p, q, f)); return [m[0] * r, m[1] * r, m[2] * r]; }), 0.0115, m2(p, q), 3, 2);
      }
      knots.forEach((p, k) => bead(b, [p[0] * r, p[1] * r, p[2] * r], k % 4 === 1 ? 0.045 : 0.032, k % 4 === 1 ? '#ffd86a' : '#eafff6', k % 4 === 1 ? 1 : 0, 2));
    });
  });
  return b.build(0.25);
};
/** Un filament est plus sombre derrière que devant. */
const m2 = (p: Vec3, q: Vec3): string => mix('#1a8f74', '#4ff0bd', Math.min(1, Math.max(0, 0.5 + (p[2] + q[2]) * 0.4)));

/** Le même contour, vu dans un miroir, qui tourne toujours à gauche. */
const mirrored = (line: Line, s: number): Line => (s > 0 ? line : line.map(([x, y]): Point => [-x, y]).reverse());

/** Une lame de plasma debout, le tranchant du côté `s` : le dos d'alliage, un joint sombre, le fil de lumière. */
function saber(b: Builder, s: number, color: string): void {
  // La poignée.
  spun(b, [[0, -0.5], [0.05, -0.49, '#ffffff'], [0.066, -0.45, ALLOY], [0.05, -0.42, SHADE]], 11);
  for (let k = 0; k < 4; k++) spun(b, [[0.044, -0.42 + k * 0.066], [0.054, -0.405 + k * 0.066, '#5b6c80'], [0.054, -0.375 + k * 0.066, JOINT], [0.044, -0.354 + k * 0.066, JOINT]], 10);
  // La garde, et son voyant.
  plate(b, mirrored(soft([[-0.14, -0.2], [-0.05, -0.17], [0.06, -0.17], [0.2, -0.24], [0.3, -0.21], [0.24, -0.1], [0.12, -0.04], [-0.1, -0.05], [-0.2, -0.1], [-0.2, -0.16]]), s), 0.15, ALLOY, { by: 0.024, edge: '#ffffff', side: SHADE });
  b.move(0, -0.115, 0.074, () => b.pitch(Math.PI / 2, () => { spun(b, [[0.045, 0], [0.04, 0.014, JOINT], [0.03, 0.014, JOINT]], 12); spun(b, [[0.03, 0.01], [0, 0.026, '#ffffff']], 10, 2); }));
  // La courbe de la lame, et ce qu'il en reste d'épaisseur vers la pointe.
  const tall = 1.2;
  const bow = (y: number): number => 0.2 * (Math.max(0, y) / tall) ** 2;
  const slim = (y: number): number => Math.max(0, 1 - (Math.max(0, y) / tall) ** 5) ** 0.75;
  const side = (from: number, to: number, n: number, x: number): Point[] => Array.from({ length: n + 1 }, (_, k): Point => { const y = from + ((to - from) * k) / n; return [x * slim(y) - bow(y), y]; });
  // Le dos d'alliage et son joint sombre.
  plate(b, mirrored([...side(-0.06, 1.04, 6, 0.0), ...side(0.84, -0.06, 5, -0.105)], s), 0.085, ALLOY, { by: 0.02, edge: '#ffffff', side: SHADE });
  plate(b, mirrored([...side(-0.06, 1.12, 6, 0.04), ...side(1.0, -0.06, 6, -0.04)], s), 0.05, JOINT, { by: 0.006, edge: '#5b6c80', side: JOINT });
  // Le tranchant : un corps de couleur, un fil presque blanc.
  const steps = 9;
  for (let k = 0; k < steps; k++) {
    const at = (i: number, x: number, z: number): Vec3 => { const y = -0.05 + ((tall + 0.05) * (i / steps)); return [s * (x * slim(y) - bow(y)), y, z * (0.3 + 0.7 * slim(y))]; };
    for (const z of [1, -1]) for (const [x0, z0, x1, z1, c] of [[0.028, 0.03, 0.03, 0.04, color], [0.03, 0.04, 0.115, 0.04, color], [0.115, 0.04, 0.17, 0, mix(color, '#ffffff', 0.8)]] as const) {
      const quad = [at(k, x0, z0 * z), at(k, x1, z1 * z), at(k + 1, x1, z1 * z), at(k + 1, x0, z0 * z)];
      if (k === steps - 1) quad.pop();
      dye(b, c, 2, 0).face(s * z > 0 ? quad : quad.reverse());
    }
  }
  // Trois fentes dans le dos, qui disent d'où vient la lumière.
  for (const y of [0.16, 0.34, 0.52]) paint(b, mirrored([[-0.07 - bow(y), y], [-0.03 - bow(y), y + 0.02], [-0.03 - bow(y + 0.09), y + 0.11], [-0.07 - bow(y + 0.09), y + 0.09]], s), 0.044, color, 2);
}

/** Lames de plasma : deux sabres croisés, le fil allumé. */
const plasma = (): MeshData => {
  const b = new Builder(2415);
  front(b, 0, () => b.pitch(-0.14, () => {
    for (const s of [-1, 1]) b.move(0, 0.6, s * 0.08, () => b.roll(s * -0.8, () => b.move(0, -0.24, 0, () => saber(b, s, '#ff4fc0'))));
  }));
  return b.build(0.25);
};

export const LAST_FINDS: Record<string, () => MeshData> = {
  'find:steam': steam,
  'find:cans': cans,
  'find:dynamite': dynamite,
  'find:bayonet': bayonet,
  'find:telegraph': telegraph,
  'find:greenhouse': greenhouse,
  'find:penicillin': penicillin,
  'find:radar': radar,
  'find:vest': vest,
  'find:container': container,
  'find:fusion': fusion,
  'find:exosuit': exosuit,
  'find:aegis': aegis,
  'find:mind': mind,
  'find:plasma': plasma,
};
