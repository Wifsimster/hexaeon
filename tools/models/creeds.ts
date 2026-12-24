import { along, ROPE, TAU, upright } from './buildings.ts';
import { WOOD_PALE } from './lib/assets/homes.ts';
import type { Vec3 } from './lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData } from './lib/engine/mesh.ts';

/**
 * Les traditions : ce qu'un peuple est devenu à force de jouer ainsi, gardé de la pierre aux étoiles. Chacune est un totem :
 * un socle de pierres, un poteau trapu dont les entailles sont peintes de deux couleurs, un collier, et par-dessus un gros
 * emblème qui dit tout. C'est par là qu'on les distingue des découvertes, qui sont des objets d'usage.
 *
 * Même prise de vue que les ordres : d'un peu haut, tournés de `TURN` ; `front` les remet face à l'appareil. Le poteau
 * s'arrête vers 0,45 : au-dessus, tout est à l'emblème, et aucun n'a la silhouette d'un autre.
 */

type Point = readonly [number, number];
type Line = readonly Point[];
type Path = readonly Vec3[];

const TURN = 0.62;
const front = (b: Builder, yaw: number, draw: () => void): Builder => b.turn(yaw - TURN, draw);

const STEEL = '#b7c4ce';
const EDGE = '#eef4f6';
const GOLD = '#f2b84c';
const SHINE = '#ffe19a';
const CORD = '#f6e3b0';
const HEART = '#f3d09a';
const SOOT = '#3a2418';
const BONE = '#fbf0d8';
const LOG = '#b4763f';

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
const stuff = (b: Builder, color: string, vary = 0.02, glow: Glow = 0): Builder => b.use(color, { vary, snow: 0, glow });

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
  stuff(b, color, 0, glow);
  const c = hue(b, color, 0.015);
  for (const t of ears(line)) b.face(t.map((k): Vec3 => [line[k][0], line[k][1], z]), 1, c);
}

/** Une entaille peinte qui suit un tracé, face à +z. */
function stroke(b: Builder, way: Line, w: number, z: number, color: string): void {
  const side = way.map((_, k): Point => {
    const [p, q] = [way[Math.max(0, k - 1)], way[Math.min(way.length - 1, k + 1)]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(-(q[1] - p[1]) / l) * w * 0.5, ((q[0] - p[0]) / l) * w * 0.5];
  });
  stuff(b, color, 0);
  const c = hue(b, color, 0.01);
  for (let k = 1; k < way.length; k++) {
    const at = (i: number, s: number): Vec3 => [way[i][0] + side[i][0] * s, way[i][1] + side[i][1] * s, z];
    b.face([at(k - 1, -1), at(k, -1), at(k, 1), at(k - 1, 1)], 1, c);
  }
}

/** Une pièce découpée selon un contour, face à +z : ses arêtes rabattues prennent la lumière. */
function plate(b: Builder, line: Line, depth: number, color: string, o: { by?: number; edge?: string; side?: string; back?: boolean } = {}): void {
  const { by = 0.022, edge = pale(color, 0.42), side = mix(color, '#6a3f20', 0.22), back = true } = o;
  const z = depth / 2;
  const inner = inset(line, by);
  paint(b, inner, z, color);
  const [rim, flank] = [hue(b, edge, 0.02), hue(b, side, 0.02)];
  const at = ([x, y]: Point, d: number): Vec3 => [x, y, d];
  line.forEach((p, k) => {
    const j = (k + 1) % line.length;
    b.face([at(p, z - by), at(line[j], z - by), at(inner[j], z), at(inner[k], z)], 1, rim);
    b.face([at(p, -z), at(line[j], -z), at(line[j], z - by), at(p, z - by)], 1, flank);
  });
  if (back) for (const t of ears(line)) b.face(t.map((k) => at(line[k], -z)).reverse(), 1, flank);
}

/** Une étape d'une pièce taillée le long de y : rayon, hauteur, teinte de la bande qui y mène. Deux teintes : des dents peintes. */
type Band = readonly [r: number, y: number, color: string | readonly [string, string]];

