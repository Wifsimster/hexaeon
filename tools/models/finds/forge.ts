import { along, facing, TAU, upright } from '../buildings.ts';
import { cross, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Les travaux de la forge, trois par époque (l'arme, la cuirasse, les murs), et les études de guerre, une par époque.
 *
 * Même méthode que les autres découvertes : une silhouette franche, trois à cinq couleurs, des arêtes claires sur un bouton
 * presque noir. L'arme file en travers de l'image, la cuirasse est ronde et de face, les murs sont carrés et lourds : même
 * grands comme un ongle, les trois d'une époque ne se confondent pas.
 */

type Point = readonly [number, number];
type Line = readonly Point[];
type Spot = (x: number, y: number) => Vec3;

/** Le studio tourne ses modèles : `front` les remet face à l'appareil, x vers la droite de l'image et z vers l'œil. */
const TURN = 0.62;
const front = (b: Builder, yaw: number, draw: () => void): Builder => b.turn(yaw - TURN, draw);

const CORD = '#f6e3b0';
const ROPE = '#cfb27c';
const HEART = '#f3d09a';
const SOOT = '#3a2418';
const BRONZE = '#e09a3a';
const GLEAM = '#ffdf96';
const IRON = '#5f727e';
const IRON_EDGE = '#a9bfca';
const STEEL = '#c3ced4';
const BRIGHT = '#f2f7f8';
const BRASS = '#e6a83e';
const BRASS_EDGE = '#ffe09a';
const COPPER = '#d9804a';
const CREAM = '#fff1d6';
const MINT = '#7fd0ba';
const ALLOY = '#dde9f9';
const SHADE = '#a9bbd0';
const JOINT = '#36445a';

// ------------------------------------------------------------ tailler

/** Une matière sans neige, dont la teinte ne varie presque pas. */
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
    dye(b, rows[k][2], 0, 0.045);
    for (let s = 0; s < sides; s++) {
      const quad = [at(k - 1, s), at(k - 1, s + 1), at(k, s + 1), at(k, s)];
      if (rows[k - 1][0] < 1e-4) quad.splice(0, 1);
      else if (rows[k][0] < 1e-4) quad.splice(2, 1);
      b.face(quad);
    }
  }
}

