import { along, TAU, upright } from '../buildings.ts';
import { cross, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Les découvertes des trois premières époques, chacune par son objet : silex, bois et cuir ; bronze et terre cuite ; fer,
 * pierre et parchemin. Même méthode que les ordres (`orders.ts`) : une silhouette franche, trois à cinq couleurs, des
 * proportions grossies, des contours clairs sur le fond sombre du bouton. Rien n'est à personne, rien ne bouge au vent.
 */

type Point = readonly [number, number];
type Line = readonly Point[];

/** Le studio tourne ses modèles : `front` les remet face à l'appareil, x vers la droite de l'image et z vers l'œil. */
const TURN = 0.62;
const front = (b: Builder, yaw: number, draw: () => void): Builder => b.turn(yaw - TURN, draw);

const EDGE = '#eef4f6';
const CORD = '#f6e3b0';
const ROPE = '#cfb27c';
const HEART = '#f3d09a';
const SOOT = '#3a2418';
const RED = '#d8402c';

// ------------------------------------------------------------ tailler

const skin = (b: Builder, color: string, vary = 0, glow: Glow = 0): Builder => b.use(color, { vary, glow, snow: 0 });

/** Une teinte tirée au sort autour de celle-ci, la même pour toute une pièce. */
const hue = (b: Builder, color: string, vary = 0.02): Vec3 => {
  const k = 1 + (b.random() - 0.5) * 2 * vary;
  const [x, y, z] = rgb(color);
  return [Math.min(255, x * k), Math.min(255, y * k), Math.min(255, z * k)];
};

/** Une face qui tourne le dos à `heart`, dans quelque ordre que viennent ses coins. */
function away(b: Builder, corners: readonly Vec3[], heart: Vec3, color?: Vec3): void {
  const n = cross(sub(corners[1], corners[0]), sub(corners[2], corners[0]));
  const o = sub(corners[0], heart);
  b.face(n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0 ? [...corners].reverse() : corners, 1, color);
}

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
  skin(b, color, 0, glow);
  const c = hue(b, color);
  for (const t of ears(line)) b.face(t.map((k): Vec3 => [line[k][0], line[k][1], z]), 1, c);
}

/** Une pièce découpée selon un contour, face à +z : ses arêtes rabattues prennent la lumière. */
function plate(b: Builder, line: Line, depth: number, color: string, o: { by?: number; edge?: string; side?: string } = {}): void {
  const { by = 0.022, edge = mix(color, '#fff4dc', 0.42), side = mix(color, '#6a3f20', 0.22) } = o;
  const z = depth / 2;
  const inner = inset(line, by);
  paint(b, inner, z, color);
  const [rim, flank] = [hue(b, edge), hue(b, side)];
  const at = ([x, y]: Point, d: number): Vec3 => [x, y, d];
  line.forEach((p, k) => {
    const j = (k + 1) % line.length;
    b.face([at(p, z - by), at(line[j], z - by), at(inner[j], z), at(inner[k], z)], 1, rim);
    b.face([at(p, -z), at(line[j], -z), at(line[j], z - by), at(p, z - by)], 1, flank);
  });
  for (const t of ears(line)) b.face(t.map((k) => at(line[k], -z)).reverse(), 1, flank);
}

/** Une pierre dressée le long de y : rayon, hauteur, couleur de la bande qui y mène. Ses pans vont d'un bout à l'autre. */
function hewn(b: Builder, rows: ReadonlyArray<readonly [number, number, string]>, sides: number, o: { rough?: number; squash?: number; spin?: number } = {}): void {
  const { rough = 0.05, squash = 1, spin = 0 } = o;
  const luck = Array.from({ length: sides }, () => 1 + (b.random() - 0.5) * 2 * rough);
  const at = (k: number, s: number): Vec3 => {
    const a = spin + (s / sides) * TAU;
    const r = rows[k][0] * luck[s % sides];
    return [Math.sin(a) * r, rows[k][1], Math.cos(a) * r * squash];
  };
  for (let k = 1; k < rows.length; k++) {
    skin(b, rows[k][2], 0.045);
    for (let s = 0; s < sides; s++) {
      const quad = [at(k - 1, s), at(k - 1, s + 1), at(k, s + 1), at(k, s)];
      if (rows[k - 1][0] < 1e-4) quad.splice(0, 1);
      else if (rows[k][0] < 1e-4) quad.splice(2, 1);
      b.face(quad);
    }
  }
}

/** Une lame le long de y : à chaque hauteur sa demi-largeur et sa demi-épaisseur, le fil sur les bords. */
function blade(b: Builder, rows: ReadonlyArray<readonly [number, number, number]>, color: string, light: string): void {
  for (let k = 1; k < rows.length; k++) {
    const [[y0, w0, t0], [y1, w1, t1]] = [rows[k - 1], rows[k]];
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        const all: Vec3[] = [[0, y0, z * t0], [x * w0, y0, 0], [x * w1, y1, 0], [0, y1, z * t1]];
        const pts = all.filter((p, i) => i === 0 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1], p[2] - all[i - 1][2]) > 1e-5);
        if (pts.length > 2) skin(b, x < 0 ? light : color, 0.02).face(x * z < 0 ? pts.reverse() : pts);
      }
    }
  }
}

/** Un aplat couché sur une surface, `n` sa normale : un trou, un clou plat, un reflet. */
function decal(b: Builder, at: Vec3, n: Vec3, line: Line, color: string, glow: Glow = 0): void {
  const y = unit(n);
  const x = unit(cross(Math.abs(y[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], y));
  const z = cross(y, x);
  skin(b, color, 0, glow).face(line.map(([p, q]): Vec3 => [at[0] + x[0] * p + z[0] * q, at[1] + x[1] * p + z[1] * q, at[2] + x[2] * p + z[2] * q]));
}
const oval = (rx: number, ry: number, sides: number): Line => Array.from({ length: sides }, (_, k): Point => [Math.cos((k / sides) * TAU) * rx, Math.sin((k / sides) * TAU) * ry]);
const spot = (b: Builder, at: Vec3, n: Vec3, rx: number, ry: number, sides: number, color: string, glow: Glow = 0): void => decal(b, at, n, oval(rx, ry, sides), color, glow);

// ------------------------------------------------------- lier et porter

const cord = (b: Builder, path: readonly Vec3[], r: number, color = CORD, sides = 6): void => void skin(b, color, 0.04).tube(path, r, sides);

/** Quelques tours de lien autour de y. */
function wrap(b: Builder, y: number, r: number, turns: number, thick = 0.034, color = CORD, sides = 9): void {
  for (let k = 0; k < turns; k++) {
    skin(b, k % 2 ? mix(color, ROPE, 0.4) : color, 0.03);
    b.move(0, y + k * thick, 0, () => b.lathe([[r - thick * 0.25, 0], [r + thick * 0.3, thick * 0.5], [r - thick * 0.25, thick]], sides));
  }
}

/** Une bande plate le long d'un chemin, sa largeur selon `across` : une bretelle, une sangle, un cerclage. */
function strap(b: Builder, path: readonly Vec3[], across: Vec3, w: number, thick: number, color: string, edge = mix(color, '#fff4dc', 0.35)): void {
  const [flat, rim] = [hue(b, color), hue(b, edge)];
  const rows = path.map((p, k) => {
    const d = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    const up = unit(cross(d, across));
    const side = cross(up, d);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]): Vec3 => [0, 1, 2].map((a) => p[a] + (side[a] * s * w + up[a] * t * thick) / 2) as unknown as Vec3);
  });
  skin(b, color);
  for (let k = 1; k < rows.length; k++) {
    const heart = along(path[k - 1], path[k], 0.5);
    for (let q = 0; q < 4; q++) away(b, [rows[k - 1][q], rows[k - 1][(q + 1) % 4], rows[k][(q + 1) % 4], rows[k][q]], heart, q % 2 ? rim : flat);
  }
  away(b, rows[0], path[1], rim);
  away(b, rows[rows.length - 1], path[path.length - 2], rim);
}

/** Un bois rond fermé aux deux bouts. */
function stick(b: Builder, path: readonly Vec3[], r: number | readonly number[], color: string, o: { sides?: number; cap?: string } = {}): void {
  const { sides = 8, cap = HEART } = o;
  skin(b, color, 0.03).tube(path, r, sides);
  const n = path.length - 1;
  const [r0, r1] = typeof r === 'number' ? [r, r] : [r[0], r[n]];
  for (const [end, from, q] of [[path[0], path[1], r0], [path[n], path[n - 1], r1]] as const) {
    if (q > 0.004) upright(b, end, along(from, end, 2), () => skin(b, cap).lathe([[q, -0.001], [q * 0.72, q * 0.24], [0, q * 0.3]], sides));
  }
}

// ------------------------------------------------------ l'âge de pierre

/** Une pierre éclatée le long de y : à chaque hauteur ses deux bords ; chaque éclat part du fil et meurt sur l'arête du milieu. */
function knapped(b: Builder, rows: ReadonlyArray<readonly [number, number, number]>, thick: number, tones: readonly string[], rind?: string): void {
  const n = rows.length - 1;
  const swell = (y: number): number => Math.sin(Math.min(1, (y - rows[0][0]) / (rows[n][0] - rows[0][0]) + 0.16) * Math.PI) ** 0.6 || 0;
  for (const s of [1, -1]) {
    // L'arête serpente, et descend un peu : les éclats sont en biais.
    const ridge = rows.map(([y, l, r], k): Vec3 => [(l + r) / 2 + (k % n ? (k % 2 ? 0.035 : -0.03) * s : 0), k === 0 || k === n ? y : y - 0.035, s * thick * 0.5 * swell(y)]);
    for (const side of [1, 2] as const) {
      const rim = rows.map((row): Vec3 => [row[side], row[0], 0]);
      const mid = rim.map((p, k): Vec3 => { const [x, y, z] = along(p, ridge[k], k % 2 ? 0.2 : 0.28); return [x, y, z + s * thick * 0.13 * swell(p[1])]; });
      for (let k = 0; k < n; k++) {
        const old = rind && k === 0;
        const heart: Vec3 = [(rows[k][1] + rows[k][2]) / 2, rows[k][0], -s * thick];
        const cut = (pts: Vec3[], color: string): void => {
          // À la pointe, des coins se confondent.
          const own = pts.filter((p, i) => Math.hypot(...sub(p, pts[(i + pts.length - 1) % pts.length])) > 1e-5);
          if (own.length > 2) { skin(b, color, 0.03); away(b, own, heart); }
        };
        cut([rim[k], rim[k + 1], mid[k + 1], mid[k]], old ? rind : EDGE);
        const tone = old ? rind : tones[(k * 2 + side + (s > 0 ? 0 : 1)) % tones.length];
        cut([mid[k], mid[k + 1], ridge[k + 1]], tone);
        cut([mid[k], ridge[k + 1], ridge[k]], old ? rind : mix(tone, '#ffffff', 0.12));
      }
    }
  }
}

