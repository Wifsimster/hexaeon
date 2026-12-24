import { cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData, type Stuff } from '../lib/engine/mesh.ts';

/**
 * La faune : chaque bête est en pièces, chacune modelée autour de son articulation, que `beasts.rs` assemble pour chaque
 * image d'un mouvement. L'avant est vers +z. Le dernier chiffre du nom est l'allure : mâle, femelle, petit, ou trois
 * livrées. Tout est à la taille de l'adulte ; `beasts.rs` rapetisse les autres.
 */

export type Draw = (b: Builder) => void;
export type Pieces = Record<string, () => MeshData>;
export type Finish = Omit<Stuff, 'color'>;
export const TAU = Math.PI * 2;
export const SIDES = [-1, 1] as const;
export const FLAT: Finish = { vary: 0.02, snow: 0 };

/** Vrai pendant que l'on fabrique la version vue de loin : les boîtes y perdent leurs arêtes douces. */
export const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length === 36;

// ------------------------------------------------------- les façons

/** Adoucit les faces voisines sans mêler leurs couleurs : une forme ronde, peinte à facettes. */
export function soften(m: MeshData): MeshData {
  const meet = new Map<string, number[]>();
  const nrm = (k: number): Vec3 => [m.nrm[k * 4] / 127, m.nrm[k * 4 + 1] / 127, m.nrm[k * 4 + 2] / 127];
  for (let k = 0; k < m.pos.length / 3; k++) {
    const key = [0, 1, 2].map((i) => Math.round(m.pos[k * 3 + i] * 4000)).join();
    meet.set(key, [...(meet.get(key) ?? []), k]);
  }
  const soft = Array.from(meet.values()).flatMap((ids) => ids.map((k) => {
    const near = ids.map(nrm).filter((n) => dot(n, nrm(k)) > 0.42);
    return [k, unit(near.reduce((s, n): Vec3 => [s[0] + n[0], s[1] + n[1], s[2] + n[2]], [0, 0, 0]))] as const;
  }));
  for (const [k, n] of soft) n.forEach((v, i) => (m.nrm[k * 4 + i] = Math.round(v * 127)));
  return m;
}

/** Une pièce. On la soulève le temps de l'ombrer : le sol, à y = 0, noircirait tout ce qui pend sous l'articulation. */
export const part = (seed: number, draw: Draw, ao = 0.35) => (): MeshData => {
  const once = (up: number, k: number): MeshData => {
    const b = new Builder(seed);
    b.move(0, up, 0, () => draw(b));
    return b.build(k);
  };
  const ys = Array.from(once(0, 0).pos).filter((_, k) => k % 3 === 1);
  const [low, high] = [Math.min(...ys), Math.max(...ys)];
  const up = (high - low) * 0.4 - low;
  const m = once(up, ao);
  for (let k = 1; k < m.pos.length; k += 3) m.pos[k] -= up;
  return soften(m);
};

/** La teinte d'une facette : `k` compte les anneaux, `a` fait le tour depuis le haut (ou depuis l'avant, pour un membre). */
export type Paint = string | ((k: number, a: number) => string);

/** Tend une peau à facettes sur des anneaux de points. */
export function hull(b: Builder, rows: ReadonlyArray<readonly Vec3[]>, paint: Paint, finish: Finish = {}): void {
  // De loin, un anneau sur deux suffit, à condition de garder du corps entre deux pointes.
  const last = rows.length - 1;
  const point = (r: readonly Vec3[]): boolean => Math.hypot(...sub(r[0], r[1])) < 1e-5;
  const kept = rows.map((r, k) => [r, k] as const).filter(([, k]) => !far() || k % 2 === 0 || k === last || (last === 2 && (point(rows[0]) || point(rows[2]))));
  const n = rows[0].length;
  kept.slice(1).forEach(([row, k], i) => {
    const [prior, was] = kept[i];
    const all = [...prior, ...row];
    const mid = [0, 1, 2].map((c) => all.reduce((s, p) => s + p[c], 0) / all.length) as unknown as Vec3;
    for (let s = 0; s < n; s++) {
      const quad = [prior[s], prior[(s + 1) % n], row[(s + 1) % n], row[s]].filter((p, j, q) => Math.hypot(...sub(p, q[(j + 1) % q.length])) > 1e-5);
      if (quad.length < 3) continue;
      const out = dot(cross(sub(quad[1], quad[0]), sub(quad[2], quad[0])), sub(quad[0], mid));
      b.use(typeof paint === 'string' ? paint : paint((k + was) / 2, ((s + 0.5) / n) * TAU), { vary: 0.035, snow: 0.12, ...finish });
      b.face(out < 0 ? quad.reverse() : quad);
    }
  });
}
export const thin = (n: number): number => (far() ? Math.max(Math.min(4, n - 1), Math.round(n * 0.55)) : n);

/** Un anneau dressé, pour ce qui s'allonge de l'arrière vers l'avant : où, demi-largeur, hauteur au-dessus et au-dessous. */
export type Hoop = readonly [z: number, y: number, wide: number, up: number, down?: number];
export const barrel = (b: Builder, hoops: readonly Hoop[], sides: number, paint: Paint, finish?: Finish): void =>
  hull(b, hoops.map(([z, y, wide, up, down = up]) => Array.from({ length: thin(sides) }, (_, s): Vec3 => {
    const a = (s / thin(sides)) * TAU;
    return [Math.sin(a) * wide, y + Math.cos(a) * (Math.cos(a) > 0 ? up : down), z];
  })), paint, finish);
