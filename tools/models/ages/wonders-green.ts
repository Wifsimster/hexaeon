import { basket, CREAM, cream, facing, hanging, jar, over, ROPE, type Spot, TAU, team, upright, WHITE } from '../buildings.ts';
import { AMBER, AQUA, CERAMIC, type Craft, disc, type Draw, type Flat, GOLD, halo, LAMP, plate, raise, roundDoor, sash, shell } from '../epochs.ts';
import { clamp, cross, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, type MeshData, mix } from '../lib/engine/mesh.ts';

// Les Merveilles de la forêt et du marais : l'Arbre-Monde et le Lotus céleste,
// leurs cœurs (une étoile, une goutte) et leurs deux chantiers. Une unité : la
// même que les bâtiments ; façade vers +z, sol en y = 0.

// ------------------------------------------------------------- outils

const polar = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);
const both = (draw: (s: number) => void): void => { for (const s of [-1, 1]) draw(s); };
/** Au bord d'un cercle, tourné vers dehors. */
const around = (b: Builder, u: number, r: number, y: number, draw: () => void): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));
const smooth = (v: number): number => { const x = clamp(v, 0, 1); return x * x * (3 - 2 * x); };
const pick = <T>(b: Builder, list: readonly T[]): T => list[Math.floor(b.random() * list.length)];
const gold = (b: Builder): void => void b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 });
const lit = (b: Builder, color: string, glow: 1 | 2 | 3 = 3): void => void b.use(color, { glow, vary: 0, snow: 0 });
/** Une petite lampe ronde, et un point de lumière posé. */
const bulb = (b: Builder, r: number, tall = 1.25): void => void b.lathe([[0, -r], [r * 0.72, -r * 0.7], [r, -r * 0.05], [r * 0.7, r * 0.7], [0, r * tall * 1.15]], 8);
const speck = (b: Builder, r: number): void => void b.lathe([[r, -r * 0.1], [0, r * 0.6]], 5);
/** Une fleur à cinq pétales, à plat, son cœur d'or. */
function flower(b: Builder, r: number, color: string): void {
  b.use(color, { vary: 0.04, sway: 0.01, snow: 0.6 });
  for (let k = 0; k < 5; k++) { const [c, l, t, q] = [polar(k / 5, r * 0.1, 0.002), polar(k / 5 - 0.085, r * 0.7, r * 0.22), polar(k / 5, r, r * 0.12), polar(k / 5 + 0.085, r * 0.7, r * 0.22)]; b.face([c, l, t, q]); }
  b.use('#ffc84a', { vary: 0, snow: 0.2 }); speck(b, r * 0.32);
}
/** Une courbe douce qui passe par des points. */
const spline = (p: (k: number) => number, n: number, v: number): number => {
  const t = clamp(v, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(t));
  const f = t - i;
  const [a, c, d, e] = [p(Math.max(0, i - 1)), p(i), p(i + 1), p(Math.min(n - 1, i + 2))];
  return 0.5 * (2 * c + (d - a) * f + (2 * a - 5 * c + 4 * d - e) * f * f + (3 * c - a - 3 * d + e) * f ** 3);
};
const curve = (pts: readonly Vec3[]) => (v: number): Vec3 => [spline((k) => pts[k][0], pts.length, v), spline((k) => pts[k][1], pts.length, v), spline((k) => pts[k][2], pts.length, v)];

/** Un membre cannelé le long d'une courbe ; `paint` reçoit le rang, la face, combien elle regarde le ciel, et sa hauteur. */
function limb(b: Builder, path: readonly Vec3[], r: (v: number) => number, sides: number, paint: (k: number, i: number, up: number, y: number) => void, o: { flute?: number; cap?: () => void } = {}): void {
  const { flute = 0.08, cap } = o;
  let side: Vec3 = [1, 0, 0];
  const rows = path.map((p, k) => {
    const d = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    if (!k) side = unit(cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d));
    const h = side[0] * d[0] + side[1] * d[1] + side[2] * d[2];
    side = unit([side[0] - d[0] * h, side[1] - d[1] * h, side[2] - d[2] * h]);
    const up = cross(d, side);
    const q = r(k / (path.length - 1));
    return Array.from({ length: sides }, (_, i): Vec3 => {
      const a = (i / sides) * TAU;
      const f = q * (i % 2 ? 1 + flute : 1 - flute);
      const [x, y] = [Math.cos(a) * f, Math.sin(a) * f];
      return [p[0] + side[0] * x + up[0] * y, p[1] + side[1] * x + up[1] * y, p[2] + side[2] * x + up[2] * y];
    });
  });
  for (let k = 1; k < rows.length; k++) for (let i = 0; i < sides; i++) {
    const quad = [rows[k - 1][i], rows[k - 1][(i + 1) % sides], rows[k][(i + 1) % sides], rows[k][i]];
    const n = unit(cross(sub(quad[1], quad[0]), sub(quad[3], quad[0])));
    paint(k, i, n[1], quad[0][1]);
    b.face(quad);
  }
  if (cap) { cap(); b.face(rows[rows.length - 1]); }
}
/** Un plancher en couronne, lame par lame, de `u0` à `u1` (en tours). */
function deck(b: Builder, r0: number, r1: number, y: number, u0: number, u1: number, n: number, tones: readonly string[], thick = 0.03): void {
  for (let k = 0; k < n; k++) {
    const [a, c] = [lerp(u0, u1, (k + 0.05) / n), lerp(u0, u1, (k + 0.95) / n)];
    const out = r1 + (b.random() - 0.5) * 0.014;
    b.use(pick(b, tones), { vary: 0.05, snow: 0.8 }).face([polar(a, out, y), polar(c, out, y), polar(c, r0, y), polar(a, r0, y)]);
    b.face([polar(a, out, y - thick), polar(c, out, y - thick), polar(c, out, y), polar(a, out, y)], 0.85).face([polar(a, r0, y - thick), polar(c, r0, y - thick), polar(c, out, y - thick), polar(a, out, y - thick)], 0.7);
  }
}
/** Une feuille d'étoffe en pointes sous un bord, un lé sur deux à la couleur du joueur. */
function valance(b: Builder, r: number, y: number, h: number, u0: number, u1: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const [a, m, c] = [lerp(u0, u1, i / n), lerp(u0, u1, (i + 0.5) / n), lerp(u0, u1, (i + 1) / n)];
    const line = [polar(a, r, y), polar(a, r * 1.012, y - h * 0.55), polar(m, r * 1.02, y - h), polar(c, r * 1.012, y - h * 0.55), polar(c, r, y)];
    if (i % 2) cream(b, 0.004); else team(b, 0.004);
    b.face(line).face([...line].reverse(), 0.8);
  }
}

// ================================================= la forêt : l'Arbre-Monde

const ALIVE = ['#a27a52', '#916a45', '#b38a5f'] as const;
const PLANK = ['#c39461', '#b18453', '#d3a673'] as const;
const MOSS = ['#5f7236', '#6d8a3a', '#809c43'] as const;
const LILAC = '#c9a6f5';

const bark = (b: Builder, tone: string, moss = 0.9) => (_: number, i: number, up: number, y: number): void => {
  const lush = clamp((up - 0.35) * 1.8, 0, 1) * clamp((moss + 0.4 - y) * 2, 0, 1);
  b.use(mix(i % 2 ? tone : mix(tone, '#5a3d28', 0.42), MOSS[1 + (i % 2)], lush), { vary: 0.05, snow: 0.3 + 0.5 * Math.max(0, up) });
};

/** Les coupoles : l'angle, l'éloignement, la hauteur du bord, puis demi-profondeur, demi-largeur et flèche. L'étoile tient dans le puits qu'elles laissent. */
interface Dome { u: number; r: number; y: number; R: number; W: number; H: number; team?: boolean }
const DOMES: readonly Dome[] = [
  { u: 0.14, r: 1.04, y: 2.12, R: 0.37, W: 0.43, H: 0.34, team: true },
  { u: 0.245, r: 0.965, y: 2.6, R: 0.44, W: 0.52, H: 0.42, team: true },
  { u: 0.355, r: 0.96, y: 2.93, R: 0.45, W: 0.57, H: 0.44, team: true },
  { u: 0.425, r: 1.1, y: 2.44, R: 0.28, W: 0.33, H: 0.26 },
  { u: 0.5, r: 0.96, y: 3.12, R: 0.45, W: 0.68, H: 0.44, team: true },
  { u: 0.595, r: 1.1, y: 2.54, R: 0.28, W: 0.33, H: 0.26 },
  { u: 0.65, r: 0.96, y: 3.02, R: 0.45, W: 0.57, H: 0.44, team: true },
  { u: 0.76, r: 0.975, y: 2.72, R: 0.44, W: 0.52, H: 0.42, team: true },
  { u: 0.858, r: 1.025, y: 2.28, R: 0.37, W: 0.43, H: 0.34, team: true },
];
const CREST: Dome = { u: 0.51, r: 0.99, y: 3.5, R: 0.4, W: 0.46, H: 0.42, team: true };

/** Une coupole de feuilles, rang sur rang, bordée d'un feston. */
function canopy(b: Builder, d: Dome, seed: number): void {
  const { R, W, H } = d;
  const skin: Spot = (u, v) => {
    const a = clamp(v, -0.2, 1) * Math.PI * 0.5;
    const q = Math.max(0, Math.cos(a)) ** 0.72 * (1 + 0.05 * Math.sin(u * TAU * 5 + seed) * Math.cos(a));
    return [Math.sin(u * TAU) * q * W, H * Math.sin(a), Math.cos(u * TAU) * q * R];
  };
  b.use('#2f6238', { vary: 0.03, snow: 0.5, sway: 0.02 });
  for (let i = 0; i < 14; i++) for (let j = 0; j < 3; j++) b.face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => over(skin, p / 14, q / 3, -0.014)).slice(0, j === 2 ? 3 : 4));
  b.use('#40602f', { vary: 0.03, snow: 0 }).size(W, 1, R, () => b.lathe([[0.06, 0.12], [0.97, 0]], 14));
  const rows = R > 0.3 ? 8 : 6;
  for (let k = 0; k < rows; k++) {
    const v = k / rows;
    const n = Math.max(5, Math.round((TAU * Math.sqrt((R * R + W * W) / 2) * Math.cos(v * Math.PI * 0.5) ** 0.72) / 0.135)) + (k ? 0 : 1);
    const m = k ? n : n - (n % 2);
    for (let i = 0; i < m; i++) {
      const trim = k === 0 && d.team;
      const u = (i + (k % 2) / 2 + (trim ? 0 : (b.random() - 0.5) * 0.35)) / m;
      const w = (0.64 / m) * (trim ? 0.86 : 0.85 + b.random() * 0.4);
      const low = v - 0.05 - b.random() * 0.06;
      const top = Math.min(1, v + 0.21);
      const lift = trim ? 0.045 : 0.045 + b.random() * 0.045;
      const [A, L, T, Q] = [over(skin, u, top, 0), over(skin, u - w, lerp(low, top, 0.45), 0.014), over(skin, u, low, lift), over(skin, u + w, lerp(low, top, 0.45), 0.014)];
      if (trim) b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0.02, snow: 0.6, sway: 0.02 });
      else b.use(mix('#3a823b', '#a6d459', clamp(v * 0.92 + 0.04 + (b.random() - 0.5) * 0.3, 0, 1)), { vary: 0.06, snow: 0.95, sway: 0.03 });
      b.face([A, L, T], 0.96).face([A, T, Q], 1.05);
    }
  }
  for (let k = 0; k < (d.team ? 6 : 3); k++) { const [u, v] = [k * 0.382 + seed * 0.3, 0.3 + (k % 3) * 0.2]; facing(b, over(skin, u, v, 0.05), unit(sub(skin(u + 0.02, v), skin(u - 0.02, v))), unit(sub(skin(u, v - 0.05), skin(u, v + 0.05))), () => flower(b, 0.042, ['#fff1d6', '#f7c6d8', '#fbe3a0'][k % 3])); }
}
/** Une coupole encore nue : un cerceau d'or, des arceaux qui guideront les feuilles. */
function bare(b: Builder, d: Dome): void {
  const at = (u: number, v: number): Vec3 => { const q = Math.cos((v * Math.PI) / 2) ** 0.72; return [Math.sin(u * TAU) * d.W * q, d.H * Math.sin((v * Math.PI) / 2), Math.cos(u * TAU) * d.R * q]; };
  b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(seq(16).map((u) => at(u, 0)), 0.014, 4).tube(seq(12).map((u) => at(u, 0.5)), 0.01, 3);
  for (let k = 0; k < 7; k++) b.use(ALIVE[2], { vary: 0.04, snow: 0.5 }).tube([0, 0.35, 0.7, 0.99].map((v) => at(k / 7, v)), 0.012, 3);
}
const onDome = (b: Builder, d: Dome, draw: () => void): void => around(b, d.u, d.r, d.y, draw);

/** Dix brins : chacun est une racine en bas, une branche en haut ; le tronc est leur torsade. */
const ROOTS = [0.078, 0.17, 0.262, 0.355, 0.45, 0.545, 0.64, 0.735, 0.828, 0.922] as const;
const BEARS = [3, 4, 4, 5, 6, 7, 8, 0, 1, 2] as const;
const strand = (k: number): ((v: number) => Vec3) => {
  const u = ROOTS[k];
  const front = k === 0 || k === 9;
  const far = front ? 1.15 : 1.08 + (k % 3) * 0.035;
  const t = (y: number): number => u + 0.3 * smooth((y - 0.45) / 1.9);
  const w = (u + 0.3) % 1;
  const d = DOMES[BEARS[k]];
  const near = ((d.u - w + 1.5) % 1) - 0.5;
  const [end, dy] = [k === 1 ? 0.04 : k === 2 ? -0.05 : 0, 0.06];
  return curve([
    polar(u, far + 0.03, -0.36), polar(u, far, 0.02), polar(u, far - (front ? 0.13 : 0.14), 0.42), polar(u, 0.76, 0.77), polar(t(1.05), 0.51, 1.06), polar(t(1.45), 0.355, 1.45),
    polar(t(1.85), 0.31, 1.85), polar(t(2.18), 0.36, 2.18), polar(w + near * 0.3, 0.55, 2.44), polar(w + near * 0.75, lerp(0.62, d.r, 0.6), lerp(2.56, d.y, 0.5) - 0.02), polar(d.u + end, d.r, d.y + dy),
  ]);
};
const girth = (v: number): number => lerp(0.112, 0.046, v) + 0.03 * Math.exp(-((v - 0.27) ** 2) / 0.02);
/** Plus de facettes là où le brin tourne, à l'épaule du tronc. */
const pace = (f: number): number => f - 0.05 * (Math.sin((f - 0.34) * TAU) + Math.sin(0.34 * TAU));
const strands = (b: Builder, from: number, to: number, which: readonly number[] = ROOTS.map((_, k) => k), cut = false): void => which.forEach((k) => {
  const p = strand(k);
  const n = Math.round(20 * (to - from));
  limb(b, seq(n).map((f) => p(lerp(from, to, pace(f)))), (f) => girth(lerp(from, to, pace(f))), 8, bark(b, ALIVE[k % 3]), cut ? { cap: () => b.use('#e2b981', { vary: 0.03, snow: 0.6 }) } : {});
});

