import { cross, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, sphere, type MeshData } from '../lib/engine/mesh.ts';
import { WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { along, antlers, away, basket, bones, BONE, CLAY, cloth, cream, CREAM, drape, firepit, hanging, heap, HEARTH_FIRE, jar, knot, ladder, pan, pegs, pennon, pole, ring, rock, ROPE, scaffold, shield, size, TAU, team, upright, WHITE, type Plan, type Spot, type Stage } from '../buildings.ts';

/**
 * Le village du volcan. Il n'y a pas de bois : on empile des blocs de basalte en dômes à degrés, on dresse des colonnes à six pans,
 * on taille l'obsidienne, et le feu sort du sol. Du noir donc, mais détaché par les joints clairs, la terre rouge et la lave.
 */

const BASALT = ['#61585c', '#534a50', '#6f656a', '#5b5156'] as const;
const EDGE = '#b0a5a2';
const JOINT = '#a89a8c';
const SCORIA = ['#95523f', '#7d4234', '#a96a54'] as const;
const GLASS = ['#2a2333', '#1a1620', '#372e43'] as const;
const LAVA = '#ff5f16';
const MOLTEN = '#ffbf4a';
const SOIL = '#875442';
const PUMICE = '#cfc3b4';
const SULPHUR = '#e8c850';
const PELT = ['#65504c', '#524443', '#785c54', '#483d3f'] as const;
const OXBLOOD = ['#8d3f2f', '#7c3628', '#9b4b3a'] as const;
const CHAR = '#56433c';

type Spots = ReadonlyArray<readonly [number, number]>;
const pick = <T>(b: Builder, of: readonly T[]): T => of[Math.floor(b.random() * of.length)];

// ------------------------------------------------------------ matières

/** Le sol : terre rouge tassée, un bord de scories, et le talus jusqu'à y = -0.45. */
const soil = (b: Builder, reach: number, wave: number, o: { stones?: number; flags?: number } = {}): void => {
  const { stones = 12, flags = 0 } = o;
  const n = 27;
  const at = (k: number, f: number, y: number): Vec3 => {
    const a = (k / n) * TAU;
    const r = (reach + 0.018 * Math.sin(a * 3 + wave)) * f * (f < 0.9 ? 1 + 0.07 * Math.sin(a * 3 + f * 9) + 0.04 * Math.sin(a * 7 + f * 5) : 1);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0, 0.034, SOIL], [0.3, 0.033, mix(SOIL, '#b98468', 0.35)], [0.55, 0.03, mix(SOIL, '#b98468', 0.2)], [0.78, 0.025, SOIL], [0.92, 0.02, mix(SOIL, '#5a4440', 0.3)], [1, -0.03, '#5d4846'], [0.985, -0.45, '#443839']];
  for (let r = 1; r < rows.length; r++) {
    for (let k = 0; k < n; k++) {
      b.use(rows[r][2], { vary: 0.03, snow: 0.35 });
      const quad = [at(k, rows[r][0], rows[r][1]), at(k + 1, rows[r][0], rows[r][1]), at(k + 1, rows[r - 1][0], rows[r - 1][1]), at(k, rows[r - 1][0], rows[r - 1][1])];
      b.face(r === 1 ? quad.slice(0, 3) : quad);
    }
  }
  for (let k = 0; k < stones; k++) {
    const p = at((k + b.random() * 0.8) * (n / stones), 0.93, 0.012);
    rock(b, p[0], p[1], p[2], 0.017 + b.random() * 0.018, k % 3 ? pick(b, BASALT) : PUMICE);
  }
  // Des têtes de colonnes qui affleurent.
  for (let k = 0; k < flags; k++) {
    const p = at(k * 10.3 + b.random() * 3, 0.86, 0);
    column(b, p[0], p[2], 0.035 + b.random() * 0.035, 0.042 + b.random() * 0.012, { from: -0.2 });
  }
};

/** Un prisme de basalte dressé en y = `from` : six pans, fendu en tambours, la tête plus claire. */
const prism = (b: Builder, h: number, r: number, o: { from?: number; tone?: string; drums?: number } = {}): void => {
  const { from = 0, tone, drums = Math.max(1, Math.round((h - Math.max(from, -0.1)) / (r * 4.6))) } = o;
  const spin = b.random() * 1.05;
  for (let k = 0; k < drums; k++) {
    const [lo, hi] = [k ? lerp(Math.max(from, -0.05), h, k / drums) : from, lerp(Math.max(from, -0.05), h, (k + 1) / drums)];
    const q = r * (0.96 + b.random() * 0.07);
    b.use(tone ?? pick(b, BASALT), { vary: 0.11, snow: 0.25 }).lathe([[q, lo], [q, hi - r * 0.17], [q * 0.85, hi]], 6, { smooth: false, spin });
  }
  b.use(mix(tone ?? BASALT[2], EDGE, 0.62), { vary: 0.07, snow: 0.4 }).lathe([[r * 0.88, h - 0.002], [0, h + r * 0.07]], 6, { smooth: false, spin });
};
const column = (b: Builder, x: number, z: number, h: number, r: number, o: { from?: number; tone?: string; drums?: number } = {}): void => void b.move(x, 0, z, () => prism(b, h, r, { from: -0.45, ...o }));
const beam = (b: Builder, from: Vec3, to: Vec3, r: number, tone?: string): void => upright(b, from, to, () => prism(b, size(sub(to, from)), r, { tone }));

/** Un bloc taillé, donné par sa face (bas gauche, bas droite, haut droite, haut gauche) : arêtes claires, dessus rentré de `deep`. */
const block = (b: Builder, [p0, p1, p2, p3]: readonly Vec3[], deep: number, tone: string, tint: 0 | 1 = 0, edge = 0.013): void => {
  const n = unit(cross(sub(p1, p0), sub(p3, p0)));
  const [fx, fy] = [edge / size(sub(p1, p0)), edge / size(sub(p3, p0))];
  const at = (u: number, v: number, w: number): Vec3 => {
    const p = along(along(p0, p1, u), along(p3, p2, u), v);
    return [p[0] - n[0] * w, p[1] - n[1] * w, p[2] - n[2] * w];
  };
  const out = -b.random() * 0.01;
  const front = [at(fx, fy, out), at(1 - fx, fy, out), at(1 - fx, 1 - fy, out), at(fx, 1 - fy, out)];
  const rim = [at(0, 0, edge), at(1, 0, edge), at(1, 1, edge), at(0, 1, edge)];
  b.use(tone, { vary: 0.07, snow: 0.2, tint }).face(front);
  b.use(tint ? tone : mix(tone, EDGE, 0.42), { vary: 0.05, snow: 0.3, tint });
  for (let k = 0; k < 4; k++) b.face([rim[k], rim[(k + 1) % 4], front[(k + 1) % 4], front[k]]);
  b.face([rim[3], rim[2], at(1, 1, deep), at(0, 1, deep)]);
};

/** Un dôme à degrés : `rows` rangs de `low` à `high`, percé au sommet sur `open` de son rayon ; `bulge` 2 monte droit, 1.4 se couche tôt. */
interface Dome { x: number; z: number; rx: number; rz: number; low: number; high: number; rows: number; open: number; bulge?: number }
const level = (d: Dome, k: number): readonly [number, number] => [Math.sqrt(Math.max(0, 1 - (Math.max(0, k) / d.rows) ** (d.bulge ?? 2) * (1 - d.open ** 2))), d.low + ((d.high - d.low) * k) / d.rows];
const shell = (d: Dome, lift = 0): Spot => (u, v) => {
  const [f, y] = level(d, v * d.rows);
  return [d.x + Math.sin(u * TAU) * (d.rx * f + lift), y + lift * 0.6, d.z + Math.cos(u * TAU) * (d.rz * f + lift)];
};
const dome = (b: Builder, d: Dome, o: { width?: number; from?: number; to?: number; core?: boolean; skip?: (u: number, k: number) => boolean; paint?: (k: number, i: number) => 0 | 1 | 2 | 3 } = {}): void => {
  const { width = 0.125, from = 0, to = d.rows, core = true, skip = () => false, paint = () => 0 } = o;
  const mean = (d.rx + d.rz) / 2;
  if (core) {
    // Le mortier de cendre claire, un rien en retrait des blocs.
    const rows = Array.from({ length: to - from }, (_, k) => k + from).flatMap((k) => { const f = level(d, k)[0] - 0.021 / mean; return [[f, level(d, k)[1]], [f, level(d, k + 1)[1]]] as Array<[number, number]>; });
    b.use(JOINT, { vary: 0, snow: 0.2 }).move(d.x, 0, d.z, () => b.size(d.rx, 1, d.rz, () => b.lathe(rows, 22)));
  }
  for (let k = from; k < to; k++) {
    const [[f0, y0], [f1, y1]] = [level(d, k), level(d, k + 1)];
    const n = Math.max(6, Math.round((TAU * mean * f0) / width));
    const slit = 0.0065 / (TAU * mean * f0);
    const lean = lerp(f0, f1, 0.28);
    for (let i = 0; i < n; i++) {
      const [u0, u1] = [(i + (k % 2) / 2) / n, (i + 1 + (k % 2) / 2) / n];
      if (skip((u0 + u1) / 2, k)) continue;
      const at = (u: number, f: number, y: number): Vec3 => [d.x + Math.sin(u * TAU) * d.rx * f, y, d.z + Math.cos(u * TAU) * d.rz * f];
      const [lo, hi] = [y0 + 0.005, y1 - 0.004];
      const p = paint(k, i);
      block(b, [at(u0 + slit, f0, lo), at(u1 - slit, f0, lo), at(u1 - slit, lean, hi), at(u0 + slit, lean, hi)], (f0 - f1) * mean + 0.035, p === 1 ? WHITE : p === 2 ? CREAM : p === 3 ? pick(b, SCORIA) : pick(b, BASALT), p === 1 ? 1 : 0);
    }
  }
};

/** Le tracé d'une voûte, posé sur y = 0 : montants droits, puis un demi-cercle. */
const outline = (w: number, h: number, n = 8): Array<readonly [number, number]> => [[-w / 2, 0], [w / 2, 0], ...Array.from({ length: n + 1 }, (_, k) => [Math.cos((k / n) * Math.PI) * (w / 2), Math.max(0, h - w / 2) + Math.sin((k / n) * Math.PI) * Math.min(h, w / 2)] as const)];
/** Une porte voûtée en claveaux noirs et rouges ; dedans, la lueur monte du sol. Elle avance de `deep` vers +z. */
const portal = (b: Builder, w: number, h: number, deep: number, o: { thick?: number; stones?: number; warm?: boolean; sill?: boolean } = {}): void => {
  const { thick = 0.075, stones = 7, warm = true, sill = true } = o;
  const spring = h - w / 2;
  b.use('#2a1312', { snow: 0, vary: 0 }).move(0, 0, deep - 0.05, () => b.slab(outline(w * 1.04, h * 1.02), 0.02));
  if (warm) {
    b.use('#6e1f0e', { glow: 2, snow: 0, vary: 0 }).move(0, 0.01, deep - 0.037, () => b.face(outline(w * 0.86, h * 0.74).map(([x, y]): Vec3 => [x, y, 0])));
    b.use('#c93c12', { glow: 2, snow: 0, vary: 0 }).move(0, 0.012, deep - 0.034, () => b.face(outline(w * 0.68, h * 0.46).map(([x, y]): Vec3 => [x, y, 0])));
    b.use(LAVA, { glow: 2, snow: 0, vary: 0 }).move(0, 0.014, deep - 0.031, () => b.face(outline(w * 0.46, h * 0.22).map(([x, y]): Vec3 => [x, y, 0])));
  }
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) b.use(k ? SCORIA[0] : BASALT[2], { vary: 0.06, snow: 0.3 }).move(s * (w / 2 + thick / 2), (spring * k) / 2 - (k ? 0 : 0.12), deep / 2 - 0.02, () => b.box(thick * (1.12 - k * 0.1), spring / 2 - 0.006 + (k ? 0 : 0.12), deep + 0.06, { bevel: 0.012 }));
  for (let k = 0; k < stones; k++) {
    const key = k === (stones - 1) / 2;
    const [a0, a1] = [(k / stones) * Math.PI + 0.025, ((k + 1) / stones) * Math.PI - 0.025];
    const far = w / 2 + thick * (key ? 1.35 : 1 + b.random() * 0.12);
    b.use(k % 2 ? pick(b, SCORIA) : mix(pick(b, BASALT), EDGE, 0.15), { vary: 0.06, snow: 0.4 }).move(0, spring, deep / 2 - 0.02 + (key ? 0.012 : 0), () => b.slab([[Math.cos(a0) * w * 0.5, Math.sin(a0) * w * 0.5], [Math.cos(a0) * far, Math.sin(a0) * far], [Math.cos(a1) * far, Math.sin(a1) * far], [Math.cos(a1) * w * 0.5, Math.sin(a1) * w * 0.5]], deep + 0.06));
  }
  if (sill) b.use(PUMICE, { vary: 0.05, snow: 0.5 }).move(0, -0.06, deep + 0.05, () => b.box(w + 0.05, 0.1, 0.11, { bevel: 0.02 }));
};