/** Une pièce taillée à pans le long de y : poteau, pierre dressée, tête de masse. */
function hewn(b: Builder, rows: readonly Band[], sides: number, o: { rough?: number; squash?: number; spin?: number } = {}): void {
  const { rough = 0.03, squash = 1, spin = Math.PI / sides } = o;
  const luck = Array.from({ length: sides }, () => 1 + (b.random() - 0.5) * 2 * rough);
  const at = (k: number, s: number): Vec3 => {
    const a = spin + (s / sides) * TAU;
    const r = rows[k][0] * luck[s % sides];
    return [Math.sin(a) * r, rows[k][1], Math.cos(a) * r * squash];
  };
  for (let k = 1; k < rows.length; k++) {
    const color = rows[k][2];
    for (let s = 0; s < sides; s++) {
      const [p, q, u, v] = [at(k - 1, s), at(k - 1, s + 1), at(k, s + 1), at(k, s)];
      if (typeof color !== 'string') {
        const tip = along(v, u, 0.5);
        stuff(b, color[0], 0.03).face([p, q, tip]);
        stuff(b, color[1], 0.03).face([p, tip, v]).face([q, u, tip]);
        continue;
      }
      stuff(b, color, 0.035);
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
const plume = (b: Builder, long: number, w: number, colors: readonly [string, string, string], bend = 0): void =>
  frond(b, [[0, w * 0.12, 0], [long * 0.34, w * 0.42, bend * 0.2], [long * 0.74, w / 2, bend * 0.6], [long, 0, bend]], colors);

// --------------------------------------------------- socle et colliers

const stone = (b: Builder, x: number, y: number, z: number, r: number, color: string, detail = 1): Builder =>
  stuff(b, color, 0.07).move(x, y, z, () => b.turn(b.random() * 6, () => b.ball(r, r * (0.72 + b.random() * 0.2), r * 0.9, { detail, flat: true, rough: 0.13, under: 0.75 })));

/** Les pierres qui calent le poteau : de vrais galets devant, de simples éclats derrière. */
function socle(b: Builder, color: string, n: number, reach: number, r: number, spin = 0): void {
  for (let k = 0; k < n; k++) {
    const a = spin + (k / n) * TAU;
    const q = r * (0.86 + b.random() * 0.3);
    stone(b, Math.sin(a) * reach, q * 0.6, Math.cos(a) * reach, q, k % 2 ? mix(color, '#4a4450', 0.3) : mix(color, '#4a4450', 0.12), Math.cos(a) > 0.1 ? 1 : 0);
  }
}

/** Quelques tours de lien autour de y. */
function wrap(b: Builder, y: number, r: number, turns: number, thick = 0.034, color = CORD): void {
  for (let k = 0; k < turns; k++) {
    stuff(b, k % 2 ? mix(color, ROPE, 0.4) : color, 0.03);
    b.move(0, y + k * thick, 0, () => b.lathe([[r - thick * 0.25, 0], [r + thick * 0.3, thick * 0.5], [r - thick * 0.25, thick]], 10));
  }
}

/** Une tête de clou ou une tache ronde, face à +z. */
const stud = (b: Builder, r: number, high: number, color: string, sides = 9): void => void b.pitch(Math.PI / 2, () => stuff(b, color, 0).lathe([[r, 0], [r * 0.72, high * 0.75], [0, high]], sides));

/** Un rang de grosses perles, un peu plus bas devant. */
function beads(b: Builder, y: number, r: number, n: number, size: number, colors: readonly string[], sag = 0.03): void {
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * TAU;
    stuff(b, colors[k % colors.length]).move(Math.sin(a) * r, y - sag * Math.cos(a), Math.cos(a) * r, () => b.ball(size, size, size, { detail: 0 }));
  }
}

/** Des plumes ou des feuilles qui pendent en collerette. */
function fringe(b: Builder, y: number, r: number, n: number, draw: (k: number) => void, lift = 0.35): void {
  for (let k = 0; k < n; k++) b.turn(((k + 0.5) / n) * TAU, () => b.move(0, y, r, () => b.pitch(Math.PI - lift, () => b.turn(Math.PI, () => draw(k)))));
}

/** Une étoffe nouée autour de y, ses deux pans devant. */
function scarf(b: Builder, y: number, r: number, color: string, s = 1, long = 0.24): void {
  stuff(b, color).move(0, y, 0, () => b.lathe([[r, -0.05 * s], [r + 0.03 * s, -0.025 * s], [r + 0.03 * s, 0.025 * s], [r, 0.05 * s]], 10));
  for (const [q, l] of [[-1, long], [1, long * 0.8]] as const) {
    b.move(q * 0.02 * s, y, r + 0.035 * s, () => b.roll(q * 0.42, () => b.pitch(-0.12, () => plate(b, [[-0.03 * s, 0], [-0.075 * s, -l * s], [0, -l * 0.8 * s], [0.075 * s, -l * s], [0.03 * s, 0]], 0.022 * s, q > 0 ? color : deep(color, 0.12), { by: 0.006, edge: pale(color), side: deep(color) }))));
  }
  stuff(b, pale(color, 0.12)).move(0, y, r + 0.045 * s, () => b.ball(0.055 * s, 0.05 * s, 0.045 * s));
}

/** Une fleur ouverte vers y : cinq pétales en coupe, un cœur. */
function flower(b: Builder, r: number, color: string, heart: string, cup = 1.2): void {
  for (let k = 0; k < 5; k++) b.turn((k / 5) * TAU, () => b.pitch(cup, () => frond(b, [[0, r * 0.14, 0], [r * 0.62, r * 0.5, 0], [r, r * 0.16, 0.02 * r]], [deep(color, 0.12), color], -0.2)));
  stuff(b, heart, 0).move(0, r * 0.22, 0, () => b.ball(r * 0.3, r * 0.22, r * 0.3, { detail: 0 }));
}

// ------------------------------------------------------------- outils

const cord = (b: Builder, path: Path, r: number, color = CORD, around = 5): Builder => stuff(b, color).tube(path, r, around);

/** Un manche épais, un peu tordu, du pied vers le haut. */
function haft(b: Builder, long: number, r: number, color = WOOD_PALE): void {
  stuff(b, color).tube([[0, 0, 0], [r * 0.25, long * 0.35, 0], [-r * 0.2, long * 0.7, 0], [0, long, 0]], [r * 1.18, r * 0.95, r * 0.95, r * 1.05], 8);
  stuff(b, HEART, 0).move(0, long, 0, () => b.lathe([[r * 1.05, 0], [r * 0.7, r * 0.4], [0, r * 0.45]], 8));
  b.pitch(Math.PI, () => b.lathe([[r * 1.18, 0], [r * 0.7, r * 0.35], [0, r * 0.35]], 8));
}

// -------------------------------------------------------- les totems

/** Peuple des bois : deux haches dans une couronne de feuilles, sur un tronc encore vert. */
const wood = (): MeshData => {
  const b = new Builder(1401);
  const [green, rust] = ['#4f9a36', '#ef7a2c'];
  front(b, 0, () => {
    socle(b, '#a9b09a', 6, 0.2, 0.12, 0.3);
    hewn(b, [[0.15, 0, LOG], [0.13, 0.13, LOG], [0.155, 0.15, HEART], [0.155, 0.18, HEART], [0.125, 0.19, green], [0.125, 0.3, [green, rust]], [0.155, 0.31, HEART], [0.15, 0.36, LOG], [0.12, 0.48, LOG], [0, 0.5, HEART]], 10);
    // Deux branches montent du tronc et se referment en couronne.
    const [cy, r] = [0.85, 0.34];
    const ring = (a: number, q = r, z = -0.04): Vec3 => [Math.sin(a) * q, cy - Math.cos(a) * q, z];
    for (const s of [-1, 1]) {
      stuff(b, '#8f5a2e').tube([[s * 0.03, 0.4, 0], ...Array.from({ length: 7 }, (_, k) => ring(s * (0.25 + k * 0.45)))], [0.07, 0.055, 0.05, 0.045, 0.04, 0.035, 0.03, 0.02], 6);
      for (let k = 0; k < 21; k++) {
        const a = s * (0.42 + (k / 20) * 2.7);
        const tilt = [0.95, -0.55, 0.2][k % 3];
        const [x, y] = ring(a);
        // Sens de la branche, plus ou moins ouvert vers le dehors ou le dedans.
        const way = Math.atan2(-Math.cos(a) * s, Math.sin(a) * s);
        b.move(x, y, 0.0 + (k % 3) * 0.022, () => b.roll(way + s * (-tilt), () => b.pitch(0.18, () => leaf(b, 0.27, 0.165, ['#5fa536', '#8fca44', '#3f8436', '#a9d850'][k % 4], -0.02))));
      }
    }
    for (const [a, q] of [[1.2, 0.33], [1.32, 0.3], [-0.85, 0.34], [-2.2, 0.33], [-2.32, 0.36], [2.5, 0.34]]) stuff(b, '#e8402a').move(...ring(a, q, 0.09), () => b.ball(0.034, 0.034, 0.034));
    // Les haches, tête au-dehors.
    for (const s of [-1, 1]) {
      b.move(0, 0.8, 0.11 + s * 0.035, () => b.roll(s * 0.7, () => b.move(0, -0.4, 0, () => {
        haft(b, 0.9, 0.034, '#d99a58');
        stuff(b, rust).lathe([[0.036, 0.1], [0.047, 0.11], [0.047, 0.2], [0.036, 0.21]], 8);
        b.move(0, 0.74, 0, () => {
          const head: Line = [[-0.09, -0.05], [0.05, -0.065], [0.15, -0.13], [0.26, -0.19], [0.285, 0], [0.26, 0.19], [0.15, 0.13], [0.05, 0.065], [-0.09, 0.05]];
          const flip = (line: Line): Line => (s > 0 ? line.map(([x, y]): Point => [-x, y]).reverse() : line);
          plate(b, flip(head), 0.09, STEEL, { by: 0.026, edge: '#dbe4e9', side: '#8d9ba6' });
          plate(b, flip([[0.2, -0.165], [0.265, -0.2], [0.305, 0], [0.265, 0.2], [0.2, 0.165], [0.232, 0]]), 0.075, EDGE, { by: 0.015, edge: '#ffffff', side: '#c4d0d6' });
        });
      })));
    }
    wrap(b, 0.38, 0.137, 2, 0.036, CORD);
  });
  return b.build(0.4);
};

/** Peuple de la pierre : un bloc en équilibre, la pioche encore plantée dedans. */
const stoneFolk = (): MeshData => {
  const b = new Builder(1402);
  const [teal, white] = ['#1fa7a8', '#f4efe2'];
  front(b, 0, () => b.move(-0.08, 0, 0, () => {
    socle(b, '#b9bfc4', 6, 0.23, 0.13, 0);
    // Un poteau carré, en gradins.
    hewn(b, [[0.22, 0, LOG], [0.2, 0.13, LOG], [0.2, 0.17, HEART], [0.165, 0.18, teal], [0.165, 0.22, teal], [0.205, 0.23, HEART], [0.205, 0.29, HEART], [0.165, 0.3, teal], [0.165, 0.34, teal], [0.21, 0.35, HEART], [0.2, 0.4, HEART], [0, 0.41, HEART]], 4, { rough: 0.01, spin: Math.PI / 4 + 0.3 });
    // Le caillou qui porte tout.
    stone(b, 0.02, 0.45, 0.02, 0.12, '#8c9aa6');
    b.move(-0.02, 0.8, 0, () => b.pitch(-0.08, () => b.roll(0.2, () => {
      const block: Line = [[-0.2, -0.29], [0.17, -0.3], [0.31, -0.15], [0.33, 0.14], [0.2, 0.3], [-0.16, 0.29], [-0.33, 0.16], [-0.32, -0.12]];
      plate(b, block, 0.42, '#cfd7dd', { by: 0.065, edge: '#f4f8fa', side: '#93a1ad' });
      // Une spirale creusée, repeinte à chaque génération.
      const coil = Array.from({ length: 19 }, (_, k): Point => { const a = 0.4 + k * 0.56; const r = 0.022 + k * 0.0098; return [Math.cos(a) * r + 0.012, Math.sin(a) * r + 0.004]; });
      stroke(b, coil, 0.062, 0.213, '#7f8f9b');
      stroke(b, coil, 0.042, 0.216, teal);
      for (const [x, y, u, v] of [[-0.27, 0.05, -0.2, 0.09], [0.2, -0.2, 0.26, -0.13], [-0.16, -0.24, -0.08, -0.23]]) stroke(b, [[x, y], [u, v]], 0.016, 0.213, '#93a1ad');
    })));
    // La pioche.
    b.move(0.24, 1.06, 0.1, () => b.roll(0.5, () => b.move(0, -0.8, 0, () => {
      haft(b, 0.88, 0.04, '#d38a45');
      stuff(b, white).lathe([[0.04, 0.06], [0.054, 0.07], [0.054, 0.16], [0.04, 0.17]], 8);
      const arc = Array.from({ length: 9 }, (_, k): Vec3 => { const f = k / 4 - 1; return [f * 0.34, 0.8 - f * f * 0.12, 0]; });
      stuff(b, '#6d7f8e').tube(arc, [0.006, 0.024, 0.036, 0.046, 0.052, 0.046, 0.036, 0.024, 0.006], 6);
      stuff(b, '#8ea0ae').move(0, 0.735, 0, () => b.box(0.13, 0.13, 0.125, { bevel: 0.02 }));
    })));
    beads(b, 0.265, 0.2, 9, 0.036, [teal, white, '#8c9aa6'], 0.012);
  }));
  return b.build(0.4);
};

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

/** Peuple des champs : la gerbe déborde, la faucille est encore passée dedans. */
const field = (): MeshData => {
  const b = new Builder(1403);
  const [blue, straw] = ['#2f7fd6', '#e9b23e'];
  front(b, 0, () => {
    socle(b, '#c9b89a', 6, 0.21, 0.12, 0.1);
    hewn(b, [[0.15, 0, LOG], [0.145, 0.12, LOG], [0.165, 0.14, HEART], [0.165, 0.17, HEART], [0.14, 0.18, blue], [0.14, 0.27, [blue, '#ffd45a']], [0.17, 0.285, HEART], [0.2, 0.34, HEART], [0.18, 0.36, HEART], [0, 0.36, HEART]], 10);
    // Les pailles : évasées au pied, serrées à la taille.
    hewn(b, [[0.21, 0.34, '#c98f2c'], [0.115, 0.54, ['#f3cb62', '#d79a30']], [0.115, 0.6, '#f3cb62'], [0.25, 0.82, ['#d79a30', '#f3cb62']], [0.16, 0.92, '#d79a30'], [0, 0.95, '#d79a30']], 13, { rough: 0.05 });
    const ear = (color: string, s: number): void => hewn(b, [[0, 0, color], [0.052 * s, 0.07 * s, color], [0.034 * s, 0.125 * s, deep(color, 0.2)], [0.045 * s, 0.17 * s, color], [0, 0.32 * s, pale(color, 0.4)]], 4, { rough: 0.05 });
    for (let k = 0; k < 40; k++) {
      const a = k * 2.4 + 0.3;
      const f = Math.sqrt((k + 0.6) / 40);
      const lean = f * (1 - 0.32 * Math.max(0, Math.cos(a)));
      const [x, z] = [Math.sin(a), Math.cos(a)];
      const far = 0.4 - f * 0.05;
      const o: Vec3 = [x * Math.sin(lean) * far, 0.62 + Math.cos(lean) * far, z * Math.sin(lean) * far];
      const tip: Vec3 = [o[0] + x * Math.sin(lean * 1.35), o[1] + Math.cos(lean * 1.35), o[2] + z * Math.sin(lean * 1.35)];
      upright(b, o, tip, () => ear(['#ffd75e', straw, '#f9c545'][k % 3], 1.12));
    }
    scarf(b, 0.57, 0.12, blue, 0.95, 0.17);
    // Des coquelicots, venus avec le blé.
    for (const [x, y, z] of [[-0.32, 0.87, 0.31], [0.25, 0.99, 0.33], [-0.09, 1.08, 0.33]] as const) {
      upright(b, [x, y, z], [x * 2, y + 0.2, z * 2 + 0.25], () => {
        flower(b, 0.105, '#f0341f', SOOT, 1.0);
      });
    }
    // La faucille : la lame embrasse la gerbe, le manche sort à droite.
    b.move(0.1, 0.66, 0.31, () => b.pitch(-0.2, () => b.roll(0.75, () => {
      const arc = (r: number, x: number, y: number, from: number, to: number, n: number): Line => Array.from({ length: n + 1 }, (_, k): Point => { const a = from + (k / n) * (to - from); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
      const line = [...arc(0.29, 0, 0.05, -1.35, 2.75, 11), ...arc(0.245, -0.045, 0.02, 2.6, -1.1, 10)];
      plate(b, line, 0.045, '#cfdae1', { by: 0.017, edge: '#ffffff', side: '#8d9ba6' });
      b.move(0.055, -0.21, 0, () => b.roll(Math.PI + 0.12, () => {
        haft(b, 0.27, 0.042, '#b0562c');
        stuff(b, GOLD).lathe([[0.03, -0.03], [0.056, -0.02], [0.056, 0.03], [0.04, 0.04]], 8);
      }));
    })));
  });
  return b.build(0.4);
};

/** Peuple de la chasse : le cerf rend visite à l'arc. */
const hunt = (): MeshData => {
  const b = new Builder(1404);
  const [red, night] = ['#d2381f', '#2f3a52'];
  front(b, 0, () => {
    socle(b, '#a59a90', 6, 0.2, 0.115, 0.5);
    hewn(b, [[0.14, 0, '#9a6234'], [0.13, 0.12, '#9a6234'], [0.155, 0.14, HEART], [0.155, 0.17, HEART], [0.125, 0.18, red], [0.125, 0.27, [red, '#fff0cf']], [0.155, 0.28, HEART], [0.155, 0.31, HEART], [0.12, 0.33, '#9a6234'], [0.1, 0.62, '#9a6234'], [0, 0.63, HEART]], 9);
    // L'arc, ventre en bas, sa corde tendue derrière le crâne.
    b.move(0, 0.5, -0.02, () => {
      const limb = Array.from({ length: 11 }, (_, k): Vec3 => { const f = k / 5 - 1; const q = Math.abs(f); return [f * 0.52 + (q > 0.9 ? f * 0.03 : 0), -0.14 + (q > 0.9 ? 0.29 : f * f * 0.38), 0.15 * (1 - f * f)]; });
      stuff(b, '#c9552a').tube(limb, [0.017, 0.022, 0.026, 0.029, 0.032, 0.036, 0.032, 0.029, 0.026, 0.022, 0.017], 7);
      cord(b, [[-0.5, 0.135, 0], [0.5, 0.135, 0]], 0.0125, '#fff3d6');
    });
    // Le crâne, un peu levé vers l'œil.
    b.move(0, 0.74, 0.13, () => b.pitch(-0.32, () => {
      hewn(b, [[0, -0.3, BONE], [0.05, -0.3, BONE], [0.075, -0.25, BONE], [0.07, -0.12, BONE], [0.1, -0.03, BONE], [0.155, 0.05, BONE], [0.15, 0.13, BONE], [0.1, 0.2, BONE], [0, 0.22, BONE]], 10, { rough: 0.02, squash: 0.72 });
      for (const s of [-1, 1]) {
        stuff(b, '#3b2620', 0).move(s * 0.092, 0.045, 0.07, () => b.turn(s * 0.6, () => b.ball(0.046, 0.052, 0.03, { detail: 1 })));
        stuff(b, '#3b2620', 0).move(s * 0.022, -0.25, 0.05, () => b.roll(s * -0.2, () => b.ball(0.014, 0.034, 0.012, { detail: 0 })));
        // Le bois, ses andouillers.
        const horn = (path: Path, r: readonly number[]): Builder => stuff(b, '#f0d2a0').tube(path.map(([x, y, z]): Vec3 => [x * s, y, z]), r, 6);
        horn([[0.07, 0.14, 0], [0.17, 0.2, -0.02], [0.34, 0.27, 0], [0.45, 0.42, 0.04], [0.45, 0.58, 0.06], [0.37, 0.72, 0.08]], [0.054, 0.05, 0.045, 0.038, 0.028, 0.007]);
        horn([[0.15, 0.19, 0], [0.17, 0.3, 0.06], [0.14, 0.42, 0.1]], [0.036, 0.028, 0.006]);
        horn([[0.32, 0.26, 0], [0.31, 0.42, 0.03], [0.25, 0.56, 0.06]], [0.036, 0.028, 0.006]);
        horn([[0.43, 0.39, 0.03], [0.53, 0.45, 0.02], [0.57, 0.55, 0.02]], [0.032, 0.024, 0.006]);
      }
      // Une plume d'ocre peinte sur le front.
      for (const [y, w] of [[0.115, 0.05], [0.075, 0.038], [0.035, 0.026]]) stuff(b, red, 0).move(0, y, 0.105 - Math.abs(y - 0.075) * 0.1, () => b.ball(w, 0.013, 0.014, { detail: 0 }));
    }));
    // Les plumes : au bout de l'arc, et en collerette.
    for (const s of [-1, 1]) {
      for (const [k, a] of [[0, 0.12], [1, -0.28]] as const) b.move(s * 0.5, 0.6, 0.03 + k * 0.02, () => b.roll(Math.PI + s * a, () => plume(b, 0.27 - k * 0.04, 0.09, k ? ['#fff6e2', '#fff6e2', red] : [red, red, night])));
      stuff(b, GOLD).move(s * 0.5, 0.62, 0.03, () => b.ball(0.032, 0.032, 0.032));
    }
    fringe(b, 0.33, 0.12, 9, (k) => plume(b, 0.19, 0.085, k % 2 ? [red, red, '#fff6e2'] : ['#fff6e2', '#fff6e2', night]), 0.42);
    wrap(b, 0.32, 0.118, 2, 0.032);
  });
  return b.build(0.4);
};

/** Peuple des routes marchandes : la balance penche du côté des pièces. */
const trade = (): MeshData => {
  const b = new Builder(1405);
  const [plum, gold] = ['#9a3fc0', '#ffc43d'];
  front(b, 0, () => {
    socle(b, '#bdae9f', 6, 0.19, 0.11, 0.2);
    hewn(b, [[0.15, 0, LOG], [0.14, 0.11, LOG], [0.16, 0.13, HEART], [0.16, 0.16, HEART], [0.13, 0.17, plum], [0.13, 0.27, [plum, gold]], [0.16, 0.28, HEART], [0.15, 0.32, HEART], [0.1, 0.34, plum], [0.1, 0.38, plum], [0.12, 0.4, HEART], [0, 0.41, HEART]], 8);
    // Le fût de laiton.
    stuff(b, GOLD).lathe([[0.11, 0.4], [0.05, 0.45], [0.036, 0.52], [0.036, 0.64], [0.06, 0.67], [0.036, 0.7], [0.032, 0.98], [0.06, 1.0]], 9);
    b.move(0, 1.05, 0, () => {
      b.pitch(Math.PI / 2, () => {
        stuff(b, GOLD).lathe([[0, -0.05], [0.085, -0.05], [0.1, 0], [0.085, 0.05]], 14);
        stuff(b, '#36c3c9').lathe([[0.06, 0.05], [0.05, 0.075], [0, 0.085]], 10);
        stuff(b, SHINE).lathe([[0.085, 0.05], [0.06, 0.055]], 14);
      });
      stuff(b, SHINE).lathe([[0.03, 0.09], [0.045, 0.13], [0, 0.2]], 7);
      b.roll(0.09, () => {
        const half: Point[] = [[0.03, -0.034], [0.3, -0.022], [0.385, -0.018], [0.43, 0.02], [0.425, 0.07], [0.39, 0.085], [0.39, 0.045], [0.36, 0.02], [0.3, 0.02], [0.03, 0.04]];
        plate(b, half, 0.06, GOLD, { by: 0.012, edge: SHINE });
        plate(b, half.map(([x, y]): Point => [-x, y]).reverse(), 0.06, GOLD, { by: 0.012, edge: SHINE });
      });
    });
    for (const s of [-1, 1]) {
      const [x, top] = [s * 0.36, 1.04 + s * 0.036];
      const y = top - 0.47;
      for (const a of [0.55, 2.65, 4.75]) cord(b, [[x, top, 0], [x + Math.sin(a) * 0.19, y + 0.065, Math.cos(a) * 0.19]], 0.0115, '#fff0cc', 4);
      b.move(x, y, 0, () => {
        stuff(b, GOLD).lathe([[0, -0.012], [0.12, 0], [0.2, 0.055], [0.207, 0.07], [0.19, 0.068], [0.11, 0.022], [0, 0.015]], 15);
        if (s < 0) {
          // Des piles de pièces, et celles qui débordent.
          const pile = (px: number, pz: number, n: number, r: number): void => {
            const rows: Band[] = [[r, 0, gold]];
            for (let k = 0; k < n; k++) rows.push([r, k * 0.036 + 0.028, gold], [r * 0.93, k * 0.036 + 0.036, '#d08a1e']);
            b.move(px, 0.02, pz, () => { hewn(b, rows, 9, { rough: 0 }); stuff(b, SHINE).lathe([[r * 0.93, n * 0.036], [0, n * 0.036 + 0.002]], 9); });
          };
          pile(-0.06, -0.05, 6, 0.078);
          pile(0.08, -0.03, 4, 0.074);
          pile(-0.02, 0.085, 3, 0.074);
          b.move(0.12, 0.08, 0.1, () => b.turn(0.5, () => b.pitch(1.1, () => hewn(b, [[0, -0.014, SHINE], [0.066, -0.014, gold], [0.066, 0.014, gold], [0.05, 0.016, SHINE], [0.045, 0.008, '#d08a1e'], [0, 0.008, SHINE]], 9, { rough: 0 }))));
        } else {
          // Deux ballots ficelés.
          const bale = (px: number, py: number, pz: number, yaw: number, w: number, h: number, d: number, color: string): void => void b.move(px, py, pz, () => b.turn(yaw, () => {
            stuff(b, color).box(w, h, d, { bevel: 0.035, taper: 0.92 });
            stuff(b, CORD).box(0.026, h + 0.012, d + 0.014, { bevel: 0.006, taperZ: 0.94, taper: 1 });
            stuff(b, CORD).move(0, h * 0.42, 0, () => b.box(w + 0.014, 0.026, d + 0.014, { bevel: 0.006 }));
            stuff(b, CORD).move(0, h + 0.012, 0, () => b.ball(0.026, 0.02, 0.026, { detail: 0 }));
          }));
          bale(-0.01, 0.02, 0, 0.35, 0.25, 0.17, 0.19, plum);
          bale(0.01, 0.19, 0, -0.25, 0.17, 0.115, 0.14, '#25b1b8');
        }
      });
    }
    beads(b, 0.36, 0.125, 11, 0.034, [gold, '#36c3c9', '#fff6e2'], 0.02);
  });
  return b.build(0.4);
};

/** Peuple du feu : l'enclume au milieu des braises, le marteau qui retombe. */
const forge = (): MeshData => {
  const b = new Builder(1406);
  const [ember, coal] = ['#ff7a1c', '#3c3b47'];
  front(b, 0, () => {
    socle(b, '#8d8a90', 6, 0.21, 0.12, 0.4);
    hewn(b, [[0.16, 0, '#7d5236'], [0.15, 0.1, '#7d5236'], [0.17, 0.12, HEART], [0.17, 0.145, HEART], [0.14, 0.155, coal], [0.14, 0.235, [ember, coal]], [0.17, 0.245, HEART], [0.17, 0.27, HEART], [0.13, 0.29, coal]], 9);
    b.move(0, 0.27, 0, () => b.size(1.16, 1, 1.16, () => b.move(0, -0.27, 0, () => {
    beads(b, 0.275, 0.16, 9, 0.034, [ember, '#ffd24a', '#8a8f9e'], 0.02);
    // La vasque de fer et ses braises.
    stuff(b, '#6a6f80').lathe([[0.12, 0.27], [0.2, 0.3], [0.32, 0.4], [0.335, 0.45], [0.31, 0.455], [0.27, 0.4], [0, 0.38]], 14);
    stuff(b, '#a9b1c2').move(0, 0.43, 0, () => b.lathe([[0.326, -0.012], [0.35, 0], [0.35, 0.02], [0.33, 0.032]], 14));
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU + 0.2;
      const r = k % 2 ? 0.25 : 0.2;
      stuff(b, ['#ff6a14', '#ffb02e', '#e03a10', '#5a3026'][k % 4], 0.05, k % 4 === 3 ? 0 : 2).move(Math.sin(a) * r, 0.45 + (k % 3) * 0.012, Math.cos(a) * r, () => b.turn(k, () => b.ball(0.066, 0.05, 0.05, { detail: 0, flat: true, rough: 0.3 })));
    }
    // Les flammes lèchent l'enclume par-derrière.
    for (const [x, z, h, w, bend] of [[-0.25, -0.1, 0.66, 0.26, -0.06], [-0.03, -0.2, 0.8, 0.36, 0.05], [0.24, -0.12, 0.62, 0.26, 0.06], [-0.3, 0.08, 0.34, 0.15, -0.04], [0.32, 0.06, 0.32, 0.15, 0.04]]) b.move(x, 0.42, z, () => flame(b, h, w, bend));
    // L'enclume.
    b.move(0.02, 0.42, 0.06, () => b.turn(-0.22, () => {
      const iron = '#5b6a83';
      stuff(b, iron).box(0.32, 0.09, 0.22, { bevel: 0.02, taper: 0.8 });
      stuff(b, iron).move(0, 0.08, 0, () => b.box(0.17, 0.12, 0.14, { bevel: 0.015 }));
      stuff(b, iron).move(0.03, 0.18, 0, () => b.box(0.42, 0.13, 0.2, { bevel: 0.02 }));
      stuff(b, '#9db0c6').move(0.03, 0.3, 0, () => b.box(0.43, 0.035, 0.21, { bevel: 0.012 }));
      b.move(-0.17, 0.262, 0, () => b.roll(Math.PI / 2, () => hewn(b, [[0.085, 0, iron], [0.075, 0.09, iron], [0.045, 0.2, '#a5b2c3'], [0, 0.29, '#dfe8ee']], 8, { rough: 0 })));
    }));
    // Le marteau, et les étincelles du coup.
    b.move(0.06, 0.86, 0.13, () => b.pitch(-0.06, () => b.roll(-0.72, () => {
      b.move(0, 0.02, 0, () => haft(b, 0.5, 0.032, '#e0a060'));
      stuff(b, ember).move(0, 0.36, 0, () => b.lathe([[0.034, 0], [0.045, 0.01], [0.045, 0.1], [0.034, 0.11]], 8));
      b.roll(Math.PI / 2, () => hewn(b, [[0, -0.18, EDGE], [0.085, -0.18, EDGE], [0.1, -0.15, EDGE], [0.1, -0.09, '#d5dfe6'], [0.078, -0.065, STEEL], [0.078, 0.065, STEEL], [0.1, 0.09, STEEL], [0.1, 0.15, '#d5dfe6'], [0.085, 0.18, EDGE], [0, 0.18, EDGE]], 8, { rough: 0 }));
    })));
    for (const [x, y] of [[-0.15, 0.9], [-0.23, 0.83], [-0.1, 0.99], [-0.27, 0.95]]) stuff(b, '#ffe06a', 0, 2).move(x, y - 0.02, 0.2, () => b.lathe([[0, 0], [0.017, 0.022], [0, 0.056]], 4));
    })));
  });
  return b.build(0.4);
};

/** Une pièce de charpente d'un point à un autre. */
const beam = (b: Builder, from: Vec3, to: Vec3, w: number, color: string, bevel = 0): void =>
  upright(b, from, to, () => stuff(b, color, 0.05).box(w, Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), w, { bevel }));

/** Ce que `draw` découpe face à +z, mis de profil en `x`, face à -x. */
const plateAt = (b: Builder, x: number, draw: () => void): void => void b.move(x, 0, 0, () => b.turn(-Math.PI / 2, draw));

/** Peuple bâtisseur : une moitié est finie, l'autre attend ses murs ; l'équerre et le fil à plomb veillent. */
const buildFolk = (): MeshData => {
  const b = new Builder(1407);
  const [green, cream] = ['#2fa564', '#fff0cf'];
  const [oak, tile] = ['#d99650', '#ec5f34'];
  front(b, 0, () => {
    socle(b, '#b8b0a4', 6, 0.21, 0.11, 0.2);
    hewn(b, [[0.16, 0, LOG], [0.15, 0.1, LOG], [0.17, 0.12, HEART], [0.17, 0.145, HEART], [0.14, 0.155, green], [0.14, 0.25, [green, cream]], [0.17, 0.26, HEART], [0.24, 0.33, HEART]], 8);
    wrap(b, 0.25, 0.172, 2, 0.036);
    b.move(-0.03, 0.33, 0, () => b.turn(-0.42, () => {
      stuff(b, '#c08045').box(0.74, 0.045, 0.52, { bevel: 0.012 });
      const [w, d, h, rise] = [0.31, 0.19, 0.27, 0.25];
      b.move(0, 0.045, 0, () => {
        // Les murs : pleins à gauche, en escalier à droite, là où l'on maçonne encore.
        const wall: Line = [[-w, 0], [w, 0], [w, 0.05], [0.2, 0.05], [0.2, 0.11], [0.12, 0.11], [0.12, 0.17], [0.05, 0.17], [0.05, h], [-w, h]];
        b.move(0, 0, d - 0.025, () => {
          plate(b, wall, 0.05, '#fbe9c4', { by: 0.01, back: false });
          paint(b, [[-0.235, 0.0], [-0.125, 0.0], [-0.125, 0.15], [-0.15, 0.185], [-0.21, 0.185], [-0.235, 0.15]], 0.027, '#8a4a26');
          paint(b, [[-0.08, 0.075], [0.012, 0.075], [0.012, 0.165], [-0.08, 0.165]], 0.027, '#4a6f8f');
          for (const [x0, x1, y] of [[0.08, 0.17, 0.055], [0.15, 0.26, 0.028]] as const) stroke(b, [[x0, y], [x1, y]], 0.012, 0.027, '#d9b98a');
        });
        plateAt(b, -w + 0.02, () => plate(b, [[-d, 0], [d, 0], [d, h], [0, h + rise - 0.02], [-d, h]], 0.04, '#fbe9c4', { by: 0.01 }));
        stuff(b, '#e8cfa0').move(-0.13, 0, -d + 0.02, () => b.box(0.36, h, 0.04, { bevel: 0 }));
        // La charpente nue.
        for (const [x, z] of [[w - 0.02, d - 0.02], [w - 0.02, -d + 0.02], [0.06, -d + 0.02]]) beam(b, [x, 0, z], [x, h, z], 0.045, oak, 0.008);
        for (const z of [d - 0.02, -d + 0.02]) beam(b, [0.02, h, z], [w + 0.05, h, z], 0.042, oak, 0.008);
        beam(b, [w - 0.02, h, d], [w - 0.02, h, -d], 0.042, oak, 0.008);
        beam(b, [w - 0.03, h * 0.35, d - 0.02], [0.14, h - 0.01, d - 0.02], 0.028, '#c07f3e');
        beam(b, [w - 0.02, 0.02, -d + 0.03], [w - 0.02, h, d - 0.05], 0.028, '#c07f3e');
        beam(b, [-0.02, h + rise - 0.012, 0], [w + 0.17, h + rise - 0.012, 0], 0.045, '#e8ab62', 0.008);
        for (const x of [0.1, 0.2, w - 0.01]) for (const z of [-1, 1]) beam(b, [x, h - 0.03, z * (d + 0.06)], [x, h + rise, 0], 0.03, oak);
        // Le toit posé : trois rangs de tuiles, le dernier s'arrête où s'arrête le jour.
        for (const s of [1, -1]) {
          const spot = (x: number, f: number, up: number): Vec3 => [x, h - 0.045 + (rise + 0.075) * f + up, s * (d + 0.075) * (1 - f)];
          const quad = (pts: Vec3[], color: string): void => void stuff(b, color, 0.05).face(s > 0 ? pts : pts.reverse());
          if (s < 0) { quad([spot(-w - 0.06, 0, 0.02), spot(0.06, 0, 0.02), spot(0.06, 1, 0.02), spot(-w - 0.06, 1, 0.02)], '#b8431f'); continue; }
          for (let row = 0; row < 4; row++) {
            const n = 5 - (row === 3 ? 1 : 0) + (row === 0 ? 1 : 0);
            for (let k = 0; k < n; k++) {
              const [x0, x1] = [-w - 0.06 + k * 0.078, -w - 0.06 + (k + 1) * 0.078 - 0.005];
              const [f0, f1] = [row * 0.25 - 0.03, row * 0.25 + 0.25];
              const c = [tile, '#f4783f', '#d84c28'][(k * 2 + row) % 3];
              const m = (x0 + x1) / 2;
              quad([spot(x0, f0 + 0.05, 0.045), spot(m, f0, 0.045), spot(x1, f0 + 0.05, 0.045), spot(x1, f1, 0.015), spot(x0, f1, 0.015)], c);
              quad([spot(x0, f0 + 0.05, 0.005), spot(m, f0, 0.005), spot(m, f0, 0.045), spot(x0, f0 + 0.05, 0.045)], deep(c));
              quad([spot(m, f0, 0.005), spot(x1, f0 + 0.05, 0.005), spot(x1, f0 + 0.05, 0.045), spot(m, f0, 0.045)], deep(c));
              if (k === n - 1) quad([spot(x1, f0 + 0.05, 0), spot(x1, f1, 0), spot(x1, f1, 0.015), spot(x1, f0 + 0.05, 0.045)], deep(c));
            }
          }
          stuff(b, '#d84c28').move(-0.15, h + rise + 0.03, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.2], [0.035, -0.2], [0.035, 0.225], [0, 0.225]], 6)));
        }
        // Le fil à plomb, au bout de la faîtière.
        const x = w + 0.13;
        cord(b, [[x, h + rise + 0.015, 0.0], [x, 0.0, 0.0]], 0.009, '#fff6e2', 4);
        b.move(x, -0.13, 0, () => stuff(b, GOLD).lathe([[0, -0.05], [0.05, 0.05], [0.055, 0.075], [0.03, 0.1], [0.018, 0.13], [0, 0.135]], 9));
      });
    }));
    // L'équerre, appuyée au poteau, ses graduations gravées.
    b.move(-0.3, 0.07, 0.31, () => b.pitch(-0.3, () => b.roll(-0.12, () => {
      plate(b, [[0, 0], [0.4, 0], [0.4, 0.075], [0.075, 0.075], [0.075, 0.33], [0, 0.33]], 0.035, '#ffc846', { by: 0.011, edge: '#fff0b0' });
      for (let k = 0; k < 5; k++) stroke(b, [[0.13 + k * 0.055, 0.074], [0.13 + k * 0.055, k % 2 ? 0.05 : 0.035]], 0.012, 0.019, '#9a5a1c');
      for (let k = 0; k < 4; k++) stroke(b, [[0.074, 0.13 + k * 0.05], [k % 2 ? 0.05 : 0.035, 0.13 + k * 0.05]], 0.012, 0.019, '#9a5a1c');
    })));
  });
  return b.build(0.4);
};