// ------------------------------------------------------------ le sol

/** Un champignon des étoiles : chapeau bombé, lamelles qui luisent. */
function glowcap(b: Builder, x: number, y: number, z: number, r: number, h: number, o: { hue?: string; light?: string; lean?: number; dots?: number; n?: number } = {}): void {
  const { hue = '#efe0c4', light = AQUA, lean = 0, dots = 4, n = 11 } = o;
  b.move(x, y, z, () => {
    b.use('#efe2c8', { vary: 0.02, snow: 0.2 }).tube([[0, -0.08, 0], [0, h * 0.4, 0], [lean * h, h, 0]], [r * 0.26 + 0.005, r * 0.16 + 0.004, r * 0.18 + 0.004], 6);
    b.move(lean * h, h, 0, () => b.roll(-lean * 0.8, () => {
      lit(b, light); b.lathe([[r * 0.14, r * 0.02], [r * 0.93, 0]], n);
      b.use(hue, { vary: 0.02, snow: 0.9 }).lathe([[r * 0.93, 0], [r, r * 0.06], [r * 0.72, r * 0.46], [0, r * 0.66]], n);
      lit(b, light);
      for (let k = 0; k < dots; k++) { const [a, f] = [k * 2.4 + 0.5, 0.45 + (k % 3) * 0.17]; b.move(Math.sin(a) * r * f, r * (0.68 - f * f * 0.5), Math.cos(a) * r * f, () => speck(b, r * 0.12)); }
    }));
  });
}
/** Un champignon en tablette : une marche, une lampe dessous. */
const shelf = (b: Builder, r: number, hue: string, light: string = AQUA): void => {
  b.use(hue, { vary: 0.04, snow: 0.9 }).lathe([[r, 0], [r * 0.95, r * 0.2], [0, r * 0.28]], 10);
  lit(b, light); b.lathe([[r * 0.3, -r * 0.3], [r * 0.97, -0.002]], 10);
};
function fern(b: Builder, x: number, z: number, s = 1, y = 0.01): void {
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4 + x * 9;
    b.use(k % 2 ? '#5f9440' : '#86b852', { vary: 0.08, sway: 0.05, snow: 0.8 }).blade([x, y, z], [Math.cos(a), 0.9 - (k % 3) * 0.2, Math.sin(a)], (0.15 + b.random() * 0.05) * s, 0.052 * s, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.95, 0.06, 0.04 * s);
  }
}
/** Une rondelle d'arbre, ses cernes, dont une qui luit. */
function slice(b: Builder, x: number, z: number, r: number, y: number, glow = false, n = 14): void {
  b.move(x, y, z, () => {
    b.use(ALIVE[1], { vary: 0.05, snow: 0.6 }).lathe([[r, -0.12], [r, -0.004], [r * 0.93, 0]], n, { smooth: false, rough: 0.025 });
    b.use('#e2bd85', { vary: 0.02, snow: 0.8 }).lathe([[r * 0.935, -0.001], [0, 0.002]], n);
    for (const f of [0.72, 0.42]) { if (glow && f > 0.5) lit(b, AQUA); else b.use('#c4935a', { vary: 0.02, snow: 0.7 }); b.lathe([[r * f, 0.001], [r * (f - (glow && f > 0.5 ? 0.05 : 0.07)), 0.0045]], n); }
  });
}
/** Une mare de sève claire, sa margelle de racine, le filet qui la nourrit. */
function pool(b: Builder, u: number, r: number, R: number): void {
  const [x, , z] = polar(u, r);
  lit(b, AQUA); b.move(x, 0.036, z, () => b.lathe([[R, 0], [0, 0.002]], 16));
  b.use('#f2fffc', { glow: 1, vary: 0, snow: 0 }).move(x, 0.0395, z, () => b.lathe([[R * 0.55, 0], [R * 0.47, 0.001]], 14));
  limb(b, seq(16).map((f): Vec3 => [x + Math.sin(f * TAU) * R * 1.05, 0.035 + 0.012 * Math.sin(f * TAU * 3), z + Math.cos(f * TAU) * R * 1.05]), () => 0.026, 5, bark(b, ALIVE[2]));
  lit(b, AQUA);
  const [a, c] = [polar(u, r - R * 0.95, 0.04), polar(u, 0.58, 0.07)];
  const side = polar(u + 0.25, 0.022);
  b.face([[a[0] + side[0] * 1.6, a[1], a[2] + side[2] * 1.6], [c[0] + side[0], c[1], c[2] + side[2]], [c[0] - side[0], c[1], c[2] - side[2]], [a[0] - side[0] * 1.6, a[1], a[2] - side[2] * 1.6]]);
}
const grounds: Draw = (b) => {
  const n = 36;
  const reach = (a: number): number => 1.285 + 0.014 * Math.sin(a * 7 + 1) + 0.012 * Math.sin(a * 4);
  const at = (k: number, f: number, y: number): Vec3 => { const a = (k / n) * TAU; const r = reach(a) * f; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0.4, 0.034, '#a8b765'], [0.62, 0.032, '#9fb05e'], [0.8, 0.03, '#8da552'], [0.94, 0.018, '#769a45'], [1, -0.03, '#5d7a37'], [0.985, -0.35, '#7c5f40']];
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) {
    const worn = r < 4 && (k < 3 || k >= n - 3);
    b.use(worn ? mix(rows[r][2], '#d8b98a', 0.55) : rows[r][2], { vary: 0.035, snow: 0.85 }).face([at(k, rows[r][0], rows[r][1]), at(k + 1, rows[r][0], rows[r][1]), at(k + 1, rows[r - 1][0], rows[r - 1][1]), at(k, rows[r - 1][0], rows[r - 1][1])]);
  }
  // Le parvis : une tranche d'arbre immense, deux plus petites en marches.
  slice(b, 0, 0.97, 0.265, 0.058, true, 22);
  slice(b, 0.31, 1.08, 0.075, 0.045, false, 9); slice(b, -0.3, 1.1, 0.07, 0.045, false, 9);
  pool(b, 0.21, 0.93, 0.17); pool(b, 0.782, 0.95, 0.15);
};
/** Le plancher rond de la salle, et son pas de porte. */
const floor: Draw = (b) => {
  b.use(ALIVE[1], { vary: 0.04, snow: 0.6 }).lathe([[0.62, -0.35], [0.61, 0.06], [0.585, 0.082]], 26, { smooth: false, rough: 0.012 });
  b.use('#dcb07a', { vary: 0.02, snow: 0.6 }).lathe([[0.587, 0.081], [0.44, 0.084]], 26);
  b.use(PLANK[2], { vary: 0.03, snow: 0.6 }).move(0, 0, 0.62, () => b.box(0.34, 0.07, 0.14, { bevel: 0.012 }));
};
/** La salle ronde, sous la voûte des racines. */
const hall: Draw = (b) => {
  floor(b);
  for (let k = 0; k < 20; k++) {
    const [a, c] = [k / 20, (k + 1) / 20];
    b.use(k % 2 ? '#efbf7c' : '#dda560', { glow: 3, vary: 0.03, snow: 0 }).face([polar(a, 0.475, 0.08), polar(c, 0.475, 0.08), polar(c, 0.455, 0.74), polar(a, 0.455, 0.74)]);
  }
  b.use(ALIVE[0], { vary: 0.03, snow: 0.4 }).lathe([[0.49, 0.7], [0.5, 0.73], [0.47, 0.8], [0.4, 0.98]], 20);
  for (let k = 1; k < 10; k++) around(b, k / 10, 0.474, 0.2, () => b.pitch(-0.03, () => sash(b, 0.13, 0.36, { frame: ALIVE[1], lit: true, round: true, bars: [1, 1], edge: 0.024 })));
  b.move(0, 0.085, 0.46, () => roundDoor(b, 0.165, { frame: ALIVE[2], sill: ALIVE[1], deep: 0.06, leaf: () => {
    b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
    plate(b, disc(0.152, 0.14), 0.008);
    gold(b); b.move(0, 0.066, 0.008, () => plate(b, disc(0.07, 0, 14), 0.006));
    lit(b, AQUA); b.move(0, 0.08, 0.0155, () => b.face(disc(0.056, 0, 14).map(([x, y]): Vec3 => [x, y, 0])));
  } }));
  for (const u of [-0.2, 0.2]) b.move(u, 0.47, 0.545, () => drop(b, 0.75));
};
/** Une goutte de lumière au bout d'un fil d'or. */
function drop(b: Builder, s = 1, cord = 0.06, color: string = AMBER): void {
  gold(b); b.tube([[0, 0, 0], [0, -cord, 0]], 0.004, 3).move(0, -cord - 0.012 * s, 0, () => b.lathe([[0.024 * s, -0.012 * s], [0, 0.012 * s]], 7));
  lit(b, color, 2); b.move(0, -cord - 0.052 * s, 0, () => b.lathe([[0, -0.04 * s], [0.03 * s, -0.012 * s], [0.026 * s, 0.018 * s], [0, 0.034 * s]], 7));
}
/** Le cœur du tronc : entre les brins, la sève monte en veines claires sur le bois sombre. */
const sap: Draw = (b) => {
  const skin = curve([[0.4, 0.92, 0], [0.29, 1.4, 0], [0.235, 1.85, 0], [0.28, 2.2, 0], [0.44, 2.5, 0]]);
  const at = (i: number, j: number): Vec3 => { const [r, y] = skin(j / 9); return polar(i / 30 + 0.3 * smooth((y - 0.45) / 1.9), r, y); };
  for (let j = 0; j < 9; j++) for (let i = 0; i < 30; i++) {
    if (i % 3 === 1) lit(b, j > 6 ? '#c4f2e4' : AQUA); else b.use('#6d4c33', { vary: 0.05, snow: 0 });
    b.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
  }
  // Une rosace d'ambre au-dessus de la porte.
  b.move(0, 0.9, 0.47, () => b.pitch(Math.PI / 2 - 0.35, () => {
    b.use(ALIVE[2], { vary: 0.03, snow: 0.3 }).lathe([[0.15, -0.08], [0.152, 0.012], [0.125, 0.026], [0.115, 0.012]], 16);
    lit(b, LAMP, 2); b.lathe([[0.117, 0.012], [0, 0.016]], 16);
    b.use(ALIVE[1], { vary: 0.02, snow: 0 });
    for (let k = 0; k < 5; k++) b.tube([polar(k / 5, 0.03, 0.018), polar(k / 5, 0.12, 0.016)], 0.007, 3);
    b.lathe([[0.04, 0.014], [0.034, 0.024], [0, 0.026]], 9);
  }));
};

// ------------------------------------------------- galeries, passerelles