/** Une lame le long de y : à chaque hauteur sa demi-largeur et sa demi-épaisseur, le fil sur les bords. */
function blade(b: Builder, rows: ReadonlyArray<readonly [number, number, number]>, color: string | ((k: number) => readonly [string, string]), light = color as string, glow: Glow = 0): void {
  for (let k = 1; k < rows.length; k++) {
    const [[y0, w0, t0], [y1, w1, t1]] = [rows[k - 1], rows[k]];
    const [dark, pale] = typeof color === 'string' ? [color, light] : color(k - 1);
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        const all: Vec3[] = [[0, y0, z * t0], [x * w0, y0, 0], [x * w1, y1, 0], [0, y1, z * t1]];
        const pts = all.filter((p, i) => i === 0 || Math.hypot(...sub(p, all[i - 1])) > 1e-5);
        if (pts.length > 2) dye(b, x < 0 ? pale : dark, glow).face(x * z < 0 ? pts.reverse() : pts);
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
/** Ce qui est tourné autour de y se retrouve face à +z. */
const outward = (b: Builder, draw: () => void): Builder => b.pitch(Math.PI / 2, draw);

/** Une barre ronde de `a` à `c`, ses deux bouts chanfreinés. */
function rod(b: Builder, a: Vec3, c: Vec3, r: number, color: string, n = 10, edge = mix(color, '#ffffff', 0.4)): void {
  const l = Math.hypot(...sub(c, a));
  const e = Math.min(r * 0.35, l * 0.2);
  upright(b, a, c, () => spun(b, [[0, 0], [r - e, 0, edge], [r, e, edge], [r, l - e, color], [r - e, l, edge], [0, l, edge]], n));
}

/** Une barre carrée de `a` à `c`. */
function bar(b: Builder, a: Vec3, c: Vec3, w: number, color: string, h = w, side: Vec3 = [0, 0, 0], glow: Glow = 0): void {
  const d = sub(c, a);
  const across: Vec3 = side[0] || side[1] || side[2] ? side : Math.hypot(d[0], d[2]) > 1e-4 ? [d[2], 0, -d[0]] : [1, 0, 0];
  facing(b, along(a, c, 0.5), across, d, () => dye(b, color, glow).box(w, h, Math.hypot(...d), { bevel: 0, middle: true }));
}

/** Un fil le long d'un chemin. */
const wire = (b: Builder, path: readonly Vec3[], r: number | readonly number[], color: string, n = 5, glow: Glow = 0): void => void dye(b, color, glow).tube(path, r, n);
/** Un fil dans le plan de l'image, pour ce qui monte et penche à la fois : `tube` se vrille quand il devient vertical. */
const bent = (b: Builder, path: readonly Vec3[], r: number | readonly number[], color: string, n = 6, glow: Glow = 0): void =>
  void outward(b, () => wire(b, path.map(([x, y, z]): Vec3 => [x, z, -y]), r, color, n, glow));

/** `n` pas d'un arc, pour les fils et les anses. */
const bend = <T>(n: number, at: (f: number) => T): T[] => Array.from({ length: n + 1 }, (_, k) => at(k / n));

/** Un anneau dressé face à +z. Un pas de trop ferme la couture. */
const hoop = (b: Builder, rx: number, ry: number, r: number, color: string, n: number, sides: number, glow: Glow = 0): void =>
  bent(b, bend(n + 1, (f): Vec3 => { const a = ((f * (n + 1)) / n) * TAU; return [Math.cos(a) * rx, Math.sin(a) * ry, 0]; }), r, color, sides, glow);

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
/** Un rivet, sa tête vers +z. */
const rivet = (b: Builder, [x, y, z]: Vec3, r: number, color: string, n = 7): void => void b.move(x, y, z, () => outward(b, () => dye(b, color).lathe([[r, 0], [r * 0.72, r * 0.6], [0, r * 0.8]], n)));

/** Une sangle plate le long d'un chemin ; `side` donne le sens de sa largeur. */
function strap(b: Builder, path: readonly Vec3[], width: number, thick: number, color: string, side: Vec3 = [0, 0, 1], rim = mix(color, '#fff4dc', 0.35)): void {
  const s = unit(side);
  const [face, edge] = [hue(b, color), hue(b, rim)];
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
function decal(b: Builder, spot: Spot, line: Line, color: string, glow: Glow = 0, rings = 2): void {
  const [cx, cy] = [line.reduce((s, p) => s + p[0], 0) / line.length, line.reduce((s, p) => s + p[1], 0) / line.length];
  const at = (k: number, f: number): Vec3 => { const [x, y] = line[k % line.length]; return spot(cx + (x - cx) * f, cy + (y - cy) * f); };
  dye(b, color, glow);
  const c = hue(b, color, 0);
  for (let r = 1; r <= rings; r++) for (let k = 0; k < line.length; k++) {
    const quad = r === 1 ? [at(0, 0), at(k, 1 / rings), at(k + 1, 1 / rings)] : [at(k, (r - 1) / rings), at(k, r / rings), at(k + 1, r / rings), at(k + 1, (r - 1) / rings)];
    b.face(quad, 1, c);
  }
}

/** Une surface tendue entre des colonnes et des rangs ; `tint` donne la couleur d'une case, ou la laisse vide. */
function quilt(b: Builder, spot: Spot, us: readonly number[], vs: readonly number[], tint: (i: number, j: number) => string | null, o: { inside?: boolean; vary?: number } = {}): void {
  for (let j = 1; j < vs.length; j++) for (let i = 1; i < us.length; i++) {
    const color = tint(i - 1, j - 1);
    if (!color) continue;
    const quad = [spot(us[i - 1], vs[j - 1]), spot(us[i], vs[j - 1]), spot(us[i], vs[j]), spot(us[i - 1], vs[j])];
    dye(b, color, 0, o.vary ?? 0.015).face(o.inside ? quad.reverse() : quad);
  }
}

/** Un rond, comme contour. */
const round = (r: number, n = 14, x = 0, y = 0, squash = 1): Line => Array.from({ length: n }, (_, k): Point => [x + Math.cos((k / n) * TAU) * r, y + Math.sin((k / n) * TAU) * r * squash]);
const oblong = (w: number, h: number, x = 0, y = 0): Line => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
const spread = (from: number, to: number, n: number): number[] => bend(n, (f) => from + (to - from) * f);

/** Ce que vaut une table à cette hauteur : la première colonne est la hauteur. */
function level(table: ReadonlyArray<readonly number[]>, y: number): number[] {
  const k = Math.max(1, Math.min(table.length - 1, table.findIndex((row) => row[0] >= y) < 0 ? table.length - 1 : table.findIndex((row) => row[0] >= y)));
  const [p, q] = [table[k - 1], table[k]];
  const f = (y - p[0]) / (q[0] - p[0]);
  return p.map((v, i) => v + (q[i] - v) * f);
}
/** Le tour d'un buste : à chaque hauteur sa demi-largeur et sa demi-profondeur ; l'angle part de la poitrine, vers la droite. */
const bust = (table: ReadonlyArray<readonly [number, number, number]>) => (a: number, y: number, lift = 0): Vec3 => {
  const [, w, d] = level(table, y);
  return [Math.sin(a) * (w + lift), y, Math.cos(a) * (d + lift)];
};

/** Quelques tours de lien autour de y. */
function wrap(b: Builder, y: number, r: number, turns: number, thick = 0.034, color = CORD, n = 9): void {
  for (let k = 0; k < turns; k++) {
    dye(b, k % 2 ? mix(color, ROPE, 0.4) : color, 0, 0.03);
    b.move(0, y + k * thick, 0, () => b.lathe([[r - thick * 0.25, 0], [r + thick * 0.3, thick * 0.5], [r - thick * 0.25, thick]], n));
  }
}

/** Une flamme découpée, en trois épaisseurs de lumière. */
function flame(b: Builder, w: number, h: number, lean = 0): void {
  const shape = (s: number): Line => ([[-0.32, 0], [0.32, 0], [0.5, 0.26], [0.36, 0.5], [0.3, 0.72], [0.06, 1], [-0.1, 0.72], [-0.38, 0.52], [-0.5, 0.24]] as const).map(([x, y]): Point => [(x * w + lean * y * y) * s, y * h * s]);
  for (const [s, c, z] of [[1, '#c93c08', 0], [0.7, '#ff8a1f', 0.02], [0.4, '#ffd25a', 0.04]] as const) paint(b, shape(s), z, c, 2);
}

/** Des bouffées de vapeur ou de fumée : la place et le rayon de chacune. */
const puffs = (b: Builder, all: ReadonlyArray<readonly [number, number, number, number]>, color = '#e4ebee'): void => {
  for (const [x, y, z, r] of all) dye(b, color, 0, 0.02).move(x, y, z, () => b.ball(r * 1.08, r * 0.94, r, { detail: 1, under: 0.86 }));
};

/** Une braise : anguleuse, vive ou déjà couverte. */
const coal = (b: Builder, x: number, y: number, z: number, r: number, k: number): void => {
  const color = ['#e8680c', '#6b4038', '#ffae34'][k % 3];
  dye(b, color, k % 3 === 1 ? 0 : 2).move(x, y, z, () => b.turn(k * 1.7, () => b.ball(r, r * 0.72, r * 0.86, { detail: 0, flat: true })));
};

// ------------------------------------------------------- l'âge de pierre

/** Pointe durcie : l'épieu posé sur sa fourche, sa tête noircie au-dessus du feu, la braise encore dans le bois. */
const hardened = (): MeshData => {
  const b = new Builder(2601);
  front(b, 0, () => {
    // Le feu et ses pierres, sous la pointe.
    b.move(-0.3, 0, 0.06, () => {
      dye(b, '#c4460a', 2).lathe([[0.25, 0.02], [0.14, 0.09], [0, 0.11]], 10);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + 0.2;
        b.move(Math.sin(a) * 0.3, 0, Math.cos(a) * 0.25, () => hewn(b, [[0.09, 0, '#9aa3ac'], [0.108, 0.055, k % 2 ? '#a9b0b6' : '#c2c6c8'], [0.07, 0.115, k % 2 ? '#c2c6c8' : '#dadcda'], [0, 0.125, '#e2e2dc']], 6, { rough: 0.13, squash: 0.85, spin: k }));
      }
      for (const [k, [x, z]] of [[-0.12, 0.09], [0.08, 0.12], [0.15, -0.02], [-0.02, -0.06], [0.0, 0.17]].entries()) coal(b, x, 0.1, z, 0.07, k);
      for (const [x, z, w, h, l] of [[-0.11, -0.02, 0.2, 0.42, -0.05], [0.12, 0.02, 0.2, 0.36, 0.05], [0.0, 0.07, 0.24, 0.52, 0.02]]) b.move(x, 0.08, z, () => flame(b, w, h, l));
    });
    // La fourche qui porte l'épieu.
    rod(b, [0.28, 0, 0.0], [0.25, 0.32, 0.0], 0.048, '#9a6236', 7);
    for (const z of [-1, 1]) rod(b, [0.25, 0.29, 0], [0.235, 0.56, z * 0.14], 0.038, '#b47a48', 6, HEART);
    // L'épieu : un bois mince encore dans son écorce, et une tête large, taillée dans la masse.
    b.move(0.62, 0.02, 0, () => b.roll(0.72, () => {
      const [n, neck, tip] = [8, 0.74, 1.78];
      const shape: ReadonlyArray<readonly [number, number]> = [[neck, 0.075], [0.86, 0.17], [1.0, 0.196], [1.2, 0.165], [1.45, 0.095], [tip, 0]];
      const at = (s: number, y: number, up = 0): Vec3 => { const a = ((s + 0.5) / n) * TAU; const q = level(shape, y)[1] + up; return [Math.sin(a) * q, y, Math.cos(a) * q * 0.72]; };
      spun(b, [[0, 0], [0.074, 0, HEART], [0.084, 0.03, '#8a5430'], [0.07, 0.3, '#a8683a'], [0.082, 0.5, '#a8683a'], [0.074, neck, '#8a5430']], 9);
      rod(b, [0.05, 0.27, 0.03], [0.15, 0.34, 0.06], 0.034, '#a8683a', 6, HEART);
      wrap(b, 0.55, 0.076, 5, 0.045, CORD, 9);
      const jag = (s: number, y: number): number => y + (s % 2 ? 0.075 : -0.055);
      const band = (s: number, y0: (q: number) => number, y1: (q: number) => number, color: string, glow: Glow = 0): void =>
        void dye(b, color, glow, 0.03).face([at(s, y0(s)), at(s + 1, y0(s + 1)), at(s + 1, y1(s + 1)), at(s, y1(s))]);
      for (let s = 0; s < n; s++) {
        const lit = s % 2;
        band(s, () => neck, () => 0.86, lit ? '#e8b878' : '#f7d79c');
        band(s, () => 0.86, (q) => jag(q, 0.97), lit ? '#ffe2ac' : '#f0c684');
        band(s, (q) => jag(q, 0.97), (q) => jag(q, 1.05), lit ? '#ff9a26' : '#e8620c', 2);
        band(s, (q) => jag(q, 1.05), () => 1.2, lit ? '#7c6b70' : '#5a4c52');
        band(s, () => 1.2, () => 1.45, lit ? '#5d5056' : '#87777c');
        dye(b, lit ? '#8f8086' : '#64565c').face([at(s, 1.45), at(s + 1, 1.45), [0, tip, 0]]);
        // Une fente où couve la braise.
        const crack = (f: number, y: number): Vec3 => along(at(s, y, 0.005), at(s + 1, y, 0.005), f);
        if (!lit) dye(b, '#ff7a14', 2).face([crack(0.3, 1.21), crack(0.62, 1.22), crack(0.5, 1.43)]);
      }
    }));
    for (const [x, y, z, r] of [[-0.12, 1.2, 0.1, 0.026], [-0.72, 0.98, 0.1, 0.022], [-0.2, 1.34, 0.0, 0.018], [-0.66, 0.72, 0.1, 0.024]]) dye(b, '#ffb03a', 2).move(x, y, z, () => b.ball(r, r * 1.4, r, { detail: 0 }));
  });
  return b.build(0.35);
};

/** Cuir brut : deux moitiés de peau encore tachetées, lacées sur la poitrine, le bord laissé tel qu'on l'a coupé. */
const rawhide = (): MeshData => {
  const b = new Builder(2602);
  const at = bust([[0, 0.5, 0.31], [0.3, 0.47, 0.3], [0.62, 0.53, 0.33], [0.85, 0.53, 0.31], [1.02, 0.47, 0.22], [1.16, 0.4, 0.13]]);
  const [hide, dark, pale] = ['#d3a06a', '#9a5c32', '#74452a'];
  front(b, -0.32, () => b.pitch(-0.12, () => {
    // Le dos, que l'on devine par l'encolure.
    quilt(b, (a, y) => at(a, y, -0.02), spread(1.3, TAU - 1.3, 10), [0.08, 0.5, 0.8, 1.0], () => '#6b3a20', { inside: true });
    quilt(b, (a, y) => at(a, y, 0.0), spread(1.3, TAU - 1.3, 10), [0.08, 0.5, 0.8, 1.0], () => dark);
    quilt(b, (a, y) => at(a, y, -0.03), spread(-0.2, 0.2, 2), [0.1, 0.45, 0.86], () => SOOT);
    const ys = [0, 0.17, 0.36, 0.54, 0.72, 0.87, 1.02, 1.14];
    const near = [0.13, 0.12, 0.1, 0.1, 0.1, 0.13, 0.34, 0.5];
    const far = [1.32, 1.34, 1.34, 1.32, 1.14, 0.98, 0.92, 0.9];
    const cols = 5;
    for (const s of [-1, 1]) {
      const own = (i: number, j: number): Vec3 => {
        // Le bas est dentelé, comme la bête l'a laissé.
        const y = j === 0 ? [0.09, -0.02, 0.07, -0.04, 0.05, 0.1][i] : ys[j];
        return at(s * (near[j] + ((far[j] - near[j]) * i) / cols), y, 0.02);
      };
      for (let j = 1; j < ys.length; j++) for (let i = 1; i <= cols; i++) {
        const quad = [own(i - 1, j - 1), own(i, j - 1), own(i, j), own(i - 1, j)];
        dye(b, i === cols || j === 1 ? mix(hide, dark, 0.45) : hide, 0, 0.035).face(s > 0 ? quad : quad.reverse());
      }
      // Les taches sombres de la robe.
      const blot = (x: number, y: number, w: number, h: number): void =>
        decal(b, (p, q) => at(p, q, 0.032), soft([[x - w, y - h * 0.2], [x - w * 0.3, y - h * 0.55], [x + w * 0.1, y - h], [x + w * 0.9, y - h * 0.7], [x + w * 0.75, y + h * 0.1], [x + w, y + h * 0.7], [x + w * 0.1, y + h * 0.75], [x - w * 0.5, y + h]]), pale, 0, 3);
      if (s > 0) { blot(0.82, 0.34, 0.4, 0.2); blot(0.62, 0.84, 0.28, 0.12); } else { blot(-0.8, 0.64, 0.42, 0.18); blot(-0.62, 0.17, 0.3, 0.1); }
      // Le bord, roulé et cousu.
      const rim: Vec3[] = [...ys.map((_, j) => own(0, j)), ...[1, 2, 3, 4, 5].map((i) => own(i, ys.length - 1)), ...ys.map((_, j) => own(cols, ys.length - 1 - j)).slice(1), ...[4, 3, 2, 1, 0].map((i) => own(i, 0))];
      wire(b, rim, 0.026, '#ffdca4', 5);
      // La bretelle passe sur l'épaule ; un os la retient.
      const [f, g] = [at(s * 0.72, 1.1, 0.03), at(s * (Math.PI - 0.72), 0.98, 0.02)];
      strap(b, smooth([along(f, at(s * 0.72, 0.94, 0.04), 1), f, [f[0] * 1.02, 1.24, 0.01], g], 2), 0.2, 0.045, dark, [1, 0, 0], '#e8ac70');
      b.move(f[0], 1.03, f[2] + 0.075, () => b.roll(s * 0.25 + Math.PI / 2, () => spun(b, [[0, -0.14], [0.046, -0.12, CREAM], [0.026, -0.07, '#ffffff'], [0.026, 0.07, CREAM], [0.046, 0.12, '#ffffff'], [0, 0.14, CREAM]], 7)));
    }
    // Le laçage, gros comme le doigt.
    for (let k = 0; k < 4; k++) {
      const y = 0.14 + k * 0.175;
      for (const s of [-1, 1]) {
        const over = s > 0 ? 0.055 : 0.035;
        wire(b, [at(-0.27 * s, y, 0.0), at(-0.2 * s, y + 0.02, 0.04), at(0, y + 0.08, over), at(0.2 * s, y + 0.14, 0.04), at(0.27 * s, y + 0.16, 0.0)], 0.028, CORD, 5);
      }
    }
    for (const s of [-1, 1]) wire(b, [at(s * 0.2, 0.84, 0.03), at(s * 0.1, 0.9, 0.06), at(s * 0.06, 0.82, 0.075), at(s * 0.16, 0.7, 0.085)], 0.024, CORD, 5);
  }));
  return b.build(0.4);
};

/** Tenon et mortaise : la poutre entre dans le poteau, la cheville attend le dernier coup. */
const joinery = (): MeshData => {
  const b = new Builder(2603);
  const [post, beam, fresh] = ['#9c5f34', '#e0a862', '#ffe2aa'];
  /** Les coups d'herminette sur une face. */
  const chops = (all: ReadonlyArray<readonly [number, number, number]>, z: number, color: string): void => {
    for (const [x, y, l] of all) paint(b, [[x - l, y], [x, y - 0.014], [x + l, y], [x, y + 0.014]], z, color);
  };
  front(b, 0.52, () => b.move(0.05, 0, 0, () => {
    // Le poteau, sa tête abattue en biseau.
    b.move(0.36, 0, 0, () => {
      const [w, h, d] = [0.5, 1.16, 0.5];
      dye(b, post).box(w, h, d, { bevel: 0.03 });
      dye(b, '#cf955a').move(0, h, 0, () => b.box(w - 0.04, 0.13, d - 0.04, { bevel: 0, taper: 0.62 }));
      dye(b, HEART).move(0, h + 0.13, 0, () => b.box(0.25, 0.012, 0.25, { bevel: 0 }));
      chops([[-0.1, 0.16, 0.09], [0.1, 0.27, 0.07], [-0.1, 1.0, 0.08], [0.08, 1.07, 0.09], [0.13, 0.9, 0.06]], d / 2 + 0.002, '#6b3a1c');
      // La mortaise, sur le côté : son bord frais, et le noir au fond.
      b.move(-w / 2, 0.64, 0, () => b.turn(-Math.PI / 2, () => {
        paint(b, oblong(0.33, 0.5), 0.003, '#eebb7c');
        paint(b, oblong(0.27, 0.44), 0.005, '#24140c');
        chops([[0.02, -0.48, 0.12], [-0.04, 0.34, 0.1], [0.06, 0.42, 0.08]], 0.003, '#6b3a1c');
      }));
      // La cheville, à demi enfoncée dans son trou.
      b.move(-0.03, 0.64, d / 2, () => outward(b, () => {
        spun(b, [[0.125, 0.002], [0.08, 0.003, '#24140c']], 12);
        spun(b, [[0.082, 0], [0.09, 0.32, '#fff0cc'], [0.068, 0.35, '#ffffff'], [0, 0.35, '#f0cf98']], 9);
      }));
    });
    // La poutre, son tenon déjà engagé.
    b.move(0, 0.64, 0, () => {
      dye(b, fresh).move(0.02, 0, 0, () => b.box(0.5, 0.36, 0.19, { bevel: 0.012, middle: true }));
      paint(b, round(0.058, 9, -0.1), 0.097, SOOT);
      b.move(-0.55, 0, 0, () => {
        dye(b, beam).box(0.68, 0.54, 0.46, { bevel: 0.03, middle: true });
        chops([[-0.14, 0.13, 0.11], [0.14, -0.03, 0.1], [-0.14, -0.15, 0.09], [0.18, 0.17, 0.08]], 0.232, '#a9693a');
        // Les cernes du bois, au bout coupé.
        b.move(-0.34, 0, 0, () => b.turn(-Math.PI / 2, () => {
          paint(b, oblong(0.39, 0.47), 0.002, '#ffdfa4');
          for (const [r, c] of [[0.175, '#c98a48'], [0.14, '#ffdfa4'], [0.095, '#c98a48'], [0.055, '#ffdfa4']] as const) paint(b, round(r, 11, 0.01, -0.01, 1.15), 0.003 + (0.18 - r) * 0.03, c);
        }));
      });
    });
    // Les copeaux tombés.
    for (const [x, z, a, s] of [[-0.42, 0.2, 0.4, 1.3], [-0.12, 0.34, 1.9, 1.1], [-0.68, 0.32, 2.6, 1.2]]) {
      b.move(x, 0.012, z, () => b.turn(a, () => strap(b, bend(6, (f): Vec3 => [Math.sin(f * 4.8) * 0.06 * s, 0.055 * s - Math.cos(f * 4.8) * 0.055 * s, 0]), 0.11 * s, 0.016, '#f7cf90')));
    }
  }));
  return b.build(0.45);
};

// ----------------------------------------------------------- le bronze

/** Bronze martelé : la lame sur l'enclume de pierre, encore bosselée, et la masse qui vient de tomber. */
const hammered = (): MeshData => {
  const b = new Builder(2604);
  front(b, -0.1, () => {
    // Le billot, cerclé d'une corde.
    b.move(0.02, 0, 0, () => {
      hewn(b, [[0.44, 0, '#8a5430'], [0.4, 0.1, '#8a5430'], [0.38, 0.4, '#a46a3c'], [0.33, 0.43, HEART], [0, 0.43, '#e6b478']], 11, { rough: 0.04, squash: 0.85 });
      for (const y of [0.17, 0.22]) b.size(1, 1, 0.85, () => b.move(0, y, 0, () => dye(b, y > 0.2 ? CORD : ROPE).lathe([[0.385, 0], [0.42, 0.025], [0.38, 0.05]], 14)));
      // L'enclume : un bloc de pierre dure, poli par les coups.
      b.move(0, 0.42, 0, () => b.turn(0.2, () => hewn(b, [[0.34, 0, '#66788a'], [0.37, 0.07, '#7688a0'], [0.33, 0.2, '#8497ab'], [0.27, 0.235, '#c6d3de'], [0, 0.24, '#aebdcb']], 8, { rough: 0.05, squash: 0.72 })));
    });
    // La lame, couchée en travers, assez relevée pour qu'on la voie.
    b.move(0.0, 0.73, 0.12, () => b.pitch(-0.75, () => b.roll(1.12, () => b.move(0, -0.58, 0, () => {
      const rows: ReadonlyArray<readonly [number, number, number]> = [[0, 0.07, 0.045], [0.07, 0.17, 0.055], [0.2, 0.115, 0.055], [0.5, 0.115, 0.055], [0.86, 0.155, 0.055], [1.1, 0.115, 0.045], [1.4, 0, 0]];
      blade(b, rows, '#e0922e', '#ffc85c');
      const thick: Spot = (x, y) => { const [, w, t] = level(rows, y); return [x, y, t * (1 - Math.abs(x) / Math.max(w, 1e-3)) + 0.008]; };
      // Les coups de marteau : des méplats qui accrochent le jour, d'un côté et de l'autre de l'arête.
      for (let k = 0; k < 8; k++) decal(b, thick, round(0.044 + (k % 3) * 0.004, 7, (k % 2 ? 1 : -1) * 0.058, 0.27 + k * 0.108, 1.25), k % 3 ? '#ffd07a' : '#ffdf9c', 0, 1);
      // La soie, avec ses deux trous de rivet.
      plate(b, [[-0.05, -0.24], [0.05, -0.24], [0.06, 0.02], [-0.06, 0.02]], 0.05, '#d08428', { by: 0.012, edge: GLEAM });
      for (const y of [-0.17, -0.07]) paint(b, round(0.019, 7, 0, y), 0.027, SOOT);
    }))));
    // La masse de pierre, son manche lié.
    b.move(0.24, 0.95, -0.12, () => b.turn(-0.3, () => b.roll(-0.62, () => {
      rod(b, [0, -0.12, 0], [0, 0.62, 0], 0.045, '#d9a066', 8, HEART);
      b.roll(Math.PI / 2, () => hewn(b, [[0, -0.25, '#8a9bae'], [0.12, -0.25, '#dbe5ee'], [0.15, -0.21, '#dbe5ee'], [0.155, 0.13, '#93a4b8'], [0.09, 0.24, '#aebdcb'], [0, 0.25, '#aebdcb']], 8, { rough: 0.05 }));
      for (const s of [-1, 1]) wire(b, [[-0.1 * s, -0.15, 0.13], [0, 0.0, 0.17], [0.1 * s, 0.15, 0.13]], 0.024, CORD, 5);
    })));
    for (const [x, y, z, r] of [[-0.1, 0.86, -0.6, 0.036], [-0.25, 0.94, -0.7, 0.03], [-0.02, 1.0, -0.6, 0.028], [-0.14, 1.08, -0.6, 0.024], [-0.4, 0.92, -0.75, 0.024]]) dye(b, '#ffb03a', 2).move(x, y, z, () => b.ball(r, r * 1.4, r, { detail: 0 }));
  });
  return b.build(0.4);
};

/** Une écaille accrochée par le haut, son bas arrondi ; `at` place un point sur la cuirasse, `w` est sa demi-largeur. */
function scale(b: Builder, at: Spot, x: number, y: number, w: number, h: number, color: string, edge: string): void {
  const up = (p: number, q: number, lift: number): Vec3 => { const v = at(x + p * w, y - q * h); return [v[0], v[1], v[2] + lift]; };
  const [a, c] = [hue(b, color, 0.05), hue(b, edge, 0.02)];
  dye(b, color);
  // Deux pans de part et d'autre d'une arête, puis le bord clair.
  b.face([up(-1, 0, 0), up(-0.95, 0.62, 0.022), up(-0.6, 0.84, 0.03), up(0, 0.9, 0.045), up(0, 0, 0.012)], 1, a);
  b.face([up(0, 0, 0.012), up(0, 0.9, 0.045), up(0.6, 0.84, 0.03), up(0.95, 0.62, 0.022), up(1, 0, 0)], 1, a.map((v) => v * 0.84) as unknown as Vec3);
  b.face([up(-0.95, 0.62, 0.022), up(-0.68, 0.98, 0.02), up(0, 1.08, 0.028), up(0, 0.9, 0.045), up(-0.6, 0.84, 0.03)], 1, c);
  b.face([up(0, 0.9, 0.045), up(0, 1.08, 0.028), up(0.68, 0.98, 0.02), up(0.95, 0.62, 0.022), up(0.6, 0.84, 0.03)], 1, c);
}

/** Écailles de bronze : la tunique enfilée sur sa croix de bois, les manches écartées. */
const scales = (): MeshData => {
  const b = new Builder(2605);
  const body = bust([[0.24, 0.42, 0.25], [0.5, 0.36, 0.24], [0.85, 0.4, 0.26], [1.08, 0.36, 0.2], [1.18, 0.2, 0.14]]);
  const [cloth, trim] = ['#a83a28', '#cf4f34'];
  front(b, -0.18, () => b.pitch(-0.1, () => {
    // La croix et son pied.
    for (const s of [-1, 1]) bar(b, [s * 0.3, 0.03, s * 0.1], [-s * 0.3, 0.03, -s * 0.1], 0.08, '#a8683a', 0.07);
    rod(b, [0, 0.03, 0], [0, 1.42, 0], 0.045, '#c98a4a', 8, HEART);
    rod(b, [-0.74, 1.02, 0], [0.74, 1.02, 0], 0.045, '#c98a4a', 8, HEART);
    // La doublure rouge, qui dépasse sous les écailles.
    quilt(b, (a, y) => body(a, y, 0), spread(-Math.PI, Math.PI, 14), [0.24, 0.5, 0.85, 1.08, 1.18], (_, j) => (j === 3 ? trim : cloth));
    quilt(b, (a, y) => body(a, y, -0.01), spread(1.4, TAU - 1.4, 8), [0.24, 0.42], () => '#5a1c14', { inside: true });
    for (let k = 0; k < 9; k++) {
      const [p, q] = [-1.35 + k * 0.3, -1.35 + (k + 1) * 0.3];
      dye(b, trim).face([body(p, 0.26, 0.015), body((p + q) / 2, 0.13, 0.02), body(q, 0.26, 0.015)]);
    }
    // Cinq rangs d'écailles, chacun décalé du suivant ; le plus bas d'abord.
    const tones = ['#e39a34', '#d28527', '#f0b04a'];
    for (let j = 0; j < 5; j++) {
      const [y, n] = [0.44 + j * 0.158, 6 - (j % 2)];
      const reach = [1.4, 1.17, 1.4, 1.17, 1.2][j];
      for (let k = 0; k < n; k++) {
        const a = -reach + ((k + 0.5) / n) * reach * 2;
        scale(b, (p, q) => body(p, q, 0.018), a, y, (reach / n) * 1.0, 0.235, tones[(k * 2 + j) % 3], '#fff0b8');
      }
    }
    // Les manches : un tube aplati, deux rangs d'écailles qui pendent.
    for (const s of [-1, 1]) {
      const arm = (p: number, q: number, lift = 0): Vec3 => [s * (0.26 + p * 0.38), 1.03 - p * 0.09 + Math.cos(q) * (0.165 - p * 0.02) + 0.02, Math.sin(q) * (0.17 + lift)];
      for (let k = 0; k < 10; k++) {
        const [p, q] = [(k / 10) * TAU, ((k + 1) / 10) * TAU];
        const quad = [arm(0, p), arm(0, q), arm(1, q), arm(1, p)];
        dye(b, cloth).face(s > 0 ? quad : quad.reverse());
      }
      const mouth = Array.from({ length: 10 }, (_, k) => arm(1, (k / 10) * TAU));
      dye(b, '#5a1c14').face(s > 0 ? mouth : mouth.reverse());
      const hang = (row: number): Spot => (p, q) => [s * p, q, 0.155 + (row ? 0.0 : 0.03) + (1.05 - q) * 0.12];
      for (const [row, y, n] of [[1, 1.02, 3], [0, 1.17, 4]] as const) for (let k = 0; k < n; k++) {
        const x = 0.31 + ((k + 0.5) / n) * 0.36 + (row ? -0.01 : 0);
        scale(b, (p, q) => hang(row)(s * p, q), s * x, y - (x - 0.3) * 0.22, 0.055, 0.19, tones[(k + row) % 3], '#ffe7a4');
      }
      wire(b, bend(13, (f) => arm(1.02, f * (13 / 12) * TAU)), 0.022, GLEAM, 5);
    }
    // L'encolure ourlée de cuir, et son lacet.
    wire(b, bend(17, (f) => body(f * (17 / 16) * TAU, 1.18)), 0.034, '#e8a060', 6);
    bead(b, [0, 1.12, 0.21], 0.036, GLEAM);
  }));
  return b.build(0.4);
};

/** Baliste : deux bras pris dans leurs torons, le trait armé, sur un pied à trois jambes. */
const ballista = (): MeshData => {
  const b = new Builder(2606);
  const [oak, pale, dark] = ['#94603c', '#c99462', '#6e432b'];
  front(b, 0, () => {
    // Le pied.
    b.turn(0.4, () => {
      for (let k = 0; k < 3; k++) b.turn((k / 3) * TAU, () => {
        bar(b, [0, 0.05, 0.4], [0, 0.46, 0.03], 0.075, k === 1 ? dark : oak, 0.075);
        dye(b, BRONZE).move(0, 0, 0.41, () => b.box(0.11, 0.07, 0.11, { bevel: 0.014, taper: 0.8 }));
      });
    });
    rod(b, [0, 0.3, 0], [0, 0.72, 0], 0.075, oak, 9, pale);
    b.move(0, 0.66, 0, () => spun(b, [[0.08, 0], [0.115, 0.015, GLEAM], [0.115, 0.06, BRONZE], [0.08, 0.075, GLEAM]], 11));
    // L'affût, pointé vers la gauche et vers nous.
    b.move(0.04, 0.8, 0, () => b.turn(-1.02, () => b.pitch(-0.24, () => {
      dye(b, pale).move(0, -0.055, 0.02, () => b.box(0.17, 0.11, 1.24, { bevel: 0.02 }));
      dye(b, dark).move(0, 0.05, 0.02, () => b.box(0.06, 0.012, 1.2, { bevel: 0 }));
      // Le cadre et ses deux torons, cerclés de bronze.
      const z = 0.36;
      for (const y of [-0.2, 0.2]) dye(b, oak).move(0, y - 0.035, z, () => b.box(0.74, 0.07, 0.17, { bevel: 0.016 }));
      for (const s of [-1, 1]) {
        for (const x of [0.13, 0.35]) dye(b, x < 0.2 ? oak : pale).move(s * x, -0.19, z, () => b.box(0.055, 0.38, 0.15, { bevel: 0.01 }));
        b.move(s * 0.24, 0, z, () => {
          spun(b, [[0.072, -0.17], [0.05, 0, CORD], [0.072, 0.17, CORD]], 9);
          for (const y of [-1, 1]) b.move(0, y * 0.235, 0, () => b.pitch(y > 0 ? 0 : Math.PI, () => spun(b, [[0.095, 0], [0.095, 0.035, BRONZE], [0.07, 0.05, GLEAM], [0.03, 0.05, GLEAM], [0, 0.03, SOOT]], 11)));
          // Le bras, tiré en arrière.
          strap(b, [[s * 0.0, 0, 0.03], [s * 0.26, 0.01, -0.06], [s * 0.42, 0.03, -0.2]], 0.1, 0.06, '#e9cf9c', [0, 1, 0], '#fff4d4');
        });
        // La corde, du bout du bras à la noix.
        wire(b, [[s * 0.655, 0.03, z - 0.2], [0.0, 0.08, -0.3]], 0.016, '#fff6dc', 5);
        b.move(s * 0.65, 0.03, z - 0.19, () => dye(b, GLEAM).ball(0.045, 0.045, 0.045, { detail: 0 }));
      }
      // La noix, sa gâchette, et le treuil au bout.
      dye(b, BRONZE).move(0, 0.05, -0.34, () => b.box(0.11, 0.08, 0.11, { bevel: 0.014 }));
      rod(b, [-0.2, 0, -0.52], [0.2, 0, -0.52], 0.045, oak, 8, HEART);
      for (const s of [-1, 1]) for (const a of [0.4, 0.4 + Math.PI / 2]) bar(b, [s * 0.22, Math.sin(a) * 0.14, -0.52 + Math.cos(a) * 0.14], [s * 0.22, -Math.sin(a) * 0.14, -0.52 - Math.cos(a) * 0.14], 0.03, pale);
      // Le trait.
      b.move(0, 0.095, 0, () => {
        rod(b, [0, 0, -0.28], [0, 0, 0.72], 0.028, '#fff0c8', 7);
        b.move(0, 0, 0.7, () => outward(b, () => blade(b, [[-0.04, 0.04, 0.04], [0.05, 0.125, 0.065], [0.32, 0, 0]], BRONZE, GLEAM)));
        for (const a of [0, 2.1, -2.1]) b.roll(a, () => b.turn(Math.PI / 2, () => plate(b, [[0.03, 0.02], [0.26, 0.02], [0.27, 0.13], [0.12, 0.13]], 0.018, '#d8402c', { by: 0.008 })));
      });
    })));
  });
  return b.build(0.4);
};

// -------------------------------------------------------- le Moyen Âge

/** Trempe : l'épée rouge plongée dans le tonneau, l'eau qui bout autour. */
const quench = (): MeshData => {
  const b = new Builder(2607);
  front(b, 0.12, () => {
    // Le tonneau : douze douves bombées, trois cercles.
    const belly = (y: number): number => 0.41 + 0.075 * Math.sin(Math.min(1, Math.max(0, y / 0.68)) * Math.PI);
    const n = 13;
    const at = (s: number, y: number, up = 0): Vec3 => { const a = (s / n) * TAU; return [Math.sin(a) * (belly(y) + up), y, Math.cos(a) * (belly(y) + up)]; };
    for (let s = 0; s < n; s++) {
      const c = ['#c98a48', '#b5753a', '#dca05e'][(s * 2) % 3];
      const ys = [0, 0.17, 0.34, 0.51, 0.7];
      for (let k = 1; k < ys.length; k++) dye(b, c, 0, 0.01).face([at(s + 0.03, ys[k - 1]), at(s + 0.97, ys[k - 1]), at(s + 0.97, ys[k]), at(s + 0.03, ys[k])]);
      dye(b, mix(c, '#ffe9c0', 0.55), 0, 0.01).face([at(s, 0.7), at(s + 1, 0.7), at(s + 1, 0.7, -0.055), at(s, 0.7, -0.055)]);
      dye(b, '#6b3f20', 0, 0.01).face([at(s, 0.7, -0.055), at(s + 1, 0.7, -0.055), at(s + 1, 0.55, -0.07), at(s, 0.55, -0.07)]);
    }
    for (const y of [0.08, 0.27, 0.53]) spun(b, [[belly(y) + 0.002, y - 0.005], [belly(y) + 0.022, y, IRON_EDGE], [belly(y + 0.07) + 0.022, y + 0.07, '#7f93a0'], [belly(y + 0.07) + 0.002, y + 0.075, IRON_EDGE]], 20);
    // L'eau, chauffée à blanc là où la lame entre.
    spun(b, [[0.39, 0.62], [0.23, 0.625, '#3fb2c6'], [0.15, 0.635, '#a4e6ec'], [0, 0.64, '#ffffff']], 16);
    for (const [x, z, r] of [[-0.18, 0.12, 0.05], [0.05, 0.22, 0.045], [0.2, 0.1, 0.055], [-0.05, 0.14, 0.035], [0.25, -0.08, 0.04]]) dye(b, '#eafcff').move(x, 0.63, z, () => b.ball(r, r * 0.7, r, { detail: 1 }));
    // L'épée, la pointe au fond.
    b.move(0, 0.68, 0.02, () => b.roll(-0.2, () => b.turn(0.25, () => {
      const heat: ReadonlyArray<readonly [string, string]> = [['#f07a14', '#ffc23c'], ['#dc5410', '#ff9a2a'], ['#b8360c', '#ea641a'], ['#8e2a14', '#c44a1c']];
      blade(b, [[-0.08, 0.098, 0.035], [0.16, 0.1, 0.035], [0.33, 0.102, 0.035], [0.5, 0.104, 0.035], [0.64, 0.105, 0.035]], (k) => heat[k], '', 2);
      dye(b, STEEL).move(0, 0.63, 0, () => b.box(0.21, 0.03, 0.075, { bevel: 0 }));
      // La garde, la fusée, le pommeau.
      plate(b, soft([[-0.27, 0.62], [-0.05, 0.665], [0.05, 0.665], [0.27, 0.62], [0.3, 0.68], [0.06, 0.745], [-0.06, 0.745], [-0.3, 0.68]]), 0.1, STEEL, { by: 0.018, edge: '#ffffff', side: IRON });
      for (let k = 0; k < 5; k++) spun(b, [[0.042, 0.74 + k * 0.05], [0.057, 0.765 + k * 0.05, k % 2 ? '#3c7a5c' : '#4f9a74'], [0.042, 0.79 + k * 0.05]], 9);
      b.move(0, 1.05, 0, () => { outward(b, () => spun(b, [[0, -0.045], [0.075, -0.045, IRON], [0.09, 0, BRASS], [0.075, 0.045, BRASS_EDGE], [0, 0.045, BRASS]], 12)); });
    })));
    // La vapeur, des deux côtés.
    puffs(b, [[-0.27, 0.74, 0.06, 0.12], [-0.4, 0.92, 0.0, 0.14], [-0.3, 1.14, -0.05, 0.15], [-0.46, 1.33, -0.06, 0.11], [0.31, 0.74, -0.12, 0.1], [0.45, 0.86, -0.14, 0.11]]);
  });
  return b.build(0.35);
};

/** Mailles rivetées : la chemise d'anneaux sur son cuir, une épaulière à trois lames d'un côté. */
const riveted = (): MeshData => {
  const b = new Builder(2608);
  const body = bust([[0, 0.46, 0.27], [0.4, 0.42, 0.27], [0.75, 0.47, 0.3], [1.0, 0.42, 0.22], [1.14, 0.2, 0.14]]);
  const [hide, dark] = ['#5b4038', '#33231b'];
  front(b, 0.16, () => b.pitch(-0.12, () => {
    quilt(b, (a, y) => body(a, y), spread(-Math.PI, Math.PI, 14), [0.03, 0.4, 0.75, 1.0, 1.14], () => hide);
    quilt(b, (a, y) => body(a, y, -0.01), spread(1.4, TAU - 1.4, 8), [0.03, 0.3], () => dark, { inside: true });
    /** Un anneau posé sur le cuir : il penche un peu, le jour accroche un rang sur deux. */
    const link = (spot: Spot, x: number, y: number, wide: number, tilt: number, color: string): void => {
      const n = 10;
      const at = (k: number, r: number): Vec3 => { const q = (k / n) * TAU; const v = spot(x + Math.cos(q) * r * wide, y + Math.sin(q) * r); return [v[0], v[1], v[2] + Math.sin(q) * tilt]; };
      dye(b, color);
      const c = hue(b, color, 0.05);
      for (let k = 0; k < n; k++) b.face([at(k, 0.077), at(k + 1, 0.077), at(k + 1, 0.043), at(k, 0.043)], 1, c);
    };
    const tone = (j: number): string => (j % 2 ? '#e2ebf0' : '#a4b6c3');
    for (let j = 0; j < 8; j++) {
      const n = j > 6 ? 5 : 8 - (j % 2);
      for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * 0.325;
        if (j > 4 && a < -0.75) continue;
        link((p, q) => body(p, q, 0.014), a, 0.08 + j * 0.124, 2.15, j % 2 ? 0.02 : -0.016, j ? tone(j) : BRASS);
      }
    }
    // La manche courte, de l'autre côté.
    const arm = (p: number, q: number, lift = 0): Vec3 => { const r = 0.17 - p * 0.015 + lift; return [0.3 + p * 0.36 + Math.cos(q) * r * 0.42, 0.93 - p * 0.24 + Math.cos(q) * r * 0.9, Math.sin(q) * r]; };
    for (let i = 0; i < 2; i++) for (let k = 0; k < 9; k++) dye(b, hide).face([arm(i / 2, (k / 9) * TAU), arm(i / 2, ((k + 1) / 9) * TAU), arm((i + 1) / 2, ((k + 1) / 9) * TAU), arm((i + 1) / 2, (k / 9) * TAU)]);
    dye(b, dark).face(Array.from({ length: 9 }, (_, k) => arm(1, (k / 9) * TAU)));
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) {
      // Le long du bras puis autour : l'anneau suit la manche.
      const [p0, q0] = [0.16 + i * 0.32, 0.55 + (k + (i % 2) / 2) * 0.62];
      link((x, y) => arm(p0 + x, q0 - y * 5.2, 0.016), 0, 0, 2.4, 0, i === 2 ? BRASS : tone(i));
    }
    // L'épaulière : trois lames enfilées sur le bras, chacune couvre le haut de la suivante.
    const [ax, ay] = [-0.72, -0.69];
    const shell = (q: number, t: number, w: number): Vec3 => [-0.27 + ax * t + ay * Math.cos(q) * w, 0.95 + ay * t - ax * Math.cos(q) * w, Math.sin(q) * w * 1.12];
    const lame = (table: ReadonlyArray<readonly [number, number]>, color: string): void => {
      const at = (q: number, t: number, lift = 0): Vec3 => shell(q, t, level(table, t)[1] + lift);
      const [qs, ts] = [spread(-1.3, 2.0, 9), table.map((row) => row[0])];
      const low = ts[ts.length - 1];
      quilt(b, at, qs, ts, () => color, { inside: true, vary: 0.006 });
      quilt(b, (q, t) => at(q, t, -0.012), qs, [low - 0.08, low], () => dark, { vary: 0 });
      wire(b, qs.map((q) => at(q, low, 0.004)), 0.02, BRASS, 5);
      for (const q of [-0.2, 0.55, 1.3]) bead(b, at(q, low - 0.065, 0.008), 0.028, BRASS_EDGE, 0);
    };
    lame([[0.24, 0.2], [0.34, 0.225], [0.43, 0.225]], '#9db0bd');
    lame([[0.1, 0.22], [0.2, 0.25], [0.29, 0.25]], '#b9c9d3');
    lame([[-0.2, 0.06], [-0.15, 0.17], [-0.04, 0.25], [0.08, 0.285], [0.16, 0.285]], '#dbe5eb');
    // L'encolure, et la ceinture à boucle.
    wire(b, bend(15, (f) => body(f * (15 / 14) * TAU, 1.14, 0.01)), 0.036, BRASS, 6);
    strap(b, bend(20, (f) => body((f - 0.5) * TAU, 0.36, 0.05)).reverse(), 0.095, 0.026, '#a5482a', [0, 1, 0]);
    b.move(0.0, 0.36, 0.34, () => { plate(b, oblong(0.19, 0.16), 0.035, BRASS, { by: 0.016, edge: GLEAM, back: false }); paint(b, oblong(0.1, 0.07), 0.02, '#5a2414'); });
  }));
  return b.build(0.4);
};