/** Une faille : la lave entre deux lèvres de croûte noire. `y` est le niveau de la coulée. */
const fissure = (b: Builder, path: Spots, w: number, o: { y?: number; lips?: boolean; ends?: readonly [number, number] } = {}): void => {
  const { y = 0.046, lips = true, ends = [0.25, 0.4] } = o;
  const side = path.map((_, k): readonly [number, number] => {
    const [p, q] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
  });
  const wide = path.map((_, k) => w * 0.5 * (k === 0 ? ends[0] : k === path.length - 1 ? ends[1] : 0.8 + b.random() * 0.45));
  const strip = (f: number, more: number, up: number): void => {
    for (let k = 1; k < path.length; k++) {
      const at = (i: number, s: number): Vec3 => [path[i][0] + side[i][0] * s * (wide[i] * f + more), up, path[i][1] + side[i][1] * s * (wide[i] * f + more)];
      b.face([at(k - 1, 1), at(k - 1, -1), at(k, -1), at(k, 1)]);
    }
  };
  b.use('#2a2125', { vary: 0.06, snow: 0 });
  strip(1, 0.026, y - 0.004);
  b.use(LAVA, { glow: 2, vary: 0.03, snow: 0 });
  strip(1, 0, y);
  b.use(MOLTEN, { glow: 2, vary: 0.03, snow: 0 });
  strip(0.42, 0, y + 0.004);
  for (let k = 0; lips && k < path.length; k++) for (const s of [-1, 1]) {
    const f = wide[k] + 0.024 + b.random() * 0.01;
    rock(b, path[k][0] + side[k][0] * s * f + (b.random() - 0.5) * 0.03, y - 0.008, path[k][1] + side[k][1] * s * f + (b.random() - 0.5) * 0.03, 0.026 + b.random() * 0.02, k % 4 === 1 ? '#7b4a3a' : pick(b, BASALT));
  }
};
/** Un évent : un trou de braise cerclé de pierres, le feu de tous les jours. */
const vent = (b: Builder, x: number, z: number, r: number): void => {
  b.move(x, 0, z, () => {
    b.use('#2a2125', { snow: 0 }).lathe([[r * 1.25, 0.02], [r, 0.05], [0, 0.051]], 9);
    b.use(LAVA, { glow: 2, snow: 0, vary: 0 }).lathe([[r * 0.84, 0.054], [0, 0.057]], 9, { rough: 0.12 });
    b.use(MOLTEN, { glow: 2, snow: 0, vary: 0 }).lathe([[r * 0.45, 0.06], [0, 0.062]], 7, { rough: 0.15 });
    for (let k = 0; k < 8; k++) rock(b, Math.sin(k * 0.785) * r * 1.12, 0.045, Math.cos(k * 0.785) * r * 1.12, r * 0.36, k % 3 ? pick(b, BASALT) : SCORIA[0]);
  });
};

/** Une facette de verre noir : la plupart restent sombres, une sur trois accroche le ciel. */
const facet = (b: Builder, p: readonly Vec3[], shine = 0.3): void => {
  const lit = b.random() < shine;
  b.use(lit ? '#51486a' : pick(b, GLASS), { glow: lit ? 1 : 0, vary: 0.22, snow: 0.05 }).face(p);
};
/** Un éclat d'obsidienne, large au tiers, pointu en `tip`. */
const shard = (b: Builder, foot: Vec3, tip: Vec3, r: number): void => {
  const l = size(sub(tip, foot));
  upright(b, foot, tip, () => {
    const spin = b.random() * 2;
    const rows = ([[0.78, 0], [1, 0.34], [0.52, 0.76]] as const).map(([f, y]) => Array.from({ length: 5 }, (_, k): Vec3 => { const q = r * f * (0.9 + b.random() * 0.2); return [Math.sin(spin + (k / 5) * TAU) * q, y * l, Math.cos(spin + (k / 5) * TAU) * q * 0.66]; }));
    for (let k = 0; k < 5; k++) {
      const j = (k + 1) % 5;
      for (const i of [0, 1]) facet(b, [rows[i][k], rows[i][j], rows[i + 1][j], rows[i + 1][k]]);
      facet(b, [rows[2][k], rows[2][j], [0, l, 0]], 0.5);
    }
  });
};
/** Une lame taillée, la pointe vers +y, à plat dans le plan x, y : un flanc noir, un flanc qui brille. */
const lame = (b: Builder, l: number, w: number): void => {
  const [out, mid]: Vec3[][] = [[[-w * 0.3, 0, 0], [w * 0.3, 0, 0], [w * 0.5, l * 0.4, 0], [w * 0.3, l * 0.78, 0], [0, l, 0], [-w * 0.3, l * 0.78, 0], [-w * 0.5, l * 0.4, 0]], [[0, l * 0.1, w * 0.26], [0, l * 0.74, w * 0.2]]];
  b.use(GLASS[1], { vary: 0.25, snow: 0.05 });
  b.face([out[0], out[1], mid[0]]).face([out[1], out[2], mid[0]]).face([out[2], out[3], mid[1], mid[0]]).face([out[3], out[4], mid[1]]);
  b.use('#5d5478', { glow: 1, vary: 0.2, snow: 0.05 });
  b.face([out[4], out[5], mid[1]]).face([out[5], out[6], mid[0], mid[1]]).face([out[6], out[0], mid[0]]);
  b.use(GLASS[1], { snow: 0 }).face([...out].reverse());
};
/** Un rognon de verre noir, fendu par endroits. */
const nugget = (b: Builder, x: number, y: number, z: number, r: number): void => {
  const { points, faces } = sphere(r > 0.08 ? 1 : 0);
  const at = points.map(([px, py, pz]): Vec3 => { const k = r * (0.86 + b.random() * 0.22); return [x + px * k, y + py * k * 0.92, z + pz * k]; });
  for (const [i, j, k] of faces) facet(b, [at[i], at[j], at[k]], 0.26);
};
/** Une lance : hampe d'os ou de roseau, ligature à la couleur du joueur, pointe d'obsidienne. */
const pike = (b: Builder, foot: Vec3, head: Vec3, s = 1): void => {
  b.use('#d8bd92', { vary: 0.08, snow: 0.2 }).tube([foot, head], 0.0105 * s, 5);
  upright(b, head, along(foot, head, 2), () => {
    b.use(WHITE, { tint: 1, vary: 0 }).move(0, -0.05 * s, 0, () => b.lathe([[0.012 * s, 0], [0.018 * s, 0.01 * s], [0.016 * s, 0.05 * s]], 5));
    b.use(GLASS[0], { glow: 1, vary: 0.3, snow: 0.1 }).size(1, 1, 0.45, () => b.lathe([[0.016 * s, 0], [0.036 * s, 0.045 * s], [0, 0.15 * s]], 5, { smooth: false }));
  });
};
/** Le masque de l'aïeul, face à +z : verre noir à facettes, yeux de braise ronds, sourcils et dents d'os, plumes du joueur. */
const mask = (b: Builder, s = 1, o: { plumes?: boolean; stern?: boolean } = {}): void => {
  const { plumes = true, stern = false } = o;
  b.size(s, s, s, () => {
    const rim: Vec3[] = ([[0, -0.14], [0.07, -0.115], [0.112, -0.03], [0.108, 0.07], [0.06, 0.125], [0, 0.14], [-0.06, 0.125], [-0.108, 0.07], [-0.112, -0.03], [-0.07, -0.115]] as const).map(([x, y]) => [x, y, 0]);
    const [nose, brow]: Vec3[] = [[0, -0.025, 0.078], [0, 0.05, 0.06]];
    rim.forEach((p, k) => {
      const q = rim[(k + 1) % rim.length];
      facet(b, [p, q, k > 1 && k < 8 ? brow : nose], 0.36);
      facet(b, [[p[0], p[1], -0.03], [q[0], q[1], -0.03], q, p], 0.2);
    });
    b.use('#33292e', { vary: 0, snow: 0 }).face(rim.map(([x, y]): Vec3 => [x, y, -0.03]).reverse());
    facet(b, [rim[2], brow, nose], 0);
    facet(b, [rim[8], nose, brow], 1);
    for (const q of [-1, 1]) {
      b.use(BONE, { vary: 0, snow: 0 }).move(q * 0.05, 0.018, 0.034, () => b.pitch(Math.PI / 2, () => b.lathe([[0.031, 0], [0.031, 0.012], [0, 0.014]], 9)));
      b.use('#ff8a24', { glow: 2, snow: 0, vary: 0 }).move(q * 0.048, 0.018, 0.048, () => b.pitch(Math.PI / 2, () => b.lathe([[0.02, 0], [0.012, 0.007], [0, 0.009]], 8)));
      b.use(BONE, { vary: 0.02, snow: 0.1 }).move(q * 0.05, 0.062, 0.05, () => b.roll(q * (stern ? 0.4 : -0.22), () => b.box(0.066, 0.015, 0.02, { bevel: 0, middle: true })));
      b.use(BONE, { vary: 0.02, snow: 0.1 }).move(q * 0.118, -0.03, 0, () => b.lathe([[0, -0.022], [0.018, -0.012], [0.018, 0.01], [0, 0.02]], 6));
    }
    for (let k = 0; k < 5; k++) b.use(BONE, { vary: 0.02, snow: 0 }).move(-0.036 + k * 0.018, -0.084 + (stern ? 0 : Math.abs(k - 2) * 0.006), 0.044, () => b.box(0.0145, 0.024, 0.016, { bevel: 0, middle: true }));
    if (plumes) for (let k = 0; k < 7; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.03, sway: 0.01, snow: 0.2 }).move((k - 3) * 0.026, 0.1, -0.022, () => b.roll(-(k - 3) * 0.27, () => b.slab([[-0.019, 0], [0.019, 0], [0.027, 0.1], [0, 0.155], [-0.027, 0.1]], 0.01)));
  });
};

/** Des blocs prêts à poser, en tas ou alignés. */
const cubes = (b: Builder, x: number, z: number, n: number, s = 1, yaw = 0.3): void => {
  b.move(x, 0.02, z, () => b.turn(yaw, () => {
    for (let k = 0; k < n; k++) {
      const [row, col] = k < n * 0.6 ? [0, k] : [1, k - Math.ceil(n * 0.6)];
      b.use(k % 4 === 2 ? pick(b, SCORIA) : mix(pick(b, BASALT), EDGE, 0.1), { vary: 0.06, snow: 0.3 }).move(((col % 3) - 1 + row * 0.3) * 0.115 * s, row * 0.076 * s, (Math.floor(col / 3) - 0.5) * 0.1 * s + (b.random() - 0.5) * 0.015, () => b.turn((b.random() - 0.5) * 0.3, () => b.box(0.105 * s, 0.074 * s, 0.085 * s, { bevel: 0.011 })));
    }
  }));
};
/** Des colonnes couchées, têtes claires vers +z : on les empile comme ailleurs les rondins. */
const billets = (b: Builder, x: number, z: number, yaw: number, n: number, l = 0.3, r = 0.04): void => {
  b.move(x, 0.02, z, () => b.turn(yaw, () => {
    const low = Math.ceil(n * 0.6);
    for (let k = 0; k < n; k++) {
      const [row, col] = k < low ? [0, k] : [1, k - low + 0.5];
      const px = (col - (low - 1) / 2) * r * 2.02;
      beam(b, [px, r * 0.9 + row * r * 1.72, -l / 2 + b.random() * 0.03], [px, r * 0.9 + row * r * 1.72, l / 2 + b.random() * 0.03], r);
    }
  }));
};
const crate = (b: Builder, x: number, y: number, z: number, s: number, yaw: number, fill?: string): void => {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#8d6a4c', { vary: 0.06, snow: 0.3 }).box(0.15, 0.1, 0.12, { bevel: 0.006 });
    for (const q of [0.022, 0.066]) b.use('#b58d62', { vary: 0.06, snow: 0.3 }).move(0, q, 0, () => b.box(0.158, 0.026, 0.128, { bevel: 0 }));
    if (fill) for (let k = 0; k < 6; k++) b.use(fill, { vary: 0.12, snow: 0.2 }).move(-0.045 + (k % 3) * 0.045, 0.105, -0.026 + Math.floor(k / 3) * 0.052, () => b.ball(0.028, 0.024, 0.028, { detail: 0 }));
  })));
};
/** Les cintres d'un chantier : des arcs de bois clair que les blocs viendront habiller. */
const centring = (b: Builder, d: Dome, n: number, from = 0.3): void => {
  const inner = shell(d, -0.045);
  for (let k = 0; k < n; k++) b.use(k % 2 ? WOOD : WOOD_PALE, { vary: 0.08, snow: 0.3 }).tube(Array.from({ length: 6 }, (_, q) => inner((k + 0.5) / n, from * 0.3 + (q / 5) * (1 - from * 0.3))), 0.0135, 4);
  b.use('#b98f58', { vary: 0.05 });
  for (const v of [0.66, 0.99]) b.tube(Array.from({ length: 17 }, (_, k) => inner(k / 16, v)), 0.013, 4);
};
/** Une étoffe nouée autour d'un dôme : un lé sur deux au joueur, taillée en pointes. */
const sash = (b: Builder, d: Dome, v0: number, v1: number, n: number, lift = 0.03, point = 0.07): void => {
  const on = shell(d, lift);
  for (let i = 0; i < n; i++) {
    const [a, m, c] = [i / n, (i + 0.5) / n, (i + 1) / n];
    b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0.02, snow: 0.4 }).face([on(a, v0), on(c, v0), on(c, v1), on(a, v1)]);
    b.face([on(a, v0), on(m, v0 - point), on(c, v0)]);
  }
  b.use(ROPE, { snow: 0.3 }).tube(Array.from({ length: 25 }, (_, k) => on(k / 24, v1)), 0.013, 4);
};

