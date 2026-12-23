import { WOOD, WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import { lerp, sub, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, type MeshData } from './lib/engine/mesh.ts';
import { along, antlers, away, axe, basket, BONE, bones, cloth, collar, cover, cream, crown, facing, hanging, HIDE, hoop, jar, ladder, normal, over, pan, pegs, pennon, pile, pole, rafters, ring, rock, ROPE, scaffold, size, stretched, TAU, team, upright, type Plan, type Spot, type Stage } from './buildings.ts';

/**
 * La hutte de l'âge de pierre selon le terrain : forêt, marais, montagne, volcan, côte. Trois maisons finies chacun, et deux
 * chantiers communs. Matières et couleurs : `docs/terrains.md`. Mêmes règles que `buildings.ts`.
 */

// ------------------------------------------------------------- outils

interface Earth { top: string; worn: string; edge: string; deep: string }
/** Un versant devant, l'autre derrière : `q` suit la faîtière (-1 à 1, le long de x), `v` monte, z s'éloigne du faîte. */
type Slope = (q: number, v: number) => Vec3;

const DARK = '#2a1d17';

/** Le sol d'un terrain, comme `ground`, mais tout à ses couleurs. Rend de quoi placer des choses au bord. */
function soil(b: Builder, reach: (a: number) => number, c: Earth, top = 0.022): (t: number, f: number, y?: number) => Vec3 {
  const n = 27;
  const at = (k: number, f: number, y: number): Vec3 => {
    const a = (k / n) * TAU;
    const r = reach(a) * f * (f < 0.9 ? 1 + 0.07 * Math.sin(a * 3 + f * 9) + 0.04 * Math.sin(a * 7 + f * 5) : 1);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0, top + 0.012, c.top], [0.3, top + 0.01, c.worn], [0.56, top + 0.007, mix(c.top, c.worn, 0.5)], [0.78, top + 0.002, c.top], [0.93, top - 0.004, mix(c.top, c.edge, 0.4)], [1, -0.03, c.edge], [0.985, -0.3, c.deep]];
  for (let r = 1; r < rows.length; r++) {
    for (let k = 0; k < n; k++) {
      b.use(rows[r][2], { vary: 0.035, snow: 0.8 });
      const quad = [at(k, rows[r][0], rows[r][1]), at(k + 1, rows[r][0], rows[r][1]), at(k + 1, rows[r - 1][0], rows[r - 1][1]), at(k, rows[r - 1][0], rows[r - 1][1])];
      b.face(r === 1 ? quad.slice(0, 3) : quad);
    }
  }
  return (t, f, y = -0.01) => at(t * n, f, y);
}
/** Une touffe d'herbe aux couleurs du lieu. */
function sprig(b: Builder, p: Vec3, s: number, colors: readonly [string, string], n = 5): void {
  for (let k = 0; k < n; k++) {
    const a = k * 1.3 + b.random();
    b.use(colors[k % 2], { vary: 0.1, sway: 0.05, snow: 0.8 }).blade([p[0] + Math.cos(a) * 0.015, p[1], p[2] + Math.sin(a) * 0.015], [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], (0.07 + b.random() * 0.05) * s, 0.024 * s, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.95);
  }
}
const side = (s: number, at: Slope): Spot => (u, v) => {
  const p = at(s * (u * 2 - 1), v);
  return [p[0], p[1], p[2] * s];
};
const both = (at: Slope, draw: (roof: Spot, s: number) => void): void => [1, -1].forEach((s) => draw(side(s, at), s));
/** La hauteur du toit au-dessus d'un point du pignon. */
const rise = (at: Slope, q: number, z: number): number => {
  for (let k = 40; k > 0; k--) if (at(q, k / 40)[2] >= Math.abs(z)) return at(q, k / 40)[1];
  return at(q, 0)[1];
};
/** Une étoffe jetée par-dessus le faîte : `lays` en sont les deux versants, déjà taillés à sa largeur ; elle descend jusqu'à `v0`. */
function throwOver(b: Builder, lays: readonly Spot[], v0: number, lift: number, paint: (j: number, i: number) => void, rows = 6, cols = 2): void {
  for (const raw of lays) {
    const lay: Spot = (u, v) => {
      const h = v0 + v * (1 - v0);
      const [p, n] = [raw(u, h), along(normal(raw, u, h), [0, 1, 0], Math.max(0, v) ** 3)];
      const l = (lift * (1 + 0.4 * Math.max(0, v) ** 3)) / size(n);
      return [p[0] + n[0] * l, p[1] + n[1] * l, p[2] + n[2] * l];
    };
    cloth(b, lay, cols, rows, (i, j) => paint(j, i));
    // Le bas finit en pointes.
    for (let k = 0; k < cols; k++) {
      paint(0, k);
      b.face([lay(k / cols, 0), lay((k + 0.5) / cols, -0.13), lay((k + 1) / cols, 0)]);
    }
  }
}
/** La même, en travers d'une faîtière droite, de `q0` à `q1`. */
const strap = (b: Builder, at: Slope, q0: number, q1: number, v0: number, lift: number, paint: (j: number, i: number) => void, rows = 6, cols = 2): void =>
  throwOver(b, [1, -1].map((s): Spot => (u, v) => side(s, at)((s * (s > 0 ? lerp(q0, q1, u) : lerp(q1, q0, u)) + 1) / 2, v)), v0, lift, paint, rows, cols);
/** Le mur d'un pignon, en `q`, sous le toit `at`, et ses montants serrés l'un contre l'autre. */
function gable(b: Builder, at: Slope, q: number, foot: number, color: string, o: { n?: number; r?: number; colors?: readonly string[]; gap?: number; above?: number; inset?: number } = {}): void {
  const { n = 0, r = 0.02, colors = [color], gap = 0, above = 0, inset = 0.95 } = o;
  const out = Math.sign(q);
  const pts: Vec3[] = [];
  for (const s of [-1, 1]) for (let k = 0; k <= 7; k++) {
    const v = s < 0 ? k / 7 : 1 - k / 7;
    if (s > 0 && k === 0) continue;
    const p = at(q, v);
    pts.push([p[0], p[1] - 0.02, p[2] * s * inset]);
  }
  const [a, c] = [pts[0], pts[pts.length - 1]];
  pts.unshift([a[0], foot, a[2]]);
  pts.push([c[0], foot, c[2]]);
  b.use(color, { vary: 0.02, snow: 0.1 }).face(out > 0 ? pts : pts.reverse());
  const wide = at(q, 0)[2] * inset;
  for (let k = 0; k < n; k++) {
    const z = lerp(-wide, wide, (k + 0.5) / n);
    const low = Math.abs(z) < gap ? above : foot;
    const x = at(q, 0)[0] + out * r * 0.5;
    b.use(colors[k % colors.length], { vary: 0.07, snow: 0.2 }).tube([[x, low, z], [x, rise(at, q, z / inset) - 0.015, z]], r, 5);
  }
}
/** Une entrée : le noir du dedans, deux montants, un linteau, un seuil. Le mur est en z = 0. `fire` : la braise y luit. */
function entry(b: Builder, w: number, h: number, o: { post: string; beam?: string; sill?: string; tie?: string; r?: number; fire?: boolean }, draw?: () => void): void {
  const { post, beam = post, sill, tie = ROPE, r = 0.023, fire = false } = o;
  b.use(DARK, { snow: 0, vary: 0 }).move(0, 0, 0.004, () => b.slab([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.8], [w * 0.28, h], [-w * 0.28, h], [-w / 2, h * 0.8]], 0.03));
  if (fire) {
    b.use('#7a2410', { glow: 2, snow: 0, vary: 0 }).move(0, 0, 0.012, () => b.slab([[-w * 0.42, 0.01], [w * 0.42, 0.01], [w * 0.36, h * 0.5], [0, h * 0.78], [-w * 0.36, h * 0.5]], 0.02));
    b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, 0, 0.016, () => b.slab([[-w * 0.34, 0.012], [w * 0.34, 0.012], [w * 0.2, h * 0.26], [0, h * 0.4], [-w * 0.2, h * 0.26]], 0.02));
  }
  for (const s of [-1, 1]) pole(b, [s * (w / 2 + 0.018), -0.05, 0.022], [s * (w / 2 - 0.002), h + 0.035, 0.018], r, post);
  pole(b, [-w / 2 - 0.055, h + 0.008, 0.03], [w / 2 + 0.055, h + 0.014, 0.03], r * 1.05, beam, { both: true });
  for (const s of [-1, 1]) b.use(tie, { vary: 0.06, snow: 0.2 }).move(s * w * 0.5, h + 0.01, 0.045, () => b.ball(0.028, 0.023, 0.028, { detail: 0 }));
  if (sill) b.use(sill, { vary: 0.05, snow: 0.6 }).move(0, -0.06, 0.07, () => b.box(w + 0.06, 0.088, 0.12, { bevel: 0.02 }));
  draw?.();
}
/** Le rideau tiré sur un côté de l'entrée. */
const curtain = (b: Builder, w: number, h: number, paint: () => void): void =>
  cloth(b, (u, v) => [-w / 2 + u * w * (0.42 + v * 0.45), 0.04 + v * (h - 0.04) + (1 - v) * u * 0.04, 0.045 + Math.sin(u * 6) * 0.012 + (1 - v) * 0.02], 3, 3, () => paint());
/** Un bouquet serré au sommet d'un toit pointu. */
function plume(b: Builder, [x, y, z]: Vec3, s: number, low: string, high: string, rope: string = ROPE): void {
  b.move(x, y, z, () => {
    b.use(low, { vary: 0.07 }).lathe([[0.1 * s, -0.07 * s], [0.074 * s, 0.012 * s], [0.04 * s, 0.05 * s], [0.05 * s, 0.075 * s], [0, 0.09 * s]], 10, { smooth: false, rough: 0.07 });
    b.use(rope).move(0, 0.045 * s, 0, () => b.lathe([[0.044 * s, 0], [0.056 * s, 0.01 * s], [0.044 * s, 0.022 * s]], 9));
    for (let k = 0; k < 9; k++) b.use(k % 2 ? high : mix(low, high, 0.5), { vary: 0.1 }).blade([0, 0.06 * s, 0], [Math.cos(k * 2.4) * 0.6, 1, Math.sin(k * 2.4) * 0.6], 0.13 * s, 0.036 * s, [Math.cos(k * 2.4), 0.8, Math.sin(k * 2.4)], 1, 0.005);
  });
}
/** Une botte liée qui suit un tracé ; `ties` dit à quels points on l'a nouée. */
function fagot(b: Builder, path: readonly Vec3[], r: number, color: string, ties: readonly number[] = [], around = 6, rope: string = '#a08a58'): void {
  b.use(color, { vary: 0.05, snow: 0.7 }).tube(path, r, around);
  for (const k of ties) {
    const [p, q] = [path[k], path[Math.min(path.length - 1, k + 1)]];
    const d = 0.02 / (size([q[0] - p[0], q[1] - p[1], q[2] - p[2]]) || 1);
    b.use(rope, { vary: 0.05, snow: 0.4 }).tube([along(p, q, -d * 0.6), along(p, q, d * 0.6)], r * 1.2, around);
  }
}

// ------------------------------------------------------------ marais

const REED = { low: '#8f9a5e', high: '#c3c489' } as const;
const PEAT: Earth = { top: '#4b4032', worn: '#5d503c', edge: '#3b3a28', deep: '#2c2a20' };
const BOG = ['#756149', '#5d4d3b', '#87735a'] as const;
const RUSH = ['#76873f', '#a5ae5c'] as const;
const DECK = 0.2;

/** Des roseaux et leurs massettes brunes. */
function reeds(b: Builder, x: number, z: number, n: number, h = 0.3, y = 0): void {
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + x * 9;
    const f = 0.012 + 0.014 * Math.sqrt(k);
    const foot: Vec3 = [x + Math.cos(a) * f, y, z + Math.sin(a) * f];
    b.use(RUSH[k % 2], { vary: 0.1, sway: 0.06, snow: 0.5 }).blade(foot, [Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2], h * (0.65 + b.random() * 0.5), 0.024, [Math.cos(a), 0.3, Math.sin(a)], 1, 0.06, 0.02);
    if (k % 3) continue;
    const top: Vec3 = [foot[0] + Math.cos(a) * 0.03, y + h * (0.9 + b.random() * 0.3), foot[2] + Math.sin(a) * 0.03];
    b.use('#8d9650', { sway: 0.05, snow: 0.3 }).tube([foot, top], 0.0045, 3);
    b.use('#6b3f22', { sway: 0.05, vary: 0.08, snow: 0.5 }).tube([along(foot, top, 0.76), along(foot, top, 0.96)], 0.013, 5);
  }
}
/** Un plancher de rondins le long de x ; `half` donne la demi-longueur à chaque profondeur. */
function decking(b: Builder, y: number, z0: number, z1: number, half: (z: number) => number, r = 0.032): void {
  const n = Math.round((z1 - z0) / (r * 1.95));
  for (let k = 0; k <= n; k++) {
    const z = lerp(z0, z1, k / n);
    const h = half(z);
    if (h > 0.08) pole(b, [-h - b.random() * 0.03, y - r, z], [h + b.random() * 0.03, y - r, z], r, BOG[k % 3], { both: true, around: 6, bend: 0.1 });
  }
}
const stilt = (b: Builder, x: number, z: number, top: number, r = 0.029): void => {
  pole(b, [x * 1.05, -0.3, z * 1.05], [x, top, z], r, '#54432f', { around: 6, tip: top > DECK ? 'cut' : 'none' });
  b.use('#34301f', { vary: 0.05, snow: 0 }).tube([[x * 1.045, -0.02, z * 1.045], [x * 1.035, 0.055, z * 1.035]], r * 1.14, 6);
};
/** L'ombre et l'eau sous le plancher. */
const mire = (b: Builder, x: number, z: number, rx: number, rz: number): void =>
  void b.move(x, 0.026, z, () => b.size(rx, 1, rz, () => {
    b.use('#2f3a30', { vary: 0.02, snow: 0.3 }).lathe([[1, 0], [0.86, 0.01]], 15, { rough: 0.08 });
    b.use('#4a6d66', { vary: 0.02, snow: 0.3 }).lathe([[0.88, 0.009], [0, 0.0105]], 15, { rough: 0.08 });
  }));