/** Herse : la grille de fer à demi levée dans son arche, ses pointes au-dessus du seuil. */
const portcullis = (): MeshData => {
  const b = new Builder(2609);
  const lime = ['#d9cfb8', '#c7bca4', '#e8dfc9'];
  front(b, -0.36, () => {
    const [half, spring, depth] = [0.4, 0.72, 0.36];
    // Les piédroits.
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
      const wide = j % 2 ? 0.25 : 0.31;
      b.move(s * (half + wide / 2), j * 0.18, 0, () => dye(b, lime[(j + (s > 0 ? 1 : 0)) % 3], 0, 0.03).box(wide - 0.01, 0.172, depth, { bevel: 0.018 }));
    }
    // L'arc : neuf claveaux, clairs et rouges en alternance, la clef plus haute.
    const n = 9;
    for (let k = 0; k < n; k++) {
      const [a0, a1] = [(k / n) * Math.PI, ((k + 1) / n) * Math.PI].map((a) => a + 0);
      const key = k === (n - 1) / 2;
      const [r0, r1] = [half, half + (key ? 0.36 : 0.27)];
      const p = (a: number, r: number): Point => [Math.cos(a) * r, spring + Math.sin(a) * r];
      const gap = 0.012;
      b.move(0, 0, key ? 0.03 : 0, () => plate(b, [p(a0 + gap, r0), p(a0 + gap, r1), p(a1 - gap, r1), p(a1 - gap, r0)], depth, key ? '#f6eed8' : k % 2 ? '#c4583a' : '#e8dfc9', { by: 0.02 }));
    }
    // Le seuil et ses trous.
    dye(b, '#b3a88f').move(0, 0, 0, () => b.box(half * 2 - 0.01, 0.05, depth, { bevel: 0.01 }));
    // La grille, dans sa rainure.
    const xs = spread(-0.3, 0.3, 4);
    b.move(0, 0, 0.05, () => {
      const [iron, edge] = ['#8ea2b0', '#dfe9ef'];
      for (const x of xs) {
        const top = spring + Math.sqrt(half ** 2 - x ** 2) + 0.02;
        plate(b, [[x - 0.034, 0.3], [x, 0.14], [x + 0.034, 0.3], [x + 0.034, top], [x - 0.034, top]], 0.06, iron, { by: 0.014, edge, back: false });
      }
      for (const y of [0.38, 0.58, 0.78, 0.98]) {
        const w = y > spring ? Math.sqrt(half ** 2 - (y - spring) ** 2) : half;
        plate(b, oblong(w * 2, 0.056, 0, y), 0.05, '#748997', { by: 0.012, edge, back: false });
        for (const x of xs) if (Math.abs(x) < w) rivet(b, [x, y, 0.03], 0.03, y > 0.9 ? '#ffffff' : BRIGHT, 6);
      }
    });
    // Une torche dit que l'on garde la porte.
    b.move(-0.56, 0.56, depth / 2 + 0.08, () => {
      rod(b, [0, -0.06, -0.06], [0, 0.12, 0.03], 0.028, '#a8683a', 7);
      b.move(0, 0.1, 0.03, () => { spun(b, [[0.03, 0], [0.055, 0.045, IRON_EDGE], [0.045, 0.05, IRON]], 8); b.move(0, 0.03, 0, () => flame(b, 0.13, 0.22, 0.02)); });
    });
  });
  return b.build(0.5);
};