/** Silex taillé : le biface sur son enclume, les éclats que l'on vient d'en détacher et le bois de cerf qui a frappé. */
const flint = (): MeshData => {
  const b = new Builder(2101);
  front(b, -0.1, () => {
    b.turn(0.35, () => hewn(b, [[0.5, 0, '#c9a27a'], [0.58, 0.1, '#b98e64'], [0.55, 0.23, '#c9a27a'], [0.47, 0.3, '#f0d5ac'], [0, 0.315, '#dfbd90']], 8, { rough: 0.13, squash: 0.74 }));
    b.move(-0.01, 0.27, -0.04, () => b.roll(0.17, () => b.pitch(-0.12, () => b.turn(0.16, () => knapped(b, [
      [0, -0.14, 0.12], [0.1, -0.33, 0.31], [0.25, -0.385, 0.41], [0.39, -0.415, 0.38], [0.53, -0.345, 0.375], [0.68, -0.3, 0.265], [0.82, -0.185, 0.2], [0.95, -0.115, 0.09], [1.08, 0, 0],
    ], 0.26, ['#566b7b', '#7a90a1', '#495c6a', '#6a8092', '#8398a8'], '#fbe8c2')))));
    for (const [x, y, z, yaw, s] of [[0.36, 0.32, 0.16, 0.4, 1.1], [0.62, 0.03, 0.26, 1.2, 1.35], [-0.6, 0.03, 0.22, -0.7, 1.2], [0.3, 0.03, 0.5, 2.9, 1.25]]) {
      b.move(x, y, z, () => b.turn(yaw, () => b.pitch(-1.2, () => b.size(s, s, s, () => b.move(0, -0.1, 0, () => knapped(b, [[0, -0.03, 0.04], [0.07, -0.08, 0.075], [0.14, -0.07, 0.09], [0.24, 0, 0]], 0.09, ['#8ba0ae', '#a9bcc8', '#7b90a0']))))));
    }
    // Le bois de cerf.
    const horn = '#f2dcb4';
    stick(b, [[-0.6, 0.06, 0.52], [-0.34, 0.075, 0.5], [-0.12, 0.11, 0.45], [0.06, 0.2, 0.43]], [0.062, 0.05, 0.045, 0.014], horn, { cap: '#fff0d2' });
    skin(b, horn).tube([[-0.36, 0.08, 0.5], [-0.27, 0.16, 0.52], [-0.24, 0.28, 0.5]], [0.042, 0.034, 0.006], 7);
  });
  return b.build(0.4);
};

/** Une baie ronde, son reflet peint du côté du soleil. */
function berry(b: Builder, p: Vec3, r: number, color: string): void {
  skin(b, color, 0.05).move(p[0], p[1], p[2], () => b.lathe([[r * 0.8, -r * 0.6], [r, 0], [r * 0.74, r * 0.67], [0, r]], 8));
  const n = unit([-0.35, 0.75, 0.62]);
  spot(b, [p[0] + n[0] * r * 0.99, p[1] + n[1] * r * 0.99, p[2] + n[2] * r * 0.99], n, r * 0.24, r * 0.2, 5, mix(color, '#ffffff', 0.72));
}

/** Paniers tressés : la hotte et ses deux bretelles, pleine à ras bord. */
const basket = (): MeshData => {
  const b = new Builder(2102);
  const high = 0.8;
  const deep = 0.84;
  const wide = (v: number): number => 0.27 + 0.15 * v + 0.035 * Math.sin(v * Math.PI);
  const at = (a: number, v: number, out = 0): Vec3 => [Math.sin(a) * (wide(v) + out), v * high, Math.cos(a) * (wide(v) + out) * deep];
  front(b, 0.38, () => {
    // Le noir de l'osier derrière le tressage.
    skin(b, '#7a4a22').size(1, 1, deep, () => b.lathe([0, 0.3, 0.6, 1].map((v) => [wide(v) - 0.012, v * high] as const), 16));
    const [rows, cols] = [8, 20];
    for (let j = 0; j < rows; j++) {
      const [v0, v1] = [(j + 0.06) / rows, (j + 0.94) / rows];
      for (let i = 0; i < cols; i++) {
        const [a0, a1] = [(i / cols) * TAU, ((i + 1) / cols) * TAU];
        const am = (a0 + a1) / 2;
        if ((i + j) % 2) {
          skin(b, '#c98d45', 0.05).face([at(a0 + 0.05, v0 - 0.01), at(a1 - 0.05, v0 - 0.01), at(a1 - 0.05, v1 + 0.01), at(a0 + 0.05, v1 + 0.01)]);
          continue;
        }
        const c = hue(b, j % 4 === 2 ? '#b4552c' : '#f0c56e', 0.05);
        b.face([at(a0 - 0.03, v0, -0.004), at(am, v0, 0.026), at(am, v1, 0.026), at(a0 - 0.03, v1, -0.004)], 1, c);
        b.face([at(am, v0, 0.026), at(a1 + 0.03, v0, -0.004), at(a1 + 0.03, v1, -0.004), at(am, v1, 0.026)], 1, c);
        b.face([at(a0 - 0.03, v1, -0.004), at(am, v1, 0.026), at(a1 + 0.03, v1, -0.004)], 1, c.map((x) => Math.min(255, x * 1.08)) as unknown as Vec3);
      }
    }
    // Le bord, une grosse tresse.
    const lip = Array.from({ length: 21 }, (_, k): Vec3 => at((k / 20) * TAU, 1, 0.012));
    skin(b, '#ffe0a0').tube(lip, 0.04, 6);
    skin(b, '#c98d45').tube(Array.from({ length: 17 }, (_, k): Vec3 => at((k / 16) * TAU, 0.02, 0.006)), 0.028, 5);
    // Les baies, en tas.
    skin(b, '#5a2020').move(0, high - 0.04, 0, () => b.size(1, 1, deep, () => b.lathe([[0.42, 0], [0.24, 0.14], [0, 0.18]], 12)));
    const heap: ReadonlyArray<readonly [number, number, number]> = [[8, 0.335, 0.045], [7, 0.2, 0.135], [3, 0.075, 0.215]];
    heap.forEach(([n, r, y], row) => {
      for (let k = 0; k < n; k++) {
        const a = ((k + row * 0.5) / n) * TAU + 0.2;
        const blue = (k * 3 + row) % 5 === 1;
        berry(b, [Math.sin(a) * r, high + y, Math.cos(a) * r * deep], 0.098 - row * 0.004, blue ? '#4c62c8' : k % 2 ? '#e23a2e' : '#c4241f');
      }
    });
    for (const [a, lift] of [[0.75, 0.5], [-1.3, 0.75], [-0.85, 0.35]]) {
      skin(b, '#86c440', 0.05).blade([Math.sin(a) * 0.3, high + 0.1, Math.cos(a) * 0.26], [Math.sin(a), lift, Math.cos(a)], 0.26, 0.15, [Math.sin(a) * 0.3, 1, 0.4]);
    }
    // Les bretelles, et leurs chevilles d'os.
    for (const s of [-1, 1]) {
      strap(b, [[s * 0.15, 0.8, 0.3], [s * 0.18, 0.79, 0.47], [s * 0.205, 0.62, 0.56], [s * 0.21, 0.4, 0.555], [s * 0.19, 0.2, 0.44], [s * 0.15, 0.09, 0.2]], [1, 0, 0], 0.095, 0.028, '#9c4a2c', '#e8a878');
      b.move(s * 0.205, 0.62, 0.585, () => b.roll(s * 0.3, () => b.roll(Math.PI / 2, () => skin(b, '#fff0d0').lathe([[0, -0.075], [0.026, -0.06], [0.018, 0], [0.026, 0.06], [0, 0.075]], 6))));
    }
  });
  return b.build(0.5);
};

/** Braises gardées : le pot percé où couve le feu, son couvercle ôté. */
const embers = (): MeshData => {
  const b = new Builder(2103);
  const clay = '#c4653a';
  const belly: ReadonlyArray<readonly [number, number]> = [[0.2, 0], [0.24, 0.02], [0.37, 0.15], [0.43, 0.31], [0.41, 0.46], [0.32, 0.6], [0.285, 0.66], [0.3, 0.71], [0.35, 0.755]];
  front(b, 0, () => {
    b.move(-0.08, 0, 0, () => {
      skin(b, clay).lathe(belly, 20);
      skin(b, '#e89a68').lathe([[0.35, 0.755], [0.36, 0.775], [0.335, 0.785], [0.3, 0.77]], 20);
      skin(b, '#7a2c16').lathe([[0.3, 0.77], [0.265, 0.7], [0.27, 0.62]], 20);
      // Les braises : le cœur clair, la croûte sombre par-dessus.
      skin(b, '#d2480a', 0, 2).lathe([[0.29, 0.66], [0.15, 0.71], [0, 0.72]], 14);
      for (let k = 0; k < 11; k++) {
        const a = k * 2.4;
        const r = 0.225 * Math.sqrt((k + 0.4) / 11);
        const hot = k % 3 !== 1;
        skin(b, hot ? ['#e8680c', '#5a2a1c', '#ffae34'][k % 3] : '#5a2a1c', 0, hot ? 2 : 0).move(Math.sin(a) * r, 0.735 + (0.24 - r) * 0.12, Math.cos(a) * r, () => b.turn(a, () => b.ball(0.075, 0.055, 0.065, { detail: 0, flat: true })));
      }
      // Deux rangs de trous : on voit le feu au travers.
      const hole = (y: number, r: number, slope: number, a: number, w: number, h: number): void => {
        const n: Vec3 = [Math.sin(a), slope, Math.cos(a)];
        const p = (out: number, low: number): Vec3 => [Math.sin(a) * (r + out), y - low + slope * out, Math.cos(a) * (r + out)];
        // Une petite flamme découpée dans la terre.
        const drop = (q: number): Line => ([[0, 1], [-0.5, 0.25], [-0.72, -0.35], [-0.4, -0.88], [0.4, -0.88], [0.72, -0.35], [0.5, 0.25]] as const).map(([x, y]): Point => [x * w * q, y * h * q]);
        decal(b, p(0.005, 0), n, drop(1.42), '#5e2010');
        decal(b, p(0.011, h * 0.05), n, drop(1), '#e0560a', 2);
        decal(b, p(0.016, h * 0.3), n, drop(0.52), '#ffc04a', 2);
      };
      for (let k = 0; k < 7; k++) hole(0.375, 0.426, 0.1, (k / 7) * TAU + 0.16, 0.082, 0.1);
      for (let k = 0; k < 7; k++) hole(0.2, 0.384, -0.42, ((k + 0.5) / 7) * TAU + 0.16, 0.046, 0.052);
      // Une frise claire à l'épaule, et le lien du col.
      for (let k = 0; k < 18; k++) {
        const [a, c] = [(k / 18) * TAU, ((k + 1) / 18) * TAU];
        const p = (q: number, r: number, y: number): Vec3 => [Math.sin(q) * r, y, Math.cos(q) * r];
        skin(b, '#ffe6bc').face([p(a, 0.379, 0.52), p(c, 0.379, 0.52), p((a + c) / 2, 0.336, 0.588)]);
      }
      b.move(0, 0.625, 0, () => wrap(b, 0, 0.292, 2, 0.036, CORD, 16));
      // La lanière, d'une oreille à l'autre.
      const arch = Array.from({ length: 11 }, (_, k): Vec3 => { const a = (k / 10) * Math.PI; return [-Math.cos(a) * 0.36, 0.64 + Math.sin(a) * 0.52, -Math.sin(a) * 0.05]; });
      strap(b, arch, [0, 0, 1], 0.07, 0.03, '#8a4a28', '#d89a62');
      for (const s of [-1, 1]) {
        skin(b, '#b0552e').move(s * 0.355, 0.63, 0, () => b.ball(0.06, 0.06, 0.07));
      }
    });
    // Le couvercle, appuyé au pied.
    b.move(0.42, 0.2, 0.27, () => b.turn(0.5, () => b.roll(-0.85, () => b.pitch(0.25, () => {
      skin(b, '#d67a4a').lathe([[0, -0.03], [0.22, -0.02], [0.245, 0.01], [0.23, 0.04], [0.15, 0.1], [0.05, 0.125]], 16);
      skin(b, '#f0a878').lathe([[0.05, 0.12], [0.04, 0.15], [0.075, 0.19], [0.05, 0.23], [0, 0.24]], 10);
      skin(b, '#ffe6bc').lathe([[0.196, 0.072], [0.172, 0.092]], 16);
    }))));
  });
  return b.build(0.4);
};