// -------------------------------------------------------------- foyer

const hearth = (stage: Stage): MeshData => {
  const b = new Builder(5001);
  const d: Dome = { x: -0.08, z: -0.2, rx: 0.55, rz: 0.47, low: 0.02, high: 0.82, rows: 7, open: 0.42, bulge: 1.5 };
  soil(b, 0.7, 1, { stones: 10, flags: stage === 2 ? 4 : 0 });
  const door = (u: number, k: number): boolean => away(u, 0) < 0.062 && k < 4;
  const rear: ReadonlyArray<readonly [number, number, number, number]> = [[0.47, -0.36, 0.72, 0.068], [0.37, -0.5, 0.96, 0.07], [0.55, -0.23, 0.44, 0.062], [0.25, -0.61, 0.6, 0.06], [-0.54, -0.38, 0.84, 0.066], [-0.44, -0.51, 0.56, 0.062], [-0.62, -0.25, 0.46, 0.056]];
  // La source chaude : une margelle, l'eau claire, le soufre au bord.
  const spring = (full: boolean): void => void b.move(-0.41, 0, 0.36, () => {
    for (let k = 0; k < 11; k++) b.turn((k / 11) * TAU, () => b.use(k % 3 === 1 ? pick(b, SCORIA) : mix(pick(b, BASALT), EDGE, 0.12), { vary: 0.06, snow: 0.2 }).move(0, -0.08, 0.142, () => b.box(0.084, 0.155 + b.random() * 0.02, 0.066, { bevel: 0.012 })));
    if (!full) return;
    b.use('#2f9fa6', { glow: 1, vary: 0, snow: 0 }).move(0, 0.052, 0, () => b.lathe([[0.125, 0], [0.085, 0.003]], 14));
    b.use('#6fdccf', { glow: 1, vary: 0, snow: 0 }).move(0, 0.055, 0, () => b.lathe([[0.086, 0], [0, 0.002]], 14, { rough: 0.06 }));
    for (let k = 0; k < 6; k++) b.use('#e9fff6', { glow: 1, vary: 0, snow: 0 }).move(Math.sin(k * 2.4) * 0.018 * k, 0.057, Math.cos(k * 2.4) * 0.018 * k, () => b.ball(0.013, 0.01, 0.013, { detail: 0 }));
    for (let k = 0; k < 7; k++) b.use(SULPHUR, { vary: 0.1, snow: 0 }).move(Math.sin(k * 0.9 + 1) * 0.113, 0.055, Math.cos(k * 0.9 + 1) * 0.113, () => b.ball(0.02, 0.012, 0.016, { detail: 0 }));
  });
  if (stage === 0) {
    dome(b, d, { to: 1, skip: door });
    pegs(b, ring(-0.05, -0.12, 0.62, 0.55), 11);
    spring(false);
    cubes(b, 0.42, 0.34, 9, 1.05);
    billets(b, 0.02, 0.5, 0.25, 5, 0.32);
    for (const [x, z, h, r] of rear.slice(0, 3)) column(b, x, z, h * 0.3, r);
    heap(b, -0.12, -0.14, 0.13, 9, 0.04, [PUMICE, '#b5a899']);
    return b.build();
  }
  if (stage === 1) {
    dome(b, d, { width: 0.14, to: 4, skip: (u, k) => door(u, k) || (k === 3 && away(u, 0.62) < 0.3) });
    centring(b, d, 10);
    b.move(d.x, 0, d.z + d.rz - 0.03, () => portal(b, 0.23, 0.36, 0.1, { warm: false }));
    spring(false);
    for (const [x, z, h, r] of rear.slice(0, 5)) column(b, x, z, h * 0.7, r, { drums: 2 });
    scaffold(b, 0.4, 0.2, 0.85, 0.34, 0.5);
    ladder(b, [-0.24, 0, 0.42], [-0.2, 0.74, 0.02]);
    cubes(b, 0.1, 0.52, 3, 0.95, -0.1);
    pennon(b, [d.x, 0.82, d.z], 0.36, 0.012, 0.22);
    return b.build();
  }
  for (const [x, z, h, r] of rear) column(b, x, z, h, r);
  dome(b, d, { skip: door, paint: (k, i) => (k === 0 && i % 4 === 1 ? 3 : 0) });
  sash(b, d, 0.76, 0.93, 16, 0.045, 0.09);
  // La coupole ouverte : un œil de braise, six colonnes courtes, une calotte de blocs rouges et noirs.
  const lip = d.rz * d.open;
  b.move(d.x, 0, d.z, () => {
    b.use('#5a2015', { glow: 2, vary: 0, snow: 0 }).move(0, 0.825, 0, () => b.lathe([[lip * 1.1, 0], [0, 0.004]], 14));
    b.use(LAVA, { glow: 2, vary: 0, snow: 0 }).move(0, 0.83, 0, () => b.lathe([[lip * 0.78, 0], [0, 0.004]], 12, { rough: 0.08 }));
    for (let k = 0; k < 7; k++) b.turn((k / 7) * TAU + 0.45, () => b.move(0, 0, 0.18, () => prism(b, 1.03, 0.032, { from: 0.82, drums: 1 })));
  });
  dome(b, { x: d.x, z: d.z, rx: 0.262, rz: 0.245, low: 1.02, high: 1.25, rows: 3, open: 0.34 }, { width: 0.115, paint: (k, i) => (k === 0 && i % 2 ? 3 : 0) });
  b.move(d.x, 0, d.z, () => {
    b.use(BASALT[2], { vary: 0.05, snow: 0.3 }).lathe([[0.156, 1.225], [0.142, 1.256], [0.07, 1.287], [0, 1.297]], 9, { smooth: false });
    for (let k = 0; k < 6; k++) shard(b, [Math.sin(k * 1.047) * 0.05, 1.24, Math.cos(k * 1.047) * 0.05], [Math.sin(k * 1.047) * 0.13, 1.42, Math.cos(k * 1.047) * 0.13], 0.026);
  });
  pennon(b, [d.x, 1.26, d.z], 0.56, 0.015, 0.4);
  // L'entrée, le masque au-dessus, deux aiguilles de verre noir.
  b.move(d.x, 0, d.z + d.rz - 0.04, () => {
    portal(b, 0.25, 0.4, 0.13);
    b.move(0.0, 0, 0.115, () => drape(b, 0.22, 0.33, () => team(b)));
    b.move(0, 0.56, 0.1, () => b.pitch(-0.18, () => mask(b, 1.15)));
    for (const s of [-1, 1]) {
      shard(b, [s * 0.245, -0.05, 0.16], [s * 0.225, 0.46, 0.13], 0.05);
      b.use(WHITE, { tint: 1, vary: 0 }).move(s * 0.241, 0.1, 0.156, () => b.size(1, 1, 0.75, () => b.lathe([[0.05, 0], [0.056, 0.006], [0.056, 0.036], [0.05, 0.042]], 8)));
    }
  });
  spring(true);
  // Le totem : trois tambours, une bande peinte, un petit masque.
  b.move(-0.555, 0, 0.12, () => {
    prism(b, 0.44, 0.062, { from: -0.45, drums: 3 });
    for (const y of [0.1, 0.33]) b.use(y < 0.2 ? WHITE : CREAM, { tint: y < 0.2 ? 1 : 0, vary: 0.01 }).move(0, y, 0, () => b.lathe([[0.062, 0], [0.072, 0.006], [0.072, 0.04], [0.062, 0.046]], 8));
    b.move(0, 0.56, 0.02, () => b.turn(0.25, () => mask(b, 0.82)));
  });
  firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.13, 1);
  for (const [x, z, h] of [[0.63, 0.19, 0.07], [0.27, 0.585, 0.08], [0.16, 0.5, 0.06]]) column(b, x, z, h, 0.046);
  jar(b, 0.52, 0.1, 1);
  jar(b, 0.6, 0.0, 0.75, '#a9552f');
  return b.build();
};

// -------------------------------------------------------------- dépôt

const store = (stage: Stage): MeshData => {
  const b = new Builder(5021);
  soil(b, 0.59, 0.8, { stones: 9, flags: stage === 2 ? 3 : 0 });
  const [W, H, front] = [0.43, 0.64, 0.12];
  // Le tunnel : des anneaux qui se resserrent vers le fond.
  const rings: ReadonlyArray<readonly [number, number]> = [[front, 1], [0.0, 0.97], [-0.12, 0.93], [-0.24, 0.86], [-0.35, 0.74], [-0.45, 0.56], [-0.52, 0.32]];
  const at = (a: number, k: number, s = 1): Vec3 => {
    const [z, f] = rings[k];
    const t = a * Math.PI;
    return [-Math.cos(t) * W * f * s, Math.sin(t) ** 0.85 * H * f * s, z];
  };
  const vault = (upto: number, high: number): void => {
    const n = 11;
    for (let k = 0; k < upto; k++) {
      for (let i = 0; i < n; i++) {
        const [a0, a1] = [i / n + 0.006, (i + 1) / n - 0.006];
        if (Math.min(a0, 1 - a1) > high) continue;
        const [z0, z1] = [rings[k][0] - 0.004, rings[k + 1][0] + 0.004];
        const q = [at(a0, k), at(a1, k), at(a1, k), at(a0, k)].map(([x, y], j): Vec3 => { const f = j > 1 ? lerp(1, rings[k + 1][1] / rings[k][1], 0.35) : 1; return [x * f, Math.max(y * f, -0.1), j > 1 ? z1 : z0]; });
        block(b, q, 0.06, pick(b, BASALT));
        // L'envers et la peau de mortier.
        const core = [at(i / n, k, 0.955), at((i + 1) / n, k, 0.955), at((i + 1) / n, k + 1, 0.955), at(i / n, k + 1, 0.955)];
        b.use(JOINT, { vary: 0, snow: 0.2 }).face(core);
        b.use('#4a3a3c', { vary: 0.05, snow: 0 }).face(core.map(([x, y, z]): Vec3 => [x * 0.93, y * 0.93, z]).reverse());
      }
    }
  };
  const mouth = (warm: number): void => void b.move(0, 0, front - 0.03, () => {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [(i / n) * Math.PI + 0.018, ((i + 1) / n) * Math.PI - 0.018];
      if (Math.min(i, n - 1 - i) / n > warm) continue;
      const p = (t: number, f: number): readonly [number, number] => [Math.cos(t) * W * f, Math.sin(t) ** 0.85 * H * f];
      const far = i === 5 ? 1.1 : 1.05 + b.random() * 0.03;
      b.use(i % 2 ? pick(b, SCORIA) : mix(pick(b, BASALT), EDGE, 0.2), { vary: 0.06, snow: 0.3 }).slab([p(t0, 0.84), p(t0, far), p(t1, far), p(t1, 0.84)], 0.13);
    }
  });
  if (stage < 2) {
    if (stage === 0) {
      vault(4, 0.02);
      pegs(b, ring(0, -0.05, 0.52, 0.46), 9, 0.12);
      cubes(b, -0.24, 0.32, 8, 1);
      billets(b, 0.2, 0.33, -0.3, 6, 0.26);
      heap(b, 0.0, -0.2, 0.15, 12, 0.045, [PUMICE, '#b5a899', SCORIA[2]]);
      return b.build();
    }
    vault(5, 0.2);
    mouth(0.2);
    for (let k = 0; k < 6; k++) b.use(k % 2 ? WOOD : WOOD_PALE, { vary: 0.08, snow: 0.3 }).tube(Array.from({ length: 11 }, (_, q) => at(0.03 + (q / 10) * 0.94, k, 0.92)), 0.0145, 5);
    for (const a of [0.3, 0.5, 0.7]) b.use('#b98f58', { vary: 0.05 }).tube(Array.from({ length: 6 }, (_, k) => at(a, k, 0.95)), 0.013, 4);
    scaffold(b, 0.27, 0.27, 0.1, 0.34, 0.4);
    ladder(b, [-0.2, 0, 0.42], [-0.17, 0.66, 0.08]);
    cubes(b, -0.36, 0.26, 6, 0.9, 1);
    cloth(b, pan([0, 0.68, -0.02], [0.17, 0.66, 0.0], [0.17, 0.75, 0.0], [0, 0.78, -0.02]), 3, 1, () => team(b, 0.05));
    pole(b, [0, 0.4, -0.02], [0, 0.8, -0.02], 0.012, CHAR, { around: 5 });
    return b.build();
  }
  vault(6, 1);
  mouth(1);
  // Le fond du tunnel, noir et frais ; des colonnes et des scories l'épaulent dehors.
  b.use('#1c171b', { vary: 0, snow: 0 }).face(Array.from({ length: 10 }, (_, k) => at(1 - k / 9, 3, 0.9)).map(([x, y]): Vec3 => [x, y, -0.2]));
  for (const [x, z, h, r] of [[0.47, -0.12, 0.42, 0.058], [0.44, -0.25, 0.6, 0.06], [0.35, -0.38, 0.34, 0.055], [-0.47, -0.14, 0.3, 0.055], [-0.42, -0.28, 0.5, 0.058], [-0.31, -0.42, 0.28, 0.052], [0.05, -0.54, 0.3, 0.055], [0.17, -0.51, 0.2, 0.05]] as const) column(b, x, z, h, r);
  // Une dalle rouge ferme le bout du tunnel.
  b.use(SCORIA[0], { vary: 0.04, snow: 0.3 }).move(0, 0, -0.495, () => b.slab(Array.from({ length: 8 }, (_, k): readonly [number, number] => { const [x, y] = at(1 - k / 7, 6, 0.97); return [x, y]; }), 0.03));
  // Deux lés de toile à cheval sur la voûte.
  const lay = (z0: number, z1: number, paint: (i: number) => void): void => cloth(b, (u, v) => { const t = lerp(0.14, 0.86, u) * Math.PI; const z = lerp(z0, z1, v); const f = lerp(1, 0.93, (front - z) / 0.24) * 1.045; return [-Math.cos(t) * W * f, Math.sin(t) ** 0.85 * H * f + 0.008, z]; }, 10, 1, (i) => paint(i));
  lay(0.005, -0.075, () => team(b, 0));
  lay(-0.075, -0.115, () => cream(b, 0));
  lay(-0.115, -0.195, () => team(b, 0));
  // L'auvent, à droite de la bouche, sur deux colonnettes.
  for (const x of [0.13, 0.5]) column(b, x, 0.33 - (x > 0.4 ? 0.06 : 0), 0.4, 0.024);
  cloth(b, (u, v) => {
    const t = lerp(0.6, 0.93, u) * Math.PI;
    const p = along([lerp(0.1, 0.53, u), 0.4, lerp(0.36, 0.29, u)], [-Math.cos(t) * W * 1.1, Math.sin(t) ** 0.85 * H * 1.1 + 0.01, 0.165], v);
    return [p[0], p[1] - 0.03 * Math.sin(v * Math.PI), p[2]];
  }, 6, 3, (i) => (i % 2 ? cream(b) : team(b)));
  b.move(-0.19, 0.55, 0.168, () => hanging(b, 0.13, 0.17));
  // Au frais : jarres et caisses de part et d'autre de l'allée.
  for (const [x, z, s, c] of [[-0.27, 0.1, 1.25, CLAY], [-0.28, -0.04, 1.2, '#b5602f'], [-0.13, -0.08, 1, '#d08a52'], [0.29, 0.06, 1.2, '#d08a52'], [0.17, -0.02, 1.05, CLAY]] as const) jar(b, x, z, s, c, 0.03);
  crate(b, 0.02, 0.03, -0.1, 1.05, 0.1, '#e8c98a');
  // Devant : colonnes couchées, blocs, paniers, éclats de verre noir.
  billets(b, -0.36, 0.25, 0.3, 5, 0.24, 0.036);
  crate(b, 0.33, 0.03, 0.2, 1.1, 0.35, '#d8763a');
  crate(b, 0.21, 0.03, 0.27, 0.9, -0.2, '#8fbf45');
  basket(b, -0.09, 0.4, 1.15, '#d8344a');
  basket(b, 0.07, 0.47, 1, '#f0a53a');
  jar(b, 0.02, 0.29, 0.95, '#c8703f', 0.03);
  jar(b, -0.18, 0.5, 0.8, '#a9552f', 0.03);
  heap(b, 0.262, 0.408, 0.1, 9, 0.038, [PUMICE, '#b5a899', SCORIA[2]]);
  return b.build();
};