/** Peuple savant : la chouette garde la page. */
const lore = (): MeshData => {
  const b = new Builder(1408);
  const [indigo, amber] = ['#4a58d8', '#ffc84a'];
  front(b, 0, () => {
    socle(b, '#a7a6b4', 6, 0.19, 0.11, 0);
    hewn(b, [[0.14, 0, '#a56a3a'], [0.13, 0.11, '#a56a3a'], [0.155, 0.13, HEART], [0.155, 0.16, HEART], [0.125, 0.17, indigo], [0.125, 0.27, [amber, indigo]], [0.155, 0.28, HEART], [0.155, 0.31, HEART], [0.12, 0.33, '#a56a3a'], [0.16, 0.44, '#a56a3a'], [0, 0.45, HEART]], 9);
    // Le livre, ouvert face à l'œil.
    b.move(0, 0.4, 0.08, () => b.pitch(-0.42, () => {
      const [w, h] = [0.44, 0.46];
      // Le bombé des pages, de la pliure au bord.
      const swell: Line = [[0, 0.02], [0.05, 0.075], [0.13, 0.1], [0.24, 0.09], [0.34, 0.065], [0.42, 0.045]];
      for (const s of [-1, 1]) {
        b.turn(s * -0.16, () => {
          const cover: Line = [[0, -0.02], [w + 0.02, -0.02], [w + 0.02, h + 0.02], [0, h + 0.02]];
          plate(b, s > 0 ? cover : cover.map(([x, y]): Point => [-x, y]).reverse(), 0.035, indigo, { by: 0.01, edge: '#8b96ff' });
          for (const y of [0.0, h]) stuff(b, GOLD).move(s * (w - 0.01), y, 0.005, () => b.box(0.08, 0.075, 0.05, { bevel: 0.01, middle: true }));
          const quad = (pts: Vec3[], color: string): void => void stuff(b, color, 0.01).face(s > 0 ? pts : pts.reverse());
          for (let k = 1; k < swell.length; k++) {
            const [[x0, z0], [x1, z1]] = [swell[k - 1], swell[k]];
            quad([[s * x0, 0, z0], [s * x1, 0, z1], [s * x1, h, z1], [s * x0, h, z0]], '#fff3d6');
            quad([[s * x0, 0, 0.015], [s * x1, 0, 0.015], [s * x1, 0, z1], [s * x0, 0, z0]], '#e2c792');
            quad([[s * x0, h, z0], [s * x1, h, z1], [s * x1, h, 0.015], [s * x0, h, 0.015]], '#e2c792');
          }
          quad([[s * 0.42, 0, 0.045], [s * 0.42, h, 0.045], [s * 0.42, h, 0.015], [s * 0.42, 0, 0.015]], '#e2c792');
          // Des lignes que personne ne sait plus lire.
          const line = (y: number, from: number, to: number, t: number, color: string): void => {
            for (let k = from; k < to; k++) {
              const [[x0, z0], [x1, z1]] = [swell[k], swell[k + 1]];
              quad([[s * x0, y, z0 + 0.004], [s * x1, y, z1 + 0.004], [s * x1, y + t, z1 + 0.004], [s * x0, y + t, z0 + 0.004]], color);
            }
          };
          if (s < 0) {
            for (const [k, y] of [0.36, 0.3, 0.24, 0.18, 0.12, 0.06].entries()) line(y, 1, k === 2 || k === 5 ? 3 : 4, 0.022, k === 0 ? '#d8402c' : '#5c5a86');
          } else {
            for (const y of [0.1, 0.055]) line(y, 1, 4, 0.02, '#5c5a86');
            // Une image : un astre et sa course.
            b.move(0.235, 0.29, 0.099, () => b.turn(0.2, () => {
              const round = (r: number, n = 14): Line => Array.from({ length: n }, (_, k): Point => [Math.cos((k / n) * TAU) * r, Math.sin((k / n) * TAU) * r]);
              paint(b, round(0.125), 0, indigo);
              paint(b, round(0.1), 0.003, '#fff3d6');
              paint(b, round(0.06, 10), 0.006, '#ffb52a');
              b.move(0.105, 0.045, 0.009, () => paint(b, round(0.036, 8), 0, '#d8402c'));
            }));
          }
        });
      }
      // Le signet.
      b.move(0.0, -0.01, 0.045, () => plate(b, [[-0.03, 0.03], [-0.03, -0.23], [0, -0.19], [0.03, -0.23], [0.03, 0.03]], 0.014, '#e2402e', { by: 0.005 }));
    }));
    // La chouette, perchée sur la tranche.
    b.move(0, 0.84, -0.1, () => owl(b));
  });
  return b.build(0.4);
};

