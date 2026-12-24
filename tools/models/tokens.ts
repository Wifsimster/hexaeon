import { along, facing, ROPE, TAU, upright, type Spot } from './buildings.ts';
import { clamp, cross, lerp, sub, unit, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData, type Tint } from './lib/engine/mesh.ts';

/**
 * Les signes : le caractère de l'île, le temps qu'il fait, les nouvelles, la fin d'une partie, le menu. Le jeu les
 * photographie comme les ordres, puis les montre parfois grands comme un ongle : une idée par objet, grosse, et des
 * détails qui ne se découvrent qu'en grand.
 *
 * Les sept premiers sont de petits morceaux d'île, avec leur épaisseur de terre ; les autres, des objets seuls. Même
 * prise de vue que les ordres : d'un peu haut, tournés de `TURN` ; `front` les remet face à l'appareil, x vers la droite
 * de l'image et z vers l'œil. Le fond est sombre : les contours sont clairs.
 */

type Point = readonly [number, number];
type Line = readonly Point[];
type Path = readonly Vec3[];

const TURN = 0.62;
const front = (b: Builder, yaw: number, draw: () => void): Builder => b.turn(yaw - TURN, draw);

const EDGE = '#eef4f6';
const GOLD = '#f2b84c';
const SHINE = '#ffe19a';
const CORD = '#f6e3b0';
const HEART = '#f3d09a';
const SOOT = '#3a2418';
const LOG = '#b4763f';
/** Un blanc un peu bleu : le soleil du studio le réchauffe. */
const SNOW = '#e3efff';

// ------------------------------------------------------------ tailler

/** Une teinte tirée au sort autour de celle-ci, la même pour toute une pièce. */
const hue = (b: Builder, color: string, vary = 0.03): Vec3 => {
  const k = 1 + (b.random() - 0.5) * 2 * vary;
  const [x, y, z] = rgb(color);
  return [Math.min(255, x * k), Math.min(255, y * k), Math.min(255, z * k)];
};
const pale = (color: string, f = 0.3): string => mix(color, '#fff4dc', f);
const deep = (color: string, f = 0.3): string => mix(color, '#4a2a18', f);

/** Une matière sans neige ni vent. */
const stuff = (b: Builder, color: string, vary = 0.02, glow: Glow = 0, tint: Tint = 0): Builder => b.use(color, { vary, snow: 0, glow, tint });

/**
 * Le modèle fini. Rien n'y bouge et rien n'y blanchit, même ce qui vient d'ailleurs : l'automne dorerait ce qui ploie.
 * Ce qui s'enfonçait s'arrête au sol, et le tout se centre dans une boîte de un.
 */
function still(b: Builder, ao = 0.42): MeshData {
  const m = b.build(ao);
  for (let k = 0; k < m.mat.length; k += 4) m.mat[k] = m.mat[k + 1] = 0;
  const [low, high] = [[Infinity, 0, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let k = 0; k < m.pos.length; k++) {
    const e = k % 3;
    if (e === 1) m.pos[k] = Math.max(0, m.pos[k]);
    low[e] = Math.min(low[e], m.pos[k]);
    high[e] = Math.max(high[e], m.pos[k]);
  }
  const size = Math.min(1, 1 / Math.max(...high.map((h, e) => h - low[e])));
  const mid = [(low[0] + high[0]) / 2, 0, (low[2] + high[2]) / 2];
  m.radius = 0;
  for (let k = 0; k < m.pos.length; k++) m.pos[k] = (m.pos[k] - mid[k % 3]) * size;
  for (let k = 0; k < m.pos.length; k += 3) m.radius = Math.max(m.radius, Math.hypot(m.pos[k], m.pos[k + 2]));
  m.top = high[1] * size;
  return m;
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
function paint(b: Builder, line: Line, z: number, color: string, o: { tint?: Tint; glow?: Glow } = {}): void {
  stuff(b, color, 0, o.glow, o.tint);
  const c = hue(b, color, 0.015);
  for (const t of ears(line)) b.face(t.map((k): Vec3 => [line[k][0], line[k][1], z]), 1, c);
}

/** Un trait peint qui suit un tracé, face à +z ; `w` : sa largeur, qui peut changer en chemin. */
function stroke(b: Builder, way: Line, w: number | readonly number[], z: number, color: string, glow: Glow = 0): void {
  const side = way.map((_, k): Point => {
    const [p, q] = [way[Math.max(0, k - 1)], way[Math.min(way.length - 1, k + 1)]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const half = (typeof w === 'number' ? w : w[k]) / 2;
    return [(-(q[1] - p[1]) / l) * half, ((q[0] - p[0]) / l) * half];
  });
  stuff(b, color, 0, glow);
  const c = hue(b, color, 0.01);
  for (let k = 1; k < way.length; k++) {
    const at = (i: number, s: number): Vec3 => [way[i][0] + side[i][0] * s, way[i][1] + side[i][1] * s, z];
    b.face([at(k - 1, -1), at(k, -1), at(k, 1), at(k - 1, 1)], 1, c);
  }
}

interface Cut {
  by?: number;
  edge?: string;
  side?: string;
  tint?: Tint;
  glow?: Glow;
  back?: boolean;
}
/** Une pièce découpée selon un contour, face à +z : ses arêtes rabattues prennent la lumière. */
function plate(b: Builder, line: Line, depth: number, color: string, o: Cut = {}): void {
  const { by = 0.018, edge = pale(color, 0.42), side = mix(color, '#6a3f20', 0.22), tint = 0, glow = 0, back = true } = o;
  const z = depth / 2;
  const inner = inset(line, by);
  paint(b, inner, z, color, { tint, glow });
  const [rim, flank] = [hue(b, edge, 0.02), hue(b, side, 0.02)];
  const at = ([x, y]: Point, d: number): Vec3 => [x, y, d];
  line.forEach((p, k) => {
    const j = (k + 1) % line.length;
    b.face([at(p, z - by), at(line[j], z - by), at(inner[j], z), at(inner[k], z)], 1, rim);
    b.face([at(p, -z), at(line[j], -z), at(line[j], z - by), at(p, z - by)], 1, flank);
  });
  if (back) for (const t of ears(line)) b.face(t.map((k) => at(line[k], -z)).reverse(), 1, flank);
}

/** La même, couchée à la hauteur `y` : le contour se lit vu de dessus, x à droite et le second nombre vers le fond. */
const lay = (b: Builder, line: Line, y: number, depth: number, color: string, o: Cut = {}): void =>
  void b.move(0, y, 0, () => b.pitch(-Math.PI / 2, () => plate(b, line, depth, color, { back: false, ...o })));

/** Un contour ni rond ni régulier autour d'un point. */
function blot(b: Builder, x: number, y: number, rx: number, ry: number, n = 13, wild = 0.08): Line {
  const [p, q] = [b.random() * 6, b.random() * 6];
  return Array.from({ length: n }, (_, k): Point => {
    const a = (k / n) * TAU;
    const r = 1 + wild * (Math.sin(a * 2 + p) + 0.7 * Math.sin(a * 3 + q));
    return [x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r];
  });
}
const circle = (r: number, n: number, x = 0, y = 0, spin = 0): Line => Array.from({ length: n }, (_, k): Point => [x + Math.cos(spin + (k / n) * TAU) * r, y + Math.sin(spin + (k / n) * TAU) * r]);

/** Une étape d'une pièce taillée le long de y : rayon, hauteur, teinte de la bande qui y mène. */
type Band = readonly [r: number, y: number, color: string];

/** Une pièce taillée à pans le long de y : poteau, cône, pierre dressée. */
function hewn(b: Builder, rows: readonly Band[], sides: number, o: { rough?: number; squash?: number; spin?: number; vary?: number; glow?: Glow } = {}): void {
  const { rough = 0.03, squash = 1, spin = Math.PI / sides, vary = 0.035, glow = 0 } = o;
  const luck = Array.from({ length: sides }, () => 1 + (b.random() - 0.5) * 2 * rough);
  const at = (k: number, s: number): Vec3 => {
    const a = spin + (s / sides) * TAU;
    const r = rows[k][0] * luck[s % sides];
    return [Math.sin(a) * r, rows[k][1], Math.cos(a) * r * squash];
  };
  for (let k = 1; k < rows.length; k++) {
    stuff(b, rows[k][2], vary, glow);
    for (let s = 0; s < sides; s++) {
      const [p, q, u, v] = [at(k - 1, s), at(k - 1, s + 1), at(k, s + 1), at(k, s)];
      if (rows[k - 1][0] < 1e-4) b.face([q, u, v]);
      else if (rows[k][0] < 1e-4) b.face([p, q, u]);
      else b.face([p, q, u, v]);
    }
  }
}

/** Une lame le long de y : à chaque hauteur sa demi-largeur et sa demi-épaisseur, le fil sur les bords. */
function blade(b: Builder, rows: Path, color: string, light: string): void {
  for (let k = 1; k < rows.length; k++) {
    const [[y0, w0, t0], [y1, w1, t1]] = [rows[k - 1], rows[k]];
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        const all: Vec3[] = [[0, y0, z * t0], [x * w0, y0, 0], [x * w1, y1, 0], [0, y1, z * t1]];
        const pts = all.filter((p, i) => i === 0 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1], p[2] - all[i - 1][2]) > 1e-5);
        if (pts.length > 2) stuff(b, x < 0 ? light : color).face(x * z < 0 ? pts.reverse() : pts);
      }
    }
  }
}

/** Une feuille ou une plume le long de y, pliée sur sa nervure et vue des deux côtés : hauteur, demi-largeur, avancée ; une teinte par tronçon. */
function frond(b: Builder, rows: Path, colors: readonly string[], crease = 0.3): void {
  for (let k = 1; k < rows.length; k++) {
    const [[y0, w0, z0], [y1, w1, z1]] = [rows[k - 1], rows[k]];
    for (const s of [-1, 1]) {
      const pts: Vec3[] = [[0, y0, z0 + w0 * crease]];
      if (w0 > 1e-4) pts.push([s * w0, y0, z0]);
      if (w1 > 1e-4) pts.push([s * w1, y1, z1]);
      pts.push([0, y1, z1 + w1 * crease]);
      if (s < 0) pts.reverse();
      stuff(b, s < 0 ? pale(colors[k - 1], 0.16) : colors[k - 1]);
      b.face(pts).face([...pts].reverse(), 0.82);
    }
  }
}
const leaf = (b: Builder, long: number, w: number, color: string, bend = 0): void => frond(b, [[0, 0, 0], [long * 0.42, w / 2, bend * 0.3], [long, 0, bend]], [deep(color, 0.08), color]);

/** Une langue de feu, trois lames l'une dans l'autre : la plus claire est la plus épaisse, on la voit donc devant. */
function flame(b: Builder, h: number, w: number, bend = 0.05): void {
  for (const [f, q, t, color] of [[1, 1, 0.15, '#e8420f'], [0.8, 0.74, 0.36, '#ff8412'], [0.56, 0.46, 0.95, '#ffce3a']] as const) {
    const rows = [[0, 0.55, 0], [0.2, 1, 0.1], [0.45, 0.78, 0.5], [0.72, 0.36, -0.3], [1, 0, 0.7]].map(([y, r, x]) => [y * h * f, (r * w * q) / 2, x * bend] as const);
    for (let k = 1; k < rows.length; k++) {
      const [[y0, w0, x0], [y1, w1, x1]] = [rows[k - 1], rows[k]];
      for (const s of [-1, 1]) {
        for (const z of [-1, 1]) {
          const pts: Vec3[] = [[x0, y0, z * w0 * t * 2], [x0 + s * w0, y0, 0]];
          if (w1 > 1e-4) pts.push([x1 + s * w1, y1, 0]);
          pts.push([x1, y1, z * w1 * t * 2]);
          stuff(b, s < 0 ? pale(color, 0.12) : color, 0, 2).face(s * z < 0 ? pts.reverse() : pts);
        }
      }
    }
  }
}

// ------------------------------------------------------ bois et pierre

const stone = (b: Builder, x: number, y: number, z: number, r: number, color: string, detail = 1, tall = 0.8): Builder =>
  stuff(b, color, 0.07).move(x, y, z, () => b.turn(b.random() * 6, () => b.ball(r, r * tall, r * 0.9, { detail, flat: true, rough: 0.13, under: 0.75 })));

/** Une perle de couleur, tournée plutôt que taillée : son bord reste rond, même grosse. */
const bead = (b: Builder, x: number, y: number, z: number, r: number, color: string, glow: Glow = 0, around = 9): Builder =>
  stuff(b, color, 0.02, glow).move(x, y, z, () => b.lathe([[0, -r], [r * 0.72, -r * 0.7], [r, 0], [r * 0.72, r * 0.7], [0, r]], around));

/** Un tracé adouci, qui passe par tous ses points. */
const smooth = (path: Path, n = 3): Vec3[] =>
  path.flatMap((p, k) => {
    if (k === path.length - 1) return [p];
    const [o, q, r] = [path[Math.max(0, k - 1)], path[k + 1], path[Math.min(path.length - 1, k + 2)]];
    return Array.from({ length: n }, (_, i): Vec3 => {
      const f = i / n;
      const at = (e: 0 | 1 | 2): number => 0.5 * (2 * p[e] + (q[e] - o[e]) * f + (2 * o[e] - 5 * p[e] + 4 * q[e] - r[e]) * f * f + (3 * p[e] - o[e] - 3 * q[e] + r[e]) * f * f * f);
      return [at(0), at(1), at(2)];
    });
  });

