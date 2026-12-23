import { along, away, axe, basket, BONE, bones, cloth, collar, cream, facing, firepit, hanging, heap, HEARTH_FIRE, HIDE, hoop, jar, knot, ladder, normal, over, pan, pegs, pennon, pile, pole, rock, ROPE, ring, scaffold, shield, size, spear, stretched, TAU, team, upright, WHITE, type Plan, type Spot, type Stage } from '../buildings.ts';
import { WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { cross, dice, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, rgb, type MeshData } from '../lib/engine/mesh.ts';

/**
 * La montagne : du vent, du froid, de la pente, presque pas de bois. Tout est donc en pierre sèche, épais, bas, posé sur une
 * terrasse, le dos au rocher ; des lauzes et de l'herbe pour toits, des cornes de bouquetin, des fanions que le vent agite.
 * Mêmes règles que `buildings.ts` : façade vers +z, `tint: 1` à la couleur du joueur, trois états dessinés par la même fonction.
 */

const STONES = ['#cfc8bb', '#bfb7aa', '#aca59a', '#c9bda9', '#b7b0a6'] as const;
const LAUZE = ['#7c7f86', '#8b8f96', '#9aa0a6', '#898685', '#a3a4a4'] as const;
const CLIFF = ['#a19b92', '#928c84', '#b0aaa0'] as const;
const TURF = { low: '#6f8240', high: '#94a855' } as const;
const FRESH = '#e6dccb';
const CORE = '#7d756a';
const GRAVEL = '#a99d88';
const HORN = '#5d4a3d';
const ORE = ['#9a6f58', '#d8763a', '#8d7468', '#f0a45c'] as const;

type Tone = readonly [number, number, number];
type Range = { u0?: number; u1?: number };
const tone = (hex: string, k = 1): Tone => rgb(hex).map((c) => Math.min(255, c * k)) as unknown as Tone;
const times = (c: Tone, k: number): Tone => c.map((x) => Math.min(255, x * k)) as unknown as Tone;
const pick = <T>(b: Builder, all: readonly T[]): T => all[Math.floor(b.random() * all.length) % all.length];
/** Vrai quand on fabrique la version allégée : les boîtes y perdent leurs arêtes douces. */
const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length < 40;
const span = (s: Spot, v: number, u0: number, u1: number): number => { let l = 0; for (let k = 0; k < 16; k++) l += size(sub(s(lerp(u0, u1, (k + 1) / 16), v), s(lerp(u0, u1, k / 16), v))); return l; };
/** Un fût rond ou ovale, qui se resserre de `r0` à `r1`. */
const drum = (x: number, z: number, r0: number, r1: number, y0: number, y1: number, oval = 1): Spot => (u, v) => { const r = lerp(r0, r1, v); return [x + Math.sin(u * TAU) * r, lerp(y0, y1, v), z + Math.cos(u * TAU) * r * oval]; };
/** Une coupole ; `front` la tranche net, comme un talus devant une façade. */
const dome = (x: number, z: number, rx: number, rz: number, low: number, high: number, front = 9): Spot => (u, v) => { const a = (Math.max(0, v) * Math.PI) / 2; const w = Math.cos(a) ** 0.85; return [x + Math.sin(u * TAU) * rx * w, low + (high - low) * Math.sin(a) + Math.min(0, v) * 0.2, Math.min(front, z + Math.cos(u * TAU) * rz * w)]; };
/** Un cône bas. */
const hat = (x: number, z: number, r: number, low: number, high: number): Spot => (u, v) => { const w = Math.max(0, 1 - v); return [x + Math.sin(u * TAU) * r * w, lerp(low, high, v) + 0.02 * Math.sin(v * Math.PI), z + Math.cos(u * TAU) * r * w]; };
/** Vrai si la surface fait le tour et se referme. */
const loops = (s: Spot, u0: number, u1: number, v: number): boolean => u1 - u0 > 0.999 && size(sub(s(u0, v), s(u1, v))) < 0.01;
/** Des largeurs inégales qui remplissent [u0, u1]. */
const shares = (b: Pick<Builder, 'random'>, n: number, u0: number, u1: number, slip = 0): number[] => { const cuts = [0]; for (let k = 0; k < n; k++) cuts.push(cuts[k] + 0.62 + b.random() * 0.86); return cuts.map((c) => u0 + (c / cuts[n] + slip) * (u1 - u0)); };

// ------------------------------------------------------------- pierre

/** Une pierre de parement : sa face, son dessus, ses deux flancs. `base` : bas gauche, bas droite, haut droite, haut gauche. */
function face(b: Builder, base: readonly Vec3[], n: Vec3, out: number, c: Tone, light: boolean): void {
  const f = base.map((p, k): Vec3 => {
    const [side, rise] = [sub(base[k ^ 1], p), sub(base[3 - k], p)];
    const [i, j] = [Math.min(0.3, (0.005 + b.random() * 0.012) / (size(side) || 1)), Math.min(0.3, (0.004 + b.random() * 0.009) / (size(rise) || 1))];
    return [0, 1, 2].map((a) => p[a] + side[a] * i + rise[a] * j + n[a] * out) as unknown as Vec3;
  });
  b.face(f, 1, c).face([f[3], f[2], base[2], base[3]], 1, times(c, 1.1));
  if (!light) b.face([base[0], f[0], f[3], base[3]], 1, times(c, 0.93)).face([f[1], base[1], base[2], f[2]], 1, times(c, 0.93));
}
/** La pierre sèche : des assises inégales, des pierres de toutes largeurs, trois gris chauds. `gap` ouvre une porte ou une niche. */
function masonry(b: Builder, wall: Spot, o: Range & { rows: number; width?: number; v0?: number; v1?: number; deep?: number; gap?: (u: number, v: number) => boolean; mesh?: number; colors?: readonly string[]; snow?: number }): void {
  const { rows, width = 0.13, u0 = 0, u1 = 1, v0 = 0, v1 = 1, deep = 0.026, gap, mesh = gap ? 0.075 : 0.13, colors = STONES, snow = 0.7 } = o;
  const r = b.random;
  const light = far();
  const closed = loops(wall, u0, u1, v0);
  // Le cœur du mur, pour que rien ne passe entre les pierres.
  const [cols, deck] = [Math.max(5, Math.round(span(wall, (v0 + v1) / 2, u0, u1) / mesh)), gap ? rows * 2 : Math.max(1, Math.round(rows / 4))];
  b.use(CORE, { vary: 0, snow: 0 });
  for (let i = 0; i < cols; i++) for (let k = 0; k < deck; k++) {
    const [a, c, d, e] = [lerp(u0, u1, i / cols), lerp(u0, u1, (i + 1) / cols), lerp(v0, v1, k / deck), lerp(v0, v1, (k + 1) / deck)];
    if (!gap?.((a + c) / 2, (d + e) / 2)) b.face([over(wall, a, d, -0.022), over(wall, c, d, -0.022), over(wall, c, e, -0.022), over(wall, a, e, -0.022)]);
  }
  const share = Array.from({ length: rows }, () => 0.7 + r() * 0.6);
  const all = share.reduce((s, q) => s + q, 0);
  let v = v0;
  b.use('#ffffff', { snow });
  for (const q of share) {
    const [lo, hi] = [v, v + (q / all) * (v1 - v0)];
    v = hi;
    const n = Math.max(1, Math.round(span(wall, (lo + hi) / 2, u0, u1) / width));
    const cuts = shares(b, n, u0, u1, closed ? r() : 0);
    const lean = cuts.map((_, k) => (k % n ? ((r() - 0.5) * 0.3 * (u1 - u0)) / n : 0));
    for (let k = 0; k < n; k++) {
      const c = tone(pick(b, colors), 0.94 + r() * 0.12);
      const out = deep * (0.45 + r() * 0.9);
      const m = (cuts[k] + cuts[k + 1]) / 2;
      if (gap?.(m, (lo + hi) / 2)) continue;
      const p = (j: number, s: number, h: number): Vec3 => over(wall, cuts[j] + lean[j] * s, h, -0.014);
      face(b, [p(k, -1, lo), p(k + 1, -1, lo), p(k + 1, 1, hi), p(k, 1, hi)], normal(wall, m, (lo + hi) / 2), out, c, light);
    }
  }
}
/** Des dalles posées à plat sur la crête d'un mur. */
function caps(b: Builder, crest: (u: number) => Vec3, o: Range & { wide?: number; thick?: number; width?: number; gap?: (u: number) => boolean; colors?: readonly string[] } = {}): void {
  const { u0 = 0, u1 = 1, wide = 0.1, thick = 0.03, width = 0.15, gap, colors = STONES } = o;
  const r = b.random;
  const n = Math.max(1, Math.round(span((u) => crest(u), 0, u0, u1) / width));
  const cuts = shares(b, n, u0, u1);
  b.use('#ffffff', { snow: 1 });
  for (let k = 0; k < n; k++) {
    const [p, q] = [crest(cuts[k]), crest(cuts[k + 1])];
    const t = sub(q, p);
    const m = unit(cross(t, [0, 1, 0]));
    const [y, w, c] = [thick * (0.8 + r() * 0.5), wide * (0.45 + r() * 0.12), tone(pick(b, colors), 0.96 + r() * 0.12)];
    const at = (e: Vec3, s: number, h: number, f: number): Vec3 => [e[0] + m[0] * s * w + t[0] * f, e[1] + h, e[2] + m[2] * s * w + t[2] * f];
    const j = [0, 0, 0, 0].map(() => 0.02 + r() * 0.07);
    const lay = (h: number): Vec3[] => [at(p, 1, h, j[0]), at(q, 1, h, -j[1]), at(q, -1, h, -j[2]), at(p, -1, h, j[3])];
    if (gap?.((cuts[k] + cuts[k + 1]) / 2)) continue;
    const [low, top] = [lay(-0.012), lay(y)];
    b.face(top, 1, times(c, 1.06));
    for (let e = 0; e < 4; e++) b.face([low[e], low[(e + 1) % 4], top[(e + 1) % 4], top[e]], 1, times(c, 0.92));
  }
}
/** Un pilier de pierres plates empilées. */
function pier(b: Builder, x: number, z: number, y0: number, y1: number, w: number, d = w): void {
  const n = Math.max(2, Math.round((y1 - y0) / 0.062));
  for (let k = 0; k < n; k++) {
    const q = 1.08 - (k / n) * 0.16 + (b.random() - 0.5) * 0.14;
    b.use(pick(b, STONES), { vary: 0.06, snow: 0.8 }).move(x + (b.random() - 0.5) * 0.012, lerp(y0, y1, k / n), z + (b.random() - 0.5) * 0.012, () => b.turn((b.random() - 0.5) * 0.3, () => b.box(w * q, (y1 - y0) / n + 0.003, d * q, { bevel: k === n - 1 ? 0.01 : 0, taper: 0.95 })));
  }
}
/** Un rocher : des bancs qui penchent tous du même côté, des ressauts inégaux où tiennent la neige et l'herbe. Rend sa cime. */
function crag(b: Builder, x: number, z: number, r: number, h: number, o: { sides?: number; steps?: number; oval?: number; foot?: number; colors?: readonly string[]; slim?: number; tufts?: number } = {}): Vec3 {
  const { sides = 7, steps = 3, oval = 1, foot = -0.45, colors = CLIFF, slim = 0.6, tufts = 0 } = o;
  // Son propre tirage : le rocher est le même du chantier à la maison finie.
  const own = { random: dice(Math.round(Math.abs(x * 31 + z * 17 + h * 7 + r * 3) * 1000)) };
  const any = (k: number): number => (own.random() - 0.5) * 2 * k;
  const spin = own.random() * 6;
  const angles = Array.from({ length: sides }, (_, k) => spin + ((k + any(0.42)) / sides) * TAU);
  const pull = (1 - slim) ** (1 / steps);
  let reach = angles.map(() => 0.8 + own.random() * 0.22);
  let shift: readonly [number, number] = [0, 0];
  // Le lit de la roche plonge vers la gauche et vers l'avant ; chaque angle a ses propres cassures.
  const lay = (f: number, y: number, tilt: number, chips?: readonly number[]): Vec3[] => angles.map((a, k) => {
    const [dx, dz] = [Math.sin(a) * r * reach[k] * f + shift[0], Math.cos(a) * r * reach[k] * f * oval + shift[1]];
    return [x + dx, y + (dx * 0.5 - dz * 0.22) * tilt + (chips?.[k] ?? 0), z + dz];
  });
  const band = (low: readonly Vec3[], high: readonly Vec3[], color: string, vary: number): void => {
    b.use(color, { vary, snow: 1 });
    for (let s = 0; s < sides; s++) {
      const [p, q, t, w] = [low[s], low[(s + 1) % sides], high[(s + 1) % sides], high[s]];
      if (s % 2) b.face([p, q, t]).face([p, t, w]); else b.face([p, q, w]).face([q, t, w]);
    }
  };
  const cuts = shares(own, steps, 0, 1);
  let from = lay(1.04, foot, 0);
  let tip: Vec3 = [x, h, z];
  for (let s = 0; s < steps; s++) {
    const y = h * cuts[s + 1] * (s === steps - 1 ? 0.93 : 1);
    const chips = angles.map(() => any((h / steps) * 0.17));
    const [edge, top] = [lay(0.95, y - 0.018, 1, chips), lay(0.88, y, 1, chips)];
    const color = colors[s % colors.length];
    band(from, edge, color, 0.075);
    for (let k = 0; k < sides; k++) b.use(mix(color, '#fff6e4', k % 3 ? 0.12 : 0.34), { vary: 0.04, snow: 1 }).face([edge[k], edge[(k + 1) % sides], top[(k + 1) % sides], top[k]]);
    for (let k = 0; k < tufts; k++) grass(b, along(top[(k * 3 + s) % sides], [x, y, z], 0.12), 0.9);
    if (s < steps - 1) {
      reach = reach.map((q) => q * 0.88 * pull * 1.06 * (0.84 + own.random() * 0.3));
      shift = [shift[0] + any(r * 0.09), shift[1] - own.random() * r * 0.07];
      from = lay(1, y + 0.002, 1, chips);
      band(top, from, mix(color, '#8b9a50', tufts ? 0.42 : 0.1), 0.05);
    } else {
      const m = top.reduce<Vec3>((q, p) => [q[0] + p[0] / sides, q[1] + p[1] / sides, q[2] + p[2] / sides], [0, 0, 0]);
      tip = [m[0] + r * 0.12, m[1] + r * 0.16, m[2] - r * 0.1];
      b.use(mix(colors[2], '#fff6e4', 0.12), { vary: 0.07, snow: 1 });
      for (let k = 0; k < sides; k++) b.face([top[k], top[(k + 1) % sides], tip]);
    }
  }
  return tip;
}
/** Un cairn : des pierres plates de plus en plus petites. */
function cairn(b: Builder, x: number, y: number, z: number, s = 1, n = 6): number {
  let h = y;
  for (let k = 0; k < n; k++) {
    const r = 0.088 * s * (1 - (k / n) * 0.72);
    b.move(x + (b.random() - 0.5) * 0.02 * s, h + r * 0.4, z + (b.random() - 0.5) * 0.02 * s, () => b.size(1, 0.56, 1, () => rock(b, 0, 0, 0, r, STONES[(k * 2) % 5])));
    h += r * 0.78;
  }
  return h;
}

// ------------------------------------------------------------- toits

/** Des lauzes : de grandes pierres plates, épaisses, à la tranche ébréchée, posées à recouvrement. */
function lauzes(b: Builder, roof: Spot, o: Range & { rows: number; width?: number; thick?: number; from?: number; to?: number; under?: boolean }): void {
  const { rows, width = 0.16, thick = 0.028, from = 0, to = 1, u0 = 0, u1 = 1, under = true } = o;
  const r = b.random;
  const closed = loops(roof, u0, u1, from);
  const cols = closed ? 16 : 5;
  for (let i = 0; under && i < cols; i++) for (let k = 0; k < 3; k++) {
    const [a, c, d, e] = [lerp(u0, u1, i / cols), lerp(u0, u1, (i + 1) / cols), lerp(from, to, k / 3), lerp(from, to, (k + 1) / 3)];
    const quad = [roof(a, d), roof(c, d), roof(c, e), roof(a, e)];
    b.use('#4d4a4b', { vary: 0, snow: 0 }).face(quad).face(quad.map(([x, y, z]): Vec3 => [x, y - 0.014, z]).reverse(), 0.8);
  }
  const step = (to - from) / rows;
  b.use('#ffffff', { snow: 1 });
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    const top = Math.min(to + (closed ? 0 : 0.02), v + step * 1.45);
    const n = Math.max(closed ? 6 : 1, Math.round(span(roof, v + step * 0.3, u0, u1) / width));
    const cuts = shares(b, n, u0, u1, closed ? r() : 0);
    for (let i = 0; i < n; i++) {
      const w = (cuts[i + 1] - cuts[i]) * 0.02;
      const [a, c] = [cuts[i] + w, cuts[i + 1] - w];
      const lift = thick * (1.35 + r() * 0.8);
      const j = [r(), r(), r()].map((q) => v + (q - 0.55) * step * 0.34);
      const hex = r() < 0.12 ? mix(pick(b, LAUZE), '#c2a552', 0.34) : pick(b, LAUZE);
      const t = tone(hex, 0.95 + r() * 0.12);
      const [fl, fm, fr] = [over(roof, a, j[0], lift), over(roof, lerp(a, c, 0.3 + r() * 0.4), j[1] - step * 0.14, lift), over(roof, c, j[2], lift)];
      const [gl, gm, gr] = [over(roof, a, j[0], lift - thick), over(roof, lerp(a, c, 0.5), j[1] - step * 0.14, lift - thick), over(roof, c, j[2], lift - thick)];
      const [hl, hr] = [over(roof, a, top, thick * 0.5), over(roof, c, top, thick * 0.5)];
      b.face([fl, fm, fr, hr, hl], 1, t).face([gl, gm, fm, fl], 1, times(t, 0.72)).face([gm, gr, fr, fm], 1, times(t, 0.72));
      b.face([gl, fl, hl], 1, times(t, 0.8)).face([fr, gr, hr], 1, times(t, 0.8));
    }
  }
}
/** Une touffe d'herbe d'altitude, courte et un peu sèche. */
function grass(b: Builder, p: Vec3, s = 1): void {
  for (let k = 0; k < 4; k++) {
    const a = k * 1.6 + b.random();
    b.use(k === 3 ? '#c9b76c' : k % 2 ? '#8b9d4a' : '#a6b85e', { vary: 0.1, sway: 0.05, snow: 0.8 }).blade([p[0] + Math.cos(a) * 0.014, p[1], p[2] + Math.sin(a) * 0.014], [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], (0.06 + b.random() * 0.05) * s, 0.026 * s, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.97);
  }
}
/** Un toit d'herbe : des mottes épaisses, leur tranche de terre au bord, des touffes que le vent couche ; `earth` : la part encore nue, en haut. */
function turf(b: Builder, roof: Spot, o: Range & { cols: number; rows: number; from?: number; to?: number; thick?: number; tufts?: number; bare?: number; earth?: number }): void {
  const { cols, rows, u0 = 0, u1 = 1, from = 0, to = 1, thick = 0.045, tufts = 10, bare = 0.06, earth = 0 } = o;
  const at = (i: number, k: number): Vec3 => { const [u, v] = [lerp(u0, u1, i / cols), lerp(from, to, k / rows)]; return over(roof, u, v, thick * (1 - 0.35 * (k / rows)) + 0.009 * Math.sin(u * TAU * 3 + v * 6) + 0.007 * Math.sin(u * TAU * 7 - v * 5)); };
  for (let i = 0; i < cols; i++) {
    for (let k = 0; k < rows; k++) {
      const nude = earth > 0 && (k + 0.5) / rows + (b.random() - 0.5) * 0.4 > 1 - earth;
      b.use(nude ? mix('#7d6242', '#a1835c', b.random()) : mix(TURF.low, TURF.high, Math.min(1, (k / rows) * 0.55 + b.random() * 0.5)), { vary: 0.04, snow: 1 });
      const quad = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
      b.face(k === rows - 1 && to > 0.99 && size(sub(quad[2], quad[3])) < 0.01 ? quad.slice(0, 3) : quad);
    }
    const [a, c] = [lerp(u0, u1, i / cols), lerp(u0, u1, (i + 1) / cols)];
    b.use('#6e5539', { vary: 0.1, snow: 0.2 }).face([over(roof, a, from, -0.012), over(roof, c, from, -0.012), at(i + 1, 0), at(i, 0)]);
  }
  for (let k = 0; k < tufts; k++) grass(b, over(roof, lerp(u0, u1, (k + b.random() * 0.8) / tufts), lerp(from, to, bare + ((k * 0.382) % 1) * (0.88 - bare) * (1 - earth)), thick * 0.8), 0.85);
}