/** Une pirogue creusée dans un tronc, le long de x, posée sur son fond. */
function canoe(b: Builder, half: number, wide: number, high: number, skin: string, inside: string, dip = 0): void {
  const n = 10;
  const p = (k: number, j: number, inner: number): Vec3 => {
    const q = (k / n) * 2 - 1;
    const w = wide * Math.max(0.06, (1 - Math.abs(q) ** 2.6) ** 0.7) * (1 - inner * 0.24);
    const y = high * (1 + 0.45 * q * q) - (inner ? 0.004 : 0);
    const keel = high * (0.55 * q ** 6 + inner * 0.3);
    return [q * half * (1 - inner * 0.07), j === 0 || j === 3 ? y : keel, w * [1, 0.55, -0.55, -1][j]];
  };
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < 3; j++) {
      b.use(skin, { vary: 0.05, snow: 0.3 }).face([p(k, j + 1, 0), p(k + 1, j + 1, 0), p(k + 1, j, 0), p(k, j, 0)]);
      b.use(inside, { vary: 0.04, snow: 0.8 }).face([p(k, j, 1), p(k + 1, j, 1), p(k + 1, j + 1, 1), p(k, j + 1, 1)], j === 1 ? 0.8 : 0.92);
    }
    for (const j of [0, 3]) {
      const lip = [p(k, j, 0), p(k + 1, j, 0), p(k + 1, j, 1), p(k, j, 1)];
      b.use(mix(skin, '#ffffff', 0.25), { vary: 0.03, snow: 0.9 }).face(j ? lip.reverse() : lip);
    }
  }
  for (const q of [-0.4, 0.35]) b.use(inside, { vary: 0.05 }).move(q * half, high * 0.9, 0, () => b.box(0.05, 0.012, wide * 1.7, { bevel: 0, middle: true }));
  if (dip) pole(b, [-half * 0.3, high * 1.1, wide * 0.5], [half * 0.75, high * 1.3, -wide * 0.4], 0.008, WOOD_PALE, { around: 4, tip: 'none' });
}
/** Une nasse d'osier, l'ouverture à y = 0, la queue vers le haut. */
function creel(b: Builder, long: number, r: number, color = '#b79a62'): void {
  const at = (f: number): number => r * (1 - f * 0.72) * (1 + 0.22 * Math.sin(f * Math.PI));
  b.use('#5a4a30', { vary: 0.02, snow: 0.2 }).lathe([[at(0) * 0.86, 0.004], [at(0.5) * 0.9, long * 0.5], [at(1) * 0.8, long]], 8);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU;
    b.use(color, { vary: 0.1, snow: 0.4 }).tube([0, 0.5, 1.12].map((f): Vec3 => [Math.sin(a) * at(f), long * f, Math.cos(a) * at(f)]), 0.006, 3);
  }
  for (const f of [0, 0.3, 0.6, 0.92]) b.use(mix(color, '#7a5c34', 0.3), { vary: 0.05, snow: 0.4 }).move(0, long * f, 0, () => b.lathe([[at(f), -0.007], [at(f) + 0.011, 0], [at(f), 0.007]], 9));
}
const fish = (b: Builder, color: string, s = 1): void => {
  b.use(color, { vary: 0.05, snow: 0.1 }).move(0, -0.055 * s, 0, () => b.ball(0.016 * s, 0.05 * s, 0.026 * s, { detail: 1 }));
  b.move(0, -0.113 * s, 0, () => b.slab([[-0.004, 0.02], [0.004, 0.02], [0.022, -0.015], [-0.022, -0.015]].map(([x, y]) => [x * s, y * s] as const), 0.01));
};
/** Des tiges de roseau liées, couchées. */
const reedpile = (b: Builder, x: number, y: number, z: number, yaw: number, n = 3): void => void b.move(x, y, z, () => b.turn(yaw, () => {
  for (let k = 0; k < n; k++) fagot(b, [[-0.16, 0.035 + (k === 2 ? 0.055 : 0), (k % 2) * 0.075 + (k === 2 ? 0.037 : 0)], [0, 0.04 + (k === 2 ? 0.055 : 0), (k % 2) * 0.075 + (k === 2 ? 0.037 : 0)], [0.17, 0.035 + (k === 2 ? 0.055 : 0), (k % 2) * 0.075 + (k === 2 ? 0.037 : 0)]], 0.036, k % 2 ? REED.high : '#a3a769', [1]);
}));

/** La nef de roseaux : un berceau d'arceaux sur son plancher. Le long de x ; on la tourne pour que x regarde devant. */
const NAVE = { half: 0.385, wide: 0.31, z: -0.105 } as const;
const nave: Slope = (q, v) => {
  const a = (v * Math.PI) / 2;
  return [q * NAVE.half, DECK + 0.76 * Math.sin(a), NAVE.wide * Math.cos(a) * (1 + 0.16 * Math.sin(2 * a))];
};
const arch = (q: number, lift: number, from = 0): Vec3[] => Array.from({ length: 13 }, (_, k) => {
  const t = (k / 12) * 2 - 1;
  const s = t < 0 ? 1 : -1;
  return over(side(s, nave), (s * q + 1) / 2, from + (1 - Math.abs(t)) * (1 - from) * 0.995, lift);
});
const marshFloor = (b: Builder): void => {
  for (const [x, z, h] of [[-0.38, 0.46, 0.09], [0.38, 0.46, 0.11], [-0.47, 0.0, 0.05], [0.47, 0.02, 0.07], [-0.4, -0.45, 0.06], [0.4, -0.45, 0.05], [0, 0.53, -0.04]]) stilt(b, x, z, DECK + h);
  for (const x of [-0.34, 0.34]) pole(b, [x, DECK - 0.085, -0.53], [x, DECK - 0.085, 0.54], 0.026, '#5d4d3b', { both: true });
};

const marsh = (v: number, stage: Stage = 2): MeshData => {
  const b = new Builder(2211 + v);
  const rim = soil(b, (a) => 0.635 + 0.025 * Math.sin(a * 2 + v * 2 + 1), PEAT);
  const lash = (n: number, from: number): void => { for (let k = 0; k < n; k++) sprig(b, rim((k + b.random() * 0.7) / n + from, 0.92), 1.1, ['#6f7f3a', '#98a24f']); };
  if (v === 0) {
    const spin = (draw: () => void): void => void b.move(0, 0, NAVE.z, () => b.turn(-Math.PI / 2, draw));
    if (stage < 2) lash(5, 0.05);
    if (stage === 0) {
      mire(b, 0.02, -0.05, 0.36, 0.38);
      for (const [x, z] of [[-0.36, 0.38], [0.36, 0.38], [-0.41, 0.0], [0.41, 0.0], [-0.34, -0.4], [0.34, -0.4]]) stilt(b, x, z, 0.2 + b.random() * 0.12, 0.031);
      pole(b, [-0.36, DECK - 0.01, -0.45], [-0.37, DECK - 0.01, 0.44], 0.026, BOG[0], { both: true });
      for (let k = 0; k < 3; k++) pole(b, [-0.42, DECK + 0.045, -0.38 + k * 0.066], [0.4 - k * 0.05, DECK - 0.0 + (k ? 0.03 : 0), -0.37 + k * 0.066], 0.03, BOG[k], { both: true });
      pegs(b, ring(0, -0.01, 0.56, 0.55), 9, 0.1);
      reedpile(b, 0.13, 0.03, 0.44, 0.35);
      for (let k = 0; k < 4; k++) pole(b, [-0.3 + k * 0.03, 0.05 + (k % 2) * 0.045, 0.52 - k * 0.03], [0.0 + k * 0.02, 0.05 + (k % 2) * 0.045, 0.34 - k * 0.03], 0.024, BOG[k % 3], { both: true });
      reeds(b, -0.52, -0.24, 9, 0.28);
      return b.build();
    }
    mire(b, 0.02, 0.05, 0.4, 0.42);
    marshFloor(b);
    decking(b, DECK, -0.5, 0.5, (z) => Math.min(0.42, Math.sqrt(Math.max(0, 0.6 ** 2 - z * z))));
    b.move(0, 0, 0, () => ladder(b, [0.02, -0.12, 0.61], [0.02, 0.34, 0.5], 0.085));
    if (stage === 1) {
      spin(() => {
        for (const q of [-0.95, -0.5, 0, 0.5, 0.95]) fagot(b, arch(q, 0), 0.023, q % 0.95 ? '#b3b07a' : '#a39f69', [2, 6, 10]);
        for (const s of [1, -1]) for (const h of [0.22, 0.48, 0.76]) b.use('#8f7a55', { vary: 0.06 }).tube([over(side(s, nave), 0, h, 0.02), over(side(s, nave), 1, h, 0.02)], 0.011, 4);
        cover(b, side(1, nave), { rows: 4, from: 0, to: 0.62, u0: 0.02, u1: 0.5, width: 0.1, ...REED });
        cover(b, side(-1, nave), { rows: 2, from: 0, to: 0.32, u0: 0.5, u1: 0.98, width: 0.1, ...REED });
      });
      scaffold(b, 0.49, -0.05, 1.5, 0.32, 0.44);
      reedpile(b, 0.2, DECK, 0.36, 0.2);
      cloth(b, pan([0.0, 0.95, 0.25], [0.2, 0.93, 0.27], [0.2, 1.04, 0.27], [0.0, 1.06, 0.25]), 3, 1, () => team(b, 0.05));
      reeds(b, -0.53, 0.22, 9, 0.28);
      return b.build();
    }
    lash(4, 0.55);
    spin(() => {
      both(nave, (roof) => cover(b, roof, { rows: 7, width: 0.1, thick: 0.036, ...REED }));
      // Cinq arceaux de roseaux liés par-dessus, et la toile entre eux.
      for (const [k, q] of [-0.97, -0.5, 0, 0.5, 0.97].entries()) fagot(b, arch(q, 0.055), k === 4 ? 0.036 : 0.026, k % 2 ? '#d0cb96' : '#c4bf88', [1, 3, 5, 7, 9, 11]);
      for (const [q0, q1] of [[-0.44, -0.06], [0.56, 0.9]]) strap(b, nave, q0, q1, 0.3, 0.07, (j) => (j === 1 || j === 4 ? cream(b, 0) : team(b, 0)), 7, 2);
      gable(b, nave, 0.93, DECK, '#8f8c58', { n: 13, r: 0.022, colors: ['#b5b27c', '#9a9a62', '#c6c18c'], gap: 0.1, above: DECK + 0.38 });
      for (const h of [0.66, 0.78]) pole(b, [0.372, h, -0.27 + (h - 0.66) * 0.4], [0.372, h, 0.27 - (h - 0.66) * 0.4], 0.012, '#7d6a48', { around: 4, tip: 'none' });
      gable(b, nave, -0.93, DECK, '#8f8c58', { n: 11, r: 0.024, colors: ['#b5b27c', '#9a9a62', '#c6c18c'] });
    });
    const face = NAVE.z + NAVE.half;
    b.move(0, DECK, face - 0.005, () => entry(b, 0.19, 0.36, { post: '#c9c490', beam: '#6d5a42', r: 0.026 }, () => curtain(b, 0.19, 0.36, () => team(b))));
    // Deux colonnes effilées montent la garde.
    for (const s of [-1, 1]) {
      fagot(b, [[s * 0.33, DECK - 0.02, face + 0.05], [s * 0.325, 0.55, face + 0.05], [s * 0.32, 0.86, face + 0.045]], 0.04, '#bcb880', [0, 1], 7);
      plume(b, [s * 0.32, 0.87, face + 0.045], 0.72, '#a9a76c', '#d6d19c');
    }
    b.move(0.545, 0.02, -0.02, () => b.turn(Math.PI / 2 + 0.06, () => canoe(b, 0.29, 0.062, 0.075, '#6a4f38', '#a98459', 1)));
    b.move(-0.42, DECK, 0.36, () => b.roll(0.0, () => creel(b, 0.2, 0.062)));
    reeds(b, -0.55, 0.12, 10, 0.32);
    reeds(b, 0.385, 0.4, 8, 0.26);
    reeds(b, -0.36, -0.45, 9, 0.3);
    return b.build();
  }
  if (v === 1) {
    // Le chapeau pointu, un peu penché par le vent.
    const [cx, cz] = [-0.02, -0.07];
    const hat: Spot = (u, w) => {
      const r = 0.5 * Math.max(0, 1 - w) ** 1.32;
      return [cx + Math.sin(u * TAU) * r + 0.075 * Math.max(0, w) ** 3, 0.47 + 0.66 * w + 0.075 * Math.exp(-((away(u, 0) / 0.09) ** 2)) * Math.max(0, 1 - w) ** 2, cz + Math.cos(u * TAU) * r];
    };
    lash(6, 0.3);
    mire(b, 0, -0.02, 0.44, 0.42);
    for (let k = 0; k < 7; k++) { const [x, z] = ring(cx, cz, 0.545)((k + 0.5) / 7); stilt(b, x, z, DECK + 0.05 + (k % 3) * 0.03); }
    for (const x of [-0.28, 0.24]) pole(b, [x, DECK - 0.085, -0.5], [x, DECK - 0.085, 0.42], 0.025, '#5d4d3b', { both: true });
    decking(b, DECK, cz - 0.5, cz + 0.53, (z) => Math.min(0.49, Math.sqrt(Math.max(0, 0.545 ** 2 - (z - cz) ** 2))));
    // Un mur de roseaux dressés, deux liens autour.
    b.use('#8b8a55', { vary: 0.02, snow: 0.1 }).move(cx, DECK, cz, () => b.lathe([[0.325, 0], [0.33, 0.36]], 20));
    for (let k = 0; k < 34; k++) {
      const u = (k + 0.5) / 34;
      if (away(u, 0) < 0.055) continue;
      const [x, z] = ring(cx, cz, 0.337)(u);
      b.use(['#b5b27c', '#9a9a62', '#c6c18c'][k % 3], { vary: 0.07, snow: 0.1 }).tube([[x, DECK, z], [x, 0.54, z]], 0.023, 5);
    }
    for (const y of [0.29, 0.43]) b.use('#7d6a48', { vary: 0.04 }).tube(Array.from({ length: 21 }, (_, k): Vec3 => { const [x, z] = ring(cx, cz, 0.36)(0.07 + (k / 20) * 0.86); return [x, y, z]; }), 0.011, 4);
    cover(b, hat, { rows: 7, width: 0.095, thick: 0.038, ...REED });
    b.use('#8f8656', { vary: 0.05 });
    hoop(b, hat, 0.24, 0.011, 0.062);
    collar(b, hat, 0.36, 0.58, 10, 0.095, 0.07);
    plume(b, hat(0, 0.955), 1.0, '#989c5e', '#d3d09a');
    b.move(cx, DECK, cz + 0.33, () => entry(b, 0.2, 0.33, { post: '#6d5a42' }, () => curtain(b, 0.2, 0.33, () => b.use(HIDE[1], { vary: 0.05, snow: 0 }))));
    // La passerelle longe le devant, de la rive au seuil.
    const [foot, head]: Vec3[] = [[0.415, 0.0, 0.4], [0.08, DECK + 0.005, 0.505]];
    for (const s of [-1, 1]) pole(b, [foot[0] + s * 0.02, foot[1] - 0.05, foot[2] + s * 0.07], [head[0] + s * 0.02 - 0.08, head[1] - 0.03, head[2] + s * 0.065], 0.017, '#5d4d3b', { both: true });
    for (let k = 0; k < 7; k++) b.use(BOG[k % 3], { vary: 0.08, snow: 0.7 }).move(...along(foot, head, (k + 0.3) / 7), () => b.turn(0.25, () => b.roll(-0.5, () => b.box(0.05, 0.02, 0.2, { bevel: 0, middle: true }))));
    // La nasse qui sèche à sa perche, et la prise du jour.
    pole(b, [-0.44, DECK - 0.1, 0.24], [-0.47, 0.72, 0.27], 0.016, WOOD_DARK, { around: 5 });
    pole(b, [-0.5, 0.62, 0.22], [-0.38, 0.655, 0.41], 0.012, WOOD, { around: 5, both: true });
    b.move(-0.39, 0.6, 0.39, () => b.roll(Math.PI, () => creel(b, 0.2, 0.058)));
    for (let k = 0; k < 2; k++) b.move(-0.475 + k * 0.03, 0.6, 0.27 + k * 0.05, () => fish(b, k ? '#a9c6d3' : '#dd9a72', 0.95));
    b.move(-0.2, 0.02, 0.535, () => b.turn(-0.3, () => canoe(b, 0.25, 0.056, 0.07, '#6a4f38', '#a98459', 1)));
    reeds(b, 0.55, 0.14, 10, 0.31);
    reeds(b, 0.32, -0.46, 9, 0.3);
    reeds(b, -0.54, -0.18, 9, 0.28);
    return b.build();
  }
  // La selle : un faîte creusé qui relève ses deux bouts comme une pirogue.
  const mid = -0.07;
  const saddle: Slope = (q, w) => {
    const [eave, ridge] = [0.47 + 0.05 * q * q, 0.89 + 0.24 * q * q];
    return [q * lerp(0.4, 0.57, w), eave + (ridge - eave) * (w - 0.09 * Math.sin(w * Math.PI)), 0.36 * (1 - w) * (1 - 0.14 * q * q)];
  };
  lash(6, 0.1);
  mire(b, 0, -0.04, 0.46, 0.36);
  for (const [x, z, h] of [[-0.47, 0.29, 0.08], [0.0, 0.34, -0.03], [0.46, 0.3, 0.11], [-0.46, -0.41, 0.06], [0.0, -0.4, -0.03], [0.46, -0.4, 0.05]]) stilt(b, x, z, DECK + h);
  for (const x of [-0.36, 0.36]) pole(b, [x, DECK - 0.085, -0.43], [x, DECK - 0.085, 0.33], 0.026, '#5d4d3b', { both: true });
  decking(b, DECK, -0.4, 0.31, () => 0.45);
  b.move(0, 0, mid, () => {
    // Des claies de roseaux entre des poteaux.
    b.use('#8b8a55', { vary: 0.02, snow: 0 }).move(0, DECK, 0, () => b.box(0.7, 0.36, 0.46, { bevel: 0 }));
    for (let k = 0; k < 19; k++) for (const s of [-1, 1]) {
      const x = -0.35 + (k / 18) * 0.7;
      if (s > 0 && Math.abs(x) < 0.12) continue;
      b.use(['#b5b27c', '#9a9a62', '#c6c18c'][k % 3], { vary: 0.07, snow: 0.1 }).tube([[x, DECK, s * 0.235], [x, 0.58, s * 0.235]], 0.021, 5);
    }
    for (const s of [-1, 1]) {
      for (let k = 0; k < 11; k++) { const z = -0.23 + k * 0.046; b.use(['#b5b27c', '#9a9a62', '#c6c18c'][k % 3], { vary: 0.07, snow: 0.1 }).tube([[s * 0.355, DECK, z], [s * 0.4, Math.min(0.92, rise(saddle, 0.72, z) - 0.02), z]], 0.024, 5); }
      for (const h of [0.34, 0.5]) pole(b, [-0.37, h, s * 0.262], [0.37, h, s * 0.262], 0.011, '#7d6a48', { around: 4, tip: 'none' });
    }
    both(saddle, (roof) => cover(b, roof, { rows: 6, width: 0.095, thick: 0.038, ...REED }));
    // La faîtière suit la courbe, trois ligatures, une corne à chaque bout.
    const line = Array.from({ length: 11 }, (_, k): Vec3 => { const p = saddle(-1.04 + k * 0.208, 1); return [p[0], p[1] + 0.045, 0]; });
    fagot(b, line, 0.045, '#a9a76c', [1, 3, 6, 8], 7);
    strap(b, saddle, -0.36, 0.36, 0.16, 0.075, (j) => (j === 1 || j === 3 ? cream(b, 0) : team(b, 0)), 6, 4);
    for (const s of [-1, 1]) {
      plume(b, [s * 0.6, 1.17, 0], 0.62, '#989c5e', '#d3d09a');
      for (const q of [-1, 1]) { const [p, e] = [saddle(s * 1.02, 0.02), saddle(s * 1.02, 1.0)]; pole(b, [p[0], p[1] + 0.05, p[2] * q], [e[0] + s * 0.012, e[1] + 0.07, -q * 0.04], 0.016, '#6d5a42', { around: 5, both: true }); }
    }
    b.move(0, DECK, 0.232, () => entry(b, 0.2, 0.32, { post: '#6d5a42' }, () => curtain(b, 0.2, 0.32, () => team(b))));
  });
  ladder(b, [0.02, -0.12, 0.5], [0.02, 0.34, 0.33], 0.085);
  // Une nasse pendue sous l'auvent, l'autre au sol ; la pirogue retournée sèche devant.
  b.move(0.5, 0.46, mid + 0.18, () => b.roll(Math.PI, () => creel(b, 0.21, 0.058)));
  b.move(-0.3, 0.02, 0.46, () => b.turn(-0.42, () => canoe(b, 0.26, 0.058, 0.072, '#6a4f38', '#a98459', 1)));
  b.move(0.3, 0.075, 0.44, () => b.turn(0.4, () => b.roll(-Math.PI / 2, () => creel(b, 0.2, 0.06))));
  reeds(b, 0.49, 0.28, 9, 0.3);
  reeds(b, -0.56, 0.12, 9, 0.29);
  reeds(b, 0.12, -0.56, 9, 0.3);
  return b.build();
};