/** Un feuillage serré autour d'un cœur sombre, clair vers le ciel. */
function foliage(b: Builder, x: number, y: number, z: number, r: number, n: number, size: number, low: string, high: string, squash = 0.9): void {
  stuff(b, mix(low, '#1c3a1e', 0.35)).move(x, y, z, () => b.ball(r * 0.88, r * 0.88 * squash, r * 0.88, { detail: r > 0.09 ? 1 : 0 }));
  for (let k = 0; k < n; k++) {
    const up = 1 - (1.62 * (k + 0.5)) / n;
    const [a, f] = [k * 2.4, Math.sqrt(1 - up * up)];
    const out = unit([Math.cos(a) * f, up + 0.08, Math.sin(a) * f]);
    stuff(b, mix(low, high, clamp(0.45 + up * 0.6, 0, 1)), 0.08).leaf([x + out[0] * r * 0.86, y + out[1] * r * 0.86 * squash, z + out[2] * r * 0.86], out, size * (0.85 + b.random() * 0.3), 1, 0, 0.42);
  }
}

/** Un rondin : l'écorce, et le bois clair aux deux bouts. */
function log(b: Builder, from: Vec3, to: Vec3, r: number, bark = LOG, cut = HEART, around = 8): void {
  const m = along(from, to, 0.5);
  stuff(b, bark, 0.04).tube([from, [m[0], m[1] + r * 0.05, m[2]], to], [r, r * 0.95, r], around);
  for (const [end, start] of [[from, to], [to, from]] as const) {
    upright(b, end, along(start, end, 2), () => {
      stuff(b, cut, 0).lathe([[r, 0.002], [r * 0.45, 0.003]], around);
      stuff(b, deep(cut, 0.25), 0).lathe([[r * 0.45, 0.003], [0, 0.003]], around);
    });
  }
}

/** Une poutre équarrie de `from` à `to`. */
function beam(b: Builder, from: Vec3, to: Vec3, w: number, d: number, color: string, bevel = 0.012): void {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  upright(b, from, to, () => stuff(b, color, 0.03).box(w, long, d, { bevel }));
}

/** Une planche rompue, dressée le long de y : ses éclats sont clairs. */
const shard = (b: Builder, long: number, w: number, depth: number, color: string): void =>
  plate(b, [[-w, 0], [w, 0], [w, long * 0.8], [w * 0.55, long * 0.72], [w * 0.25, long], [-w * 0.15, long * 0.74], [-w * 0.55, long * 0.9], [-w, long * 0.68]], depth, color, { by: 0.014, edge: '#ffe2b0' });

/** Quelques tours de lien autour de y. */
function wrap(b: Builder, y: number, r: number, turns: number, thick = 0.034, color = CORD): void {
  for (let k = 0; k < turns; k++) {
    stuff(b, k % 2 ? mix(color, ROPE, 0.4) : color, 0.03);
    b.move(0, y + k * thick, 0, () => b.lathe([[r - thick * 0.25, 0], [r + thick * 0.3, thick * 0.5], [r - thick * 0.25, thick]], 9));
  }
}

/** Un anneau de section carrée autour de y. */
const band = (b: Builder, r: number, wide: number, high: number, sides: number): Builder => b.lathe([[r, -high / 2], [r + wide, -high / 2], [r + wide, high / 2], [r, high / 2], [r, -high / 2]], sides);

/** Une toile vue des deux côtés. `pick` : sa couleur, `team` pour celle du joueur, rien là où elle est déchirée. */
function sail(b: Builder, spot: Spot, nu: number, nv: number, pick: (i: number, j: number) => string | undefined, thin = 0.014): void {
  const under: Spot = (u, v) => {
    const [p, e] = [spot(u, v), 0.02];
    const n = unit(cross(sub(spot(u + e, v), spot(u - e, v)), sub(spot(u, v), spot(u, v - e))));
    return [p[0] - n[0] * thin, p[1] - n[1] * thin, p[2] - n[2] * thin];
  };
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const color = pick(i, j);
      if (!color) continue;
      const cell = (at: Spot): Vec3[] => [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)];
      stuff(b, color === 'team' ? '#ffffff' : color, 0.02, 0, color === 'team' ? 1 : 0);
      b.face(cell(spot)).face(cell(under).reverse(), 0.86);
    }
  }
}

/** Une fumée ou une brume : des boules lisses, chacune avec sa teinte. */
const puffs = (b: Builder, all: ReadonlyArray<readonly [x: number, y: number, z: number, r: number, color: string]>, squash = 0.9, detail = 1): void =>
  all.forEach(([x, y, z, r, color]) => stuff(b, color, 0.01).move(x, y, z, () => b.ball(r, r * squash, r * 0.92, { detail, under: 0.86 })));

/** Quelques brins d'herbe épais. */
function tuft(b: Builder, x: number, y: number, z: number, s = 1, colors: readonly [string, string] = ['#6fae3a', '#b7de62']): void {
  for (let k = 0; k < 5; k++) {
    const a = k * 1.3 + x * 9;
    stuff(b, colors[k % 2], 0.06).blade([x + Math.cos(a) * 0.012, y - 0.01, z + Math.sin(a) * 0.012], [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], (0.1 + b.random() * 0.05) * s, 0.04 * s, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 1, 0);
  }
}

// ------------------------------------------------- un morceau d'île

/** La hauteur du sol des dioramas, et ce que leur terre descend plus bas : `land` les remonte d'autant. */
const GROUND = 0.17;
const DEPTH = 0.08;
const land = (b: Builder, yaw: number, size: number, draw: () => void): Builder => front(b, yaw, () => b.size(size, size, size, () => b.move(0, DEPTH, 0, draw)));

/** Un petit morceau d'île rond : la motte, la terre en deux couches, l'herbe qui déborde. */
function isle(b: Builder, top: string, o: { lip?: string; soil?: readonly [string, string]; drip?: number; wide?: number } = {}): void {
  const { lip = pale(top, 0.24), soil = ['#8f5c38', '#bd8350'], drip = 0.04, wide = 1 } = o;
  const n = 23;
  const [p, q, s] = [b.random() * 6, b.random() * 6, b.random() * 6];
  const edge = (a: number): number => wide * (1 + 0.024 * Math.sin(a * 2 + p) + 0.022 * Math.sin(a * 3 + q) + 0.014 * Math.sin(a * 5 + s));
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0.37, -DEPTH, ''], [0.405, -0.015, soil[0]], [0.432, 0.082, soil[1]], [0.45, 0.09, deep(lip, 0.3)], [0.468, 0.132, lip], [0.44, 0.163, pale(lip, 0.2)], [0.27, 0.167, top], [0, GROUND, top]];
  const rings = rows.map(([r, y], j) => Array.from({ length: n }, (_, k): Vec3 => {
    const a = (k / n) * TAU;
    const low = j === 3 ? b.random() * drip : j === 1 || j === 2 ? (b.random() - 0.5) * 0.024 : 0;
    return [Math.sin(a) * r * edge(a), y - low, Math.cos(a) * r * edge(a)];
  }));
  for (let j = 1; j < rows.length; j++) {
    stuff(b, rows[j][2], j < 3 ? 0.05 : 0.025);
    for (let k = 0; k < n; k++) {
      const m = (k + 1) % n;
      b.face(j === rows.length - 1 ? [rings[j - 1][k], rings[j - 1][m], rings[j][k]] : [rings[j - 1][k], rings[j - 1][m], rings[j][m], rings[j][k]]);
    }
  }
  // Deux ou trois pierres prises dans la terre.
  for (const [a, y] of [[-0.8, 0.015], [0.2, -0.02], [0.95, 0.03]]) stone(b, Math.sin(a) * 0.402 * wide, y, Math.cos(a) * 0.402 * wide, 0.036, pale(soil[1], 0.4), 0);
}

/** Une flaque couchée sur le sol, sa berge et un reflet. */
function pool(b: Builder, x: number, away: number, rx: number, ry: number, color: string, bank: string): void {
  const line = blot(b, x, away, rx, ry, 15, 0.05);
  lay(b, inset(line, -0.028), GROUND + 0.004, 0.02, bank, { by: 0.012 });
  b.move(0, GROUND + 0.017, 0, () => b.pitch(-Math.PI / 2, () => {
    paint(b, line, 0, color, { glow: 1 });
    paint(b, blot(b, x - rx * 0.12, away + ry * 0.1, rx * 0.66, ry * 0.6, 11, 0.06), 0.003, pale(color, 0.2), { glow: 1 });
    for (const [u, v, w] of [[-0.35, 0.3, 0.34], [0.1, -0.1, 0.3]]) stroke(b, [[x + rx * (u - w), away + ry * v], [x + rx * u, away + ry * (v + 0.08)], [x + rx * (u + w), away + ry * v]], [0.004, 0.022, 0.004], 0.006, '#eafaff');
  }));
}

/** Une grosse fleur des champs. */
function flower(b: Builder, x: number, z: number, h: number, r: number, color: string, heart: string): void {
  stuff(b, '#4f9a36').tube([[x, GROUND - 0.01, z], [x + 0.01, GROUND + h * 0.5, z], [x, GROUND + h, z + 0.01]], 0.015, 5);
  b.move(x, GROUND + h, z + 0.01, () => b.pitch(0.55, () => {
    for (let k = 0; k < 5; k++) b.turn((k / 5) * TAU, () => b.pitch(1.25, () => frond(b, [[0, r * 0.12, 0], [r * 0.62, r * 0.5, 0], [r, r * 0.2, 0.02 * r]], [deep(color, 0.08), color], -0.2)));
    stuff(b, heart, 0).move(0, r * 0.16, 0, () => b.ball(r * 0.36, r * 0.26, r * 0.36, { detail: 0 }));
  }));
}

/** L'île est paisible : un pommier bien rond, son eau, ses fleurs. */
const calm = (): MeshData => {
  const b = new Builder(2101);
  land(b, 0, 0.98, () => {
    isle(b, '#86c645', { lip: '#a4d957' });
    pool(b, 0.16, -0.2, 0.21, 0.145, '#34a9e0', '#f0dca0');
    b.move(-0.1, GROUND - 0.01, -0.12, () => {
      stuff(b, '#9a6238').tube([[0, -0.02, 0], [0.012, 0.08, 0], [-0.008, 0.2, 0], [0, 0.32, 0]], [0.09, 0.06, 0.05, 0.055], 8);
      for (const a of [-1.2, 0.5, 2.4]) b.tube([[Math.sin(a) * 0.03, 0.07, Math.cos(a) * 0.03], [Math.sin(a) * 0.14, 0.005, Math.cos(a) * 0.14]], [0.036, 0.016], 5);
      const [y, r] = [0.49, 0.285];
      foliage(b, 0, y, 0, r, 130, 0.125, '#4f9f38', '#b9e65a', 0.92);
      for (const [a, up] of [[-0.8, 0.02], [-0.3, 0.46], [0.1, -0.16], [0.52, 0.28], [1.0, -0.1], [-0.42, -0.5], [0.75, 0.72], [-1.3, 0.4]]) {
        const f = Math.sqrt(1 - up * up) * r * 1.03;
        bead(b, Math.sin(a) * f, y + up * r * 0.95, Math.cos(a) * f, 0.042, '#e8321f');
      }
    });
    flower(b, -0.27, 0.22, 0.13, 0.082, '#ffffff', '#ffc62e');
    flower(b, -0.12, 0.33, 0.09, 0.068, '#ff8fb4', '#ffe27a');
    for (const [x, z] of [[-0.37, 0.08], [0.37, -0.1], [0.04, 0.39]]) tuft(b, x, GROUND, z);
    stone(b, 0.35, GROUND + 0.02, 0.04, 0.05, '#d3d0c6', 0);
  });
  return still(b);
};