// ---------------------------------------------------------- terrasses

/** Une terrasse : un mur qui descend dans la pente, un rebord de dalles, un sol de gravier et de pierres plates. */
function terrace(b: Builder, plan: Plan, o: { foot?: number; top?: number; rows?: number; slabs?: number; color?: string; tufts?: number; rim?: boolean; coarse?: boolean } = {}): void {
  const { foot = -0.45, top = 0.03, rows = 2, slabs = 10, color = GRAVEL, tufts = 6, rim = true, coarse = false } = o;
  const wide = coarse ? 1.4 : 1;
  const c = Array.from({ length: 8 }, (_, k) => plan(k / 8)).reduce<[number, number]>((s, p) => [s[0] + p[0] / 8, s[1] + p[1] / 8], [0, 0]);
  const at = (u: number, f: number, y: number): Vec3 => { const p = plan(u); return [lerp(c[0], p[0], f), y, lerp(c[1], p[1], f)]; };
  const knee = foot < -0.2 ? -0.13 : foot;
  if (knee > foot) masonry(b, (u, v) => at(u, 1, lerp(foot, knee, v)), { rows: 2, width: 0.36, deep: 0.02 });
  masonry(b, (u, v) => at(u, 1 - v * 0.03, lerp(knee, top, v)), { rows, width: 0.17 * wide, deep: 0.022 });
  const n = 26;
  const worn = ['#bcae95', color, mix(color, '#8b8c63', 0.25)];
  for (const [k, [f0, f1]] of ([[0, 0.38], [0.38, 0.74], [0.74, 0.97]] as const).entries()) for (let s = 0; s < n; s++) {
    const quad = [at(s / n, f1, top - k * 0.002), at((s + 1) / n, f1, top - k * 0.002), at((s + 1) / n, f0, top + 0.004 - k * 0.002), at(s / n, f0, top + 0.004 - k * 0.002)];
    b.use(worn[k], { vary: 0.03, snow: 0.85 }).face(k ? quad : quad.slice(0, 3));
  }
  if (rim) caps(b, (u) => at(u, 0.955, top), { wide: 0.085, thick: 0.02, width: 0.17 * wide });
  for (let k = 0; k < slabs; k++) {
    const p = at(k * 0.382 + b.random() * 0.08, 0.3 + 0.52 * Math.sqrt((k + 0.5) / slabs), top + 0.001);
    b.use(pick(b, STONES), { vary: 0.05, snow: 0.9 }).move(p[0], p[1], p[2], () => b.turn(b.random() * 6, () => { const r = 0.05 + b.random() * 0.03; b.lathe([[r, 0], [r * 0.88, 0.013], [0, 0.015]], 6, { smooth: false, rough: 0.12 }); }));
  }
  for (let k = 0; k < tufts; k++) grass(b, at((k + b.random() * 0.7) / tufts, 0.9, top), 1.1);
}
/** Le bord d'une terrasse : un cercle un peu bosselé. */
const rough = (r: number, k = 3, turn = 0): Plan => (u) => { const q = r * (1 + 0.022 * Math.sin(u * TAU * k + turn) + 0.012 * Math.sin(u * TAU * 7 + turn * 2)); return [Math.sin(u * TAU) * q, Math.cos(u * TAU) * q]; };
/** Une petite ouverture dans un mur rond, sous son linteau ; `lit` : une lueur au dedans. */
function slit(b: Builder, wall: Spot, u: number, v: number, w: number, h: number, lit = false): void {
  const p = over(wall, u, v, 0.012);
  b.move(p[0], p[1], p[2], () => b.turn(u * TAU, () => {
    b.use(lit ? '#ffb45a' : '#2e221c', { snow: 0, vary: 0, glow: lit ? 2 : 0 }).move(0, 0, 0.004, () => b.box(w, h, 0.03, { bevel: 0 }));
    b.use(STONES[0], { vary: 0.03, snow: 0.8 }).move(0, h, 0.012, () => b.box(w + 0.07, 0.036, 0.06, { bevel: 0.008 }));
    for (const s of [-1, 1]) b.use(STONES[2], { vary: 0.04, snow: 0.3 }).move(s * (w / 2 + 0.014), -0.01, 0.01, () => b.box(0.028, h + 0.012, 0.048, { bevel: 0 }));
  }));
}
/** Des marches de pierre qui montent vers -z. */
function stairs(b: Builder, x: number, z: number, w: number, n: number, y: number): void {
  for (let k = 0; k < n; k++) b.use(STONES[k % 2 ? 0 : 3], { vary: 0.05, snow: 0.9 }).move(x + (b.random() - 0.5) * 0.014, 0, z - k * 0.075, () => b.box(w * (1 - k * 0.05), y + 0.042 * (k + 1), 0.1, { bevel: 0.012 }));
}

// ------------------------------------------------------------- choses