/** Un anneau couché, pour ce qui monte ou qui pend : hauteur, avancée, demi-largeur, demi-profondeur. */
export type Band = readonly [y: number, z: number, wide: number, deep: number];
export const limb = (b: Builder, bands: readonly Band[], sides: number, paint: Paint, finish?: Finish): void =>
  hull(b, bands.map(([y, z, wide, deep]) => Array.from({ length: thin(sides) }, (_, s): Vec3 => {
    // À quatre pans, un membre présente une face plutôt qu'une arête.
    const a = ((s + (sides === 4 ? 0.5 : 0)) / thin(sides)) * TAU;
    return [Math.sin(a) * wide, y, z + Math.cos(a) * deep];
  })), paint, finish);

/** Un point de la peau d'un tronc, et vers où il regarde. */
export interface Spot { p: Vec3; n: Vec3 }
export function spot(hoops: readonly Hoop[], z: number, a: number): Spot {
  const on = (z: number, a: number): Vec3 => {
    const k = Math.max(1, hoops.findIndex((h) => (hoops[0][0] < hoops[1][0] ? h[0] >= z : h[0] <= z)));
    const [p, q] = [hoops[k - 1], hoops[k]];
    const f = (z - p[0]) / (q[0] - p[0]);
    const high = Math.cos(a) > 0 ? lerp(p[3], q[3], f) : lerp(p[4] ?? p[3], q[4] ?? q[3], f);
    return [Math.sin(a) * lerp(p[2], q[2], f), lerp(p[1], q[1], f) + Math.cos(a) * high, z];
  };
  const p = on(z, a);
  const n = unit(cross(sub(on(z, a + 0.05), on(z, a - 0.05)), sub(on(z + 0.01, a), on(z - 0.01, a))));
  return { p, n: dot(n, [p[0], p[1], 0]) < 0 ? [-n[0], -n[1], -n[2]] : n };
}
/** Une pastille posée sur la peau. */
export function dab(b: Builder, { p, n }: Spot, r: number, long = 1, sides = 5): void {
  const v = unit(cross(cross(n, Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]), n));
  const u = cross(v, n);
  const ring = Array.from({ length: sides }, (_, k) => {
    const [x, y] = [Math.cos((k / sides) * TAU) * r, Math.sin((k / sides) * TAU) * r * long];
    return [0, 1, 2].map((i) => p[i] + n[i] * 0.004 + u[i] * x + v[i] * y) as unknown as Vec3;
  });
  b.face(dot(cross(sub(ring[1], ring[0]), sub(ring[2], ring[0])), n) < 0 ? ring.reverse() : ring);
}
/** Une raie peinte tout le long de l'échine. */
export function stripe(b: Builder, hoops: readonly Hoop[], wide: number, hue: string): void {
  const line = hoops.filter(([, , w]) => w > 0).map(([z, , w]) => [-1, 0, 1].map((s): Vec3 => {
    const { p, n } = spot(hoops, z, (s * wide) / w);
    return [p[0] + n[0] * 0.005, p[1] + n[1] * 0.005, p[2]];
  }));
  b.use(hue, { vary: 0.04, snow: 0.2 });
  for (let k = 1; k < line.length; k++) for (const i of [0, 1]) {
    const quad = [line[k - 1][i], line[k - 1][i + 1], line[k][i + 1], line[k][i]];
    b.face(line[k][0][2] > line[k - 1][0][2] ? quad.reverse() : quad);
  }
}
/** Des pastilles claires de part et d'autre du dos. */
export const dabs = (b: Builder, hoops: readonly Hoop[], where: ReadonlyArray<readonly [number, number]>, r: number, hue: string): void => {
  b.use(hue, FLAT);
  for (const [z, a] of where) for (const s of SIDES) if (!far() || a < 0.7) dab(b, spot(hoops, z, s * a), r);
};

export const DARK = '#2b1c17';
export interface Look { small?: boolean; out?: number; up?: number; hue?: string; glow?: 0 | 2; shut?: boolean; ring?: string }
/** Deux grands yeux sombres et leur éclat, dans un cerne clair, un peu levés : on les voit d'en haut. Fermés, il n'en reste qu'un trait. */
export function eyes(b: Builder, at: Vec3, r: number, { out = 0.9, up = 0.22, hue = DARK, glow = 0, shut = false, ring, small = false }: Look = {}): void {
  const still = { vary: 0, snow: 0 };
  for (const s of SIDES) b.move(s * at[0], at[1], at[2], () => b.turn(s * out, () => b.pitch(-up, () => b.move(0, 0, -r * 0.2, () => {
    if (ring && !far()) barrel(b, [[-r * 0.2, 0, r * 1.5, r * 1.75], [r * 0.12, -r * 0.1, 0, 0]], small ? 6 : 7, ring, FLAT);
    if (shut) return void b.use(DARK, still).tube([[-r * 1.05, r * 0.15, r * 0.1], [0, -r * 0.4, r * 0.42], [r * 1.05, r * 0.15, r * 0.1]], r * 0.22, 3);
    barrel(b, ([[-r * 0.3, 0, r, r * 1.2], [r * 0.2, 0, r * 0.82, r], [r * 0.36, 0, 0, 0]] as Hoop[]).slice(far() ? 1 : 0), small ? 6 : 7, hue, { ...still, glow });
    if (far()) return;
    // La pupille fendue d'un œil de braise, ou l'éclat d'un œil sombre.
    if (glow) dab(b.use(DARK, still), { p: [0, 0, r * 0.38], n: [0, 0, 1] }, r * 0.25, 3.2, 4);
    else dab(b.use('#fffaf0', still), { p: [-s * r * 0.36, r * 0.46, r * 0.3], n: [0, 0, 1] }, r * 0.32);
  }))));
}
/** Les deux regards, ouvert et fermé, à la même place. */
export const gaze = (seed: number, at: Vec3, r: number, o: Look = {}): Pieces => ({
  eyes: part(seed, (b) => eyes(b, at, r, o), 0),
  shut: part(seed, (b) => eyes(b, at, r, { ...o, hue: DARK, glow: 0, shut: true }), 0),
});

