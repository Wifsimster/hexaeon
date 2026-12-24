import { along, CREAM, HIDE, rock, ROPE, TAU, THATCH, upright, WHITE, type Spot } from './buildings.ts';
import { WOOD, WOOD_PALE } from './lib/assets/homes.ts';
import type { Vec3 } from './lib/engine/math.ts';
import { Builder, mix, rgb, type MeshData, type Tint } from './lib/engine/mesh.ts';

/**
 * Les ordres, en objets de l'âge de pierre : ce que montrent les boutons. On les voit d'abord grands comme un ongle,
 * alors chacun tient en une silhouette franche, trois ou quatre couleurs, et des proportions grossies.
 *
 * Le studio les photographie d'un peu haut, tournés de `TURN` : `front` les remet face à l'appareil, x vers la droite de
 * l'image et z vers l'œil. Rien n'y bouge au vent, et le fond du bouton est sombre : les contours sont clairs.
 */

type Point = readonly [number, number];
type Line = readonly Point[];

const TURN = 0.62;
const front = (b: Builder, yaw: number, draw: () => void): Builder => b.turn(yaw - TURN, draw);

const FLINT = '#b4c0c8';
const EDGE = '#eef4f6';
const GOLD = '#f2b84c';
const SHINE = '#ffe19a';
const LEATHER = '#a8683a';
const CORD = '#f6e3b0';
const HEART = '#f3d09a';
const SOOT = '#3a2418';
const OCHRE = '#b8381a';

// ------------------------------------------------------------ tailler

/** Une teinte tirée au sort autour de celle-ci, la même pour toute une pièce. */
const hue = (b: Builder, color: string, vary = 0.04): Vec3 => {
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
function paint(b: Builder, line: Line, z: number, color: string, tint: Tint = 0): void {
  b.use(color, { tint, vary: 0, snow: 0 });
  const c = hue(b, color, 0.02);
  for (const t of ears(line)) b.face(t.map((k): Vec3 => [line[k][0], line[k][1], z]), 1, c);
}

/** Une pièce découpée selon un contour, face à +z : ses arêtes rabattues prennent la lumière. */
function plate(b: Builder, line: Line, depth: number, color: string, o: { by?: number; edge?: string; side?: string; tint?: Tint } = {}): void {
  const { by = 0.022, edge = mix(color, '#fff4dc', 0.42), side = mix(color, '#6a3f20', 0.22), tint = 0 } = o;
  const z = depth / 2;
  const inner = inset(line, by);
  paint(b, inner, z, color, tint);
  const [rim, flank] = [hue(b, edge, 0.02), hue(b, side, 0.02)];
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
    b.use(rows[k][2], { vary: 0.045, snow: 0 });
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
        if (pts.length > 2) b.use(x < 0 ? light : color, { vary: 0.02, snow: 0 }).face(x * z < 0 ? pts.reverse() : pts);
      }
    }
  }
}

// ------------------------------------------------------------- lier

const cord = (b: Builder, path: readonly Vec3[], r: number, color = CORD): void => void b.use(color, { vary: 0.04, snow: 0 }).tube(path, r, 6);

/** Une grosse corde à deux brins. */
function rope(b: Builder, path: readonly Vec3[], r: number, twist = 3, color = CORD): void {
  const n = path.length - 1;
  const steps = n * 4;
  for (const s of [0, Math.PI]) {
    const line = Array.from({ length: steps + 1 }, (_, k): Vec3 => {
      const f = (k / steps) * n;
      const i = Math.min(n - 1, Math.floor(f));
      const [x, y, z] = along(path[i], path[i + 1], f - i);
      const a = s + (k / steps) * TAU * twist;
      return [x + Math.cos(a) * r * 0.42, y + Math.cos(a) * r * 0.42, z + Math.sin(a) * r * 0.5];
    });
    b.use(s ? color : mix(color, ROPE, 0.5), { vary: 0.03, snow: 0 }).tube(line, r * 0.68, 5);
  }
}

/** Quelques tours de lien autour de y. */
function wrap(b: Builder, y: number, r: number, turns: number, thick = 0.034, color = CORD): void {
  for (let k = 0; k < turns; k++) {
    b.use(k % 2 ? mix(color, ROPE, 0.4) : color, { vary: 0.03, snow: 0 });
    b.move(0, y + k * thick, 0, () => b.lathe([[r - thick * 0.25, 0], [r + thick * 0.3, thick * 0.5], [r - thick * 0.25, thick]], 9));
  }
}

/** Un tissu d'équipe noué autour de y, ses deux pans tombent devant. */
function sash(b: Builder, y: number, r: number, s = 1): void {
  b.use(WHITE, { tint: 1, vary: 0.02, snow: 0 }).move(0, y, 0, () => b.lathe([[r, -0.055 * s], [r + 0.026 * s, -0.03 * s], [r + 0.026 * s, 0.03 * s], [r, 0.055 * s]], 10));
  for (const [q, long] of [[-1, 0.3], [1, 0.24]] as const) {
    b.move(q * 0.02 * s, y, r + 0.03 * s, () => b.roll(q * 0.42, () => b.pitch(-0.12, () => {
      plate(b, [[-0.03 * s, 0], [-0.075 * s, -long * s], [0, -long * 0.8 * s], [0.075 * s, -long * s], [0.03 * s, 0]], 0.022 * s, q > 0 ? '#ffffff' : '#ece4da', { tint: 1, by: 0.006, edge: '#ffffff', side: '#d8cec4' });
    })));
  }
  b.use('#f4ece4', { tint: 1, vary: 0, snow: 0 }).move(0, y, r + 0.04 * s, () => b.ball(0.055 * s, 0.05 * s, 0.045 * s));
}

