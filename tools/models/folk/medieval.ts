import { clamp, cross, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, type MeshData } from '../lib/engine/mesh.ts';
import { belt, blade, BONE, CREAM, DARK, DOME, far, LEATHER, round, SKIN, STILL, strap, TEAM, type Ring } from '../folk.ts';

/**
 * Le Moyen Âge : un bourg de conte. Le colon porte la cotte et le lin, le chasseur l'arbalète et le gambison, le guerrier
 * les mailles et le surcot. Repères et teintes comme dans `folk.ts`.
 */

const TAU = Math.PI * 2;
const LINEN = '#f7ecd4';
const FLAX = '#e3cfa4';
const STEEL = '#8f9cab';
const BRIGHT = '#a9b6c2';
const LINKS = '#76828f';
const IRON = '#474d56';
const EDGE = '#b9c2c9';
const BRASS = '#e6b04a';
const ASH = '#e2c193';
const TAN = '#a8703f';
const HIDE = '#9a6238';
const OSIER = ['#c99a5b', '#b07f45', '#dfb777'] as const;
const METAL = { vary: 0.03, snow: 0 } as const;

// ------------------------------------------------------- les façons

const polar = (a: number, r: number, y: number): [number, number, number] => [Math.sin(a) * r, y, Math.cos(a) * r];
/** À la couleur du joueur ; un blanc cassé l'assombrit. */
const dyed = (b: Builder, shade = '#ffffff'): Builder => b.use(shade, TEAM);
/** Le rayon et la hauteur à une part du profil, du bas vers le haut. */
const along = (ring: Ring, t: number): readonly [number, number] => {
  const f = clamp(t, 0, 1) * (ring.length - 1);
  const k = Math.min(ring.length - 2, Math.floor(f));
  return [lerp(ring[k][0], ring[k + 1][0], f - k), lerp(ring[k][1], ring[k + 1][1], f - k)];
};
/** Une courbe souple qui part de `p` et finit en `s`, tirée par les deux autres. */
const curve = (n: number, p: Vec3, q: Vec3, r: Vec3, s: Vec3): Vec3[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n;
    const w = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
    const at = (i: 0 | 1 | 2): number => p[i] * w[0] + q[i] * w[1] + r[i] * w[2] + s[i] * w[3];
    return [at(0), at(1), at(2)];
  });
/** Une facette qui tourne le dos à `mid`, sans ses coins confondus. */
function plate(b: Builder, corners: readonly Vec3[], mid: Vec3, light = 1): void {
  const pts = corners.filter((p, i) => Math.hypot(...sub(p, corners[(i + corners.length - 1) % corners.length])) > 1e-5);
  if (pts.length < 3) return;
  const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
  const d = sub(pts[0], mid);
  b.face(d[0] * n[0] + d[1] * n[1] + d[2] * n[2] < 0 ? pts.reverse() : pts, light);
}
/** Un fer, un fût : des sections carrées le long de z. À chaque pas, le bas, le haut et la demi-épaisseur. */
export function forge(b: Builder, rows: ReadonlyArray<readonly [z: number, low: number, high: number, half: number]>): void {
  const corners = (k: number): Vec3[] => {
    const [z, low, high, half] = rows[k];
    return [[-half, low, z], [half, low, z], [half, high, z], [-half, high, z]];
  };
  for (let k = 1; k < rows.length; k++) {
    const [p, q] = [corners(k - 1), corners(k)];
    const mid: Vec3 = [0, (rows[k - 1][1] + rows[k - 1][2] + rows[k][1] + rows[k][2]) / 4, (rows[k - 1][0] + rows[k][0]) / 2];
    for (let s = 0; s < 4; s++) plate(b, [p[s], p[(s + 1) % 4], q[(s + 1) % 4], q[s]], mid);
  }
  const last = rows.length - 1;
  plate(b, corners(0), [0, (rows[0][1] + rows[0][2]) / 2, rows[1][0]]);
  if (rows[last][3] > 0) plate(b, corners(last), [0, (rows[last][1] + rows[last][2]) / 2, rows[last - 1][0]]);
}
/** Une étoffe à plis, de pan en pan : un pli sur deux rentre de `fold` au bas. `paint` choisit la couleur de chaque pan. */
function robe(b: Builder, rows: Ring, n: number, paint: (a: number, k: number) => void, fold = 0, from = 0, to = TAU, lined = false): void {
  const at = (s: number, k: number): Vec3 => polar(from + (s / n) * (to - from), rows[k][0] - (s % 2 ? fold * (1 - k / (rows.length - 1)) : 0), rows[k][1]);
  for (let s = 0; s < n; s++) {
    for (let k = 1; k < rows.length; k++) {
      paint(from + ((s + 0.5) / n) * (to - from), k - 1);
      const pane = [at(s, k - 1), at(s + 1, k - 1), at(s + 1, k), at(s, k)];
      b.face(pane, s % 2 ? 1 : 0.94);
      // L'envers ne se voit que près des bords.
      if (lined && Math.min(s, n - 1 - s) < n * 0.3) b.face(pane.reverse(), 0.88);
    }
  }
}
/** Un matelassage en losanges : chaque coussin bombe entre ses quatre coutures. */
function quilt(b: Builder, ring: Ring, n: number, rows: number, lift: number): void {
  if (far()) return void b.lathe(ring, 14);
  const at = (i: number, j: number, out = 0): Vec3 => {
    const [r, y] = along(ring, j / rows);
    return polar((i / n) * Math.PI, r + out, y);
  };
  for (let j = 0; j <= rows; j++) {
    for (let i = j % 2 ? 0 : 1; i < n * 2; i += 2) {
      const mid = at(i, j, lift);
      const seams: Vec3[] = [at(i - 1, j), ...(j > 0 ? [at(i, j - 1)] : []), at(i + 1, j), ...(j < rows ? [at(i, j + 1)] : [])];
      const open = j === 0 ? 0 : j === rows ? 2 : -1;
      seams.forEach((p, k) => {
        if (k !== open) b.face([mid, p, seams[(k + 1) % seams.length]]);
      });
    }
  }
}
/** Des mailles, ou de l'osier : des rangs de petites facettes décalées d'un demi-pas, chacune à sa lumière. */
export function mail(b: Builder, ring: Ring, n: number, rows: number, colors: readonly string[] = [LINKS], from = 0, to = TAU): void {
  const [cols, lines] = far() ? [Math.max(4, Math.round(n * 0.5)), Math.max(1, Math.round(rows / 3))] : [n, rows];
  const step = (to - from) / cols;
  for (let k = 0; k < lines; k++) {
    const [r0, y0] = along(ring, k / lines);
    const [r1, y1] = along(ring, (k + 1) / lines);
    for (let s = 0; s < cols; s++) {
      const a = from + (s + (k % 2 ? 0.5 : 0)) * step;
      const end = Math.min(a + step, to === TAU ? Infinity : to);
      b.use(colors[(s + k) % colors.length], { vary: far() ? 0.03 : 0.13, snow: 0 });
      b.face([polar(a, r0 + 0.004, y0), polar(end, r0 + 0.004, y0), polar(end, r1 - 0.001, y1), polar(a, r1 - 0.001, y1)]);
      // Le demi-pas laissé au bord d'un pan ouvert.
      if (k % 2 && s === 0 && to !== TAU) b.face([polar(from, r0 + 0.004, y0), polar(a, r0 + 0.004, y0), polar(a, r1 - 0.001, y1), polar(from, r1 - 0.001, y1)]);
    }
  }
}
/** Une jugulaire, des tempes au menton. */
export function chinstrap(b: Builder, color: string, r = 0.011): void {
  b.use(color, STILL);
  const side: Vec3[] = [[0.226, 0.27, 0.035], [0.232, 0.17, 0.05], [0.196, 0.055, 0.075], [0.1, -0.018, 0.1]];
  const half = far() ? [side[0], side[2]] : side;
  b.tube([...half, [0, -0.034, 0.108], ...half.map(([x, y, z]): Vec3 => [-x, y, z]).reverse()], r, 5);
}
/** Un clou à tête carrée, tourné vers +z. */
const stud = (b: Builder, r: number): void => void b.pitch(Math.PI / 2, () => b.lathe([[r, -0.003], [0, r * 0.5]], 4, { smooth: false }));
/** Une étoffe nouée : deux coques et deux pans, vus de devant. */
export function bow(b: Builder, size: number, tails: number): void {
  for (const s of [-1, 1]) {
    b.roll(s * 1.75, () => blade(b, [[0, size * 0.1, size * 0.1], [size * 0.6, size * 0.42, size * 0.2], [size * 1.05, size * 0.2, size * 0.1]]));
    if (tails > 0) b.move(0, 0, 0, () => b.roll(Math.PI + s * 0.28, () => blade(b, [[0, size * 0.12, size * 0.06], [tails * 0.75, size * 0.34, size * 0.08], [tails, 0, 0]])));
  }
  if (!far()) b.ball(size * 0.24, size * 0.22, size * 0.24, { detail: 0 });
}

// ------------------------------------------------------- les tenues