/** Une oreille en feuille, debout, le creux vers l'avant. */
export const ear = (long: number, wide: number, coat: string, inside: string, tip = coat): Draw => (b) => {
  const line = ([[-0.02, 0.45], [long * 0.35, 1], [long * 0.72, 0.72], [long, 0]] as Array<readonly [number, number]>).filter((_, k) => !far() || k !== 2);
  const p = (x: number, y: number, z: number): Vec3 => [x * wide * 0.5, y, z * wide];
  for (let k = 1; k < line.length; k++) {
    const [[y0, w0], [y1, w1]] = [line[k - 1], line[k]];
    for (const s of SIDES) {
      const back = [p(0, y0, -0.3 * w0), p(s * w0, y0, 0.1 * w0), p(s * w1, y1, 0.1 * w1), p(0, y1, -0.3 * w1)].filter((q, i, all) => Math.hypot(...sub(q, all[(i + 1) % 4])) > 1e-5);
      b.use(k === 3 ? tip : coat, { vary: 0.03, snow: 0.1 }).face(s > 0 ? [...back].reverse() : back);
      const front = back.map(([x, y, z]): Vec3 => [x * 0.86, y, z + 0.1 * wide]);
      b.use(k === 3 ? mix(inside, tip, 0.6) : inside, FLAT).face(s > 0 ? front : [...front].reverse());
    }
  }
};

/** Une langue tendue vers l'avant, un peu tombante. */
export const tongue = (w: number, long: number, hue = '#e8808a', finish = FLAT): Draw => (b) =>
  barrel(b, [[-0.02, 0, w * 0.7, w * 0.3], [long * 0.6, -0.004, w, w * 0.34], [long, -0.012, w * 0.35, w * 0.2]], 5, hue, finish);

/** Un sabot fendu, sous la cheville. */
export const hoof = (h: number, w: number, hue = '#3a2a24'): Draw => (b) => {
  b.use(hue, { vary: 0.05, snow: 0 });
  if (far()) return void b.move(0, -h, w * 0.25, () => b.box(w * 2, h * 1.1, w * 2.2, { taper: 0.75 }));
  for (const s of SIDES) b.move(s * w * 0.52, -h, w * 0.25, () => b.turn(s * 0.12, () => b.box(w * 0.94, h * 1.1, w * 2.2, { taper: 0.8, taperZ: 0.68, bevel: 0 })));
};
/** Une patte à plat : du talon, sous la cheville, jusqu'aux doigts. */
export const paw = (h: number, w: number, long: number, hue: string, toe: string, sides = 6): Draw => (b) => {
  const base = (z: number, k: number, up: number): Hoop => [z, -h, w * k, up, 0.0003];
  barrel(b, [base(-w * 0.7, 0.55, h * 0.9), base(0, 0.95, h * 1.35), base(long * 0.65, 1.05, h * 0.95), base(long, 0.6, h * 0.4)].slice(sides < 6 ? 1 : 0), sides, (k) => (k > (sides < 6 ? 1 : 2) ? toe : hue));
};

/** Un bois ou une corne : un tube qui s'effile. */
export const horn = (b: Builder, line: readonly Vec3[], from: number, to: number, hue: string, around = 4): Builder => {
  const path = far() ? line.filter((_, k) => k === 0 || k === line.length - 1 || (line.length > 3 && k === 2)) : line;
  return b.use(hue, { vary: 0.04, snow: 0.1 }).tube(path, path.map((_, k) => lerp(from, to, k / (path.length - 1))), around);
};
export const flip = (path: readonly Vec3[], s: number): Vec3[] => path.map(([x, y, z]) => [x * s, y, z]);

/** Des mèches plantées ici et là, couchées dans un sens. */
export function tufts(b: Builder, roots: readonly Vec3[], way: (p: Vec3) => Vec3, long: number, wide: number, hues: readonly string[]): void {
  roots.filter((_, k) => !far() || k % 2 === 0).forEach((p, k) => {
    const d = way(p);
    b.use(hues[k % hues.length], { vary: 0.07, snow: 0.2 }).blade(p, d, long * (0.85 + b.random() * 0.3), wide * (far() ? 1.7 : 1), unit([p[0] * 3 + d[0], 0.4, d[2] + 0.2]));
  });
}

/** Les os d'une bête : cuisse, canon et pied, derrière puis devant. `beasts.rs` a les mêmes. */
export interface Limbs {
  hind: readonly [number, number, number];
  fore: readonly [number, number, number];
  /** Demi-largeurs de la cuisse, du genou, du canon. */
  thick: readonly [number, number, number];
  coat: string;
  sock: string;
  cuff?: string;
  /** Une petite bête se contente de moins de facettes. */
  small?: boolean;
}
/** Les quatre membres : le haut se fond dans le tronc, le bas s'affine et porte le pied. */
export function limbs(seed: number, { hind, fore, thick: [t, k, c], coat, sock, cuff = sock, small = false }: Limbs, hindfoot: Draw, forefoot = hindfoot): Pieces {
  const upper = (l: number, g: number): Draw => (b) =>
    limb(b, [[l * 0.36, l * 0.03, 0, 0], [l * 0.22, l * 0.06, t * 0.76 * g, t * 1.05 * g], [-l * 0.18, l * 0.03, t * g, t * 1.4 * g], [-l * 0.58, 0, lerp(k, t, 0.48) * g, lerp(k, t, 0.6) * 1.2 * g], [-l, 0, k * 1.04, k * 1.14]].filter((_, k) => !small || k !== 3) as Band[], small ? (g < 1 ? 4 : 5) : 6, (r) => (r > 2.6 ? sock : coat));
  const lower = (l: number): Draw => (b) =>
    limb(b, [[k * 1.1, 0, 0, 0], [0, 0, k, k * 1.14], [-l * 0.3, 0, c, c * 1.16], [-l * 0.66, 0, c * 1.03, c * 1.18], [-l * 0.98, 0, c * 1.16, c * 1.26]].filter((_, k) => !small || (k > 0 && k !== 3)) as Band[], small ? 4 : 5, (r) => (r > 3 ? cuff : sock));
  return {
    hindleg: part(seed, upper(hind[0], 1)),
    hindshin: part(seed + 1, lower(hind[1])),
    hindfoot: part(seed + 2, hindfoot),
    foreleg: part(seed + 3, upper(fore[0], 0.78)),
    foreshin: part(seed + 4, lower(fore[1])),
    forefoot: part(seed + 5, forefoot),
  };
}

