import { barrel, logs, STONE, WOOD, WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import { cross, lerp, sub, unit, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, type MeshData } from './lib/engine/mesh.ts';

/**
 * Les bâtiments de l'âge de pierre au premier bronze : bois brut, chaume, peaux, pierre sèche, torchis, corde et os.
 * Chacun est dessiné trois fois par la même fonction : fondations (0), charpente (1), fini (2). Les formes sont donc les mêmes
 * du premier piquet au faîte. Façade vers +z, talus jusqu'à y = -0.3 pour les pentes ; `tint: 1` porte la couleur du joueur.
 */

export type Stage = 0 | 1 | 2;
/** Une pente : `u` fait le tour (0 devant, dans le sens de +x), `v` monte du bord (0) au faîte (1). */
export type Spot = (u: number, v: number) => Vec3;
export type Plan = (u: number) => readonly [number, number];

export const TAU = Math.PI * 2;
export const WHITE = '#ffffff';
export const CREAM = '#fff1d6';
export const ROPE = '#cfb27c';
export const BONE = '#f4e8cf';
export const FLINT = '#8b98a5';
export const CLAY = '#c8703f';
export const DAUB = '#e0bd8d';
export const EARTH = '#b48c5e';
export const HIDE = ['#cf9f6c', '#bd8856', '#ddb98a', '#a97848'] as const;
export const THATCH = { low: '#cd9d49', high: '#f4d68a' } as const;
export const BARK = { low: '#7d5636', high: '#a87c50' } as const;

export const along = (a: Vec3, b: Vec3, f: number): Vec3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
export const size = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);
export const ring = (cx: number, cz: number, rx: number, rz = rx): Plan => (u) => [cx + Math.sin(u * TAU) * rx, cz + Math.cos(u * TAU) * rz];
/** La distance entre deux angles comptés en tours. */
export const away = (u: number, from: number): number => Math.abs(((((u - from) % 1) + 1.5) % 1) - 0.5);

// ------------------------------------------------------------- pentes

/** Un toit autour d'un point ou d'une faîtière (demi-longueur `ridge`, le long de x). `brow` le relève au-dessus de l'entrée. */
export const crown = (o: { x?: number; z?: number; rx: number; rz?: number; ridge?: number; low: number; high: number; belly?: number; brow?: number; at?: number; dip?: number }): Spot => {
  const { x = 0, z = 0, rx, rz = rx, ridge = 0, low, high, belly = 0.08, brow = 0, at = 0, dip = 0 } = o;
  return (u, v) => {
    const s = Math.sin(u * TAU);
    const c = Math.cos(u * TAU);
    const wide = Math.max(0, 1 - v);
    const lift = brow * Math.exp(-((away(u, at) / 0.085) ** 2)) * wide ** 1.5;
    const end = Math.max(-1, Math.min(1, s * 1.5));
    return [x + s * (rx - ridge * 0.35) * wide + end * ridge * (0.35 + v * 0.65), low + (high - low) * (v + belly * Math.sin(v * Math.PI)) + lift + dip * end * end * v, z + c * (rz + lift * 0.5) * wide];
  };
};
/** Un pan plat : quatre coins, bas gauche, bas droite, haut droite, haut gauche, vus de dehors. */
export const pan = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, sag = 0): Spot => (u, v) => {
  const p = along(along(a, b, u), along(d, c, u), v);
  return [p[0], p[1] - sag * Math.sin(u * Math.PI) * Math.sin(Math.min(1, Math.max(0, v)) * Math.PI), p[2]];
};
export const normal = (roof: Spot, u: number, v: number): Vec3 => {
  const w = Math.min(v, 0.96);
  return unit(cross(sub(roof(u + 0.01, w), roof(u - 0.01, w)), sub(roof(u, w + 0.02), roof(u, w - 0.02))));
};
export const over = (roof: Spot, u: number, v: number, lift: number): Vec3 => {
  const p = roof(u, v);
  const n = normal(roof, u, v);
  return [p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift];
};

/** Un repère posé en `o` : x suit `side`, z suit `down`, y sort de la surface. */
export function facing(b: Builder, o: Vec3, side: Vec3, down: Vec3, draw: () => void): void {
  const z = unit(down);
  const y = unit(cross(z, side));
  const x = cross(y, z);
  b.within([x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]], draw);
}
/** Un repère dont l'axe y va de `o` vers `to`. */
export function upright(b: Builder, o: Vec3, to: Vec3, draw: () => void): void {
  const y = unit(sub(to, o));
  const x = unit(cross(y, Math.abs(y[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
  const z = cross(x, y);
  b.within([x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]], draw);
}

/** Des bottes de paille, ou des écorces, posées rang sur rang le long d'une pente. */
export function cover(b: Builder, roof: Spot, o: { rows: number; width?: number; thick?: number; low?: string; high?: string; from?: number; to?: number; u0?: number; u1?: number; plank?: boolean; fringe?: boolean }): void {
  const { rows, width = 0.085, thick = 0.042, low = THATCH.low, high = THATCH.high, from = 0, to = 1, u0 = 0, u1 = 1, plank = false, fringe = !plank } = o;
  const r = b.random;
  const closed = u1 - u0 > 0.999;
  const dark = mix(low, '#3a2414', 0.5);
  const step = (to - from) / rows;
  // Dessous, une peau sombre qui ne laisse rien passer.
  const cols = closed ? 18 : 6;
  for (let i = 0; i < cols; i++) {
    for (let k = 0; k < 4; k++) {
      const [a, c] = [u0 + (i / cols) * (u1 - u0), u0 + ((i + 1) / cols) * (u1 - u0)];
      const [d, e] = [from + (k / 4) * (to - from), from + ((k + 1) / 4) * (to - from)];
      const quad = [roof(a, d), roof(c, d), roof(c, e), roof(a, e)];
      b.use(dark, { vary: 0, snow: 0 }).face(quad);
      b.face(quad.map(([x, y, z]): Vec3 => [x, y - 0.012, z]).reverse(), 0.8);
    }
  }
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    const top = Math.min(to + (closed ? 0 : 0.03), v + step * 1.5);
    let far = 0;
    for (let i = 0; i < 16; i++) far += size(sub(roof(u0 + ((i + 1) / 16) * (u1 - u0), v + step * 0.3), roof(u0 + (i / 16) * (u1 - u0), v + step * 0.3)));
    const n = Math.max(closed ? 7 : 1, Math.round(far / width));
    const half = (0.5 / n) * (u1 - u0);
    for (let i = 0; i < n; i++) {
      const u = u0 + half * (2 * i + 1 + (closed && k % 2 ? 1 : 0));
      const [foot, head] = [roof(u, v), roof(u, top)];
      const side = sub(roof(u + half, v + step * 0.2), roof(u - half, v + step * 0.2));
      const w = size(side) * 0.6;
      const h = size(sub(roof(u + half, top), roof(u - half, top))) * 0.6;
      const l = size(sub(head, foot));
      const old = r() < 0.14 ? 0.24 : 0;
      const tone = mix(mix(low, high, Math.min(1, (0.25 + v * 0.75) * (0.75 + r() * 0.5))), '#8a6a3c', old);
      const t = thick * (0.85 + r() * 0.3);
      const j = plank ? (r() - 0.5) * 0.04 : 0;
      const jag = [0, 0, 0].map(() => (plank ? j : (r() - 0.35) * 0.045));
      facing(b, head, side, sub(foot, head), () => {
        const crest = plank ? 0.72 : 1.25;
        const [hl, hm, hr]: Vec3[] = [[-h, t * 0.4, 0], [0, t * 0.55, 0], [h, t * 0.4, 0]];
        const [fl, fm, fr]: Vec3[] = [[-w, t * 1.25, l + jag[0]], [(r() - 0.5) * w * 0.5, t * (0.55 + crest), l + jag[1]], [w, t * 1.25, l + jag[2]]];
        const [gl, gr]: Vec3[] = [[-w, 0, l + jag[0] - 0.01], [w, 0, l + jag[2] - 0.01]];
        b.use(tone, { vary: 0.035, snow: 1 });
        b.face([hl, fl, fm, hm], 0.94).face([hm, fm, fr, hr], 1.03);
        b.use(mix(tone, '#7a4c1c', plank ? 0.25 : 0.32), { vary: 0.05, snow: 0.3 });
        b.face([fl, gl, gr, fr, fm]).face([hl, [-h, -0.01, 0], gl, fl]).face([hr, fr, gr, [h, -0.01, 0]]);
      });
      if (fringe && k === 0) {
        const out = normal(roof, u, 0.05);
        const fall = unit(sub(foot, head));
        for (let q = 0; q < 2; q++) {
          b.use(mix(low, high, r() * 0.5), { vary: 0.12, snow: 0.5 });
          b.blade(along(over(roof, u - half * 0.7, 0.03, 0.02), over(roof, u + half * 0.7, 0.03, 0.02), r()), [fall[0] + (r() - 0.5) * 0.3, fall[1] - 0.35, fall[2] + (r() - 0.5) * 0.3], 0.075 + r() * 0.03, 0.026, out, 1, 0);
        }
      }
    }
  }
}

/** Une corde ou une gaule qui fait le tour d'une pente. */
export function hoop(b: Builder, roof: Spot, v: number, r: number, lift: number, u0 = 0, u1 = 1, n = 26): void {
  b.tube(Array.from({ length: n + 1 }, (_, k) => over(roof, u0 + (k / n) * (u1 - u0), v, lift)), r, 4);
}
/** Une étoffe nouée autour d'un toit, un pan sur deux à la couleur du joueur, taillée en pointes. */
export function collar(b: Builder, roof: Spot, v0: number, v1: number, n: number, lift = 0.1, point = 0.05): void {
  for (let i = 0; i < n; i++) {
    const [a, m, c] = [i / n, (i + 0.5) / n, (i + 1) / n];
    b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0.02, snow: 0.6 });
    const [top0, top1, low0, low1] = [over(roof, a, v1, lift * 0.8), over(roof, c, v1, lift * 0.8), over(roof, a, v0, lift), over(roof, c, v0, lift)];
    b.face([low0, low1, top1, top0]);
    b.face([low0, over(roof, m, v0 - point, lift), low1]);
  }
  b.use(ROPE, { snow: 0.3 });
  hoop(b, roof, v1, 0.015, lift * 0.72);
}
/** Le bouquet de paille lié au sommet d'un cône. */
export function topknot(b: Builder, [x, y, z]: Vec3, s = 1): void {
  b.move(x, y, z, () => {
    b.use('#dfb45f', { vary: 0.07 }).lathe([[0.1 * s, -0.06 * s], [0.074 * s, 0.012 * s], [0.04 * s, 0.05 * s], [0.05 * s, 0.075 * s], [0, 0.09 * s]], 10, { smooth: false, rough: 0.07 });
    b.use(ROPE).move(0, 0.045 * s, 0, () => b.lathe([[0.044 * s, 0], [0.056 * s, 0.01 * s], [0.044 * s, 0.022 * s]], 9));
    b.use('#e8c06a', { vary: 0.12 });
    for (let k = 0; k < 9; k++) b.blade([0, 0.06 * s, 0], [Math.cos(k * 2.4) * 0.6, 1, Math.sin(k * 2.4) * 0.6], 0.12 * s, 0.035 * s, [Math.cos(k * 2.4), 0.8, Math.sin(k * 2.4)], 1, 0.005);
  });
}
/** Des bottes à cheval sur une faîtière, tenues par deux gaules. */
export function ridgecap(b: Builder, from: Vec3, to: Vec3, low: string = THATCH.low, high: string = THATCH.high): void {
  const n = Math.max(3, Math.round(size(sub(to, from)) / 0.085));
  for (let k = 0; k < n; k++) {
    const p = along(from, to, (k + 0.5) / n);
    facing(b, p, sub(to, from), [0, 0, 1], () => {
      b.use(mix(low, high, 0.45 + b.random() * 0.4), { vary: 0.05 });
      const w = (size(sub(to, from)) / n) * 0.54;
      const t = 0.045 + b.random() * 0.012;
      for (const s of [-1, 1]) {
        const d = 0.13 + b.random() * 0.03;
        const quad: Vec3[] = [[-w * s, t, 0], [-w * s, t * 0.2 - d * 0.62, s * d], [w * s, t * 0.2 - d * 0.62, s * d], [w * s, t, 0]];
        b.face(quad);
        b.face([[-w * s, t * 0.2 - d * 0.62, s * d], [-w * s, -0.04 - d * 0.62, s * d * 0.94], [w * s, -0.04 - d * 0.62, s * d * 0.94], [w * s, t * 0.2 - d * 0.62, s * d]], 0.75);
      }
    });
  }
}

// -------------------------------------------------------------- bois

/** Une perche de bois brut : un peu tordue, le bout taillé net (`cut`) ou en pointe. */
export function pole(b: Builder, from: Vec3, to: Vec3, r: number, color: string = WOOD, o: { around?: number; tip?: 'cut' | 'point' | 'none'; both?: boolean; bend?: number } = {}): void {
  const { around = 6, tip = 'cut', both = false, bend = 0.5 } = o;
  const m = along(from, to, 0.5);
  const j = (): number => (b.random() - 0.5) * r * bend;
  b.use(color, { vary: 0.09, snow: 0.4 }).tube([from, [m[0] + j(), m[1] + j(), m[2] + j()], to], [r * 1.05, r, r * 0.9], around);
  for (const [end, start, k] of [[to, from, 0.9], ...(both ? [[from, to, 1.05]] : [])] as Array<[Vec3, Vec3, number]>) {
    if (tip === 'none') continue;
    b.use(tip === 'cut' ? '#e2bd8a' : mix(color, '#e2bd8a', 0.6), { vary: 0.05, snow: 0.4 });
    upright(b, end, [end[0] * 2 - start[0], end[1] * 2 - start[1], end[2] * 2 - start[2]], () => b.lathe(tip === 'cut' ? [[r * k, -0.001], [0, r * 0.18]] : [[r * k, -0.001], [0, r * 3]], around));
  }
}
export const knot = (b: Builder, x: number, y: number, z: number, r = 0.024): void => void b.use(ROPE, { vary: 0.06, snow: 0.2 }).move(x, y, z, () => b.ball(r, r * 0.8, r, { detail: 0 }));
export function ladder(b: Builder, foot: Vec3, head: Vec3, w = 0.07): void {
  const side = unit(cross([0, 1, 0], sub(head, foot)));
  const at = (f: number, s: number): Vec3 => { const p = along(foot, head, f); return [p[0] + side[0] * s * w, p[1], p[2] + side[2] * s * w]; };
  for (const s of [-1, 1]) pole(b, at(0, s), at(1, s), 0.014, WOOD, { around: 5 });
  const n = Math.round(size(sub(head, foot)) / 0.1);
  for (let k = 1; k < n; k++) b.use(WOOD_PALE, { vary: 0.1 }).tube([at(k / n, -1.25), at(k / n, 1.25)], 0.011, 4);
}
/** Une échelle, deux perches et trois planches : de quoi monter plus haut. */
export function scaffold(b: Builder, x: number, z: number, yaw: number, w: number, h: number): void {
  b.move(x, 0, z, () => b.turn(yaw, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pole(b, [(sx * w) / 2, -0.25, sz * 0.075], [(sx * w) / 2, h + (sz > 0 ? 0.16 : 0.1), sz * 0.07], 0.015, WOOD_PALE, { around: 5 });
    for (const sz of [-1, 1]) pole(b, [-w / 2 - 0.05, h - 0.02, sz * 0.085], [w / 2 + 0.05, h - 0.015, sz * 0.085], 0.012, WOOD, { around: 5, both: true });
    pole(b, [-w / 2, 0.02, 0.09], [w / 2, h - 0.03, 0.09], 0.01, WOOD, { around: 4, tip: 'none' });
    for (let k = 0; k < 3; k++) b.use('#d8ae78', { vary: 0.1 }).move((b.random() - 0.5) * 0.04, h, -0.06 + k * 0.06, () => b.box(w + 0.1, 0.017, 0.054, { bevel: 0 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) knot(b, (sx * w) / 2, h - 0.02, sz * 0.08, 0.021);
  }));
}
/** Des gaules tressées entre des piquets, le long d'un tracé. */
export function wattle(b: Builder, plan: Plan, u0: number, u1: number, h: number, stakes: number, rows: number, sink = 0.12): void {
  const p = (k: number, q: number, y: number): Vec3 => {
    const u = u0 + ((k + q) / stakes) * (u1 - u0);
    const [x, z] = plan(u);
    return [x, y, z];
  };
  for (let k = 0; k <= stakes; k++) {
    const a = p(k, 0, -sink);
    pole(b, a, [a[0], h * (1.05 + b.random() * 0.25), a[2]], 0.014, WOOD_DARK, { around: 5 });
  }
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < stakes; k++) {
      const y = 0.03 + ((h - 0.04) * r) / Math.max(1, rows - 1);
      const s = (k + r) % 2 ? 0.016 : -0.016;
      const mid = p(k, 0.5, y + (b.random() - 0.5) * 0.012);
      const l = Math.hypot(mid[0], mid[2]) || 1;
      b.use(r % 2 ? '#b98f58' : '#d2ab74', { vary: 0.1, snow: 0.6 }).tube([p(k, 0, y), [mid[0] + (mid[0] / l) * s, mid[1], mid[2] + (mid[2] / l) * s], p(k, 1, y)], 0.013, 4);
    }
  }
}