const neck = (b: Builder): void => void b.use('#ffffff', SKIN).move(0, 0.225, 0, () => b.lathe([[0.055, 0], [0.05, 0.06], [0, 0.065]], 9));
/** Une cotte teinte : le corps lisse, la jupe à plis, l'ourlet clair. */
function cotte(b: Builder, r: number, low: number): void {
  dyed(b).lathe(far() ? [[0.127, 0.05], [0.125, 0.16], [0.07, 0.245]] : [[0.127, 0.05], [0.128, 0.14], [0.114, 0.2], [0.07, 0.245], [0, 0.255]], 16);
  const n = far() ? 12 : 22;
  robe(b, [[r, low], [r - 0.006, low + 0.018], ...(far() ? [] : [[lerp(0.128, r, 0.55), lerp(0.055, low, 0.5)] as const]), [0.128, 0.055]], n, (_, k) => void (k === 0 ? b.use(CREAM, STILL) : dyed(b)), 0.014);
  if (!far()) b.use(DARK, STILL).lathe([[0, low + 0.02], [r - 0.02, low + 0.012]], 10);
  if (!far()) neck(b);
}
/** Un tablier de lin par-dessus la jupe, son liseré teint, et sa bavette. */
function linen(b: Builder, r: number, low: number, bib: boolean): void {
  const n = far() ? 2 : 3;
  const step = 0.72 / n;
  const rows = [[r + 0.011, low + 0.024], [r + 0.005, low + 0.044], [lerp(0.14, r, 0.5) + 0.006, lerp(0.055, low, 0.45)], [0.138, 0.06]] as const;
  for (let k = -n; k <= n; k++) {
    const [a0, a1] = [(k - 0.5) * step, (k + 0.5) * step];
    for (let j = 1; j < rows.length; j++) {
      const [[r0, y0], [r1, y1]] = [rows[j - 1], rows[j]];
      if (j === 1) dyed(b, '#eee4da');
      else b.use(LINEN, { vary: 0.015, snow: 0 });
      b.face([polar(a0, r0, y0), polar(a1, r0, y0), polar(a1, r1, y1), polar(a0, r1, y1)], k % 2 ? 1 : 0.96);
    }
    if (bib && Math.abs(k) < n) b.use(LINEN, { vary: 0.015, snow: 0 }).face([polar(a0, 0.138, 0.06), polar(a1, 0.138, 0.06), polar(a1 * 0.85, 0.135, 0.17), polar(a0 * 0.85, 0.135, 0.17)], k % 2 ? 1 : 0.96);
  }
}
/** Un lacet croisé sur le devant. */
function laces(b: Builder, low: number, high: number, wide: number, z: number, color: string): void {
  b.use(color, STILL);
  const n = far() ? 1 : 3;
  for (let k = 0; k < n; k++) {
    const [y0, y1] = [lerp(low, high, k / n), lerp(low, high, (k + 1) / n)];
    for (const s of [-1, 1]) b.tube([[s * wide, y0, z], [-s * wide, y1, z]], 0.0055, 4);
  }
}
/** Une bourse à cordons, pendue à la ceinture. */
function purse(b: Builder, color: string): void {
  b.use(color, STILL).lathe(far() ? [[0, -0.075], [0.036, -0.05], [0.014, 0]] : [[0, -0.078], [0.028, -0.073], [0.038, -0.05], [0.03, -0.024], [0.014, -0.008], [0.022, 0.006]], 9);
  if (far()) return;
  b.use(BRASS, STILL).move(0, -0.011, 0, () => b.lathe([[0.014, -0.004], [0.019, 0], [0.014, 0.004]], 7));
}
/** Un anneau et ses clés. */
function keys(b: Builder): void {
  b.size(1.35, 1.35, 1.35, () => bunch(b));
}
function bunch(b: Builder): void {
  if (far()) return void b.use(BRASS, METAL).move(0, -0.05, 0, () => b.box(0.03, 0.08, 0.01, { bevel: 0, middle: true }));
  b.use(IRON, METAL).tube(Array.from({ length: 8 }, (_, k): Vec3 => [Math.sin((k / 7) * TAU) * 0.019, Math.cos((k / 7) * TAU) * 0.019 - 0.012, 0]), 0.0045, 4);
  for (const [lean, long, color] of [[-0.3, 0.07, BRASS], [0.12, 0.082, STEEL]] as const) {
    b.use(color, METAL).move(lean * 0.03, -0.028, 0.004 + lean * 0.01, () => b.roll(lean, () => {
      b.move(0, -long / 2, 0, () => b.box(0.009, long, 0.009, { bevel: 0, middle: true }));
      b.move(0.012, -long + 0.012, 0, () => b.box(0.022, 0.018, 0.008, { bevel: 0, middle: true }));
      b.move(0, -0.002, 0, () => b.lathe([[0.006, -0.008], [0.014, 0], [0.006, 0.008]], 6));
    }));
  }
}

/** La cotte, le tablier de lin à bavette lacée, bretelles croisées dans le dos. */
const settler0 = (): MeshData => {
  const b = new Builder(3001);
  cotte(b, 0.178, -0.08);
  linen(b, 0.178, -0.08, true);
  belt(b, 0.043, 0.139, LEATHER, 0.03);
  if (!far()) b.use(BRASS, METAL).move(0, 0.058, 0.143, () => b.box(0.04, 0.036, 0.012, { bevel: 0.005, middle: true }));
  laces(b, 0.08, 0.158, 0.024, 0.139, TAN);
  b.use(FLAX, STILL);
  for (const s of [-1, 1]) {
    const path: Vec3[] = [[s * 0.07, 0.165, 0.112], [s * 0.066, 0.222, 0.055], [s * 0.05, 0.238, -0.03], [s * -0.01, 0.165, -0.125], [s * -0.066, 0.062, -0.12]];
    b.tube(far() ? [path[0], path[2], path[4]] : path, 0.0105, 4);
  }
  b.move(0, 0.056, -0.142, () => b.turn(Math.PI, () => bow(b.use(LINEN, STILL), 0.058, 0.1)));
  b.move(...polar(-0.62, 0.153, 0.046), () => b.turn(-0.62, () => purse(b, '#b5562f')));
  b.move(...polar(0.58, 0.162, 0.04), () => b.turn(0.58, () => keys(b)));
  return b.build(0.4);
};
/** La robe longue, le corselet lacé sur la chemise, le tablier court et brodé. */
const settler1 = (): MeshData => {
  const b = new Builder(3002);
  cotte(b, 0.188, -0.105);
  linen(b, 0.188, -0.09, false);
  b.use('#8a5232', { vary: 0.01, snow: 0 }).lathe([[0.133, 0.05], [0.136, 0.055], [0.134, 0.14], [0.13, 0.152], [0.12, 0.154]], 16);
  // La chemise paraît entre les bords du corselet, et au col.
  b.use(LINEN, STILL).move(0, 0.1, 0.13, () => b.box(0.046, 0.102, 0.016, { bevel: 0.004, middle: true }));
  laces(b, 0.056, 0.146, 0.026, 0.142, BRASS);
  b.use(LINEN, STILL).lathe([[0.094, 0.226], [0.098, 0.238], [0.074, 0.254], [0.06, 0.25]], 14);
  belt(b, 0.04, 0.14, FLAX, 0.022);
  b.move(0, 0.05, -0.144, () => b.turn(Math.PI, () => bow(b.use(LINEN, STILL), 0.062, 0.12)));
  b.move(...polar(-0.7, 0.158, 0.038), () => b.turn(-0.7, () => keys(b)));
  b.move(...polar(0.66, 0.158, 0.044), () => b.turn(0.66, () => purse(b, '#6f8a4c')));
  return b.build(0.4);
};

/** Le bas du gambison : des languettes piquées, en pointe. */
function tabs(b: Builder, n: number, r: number, y: number, long: number, colors: ReadonlyArray<() => void>): void {
  const wide = (Math.PI * r) / n;
  round(n, (a, k) => b.turn(a, () => b.move(0, y, r, () => b.pitch(-0.3, () => {
    colors[k % colors.length]();
    blade(b, [[-long, 0, 0], [-long * 0.62, wide * 1.12, 0.012], [0, wide * 0.98, 0.01]], [1]);
  }))));
}
/** Le crochet de ceinture qui sert à bander l'arbalète. */
function claw(b: Builder): void {
  if (far()) return;
  b.use(IRON, METAL).move(0, 0.028, 0.004, () => b.box(0.03, 0.045, 0.01, { bevel: 0, middle: true }));
  for (const s of [-1, 1]) b.tube([[s * 0.009, 0.01, 0.006], [s * 0.012, -0.022, 0.008], [s * 0.012, -0.03, 0.026], [s * 0.012, -0.014, 0.034]], 0.0055, 4);
}
/** Le gambison matelassé, teint, à col haut et boucles de cuir. */
const hunter0 = (): MeshData => {
  const b = new Builder(3003);
  quilt(dyed(b), [[0.118, 0.045], [0.121, 0.1], [0.12, 0.15], [0.108, 0.2], [0.072, 0.243]], 11, 6, 0.0095);
  b.use(DARK, STILL).lathe([[0, -0.03], [0.128, -0.036], [0.115, 0.05]], 10);
  tabs(b, 11, 0.12, 0.052, 0.13, [() => dyed(b), () => dyed(b, '#ddd2c8')]);
  dyed(b, '#eee6de').lathe([[0.094, 0.222], [0.1, 0.228], [0.098, 0.262]], 12);
  b.use(CREAM, STILL).lathe([[0.098, 0.256], [0.104, 0.262], [0.094, 0.27]], 12);
  neck(b);
  belt(b, 0.036, 0.121, DARK, 0.03);
  if (!far()) for (const y of [0.092, 0.135, 0.178]) {
    const z = y > 0.16 ? 0.119 : 0.131;
    b.use(LEATHER, STILL).move(0, y, z, () => b.box(0.066, 0.014, 0.008, { bevel: 0, middle: true }));
    b.use(BRASS, METAL).move(0.012, y, z + 0.004, () => b.box(0.018, 0.022, 0.008, { bevel: 0, middle: true }));
  }
  strap(b, 0.135, LEATHER);
  b.move(0, 0.03, 0.124, () => claw(b));
  b.move(...polar(-0.95, 0.142, 0.036), () => b.turn(-0.95, () => purse(b, HIDE)));
  return b.build(0.35);
};
/** Le gambison de lin écru, sous une pèlerine teinte à bord découpé. */
const hunter1 = (): MeshData => {
  const b = new Builder(3004);
  quilt(b.use('#e9d2a2', { vary: 0.02, snow: 0 }), [[0.118, 0.045], [0.121, 0.09], [0.12, 0.13], [0.114, 0.18]], 11, 5, 0.0095);
  b.use(DARK, STILL).lathe([[0, -0.03], [0.128, -0.036], [0.115, 0.05]], 10);
  tabs(b, 11, 0.12, 0.052, 0.13, [() => dyed(b), () => void b.use('#e9d2a2', { vary: 0.02, snow: 0 })]);
  neck(b);
  belt(b, 0.036, 0.121, LEATHER, 0.03);
  if (!far()) b.use(BRASS, METAL).move(0, 0.051, 0.125, () => b.box(0.036, 0.036, 0.012, { bevel: 0.005, middle: true }));
  strap(b, 0.132, DARK);
  // Un couteau dans sa gaine.
  b.move(-0.082, 0.03, 0.1, () => b.turn(-0.6, () => b.roll(0.2, () => {
    b.use(DARK, STILL);
    blade(b, [[-0.1, 0, 0], [-0.07, 0.013, 0.009], [0.012, 0.015, 0.01]]);
    b.use(BONE, STILL).tube([[0, 0.012, 0], [0, 0.055, 0]], [0.009, 0.012], 5);
  })));
  const n = far() ? 8 : 12;
  round(n, (a, k) => b.turn(a, () => b.move(0, 0.15, 0.148, () => b.pitch(-0.12, () => {
    dyed(b, k % 2 ? '#ffffff' : '#e6dcd2');
    blade(b, [[-0.066, 0, 0], [-0.03, 0.036 * (12 / n), 0.008], [0.01, 0.036 * (12 / n), 0.004]], [1]);
  }))));
  dyed(b).lathe(far() ? [[0.155, 0.138], [0.146, 0.185], [0.066, 0.25]] : [[0.148, 0.128], [0.157, 0.142], [0.152, 0.175], [0.12, 0.22], [0.066, 0.25]], 16);
  b.use(CREAM, STILL).lathe(far() ? [[0.16, 0.136], [0.158, 0.154]] : [[0.158, 0.138], [0.161, 0.145], [0.156, 0.155]], 16);
  if (!far()) b.use(BRASS, METAL).move(0, 0.214, 0.122, () => b.pitch(0.9, () => b.lathe([[0.022, -0.006], [0.02, 0.006], [0, 0.012]], 8)));
  return b.build(0.35);
};