/** Des montants, une lisse, une corde. */
function rail(b: Builder, path: (f: number) => Vec3, n: number, h = 0.12, lamps = 0): void {
  for (let k = 0; k <= n; k++) { const [x, y, z] = path(k / n); b.use(ALIVE[k % 2], { vary: 0.05, snow: 0.3 }).tube([[x, y - 0.01, z], [x, y + h, z]], 0.011, 3); if (lamps && k % lamps === lamps >> 1) { lit(b, AMBER, 2); b.move(x, y + h + 0.026, z, () => bulb(b, 0.021)); } }
  const up = (f: number, q: number): Vec3 => { const [x, y, z] = path(f); return [x, y + q, z]; };
  b.use(ALIVE[2], { vary: 0.03, snow: 0.6 }).tube(seq(n).map((f) => up(f, h)), 0.013, 4);
  b.use(ROPE, { vary: 0.03, snow: 0.2 }).tube(seq(n).map((f) => up(f, h * 0.5)), 0.006, 3);
}
const TERRACE = 0.86;
/** La galerie posée sur l'épaule des racines, ouverte devant pour la porte. */
const gallery: Draw = (b) => {
  const [u0, u1] = [0.098, 0.902];
  deck(b, 0.56, 0.9, TERRACE, u0, u1, 42, PLANK);
  rail(b, (f) => polar(lerp(u0 + 0.004, u1 - 0.004, f), 0.878, TERRACE), 26, 0.12, 4);
  for (const u of [u0, u1]) rail(b, (f) => polar(u + (u < 0.5 ? 0.004 : -0.004), lerp(0.66, 0.878, f), TERRACE), 2);
  valance(b, 0.903, TERRACE - 0.012, 0.1, u0, u1, 41);
};
/** Les deux racines de devant portent des marches : on monte par elles à la galerie. */
const climb: Draw = (b) => {
  for (const k of [0, 9]) {
    const p = strand(k);
    const side = polar(ROOTS[k] + 0.25, 1);
    const out = polar(ROOTS[k], 1);
    for (let i = 0; i < 9; i++) {
      const [x, y, z] = p(0.125 + i * 0.0205);
      const g = girth(0.125 + i * 0.0205) * 0.93;
      b.use(PLANK[i % 3], { vary: 0.05, snow: 0.7 }).within([side[0], 0, out[0], x + out[0] * (g + 0.012), 0, 1, 0, y + 0.01, side[2], 0, out[2], z + out[2] * (g + 0.012)], () => b.box(0.17, 0.026, 0.085, { bevel: 0 }));
    }
    both((s) => {
      const line = (f: number): Vec3 => { const v = 0.13 + f * 0.165; const [x, y, z] = p(v); const g = girth(v) + 0.03; return [x + out[0] * g + side[0] * s * 0.085, y + 0.02, z + out[2] * g + side[2] * s * 0.085]; };
      rail(b, line, 4, 0.12);
    });
  }
};
const BALCONY = 1.62;
const balcony: Draw = (b) => {
  const [u0, u1] = [-0.19, 0.19];
  for (const u of [-0.15, -0.05, 0.05, 0.15]) limb(b, [polar(u, 0.4, 1.28), polar(u, 0.5, 1.4), polar(u, 0.6, BALCONY - 0.04)], (v) => lerp(0.045, 0.024, v), 6, bark(b, ALIVE[2], 0));
  deck(b, 0.34, 0.66, BALCONY, u0, u1, 17, PLANK);
  rail(b, (f) => polar(lerp(-0.148, 0.148, f), 0.64, BALCONY), 11, 0.12, 4);
  valance(b, 0.664, BALCONY - 0.012, 0.09, u0, u1, 13);
};
/** Une maison-gland, pendue sous sa coupole ; la cupule est son toit d'écailles. */
function acorn(b: Builder, y: number, s: number, top: number): void {
  b.move(0, y, 0, () => {
    b.use(ROPE, { vary: 0.03, snow: 0.2 }).tube([[0, 0.28 * s, 0], [0, top - y, 0]], 0.012, 4);
    b.size(s, s, s, () => {
      b.use('#d9a05a', { vary: 0.02, snow: 0.2 }).lathe([[0, -0.21], [0.125, -0.105], [0.172, 0.0], [0.165, 0.1]], 13);
      const cup: Spot = (u, v) => { const a = v * Math.PI * 0.5; const q = 0.215 * Math.cos(a) ** 0.8; return [Math.sin(u * TAU) * q, 0.085 + Math.sin(a) * 0.19, Math.cos(u * TAU) * q]; };
      b.use('#6d4c33', { vary: 0.03, snow: 0.5 }).lathe([[0.15, 0.09], [0.213, 0.084], [0.15, 0.235], [0, 0.272]], 11);
      for (let k = 0; k < 4; k++) { const n = 13 - k * 3; for (let i = 0; i < n; i++) { const u = (i + (k % 2) / 2) / n; const v = k / 4; b.use(k === 1 ? (i % 2 ? CREAM : WHITE) : ALIVE[(i + k) % 3], { tint: k === 1 && !(i % 2) ? 1 : 0, vary: 0.05, snow: 0.9 }).face([over(cup, u, Math.min(0.98, v + 0.34), 0.004), over(cup, u - 0.52 / n, v + 0.12, 0.012), over(cup, u, v - 0.03, 0.024), over(cup, u + 0.52 / n, v + 0.12, 0.012)]); } }
      for (const u of [-0.13, 0.13]) around(b, u, 0.168, -0.005, () => b.pitch(Math.PI / 2 - 0.02, () => { b.use(ALIVE[1], { vary: 0.02, snow: 0.2 }).lathe([[0.062, -0.012], [0.062, 0.014], [0.046, 0.014]], 11); lit(b, LAMP, 2); b.lathe([[0.048, 0.008], [0, 0.011]], 11); }));
      gold(b); b.move(0, -0.2, 0, () => b.lathe([[0, -0.045], [0.022, -0.012], [0.03, 0.016]], 7));
    });
  });
}
/** Une passerelle de corde : des lames, deux mains courantes, un ventre doux. */
function bridge(b: Builder, a: Vec3, c: Vec3, n: number, sag = 0.07): void {
  const d = unit([c[0] - a[0], 0, c[2] - a[2]]);
  const side: Vec3 = [d[2], 0, -d[0]];
  const at = (f: number, s: number, h: number): Vec3 => [lerp(a[0], c[0], f) + side[0] * s, lerp(a[1], c[1], f) - sag * Math.sin(f * Math.PI) + h, lerp(a[2], c[2], f) + side[2] * s];
  for (let k = 0; k < n; k++) {
    const [p, q] = [(k + 0.08) / n, (k + 0.9) / n];
    const quad = [at(p, 0.055, 0), at(q, 0.055, 0), at(q, -0.055, 0), at(p, -0.055, 0)];
    b.use(PLANK[k % 3], { vary: 0.05, snow: 0.8 }).face(quad).face([...quad].reverse(), 0.8);
  }
  both((s) => { b.use(ROPE, { vary: 0.03, snow: 0.3 }).tube(seq(5).map((f) => at(f, s * 0.06, 0.1)), 0.007, 4); for (const f of [0.17, 0.5, 0.83]) b.tube([at(f, s * 0.057, 0), at(f, s * 0.06, 0.1)], 0.004, 3); });
}
const lodges: Draw = (b) => {
  for (const [d, y] of [[DOMES[0], 1.74], [DOMES[8], 1.88]] as const) {
    around(b, d.u, d.r - 0.03, 0, () => acorn(b, y, 0.98, d.y + 0.1));
    const s = d.u < 0.5 ? d.u : d.u - 1;
    bridge(b, polar(s * 1.12, 0.62, BALCONY + 0.005), polar(s, d.r - 0.2, y - 0.05), 7, 0.03);
  }
  around(b, 0.425, 1.13, 0, () => acorn(b, 1.96, 0.8, DOMES[3].y + 0.05));
  around(b, 0.595, 1.13, 0, () => acorn(b, 2.08, 0.72, DOMES[5].y + 0.05));
};

// ----------------------------------------------------- la ramure, le nid

/** Là-haut, un nid de grandes feuilles autour d'une vasque de sève ; cinq rameaux montent bercer l'étoile. */
const NEST = 2.58;
/** La vasque, à sec tant que l'arbre n'est pas fini. */
const cup = (b: Builder): void => void b.use(ALIVE[2], { vary: 0.04, snow: 0.4 }).lathe([[0.42, NEST - 0.14], [0.375, NEST - 0.02], [0.345, NEST + 0.02], [0.3, NEST + 0.024], [0.295, NEST - 0.02]], 20, { smooth: false });
const nest: Draw = (b) => {
  for (const [r0, r1, tone] of [[0.3, 0.23, '#8fe0d4'], [0.23, 0.14, '#b2efe2'], [0.14, 0, '#dcfff4']] as const) { lit(b, tone); b.lathe([[r0, NEST - r0 * 0.02], [r1, NEST - r1 * 0.02]], 18); }
  for (const [u, r, tone] of [[0.12, 0.2, '#f7c6d8'], [0.42, 0.22, '#fff1d6'], [0.8, 0.17, '#f7c6d8']] as const) b.move(...polar(u, r, NEST + 0.004), () => flower(b, 0.055, tone));
  cup(b);
  for (let k = 0; k < 10; k++) {
    const leaf: Spot = (u, v) => polar(k / 10 + 0.05 + ((u - 0.5) * 0.125 * Math.sin(Math.min(1, 0.25 + v * 0.8) * Math.PI) ** 0.8) / (0.8 + v * 0.35), 0.35 + 0.2 * Math.sin(v * 1.5), NEST - 0.06 + (k % 2 ? 0.3 : 0.24) * v - 0.03 * (Math.abs(u - 0.5) * 2) ** 2);
    const paint = (i: number, j: number): void => void b.use(mix('#5fa044', '#cdee86', 0.15 + j * 0.24 + (i % 2) * 0.1), { vary: 0.04, snow: 0.6 });
    shell(b, leaf, 2, 4, 0.012, paint, paint, () => b.use('#e2f0ac', { vary: 0.02, snow: 0.6 }));
  }
  for (const u of [0.165, 0.33, 0.5, 0.67, 0.835]) {
    const p = curve([polar(u, 0.38, NEST - 0.08), polar(u, 0.56, NEST + 0.2), polar(u, 0.6, NEST + 0.52), polar(u, 0.565, NEST + 0.82)]);
    limb(b, seq(6).map(p), (v) => lerp(0.034, 0.012, v), 5, bark(b, ALIVE[2], 0));
    lit(b, AMBER, 2); b.move(...p(1), () => b.move(0, 0.024, 0, () => bulb(b, 0.024)));
    for (const f of [0.45, 0.72]) { const q = p(f); b.use('#8cc552', { vary: 0.06, snow: 0.7, sway: 0.03 }).blade(q, polar(u + (f < 0.6 ? 0.2 : -0.2), 1, 0.9), 0.13, 0.06, [0, 1, 0]); }
  }
};
/** Le collier du village, au cou de l'arbre, tenu par cinq bras. */
const collar: Draw = (b) => b.move(0, 2.08, 0, () => b.roll(0.05, () => b.pitch(0.07, () => {
  halo(b, 0.56, 0.08, 26);
  gold(b);
  for (let k = 0; k < 5; k++) b.tube([polar(k / 5 + 0.1, 0.36, -0.05), polar(k / 5 + 0.1, 0.5, 0.05)], 0.011, 4);
})));
const sprout: Draw = (b) => onDome(b, CREST, () => {
  // La pousse de tête : deux feuilles, une graine de lumière.
  b.use('#8cc552', { vary: 0.03, snow: 0.4 }).tube([[0, CREST.H - 0.05, 0], [0.012, CREST.H + 0.1, 0], [0, CREST.H + 0.2, 0]], [0.03, 0.018, 0.012], 6);
  both((s) => { const leaf: Spot = (u, v) => [s * (0.005 + 0.2 * Math.sin(v * 1.5)) , CREST.H + 0.08 + 0.13 * v - 0.05 * v ** 3, (u - 0.5) * 0.12 * Math.sin(Math.min(1, 0.12 + v * 0.88) * Math.PI) * s * -1]; const paint = (_: number, j: number): void => void b.use(mix('#7fc04c', '#d5f08c', j / 4), { vary: 0.03, snow: 0.7, sway: 0.02 }); shell(b, leaf, 2, 5, 0.01, paint, paint); });
  lit(b, AMBER, 2); b.move(0, CREST.H + 0.25, 0, () => b.ball(0.038, 0.052, 0.038, { detail: 1 }));
  gold(b); b.move(0, CREST.H + 0.195, 0, () => b.lathe([[0.012, 0], [0.036, 0.02], [0.038, 0.035]], 8));
});