/** L'entrée : deux pierres debout, une grosse en travers, le noir du dedans. Le mur est en z = 0. */
function portal(b: Builder, w: number, h: number, draw?: () => void, heavy = 1): void {
  b.use('#2e221c', { snow: 0, vary: 0 }).move(0, 0, 0.012, () => b.slab([[-w / 2 - 0.01, 0], [w / 2 + 0.01, 0], [w / 2, h + 0.01], [-w / 2, h + 0.01]], 0.03));
  for (const s of [-1, 1]) b.use(s > 0 ? STONES[1] : STONES[3], { vary: 0.04, snow: 0.5 }).move(s * (w / 2 + 0.032 * heavy), -0.08, 0.03, () => b.roll(s * 0.035, () => b.box(0.074 * heavy, h + 0.09, 0.105, { bevel: 0.016, taper: 0.9 })));
  b.use(STONES[0], { vary: 0.03, snow: 0.9 }).move(0.006, h, 0.036, () => b.roll(0.018, () => b.box(w + 0.21 * heavy, 0.078 * heavy, 0.13, { bevel: 0.02, taper: 0.94 })));
  draw?.();
}
/** Une peau ou une toile écartée d'un côté de l'entrée. */
function curtain(b: Builder, w: number, h: number, paint: () => void): void {
  cloth(b, (u, v) => [-w / 2 + u * w * (0.44 + v * 0.42), 0.03 + v * (h - 0.03) + (1 - v) * u * 0.04, 0.05 + Math.sin(u * 6) * 0.012 + (1 - v) * 0.02], 3, 3, paint);
}
/** Le crâne d'un bouquetin et ses longues cornes annelées, arquées vers l'arrière ; face à +z. */
function ibex(b: Builder, s = 1, skull = true): void {
  b.size(s, s, s, () => {
    if (skull) {
      b.use(BONE, { vary: 0.02, snow: 0.3 }).move(0, -0.01, 0.02, () => b.pitch(0.35, () => b.ball(0.047, 0.095, 0.045, { detail: 1, shape: (v) => (v[1] < 0 ? 1 + v[1] * 0.42 : 1) })));
      for (const q of [-1, 1]) b.use('#3a2a20', { snow: 0 }).move(q * 0.034, 0.02, 0.05, () => b.ball(0.014, 0.017, 0.01, { detail: 0 }));
    }
    for (const q of [-1, 1]) {
      const path = Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8) * 2.9; return [q * (0.024 + 0.115 * (k / 8) ** 1.2), 0.05 + Math.sin(a) * 0.17 + a * 0.012, 0.01 - (1 - Math.cos(a)) * 0.115]; });
      b.use(HORN, { vary: 0.05, snow: 0.3 }).tube(path, path.map((_, k) => 0.028 * (1 - k / 8.5) * (k % 2 ? 0.86 : 1.12) + 0.003), 5);
    }
  });
}
/** Une cordelette de fanions, tendue dans le vent. */
function garland(b: Builder, from: Vec3, to: Vec3, n: number, sag = 0.1, s = 1): void {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - Math.sin(f * Math.PI) * sag, p[2]]; };
  b.use(ROPE, { vary: 0.02, snow: 0.2 }).tube(Array.from({ length: 9 }, (_, k) => at(k / 8)), 0.0065, 3);
  for (let k = 0; k < n; k++) {
    const [a, c] = [at((k + 0.16) / n), at((k + 0.84) / n)];
    const h = (0.085 + b.random() * 0.02) * s;
    const flag: Spot = (u, v) => { const p = along(a, c, u); return [p[0], p[1] - (1 - v) * h, p[2] + (1 - v) * 0.02]; };
    cloth(b, flag, 1, 1, () => (k % 3 === 1 ? cream(b, 0.03) : team(b, 0.03)), 0.004);
  }
}
/** Une pierre levée, peinte de bandes à la couleur du joueur. */
function menhir(b: Builder, x: number, z: number, h: number, r: number): void {
  const at = (v: number): number => r * (1 - 0.32 * v ** 2.2);
  b.move(x, 0, z, () => b.turn(0.35, () => b.size(1, 1, 0.62, () => {
    b.use(STONES[1], { vary: 0.03, snow: 0.8 }).lathe([[r * 1.12, -0.2], [r * 1.08, 0.02], [at(0.3), h * 0.3], [at(0.62), h * 0.62], [at(0.9), h * 0.9], [r * 0.4, h], [0, h * 1.03]], 7, { smooth: false, rough: 0.05 });
    for (const v of [0.3, 0.66]) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }).lathe([[at(v) * 1.07, h * v], [at(v) * 1.1, h * v + 0.006], [at(v + 0.1) * 1.1, h * (v + 0.13)], [at(v + 0.1) * 1.02, h * (v + 0.13) + 0.004]], 7, { smooth: false });
    b.use('#fff1d6', { vary: 0.02, snow: 0.2 }).move(0, h * 0.545, at(0.5) * 1.04, () => b.pitch(-0.08, () => b.ball(0.03, 0.03, 0.012, { detail: 1 })));
  })));
}
/** Un banc : une dalle sur deux pierres. */
function bench(b: Builder, x: number, z: number, yaw: number, l = 0.22, y = 0.03): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    for (const s of [-1, 1]) b.use(STONES[2], { vary: 0.06, snow: 0.4 }).move(s * l * 0.3, -0.01, 0, () => b.box(0.05, 0.05, 0.07, { bevel: 0 }));
    b.use(STONES[0], { vary: 0.03, snow: 0.9 }).move(0, 0.038, 0, () => b.box(l, 0.026, 0.09, { bevel: 0.008 }));
  }));
}
/** Un rouleau de corde. */
function coil(b: Builder, x: number, y: number, z: number, r: number, turns = 3): void {
  for (let k = 0; k < turns; k++) b.use(k % 2 ? '#dcc290' : ROPE, { vary: 0.05, snow: 0.3 }).tube(Array.from({ length: 11 }, (_, i): Vec3 => [x + Math.sin((i / 10) * TAU) * r * (1 - k * 0.06), y + k * 0.02, z + Math.cos((i / 10) * TAU) * r * (1 - k * 0.06)]), 0.013, 4);
}
/** Des flammes qui dansent sur des bûches. */
function blaze(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    for (let k = 0; k < 5; k++) pole(b, [Math.cos(k * 1.257) * 0.08, 0, Math.sin(k * 1.257) * 0.08], [Math.cos(k * 1.257) * -0.02, 0.09, Math.sin(k * 1.257) * -0.02], 0.017, '#4d382b', { around: 5, tip: 'none' });
    for (let k = 0; k < 8; k++) {
      const [a, f] = [k * 2.4, k < 1 ? 0 : 0.035 + (k % 3) * 0.012];
      const h = (k < 1 ? 0.27 : 0.12 + b.random() * 0.09);
      b.use(k === 0 ? '#ffb23e' : k % 3 ? '#ff7a24' : '#ffd564', { glow: 2, snow: 0, vary: 0.03, sway: 0.03 }).move(Math.cos(a) * f, 0.03, Math.sin(a) * f, () => b.lathe([[0, 0], [h * 0.23, h * 0.22], [h * 0.15, h * 0.56], [0, h]], 6, { smooth: false }));
    }
  });
}
/** Une épaisse dalle dressée sur la crête d'un mur. */
const merlon = (b: Builder, p: Vec3, yaw: number, w: number, h: number, d = 0.034): void =>
  void b.use(pick(b, LAUZE), { vary: 0.05, snow: 0.8 }).move(p[0], p[1], p[2], () => b.turn(yaw, () => b.roll((b.random() - 0.5) * 0.1, () => { const [l, r, m] = [h * (0.82 + b.random() * 0.2), h * (0.8 + b.random() * 0.2), (b.random() - 0.5) * w * 0.4]; b.slab([[-w / 2, -0.02], [w / 2, -0.02], [w * 0.44, r], [m, h * 1.08], [-w * 0.43, l]], d); })));
/** Des pierres à bâtir, en tas et en rangs. */
function supplies(b: Builder, x: number, z: number, yaw: number, n = 7, y = 0.03): void {
  b.move(x, y, z, () => b.turn(yaw, () => { for (let k = 0; k < n; k++) { const row = k < 4 ? 0 : k < 6 ? 1 : 2; b.use(k % 3 ? pick(b, STONES) : FRESH, { vary: 0.05, snow: 0.8 }).move(-0.14 + (row ? (k - (row > 1 ? 4.9 : 3.4)) * 0.1 : k * 0.096), row * 0.066, (b.random() - 0.5) * 0.02, () => b.turn((b.random() - 0.5) * 0.2, () => b.box(0.088, 0.064, 0.12, { bevel: k % 2 ? 0.01 : 0 }))); } }));
}

/** Un creux dans un mur : ses flancs dans l'ombre et son fond. `outline` fait le tour de l'ouverture, vue de devant, à l'envers des aiguilles. */
function recess(b: Builder, outline: ReadonlyArray<readonly [number, number]>, front: number, back: number, color = '#2e221c', glow: 0 | 2 = 0): void {
  outline.forEach(([x, y], k) => {
    const [x1, y1] = outline[(k + 1) % outline.length];
    b.use(k ? '#5d544b' : '#8f8779', { vary: 0.03, snow: 0 }).face([[x, y, front], [x1, y1, front], [x1, y1, back], [x, y, back]], 0.85);
  });
  b.use(color, { vary: 0, snow: 0, glow }).face(outline.map(([x, y]): Vec3 => [x, y, back]));
}
/** Une voûte en plein cintre posée en (x, y), rayon `r`, piédroits de hauteur `spring` : son contour, puis « est-on dedans ? ». */
const vault = (x: number, y: number, r: number, spring: number): ReadonlyArray<readonly [number, number]> => [[x - r, y], [x + r, y], ...Array.from({ length: 9 }, (_, k) => [x + Math.cos((k / 8) * Math.PI) * r, y + spring + Math.sin((k / 8) * Math.PI) * r] as const)];
const inVault = (px: number, py: number, x: number, y: number, r: number, spring: number): boolean => Math.abs(px - x) < r && py > y - 0.03 && py < y + spring + Math.sqrt(r * r - (px - x) ** 2);
/** Les claveaux de cette voûte et ses piédroits, en saillie sur le mur. */
function voussoirs(b: Builder, x: number, y: number, r: number, spring: number, z: number, n = 9, w = 0.062, deep = 0.11): void {
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI;
    const key = k === (n - 1) / 2 ? 1.28 : 1;
    b.use(STONES[(k * 3) % 5], { vary: 0.05, snow: 0.7 }).move(x + Math.cos(a) * (r + w * 0.42 * key), y + spring + Math.sin(a) * (r + w * 0.42 * key), z, () => b.roll(a - Math.PI / 2, () => b.box(((r + w * 0.5) * Math.PI * 0.94) / n, w * key, deep, { bevel: w > 0.05 ? 0.01 : 0, middle: true })));
  }
  const m = Math.max(1, Math.round(spring / 0.085));
  for (const s of [-1, 1]) for (let k = 0; k < m; k++) b.use(STONES[(k * 2 + (s > 0 ? 1 : 0)) % 5], { vary: 0.05, snow: 0.4 }).move(x + s * (r + w * 0.46), y + (k * spring) / m, z, () => b.box(w * (k % 2 ? 1.05 : 1.3), spring / m - 0.003, deep, { bevel: w > 0.05 ? 0.01 : 0 }));
}
/** Une niche, son linteau, et la jarre qu'elle garde au frais. */
function niche(b: Builder, x: number, y: number, z: number, color: string, w = 0.125, h = 0.15): void {
  recess(b, [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]], z, z - 0.07);
  b.use(STONES[0], { vary: 0.03, snow: 0.9 }).move(x, y + h, z + 0.01, () => b.box(w + 0.07, 0.04, 0.075, { bevel: 0.01 }));
  b.use(STONES[3], { vary: 0.03, snow: 0.7 }).move(x, y - 0.026, z + 0.012, () => b.box(w + 0.03, 0.028, 0.08, { bevel: 0.006 }));
  jar(b, x, z - 0.012, 0.78, color, y);
}
/** Une meule de pierre percée, à plat. */
function millstone(b: Builder, r: number, h = 0.055, color: string = FRESH): void {
  b.use(color, { vary: 0.03, snow: 0.6 }).lathe([[r * 0.97, 0], [r, 0.008], [r, h - 0.008], [r * 0.95, h], [r * 0.2, h + 0.004], [r * 0.17, h * 0.3]], 14);
  b.use('#3b322b', { snow: 0 }).move(0, h * 0.4, 0, () => b.lathe([[r * 0.19, 0], [0, 0.001]], 8));
  for (let k = 0; k < 8; k++) b.use('#a89d8c', { vary: 0.03, snow: 0.3 }).turn(k * 0.785, () => b.face([[-0.004, h + 0.0035, r * 0.88], [0.006, h + 0.0035, r * 0.88], [0.006, h + 0.006, r * 0.28], [-0.004, h + 0.006, r * 0.28]]));
}
/** Un maillet de carrier : une grosse pierre emmanchée, le manche le long de y. */
function maul(b: Builder, long: number, s = 1): void {
  pole(b, [0, 0, 0], [0, long, 0], 0.013 * s, WOOD_PALE, { around: 6 });
  b.use('#8b98a5', { vary: 0.05, snow: 0.4 }).move(0, long - 0.04 * s, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.085 * s], [0.036 * s, -0.08 * s], [0.046 * s, -0.02 * s], [0.046 * s, 0.02 * s], [0.036 * s, 0.08 * s], [0, 0.085 * s]], 7, { smooth: false })));
  b.use(ROPE, { vary: 0.05 }).move(0, long - 0.04 * s, 0, () => b.box(0.042 * s, 0.1 * s, 0.1 * s, { bevel: 0.01 * s, middle: true }));
}
/** Une chèvre de levage : trois perches liées, une corde, la pierre qu'elle porte. */
function hoist(b: Builder, x: number, z: number, r: number, h: number, load: number): void {
  for (const a of [0.7, 2.75, 4.9]) pole(b, [x + Math.sin(a) * r, -0.05, z + Math.cos(a) * r], [x - Math.sin(a) * 0.035, h + 0.09, z - Math.cos(a) * 0.035], 0.019, a > 2 && a < 3 ? WOOD : WOOD_DARK, { around: 6, bend: 0.2 });
  knot(b, x, h, z, 0.042);
  b.use(ROPE, { vary: 0.03, snow: 0.2 }).tube([[x, h, z], [x, load + 0.2, z]], 0.009, 4);
  for (const s of [-1, 1]) b.tube([[x, load + 0.2, z], [x + s * 0.07, load + 0.125, z - s * 0.036]], 0.007, 3);
  b.use(FRESH, { vary: 0.03, snow: 0.8 }).move(x, load, z, () => b.turn(0.5, () => b.box(0.17, 0.12, 0.13, { bevel: 0.014 })));
  b.use(ROPE).move(x, load - 0.004, z, () => b.turn(0.5, () => b.box(0.026, 0.13, 0.138, { bevel: 0 })));
}
/** Un arc : le bois ployé, sa corde, la poignée peinte. */
function bow(b: Builder, h: number): void {
  const at = (k: number): Vec3 => { const y = (k / 8) * 2 - 1; return [h * 0.2 * (1 - y * y), (y * h) / 2, 0]; };
  b.use('#8a5a34', { vary: 0.05, snow: 0.2 }).tube(Array.from({ length: 9 }, (_, k) => at(k)), Array.from({ length: 9 }, (_, k) => 0.012 - Math.abs(k - 4) * 0.0018), 5);
  b.use('#efe2c2', { snow: 0 }).tube([at(0), at(8)], 0.0035, 3);
  b.use(WHITE, { tint: 1, vary: 0 }).move(h * 0.2, -0.025, 0, () => b.box(0.028, 0.05, 0.028, { bevel: 0 }));
}
/** Un bouquetin de paille, cible des chasseurs ; il regarde vers +z. */
function decoy(b: Builder): void {
  for (const x of [-1, 1]) for (const z of [-1, 1]) pole(b, [x * 0.05, -0.15, z * 0.1], [x * 0.035, 0.2, z * 0.085], 0.013, WOOD_DARK, { around: 5, tip: 'none' });
  b.use('#dcae56', { vary: 0.04, snow: 0.6 }).move(0, 0.24, 0, () => b.ball(0.078, 0.08, 0.155, { detail: 1, rough: 0.05 }));
  b.tube([[0, 0.27, 0.1], [0, 0.35, 0.16], [0, 0.41, 0.19]], [0.052, 0.042, 0.034], 7);
  b.use('#c79a48', { vary: 0.04, snow: 0.5 }).move(0, 0.42, 0.215, () => b.pitch(0.5, () => b.ball(0.034, 0.034, 0.062, { detail: 1 })));
  b.move(0, 0.4, 0.175, () => ibex(b, 0.72, false));
  b.use(ROPE).move(0, 0.24, 0, () => b.pitch(Math.PI / 2, () => { for (const y of [-0.085, 0.07]) b.move(0, y, 0, () => b.lathe([[0.07, 0], [0.078, 0.008], [0.07, 0.018]], 9)); }));
  for (const s of [-1, 1]) b.move(s * 0.07, 0.245, -0.008, () => b.roll((-s * Math.PI) / 2, () => { for (const [r, y, tint] of [[0.056, 0.01, 1], [0.036, 0.014, 0], [0.017, 0.018, 1]] as const) b.use(tint ? WHITE : '#fff1d6', { tint, vary: 0, snow: 0.1 }).lathe([[r, y - 0.012], [r, y], [0, y + 0.001]], 10); }));
}
/** Un mannequin de paille planté dans un tas de pierres. */
function mannequin(b: Builder): void {
  for (let k = 0; k < 5; k++) rock(b, Math.sin(k * 1.257) * 0.055, 0.045, Math.cos(k * 1.257) * 0.055, 0.045);
  pole(b, [0, -0.2, 0], [0, 0.48, 0], 0.02, WOOD_DARK, { tip: 'none' });
  pole(b, [-0.2, 0.34, 0], [0.2, 0.355, 0], 0.015, WOOD, { both: true });
  b.use('#dcae56', { vary: 0.04 }).move(0, 0.12, 0, () => b.lathe([[0.055, 0], [0.088, 0.05], [0.095, 0.18], [0.06, 0.27], [0, 0.28]], 9, { rough: 0.05 }));
  b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.255, 0, () => b.lathe([[0.098, 0], [0.103, 0.006], [0.094, 0.055], [0.084, 0.06]], 9));
  b.use('#e2c795', { vary: 0.02 }).move(0, 0.47, 0, () => b.ball(0.066, 0.07, 0.064));
  for (const s of [-1, 1]) b.use('#3a2a22', { snow: 0 }).move(s * 0.025, 0.478, 0.06, () => b.ball(0.01, 0.012, 0.006, { detail: 0 }));
  b.move(-0.19, 0.34, 0.045, () => shield(b, 0.075, true));
}
/** Un râtelier : deux piliers, une barre, des sagaies. */
function rack(b: Builder, w: number, n: number): void {
  for (const s of [-1, 1]) pier(b, s * w * 0.5, 0, 0, 0.31, 0.065);
  pole(b, [-w * 0.62, 0.32, 0], [w * 0.62, 0.325, 0], 0.014, WOOD, { around: 5, both: true });
  for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * w * 0.8; spear(b, [x, 0.01, 0.13], [x * 1.05, 0.52 + (k % 2) * 0.05, -0.05]); }
}
/** Un ballot de peau ficelé. */
function bale(b: Builder, x: number, y: number, z: number, yaw: number, s = 1, color = '#bd8856', dyed = false): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use(dyed ? WHITE : color, { tint: dyed ? 1 : 0, vary: 0.04, snow: 0.7 }).box(0.19, 0.115, 0.13, { bevel: 0.032 });
    b.use(ROPE, { snow: 0.3 });
    const loop = ([[1, 0.45], [0.48, 1], [-0.48, 1], [-1, 0.45], [-1, -0.45], [-0.48, -1], [0.48, -1], [1, -0.45]] as const).map(([p, q]) => [p * 0.068, 0.0575 + q * 0.0605] as const);
    for (const q of [-0.045, 0.045]) b.move(q, 0, 0, () => b.turn(Math.PI / 2, () => b.slab(loop, 0.012)));
  })));
}
/** Une tomme de fromage. */
const cheese = (b: Builder, x: number, y: number, z: number, r = 0.05, color = '#eec65c'): void => void b.use(color, { vary: 0.05, snow: 0.3 }).move(x, y, z, () => b.lathe([[r, 0], [r, r * 0.55], [r * 0.9, r * 0.7], [0, r * 0.72]], 9));
/** Une toison roulée. */
const wool = (b: Builder, x: number, y: number, z: number, r = 0.05): void => void b.use('#f6efe0', { vary: 0.03, snow: 0.6 }).move(x, y + r * 0.7, z, () => b.ball(r, r * 0.78, r, { detail: 1, rough: 0.12, flat: true, under: 0.8 }));
/** Des coquillages enfilés, pendus entre deux points : c'est la monnaie. */
function shells(b: Builder, from: Vec3, to: Vec3, n: number, sag: number, r = 0.013): void {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - Math.sin(f * Math.PI) * sag, p[2]]; };
  b.use('#b9965f', { snow: 0 }).tube(Array.from({ length: 7 }, (_, k) => at(k / 6)), 0.004, 3);
  for (let k = 0; k < n; k++) { const p = at((k + 0.5) / n); b.use(k % 3 === 1 ? '#f0b9a0' : '#fff6e6', { vary: 0.03, snow: 0 }).move(p[0], p[1] - r * 0.4, p[2], () => b.ball(r, r * 1.2, r * 0.8, { detail: 0 })); }
}