// ------------------------------------------------- terre, pierre, peaux

/** La terre battue : un contour irrégulier, un talus qui descend dans la pente, des herbes au bord. */
export function ground(b: Builder, reach: (a: number) => number, tufts = 9, color = EARTH, top = 0.022): void {
  const n = 27;
  const at = (k: number, f: number, y: number): Vec3 => {
    const a = (k / n) * TAU;
    const r = reach(a) * f * (f < 0.9 ? 1 + 0.07 * Math.sin(a * 3 + f * 9) + 0.04 * Math.sin(a * 7 + f * 5) : 1);
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const worn = (f: number): string => mix(color, '#d9b684', f);
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0, top + 0.012, color], [0.24, top + 0.011, worn(0.24)], [0.42, top + 0.009, worn(0.18)], [0.6, top + 0.006, worn(0.1)], [0.78, top + 0.002, color], [0.93, top - 0.004, mix(color, '#8f7a45', 0.22)], [1, -0.03, mix(color, '#7d6a3e', 0.45)], [0.985, -0.3, '#7c5f40']];
  for (let r = 1; r < rows.length; r++) {
    for (let k = 0; k < n; k++) {
      b.use(rows[r][2], { vary: 0.022, snow: 0.8 });
      const quad = [at(k, rows[r][0], rows[r][1]), at(k + 1, rows[r][0], rows[r][1]), at(k + 1, rows[r - 1][0], rows[r - 1][1]), at(k, rows[r - 1][0], rows[r - 1][1])];
      b.face(r === 1 ? quad.slice(0, 3) : quad);
    }
  }
  for (let k = 0; k < tufts; k++) tuft(b, at((k + b.random() * 0.8) * (n / tufts), 0.93, -0.01));
}
export function tuft(b: Builder, p: Vec3, s = 1): void {
  for (let k = 0; k < 5; k++) {
    const a = k * 1.3 + b.random();
    b.use(k % 2 ? '#8fb048' : '#a9c55a', { vary: 0.1, sway: 0.05, snow: 0.8 }).blade([p[0] + Math.cos(a) * 0.015, p[1], p[2] + Math.sin(a) * 0.015], [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], (0.07 + b.random() * 0.05) * s, 0.024 * s, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.95);
  }
}
export const rock = (b: Builder, x: number, y: number, z: number, r: number, color: string = b.random() < 0.5 ? STONE : '#9d968b', detail = 0): void =>
  void b.use(color, { vary: 0.1, snow: 0.7 }).move(x, y, z, () => b.turn(b.random() * 6, () => b.ball(r, r * (0.72 + b.random() * 0.2), r * 0.88, { detail, flat: true, rough: 0.13, under: 0.75 })));
/** Un mur de pierre sèche le long d'un tracé, de `u0` à `u1`. */
export function drystone(b: Builder, plan: Plan, u0: number, u1: number, h: number, r: number, sink = 0.3): void {
  let far = 0;
  const p = (u: number): Vec3 => [plan(u)[0], 0, plan(u)[1]];
  for (let k = 0; k < 24; k++) far += size(sub(p(u0 + ((k + 1) / 24) * (u1 - u0)), p(u0 + (k / 24) * (u1 - u0))));
  const n = Math.round(far / (r * 1.72));
  const rows = Math.max(1, Math.round(h / (r * 1.25)));
  for (let row = -1; row < rows; row++) {
    for (let k = 0; k < n; k++) {
      const u = u0 + ((k + 0.5 + (row % 2 ? 0.25 : -0.25)) / n) * (u1 - u0);
      const q = r * (row < 0 ? 1.18 : 0.94 + b.random() * 0.2);
      rock(b, plan(u)[0], row < 0 ? -0.05 : h * ((row + 0.5) / rows), plan(u)[1], q);
    }
  }
  // Le cœur du mur, pour que rien ne passe entre les pierres.
  for (let k = 0; k < 20; k++) {
    const [a, c] = [p(u0 + (k / 20) * (u1 - u0)), p(u0 + ((k + 1) / 20) * (u1 - u0))];
    const quad: Vec3[] = [[a[0], -sink, a[2]], [c[0], -sink, c[2]], [c[0], h * 0.94, c[2]], [a[0], h * 0.94, a[2]]];
    b.use('#857d71', { vary: 0.03, snow: 0.3 }).face(quad).face([...quad].reverse());
  }
}
/** Un mur rond ou ovale de torchis, ses poteaux, et le clayonnage là où l'enduit est tombé. */
export function daub(b: Builder, cx: number, cz: number, rx: number, rz: number, h: number, posts: number, gap = 0.07, color = DAUB): void {
  b.move(cx, 0, cz, () => b.size(rx, 1, rz, () => {
    b.use(mix(color, '#8a6a48', 0.45), { vary: 0.01, snow: 0.3 }).lathe([[1.09, -0.3], [1.09, 0.04], [1.02, 0.075]], 22);
    b.use(color, { vary: 0.01, snow: 0.2 }).lathe([[1.025, 0.06], [0.985, h * 0.45], [1, h]], 22);
  }));
  const plan = ring(cx, cz, rx * 1.02, rz * 1.02);
  for (let k = 0; k < posts; k++) {
    const u = (k + 0.5) / posts;
    if (away(u, 0) < gap) continue;
    const [x, z] = plan(u);
    pole(b, [x + (x - cx) * 0.04, -0.2, z + (z - cz) * 0.04], [x, h + 0.02, z], 0.021, WOOD_DARK, { tip: 'none', around: 5 });
  }
  for (const u of [0.17, 0.44, 0.7, 0.86]) {
    const y = h * (0.32 + b.random() * 0.25);
    for (let q = 0; q < 3; q++) {
      const [a, c] = [plan(u - 0.028 + q * 0.004), plan(u + 0.028 - q * 0.004)];
      b.use(q % 2 ? '#9a713f' : '#b98f58', { vary: 0.08, snow: 0 }).tube([[a[0], y + q * 0.024, a[1]], [plan(u)[0], y + q * 0.024, plan(u)[1]], [c[0], y + q * 0.024, c[1]]], 0.013, 4);
    }
  }
}
/** Des pointes peintes sur un mur, à la couleur du joueur. */
export function motif(b: Builder, plan: Plan, y: number, h: number, n: number, u0: number, u1: number): void {
  for (let k = 0; k < n; k++) {
    const [a, m, c] = [0, 0.5, 1].map((q) => plan(u0 + ((k + 0.08 + q * 0.84) / n) * (u1 - u0)));
    b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.1 }).face([[a[0], y, a[1]], [c[0], y, c[1]], [m[0], y + h, m[1]]]);
  }
}
/** Une toile ou une peau tendue entre quatre coins (bas gauche, bas droite, haut droite, haut gauche). `paint` choisit chaque lé. */
export function cloth(b: Builder, roof: Spot, nu: number, nv: number, paint: (i: number, j: number) => void, thin = 0.01): void {
  for (let i = 0; i < nu; i++) {
    for (let j = 0; j < nv; j++) {
      const quad = [roof(i / nu, j / nv), roof((i + 1) / nu, j / nv), roof((i + 1) / nu, (j + 1) / nv), roof(i / nu, (j + 1) / nv)];
      const n = unit(cross(sub(quad[1], quad[0]), sub(quad[3], quad[0])));
      paint(i, j);
      b.face(quad);
      paint(i, j);
      b.face(quad.map((p): Vec3 => [p[0] - n[0] * thin, p[1] - n[1] * thin, p[2] - n[2] * thin]).reverse(), 0.86);
    }
  }
}
export const team = (b: Builder, sway = 0.006): void => void b.use(WHITE, { tint: 1, vary: 0.025, snow: 0.5, sway });
export const cream = (b: Builder, sway = 0.006): void => void b.use(CREAM, { vary: 0.025, snow: 0.5, sway });
/** Une bannière en longueur, pendue en `y` = 0, une bande et un signe clairs. */
export function hanging(b: Builder, w: number, h: number): void {
  const flag: Spot = (u, v) => [(u - 0.5) * w, (v - 1) * h, Math.sin(v * 5 + u * 2) * 0.012];
  cloth(b, flag, 2, 5, (_, j) => (j === 3 ? cream(b, 0.012) : team(b, 0.012)));
  for (const s of [0, 1]) b.use(WHITE, { tint: 1, vary: 0.02, sway: 0.012 }).face([[(s - 0.5) * w, -h, 0], [(s - 0.25) * w, -h - w * 0.3, 0.004], [s * w * 0.5, -h, 0]]);
  pole(b, [-w * 0.62, 0.005, 0], [w * 0.62, 0.005, 0], 0.011, WOOD_DARK, { around: 5, both: true });
}
/** Un fanion au bout d'une perche. */
export function pennon(b: Builder, from: Vec3, h: number, r = 0.014, long = 0.32): void {
  const head: Vec3 = [from[0], from[1] + h, from[2]];
  pole(b, from, head, r, WOOD_DARK, { around: 5, tip: 'point' });
  const flag: Spot = (u, v) => [head[0] + u * long, head[1] - 0.03 - (1 - v) * 0.19 * (1 - u * 0.75) - u * 0.045, head[2] + Math.sin(u * 7) * 0.03 * u];
  cloth(b, flag, 5, 1, () => team(b, 0.05));
}

// ------------------------------------------------------------- choses

export function jar(b: Builder, x: number, z: number, s = 1, color: string = CLAY, y = 0.015): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.05, snow: 0.4 }).lathe([[0.042, 0], [0.075, 0.06], [0.074, 0.105], [0.036, 0.145], [0.046, 0.17], [0.034, 0.17], [0.026, 0.14]], 10);
    b.use('#4a2f22', { snow: 0 }).move(0, 0.15, 0, () => b.lathe([[0.034, 0], [0, 0.001]], 8));
    b.use(CREAM, { vary: 0.02 }).move(0, 0.072, 0, () => b.lathe([[0.0755, 0], [0.0785, 0.003], [0.0785, 0.017], [0.0755, 0.02]], 10));
  }));
}
export function basket(b: Builder, x: number, z: number, s: number, fill: string, y = 0.012, bits = 9): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#c69753', { vary: 0.04, snow: 0.3 }).lathe([[0.06, 0], [0.086, 0.045], [0.09, 0.08], [0.078, 0.08], [0, 0.062]], 11, { smooth: false });
    b.use('#96693a').move(0, 0.035, 0, () => b.lathe([[0.08, 0], [0.09, 0.007], [0.082, 0.014]], 11));
    b.use('#e2b970').move(0, 0.072, 0, () => b.lathe([[0.088, 0], [0.1, 0.008], [0.088, 0.018]], 11));
    for (let g = 0; g < bits; g++) b.use(fill, { vary: 0.13, snow: 0.4 }).move(Math.cos(g * 0.86) * (g < bits - 2 ? 0.052 : 0.015), 0.084 + (g < bits - 2 ? 0 : 0.022), Math.sin(g * 0.86) * (g < bits - 2 ? 0.052 : 0.015), () => b.ball(0.028, 0.025, 0.028, { detail: 0 }));
  }));
}
export const bones = (b: Builder, path: readonly Vec3[], r: readonly number[], around = 6): void => void b.use(BONE, { vary: 0.03, snow: 0.3 }).tube(path, r, around);
/** Une ramure de cerf dressée, son crâne au pied ; face à +z. */
export function antlers(b: Builder, s = 1, skull = true): void {
  b.size(s, s, s, () => {
    if (skull) {
      b.use(BONE, { vary: 0.03, snow: 0.3 }).move(0, 0.0, 0.03, () => b.pitch(0.5, () => b.ball(0.045, 0.085, 0.04, { detail: 1, shape: (v) => (v[1] < 0 ? 0.75 : 1) })));
      for (const q of [-1, 1]) b.use('#3a2a20', { snow: 0 }).move(q * 0.025, 0.012, 0.068, () => b.ball(0.012, 0.015, 0.008, { detail: 0 }));
    }
    for (const q of [-1, 1]) {
      bones(b, [[q * 0.025, 0.05, 0.02], [q * 0.12, 0.12, 0], [q * 0.19, 0.25, 0.02], [q * 0.15, 0.4, 0.06]], [0.019, 0.017, 0.013, 0.005], 5);
      bones(b, [[q * 0.1, 0.105, 0], [q * 0.11, 0.18, 0.08]], [0.013, 0.004], 4);
      bones(b, [[q * 0.17, 0.2, 0.012], [q * 0.26, 0.31, 0.04]], [0.012, 0.004], 4);
      bones(b, [[q * 0.19, 0.27, 0.02], [q * 0.24, 0.42, 0.0]], [0.011, 0.004], 4);
    }
  });
}
/** Un crâne de bison, face à +z. */
export function bison(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    b.use(BONE, { vary: 0.02, snow: 0.3 }).ball(0.075, 0.1, 0.05, { detail: 1, shape: (v) => (v[1] < -0.1 ? 1 + v[1] * 0.35 : 1) });
    for (const q of [-1, 1]) {
      b.use('#3a2a20', { snow: 0 }).move(q * 0.042, 0.015, 0.036, () => b.ball(0.017, 0.02, 0.012, { detail: 0 }));
      b.move(q * 0.014, -0.062, 0.03, () => b.ball(0.007, 0.012, 0.006, { detail: 0 }));
      b.use('#5b463a', { vary: 0.04, snow: 0.3 }).tube([[q * 0.055, 0.055, 0], [q * 0.13, 0.065, 0], [q * 0.17, 0.13, 0.01], [q * 0.145, 0.19, 0.02]], [0.026, 0.022, 0.014, 0.004], 6);
    }
  });
}
/** Une sagaie plantée ou appuyée : hampe, ligature, pointe de silex. */
export function spear(b: Builder, foot: Vec3, head: Vec3): void {
  pole(b, foot, head, 0.011, WOOD_PALE, { around: 5, tip: 'none' });
  upright(b, head, along(foot, head, 2), () => {
    b.use(ROPE).move(0, -0.03, 0, () => b.lathe([[0.013, 0], [0.018, 0.015], [0.013, 0.035]], 5));
    b.use(FLINT, { vary: 0.06, snow: 0.2 }).size(1, 1, 0.4, () => b.lathe([[0.014, 0], [0.036, 0.04], [0, 0.13]], 6, { smooth: false }));
  });
}
/** Un bouclier rond de cuir peint, face à +z. */
export function shield(b: Builder, r: number, plain = false): void {
  b.pitch(Math.PI / 2, () => {
    b.use(plain ? HIDE[1] : WHITE, { tint: plain ? 0 : 1, vary: 0.02, snow: 0.2 }).lathe([[r * 0.9, 0.012], [r * 0.45, 0.03], [0, 0.034]], 10);
    b.use(WOOD_DARK, { snow: 0.2 }).lathe([[0, -0.01], [r, -0.006], [r, 0.014], [r * 0.87, 0.02]], 10);
    b.use(CREAM, { vary: 0.02, snow: 0.2 });
    for (let k = 0; k < 4; k++) b.turn((k * TAU) / 4 + 0.4, () => b.move(0, 0.027, r * 0.56, () => b.pitch(0.3, () => b.box(r * 0.17, 0.007, r * 0.42, { bevel: 0, middle: true, taper: 1 }))));
    b.use(BONE).move(0, 0.032, 0, () => b.ball(r * 0.2, r * 0.16, r * 0.2, { detail: 0 }));
  });
}
/** Un tas de cailloux à facettes. */
export function heap(b: Builder, x: number, z: number, wide: number, n: number, r: number, colors: readonly string[], y = 0): void {
  b.use(mix(colors[0], '#4a3a2a', 0.35), { vary: 0.03 }).move(x, y - 0.03, z, () => b.lathe([[wide * 0.92, 0], [wide * 0.55, r * 1.3 + 0.03], [0, wide * 0.55 + 0.03]], 8, { rough: 0.1 }));
  for (let k = 0; k < n; k++) {
    const f = Math.sqrt((k + 0.5) / n);
    const a = k * 2.4;
    const q = r * (0.75 + b.random() * 0.5);
    rock(b, x + Math.sin(a) * f * wide * 0.9, y + (1 - f) * wide * 0.62 + q * 0.4, z + Math.cos(a) * f * wide * 0.9, q, colors[k % colors.length]);
  }
}
/** Une pile de rondins couchés, bouts clairs vers +z. */
export function pile(b: Builder, x: number, z: number, yaw: number, n: number, s = 1): void {
  b.move(x, 0.012, z, () => b.turn(yaw, () => b.size(s, s, s, () => b.move(-0.0375 * Math.ceil(n * 0.6), 0, 0, () => logs(b, n)))));
}
/** Une botte de paille liée, debout ou couchée. */
export function sheaf(b: Builder, x: number, y: number, z: number, s = 1, yaw = 0, lying = false): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.pitch(lying ? Math.PI / 2 : 0, () => b.size(s, s, s, () => {
    b.use('#dcae56', { vary: 0.05 }).lathe([[0, 0], [0.075, 0], [0.045, 0.1], [0.075, 0.19], [0, 0.2]], 8, { smooth: false, rough: 0.08 });
    b.use(ROPE).move(0, 0.09, 0, () => b.lathe([[0.046, 0], [0.054, 0.01], [0.046, 0.02]], 8));
  }))));
}
/** Une hache de pierre emmanchée, le manche le long de y, la lame vers +x. */
export function axe(b: Builder, long: number, s = 1, blade: string = FLINT): void {
  pole(b, [0, 0, 0], [0, long, 0], 0.013 * s, WOOD_PALE, { around: 6 });
  b.use(blade, { vary: 0.06, snow: 0.3 }).move(0.012 * s, long - 0.045 * s, 0, () => b.slab([[-0.065, -0.02], [0.03, -0.03], [0.1, -0.052], [0.115, 0], [0.1, 0.052], [0.03, 0.03], [-0.065, 0.02]].map(([x, y]) => [x * s, y * s] as const), 0.032 * s));
  b.use(ROPE, { vary: 0.05 }).move(0, long - 0.045 * s, 0, () => b.box(0.05 * s, 0.062 * s, 0.05 * s, { bevel: 0.012 * s, middle: true }));
}
/** Une peau tendue à sécher dans un cadre, face à +z. */
export function stretched(b: Builder, w: number, h: number, color: string, wood: string = WOOD_DARK): void {
  for (const s of [-1, 1]) pole(b, [s * w * 0.55, -0.2, 0], [s * w * 0.5, h + 0.06, 0], 0.014, wood, { around: 5 });
  for (const y of [0.09, h]) pole(b, [-w * 0.68, y, 0.008], [w * 0.68, y, 0.008], 0.012, wood, { around: 5, both: true });
  const [m, q] = [(0.09 + h) / 2, (h - 0.09) / 2];
  const rim = ([[-0.3, -0.82], [0, -0.62], [0.3, -0.82], [0.36, -0.4], [0.27, 0], [0.38, 0.45], [0.2, 0.62], [0.07, 0.84], [-0.07, 0.84], [-0.2, 0.62], [-0.38, 0.45], [-0.27, 0], [-0.36, -0.4]] as const).map(([x, y]): Vec3 => [x * w * 1.18, m + y * q, 0.014]);
  for (const [k, p] of rim.entries()) {
    const e = rim[(k + 1) % rim.length];
    b.use(color, { vary: 0.03, snow: 0.2 }).face([[0, m, 0.026], p, e]).face([[0, m, 0.012], [e[0], e[1], 0.004], [p[0], p[1], 0.004]], 0.85);
    if (Math.abs(p[1] - m) > q * 0.8 || Math.abs(p[0]) > w * 0.44) b.use(ROPE, { vary: 0 }).tube([p, [p[0] * 1.15, m + Math.sign(p[1] - m) * Math.min(q, Math.abs(p[1] - m) * 1.2), 0.01]], 0.005, 3);
  }
}