/** Une penne le long de x, au-dessus de l'axe ; la pointe est du côté des x qui croissent. */
function vane(b: Builder, x0: number, long: number, high: number, color: string, tip: string): void {
  plate(b, [[x0, 0.02], [x0 + long, 0.015], [x0 + long * 0.82, high * 0.62], [x0 + long * 0.3, high], [x0 - long * 0.14, high * 0.96]], 0.022, color, { by: 0.008 });
  paint(b, [[x0 - long * 0.06, high * 0.42], [x0 + long * 0.2, high * 0.42], [x0 + long * 0.1, high * 0.9], [x0 - long * 0.1, high * 0.86]], 0.0125, tip);
}

/** Propulseur : le bois sculpté en tête de cheval, et la sagaie calée contre son crochet. */
const thrower = (): MeshData => {
  const b = new Builder(2104);
  front(b, -0.12, () => b.move(-0.02, 0.84, 0, () => b.pitch(-0.12, () => b.roll(0.78, () => {
    const wood = '#e0a860';
    const body: Line = [[-0.42, -0.2], [-0.05, -0.185], [0.2, -0.18], [0.27, -0.115], [0.2, -0.05], [-0.42, -0.045], [-0.5, -0.03], [-0.535, 0.055], [-0.6, 0.1], [-0.655, 0.005], [-0.79, -0.13], [-0.87, -0.25], [-0.85, -0.315], [-0.785, -0.335], [-0.7, -0.27], [-0.56, -0.31], [-0.5, -0.27]];
    plate(b, body, 0.17, wood, { by: 0.024, edge: '#ffdca0', side: '#a96a32' });
    // L'œil, le naseau, la crinière et les traits gravés.
    paint(b, Array.from({ length: 7 }, (_, k): Point => [-0.67 + Math.cos((k / 7) * TAU) * 0.026, -0.1 + Math.sin((k / 7) * TAU) * 0.026]), 0.088, SOOT);
    paint(b, [[-0.825, -0.265], [-0.8, -0.28], [-0.785, -0.25], [-0.805, -0.24]], 0.088, SOOT);
    paint(b, [[-0.745, -0.265], [-0.735, -0.275], [-0.66, -0.2], [-0.67, -0.19]], 0.088, '#8a4a20');
    for (let k = 0; k < 4; k++) paint(b, [[-0.555 + k * 0.05, -0.2 + k * 0.012], [-0.535 + k * 0.05, -0.2 + k * 0.012], [-0.515 + k * 0.05, -0.075], [-0.535 + k * 0.05, -0.075]], 0.088, '#8a4a20');
    for (const x of [-0.31, -0.24]) paint(b, [[x, -0.165], [x + 0.036, -0.165], [x + 0.036, -0.072], [x, -0.072]], 0.088, RED);
    // La poignée, gainée de cuir.
    b.move(0.0, -0.116, 0, () => b.roll(-Math.PI / 2, () => b.size(1, 1, 1.12, () => {
      for (let k = 0; k < 4; k++) skin(b, k % 2 ? '#b5653a' : '#94482a').move(0, -0.12 + k * 0.07, 0, () => b.lathe([[0.08, 0], [0.1, 0.018], [0.1, 0.052], [0.08, 0.07]], 10));
    })));
    // La dragonne, ses deux perles et sa plume.
    b.move(0.25, -0.12, 0, () => b.roll(-0.72, () => {
      cord(b, [[0, 0.02, 0], [0.12, -0.06, 0.01], [0.17, -0.2, 0.01], [0.1, -0.31, 0], [0.01, -0.22, 0], [0.0, -0.05, 0.03], [0, 0.02, 0.03]], 0.017);
      cord(b, [[0.1, -0.3, 0], [0.11, -0.4, 0.01]], 0.015);
      for (const [y, c] of [[-0.36, '#4fa8b8'], [-0.42, RED]] as const) skin(b, c).move(0.105, y, 0.01, () => b.ball(0.038, 0.03, 0.038, { detail: 1 }));
      b.move(0.11, -0.44, 0.01, () => plate(b, [[0, 0], [-0.045, -0.08], [-0.035, -0.2], [0.012, -0.27], [0.045, -0.18], [0.045, -0.07]], 0.02, '#fff2d6', { by: 0.008 }));
    }));
    // La sagaie.
    b.move(-0.535, 0.0, 0, () => b.roll(0.15, () => b.move(0.535, 0.015, 0, () => {
      stick(b, [[-0.52, 0, 0], [0.05, 0.012, 0], [0.5, 0, 0]], [0.045, 0.043, 0.042], '#f4d9a4');
      for (const [turn, c] of [[0, RED], [2.1, '#f2ead8'], [-2.1, '#c2301f']] as const) b.pitch(turn, () => vane(b, -0.42, 0.36, 0.21, c, '#fff2d6'));
      for (const x of [-0.02, 0.07]) skin(b, RED).move(x, 0.012, 0, () => b.roll(-Math.PI / 2, () => b.lathe([[0.043, 0], [0.049, 0.01], [0.049, 0.04], [0.043, 0.05]], 8)));
      b.move(0.49, 0, 0, () => b.roll(-Math.PI / 2, () => {
        blade(b, [[-0.02, 0.06, 0.045], [0.09, 0.145, 0.055], [0.18, 0.13, 0.05], [0.44, 0, 0]], '#a9bcc8', EDGE);
        wrap(b, -0.12, 0.049, 4, 0.036);
      }));
    })));
  }))));
  return b.build(0.35);
};

/** Un poisson pendu par la queue, le nez en bas ; la queue est à l'origine. */
function fish(b: Builder): void {
  plate(b, [[-0.07, 0.0], [-0.022, -0.075], [-0.07, -0.17], [-0.09, -0.28], [-0.06, -0.4], [0, -0.47], [0.06, -0.4], [0.09, -0.28], [0.07, -0.17], [0.022, -0.075], [0.07, 0.0], [0, -0.03]].map(([x, y]): Point => [x * 1.15, y]), 0.08, '#6fa9c4', { by: 0.022, edge: '#d4eef5', side: '#4a7f98' });
  paint(b, [[-0.03, -0.17], [-0.045, -0.28], [-0.02, -0.36], [0.02, -0.36], [0.03, -0.28], [0.018, -0.17]], 0.042, '#f2fbfc');
  paint(b, Array.from({ length: 6 }, (_, k): Point => [0.03 + Math.cos((k / 6) * TAU) * 0.014, -0.4 + Math.sin((k / 6) * TAU) * 0.014]), 0.046, '#22333c');
}