// ------------------------------------------------------------- bois

/** Un manche épais, un peu tordu, écorcé, du pied vers le haut. */
function haft(b: Builder, long: number, r: number, color = WOOD_PALE): void {
  b.use(color, { vary: 0.03, snow: 0 }).tube([[0, 0, 0], [r * 0.25, long * 0.3, 0], [-r * 0.2, long * 0.65, 0], [0, long, 0]], [r * 1.18, r * 0.95, r * 0.95, r * 1.05], 9);
  b.use(HEART, { vary: 0, snow: 0 }).move(0, long, 0, () => b.lathe([[r * 1.05, 0], [r * 0.8, r * 0.35], [0, r * 0.45]], 9));
  b.pitch(Math.PI, () => b.lathe([[r * 1.18, 0], [r * 0.8, r * 0.3], [0, r * 0.35]], 9));
}

/** Un rondin : l'écorce, et les cernes aux deux bouts. */
function log(b: Builder, from: Vec3, to: Vec3, r: number, bark = '#a06c40'): void {
  const m = along(from, to, 0.5);
  b.use(bark, { vary: 0.05, snow: 0 }).tube([from, [m[0], m[1] + r * 0.05, m[2]], to], [r, r * 0.95, r], 11);
  for (const [end, start] of [[from, to], [to, from]] as const) {
    upright(b, end, along(start, end, 2), () => {
      const rings: ReadonlyArray<readonly [number, number, string]> = [[r, r * 0.88, mix(bark, SOOT, 0.25)], [r * 0.88, r * 0.62, HEART], [r * 0.62, r * 0.5, '#d49a5c'], [r * 0.5, r * 0.26, HEART], [r * 0.26, 0, '#d49a5c']];
      for (const [r0, r1, c] of rings) b.use(c, { vary: 0, snow: 0 }).lathe([[r0, 0.002], [r1, 0.002]], 11);
    });
  }
}

/** Une masse de pierre au bout de son manche, debout : la tête en travers, tenue par des croisées de corde. */
function maul(b: Builder, long: number, o: { half?: number; r?: number; haft?: number; color?: string; wood?: string } = {}): void {
  const { half = 0.35, r = 0.2, haft: thick = 0.055, color = FLINT, wood = WOOD_PALE } = o;
  haft(b, long, thick, wood);
  const [edge, face] = [mix(color, EDGE, 0.75), mix(color, EDGE, 0.35)];
  const y = long - r * 0.85;
  b.move(0, y, 0, () => {
    b.roll(Math.PI / 2, () => hewn(b, [[0, -half, face], [r * 0.8, -half, face], [r * 1.08, -half + r * 0.3, edge], [r * 0.94, -half * 0.36, color], [r * 0.94, half * 0.36, color], [r * 1.08, half - r * 0.3, color], [r * 0.8, half, edge], [0, half, face]], 9, { rough: 0.045, spin: 0.2 }));
    b.roll(Math.PI / 2, () => b.use(LEATHER, { vary: 0.03, snow: 0 }).lathe([[r * 0.93, -half * 0.26], [r * 1.04, -half * 0.22], [r * 1.04, half * 0.22], [r * 0.93, half * 0.26]], 12));
    for (const s of [-1, 1]) {
      cord(b, Array.from({ length: 13 }, (_, k): Vec3 => {
        const a = (k / 12) * TAU;
        return [Math.sin(a) * s * half * 0.3, Math.sin(a) * r * 1.08, Math.cos(a) * r * 1.1];
      }), r * 0.14);
    }
  });
  wrap(b, y - r * 1.5, thick * 1.05, 3, thick * 0.62);
}

const pebble = (b: Builder, x: number, z: number, r: number, color = '#c9cdc8'): void => rock(b, x, r * 0.62, z, r, color, 1);

// ---------------------------------------------------------- les ordres

/** Bâtir : le marteau debout devant ses rondins. */
const build = (): MeshData => {
  const b = new Builder(1301);
  front(b, -0.12, () => {
    b.turn(0.5, () => {
      log(b, [-0.52, 0.13, -0.2], [0.5, 0.13, -0.2], 0.13);
      log(b, [-0.46, 0.13, 0.08], [0.52, 0.13, 0.08], 0.13, '#b47a48');
    });
    // Une planche entaillée, couchée sur les rondins.
    b.move(0.06, 0.29, -0.08, () => b.turn(-0.42, () => b.pitch(-Math.PI / 2, () => plate(b, [[-0.5, -0.12], [0.5, -0.12], [0.5, 0.12], [0.32, 0.12], [0.32, 0.02], [0.16, 0.02], [0.16, 0.12], [-0.5, 0.12]], 0.07, '#e2b273'))));
    b.move(0.1, 0.02, 0.36, () => b.roll(0.16, () => b.pitch(-0.1, () => b.turn(0.22, () => {
      maul(b, 1.18, { half: 0.4, r: 0.215, haft: 0.062 });
      sash(b, 0.62, 0.062, 0.9);
    }))));
  });
  return b.build(0.45);
};