// ------------------------------------------------------------- forêt

const LITTER: Earth = { top: '#6f5636', worn: '#846942', edge: '#58592f', deep: '#4a3925' };
const LOG = ['#6f4a2c', '#82593a', '#94683f'] as const;
const RIND = { low: '#5a3d28', high: '#84603f' } as const;
const MOSS = ['#56692f', '#627736', '#70863e'] as const;
const FERN = ['#5d8a3a', '#8bb04c'] as const;

/** Des plaques de mousse sur une pente : [u, v, rayon]. */
function moss(b: Builder, roof: Spot, spots: ReadonlyArray<readonly [number, number, number]>, lift = 0.05): void {
  for (const [u, v, r] of spots) facing(b, over(roof, u, v, lift), sub(roof(u + 0.01, v), roof(u - 0.01, v)), sub(roof(u, v - 0.02), roof(u, v + 0.02)), () => cushion(b, r));
}
/** Une plaque de mousse, y vers le ciel : une nappe mince au bord déchiqueté, étirée le long de x. */
const cushion = (b: Builder, r: number): void => {
  const [f, g, n, tone] = [b.random() * 6, b.random() * 6, 13, MOSS[Math.floor(b.random() * 3)]];
  const reach = Array.from({ length: n }, (_, k) => r * (0.92 + 0.26 * Math.sin((k / n) * TAU * 2 + f) + 0.2 * Math.sin((k / n) * TAU * 3 + g) + (b.random() - 0.5) * 0.24));
  const p = (k: number, q: number, y: number): Vec3 => { const a = (k / n) * TAU; return [Math.cos(a) * reach[k % n] * q * 1.5, y, -Math.sin(a) * reach[k % n] * q * 0.85]; };
  for (let k = 0; k < n; k++) {
    b.use(mix(tone, '#3d4a22', 0.35), { vary: 0.06, snow: 0.8 }).face([p(k, 1, -0.022), p(k + 1, 1, -0.022), p(k + 1, 0.9, 0.01), p(k, 0.9, 0.01)]);
    b.use(tone, { vary: 0.07, snow: 1 }).face([p(k, 0.9, 0.01), p(k + 1, 0.9, 0.01), [0, 0.019, 0]]);
  }
};
function mushroom(b: Builder, x: number, z: number, s: number, cap = '#c8432f', y = 0.01): void {
  b.move(x, y, z, () => {
    b.use('#efe3cb', { vary: 0.03, snow: 0.2 }).lathe([[0.016 * s, -0.02], [0.012 * s, 0.05 * s]], 6);
    b.use(cap, { vary: 0.05, snow: 0.8 }).lathe([[0.012 * s, 0.043 * s], [0.045 * s, 0.045 * s], [0.032 * s, 0.075 * s], [0, 0.088 * s]], 8);
  });
}
/** Une fougère : des palmes qui retombent. */
const fern = (b: Builder, [x, y, z]: Vec3, s = 1): void => {
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + x * 7;
    b.use(FERN[k % 2], { vary: 0.08, sway: 0.03, snow: 0.8 }).blade([x, y, z], [Math.cos(a), 0.95, Math.sin(a)], (0.12 + b.random() * 0.04) * s, 0.046 * s, [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3], 1, 0.03, 0.045 * s);
  }
};
/** Quatre murs de rondins croisés aux angles. */
function crib(b: Builder, w: number, d: number, rows: number, r = 0.036): void {
  b.use('#3a291c', { vary: 0.02, snow: 0 }).move(0, -0.28, 0, () => b.box(w - 0.02, 0.28 + rows * r * 1.8, d - 0.02, { bevel: 0 }));
  for (let k = 0; k < rows; k++) {
    const y = 0.025 + k * r * 1.8;
    for (const s of [-1, 1]) {
      pole(b, [-w / 2 - 0.06, y, (s * d) / 2], [w / 2 + 0.06, y, (s * d) / 2], r, LOG[(k + (s > 0 ? 1 : 0)) % 3], { around: 6, both: true, bend: 0.15 });
      pole(b, [(s * w) / 2, y + r * 0.9, -d / 2 - 0.06], [(s * w) / 2, y + r * 0.9, d / 2 + 0.06], r, LOG[(k * 2 + 1) % 3], { around: 6, both: true, bend: 0.15 });
    }
  }
}
const FLAP = (b: Builder): void => void b.use(HIDE[3], { vary: 0.05, snow: 0 });

