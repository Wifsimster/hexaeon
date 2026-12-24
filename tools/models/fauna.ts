import { cross, dot, lerp, sub, unit, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, type MeshData, type Stuff } from './lib/engine/mesh.ts';

/**
 * La faune : chaque bête est en pièces, chacune modelée autour de son articulation, que `beasts.rs` assemble pour chaque
 * image d'un mouvement. L'avant est vers +z. Le dernier chiffre du nom est l'allure : mâle, femelle, petit, ou trois
 * livrées. Tout est à la taille de l'adulte ; `beasts.rs` rapetisse les autres.
 */

type Draw = (b: Builder) => void;
type Pieces = Record<string, () => MeshData>;
type Finish = Omit<Stuff, 'color'>;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const FLAT: Finish = { vary: 0.02, snow: 0 };

/** Vrai pendant que l'on fabrique la version vue de loin : les boîtes y perdent leurs arêtes douces. */
const far = (): boolean => new Builder().box(1, 1, 1).build(0).idx.length === 36;

// ------------------------------------------------------- les façons

/** Adoucit les faces voisines sans mêler leurs couleurs : une forme ronde, peinte à facettes. */
function soften(m: MeshData): MeshData {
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
const part = (seed: number, draw: Draw, ao = 0.35) => (): MeshData => {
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
type Paint = string | ((k: number, a: number) => string);

/** Tend une peau à facettes sur des anneaux de points. */
function hull(b: Builder, rows: ReadonlyArray<readonly Vec3[]>, paint: Paint, finish: Finish = {}): void {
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
const thin = (n: number): number => (far() ? Math.max(Math.min(4, n - 1), Math.round(n * 0.55)) : n);

/** Un anneau dressé, pour ce qui s'allonge de l'arrière vers l'avant : où, demi-largeur, hauteur au-dessus et au-dessous. */
type Hoop = readonly [z: number, y: number, wide: number, up: number, down?: number];
const barrel = (b: Builder, hoops: readonly Hoop[], sides: number, paint: Paint, finish?: Finish): void =>
  hull(b, hoops.map(([z, y, wide, up, down = up]) => Array.from({ length: thin(sides) }, (_, s): Vec3 => {
    const a = (s / thin(sides)) * TAU;
    return [Math.sin(a) * wide, y + Math.cos(a) * (Math.cos(a) > 0 ? up : down), z];
  })), paint, finish);
/** Un anneau couché, pour ce qui monte ou qui pend : hauteur, avancée, demi-largeur, demi-profondeur. */
type Band = readonly [y: number, z: number, wide: number, deep: number];
const limb = (b: Builder, bands: readonly Band[], sides: number, paint: Paint, finish?: Finish): void =>
  hull(b, bands.map(([y, z, wide, deep]) => Array.from({ length: thin(sides) }, (_, s): Vec3 => {
    // À quatre pans, un membre présente une face plutôt qu'une arête.
    const a = ((s + (sides === 4 ? 0.5 : 0)) / thin(sides)) * TAU;
    return [Math.sin(a) * wide, y, z + Math.cos(a) * deep];
  })), paint, finish);

/** Un point de la peau d'un tronc, et vers où il regarde. */
interface Spot { p: Vec3; n: Vec3 }
function spot(hoops: readonly Hoop[], z: number, a: number): Spot {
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
function dab(b: Builder, { p, n }: Spot, r: number, long = 1, sides = 5): void {
  const v = unit(cross(cross(n, Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]), n));
  const u = cross(v, n);
  const ring = Array.from({ length: sides }, (_, k) => {
    const [x, y] = [Math.cos((k / sides) * TAU) * r, Math.sin((k / sides) * TAU) * r * long];
    return [0, 1, 2].map((i) => p[i] + n[i] * 0.004 + u[i] * x + v[i] * y) as unknown as Vec3;
  });
  b.face(dot(cross(sub(ring[1], ring[0]), sub(ring[2], ring[0])), n) < 0 ? ring.reverse() : ring);
}
/** Une raie peinte tout le long de l'échine. */
function stripe(b: Builder, hoops: readonly Hoop[], wide: number, hue: string): void {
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
const dabs = (b: Builder, hoops: readonly Hoop[], where: ReadonlyArray<readonly [number, number]>, r: number, hue: string): void => {
  b.use(hue, FLAT);
  for (const [z, a] of where) for (const s of SIDES) if (!far() || a < 0.7) dab(b, spot(hoops, z, s * a), r);
};

const DARK = '#2b1c17';
interface Look { small?: boolean; out?: number; up?: number; hue?: string; glow?: 0 | 2; shut?: boolean; ring?: string }
/** Deux grands yeux sombres et leur éclat, dans un cerne clair, un peu levés : on les voit d'en haut. Fermés, il n'en reste qu'un trait. */
function eyes(b: Builder, at: Vec3, r: number, { out = 0.9, up = 0.22, hue = DARK, glow = 0, shut = false, ring, small = false }: Look = {}): void {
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
const gaze = (seed: number, at: Vec3, r: number, o: Look = {}): Pieces => ({
  eyes: part(seed, (b) => eyes(b, at, r, o), 0),
  shut: part(seed, (b) => eyes(b, at, r, { ...o, hue: DARK, glow: 0, shut: true }), 0),
});

/** Une oreille en feuille, debout, le creux vers l'avant. */
const ear = (long: number, wide: number, coat: string, inside: string, tip = coat): Draw => (b) => {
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
const tongue = (w: number, long: number, hue = '#e8808a', finish = FLAT): Draw => (b) =>
  barrel(b, [[-0.02, 0, w * 0.7, w * 0.3], [long * 0.6, -0.004, w, w * 0.34], [long, -0.012, w * 0.35, w * 0.2]], 5, hue, finish);

/** Un sabot fendu, sous la cheville. */
const hoof = (h: number, w: number, hue = '#3a2a24'): Draw => (b) => {
  b.use(hue, { vary: 0.05, snow: 0 });
  if (far()) return void b.move(0, -h, w * 0.25, () => b.box(w * 2, h * 1.1, w * 2.2, { taper: 0.75 }));
  for (const s of SIDES) b.move(s * w * 0.52, -h, w * 0.25, () => b.turn(s * 0.12, () => b.box(w * 0.94, h * 1.1, w * 2.2, { taper: 0.8, taperZ: 0.68, bevel: 0 })));
};
/** Une patte à plat : du talon, sous la cheville, jusqu'aux doigts. */
const paw = (h: number, w: number, long: number, hue: string, toe: string, sides = 6): Draw => (b) => {
  const base = (z: number, k: number, up: number): Hoop => [z, -h, w * k, up, 0.0003];
  barrel(b, [base(-w * 0.7, 0.55, h * 0.9), base(0, 0.95, h * 1.35), base(long * 0.65, 1.05, h * 0.95), base(long, 0.6, h * 0.4)].slice(sides < 6 ? 1 : 0), sides, (k) => (k > (sides < 6 ? 1 : 2) ? toe : hue));
};

/** Un bois ou une corne : un tube qui s'effile. */
const horn = (b: Builder, line: readonly Vec3[], from: number, to: number, hue: string, around = 4): Builder => {
  const path = far() ? line.filter((_, k) => k === 0 || k === line.length - 1 || (line.length > 3 && k === 2)) : line;
  return b.use(hue, { vary: 0.04, snow: 0.1 }).tube(path, path.map((_, k) => lerp(from, to, k / (path.length - 1))), around);
};
const flip = (path: readonly Vec3[], s: number): Vec3[] => path.map(([x, y, z]) => [x * s, y, z]);

/** Des mèches plantées ici et là, couchées dans un sens. */
function tufts(b: Builder, roots: readonly Vec3[], way: (p: Vec3) => Vec3, long: number, wide: number, hues: readonly string[]): void {
  roots.filter((_, k) => !far() || k % 2 === 0).forEach((p, k) => {
    const d = way(p);
    b.use(hues[k % hues.length], { vary: 0.07, snow: 0.2 }).blade(p, d, long * (0.85 + b.random() * 0.3), wide * (far() ? 1.7 : 1), unit([p[0] * 3 + d[0], 0.4, d[2] + 0.2]));
  });
}

/** Les os d'une bête : cuisse, canon et pied, derrière puis devant. `beasts.rs` a les mêmes. */
interface Limbs {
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
function limbs(seed: number, { hind, fore, thick: [t, k, c], coat, sock, cuff = sock, small = false }: Limbs, hindfoot: Draw, forefoot = hindfoot): Pieces {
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
interface Coat { coat: string; back: string; flank: string; belly: string }
const fur = (c: Coat, low = -0.55) => (_: number, a: number): string =>
  Math.cos(a) < low ? c.belly : Math.cos(a) > 0.85 ? c.back : Math.cos(a) < 0.2 ? c.flank : c.coat;

/** Range les trois allures d'une bête : `beast:deer:trunk0`, `1`, `2`. */
const looks = (animal: string, make: (look: number) => Pieces): Pieces =>
  Object.fromEntries([0, 1, 2].flatMap((look) => Object.entries(make(look)).map(([piece, m]) => [`beast:${animal}:${piece}${look}`, m])));

// ------------------------------------------------------- le cerf

const DEER = [
  { coat: '#b4622c', back: '#8e4821', flank: '#c47338', belly: '#f0d6a8', leg: '#7c4322', neck: '#7a3f20' },
  { coat: '#c47a3e', back: '#a86130', flank: '#d08c4e', belly: '#f5e0ba', leg: '#94582f', neck: '#bb7138' },
  { coat: '#cf8443', back: '#b56a31', flank: '#dc9a58', belly: '#fae8c8', leg: '#b06f3c', neck: '#cf8443' },
];
const deer = (look: number): Pieces => {
  const c = DEER[look];
  const [stag, fawn] = [look === 0, look === 2];
  const w = stag ? 1.06 : 0.96;
  const chest: Hoop[] = [[-0.1, 0.0, 0.11 * w, 0.12, 0.12], [0, 0, 0.143 * w, 0.142, 0.15], [0.12, 0.0, 0.162 * w, 0.162, 0.182], [0.22, 0.012, 0.15 * w, 0.165, 0.182], [0.305, 0.03, 0.1 * w, 0.115, 0.14], [0.345, 0.04, 0, 0]];
  const rump: Hoop[] = [[0.08, 0, 0.12 * w, 0.125, 0.115], [0, 0, 0.142 * w, 0.143, 0.145], [-0.12, 0.004, 0.152 * w, 0.153, 0.145], [-0.23, 0, 0.142 * w, 0.15, 0.15], [-0.3, -0.005, 0.085 * w, 0.1, 0.11], [-0.325, -0.01, 0, 0]];
  return {
    trunk: part(5101, (b) => {
      barrel(b, chest, 10, fur(c));
      if (fawn) dabs(b, chest, [[0.03, 0.42], [0.1, 0.8], [0.16, 0.4], [0.2, 0.95], [0.02, 1.1]], 0.019, '#fff1d6');
    }),
    rump: part(5102, (b) => {
      // Le miroir clair des fesses, sous un dos sombre.
      barrel(b, rump, 10, (k, a) => (k > 3.2 ? (Math.cos(a) > 0.9 ? c.back : '#fbe9c9') : fur(c)(k, a)));
      if (fawn) dabs(b, rump, [[-0.05, 0.75], [-0.11, 0.38], [-0.16, 0.95], [-0.2, 0.55]], 0.019, '#fff1d6');
    }),
    neck: part(5103, (b) => {
      const g = stag ? 1.16 : 0.92;
      limb(b, [[-0.08, 0.0, 0.075 * g, 0.095 * g], [0.04, 0.0, 0.084 * g, 0.1 * g], [0.15, 0.002, 0.064 * g, 0.078 * g], [0.26, 0, 0.056, 0.06]], 8, (_, a) => (!stag && Math.cos(a) > 0.8 ? c.belly : c.neck));
      // La fraise du mâle, en mèches longues sous la gorge.
      if (stag) for (const [y, n] of [[0.17, 3], [0.09, 4], [0.0, 5]] as const) {
        const roots = Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * 0.66).map((a): Vec3 => [Math.sin(a) * 0.085, y, Math.cos(a) * 0.1 - 0.008]);
        tufts(b, roots, (p) => [p[0] * 1.5, -1, p[2] * 2.4], 0.115, 0.068, ['#693419', '#83441f', '#5a2c16']);
      }
    }),
    head: part(5104, (b) => {
      const skull: Hoop[] = [[-0.052, 0.03, 0, 0], [-0.03, 0.032, 0.054, 0.052, 0.05], [0.03, 0.034, 0.081, 0.072, 0.066], [0.088, 0.02, 0.069, 0.06, 0.062], [0.145, 0.0, 0.043, 0.038, 0.044], [0.196, -0.008, 0.041, 0.031, 0.037], [0.226, -0.008, 0.018, 0.014, 0.016], [0.228, -0.008, 0, 0]];
      barrel(b, skull, 8, (k, a) => (k > 4 || (Math.cos(a) < -0.6 && k > 1) ? c.belly : Math.cos(a) > 0.8 && k > 2 ? c.back : stag ? c.coat : c.flank));
      b.use('#33221d', FLAT).move(0, 0.006, 0.216, () => b.ball(0.024, 0.017, 0.016, { detail: 0 }));
    }),
    ...gaze(5105, [0.068, 0.044, 0.078], fawn ? 0.024 : 0.021, { out: 0.95, ring: mix(c.belly, c.flank, 0.35) }),
    ear: part(5107, ear(0.13, 0.082, c.coat, '#f3cfae', c.back), 0.2),
    ...(stag && { antlers: part(5108, (b) => {
      const beam: Vec3[] = [[0.032, 0.085, 0.005], [0.072, 0.165, -0.045], [0.14, 0.255, -0.07], [0.172, 0.345, -0.045], [0.15, 0.435, 0.005]];
      const tines: Vec3[][] = [
        [[0.045, 0.12, -0.015], [0.066, 0.145, 0.06], [0.07, 0.2, 0.098]],
        [[0.1, 0.205, -0.06], [0.14, 0.23, 0.01], [0.14, 0.285, 0.05]],
        [[0.165, 0.32, -0.055], [0.215, 0.365, -0.08], [0.225, 0.425, -0.075]],
        [[0.168, 0.36, -0.04], [0.14, 0.4, -0.085], [0.13, 0.45, -0.09]],
      ];
      for (const s of SIDES) {
        horn(b, flip(beam, s), 0.021, 0.005, '#ecd3a0');
        for (const t of tines) horn(b, flip(t, s), 0.014, 0.003, '#f6e6c0', 3);
      }
    }, 0.2) }),
    ...limbs(5110, { hind: [0.25, 0.275, 0.05], fore: [0.23, 0.25, 0.05], thick: [0.075, 0.032, 0.024], coat: c.coat, sock: c.leg, cuff: c.back }, hoof(0.05, 0.03)),
    tail: part(5117, (b) => limb(b, [[0.02, 0, 0.012, 0.012], [-0.03, 0, 0.03, 0.02], [-0.085, 0, 0.024, 0.016], [-0.12, 0, 0, 0]], 6, (_, a) => (Math.cos(a) > 0 ? '#fff0d4' : c.back))),
  };
};

// ------------------------------------------------------- l'aurochs

const AUROCHS = [
  { coat: '#472d23', back: '#573a2b', flank: '#3c251d', belly: '#5e4031', leg: '#2f1e18', lock: '#74492f' },
  { coat: '#8a5133', back: '#6f3f28', flank: '#985f3f', belly: '#c69a72', leg: '#55321f', lock: '#a86f48' },
  { coat: '#d3a878', back: '#ba8c5e', flank: '#dfb88b', belly: '#f5e2c4', leg: '#b08560', lock: '#ecc99e' },
];
const aurochs = (look: number): Pieces => {
  const c = AUROCHS[look];
  const [bull, calf] = [look === 0, look === 2];
  const w = bull ? 1.05 : 0.95;
  const hump = bull ? 1.12 : 0.94;
  const chest: Hoop[] = [[-0.15, 0, 0.19 * w, 0.2, 0.19], [0, 0, 0.236 * w, 0.238, 0.25], [0.16, 0.0, 0.268 * w, 0.29 * hump, 0.3], [0.3, 0.0, 0.248 * w, 0.31 * hump, 0.305], [0.42, 0.02, 0.17 * w, 0.23 * hump, 0.25], [0.48, 0.03, 0, 0]];
  const rump: Hoop[] = [[0.12, 0, 0.2 * w, 0.205, 0.19], [0, 0, 0.235 * w, 0.239, 0.243], [-0.18, 0, 0.246 * w, 0.242, 0.225], [-0.34, -0.004, 0.22 * w, 0.23, 0.215], [-0.44, -0.015, 0.13 * w, 0.155, 0.16], [-0.475, -0.02, 0, 0]];
  return {
    trunk: part(5201, (b) => {
      barrel(b, chest, 10, fur(c, -0.8));
      if (bull && !far()) stripe(b, chest, 0.034, '#c9995f');
    }),
    rump: part(5202, (b) => {
      barrel(b, rump, 10, fur(c, -0.8));
      if (bull && !far()) stripe(b, rump, 0.034, '#c9995f');
    }),
    neck: part(5203, (b) => {
      limb(b, [[-0.14, 0.0, 0.15 * w, 0.2], [0.02, 0.0, 0.165 * w, 0.215], [0.13, 0.0, 0.142 * w, 0.17], [0.23, 0, 0.115, 0.125]], 9, (_, a) => (Math.cos(a) < -0.85 ? c.back : bull ? c.flank : c.coat));
      // Le fanon pend sous la gorge.
      limb(b, [[0.2, 0.09, 0.03, 0.05], [0.08, 0.15, 0.036, 0.095], [-0.05, 0.19, 0.03, 0.1], [-0.14, 0.17, 0.012, 0.03]], 6, c.flank);
    }),
    head: part(5204, (b) => {
      const skull: Hoop[] = [[-0.075, 0.02, 0, 0], [-0.05, 0.02, 0.088, 0.08, 0.08], [0.04, 0.025, 0.128, 0.105, 0.1], [0.13, 0.0, 0.106, 0.086, 0.094], [0.215, -0.028, 0.08, 0.06, 0.068], [0.285, -0.042, 0.086, 0.056, 0.062], [0.325, -0.045, 0.062, 0.036, 0.042], [0.33, -0.045, 0, 0]];
      barrel(b, skull, 8, (k, a) => (k > 5 ? '#33231f' : k > 4 ? '#f4e5c6' : Math.cos(a) > 0.8 && k > 1 ? (bull ? c.coat : c.lock) : c.coat));
      if (!far()) for (const s of SIDES) b.use('#100b0a', FLAT).move(s * 0.034, -0.038, 0.33, () => b.box(0.018, 0.02, 0.006, { middle: true, bevel: 0 }));
      // Le toupet frisé entre les cornes.
      const top = Array.from({ length: 9 }, (_, k): Vec3 => [((k % 3) - 1) * 0.05, 0.128 - Math.floor(k / 3) * 0.012, -0.02 + Math.floor(k / 3) * 0.04]);
      tufts(b, top, (p) => [p[0] * 6, 0.1, 1], calf ? 0.06 : 0.09, 0.06, [c.lock, mix(c.lock, c.leg, 0.35)]);
    }),
    ...gaze(5205, [0.108, 0.04, 0.095], calf ? 0.03 : 0.025, { out: 1.0, ring: mix(c.belly, c.flank, 0.3) }),
    ear: part(5207, ear(0.15, 0.1, c.coat, '#e7b892', c.leg), 0.2),
    ...(!calf && { horns: part(5208, (b) => {
      // La lyre : dehors, en avant, puis vers le ciel. La vache a la même, plus fine et plus serrée.
      const line: Vec3[] = bull
        ? [[0.08, 0.1, 0.0], [0.185, 0.14, -0.005], [0.275, 0.19, 0.05], [0.305, 0.275, 0.14], [0.265, 0.38, 0.185]]
        : [[0.08, 0.1, 0.0], [0.155, 0.135, 0.0], [0.21, 0.17, 0.045], [0.225, 0.24, 0.1], [0.195, 0.32, 0.125]];
      const g = bull ? 1 : 0.72;
      for (const s of SIDES) {
        const path = flip(line, s);
        b.use('#efe0bc', { vary: 0.02, snow: 0.1 }).tube(path.slice(0, 4), [0.042, 0.036, 0.03, 0.021].map((r) => r * g), 6);
        b.use('#3b2a26', { vary: 0.02, snow: 0.1 }).tube(path.slice(3), [0.0215 * g, 0.003], 6);
      }
    }, 0.2) }),
    ...limbs(5210, { hind: [0.33, 0.33, 0.075], fore: [0.29, 0.29, 0.075], thick: [0.128, 0.06, 0.046], coat: c.coat, sock: c.leg, cuff: bull ? '#e8d3ab' : c.leg }, hoof(0.075, 0.052)),
    tail: part(5217, (b) => {
      limb(b, [[0.03, 0, 0.024, 0.024], [-0.12, 0, 0.018, 0.018], [-0.32, 0, 0.012, 0.012]], 5, c.coat);
      limb(b, [[-0.29, 0, 0.012, 0.012], [-0.35, 0, 0.034, 0.03], [-0.46, 0, 0, 0]], 5, c.leg);
    }),
  };
};

// ------------------------------------------------------- le sanglier

const BOAR = [
  { coat: '#6a4a38', back: '#33231d', flank: '#7f5b45', belly: '#94705a', leg: '#3d2a23', tips: '#a5805e' },
  { coat: '#92694a', back: '#6b4932', flank: '#a27a58', belly: '#bf9a76', leg: '#5c402f', tips: '#c4a07a' },
  { coat: '#b9743c', back: '#8a4f28', flank: '#c98a50', belly: '#efcf9c', leg: '#8a5a36', tips: '#f2d8a2' },
];
const boar = (look: number): Pieces => {
  const c = BOAR[look];
  const [male, piglet] = [look === 0, look === 2];
  const w = male ? 1.05 : 0.96;
  const chest: Hoop[] = [[-0.1, 0, 0.125 * w, 0.135, 0.125], [0, 0, 0.154 * w, 0.163, 0.153], [0.1, 0.0, 0.175 * w, 0.198, 0.168], [0.2, 0.0, 0.165 * w, 0.202, 0.165], [0.285, 0.0, 0.115 * w, 0.15, 0.13], [0.32, 0, 0, 0]];
  const rump: Hoop[] = [[0.08, 0, 0.125 * w, 0.135, 0.12], [0, 0, 0.153 * w, 0.162, 0.15], [-0.1, 0, 0.152 * w, 0.152, 0.142], [-0.19, 0, 0.13 * w, 0.13, 0.13], [-0.255, -0.005, 0.075 * w, 0.08, 0.085], [-0.275, -0.005, 0, 0]];
  // Le marcassin est rayé dans le sens de la longueur.
  const coat = (k: number, a: number): string => (!piglet || Math.cos(a) < -0.6 ? fur(c)(k, a) : Math.round((a / TAU) * thin(12) - 0.5) % 2 ? '#f6dfae' : c.back);
  const mane = (b: Builder, hoops: readonly Hoop[], zs: readonly number[]): void => {
    if (piglet) return;
    for (const z of zs) {
      const y = spot(hoops, z, 0).p[1] - 0.012;
      tufts(b, [[-0.02, y, z], [0.02, y, z - 0.015], [0, y, z - 0.03]], (q) => [q[0] * 12, 1, -0.75], male ? 0.105 : 0.06, 0.05, male ? ['#2a1c18', c.back, c.tips] : [c.back, c.coat, c.tips]);
    }
  };
  return {
    trunk: part(5301, (b) => {
      barrel(b, chest, piglet ? 12 : 10, coat);
      mane(b, chest, [0.02, 0.08, 0.14, 0.2, 0.26]);
    }),
    rump: part(5302, (b) => {
      barrel(b, rump, piglet ? 12 : 10, coat);
      mane(b, rump, [-0.05, -0.12]);
    }),
    neck: part(5303, (b) => limb(b, [[-0.08, 0, 0.13 * w, 0.15], [0.0, 0, 0.135 * w, 0.148], [0.09, 0, 0.105, 0.108]], 9, (_, a) => (Math.cos(a) < -0.8 ? c.back : c.coat))),
    head: part(5304, (b) => {
      const skull: Hoop[] = [[-0.06, 0.02, 0, 0], [-0.035, 0.022, 0.092, 0.092, 0.082], [0.04, 0.02, 0.113, 0.1, 0.094], [0.115, -0.012, 0.086, 0.07, 0.078], [0.195, -0.035, 0.055, 0.043, 0.05], [0.262, -0.043, 0.047, 0.037, 0.04]];
      barrel(b, skull, 8, (k, a) => (k > 3.6 ? mix(c.flank, '#e0a386', 0.45) : k > 2 && Math.cos(a) < 0.5 ? c.tips : Math.cos(a) > 0.8 ? c.back : c.coat));
      // Le boutoir, plat et rose.
      barrel(b, [[0.255, -0.043, 0.052, 0.042, 0.044], [0.29, -0.043, 0.058, 0.048, 0.048], [0.296, -0.043, 0, 0]], 8, '#d99680', FLAT);
      if (!far()) for (const s of SIDES) b.use('#5a332b', FLAT).move(s * 0.02, -0.043, 0.294, () => b.box(0.014, 0.024, 0.006, { middle: true, bevel: 0 }));
      if (male) for (const s of SIDES) horn(b, flip([[0.04, -0.075, 0.18], [0.088, -0.072, 0.205], [0.1, 0.012, 0.2]], s), 0.021, 0.004, '#fff3d8');
      if (!piglet) tufts(b, [[0, 0.115, 0.01], [-0.025, 0.112, 0.03], [0.025, 0.112, 0.03]], (q) => [q[0] * 10, 1, -0.5], male ? 0.09 : 0.05, 0.05, [c.back, c.tips]);
      else barrel(b, [[-0.02, 0.105, 0.012, 0.012], [0.06, 0.112, 0.022, 0.01], [0.13, 0.05, 0.012, 0.01]], 4, '#f6dfae');
    }),
    ...gaze(5305, [0.09, 0.05, 0.085], piglet ? 0.024 : 0.019, { out: 0.8, ring: mix(c.tips, c.flank, 0.4) }),
    ear: part(5307, ear(0.11, 0.085, c.coat, '#d79a82', c.back), 0.2),
    ...limbs(5310, { hind: [0.165, 0.165, 0.04], fore: [0.15, 0.15, 0.04], thick: [0.078, 0.036, 0.028], coat: c.flank, sock: c.leg }, hoof(0.04, 0.03)),
    tail: part(5317, (b) => {
      limb(b, [[0.02, 0, 0.014, 0.014], [-0.09, 0, 0.008, 0.008]], 4, c.coat);
      limb(b, [[-0.08, 0, 0.008, 0.008], [-0.11, 0, 0.018, 0.016], [-0.16, 0, 0, 0]], 4, c.back);
    }),
  };
};

// ------------------------------------------------------- l'élan

const MOOSE = [
  { coat: '#4d382d', back: '#38271f', flank: '#5b4436', belly: '#7d6350', leg: '#d8c6a6', nose: '#97795f' },
  { coat: '#6e5443', back: '#564033', flank: '#7e6250', belly: '#a08670', leg: '#e2d2b2', nose: '#b0927a' },
  { coat: '#a3724c', back: '#875b3c', flank: '#b2825b', belly: '#d4ae88', leg: '#eedfc0', nose: '#cfa886' },
];
/** La palme, une pelle creuse, et les doigts qui en partent : vers le dehors, vers le haut, vers l'avant. */
const PALM = [[0.12, 0.02, 0.02], [0.23, 0.0, 0.07], [0.35, 0.07, 0.075], [0.4, 0.18, 0.03], [0.36, 0.28, -0.03], [0.26, 0.28, -0.05], [0.16, 0.17, -0.02]] as const;
const FINGERS = [[0.21, 0.01, 0.06, 0.24, 0.0, 0.19], [0.31, 0.04, 0.07, 0.38, 0.06, 0.17], [0.38, 0.165, 0.035, 0.485, 0.23, 0.07], [0.33, 0.27, -0.035, 0.38, 0.38, -0.05], [0.24, 0.26, -0.05, 0.23, 0.36, -0.08]] as const;
const moose = (look: number): Pieces => {
  const c = MOOSE[look];
  const [bull, calf] = [look === 0, look === 2];
  const w = bull ? 1.05 : 0.97;
  const chest: Hoop[] = [[-0.13, 0, 0.165 * w, 0.18, 0.17], [0, 0, 0.202 * w, 0.213, 0.22], [0.13, 0, 0.226 * w, 0.27, 0.25], [0.245, 0.0, 0.214 * w, 0.305, 0.25], [0.35, 0.03, 0.145 * w, 0.215, 0.21], [0.4, 0.04, 0, 0]];
  const rump: Hoop[] = [[0.1, 0, 0.17 * w, 0.18, 0.17], [0, 0, 0.201 * w, 0.214, 0.216], [-0.14, 0, 0.208 * w, 0.2, 0.2], [-0.27, -0.01, 0.185 * w, 0.19, 0.19], [-0.355, -0.02, 0.11 * w, 0.125, 0.14], [-0.385, -0.025, 0, 0]];
  return {
    trunk: part(5401, (b) => barrel(b, chest, 9, fur(c))),
    rump: part(5402, (b) => barrel(b, rump, 9, fur(c))),
    neck: part(5403, (b) => {
      limb(b, [[-0.12, 0, 0.12 * w, 0.17], [0.02, 0, 0.128 * w, 0.17], [0.13, 0, 0.105, 0.132], [0.23, 0, 0.086, 0.096]], 8, (_, a) => (Math.cos(a) < -0.8 ? c.back : c.coat));
      if (!calf) tufts(b, [[-0.03, 0.08, -0.12], [0.03, 0.04, -0.14], [0, 0.0, -0.16], [-0.03, -0.05, -0.16], [0.03, -0.09, -0.155]], (p) => [p[0] * 4, 0.35, -1], 0.09, 0.075, [c.back, '#c39a6c']);
    }),
    head: part(5404, (b) => {
      // Un long nez busqué, plus gros au bout qu'au milieu.
      const skull: Hoop[] = [[-0.06, 0.02, 0, 0], [-0.04, 0.02, 0.076, 0.072, 0.07], [0.035, 0.022, 0.102, 0.086, 0.08], [0.125, 0.002, 0.08, 0.066, 0.072], [0.215, -0.016, 0.066, 0.06, 0.06], [0.295, -0.03, 0.08, 0.072, 0.07], [0.36, -0.05, 0.074, 0.056, 0.062], [0.39, -0.065, 0.036, 0.022, 0.03], [0.394, -0.065, 0, 0]];
      barrel(b, skull, 8, (k, a) => (k > 5.6 ? '#d8b68c' : k > 4 ? c.nose : Math.cos(a) > 0.8 ? c.back : c.coat));
      if (!far()) for (const s of SIDES) b.use('#2c1d18', FLAT).move(s * 0.05, -0.03, 0.365, () => b.turn(s * 0.7, () => b.box(0.016, 0.03, 0.01, { middle: true, bevel: 0 })));
      // La cloche qui pend sous la gorge.
      if (!calf) limb(b, [[-0.05, 0.05, 0.034, 0.04], [-0.12, 0.05, 0.03, 0.034], [-0.22, 0.045, 0, 0]], 5, c.back);
    }),
    ...gaze(5405, [0.087, 0.046, 0.08], calf ? 0.027 : 0.022, { out: 1.0, ring: c.nose }),
    ear: part(5407, ear(0.17, 0.1, c.coat, '#e3bd95', c.back), 0.2),
    ...(bull && { antlers: part(5408, (b) => {
      for (const s of SIDES) {
        const at = (u: number, v: number, z = 0): Vec3 => [s * (0.05 + u * 0.93), 0.09 + v, -0.03 + z - u * 0.16];
        horn(b, [at(0, -0.01), at(0.07, 0.015), at(0.14, 0.05)], 0.03, 0.026, '#c79f6c', 5);
        const mid = at(0.26, 0.14, -0.045);
        PALM.forEach((p, k) => {
          const tri = [mid, at(...p), at(...PALM[(k + 1) % PALM.length])];
          b.use(k % 2 ? '#f2d6a2' : '#e8c88f', { vary: 0.03, snow: 0.3 }).face(s > 0 ? tri : [...tri].reverse());
          const under = tri.map(([x, y, z]): Vec3 => [x, y - 0.014, z - 0.014]);
          b.use('#d9b47c', { vary: 0.03, snow: 0.1 }).face(s > 0 ? under.reverse() : under);
        });
        for (const [u, v, z, u1, v1, z1] of FINGERS) horn(b, [at(u, v, z), at(lerp(u, u1, 0.6), lerp(v, v1, 0.5), lerp(z, z1, 0.6)), at(u1, v1, z1)], 0.021, 0.004, '#f2dcae', 3);
      }
    }, 0.2) }),
    ...limbs(5410, { hind: [0.41, 0.44, 0.07], fore: [0.39, 0.41, 0.07], thick: [0.105, 0.048, 0.036], coat: c.coat, sock: c.leg, cuff: mix(c.leg, c.coat, 0.25) }, hoof(0.07, 0.044)),
    tail: part(5417, (b) => limb(b, [[0.02, 0, 0.02, 0.02], [-0.04, 0, 0.032, 0.026], [-0.1, 0, 0, 0]], 5, c.back)),
  };
};

// ------------------------------------------------------- le bouquetin et la chèvre

interface Caprine extends Coat { leg: string; face: string; patch?: string; horn: string; ridge: string }
const IBEX: Caprine[] = [
  { coat: '#a07a54', back: '#6b4c35', flank: '#b48f68', belly: '#f4e6ca', leg: '#54392a', face: '#8a6546', horn: '#6f5a46', ridge: '#a58d6c' },
  { coat: '#b98f63', back: '#8f6846', flank: '#c9a277', belly: '#f6ead2', leg: '#7a573d', face: '#a67d56', horn: '#7a644e', ridge: '#a58d6c' },
  { coat: '#cda274', back: '#a87c52', flank: '#dab488', belly: '#faf0dc', leg: '#94704e', face: '#c0946a', horn: '#7a644e', ridge: '#a58d6c' },
];
/** Les robes de la chèvre de l'enclos, comme celles de `foods.ts`. */
const GOAT: Caprine[] = [
  { coat: '#fffaf0', back: '#f7eedd', flank: '#fffcf5', belly: '#fffaf0', leg: '#e0d0b6', face: '#fffaf0', patch: '#e6d6bb', horn: '#6a5444', ridge: '#8a7058' },
  { coat: '#c07a44', back: '#a86535', flank: '#cc8a54', belly: '#fbeedb', leg: '#8f562f', face: '#c07a44', patch: '#fbeedb', horn: '#d9c79c', ridge: '#efe0b8' },
  { coat: '#6a554b', back: '#54433b', flank: '#776158', belly: '#f3e8d6', leg: '#f3e8d6', face: '#6a554b', patch: '#f3e8d6', horn: '#d9c8a0', ridge: '#efe0b8' },
];
/** `tame` : la chèvre a un collier à la couleur du joueur, des taches et l'oreille basse. */
const caprine = (c: Caprine, look: number, tame: boolean, seed: number): Pieces => {
  const [buck, kid] = [look === 0, look === 2];
  const w = buck && !tame ? 1.06 : 0.96;
  const chest: Hoop[] = [[-0.08, 0, 0.108 * w, 0.115, 0.11], [0, 0, 0.133 * w, 0.135, 0.136], [0.1, 0, 0.152 * w, 0.158, 0.162], [0.185, 0.01, 0.138 * w, 0.156, 0.158], [0.255, 0.025, 0.09 * w, 0.108, 0.125], [0.29, 0.03, 0, 0]];
  const rump: Hoop[] = [[0.07, 0, 0.11 * w, 0.116, 0.108], [0, 0, 0.132 * w, 0.136, 0.133], [-0.1, 0.004, 0.141 * w, 0.147, 0.135], [-0.185, 0, 0.128 * w, 0.138, 0.136], [-0.245, -0.005, 0.075 * w, 0.09, 0.1], [-0.268, -0.01, 0, 0]];
  const coat = (from: number) => (k: number, a: number): string => (c.patch && k > from && Math.cos(a) > -0.6 ? c.patch : fur(c)(k, a));
  return {
    trunk: part(seed + 1, (b) => {
      barrel(b, chest, 9, coat(buck ? 9 : 2.8));
      // Le poil long des flancs.
      if (tame && !kid) for (const s of SIDES) tufts(b, [0.0, 0.055, 0.11].map((z): Vec3 => [s * 0.142, -0.05, z]), () => [s * -0.12, -1, 0], 0.1, 0.075, [c.coat, c.flank]);
    }),
    rump: part(seed + 2, (b) => barrel(b, rump, 9, coat(1.8))),
    neck: part(seed + 3, (b) => {
      const g = buck ? 1.1 : 0.92;
      limb(b, [[-0.07, 0, 0.07 * g, 0.092 * g], [0.03, 0, 0.078 * g, 0.095 * g], [0.11, 0, 0.062 * g, 0.074 * g], [0.18, 0, 0.052, 0.056]], 8, (_, a) => (!tame && Math.cos(a) > 0.8 ? c.belly : (!buck && c.patch) || c.coat));
      if (tame) b.use('#ffffff', { tint: 1, vary: 0, snow: 0 }).move(0, 0.1, 0, () => b.size(1, 1, 1.15, () => b.lathe([[0.075 * g, 0], [0.074 * g, 0.03], [0.058 * g, 0.036]], 8)));
      if (tame && !far()) b.use('#f3c26a', FLAT).move(0, 0.098, 0.086 * g, () => limb(b, [[0.02, 0, 0, 0], [-0.008, 0, 0.018, 0.018], [-0.022, 0, 0, 0]], 5, '#f3c26a', FLAT));
    }),
    head: part(seed + 4, (b) => {
      const skull: Hoop[] = [[-0.046, 0.026, 0, 0], [-0.026, 0.028, 0.05, 0.049, 0.047], [0.026, 0.03, 0.072, 0.064, 0.06], [0.078, 0.015, 0.06, 0.052, 0.057], [0.128, -0.006, 0.04, 0.034, 0.041], [0.168, -0.016, 0.036, 0.026, 0.032], [0.188, -0.018, 0.016, 0.012, 0.014], [0.19, -0.018, 0, 0]];
      const muzzle = tame && buck ? mix(c.coat, '#e8b79a', 0.35) : c.belly;
      barrel(b, skull, 8, (k, a) => (k > 4 ? muzzle : c.patch && Math.cos(a) > 0.5 && k > 1 ? c.patch : Math.cos(a) < -0.6 && k > 1 ? c.belly : c.face));
      b.use('#4a332c', FLAT).move(0, -0.008, 0.18, () => b.ball(0.018, 0.012, 0.012, { detail: 0 }));
      // La barbiche.
      if (!kid) tufts(b, [[-0.012, -0.045, 0.12], [0.012, -0.045, 0.12], [0, -0.045, 0.105]], () => [0, -1, -0.3], buck ? 0.13 : 0.075, 0.05, tame ? ['#fff3da', c.belly] : [c.leg, c.back]);
    }),
    ...gaze(seed + 5, [0.061, 0.038, 0.07], kid ? 0.022 : 0.019, { out: 0.95, ring: mix(c.belly, c.flank, 0.35) }),
    ...(!tame && { tongue: part(seed + 9, tongue(0.018, 0.075), 0) }),
    ear: part(seed + 7, ear(tame ? 0.125 : 0.1, 0.062, c.patch ?? c.coat, '#f0c4a8', c.back), 0.2),
    ...(!kid && { horns: part(seed + 8, (b) => {
      // De grands cimeterres, cerclés d'anneaux.
      const [reach, r, n] = tame ? [buck ? 0.62 : 0.48, buck ? 0.024 : 0.018, 5] : [buck ? 1 : 0.42, buck ? 0.034 : 0.018, buck ? 8 : 5];
      const at = (t: number): Vec3 => [0.026 + 0.05 * t * (tame ? 1.3 : 0.8) * reach, 0.075 + Math.sin(t) * 0.24 * reach, 0.005 - (1 - Math.cos(t)) * 0.19 * reach];
      const end = 2.5 * (0.55 + reach * 0.45);
      const path = (far() ? [0, 0.33, 0.67, 1] : [0, 0.2, 0.4, 0.6, 0.8, 1]).map((f) => at(f * end));
      const thick = (f: number): number => lerp(r, 0.006, f ** 1.3);
      for (const s of SIDES) {
        b.use(c.horn, { vary: 0.02, snow: 0.1 }).tube(flip(path, s), path.map((_, k) => thick(k / (path.length - 1))), 5);
        if (!far()) for (let k = 1; k < n - 1; k++) b.use(c.ridge, { vary: 0.03, snow: 0.1 }).tube(flip([-0.014, 0.014].map((d) => at((k / n + d) * end)), s), thick(k / n) * 1.2, 5);
      }
    }, 0.2) }),
    ...limbs(seed + 10, { hind: [0.2, 0.21, 0.042], fore: [0.185, 0.195, 0.042], thick: [0.068, 0.032, 0.024], coat: c.coat, sock: c.leg, cuff: tame ? c.leg : c.belly }, hoof(0.042, 0.029, tame ? '#4a3a30' : '#2f231e')),
    tail: part(seed + 17, (b) => limb(b, [[0.02, 0, 0.012, 0.012], [-0.03, 0, 0.026, 0.018], [-0.09, 0, 0, 0]], 5, (_, a) => (Math.cos(a) > 0 ? c.belly : (c.patch ?? c.back)))),
  };
};

// ------------------------------------------------------- le lièvre

const HARE = [
  { coat: '#bf8347', back: '#966034', flank: '#d09a5e', belly: '#fbeed6', leg: '#d5a36a', tip: '#2d211d' },
  { coat: '#b39a7e', back: '#8c745b', flank: '#c5ae92', belly: '#fdf4e4', leg: '#cdb799', tip: '#3a2c26' },
  { coat: '#d9a566', back: '#bb8347', flank: '#e6ba7f', belly: '#fff5e2', leg: '#e8c08a', tip: '#5a4034' },
];
const hare = (look: number): Pieces => {
  const c = HARE[look];
  const chest: Hoop[] = [[-0.05, 0, 0.054, 0.058, 0.054], [0, 0, 0.068, 0.071, 0.067], [0.06, 0, 0.071, 0.07, 0.072], [0.11, 0.004, 0.055, 0.058, 0.062], [0.142, 0.01, 0, 0]];
  const rump: Hoop[] = [[0.045, 0, 0.056, 0.062, 0.055], [0, 0, 0.069, 0.074, 0.066], [-0.065, 0.004, 0.084, 0.088, 0.075], [-0.125, 0.0, 0.07, 0.075, 0.068], [-0.165, -0.005, 0, 0]];
  return {
    trunk: part(5701, (b) => barrel(b, chest, 7, fur(c))),
    rump: part(5702, (b) => barrel(b, rump, 7, fur(c))),
    neck: part(5703, (b) => limb(b, [[-0.03, 0, 0.044, 0.048], [0.02, 0, 0.045, 0.047], [0.06, 0, 0.034, 0.036]], 6, (_, a) => (Math.cos(a) > 0.6 ? c.belly : c.coat))),
    head: part(5704, (b) => {
      const skull: Hoop[] = [[-0.046, 0.02, 0, 0], [-0.028, 0.02, 0.041, 0.041, 0.038], [0.015, 0.022, 0.057, 0.053, 0.05], [0.055, 0.012, 0.046, 0.041, 0.043], [0.086, 0.002, 0.029, 0.024, 0.029], [0.1, 0, 0, 0]];
      barrel(b, skull, 7, (k, a) => (Math.cos(a) < -0.35 && k > 1 ? c.belly : Math.cos(a) > 0.8 ? c.back : c.coat));
      barrel(b, [[0.078, 0.014, 0.0135, 0.0125], [0.106, 0.008, 0, 0]], 4, '#6d3f38', FLAT);
      if (!far()) for (const s of SIDES) for (const y of [0.1, -0.35]) b.use('#fffaf0', FLAT).blade([s * 0.02, 0, 0.082], [s, y, 0.1], 0.06, 0.005, [0, 1, 0.4]);
    }),
    ...gaze(5705, [0.0475, 0.03, 0.041], 0.0175, { small: true, out: 1.1, ring: mix(c.belly, c.flank, 0.35) }),
    ear: part(5707, ear(look === 2 ? 0.15 : 0.2, 0.06, c.coat, '#f2c0a4', c.tip), 0.1),
    ...limbs(5710, { hind: [0.1, 0.105, 0.018], fore: [0.062, 0.066, 0.018], thick: [0.05, 0.022, 0.018], coat: c.flank, sock: c.leg, small: true }, paw(0.018, 0.023, 0.085, c.leg, c.belly, 4), paw(0.018, 0.019, 0.035, c.leg, c.belly, 4)),
    tail: part(5717, (b) => {
      b.use('#fffaf0', FLAT).move(0, -0.006, -0.01, () => b.ball(0.038, 0.042, 0.032, { detail: 0 }));
    }),
  };
};

// ------------------------------------------------------- le lézard de braise

/** Cendre claire : sur la lave, un lézard noir ne se voyait pas. */
const LIZARD = [
  { coat: '#85757c', back: '#4b3f4c', flank: '#bda797', belly: '#d9c6b2', leg: '#6f6068', ember: '#ff5410', hot: '#ffa51e' },
  { coat: '#9c8a81', back: '#64555a', flank: '#cdb7a1', belly: '#e0cfba', leg: '#85746f', ember: '#ff6a18', hot: '#ffb430' },
  { coat: '#b8906c', back: '#754f40', flank: '#dab890', belly: '#ecd3b0', leg: '#94765f', ember: '#ff7a1c', hot: '#ffc040' },
];
const GLOW: Finish = { glow: 2, vary: 0.05, snow: 0 };
const lizard = (look: number): Pieces => {
  const c = LIZARD[look];
  const [male, young] = [look === 0, look === 2];
  const chest: Hoop[] = [[-0.12, 0, 0.1, 0.07, 0.065], [0, 0, 0.128, 0.086, 0.078], [0.12, 0, 0.134, 0.092, 0.08], [0.22, 0, 0.115, 0.086, 0.075], [0.3, 0.004, 0.08, 0.066, 0.058], [0.33, 0.005, 0, 0]];
  const rump: Hoop[] = [[0.09, 0, 0.1, 0.07, 0.065], [0, 0, 0.127, 0.085, 0.077], [-0.13, 0, 0.12, 0.082, 0.072], [-0.24, 0, 0.09, 0.07, 0.062], [-0.33, 0, 0.066, 0.056, 0.052]];
  const scales = (k: number, a: number): string => (Math.cos(a) < -0.45 ? c.belly : Math.cos(a) > 0.9 ? c.back : Math.cos(a) < 0.35 ? c.flank : Math.round(k) % 2 ? c.coat : c.leg);
  /** Une écaille dressée, fendue de braise au pied. */
  const spine = (b: Builder, y: number, z: number, h: number): void => {
    const [w, l] = [h * 0.17, h * 0.52];
    const [tip, front, back]: Vec3[] = [[0, y + h, z - l * 0.9], [0, y - 0.006, z + l * 0.6], [0, y - 0.006, z - l * 0.6]];
    for (const s of SIDES) {
      const side: Vec3 = [s * w, y - 0.006, z];
      for (const t of [[front, side, tip], [side, back, tip]]) b.use(young ? c.ember : c.back, { vary: 0.08, snow: 0.1 }).face(s > 0 ? t : [...t].reverse());
      const vent: Vec3[] = [[s * w * 1.5, y + 0.002, z + l * 0.62], [s * w * 2.5, y - 0.003, z], [s * w * 1.5, y + 0.002, z - l * 0.7], [s * w * 0.72, y + h * 0.36, z - l * 0.16]];
      b.use(c.ember, GLOW).face(s > 0 ? vent : [...vent].reverse());
    }
  };
  const crest = (b: Builder, hoops: readonly Hoop[], zs: readonly number[], h: number): void => zs.filter((_, k) => !far() || k % 2 === 0).forEach((z) => spine(b, spot(hoops, z, 0).p[1], z, far() ? h * 1.25 : h));
  /** Les fentes de braise des flancs. */
  const vents = (b: Builder, hoops: readonly Hoop[], zs: readonly number[]): void => {
    b.use(c.ember, GLOW);
    for (const s of SIDES) for (const z of zs) dab(b, spot(hoops, z, s * 1.0), 0.015, 2.2, 4);
  };
  const tail = (seed: number, l: number, r0: number, r1: number, spines: number): (() => MeshData) => part(seed, (b) => {
    const ring = (z: number, r: number): Hoop => [z, 0, r, r * 0.88, r * 0.8];
    barrel(b, [ring(0.03, r0 * 0.8), ring(0, r0), ring(-l * 0.5, (r0 + r1) / 2), ring(-l * 1.04, r1)], 7, (k, a) => (young && Math.round(k) % 2 ? c.ember : scales(k, a)));
    for (let k = 0; k < spines; k += far() ? 2 : 1) spine(b, lerp(r0, r1, (k + 0.5) / spines) * 0.86, -l * ((k + 0.5) / spines), (male ? 0.055 : 0.036) * (r0 / 0.066));
  });
  const high = male ? 0.105 : young ? 0.05 : 0.062;
  const foot: Draw = (b) => {
    if (far()) return void b.use(c.flank).blade([0, -0.016, -0.02], [0, 0, 1], 0.11, 0.08, [0, 1, 0]);
    for (const a of [-0.75, 0, 0.75]) b.turn(a, () => {
      const [l, r, tip, top]: Vec3[] = [[-0.016, -0.017, 0], [0.016, -0.017, 0], [0, -0.017, 0.09], [0, 0.012, 0.012]];
      b.use(c.flank, { vary: 0.05, snow: 0.1 }).face([l, tip, top]).face([r, top, tip]);
      b.use(c.belly, FLAT).face([[-0.007, -0.011, 0.066], [0.007, -0.011, 0.066], [0, -0.013, 0.105]]);
    });
  };
  return {
    trunk: part(5801, (b) => {
      barrel(b, chest, 9, scales);
      crest(b, chest, [0.0, 0.07, 0.14, 0.21, 0.27], high);
      if (!young) vents(b, chest, [0.05, 0.12, 0.19]);
    }),
    rump: part(5802, (b) => {
      barrel(b, rump, 9, scales);
      crest(b, rump, [-0.07, -0.14, -0.21, -0.28], high * 0.9);
      if (!young) vents(b, rump, [-0.05, -0.12, -0.19]);
    }),
    neck: part(5803, (b) => limb(b, [[-0.06, 0, 0.08, 0.062], [0.03, 0, 0.078, 0.06], [0.1, 0, 0.07, 0.054]], 8, (_, a) => (Math.cos(a) > 0.4 ? c.belly : c.coat))),
    head: part(5804, (b) => {
      const skull: Hoop[] = [[-0.05, 0.004, 0, 0], [-0.03, 0.006, 0.082, 0.056, 0.05], [0.045, 0.01, 0.112, 0.066, 0.054], [0.12, 0.0, 0.09, 0.053, 0.044], [0.195, -0.01, 0.06, 0.036, 0.032], [0.242, -0.012, 0.028, 0.018, 0.018], [0.25, -0.012, 0, 0]];
      barrel(b, skull, 8, (k, a) => (Math.cos(a) < -0.5 ? c.belly : Math.cos(a) > 0.8 ? c.back : k < 1.6 ? c.coat : c.flank));
      for (const s of SIDES) {
        // La gueule laisse passer un trait de feu.
        b.use(c.hot, GLOW).tube(flip([[0.108, -0.012, 0.06], [0.088, -0.018, 0.13], [0.05, -0.024, 0.2]], s), [0.004, 0.0075, 0.004], 3);
        if (!young) for (const [x, z, k] of [[0.07, -0.03, 1], [0.098, 0.015, 0.8]] as const) horn(b, flip([[x, 0.03, z], [x + 0.03 * k, 0.055, z - 0.05 * k], [x + 0.035 * k, 0.085, z - 0.1 * k]], s), 0.018 * k, 0.002, c.leg);
      }
    }),
    eyes: part(5805, (b) => eyes(b, [0.077, 0.044, 0.098], 0.021, { out: 0.85, up: 0.35, hue: c.hot, glow: 2 }), 0),
    shut: part(5806, (b) => eyes(b, [0.077, 0.044, 0.098], 0.021, { out: 0.85, up: 0.35, shut: true, ring: c.flank }), 0),
    tongue: part(5809, (b) => {
      tongue(0.012, 0.1, c.hot, GLOW)(b);
      for (const s of SIDES) b.use(c.hot, GLOW).tube([[s * 0.003, -0.01, 0.095], [s * 0.022, -0.012, 0.15]], [0.006, 0.001], 3);
    }, 0),
    ...limbs(5810, { hind: [0.13, 0.135, 0.018], fore: [0.12, 0.125, 0.018], thick: [0.045, 0.03, 0.024], coat: c.coat, sock: c.leg, cuff: c.flank, small: true }, foot),
    tail: tail(5817, 0.21, 0.066, 0.05, 3),
    tailmid: tail(5818, 0.21, 0.05, 0.032, 3),
    tailtip: tail(5819, 0.25, 0.032, 0.004, 2),
  };
};

// ------------------------------------------------------- le phoque et le dauphin

/** Une nageoire en feuille épaisse : elle pend sous son articulation, dans le plan y, z, la pointe en arrière. */
const fin = (long: number, deep: number, thick: number, hue: string, tip = hue): Draw => (b) =>
  limb(b, [[long * 0.08, 0, thick * 0.8, deep * 0.6], [-long * 0.3, -deep * 0.06, thick, deep], [-long * 0.72, -deep * 0.3, thick * 0.7, deep * 0.72], [-long, -deep * 0.62, thick * 0.3, deep * 0.2]], 6, (k) => (k > 2 ? tip : hue));

const SEAL = [
  { coat: '#6f7680', back: '#535b66', flank: '#868c92', belly: '#cfcdc4', spot: '#474e59', nose: '#dcd6ca' },
  { coat: '#a39c90', back: '#867e74', flank: '#b6afa2', belly: '#e9e1d2', spot: '#7a7167', nose: '#f0e8da' },
  { coat: '#fbf3e4', back: '#efe3cd', flank: '#fffaf0', belly: '#fffaf0', spot: '#eadcc2', nose: '#fffaf0' },
];
const seal = (look: number): Pieces => {
  const c = SEAL[look];
  const pup = look === 2;
  const w = pup ? 1.12 : look ? 0.95 : 1.05;
  const chest: Hoop[] = [[-0.12, 0, 0.19 * w, 0.178, 0.165], [0, 0, 0.216 * w, 0.2, 0.18], [0.14, 0.012, 0.214 * w, 0.202, 0.186], [0.27, 0.04, 0.172 * w, 0.17, 0.176], [0.36, 0.07, 0.1 * w, 0.11, 0.12], [0.39, 0.075, 0, 0]];
  const rump: Hoop[] = [[0.1, 0, 0.19 * w, 0.18, 0.165], [0, 0, 0.215 * w, 0.198, 0.178], [-0.17, -0.012, 0.19 * w, 0.165, 0.16], [-0.33, -0.03, 0.132 * w, 0.112, 0.116], [-0.46, -0.045, 0.074, 0.06, 0.064], [-0.5, -0.048, 0, 0]];
  const spots = (b: Builder, hoops: readonly Hoop[], where: ReadonlyArray<readonly [number, number]>): void => {
    if (!pup) dabs(b, hoops, where, 0.024, c.spot);
  };
  return {
    trunk: part(5901, (b) => {
      barrel(b, chest, 10, fur(c));
      spots(b, chest, [[0.03, 0.5], [0.1, 1.05], [0.17, 0.35], [0.22, 0.9], [0.05, 1.5]]);
    }),
    rump: part(5902, (b) => {
      barrel(b, rump, 10, fur(c));
      spots(b, rump, [[-0.05, 0.9], [-0.11, 0.3], [-0.2, 0.75], [-0.26, 1.25], [-0.14, 1.35], [-0.32, 0.4]]);
    }),
    neck: part(5903, (b) => limb(b, [[-0.1, 0, 0.14 * w, 0.17], [0.02, 0, 0.146 * w, 0.162], [0.12, 0, 0.118, 0.126], [0.2, 0, 0.096, 0.096]], 9, (_, a) => (Math.cos(a) > 0.3 ? c.belly : Math.cos(a) < -0.7 ? c.back : c.coat))),
    head: part(5904, (b) => {
      const skull: Hoop[] = [[-0.08, 0.02, 0, 0], [-0.055, 0.022, 0.078, 0.074, 0.07], [0.02, 0.028, 0.112, 0.1, 0.09], [0.09, 0.016, 0.096, 0.076, 0.078], [0.15, -0.006, 0.07, 0.046, 0.054], [0.185, -0.01, 0.036, 0.024, 0.03], [0.19, -0.01, 0, 0]];
      barrel(b, skull, 9, (k, a) => (k > 3.6 || (Math.cos(a) < -0.4 && k > 1.4) ? c.nose : Math.cos(a) > 0.75 ? c.back : c.coat));
      // Deux joues rondes, un nez sombre, et de longues moustaches.
      for (const s of SIDES) {
        b.use(c.nose, FLAT).move(s * 0.034, -0.026, 0.152, () => b.ball(0.04, 0.032, 0.036, { detail: 0 }));
        if (!far()) for (const [y, z] of [[0.12, 0.35], [-0.12, 0.5], [-0.4, 0.3]]) b.use('#fffaf0', FLAT).blade([s * 0.05, -0.024, 0.165], [s, y, z], 0.13, 0.008, [0, 1, 0.5]);
      }
      b.use('#2b2324', FLAT).move(0, 0.012, 0.178, () => b.ball(0.026, 0.018, 0.02, { detail: 0 }));
    }),
    ...gaze(5905, [0.077, 0.052, 0.094], pup ? 0.035 : 0.03, { out: 0.8, up: 0.3, ring: pup ? '#e2d2b6' : c.belly }),
    flipper: part(5907, fin(0.25, 0.085, 0.022, c.back, mix(c.back, c.spot, 0.6)), 0.2),
    tail: part(5908, (b) => {
      // Les pieds palmés, joints comme deux mains.
      for (const s of SIDES) b.turn(s * 0.42, () => {
        barrel(b, [[0.03, 0, 0.034, 0.03], [-0.06, 0, 0.05, 0.022], [-0.15, 0, 0.074, 0.014], [-0.2, 0, 0.05, 0.006]], 6, (k) => (k > 2 ? c.spot : c.back));
        if (!far()) for (const x of [-0.5, 0.5]) b.use(c.back, FLAT).blade([x * 0.07, 0, -0.17], [x * 0.7, 0, -1], 0.07, 0.036, [0, 1, 0]);
      });
    }, 0.2),
  };
};

const DOLPHIN = [
  { coat: '#5f86a6', back: '#436a8c', flank: '#86a9c0', belly: '#f1f3ee' },
  { coat: '#4a5f86', back: '#34466b', flank: '#e6d3a4', belly: '#f7f4ea' },
  { coat: '#8b98a5', back: '#6f7d8c', flank: '#aebac3', belly: '#f6e4dc' },
];
const dolphin = (look: number): Pieces => {
  const c = DOLPHIN[look];
  const skin = fur(c, -0.35);
  return {
    trunk: part(6001, (b) => {
      barrel(b, [[-0.12, 0, 0.142, 0.15, 0.142], [0, 0, 0.162, 0.168, 0.16], [0.14, 0, 0.166, 0.166, 0.162], [0.28, 0, 0.145, 0.142, 0.142], [0.36, 0, 0.118, 0.118, 0.12]], 9, skin);
      // L'aileron, une faucille.
      const blade: Vec3[] = [[0, 0.13, 0.1], [0, 0.27, -0.035], [0, 0.345, -0.13], [0, 0.24, -0.085], [0, 0.14, -0.1]];
      for (const s of SIDES) for (let k = 0; k < 4; k++) {
        const t: Vec3[] = [[s * 0.022, 0.18, 0], blade[k], blade[k + 1]];
        b.use(c.back, FLAT).face(s < 0 ? t : t.reverse());
      }
    }),
    rump: part(6002, (b) => barrel(b, [[0.1, 0, 0.144, 0.152, 0.142], [0, 0, 0.16, 0.166, 0.158], [-0.16, 0.004, 0.132, 0.14, 0.125], [-0.3, 0.01, 0.085, 0.1, 0.085], [-0.42, 0.014, 0.046, 0.064, 0.056]], 9, skin)),
    tail: part(6003, (b) => {
      barrel(b, [[0.06, 0, 0.05, 0.06], [-0.06, 0, 0.034, 0.038], [-0.17, 0, 0.026, 0.016]], 6, c.back);
      // Une nageoire couchée, en croissant.
      for (const s of SIDES) {
        const [root, lead, tip, notch]: Vec3[] = [[s * 0.012, 0, -0.07], [s * 0.13, 0.012, -0.13], [s * 0.24, -0.006, -0.25], [s * 0.004, 0, -0.2]];
        vane(b, [root, lead, notch], c.back, c.flank);
        vane(b, [lead, tip, notch], c.back, c.flank);
      }
    }, 0.2),
    head: part(6004, (b) => {
      const skull: Hoop[] = [[-0.06, 0, 0.11, 0.11, 0.112], [0.02, 0, 0.13, 0.13, 0.126], [0.1, 0, 0.116, 0.116, 0.11], [0.165, -0.012, 0.074, 0.072, 0.074], [0.185, -0.036, 0.044, 0.034, 0.034], [0.27, -0.042, 0.03, 0.02, 0.022], [0.3, -0.042, 0, 0]];
      barrel(b, skull, 9, (k, a) => (Math.cos(a) < (k > 3.4 ? -0.2 : -0.45) ? c.belly : Math.cos(a) > 0.4 ? c.back : c.coat));
      // Le sourire remonte vers l'œil.
      if (!far()) for (const s of SIDES) b.use('#33414f', FLAT).tube(flip([[0.024, -0.05, 0.27], [0.05, -0.052, 0.19], [0.09, -0.04, 0.14], [0.112, -0.018, 0.112]], s), [0.002, 0.0045, 0.0045, 0.002], 3);
    }),
    eyes: part(6005, (b) => bead(b, [0.119, 0.022, 0.085], 0.019, 1.25, DARK, c.flank), 0),
    flipper: part(6006, fin(0.22, 0.062, 0.014, c.back), 0.2),
  };
};

// ------------------------------------------------------- les oiseaux

/** L'œil d'une petite bête : une perle et son éclat. */
function bead(b: Builder, [x, y, z]: Vec3, r: number, out = 1.1, hue = DARK, ring?: string): void {
  for (const s of SIDES) b.move(s * x, y, z, () => b.turn(s * out, () => {
    if (ring && !far()) dab(b.use(ring, FLAT), { p: [0, 0, -r * 0.05], n: [0, 0, 1] }, r * 1.5, 1, 6);
    barrel(b, ([[-r * 0.3, 0, r, r * 1.1], [r * 0.16, 0, r * 0.72, r * 0.82], [r * 0.3, 0, 0, 0]] as Hoop[]).slice(far() ? 1 : 0), 6, hue, { vary: 0, snow: 0 });
    if (!far()) dab(b.use('#fffaf0', { vary: 0, snow: 0 }), { p: [-s * r * 0.3, r * 0.38, r * 0.27], n: [0, 0, 1] }, r * 0.32, 1, 4);
  }));
}

/** Une lame, visible des deux côtés : le dessus et le dessous ont chacun leur couleur. */
function vane(b: Builder, pts: readonly Vec3[], top: string, under = top): void {
  const up = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))[1] >= 0 ? [...pts] : [...pts].reverse();
  b.use(top, { vary: 0.03, snow: 0.05 }).face(up);
  b.use(under, { vary: 0.03, snow: 0 }).face([...up].reverse().map(([x, y, z]): Vec3 => [x, y - 0.005, z]));
}

/** Une station le long d'une aile : où, le bord d'attaque, le bord de fuite, la hauteur. */
type Rib = readonly [x: number, lead: number, trail: number, y?: number];
interface Feathers { wing: string; quill: string; under: string }
/** Un pan d'aile : devant les couvertures, derrière les grandes plumes, dont chacune finit en pointe. */
function pan(b: Builder, s: number, all: readonly Rib[], notch: number, { wing, quill, under }: Feathers): void {
  const ribs = far() ? [all[0], all[all.length - 1]] : all;
  const at = ([x, lead, trail, y = 0]: Rib, f: number, up = 0): Vec3 => [s * x, y + up, lerp(lead, trail, f)];
  for (let k = 1; k < ribs.length; k++) {
    const [p, q] = [ribs[k - 1], ribs[k]];
    const [a, z] = [at(p, 0.45, 0.012), at(q, 0.45, 0.012)];
    vane(b, [at(p, 0), at(q, 0), z, a], wing, under);
    const [m, n] = [at(p, 1), at(q, 1)];
    const point: Vec3 = [(m[0] + n[0]) / 2 + s * 0.004, (m[1] + n[1]) / 2, (m[2] + n[2]) / 2 - notch];
    vane(b, far() ? [a, z, n, m] : [a, z, n, point, m], quill, mix(under, quill, 0.35));
  }
}
/** Les longues plumes du bout de l'aile, écartées comme des doigts. */
function fingers(b: Builder, s: number, root: Vec3, many: number, long: number, wide: number, [from, to]: readonly [number, number], top: string, under: string): void {
  const n = far() ? Math.ceil(many / 2) : many;
  for (let k = 0; k < n; k++) {
    const f = k / Math.max(1, n - 1);
    const a = lerp(from, to, f);
    const [x, z] = [Math.cos(a), Math.sin(a)];
    const p = (u: number, v: number): Vec3 => [s * (root[0] + x * u - z * v), root[1] + u * 0.05, root[2] - f * wide * many * 0.72 + z * u + x * v];
    const [l, w] = [long * (1 - 0.25 * f), wide * (many / n) ** 0.5];
    vane(b, [p(-0.02, -w * 0.4), p(l * 0.7, -w * 0.55), p(l, 0), p(l * 0.7, w * 0.5), p(-0.02, w * 0.4)], top, under);
  }
}

/** Un plumage : le dos, le corps, le ventre, la gorge, l'aile et ses grandes plumes, le bec, la patte. */
interface Plume extends Feathers { back: string; coat: string; belly: string; breast: string; head: string; tail: string; beak: string; leg: string; eye?: string; ring?: string; cap?: string }
/** Un corps d'oiseau : demi-largeur, demi-hauteur, demi-longueur ; la tête, plus grosse que nature ; queue et pattes. */
interface Fowl { size: Vec3; skull: number; tail: readonly [long: number, wide: number]; leg: readonly [long: number, thick: number, toe: number] }

function fowl(seed: number, { size: [w, h, l], skull: r, tail: [fan, wide], leg: [long, thick, toe] }: Fowl, c: Plume, beak: Draw, arm: (s: number) => Draw, hand: (s: number) => Draw, more: Pieces = {}): Pieces {
  const plump: Hoop[] = [[-l, h * 0.32, 0, 0], [-l * 0.78, h * 0.2, w * 0.46, h * 0.42], [-l * 0.3, 0, w * 0.9, h * 0.88], [l * 0.2, -h * 0.03, w, h], [l * 0.66, h * 0.08, w * 0.8, h * 0.82], [l * 0.95, h * 0.24, w * 0.42, h * 0.46], [l, h * 0.26, 0, 0]];
  return {
    body: part(seed, (b) => barrel(b, plump, 8, (k, a) => (Math.cos(a) > 0.55 ? c.back : k > 3.2 && Math.cos(a) < 0.3 ? c.breast : Math.cos(a) > -0.1 ? c.coat : c.belly))),
    head: part(seed + 1, (b) => {
      barrel(b, [[-r * 0.85, r * 0.5, 0, 0], [-r * 0.6, r * 0.5, r * 0.68, r * 0.7], [r * 0.12, r * 0.52, r, r * 0.98], [r * 0.72, r * 0.42, r * 0.62, r * 0.62], [r * 0.98, r * 0.36, 0, 0]], 8, (k, a) => (c.cap && Math.cos(a) > 0.5 ? c.cap : Math.cos(a) < -0.4 && k > 1.4 ? c.breast : c.head));
      beak(b);
    }),
    eyes: part(seed + 2, (b) => bead(b, [r * 0.86, r * 0.62, r * 0.36], r * 0.25, 1.15, c.eye ?? DARK, c.ring), 0),
    // Les ailes repliées, deux coquilles sur les flancs.
    fold: part(seed + 3, (b) => {
      for (const s of SIDES) {
        const p = (x: number, y: number, z: number): Vec3 => [s * w * x, h * y, l * z];
        const [front, high, tip, low, throat, mid] = [p(0.72, 0.2, 0.74), p(0.7, 0.72, 0.12), p(0.2, 0.42, -1.35), p(0.9, -0.42, -0.2), p(0.92, -0.34, 0.42), p(1.24, 0.12, 0.02)];
        const facets: Array<readonly [Vec3, Vec3, string]> = [[front, high, c.wing], [high, tip, c.quill], [tip, low, c.quill], [low, throat, c.wing], [throat, front, c.wing]];
        for (const [u, v, hue] of facets) b.use(hue, { vary: 0.05, snow: 0.15 }).face(s < 0 ? [u, v, mid] : [mid, v, u]);
      }
    }, 0.15),
    armr: part(seed + 4, arm(-1), 0.1),
    arml: part(seed + 4, arm(1), 0.1),
    handr: part(seed + 5, hand(-1), 0.1),
    handl: part(seed + 5, hand(1), 0.1),
    tail: part(seed + 6, (b) => vane(b, [[-wide * 0.4, 0, 0.03], [wide * 0.4, 0, 0.03], [wide, 0, -fan * 0.94], [wide * 0.4, 0.004, -fan], [0, 0.006, -fan * 0.95], [-wide * 0.4, 0.004, -fan], [-wide, 0, -fan * 0.94]], c.tail, mix(c.tail, c.belly, 0.12)), 0.1),
    leg: part(seed + 7, (b) => {
      b.use(c.leg, FLAT).tube([[0, 0.01, 0], [0, -long * 0.96, 0]], thick, far() ? 3 : 4);
      for (const a of far() ? [0] : [-0.55, 0, 0.55, Math.PI]) b.use(c.leg, FLAT).blade([0, -long + 0.004, 0], [Math.sin(a), 0, Math.cos(a)], a > 3 ? toe * 0.6 : toe, thick * 2.6, [0, 1, 0]);
    }, 0.1),
    ...more,
  };
}
/** Un bec, droit ou crochu, dont le bout a sa couleur. */
const bill = (path: readonly Vec3[], radii: readonly number[], hue: string, tip = hue): Draw => (b) => {
  if (tip === hue) return void b.use(hue, FLAT).tube(path, radii, 4);
  b.use(hue, FLAT).tube(path.slice(0, -1), radii.slice(0, -1), 4);
  b.use(tip, FLAT).tube(path.slice(-2), radii.slice(-2), 4);
};
/** Les cuisses emplumées des grands oiseaux. */
const thigh = (seed: number, long: number, wide: number, hue: string): Pieces => ({ thigh: part(seed, (b) => limb(b, [[0.03, 0, wide * 0.7, wide], [-long * 0.4, 0, wide, wide * 1.2], [-long, 0, wide * 0.4, wide * 0.45]], 5, hue)) });

const SONGBIRD: Plume[] = [
  { back: '#8a6a48', coat: '#9c7a54', belly: '#fff3dd', breast: '#ea6d2f', head: '#ea6d2f', cap: '#8a6a48', wing: '#7d5f41', quill: '#5f4731', under: '#d9bf98', tail: '#6d5238', beak: '#3a2d28', leg: '#a8603a' },
  { back: '#7fae52', coat: '#8fbb5a', belly: '#ffe27a', breast: '#ffd95e', head: '#fffaf0', cap: '#3f7fd0', wing: '#4a86cf', quill: '#33649f', under: '#cfe0ee', tail: '#3f76ba', beak: '#33343c', leg: '#6f7f92' },
  { back: '#e0a92e', coat: '#f0bf3f', belly: '#fff0b8', breast: '#ffd648', head: '#ffd648', cap: '#33292a', wing: '#33292a', quill: '#231c1e', under: '#f2dfa2', tail: '#33292a', beak: '#ff9a4a', leg: '#d9854a' },
];
const songbird = (look: number): Pieces => {
  const c = SONGBIRD[look];
  return fowl(6100, { size: [0.068, 0.07, 0.112], skull: 0.066, tail: [0.12, 0.034], leg: [0.075, 0.006, 0.036] }, c,
    bill([[0, 0.022, 0.055], [0, 0.018, 0.075], [0, 0.012, 0.108]], [0.017, 0.013, 0.001], c.beak),
    (s) => (b) => pan(b, s, [[-0.01, 0.045, -0.06], [0.055, 0.052, -0.07, 0.008], [0.11, 0.045, -0.075, 0.01]], 0.012, c),
    (s) => (b) => pan(b, s, [[0, 0.045, -0.075], [0.06, 0.03, -0.075], [0.125, -0.02, -0.055]], 0.014, c));
};

/** Le corbeau, la corneille mantelée, la pie. */
const CROW: Plume[] = [
  { back: '#2b2c38', coat: '#333546', belly: '#2b2b34', breast: '#363a4e', head: '#303242', wing: '#3b4058', quill: '#24242e', under: '#4a4c5c', tail: '#262732', beak: '#43434c', leg: '#3a3a42', ring: '#6a7090' },
  { back: '#a39a90', coat: '#b3a99d', belly: '#b9afa3', breast: '#33343f', head: '#2f303c', wing: '#343748', quill: '#23232c', under: '#55555f', tail: '#282833', beak: '#3f3f47', leg: '#3a3a42', ring: '#6a7090' },
  { back: '#2c2d38', coat: '#fffaf0', belly: '#fffaf0', breast: '#2f303c', head: '#2c2d38', wing: '#2f6f8c', quill: '#22303c', under: '#e8ebe8', tail: '#1f5a5c', beak: '#2b2b33', leg: '#33333b', ring: '#6a7090' },
];
const crow = (look: number): Pieces => {
  const c = CROW[look];
  const magpie = look === 2;
  return fowl(6200, { size: [0.08, 0.082, 0.165], skull: 0.074, tail: magpie ? [0.26, 0.036] : [0.16, 0.05], leg: [0.125, 0.009, 0.056] }, c,
    bill([[0, 0.03, 0.062], [0, 0.03, 0.1], [0, 0.012, 0.152]], [0.026, 0.021, 0.002], c.beak),
    (s) => (b) => pan(b, s, [[-0.01, 0.075, -0.095], [0.07, 0.09, -0.105, 0.012], [0.14, 0.095, -0.11, 0.018], [0.2, 0.08, -0.105, 0.016]], 0.02, c),
    (s) => (b) => {
      pan(b, s, [[0, 0.08, -0.105], [0.08, 0.075, -0.09]], 0.012, c);
      fingers(b, s, [0.075, 0, 0.052], 4, 0.17, 0.046, [0.12, -0.72], magpie ? '#fffaf0' : c.quill, c.under);
    });
};

const GULL: Plume[] = [
  { back: '#c4d0da', coat: '#fffdf8', belly: '#fffdf8', breast: '#fffdf8', head: '#fffdf8', wing: '#b4c2cf', quill: '#c9d4dd', under: '#fbfaf4', tail: '#fffdf8', beak: '#ffc23a', leg: '#f29a5c', ring: '#ffd45c' },
  { back: '#5b6673', coat: '#fffdf8', belly: '#fffdf8', breast: '#fffdf8', head: '#fffdf8', wing: '#4f5a67', quill: '#6b7683', under: '#eceeec', tail: '#fffdf8', beak: '#ffb52e', leg: '#ffc45c', ring: '#ff9a4a' },
  { back: '#b59b7c', coat: '#e2d2b8', belly: '#f2e7d3', breast: '#eadbc3', head: '#f0e4cf', wing: '#a88d6d', quill: '#7d654c', under: '#dccbb0', tail: '#8a7054', beak: '#5a463c', leg: '#d9a08a' },
];
const gull = (look: number): Pieces => {
  const c = GULL[look];
  const [tip, spot] = look === 2 ? ['#4a3a2e', '#2e2622'] : ['#2e3038', '#e2542e'];
  return fowl(6300, { size: [0.08, 0.08, 0.17], skull: 0.068, tail: [0.12, 0.05], leg: [0.11, 0.009, 0.05] }, c,
    bill([[0, 0.026, 0.056], [0, 0.026, 0.1], [0, 0.01, 0.138]], [0.02, 0.016, 0.004], c.beak, spot),
    (s) => (b) => pan(b, s, [[-0.01, 0.06, -0.075], [0.09, 0.08, -0.078, 0.014], [0.18, 0.092, -0.07, 0.02], [0.25, 0.085, -0.06, 0.018]], 0.012, c),
    (s) => (b) => {
      pan(b, s, [[0, 0.085, -0.06], [0.1, 0.06, -0.055], [0.19, 0.012, -0.06]], 0.012, c);
      // La pointe noire, tirée en arrière.
      vane(b, [[s * 0.19, 0, 0.012], [s * 0.33, 0, -0.115], [s * 0.25, 0, -0.09], [s * 0.19, 0, -0.06]], tip);
    });
};

/** L'aigle royal, le pygargue, le balbuzard. */
const EAGLE: Plume[] = [
  { back: '#6b4327', coat: '#7a4e2e', belly: '#855834', breast: '#7a4e2e', head: '#c98f45', cap: '#d9a456', wing: '#7f5231', quill: '#4a2e1e', under: '#a87c52', tail: '#5c3a24', beak: '#ffc23a', leg: '#ffbe3c', ring: '#ffcf5c' },
  { back: '#4c3429', coat: '#573c2e', belly: '#5c4032', breast: '#573c2e', head: '#fffaf0', wing: '#5c4030', quill: '#38261f', under: '#7a5a45', tail: '#fffaf0', beak: '#ffb52e', leg: '#ffbe3c', ring: '#ffcf5c' },
  { back: '#8d6b4a', coat: '#a98660', belly: '#efdfc2', breast: '#e8d2ae', head: '#f3e4c8', cap: '#a27c55', wing: '#8a6846', quill: '#5a412c', under: '#f0e2c8', tail: '#7a5b3d', beak: '#4a4038', leg: '#ffc55c', ring: '#ffb03c' },
];
const eagle = (look: number): Pieces => {
  const c = EAGLE[look];
  return fowl(6400, { size: [0.118, 0.122, 0.225], skull: 0.092, tail: [0.2, 0.095], leg: [0.17, 0.018, 0.075] }, c,
    bill([[0, 0.045, 0.07], [0, 0.05, 0.112], [0, 0.038, 0.148], [0, 0.002, 0.163]], [0.034, 0.031, 0.022, 0.002], c.beak),
    (s) => (b) => pan(b, s, [[-0.01, 0.1, -0.13], [0.1, 0.125, -0.15, 0.018], [0.21, 0.135, -0.155, 0.028], [0.33, 0.12, -0.15, 0.026]], 0.026, c),
    (s) => (b) => {
      pan(b, s, [[0, 0.12, -0.15], [0.12, 0.11, -0.13]], 0.02, c);
      fingers(b, s, [0.115, 0, 0.08], 5, 0.24, 0.056, [0.2, -0.75], c.quill, mix(c.quill, c.under, 0.3));
    }, thigh(6408, 0.11, 0.05, c.coat));
};

/** Le héron cendré, l'aigrette, le héron pourpré. */
const HERON: Plume[] = [
  { back: '#8797a8', coat: '#9dabb9', belly: '#eef0ee', breast: '#f4f4ef', head: '#fdfcf6', cap: '#2c3140', wing: '#8494a6', quill: '#454d5e', under: '#b9c3cc', tail: '#7b8a9b', beak: '#ffb03a', leg: '#a08a52', ring: '#ffe07a' },
  { back: '#fffdf6', coat: '#fffdf6', belly: '#fffaf0', breast: '#fffdf6', head: '#fffdf6', wing: '#fffaf0', quill: '#f3ead9', under: '#fbf6ea', tail: '#fffaf0', beak: '#ffb52e', leg: '#3a3636', ring: '#bfe07a' },
  { back: '#7a4a4a', coat: '#94595a', belly: '#c98a5a', breast: '#d99a62', head: '#c8794a', cap: '#33282f', wing: '#80525a', quill: '#46323c', under: '#b0808a', tail: '#6b4148', beak: '#ffc04a', leg: '#c98f3f', ring: '#ffe07a' },
];
const heron = (look: number): Pieces => {
  const c = HERON[look];
  const throat = (_: number, a: number): string => (Math.cos(a) > 0.3 ? c.breast : c.coat);
  return fowl(6500, { size: [0.088, 0.092, 0.2], skull: 0.056, tail: [0.1, 0.05], leg: [0.4, 0.0105, 0.075] }, c, (b) => {
    bill([[0, 0.024, 0.045], [0, 0.022, 0.11], [0, 0.012, 0.225]], [0.018, 0.014, 0.002], c.beak)(b);
    // L'aigrette derrière la nuque.
    if (!far()) for (const x of [-0.012, 0.012]) b.use(c.cap ?? c.head, FLAT).blade([x, 0.055, -0.035], [x * 4, -0.25, -1], 0.13, 0.016, [0, 1, 0]);
  }, (s) => (b) => pan(b, s, [[-0.01, 0.09, -0.12], [0.09, 0.105, -0.135, 0.018], [0.19, 0.11, -0.14, 0.028], [0.29, 0.1, -0.13, 0.026]], 0.024, c),
  (s) => (b) => {
    pan(b, s, [[0, 0.1, -0.13], [0.13, 0.085, -0.11]], 0.018, c);
    fingers(b, s, [0.125, 0, 0.06], 4, 0.18, 0.054, [0.08, -0.7], c.quill, c.under);
  }, {
    ...thigh(6508, 0.12, 0.034, c.belly),
    neck: part(6509, (b) => limb(b, [[-0.03, 0, 0.044, 0.05], [0.06, 0, 0.036, 0.04], [0.19, 0, 0.028, 0.03]], 6, throat)),
    nape: part(6510, (b) => limb(b, [[-0.02, 0, 0.028, 0.03], [0.08, 0, 0.026, 0.028], [0.18, 0, 0.026, 0.027]], 6, throat)),
  });
};

// ------------------------------------------------------- le menu peuple

/** Une aile de papillon : un contour dans le plan x, z, un liseré sombre et un cœur de couleur. */
function petal(b: Builder, s: number, edge: ReadonlyArray<readonly [number, number]>, rim: string, heart: string, y = 0): void {
  const pts = edge.map(([x, z]): Vec3 => [s * x, y, z]);
  const mid = [0, 1, 2].map((i) => pts.reduce((sum, p) => sum + p[i], 0) / pts.length) as unknown as Vec3;
  if (far()) return vane(b, pts, heart);
  const inner = pts.map((p): Vec3 => [lerp(mid[0], p[0], 0.7), y, lerp(mid[2], p[2], 0.7)]);
  vane(b, inner, heart);
  pts.forEach((p, k) => {
    const n = (k + 1) % pts.length;
    vane(b, [p, pts[n], inner[n], inner[k]], rim);
  });
}

const BUTTERFLY = [
  { rim: '#3a2622', heart: '#ff8a2a', low: '#ffb03c', body: '#3a2c2a', dot: '#fffaf0' },
  { rim: '#24386b', heart: '#4aa3f0', low: '#7cc4ff', body: '#33344a', dot: '#fffaf0' },
  { rim: '#f2cf5a', heart: '#fff7d6', low: '#ffe98a', body: '#6a5a48', dot: '#ff9a4a' },
];
const butterfly = (look: number): Pieces => {
  const c = BUTTERFLY[look];
  const wing = (s: number): Draw => (b) => {
    petal(b, s, [[0, 0.03], [0.07, 0.105], [0.165, 0.13], [0.185, 0.085], [0.13, 0.015], [0.02, -0.005]], c.rim, c.heart, 0.003);
    petal(b, s, [[0.004, 0.0], [0.1, 0.012], [0.135, -0.04], [0.105, -0.105], [0.05, -0.1], [0.006, -0.04]], c.rim, c.low);
    if (!far()) for (const [x, z] of [[0.155, 0.103], [0.112, -0.076]]) vane(b, [[s * (x - 0.012), 0.007, z], [s * x, 0.007, z + 0.012], [s * (x + 0.012), 0.007, z], [s * x, 0.007, z - 0.012]], c.dot);
  };
  return {
    body: part(6601, (b) => {
      barrel(b, [[-0.1, 0, 0, 0], [-0.05, 0, 0.013, 0.014], [0.015, 0, 0.019, 0.02], [0.05, 0, 0.012, 0.013], [0.062, 0.002, 0.018, 0.018], [0.082, 0.002, 0, 0]], 6, c.body);
      for (const s of SIDES) {
        horn(b, flip([[0.006, 0.012, 0.075], [0.026, 0.04, 0.11], [0.044, 0.046, 0.13]], s), 0.0025, 0.0035, c.body, 3);
        if (!far()) dab(b.use('#fffaf0', FLAT), { p: [s * 0.0165, 0.006, 0.066], n: [s, 0.2, 0.3] }, 0.006, 1, 4);
      }
    }, 0.1),
    wingr: part(6602, wing(-1), 0),
    wingl: part(6602, wing(1), 0),
  };
};

const DRAGONFLY = [
  { body: '#2f8fd8', ring: '#1f4f86', eye: '#3fd0c0', wing: '#dff2f7', vein: '#9fc6d8' },
  { body: '#e24a32', ring: '#8f2a26', eye: '#8a2f3a', wing: '#fbeedd', vein: '#e0a884' },
  { body: '#57b04a', ring: '#2f6a38', eye: '#e8c23a', wing: '#eef7dd', vein: '#a8c890' },
];
const dragonfly = (look: number): Pieces => {
  const c = DRAGONFLY[look];
  const wing = (s: number, back: number): Draw => (b) => {
    vane(b, [[0, 0, 0.012], [s * 0.09, 0, 0.028], [s * 0.2, 0, 0.022], [s * 0.21, 0, 0], [s * 0.12, 0, -0.024 - back], [s * 0.02, 0, -0.014 - back]], c.wing);
    // La nervure de tête et la tache du bout.
    vane(b, [[0, 0.004, 0.014], [s * 0.09, 0.004, 0.031], [s * 0.09, 0.004, 0.022], [0, 0.004, 0.006]], c.vein);
    if (!far()) vane(b, [[s * 0.165, 0.004, 0.026], [s * 0.197, 0.004, 0.023], [s * 0.197, 0.004, 0.012], [s * 0.165, 0.004, 0.014]], c.ring);
  };
  return {
    body: part(6701, (b) => {
      barrel(b, [[-0.26, 0.004, 0, 0], [-0.25, 0.004, 0.011, 0.011], [-0.19, 0.004, 0.009, 0.009], [-0.13, 0.003, 0.0095, 0.0095], [-0.07, 0, 0.011, 0.011], [-0.045, 0, 0.022, 0.024], [0.02, 0.004, 0.027, 0.03], [0.045, 0.002, 0.012, 0.013]], 6, (k) => (k < 5 && Math.round(k + 0.5) % 2 ? c.ring : c.body));
      for (const s of SIDES) b.use(c.eye, { vary: 0.03, snow: 0 }).move(s * 0.017, 0.006, 0.062, () => b.ball(0.022, 0.023, 0.022, { detail: 0 }));
      b.use(c.body, FLAT).move(0, -0.006, 0.066, () => b.ball(0.016, 0.014, 0.016, { detail: 0 }));
      if (!far()) for (const s of SIDES) for (const z of [0.025, 0, -0.02]) b.use(c.ring, FLAT).tube([[s * 0.014, -0.02, z], [s * 0.036, -0.03, z + 0.012], [s * 0.034, -0.05, z + 0.018]], 0.0028, 3);
    }, 0.1),
    wingr: part(6702, wing(-1, 0), 0),
    wingl: part(6702, wing(1, 0), 0),
    hindr: part(6703, wing(-1, 0.014), 0),
    hindl: part(6703, wing(1, 0.014), 0),
  };
};

const FROG = [
  { coat: '#6fb23c', back: '#569430', flank: '#83c24c', belly: '#f7efc4', spot: '#3f7426', eye: '#ffc63a' },
  { coat: '#a5793f', back: '#875f30', flank: '#b88a4e', belly: '#f7e8c4', spot: '#6a4824', eye: '#ffd05a' },
  { coat: '#38b0a0', back: '#2a8f86', flank: '#54c4ae', belly: '#ffe28a', spot: '#ff8a3a', eye: '#ffe070' },
];
const frog = (look: number): Pieces => {
  const c = FROG[look];
  const body: Hoop[] = [[-0.125, -0.012, 0, 0], [-0.1, -0.008, 0.05, 0.036, 0.034], [-0.03, 0, 0.09, 0.068, 0.056], [0.05, 0.004, 0.098, 0.066, 0.058], [0.11, 0, 0.078, 0.046, 0.044], [0.145, -0.004, 0.04, 0.022, 0.024], [0.15, -0.004, 0, 0]];
  const still = { vary: 0, snow: 0 };
  return {
    body: part(6801, (b) => {
      barrel(b, body, 9, fur(c, -0.35));
      b.use(c.spot, FLAT);
      if (!far()) for (const [z, a, r] of [[-0.05, 0.5, 0.017], [0.0, 1.0, 0.014], [0.03, 0.25, 0.013], [-0.075, 1.0, 0.012]] as const) for (const s of SIDES) dab(b, spot(body, z, s * a), r);
      for (const s of SIDES) b.use(c.coat, FLAT).move(s * 0.052, 0.058, 0.07, () => b.ball(0.034, 0.03, 0.034, { detail: 0 }));
      // Une bouche fendue jusqu'aux joues.
      if (!far()) for (const s of SIDES) b.use(c.spot, FLAT).tube(flip([[0.0, -0.002, 0.1515], [0.045, -0.002, 0.139], [0.085, 0.006, 0.09]], s), [0.003, 0.0035, 0.002], 3);
    }),
    eyes: part(6802, (b) => {
      for (const s of SIDES) b.move(s * 0.066, 0.066, 0.083, () => b.turn(s * 0.95, () => {
        barrel(b, [[-0.004, 0, 0.024, 0.023], [0.011, 0, 0.019, 0.018], [0.016, 0, 0, 0]], 7, c.eye, still);
        dab(b.use(DARK, still), { p: [0, 0, 0.0145], n: [0, 0, 1] }, 0.015, 0.62, 6);
        if (!far()) dab(b.use('#fffaf0', still), { p: [-s * 0.006, 0.007, 0.0165], n: [0, 0, 1] }, 0.0045, 1, 4);
      }));
    }, 0),
    thigh: part(6803, (b) => limb(b, [[0.02, 0, 0.018, 0.022], [-0.03, 0, 0.026, 0.034], [-0.11, 0, 0.014, 0.017]], 5, c.coat)),
    shin: part(6804, (b) => limb(b, [[0.01, 0, 0.013, 0.015], [-0.04, 0, 0.018, 0.021], [-0.11, 0, 0.009, 0.01]], 5, (k) => (k < 1 ? c.spot : c.flank))),
    arm: part(6805, (b) => limb(b, [[0.012, 0, 0.012, 0.014], [-0.06, 0, 0.013, 0.014]], 4, c.coat)),
    wrist: part(6806, (b) => limb(b, [[0.008, 0, 0.011, 0.012], [-0.06, 0, 0.009, 0.009]], 4, c.flank)),
    foot: part(6807, (b) => {
      for (const a of [-0.5, 0, 0.5]) b.use(c.flank, FLAT).blade([0, -0.006, 0], [Math.sin(a), 0, Math.cos(a)], a ? 0.075 : 0.09, 0.03, [0, 1, 0]);
    }, 0),
    hand: part(6808, (b) => {
      for (const a of [-0.6, 0.1, 0.8]) b.use(c.flank, FLAT).blade([0, -0.006, 0], [Math.sin(a), 0, Math.cos(a)], 0.04, 0.02, [0, 1, 0]);
    }, 0),
  };
};

const CRAB = [
  { shell: '#e0522e', edge: '#b83a22', belly: '#ffd9a8', leg: '#ea6a3c', claw: '#f07a44', tip: '#fff0d6' },
  { shell: '#3f7fb8', edge: '#2c5c8c', belly: '#f7e2bf', leg: '#5a96c4', claw: '#ff8f4a', tip: '#fff0d6' },
  { shell: '#c9a05c', edge: '#9c7638', belly: '#fff0d6', leg: '#d9b878', claw: '#e0b46a', tip: '#7a4a34' },
];
/** Le tour de la carapace, plus large que longue, vu de dessus. */
const SHELL = [[-0.05, 0.1], [0.05, 0.1], [0.125, 0.07], [0.15, 0.02], [0.09, -0.075], [0, -0.095], [-0.09, -0.075], [-0.15, 0.02], [-0.125, 0.07]] as const;
const crab = (look: number): Pieces => {
  const c = CRAB[look];
  const claw = (s: number): (() => MeshData) => part(6903, (b) => {
    // La pince droite est la plus grosse.
    const g = s < 0 ? 1.25 : 0.95;
    b.use(c.leg, FLAT).tube(flip([[0, 0, 0], [0.05, 0.004, 0.035], [0.035, 0.012, 0.085]], s), [0.014, 0.018, 0.016], 4);
    b.move(s * 0.03, 0.014, 0.085, () => b.turn(-s * 0.45, () => b.size(g, g, g, () => {
      barrel(b, [[-0.012, 0, 0.012, 0.014], [0.022, 0, 0.034, 0.03], [0.05, 0, 0.03, 0.026], [0.062, 0, 0, 0]], 6, c.claw);
      horn(b, flip([[0.02, 0.004, 0.045], [0.034, 0.006, 0.085], [0.008, 0.006, 0.118]], s), 0.018, 0.003, c.claw, 3);
      horn(b, flip([[-0.018, -0.002, 0.045], [-0.022, -0.002, 0.078], [-0.004, -0.002, 0.105]], s), 0.013, 0.003, c.tip, 3);
    })));
  });
  return {
    body: part(6901, (b) => {
      // Bombée, sombre au bord, dentelée devant.
      const ring = (y: number, k: number, z = 0): Vec3[] => SHELL.map(([x, w]) => [x * k, y, w * k + z]);
      hull(b, [ring(-0.03, 0.55), ring(-0.018, 0.85), ring(0.012, 1), ring(0.052, 0.66, -0.004), ring(0.07, 0, -0.006)], (k) => (k < 1.5 ? c.belly : k < 2 ? c.edge : c.shell));
      if (far()) return;
      for (const s of SIDES) {
        for (const [x, z, a] of [[0.128, 0.066, 0.9], [0.148, 0.025, 1.4]]) b.use(c.edge, FLAT).blade([s * x, 0.012, z], [s * Math.sin(a), 0.1, Math.cos(a)], 0.032, 0.028, [0, 1, 0]);
        dab(b.use(c.tip, FLAT), { p: [s * 0.05, 0.0575, -0.02], n: unit([s * 0.3, 1, -0.2]) }, 0.013);
      }
      b.use(c.edge, FLAT).tube([[-0.03, 0.0, 0.0985], [0, -0.006, 0.1], [0.03, 0.0, 0.0985]], 0.004, 3);
    }),
    // Les yeux au bout de leurs tiges.
    eyes: part(6902, (b) => {
      for (const s of SIDES) {
        b.use(c.shell, FLAT).tube([[s * 0.034, 0, 0], [s * 0.046, 0.05, 0.006]], 0.007, 3);
        if (far()) b.move(s * 0.047, 0.062, 0.006, () => limb(b, [[0.022, 0, 0, 0], [0, 0, 0.022, 0.022], [-0.022, 0, 0, 0]], 5, '#fffaf0', FLAT));
        else b.use('#fffaf0', { vary: 0, snow: 0 }).move(s * 0.047, 0.062, 0.006, () => b.ball(0.021, 0.023, 0.021, { detail: 0 }));
        dab(b.use(DARK, { vary: 0, snow: 0 }), { p: [s * 0.049, 0.063, 0.0265], n: [0, 0, 1] }, 0.0115, 1.15, 6);
      }
    }, 0),
    clawr: claw(-1),
    clawl: claw(1),
    thigh: part(6904, (b) => limb(b, [[0.012, 0, 0.016, 0.018], [-0.085, 0, 0.0105, 0.0115]], 4, c.leg)),
    shin: part(6905, (b) => limb(b, [[0.004, 0, 0.011, 0.012], [-0.04, 0, 0.01, 0.011], [-0.105, 0, 0.001, 0.001]], 3, (k) => (k > 1 ? c.tip : c.leg))),
  };
};

export const FAUNA: Pieces = {
  ...looks('hare', hare),
  ...looks('aurochs', aurochs),
  ...looks('deer', deer),
  ...looks('boar', boar),
  ...looks('moose', moose),
  ...looks('ibex', (look) => caprine(IBEX[look], look, false, 5500)),
  ...looks('lizard', lizard),
  ...looks('seal', seal),
  ...looks('goat', (look) => caprine(GOAT[look], look, true, 5600)),
  ...looks('songbird', songbird),
  ...looks('crow', crow),
  ...looks('gull', gull),
  ...looks('eagle', eagle),
  ...looks('heron', heron),
  ...looks('butterfly', butterfly),
  ...looks('dragonfly', dragonfly),
  ...looks('frog', frog),
  ...looks('crab', crab),
  ...looks('dolphin', dolphin),
};