/** Viande fumée : le séchoir de branches, ses lanières et son poisson au-dessus de la fumée. */
const smoking = (): MeshData => {
  const b = new Builder(2105);
  front(b, 0.3, () => {
    for (const s of [-1, 1]) {
      stick(b, [[s * 0.5, 0, 0.3], [s * 0.46, 0.5, 0.05], [s * 0.45, 1.02, -0.2]], [0.045, 0.042, 0.036], '#a86c3c');
      stick(b, [[s * 0.5, 0, -0.3], [s * 0.47, 0.5, -0.05], [s * 0.46, 1.02, 0.2]], [0.045, 0.042, 0.036], '#c4884e');
      for (const q of [-1, 1]) cord(b, Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8) * TAU; return [s * 0.468 + Math.sin(a) * 0.066, 0.62 + Math.cos(a) * q * 0.05, Math.cos(a) * 0.075]; }), 0.024, CORD, 5);
    }
    stick(b, [[-0.66, 0.8, 0], [0, 0.77, 0], [0.66, 0.8, 0]], 0.046, '#e0ae6c');
    // Les lanières, repliées sur la perche, leur gras clair.
    const strip = (x: number, long: number, w: number, lean: number, color: string): void => {
      b.move(x, 0.83, 0.06, () => b.roll(lean, () => {
        plate(b, soft([[-w, 0], [-w * 1.05, -long * 0.3], [-w * 0.8, -long * 0.62], [-w * 0.95, -long * 0.9], [-w * 0.2, -long], [w * 0.7, -long * 0.93], [w, -long * 0.6], [w * 0.8, -long * 0.3], [w, 0]]), 0.075, color, { by: 0.02, edge: '#f08a68', side: '#7c1f18' });
        paint(b, [[-w * 0.35, -long * 0.12], [-w * 0.5, -long * 0.5], [-w * 0.3, -long * 0.84], [-w * 0.08, -long * 0.8], [-w * 0.2, -long * 0.5], [-w * 0.05, -long * 0.12]], 0.0395, '#ffdcc0');
      }));
    };
    strip(-0.31, 0.5, 0.085, 0.03, '#c23a2a');
    strip(-0.1, 0.42, 0.08, -0.04, '#a92c22');
    strip(0.33, 0.47, 0.085, -0.02, '#c23a2a');
    b.move(0.12, 0.84, 0.065, () => fish(b));
    // Le feu qui couve, entre ses pierres.
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + 0.3;
      const r = 0.1;
      b.move(Math.sin(a) * 0.29, 0, Math.cos(a) * 0.21, () => hewn(b, [[r * 0.85, 0, '#aaa59b'], [r, r * 0.5, k % 2 ? '#aaa59b' : '#c4bfb4'], [r * 0.66, r * 1.05, k % 2 ? '#c4bfb4' : '#dcd8cd'], [0, r * 1.15, '#e2ded4']], 7, { rough: 0.12, squash: 0.85, spin: k }));
    }
    skin(b, '#d2480a', 0, 2).lathe([[0.25, 0.03], [0.12, 0.1], [0, 0.12]], 9);
    for (const [x, z, c] of [[-0.09, 0.08, '#5a2a1c'], [0.1, 0.06, '#ffae34'], [0.02, 0.1, '#e8680c'], [0.0, -0.05, '#5a2a1c']] as const) skin(b, c, 0, c === '#5a2a1c' ? 0 : 2).move(x, 0.11, z, () => b.ball(0.065, 0.05, 0.055, { detail: 0, flat: true }));
    // La fumée monte derrière, en bouffées de plus en plus grosses.
    for (const [x, y, z, r] of [[-0.02, 0.27, -0.12, 0.075], [0.09, 0.42, -0.16, 0.1], [-0.06, 0.6, -0.18, 0.125], [0.1, 0.84, -0.2, 0.15], [-0.07, 1.03, -0.18, 0.15], [0.12, 1.12, -0.22, 0.11]]) {
      skin(b, '#cdd6dc', 0.03).move(x, y, z, () => b.ball(r * 1.1, r * 0.92, r, { detail: 1, under: 0.86 }));
    }
  });
  return b.build(0.45);
};

// ------------------------------------------- l'âge du bronze et du fer

const BRONZE = '#e09a3a';
const GLEAM = '#ffdf96';
const IRON = '#8493a0';

