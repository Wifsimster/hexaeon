import { AQUA, CERAMIC, GOLD } from '../epochs.ts';
import { cover, dab, DARK, far, FLAT, flip, type Finish, type Form, part, type Pieces, place, plush, ramp, round, SIDES, type Spot, stalk, stem, TAU } from '../fauna/craft.ts';
import { TEAM } from '../folk.ts';
import { clamp, cross, dot, lerp, smoothstep, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { type Builder, type MeshData, mix } from '../lib/engine/mesh.ts';

/**
 * Trois montures de rocher et de rivage : le bouquetin, le lézard de braise et le crabe géant, que ce fichier dessine
 * aussi. Un harnais est une pièce de plus, dans le repère de la pièce qu'elle habille : `tack:ibex:trunk@3` se pose comme
 * `beast:ibex:trunk0`. Chaque époque a sa trousse (étoffe, sangle, ornement, plaque, selle) ; chaque bête a sa coupe.
 */

// ------------------------------------------------------- les façons

const WHITE = '#ffffff';
/** La couleur du joueur dans l'ombre d'un pli. */
const FOLD = '#e2d6cc';
const MATT: Finish = { vary: 0.03, snow: 0.1 };
const GLOSS: Finish = { vary: 0.012, snow: 0 };
const LIT: Finish = { vary: 0, snow: 0, glow: 2 };
const NIGHT: Finish = { vary: 0, snow: 0, glow: 3 };
const dyed = (b: Builder, shade = WHITE): Builder => b.use(shade, TEAM);

const lift = ({ p, n }: Spot, h: number): Vec3 => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
/** Une face qui regarde vers `out`, sans ses coins confondus. */
const lay = (b: Builder, corners: readonly Vec3[], out: Vec3, light = 1): void => {
  const pts = corners.filter((p, k) => Math.hypot(...sub(p, corners[(k + 1) % corners.length])) > 1e-5);
  if (pts.length < 3) return;
  const sum = pts.slice(2).reduce((s, p, k) => s + dot(cross(sub(pts[k + 1], pts[0]), sub(p, pts[0])), out), 0);
  b.face(sum < 0 ? pts.reverse() : pts, light);
};
/** Dresse `draw` sur la peau : y vers le dehors, z vers `way`. */
const stand = (b: Builder, { p, n }: Spot, way: Vec3, draw: () => void, h = 0): void => {
  const x = unit(cross(n, way));
  const z = cross(x, n);
  b.within([x[0], n[0], z[0], p[0] + n[0] * h, x[1], n[1], z[1], p[1] + n[1] * h, x[2], n[2], z[2], p[2] + n[2] * h], draw);
};

/** Un point d'une peau : de travers, puis en long. */
type Skin = (s: number, t: number) => Spot;
/** La peau d'un corps : l'angle depuis l'échine, la place le long de l'axe. */
const bare = (form: Form): Skin => (s, t) => place(form, t, s);
/** Une étoffe jetée sur un corps : passé l'angle `turn`, elle tombe droit en s'écartant un peu ; un radian vaut alors `r`. */
const hung = (form: Form, turn: number, r: number, flare = 0.12): Skin => (s, t) => {
  const over = Math.abs(s) - turn;
  if (over <= 0) return place(form, t, s);
  const side = Math.sign(s);
  const { p } = place(form, t, side * turn);
  return { p: [p[0] + side * over * r * flare, p[1] - over * r, p[2]], n: unit([side, flare, 0]) };
};

/** Une découpe : combien de colonnes et de rangs, et où tombe chaque point, de 0 à 1 dans les deux sens. */
interface Cut { n: number; m: number; at: (u: number, v: number) => readonly [number, number] }
type Edge = number | ((away: number) => number);
const edge = (e: Edge, k: number): number => (typeof e === 'number' ? e : e(k));
/** Un pan posé en travers de l'échine, de `back` à `front` ; les bords peuvent suivre l'écart au milieu, de 0 à 1. */
const pan = (reach: number, back: Edge, front: Edge, n: number, m: number): Cut =>
  ({ n, m, at: (u, v) => [(2 * u - 1) * reach, lerp(edge(back, Math.abs(2 * u - 1)), edge(front, Math.abs(2 * u - 1)), v)] });
/** Une plaque d'un seul côté. */
const slab = (side: number, [s0, s1]: readonly [number, number], [t0, t1]: readonly [number, number], n = 2, m = 2): Cut =>
  ({ n, m, at: (u, v) => [side * lerp(s0, s1, u), lerp(t0, t1, v)] });

/** Des bandes : `n` parts égales entre deux liserés ; de loin, le tiers. */
const bands = (n: number, hem: number): number[] => {
  const k = far() ? Math.max(1, Math.round(n / 3)) : n;
  return [0, ...(hem ? [hem] : []), ...Array.from({ length: k - 1 }, (_, i) => lerp(hem, 1 - hem, (i + 1) / k)), ...(hem ? [1 - hem] : []), 1];
};
/** Tend une étoffe ou une plaque ; `ink` choisit la teinte de chaque carreau, ou le saute s'il dit faux ; `hem` celle de la tranche. */
function cloth(b: Builder, skin: Skin, { at }: Cut, us: readonly number[], vs: readonly number[], up: number | ((u: number, v: number) => number), ink: (u: number, v: number) => unknown, hem?: () => void, low = 0): void {
  const high = (u: number, v: number): number => (typeof up === 'number' ? up : up(u, v));
  const spots = vs.map((v) => us.map((u) => skin(...at(u, v))));
  const top = spots.map((r, j) => r.map((q, i) => lift(q, high(us[i], vs[j]))));
  for (let j = 1; j < vs.length; j++) for (let i = 1; i < us.length; i++) {
    if (ink((us[i - 1] + us[i]) / 2, (vs[j - 1] + vs[j]) / 2) === false) continue;
    lay(b, [top[j - 1][i - 1], top[j - 1][i], top[j][i], top[j][i - 1]], spots[j][i].n);
  }
  if (!hem || far()) return;
  hem();
  const [n, m] = [us.length - 1, vs.length - 1];
  const wall = (j0: number, i0: number, j1: number, i1: number, dj: number, di: number): void => {
    const [p, q] = [top[j0][i0], top[j1][i1]];
    lay(b, [p, q, lift(spots[j1][i1], low), lift(spots[j0][i0], low)], sub(p, top[j0 + dj][i0 + di]));
  };
  for (let i = 1; i <= n; i++) { wall(0, i - 1, 0, i, 1, 0); wall(m, i - 1, m, i, -1, 0); }
  for (let j = 1; j <= m; j++) { wall(j - 1, 0, j, 0, 0, 1); wall(j - 1, n, j, n, 0, -1); }
}
/** Un losange ou un triangle cousu sur une étoffe. */
const patch = (b: Builder, skin: Skin, { at }: Cut, pts: ReadonlyArray<readonly [number, number]>, up: number): void => {
  const spots = pts.map(([u, v]) => skin(...at(u, v)));
  lay(b, spots.map((q) => lift(q, up)), spots[0].n);
};

type Path = ReadonlyArray<readonly [number, number]>;
/** Des points à pas réguliers le long d'un chemin sur la peau. */
const trail = (skin: Skin, path: Path, count: number): Spot[] => Array.from({ length: count + 1 }, (_, k) => {
  const f = (k / count) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(f));
  return skin(lerp(path[i][0], path[i + 1][0], f - i), lerp(path[i][1], path[i + 1][1], f - i));
});
/** Vers où court un chemin, à son point `k`. */
const heading = (line: readonly Spot[], k: number): Vec3 => unit(sub(line[Math.min(line.length - 1, k + 1)].p, line[Math.max(0, k - 1)].p));
/** Un filet posé sur la peau : une bande sans épaisseur. */
function stripe(b: Builder, line: readonly Spot[], wide: number, up: number): void {
  const rows = line.map((q, k) => {
    const side = unit(cross(q.n, heading(line, k)));
    return [-1, 1].map((x) => [0, 1, 2].map((i) => q.p[i] + side[i] * x * wide * 0.5 + q.n[i] * up) as unknown as Vec3);
  });
  for (let k = 1; k < rows.length; k++) lay(b, [rows[k - 1][0], rows[k - 1][1], rows[k][1], rows[k][0]], line[k].n);
}
/** Une sangle plate, un peu épaisse. `ink` reçoit la bande, de -1 à 1, et le maillon. */
function ribbon(b: Builder, line: readonly Spot[], wide: number, up: number, ink: (band: number, k: number) => void, low = 0): void {
  const rows = line.filter((_, k) => !far() || k % 2 === 0 || k === line.length - 1).map((q, k, all) => {
    const side = unit(cross(q.n, heading(all, k)));
    const go = (x: number, h: number): Vec3 => [0, 1, 2].map((i) => q.p[i] + side[i] * x * wide * 0.5 + q.n[i] * h) as unknown as Vec3;
    return { n: q.n, side, at: far() ? [go(-1, up), go(1, up)] : [go(-1.12, low), go(-0.86, up), go(0.86, up), go(1.12, low)] };
  });
  for (let k = 1; k < rows.length; k++) {
    const [p, q] = [rows[k - 1], rows[k]];
    for (let i = 1; i < p.at.length; i++) {
      const band = far() ? 0 : i - 2;
      ink(band, k);
      lay(b, [p.at[i - 1], p.at[i], q.at[i], q.at[i - 1]], [0, 1, 2].map((c) => p.n[c] + p.side[c] * band * 1.4) as unknown as Vec3);
    }
  }
}
const cord = (b: Builder, line: readonly Vec3[], r: number, hue = '#e0c68e', around = 4): void =>
  void b.use(hue, MATT).tube(far() ? line.filter((_, k) => k % 2 === 0 || k === line.length - 1) : line, r, around);
/** Une forme tournée ; de loin, un profil plus simple. */
const turned = (b: Builder, profile: ReadonlyArray<readonly [number, number]>, sides = 8): void =>
  void b.lathe(far() && profile.length > 3 ? profile.filter((_, k) => k % 2 === 0 || k === profile.length - 1) : profile, sides);
/** Un gland, pendu en y = 0. */
const tassel = (b: Builder, long: number, hue: () => void, knob: string): void => {
  hue();
  b.lathe([[0, -long], [long * 0.27, -long * 0.94], [long * 0.12, -long * 0.3]], 4);
  if (!far()) b.use(knob, GLOSS).lathe([[long * 0.19, -long * 0.3], [0, 0]], 4);
};
/** Un clou rond. */
const stud = (b: Builder, at: Spot, way: Vec3, r: number, hue: string, h: number): void => stand(b, at, way, () => b.use(hue, METAL).lathe([[r, 0], [0, r]], 5), h);
/** Un panache : des plumes souples, à la couleur, qui retombent vers l'arrière. */
const plume = (b: Builder, root: Vec3, s: number): void => {
  for (const [x, z, k] of far() ? [[0, 0, 1.15]] : [[0, 0, 1.15], [-0.06, -0.006, 0.8], [0.06, -0.006, 0.8]]) {
    const at = (dx: number, y: number, dz: number): Vec3 => [root[0] + dx * s, root[1] + y * k * s, root[2] + dz * s];
    stem(b, [at(0, 0, 0), at(x * 0.4, 0.07, z + 0.022), at(x * 0.9, 0.125, z + 0.004), at(x * 1.4, 0.128, z - 0.05), at(x * 1.6, 0.09, z - 0.09)], (u) => 0.005 * s + 0.018 * s * Math.sin(Math.PI * u ** 0.65), (u) => (u < 0.12 ? CREAM : x ? FOLD : WHITE), { around: x ? 4 : 5, steps: 1, finish: TEAM });
  }
};
/** Une bague : un jonc rond. */
const hoop = (b: Builder, r: number, high: number, thick: number, sides = 7): void => void b.lathe([[r, -high], [r + thick, 0], [r, high]], sides);
/** Les petits ornements se contentent d'un bouton. */
const tiny = (r: number): boolean => far() || r < 0.0176;
const knob = (b: Builder, r: number, rim: string, heart: () => void): void => {
  b.use(rim, GLOSS).lathe([[r, 0], [r * 0.72, r * 0.3]], 7);
  heart();
  b.lathe([[r * 0.76, r * 0.28], [0, r * 0.56]], 7);
};
/** Une boîte posée sur son pied. */
const chest = (b: Builder, [x, y, z]: Vec3, [w, h, d]: Vec3, bevel = 0, taper = 1): void =>
  void b.move(x, y, z, () => b.box(w, h, d, { bevel, taper, taperZ: 1 }));

// ------------------------------------------------------- les trousses

/**
 * Où l'on s'assied. La selle se dessine à la taille de celui qui monte : l'origine est le creux de l'assise, `g` l'échelle ;
 * `rear` et `fore` disent jusqu'où elle va, `foot` l'écart de ses pieds sur la peau, de travers,
 * et `heel` jusqu'où ils reculent : derrière, la bête plie ; `belly` de combien ses flancs se creusent, et `skirt` les couvre d'un quartier à la couleur du joueur.
 */