// ------------------------------------------------------------ atelier

/** Un mur de blocs le long d'un tracé, vu des deux côtés. */
const wall = (b: Builder, plan: Plan, u0: number, u1: number, rows: number, dh: number, width: number, tall: (u: number) => number = () => rows, thick = 0.075): void => {
  const p = (u: number, s: number, y: number): Vec3 => {
    const [x, z] = plan(u);
    const [x1, z1] = plan(u + 0.005);
    const l = Math.hypot(x1 - x, z1 - z);
    return [x - ((z1 - z) / l) * s, y, z + ((x1 - x) / l) * s];
  };
  let far = 0;
  for (let k = 0; k < 20; k++) far += size(sub(p(lerp(u0, u1, (k + 1) / 20), 0, 0), p(lerp(u0, u1, k / 20), 0, 0)));
  const n = Math.round(far / width);
  const g = (0.006 / far) * (u1 - u0);
  for (let i = 0; i < n * 2; i++) {
    const [a, c] = [lerp(u0, u1, i / (n * 2)), lerp(u0, u1, (i + 1) / (n * 2))];
    const h = Math.min(rows, Math.floor(tall((a + c) / 2))) * dh - 0.012;
    const s = thick / 2 - 0.018;
    b.use(JOINT, { vary: 0, snow: 0.2 }).face([p(a, -s, -0.1), p(c, -s, -0.1), p(c, -s, h), p(a, -s, h)]).face([p(c, s, -0.1), p(a, s, -0.1), p(a, s, h), p(c, s, h)]);
  }
  for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
    const [a, c] = [lerp(u0, u1, (i + (k % 2) * 0.5) / n) + g, lerp(u0, u1, Math.min(1, (i + 1 + (k % 2) * 0.5) / n)) - g];
    if (c <= a || tall((a + c) / 2) < k + 1) continue;
    const [lo, hi, s] = [k ? k * dh + 0.004 : -0.1, (k + 1) * dh - 0.004, thick / 2];
    const tone = pick(b, k % 3 === 2 ? [...BASALT, SCORIA[0]] : BASALT);
    block(b, [p(a, -s, lo), p(c, -s, lo), p(c, -s, hi), p(a, -s, hi)], thick - 0.013, tone);
    block(b, [p(c, s, lo), p(a, s, lo), p(a, s, hi), p(c, s, hi)], 0.02, tone);
  }
};

const workshop = (stage: Stage): MeshData => {
  const b = new Builder(5041);
  soil(b, 0.69, 0.4, { stones: 10, flags: stage === 2 ? 4 : 0 });
  const plan = ring(0, -0.1, 0.5, 0.4);
  const tall = (u: number): number => 2.2 + 3.2 * (1 - away(u, 0.5) / 0.26);
  const props: ReadonlyArray<readonly [number, number, number, number]> = [[-0.5, -0.16, 0.6, 0.05], [-0.31, -0.45, 0.7, 0.055], [0.02, -0.54, 0.9, 0.062], [0.34, -0.44, 0.7, 0.055], [0.51, -0.14, 0.62, 0.05]];
  /** Le rognon : un gros bloc de verre noir, une face fendue de frais. */
  const nodule = (x: number, z: number, r: number): void => void b.move(x, 0, z, () => {
    for (let k = 0; k < 7; k++) rock(b, Math.sin(k * 0.9) * r * 0.95, 0.03, Math.cos(k * 0.9) * r * 0.95, 0.04, k % 2 ? PUMICE : '#b5a899');
    nugget(b, 0, r * 0.86, 0, r);
  });
  if (stage < 2) {
    if (stage === 0) {
      wall(b, plan, 0.24, 0.76, 1, 0.075, 0.12);
      pegs(b, ring(0, -0.08, 0.59, 0.5), 10, 0.1);
      nodule(-0.28, 0.36, 0.12);
      billets(b, 0.3, 0.32, 0.4, 6, 0.32);
      cubes(b, 0.02, -0.14, 9, 1, 0.1);
      return b.build();
    }
    wall(b, plan, 0.24, 0.76, 3, 0.082, 0.12, () => 3);
    for (const [x, z, h, r] of props) column(b, x, z, h * (x > 0.3 ? 0.6 : 1), r);
    nodule(-0.3, 0.36, 0.14);
    // Les cintres de l'auvent, encore nus.
    for (const x of [-0.3, 0, 0.3]) b.use(x ? WOOD_PALE : WOOD, { vary: 0.06, snow: 0.3 }).tube(Array.from({ length: 6 }, (_, k) => [x * lerp(1, 1.05, k / 5), lerp(0.84 - Math.abs(x) * 0.3, 0.55, k / 5) + Math.sin((k / 5) * Math.PI) * 0.05, lerp(-0.47 + Math.abs(x) * 0.15, 0.14, k / 5)] as Vec3), 0.0145, 5);
    for (const x of [-0.32, 0.32]) pole(b, [x, -0.2, 0.14], [x, 0.58, 0.14], 0.016, WOOD_PALE, { around: 5 });
    pole(b, [-0.38, 0.55, 0.14], [0.38, 0.55, 0.14], 0.014, WOOD, { around: 5, both: true });
    scaffold(b, 0.36, -0.28, 0.9, 0.32, 0.5);
    ladder(b, [0.08, 0, 0.36], [0.06, 0.62, 0.16]);
    cubes(b, 0.38, 0.32, 8, 0.95, 0.4);
    cloth(b, pan([0.02, 0.92, -0.54], [0.19, 0.9, -0.52], [0.19, 1.0, -0.52], [0.02, 1.02, -0.54]), 3, 1, () => team(b, 0.05));
    pole(b, [0.02, 0.85, -0.54], [0.02, 1.05, -0.54], 0.012, CHAR, { around: 5 });
    return b.build();
  }
  wall(b, plan, 0.24, 0.76, 5, 0.082, 0.12, tall);
  for (const [x, z, h, r] of props) column(b, x, z, h, r);
  // L'auvent de peaux rouges, tendu des colonnes du fond vers deux mâts d'os.
  const hide: Spot = (u, v) => {
    const x = (u - 0.5) * lerp(0.92, 0.98, v);
    const peak = 0.9 - 0.42 * Math.abs(u - 0.5) ** 1.3;
    return [x, lerp(0.53 + 0.05 * Math.cos((u - 0.5) * TAU), peak, v) - 0.05 * Math.sin(v * Math.PI), lerp(0.13 + 0.05 * Math.cos((u - 0.5) * Math.PI * 2), -0.52 + 0.75 * (u - 0.5) ** 2, v)];
  };
  cloth(b, hide, 9, 4, (i, j) => (i === 2 || i === 6 ? team(b) : i === 1 || i === 7 ? cream(b) : b.use(OXBLOOD[(i + j) % 3], { vary: 0.03, snow: 0.3, sway: 0.006 })));
  b.use(ROPE, { snow: 0.2 });
  for (const v of [0, 1]) b.tube(Array.from({ length: 10 }, (_, k) => { const p = hide(k / 9, v); return [p[0], p[1] + 0.006, p[2]] as Vec3; }), 0.011, 4);
  for (const s of [-1, 1]) {
    const p = hide(0.5 + s * 0.42, 0);
    bones(b, [[p[0] + s * 0.05, -0.1, p[2] + 0.06], [p[0] + s * 0.03, 0.3, p[2] + 0.03], [p[0], p[1] + 0.05, p[2]]], [0.026, 0.021, 0.018], 6);
  }
  // L'enseigne : un biface de géant sur la colonne du milieu.
  b.move(0.02, 0.9, -0.54, () => b.turn(0.2, () => {
    b.use(ROPE, { vary: 0.05 }).lathe([[0.05, 0], [0.056, 0.02], [0.044, 0.05]], 7);
    b.move(0, 0.02, 0, () => { lame(b, 0.44, 0.27); b.move(0, 0, -0.004, () => b.turn(Math.PI, () => lame(b, 0.44, 0.27))); });
  }));
  nodule(-0.3, 0.33, 0.175);
  // Les claies : une natte claire, les lames alignées par taille.
  const rack = (x: number, z: number, yaw: number, s: number): void => void b.move(x, 0, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    for (const q of [-1, 1]) {
      bones(b, [[q * 0.2, -0.05, 0.1], [q * 0.2, 0.36, -0.08]], 0.014 as unknown as number[], 5);
      bones(b, [[q * 0.2, -0.05, -0.16], [q * 0.2, 0.33, -0.07]], 0.011 as unknown as number[], 5);
    }
    b.move(0, 0.05, 0.085, () => b.pitch(-0.415, () => {
      for (let k = 0; k < 6; k++) b.use(k % 2 ? '#e0c08c' : '#cda671', { vary: 0.06, snow: 0.2 }).move(0, 0.02 + k * 0.053, 0, () => b.box(0.42, 0.045, 0.012, { bevel: 0 }));
      for (let r = 0; r < 2; r++) for (let k = 0; k < 5; k++) b.move(-0.155 + k * 0.077, 0.03 + r * 0.158, 0.01, () => lame(b, 0.135 - r * 0.02 + (k % 2) * 0.012, 0.05));
    }));
  })));
  rack(0.43, 0.24, 0.35, 1);
  rack(0.13, -0.24, 0, 0.92);
  // L'établi : une dalle chauffée par une faille, l'ouvrage en cours.
  fissure(b, [[-0.36, -0.2], [-0.27, -0.1], [-0.2, -0.05], [-0.1, 0.02], [-0.03, 0.1]], 0.055);
  for (const [x, z] of [[-0.29, 0.0], [-0.1, -0.12]] as const) column(b, x, z, 0.13, 0.045);
  b.use(BASALT[2], { vary: 0.03, snow: 0.2 }).move(-0.19, 0.14, -0.06, () => b.turn(0.55, () => b.box(0.34, 0.04, 0.17, { bevel: 0.012 })));
  for (const [x, z, a] of [[-0.27, -0.03, 0.4], [-0.18, -0.07, 1.1], [-0.1, -0.11, 2.2]]) b.move(x, 0.186, z, () => b.turn(a, () => b.pitch(-Math.PI / 2, () => lame(b, 0.1, 0.045))));
  // Les éclats, la pierre où s'asseoir, un panier de lames.
  for (let k = 0; k < 20; k++) {
    const a = k * 2.4;
    const f = 0.13 + b.random() * 0.17;
    const [x, z] = [-0.12 + Math.sin(a) * f * 1.25, 0.42 + Math.cos(a) * f * 0.8];
    if (Math.hypot(x, z) < 0.64) b.move(x, 0.036, z, () => b.turn(a, () => b.pitch(-1.25, () => lame(b, 0.05 + b.random() * 0.035, 0.035))));
  }
  column(b, 0.06, 0.4, 0.1, 0.062);
  basket(b, 0.22, 0.52, 1.05, '#3b3149');
  for (const [x, z, r] of [[0.6, 0.0, 0.05], [0.63, 0.08, 0.036], [0.55, 0.06, 0.03]]) nugget(b, x, r + 0.01, z, r);
  return b.build();
};