/** Réparer : une planche rompue, recousue comme une plaie. */
const repair = (): MeshData => {
  const b = new Builder(1302);
  const wood = '#d6a065';
  front(b, -0.2, () => b.pitch(-0.2, () => b.move(0, 0.66, 0, () => b.roll(0.56, () => {
    const halves: Line[] = [
      [[-0.7, -0.33], [-0.03, -0.35], [-0.12, -0.17], [0, -0.02], [-0.11, 0.13], [-0.02, 0.35], [-0.68, 0.33], [-0.73, 0.12], [-0.67, -0.06]],
      [[0.09, -0.35], [0.71, -0.32], [0.68, -0.1], [0.74, 0.08], [0.69, 0.34], [0.1, 0.35], [0.01, 0.13], [0.12, -0.02], [0, -0.17]],
    ];
    halves.forEach((line, k) => b.roll(k ? -0.03 : 0.03, () => plate(b, line, 0.16, k ? mix(wood, '#f0c88c', 0.4) : wood, { by: 0.03 })));
    b.move(0, 0, -0.04, () => plate(b, [[-0.2, -0.3], [0.2, -0.3], [0.2, 0.3], [-0.2, 0.3]], 0.02, SOOT, { by: 0 }));
    // Le fil du bois, et deux vieux clous de bois.
    for (const [y, x0, x1] of [[-0.25, -0.6, -0.34], [0.25, -0.58, -0.36], [0.05, -0.64, -0.42], [0.24, 0.42, 0.6], [-0.22, 0.38, 0.62], [0.05, 0.44, 0.62]]) paint(b, [[x0, y - 0.008], [(x0 + x1) / 2, y - 0.014], [x1, y], [(x0 + x1) / 2, y + 0.012], [x0, y + 0.006]], 0.084, '#a9713d');
    // Trois gros points : la corde sort d'un trou, passe la fente et se noue à sa cheville.
    for (const y of [-0.215, 0, 0.215]) {
      b.use(SOOT, { vary: 0, snow: 0 }).move(-0.27, y - 0.045, 0.083, () => b.pitch(Math.PI / 2, () => b.lathe([[0.062, 0], [0, 0.002]], 9)));
      rope(b, [[-0.27, y - 0.045, 0.03], [-0.2, y - 0.035, 0.135], [0, y, 0.16], [0.2, y + 0.035, 0.135], [0.28, y + 0.045, 0.1]], 0.058, 2.5, '#fff3cf');
      b.move(0.29, y + 0.045, 0.06, () => b.pitch(Math.PI / 2, () => {
        b.use('#94582f', { vary: 0.03, snow: 0 }).lathe([[0.05, 0], [0.044, 0.15]], 8);
        b.use(HEART, { vary: 0, snow: 0 }).lathe([[0.044, 0.15], [0.03, 0.168], [0, 0.17]], 8);
        b.use('#fff3cf', { vary: 0, snow: 0 }).lathe([[0.05, 0.03], [0.078, 0.055], [0.05, 0.08]], 9);
      }));
    }
  }))));
  // Le petit maillet, tout en bois.
  front(b, -0.2, () => b.move(0.34, 0.15, 0.24, () => b.pitch(0.12, () => b.roll(-0.5, () => b.turn(0.3, () => {
    haft(b, 0.6, 0.04, HEART);
    b.roll(Math.PI / 2, () => {
      b.use('#b87442', { vary: 0.03, snow: 0 }).lathe([[0, -0.22], [0.11, -0.22], [0.14, -0.19], [0.145, 0], [0.14, 0.19], [0.11, 0.22], [0, 0.22]], 11);
      for (const y of [-0.15, 0.12]) b.use(CORD, { vary: 0.02, snow: 0 }).move(0, y, 0, () => b.lathe([[0.14, 0], [0.158, 0.015], [0.14, 0.03]], 11));
    });
  })))));
  return b.build(0.45);
};

/** Attaquer : une hache large et une épée, croisées. */
const attack = (): MeshData => {
  const b = new Builder(1303);
  front(b, -0.1, () => {
    const cross: Vec3 = [0, 0.56, 0];
    b.move(cross[0], cross[1], cross[2], () => {
      b.roll(0.72, () => b.move(0, -0.68, -0.06, () => {
        // L'épée, en feuille de laurier.
        b.use(SHINE, { vary: 0, snow: 0 }).move(0, 0.03, 0, () => b.ball(0.075, 0.06, 0.06));
        b.use('#a8683a', { vary: 0.02, snow: 0 }).tube([[0, 0.06, 0], [0, 0.3, 0]], 0.05, 8);
        wrap(b, 0.08, 0.05, 4, 0.045, '#e0a469');
        plate(b, soft([[-0.2, 0.27], [0.2, 0.27], [0.22, 0.33], [0.08, 0.37], [-0.08, 0.37], [-0.22, 0.33]]), 0.1, GOLD, { edge: SHINE });
        blade(b, [[0.34, 0.1, 0.04], [0.6, 0.095, 0.042], [0.98, 0.145, 0.042], [1.18, 0.125, 0.034], [1.47, 0, 0]], '#eeb452', '#ffeeb4');
      }));
      b.roll(-0.72, () => b.move(0, -0.68, 0.07, () => {
        haft(b, 1.42, 0.05);
        // Le fer : la pierre grise, puis le tranchant blanc.
        b.move(0, 1.18, 0, () => {
          plate(b, soft([[-0.17, -0.09], [0.06, -0.11], [0.2, -0.2], [0.33, -0.31], [0.4, -0.1], [0.4, 0.1], [0.33, 0.31], [0.2, 0.2], [0.06, 0.11], [-0.17, 0.09]]), 0.14, FLINT, { by: 0.04, edge: '#d5dee3' });
          plate(b, soft([[0.27, -0.3], [0.33, -0.35], [0.43, -0.17], [0.46, 0], [0.43, 0.17], [0.33, 0.35], [0.27, 0.3], [0.36, 0]]), 0.09, EDGE, { by: 0.03, edge: '#ffffff', side: '#c4d0d6' });
        });
        for (const s of [-1, 1]) cord(b, Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8) * TAU; return [Math.sin(a) * 0.075 + 0.01, 1.18 + s * Math.sin(a) * 0.13, Math.cos(a) * 0.09]; }), 0.022);
        wrap(b, 1.0, 0.05, 2, 0.036);
      }));
      b.move(0, 0.0, 0.06, () => sash(b, 0, 0.09, 1.5));
    });
  });
  return b.build(0.35);
};