// ---------------------------------------------------------- chantiers

/** Le tracé d'un chantier : piquets, corde tendue, et un chiffon à la couleur du joueur. */
export function pegs(b: Builder, plan: Plan, n: number, gap = 0.08): void {
  const tops: Vec3[] = [];
  for (let k = 0; k <= n; k++) {
    const u = gap + (k / n) * (1 - gap * 2);
    const [x, z] = plan(u);
    const h = 0.15 + b.random() * 0.04;
    pole(b, [x, -0.2, z], [x, h, z], 0.016, WOOD_PALE, { around: 5 });
    tops.push([x, h - 0.035, z]);
  }
  for (let k = 0; k < n; k++) {
    const m = along(tops[k], tops[k + 1], 0.5);
    b.use(ROPE, { vary: 0.03 }).tube([tops[k], [m[0], m[1] - 0.025, m[2]], tops[k + 1]], 0.0075, 4);
  }
  for (const k of [0, n]) cloth(b, pan([tops[k][0], tops[k][1] - 0.09, tops[k][2]], [tops[k][0] + 0.11, tops[k][1] - 0.07, tops[k][2] + 0.01], [tops[k][0] + 0.1, tops[k][1] + 0.03, tops[k][2] + 0.01], [tops[k][0], tops[k][1] + 0.03, tops[k][2]]), 2, 1, () => team(b, 0.03));
}
/** La charpente d'un toit : les chevrons suivent la même pente que le chaume, puis deux cerces les tiennent. */
export function rafters(b: Builder, roof: Spot, n: number, hoops: readonly number[] = [0.3, 0.62], top = 0.97): void {
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n;
    b.use(k % 2 ? WOOD : WOOD_PALE, { vary: 0.1, snow: 0.5 }).tube([0, 0.35, 0.7, top + 0.05].map((v) => over(roof, u, v, -0.012)), [0.018, 0.017, 0.015, 0.012], 5);
  }
  b.use('#b98f58', { vary: 0.05 });
  for (const v of hoops) hoop(b, roof, v, 0.011, 0.012);
}
export function posts(b: Builder, plan: Plan, n: number, h: number, r = 0.022, gap = 0.07): void {
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n;
    if (away(u, 0) < gap) continue;
    const [x, z] = plan(u);
    pole(b, [x, -0.25, z], [x, h, z], r, k % 2 ? WOOD : WOOD_DARK, { around: 6 });
  }
}

/** Une entrée : le noir du dedans, deux montants, un linteau et un seuil. Le mur est en z = 0. */
export function doorway(b: Builder, w: number, h: number, draw?: () => void): void {
  b.use('#35231a', { snow: 0, vary: 0 }).move(0, 0, 0.004, () => b.slab([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.8], [w * 0.28, h], [-w * 0.28, h], [-w / 2, h * 0.8]], 0.03));
  for (const s of [-1, 1]) pole(b, [s * (w / 2 + 0.018), -0.15, 0.022], [s * (w / 2 - 0.002), h + 0.035, 0.018], 0.023, WOOD_DARK);
  pole(b, [-w / 2 - 0.055, h + 0.008, 0.03], [w / 2 + 0.055, h + 0.014, 0.03], 0.024, WOOD, { both: true });
  for (const s of [-1, 1]) knot(b, s * w * 0.5, h + 0.01, 0.045, 0.028);
  b.use('#c4bba9', { vary: 0.05, snow: 0.6 }).move(0, -0.06, 0.075, () => b.box(w + 0.06, 0.088, 0.13, { bevel: 0.022 }));
  draw?.();
}
/** Une peau écartée sur le côté de l'entrée. */
export function drape(b: Builder, w: number, h: number, paint: () => void): void {
  const flap: Spot = (u, v) => [-w / 2 + u * w * (0.42 + v * 0.45), 0.05 + v * (h - 0.05) + (1 - v) * u * 0.04, 0.045 + Math.sin(u * 6) * 0.012 + (1 - v) * 0.02];
  cloth(b, flap, 3, 3, () => paint());
}

// ------------------------------------------------------------- foyer

/** Où le jeu allume la flamme du foyer. */
export const HEARTH_FIRE: Vec3 = [0.43, 0.04, 0.37];

export function totem(b: Builder): void {
  const eyes = (y: number, r: number, wide: number, s = 1): void => {
    for (const q of [-1, 1]) {
      b.use(BONE, { snow: 0 }).move(q * wide, y, r, () => b.ball(0.021 * s, 0.024 * s, 0.013, { detail: 1 }));
      b.use('#2a1c16', { snow: 0 }).move(q * wide, y, r + 0.011, () => b.ball(0.01 * s, 0.013 * s, 0.006, { detail: 0 }));
    }
  };
  b.use('#8a5f3a', { vary: 0.03, snow: 0.4 }).lathe([[0.085, -0.25], [0.088, 0.02], [0.094, 0.14], [0.084, 0.27]], 11);
  // L'ours, en bas.
  b.use('#6f4a2d').move(0, 0.135, 0.075, () => b.ball(0.045, 0.036, 0.045));
  b.use('#2a1c16', { snow: 0 }).move(0, 0.15, 0.117, () => b.ball(0.014, 0.01, 0.01, { detail: 0 }));
  eyes(0.195, 0.082, 0.036);
  for (const q of [-1, 1]) b.use('#6f4a2d').move(q * 0.075, 0.245, 0.02, () => b.ball(0.027, 0.03, 0.018));
  b.use(WHITE, { tint: 1, vary: 0.02 }).move(0, 0.27, 0, () => b.lathe([[0.084, 0], [0.098, 0.008], [0.098, 0.048], [0.084, 0.056]], 11));
  // L'aïeul, grande bouche et sourcils peints.
  b.use('#b98450', { vary: 0.03, snow: 0.4 }).lathe([[0.084, 0.32], [0.092, 0.42], [0.08, 0.58]], 11);
  b.use('#3a2418', { snow: 0 }).move(0, 0.38, 0.083, () => b.ball(0.044, 0.02, 0.014));
  b.use(BONE, { snow: 0 });
  for (let k = 0; k < 4; k++) b.move(-0.027 + k * 0.018, 0.386, 0.096, () => b.box(0.013, 0.016, 0.006, { bevel: 0, middle: true }));
  b.use('#9a6a3e').move(0, 0.44, 0.09, () => b.pitch(-0.25, () => b.box(0.03, 0.075, 0.034, { bevel: 0.01, middle: true })));
  eyes(0.475, 0.082, 0.038, 1.1);
  for (const q of [-1, 1]) b.use(WHITE, { tint: 1, vary: 0 }).move(q * 0.04, 0.516, 0.083, () => b.roll(-q * 0.3, () => b.box(0.056, 0.018, 0.02, { bevel: 0.004, middle: true })));
  b.use(CREAM).move(0, 0.575, 0, () => b.lathe([[0.08, 0], [0.09, 0.006], [0.09, 0.034], [0.08, 0.04]], 11));
  // L'aigle, ailes ouvertes.
  b.use('#6b4529', { vary: 0.03, snow: 0.4 }).lathe([[0.076, 0.61], [0.082, 0.7], [0.066, 0.82]], 10);
  b.use(BONE, { vary: 0.02 }).move(0, 0.865, 0.012, () => b.ball(0.07, 0.068, 0.075));
  b.use('#eeb03c', { snow: 0.2 }).tube([[0, 0.868, 0.075], [0, 0.862, 0.12], [0, 0.828, 0.138]], [0.026, 0.02, 0.003], 6);
  eyes(0.888, 0.068, 0.034, 0.85);
  for (const q of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const quill = k % 2 ? CREAM : WHITE;
      b.use(quill, { tint: k % 2 ? 0 : 1, vary: 0.03, snow: 0.6 }).move(q * (0.085 + k * 0.034), 0.765 + k * 0.012, -0.012 - k * 0.003, () => b.roll(q * (0.14 + k * 0.09), () => b.slab([[-0.026, 0.05], [-0.024, -0.09 - k * 0.006], [0, -0.125 - k * 0.006], [0.024, -0.09 - k * 0.006], [0.026, 0.05]], 0.016)));
    }
    b.use('#6b4529').tube([[q * 0.05, 0.775, -0.01], [q * 0.14, 0.835, -0.014], [q * 0.24, 0.825, -0.02]], [0.026, 0.02, 0.011], 6);
  }
  for (let k = 0; k < 3; k++) b.use(k === 1 ? WHITE : CREAM, { tint: k === 1 ? 1 : 0, vary: 0.03, sway: 0.01 }).blade([(k - 1) * 0.022, 0.92, -0.02], [(k - 1) * 0.35, 1, -0.25], 0.17, 0.04, [0, 0.2, 1]);
}
/** Le foyer éteint : cendres, pierres, bûches dressées. */
export function firepit(b: Builder, x: number, z: number, r: number, detail = 0): void {
  b.move(x, 0, z, () => {
    b.use('#4d4139', { snow: 0 }).move(0, 0.01, 0, () => b.lathe([[r, 0], [r * 0.85, 0.028], [0, 0.034]], 12));
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU;
      rock(b, Math.sin(a) * r, 0.03, Math.cos(a) * r, r * 0.31, k % 3 ? '#a8a49c' : '#8f8b84', detail);
    }
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + 0.3;
      pole(b, [Math.cos(a) * r * 0.72, 0.03, Math.sin(a) * r * 0.72], [Math.cos(a) * -0.012, 0.16, Math.sin(a) * -0.012], 0.021, '#5d4230', { around: 5 });
    }
    for (let k = 0; k < 6; k++) b.use('#2d2826', { snow: 0 }).move((b.random() - 0.5) * r, 0.04, (b.random() - 0.5) * r, () => b.ball(0.02, 0.014, 0.018, { detail: 0 }));
  });
}
/** Un rondin où s'asseoir. */
export const seat = (b: Builder, x: number, z: number, yaw: number, l = 0.26, r = 0.04): void =>
  pole(b, [x - Math.cos(yaw) * l * 0.5, r * 0.8, z + Math.sin(yaw) * l * 0.5], [x + Math.cos(yaw) * l * 0.5, r * 0.8, z - Math.sin(yaw) * l * 0.5], r, '#94694a', { around: 8, both: true, bend: 0.1 });