// ----------------------------------------------------------- fonderie

const smelter = (stage: Stage): MeshData => {
  const b = new Builder(5051);
  const ORE = ['#9a6f58', '#d8763a', '#8d7468', '#f0a45c'] as const;
  const kiln: Dome = { x: -0.1, z: -0.13, rx: 0.33, rz: 0.32, low: 0.02, high: 0.88, rows: 8, open: 0.46 };
  const crack: Spots = [[0.62, 0.09], [0.55, 0.03], [0.45, 0.03], [0.36, -0.04], [0.27, -0.06], [0.17, -0.12]];
  const props: ReadonlyArray<readonly [number, number, number, number]> = [[-0.42, -0.3, 0.62, 0.06], [-0.3, -0.43, 0.84, 0.062], [-0.14, -0.51, 0.5, 0.058], [0.09, -0.47, 0.7, 0.06], [-0.48, -0.15, 0.36, 0.055]];
  soil(b, 0.66, 2, { stones: 10, flags: stage === 2 ? 3 : 0 });
  const door = (u: number, k: number): boolean => away(u, 0) < 0.085 && k < 3;
  if (stage < 2) {
    // La faille d'abord : c'est elle qui choisit la place du four.
    fissure(b, stage ? crack : [...crack.slice(0, 5), [0.1, -0.12], [-0.06, -0.08], [-0.1, 0.1], [-0.03, 0.26]], 0.1);
    dome(b, kiln, { to: stage ? 4 : 1, core: stage > 0, skip: door });
    if (stage === 0) {
      pegs(b, ring(kiln.x, kiln.z, 0.46, 0.44), 8);
      cubes(b, 0.38, 0.2, 9, 1, 0.5);
      heap(b, -0.4, 0.33, 0.12, 9, 0.042, [SCORIA[0], SCORIA[2], '#c98a5c']);
      billets(b, 0.12, 0.47, 0.2, 4, 0.26);
      for (const [x, z, h, r] of props.slice(0, 3)) column(b, x, z, h * 0.25, r);
      return b.build();
    }
    centring(b, kiln, 8);
    b.move(kiln.x, 0, kiln.z + kiln.rz - 0.04, () => portal(b, 0.23, 0.24, 0.09));
    for (const [x, z, h, r] of props) column(b, x, z, h * 0.6, r);
    scaffold(b, 0.26, 0.12, 1.0, 0.32, 0.46);
    ladder(b, [-0.34, 0, 0.36], [-0.28, 0.74, 0.02]);
    cubes(b, 0.36, 0.36, 5, 0.95, 0.4);
    heap(b, -0.46, 0.22, 0.1, 8, 0.04, ORE);
    cloth(b, pan([-0.3, 0.84, -0.43], [-0.13, 0.82, -0.41], [-0.13, 0.91, -0.41], [-0.3, 0.94, -0.43]), 3, 1, () => team(b, 0.05));
    pole(b, [-0.3, 0.45, -0.43], [-0.3, 0.97, -0.43], 0.012, CHAR, { around: 5 });
    return b.build();
  }
  for (const [x, z, h, r] of props) column(b, x, z, h, r);
  fissure(b, crack, 0.13);
  // Le four : des rangs noirs, un rang de terre rouge au pied, une ceinture peinte.
  dome(b, kiln, { width: 0.118, skip: door, paint: (k, i) => (k === 5 ? (i % 2 ? 2 : 1) : k === 3 && i % 3 === 0 ? 3 : 0) });
  b.move(kiln.x, 0, kiln.z, () => {
    // Le col noirci, la gueule du haut pleine de métal.
    b.use('#3a2c2b', { vary: 0.03, snow: 0 }).lathe([[0.165, 0.86], [0.15, 0.97], [0.158, 1.0], [0.12, 1.0], [0.115, 0.93]], 12, { rough: 0.03 });
    b.use(LAVA, { glow: 2, snow: 0, vary: 0 }).move(0, 0.95, 0, () => b.lathe([[0.122, 0], [0, 0.012]], 12));
    b.use(MOLTEN, { glow: 2, snow: 0, vary: 0 }).move(0, 0.958, 0, () => b.lathe([[0.07, 0], [0, 0.01]], 9, { rough: 0.12 }));
    for (let k = 0; k < 4; k++) b.use('#2b2224', { snow: 0 }).move(Math.cos(k * 1.7) * 0.075, 0.962, Math.sin(k * 1.7) * 0.075, () => b.ball(0.026, 0.014, 0.022, { detail: 0 }));
    // La chaleur suinte entre les blocs.
    for (const [a, y] of [[0.85, 0.24], [1.5, 0.13], [-0.8, 0.13], [-1.15, 0.24], [0.62, 0.35]]) b.use(LAVA, { glow: 2, snow: 0, vary: 0 }).turn(a, () => b.move(0, y, 0.329 - y * 0.05, () => b.box(0.075, 0.011, 0.02, { bevel: 0, middle: true })));
    b.move(0, 0, kiln.rz - 0.04, () => {
      portal(b, 0.25, 0.27, 0.11, { thick: 0.08, sill: false });
      for (let k = 0; k < 11; k++) b.use(k % 4 === 2 ? '#3a2420' : k % 3 ? LAVA : MOLTEN, { glow: k % 4 === 2 ? 0 : 2, snow: 0 }).move(-0.08 + (k % 6) * 0.032, 0.035 + (k > 5 ? 0.03 : 0), 0.1 - (k > 5 ? 0.012 : 0), () => b.ball(0.025, 0.02, 0.022, { detail: 0 }));
    });
  });
  // La coulée ressort dans une rigole et se divise vers les moules.
  fissure(b, [[-0.1, 0.27], [-0.09, 0.34], [-0.03, 0.4], [0.04, 0.45], [0.1, 0.53]], 0.085, { y: 0.05, ends: [1.2, 0.8] });
  b.move(0.13, 0, 0.55, () => b.turn(0.5, () => {
    b.use(BASALT[2], { vary: 0.05, snow: 0.2 }).box(0.19, 0.065, 0.12, { bevel: 0.014 });
    for (const x of [-0.045, 0.045]) b.use(MOLTEN, { glow: 2, snow: 0, vary: 0 }).move(x, 0.0665, 0, () => b.box(0.05, 0.005, 0.075, { bevel: 0 }));
  }));
  // Le creuset, porté par trois colonnes au-dessus de la faille.
  b.move(0.43, 0, -0.0, () => {
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.2; column(b, Math.sin(a) * 0.13, Math.cos(a) * 0.13, 0.26 + (k === 1 ? 0.06 : 0), 0.042); }
    b.use('#a5553a', { vary: 0.03, snow: 0.1 }).move(0, 0.2, 0, () => b.lathe([[0.04, 0], [0.105, 0.05], [0.13, 0.13], [0.14, 0.175], [0.115, 0.178], [0.105, 0.14]], 12));
    b.use('#4c302a', { snow: 0 }).move(0, 0.3, 0, () => b.lathe([[0.125, 0], [0.14, 0.012], [0.137, 0.03]], 12));
    b.use(LAVA, { glow: 2, snow: 0, vary: 0 }).move(0, 0.36, 0, () => b.lathe([[0.115, 0], [0, 0.004]], 12));
    b.use(MOLTEN, { glow: 2, snow: 0, vary: 0 }).move(0, 0.365, 0, () => b.lathe([[0.072, 0], [0, 0.004]], 10, { rough: 0.1 }));
  });
  // La toile du joueur, au fond, abrite les outils ; devant, les lingots.
  for (const [x, z, h] of [[0.59, -0.16, 0.42], [0.5, -0.38, 0.575], [0.26, -0.44, 0.58], [0.28, -0.17, 0.42]] as const) column(b, x, z, h, 0.034);
  cloth(b, pan([0.25, 0.45, -0.12], [0.64, 0.45, -0.11], [0.54, 0.65, -0.42], [0.22, 0.65, -0.47], 0.035), 5, 4, (i) => (i % 2 ? cream(b) : team(b)));
  jar(b, 0.42, -0.32, 1.05, CLAY, 0.03);
  crate(b, 0.36, 0.03, -0.22, 0.9, 0.7, '#d9824a');
  for (let k = 0; k < 6; k++) b.use('#d9824a', { vary: 0.07, snow: 0.2 }).move(0.33 + (k % 3) * 0.062 + (k > 2 ? 0.03 : 0), k > 2 ? 0.062 : 0.03, 0.33 - (k % 3) * 0.02, () => b.turn(0.3, () => b.box(0.05, 0.03, 0.11, { bevel: 0.008, taper: 0.75 })));
  heap(b, -0.45, 0.24, 0.14, 18, 0.044, ORE);
  basket(b, -0.29, 0.44, 1.05, '#d8763a');
  jar(b, 0.3, 0.5, 0.8, '#a9552f', 0.03);
  // La louche du fondeur, appuyée au four.
  bones(b, [[-0.52, 0.05, -0.02], [-0.42, 0.44, -0.06]], [0.013, 0.011], 5);
  b.use('#a5553a', { vary: 0.04, snow: 0.2 }).move(-0.53, 0.012, -0.015, () => b.lathe([[0.026, 0], [0.05, 0.026], [0.054, 0.056], [0.042, 0.055], [0.03, 0.03], [0, 0.026]], 9));
  return b.build();
};

// ----------------------------------------------- camp de chasseurs