/** Une épaulière de plates : le dôme peint, ses lames d'acier dessous. */
function pauldron(b: Builder, s: number, crest: boolean): void {
  b.move(s * 0.168, 0.198, 0, () => b.roll(-s * 0.55, () => {
    b.use(STEEL, METAL).lathe(far() ? [[0.09, -0.064], [0.078, -0.012]] : [[0.082, -0.066], [0.091, -0.062], [0.084, -0.034]], 11);
    if (!far()) b.use(BRIGHT, METAL).lathe([[0.08, -0.042], [0.088, -0.038], [0.08, -0.01]], 11);
    dyed(b).lathe(far() ? [[0.082, -0.014], [0.062, 0.03], [0, 0.056]] : [[0.085, -0.014], [0.073, 0.02], [0.042, 0.047], [0, 0.057]], 11);
    b.use(crest ? BRASS : BRIGHT, METAL);
    if (crest) b.tube(Array.from({ length: far() ? 4 : 6 }, (_, k): Vec3 => { const a = 0.15 + (k / (far() ? 3 : 5)) * (Math.PI - 0.3); return [0, Math.sin(a) * 0.066 - 0.008, Math.cos(a) * 0.082]; }), 0.0095, 5);
    else if (!far()) b.move(0, 0.055, 0, () => b.ball(0.016, 0.012, 0.016, { detail: 0 }));
  }));
}
/** Le haubert sous le surcot parti ; le second est écartelé, avec des rondelles aux aisselles. */
const warrior = (v: 0 | 1) => (): MeshData => {
  const b = new Builder(3005 + v);
  const ivory = (): void => void b.use('#f6e6c2', { vary: 0.01, snow: 0.1 });
  const pied = (a: number, k: number): void => void ((Math.sin(a) < 0) !== (v === 1 && k < 2) ? dyed(b) : ivory());
  mail(b, [[0.196, -0.098], [0.186, -0.03]], 20, 3);
  b.use(DARK, STILL).lathe([[0, -0.075], [0.186, -0.08]], 10);
  const n = far() ? 10 : 20;
  b.size(1.04, 1, 0.94, () => {
    robe(b, [[0.2, -0.056], [0.182, 0.0], [0.156, 0.05]], n, pied, 0.016);
    robe(b, far() ? [[0.156, 0.05], [0.166, 0.13], [0.084, 0.245]] : [[0.156, 0.05], [0.167, 0.12], [0.155, 0.19], [0.084, 0.245]], n, (a, k) => pied(a, k + 2));
    belt(b, 0.028, 0.163, DARK, 0.038);
    if (!far()) round(7, (a) => b.use(BRASS, METAL).move(...polar(a, 0.169, 0.047), () => b.turn(a, () => b.box(0.024, 0.024, 0.008, { bevel: 0, middle: true }))), 0.35, 0.35 + TAU);
    b.use(BRASS, METAL).move(0, 0.047, 0.169, () => b.box(0.056, 0.05, 0.016, { bevel: 0.007, middle: true }));
    b.use(DARK, STILL).move(-0.034, 0.03, 0.172, () => b.pitch(-0.24, () => b.move(0, -0.05, 0.004, () => b.box(0.022, 0.1, 0.009, { bevel: 0, middle: true }))));
  });
  if (!far()) neck(b);
  // Le colletin de mailles.
  mail(b, [[0.142, 0.196], [0.118, 0.236], [0.1, 0.266]], 14, 3);
  for (const s of [-1, 1]) {
    pauldron(b, s, v === 1);
    if (v === 1) b.use(STEEL, METAL).move(s * 0.128, 0.146, 0.126, () => b.turn(s * 0.5, () => b.pitch(Math.PI / 2 - 0.1, () => {
      b.lathe(far() ? [[0.038, 0], [0, 0.014]] : [[0.04, -0.002], [0.034, 0.006], [0.016, 0.008], [0, 0.021]], 9);
    })));
  }
  return b.build(0.35);
};
/** Une cape doublée de clair, au bord découpé en feuilles. */
const cape = (): MeshData => {
  const b = new Builder(3007);
  const [cols, rows] = far() ? [6, 2] : [10, 4];
  const at = (i: number, v: number): Vec3 => {
    const u = (i / cols) * 2 - 1;
    const wide = 0.128 + v * 0.088;
    return [u * wide, -v * 0.3 + (1 - u * u) * 0.014, (1 - u * u) * -0.036 - 0.08 * v ** 0.8 + (i % 2 ? -0.017 : 0.011) * v];
  };
  const sheet = (pts: Vec3[], light: number, shade: string): void => {
    dyed(b, shade).face([...pts].reverse(), light);
    b.use('#f3dfb4', { vary: 0.01, snow: 0 }).face(pts.map(([x, y, z]): Vec3 => [x, y, z + 0.008]), 0.86);
  };
  for (let i = 0; i < cols; i++) {
    const light = i % 2 ? 1 : 0.92;
    for (let j = 0; j < rows; j++) sheet([at(i, j / rows), at(i, (j + 1) / rows), at(i + 1, (j + 1) / rows), at(i + 1, j / rows)], light, '#ffffff');
    const [p, q] = [at(i, 1), at(i + 1, 1)];
    const low = (f: number, y: number): Vec3 => [lerp(p[0], q[0], f), p[1] - y, lerp(p[2], q[2], f) - y * 0.12];
    sheet(far() ? [p, low(0.5, 0.055), q] : [p, low(0.08, 0.026), low(0.5, 0.06), low(0.92, 0.026), q], light, '#ffffff');
    // Un galon au-dessus des feuilles.
    const lace = (k: number, v: number): Vec3 => { const [x, y, z] = at(k, v); return [x, y, z - 0.004]; };
    b.use(CREAM, STILL).face([lace(i + 1, 0.86), lace(i + 1, 0.93), lace(i, 0.93), lace(i, 0.86)], light);
  }
  for (const s of [-1, 1]) b.use(BRASS, METAL).move(s * 0.12, 0.006, 0.01, () => b.ball(0.025, 0.025, 0.016, { detail: far() ? 0 : 1 }));
  return b.build(0.2);
};

// ------------------------------------------------------- les bras et les jambes

/** Le rond de l'épaule, en haut d'une manche. */
const shoulder = (b: Builder, r: number): void => void b.move(0, 0.012, 0, () => b.lathe([[r, 0], [r * 0.74, r * 0.7], [0, r]], 9));
const hand = (b: Builder): void => {
  b.use('#ffffff', SKIN).move(0.012, -0.172, 0.011, () => b.ball(0.038, 0.041, 0.04, { detail: 2 }));
  if (!far()) b.move(0, -0.163, 0.045, () => b.ball(0.014, 0.018, 0.014, { detail: 0 }));
};
/** La manche de la cotte, retroussée sur la chemise. */
const sleeve = (): MeshData => {
  const b = new Builder(3011);
  dyed(b).tube([[0, 0.012, 0], [0.008, -0.05, 0], [0.011, -0.098, 0.003]], [0.045, 0.045, 0.053], 9);
  shoulder(b, 0.045);
  b.use(LINEN, STILL).tube([[0.011, -0.09, 0.003], [0.011, -0.102, 0.004], [0.012, -0.12, 0.006]], [0.052, 0.059, 0.05], 9);
  b.use('#ffffff', SKIN).tube([[0.012, -0.112, 0.005], [0.012, -0.15, 0.008]], [0.038, 0.035], 8);
  hand(b);
  return b.build(0.2);
};
/** La manche piquée de l'arbalétrier, et sa manchette de cuir. */
const quilted = (): MeshData => {
  const b = new Builder(3012);
  const rows = far() ? [[0.012, 0.045], [-0.05, 0.05], [-0.098, 0.046]] : [[0.012, 0.043], [-0.01, 0.05], [-0.028, 0.043], [-0.044, 0.051], [-0.06, 0.044], [-0.076, 0.051], [-0.094, 0.043]];
  dyed(b).tube(rows.map(([y]): Vec3 => [-y * 0.1, y, 0.002]), rows.map(([, r]) => r), 9);
  shoulder(b, 0.044);
  b.use(LEATHER, STILL).tube([[0.011, -0.09, 0.004], [0.012, -0.146, 0.008]], [0.05, 0.043], 9);
  if (!far()) b.use(DARK, STILL).tube([[0.012, -0.112, 0.006], [0.012, -0.124, 0.007]], [0.051, 0.049], 9);
  hand(b);
  return b.build(0.2);
};
/** La manche de mailles, la cubitière et le gantelet. */
const mailed = (): MeshData => {
  const b = new Builder(3013);
  b.move(0.008, 0, 0.002, () => mail(b, [[0.044, -0.105], [0.046, -0.05], [0.045, 0.02]], 8, 4));
  b.use(BRIGHT, METAL).move(0.012, -0.083, -0.012, () => b.ball(0.053, 0.03, 0.047, { detail: 1 }));
  b.use(STEEL, METAL).tube([[0.012, -0.104, 0.005], [0.012, -0.15, 0.009]], [0.058, 0.043], 9);
  if (!far()) b.use(BRASS, METAL).tube([[0.012, -0.099, 0.005], [0.012, -0.108, 0.005]], [0.06, 0.06], 9);
  b.use('#9aa5b0', METAL).move(0.012, -0.172, 0.011, () => b.ball(0.042, 0.043, 0.043));
  if (!far()) b.move(0, -0.163, 0.047, () => b.ball(0.015, 0.019, 0.015, { detail: 0 }));
  return b.build(0.2);
};
/** Un pied chaussé d'une pièce, du talon au bout qui s'effile et se relève ; `lames` y marque des plates. */
const shoe = (b: Builder, color: string, tip: number, lames = false): void => {
  const rows = [[-0.062, 0, 0.004], [-0.052, 0, 0.034], [-0.022, 0, 0.051], [0.02, 0, 0.054], [0.055, -0.003, 0.046], [0.086, -0.008, 0.031], [tip - 0.012, -0.006, 0.015], [tip, 0.008, 0.003]] as const;
  const kept = far() ? rows.filter((_, k) => k === 0 || k === 2 || k === 4 || k === 7) : rows;
  b.use(color, lames ? METAL : { vary: 0.02, snow: 0.2 }).move(0, -0.217, 0, () => b.size(1.06, 0.68, 1, () => {
    b.tube(kept.map(([z, y]): Vec3 => [0, y, z]), kept.map(([, , r]) => r), 10);
    if (lames && !far()) for (const [z, r] of [[0.012, 0.058], [0.042, 0.053], [0.068, 0.043]]) b.tube([[0, 0, z], [0, -0.002, z + 0.02]], [r, r - 0.006], 10);
  }));
};
/** Des chausses et des poulaines courtes, à revers. */
const hose = (): MeshData => {
  const b = new Builder(3014);
  b.use('#b98a4e', { vary: 0, snow: 0 }).tube([[0, 0.03, 0], [0, -0.09, 0], [0, -0.2, 0]], [0.061, 0.053, 0.047], 9);
  b.use(TAN, STILL).tube([[0, -0.156, 0], [0, -0.166, 0], [0, -0.182, 0]], [0.05, 0.061, 0.056], 9);
  b.use('#6a4128', STILL).tube([[0, -0.172, 0], [0, -0.215, 0]], [0.053, 0.053], 9);
  shoe(b, '#6a4128', 0.134);
  return b.build(0.2);
};
/** Des chausses vertes dans de hautes bottes souples. */
const boots = (): MeshData => {
  const b = new Builder(3015);
  b.use('#6d7a45', { vary: 0, snow: 0 }).tube([[0, 0.03, 0], [0, -0.09, 0], [0, -0.13, 0]], [0.059, 0.051, 0.048], 9);
  b.use('#7d4d2d', { vary: 0.02, snow: 0.2 }).tube([[0, -0.09, 0], [0, -0.15, 0.002], [0, -0.215, 0]], [0.054, 0.05, 0.052], 9);
  b.use('#c08a55', STILL).tube([[0, -0.082, 0], [0, -0.088, 0], [0, -0.118, 0]], [0.05, 0.061, 0.064], 9);
  shoe(b, '#7d4d2d', 0.126);
  return b.build(0.2);
};
/** Des mailles, une genouillère et un soleret de plates. */
const greave = (): MeshData => {
  const b = new Builder(3016);
  mail(b, [[0.05, -0.12], [0.056, -0.04], [0.06, 0.03]], 8, 4);
  b.use(STEEL, METAL).tube([[0, -0.122, 0], [0, -0.21, 0]], [0.054, 0.054], 9);
  b.use(BRIGHT, METAL).move(0, -0.11, 0.014, () => b.ball(0.061, 0.037, 0.059));
  if (!far()) for (const s of [-1, 1]) b.use(BRASS, METAL).move(s * 0.061, -0.11, 0.012, () => b.ball(0.01, 0.014, 0.014, { detail: 0 }));
  shoe(b, '#97a3af', 0.13, true);
  return b.build(0.2);
};