/** Une chouette perchée, face à +z, les serres à l'origine. */
function owl(b: Builder): void {
  const [coat, dark, down] = ['#c07a3c', '#8a4f28', '#ffeccb'];
  stuff(b, coat).move(0, 0.2, 0, () => b.ball(0.165, 0.21, 0.145, { detail: 1, shape: (v) => (v[1] > 0.3 ? 1 : 1 - Math.max(0, -v[1]) * 0.12) }));
  stuff(b, down).move(0, 0.14, 0.045, () => b.ball(0.12, 0.14, 0.115, { detail: 1 }));
  for (const [x, y] of [[-0.05, 0.135], [0, 0.125], [0.05, 0.135], [-0.026, 0.08], [0.026, 0.08]]) b.move(x, y, 0.17 - Math.abs(x) * 0.3, () => b.turn(x * 6, () => paint(b, [[-0.02, 0.016], [0, -0.018], [0.02, 0.016]], 0, dark)));
  for (const s of [-1, 1]) {
    // L'aile repliée, l'aigrette, la serre.
    b.move(s * 0.15, 0.27, 0, () => b.roll(Math.PI + s * -0.12, () => b.turn(s * 1.0, () => { plume(b, 0.27, 0.17, [dark, dark, coat], 0.03); })));
    b.move(s * 0.085, 0.36, 0.03, () => b.roll(s * -0.55, () => stuff(b, dark).cylinder(0.045, 0, 0.14, 5)));
    stuff(b, '#ff9a2a').move(s * 0.06, 0.0, 0.1, () => b.ball(0.036, 0.024, 0.045, { detail: 0 }));
    b.move(s * 0.068, 0.295, 0.1, () => b.turn(s * 0.3, () => b.pitch(Math.PI / 2 - 0.12, () => {
      stuff(b, down, 0).lathe([[0.088, 0], [0.08, 0.03], [0.055, 0.034]], 12);
      stuff(b, '#ffc52e', 0).lathe([[0.062, 0.034], [0.055, 0.046], [0.034, 0.048]], 12);
      stuff(b, '#22202a', 0).lathe([[0.036, 0.047], [0.028, 0.056], [0, 0.058]], 10);
    })));
  }
  b.move(0, 0.25, 0.165, () => b.pitch(Math.PI - 0.4, () => stuff(b, '#ff9a2a').cylinder(0.03, 0, 0.07, 5)));
}