const forest: Craft = {
  seed: 7101,
  base: (b) => { grounds(b); hall(b); },
  walls: (b) => {
    sap(b);
    strands(b, 0, 1);
    gallery(b);
    climb(b);
    // Des champignons en vis autour du tronc : de la galerie au balcon.
    for (let k = 0; k < 9; k++) { const y = TERRACE + 0.09 + k * 0.077; const u = 0.3 + k * 0.058; around(b, u, lerp(0.6, 0.42, clamp((y - 0.9) / 0.5, 0, 1)) + 0.04, y, () => shelf(b, 0.1 - k * 0.003, k % 2 ? '#f0d9ae' : '#e6bd80')); }
    balcony(b);
    lodges(b);
  },
  roof: (b) => {
    DOMES.forEach((d, k) => onDome(b, d, () => canopy(b, d, k * 1.7)));
    onDome(b, CREST, () => canopy(b, CREST, 4));
    limb(b, [polar(0.5, 0.98, 3.4), polar(0.51, 1.02, 3.7)], () => 0.07, 6, bark(b, ALIVE[0], 0));
    nest(b); collar(b); sprout(b);
    // Des gouttes de lumière sous les coupoles.
    DOMES.forEach((d, k) => { if (d.R > 0.3) for (const q of [0.12, 0.62]) { const [x, , z] = polar(q + k * 0.07, 0.78); onDome(b, d, () => b.move(x * d.W, 0.02, z * d.R, () => drop(b, 1, 0.07 + (k % 3) * 0.02))); } });
  },
  trade: (b) => {
    // Deux bannières de part et d'autre de la porte, au bout de la galerie.
    both((s) => around(b, s * 0.128, 0.915, TERRACE - 0.02, () => hanging(b, 0.15, 0.42)));
  },
  decor: (b) => {
    around(b, 0.19, 0.84, TERRACE, () => {
      limb(b, [[0, -0.05, 0], [0, 0.22, 0.0], [0, 0.32, 0.08], [0, 0.3, 0.2]], (v) => 0.024 - v * 0.01, 5, bark(b, ALIVE[2], 0));
      gold(b); b.move(0, 0.265, 0.2, () => b.roll(Math.PI / 2, () => b.lathe([[0.03, -0.008], [0.036, 0], [0.03, 0.008]], 9)));
      b.use(ROPE, { vary: 0.02, snow: 0.1 }).tube([[0, 0.25, 0.2], [0, -0.36, 0.2]], 0.006, 3);
      basket(b, 0, 0.2, 0.75, '#c9e27a', -0.46, 3);
    });
    for (const [u, y] of [[0.31, 0.56], [0.69, 0.54]] as const) around(b, u, 0.8, y, () => {
      b.use('#d9a743', { vary: 0.05, snow: 0.4 });
      b.lathe([[0, -0.15], [0.05, -0.146], [0.074, -0.105]], 9);
      for (let k = 0; k < 3; k++) b.lathe([[0.06, -0.112 + k * 0.045], [0.084 - k * 0.007, -0.09 + k * 0.045], [0.06 - k * 0.008, -0.066 + k * 0.045]], 9);
      b.lathe([[0.05, 0.02], [0, 0.045]], 9);
      b.use(ROPE).tube([[0, 0.03, 0], [0, 0.27, 0]], 0.007, 3);
      b.use('#4a2f22', { snow: 0 }).move(0, -0.09, 0.08, () => b.pitch(Math.PI / 2, () => b.lathe([[0.018, 0], [0, 0.003]], 7)));
    });
    for (const [u, r, R, h, light] of [[0.125, 1.16, 0.075, 0.2, AQUA], [0.108, 1.1, 0.045, 0.1, LILAC], [0.31, 1.18, 0.09, 0.25, LILAC], [0.332, 1.1, 0.05, 0.12, AQUA], [0.5, 1.15, 0.1, 0.27, AQUA], [0.59, 1.14, 0.07, 0.17, LILAC], [0.69, 1.15, 0.085, 0.23, AQUA], [0.875, 1.16, 0.08, 0.21, LILAC], [0.89, 1.08, 0.045, 0.1, AQUA]] as const) { const [x, , z] = polar(u, r); glowcap(b, x * 0.97, 0.02, z * 0.97, R, h, { light, hue: light === LILAC ? '#dcc6f0' : '#efe0c4', n: R > 0.07 ? 11 : 8, dots: R > 0.06 ? 4 : 0 }); }
    for (const [u, r, s] of [[0.047, 1.15, 0.8], [0.953, 1.15, 0.8], [0.145, 1.0, 0.9], [0.235, 1.13, 1], [0.36, 1.13, 0.9], [0.46, 1.03, 1], [0.56, 1.12, 1], [0.8, 1.13, 1]] as const) { const [x, , z] = polar(u, r); fern(b, x, z, s, 0.02); }
    basket(b, 0.27, 0.72, 0.62, '#d9a24a', 0.035, 5); jar(b, -0.28, 0.73, 0.55, '#c78a55', 0.035);
    for (let k = 0; k < 15; k++) b.move(...polar(0.03 + k / 15, 1.2 - (k % 3) * 0.05, 0.05), () => flower(b, 0.034, ['#fff1d6', '#f7c6d8', '#fbe3a0'][k % 3]));
  },
};
/** Une feuille pliée le long de sa nervure, vue des deux côtés. */
function leaflet(b: Builder, p: Vec3, dir: Vec3, up: Vec3, long: number, wide: number): void {
  const d = unit(dir);
  const s = unit(cross(up, d));
  const n = unit(cross(d, s));
  const at = (f: number, w: number, h: number): Vec3 => [0, 1, 2].map((q) => p[q] + d[q] * f * long + s[q] * w * wide + n[q] * h * wide) as unknown as Vec3;
  const [A, L, M, R, Z] = [at(0, 0, 0), at(0.42, 0.5, 0.2), at(0.5, 0, 0), at(0.42, -0.5, 0.2), at(1, 0, 0.1)];
  for (const [quad, light] of [[[A, M, Z, L], 1.06], [[A, R, Z, M], 0.92]] as const) b.face(quad, light).face([...quad].reverse(), light * 0.94);
}
const STAR = 3.72;
/** L'étoile, et deux guirlandes de feuilles qui s'enroulent autour. */
const star: Draw = (b) => {
  const g = (1 + Math.sqrt(5)) / 2;
  const long = [-1, 1].flatMap((q) => [-1, 1].flatMap((t): Vec3[] => [[0, q, t * g], [q, t * g, 0], [t * g, 0, q]]));
  const short = [-1, 1].flatMap((q) => [-1, 1].flatMap((t): Vec3[] => [[0, q / g, t * g], [q / g, t * g, 0], [t * g, 0, q / g], [q, t, 1], [q, t, -1]]));
  b.move(0, STAR, 0, () => b.pitch(0.2, () => b.size(1.08, 1.08, 1.08, () => {
    lit(b, '#ffd257', 2); b.ball(0.146, 0.146, 0.146, { detail: 2 });
    for (const [list, r, h, tone] of [[long, 0.082, 0.235, '#ffbe1c'], [short, 0.054, 0.12, '#ffd951']] as const) for (const d of list) {
      const n = unit(d);
      lit(b, tone); upright(b, [n[0] * 0.135, n[1] * 0.135, n[2] * 0.135], n, () => b.lathe([[r, 0], [0, h]], 5, { smooth: false }));
    }
  })));
  b.move(0, STAR, 0, () => {
    for (const way of [0, 1]) {
      const path = (v: number): Vec3 => polar(way / 2 + v * 1.15, 0.14 + 0.25 * Math.sin(v * Math.PI) ** 0.7, (v - 0.5) * 0.62);
      lit(b, way ? AQUA : '#ffe08a', 3); b.tube(seq(22).map(path), 0.0035, 3);
      for (let k = 0; k < 11; k++) {
        const v = 0.06 + (k * 0.88) / 10;
        const [p, q] = [path(v), path(v + 0.02)];
        b.use(mix('#7cc84e', '#e4f58c', (k % 3) / 2), { glow: 3, vary: 0.04, snow: 0 });
        leaflet(b, p, [q[0] - p[0] + p[0] * 0.03 * (k % 2 ? 1 : 0.2), q[1] - p[1] + 0.012 * (k % 2 ? 1 : -1), q[2] - p[2] + p[2] * 0.03 * (k % 2 ? 1 : 0.2)], [p[0], 0.25, p[2]], 0.165, 0.1);
      }
    }
  });
};

// ================================================== le marais : le Lotus céleste

const JADE = ['#3f9a7c', '#7fc9a0', '#c9ecc6'] as const;
const CELADON = ['#a9d6b4', '#bfe2c2', '#97c9a8'] as const;
const NACRE = '#fbf1ea';
const LEVEL = 0.036;

/** Un rang de pétales : où (en tours), combien larges, quelle ligne du cœur à la pointe, quelles couleurs. */
interface Rank { at: readonly number[]; span: number; line: readonly Vec3[]; tones: readonly [string, string, string]; back: readonly [string, string]; glow: 1 | 3; dip?: boolean; nu: number; nv: number; cup: number }
const RANKS: readonly Rank[] = [
  { at: seq(5).map((f) => lerp(0.215, 0.785, f)), span: 0.112, line: [[0.5, 0.05, 0], [0.76, 0.07, 0], [0.98, 0.11, 0], [1.13, 0.26, 0]], tones: JADE, back: ['#3a8069', '#8cc9a4'], glow: 1, nu: 4, nv: 7, cup: 0.4 },
  { at: seq(5).map((f) => lerp(0.17, 0.83, f)), span: 0.152, line: [[0.48, 0.54, 0], [0.8, 0.6, 0], [1.08, 0.82, 0], [1.25, 1.2, 0]], tones: ['#2fc28c', '#7fe6a6', '#eaffc6'], back: ['#4d9c7e', '#cfe9c8'], glow: 3, nu: 4, nv: 8, cup: 1 },
  { at: seq(6).map((f) => lerp(0.112, 0.888, f)), span: 0.146, line: [[0.42, 1.18, 0], [0.76, 1.3, 0], [1.02, 1.64, 0], [1.17, 2.12, 0]], tones: ['#4fdcae', '#b8fbe2', '#ffa6be'], back: ['#d9f0cf', '#ffc3cc'], glow: 3, dip: true, nu: 4, nv: 8, cup: 1 },
  { at: seq(6).map((f) => 1 / 14 + (f * 6) / 7), span: 0.17, line: [[0.36, 1.84, 0], [0.64, 2.04, 0], [0.86, 2.48, 0], [0.96, 3.14, 0]], tones: ['#ffe29a', '#ffa6b6', '#f7678c'], back: ['#ffdccb', '#f58ba6'], glow: 3, nu: 6, nv: 9, cup: 1 },
];
const slim = (v: number): number => Math.max(0.03, Math.sin(Math.min(1, 0.3 + v * 0.72) * Math.PI) ** 0.75);
const lobe = (rank: Rank, k: number): Spot => {
  const line = curve(rank.line);
  return (u, v) => {
    const w = clamp(v, 0, 1);
    const [r, y] = line(w);
    const e = (2 * u - 1) ** 2 * rank.cup;
    return polar(rank.at[k] + (u - 0.5) * rank.span * slim(w), r - 0.05 * e * w, y + 0.055 * e * w);
  };
};
const all = (rank: Rank): number[] => rank.at.map((_, k) => k);
function petals(b: Builder, rank: Rank, which: readonly number[] = all(rank)): void {
  const [p, q, t] = rank.tones;
  for (const k of which) {
    const skin = lobe(rank, k);
    const inner = (i: number, j: number): void => {
      if (rank.dip && j >= rank.nv - 2) return void b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.6 });
      // Le rang nacré passe du jade au rose par bandes franches : un dégradé y ferait du gris.
      if (rank.dip) return void b.use(mix(['#35cf9c', '#5fe2b2', '#8ff2cc', '#c0fbe0', '#fff0d2', '#ffa9ba'][j], (i + j) % 2 ? '#c4ecff' : '#ffe6c4', 0.07), { glow: 3, vary: 0.012, snow: 0.7 });
      const f = j / (rank.nv - 1);
      b.use(mix(f < 0.5 ? mix(p, q, f * 2) : mix(q, t, f * 2 - 1), (i + j) % 2 ? '#c4ecff' : '#ffe6c4', 0.07), { glow: rank.glow, vary: 0.012, snow: 0.7 });
    };
    shell(b, skin, rank.nu, rank.nv, 0.022, (_, j) => (rank.dip && j >= rank.nv - 2 ? b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.3 }) : b.use(mix(rank.back[0], rank.back[1], j / rank.nv), { glow: rank.glow, vary: 0.012, snow: 0.3 })), inner, () => gold(b));
    // Des nervures d'or, en éventail.
    lit(b, '#ffe9a6');
    for (const u of rank === RANKS[0] ? [0.3, 0.5, 0.7] : [0.28, 0.72]) b.tube([0.12, 0.45, 0.8].map((v) => over(skin, lerp(0.5, u, 0.6 + v * 0.5), v, -0.024)), [0.007, 0.006, 0.002], 3);
  }
}
/** L'eau sur un pétale, par sa gorge ; à la pointe elle tombe, se défait en gouttes et touche `land` (rayon, hauteur). */
function stream(b: Builder, rank: Rank, k: number, land: Flat, wide = 0.05, v0 = 0.02): void {
  const skin = lobe(rank, k);
  const u = rank.at[k];
  const [tip, side] = [over(skin, 0.5, 1, -0.03), polar(u + 0.25, 1)];
  const fall = (f: number): Vec3 => polar(u, lerp(Math.hypot(tip[0], tip[2]), land[0], f ** 0.55), lerp(tip[1], land[1], f ** 1.7));
  const at = (j: number): readonly [Vec3, number] => {
    if (j <= 5) { const v = lerp(v0, 1, j / 5); return [over(skin, 0.5, v, -0.027), wide * (0.7 + 0.3 * Math.sin(v * Math.PI)) * (j === 5 ? 0.85 : 1)]; }
    const f = ((j - 5) / 3) * 0.55;
    return [fall(f), wide * (j === 8 ? 0.04 : 0.9 - 0.7 * f)];
  };
  for (let j = 0; j < 8; j++) for (const s of [-1, 1]) {
    const [[a, p], [c, q]] = [at(j), at(j + 1)];
    const line = [[a, 0], [a, p / 2], [c, q / 2], [c, 0]].map(([m, w]) => [(m as Vec3)[0] + side[0] * s * (w as number), (m as Vec3)[1], (m as Vec3)[2] + side[2] * s * (w as number)] as Vec3);
    lit(b, s > 0 ? '#d3faf2' : '#a5ebe0');
    const quad = s > 0 ? line : [...line].reverse();
    if (j >= 5) b.face([...quad].reverse()).face(quad); else b.face(quad);
  }
  lit(b, '#c8f8f0');
  for (const [f, r] of [[0.6, 0.017], [0.7, 0.014], [0.79, 0.017], [0.88, 0.012], [0.95, 0.015]] as const) { const [x, y, z] = fall(f); b.move(x + side[0] * 0.008 * Math.sin(f * 40), y, z + side[2] * 0.008 * Math.sin(f * 40), () => b.lathe([[0, -r], [r * 0.85, -r * 0.2], [0, r * 2.3]], 5)); }
  splash(b, polar(u, land[0], land[1]), wide * 1.4, land[1] < 0.1);
}
function splash(b: Builder, [x, y, z]: Vec3, r: number, wave = false): void {
  b.use('#f4fffc', { glow: 3, vary: 0, snow: 0 }).move(x, y + 0.004, z, () => { b.lathe([[r, 0], [r * 0.7, 0.014], [r * 0.45, 0.002]], 9); if (wave) b.lathe([[r * 1.75, 0], [r * 1.55, 0.002]], 14); });
}

// ------------------------------------------------------------ le bassin

const basin: Draw = (b) => {
  const n = 40;
  const at = (k: number, f: number, y: number): Vec3 => polar(k / n, f, y);
  const wave = (k: number, r: number): number => r + 0.035 * Math.sin((k / n) * TAU * 5 + r * 9);
  for (let k = 0; k < n; k++) {
    for (const [r0, r1, tone] of [[0.4, 0.74, '#2f9ea6'], [0.74, 0.98, '#52bfbb'], [0.98, 1.2, '#8fe0d2']] as const) {
      const [a, c] = [(q: number) => (r0 === 0.4 ? r0 : wave(q % n, r0)), (q: number) => (r1 === 1.2 ? r1 : wave(q % n, r1))];
      b.use(tone, { glow: 1, vary: 0.02, snow: 0 }).face([at(k, c(k), LEVEL), at(k + 1, c(k + 1), LEVEL), at(k + 1, a(k + 1), LEVEL), at(k, a(k), LEVEL)]);
    }
    const rows: ReadonlyArray<readonly [number, number, string, 0 | 1]> = [[1.2, 0.022, '#cfe0c6', 0], [1.215, 0.062, '#d5e6cf', 0], [1.235, 0.072, GOLD, 1], [1.285, 0.066, k % 5 ? CERAMIC : '#e9d3c8', 0], [1.305, 0.02, '#ecd9c6', 0], [1.285, -0.35, '#7d6f58', 0]];
    for (let r = 1; r < rows.length; r++) b.use(rows[r][2], { glow: rows[r][3], vary: 0.02, snow: 0.8 }).face([at(k, rows[r][0], rows[r][1]), at(k + 1, rows[r][0], rows[r][1]), at(k + 1, rows[r - 1][0], rows[r - 1][1]), at(k, rows[r - 1][0], rows[r - 1][1])]);
  }
  // Des perles qui luisent sur la margelle.
  for (let k = 0; k < 10; k++) b.move(...polar((k + 0.5) / 10, 1.262, 0.088), () => { lit(b, k % 2 ? '#ffe3b0' : '#bff6ec'); b.lathe([[0.022, -0.014], [0.028, 0.002], [0, 0.028]], 7); });
};
/** Une feuille de nénuphar : bord relevé, encoche, liseré d'or. */
function lily(b: Builder, x: number, y: number, z: number, r: number, o: { n?: number; notch?: number; tone?: string; stem?: boolean } = {}): void {
  const { n = 16, notch = 0.62, tone = CELADON[0], stem = false } = o;
  b.move(x, y, z, () => {
    const at = (i: number, f: number, h: number): Vec3 => polar(notch + 0.02 + (i / n) * 0.96, r * f * (i === 0 || i === n ? 0.94 : 1), h);
    for (let i = 0; i < n; i++) {
      b.use(mix(tone, CERAMIC, i % 2 ? 0.18 : 0.05), { vary: 0.02, snow: 0.8 }).face([at(i, 0.88, 0.004), at(i + 1, 0.88, 0.004), [0, 0, 0]]);
      b.use(tone, { vary: 0.02, snow: 0.8 }).face([at(i, 1, r * 0.13), at(i + 1, 1, r * 0.13), at(i + 1, 0.88, 0.004), at(i, 0.88, 0.004)]);
      b.use('#e6b9a8', { vary: 0.02, snow: 0.1 }).face([at(i, 0.8, -0.03), at(i + 1, 0.8, -0.03), at(i + 1, 1, r * 0.13), at(i, 1, r * 0.13)]);
    }
    if (stem) b.use(CELADON[2], { vary: 0.02, snow: 0.2 }).lathe([[r * 0.35, -0.3], [r * 0.3, -0.02], [r * 0.8, -0.028]], 10);
  });
}