// ----------------------------------------------------------- l'industrie

/** Creuset : la poche de fonte bascule sur ses tourillons, l'acier file dans un moule en forme de sabre. */
const crucible = (): MeshData => {
  const b = new Builder(2610);
  front(b, -0.06, () => {
    // Le moule : un châssis de fonte plein de sable, relevé vers nous.
    b.move(-0.02, 0.05, 0.3, () => b.pitch(0.34, () => b.roll(0.05, () => {
      dye(b, IRON).box(1.3, 0.15, 0.56, { bevel: 0.022 });
      for (const s of [-1, 1]) for (const z of [-0.17, 0.17]) b.move(s * 0.67, 0.075, z, () => b.roll(-s * Math.PI / 2, () => spun(b, [[0.045, -0.03], [0.045, 0.03, IRON_EDGE], [0, 0.035, IRON_EDGE]], 7)));
      b.move(0, 0.152, 0, () => b.pitch(-Math.PI / 2, () => {
        paint(b, oblong(1.22, 0.48), 0, '#c99b68');
        const saber: Line = [[-0.52, -0.05], [-0.36, -0.05], [-0.35, -0.13], [-0.29, -0.13], [-0.28, -0.075], [0.1, -0.09], [0.36, -0.03], [0.56, 0.14], [0.28, 0.075], [0.0, 0.04], [-0.28, 0.045], [-0.29, 0.11], [-0.35, 0.11], [-0.36, 0.035], [-0.52, 0.035]];
        paint(b, inset(saber, -0.032), 0.003, '#6b3c22');
        paint(b, saber, 0.006, '#ff7a10', 2);
        paint(b, inset(saber, 0.022), 0.009, '#ffd04a', 2);
      }));
    })));
    // La poche, basculée ; son axe va d'avant en arrière.
    const [x, y, z, lean] = [0.26, 1.02, 0.02, 0.98];
    b.move(x, y, z, () => b.roll(lean, () => b.move(0, -0.32, 0, () => {
      spun(b, [[0, 0], [0.22, 0, '#4a5a66'], [0.29, 0.06, IRON], [0.335, 0.24, IRON], [0.35, 0.25, BRASS_EDGE], [0.36, 0.33, BRASS], [0.355, 0.35, BRASS_EDGE], [0.37, 0.54, IRON], [0.4, 0.56, IRON_EDGE], [0.4, 0.61, IRON], [0.375, 0.625, IRON_EDGE], [0.325, 0.62, IRON_EDGE]], 18);
      spun(b, [[0.325, 0.62], [0.31, 0.545, '#e8560c'], [0.2, 0.54, '#ffb52e'], [0, 0.54, '#ffe27a']], 18, 2);
      for (const a of [0.5, 1.5, 2.6, -0.5, -1.5, -2.6]) b.turn(a, () => rivet(b, [0, 0.445, 0.362], 0.026, IRON_EDGE, 6));
      // Le bec, par où cela coule.
      b.move(-0.38, 0.59, 0, () => b.roll(0.5, () => dye(b, IRON_EDGE).box(0.16, 0.05, 0.2, { bevel: 0.01 })));
    })));
    // Le tourillon, son volant rouge, l'étrier et la chaîne.
    b.move(x, y, z + 0.37, () => {
      outward(b, () => spun(b, [[0.08, 0], [0.08, 0.08, BRASS], [0.055, 0.1, BRASS_EDGE], [0, 0.1, BRASS]], 11));
      b.move(0, 0, 0.06, () => { hoop(b, 0.17, 0.17, 0.026, '#d8432c', 15, 6); for (let k = 0; k < 4; k++) b.roll(k * Math.PI / 2 + 0.4, () => bar(b, [0.05, 0, 0], [0.165, 0, 0], 0.03, '#f07a55')); });
      dye(b, STEEL).move(0, 0.0, 0.015, () => b.box(0.085, 0.56, 0.035, { bevel: 0.01 }));
    });
    dye(b, '#8296a1').move(x, y, z - 0.38, () => b.box(0.085, 0.56, 0.035, { bevel: 0 }));
    dye(b, STEEL).move(x, y + 0.53, z, () => b.box(0.12, 0.075, 0.86, { bevel: 0.016 }));
    b.move(x, y + 0.66, z, () => { hoop(b, 0.05, 0.07, 0.022, BRASS, 11, 5); b.move(0, 0.1, 0, () => b.turn(1.3, () => hoop(b, 0.04, 0.06, 0.02, STEEL, 9, 5))); });
    // Le filet d'acier, et ce qu'il éclabousse.
    const lip: Vec3 = [x - 0.52, y + 0.02 - 0.17, 0.1];
    bent(b, [[lip[0] + 0.14, lip[1] + 0.06, 0.06], lip, [lip[0] - 0.055, lip[1] - 0.17, 0.16], [lip[0] - 0.07, 0.24, 0.3]], [0.07, 0.066, 0.05, 0.055], '#ffb52e', 8, 2);
    b.move(lip[0] - 0.07, 0.22, 0.32, () => {
      dye(b, '#ffe27a', 2).ball(0.09, 0.05, 0.075, { detail: 1 });
      for (const [p, q, l] of [[-0.18, 0.06, 0.034], [-0.12, 0.24, 0.028], [0.16, 0.02, 0.032], [0.12, 0.2, 0.026]]) dye(b, '#ffb52e', 2).move(p, q, -0.5, () => b.ball(l, l * 1.4, l, { detail: 0 }));
    });
  });
  return b.build(0.35);
};

/** Un manomètre face à +z : son boîtier, son cadran, l'aiguille dans le rouge. */
function gauge(b: Builder, r: number, needle: number): void {
  outward(b, () => spun(b, [[r * 0.9, -0.05], [r, 0, BRASS], [r * 1.04, 0.03, BRASS], [r * 0.98, 0.05, BRASS_EDGE], [r * 0.82, 0.05, BRASS_EDGE], [r * 0.8, 0.034, BRASS], [0, 0.034, '#fffaf0']], 18));
  const at = (a: number, q: number): Point => [Math.sin(a) * q * r, Math.cos(a) * q * r];
  paint(b, [...bend(4, (f) => at(2.2 - f * 1.2, 0.76)), ...bend(4, (f) => at(1.0 + f * 1.2, 0.5))], 0.036, '#e2502f');
  for (let k = 0; k < 7; k++) { const a = -2.2 + k * 0.62; paint(b, [at(a - 0.06, 0.74), at(a - 0.06, 0.54), at(a + 0.06, 0.54), at(a + 0.06, 0.74)], 0.038, '#4a3a34'); }
  b.roll(-needle, () => paint(b, [[-r * 0.09, -r * 0.18], [r * 0.09, -r * 0.18], [0, r * 0.68]], 0.042, '#33231b'));
  b.move(0, 0, 0.034, () => outward(b, () => spun(b, [[r * 0.13, 0], [r * 0.09, 0.022, BRASS], [0, 0.026, BRASS_EDGE]], 8)));
}