const forest = (v: number, stage: Stage = 2): MeshData => {
  const b = new Builder(2111 + v);
  const rim = soil(b, (a) => 0.63 + 0.03 * Math.sin(a * 2 + v * 1.7 + 0.6), LITTER);
  for (const t of [0.12, 0.31, 0.47, 0.63, 0.86]) fern(b, rim(t + v * 0.05, 0.82), 0.95);
  // Le toit est raide : la neige et les branches glissent.
  const [cz, w, d] = [-0.085, 0.7, 0.44];
  const steep: Slope = (q, h) => [q * 0.435, 0.4 + 0.63 * h - 0.03 * Math.sin(h * Math.PI), 0.335 * (1 - h)];
  if (v === 0) {
    if (stage < 2) {
      for (const x of [-1, 1]) for (const z of [-1, 1]) rock(b, x * (w / 2 + 0.01), 0.0, cz + z * (d / 2 + 0.01), 0.07, '#8b877c');
      b.move(0, 0.03, cz, () => crib(b, w, d, stage ? 5 : 1));
      if (stage === 0) {
        pegs(b, (u) => { const [x, z] = ring(0, cz + 0.02, 0.62, 0.5)(u); return [Math.max(-0.48, Math.min(0.48, x)), Math.max(cz - 0.36, Math.min(cz + 0.38, z))]; }, 9, 0.12);
        b.move(0.02, 0.03, cz, () => { for (let k = 0; k < 4; k++) b.use(k % 2 ? RIND.high : RIND.low, { vary: 0.07 }).move(-0.08, 0.02 + k * 0.02, 0, () => b.turn(k * 0.14, () => b.box(0.34, 0.017, 0.2, { bevel: 0.005 }))); });
        pile(b, -0.2, 0.4, 0.25, 8, 0.95);
        b.use('#6b4a30', { vary: 0.04 }).move(0.3, -0.05, 0.4, () => b.lathe([[0.1, 0], [0.085, 0.05], [0.083, 0.17]], 10, { rough: 0.03 }));
        b.use('#dcb27c').move(0.3, 0.12, 0.4, () => b.lathe([[0.083, 0], [0, 0.003]], 10));
        b.move(0.3, 0, 0.4, () => b.turn(0.6, () => b.move(-0.16, 0.36, 0, () => b.roll(-2.07, () => axe(b, 0.33, 1.05)))));
        return b.build();
      }
      b.move(0, 0, cz, () => {
        for (const q of [-0.8, 0, 0.8]) pole(b, [q * 0.435, -0.1, 0], [q * 0.435, 1.01, 0], 0.026, LOG[0]);
        pole(b, [-0.46, 1.01, 0], [0.46, 1.01, 0], 0.024, LOG[2], { both: true });
        both(steep, (roof) => {
          for (let k = 0; k < 6; k++) pole(b, over(roof, (k + 0.5) / 6, -0.02, -0.005), over(roof, (k + 0.5) / 6, 1.0, -0.005), 0.018, k % 2 ? WOOD : WOOD_PALE, { around: 5 });
          for (const h of [0.33, 0.66]) pole(b, over(roof, 0, h, 0.018), over(roof, 1, h, 0.018), 0.011, WOOD_PALE, { around: 4, tip: 'none' });
        });
        cover(b, side(1, steep), { rows: 3, from: 0, to: 0.58, u0: 0.02, u1: 0.42, plank: true, width: 0.13, thick: 0.03, ...RIND });
        cloth(b, pan([0.42, 0.98, 0.0], [0.62, 0.95, 0.03], [0.62, 1.06, 0.03], [0.42, 1.09, 0.0]), 3, 1, () => team(b, 0.05));
      });
      scaffold(b, 0.26, 0.3, 0.02, 0.36, 0.4);
      ladder(b, [-0.2, 0, 0.5], [-0.18, 0.78, 0.05]);
      pile(b, -0.4, 0.33, 0.5, 5, 0.9);
      return b.build();
    }
    b.move(0, 0, cz, () => {
      for (const x of [-1, 1]) for (const z of [-1, 1]) rock(b, x * (w / 2 + 0.01), 0.0, z * (d / 2 + 0.01), 0.07, '#8b877c');
      b.move(0, 0.03, 0, () => crib(b, w, d, 6));
      // Pignons de rondins de plus en plus courts.
      for (const s of [-1, 1]) for (let k = 0; k < 7; k++) {
        const half = 0.335 * (1 - (0.05 + k * 0.066) / 0.63) - 0.03;
        pole(b, [s * (w / 2 - 0.005), 0.455 + k * 0.064, -half], [s * (w / 2 - 0.005), 0.455 + k * 0.064, half], 0.035, LOG[k % 3], { around: 6, both: true, bend: 0.1 });
      }
      both(steep, (roof, s) => {
        cover(b, roof, { rows: 6, plank: true, width: 0.12, thick: 0.038, ...RIND });
        for (const h of [0.3, 0.64]) pole(b, over(roof, -0.02, h, 0.05), over(roof, 1.02, h, 0.05), 0.012, LOG[2], { around: 5, both: true });
        moss(b, roof, s > 0 ? [[0.78, 0.66, 0.085], [0.9, 0.5, 0.06], [0.62, 0.86, 0.07], [0.07, 0.12, 0.07], [0.93, 0.13, 0.075], [0.72, 0.36, 0.05]] : [[0.2, 0.6, 0.1], [0.4, 0.8, 0.085], [0.55, 0.3, 0.09], [0.85, 0.2, 0.08], [0.12, 0.15, 0.07]]);
        // Les rives : deux perches qui se croisent au-dessus du faîte.
        for (const q of [-1, 1]) { const [e, t] = [steep(q * 1.03, -0.06), steep(q * 1.03, 1)]; const o = along(e, t, 1.2); pole(b, [e[0], e[1] + 0.045, e[2] * s], [o[0] + s * 0.012, o[1] + 0.045, o[2] * s], 0.02, LOG[1], { around: 6, both: true }); }
      });
      pole(b, [-0.45, 1.055, 0], [0.45, 1.055, 0], 0.032, LOG[0], { both: true, around: 7 });
      for (const [q, r] of [[0.2, 0.055], [0.6, 0.07], [-0.86, 0.05]]) b.move(q * 0.45, 1.08, 0, () => cushion(b, r));
      strap(b, steep, -0.8, -0.18, 0.24, 0.066, (j) => (j === 1 || j === 3 ? cream(b, 0) : team(b, 0)), 6, 2);
      // L'auvent de la porte et sa ramure.
      b.move(0.13, 0, d / 2, () => {
        b.move(0, 0.03, 0.036, () => entry(b, 0.21, 0.32, { post: LOG[0], beam: LOG[2], sill: '#8d7454' }, () => curtain(b, 0.21, 0.32, () => FLAP(b))));
        for (const s of [-1, 1]) pole(b, [s * 0.165, -0.25, 0.235], [s * 0.16, 0.47, 0.23], 0.022, LOG[1], { around: 7 });
        pole(b, [-0.21, 0.455, 0.23], [0.21, 0.455, 0.23], 0.018, LOG[2], { both: true });
        b.move(0, 0, 0.13, () => b.turn(-Math.PI / 2, () => {
          const hood: Slope = (q, h) => [q * 0.14, 0.45 + 0.19 * h, 0.215 * (1 - h)];
          both(hood, (roof) => cover(b, roof, { rows: 3, plank: true, width: 0.1, thick: 0.026, ...RIND }));
          pole(b, [-0.14, 0.675, 0], [0.17, 0.675, 0], 0.02, LOG[0], { both: true });
          moss(b, side(1, hood), [[0.3, 0.3, 0.05]], 0.036);
        }));
        b.move(0, 0.53, 0.29, () => antlers(b, 0.74));
      });
    });
    pile(b, -0.33, 0.29, 0.0, 7, 0.88);
    b.move(0.51, 0, 0.16, () => {
      b.use('#6b4a30', { vary: 0.04 }).move(0, -0.05, 0, () => b.lathe([[0.09, 0], [0.075, 0.05], [0.073, 0.16]], 10, { rough: 0.03 }));
      b.use('#dcb27c').move(0, 0.11, 0, () => b.lathe([[0.073, 0], [0, 0.003]], 10));
      b.turn(0.9, () => b.move(-0.14, 0.32, 0, () => b.roll(-2.07, () => axe(b, 0.29, 0.95))));
    });
    for (const [x, z, s] of [[-0.18, 0.46, 1.15], [-0.13, 0.5, 0.8], [0.43, 0.4, 1]]) mushroom(b, x, z, s);
    return b.build();
  }
  if (v === 1) {
    // Le toit descend jusqu'au sol : une hutte de bûcherons, tout en écorce.
    const tent: Slope = (q, h) => [q * 0.38, -0.05 + 1.05 * h + 0.035 * Math.sin(h * Math.PI), 0.4 * (1 - h)];
    b.move(0, 0, -0.08, () => b.turn(-Math.PI / 2, () => {
      both(tent, (roof, s) => {
        cover(b, roof, { rows: 8, plank: true, width: 0.125, thick: 0.038, ...RIND });
        for (const h of [0.28, 0.56]) pole(b, over(roof, -0.02, h, 0.052), over(roof, 1.02, h, 0.052), 0.014, LOG[2], { around: 5, both: true });
        moss(b, roof, s > 0 ? [[0.14, 0.16, 0.09], [0.3, 0.42, 0.075], [0.12, 0.72, 0.085], [0.5, 0.1, 0.07], [0.88, 0.2, 0.08], [0.94, 0.62, 0.05]] : [[0.86, 0.16, 0.09], [0.72, 0.42, 0.08], [0.9, 0.74, 0.08], [0.45, 0.12, 0.075], [0.1, 0.22, 0.08], [0.55, 0.62, 0.06]]);
        for (const q of [-1, 1]) { const [e, t] = [tent(q * (q > 0 ? 1.04 : 1), -0.1), tent(q * (q > 0 ? 1.04 : 1), 1)]; const o = along(e, t, q > 0 ? 1.15 : 1.1); pole(b, [e[0], e[1], (e[2] + 0.02) * s], [o[0] + s * 0.014, o[1] + 0.04, o[2] * s], 0.027, LOG[1], { around: 7, both: true }); }
      });
      pole(b, [-0.43, 1.035, 0], [0.46, 1.035, 0], 0.032, LOG[0], { both: true, around: 7 });
      for (const [q, r] of [[-0.7, 0.07], [-0.3, 0.055]]) b.move(q * 0.4, 1.065, 0, () => cushion(b, r));
      strap(b, tent, 0.02, 0.72, 0.36, 0.07, (j) => (j === 1 || j === 4 ? cream(b, 0) : team(b, 0)), 7, 2);
      gable(b, tent, 0.86, -0.2, '#3a291c', { n: 11, r: 0.038, colors: LOG, gap: 0.12, above: 0.42, inset: 0.93 });
      gable(b, tent, -0.88, -0.2, '#3a291c', { n: 10, r: 0.04, colors: LOG, inset: 0.93 });
    }));
    b.move(0, 0.02, 0.285, () => {
      entry(b, 0.22, 0.38, { post: LOG[0], beam: LOG[2], sill: '#8d7454' }, () => curtain(b, 0.22, 0.38, () => FLAP(b)));
      b.move(0, 0.5, 0.055, () => antlers(b, 0.8));
    });
    b.move(-0.34, 0, 0.4, () => b.turn(-0.35, () => stretched(b, 0.25, 0.34, HIDE[0])));
    pile(b, 0.34, 0.35, 0.35, 7, 0.82);
    for (const [x, z, s] of [[0.2, 0.5, 1.1], [0.25, 0.46, 0.75], [-0.5, 0.2, 1]]) mushroom(b, x, z, s, '#d98a3a');
    return b.build();
  }
  // La souche creuse : un géant tombé, et l'on habite ce qui est resté debout.
  const [cx, tz] = [0, -0.07];
  const bark = (k: number, n: number, y: number): Vec3 => {
    const u = k / n;
    const flare = 0.13 * Math.exp(-Math.max(0, y) / 0.1) * (0.75 + 0.25 * Math.cos(u * TAU * 5 + 1.2));
    const r = 0.335 - 0.03 * Math.min(1, Math.max(0, y) / 0.5) + flare + (k % 2 ? 0.02 : -0.012) + 0.012 * Math.sin(u * TAU * 3 + y * 5);
    return [cx + Math.sin(u * TAU) * r, y, tz + Math.cos(u * TAU) * r];
  };
  const heights = [-0.3, 0, 0.07, 0.17, 0.3, 0.44, 0.58];
  for (let k = 0; k < 44; k++) for (let j = 1; j < heights.length; j++) {
    b.use(k % 2 ? '#7d5638' : '#5f412a', { vary: 0.07, snow: 0.3 }).face([bark(k, 44, heights[j - 1]), bark(k + 1, 44, heights[j - 1]), bark(k + 1, 44, heights[j]), bark(k, 44, heights[j])]);
  }
  for (const [u, l] of [[0.13, 0.58], [0.27, 0.61], [0.41, 0.6], [0.58, 0.6], [0.73, 0.61], [0.87, 0.58]]) {
    const at = (r: number, y: number, t = 0): Vec3 => [cx + Math.sin((u + t) * TAU) * r, y, tz * (1 - r) + Math.cos((u + t) * TAU) * r];
    b.use('#6b4a30', { vary: 0.05, snow: 0.5 }).tube([at(0.3, 0.2), at(0.42, 0.1, 0.004), at(0.53, 0.045, 0.014), at(l, -0.04, 0.02)], [0.085, 0.068, 0.045, 0.014], 7);
    if (u > 0.2) b.move(...at(0.44, 0.15, 0.006), () => cushion(b, 0.048));
  }
  const cap = crown({ x: cx, z: tz, rx: 0.455, low: 0.49, high: 1.0, brow: 0.07, belly: 0.05 });
  cover(b, cap, { rows: 6, plank: true, width: 0.115, thick: 0.034, ...RIND });
  b.use(LOG[2], { vary: 0.05 });
  hoop(b, cap, 0.3, 0.011, 0.052);
  collar(b, cap, 0.5, 0.74, 10, 0.078, 0.08);
  moss(b, cap, [[0.09, 0.12, 0.075], [0.2, 0.3, 0.09], [0.34, 0.14, 0.085], [0.5, 0.32, 0.1], [0.66, 0.14, 0.085], [0.8, 0.34, 0.08], [0.93, 0.16, 0.06]]);
  b.use('#6b4a30', { vary: 0.03 }).move(cx, 0.95, tz, () => b.lathe([[0.1, 0], [0.085, 0.05], [0.05, 0.075], [0, 0.085]], 9, { smooth: false, rough: 0.06 }));
  b.move(cx, 1.0, tz, () => antlers(b, 0.62, false));
  // La branche vivante, à droite.
  b.use('#6b4a30', { vary: 0.04, snow: 0.6 }).tube([[0.27, 0.36, 0.03], [0.4, 0.42, 0.1], [0.47, 0.54, 0.13], [0.49, 0.64, 0.12]], [0.045, 0.036, 0.024, 0.01], 7);
  for (const [x, y, z, r] of [[0.5, 0.66, 0.12, 0.09], [0.42, 0.56, 0.2, 0.06]]) {
    b.use('#5f8a36', { sway: 0.03, vary: 0.05 }).move(x, y, z, () => b.ball(r * 0.78, r * 0.66, r * 0.78, { detail: 0, under: 0.6 }));
    for (let k = 0; k < 22; k++) {
      const y1 = 1 - ((k + 0.5) / 22) * 1.7;
      const f = Math.sqrt(Math.max(0, 1 - y1 * y1));
      const n: Vec3 = [Math.cos(k * 2.4) * f, y1, Math.sin(k * 2.4) * f];
      b.use(k % 3 ? '#7fae45' : '#9cc558', { vary: 0.08 }).leaf([x + n[0] * r * 0.8, y + n[1] * r * 0.7, z + n[2] * r * 0.8], n, 0.075, 0.85 + y1 * 0.15, 0.04);
    }
  }
  b.move(cx, 0.015, tz + 0.345, () => entry(b, 0.21, 0.35, { post: LOG[1], beam: LOG[2], sill: '#8d7454' }, () => curtain(b, 0.21, 0.35, () => team(b))));
  // Un œil-de-bœuf, et des amadouviers en étagères.
  for (const u of [0.15, 0.845]) b.move(cx, 0.33, tz, () => b.turn(u * TAU, () => b.move(0, 0, 0.325, () => b.pitch(Math.PI / 2, () => {
    b.use('#c79a66', { vary: 0.04, snow: 0.3 }).lathe([[0.066, 0], [0.066, 0.025], [0.046, 0.03], [0.044, 0.012]], 11);
    b.use(DARK, { snow: 0, vary: 0 }).lathe([[0.05, 0.012], [0, 0.0125]], 11);
  }))));
  for (const [u, y, s] of [[0.75, 0.2, 1.1], [0.77, 0.3, 0.85], [0.735, 0.38, 0.7], [0.3, 0.26, 1], [0.62, 0.3, 1]]) b.turn(u * TAU, () => b.move(0, y, 0.33, () => {
    b.use('#d99a55', { vary: 0.06, snow: 0.8 }).ball(0.075 * s, 0.02 * s, 0.065 * s, { detail: 1, under: 1.25 });
    b.use('#f0dcb4', { vary: 0.03, snow: 0 }).move(0, -0.012 * s, 0, () => b.ball(0.066 * s, 0.014 * s, 0.058 * s, { detail: 0 }));
  }));
  pile(b, -0.42, 0.28, -0.4, 5, 0.8);
  for (const [x, z, s] of [[0.27, 0.45, 1.3], [0.33, 0.41, 0.85], [0.22, 0.5, 0.8]]) mushroom(b, x, z, s);
  basket(b, -0.2, 0.46, 0.75, '#d98a3a');
  return b.build();
};

// ---------------------------------------------------------- montagne

const SCREE: Earth = { top: '#a29a8b', worn: '#b5ad9e', edge: '#7f8a55', deep: '#7c7468' };
const ROCKS = ['#a9a39a', '#bdb6aa', '#cfc8bb', '#99938a'] as const;
const SLATE = ['#7c7f86', '#8b8f96', '#9aa0a6'] as const;
const ALP = ['#7f9148', '#97a758'] as const;
const GOAT = '#ece3d2';

