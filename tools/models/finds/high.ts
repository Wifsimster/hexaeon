import { along, CREAM, rock, ROPE, TAU, upright } from '../buildings.ts';
import { bar, loft, oblong } from '../epochs.ts';
import { cross, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb, type Glow, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Les découvertes de la montagne et du volcan, une par époque : de la pierre aux étoiles.
 * La montagne se lit à son granit clair, son mélèze et sa neige ; le volcan à son basalte aux arêtes pâles et à sa braise.
 * Même méthode que les ordres : `front` tourne l'objet face à l'appareil, x vers la droite de l'image, z vers l'œil.
 */

type Point = readonly [number, number];
type Line = readonly Point[];
type Tone = readonly [number, number, number];

const TURN = 0.62;
const front = (b: Builder, yaw: number, draw: () => void): Builder => b.turn(yaw - TURN, draw);

// ------------------------------------------------------------ matières

/** Le soleil est doré : la pierre et la neige se peignent plus bleues qu'on ne les veut. */
const GRANITE = ['#9dadbe', '#8a9bae', '#aebdcb', '#7d8ea2'] as const;
const GRANITE_EDGE = '#cddbe8';
const GRANITE_TOP = '#b4c4d5';
const STONES = ['#dcd5c7', '#c8c0b2', '#b6ada1', '#d3c5b1'] as const;
const LARCH = ['#c47d44', '#b06d3a', '#d6955a'] as const;
const LARCH_PALE = '#e8b378';
const GRASS = ['#8fb048', '#b4d05e'] as const;
const SNOW = '#e6f2ff';
const CORD = '#f6e3b0';
const HEART = '#f3d09a';
const SOOT = '#33231b';
const BRONZE = '#e0983c';
const SHINE = '#ffdf98';
const BRASS = '#efb44e';
const CHROME = '#d3dce0';
const MINT = '#7ecfb6';
const WARM = '#ffb04a';
const CERAMIC = '#f6f3ee';
const GOLD = '#e8b355';
const ICE = '#8fe3f7';
/** Le basalte est clair pour du noir : c'est à ce prix qu'il se lit sur un fond sombre. */
const BASALT = ['#7d737b', '#6b626a', '#8c8289', '#746a72'] as const;
const BASALT_EDGE = '#c4b8b4';
const BASALT_TOP = '#9a9096';
const EMBER = '#ff6a1c';
const MOLTEN = '#ffc04a';
const CUT = '#2a2229';

// -------------------------------------------------------------- outils

/** Rien ici ne prend la neige : `use` avec des réglages de photo. */
const dye = (b: Builder, color: string, vary = 0.02, glow: Glow = 0): Builder => b.use(color, { vary, glow, snow: 0 });
const pick = <T>(b: Builder, of: readonly T[]): T => of[Math.floor(b.random() * of.length) % of.length];

/** Une teinte tirée au sort autour de celle-ci, la même pour toute une pièce. */
const hue = (b: Builder, color: string, vary = 0.04): Tone => {
  const k = 1 + (b.random() - 0.5) * 2 * vary;
  const [x, y, z] = rgb(color);
  return [Math.min(255, x * k), Math.min(255, y * k), Math.min(255, z * k)];
};

const area = (line: Line): number => line.reduce((s, [x, y], k) => { const [u, v] = line[(k + 1) % line.length]; return s + x * v - u * y; }, 0);
/** Le même contour, dans le sens attendu : à gauche, vu de +z. */
const ccw = (line: Line): Line => (area(line) < 0 ? [...line].reverse() : line);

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

/** Un contour, même creux, en triangles. */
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
function paint(b: Builder, shape: Line, z: number, color: string, glow: Glow = 0): void {
  const line = ccw(shape);
  dye(b, color, 0, glow);
  const c = hue(b, color, 0.02);
  for (const t of ears(line)) b.face(t.map((k): Vec3 => [line[k][0], line[k][1], z]), 1, c);
}

/** Une pièce découpée selon un contour, face à +z : ses arêtes rabattues prennent la lumière. */
function plate(b: Builder, shape: Line, depth: number, color: string, o: { by?: number; edge?: string; side?: string; glow?: Glow } = {}): void {
  const { by = 0.022, edge = mix(color, '#fff4dc', 0.42), side = mix(color, '#6a3f20', 0.22), glow = 0 } = o;
  const line = ccw(shape);
  const z = depth / 2;
  const inner = inset(line, by);
  paint(b, inner, z, color, glow);
  const [rim, flank] = [hue(b, edge, 0.02), hue(b, side, 0.02)];
  const at = ([x, y]: Point, d: number): Vec3 => [x, y, d];
  line.forEach((p, k) => {
    const j = (k + 1) % line.length;
    b.face([at(p, z - by), at(line[j], z - by), at(inner[j], z), at(inner[k], z)], 1, rim);
    b.face([at(p, -z), at(line[j], -z), at(line[j], z - by), at(p, z - by)], 1, flank);
  });
  for (const t of ears(line)) b.face(t.map((k) => at(line[k], -z)).reverse(), 1, flank);
}

/** Un ruban brisé, comme une veine ou une fente, en contour à peindre. */
const streak = (path: Line, w: readonly number[]): Line => {
  const sides = path.map(([x, y], k): Point => {
    const [a, c] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    return [(-(c[1] - a[1]) / l) * w[k], ((c[0] - a[0]) / l) * w[k]];
  });
  return [...path.map(([x, y], k): Point => [x - sides[k][0], y - sides[k][1]]), ...path.map(([x, y], k): Point => [x + sides[k][0], y + sides[k][1]]).reverse()];
};

/** Un bloc brut monté sur un contour vu de dessus : à chaque rang sa part du contour, sa hauteur, et son désordre. */
function crag(b: Builder, shape: Line, rows: ReadonlyArray<readonly [share: number, y: number, wild: number]>, tones: readonly string[], o: { edge?: string; top?: string; lean?: Point } = {}): void {
  const { edge, top, lean = [0, 0] } = o;
  const plan = area(shape) > 0 ? [...shape].reverse() : shape;
  const n = plan.length;
  const [cx, cz] = [plan.reduce((s, p) => s + p[0], 0) / n, plan.reduce((s, p) => s + p[1], 0) / n];
  const rings = rows.map(([share, y, wild]) => plan.map(([x, z]): Vec3 => {
    const r = (): number => (b.random() - 0.5) * 2 * wild;
    return [cx + (x - cx) * share + lean[0] * y + r(), y + (y > 0 ? r() * 0.6 : 0), cz + (z - cz) * share + lean[1] * y + r()];
  }));
  const last = rows.length - 1;
  for (let k = 1; k <= last; k++) {
    for (let s = 0; s < n; s++) {
      const j = (s + 1) % n;
      const color = k === last && edge ? edge : pick(b, tones);
      dye(b, color);
      const c = hue(b, color, 0.03);
      b.face([rings[k - 1][s], rings[k - 1][j], rings[k][j]], 1, c);
      b.face([rings[k - 1][s], rings[k][j], rings[k][s]], 1, c);
    }
  }
  dye(b, top ?? tones[0]);
  const c = hue(b, top ?? tones[0], 0.02);
  for (let s = 1; s < n - 1; s++) b.face([rings[last][0], rings[last][s], rings[last][s + 1]], 1, c);
}

/** Une courbe souple par ces points. */
const curve = (pts: readonly Vec3[], n: number): Vec3[] => Array.from({ length: n + 1 }, (_, k) => {
  const f = (k / n) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  const t = f - i;
  const [p, q, r, s] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
  return [0, 1, 2].map((a) => 0.5 * (2 * q[a] + (r[a] - p[a]) * t + (2 * p[a] - 5 * q[a] + 4 * r[a] - s[a]) * t * t + (3 * q[a] - p[a] - 3 * r[a] + s[a]) * t * t * t)) as unknown as Vec3;
});
/** Un membre qui s'effile le long d'une courbe, en pans : `r` et `colors` du départ à la pointe. */
function limb(b: Builder, pts: readonly Vec3[], r: readonly number[], colors: readonly string[], n = 8, sides = 7): void {
  const path = curve(pts, n);
  const of = <T>(all: readonly T[], f: number): [T, T, number] => { const x = f * (all.length - 1); const i = Math.min(all.length - 2, Math.floor(x)); return [all[i], all[i + 1], x - i]; };
  const rings = path.map((p, k) => {
    const dir = unit(sub(path[Math.min(n, k + 1)], path[Math.max(0, k - 1)]));
    const side = unit(cross([0, 0, 1], dir));
    const up = cross(dir, side);
    const [r0, r1, t] = of(r, k / n);
    const rad = lerp(r0, r1, t);
    return Array.from({ length: sides }, (_, s): Vec3 => { const a = (s / sides) * TAU; return [0, 1, 2].map((q) => p[q] + (side[q] * Math.cos(a) + up[q] * Math.sin(a)) * rad) as unknown as Vec3; });
  });
  for (let k = 1; k <= n; k++) {
    const [c0, c1, t] = of(colors, (k - 0.5) / n);
    dye(b, mix(c0, c1, t), 0.035);
    for (let s = 0; s < sides; s++) {
      const j = (s + 1) % sides;
      b.face([rings[k - 1][s], rings[k - 1][j], rings[k][j], rings[k][s]]);
    }
  }
}

/** Un tuyau coudé dans le plan de l'image : `tube` se vrille quand sa direction devient verticale, pas celui-ci. */
const pipe = (b: Builder, path: readonly Vec3[], r: number | readonly number[], sides = 6): void => void b.within([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0], () => b.tube(path.map(([x, y, z]): Vec3 => [x, z, -y]), r, sides));
const cord = (b: Builder, path: readonly Vec3[], r: number, color = CORD): void => void dye(b, color, 0.04).tube(path, r, 6);
/** Quelques tours de lien autour de y. */
function wrap(b: Builder, y: number, r: number, turns: number, thick = 0.034, color = CORD, other = mix(color, ROPE, 0.4)): void {
  for (let k = 0; k < turns; k++) {
    dye(b, k % 2 ? other : color, 0.03);
    b.move(0, y + k * thick, 0, () => b.lathe([[r - thick * 0.25, 0], [r + thick * 0.3, thick * 0.5], [r - thick * 0.25, thick]], 9));
  }
}
/** Un manche épais, un peu tordu, du pied vers le haut. */
function haft(b: Builder, long: number, r: number, color: string = LARCH_PALE): void {
  dye(b, color, 0.03).tube([[0, 0, 0], [r * 0.25, long * 0.3, 0], [-r * 0.2, long * 0.65, 0], [0, long, 0]], [r * 1.18, r * 0.95, r * 0.95, r * 1.05], 9);
  dye(b, HEART, 0).move(0, long, 0, () => b.lathe([[r * 1.05, 0], [r * 0.8, r * 0.35], [0, r * 0.45]], 9));
  b.pitch(Math.PI, () => b.lathe([[r * 1.18, 0], [r * 0.8, r * 0.3], [0, r * 0.35]], 9));
}
const pebble = (b: Builder, x: number, z: number, r: number, color: string): void => rock(b, x, r * 0.62, z, r, color, 0);
/** Quelques brins qui ne bougent pas : sinon l'automne les dorerait sur la photo. */
function sprig(b: Builder, x: number, y: number, z: number, s = 1): void {
  for (let k = 0; k < 5; k++) {
    const a = k * 1.3 + x * 9;
    dye(b, GRASS[k % 2], 0.08).blade([x + Math.cos(a) * 0.02, y, z + Math.sin(a) * 0.02], [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], (0.13 + b.random() * 0.06) * s, 0.045 * s, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4]);
  }
}