/** Une tranche verticale d'un disque de rayon `r`, de `x0` à `x1` : une planche de roue ou de bouclier. */
function slice(r: number, x0: number, x1: number, n = 6): Line {
  const arc = (from: number, to: number, s: number): Point[] => Array.from({ length: n + 1 }, (_, k): Point => { const a = from + ((to - from) * k) / n; return [Math.sin(a) * r, s * Math.cos(a) * r]; });
  const [a0, a1] = [Math.asin(x0 / r), Math.asin(x1 / r)];
  const all = [...arc(a0, a1, -1), ...arc(a1, a0, 1)];
  return all.filter((p, k) => { const q = all[(k + 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
}

/** Ce qui est tourné autour de y se retrouve face à +z. */
const facing = (b: Builder, draw: () => void): Builder => b.pitch(Math.PI / 2, draw);

/** Araire : le soc de bronze dans la motte qu'il retourne. */
const plough = (): MeshData => {
  const b = new Builder(2106);
  front(b, 0.32, () => {
    // La terre : l'herbe devant, le sillon derrière.
    const soil = '#8a5432';
    b.move(0.02, 0, 0, () => b.turn(0.2, () => hewn(b, [[0.6, 0, '#6d3f26'], [0.66, 0.06, '#6d3f26'], [0.6, 0.15, soil], [0, 0.17, soil]], 11, { rough: 0.07, squash: 0.58 })));
    skin(b, '#4a2817').face([[-0.14, 0.176, 0.05], [0.56, 0.166, 0.07], [0.56, 0.166, -0.05], [-0.14, 0.176, -0.05]]);
    for (const [x, z, r] of [[0.0, 0.17, 0.12], [0.17, 0.2, 0.135], [0.35, 0.18, 0.125], [0.5, 0.12, 0.1], [0.1, -0.15, 0.1], [0.28, -0.17, 0.115], [0.44, -0.15, 0.1]]) {
      skin(b, b.random() < 0.5 ? '#a9693e' : '#93582f', 0.05).move(x, 0.18, z, () => b.turn(x * 9, () => b.ball(r, r * 0.72, r * 0.8, { detail: 0, flat: true, rough: 0.12 })));
    }
    for (let k = 0; k < 17; k++) {
      const a = k * 2.4;
      const [x, z] = [-0.41 + Math.sin(a) * 0.045 * Math.sqrt(k), Math.cos(a) * 0.055 * Math.sqrt(k)];
      skin(b, k % 2 ? '#7fae3c' : '#a6cf52', 0.06).blade([x, 0.14, z], [Math.sin(a) * 0.45, 1, Math.cos(a) * 0.45], 0.17 + b.random() * 0.07, 0.06, [Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4]);
    }
    // Le sep et son soc.
    const [dx, dy] = [-0.66, -0.52];
    stick(b, [[0.24, 0.62, 0], [-0.06, 0.38, 0]], [0.075, 0.06], '#a8683a');
    b.within([-dy, dx, 0, 0.02, dx, dy, 0, 0.45, 0, 0, -1, 0].map((v, k) => (k % 4 === 3 ? v : v / Math.hypot(dx, dy))) as unknown as Parameters<Builder['within']>[0], () => {
      blade(b, [[-0.02, 0.085, 0.08], [0.1, 0.16, 0.075], [0.26, 0.125, 0.05], [0.47, 0, 0]], '#d88a2c', '#ffc65e');
      skin(b, BRONZE).move(0, -0.05, 0, () => b.lathe([[0.07, 0], [0.095, 0.01], [0.095, 0.07], [0.07, 0.08]], 9));
    });
    // Le mancheron et sa poignée.
    stick(b, [[0.18, 0.56, 0], [0.32, 0.76, 0], [0.4, 1.0, 0], [0.53, 1.16, 0]], [0.062, 0.055, 0.05, 0.05], '#b87842');
    stick(b, [[0.51, 1.15, -0.17], [0.51, 1.15, 0.17]], 0.043, '#e6b478');
    // L'age, qui part vers l'attelage, et l'étançon qui le tient.
    stick(b, [[0.33, 0.5, 0], [0.1, 0.63, 0], [-0.14, 0.83, 0], [-0.4, 0.99, 0], [-0.7, 1.03, 0]], [0.072, 0.072, 0.066, 0.06, 0.055], '#e0a860', { sides: 9 });
    stick(b, [[-0.02, 0.4, 0], [-0.11, 0.92, 0]], 0.036, '#a8683a');
    // Les liens, et l'anneau de corde du joug.
    b.move(0.21, 0.565, 0, () => b.roll(1.06, () => wrap(b, -0.07, 0.078, 4, 0.036, CORD, 9)));
    b.move(-0.6, 1.02, 0, () => b.roll(1.45, () => wrap(b, -0.03, 0.058, 2, 0.034, CORD, 8)));
    cord(b, Array.from({ length: 11 }, (_, k): Vec3 => { const a = (k / 10) * TAU; return [-0.6 + Math.sin(a) * 0.03, 0.88 + Math.cos(a) * 0.11, Math.sin(a) * 0.09]; }), 0.024, CORD, 5);
  });
  return b.build(0.4);
};

/** Un demi-bloc : son contour vu de face, étiré en profondeur ; les côtés de la fente restent droits. */
function half(b: Builder, line: Line, anchor: Point, crack: readonly number[], tones: readonly string[], fresh: string): void {
  const n = line.length;
  const rings = [[-0.38, 0.7], [-0.2, 1.0], [0.14, 1.03], [0.36, 0.74]].map(([z, f]) => line.map(([x, y], k): Vec3 => {
    const w = crack.includes(k) || crack.includes((k + n - 1) % n) ? 0 : 0.05;
    const g = y < 0.01 ? [f * 0.5 + 0.5, 0] : [f, f];
    return [anchor[0] + (x - anchor[0]) * g[0] + (b.random() - 0.5) * w, y < 0.01 ? 0 : anchor[1] + (y - anchor[1]) * (0.35 + f * 0.65) + (b.random() - 0.5) * w, z + (b.random() - 0.5) * w];
  }));
  const heart: Vec3 = [line.reduce((s, p) => s + p[0], 0) / n, 0.28, 0];
  const tone = (): string => tones[Math.floor(b.random() * tones.length)];
  for (let r = 1; r < rings.length; r++) {
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      const quad = [rings[r - 1][k], rings[r - 1][j], rings[r][j], rings[r][k]];
      const color = crack.includes(k) ? fresh : tone();
      skin(b, color, 0.03);
      away(b, quad.slice(0, 3), heart);
      away(b, [quad[0], quad[2], quad[3]], heart, crack.includes(k) ? undefined : hue(b, mix(color, '#ffffff', 0.06), 0.03));
    }
  }
  for (const [ring, z] of [[rings[0], -0.43], [rings[3], 0.42]] as const) {
    for (let k = 0; k < n; k++) { skin(b, tone(), 0.03); away(b, [ring[k], ring[(k + 1) % n], [heart[0], heart[1], z]], heart); }
  }
}

/** Coins de bronze : le roc s'ouvre sur sa veine de cuivre, la masse posée sur le dernier coin frappé. */
const wedge = (): MeshData => {
  const b = new Builder(2107);
  const stone = ['#a4a9ad', '#b7bbbd', '#949ba1', '#c6c9c8'];
  front(b, -0.36, () => {
    b.move(-0.07, 0, 0, () => b.roll(0.09, () => half(b, [[-0.58, 0], [-0.03, 0], [-0.05, 0.22], [0, 0.42], [-0.06, 0.64], [-0.3, 0.7], [-0.54, 0.56], [-0.66, 0.26]], [-0.03, 0.2], [1, 2, 3], stone, '#58ccb2')));
    b.move(0.11, 0, 0, () => b.roll(-0.1, () => half(b, [[-0.03, 0], [0.56, 0], [0.64, 0.24], [0.5, 0.5], [0.26, 0.62], [-0.02, 0.6], [0.04, 0.4], [-0.02, 0.2]], [-0.02, 0.2], [5, 6, 7], stone, '#6ee0c4')));
    skin(b, '#241a1a').move(0.02, 0.02, 0, () => b.box(0.14, 0.24, 0.6, { bevel: 0 }));
    // La veine court aussi sur le dessus.
    for (const [x, z, c] of [[-0.3, 0.12, 0.09], [0.4, -0.08, 0.08], [-0.2, -0.16, 0.06]]) skin(b, '#5cc4ae', 0.05).move(x, x > 0 ? 0.52 : 0.68, z, () => b.turn(z * 20, () => b.ball(c, c * 0.6, c * 0.8, { detail: 0, flat: true })));
    for (const [z, y] of [[0.22, 0.45], [-0.17, 0.38]]) {
      b.move(0.02, y, z, () => {
        skin(b, '#eba437', 0.02).box(0.05, 0.42, 0.21, { taper: 4.6, taperZ: 1.05, bevel: 0.012 });
        skin(b, GLEAM).move(0, 0.41, 0, () => b.box(0.27, 0.05, 0.26, { bevel: 0.018, taper: 0.9 }));
      });
    }
    // La masse : du bois dur cerclé de bronze.
    b.move(0.04, 1.03, -0.17, () => b.turn(0.5, () => b.roll(-0.95, () => b.size(1.16, 1.16, 1.16, () => {
      stick(b, [[0, 0.06, 0], [0.01, 0.36, 0], [0, 0.68, 0]], [0.054, 0.05, 0.058], '#f0cc98');
      b.roll(Math.PI / 2, () => {
        skin(b, '#b8703c').lathe([[0, -0.27], [0.14, -0.27], [0.165, -0.24], [0.17, 0], [0.165, 0.24], [0.14, 0.27], [0, 0.27]], 12);
        for (const s of [-1, 1]) {
          skin(b, BRONZE).move(0, s * 0.19, 0, () => b.lathe([[0.165, -0.045], [0.192, -0.035], [0.192, 0.035], [0.165, 0.045]], 12));
          skin(b, HEART).move(0, s * 0.271, 0, () => b.pitch(s > 0 ? 0 : Math.PI, () => b.lathe([[0.1, 0], [0, 0.004]], 10)));
        }
      });
    }))));
  });
  return b.build(0.4);
};

/** Bouclier rond : des ais, un tour de cuir cousu, l'umbo et le rebord de bronze. */
const shield = (): MeshData => {
  const b = new Builder(2108);
  const r = 0.6;
  front(b, 0.42, () => b.move(0, 0.6, 0, () => b.pitch(-0.2, () => b.roll(-0.12, () => {
    // Les ais, au milieu.
    const cuts = [-0.36, -0.22, -0.075, 0.075, 0.22, 0.36];
    for (let k = 1; k < cuts.length; k++) b.move(0, 0, 0.05, () => plate(b, slice(0.375, cuts[k - 1] + (k > 1 ? 0.004 : -0.012), cuts[k] - (k < 5 ? 0.004 : -0.012), k % 4 === 1 ? 4 : 3), 0.05, k % 2 ? '#e2b06c' : '#cc9150', { by: 0.012 }));
    facing(b, () => {
      // Le cuir, puis sa couture.
      skin(b, '#8c3a22').lathe([[r * 0.97, -0.03], [r * 0.93, 0.02], [r * 0.78, 0.062], [0.385, 0.09], [0.37, 0.07]], 28);
      skin(b, '#e8a878').lathe([[0.405, 0.084], [0.395, 0.1], [0.365, 0.1], [0.36, 0.07]], 28);
      // Le rebord.
      skin(b, BRONZE).lathe([[r * 0.96, -0.055], [r * 1.02, -0.035], [r * 1.035, 0], [r * 1.0, 0.045], [r * 0.93, 0.05], [r * 0.9, 0.022]], 28);
      skin(b, '#7a4a28').lathe([[0, -0.03], [r * 0.97, -0.05]], 20);
      // L'umbo.
      skin(b, BRONZE).lathe([[0.235, 0.07], [0.235, 0.095], [0.2, 0.108], [0.165, 0.105]], 18);
      skin(b, GLEAM).lathe([[0.17, 0.1], [0.155, 0.17], [0.1, 0.225], [0.045, 0.245]], 18);
      skin(b, BRONZE).lathe([[0.048, 0.24], [0.045, 0.27], [0.025, 0.3], [0, 0.31]], 10);
      const ring = (n: number, q: number, y: number, s: number, color: string, spin = 0): void => {
        for (let k = 0; k < n; k++) { const a = ((k + spin) / n) * TAU; skin(b, color).move(Math.sin(a) * q, y, Math.cos(a) * q, () => b.lathe([[s, 0], [s * 0.75, s * 0.6], [0, s * 0.85]], 7)); }
      };
      ring(12, 0.475, 0.07, 0.037, GLEAM);
      ring(8, 0.203, 0.105, 0.02, '#fff0c4', 0.5);
      // Les points de cuir, en travers du rebord.
      for (let k = 0; k < 12; k++) {
        const a = ((k + 0.5) / 12) * TAU;
        const p = (q: number, y: number): Vec3 => [Math.sin(a) * q, y, Math.cos(a) * q];
        cord(b, [p(0.5, 0.055), p(0.555, 0.07), p(0.615, 0.045), p(0.625, -0.01)], 0.015, CORD, 4);
      }
    });
    // Le coup d'épée qu'il a reçu.
    b.move(-0.33, 0.33, 0.062, () => b.roll(0.5, () => b.pitch(0.0, () => { paint(b, [[-0.012, -0.1], [0.012, -0.02], [0.012, 0.1], [-0.014, 0.02]], 0.022, '#f0c89c'); })));
  }))));
  return b.build(0.35);
};

/** Roue pleine : trois planches, deux traverses, le bandage de fer, et la cale qui la retient. */
const wheel = (): MeshData => {
  const b = new Builder(2109);
  const r = 0.56;
  front(b, -0.62, () => {
    b.move(0, 0.61, 0, () => b.pitch(-0.06, () => b.roll(0.42, () => {
      const cuts = [-r, -0.2, 0.2, r];
      const tones = ['#d99f5a', '#f0c07c', '#cf9250'];
      for (let k = 0; k < 3; k++) plate(b, slice(r, cuts[k] + (k ? 0.007 : 0.0001), cuts[k + 1] - (k < 2 ? 0.007 : 0.0001), 7), 0.13, tones[k], { by: 0.014, edge: '#ffe0ac' });
      // Le fil du bois.
      for (const [x, y0, y1] of [[-0.36, -0.28, -0.05], [-0.42, 0.02, 0.24], [-0.27, 0.3, 0.44], [-0.1, -0.48, -0.36], [0.1, 0.36, 0.5], [0.33, 0.02, 0.2], [0.42, -0.24, -0.02], [0.28, -0.44, -0.32]]) paint(b, [[x - 0.004, y0], [x + 0.01, (y0 + y1) / 2], [x + 0.002, y1], [x - 0.012, (y0 + y1) / 2]], 0.0665, '#94582c');
      // Le bandage et ses clous.
      facing(b, () => {
        skin(b, IRON).lathe([[r - 0.02, -0.085], [r + 0.045, -0.085], [r + 0.052, -0.07], [r + 0.052, 0.07], [r + 0.045, 0.085], [r - 0.02, 0.085], [r - 0.025, 0.06]], 30);
      });
      for (let k = 0; k < 10; k++) { const a = ((k + 0.5) / 10) * TAU; b.move(Math.sin(a) * (r + 0.05), Math.cos(a) * (r + 0.05), 0, () => b.roll(-a, () => skin(b, '#d6dfe5').lathe([[0.034, 0], [0.026, 0.018], [0, 0.026]], 6))); }
      // Les traverses, chevillées.
      for (const y of [-0.3, 0.3]) {
        const w = Math.sqrt((r - 0.03) ** 2 - (Math.abs(y) + 0.055) ** 2);
        b.move(0, y, 0.085, () => plate(b, [[-w, -0.055], [w, -0.055], [w * 0.97, 0.055], [-w * 0.97, 0.055]], 0.07, '#a5622f', { by: 0.016, edge: '#dca066' }));
        for (const x of [-0.32, 0, 0.32]) b.move(x, y, 0.118, () => facing(b, () => skin(b, HEART).lathe([[0.028, 0], [0.022, 0.018], [0, 0.022]], 7)));
      }
      // Le moyeu.
      facing(b, () => {
        skin(b, '#b8733a').lathe([[0.17, 0.05], [0.155, 0.17], [0.135, 0.23]], 14);
        skin(b, IRON).lathe([[0.135, 0.19], [0.158, 0.195], [0.155, 0.245], [0.13, 0.255], [0.095, 0.25]], 14);
        skin(b, '#4a2a18').lathe([[0.1, 0.25], [0.07, 0.2], [0, 0.19]], 12);
        skin(b, '#b8733a').move(0, -0.2, 0, () => b.lathe([[0, 0], [0.13, 0], [0.16, 0.14]], 12));
      });
    })));
    // La cale, et une autre derrière.
    b.move(0.47, 0, 0.02, () => plate(b, [[-0.17, 0], [0.24, 0], [0.24, 0.26], [0.18, 0.27]], 0.34, '#e6b478', { by: 0.024 }));
    b.move(-0.47, 0, 0.02, () => plate(b, [[-0.16, 0], [0.12, 0], [-0.1, 0.17], [-0.16, 0.17]], 0.28, '#c98a4a', { by: 0.02 }));
  });
  return b.build(0.4);
};

/** Un coup de calame : une tête en coin et sa queue, creusées dans l'argile. */
function nick(b: Builder, x: number, y: number, long: number, a: number, z: number, color: string): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const at = (p: number, q: number): Point => [x + p * c - q * s, y + p * s + q * c];
  const w = 0.021;
  paint(b, [at(0, -w), at(long * 0.36, -w * 0.22), at(long, 0), at(long * 0.36, w * 0.22), at(0, w)], z, color);
}

/** Écriture : la tablette que l'on vient de graver, son calame, et une autre déjà cuite. */
const tablet = (): MeshData => {
  const b = new Builder(2110);
  const slate = (w: number, h: number): Line => soft([[-w, 0.03], [-w * 0.9, -0.0], [w * 0.92, 0], [w, 0.04], [w * 1.03, h * 0.5], [w * 0.98, h * 0.96], [w * 0.86, h], [-w * 0.88, h * 1.01], [-w, h * 0.95], [-w * 1.03, h * 0.5]]);
  front(b, -0.2, () => {
    // Celle de derrière, cuite et plus rouge.
    b.move(0.27, 0.02, -0.17, () => b.turn(-0.1, () => b.roll(-0.2, () => b.pitch(-0.14, () => {
      plate(b, slate(0.33, 1.02), 0.13, '#a8502e', { by: 0.035, edge: '#e08a5c', side: '#7c3418' });
      for (let j = 0; j < 7; j++) for (let k = 0; k < 4; k++) nick(b, 0.03 + k * 0.065, 0.9 - j * 0.115, 0.055, k % 2 ? 0 : -1.4, 0.0665, '#5c2412');
    }))));
    b.move(-0.12, 0, 0.08, () => b.roll(0.07, () => b.pitch(-0.2, () => {
      const [w, h] = [0.4, 1.0];
      plate(b, slate(w, h), 0.17, '#e8b27c', { by: 0.045, edge: '#ffe2b8', side: '#c07a48' });
      const ink = '#8a4522';
      const z = 0.0865;
      // Des lignes réglées, et des coins de toutes les tailles.
      for (let j = 0; j < 5; j++) paint(b, [[-0.34, 0.12 + j * 0.155], [0.34, 0.12 + j * 0.155], [0.34, 0.128 + j * 0.155], [-0.34, 0.128 + j * 0.155]], z, '#c98a56');
      for (let j = 0; j < 5; j++) {
        let x = -0.315;
        const y = 0.2 + j * 0.155;
        // Tout en haut à gauche, l'épi que l'on compte et ses trois mesures.
        if (j === 4) x = -0.02;
        for (;;) {
          const kind = Math.floor(b.random() * 4);
          if (x + [0.09, 0.1, 0.06, 0.14][kind] > 0.335) break;
          if (kind === 0) { nick(b, x + 0.02, y + 0.05, 0.105, -Math.PI / 2, z, ink); nick(b, x + 0.065, y + 0.05, 0.105, -Math.PI / 2, z, ink); x += 0.115; }
          else if (kind === 1) { nick(b, x, y + 0.03, 0.1, 0, z, ink); nick(b, x, y - 0.025, 0.1, 0, z, ink); x += 0.13; }
          else if (kind === 2) { nick(b, x + 0.05, y + 0.05, 0.085, -2.4, z, ink); nick(b, x + 0.05, y - 0.05, 0.085, 2.4, z, ink); x += 0.085; }
          else { nick(b, x, y, 0.085, 0, z, ink); nick(b, x + 0.115, y + 0.05, 0.105, -Math.PI / 2, z, ink); x += 0.155; }
        }
      }
      const y = 0.82;
      paint(b, [[-0.27, y - 0.07], [-0.262, y - 0.07], [-0.258, y + 0.07], [-0.274, y + 0.07]], z, ink);
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) nick(b, -0.266 + s * 0.05, y + 0.055 - k * 0.04, 0.05, s > 0 ? Math.PI + 0.7 : -0.7, z, ink);
      for (let k = 0; k < 3; k++) paint(b, oval(0.02, 0.02, 7).map(([p, q]): Point => [-0.17 + (k % 2) * 0.055 + p, y + 0.04 - k * 0.04 + q]), z, ink);
    })));
    // Le calame, une tige de roseau taillée en coin.
    b.move(0.05, 0.05, 0.42, () => b.turn(0.22, () => b.roll(-1.18, () => b.pitch(-0.12, () => {
      stick(b, [[0, 0.1, 0], [0.006, 0.4, 0], [0, 0.74, 0]], [0.047, 0.043, 0.047], '#b08a50', { cap: '#5c3a20' });
      for (const y of [0.32, 0.58]) skin(b, '#e2c088').move(0, y, 0, () => b.lathe([[0.043, 0], [0.056, 0.014], [0.043, 0.03]], 8));
      blade(b, [[-0.07, 0.034, 0.003], [0.1, 0.047, 0.047]], '#f0d49a', '#fff0c8');
    }))));
  });
  return b.build(0.35);
};

// ------------------------------------------------------- le Moyen Âge

const STEEL = '#9aa8b4';
const BRASS = '#eeb040';

/** Une boucle dans le plan de l'image : l'ovale que décrit `at`, refermé sur lui-même. */
function loop(b: Builder, at: (a: number) => Vec3, r: number, color: string, n = 24, sides = 7): void {
  // Couchée pour la tresser, dressée ensuite : le tube ne se tord pas.
  facing(b, () => skin(b, color).tube(Array.from({ length: n + 2 }, (_, k): Vec3 => { const [x, y, z] = at((k / n) * TAU); return [x, z, -y]; }), r, sides));
}
/** Un tube dans le plan de l'image, pour ce qui monte et penche à la fois. */
const bent = (b: Builder, path: readonly Vec3[], r: number | readonly number[], color: string, sides = 7): void =>
  void facing(b, () => skin(b, color).tube(path.map(([x, y, z]): Vec3 => [x, z, -y]), r, sides));

/** Le contour d'une latte qui suit un chemin, sa demi-largeur à chaque pas. */
function lath(path: Line, w: readonly number[]): Line {
  const side = path.map((p, k): Point => {
    const [a, c] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    return [((c[1] - a[1]) / l) * w[k], (-(c[0] - a[0]) / l) * w[k]];
  });
  return [...path.map(([x, y], k): Point => [x + side[k][0], y + side[k][1]]), ...path.map(([x, y], k): Point => [x - side[k][0], y - side[k][1]]).reverse()];
}
const mirror = (line: Line): Line => line.map(([x, y]): Point => [-x, y]).reverse();

/** Une pièce de charpente d'équerre, de `a` à `c`. */
const beam = (b: Builder, a: Vec3, c: Vec3, w: number, h: number, color: string): void => strap(b, [a, c], [0, 0, 1], w, h, color, mix(color, '#fff0c8', 0.3));

/** Collier d'épaule : le coussin, son rouleau de cuir, les attelles de bois et leurs anneaux. */
const collar = (): MeshData => {
  const b = new Builder(2111);
  const at = (a: number, q = 1, z = 0): Vec3 => [Math.sin(a) * (0.345 - 0.075 * Math.cos(a)) * q, 0.6 + Math.cos(a) * 0.44 * q, z];
  front(b, 0.4, () => b.pitch(-0.14, () => {
    // Le coussin de toile, matelassé.
    loop(b, (a) => at(a, 0.93, -0.02), 0.115, '#f0d8a4', 23, 8);
    for (let k = 0; k < 18; k++) {
      const a = ((k + 0.5) / 18) * TAU;
      const [p, q, m] = [at(a, 0.68, 0.075), at(a, 0.93, 0.108), at(a, 0.78, 0.1)];
      cord(b, [p, m, q], 0.011, '#b98a4e', 4);
    }
    // Le rouleau de cuir autour.
    loop(b, (a) => at(a, 1.13, 0.045), 0.085, '#9c3f22', 23, 7);
    // Les attelles et leurs cornes, une boule de laiton au bout.
    const hame: Point[] = [2.95, 2.6, 2.2, 1.8, 1.4, 1.0, 0.66].map((a): Point => { const [x, y] = at(a, 1.13); return [x, y]; });
    const line = lath([...hame, [0.17, 1.15], [0.215, 1.26], [0.315, 1.345]], [0.035, 0.05, 0.06, 0.064, 0.062, 0.056, 0.05, 0.045, 0.038, 0.03]);
    for (const s of [-1, 1]) {
      b.move(0, 0, 0.14, () => plate(b, s > 0 ? line : mirror(line), 0.075, '#e6ae62', { by: 0.018, edge: '#ffe0a8', side: '#a8662e' }));
      skin(b, BRASS).move(s * 0.335, 1.36, 0.14, () => b.ball(0.052, 0.052, 0.052, { detail: 1 }));
      // Les ferrures, l'anneau, et le trait de cuir qui s'y accroche.
      for (const a of [1.0, 2.3]) { const [x, y] = at(a, 1.13); b.move(s * x, y, 0.182, () => facing(b, () => skin(b, STEEL).lathe([[0.032, 0], [0.026, 0.016], [0, 0.022]], 7))); }
      const [x, y] = at(1.68, 1.13);
      b.move(s * x, y, 0.18, () => {
        b.roll(s * -0.1, () => plate(b, [[-0.075, -0.042], [0.075, -0.042], [0.075, 0.042], [-0.075, 0.042]], 0.03, STEEL, { by: 0.01, edge: '#dbe4ea', side: '#66737e' }));
        loop(b, (a) => [s * 0.085 + Math.sin(a) * 0.075, -0.055 + Math.cos(a) * 0.085, 0.03], 0.021, '#b4c0ca', 14, 6);
        strap(b, [[s * 0.095, -0.12, 0.055], [s * 0.105, -0.16, 0.05], [s * 0.115, -0.3, 0.0], [s * 0.1, -0.5, -0.06]], [1, 0, 0], 0.085, 0.026, '#9c3f22', '#e09468');
      });
    }
    // La courroie du haut et sa boucle, le grelot du bas.
    strap(b, [[-0.17, 1.13, 0.19], [0, 1.115, 0.215], [0.17, 1.13, 0.19]], [0, 1, 0], 0.07, 0.024, '#9c3f22', '#e09468');
    b.move(0, 1.115, 0.232, () => plate(b, [[-0.045, -0.055], [0.045, -0.055], [0.045, 0.055], [-0.045, 0.055]], 0.022, BRASS, { by: 0.012, edge: GLEAM }));
    b.move(0, 0.045, 0.17, () => {
      skin(b, BRASS).lathe([[0, -0.085], [0.05, -0.075], [0.075, -0.03], [0.078, 0.01], [0.05, 0.055], [0.02, 0.068], [0.02, 0.09], [0, 0.092]], 12);
      skin(b, GLEAM).lathe([[0.076, -0.018], [0.086, -0.006], [0.079, 0.008]], 12);
    });
  }));
  return b.build(0.4);
};

/** Grue à roue : on marche dans la roue, la pierre monte. */
const crane = (): MeshData => {
  const b = new Builder(2112);
  const [oak, pale] = ['#c98a48', '#ecbc74'];
  front(b, 0.42, () => b.move(0.02, 0, 0, () => {
    // Les semelles et le mât.
    for (const z of [-0.23, 0.23]) beam(b, [-0.4, 0.045, z], [0.86, 0.045, z], 0.09, 0.09, '#a8662e');
    for (const x of [-0.31, 0.78]) beam(b, [x, 0.1, -0.29], [x, 0.1, 0.29], 0.09, 0.07, oak);
    for (const [x, y, c] of [[-0.86, 0, '#d3cbb8'], [-0.56, 0, '#e6e0d0'], [-0.78, 0.17, '#dcd5c4']] as const) b.move(x, y, 0.03, () => skin(b, c).box(0.285, 0.16, 0.3, { bevel: 0.02 }));
    beam(b, [-0.12, 0.06, 0], [-0.12, 1.42, 0], 0.13, 0.13, oak);
    for (const z of [-1, 1]) beam(b, [-0.12, 0.62, z * 0.04], [-0.12, 0.08, z * 0.25], 0.06, 0.06, '#a8662e');
    // La volée, ses jambes de force et ses poulies.
    beam(b, [0.0, 0.62, 0], [-0.6, 1.68, 0], 0.11, 0.1, pale);
    beam(b, [-0.1, 1.34, 0], [-0.42, 1.34, 0], 0.07, 0.07, oak);
    beam(b, [-0.12, 0.42, 0], [-0.33, 1.18, 0], 0.07, 0.06, '#a8662e');
    const sheave = (x: number, y: number, r: number): void => {
      b.move(x, y, 0, () => facing(b, () => { skin(b, STEEL).lathe([[0, -0.045], [r, -0.045], [r * 0.8, 0], [r, 0.045], [r * 0.35, 0.05], [0, 0.07]], 12); }));
    };
    sheave(-0.62, 1.71, 0.095);
    sheave(-0.12, 1.47, 0.08);
    // La roue : deux jantes, leurs rayons, et les marches entre elles.
    const [cx, cy, r, w] = [0.4, 0.52, 0.47, 0.18];
    b.move(cx, cy, 0, () => {
      for (const s of [-1, 1]) {
        facing(b, () => skin(b, s > 0 ? pale : oak).lathe([[r - 0.075, s * w - 0.025], [r, s * w - 0.025], [r, s * w + 0.025], [r - 0.075, s * w + 0.025], [r - 0.075, s * w - 0.025]], 20));
        for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI + 0.3; const [x, y] = [Math.cos(a) * (r - 0.05), Math.sin(a) * (r - 0.05)]; beam(b, [-x, -y, s * w], [x, y, s * w], 0.032, 0.055, s > 0 ? oak : '#a8662e'); }
      }
      for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; b.roll(a, () => b.move(r - 0.045, 0, 0, () => skin(b, k % 2 ? '#e0a860' : '#c98a48', 0.04).box(0.028, 0.105, w * 2 - 0.04, { bevel: 0, middle: true }))); }
      facing(b, () => {
        skin(b, '#a8662e').move(0, -0.32, 0, () => b.lathe([[0, 0], [0.05, 0], [0.05, 0.64], [0, 0.64]], 9));
        skin(b, STEEL).move(0, w + 0.02, 0, () => b.lathe([[0.08, 0], [0.08, 0.03], [0.05, 0.05]], 10));
        for (let k = 0; k < 4; k++) skin(b, k % 2 ? ROPE : CORD).move(0, -0.08 + k * 0.035, 0, () => b.lathe([[0.05, 0], [0.078, 0.017], [0.05, 0.035]], 9));
      });
    });
    for (const z of [-0.28, 0.28]) for (const s of [-1, 1]) beam(b, [cx + s * 0.21, 0.08, z], [cx + s * 0.015, cy + 0.02, z], 0.05, 0.06, z > 0 ? oak : '#a8662e');
    // La corde, et la pierre taillée au bout.
    bent(b, [[cx - 0.05, cy + 0.06, 0], [-0.07, 1.54, 0]], 0.02, CORD, 5);
    bent(b, [[-0.13, 1.55, 0], [-0.61, 1.805, 0]], 0.02, CORD, 5);
    cord(b, [[-0.715, 1.71, 0], [-0.715, 1.02, 0]], 0.023, CORD, 5);
    b.move(-0.715, 0.55, 0, () => b.turn(0.3, () => {
      skin(b, '#e6e0d0').box(0.36, 0.27, 0.32, { bevel: 0.03 });
      for (const s of [-1, 1]) {
        strap(b, [[0, 0.47, 0], [s * 0.12, 0.29, 0], [s * 0.192, 0.262, 0], [s * 0.192, 0.0, 0], [s * 0.1, -0.012, 0]], [0, 0, 1], 0.06, 0.02, CORD, '#fff6dc');
      }
      loop(b, (a) => [Math.sin(a) * 0.035, 0.48 + Math.cos(a) * 0.045, 0], 0.017, STEEL, 10, 5);
    }));
  }));
  return b.build(0.35);
};