/** Une botte de fourrure, la pointe vers +z, la semelle à y = 0. */
function boot(b: Builder): void {
  const sole: Line = soft([[-0.1, -0.2], [0.1, -0.2], [0.12, 0], [0.16, 0.2], [0.13, 0.4], [0, 0.46], [-0.13, 0.4], [-0.16, 0.2], [-0.12, 0]]);
  b.within([1, 0, 0, 0, 0, 0, 1, 0.035, 0, -1, 0, 0], () => plate(b, sole.map(([x, y]): Point => [x, -y]).reverse(), 0.07, '#f0d6a2', { by: 0.012, side: '#e6c78e' }));
  const skin = '#c67f42';
  b.use(skin, { vary: 0.01, snow: 0 });
  b.move(0, 0.13, 0.2, () => b.ball(0.15, 0.125, 0.235, { detail: 2, shape: (v) => (v[1] < 0 ? 0.92 : 1) }));
  b.move(0, 0.15, -0.05, () => b.ball(0.137, 0.14, 0.152, { detail: 1 }));
  b.tube([[0, 0.14, 0.0], [0, 0.34, -0.045], [0, 0.68, -0.05]], [0.15, 0.132, 0.158], 11);
  // Les lanières croisées, et le lien d'équipe.
  for (const y of [0.2, 0.31]) for (const s of [-1, 1]) cord(b, Array.from({ length: 6 }, (_, k): Vec3 => { const a = -1.7 + (k / 5) * 3.4; return [Math.sin(a) * 0.142, y + 0.06 + s * Math.sin(a) * 0.06, Math.cos(a) * 0.15 - 0.03 + (0.31 - y) * 0.5 * Math.max(0, Math.cos(a))]; }), 0.018);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0 }).move(0, 0.5, -0.05, () => b.lathe([[0.14, 0], [0.17, 0.014], [0.174, 0.09], [0.14, 0.105]], 12));
  // Le revers de fourrure, en mèches.
  b.use('#efe0c4', { vary: 0, snow: 0 }).move(0, 0.66, -0.05, () => b.lathe([[0.15, 0], [0.19, 0.05], [0.18, 0.15], [0.12, 0.17]], 12));
  b.use('#7a4a2b', { vary: 0, snow: 0 }).move(0, 0.81, -0.05, () => b.lathe([[0.14, 0], [0, -0.03]], 12));
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 13; k++) {
      const a = ((k + row / 2) / 13) * TAU;
      const [x, z] = [Math.sin(a), Math.cos(a)];
      b.use(['#fff6e2', '#ead6b2', '#f8e8c8'][(k + row) % 3], { vary: 0.03, snow: 0 }).blade([x * 0.168, 0.85 - row * 0.065, z * 0.168 - 0.05], [x * 0.55, -1, z * 0.55], 0.14, 0.12, [x, 0.6, z]);
    }
  }
}

/** Se déplacer : deux bottes en pleine marche, et la trace qu'elles laissent. */
const move = (): MeshData => {
  const b = new Builder(1304);
  front(b, 0, () => b.turn(1.12, () => {
    b.move(0.15, 0, 0.12, () => b.pitch(-0.26, () => b.move(0, 0.02, 0.2, () => boot(b))));
    b.move(-0.18, 0, -0.04, () => b.pitch(0.5, () => b.move(0, 0, -0.42, () => boot(b))));
    // L'empreinte : la plante et le talon.
    b.within([1.1, 0, 0, -0.62, 0, 0, 1, 0.02, 0, -1.1, 0, -0.14], () => {
      plate(b, soft([[-0.14, -0.3], [0, -0.36], [0.14, -0.3], [0.16, -0.14], [0.11, 0], [-0.11, 0], [-0.16, -0.14]]), 0.04, '#e3c48c', { by: 0.01 });
      plate(b, soft([[-0.11, 0.05], [0.11, 0.05], [0.12, 0.17], [0, 0.23], [-0.12, 0.17]]), 0.04, '#e3c48c', { by: 0.01 });
    });
  }));
  return b.build(0.4);
};

/** Une planche fléchée, sa pointe vers +x, son milieu à l'origine. */
function sign(b: Builder, long: number, high: number, color: string): void {
  const [l, h] = [long / 2, high / 2];
  plate(b, [[-l, -h], [l - h * 1.3, -h * 1.04], [l - h * 1.3, -h * 1.5], [l, 0], [l - h * 1.3, h * 1.5], [l - h * 1.3, h], [-l, h * 1.04], [-l + h * 0.55, 0]], 0.12, color, { by: 0.028 });
  for (const [y, x0, x1] of [[0.4, -0.7, 0.1], [-0.35, -0.5, 0.35]]) paint(b, [[l * x0, h * y - 0.007], [l * x1, h * y - 0.004], [l * x1 + 0.03, h * y + 0.004], [l * x0, h * y + 0.007]], 0.063, mix(color, '#7a4a24', 0.45));
}