// ------------------------------------------------------------ montagne

/** Pic en bois de cerf : l'andouiller fend le granit, la veine de minerai affleure. */
const antler = (): MeshData => {
  const b = new Builder(2401);
  front(b, 0, () => {
    // Le bloc, sa face plane tournée vers nous.
    crag(b, [[-0.68, 0.16], [-0.52, 0.34], [0.1, 0.34], [0.29, 0.16], [0.27, -0.1], [0.06, -0.33], [-0.4, -0.35], [-0.71, -0.14]], [[1.02, 0, 0], [1, 0.3, 0.0], [0.84, 0.43, 0.02]], GRANITE, { edge: GRANITE_EDGE, top: GRANITE_TOP });
    // La veine : rouille, puis or.
    const vein: Line = [[-0.53, 0.06], [-0.4, 0.13], [-0.3, 0.1], [-0.16, 0.2], [-0.04, 0.17], [0.09, 0.27]];
    paint(b, streak(vein, [0.03, 0.055, 0.05, 0.06, 0.05, 0.03]), 0.345, '#a8431f');
    paint(b, streak(vein, [0.012, 0.03, 0.022, 0.034, 0.024, 0.01]), 0.35, '#f0872e');
    for (const [x, y, r] of [[-0.4, 0.13, 0.045], [-0.16, 0.2, 0.052], [-0.03, 0.17, 0.034]]) dye(b, '#ffc55c', 0.05, 1).move(x, y, 0.345, () => b.turn(x * 9, () => b.ball(r, r * 0.9, r * 0.7, { detail: 0, flat: true })));
    // Les fentes qui partent de la pointe.
    b.within([1, 0, 0, 0, 0, 0, 1, 0.437, 0, -1, 0, 0], () => {
      for (const line of [[[-0.31, -0.1], [-0.42, -0.2], [-0.5, -0.17]], [[-0.29, -0.1], [-0.2, -0.17], [-0.12, -0.12], [-0.02, -0.19]], [[-0.3, -0.08], [-0.33, 0.06], [-0.27, 0.16]]] as const) paint(b, streak(line, line.map((_, k) => 0.017 * (1 - k / line.length))), 0.008, '#5a5556');
    });
    for (const [x, z, r] of [[0.32, 0.36, 0.1], [-0.42, 0.5, 0.075]]) pebble(b, x, z, r, GRANITE[0]);
    dye(b, '#f0872e', 0.05).move(0.34, 0.15, 0.4, () => b.ball(0.045, 0.04, 0.045, { detail: 0, flat: true }));
    // Le pic : bois de cerf clair à la pointe, brun à la meule.
    b.move(0, 0, 0.1, () => {
      const bone = ['#b98452', '#e0b680', '#f8e2ba', '#fffaf0'];
      limb(b, [[0.5, 1.07, 0], [0.24, 1.13, 0], [-0.04, 1.08, 0], [-0.24, 0.86, 0], [-0.31, 0.6, 0], [-0.31, 0.38, 0]], [0.105, 0.1, 0.09, 0.078, 0.052, 0.022], bone, 10, 8);
      limb(b, [[0.0, 1.06, 0], [-0.07, 1.25, 0.02], [-0.03, 1.4, 0.03], [0.05, 1.52, 0.03]], [0.07, 0.055, 0.036, 0.004], bone.slice(1), 5, 7);
      limb(b, [[-0.17, 0.95, 0], [-0.37, 1.06, 0.03], [-0.47, 1.21, 0.04], [-0.48, 1.36, 0.04]], [0.066, 0.052, 0.034, 0.004], bone.slice(1), 5, 7);
      // La meule, en bourrelet.
      upright(b, [0.46, 1.08, 0], [0.62, 1.03, 0], () => { dye(b, '#c79a66', 0.04).lathe([[0.1, 0], [0.155, 0.03], [0.15, 0.075], [0.1, 0.1]], 9, { rough: 0.09, smooth: false }); dye(b, '#f2dcb2', 0).lathe([[0.1, 0.1], [0, 0.115]], 9); });
      // Le manche et ses liens.
      upright(b, [0.56, 0.04, 0.12], [0.24, 1.16, 0.0], () => {
        haft(b, 1.28, 0.062, LARCH[2]);
        wrap(b, 0.9, 0.064, 3, 0.045, '#b8482a', '#93351f');
      });
      for (const s of [-1, 1]) cord(b, Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8) * TAU; return [0.25 + Math.sin(a) * 0.1 * s, 1.12 + Math.sin(a) * 0.135, Math.cos(a) * 0.135 + 0.01]; }), 0.026);
    });
  });
  return b.build(0.4);
};

/** Un mur de pierre sèche en arc : `at` donne le bord selon l'angle ; chaque pierre a sa largeur et sa teinte. */
function dry(b: Builder, at: (a: number, y: number) => Vec3, a0: number, a1: number, rows: readonly number[], wide: number, r: number, tones: readonly string[] = STONES, light = '#fff8ea'): void {
  for (let k = 1; k < rows.length; k++) {
    const n = Math.max(2, Math.round(((a1 - a0) * r) / wide));
    const cuts = Array.from({ length: n + 1 }, (_, i) => a0 + ((i + (i && i < n ? (b.random() - 0.5) * 0.5 + (k % 2 ? 0.25 : -0.25) : 0)) / n) * (a1 - a0));
    for (let i = 0; i < n; i++) {
      const [p, q, lo, hi] = [cuts[i] + 0.012 / r, cuts[i + 1] - 0.012 / r, rows[k - 1] + 0.008, rows[k] - 0.008];
      const grow = (v: Vec3, f: number): Vec3 => [v[0] * f, v[1], v[2] * f];
      const [s, t] = [0.03 / r, 0.026];
      const out = 1 + (0.03 + b.random() * 0.02) / r;
      const outer = [at(p, lo), at(q, lo), at(q, hi), at(p, hi)];
      const inner = [at(p + s, lo + t), at(q - s, lo + t), at(q - s, hi - t * 0.8), at(p + s, hi - t * 0.8)].map((v) => grow(v, out));
      const color = pick(b, tones);
      dye(b, color);
      const c = hue(b, color, 0.05);
      b.face(inner, 1, c);
      for (let e = 0; e < 4; e++) b.face([outer[e], outer[(e + 1) % 4], inner[(e + 1) % 4], inner[e]], 1, e === 2 ? hue(b, mix(color, light, 0.4), 0.02) : c);
    }
  }
}

/** Terrasses : trois jardins de pierre sèche en gradins, chacun sa culture, la houe de bronze contre le mur. */
const terrace = (): MeshData => {
  const b = new Builder(2402);
  front(b, -0.1, () => {
    const span = 1.75;
    const steps = [{ r: 0.66, y0: 0, y1: 0.26, x: 0, z: 0 }, { r: 0.5, y0: 0.2, y1: 0.54, x: -0.07, z: -0.05 }, { r: 0.32, y0: 0.47, y1: 0.82, x: -0.15, z: -0.09 }];
    b.move(0, 0, -0.12, () => {
      steps.forEach(({ r, y0, y1, x, z }, k) => b.move(x, 0, z, () => {
        const at = (a: number, y: number): Vec3 => [Math.sin(a) * r * 1.06, y, Math.cos(a) * r];
        dye(b, '#6f665c', 0);
        for (let i = 0; i < 12; i++) {
          const [p, q] = [-span + (i / 12) * span * 2, -span + ((i + 1) / 12) * span * 2];
          b.face([at(p, y0), at(q, y0), at(q, y1), at(p, y1)]);
        }
        dry(b, at, -span, span, k ? [y0, (y0 + y1) / 2 + 0.03, y1] : [y0, 0.13, y1], 0.2 - k * 0.012, r);
        // Le dos, à même la roche, puis la terre.
        const back = [at(span, y0), at(-span, y0), at(-span, y1), at(span, y1)];
        dye(b, STONES[2]).face(back);
        const shrink = (v: Vec3): Vec3 => [v[0] * 0.98, v[1] - 0.012, v[2] * 0.98];
        const rim = Array.from({ length: 13 }, (_, i) => shrink(at(-span + (i / 12) * span * 2, y1)));
        dye(b, '#8a5a36', 0);
        for (let i = 0; i < 12; i++) b.face([[0, y1 - 0.012, -0.05], rim[i], rim[i + 1]], 1, hue(b, '#8a5a36', 0.02));
      }));
      // La montagne à qui on les a prises.
      crag(b, [[-0.72, -0.16], [-0.42, 0.0], [-0.14, -0.04], [-0.06, -0.3], [-0.5, -0.42]], [[1.1, 0, 0], [1.05, 0.6, 0.03], [0.72, 1.0, 0.03], [0.42, 1.17, 0.02], [0.1, 1.33, 0.01]], GRANITE, { edge: SNOW, top: SNOW });
      crag(b, [[-0.2, -0.1], [0.06, -0.04], [0.42, -0.1], [0.5, -0.3], [-0.1, -0.42]], [[1.1, 0, 0], [1, 0.56, 0.04], [0.55, 0.9, 0.03], [0.22, 1.02, 0.01]], GRANITE, { edge: SNOW, top: SNOW });
      const spots = (n: number, step: number, r: number, reach: number, draw: (k: number) => void): void => {
        for (let k = 0; k < n; k++) { const a = -reach + ((k + 0.5) / n) * reach * 2; b.move(steps[step].x + Math.sin(a) * r * 1.06, steps[step].y1 - 0.012, steps[step].z + Math.cos(a) * r, () => draw(k)); }
      };
      // En bas, des choux ; au milieu, le safran ; en haut, la moutarde en fleur.
      spots(6, 0, 0.57, 1.45, (k) => {
        for (let i = 0; i < 6; i++) { const a = i * (TAU / 6) + k; dye(b, i % 2 ? '#5f9a4a' : '#7db65a', 0.05).blade([Math.sin(a) * 0.02, 0.005, Math.cos(a) * 0.02], [Math.sin(a), 0.75, Math.cos(a)], 0.135, 0.115, [Math.sin(a) * 0.3, 1, Math.cos(a) * 0.3]); }
        dye(b, '#c9e88a', 0.03).move(0, 0.065, 0, () => b.ball(0.062, 0.056, 0.062, { detail: 0, flat: true }));
      });
      spots(6, 1, 0.41, 1.4, (k) => {
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + k; dye(b, '#5f9a4a', 0.05).blade([0, 0, 0], [Math.sin(a) * 0.8, 1, Math.cos(a) * 0.8], 0.12, 0.03, [0, 1, 0.4]); }
        for (let i = 0; i < 5; i++) { const a = i * (TAU / 5) + k; dye(b, i % 2 ? '#a663e0' : '#c78cf5', 0.04).blade([0, 0.03, 0], [Math.sin(a) * 0.62, 1, Math.cos(a) * 0.62], 0.135, 0.075, [Math.sin(a), 0.6, Math.cos(a)]); }
        dye(b, '#ff9a2e', 0).move(0, 0.12, 0, () => b.ball(0.016, 0.03, 0.016, { detail: 0 }));
      });
      spots(4, 2, 0.235, 1.15, (k) => {
        const h = 0.2 + (k % 2) * 0.05;
        dye(b, '#79a63e', 0.04).tube([[0, 0, 0], [0.01, h * 0.5, 0], [0, h, 0]], [0.018, 0.016, 0.012], 4);
        for (const q of [-1, 1]) dye(b, '#79a63e', 0.05).blade([0, h * 0.2, 0], [q, 0.9, 0.3], 0.13, 0.05, [0, 1, 0.5]);
        for (const [dx, dy, dz, r] of [[0, h, 0, 0.056], [0.05, h * 0.74, 0.02, 0.042], [-0.048, h * 0.64, 0.03, 0.042]]) dye(b, k % 2 ? '#ffd23e' : '#ffe36a', 0.03).move(dx, dy, dz, () => b.ball(r, r * 0.95, r, { detail: 0, flat: true }));
      });
    });
    // La houe, appuyée au premier mur.
    upright(b, [0.52, 0, 0.56], [0.44, 0.74, 0.22], () => {
      haft(b, 0.78, 0.036, LARCH_PALE);
      b.move(0, 0.72, 0, () => b.turn(-0.25, () => {
        plate(b, soft([[-0.06, 0.07], [0.08, 0.075], [0.25, 0.03], [0.37, -0.13], [0.33, -0.16], [0.21, -0.055], [0.06, -0.045], [-0.06, -0.06]]), 0.2, BRONZE, { edge: SHINE, by: 0.02, side: '#ffcf7c' });
      }));
      wrap(b, 0.6, 0.037, 3, 0.03);
    });
    for (const [x, z, r] of [[-0.6, 0.42, 0.08], [-0.46, 0.52, 0.055]]) pebble(b, x, z, r, STONES[0]);
    sprig(b, -0.32, 0, 0.6, 0.8);
  });
  return b.build(0.4);
};