/** Une flèche le long de y, la pointe en bas, les pennes en haut. */
function arrow(b: Builder, long: number, cock: string): void {
  stick(b, [[0, 0, 0], [0, long, 0]], 0.019, '#f4d9a4', { sides: 6, cap: RED });
  for (const [yaw, c] of [[0.35, cock], [0.35 + TAU / 3, '#fff6e6'], [0.35 - TAU / 3, '#f0e2c8']] as const) {
    b.turn(yaw, () => plate(b, [[0.012, long - 0.32], [0.082, long - 0.24], [0.092, long - 0.04], [0.06, long - 0.02], [0.012, long - 0.05]], 0.016, c, { by: 0.006 }));
  }
  b.move(0, long - 0.36, 0, () => wrap(b, 0, 0.019, 1, 0.03, cock, 6));
}

/** Arc long : l'if à deux bois, sa corde, le carquois et ses trois flèches. */
const longbow = (): MeshData => {
  const b = new Builder(2113);
  front(b, -0.1, () => b.move(0.02, 0.02, 0, () => {
    b.move(-0.02, 0.7, 0, () => b.roll(-0.24, () => {
      const stave = (out: number): Vec3[] => Array.from({ length: 17 }, (_, k): Vec3 => {
        const v = (k / 16) * 2 - 1;
        const tip = Math.max(0, Math.abs(v) - 0.86) * 0.35;
        return [0.2 - 0.46 * Math.cos(v * 1.25) + tip * -1 - out, v * 0.76, 0];
      });
      const slim = (s: number): number[] => stave(0).map((_, k) => s * (1 - 0.62 * Math.abs((k / 16) * 2 - 1) ** 1.6));
      bent(b, stave(0.022), slim(0.044), '#ffe6b4', 8);
      bent(b, stave(-0.014), slim(0.047), '#c8502a', 8);
      // La poignée et les bouts de corne.
      b.move(-0.262, 0, 0, () => wrap(b, -0.11, 0.058, 6, 0.037, '#5c9a4c', 10));
      const ends = stave(0).filter((_, k) => k === 0 || k === 16);
      for (const [x, y] of ends) stick(b, [[x + 0.012, y - Math.sign(y) * 0.05, 0], [x + 0.004, y, 0], [x - 0.03, y + Math.sign(y) * 0.07, 0]], [0.031, 0.028, 0.01], '#fff4dc', { sides: 7 });
      cord(b, [[ends[0][0] + 0.01, ends[0][1], 0.015], [ends[1][0] + 0.01, ends[1][1], 0.015]], 0.014, '#fff4dc', 5);
    }));
    // Le carquois, penché dans le creux de l'arc.
    b.move(0.47, 0.03, 0.12, () => b.roll(0.3, () => b.pitch(-0.1, () => {
      const [hide, trim] = ['#4f8f56', '#e8a848'];
      skin(b, hide).lathe([[0, 0], [0.1, 0.0], [0.125, 0.04], [0.15, 0.66]], 14);
      skin(b, '#2c4a30').lathe([[0.14, 0.69], [0.12, 0.6], [0, 0.6]], 14);
      for (const [y, r, h] of [[0.0, 0.112, 0.07], [0.62, 0.151, 0.075]]) skin(b, trim).move(0, y, 0, () => b.lathe([[r - 0.01, 0], [r + 0.012, 0.01], [r + 0.012, h - 0.01], [r - 0.012, h]], 14));
      // Un laçage sur le devant.
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) cord(b, [[s * 0.045, 0.16 + k * 0.105, 0.128 + k * 0.004], [0, 0.205 + k * 0.105, 0.145 + k * 0.004], [-s * 0.045, 0.25 + k * 0.105, 0.133 + k * 0.004]], 0.011, CORD, 4);
      strap(b, [[0.13, 0.62, 0.05], [0.24, 0.5, 0.06], [0.27, 0.32, 0.05], [0.22, 0.16, 0.04], [0.11, 0.1, 0.03]], [0, 0, 1], 0.06, 0.022, '#a8562e', '#e8a878');
      for (const [x, z, lean, back, long, c] of [[-0.05, 0.05, 0.13, 0.03, 0.96, RED], [0.055, 0.03, -0.12, 0, 1.0, '#e8a848'], [0.0, -0.05, 0.01, -0.1, 1.06, RED]] as const) b.move(x, 0.1, z, () => b.roll(lean, () => b.pitch(back, () => arrow(b, long, c))));
    })));
  }));
  return b.build(0.35);
};