// ------------------------------------------------------------- le cœur bâti

const pod = curve([[0.52, 0.0, 0], [0.5, 0.4, 0], [0.42, 1.0, 0], [0.37, 1.65, 0], [0.37, 2.15, 0], [0.42, 2.46, 0]]);
/** Le rayon du corps à une hauteur donnée. */
const wide = (y: number): number => { let [a, c] = [0, 1]; for (let k = 0; k < 18; k++) { const m = (a + c) / 2; if (pod(m)[1] < y) a = m; else c = m; } return pod(a)[0]; };
const body: Draw = (b) => {
  const [n, m] = [24, 10];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const [p, q] = [pod(j / m), pod((j + 1) / m)];
    const low = j ? p : ([0.52, -0.35, 0] as Vec3);
    b.use(mix(mix('#bfe2c2', NACRE, clamp(j / 4, 0, 1)), i % 2 ? '#c3e4f2' : '#ffdcc0', 0.3), { glow: 3, vary: 0.012, snow: 0.3 }).face([polar(i / n, low[0], low[1]), polar((i + 1) / n, low[0], low[1]), polar((i + 1) / n, q[0], q[1]), polar(i / n, q[0], q[1])]);
  }
  for (const y of [0.56, 1.2, 1.86]) { gold(b); b.lathe([[wide(y) + 0.002, y - 0.012], [wide(y) + 0.02, y], [wide(y) + 0.002, y + 0.012]], 28); }
};
/** Une fenêtre en goutte d'eau, son cerne d'or. */
const tear = (b: Builder, s: number): void => {
  const line = (f: number): Flat[] => seq(9).slice(1).map((t): Flat => { const a = t * TAU; return [Math.sin(a) * 0.05 * f * s * (1 - 0.5 * Math.max(0, Math.cos(a))), (Math.cos(a) * 0.075 + (Math.cos(a) > 0.9 ? 0.03 : 0)) * f * s]; }).reverse();
  gold(b); plate(b, line(1.28), 0.016);
  lit(b, AMBER, 2); b.face(line(1).map(([x, y]): Vec3 => [x, y, 0.019]));
};
/** Une vasque de jade en demi-coupe, pleine d'eau, accrochée à la façade. */
function bowl(b: Builder, y: number, z: number, r: number): void {
  b.move(0, y, z, () => {
    b.use(JADE[1], { vary: 0.02, snow: 0.4 }).lathe([[0, -r * 0.62], [r * 0.4, -r * 0.5], [r * 0.82, -r * 0.18], [r, 0.03]], 20);
    gold(b); b.lathe([[r, 0.024], [r * 1.05, 0.034], [r * 0.97, 0.044], [r * 0.93, 0.03]], 20);
    lit(b, '#93e6da'); b.lathe([[r * 0.95, 0.026], [r * 0.5, 0.028]], 20);
    lit(b, '#c6f6ec'); b.lathe([[r * 0.5, 0.028], [0, 0.029]], 20);
  });
}
/** Un rideau d'eau entre deux points, face à +z. */
function sheet(b: Builder, x: number, w: number, a: Flat, c: Flat, n = 5): void {
  const at = (q: number, f: number): Vec3 => [x + (q - 0.5) * w * (1 + 0.2 * f), lerp(a[1], c[1], f ** 1.6), lerp(a[0], c[0], f ** 0.55)];
  for (let i = 0; i < 3; i++) for (let j = 0; j < n; j++) {
    const quad = [at(i / 3, (j + 1) / n), at((i + 1) / 3, (j + 1) / n), at((i + 1) / 3, j / n), at(i / 3, j / n)];
    lit(b, i === 1 ? '#e2fff9' : '#a5ebe0'); b.face(quad).face([...quad].reverse());
  }
  splash(b, [x, c[1], c[0]], w * 0.75);
}
const door: Draw = (b) => {
  b.move(0, 0.1, 0.5, () => roundDoor(b, 0.15, { frame: NACRE, sill: CELADON[1], deep: 0.06, leaf: () => {
    b.use(WHITE, { tint: 1, vary: 0, snow: 0 }); plate(b, disc(0.138, 0.14), 0.008);
    gold(b); b.move(0, 0.06, 0.008, () => plate(b, disc(0.063, 0, 14), 0.006));
    lit(b, AQUA); b.move(0, 0.072, 0.0155, () => b.face(disc(0.051, 0, 14).map(([x, y]): Vec3 => [x, y, 0])));
  } }));
};
/** La porte, sous la grande vasque ; l'eau tombe de part et d'autre. */
const facade: Draw = (b) => {
  door(b);
  bowl(b, 0.86, 0.6, 0.3); bowl(b, 1.56, 0.5, 0.2);
  sheet(b, 0, 0.15, [0.44, 2.46], [0.52, 1.59], 6);
  sheet(b, 0, 0.14, [0.7, 1.59], [0.74, 0.89]);
  both((s) => sheet(b, s * 0.225, 0.1, [0.8, 0.89], [0.9, LEVEL]));
  for (const [u, y, s] of [[0.09, 1.72, 0.9], [-0.09, 1.72, 0.9], [0.12, 1.02, 1.1], [-0.12, 1.02, 1.1], [0.09, 0.32, 1.1], [-0.09, 0.32, 1.1], [0.16, 0.36, 1.1], [-0.16, 0.36, 1.1], [0.42, 1.5, 1], [0.58, 1.5, 1], [0.5, 1.02, 1.1], [0.35, 1.02, 1.1], [0.65, 1.02, 1.1]] as const) around(b, u, wide(y) - 0.004, y, () => b.pitch(-0.05, () => tear(b, s)));
};

// ------------------------------------------------------------- le sommet

const crownPool: Draw = (b) => {
  gold(b); b.lathe([[0.42, 2.42], [0.45, 2.48], [0.42, 2.5], [0.4, 2.46]], 24);
  for (const [r0, r1, tone] of [[0.405, 0.3, '#7fdcd2'], [0.3, 0.17, '#aef0e4'], [0.17, 0, '#e2fff6']] as const) { lit(b, tone); b.lathe([[r0, 2.475 - r0 * 0.02], [r1, 2.475 - r1 * 0.02]], 22); }
};
/** Les étamines : une couronne d'or au bord de la source, et sept grandes crosses où pend une lampe. */
const stamens: Draw = (b) => {
  for (let k = 0; k < 14; k++) { const u = (k + 0.5) / 14; gold(b); b.tube([polar(u, 0.36, 2.44), polar(u, 0.42, 2.56), polar(u, 0.48 + (k % 2) * 0.03, 2.66 + (k % 2) * 0.05)], [0.012, 0.009, 0.007], 3); b.use('#ffd36a', { glow: 3, vary: 0, snow: 0.2 }).move(...polar(u, 0.485 + (k % 2) * 0.03, 2.68 + (k % 2) * 0.05), () => b.lathe([[0, -0.02], [0.024, 0], [0, 0.036]], 7)); }
  for (let k = 0; k < 7; k++) {
    const u = (k + 0.5) / 7;
    gold(b); b.tube([polar(u, 0.58, 3.14), polar(u, 0.66, 3.16)], 0.011, 4);
    const p = curve([polar(u, 0.4, 2.4), polar(u, 0.56, 2.8), polar(u, 0.63, 3.4), polar(u, 0.7, 3.92), polar(u, 0.86, 4.06), polar(u, 0.99, 3.9)]);
    b.use('#8fcf9a', { vary: 0.02, snow: 0.3 }).tube(seq(11).map(p), seq(11).map((v) => lerp(0.03, 0.011, v)), 5);
    b.move(...p(1), () => {
      b.use('#f7a8b8', { vary: 0.02, snow: 0.6 }).lathe([[0.062, -0.085], [0.056, -0.04], [0.032, -0.006], [0, 0.012]], 9);
      lit(b, AMBER, 2); b.move(0, -0.1, 0, () => b.lathe([[0, -0.03], [0.034, -0.008], [0.03, 0.02]], 7));
    });
  }
  b.move(0, 3.12, 0, () => halo(b, 0.72, 0.085, 28, true));
};

// ------------------------------------------------------------- la vie du bassin