/** La mer monte : une grosse vague qui se recourbe au-dessus de la plage. */
const tides = (): MeshData => {
  const b = new Builder(2102);
  land(b, 0.12, 0.94, () => {
    isle(b, '#f5d98f', { lip: '#ffe9ab', soil: ['#a8743f', '#d9a55e'], drip: 0.02 });
    // La mer, qui a déjà pris la moitié du sable.
    const sea: Line = [[-0.06, -0.44], [0.16, -0.43], [0.34, -0.31], [0.45, -0.12], [0.46, 0.1], [0.36, 0.3], [0.18, 0.43], [-0.04, 0.45], [-0.2, 0.41], [-0.13, 0.24], [-0.17, 0.04], [-0.1, -0.16], [-0.15, -0.32]];
    lay(b, sea, GROUND + 0.005, 0.07, '#2f9fe0', { by: 0.02, edge: '#8fe0f4', side: '#1d6fc0', glow: 1 });
    // Le profil de la vague, le creux vers la gauche.
    const line: Line = [[-0.16, 0.17], [0.44, 0.17], [0.43, 0.3], [0.38, 0.48], [0.29, 0.65], [0.17, 0.8], [0.02, 0.89], [-0.14, 0.9], [-0.27, 0.83], [-0.35, 0.7], [-0.355, 0.57], [-0.3, 0.63], [-0.22, 0.68], [-0.13, 0.67], [-0.06, 0.6], [-0.03, 0.49], [-0.045, 0.37], [-0.09, 0.26]];
    const skin = ['#1d6fc0', '#1d6fc0', '#1f78c8', '#2486d4', '#2f9ade', '#46b4e8', '#6fcdf0', '#a8e6f6', '#d6f5fb', '#ffffff', '#ffffff', '#c9f2f8', '#8fe0ee', '#62cbe8', '#46b8e4', '#38a8e0', '#3fb0e2', '#8fe0ee'];
    const rows = [-0.37, -0.32, -0.16, 0, 0.16, 0.3, 0.345].map((z, j): Vec3[] => {
      const t = z / 0.37;
      const s = (1 - 0.3 * t * t) * (j === 0 || j === 6 ? 0.965 : 1);
      return line.map(([x, y]): Vec3 => [(x - 0.1) * (0.45 + 0.55 * s) + 0.1 + t * t * 0.04, 0.16 + (y - 0.16) * s, z]);
    });
    for (let j = 1; j < rows.length; j++) {
      line.forEach((_, k) => {
        const m = (k + 1) % line.length;
        stuff(b, skin[k], 0.03, k > 7 && k < 11 ? 0 : 1).face([rows[j - 1][k], rows[j - 1][m], rows[j][m], rows[j][k]]);
      });
    }
    const last = rows[rows.length - 1];
    const face = last.map(([x, y]): Point => [x, y]);
    paint(b, face, last[0][2], '#2f98de', { glow: 1 });
    for (const t of ears(face)) stuff(b, '#1d6fc0').face(t.map((k) => rows[0][k]).reverse());
    // Des filets clairs qui suivent le mouvement.
    const z = last[0][2] + 0.004;
    const pull = ([x, y]: Point): Point => [(x - 0.1) * 0.86 + 0.13, 0.16 + (y - 0.16) * 0.72];
    stroke(b, ([[0.3, 0.2], [0.27, 0.42], [0.18, 0.6], [0.04, 0.73], [-0.1, 0.79], [-0.22, 0.77]] as Line).map(pull), [0.012, 0.035, 0.04, 0.04, 0.036, 0.012], z, '#8fe0f4');
    stroke(b, ([[0.1, 0.2], [0.11, 0.38], [0.07, 0.55], [-0.02, 0.68], [-0.12, 0.74]] as Line).map(pull), [0.01, 0.03, 0.034, 0.03, 0.01], z, '#c9f4fb');
    // L'écume : sur la crête, puis là où l'eau lèche le sable.
    for (let j = 0; j < 8; j++) {
      const zz = lerp(-0.31, 0.33, j / 7);
      const s = 1 - 0.3 * (zz / 0.37) ** 2;
      const r = 0.062 + 0.022 * Math.sin(j * 2.1);
      stuff(b, '#eef7ff', 0.01).move((-0.31 - 0.1) * (0.45 + 0.55 * s) + 0.1, 0.16 + (0.76 + 0.02 * Math.sin(j * 1.7) - 0.16) * s, zz, () => b.ball(r, r * 0.95, r, { detail: 1, under: 0.9 }));
      if (j % 2) stuff(b, '#eefbff', 0.01).move((-0.2 - 0.1) * (0.45 + 0.55 * s) + 0.1, 0.16 + (0.9 - 0.16) * s, zz, () => b.ball(r * 0.8, r * 0.62, r, { detail: 1 }));
    }
    for (const [x, zz, r] of [[-0.17, 0.4, 0.05], [-0.14, 0.27, 0.055], [-0.18, 0.12, 0.05], [-0.13, -0.02, 0.05], [-0.15, -0.16, 0.045], [-0.05, 0.43, 0.045]]) stuff(b, '#eef7ff', 0.01).move(x, GROUND + 0.035, zz, () => b.lathe([[r * 1.2, -r * 0.5], [r * 1.15, 0], [r * 0.7, r * 0.45], [0, r * 0.6]], 9));
    // Quelques gouttes, une étoile de mer, un coquillage.
    for (const [x, y, r] of [[-0.44, 0.8, 0.03], [-0.38, 0.93, 0.024], [-0.47, 0.62, 0.02]]) bead(b, x, y, 0.1, r, '#dff7ff');
    const star = Array.from({ length: 10 }, (_, k): Point => { const a = 0.4 + (k / 10) * TAU; const r = k % 2 ? 0.032 : 0.085; return [-0.31 + Math.cos(a) * r, -0.16 + Math.sin(a) * r]; });
    lay(b, star, GROUND + 0.016, 0.035, '#f2662f', { by: 0.012, edge: '#ffa46a' });
    stuff(b, '#fff4e6').move(-0.35, GROUND + 0.015, -0.06, () => b.ball(0.045, 0.03, 0.04, { detail: 0 }));
  });
  return still(b, 0.3);
};

/** Un petit toit à deux pans, faîtière le long de x : lés de chaume ou de tuiles, rang par rang. */
function gable(b: Builder, long: number, half: number, rise: number, rows: number, cols: number, pick: (row: number, col: number, side: number) => string | undefined): void {
  const slope = Math.hypot(half, rise);
  for (const s of [1, -1]) {
    facing(b, [0, rise, 0], [s, 0, 0], [0, -rise, s * half], () => {
      const [w, d] = [long / cols, (slope * 1.08) / rows];
      for (let i = 0; i < rows; i++) {
        for (let k = 0; k < cols; k++) {
          const color = pick(i, k, s);
          if (!color) continue;
          const [x0, x1, z0, z1] = [-long / 2 + k * w, -long / 2 + (k + 1) * w - w * 0.07, i * d - 0.004, (i + 1) * d + 0.004];
          const [lo, hi] = [0.018, 0.044];
          stuff(b, color, 0.06);
          const c = hue(b, color, 0.07);
          b.face([[x0, hi, z1], [x1, hi, z1], [x1, lo, z0], [x0, lo, z0]], 1, c);
          b.face([[x0, 0, z1], [x1, 0, z1], [x1, hi, z1], [x0, hi, z1]], 0.8);
          if (k === 0 || !pick(i, k - 1, s)) b.face([[x0, 0, z0], [x0, 0, z1], [x0, hi, z1], [x0, lo, z0]], 0.86);
          if (k === cols - 1 || !pick(i, k + 1, s)) b.face([[x1, 0, z1], [x1, 0, z0], [x1, lo, z0], [x1, hi, z1]], 0.86);
        }
      }
    });
  }
}

/** La forêt envahit tout : de grands troncs enjambent une vieille cabane et l'avalent. */
const wild = (): MeshData => {
  const b = new Builder(2103);
  land(b, 0, 0.94, () => {
    isle(b, '#3f7d36', { lip: '#5f9f42', soil: ['#6f4a30', '#94663f'] });
    // La cabane, de guingois.
    b.move(0.03, GROUND - 0.02, 0.14, () => b.turn(-0.42, () => b.roll(-0.12, () => {
      stuff(b, '#f6e2b6', 0.02).box(0.35, 0.24, 0.25, { bevel: 0.012 });
      for (const x of [-0.16, 0.16]) b.move(x, 0, 0.128, () => stuff(b, '#9a6238').box(0.034, 0.24, 0.02, { bevel: 0 }));
      paint(b, [[-0.06, 0.0], [0.06, 0.0], [0.06, 0.13], [0.035, 0.17], [-0.035, 0.17], [-0.06, 0.13]], 0.129, SOOT);
      for (const x of [-1, 1]) stuff(b, '#f6e2b6', 0.02).face(x < 0 ? [[-0.175, 0.24, -0.125], [-0.175, 0.24, 0.125], [-0.175, 0.37, 0]] : [[0.175, 0.24, 0.125], [0.175, 0.24, -0.125], [0.175, 0.37, 0]]);
      b.move(0, 0.225, 0, () => gable(b, 0.44, 0.18, 0.165, 3, 5, (r, c) => ['#f2c45e', '#e0a944', '#f8d57e'][(r + c) % 3]));
      foliage(b, 0.13, 0.35, 0.05, 0.075, 12, 0.075, '#2f7a34', '#8fd048', 0.6);
      foliage(b, -0.04, 0.29, 0.14, 0.05, 9, 0.065, '#2f7a34', '#8fd048', 0.6);
    })));
    // Les troncs : derrière, à gauche, à droite.
    const bark = '#8f5d3a';
    const trunk = (path: Path, r: readonly number[], color = bark): void => void stuff(b, color, 0.04).tube(path, r, 8);
    trunk([[-0.32, 0.12, 0.04], [-0.3, 0.27, 0.02], [-0.25, 0.44, -0.02], [-0.27, 0.62, -0.04]], [0.13, 0.085, 0.074, 0.08]);
    trunk([[0.33, 0.12, -0.03], [0.31, 0.29, -0.03], [0.27, 0.46, -0.05], [0.28, 0.62, -0.06]], [0.125, 0.082, 0.07, 0.075], '#80543a');
    trunk([[0.02, 0.12, -0.27], [0.0, 0.4, -0.26], [0.03, 0.7, -0.2]], [0.12, 0.09, 0.085], '#6f482e');
    // Les racines passent par-dessus le toit et reprennent terre devant.
    const root = (path: Path, r: number): void => { const way = smooth(path, 2); stuff(b, pale(bark, 0.12), 0.03).tube(way, way.map((_, k) => r * (1 - (k / way.length) * 0.55)), 7); };
    root([[-0.27, 0.4, 0.02], [-0.18, 0.53, 0.12], [-0.12, 0.47, 0.25], [-0.17, 0.29, 0.33], [-0.21, 0.13, 0.4]], 0.062);
    root([[0.28, 0.4, -0.02], [0.2, 0.54, 0.08], [0.19, 0.46, 0.22], [0.25, 0.28, 0.29], [0.27, 0.13, 0.35]], 0.058);
    for (const [x, z, u, w] of [[-0.33, 0.08, -0.38, 0.23], [-0.38, 0.0, -0.45, -0.06], [0.36, 0.0, 0.44, 0.09]]) root([[x, 0.27, z], [lerp(x, u, 0.6), 0.19, lerp(z, w, 0.6)], [u, 0.13, w]], 0.05);
    // La voûte des feuilles, d'un seul tenant.
    const [low, high] = ['#16532e', '#4f9f38'];
    foliage(b, 0.02, 0.86, -0.2, 0.25, 52, 0.155, low, high, 0.8);
    foliage(b, -0.29, 0.72, -0.03, 0.225, 46, 0.15, low, high, 0.8);
    foliage(b, 0.3, 0.71, -0.06, 0.22, 46, 0.15, low, '#458f36', 0.8);
    foliage(b, 0.02, 0.71, 0.07, 0.17, 30, 0.14, low, '#64b440', 0.75);
    // Les lianes, et leurs feuilles.
    for (const [x, z, y0, y1] of [[-0.42, 0.1, 0.66, 0.34], [0.42, 0.06, 0.64, 0.33], [-0.02, 0.24, 0.62, 0.44]]) {
      stuff(b, '#5fa03a').tube([[x, y0, z], [x + 0.02, (y0 + y1) / 2, z + 0.02], [x, y1, z + 0.02]], 0.017, 4);
      for (let k = 0; k < 4; k++) b.move(x, lerp(y0, y1, (k + 0.7) / 4), z + 0.02, () => b.roll(Math.PI + (k % 2 ? 0.8 : -0.8), () => leaf(b, 0.1, 0.075, k % 2 ? '#a6dc4c' : '#7fc43e', 0.02)));
    }
    foliage(b, 0.03, GROUND + 0.01, 0.4, 0.055, 9, 0.07, '#2f7a34', '#8fd048', 0.7);
    foliage(b, 0.4, GROUND + 0.01, 0.2, 0.05, 8, 0.065, '#2f7a34', '#8fd048', 0.7);
  });
  return still(b);
};

/** Un sapin : des étages dentelés ; `snow` pose sur chacun son manteau. */
function fir(b: Builder, h: number, r: number, tiers: number, low: string, high: string, snow = false): void {
  stuff(b, '#8a5a38').tube([[0, -0.03, 0], [0, h * 0.22, 0]], [r * 0.24, r * 0.17], 7);
  const skirt = (y: number, rad: number, tall: number, n: number, color: string, spin: number, droop: number): void => {
    const at = (s: number): Vec3 => { const a = spin + (s / (n * 2)) * TAU; const q = s % 2 ? rad * 0.76 : rad; return [Math.sin(a) * q, s % 2 ? y + droop : y, Math.cos(a) * q]; };
    for (let s = 0; s < n * 2; s++) {
      stuff(b, color, 0.05).face([at(s), at(s + 1), [0, y + tall, 0]]);
      stuff(b, deep(color, 0.35)).face([at(s + 1), at(s), [0, y + droop * 1.5, 0]]);
    }
  };
  for (let k = 0; k < tiers; k++) {
    const f = k / tiers;
    const [y, rad, tall] = [h * (0.17 + f * 0.7), r * (1 - f * 0.72), h * (0.42 - f * 0.12)];
    skirt(y, rad, tall, 8, mix(low, high, f), k * 0.55, h * 0.045);
    if (snow) skirt(y + h * 0.05, rad * 0.86, tall * 0.98, 7, SNOW, k * 0.55 + 0.3, h * 0.05);
  }
}