/** Cuirasse rivetée : l'acier bombé, ses coutures de rivets, le manomètre sur le cœur et son tuyau de cuivre. */
const breastplate = (): MeshData => {
  const b = new Builder(2611);
  const plain = bust([[0, 0.5, 0.31], [0.13, 0.43, 0.27], [0.26, 0.37, 0.25], [0.5, 0.47, 0.33], [0.76, 0.54, 0.38], [0.95, 0.52, 0.33], [1.1, 0.44, 0.22], [1.16, 0.4, 0.16]]);
  /** L'arête du milieu : l'acier y est un peu pincé, les coups glissent. */
  const at = (a: number, y: number, lift = 0): Vec3 => plain(a, y, lift + 0.06 * Math.max(0, 1 - Math.abs(a) / 0.45) * Math.min(1, Math.max(0, y - 0.2) * 3));
  front(b, 0.2, () => b.pitch(-0.14, () => {
    quilt(b, (a, y) => plain(a, y, -0.02), spread(1.3, TAU - 1.3, 9), [0.02, 0.3, 0.7, 1.0], () => '#4a3a34', { inside: true });
    quilt(b, (a, y) => plain(a, y), spread(1.3, TAU - 1.3, 9), [0.02, 0.26, 0.7, 1.0], () => '#8296a1');
    // Le plastron, son encolure et ses emmanchures.
    const ys = [0.26, 0.38, 0.5, 0.63, 0.76, 0.88, 1.0, 1.1];
    const near = [0, 0, 0, 0, 0, 0, 0.36, 0.52];
    const far = [1.5, 1.5, 1.5, 1.46, 1.26, 1.04, 0.95, 0.93];
    const cols = 6;
    const own = (s: number, i: number, j: number, lift = 0): Vec3 => at(s * (near[j] + ((far[j] - near[j]) * i) / cols), ys[j], lift);
    for (const s of [-1, 1]) {
      for (let j = 1; j < ys.length; j++) for (let i = 1; i <= cols; i++) {
        const quad = [own(s, i - 1, j - 1), own(s, i, j - 1), own(s, i, j), own(s, i - 1, j)];
        dye(b, i === 1 ? '#dfe8ed' : '#b4c5d0', 0, 0.01).face(s > 0 ? quad : quad.reverse());
      }
      // Le jonc de laiton, puis les rivets qui le suivent.
      const rim = [...ys.slice(3).map((_, k) => own(s, cols, k + 3)), ...[5, 4, 3, 2, 1, 0].map((i) => own(s, i, 7)), own(s, 0, 6), own(s, 0, 5)];
      wire(b, rim, 0.032, BRASS, 6);
      for (const [i, j] of [[5, 3], [5, 4], [5, 5], [5, 6], [2, 6]]) { const p = own(s, i, j, 0.008); bead(b, p, 0.026, BRASS_EDGE, 0); }
      // Les épaules : une sangle de cuir et sa boucle.
      const f = at(s * 0.74, 1.08, 0.03);
      strap(b, smooth([at(s * 0.72, 0.93, 0.04), f, [f[0], 1.25, 0.02], plain(s * (Math.PI - 0.8), 0.98, 0.03)], 2), 0.16, 0.036, '#9c4a2a', [1, 0, 0], '#e8a070');
      b.move(f[0], 1.02, f[2] + 0.05, () => { plate(b, oblong(0.21, 0.12), 0.03, BRASS, { by: 0.014, edge: GLEAM, back: false }); paint(b, oblong(0.12, 0.05), 0.017, '#5a2414'); });
    }
    // La ceinture d'acier rivetée, et deux tassettes qui s'évasent.
    const as = spread(-1.6, 1.6, 12);
    quilt(b, (a, y) => at(a, y, 0.03), as, [0.24, 0.36], () => '#8fa3b0');
    for (const y of [0.24, 0.36]) wire(b, as.map((a) => at(a, y, 0.022)), 0.016, BRASS, 5);
    for (let k = 0; k < 9; k++) bead(b, at(-1.28 + k * 0.32, 0.3, 0.032), 0.028, BRIGHT, 0);
    for (const [y0, y1, up, c] of [[-0.02, 0.13, 0.0, '#a5b8c4'], [0.1, 0.25, 0.02, '#c3d1da']] as const) {
      quilt(b, (a, y) => plain(a, y, up + 0.01), as, [Math.max(0, y0), y1], () => c, { vary: 0.004 });
      quilt(b, (a, y) => plain(a, y, up + 0.022), as, [Math.max(0, y0), Math.max(0, y0) + 0.035], () => '#ffffff', { vary: 0 });
    }
    // Le manomètre, et le tuyau qui file sous le bras.
    const heart = at(0.12, 0.74, 0.06);
    b.move(heart[0], heart[1], heart[2], () => b.turn(0.1, () => gauge(b, 0.185, 0.75)));
    wire(b, smooth([[heart[0] + 0.12, 0.62, heart[2] - 0.02], at(0.5, 0.52, 0.06), at(0.85, 0.5, 0.05), at(1.25, 0.56, 0.05), at(1.6, 0.6, 0.04)], 2), 0.036, COPPER, 7);
    const valve = at(0.86, 0.5, 0.08);
    b.move(...valve, () => b.turn(0.8, () => { outward(b, () => spun(b, [[0.03, 0], [0.03, 0.05, BRASS], [0, 0.06, BRASS]], 7)); b.move(0, 0, 0.055, () => hoop(b, 0.066, 0.066, 0.018, '#d8432c', 10, 5)); }));
  }));
  return b.build(0.35);
};

/** Canon à répétition : six tubes en faisceau, la manivelle, les cartouches qui descendent, un trépied de fonte. */
const repeater = (): MeshData => {
  const b = new Builder(2612);
  const green = '#52b394';
  front(b, 0, () => {
    b.turn(0.3, () => {
      for (let k = 0; k < 3; k++) b.turn((k / 3) * TAU, () => {
        bar(b, [0, 0.04, 0.5], [0, 0.44, 0.04], 0.085, green, 0.07);
        dye(b, IRON_EDGE).move(0, 0, 0.5, () => b.box(0.15, 0.055, 0.17, { bevel: 0.014, taper: 0.7 }));
      });
    });
    spun(b, [[0.1, 0.36], [0.13, 0.4, BRASS_EDGE], [0.13, 0.48, BRASS], [0.09, 0.51, BRASS_EDGE], [0.085, 0.6, IRON]], 12);
    b.move(0.06, 0.82, 0, () => b.turn(-0.98, () => b.pitch(-0.2, () => {
      // La fourche.
      for (const s of [-1, 1]) dye(b, green).move(s * 0.21, -0.25, 0, () => b.box(0.055, 0.3, 0.17, { bevel: 0.012, taperZ: 0.7, taper: 1 }));
      dye(b, green).move(0, -0.29, 0, () => b.box(0.47, 0.07, 0.19, { bevel: 0.014 }));
      outward(b, () => {
        // La culasse.
        spun(b, [[0, -0.56], [0.05, -0.55, BRASS], [0.055, -0.5, BRASS_EDGE], [0.1, -0.46, BRASS], [0.165, -0.42, BRASS_EDGE], [0.175, -0.1, BRASS], [0.19, -0.1, BRASS_EDGE], [0.19, -0.04, BRASS], [0.175, -0.03, BRASS_EDGE], [0.175, 0.1, BRASS], [0.19, 0.1, BRASS_EDGE], [0.19, 0.16, BRASS], [0.06, 0.165, BRASS_EDGE]], 16);
        // Les six tubes, et les bagues qui les tiennent.
        for (let k = 0; k < 6; k++) b.turn((k / 6) * TAU + 0.3, () => b.move(0, 0, 0.108, () => {
          spun(b, [[0.049, 0.14], [0.049, 0.86, '#a3b6c1'], [0.058, 0.87, BRIGHT], [0.058, 0.93, STEEL], [0.034, 0.935, '#ffffff'], [0.03, 0.9, SOOT], [0, 0.9, SOOT]], 8);
        }));
        spun(b, [[0.045, 0.14], [0.045, 0.92, IRON], [0, 0.94, BRASS_EDGE]], 7);
        for (const y of [0.42, 0.74]) spun(b, [[0.05, y], [0.178, y, BRASS], [0.186, y + 0.01, BRASS_EDGE], [0.186, y + 0.05, BRASS], [0.178, y + 0.06, BRASS_EDGE], [0.05, y + 0.06, BRASS]], 15);
      });
      // La manivelle, de notre côté.
      rod(b, [0.16, 0, -0.3], [0.3, 0, -0.3], 0.04, STEEL, 8);
      b.move(0.3, 0, -0.3, () => {
        bar(b, [0, 0, 0], [0, -0.2, -0.16], 0.05, STEEL, 0.045);
        rod(b, [-0.01, -0.2, -0.16], [0.19, -0.2, -0.16], 0.048, '#d8432c', 9, '#ff9c84');
      });
      // Le chargeur courbe, ses cartouches à moitié sorties.
      b.move(0, 0.16, 0.03, () => {
        const curve = (f: number): Vec3 => [0, f * 0.42, -f * f * 0.12];
        for (const s of [-1, 1]) strap(b, bend(4, curve).map(([x, y, z]): Vec3 => [x + s * 0.09, y, z]), 0.17, 0.022, IRON_EDGE, [0, 0, 1]);
        for (let k = 0; k < 6; k++) { const [, y, z] = curve(0.1 + k * 0.17); b.move(0, y, z, () => outward(b, () => spun(b, [[0, -0.1], [0.036, -0.1, BRASS_EDGE], [0.036, 0.06, BRASS], [0.026, 0.09, COPPER], [0, 0.16, '#ffb88c']], 7))); }
      });
      // La hausse et le guidon.
      dye(b, IRON_EDGE).move(0, 0.17, -0.34, () => b.box(0.05, 0.12, 0.03, { bevel: 0 }));
    })));
  });
  return b.build(0.4);
};

// --------------------------------------------------------------- l'atome

/** Ogives de tungstène : trois têtes sombres au cœur allumé, debout dans leur boîte de tôle. */
const tungsten = (): MeshData => {
  const b = new Builder(2613);
  const paintwork = '#efb83f';
  front(b, -0.22, () => {
    const [w, h, d] = [1.16, 0.34, 0.5];
    // La boîte : ses quatre parois, la mousse, les fermoirs.
    dye(b, paintwork).box(w, 0.06, d, { bevel: 0.014 });
    for (const s of [-1, 1]) {
      dye(b, paintwork).move(0, 0, s * (d / 2 - 0.025), () => b.box(w, h, 0.05, { bevel: 0.014 }));
      dye(b, paintwork).move(s * (w / 2 - 0.025), 0, 0, () => b.box(0.05, h, d, { bevel: 0.014 }));
      b.move(s * 0.34, h * 0.72, d / 2 + 0.01, () => { plate(b, oblong(0.13, 0.17), 0.03, STEEL, { by: 0.012, edge: '#ffffff', back: false }); paint(b, oblong(0.06, 0.05, 0, -0.03), 0.017, JOINT); });
    }
    dye(b, '#4a4038').move(0, h - 0.09, 0, () => b.box(w - 0.09, 0.05, d - 0.09, { bevel: 0 }));
    // Une bande de chantier sur le devant, sans un mot.
    for (let k = 0; k < 5; k++) { const x = -0.22 + k * 0.1; paint(b, [[x - 0.045, 0.06], [x + 0.005, 0.06], [x + 0.055, 0.17], [x + 0.005, 0.17]], d / 2 + 0.003, '#3b3432'); }
    // Le couvercle, rabattu en arrière, doublé de crème.
    b.move(0, h, -d / 2, () => b.pitch(-0.5, () => {
      dye(b, paintwork).move(0, 0, -0.03, () => b.box(w, 0.5, 0.06, { bevel: 0.014 }));
      paint(b, oblong(w - 0.1, 0.4, 0, 0.25), 0.002, CREAM);
      for (const s of [-1, 1]) for (const y of [0.09, 0.41]) paint(b, round(0.022, 7, s * (w / 2 - 0.1), y), 0.004, '#c9a24a');
    }));
    // Les ogives.
    for (const [x, up, turn] of [[-0.36, 0.0, 0.12], [0, 0.1, 0.0], [0.36, 0.0, -0.05]]) b.move(x, 0.16 + up, 0.02, () => b.turn(turn, () => {
      const shape: ReadonlyArray<readonly [number, number]> = [[0.2, 0.15], [0.4, 0.148], [0.56, 0.128], [0.72, 0.09], [0.84, 0.045], [0.93, 0]];
      spun(b, [[0.14, 0], [0.15, 0.12, '#54646f'], [0.165, 0.125, COPPER], [0.165, 0.185, COPPER], [0.15, 0.2, '#ffc09a'], [0.15, 0.2, '#6d7f8c'], [0.148, 0.4, '#6d7f8c'], [0.128, 0.56, '#7d909d'], [0.09, 0.72, '#8fa3b0'], [0.045, 0.84, '#dfe8ed'], [0, 0.93, '#ffffff']], 15);
      // La fenêtre taillée dans le métal, et le cœur qui brille.
      const on = (lift: number): Spot => (p, q) => { const r = level(shape, q)[1]; const a = p / 0.15; return [Math.sin(a) * (r + lift), q, Math.cos(a) * (r + lift)]; };
      const lens = (s: number): Line => ([[0, -0.21], [0.05, -0.17], [0.075, -0.06], [0.07, 0.07], [0.04, 0.18], [0, 0.23], [-0.04, 0.18], [-0.07, 0.07], [-0.075, -0.06], [-0.05, -0.17]] as const).map(([p, q]): Point => [p * s, 0.46 + q * (s * 0.5 + 0.5)]);
      decal(b, on(0.006), lens(1.32), '#33404a', 0, 3);
      decal(b, on(0.012), lens(1), '#6fd01c', 2, 3);
      decal(b, on(0.018), lens(0.5), '#e4ff9a', 2, 3);
    }));
  });
  return b.build(0.35);
};

/** Blindage composite : cinq couches collées, coupées en biseau pour les montrer, et la balle écrasée dessus. */
const composite = (): MeshData => {
  const b = new Builder(2614);
  front(b, -0.3, () => b.move(-0.04, 0.02, 0, () => b.pitch(-0.2, () => {
    const [w, h, thick] = [1.12, 1.12, 0.1];
    // Du dos vers la face : chaque couche s'arrête plus tôt que celle qui la porte.
    const skins: ReadonlyArray<readonly [string, string]> = [['#7f95a3', '#d3e0e7'], ['#e2703a', '#ffb48a'], ['#f4f0e4', '#ffffff'], ['#f2bf45', '#ffe59a'], ['#6f8a4e', '#b9cc8a']];
    skins.forEach(([color, edge], k) => {
      const s = 2.02 - k * 0.2;
      const line: Line = [[0, 0], [w, 0], ...(s - w > 0.02 ? [[w, s - w] as Point] : []), [s - h, h], [0, h]];
      b.move(-w / 2, 0, (k - 2) * thick, () => plate(b, line, thick, color, { by: 0.014, edge, side: mix(color, '#33231b', 0.12) }));
    });
    const face = 2.5 * thick;
    // Les carreaux de céramique, sur la couche blanche.
    b.move(-w / 2, 0, 0.5 * thick + 0.002, () => {
      for (let k = 0; k < 6; k++) { const x = 0.32 + k * 0.14; const y = 1.5 - x; if (y < h && x < w) paint(b, [[x - 0.01, y - 0.09], [x + 0.01, y - 0.09], [x + 0.095, y], [x + 0.075, y + 0.01]], 0, '#a9bcc4'); }
    });
    // Les boulons aux coins de la face.
    for (const [x, y] of [[-0.45, 0.11], [-0.45, 0.99], [0.4, 0.11]]) rivet(b, [x, y, face], 0.05, STEEL, 8);
    // L'impact : la peinture éclatée, les fêlures, la balle aplatie dans son creux.
    b.move(-0.2, 0.5, face, () => {
      const jag = (r: number, grow: number): Line => [1, 0.72, 0.95, 0.66, 0.88, 0.7, 1.05, 0.74, 0.9, 0.68, 0.98, 0.76].map((f, k, all): Point => { const a = (k / all.length) * TAU + 0.2; return [Math.cos(a) * (r * f + grow), Math.sin(a) * (r * f + grow)]; });
      const crack = '#35431f';
      for (const [a, l] of [[0.35, 0.25], [1.75, 0.36], [2.9, 0.24], [3.95, 0.33], [5.3, 0.31]]) b.roll(a, () => paint(b, [[0.1, -0.022], [l * 0.62, -0.002], [l, 0.03], [l * 0.6, 0.026], [0.1, 0.022]], 0.002, crack));
      paint(b, jag(0.19, 0.018), 0.003, '#cfdc9c');
      paint(b, jag(0.19, 0), 0.005, crack);
      outward(b, () => spun(b, [[0.1, 0], [0.115, 0.035, COPPER], [0.095, 0.06, '#ffc09a'], [0.055, 0.05, '#a85a30'], [0.045, 0.075, STEEL], [0, 0.085, BRIGHT]], 11));
    });
  })));
  return b.build(0.35);
};