/** Mâchicoulis : le haut d'une muraille, son parapet porté par des consoles, et deux flèches qui n'ont rien pu. */
const rampart = (): MeshData => {
  const b = new Builder(2114);
  const lime = ['#e6d8b4', '#d3c39c', '#f2e8cc', '#dccca6'];
  const pick = (): string => lime[Math.floor(b.random() * lime.length)];
  const stone = (w: number, h: number, d: number, color = pick(), bevel = 0.016): void => void skin(b, color, 0.03).box(w, h, d, { bevel });
  front(b, -0.5, () => b.move(0, 0, -0.08, () => {
    // Le mur : un noyau d'ombre, et ses assises devant et sur les côtés.
    skin(b, '#84745a').move(0, 0, -0.12, () => b.box(0.96, 0.78, 0.36, { bevel: 0 }));
    for (let j = 0; j < 3; j++) {
      const cuts = j % 2 ? [-0.5, -0.27, 0.08, 0.32, 0.5] : [-0.5, -0.12, 0.16, 0.5];
      for (let k = 1; k < cuts.length; k++) b.move((cuts[k - 1] + cuts[k]) / 2, 0.005 + j * 0.165, 0.02, () => stone(cuts[k] - cuts[k - 1] - 0.014, 0.153, 0.11));
    }
    for (let j = 0; j < 5; j++) {
      for (const s of [-1, 1]) for (const [z, d] of j > 2 ? [[-0.11, 0.37]] : j % 2 ? [[-0.17, 0.25]] : [[-0.1, 0.12], [-0.235, 0.12]]) b.move(s * 0.45, 0.005 + j * 0.165, z, () => stone(0.11, j < 4 ? 0.153 : 0.08, d, pick(), 0));
    }
    // Quatre consoles en trois ressauts, un trou noir entre elles.
    const spots = [-0.42, -0.14, 0.14, 0.42];
    for (const x of spots) for (let k = 0; k < 3; k++) {
      b.move(x, 0.34 + k * 0.135, 0.0, () => {
        const deep = 0.11 + k * 0.125;
        b.move(0, 0, 0.06 + deep / 2, () => stone(0.14, 0.13, deep, ['#d3c39c', '#e6d8b4', '#f6ecd0'][k], 0.03));
      });
    }
    skin(b, '#4a3a2c').face([[-0.36, 0.5, 0.082], [0.36, 0.5, 0.082], [0.36, 0.745, 0.082], [-0.36, 0.745, 0.082]]);
    // Le parapet.
    b.move(0, 0.745, 0.08, () => stone(1.08, 0.075, 0.76, '#f2e8cc', 0.02));
    for (const [x, w] of [[-0.36, 0.34], [0.0, 0.36], [0.36, 0.34]]) b.move(x, 0.82, 0.35, () => stone(w - 0.012, 0.13, 0.19));
    for (const s of [-1, 1]) b.move(s * 0.45, 0.82, 0.06, () => stone(0.15, 0.13, 0.36));
    // Les merlons, leur archère et leur chaperon.
    for (const x of [-0.375, 0, 0.375]) {
      b.move(x, 0.95, 0.35, () => {
        stone(0.25, 0.235, 0.18, x ? '#dccca6' : '#e6d8b4');
        b.move(0, 0.235, 0, () => { skin(b, '#fbf2da').box(0.3, 0.035, 0.235, { bevel: 0.01 }); b.move(0, 0.035, 0, () => skin(b, '#e6d8b4').box(0.29, 0.07, 0.225, { bevel: 0.0, taper: 0.8, taperZ: 0.25 })); });
        paint(b, [[-0.016, 0.05], [0.016, 0.05], [0.016, 0.19], [-0.016, 0.19]], 0.0915, '#3a2c22');
      });
    }
    for (const s of [-1, 1]) b.move(s * 0.45, 0.95, 0.0, () => { stone(0.15, 0.2, 0.2); b.move(0, 0.2, 0, () => skin(b, '#fbf2da').box(0.19, 0.045, 0.24, { bevel: 0.012 })); });
    // Les flèches, fichées ou rompues.
    for (const [x, y, z, yaw, lift, long] of [[-0.13, 0.885, 0.44, -0.12, 0.34, 0.44], [0.2, 0.2, 0.07, 0.35, 0.3, 0.44]]) {
      b.move(x, y, z, () => b.turn(yaw, () => b.pitch(Math.PI / 2 - lift, () => {
        stick(b, [[0, -0.03, 0], [0, long, 0]], 0.02, '#e8b870', { sides: 6 });
        for (const a of [0.5, 0.5 + TAU / 3, 0.5 - TAU / 3]) b.turn(a, () => plate(b, [[0.012, long - 0.2], [0.085, long - 0.13], [0.085, long + 0.02], [0.012, long - 0.02]], 0.016, RED, { by: 0.006 }));
      })));
    }
    // Un éclat au pied, un peu de mousse dans un joint.
    b.move(-0.36, 0, 0.32, () => b.turn(0.6, () => stone(0.15, 0.1, 0.12)));
    for (let k = 0; k < 6; k++) skin(b, k % 2 ? '#8fb048' : '#b4d05e', 0.06).blade([-0.47 + k * 0.02, 0.0, 0.32 + (k % 3) * 0.02], [(k - 2.5) * 0.18, 1, 0.4], 0.13 + (k % 3) * 0.03, 0.05, [0, 1, 0.5]);
  }));
  return b.build(0.55);
};