/** Un héron de porcelaine, face à +z, haut d'une fois `s` ; `bow` : il salue. */
function heron(b: Builder, x: number, z: number, yaw: number, s: number, bow = false): void {
  b.move(x, LEVEL, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use(NACRE, { vary: 0.01, snow: 0.8 }).lathe([[0.13, -0.05], [0.12, 0.03], [0.06, 0.05]], 10);
    gold(b); both((q) => b.tube([[q * 0.03, 0.03, 0], [q * 0.035, 0.24, -0.015], [q * 0.03, 0.44, 0.01]], 0.013, 4));
    b.move(0, 0.52, -0.03, () => b.pitch(0.35, () => { b.use(NACRE, { glow: 1, vary: 0.01, snow: 0.6 }).ball(0.1, 0.1, 0.18, { detail: 1 }); }));
    b.use('#9fd8c4', { glow: 1, vary: 0.02, snow: 0.6 });
    both((q) => { const wing: Vec3[] = [[q * 0.075, 0.6, 0.09], [q * 0.115, 0.52, -0.04], [q * 0.05, 0.4, -0.3], [q * 0.08, 0.62, -0.08]]; b.face(q > 0 ? wing : wing.reverse()); });
    const neck = curve(bow ? [[0, 0.58, 0.1], [0, 0.78, 0.2], [0, 0.72, 0.34], [0, 0.55, 0.37]] : [[0, 0.58, 0.1], [0, 0.72, 0.2], [0, 0.86, 0.12], [0, 1.02, 0.15]]);
    b.use(NACRE, { glow: 1, vary: 0.01, snow: 0.5 }).tube(seq(6).map(neck), [0.055, 0.042, 0.034, 0.03, 0.028, 0.03, 0.034], 7);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).tube([neck(0.3), neck(0.5)], [0.044, 0.037], 7);
    const [hx, hy, hz] = neck(1);
    b.move(hx, hy, hz, () => b.pitch(bow ? 1.0 : 0.12, () => {
      b.use(NACRE, { glow: 1, vary: 0.01, snow: 0.5 }).ball(0.042, 0.042, 0.055, { detail: 1 });
      gold(b); b.tube([[0, 0, 0.04], [0, -0.012, 0.22]], [0.02, 0.003], 5);
      b.use('#f58ba0', { vary: 0, snow: 0.2 }).blade([0, 0.03, -0.02], [0, 0.35, -1], 0.17, 0.035, [0, 1, 0.3]);
      b.use('#33262b', { snow: 0 }); both((q) => b.move(q * 0.038, 0.012, 0.022, () => speck(b, 0.011)));
    }));
  })));
}
/** Une touffe de joncs, ses massettes. */
function reeds(b: Builder, u: number, r: number, s = 1, heads = 2): void {
  const [x, , z] = polar(u, r);
  for (let k = 0; k < 6; k++) {
    const a = k * 1.26 + b.random();
    b.use(k % 2 ? '#5fae6c' : '#a6d67c', { vary: 0.06, sway: 0.08, snow: 0.4 }).blade([x + Math.cos(a) * 0.02, LEVEL - 0.01, z + Math.sin(a) * 0.02], [Math.cos(a) * 0.22, 1, Math.sin(a) * 0.22], (0.24 + b.random() * 0.14) * s, 0.034 * s, [Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5]);
  }
  for (let k = 0; k < heads; k++) {
    const [dx, dz, h] = [(b.random() - 0.5) * 0.08, (b.random() - 0.5) * 0.08, (0.36 + b.random() * 0.1) * s];
    b.use('#8cc47a', { sway: 0.08, snow: 0.3 }).tube([[x + dx * 0.4, 0, z + dz * 0.4], [x + dx, h, z + dz]], 0.006, 3);
    b.use('#c0733f', { sway: 0.08, snow: 0.4 }).tube([[x + dx * 0.95, h * 0.84, z + dz * 0.95], [x + dx, h * 1.08, z + dz]], [0.018, 0.014], 6);
  }
}
/** Une fleur de lotus ouverte : deux rangs de pétales, un cœur d'or. */
function bloom(b: Builder, s: number, low = '#ff9fb6', high = '#ffe3dc'): void {
  for (const [n, lean, long, tone, spin] of [[7, 0.95, 1, low, 0], [5, 0.35, 0.82, high, 0.4]] as const) for (let k = 0; k < n; k++) { const [x, , z] = polar((k + spin) / n, 1); b.use(tone, { glow: 3, vary: 0.03, snow: 0.4 }).blade([x * s * 0.1, 0, z * s * 0.1], [x * lean, 1 - lean * 0.45, z * lean], s * long, s * 0.66, [-x, 1, -z], 1, 0, -s * 0.12); }
  lit(b, '#ffd66e'); b.move(0, s * 0.16, 0, () => bulb(b, s * 0.17, 0.7));
}
/** Une carpe sous la surface, la tête vers +x. */
const koi = (b: Builder, u: number, r: number, yaw: number, s: number, color: string): void => void b.move(...polar(u, r, LEVEL + 0.004), () => b.turn(yaw, () => b.size(s, 1, s, () => {
  b.use(color, { glow: 1, vary: 0, snow: 0 }).face([[0.075, 0, 0], [0.045, 0, -0.026], [-0.01, 0, -0.03], [-0.07, 0, -0.008], [-0.07, 0, 0.008], [-0.01, 0, 0.03], [0.045, 0, 0.026]]);
  b.face([[-0.066, 0, 0.004], [-0.066, 0, -0.004], [-0.125, 0, -0.034], [-0.1, 0, 0]]).face([[-0.066, 0, 0.004], [-0.1, 0, 0], [-0.125, 0, 0.034]]);
  b.use('#fffaf0', { glow: 1, vary: 0, snow: 0 }).face([[0.05, 0.001, 0.004], [0.03, 0.001, -0.02], [-0.02, 0.001, -0.016], [-0.005, 0.001, 0.014]]);
})));
/** Une libellule d'or : quatre ailes claires. */
function dragonfly(b: Builder, [x, y, z]: Vec3, yaw: number, s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#2fb7a6', { glow: 1, vary: 0, snow: 0 }).tube([[0, 0, 0.045], [0, 0.004, 0.02], [0, 0.012, -0.11]], [0.015, 0.012, 0.004], 5);
    lit(b, '#d9fbff');
    both((q) => { for (const [a, l] of [[0.25, 0.11], [-0.35, 0.09]] as const) { const wing: Vec3[] = [[0, 0.014, 0.012], [q * l * 0.6, 0.034, 0.012 + a * l * 0.4 + 0.014], [q * l, 0.04, 0.012 + a * l], [q * l * 0.6, 0.034, 0.012 + a * l * 0.4 - 0.016]]; b.face(wing).face([...wing].reverse()); } });
  })));
}
/** Une crosse souple, sa cloche rose, sa lampe. */
function bell(b: Builder, u: number, r: number, h: number, way = 1): void {
  const p = curve([polar(u, r, 0), polar(u + 0.004 * way, r - 0.01, h * 0.6), polar(u + 0.012 * way, r - 0.03, h), polar(u + 0.026 * way, r - 0.06, h * 0.95)]);
  b.use('#7cc890', { vary: 0.02, snow: 0.3 }).tube(seq(7).map(p), [0.016, 0.015, 0.014, 0.012, 0.011, 0.01, 0.009, 0.008], 5);
  b.move(...p(1), () => { b.use('#ff9fb4', { vary: 0.02, snow: 0.6 }).lathe([[0.052, -0.066], [0.045, -0.03], [0.026, -0.004], [0, 0.01]], 9); lit(b, AMBER, 2); b.move(0, -0.074, 0, () => b.lathe([[0, -0.024], [0.027, -0.006], [0.024, 0.014]], 7)); });
}
/** Une barque : un pétale tombé, un coussin, une lanterne en proue. */
function skiff(b: Builder, u: number, r: number, yaw: number): void {
  b.move(...polar(u, r, LEVEL + 0.012), () => b.turn(yaw, () => {
    const hull: Spot = (p, v) => { const w = Math.sin(Math.min(1, 0.12 + v * 0.86) * Math.PI) ** 0.7 * 0.1; const e = (2 * p - 1) ** 2; return [(p - 0.5) * 2 * w, 0.004 + e * 0.062 + 0.1 * (2 * v - 1) ** 4, (v - 0.5) * 0.44]; };
    const flip: Spot = (p, v) => hull(1 - p, v);
    shell(b, flip, 4, 7, 0.012, (_, j) => b.use(j % 6 ? '#ff9fb6' : WHITE, { tint: j % 6 ? 0 : 1, vary: 0.02, snow: 0.5 }), (_, j) => b.use(mix('#ffe9d2', '#ffc4cc', j / 7), { vary: 0.02, snow: 0.6 }), () => gold(b));
    b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.5 }).move(0, 0.045, -0.06, () => b.box(0.1, 0.026, 0.07, { bevel: 0.008 }));
    gold(b); b.tube([[0, 0.09, 0.2], [0, 0.2, 0.225], [0, 0.215, 0.17]], [0.008, 0.007, 0.005], 4);
    lit(b, AMBER, 2); b.move(0, 0.185, 0.17, () => bulb(b, 0.024));
  }));
}
/** Une roue à godets de nacre : l'eau d'un pétale la fait tourner. */
function wheel(b: Builder, u: number, r: number, y: number, R: number): void {
  around(b, u, r, y, () => {
    const at = (a: number, q: number, x: number): Vec3 => [x, Math.cos(a) * q, Math.sin(a) * q];
    both((s) => { gold(b); b.tube(seq(18).map((f) => at(f * TAU, R, s * 0.045)), 0.011, 4); for (let k = 0; k < 4; k++) b.tube([at((k / 4) * Math.PI, R, s * 0.045), at((k / 4) * Math.PI + Math.PI, R, s * 0.045)], 0.007, 3); });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      const [p, q, t] = [at(a, R * 0.98, 0), at(a + 0.5, R * 1.13, 0), at(a + 0.62, R * 0.86, 0)];
      const quad = (m: Vec3, n: Vec3): Vec3[] => [[-0.045, m[1], m[2]], [0.045, m[1], m[2]], [0.045, n[1], n[2]], [-0.045, n[1], n[2]]];
      for (const [m, n, tone] of [[p, q, NACRE], [q, t, k % 2 ? '#ffd0d6' : '#bdeed6']] as const) { b.use(tone, { glow: 1, vary: 0.01, snow: 0.3 }); b.face(quad(m, n)).face(quad(m, n).reverse()); }
    }
    b.use(NACRE, { vary: 0.01, snow: 0.5 }); both((s) => { b.move(s * 0.085, 0, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.02], [0.036, -0.012], [0.036, 0.012], [0, 0.02]], 9))); b.tube([[s * 0.085, 0, 0], [s * 0.1, LEVEL - y - 0.05, 0]], [0.018, 0.03], 6); });
  });
}
/** L'escalier de nénuphars : chaque feuille sur sa tige, du bassin à la grande vasque. */
const pads: Draw = (b) => {
  const path = curve([[0.6, 0.1, 0.96], [0.72, 0.28, 0.76], [0.62, 0.5, 0.64], [0.46, 0.72, 0.66], [0.31, 0.88, 0.76]]);
  for (let k = 0; k < 7; k++) {
    const [x, y, z] = path(k / 6);
    lily(b, x, y, z, 0.105 - k * 0.003, { notch: 0.1 + k * 0.19, tone: k % 2 ? CELADON[0] : JADE[1], n: 11 });
    b.use('#6fbf92', { vary: 0.02, snow: 0.1 }).tube([[x * 0.94, -0.02, z * 0.94], [x * 1.02, y * 0.5, z * 1.02], [x, y - 0.026, z]], [0.022, 0.016, 0.03], 5);
  }
  for (const k of [1, 3, 5]) { const [x, y, z] = path(k / 6); const l = Math.hypot(x, z); gold(b); b.tube([[x + (x / l) * 0.08, y, z + (z / l) * 0.08], [x + (x / l) * 0.09, y + 0.13, z + (z / l) * 0.09]], 0.007, 4); lit(b, AMBER, 2); b.move(x + (x / l) * 0.09, y + 0.15, z + (z / l) * 0.09, () => bulb(b, 0.021)); }
};
const pond: Draw = (b) => {
  heron(b, 0.33, 1.08, 0.12, 0.42); heron(b, -0.33, 1.03, -0.12, 0.42, true);
  for (const [u, r, s, n] of [[0.135, 1.13, 0.9, 2], [0.288, 1.12, 1, 2], [0.43, 1.13, 0.8, 1], [0.57, 1.12, 1.05, 2], [0.715, 1.13, 0.85, 2], [0.93, 1.14, 0.6, 1]] as const) reeds(b, u, r, s, n);
  for (const [u, r, s, tone] of [[0.105, 1.06, 0.075, 0], [0.292, 1.03, 0.09, 1], [0.355, 1.13, 0.07, 0], [0.465, 1.13, 0.085, 0], [0.64, 1.12, 0.075, 1], [0.712, 1.03, 0.085, 0], [0.945, 1.12, 0.07, 1]] as const) { const [x, , z] = polar(u, r); lily(b, x, LEVEL + 0.004, z, s * 1.15, { notch: u * 3, n: 9, tone: JADE[1] }); b.move(x, LEVEL + 0.012, z, () => (tone ? bloom(b, s * 0.85, '#fff0d6', '#fffdf2') : bloom(b, s * 0.85))); }
  for (const [u, r, a, s, c] of [[0.055, 0.86, 0.6, 1, '#ff8a4a'], [0.945, 0.88, 2.4, 0.9, '#fff3e4'], [0.915, 1.02, 0.3, 0.8, '#ff6f5a'], [0.4, 1.14, 1, 0.9, '#ff8a4a'], [0.78, 1.14, 3, 0.9, '#ffb04a']] as const) koi(b, u, r, a, s, c);
  bell(b, 0.165, 1.18, 0.5); bell(b, 0.36, 1.18, 0.56, -1); bell(b, 0.645, 1.18, 0.52); bell(b, 0.775, 1.18, 0.5, -1);
  skiff(b, 0.9, 0.9, 0.95);
  dragonfly(b, polar(0.285, 1.1, 0.52), 1.1, 1.1); dragonfly(b, polar(0.72, 1.08, 0.46), -2, 1); dragonfly(b, [0.52, 0.86, 0.9], 2.4, 1.1);
};
/** Sur les pétales de jade : une flaque, un lotus, un banc rond ; les jardins suspendus. */
const gardens: Draw = (b) => {
  for (const k of [0, 2, 3]) {
    const p = over(lobe(RANKS[1], k), 0.5, 0.52, -0.03);
    b.move(p[0], p[1], p[2], () => {
      lit(b, '#a4eee2'); b.lathe([[0.12, 0.004], [0, 0.007]], 13);
      lily(b, 0.045, 0.012, -0.02, 0.065, { notch: 0.3 + k * 0.2, n: 8, tone: JADE[1] });
      b.move(0.04, 0.02, -0.02, () => bloom(b, 0.07)); b.move(-0.055, 0.012, 0.04, () => bloom(b, 0.05, '#fff0d6', '#fffdf2'));
    });
  }
  for (const k of [1, 4, 5]) for (const [u, v, s] of [[0.26, 0.5, 0.05], [0.74, 0.55, 0.06], [0.3, 0.72, 0.045]] as const) b.move(...over(lobe(RANKS[1], k), u, v, -0.026), () => bloom(b, s, v > 0.6 ? '#ffd9a0' : '#ff9fb6', '#fff3e0'));
};

/** Trois larges feuilles, du bord à la porte. */
const ford: Draw = (b) => { for (const [z, r, y] of [[1.18, 0.12, 0.085], [0.97, 0.135, 0.075], [0.73, 0.17, 0.085]] as const) lily(b, 0, y, z, r, { notch: 0.5, stem: true, tone: CELADON[1], n: 18 }); };

const marsh: Craft = {
  seed: 7201,
  base: (b) => {
    basin(b);
    petals(b, RANKS[0]);
    ford(b);
  },
  walls: (b) => { body(b); facade(b); pads(b); },
  roof: (b) => {
    for (const r of RANKS.slice(1)) petals(b, r);
    crownPool(b); stamens(b);
  },
  trade: (b) => {
    for (const k of [1, 2, 4, 5]) stream(b, RANKS[3], k, [1.0, 1.68], 0.06, 0.3);
    for (const k of [1, 3, 5]) stream(b, RANKS[2], k, [1.09, LEVEL], 0.07);
    for (const k of [1, 4]) stream(b, RANKS[1], k, [1.09, LEVEL], 0.07);
    stream(b, RANKS[1], 5, [1.16, 0.4], 0.055);
    wheel(b, RANKS[1].at[5], 0.99, 0.27, 0.19);
    // Deux longues bannières, pendues aux pétales qui encadrent l'entrée.
    for (const k of [0, 6]) { const [, y] = over(lobe(RANKS[2], k), 0.5, 0.97, 0); around(b, RANKS[2].at[k], 1.175, y - 0.02, () => hanging(b, 0.17, 0.56)); }
  },
  decor: (b) => { pond(b); gardens(b); },
};
const DROP = 3.66;
/** La goutte, ses anneaux d'eau et les poissons de lumière qui les suivent. */
const dew: Draw = (b) => {
  const tears = (r: number, h: number, n: number, m: number): Flat[] => seq(n).map((f): Flat => { const t = Math.PI * (1 - f); return [r * 1.3 * Math.sin(t) * Math.sin(t / 2) ** m, h * Math.cos(t)]; });
  b.move(0, DROP, 0, () => {
    lit(b, '#54cfd6'); b.lathe(tears(0.31, 0.44, 15, 1.7), 24);
    // Des reflets qui suivent sa peau.
    const at = (y: number): number => { const t = Math.acos(clamp(y / 0.44, -1, 1)); return 0.403 * Math.sin(t) * Math.sin(t / 2) ** 1.7; };
    for (const [u, w, y0, y1, bend, tone] of [[-0.09, 0.062, -0.16, 0.2, 0.03, '#f4fffd'], [-0.075, 0.035, -0.26, -0.2, 0, '#f4fffd'], [0.41, 0.062, -0.16, 0.2, 0.03, '#f4fffd'], [0.12, 0.09, -0.34, -0.12, -0.07, '#a4f3ea'], [0.62, 0.09, -0.34, -0.12, -0.07, '#a4f3ea']] as const) {
      lit(b, tone, tone === '#f4fffd' ? 2 : 3);
      const p = (q: number, v: number): Vec3 => { const y = lerp(y0, y1, v); return polar(u + bend * Math.sin(v * Math.PI) + (q - 0.5) * w * Math.max(0.05, Math.sin((0.04 + v * 0.92) * Math.PI)) ** 0.6, at(y) + 0.006, y); };
      for (let i = 0; i < 2; i++) for (let j = 0; j < 6; j++) b.face([p(i / 2, j / 6), p((i + 1) / 2, j / 6), p((i + 1) / 2, (j + 1) / 6), p(i / 2, (j + 1) / 6)]);
    }
    for (const [r, tilt, turn, tone] of [[0.44, 0.3, 0, '#d8fffa'], [0.46, -0.36, 1.1, '#9af0e6']] as const) b.turn(turn, () => b.roll(tilt, () => {
      const path = (u: number): Vec3 => polar(u, r + 0.012 * Math.sin(u * TAU * 3), 0.026 * Math.sin(u * TAU * 5));
      lit(b, tone); b.tube(seq(40).map(path), seq(40).map((u) => 0.013 + 0.009 * Math.sin(u * TAU * 4)), 5);
      for (let k = 0; k < 5; k++) b.move(...polar(k / 5 + 0.07, r - 0.02 + (k % 2) * 0.045, 0.05 - (k % 3) * 0.045), () => bulb(b, 0.012 + (k % 3) * 0.005));
      for (let k = 0; k < 2; k++) { const u = k / 2 + 0.2; b.move(...path(u), () => b.turn(u * TAU, () => { b.use(k ? '#ffb45e' : '#ff8f5a', { glow: 3, vary: 0, snow: 0 }).ball(0.062, 0.024, 0.024, { detail: 1 }); for (const w of [1, -1]) { const fin: Vec3[] = [[-0.045, 0, 0], [-0.105, 0.03, 0], [-0.085, 0, 0], [-0.105, -0.03, 0]]; b.face(w > 0 ? fin : fin.reverse()); } })); }
    }));
  });
};