/** Une part de meule entre deux angles, de rayon `r` : la croûte, la pâte et ses trous. */
function wedge(b: Builder, r: number, h: number, a0: number, a1: number, holes: ReadonlyArray<readonly [number, number, number]>): void {
  const rows: Line = [[r * 0.95, 0], [r * 1.0, h * 0.16], [r * 1.015, h * 0.5], [r * 1.0, h * 0.84], [r * 0.94, h]];
  const n = Math.max(3, Math.round(((a1 - a0) / TAU) * 26));
  const at = (a: number, [q, y]: Point): Vec3 => [Math.sin(a) * q, y, Math.cos(a) * q];
  const tones = ['#c9782c', '#dc8f3a', '#dc8f3a', '#f0b45c'];
  for (let k = 1; k < rows.length; k++) {
    dye(b, tones[k - 1]);
    const c = hue(b, tones[k - 1], 0);
    for (let s = 0; s < n; s++) { const [p, q] = [a0 + ((a1 - a0) * s) / n, a0 + ((a1 - a0) * (s + 1)) / n]; b.face([at(p, rows[k - 1]), at(q, rows[k - 1]), at(q, rows[k]), at(p, rows[k])], 1, c); }
  }
  dye(b, '#f3bf6a');
  const c = hue(b, '#f3bf6a', 0);
  for (let s = 0; s < n; s++) b.face([[0, h, 0], at(a0 + ((a1 - a0) * s) / n, rows[4]), at(a0 + ((a1 - a0) * (s + 1)) / n, rows[4])], 1, c);
  for (const s of [1, -1]) b.turn(s > 0 ? a0 - Math.PI / 2 : a1 + Math.PI / 2, () => {
    const face: Line = [[0, 0], ...rows, [0, h]];
    paint(b, face.map(([x, y]): Point => [x * s, y]), 0, '#d98a38');
    paint(b, ([[0, h * 0.05], [r * 0.93, h * 0.05], [r * 0.965, h * 0.5], [r * 0.92, h * 0.93], [0, h * 0.93]] as Line).map(([x, y]): Point => [x * s, y]), 0.003, '#ffeea6');
    for (const [x, y, q] of holes) {
      const disc = (dx: number, dy: number, f: number): Line => Array.from({ length: 9 }, (_, i): Point => [(x * r + dx) * s + Math.cos((i / 9) * TAU) * q * f, y * h + dy + Math.sin((i / 9) * TAU) * q * f * 0.9]);
      paint(b, disc(0, 0, 1), 0.006, '#e0a040');
      paint(b, disc(0, -q * 0.22, 0.72), 0.009, '#fbd678');
    }
  });
}

/** Fromage d'alpage : la meule entamée sur sa planche de mélèze, la part tirée devant, et la cloche de la vache. */
const cheese = (): MeshData => {
  const b = new Builder(2403);
  front(b, 0, () => {
    // La planche.
    b.within([1, 0, 0, 0.02, 0, 0, 1, 0.045, 0, -1, 0, 0.02], () => {
      const board = soft([[-0.68, -0.5], [0.68, -0.5], [0.7, 0.46], [-0.7, 0.46]]);
      plate(b, board, 0.09, LARCH[2], { by: 0.02, edge: '#ffd9a0', side: LARCH[1] });
      for (const y of [-0.24, 0.12]) paint(b, [[-0.66, y - 0.008], [0.66, y - 0.004], [0.66, y + 0.006], [-0.66, y + 0.008]], 0.047, '#8f5427');
    });
    const [mid, half] = [0.12, 0.42];
    b.move(-0.14, 0.09, -0.08, () => {
      wedge(b, 0.5, 0.34, mid + half, mid - half + TAU, [[0.3, 0.62, 0.04], [0.55, 0.32, 0.058], [0.78, 0.66, 0.036], [0.2, 0.25, 0.026]]);
      // La marque de l'alpage : une fleur pressée dans la croûte.
      b.move(-0.12, 0.343, -0.1, () => b.within([1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0], () => {
        for (let k = 0; k < 7; k++) b.roll((k / 7) * TAU, () => paint(b, [[0, 0.045], [0.036, 0.105], [0, 0.175], [-0.036, 0.105]], 0.004, '#c67a30'));
        paint(b, Array.from({ length: 8 }, (_, i): Point => [Math.cos((i / 8) * TAU) * 0.034, Math.sin((i / 8) * TAU) * 0.034]), 0.004, '#c67a30');
      }));
    });
    // La part, tirée vers nous.
    b.move(-0.3, 0.09, 0.02, () => b.turn(0.0, () => wedge(b, 0.47, 0.32, -0.3, 0.42, [[0.45, 0.6, 0.04], [0.72, 0.33, 0.052]])));
    // La cloche et son collier de cuir.
    b.move(0.46, 0.09, 0.27, () => b.turn(-0.3, () => b.size(1.12, 1.12, 1.12, () => {
      const arc = (r: number, w: number): Vec3[] => Array.from({ length: 11 }, (_, k): Vec3 => { const a = -1.15 + (k / 10) * (Math.PI + 2.3); return [Math.cos(a) * r, 0.52 + Math.sin(a) * r * 1.3, w]; });
      const [i0, i1, o0, o1] = [arc(0.15, -0.055), arc(0.15, 0.055), arc(0.185, -0.055), arc(0.185, 0.055)];
      for (let k = 1; k < 11; k++) {
        dye(b, '#b5442a', 0).face([o1[k - 1], o0[k - 1], o0[k], o1[k]]).face([i0[k - 1], i1[k - 1], i1[k], i0[k]], 0.8);
        dye(b, '#e27a48', 0).face([i1[k - 1], o1[k - 1], o1[k], i1[k]]).face([o0[k - 1], i0[k - 1], i0[k], o0[k]]);
      }
      dye(b, '#8f9aa3', 0, 1).lathe([[0.2, 0], [0.215, 0.015], [0.2, 0.045], [0.165, 0.1], [0.15, 0.2], [0.135, 0.28], [0.08, 0.335], [0, 0.345]], 14);
      dye(b, BRASS, 0, 1).lathe([[0.16, 0.12], [0.178, 0.132], [0.172, 0.172], [0.15, 0.182]], 14);
      dye(b, '#7f8a93', 0).tube([[-0.15, 0.43, 0], [-0.07, 0.36, 0], [0.07, 0.36, 0], [0.15, 0.43, 0]], 0.028, 6);
    })));
  });
  return b.build(0.4);
};