// ------------------------------------------------------- les coiffes

/** Le tour du visage dans une capuche : il descend sur le front et passe sous le menton. */
const brim = (t: number): Vec3 => {
  const s = Math.sin(t);
  return [Math.cos(t) * 0.208, 0.152 + s * 0.178, (far() ? 0.09 : 0.08) + 0.115 * Math.max(0, s) + 0.03 * Math.max(0, -s)];
};
/** Une capuche d'un seul tenant : le tour de tête, le front qui avance, la doublure roulée, et la pointe qui suit `path`. */
function cowl(b: Builder, path: readonly Vec3[], radii: readonly number[], front: () => void, lining: () => void): void {
  const keep = <T>(all: readonly T[]): T[] => all.filter((_, k) => !far() || k === 0 || k % 2 === 1 || k === all.length - 1);
  dyed(b).tube(keep(path), keep(radii), 18);
  front();
  b.move(0, 0.202, 0, () => b.pitch(Math.PI / 2, () => b.lathe([[0.252, -0.118], [0.267, -0.03], [0.267, 0.035]], 20)));
  const n = far() ? 12 : 20;
  // De loin, moins de pans : on les écarte un peu, pour que le front ne perce pas.
  const swell = far() ? 1.05 : 1;
  const edge = (k: number): Vec3 => { const a = (k / n) * TAU; return [Math.cos(a) * 0.267 * swell, 0.202 + Math.sin(a) * 0.267 * swell, 0.035]; };
  for (let k = 0; k < n; k++) plate(b, [edge(k), edge(k + 1), brim(((k + 1) / n) * TAU), brim((k / n) * TAU)], [0, 0.2, 0], k % 2 ? 1 : 0.97);
  lining();
  b.tube(Array.from({ length: n + 1 }, (_, k) => brim((k / n) * TAU)), 0.021, 6);
}
/** Le chaperon : une longue pointe qui retombe de côté, et une collerette découpée. */
const chaperon = (): MeshData => {
  const b = new Builder(3021);
  const tail: Vec3[] = [[0, 0.202, -0.03], [0, 0.202, -0.105], [0, 0.238, -0.185], [0.01, 0.296, -0.262], [0.04, 0.35, -0.335], [0.09, 0.372, -0.4], [0.145, 0.34, -0.445], [0.185, 0.255, -0.455], [0.203, 0.145, -0.425], [0.205, 0.04, -0.375]];
  cowl(b, tail, [0.262, 0.25, 0.215, 0.158, 0.108, 0.076, 0.057, 0.046, 0.039, 0.034], () => dyed(b), () => b.use('#f2d596', STILL));
  b.use('#f2d596', STILL).move(...tail[tail.length - 1], () => {
    b.lathe(far() ? [[0, -0.05], [0.038, 0.012]] : [[0.03, -0.014], [0.038, -0.004], [0.036, 0.01], [0.028, 0.016]], 8);
    if (!far()) b.lathe([[0.008, -0.072], [0.03, -0.062], [0.024, -0.03], [0.012, -0.012]], 7);
  });
  const n = far() ? 8 : 13;
  round(n, (a, k) => b.turn(a, () => b.move(0, -0.032, 0.176, () => b.pitch(-0.35, () => {
    dyed(b, k % 2 ? '#ffffff' : '#e6dcd2');
    blade(b, [[-0.056, 0, 0], [-0.026, 0.042 * (13 / n), 0.007], [0.012, 0.042 * (13 / n), 0.004]], [1]);
  }))));
  dyed(b).lathe(far() ? [[0.184, -0.04], [0.14, 0.03]] : [[0.178, -0.046], [0.184, -0.036], [0.17, -0.004], [0.15, 0.04]], 16);
  if (!far()) for (const [y, z] of [[-0.036, 0.186], [-0.008, 0.172]]) b.use(BRASS, METAL).move(0, y, z - 0.002, () => b.pitch(Math.PI / 2, () => b.lathe([[0.013, 0], [0.011, 0.007], [0, 0.009]], 8)));
  return b.build(0.25);
};
/** La coiffe de lin froncée, son large revers teint et brodé, un voile sur la nuque, nouée derrière et sous le menton. */
const coif = (): MeshData => {
  const b = new Builder(3022);
  const lin = (shade = LINEN): Builder => b.use(shade, { vary: 0.012, snow: 0.2 });
  b.move(0, 0.268, -0.014, () => b.pitch(-0.14, () => {
    const puff: Ring = [[0.25, 0.06], [0.254, 0.105], [0.224, 0.155], [0.164, 0.19], [0.08, 0.206], [0, 0.209]];
    lin().lathe(far() ? [[0.268, 0.08], [0.228, 0.155], [0.08, 0.206], [0, 0.209]] : puff, 20);
    // Les fronces, serrées au revers, se perdent vers le sommet.
    if (!far()) round(15, (a) => lin(FLAX).tube(puff.slice(0, 4).map(([r, y]) => polar(a, r - 0.001, y)), [0.009, 0.007, 0.005, 0.001], 3));
    dyed(b).lathe(far() ? [[0.24, -0.024], [0.288, 0.0], [0.274, 0.1]] : [[0.238, -0.026], [0.27, -0.026], [0.286, -0.006], [0.294, 0.05], [0.282, 0.1], [0.244, 0.108]], 20);
    if (!far()) round(16, (a) => b.use(CREAM, STILL).move(...polar(a, 0.291, 0.03), () => b.turn(a, () => b.roll(Math.PI / 4, () => b.box(0.029, 0.029, 0.01, { bevel: 0, middle: true })))), Math.PI / 16, Math.PI * 2.0625);
  }));
  // Le voile, à l'ourlet teint.
  const veil: Ring = far() ? [[0.268, -0.045], [0.268, 0.0], [0.264, 0.28]] : [[0.268, -0.05], [0.268, -0.012], [0.274, 0.13], [0.264, 0.28]];
  b.move(0, 0, -0.012, () => robe(b, veil, far() ? 8 : 16, (_, k) => void (k === 0 ? dyed(b) : lin()), 0.02, Math.PI - 1.92, Math.PI + 1.92, true));
  b.move(0, 0.2, -0.292, () => b.turn(Math.PI, () => b.pitch(0.06, () => bow(dyed(b), 0.115, 0.25))));
  chinstrap(b, LINEN, 0.0125);
  b.move(0, -0.034, 0.122, () => bow(b.use(LINEN, STILL), 0.05, 0));
  return b.build(0.25);
};
/** Le chapeau de fer : large bord d'acier, calotte pointue à quartiers teints. */
const kettle = (): MeshData => {
  const b = new Builder(3023);
  b.move(0, 0.304, -0.016, () => b.pitch(-0.27, () => {
    b.use(STEEL, { vary: 0.02, snow: 0.2 }).lathe(far() ? [[0.316, -0.034], [0.24, 0.012]] : [[0.2, -0.004], [0.312, -0.036], [0.314, -0.024], [0.246, 0.012]], 22);
    b.use(BRIGHT, METAL).lathe(far() ? [[0.306, -0.038], [0.326, -0.028], [0.306, -0.018]] : [[0.304, -0.042], [0.32, -0.04], [0.327, -0.029], [0.32, -0.019], [0.304, -0.018]], 22);
    const crown: Ring = [[0.24, 0.0], [0.238, 0.045], [0.214, 0.11], [0.164, 0.17], [0.09, 0.222], [0.03, 0.252]];
    dyed(b).lathe(far() ? crown.filter((_, k) => k % 2 === 0 || k === 5) : crown, 18);
    b.use(STEEL, METAL).lathe(far() ? [[0.254, 0], [0.247, 0.038]] : [[0.238, -0.004], [0.254, 0.002], [0.25, 0.034], [0.236, 0.038]], 18);
    const ribs = far() ? 2 : 3;
    for (let k = 0; k < ribs; k++) b.turn((k / ribs) * Math.PI, () => {
      const arch = [...(far() ? [crown[2], crown[4]] : crown.slice(1)), [0, 0.262] as const];
      b.tube([...arch.map(([r, y]): Vec3 => [0, y + 0.002, r + 0.002]), ...arch.slice(0, -1).reverse().map(([r, y]): Vec3 => [0, y + 0.002, -r - 0.002])], 0.0125, 4);
    });
    b.use(BRASS, METAL).move(0, 0.244, 0, () => b.lathe(far() ? [[0.034, 0], [0, 0.06]] : [[0.034, 0], [0.03, 0.016], [0.013, 0.026], [0.02, 0.044], [0, 0.062]], 8));
    if (!far()) round(12, (a) => b.move(...polar(a, 0.252, 0.018), () => b.turn(a, () => stud(b, 0.016))), 0.26, 0.26 + TAU);
  }));
  chinstrap(b, LEATHER);
  return b.build(0.25);
};
/** Une longue plume barrée, comme un ruban courbe qui se voit des deux côtés. */
export function quill(b: Builder, path: readonly Vec3[], wide: number, facing: Vec3, paint: (k: number) => void): void {
  const n = path.length - 1;
  const edge = path.map((p, k) => {
    const side = unit(cross(facing, sub(path[Math.min(n, k + 1)], path[Math.max(0, k - 1)])));
    const w = wide * Math.sin(Math.PI * Math.min(1, 0.1 + (k / n) * 0.9)) ** 0.6 * (k === n ? 0 : 1);
    return [-1, 1].map((s): Vec3 => [p[0] + side[0] * w * s, p[1] + side[1] * w * s, p[2] + side[2] * w * s]);
  });
  for (let k = 0; k < n; k++) {
    paint(k);
    const quad = [edge[k][0], edge[k][1], ...(k < n - 1 ? [edge[k + 1][1], edge[k + 1][0]] : [edge[n][0]])];
    b.face(quad, 1).face([...quad].reverse(), 0.94);
  }
}
/** La capuche de cuir, sa pointe teinte, et une plume de faisan au côté. */
const feathered = (): MeshData => {
  const b = new Builder(3024);
  const point: Vec3[] = [[0, 0.202, -0.03], [0, 0.202, -0.105], [0, 0.24, -0.185], [0, 0.298, -0.265], [0, 0.375, -0.345], [0, 0.465, -0.44]];
  cowl(b, point, [0.26, 0.248, 0.214, 0.151, 0.08, 0], () => b.use(HIDE, { vary: 0, snow: 0.1 }), () => dyed(b));
  b.use(DARK, STILL).move(0, 0.202, -0.12, () => b.pitch(Math.PI / 2, () => b.lathe([[0.246, -0.01], [0.258, 0], [0.256, 0.012]], 20)));
  // Le point sellier qui tient le cuir.
  if (!far()) round(16, (a) => b.use(CREAM, STILL).move(Math.sin(a) * 0.262, 0.202 + Math.cos(a) * 0.262, -0.088, () => b.roll(-a, () => b.box(0.009, 0.008, 0.03, { bevel: 0, middle: true }))), -1.9, 1.9);
  const long = curve(far() ? 5 : 11, [0.222, 0.29, 0.03], [0.27, 0.46, 0.04], [0.27, 0.66, -0.1], [0.24, 0.7, -0.36]);
  quill(b, long, 0.03, [0.6, 0.3, 0.75], (k) => void b.use(k % 2 ? '#5b3520' : k > 6 ? '#e3b064' : '#c78443', { vary: 0.02, snow: 0 }));
  quill(b, curve(far() ? 3 : 6, [0.224, 0.29, 0.0], [0.28, 0.38, -0.02], [0.3, 0.48, -0.12], [0.29, 0.5, -0.25]), 0.03, [0.6, 0.3, 0.75], () => void dyed(b));
  b.use(BRASS, METAL).move(0.246, 0.272, 0.035, () => b.turn(1.35, () => b.pitch(Math.PI / 2, () => b.lathe([[0.03, -0.01], [0.031, 0.004], [0.02, 0.012], [0, 0.016]], 9))));
  return b.build(0.25);
};
/** Une plume d'autruche : une palme large, bombée, les barbes couchées vers le bout, qui retombe. */
export function ostrich(b: Builder, path: readonly Vec3[], wide: number, lean: number, paint: () => void): void {
  const n = path.length - 1;
  const edge = (k: number, s: number): Vec3 => {
    const way = unit(sub(path[Math.min(n, k + 1)], path[Math.max(0, k - 1)]));
    const side = unit(cross([lean, 0.4, 1], way));
    const up = cross(way, side);
    const w = wide * (0.34 + 0.72 * Math.sin(Math.PI * Math.min(1, 0.08 + (k / n) * 0.74))) * (k % 2 ? 1.1 : 0.84);
    const on = k === n ? 0.25 : 0.55;
    return [0, 1, 2].map((i) => path[k][i] + side[i] * w * s - up[i] * w * 0.42 + way[i] * wide * on) as unknown as Vec3;
  };
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
    const quad = [path[k], edge(k, s), edge(k + 1, s), path[k + 1]];
    const out = s < 0 ? quad : [...quad].reverse();
    paint();
    b.face([...out].reverse(), k % 2 ? 1 : 0.92).face(out, 0.8);
  }
  const tip = path[n];
  const [p, q] = [edge(n, -1), edge(n, 1)];
  const way = unit(sub(tip, path[n - 1]));
  const end: Vec3 = [tip[0] + way[0] * wide * 0.75, tip[1] + way[1] * wide * 0.75, tip[2] + way[2] * wide * 0.75];
  paint();
  b.face([tip, p, end]).face([tip, end, q]).face([tip, end, p], 0.8).face([tip, q, end], 0.8);
}
/** Le grand casque : la visière relevée sur le front, et trois plumes couchées en arrière. */
const armet = (): MeshData => {
  const b = new Builder(3025);
  b.move(0, 0.272, -0.014, () => b.pitch(-0.2, () => b.size(0.965, 1, 0.965, () => {
    b.use(STEEL, { vary: 0.02, snow: 0.2 }).lathe(far() ? [DOME[1], DOME[2], DOME[4], DOME[6]] : DOME, 18);
    b.use(BRASS, METAL).lathe(far() ? [[0.267, -0.012], [0.265, 0.022]] : [[0.25, -0.014], [0.267, -0.008], [0.267, 0.018], [0.252, 0.024]], 18);
    b.use(BRIGHT, METAL).tube(Array.from({ length: far() ? 5 : 9 }, (_, k): Vec3 => { const a = 0.3 + (k / (far() ? 4 : 8)) * (Math.PI - 0.5); return [0, Math.sin(a) * 0.205 + 0.006, Math.cos(a) * 0.248]; }), 0.018, 5);
    // La visière, relevée : sa face regarde le ciel, avec sa vue et ses trous. De 0, le menton, à 1, le front.
    const n = far() ? 6 : 12;
    const visor = (k: number, t: number, lift = 0): Vec3 => {
      const a = (k / n - 0.5) * 2.84;
      const c = Math.max(0, Math.cos(a * 1.06));
      const snout = 0.03 * Math.max(0, 1 - Math.abs(a) * 1.6);
      return polar(a, lerp(0.272 + 0.066 * c + snout, 0.266 - 0.042 * c, t) + lift * 0.4, lerp(0.04 + 0.096 * c ** 0.8, 0.074 + 0.125 * c ** 0.6, t) + lift);
    };
    const pane = (k0: number, k1: number, t0: number, t1: number, lift = 0): Vec3[] => [visor(k0, t0, lift), visor(k1, t0, lift), visor(k1, t1, lift), visor(k0, t1, lift)];
    for (let k = 0; k < n; k++) {
      b.use(STEEL, METAL).face(pane(k, k + 1, 0, 1), k % 2 ? 1.12 : 1.05);
      b.use(LINKS, METAL).face(pane(k, k + 1, 0, 1, -0.016).reverse(), 0.8);
      b.use(BRASS, METAL).face([visor(k, 0, -0.016), visor(k + 1, 0, -0.016), visor(k + 1, 0, 0.004), visor(k, 0, 0.004)]).face(pane(k, k + 1, 0, 0.14, 0.004));
    }
    b.use('#2b2f36', METAL);
    if (far()) for (const [k0, k1] of [[1.2, 2], [2, 2.8], [3.2, 4], [4, 4.8]]) b.face(pane(k0, k1, 0.6, 0.82, 0.008));
    else {
      for (const [k0, k1] of [[3, 4.4], [4.4, 5.7], [6.3, 7.6], [7.6, 9]]) b.face(pane(k0, k1, 0.66, 0.82, 0.005));
      for (const [k, t] of [[4.6, 0.42], [5.3, 0.32], [5.3, 0.5], [6.7, 0.32], [6.7, 0.5], [7.4, 0.42]]) b.face(pane(k - 0.16, k + 0.16, t - 0.05, t + 0.05, 0.005));
    }
    for (const s of [-1, 1]) b.use(BRASS, METAL).move(s * 0.262, 0.056, 0.03, () => b.roll(-s * Math.PI / 2, () => b.lathe(far() ? [[0.04, 0], [0, 0.02]] : [[0.042, -0.01], [0.042, 0.004], [0.026, 0.008], [0.02, 0.018], [0, 0.022]], 10)));
    // Le porte-plumet et ses trois plumes.
    b.use(BRASS, METAL).move(0, 0.19, -0.02, () => b.lathe(far() ? [[0.05, 0], [0.036, 0.06]] : [[0.05, 0], [0.036, 0.02], [0.03, 0.05], [0.042, 0.062]], 9));
    const m = far() ? 4 : 9;
    const white = (): void => void b.use('#fbf0da', { vary: 0.01, snow: 0 });
    for (const s of [-1, 1]) {
      if (!far()) ostrich(b, curve(m, [s * 0.012, 0.22, -0.04], [s * 0.06, 0.4, -0.05], [s * 0.15, 0.36, -0.26], [s * 0.11, 0.08, -0.34]), 0.07, s * 0.2, white);
      ostrich(b, curve(m, [s * 0.016, 0.22, -0.03], [s * 0.11, 0.4, 0.0], [s * 0.27, 0.32, -0.14], [s * 0.24, 0.08, -0.24]), 0.078, s * 0.5, () => void dyed(b));
    }
    ostrich(b, curve(m, [0, 0.22, -0.02], [0, 0.5, 0.06], [0, 0.48, -0.28], [0, 0.14, -0.37]), 0.092, 0, () => void dyed(b));
  })));
  // Les joues de plates.
  for (const s of [-1, 1]) b.move(s * 0.224, 0.165, 0.03, () => b.turn(s * -0.25, () => b.roll(s * -0.24, () => {
    b.use(STEEL, METAL).box(0.024, 0.185, 0.125, { bevel: 0.01, middle: true, taperZ: 1.25 });
    if (!far()) for (const y of [-0.05, 0.0]) b.use(BRASS, METAL).move(s * 0.012, y, 0.01, () => b.turn(s * Math.PI / 2, () => stud(b, 0.016)));
  })));
  return b.build(0.25);
};
/** Le bassinet pointu, son camail, et pour cimier une tour de bois peint sur un tortil, un lambrequin derrière. */
const bascinet = (): MeshData => {
  const b = new Builder(3026);
  const wide = 0.98;
  const veil: Ring = [[0.2, -0.058], [0.212, -0.02], [0.246, 0.06], [0.268, 0.15], [0.268, 0.22], [0.256, 0.3]];
  mail(b, veil, 15, 7, [LINKS], wide, TAU - wide);
  mail(b, [[0.196, -0.058], [0.178, -0.015], [0.158, 0.036]], 6, 3, [LINKS], -wide, wide);
  // Le camail revient des côtés jusqu'à la peau : son bord de cuir serre la figure.
  const hem = ([[0.94, 0.29], [0.94, 0.2], [0.9, 0.11], [0.72, 0.06], [0.36, 0.04]] as const).map(([a, y]) => polar(a, 0.226 * Math.sqrt(1 - ((y - 0.205) / 0.208) ** 2) + 0.01, y));
  const edge = [polar(wide, 0.258, 0.29), polar(wide, 0.268, 0.2), polar(wide, 0.257, 0.11), polar(wide, 0.246, 0.06), polar(wide, 0.158, 0.036), polar(0.36, 0.158, 0.036)];
  const flip = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
  const link = (...at: Vec3[]): void => void b.use(LINKS, { vary: 0.09, snow: 0 }).face(at).face(at.map(flip).reverse());
  for (let k = 0; k < 3; k++) link(hem[k], hem[k + 1], edge[k + 1], edge[k]);
  link(hem[3], edge[4], edge[3]);
  link(hem[3], hem[4], edge[5], edge[4]);
  link(edge[3], edge[4], polar(wide, 0.196, -0.058), polar(wide, 0.212, -0.02));
  b.face([hem[4], flip(hem[4]), flip(edge[5]), edge[5]]);
  b.use(LEATHER, STILL).tube([...hem, ...hem.map(flip).reverse()].filter((_, k) => !far() || k % 3 === 0), 0.0115, 4);
  b.move(0, 0.272, -0.014, () => b.pitch(-0.2, () => {
    b.use(STEEL, { vary: 0.02, snow: 0.2 }).lathe(far() ? [[0.256, 0.01], [0.236, 0.1], [0.13, 0.21], [0, 0.222]] : [[0.254, -0.004], [0.258, 0.03], [0.244, 0.09], [0.2, 0.155], [0.13, 0.21], [0, 0.222]], 18);
    b.use(BRASS, METAL).lathe(far() ? [[0.27, -0.016], [0.268, 0.018]] : [[0.254, -0.018], [0.27, -0.012], [0.27, 0.014], [0.256, 0.02]], 18);
    if (!far()) round(11, (a) => b.use(BRIGHT, METAL).move(...polar(a, 0.27, 0.002), () => b.turn(a, () => stud(b, 0.016))), -1.7, 1.7);
    // Le lambrequin, découpé, sur l'arrière du casque.
    const cloth: Ring = [[0.322, -0.09], [0.304, -0.01], [0.278, 0.075], [0.216, 0.172], [0.13, 0.23]];
    const n = far() ? 6 : 11;
    const [from, to] = [Math.PI - 1.25, Math.PI + 1.25];
    robe(b, far() ? cloth.filter((_, k) => k % 2 === 0) : cloth, n, () => void dyed(b), 0.02, from, to);
    for (let k = 0; k < n; k++) {
      const [a, w] = [from + ((k + 0.5) / n) * (to - from), (to - from) / n / 2];
      const [p, q] = [polar(a - w, k % 2 ? 0.302 : 0.322, -0.09), polar(a + w, k % 2 ? 0.322 : 0.302, -0.09)];
      b.use(CREAM, STILL).face([p, polar(a, 0.33, -0.15), q]);
      if (!far()) b.use(CREAM, STILL).face([p, q, polar(a, 0.33, -0.15)], 0.8);
    }
    // Le tortil : un bourrelet clair, et la torsade teinte qui s'y enroule.
    b.use(CREAM, STILL).lathe(far() ? [[0.176, 0.19], [0.13, 0.245]] : [[0.148, 0.17], [0.177, 0.185], [0.177, 0.21], [0.15, 0.236], [0.11, 0.236]], 14);
    round(far() ? 5 : 8, (a) => dyed(b).tube([polar(a - 0.3, 0.158, 0.176), polar(a, 0.168, 0.2), polar(a + 0.3, 0.125, 0.242)], [0.016, 0.03, 0.016], 5));
    b.move(0, 0.215, 0, () => {
      dyed(b).lathe(far() ? [[0.08, 0], [0.072, 0.1], [0.09, 0.124]] : [[0.092, 0], [0.074, 0.03], [0.07, 0.1], [0.09, 0.124]], 12);
      b.use(CREAM, STILL).lathe(far() ? [[0.096, 0.12], [0.095, 0.14], [0, 0.136]] : [[0.09, 0.118], [0.096, 0.124], [0.095, 0.14], [0, 0.136]], 12);
      round(5, (a) => dyed(b).move(...polar(a, 0.078, 0.138), () => b.turn(a, () => b.box(0.052, 0.038, 0.034, { bevel: 0 }))));
      if (!far()) round(4, (a) => b.use('#4a3226', STILL).move(...polar(a, 0.071, 0.07), () => b.turn(a, () => b.box(0.018, 0.04, 0.008, { bevel: 0, middle: true }))));
    });
  }));
  return b.build(0.25);
};