const hearth = (stage: Stage): MeshData => {
  const b = new Builder(2001);
  const [cx, cz] = [-0.04, -0.19];
  const wall = 0.54;
  const roof = crown({ x: cx, z: cz, rx: 0.545, rz: 0.442, ridge: 0.13, low: 0.48, high: 1.2, brow: 0.13, belly: 0.1 });
  const plan = ring(cx, cz, 0.42, 0.335);
  ground(b, (a) => 0.71 + 0.025 * Math.sin(a * 3 + 1), 5);
  if (stage === 0) {
    drystone(b, plan, 0.08, 0.92, 0.05, 0.05);
    pegs(b, ring(cx, cz, 0.53, 0.45), 10);
    pile(b, 0.4, 0.36, 0.5, 8, 1.15);
    heap(b, -0.42, 0.4, 0.13, 9, 0.045, [STONE, '#a19a8e']);
    for (const [x, z] of [[-0.18, -0.2], [0.1, -0.12]]) sheaf(b, x, 0.07, z, 1, x * 9, true);
    pole(b, [-0.16, 0.05, 0.45], [0.15, 0.06, 0.51], 0.04, '#8a5f3a', { around: 8, both: true });
    return b.build();
  }
  if (stage === 1) {
    drystone(b, plan, 0.08, 0.92, 0.06, 0.05);
    posts(b, plan, 11, wall);
    b.use(WOOD, { vary: 0.04 }).tube(Array.from({ length: 19 }, (_, k) => [plan(k / 18)[0], wall, plan(k / 18)[1]] as Vec3), 0.019, 5);
    rafters(b, roof, 13, [0.3, 0.64]);
    cover(b, roof, { rows: 2, from: 0, to: 0.36, u0: 0.58, u1: 0.78, width: 0.11 });
    scaffold(b, 0.42, 0.24, 0.9, 0.34, 0.46);
    ladder(b, [-0.3, 0, 0.52], [-0.2, 0.74, 0.14]);
    pile(b, 0.15, 0.48, 0.2, 5);
    b.move(-0.52, 0, 0.3, () => b.size(1, 0.5, 1, () => b.use('#8a5f3a').lathe([[0.085, -0.4], [0.09, 0.3], [0.08, 0.7], [0, 0.71]], 9)));
    pennon(b, [cx, 1.16, cz], 0.3, 0.012, 0.2);
    return b.build();
  }
  daub(b, cx, cz, 0.42, 0.335, wall, 13);
  motif(b, ring(cx, cz, 0.436, 0.349), 0.1, 0.13, 16, 0.09, 0.91);
  cover(b, roof, { rows: 6, width: 0.112 });
  b.use('#a9773a', { vary: 0.05 });
  hoop(b, roof, 0.26, 0.011, 0.06);
  collar(b, roof, 0.54, 0.76, 16);
  // La lanterne au faîte, par où sort la fumée.
  const vent = crown({ x: cx, z: cz, rx: 0.265, rz: 0.215, ridge: 0.1, low: 1.23, high: 1.47, belly: 0.05 });
  for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [cx + s * 0.13, 1.05, cz + q * 0.07], [cx + s * 0.13, 1.28, cz + q * 0.07], 0.016, WOOD_DARK, { tip: 'none', around: 5 });
  cover(b, vent, { rows: 3, width: 0.075, thick: 0.034 });
  ridgecap(b, [cx - 0.13, 1.455, cz], [cx + 0.13, 1.455, cz]);
  for (const s of [-1, 1]) bones(b, [[cx + s * 0.13, 1.41, cz], [cx + s * 0.235, 1.5, cz], [cx + s * 0.27, 1.66, cz]], [0.03, 0.022, 0.005]);
  pennon(b, [cx, 1.45, cz], 0.46, 0.015, 0.4);
  // L'entrée, sous deux défenses de mammouth.
  b.move(cx, 0, cz + 0.335, () => {
    doorway(b, 0.25, 0.45, () => drape(b, 0.25, 0.45, () => team(b)));
    for (const s of [-1, 1]) {
      rock(b, s * 0.225, 0.01, 0.25, 0.055, STONE, 1);
      bones(b, [[s * 0.21, -0.1, 0.25], [s * 0.25, 0.2, 0.26], [s * 0.215, 0.44, 0.255], [s * 0.11, 0.62, 0.25], [s * -0.03, 0.68, 0.23]], [0.045, 0.043, 0.036, 0.025, 0.008], 8);
      for (const y of [0.1, 0.24]) b.use(WHITE, { tint: 1, vary: 0 }).move(s * (0.232 + y * 0.05), y, 0.255, () => b.lathe([[0.043, 0], [0.05, 0.006], [0.05, 0.03], [0.043, 0.036]], 8));
    }
    b.move(0, 0.62, 0.285, () => bison(b, 0.85));
    for (const [x, z, r] of [[0.02, 0.2, 0.075], [-0.05, 0.31, 0.065], [0.05, 0.42, 0.07]] as const) b.use('#c2b9a8', { vary: 0.06 }).move(cx + x + 0.05, 0.015, z, () => b.lathe([[r, 0], [r * 0.9, 0.022], [0, 0.026]], 7, { smooth: false, rough: 0.1 }));
  });
  b.move(-0.395, 0, 0.33, () => b.turn(0.2, () => b.size(0.86, 1, 0.86, () => totem(b))));
  for (const [x, z] of [[-0.5, 0.36], [-0.34, 0.42], [-0.45, 0.25]]) rock(b, x, 0.02, z, 0.04);
  firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.135, 1);
  seat(b, 0.61, 0.2, -0.9, 0.17, 0.036);
  seat(b, 0.24, 0.585, 0.35, 0.19, 0.036);
  jar(b, 0.4, 0.09, 1.05);
  jar(b, 0.5, 0.05, 0.75, '#a9552f');
  basket(b, -0.33, 0.26, 0.75, '#d8344a');
  return b.build();
};

// -------------------------------------------------------- habitations

/** 0 : ronde, l'auvent peint devant ; 1 : longue, une couverture sur le faîte ; 2 : deux cercles de pierre accolés. */
const hut = (v: number, stage: Stage = 2): MeshData => {
  const b = new Builder(2011 + v);
  if (v === 0) {
    const [cx, cz] = [-0.03, -0.08];
    const roof = crown({ x: cx, z: cz, rx: 0.505, low: 0.4, high: 1.0, brow: 0.11 });
    const plan = ring(cx, cz, 0.38);
    ground(b, (a) => 0.63 + 0.03 * Math.sin(a * 2 + 2), stage === 2 ? 7 : 4);
    if (stage === 0) {
      drystone(b, plan, 0.08, 0.92, 0.045, 0.047);
      pegs(b, ring(cx, cz, 0.48), 8);
      pile(b, 0.34, 0.34, 0.6, 7);
      for (const [x, z, a] of [[-0.12, -0.12, 0.4], [0.05, -0.05, 0.9], [-0.03, -0.24, 2.2]]) sheaf(b, x, 0.06, z, 1, a, true);
      heap(b, -0.38, 0.36, 0.1, 7, 0.038, [STONE, '#a19a8e']);
      return b.build();
    }
    if (stage === 1) {
      drystone(b, plan, 0.08, 0.92, 0.05, 0.05);
      posts(b, plan, 9, 0.46);
      wattle(b, plan, 0.3, 0.62, 0.36, 5, 4, 0);
      b.use(WOOD, { vary: 0.04 }).tube(Array.from({ length: 17 }, (_, k) => [plan(k / 16)[0], 0.46, plan(k / 16)[1]] as Vec3), 0.017, 5);
      rafters(b, roof, 12);
      cover(b, roof, { rows: 2, from: 0, to: 0.38, u0: 0.55, u1: 0.77, width: 0.1 });
      scaffold(b, 0.4, 0.2, 1.0, 0.3, 0.36);
      ladder(b, [-0.2, 0, 0.5], [-0.14, 0.66, 0.16]);
      sheaf(b, 0.1, 0.05, 0.42, 1, 0.5, true);
      cloth(b, pan([0.0, 1.0, cz], [0.2, 0.98, cz + 0.02], [0.2, 1.08, cz + 0.02], [0.0, 1.1, cz]), 3, 1, () => team(b, 0.05));
      return b.build();
    }
    daub(b, cx, cz, 0.38, 0.38, 0.47, 10);
    cover(b, roof, { rows: 6 });
    b.use('#a9773a', { vary: 0.05 });
    hoop(b, roof, 0.33, 0.01, 0.068);
    collar(b, roof, 0.72, 0.89, 10, 0.095, 0.07);
    topknot(b, roof(0, 0.985), 1.25);
    b.move(cx, 0, cz + 0.38, () => doorway(b, 0.22, 0.38, () => drape(b, 0.22, 0.38, () => b.use(HIDE[1], { vary: 0.05, snow: 0 }))));
    // L'auvent : une toile rayée sur deux perches.
    for (const s of [-1, 1]) pole(b, [cx + s * 0.21, -0.2, 0.585], [cx + s * 0.2, 0.42, 0.57], 0.016, WOOD_DARK);
    cloth(b, pan([cx - 0.23, 0.39, 0.6], [cx + 0.23, 0.39, 0.6], [cx + 0.19, 0.53, 0.27], [cx - 0.19, 0.53, 0.27], 0.03), 5, 3, (i) => (i % 2 ? cream(b) : team(b)));
    pile(b, 0.44, 0.22, 1.15, 7, 0.95);
    jar(b, -0.33, 0.37, 0.95);
    basket(b, -0.45, 0.25, 0.8, '#e8c25c');
    rock(b, 0.31, 0.015, 0.45, 0.04, undefined, 1);
    return b.build();
  }
  if (v === 1) {
    const [cx, cz] = [-0.02, -0.12];
    const roof = crown({ x: cx, z: cz, rx: 0.54, rz: 0.41, ridge: 0.24, low: 0.38, high: 0.93, brow: 0.12, at: 0.965, dip: 0.05 });
    ground(b, (a) => 0.615 + 0.045 * Math.cos(a * 2 + 2.9), 7);
    daub(b, cx, cz, 0.45, 0.3, 0.46, 12, 0.075, '#d6ae7c');
    cover(b, roof, { rows: 5 });
    ridgecap(b, [cx - 0.25, 0.985, cz], [cx + 0.25, 0.985, cz]);
    // Une couverture tissée jetée sur le faîte, un bouquet à chaque bout.
    for (const s of [0, 1]) {
      const lay: Spot = (u, w) => [cx + (s ? -1 : 1) * (u - 0.5) * 0.24, 1.075 - (1 - w) * 0.03 - (1 - w) ** 1.15 * 0.28, cz + (s ? -1 : 1) * (0.0 + (1 - w) ** 0.9 * 0.3)];
      cloth(b, lay, 1, 6, (_, j) => (j === 1 || j === 4 ? cream(b, 0) : team(b, 0)));
    }
    for (const s of [-1, 1]) topknot(b, [cx + s * 0.25, 0.995, cz], 0.95);
    b.move(cx - 0.1, 0, cz + 0.295, () => b.turn(-0.12, () => doorway(b, 0.22, 0.38, () => drape(b, 0.22, 0.38, () => team(b)))));
    // Le séchoir à poissons.
    b.move(0.34, 0, 0.36, () => b.turn(0.5, () => {
      for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [s * 0.16, -0.15, q * 0.05], [s * 0.15, 0.33, -q * 0.02], 0.012, WOOD_DARK, { around: 5 });
      pole(b, [-0.2, 0.3, 0], [0.2, 0.3, 0], 0.012, WOOD, { around: 5, both: true });
      for (let k = 0; k < 5; k++) {
        b.use(k % 2 ? '#a9c6d3' : '#dd9a72', { vary: 0.05, snow: 0.1 }).move(-0.12 + k * 0.06, 0.225, 0.01, () => b.ball(0.016, 0.05, 0.026));
        b.move(-0.12 + k * 0.06, 0.167, 0.01, () => b.slab([[-0.004, 0.02], [0.004, 0.02], [0.02, -0.015], [-0.02, -0.015]], 0.01));
      }
    }));
    jar(b, -0.4, 0.27, 1);
    jar(b, -0.5, 0.2, 0.72, '#a9552f');
    seat(b, 0.02, 0.5, 0.1, 0.22);
    return b.build();
  }
  const [bx, bz, sx, sz] = [-0.11, -0.12, 0.25, 0.13];
  ground(b, (a) => 0.63 + 0.03 * Math.sin(a * 2 + 0.4), 7);
  drystone(b, ring(bx, bz, 0.33), 0.07, 0.93, 0.42, 0.064);
  drystone(b, ring(sx, sz, 0.21), 0.02, 0.62, 0.32, 0.06);
  const big = crown({ x: bx, z: bz, rx: 0.435, low: 0.37, high: 0.98, brow: 0.11 });
  const small = crown({ x: sx, z: sz, rx: 0.31, low: 0.27, high: 0.72 });
  cover(b, big, { rows: 6 });
  cover(b, small, { rows: 4 });
  b.use('#a9773a', { vary: 0.05 });
  hoop(b, big, 0.36, 0.01, 0.068);
  collar(b, big, 0.71, 0.88, 10, 0.095, 0.07);
  collar(b, small, 0.6, 0.82, 8, 0.09, 0.08);
  topknot(b, big(0, 0.985), 1.25);
  topknot(b, small(0, 0.98), 1.1);
  b.move(bx, 0, bz + 0.34, () => doorway(b, 0.21, 0.37, () => drape(b, 0.21, 0.37, () => team(b))));
  // De quoi manger : une meule, un panier, des peaux qui sèchent.
  b.move(-0.44, 0, 0.3, () => b.turn(-0.75, () => stretched(b, 0.26, 0.36, HIDE[2])));
  rock(b, 0.02, 0.03, 0.52, 0.075, '#b9b1a4', 1);
  b.use('#d8d0c2').move(0.02, 0.085, 0.52, () => b.roll(0.12, () => b.ball(0.05, 0.02, 0.03)));
  basket(b, 0.19, 0.5, 0.8, '#8fbf45');
  jar(b, -0.27, 0.44, 0.8);
  return b.build();
};

// ------------------------------------------------------------- dépôt

const store = (stage: Stage): MeshData => {
  const b = new Builder(2021);
  ground(b, (a) => 0.595 + 0.025 * Math.sin(a * 2 + 0.8), stage === 2 ? 6 : 5);
  const roof = pan([0.49, 0.5, -0.34], [-0.51, 0.5, -0.31], [-0.55, 0.8, 0.04], [0.53, 0.8, -0.01], 0.025);
  const legs: ReadonlyArray<readonly [number, number, number]> = [[-0.46, -0.27, 0.53], [0.03, -0.32, 0.52], [0.44, -0.29, 0.53], [-0.48, 0.0, 0.79], [0.46, -0.04, 0.79]];
  if (stage < 2) {
    if (stage === 0) {
      for (const [x, z] of legs) for (let k = 0; k < 3; k++) rock(b, x + Math.sin(k * 2.1) * 0.05, 0.02, z + Math.cos(k * 2.1) * 0.05, 0.042);
      pegs(b, (u) => { const [x, z] = ring(0, -0.05, 0.54, 0.42)(u); return [Math.max(-0.48, Math.min(0.48, x * 1.15)), z]; }, 8, 0.14);
      for (let k = 0; k < 4; k++) pole(b, [-0.34, 0.035, -0.26 + k * 0.1], [0.3, 0.035, -0.28 + k * 0.1], 0.028, k % 2 ? WOOD : WOOD_PALE, { both: true });
      pile(b, -0.2, 0.33, 0.3, 8);
      heap(b, 0.3, 0.34, 0.13, 9, 0.045, [STONE, '#a19a8e']);
      return b.build();
    }
    for (const [x, z, h] of legs) pole(b, [x, -0.28, z], [x, h, z], 0.026, WOOD_DARK);
    for (const [i, j] of [[0, 1], [1, 2], [3, 4]]) pole(b, [legs[i][0] - 0.05, legs[i][2], legs[i][1]], [legs[j][0] + 0.05, legs[j][2], legs[j][1]], 0.021, WOOD, { both: true });
    for (let k = 0; k < 7; k++) pole(b, along(roof(0, 0), roof(1, 0), (k + 0.5) / 7), along(roof(0, 1), roof(1, 1), (k + 0.5) / 7), 0.014, k % 2 ? WOOD : WOOD_PALE, { around: 5, both: true });
    cover(b, roof, { rows: 3, from: 0, to: 0.55, u0: 0.55, u1: 1 });
    for (let k = 0; k < 4; k++) pole(b, [-0.34, 0.035, -0.26 + k * 0.1], [0.3, 0.035, -0.28 + k * 0.1], 0.028, k % 2 ? WOOD : WOOD_PALE, { both: true });
    scaffold(b, 0.12, 0.2, 0.05, 0.42, 0.42);
    ladder(b, [-0.3, 0, 0.42], [-0.28, 0.78, 0.04]);
    for (const x of [0.26, 0.36]) sheaf(b, x, 0.05, 0.24, 1, 0.1, true);
    cloth(b, pan([0.46, 0.66, 0.0], [0.47, 0.66, 0.16], [0.47, 0.76, 0.16], [0.46, 0.76, 0.0]), 2, 1, () => team(b, 0.04));
    return b.build();
  }
  // Le plancher de rondins, le mur du fond en claies.
  for (let k = 0; k < 8; k++) pole(b, [-0.46 + b.random() * 0.03, 0.035, -0.3 + k * 0.075], [0.44 + b.random() * 0.03, 0.035, -0.32 + k * 0.075], 0.034, k % 2 ? '#a87c50' : '#b98b5c', { both: true });
  for (const [x, z, h] of legs) pole(b, [x, -0.28, z], [x, h, z], 0.027, WOOD_DARK);
  for (const [i, j] of [[0, 1], [1, 2], [3, 4]]) pole(b, [legs[i][0] - 0.06, legs[i][2] - 0.01, legs[i][1]], [legs[j][0] + 0.06, legs[j][2] - 0.01, legs[j][1]], 0.022, WOOD, { both: true });
  for (const [x, z, h] of legs) knot(b, x, h - 0.015, z, 0.036);
  wattle(b, (u) => [lerp(-0.46, 0.44, u), -0.3], 0, 1, 0.4, 7, 7, 0);
  cover(b, roof, { rows: 5, thick: 0.045 });
  b.use('#a9773a', { vary: 0.05 });
  for (const v of [0.3, 0.72]) b.tube(Array.from({ length: 7 }, (_, k) => over(roof, k / 6, v, 0.075)), 0.011, 4);
  // La toile du joueur, tendue en avant sur deux perches.
  for (const x of [0.02, 0.5]) pole(b, [x, -0.2, 0.31], [x, 0.56, 0.3], 0.017, WOOD_DARK);
  cloth(b, pan([0.0, 0.54, 0.33], [0.53, 0.54, 0.31], [0.52, 0.81, -0.02], [0.02, 0.81, 0.0], 0.05), 6, 4, (i) => (i % 2 ? cream(b) : team(b)));
  cloth(b, (u, v) => over(roof, 0.03 + u * 0.46, 1.03 - v * 0.42, 0.095 - (1 - v) * 0.02), 6, 3, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
  b.move(-0.27, 0.78, 0.03, () => hanging(b, 0.15, 0.2));
  // Le bois à gauche.
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - r * 0.5; k++) {
    const [x, y] = [-0.4 + (k + r * 0.5) * 0.083, 0.105 + r * 0.073];
    pole(b, [x, y, -0.2 + b.random() * 0.03], [x, y, 0.23 + b.random() * 0.05], 0.041, k % 2 ? '#8f6745' : '#9d7550', { around: 8, both: true, bend: 0 });
  }
  // Les pierres devant à droite, puis paniers et jarres.
  heap(b, 0.31, 0.37, 0.145, 15, 0.052, ['#b7b1a6', '#a09a8f', '#c4beb2']);
  for (const [x, z, s, c] of [[-0.02, 0.12, 1.05, CLAY], [0.13, 0.05, 1.2, '#b5602f'], [0.29, 0.08, 1.0, '#d08a52'], [0.41, 0.0, 0.85, CLAY]] as const) jar(b, x, z, s, c, 0.06);
  basket(b, -0.08, 0.33, 1.15, '#d8344a');
  basket(b, 0.09, 0.45, 0.95, '#f0a53a');
  basket(b, -0.27, 0.41, 0.95, '#e8c98a');
  sheaf(b, -0.44, 0.02, 0.32, 0.95);
  b.move(0.22, 0.06, -0.14, () => barrel(b, 1.05));
  b.use('#dcc39a', { vary: 0.05 });
  for (const [x, z] of [[0.36, -0.16], [0.07, -0.16]]) b.move(x, 0.06, z, () => b.lathe([[0.075, 0], [0.095, 0.06], [0.075, 0.15], [0.028, 0.185], [0.05, 0.22], [0, 0.21]], 9));
  return b.build();
};