/** Patrouiller : aller d'un côté, revenir de l'autre. */
const patrol = (): MeshData => {
  const b = new Builder(1305);
  front(b, -0.18, () => {
    haft(b, 1.42, 0.058, '#b98050');
    b.move(0.1, 0.88, 0.1, () => b.turn(0.12, () => b.roll(0.04, () => sign(b, 1.04, 0.3, '#f6cd90'))));
    b.move(-0.1, 0.47, 0.1, () => b.turn(-0.12, () => b.roll(0.05, () => b.within([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0], () => sign(b, 1.04, 0.3, '#dc9350')))));
    const flag: Spot = (u, v) => [0.05 + u * 0.46, 1.38 - (1 - v) * 0.26 * (1 - u * 0.96) - u * 0.1 + Math.sin(u * 5) * 0.02, Math.sin(u * 6) * 0.04 * u];
    sail(b, flag, 6, 1, () => 0);
    wrap(b, 1.16, 0.06, 1, 0.034);
    wrap(b, 1.33, 0.06, 1, 0.034);
    for (const [x, z, r] of [[-0.17, 0.12, 0.14], [0.17, 0.14, 0.13], [0.0, 0.24, 0.11]]) pebble(b, x, z, r);
  });
  return b.build(0.4);
};

/** Tenir la position : le bouclier planté, la lance derrière. */
const hold = (): MeshData => {
  const b = new Builder(1306);
  front(b, -0.25, () => {
    b.move(0.34, 0, -0.16, () => b.roll(-0.12, () => {
      haft(b, 1.0, 0.042);
      b.move(0, 0.97, 0, () => blade(b, [[0, 0.04, 0.04], [0.1, 0.13, 0.05], [0.2, 0.115, 0.045], [0.42, 0, 0]], FLINT, EDGE));
      wrap(b, 0.88, 0.043, 4, 0.032);
    }));
    b.move(-0.04, 0.55, 0.06, () => b.pitch(-0.14, () => b.pitch(Math.PI / 2, () => {
      const r = 0.56;
      const bulge = (q: number): number => 0.13 * (1 - q * q);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0 }).lathe([0.92, 0.76, 0.6, 0.45, 0.3].map((q) => [q * r, bulge(q)] as const), 26);
      b.use(GOLD, { vary: 0, snow: 0 }).lathe([[0, -0.03], [r * 0.95, -0.03], [r * 1.02, 0], [r * 1.0, 0.04], [r * 0.9, 0.045], [r * 0.88, 0.02]], 26);
      b.use(SHINE, { vary: 0, snow: 0 }).lathe([[r * 0.34, bulge(0.3) - 0.01], [r * 0.32, bulge(0.3) + 0.03], [r * 0.18, bulge(0.3) + 0.08], [0, bulge(0.3) + 0.1]], 16);
      // Quatre rayons clairs, comme sur les vrais.
      b.use(CREAM, { vary: 0, snow: 0 });
      for (let k = 0; k < 4; k++) {
        const spot = (a: number, q: number): Vec3 => [Math.sin(a) * q * r, bulge(q) + 0.008, Math.cos(a) * q * r];
        const a = (k + 0.5) * (TAU / 4);
        for (let j = 0; j < 4; j++) {
          const [q0, q1] = [0.3 + j * 0.152, 0.452 + j * 0.152];
          for (const [u, v] of [[-0.3, -0.1], [-0.1, 0.1], [0.1, 0.3]]) b.face([spot(a + u, q0), spot(a + u, q1), spot(a + v, q1), spot(a + v, q0)]);
        }
      }
      for (let k = 0; k < 10; k++) b.use(SHINE, { vary: 0, snow: 0 }).move(Math.sin((k / 10) * TAU) * r * 0.955, 0.045, Math.cos((k / 10) * TAU) * r * 0.955, () => b.ball(0.026, 0.02, 0.026, { detail: 0 }));
    })));
    for (const [x, z, r] of [[-0.34, 0.24, 0.15], [0.02, 0.32, 0.13], [0.32, 0.22, 0.17]]) pebble(b, x, z, r);
  });
  return b.build(0.4);
};

/** Une main ouverte, le poignet en bas, la paume autour de l'origine. */
function hand(s: number): Line {
  const out: Point[] = [];
  for (const [a, r0, long, w] of [[-0.52, 0.19, 0.24, 0.05], [-0.21, 0.21, 0.35, 0.056], [0.06, 0.21, 0.4, 0.058], [0.34, 0.2, 0.33, 0.056], [1.08, 0.13, 0.3, 0.062]]) {
    const at = (x: number, y: number): Point => [(x * Math.cos(a) + y * Math.sin(a)) * s, (y * Math.cos(a) - x * Math.sin(a)) * s];
    out.push(at(-w * 0.85, r0));
    for (let k = 0; k <= 4; k++) out.push(at(-Math.cos((k / 4) * Math.PI) * w, r0 + long - w + Math.sin((k / 4) * Math.PI) * w));
    out.push(at(w * 0.85, r0));
  }
  for (const [x, y] of [[0.17, -0.05], [0.14, -0.16], [0.07, -0.22], [-0.08, -0.22], [-0.16, -0.14], [-0.18, 0]]) out.push([x * s, y * s]);
  return soft(out.reverse());
}