// ------------------------------------------------------- les outils : fer noir, douille, manche de frêne

const forged = (b: Builder): Builder => b.use(IRON, { vary: 0.05, snow: 0 });
/** Un manche de frêne renflé au talon ; en haut, il dépasse du fer, fendu par son coin. */
function shaft(b: Builder, low: number, high: number, r = 0.0165): void {
  b.use(ASH, STILL).tube(far() ? [[0, low, 0.006], [0, high, 0]] : [[0, low, 0.008], [0, low + 0.03, 0.005], [0, lerp(low, high, 0.5), -0.004], [0, high, 0]], far() ? r * 1.1 : [r * 1.4, r * 1.05, r * 0.95, r * 1.05], 7);
  b.lathe([[r * 1.05, high], [0, high + 0.002]], 7);
  if (far()) return;
  b.use('#7a4a2a', STILL).move(0, high, 0, () => b.box(0.008, 0.013, r * 1.9, { bevel: 0 }));
  b.use('#8a5a3a', STILL).move(0, low, 0.008, () => b.lathe([[0, -0.006], [r * 1.4, 0]], 7));
}
/** La douille où entre le manche, et ses deux viroles. */
const socket = (b: Builder, low: number, high: number, r = 0.025): void => {
  forged(b).lathe(far() ? [[r, low], [r, high]] : [[r - 0.004, low], [r, low + 0.004], [r, high]], 7);
  if (!far()) b.use(EDGE, METAL).move(0, low + 0.007, 0, () => b.lathe([[r, 0], [r + 0.004, 0.005], [r, 0.01]], 7));
};
const axe = (): MeshData => {
  const b = new Builder(3031);
  shaft(b, -0.15, 0.372);
  b.move(0, 0.302, 0, () => {
    forged(b);
    forge(b, [[-0.062, -0.026, 0.026, 0.022], [-0.024, -0.04, 0.036, 0.029], [0.026, -0.036, 0.036, 0.027], [0.066, -0.032, 0.04, 0.016], [0.13, -0.086, 0.066, 0.008]]);
    b.use(EDGE, METAL);
    forge(b, [[0.13, -0.086, 0.066, 0.008], [0.166, -0.112, 0.082, 0]]);
  });
  socket(b, 0.222, 0.266, 0.024);
  return b.build(0);
};
const pick = (): MeshData => {
  const b = new Builder(3032);
  shaft(b, -0.15, 0.398);
  b.move(0, 0.35, 0, () => {
    forged(b);
    forge(b, [[-0.115, -0.038, -0.006, 0.013], [-0.04, -0.03, 0.026, 0.026], [0.04, -0.03, 0.026, 0.026], [0.13, -0.038, 0.002, 0.016]]);
    b.use(EDGE, METAL);
    forge(b, [[0.13, -0.038, 0.002, 0.016], [0.232, -0.078, -0.074, 0]]);
    forge(b, [[-0.158, -0.058, -0.05, 0.036], [-0.115, -0.038, -0.006, 0.013]]);
  });
  socket(b, 0.278, 0.322);
  return b.build(0);
};
const hoe = (): MeshData => {
  const b = new Builder(3033);
  shaft(b, -0.17, 0.466, 0.016);
  socket(b, 0.392, 0.452, 0.0245);
  b.move(0, 0.43, 0.01, () => {
    // Un col de cygne, puis la lame large, tournée vers celui qui tire.
    forged(b).tube([[0, 0, 0.0], [0, 0.008, 0.052], [0, -0.022, 0.088]], [0.016, 0.014, 0.012], 6);
    b.move(0, -0.012, 0.074, () => b.pitch(0.45, () => {
      const face = (rows: ReadonlyArray<readonly [number, number, number]>): void => blade(b, rows);
      forged(b);
      face([[-0.11, 0.074, 0.006], [-0.03, 0.062, 0.011], [0.0, 0.03, 0.014], [0.014, 0, 0]]);
      b.use(EDGE, METAL);
      face([[-0.142, 0.08, 0], [-0.11, 0.074, 0.006]]);
    }));
  });
  return b.build(0);
};
const hammer = (): MeshData => {
  const b = new Builder(3034);
  shaft(b, -0.12, 0.324);
  b.move(0, 0.27, 0, () => {
    forged(b);
    forge(b, [[-0.066, -0.026, 0.022, 0.026], [-0.03, -0.038, 0.034, 0.032], [0.034, -0.038, 0.034, 0.032], [0.05, -0.034, 0.03, 0.029], [0.066, -0.046, 0.042, 0.04], [0.094, -0.046, 0.042, 0.04]]);
    b.use(EDGE, METAL);
    forge(b, [[-0.108, -0.006, 0.002, 0.034], [-0.066, -0.026, 0.022, 0.026]]);
    forge(b, [[0.094, -0.046, 0.042, 0.04], [0.106, -0.036, 0.032, 0.031]]);
  });
  socket(b, 0.192, 0.236);
  return b.build(0);
};
/** Le panier d'osier, son anse torsadée, un linge et des pommes. */
const basket = (): MeshData => {
  const b = new Builder(3035);
  const side: Ring = [[0.062, -0.142], [0.084, -0.112], [0.093, -0.07], [0.09, -0.052]];
  mail(b, side, 12, 4, OSIER);
  b.use(OSIER[2], STILL).move(0, -0.056, 0, () => b.lathe(far() ? [[0.101, -0.002], [0.09, 0.016]] : [[0.092, -0.004], [0.102, 0.004], [0.094, 0.016], [0.08, 0.01]], 12));
  const arch = Array.from({ length: far() ? 5 : 8 }, (_, k): Vec3 => { const a = (k / (far() ? 4 : 7)) * Math.PI; return [-Math.cos(a) * 0.092, -0.05 + Math.sin(a) ** 0.8 * 0.082, 0]; });
  b.use(OSIER[0], STILL).tube(arch, 0.0095, 4);
  if (!far()) b.use(OSIER[1], STILL).tube(arch.map(([x, y], k): Vec3 => [x, y + 0.004, k % 2 ? 0.007 : -0.007]), 0.0065, 4);
  b.use(LINEN, STILL).lathe(far() ? [[0.086, -0.046], [0, -0.038]] : [[0.084, -0.05], [0.06, -0.036], [0, -0.042]], 11);
  if (!far()) b.move(0.035, -0.05, 0.088, () => b.turn(0.38, () => b.pitch(-0.12, () => b.face([[-0.034, 0.014, 0.014], [0, -0.052, 0.018], [0.034, 0.014, 0.014]]))));
  for (const [x, z, y, color] of [[-0.036, 0.018, 0, '#dc3b3f'], [0.03, 0.034, 0, '#e8b23c'], [0.03, -0.03, 0.002, '#dc3b3f'], [-0.026, -0.034, 0, '#8fb548']] as const) {
    b.use(color, STILL).move(x, -0.026 + y, z, () => b.lathe(far() ? [[0.028, -0.01], [0, 0.026]] : [[0.023, -0.018], [0.03, 0.001], [0.019, 0.02], [0, 0.025]], 7));
  }
  return b.build(0.2);
};