interface Seat { skin: Skin; y: number; z: number; g: number; rear: number; fore: number; foot: number; up: number; heel: number; belly?: number; skirt?: boolean }
/** Un rang d'une selle : place, hauteur, demi-largeur, et de combien les bords tombent. Sans hauteur, il est au ras de la peau. */
type Rung = readonly [z: number, y: number | null, wide: number, drop?: number];
const seated = (b: Builder, { y, z, g }: Seat, draw: () => void): void => void b.move(0, y, z, () => b.size(g, g, g, draw));
/** La coque d'une selle, des pieds de derrière à ceux de devant ; `ink` reçoit le côté (flanc, assise) et le rang, `trim` borde le bas. */
function shell(b: Builder, seat: Seat, rungs: readonly Rung[], ink: (flank: boolean, k: number) => void, trim: string): void {
  const { skin, y, z, g, foot, up, heel, belly = 0.6 } = seat;
  const down = (c: number, at: number): Vec3 => {
    const t = Math.max(heel, z + at * g);
    const p = lift(skin(c * foot, t), up);
    return [p[0] / g, (p[1] - y) / g, (t - z) / g];
  };
  const cols = far() ? [-1, 0, 1] : [-1, -0.55, 0, 0.55, 1];
  const rows = rungs.filter((_, k) => !far() || k === 0 || k === rungs.length - 1 || k % 2 === 1).map(([at, high, wide, drop = 0.03]): Vec3[] => {
    const [l, r] = [down(-1, at), down(1, at)];
    if (high === null) return [l, ...cols.map((c) => down(c * 0.8, at)), r];
    const swell = (s: number, q: Vec3): Vec3 => [lerp(s * wide, q[0], belly), lerp(high - drop, q[1], 0.55), lerp(at, q[2], 0.55)];
    return [l, ...(far() ? [] : [swell(-1, l)]), ...cols.map((c): Vec3 => [c * wide, high - drop * c * c, at]), ...(far() ? [] : [swell(1, r)]), r];
  });
  const count = Math.max(...rows.map((r) => r.length));
  // Un rang au ras de la peau a moins de points : ses bouts se répètent.
  const even = rows.map((r) => (r.length === count ? r : [r[0], ...r, r[r.length - 1]]));
  seated(b, seat, () => { for (let k = 1; k < even.length; k++) for (let i = 1; i < count; i++) {
    const flank = i <= (count - cols.length) / 2 || i > count - 1 - (count - cols.length) / 2;
    ink(flank, k);
    const quad = [even[k - 1][i - 1], even[k - 1][i], even[k][i], even[k][i - 1]];
    const heart = [0, 1, 2].map((c) => quad.reduce((s, p) => s + p[c], 0) / 4) as unknown as Vec3;
    lay(b, quad, [heart[0] * 1.4, heart[1] + 0.12, k === 1 ? -0.5 : k === even.length - 1 ? 0.5 : 0]);
  } });
  // Le quartier : d'une selle haute, il cache le flanc et porte la couleur.
  if (seat.skirt) seated(b, seat, () => {
    const inner = rungs.filter(([, high], k) => high !== null && k > 1 && k < rungs.length - 2);
    for (const s of SIDES) {
      const [hi, lo] = [0.16, 0.86].map((f) => inner.map(([at, high, wide, drop = 0.03]): Vec3 => {
        const q = down(s, at);
        const mid: Vec3 = [lerp(s * wide, q[0], belly), lerp((high ?? 0) - drop, q[1], 0.55), lerp(at, q[2], 0.55)];
        const [p, o, u] = f < 0.55 ? [[s * wide, (high ?? 0) - drop, at] as Vec3, mid, f / 0.55] : [mid, q, (f - 0.55) / 0.45];
        return [lerp(p[0], o[0], u) + s * 0.014, lerp(p[1], o[1], u), lerp(p[2], o[2], u)];
      }));
      for (let k = 1; k < inner.length; k++) lay(dyed(b, k % 2 ? WHITE : '#f4ebe2'), [hi[k - 1], hi[k], lo[k], lo[k - 1]], [s, 0.2, 0]);
      if (!far()) b.use(trim, MATT).tube([hi[0], lo[0], lo[lo.length >> 1], lo[lo.length - 1], hi[hi.length - 1]], 0.008, 3);
    }
  });
  if (!far()) for (const s of SIDES) stripe(b.use(trim, MATT), rungs.map(([at]) => Math.max(heel, z + at * g)).filter((t, k, all) => k && k < all.length - 1 && t > all[k - 1]).map((t) => skin(s * foot, t)), 0.03 * g, up + 0.004 * g);
}

/** Ce que sait faire une époque. `r` : la taille d'un ornement ; `g` : l'échelle de la monture. */
interface Kit {
  rug: (b: Builder, skin: Skin, cut: Cut, g: number) => void;
  belt: (b: Builder, skin: Skin, path: Path, wide: number, count?: number) => void;
  gem: (b: Builder, at: Spot, way: Vec3, r: number) => void;
  plate: (b: Builder, skin: Skin, cut: Cut, up: number, g: number) => void;
  saddle: (b: Builder, seat: Seat) => void;
}

// ---- 1, la pierre : peau, corde, os, coquillages

const HIDE = '#d2a46c';
const TAN = '#a8713f';
const PELT = ['#7d5434', '#a87848', '#d8b484'] as const;
const IVORY = '#f6ead0';
const CORD = '#e4cc96';
/** Une coquille Saint-Jacques : des côtes en éventail, à plat, la charnière en arrière. */
const scallop = (b: Builder, r: number, hues: readonly [string, string] = ['#fff0dc', '#f2b494']): void => {
  const n = tiny(r) ? 5 : 8;
  const rim = (k: number): Vec3 => {
    const a = lerp(-2.2, 2.2, k / n);
    return [Math.sin(a) * r, k % 2 ? r * 0.18 : r * 0.02, Math.cos(a) * r * 0.95];
  };
  for (let k = 0; k < n; k++) {
    const [p, q] = [rim(k), rim(k + 1)];
    const half = ([x, y, z]: Vec3): Vec3 => [x * 0.55, y + r * 0.34, z * 0.55 - r * 0.2];
    lay(b.use(hues[1], GLOSS), [half(p), half(q), [0, r * 0.22, -r * 0.72]], [0, 1, 0]);
    lay(b.use(hues[0], GLOSS), [p, q, half(q), half(p)], [0, 1, 0]);
  }
};
/** Un os, couché le long de z. */
const bone = (b: Builder, long: number, r: number): void => {
  const half = long / 2;
  cover(b.use(IVORY, GLOSS), round([[-half, 0, 0, 0], [-half * 0.86, 0, r * 1.9, r * 1.5], [-half * 0.6, 0, r, r], [half * 0.6, 0, r, r], [half * 0.86, 0, r * 1.9, r * 1.5], [half, 0, 0, 0]]), IVORY, { sides: 6, steps: 1, finish: GLOSS });
};
const STONE: Kit = {
  rug: (b, skin, cut, g) => {
    // Une peau n'est jamais coupée droit.
    const worn: Cut = { ...cut, at: (u, v) => {
      const [s, t] = cut.at(u, v);
      return [s * (1 + 0.05 * Math.sin(v * 13 + 1) + 0.03 * Math.sin(v * 29)), t + 0.012 * g * Math.sin(u * 21) * (v > 0.5 ? 1 : -1)];
    } };
    const [us, vs] = [bands(cut.n, 0.07), bands(cut.m, 0.09)];
    cloth(b, skin, worn, us, vs, 0.015 * g, (u, v) => (u < 0.07 || u > 0.93 || v < 0.09 || v > 0.91 ? b.use(HIDE, MATT) : dyed(b, Math.sin(u * 19) + Math.sin(v * 11 + u * 5) > 0.7 ? '#ece0d4' : WHITE)), () => b.use(TAN, MATT));
    // La fourrure dépasse sur les flancs.
    const n = far() ? 3 : 7;
    for (const e of [0, 1]) for (let k = 0; k < n; k++) {
      const q = skin(...worn.at(e, (k + 0.5) / n));
      b.use(PELT[k % 3], { vary: 0.08, snow: 0.2 }).blade(lift(q, 0.006 * g), [q.n[0] * 0.25, -1, (k % 2 ? 0.15 : -0.1)], 0.075 * g * (0.8 + b.random() * 0.4), 0.06 * g * (far() ? 1.8 : 1), q.n);
    }
    if (far()) return;
    // Des points à l'argile blanche.
    for (const e of [0.13, 0.87]) for (let k = 0; k < 4; k++) {
      const q = skin(...worn.at(e, (k + 0.7) / 4.4));
      dab(b.use(IVORY, FLAT), { p: lift(q, 0.013 * g), n: q.n }, (k % 2 ? 0.0095 : 0.015) * g, 1, 6);
    }
  },
  belt: (b, skin, path, wide, count = 10) => {
    const line = trail(skin, path, count);
    cord(b, line.map((q) => lift(q, wide * 0.24)), wide * 0.32, CORD, 3);
    // Un nœud de lanière de loin en loin.
    if (!far()) for (let k = 2; k < line.length - 1; k += 5) stand(b, line[k], heading(line, k), () => b.use(TAN, MATT).pitch(Math.PI / 2, () => hoop(b, wide * 0.28, wide * 0.4, wide * 0.2, 5)), wide * 0.24);
  },
  gem: (b, at, way, r) => stand(b, at, way, () => scallop(b, r), r * 0.1),
  plate: (b, skin, cut, up, g) => {
    // Des lames d'os rabotées, liées d'une corde.
    const rows = far() ? 1 : 3;
    for (let k = 0; k < rows; k++) {
      const lame: Cut = { ...cut, at: (u, v) => cut.at(lerp(0.04 * (k % 2), 1 - 0.05 * ((k + 1) % 2), u), (k + v * 0.92) / rows) };
      cloth(b, skin, lame, far() ? [0, 1] : [0, 0.5, 1], [0, 0.5, 1], (u, v) => up + 0.024 * g * Math.sin(Math.PI * v) * Math.sin(Math.PI * lerp(0.12, 0.88, u)), () => b.use(k % 2 ? '#ead9b4' : IVORY, { vary: 0.05, snow: 0.1 }), () => b.use('#cdb58a', MATT));
      if (!far() && k) for (const u of [0.2, 0.8]) stand(b, skin(...lame.at(u, 0)), [0, 0, 1], () => b.use(CORD, MATT).size(0.7, 0.8, 1.7, () => b.lathe([[0.024 * g, 0], [0, 0.026 * g]], 5)), up + 0.004 * g);
    }
  },
  saddle: (b, seat) => {
    const [r, f] = [seat.rear, seat.fore];
    shell(b, seat, [[r + 0.02, null, 0], [r + 0.015, 0.05, 0.11], [r + 0.07, 0.04, 0.1], [-0.02, 0.0, 0.085, 0.02], [f - 0.08, 0.018, 0.075], [f - 0.02, 0.03, 0.06], [f - 0.01, null, 0]], (flank, k) => (flank ? b.use(k % 2 ? HIDE : mix(HIDE, TAN, 0.3), MATT) : b.use(PELT[2], { vary: 0.06, snow: 0.1 })), PELT[1]);
    seated(b, seat, () => {
      // Deux fourrures roulées, liées aux bouts ; devant, deux cornes d'os où se tenir.
      const roll = (z: number, y: number, r: number, wide: number, hue: string): void => {
        b.use(hue, { vary: 0.05, snow: 0.1 }).move(0, y, z, () => b.roll(Math.PI / 2, () => turned(b, [[0, -wide - 0.012], [r * 0.8, -wide], [r * 1.05, 0], [r * 0.8, wide], [0, wide + 0.012]], 7)));
        if (!far() && hue === PELT[0]) for (const s of SIDES) b.use(CORD, MATT).move(s * wide * 0.55, y, z, () => b.roll(Math.PI / 2, () => hoop(b, r * 0.98, 0.014, r * 0.14, 7)));
      };
      roll(r + 0.035, 0.065, 0.044, 0.12, PELT[0]);
      roll(f - 0.035, 0.03, 0.03, 0.085, PELT[1]);
      for (const s of SIDES) stem(b, [[s * 0.045, 0.01, f - 0.03], [s * 0.075, 0.085, f - 0.02], [s * 0.05, 0.15, f + 0.005]], (u) => 0.02 * (1 - u) ** 0.55, (u) => ramp([[0, '#d9bf8e'], [0.6, IVORY]], u), { around: 5, finish: GLOSS });
    });
  },
};

// ---- 2, le bronze : tapis tissé, disques, cornières, pompons