/** Béton armé : un bloc teinté dans la masse, cassé en haut, d'où sortent ses fers liés. */
const rebar = (): MeshData => {
  const b = new Builder(2615);
  const [tint, raw, rust] = ['#4fb8a8', '#d8d0c0', '#d8672e'];
  front(b, -0.46, () => {
    const [half, d] = [0.52, 0.54];
    // Le bloc : son contour, cassé en haut.
    const crest: Line = [[half, 0.5], [0.4, 0.62], [0.26, 0.56], [0.12, 0.68], [-0.04, 0.6], [-0.2, 0.7], [-0.33, 0.62], [-half, 0.72]];
    plate(b, [[-half, 0], [half, 0], ...crest], d, tint, { by: 0.026, edge: '#b4ecdf', side: '#3a9c8e' });
    // La cassure : le gris du dedans et ses cailloux.
    for (let k = 1; k < crest.length; k++) {
      const [p, q] = [crest[k - 1], crest[k]];
      const [near, far] = [d / 2 - 0.03, -d / 2];
      dye(b, k % 2 ? raw : '#bdb5a6', 0, 0.03).face([[p[0], p[1] + 0.004, far], [q[0], q[1] + 0.004, far], [q[0], q[1] + 0.004, near], [p[0], p[1] + 0.004, near]]);
    }
    for (const [x, y, z, r, c] of [[-0.42, 0.68, 0.12, 0.05, '#8a95a0'], [-0.12, 0.66, 0.02, 0.055, '#f2ead8'], [0.05, 0.65, 0.18, 0.045, '#a5683e'], [0.2, 0.63, -0.02, 0.05, '#8a95a0'], [0.33, 0.6, 0.13, 0.055, '#f2ead8'], [-0.26, 0.67, 0.2, 0.045, '#a5683e'], [0.44, 0.58, -0.04, 0.05, '#c9bfae']] as const) dye(b, c).move(x, y, z, () => b.ball(r, r * 0.7, r * 0.85, { detail: 0, flat: true }));
    // Les traces du coffrage : deux joints, quatre trous.
    for (const y of [0.17, 0.35]) paint(b, oblong(half * 2 - 0.05, 0.016, 0, y), d / 2 + 0.002, '#3a9c8e');
    for (const [x, y] of [[-0.3, 0.26], [0.3, 0.26]]) { paint(b, round(0.05, 10, x, y), d / 2 + 0.003, '#b4ecdf'); paint(b, round(0.034, 9, x, y), d / 2 + 0.005, '#1f5f58'); }
    paint(b, [[0.12, 0.66], [0.05, 0.5], [0.1, 0.42], [0.04, 0.3], [0.13, 0.43], [0.085, 0.5]], d / 2 + 0.004, '#1f5f58');
    b.move(half, 0, 0, () => b.turn(Math.PI / 2, () => { for (const y of [0.17, 0.35]) paint(b, oblong(d - 0.05, 0.016, 0, y), 0.002, '#2c857a'); }));
    // Les fers, crantés, dont deux ont plié.
    const ribs = (path: readonly Vec3[]): void => {
      const fine = smooth(path, 4);
      wire(b, fine, fine.map((_, k) => (k === fine.length - 1 ? 0.035 : k % 2 ? 0.047 : 0.034)), rust, 6);
      const [end, from] = [fine[fine.length - 1], fine[fine.length - 2]];
      upright(b, end, along(from, end, 2), () => spun(b, [[0.035, -0.002], [0, 0.006, '#ffc89a']], 6));
    };
    for (const z of [0.13, -0.14]) {
      const back = z < 0;
      ribs([[-0.38, 0.6, z], [-0.38, 0.9, z], [back ? -0.38 : -0.4, 1.12, z], [back ? -0.37 : -0.52, back ? 1.36 : 1.27, z + 0.02]]);
      ribs([[-0.02, 0.56, z], [-0.02, 0.9, z], [-0.01, 1.15, z], [0.0, back ? 1.42 : 1.33, z]]);
      ribs([[0.34, 0.5, z], [0.34, 0.85, z], [back ? 0.35 : 0.38, 1.05, z], [back ? 0.36 : 0.54, back ? 1.3 : 1.14, z + 0.02]]);
    }
    // Les cadres qui les tiennent, noués de fil clair.
    for (const y of [0.83, 1.0]) {
      const [x0, x1, z0, z1] = [-0.43, 0.4, -0.19, 0.185];
      for (const [p, q] of [[[x0, y, z1], [x1, y, z1]], [[x0, y, z0], [x1, y, z0]], [[x0, y, z0], [x0, y, z1]], [[x1, y, z0], [x1, y, z1]]] as const) wire(b, [p as Vec3, q as Vec3], 0.026, '#f0935a', 5);
      for (const x of [-0.38, -0.02, 0.34]) bead(b, [x, y, z1 - 0.01], 0.05, '#eef3f4', 0);
    }
  });
  return b.build(0.45);
};

// -------------------------------------------------------------- les étoiles

/** Lame transparente : on voit la nuit au travers, il n'y a que son fil et ses reflets. */
const monoblade = (): MeshData => {
  const b = new Builder(2616);
  front(b, 0, () => b.pitch(-0.16, () => b.move(-0.52, 0.2, 0, () => b.roll(-0.8, () => {
    // La poignée blanche, ses bagues de laiton.
    spun(b, [[0, -0.32], [0.05, -0.31, BRASS_EDGE], [0.07, -0.27, BRASS], [0.055, -0.24, BRASS_EDGE], [0.055, -0.22, JOINT], [0.062, -0.2, '#ffffff'], [0.06, -0.09, ALLOY], [0.052, -0.08, JOINT], [0.052, -0.06, JOINT], [0.06, -0.05, '#ffffff'], [0.064, 0.06, ALLOY], [0.054, 0.07, JOINT]], 11);
    plate(b, soft([[-0.17, 0.06], [0.2, 0.06], [0.24, 0.13], [0.15, 0.21], [-0.1, 0.21], [-0.2, 0.14]]), 0.14, ALLOY, { by: 0.024, edge: '#ffffff', side: SHADE });
    b.move(0.02, 0.135, 0.07, () => outward(b, () => { spun(b, [[0.045, 0], [0.04, 0.014, BRASS], [0.03, 0.014, BRASS_EDGE]], 11); spun(b, [[0.03, 0.01], [0, 0.026, '#9afff0']], 9, 2); }));
    // Le profil : un dos presque droit, un ventre qui remonte vers la pointe.
    const tall = 1.32;
    const back = (f: number): Point => [-0.14 - 0.1 * f * f, 0.2 + f * tall];
    const belly = (f: number): Point => [0.17 - 0.39 * Math.max(0, (f - 0.3) / 0.7) ** 2.3 - 0.02 * f, 0.2 + f * tall];
    const mid = (f: number, u: number): Point => { const [p, q] = [back(f), belly(f)]; return [p[0] + (q[0] - p[0]) * u, p[1]]; };
    const band = (u0: number, u1: number, f0: number, f1: number, n: number, z: number, color: string, glow: Glow = 0, lean = 0): void => {
      dye(b, color, glow, 0);
      const at = (f: number, u: number): Vec3 => { const g = Math.min(1, Math.max(0, f + lean * u)); const [x, y] = mid(g, u); return [x, y, z]; };
      for (let k = 0; k < n; k++) {
        const [p, q] = [f0 + ((f1 - f0) * k) / n, f0 + ((f1 - f0) * (k + 1)) / n];
        const quad = [at(p, u0), at(p, u1), at(q, u1), at(q, u0)].filter((v, i, all) => Math.hypot(...sub(v, all[(i + 3) % 4])) > 1e-5);
        if (quad.length > 2) b.face(quad).face([...quad].reverse());
      }
    };
    // Le verre : le dos en arête claire, une gouttière, des reflets en biais ; rien entre eux.
    band(0, 0.13, 0, 0.985, 8, 0.0, '#bdf3ee');
    band(0.2, 0.27, 0.02, 0.8, 6, 0.0, '#3f97a0');
    for (const [f0, f1, c] of [[0.07, 0.16, '#6fd3d2'], [0.2, 0.235, '#4fb4ba'], [0.38, 0.5, '#7fe0dc'], [0.54, 0.575, '#4fb4ba'], [0.7, 0.78, '#8ae8e2']] as const) band(0.3, 0.74, f0, f1, 1, 0.0, c, 0, 0.16);
    // Le fil : un trait de lumière, son halo devant et derrière.
    band(0.78, 0.9, 0, 0.99, 10, 0.004, '#28b8b0', 2);
    band(0.9, 1.06, 0, 1, 10, 0.006, '#d8fff8', 2);
    b.move(back(1)[0], back(1)[1], 0, () => { dye(b, '#ffffff', 2); for (const a of [0, 1, 2, 3]) b.roll((a * Math.PI) / 2 + 0.8, () => b.face([[-0.018, 0, 0.012], [0.018, 0, 0.012], [0, a % 2 ? 0.09 : 0.15, 0.012]])); });
  }))));
  return b.build(0.2);
};

/** Champ de force : le bracelet blanc, et l'écu de lumière qu'il tient devant lui. */
const forcefield = (): MeshData => {
  const b = new Builder(2617);
  front(b, 0.14, () => {
    // L'écu : des bandes de lumière emboîtées, assez écartées pour voir au travers.
    const line: Line = [[0, -0.62], [0.26, -0.42], [0.43, -0.12], [0.47, 0.2], [0.46, 0.44], [0.24, 0.47], [0, 0.55], [-0.24, 0.47], [-0.46, 0.44], [-0.47, 0.2], [-0.43, -0.12], [-0.26, -0.42]];
    b.move(0.1, 0.86, 0.12, () => b.pitch(-0.16, () => b.roll(-0.06, () => {
      const at = (k: number, f: number): Vec3 => { const [x, y] = line[k % line.length]; return [x * f, y * f, 0.2 - (x * x * 0.75 + y * y * 0.3) * f * f]; };
      const belt = (f0: number, f1: number, color: string, inner: string): void => {
        for (let k = 0; k < line.length; k++) {
          const quad = [at(k, f1), at(k, f0), at(k + 1, f0), at(k + 1, f1)];
          dye(b, color, 2, 0).face([...quad].reverse());
          dye(b, inner, 2, 0).face(quad);
        }
      };
      belt(0.9, 1.02, '#ffe9a0', '#d88a1c');
      belt(0.73, 0.83, '#ffb93c', '#9a5a10');
      belt(0.55, 0.64, '#f09a20', '#8a4c0c');
      belt(0.2, 0.42, '#ffc94e', '#9a5a10');
      // Les nervures, et le cœur où le rayon arrive.
      for (const k of [0, 2, 4, 6, 8, 10]) {
        const [p, q] = [at(k, 0.42), at(k, 0.92)];
        const [dx, dy] = unit(sub(q, p));
        const side = (v: Vec3, w: number): Vec3 => [v[0] - dy * w, v[1] + dx * w, v[2] + 0.006];
        dye(b, '#ffe9a0', 2, 0).face([side(p, -0.011), side(q, -0.011), side(q, 0.011), side(p, 0.011)]);
      }
      b.move(0, 0, 0.2, () => outward(b, () => spun(b, [[0.085, -0.005], [0, 0.03, '#ffffff']], 11, 2)));
    })));
    // Le bracelet, ouvert, couché au pied.
    b.move(-0.26, 0.29, 0.34, () => b.turn(-0.55, () => b.pitch(1.12, () => {
      spun(b, [[0.2, -0.17], [0.27, -0.17, SHADE], [0.285, -0.15, '#ffffff'], [0.29, -0.06, ALLOY], [0.28, -0.05, JOINT], [0.28, -0.02, JOINT], [0.3, -0.01, BRASS_EDGE], [0.3, 0.05, BRASS], [0.28, 0.06, JOINT], [0.29, 0.07, ALLOY], [0.285, 0.15, ALLOY], [0.27, 0.17, '#ffffff'], [0.215, 0.17, '#ffffff'], [0.2, 0.15, SHADE], [0.2, -0.17, JOINT]], 20);
      for (let k = 0; k < 6; k++) b.turn(k * 1.05 + 0.5, () => dye(b, '#ffb52e', 2).move(0, 0.11, 0.291, () => b.box(0.1, 0.03, 0.008, { bevel: 0, middle: true })));
    })));
    // L'émetteur sur son dos, et le faisceau.
    b.move(-0.17, 0.52, 0.24, () => b.roll(-0.5, () => {
      dye(b, ALLOY).box(0.24, 0.1, 0.24, { bevel: 0.026, taper: 0.8 });
      b.move(0, 0.1, 0, () => { spun(b, [[0.095, 0], [0.095, 0.03, BRASS], [0.07, 0.045, BRASS_EDGE]], 11); spun(b, [[0.07, 0.04], [0, 0.085, '#ffe27a']], 11, 2); });
    }));
  });
  return b.build(0.25);
};

/** Canon à rails : la tourelle blanche, deux rails, et l'éclair qui court entre eux. */
const railgun = (): MeshData => {
  const b = new Builder(2618);
  front(b, 0, () => {
    // Le socle et la couronne.
    spun(b, [[0, 0], [0.44, 0, SHADE], [0.46, 0.03, '#ffffff'], [0.43, 0.09, ALLOY], [0.31, 0.12, '#ffffff'], [0.3, 0.11, JOINT], [0.26, 0.11, JOINT], [0.27, 0.15, BRASS_EDGE], [0.27, 0.19, BRASS], [0.24, 0.2, BRASS_EDGE], [0.2, 0.32, ALLOY], [0, 0.34, ALLOY]], 22);
    for (let k = 0; k < 6; k++) b.turn(k * 1.047 + 0.2, () => dye(b, '#a65cff', 2).move(0, 0.055, 0.449, () => b.box(0.13, 0.026, 0.01, { bevel: 0, middle: true })));
    b.move(0.08, 0.6, 0, () => b.turn(-1.28, () => {
      // La fourche.
      for (const s of [-1, 1]) dye(b, s > 0 ? ALLOY : SHADE).move(s * 0.2, -0.34, -0.02, () => b.box(0.09, 0.44, 0.26, { bevel: 0.022, taper: 1, taperZ: 0.6 }));
      b.pitch(-0.52, () => {
        // La culasse et son contrepoids.
        dye(b, ALLOY).move(0, -0.18, -0.2, () => b.box(0.3, 0.36, 0.46, { bevel: 0.035 }));
        dye(b, JOINT).move(0, -0.13, -0.5, () => b.box(0.24, 0.26, 0.16, { bevel: 0.02 }));
        for (let k = 0; k < 3; k++) dye(b, BRASS).move(0, -0.155, -0.47 - k * 0.05, () => b.box(0.28, 0.31, 0.026, { bevel: 0.008 }));
        b.move(0.151, 0, -0.2, () => b.turn(Math.PI / 2, () => outward(b, () => { spun(b, [[0.1, 0], [0.1, 0.05, JOINT], [0.075, 0.075, '#ffffff'], [0.055, 0.075, ALLOY]], 13); spun(b, [[0.055, 0.075], [0, 0.085, '#d9a6ff']], 11, 2); })));
        // Les rails : la coque blanche, la semelle sombre, le filet allumé.
        for (const s of [-1, 1]) {
          const long = s > 0 ? 1.02 : 1.12;
          b.move(0, s * 0.165, 0.02 + long / 2, () => {
            dye(b, ALLOY).box(0.16, 0.1, long, { bevel: 0.026, middle: true });
            dye(b, JOINT).move(0, -s * 0.058, 0, () => b.box(0.11, 0.03, long - 0.03, { bevel: 0, middle: true }));
            for (const z of [-0.3, 0, 0.3]) dye(b, z ? JOINT : BRASS).move(0, 0, z, () => b.box(0.172, 0.112, 0.045, { bevel: 0, middle: true }));
          });
        }
        // L'éclair, dans le plan des rails.
        b.move(0.02, 0, 0, () => b.turn(Math.PI / 2, () => {
          const path: Line = [[-0.04, 0.0], [-0.2, 0.075], [-0.3, -0.07], [-0.47, 0.08], [-0.56, -0.065], [-0.74, 0.075], [-0.84, -0.06], [-1.0, 0.06], [-1.1, -0.02], [-1.32, 0.04]];
          const bolt = (w: number, z: number, color: string): void => {
            for (let k = 1; k < path.length; k++) {
              const [p, q] = [path[k - 1], path[k]];
              const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
              const e = k === path.length - 1 ? 0.1 : 1;
              const n: Point = [(-(q[1] - p[1]) / d) * w, ((q[0] - p[0]) / d) * w];
              const quad: Vec3[] = [[p[0] - n[0], p[1] - n[1], z], [q[0] - n[0] * e, q[1] - n[1] * e, z], [q[0] + n[0] * e, q[1] + n[1] * e, z], [p[0] + n[0], p[1] + n[1], z]];
              dye(b, color, 2, 0).face([...quad].reverse()).face(quad);
              bead(b, [q[0], q[1], z], w * e, color, 0, 2);
            }
          };
          bolt(0.036, 0, '#9a48ff');
          bolt(0.017, 0.04, '#f6e6ff');
        }));
      });
    }));
  });
  return b.build(0.3);
};