/** Téléphérique : la cabine de mélèze pendue à son câble, le pylône rivé à la falaise. */
const cablecar = (): MeshData => {
  const b = new Builder(2404);
  const iron = '#6f97a0';
  front(b, 0, () => {
    // La falaise, son chapeau de neige.
    const cliff: Line = [[-0.79, 0.08], [-0.66, 0.3], [-0.3, 0.32], [-0.14, 0.12], [-0.17, -0.14], [-0.38, -0.32], [-0.7, -0.24]];
    crag(b, cliff, [[1.1, 0, 0], [1.02, 0.2, 0.025], [0.92, 0.34, 0.02], [0.84, 0.42, 0.012]], GRANITE);
    b.move(0, 0.4, 0, () => crag(b, cliff, [[0.9, 0, 0.01], [0.88, 0.05, 0.012], [0.7, 0.085, 0.01]], [SNOW], { top: SNOW }));
    // Le pylône : quatre montants, des croix, deux poulies.
    b.move(-0.47, 0.44, 0.0, () => {
      const at = (x: number, z: number, y: number): Vec3 => { const f = lerp(0.15, 0.06, y / 0.72); return [x * f, y, z * f]; };
      const levels = [0, 0.26, 0.5, 0.72];
      dye(b, iron, 0.03);
      for (const x of [-1, 1]) for (const z of [-1, 1]) bar(b, at(x, z, 0), at(x, z, 0.74), 0.034);
      for (let k = 1; k < 4; k++) {
        const [lo, hi] = [levels[k - 1], levels[k]];
        for (const z of [1, -1]) { dye(b, mix(iron, '#ffffff', 0.25), 0.03); bar(b, at(-1, z, hi), at(1, z, hi), 0.026); if (z > 0) for (const s of [-1, 1]) bar(b, at(s, z, lo), at(-s, z, hi), 0.017); }
        for (const x of [1, -1]) { bar(b, at(x, -1, hi), at(x, 1, hi), 0.026); if (x > 0) bar(b, at(x, -1, lo), at(x, 1, hi), 0.017); }
      }
      dye(b, iron, 0.03);
      bar(b, [0, 0.76, -0.14], [0, 0.76, 0.2], 0.07, 0.06);
      b.move(0, 0.83, 0.16, () => b.pitch(Math.PI / 2, () => { dye(b, BRASS, 0, 1).lathe([[0, 0.03], [0.05, 0.03], [0.1, 0.045], [0.105, 0.03], [0.085, 0], [0.105, -0.03], [0.1, -0.045], [0.05, -0.03], [0, -0.03]].reverse() as Array<[number, number]>, 14); }));
    });
    // Le câble, qui monte vers la droite.
    const wire = (x: number): Vec3 => [x, 1.355 + (x + 0.47) * 0.12 - 0.1 * Math.sin(((x + 0.47) / 1.27) * Math.PI), 0.16];
    dye(b, '#dfe6e8', 0).tube([[-0.86, 1.2, 0.16], [-0.62, 1.31, 0.16], ...[-0.47, -0.2, 0.05, 0.3, 0.55, 0.82].map((x): Vec3 => { const p = wire(x); return [p[0], x === -0.47 ? 1.372 : p[1], p[2]]; })], 0.018, 6);
    // La cabine.
    const [cx, cy] = [0.3, 0.2];
    const grip = wire(cx);
    b.move(cx, 0, 0.16, () => {
      for (const s of [-1, 1]) b.move(s * 0.085, wire(cx + s * 0.085)[1] + 0.045, 0, () => b.pitch(Math.PI / 2, () => dye(b, BRASS, 0, 1).lathe([[0, -0.03], [0.055, -0.03], [0.058, 0.03], [0, 0.03]], 11)));
      dye(b, iron, 0);
      bar(b, [-0.13, grip[1] + 0.05, 0.04], [0.13, grip[1] + 0.085, 0.04], 0.045, 0.03);
      pipe(b, [[0, grip[1] + 0.06, 0.045], [0.0, grip[1] - 0.1, 0.05], [0, cy + 0.74, 0.02], [0, cy + 0.66, 0]], 0.028, 7);
      b.move(0, cy, 0, () => b.turn(0.42, () => {
        const [w, d] = [0.62, 0.44];
        const plan = oblong(w, d, 0.07, 2);
        dye(b, '#6d4527', 0);
        loft(b, plan, [[-0.05, -0.05], [0.0, 0.0]]);
        dye(b, LARCH[0], 0.0);
        loft(b, plan, [[0.0, 0.0], [0.0, 0.26]], false);
        dye(b, BRASS, 0, 1);
        loft(b, plan, [[0.0, 0.24], [0.024, 0.245], [0.024, 0.275], [0, 0.28]], false);
        loft(b, plan, [[0.0, -0.005], [0.024, 0.0], [0.024, 0.03], [0, 0.035]], false);
        dye(b, '#fbe9c6', 0);
        loft(b, plan, [[-0.004, 0.27], [-0.004, 0.54]], false);
        // Les fenêtres, et les lames du bois.
        for (const [k, len, out] of [[0, w, d / 2], [1, d, w / 2], [2, w, d / 2], [3, d, w / 2]] as const) b.turn((k * Math.PI) / 2, () => b.move(0, 0, out, () => {
          const n = k % 2 ? 2 : 3;
          const wide = (len - 0.13) / n;
          for (let i = 0; i < n; i++) {
            const x = (i - (n - 1) / 2) * wide;
            const pane = (g: number): Line => soft([[x - wide / 2 + g, 0.3 + g], [x + wide / 2 - g, 0.3 + g], [x + wide / 2 - g, 0.53 - g], [x - wide / 2 + g, 0.53 - g]]);
            paint(b, pane(0.012), 0.001, LARCH[1]);
            paint(b, pane(0.026), 0.004, '#8fd6ee', 1);
            paint(b, [[x - wide * 0.24, 0.36], [x - wide * 0.1, 0.36], [x + wide * 0.16, 0.49], [x + wide * 0.02, 0.49]], 0.006, '#e6f8ff');
          }
          const m = k % 2 ? 4 : 6;
          for (let i = 1; i < m; i++) { const x = (i / m - 0.5) * (len - 0.1); paint(b, [[x - 0.007, 0.04], [x + 0.007, 0.04], [x + 0.007, 0.235], [x - 0.007, 0.235]], 0.002, '#8a4f28'); }
        }));
        // Le toit de cuivre vert, bombé.
        dye(b, '#6fbfa6', 0);
        loft(b, plan, [[-0.01, 0.52], [0.05, 0.53], [0.055, 0.56], [0.0, 0.62], [-0.09, 0.655], [-0.19, 0.67]]);
        dye(b, '#b5ecd6', 0);
        loft(b, plan, [[0.05, 0.53], [0.062, 0.535], [0.062, 0.56], [0.05, 0.566]], false);
      }));
    });
  });
  return b.build(0.4);
};

/** Un cercle peint, ou un anneau si on le perce ensuite. */
const spot = (x: number, y: number, r: number, n = 18, ry = r): Line => Array.from({ length: n }, (_, k): Point => [x + Math.cos((k / n) * TAU) * r, y + Math.sin((k / n) * TAU) * ry]);
/** Une pièce tournée autour de z, face à nous. */
const facedLathe = (b: Builder, profile: ReadonlyArray<readonly [number, number]>, around: number): void => void b.pitch(Math.PI / 2, () => b.lathe(profile, around));
/** Un volant : la jante, trois rayons, le moyeu, face à +z. */
function valve(b: Builder, r: number, color: string, hub: string = BRASS, thick = r * 0.17): void {
  dye(b, color, 0);
  pipe(b, Array.from({ length: 17 }, (_, k): Vec3 => [Math.cos((k / 16) * TAU) * r, Math.sin((k / 16) * TAU) * r, 0]), thick, 5);
  for (let k = 0; k < 4; k++) b.roll((k / 4) * TAU + 0.4, () => bar(b, [0, 0, 0], [r, 0, 0], thick * 1.3, thick * 1.1));
  dye(b, hub, 0, 1);
  facedLathe(b, [[r * 0.3, -thick], [r * 0.3, thick], [r * 0.18, thick * 1.9], [0, thick * 2]], 9);
}

/** Abri dans la roche : la porte ronde entrouverte, et dedans la lumière. */
const bunker = (): MeshData => {
  const b = new Builder(2405);
  front(b, -0.08, () => {
    crag(b, [[-0.62, 0.1], [-0.5, 0.34], [0.52, 0.34], [0.64, 0.1], [0.5, -0.28], [0.02, -0.38], [-0.5, -0.26]], [[1.02, 0, 0], [1, 0.86, 0], [0.86, 1.0, 0.04], [0.62, 1.06, 0.03]], GRANITE, { edge: GRANITE_EDGE, top: SNOW });
    // Le pic à côté, plus haut, et l'éboulis de l'autre.
    crag(b, [[0.24, -0.02], [0.44, 0.22], [0.72, 0.22], [0.86, 0.02], [0.82, -0.22], [0.56, -0.37], [0.26, -0.3]], [[1.1, 0, 0], [1, 0.7, 0.05], [0.76, 1.12, 0.04], [0.4, 1.32, 0.03], [0.12, 1.42, 0.01]], GRANITE, { edge: SNOW, top: SNOW });
    crag(b, [[-0.8, -0.02], [-0.7, 0.24], [-0.46, 0.2], [-0.42, -0.16], [-0.68, -0.24]], [[1.1, 0, 0], [1, 0.4, 0.04], [0.6, 0.62, 0.03]], GRANITE, { edge: GRANITE_EDGE, top: GRANITE_TOP });
    const [x, y, z, r] = [0.09, 0.47, 0.34, 0.35];
    // Dedans : la galerie, du brun au plus clair, une étagère et sa lampe.
    paint(b, spot(x, y, r, 22), z + 0.004, '#a84f1c', 2);
    paint(b, spot(x + 0.02, y, r * 0.84, 20), z + 0.007, '#e8872c', 2);
    paint(b, spot(x + 0.05, y + 0.01, r * 0.6, 18), z + 0.01, WARM, 2);
    paint(b, spot(x + 0.08, y + 0.02, r * 0.34, 14), z + 0.013, '#ffe6a8', 2);
    dye(b, '#5a2f1a', 0);
    bar(b, [x + 0.05, y - 0.13, z + 0.03], [x + 0.29, y - 0.13, z + 0.03], 0.03, 0.03);
    [['#b8402a', 0.1], ['#e9dcc0', 0.16], ['#3f8f86', 0.22]].forEach(([c, dx]) => b.move(x + Number(dx), y - 0.115, z + 0.035, () => dye(b, String(c), 0).lathe([[0.024, 0], [0.024, 0.06], [0, 0.062]], 7)));
    // L'encadrement de béton, ses boulons.
    b.move(x, y, z, () => {
      dye(b, '#ece6da', 0);
      facedLathe(b, [[r + 0.115, -0.02], [r + 0.1, 0.06], [r + 0.03, 0.09], [r, 0.085], [r - 0.012, 0.0]], 24);
      for (let k = 0; k < 10; k++) { const a = ((k + 0.5) / 10) * TAU; dye(b, '#77858d', 0).move(Math.cos(a) * (r + 0.062), Math.sin(a) * (r + 0.062), 0.077, () => b.ball(0.022, 0.022, 0.018, { detail: 0 })); }
    });
    // Le seuil, doré par la lumière.
    b.move(x + 0.05, 0, z + 0.12, () => { dye(b, '#e89a48', 0, 3).box(0.56, 0.075, 0.26, { bevel: 0.02 }); });
    // La porte, sur ses gonds, à gauche.
    b.move(x - r - 0.03, y, z + 0.12, () => {
      for (const s of [-1, 1]) dye(b, '#77858d', 0).move(0, s * 0.13 - 0.045, 0, () => b.lathe([[0, 0], [0.036, 0], [0.036, 0.09], [0, 0.09]], 8));
      b.turn(-1.02, () => {
        for (const s of [-1, 1]) { dye(b, '#93a1a8', 0); bar(b, [0, s * 0.13, 0], [0.2, s * 0.13, 0.03], 0.05, 0.05); }
        b.move(r + 0.03, 0, 0, () => {
          dye(b, CHROME, 0, 1);
          facedLathe(b, [[0, -0.07], [r * 0.84, -0.07], [r * 0.9, -0.05], [r * 0.9, 0.0]], 22);
          facedLathe(b, [[r * 0.9, 0.0], [r * 1.06, 0.0], [r * 1.08, 0.02], [r * 1.08, 0.06], [r * 1.02, 0.085], [r * 0.92, 0.085]], 22);
          dye(b, MINT, 0);
          facedLathe(b, [[r * 0.92, 0.085], [r * 0.86, 0.1], [r * 0.6, 0.1], [r * 0.55, 0.12], [0, 0.125]], 22);
          for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; dye(b, CREAM, 0).move(Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74, 0.1, () => b.ball(0.022, 0.022, 0.016, { detail: 0 })); }
          b.move(0, 0, 0.18, () => valve(b, 0.135, '#e8573a', CREAM, 0.021));
          dye(b, CHROME, 0);
          facedLathe(b, [[0.03, 0.1], [0.03, 0.18]], 8);
        });
      });
    });
    // L'aération peinte, sur le toit, et l'herbe des rochers.
    b.move(-0.3, 1.04, 0.02, () => {
      dye(b, '#e6b23e', 0).lathe([[0.055, -0.06], [0.05, 0.13]], 10);
      dye(b, '#f6cf62', 0).lathe([[0.05, 0.12], [0.115, 0.125], [0.12, 0.15], [0.07, 0.205], [0, 0.22]], 10);
    });
    sprig(b, 0.62, 0.0, 0.42, 0.9);
    pebble(b, 0.74, 0.36, 0.07, GRANITE[2]);
  });
  return b.build(0.4);
};