const BRONZE = '#d08a3a';
const SHINE = '#f3c26a';
const DEEP = '#a4622b';
const LINEN = '#f8ead0';
const OCHRE = '#e6a93e';
const INK = '#5a352a';
/** Un disque à bossette et à rebord, couché. */
const disc = (b: Builder, r: number, hues: readonly [string, string] = [BRONZE, SHINE], sides = 8): void => {
  if (tiny(r)) return knob(b, r, hues[0], () => b.use(hues[1], GLOSS));
  b.use(hues[1], GLOSS).lathe([[r, 0], [r * 0.86, r * 0.22]], sides);
  b.use(hues[0], GLOSS).lathe([[r * 0.86, r * 0.22], [r * 0.4, r * 0.12]], sides);
  b.use(hues[1], GLOSS).lathe([[r * 0.42, r * 0.1], [r * 0.3, r * 0.36], [0, r * 0.46]], 7);
};
const BRONZED: Kit = {
  rug: (b, skin, cut, g) => {
    const us = far() ? [0, 0.17, 0.5, 0.83, 1] : [0, 0.05, 0.11, 0.17, 0.33, 0.5, 0.67, 0.83, 0.89, 0.95, 1];
    const out = (u: number): number => Math.min(u, 1 - u);
    cloth(b, skin, cut, us, bands(cut.m, 0.08), 0.014 * g, (u, v) => {
      if (out(u) < 0.05) return void b.use(LINEN, MATT);
      if (out(u) < 0.11) return void b.use(INK, MATT);
      if (out(u) < 0.17) return void b.use(OCHRE, MATT);
      if (v < 0.08 || v > 0.92) return void b.use(LINEN, MATT);
      dyed(b);
    }, () => b.use(INK, MATT));
    // Une rangée de dents de loup, des losanges, et des pompons au bord.
    const n = far() ? 0 : cut.m + 2;
    for (const e of SIDES) {
      const x = (u: number): number => (e < 0 ? u : 1 - u);
      for (let k = 0; k < n; k++) {
        const [v0, v1] = [lerp(0.09, 0.91, k / n), lerp(0.09, 0.91, (k + 1) / n)];
        patch(b.use(LINEN, FLAT), skin, cut, [[x(0.172), v0], [x(0.172), v1], [x(0.235), (v0 + v1) / 2]], 0.018 * g);
      }
      const many = far() ? 2 : 3;
      for (let k = 0; k < many; k++) {
        const q = skin(...cut.at(x(0), (k + 0.5) / many));
        b.move(...lift(q, 0.008 * g), () => tassel(b, 0.085 * g, () => (k % 2 ? b.use(OCHRE, MATT) : dyed(b)), SHINE));
      }
    }
  },
  belt: (b, skin, path, wide, count = 10) => {
    const line = trail(skin, path, count);
    ribbon(b, line, wide, wide * 0.26, (band, k) => b.use(band ? INK : k % 2 ? OCHRE : LINEN, MATT));
    if (!far()) for (let k = 2; k < line.length - 1; k += 3) stud(b, line[k], heading(line, k), wide * 0.32, SHINE, wide * 0.24);
  },
  gem: (b, at, way, r) => stand(b, at, way, () => disc(b, r)),
  plate: (b, skin, cut, up, g) => {
    // Une cornière de bronze : des écailles en tuiles sur une bande de cuir.
    cloth(b, skin, cut, bands(cut.n, 0), bands(cut.m, 0), up, () => b.use(DEEP, MATT), () => b.use(INK, MATT));
    const [cols, rows] = far() ? [2, 1] : [3, 3];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols + (j % 2); i++) {
      const u0 = (i - (j % 2) * 0.5) / cols;
      const [a, z] = [clamp(u0 + 0.02, 0, 1), clamp(u0 + 1 / cols - 0.02, 0, 1)];
      if (z - a < 0.05) continue;
      const [top, low] = [(rows - j) / rows, Math.max(0, (rows - j - 1.25) / rows)];
      const on = (u: number, v: number, h: number): Vec3 => lift(skin(...cut.at(u, v)), up + h * g);
      const mid = (a + z) / 2;
      const out = skin(...cut.at(mid, (top + low) / 2)).n;
      const [tl, tr, l, r, tip] = [on(a, top, 0.004), on(z, top, 0.004), on(a, lerp(top, low, 0.65), 0.02), on(z, lerp(top, low, 0.65), 0.02), on(mid, low, 0.027)];
      const ridge = on(mid, lerp(top, low, 0.5), 0.034);
      const hue = (i + j) % 2 ? BRONZE : mix(BRONZE, SHINE, 0.4);
      for (const f of [[tl, tr, ridge], [tl, ridge, l], [tr, r, ridge], [l, ridge, tip], [ridge, r, tip]]) lay(b.use(hue, { vary: 0.05, snow: 0 }), f, out);
    }
  },
  saddle: (b, seat) => {
    const [r, f] = [seat.rear, seat.fore];
    shell(b, seat, [[r + 0.02, null, 0], [r + 0.01, 0.04, 0.115], [r + 0.045, 0.045, 0.115], [-0.02, 0.0, 0.09, 0.02], [f - 0.045, 0.035, 0.09], [f - 0.01, 0.028, 0.09], [f - 0.015, null, 0]], (flank, k) => (flank ? b.use(k % 2 ? '#b5713a' : '#a8642f', MATT) : k === 3 || k === 4 ? dyed(b, '#f4ebe2') : b.use(LINEN, MATT)), SHINE);
    // Quatre cornes de cuir coiffées de bronze : elles tiennent les cuisses sans étriers.
    seated(b, seat, () => {
      for (const s of SIDES) for (const [z, lean, w] of [[r + 0.025, -0.035, 0.1], [f - 0.03, 0.03, 0.078]] as const) {
        stem(b, [[s * w * 0.86, 0.0, z], [s * w, 0.075, z + lean * 0.4], [s * w * 1.04, 0.125, z + lean]], (u) => 0.036 * (1 - u * 0.28), '#b5713a', { around: 6, steps: 0.5 });
        b.move(s * w * 1.04, 0.115, z + lean, () => { b.use(SHINE, GLOSS); turned(b, [[0.032, -0.012], [0.034, 0.012], [0, 0.036]], 7); });
      }
      if (!far()) for (const s of SIDES) b.move(s * 0.122, -0.03, r + 0.02, () => b.roll(-s * 1.2, () => disc(b, 0.0175)));
    });
  },
};

// ---- 3, le Moyen Âge : étoffe, acier, arçons

const STEEL = '#9aa8b6';
const BRIGHT = '#c3ced8';
const SHADOW = '#6d7a88';
const BRASS = '#e6b04a';
const OXBLOOD = '#7c3f2c';
const CREAM = '#fbf0d8';
const METAL: Finish = { vary: 0.025, snow: 0 };
const MEDIEVAL: Kit = {
  rug: (b, skin, cut, g) => {
    const lined = (u: number, v: number): boolean => Math.min(u, 1 - u) < 0.06 || v < 0.07 || v > 0.93;
    cloth(b, skin, cut, bands(cut.n, 0.06), bands(cut.m, 0.07), 0.014 * g, (u, v) => (lined(u, v) ? b.use(BRASS, MATT) : dyed(b)), () => b.use(CREAM, MATT));
    const n = far() ? 3 : 5;
    for (const e of SIDES) {
      // Le bas est taillé en languettes, blanches et teintes.
      const x = (u: number): number => (e < 0 ? u : 1 - u);
      const [s0] = cut.at(x(0), 0.5);
      const drop = 0.075 * g / (Math.abs(s0) > 0.7 ? 0.15 : 1.5);
      for (let k = 0; k < n; k++) {
        const on = (f: number, down: number): Spot => {
          const [s, t] = cut.at(x(0), (k + f) / n);
          return skin(s + Math.sign(s) * down * drop, t);
        };
        const tag = [on(0.04, 0), on(0.96, 0), on(0.96, 0.62), on(0.5, 1), on(0.04, 0.62)];
        lay(k % 2 ? b.use(CREAM, MATT) : dyed(b), tag.map((q) => lift(q, 0.012 * g)), tag[0].n);
      }
      if (far()) continue;
      // Des losanges blancs semés sur le flanc.
      for (const [u, v] of [[0.13, 0.28], [0.13, 0.72], [0.215, 0.5]]) {
        patch(b.use(CREAM, FLAT), skin, cut, [[x(u - 0.04), v], [x(u), v - 0.1], [x(u + 0.04), v], [x(u), v + 0.1]], 0.018 * g);
      }
    }
  },
  belt: (b, skin, path, wide, count = 10) => {
    const line = trail(skin, path, count);
    ribbon(b, line, wide, wide * 0.24, (band) => b.use(band ? mix(OXBLOOD, '#000000', 0.2) : OXBLOOD, MATT));
    if (!far()) for (let k = 1; k < line.length - 1; k += 3) stud(b, line[k], heading(line, k), wide * 0.28, BRASS, wide * 0.22);
  },
  gem: (b, at, way, r) => stand(b, at, way, () => {
    // Une rosette de laiton, un cœur teint.
    if (tiny(r)) return knob(b, r, BRASS, () => dyed(b));
    b.use(BRASS, METAL).lathe([[r, 0], [r * 0.92, r * 0.2], [r * 0.55, r * 0.26]], 10);
    dyed(b).lathe([[r * 0.56, r * 0.22], [r * 0.4, r * 0.42], [0, r * 0.52]], 7);
  }),
  plate: (b, skin, cut, up, g) => {
    // Des lames d'acier qui se recouvrent, arête au milieu, ourlées de laiton et rivetées.
    const rows = far() ? 1 : 3;
    for (let k = 0; k < rows; k++) {
      const lame: Cut = { ...cut, at: (u, v) => cut.at(u, Math.min(1, (k + v * 1.12) / rows)) };
      cloth(b, skin, lame, [0, 0.5, 1], far() ? [0, 1] : [0, 0.22, 1], (u, v) => up + g * (0.008 + 0.02 * (1 - Math.abs(2 * u - 1)) + 0.012 * (1 - v)), (u, v) => (v < 0.22 && !far() ? b.use(BRASS, METAL) : b.use(u < 0.5 ? BRIGHT : STEEL, METAL)), () => b.use(SHADOW, METAL));
      if (!far() && k === 0) for (const u of [0.16, 0.84]) stud(b, skin(...lame.at(u, 0.62)), [0, 0, 1], 0.014 * g, BRASS, up + 0.018 * g);
    }
  },
  saddle: (b, seat) => {
    const [r, f] = [seat.rear, seat.fore];
    shell(b, seat, [[r + 0.02, null, 0], [r + 0.02, 0.05, 0.105], [r + 0.06, 0.035, 0.1], [-0.02, 0.0, 0.085, 0.02], [f - 0.07, 0.02, 0.08], [f - 0.02, 0.04, 0.085], [f - 0.01, null, 0]], (flank, k) => (flank ? b.use(k % 2 ? OXBLOOD : mix(OXBLOOD, '#000000', 0.12), MATT) : b.use('#94513a', MATT)), BRASS);
    // Deux hauts arçons, comme un petit château : bordés de laiton, peints à la couleur.
    const bow = (z: number, wide: number, high: number, lean: number, face: number): void => void b.move(0, -0.045, z, () => b.pitch(lean, () => {
      const n = far() ? 5 : 8;
      const arc = (k: number, m: number): Vec3 => {
        const a = lerp(-1.92, 1.92, k / n);
        return [Math.sin(a) * wide * m, high * 0.36 + Math.cos(a) * high * 0.64 * m, 0];
      };
      const rim = Array.from({ length: n + 1 }, (_, k) => arc(k, 1));
      b.use(OXBLOOD, MATT).slab(rim.map(([x, y]) => [-x, y] as const), 0.03);
      lay(dyed(b), Array.from({ length: n + 1 }, (_, k): Vec3 => { const p = arc(k, 0.8); return [p[0], p[1], face * 0.0165]; }), [0, 0, face]);
      b.use(BRASS, METAL).tube(rim, 0.013, 3);
      if (!far()) stand(b, { p: [0, high * 0.42, face * 0.017], n: [0, 0, face] }, [0, 1, 0], () => b.use(BRASS, METAL).lathe([[0.024, 0], [0.018, 0.012], [0, 0.016]], 7));
    }));
    seated(b, seat, () => {
      bow(r + 0.005, 0.135, 0.215, -0.2, -1);
      bow(f + 0.0, 0.098, 0.17, 0.16, 1);
    });
  },
};

// ---- 4, l'industrie : cuir et laiton rivetés

const LEATHER = '#8c5531';
const SADDLE = '#a96a3a';
const BROWN = '#56351f';
const GILT = '#f4cb66';
const BRASSY = '#d79f38';
const IRON = '#454c53';
const LAMP = '#ffc257';
const INDUSTRY: Kit = {
  rug: (b, skin, cut, g) => {
    const lined = (u: number, v: number): boolean => Math.min(u, 1 - u) < 0.075 || v < 0.09 || v > 0.91;
    cloth(b, skin, cut, bands(cut.n, 0.075), bands(cut.m, 0.09), 0.015 * g, (u, v) => (lined(u, v) ? b.use(LEATHER, MATT) : dyed(b)), () => b.use(BROWN, MATT));
    if (far()) return;
    // Une ganse claire, des coins de laiton, un clou de loin en loin.
    for (const e of SIDES) {
      const x = (u: number): number => (e < 0 ? u : 1 - u);
      stripe(b.use(GILT, MATT), trail((s, t) => skin(...cut.at(s, t)), [[x(0.12), 0.14], [x(0.12), 0.86]], 4), 0.014 * g, 0.019 * g);
      for (const v of [0, 1]) {
        const y = (q: number): number => (v ? 1 - q : q);
        patch(b.use(BRASSY, METAL), skin, cut, [[x(0), y(0)], [x(0.12), y(0)], [x(0.05), y(0.12)], [x(0), y(0.24)]], 0.021 * g);
        stud(b, skin(...cut.at(x(0.035), y(0.07))), [0, 0, 1], 0.013 * g, GILT, 0.02 * g);
      }
      stud(b, skin(...cut.at(x(0.037), 0.5)), [0, 0, 1], 0.012 * g, GILT, 0.015 * g);
    }
  },
  belt: (b, skin, path, wide, count = 10) => {
    const line = trail(skin, path, count);
    ribbon(b, line, wide, wide * 0.24, (band) => b.use(band ? BROWN : LEATHER, MATT));
    // Une boucle carrée, dont on voit le cuir au milieu.
    const k = Math.round(count * 0.3);
    if (!far() && count > 5) stand(b, line[k], heading(line, k), () => b.use(GILT, METAL).lathe([[wide * 0.98, 0], [wide * 0.92, wide * 0.42], [wide * 0.58, wide * 0.42], [wide * 0.54, wide * 0.2]], 4, { smooth: false, spin: Math.PI / 4 }));
  },
  gem: (b, at, way, r) => stand(b, at, way, () => {
    if (tiny(r)) return knob(b, r, BRASSY, () => b.use(GILT, METAL));
    b.use(BRASSY, METAL).lathe([[r, 0], [r * 0.94, r * 0.26], [r * 0.7, r * 0.32]], 9);
    b.use(IRON, METAL).lathe([[r * 0.7, r * 0.3], [r * 0.44, r * 0.2]], 9);
    b.use(GILT, METAL).lathe([[r * 0.46, r * 0.18], [0, r * 0.5]], 7);
  }),
  plate: (b, skin, cut, up, g) => {
    // Une tôle de laiton bombée sur un cuir, des rivets tout autour.
    cloth(b, skin, cut, bands(cut.n, 0), [0, 1], up, () => b.use(BROWN, MATT), () => b.use(BROWN, MATT));
    const tin: Cut = { ...cut, at: (u, v) => cut.at(lerp(0.07, 0.93, u), lerp(0.08, 0.92, v)) };
    const grid = far() ? [0, 1] : [0, 0.14, 0.86, 1];
    cloth(b, skin, tin, grid, grid, (u, v) => up + g * (0.012 + 0.026 * Math.min(1, 5 * Math.min(u, 1 - u, v, 1 - v))), (u, v) => b.use(Math.min(u, 1 - u, v, 1 - v) < 0.14 ? GILT : BRASSY, METAL), () => b.use('#9a6a26', METAL), up);
    if (!far()) for (const [u, v] of [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]]) stud(b, skin(...tin.at(u, v)), [0, 0, 1], 0.015 * g, IRON, up + 0.018 * g);
  },
  saddle: (b, seat) => {
    const [r, f] = [seat.rear, seat.fore];
    shell(b, seat, [[r + 0.02, null, 0], [r - 0.005, 0.1, 0.105, 0.05], [r + 0.025, 0.105, 0.1, 0.05], [r + 0.075, 0.025, 0.105, 0.02], [0.0, 0.0, 0.085, 0.02], [f - 0.07, 0.022, 0.07], [f - 0.02, 0.06, 0.05, 0.03], [f - 0.005, 0.045, 0.045], [f - 0.01, null, 0]], (flank, k) => (flank ? b.use(k % 2 ? LEATHER : mix(LEATHER, BROWN, 0.25), MATT) : k === 2 || k === 7 ? b.use(BROWN, MATT) : b.use(SADDLE, MATT)), GILT);
    seated(b, seat, () => {
      // Le pommeau de laiton, un jonc sur le troussequin, des clous.
      b.use(GILT, METAL).move(0, 0.05, f - 0.02, () => turned(b, [[0.015, 0], [0.014, 0.032], [0.035, 0.046], [0, 0.064]], 8));
      b.use(BRASSY, METAL).tube([-1, -0.5, 0, 0.5, 1].map((c): Vec3 => [c * 0.106, 0.108 - 0.05 * c * c, r + 0.01]), 0.011, 4);
      if (!far()) for (const s of SIDES) for (const z of [r + 0.05, f - 0.05]) stud(b, { p: [s * 0.1, -0.012, z], n: unit([s, 0.5, 0]) }, [0, 0, 1], 0.013, GILT, 0.004);
    });
  },
};