// -------------------------------------------------------------- foyer

const hearth = (stage: Stage): MeshData => {
  const b = new Builder(6211);
  const green = stage === 2 ? 1 : 0;
  const [cx, cz] = [-0.07, -0.16];
  terrace(b, rough(0.694, 3, 1), { slabs: stage === 2 ? 7 : 0, tufts: stage === 2 ? 6 : 3, coarse: stage < 2 });
  // Le piton était là avant la maison : on s'y adosse.
  crag(b, -0.02, -0.42, 0.52, 0.62, { steps: 3, sides: 10, oval: 0.5, slim: 0.35, tufts: green });
  const peak = crag(b, 0.1, -0.4, 0.31, 1.72, { steps: 5, slim: 0.68, tufts: green });
  crag(b, -0.23, -0.44, 0.23, 1.2, { steps: 3, slim: 0.6, tufts: green });
  const dais = (u: number): readonly [number, number] => ring(cx, cz, 0.5, 0.46)(u);
  terrace(b, dais, { foot: 0, top: 0.1, rows: 1, slabs: 0, tufts: stage === 2 ? 3 : 0, coarse: stage < 2, rim: stage === 2 });
  const high = stage === 0 ? 0.17 : stage === 1 ? 0.36 : 0.48;
  const low = drum(cx, cz, 0.41, stage === 2 ? 0.385 : 0.395, 0.09, high);
  const door = (u: number): boolean => away(u, 0) < 0.062;
  const broken = (u: number, v: number): boolean => door(u) || (stage === 1 && v > 0.8 && Math.sin(u * TAU * 2 + 1) > 0.1);
  masonry(b, low, { rows: stage === 0 ? 1 : stage === 1 ? 3 : 5, width: 0.135, gap: broken });
  if (stage < 2) {
    masonry(b, (u, v) => { const p = drum(cx, cz, 0.3, 0.31, 0.09, high - 0.015)(1 - u, v); return p; }, { rows: stage === 0 ? 1 : 2, width: 0.21, deep: 0.014, gap: (u) => door(u) });
    caps(b, (u) => low(u, stage ? 0.78 : 0.86).map((q, k) => (k === 1 ? q : lerp(k ? cz : cx, q, 0.89))) as unknown as Vec3, { u0: 0.07, u1: 0.93, wide: 0.1, thick: 0.02, gap: (u) => stage === 1 && Math.sin(u * TAU * 2 + 1) <= 0.1 });
    supplies(b, 0.42, 0.34, 0.5, 6);
    heap(b, -0.43, 0.34, 0.13, 8, 0.05, STONES, 0.03);
    if (stage === 0) pegs(b, (u) => [cx + Math.sin(u * TAU) * 0.53, Math.max(-0.2, cz + Math.cos(u * TAU) * 0.53)], 7);
    if (stage === 0) {
      for (const [x, z, a] of [[-0.14, 0.44, 0.3], [0.1, 0.5, -0.2]] as const) b.use(LAUZE[1], { vary: 0.06 }).move(x, 0.03, z, () => b.turn(a, () => b.box(0.2, 0.03, 0.13, { bevel: 0.008 })));
      return b.build();
    }
    b.move(cx, 0.09, cz + 0.4, () => portal(b, 0.23, 0.3));
    scaffold(b, 0.43, 0.06, 1.35, 0.34, 0.42);
    ladder(b, [-0.3, 0.03, 0.5], [-0.24, 0.56, 0.16]);
    for (let k = 0; k < 3; k++) b.use(pick(b, LAUZE), { vary: 0.06 }).move(0.14, 0.03 + k * 0.026, 0.46, () => b.turn(k * 0.35, () => b.box(0.19, 0.024, 0.14, { bevel: 0.006 })));
    pennon(b, [cx, 0.1, cz], 0.85, 0.014, 0.26);
    return b.build();
  }
  // Le premier toit, de lauzes, fait le tour ; un étage plus petit en sort, coiffé d'herbe.
  const skirt: Spot = (u, v) => { const r = lerp(0.475, 0.235, v); return [cx + Math.sin(u * TAU) * r, 0.465 + 0.19 * v + 0.03 * Math.sin(v * Math.PI), cz + Math.cos(u * TAU) * r]; };
  for (const u of [0.13, 0.25, 0.75, 0.87]) slit(b, low, u, 0.5, 0.05, 0.07);
  lauzes(b, skirt, { rows: 3, width: 0.15 });
  const upper = drum(cx, cz, 0.265, 0.25, 0.63, 0.86);
  masonry(b, upper, { rows: 3, width: 0.115 });
  for (const u of [0, 0.17, 0.83]) slit(b, upper, u, 0.32, 0.045, 0.06, true);
  const cap = dome(cx, cz, 0.325, 0.325, 0.85, 1.14);
  turf(b, cap, { cols: 16, rows: 4, tufts: 10, bare: 0.62 });
  collar(b, cap, 0.14, 0.42, 14, 0.066, 0.1);
  // Le trou à fumée, dans sa couronne de pierres.
  for (let k = 0; k < 7; k++) rock(b, cx + Math.sin(k * 0.898) * 0.062, 1.172, cz + Math.cos(k * 0.898) * 0.062, 0.03);
  b.use('#2e221c', { snow: 0 }).move(cx, 1.176, cz, () => b.lathe([[0.05, 0], [0, 0.004]], 8));
  // L'entrée s'avance hors du vent, sous un bouquetin.
  b.move(cx, 0, cz + 0.39, () => {
    masonry(b, pan([0.165, 0.03, 0.17], [0.165, 0.03, -0.05], [0.165, 0.42, -0.05], [0.165, 0.42, 0.17]), { rows: 4, width: 0.11 });
    masonry(b, pan([-0.165, 0.03, -0.05], [-0.165, 0.03, 0.17], [-0.165, 0.42, 0.17], [-0.165, 0.42, -0.05]), { rows: 4, width: 0.11 });
    b.use(STONES[1], { vary: 0.03, snow: 0.3 }).move(0, 0.4, 0.15, () => b.slab([[-0.18, 0], [0.18, 0], [0, 0.15]], 0.05));
    lauzes(b, pan([0.24, 0.395, 0.235], [0.24, 0.395, -0.1], [0, 0.565, -0.1], [0, 0.565, 0.235]), { rows: 2, width: 0.13 });
    lauzes(b, pan([-0.24, 0.395, -0.1], [-0.24, 0.395, 0.235], [0, 0.565, 0.235], [0, 0.565, -0.1]), { rows: 2, width: 0.13 });
    caps(b, (u) => [0, 0.585, lerp(0.24, -0.1, u)], { wide: 0.09, thick: 0.026, width: 0.1, colors: LAUZE });
    b.move(0, 0.08, 0.165, () => portal(b, 0.2, 0.28, () => curtain(b, 0.2, 0.28, () => team(b))));
    b.move(0, 0.5, 0.255, () => ibex(b, 1.02));
    stairs(b, 0, 0.31, 0.27, 2, 0);
  });
  menhir(b, -0.46, 0.29, 0.52, 0.085);
  for (const [x, z, r] of [[-0.56, 0.2, 0.045], [-0.36, 0.37, 0.04], [-0.5, 0.39, 0.035]] as const) rock(b, x, 0.04, z, r);
  // Des fanions descendent du piton : ils disent d'où vient le vent.
  const flags: Vec3 = [0.63, 0.66, 0.0];
  pier(b, flags[0] - 0.01, flags[2], 0.02, 0.2, 0.1);
  pole(b, [flags[0] - 0.01, 0.1, flags[2]], [flags[0], flags[1] + 0.03, flags[2]], 0.014, WOOD_DARK, { around: 5, tip: 'point' });
  garland(b, peak, [-0.44, 0.53, 0.29], 9, 0.1);
  garland(b, peak, flags, 7, 0.09);
  pennon(b, [peak[0], cairn(b, peak[0], peak[1] - 0.03, peak[2], 0.8, 4) - 0.1, peak[2]], 0.38, 0.013, 0.34);
  firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.135);
  bench(b, 0.6, 0.2, -0.95, 0.17);
  bench(b, 0.26, 0.58, 0.35, 0.18);
  jar(b, 0.4, 0.12, 1.05, undefined, 0.03);
  basket(b, -0.28, 0.43, 0.78, '#f0dfae', 0.03, 7);
  return b.build();
};

// ------------------------------------------------------------- dépôt