/** La brume revient : un rocher et un sapin n'en dépassent plus qu'à moitié. */
const mist = (): MeshData => {
  const b = new Builder(2104);
  land(b, 0, 0.98, () => {
    isle(b, '#6f9a78', { lip: '#93b896', soil: ['#6d6470', '#8f8590'] });
    b.move(-0.18, GROUND - 0.03, -0.04, () => b.roll(0.06, () => {
      hewn(b, [[0.22, 0, ''], [0.21, 0.24, '#676b8c'], [0.17, 0.48, '#787d9e'], [0.1, 0.66, '#9296b4'], [0, 0.7, '#b4b8d0']], 9, { rough: 0.12, vary: 0.07, squash: 0.85 });
    }));
    b.move(0.21, GROUND, -0.12, () => fir(b, 0.8, 0.25, 4, '#1f6457', '#3f9078'));
    // Les bancs : de longs coussins couchés, bossus dessus, plus bleus au fond.
    const bank = (x: number, y: number, z: number, long: number, r: number, color: string, yaw = 0, bumps: readonly Point[] = []): void => void b.move(x, y, z, () => b.turn(yaw, () => b.size(1, 0.78, 0.95, () => {
      stuff(b, color, 0.006).roll(-Math.PI / 2, () => b.lathe([[0, -long - r], [r * 0.6, -long - r * 0.8], [r * 0.92, -long - r * 0.4], [r, -long], [r, long], [r * 0.92, long + r * 0.4], [r * 0.6, long + r * 0.8], [0, long + r]], 10));
      for (const [at, q] of bumps) b.move(at, r * 0.62, 0, () => b.ball(q, q * 0.92, q, { detail: 1 }));
    })));
    const [white, mid, back] = ['#dfe9fc', '#c6d5f1', '#a6b9e0'];
    bank(0.02, 0.24, -0.33, 0.24, 0.1, back, 0, [[-0.1, 0.1], [0.14, 0.085]]);
    bank(-0.38, 0.22, 0.03, 0.05, 0.11, mid, 1.2);
    bank(0.38, 0.22, 0.03, 0.05, 0.11, mid, -1.2);
    bank(-0.17, 0.235, 0.22, 0.12, 0.12, mid, -0.12, [[-0.06, 0.115], [0.09, 0.09]]);
    bank(0.2, 0.225, 0.24, 0.11, 0.115, white, 0.15, [[0.02, 0.105]]);
    bank(-0.02, 0.17, 0.38, 0.16, 0.095, white, 0, [[-0.1, 0.085], [0.07, 0.095]]);
    bank(-0.25, 0.5, 0.13, 0.12, 0.075, white, -0.08, [[-0.05, 0.075], [0.06, 0.09]]);
    bank(0.24, 0.66, 0.03, 0.11, 0.068, white, 0.08, [[-0.04, 0.082], [0.07, 0.062]]);
  });
  return still(b, 0.2);
};

/** Le volcan crache : un cône noir, sa lave, son panache. */
const fire = (): MeshData => {
  const b = new Builder(2105);
  land(b, 0, 0.92, () => {
    isle(b, '#d8b487', { lip: '#f0d2a0', soil: ['#7d5040', '#a86c4c'] });
    const slope: ReadonlyArray<readonly [number, number]> = [[0.39, 0.15], [0.31, 0.27], [0.225, 0.42], [0.155, 0.57], [0.125, 0.66]];
    const radius = (y: number): number => {
      const k = Math.max(1, slope.findIndex(([, h]) => h >= y));
      const [[r0, y0], [r1, y1]] = [slope[k - 1], slope[k]];
      return lerp(r0, r1, (y - y0) / (y1 - y0));
    };
    b.move(0, 0, -0.03, () => {
      hewn(b, [[0.39, 0.15, ''], [0.31, 0.27, '#5b4c56'], [0.225, 0.42, '#4b3f4a'], [0.155, 0.57, '#54464f'], [0.125, 0.66, '#7d6a70'], [0.095, 0.65, '#a08a88'], [0.07, 0.6, '#ff6a1a']], 13, { rough: 0.05, vary: 0.12 });
      stuff(b, '#ffb52e', 0, 2).move(0, 0.625, 0, () => b.lathe([[0.088, 0], [0, 0.012]], 11));
      // Les coulées, un cœur plus clair sur un bord rouge ; elles s'étalent au pied.
      const flow = (a: number, low: number, w: number, bend: number): void => {
        for (const [f, lift, color] of [[1, 0.016, '#f0410c'], [0.5, 0.03, '#ffc238']] as const) {
          const n = 7;
          const at = (k: number, s: number): Vec3 => {
            const y = lerp(0.665, low, k / n);
            const r = radius(Math.min(0.66, y)) + lift + (k === 0 ? -0.02 : 0);
            const half = (w * f * (0.62 + 0.24 * Math.sin(k * 1.9 + a) + (k / n) * 0.75)) / r / 2;
            const t = a + bend * Math.sin((k / n) * 3) + s * half;
            return [Math.sin(t) * r, y + lift * 0.5, Math.cos(t) * r];
          };
          stuff(b, color, 0.02, 2);
          for (let k = 0; k < n; k++) b.face([at(k + 1, -1), at(k + 1, 0), at(k, 0), at(k, -1)]).face([at(k + 1, 0), at(k + 1, 1), at(k, 1), at(k, 0)]);
        }
      };
      flow(0.12, 0.17, 0.13, 0.2);
      flow(-0.95, 0.24, 0.1, -0.18);
      flow(1.2, 0.36, 0.085, 0.15);
    });
    // Le lac de lave, devant.
    lay(b, blot(b, 0.1, -0.35, 0.13, 0.062, 11, 0.08), GROUND + 0.004, 0.03, '#ff8a1e', { by: 0.012, edge: '#f0410c', side: '#c8300a', glow: 2 });
    // Le panache, rougi par-dessous.
    puffs(b, [[0.0, 0.73, -0.03, 0.085, '#ffb98a'], [0.03, 0.83, -0.04, 0.115, '#f3d6c8'], [-0.07, 0.9, -0.05, 0.1, '#dcd3d8'], [0.13, 0.92, -0.06, 0.13, '#dedbe4'], [0.02, 1.0, -0.06, 0.135, '#e6e8f4'], [0.2, 1.03, -0.08, 0.1, '#d9dbe8'], [-0.12, 1.0, -0.07, 0.075, '#d9dbe8']]);
    for (const [x, y, r] of [[-0.2, 0.78, 0.03], [-0.27, 0.64, 0.024], [0.24, 0.74, 0.028], [0.31, 0.6, 0.022]]) bead(b, x, y, 0.06, r * 1.15, '#ff7a1c', 3);
    for (const [x, z, r] of [[-0.33, 0.24, 0.05], [0.36, 0.17, 0.045], [-0.22, 0.34, 0.034]]) stone(b, x, GROUND + 0.015, z, r, '#6a5a62');
  });
  return still(b, 0.35);
};

/** L'hiver est long : le sapin ploie, et un bonhomme de neige attend. */
const long = (): MeshData => {
  const b = new Builder(2106);
  land(b, 0, 0.94, () => {
    isle(b, SNOW, { lip: '#eef6ff', soil: ['#8a6a5c', '#b08a72'], drip: 0.03 });
    b.move(-0.13, GROUND, -0.12, () => fir(b, 0.8, 0.31, 4, '#1f6b4c', '#3f9a62', true));
    // Les glaçons, sous le bord.
    for (let k = 0; k < 9; k++) {
      const a = -1.35 + k * 0.335;
      b.move(Math.sin(a) * 0.452, 0.1, Math.cos(a) * 0.452, () => b.pitch(Math.PI, () => stuff(b, '#b9e8fb', 0.03, 1).lathe([[0.026, 0], [0.016, 0.04], [0, k % 2 ? 0.075 : 0.105]], 5, { smooth: false })));
    }
    // La congère.
    for (const [x, z, r, h] of [[0.33, -0.12, 0.13, 0.09], [-0.32, 0.2, 0.12, 0.07], [0.02, 0.36, 0.09, 0.04]]) stuff(b, SNOW, 0.01).move(x, GROUND, z, () => b.ball(r, h, r * 0.9, { detail: 1 }));
    b.move(0.19, GROUND - 0.01, 0.15, () => b.turn(0.05, () => {
      stuff(b, '#eaf3ff', 0).move(0, 0.115, 0, () => b.ball(0.15, 0.135, 0.145, { detail: 2 }));
      b.move(0, 0.315, 0, () => b.ball(0.108, 0.1, 0.105, { detail: 2 }));
      // L'écharpe, la carotte, deux yeux de charbon, un bonnet.
      stuff(b, '#d8322a').move(0, 0.235, 0, () => b.lathe([[0.085, -0.022], [0.12, -0.012], [0.12, 0.016], [0.085, 0.028]], 11));
      b.move(-0.06, 0.225, 0.105, () => b.roll(-0.15, () => b.pitch(-0.14, () => plate(b, [[-0.03, -0.14], [0.03, -0.14], [0.028, 0], [-0.028, 0]], 0.028, '#d8322a', { by: 0.008 }))));
      upright(b, [0, 0.31, 0.095], [-0.03, 0.3, 0.3], () => stuff(b, '#ff8a24').lathe([[0.03, 0], [0, 0.15]], 6));
      const coal = (x: number, y: number, z: number): Builder => stuff(b, '#2a2428', 0).move(x, y, z, () => b.ball(0.02, 0.02, 0.014, { detail: 1 }));
      for (const s of [-1, 1]) coal(s * 0.042, 0.35, 0.094);
      for (const y of [0.09, 0.16]) coal(0.005, y, 0.142);
      b.move(0, 0.385, -0.01, () => b.roll(-0.16, () => {
        stuff(b, '#2c7fc4').lathe([[0.1, 0], [0.085, 0.07], [0, 0.13]], 11);
        stuff(b, '#ffffff').lathe([[0.09, -0.02], [0.112, -0.008], [0.112, 0.02], [0.09, 0.032]], 11);
        bead(b, 0, 0.135, 0, 0.036, '#ffffff');
      }));
      for (const s of [-1, 1]) stuff(b, '#7a4e30').tube([[s * 0.12, 0.16, 0.02], [s * 0.21, 0.24, 0.04], [s * 0.25, 0.32, 0.05]], [0.017, 0.016, 0.012], 5);
    }));
  });
  return still(b, 0.35);
};

/** Un perce-neige : la tige se courbe, trois pétales pendent en clochette. */
function snowdrop(b: Builder, x: number, z: number, s: number, lean: number): void {
  b.move(x, GROUND - 0.01, z, () => b.turn(lean, () => b.size(s, s, s, () => {
    const green = '#5fae3c';
    stuff(b, green).tube(smooth([[0, 0, 0], [-0.035, 0.32, 0], [0.01, 0.56, 0], [0.11, 0.67, 0], [0.21, 0.61, 0]], 2), 0.021, 5);
    b.move(0.21, 0.63, 0, () => b.roll(0.16, () => {
      stuff(b, '#8fd048').move(0, -0.02, 0, () => b.ball(0.042, 0.05, 0.042, { detail: 0 }));
      stuff(b, '#d9f2b0').lathe([[0, -0.2], [0.055, -0.19], [0.05, -0.08], [0.03, -0.04]], 7);
      for (let k = 0; k < 3; k++) b.turn(0.5 + (k / 3) * TAU, () => b.move(0, -0.035, 0.02, () => b.pitch(Math.PI - 0.42, () => frond(b, [[0, 0.02, 0], [0.12, 0.078, -0.02], [0.21, 0.06, 0], [0.265, 0, 0.03]], ['#dcebff', '#e9f3ff', '#f2f8ff'], -0.35))));
    }));
    for (const [a, h] of [[0.7, 0.34], [-2.3, 0.4], [2.6, 0.27]]) b.turn(a, () => b.pitch(0.3, () => frond(b, [[0, 0.026, 0], [h * 0.5, 0.036, 0], [h, 0, 0.06]], ['#3f8f3a', '#74bd44'])));
  })));
}

/** Le printemps revient : la neige recule, les perce-neige sonnent, la branche bourgeonne. */
const spring = (): MeshData => {
  const b = new Builder(2107);
  land(b, 0, 0.98, () => {
    isle(b, '#7cc544', { lip: '#a2de58' });
    // Ce qui reste de neige, et l'eau qui s'en va.
    lay(b, soft([[-0.4, 0.02], [-0.22, -0.1], [-0.05, -0.02], [0.02, 0.12], [0.2, 0.16], [0.22, 0.34], [0.04, 0.42], [-0.18, 0.39], [-0.36, 0.24]]), GROUND + 0.02, 0.07, SNOW, { by: 0.03, edge: '#f2f8ff', side: '#b8d6f2' });
    stuff(b, SNOW, 0.01).move(-0.12, GROUND + 0.05, -0.22, () => b.ball(0.2, 0.09, 0.13, { detail: 1 }));
    b.move(0, GROUND + 0.012, 0, () => b.pitch(-Math.PI / 2, () => {
      stroke(b, [[-0.03, 0.02], [0.05, -0.08], [0.02, -0.2], [0.12, -0.3], [0.15, -0.43]], [0.05, 0.075, 0.07, 0.085, 0.075], 0.0, '#4ab8ea', 1);
      stroke(b, [[0.03, -0.08], [0.01, -0.2], [0.1, -0.3], [0.13, -0.4]], [0.008, 0.02, 0.022, 0.008], 0.004, '#e4f8ff');
    }));
    // La branche, ses bourgeons et ses premières fleurs.
    const twig = (path: Path, r: readonly number[]): Builder => stuff(b, '#8f5d3a').tube(path, r, 6);
    b.move(0.27, GROUND, -0.16, () => b.size(0.88, 0.88, 0.88, () => {
      twig([[0, -0.02, 0], [0.02, 0.2, 0], [-0.03, 0.42, 0], [0.04, 0.64, 0]], [0.05, 0.036, 0.03, 0.016]);
      twig([[0.02, 0.22, 0], [0.12, 0.36, 0.03], [0.15, 0.5, 0.03]], [0.028, 0.024, 0.014]);
      twig([[-0.03, 0.4, 0], [-0.11, 0.52, 0.02], [-0.12, 0.62, 0.02]], [0.026, 0.02, 0.013]);
      for (const [x, y, z, r] of [[0.05, 0.67, 0, 0.07], [0.155, 0.53, 0.03, 0.066], [-0.12, 0.65, 0.02, 0.06], [0.09, 0.35, 0.06, 0.048], [0.0, 0.47, 0.05, 0.05]]) {
        for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + x * 9; bead(b, x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, z, r * 0.68, k % 2 ? '#ff8db6' : '#ffb0cd', 0, 6); }
        bead(b, x, y, z + r * 0.5, r * 0.4, '#ffe07a', 0, 5);
      }
      for (const [x, y, a] of [[0.05, 0.3, -1.1], [-0.05, 0.36, 1.1], [0.17, 0.42, -1.3]]) b.move(x, y, 0.02, () => b.roll(a, () => leaf(b, 0.1, 0.07, '#a4e050', 0.02)));
    }));
    snowdrop(b, -0.27, 0.12, 1.12, 0.12);
    snowdrop(b, -0.06, 0.29, 0.74, -0.35);
    snowdrop(b, -0.33, 0.22, 0.6, 2.75);
    for (const [x, z] of [[0.3, 0.17], [0.38, 0.02]]) tuft(b, x, GROUND, z);
  });
  return still(b, 0.38);
};