// ---- 5, l'atome : molleton, toile, plastique et chrome

const SHELLAC = '#fbf1dd';
const MINT = '#8fd3c0';
const CANVAS = '#c2b083';
const KHAKI = '#94875c';
const CHROME = '#c6d2da';
const RUBBER = '#454c57';
const RAY = '#a4ec72';
const ATOMIC: Kit = {
  rug: (b, skin, cut, g) => {
    cloth(b, skin, cut, bands(cut.n, 0.05), bands(cut.m, 0.07), 0.016 * g, (u, v) => (Math.min(u, 1 - u) < 0.05 || v < 0.07 || v > 0.93 ? b.use(SHELLAC, MATT) : far() && dyed(b)), () => b.use(CANVAS, MATT));
    if (far()) return;
    // Le molleton : des coussins piqués en quinconce, quatre pentes chacun.
    const [n, m] = [cut.n, Math.max(2, Math.round(cut.m * 0.8))];
    const on = (u: number, v: number, h: number): Spot => {
      const q = skin(...cut.at(lerp(0.05, 0.95, u), lerp(0.07, 0.93, v)));
      return { p: lift(q, h * g), n: q.n };
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const rim = [on(i / n, j / m, 0.016), on((i + 1) / n, j / m, 0.016), on((i + 1) / n, (j + 1) / m, 0.016), on(i / n, (j + 1) / m, 0.016)];
      const top = on((i + 0.5) / n, (j + 0.5) / m, 0.036);
      for (let k = 0; k < 4; k++) lay(dyed(b, k % 2 ? WHITE : '#f1e8df'), [rim[k].p, rim[(k + 1) % 4].p, top.p], top.n);
    }
  },
  belt: (b, skin, path, wide, count = 10) => {
    const line = trail(skin, path, count);
    ribbon(b, line, wide, wide * 0.2, (band) => b.use(band ? KHAKI : CANVAS, MATT));
    if (!far()) for (const f of count > 7 ? [0.28, 0.72] : [0.5]) {
      const k = Math.round(count * f);
      stand(b, line[k], heading(line, k), () => { b.use(CHROME, GLOSS); chest(b, [0, 0, 0], [wide * 1.35, wide * 0.42, wide * 0.75], 0, 0.85); }, wide * 0.05);
    }
  },
  gem: (b, at, way, r) => stand(b, at, way, () => {
    // Un cataphote dans son cercle de chrome.
    if (tiny(r)) return knob(b, r, CHROME, () => b.use('#ff9d3c', NIGHT));
    b.use(CHROME, GLOSS).lathe([[r, 0], [r * 0.98, r * 0.22], [r * 0.76, r * 0.34]], 9);
    b.use('#ff9d3c', NIGHT).lathe([[r * 0.76, r * 0.32], [r * 0.5, r * 0.52], [0, r * 0.6]], 8);
  }),
  plate: (b, skin, cut, up, g) => {
    // Une coque de plastique menthe, bombée, un jonc de chrome au milieu.
    const [us, vs] = far() ? [[0, 0.5, 1], [0, 1]] : [[0, 0.12, 0.34, 0.66, 0.88, 1], [0, 0.18, 0.5, 0.82, 1]];
    cloth(b, skin, cut, us, vs, (u, v) => up + g * 0.034 * (1 - (2 * u - 1) ** 4) * (1 - (2 * v - 1) ** 4) + 0.006 * g, (u) => b.use(u > 0.34 && u < 0.66 ? SHELLAC : MINT, GLOSS), () => b.use(RUBBER, MATT));
    if (!far()) for (const u of [0.34, 0.66]) stripe(b.use(CHROME, GLOSS), trail((s, t) => skin(...cut.at(s, t)), [[u, 0.16], [u, 0.84]], 2), 0.014 * g, up + 0.044 * g);
  },
  saddle: (b, seat) => {
    const [r, f] = [seat.rear, seat.fore];
    // Une selle de scooter : deux tons, un passepoil, une barre de chrome derrière ; elle pose sur le molleton.
    shell(b, { ...seat, up: seat.up + 0.024 * seat.g }, [[r + 0.025, null, 0], [r + 0.01, 0.065, 0.1, 0.035], [r + 0.05, 0.078, 0.112, 0.035], [r + 0.095, 0.03, 0.112, 0.025], [0.0, 0.0, 0.1, 0.025], [f - 0.075, 0.03, 0.082, 0.025], [f - 0.03, 0.045, 0.062, 0.03], [f - 0.01, 0.015, 0.05], [f - 0.01, null, 0]], (flank, k) => (flank ? b.use(k % 2 ? MINT : mix(MINT, '#ffffff', 0.12), GLOSS) : k > 3 && k < 7 ? b.use(SHELLAC, GLOSS) : dyed(b)), CHROME);
    seated(b, seat, () => {
      b.use(CHROME, GLOSS).tube([[-0.1, -0.01, r + 0.02], [-0.118, 0.07, r - 0.03], [-0.075, 0.125, r - 0.055], [0.075, 0.125, r - 0.055], [0.118, 0.07, r - 0.03], [0.1, -0.01, r + 0.02]], 0.0105, 4);
      if (!far()) for (const s of SIDES) b.use(CHROME, GLOSS).tube([[s * 0.104, -0.028, r + 0.03], [s * 0.106, -0.03, 0.0], [s * 0.07, -0.02, f - 0.03]], 0.007, 3);
    });
  },
};

// ---- 6, les étoiles : céramique et filets de lumière

const BLUSH = '#ecd9c6';
const GLAZE: Finish = { vary: 0, snow: 0.05 };
const STARS: Kit = {
  rug: (b, skin, cut, g) => {
    // Un satin uni, aux coins fondus, bordé de céramique et d'un filet de lumière.
    const soft: Cut = { ...cut, at: (u, v) => {
      const k = Math.abs(2 * u - 1);
      return cut.at(u, lerp(0.5, v, 1 - 0.42 * k ** 6));
    } };
    cloth(b, skin, soft, bands(cut.n + 1, 0.055), bands(cut.m, 0.08), 0.014 * g, (u, v) => (Math.min(u, 1 - u) < 0.055 || v < 0.08 || v > 0.92 ? b.use(CERAMIC, GLAZE) : dyed(b)), () => b.use(BLUSH, GLAZE));
    if (far()) return;
    for (const v of [0.13, 0.87]) stripe(b.use(AQUA, NIGHT), trail((s, t) => skin(...soft.at(s, t)), [[0.09, v], [0.5, v], [0.91, v]], cut.n + 2), 0.013 * g, 0.019 * g);
    for (const u of [0.09, 0.91]) stripe(b.use(AQUA, NIGHT), trail((s, t) => skin(...soft.at(s, t)), [[u, 0.13], [u, 0.87]], 4), 0.013 * g, 0.019 * g);
  },
  belt: (b, skin, path, wide, count = 10) => {
    const line = trail(skin, path, count);
    ribbon(b, line, wide, wide * 0.26, () => b.use(CERAMIC, GLAZE));
    if (!far()) stripe(b.use(AQUA, NIGHT), line, wide * 0.3, wide * 0.3);
  },
  gem: (b, at, way, r) => stand(b, at, way, () => {
    // Une goutte de lumière sertie d'or.
    if (tiny(r)) return knob(b, r, GOLD, () => b.use('#cffff6', LIT));
    b.use(GOLD, GLOSS).lathe([[r, 0], [r * 0.96, r * 0.24], [r * 0.74, r * 0.34]], 9);
    b.use('#cffff6', LIT).lathe([[r * 0.76, r * 0.28], [r * 0.52, r * 0.62], [0, r * 0.74]], 8);
  }),
  plate: (b, skin, cut, up, g) => {
    // Un pétale de céramique, sa nervure de lumière.
    const petal: Cut = { ...cut, at: (u, v) => cut.at(lerp(0.5, u, 1 - 0.62 * (1 - v) ** 3 - 0.25 * v ** 5), v) };
    const [us, vs] = far() ? [[0, 0.5, 1], [0, 0.5, 1]] : [[0, 0.2, 0.5, 0.8, 1], [0, 0.22, 0.6, 1]];
    cloth(b, skin, petal, us, vs, (u, v) => up + g * (0.007 + 0.036 * (1 - (2 * u - 1) ** 2) * Math.sin(Math.PI * lerp(0.12, 0.9, v))), () => b.use(CERAMIC, GLAZE), () => b.use(BLUSH, GLAZE));
    if (!far()) stripe(b.use(AQUA, NIGHT), trail((s, t) => skin(...petal.at(s, t)), [[0.5, 0.08], [0.5, 0.92]], 5).map((q, k) => ({ p: lift(q, up + g * (0.01 + 0.036 * Math.sin(Math.PI * lerp(0.12, 0.9, 0.08 + k * 0.168)))), n: q.n })), 0.014 * g, 0);
  },
  saddle: (b, seat) => {
    const [r, f] = [seat.rear, seat.fore];
    // D'un seul trait : une vague de céramique qui monte derrière et file devant.
    const wave: readonly Rung[] = [[r + 0.03, null, 0], [r - 0.03, 0.15, 0.06, 0.03], [r - 0.008, 0.13, 0.085, 0.035], [r + 0.045, 0.045, 0.112, 0.022], [r + 0.1, 0.01, 0.112, 0.018], [0.0, 0.0, 0.095, 0.018], [f - 0.08, 0.02, 0.075, 0.018], [f - 0.02, 0.06, 0.05, 0.016], [f + 0.025, 0.105, 0.022, 0.008], [f - 0.005, null, 0]];
    shell(b, seat, wave, (flank, k) => (flank || k < 3 || k > 7 ? b.use(CERAMIC, GLAZE) : dyed(b)), AQUA);
    seated(b, seat, () => {
      const line = wave.slice(1, -1);
      for (const s of SIDES) b.use(AQUA, NIGHT).tube(line.map(([z, y, w, drop = 0.03]): Vec3 => [s * (w + 0.003), (y ?? 0) - drop + 0.003, z]), 0.0075, 3);
      b.use('#cffff6', LIT).move(0, 0.112, f + 0.026, () => b.lathe([[0, -0.017], [0.017, 0], [0, 0.017]], 7));
    });
  },
};
const KITS: readonly Kit[] = [STONE, BRONZED, MEDIEVAL, INDUSTRY, ATOMIC, STARS];

// ------------------------------------------------------- ce que l'on emporte

/** Une sacoche à rabat, son dos contre la peau (y vers le dehors, z vers le haut). */
const satchel = (b: Builder, w: number, h: number, d: number, body: string, flap: string, buckle: string): void => {
  b.use(body, MATT);
  chest(b, [0, 0, -h * 0.5], [w, d, h], w * 0.1, 0.9);
  b.use(flap, MATT);
  chest(b, [0, d * 0.32, -h * 0.2], [w * 1.06, d * 0.8, h * 0.52], 0, 0.92);
  if (far()) return;
  b.use(buckle, METAL);
  for (const s of SIDES) chest(b, [s * w * 0.24, d * 1.02, -h * 0.45], [w * 0.12, d * 0.16, h * 0.18]);
};
/** Une couverture roulée en travers, deux courroies. */
const bedroll = (b: Builder, wide: number, r: number, hue: () => void, strap: string): void => void b.roll(Math.PI / 2, () => {
  hue();
  turned(b, [[0, -wide], [r, -wide * 0.95], [r, wide * 0.95], [0, wide]], 8);
  if (far()) return;
  for (const s of SIDES) b.use(strap, MATT).lathe([[r, s * wide * 0.55 - r * 0.24], [r * 1.12, s * wide * 0.55], [r, s * wide * 0.55 + r * 0.24]], 8);
});
/** Une lanterne de laiton, pendue en y = 0. */
const lantern = (b: Builder, s: number): void => void b.size(s, s, s, () => {
  b.use(BRASSY, METAL).lathe([[0.042, -0.056], [0.012, -0.022], [0, 0]], 7);
  b.use(LAMP, LIT).lathe([[0.024, -0.12], [0.035, -0.088], [0.026, -0.056]], 7);
  b.use(BRASSY, METAL).lathe([[0, -0.142], [0.036, -0.138], [0.034, -0.116]], 7);
  if (!far()) for (let k = 0; k < 3; k++) b.turn(k * TAU / 3, () => b.tube([[0, -0.12, 0.036], [0, -0.055, 0.04]], 0.0045, 3));
});
/** Le poste de radio : une grille, un cadran allumé, une antenne souple et son fanion. */
const radio = (b: Builder, s: number, whip: number): void => void b.size(s, s, s, () => {
  b.use(MINT, GLOSS);
  chest(b, [0, 0, 0], [0.13, 0.095, 0.07], 0.014);
  b.use(SHELLAC, GLOSS);
  chest(b, [0, 0.014, -0.032], [0.11, 0.066, 0.012]);
  b.use(RUBBER, GLOSS);
  for (const y of far() ? [0.03] : [0.022, 0.036, 0.05]) chest(b, [-0.022, y, -0.036], [0.05, far() ? 0.03 : 0.006, 0.01]);
  stand(b, { p: [0.032, 0.05, -0.039], n: [0, 0, -1] }, [0, 1, 0], () => b.use(RAY, LIT).lathe([[0.016, 0], [0.012, 0.005], [0, 0.006]], 8));
  b.use(CHROME, GLOSS).tube([[0.048, 0.09, 0], [0.05, 0.09 + whip * 0.5, -0.012], [0.056, 0.09 + whip, -0.05]], [0.006, 0.0045, 0.003], 4);
  b.move(0.056, 0.09 + whip, -0.05, () => b.use('#ff9d3c', LIT).ball(0.011, 0.011, 0.011, { detail: 0 }));
  // Le fanion flotte vers l'arrière.
  const [y, z] = [0.09 + whip * 0.9, -0.042];
  for (const side of SIDES) lay(dyed(b, side > 0 ? WHITE : FOLD), [[0.055, y, z], [0.055, y - 0.07, z + 0.008], [0.075, y - 0.05, z - 0.13]], [side, 0, 0]);
});