const store = (stage: Stage): MeshData => {
  const b = new Builder(6221);
  terrace(b, rough(0.585, 2, 0.8), { slabs: stage === 2 ? 5 : 3, tufts: 5, coarse: stage < 2 });
  const [cz, rx, rz, high, wall] = [-0.13, 0.525, 0.42, [0.54, 0.67, 0.76][stage], 0.08];
  const hill = dome(0, cz, rx, rz, 0.02, high, wall - 0.1);
  const crest = (x: number): number => 0.03 + 0.684 * high * Math.sqrt(Math.max(0, 1 - Math.abs(x / 0.56) ** 2.3));
  // Le talus : la terre garde le froid mieux que tout. On y creuse, puis on ferme d'une façade.
  turf(b, hill, { cols: 22, rows: 5, tufts: stage === 2 ? 16 : 9, bare: stage === 2 ? 0.06 : 0.25, earth: [0.8, 0.45, 0][stage] });
  const arch = [0, 0.03, 0.15, 0.17] as const;
  const niches: ReadonlyArray<readonly [number, number, string]> = [[0.29, 0.1, '#c8703f'], [0.29, 0.31, '#b5602f'], [0.435, 0.1, '#d08a52']];
  const top = [0.13, 0.34, 0.58][stage];
  const front: Spot = (u, v) => [lerp(-0.55, 0.55, u), lerp(0.02, top, v), wall - 0.03 * v];
  const open = (u: number, v: number): boolean => {
    const [x, y] = front(u, v);
    return y > crest(x) || inVault(x, y, arch[0], arch[1], arch[2] + 0.015, arch[3]) || (stage === 2 && niches.some(([nx, ny]) => Math.abs(x - nx) < 0.07 && y > ny - 0.01 && y < ny + 0.16));
  };
  masonry(b, front, { rows: [1, 4, 7][stage], width: 0.12, gap: open });
  if (stage < 2) {
    b.use('#85663f', { vary: 0.03, snow: 0.2 }).face([[-0.53, 0, wall - 0.06], [0.53, 0, wall - 0.06], ...Array.from({ length: 11 }, (_, k): Vec3 => { const x = 0.53 - k * 0.106; return [x, crest(x) - 0.03, wall - 0.075]; })]);
    b.use('#2e221c', { vary: 0, snow: 0 }).face(vault(...arch).map(([x, y]): Vec3 => [x, y, wall - 0.05]));
    supplies(b, 0.29, 0.31, -0.3, 7);
    if (stage === 0) {
      pegs(b, (u) => [Math.sin(u * TAU) * 0.5, 0.15 + Math.max(0, Math.cos(u * TAU)) * 0.05], 6, 0.12);
      heap(b, -0.32, 0.3, 0.13, 10, 0.045, ['#8f7350', '#7d6242', '#a1835c'], 0.03);
      pile(b, 0.02, 0.45, 0.2, 4, 0.9);
      return b.build();
    }
    voussoirs(b, arch[0], arch[1], arch[2], arch[3], wall + 0.012, 9, 0.06, 0.1);
    for (const x of [-0.12, 0, 0.12]) pole(b, [x, 0, wall + 0.04], [x, 0.2 + (x ? 0.06 : 0.12), wall + 0.04], 0.013, WOOD_PALE, { around: 5 });
    scaffold(b, -0.3, 0.2, 0, 0.36, 0.36);
    ladder(b, [0.2, 0.03, 0.3], [0.22, 0.52, 0.07]);
    heap(b, 0.05, 0.42, 0.09, 7, 0.04, STONES, 0.03);
    pennon(b, [-0.05, 0.6, -0.12], 0.3, 0.012, 0.24);
    return b.build();
  }
  recess(b, vault(...arch), wall + 0.01, wall - 0.13);
  voussoirs(b, arch[0], arch[1], arch[2], arch[3], wall + 0.012, 9, 0.066, 0.13);
  caps(b, (u) => { const x = lerp(-0.545, 0.545, u); return [x, crest(x) - 0.008, wall - 0.06]; }, { wide: 0.125, thick: 0.034, width: 0.13 });
  for (const [x, y, c] of niches) niche(b, x, y, wall + 0.004, c);
  jar(b, -0.07, wall - 0.03, 1.1, '#b5602f', 0.03);
  jar(b, 0.075, wall - 0.045, 0.9, '#d08a52', 0.03);
  // La toile du joueur couvre la voûte, tenue par des pierres.
  const lay = (x: number, z: number): number => { const w = Math.min(1, Math.hypot(x / rx, (z - cz) / rz)) ** (1 / 0.85); return 0.02 + (high - 0.02) * Math.sqrt(1 - w * w); };
  const sheet: Spot = (u, v) => { const [x, z] = [(u - 0.5) * (0.44 - v * 0.06), lerp(wall + 0.045, -0.2, v)]; return [x, v < 0.01 ? 0.45 : Math.max(lay(x, z) + 0.066, z > -0.06 ? crest(x) + 0.045 : 0), z]; };
  cloth(b, sheet, 7, 6, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
  for (const [u, v] of [[0.03, 0.98], [0.97, 0.98], [0.02, 0.5], [0.98, 0.5], [0.5, 1]] as const) { const p = sheet(u, v); rock(b, p[0], p[1] + 0.012, p[2], 0.035); }
  pennon(b, [0.31, cairn(b, 0.31, 0.56, -0.2, 0.85, 5) - 0.05, -0.2], 0.36, 0.012, 0.28);
  // Le bois rentré, sous ses lauzes.
  for (const x of [-0.475, -0.195]) pier(b, x, 0.3, 0.02, 0.29, 0.06);
  pole(b, [-0.52, 0.3, 0.3], [-0.15, 0.3, 0.3], 0.018, WOOD_DARK, { both: true });
  lauzes(b, pan([-0.52, 0.295, 0.34], [-0.15, 0.295, 0.34], [-0.15, 0.36, 0.06], [-0.52, 0.36, 0.06]), { rows: 2, width: 0.13 });
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) { const [x, y] = [-0.415 + (k + (r % 2) * 0.4) * 0.077, 0.068 + r * 0.068]; pole(b, [x, y, 0.09], [x, y, 0.285 + b.random() * 0.03], 0.038, k % 2 ? '#8f6745' : '#9d7550', { around: 7, both: true, bend: 0 }); }
  // De quoi tenir l'hiver : paniers, tommes, jarres, pierres.
  heap(b, 0.38, 0.27, 0.125, 13, 0.05, STONES, 0.03);
  basket(b, -0.1, 0.38, 1.1, '#d8344a', 0.03);
  basket(b, 0.08, 0.46, 0.95, '#f0a53a', 0.03);
  for (const [x, y, z] of [[0.2, 0.03, 0.41], [0.2, 0.067, 0.412], [0.29, 0.03, 0.46]] as const) cheese(b, x, y, z, 0.052);
  jar(b, -0.27, 0.47, 0.95, '#a9552f', 0.03);
  jar(b, -0.165, 0.5, 0.72, undefined, 0.03);
  return b.build();
};

// ----------------------------------------------------------- atelier

const workshop = (stage: Stage): MeshData => {
  const b = new Builder(6241);
  const green = stage === 2 ? 1 : 0;
  terrace(b, rough(0.69, 3, 0.4), { slabs: 3, tufts: 6, color: '#b5a992', coarse: stage < 2 });
  // Le front de taille, et les gradins qu'on y a laissés.
  crag(b, -0.32, -0.31, 0.268, 0.74, { steps: 4, tufts: green, slim: 0.55 });
  crag(b, -0.06, -0.48, 0.2, 0.5, { steps: 3, tufts: green });
  for (const [x, z, w, h, d] of [[-0.2, -0.2, 0.26, 0.3, 0.22], [-0.44, -0.12, 0.2, 0.2, 0.18], [-0.02, -0.28, 0.2, 0.18, 0.18]] as const) b.use(FRESH, { vary: 0.04, snow: 0.9 }).move(x, 0, z, () => b.turn(0.12, () => b.box(w, h, d, { bevel: 0.016 })));
  // Le bloc que l'on fend : une rangée de coins, et la pierre s'ouvre.
  const split = stage === 2 ? 0.018 : 0;
  b.move(-0.3, 0.02, 0.1, () => b.turn(0.22, () => {
    for (const s of [-1, 1]) b.use(s > 0 ? FRESH : '#ddd1bd', { vary: 0.02, snow: 0.9 }).move(s * (0.092 + split), 0, 0, () => b.roll(-s * split * 2.6, () => b.box(0.18, 0.3, 0.33, { bevel: 0.016 })));
    for (let k = 0; stage && k < 5; k++) b.use(k % 2 ? WOOD : WOOD_PALE, { vary: 0.08, snow: 0.4 }).move(0, 0.275, -0.125 + k * 0.062, () => b.box(0.026 + split * 0.6, 0.07, 0.034, { bevel: 0.005, taper: 1.25 }));
  }));
  // L'auvent : un mur au dos, deux piliers devant, un pan qui descend dans le vent.
  const back = pan([0.555, 0.4, -0.42], [0.03, 0.4, -0.47], [-0.01, 0.76, -0.03], [0.615, 0.76, -0.05]);
  const front = pan([-0.01, 0.62, 0.14], [0.615, 0.62, 0.12], [0.615, 0.76, -0.05], [-0.01, 0.76, -0.03]);
  const tall = [0.12, 0.3, 0.41][stage];
  masonry(b, pan([0.545, 0.02, -0.405], [0.06, 0.02, -0.44], [0.06, tall, -0.44], [0.545, tall, -0.405]), { rows: [1, 3, 5][stage], width: 0.13 });
  masonry(b, pan([0.06, 0.02, -0.38], [0.545, 0.02, -0.345], [0.545, tall, -0.345], [0.06, tall, -0.38]), { rows: [1, 2, 3][stage], width: 0.16, deep: 0.012 });
  masonry(b, (u, v) => [0.565, lerp(0.02, stage === 2 ? 0.67 - u * 0.27 : tall, v), lerp(-0.06, -0.4, u)], { rows: [1, 3, 5][stage], width: 0.13 });
  if (stage < 2) {
    if (stage === 1) {
      for (const x of [0.06, 0.55]) pier(b, x, 0.02, 0.02, 0.6, 0.085);
      pole(b, [-0.02, 0.62, 0.02], [0.63, 0.62, 0.01], 0.022, WOOD, { both: true });
      for (let k = 0; k < 5; k++) pole(b, [0.08 + k * 0.115, 0.38, -0.42], [0.08 + k * 0.118, 0.66, 0.05], 0.014, k % 2 ? WOOD : WOOD_PALE, { around: 5, both: true });
      lauzes(b, pan([0.55, 0.4, -0.42], [0.3, 0.4, -0.44], [0.3, 0.55, -0.24], [0.6, 0.55, -0.24]), { rows: 2, width: 0.14 });
      ladder(b, [0.3, 0.03, 0.34], [0.3, 0.68, 0.06]);
      hoist(b, -0.1, 0.42, 0.17, 0.66, 0.2);
      cloth(b, pan([0.6, 0.5, 0.04], [0.61, 0.5, 0.2], [0.61, 0.61, 0.2], [0.6, 0.62, 0.04]), 2, 1, () => team(b, 0.04));
    } else {
      for (const x of [0.06, 0.55]) pier(b, x, 0.02, 0.02, 0.12, 0.09);
      pegs(b, (u) => [0.3 + Math.max(-0.28, Math.min(0.28, Math.sin(u * TAU) * 0.42)), -0.13 + Math.cos(u * TAU) * 0.26], 7, 0.06);
      b.move(0, 0.03, 0.4, () => b.turn(0.7, () => b.pitch(1.45, () => maul(b, 0.34, 1.1))));
    }
    supplies(b, 0.3, 0.42, 0.25, 7);
    heap(b, -0.46, 0.34, 0.1, 9, 0.04, [FRESH, STONES[0], STONES[3]], 0.03);
    return b.build();
  }
  for (const x of [0.055, 0.55]) pier(b, x, 0.05, 0.02, 0.62, 0.085);
  pole(b, [-0.05, 0.635, 0.06], [0.655, 0.635, 0.04], 0.026, WOOD_DARK, { both: true });
  lauzes(b, back, { rows: 4, width: 0.16 });
  lauzes(b, front, { rows: 2, width: 0.16 });
  caps(b, (u) => [lerp(-0.015, 0.62, u), 0.785, lerp(-0.03, -0.05, u)], { wide: 0.11, thick: 0.032, width: 0.12, colors: LAUZE });
  b.move(0.33, 0.8, -0.05, () => b.turn(0.25, () => b.roll(-0.42, () => axe(b, 0.42, 2.1))));
  for (const p of [back, front]) cloth(b, (u, v) => over(p, p === back ? 0.76 + u * 0.18 : 0.24 - (1 - u) * 0.18, (p === back ? 0.4 : 0.08) + v * (p === back ? 0.62 : 0.94), 0.062 + v * 0.026), 1, 6, (_, j) => (j === 1 || j === 3 ? cream(b, 0) : team(b, 0)));
  // Une toile peinte abrite l'établi de pierre.
  for (const x of [0.12, 0.6]) pole(b, [x, -0.1, 0.33], [x, 0.51, 0.32], 0.015, WOOD_DARK, { around: 5 });
  cloth(b, pan([0.09, 0.485, 0.36], [0.625, 0.485, 0.335], [0.59, 0.63, 0.09], [0.09, 0.63, 0.11], 0.035), 5, 3, (i) => (i % 2 ? cream(b) : team(b)));
  for (const x of [0.2, 0.47]) b.use(STONES[2], { vary: 0.05, snow: 0.2 }).move(x, 0, 0.16, () => b.box(0.075, 0.19, 0.15, { bevel: 0.012 }));
  b.use(STONES[0], { vary: 0.02, snow: 0.4 }).move(0.335, 0.19, 0.16, () => b.box(0.44, 0.042, 0.19, { bevel: 0.012 }));
  b.move(0.22, 0.24, 0.17, () => b.turn(0.4, () => b.roll(-Math.PI / 2, () => axe(b, 0.2, 0.75))));
  b.move(0.44, 0.232, 0.15, () => millstone(b, 0.055, 0.03, STONES[3]));
  // Meules, dalles dressées, éclats.
  b.move(-0.06, 0.03, 0.44, () => b.turn(0.4, () => millstone(b, 0.13)));
  b.move(-0.06, 0.05, 0.44, () => b.roll(0.5, () => pole(b, [0, 0, 0], [0, 0.18, 0], 0.012, WOOD_PALE, { around: 5 })));
  b.move(-0.12, 0.145, 0.235, () => b.turn(0.35, () => b.pitch(1.2, () => millstone(b, 0.115))));
  b.move(-0.53, 0, 0.19, () => b.turn(0.9, () => { for (const [k, h] of [[0, 0.42], [1, 0.36], [2, 0.3]] as const) b.use(LAUZE[k + 1], { vary: 0.04, snow: 0.8 }).move(k * 0.03 - 0.02, 0.02, 0.045 * k - 0.05, () => b.pitch(-0.2, () => b.slab([[-0.09, 0], [0.09, 0], [0.082, h * 0.9], [0.03, h], [-0.075, h * 0.92]], 0.032))); }));
  b.move(-0.38, 0.03, 0.4, () => b.pitch(-0.55, () => maul(b, 0.36, 1.25)));
  for (let k = 0; k < 13; k++) b.use(k % 3 ? FRESH : '#ddd1bd', { vary: 0.06 }).move(-0.24 + Math.sin(k * 2.4) * (0.12 + b.random() * 0.2), 0.036, 0.36 + Math.cos(k * 2.4) * (0.08 + b.random() * 0.12), () => b.turn(k, () => b.box(0.035, 0.014, 0.022, { bevel: 0, taper: 0.5 })));
  hoist(b, -0.3, 0.1, 0.27, 0.98, 0.52);
  heap(b, 0.3, 0.5, 0.09, 9, 0.036, ['#8b98a5', '#a7b0b8', '#73808d'], 0.03);
  return b.build();
};

// ---------------------------------------------------------- fonderie