/** Le pelage d'un tronc : dos sombre, flancs, ventre clair. */
export interface Coat { coat: string; back: string; flank: string; belly: string }
export const fur = (c: Coat, low = -0.55) => (_: number, a: number): string =>
  Math.cos(a) < low ? c.belly : Math.cos(a) > 0.85 ? c.back : Math.cos(a) < 0.2 ? c.flank : c.coat;

/** Range les trois allures d'une bête : `beast:deer:trunk0`, `1`, `2`. */
export const looks = (animal: string, make: (look: number) => Pieces): Pieces =>
  Object.fromEntries([0, 1, 2].flatMap((look) => Object.entries(make(look)).map(([piece, m]) => [`beast:${animal}:${piece}${look}`, m])));

// ------------------------------------------------------- les rondeurs : des volumes lisses, pour les grandes bêtes

/** Fond ensemble les teintes voisines, facette contre facette. Ce qui tranche de plus de `keen` (une tache, un liseré) reste net. */
export function melt(m: MeshData, keen = 165): MeshData {
  const meet = new Map<string, number[]>();
  for (let v = 0; v < m.pos.length / 3; v++) {
    const key = [0, 1, 2].map((i) => Math.round(m.pos[v * 3 + i] * 4000)).join();
    meet.set(key, [...(meet.get(key) ?? []), v]);
  }
  const was = Uint8Array.from(m.col);
  const gap = (u: number, v: number): number => [0, 1, 2].reduce((s, i) => s + Math.abs(was[u * 4 + i] - was[v * 4 + i]), 0);
  for (const ids of meet.values()) for (const v of ids) {
    const near = ids.filter((u) => gap(u, v) < keen);
    for (const i of [0, 1, 2]) m.col[v * 4 + i] = Math.round(lerp(was[v * 4 + i], near.reduce((s, u) => s + was[u * 4 + i], 0) / near.length, 0.72));
    m.col[v * 4 + 3] = Math.round(ids.reduce((s, u) => s + was[u * 4 + 3], 0) / ids.length);
  }
  return m;
}
/** Une pièce au pelage fondu. */
export const plush = (seed: number, draw: Draw, ao = 0.35, keen?: number) => (): MeshData => melt(part(seed, draw, ao)(), keen);

/** Une peau lisse : pour chaque place `t` le long de l'axe, comptée en anneaux, et chaque angle, un point. */
export interface Form { last: number; axis: 1 | 2; at: (t: number, a: number) => Vec3 }
/** Une bosse, ou un creux, des deux côtés : où sur l'axe, à quel angle, sur quelle longueur, sur quel angle, de combien. */
export type Bump = readonly [at: number, a: number, long: number, turn: number, high: number];

/** Une courbe douce par toutes les rangées (deux places, puis des largeurs). Un bout fermé s'arrondit en dôme. */
function flow(rows: ReadonlyArray<readonly number[]>, t: number): number[] {
  const last = rows.length - 1;
  const k = Math.min(last - 1, Math.max(0, Math.floor(t)));
  const f = t - k;
  const beyond = (end: number, near: number): number[] => rows[end].map((v, i) => (rows[end][2] !== 0 ? 2 * v - rows[near][i] : i > 1 ? -rows[near][i] : rows[near][i]));
  const [p, q, r, s] = [rows[k - 1] ?? beyond(0, 1), rows[k], rows[k + 1], rows[k + 2] ?? beyond(last, last - 1)];
  return q.map((_, i) => q[i] + 0.5 * f * (r[i] - p[i] + f * (2 * p[i] - 5 * q[i] + 4 * r[i] - s[i] + f * (3 * (q[i] - r[i]) + s[i] - p[i]))));
}
const swell = (bumps: readonly Bump[], at: number, a: number): number => {
  const side = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  return bumps.reduce((s, [z, c, long, turn, high]) => s + high * Math.exp(-(((at - z) / long) ** 2) - ((side - c) / turn) ** 2), 0);
};
/** Un tronc, un crâne : des anneaux dressés, l'angle compté depuis le haut. */
export function round(hoops: readonly Hoop[], bumps: readonly Bump[] = []): Form {
  const rows = hoops.map(([z, y, wide, up, down = up]) => [z, y, wide, up, down]);
  return { last: rows.length - 1, axis: 2, at: (t, a) => {
    const [z, y, wide, up, down] = flow(rows, t);
    const [x, h] = [Math.sin(a), Math.cos(a)];
    const g = swell(bumps, z, a) * Math.min(1, Math.max(0, wide) * 24);
    return [x * (wide + g), y + h * ((h > 0 ? up : down) + g), z];
  } };
}
/** Un cou, un membre, une queue : des anneaux couchés, l'angle compté depuis l'avant. */
export function stalk(bands: readonly Band[], bumps: readonly Bump[] = []): Form {
  return { last: bands.length - 1, axis: 1, at: (t, a) => {
    const [y, z, wide, deep] = flow(bands, t);
    const g = swell(bumps, y, a) * Math.min(1, Math.max(0, wide) * 40);
    return [Math.sin(a) * (wide + g), y, z + Math.cos(a) * (deep + g)];
  } };
}