/** Un mur de pierre sèche épais, plus large au pied : des pierres plates posées par assises. */
function bulwark(b: Builder, plan: Plan, u0: number, u1: number, h: number, r: number, lean = 0.08, sink = 0.3): void {
  let far = 0;
  const p = (u: number, y: number): Vec3 => { const [x, z] = plan(u); const k = 1 + lean * (1 - Math.max(0, y) / h); return [x * k, y, z * k]; };
  for (let k = 0; k < 24; k++) far += size(sub(p(u0 + ((k + 1) / 24) * (u1 - u0), 0), p(u0 + (k / 24) * (u1 - u0), 0)));
  const n = Math.round(far / (r * 2.05));
  const rows = Math.max(1, Math.round(h / (r * 1.05)));
  for (let row = -1; row < rows; row++) for (let k = 0; k < n; k++) {
    const u = u0 + ((k + 0.5 + (row % 2 ? 0.25 : -0.25) + (b.random() - 0.5) * 0.2) / n) * (u1 - u0);
    const [q, [x, y, z]] = [r * (row < 0 ? 1.15 : 0.92 + b.random() * 0.22), p(u, row < 0 ? -0.05 : h * ((row + 0.5) / rows))];
    const [e, f] = [p(u + 0.01, 0), p(u - 0.01, 0)];
    b.use(ROCKS[Math.floor(b.random() * 4)], { vary: 0.06, snow: 0.6 }).move(x, y, z, () => b.turn(Math.atan2(f[2] - e[2], e[0] - f[0]), () => b.ball(q * 1.22, q * 0.72, q, { detail: 0, flat: true, rough: 0.12, under: 0.78 })));
  }
  for (let k = 0; k < 20; k++) {
    const [a, c] = [u0 + (k / 20) * (u1 - u0), u0 + ((k + 1) / 20) * (u1 - u0)];
    const quad = [p(a, 0), p(c, 0), p(c, h * 0.94), p(a, h * 0.94)].map(([x, y, z], j): Vec3 => [x, j < 2 ? -sink : y, z]);
    b.use('#7a746a', { vary: 0.03, snow: 0.3 }).face(quad).face([...quad].reverse());
  }
}
/** Des lauzes : dalles plates, inégales, posées à clin. */
function slates(b: Builder, roof: Spot, o: { rows: number; width?: number; thick?: number; from?: number; to?: number; u0?: number; u1?: number }): void {
  const { rows, width = 0.14, thick = 0.026, from = 0, to = 1, u0 = 0, u1 = 1 } = o;
  const r = b.random;
  const cols = Math.max(4, Math.round(18 * (u1 - u0)));
  for (let i = 0; i < cols; i++) for (let k = 0; k < 4; k++) {
    const [a, c, d, e] = [lerp(u0, u1, i / cols), lerp(u0, u1, (i + 1) / cols), lerp(from, to, k / 4), lerp(from, to, (k + 1) / 4)];
    const quad = [roof(a, d), roof(c, d), roof(c, e), roof(a, e)];
    b.use('#4d4e54', { vary: 0, snow: 0 }).face(quad).face(quad.map(([x, y, z]): Vec3 => [x, y - 0.012, z]).reverse(), 0.8);
  }
  const step = (to - from) / rows;
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    const top = Math.min(to + 0.02, v + step * 1.5);
    let far = 0;
    for (let i = 0; i < 16; i++) far += size(sub(roof(lerp(u0, u1, (i + 1) / 16), v), roof(lerp(u0, u1, i / 16), v)));
    const unit1 = (width / Math.max(far, 0.01)) * (u1 - u0);
    for (let u = u0; u < u1 - 1e-4;) {
      let e = u + unit1 * (0.65 + r() * 0.8);
      if (u1 - e < unit1 * 0.5) e = u1;
      const [m, half] = [(u + e) / 2, (e - u) / 2];
      const [foot, head] = [roof(m, v), roof(m, top)];
      const across = sub(roof(m + half, v + step * 0.15), roof(m - half, v + step * 0.15));
      const [w, h, l] = [size(across) * 0.5, size(sub(roof(m + half, top), roof(m - half, top))) * 0.5 + 0.004, size(sub(head, foot))];
      facing(b, head, across, sub(foot, head), () => {
        const [t, y] = [thick * (0.7 + r() * 0.8), thick * (1.5 + r() * 0.5)];
        const j = (): number => (r() - 0.55) * 0.04;
        const low: Vec3[] = [[-w * 0.98, y, l + j()], [-w * (0.3 + r() * 0.3), y * 1.05, l + 0.012 + j()], [w * (0.3 + r() * 0.3), y * 1.05, l + 0.012 + j()], [w * 0.98, y, l + j()]];
        const [hl, hr]: Vec3[] = [[-h, thick * 0.4, 0], [h, thick * 0.4, 0]];
        const tone = SLATE[Math.floor(r() * 3)];
        b.use(tone, { vary: 0.06, snow: 1 }).face([hl, ...low, hr]);
        b.use(mix(tone, '#ffffff', 0.16), { vary: 0.05, snow: 0.5 });
        const under = ([a, q, c]: Vec3): Vec3 => [a, q - t, c];
        for (let i = 0; i < 3; i++) b.face([low[i], under(low[i]), under(low[i + 1]), low[i + 1]]);
        b.use(mix(tone, '#3c3d42', 0.3), { vary: 0.04, snow: 0.3 }).face([hl, [-h, -0.01, 0], under(low[0]), low[0]]).face([hr, low[3], under(low[3]), [h, -0.01, 0]]);
      });
      u = e;
    }
  }
}
/** Une couche de tourbe herbue, épaisse au bord ; `bare` dit où l'herbe ne pousse pas. */
function sod(b: Builder, roof: Spot, nu: number, nv: number, thick: number, tufts: number, bare: (u: number, v: number) => boolean = () => false): void {
  const bump = Array.from({ length: nu * (nv + 1) }, () => 0.6 + b.random() * 0.75);
  // Au faîte, les deux versants se rejoignent au même point.
  const at = (i: number, j: number): Vec3 => {
    const p = roof(i / nu, 1);
    return j === nv ? [p[0], p[1] + thick, p[2]] : over(roof, i / nu, j / nv, thick * bump[(i % nu) * (nv + 1) + j]);
  };
  for (let i = 0; i < nu; i++) {
    const [a, c] = [roof(i / nu, -0.02), roof((i + 1) / nu, -0.02)];
    const [d, e] = [over(roof, i / nu, -0.01, thick * 0.55), over(roof, (i + 1) / nu, -0.01, thick * 0.55)];
    b.use('#5d4630', { vary: 0.07, snow: 0.2 }).face([a, c, e, d]);
    b.use('#7a5f3f', { vary: 0.07, snow: 0.3 }).face([d, e, at(i + 1, 0), at(i, 0)]);
    b.use('#3f3224', { vary: 0, snow: 0 }).face([roof(i / nu, 0.5), roof((i + 1) / nu, 0.5), c, a]);
    for (let j = 0; j < nv; j++) {
      const p = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const tone = mix(ALP[0], '#a4a765', b.random() ** 2 * 0.7);
      b.use(tone, { vary: 0.05, snow: 1 }).face([p[0], p[1], p[2]]).face([p[0], p[2], p[3]]);
    }
  }
  // L'herbe se couche dans la pente, et déborde au bord du toit.
  for (let k = 0; k < tufts; k++) {
    const [u, v] = [(k * 0.618) % 1, k % 3 === 0 ? 0.01 : 0.06 + ((k * 0.37) % 1) * 0.88];
    if (bare(u, v)) continue;
    const [p, n] = [over(roof, u, v, thick * 0.8), normal(roof, u, v)];
    for (let q = 0; q < 4; q++) b.use(q % 2 ? ALP[0] : ALP[1], { vary: 0.12, sway: 0.04, snow: 0.8 }).blade([p[0] + (b.random() - 0.5) * 0.05, p[1], p[2] + (b.random() - 0.5) * 0.05], [n[0] * 0.9 + (b.random() - 0.5) * 0.7, 0.55 - (k % 3 ? 0 : 0.5), n[2] * 0.9 + (b.random() - 0.5) * 0.7], 0.055 + b.random() * 0.03, 0.026, [n[0], 1, n[2]], 0.95, 0.04, 0.02);
    if (k % 9 === 4) b.use(k % 2 ? '#f3d14e' : '#f6efe2', { vary: 0.05, snow: 0.4 }).move(...over(roof, u + 0.01, v, thick + 0.035), () => b.ball(0.014, 0.012, 0.014, { detail: 0 }));
  }
}
/** Une porte de pierre : deux jambages, une dalle en travers, le noir du dedans. */
function gate(b: Builder, w: number, h: number, colors: readonly string[], fire: boolean, draw?: () => void): void {
  entry(b, w, h, { post: colors[0], r: 0.001, tie: colors[0], fire });
  for (const s of [-1, 1]) for (const [k, y] of [0, 0.46].entries()) b.use(colors[(k + (s > 0 ? 1 : 0)) % colors.length], { vary: 0.05, snow: 0.3 }).move(s * (w / 2 + 0.035), y ? h * y : -0.12, 0.015, () => b.turn((b.random() - 0.5) * 0.12, () => b.box(0.075 - k * 0.006, (y ? h * 0.56 : h * 0.46 + 0.12), 0.1, { bevel: 0.014, taper: 0.95 })));
  b.use(colors[1], { vary: 0.03, snow: 0.8 }).move(0, h, 0.022, () => b.roll(0.03, () => b.box(w + 0.2, 0.075, 0.125, { bevel: 0.018 })));
  b.use(colors[2 % colors.length], { vary: 0.04, snow: 0.7 }).move(0, -0.06, 0.08, () => b.box(w + 0.07, 0.09, 0.14, { bevel: 0.02 }));
  draw?.();
}
/** Un crâne de bouquetin, ses grandes cornes annelées ; face à +z. */
function ibex(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    b.use(BONE, { vary: 0.03, snow: 0.3 }).pitch(0.35, () => b.ball(0.04, 0.075, 0.036, { detail: 1, shape: (v) => (v[1] < 0 ? 0.72 : 1) }));
    for (const q of [-1, 1]) {
      b.use('#3a2a20', { snow: 0 }).move(q * 0.023, 0.012, 0.033, () => b.ball(0.011, 0.014, 0.008, { detail: 0 }));
      const horn: Vec3[] = [[q * 0.02, 0.045, 0], [q * 0.052, 0.125, -0.005], [q * 0.115, 0.175, -0.01], [q * 0.18, 0.15, -0.005], [q * 0.205, 0.08, 0.01]];
      b.use('#6f5b48', { vary: 0.04, snow: 0.3 }).tube(horn, [0.031, 0.031, 0.026, 0.018, 0.005], 6);
      for (let k = 0; k < 3; k++) for (const f of [0.25, 0.75]) b.use('#8d7760', { snow: 0.3 }).tube([along(horn[k], horn[k + 1], f - 0.06), along(horn[k], horn[k + 1], f + 0.06)], 0.0335 - k * 0.0045, 6);
    }
  });
}
/** Un contrefort : trois grosses pierres qui poussent contre le mur. */
const buttress = (b: Builder, x: number, z: number, s = 1): void => {
  const l = Math.hypot(x, z) || 1;
  for (const [k, y, r] of [[1, 0.015, 0.1], [0.9, 0.12, 0.085], [0.8, 0.21, 0.068]]) rock(b, x * k, y * s, z * k, r * s, ROCKS[Math.floor(l * 97 + y * 50) % 4], 0);
};
/** Un pan de rocher où la maison s'adosse. */
const outcrop = (b: Builder, x: number, z: number, r: number, h: number): void => {
  for (const [dx, dz, q, t, c] of [[0, 0, 1, 1, '#b4ada2'], [-0.6, 0.35, 0.62, 0.62, '#a29b91'], [0.55, 0.5, 0.52, 0.45, '#c0b9ad']] as const) b.use(c, { vary: 0.05, snow: 1 }).move(x + dx * r, -0.15, z + dz * r, () => b.turn(dx * 3 + 0.4, () => b.lathe([[r * q * 1.08, -0.15], [r * q, h * t * 0.42], [r * q * 0.72, h * t * 0.82], [r * q * 0.3, h * t + 0.13], [0, h * t + 0.15]], 7, { smooth: false, rough: 0.14 })));
};
const heapOf = (b: Builder, x: number, z: number, wide: number, n: number, r: number, colors: readonly string[]): void => {
  for (let k = 0; k < n; k++) {
    const [f, a, q] = [Math.sqrt((k + 0.5) / n), k * 2.4, r * (0.75 + b.random() * 0.5)];
    rock(b, x + Math.sin(a) * f * wide * 0.9, (1 - f) * wide * 0.62 + q * 0.4, z + Math.cos(a) * f * wide * 0.9, q, colors[k % colors.length]);
  }
};
/** Une pile de lauzes prêtes à poser. */
const slabs = (b: Builder, x: number, z: number, n: number, yaw = 0.3): void => {
  for (let k = 0; k < n; k++) b.use(SLATE[k % 3], { vary: 0.05 }).move(x, 0.012 + k * 0.03, z, () => b.turn(yaw + (b.random() - 0.5) * 0.5, () => b.box(0.21 - k * 0.006, 0.027, 0.15, { bevel: 0.006 })));
};

const mountain = (v: number, stage: Stage = 2): MeshData => {
  const b = new Builder(2311 + v);
  const rim = soil(b, (a) => 0.632 + 0.026 * Math.sin(a * 2 + v * 1.9 + 2), SCREE);
  for (let k = 0; k < 9; k++) sprig(b, rim((k + b.random() * 0.7) / 9, 0.94), 0.95, ALP);
  if (v === 0) {
    // La ronde : des murs épais, un toit de lauzes en tas de pierres bien rangé.
    const [cx, cz] = [0.0, -0.08];
    const plan = ring(cx, cz, 0.37);
    const roof = crown({ x: cx, z: cz, rx: 0.475, low: 0.36, high: 0.93, belly: 0.13, brow: 0.05 });
    if (stage === 0) {
      bulwark(b, plan, 0.07, 0.93, 0.07, 0.066, 0.02);
      pegs(b, ring(cx, cz, 0.5), 8);
      heapOf(b, 0.35, 0.36, 0.145, 12, 0.055, ROCKS);
      slabs(b, -0.34, 0.4, 5);
      b.use('#b5ad9e', { vary: 0.03 }).move(cx, 0.03, cz, () => b.lathe([[0.31, 0], [0, 0.012]], 14, { rough: 0.05 }));
      for (let k = 0; k < 4; k++) pole(b, [-0.2, 0.065 + (k === 3 ? 0.045 : 0), -0.2 + (k % 3) * 0.06], [0.2, 0.065 + (k === 3 ? 0.045 : 0), -0.16 + (k % 3) * 0.055], 0.026, k % 2 ? WOOD : WOOD_PALE, { both: true });
      return b.build();
    }
    if (stage === 1) {
      bulwark(b, plan, 0.07, 0.55, 0.38, 0.066);
      bulwark(b, plan, 0.55, 0.78, 0.28, 0.066);
      bulwark(b, plan, 0.78, 0.93, 0.18, 0.066);
      rafters(b, roof, 10, [0.33, 0.66]);
      slates(b, roof, { rows: 3, from: 0, to: 0.46, u0: 0.12, u1: 0.42 });
      scaffold(b, -0.44, 0.14, -0.95, 0.32, 0.34);
      ladder(b, [0.14, 0, 0.52], [0.1, 0.72, 0.1]);
      heapOf(b, 0.42, 0.36, 0.11, 8, 0.05, ROCKS);
      slabs(b, -0.22, 0.47, 4, 0.1);
      cloth(b, pan([0.0, 0.93, cz], [0.2, 0.91, cz + 0.02], [0.2, 1.01, cz + 0.02], [0.0, 1.04, cz]), 3, 1, () => team(b, 0.05));
      return b.build();
    }
    bulwark(b, plan, 0.055, 0.945, 0.4, 0.066);
    for (const u of [0.18, 0.4, 0.62, 0.83]) { const [x, z] = ring(cx, cz * 0.75, 0.515)(u); buttress(b, x, z, 0.95); }
    slates(b, roof, { rows: 7, width: 0.15 });
    collar(b, roof, 0.5, 0.75, 10, 0.075, 0.08);
    // Des pierres tiennent la toile contre le vent.
    for (let k = 0; k < 5; k++) { const p = over(roof, (k + 0.4) / 5, 0.76, 0.09); rock(b, p[0], p[1], p[2], 0.032, ROCKS[k % 4]); }
    b.move(cx, 0.9, cz, () => {
      b.use(SLATE[1], { vary: 0.04 }).lathe([[0.13, 0], [0.13, 0.03], [0, 0.036]], 8, { smooth: false, rough: 0.08 });
      b.use(ROCKS[1], { vary: 0.04 }).move(0.01, 0.034, 0, () => b.lathe([[0.085, 0], [0.09, 0.03], [0, 0.036]], 7, { smooth: false, rough: 0.08 }));
      b.use('#e9e3d6', { vary: 0.03 }).move(0, 0.1, 0, () => b.ball(0.05, 0.06, 0.048, { detail: 1, flat: true, rough: 0.08 }));
    });
    b.move(cx, 0, cz + 0.41, () => gate(b, 0.2, 0.33, [ROCKS[0], ROCKS[2], ROCKS[1]], false, () => curtain(b, 0.2, 0.33, () => b.use(GOAT, { vary: 0.04, snow: 0 }))));
    b.move(cx, 0.46, cz + 0.5, () => ibex(b, 0.9));
    for (const [u, h] of [[0.12, 0.1], [0.3, 0.2], [0.47, 0.08], [0.7, 0.16], [0.9, 0.1]]) sprig(b, over(roof, u, h, 0.035), 0.95, ALP, 5);
    b.move(-0.41, 0, 0.36, () => b.turn(-0.5, () => stretched(b, 0.26, 0.34, GOAT)));
    heapOf(b, 0.42, 0.33, 0.09, 6, 0.045, ROCKS);
    jar(b, 0.25, 0.43, 0.85);
    return b.build();
  }
  if (v === 1) {
    // La longue : une miche de tourbe entre deux murs, adossée au rocher, ses cordes lestées de pierres.
    const [cx, cz] = [-0.03, -0.02];
    const plan: Plan = (u) => { const [s, c] = [Math.sin(u * TAU), Math.cos(u * TAU)]; return [cx + Math.sign(s) * Math.abs(s) ** 0.72 * 0.46, cz + Math.sign(c) * Math.abs(c) ** 0.72 * 0.29]; };
    outcrop(b, 0.31, -0.3, 0.22, 0.86);
    bulwark(b, plan, 0.04, 0.96, 0.31, 0.068, 0.07);
    const loaf: Spot = (u, w) => {
      const [s, c] = [Math.sin(u * TAU), Math.cos(u * TAU)];
      const k = Math.cos((Math.min(1, Math.max(-0.1, w)) * Math.PI) / 2);
      const e = Math.sign(s) * Math.abs(s) ** 0.72;
      return [cx + e * (0.17 * k + 0.31), (w < 0 ? 0.3 + w * 0.8 : 0.3 + 0.36 * Math.sin((w * Math.PI) / 2) ** 0.85) + 0.03 * Math.abs(e) ** 3 * w + 0.07 * Math.exp(-((away(u, 0) / 0.09) ** 2)) * k, cz + Math.sign(c) * Math.abs(c) ** 0.72 * 0.35 * k];
    };
    sod(b, loaf, 28, 5, 0.075, 84, (u, w) => w > 0.25 && Math.min(away(u, 0), away(u, 0.5)) < 0.09);
    const back = (u: number): number => 0.5 - u;
    throwOver(b, [(u, w) => loaf(lerp(-0.06, 0.06, u), w), (u, w) => loaf(lerp(0.44, 0.56, u), w)], 0.26, 0.105, (j) => (j === 1 || j === 3 ? cream(b, 0) : team(b, 0)), 6, 2);
    for (const u of [-0.13, -0.082, 0.082, 0.13]) {
      const line = [0, 0.2, 0.42, 0.66, 0.9].map((w) => over(loaf, u, w, 0.092));
      const rear = [0.9, 0.66, 0.42, 0.2, 0].map((w) => over(loaf, back(u), w, 0.092));
      b.use(ROPE, { vary: 0.04, snow: 0.5 }).tube([...line, ...rear], 0.0095, 4);
      for (const p of [line[0], rear[4]]) {
        const o = Math.sign(p[2] - cz);
        b.use(ROPE, { snow: 0.3 }).tube([p, [p[0], p[1] - 0.1, p[2] + o * 0.012]], 0.0085, 4);
        rock(b, p[0], p[1] - 0.13, p[2] + o * 0.015, 0.045, ROCKS[Math.floor(b.random() * 4)]);
      }
    }
    // Le trou à fumée, coiffé d'une dalle.
    b.move(cx + 0.27, 0.735, cz, () => {
      for (let k = 0; k < 6; k++) rock(b, Math.sin(k * 1.05) * 0.055, 0.03 + (k % 2) * 0.03, Math.cos(k * 1.05) * 0.055, 0.035, ROCKS[k % 4]);
      b.use(SLATE[2], { vary: 0.04 }).move(0, 0.085, 0, () => b.roll(0.12, () => b.lathe([[0.095, 0], [0.095, 0.022], [0, 0.026]], 7, { smooth: false, rough: 0.1 })));
    });
    b.move(cx, 0, cz + 0.325, () => gate(b, 0.2, 0.3, [ROCKS[0], ROCKS[2], ROCKS[1]], false, () => curtain(b, 0.2, 0.3, () => b.use(GOAT, { vary: 0.04, snow: 0 }))));
    b.move(cx, 0.41, cz + 0.43, () => ibex(b, 0.8));
    // Un muret de jardin et son herbe rase.
    bulwark(b, (u) => [lerp(-0.545, -0.24, u), 0.33 + 0.19 * Math.sin(u * 1.9)], 0, 1, 0.09, 0.045, 0, 0.2);
    for (let k = 0; k < 4; k++) sprig(b, [-0.42 + k * 0.07, 0.02, 0.36 + (k % 2) * 0.05], 1, ALP);
    basket(b, 0.29, 0.42, 0.85, '#efe7d6');
    rock(b, 0.46, 0.02, 0.33, 0.06, ROCKS[2], 1);
    return b.build();
  }
  // Le pignon à redents : le vent bute sur les murs, le toit se tient à l'abri entre eux.
  const cz = -0.075;
  const lee: Slope = (q, h) => [q * 0.33, 0.37 + 0.45 * h, 0.35 * (1 - h)];
  b.move(0, 0, cz, () => {
    for (const s of [-1, 1]) bulwark(b, (u) => [lerp(-0.34, 0.34, u), s * 0.265], s > 0 ? 0 : 0, 1, 0.37, 0.064, 0);
    both(lee, (roof) => slates(b, roof, { rows: 5, width: 0.15 }));
    b.use(SLATE[2], { vary: 0.05 });
    for (const k of [0, 4]) b.move(-0.27 + k * 0.135, 0.835, 0, () => b.turn(Math.PI / 2, () => b.pitch((b.random() - 0.5) * 0.12, () => b.box(0.15, 0.035, 0.142, { bevel: 0.008 }))));
    for (const s of [-1, 1]) {
      const course = 0.118;
      for (let k = -1; k < 8; k++) {
        const half = k < 3 ? 0.355 - Math.max(0, k) * 0.004 : 0.355 - (k - 2) * 0.061;
        const n = Math.max(1, Math.round((half * 2) / 0.17));
        for (let i = 0; i < n; i++) {
          const w = (half * 2) / n;
          b.use(ROCKS[Math.floor(b.random() * 4)], { vary: 0.05, snow: 0.6 }).move(s * (0.395 + (b.random() - 0.5) * 0.012), k < 0 ? -0.3 : k * course, -half + (i + 0.5) * w, () => b.box(0.135, k < 0 ? 0.31 : course - 0.004, w - 0.006, { bevel: 0.014 }));
        }
        // Une dalle sur chaque marche.
        if (k >= 3) for (const q of k === 7 ? [0] : [-1, 1]) b.use(SLATE[k % 3], { vary: 0.05 }).move(s * 0.395, (k + 1) * course, q * (half - 0.028), () => b.box(0.165, 0.022, k === 7 ? 0.14 : 0.085, { bevel: 0 }));
      }
    }
    strap(b, lee, -0.42, 0.42, 0.12, 0.066, (j) => (j === 1 || j === 3 ? cream(b, 0) : team(b, 0)), 6, 3);
    for (const q of [-0.32, 0, 0.32]) { const p = over(side(1, lee), (q + 1) / 2, 0.17, 0.085); rock(b, p[0], p[1], p[2], 0.036, ROCKS[2]); }
    b.move(0, 0, 0.31, () => gate(b, 0.2, 0.31, [ROCKS[0], ROCKS[2], ROCKS[1]], false, () => curtain(b, 0.2, 0.31, () => b.use(GOAT, { vary: 0.04, snow: 0 }))));
  });
  for (const [x, z] of [[-0.5, 0.24], [0.5, 0.24], [-0.5, -0.29]]) buttress(b, x, z, 0.9);
  b.move(0.395, 0.4, cz + 0.375, () => ibex(b, 0.8));
  // Une peau de chèvre sèche contre le mur, une marche, un banc de pierre.
  b.move(-0.33, 0, 0.43, () => b.turn(-0.35, () => stretched(b, 0.25, 0.32, GOAT)));
  b.use(ROCKS[2], { vary: 0.04 }).move(0.33, 0.07, 0.36, () => b.turn(-0.2, () => b.box(0.27, 0.035, 0.12, { bevel: 0.01 })));
  for (const x of [0.24, 0.42]) rock(b, x, 0.035, 0.36, 0.05, ROCKS[0]);
  for (const [x, z] of [[0.02, 0.53], [0.05, 0.42]]) b.use(ROCKS[2], { vary: 0.05 }).move(x, 0.012, z, () => b.lathe([[0.09, 0], [0.085, 0.022], [0, 0.026]], 7, { smooth: false, rough: 0.1 }));
  jar(b, 0.17, 0.46, 0.75);
  return b.build();
};