/** Peuple guerrier : la crinière au bouclier, l'épée en travers. */
const war = (): MeshData => {
  const b = new Builder(1409);
  const [red, night] = ['#e02f24', '#323a56'];
  front(b, 0, () => {
    socle(b, '#9a97a0', 6, 0.2, 0.11, 0.35);
    hewn(b, [[0.15, 0, '#8a5732'], [0.14, 0.11, '#8a5732'], [0.16, 0.13, HEART], [0.16, 0.155, HEART], [0.13, 0.165, night], [0.13, 0.26, [red, night]], [0.16, 0.27, HEART], [0.16, 0.3, HEART], [0.12, 0.32, '#8a5732'], [0.1, 0.7, '#8a5732']], 8);
    b.move(0, 0.74, 0.12, () => b.pitch(-0.16, () => {
      // La crinière, trois rangs de mèches.
      for (let row = 0; row < 3; row++) {
        const n = 17 - row * 2;
        for (let k = 0; k < n; k++) {
          const a = ((k + 0.5) / n - 0.5) * 4.3;
          const long = [0.32, 0.25, 0.17][row] * (1 - Math.abs(a) * 0.1) + (k % 2) * 0.03;
          const r = 0.24;
          b.move(Math.sin(a) * r, 0.02 + Math.cos(a) * r, -0.05 + row * 0.022, () => b.roll(-a - Math.sign(a) * 0.12, () => frond(b, [[0, 0.035, 0], [long * 0.5, 0.055, 0.02], [long, 0, -0.02 - row * 0.02]], row === 1 ? ['#c4201c', '#f2452e'] : ['#e02f24', '#ff6a3c'])));
        }
      }
      // Le bouclier.
      const shape: Line = soft([[0, -0.38], [0.2, -0.22], [0.29, 0.02], [0.28, 0.25], [0, 0.31], [-0.28, 0.25], [-0.29, 0.02], [-0.2, -0.22]]);
      plate(b, shape, 0.1, '#c9d3da', { by: 0.03, edge: '#ffffff', side: '#8d9ba6' });
      const inner = inset(shape, 0.055);
      paint(b, inner, 0.054, night);
      for (const x of [-0.115, 0, 0.115]) paint(b, [[x + 0.05, 0.17 - Math.abs(x) * 0.3], [x + 0.022, 0.19 - Math.abs(x) * 0.3], [x - 0.032, 0.0], [x - 0.06, -0.17 + Math.abs(x) * 0.2], [x + 0.006, -0.02]], 0.06, '#ff5a30');
      for (const [x, y] of [[-0.235, 0.2], [0.235, 0.2], [0, 0.265], [0, -0.325], [-0.25, 0], [0.25, 0]]) b.move(x * 1.01, y, 0.046, () => stud(b, 0.029, 0.026, GOLD));
      // L'épée.
      b.move(0.02, -0.02, 0.105, () => b.roll(0.72, () => b.move(0, -0.52, 0, () => {
        stuff(b, SHINE).move(0, 0.02, 0, () => b.ball(0.05, 0.045, 0.045, { detail: 1 }));
        stuff(b, '#7d3a22').lathe([[0.03, 0.04], [0.036, 0.1], [0.03, 0.2]], 8);
        for (const y of [0.07, 0.115, 0.16]) stuff(b, SHINE).move(0, y, 0, () => b.lathe([[0.032, -0.008], [0.042, 0], [0.032, 0.008]], 8));
        plate(b, [[-0.13, 0.2], [0, 0.185], [0.13, 0.2], [0.15, 0.25], [0.12, 0.25], [0, 0.235], [-0.12, 0.25], [-0.15, 0.25]], 0.07, GOLD, { by: 0.012, edge: SHINE });
        blade(b, [[0.23, 0.05, 0.022], [0.9, 0.046, 0.02], [1.0, 0.05, 0.016], [1.16, 0, 0]], '#c3d0d9', '#ffffff');
      })));
    }));
    beads(b, 0.33, 0.135, 10, 0.032, [SHINE, red], 0.02);
  });
  return b.build(0.4);
};