// ------------------------------------------------------------- champ

const field = (stage: Stage): MeshData => {
  const b = new Builder(2031);
  const r = b.random;
  const reach = (a: number): number => 0.735 + 0.045 * Math.sin(a * 2 + 0.7) + 0.03 * Math.sin(a * 3 + 2.2);
  const edge: Plan = (u) => [Math.sin(u * TAU) * reach(u * TAU) * 0.98, Math.cos(u * TAU) * reach(u * TAU) * 0.98];
  ground(b, reach, stage === 2 ? 11 : 9, stage === 0 ? '#97754b' : '#7d5b3b', 0.034);
  // Les sillons suivent la courbe du terrain.
  const bow = (row: number, t: number): readonly [number, number] => [-0.6 + row * 0.133 + 0.09 * Math.sin(t * 2.3 + 0.6) + t * 0.1, t];
  const inside = ([x, z]: readonly [number, number], margin: number): boolean => Math.hypot(x, z) < reach(Math.atan2(x, z)) - margin;
  const rows = stage === 0 ? 3 : stage === 1 ? 6 : 10;
  for (let row = 0; row < rows; row++) {
    // Le profil d'un billon, d'un bord à l'autre ; il s'affaisse à ses deux bouts.
    let before: Vec3[] | null = null;
    for (let t = -0.75; t <= 0.76; t += 0.083) {
      const p = bow(row, t);
      const on = inside(p, 0.1);
      const end = !before || !inside(bow(row, t + 0.083), 0.1);
      const [w, h, q] = [0.046 + r() * 0.018, (end ? 0.016 : 0.028) + r() * 0.022, (r() - 0.5) * 0.022];
      const now = ([[-w, 0.008], [-w * 0.5, h * 0.8], [r() * 0.012, h], [w * 0.5, h * 0.8], [w, 0.008]] as const).map(([x, y]): Vec3 => [p[0] + x + q, y + 0.022, p[1]]);
      if (on && before) for (let k = 0; k < 4; k++) b.use(k === 0 || k === 3 ? '#6b4c31' : '#87633f', { vary: 0.11, snow: 1 }).face([before[k], now[k], now[k + 1], before[k + 1]]);
      if (stage === 2 && on && inside(p, 0.14)) {
        for (const q of [0, 0.5]) {
          const [x, z] = [bow(row, t + q * 0.083)[0] + (r() - 0.5) * 0.02, t + q * 0.083 + (r() - 0.5) * 0.02];
          if (row < 4) {
            if (r() < 0.1) continue;
            // L'orge, déjà blonde.
            const h = 0.12 + r() * 0.05;
            for (let k = 0; k < 4; k++) {
              const a = r() * TAU;
              b.use('#b9ad4c', { sway: 0.07, vary: 0.1, snow: 0.5 }).blade([x, 0.04, z], [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3], h, 0.017, [Math.cos(a), 0.8, Math.sin(a)], 0.95);
              b.use('#f0cd62', { sway: 0.08, vary: 0.08, snow: 0.6 }).blade([x + Math.cos(a) * 0.3 * h, 0.04 + h * 0.9, z + Math.sin(a) * 0.3 * h], [Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6], 0.1, 0.026, [Math.cos(a), 0.7, Math.sin(a)], 1, 0.09, 0.015);
            }
          } else if (row < 7) {
            // Les jeunes pousses.
            for (let k = 0; k < 4; k++) {
              const a = k * 1.7 + r();
              b.use(k % 2 ? '#86b544' : '#a3cc58', { sway: 0.05, vary: 0.1, snow: 0.7 }).blade([x, 0.05, z], [Math.cos(a) * 0.75, 1, Math.sin(a) * 0.75], 0.075 + r() * 0.03, 0.034, [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], 0.95, 0.05, 0.01);
            }
          } else if (q === 0) {
            // Les courges, sous leurs larges feuilles.
            for (let k = 0; k < 5; k++) {
              const a = k * 1.26 + r() * 0.6;
              b.use(k % 2 ? '#6fa544' : '#83b852', { sway: 0.02, vary: 0.1, snow: 0.8 }).blade([x, 0.055, z], [Math.cos(a), 0.55, Math.sin(a)], 0.085, 0.075, [Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3], 0.95, 0.02, 0.035);
            }
            if (r() < 0.42) b.use('#ee8b34', { vary: 0.1, snow: 0.7 }).move(x + 0.03, 0.074, z + 0.02, () => b.ball(0.036, 0.029, 0.036, { detail: 1 }));
          }
        }
      }
      if (on && r() < (stage === 2 ? 0.12 : 0.5)) b.use('#7a583a', { vary: 0.14, snow: 0.9 }).move(p[0] + (r() - 0.5) * 0.1, 0.045, p[1], () => b.ball(0.014 + r() * 0.014, 0.013, 0.018, { detail: 0, flat: true, rough: 0.15 }));
      before = on ? now : null;
    }
  }
  if (stage === 0) {
    pegs(b, (u) => edge(u).map((q) => q * 0.93) as unknown as [number, number], 11, 0.05);
    for (let k = 0; k < 7; k++) rock(b, 0.28 + (r() - 0.5) * 0.24, 0.05, 0.05 + (r() - 0.5) * 0.24, 0.045);
    pile(b, 0.36, -0.36, 0.6, 5);
    b.move(0.18, 0, 0.42, () => b.turn(0.6, () => b.pitch(1.35, () => axe(b, 0.36, 0.9))));
    return b.build(0.6);
  }
  const stick = (x: number, z: number, flap: number): void => {
    pole(b, [x, -0.15, z], [x, 0.24, z], 0.012, WOOD_PALE, { around: 5 });
    cloth(b, pan([x, 0.13, z], [x + flap, 0.12, z + 0.02], [x + flap, 0.21, z + 0.02], [x, 0.22, z]), 3, 1, () => team(b, 0.05));
  };
  wattle(b, edge, 0.56, 0.81, 0.13, 7, 3);
  if (stage === 1) {
    pegs(b, (u) => edge(0.05 + u * 0.4).map((q) => q * 0.85) as unknown as [number, number], 5, 0.02);
    basket(b, 0.42, 0.18, 1.1, '#e8c98a');
    pile(b, 0.4, -0.22, 0.4, 6);
    b.move(0.285, 0.03, 0.35, () => b.turn(0.9, () => b.pitch(1.45, () => axe(b, 0.36, 0.9))));
    stick(0.12, -0.4, 0.13);
    return b.build(0.6);
  }
  wattle(b, edge, 0.86, 0.95, 0.12, 3, 3);
  wattle(b, edge, 0.16, 0.36, 0.13, 6, 3);
  // L'épouvantail, vêtu aux couleurs du joueur.
  b.move(0.05, 0, -0.16, () => b.turn(0.25, () => b.size(0.82, 0.88, 0.82, () => {
    pole(b, [0, -0.2, 0], [0, 0.56, 0], 0.018, WOOD_DARK, { around: 5 });
    pole(b, [-0.24, 0.4, 0], [0.24, 0.42, 0], 0.014, WOOD_DARK, { around: 5, both: true });
    b.use(WHITE, { tint: 1, vary: 0.02, sway: 0.01 }).move(0, 0.17, 0, () => b.lathe([[0.125, 0], [0.09, 0.15], [0.055, 0.26], [0, 0.27]], 9));
    for (const s of [-1, 1]) {
      b.use(WHITE, { tint: 1, vary: 0.02, sway: 0.01 }).tube([[s * 0.02, 0.415, 0], [s * 0.19, 0.41, 0]], [0.055, 0.045], 7);
      for (let k = 0; k < 5; k++) b.use('#e8c06a', { vary: 0.12, sway: 0.03 }).blade([s * 0.18, 0.41, 0], [s, (k - 2.4) * 0.35, Math.sin(k * 2) * 0.5], 0.1, 0.02, [0, 1, 0.3]);
    }
    b.use(CREAM, { vary: 0.02, sway: 0.01 }).move(0, 0.25, 0, () => b.lathe([[0.108, 0], [0.113, 0.006], [0.1, 0.045], [0.093, 0.05]], 9));
    b.use('#e6cd98', { vary: 0.02 }).move(0, 0.52, 0, () => b.ball(0.08, 0.082, 0.078, { detail: 2 }));
    for (const s of [-1, 1]) b.use('#3a2a22', { snow: 0 }).move(s * 0.03, 0.53, 0.072, () => b.ball(0.011, 0.013, 0.007, { detail: 0 }));
    b.use('#c79a48', { vary: 0.03 }).move(0, 0.575, 0, () => b.lathe([[0.155, -0.012], [0.15, 0.004], [0.075, 0.022], [0.055, 0.09], [0, 0.11]], 11, { rough: 0.05 }));
  })));
  stick(-0.46, -0.3, 0.14);
  stick(0.44, 0.34, 0.14);
  basket(b, 0.12, 0.66, 0.9, '#f0cd62');
  jar(b, -0.02, 0.7, 0.75);
  return b.build(0.6);
};

// ----------------------------------------------------------- atelier