// ------------------------------------------------------------ volcan

const ASH: Earth = { top: '#4d4544', worn: '#64554e', edge: '#3f3836', deep: '#2d282a' };
const BASALT = ['#2f2c33', '#3c3840', '#4a464e'] as const;
const JOINT = '#a39689';
const RUST = '#8e4a32';
const EMBER = '#ff7a2a';
const SCORCHED = { low: '#4b3a2c', high: '#8f7450' } as const;

const dome = (x: number, z: number, r: number, h: number, bulge = 0): Spot => (u, v) => {
  const a = (Math.min(1, v) * Math.PI) / 2;
  const c = Math.cos(a) * (1 + bulge * Math.sin(2 * a));
  return [x + Math.sin(u * TAU) * r * c, h * Math.sin(a), z + Math.cos(u * TAU) * r * c];
};
/** Des blocs taillés le long d'une surface, chacun bombé, sur un lit de mortier clair. */
function blocks(b: Builder, roof: Spot, o: { rows: number; width?: number; lift?: number; from?: number; to?: number; u0?: number; u1?: number; joint?: string }): void {
  const { rows, width = 0.15, lift = 0.036, from = 0, to = 1, u0 = 0, u1 = 1, joint = JOINT } = o;
  const r = b.random;
  const cols = Math.max(4, Math.round(24 * (u1 - u0)));
  const step = (to - from) / rows;
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    let far = 0;
    for (let i = 0; i < cols; i++) {
      const [a, c] = [lerp(u0, u1, i / cols), lerp(u0, u1, (i + 1) / cols)];
      b.use(joint, { vary: 0.03, snow: 0.4 }).face([roof(a, v), roof(c, v), roof(c, v + step), roof(a, v + step)]);
      far += size(sub(roof(c, v + step * 0.5), roof(a, v + step * 0.5)));
    }
    const n = Math.max(3, Math.round(far / width));
    const wide = (u1 - u0) / n;
    const [gu, gv] = [(0.011 / (far / n)) * wide, (0.011 / size(sub(roof(u0, v + step), roof(u0, v)))) * step];
    const cuts = Array.from({ length: n + 1 }, (_, i) => u0 + (i + (k % 2 ? 0.5 : 0) + (r() - 0.5) * 0.3) * wide);
    cuts[n] = cuts[0] + (u1 - u0);
    for (let i = 0; i < n; i++) {
      const [a, c, d, e] = [cuts[i] + gu, cuts[i + 1] - gu, v + gv, v + step - gv];
      const base = [roof(a, d), roof(c, d), roof(c, e), roof(a, e)];
      const [m, out, l] = [roof((a + c) / 2, (d + e) / 2), normal(roof, (a + c) / 2, (d + e) / 2), lift * (0.7 + r() * 0.6)];
      const face = base.map((p): Vec3 => { const q = along(p, m, 0.16); return [q[0] + out[0] * l, q[1] + out[1] * l, q[2] + out[2] * l]; });
      const tone = BASALT[Math.floor(r() * 3)];
      b.use(tone, { vary: 0.07, snow: 0.9 }).face(face);
      b.use(mix(tone, '#6b6670', 0.22), { vary: 0.05, snow: 0.6 });
      for (let q = 0; q < 4; q++) b.face([base[q], base[(q + 1) % 4], face[(q + 1) % 4], face[q]]);
    }
  }
}
/** Une colonne de basalte, à six pans inégaux, sa tête plus claire. */
function column(b: Builder, x: number, z: number, h: number, r: number, color: string = BASALT[Math.floor(b.random() * 3)]): void {
  b.move(x, 0, z, () => b.turn(b.random() * 1.05, () => {
    b.use(color, { vary: 0.05, snow: 0.5 }).lathe([[r, -0.3], [r * 0.98, h - 0.012]], 6, { smooth: false, rough: 0.05 });
    b.use(mix(color, '#7a757f', 0.4), { vary: 0.05, snow: 1 }).lathe([[r * 1.0, h - 0.014], [r * 0.8, h], [0, h + 0.004]], 6, { smooth: false });
  }));
}
/** L'ouverture en arc : le noir, puis la braise au fond. */
function maw(b: Builder, w: number, h: number): void {
  const arc = (k: number, y: number): Array<readonly [number, number]> => [[-w * k, 0.004], [w * k, 0.004], [w * k, h * y * 0.5], [w * k * 0.72, h * y * 0.84], [0, h * y], [-w * k * 0.72, h * y * 0.84], [-w * k, h * y * 0.5]];
  b.use('#1c1216', { snow: 0, vary: 0 }).slab(arc(0.5, 1), 0.03);
  b.use('#6d2014', { glow: 2, snow: 0, vary: 0 }).move(0, 0, 0.004, () => b.slab(arc(0.41, 0.66), 0.028));
  b.use('#c9421c', { glow: 2, snow: 0, vary: 0 }).move(0, 0, 0.007, () => b.slab(arc(0.32, 0.44), 0.027));
  b.use(EMBER, { glow: 2, snow: 0, vary: 0 }).move(0, 0, 0.01, () => b.slab(arc(0.21, 0.25), 0.026));
}
/** Un arc de claveaux autour d'une ouverture. */
const voussoirs = (b: Builder, w: number, h: number, n = 7, s = 0.08): void => {
  for (let k = 0; k < n; k++) {
    const a = (k / (n - 1)) * Math.PI;
    const [x, y] = [Math.cos(a) * (w / 2 + s * 0.42), h * 0.5 + Math.sin(a) * (h * 0.5 + s * 0.42)];
    b.use(BASALT[(k * 2) % 3], { vary: 0.07, snow: 0.6 }).move(x, y, 0.015, () => b.roll(a - Math.PI / 2, () => b.box(((Math.PI * (w + h)) / 4 / (n - 1)) * 1.02, s, 0.1, { bevel: 0.013, middle: true, taper: 1.12, taperZ: 1 })));
  }
  for (const q of [-1, 1]) b.use(BASALT[1], { vary: 0.06, snow: 0.4 }).move(q * (w / 2 + s * 0.42), -0.12, 0.015, () => b.box(s * 1.08, 0.1 + h * 0.5, 0.105, { bevel: 0.013 }));
};
/** Un soupirail rougeoyant dans une paroi. */
const eyelet = (b: Builder, roof: Spot, u: number, v: number, r = 0.045, lift = 0.02): void => {
  facing(b, over(roof, u, v, lift), sub(roof(u + 0.01, v), roof(u - 0.01, v)), sub(roof(u, v - 0.02), roof(u, v + 0.02)), () => {
    b.use('#5b555f', { vary: 0.05, snow: 0.5 }).lathe([[r * 1.6, -0.01], [r * 1.45, 0.032], [r, 0.034], [r * 0.95, 0.01]], 8, { smooth: false, rough: 0.05 });
    b.use('#c9421c', { glow: 2, snow: 0, vary: 0 }).lathe([[r, 0.012], [r * 0.5, 0.013]], 8);
    b.use(EMBER, { glow: 2, snow: 0, vary: 0 }).lathe([[r * 0.5, 0.013], [0, 0.0135]], 8);
  });
};
/** Des éclats d'obsidienne. */
const shards = (b: Builder, x: number, z: number, n: number, s = 1): void => {
  for (let k = 0; k < n; k++) b.use(k % 3 === 1 ? '#3a3146' : '#1a1620', { vary: 0.12, snow: 0.5 }).move(x + Math.cos(k * 2.4) * 0.028 * Math.sqrt(k) * s, 0, z + Math.sin(k * 2.4) * 0.028 * Math.sqrt(k) * s, () => b.turn(k * 1.9, () => b.pitch(0.18 + (k % 3) * 0.12, () => b.lathe([[0.026 * s, -0.03], [0.022 * s, 0.05 * s], [0, (0.11 + b.random() * 0.06) * s]], 4, { smooth: false }))));
};
/** Une coupole de terre rouge, lissée en côtes. */
function ribbed(b: Builder, roof: Spot, from: number, to: number, ribs: number, color = RUST): void {
  const n = ribs * 2;
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) {
    const p = (q: number, w: number): Vec3 => over(roof, (i + q) / n, lerp(from, to, (k + w) / 5), (i + q) % 2 ? 0.044 : 0.022);
    b.use(mix(color, '#b8694a', k * 0.11 + (i % 2 ? 0.1 : 0)), { vary: 0.03, snow: 0.8 }).face([p(0, 0), p(1, 0), p(1, 1), p(0, 1)]);
  }
}