/** Un cristal pointu, à pans, le long de y. */
function crystal(b: Builder, h: number, r: number, color: string): void {
  dye(b, color, 0.05, 3);
  b.lathe([[r * 0.8, 0], [r, h * 0.62], [0, h]], 5, { smooth: false, spin: b.random() * 3 });
}

/** Foreuse à plasma : le corps d'alliage blanc planté sur ses trois pattes, sa mèche de lumière qui entre dans le granit. */
const laser = (): MeshData => {
  const b = new Builder(2406);
  front(b, 0, () => {
    const high = 0.4;
    crag(b, [[-0.62, 0.12], [-0.44, 0.36], [0.42, 0.36], [0.62, 0.16], [0.63, -0.1], [0.36, -0.34], [-0.2, -0.37], [-0.6, -0.2]], [[1, 0, 0], [1, 0.27, 0], [0.88, high, 0.0]], GRANITE, { edge: GRANITE_EDGE, top: GRANITE_TOP });
    // Le roc fond en cercles sous la mèche, et la lumière court dans ses fentes.
    const [hx, hz] = [-0.06, 0.04];
    b.within([1, 0, 0, hx, 0, 0, 1, high + 0.003, 0, -1, 0, hz], () => {
      for (const line of [[[-0.14, 0.02], [-0.3, 0.1], [-0.42, 0.04]], [[0.14, 0.06], [0.28, 0.14], [0.46, 0.08]], [[-0.1, -0.12], [-0.2, -0.24]], [[0.1, -0.13], [0.16, -0.26]]] as const) paint(b, streak(line, line.map((_, k) => 0.036 * (1 - (k / line.length) * 0.8))), 0.002, '#3fb9dc', 2);
      paint(b, soft([[-0.27, -0.06], [-0.1, -0.24], [0.14, -0.22], [0.28, -0.04], [0.18, 0.18], [-0.14, 0.2]]), 0.004, '#2b7fa6');
      paint(b, spot(0, 0, 0.2, 16, 0.18), 0.007, '#3fc4e8', 2);
      paint(b, spot(0, 0, 0.13, 14, 0.115), 0.01, '#d2f8ff', 2);
    });
    for (const line of [[[-0.17, 0.27], [-0.2, 0.18], [-0.13, 0.11], [-0.18, 0.03]], [[0.13, 0.27], [0.17, 0.2], [0.11, 0.13]]] as const) paint(b, streak(line, line.map((_, k) => 0.022 * (1 - (k / line.length) * 0.8))), 0.363, '#3fb9dc', 2);
    // Le corps, un peu penché.
    const foot: Vec3 = [hx, high - 0.02, hz];
    const up: Vec3 = [hx + 0.24, high + 1, hz + 0.05];
    upright(b, foot, up, () => {
      // La mèche : un grand cône de lumière et son filet.
      dye(b, '#2fb4dd', 0, 2).lathe([[0.05, 0], [0.22, 0.56]], 14);
      const thread = Array.from({ length: 37 }, (_, k): Vec3 => { const f = k / 36; const q = 0.056 + f * 0.17; const a = f * TAU * 3; return [Math.sin(a) * q, 0.02 + f * 0.52, Math.cos(a) * q]; });
      dye(b, '#e8fcff', 0, 2).tube(thread, thread.map((_, k) => 0.016 + (k / 36) * 0.022), 5);
      dye(b, GOLD, 0, 1).lathe([[0.2, 0.54], [0.26, 0.55], [0.275, 0.58], [0.275, 0.63], [0.25, 0.65]], 18);
      dye(b, CERAMIC, 0).lathe([[0.24, 0.64], [0.265, 0.68], [0.27, 0.78]], 18);
      dye(b, '#5fd6f2', 0, 2).lathe([[0.27, 0.78], [0.255, 0.782], [0.255, 0.822], [0.27, 0.824]], 18);
      dye(b, CERAMIC, 0).lathe([[0.27, 0.822], [0.26, 0.97], [0.21, 1.08], [0.12, 1.12]], 18);
      dye(b, GOLD, 0, 1).lathe([[0.13, 1.115], [0.13, 1.145], [0.1, 1.16], [0, 1.16]], 14);
      // L'anse.
      dye(b, GOLD, 0, 1);
      pipe(b, curve([[-0.09, 1.13, 0], [-0.12, 1.24, 0], [0, 1.31, 0], [0.12, 1.24, 0], [0.09, 1.13, 0]], 9), 0.028, 6);
    });
    // Trois pattes, le genou d'or, le pied sur le roc ou à côté.
    const at = (f: number): Vec3 => along(foot, up, f);
    for (const [x, y, z, kx, ky, kz] of [[-0.7, 0, 0.4, -0.5, 0.8, 0.28], [0.74, 0, 0.38, 0.66, 0.86, 0.28], [0.2, 0.36, -0.42, 0.24, 0.95, -0.4]]) {
      const hip = at(0.84);
      dye(b, '#eef2f4', 0).tube([along(hip, [kx, ky, kz], 0.35), [kx, ky, kz]], [0.05, 0.042], 7).tube([[kx, ky, kz], [x, y + 0.05, z]], [0.046, 0.024], 7);
      dye(b, GOLD, 0, 1).move(kx, ky, kz, () => b.ball(0.062, 0.062, 0.062, { detail: 1 }));
      dye(b, GOLD, 0, 1).move(x, y, z, () => b.lathe([[0.085, 0], [0.08, 0.03], [0.034, 0.065], [0, 0.07]], 9));
    }
    // Des cristaux déjà dégagés.
    for (const [x, z, h, q, lean] of [[0.36, 0.46, 0.27, 0.06, -0.2], [0.49, 0.42, 0.18, 0.05, -0.55], [0.26, 0.5, 0.15, 0.042, 0.35]]) b.move(x, 0, z, () => b.roll(lean, () => crystal(b, h, q, ICE)));
  });
  return b.build(0.4);
};

// ------------------------------------------------------------- volcan

/** Une lame taillée à petits éclats le long de y : l'arête du milieu serpente, le tranchant laisse passer la lumière. */
function knapped(b: Builder, long: number, wide: number, thick: number, n = 9): void {
  const form = (f: number): number => wide * Math.min(1, 0.7 + f * 1.1) * (f < 0.62 ? 1 - f * 0.18 : 0.888 * (1 - ((f - 0.62) / 0.38) ** 1.35));
  const rows = Array.from({ length: n + 1 }, (_, k) => {
    const f = k / n;
    const w = form(f);
    const wild = (): number => 1 + (b.random() - 0.5) * 0.16;
    return { y: f * long, mid: (b.random() - 0.5) * wide * 0.4 * (1 - f), out: [w * wild(), w * wild()], t: thick * Math.min(1, (1 - f) * 2.4 + 0.02) };
  });
  const sides = [['#5d5677', '#6f688c', '#4d4664'], ['#2b2536', '#352e43', '#221d2b']];
  for (let k = 1; k <= n; k++) {
    const [p, q] = [rows[k - 1], rows[k]];
    for (const [i, s] of [[0, -1], [1, 1]] as const) for (const z of [1, -1]) {
      const at = (r: typeof p, f: number): Vec3 => [r.mid * (1 - f) + s * r.out[i] * f, r.y + (f > 0 && f < 1 ? 0.012 * s : 0), z * r.t * (1 - f) ** 0.8];
      const put = (all: Vec3[]): void => {
        const pts = all.filter((v, e) => Math.hypot(...sub(v, all[(e + all.length - 1) % all.length])) > 1e-4);
        if (pts.length > 2) b.face(s * z > 0 ? pts : pts.reverse());
      };
      // Un éclat luisant, ici et là, comme un reflet de ciel.
      const shine = (k * 5 + i * 3) % 11 === 4;
      dye(b, shine ? '#a9b4d6' : pick(b, sides[i]), 0.04, 1);
      put([at(p, 0), at(p, 0.76), at(q, 0.76)]);
      dye(b, pick(b, sides[i]), 0.04, 1);
      put([at(p, 0), at(q, 0.76), at(q, 0)]);
      dye(b, i ? '#9c8dbd' : '#d3c6ee', 0.05, 1);
      put([at(p, 0.76), at(p, 1), at(q, 1), at(q, 0.76)]);
    }
  }
}

/** Lames d'obsidienne : deux longs couteaux noirs, manche gainé de cuir rouge, sur le basalte d'où ils sortent. */
const obsidian = (): MeshData => {
  const b = new Builder(2407);
  front(b, 0, () => {
    // Le basalte fendu, la braise encore dedans.
    crag(b, [[-0.49, 0.06], [-0.34, 0.2], [0.34, 0.2], [0.48, 0.08], [0.45, -0.12], [0.16, -0.24], [-0.3, -0.21]], [[1, 0, 0], [1, 0.17, 0], [0.84, 0.25, 0.02]], BASALT, { edge: BASALT_EDGE, top: BASALT_TOP });
    for (const line of [[[-0.34, 0.02], [-0.22, 0.09], [-0.1, 0.06], [0.04, 0.13], [0.16, 0.08], [0.32, 0.17]], [[-0.1, 0.06], [-0.14, 0.19]], [[0.16, 0.08], [0.2, 0.0]]] as const) {
      paint(b, streak(line, line.map((_, k) => (k && k < line.length - 1 ? 0.026 : 0.01))), 0.203, EMBER, 2);
      paint(b, streak(line, line.map((_, k) => (k && k < line.length - 1 ? 0.01 : 0.002))), 0.206, MOLTEN, 2);
    }
    const knife = (lean: number, z: number, back: number): void => void b.move(0, 0.62, z, () => b.roll(lean, () => b.pitch(back, () => b.move(0, -0.56, 0, () => {
      dye(b, '#f1dfbd', 0).lathe([[0, -0.03], [0.05, -0.025], [0.075, 0.01], [0.07, 0.05], [0.05, 0.07]], 9);
      dye(b, '#c03a26', 0).lathe([[0.056, 0.06], [0.066, 0.18], [0.058, 0.33]], 9);
      for (let k = 0; k < 5; k++) dye(b, k % 2 ? '#9c2a1c' : '#e0563a', 0).move(0, 0.07 + k * 0.052, 0, () => b.lathe([[0.058, 0], [0.075, 0.024], [0.058, 0.048]], 9));
      wrap(b, 0.325, 0.062, 3, 0.036);
      b.move(0, 0.4, 0, () => knapped(b, 1.0, 0.125, 0.045, 10));
    }))));
    knife(0.66, 0.3, 0);
    knife(-0.66, 0.4, 0);
  });
  return b.build(0.35);
};