/** Arrêter : une main d'ocre sur une pierre levée. */
const stop = (): MeshData => {
  const b = new Builder(1307);
  front(b, -0.2, () => {
    b.pitch(-0.06, () => {
      plate(b, soft([[-0.46, 0], [0.47, 0], [0.5, 0.5], [0.45, 0.98], [0.22, 1.22], [-0.16, 1.26], [-0.44, 1.05], [-0.5, 0.5]]), 0.26, '#d9d2c4', { by: 0.05, edge: '#f6f0e4', side: '#a9a294' });
      for (const line of [[[-0.44, 0.86], [-0.37, 0.8], [-0.36, 0.7], [-0.385, 0.79]], [[0.45, 0.3], [0.38, 0.34], [0.33, 0.27], [0.39, 0.32]]] as const) paint(b, [...line].reverse(), 0.134, '#a9a08e');
      b.move(-0.04, 0.49, 0, () => {
        paint(b, hand(1.17), 0.137, OCHRE);
        for (let k = 0; k < 16; k++) {
          const a = b.random() * TAU;
          const r = 0.42 + b.random() * 0.1;
          const [x, y, q] = [Math.sin(a) * r * 0.86, Math.cos(a) * r * 1.1 + 0.08, 0.008 + b.random() * 0.012];
          if (y > -0.4) paint(b, Array.from({ length: 6 }, (_, i): Point => [x + Math.cos((i / 6) * TAU) * q, y + Math.sin((i / 6) * TAU) * q]), 0.137, '#cf6a48');
        }
      });
    });
    for (const [x, z, r] of [[-0.42, 0.18, 0.12], [0.44, 0.16, 0.14]]) pebble(b, x, z, r, '#b9b2a4');
    // Des brins d'herbe qui ne bougent pas : sinon l'automne les dorerait sur la photo.
    for (const x of [-0.24, 0.24]) {
      for (let k = 0; k < 5; k++) {
        const a = k * 1.3 + x;
        b.use(k % 2 ? '#8fb048' : '#b4d05e', { vary: 0.08, snow: 0 }).blade([x + Math.cos(a) * 0.02, 0, 0.2 + Math.sin(a) * 0.02], [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], 0.13 + b.random() * 0.06, 0.04, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4]);
      }
    }
  });
  return b.build(0.35);
};

/** Explorer : l'île peinte sur une peau, entre ses deux bâtons. */
const explore = (): MeshData => {
  const b = new Builder(1308);
  front(b, -0.1, () => b.move(0, 0.12, 0.2, () => b.pitch(-0.42, () => {
    const hide = '#e3bd86';
    const wavy = (y: number, s: number): Point[] => Array.from({ length: 9 }, (_, k): Point => [s * (-0.54 + k * 0.135), y + Math.sin(k * 1.9 + y * 3) * 0.022]);
    plate(b, [...wavy(0, 1), ...wavy(1.0, -1)], 0.03, hide, { by: 0.01, edge: '#f6dcb0' });
    // La mer, un liseré d'écume, le sable, puis la terre.
    const isle: Line = [[-0.31, 0.3], [-0.12, 0.2], [0.08, 0.27], [0.27, 0.22], [0.36, 0.4], [0.3, 0.6], [0.34, 0.76], [0.14, 0.83], [-0.02, 0.72], [-0.2, 0.8], [-0.35, 0.68], [-0.28, 0.5]];
    paint(b, soft([[-0.46, 0.08], [-0.2, 0.06], [0.2, 0.09], [0.46, 0.06], [0.47, 0.5], [0.46, 0.93], [0.1, 0.92], [-0.2, 0.95], [-0.46, 0.92], [-0.44, 0.5]]), 0.02, '#2f8fd0');
    paint(b, soft(inset(isle, -0.055), 2), 0.024, '#8fdcee');
    paint(b, soft(inset(isle, -0.02), 2), 0.028, '#ffe9b0');
    paint(b, soft(inset(isle, 0.012), 2), 0.032, '#6fbf46');
    // Trois vagues, les bois et la montagne.
    for (const [x, y] of [[-0.36, 0.87], [0.3, 0.14], [-0.02, 0.13], [0.37, 0.865]]) for (const s of [-1, 1]) paint(b, [[x + s * 0.025 - 0.028, y - 0.004], [x + s * 0.025, y + 0.012], [x + s * 0.025 + 0.028, y - 0.004], [x + s * 0.025, y + 0.026]], 0.024, '#bfeaf6');
    for (const [x, y] of [[-0.2, 0.66], [-0.27, 0.61], [-0.13, 0.62], [0.2, 0.34], [0.27, 0.38]]) paint(b, [[x - 0.045, y - 0.03], [x + 0.045, y - 0.03], [x, y + 0.07]], 0.036, '#3c8a3a');
    paint(b, [[-0.11, 0.52], [0.05, 0.52], [-0.03, 0.68]], 0.036, '#a98262');
    paint(b, [[-0.063, 0.614], [-0.03, 0.6], [0.003, 0.614], [-0.03, 0.68]], 0.04, '#ffffff');
    // Le chemin, puis la croix.
    const way: Point[] = [[-0.4, 0.16], [-0.3, 0.24], [-0.2, 0.34], [-0.12, 0.44], [0.0, 0.46], [0.11, 0.47], [0.17, 0.56]];
    const dash = ([x, y]: Point, [u, v]: Point, w: number, z: number, color: string): void => {
      const l = Math.hypot(u - x, v - y);
      const [p, q] = [((u - x) / l) * w, ((v - y) / l) * w];
      paint(b, [[x + q, y - p], [u + q, v - p], [u - q, v + p], [x - q, y + p]], z, color);
    };
    for (let k = 1; k < way.length; k++) {
      const [p, q] = [way[k - 1], way[k]];
      const at = (f: number): Point => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
      dash(at(0.08), at(0.78), 0.032, 0.044, '#fff3d0');
      dash(at(0.16), at(0.7), 0.02, 0.048, '#d8261a');
    }
    const [cx, cy, l] = [0.21, 0.67, 0.115];
    for (const s of [-1, 1]) dash([cx - l * 1.18, cy - s * l * 1.18], [cx + l * 1.18, cy + s * l * 1.18], 0.055, 0.044, '#fff3d0');
    for (const s of [-1, 1]) dash([cx - l, cy - s * l], [cx + l, cy + s * l], 0.036, 0.05, '#d8261a');
    // La peau s'enroule sur les bâtons.
    for (const s of [-1, 1]) {
      b.move(s * 0.57, 0, 0.03, () => {
        b.use(HIDE[0], { vary: 0, snow: 0 }).lathe([[0.03, -0.005], [0.09, 0.0], [0.098, 0.5], [0.09, 1.0]], 13);
        // Les tours de la peau, vus par le bout.
        for (const [r0, r1, c] of [[0.09, 0.076, '#f6dcb0'], [0.076, 0.062, '#a97848'], [0.062, 0.03, '#f6dcb0']] as const) b.use(c, { vary: 0, snow: 0 }).lathe([[r0, 1.0], [r1, 1.001]], 13);
        for (const y of [0.1, 0.86]) wrap(b, y, 0.094, 1, 0.036);
        b.move(0, -0.13, 0, () => haft(b, 1.27, 0.042, WOOD));
        for (const y of [-0.13, 1.14]) b.use(HEART, { vary: 0, snow: 0 }).move(0, y, 0, () => b.ball(0.065, 0.05, 0.065));
      });
    }
  })));
  return b.build(0.4);
};