// ------------------------------------------------------- les armes

/** Un empennage de bois : deux ailettes minces. */
function vanes(b: Builder, low: number, long: number, wide: number): void {
  b.use('#e8c583', STILL);
  for (const turn of [0, Math.PI]) b.turn(turn, () => b.slab([[0, low], [wide, low], [wide, low + long * 0.45], [0, low + long]], 0.007));
}
/** Le carreau : court, épais, à fer carré, empenné de bois. */
const bolt = (): MeshData => {
  const b = new Builder(3041);
  b.use(ASH, STILL).tube(far() ? [[0, -0.19, 0], [0, 0.115, 0]] : [[0, -0.19, 0], [0, -0.02, 0], [0, 0.115, 0]], far() ? 0.018 : [0.015, 0.0195, 0.0165], 6);
  if (!far()) b.lathe([[0, -0.191], [0.015, -0.19]], 6);
  b.use(STEEL, METAL).lathe(far() ? [[0.03, 0.11], [0, 0.23]] : [[0.021, 0.092], [0.021, 0.12], [0.034, 0.138], [0, 0.23]], 4, { smooth: false });
  if (!far()) b.use(BRIGHT, METAL).lathe([[0.017, 0.084], [0.025, 0.09], [0.022, 0.104]], 6);
  dyed(b).tube([[0, -0.05, 0], [0, -0.022, 0]], 0.0225, 6);
  vanes(b, -0.18, 0.12, 0.048);
  return b.build(0);
};
/** L'arbalète, bandée : fût de noyer, arc d'acier, noix d'os, étrier, un carreau dans la rainure. */
const crossbow = (): MeshData => {
  const b = new Builder(3042);
  b.use('#94592f', STILL);
  const stock = [[-0.155, -0.04, 0.012, 0.017], [-0.11, -0.038, 0.022, 0.021], [-0.035, -0.012, 0.03, 0.018], [0.05, -0.014, 0.034, 0.022], [0.2, -0.004, 0.033, 0.02], [0.3, 0.002, 0.031, 0.021]] as const;
  forge(b, far() ? [stock[0], stock[2], stock[5]] : stock);
  b.use(BONE, STILL).move(0, 0.033, 0.18, () => b.box(0.016, 0.007, 0.235, { bevel: 0, middle: true }));
  if (!far()) for (const s of [-1, 1]) for (const z of [-0.125, 0.1]) b.use(BRASS, METAL).move(s * 0.0205, z < 0 ? -0.008 : 0.011, z, () => b.box(0.005, 0.018, 0.034, { bevel: 0, middle: true }));
  if (!far()) b.use(BONE, STILL).move(0, 0.032, 0.052, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.013], [0.016, -0.012], [0.016, 0.012], [0, 0.013]], 7)));
  forged(b).tube(far() ? [[0, -0.02, 0.05], [0, -0.054, -0.09]] : [[0, -0.006, 0.05], [0, -0.034, 0.03], [0, -0.05, -0.02], [0, -0.054, -0.09]], 0.0062, 4);
  const n = far() ? 4 : 8;
  const limb = (u: number): Vec3 => [u * 0.168, 0.018, 0.29 - 0.082 * Math.abs(u) ** 1.7];
  b.use(BRIGHT, METAL).tube(Array.from({ length: n + 1 }, (_, k) => limb((k / n) * 2 - 1)), Array.from({ length: n + 1 }, (_, k) => 0.0175 - 0.0095 * Math.abs((k / n) * 2 - 1)), 6);
  for (const s of [-1, 1]) {
    b.use(CREAM, STILL).tube([limb(s * 0.96), [0, 0.04, 0.066]], 0.0048, 3);
    if (!far()) b.use(DARK, STILL).move(...limb(s * 0.97), () => b.ball(0.013, 0.013, 0.013, { detail: 0 }));
  }
  // La bride teinte qui lie l'arc au fût.
  if (!far()) for (const s of [-1, 1]) dyed(b).tube([[s * 0.036, 0.034, 0.286], [s * 0.014, 0.041, 0.262], [s * -0.024, 0.02, 0.235]], 0.0095, 4);
  dyed(b).move(0, 0.017, 0.24, () => b.box(0.049, 0.045, 0.028, { bevel: 0, middle: true }));
  forged(b).tube([[-0.01, 0.016, 0.29], [-0.044, 0.012, 0.366], [0.044, 0.012, 0.366], [0.01, 0.016, 0.29]], 0.0075, 4);
  b.move(0, 0.047, 0.16, () => b.pitch(Math.PI / 2, () => {
    b.use(ASH, STILL).tube([[0, -0.088, 0], [0, 0.15, 0]], 0.0085, 5);
    b.use(STEEL, METAL).lathe([[0.0165, 0.146], [0, 0.206]], 4, { smooth: false });
    b.use('#e8c583', STILL).move(0, -0.05, 0, () => b.box(0.05, 0.06, 0.005, { bevel: 0, middle: true }));
  }));
  return b.build(0);
};
/** Un petit pavois peint, et par-dessus l'épaule un carquois plat plein de carreaux. */
const pavise = (): MeshData => {
  const b = new Builder(3043);
  b.move(-0.075, 0.0, -0.012, () => b.roll(0.42, () => {
    b.use(HIDE, STILL).move(0, -0.13, 0, () => b.box(0.082, 0.24, 0.046, { bevel: 0.012, taper: 1.35, taperZ: 1.1 }));
    dyed(b).move(0, 0.078, 0, () => b.box(0.118, 0.03, 0.058, { bevel: 0.006, middle: true }));
    const some = far() ? [-0.028, 0.028] : [-0.036, -0.012, 0.012, 0.036];
    some.forEach((x, k) => b.move(x, 0, k % 2 ? 0.01 : -0.01, () => b.turn(k * 0.7, () => {
      const top = 0.19 + (k % 2) * 0.02;
      b.use(ASH, STILL).tube([[0, 0.08, 0], [0, top, 0]], 0.009, 4);
      b.use(k % 2 ? '#e8c583' : BONE, STILL).move(0, top - 0.032, 0, () => b.box(0.044, 0.058, 0.006, { bevel: 0, middle: true, taper: 0.6 }));
    })));
  }));
  b.move(0.028, -0.055, -0.05, () => b.turn(Math.PI, () => b.roll(0.1, () => {
    const rows = [[-0.17, 0.078, 0], [-0.145, 0.1, 1], [0.112, 0.108, 1], [0.146, 0.092, 0.75], [0.16, 0.05, 0]] as const;
    const cuts = far() ? [-1, -0.28, 0.28, 1] : [-1, -0.62, -0.28, -0.14, 0.14, 0.28, 0.62, 1];
    const at = (u: number, k: number): Vec3 => [u * rows[k][1], rows[k][0], (Math.abs(u) < 0.2 ? 0.042 : Math.abs(u) < 0.4 ? (far() ? 0.034 : 0.02) : 0.02 * (1 - ((Math.abs(u) - 0.28) / 0.72) ** 2)) * rows[k][2] + 0.004];
    for (let k = 1; k < rows.length; k++) {
      for (let i = 1; i < cuts.length; i++) {
        const mid = Math.abs(cuts[i - 1] + cuts[i]) / 2;
        dyed(b, mid < 0.2 ? '#ffffff' : '#f4ece4').face([at(cuts[i - 1], k - 1), at(cuts[i], k - 1), at(cuts[i], k), at(cuts[i - 1], k)]);
      }
    }
    // Deux bandes claires, qui passent la nervure.
    b.use(CREAM, STILL);
    for (const y of [-0.075, 0.062]) for (let i = 1; i < cuts.length; i++) {
      const spot = (u: number, dy: number): Vec3 => { const [x, , z] = at(u, 1); return [x * 1.02, y + dy, z + 0.003]; };
      b.face([spot(cuts[i - 1], -0.015), spot(cuts[i], -0.015), spot(cuts[i], 0.015), spot(cuts[i - 1], 0.015)]);
    }
    const rim = [...rows.map(([y, w]): Vec3 => [w, y, 0.002]), ...rows.map(([y, w]): Vec3 => [-w, y, 0.002]).reverse()];
    b.use('#6f4327', STILL).face([...rim].reverse().map(([x, y]): Vec3 => [x, y, -0.006]));
    b.use(STEEL, METAL).tube([...rim, rim[0]], 0.009, 4);
  })));
  return b.build(0.1);
};