// ------------------------------------------------------- les nouvelles

/** On nous attaque : la cloche part de côté, son battant la frappe. */
const bell = (): MeshData => {
  const b = new Builder(2108);
  front(b, -0.26, () => {
    const [post, brace] = ['#ad7046', '#965c38'];
    for (const s of [-1, 1]) {
      b.move(s * 0.43, 0, 0, () => stuff(b, brace).box(0.13, 0.075, 0.42, { bevel: 0.016 }));
      b.move(s * 0.43, 0.06, 0, () => stuff(b, post).box(0.09, 0.84, 0.095, { bevel: 0.014 }));
      beam(b, [s * 0.41, 0.64, 0], [s * 0.27, 0.84, 0], 0.05, 0.06, brace);
      for (const z of [-1, 1]) beam(b, [s * 0.43, 0.06, z * 0.17], [s * 0.43, 0.34, z * 0.03], 0.05, 0.05, brace, 0);
      b.move(s * 0.43, 0.78, 0, () => wrap(b, 0, 0.066, 2, 0.032));
    }
    b.move(0, 0.85, 0, () => stuff(b, '#c58a58').box(1.02, 0.1, 0.12, { bevel: 0.018 }));
    // Le joug, la cloche, le battant.
    b.move(-0.03, 0.83, 0.0, () => b.roll(0.4, () => {
      stuff(b, '#6b3f26').move(0, -0.02, 0, () => b.box(0.17, 0.075, 0.15, { bevel: 0.014, middle: true }));
      const [dark, light] = ['#eba62c', '#ffdc7a'];
      stuff(b, '#7a4a12', 0).lathe([[0, -0.52], [0.215, -0.53]], 18);
      stuff(b, light, 0, 1).lathe([[0.215, -0.53], [0.25, -0.52], [0.246, -0.475], [0.205, -0.43]], 18);
      stuff(b, dark, 0, 1).lathe([[0.205, -0.43], [0.172, -0.33], [0.16, -0.24]], 18);
      stuff(b, light, 0, 1).lathe([[0.16, -0.24], [0.172, -0.23], [0.168, -0.2], [0.154, -0.19]], 18);
      stuff(b, dark, 0, 1).lathe([[0.154, -0.19], [0.135, -0.11], [0.085, -0.065], [0, -0.055]], 18);
      bead(b, -0.1, -0.56, 0.02, 0.066, '#9aa6b2', 1, 11);
    }));
    // La corde, tirée d'un coup sec.
    stuff(b, CORD).tube(smooth([[0.08, 0.33, 0.06], [0.03, 0.2, 0.12], [-0.09, 0.1, 0.16], [-0.12, 0.022, 0.2], [-0.02, 0.022, 0.27], [0.1, 0.022, 0.25]], 2), 0.021, 6);
    bead(b, 0.13, 0.035, 0.25, 0.042, '#e8c98a');
  });
  return still(b);
};

/** Un bâtiment est perdu : le toit gît sur ses murs. */
const fallen = (): MeshData => {
  const b = new Builder(2109);
  front(b, 0, () => {
    stuff(b, '#b39878', 0.03).lathe([[0.5, 0], [0.46, 0.035], [0.3, 0.06], [0, 0.07]], 19, { rough: 0.05, smooth: false });
    const [wall, wood] = ['#f6e3ba', '#c98a50'];
    // Ce qui tient encore du mur.
    b.move(0.2, 0.03, -0.27, () => b.turn(-0.12, () => plate(b, [[-0.2, 0], [0.18, 0], [0.18, 0.72], [0.1, 0.76], [0.06, 0.63], [-0.02, 0.67], [-0.08, 0.5], [-0.2, 0.44]], 0.1, wall, { by: 0.022 })));
    // Le toit, d'une pièce, un bout dans la terre, l'autre crevé.
    const kiln = ['#e8683a', '#de5f34', '#f07544'];
    const [w, half, rise] = [0.66, 0.3, 0.33];
    b.move(-0.02, 0.2, 0.04, () => b.turn(0.86, () => b.roll(0.17, () => b.pitch(0.05, () => {
      const cut = [5, 4, 5, 4];
      gable(b, w, half, rise, 4, 6, (r, c, s) => (s > 0 && (c >= cut[r] || (r === 1 && c === 2)) ? undefined : kiln[(r * 2 + c) % 3]));
      for (const s of [1, -1]) facing(b, [0, rise, 0], [s, 0, 0], [0, -rise, s * half], () => {
        stuff(b, '#4a2e20').face([[-w * 0.48, 0, 0.45], [w * 0.2, 0, 0.45], [w * 0.2, 0, 0.01], [-w * 0.48, 0, 0.01]]);
        if (s > 0) for (const x of [0.26, 0.44]) b.move(x * w, -0.012, 0.23, () => stuff(b, '#e0a868').box(0.04, 0.036, 0.5, { bevel: 0, middle: true }));
      });
      // Le pignon, ses poutres, sa fenêtre noire.
      const x = -w / 2 + 0.03;
      stuff(b, wall, 0).face([[x, -0.16, -half * 0.86], [x, -0.16, half * 0.86], [x, 0.03, half * 0.86], [x, rise - 0.015, 0], [x, 0.03, -half * 0.86]]);
      const pane = circle(0.062, 13, 0, 0.115).map(([z, y]): Vec3 => [x - 0.005, y, z]);
      stuff(b, SOOT, 0).face(pane);
      for (const s of [-1, 1]) beam(b, [x - 0.012, 0.0, s * half * 1.02], [x - 0.012, rise + 0.012, 0], 0.05, 0.05, '#9a5f36', 0);
      beam(b, [x - 0.01, 0.0, -half * 0.95], [x - 0.01, 0.0, half * 0.95], 0.045, 0.045, '#9a5f36', 0);
      // La faîtière, cassée elle aussi.
      for (let k = 0; k < 4; k++) b.move(-w / 2 + 0.06 + k * 0.125, rise + 0.03, 0, () => b.roll(Math.PI / 2, () => stuff(b, '#ff9a62', 0.03).lathe([[0.034, -0.058], [0.05, 0.058]], 8)));
    }))));
    // Les poutres rompues.
    for (const [x, z, lean, back, h, r, color] of [[-0.1, -0.3, 0.2, -0.12, 0.74, 0.054, wood], [0.34, 0.02, -0.75, 0.05, 0.56, 0.05, '#d69a5c'], [0.2, 0.3, -1.12, 0.12, 0.4, 0.046, wood]] as const) {
      b.move(x, 0.05, z, () => b.pitch(back, () => b.roll(lean, () => shard(b, h, r, 0.08, color))));
    }
    for (const [x, z, r] of [[-0.45, 0.02, 0.06], [-0.34, 0.32, 0.075], [-0.12, 0.43, 0.06], [0.12, 0.42, 0.085], [0.3, 0.36, 0.06], [0.47, 0.1, 0.065], [-0.4, -0.18, 0.055]]) stone(b, x, r * 0.62, z, r, ['#d8d2c4', '#bdb6aa'][Math.round(r * 100) % 2], 0);
    // La fumée.
    puffs(b, [[0.16, 0.56, 0.0, 0.06, '#7f7b8c'], [0.21, 0.67, -0.02, 0.085, '#9793a6'], [0.13, 0.79, -0.04, 0.1, '#b0adc0'], [0.24, 0.91, -0.06, 0.12, '#c6c5d6'], [0.09, 0.99, -0.08, 0.095, '#d8d9e8']]);
  });
  return still(b);
};

/** Un peuple est vaincu : la hampe rompue, le drapeau dans la poussière. */
const banner = (): MeshData => {
  const b = new Builder(2110);
  front(b, 0, () => {
    stuff(b, '#b8956c', 0.03).lathe([[0.5, 0], [0.46, 0.03], [0.25, 0.045], [0, 0.05]], 21, { rough: 0.03, smooth: false });
    const wood = '#c98a4e';
    const spikes = (r: number): void => { for (let k = 0; k < 5; k++) b.turn(k * 1.26, () => b.move(0, -0.01, r * 0.5, () => stuff(b, k % 2 ? '#ffe2b0' : HEART).lathe([[r * 0.62, 0], [0, 0.08 + 0.055 * (k % 3)]], 4, { smooth: false }))); };
    // Ce qui tient debout, puis ce qui est tombé.
    const [foot, snap]: [Vec3, Vec3] = [[-0.36, 0.02, -0.2], [-0.29, 0.7, -0.2]];
    stuff(b, wood).tube([foot, along(foot, snap, 0.5), snap], [0.056, 0.05, 0.048], 9);
    upright(b, snap, along(foot, snap, 2), () => spikes(0.052));
    const [head, tip]: [Vec3, Vec3] = [[-0.33, 0.4, -0.08], [0.43, 0.13, -0.1]];
    stuff(b, wood).tube([head, along(head, tip, 0.5), tip], [0.044, 0.042, 0.04], 9);
    upright(b, head, along(tip, head, 2), () => spikes(0.046));
    upright(b, tip, along(head, tip, 2), () => {
      stuff(b, GOLD).lathe([[0.04, -0.03], [0.066, -0.015], [0.066, 0.01], [0.035, 0.025]], 10);
      bead(b, 0, 0.065, 0, 0.066, SHINE, 0, 12);
    });
    for (const f of [0.13, 0.86]) upright(b, along(head, tip, f), tip, () => wrap(b, -0.02, 0.046, 2, 0.028));
    // L'étoffe glisse de la hampe et se répand vers l'avant, en plis.
    const flag: Spot = (u, v) => {
      const p = along(head, tip, 0.13 + u * 0.72);
      const f = Math.min(1, v * 1.25);
      const slide = (1 - f) ** 1.7;
      const fold = Math.sin(u * 11 + v * 2.2) * 0.03 * (0.25 + v) + Math.sin(u * 5 - v * 6) * 0.018 * v;
      const torn = v > 0.99 ? [0.03, -0.07, 0.05, -0.03, -0.09][Math.round(u * 12) % 5] : 0;
      return [p[0] + (u - 0.45) * v * 0.16, 0.085 + (p[1] - 0.05) * slide + fold * (1 - slide), p[2] + 0.03 + v * 0.56 + fold * slide + Math.sin(u * 7) * 0.03 * v + torn];
    };
    // Une bande claire, et le bord en lambeaux.
    sail(b, flag, 12, 8, (i, j) => ((j === 7 && i > 8) || (j === 6 && i > 10) || (j === 7 && i === 4) ? undefined : j === 4 ? '#fff1d6' : 'team'));
    for (const [x, z, r] of [[-0.46, -0.08, 0.06], [-0.24, -0.28, 0.07], [0.42, 0.12, 0.05], [-0.44, 0.2, 0.05]]) stone(b, x, r * 0.65, z, r, '#d5cebf', 0);
  });
  return still(b, 0.35);
};