/** Une tente de peaux sombres, serrée autour d'un faisceau de colonnes qui dépasse au sommet. */
interface Tent { x: number; z: number; r: number; h: number; n: number }
const flank = (t: Tent): Spot => (u, v) => [t.x + Math.sin(u * TAU) * t.r * (1 - v * 0.86) * (1 - 0.13 * Math.sin(v * Math.PI)), t.h * v, t.z + Math.cos(u * TAU) * t.r * (1 - v * 0.86) * (1 - 0.13 * Math.sin(v * Math.PI))];
const tent = (b: Builder, t: Tent, o: { open?: number } = {}): void => {
  const { open = 1 } = o;
  const skin = flank(t);
  const rows = [0, 0.17, 0.42, 0.7, 0.84, 1];
  const sag = (u: number, v: number, half: boolean): Vec3 => { const p = skin(u, v); const k = half ? 1 - 0.07 * (1 - v) : 1; return [t.x + (p[0] - t.x) * k, p[1], t.z + (p[2] - t.z) * k]; };
  for (let i = 0; i < t.n; i++) for (let j = 0; j < rows.length - 1; j++) for (const h of [0, 0.5]) {
    if ((i < open || i >= t.n - open) && j < 2) continue;
    const quad = [sag((i + h) / t.n, rows[j], h > 0), sag((i + h + 0.5) / t.n, rows[j], h === 0), sag((i + h + 0.5) / t.n, rows[j + 1], h === 0), sag((i + h) / t.n, rows[j + 1], h > 0)];
    if (j === 3 || j === 0) b.use(WHITE, { tint: 1, vary: 0.03, snow: 0.2 });
    else b.use((i + j) % 5 === 1 ? OXBLOOD[i % 3] : PELT[(i * 3 + j) % 4], { vary: 0.04, snow: 0.2 });
    b.face(quad);
    b.use('#3b2a28', { vary: 0.02, snow: 0 }).face(quad.map(([x, y, z]): Vec3 => [t.x + (x - t.x) * 0.975, y - 0.006, t.z + (z - t.z) * 0.975]).reverse());
  }
  b.use('#c9a57c', { snow: 0.2, vary: 0.05 });
  for (let k = 1; k < t.n; k++) b.tube([0.0, 0.35, 0.7, 1].map((v) => { const p = skin(k / t.n, v); return [t.x + (p[0] - t.x) * 1.02, p[1], t.z + (p[2] - t.z) * 1.02] as Vec3; }), 0.007, 4);
  b.use(ROPE).move(t.x, t.h * 0.955, t.z, () => b.lathe([[t.r * 0.165, 0], [t.r * 0.165 + 0.022, 0.012], [t.r * 0.165 + 0.02, 0.035], [t.r * 0.15, 0.045]], 10));
};
const camp = (stage: Stage): MeshData => {
  const b = new Builder(5061);
  soil(b, 0.7, 1.4, { stones: 11, flags: stage === 2 ? 4 : 0 });
  const [big, small]: Tent[] = [{ x: -0.2, z: -0.17, r: 0.39, h: 0.82, n: 10 }, { x: 0.36, z: -0.26, r: 0.27, h: 0.56, n: 8 }];
  const cluster = (t: Tent, f: number): void => { for (let k = 0; k < 3; k++) column(b, t.x + Math.sin(k * 2.094 + 0.4) * t.r * 0.085, t.z + Math.cos(k * 2.094 + 0.4) * t.r * 0.085, t.h * f * (1.14 + k * 0.09), t.r * 0.095); };
  const rocks: ReadonlyArray<readonly [number, number, number, number]> = [[0.09, -0.43, 0.94, 0.066], [0.2, -0.52, 0.62, 0.06], [0.04, -0.56, 0.48, 0.058], [-0.55, -0.34, 0.6, 0.06], [-0.46, -0.46, 0.8, 0.062], [0.62, -0.06, 0.4, 0.054], [0.61, -0.21, 0.26, 0.05]];
  for (const [x, z, h, r] of rocks) column(b, x, z, h * (stage === 0 ? 0.35 : stage === 1 ? 0.8 : 1), r, stage < 2 ? { drums: 2 } : {});
  if (stage === 0) {
    for (const t of [big, small]) {
      for (let k = 0; k < t.n; k++) rock(b, t.x + Math.sin((k + 0.5) / t.n * TAU) * t.r * 0.95, 0.03, t.z + Math.cos((k + 0.5) / t.n * TAU) * t.r * 0.95, 0.04, k % 3 ? pick(b, BASALT) : SCORIA[0]);
      cluster(t, 0.16);
    }
    pegs(b, ring(-0.03, -0.12, 0.56, 0.44), 11);
    billets(b, 0.28, 0.32, 0.4, 7, 0.36);
    for (let k = 0; k < 4; k++) b.use(k === 2 ? OXBLOOD[0] : PELT[k], { vary: 0.03 }).move(-0.32, 0.03 + k * 0.03, 0.4, () => b.turn(k * 0.3, () => b.box(0.26, 0.032, 0.19, { bevel: 0.012 })));
    return b.build();
  }
  for (const t of [big, small]) cluster(t, 1);
  if (stage === 1) {
    // Des arceaux d'os autour des colonnes, les premières peaux cousues.
    for (const t of [big, small]) {
      for (let k = 0; k < t.n; k++) bones(b, [0, 0.4, 1].map((v) => flank(t)((k + 0.5) / t.n, v)), [0.016, 0.014, 0.011], 5);
      b.use(ROPE);
      for (const v of [0.3, 0.62, 0.96]) b.tube(Array.from({ length: 15 }, (_, k) => flank(t)(k / 14, v)), 0.01, 4);
      cloth(b, (u, v) => { const p = flank(t)(0.52 + u * 0.36, v * 0.68); return [t.x + (p[0] - t.x) * 1.04, p[1], t.z + (p[2] - t.z) * 1.04]; }, 5, 3, (i, j) => b.use((i + j) % 4 ? PELT[(i + j) % 3] : OXBLOOD[0], { vary: 0.03, snow: 0.2 }));
    }
    ladder(b, [-0.14, 0, 0.38], [-0.17, 0.72, -0.05]);
    scaffold(b, 0.34, 0.1, 0.2, 0.32, 0.36);
    billets(b, 0.3, 0.42, 0.5, 5, 0.3);
    for (let k = 0; k < 3; k++) b.use(PELT[k], { vary: 0.03 }).move(-0.42, 0.03 + k * 0.03, 0.34, () => b.turn(k * 0.3, () => b.box(0.25, 0.032, 0.18, { bevel: 0.012 })));
    pennon(b, [big.x, 0.9, big.z], 0.36, 0.012, 0.24);
    return b.build();
  }
  tent(b, big);
  tent(b, small);
  // L'entrée de la grande tente, deux pans écartés, la lueur dedans.
  for (const [t, k] of [[big, 1], [small, 0.7]] as const) b.move(t.x, 0, t.z, () => {
    b.use('#6e1f0e', { glow: 2, snow: 0, vary: 0 }).move(0, 0.036, t.r * 0.5, () => b.lathe([[t.r * 0.32, 0], [0, 0.002]], 9));
    for (const s of [-1, 1]) cloth(b, (u, v) => [s * t.r * (0.3 + (s > 0 ? u : 1 - u) * 0.2 - v * 0.14) * 1.04, v * t.h * 0.42 + 0.01, t.r * (0.98 - v * 0.43 - (s > 0 ? u : 1 - u) * 0.12) + Math.sin(u * 5) * 0.012], 2, 3, () => b.use(PELT[2], { vary: 0.03, snow: 0.1 }));
    b.move(0, t.h * 0.47, t.r * 0.68, () => antlers(b, 0.78 * k));
  });
  // Le râtelier : lances et flèches d'obsidienne contre deux colonnes.
  b.move(-0.44, 0, 0.34, () => b.turn(-0.4, () => {
    for (const s of [-1, 1]) column(b, s * 0.17, 0, 0.35 + s * 0.02, 0.032);
    bones(b, [[-0.23, 0.32, 0.03], [0.23, 0.33, 0.03]], [0.015, 0.014], 5);
    for (let k = 0; k < 5; k++) pike(b, [-0.13 + k * 0.065, 0.01, 0.12], [-0.14 + k * 0.07, 0.42 + (k % 2) * 0.05, -0.02]);
    b.move(0.0, 0.17, 0.11, () => b.pitch(-0.3, () => shield(b, 0.085)));
  }));
  // La cible, pendue entre deux colonnes, criblée de flèches.
  b.move(0.45, 0, 0.2, () => b.turn(-0.2, () => {
    for (const s of [-1, 1]) column(b, s * 0.17, -0.02, 0.44 + s * 0.04, 0.034);
    for (const s of [-1, 1]) b.use(ROPE).tube([[s * 0.15, 0.4, 0], [s * 0.1, 0.35, 0.02]], 0.007, 4);
    b.move(0, 0.24, 0.02, () => b.pitch(Math.PI / 2 - 0.12, () => {
      b.use('#a9834f', { vary: 0.03 }).lathe([[0, -0.035], [0.14, -0.03], [0.158, 0], [0.148, 0.03], [0, 0.034]], 13, { rough: 0.02 });
      for (const [r, y, tint] of [[0.136, 0.034, 0], [0.103, 0.038, 1], [0.067, 0.042, 0], [0.034, 0.046, 1]] as const) b.use(tint ? WHITE : CREAM, { tint, vary: 0.01, snow: 0.1 }).lathe([[r, y - 0.004], [r, y], [0, y + 0.001]], 13);
      for (const [x, z] of [[0.02, 0.015], [-0.06, 0.05], [0.07, -0.06]]) {
        b.use('#d8bd92', { vary: 0.06 }).tube([[x, 0.03, z], [x * 1.5, 0.2, z * 1.4 + 0.03]], 0.0065, 4);
        for (const q of [0, 2.1, 4.2]) b.use(CREAM).blade([x * 1.45, 0.17, z * 1.35 + 0.026], [Math.cos(q) * 0.7, 1, Math.sin(q) * 0.7], 0.045, 0.02, [Math.sin(q), 0.2, -Math.cos(q)]);
      }
    }));
  }));
  // Une peau tendue entre deux os, l'évent des veilleurs, des flèches qu'on emmanche.
  b.move(0.2, 0, 0.47, () => b.turn(0.25, () => {
    for (const s of [-1, 1]) bones(b, [[s * 0.13, -0.1, 0], [s * 0.15, 0.16, -0.01], [s * 0.11, 0.34, -0.03]], [0.018, 0.015, 0.01], 5);
    b.use(OXBLOOD[0], { vary: 0.03, snow: 0.1 }).move(0, 0.18, -0.012, () => b.slab([[-0.09, -0.12], [0, -0.09], [0.09, -0.12], [0.11, -0.03], [0.085, 0.04], [0.105, 0.11], [0.03, 0.14], [-0.03, 0.14], [-0.105, 0.11], [-0.085, 0.04], [-0.11, -0.03]], 0.012));
    b.use(ROPE, { vary: 0 });
    for (const s of [-1, 1]) for (const y of [0.09, 0.28]) b.tube([[s * 0.09, y, -0.01], [s * 0.138, y + 0.01, -0.012]], 0.005, 3);
  }));
  vent(b, -0.13, 0.46, 0.075);
  column(b, 0.0, 0.58, 0.08, 0.044);
  column(b, -0.26, 0.6, 0.07, 0.042);
  for (const [x, z, r] of [[0.55, 0.0, 0.045], [0.6, 0.06, 0.032]]) nugget(b, x, r + 0.01, z, r);
  return b.build();
};

// ----------------------------------------------------------- caserne

const barracks = (stage: Stage): MeshData => {
  const b = new Builder(5071);
  const yard = (u: number): readonly [number, number] => { const a = u * TAU; const r = 0.815 + 0.02 * Math.sin(a * 3 + 1); return [Math.sin(a) * r, Math.cos(a) * r]; };
  soil(b, 0.875, 1, { stones: 9 });
  const hall: Dome = { x: -0.01, z: -0.38, rx: 0.51, rz: 0.31, low: 0.02, high: 0.58, rows: 6, open: 0.36, bulge: 1.7 };
  const door = (u: number, k: number): boolean => away(u, 0) < 0.055 && k < 3;
  /** L'enceinte : des colonnes serrées, jamais deux de même hauteur, hautes au fond et basses devant. */
  const fence = (u0: number, u1: number, f: number, spikes: boolean): void => {
    const n = Math.round((u1 - u0) / 0.0182);
    for (let k = 0; k <= n; k++) {
      const u = lerp(u0, u1, k / n);
      const [x, z] = yard(u);
      const far = Math.min(1, away(u, 0) / 0.4);
      const h = (0.2 + 0.2 * far + (Math.sin(k * 2.3) * 0.5 + Math.sin(k * 0.9 + 1) * 0.5) * 0.085) * f;
      const jut = 1 + (b.random() - 0.5) * 0.04;
      column(b, x * jut, z * jut, h, 0.044 + b.random() * 0.007, { drums: k % 3 ? 1 : 2 });
      if (spikes && k % 5 % 3 === 0) shard(b, [x * 1.01, h - 0.02, z * 1.01], [x * (1.045 + b.random() * 0.03), h + 0.15 + b.random() * 0.08, z * (1.045 + b.random() * 0.03)], 0.027);
    }
  };
  if (stage === 0) {
    dome(b, hall, { to: 1, skip: door });
    fence(0.62, 0.86, 0.28, false);
    pegs(b, (u) => yard(0.06 + u * 0.55).map((q) => q * 0.97) as unknown as [number, number], 9, 0);
    billets(b, 0.36, 0.2, 0.9, 9, 0.38, 0.044);
    billets(b, -0.26, 0.36, 0.2, 6, 0.34, 0.044);
    cubes(b, 0.3, 0.55, 8, 1, 0.3);
    heap(b, 0, -0.38, 0.14, 9, 0.042, [PUMICE, '#b5a899']);
    return b.build();
  }
  if (stage === 1) {
    dome(b, hall, { width: 0.15, to: 3, skip: door });
    centring(b, hall, 9);
    b.move(hall.x, 0, hall.z + hall.rz - 0.03, () => portal(b, 0.23, 0.27, 0.09, { warm: false }));
    fence(0.64, 0.9, 0.8, false);
    pegs(b, (u) => yard(0.1 + u * 0.24).map((q) => q * 0.97) as unknown as [number, number], 5, 0);
    scaffold(b, 0.32, -0.02, 0.1, 0.42, 0.36);
    ladder(b, [-0.3, 0, 0.1], [-0.26, 0.56, -0.22]);
    billets(b, 0.4, 0.34, 0.7, 5, 0.32, 0.046);
    cubes(b, -0.18, 0.46, 5, 1, -0.2);
    pennon(b, [hall.x, 0.56, hall.z], 0.36, 0.013, 0.26);
    return b.build();
  }
  dome(b, hall, { width: 0.14, skip: door, paint: (k, i) => (k === 0 && i % 5 === 2 ? 3 : 0) });
  sash(b, hall, 0.74, 0.92, 14, 0.045, 0.11);
  // Le trou à fumée, hérissé de verre noir, et l'étendard.
  b.move(hall.x, 0, hall.z, () => {
    b.use('#6e1f0e', { glow: 2, vary: 0, snow: 0 }).move(0, 0.578, 0, () => b.size(0.5 / 0.3, 1, 1, () => b.lathe([[0.1, 0], [0, 0.004]], 12)));
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU + 0.2; shard(b, [Math.sin(a) * 0.165, 0.55, Math.cos(a) * 0.1], [Math.sin(a) * 0.235, 0.75 + (k % 2) * 0.05, Math.cos(a) * 0.15], 0.03); }
  });
  pennon(b, [hall.x, 0.56, hall.z], 0.56, 0.015, 0.36);
  b.move(hall.x, 0, hall.z + hall.rz - 0.04, () => {
    portal(b, 0.24, 0.29, 0.12);
    for (const s of [-1, 1]) b.move(s * 0.24, 0.17, 0.045, () => b.turn(s * 0.38, () => b.pitch(-0.12, () => shield(b, 0.088))));
    for (const s of [-1, 1]) b.move(s * 0.4, 0.16, -0.075, () => b.turn(s * 0.85, () => b.pitch(-0.12, () => shield(b, 0.082, true))));
  });
  fence(0.052, 0.948, 1, true);
  // La porte : deux fûts plus hauts, une traverse, le grand masque, deux bannières.
  for (const s of [-1, 1]) {
    column(b, s * 0.255, 0.785, 0.62, 0.062);
    column(b, s * 0.345, 0.745, 0.42, 0.052);
    shard(b, [s * 0.255, 0.6, 0.785], [s * 0.29, 0.86, 0.795], 0.042);
    b.move(s * 0.25, 0.5, 0.838, () => hanging(b, 0.11, 0.22));
  }
  beam(b, [-0.34, 0.575, 0.785], [0.34, 0.575, 0.785], 0.04);
  for (const s of [-1, 1]) knot(b, s * 0.25, 0.58, 0.82, 0.03);
  b.move(0, 0.59, 0.82, () => mask(b, 1.05, { stern: true }));
  for (const u of [0.12, 0.19, 0.81, 0.88]) { const [x, z] = yard(u); b.move(x * 1.058, 0.15, z * 1.058, () => b.turn(u * TAU, () => shield(b, 0.082, u === 0.19 || u === 0.81))); }
  // La cour : le mannequin, le râtelier, l'évent.
  b.move(-0.36, 0, 0.28, () => b.turn(0.3, () => {
    column(b, 0, 0, 0.36, 0.03);
    b.use('#a9834f', { vary: 0.04, snow: 0.2 }).move(0, 0.12, 0, () => b.lathe([[0.06, 0], [0.09, 0.05], [0.094, 0.18], [0.055, 0.27], [0, 0.28]], 9, { rough: 0.05 }));
    b.use('#a9834f', { vary: 0.04, snow: 0.2 });
    for (const s of [-1, 1]) b.tube([[s * 0.04, 0.34, 0], [s * 0.19, 0.345, 0]], [0.044, 0.034], 6);
    b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.23, 0, () => b.lathe([[0.096, 0], [0.102, 0.006], [0.094, 0.045], [0.086, 0.05]], 9));
    b.use('#e2c795', { vary: 0.02, snow: 0.2 }).move(0, 0.455, 0, () => b.ball(0.068, 0.072, 0.066));
    b.use(ROPE).move(0, 0.39, 0, () => b.lathe([[0.036, 0], [0.048, 0.008], [0.036, 0.018]], 8));
    b.move(-0.19, 0.33, 0.05, () => shield(b, 0.075, true));
  }));
  b.move(0.44, 0, 0.16, () => b.turn(-0.75, () => {
    for (const s of [-1, 1]) column(b, s * 0.18, 0, 0.33, 0.032);
    bones(b, [[-0.24, 0.31, 0.03], [0.24, 0.31, 0.03]], [0.015, 0.014], 5);
    for (let k = 0; k < 5; k++) pike(b, [-0.13 + k * 0.065, 0.01, 0.14], [-0.14 + k * 0.07, 0.47 + (k % 2) * 0.05, -0.02], 1.15);
  }));
  vent(b, 0.1, 0.38, 0.09);
  column(b, 0.27, 0.44, 0.09, 0.05);
  column(b, -0.06, 0.5, 0.08, 0.046);
  return b.build();
};