/** L'épée longue : garde droite, fusée de cuir, pommeau rond. */
const longsword = (): MeshData => {
  const b = new Builder(3044);
  b.turn(Math.PI / 2, () => {
    b.use('#dfe7ed', { vary: 0.03, snow: 0 });
    blade(b, [[0.05, 0.033, 0.011], [0.22, 0.031, 0.011], [0.42, 0.024, 0.009], [0.52, 0, 0]]);
    b.use(LINKS, METAL);
    blade(b, [[0.05, 0.011, 0.0145], [0.24, 0.009, 0.0135], [0.34, 0, 0.0095]]);
    b.use(BRASS, METAL).move(0, 0.046, 0, () => b.box(0.15, 0.024, 0.03, { bevel: 0.007, middle: true }));
    for (const s of [-1, 1]) b.move(s * 0.08, 0.048, 0, () => b.ball(0.018, 0.018, 0.018, { detail: far() ? 0 : 1 }));
    dyed(b, '#d8cdc2').tube([[0, -0.056, 0], [0, -0.005, 0], [0, 0.038, 0]], [0.0165, 0.02, 0.0175], 7);
    if (!far()) for (const y of [-0.034, -0.008, 0.018]) b.use(BRASS, METAL).move(0, y, 0, () => b.lathe([[0.019, -0.003], [0.0225, 0], [0.019, 0.003]], 7));
    b.use(BRASS, METAL).move(0, -0.08, 0, () => b.pitch(Math.PI / 2, () => {
      b.lathe([[0, -0.02], [0.022, -0.018], [0.034, -0.008], [0.034, 0.008], [0.022, 0.018], [0, 0.02]], 11);
    }));
  });
  return b.build(0);
};
/** La masse d'armes, à sept ailettes. */
const mace = (): MeshData => {
  const b = new Builder(3045);
  b.use('#7a4a2a', STILL).tube([[0, -0.1, 0], [0, 0.08, 0]], 0.0185, 7);
  b.use(STEEL, METAL).lathe(far() ? [[0.0185, 0.07], [0.019, 0.25]] : [[0.0185, 0.07], [0.019, 0.24], [0.03, 0.262], [0.036, 0.32], [0.03, 0.385], [0.014, 0.402]], 9);
  dyed(b).tube([[0, -0.052, 0], [0, 0.052, 0]], 0.0225, 7);
  b.use(BRASS, METAL);
  for (const y of far() ? [0.07] : [-0.064, 0.064, 0.235]) b.move(0, y, 0, () => b.lathe([[0.02, -0.008], [0.031, 0], [0.02, 0.008]], 9));
  b.move(0, -0.108, 0, () => b.lathe(far() ? [[0, -0.018], [0.027, 0.004]] : [[0, -0.018], [0.022, -0.012], [0.027, 0], [0.018, 0.012]], 8));
  b.move(0, 0.39, 0, () => b.lathe(far() ? [[0.028, 0], [0, 0.05]] : [[0.026, 0], [0.024, 0.014], [0.01, 0.022], [0, 0.05]], 8));
  if (far()) b.use(BRIGHT, METAL).lathe([[0.03, 0.252], [0.054, 0.298], [0.098, 0.324], [0.054, 0.35], [0.03, 0.39]], 7, { smooth: false });
  else round(7, (a) => b.turn(a, () => b.use(BRIGHT, { vary: 0.05, snow: 0 }).slab([[0.02, 0.324], [0.026, 0.25], [0.056, 0.296], [0.102, 0.324], [0.056, 0.352], [0.026, 0.394]], 0.013)));
  return b.build(0);
};