/** La partie est gardée : le livre des chroniques, refermé sur son fermoir. */
const save = (): MeshData => {
  const b = new Builder(2111);
  front(b, 0, () => {
    const [hide, dark] = ['#b9582e', '#8a3a22'];
    // Une cale de bois le penche vers l'œil.
    b.move(-0.07, 0, -0.1, () => b.turn(-0.34, () => b.move(0, 0.02, 0.36, () => b.pitch(0.42, () => b.move(0, 0, -0.37, () => {
      const [w, d, h] = [0.62, 0.74, 0.2];
      for (const y of [0, h + 0.035]) b.move(0, y, 0, () => stuff(b, hide).box(w, 0.036, d, { bevel: 0.012 }));
      b.move(-0.005, 0.035, 0, () => stuff(b, '#fbeecb').box(w - 0.05, h, d - 0.06, { bevel: 0 }));
      // Les tranches : quelques feuillets.
      for (let k = 0; k < 4; k++) {
        const y = 0.062 + k * 0.045;
        stuff(b, '#d9bd88', 0).move(0, y, d / 2 - 0.029, () => b.box(w - 0.06, 0.012, 0.004, { bevel: 0 }));
        b.move(w / 2 - 0.029, y, 0, () => b.box(0.004, 0.012, d - 0.07, { bevel: 0 }));
      }
      stuff(b, dark).move(-w / 2 + 0.005, h / 2 + 0.035, 0, () => b.box(0.05, h + 0.07, d, { bevel: 0.02, middle: true }));
      // Le plat : un cadre, un cabochon, des coins d'or.
      b.move(0.015, h + 0.072, 0, () => b.pitch(-Math.PI / 2, () => {
        const box = (x: number, y: number): Line => [[-x, -y], [x, -y], [x, y], [-x, y]];
        paint(b, box(w / 2 - 0.06, d / 2 - 0.05), 0.001, GOLD);
        paint(b, box(w / 2 - 0.08, d / 2 - 0.07), 0.003, dark);
        plate(b, soft([[0, -0.15], [0.12, 0], [0, 0.15], [-0.12, 0]], 2), 0.03, GOLD, { by: 0.012, edge: SHINE, back: false });
        stuff(b, '#36b6d8', 0, 1).move(0, 0, 0.015, () => b.ball(0.052, 0.06, 0.034, { detail: 1 }));
        for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const corner: Line = [[x * (w / 2 - 0.012), y * (d / 2)], [x * (w / 2 - 0.15), y * (d / 2)], [x * (w / 2 - 0.012), y * (d / 2 - 0.14)]];
          plate(b, x * y > 0 ? corner : [...corner].reverse(), 0.03, GOLD, { by: 0.01, edge: SHINE, back: false });
        }
      }));
      // Les deux fermoirs, sur la tranche.
      for (const z of [-0.18, 0.18]) {
        b.move(w / 2 + 0.008, 0.01, z, () => stuff(b, dark).box(0.024, h + 0.06, 0.075, { bevel: 0.006 }));
        b.move(w / 2 - 0.05, h + 0.064, z, () => stuff(b, dark).box(0.13, 0.022, 0.075, { bevel: 0.006 }));
        b.move(w / 2 + 0.014, h * 0.42, z, () => stuff(b, GOLD).box(0.034, 0.09, 0.095, { bevel: 0.01 }));
      }
      // Le signet.
      b.move(-0.13, 0.15, d / 2 - 0.03, () => b.pitch(-0.3, () => plate(b, [[-0.035, -0.2], [0, -0.155], [0.035, -0.2], [0.035, 0], [-0.035, 0]], 0.016, '#28a596', { by: 0.007 })));
    })))));
    b.move(-0.1, 0, -0.36, () => b.turn(-0.34, () => stuff(b, LOG).box(0.46, 0.25, 0.09, { bevel: 0.014 })));
    // L'encrier et sa plume.
    b.move(0.4, 0, 0.12, () => {
      stuff(b, '#2f6fae', 0, 1).lathe([[0, 0], [0.095, 0], [0.115, 0.03], [0.112, 0.1], [0.06, 0.14], [0.05, 0.165]], 11);
      stuff(b, GOLD).lathe([[0.05, 0.155], [0.07, 0.16], [0.07, 0.185], [0.045, 0.19]], 11);
      stuff(b, '#1c2438', 0).lathe([[0.046, 0.186], [0, 0.186]], 11);
      b.move(0, 0.13, 0, () => b.roll(-0.1, () => b.turn(0.25, () => {
        stuff(b, HEART).tube([[0, 0, 0], [0, 0.2, 0], [-0.02, 0.45, 0], [-0.1, 0.78, 0]], [0.013, 0.017, 0.014, 0.006], 5);
        const vane: Line = [[0.0, 0.16], [0.075, 0.25], [0.1, 0.42], [0.075, 0.62], [-0.02, 0.8], [-0.14, 0.9], [-0.13, 0.76], [-0.1, 0.66], [-0.125, 0.6], [-0.09, 0.5], [-0.11, 0.42], [-0.07, 0.3]];
        plate(b, vane, 0.022, '#f6f8fb', { by: 0.012, edge: '#ffffff', side: '#c4d4e4' });
        stroke(b, [[0, 0.17], [-0.005, 0.4], [-0.045, 0.64], [-0.12, 0.86]], [0.02, 0.018, 0.014, 0.006], 0.013, '#d9b06a');
      })));
    });
  });
  return still(b);
};

/** Le temps qui reste : le sablier. Le verre est peint, clair là où il est vide, doré là où il y a du sable. */
const clock = (): MeshData => {
  const b = new Builder(2112);
  front(b, 0.2, () => {
    const [wood, trim] = ['#8a4e2c', '#f0b45a'];
    const cap = (y: number, s: number): void => {
      b.move(0, y, 0, () => {
        const rows: Point[] = [[0.31, 0], [0.33, 0.02], [0.33, 0.05], [0.28, 0.065], [0.27, 0.085], [0, 0.085]];
        // Le dessus du chapeau se voit, le dessous du pied jamais.
        if (s < 0) rows.unshift([0.2, 0]);
        const line = s > 0 ? rows : rows.map(([r, h]): Point => [r, 0.085 - h]).reverse();
        stuff(b, wood).lathe(line, 18);
        stuff(b, trim).move(0, s > 0 ? 0.035 : 0.05, 0, () => b.lathe([[0.33, -0.015], [0.344, 0], [0.33, 0.015]], 18));
        if (s < 0) stuff(b, '#a8683c').move(0, 0.085, 0, () => b.lathe([[0.24, 0], [0.21, 0.014], [0, 0.016]], 18));
      });
    };
    cap(0, 1);
    cap(1.0, -1);
    const [glass, sand, light] = ['#b4e2f0', '#ffc02e', '#ffe07a'];
    const mid = 0.545;
    const r = (y: number): number => {
      const t = Math.min(1, Math.abs(y - mid) / 0.46);
      return t < 0.08 ? 0.036 : 0.036 + 0.205 * Math.sin(Math.min(1, (t - 0.08) / 0.55) * 1.5708) - Math.max(0, t - 0.7) * 0.16;
    };
    const skin = (y0: number, y1: number, n: number, color: string, glow: Glow): void => void stuff(b, color, 0, glow).lathe(Array.from({ length: n + 1 }, (_, k): Point => { const y = lerp(y0, y1, k / n); return [r(y), y]; }), 15);
    const [heap, level] = [0.3, 0.8];
    skin(0.085, heap, 3, sand, 0);
    skin(heap, mid, 5, glass, 1);
    skin(mid, level, 5, sand, 0);
    skin(level, 1.0, 3, glass, 1);
    // Le filet, le tas, la surface qui baisse ; deux reflets sur le verre.
    const gleam = (y0: number, y1: number, a: number, w: number, color: string, lift = 0.006): void => {
      stuff(b, color, 0);
      for (let k = 0; k < 4; k++) {
        const at = (f: number, s: number): Vec3 => { const y = lerp(y0, y1, f); const q = r(y) + lift; const t = a + (s * w) / q; return [Math.sin(t) * q, y, Math.cos(t) * q]; };
        b.face([at(k / 4, -1), at(k / 4, 1), at((k + 1) / 4, 1), at((k + 1) / 4, -1)]);
      }
    };
    // Le tas monte en pointe derrière le verre.
    stuff(b, sand, 0);
    for (let k = 0; k < 6; k++) {
      const at = (i: number, y: number): Vec3 => { const a = -1.15 + i * 0.32; const q = r(y) + 0.016; return [Math.sin(a) * q, y, Math.cos(a) * q]; };
      const top = (i: number): number => heap + 0.075 * Math.max(0, 1 - Math.abs(i - 3) / 3);
      b.face([at(k, heap - 0.01), at(k + 1, heap - 0.01), at(k + 1, top(k + 1)), at(k, top(k))]);
    }
    gleam(heap + 0.05, mid - 0.02, -0.19, 0.017, sand, 0.014);
    stuff(b, light).move(0, level, 0, () => b.lathe([[r(level) - 0.004, -0.012], [r(level) + 0.008, 0], [r(level) - 0.006, 0.014]], 15));
    gleam(level + 0.025, 0.97, -0.95, 0.026, '#ffffff');
    gleam(heap + 0.03, 0.47, -0.98, 0.026, '#ffffff');
    gleam(0.12, heap - 0.03, -1.1, 0.02, light, 0.01);
    gleam(0.66, level - 0.02, -0.95, 0.022, light);
    stuff(b, trim).move(0, mid, 0, () => b.lathe([[0.038, -0.032], [0.066, -0.018], [0.066, 0.018], [0.038, 0.032]], 11));
    // Trois colonnettes tournées.
    for (const a of [-1.45, 1.05, 3.0]) {
      b.move(Math.sin(a) * 0.275, 0.075, Math.cos(a) * 0.275, () => stuff(b, wood).lathe([[0.028, 0], [0.044, 0.05], [0.025, 0.1], [0.028, 0.38], [0.046, 0.47], [0.028, 0.56], [0.025, 0.84], [0.044, 0.89], [0.028, 0.94]], 6));
    }
  });
  return still(b);
};

// ------------------------------------------- le combat, la fin, le menu

/** La force : une lame large, plantée dans le roc. */
const sword = (): MeshData => {
  const b = new Builder(2113);
  front(b, 0.12, () => b.size(0.92, 0.92, 0.92, () => {
    for (const [x, z, r, t, d] of [[-0.24, 0.0, 0.19, 0.7, 1], [0.0, 0.05, 0.15, 0.62, 1], [-0.36, 0.17, 0.11, 0.7, 0], [-0.1, 0.22, 0.1, 0.7, 0], [0.16, -0.02, 0.1, 0.8, 0]] as const) stone(b, x, r * t * 0.6, z, r, x > -0.05 ? '#9aa5b0' : '#b9c4cd', d, t);
    b.move(-0.3, 0.1, 0.05, () => b.roll(-0.58, () => b.turn(-0.16, () => {
      blade(b, [[0.0, 0.095, 0.036], [0.4, 0.112, 0.042], [0.78, 0.122, 0.044]], '#86acca', '#e4f1ff');
      // La gouttière.
      stroke(b, [[0, 0.08], [0, 0.4], [0, 0.72]], [0.034, 0.042, 0.048], 0.05, '#5d88a8');
      const guard: Line = [[-0.27, 0.7], [-0.22, 0.68], [-0.1, 0.765], [0.1, 0.765], [0.22, 0.68], [0.27, 0.7], [0.27, 0.765], [0.13, 0.86], [-0.13, 0.86], [-0.27, 0.765]];
      plate(b, guard, 0.125, GOLD, { by: 0.022, edge: SHINE, side: '#c47f22' });
      for (const s of [-1, 1]) bead(b, s * 0.265, 0.722, 0, 0.058, GOLD, 0, 11);
      stuff(b, '#8f3f22').tube([[0, 0.85, 0], [0, 0.96, 0], [0, 1.08, 0]], [0.048, 0.056, 0.048], 9);
      for (let k = 0; k < 4; k++) stuff(b, '#e0a469').move(0, 0.875 + k * 0.052, 0, () => b.lathe([[0.05, 0], [0.063, 0.01], [0.05, 0.02]], 9));
      stuff(b, GOLD).move(0, 1.135, 0, () => b.ball(0.085, 0.08, 0.07, { detail: 1 }));
      b.move(0, 1.135, 0.055, () => bead(b, 0, 0, 0, 0.04, '#36b6d8', 1));
    })));
    tuft(b, -0.16, 0, 0.34, 1.1);
    tuft(b, 0.15, 0, 0.17, 1.1);
  }));
  return still(b);
};

/** La protection : des planches cerclées de fer, une couronne de dents à la couleur du joueur. */
const shield = (): MeshData => {
  const b = new Builder(2114);
  front(b, 0.24, () => {
    const r = 0.45;
    b.move(0, 0.475, 0, () => b.pitch(-0.2, () => {
      // Les planches, coupées au rond.
      const [n, w] = [7, 0.123];
      for (let k = 0; k < n; k++) {
        const [x0, x1] = [(k - n / 2) * w + 0.004, (k - n / 2 + 1) * w - 0.004];
        const y = (x: number): number => Math.sqrt(Math.max(0, 0.425 ** 2 - x * x));
        const m = (x0 + x1) / 2;
        plate(b, [[x0, -y(x0)], [m, -y(m)], [x1, -y(x1)], [x1, y(x1)], [m, y(m)], [x0, y(x0)]], 0.05, ['#d79a58', '#c4823f', '#e2ac6c', '#cd8d4a'][k % 4], { by: 0.008 });
      }
      paint(b, circle(0.42, 20), -0.01, SOOT);
      // Dix dents autour de la bosse.
      const teeth = Array.from({ length: 20 }, (_, k): Point => { const a = Math.PI / 2 + (k / 20) * TAU; const q = k % 2 ? 0.215 : 0.375; return [Math.cos(a) * q, Math.sin(a) * q]; });
      paint(b, inset(teeth, -0.02), 0.028, '#fff1d6');
      paint(b, teeth, 0.031, '#ffffff', { tint: 1 });
      b.pitch(Math.PI / 2, () => {
        stuff(b, '#c3ced6', 0, 1).lathe([[r * 0.88, -0.03], [r * 0.98, -0.035], [r * 1.05, 0.0], [r * 1.03, 0.045], [r * 0.93, 0.058], [r * 0.87, 0.03]], 24);
        stuff(b, '#8d9ba6', 0, 1).lathe([[0.17, 0.028], [0.175, 0.045], [0.15, 0.055]], 14);
        stuff(b, EDGE, 0, 1).lathe([[0.15, 0.05], [0.13, 0.09], [0.075, 0.125], [0, 0.138]], 14);
        for (let k = 0; k < 8; k++) { const a = ((k + 0.5) / 8) * TAU; bead(b, Math.sin(a) * r * 0.965, 0.05, Math.cos(a) * r * 0.965, 0.032, GOLD); }
      });
    }));
    // Le chevalet qui le porte.
    for (const s of [-1, 1]) {
      beam(b, [s * 0.24, 0, 0.16], [s * 0.2, 0, -0.36], 0.09, 0.075, LOG);
      b.move(s * 0.24, 0.04, 0.17, () => stuff(b, '#d79a58').box(0.095, 0.12, 0.06, { bevel: 0.014 }));
    }
    beam(b, [0, 0, -0.38], [0, 0.72, -0.14], 0.08, 0.05, '#9a6238');
  });
  return still(b);
};