const workshop = (stage: Stage): MeshData => {
  const b = new Builder(2041);
  ground(b, (a) => 0.705 + 0.025 * Math.sin(a * 3 + 0.4), stage === 2 ? 8 : 5);
  // Un long pan vers l'arrière, un court vers la cour.
  const back = pan([0.505, 0.35, -0.49], [-0.52, 0.35, -0.46], [-0.56, 0.84, -0.12], [0.54, 0.84, -0.15]);
  const front = pan([-0.56, 0.62, 0.13], [0.54, 0.62, 0.1], [0.54, 0.84, -0.15], [-0.56, 0.84, -0.12]);
  const legs: ReadonlyArray<readonly [number, number, number]> = [[-0.46, -0.4, 0.42], [0.44, -0.42, 0.42], [-0.48, 0.05, 0.65], [0.46, 0.02, 0.65], [-0.02, 0.04, 0.65], [-0.48, -0.13, 0.82], [0.46, -0.16, 0.82]];
  const beams: ReadonlyArray<readonly [number, number]> = [[0, 1], [2, 3], [5, 6]];
  if (stage < 2) {
    if (stage === 0) {
      for (const [x, z] of legs.slice(0, 5)) for (let k = 0; k < 3; k++) rock(b, x + Math.sin(k * 2.1) * 0.05, 0.02, z + Math.cos(k * 2.1) * 0.05, 0.044);
      pegs(b, (u) => { const [x, z] = ring(0, -0.15, 0.6, 0.42)(u); return [Math.max(-0.54, Math.min(0.54, x * 1.2)), z]; }, 9, 0.1);
      pile(b, -0.24, 0.36, 0.4, 9);
      heap(b, 0.34, 0.4, 0.13, 9, 0.045, [FLINT, '#a7b0b8', '#73808d']);
      for (let k = 0; k < 4; k++) b.use(k % 2 ? BARK.high : BARK.low, { vary: 0.08 }).move(0.05, 0.025 + k * 0.02, -0.2, () => b.turn(k * 0.12, () => b.box(0.42, 0.017, 0.24, { bevel: 0.005 })));
      return b.build();
    }
    for (const [x, z, h] of legs) pole(b, [x, -0.28, z], [x, h, z], 0.026, WOOD_DARK);
    for (const [i, j] of beams) pole(b, [legs[i][0] - 0.07, legs[i][2], legs[i][1]], [legs[j][0] + 0.07, legs[j][2], legs[j][1]], 0.022, WOOD, { both: true });
    for (let k = 0; k < 7; k++) for (const p of [back, front]) pole(b, p((k + 0.5) / 7, 0), p((k + 0.5) / 7, 1.03), 0.014, k % 2 ? WOOD : WOOD_PALE, { around: 5, both: true });
    cover(b, back, { rows: 2, from: 0, to: 0.5, u0: 0, u1: 0.55, plank: true, width: 0.14, thick: 0.03, ...BARK });
    scaffold(b, 0.22, 0.3, -0.1, 0.42, 0.42);
    ladder(b, [-0.28, 0, 0.46], [-0.26, 0.7, 0.1]);
    pile(b, -0.5, 0.26, 1.2, 5);
    cloth(b, pan([0.48, 0.7, -0.14], [0.49, 0.7, 0.03], [0.49, 0.8, 0.03], [0.48, 0.82, -0.14]), 2, 1, () => team(b, 0.04));
    return b.build();
  }
  for (const [x, z, h] of legs) pole(b, [x, -0.28, z], [x, h, z], 0.029, WOOD_DARK);
  for (const [i, j] of beams) pole(b, [legs[i][0] - 0.1, legs[i][2] - 0.01, legs[i][1]], [legs[j][0] + 0.1, legs[j][2] - 0.01, legs[j][1]], 0.024, WOOD, { both: true });
  for (const [x, z, h] of legs.slice(2, 5)) knot(b, x, h - 0.02, z, 0.038);
  // Le fond et un côté fermés de planches fendues.
  for (let k = 0; k < 9; k++) b.use(k % 2 ? '#94683f' : '#a5784c', { vary: 0.08, snow: 0.2 }).move(-0.42 + k * 0.105, -0.2, -0.41, () => b.box(0.1, 0.6 + b.random() * 0.03, 0.03, { bevel: 0.008 }));
  for (let k = 0; k < 4; k++) b.use(k % 2 ? '#94683f' : '#a5784c', { vary: 0.08, snow: 0.2 }).move(-0.475, -0.2, -0.34 + k * 0.1, () => b.box(0.03, 0.62 + k * 0.085, 0.1, { bevel: 0.008 }));
  const skin = { rows: 4, plank: true, width: 0.13, thick: 0.03, ...BARK } as const;
  cover(b, back, skin);
  cover(b, front, { ...skin, rows: 2 });
  pole(b, [-0.62, 0.885, -0.12], [0.6, 0.885, -0.155], 0.03, WOOD_DARK, { both: true, around: 7 });
  // Des perches et des pierres retiennent les écorces.
  for (const v of [0.3, 0.68]) pole(b, over(back, -0.02, v, 0.055), over(back, 1.02, v, 0.055), 0.013, WOOD_PALE, { around: 5, both: true });
  for (const [u, v] of [[0.2, 0.36], [0.52, 0.34], [0.84, 0.37], [0.36, 0.75]]) { const p = over(back, u, v, 0.075); rock(b, p[0], p[1], p[2], 0.04); }
  // L'enseigne : une hache de géant sur le faîte.
  b.move(0.1, 0.87, -0.14, () => b.turn(0.25, () => b.roll(-0.42, () => axe(b, 0.44, 2.1))));
  for (const p of [back, front]) cloth(b, (u, v) => over(p, p === back ? 0.76 + u * 0.17 : 0.24 - (1 - u) * 0.17, (p === back ? 0.42 : 0.1) + v * (p === back ? 0.62 : 0.94), 0.062 + v * 0.02), 1, 6, (_, j) => (j === 1 || j === 3 ? cream(b, 0) : team(b, 0)));
  // Une peau peinte abrite l'établi.
  for (const x of [0.12, 0.6]) pole(b, [x, -0.2, 0.36], [x, 0.53, 0.35], 0.016, WOOD_DARK);
  cloth(b, pan([0.09, 0.5, 0.385], [0.62, 0.5, 0.36], [0.56, 0.665, 0.06], [0.08, 0.665, 0.09], 0.035), 5, 3, (i) => (i % 2 ? cream(b) : team(b)));
  // L'établi : un tronc fendu, l'ouvrage en cours.
  b.move(0.34, 0, 0.2, () => b.turn(-0.06, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [s * 0.19, -0.1, q * 0.07], [s * 0.16, 0.2, q * 0.04], 0.017, WOOD_DARK, { around: 5, tip: 'none' });
    b.use('#d2a066', { vary: 0.04 }).move(0, 0.19, 0, () => b.box(0.46, 0.05, 0.17, { bevel: 0.014 }));
    b.move(-0.12, 0.25, 0.02, () => b.turn(0.4, () => b.roll(-Math.PI / 2, () => axe(b, 0.2, 0.75))));
    for (const [x, z] of [[-0.17, -0.04], [0.02, -0.04], [0.15, 0.03]]) b.use(FLINT, { vary: 0.08 }).move(x, 0.255, z, () => b.turn(x * 9, () => b.size(1, 0.45, 1, () => b.ball(0.032, 0.032, 0.046, { detail: 0, flat: true }))));
    b.move(0.19, 0.24, -0.03, () => b.size(0.6, 0.6, 0.6, () => jar(b, 0, 0, 1, CLAY, 0)));
  }));
  // Outils pendus à la poutre.
  for (let k = 0; k < 4; k++) {
    const x = -0.4 + k * 0.1;
    b.use(ROPE).tube([[x, 0.64, 0.075], [x, 0.57, 0.08]], 0.005, 3);
    b.move(x, 0.58, 0.085, () => b.roll(Math.PI, () => (k === 3 ? spear(b, [0, 0, 0], [0, 0.24, 0]) : axe(b, 0.21 + (k % 2) * 0.05, 0.72, k === 1 ? '#6f8a74' : FLINT))));
  }
  // Le billot, sa hache plantée, les éclats autour.
  b.use('#8a6446', { vary: 0.04 }).move(-0.24, -0.08, 0.32, () => b.lathe([[0.115, 0], [0.1, 0.06], [0.098, 0.21]], 11, { rough: 0.03 }));
  b.use('#e6c08e').move(-0.24, 0.13, 0.32, () => b.lathe([[0.098, 0], [0.05, 0.003], [0, 0.003]], 11));
  b.use('#c99a62').move(-0.24, 0.1335, 0.32, () => b.lathe([[0.052, 0], [0.04, 0.001]], 11));
  b.move(-0.24, 0, 0.32, () => b.turn(0.6, () => b.move(-0.2, 0.385, 0, () => b.roll(-2.07, () => axe(b, 0.36, 1.15)))));
  heap(b, -0.46, 0.26, 0.115, 13, 0.042, [FLINT, '#a7b0b8', '#73808d']);
  for (let k = 0; k < 12; k++) b.use(k % 2 ? '#b9c2ca' : FLINT, { vary: 0.1 }).move(-0.24 + Math.sin(k * 2.4) * (0.15 + b.random() * 0.12), 0.035, 0.36 + Math.cos(k * 2.4) * (0.13 + b.random() * 0.1), () => b.turn(k, () => b.box(0.03, 0.01, 0.018, { bevel: 0, taper: 0.4 })));
  seat(b, 0.12, 0.56, 0.25, 0.24);
  basket(b, 0.4, 0.5, 0.95, '#c9b28c');
  pile(b, 0.555, 0.0, 1.57, 6, 0.9);
  return b.build();
};

// ------------------------------------------------------- bas fourneau

const smelter = (stage: Stage): MeshData => {
  const b = new Builder(2051);
  const [cx, cz] = [-0.09, -0.12];
  const ORE = ['#9a6f58', '#d8763a', '#8d7468', '#f0a45c'] as const;
  const COAL = ['#33313a', '#25242b', '#45434d'] as const;
  ground(b, (a) => 0.67 + 0.025 * Math.sin(a * 3 + 2), stage === 2 ? 7 : 5, mix(EARTH, '#8a6a50', 0.35));
  drystone(b, ring(cx, cz, 0.31), stage === 2 ? 0.09 : 0.07, stage === 2 ? 0.91 : 0.93, stage ? 0.1 : 0.05, 0.052);
  if (stage < 2) {
    if (stage === 0) {
      pegs(b, ring(cx, cz, 0.45), 8);
      heap(b, 0.4, 0.22, 0.14, 7, 0.05, ['#b9794e', '#a5683f']);
      pile(b, -0.24, 0.39, 0.3, 7);
      jar(b, 0.18, 0.5, 1);
      for (const [x, z, a] of [[-0.16, -0.14, 0.5], [0.0, -0.1, 1.4]]) sheaf(b, x, 0.05, z, 0.9, a, true);
      return b.build();
    }
    // La cage d'osier sur laquelle on montera la terre, déjà enduite à moitié.
    b.move(cx, 0, cz, () => b.use('#c98a5c', { vary: 0.02 }).lathe([[0.3, -0.2], [0.29, 0.1], [0.265, 0.26], [0.235, 0.27], [0.23, 0.1], [0, 0.06]], 14, { rough: 0.03 }));
    const cage = crown({ x: cx, z: cz, rx: 0.285, low: 0.0, high: 2.0, belly: 0.04 });
    for (let k = 0; k < 11; k++) b.use(WOOD_PALE, { vary: 0.08 }).tube([0.05, 0.2, 0.38].map((v) => cage((k + 0.5) / 11, v)), 0.012, 4);
    b.use('#b98f58');
    for (const v of [0.18, 0.26, 0.34]) hoop(b, cage, v, 0.011, 0.01, 0, 1, 16);
    scaffold(b, 0.32, -0.02, 1.35, 0.34, 0.4);
    ladder(b, [-0.12, 0, 0.5], [-0.1, 0.72, 0.1]);
    heap(b, 0.4, 0.36, 0.12, 6, 0.045, ['#b9794e', '#a5683f']);
    heap(b, -0.44, 0.3, 0.11, 8, 0.04, ORE);
    pile(b, 0.36, -0.42, 0.8, 5);
    cloth(b, pan([0.3, 0.43, -0.2], [0.4, 0.42, -0.24], [0.4, 0.54, -0.24], [0.3, 0.54, -0.2]), 2, 1, () => team(b, 0.04));
    return b.build();
  }
  // Le four : des boudins de terre lissés à la main, un col noirci.
  b.move(cx, 0, cz, () => {
    b.use('#b27a52', { vary: 0.01, snow: 0.3 }).lathe([[0.315, -0.3], [0.32, 0.06], [0.295, 0.2], [0.245, 0.4], [0.19, 0.6], [0.165, 0.7]], 18, { rough: 0.03 });
    b.use('#7d5540', { snow: 0.2 }).lathe([[0.168, 0.69], [0.152, 0.78], [0.142, 0.86]], 18, { rough: 0.03 });
    b.use('#40302b', { snow: 0 }).lathe([[0.146, 0.85], [0.14, 0.93], [0.128, 0.96], [0.096, 0.95], [0.09, 0.84]], 14, { rough: 0.05 });
    // Des coulures de suie descendent du col.
    for (let k = 0; k < 7; k++) b.use('#5a4036', { vary: 0.06, snow: 0 }).turn(k * 0.9 + 0.3, () => b.move(0, 0, 0.004, () => b.face([[-0.028, 0.86, 0.143], [-0.006, 0.7 - b.random() * 0.06, 0.17], [0.006, 0.7 - b.random() * 0.06, 0.17], [0.028, 0.86, 0.143]])));
    b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, 0.88, 0, () => b.lathe([[0.1, 0], [0, 0.012]], 12));
    for (let k = 0; k < 5; k++) b.use(k % 2 ? '#2b2422' : '#ffb347', { glow: k % 2 ? 0 : 2, snow: 0 }).move(Math.cos(k * 1.26) * 0.05, 0.895, Math.sin(k * 1.26) * 0.05, () => b.ball(0.026, 0.02, 0.026, { detail: 0 }));
    for (const [y, r] of [[0.24, 0.284], [0.62, 0.183]]) b.use('#94603f', { vary: 0.03 }).move(0, y, 0, () => b.lathe([[r, 0], [r + 0.026, 0.014], [r + 0.024, 0.032], [r - 0.008, 0.046]], 18, { rough: 0.02 }));
    // La bande peinte, puis des plaques de terre plus claire et des fentes.
    b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }).lathe([[0.253, 0.475], [0.244, 0.476], [0.21, 0.586], [0.2, 0.588]], 18);
    for (let k = 0; k < 9; k++) b.use(CREAM, { vary: 0.02 }).turn((k / 9) * TAU + 0.35, () => b.move(0, 0.53, 0.2335, () => b.pitch(-0.3, () => b.slab([[-0.03, -0.028], [0.03, -0.028], [0, 0.032]], 0.008))));
    for (const [a, y, s] of [[0.9, 0.33, 1], [2.2, 0.15, 1.2], [3.9, 0.35, 0.9], [5.2, 0.16, 1.1], [5.6, 0.36, 0.8]]) b.use('#c8936a', { vary: 0.04 }).turn(a, () => b.move(0, y, 0.305 - y * 0.13, () => b.ball(0.055 * s, 0.045 * s, 0.018, { rough: 0.1 })));
    // La gueule.
    b.move(0, 0, 0.29, () => {
      b.use('#2b1712', { snow: 0, vary: 0 }).move(0, 0, -0.01, () => b.slab([[-0.125, 0], [0.125, 0], [0.125, 0.14], [0.07, 0.23], [-0.07, 0.23], [-0.125, 0.14]], 0.06));
      b.use('#ff5a14', { glow: 2, snow: 0, vary: 0 }).move(0, 0.012, 0.024, () => b.slab([[-0.108, 0], [0.108, 0], [0.095, 0.11], [0.03, 0.185], [-0.045, 0.165], [-0.1, 0.09]], 0.012));
      for (let k = 0; k < 13; k++) b.use(k % 4 === 2 ? '#3a2420' : k % 3 ? '#ff7a1f' : '#ffc04a', { glow: k % 4 === 2 ? 0 : 2, snow: 0 }).move(-0.09 + (k % 7) * 0.03, 0.03 + (k > 6 ? 0.032 : 0), 0.05 + (k > 6 ? -0.012 : 0.022), () => b.ball(0.024, 0.02, 0.024, { detail: 0 }));
      for (let k = 0; k < 8; k++) {
        const a = (k / 7) * Math.PI;
        const [x, y] = [Math.cos(a) * 0.15, 0.1 + Math.sin(a) * 0.145];
        b.use(k % 2 ? '#a59d90' : '#8f877b', { vary: 0.07, snow: 0.2 }).move(x, y, 0.02, () => b.roll(a - Math.PI / 2, () => b.box(0.062, 0.05, 0.09, { bevel: 0.014, middle: true })));
      }
      for (const s of [-1, 1]) rock(b, s * 0.155, 0.03, 0.03, 0.056, '#8f877b');
      // Le métal qui coule vers son moule.
      b.use('#6b4a3a', { snow: 0 }).move(0, 0.012, 0.13, () => b.box(0.075, 0.022, 0.17, { bevel: 0.006 }));
      b.use('#ff9a2e', { glow: 2, snow: 0, vary: 0 }).move(0, 0.034, 0.13, () => b.box(0.03, 0.006, 0.165, { bevel: 0 }));
      b.use('#8f877b', { vary: 0.05 }).move(0, 0.0, 0.265, () => b.box(0.17, 0.055, 0.11, { bevel: 0.014 }));
      b.use('#ffb648', { glow: 2, snow: 0, vary: 0 }).move(0, 0.053, 0.265, () => b.box(0.11, 0.007, 0.055, { bevel: 0 }));
    });
  });
  // Deux soufflets de peau, leurs tuyères de terre.
  for (const [k, x, z] of [[0, 0.36, 0.2], [1, 0.47, 0.02]] as const) {
    const pump = 0.7 + k * 0.4;
    b.use('#8a5b38', { vary: 0.04 }).move(x, 0, z, () => b.lathe([[0.1, -0.05], [0.105, 0.05], [0.095, 0.075]], 10));
    b.use(HIDE[k ? 2 : 0], { vary: 0.03, snow: 0.2 }).move(x, 0.06, z, () => b.lathe([[0.1, 0], [0.12, 0.05 * pump], [0.105, 0.11 * pump], [0.045, 0.155 * pump], [0.02, 0.17 * pump], [0, 0.17 * pump]], 11));
    b.use(ROPE).move(x, 0.055, z, () => b.lathe([[0.1, 0], [0.114, 0.01], [0.1, 0.022]], 10));
    pole(b, [x, 0.06 + 0.16 * pump, z], [x + 0.03, 0.42 + k * 0.1, z - 0.02], 0.013, WOOD_PALE, { around: 5 });
    b.use('#b5653c').tube([[x - 0.07, 0.06, z - 0.02], [cx + 0.27, 0.1, cz + 0.1 - k * 0.06]], [0.03, 0.022], 7);
  }
  // Charbon de bois au sec sous la toile du joueur, minerai de l'autre côté.
  heap(b, 0.39, -0.33, 0.17, 20, 0.042, COAL);
  for (let k = 0; k < 4; k++) pole(b, [0.3 + k * 0.05, 0.1 + k * 0.012, -0.38 + k * 0.02], [0.34 + k * 0.055, 0.14, -0.22 + k * 0.015], 0.014, '#2f2c33', { around: 5, tip: 'none' });
  for (const [x, z, h] of [[0.18, -0.52, 0.42], [0.58, -0.35, 0.4], [0.24, -0.13, 0.6], [0.6, -0.1, 0.52]] as const) pole(b, [x, -0.2, z], [x, h, z], 0.017, WOOD_DARK);
  cloth(b, pan([0.61, 0.38, -0.35], [0.16, 0.4, -0.55], [0.22, 0.6, -0.12], [0.62, 0.52, -0.09], 0.05), 4, 4, (i) => (i === 1 ? cream(b) : team(b)));
  heap(b, -0.47, 0.26, 0.155, 20, 0.044, ORE);
  basket(b, -0.28, 0.46, 1, '#d8763a');
  // Lingots, scories, une pelle de bois.
  for (let k = 0; k < 5; k++) b.use('#d9824a', { vary: 0.07, snow: 0.2 }).move(0.17 + (k % 3) * 0.062 + (k > 2 ? 0.03 : 0), k > 2 ? 0.05 : 0.02, 0.48 - (k % 3) * 0.02, () => b.turn(0.3, () => b.box(0.05, 0.03, 0.11, { bevel: 0.008, taper: 0.75 })));
  pole(b, [-0.44, 0.02, -0.1], [-0.33, 0.52, -0.16], 0.012, WOOD_PALE, { around: 5 });
  b.use(WOOD).move(-0.45, 0.035, -0.095, () => b.roll(-0.2, () => b.box(0.075, 0.1, 0.022, { bevel: 0.008, middle: true })));
  return b.build();
};