// ------------------------------------------------------ tour de guet

const tower = (stage: Stage): MeshData => {
  const b = new Builder(5081);
  const deck = 1.56;
  soil(b, 0.4, 0, { stones: 7 });
  const high = stage === 2 ? deck : stage === 1 ? 0.95 : 0.14;
  // Le cœur : sept colonnes ; autour, douze autres qui montent en tournant : on les gravit comme un escalier.
  const r = 0.072;
  for (let k = 0; k < 7; k++) {
    const a = (k - 1) * (TAU / 6);
    const f = k ? 0.128 : 0;
    column(b, Math.sin(a) * f, Math.cos(a) * f, high * (stage === 2 ? 1 : 0.86 + b.random() * 0.2), r);
  }
  const step = (k: number): Vec3 => { const a = -1.55 + k * (TAU / 12); return [Math.sin(a) * 0.262, 0.1 + ((deck - 0.16) * k) / 12, Math.cos(a) * 0.262]; };
  for (let k = 0; k < 12; k++) {
    const [x, y, z] = step(k);
    if (stage === 0 && k > 7) continue;
    column(b, x, z, stage === 0 ? 0.05 + (k % 3) * 0.03 : Math.min(y, high * 0.92), r * 0.97);
  }
  if (stage === 0) {
    pegs(b, ring(0, 0, 0.38), 8, 0.04);
    billets(b, -0.2, 0.2, 0.8, 4, 0.22, 0.034);
    heap(b, 0.25, 0.2, 0.07, 6, 0.032, [PUMICE, '#b5a899']);
    return b.build();
  }
  if (stage === 1) {
    scaffold(b, 0.02, 0.24, 0.05, 0.36, 0.72);
    ladder(b, [-0.12, 0, 0.36], [-0.1, 0.96, 0.18]);
    billets(b, 0.24, 0.22, -0.6, 3, 0.2, 0.034);
    pennon(b, [0, 0.95, -0.05], 0.3, 0.011, 0.2);
    // Les cintres qui porteront la plate-forme.
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.26; b.use(k % 2 ? WOOD : WOOD_PALE, { vary: 0.08 }).tube([[Math.sin(a) * 0.17, 0.72, Math.cos(a) * 0.17], [Math.sin(a) * 0.25, 1.0, Math.cos(a) * 0.25], [Math.sin(a) * 0.31, 1.1, Math.cos(a) * 0.31]], 0.0125, 5); }
    b.use('#b98f58', { vary: 0.05 }).tube(Array.from({ length: 19 }, (_, k) => [Math.sin((k / 18) * TAU) * 0.3, 1.09, Math.cos((k / 18) * TAU) * 0.3] as Vec3), 0.013, 4);
    return b.build();
  }
  // Une main courante le long des marches, des piquets d'os et un chiffon peint à chaque tour.
  const hold = (k: number): Vec3 => { const [x, y, z] = step(k); return [x * 1.2, y + 0.17, z * 1.2]; };
  for (let k = 1; k < 12; k += 2) { const [x, y, z] = step(k); bones(b, [[x * 1.17, y - 0.02, z * 1.17], hold(k)], [0.012, 0.009], 5); }
  for (let k = 1; k < 11; k += 2) { const [p, q] = [hold(k), hold(k + 2)]; b.use(ROPE, { vary: 0.03 }).tube([p, [(p[0] + q[0]) * 0.53, (p[1] + q[1]) / 2 - 0.02, (p[2] + q[2]) * 0.53], q], 0.0075, 4); }
  // La plate-forme : deux rangs en encorbellement, des dalles claires.
  b.use(BASALT[1], { vary: 0.08, snow: 0.2 }).lathe([[0.17, deck - 0.14], [0.255, deck - 0.05], [0.33, deck - 0.03], [0.335, deck + 0.025]], 12, { smooth: false });
  for (let k = 0; k < 12; k++) {
    const [a0, a1] = [(k / 12) * TAU + 0.02, ((k + 1) / 12) * TAU - 0.02];
    const at = (a: number, f: number): Vec3 => [Math.sin(a) * f, deck + 0.03, Math.cos(a) * f];
    b.use(k % 3 ? mix(BASALT[2], EDGE, 0.35) : SCORIA[2], { vary: 0.07, snow: 0.3 }).face([at(a0, 0.335), at(a1, 0.335), at(a1, 0.13), at(a0, 0.13)]);
  }
  b.use(JOINT, { vary: 0, snow: 0.2 }).lathe([[0.334, deck + 0.02], [0, deck + 0.027]], 12);
  // Le garde-corps : merlons à six pans, peaux peintes entre eux.
  const rail = (k: number, f = 0.298): readonly [number, number] => [Math.sin(((k + 0.5) / 8) * TAU) * f, Math.cos(((k + 0.5) / 8) * TAU) * f];
  for (let k = 0; k < 8; k++) {
    const [[x, z], [x1, z1]] = [rail(k), rail(k + 1)];
    column(b, x, z, deck + 0.24 + (k % 2) * 0.05, 0.036, { from: deck, drums: 1 });
    const side: Spot = (u, v) => { const p = along([x, 0, z], [x1, 0, z1], 0.1 + u * 0.8); const out = 1.05 + 0.05 * Math.sin(u * Math.PI); return [p[0] * out, deck + 0.05 + v * 0.155 - Math.sin(u * Math.PI) * 0.015, p[2] * out]; };
    cloth(b, side, 3, 1, () => (k % 2 ? b.use(CREAM, { vary: 0.03, snow: 0.2 }) : team(b, 0.003)));
    if (k % 2) shard(b, [x, deck + 0.27, z], [x * 1.12, deck + 0.43, z * 1.12], 0.026);
  }
  heap(b, -0.17, 0.12, 0.06, 6, 0.03, [PUMICE, '#b5a899', SCORIA[2]], deck + 0.03);
  bones(b, [[0.3, deck + 0.2, 0.1], [0.37, deck + 0.16, 0.04], [0.375, deck + 0.18, -0.05], [0.33, deck + 0.25, -0.11]], [0.007, 0.015, 0.023, 0.035], 7);
  // Le brasero : une vasque sur un tronçon de colonne, la braise et ses langues de feu.
  b.move(0, deck, 0, () => {
    prism(b, 0.13, 0.07, { from: 0, drums: 1 });
    b.use('#3a3036', { vary: 0.03, snow: 0 }).lathe([[0.06, 0.12], [0.125, 0.18], [0.15, 0.25], [0.158, 0.255], [0.13, 0.255], [0.115, 0.21]], 11, { smooth: false });
    b.use(LAVA, { glow: 2, snow: 0, vary: 0 }).lathe([[0.128, 0.232], [0, 0.25]], 11);
    for (let k = 0; k < 9; k++) b.use(k % 3 === 1 ? '#3a2420' : k % 2 ? LAVA : MOLTEN, { glow: k % 3 === 1 ? 0 : 2, snow: 0 }).move(Math.sin(k * 2.4) * 0.03 * Math.sqrt(k), 0.255, Math.cos(k * 2.4) * 0.03 * Math.sqrt(k), () => b.ball(0.032, 0.026, 0.03, { detail: 0 }));
    for (let k = 0; k < 6; k++) b.use(k % 2 ? MOLTEN : LAVA, { glow: 2, snow: 0, vary: 0.04, sway: 0.03 }).move(Math.sin(k * 1.05) * 0.045, 0.25, Math.cos(k * 1.05) * 0.045, () => b.lathe([[0.03, 0], [0.034, 0.03], [0, 0.13 + (k % 3) * 0.035]], 5));
  });
  // Deux lances appuyées au parapet, une jarre d'eau, des dalles rouges une marche sur deux.
  for (const x of [0.02, 0.09]) pike(b, [x - 0.16, deck + 0.03, -0.12], [x - 0.24, deck + 0.44, -0.2]);
  jar(b, 0.17, -0.13, 0.75, CLAY, deck + 0.03);
  for (let k = 0; k < 11; k += 2) { const [x, y, z] = step(k); b.use(SCORIA[k % 3], { vary: 0.06, snow: 0.2 }).move(x, y, z, () => b.turn(-1.55 + k * (TAU / 12), () => b.box(0.115, 0.022, 0.105, { bevel: 0.007 }))); }
  // L'étendard, sur la colonne du fond, et une longue bannière le long du fût.
  const [mx, mz] = rail(4);
  pennon(b, [mx, deck + 0.05, mz], 0.95, 0.016, 0.4);
  b.move(0.02, deck - 0.12, 0.225, () => hanging(b, 0.17, 0.42));
  return b.build();
};

// ------------------------------------------------------------ marché