// ------------------------------------------------------- le bouquetin

const W = 1.06;
const IBEX = {
  chest: round(
    [[-0.09, 0, 0.108 * W, 0.115, 0.11], [-0.03, 0, 0.131 * W, 0.134, 0.133], [0.02, 0, 0.135 * W, 0.138, 0.14], [0.1, 0, 0.149 * W, 0.154, 0.162], [0.185, 0.01, 0.137 * W, 0.154, 0.158], [0.255, 0.025, 0.092 * W, 0.11, 0.126], [0.292, 0.03, 0, 0]],
    [[0.15, 0.95, 0.07, 0.5, 0.012], [0.18, 1.75, 0.06, 0.5, 0.013]],
  ),
  rump: round(
    [[0.08, 0, 0.108 * W, 0.116, 0.108], [0.03, 0, 0.13 * W, 0.135, 0.132], [-0.02, 0, 0.132 * W, 0.137, 0.131], [-0.1, 0.004, 0.139 * W, 0.146, 0.133], [-0.185, 0, 0.13 * W, 0.14, 0.137], [-0.243, -0.005, 0.08 * W, 0.098, 0.104], [-0.27, -0.01, 0, 0]],
    [[-0.07, 1.75, 0.04, 0.6, -0.01], [-0.16, 0.8, 0.07, 0.4, 0.012], [-0.17, 1.7, 0.06, 0.6, 0.011]],
  ),
  neck: stalk([[-0.095, 0.02, 0, 0], [-0.055, 0.012, 0.0704, 0.0792], [0, 0, 0.0858, 0.1034], [0.06, 0, 0.0781, 0.0946], [0.12, 0, 0.066, 0.0781], [0.185, 0, 0.051, 0.055]]),
  skull: round(
    [[-0.048, 0.026, 0, 0], [-0.026, 0.028, 0.052, 0.051, 0.049], [0.026, 0.03, 0.07, 0.063, 0.061], [0.078, 0.015, 0.058, 0.052, 0.057], [0.128, -0.005, 0.041, 0.035, 0.041], [0.166, -0.015, 0.037, 0.027, 0.034], [0.186, -0.018, 0.022, 0.017, 0.02], [0.193, -0.019, 0, 0]],
    [[0.066, 0.95, 0.026, 0.4, 0.007], [0.04, 1.95, 0.035, 0.5, 0.006], [0.1, 1.2, 0.025, 0.5, -0.004]],
  ),
};
/** L'axe d'une corne de bouquetin et son rayon, de la racine, 0, à la pointe, 1. */
const cornu = (u: number, s: number): Vec3 => {
  const t = u * 2.5;
  return [s * (0.026 + 0.04 * t), 0.075 + Math.sin(t) * 0.24, 0.005 - (1 - Math.cos(t)) * 0.19];
};
/** Ce que l'on enfile sur les deux cornes, à la hauteur `u` : `draw` reçoit le rayon de la corne, y suit la corne. */
const onHorns = (b: Builder, u: number, draw: (r: number) => void): void => {
  for (const s of SIDES) stand(b, { p: cornu(u, s), n: unit(sub(cornu(u + 0.02, s), cornu(u - 0.02, s))) }, [0, 0, 1], () => draw(lerp(0.034, 0.0102, u ** 1.2)));
};

/** L'échelle du cavalier dans le repère de chaque bête : une monture grandit d'autant. */
const [CLIMB, CRAWL] = [1 / 1.35, 1 / 2.6];

const ibex = (age: number): Pieces => {
  const kit = KITS[age - 1];
  const g = CLIMB;
  const long = age === 3;
  const flank = hung(IBEX.chest, 1.42, 0.15);
  // Le tapis de croupe se glisse sous celui du dos, puis passe par-dessus les bosses de la hanche.
  const haunch = hung(IBEX.rump, 1.42, 0.14);
  const hind: Skin = (s, t) => { const q = haunch(s, t); return { p: lift(q, 0.01 * smoothstep(0.0, -0.1, t)), n: q.n }; };
  const [chestSkin, rumpSkin, neckSkin, face] = [bare(IBEX.chest), bare(IBEX.rump), bare(IBEX.neck), bare(IBEX.skull)];
  const reach = long ? 2.15 : age === 1 ? 1.5 : 1.62;
  return {
    trunk: part(7100 + age, (b) => {
      // La sangle, puis la bricole qui passe devant le poitrail.
      kit.belt(b, chestSkin, [[1.35, 0.06], [2.3, 0.062], [Math.PI, 0.066], [TAU - 2.3, 0.062], [TAU - 1.35, 0.06]], 0.032, 7);
      kit.belt(b, chestSkin, [[1.42, 0.13], [1.72, 0.2], [2.25, 0.25], [2.75, 0.262], [Math.PI, 0.262], [TAU - 2.75, 0.262], [TAU - 2.25, 0.25], [TAU - 1.72, 0.2], [TAU - 1.42, 0.13]], 0.026, 10);
      kit.rug(b, flank, pan(reach, (k) => 0.004 + 0.02 * k ** 3, (k) => 0.19 - 0.035 * k ** 2, 8, 3), g);
      kit.gem(b, place(IBEX.chest, 0.262, Math.PI), [0, -1, 0], 0.028);
      if (!far()) for (const s of SIDES) kit.gem(b, place(IBEX.chest, 0.215, s * 1.85), [0, -1, 0.3], 0.017);
      const seat: Seat = { skin: flank, y: 0.18, z: 0.045, g, rear: -0.135, fore: 0.115, foot: 0.62, up: 0.011, heel: 0.006 };
      kit.saddle(b, seat);
      if (age === 4) {
        // Une lanterne au pommeau, du côté où l'on monte.
        b.use(BROWN, MATT).tube([[0.02, 0.2, 0.115], [0.07, 0.19, 0.15]], 0.006, 4);
        b.move(0.072, 0.19, 0.152, () => lantern(b, 0.6));
      }
    }),
    rump: part(7110 + age, (b) => {
      // La croupière, de l'étoffe à la queue.
      kit.belt(b, rumpSkin, [[0, -0.19], [0, -0.24]], 0.024, 3);
      kit.rug(b, hind, pan(long ? reach : reach * 0.94, (k) => -0.2 + 0.035 * k ** 2, (k) => 0.02 - 0.05 * k ** 2, 8, 3), g * 0.72);
      if (!far()) for (const s of SIDES) kit.gem(b, hind(s * 0.5, -0.186), [0, 0, -1], 0.017);
      const load = (z: number, a: number, draw: () => void, h = 0.012): void => { for (const s of SIDES) stand(b, hind(s * a, z), [0, 1, 0], draw, h); };
      if (age === 1) {
        // Une nasse de fibres et une gourde, l'une à droite, l'autre à gauche.
        stand(b, place(IBEX.rump, -0.1, 1.25), [0, 1, 0], () => b.pitch(-Math.PI / 2, () => { b.use('#c89a58', { vary: 0.08, snow: 0.1 }); turned(b, [[0, -0.075], [0.036, -0.068], [0.047, -0.02], [0.04, 0.032], [0, 0.026]], 7); cord(b, [[0, 0.03, 0.03], [0, 0.07, 0.01], [0, 0.03, -0.03]], 0.005); }), 0.045);
        stand(b, place(IBEX.rump, -0.1, -1.25), [0, 1, 0], () => b.pitch(-Math.PI / 2, () => { b.use('#b9763a', GLOSS); turned(b, [[0, -0.07], [0.036, -0.048], [0.018, 0.0], [0.024, 0.02], [0, 0.045]], 7); cord(b, [[0, -0.0, 0.02], [0, 0.07, 0.0], [0, 0.0, -0.02]], 0.005); }), 0.036);
      }
      if (age === 2) load(-0.1, 1.2, () => disc(b, 0.044), 0.008);
      if (age === 3) load(-0.1, 1.05, () => MEDIEVAL.gem(b, { p: [0, 0, 0], n: [0, 1, 0] }, [0, 0, 1], 0.034), 0.008);
      if (age === 4) {
        load(-0.09, 1.3, () => satchel(b, 0.088, 0.105, 0.04, LEATHER, SADDLE, GILT));
        b.move(0, place(IBEX.rump, -0.135, 0).p[1] + 0.041, -0.135, () => bedroll(b, 0.1, 0.029, () => dyed(b, '#efe5da'), BROWN));
      }
      if (age === 5) {
        load(-0.09, 1.3, () => satchel(b, 0.086, 0.1, 0.04, CANVAS, KHAKI, CHROME));
        b.move(0, hind(0, -0.145).p[1] + 0.008, -0.15, () => radio(b, 0.72, 0.28));
      }
      if (age === 6) for (const s of SIDES) kit.plate(b, rumpSkin, slab(s, [0.55, 1.45], [-0.215, -0.05]), 0.014, g * 0.9);
    }),
    neck: part(7120 + age, (b) => {
      // Un collier au milieu du cou, et les rênes qui descendent vers le garrot.
      const loop = (y: number, dy: number): Path => [[-Math.PI, y - dy], [-1.57, y], [0, y + dy], [1.57, y], [Math.PI, y - dy]];
      if (age === 3) {
        // Une barde de lames sur l'encolure, un camail d'étoffe dessous.
        cloth(b, neckSkin, { n: 8, m: 3, at: (u, v) => [lerp(0.55, TAU - 0.55, u), lerp(0.005, 0.135, v)] }, bands(10, 0), bands(2, 0.12), 0.01, (_, v) => (v < 0.12 || v > 0.88 ? b.use(BRASS, MATT) : dyed(b)), () => b.use(CREAM, MATT));
        for (let k = 0; k < (far() ? 1 : 3); k++) cloth(b, neckSkin, { n: 4, m: 1, at: (u, v) => [Math.PI + lerp(-1.05, 1.05, u), lerp(0.012, 0.13, (k + v * 1.1) / (far() ? 1.1 : 3.1))] }, far() ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1], [0, 1], (u, v) => 0.018 + 0.007 * (1 - Math.abs(2 * u - 1)) + 0.004 * v, () => b.use(k % 2 ? STEEL : BRIGHT, METAL), () => b.use(SHADOW, METAL));
      } else {
        kit.belt(b, neckSkin, loop(0.05, 0.022), 0.026, 10);
        kit.gem(b, place(IBEX.neck, 0.07, 0), [0, 1, 0], 0.024);
        if (!far() && age !== 2) for (const s of SIDES) kit.gem(b, place(IBEX.neck, 0.06, s * 0.75), [0, 1, 0], 0.016);
      }
      if (age === 2) for (const a of far() ? [0] : [-0.95, 0, 0.95]) b.move(...lift(place(IBEX.neck, 0.045 + 0.02 * Math.cos(a), a), 0.012), () => b.pitch(-0.55, () => tassel(b, 0.05, () => dyed(b), SHINE)));
      if (age === 1) for (const s of far() ? [] : SIDES) stand(b, place(IBEX.neck, 0.028, s * 0.36), [0, 1, 0], () => bone(b, 0.045, 0.005), 0.012);
      if (!far()) for (const s of SIDES) cord(b, trail(neckSkin, [[s * 1.0, 0.15], [s * 1.7, 0.09], [s * 2.35, 0.0], [s * 2.6, -0.05]], 5).map((q) => lift(q, 0.012 + (age === 3 ? 0.012 : 0))), 0.0045, [CORD, INK, OXBLOOD, BROWN, KHAKI, GOLD][age - 1], 4);
    }),
    head: part(7130 + age, (b) => {
      // La muserolle, les montants qui passent sous l'œil, le frontal devant les cornes.
      kit.belt(b, face, [[-Math.PI, 0.132], [0, 0.138], [Math.PI, 0.132]], 0.018, 8);
      for (const s of SIDES) {
        kit.belt(b, face, [[s * 1.75, 0.132], [s * 2.1, 0.09], [s * 2.2, 0.045], [s * 1.95, 0.0], [s * 1.45, -0.026]], 0.014, 5);
        if (age !== 3 && age !== 5) kit.gem(b, place(IBEX.skull, 0.13, s * 1.7), [0, 1, 0], 0.0125);
      }
      if (age === 1) {
        // Une rangée de coquillages au front, des tours de corde au pied des cornes.
        for (const x of far() ? [] : [-0.5, 0, 0.5]) stand(b, place(IBEX.skull, 0.06, x), [0, 0, 1], () => scallop(b, 0.0135), 0.004);
        for (const u of far() ? [0.14] : [0.11, 0.135, 0.16]) onHorns(b, u, (r) => { b.use(CORD, MATT); hoop(b, r * 1.14, 0.0065, 0.006, 7); });
        onHorns(b, 0.36, (r) => { b.use(TAN, MATT); hoop(b, r * 1.12, 0.007, 0.005, 6); });
        for (const s of far() ? [] : SIDES) b.move(...cornu(0.36, s), () => { cord(b, [[s * 0.026, 0, 0], [s * 0.036, -0.045, 0.004]], 0.003); b.move(s * 0.037, -0.05, 0.004, () => b.pitch(1.4, () => scallop(b, 0.016))); });
      }
      if (age === 2) {
        stand(b, place(IBEX.skull, 0.068, 0), [0, 0, 1], () => disc(b, 0.025), 0.002);
        for (const s of far() ? [] : SIDES) b.move(...lift(place(IBEX.skull, 0.02, s * 2.0), 0.01), () => tassel(b, 0.05, () => dyed(b), SHINE));
        for (const u of far() ? [0.2] : [0.13, 0.34]) onHorns(b, u, (r) => { b.use(BRONZE, GLOSS); hoop(b, r * 1.14, 0.013, 0.007, 6); });
        onHorns(b, 0.93, () => { b.use(SHINE, GLOSS); b.lathe([[0.016, -0.03], [0.018, 0.0], [0.013, 0.034], [0, 0.048]], 6); });
      }
      if (age === 3) {
        // Le chanfrein d'acier : une arête du front au nez, un petit panache teint.
        cloth(b, face, { n: 4, m: 4, at: (u, v) => [lerp(-1, 1, u) * lerp(0.62, 0.95, v), lerp(0.045, 0.172, v)] }, far() ? [0, 0.5, 1] : [0, 0.12, 0.5, 0.88, 1], far() ? [0, 1] : [0, 0.1, 0.5, 0.9, 1], (u, v) => 0.009 + 0.012 * (1 - Math.abs(2 * u - 1)) * (1 - 0.4 * v), (u, v) => ((u < 0.12 || u > 0.88 || v < 0.1 || v > 0.9) && !far() ? b.use(BRASS, METAL) : b.use(u < 0.5 ? BRIGHT : STEEL, METAL)), () => b.use(SHADOW, METAL));
        stand(b, place(IBEX.skull, 0.062, 0), [0, 0, 1], () => b.use(BRASS, METAL).lathe([[0.013, 0], [0.009, 0.014], [0.012, 0.022], [0, 0.024]], 7), 0.018);
        plume(b, lift(place(IBEX.skull, 0.062, 0), 0.036), 1);
        for (const u of far() ? [0.3] : [0.13, 0.42]) onHorns(b, u, (r) => { b.use(BRASS, METAL); hoop(b, r * 1.12, 0.009, 0.006); });
      }
      if (age === 4) {
        // Des œillères de cuir, et des embouts de laiton aux cornes.
        for (const s of SIDES) stand(b, { p: [s * 0.083, 0.048, 0.045], n: unit([s, 0, 0.35]) }, [0, 1, 0], () => {
          b.use(LEATHER, MATT);
          chest(b, [0, 0, 0], [0.036, 0.007, 0.046], far() ? 0 : 0.005);
          if (!far()) b.move(0, 0.007, 0, () => b.use(GILT, METAL).lathe([[0.008, 0], [0, 0.006]], 6));
        });
        kit.gem(b, place(IBEX.skull, 0.066, 0), [0, 0, 1], 0.0165);
        onHorns(b, 0.12, (r) => { b.use(BRASSY, METAL); hoop(b, r * 1.2, 0.014, 0.007); });
        onHorns(b, 0.93, () => { b.use(GILT, METAL); b.lathe([[0.016, -0.03], [0.02, -0.018], [0.014, 0.034], [0, 0.048]], 7); });
      }
      if (age === 5) {
        // Une visière de plastique teinté, comme sur les plages, et des bouts de cornes en caoutchouc.
        const n = far() ? 4 : 8;
        const rim = (k: number, out: number, y: number): Vec3 => {
          const a = lerp(-1.45, 1.45, k / n);
          const far1 = out * 0.07 * Math.max(0, Math.cos(a)) ** 0.7;
          return [Math.sin(a) * (0.082 + far1 * 0.2), 0.093 + y - out * 0.022 * Math.cos(a), 0.03 + Math.cos(a) * 0.045 + far1];
        };
        for (let k = 0; k < n; k++) {
          lay(b.use('#5fc0a6', GLOSS), [rim(k, 0, 0.004), rim(k + 1, 0, 0.004), rim(k + 1, 1, 0.004), rim(k, 1, 0.004)], [0, 1, 0]);
          lay(b.use('#3f8f80', GLOSS), [rim(k, 0, 0), rim(k + 1, 0, 0), rim(k + 1, 1, 0), rim(k, 1, 0)], [0, -1, 0]);
          lay(b.use(CHROME, GLOSS), [rim(k, 1, 0), rim(k + 1, 1, 0), rim(k + 1, 1, 0.004), rim(k, 1, 0.004)], [0, 0, 1]);
          lay(dyed(b), [rim(k, 0, -0.012), rim(k + 1, 0, -0.012), rim(k + 1, 0, 0.012), rim(k, 0, 0.012)], [rim(k, 0, 0)[0], 0, 0.05]);
        }
        onHorns(b, 0.93, () => { b.use('#ff9d3c', GLOSS); b.lathe([[0.016, -0.03], [0.02, -0.01], [0.017, 0.03], [0, 0.048]], 7); });
      }
      if (age === 6) {
        kit.plate(b, face, { n: 2, m: 2, at: (u, v) => [lerp(-0.85, 0.85, u), lerp(0.172, 0.04, v)] }, 0.004, 0.62);
        for (const u of far() ? [0.3] : [0.16, 0.38]) onHorns(b, u, (r) => {
          b.use(CERAMIC, GLAZE);
          hoop(b, r * 1.1, 0.014, 0.009);
          if (!far()) { b.use(AQUA, NIGHT); hoop(b, r * 1.1 + 0.005, 0.0045, 0.0065); }
        });
      }
    }),
  };
};