type Row = readonly [y: number, half: number];
/** Un écu bombé d'un bord à l'autre, taillé selon `rows` (du bas vers le haut), cerclé d'acier. */
function escutcheon(b: Builder, rows: readonly Row[], cols: number, paint: (u: number, y: number) => void): (x: number, y: number, lift?: number) => Vec3 {
  const most = Math.max(...rows.map(([, w]) => w));
  const at = (x: number, y: number, lift = 0): Vec3 => [x, y, 0.012 + 0.05 * (1 - (x / most) ** 2) - 0.25 * y * y + lift];
  for (let k = 1; k < rows.length; k++) {
    const [[y0, w0], [y1, w1]] = [rows[k - 1], rows[k]];
    for (let i = 0; i < cols; i++) {
      const [u0, u1] = [(i / cols) * 2 - 1, ((i + 1) / cols) * 2 - 1];
      paint((u0 + u1) / 2, (y0 + y1) / 2);
      plate(b, [at(u0 * w0, y0), at(u1 * w0, y0), at(u1 * w1, y1), at(u0 * w1, y1)], [0, 0, -1]);
    }
    b.use('#8a5a36', STILL);
    for (const s of [-1, 1]) plate(b, [at(0, y0, -0.014), at(s * w0, y0, -0.014), at(s * w1, y1, -0.014), at(0, y1, -0.014)], [0, 0, 1], 0.9);
  }
  const hoop = [...rows.map(([y, w]) => at(w, y)), ...rows.filter(([, w]) => w > 0).map(([y, w]) => at(-w, y)).reverse()];
  b.use(STEEL, METAL).tube([...hoop, hoop[0]], 0.0125, 5);
  return at;
}
const grip = (b: Builder): void => {
  if (!far()) b.use(DARK, STILL).tube([[-0.07, 0, 0.03], [-0.035, 0, -0.012], [0.035, 0, -0.012], [0.07, 0, 0.03]], 0.013, 5);
};
/** L'écu en amande, à deux chevrons. */
const kite = (): MeshData => {
  const b = new Builder(3046);
  const rows: Row[] = [[-0.275, 0], [-0.2, 0.072], [-0.11, 0.126], [-0.01, 0.16], [0.08, 0.168], [0.15, 0.148], [0.19, 0.105], [0.21, 0.045]];
  const at = escutcheon(b, far() ? rows.filter((_, k) => k % 2 === 0 || k === 7) : rows, far() ? 2 : 4, () => void b.use('#ffffff', { ...TEAM, snow: 0 }));
  const half = (y: number): number => {
    const k = rows.findIndex(([v]) => v >= y);
    return k < 1 ? 0 : lerp(rows[k - 1][1], rows[k][1], (y - rows[k - 1][0]) / (rows[k][0] - rows[k - 1][0]));
  };
  b.use(CREAM, STILL);
  for (const top of [0.125, -0.005]) for (const s of [-1, 1]) {
    // Chaque bras du chevron s'arrête au bord de l'écu.
    let end = 0.16;
    for (let k = 0; k < 24; k++) end = Math.min(end, half(top - 0.05 - end * 0.78));
    const n = far() ? 1 : 3;
    for (let k = 0; k < n; k++) {
      const [x0, x1] = [(k / n) * end, ((k + 1) / n) * end];
      const lift = far() ? 0.012 : 0.005;
      plate(b, [at(s * x0, top - x0 * 0.78, lift), at(s * x1, top - x1 * 0.78, lift), at(s * x1, top - 0.05 - x1 * 0.78, lift), at(s * x0, top - 0.05 - x0 * 0.78, lift)], [0, 0, -1]);
    }
  }
  if (!far()) for (const [y, w] of [rows[2], rows[4], rows[6]]) for (const s of [-1, 1]) b.use(BRASS, METAL).move(...at(s * w, y, 0.01), () => stud(b, 0.018));
  grip(b);
  return b.build(0.15);
};
/** L'écu à fond carré, en damier. */
const heater = (): MeshData => {
  const b = new Builder(3047);
  const rows: Row[] = [[-0.218, 0.128], [-0.135, 0.14], [-0.05, 0.15], [0.035, 0.157], [0.12, 0.162], [0.205, 0.162]];
  let k = 0;
  const at = escutcheon(b, rows, 4, () => void (((k % 4) + Math.floor(k++ / 4)) % 2 ? b.use('#f8ead0', STILL) : b.use('#ffffff', { ...TEAM, snow: 0 })));
  b.use(BRASS, METAL).move(...at(0, 0, 0.002), () => b.pitch(Math.PI / 2, () => b.lathe(far() ? [[0.042, 0], [0, 0.034]] : [[0.046, -0.004], [0.044, 0.008], [0.03, 0.012], [0.024, 0.026], [0, 0.036]], 10)));
  if (!far()) for (const [y, w] of [rows[0], rows[2], rows[5]]) for (const s of [-1, 1]) b.move(...at(s * w, y, 0.01), () => stud(b, 0.018));
  grip(b);
  return b.build(0.15);
};

export const MEDIEVAL_FOLK: Record<string, () => MeshData> = {
  'garb:settler0@3': settler0,
  'garb:settler1@3': settler1,
  'garb:hunter0@3': hunter0,
  'garb:hunter1@3': hunter1,
  'garb:warrior0@3': warrior(0),
  'garb:warrior1@3': warrior(1),
  'hat:settler0@3': chaperon,
  'hat:settler1@3': coif,
  'hat:hunter0@3': kettle,
  'hat:hunter1@3': feathered,
  'hat:warrior0@3': armet,
  'hat:warrior1@3': bascinet,
  'arm:settler@3': sleeve,
  'arm:hunter@3': quilted,
  'arm:warrior@3': mailed,
  'leg:settler@3': hose,
  'leg:hunter@3': boots,
  'leg:warrior@3': greave,
  'basket@3': basket,
  'axe@3': axe,
  'pick@3': pick,
  'hoe@3': hoe,
  'hammer@3': hammer,
  'shot@3': crossbow,
  'back:hunter@3': pavise,
  'dart@3': bolt,
  'blade0@3': longsword,
  'blade1@3': mace,
  'shield0@3': kite,
  'shield1@3': heater,
  'back:warrior@3': cape,
};