/** Une hache à douille, le talon en haut, le tranchant en bas, autour de l'origine. */
const AXE: Line = [[-0.075, 0.27], [0.075, 0.27], [0.08, 0.08], [0.1, -0.06], [0.2, -0.2], [0.17, -0.25], [0.08, -0.285], [-0.08, -0.285], [-0.17, -0.25], [-0.2, -0.2], [-0.1, -0.06], [-0.08, 0.08]];

/** Moules de lave : deux moitiés de basalte, le bronze qui coule du creuset, la hache démoulée. */
const mould = (): MeshData => {
  const b = new Builder(2408);
  front(b, 0, () => {
    const block: Line = [[-0.34, 0], [0.34, 0.01], [0.36, 0.3], [0.33, 0.8], [0.12, 0.82], [0.07, 0.75], [-0.07, 0.75], [-0.12, 0.82], [-0.32, 0.79], [-0.36, 0.4]];
    const half = (fill: boolean): void => {
      plate(b, block, 0.2, BASALT[0], { by: 0.035, edge: BASALT_EDGE, side: BASALT[1] });
      const shape = AXE.map(([x, y]): Point => [x * 1.12, y * 1.12 + 0.36]);
      const gate: Line = [[-0.045, 0.62], [0.045, 0.62], [0.085, 0.775], [-0.085, 0.775]];
      paint(b, inset(ccw(shape), -0.026), 0.103, CUT);
      paint(b, inset(ccw(gate), -0.018), 0.1035, CUT);
      if (!fill) { paint(b, inset(ccw(shape), 0.012), 0.106, '#443a42'); return; }
      paint(b, shape, 0.107, EMBER, 2);
      paint(b, gate, 0.1075, EMBER, 2);
      paint(b, inset(ccw(shape), 0.032), 0.111, MOLTEN, 2);
      paint(b, inset(ccw(gate), 0.022), 0.1115, MOLTEN, 2);
      // Les tenons qui recevront l'autre moitié.
      for (const [x, y] of [[-0.27, 0.68], [0.27, 0.68], [-0.28, 0.1], [0.28, 0.1]]) { dye(b, BASALT_EDGE, 0); b.move(x, y, 0.1, () => facedLathe(b, [[0.034, 0], [0.028, 0.03], [0, 0.034]], 8)); }
    };
    b.move(0.42, 0, -0.2, () => b.turn(-0.42, () => b.pitch(-0.2, () => half(false))));
    b.move(-0.2, 0, 0.1, () => b.turn(0.14, () => b.pitch(-0.12, () => half(true))));
    // Le creuset, penché au-dessus de l'entonnoir, et le filet de métal.
    b.move(-0.42, 1.08, 0.06, () => b.roll(-0.95, () => {
      dye(b, '#b5623c', 0).lathe([[0, -0.16], [0.09, -0.15], [0.16, -0.06], [0.185, 0.07], [0.19, 0.12], [0.165, 0.12]], 13);
      dye(b, '#e08a5a', 0).lathe([[0.19, 0.1], [0.2, 0.11], [0.195, 0.14], [0.16, 0.14], [0.155, 0.08]], 13);
      dye(b, MOLTEN, 0, 2).lathe([[0.16, 0.1], [0, 0.1]], 13);
      dye(b, BRONZE, 0);
      for (const s of [-1, 1]) bar(b, [-0.08, 0.0, s * 0.18], [-0.52, 0.16, s * 0.05], 0.035, 0.035);
    }));
    dye(b, MOLTEN, 0, 2).tube([[-0.24, 1.02, 0.06], [-0.2, 0.98, 0.06], [-0.185, 0.88, 0.06], [-0.185, 0.72, 0.09]], [0.05, 0.042, 0.032, 0.036], 7);
    // La hache, encore chaude d'éclat.
    b.move(0.42, 0.3, 0.42, () => b.turn(-0.12, () => b.pitch(-0.3, () => b.roll(0.2, () => {
      plate(b, AXE.map(([x, y]): Point => [x * 1.02, y * 1.02]), 0.1, BRONZE, { by: 0.03, edge: SHINE, side: '#a8642a' });
      for (const s of [-1, 1]) plate(b, [[s * 0.05, 0.27], [s * 0.085, 0.27], [s * 0.09, 0.02], [s * 0.055, 0.02]], 0.16, SHINE, { by: 0.012, edge: '#fff0c4', side: BRONZE });
      paint(b, [[-0.17, -0.215], [0.17, -0.215], [0.12, -0.255], [-0.12, -0.255]], 0.054, '#fff0c4');
    }))));
    for (const [x, z, q] of [[0.02, 0.4, 0.055], [-0.56, 0.32, 0.075]]) pebble(b, x, z, q, BASALT[2]);
  });
  return b.build(0.4);
};

/** Bains chauds : l'eau de la terre passe d'une vasque de basalte à l'autre ; la vapeur, le linge et la cruche. */
const bath = (): MeshData => {
  const b = new Builder(2409);
  front(b, -0.05, () => {
    // L'orgue de basalte, derrière.
    for (const [x, z, h, q, n] of [[-0.44, -0.42, 0.98, 0.16, 7], [-0.17, -0.52, 1.16, 0.17, 5], [0.14, -0.5, 0.9, 0.16, 7], [0.42, -0.42, 0.66, 0.15, 5]]) b.move(x, 0, z, () => {
      hewnColumn(b, h, q, n);
    });
    const pool = (r: number, y0: number, y1: number, rows: number, water: string, light: string): void => {
      const at = (a: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r * 0.86];
      const n = 18;
      const ringAt = (k: number, f: number, y: number): Vec3 => { const p = at((k / n) * TAU, y); return [p[0] * f, y, p[2] * f]; };
      dye(b, CUT, 0);
      for (let k = 0; k < n; k++) b.face([ringAt(k, 1, y0), ringAt(k + 1, 1, y0), ringAt(k + 1, 1, y1), ringAt(k, 1, y1)]);
      dry(b, at, -Math.PI, Math.PI, Array.from({ length: rows + 1 }, (_, k) => lerp(y0, y1, k / rows)), 0.24, r, BASALT, '#fff0e6');
      // La margelle, puis l'eau.
      for (let k = 0; k < n; k++) {
        dye(b, k % 2 ? BASALT_TOP : BASALT_EDGE, 0.03).face([ringAt(k, 1.06, y1), ringAt(k + 1, 1.06, y1), ringAt(k + 1, 0.84, y1 + 0.012), ringAt(k, 0.84, y1 + 0.012)]);
        dye(b, BASALT[1], 0).face([ringAt(k + 1, 0.84, y1 - 0.05), ringAt(k, 0.84, y1 - 0.05), ringAt(k, 0.84, y1 + 0.012), ringAt(k + 1, 0.84, y1 + 0.012)]);
        b.face([ringAt(k, 1.06, y1 - 0.03), ringAt(k + 1, 1.06, y1 - 0.03), ringAt(k + 1, 1.06, y1), ringAt(k, 1.06, y1)]);
        dye(b, water, 0, 1).face([ringAt(k, 0.85, y1 - 0.04), ringAt(k + 1, 0.85, y1 - 0.04), ringAt(k + 1, 0.55, y1 - 0.04), ringAt(k, 0.55, y1 - 0.04)]);
        dye(b, light, 0, 1).face([ringAt(k, 0.55, y1 - 0.04), ringAt(k + 1, 0.55, y1 - 0.04), [0, y1 - 0.04, 0]]);
      }
    };
    b.move(0.04, 0, 0.1, () => pool(0.6, 0, 0.3, 2, '#1fb3b8', '#53d8cf'));
    b.move(-0.12, 0, -0.24, () => pool(0.34, 0.24, 0.66, 2, '#2cc3c2', '#7ae8da'));
    // La nappe qui tombe d'une vasque à l'autre, et son écume.
    const fall: Line = [[0.625, -0.02], [0.68, 0.04], [0.665, 0.085], [0.5, 0.115], [0.255, 0.135]];
    for (let k = 1; k < fall.length; k++) for (const [x0, x1, c] of [[-0.23, -0.15, '#35c6c6'], [-0.15, -0.09, '#a9f4ea'], [-0.09, -0.01, '#35c6c6']] as const) dye(b, c, 0, 1).face([[x0, fall[k][0], fall[k][1]], [x1, fall[k][0], fall[k][1]], [x1, fall[k - 1][0], fall[k - 1][1]], [x0, fall[k - 1][0], fall[k - 1][1]]]);
    for (const [x, z, q] of [[-0.25, 0.15, 0.05], [-0.16, 0.19, 0.06], [-0.05, 0.19, 0.055], [0.02, 0.15, 0.042]]) dye(b, '#effffb', 0).move(x, 0.262, z, () => b.ball(q, q * 0.6, q, { detail: 0 }));
    // La vapeur, en volutes.
    for (const [x, z, y, h, q] of [[0.27, 0.08, 0.38, 0.62, 0.032], [0.12, 0.1, 0.44, 0.84, 0.038], [0.42, 0.06, 0.36, 0.44, 0.027]]) {
      const n = 16;
      const line = Array.from({ length: n + 1 }, (_, k): Vec3 => { const f = k / n; return [x + Math.sin(f * 6.6 + x * 3) * 0.05 * (0.5 + f), y + f * h, z]; });
      dye(b, '#e4f4fb', 0, 1);
      pipe(b, line, line.map((_, k) => 0.001 + q * Math.sin(((k + 0.2) / (n + 0.4)) * Math.PI) ** 0.6), 6);
    }
    // Le linge plié sur sa pierre, et la cruche.
    b.move(0.55, 0, 0.5, () => b.turn(-0.35, () => {
      crag(b, [[-0.2, 0.0], [-0.14, 0.15], [0.16, 0.16], [0.2, -0.02], [0.12, -0.15], [-0.14, -0.14]], [[1.06, 0, 0], [1, 0.15, 0.01], [0.88, 0.2, 0.008]], BASALT, { edge: BASALT_EDGE, top: BASALT_TOP });
      for (let k = 0; k < 3; k++) b.move(0.004 * k, 0.2 + k * 0.058, 0, () => b.turn((k - 1) * 0.05, () => {
        dye(b, k === 1 ? '#e2553c' : '#fbf6ea', 0).box(0.28 - k * 0.01, 0.06, 0.2, { bevel: 0.026 });
      }));
    }));
    b.move(-0.5, 0, 0.5, () => b.turn(0.5, () => {
      const clay = '#d2653c';
      dye(b, clay, 0).lathe([[0.075, 0], [0.13, 0.05], [0.155, 0.14], [0.135, 0.23], [0.075, 0.3], [0.065, 0.35], [0.095, 0.4]], 14);
      dye(b, CUT, 0).lathe([[0.088, 0.385], [0, 0.375]], 12);
      dye(b, '#f6d9a0', 0).lathe([[0.157, 0.13], [0.163, 0.14], [0.16, 0.17], [0.152, 0.18]], 14);
      dye(b, '#f6d9a0', 0).lathe([[0.094, 0.385], [0.105, 0.395], [0.098, 0.412], [0.085, 0.405]], 14);
      dye(b, clay, 0);
      pipe(b, curve([[-0.07, 0.37, 0], [-0.18, 0.39, 0], [-0.225, 0.28, 0], [-0.13, 0.15, 0]], 7), 0.024, 6);
    }));
  });
  return b.build(0.4);
};