const smelter = (stage: Stage): MeshData => {
  const b = new Builder(6251);
  const green = stage === 2 ? 1 : 0;
  const [cx, cz] = [-0.08, -0.19];
  terrace(b, rough(0.66, 3, 2), { slabs: 4, tufts: 5, color: mix(GRAVEL, '#6b5a50', 0.4), coarse: stage < 2 });
  // Le rocher que l'on creuse.
  crag(b, cx, cz, 0.43, 0.68, { steps: 4, sides: 9, slim: 0.45, tufts: green });
  crag(b, 0.3, -0.37, 0.19, 0.42, { steps: 2, tufts: green });
  crag(b, -0.44, -0.27, 0.16, 0.46, { steps: 3 });
  const arch = [cx, 0.03, 0.14, 0.12] as const;
  const wall = 0.245;
  const tall = [0.12, 0.27, 0.4][stage];
  const plate: Spot = (u, v) => [cx + lerp(-0.29, 0.29, u) * (1 - v * 0.22), lerp(0.02, tall, v), wall - v * 0.05];
  const open = (u: number, v: number): boolean => { const [x, y] = plate(u, v); return inVault(x, y, arch[0], arch[1], arch[2] + 0.015, arch[3]) || (stage === 2 && Math.abs(Math.abs(x - cx) - 0.215) < 0.03 && y > 0.09 && y < 0.16); };
  masonry(b, plate, { rows: [1, 3, 5][stage], width: 0.105, gap: open });
  const stack = (y: number): Spot => drum(cx, cz - 0.02, 0.185, lerp(0.185, 0.112, (y - 0.5) / 0.92), 0.5, y);
  if (stage < 2) {
    b.use('#241a17', { vary: 0, snow: 0 }).face(vault(...arch).map(([x, y]): Vec3 => [x, y, wall - 0.035]));
    heap(b, -0.44, 0.27, 0.13, 10, 0.045, ORE, 0.03);
    supplies(b, 0.36, 0.3, -0.5, 7);
    if (stage === 0) {
      pegs(b, (u) => [cx + Math.sin(u * TAU) * 0.36, wall + 0.02 + Math.max(0, Math.cos(u * TAU)) * 0.14], 6, 0.1);
      jar(b, 0.12, 0.5, 1, undefined, 0.03);
      b.move(-0.2, 0.04, 0.44, () => b.turn(1.1, () => b.pitch(1.45, () => maul(b, 0.32, 1))));
      return b.build();
    }
    voussoirs(b, arch[0], arch[1], arch[2], arch[3], wall + 0.01, 7, 0.056, 0.1);
    masonry(b, stack(0.9), { rows: 4, width: 0.11 });
    caps(b, (u) => { const p = stack(0.9)(u, 1); return [lerp(cx, p[0], 0.9), 0.895, lerp(cz - 0.02, p[2], 0.9)]; }, { wide: 0.07, thick: 0.02, width: 0.12 });
    b.use('#241a17', { snow: 0 }).move(cx, 0.86, cz - 0.02, () => b.lathe([[0.13, 0], [0, 0.001]], 10));
    scaffold(b, 0.27, 0.02, 1.3, 0.34, 0.62);
    ladder(b, [-0.3, 0.03, 0.4], [-0.2, 0.86, 0]);
    pennon(b, [0.33, 0.6, -0.14], 0.28, 0.011, 0.22);
    return b.build();
  }
  // La façade du four, sa gueule rouge et ses bouches d'air.
  recess(b, vault(...arch), wall + 0.005, wall - 0.035, '#ff5a14', 2);
  voussoirs(b, arch[0], arch[1], arch[2], arch[3], wall + 0.012, 7, 0.064, 0.12);
  caps(b, (u) => { const p = plate(u, 1); return [p[0], p[1] - 0.004, p[2] - 0.03]; }, { wide: 0.11, thick: 0.022, width: 0.13 });
  for (const s of [-1, 1]) {
    const x = cx + s * 0.215;
    recess(b, [[x - 0.03, 0.09], [x + 0.03, 0.09], [x + 0.03, 0.15], [x - 0.03, 0.15]], wall + 0.012, wall - 0.05, '#ff7a24', 2);
    b.use(STONES[0], { vary: 0.03, snow: 0.6 }).move(x, 0.15, wall + 0.01, () => b.box(0.11, 0.03, 0.06, { bevel: 0.008 }));
  }
  b.move(cx, 0.02, wall, () => {
    for (let k = 0; k < 13; k++) b.use(k % 4 === 2 ? '#3a2420' : k % 3 ? '#ff7a1f' : '#ffc04a', { glow: k % 4 === 2 ? 0 : 2, snow: 0 }).move(-0.09 + (k % 7) * 0.03, 0.03 + (k > 6 ? 0.034 : 0), k > 6 ? -0.012 : 0.022, () => b.ball(0.025, 0.021, 0.025, { detail: 0 }));
    b.use('#6b5a50', { snow: 0 }).move(0, 0, 0.115, () => b.box(0.075, 0.03, 0.15, { bevel: 0.006 }));
    b.use('#ff9a2e', { glow: 2, snow: 0, vary: 0 }).move(0, 0.031, 0.1, () => b.box(0.03, 0.006, 0.18, { bevel: 0 }));
    b.use(STONES[2], { vary: 0.05 }).move(0, 0, 0.235, () => b.box(0.17, 0.055, 0.11, { bevel: 0.014 }));
    b.use('#ffb648', { glow: 2, snow: 0, vary: 0 }).move(0, 0.053, 0.235, () => b.box(0.11, 0.007, 0.055, { bevel: 0 }));
  });
  // La cheminée monte chercher le vent ; des dalles dressées le rabattent derrière elle.
  const flue = stack(1.42);
  masonry(b, flue, { rows: 9, width: 0.11 });
  b.move(cx, 0, cz - 0.02, () => {
    b.use('#5d5048', { vary: 0.03, snow: 0.3 }).lathe([[0.128, 1.36], [0.152, 1.4], [0.152, 1.45], [0.12, 1.46], [0.1, 1.38]], 12, { smooth: false, rough: 0.05 });
    b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, 1.41, 0, () => b.lathe([[0.11, 0], [0, 0.012]], 12));
    for (let k = 0; k < 5; k++) b.use(k % 2 ? '#2b2422' : '#ffb347', { glow: k % 2 ? 0 : 2, snow: 0 }).move(Math.cos(k * 1.26) * 0.055, 1.425, Math.sin(k * 1.26) * 0.055, () => b.ball(0.028, 0.022, 0.028, { detail: 0 }));
    for (let k = 0; k < 5; k++) { const a = Math.PI + (k - 2) * 0.62; merlon(b, [Math.sin(a) * 0.135, 1.43, Math.cos(a) * 0.135], a, 0.088, 0.17 - Math.abs(k - 2) * 0.03); }
  });
  collar(b, flue, 0.52, 0.72, 10, 0.05, 0.05);
  // La bouche de pierre, à droite, où le vent s'engouffre.
  b.move(0.3, 0, 0, () => b.turn(1.05, () => portal(b, 0.1, 0.13, undefined, 0.75)));
  b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0.32, 0.03, 0.012, () => b.turn(1.05, () => b.box(0.075, 0.075, 0.012, { bevel: 0 })));
  // Charbon au sec, minerai, lingots.
  for (const [a, c] of [[[0.36, 0.03, -0.08], [0.6, 0.03, -0.16]], [[0.6, 0.03, -0.16], [0.63, 0.03, 0.06]]] as ReadonlyArray<readonly [Vec3, Vec3]>) masonry(b, pan(a, c, [c[0], 0.15, c[2]], [a[0], 0.15, a[2]]), { rows: 2, width: 0.1 });
  heap(b, 0.48, 0.02, 0.12, 14, 0.04, ['#33313a', '#25242b', '#45434d'], 0.03);
  for (const [x, z, h] of [[0.34, 0.14, 0.38], [0.6, 0.12, 0.36]] as const) pole(b, [x, -0.1, z], [x, h, z], 0.015, WOOD_DARK, { around: 5 });
  cloth(b, pan([0.33, 0.35, 0.165], [0.625, 0.33, 0.145], [0.56, 0.47, -0.2], [0.27, 0.49, -0.17], 0.04), 5, 3, (i) => (i % 2 ? cream(b) : team(b)));
  heap(b, -0.46, 0.24, 0.15, 19, 0.044, ORE, 0.03);
  basket(b, -0.31, 0.43, 1, '#d8763a', 0.03);
  for (let k = 0; k < 5; k++) b.use('#d9824a', { vary: 0.07, snow: 0.2 }).move(0.19 + (k % 3) * 0.062 + (k > 2 ? 0.03 : 0), k > 2 ? 0.065 : 0.034, 0.44 - (k % 3) * 0.02, () => b.turn(0.3, () => b.box(0.05, 0.03, 0.11, { bevel: 0.008, taper: 0.75 })));
  b.move(0.4, 0.03, 0.36, () => b.turn(-0.6, () => b.pitch(-0.5, () => maul(b, 0.32, 1))));
  return b.build();
};

// --------------------------------------------- camp des chasseurs

const camp = (stage: Stage): MeshData => {
  const b = new Builder(6261);
  const green = stage === 2 ? 1 : 0;
  const [cx, cz] = [-0.1, -0.12];
  terrace(b, rough(0.7, 2, 1.4), { slabs: 5, tufts: 8, color: '#a8977b', coarse: stage < 2 });
  // Sous la roche, là où l'on guette les bouquetins.
  crag(b, 0.08, -0.47, 0.42, 0.42, { steps: 2, sides: 9, oval: 0.48, slim: 0.3, tufts: green });
  crag(b, 0.14, -0.46, 0.24, 0.94, { steps: 4, slim: 0.66, tufts: green });
  crag(b, -0.17, -0.49, 0.2, 0.66, { steps: 3, tufts: green });
  // Le muret en demi-lune tourne le dos au vent.
  const h = [0.12, 0.3, 0.38][stage];
  const [u0, u1] = [0.19, 0.81];
  masonry(b, drum(cx, cz, 0.45, 0.43, 0.02, h, 0.96), { rows: [1, 3, 4][stage], width: 0.13, u0, u1 });
  masonry(b, (u, v) => drum(cx, cz, 0.33, 0.34, 0.02, h, 0.95)(1 - u, v), { rows: [1, 2, 2][stage], width: 0.17, deep: 0.012, u0, u1 });
  caps(b, (u) => [cx + Math.sin(u * TAU) * 0.388, h - 0.004, cz + Math.cos(u * TAU) * 0.37], { u0, u1, wide: 0.125, thick: 0.026 });
  const ridge = 0.84;
  const tent: Spot = (u, v) => { const a = lerp(0.18, 0.82, u); const p = along([cx + Math.sin(a * TAU) * 0.49, h, cz + Math.cos(a * TAU) * 0.47], [cx + lerp(0.33, -0.33, u), ridge, cz + 0.19], v); return [p[0], p[1] - 0.05 * Math.sin(v * Math.PI), p[2]]; };
  const frame = (): void => {
    for (const s of [-1, 1]) {
      pier(b, cx + s * 0.33, cz + 0.2, 0.02, 0.2, 0.1);
      pole(b, [cx + s * 0.35, 0.1, cz + 0.22], [cx + s * 0.31, ridge + 0.1, cz + 0.18], 0.02, WOOD_DARK, { around: 6, tip: 'point' });
      knot(b, cx + s * 0.318, ridge, cz + 0.19, 0.036);
    }
    pole(b, [cx - 0.4, ridge, cz + 0.19], [cx + 0.4, ridge, cz + 0.19], 0.02, WOOD, { both: true });
  };
  if (stage < 2) {
    if (stage === 0) {
      pegs(b, (u) => [cx + Math.sin(u * TAU) * 0.4, cz + 0.1 + Math.max(-0.1, Math.cos(u * TAU)) * 0.3], 6, 0.03);
      for (let k = 0; k < 4; k++) b.use(HIDE[k], { vary: 0.03 }).move(-0.4, 0.035 + k * 0.03, 0.38, () => b.turn(k * 0.3, () => b.box(0.26, 0.034, 0.19, { bevel: 0.012 })));
      for (let k = 0; k < 4; k++) pole(b, [0.18 + k * 0.045, 0.05 + (k % 2) * 0.03, 0.5], [0.46 + k * 0.035, 0.05 + (k % 2) * 0.03, -0.1], 0.017, k % 2 ? WOOD : WOOD_PALE, { both: true, around: 5 });
      supplies(b, 0, 0.48, 0.1, 5);
      return b.build();
    }
    frame();
    for (let k = 0; k < 7; k++) pole(b, tent((k + 0.5) / 7, 0), tent((k + 0.5) / 7, 1.02), 0.013, k % 2 ? WOOD : WOOD_PALE, { around: 5, both: true });
    cloth(b, (u, v) => over(tent, 0.06 + u * 0.36, 0.04 + v * 0.6, 0.024), 6, 3, (i, j) => b.use(HIDE[(i + j) % 3], { vary: 0.03, snow: 0.3 }));
    ladder(b, [-0.28, 0.03, 0.46], [-0.26, 0.86, 0.1]);
    for (let k = 0; k < 3; k++) b.use(HIDE[k], { vary: 0.03 }).move(0.42, 0.035 + k * 0.03, 0.3, () => b.turn(k * 0.3, () => b.box(0.24, 0.034, 0.18, { bevel: 0.012 })));
    supplies(b, 0.06, 0.48, 0.1, 5);
    pennon(b, [cx + 0.33, ridge, cz + 0.19], 0.3, 0.011, 0.22);
    return b.build();
  }
  frame();
  // Le toit : des peaux cousues, tendues du muret au faîte, lestées de pierres.
  cloth(b, tent, 12, 4, (i, j) => (j === 3 ? team(b, 0) : j === 0 ? b.use(i % 2 ? '#fff1d6' : HIDE[2], { vary: 0.03, snow: 0.5 }) : b.use(HIDE[((i >> 1) * 3 + j) % 4], { vary: 0.03, snow: 0.5 })));
  b.use('#7a5232', { snow: 0.2 });
  for (let k = 1; k < 6; k++) b.tube([0.02, 0.35, 0.7, 0.98].map((v) => over(tent, k / 6, v, 0.012)), 0.0075, 4);
  b.use(ROPE);
  for (const v of [0.3, 0.73]) b.tube(Array.from({ length: 13 }, (_, k) => over(tent, k / 12, v, 0.016)), 0.01, 4);
  for (let k = 0; k < 11; k++) { const p = over(tent, (k + 0.5) / 11, 0.05, 0.028); rock(b, p[0], p[1], p[2], 0.034 + b.random() * 0.012); }
  for (const u of [0.12, 0.3, 0.7, 0.88]) { const p = over(tent, u, 0.3, 0.035); rock(b, p[0], p[1], p[2], 0.032); }
  // Le bord s'avance en auvent, à la couleur du joueur.
  cloth(b, pan([cx - 0.37, ridge - 0.13, cz + 0.36], [cx + 0.37, ridge - 0.13, cz + 0.36], [cx + 0.34, ridge + 0.03, cz + 0.185], [cx - 0.34, ridge + 0.03, cz + 0.185], 0.02), 8, 2, (i) => (i % 2 ? cream(b, 0.015) : team(b, 0.015)));
  b.move(cx, ridge + 0.075, cz + 0.215, () => ibex(b, 1.15));
  for (const s of [-1, 1]) b.move(cx + s * 0.34, ridge + 0.02, cz + 0.2, () => ibex(b, 0.75, false));
  // Dedans : la couche de fourrures.
  for (let k = 0; k < 3; k++) b.use(HIDE[(k * 2) % 4], { vary: 0.03, snow: 0 }).move(cx - 0.13 + k * 0.12, 0.035 + k * 0.012, cz - 0.02, () => b.turn(k * 0.2 - 0.2, () => b.box(0.2, 0.03, 0.26, { bevel: 0.012 })));
  // Les arcs, les flèches, les cordes de paroi.
  b.move(-0.445, 0, 0.3, () => b.turn(0.4, () => {
    for (const s of [-1, 1]) pole(b, [s * 0.16, -0.1, 0], [s * 0.15, 0.42, 0], 0.016, WOOD_DARK, { around: 5 });
    for (const y of [0.16, 0.37]) pole(b, [-0.2, y, 0], [0.2, y, 0], 0.012, WOOD, { around: 5, both: true });
    for (let k = 0; k < 3; k++) b.move(-0.13 + k * 0.105, 0.26, 0.03, () => bow(b, 0.4));
  }));
  b.move(-0.31, 0.02, 0.46, () => b.roll(0.12, () => {
    b.use(HIDE[3], { vary: 0.04, snow: 0.3 }).lathe([[0.032, 0], [0.042, 0.02], [0.044, 0.17], [0.036, 0.17], [0, 0.12]], 8);
    for (let k = 0; k < 5; k++) {
      const [x, z] = [Math.sin(k * 1.257) * 0.02, Math.cos(k * 1.257) * 0.02];
      pole(b, [x, 0.1, z], [x * 1.5, 0.27, z * 1.5], 0.0055, WOOD_PALE, { around: 4, tip: 'none' });
      b.use(k % 2 ? '#fff1d6' : WHITE, { tint: k % 2 ? 0 : 1, vary: 0 }).blade([x * 1.4, 0.21, z * 1.4], [x * 3, 1, z * 3], 0.07, 0.03, [z, 0.2, -x]);
    }
  }));
  coil(b, 0.24, 0.045, 0.47, 0.075, 4);
  coil(b, 0.1, 0.045, 0.57, 0.055, 3);
  b.move(0.45, 0.02, 0.22, () => b.turn(-0.95, () => decoy(b)));
  b.move(0.5, 0, -0.16, () => b.turn(0.95, () => stretched(b, 0.3, 0.44, HIDE[1])));
  firepit(b, -0.06, 0.44, 0.085);
  bench(b, -0.12, 0.6, 0.1, 0.2);
  return b.build();
};