/** Une penture de fer en travers de la porte. */
const plateBar = (b: Builder, y: number, w: number): void => plate(b, [[-w, y - 0.02], [w, y - 0.02], [w, y + 0.02], [-w, y + 0.02]], 0.09, '#6c7686', { by: 0.007, edge: '#a9b6c4', back: false });

/** Peuple des remparts : une tour à elle seule. */
const wallFolk = (): MeshData => {
  const b = new Builder(1410);
  const [blue, ochre] = ['#2c62c8', '#ffb93a'];
  const [sand, lime] = ['#e2bd82', '#fbe2b0'];
  front(b, 0, () => {
    socle(b, '#b5a58c', 7, 0.25, 0.1, 0.1);
    hewn(b, [[0.24, 0, LOG], [0.23, 0.11, LOG], [0.255, 0.125, HEART], [0.255, 0.145, HEART], [0.225, 0.155, blue], [0.225, 0.25, [ochre, blue]], [0.26, 0.26, HEART], [0.36, 0.31, HEART]], 8);
    wrap(b, 0.1, 0.25, 2, 0.032);
    b.move(0, 0.3, 0, () => b.turn(-0.4, () => {
      const [w0, w1, h] = [0.3, 0.25, 0.52];
      stuff(b, '#b98f58').box(w0 * 2, h, w0 * 2, { taper: w1 / w0, bevel: 0 });
      // Les assises : de gros blocs saillants, décalés d'un rang à l'autre.
      const rows = 5;
      for (let side = 0; side < 4; side++) {
        b.turn((side * Math.PI) / 2, () => {
          const lean = (y: number): number => w0 + ((w1 - w0) * y) / h;
          for (let row = 0; row < rows; row++) {
            const [y0, y1] = [(row / rows) * h + 0.004, ((row + 1) / rows) * h - 0.008];
            const cuts = row % 2 ? [-1, -0.62, -0.05, 0.42, 1] : [-1, -0.4, 0.16, 0.66, 1];
            for (let k = 1; k < cuts.length; k++) {
              const [u0, u1] = [cuts[k - 1], cuts[k]];
              const at = (u: number, y: number, out: number): Vec3 => [u * lean(y), y, lean(y) + out];
              const g = 0.012;
              const [l, r] = [u0 === -1 ? u0 - 0.06 : u0 + g, u1 === 1 ? u1 + 0.06 : u1 - g];
              const [L, R] = [u0 === -1 ? l : l + 0.04, u1 === 1 ? r : r - 0.04];
              const c = u0 === -1 || u1 === 1 ? lime : [sand, '#d5ab6e', '#eccb94'][(k + row) % 3];
              const [p, q, u, v] = [at(L, y0 + 0.01, 0.016), at(R, y0 + 0.01, 0.016), at(R, y1 - 0.01, 0.016), at(L, y1 - 0.01, 0.016)];
              const [P, Q, U, V] = [at(l, y0, 0), at(r, y0, 0), at(r, y1, 0), at(l, y1, 0)];
              stuff(b, c, 0.05).face([p, q, u, v]);
              if (side === 2 || side === 3) continue;
              stuff(b, pale(c), 0.02).face([v, u, U, V]);
              stuff(b, deep(c), 0.02).face([P, Q, q, p]);
            }
          }
        });
      }
      // Le couronnement, ses corbeaux et ses merlons.
      b.move(0, h, 0, () => {
        b.move(0, -0.035, 0, () => hewn(b, [[0.365, 0, blue], [0.45, 0.08, blue]], 4, { rough: 0, spin: Math.PI / 4 }));
        stuff(b, lime).move(0, 0.045, 0, () => b.box(0.64, 0.09, 0.64, { bevel: 0.014 }));
        stuff(b, '#a47c4a', 0).move(0, 0.1365, 0, () => b.box(0.44, 0.002, 0.44, { bevel: 0 }));
        for (const [x, z] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
          const edge = x && z ? 0.17 : 0.13;
          stuff(b, x && z ? '#f4d6a0' : sand, 0.04).move(x * (0.32 - (x && z ? 0.085 : 0.05)), 0.13, z * (0.32 - (x && z ? 0.085 : 0.05)), () => b.box(x && !z ? 0.1 : edge, 0.13, z && !x ? 0.1 : edge, { bevel: 0.014 }));
        }
      });
      // La porte cloutée, sous son arc.
      b.move(0, 0, w0 + 0.012, () => b.pitch(-0.095, () => {
        const arch = (w: number, h: number, n = 8): Line => [[-w, 0], [w, 0], ...Array.from({ length: n + 1 }, (_, k): Point => [Math.cos((k / n) * Math.PI) * w, h - w + Math.sin((k / n) * Math.PI) * w])];
        plate(b, arch(0.165, 0.37), 0.05, lime, { by: 0.014, edge: '#ffffff' });
        paint(b, arch(0.128, 0.33), 0.027, '#3a2418');
        plate(b, arch(0.115, 0.315), 0.07, '#a8502a', { by: 0.01, edge: '#d47a44', back: false });
        for (const x of [-0.04, 0.04]) stroke(b, [[x, 0.01], [x, 0.29]], 0.01, 0.037, '#5f2a16');
        for (const y of [0.07, 0.2]) {
          plateBar(b, y, 0.108);
          for (const x of [-0.08, 0, 0.08]) b.move(x, y, 0.045, () => stud(b, 0.018, 0.018, '#eef2f5'));
        }
      }));
      // Une meurtrière de chaque côté.
      for (const side of [1, 3]) b.turn((side * Math.PI) / 2, () => b.move(0, 0.3, 0.29, () => paint(b, [[-0.022, 0], [0.022, 0], [0.022, 0.13], [0, 0.155], [-0.022, 0.13]], 0.004, '#3a2418')));
    }));
  });
  return b.build(0.45);
};

/** Une aile déployée vers la gauche et vers le haut, son attache à l'origine, face à +z : grandes plumes, puis couvertures. */
function wing(b: Builder, s: number, tones: readonly [string, string, string], o: { n?: number; from?: number; to?: number; long?: number } = {}): void {
  const { n = 7, from = 1.62, to = 0.25, long = 0.56 } = o;
  const bone = (f: number): Point => [-0.2 * Math.sin(f * 1.4) * s, 0.24 * f * s];
  for (let k = 0; k < n; k++) {
    const f = k / (n - 1);
    const [x, y] = bone(f);
    b.move(x, y, -0.012 * k, () => b.roll(from + (to - from) * f, () => plume(b, long * (0.62 + 0.38 * Math.sin(0.5 + f * 1.5)) * s, 0.155 * s, [tones[0], tones[0], tones[1]], -0.04 * s)));
  }
  for (let k = 0; k < n - 2; k++) {
    const f = (k + 0.4) / (n - 2);
    const [x, y] = bone(f);
    b.move(x, y, 0.035 * s, () => b.roll(from + 0.05 + (to - from) * f, () => plume(b, long * (0.34 + 0.18 * f) * s, 0.135 * s, [tones[2], tones[2], tones[0]], -0.02 * s)));
  }
  stuff(b, tones[0]).tube([[0.03 * s, -0.03 * s, 0.03 * s], [...bone(0.35), 0.045 * s], [...bone(0.7), 0.04 * s], [...bone(1.05), 0.01 * s]], [0.05 * s, 0.05 * s, 0.045 * s, 0.02 * s], 7);
}

/** Une étoile à cinq branches, en relief des deux côtés, autour de l'origine. */
function star(b: Builder, r: number, color: string, light: string): void {
  const at = (k: number): Vec3 => { const a = (k / 10) * TAU; const q = k % 2 ? r * 0.48 : r; return [-Math.sin(a) * q, Math.cos(a) * q, 0]; };
  for (let k = 0; k < 10; k++) {
    for (const z of [-1, 1]) {
      const pts: Vec3[] = [[0, 0, z * r * 0.34], at(k), at(k + 1)];
      stuff(b, k % 2 ? color : light, 0.01).face(z < 0 ? pts.reverse() : pts);
    }
  }
}