/** Boussole : le boîtier de laiton ouvert, l'aiguille rouge et bleue, sur un coin de carte. */
const compass = (): MeshData => {
  const b = new Builder(2115);
  front(b, -0.12, () => {
    // La carte, un bord encore roulé.
    b.move(0, 0.05, 0.06, () => b.turn(0.22, () => b.pitch(-1.36, () => b.size(1.12, 1.05, 1, () => {
      const torn: Line = [[-0.56, -0.42], [-0.2, -0.45], [0.18, -0.42], [0.52, -0.44], [0.54, -0.1], [0.52, 0.2], [0.55, 0.46], [0.1, 0.48], [-0.3, 0.46], [-0.55, 0.48], [-0.57, 0.1]];
      plate(b, torn, 0.03, '#f0d8a0', { by: 0.012, edge: '#fff0c8', side: '#b88a50' });
      paint(b, soft([[-0.5, -0.38], [-0.12, -0.4], [-0.2, -0.24], [-0.32, -0.14], [-0.3, 0.06], [-0.42, 0.2], [-0.51, 0.16]]), 0.017, '#5fb0c0');
      paint(b, soft([[0.24, -0.39], [0.49, -0.4], [0.5, -0.12], [0.4, -0.2], [0.3, -0.26]]), 0.017, '#5fb0c0');
      for (const [x, y] of [[-0.06, -0.3], [0.03, -0.33], [0.4, 0.0], [0.45, -0.06]]) paint(b, [[x - 0.035, y - 0.02], [x + 0.035, y - 0.02], [x, y + 0.045]], 0.017, '#a86a3a');
      for (let k = 0; k < 6; k++) { const x = -0.24 + k * 0.085; const y = -0.2 - Math.sin(k * 0.9) * 0.05 - k * 0.008; paint(b, [[x, y - 0.01], [x + 0.045, y - 0.012], [x + 0.045, y + 0.008], [x, y + 0.01]], 0.018, RED); }
      b.move(-0.56, -0.43, 0.045, () => {
        skin(b, '#e2c080').lathe([[0.055, 0], [0.06, 0.45], [0.055, 0.91]], 10);
        for (const [r0, r1, c] of [[0.055, 0.035, '#fff0c8'], [0.035, 0, '#a87840']] as const) skin(b, c).move(0, 0.0, 0, () => b.lathe([[r1, 0], [r0, 0]], 10));
      });
    }))));
    const r = 0.47;
    b.move(0.03, 0.43, 0.06, () => b.pitch(-0.6, () => b.roll(-0.14, () => {
      facing(b, () => {
        // Le boîtier, son cadran.
        skin(b, BRASS).lathe([[0, -0.09], [r * 0.84, -0.09], [r * 0.98, -0.05], [r * 1.02, 0.0]], 26);
        skin(b, GLEAM).lathe([[r * 1.02, 0], [r * 1.07, 0.012], [r * 1.07, 0.045], [r * 1.0, 0.075]], 26);
        skin(b, BRASS).lathe([[r * 1.0, 0.075], [r * 0.9, 0.078], [r * 0.87, 0.035]], 26);
        skin(b, '#fff4da').lathe([[r * 0.88, 0.035], [0, 0.036]], 26);
      });
      const z = 0.038;
      for (let k = 0; k < 32; k++) {
        const a = (k / 32) * TAU;
        const [w, long] = k % 4 ? [0.005, 0.03] : [0.011, 0.055];
        const at = (q: number, s: number): Point => [Math.sin(a) * q + Math.cos(a) * s, Math.cos(a) * q - Math.sin(a) * s];
        paint(b, [at(r * 0.85 - long, -w), at(r * 0.85 - long, w), at(r * 0.85, w), at(r * 0.85, -w)], z, '#6a4426');
      }
      // La rose : huit rayons, moitié clairs, moitié sombres.
      for (const [odd, q, dark, light] of [[1, 0.5, '#b8863c', '#ecc878'], [0, 0.66, '#2f6f86', '#8cc8d4']] as const) {
        for (let k = 0; k < 4; k++) {
          const a = ((k + odd / 2) / 4) * TAU;
          const p = (f: number, c: number): Point => [Math.sin(c) * f * r, Math.cos(c) * f * r];
          const zz = z + 0.002 + (odd ? 0 : 0.002);
          paint(b, [[0, 0], p(0.2, a + TAU / 8), p(q, a)], zz, dark);
          paint(b, [[0, 0], p(q, a), p(0.2, a - TAU / 8)], zz, light);
        }
      }
      // L'aiguille, bien au-dessus de son cadran.
      b.move(0, 0, 0.075, () => b.roll(-0.62, () => {
        for (const [s, c, l] of [[1, '#d8301e', '#f86a4c'], [-1, '#e6eef2', '#ffffff']] as const) {
          const [tip, w] = [r * 0.8, 0.085];
          skin(b, c).face(s > 0 ? [[0, 0, 0.03], [w, 0, 0], [0, tip, 0]] : [[0, 0, 0.03], [0, -tip, 0], [w, 0, 0]]);
          skin(b, l).face(s > 0 ? [[0, 0, 0.03], [0, tip, 0], [-w, 0, 0]] : [[0, 0, 0.03], [-w, 0, 0], [0, -tip, 0]]);
        }
        facing(b, () => skin(b, BRASS).lathe([[0.034, 0.012], [0.03, 0.04], [0, 0.052]], 10));
      }));
      // Le couvercle rabattu en arrière, son étoile gravée, et l'anneau.
      b.move(0, r * 1.03, -0.01, () => {
        skin(b, BRASS).roll(Math.PI / 2, () => b.move(0, -0.09, 0, () => b.lathe([[0, 0], [0.034, 0], [0.034, 0.18], [0, 0.18]], 8)));
        b.pitch(-0.72, () => b.move(0, r * 1.04, 0, () => {
          facing(b, () => {
            skin(b, BRASS).lathe([[0, -0.05], [r * 0.7, -0.045], [r * 0.98, -0.01], [r * 1.05, 0.02]], 24);
            skin(b, GLEAM).lathe([[r * 1.05, 0.02], [r * 1.02, 0.045], [r * 0.93, 0.045], [r * 0.9, 0.02]], 24);
            skin(b, '#c8842c').lathe([[r * 0.91, 0.02], [r * 0.5, 0.0], [0, -0.005]], 24);
          });
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * TAU;
            const p = (f: number, c: number): Point => [Math.sin(c) * f * r, Math.cos(c) * f * r];
            paint(b, [[0, 0], p(0.26, a + TAU / 16), p(k % 2 ? 0.48 : 0.72, a), p(0.26, a - TAU / 16)], 0.02, k % 2 ? '#f0b850' : GLEAM);
          }
          loop(b, (a) => [Math.sin(a) * 0.06, r * 1.05 + 0.055 + Math.cos(a) * 0.065, 0.01], 0.019, GLEAM, 12, 5);
        }));
      });
    })));
  });
  return b.build(0.35);
};

export const FIRST_FINDS: Record<string, () => MeshData> = {
  'find:flint': flint,
  'find:basket': basket,
  'find:embers': embers,
  'find:thrower': thrower,
  'find:smoking': smoking,
  'find:plough': plough,
  'find:wedge': wedge,
  'find:shield': shield,
  'find:wheel': wheel,
  'find:tablet': tablet,
  'find:collar': collar,
  'find:crane': crane,
  'find:longbow': longbow,
  'find:rampart': rampart,
  'find:compass': compass,
};