// ------------------------------------------------------ les études de guerre

/** Deux brins torsadés le long d'un chemin dressé dans le plan de l'image. */
function plait(b: Builder, path: readonly Vec3[], r: number, colors: readonly [string, string], step = 0.9): void {
  for (const k of [0, 1]) bent(b, path.map((p, i): Vec3 => {
    const [u, v] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const d = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1;
    const a = i * step + k * Math.PI;
    return [p[0] - ((v[1] - u[1]) / d) * Math.cos(a) * r * 0.75, p[1] + ((v[0] - u[0]) / d) * Math.cos(a) * r * 0.75, p[2] + Math.sin(a) * r * 0.75];
  }), r, colors[k], 5);
}

/** Dressage : le sifflet d'os au bout de son lacet tressé, et la pomme pour la bête qui a obéi. */
const whistle = (): MeshData => {
  const b = new Builder(2619);
  front(b, 0, () => b.pitch(-0.1, () => {
    // Le lacet, une boucle qui se referme sur un nœud.
    const loop = smooth([[0.32, 0.76, 0.02], [0.52, 0.93, -0.03], [0.51, 1.17, -0.05], [0.28, 1.35, -0.06], [-0.05, 1.37, -0.06], [-0.31, 1.21, -0.05], [-0.31, 0.99, -0.03], [-0.04, 0.85, 0.0], [0.27, 0.75, 0.03]], 4);
    plait(b, loop, 0.042, ['#b5482c', CORD]);
    b.move(0.33, 0.75, 0.05, () => { dye(b, '#8e3420').ball(0.09, 0.085, 0.08, { detail: 1 }); });
    bent(b, [[0.35, 0.75, 0.06], [0.57, 0.72, 0.08], [0.61, 0.58, 0.1]], 0.022, CORD, 5);
    bead(b, [0.61, 0.54, 0.1], 0.056, '#4fa8b8');
    b.move(0.61, 0.51, 0.1, () => plate(b, [[0, 0], [-0.055, -0.08], [-0.035, -0.21], [0.018, -0.25], [0.055, -0.12]], 0.02, '#fff2d6', { by: 0.008 }));
    // Le sifflet : un os creux, sa tête au nœud, le bec en bas à gauche.
    b.move(0.29, 0.66, 0.16, () => b.roll(2.12, () => {
      const [bone, pale, red] = ['#f4e2bc', '#fff6e2', '#c8391f'];
      for (const s of [-1, 1]) dye(b, bone).move(s * 0.09, -0.03, 0, () => b.ball(0.13, 0.12, 0.125, { detail: 1 }));
      spun(b, [[0.112, 0.0], [0.108, 0.1, bone], [0.1, 0.16, bone], [0.112, 0.19, red], [0.112, 0.26, red], [0.102, 0.27, pale], [0.104, 0.6, bone], [0.114, 0.63, red], [0.114, 0.69, red], [0.106, 0.7, pale], [0.122, 0.92, bone], [0.108, 0.945, pale], [0.06, 0.945, pale], [0, 0.9, SOOT]], 12);
      // La fenêtre et les deux trous, tournés vers nous.
      b.turn(0.3, () => {
        const on = (lift: number): Spot => (x, y) => { const a = x / 0.11; return [Math.sin(a) * (0.112 + lift), y, Math.cos(a) * (0.112 + lift)]; };
        decal(b, on(0.016), [[-0.06, 0.75], [0, 0.745], [0.06, 0.75], [0.05, 0.84], [0, 0.845], [-0.05, 0.84]], SOOT, 0, 2);
        for (const y of [0.37, 0.51]) decal(b, on(-0.002), round(0.043, 9, 0, y), SOOT, 0, 1);
      });
    }));
    // La pomme, luisante, avec sa feuille.
    b.move(0.3, 0.2, 0.26, () => {
      const red = '#d8321f';
      spun(b, [[0, -0.2], [0.09, -0.2, '#8e2418'], [0.18, -0.12, red], [0.212, 0.02, red], [0.18, 0.14, red], [0.09, 0.185, '#f0603a'], [0, 0.14, '#8e3420']], 14);
      const skin: Spot = (a, y) => { const [, r] = level([[-0.12, 0.18], [0.02, 0.212], [0.14, 0.18]], y); return [Math.sin(a) * (r + 0.006), y, Math.cos(a) * (r + 0.006)]; };
      decal(b, skin, [[-0.75, -0.02], [-0.55, -0.03], [-0.42, 0.04], [-0.45, 0.11], [-0.62, 0.115], [-0.78, 0.06]], '#ffb09a', 0, 1);
      wire(b, [[0, 0.13, 0], [0.02, 0.22, 0], [0.05, 0.28, 0.0]], 0.02, '#8a5430', 5);
      b.move(0.03, 0.21, 0.01, () => b.roll(-0.95, () => plate(b, [[0, 0], [0.055, 0.07], [0.045, 0.16], [0, 0.22], [-0.045, 0.14], [-0.05, 0.06]], 0.018, '#86c440', { by: 0.012, edge: '#c6ee62' })));
    });
  }));
  return b.build(0.35);
};

/** Essieu : la roue à rayons sur son moyeu de bronze, et l'axe qui la traverse jusqu'à l'autre fusée. */
const axle = (): MeshData => {
  const b = new Builder(2620);
  const [ash, pale, dark] = ['#a86d42', '#c08a58', '#7c4a2c'];
  front(b, 0, () => b.move(-0.14, 0.6, 0.12, () => b.turn(-0.62, () => {
    // L'essieu, équarri, une fusée ronde à chaque bout.
    bar(b, [0, 0, -0.12], [0, 0, -0.98], 0.15, dark, 0.15);
    b.move(0, 0, -0.98, () => outward(b, () => spun(b, [[0.1, 0.03], [0.115, 0, GLEAM], [0.115, -0.05, BRONZE], [0.075, -0.06, GLEAM], [0.07, -0.26, '#e6b478'], [0, -0.27, HEART]].map(([r, y, c]) => [r, y, c] as [number, number, string]).reverse(), 11)));
    rod(b, [0, -0.15, -1.17], [0, 0.16, -1.17], 0.026, GLEAM, 7);
    for (const z of [-0.34, -0.72]) for (const k of [0, 1]) strap(b, [[-0.09, 0.09, z - k * 0.05], [0.09, 0.09, z - k * 0.05], [0.09, -0.09, z - k * 0.05], [-0.09, -0.09, z - k * 0.05], [-0.09, 0.09, z - k * 0.05]], 0.045, 0.02, k ? ROPE : CORD);
    // La jante : huit jantes de frêne, le cuir cru autour.
    const [r0, r1, n] = [0.43, 0.55, 8];
    for (let k = 0; k < n; k++) {
      const [a0, a1] = [(k / n) * TAU + 0.02, ((k + 1) / n) * TAU - 0.02];
      plate(b, [...bend(3, (f): Point => { const a = a0 + (a1 - a0) * f; return [Math.cos(a) * r1, Math.sin(a) * r1]; }), ...bend(3, (f): Point => { const a = a1 + (a0 - a1) * f; return [Math.cos(a) * r0, Math.sin(a) * r0]; })], 0.12, k % 2 ? ash : pale, { by: 0.016, edge: '#e8bd8a' });
    }
    outward(b, () => spun(b, [[r1 - 0.01, -0.07], [r1 + 0.045, -0.06, '#54382e'], [r1 + 0.055, 0, '#6d4a3c'], [r1 + 0.045, 0.06, '#6d4a3c'], [r1 - 0.01, 0.07, '#a07866']], 28));
    // Huit rayons, un peu renflés.
    for (let k = 0; k < n; k++) b.roll(((k + 0.5) / n) * TAU, () => { spun(b, [[0.034, 0.1], [0.042, 0.28, pale], [0.03, 0.45, pale]], 7); });
    // Le moyeu de bronze, ses bourrelets, et la clavette.
    outward(b, () => {
      spun(b, [[0.1, -0.2], [0.12, -0.18, GLEAM], [0.13, -0.08, BRONZE], [0.165, -0.06, GLEAM], [0.175, 0, BRONZE], [0.165, 0.06, BRONZE], [0.13, 0.08, GLEAM], [0.12, 0.2, BRONZE], [0.14, 0.215, GLEAM], [0.14, 0.25, BRONZE], [0.115, 0.265, GLEAM], [0.08, 0.265, GLEAM]], 16);
      spun(b, [[0.07, 0.2], [0.07, 0.36, '#e6b478'], [0, 0.37, HEART]], 10);
    });
    b.roll(0.5, () => { rod(b, [0, -0.15, 0.315], [0, 0.17, 0.315], 0.027, GLEAM, 7); bead(b, [0, 0.18, 0.315], 0.046, BRONZE); });
  })));
  return b.build(0.4);
};

/** Tambour de marche : la caisse cordée, ses losanges, les baguettes croisées sur la peau. */
const drum = (): MeshData => {
  const b = new Builder(2621);
  const [shell, gold] = ['#8c2f3c', '#f0b448'];
  front(b, -0.1, () => b.move(0, 0.08, 0, () => b.pitch(0.2, () => b.roll(0.08, () => {
    const [r, low, high, n] = [0.5, 0.1, 0.66, 20];
    spun(b, [[0, 0], [r, 0, '#6b2430'], [r, low, shell], [r, high, shell]], n);
    const at = (a: number, y: number, lift = 0): Vec3 => [Math.sin(a) * (r + lift), y, Math.cos(a) * (r + lift)];
    // Les losanges d'or, puis les cordes en zigzag et leurs tirants de cuir.
    const m = 9;
    for (let k = 0; k < m; k++) {
      const a = ((k + 0.5) / m) * TAU;
      decal(b, (x, y) => at(a + x, y, 0.008), [[0, 0.19], [0.17, 0.38], [0, 0.57], [-0.17, 0.38]], gold, 0, 2);
      decal(b, (x, y) => at(a + x, y, 0.014), [[0, 0.28], [0.08, 0.38], [0, 0.48], [-0.08, 0.38]], shell, 0, 1);
      const [p, q] = [(k / m) * TAU, ((k + 1) / m) * TAU];
      for (const [u, v] of [[p, a], [q, a]]) wire(b, [at(u, high + 0.02, 0.06), at((u + v) / 2, 0.38, 0.03), at(v, low - 0.02, 0.06)], 0.02, '#fff2d0', 5);
      b.move(...at(a, 0.22, 0.045), () => b.turn(a, () => plate(b, [[-0.055, -0.06], [0.055, -0.06], [0.035, 0.07], [-0.035, 0.07]], 0.035, '#c98a50', { by: 0.012, edge: '#ffdca4', back: false })));
    }
    // Les cercles de bois, la peau tendue.
    for (const y of [0, high]) spun(b, [[r, y - 0.02], [r + 0.075, y - 0.015, '#d99f5a'], [r + 0.08, y + 0.08, '#d99f5a'], [r + 0.06, y + 0.095, '#ffe0ac'], [r - 0.02, y + 0.09, '#ffe0ac']], 24);
    spun(b, [[r - 0.02, high + 0.09], [r - 0.07, high + 0.1, '#e8cfa0'], [0.2, high + 0.1, '#fff0d2'], [0, high + 0.1, '#f0d8a8']], 24);
    // Les baguettes, posées en croix.
    for (const [s, y] of [[-1, 0.13], [1, 0.175]]) b.move(0.02, high + y, 0.03, () => b.turn(s * 0.62, () => {
      const path: Vec3[] = [[-0.62, 0.02, 0], [0, 0, 0], [0.5, 0, 0]];
      wire(b, path, [0.045, 0.036, 0.026], '#b5703a', 7);
      b.move(0.53, 0, 0, () => dye(b, '#f2d8a4').ball(0.075, 0.058, 0.058, { detail: 1 }));
      b.move(-0.62, 0.02, 0, () => dye(b, gold).ball(0.05, 0.05, 0.05, { detail: 1 }));
    }));
    // La bretelle qui tombe devant.
    strap(b, smooth([at(-1.05, high + 0.05, 0.085), at(-1.2, 0.52, 0.2), at(-1.1, 0.22, 0.27), at(-0.8, 0.06, 0.24), at(-0.5, 0.07, 0.15), at(-0.36, 0.05, 0.085)], 2), 0.095, 0.024, '#fff1d6', [0, 1, 0.2]);
  }))));
  return b.build(0.4);
};