// ------------------------------------------------------- le lézard de braise

const LIZARD = {
  chest: round([[-0.12, 0, 0.1, 0.07, 0.065], [0, 0, 0.128, 0.086, 0.078], [0.12, 0, 0.134, 0.092, 0.08], [0.22, 0, 0.115, 0.086, 0.075], [0.3, 0.004, 0.08, 0.066, 0.058], [0.33, 0.005, 0, 0]]),
  rump: round([[0.09, 0, 0.1, 0.07, 0.065], [0, 0, 0.127, 0.085, 0.077], [-0.13, 0, 0.12, 0.082, 0.072], [-0.24, 0, 0.09, 0.07, 0.062], [-0.33, 0, 0.066, 0.056, 0.052]]),
  neck: stalk([[-0.06, 0, 0.08, 0.062], [0.03, 0, 0.078, 0.06], [0.1, 0, 0.07, 0.054]]),
  skull: round([[-0.05, 0.004, 0, 0], [-0.03, 0.006, 0.082, 0.056, 0.05], [0.045, 0.01, 0.112, 0.064, 0.054], [0.12, 0.0, 0.09, 0.053, 0.044], [0.195, -0.01, 0.06, 0.036, 0.032], [0.24, -0.012, 0.03, 0.02, 0.019], [0.252, -0.012, 0, 0]], [[0.07, 0.95, 0.035, 0.32, 0.011], [0.21, 0.5, 0.02, 0.4, 0.004]]),
  tail: round([[0.03, 0, 0.0528, 0.0488, 0.0449], [0, 0, 0.066, 0.0581, 0.0528], [-0.105, 0, 0.058, 0.051, 0.0464], [-0.2184, 0, 0.05, 0.044, 0.04]]),
};
const lizard = (age: number): Pieces => {
  const kit = KITS[age - 1];
  const g = CRAWL;
  // Les écailles dépassent de la peau, sauf au ventre : tout se pose au-dessus d'elles.
  const over = (form: Form, h = 0.014): Skin => (s, t) => { const q = place(form, t, s); return { p: lift(q, q.n[1] < -0.45 ? 0.002 : h), n: q.n }; };
  const [back, hind, neck, face, tail] = [over(LIZARD.chest), over(LIZARD.rump), over(LIZARD.neck, 0.003), over(LIZARD.skull, 0.002), over(LIZARD.tail, 0.003)];
  /** Une plaque de chaque côté de la crête. */
  const pair = (b: Builder, skin: Skin, a: readonly [number, number], t: readonly [number, number], up = 0.003, k = 1): void => { for (const s of SIDES) kit.plate(b, skin, slab(s, a, t), up, g * k); };
  return {
    trunk: part(7200 + age, (b) => {
      kit.belt(b, back, [[1.62, 0.075], [2.2, 0.075], [Math.PI, 0.075], [TAU - 2.2, 0.075], [TAU - 1.62, 0.075]], 0.022, 6);
      kit.rug(b, back, pan(1.62, (k) => -0.012 + 0.05 * k ** 2, (k) => 0.17 - 0.055 * k ** 2, 6, 3), g);
      // La cuirasse des épaules, puis une bricole sous la gorge.
      pair(b, back, [0.24, 1.1], [0.185, 0.29], 0.002, 1.1);
      kit.belt(b, back, [[1.0, 0.2], [1.5, 0.235], [2.3, 0.255], [Math.PI, 0.262], [TAU - 2.3, 0.255], [TAU - 1.5, 0.235], [TAU - 1.0, 0.2]], 0.017, 10);
      for (const s of SIDES) kit.gem(b, back(s * 1.28, 0.215), [0, 0, 1], 0.0145);
      // La crête passe dans le creux d'une selle haute.
      const seat: Seat = { skin: back, y: 0.205, z: 0.052, g, rear: -0.24, fore: 0.215, foot: 0.78, up: 0.0068, heel: 0.002, belly: 0.34, skirt: true };
      kit.saddle(b, seat);
      if (age === 4) {
        b.use(BROWN, MATT).tube([[0.012, 0.222, 0.138], [0.05, 0.215, 0.158]], 0.0035, 4);
        b.move(0.051, 0.215, 0.159, () => lantern(b, 0.42));
      }
    }),
    rump: part(7210 + age, (b) => {
      kit.rug(b, hind, pan(1.4, (k) => -0.17 + 0.075 * k ** 2, (k) => 0.012 - 0.045 * k ** 2, 6, 3), g * 0.9);
      pair(b, hind, [0.24, 1.0], [-0.285, -0.178], 0.002, 1.1);
      const load = (z: number, a: number, draw: () => void, h = 0.006): void => { for (const s of SIDES) stand(b, hind(s * a, z), [0, 1, 0], draw, h); };
      if (age === 1) load(-0.09, 0.75, () => b.turn(0.5, () => bone(b, 0.075, 0.0065)), 0.012);
      if (age === 2) load(-0.09, 0.78, () => disc(b, 0.024));
      if (age === 3) load(-0.09, 0.78, () => MEDIEVAL.gem(b, { p: [0, 0, 0], n: [0, 1, 0] }, [0, 0, 1], 0.022));
      if (age === 4) load(-0.085, 0.82, () => satchel(b, 0.062, 0.05, 0.028, LEATHER, SADDLE, GILT));
      if (age === 5) {
        stand(b, hind(0.82, -0.085), [0, 1, 0], () => satchel(b, 0.062, 0.05, 0.028, CANVAS, KHAKI, CHROME), 0.006);
        b.move(-0.062, 0.082, -0.085, () => b.roll(0.3, () => radio(b, 0.42, 0.42)));
      }
      if (age === 6) load(-0.09, 0.78, () => STARS.gem(b, { p: [0, 0, 0], n: [0, 1, 0] }, [0, 0, 1], 0.018));
    }),
    neck: part(7220 + age, (b) => {
      // Un collier, un ornement de chaque côté de la nuque.
      kit.belt(b, neck, [[-Math.PI, 0.05], [0, 0.05], [Math.PI, 0.05]], 0.016, 10);
      for (const s of SIDES) kit.gem(b, neck(s * 1.0, 0.05), [0, 1, 0], 0.0115);
    }),
    head: part(7230 + age, (b) => {
      // Une têtière entre les yeux, une muserolle, deux montants.
      kit.belt(b, face, [[-Math.PI, 0.185], [0, 0.178], [Math.PI, 0.185]], 0.015, 8);
      if (!far()) for (const s of SIDES) kit.belt(b, face, [[s * 1.7, 0.183], [s * 1.95, 0.13], [s * 2.0, 0.06], [s * 1.9, -0.01]], 0.011, 4);
      kit.plate(b, face, { n: 2, m: 2, at: (u, v) => [lerp(-1, 1, u) * lerp(0.4, 0.55, v), age === 6 ? lerp(0.168, 0.0, v) : lerp(0.0, 0.165, v)] }, 0.004, g * 0.85);
      for (const s of SIDES) kit.gem(b, face(s * 1.66, 0.182), [0, 1, 0], 0.0115);
      if (age === 3) {
        const root = lift(face(0, 0.012), 0.014);
        b.use(BRASS, METAL).move(...root, () => b.lathe([[0.009, 0], [0.006, 0.012], [0, 0.014]], 6));
        plume(b, [root[0], root[1] + 0.01, root[2]], 0.72);
      }
      if (age === 5) {
        // Un pare-soleil au-dessus de chaque œil.
        for (const s of SIDES) b.move(s * 0.083, 0.066, 0.094, () => b.turn(s * 0.95, () => {
          const n = far() ? 3 : 6;
          const rim = (k: number, out: number, y: number): Vec3 => { const a = lerp(-1.4, 1.4, k / n); return [Math.sin(a) * (0.034 + out * 0.004), 0.012 * Math.cos(a) + y - out * 0.006, -0.012 + Math.cos(a) * (0.02 + out * 0.026)]; };
          for (let k = 0; k < n; k++) {
            lay(b.use('#5fc0a6', GLOSS), [rim(k, 0, 0.003), rim(k + 1, 0, 0.003), rim(k + 1, 1, 0.003), rim(k, 1, 0.003)], [0, 1, 0]);
            lay(b.use('#3f8f80', GLOSS), [rim(k, 0, 0), rim(k + 1, 0, 0), rim(k + 1, 1, 0), rim(k, 1, 0)], [0, -1, 0]);
            lay(b.use(CHROME, GLOSS), [rim(k, 1, 0), rim(k + 1, 1, 0), rim(k + 1, 1, 0.003), rim(k, 1, 0.003)], [0, 0, 1]);
          }
        }));
      }
    }),
    tail: part(7240 + age, (b) => {
      // Deux viroles à la racine de la queue, entre les épines.
      for (const z of far() ? [-0.07] : [-0.068, -0.14]) {
        kit.belt(b, tail, [[-Math.PI, z], [0, z], [Math.PI, z]], 0.017, 7);
        if (z > -0.1) for (const s of SIDES) kit.gem(b, tail(s * 1.0, z), [0, 0, 1], 0.0115);
      }
    }),
  };
};

// ------------------------------------------------------- le crabe géant