/** Un dallage noir, en rangs autour de (x, z), les joints de cendre claire. */
const paving = (b: Builder, x: number, z: number, rows: ReadonlyArray<readonly [number, number, number]>, skip: (u: number, r: number) => boolean = () => false): void => {
  b.use(JOINT, { vary: 0.01, snow: 0.3 }).move(x, 0, z, () => b.lathe([[rows[rows.length - 1][1] * 0.985, 0.012], [rows[rows.length - 1][1] * 0.97, 0.039], [0, 0.041]], 22));
  for (const [r0, r1, n] of rows) {
    const cut = Array.from({ length: n }, (_, i) => (i + r1 * 7 + (b.random() - 0.5) * 0.36) / n);
    for (let i = 0; i < n; i++) {
      const [u0, u1] = [cut[i], cut[(i + 1) % n] + (i === n - 1 ? 1 : 0)];
      if (skip((u0 + u1) / 2, r1)) continue;
      const at = (u: number, r: number, side: number): Vec3 => [x + Math.sin(u * TAU) * r + Math.cos(u * TAU) * side * 0.007, 0.052, z + Math.cos(u * TAU) * r - Math.sin(u * TAU) * side * 0.007];
      const quad = [at(u0, r1 - 0.006, 1), at(u1, r1 - 0.006, -1), at(u1, Math.max(r0 + 0.006, 0.02), -1), at(u0, Math.max(r0 + 0.006, 0.02), 1)];
      block(b, quad, 0.03, b.random() < 0.12 ? SCORIA[0] : mix(pick(b, BASALT), EDGE, 0.08), 0, 0.01);
    }
  }
};
/** Un étal : dalle sur deux tronçons de colonne, quatre colonnettes, une toile rayée à lambrequin. Le chaland est en +z. */
const stall = (b: Builder, x: number, z: number, yaw: number, stage: Stage, goods: () => void): void => void b.move(x, 0, z, () => b.turn(yaw, () => {
  for (const s of [-1, 1]) {
    column(b, s * 0.205, 0.1, stage ? 0.45 : 0.1, 0.023, { drums: 2 });
    column(b, s * 0.195, -0.13, stage ? 0.565 : 0.16, 0.03, { drums: 2 });
    column(b, s * 0.12, -0.005, 0.14, 0.05, { drums: 1 });
  }
  if (stage === 0) return;
  b.use(mix(BASALT[2], EDGE, 0.2), { vary: 0.03, snow: 0.2 }).move(0, 0.145, 0, () => b.box(0.39, 0.036, 0.17, { bevel: 0.012 }));
  const top = pan([-0.25, 0.45, 0.16], [0.25, 0.45, 0.16], [0.235, 0.63, -0.17], [-0.235, 0.63, -0.17], 0.03);
  if (stage === 1) {
    for (const u of [0.06, 0.5, 0.94]) b.use(u === 0.5 ? WOOD : WOOD_PALE, { vary: 0.08, snow: 0.3 }).tube([top(u, 0), top(u, 0.5), top(u, 1)], 0.0125, 5);
    for (const v of [0.04, 0.96]) b.use('#b98f58', { vary: 0.05 }).tube([top(0, v), top(0.5, v), top(1, v)], 0.0125, 5);
    return;
  }
  cloth(b, top, 7, 3, (i) => (i % 2 ? cream(b) : team(b)));
  for (let i = 0; i < 7; i++) {
    const [p, q] = [top(i / 7, 0), top((i + 1) / 7, 0)];
    const low: Vec3 = [(p[0] + q[0]) / 2, p[1] - 0.075, p[2] + 0.012];
    b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0.02, snow: 0.2, sway: 0.008 }).face([p, [p[0], p[1] - 0.04, p[2] + 0.006], low, [q[0], q[1] - 0.04, q[2] + 0.006], q]);
  }
  strand(b, [-0.195, 0.385, 0.128], [0.195, 0.385, 0.128], 0.045, 9, 1.05);
  b.move(0, 0.182, 0, goods);
}));
/** La monnaie : des coquillages enfilés, d'un point à l'autre. */
const strand = (b: Builder, from: Vec3, to: Vec3, sag: number, n: number, s = 1): void => {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - sag * 4 * f * (1 - f), p[2]]; };
  b.use(ROPE, { vary: 0 }).tube(Array.from({ length: 7 }, (_, k) => at(k / 6)), 0.0045, 3);
  for (let k = 0; k < n; k++) b.use(['#f6cdb8', '#fff1dc', '#e9a88f'][k % 3], { vary: 0.04, snow: 0 }).move(...at((k + 0.5) / n), () => b.turn(k * 0.7, () => b.ball(0.017 * s, 0.021 * s, 0.012 * s, { detail: 0 })));
};
/** Un ballot de peaux ficelé, prêt à partir. */
const bale = (b: Builder, x: number, y: number, z: number, s: number, yaw: number, tone: string, own = false): void => void b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
  b.use(tone, { vary: 0.04, snow: 0.3 }).box(0.2, 0.125, 0.14, { bevel: 0.032 });
  b.use(own ? WHITE : ROPE, { tint: own ? 1 : 0, vary: 0.02, snow: 0.2 });
  for (const q of [-0.052, 0.052]) b.move(q, -0.003, 0, () => b.box(own ? 0.034 : 0.016, 0.132, 0.148, { bevel: 0 }));
  b.use(ROPE, { vary: 0.02, snow: 0.2 }).move(0, -0.004, 0, () => b.box(0.207, 0.135, 0.014, { bevel: 0 }));
  for (const [q, e] of [[-1, 0.06], [1, 0.045]]) b.use(tone, { vary: 0.1, snow: 0.3 }).move(q * 0.09, 0.115, e * 0.6, () => b.ball(0.022, 0.026, 0.02, { detail: 0 }));
})));

const market = (stage: Stage): MeshData => {
  const b = new Builder(5091);
  soil(b, 0.79, 2.4, { stones: 11, flags: stage === 2 ? 4 : 0 });
  // La place, ouverte vers +z : c'est là que la caravane s'arrête.
  const rows = [[0.12, 0.27, 9], [0.27, 0.42, 14]] as const;
  b.use(BASALT[2], { vary: 0.03, snow: 0.3 }).move(0, 0, 0.14, () => b.lathe([[0.118, 0.03], [0.116, 0.047], [0.104, 0.057], [0, 0.059]], 7, { smooth: false, rough: 0.05 }));
  paving(b, 0.0, 0.14, stage === 0 ? rows : [...rows, [0.42, 0.56, 19]], (u, r) => (stage === 0 ? r > 0.4 && Math.sin(u * TAU) > -0.35 : false));
  // La bordure : des colonnes par deux ou trois, hautes au fond, deux bornes à l'entrée.
  const border: ReadonlyArray<readonly [number, number, number, number]> = [[0.295, 0.735, 0.34, 0.052], [0.325, 0.725, 0.52, 0.058], [0.36, 0.74, 0.3, 0.05], [0.405, 0.72, 0.84, 0.06], [0.44, 0.735, 0.44, 0.054], [0.565, 0.735, 0.5, 0.055], [0.6, 0.72, 0.95, 0.062], [0.632, 0.74, 0.46, 0.052], [0.672, 0.73, 0.28, 0.05], [0.71, 0.735, 0.42, 0.054], [0.135, 0.725, 0.3, 0.052], [0.865, 0.725, 0.3, 0.052], [0.165, 0.735, 0.17, 0.046], [0.835, 0.735, 0.17, 0.046]];
  for (const [u, r, h, q] of border) column(b, Math.sin(u * TAU) * r, Math.cos(u * TAU) * r, h * (stage === 0 ? 0.35 : stage === 1 ? 0.8 : 1), q, stage < 2 ? { drums: h > 0.4 ? 2 : 1 } : {});
  const place = [[0, -0.47, 0], [-0.52, -0.09, 1.0], [0.52, -0.09, -1.0]] as const;
  if (stage < 2) {
    for (const [x, z, yaw] of place) stall(b, x, z, yaw, stage, () => undefined);
    if (stage === 0) {
      pegs(b, ring(0, 0, 0.74), 12, 0.08);
      cubes(b, 0.38, 0.38, 9, 1, 0.5);
      billets(b, -0.36, 0.44, 0.7, 5, 0.3);
      return b.build();
    }
    scaffold(b, 0.24, -0.32, 0.2, 0.3, 0.42);
    ladder(b, [-0.12, 0, -0.18], [-0.1, 0.6, -0.42]);
    cubes(b, 0.36, 0.42, 5, 0.95, 0.5);
    billets(b, -0.42, 0.4, 0.6, 4, 0.28);
    pennon(b, [-0.24, 0.1, -0.68], 0.9, 0.013, 0.26);
    return b.build();
  }
  // Au fond, les fruits rouges ; à gauche, l'obsidienne ; à droite, le soufre et le sel.
  stall(b, ...place[0], 2, () => {
    basket(b, -0.125, 0.0, 0.78, '#d8344a', 0);
    basket(b, 0.0, 0.015, 0.78, '#e8502f', 0);
    jar(b, 0.105, -0.02, 0.7, CLAY, 0);
    jar(b, 0.155, 0.035, 0.55, '#a9552f', 0);
  });
  stall(b, ...place[1], 2, () => {
    b.use('#e0c08c', { vary: 0.03, snow: 0.1 }).box(0.34, 0.007, 0.14, { bevel: 0 });
    for (let k = 0; k < 5; k++) b.move(-0.13 + k * 0.045, 0.012, 0.06, () => b.pitch(-1.3, () => lame(b, 0.115 + (k % 2) * 0.012, 0.042)));
    for (const [x, z, r] of [[0.105, 0.02, 0.038], [0.145, -0.03, 0.03], [0.09, -0.045, 0.027]]) nugget(b, x, r + 0.004, z, r);
  });
  stall(b, ...place[2], 2, () => {
    heap(b, -0.1, 0, 0.068, 10, 0.024, [SULPHUR, '#f5dd74', '#d8b03a']);
    for (const [x, z, h] of [[0.045, 0.02, 0.1], [0.12, -0.025, 0.085], [0.13, 0.045, 0.06]]) b.use('#fbf6ee', { vary: 0.02, snow: 0 }).move(x, 0, z, () => b.lathe([[h * 0.46, 0], [h * 0.36, h * 0.42], [0, h]], 8, { smooth: false, rough: 0.05 }));
  });
  jar(b, 0.24, -0.34, 1, CLAY, 0.03);
  // La vasque chaude, sur un bouquet de colonnes.
  b.move(-0.275, 0, -0.3, () => {
    for (let k = 0; k < 5; k++) column(b, Math.sin(k * 1.257) * 0.058, Math.cos(k * 1.257) * 0.058, 0.15, 0.042, { drums: 1 });
    b.use(mix(BASALT[2], EDGE, 0.25), { vary: 0.04, snow: 0.2 }).lathe([[0.075, 0.13], [0.125, 0.19], [0.135, 0.225], [0.108, 0.228], [0.1, 0.205]], 11, { smooth: false });
    b.use('#2f9fa6', { glow: 1, vary: 0, snow: 0 }).lathe([[0.107, 0.212], [0.07, 0.214]], 11);
    b.use('#6fdccf', { glow: 1, vary: 0, snow: 0 }).lathe([[0.071, 0.214], [0, 0.216]], 11);
    for (let k = 0; k < 4; k++) b.use('#e9fff6', { glow: 1, vary: 0, snow: 0 }).move(Math.sin(k * 2.1) * 0.04, 0.217, Math.cos(k * 2.1) * 0.04, () => b.ball(0.011, 0.008, 0.011, { detail: 0 }));
  });
  // La monnaie du marché : une grande guirlande de coquillages entre les deux hautes colonnes, une autre à chaque borne.
  strand(b, [-0.41, 0.9, -0.555], [0.4, 0.8, -0.565], 0.06, 19, 1.6);
  for (const q of [0, 1]) { const [u0, u1] = q ? [0.835, 0.865] : [0.135, 0.165]; strand(b, [Math.sin(u0 * TAU) * 0.69, q ? 0.16 : 0.28, Math.cos(u0 * TAU) * 0.69], [Math.sin(u1 * TAU) * 0.69, q ? 0.28 : 0.16, Math.cos(u1 * TAU) * 0.69], 0.03, 5, 1.2); }
  basket(b, 0.33, 0.5, 0.95, '#f6cdb8', 0.045);
  // La balance : un fléau d'os sur une colonne, le soufre d'un côté, les poids de l'autre.
  b.move(0.47, 0, 0.33, () => b.turn(-0.35, () => {
    column(b, 0, 0, 0.24, 0.05, { drums: 2 });
    bones(b, [[0, 0.22, 0], [0, 0.45, 0]], [0.016, 0.012], 6);
    bones(b, [[-0.17, 0.4, 0], [0, 0.44, 0], [0.17, 0.455, 0]], [0.01, 0.015, 0.01], 6);
    b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.455, 0, () => b.ball(0.026, 0.026, 0.026, { detail: 1 }));
    for (const [x, y] of [[-0.165, 0.4], [0.165, 0.455]]) {
      for (let k = 0; k < 3; k++) b.use(ROPE, { vary: 0 }).tube([[x, y, 0], [x + Math.sin(k * 2.094) * 0.055, y - 0.17, Math.cos(k * 2.094) * 0.055]], 0.004, 3);
      b.use('#c98a4e', { vary: 0.03, snow: 0.1 }).move(x, y - 0.2, 0, () => b.lathe([[0, 0], [0.04, 0.005], [0.064, 0.03], [0.054, 0.03], [0, 0.014]], 10));
      for (let k = 0; k < 4; k++) rock(b, x + Math.sin(k * 1.7) * 0.022, y - 0.17, Math.cos(k * 1.7) * 0.022, 0.02, x < 0 ? SULPHUR : BASALT[k]);
    }
  }));
  // Les ballots qui attendent la caravane.
  bale(b, -0.47, 0.03, 0.3, 1.1, 0.5, PELT[2], true);
  bale(b, -0.33, 0.045, 0.45, 1, 0.85, '#b58d62');
  bale(b, -0.5, 0.03, 0.46, 0.9, 0.2, OXBLOOD[2]);
  bale(b, -0.43, 0.165, 0.38, 0.95, 0.7, '#d0ab7c', true);
  crate(b, -0.6, 0.03, 0.2, 0.9, 1.2, '#d8763a');
  jar(b, 0.6, 0.12, 0.9, '#a9552f', 0.03);
  // Le mât, qui se voit de loin.
  pennon(b, [-0.24, 0.1, -0.68], 1.3, 0.017, 0.42);
  return b.build();
};

// -------------------------------------------------------------- noms

const STAGED = { hearth, store, workshop, smelter, camp, barracks, tower, market } as const;

export const VOLCANO: Record<string, () => MeshData> = Object.fromEntries(Object.entries(STAGED).flatMap(([name, make]) => [[`make:${name}.volcano0`, () => make(2)], [`site:${name}.volcano0`, () => make(0)], [`site:${name}.volcano1`, () => make(1)]]));