// ================================== les chantiers : l'échafaudage des étoiles

const DECKING = ['#f3e4cf', '#e9d5bc', '#faeedd'] as const;
/** Un mât de céramique : son pied, ses bagues d'or, un nœud de lumière en tête. */
function mast(b: Builder, [x, , z]: Vec3, h: number, r = 0.022): void {
  b.move(x, 0, z, () => {
    b.use(CERAMIC, { vary: 0.02, snow: 0.6 }).lathe([[r * 3.2, -0.35], [r * 3.2, 0.055], [r * 2.4, 0.08], [r * 1.1, 0.1], [r * 0.8, h]], 8);
    gold(b);
    for (let y = 0.5; y < h - 0.12; y += 0.52) b.lathe([[r * 0.9, y - 0.022], [r * 1.75, y], [r * 0.9, y + 0.022]], 8);
    lit(b, AQUA); b.move(0, h + 0.03, 0, () => bulb(b, 0.036));
  });
}
/** Des mâts en arc, des planchers clairs, un fil de lumière en garde-corps, des tirants d'or en croix. */
function gantry(b: Builder, us: readonly number[], r: number, h: number, floors: readonly number[]): void {
  const [u0, u1] = [us[0], us[us.length - 1]];
  us.forEach((u, k) => mast(b, polar(u, r), h + (k % 2) * 0.22));
  floors.forEach((y, k) => {
    const [a, c] = [u0 - 0.018, u1 + 0.018];
    deck(b, r - 0.13, r + 0.05, y, a, c, Math.round((c - a) * 36), DECKING, 0.024);
    lit(b, AQUA); b.tube(seq(10).map((f) => polar(lerp(u0, u1, f), r + 0.03, y + 0.13)), 0.007, 3);
    gold(b);
    for (const u of us) b.tube([polar(u, r - 0.01, y - 0.13), polar(u, r - 0.12, y - 0.02)], 0.009, 3);
    const low = k ? floors[k - 1] : 0.06;
    for (let i = 1; i < us.length; i++) b.tube([polar(us[i - 1], r + 0.012, low + 0.02), polar(us[i], r + 0.012, y - 0.04)], 0.006, 3);
    ladder(b, polar(lerp(us[0], us[1], 0.45 + (k % 2) * 0.35), r - 0.17), low, y + 0.06);
  });
}
/** Une échelle droite, contre un plancher. */
function ladder(b: Builder, [x, , z]: Vec3, y0: number, y1: number): void {
  const l = Math.hypot(x, z);
  const at = (s: number, y: number): Vec3 => [x + (z / l) * s * 0.045, y, z - (x / l) * s * 0.045];
  gold(b); both((s) => b.tube([at(s, y0), at(s, y1)], 0.008, 3));
  b.use(CERAMIC, { vary: 0.02, snow: 0.3 });
  const n = Math.round((y1 - y0) / 0.085);
  for (let k = 1; k < n; k++) b.tube([at(-1, lerp(y0, y1, k / n)), at(1, lerp(y0, y1, k / n))], 0.007, 3);
}
/** Une grue en crosse : son mât, son bras souple, son contrepoids de lumière, le câble jusqu'à la charge. */
function crane(b: Builder, u: number, r: number, h: number, head: Vec3, hook: number): void {
  const foot = polar(u, r);
  mast(b, foot, h, 0.032);
  b.move(foot[0], h - 0.2, foot[2], () => {
    // Le collier du joueur, au cou de la grue.
    for (let k = 0; k < 10; k++) { b.use(k % 2 ? CERAMIC : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.4 }); const [p, q] = [k / 10, (k + 1) / 10]; b.face([polar(p, 0.1, -0.09), polar(q, 0.1, -0.09), polar(q, 0.055, 0.03), polar(p, 0.055, 0.03)]); b.face([polar(q, 0.098, -0.09), polar(p, 0.098, -0.09), polar(p, 0.04, -0.02), polar(q, 0.04, -0.02)]); }
  });
  const arm = curve([polar(u, r, h - 0.1), polar(u, r - 0.02, h + 0.18), [lerp(foot[0], head[0], 0.45), Math.max(h + 0.34, head[1] + 0.12), lerp(foot[2], head[2], 0.45)], [lerp(foot[0], head[0], 0.88), head[1] + 0.1, lerp(foot[2], head[2], 0.88)], head]);
  b.use(CERAMIC, { vary: 0.01, snow: 0.6 }).tube(seq(12).map(arm), seq(12).map((v) => lerp(0.034, 0.014, v)), 6);
  gold(b);
  for (const v of [0.3, 0.55, 0.8]) { const [p, q] = [arm(v - 0.012), arm(v + 0.012)]; b.tube([p, q], lerp(0.05, 0.03, v), 7); }
  const [dx, dz] = [foot[0] - head[0], foot[2] - head[2]];
  const far = Math.hypot(dx, dz);
  const back: Vec3 = [foot[0] + (dx / far) * 0.2, h + 0.1, foot[2] + (dz / far) * 0.2];
  b.tube([[foot[0], h + 0.02, foot[2]], back], [0.018, 0.012], 5).tube([[foot[0], h + 0.2, foot[2]], back], 0.006, 3);
  b.move(back[0], back[1] - 0.05, back[2], () => { lit(b, AQUA); bulb(b, 0.06, 0.9); gold(b); b.lathe([[0.058, -0.012], [0.07, 0], [0.058, 0.012]], 8); });
  b.use('#fff4dc', { glow: 1, vary: 0, snow: 0.2 }).tube([head, [head[0], hook, head[2]]], 0.006, 3);
  gold(b); b.move(head[0], hook, head[2], () => b.lathe([[0, -0.04], [0.028, -0.012], [0.028, 0.012], [0, 0.034]], 7));
}

// -------------------------------------------------------- l'Arbre-Monde

/** Un rondin couché, ses deux tranches claires. */
function log(b: Builder, a: Vec3, c: Vec3, r: number, tone: string): void {
  limb(b, [a, c], () => r, 8, bark(b, tone, 0), { flute: 0.04, cap: () => b.use('#e2b981', { vary: 0.03, snow: 0.6 }) });
  limb(b, [c, [lerp(c[0], a[0], 0.004), c[1], lerp(c[2], a[2], 0.004)]], () => r, 8, () => b.use(tone), { flute: 0.04 });
  limb(b, [[lerp(a[0], c[0], 0.002), a[1], lerp(a[2], c[2], 0.002)], a], () => r * 0.99, 8, () => b.use('#e2b981', { vary: 0.03, snow: 0.6 }), { flute: 0.04, cap: () => b.use('#e2b981', { vary: 0.03, snow: 0.6 }) });
}
/** Un lit de rondins, une pile de planches, des feuilles d'écaille en paquets, la sève en jarres. */
function timber(b: Builder, full: boolean): void {
  around(b, 0.87, 1.02, 0, () => {
    for (const [y, xs] of [[0.085, full ? [-0.12, 0, 0.12] : [-0.18, -0.06, 0.06, 0.18]], [0.19, full ? [-0.06, 0.06] : [-0.12, 0, 0.12]], [0.295, full ? [] : [-0.06, 0.06]]] as const) xs.forEach((x, k) => log(b, [x, y, -0.2 + k * 0.012], [x, y, 0.2 - k * 0.01], 0.058, ALIVE[k % 3]));
    gold(b); both((s) => b.tube([[s * 0.25, -0.05, 0.1], [s * 0.25, 0.17, 0.1]], 0.012, 4).tube([[s * 0.25, -0.05, -0.12], [s * 0.25, 0.17, -0.12]], 0.012, 4));
  });
  around(b, 0.135, 1.0, 0.03, () => {
    for (let k = 0; k < 9; k++) b.use(PLANK[(k * 2) % 3], { vary: 0.06, snow: 0.8 }).move((k % 3 - 1) * 0.075, Math.floor(k / 3) * 0.032, 0, () => b.turn(((k % 3) - 1) * 0.02 + Math.floor(k / 3) * 0.05, () => b.box(0.068, 0.028, 0.36, { bevel: 0 })));
  });
  for (const [u, r, tint] of [[0.19, 1.12, 0], [0.215, 1.0, 1], [0.24, 1.13, 0]] as const) around(b, u, r, 0.03, () => {
    for (let k = 0; k < 4; k++) b.move(0, 0.012 + k * 0.024, 0, () => b.turn(k * 0.12, () => b.pitch(-Math.PI / 2, () => { b.use(tint ? (k % 2 ? CERAMIC : WHITE) : mix('#4a9440', '#a6d459', k / 3), { tint: tint && !(k % 2) ? 1 : 0, vary: 0.03, snow: 0.8 }); b.slab([[0, -0.11], [0.06, -0.04], [0.066, 0.03], [0, 0.12], [-0.066, 0.03], [-0.06, -0.04]], 0.016); })));
    b.use(ROPE, { vary: 0.02, snow: 0.2 }).tube([[-0.07, 0, 0], [-0.045, 0.108, 0], [0.045, 0.108, 0], [0.07, 0, 0]], 0.006, 3);
  });
  for (const [x, z, s] of [[0.32, 0.79, 0.75], [0.24, 0.86, 0.6]] as const) { jar(b, x, z, s, '#c78a55', 0.035); lit(b, AMBER, 2); b.move(x, 0.035 + 0.158 * s, z, () => b.lathe([[0.034 * s, 0], [0, 0.02 * s]], 8)); }
  basket(b, -0.3, 0.8, 0.62, '#c9e27a', 0.035, 5);
  for (let k = 0; k < 3; k++) b.use(ROPE, { vary: 0.03, snow: 0.4 }).tube(seq(9).map((f): Vec3 => [-0.42 + Math.sin(f * TAU) * (0.062 - k * 0.006), 0.05 + k * 0.022, 0.72 + Math.cos(f * TAU) * (0.062 - k * 0.006)]), 0.013, 4);
}
/** Le tracé : un fil de lumière montre à chaque brin où pousser. */
const trace = (b: Builder, k: number, v0: number, v1: number, n: number): void => { lit(b, k % 2 ? AQUA : '#ffe08a'); b.tube(seq(n).map((f) => strand(k)(lerp(v0, v1, f))), 0.007, 3); };
const GROWN = [0.36, 0.3, 0.38, 0.33, 0.4, 0.42, 0.36, 0.34, 0.28, 0.37] as const;
const sown = (b: Builder): void => {
  for (const [u, r, R, h] of [[0.31, 1.18, 0.085, 0.22], [0.69, 1.17, 0.075, 0.19]] as const) { const [x, , z] = polar(u, r); glowcap(b, x * 0.97, 0.02, z * 0.97, R, h, { n: 9 }); }
  for (const [u, r] of [[0.047, 1.15], [0.953, 1.15], [0.36, 1.13], [0.56, 1.13]] as const) { const [x, , z] = polar(u, r); fern(b, x, z, 0.9, 0.02); }
  for (let k = 0; k < 9; k++) b.move(...polar(0.28 + k * 0.05, 1.21 - (k % 2) * 0.06, 0.05), () => flower(b, 0.034, ['#fff1d6', '#f7c6d8', '#fbe3a0'][k % 3]));
};
const forestLow: Craft = {
  seed: 7103,
  base: (b) => {
    grounds(b); floor(b);
    b.use('#dcb07a', { vary: 0.02, snow: 0.6 }).lathe([[0.442, 0.084], [0, 0.086]], 20);
    // Le mur de la salle, à mi-hauteur, entre ses poteaux.
    for (let k = 0; k < 20; k++) { if (!k || k === 19) continue; const [a, c, h] = [k / 20, (k + 1) / 20, 0.26 + (k % 4) * 0.07]; const wall = [polar(a, 0.475, 0.08), polar(c, 0.475, 0.08), polar(c, 0.466, h), polar(a, 0.466, h)]; b.use(k % 2 ? '#f3d3a0' : '#e6c088', { vary: 0.03, snow: 0.1 }).face(wall).face(wall.map(([x, y, z]): Vec3 => [x * 0.93, y, z * 0.93]).reverse()); b.face([wall[3], wall[2], ...[wall[2], wall[3]].map(([x, y, z]): Vec3 => [x * 0.93, y, z * 0.93])]); }
    for (let k = 1; k < 10; k++) b.use(ALIVE[0], { vary: 0.04, snow: 0.4 }).tube([polar(k / 10 - 0.05, 0.48, 0.04), polar(k / 10 - 0.05, 0.46, 0.76)], 0.02, 5);
    b.use(ALIVE[1], { vary: 0.03, snow: 0.5 }).tube(seq(18).map((f) => polar(0.05 + f * 0.9, 0.46, 0.77)), 0.02, 4);
  },
  walls: (b) => ROOTS.forEach((_, k) => { strands(b, 0, GROWN[k], [k], true); trace(b, k, GROWN[k], 0.72, 9); }),
  roof: (b) => {
    // Le mât du milieu et ses deux cerceaux : le tronc poussera contre eux.
    b.use(CERAMIC, { vary: 0.01, snow: 0.4 }).lathe([[0.05, 0.06], [0.03, 0.16], [0.02, 2.62]], 8);
    for (const [y, r] of [[1.12, 0.6], [1.62, 0.42], [2.2, 0.44]] as const) {
      gold(b); b.tube(seq(22).map((f) => polar(f, r, y)), 0.012, 4);
      for (let k = 0; k < 5; k++) b.tube([polar(k / 5, 0.02, y + 0.05), polar(k / 5, r, y)], 0.006, 3);
    }
    lit(b, AQUA); b.move(0, 2.66, 0, () => bulb(b, 0.05));
    gantry(b, [0.3, 0.4, 0.5, 0.6, 0.7], 1.13, 1.55, [0.74, 1.3]);
  },
  trade: (b) => {
    crane(b, 0.215, 0.82, 1.95, [0.16, 2.2, 0.42], 1.78);
    // La charge : un tronçon de branche, dans ses deux élingues.
    const [x, y, z]: Vec3 = [0.16, 1.45, 0.42];
    b.use(ROPE, { vary: 0.02, snow: 0.2 }); both((s) => b.tube([[x, 1.78, z], [x + s * 0.15, y + 0.06, z - s * 0.04]], 0.007, 3));
    log(b, [x - 0.27, y - 0.02, z + 0.07], [x + 0.27, y + 0.03, z - 0.07], 0.062, ALIVE[2]);
  },
  decor: (b) => { timber(b, false); sown(b); },
};
/** La galerie sans ses garde-corps, et deux échelles en attendant les marches. */
const shelfway = (b: Builder): void => {
  deck(b, 0.56, 0.9, TERRACE, 0.098, 0.902, 42, PLANK);
  valance(b, 0.903, TERRACE - 0.012, 0.1, 0.098, 0.902, 41);
  for (const u of [0.112, 0.888]) ladder(b, polar(u, 0.94), 0.03, TERRACE + 0.12);
};
const DONE = [2, 4, 5, 6] as const;
const forestHigh: Craft = {
  seed: 7104,
  base: (b) => { grounds(b); hall(b); },
  walls: (b) => { sap(b); strands(b, 0, 1); shelfway(b); },
  roof: (b) => {
    DOMES.forEach((d, k) => onDome(b, d, () => ((DONE as readonly number[]).includes(k) ? canopy(b, d, k * 1.7) : bare(b, d))));
    onDome(b, CREST, () => bare(b, CREST));
    limb(b, [polar(0.5, 0.98, 3.1), polar(0.51, 1.02, 3.52)], () => 0.05, 6, bark(b, ALIVE[0], 0));
    cup(b);
    for (const u of [0.165, 0.335, 0.5, 0.665, 0.835]) { lit(b, AQUA); b.tube([polar(u, 0.38, 2.5), polar(u, 0.56, 2.78), polar(u, 0.6, 3.1), polar(u, 0.565, 3.4)], 0.006, 3); }
  },
  trade: (b) => {
    gantry(b, [0.3, 0.37, 0.44], 1.2, 1.95, [0.98, 1.72]);
    crane(b, 0.9, 1.08, 2.45, [-0.74, 3.32, 0.56], 3.1);
    // La charge : un bouquet d'écailles vertes, prêt à couvrir la coupole de gauche.
    b.move(-0.74, 2.88, 0.56, () => {
      b.use(ROPE, { vary: 0.02, snow: 0.2 }); both((s) => b.tube([[0, 0.22, 0], [s * 0.1, 0.02, 0]], 0.006, 3));
      for (let k = 0; k < 9; k++) { const [x, , z] = polar(k / 9, 1); b.use(k % 3 ? mix('#4a9440', '#a6d459', (k % 4) / 3) : WHITE, { tint: k % 3 ? 0 : 1, vary: 0.03, snow: 0.8 }).blade([x * 0.02, 0.05, z * 0.02], [x, 0.1, z], 0.2, 0.12, [0, 1, 0], 1, 0, 0.09); }
    });
  },
  decor: (b) => { timber(b, true); sown(b); },
};