// -------------------------------------------------- camp de chasseurs

/** Des peaux cousues, tendues entre des perches : un pan par perche, creusé au milieu. */
function skins(b: Builder, tent: Spot, n: number, open: number, paint: (i: number, j: number) => void): void {
  const rows = [0, 0.2, 0.42, 0.66, 0.9];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < rows.length - 1; j++) {
      if ((i < open || i >= n - open) && j < 2) continue;
      for (const h of [0, 0.5]) {
        const p = (q: number, v: number): Vec3 => over(tent, (i + q) / n, v, q === 0.5 ? -0.024 * (1 - v) : 0.004);
        const quad = [p(h, rows[j]), p(h + 0.5, rows[j]), p(h + 0.5, rows[j + 1]), p(h, rows[j + 1])];
        paint(i, j);
        b.face(quad);
        b.use('#6b4a30', { vary: 0.02, snow: 0 }).face(quad.map(([x, y, z]): Vec3 => [x * 0.985, y - 0.008, z * 0.985]).reverse());
      }
    }
  }
}
const target = (b: Builder): void => {
  for (const s of [-1, 1]) pole(b, [s * 0.15, -0.2, 0.05], [s * 0.03, 0.47, -0.02], 0.016, WOOD_DARK, { around: 5 });
  pole(b, [0, -0.2, -0.2], [0, 0.45, -0.03], 0.015, WOOD_DARK, { around: 5 });
  b.move(0, 0.26, 0.05, () => b.pitch(Math.PI / 2 - 0.16, () => {
    b.use('#d9ab54', { vary: 0.03 }).lathe([[0, -0.035], [0.15, -0.03], [0.165, 0], [0.155, 0.03], [0, 0.034]], 14, { rough: 0.02 });
    for (const [r, y, tint] of [[0.142, 0.034, 0], [0.108, 0.038, 1], [0.07, 0.042, 0], [0.036, 0.046, 1]] as const) b.use(tint ? WHITE : CREAM, { tint, vary: 0.01, snow: 0.2 }).lathe([[r, y - 0.004], [r, y], [0, y + 0.001]], 14);
    for (const [x, z] of [[0.02, 0.015], [-0.06, 0.05], [0.07, -0.06]]) {
      pole(b, [x, 0.03, z], [x * 1.5, 0.2, z * 1.4 + 0.03], 0.0065, WOOD_PALE, { around: 4, tip: 'none' });
      for (const q of [0, 2.1, 4.2]) b.use(CREAM).blade([x * 1.45, 0.17, z * 1.35 + 0.026], [Math.cos(q) * 0.7, 1, Math.sin(q) * 0.7], 0.045, 0.02, [Math.sin(q), 0.2, -Math.cos(q)]);
    }
  }));
};
const camp = (stage: Stage): MeshData => {
  const b = new Builder(2061);
  const [cx, cz] = [-0.14, -0.2];
  const tent = crown({ x: cx, z: cz, rx: 0.46, rz: 0.43, low: -0.01, high: 0.98, belly: -0.035 });
  ground(b, (a) => 0.71 + 0.028 * Math.sin(a * 2 + 1.4), stage === 2 ? 9 : 6);
  const n = 10;
  if (stage === 0) {
    pegs(b, ring(cx, cz, 0.45, 0.43), 9);
    for (let k = 0; k < n; k++) { const [x, z] = ring(cx, cz, 0.4, 0.38)((k + 0.5) / n); rock(b, x, 0.02, z, 0.045); }
    for (let k = 0; k < 6; k++) pole(b, [0.12 + k * 0.045, 0.035 + (k % 2) * 0.03, 0.55 - k * 0.02], [0.44 + k * 0.035, 0.035 + (k % 2) * 0.03, -0.18], 0.017, k % 2 ? WOOD : WOOD_PALE, { both: true, around: 5 });
    for (let k = 0; k < 4; k++) b.use(HIDE[k], { vary: 0.03 }).move(-0.36, 0.02 + k * 0.03, 0.38, () => b.turn(k * 0.3, () => b.box(0.28, 0.034, 0.2, { bevel: 0.012 })));
    return b.build();
  }
  // Les perches se croisent au sommet et dépassent.
  for (let k = 0; k < n; k++) {
    const u = k / n;
    const foot = over(tent, u, -0.03, -0.016);
    const top: Vec3 = [cx + Math.sin(k * 2.4) * 0.018, 0.93, cz + Math.cos(k * 2.4) * 0.018];
    pole(b, [foot[0], -0.12, foot[2]], along([foot[0], 0, foot[2]], top, 1.2 + (k % 3) * 0.04), 0.016, k % 2 ? WOOD : WOOD_DARK, { around: 5, bend: 0.2 });
  }
  if (stage === 1) {
    b.use(ROPE);
    for (const v of [0.3, 0.6]) hoop(b, tent, v, 0.01, 0.012);
    const patch: Spot = (u, v) => over(tent, 0.5 + u * 0.3, v * 0.62, 0.012);
    cloth(b, patch, 6, 3, (i, j) => b.use(HIDE[(i + j) % 3], { vary: 0.03, snow: 0.3 }));
    ladder(b, [-0.12, 0, 0.42], [-0.13, 0.72, -0.05]);
    scaffold(b, 0.32, -0.12, 1.3, 0.32, 0.4);
    for (let k = 0; k < 3; k++) b.use(HIDE[k], { vary: 0.03 }).move(-0.44, 0.02 + k * 0.03, 0.32, () => b.turn(k * 0.3, () => b.box(0.26, 0.034, 0.18, { bevel: 0.012 })));
    pile(b, 0.36, 0.4, 0.5, 6);
    cloth(b, pan([cx + 0.02, 0.98, cz], [cx + 0.2, 0.96, cz + 0.02], [cx + 0.2, 1.05, cz + 0.02], [cx + 0.02, 1.08, cz]), 3, 1, () => team(b, 0.05));
    return b.build();
  }
  // Une bande peinte au bas, une coiffe au sommet, et des peaux de plusieurs bêtes entre les deux.
  skins(b, tent, n, 1, (i, j) => (j === 3 || (j === 0 && i % 2 === 0) ? b.use(WHITE, { tint: 1, vary: 0.03, snow: 0.4 }) : b.use(j === 0 ? CREAM : HIDE[(i * 3 + j) % 4], { vary: 0.03, snow: 0.4 })));
  // Coutures et lien du sommet.
  b.use('#7a5232', { snow: 0.2 });
  for (let k = 1; k < n; k++) b.tube([0.02, 0.35, 0.88].map((v) => over(tent, k / n, v, 0.012)), 0.0075, 4);
  b.use(ROPE);
  for (const v of [0.885, 0.915]) hoop(b, tent, v, 0.014, 0.012, 0, 1, 12);
  // L'ouverture, un pan relevé, une ramure au-dessus.
  const flap = (s: number): Spot => (u, v) => { const p = over(tent, s * (0.1 + (s > 0 ? u : 1 - u) * 0.035 * (1 - v)), v * 0.41, 0.03 + (1 - v) * 0.02); return p; };
  for (const s of [-1, 1]) cloth(b, flap(s), 2, 3, () => b.use(HIDE[2], { vary: 0.03, snow: 0.2 }));
  const lintel = over(tent, 0, 0.47, 0.045);
  b.move(...lintel, () => antlers(b, 0.78));
  // Le râtelier de sagaies.
  b.move(-0.44, 0, 0.33, () => b.turn(-0.45, () => {
    for (const s of [-1, 1]) { pole(b, [s * 0.17, -0.2, 0], [s * 0.17, 0.33, 0], 0.017, WOOD_DARK, { around: 6 }); for (const q of [-1, 1]) pole(b, [s * 0.17, 0.3, 0], [s * 0.17, 0.38, q * 0.045], 0.012, WOOD_DARK, { around: 5 }); }
    pole(b, [-0.22, 0.335, 0], [0.22, 0.335, 0], 0.014, WOOD, { around: 5, both: true });
    for (let k = 0; k < 5; k++) spear(b, [-0.13 + k * 0.065, 0.01, 0.13], [-0.14 + k * 0.07, 0.52 + (k % 2) * 0.05, -0.06]);
    b.move(0.02, 0.2, 0.09, () => b.pitch(-0.3, () => shield(b, 0.085)));
  }));
  b.move(0.47, 0, 0.13, () => b.turn(-0.1, () => target(b)));
  // Une peau à sécher, le bois de cerf sur son poteau, le feu des veilleurs.
  b.move(0.41, 0, -0.31, () => b.turn(0.88, () => stretched(b, 0.34, 0.44, HIDE[1])));
  b.move(0.27, 0, 0.5, () => {
    pole(b, [0, -0.2, 0], [0, 0.27, 0], 0.025, WOOD_DARK, { around: 7 });
    b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.16, 0, () => b.lathe([[0.025, 0], [0.033, 0.006], [0.033, 0.04], [0.025, 0.046]], 7));
    b.move(0, 0.29, 0, () => antlers(b, 0.72));
  });
  firepit(b, -0.05, 0.5, 0.085);
  seat(b, 0.09, 0.42, 1.2, 0.17, 0.032);
  bones(b, [[0.5, 0.03, 0.4], [0.58, 0.035, 0.34]], [0.013, 0.011], 5);
  rock(b, -0.6, 0.02, 0.05, 0.05, undefined, 1);
  return b.build();
};

// ---------------------------------------------------------- caserne

/** Un rondin dressé et taillé en pointe. */
const trunk = (b: Builder, x: number, z: number, h: number, r = 0.046): void => {
  b.use(b.random() < 0.5 ? '#a57a50' : '#946a43', { vary: 0.09, snow: 0.5 }).move(x, -0.3, z, () => b.lathe([[r * 1.05, 0], [r, h + 0.3]], 6));
  b.use('#dcb27c', { vary: 0.06, snow: 0.5 }).move(x, h, z, () => b.lathe([[r, 0], [0, r * 1.9]], 6));
};
const dummy = (b: Builder): void => {
  pole(b, [0, -0.2, 0], [0, 0.48, 0], 0.022, WOOD_DARK);
  pole(b, [-0.2, 0.33, 0], [0.2, 0.35, 0], 0.016, WOOD, { both: true });
  b.use('#dcae56', { vary: 0.04 }).move(0, 0.12, 0, () => b.lathe([[0.06, 0], [0.09, 0.05], [0.095, 0.18], [0.06, 0.27], [0, 0.28]], 9, { rough: 0.05 }));
  for (const s of [-1, 1]) b.use('#dcae56', { vary: 0.04 }).tube([[s * 0.04, 0.34, 0], [s * 0.18, 0.345, 0]], [0.045, 0.036], 6);
  b.use(ROPE).move(0, 0.2, 0, () => b.lathe([[0.092, 0], [0.102, 0.01], [0.093, 0.022]], 9));
  b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.27, 0, () => b.lathe([[0.096, 0], [0.1, 0.006], [0.096, 0.035], [0.088, 0.04]], 9));
  b.use('#e2c795', { vary: 0.02 }).move(0, 0.47, 0, () => b.ball(0.068, 0.072, 0.066));
  b.use(ROPE).move(0, 0.405, 0, () => b.lathe([[0.034, 0], [0.046, 0.008], [0.034, 0.018]], 8));
  for (const s of [-1, 1]) b.use('#3a2a22', { snow: 0 }).move(s * 0.025, 0.475, 0.062, () => b.roll(0.78, () => { b.box(0.026, 0.007, 0.006, { bevel: 0, middle: true }); b.box(0.007, 0.026, 0.006, { bevel: 0, middle: true }); }));
  b.move(-0.19, 0.33, 0.05, () => shield(b, 0.075, true));
};
const barracks = (stage: Stage): MeshData => {
  const b = new Builder(2071);
  const yard = (u: number): readonly [number, number] => { const a = u * TAU; const r = 0.83 + 0.025 * Math.sin(a * 3 + 1); return [Math.sin(a) * r, Math.cos(a) * r]; };
  ground(b, (a) => 0.885 + 0.02 * Math.sin(a * 3 + 1), 6);
  // La grande salle au fond, un peu de biais.
  const [w, d, wall] = [0.98, 0.38, 0.36];
  const hall = (draw: () => void): void => void b.move(-0.02, 0, -0.41, () => b.turn(0.05, draw));
  const [hx, hz, top] = [0.545, 0.27, 0.77];
  const front = pan([-hx, 0.33, hz], [hx, 0.33, hz], [hx - 0.06, top, 0], [-hx + 0.06, top, 0], 0.012);
  const back = pan([hx, 0.33, -hz], [-hx, 0.33, -hz], [-hx + 0.06, top, 0], [hx - 0.06, top, 0], 0.012);
  const walls = (rows: number): void => {
    for (let r = 0; r < rows; r++) {
      const y = 0.035 + r * 0.066;
      for (const s of [-1, 1]) {
        pole(b, [-w / 2 - 0.06, y, (s * d) / 2], [w / 2 + 0.06, y, (s * d) / 2], 0.036, r % 2 ? '#a0754b' : '#8d643f', { around: 6, both: true, bend: 0.15 });
        pole(b, [(s * w) / 2, y + 0.033, -d / 2 - 0.06], [(s * w) / 2, y + 0.033, d / 2 + 0.06], 0.036, r % 2 ? '#8d643f' : '#a0754b', { around: 6, both: true, bend: 0.15 });
      }
    }
  };
  const fence = (step: number, tall: (u: number) => number, u0: number, u1: number): void => {
    const n = Math.round((u1 - u0) / step);
    for (let k = 0; k <= n; k++) { const u = u0 + (k / n) * (u1 - u0); const [x, z] = yard(u); trunk(b, x, z, tall(u) * (0.92 + b.random() * 0.16)); }
  };
  if (stage === 0) {
    hall(() => { for (const s of [-1, 1]) { for (let k = 0; k < 9; k++) rock(b, -w / 2 + (k / 8) * w, 0.0, (s * d) / 2, 0.055); for (let k = 1; k < 4; k++) rock(b, (s * w) / 2, 0.0, -d / 2 + (k / 4) * d, 0.055); } });
    pegs(b, yard, 14, 0.07);
    pile(b, -0.36, 0.3, 0.3, 10, 1.4);
    pile(b, 0.4, 0.1, 1.1, 8, 1.3);
    heap(b, 0.32, 0.52, 0.13, 9, 0.045, [STONE, '#a19a8e']);
    for (const u of [0.72, 0.745, 0.77]) { const [x, z] = yard(u); trunk(b, x, z, 0.3); }
    return b.build();
  }
  if (stage === 1) {
    hall(() => {
      walls(4);
      for (const x of [-w / 2, 0, w / 2]) pole(b, [x, -0.2, 0], [x, top - 0.02, 0], 0.027, WOOD_DARK);
      pole(b, [-hx + 0.02, top, 0], [hx - 0.02, top, 0], 0.024, WOOD, { both: true });
      for (let k = 0; k < 8; k++) for (const p of [front, back]) pole(b, p((k + 0.5) / 8, 0), p((k + 0.5) / 8, 1), 0.015, k % 2 ? WOOD : WOOD_PALE, { around: 5, tip: 'none' });
      cover(b, back, { rows: 2, from: 0, to: 0.5, u0: 0, u1: 0.5 });
    });
    fence(0.0178, () => 0.3, 0.66, 0.84);
    pegs(b, (u) => yard(0.12 + u * 0.24).map((q) => q * 0.96) as unknown as [number, number], 5, 0);
    scaffold(b, 0.22, -0.08, 0.05, 0.46, 0.4);
    ladder(b, [-0.28, 0, 0.14], [-0.28, 0.72, -0.36]);
    pile(b, 0.4, 0.42, 0.5, 8, 1.25);
    pile(b, -0.24, 0.52, -0.2, 6, 1.15);
    b.move(-0.02, 0, -0.41, () => pennon(b, [0, top, 0], 0.32, 0.013, 0.26));
    return b.build();
  }
  hall(() => {
    b.use('#8f8779', { snow: 0.3 }).move(0, -0.3, 0, () => b.box(w + 0.06, 0.31, d + 0.06, { bevel: 0.02 }));
    walls(5);
    // Pignons de rondins, puis le chaume sombre et deux longues toiles à cheval sur le faîte.
    b.use('#8d643f', { vary: 0.03 });
    for (const s of [-1, 1]) b.turn((s * Math.PI) / 2, () => b.move(0, wall, w / 2 - 0.02, () => b.slab([[-0.21, 0], [0.21, 0], [0, 0.39]], 0.04)));
    const straw = { rows: 5, width: 0.1, low: '#a9803f', high: '#dab86c' } as const;
    cover(b, front, straw);
    cover(b, back, straw);
    ridgecap(b, [-hx + 0.05, top + 0.05, 0], [hx - 0.05, top + 0.05, 0], straw.low, straw.high);
    for (const x of [-0.31, 0.31]) {
      for (const s of [0, 1]) {
        const lay: Spot = (u, v) => { const t = (s ? -1 : 1) * (u - 0.5) * 0.19; const p = over(s ? back : front, s ? 0.5 - (x + t) / 1.03 : 0.5 + (x + t) / 1.03, 0.1 + v * 0.9, 0.092 + v * 0.03 + Math.sin(v * Math.PI) * 0.022); return p; };
        cloth(b, lay, 2, 6, (_, j) => (j === 1 ? cream(b, 0) : team(b, 0)));
      }
    }
    for (const s of [-1, 1]) {
      b.use('#5b463a', { vary: 0.04, snow: 0.3 }).tube([[s * (hx - 0.13), top + 0.05, 0], [s * (hx - 0.03), top + 0.1, 0], [s * (hx + 0.03), top + 0.2, 0], [s * (hx - 0.01), top + 0.31, 0]], [0.05, 0.043, 0.028, 0.005], 8);
      b.use(WHITE, { tint: 1, vary: 0 }).tube([[s * (hx - 0.075), top + 0.078, 0], [s * (hx - 0.045), top + 0.092, 0]], 0.054, 8);
    }
    b.move(0, 0, d / 2 + 0.035, () => {
      doorway(b, 0.23, 0.3, () => drape(b, 0.23, 0.3, () => b.use(HIDE[1], { vary: 0.04, snow: 0 })));
      for (const [x, plain] of [[-0.42, false], [-0.24, true], [0.24, true], [0.42, false]] as const) b.move(x, 0.19, 0.015, () => shield(b, 0.082, plain));
    });
  });
  // L'enceinte : haute derrière, basse devant pour que l'on voie la cour.
  const tall = (u: number): number => 0.25 + 0.09 * Math.min(1, away(u, 0) / 0.25);
  fence(0.0178, tall, 0.052, 0.32);
  fence(0.0178, tall, 0.68, 0.948);
  for (const [u0, u1] of [[0.055, 0.31], [0.69, 0.945]]) b.use(ROPE, { vary: 0.03 }).tube(Array.from({ length: 11 }, (_, k) => { const [x, z] = yard(u0 + (k / 10) * (u1 - u0)); return [x * 0.95, 0.17, z * 0.95] as Vec3; }), 0.014, 5);
  for (const u of [0.105, 0.175, 0.825, 0.895]) { const [x, z] = yard(u); b.move(x * 1.045, 0.16, z * 1.045, () => b.turn(u * TAU, () => shield(b, 0.085))); }
  // La porte : deux grands mâts, un crâne de bison, deux bannières.
  for (const s of [-1, 1]) {
    pole(b, [s * 0.235, -0.3, 0.81], [s * 0.22, 0.72, 0.8], 0.036, WOOD_DARK, { tip: 'point', around: 7 });
    b.move(s * 0.225, 0.5, 0.845, () => hanging(b, 0.12, 0.23));
  }
  pole(b, [-0.32, 0.6, 0.8], [0.32, 0.6, 0.8], 0.028, WOOD, { both: true, around: 7 });
  for (const s of [-1, 1]) knot(b, s * 0.225, 0.6, 0.81, 0.045);
  b.move(0, 0.62, 0.84, () => bison(b, 1.05));
  // La cour.
  b.move(-0.36, 0, 0.28, () => b.turn(0.3, () => dummy(b)));
  b.move(0.44, 0, 0.18, () => b.turn(-0.85, () => {
    for (const s of [-1, 1]) pole(b, [s * 0.17, -0.2, 0], [s * 0.17, 0.32, 0], 0.017, WOOD_DARK);
    pole(b, [-0.22, 0.3, 0], [0.22, 0.3, 0], 0.014, WOOD, { both: true, around: 5 });
    for (let k = 0; k < 5; k++) spear(b, [-0.13 + k * 0.065, 0.01, 0.12], [-0.14 + k * 0.07, 0.5 + (k % 2) * 0.05, -0.05]);
  }));
  firepit(b, 0.12, 0.42, 0.1);
  seat(b, 0.3, 0.5, 0.9, 0.2, 0.034);
  jar(b, 0.3, -0.12, 0.95);
  pile(b, -0.56, -0.06, 1.3, 5);
  return b.build();
};