/** Point de ralliement : le grand fanion dans son tas de pierres. */
const rally = (): MeshData => {
  const b = new Builder(1309);
  front(b, -0.15, () => {
    b.move(-0.2, 0, 0, () => {
      b.move(0, 0.05, 0, () => haft(b, 1.42, 0.042));
      b.use(GOLD, { vary: 0, snow: 0 }).move(0, 1.53, 0, () => b.ball(0.07));
      const flag: Spot = (u, v) => [0.03 + u * (0.92 - 0.26 * (1 - Math.abs(v * 2 - 1)) * u ** 3), 0.8 + v * 0.64 - u * 0.05 + Math.sin(u * 5) * 0.03, Math.sin(u * 6.5) * 0.07 * (0.3 + u)];
      sail(b, flag, 12, 4, (i) => (i === 7 || i === 9 ? 1 : 0));
      wrap(b, 0.82, 0.043, 2, 0.03);
      wrap(b, 1.34, 0.043, 2, 0.03);
    });
    const stones: ReadonlyArray<readonly [number, number, number, number]> = [[-0.46, 0.12, 0.02, 0.17], [-0.24, 0.12, 0.24, 0.18], [0.04, 0.11, 0.24, 0.16], [0.2, 0.12, 0.02, 0.17], [-0.3, 0.11, -0.22, 0.17], [0.02, 0.11, -0.2, 0.17], [-0.32, 0.3, 0.06, 0.15], [-0.08, 0.3, 0.12, 0.15], [-0.1, 0.29, -0.1, 0.14]];
    stones.forEach(([x, y, z, r], k) => rock(b, x, y, z, r, ['#c9cdc8', '#aeb4b3', '#d8d3c6'][k % 3], 1));
  });
  return b.build(0.45);
};

/** Une toile d'équipe vue des deux côtés ; `light` dit quels lés sont clairs. */
function sail(b: Builder, spot: Spot, nu: number, nv: number, light: (i: number, j: number) => number): void {
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const quad = [spot(i / nu, j / nv), spot((i + 1) / nu, j / nv), spot((i + 1) / nu, (j + 1) / nv), spot(i / nu, (j + 1) / nv)];
      if (light(i, j)) b.use(CREAM, { vary: 0, snow: 0 });
      else b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
      b.face(quad).face(quad.map(([x, y, z]): Vec3 => [x, y, z - 0.014]).reverse(), 0.85);
    }
  }
}

/** Démolir : des planches brisées, du chaume, et la masse par-dessus. */
const raze = (): MeshData => {
  const b = new Builder(1310);
  front(b, 0, () => {
    // Le chaume, affaissé.
    b.use(THATCH.low, { vary: 0.03, snow: 0 }).lathe([[0.56, 0], [0.47, 0.13], [0.24, 0.24], [0, 0.27]], 13, { rough: 0.08 });
    for (let k = 0; k < 44; k++) {
      const a = k * 2.4;
      const f = Math.sqrt((k + 0.5) / 44);
      const [x, z] = [Math.sin(a), Math.cos(a)];
      b.use(k % 3 ? THATCH.high : '#e2b04f', { vary: 0.06, snow: 0 }).blade([x * f * 0.42, 0.27 * (1 - f * f) + 0.06, z * f * 0.42], [x + (b.random() - 0.5) * 0.5, 0.12 - f * 0.75, z + (b.random() - 0.5) * 0.5], 0.27, 0.12, [x * 0.5, 1, z * 0.5]);
    }
    // Les planches, rompues en éclats.
    const shard = (x: number, z: number, lean: number, back: number, long: number, w: number, color: string): void => {
      b.move(x, 0.04, z, () => b.pitch(back, () => b.roll(lean, () => {
        plate(b, [[-w, 0], [w, 0], [w, long * 0.82], [w * 0.62, long * 0.74], [w * 0.32, long], [-w * 0.1, long * 0.76], [-w * 0.5, long * 0.92], [-w, long * 0.68]], 0.1, color, { by: 0.026, edge: '#ffe2b0' });
      })));
    };
    shard(0.0, -0.26, 0.06, -0.1, 1.1, 0.15, '#b97b46');
    shard(0.2, -0.18, -0.56, -0.04, 1.02, 0.15, '#cf9256');
    shard(0.3, 0.06, -1.12, 0.05, 0.74, 0.12, '#b97b46');
    shard(-0.2, 0.12, 1.28, 0.1, 0.52, 0.12, '#cf9256');
    // Un lambeau d'étoffe pris dessous.
    b.move(-0.3, 0.15, 0.36, () => b.turn(-0.2, () => b.pitch(-0.9, () => plate(b, [[-0.14, 0.12], [-0.16, -0.12], [-0.06, -0.06], [0.02, -0.16], [0.1, -0.05], [0.18, -0.12], [0.14, 0.14]], 0.02, '#ffffff', { tint: 1, by: 0.006, edge: '#ffffff', side: '#d8cec4' }))));
    // La masse, la tête dans les débris.
    b.move(0.13, 0.38, 0.44, () => b.turn(-0.1, () => b.roll(-2.36, () => b.move(0, -1.05, 0, () => maul(b, 1.22, { half: 0.39, r: 0.21, haft: 0.06, color: '#a9b7c1', wood: '#f0cc98' })))));
  });
  return b.build(0.45);
};