/** La teinte selon la place : le milieu de la facette, son angle, l'anneau. */
export type Dye = string | ((p: Vec3, a: number, t: number) => string);
/** Tend une peau sur des anneaux de points, sans en sauter. */
export function loft(b: Builder, rows: ReadonlyArray<readonly Vec3[]>, dye: (p: Vec3, a: number, k: number) => string, finish: Finish = {}): void {
  const n = rows[0].length;
  const middle = (all: readonly Vec3[]): Vec3 => [0, 1, 2].map((c) => all.reduce((s, p) => s + p[c], 0) / all.length) as unknown as Vec3;
  for (let k = 1; k < rows.length; k++) {
    const mid = middle([...rows[k - 1], ...rows[k]]);
    for (let s = 0; s < n; s++) {
      const quad = [rows[k - 1][s], rows[k - 1][(s + 1) % n], rows[k][(s + 1) % n], rows[k][s]].filter((p, j, q) => Math.hypot(...sub(p, q[(j + 1) % q.length])) > 1e-5);
      if (quad.length < 3) continue;
      const heart = middle(quad);
      const out = dot(cross(sub(quad[1], quad[0]), sub(quad[2], quad[0])), sub(heart, mid));
      b.use(dye(heart, ((s + 0.5) / n) * TAU, k - 0.5), { vary: 0.03, snow: 0.12, ...finish });
      b.face(out < 0 ? quad.reverse() : quad);
    }
  }
}
export interface Cover { sides: number; steps?: number; from?: number; to?: number; finish?: Finish }
/** Peint une forme. De loin, moitié moins de pans et d'anneaux. */
export function cover(b: Builder, form: Form, dye: Dye, { sides, steps = 2, from = 0, to = form.last, finish }: Cover): void {
  const light = far();
  const n = light ? Math.max(4, Math.round(sides * 0.5)) : sides;
  const count = Math.max(1, Math.round((to - from) * steps * (light ? 0.5 : 1)));
  const rows = Array.from({ length: count + 1 }, (_, k) => Array.from({ length: n }, (_, s) => form.at(lerp(from, to, k / count), (s / n) * TAU)));
  loft(b, rows, typeof dye === 'string' ? () => dye : (p, a, k) => dye(p, a, lerp(from, to, k / count)), finish);
}
/** Un point de la peau d'une forme, à telle place de son axe, et vers où il regarde. */
export function place(form: Form, at: number, a: number): Spot {
  let [lo, hi] = [0, form.last];
  const rising = form.at(hi, 0)[form.axis] > form.at(lo, 0)[form.axis];
  for (let k = 0; k < 24; k++) {
    const t = (lo + hi) / 2;
    if (form.at(t, 0)[form.axis] < at === rising) lo = t;
    else hi = t;
  }
  const p = form.at(lo, a);
  const over = form.at(lo, a + Math.PI);
  const n = unit(cross(sub(form.at(lo, a + 0.04), form.at(lo, a - 0.04)), sub(form.at(Math.min(form.last, lo + 0.04), a), form.at(Math.max(0, lo - 0.04), a))));
  return { p, n: dot(n, sub(p, over)) < 0 ? [-n[0], -n[1], -n[2]] : n };
}

/** Un dégradé : des teintes de plus en plus haut, mêlées entre deux. */
export const ramp = (stops: ReadonlyArray<readonly [number, string]>, v: number): string => {
  const k = stops.findIndex(([at]) => v < at);
  if (k <= 0) return stops[k < 0 ? stops.length - 1 : 0][1];
  const [[a, from], [z, to]] = [stops[k - 1], stops[k]];
  return mix(from, to, (v - a) / (z - a));
};