/** Peuple voyageur : une botte ailée, le bâton, et l'étoile que l'on suit. */
const road = (): MeshData => {
  const b = new Builder(1411);
  const [sky, white] = ['#2f9fe8', '#ffffff'];
  const [hide, dark] = ['#c96a2e', '#8a4522'];
  front(b, 0, () => b.move(-0.02, 0, 0, () => {
    socle(b, '#b3b0a8', 6, 0.2, 0.105, 0.2);
    hewn(b, [[0.15, 0, LOG], [0.14, 0.1, LOG], [0.16, 0.12, HEART], [0.16, 0.145, HEART], [0.13, 0.155, sky], [0.13, 0.245, [white, sky]], [0.16, 0.255, HEART], [0.17, 0.33, HEART], [0, 0.335, HEART]], 9);
    // Le bâton, son lien et son étoile.
    stuff(b, '#d99a58').tube([[0.4, 0.05, -0.1], [0.37, 0.4, -0.1], [0.4, 0.75, -0.1], [0.36, 1.02, -0.1]], [0.036, 0.032, 0.032, 0.034], 7);
    for (const y of [0.86, 0.9]) stuff(b, sky).move(0.385, y, -0.1, () => b.lathe([[0.03, 0], [0.046, 0.017], [0.03, 0.034]], 8));
    b.move(0.35, 1.13, -0.06, () => b.pitch(-0.3, () => b.roll(0.16, () => star(b, 0.19, '#ffb52a', '#ffe07a'))));
    // La botte, en plein pas.
    b.move(0.03, 0.425, 0.05, () => b.roll(0.16, () => {
      const sole: Line = soft([[-0.2, -0.085], [-0.05, -0.08], [0.12, -0.115], [0.29, -0.1], [0.35, 0], [0.29, 0.1], [0.12, 0.115], [-0.05, 0.08], [-0.2, 0.085], [-0.235, 0]]);
      b.within([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0], () => plate(b, sole, 0.06, '#f0d6a2', { by: 0.01, side: '#d9b67c' }));
      stuff(b, dark).move(-0.135, -0.085, 0, () => b.box(0.16, 0.075, 0.155, { bevel: 0.012, taper: 1.08 }));
      stuff(b, hide, 0).move(0.15, 0.09, 0, () => b.ball(0.185, 0.105, 0.105, { detail: 2, shape: (v) => (v[1] < 0 ? 0.92 : 1) }));
      stuff(b, dark, 0).move(0.27, 0.07, 0, () => b.ball(0.085, 0.07, 0.092, { detail: 1 }));
      stuff(b, hide, 0).move(-0.09, 0.1, 0, () => b.ball(0.13, 0.13, 0.115, { detail: 1 }));
      stuff(b, hide, 0).tube([[-0.05, 0.08, 0], [-0.07, 0.24, 0], [-0.08, 0.45, 0]], [0.13, 0.112, 0.145], 11);
      // Le lacet, et le revers bleu.
      for (const y of [0.2, 0.27, 0.34]) cord(b, Array.from({ length: 6 }, (_, k): Vec3 => { const a = -0.5 + (k / 5) * 2.6; return [-0.07 + Math.sin(a) * 0.128, y + (k % 2 ? 0.016 : -0.012), Math.cos(a) * 0.128]; }), 0.012, '#fff0cc', 4);
      stuff(b, sky).move(-0.08, 0.42, 0, () => { b.lathe([[0.14, 0], [0.175, 0.015], [0.185, 0.1], [0.165, 0.118], [0.135, 0.11]], 12); stuff(b, '#6a3018', 0).lathe([[0.137, 0.111], [0.1, 0.07], [0, 0.05]], 12); });
      for (let k = 0; k < 7; k++) b.move(-0.08, 0.43, 0, () => b.turn(-1.35 + k * 0.5, () => b.move(0, 0.05, 0.184, () => paint(b, [[-0.034, 0.045], [0, -0.03], [0.034, 0.045]], 0, white))));
      // L'aile, à la cheville.
      b.move(-0.14, 0.17, 0.13, () => b.turn(0.12, () => wing(b, 0.92, ['#ffffff', '#9fd8f7', '#e8f3fa'], { from: 1.75, to: 0.35 })));
    }));
    wrap(b, 0.31, 0.15, 1, 0.036);
  }));
  return b.build(0.4);
};

/** Peuple endurant : le flocon dehors, la flamme à l'abri, et de quoi tenir jusqu'au printemps. */
const thrift = (): MeshData => {
  const b = new Builder(1412);
  const [ice, snow] = ['#5fc0f2', '#f2fbff'];
  front(b, 0, () => {
    socle(b, '#aab4bd', 6, 0.23, 0.1, 0.5);
    // Le poteau est creusé d'une niche.
    const arch = (w: number, h: number, y: number, n = 7): Point[] => Array.from({ length: n + 1 }, (_, k): Point => [Math.cos((k / n) * Math.PI) * w, y + h - w + Math.sin((k / n) * Math.PI) * w]);
    const shell: Line = [[0.12, 0], [0.21, 0], ...arch(0.21, 0.54, 0), [-0.21, 0], [-0.12, 0], ...arch(0.12, 0.41, 0).reverse()];
    plate(b, shell, 0.28, LOG, { by: 0.02, edge: HEART, side: '#8a5732' });
    b.move(0, 0, -0.09, () => paint(b, [[-0.14, 0], [0.14, 0], [0.14, 0.42], [-0.14, 0.42]], 0, '#5a2414'));
    b.turn(Math.PI, () => paint(b, [[-0.13, 0], [0.13, 0], [0.13, 0.42], [-0.13, 0.42]], 0.12, '#7a4a28'));
    stuff(b, '#8a5732').move(0, 0, 0, () => b.box(0.25, 0.11, 0.26, { bevel: 0.01 }));
    for (let k = 0; k < 9; k++) {
      const a = (k / 8) * Math.PI;
      const [x, y] = [Math.cos(a) * 0.165, 0.33 + Math.sin(a) * 0.165];
      b.move(x, y, 0.1405, () => b.roll(a - Math.PI / 2, () => paint(b, [[-0.026, -0.03], [0.026, -0.03], [0, 0.034]], 0.001, k % 2 ? snow : ice)));
    }
    for (const s of [-1, 1]) for (const [k, y] of [0.14, 0.21, 0.28].entries()) paint(b, [[s * 0.165 - 0.026, y - 0.016], [s * 0.165 + 0.026, y - 0.016], [s * 0.165 + 0.026, y + 0.016], [s * 0.165 - 0.026, y + 0.016]], 0.1415, k % 2 ? snow : ice);
    // La lampe de terre et sa flamme.
    b.move(0, 0.11, 0.05, () => {
      stuff(b, '#d9703a').lathe([[0.05, 0], [0.085, 0.03], [0.09, 0.05], [0.075, 0.055], [0, 0.045]], 10);
      b.move(0, 0.045, 0.01, () => flame(b, 0.24, 0.13, 0.012));
    });
    // Le flocon, taillé dans le bois.
    b.move(0, 0.91, 0.02, () => b.pitch(-0.2, () => b.size(1.16, 1.16, 1.16, () => {
      const arm: Point[] = [[0.034, 0.03], [0.034, 0.1], [0.115, 0.155], [0.095, 0.2], [0.032, 0.16], [0.032, 0.215], [0.09, 0.255], [0.07, 0.298], [0.03, 0.272], [0, 0.375]];
      const line: Line = [...arm, ...arm.slice(0, -1).reverse().map(([x, y]): Point => [-x, y])];
      for (let k = 0; k < 6; k++) b.roll((k / 6) * TAU, () => plate(b, line, 0.085, k % 2 ? ice : '#86d3fa', { by: 0.013, edge: '#ffffff', side: '#2f7fb8' }));
      b.pitch(Math.PI / 2, () => {
        stuff(b, HEART).lathe([[0.085, 0.02], [0.085, 0.06], [0.065, 0.075]], 12);
        stuff(b, '#d49a5c', 0).lathe([[0.065, 0.075], [0.04, 0.077]], 12);
        stuff(b, HEART, 0).lathe([[0.04, 0.077], [0, 0.079]], 12);
      });
    })));
    b.move(0, 0, 0.09, () => scarf(b, 0.565, 0.055, '#e8483a', 0.85, 0.13));
    // Le quignon : la croûte grignée, la mie tournée vers l'œil.
    b.move(0.29, 0.13, 0.22, () => b.turn(-0.5, () => b.roll(-0.12, () => {
      const loaf = (r: number, z: number): Vec3[] => Array.from({ length: 11 }, (_, k): Vec3 => { const a = (k / 11) * TAU; const y = Math.sin(a); return [Math.cos(a) * r * 1.25, (y < 0 ? y * 0.72 : y) * r, z]; });
      const rows = [[0.125, 0.08], [0.14, 0.05], [0.138, -0.03], [0.11, -0.12], [0.055, -0.18]].map(([r, z]) => loaf(r, z));
      stuff(b, '#fff0c6', 0).face(loaf(0.112, 0.083));
      for (let k = 0; k < 11; k++) stuff(b, '#e6b061', 0).face([loaf(0.112, 0.083)[k], rows[0][k], rows[0][(k + 1) % 11], loaf(0.112, 0.083)[(k + 1) % 11]]);
      for (let j = 1; j < rows.length; j++) for (let k = 0; k < 11; k++) stuff(b, ['#c9762c', '#b9652a', '#a85a24', '#9a5020'][j - 1], 0.05).face([rows[j - 1][k], rows[j][k], rows[j][(k + 1) % 11], rows[j - 1][(k + 1) % 11]]);
      stuff(b, '#9a5020').face([...rows[4]].reverse());
      for (const [x, y] of [[-0.06, 0.02], [0.04, 0.05], [0.07, -0.03], [-0.01, -0.04], [-0.09, -0.03]]) b.move(x, y, 0.0845, () => paint(b, [[-0.013, 0], [0, -0.009], [0.013, 0], [0, 0.009]], 0, '#e0b872'));
      for (const z of [0.02, -0.05]) stuff(b, '#f2c67c', 0).move(0, 0.128 + z * 0.1, z, () => b.ball(0.085, 0.022, 0.016, { detail: 0 }));
    })));
  });
  return b.build(0.4);
};