/** Télémètre : un long tube de laiton, un œil de verre à chaque bout, sur un trépied de bois. */
const rangefinder = (): MeshData => {
  const b = new Builder(2622);
  const [oak, pale] = ['#a5602f', '#e6a868'];
  front(b, 0.12, () => {
    // Le trépied, ses jambes doubles et ses pointes.
    b.turn(0.52, () => {
      for (let k = 0; k < 3; k++) b.turn((k / 3) * TAU, () => {
        for (const s of [-1, 1]) bar(b, [s * 0.025, 0.12, 0.42], [s * 0.065, 0.8, 0.09], 0.04, s > 0 ? pale : oak, 0.06, [1, 0, 0]);
        dye(b, BRASS).move(0, 0.4, 0.284, () => b.box(0.16, 0.05, 0.08, { bevel: 0.01 }));
        rod(b, [0, 0.15, 0.405], [0, 0, 0.475], 0.036, STEEL, 7);
      });
    });
    spun(b, [[0.09, 0.74], [0.16, 0.78, BRASS_EDGE], [0.16, 0.84, BRASS], [0.08, 0.86, BRASS_EDGE], [0.08, 0.93, IRON]], 13);
    // Le tube, ses bagues, son gainage de cuir au milieu.
    b.move(0, 1.05, 0, () => b.turn(-0.1, () => b.roll(0.04, () => {
      b.move(-0.62, 0, 0, () => b.roll(-Math.PI / 2, () => {
        const ring = (y: number, w: number): Array<readonly [number, number, string]> => [[0.122, y, BRASS_EDGE], [0.122, y + w, BRASS], [0.1, y + w, BRASS_EDGE]];
        spun(b, [[0.1, 0], ...ring(0.1, 0.05), [0.1, 0.36, BRASS], ...ring(0.36, 0.05), [0.1, 0.83, '#a5442c'], ...ring(0.83, 0.05), [0.1, 1.09, BRASS], ...ring(1.09, 0.05), [0.1, 1.24, BRASS]], 16);
      }));
      // Les deux têtes, tournées vers ce que l'on mesure.
      for (const s of [-1, 1]) b.move(s * 0.62, 0, 0, () => {
        dye(b, BRASS).box(0.26, 0.31, 0.27, { bevel: 0.03, middle: true });
        b.move(0, 0, 0.13, () => outward(b, () => {
          spun(b, [[0.125, 0], [0.13, 0.08, IRON], [0.115, 0.095, IRON_EDGE], [0.1, 0.09, BRASS_EDGE], [0.095, 0.05, JOINT]], 16);
          spun(b, [[0.097, 0.055], [0.06, 0.075, '#4fb4d8'], [0, 0.085, '#8fe0f2']], 14);
        }));
        b.move(-0.03, 0.035, 0.214, () => paint(b, round(0.024, 7, 0, 0, 0.8), 0.0, '#ffffff'));
      });
      // Le cadran des distances, l'œilleton derrière, la molette dessus.
      b.move(0, 0.03, 0.105, () => b.size(0.95, 0.95, 0.95, () => gauge(b, 0.12, -0.6)));
      b.move(0.0, 0.1, 0, () => spun(b, [[0.05, 0], [0.05, 0.05, IRON], [0.085, 0.05, BRASS_EDGE], [0.085, 0.09, BRASS], [0.03, 0.105, BRASS_EDGE], [0.03, 0.13, BRASS], [0, 0.14, BRASS_EDGE]], 11));
      b.move(-0.28, 0.1, 0, () => { spun(b, [[0.05, 0], [0.04, 0.05, IRON_EDGE], [0.04, 0.09, IRON], [0.06, 0.13, IRON_EDGE], [0.045, 0.135, SOOT], [0, 0.12, SOOT]], 10); });
    })));
  });
  return b.build(0.4);
};

/** Un cœur, la pointe en bas. */
const heartOf = (r: number, x = 0, y = 0): Line => ([[0, -1], [0.55, -0.42], [0.95, 0.1], [0.92, 0.55], [0.6, 0.82], [0.25, 0.75], [0, 0.42], [-0.25, 0.75], [-0.6, 0.82], [-0.92, 0.55], [-0.95, 0.1], [-0.55, -0.42]] as const).map(([p, q]): Point => [x + p * r, y + q * r]);

/** Un rouleau de bande, debout ou couché : sa toile, sa spirale, le bout qui se déroule. */
function bandage(b: Builder, r: number, h: number): void {
  spun(b, [[0, 0], [r, 0, '#d8cdb8'], [r * 1.02, h * 0.5, '#fffaf0'], [r, h, '#fffaf0'], [0, h, '#f0e4cc']], 14);
  for (const q of [0.72, 0.42]) spun(b, [[r * q, h + 0.003], [r * (q - 0.13), h + 0.003, '#c9b894']], 12);
  spun(b, [[r * 0.17, h + 0.004], [0, h + 0.004, '#a08a68']], 7);
}

/** Trousse de secours : la boîte ouverte, un cœur au couvercle, les bandes et le flacon. */
const fieldkit = (): MeshData => {
  const b = new Builder(2623);
  front(b, -0.26, () => {
    const [w, h, d] = [1.16, 0.36, 0.58];
    dye(b, MINT).box(w, 0.05, d, { bevel: 0.012 });
    for (const s of [-1, 1]) {
      dye(b, MINT).move(0, 0, s * (d / 2 - 0.025), () => b.box(w, h, 0.05, { bevel: 0.014 }));
      dye(b, MINT).move(s * (w / 2 - 0.025), 0, 0, () => b.box(0.05, h, d, { bevel: 0.014 }));
      for (const z of [-1, 1]) dye(b, STEEL).move(s * (w / 2 - 0.03), -0.003, z * (d / 2 - 0.03), () => b.box(0.085, h + 0.012, 0.085, { bevel: 0.012 }));
    }
    paint(b, oblong(w - 0.17, 0.05, 0, h * 0.24), d / 2 + 0.002, CREAM);
    dye(b, CREAM).face([[-w / 2 + 0.05, 0.16, d / 2 - 0.05], [w / 2 - 0.05, 0.16, d / 2 - 0.05], [w / 2 - 0.05, 0.16, -d / 2 + 0.05], [-w / 2 + 0.05, 0.16, -d / 2 + 0.05]]);
    // Le fermoir et la poignée de cuir.
    b.move(0, h * 0.72, d / 2 + 0.012, () => { plate(b, oblong(0.16, 0.14), 0.03, STEEL, { by: 0.012, edge: '#ffffff', back: false }); paint(b, oblong(0.07, 0.035), 0.017, JOINT); });
    // Le couvercle relevé, son cœur sur un rond clair.
    b.move(0, h, -d / 2, () => b.pitch(-0.22, () => {
      dye(b, MINT).move(0, 0, -0.045, () => b.box(w, 0.72, 0.09, { bevel: 0.016 }));
      paint(b, oblong(w - 0.1, 0.62, 0, 0.36), 0.002, '#fff6e4');
      paint(b, round(0.265, 20, 0, 0.37), 0.004, '#a9e4d2');
      paint(b, heartOf(0.2, 0, 0.36), 0.008, '#e2402f');
      paint(b, [[-0.13, 0.42], [-0.09, 0.45], [-0.07, 0.49], [-0.11, 0.48], [-0.145, 0.45]], 0.011, '#ff9a88');
      for (const s of [-1, 1]) paint(b, oblong(0.09, 0.46, s * 0.43, 0.36), 0.005, '#e8c890');
    }));
    // Dedans : trois rouleaux, le flacon brun, une paire de ciseaux.
    b.move(-0.36, 0.16, -0.02, () => bandage(b, 0.16, 0.3));
    b.move(-0.1, 0.37, -0.02, () => b.turn(0.4, () => b.pitch(1.25, () => bandage(b, 0.13, 0.24))));
    b.move(0.33, 0.14, 0.0, () => {
      const amber = '#b5581c';
      spun(b, [[0.15, 0], [0.16, 0.02, amber], [0.16, 0.1, amber], [0.164, 0.1, CREAM], [0.164, 0.28, CREAM], [0.16, 0.28, CREAM], [0.16, 0.33, amber], [0.12, 0.4, '#e08a3a'], [0.06, 0.43, amber], [0.06, 0.48, amber], [0.075, 0.48, BRIGHT], [0.075, 0.55, STEEL], [0.06, 0.565, '#ffffff'], [0, 0.565, BRIGHT]], 15);
      // Une feuille sur l'étiquette.
      const on: Spot = (x, y) => { const a = x / 0.16; return [Math.sin(a) * 0.17, y, Math.cos(a) * 0.17]; };
      decal(b, on, [[-0.075, 0.13], [0.0, 0.14], [0.06, 0.19], [0.075, 0.26], [0.0, 0.245], [-0.055, 0.2]], '#3f9a5c', 0, 2);
      b.turn(-0.9, () => { dye(b, '#ffc48a').face([[-0.014, 0.3, 0.162], [0.014, 0.3, 0.162], [0.014, 0.33, 0.162], [-0.014, 0.33, 0.162]]); });
    });
    b.move(0.1, 0.33, 0.02, () => b.pitch(-0.2, () => { for (const s of [-1, 1]) { b.roll(s * 0.2, () => { bar(b, [0, -0.1, s * 0.008], [0, 0.17, s * 0.008], 0.035, BRIGHT, 0.014, [1, 0, 0]); b.move(0, 0.225, 0, () => hoop(b, 0.05, 0.062, 0.02, '#e2502f', 11, 5)); }); } }));
  });
  return b.build(0.35);
};

/** Simulateur : le casque d'exercice, et au-dessus de lui le champ de manœuvre en petit. */
const simulator = (): MeshData => {
  const b = new Builder(2624);
  const [deep, light, pale] = ['#0f56b4', '#4fc4ff', '#d8f6ff'];
  front(b, -0.28, () => {
    // Le socle rond, puis la coque.
    spun(b, [[0, 0], [0.32, 0, SHADE], [0.34, 0.03, '#ffffff'], [0.3, 0.07, ALLOY], [0.21, 0.08, JOINT], [0.21, 0.12, JOINT]], 18);
    b.move(0, 0.45, 0, () => {
      const [rx, ry, rz] = [0.45, 0.42, 0.48];
      const at = (a: number, t: number, lift = 0): Vec3 => [Math.sin(a) * Math.cos(t) * (rx + lift), Math.sin(t) * (ry + lift), Math.cos(a) * Math.cos(t) * (rz + lift)];
      const rows = [-0.8, -0.5, -0.12, 0.3, 0.62, 0.95, 1.25];
      quilt(b, at, spread(-Math.PI, Math.PI, 18), rows, (i, j) => (j >= 2 && j < 4 && i >= 4 && i < 14 ? null : j === 0 ? SHADE : ALLOY), { vary: 0.004 });
      b.move(0, Math.sin(1.25) * ry, 0, () => spun(b, [[0.145, 0], [0, 0.022, '#ffffff']], 18));
      // La visière, enfoncée dans la coque, et son reflet.
      const vs = spread(-1.42, 1.42, 9);
      quilt(b, (a, t) => at(a, t, -0.012), vs, [-0.12, 0.1, 0.3, 0.62], (_, j) => ['#0f5a8c', '#1c86b4', '#35aed0'][j], { vary: 0 });
      for (const [from, to] of [[-0.95, -0.7], [-0.6, -0.52]]) quilt(b, (a, t) => at(a, t, 0.0), [from, to], [0.0, 0.5], () => '#c8f6ff');
      wire(b, [...vs.map((a) => at(a, 0.64, 0.004)), ...[...vs].reverse().map((a) => at(a, -0.14, 0.004)), at(vs[0], 0.64, 0.004)], 0.026, JOINT, 5);
      // Les écouteurs de laiton, le menton, une bande d'exercice.
      for (const s of [-1, 1]) b.move(s * 0.43, 0.03, -0.02, () => b.roll(-s * Math.PI / 2, () => spun(b, [[0.16, 0], [0.165, 0.05, BRASS], [0.13, 0.08, BRASS_EDGE], [0.075, 0.08, JOINT], [0.055, 0.105, '#ffffff'], [0, 0.11, ALLOY]], 14)));
      quilt(b, (a, t) => at(a, t, 0.006), [-0.16, 0.16], [0.68, 0.95, 1.25], () => '#f0782c');
      dye(b, SHADE).move(0, -0.33, 0.3, () => b.box(0.28, 0.14, 0.14, { bevel: 0.026 }));
      for (const x of [-0.065, 0, 0.065]) paint(b, oblong(0.028, 0.075, x, -0.258), 0.372, JOINT);
      // Le projecteur, au sommet.
      b.move(0, 0.405, 0, () => { spun(b, [[0.11, 0], [0.1, 0.045, BRASS], [0.07, 0.06, BRASS_EDGE]], 11); spun(b, [[0.07, 0.055], [0, 0.1, pale]], 11, 2); });
    });
    // Le faisceau qui porte l'image.
    const top = 1.36;
    for (const a of [-1.35, -0.75, -0.25, 0.25, 0.75, 1.35]) {
      const [x, z] = [Math.sin(a), Math.cos(a)];
      const quad: Vec3[] = [[x * 0.05 - z * 0.006, 0.94, z * 0.05 + x * 0.006], [x * 0.05 + z * 0.006, 0.94, z * 0.05 - x * 0.006], [x * 0.55 + z * 0.04, top, z * 0.55 - x * 0.04], [x * 0.55 - z * 0.04, top, z * 0.55 + x * 0.04]];
      dye(b, light, 2, 0).face(quad).face([...quad].reverse());
    }
    // Le champ de manœuvre : un disque de lumière, ses collines, sa tour, deux camps.
    b.move(0, top, 0, () => b.pitch(0.1, () => {
      const r = 0.6;
      const ring = (r0: number, r1: number, y: number, color: string, n: number): void => {
        dye(b, color, 2, 0);
        for (let i = 0; i < n; i++) {
          const [p, q] = [(i / n) * TAU, ((i + 1) / n) * TAU];
          const at = (a: number, d: number): Vec3 => [Math.sin(a) * d, y, Math.cos(a) * d];
          b.face(r1 ? [at(p, r0), at(q, r0), at(q, r1), at(p, r1)] : [at(p, r0), at(q, r0), [0, y, 0]]);
        }
      };
      ring(r, r - 0.05, 0.01, pale, 26);
      ring(r - 0.075, 0, 0, deep, 20);
      ring(0.38, 0.36, 0.006, light, 18);
      for (const [x, z, h, w] of [[-0.26, -0.2, 0.24, 0.18], [-0.04, -0.32, 0.33, 0.21], [0.36, -0.14, 0.17, 0.14]]) for (let k = 0; k < 6; k++) {
        const [p, q] = [(k / 6) * TAU, ((k + 1) / 6) * TAU];
        dye(b, k % 2 ? light : '#2f9dff', 2, 0).face([[x + Math.sin(p) * w, 0.004, z + Math.cos(p) * w], [x + Math.sin(q) * w, 0.004, z + Math.cos(q) * w], [x, h, z]]);
      }
      // La tour visée, et son fanion.
      b.move(0.19, 0, 0.04, () => { spun(b, [[0.085, 0], [0.065, 0.22, pale], [0.1, 0.23, pale], [0.1, 0.31, '#ffffff'], [0, 0.31, light]], 8, 2); paint(b, [[0, 0.31], [0.022, 0.31], [0.022, 0.4], [0.17, 0.46], [0, 0.53]], 0, '#ffb52e', 2); });
      // Ceux qui avancent, et la flèche qui dit par où.
      for (const [x, z] of [[-0.42, 0.08], [-0.34, 0.26], [-0.18, 0.38]]) b.move(x, 0.004, z, () => { spun(b, [[0.06, 0], [0.035, 0.11, '#ffb52e'], [0, 0.12, '#ffb52e']], 7, 2); bead(b, [0, 0.15, 0], 0.045, '#ffe08a', 0, 2); });
      b.move(-0.12, 0.012, 0.14, () => b.pitch(-Math.PI / 2, () => b.roll(0.3, () => paint(b, [[-0.13, -0.028], [0.06, -0.028], [0.06, -0.08], [0.18, 0], [0.06, 0.08], [0.06, 0.028], [-0.13, 0.028]], 0, '#ffe08a', 2))));
    }));
  });
  return b.build(0.3);
};

export const FORGE_WORKS: Record<string, () => MeshData> = {
  'find:hardened': hardened,
  'find:rawhide': rawhide,
  'find:joinery': joinery,
  'find:hammered': hammered,
  'find:scales': scales,
  'find:ballista': ballista,
  'find:quench': quench,
  'find:riveted': riveted,
  'find:portcullis': portcullis,
  'find:crucible': crucible,
  'find:breastplate': breastplate,
  'find:repeater': repeater,
  'find:tungsten': tungsten,
  'find:composite': composite,
  'find:rebar': rebar,
  'find:monoblade': monoblade,
  'find:forcefield': forcefield,
  'find:railgun': railgun,
  'find:whistle': whistle,
  'find:axle': axle,
  'find:drum': drum,
  'find:rangefinder': rangefinder,
  'find:fieldkit': fieldkit,
  'find:simulator': simulator,
};