/** Une mèche : une goutte bombée, plantée dans la peau, qui suit `way` et se décolle un peu au bout. */
export function lock(b: Builder, { p, n }: Spot, way: Vec3, long: number, wide: number, hue: string, lift = 0.25, closed = !far()): void {
  const along = unit(way);
  const lie = unit(sub(along, n.map((v) => v * dot(along, n)) as unknown as Vec3));
  const side = unit(cross(n, lie));
  const go = (l: number, s: number, up: number): Vec3 => [0, 1, 2].map((i) => p[i] + lie[i] * l * long + side[i] * s * wide * 0.5 + n[i] * up) as unknown as Vec3;
  const root = go(-0.12, 0, -wide * 0.1);
  const [left, crest, right] = [go(0.36, 1, 0), go(0.32, 0, wide * 0.19 + lift * long * 0.12), go(0.36, -1, 0)];
  const tip = go(1, 0, lift * long * 0.5);
  b.use(hue, { vary: 0.06, snow: 0.2 });
  const out = (f: readonly Vec3[], to: Vec3): void => void b.face(dot(cross(sub(f[1], f[0]), sub(f[2], f[0])), to) < 0 ? [...f].reverse() : f);
  for (const f of [[root, left, crest], [root, crest, right], [crest, left, tip], [crest, tip, right]]) out(f, n);
  if (closed) for (const f of [[root, left, tip], [root, tip, right]]) out(f, [-n[0], -n[1], -n[2]]);
}
/** Des mèches des deux côtés d'une forme : la place sur l'axe, l'angle. De loin, une sur deux, plus large. */
export function locks(b: Builder, form: Form, where: ReadonlyArray<readonly [number, number]>, way: (s: Spot) => Vec3, long: number, wide: number, hues: readonly string[], lift = 0.25): void {
  const all = where.flatMap(([at, a]) => (Math.abs(Math.sin(a)) < 0.02 ? [[at, a]] : [[at, a], [at, -a]]));
  all.forEach(([at, a], k) => {
    const s = place(form, at, a);
    const l = long * (0.82 + b.random() * 0.36);
    if (!far() || k % 3 === 0) lock(b, s, way(s), l, wide * (far() ? 1.8 : 1), hues[k % hues.length], lift);
  });
}
/** Une tache aux bords mous, posée sur une forme : son milieu, sa demi-longueur sur l'axe et sa demi-largeur en angle. */
export function blot(b: Builder, form: Form, [at, a]: readonly [number, number], long: number, turn: number, hue: string): void {
  const n = far() ? 6 : 11;
  const on = (k: number, f: number): Vec3 => {
    const w = (k / n) * TAU;
    const wave = f * (1 + 0.13 * Math.sin(w * 3 + at * 40) + 0.08 * Math.sin(w * 5 + 2));
    const { p, n: up } = place(form, at + Math.cos(w) * long * wave, a + Math.sin(w) * turn * wave);
    return [p[0] + up[0] * 0.0025, p[1] + up[1] * 0.0025, p[2] + up[2] * 0.0025];
  };
  const out = place(form, at, a).n;
  b.use(hue, { vary: 0.02, snow: 0.12 });
  for (let k = 0; k < n; k++) for (const f of [[on(0, 0), on(k, 0.55), on(k + 1, 0.55)], [on(k, 0.55), on(k, 1), on(k + 1, 1), on(k + 1, 0.55)]]) b.face(dot(cross(sub(f[1], f[0]), sub(f[2], f[0])), out) < 0 ? f.reverse() : f);
}
/** Une ceinture peinte en travers du dos, d'un flanc à l'autre : `edge` donne ses deux bords à chaque angle. */
export function girdle(b: Builder, form: Form, reach: number, edge: (a: number) => readonly [number, number], hue: string): void {
  const n = far() ? 6 : 14;
  const rows = Array.from({ length: n + 1 }, (_, k) => {
    const a = lerp(-reach, reach, k / n);
    const [from, to] = edge(a);
    return [from, (from + to) / 2, to].map((at): Vec3 => {
      const { p, n: up } = place(form, at, a);
      return [p[0] + up[0] * 0.004, p[1] + up[1] * 0.004, p[2] + up[2] * 0.004];
    });
  });
  b.use(hue, { vary: 0.02, snow: 0.12 });
  for (let k = 1; k <= n; k++) for (const i of [0, 1]) {
    const quad = [rows[k - 1][i], rows[k][i], rows[k][i + 1], rows[k - 1][i + 1]];
    b.face(dot(cross(sub(quad[1], quad[0]), sub(quad[2], quad[0])), place(form, edge(0)[0], lerp(-reach, reach, (k - 0.5) / n)).n) < 0 ? quad.reverse() : quad);
  }
}
/** Un trait peint sur la peau : la bouche, un pli. */
export function seam(b: Builder, form: Form, points: ReadonlyArray<readonly [number, number]>, wide: number, hue: string): void {
  const line = points.map(([at, a]) => place(form, at, a));
  b.use(hue, FLAT);
  for (let k = 1; k < line.length; k++) {
    const [u, v] = [line[k - 1], line[k]];
    const across = unit(cross(u.n, sub(v.p, u.p)));
    const on = ({ p, n }: Spot, s: number): Vec3 => [0, 1, 2].map((i) => p[i] + n[i] * 0.004 + across[i] * s * wide * 0.5) as unknown as Vec3;
    b.face([on(u, 1), on(u, -1), on(v, -1), on(v, 1)]);
  }
}

/** Un ruban peint le long d'une forme, à l'angle `a` : une raie du dos, une rayure. `wide` suit sa longueur, de 0 à 1. */
export function sash(b: Builder, form: Form, a: number, from: number, to: number, wide: (u: number) => number, hue: string, up = 0.0025): void {
  const count = far() ? 3 : 6;
  const rows = Array.from({ length: count + 1 }, (_, k) => {
    const { p, n } = place(form, lerp(from, to, k / count), a);
    const turn = wide(k / count) / 2 / Math.max(0.03, Math.hypot(...sub(p, form.axis === 2 ? [0, form.at(form.last / 2, Math.PI / 2)[1], p[2]] : [0, p[1], p[2]])));
    return [-1, 0, 1].map((s): Vec3 => {
      const q = place(form, lerp(from, to, k / count), a + s * turn).p;
      return [q[0] + n[0] * up, q[1] + n[1] * up, q[2] + n[2] * up];
    });
  });
  b.use(hue, { vary: 0.03, snow: 0.15 });
  for (let k = 1; k <= count; k++) for (const i of [0, 1]) {
    const quad = [rows[k - 1][i], rows[k - 1][i + 1], rows[k][i + 1], rows[k][i]].filter((q, j, all) => Math.hypot(...sub(q, all[(j + 1) % 4])) > 1e-5);
    if (quad.length > 2) b.face(to > from ? quad.reverse() : quad);
  }
}