// ----------------------------------------------------- tour de guet

const tower = (stage: Stage): MeshData => {
  const b = new Builder(2081);
  const deck = 1.24;
  const leg = (sx: number, sz: number, y: number): Vec3 => { const k = lerp(0.235, 0.175, y / deck); return [sx * k, y, sz * k]; };
  ground(b, (a) => 0.41 + 0.018 * Math.sin(a * 3), stage === 2 ? 6 : 4);
  drystone(b, ring(0, 0, 0.3), 0, 1, stage === 0 ? 0.07 : 0.2, 0.056);
  if (stage === 0) {
    b.use('#8d8578').move(0, 0, 0, () => b.lathe([[0.28, -0.1], [0.27, 0.05], [0, 0.06]], 12));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) pole(b, [sx * 0.2, 0, sz * 0.2], [sx * 0.19, 0.2 + b.random() * 0.14, sz * 0.19], 0.03, WOOD_DARK);
    pegs(b, ring(0, 0, 0.39), 8, 0.04);
    for (let k = 0; k < 3; k++) pole(b, [-0.16, 0.085 + (k === 2 ? 0.045 : 0), -0.05 + (k % 2) * 0.055], [0.17, 0.085 + (k === 2 ? 0.045 : 0), -0.02 + (k % 2) * 0.055], 0.026, WOOD, { both: true });
    return b.build();
  }
  b.use('#a39b8e', { vary: 0.02, snow: 0.6 }).move(0, 0, 0, () => b.lathe([[0.29, -0.1], [0.28, 0.18], [0, 0.205]], 13, { smooth: false }));
  const high = stage === 2 ? deck : 0.95;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pole(b, leg(sx, sz, 0.05), stage === 2 ? [sx * 0.16, 1.72, sz * 0.16] : leg(sx, sz, high + 0.05 + b.random() * 0.12), 0.026, WOOD_DARK, { around: 7, bend: 0.2 });
  // Croisillons et ceintures, liés de corde.
  const levels = stage === 2 ? [0.24, 0.7, 1.16] : [0.24, 0.62, 0.95];
  for (let k = 0; k < levels.length; k++) {
    for (let q = 0; q < 4; q++) {
      const c: ReadonlyArray<readonly [number, number]> = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
      const [a, e] = [c[q], c[(q + 1) % 4]];
      if (k > 0) pole(b, leg(a[0] * 1.08, a[1] * 1.08, levels[k]), leg(e[0] * 1.08, e[1] * 1.08, levels[k]), 0.015, WOOD, { around: 5, both: true });
      if (k < levels.length - 1 && !(stage === 1 && k === 1)) for (const [f, g] of [[a, e], [e, a]]) pole(b, leg(f[0], f[1], levels[k] + 0.02), leg(g[0], g[1], levels[k + 1] - 0.02), 0.012, WOOD_PALE, { around: 5, tip: 'none' });
      if (k > 0) { const p = leg(a[0], a[1], levels[k]); knot(b, p[0], p[1], p[2], 0.036); }
    }
  }
  if (stage === 1) {
    scaffold(b, 0, 0.0, 0.1, 0.42, 0.66);
    ladder(b, [0.05, 0, 0.39], [0.05, 0.92, 0.2]);
    pile(b, -0.25, 0.21, 0.4, 4, 0.7);
    pennon(b, [leg(1, -1, 0.95)[0], 1.0, leg(1, -1, 0.95)[2]], 0.22, 0.011, 0.2);
    return b.build();
  }
  // La plateforme, son garde-corps de peaux peintes.
  for (let k = 0; k < 8; k++) b.use(k % 2 ? '#c39a6b' : '#b0875a', { vary: 0.08 }).move(-0.245 + k * 0.07, deck, (b.random() - 0.5) * 0.02, () => b.box(0.066, 0.03, 0.6, { bevel: 0.007 }));
  for (const z of [-0.2, 0.2]) pole(b, [-0.3, deck - 0.018, z], [0.3, deck - 0.018, z], 0.022, WOOD_DARK, { both: true });
  const corners: ReadonlyArray<readonly [number, number]> = [[-0.27, 0.27], [0.27, 0.27], [0.27, -0.27], [-0.27, -0.27]];
  corners.forEach(([x, z], q) => {
    pole(b, [x, deck - 0.02, z], [x, deck + 0.25, z], 0.018, WOOD_DARK, { around: 6 });
    const [x1, z1] = corners[(q + 1) % 4];
    pole(b, [x * 1.08, deck + 0.21, z * 1.08], [x1 * 1.08, deck + 0.21, z1 * 1.08], 0.014, WOOD, { around: 5, both: true });
    const [px, pz] = [Math.sign(x + x1) * 0.012, Math.sign(z + z1) * 0.012];
    const side: Spot = (u, v) => { const p = along([x, 0, z], [x1, 0, z1], 0.05 + u * 0.9); return [p[0] + px * (1 + Math.sin(u * Math.PI)), deck + 0.045 + v * 0.16 - Math.sin(u * TAU * 2) * (1 - v) * 0.012, p[2] + pz * (1 + Math.sin(u * Math.PI))]; };
    cloth(b, side, 4, 1, (i) => (i % 2 === 0 ? team(b, 0.003) : b.use(HIDE[2], { vary: 0.03 })));
  });
  // Le petit toit et son fanion.
  const roof = crown({ rx: 0.37, low: 1.62, high: 1.98, belly: 0.06 });
  cover(b, roof, { rows: 4, thick: 0.036, width: 0.075 });
  collar(b, roof, 0.64, 0.83, 8, 0.078, 0.09);
  topknot(b, roof(0, 0.97), 0.9);
  pennon(b, [0, 1.96, 0], 0.32, 0.013, 0.3);
  // L'échelle, une corne d'alarme et des pierres à jeter.
  ladder(b, [0.02, 0, 0.415], [0.02, deck + 0.12, 0.31], 0.06);
  bones(b, [[-0.12, deck + 0.17, 0.33], [-0.05, deck + 0.13, 0.36], [0.03, deck + 0.15, 0.37], [0.08, deck + 0.21, 0.36]], [0.006, 0.014, 0.022, 0.034], 7);
  heap(b, -0.32, 0.18, 0.075, 6, 0.032, [STONE, '#a19a8e']);
  return b.build();
};

// ---------------------------------------------------------- décombres

/** 0 : une hutte ronde effondrée ; 1 : une charpente brûlée et tombée de travers. */
const ruin = (v: number): MeshData => {
  const b = new Builder(2091 + v);
  const r = b.random;
  const SOOT = '#3b322d';
  ground(b, (a) => 0.585 + 0.03 * Math.sin(a * 2 + v * 2), 7, mix(EARTH, '#6b5a4a', 0.5));
  for (let k = 0; k < 5; k++) b.use('#5a4c40', { vary: 0.06, snow: 0.5 }).move((r() - 0.5) * 0.6, 0.024, (r() - 0.5) * 0.6, () => b.lathe([[0.13 + r() * 0.08, 0], [0, 0.012]], 9, { rough: 0.12 }));
  const plan = v ? ((u: number): readonly [number, number] => { const [x, z] = ring(0, -0.04, 0.62, 0.5)(u); return [Math.max(-0.44, Math.min(0.44, x)), Math.max(-0.36, Math.min(0.32, z))]; }) : ring(-0.02, -0.04, 0.42);
  drystone(b, plan, 0.12, 0.34, 0.12, 0.05);
  drystone(b, plan, 0.42, 0.72, 0.19, 0.05);
  drystone(b, plan, 0.8, 0.88, 0.08, 0.05);
  for (let k = 0; k < 7; k++) {
    const [x, z] = plan((k + 0.2 + r() * 0.6) / 7);
    const h = 0.07 + r() ** 2 * 0.42;
    pole(b, [x, -0.1, z], [x * (1 - r() * 0.5) + (r() - 0.5) * 0.2, h, z * (1 - r() * 0.4) + (r() - 0.5) * 0.16], 0.026, k % 3 ? SOOT : '#6b5240', { tip: 'point' });
  }
  // Le toit tombé d'un bloc, crevé par ses chevrons.
  const fallen = v ? pan([-0.36, 0.05, 0.22], [0.2, 0.07, 0.3], [0.26, 0.34, -0.16], [-0.3, 0.22, -0.24], 0.05) : crown({ x: 0.06, z: -0.06, rx: 0.37, rz: 0.33, ridge: 0.08, low: 0.03, high: 0.25, belly: 0.25 });
  cover(b, fallen, { rows: 3, low: '#6f5a3a', high: '#a88d5c', ...(v ? {} : { from: 0.05, to: 0.8, u0: 0.42, u1: 1.08 }) });
  for (let k = 0; k < 8; k++) {
    const a = k * 0.8 + r();
    const far = 0.1 + r() * 0.2;
    pole(b, [Math.sin(a) * (far + 0.22), 0.03, Math.cos(a) * (far + 0.22)], [Math.sin(a + 2.4) * far, 0.1 + r() * 0.24, Math.cos(a + 2.4) * far - 0.04], 0.021, k % 2 ? SOOT : '#4f3d30', { both: true, tip: 'point', around: 5 });
  }
  for (let k = 0; k < 14; k++) { const a = k * 2.4; const f = 0.24 + r() * 0.28; rock(b, Math.sin(a) * f, 0.025, Math.cos(a) * f, 0.028 + r() * 0.03, k % 3 ? undefined : '#6b645c'); }
  // Une jarre cassée, un lambeau de toile.
  b.move(0.3, 0.05, 0.36, () => b.roll(1.2, () => b.use(CLAY, { vary: 0.05 }).lathe([[0.04, -0.03], [0.075, 0.04], [0.07, 0.08], [0.06, 0.078], [0.062, 0.04], [0, -0.01]], 9, { rough: 0.06 })));
  for (let k = 0; k < 4; k++) b.use('#b5602f', { vary: 0.08 }).move(0.38 + (r() - 0.5) * 0.14, 0.028, 0.26 + (r() - 0.5) * 0.14, () => b.turn(k, () => b.roll(0.3, () => b.box(0.045, 0.01, 0.032, { bevel: 0, taper: 0.6 }))));
  cloth(b, (u, w) => [-0.38 + u * 0.22, 0.05 + Math.sin(u * 5 + w * 3) * 0.018 + w * 0.05, 0.36 - w * 0.16 + u * 0.05], 3, 3, (i, j) => (i === 1 && j === 1 ? cream(b, 0) : team(b, 0)));
  for (const [x, z, a] of [[-0.3, 0.16, 0.6], [0.16, 0.42, 2.1], [0.4, -0.1, 1.2]]) sheaf(b, x, 0.045, z, 0.75, a, true);
  for (let k = 0; k < 10; k++) b.use('#2d2826', { snow: 0.3 }).move((r() - 0.5) * 0.8, 0.028, (r() - 0.5) * 0.8, () => b.ball(0.022, 0.014, 0.018, { detail: 0 }));
  return b.build();
};

const STAGED = { hearth, hut: (s: Stage) => hut(0, s), store, field, workshop, smelter, camp, barracks, tower } as const;

export const BUILDINGS: Record<string, () => MeshData> = {
  ...Object.fromEntries(Object.entries(STAGED).flatMap(([name, make]) => [[`make:${name}0`, () => make(2)], [`site:${name}0`, () => make(0)], [`site:${name}1`, () => make(1)]])),
  'make:hut1': () => hut(1),
  'make:hut2': () => hut(2),
  ruin0: () => ruin(0),
  ruin1: () => ruin(1),
};