/** La victoire : les lauriers d'or, et l'étincelle du dernier coup de chiffon. */
const crown = (): MeshData => {
  const b = new Builder(2115);
  front(b, 0, () => {
    // Le socle : une petite colonne et sa bague.
    const marble = '#f4ede0';
    stuff(b, '#d9cdbb', 0.01).lathe([[0.28, 0], [0.28, 0.055], [0.22, 0.07]], 17);
    stuff(b, marble, 0.01).lathe([[0.22, 0.065], [0.19, 0.09], [0.17, 0.12], [0.165, 0.2]], 17);
    stuff(b, '#1f9a8c', 0.01).lathe([[0.17, 0.19], [0.182, 0.2], [0.182, 0.24], [0.17, 0.25]], 17);
    stuff(b, marble, 0.01).lathe([[0.165, 0.245], [0.22, 0.275], [0.235, 0.285], [0.235, 0.315], [0, 0.32]], 17);
    // Deux branches montent du nœud et laissent le ciel ouvert.
    const [cy, r] = [0.7, 0.32];
    const at = (a: number, s: number): Vec3 => [Math.sin(a) * r * s * 1.05, cy - Math.cos(a) * r, 0];
    b.move(0, 0, 0.02, () => b.pitch(-0.08, () => {
      for (const s of [-1, 1]) {
        stuff(b, '#c07a1c').tube(Array.from({ length: 8 }, (_, k) => at(0.05 + k * 0.366, s)), [0.03, 0.03, 0.03, 0.028, 0.025, 0.021, 0.016, 0.01], 5);
        // Le sens de la branche ; les feuilles s'ouvrent de part et d'autre.
        const way = (a: number): number => Math.atan2(-Math.cos(a) * s, Math.sin(a));
        for (let k = 0; k < 8; k++) {
          const a = 0.26 + k * 0.305;
          const [x, y] = at(a, s);
          for (const [tilt, long, z, color] of [[-0.66, 0.215, 0.03, '#ffc93c'], [0.62, 0.165, 0.022, '#eda022']] as const) {
            b.move(x, y, z, () => b.roll(way(a) + s * tilt, () => b.pitch(0.14, () => leaf(b, long - k * 0.004, 0.105, color, -0.012))));
          }
        }
        const [x, y] = at(2.62, s);
        b.move(x, y, 0.025, () => b.roll(way(2.62), () => leaf(b, 0.17, 0.095, '#ffdc70')));
        for (const a of [0.72, 1.33, 1.94]) { const [u, v] = at(a, s); bead(b, u, v, 0.065, 0.03, '#fff0a8', 0, 7); }
      }
      // Le nœud.
      for (const s of [-1, 1]) b.move(s * 0.02, cy - r, 0.06, () => {
        b.roll(s * 0.5, () => plate(b, [[-0.03, 0], [-0.05, -0.16], [0, -0.125], [0.05, -0.16], [0.03, 0]], 0.02, '#1f9a8c', { by: 0.007 }));
        b.roll(s * -1.35, () => plate(b, soft([[-0.02, 0], [0.02, 0], [0.06, 0.12], [0, 0.15], [-0.06, 0.12]]), 0.03, '#28b3a2', { by: 0.01 }));
      });
      bead(b, 0, cy - r, 0.08, 0.044, '#4fd0be', 0, 10);
      // L'étincelle.
      const spark = (x: number, y: number, z: number, q: number): void => void b.move(x, y, z, () => {
        const star = (k: number): Line => Array.from({ length: 8 }, (_, i): Point => { const a = Math.PI / 2 + (i / 8) * TAU; const l = (i % 2 ? 0.2 : 1) * k; return [Math.cos(a) * l, Math.sin(a) * l]; });
        plate(b, star(q), 0.03, '#fff3b8', { by: 0.004, edge: '#ffd964', side: '#ffd964', glow: 2 });
        paint(b, star(q * 0.56), 0.019, '#ffffff', { glow: 2 });
      });
      spark(0.27, cy + 0.2, 0.14, 0.18);
      spark(-0.25, cy - 0.06, 0.13, 0.08);
    }));
  });
  return still(b, 0.3);
};

/** La défaite : le foyer est froid. */
const cold = (): MeshData => {
  const b = new Builder(2116);
  front(b, 0, () => {
    stuff(b, '#8c7a68', 0.03).lathe([[0.49, 0], [0.46, 0.025], [0.3, 0.03]], 21, { rough: 0.03, smooth: false });
    stuff(b, '#c9c6c8', 0.02).lathe([[0.33, 0.02], [0.27, 0.05], [0.14, 0.09], [0, 0.1]], 17, { rough: 0.05 });
    // Le cercle de pierres, clair, sans une braise.
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * TAU + 0.15;
      const r = 0.092 + b.random() * 0.018;
      stuff(b, ['#c6ccd4', '#a3aab5', '#b6bcc5'][k % 3], 0.03).move(Math.sin(a) * 0.385, 0, Math.cos(a) * 0.385, () => b.turn(b.random() * 6, () => b.size(1, 1, 0.88, () =>
        b.lathe([[r * 0.8, 0], [r, r * 0.55], [r * 0.72, r * 1.15], [0, r * 1.4]], 9, { rough: 0.09, smooth: false }))));
    }
    // Les bûches noircies, effondrées l'une sur l'autre ; la cendre blanchit ce qui reste.
    const char = (from: Vec3, to: Vec3, r: number): void => {
      log(b, from, to, r, '#463e44', '#a59ea2', 9);
      upright(b, from, to, () => stuff(b, '#8d868c', 0.03).lathe([[r * 1.03, 0], [r * 1.1, 0.02], [r * 1.02, 0.07]], 9, { rough: 0.05 }));
    };
    char([-0.27, 0.11, 0.1], [0.24, 0.17, -0.08], 0.066);
    char([0.25, 0.1, 0.13], [-0.14, 0.24, -0.1], 0.06);
    char([-0.04, 0.09, 0.27], [0.03, 0.31, -0.06], 0.058);
    for (const [x, z] of [[-0.16, 0.22], [0.13, 0.25], [0.2, -0.02]]) stone(b, x, 0.085, z, 0.034, '#4a4246', 0);
    // Un dernier filet de fumée, qui se défait en montant.
    const rise = Array.from({ length: 17 }, (_, k): Vec3 => { const f = k / 16; return [lerp(0.24, 0.94, f), -0.03 - Math.sin(f * 7.2) * (0.02 + f * 0.085), -0.05]; });
    b.roll(Math.PI / 2, () => stuff(b, '#a9b4d0', 0).tube(rise, rise.map((_, k) => 0.02 + 0.034 * Math.sin((k / 16) * Math.PI) - (k === 16 ? 0.018 : 0)), 8));
    puffs(b, [[0.045, 1.0, -0.05, 0.04, '#bcc6de'], [0.12, 1.06, -0.06, 0.026, '#cdd5e8']]);
  });
  return still(b, 0.3);
};

/** Jouer seul : un casque et une lance, posés là par une seule personne. */
const solo = (): MeshData => {
  const b = new Builder(2117);
  front(b, 0, () => {
    // Le tabouret.
    const wood = '#b8743c';
    b.move(-0.08, 0, 0, () => {
      for (const a of [-0.75, 0.75, 3.14]) stuff(b, deep(wood, 0.16)).tube([[Math.sin(a) * 0.29, 0, Math.cos(a) * 0.29], [Math.sin(a) * 0.19, 0.22, Math.cos(a) * 0.19]], [0.042, 0.05], 8);
      stuff(b, wood).move(0, 0.19, 0, () => b.lathe([[0.27, 0], [0.3, 0.02], [0.3, 0.06], [0.28, 0.08]], 20));
      stuff(b, HEART, 0).move(0, 0.27, 0, () => b.lathe([[0.28, 0], [0, 0.003]], 20));
      // Le casque d'une pièce, un peu renversé, tourné pour montrer son cimier.
      b.move(0, 0.27, -0.02, () => b.turn(0.24, () => b.pitch(-0.14, () => {
        const [metal, light] = ['#e59a2e', '#ffd676'];
        const side: Point[] = [[0.215, 0], [0.2, 0.08], [0.198, 0.2], [0.21, 0.3], [0.198, 0.39], [0.15, 0.47], [0.08, 0.51], [0, 0.52]];
        stuff(b, metal, 0, 1).lathe(side, 18);
        const r = (y: number): number => { const k = clamp(side.findIndex(([, h]) => h >= y), 1, side.length - 1); const [[r0, y0], [r1, y1]] = [side[k - 1], side[k]]; return lerp(r0, r1, (y - y0) / (y1 - y0)); };
        // Tout ce qui est peint ou rivé épouse la courbe : angle, hauteur.
        const on = (line: Line, lift: number, color: string): void => { stuff(b, color, 0); const c = hue(b, color, 0); for (const t of ears(line)) b.face(t.map((k): Vec3 => { const [a, y] = line[k]; const q = r(y) + lift; return [Math.sin(a) * q, y, Math.cos(a) * q]; }), 1, c); };
        const slit = (out: number, lift: number, color: string): void => {
          const n = 6;
          const eye = (k: number, up: number): Point => { const t = k / n; const bow = Math.sin(t * Math.PI); return [lerp(0.1 - out * 0.4, 0.94 + out, t), up > 0 ? 0.212 + t * 0.045 + bow * 0.026 + out * 0.2 : 0.16 + t * t * 0.09 - bow * 0.012 - out * 0.2]; };
          for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
            const quad = [eye(k, -1), eye(k + 1, -1), eye(k + 1, 1), eye(k, 1)].map(([a, y]): Point => [a * s, y]);
            on(s > 0 ? quad : quad.reverse(), lift, color);
          }
          on([[-0.09 - out, 0.0], [0.09 + out, 0.0], [0.1 + out * 0.5, 0.17], [-0.1 - out * 0.5, 0.17]], lift, color);
        };
        slit(0.09, 0.006, light);
        slit(0, 0.012, SOOT);
        b.move(0, 0.2, r(0.2) + 0.006, () => plate(b, [[-0.022, -0.09], [0.022, -0.09], [0.03, 0.1], [-0.03, 0.1]], 0.04, light, { by: 0.008, back: false }));
        stuff(b, light, 0, 1).move(0, 0.3, 0, () => b.lathe([[0.206, -0.02], [0.226, -0.01], [0.226, 0.014], [0.2, 0.03]], 18));
        stuff(b, light, 0, 1).lathe([[0.215, -0.005], [0.232, 0.005], [0.228, 0.03], [0.208, 0.04]], 18);
        // Le cimier, une brosse de crin d'une tempe à l'autre, sur sa lame d'or.
        b.move(0, 0, -0.02, () => {
          const at = (a: number, q: number): Point => [Math.cos(a) * q, 0.3 + Math.sin(a) * q * 1.06];
          const n = 11;
          const [low, high] = [0.42, Math.PI - 0.42];
          for (let k = 0; k < n; k++) {
            const [a0, a1] = [lerp(low, high, k / n), lerp(low, high, (k + 1) / n)];
            const q = 0.345 + 0.03 * Math.sin(((k + 0.5) / n) * Math.PI);
            const crin = k % 2 ? '#3a86b4' : '#4c9ac6';
            plate(b, [at(a0, 0.23), at(a0, q), at(a1, q), at(a1, 0.23)], 0.12, crin, { by: 0.012, edge: '#9cd0e8', side: '#2f6a90' });
          }
          const rim = Array.from({ length: 9 }, (_, k) => lerp(low - 0.06, high + 0.06, k / 8));
          plate(b, [...rim.map((a) => at(a, 0.248)), ...rim.reverse().map((a) => at(a, 0.2))], 0.15, light, { by: 0.01, side: metal, back: false });
        });
      })));
    });
    // La lance, plantée à côté.
    b.move(0.36, 0, 0.06, () => b.roll(0.04, () => {
      stuff(b, '#c98a50').tube([[0, 0, 0], [0.006, 0.4, 0], [0, 0.76, 0]], 0.03, 8);
      blade(b, [[0.74, 0.034, 0.034], [0.82, 0.095, 0.04], [0.9, 0.085, 0.036], [1.1, 0, 0]], '#8fb0c8', '#ffffff');
      wrap(b, 0.66, 0.03, 3, 0.03);
      wrap(b, 0.3, 0.03, 4, 0.03, '#e0a469');
    }));
  });
  return still(b);
};