/** Le crabe de plage, tant de fois plus long : `crab()` de `beasts.rs` se multiplie d'autant. */
export const CRAB_SCALE = 2.9;
const CRAB = { shell: '#3f8f94', back: '#2a656f', bump: '#5fb0aa', edge: '#f6dfae', belly: '#fbe9c8', leg: '#4d9c9e', joint: '#f7c08a', claw: '#ee7c48', pale: '#ffd9ac', tip: '#3a2a2c', spot: '#8fd0c2' };
/** Le tour de la carapace vu de dessus : l'angle depuis l'avant, puis le rayon. */
const OUTLINE = Array.from({ length: 65 }, (_, k): readonly [number, number] => {
  const t = (k / 64) * Math.PI;
  const [s, c] = [Math.sin(t), Math.cos(t)];
  const x = 0.437 * Math.abs(s) ** 0.8 * (c < 0 ? 1 - 0.13 * c * c : 1);
  const z = (c > 0 ? 0.285 : -0.275) * Math.abs(c) ** 0.82 + 0.03 * s ** 4;
  return [Math.atan2(x, z), Math.hypot(x, z)];
});
const rimAt = (a: number): number => {
  const w = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  const k = Math.max(1, OUTLINE.findIndex(([q]) => q >= w));
  const [p, q] = [OUTLINE[k - 1], OUTLINE[k]];
  return lerp(p[1], q[1], clamp((w - p[0]) / (q[0] - p[0] || 1), 0, 1));
};
/** La hauteur de la carapace : un dôme bosselé, un sillon de chaque côté du cœur. */
const dome = (x: number, z: number): number => {
  const k = Math.min(1, Math.hypot(x, z) / rimAt(Math.atan2(x, z)));
  const hill = (u: number, v: number, r: number, up: number): number => up * Math.exp(-((Math.abs(x) - u) ** 2 + (z - v) ** 2) / (r * r));
  const bumps = hill(0, 0.1, 0.09, 0.02) + hill(0, -0.12, 0.09, 0.018) + hill(0.21, -0.02, 0.1, 0.03) + hill(0.22, 0.14, 0.06, 0.022) + hill(0.15, -0.17, 0.06, 0.018) + hill(0.33, 0.04, 0.05, 0.018) - hill(0.1, 0.0, 0.045, 0.016);
  return 0.03 + 0.18 * (1 - k ** 2.4) + bumps * (1 - k ** 8);
};
/** Une peau dessinée par une formule : `way` dit de quel côté est le dehors. */
const drawn = (f: (s: number, t: number) => Vec3, way: (p: Vec3) => Vec3): Skin => (s, t) => {
  const [p, e] = [f(s, t), 0.004];
  const n = unit(cross(sub(f(s + e, t), f(s - e, t)), sub(f(s, t + e), f(s, t - e))));
  return { p, n: dot(n, way(p)) < 0 ? [-n[0], -n[1], -n[2]] : n };
};
/** Le dessus, par ses coordonnées. */
const lid = drawn((x, z) => [x, dome(x, z), z], () => [0, 1, 0]);
/** Tout le tour, par l'angle depuis l'avant et la part du rayon : 1 est le bord, au-delà on passe dessous, jusqu'à 1,5. */
const hoopAt = (a: number, k: number): Vec3 => {
  const r = rimAt(a);
  const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
  if (k <= 1) return [x * k, dome(x * k, z * k), z * k];
  const f = clamp((k - 1) / 0.5, 0, 1);
  const g = lerp(1, 0.58, f ** 1.5);
  return [x * g, lerp(0.03, -0.088, f ** 0.8), z * g];
};
const girth = drawn(hoopAt, ([x, y, z]) => [x, y < 0.02 ? -0.12 : 0.2, z]);

/** Une balane : un petit cratère. */
const barnacle = (b: Builder, r: number): void => {
  b.use('#e9dcc6', { vary: 0.08, snow: 0.1 }).lathe([[r, -r * 0.2], [r * 0.5, r * 0.95], [r * 0.3, r * 0.85]], far() ? 5 : 7, { smooth: false });
  if (!far()) b.use('#6d5b55', FLAT).lathe([[r * 0.34, r * 0.8], [0, r * 0.62]], 5);
};
/** Une pince se dessine dans le plan de la main ; son harnais aussi. */
const [BIG_CLAW, SMALL_CLAW] = [1.42, 0.86];
const WRIST = (s: number): Vec3 => (s < 0 ? [-0.085, 0.045, 0.235] : [0.1, 0.042, 0.205]);
const inHand = (b: Builder, s: number, draw: (g: number) => void): void => {
  const g = s < 0 ? BIG_CLAW : SMALL_CLAW;
  b.move(...WRIST(s), () => b.turn(-s * 0.42, () => b.size(g, g, g, () => draw(g))));
};
const PALM = round([[-0.045, 0, 0, 0], [-0.02, 0, 0.05, 0.05], [0.06, 0, 0.1, 0.094, 0.086], [0.14, 0, 0.088, 0.078, 0.074], [0.19, 0, 0.05, 0.045], [0.2, 0, 0, 0]], [[0.06, 1.0, 0.04, 0.5, 0.01], [0.11, 2.0, 0.04, 0.5, 0.008]]);

const bigcrab: Pieces = {
  body: plush(7301, (b) => {
    const c = CRAB;
    const n = far() ? 14 : 28;
    const ks = far() ? [1.5, 1.05, 0.98, 0.62, 0.02] : [1.5, 1.28, 1.08, 1.0, 0.955, 0.86, 0.72, 0.56, 0.38, 0.2, 0.02];
    const rows = ks.map((k) => Array.from({ length: n }, (_, i) => hoopAt((i / n) * TAU, k)));
    for (let j = 1; j < rows.length; j++) for (let i = 0; i < n; i++) {
      const quad = [rows[j - 1][i], rows[j - 1][(i + 1) % n], rows[j][(i + 1) % n], rows[j][i]];
      const k = (ks[j - 1] + ks[j]) / 2;
      const [x, , z] = [0, 1, 2].map((q) => quad.reduce((s, p) => s + p[q], 0) / 4);
      // Les bosses s'éclairent, les creux et l'arrière foncent ; le bord et le dessous sont clairs.
      const high = dome(x, z) - (0.03 + 0.18 * (1 - Math.min(1, k) ** 2.4));
      const top = mix(ramp([[0.3, c.shell], [0.85, c.back]], k + (z < 0 ? 0.12 : 0)), c.bump, clamp(high * 26, 0, 0.85));
      const hue = k > 1.18 ? c.belly : k > 0.98 ? mix(c.edge, c.belly, 0.3) : k > 0.92 ? c.edge : top;
      lay(b.use(hue, { vary: 0.045, snow: k > 1 ? 0 : 0.14 }), quad, k > 1 ? [x, -0.1, z] : [x * 0.6, 0.3, z * 0.6]);
    }
    lay(b.use(c.belly, FLAT), rows[0], [0, -1, 0]);
    // Les dents du bord, de plus en plus fortes vers les épaules.
    for (const s of SIDES) for (const [a, l] of far() ? [[0.95, 0.05], [1.45, 0.06]] : [[0.5, 0.026], [0.74, 0.032], [0.98, 0.04], [1.2, 0.046], [1.42, 0.054], [1.66, 0.044]]) {
      const [p, q, top] = [hoopAt(s * (a - 0.085), 0.985), hoopAt(s * (a + 0.085), 0.985), hoopAt(s * a, 0.93)];
      const [low, out] = [hoopAt(s * a, 1.09), hoopAt(s * a, 1)];
      const tip: Vec3 = [out[0] * (1 + l / 0.4), 0.036, out[2] * (1 + l / 0.4)];
      for (const [f, way] of [[[p, top, tip], [0, 1, 0]], [[top, q, tip], [0, 1, 0]], [[p, low, tip], [0, -1, 0]], [[low, q, tip], [0, -1, 0]]] as Array<[Vec3[], Vec3]>) lay(b.use(way[1] > 0 ? c.edge : c.belly, FLAT), f, way);
    }
    if (far()) return void [[-0.31, 0.15, 0.03], [0.34, -0.09, 0.03]].forEach(([x, z, r]) => stand(b, lid(x, z), [0, 0, 1], () => barnacle(b, r)));
    // Des tubercules clairs sur les bosses, des mouchetures, puis les balanes en bouquets, hors de la place du tapis.
    for (const [x, z, r] of [[0.21, 0.0, 0.02], [0.27, -0.06, 0.013], [0.16, -0.05, 0.012], [0.05, -0.13, 0.014], [0.24, 0.15, 0.013], [0.1, 0.16, 0.012], [0.33, 0.05, 0.013]]) for (const s of SIDES) dab(b.use(c.spot, FLAT), lid(s * x, z), r, 0.8, 6);
    for (const [x, z, r] of [[0.0, 0.2, 0.016], [0.06, 0.225, 0.013], [0.13, 0.21, 0.014], [0.2, 0.185, 0.018], [0.265, 0.13, 0.015], [0.24, 0.2, 0.012], [0.345, 0.08, 0.014], [0.385, 0.02, 0.012], [0.09, 0.17, 0.011], [0.3, -0.16, 0.013], [0.2, -0.215, 0.013]]) for (const s of x ? SIDES : [1]) stand(b, lid(s * x, z), [0, 0, 1], () => b.use(c.edge, FLAT).lathe([[r, -r * 0.2], [r * 0.6, r * 0.5], [0, r * 0.7]], 6), -0.001);
    for (const [x, z, r] of [[-0.325, 0.14, 0.03], [-0.285, 0.175, 0.021], [-0.36, 0.1, 0.018], [0.352, -0.09, 0.027], [0.305, -0.135, 0.02], [-0.1, -0.258, 0.019], [0.305, 0.17, 0.018]]) stand(b, lid(x, z), [0, 0, 1], () => barnacle(b, r), -0.002);
    // Un peu d'algue à l'arrière et sur une épaule.
    for (const [x, z, way, l] of [[-0.24, -0.2, -0.5, 0.17], [-0.215, -0.215, -0.15, 0.2], [-0.19, -0.225, 0.2, 0.15], [-0.265, -0.18, -0.9, 0.13], [0.36, 0.09, 1.6, 0.12], [0.35, 0.12, 1.1, 0.14]]) {
      const q = lid(x, z);
      b.use(l > 0.16 ? '#5d7f35' : '#84a340', { vary: 0.1, snow: 0.2 }).blade(lift(q, 0.004), [way, 0.25, z < 0 ? -1 : 0.2], l, 0.042, [0, 1, 0], 1, 0, l * 0.75);
    }
    // Les plaques du ventre, le tablier, les pièces de la bouche et les antennes.
    for (const y of [0, 1, 2]) b.use(mix(c.belly, c.claw, 0.14 + 0.1 * (y % 2)), FLAT).move(0, -0.094 - y * 0.003, -0.08 + y * 0.05, () => b.box(0.15 - y * 0.03, 0.012, 0.044, { bevel: 0 }));
    for (const s of SIDES) {
      b.move(s * 0.036, -0.03, 0.262, () => b.pitch(0.35, () => cover(b, stalk([[0.04, 0, 0, 0], [0.026, 0, 0.03, 0.02], [-0.03, 0, 0.026, 0.018], [-0.056, 0, 0, 0]]), mix(c.edge, c.claw, 0.2), { sides: 6, steps: 1, finish: FLAT })));
      b.use(c.claw, FLAT).tube([[s * 0.05, 0.024, 0.272], [s * 0.085, 0.07, 0.33], [s * 0.15, 0.115, 0.4]], [0.0085, 0.006, 0.002], 4);
      b.use(c.claw, FLAT).tube([[s * 0.02, 0.022, 0.28], [s * 0.03, 0.05, 0.315], [s * 0.045, 0.06, 0.345]], [0.007, 0.005, 0.002], 4);
    }
    b.use(mix(c.back, DARK, 0.4), FLAT).tube([[-0.085, 0.012, 0.283], [0, 0.0, 0.292], [0.085, 0.012, 0.283]], 0.007, 3);
  }),
  // De longues tiges, un œil rond, une paupière qui lui donne l'air sage.
  eyes: part(7302, (b) => {
    const c = CRAB;
    for (const s of SIDES) {
      stem(b, [[s * 0.098, -0.03, 0], [s * 0.118, 0.07, 0.014], [s * 0.128, 0.17, 0.012], [s * 0.136, 0.262, 0.016]], (u) => lerp(0.034, 0.024, u) * (1 + 0.1 * Math.cos(u * 25)), (u) => (u > 0.8 ? c.joint : Math.floor(u * 12) % 2 ? c.leg : c.shell), { around: 7 });
      b.move(s * 0.136, 0.3, 0.018, () => b.turn(s * 0.2, () => b.pitch(-0.1, () => {
        const still: Finish = { vary: 0, snow: 0 };
        cover(b, round([[-0.058, 0, 0, 0], [-0.02, 0, 0.055, 0.058], [0.022, 0, 0.055, 0.058], [0.058, 0, 0, 0]]), '#fffaf0', { sides: 10, steps: 1.67, finish: still });
        dab(b.use(DARK, still), { p: [0, 0.0, 0.0555], n: [0, 0, 1] }, 0.032, 1.2, far() ? 6 : 10);
        if (!far()) dab(b.use('#fffaf0', still), { p: [-s * 0.011, 0.016, 0.0575], n: [0, 0, 1] }, 0.0095, 1, 6);
        const at = (a: number, e: number, g: number): Vec3 => [Math.sin(a) * Math.cos(e) * g, Math.sin(e) * g * 1.04, Math.cos(a) * Math.cos(e) * g];
        const [turns, rise] = far() ? [6, [0.35, 1.0, 1.57]] : [10, [0.3, 0.62, 1.05, 1.57]];
        for (let i = 0; i < turns; i++) for (let j = 1; j < rise.length; j++) {
          const [a0, a1] = [(i / turns) * TAU, ((i + 1) / turns) * TAU];
          lay(b.use(j === 1 ? c.edge : c.shell, FLAT), [at(a0, rise[j - 1], 0.064), at(a1, rise[j - 1], 0.064), at(a1, rise[j], 0.064), at(a0, rise[j], 0.064)], at((a0 + a1) / 2, 0.8, 1));
        }
      })));
    }
  }, 0),
  ...Object.fromEntries(SIDES.map((s) => [s < 0 ? 'clawr' : 'clawl', plush(7303, (b) => {
    const c = CRAB;
    // Le bras, son coude, puis la main ; celle de droite broie, l'autre coupe.
    stem(b, flip([[0, 0, -0.01], [0.05, 0.0, 0.03], [0.125, 0.008, 0.085]], s), (u) => lerp(0.04, 0.054, u), (u) => (u > 0.75 ? c.joint : c.leg), { around: 7 });
    b.move(s * 0.132, 0.02, 0.135, () => cover(b, round([[-0.064, 0, 0, 0], [-0.03, 0, 0.054, 0.052], [0.03, 0, 0.056, 0.052], [0.066, 0, 0, 0]]), c.claw, { sides: 8, steps: 1.34, finish: FLAT }));
    stem(b, [[s * 0.125, 0.025, 0.15], WRIST(s)], () => 0.046, c.joint, { around: 7, steps: 1 });
    if (!far()) b.use(c.edge, FLAT).blade([s * 0.17, 0.045, 0.13], [s * 0.9, 0.5, 0.4], 0.055, 0.034, [0, 1, 0]);
    inHand(b, s, (g) => {
      cover(b, PALM, (p, a) => (p[2] < -0.012 ? c.joint : ramp([[-0.75, c.pale], [-0.3, mix(c.claw, c.pale, 0.35)], [0.2, c.claw], [0.95, mix(c.claw, '#b23f2a', 0.35)]], Math.cos(a))), { sides: 11, steps: 1.6 });
      const finger = (line: readonly Vec3[], r: number): void => stem(b, flip(line, s), (u) => r * (1 - u ** 1.6) ** 0.75, (u) => ramp([[0.42, c.claw], [0.55, c.tip]], u), { around: 6 });
      const fat = s < 0 ? 1 : 0.78;
      finger([[0.05, 0.006, 0.12], [0.115, 0.012, 0.205], [0.095, 0.014, 0.3], [0.03, 0.012, 0.352]], 0.058 * fat);
      finger([[-0.05, -0.008, 0.125], [-0.082, -0.008, 0.2], [-0.066, -0.004, 0.27], [-0.012, 0, 0.318]], 0.046 * fat);
      if (far()) return;
      // Les dents de meule, les tubercules, une balane.
      for (const [x, z] of [[0.074, 0.212], [0.069, 0.246], [0.06, 0.278]]) b.use(c.edge, FLAT).move(s * x, 0.012, z, () => b.ball(0.02 * fat, 0.017, 0.017, { detail: 0 }));
      for (const [z, a, r] of [[0.03, 0.35, 0.013], [0.06, -0.3, 0.016], [0.095, 0.5, 0.014], [0.13, -0.1, 0.012], [0.07, 1.05, 0.012]]) dab(b.use(mix(c.claw, c.pale, 0.55), FLAT), place(PALM, z, s * a), r / g ** 0.3, 1, 6);
      if (s < 0) stand(b, place(PALM, 0.1, 1.25), [0, 0, 1], () => barnacle(b, 0.018));
    });
  }, 0.35, 260)])),
  thigh: plush(7304, (b) => cover(b, stalk([[0.036, 0, 0, 0], [0.01, 0, 0.034, 0.044], [-0.085, 0.004, 0.037, 0.052], [-0.19, 0, 0.029, 0.038], [-0.225, 0, 0.033, 0.041], [-0.262, 0, 0.026, 0.03], [-0.28, 0, 0, 0]]), ([, y, z]) => (y < -0.205 ? CRAB.joint : mix(CRAB.leg, CRAB.back, clamp(-z * 12, 0, 0.5))), { sides: 7, steps: 1 })),
  shin: plush(7305, (b) => cover(b, stalk([[0.02, 0, 0, 0], [0.0, 0, 0.027, 0.031], [-0.075, 0.003, 0.028, 0.034], [-0.142, 0, 0.022, 0.027], [-0.16, 0, 0.026, 0.03], [-0.215, 0, 0.018, 0.021], [-0.3045, 0, 0, 0]]), ([, y]) => (y < -0.19 ? CRAB.tip : y < -0.14 ? CRAB.joint : CRAB.leg), { sides: 6, steps: 1 })),
};