// -------------------------------------------------------- le Lotus céleste

/** Le tour d'un pétale, en fil d'or, avant sa nacre ; un nœud de lumière à la pointe. */
function ghost(b: Builder, rank: Rank, which: readonly number[]): void {
  for (const k of which) {
    const skin = lobe(rank, k);
    gold(b);
    b.tube([...seq(7).map((v) => skin(0, v)), ...seq(6).slice(1).map((v) => skin(1, 1 - v))], 0.013, 4);
    b.tube(seq(5).map((v) => skin(0.5, v)), 0.011, 3);
    b.tube(seq(4).map((u) => skin(u, 0.45)), 0.008, 3);
    lit(b, AQUA); b.move(...skin(0.5, 1), () => b.move(0, 0.02, 0, () => bulb(b, 0.026)));
  }
}
/** Un pétale posé à plat, dans une pile. */
function loose(b: Builder, y: number, turn: number, s: number, tones: readonly [string, string], tint = 0): void {
  b.move(0, y, 0, () => b.turn(turn, () => b.size(s, s, s, () => {
    const skin = (u: number, v: number): Vec3 => { const w = 0.11 * Math.sin(Math.min(1, 0.22 + v * 0.76) * Math.PI) ** 0.75; const e = 2 * u - 1; return [-e * w, 0.03 * e * e + 0.05 * (2 * v - 1) ** 2, (v - 0.5) * 0.4]; };
    shell(b, skin, 2, 4, 0.012, (_, j) => (tint && j > 2 ? b.use(WHITE, { tint: 1, vary: 0, snow: 0.6 }) : b.use(mix(tones[0], tones[1], j / 4), { glow: 1, vary: 0.01, snow: 0.6 })), (_, j) => (tint && j > 2 ? b.use(WHITE, { tint: 1, vary: 0, snow: 0.6 }) : b.use(mix(tones[0], tones[1], j / 4), { glow: 1, vary: 0.01, snow: 0.6 })), () => gold(b));
  })));
}
/** Un radeau de bois clair chargé de pétales empilés ; un panier de perles, des jarres d'or. */
function barge(b: Builder): void {
  around(b, 0.875, 0.94, 0.045, () => b.turn(0.5, () => {
    both((s) => b.use('#c79a66', { vary: 0.05, snow: 0.4 }).tube([[s * 0.13, 0, -0.27], [s * 0.13, 0, 0.27]], 0.032, 6));
    for (let k = 0; k < 8; k++) b.use(['#e6c9a0', '#d9b88b', '#efd7b3'][k % 3], { vary: 0.05, snow: 0.8 }).move(0, 0.028, -0.23 + k * 0.066, () => b.box(0.34, 0.02, 0.058, { bevel: 0 }));
    b.move(0, 0.062, 0, () => { for (let k = 0; k < 4; k++) loose(b, k * 0.036, 0.1 + k * 0.05, 1.05 - k * 0.03, k % 2 ? ['#ffe9d6', '#ff9fb8'] : ['#d5f7e2', '#fff3dc'], k === 3 ? 1 : 0); });
  }));
  around(b, 0.14, 1.0, 0.045, () => {
    b.use('#c79a66', { vary: 0.04, snow: 0.6 }).lathe([[0.21, -0.05], [0.22, 0.02], [0, 0.026]], 15);
    b.move(-0.07, 0.025, 0.02, () => { b.use(CERAMIC, { vary: 0.02, snow: 0.5 }).lathe([[0.075, 0], [0.1, 0.06], [0.088, 0.062], [0, 0.045]], 11); for (let k = 0; k < 6; k++) { lit(b, k % 2 ? '#fff3dd' : '#ffd3dc'); b.move(...polar(k / 5, k < 5 ? 0.05 : 0, k < 5 ? 0.075 : 0.105), () => b.lathe([[0, -0.028], [0.027, -0.01], [0.027, 0.01], [0, 0.028]], 7)); } });
    for (const [x, z, s] of [[0.09, -0.06, 0.75], [0.1, 0.07, 0.6]] as const) { jar(b, x, z, s, '#7fc9a0', 0.025); gold(b); b.move(x, 0.025 + 0.158 * s, z, () => b.lathe([[0.034 * s, 0], [0, 0.02 * s]], 8)); }
  });
}
/** Le corps à nu : des côtes de céramique et des cerceaux d'or, au-dessus de `y0`. */
function ribs(b: Builder, v0: number): void {
  for (let k = 0; k < 9; k++) b.use(CERAMIC, { vary: 0.01, snow: 0.4 }).tube(seq(7).map((f) => { const [r, y] = pod(lerp(v0, 1, f)); return polar((k + 0.5) / 9, r - 0.02, y); }), 0.018, 5);
  for (const v of [0.45, 0.65, 0.85, 1]) { const [r, y] = pod(v); gold(b); b.tube(seq(20).map((f) => polar(f, r - 0.005, y)), 0.013, 3); }
}
/** Le bas du corps, jusqu'au premier rang. */
const stump = (b: Builder): void => {
  for (let i = 0; i < 24; i++) for (const [r0, y0, r1, y1] of [[0.52, -0.35, 0.51, 0.2], [0.51, 0.2, 0.49, 0.4 + (((i + 14) % 24) / 24) * 0.24]] as const) {
    const quad = [polar(i / 24, r0, y0), polar((i + 1) / 24, r0, y0), polar((i + 1) / 24, r1, y1), polar(i / 24, r1, y1)];
    b.use(mix('#cfe8cd', i % 2 ? '#c3e4f2' : '#ffdcc0', 0.3), { glow: 1, vary: 0.012, snow: 0.3 }).face(quad);
    if (y0 > 0) { const inner = quad.map(([x, y, z]): Vec3 => [x * 0.92, y, z * 0.92]); b.face([...inner].reverse()).face([quad[3], quad[2], inner[2], inner[3]]); }
  }
  b.use('#8fd0c0', { vary: 0.02, snow: 0.5 }).lathe([[0.48, 0.2], [0, 0.205]], 20);
};
const marshLow: Craft = {
  seed: 7203,
  base: (b) => { basin(b); petals(b, RANKS[0]); ford(b); },
  walls: (b) => { stump(b); door(b); ribs(b, 0.16); },
  roof: (b) => {
    petals(b, RANKS[1], [2, 3]); ghost(b, RANKS[1], [0, 1, 4, 5]);
    gantry(b, [0.35, 0.45, 0.55, 0.65], 1.13, 1.75, [0.94, 1.5]);
  },
  trade: (b) => {
    // La grue descend un pétale de jade vers sa place.
    crane(b, 0.79, 1.12, 1.95, [-0.72, 2.25, 0.38], 1.86);
    b.use('#fff4dc', { glow: 1, vary: 0, snow: 0.2 }); both((s) => b.tube([[-0.72, 1.86, 0.38], [-0.74 + s * 0.05, 1.5, 0.38 + s * 0.16]], 0.006, 3));
    b.move(0.05, 0.72, -0.02, () => petals(b, RANKS[1], [5]));
  },
  decor: (b) => { barge(b); for (const u of [0.07, 0.3, 0.7]) b.move(...polar(u, 1.1, 0.05), () => bloom(b, 0.07)); },
};
const marshHigh: Craft = {
  seed: 7204,
  base: (b) => { basin(b); petals(b, RANKS[0]); ford(b); },
  walls: (b) => { body(b); facade(b); pads(b); },
  roof: (b) => {
    petals(b, RANKS[1]);
    petals(b, RANKS[2], [2, 3, 4, 5]); ghost(b, RANKS[2], [0, 1, 6]);
    petals(b, RANKS[3], [3]); ghost(b, RANKS[3], [0, 1, 2, 4, 5, 6]);
    crownPool(b);
    for (let k = 0; k < 7; k++) { lit(b, AQUA); b.tube([polar((k + 0.5) / 7, 0.42, 2.48), polar((k + 0.5) / 7, 0.58, 2.9), polar((k + 0.5) / 7, 0.64, 3.4), polar((k + 0.5) / 7, 0.7, 3.8)], 0.007, 3); }
  },
  trade: (b) => {
    for (const k of [1, 4]) stream(b, RANKS[1], k, [1.09, 0.036], 0.07);
    gantry(b, [0.3, 0.37, 0.44], 1.2, 2.0, [1.42]);
    crane(b, 0.8, 1.14, 2.5, [-0.6, 3.72, 0.42], 3.5);
    b.use('#fff4dc', { glow: 1, vary: 0, snow: 0.2 }); both((s) => b.tube([[-0.6, 3.5, 0.42], [-0.6 + s * 0.1, 3.16, 0.42 + s * 0.13]], 0.006, 3));
    b.move(0.16, 0.42, -0.04, () => petals(b, RANKS[3], [6]));
  },
  decor: (b) => { barge(b); bell(b, 0.36, 1.18, 0.5); bell(b, 0.645, 1.18, 0.5, -1); for (const u of [0.44, 0.56]) b.move(...polar(u, 1.1, 0.05), () => bloom(b, 0.07)); },
};

/** Un cœur seul : ni ombre de voisinage, ni autre pièce ; le jeu le fait tourner et le berce. */
const alone = (seed: number, draw: Draw): Craft => ({ seed, ao: 0, base: draw, walls: () => {}, roof: () => {}, trade: () => {}, decor: () => {} });
export const GREEN_WONDERS: Record<string, () => MeshData> = {
  'make:wonder.forest@6': raise(forest),
  'heart:wonder.forest@6': raise(alone(7102, star)),
  'rise1:wonder.forest@6': raise(forestLow),
  'rise2:wonder.forest@6': raise(forestHigh),
  'make:wonder.marsh@6': raise(marsh),
  'heart:wonder.marsh@6': raise(alone(7202, dew)),
  'rise1:wonder.marsh@6': raise(marshLow),
  'rise2:wonder.marsh@6': raise(marshHigh),
};