/** Une petite tente à deux pans, ouverte vers +z ; ses mâts se croisent devant. */
function tent(b: Builder, main: string, stripe: string, flagSide: number): void {
  const [w, h, l] = [0.19, 0.36, 0.2];
  for (const s of [1, -1]) {
    for (let k = 0; k < 4; k++) {
      const [z0, z1] = [lerp(-l, l, k / 4), lerp(-l, l, (k + 1) / 4)];
      const quad: Vec3[] = [[s * w * 1.08, 0, z0], [s * w * 1.08, 0, z1], [0, h, z1], [0, h, z0]];
      stuff(b, k % 2 ? stripe : main, 0.02).face(s > 0 ? [...quad].reverse() : quad).face((s > 0 ? quad : [...quad].reverse()).map(([x, y, z]): Vec3 => [x * 0.94, y - 0.012, z]), 0.6);
    }
    // Un battant relevé.
    stuff(b, pale(main, 0.3), 0).face(s > 0 ? [[w, 0, l], [0.02, h * 0.95, l], [w * 0.55, 0, l + 0.05]] : [[-w, 0, l], [-w * 0.55, 0, l + 0.05], [-0.02, h * 0.95, l]]);
    b.tube([[s * w * 1.1, -0.01, l], [-s * 0.045, h * 1.16, l]], 0.017, 5);
  }
  stuff(b, main, 0).face([[w * 1.08, 0, -l], [-w * 1.08, 0, -l], [0, h, -l]]);
  stuff(b, '#5a3524', 0).face([[-w, 0, l * 0.5], [w, 0, l * 0.5], [0, h, l * 0.5]]);
  stuff(b, '#8f5a34').tube([[0, h * 0.9, l * 0.2], [0, h + 0.36, l * 0.2]], 0.018, 5);
  // Le fanion, à la couleur du joueur.
  b.move(0, h + 0.36, l * 0.2, () => b.turn(-flagSide, () => {
    const flag: Spot = (u, v) => [u * 0.27, -0.19 + v * 0.19 * (1 - u * 0.0) + (0.5 - v) * u * 0.17 - u * 0.02, Math.sin(u * 5) * 0.025];
    sail(b, flag, 4, 1, () => 'team');
    bead(b, 0, 0.015, 0, 0.03, SHINE);
  }));
}

/** Jouer à plusieurs : deux camps, un seul feu. */
const multi = (): MeshData => {
  const b = new Builder(2118);
  front(b, 0, () => {
    lay(b, blot(b, 0, 0, 0.53, 0.36, 19, 0.02), 0.02, 0.04, '#8fbf52', { by: 0.014, edge: '#b4dc70', side: '#8a6238' });
    b.move(-0.29, 0.035, -0.08, () => b.turn(0.85, () => tent(b, '#fbe6bc', '#e8923c', 0.85)));
    b.move(0.29, 0.035, -0.08, () => b.turn(-0.85, () => tent(b, '#f4f0e6', '#3aa79c', -0.85)));
    b.move(0, 0.04, 0.17, () => {
      for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; stone(b, Math.sin(a) * 0.12, 0.015, Math.cos(a) * 0.12, 0.04, k % 2 ? '#d3d0c6' : '#b4b0a8', 0); }
      for (const a of [0.5, 2.6, 4.7]) log(b, [Math.sin(a) * 0.1, 0.02, Math.cos(a) * 0.1], [-Math.sin(a) * 0.05, 0.075, -Math.cos(a) * 0.05], 0.024, '#7d4c2c', HEART, 5);
      b.move(0, 0.03, 0.02, () => flame(b, 0.3, 0.17));
    });
    for (const [x, z] of [[-0.42, 0.14], [0.43, 0.12]]) tuft(b, x, 0.04, z, 0.8);
  });
  return still(b, 0.35);
};

/** Le contour d'une roue dentée. */
const cog = (n: number, r: number, tooth: number, spin = 0): Line =>
  Array.from({ length: n }, (_, k): Point[] => [[-0.3, 0], [-0.17, 1], [0.17, 1], [0.3, 0]].map(([f, q]): Point => { const a = spin + ((k + f) / n) * TAU; return [Math.cos(a) * (r + q * tooth), Math.sin(a) * (r + q * tooth)]; })).flat();

/** Les réglages : l'établi, deux roues qui s'engrènent, la clé appuyée devant. */
const gear = (): MeshData => {
  const b = new Builder(2119);
  front(b, 0.1, () => {
    const wood = '#b8743c';
    for (const [x, z] of [[-0.4, 0.13], [0.4, 0.13], [-0.4, -0.13], [0.4, -0.13]]) b.move(x, 0, z, () => stuff(b, deep(wood, 0.2)).box(0.08, 0.2, 0.08, { bevel: 0 }));
    b.move(0, 0.09, 0, () => stuff(b, deep(wood, 0.1)).box(0.8, 0.12, 0.3, { bevel: 0.01 }));
    b.move(0, 0.2, 0, () => stuff(b, '#dc9c58').box(0.96, 0.065, 0.42, { bevel: 0.014 }));
    const wheel = (n: number, r: number, spin: number, color: string, light: string, dark: string): void => {
      plate(b, cog(n, r, 0.058, spin), 0.085, color, { by: 0.01, edge: light, side: dark });
      paint(b, circle(r * 0.78, 18), 0.044, dark);
      paint(b, circle(r * 0.7, 18), 0.046, light);
      // Quatre jours, et le moyeu.
      for (let k = 0; k < 4; k++) {
        const a = spin + (k / 4) * TAU;
        const at = (q: number, t: number): Point => [Math.cos(a + t) * q * r, Math.sin(a + t) * q * r];
        paint(b, [at(0.34, -0.42), at(0.62, -0.55), at(0.64, 0), at(0.62, 0.55), at(0.34, 0.42)], 0.048, '#5a3a28');
      }
      b.pitch(Math.PI / 2, () => stuff(b, light, 0, 1).lathe([[r * 0.3, 0.04], [r * 0.28, 0.085], [r * 0.14, 0.1], [0, 0.1]], 12));
    };
    b.move(-0.15, 0.6, -0.03, () => b.pitch(-0.08, () => wheel(12, 0.26, 0.05, '#f0a93a', '#ffd676', '#b9701e')));
    b.move(0.285, 0.485, -0.01, () => b.pitch(-0.08, () => wheel(8, 0.165, 0.32, '#a9bccb', '#e6eff4', '#6d8294')));
    // La clé.
    b.move(0.0, 0.165, 0.32, () => b.pitch(-0.32, () => b.roll(1.22, () => {
      const jaw = (y: number, s: number): Line => [[-0.03, 0], [0.03, 0], [0.085, 0.045], [0.09, 0.12], [0.045, 0.165], [0.035, 0.095], [-0.035, 0.095], [-0.045, 0.165], [-0.09, 0.12], [-0.085, 0.045]].map(([u, v]): Point => [u * s, y + v * s]);
      const top = jaw(0.2, 1);
      const low = jaw(0.2, 0.88).map(([x, y]): Point => [-x, -y]);
      plate(b, [...top.slice(1), ...low.slice(1)], 0.05, '#cdd9e1', { by: 0.012, edge: '#ffffff', side: '#7f93a3' });
      stroke(b, [[0, -0.15], [0, 0.15]], 0.024, 0.026, '#8fa3b2');
    })));
    // Une vis oubliée.
    b.move(0.4, 0.265, 0.13, () => { stuff(b, GOLD).lathe([[0.04, 0], [0.04, 0.03], [0, 0.035]], 9); });
  });
  return still(b, 0.38);
};

/** Quitter : la porte ronde s'entrouvre, il fait clair de l'autre côté. */
const door = (): MeshData => {
  const b = new Builder(2120);
  front(b, 0.12, () => {
    const [cy, r] = [0.5, 0.33];
    // Le seuil.
    b.move(0, 0, 0.08, () => stuff(b, '#c9c0ae').box(0.84, 0.075, 0.4, { bevel: 0.016 }));
    b.move(0.03, 0, 0.3, () => stuff(b, '#ddd5c4').box(0.5, 0.045, 0.2, { bevel: 0.014 }));
    b.move(0, 0.05, 0, () => {
      // Le cadre, claveau par claveau.
      const n = 13;
      for (let k = 0; k < n; k++) {
        const [a0, a1] = [-0.98, 4.12];
        const at = (f: number, q: number): Point => { const a = lerp(a0, a1, (k + f) / n); return [Math.cos(a) * q, cy + Math.sin(a) * q]; };
        const out = 0.45 + (k === 6 ? 0.045 : (k % 2) * 0.014);
        plate(b, [at(0.03, r), at(0.03, out), at(0.5, out * 1.02), at(0.97, out), at(0.97, r), at(0.5, r)].map((p): Point => p), 0.22 + (k === 6 ? 0.04 : 0), ['#d3cab8', '#bdb3a2', '#e0d8c8'][k % 3], { by: 0.016 });
      }
      for (const s of [-1, 1]) b.move(s * 0.31, 0, 0, () => stuff(b, '#c9c0ae').box(0.24, 0.16, 0.24, { bevel: 0.02 }));
      // La lumière du dehors.
      paint(b, circle(r + 0.02, 22, 0, cy), 0.0, '#ffb93c', { glow: 2 });
      paint(b, circle(r * 0.86, 20, 0.03, cy), 0.004, '#ffdc78', { glow: 2 });
      paint(b, circle(r * 0.6, 18, 0.06, cy), 0.008, '#fff6cc', { glow: 2 });
      b.turn(Math.PI, () => paint(b, circle(r + 0.02, 22, 0, cy), 0.002, '#ffd45e', { glow: 2 }));
      // Elle coule sur le seuil.
      lay(b, [[0.0, -0.4], [0.24, -0.4], [0.2, -0.1], [-0.06, -0.1]], 0.028, 0.012, '#ffd45e', { by: 0.004, edge: '#ffb93c', side: '#ffb93c', glow: 2 });
      // Le battant, sur ses gonds de gauche.
      b.move(-r + 0.01, cy, 0.09, () => b.turn(-0.98, () => b.move(r - 0.02, 0, 0, () => {
        const q = r - 0.012;
        const w = (q * 2) / 5;
        for (let k = 0; k < 5; k++) {
          const [x0, x1] = [-q + k * w + 0.003, -q + (k + 1) * w - 0.003];
          const y = (x: number): number => Math.sqrt(Math.max(0.0004, q * q - x * x));
          const m = (x0 + x1) / 2;
          plate(b, [[x0, -y(x0)], [m, -y(m)], [x1, -y(x1)], [x1, y(x1)], [m, y(m)], [x0, y(x0)]], 0.07, ['#c0662f', '#ad5626', '#cf7638'][k % 3], { by: 0.01 });
        }
        for (const y of [-0.15, 0.15]) {
          const l = Math.sqrt(q * q - y * y) - 0.015;
          b.move(0, y, 0.035, () => plate(b, [[-l, -0.028], [l * 0.75, -0.022], [l * 0.95, 0], [l * 0.75, 0.022], [-l, 0.028]], 0.024, '#5c6a76', { by: 0.007, edge: '#aebcc6', back: false }));
        }
        bead(b, q * 0.68, 0, 0.065, 0.045, SHINE);
      })));
    });
    tuft(b, -0.45, 0, 0.27, 1.2);
    tuft(b, 0.44, 0, 0.26, 1.1);
  });
  return still(b);
};

/** L'histoire d'une époque : la sphère céleste, ses cercles de laiton et le petit monde qui luit au milieu. */
const eon = (): MeshData => {
  const b = new Builder(2121);
  front(b, 0.1, () => {
    const [brass, light, dark] = ['#e6a23a', '#ffd676', '#a8681f'];
    // Le pied tourné, sur un socle de bois.
    stuff(b, '#8f5230').lathe([[0.24, 0], [0.25, 0.02], [0.24, 0.05], [0.17, 0.07]], 18);
    stuff(b, light, 0, 1).lathe([[0.17, 0.065], [0.18, 0.075], [0.17, 0.09], [0.07, 0.11]], 16);
    stuff(b, brass, 0, 1).lathe([[0.07, 0.105], [0.035, 0.14], [0.06, 0.175], [0.03, 0.21], [0.04, 0.25]], 10);
    // Deux bras portent l'horizon.
    const cy = 0.62;
    stuff(b, dark, 0, 1).tube(Array.from({ length: 9 }, (_, k): Vec3 => { const a = lerp(-1.45, 1.45, k / 8); return [Math.sin(a) * 0.405, cy - Math.cos(a) * 0.4, 0]; }), 0.024, 6);
    b.move(0, cy, 0, () => {
      stuff(b, light, 0, 1);
      band(b, 0.375, 0.06, 0.03, 24);
      b.roll(-0.42, () => {
        // Le méridien, puis les cercles inclinés.
        stuff(b, brass, 0, 1);
        b.pitch(Math.PI / 2, () => band(b, 0.33, 0.034, 0.045, 23));
        stuff(b, dark, 0, 1);
        b.turn(-0.95, () => b.pitch(Math.PI / 2, () => band(b, 0.29, 0.03, 0.036, 21)));
        stuff(b, light, 0, 1);
        b.pitch(0.42, () => band(b, 0.265, 0.022, 0.095, 21));
        // L'axe, et ses deux boutons.
        stuff(b, light).tube([[0, -0.4, 0], [0, 0.4, 0]], 0.016, 6);
        for (const y of [-0.41, 0.41]) bead(b, 0, y, 0, 0.04, light);
      });
      stuff(b, '#58d2ff', 0, 3).ball(0.125, 0.125, 0.125, { detail: 2 });
    });
  });
  return still(b, 0.3);
};

export const TOKENS: Record<string, () => MeshData> = {
  'token:calm': calm,
  'token:tides': tides,
  'token:wild': wild,
  'token:mist': mist,
  'token:fire': fire,
  'token:long': long,
  'token:spring': spring,
  'token:bell': bell,
  'token:fallen': fallen,
  'token:banner': banner,
  'token:save': save,
  'token:clock': clock,
  'token:blade': sword,
  'token:shield': shield,
  'token:crown': crown,
  'token:cold': cold,
  'token:solo': solo,
  'token:multi': multi,
  'token:gear': gear,
  'token:door': door,
  'token:eon': eon,
};