// ---------------------------------------------------------- caserne

const barracks = (stage: Stage): MeshData => {
  const b = new Builder(6271);
  const green = stage === 2 ? 1 : 0;
  const edge = rough(0.858, 3, 1);
  terrace(b, edge, { slabs: stage === 2 ? 7 : 0, tufts: stage === 2 ? 6 : 3, rim: false, coarse: true });
  // Le rocher ferme l'enceinte par derrière.
  crag(b, 0.03, -0.69, 0.45, 0.46, { steps: 2, sides: 9, oval: 0.4, slim: 0.3, tufts: green });
  const peak = crag(b, 0.14, -0.66, 0.22, 0.98, { steps: 4, slim: 0.68, tufts: green });
  crag(b, -0.17, -0.69, 0.18, 0.7, { steps: 3 });
  const [u0, u1] = [0.056, 0.944];
  const crest = (u: number): number => [0.1, 0.17, 0.22][stage] + (stage ? 0.13 : 0) * Math.min(1, away(u, 0) / 0.28);
  const ringed = (r: number, turn = false): Spot => (u, v) => { const w = turn ? 1 - u : u; const p = edge(w); return [p[0] * (r - v * 0.012), lerp(0.02, crest(w), v), p[1] * (r - v * 0.012)]; };
  const gone = (u: number): boolean => stage === 1 && away(u, 0.22) < 0.05;
  masonry(b, ringed(0.985), { rows: [1, 2, 4][stage], width: stage === 2 ? 0.165 : 0.27, u0, u1, mesh: 0.16, gap: stage === 1 ? (u, v) => gone(u) && v > 0.4 : undefined });
  masonry(b, ringed(0.875, true), { rows: [1, 1, 2][stage], width: stage === 2 ? 0.24 : 0.3, deep: 0.014, u0, u1, mesh: 0.16, gap: stage === 1 ? (u, v) => gone(1 - u) && v > 0.4 : undefined });
  caps(b, (u) => { const p = edge(u); return [p[0] * 0.925, crest(u) - 0.006, p[1] * 0.925]; }, { u0, u1, wide: 0.11, thick: 0.026, width: stage === 2 ? 0.18 : 0.26, gap: gone });
  // La salle, longue et basse.
  const [w, d, eave, top] = [0.9, 0.34, 0.29, 0.6];
  const hall = (draw: () => void): void => void b.move(-0.02, 0, -0.36, () => b.turn(0.05, draw));
  const [hx, hz] = [0.51, 0.25];
  const front = pan([-hx, eave - 0.02, hz], [hx, eave - 0.02, hz], [hx - 0.05, top, 0], [-hx + 0.05, top, 0], 0.012);
  const back = pan([hx, eave - 0.02, -hz], [-hx, eave - 0.02, -hz], [-hx + 0.05, top, 0], [hx - 0.05, top, 0], 0.012);
  const high = [0.11, 0.22, eave][stage];
  hall(() => {
    for (const a of [0, 1, 2, 3]) b.turn((a * Math.PI) / 2, () => { const [l, z] = a % 2 ? [d / 2, w / 2] : [w / 2, d / 2]; masonry(b, pan([-l, 0.02, z], [l, 0.02, z], [l, high, z - 0.01], [-l, high, z - 0.01]), { rows: [1, 2, 4][stage], width: stage === 2 ? 0.14 : 0.17 }); });
  });
  // Les deux tours de la porte.
  const posts = (y: number, rows: number): void => {
    for (const s of [-1, 1]) {
      masonry(b, drum(s * 0.25, 0.75, 0.092, 0.078, 0, y), { rows, width: 0.115 });
      b.use(STONES[1], { snow: 0.9 }).move(s * 0.25, y, 0.75, () => b.lathe([[0.076, -0.02], [0.092, 0], [0.09, 0.03], [0, 0.036]], 9, { smooth: false, rough: 0.05 }));
    }
  };
  if (stage < 2) {
    posts([0.12, 0.26][stage], [1, 2][stage]);
    supplies(b, -0.38, 0.4, -0.4, 5);
    if (stage === 0) {
      pegs(b, (u) => edge(0.08 + u * 0.84).map((q) => q * 0.8) as unknown as [number, number], 10, 0);
      heap(b, 0.42, 0.16, 0.13, 9, 0.055, STONES, 0.03);
      for (let k = 0; k < 4; k++) b.use(pick(b, LAUZE), { vary: 0.05 }).move(-0.5, 0.03 + k * 0.028, 0.08, () => b.turn(k * 0.3, () => b.box(0.22, 0.026, 0.16, { bevel: 0.007 })));
      return b.build();
    }
    hall(() => {
      for (const x of [-w / 2, 0, w / 2]) pole(b, [x, 0, 0], [x, top - 0.02, 0], 0.024, WOOD_DARK);
      pole(b, [-hx + 0.02, top, 0], [hx - 0.02, top, 0], 0.022, WOOD, { both: true });
      for (let k = 0; k < 5; k++) pole(b, front((k + 0.5) / 5, 0), front((k + 0.5) / 5, 1), 0.014, k % 2 ? WOOD : WOOD_PALE, { around: 5, tip: 'none' });
      lauzes(b, back, { rows: 2, to: 0.5, u0: 0.4, width: 0.16 });
      b.move(0, 0.02, d / 2 + 0.01, () => portal(b, 0.2, 0.25));
    });
    scaffold(b, 0.2, -0.05, 0.05, 0.42, 0.36);
    ladder(b, [-0.28, 0.03, 0.1], [-0.28, 0.6, -0.3]);
    pennon(b, [-0.02, top, -0.36], 0.32, 0.013, 0.26);
    return b.build();
  }
  hall(() => {
    for (const s of [-1, 1]) b.turn((s * Math.PI) / 2, () => b.use(STONES[2], { vary: 0.03, snow: 0.3 }).move(0, eave - 0.01, w / 2 - 0.03, () => b.slab([[-0.2, 0], [0.2, 0], [0, 0.3]], 0.05)));
    lauzes(b, front, { rows: 4, width: 0.155 });
    lauzes(b, back, { rows: 3, width: 0.19 });
    caps(b, (u) => [lerp(-hx + 0.04, hx - 0.04, u), top + 0.02, 0], { wide: 0.12, thick: 0.03, width: 0.13, colors: LAUZE });
    for (const x of [-0.29, 0.29]) for (const s of [0, 1]) cloth(b, (u, v) => { const t = (s ? -1 : 1) * (u - 0.5) * 0.18; return over(s ? back : front, s ? 0.5 - (x + t) / 0.95 : 0.5 + (x + t) / 0.95, 0.08 + v * 0.92, 0.07 + v * 0.03 + Math.sin(v * Math.PI) * 0.014); }, 2, 5, (_, j) => (j === 1 ? cream(b, 0) : team(b, 0)));
    for (const s of [-1, 1]) b.move(s * (hx - 0.09), top + 0.02, 0, () => b.turn(s * 0.9, () => ibex(b, 0.85, false)));
    b.move(0, 0.02, d / 2 + 0.02, () => portal(b, 0.2, 0.24, () => curtain(b, 0.2, 0.24, () => b.use(HIDE[1], { vary: 0.04, snow: 0 }))));
    for (const [x, plain] of [[-0.33, false], [0.33, true]] as const) b.move(x, 0.16, d / 2 + 0.035, () => shield(b, 0.074, plain));
  });
  // Des dalles dressées tout du long : personne ne les escalade.
  for (let k = 0; k < 29; k++) { const u = lerp(u0 + 0.02, u1 - 0.02, (k + 0.5) / 29); if (away(u, 0.5) < 0.07) continue; const p = edge(u); merlon(b, [p[0] * 0.945, crest(u) + 0.014, p[1] * 0.945], u * TAU, 0.105, 0.115); }
  for (const u of [0.115, 0.175, 0.825, 0.885]) { const p = edge(u); b.move(p[0] * 1.006, 0.14, p[1] * 1.006, () => b.turn(u * TAU, () => shield(b, 0.08))); }
  posts(0.52, 5);
  b.use(STONES[0], { vary: 0.03, snow: 0.9 }).move(0, 0.545, 0.75, () => b.box(0.71, 0.075, 0.14, { bevel: 0.02, taper: 0.95 }));
  b.move(0, 0.64, 0.765, () => ibex(b, 1.25));
  for (const s of [-1, 1]) { merlon(b, [s * 0.25, 0.61, 0.75], 0, 0.12, 0.13, 0.05); b.move(s * 0.25, 0.5, 0.843, () => hanging(b, 0.12, 0.27)); }
  // La cour.
  b.move(-0.36, 0.02, 0.24, () => b.turn(0.3, () => mannequin(b)));
  b.move(0.44, 0.02, 0.14, () => b.turn(-0.85, () => rack(b, 0.36, 4)));
  firepit(b, 0.1, 0.36, 0.1);
  bench(b, 0.28, 0.46, 0.9, 0.2);
  pennon(b, [peak[0], peak[1] - 0.05, peak[2]], 0.4, 0.013, 0.32);
  return b.build();
};

// -------------------------------------------------------------- tour

const tower = (stage: Stage): MeshData => {
  const b = new Builder(6281);
  terrace(b, rough(0.402, 3, 2), { slabs: 0, tufts: stage === 2 ? 5 : 3 });
  const waist = (y: number): number => 0.205 + 0.105 * (1 - y / 1.64) ** 1.7;
  const top = stage === 0 ? 0.13 : stage === 1 ? 0.82 : 1.6;
  const body: Spot = (u, v) => { const y = lerp(0.02, top, v); return [Math.sin(u * TAU) * waist(y), y, Math.cos(u * TAU) * waist(y)]; };
  const door = (u: number, v: number): boolean => away(u, 0) < 0.062 && lerp(0.02, top, v) < 0.33;
  const broken = (u: number, v: number): boolean => door(u, v) || (stage === 1 && v > 0.86 && Math.sin(u * TAU * 2 + 0.6) > 0);
  masonry(b, body, { rows: [2, 9, 17][stage], width: 0.125, deep: 0.024, gap: broken });
  // L'escalier : des dalles prises dans le mur, qui montent en vis.
  const last = stage === 2 ? 19 : 8;
  for (let k = 0; stage && k <= last; k++) {
    const [u, y] = [0.11 + k * 0.0615, 0.05 + k * 0.081];
    b.turn(u * TAU, () => b.use(STONES[k % 2 ? 0 : 3], { vary: 0.05, snow: 0.9 }).move(0, y, waist(y) + 0.028, () => b.box(0.105, 0.034, 0.125, { bevel: 0.008 })));
  }
  if (stage < 2) {
    caps(b, (u) => body(u, stage ? 0.84 : 0.9).map((q, k) => (k === 1 ? q + 0.004 : q * 0.88)) as unknown as Vec3, { wide: 0.09, thick: 0.022, gap: (u) => away(u, 0) < (stage ? 0 : 0.06) });
    b.use('#8f8779', { vary: 0.02, snow: 0.6 }).lathe([[waist(top) * 0.92, top * 0.66], [0, top * 0.68]], 12);
    if (stage === 0) {
      pegs(b, ring(0, 0, 0.372), 7, 0.06);
      supplies(b, 0.02, -0.02, 0.4, 6, 0.09);
      return b.build();
    }
    b.move(0, 0.02, waist(0.1), () => portal(b, 0.15, 0.26));
    scaffold(b, 0, 0, 0.3, 0.26, 1.0);
    ladder(b, [-0.14, 0.03, 0.375], [-0.1, 0.92, 0.2], 0.05);
    heap(b, -0.285, 0.19, 0.075, 7, 0.036, STONES, 0.03);
    pennon(b, [0.1, 0.95, -0.1], 0.36, 0.011, 0.22);
    return b.build();
  }
  b.move(0, 0.02, waist(0.1) - 0.005, () => portal(b, 0.15, 0.27, () => curtain(b, 0.15, 0.27, () => b.use(HIDE[1], { vary: 0.05, snow: 0 })), 0.85));
  for (const [u, y] of [[0.02, 0.86], [0.55, 0.7], [0.75, 1.1]] as const) slit(b, body, u, y / 1.6, 0.035, 0.09);
  // La plate-forme déborde sur des encorbellements ; un parapet de dalles dressées.
  const gate = 0.11 + last * 0.0615 - 1;
  masonry(b, drum(0, 0, 0.225, 0.305, 1.52, 1.64), { rows: 2, width: 0.11 });
  b.use('#b3a998', { vary: 0.02, snow: 0.9 }).lathe([[0.3, 1.645], [0, 1.65]], 14);
  masonry(b, drum(0, 0, 0.305, 0.31, 1.64, 1.75), { rows: 1, width: 0.11, gap: (u) => away(u, gate) < 0.05 });
  masonry(b, (u, v) => drum(0, 0, 0.25, 0.25, 1.645, 1.75)(1 - u, v), { rows: 1, width: 0.14, deep: 0.01, gap: (u) => away(1 - u, gate) < 0.05 });
  for (let k = 0; k < 15; k++) { const u = (k + 0.5) / 15; if (away(u, gate) > 0.06) merlon(b, [Math.sin(u * TAU) * 0.282, 1.745, Math.cos(u * TAU) * 0.282], u * TAU, 0.088, 0.095); }
  // L'abri du guetteur et le feu d'alerte.
  for (const [x, z] of [[-0.13, -0.19], [0.13, -0.19], [-0.14, 0.02], [0.14, 0.02]] as const) pier(b, x, z, 1.64, 2.02, 0.055);
  const roof = hat(0, -0.085, 0.24, 2.0, 2.24);
  lauzes(b, roof, { rows: 3, width: 0.12, thick: 0.022 });
  collar(b, roof, 0.42, 0.74, 8, 0.05, 0.1);
  pennon(b, [0, 2.2, -0.085], 0.44, 0.013, 0.34);
  b.use(STONES[2], { vary: 0.03, snow: 0.2 }).move(0, 1.645, 0.165, () => b.lathe([[0.05, 0], [0.085, 0.075], [0.07, 0.085], [0, 0.07]], 8, { smooth: false, rough: 0.05 }));
  b.move(0, 1.72, 0.165, () => blaze(b, 0.85));
  for (const u of [-0.17, 0, 0.17, 0.5]) b.turn(u * TAU, () => b.move(0, 1.66, 0.345, () => hanging(b, 0.13, 0.3)));
  for (const [x, z, r] of [[-0.31, 0.2, 0.055], [-0.35, 0.1, 0.04], [0.02, -0.37, 0.05]] as const) rock(b, x, 0.04, z, r);
  return b.build();
};