/** Retour : une flèche de bois vers la gauche. */
const back = (): MeshData => {
  const b = new Builder(1311);
  front(b, -0.18, () => {
    log(b, [0.12, 0, -0.02], [0.12, 0.5, -0.02], 0.1);
    for (const [x, z, r] of [[-0.06, 0.12, 0.12], [0.28, 0.1, 0.13], [0.12, 0.2, 0.09]]) pebble(b, x, z, r);
    b.move(0, 0.74, 0.02, () => {
      const arrow: Line = [[-0.68, 0], [-0.12, -0.44], [-0.12, -0.18], [0.56, -0.2], [0.44, 0], [0.56, 0.2], [-0.12, 0.18], [-0.12, 0.44]];
      plate(b, arrow, 0.2, '#e0a55e', { by: 0.045, edge: '#ffe0a6', side: '#b0713a' });
      // Un sillon rouge qui suit le contour.
      const groove = inset(arrow, 0.095);
      paint(b, groove, 0.104, OCHRE);
      paint(b, inset(arrow, 0.13), 0.108, '#f0be7a');
    });
  });
  return b.build(0.35);
};

/** Quelqu'un sans travail : son chapeau sur une souche, son bâton à côté. */
const sleep = (): MeshData => {
  const b = new Builder(1312);
  front(b, 0, () => {
    // La souche, ses pans d'écorce et ses racines.
    const bark = '#b0733f';
    b.move(-0.04, 0, 0, () => {
      hewn(b, [[0.47, 0, bark], [0.41, 0.12, bark], [0.38, 0.3, mix(bark, HEART, 0.12)], [0.4, 0.5, mix(bark, HEART, 0.2)], [0.37, 0.53, mix(bark, HEART, 0.6)]], 15, { rough: 0.05 });
      for (const [a, long] of [[-0.9, 0.62], [0.35, 0.6], [1.35, 0.62], [2.9, 0.6], [4.2, 0.6]]) {
        const at = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
        b.use(mix(bark, HEART, 0.14), { vary: 0.04, snow: 0 }).tube([at(long, 0.0), at(0.47, 0.07), at(0.36, 0.3)], [0.035, 0.085, 0.06], 7);
      }
      b.move(0, 0.532, 0, () => { for (const [r0, r1, c] of [[0.39, 0.27, HEART], [0.27, 0.235, '#d49a5c'], [0.235, 0.13, HEART], [0.13, 0, '#d49a5c']] as const) b.use(c, { vary: 0, snow: 0 }).lathe([[r0, 0], [r1, 0.004]], 16); });
    });
    // Le chapeau de paille, posé de guingois.
    b.move(0.13, 0.65, 0.05, () => b.roll(-0.24, () => b.pitch(0.14, () => {
      for (let k = 0; k < 4; k++) {
        const r = 0.22 + k * 0.062;
        b.use(k % 2 ? '#e2b85e' : '#f8dc90', { vary: 0.01, snow: 0 }).lathe([[r, 0.0 - k * 0.012], [r + 0.072, -0.016 - k * 0.012], [r + 0.072, 0.004 - k * 0.012], [r + 0.035, 0.024 - k * 0.012], [r, 0.016 - k * 0.012]], 18);
      }
      b.use(WHITE, { tint: 1, vary: 0, snow: 0 }).lathe([[0.24, 0.01], [0.262, 0.02], [0.256, 0.11], [0.23, 0.115]], 18);
      const top = [[0.243, 0.1], [0.23, 0.18], [0.18, 0.235], [0.1, 0.26], [0, 0.265]] as const;
      for (let k = 1; k < top.length; k++) b.use(k % 2 ? '#f8dc90' : '#e2b85e', { vary: 0.01, snow: 0 }).lathe([top[k - 1], top[k], [top[k][0] * 0.95, top[k][1] - 0.01]], 18);
    })));
    // Le bâton de marche, appuyé contre elle, une feuille encore verte.
    b.use('#e6bd86', { vary: 0, snow: 0 }).tube([[-0.68, 0, 0.2], [-0.6, 0.4, 0.04], [-0.5, 0.8, -0.14], [-0.46, 0.96, -0.2], [-0.35, 1.07, -0.22], [-0.23, 1.05, -0.2], [-0.2, 0.95, -0.18]], [0.048, 0.046, 0.05, 0.054, 0.054, 0.05, 0.036], 8);
    b.use('#9bdc50', { vary: 0, snow: 0 }).blade([-0.54, 0.7, -0.08], [-0.7, 0.8, 0.3], 0.2, 0.13, [0.3, 1, 0.6]);
  });
  return b.build(0.45);
};

export const ORDERS: Record<string, () => MeshData> = {
  'order:build': build,
  'order:repair': repair,
  'order:attack': attack,
  'order:move': move,
  'order:patrol': patrol,
  'order:hold': hold,
  'order:stop': stop,
  'order:explore': explore,
  'order:rally': rally,
  'order:raze': raze,
  'order:back': back,
  'order:sleep': sleep,
};