const volcano = (v: number, stage: Stage = 2): MeshData => {
  const b = new Builder(2411 + v);
  const rim = soil(b, (a) => 0.632 + 0.028 * Math.sin(a * 2 + v * 2.1 + 0.4), ASH);
  for (let k = 0; k < 7; k++) { const p = rim((k + 0.3 + b.random() * 0.5) / 7, 0.88, 0.01); rock(b, p[0], p[1], p[2], 0.025 + b.random() * 0.025, k % 3 ? BASALT[k % 3] : RUST); }
  if (v === 0) {
    // La ronde : un dôme bas de blocs noirs, un court couloir contre la cendre, une coiffe de paille roussie.
    const [cx, cz] = [0, -0.12];
    const vault = dome(cx, cz, 0.44, 0.66, 0.1);
    if (stage === 0) {
      blocks(b, vault, { rows: 1, from: 0, to: 0.13, width: 0.17, u0: 0.07, u1: 0.93 });
      b.use('#5c4e49', { vary: 0.03 }).move(cx, 0.03, cz, () => b.lathe([[0.42, 0], [0, 0.012]], 16));
      pegs(b, ring(cx, cz + 0.03, 0.53, 0.52), 8);
      for (let k = 0; k < 5; k++) b.move(0.3 + (k % 3) * 0.02, 0.045 + (k > 2 ? 0.075 : 0), 0.33 + ((k % 3) - (k > 2 ? 0.5 : 1)) * -0.085, () => b.turn(0.4, () => b.roll(Math.PI / 2, () => b.move(0, -0.13, 0, () => b.use(BASALT[k % 3], { vary: 0.05 }).lathe([[0, 0], [0.043, 0], [0.043, 0.26], [0, 0.262]], 6, { smooth: false })))));
      heapOf(b, -0.34, 0.36, 0.13, 10, 0.05, [RUST, '#a55a3c', '#7c3f2b']);
      heapOf(b, 0.02, -0.12, 0.13, 8, 0.055, BASALT);
      return b.build();
    }
    if (stage === 1) {
      rafters(b, vault, 11, [0.62, 0.84], 0.94);
      blocks(b, vault, { rows: 3, from: 0, to: 0.36, width: 0.16, u0: 0.07, u1: 0.93 });
      blocks(b, vault, { rows: 2, from: 0.36, to: 0.6, width: 0.16, u0: 0.44, u1: 0.8 });
      for (const s of [-1, 1]) column(b, cx + s * 0.15, cz + 0.45, 0.24 + s * 0.04, 0.05);
      scaffold(b, 0.45, 0.04, 1.35, 0.32, 0.34);
      ladder(b, [-0.22, 0, 0.46], [-0.16, 0.66, 0.06]);
      heapOf(b, 0.27, 0.43, 0.1, 7, 0.05, BASALT);
      heapOf(b, -0.44, 0.3, 0.08, 5, 0.045, [RUST, '#a55a3c']);
      cloth(b, pan([cx, 0.68, cz], [cx + 0.2, 0.66, cz + 0.02], [cx + 0.2, 0.77, cz + 0.02], [cx, 0.79, cz]), 3, 1, () => team(b, 0.05));
      return b.build();
    }
    blocks(b, vault, { rows: 4, from: 0, to: 0.46, width: 0.155 });
    blocks(b, vault, { rows: 1, from: 0.46, to: 0.72, lift: 0.004 });
    b.move(cx, 0, cz + 0.42, () => {
      b.turn(-Math.PI / 2, () => both((q, h) => { const a = (h * Math.PI) / 2; return [q * 0.12, 0.35 * Math.sin(a), 0.165 * Math.cos(a) * (1 + 0.1 * Math.sin(2 * a))]; }, (roof) => blocks(b, roof, { rows: 3, width: 0.12, lift: 0.028 })));
      b.move(0, 0, 0.115, () => { maw(b, 0.23, 0.31); voussoirs(b, 0.23, 0.3, 7, 0.085); });
      b.use('#5b555f', { vary: 0.04, snow: 0.7 }).move(0, -0.05, 0.2, () => b.box(0.28, 0.08, 0.12, { bevel: 0.02 }));
    });
    const straw = crown({ x: cx, z: cz, rx: 0.315, low: 0.52, high: 0.89, belly: 0.1 });
    collar(b, vault, 0.43, 0.61, 14, 0.062, 0.055);
    cover(b, straw, { rows: 4, width: 0.085, thick: 0.036, ...SCORCHED });
    plume(b, straw(0, 0.97), 1.05, '#5f4a35', '#a58860');
    for (const u of [0.2, 0.38, 0.62, 0.8]) eyelet(b, vault, u, 0.25);
    for (const [x, z, h] of [[-0.45, 0.24, 0.28], [-0.52, 0.16, 0.2], [-0.4, 0.32, 0.17], [-0.5, 0.29, 0.12]]) column(b, x, z, h, 0.052);
    shards(b, 0.39, 0.34, 7);
    jar(b, 0.24, 0.45, 0.8, '#7c3f2b');
    return b.build();
  }
  if (v === 1) {
    // La colonnade : on a refermé un cirque d'orgues de basalte, et couvert.
    const [cx, cz] = [0, -0.06];
    const plan = ring(cx, cz, 0.375);
    b.use('#26222a', { vary: 0, snow: 0 }).move(cx, 0, cz, () => b.lathe([[0.36, -0.2], [0.36, 0.38]], 16));
    for (let k = 0; k < 20; k++) {
      const u = (k + 0.5) / 20;
      if (away(u, 0) < 0.06) continue;
      const [x, z] = plan(u);
      column(b, x, z, 0.33 + b.random() * 0.1, 0.062);
    }
    for (let k = 0; k < 9; k++) { const u = 0.13 + (k / 8) * 0.74 + (b.random() - 0.5) * 0.03; const [x, z] = ring(cx, cz * 0.8, 0.49 + (k % 2) * 0.05)(u); column(b, x, z, 0.1 + b.random() * 0.16, 0.055); }
    // Les grandes orgues, derrière.
    for (const [x, z, h] of [[-0.3, -0.35, 0.72], [-0.2, -0.43, 0.9], [-0.09, -0.46, 0.76], [-0.38, -0.26, 0.55], [-0.29, -0.46, 0.6], [0.02, -0.5, 0.58]]) column(b, x, z, h, 0.063);
    const roof = crown({ x: cx + 0.02, z: cz + 0.02, rx: 0.455, low: 0.38, high: 0.8, belly: 0.17, brow: 0.05 });
    cover(b, roof, { rows: 6, width: 0.095, thick: 0.038, ...SCORCHED });
    b.use('#6b5338', { vary: 0.05 });
    hoop(b, roof, 0.3, 0.011, 0.062);
    collar(b, roof, 0.44, 0.7, 12, 0.1, 0.08);
    // Au faîte, une bouche de terre rouge où l'on voit le feu.
    b.move(cx + 0.02, 0.83, cz + 0.02, () => {
      b.use(RUST, { vary: 0.03, snow: 0.5 }).lathe([[0.13, -0.05], [0.105, 0.04], [0.085, 0.1], [0.06, 0.1], [0.055, 0.07]], 11, { rough: 0.05 });
      b.use(EMBER, { glow: 2, snow: 0, vary: 0 }).move(0, 0.072, 0, () => b.lathe([[0.058, 0], [0, 0.002]], 10));
    });
    for (const s of [-1, 1]) column(b, cx + s * 0.17, cz + 0.4, 0.35, 0.055, BASALT[2]);
    b.move(cx, 0, cz + 0.39, () => maw(b, 0.24, 0.345));
    b.move(cx - 0.25, 0.392, cz + 0.425, () => b.roll(-Math.PI / 2 - 0.02, () => b.use(BASALT[1], { vary: 0.04 }).lathe([[0, 0], [0.05, 0], [0.05, 0.5], [0, 0.502]], 6, { smooth: false })));
    b.use('#5b555f', { vary: 0.04, snow: 0.7 }).move(cx, -0.05, cz + 0.49, () => b.box(0.27, 0.08, 0.12, { bevel: 0.02 }));
    shards(b, -0.36, 0.42, 8, 1.1);
    basket(b, 0.34, 0.41, 0.8, '#8e4a32');
    return b.build();
  }
  // Les jumelles : pied de basalte, coupoles de terre rouge en côtes, un cratère au sommet.
  for (const [x, z, r, h, n] of [[-0.12, -0.11, 0.37, 0.84, 13], [0.29, 0.09, 0.235, 0.52, 9]]) {
    const hive = dome(x, z, r, h, 0.06);
    blocks(b, hive, { rows: r > 0.3 ? 3 : 2, from: 0, to: 0.3, width: 0.145 });
    ribbed(b, hive, 0.29, 0.87, n);
    collar(b, hive, 0.46, 0.66, n > 10 ? 10 : 8, 0.07, 0.07);
    const top = hive(0, 0.86);
    b.move(x, top[1], z, () => {
      const q = r * 0.3;
      b.use('#3c3840', { vary: 0.05, snow: 0.7 }).lathe([[q * 1.45, -0.03], [q * 1.2, 0.045], [q * 0.92, 0.05], [q * 0.85, 0.015]], 9, { smooth: false, rough: 0.07 });
      b.use('#c9421c', { glow: 2, snow: 0, vary: 0 }).move(0, 0.018, 0, () => b.lathe([[q * 0.9, 0], [q * 0.55, 0.001]], 9));
      b.use(EMBER, { glow: 2, snow: 0, vary: 0 }).move(0, 0.019, 0, () => b.lathe([[q * 0.55, 0], [0, 0.002]], 9));
    });
    if (r > 0.3) for (const u of [0.76, 0.56, 0.4]) eyelet(b, hive, u, 0.2, 0.042, 0.03);
    else eyelet(b, hive, 0.05, 0.22, 0.04, 0.03);
  }
  b.move(-0.12, 0, 0.275, () => {
    maw(b, 0.22, 0.32);
    voussoirs(b, 0.22, 0.31, 7, 0.085);
    b.use('#5b555f', { vary: 0.04, snow: 0.7 }).move(0, -0.05, 0.09, () => b.box(0.27, 0.08, 0.12, { bevel: 0.02 }));
  });
  for (const [x, z, h] of [[0.36, -0.28, 0.42], [0.28, -0.35, 0.3], [0.44, -0.21, 0.24], [0.37, -0.38, 0.18]]) column(b, x, z, h, 0.056);
  shards(b, -0.42, 0.3, 8, 1.1);
  jar(b, 0.1, 0.38, 0.95, '#7c3f2b');
  jar(b, 0.19, 0.42, 0.7);
  return b.build();
};

// ------------------------------------------------------------ rivage

const SAND: Earth = { top: '#dfc896', worn: '#ecd9b0', edge: '#cbb37c', deep: '#ab8f5e' };
const DRIFT = ['#c9bfae', '#d8cfc0', '#e6dfd0', '#b9ae9c'] as const;
const DUNE = ['#a3b06c', '#c6cc8e'] as const;
const PEARL = ['#f0c9b4', '#f7e6d6', '#e9a98f'] as const;
const sail = (b: Builder, sway = 0.004): void => void b.use('#ede3cd', { vary: 0.025, snow: 0.6, sway });

/** Un tronc rejeté par la mer : blanchi, un peu tors, les bouts usés. */
function spar(b: Builder, from: Vec3, to: Vec3, r: number, color: string = DRIFT[Math.floor(b.random() * 4)], around = 6): void {
  const j = (f: number): Vec3 => { const p = along(from, to, f); return [p[0] + (b.random() - 0.5) * r * 0.9, p[1] + (b.random() - 0.5) * r * 0.5, p[2] + (b.random() - 0.5) * r * 0.9]; };
  b.use(color, { vary: 0.04, snow: 0.5 }).tube([from, j(0.35), j(0.7), to], [r * 1.1, r, r * 0.97, r * 0.82], around);
  for (const [end, start, k] of [[to, from, 0.82], [from, to, 1.1]] as Array<[Vec3, Vec3, number]>) b.use('#f1eadc', { vary: 0.04, snow: 0.5 }), upright(b, end, [end[0] * 2 - start[0], end[1] * 2 - start[1], end[2] * 2 - start[2]], () => b.lathe([[r * k, -0.001], [0, r * 0.4]], around));
}
/** Une coquille Saint-Jacques, posée sur sa charnière, bombée vers +y. */
function scallop(b: Builder, [x, y, z]: Vec3, s: number, yaw = 0, tilt = 0, color: string = PEARL[Math.floor(b.random() * 3)]): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.pitch(tilt, () => {
    const p = (k: number): Vec3 => { const a = ((k / 7) - 0.5) * 2.5; return [Math.sin(a) * s, k % 2 ? s * 0.34 : s * 0.12, Math.cos(a) * s]; };
    for (let k = 0; k < 7; k++) b.use(k % 2 ? color : mix(color, '#ffffff', 0.4), { vary: 0.03, snow: 0.3 }).face([[0, s * 0.3, 0], p(k), p(k + 1)]).face([[0, 0, 0], p(k + 1), p(k)], 0.7);
  })));
}
/** Un filet à mailles en losange le long d'une surface ; des flotteurs sur la ralingue du bas. */
function net(b: Builder, lay: Spot, n: number, rows: number, floats: number, color = '#7d7258'): void {
  for (const dir of [1, -1]) for (let k = -rows; k <= n; k++) {
    const path: Vec3[] = [];
    for (let j = 0; j <= rows; j++) { const u = (dir > 0 ? k + j : n - k - j) / n; if (u > -1e-6 && u < 1 + 1e-6) path.push(lay(u, j / rows)); }
    if (path.length > 1) b.use(color, { vary: 0.05, snow: 0.5 }).tube(path, 0.0052, 3);
  }
  for (const v of [0, 1]) b.use(ROPE, { vary: 0.03, snow: 0.5 }).tube(Array.from({ length: n + 1 }, (_, k) => lay(k / n, v)), 0.0085, 4);
  for (let k = 0; k < floats; k++) b.use(k % 2 ? '#d9833f' : '#c79a66', { vary: 0.05, snow: 0.6 }).move(...lay((k + 0.5) / floats, 0), () => b.ball(0.027, 0.022, 0.022, { detail: 0 }));
}
/** Une vertèbre de baleine, pour s'asseoir. */
const vertebra = (b: Builder, x: number, z: number, yaw: number, s = 1): void => void b.move(x, 0, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
  b.use(BONE, { vary: 0.03, snow: 0.6 }).lathe([[0.07, -0.02], [0.058, 0.045], [0.072, 0.1], [0, 0.104]], 9);
  for (const a of [0, 2.1, 4.2]) b.turn(a, () => b.move(0, 0.045, 0.06, () => b.box(0.05, 0.028, 0.12, { bevel: 0.008, middle: true, taperZ: 1 })));
})));
/** Une étoile de mer. */
const starfish = (b: Builder, x: number, y: number, z: number, s: number): void => {
  b.use('#e2764a', { vary: 0.05, snow: 0.4 });
  for (let k = 0; k < 5; k++) {
    const [a, c] = [(k / 5) * TAU, TAU / 10];
    const p = (q: number, r: number, h: number): Vec3 => [x + Math.sin(q) * r, y + h, z + Math.cos(q) * r];
    b.face([p(0, 0, s * 0.3), p(a - c, s * 0.36, 0), p(a, s, 0)]).face([p(0, 0, s * 0.3), p(a, s, 0), p(a + c, s * 0.36, 0)]);
  }
};