// ------------------------------------------------------------ marché

/** Un étal, face à +z : deux piliers et des lauzes au dos, une toile rayée devant, un comptoir de pierre. */
function stall(b: Builder, w: number, stage: Stage, goods?: () => void): void {
  const h = [0.1, 0.4, 0.4][stage];
  for (const s of [-1, 1]) pier(b, s * w * 0.46, -0.13, 0.02, h, 0.07);
  b.use(STONES[2], { vary: 0.03, snow: 0.3 }).move(0, 0.02, 0.09, () => b.box(w * 0.86, stage ? 0.12 : 0.06, 0.1, { bevel: 0.012 }));
  if (stage === 0) return;
  for (const s of [-1, 1]) pole(b, [s * w * 0.47, -0.05, 0.02], [s * w * 0.47, 0.435, 0.02], 0.014, WOOD_DARK, { around: 5 });
  pole(b, [-w * 0.55, 0.42, 0.02], [w * 0.55, 0.42, 0.02], 0.013, WOOD, { around: 5, both: true });
  if (stage === 1) return;
  b.use(STONES[0], { vary: 0.02, snow: 0.4 }).move(0, 0.14, 0.1, () => b.box(w * 0.96, 0.034, 0.17, { bevel: 0.01 }));
  lauzes(b, pan([w * 0.56, 0.39, -0.2], [-w * 0.56, 0.39, -0.2], [-w * 0.55, 0.495, -0.02], [w * 0.55, 0.495, -0.02]), { rows: 2, width: 0.16, thick: 0.024 });
  cloth(b, pan([-w * 0.57, 0.38, 0.13], [w * 0.57, 0.38, 0.13], [w * 0.55, 0.53, -0.05], [-w * 0.55, 0.53, -0.05], 0.02), 7, 2, (i) => (i % 2 ? cream(b, 0.012) : team(b, 0.012)));
  for (let k = 0; k < 7; k++) { const [x, d] = [((k + 0.5) / 7 - 0.5) * w * 1.14, w * 0.081]; (k % 2 ? cream(b, 0.02) : team(b, 0.02)); b.face([[x - d, 0.378, 0.131], [x, 0.335, 0.136], [x + d, 0.378, 0.131]]); }
  goods?.();
}
/** Une balance : un pilier, un fléau, deux plateaux ; d'un côté la marchandise, de l'autre les coquillages. */
function scales(b: Builder): void {
  pier(b, 0, 0, 0.02, 0.24, 0.11);
  pole(b, [0, 0.2, 0], [0, 0.56, 0], 0.018, WOOD_DARK, { around: 6, tip: 'point' });
  const [l, r]: Vec3[] = [[-0.19, 0.47, 0], [0.19, 0.53, 0]];
  pole(b, l, r, 0.013, WOOD_PALE, { around: 5, both: true });
  knot(b, 0, 0.5, 0, 0.03);
  for (const [p, load] of [[l, true], [r, false]] as const) {
    const y = p[1] - 0.2;
    b.use(ROPE, { snow: 0 });
    for (let k = 0; k < 3; k++) b.tube([p, [p[0] + Math.sin(k * 2.1 + 0.5) * 0.07, y + 0.012, Math.cos(k * 2.1 + 0.5) * 0.07]], 0.0045, 3);
    b.use('#c69753', { vary: 0.04, snow: 0.3 }).move(p[0], y, 0, () => b.lathe([[0.03, -0.012], [0.082, 0.014], [0.076, 0.018], [0, 0.002]], 10));
    for (let k = 0; k < 5; k++) b.use(load ? ORE[k % 4] : k % 2 ? '#fff6e6' : '#f0b9a0', { vary: 0.06, snow: 0.2 }).move(p[0] + Math.sin(k * 2.4) * 0.034, y + 0.022 + (k > 3 ? 0.02 : 0), Math.cos(k * 2.4) * 0.034, () => b.ball(0.024, load ? 0.022 : 0.017, 0.022, { detail: 0, flat: load }));
  }
}

const market = (stage: Stage): MeshData => {
  const b = new Builder(6291);
  const edge = rough(0.785, 3, 2.4);
  terrace(b, edge, { slabs: 0, tufts: 6, color: '#b3a892', coarse: true });
  // Une place ronde, dallée, ouverte à la caravane.
  const laid = [1, 1, 3][stage];
  for (const [k, r] of [0.62, 0.43, 0.245].entries()) if (k < laid) caps(b, (u) => { const p = edge(u); return [p[0] * r * 1.03, 0.032, p[1] * r * 1.03]; }, { wide: 0.165, thick: 0.009, width: 0.21 });
  // Le muret l'abrite du vent sur trois côtés.
  const [u0, u1, h] = [0.165, 0.835, [0.08, 0.12, 0.17][stage]];
  const low = (r: number, turn = false): Spot => (u, v) => { const p = edge(turn ? 1 - u : u); return [p[0] * r, lerp(0.02, h, v), p[1] * r]; };
  masonry(b, low(0.985), { rows: stage ? 2 : 1, width: 0.17, u0, u1 });
  masonry(b, low(0.88, true), { rows: 1, width: 0.2, deep: 0.014, u0, u1 });
  caps(b, (u) => { const p = edge(u); return [p[0] * 0.93, h - 0.005, p[1] * 0.93]; }, { u0, u1, wide: 0.1, thick: 0.026, width: 0.18 });
  // Au fond, trois arcades basses.
  const [half, front, rise, back] = [0.42, -0.43, [0.12, 0.3, 0.41][stage], [0.12, 0.36, 0.56][stage]];
  const bays = [-0.27, 0, 0.27] as const;
  const [r, spring] = [0.1, 0.13];
  const wall: Spot = (u, v) => [lerp(-half, half, u), lerp(0.02, rise, v), front];
  masonry(b, wall, { rows: [1, 3, 5][stage], width: 0.115, gap: (u, v) => { const [x, y] = wall(u, v); return bays.some((m) => inVault(x, y, m, 0.03, r + 0.012, spring)); } });
  for (const s of [-1, 1]) masonry(b, s > 0 ? pan([half, 0.02, front], [half, 0.02, -0.63], [half, back, -0.63], [half, rise, front]) : pan([-half, 0.02, -0.63], [-half, 0.02, front], [-half, rise, front], [-half, back, -0.63]), { rows: [1, 2, 4][stage], width: 0.15 });
  masonry(b, pan([half, 0.02, -0.635], [-half, 0.02, -0.635], [-half, back, -0.635], [half, back, -0.635]), { rows: [1, 2, 4][stage], width: 0.26 });
  const goods = (at: number): void => b.move(at * 0.5, 0, 0.03, () => b.turn(at * -0.95, () => stall(b, 0.42, stage, () => {
    if (at < 0) {
      for (const [x, y, z] of [[-0.13, 0, 0.08], [-0.13, 0.037, 0.082], [-0.13, 0.074, 0.08], [-0.03, 0, 0.12], [-0.03, 0.037, 0.118]] as const) cheese(b, x, 0.174 + y, z, 0.052, x < -0.1 ? '#eec65c' : '#f3dfa2');
      for (const [x, y, z] of [[0.07, 0, 0.1], [0.155, 0, 0.12], [0.11, 0.06, 0.11]] as const) wool(b, x, 0.17 + y, z, 0.048);
    } else {
      heap(b, -0.12, 0.11, 0.065, 8, 0.03, ORE, 0.175);
      for (const [x, y] of [[0.0, 0], [0.07, 0], [0.035, 0.042]] as const) b.use(FRESH, { vary: 0.05, snow: 0.3 }).move(x, 0.174 + y, 0.12, () => b.box(0.062, 0.04, 0.08, { bevel: 0.008 }));
      jar(b, 0.155, 0.1, 0.7, '#b5602f', 0.174);
    }
    shells(b, [-0.2, 0.36, 0.1], [0, 0.36, 0.1], 4, 0.06, 0.018);
    shells(b, [0, 0.36, 0.1], [0.2, 0.36, 0.1], 4, 0.05, 0.018);
  })));
  for (const s of [-1, 1]) goods(s);
  if (stage < 2) {
    supplies(b, stage ? 0.12 : -0.05, 0.42, 0.3, stage ? 5 : 7);
    if (stage === 0) {
      pegs(b, (u) => edge(0.2 + u * 0.6).map((q) => q * 0.72) as unknown as [number, number], 7, 0);
      heap(b, 0.4, 0.44, 0.1, 8, 0.042, STONES, 0.03);
      for (let k = 0; k < 4; k++) b.use(pick(b, STONES), { vary: 0.05 }).move(-0.42, 0.03 + k * 0.026, 0.42, () => b.turn(k * 0.3, () => b.box(0.2, 0.024, 0.15, { bevel: 0.007 })));
      return b.build();
    }
    for (const m of bays) voussoirs(b, m, 0.03, r, spring, front + 0.008, 5, 0.045, 0.07);
    for (let k = 0; k < 6; k++) pole(b, [lerp(-0.38, 0.38, k / 5), rise - 0.02, -0.38], [lerp(-0.36, 0.36, k / 5), back + 0.05, -0.66], 0.013, k % 2 ? WOOD : WOOD_PALE, { around: 5, both: true });
    scaffold(b, 0, -0.27, 0, 0.4, 0.28);
    pennon(b, [0, 0.03, -0.56], 1.0, 0.015, 0.28);
    return b.build();
  }
  b.use('#3a2c24', { vary: 0, snow: 0 }).face([[-half, 0.02, front - 0.09], [half, 0.02, front - 0.09], [half, rise, front - 0.09], [-half, rise, front - 0.09]]);
  for (const m of bays) voussoirs(b, m, 0.03, r, spring, front + 0.008, 7, 0.045, 0.09);
  const roof = pan([-0.47, 0.385, -0.35], [0.47, 0.385, -0.35], [0.455, 0.57, -0.625], [-0.455, 0.57, -0.625]);
  lauzes(b, roof, { rows: 3, width: 0.15 });
  caps(b, (u) => [lerp(-0.465, 0.465, u), 0.575, -0.628], { wide: 0.1, thick: 0.03, width: 0.13, colors: LAUZE });
  for (const [a, c] of [[0.1, 0.3], [0.7, 0.9]]) cloth(b, (u, v) => over(roof, lerp(a, c, u), 0.06 + v * 0.94, 0.062 + v * 0.02), 4, 3, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
  for (const [m, c, fill] of [[-0.27, '#c8703f', '#d8344a'], [0.27, '#d08a52', '#f0a53a']] as const) {
    jar(b, m - 0.035, front - 0.03, 0.8, c, 0.03);
    b.use(WOOD_PALE, { vary: 0.05, snow: 0.3 }).move(m + 0.045, 0.03, front + 0.065, () => b.lathe([[0.04, 0], [0.062, 0.05], [0.052, 0.045], [0, 0.03]], 8));
    heap(b, m + 0.045, front + 0.065, 0.045, 5, 0.027, [fill], 0.07);
  }
  for (let k = 0; k < 5; k++) b.use(HIDE[(k * 3) % 4], { vary: 0.05, snow: 0.3 }).move(0, 0.03 + k * 0.027, front + 0.03, () => b.turn((k % 3) * 0.14 - 0.1, () => b.box(0.15, 0.025, 0.13, { bevel: 0 })));
  for (const s of [-1, 1]) shells(b, [s * 0.04, 0.33, front + 0.05], [s * 0.24, 0.33, front + 0.05], 5, 0.05, 0.017);
  // Le mât : on le voit d'une vallée à l'autre, et ses fanions tiennent toute la place.
  const mast: Vec3 = [0, 1.42, -0.56];
  cairn(b, mast[0], 0.53, mast[2], 1, 3);
  pole(b, [mast[0], 0.02, mast[2]], mast, 0.021, WOOD_DARK, { around: 6, tip: 'none' });
  pennon(b, [mast[0], mast[1] - 0.04, mast[2]], 0.2, 0.016, 0.42);
  for (const s of [-1, 1]) garland(b, [mast[0], mast[1] - 0.06, mast[2]], [s * 0.66, 0.5, 0.2], 9, 0.13, 1.05);
  for (const s of [-1, 1]) { pier(b, s * 0.665, 0.215, 0.02, 0.24, 0.1); pole(b, [s * 0.665, 0.2, 0.215], [s * 0.665, 0.53, 0.215], 0.014, WOOD_DARK, { around: 5, tip: 'point' }); }
  // Peser, compter, charger.
  b.move(-0.405, 0.02, 0.4, () => b.turn(0.3, () => scales(b)));
  b.use(STONES[0], { vary: 0.02, snow: 0.8 }).move(0.33, 0.02, 0.56, () => b.turn(0.5, () => b.box(0.3, 0.035, 0.14, { bevel: 0.01 })));
  for (const [x, z, n] of [[0.24, 0.61, 5], [0.33, 0.56, 4], [0.41, 0.515, 3]] as const) cairn(b, x, 0.055, z, 0.55, n);
  shells(b, [0.24, 0.16, 0.63], [0.41, 0.13, 0.54], 6, 0.04, 0.016);
  bale(b, 0.55, 0.03, 0.36, 0.5, 1.05);
  bale(b, 0.42, 0.03, 0.33, 0.2, 0.95, '#cf9f6c');
  bale(b, 0.49, 0.145, 0.345, 0.9, 0.95, '#ffffff', true);
  bale(b, -0.25, 0.03, 0.6, -0.3, 0.95, '#ddb98a');
  return b.build();
};

const STAGED = { hearth, store, workshop, smelter, camp, barracks, tower, market } as const;

export const MOUNTAIN: Record<string, () => MeshData> = Object.fromEntries(Object.entries(STAGED).flatMap(([name, make]) => [[`make:${name}.mountain0`, () => make(2)], [`site:${name}.mountain0`, () => make(0)], [`site:${name}.mountain1`, () => make(1)]]));