/** Une colonne de basalte, de cinq ou sept pans, taillée en travers. */
function hewnColumn(b: Builder, h: number, r: number, sides: number): void {
  const spin = b.random() * 3;
  const at = (a: number, y: number, f = 1): Vec3 => [Math.sin(spin + a * (TAU / sides)) * r * f, y, Math.cos(spin + a * (TAU / sides)) * r * f];
  for (let k = 0; k < sides; k++) {
    dye(b, BASALT[k % 4], 0.03).face([at(k, 0), at(k + 1, 0), at(k + 1, h - 0.03), at(k, h - 0.03)]);
    dye(b, BASALT_EDGE, 0).face([at(k, h - 0.03), at(k + 1, h - 0.03), at(k + 1, h, 0.86), at(k, h, 0.86)]);
  }
  dye(b, BASALT_TOP, 0).face(Array.from({ length: sides }, (_, k) => at(k, h, 0.86)));
}

/** Ciment de cendre : un pan de mur sorti de son coffrage de tôle, l'arc sur son cintre, l'auge de cendre et la truelle. */
const concrete = (): MeshData => {
  const b = new Builder(2410);
  front(b, -0.22, () => {
    const pale = '#aab4c4';
    // L'assise de basalte.
    for (const [x, w] of [[-0.55, 0.26], [-0.28, 0.25], [-0.03, 0.22]]) dye(b, pick(b, BASALT), 0.03).move(x, 0, 0, () => b.box(w, 0.17, 0.44, { bevel: 0.025 }));
    b.move(0, 0.17, 0, () => {
      const [cx, cy, q] = [0.42, 0.2, 0.38];
      const arcs = (r: number, a0: number, a1: number, n: number): Point[] => Array.from({ length: n + 1 }, (_, k): Point => { const a = lerp(a0, a1, k / n); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
      plate(b, [[-0.66, 0], [0.04, 0], ...arcs(q, Math.PI, 1.02, 8), [0.7, 0.66], [0.62, 0.74], [0.7, 0.84], [0.63, 0.94], [-0.66, 0.94]], 0.36, pale, { by: 0.028, edge: '#dbe4f0', side: '#8b95a6' });
      // Les planches du coffrage ont laissé leur trace, et leurs trous.
      for (const y of [0.235, 0.47, 0.705]) paint(b, [[-0.36, y - 0.008], [y > 0.55 ? 0.6 : y > 0.4 ? 0.12 : 0.02, y - 0.008], [y > 0.55 ? 0.6 : y > 0.4 ? 0.12 : 0.02, y + 0.008], [-0.36, y + 0.008]], 0.183, '#8893a4');
      for (const [x, y] of [[-0.12, 0.35], [-0.12, 0.82], [0.28, 0.82], [-0.12, 0.12]]) paint(b, spot(x, y, 0.024, 8), 0.184, '#5f6878');
      // La cassure : le gravier de lave et les fers.
      for (const [y, z] of [[0.7, 0.1], [0.72, -0.08], [0.88, 0.08], [0.88, -0.1]]) dye(b, '#b4532f', 0).tube([[0.55, y, z], [0.74, y + 0.01, z], [0.84, y + (y > 0.8 ? 0.05 : -0.03), z]], 0.02, 6);
      // Le cintre de cuivre rouge sous l'arc, et sa chandelle à vis.
      const [lo, hi] = [arcs(q - 0.045, Math.PI, 0.95, 9), arcs(q - 0.004, Math.PI, 0.95, 9)];
      for (let k = 1; k < lo.length; k++) {
        const at = ([x, y]: Point, z: number): Vec3 => [x, y, z];
        dye(b, '#e88f58', 0).face([at(lo[k - 1], 0.22), at(hi[k - 1], 0.22), at(hi[k], 0.22), at(lo[k], 0.22)]);
        dye(b, '#a9552f', 0).face([at(lo[k - 1], 0.22), at(lo[k], 0.22), at(lo[k], -0.2), at(lo[k - 1], -0.2)]);
      }
      dye(b, '#7d8f97', 0).move(cx, -0.17, 0.02, () => b.lathe([[0.1, 0], [0.1, 0.03], [0.042, 0.05], [0.042, 0.42], [0.026, 0.43], [0.026, 0.62], [0.07, 0.66], [0.07, 0.695], [0, 0.695]], 10));
      dye(b, BRASS, 0, 1).move(cx, 0.27, 0.02, () => b.lathe([[0.03, -0.02], [0.07, -0.02], [0.07, 0.025], [0.03, 0.03]], 8, { smooth: false }));
      // La banche de tôle rivée, encore serrée à gauche.
      b.move(-0.53, 0.0, 0.205, () => {
        plate(b, [[-0.17, -0.02], [0.17, -0.02], [0.17, 1.0], [-0.17, 1.0]], 0.05, '#c46a3e', { by: 0.014, edge: '#f0a878', side: '#8a4527' });
        for (const y of [0.16, 0.5, 0.84]) plate(b, [[-0.18, y - 0.035], [0.18, y - 0.035], [0.18, y + 0.035], [-0.18, y + 0.035]], 0.11, '#a9552f', { by: 0.012, edge: '#e0905c', side: '#7a3b22' });
        for (const y of [0.33, 0.67]) for (const x of [-0.11, 0.11]) dye(b, '#ffd0a0', 0).move(x, y, 0.028, () => b.ball(0.024, 0.024, 0.02, { detail: 0 }));
      });
    });
    // L'auge et sa cendre.
    b.move(-0.2, 0, 0.52, () => b.turn(0.12, () => {
      const rim = oblong(0.6, 0.34, 0.04);
      dye(b, '#6f8790', 0);
      loft(b, rim, [[-0.06, 0], [0, 0.2]], false);
      dye(b, '#b8cbd1', 0);
      loft(b, rim, [[0, 0.17], [0.02, 0.175], [0.02, 0.205], [-0.02, 0.21]], false);
      dye(b, '#5f565e', 0).face(oblong(0.6, 0.34, 0.04).map(([x, z]): Vec3 => [x * 0.97, 0.188, z * 0.96]));
      dye(b, '#6a6068', 0);
      b.size(1, 1, 0.56, () => b.lathe([[0.27, 0.18], [0.2, 0.25], [0.1, 0.34], [0, 0.37]], 9, { smooth: false, rough: 0.07 }));
      for (const [x, y, z, c] of [[-0.12, 0.27, 0.05, '#b8694f'], [0.06, 0.31, 0.06, '#d8d0cc'], [0.13, 0.25, 0.07, '#b8694f'], [-0.03, 0.27, 0.1, '#d8d0cc']] as const) dye(b, c, 0).move(x, y, z, () => b.ball(0.026, 0.022, 0.024, { detail: 0, flat: true }));
    }));
    // La truelle, la pointe au sol.
    b.move(0.42, 0.0, 0.5, () => b.roll(-0.2, () => b.pitch(-0.24, () => {
      plate(b, soft([[0, 0.0], [0.17, 0.3], [0.15, 0.4], [-0.15, 0.4], [-0.17, 0.3]]), 0.035, '#c3d2d8', { by: 0.018, edge: '#f7fcff', side: '#7f939b' });
      dye(b, '#8ea3ab', 0).tube([[0, 0.36, 0.015], [0, 0.45, 0.05], [0, 0.52, 0.0]], 0.022, 6);
      dye(b, '#d8432c', 0).move(0, 0.5, 0, () => b.lathe([[0.03, 0], [0.042, 0.03], [0.05, 0.13], [0.04, 0.22], [0.048, 0.26], [0, 0.29]], 10));
      dye(b, BRASS, 0, 1).move(0, 0.49, 0, () => b.lathe([[0.034, 0], [0.046, 0.012], [0.046, 0.035], [0.034, 0.045]], 10));
    })));
  });
  return b.build(0.4);
};

/** Géothermie : la tête de puits aux vannes peintes, son manomètre et son panache, les tuyaux plongés dans le basalte. */
const geothermal = (): MeshData => {
  const b = new Builder(2411);
  front(b, 0, () => {
    crag(b, [[-0.68, 0.1], [-0.52, 0.32], [0.5, 0.32], [0.71, 0.14], [0.68, -0.12], [0.34, -0.33], [-0.24, -0.35], [-0.66, -0.18]], [[1, 0, 0], [1, 0.2, 0], [0.88, 0.3, 0.025]], BASALT, { edge: BASALT_EDGE, top: BASALT_TOP });
    for (const line of [[[-0.48, 0.05], [-0.34, 0.12], [-0.2, 0.08], [-0.04, 0.14], [0.1, 0.07], [0.26, 0.13], [0.46, 0.08]], [[-0.2, 0.08], [-0.26, 0.19]], [[0.26, 0.13], [0.3, 0.02]]] as const) {
      paint(b, streak(line, line.map((_, k) => (k && k < line.length - 1 ? 0.026 : 0.01))), 0.323, EMBER, 2);
      paint(b, streak(line, line.map((_, k) => (k && k < line.length - 1 ? 0.01 : 0.002))), 0.326, MOLTEN, 2);
    }
    const flange = (y: number, r: number, color: string, both = false): void => void dye(b, color, 0).lathe([...(both ? [[r * 0.6, y - 0.036] as const] : []), [r, y - 0.032], [r, y + 0.032], [r * 0.6, y + 0.036]], 10);
    const mint = '#8adcc4';
    const [yolk, coral] = ['#f3bd3f', '#f0654a'];
    // Le puits.
    b.move(0, 0, 0, () => {
      dye(b, mint, 0).lathe([[0.13, 0.2], [0.13, 0.46]], 14);
      dye(b, mint, 0).lathe([[0.12, 0.45], [0.18, 0.53], [0.2, 0.62], [0.18, 0.71], [0.12, 0.79]], 14);
      dye(b, mint, 0).lathe([[0.12, 0.78], [0.12, 1.08], [0.1, 1.1], [0.1, 1.2]], 14);
      flange(0.45, 0.2, CREAM);
      flange(0.83, 0.18, CREAM);
      flange(1.1, 0.17, CREAM);
      dye(b, CHROME, 0, 1).lathe([[0.1, 1.18], [0.13, 1.2], [0.13, 1.26], [0.1, 1.27], [0, 1.24]], 12);
      b.move(0, 0.62, 0.3, () => valve(b, 0.2, coral, CREAM, 0.032));
      dye(b, CHROME, 0, 1);
      b.move(0, 0.62, 0, () => facedLathe(b, [[0.04, 0.17], [0.04, 0.3]], 8));
    });
    // Le bras droit, coudé vers la roche, sa vanne couchée dessus.
    dye(b, yolk, 0);
    pipe(b, [[0.1, 0.95, 0.0], [0.34, 0.95, 0.0], [0.45, 0.92, 0.0], [0.52, 0.83, 0.0], [0.54, 0.7, 0.0], [0.54, 0.2, 0.0]], 0.078, 10);
    b.move(0.54, 0, 0, () => { flange(0.56, 0.13, CREAM); flange(0.36, 0.13, CREAM); });
    b.move(0.24, 0.95, 0, () => b.roll(Math.PI / 2, () => flange(0, 0.13, CREAM, true)));
    b.move(0.4, 1.0, 0.0, () => { dye(b, CHROME, 0, 1).lathe([[0.024, 0], [0.024, 0.17]], 7); b.move(0, 0.17, 0, () => b.pitch(-Math.PI / 2 + 0.55, () => valve(b, 0.12, coral, CREAM, 0.022))); });
    // Le bras gauche, plus bas, et le manomètre.
    dye(b, yolk, 0);
    pipe(b, [[-0.15, 0.62, 0], [-0.34, 0.62, 0], [-0.43, 0.59, 0], [-0.49, 0.5, 0], [-0.5, 0.4, 0], [-0.5, 0.2, 0]], 0.07, 10);
    b.move(-0.5, 0, 0, () => flange(0.36, 0.12, CREAM));
    b.move(-0.26, 0.62, 0, () => b.roll(Math.PI / 2, () => flange(0, 0.12, CREAM, true)));
    dye(b, CHROME, 0, 1).tube([[-0.42, 0.64, 0], [-0.42, 0.86, 0.02]], 0.03, 8);
    b.move(-0.42, 1.0, 0.06, () => b.pitch(-0.28, () => {
      dye(b, '#51636b', 0);
      facedLathe(b, [[0, -0.06], [0.19, -0.06], [0.215, -0.03], [0.215, 0.03], [0.2, 0.05], [0.18, 0.05]], 18);
      paint(b, spot(0, 0, 0.183, 18), 0.042, '#fff8e6');
      const zone = (a0: number, a1: number, color: string): void => paint(b, [...Array.from({ length: 6 }, (_, k): Point => { const a = lerp(a0, a1, k / 5); return [Math.cos(a) * 0.16, Math.sin(a) * 0.16]; }), ...Array.from({ length: 6 }, (_, k): Point => { const a = lerp(a1, a0, k / 5); return [Math.cos(a) * 0.112, Math.sin(a) * 0.112]; })], 0.045, color);
      zone(1.75, 3.9, '#59bfa4');
      zone(0.55, 1.75, yolk);
      zone(-0.75, 0.55, coral);
      b.roll(-0.62, () => paint(b, [[-0.02, -0.035], [0.02, -0.035], [0.005, 0.15], [-0.005, 0.15]], 0.049, SOOT));
      paint(b, spot(0, 0, 0.03, 9), 0.052, SOOT);
    }));
    // Le panache.
    for (const [x, y, z, q] of [[0.0, 1.32, 0, 0.09], [0.05, 1.44, 0.02, 0.13], [0.17, 1.55, 0, 0.17], [0.02, 1.62, -0.05, 0.13], [0.33, 1.66, -0.02, 0.15], [0.47, 1.76, 0, 0.09]]) dye(b, '#e9f3ff', 0).move(x, y, z, () => b.ball(q, q * 0.92, q, { detail: 1 + Number(q > 0.16), under: 0.88 }));
  });
  return b.build(0.4);
};

/** Armure de céramique : des écailles sombres, la chaleur qui passe entre elles, dressées sur leur support. */
const ceramic = (): MeshData => {
  const b = new Builder(2412);
  front(b, -0.28, () => {
    b.move(0, 0.13, 0, () => {
      // Le buste : à chaque hauteur sa demi-largeur et sa demi-profondeur.
      const waist: ReadonlyArray<readonly [number, number, number]> = [[0.34, 0.27, 0.19], [0.46, 0.26, 0.185], [0.66, 0.33, 0.23], [0.86, 0.385, 0.26], [1.0, 0.37, 0.235], [1.1, 0.28, 0.19], [1.16, 0.17, 0.14]];
      const body = (u: number, y: number, lift = 0): Vec3 => {
        let k = 1;
        while (k < waist.length - 1 && waist[k][0] < y) k++;
        const [p, q] = [waist[k - 1], waist[k]];
        const f = Math.max(0, Math.min(1, (y - p[0]) / (q[0] - p[0])));
        const [w, d] = [lerp(p[1], q[1], f) + lift, lerp(p[2], q[2], f) + lift];
        const [sx, cz] = [Math.sin(u * TAU), Math.cos(u * TAU)];
        return [Math.sign(sx) * Math.abs(sx) ** 0.86 * w, y, Math.sign(cz) * Math.abs(cz) ** 0.86 * d];
      };
      // Dessous, la doublure qui rougeoie.
      dye(b, '#ff5a14', 0, 2);
      const ys = [0.36, 0.52, 0.68, 0.84, 1.0, 1.1, 1.15];
      for (let k = 1; k < ys.length; k++) for (let s = 0; s < 18; s++) b.face([body(s / 18, ys[k - 1]), body((s + 1) / 18, ys[k - 1]), body((s + 1) / 18, ys[k]), body(s / 18, ys[k])]);
      // Les écailles, rang sur rang, la pointe en bas.
      const tones = ['#574d6b', '#4a415c', '#665b7c'];
      const rows = 6;
      const n = 14;
      for (let k = 0; k < rows; k++) {
        const [top, low] = [0.5 + (k * 0.62) / rows + 0.012, 0.36 + (k * 0.62) / rows];
        for (let i = 0; i < n; i++) {
          const mid = (i + (k % 2 ? 0.5 : 0)) / n;
          const half = 0.41 / n;
          const line = [[mid - half, top, 0.012], [mid - half, low + 0.055, 0.032], [mid, low, 0.04], [mid + half, low + 0.055, 0.032], [mid + half, top, 0.012]] as const;
          const out = line.map(([u, y, l]) => body(u, y, l));
          const deep = line.map(([u, y]) => body(u, y, 0.004));
          const c = pick(b, tones);
          dye(b, c, 0.04, 1);
          const shade = hue(b, c, 0.05);
          const heart = body(mid, (top + low) / 2, 0.036);
          for (let e = 0; e < 5; e++) b.face([out[e], out[(e + 1) % 5], heart], 1, e === 1 || e === 2 ? hue(b, mix(c, '#d9c8e6', 0.32), 0.02) : shade);
          dye(b, '#ff7a2a', 0, 2);
          for (const e of [1, 2]) b.face([deep[e], deep[e + 1], out[e + 1], out[e]]);
        }
      }
      // Le col et la ceinture d'or.
      const band = (y0: number, y1: number, lift: number, color: string): void => {
        dye(b, color, 0, 1);
        for (let s = 0; s < 18; s++) {
          const [u, v] = [s / 18, (s + 1) / 18];
          b.face([body(u, y0, lift), body(v, y0, lift), body(v, y1, lift), body(u, y1, lift)]).face([body(u, y1, lift), body(v, y1, lift), body(v, y1, 0), body(u, y1, 0)]).face([body(v, y0, lift), body(u, y0, lift), body(u, y0, 0), body(v, y0, 0)]);
        }
      };
      band(1.1, 1.17, 0.035, GOLD);
      band(0.38, 0.45, 0.055, GOLD);
      dye(b, CUT, 0).face(Array.from({ length: 18 }, (_, s) => body(s / 18, 1.162)));
      // Le cœur, sur la poitrine.
      b.move(0, 0.86, 0.315, () => b.pitch(-0.06, () => {
        dye(b, GOLD, 0, 1);
        facedLathe(b, [[0.13, -0.05], [0.13, 0.02], [0.105, 0.038], [0.088, 0.02]], 18);
        dye(b, '#ffb03c', 0, 2);
        facedLathe(b, [[0.092, 0.016], [0.055, 0.036], [0, 0.044]], 14);
      }));
      // Les épaulières : deux lames chacune, leur bord d'or.
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) b.move(s * (0.43 - k * 0.07), 0.9 + k * 0.125, 0, () => b.roll(-s * (0.62 - k * 0.3), () => {
        b.size(0.165 + k * 0.03, 0.11 + k * 0.02, 0.2 + k * 0.035, () => {
          dye(b, tones[k ? 2 : 0], 0, 1).lathe([[1, 0.1], [0.92, 0.55], [0.6, 0.92], [0, 1.08]], 14);
          dye(b, GOLD, 0, 1).lathe([[0.86, -0.22], [1.1, -0.16], [1.12, 0.12], [0.98, 0.22]], 14);
        });
      }));
      // Les tassettes.
      for (const u of [-0.32, -0.19, -0.065, 0.065, 0.19, 0.32]) {
        const w = 0.054;
        const at = (du: number, y: number, l: number): Vec3 => body(u + du, y, l);
        const line = [at(-w, 0.4, 0.045), at(-w * 1.1, 0.24, 0.1), at(0, 0.18, 0.115), at(w * 1.1, 0.24, 0.1), at(w, 0.4, 0.045)].map((v, k): Vec3 => [v[0], [0.4, 0.24, 0.18, 0.24, 0.4][k], v[2]]);
        dye(b, tones[0], 0.04, 1);
        const c = hue(b, tones[0], 0.05);
        b.face([line[0], line[1], line[2]], 1, c).face([line[0], line[2], line[4]], 1, c).face([line[4], line[2], line[3]], 1, c);
        for (const k of [1, 2]) dye(b, GOLD, 0).face([[line[k][0] * 1.0, line[k][1] - 0.03, line[k][2]], [line[k + 1][0], line[k + 1][1] - 0.03, line[k + 1][2]], line[k + 1], line[k]]);
      }
    });
    // Le support d'alliage blanc, son anneau de braise.
    dye(b, CERAMIC, 0).lathe([[0.3, 0], [0.3, 0.03], [0.26, 0.055]], 22);
    dye(b, '#ff8a2e', 0, 2).lathe([[0.26, 0.052], [0.2, 0.06]], 22);
    dye(b, CERAMIC, 0).lathe([[0.2, 0.058], [0.08, 0.085], [0.055, 0.13], [0.055, 0.5]], 14);
  });
  return b.build(0.4);
};

export const HIGH_FINDS: Record<string, () => MeshData> = {
  'find:antler': antler,
  'find:terrace': terrace,
  'find:cheese': cheese,
  'find:cablecar': cablecar,
  'find:bunker': bunker,
  'find:laser': laser,
  'find:obsidian': obsidian,
  'find:mould': mould,
  'find:bath': bath,
  'find:concrete': concrete,
  'find:geothermal': geothermal,
  'find:ceramic': ceramic,
};