const crabTack = (age: number): Pieces => {
  const kit = KITS[age - 1];
  /** Le tapis suit le tour de la carapace, en retrait de `k` ; devant, il s'arrête derrière les yeux. */
  const mat: Cut = { n: 10, m: 5, at: (u, v) => {
    const x = (2 * u - 1) * 0.335;
    const hollow = Math.sqrt(Math.max(0, 1 - (x / 0.4) ** 2));
    return [x, lerp(-0.225 * hollow ** 0.8 + 0.0, 0.02 + 0.115 * hollow, v)];
  } };
  /** Une sangle qui descend du tapis, passe le bord et se perd sous le ventre. */
  const down = (b: Builder, a: number, from: number, wide = 0.042, count = 6): void => kit.belt(b, girth, [[a, from], [a, 0.85], [a, 1.0], [a, 1.16], [a, 1.4]], wide, count);
  const eye = (b: Builder, u: number, draw: () => void): void => { for (const s of SIDES) b.move(s * lerp(0.106, 0.134, u), lerp(0.02, 0.24, u), 0.014, () => b.roll(-s * 0.1, draw)); };
  return {
    body: part(7400 + age, (b) => {
      for (const s of SIDES) {
        down(b, s * 0.6, 0.5);
        down(b, Math.PI - s * 0.55, 0.62);
        down(b, s * 1.62, 0.74, 0.036, 5);
      }
      kit.rug(b, lid, mat, 1);
      for (const s of SIDES) {
        kit.gem(b, girth(s * 0.6, 0.8), [0, 0, 1], 0.032);
        kit.gem(b, girth(s * 1.62, 0.87), [s, 0, 0], 0.028);
        if (!far()) kit.gem(b, girth(Math.PI - s * 0.55, 0.88), [0, 0, -1], 0.026);
      }
      const seat: Seat = { skin: lid, y: 0.3, z: -0.025, g: 1, rear: -0.14, fore: 0.13, foot: 0.115, up: 0.011, heel: -1 };
      kit.saddle(b, seat);
      const rear = (x: number, z = -0.185): Spot => { const q = lid(x, z); return { p: lift(q, 0.014), n: unit([q.n[0], q.n[1] + 0.8, q.n[2]]) }; };
      if (age === 1) {
        // Une nasse d'osier et une corde lovée derrière la selle ; des os en travers du front.
        stand(b, rear(0.13), [0, 0, 1], () => { b.use('#c89a58', { vary: 0.08, snow: 0.1 }); turned(b, [[0.05, 0], [0.066, 0.035], [0.056, 0.075], [0.066, 0.085], [0.045, 0.082], [0, 0.06]], 9); });
        stand(b, rear(-0.13), [0, 0, 1], () => { for (const y of far() ? [0.02] : [0.014, 0.036]) cord(b, Array.from({ length: 9 }, (_, k): Vec3 => [Math.sin(k * TAU / 8) * 0.05, y, Math.cos(k * TAU / 8) * 0.05]), 0.014); });
        for (const s of far() ? [] : SIDES) stand(b, lid(s * 0.1, 0.165), [s, 0, 0.25], () => bone(b, 0.11, 0.0095), 0.012);
      }
      if (age === 2) for (const s of SIDES) kit.plate(b, lid, { n: 2, m: 2, at: (u, v) => [s * lerp(0.17, 0.3, u), lerp(-0.2, -0.09, v) - 0.03 * (1 - u) + 0.03 * u] }, 0.018, 0.8);
      if (age === 3) for (const s of SIDES) kit.plate(b, lid, { n: 2, m: 2, at: (u, v) => [s * lerp(0.15, 0.31, u), lerp(-0.19, -0.05, v) + 0.03 * u] }, 0.016, 0.9);
      if (age === 4) {
        for (const s of SIDES) stand(b, rear(s * 0.17, -0.165), [0, 0, -1], () => b.turn(Math.PI, () => satchel(b, 0.12, 0.1, 0.06, LEATHER, SADDLE, GILT)));
        b.move(0, lid(0, -0.2).p[1] + 0.052, -0.205, () => bedroll(b, 0.11, 0.038, () => dyed(b, '#efe5da'), BROWN));
        // La lanterne pend à une potence, devant, entre les deux yeux.
        b.use(BRASSY, METAL).tube([[0.05, 0.26, 0.1], [0.055, 0.36, 0.125], [0.05, 0.4, 0.17], [0.045, 0.39, 0.2]], 0.0085, 4);
        b.move(0.045, 0.39, 0.2, () => lantern(b, 0.85));
      }
      if (age === 5) {
        stand(b, rear(0.16, -0.165), [0, 0, -1], () => b.turn(Math.PI, () => satchel(b, 0.12, 0.1, 0.06, CANVAS, KHAKI, CHROME)));
        const q = rear(-0.14, -0.17);
        b.move(...q.p, () => radio(b, 1.05, 0.36));
      }
      if (age === 6) for (const s of SIDES) for (const [a, z, l] of far() ? [[0.2, -0.13, 0.12]] : [[0.13, -0.19, 0.1], [0.235, -0.13, 0.115], [0.29, -0.02, 0.11]]) {
        kit.plate(b, lid, { n: 2, m: 2, at: (u, v) => { const t = lerp(-0.045, 0.045, u); const w = 0.5 + a * 3.6; return [s * (a - Math.cos(w) * t + Math.sin(w) * (v - 0.35) * l), z - Math.sin(w) * t * -1 - Math.cos(w) * (v - 0.35) * l]; } }, 0.018, 0.9);
      }
    }),
    // Chaque époque s'occupe aussi des yeux.
    eyes: part(7410 + age, (b) => {
      const ring = (u: number, hue: string, high: number, thick: number, finish: Finish = METAL): void => eye(b, u, () => { b.use(hue, finish); hoop(b, lerp(0.035, 0.026, u), high, thick, 8); });
      if (age === 1) { for (const u of far() ? [0.5] : [0.4, 0.52, 0.64]) ring(u, CORD, 0.01, 0.009, MATT); eye(b, 0.5, () => b.move(0, -0.01, 0.036, () => b.pitch(1.3, () => scallop(b, 0.028)))); }
      if (age === 2) { ring(0.3, BRONZE, 0.016, 0.009); ring(0.72, SHINE, 0.012, 0.009); if (!far()) eye(b, 0.68, () => b.move(0, 0, 0.034, () => tassel(b, 0.065, () => dyed(b), SHINE))); }
      if (age === 3) { ring(0.35, STEEL, 0.032, 0.009); ring(0.78, BRASS, 0.01, 0.012); }
      if (age === 4) { ring(0.35, LEATHER, 0.024, 0.007, MATT); ring(0.76, BRASSY, 0.014, 0.011); }
      if (age === 5) for (const s of SIDES) b.move(s * 0.136, 0.312, 0.018, () => b.turn(s * 0.2, () => {
        // Une petite casquette à visière par œil.
        const n = far() ? 4 : 8;
        const brim = (k: number, out: number, y: number): Vec3 => { const a = lerp(-1.5, 1.5, k / n); const l = 0.066 + out * 0.062 * Math.cos(a) ** 0.6; return [Math.sin(a) * l * (1 - out * 0.1), 0.026 + y - out * 0.012, Math.cos(a) * l]; };
        for (let k = 0; k < n; k++) {
          lay(b.use('#5fc0a6', GLOSS), [brim(k, 0, 0.006), brim(k + 1, 0, 0.006), brim(k + 1, 1, 0.006), brim(k, 1, 0.006)], [0, 1, 0]);
          lay(b.use('#3f8f80', GLOSS), [brim(k, 0, 0), brim(k + 1, 0, 0), brim(k + 1, 1, 0), brim(k, 1, 0)], [0, -1, 0]);
          lay(b.use(CHROME, GLOSS), [brim(k, 1, 0), brim(k + 1, 1, 0), brim(k + 1, 1, 0.006), brim(k, 1, 0.006)], [0, 0, 1]);
        }
        dyed(b).lathe([[0.072, 0.016], [0.067, 0.04], [0.043, 0.064], [0, 0.076]], far() ? 6 : 9);
      }));
      if (age === 6) for (const u of far() ? [0.6] : [0.36, 0.64]) { ring(u, CERAMIC, 0.018, 0.011, GLAZE); if (!far()) ring(u, AQUA, 0.005, 0.0135, NIGHT); }
    }, 0),
    ...Object.fromEntries(SIDES.map((s) => [s < 0 ? 'clawr' : 'clawl', part(7420 + age, (b) => inHand(b, s, () => {
      const palm = bare(PALM);
      const cuff: Path = [[-Math.PI, 0.012], [0, 0.012], [Math.PI, 0.012]];
      kit.belt(b, palm, cuff, 0.034, far() ? 6 : 10);
      // La grosse pince porte une plaque ; l'autre, un ruban à la couleur.
      if (s < 0) kit.plate(b, palm, { n: 2, m: 2, at: (u, v) => [lerp(-0.85, 0.85, u), age === 6 ? lerp(0.145, 0.03, v) : lerp(0.035, 0.14, v)] }, 0.005, 0.55);
      else cloth(b, palm, { n: 8, m: 1, at: (u, v) => [lerp(-Math.PI, Math.PI, u), lerp(0.05, 0.095, v)] }, bands(10, 0), [0, 1], 0.006, () => dyed(b), () => dyed(b, FOLD));
    }))])),
  };
};

// ------------------------------------------------------- toutes

const AGES = [1, 2, 3, 4, 5, 6] as const;
const all = (mount: string, make: (age: number) => Pieces): Pieces =>
  Object.fromEntries(AGES.flatMap((age) => Object.entries(make(age)).map(([piece, m]) => [`tack:${mount}:${piece}@${age}`, m])));

export const CRAG_TACK: Record<string, () => MeshData> = {
  ...Object.fromEntries(Object.entries(bigcrab).map(([piece, m]) => [`beast:bigcrab:${piece}0`, m])),
  ...all('ibex', ibex),
  ...all('lizard', lizard),
  ...all('bigcrab', crabTack),
};