const coast = (v: number, stage: Stage = 2): MeshData => {
  const b = new Builder(2511 + v);
  const rim = soil(b, (a) => 0.632 + 0.026 * Math.sin(a * 2 + v * 2.3 + 1.1), SAND);
  for (let k = 0; k < 6; k++) sprig(b, rim((k + b.random() * 0.7) / 6, 0.83), 1.4, DUNE, 6);
  if (v === 0) {
    // Les côtes d'une baleine portent la toile ; ses mâchoires font la porte.
    const [cz, half, wide, high] = [-0.12, 0.36, 0.385, 0.9];
    const hull: Slope = (q, h) => [q * half, high * h, wide * (1 - Math.max(0, h) ** 2.1)];
    const rib = (q: number): void => both(hull, (roof, s) => {
      const u = (s * q + 1) / 2;
      const far = 1.13 + 0.035 * Math.sin(q * 5);
      bones(b, [-0.12, 0.12, 0.34, 0.56, 0.78, 0.95, far].map((h, k) => over(roof, u, h, k < 6 ? 0.02 : 0.01)), [0.03, 0.032, 0.03, 0.028, 0.024, 0.019, 0.006], 7);
    });
    const inside = (draw: () => void): void => void b.move(0, 0, cz, () => b.turn(-Math.PI / 2, draw));
    if (stage === 0) {
      for (const [k, q] of [-1, -1 / 3, 1 / 3, 1].entries()) for (const s of [-1, 1]) { rock(b, s * wide + s * 0.03, 0.01, cz + q * half * 0.93, 0.055, '#b9b2a4'); rock(b, s * wide - s * 0.04, 0.01, cz + q * half + 0.05, 0.045, k % 2 ? '#cfc8b8' : '#a8a296'); }
      pegs(b, (u) => { const [x, z] = ring(0, cz + 0.02, 0.6, 0.53)(u); return [Math.max(-0.46, Math.min(0.46, x)), Math.max(cz - 0.39, z)]; }, 8, 0.12);
      for (let k = 0; k < 3; k++) bones(b, [[-0.2 + k * 0.1, 0.035, -0.36], [-0.24 + k * 0.1, 0.05, -0.16], [-0.17 + k * 0.1, 0.05, 0.04], [-0.04 + k * 0.1, 0.04, 0.17]], [0.03, 0.034, 0.026, 0.008], 7);
      for (let k = 0; k < 6; k++) spar(b, [0.18 + k * 0.02 + (k > 3 ? 0.03 : 0), 0.04 + (k > 3 ? 0.055 : 0), 0.51 - (k % 4) * 0.06], [0.47 + k * 0.01, 0.04 + (k > 3 ? 0.055 : 0), 0.34 - (k % 4) * 0.055], 0.03);
      for (let k = 0; k < 3; k++) b.use(k === 1 ? '#e2d5b9' : '#ede3cd', { vary: 0.03 }).move(-0.3, 0.02 + k * 0.03, 0.4, () => b.turn(0.4 + k * 0.1, () => b.box(0.26 - k * 0.02, 0.034, 0.16, { bevel: 0.012 })));
      scallop(b, [-0.08, 0.02, 0.5], 0.045, 0.6);
      return b.build();
    }
    inside(() => { for (const q of [-1, -1 / 3, 1 / 3, 1]) rib(q); });
    if (stage === 1) {
      inside(() => {
        for (const s of [1, -1]) for (const h of [0.3, 0.62]) b.use(ROPE, { vary: 0.04 }).tube([-1, -1 / 3, 1 / 3, 1].map((q) => over(side(s, hull), (s * q + 1) / 2, h, 0.05)), 0.009, 4);
        spar(b, [-0.44, high + 0.02, 0], [0.42, high + 0.02, 0], 0.02, DRIFT[1]);
        for (const [s, q] of [[1, -1], [1, -1 / 3], [-1, -1]]) cloth(b, (u, h) => over(side(s, hull), (s * lerp(s > 0 ? q : q + 2 / 3, s > 0 ? q + 2 / 3 : q, u) + 1) / 2, 0.03 + h * (s > 0 ? 0.72 : 0.45), -0.025 * Math.sin(u * Math.PI)), 2, 4, () => sail(b, 0));
      });
      scaffold(b, 0.5, -0.06, 1.5, 0.32, 0.38);
      ladder(b, [-0.06, 0, 0.5], [-0.05, 0.8, 0.2]);
      for (let k = 0; k < 4; k++) spar(b, [-0.5 + k * 0.01, 0.035 + (k === 3 ? 0.05 : 0), 0.2 + (k % 3) * 0.06], [-0.24, 0.035 + (k === 3 ? 0.05 : 0), 0.35 + (k % 3) * 0.055], 0.028);
      cloth(b, pan([0.02, 1.0, 0.24], [0.22, 0.98, 0.26], [0.22, 1.08, 0.26], [0.02, 1.11, 0.24]), 3, 1, () => team(b, 0.05));
      return b.build();
    }
    inside(() => {
      for (let i = 0; i < 3; i++) both(hull, (roof, s) => {
        const [a, c] = [-1 + (i * 2) / 3, -1 / 3 + (i * 2) / 3];
        const lay: Spot = (u, h) => over(roof, (s * (s > 0 ? lerp(a, c, u) : lerp(c, a, u)) + 1) / 2, h, 0.004 - 0.034 * Math.sin(u * Math.PI) * (1 - h ** 4));
        cloth(b, lay, 2, 7, (_, j) => (i === 1 ? sail(b, 0) : j === 1 || j === 4 ? cream(b, 0) : team(b, 0)));
        // Des ligatures sur l'os.
        for (const h of [0.24, 0.5, 0.76]) b.use(ROPE, { vary: 0.05 }).tube([-0.014, 0.014].map((e) => over(roof, (s * a + 1) / 2, h + e, 0.02)), 0.037, 7);
      });
      for (const s of [-1, 1]) {
        spar(b, [-0.33, 0.03, s * (wide + 0.055)], [0.3, 0.035, s * (wide + 0.06)], 0.03);
        for (const x of [-0.24, -0.02, 0.18]) rock(b, x, 0.03, s * (wide + 0.075), 0.045, '#bdb6a8');
      }
      // L'échine court au faîte, vertèbre après vertèbre.
      spar(b, [-0.42, high - 0.005, 0], [0.42, high - 0.005, 0], 0.022, DRIFT[1]);
      for (let k = 0; k < 8; k++) b.move(-0.37 + k * 0.095, high + 0.012, 0, () => {
        b.use(BONE, { vary: 0.04, snow: 0.6 }).ball(0.034, 0.032, 0.046, { detail: 0, flat: true });
        b.roll(0.25, () => b.box(0.026, 0.085 - Math.abs(k - 4) * 0.006, 0.02, { bevel: 0.004, taper: 0.55 }));
      });
      gable(b, hull, 0.94, -0.15, '#8f8676', { n: 11, r: 0.031, colors: DRIFT, gap: 0.12, above: 0.38, inset: 0.93 });
      gable(b, hull, -0.94, -0.15, '#8f8676', { n: 10, r: 0.034, colors: DRIFT, inset: 0.93 });
    });
    const face = cz + half;
    b.move(0, 0.01, face + 0.0, () => entry(b, 0.21, 0.35, { post: DRIFT[3], beam: DRIFT[2], sill: '#cfc5b3' }, () => curtain(b, 0.21, 0.35, () => sail(b))));
    // Les mâchoires.
    for (const s of [-1, 1]) {
      bones(b, [[s * 0.33, -0.15, face + 0.13], [s * 0.375, 0.2, face + 0.14], [s * 0.33, 0.55, face + 0.14], [s * 0.2, 0.86, face + 0.13], [s * 0.03, 1.06, face + 0.12], [s * -0.07, 1.13, face + 0.11]], [0.058, 0.055, 0.048, 0.038, 0.026, 0.01], 8);
      rock(b, s * 0.34, 0.02, face + 0.15, 0.065, '#bdb6a8');
      b.use(ROPE).tube([[s * 0.372, 0.2, face + 0.14], [s * 0.371, 0.25, face + 0.14]], 0.06, 8);
    }
    b.use(ROPE).move(0, 1.055, face + 0.12, () => b.ball(0.045, 0.038, 0.042, { detail: 0 }));
    b.move(0, 0.95, face + 0.135, () => hanging(b, 0.17, 0.24));
    // Une guirlande de coquillages d'une mâchoire à l'autre.
    const swag = Array.from({ length: 9 }, (_, k): Vec3 => { const t = (k / 8) * 2 - 1; return [t * 0.32, 0.62 - 0.1 * (1 - t * t), face + 0.17]; });
    b.use(ROPE).tube(swag, 0.006, 3);
    for (let k = 1; k < 8; k++) scallop(b, swag[k], 0.045, 0, 1.45);
    vertebra(b, 0.43, 0.33, 0.6, 0.9);
    scallop(b, [-0.13, 0.03, 0.5], 0.05, 0.5);
    scallop(b, [0.18, 0.03, 0.53], 0.04, -0.7);
    starfish(b, -0.44, 0.03, 0.34, 0.055);
    return b.build();
  }
  if (v === 1) {
    // La cabane d'épaves : des troncs plantés comme ils viennent, un seul pan tourné vers le large, le filet dessus.
    const [x1, z0, z1] = [0.39, -0.4, 0.15];
    const slope = (z: number): number => 0.42 + ((z1 + 0.06 - z) / (z1 + 0.06 - z0)) * 0.44;
    b.use('#8f8676', { vary: 0.02, snow: 0.2 }).move(0, -0.25, (z0 + z1) / 2, () => b.box(x1 * 2 - 0.04, 0.62, z1 - z0 - 0.04, { bevel: 0 }));
    for (let k = 0; k < 14; k++) { const x = lerp(-x1, x1, k / 13); spar(b, [x, -0.25, z0], [x + (b.random() - 0.5) * 0.02, 0.9 + b.random() * 0.16 + (k % 4 === 1 ? 0.07 : 0), z0 - 0.015], 0.036); }
    for (const h of [0.26, 0.68]) {
      spar(b, [-x1 - 0.05, h, z0 - 0.05], [x1 + 0.04, h + 0.03, z0 - 0.055], 0.021, DRIFT[2], 5);
      for (const x of [-0.27, 0.03, 0.3]) b.use(ROPE, { vary: 0.05 }).move(x, h + 0.016, z0 - 0.055, () => b.ball(0.03, 0.036, 0.026, { detail: 0 }));
    }
    b.move(0.14, 0, z0 - 0.075, () => b.turn(Math.PI, () => { for (let k = 0; k < 4; k++) b.move(-0.09 + k * 0.065, 0.655, 0.02, () => fish(b, k % 2 ? '#a9c6d3' : '#dd9a72', 1.2)); }));
    for (const s of [-1, 1]) for (let k = 1; k < 9; k++) { const z = lerp(z0, z1, k / 9); spar(b, [s * x1, -0.25, z], [s * x1, slope(z) - 0.01, z], 0.034); }
    for (let k = 0; k < 13; k++) { const x = lerp(-x1, x1, k / 12); if (Math.abs(x + 0.12) > 0.12) spar(b, [x, -0.25, z1], [x, 0.4, z1], 0.034); }
    const roof = pan([-0.45, 0.42, z1 + 0.13], [0.45, 0.42, z1 + 0.13], [0.43, 0.9, z0 + 0.03], [-0.43, 0.9, z0 + 0.03], 0.012);
    cover(b, roof, { rows: 5, plank: true, width: 0.1, thick: 0.03, low: '#b5a995', high: '#dcd3c2' });
    for (const h of [0.16, 0.86]) spar(b, over(roof, -0.03, h, 0.05), over(roof, 1.03, h, 0.05), 0.016, DRIFT[2], 5);
    // La voile du joueur, lacée au toit, et le filet qui sèche à côté.
    cloth(b, (u, h) => over(roof, 0.5 + u * 0.44, 0.04 + h * 0.9, 0.082 - 0.01 * Math.sin(h * Math.PI * 2)), 5, 4, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
    net(b, (u, h) => { const p = over(roof, -0.02 + u * 0.5, Math.max(0, h * 1.12 - 0.12), 0.07 + 0.012 * Math.sin(u * 17)); return h < 0.11 ? [p[0], p[1] - (0.11 - h) * 1.3, p[2] + 0.02] : p; }, 8, 9, 7);
    // Un mât, son fanion, ses haubans.
    spar(b, [-0.44, -0.25, -0.41], [-0.43, 1.08, -0.42], 0.026, DRIFT[2], 7);
    pennon(b, [-0.43, 0.9, -0.42], 0.32, 0.011, 0.25);
    b.move(-0.12, 0.01, z1 + 0.03, () => entry(b, 0.2, 0.34, { post: DRIFT[3], beam: DRIFT[2], sill: '#cfc5b3' }, () => curtain(b, 0.2, 0.34, () => sail(b))));
    // Une ancre de pierre, une nasse d'os, des coquillages en tas.
    b.move(0.3, 0, 0.36, () => {
      vertebra(b, 0.14, -0.05, 0.4, 0.85);
      for (let k = 0; k < 7; k++) scallop(b, [Math.cos(k * 2.4) * 0.055, 0.025 + (k < 3 ? 0.03 : 0), Math.sin(k * 2.4) * 0.05], 0.048, k * 1.7, 0.2);
    });
    for (let k = 0; k < 5; k++) spar(b, [-0.52 + (k % 3) * 0.055, 0.035 + (k > 2 ? 0.05 : 0), 0.05 + k * 0.01], [-0.44 + (k % 3) * 0.055, 0.035 + (k > 2 ? 0.05 : 0), 0.36 - k * 0.01], 0.029);
    bones(b, [[0.5, -0.1, 0.12], [0.56, 0.2, 0.1], [0.52, 0.46, 0.04], [0.43, 0.6, -0.02]], [0.034, 0.033, 0.024, 0.006], 7);
    for (let k = 0; k < 6; k++) scallop(b, [-0.3 + k * 0.125, 0.385, z1 + 0.15], 0.036, 0, 1.45);
    starfish(b, 0.04, 0.03, 0.47, 0.055);
    return b.build();
  }
  // La voile tendue sur un mât : un mur bas de bois flotté, la toile haubanée tout autour.
  const [cx, cz, n] = [0, -0.05, 8];
  const tent: Spot = (u, h) => {
    const [w, bow] = [Math.max(0, 1 - h), Math.abs(Math.sin(u * n * Math.PI))];
    const r = 0.035 + 0.485 * w ** 1.55 * (1 - 0.075 * bow * w);
    const lift = 0.13 * Math.exp(-((away(u, 0) / 0.07) ** 2)) * w ** 2;
    return [cx + Math.sin(u * TAU) * r, 0.33 + 0.67 * h + 0.045 * bow * w ** 2 + lift, cz + Math.cos(u * TAU) * r];
  };
  b.use('#8f8676', { vary: 0.02, snow: 0 }).move(cx, -0.25, cz, () => b.lathe([[0.35, 0], [0.35, 0.62]], 16));
  for (let k = 0; k < 27; k++) {
    const u = (k + 0.5) / 27;
    if (away(u, 0) < 0.055) continue;
    const [x, z] = ring(cx, cz, 0.365)(u);
    spar(b, [x, -0.25, z], [x, 0.36 + b.random() * 0.05, z], 0.036, undefined, 5);
  }
  for (let i = 0; i < n; i++) cloth(b, (u, h) => tent((i + u) / n, h), 2, 6, (_, j) => (j === 1 || j === 2 ? team(b, 0) : b.use(i % 3 === 1 ? '#e0d3b6' : '#ede3cd', { vary: 0.03, snow: 0.6 })), 0.008);
  for (let i = 0; i < n; i++) {
    b.use('#b7a67f', { vary: 0.04, snow: 0.5 }).tube([0, 0.3, 0.65, 1].map((h) => over(tent, i / n, h, 0.007)), 0.0075, 4);
    if (i === 0) continue;
    // Chaque hauban tire vers une pierre ou une cheville d'os.
    const [e, u] = [tent(i / n, 0), i / n];
    const foot: Vec3 = [cx + Math.sin(u * TAU) * 0.6, 0.02, cz * 0.4 + Math.cos(u * TAU) * 0.6];
    b.use(ROPE, { vary: 0.03 }).tube([e, foot], 0.0065, 3);
    if (i % 2) rock(b, foot[0], 0.02, foot[2], 0.045, '#bdb6a8');
    else bones(b, [[foot[0], -0.05, foot[2]], [foot[0] * 1.03, 0.1, foot[2] * 1.03]], [0.016, 0.01], 5);
  }
  spar(b, [cx, 0.1, cz], [cx, 1.13, cz], 0.03, DRIFT[2], 7);
  // La vergue, d'où pend un reste de voile.
  spar(b, [cx - 0.21, 1.0, cz + 0.055], [cx + 0.2, 1.075, cz + 0.05], 0.016, DRIFT[1], 5);
  b.use(ROPE, { vary: 0.03 }).move(cx, 0.985, cz, () => b.lathe([[0.03, -0.02], [0.05, 0], [0.05, 0.035], [0.03, 0.05]], 9));
  pennon(b, [cx, 1.0, cz], 0.24, 0.012, 0.26);
  b.move(cx, 0.01, cz + 0.375, () => entry(b, 0.21, 0.34, { post: BONE, beam: DRIFT[2], sill: '#cfc5b3' }, () => curtain(b, 0.21, 0.34, () => team(b))));
  // Deux côtes de baleine à l'entrée, un filet sur le flanc, des paniers de coquillages.
  for (const s of [-1, 1]) bones(b, [[s * 0.2, -0.1, 0.44], [s * 0.245, 0.2, 0.47], [s * 0.2, 0.44, 0.47], [s * 0.08, 0.58, 0.45]], [0.034, 0.033, 0.025, 0.007], 7);
  net(b, (u, h) => over(tent, 0.6 + u * 0.2, 0.02 + h * 0.52, 0.022), 6, 6, 5);
  b.move(0.4, 0, 0.32, () => { for (let k = 0; k < 7; k++) scallop(b, [Math.cos(k * 2.4) * 0.055, 0.025 + (k < 3 ? 0.03 : 0), Math.sin(k * 2.4) * 0.05], 0.048, k * 1.7, 0.2); });
  vertebra(b, -0.4, 0.34, 0.3, 0.9);
  scallop(b, [0.1, 0.03, 0.56], 0.045, 0.5);
  starfish(b, -0.2, 0.03, 0.53, 0.055);
  return b.build();
};

// ------------------------------------------------------------- noms

const FAMILIES = { forest, marsh, mountain, volcano, coast } as const;

export const DWELLINGS: Record<string, () => MeshData> = Object.fromEntries(Object.entries(FAMILIES).flatMap(([name, make]) => [
  ...[0, 1, 2].map((v) => [`make:hut.${name}${v}`, () => make(v)] as const),
  [`site:hut.${name}0`, () => make(0, 0)] as const,
  [`site:hut.${name}1`, () => make(0, 1)] as const,
]));