/** Un œuf debout sur sa pointe basse. */
const egg = (b: Builder, r: number, color: string): void => void stuff(b, color, 0).lathe([[0, 0], [0.62, 0.1], [0.94, 0.45], [1, 0.85], [0.88, 1.35], [0.6, 1.85], [0.3, 2.15], [0, 2.28]].map(([x, y]): Point => [x * r, y * r]), 11);

/** Grande famille : un nid plein, et le premier qui sort. */
const kin = (): MeshData => {
  const b = new Builder(1413);
  const [coral, sun] = ['#ff6a5e', '#ffd24a'];
  front(b, 0, () => {
    socle(b, '#bfb3a6', 6, 0.19, 0.105, 0.3);
    hewn(b, [[0.15, 0, LOG], [0.135, 0.1, LOG], [0.155, 0.12, HEART], [0.155, 0.145, HEART], [0.125, 0.155, coral], [0.125, 0.25, [coral, sun]], [0.155, 0.26, HEART], [0.155, 0.285, HEART], [0.12, 0.3, LOG], [0.12, 0.42, LOG], [0, 0.42, HEART]], 9);
    // Trois branches le portent.
    for (const a of [-0.95, 0.95, 3.14]) stuff(b, LOG, 0.05).tube([[Math.sin(a) * 0.05, 0.33, Math.cos(a) * 0.05], [Math.sin(a) * 0.24, 0.42, Math.cos(a) * 0.24], [Math.sin(a) * 0.4, 0.57, Math.cos(a) * 0.4], [Math.sin(a) * 0.44, 0.7, Math.cos(a) * 0.44]], [0.06, 0.055, 0.045, 0.028], 6);
    b.move(0, 0.4, 0, () => {
      stuff(b, '#a26a38').lathe([[0, 0], [0.18, 0.02], [0.32, 0.12], [0.39, 0.25], [0.35, 0.31], [0.27, 0.24], [0, 0.16]], 15);
      // Les brins, tressés rang sur rang.
      for (let k = 0; k < 24; k++) {
        const row = k % 5;
        const a = k * 2.39;
        const y = 0.075 + row * 0.06;
        const r = [0.29, 0.358, 0.398, 0.412, 0.38][row];
        const [tilt, long] = [(b.random() - 0.5) * 0.09, 1.25 + b.random() * 0.4];
        stuff(b, ['#d9a25a', '#b97c3e', '#efc67e', '#a06a35'][k % 4], 0.06).tube(Array.from({ length: 4 }, (_, i): Vec3 => { const f = i / 3; const q = a + f * long; const out = r + (i === 3 ? 0.04 : 0.012); return [Math.sin(q) * out, y + (f - 0.5) * tilt * 2 + (i % 2 ? 0.01 : 0), Math.cos(q) * out]; }), [0.014, 0.027, 0.027, 0.012], 3);
      }
    });
    // Les œufs, chacun le sien.
    const eggs: ReadonlyArray<readonly [number, number, number, number, number, number, string, string]> = [
      [-0.2, 0.56, 0.05, 0.135, 0.28, -0.05, '#6fd3cf', '#2f8f96'],
      [0.2, 0.56, 0.04, 0.135, -0.3, -0.05, '#ffb3a4', '#d9604e'],
      [-0.1, 0.6, -0.16, 0.14, 0.12, -0.12, '#fff2d2', '#c99a5c'],
      [0.12, 0.6, -0.17, 0.14, -0.14, -0.12, '#b9dc7a', '#6f9a3c'],
    ];
    for (const [x, y, z, r, roll, pitch, color, spot] of eggs) {
      b.move(x, y, z, () => b.roll(roll, () => b.pitch(pitch, () => {
        egg(b, r, color);
        for (const [a, h, s] of [[-0.42, 1.25, 0.22], [0.3, 1.5, 0.17], [0.5, 1.0, 0.19]]) b.turn(a, () => b.move(0, h * r, r * (h > 1.7 ? 0.68 : h > 1.3 ? 0.84 : 0.97), () => b.pitch(h > 1.3 ? -0.5 : 0, () => stud(b, s * r, r * 0.05, spot, 7))));
      })));
    }
    // Le premier : la coquille ouverte, le bec dehors.
    b.move(0, 0.55, 0.17, () => {
      const r = 0.135;
      stuff(b, '#fff6e4', 0).lathe([[0, 0], [0.62 * r, 0.1 * r], [0.94 * r, 0.45 * r], [r, 0.85 * r]], 11);
      hewn(b, [[r, 0.85 * r, '#fff6e4'], [r * 0.95, 1.35 * r, ['#fff6e4', '#d9a23a']]], 11, { rough: 0, spin: 0 });
      stuff(b, sun, 0).move(0, r * 1.3, 0, () => b.ball(r * 0.9, r * 0.92, r * 0.88, { detail: 1 }));
      for (const s of [-1, 1]) stuff(b, '#2a2026', 0).move(s * 0.05, r * 1.55, 0.098, () => b.ball(0.018, 0.022, 0.014, { detail: 0 }));
      b.move(0, r * 1.32, 0.105, () => b.pitch(Math.PI / 2 - 0.1, () => stuff(b, '#ff8a2a').cylinder(0.036, 0, 0.07, 5)));
      for (const a of [-0.35, 0, 0.35]) b.move(0, r * 2.15, 0, () => b.roll(a, () => leaf(b, 0.075, 0.035, sun)));
    });
    wrap(b, 0.3, 0.125, 2, 0.036);
  });
  return b.build(0.4);
};

/** Peuple paisible : l'oiseau se pose, un rameau au bec. */
const calm = (): MeshData => {
  const b = new Builder(1414);
  const [mint, rose] = ['#3fbf97', '#ff86b0'];
  front(b, 0, () => {
    socle(b, '#c3bfb8', 6, 0.19, 0.105, 0.1);
    hewn(b, [[0.14, 0, '#c98c50'], [0.13, 0.1, '#c98c50'], [0.15, 0.12, HEART], [0.15, 0.145, HEART], [0.12, 0.155, mint], [0.12, 0.25, [rose, mint]], [0.15, 0.26, HEART], [0.15, 0.285, HEART], [0.11, 0.3, '#c98c50'], [0.13, 0.42, '#c98c50'], [0, 0.44, HEART]], 9);
    // La guirlande de fleurs.
    for (let k = 0; k < 5; k++) {
      const a = -1.7 + k * 0.85;
      upright(b, [Math.sin(a) * 0.15, 0.34, Math.cos(a) * 0.15], [Math.sin(a), 0.95, Math.cos(a)], () => flower(b, 0.098, [rose, '#ffffff', '#ffd24a'][k % 3], k % 3 === 2 ? '#f08a2a' : '#ffcf3e', 1.35));
      if (k < 4) b.turn(a + 0.42, () => b.move(0, 0.33, 0.13, () => b.pitch(2.1, () => leaf(b, 0.15, 0.09, mint))));
    }
    // L'oiseau, de profil, vers la droite, ailes hautes.
    b.move(0.02, 0.66, 0.02, () => b.turn(-0.35, () => b.roll(0.22, () => {
      const [white, blush, soft] = ['#fffaf2', '#ff9dbd', '#ffdbe6'];
      stuff(b, white, 0).ball(0.235, 0.145, 0.14, { detail: 2, shape: (v) => 1 - Math.max(0, -v[0]) * 0.18 });
      stuff(b, white, 0).tube([[0.1, 0.03, 0], [0.19, 0.11, 0], [0.235, 0.185, 0]], [0.125, 0.1, 0.085], 9);
      stuff(b, white, 0).move(0.25, 0.2, 0, () => b.ball(0.102, 0.098, 0.094, { detail: 1 }));
      stuff(b, '#ffb9a0', 0).move(0.135, -0.005, 0, () => b.ball(0.135, 0.125, 0.125, { detail: 1 }));
      for (const s of [-1, 1]) stuff(b, '#2a2430', 0).move(0.283, 0.222, s * 0.08, () => b.ball(0.019, 0.021, 0.012, { detail: 0 }));
      b.move(0.325, 0.195, 0, () => b.roll(-Math.PI / 2 - 0.1, () => stuff(b, '#ff8a2e').cylinder(0.042, 0, 0.12, 6)));
      // La queue, puis les ailes : celle du fond d'abord.
      for (const [k, a] of [-0.3, -0.1, 0.1, 0.3].entries()) b.move(-0.17, -0.01, (k - 1.5) * 0.028, () => b.roll(Math.PI / 2 + 0.12 + a, () => plume(b, 0.3, 0.11, [white, white, blush])));
      b.move(0.09, 0.08, -0.1, () => b.turn(-0.25, () => b.roll(-0.62, () => wing(b, 0.86, [soft, blush, white], { from: 1.35, to: -0.05, long: 0.54, n: 6 }))));
      b.move(0.03, 0.06, 0.12, () => b.turn(0.2, () => b.roll(0.02, () => wing(b, 0.98, [white, blush, soft], { from: 1.45, to: 0.15, long: 0.54 }))));
      // Le rameau.
      stuff(b, '#8a6a34').tube([[0.375, 0.215, 0.045], [0.4, 0.15, 0.045], [0.43, 0.06, 0.03], [0.41, -0.06, 0.03]], [0.012, 0.014, 0.012, 0.006], 4);
      for (const [x, y, a] of [[0.4, 0.17, -1.9], [0.42, 0.11, 1.9], [0.43, 0.07, -2.3], [0.43, 0.02, 2.3], [0.42, -0.03, -2.7], [0.41, -0.05, 3.0]]) b.move(x, y, 0.035, () => b.roll(a, () => leaf(b, 0.135, 0.075, ['#6fc04a', '#4fa53a'][a > 0 ? 0 : 1])));
    })));
    for (const x of [-0.03, 0.05]) stuff(b, '#ff9440').tube([[x, 0.54, 0.04], [x, 0.43, 0.05]], 0.014, 5);
  });
  return b.build(0.35);
};

export const CREEDS: Record<string, () => MeshData> = {
  'creed:wood': wood,
  'creed:stone': stoneFolk,
  'creed:field': field,
  'creed:hunt': hunt,
  'creed:trade': trade,
  'creed:forge': forge,
  'creed:build': buildFolk,
  'creed:lore': lore,
  'creed:war': war,
  'creed:wall': wallFolk,
  'creed:road': road,
  'creed:thrift': thrift,
  'creed:kin': kin,
  'creed:calm': calm,
};