/** Un bois, une corne, un doigt : un tube souple. `r` et `dye` suivent la longueur, de 0 à 1 ; un rayon nul le ferme. */
export function stem(b: Builder, line: readonly Vec3[], r: (u: number, a: number) => number, dye: string | ((u: number, a: number) => string), { around = 6, steps = 2, finish }: { around?: number; steps?: number; finish?: Finish } = {}): void {
  const n = far() ? 3 : around;
  const count = far() ? Math.max(1, line.length - 2) : (line.length - 1) * steps;
  const rows = line.map((p) => [p[0], p[1], 1, p[2]]);
  const on = (u: number): Vec3 => {
    const [x, y, , z] = flow(rows, u * (line.length - 1));
    return [x, y, z];
  };
  let side: Vec3 = [0, 0, 0];
  const rings = Array.from({ length: count + 1 }, (_, k) => {
    const u = k / count;
    const dir = unit(sub(on(Math.min(1, u + 0.02)), on(Math.max(0, u - 0.02))));
    side = unit(cross(cross(dir, k ? side : Math.abs(dir[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0]), dir));
    const up = cross(dir, side);
    return Array.from({ length: n }, (_, s): Vec3 => {
      const a = (s / n) * TAU;
      return [0, 1, 2].map((i) => on(u)[i] + (side[i] * Math.cos(a) + up[i] * Math.sin(a)) * r(u, a)) as unknown as Vec3;
    });
  });
  loft(b, rings, (_, a, k) => (typeof dye === 'string' ? dye : dye(k / count, a)), { snow: 0.1, ...finish });
}

export interface Mien { out?: number; up?: number; lid: string; ring: string; iris?: string; lash?: boolean; droop?: number; heavy?: number }
/**
 * Un regard doux : un œil bombé, plus chaud vers le bas, deux éclats, un cerne clair et une paupière qui en couvre le
 * haut. `droop` : le coin du dehors descend ; `heavy` : la part couverte.
 */
const softEye = (b: Builder, s: number, r: number, { lid, ring, iris = '#6b3d20', lash = false, droop = 0.1, heavy = 0.22 }: Mien, shut: boolean): void => {
  const still = { vary: 0, snow: 0 };
  const light = far();
  if (!light) barrel(b, [[-r * 0.42, -r * 0.08, r * 1.5, r * 1.56], [r * 0.06, -r * 0.04, r * 1.14, r * 1.28], [r * 0.08, 0, 0, 0]], 9, ring, FLAT);
  if (shut) {
    barrel(b, [[-r * 0.3, 0, r * 1.1, r * 1.2], [r * 0.22, 0, r * 0.8, r * 0.9], [r * 0.36, 0, 0, 0]], 8, lid, FLAT);
    return void b.use(DARK, still).tube([[-r * 1.12, r * 0.05, r * 0.05], [0, -r * 0.42, r * 0.4], [r * 1.12, r * 0.05, r * 0.05]], r * 0.17, 3);
  }
  barrel(b, ([[-r * 0.3, 0, r, r * 1.16], [r * 0.16, 0, r * 0.86, r], [r * 0.36, 0, r * 0.5, r * 0.58], [r * 0.42, 0, 0, 0]] as Hoop[]).filter((_, k) => !light || k % 2), 9, (k, a) => (k > 0.9 && k < 2 && Math.cos(a) < -0.15 ? iris : DARK), still);
  if (light) return;
  dab(b.use('#fffaf0', still), { p: [-s * r * 0.32, r * 0.4, r * 0.4], n: [0, 0, 1] }, r * 0.3, 1.1, 6);
  dab(b.use('#e9cfae', still), { p: [s * r * 0.36, -r * 0.42, r * 0.36], n: [0, 0, 1] }, r * 0.13, 1, 4);
  // La paupière du haut, en visière.
  b.roll(-s * droop, () => {
    const rows = [0, 1, 2].map((k) => Array.from({ length: 7 }, (_, j): Vec3 => {
      const a = lerp(-1.7, 1.7, j / 6);
      const [x, y] = [Math.sin(a) * r, Math.cos(a) * r];
      if (k === 0) return [x * 1.34, y * 1.56, -r * 0.4];
      if (k === 1) return [x * 1.2, y * 1.36, r * 0.14];
      return [x * 1.08, r * lerp(1.18, 0.1, heavy) * Math.cos(a * 0.9), r * (0.2 + 0.34 * Math.cos(a) ** 2 * (0.4 + heavy))];
    }));
    for (const k of [1, 2]) for (let j = 1; j < 7; j++) b.use(k > 1 ? mix(lid, DARK, 0.12) : lid, FLAT).face([rows[k][j - 1], rows[k][j], rows[k - 1][j], rows[k - 1][j - 1]]);
    // Le trait des cils, et chez elle un coin qui rebique.
    for (let j = 1; j < 7; j++) b.use(DARK, still).face([rows[2][j - 1], rows[2][j], ...[rows[2][j], rows[2][j - 1]].map(([x, y, z]): Vec3 => [x, y - r * 0.12, z - r * 0.02])].reverse());
    if (lash) for (const [y, l] of [[0.12, 0.62], [0.42, 0.5]]) {
      const f: Vec3[] = [[s * r * 0.96, r * (y - 0.12), r * 0.3], [s * r * (1.1 + l), r * (y + 0.3), r * 0.12], [s * r * 0.9, r * (y + 0.2), r * 0.34]];
      b.use(DARK, still).face(s > 0 ? f : [...f].reverse()).face(s > 0 ? [...f].reverse() : f);
    }
  });
};
/** Les deux regards, ouvert et fermé, à la même place. */
export const mien = (seed: number, at: Vec3, r: number, o: Mien): Pieces => {
  const pair = (shut: boolean): Draw => (b) => {
    for (const s of SIDES) b.move(s * at[0], at[1], at[2], () => b.turn(s * (o.out ?? 0.95), () => b.pitch(-(o.up ?? 0.2), () => b.move(0, 0, -r * 0.12, () => softEye(b, s, r, o, shut)))));
  };
  return { eyes: part(seed, pair(false), 0), shut: part(seed, pair(true), 0) };
};

/** Une oreille en cornet : le dos arrondi, le creux clair vers l'avant, un duvet au fond. */
export const cup = (long: number, wide: number, coat: string, inside: string, tip = coat, down?: string): Draw => (b) => {
  const line = ([[-0.02, 0.42], [long * 0.2, 0.84], [long * 0.45, 1], [long * 0.7, 0.8], [long * 0.89, 0.4], [long, 0]] as Array<readonly [number, number]>).filter((_, k) => !far() || k === 0 || k === 2 || k === 5);
  const turns = far() ? [-1, 0, 1] : [-1, -0.42, 0.42, 1];
  const shell = (deep: number): Vec3[][] => line.map(([y, w]) => turns.map((u): Vec3 => [Math.sin(u * 1.35) * 0.51 * wide * w, y, (0.12 - Math.max(0, Math.cos(u * 1.35) - 0.22) * deep) * wide * w - y * y * 0.35]));
  const [back, front] = [shell(0.62), shell(0.34)];
  for (let k = 1; k < line.length; k++) for (let j = 1; j < turns.length; j++) {
    const u = k / (line.length - 1);
    const quad = (r: Vec3[][]): Vec3[] => [r[k - 1][j - 1], r[k - 1][j], r[k][j], r[k][j - 1]].filter((q, i, all) => Math.hypot(...sub(q, all[(i + 1) % 4])) > 1e-5);
    b.use(u > 0.7 ? tip : coat, { vary: 0.03, snow: 0.1 }).face(quad(back).reverse());
    const heart = turns.length === 4 && j === 2;
    b.use(u > 0.85 ? mix(inside, tip, 0.55) : heart ? mix(inside, '#8a4a3c', 0.22) : inside, FLAT).face(quad(front));
  }
  if (down && !far()) for (const x of [-0.22, 0.2]) lock(b, { p: [x * wide, long * 0.08, 0.02 * wide], n: [0, 0, 1] }, [-x * 0.6, 1, 0.1], long * 0.52, wide * 0.3, down, 0.1);
};

/** Un sabot fendu : deux onglons en amande sous un paturon de poil ; `spurs` : les ergots. */
export const cloven = (h: number, w: number, hue: string, cuff: string, spurs = true): Draw => (b) => {
  const horny = { vary: 0.05, snow: 0 };
  limb(b, [[h * 0.3, 0, w * 0.72, w * 0.8], [-h * 0.22, w * 0.12, w * 0.88, w * 0.98], [-h * 0.52, w * 0.3, w * 1.02, w * 1.08]], 7, cuff);
  if (far()) return void b.use(hue, horny).move(0, -h, w * 0.3, () => b.box(w * 2.1, h * 0.62, w * 2.5, { taper: 0.78 }));
  for (const s of SIDES) {
    const sole = ([[0.07, 1.42], [0.62, 1.2], [1.1, 0.3], [0.86, -0.72], [0.08, -0.7]] as const).map(([x, z]): Vec3 => [s * x * w, -h, z * w]);
    const crown = sole.map(([x, , z]): Vec3 => [s * w * 0.1 + (x - s * w * 0.1) * 0.8, -h * 0.42, z * 0.68 + w * 0.06]);
    loft(b, [sole, crown], () => hue, horny);
    b.use(mix(hue, '#000000', 0.25), horny).face(s > 0 ? sole : [...sole].reverse()).use(hue, horny).face(s > 0 ? [...crown].reverse() : crown);
    if (spurs) {
      const [top, tip, l, r]: Vec3[] = [[s * w * 0.4, h * 0.08, -w * 0.78], [s * w * 0.42, -h * 0.34, -w * 1.02], [s * w * 0.4 - w * 0.2, -h * 0.24, -w * 0.7], [s * w * 0.4 + w * 0.2, -h * 0.24, -w * 0.7]];
      b.use(hue, horny).face([top, r, tip]).face([top, tip, l]).face([l, tip, r]);
    }
  }
};

/** La robe d'un membre : le haut comme le tronc, puis la chaussette ; `cuff`, au-dessus du sabot. */
export interface Shanks extends Omit<Limbs, 'small'> { knee?: string }
/** Les quatre membres, musclés : cuisse en goutte, corde du jarret, genou, canon sec et boulet. */
export function shanks(seed: number, { hind, fore, thick: [t, k, c], coat, sock, cuff = sock, knee = sock }: Shanks, foot: Draw): Pieces {
  const upper = (l: number, g: number, back: number): Draw => (b) => {
    const w = t * g;
    const form = stalk([
      [l * 0.4, l * 0.05, 0, 0], [l * 0.24, l * 0.06, w * 0.82, w * 1.2], [-l * 0.08, l * 0.045, w * 1.02, w * 1.5], [-l * 0.38, l * 0.015, lerp(k, w, 0.72), lerp(k, w, 0.8) * 1.24],
      [-l * 0.66, -l * 0.01 * back, lerp(k, w, 0.26), lerp(k, w, 0.28) * 1.2], [-l * 0.9, -l * 0.012 * back, k * 0.94, k * 1.12], [-l * 1.02, 0, k * 0.96, k * 1.1],
    ], [[-l * 0.28, back > 0 ? 2.7 : 0.5, l * 0.24, 0.8, w * 0.16]]);
    cover(b, form, (p) => ramp([[-0.98, knee], [-0.84, mix(knee, coat, 0.35)], [-0.5, coat]], p[1] / l), { sides: 9, steps: 1.34 });
  };
  const lower = (l: number, back: number): Draw => (b) => {
    const form = stalk([
      [k * 1.05, 0, 0, 0], [k * 0.4, 0, k * 0.98, k * 1.1], [-k * 0.6, 0, k * 0.92, k * 1.06], [-l * 0.34, 0, c, c * 1.18],
      [-l * 0.66, 0, c * 0.95, c * 1.14], [-l * 0.9, 0, c * 1.14, c * 1.3], [-l * 1.02, c * 0.1, c * 1.06, c * 1.14],
    ], [[k * 0.2, back > 0 ? Math.PI : 0, k * 1.1, 0.7, k * (back > 0 ? 0.42 : 0.22)]]);
    cover(b, form, (p) => ramp([[-0.92, cuff], [-0.78, sock], [-0.2, sock], [0.02, knee]], p[1] / l), { sides: 8, steps: 1 });
  };
  return {
    hindleg: plush(seed, upper(hind[0], 1, 1), 0.35, 300),
    hindshin: plush(seed + 1, lower(hind[1], 1), 0.35, 300),
    hindfoot: part(seed + 2, foot),
    foreleg: plush(seed + 3, upper(fore[0], 0.82, -1), 0.35, 300),
    foreshin: plush(seed + 4, lower(fore[1], -1), 0.35, 300),
    forefoot: part(seed + 5, foot),
  };
}
