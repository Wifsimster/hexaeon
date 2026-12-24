import type { Vec3 } from '../lib/engine/math.ts';
import { Builder, type MeshData } from '../lib/engine/mesh.ts';
import { STRAW, WOOD, WOOD_PALE } from '../lib/assets/homes.ts';
import { ahead, belt, blade, BONE, BRONZE, CREAM, DARK, far, round, SHINE, SKIN, STILL, TEAM, tunic, type Ring } from '../folk.ts';

/**
 * Les gens de l'âge du bronze et du fer : rivages de Méditerranée et steppes. Le colon en tunique à méandres, l'archer
 * en zigzags, l'hoplite derrière son grand bouclier peint.
 */

/** Le creux d'un bronze coulé, et son fil poli. */
const DEEP = '#a4622b';
const EDGE = '#ffe2a0';
const LINEN = '#f8ead0';
const WICKER = '#d3a155';
/** La teinte du joueur, dans l'ombre d'un pli. */
const FOLD = '#dccfc4';
const INK = '#4a2f26';
const TAU = Math.PI * 2;

// ------------------------------------------------------- les façons

/** Un point d'une surface : un tour, une hauteur. */
type Skin = (a: number, y: number) => Vec3;
/** La surface d'une pièce tournée, un rien au-dessus, pour y peindre. */
const over = (profile: Ring, lift = 0.006): Skin => (a, y) => {
  let k = 1;
  while (k < profile.length - 1 && y > profile[k][1]) k++;
  const [[r0, y0], [r1, y1]] = [profile[k - 1], profile[k]];
  const r = r0 + (r1 - r0) * Math.max(0, Math.min(1, (y - y0) / (y1 - y0))) + lift;
  return [Math.sin(a) * r, y, Math.cos(a) * r];
};
const patch = (b: Builder, at: Skin, a0: number, a1: number, y0: number, y1: number, light = 1): Builder =>
  b.face([at(a0, y0), at(a1, y0), at(a1, y1), at(a0, y1)], light);
/** Une frise de méandres : chaque crochet pousse sur la même ligne. */
function fret(b: Builder, at: Skin, n: number, y: number, high: number): void {
  const s = 0.17;
  const wide = TAU / n;
  round(n, (a) => {
    const bar = (u0: number, u1: number, v0: number, v1: number): Builder => patch(b, at, a + u0 * wide, a + u1 * wide, y + v0 * high, y + v1 * high);
    bar(0, 0.5, 0, s);
    bar(0.5, 1, 0, s);
    bar(0, s, s, 1);
    bar(s, 0.74, 1 - s, 1);
    bar(0.74 - s, 0.74, 0.38, 1 - s);
    bar(0.36, 0.74 - s, 0.38, 0.38 + s);
  });
}
/** Une bande en zigzag tout autour. */
function zigzag(b: Builder, at: Skin, n: number, y: number, high: number, thick: number, spin = 0): void {
  const half = Math.PI / n;
  round(n, (a) => {
    const [a0, a1, a2] = [a + spin, a + spin + half, a + spin + half * 2];
    b.face([at(a0, y), at(a1, y + high), at(a1, y + high + thick), at(a0, y + thick)]);
    b.face([at(a1, y + high), at(a2, y), at(a2, y + thick), at(a1, y + high + thick)]);
  });
}
/** Un galon cousu qui suit un chemin sur la surface. */
function braid(b: Builder, at: Skin, path: ReadonlyArray<readonly [number, number]>, w: number): void {
  for (let k = 1; k < path.length; k++) {
    const [[a0, y0], [a1, y1]] = [path[k - 1], path[k]];
    const quad = [at(a0 - w, y0), at(a0 + w, y0), at(a1 + w, y1), at(a1 - w, y1)];
    b.face(y1 > y0 ? quad : quad.reverse());
  }
}
/** Une étoffe pliée, vue des deux côtés ; `at` va de gauche à droite et de haut en bas. */
function drape(b: Builder, cols: number, rows: number, at: (i: number, j: number) => Vec3, dye: (j: number) => void, dim = 0.93, inside = ([x, y, z]: Vec3): Vec3 => [x, y, z + 0.008]): void {
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const quad = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      dye(j);
      b.face([...quad].reverse(), i % 2 ? 1 : dim);
      b.face(quad.map(inside), 0.78);
    }
  }
}
/** Un disque ou un clou de bronze, à plat sur le devant de ce qui l'entoure. */
const stud = (b: Builder, r: number, color = SHINE): Builder => b.use(color, STILL).ball(r, r, r * 0.6, { detail: far() || r < 0.024 ? 0 : 1 });
/** Des lanières qui pendent en rond de la taille, clouées au bout. */
function pteruges(b: Builder, n: number, y: number, r: number, long: number, flare: number, colors: readonly string[], tip: string | null): void {
  const count = far() ? 9 : n;
  const w = ((Math.PI * r) / count) * 0.92;
  round(count, (a, k) => b.turn(a, () => b.move(0, y, r, () => b.pitch(-flare, () => {
    b.use(colors[k % colors.length], STILL);
    if (far()) return void b.face([[-w, -long, 0], [w, -long, 0], [w, 0, 0], [-w, 0, 0]]);
    b.slab([[-w, 0], [-w * 1.08, -long], [w * 1.08, -long], [w, 0]], 0.011);
    if (tip) b.use(tip, STILL).face([[-w * 1.08, -long, 0.0065], [w * 1.08, -long, 0.0065], [w * 1.06, -long * 0.78, 0.0065], [-w * 1.06, -long * 0.78, 0.0065]]);
  }))));
}
/** Une empennure : trois plumes teintes au bas d'une flèche, le long de y. */
function fletch(b: Builder, y: number, long: number, wide: number, vanes = 3, pale = false): void {
  round(vanes, (a) => b.turn(a, () => {
    if (pale) b.use(CREAM, STILL);
    else b.use('#ffffff', { ...TEAM, snow: 0 });
    const side: Vec3[] = [[0, y, 0.004], [0, y - long * 0.12, wide], [0, y + long * 0.62, wide], [0, y + long, 0.004]];
    b.face(side).face([...side].reverse());
  }));
}

// ------------------------------------------------------- les tenues

/** L'ampleur que la ceinture retient. */
const SHORT: Ring = [[0.164, -0.06], [0.126, 0.042], [0.139, 0.066], [0.135, 0.115], [0.126, 0.16], [0.112, 0.2], [0.07, 0.245]];
/** Une ceinture tressée et ses deux bouts noués. */
function plait(b: Builder, y: number, r: number, x: number): void {
  b.use('#c98f4c', STILL);
  if (far()) return void b.move(0, y, 0, () => b.lathe([[r + 0.008, 0], [r + 0.007, 0.024]], 14));
  b.move(0, y - 0.003, 0, () => b.lathe([[r - 0.004, 0], [r + 0.006, 0.002], [r + 0.005, 0.026], [r - 0.006, 0.028]], 14));
  // Les brins, en biais l'un sur l'autre.
  const at = over([[r + 0.006, y - 0.004], [r + 0.005, y + 0.028]], 0.003);
  round(16, (a, k) => b.use(k % 2 ? '#e2b26c' : CREAM, STILL).face([at(a - 0.1, y + 0.001), at(a + 0.05, y - 0.002), at(a + 0.23, y + 0.023), at(a + 0.08, y + 0.026)]));
  b.use(CREAM, STILL);
  for (const s of [0, 1]) b.tube([[x, y + 0.006, r + 0.01], [x + s * 0.022, y - 0.04, r + 0.026], [x + s * 0.03 - 0.004, y - 0.082, r + 0.04]], [0.008, 0.0065, 0.011], 5);
}
/** La tunique à une épaule, son galon, une fibule, des méandres au bas. */
const exomis = (): MeshData => {
  const b = new Builder(2801);
  tunic(b, SHORT);
  const at = over(SHORT);
  b.use(CREAM, STILL);
  if (far()) b.move(0, -0.012, 0, () => b.lathe([[0.154, 0], [0.147, 0.02]], 14));
  else fret(b, at, 10, -0.028, 0.052);
  plait(b, 0.03, 0.129, 0.045);
  // L'épaule droite est nue.
  b.use('#ffffff', SKIN).move(-0.05, 0.188, 0, () => b.ball(0.102, 0.086, 0.126, { detail: 2 }));
  const n = far() ? 6 : 12;
  b.use(CREAM, STILL).tube(Array.from({ length: n + 1 }, (_, k): Vec3 => {
    const a = (k / n) * TAU;
    const y = 0.178 + Math.cos(a) * 0.062;
    const x = 0.046 * Math.cos(a) - 0.09 * (1 - Math.cos(a)) * 0.5 - 0.012;
    return [x * 1.02, y, Math.sin(a) * Math.sqrt(Math.max(0.0001, 0.129 ** 2 - (x * 0.55) ** 2)) * 0.99];
  }), 0.0095, 5);
  // Le drap de l'autre épaule, et ses plis.
  b.use('#ffffff', TEAM).move(0.12, 0.206, 0, () => b.roll(-0.3, () => b.ball(0.071, 0.063, 0.074)));
  if (!far()) {
    b.use(FOLD, TEAM);
    braid(b, over(SHORT, 0.004), [[-0.12, 0.072], [0.18, 0.115], [0.6, 0.165], [0.95, 0.205]], 0.045);
    braid(b, over(SHORT, 0.004), [[0.62, 0.07], [0.9, 0.13], [1.15, 0.17]], 0.04);
  }
  b.move(0.088, 0.214, 0.068, () => b.pitch(-0.5, () => stud(b, 0.024)));
  // Une bourse à la ceinture.
  b.use('#a8683a', STILL).move(-0.112, -0.004, 0.106, () => b.turn(-0.8, () => { b.ball(0.034, 0.038, 0.025, { detail: 1 }); if (!far()) b.use(DARK, STILL).move(0, 0.032, 0, () => b.ball(0.02, 0.012, 0.016)); }));
  return b.build(0.4);
};
/** La robe longue agrafée aux deux épaules, son rabat, sa frise. */
const peplos = (): MeshData => {
  const b = new Builder(2802);
  const long: Ring = [[0.176, -0.108], [0.124, 0.05], [0.126, 0.14], [0.112, 0.2], [0.07, 0.245]];
  tunic(b, long);
  const at = over(long);
  if (far()) b.use(CREAM, STILL).move(0, -0.06, 0, () => b.lathe([[0.169, 0], [0.162, 0.02]], 14));
  else {
    b.use(FOLD, TEAM);
    round(11, (a) => patch(b, over(long, 0.004), a - 0.05, a + 0.05, -0.012, 0.045));
    b.use(CREAM, STILL);
    fret(b, at, 11, -0.074, 0.052);
  }
  plait(b, 0.022, 0.134, -0.03);
  // Le rabat, qui flotte sur la ceinture.
  const fold: Ring = [[0.153, 0.058], [0.138, 0.12], [0.121, 0.19], [0.082, 0.243]];
  b.use('#ffffff', TEAM).lathe([[0.12, 0.066], ...fold], 16);
  b.use(LINEN, STILL).move(0, 0.055, 0, () => b.lathe(far() ? [[0.16, 0], [0.156, 0.018]] : [[0.15, -0.001], [0.16, 0.002], [0.157, 0.017], [0.146, 0.02]], 16));
  if (!far()) zigzag(b, over(fold), 13, 0.082, 0.02, 0.009);
  for (const s of [-1, 1]) {
    b.use('#ffffff', TEAM).move(s * 0.12, 0.202, 0, () => b.roll(-s * 0.3, () => b.ball(0.067, 0.061, 0.069)));
    b.move(s * 0.088, 0.21, 0.066, () => b.pitch(-0.45, () => stud(b, 0.024)));
  }
  // Un collier de grains.
  if (!far()) round(7, (a, k) => b.use(k % 2 ? BONE : '#3f9c94', STILL).move(Math.sin(a) * 0.09, 0.224 - Math.cos(a) * 0.012, Math.cos(a) * 0.09, () => b.ball(0.0115, 0.0115, 0.0115, { detail: 0 })), -1.05, 1.4);
  return b.build(0.4);
};

const COAT: Ring = [[0.156, -0.062], [0.117, 0.055], [0.122, 0.14], [0.111, 0.2], [0.07, 0.245]];
/** Quelques flèches, l'empennure en l'air. */
function sheaf(b: Builder, spots: ReadonlyArray<readonly [number, number, number, number]>, wide: number): void {
  for (const [k, [x, z, tall, lean]] of spots.entries()) {
    b.move(x, 0, z, () => b.roll(lean, () => {
      b.use(WOOD_PALE, STILL).tube([[0, -0.04, 0], [0, tall, 0]], 0.0075, 4);
      fletch(b, tall - 0.115, 0.115, wide, far() ? 2 : 4, k % 3 === 1);
    }));
  }
}
/** Un étui à flèches ouvert, l'ouverture en haut : cuir, galons, cercles de bronze. */
function quiver(b: Builder, high: number, r: number): void {
  const wall: Ring = [[r * 0.72, 0], [r, high]];
  b.use('#9b5c34', STILL).lathe([[0, -0.012], [r * 0.6, -0.008], ...wall, [r * 0.82, high], [r * 0.8, high - 0.03], [0, high - 0.03]], 9);
  b.use(CREAM, STILL);
  if (!far()) for (const y of [high * 0.22, high * 0.5]) zigzag(b, over(wall, 0.003), 6, y, 0.022, 0.011);
  else b.move(0, high * 0.4, 0, () => b.lathe([[r * 0.93, 0], [r * 0.97, 0.03]], 9));
  b.use(SHINE, STILL).move(0, high - 0.022, 0, () => b.lathe(far() ? [[r * 1.1, 0], [r * 1.12, 0.026]] : [[r * 0.98, 0], [r * 1.12, 0.004], [r * 1.14, 0.022], [r * 0.98, 0.027]], 9));
}
/** La veste croisée des cavaliers, galonnée de zigzags, un étui à la hanche. */
const kaftan = (): MeshData => {
  const b = new Builder(2803);
  tunic(b, COAT);
  const at = over(COAT);
  b.use(CREAM, STILL);
  if (!far()) {
    zigzag(b, at, 12, -0.03, 0.028, 0.013);
    b.use(INK, STILL);
    zigzag(b, at, 12, -0.008, 0.028, 0.008);
    b.use(CREAM, STILL);
  } else b.move(0, -0.02, 0, () => b.lathe([[0.15, 0], [0.143, 0.022]], 14));
  braid(b, at, [[-0.42, 0.07], [-0.08, 0.13], [0.32, 0.19], [0.62, 0.232]], far() ? 0.14 : 0.11);
  braid(b, at, [[-0.62, 0.232], [-0.36, 0.2], [-0.1, 0.168]], 0.11);
  if (!far()) {
    braid(b, at, [[-0.46, 0.05], [-0.4, -0.055]], 0.06);
    b.use(INK, STILL);
    for (const [a, y] of [[0.42, 0.205], [0.2, 0.172], [-0.02, 0.139], [-0.24, 0.102]] as const) b.face([at(a - 0.06, y), at(a, y - 0.014), at(a + 0.06, y), at(a, y + 0.014)].map(([x, q, z]): Vec3 => [x * 1.02, q, z * 1.02]));
  }
  belt(b, 0.04, 0.122, DARK, 0.034);
  round(far() ? 5 : 9, (a) => b.turn(a, () => b.move(0, 0.057, 0.129, () => b.use(SHINE, STILL).box(0.036, 0.026, 0.012, { bevel: 0.005, middle: true }))));
  // L'étui, derrière la hanche droite.
  b.move(-0.128, -0.075, -0.07, () => b.roll(0.3, () => b.pitch(-0.28, () => {
    quiver(b, 0.14, 0.044);
    b.move(0, 0.13, 0, () => sheaf(b, [[-0.016, 0.008, 0.1, 0.1], [0.016, 0.01, 0.115, -0.08], [0, -0.016, 0.12, 0]], 0.026));
  })));
  return b.build(0.35);
};
/** Une tunique à bandes, et la dépouille tachetée du chasseur en écharpe. */
const nebris = (): MeshData => {
  const b = new Builder(2804);
  tunic(b, COAT, LINEN);
  const at = over(COAT);
  b.use(LINEN, STILL);
  if (!far()) {
    round(12, (a, k) => b.use(k % 2 ? LINEN : INK, STILL).face([at(a - 0.2, -0.036), at(a + 0.2, -0.036), at(a, 0.006)]));
    b.use(LINEN, STILL);
    zigzag(b, at, 11, 0.142, 0.022, 0.011);
  } else b.move(0, -0.028, 0, () => b.lathe([[0.152, 0], [0.147, 0.02]], 14));
  belt(b, 0.04, 0.122, DARK, 0.03);
  b.move(0.0, 0.055, 0.128, () => stud(b, 0.026));
  // La peau passe sur l'épaule gauche et se noue sur la hanche droite.
  const hide = '#e0a354';
  const wide = 0.052;
  const n = far() ? 9 : 16;
  const line = (k: number, side: number): Vec3 => {
    const a = (k / n) * TAU;
    const up = 0.13 + Math.sin(a) * 0.105 + side * wide * (0.9 + 0.22 * Math.sin(k * 2.1));
    const r = (up > 0.17 ? 0.135 - (up - 0.17) * 0.55 : 0.135) + (up < 0.05 ? (0.05 - up) * 0.3 : 0);
    return [Math.sin(a) * r, up, Math.cos(a) * r];
  };
  for (let k = 0; k < n; k++) b.use(k % 2 ? hide : '#d99a4b', { vary: 0.02, snow: 0.1 }).face([line(k, -1), line(k + 1, -1), line(k + 1, 1), line(k, 1)]);
  if (!far()) {
    b.use('#7a4526', STILL);
    for (let k = 0; k < n; k++) {
      for (const s of [-0.45, 0.4]) {
        const [u, v, big] = [k + (s > 0 ? 0.75 : 0.25) + (b.random() - 0.5) * 0.4, s + (b.random() - 0.5) * 0.4, 0.7 + b.random() * 0.5];
        const spot = [[-0.34, 0], [-0.1, -0.3], [0.26, -0.22], [0.36, 0.08], [0.05, 0.32]].map(([p, q]) => line(u + p * big, v + q * big));
        b.face(spot.map(([x, y, z]): Vec3 => [x * 1.035, y, z * 1.035]));
      }
    }
    // Deux pattes qui pendent.
    for (const [a, long] of [[-1.15, 0.1], [-1.42, 0.075]] as const) b.use(hide, STILL).move(Math.sin(a) * 0.147, 0.03, Math.cos(a) * 0.147, () => b.turn(a, () => b.pitch(Math.PI - 0.32, () => blade(b, [[0, 0.018, 0.008], [long * 0.7, 0.013, 0.008], [long, 0.017, 0.007], [long + 0.02, 0, 0]]))));
  }
  b.move(0.06, 0.216, 0.085, () => b.pitch(-0.5, () => stud(b, 0.022)));
  return b.build(0.35);
};

/** Un rabat d'épaule, du dos à la poitrine : il suit un chemin de hauteurs et de profondeurs. */
function yoke(b: Builder, x: number, all: ReadonlyArray<readonly [number, number, number]>): void {
  const path = far() ? all.filter((_, k) => k % 2 === 0) : all;
  for (let k = 1; k < path.length; k++) {
    const [[y0, z0, w0], [y1, z1, w1]] = [path[k - 1], path[k]];
    const l = Math.hypot(y1 - y0, z1 - z0);
    const [ny, nz] = [((z0 - z1) / l) * 0.016, ((y1 - y0) / l) * 0.016];
    b.face([[x - w0, y0, z0], [x + w0, y0, z0], [x + w1, y1, z1], [x - w1, y1, z1]]);
    if (far()) continue;
    b.face([[x + w0, y0, z0], [x + w0, y0 - ny, z0 - nz], [x + w1, y1 - ny, z1 - nz], [x + w1, y1, z1]], 0.85);
    b.face([[x - w0, y0 - ny, z0 - nz], [x - w0, y0, z0], [x - w1, y1, z1], [x - w1, y1 - ny, z1 - nz]], 0.85);
  }
}
/** Les épaules d'un guerrier : une calotte, et des lanières sur le haut du bras. */
function spaulders(b: Builder, cap: () => void, strips: readonly string[]): void {
  for (const s of [-1, 1]) {
    b.move(s * 0.162, 0.196, 0, () => b.roll(-s * 0.5, () => {
      cap();
      if (far()) return void b.use(strips[0], STILL).lathe([[0.078, -0.064], [0.074, -0.018]], 9);
      for (let k = -2; k <= 2; k++) b.turn(s * (Math.PI / 2) + k * 0.56, () => b.move(0, -0.018, 0.07, () => b.pitch(-0.1, () => b.use(strips[Math.abs(k) % strips.length], STILL).slab([[-0.018, 0], [-0.0195, -0.052], [0.0195, -0.052], [0.018, 0]], 0.01))));
    }));
  }
}
const SKIRT: Ring = [[0.186, -0.085], [0.144, 0.045], [0.08, 0.245]];
/** La cuirasse moulée sur le torse, l'écharpe nouée, les longues lanières. */
const cuirass = (): MeshData => {
  const b = new Builder(2805);
  b.size(1.1, 1, 0.98, () => {
    tunic(b, SKIRT);
    pteruges(b, 13, 0.045, 0.151, 0.112, 0.3, ['#8a4f2c', '#9c5d36'], SHINE);
    b.use(BRONZE, { vary: 0.02, snow: 0 }).lathe(far() ? [[0.158, 0.026], [0.164, 0.145], [0.074, 0.246]] : [[0.16, 0.026], [0.146, 0.05], [0.15, 0.09], [0.164, 0.145], [0.153, 0.192], [0.11, 0.232], [0.074, 0.246]], 16);
    b.use(SHINE, STILL).move(0, 0.022, 0, () => b.lathe(far() ? [[0.166, 0], [0.16, 0.018]] : [[0.152, -0.002], [0.167, 0.001], [0.164, 0.013], [0.15, 0.018]], 16));
    // La poitrine et le ventre, repoussés au marteau.
    b.use('#e6a650', STILL);
    for (const s of [-1, 1]) b.move(s * 0.057, 0.152, 0.124, () => b.turn(s * 0.42, () => b.ball(0.057, 0.037, 0.035, { detail: 1 })));
    if (!far()) {
      for (const s of [-1, 1]) for (const y of [0.1, 0.066]) b.move(s * 0.025, y, 0.142, () => b.turn(s * 0.16, () => b.ball(0.022, 0.0155, 0.014, { detail: 0 })));
      b.use(DEEP, STILL).tube([[0, 0.185, 0.146], [0, 0.13, 0.162], [0, 0.055, 0.15]], 0.004, 3);
      b.use(SHINE, STILL).tube(Array.from({ length: 7 }, (_, k): Vec3 => { const a = -1.3 + (k / 6) * 2.6; return [Math.sin(a) * 0.105, 0.236 - Math.cos(a) * 0.014, Math.cos(a) * 0.112]; }), 0.008, 4);
    }
    // L'écharpe à la couleur du joueur, nouée devant.
    b.use('#ffffff', TEAM).move(0, 0.05, 0, () => b.pitch(0.05, () => b.lathe(far() ? [[0.163, 0], [0.162, 0.034]] : [[0.15, 0], [0.163, 0.004], [0.162, 0.032], [0.15, 0.036]], 14)));
    b.move(0.03, 0.062, 0.158, () => {
      b.ball(0.026, 0.021, 0.018, { detail: 0 });
      if (!far()) for (const [r, long] of [[0.42, 0.115], [-0.12, 0.1]] as const) b.roll(r, () => b.pitch(-0.28, () => b.move(0, -long, 0.004, () => blade(b, [[0, 0.021, 0.004], [long * 0.8, 0.011, 0.008], [long, 0.006, 0.006]]))));
    });
  });
  spaulders(b, () => {
    b.use('#ffffff', TEAM).lathe(far() ? [[0.082, -0.024], [0.062, 0.03], [0, 0.054]] : [[0.074, -0.03], [0.083, -0.022], [0.074, 0.012], [0.046, 0.042], [0, 0.056]], 10);
    b.use(SHINE, STILL).move(0, -0.03, 0, () => b.lathe([[0.087, 0], [0.085, 0.016]], 10));
  }, [LINEN]);
  return b.build(0.35);
};
/** Le plastron de lin : rabats teints noués sur la poitrine, écailles de bronze à la taille. */
const linothorax = (): MeshData => {
  const b = new Builder(2806);
  b.size(1.1, 1, 0.98, () => {
    tunic(b, SKIRT, CREAM);
    pteruges(b, 14, 0.045, 0.152, 0.106, 0.3, [LINEN, '#ecd9b4'], null);
    if (!far()) {
      // Un galon teint court d'une lanière à l'autre.
      b.use('#ffffff', TEAM);
      round(14, (a) => b.turn(a, () => b.move(0, 0.045, 0.152, () => b.pitch(-0.3, () => b.face([[-0.034, -0.092, 0.007], [0.034, -0.092, 0.007], [0.033, -0.066, 0.007], [-0.033, -0.066, 0.007]])))));
    }
    const plate: Ring = [[0.156, 0.026], [0.152, 0.09], [0.156, 0.15], [0.146, 0.196], [0.1, 0.236], [0.074, 0.246]];
    b.use(LINEN, { vary: 0.01, snow: 0 }).lathe(far() ? plate.filter((_, k) => k !== 1 && k !== 4) : plate, 16);
    // Deux rangs d'écailles.
    if (far()) b.use(BRONZE, STILL).move(0, 0.03, 0, () => b.lathe([[0.166, 0], [0.16, 0.062]], 14));
    else for (const [row, y] of [0.064, 0.034].entries()) round(18, (a, k) => b.use(k % 2 ? BRONZE : '#e2a24c', { vary: 0.04, snow: 0 }).turn(a + row * 0.175, () => b.move(0, y, 0.158, () => b.pitch(-0.14, () => b.face([[0, -0.02, 0.005], [0.029, 0.004, 0.003], [0.029, 0.034, 0], [-0.029, 0.034, 0], [-0.029, 0.004, 0.003]])))));
    b.use('#ffffff', TEAM);
    for (const s of [-1, 1]) yoke(b, s * 0.075, [[0.108, 0.158, 0.032], [0.155, 0.158, 0.036], [0.2, 0.132, 0.042], [0.243, 0.07, 0.05], [0.254, 0, 0.054], [0.24, -0.08, 0.052], [0.17, -0.158, 0.06]]);
    b.move(0, 0.09, -0.004, () => b.turn(Math.PI, () => { for (let k = -2; k < 2; k++) patch(b, over([[0.158, 0], [0.156, 0.1]], 0.007), k * 0.34, (k + 1) * 0.34, 0.012, 0.09); }));
    if (!far()) {
      // Les nœuds des rabats.
      b.use('#8a4f2c', STILL);
      for (const s of [-1, 1]) for (const e of [-0.55, 0.45]) b.tube([[s * 0.075, 0.116, 0.166], [s * 0.075 + e * 0.02, 0.098, 0.172], [s * 0.075 + e * 0.05, 0.078, 0.17]], [0.007, 0.005, 0.006], 4);
      b.use(CREAM, STILL);
      for (const s of [-1, 1]) b.face([[s * 0.075 - 0.034, 0.128, 0.1595], [s * 0.075 + 0.034, 0.128, 0.1595], [s * 0.075 + 0.0355, 0.14, 0.1595], [s * 0.075 - 0.0355, 0.14, 0.1595]]);
    }
    for (const s of [-1, 1]) b.move(s * 0.075, 0.118, 0.164, () => stud(b, 0.0165));
    b.move(0, 0.168, 0.152, () => stud(b, 0.027));
  });
  spaulders(b, () => {
    b.use(BRONZE, STILL).lathe(far() ? [[0.08, -0.024], [0.062, 0.028], [0, 0.05]] : [[0.074, -0.03], [0.081, -0.022], [0.072, 0.012], [0.045, 0.04], [0, 0.052]], 10);
    b.use('#ffffff', TEAM).move(0, -0.03, 0, () => b.lathe([[0.087, 0], [0.083, 0.027]], 10));
  }, [LINEN, '#ecd9b4']);
  return b.build(0.35);
};

/** La grande cape agrafée, à larges plis, une bande claire au bas. */
const cape = (): MeshData => {
  const b = new Builder(2811);
  const cols = far() ? 6 : 10;
  const rows = [0, 0.3, 0.68, 0.86, 0.93, 1];
  const steps = far() ? [0, 0.45, 0.86, 1] : rows;
  const at = (i: number, j: number): Vec3 => {
    const u = (i / cols) * 2 - 1;
    const v = steps[j];
    const wide = 0.135 + v * 0.095;
    return [u * wide, -v * 0.405 + (1 - u * u) * 0.02 * (1 - v), (1 - u * u) * -0.04 - 0.085 * v ** 0.75 + (i % 2 ? -0.016 : 0.012) * Math.min(1, v * 1.6)];
  };
  const last = steps.length - 2;
  drape(b, cols, last + 1, at, (j) => (j === (far() ? last : last - 1) ? b.use(CREAM, STILL) : b.use('#ffffff', TEAM)), 0.88);
  // Le tour de cou, roulé d'une épaule à l'autre, et la broche.
  b.use('#ffffff', TEAM).tube([[-0.13, 0.004, 0.03], [-0.085, 0.03, -0.012], [0, 0.036, -0.034], [0.085, 0.03, -0.012], [0.13, 0.004, 0.03]], [0.018, 0.027, 0.03, 0.027, 0.018], 7);
  b.move(-0.128, 0.006, 0.036, () => {
    b.use(BRONZE, STILL).pitch(Math.PI / 2 - 0.35, () => b.lathe(far() ? [[0.034, 0], [0, 0.016]] : [[0.036, -0.006], [0.036, 0.006], [0.021, 0.006], [0, 0.02]], 9));
  });
  b.move(0.128, 0.006, 0.034, () => stud(b, 0.02));
  return b.build(0.2);
};

// ------------------------------------------------------- les bras et les jambes

const hand = (b: Builder): void => {
  b.use('#ffffff', SKIN).move(0.012, -0.172, 0.011, () => b.ball(0.038, 0.041, 0.04));
  if (!far()) b.move(0.0, -0.163, 0.045, () => b.ball(0.014, 0.018, 0.014, { detail: 0 }));
};
/** Le bras nu du colon, un bracelet de bronze en haut, un lien au poignet. */
const armSettler = (): MeshData => {
  const b = new Builder(2813);
  b.use('#ffffff', SKIN).tube([[0, 0.012, 0], [0.009, -0.06, 0.001], [0.012, -0.145, 0.008]], [0.044, 0.041, 0.035], 9);
  b.move(0, 0.012, 0, () => b.ball(0.044));
  b.use(SHINE, STILL).tube([[0.008, -0.052, 0.001], [0.009, -0.066, 0.002]], [0.0465, 0.0455], 9);
  if (!far()) b.use(BRONZE, STILL).tube([[0.009, -0.07, 0.002], [0.01, -0.079, 0.002]], [0.045, 0.044], 9);
  b.use('#8f5d38', STILL).tube([[0.012, -0.126, 0.006], [0.012, -0.143, 0.008]], [0.041, 0.04], 9);
  hand(b);
  return b.build(0.2);
};
/** La manche longue de l'archer, ses zigzags, et le brassard qui garde du coup de corde. */
const armHunter = (): MeshData => {
  const b = new Builder(2814);
  b.use('#ffffff', TEAM).tube([[0, 0.012, 0], [0.009, -0.06, 0.001], [0.012, -0.104, 0.004]], [0.045, 0.046, 0.045], 9);
  b.move(0, 0.012, 0, () => b.ball(0.045));
  b.use(CREAM, STILL);
  if (far()) b.tube([[0.008, -0.05, 0], [0.009, -0.07, 0.001]], 0.05, 9);
  else b.move(0.009, 0, 0.001, () => zigzag(b, over([[0.0465, -0.09], [0.0465, -0.02]], 0.002), 5, -0.074, 0.022, 0.012));
  b.use('#8a4f2c', STILL).tube([[0.012, -0.096, 0.004], [0.012, -0.146, 0.008]], [0.049, 0.042], 9);
  b.use(SHINE, STILL).tube([[0.012, -0.094, 0.004], [0.012, -0.103, 0.004]], 0.0515, 9);
  hand(b);
  return b.build(0.2);
};
/** Le bras du guerrier : une manche courte, et un long brassard de bronze à nervures. */
const armWarrior = (): MeshData => {
  const b = new Builder(2815);
  b.use('#ffffff', TEAM).tube([[0, 0.012, 0], [0.008, -0.05, 0]], [0.045, 0.049], 9);
  b.use('#ffffff', SKIN).tube([[0.008, -0.045, 0.001], [0.011, -0.095, 0.003]], [0.042, 0.04], 9);
  b.use(BRONZE, STILL).tube([[0.011, -0.084, 0.003], [0.012, -0.15, 0.008]], [0.05, 0.043], 9);
  b.use(SHINE, STILL).tube([[0.011, -0.081, 0.003], [0.011, -0.092, 0.003]], 0.0535, 9);
  if (!far()) {
    b.tube([[0.012, -0.141, 0.007], [0.012, -0.15, 0.008]], 0.047, 9);
    b.use(DEEP, STILL).tube([[0.012, -0.112, 0.005], [0.012, -0.119, 0.005]], 0.0495, 9);
  }
  hand(b);
  return b.build(0.2);
};

/** Un pied nu sur sa semelle, une bride en travers. */
function sandal(b: Builder, strap: string): void {
  b.use('#ffffff', SKIN).move(0, -0.212, 0.018, () => b.ball(0.05, 0.032, 0.074));
  b.use(DARK, { vary: 0.02, snow: 0.2 }).move(0, -0.252, 0.02, () => b.box(0.108, 0.018, 0.162, { bevel: 0 }));
  b.use(strap, STILL).tube([[-0.053, -0.236, 0.045], [-0.034, -0.194, 0.045], [0, -0.182, 0.045], [0.034, -0.194, 0.045], [0.053, -0.236, 0.045]], 0.008, 4);
}
/** La jambe nue et la sandale lacée jusqu'au mollet. */
const legSettler = (): MeshData => {
  const b = new Builder(2816);
  b.use('#ffffff', SKIN).tube([[0, 0.03, 0], [0, -0.09, 0], [0, -0.21, 0]], [0.06, 0.052, 0.042], 9);
  sandal(b, '#8a4f2c');
  b.use('#8a4f2c', STILL);
  if (far()) for (const y of [-0.125, -0.175]) b.tube([[0, y, 0], [0, y - 0.014, 0]], 0.054, 8);
  else {
    for (const s of [-1, 1]) b.tube(Array.from({ length: 10 }, (_, k): Vec3 => { const a = s * (0.2 + (k / 9) * TAU); const r = 0.0465 + (k / 9) * 0.006; return [Math.sin(a) * r, -0.192 + (k / 9) * 0.09, Math.cos(a) * r]; }), 0.0065, 4);
    b.tube([[0, -0.094, 0], [0, -0.104, 0]], 0.0555, 9);
  }
  return b.build(0.2);
};
/** Le pantalon à zigzags, et la botte souple liée à la cheville. */
const legHunter = (): MeshData => {
  const b = new Builder(2817);
  b.use(LINEN, { vary: 0.01, snow: 0 }).tube([[0, 0.03, 0], [0, -0.09, 0], [0, -0.17, 0]], [0.06, 0.056, 0.053], 9);
  const at = over([[0.053, -0.17], [0.056, -0.09], [0.06, 0.03]], 0.003);
  b.use('#ffffff', { ...TEAM, snow: 0 });
  if (far()) for (const y of [-0.07, -0.125]) b.tube([[0, y, 0], [0, y - 0.024, 0]], 0.0605, 9);
  else {
    zigzag(b, at, 5, -0.136, 0.026, 0.016);
    zigzag(b, at, 5, -0.074, 0.026, 0.016);
    b.use(INK, STILL);
    zigzag(b, at, 5, -0.105, 0.026, 0.008);
  }
  b.use('#7d4527', { vary: 0.02, snow: 0.2 }).tube([[0, -0.152, 0], [0, -0.215, 0]], [0.06, 0.053], 9);
  b.move(0, -0.217, 0.022, () => b.ball(0.055, 0.035, 0.082));
  b.use(SHINE, STILL).tube([[0, -0.186, 0.001], [0, -0.196, 0.002]], 0.0595, 8);
  return b.build(0.2);
};
/** Les cnémides : elles montent jusqu'au genou, qu'elles coiffent d'un bosselage. */
const legWarrior = (): MeshData => {
  const b = new Builder(2818);
  b.use('#ffffff', SKIN).tube([[0, 0.03, 0], [0, -0.09, 0], [0, -0.12, 0]], [0.06, 0.052, 0.05], 9);
  sandal(b, '#8a4f2c');
  b.use(BRONZE, STILL).move(0, 0, 0.003, () => b.lathe([[0.049, -0.212], [0.056, -0.17], [0.062, -0.12], [0.06, -0.082]], 9));
  b.use(SHINE, STILL).move(0, 0, 0.003, () => b.lathe(far() ? [[0.068, -0.092], [0.066, -0.076]] : [[0.061, -0.095], [0.0685, -0.086], [0.059, -0.073]], 9));
  b.move(0, -0.09, 0.05, () => b.ball(0.034, 0.034, 0.024, { detail: far() ? 0 : 1 }));
  if (!far()) {
    b.use(EDGE, STILL).tube([[0, -0.12, 0.068], [0, -0.2, 0.056]], [0.008, 0.004], 4);
    b.use(SHINE, STILL).move(0, -0.216, 0.003, () => b.lathe([[0.055, 0], [0.053, 0.014]], 9));
  }
  return b.build(0.2);
};

// ------------------------------------------------------- les coiffes

/** Le pétase : une calotte teinte et un grand bord de paille tressée en damier. */
const petasos = (): MeshData => {
  const b = new Builder(2831);
  b.move(0, 0.306, -0.014, () => b.pitch(-0.17, () => {
    // Un linge noué dessous couvre les tempes.
    b.use(LINEN, STILL).lathe(far() ? [[0.244, -0.036], [0.236, 0.004]] : [[0.234, -0.044], [0.246, -0.04], [0.244, -0.012], [0.23, 0.004]], 18);
    const brim: Ring = [[0.342, 0.006], [0.312, -0.012], [0.268, -0.008], [0.212, 0.012]];
    const n = 26;
    if (far()) {
      b.use(STRAW, { vary: 0.02 }).lathe([brim[0], brim[1], brim[3]], 20);
      b.use('#ffffff', TEAM).lathe([[0.3, -0.004], [0.258, 0.003]], 20);
    } else for (let k = 1; k < brim.length; k++) {
      const at = (a: number, v: number): Vec3 => { const [p, q] = [brim[k - 1], brim[k]]; const r = p[0] + (q[0] - p[0]) * v; return [Math.sin(a) * r, p[1] + (q[1] - p[1]) * v, Math.cos(a) * r]; };
      round(n, (a, s) => {
        if ((s + k) % 2) b.use(k === 2 ? '#ffffff' : '#dfb865', k === 2 ? TEAM : { vary: 0.03 });
        else b.use(STRAW, { vary: 0.03 });
        patch(b, at, a, a + TAU / n, 0, 1);
      });
    }
    b.use('#d9b262', { vary: 0.02 }).lathe([[0.2, -0.006], [0.312, -0.024], [0.342, -0.006]], 20);
    b.use('#ffffff', TEAM).lathe(far() ? [[0.336, -0.012], [0.356, 0.002], [0.334, 0.012]] : [[0.336, -0.012], [0.352, -0.008], [0.357, 0.003], [0.35, 0.013], [0.334, 0.012]], 22);
    b.use('#ffffff', TEAM).lathe([[0.226, 0.004], [0.222, 0.05], [0.19, 0.094], [0.12, 0.122], [0.05, 0.13]], 18);
    b.use(STRAW, { vary: 0.02 }).lathe(far() ? [[0.236, 0.002], [0.232, 0.036]] : [[0.222, 0], [0.237, 0.004], [0.235, 0.03], [0.222, 0.036]], 18);
    b.use(CREAM, STILL);
    if (!far()) zigzag(b, over([[0.235, 0.002], [0.234, 0.034]], 0.002), 15, 0.005, 0.016, 0.008);
    b.use(SHINE, STILL).move(0, 0.124, 0, () => b.lathe([[0.056, 0], [0.05, 0.014], [0.022, 0.022], [0.028, 0.038], [0, 0.052]], 9));
  }));
  // Les lacets, noués derrière.
  if (!far()) for (const s of [-1, 1]) b.use('#8a4f2c', STILL).tube([[s * 0.235, 0.27, -0.06], [s * 0.15, 0.18, -0.24], [s * 0.02, 0.1, -0.25]], 0.007, 4);
  return b.build(0.3);
};
/** Le bandeau, les plis tirés vers le chignon, et le voile court qui en tombe. */
const veil = (): MeshData => {
  const b = new Builder(2832);
  const cap: Ring = [[0.25, -0.012], [0.254, 0.03], [0.243, 0.088], [0.207, 0.15], [0.14, 0.2], [0.06, 0.226], [0, 0.23]];
  b.move(0, 0.2, -0.01, () => b.pitch(-0.45, () => {
    b.use('#ffffff', TEAM).lathe(cap, 18);
    if (!far()) {
      b.use(FOLD, TEAM);
      const at = over(cap, 0.003);
      for (const a of [-1.5, -1.05, -0.62, -0.2, 0.2, 0.62, 1.05, 1.5]) for (let k = 1; k < 5; k++) b.face([at(a - 0.04, cap[k][1]), at(a + 0.04, cap[k][1]), at(a + 0.04, cap[k + 1][1]), at(a - 0.04, cap[k + 1][1])]);
    }
    b.use(LINEN, STILL).lathe(far() ? [[0.264, -0.018], [0.264, 0.026]] : [[0.248, -0.022], [0.264, -0.018], [0.265, 0.022], [0.25, 0.03]], 18);
    b.use(SHINE, STILL);
    if (!far()) round(8, (a) => b.move(Math.sin(a) * 0.265, 0.002, Math.cos(a) * 0.265, () => b.turn(a, () => b.ball(0.0125, 0.0125, 0.007, { detail: 0 }))), -1.45, 1.81);
    b.move(0, 0.006, 0.262, () => stud(b, 0.027));
  }));
  // Le voile épouse le crâne, encadre les joues et revient devant sur les épaules ; le bas est teint.
  const fall: ReadonlyArray<readonly [number, number, number]> = far()
    ? [[0.44, 0.1, 1.2], [0.33, 0.238, 1.35], [0.18, 0.274, 1.62], [0.02, 0.262, 2.25], [-0.055, 0.27, 2.5]]
    : [[0.446, 0.07, 1.2], [0.405, 0.16, 1.25], [0.325, 0.235, 1.38], [0.25, 0.266, 1.5], [0.16, 0.272, 1.68], [0.03, 0.258, 2.2], [-0.012, 0.262, 2.42], [-0.06, 0.27, 2.52]];
  const cols = far() ? 7 : 14;
  const last = fall.length - 2;
  const at = (i: number, j: number): Vec3 => {
    const [y, r, open] = fall[j];
    const u = (i / cols) * 2 - 1;
    const a = Math.PI - u * open;
    const wave = r + (i % 2 ? -0.005 : 0.01) * Math.min(1, j / 3);
    return [Math.sin(a) * wave, y - Math.max(0, Math.abs(u) - 0.6) * 0.07 * Math.max(0, j - last + 2), -0.016 + Math.cos(a) * wave];
  };
  drape(b, cols, last + 1, at, (j) => (j < (far() ? 2 : 4) || (!far() && j === last - 1) ? b.use(LINEN, STILL) : b.use('#ffffff', TEAM)), 0.9, ([x, y, z]) => [x * 0.965, y, z * 0.965]);
  // Un ourlet roulé borde le voile autour du visage.
  if (!far()) b.use(CREAM, STILL).tube([...fall.map((_, j) => at(0, j)).reverse(), ...fall.map((_, j) => at(cols, j))], 0.0125, 4);
  // Le chignon, sous une étoffe teinte, dans son anneau.
  b.move(0, 0.325, -0.215, () => b.pitch(-1.15, () => {
    b.use('#ffffff', TEAM).move(0, 0.046, 0, () => b.ball(0.1, 0.078, 0.092, { detail: far() ? 1 : 2, shape: (n) => 1 + Math.sin(Math.atan2(n[0], n[2]) * 7) * 0.03 * (1 - n[1]) }));
    b.use(SHINE, STILL).lathe(far() ? [[0.102, 0], [0.098, 0.026]] : [[0.088, -0.004], [0.104, 0], [0.102, 0.02], [0.088, 0.026]], 12);
  }));
  return b.build(0.12);
};

/** Le haut bonnet des steppes : la pointe se dresse, puis retombe en avant. */
const phrygian = (): MeshData => {
  const b = new Builder(2836);
  b.move(0, 0.268, -0.014, () => b.pitch(-0.2, () => {
    const cone: Ring = [[0.248, -0.01], [0.25, 0.03], [0.232, 0.09], [0.197, 0.155], [0.158, 0.22], [0.124, 0.28]];
    b.use('#ffffff', TEAM).lathe(cone, 18);
    // Tourné d'un demi-tour, le tube se courbe sans se vriller.
    b.turn(Math.PI, () => {
      b.tube([[0, 0.274, 0], [0, 0.325, 0.001], [0, 0.375, 0], [0, 0.42, -0.02], [0, 0.445, -0.062], [0, 0.44, -0.108]], [0.1265, 0.1, 0.077, 0.057, 0.041, 0.029], 16);
      b.use(SHINE, STILL).tube([[0, 0.446, -0.094], [0, 0.4385, -0.116], [0, 0.415, -0.158]], [0.038, 0.034, 0.002], 8);
    });
    // Le revers de cuir, et son galon.
    const cuff: Ring = [[0.262, -0.016], [0.264, 0.05]];
    b.use('#8a4f2c', STILL).lathe(far() ? cuff : [[0.247, -0.02], ...cuff, [0.246, 0.058]], 18);
    b.use(CREAM, STILL);
    if (far()) b.lathe([[0.268, 0.008], [0.268, 0.028]], 18);
    else {
      zigzag(b, over(cuff, 0.003), 13, -0.004, 0.028, 0.014);
      // Des pointes brodées qui montent sur le bonnet, et un second galon plus haut.
      const at = over(cone, 0.004);
      round(9, (a) => { b.face([at(a - 0.17, 0.062), at(a + 0.17, 0.062), at(a + 0.085, 0.092), at(a - 0.085, 0.092)]); b.face([at(a - 0.085, 0.092), at(a + 0.085, 0.092), at(a, 0.125)]); });
      zigzag(b, at, 8, 0.205, 0.024, 0.014);
      b.use(SHINE, STILL).move(0, 0.022, 0.266, () => stud(b, 0.028));
    }
  }));
  // Les pans qui couvrent les tempes.
  for (const s of [-1, 1]) {
    b.move(s * 0.238, 0.255, -0.012, () => b.roll(s * 0.06, () => b.turn(s * (Math.PI / 2), () => {
      b.use('#ffffff', TEAM).slab([[-0.062, 0.03], [-0.056, -0.15], [-0.02, -0.235], [0.03, -0.235], [0.05, -0.15], [0.056, 0.03]], 0.022);
      if (far()) return;
      b.use(CREAM, STILL).face([[-0.054, -0.15, 0.012], [0.049, -0.15, 0.012], [0.05, -0.13, 0.012], [-0.055, -0.13, 0.012]]);
      b.move(0.005, -0.196, 0.012, () => stud(b, 0.015));
    })));
  }
  return b.build(0.25);
};
/** Le bandeau de bronze d'où se dressent des plumes. */
const plumes = (): MeshData => {
  const b = new Builder(2837);
  b.move(0, 0.272, -0.014, () => b.pitch(-0.2, () => {
    b.use('#ffffff', TEAM).lathe([[0.244, -0.01], [0.246, 0.02], [0.236, 0.075], [0.198, 0.138], [0.126, 0.182], [0, 0.198]], 16);
    // Deux rangs serrés, arrondis du bout, évasés comme une corolle.
    const n = far() ? 10 : 15;
    for (const [row, r, flare] of far() ? [[0, 0.238, 0.12]] : [[0, 0.242, 0.15], [1, 0.228, 0.05]]) {
      round(n, (a) => b.turn(a + (row * Math.PI) / n, () => b.move(0, 0.02, r, () => b.pitch(flare, () => {
        const tall = 0.215 + Math.cos(a) * 0.02 + row * 0.012;
        const w = far() ? 0.066 : 0.045;
        b.use(row ? FOLD : '#ffffff', TEAM);
        if (row) return void blade(b, [[0.02, w * 0.6, 0.003], [tall * 0.8, w, 0.004], [tall, w * 0.45, 0.002]]);
        blade(b, far() ? [[0, w * 0.6, 0.004], [tall * 0.8, w, 0.005], [tall, w * 0.4, 0.002]] : [[0, w * 0.55, 0.004], [tall * 0.5, w * 0.92, 0.005], [tall * 0.82, w, 0.005], [tall, w * 0.5, 0.003]]);
        if (far()) return;
        b.use(CREAM, STILL).face([[-0.0065, 0, 0.0085], [0.0065, 0, 0.0085], [0.003, tall * 0.86, 0.0085], [-0.003, tall * 0.86, 0.0085]]);
      }))));
    }
    const band: Ring = [[0.262, -0.016], [0.264, 0.046]];
    b.use(BRONZE, STILL).lathe(far() ? band : [[0.246, -0.02], ...band, [0.248, 0.052]], 18);
    b.use(SHINE, STILL).lathe([[0.262, 0.036], [0.271, 0.04], [0.27, 0.052], [0.25, 0.056]], 18);
    if (!far()) {
      b.lathe([[0.25, -0.024], [0.271, -0.02], [0.27, -0.01], [0.26, -0.006]], 18);
      zigzag(b, over(band, 0.003), 14, 0.0, 0.018, 0.01);
    }
  }));
  // Les couvre-joues de cuir, un anneau de bronze au bout.
  for (const s of [-1, 1]) {
    b.move(s * 0.24, 0.24, 0.0, () => b.roll(s * -0.16, () => b.turn(s * (Math.PI / 2), () => {
      b.use('#8a4f2c', STILL).slab([[-0.045, 0.03], [-0.04, -0.09], [0, -0.14], [0.04, -0.09], [0.045, 0.03]], 0.02);
      b.move(0, -0.085, 0.012, () => stud(b, 0.02));
    })));
  }
  return b.build(0.1);
};

/** Un cimier de crin en croissant, bas aux deux bouts, très haut au milieu, monté sur un support peint. */
function crescent(b: Builder, from: number, to: number, high: number, lean = 0): void {
  const n = far() ? 7 : 16;
  const [w, e] = [0.03, 0.048];
  /** Un point du cimier : où l'on en est, à quelle hauteur au-dessus du casque. */
  const at = (k: number, h: number, x: number): Vec3 => {
    const a = from + (k / n) * (to - from);
    return [x, Math.sin(a) * (0.21 + h), Math.cos(a) * (0.246 + h) + lean * h];
  };
  const foot = far() ? 0 : 0.046;
  const tall = (k: number): number => 0.05 + high * Math.max(0, Math.sin((k / n) * Math.PI)) ** 0.75;
  for (let k = 0; k < n; k++) {
    // Les mèches : une sur deux est plus sombre.
    const light = k % 2 ? '#ffffff' : '#e3d7cb';
    const [h0, h1] = [tall(k), tall(k + 1)];
    b.use(light, TEAM);
    for (const s of [-1, 1]) {
      const wall = [at(k, foot, s * w), at(k + 1, foot, s * w), at(k + 1, h1 * 0.94, s * e), at(k, h0 * 0.94, s * e)];
      b.face(s > 0 ? wall : wall.reverse());
      const brow = [at(k, h0 * 0.94, s * e), at(k + 1, h1 * 0.94, s * e), at(k + 1, h1 + 0.012, 0), at(k, h0 + 0.012, 0)];
      b.face(s > 0 ? brow : brow.reverse(), 1.05);
    }
    // Le support, en damier.
    if (far()) continue;
    b.use(k % 2 ? CREAM : INK, STILL);
    for (const s of [-1, 1]) {
      const base = [at(k, 0.0, s * 0.026), at(k + 1, 0.0, s * 0.026), at(k + 1, 0.048, s * 0.035), at(k, 0.048, s * 0.035)];
      b.face(s > 0 ? base : base.reverse());
    }
  }
  b.use('#ffffff', TEAM);
  for (const k of [0, n]) {
    const end = [at(k, 0, -0.03), at(k, 0, 0.03), at(k, tall(k), 0.046), at(k, tall(k) + 0.012, 0), at(k, tall(k), -0.046)];
    b.face(k ? end.reverse() : end);
  }
}
/** Les protège-joues, découpés pour l'œil et la bouche : ils restent sur les côtés. */
function guards(b: Builder, color: string, trim: string): void {
  for (const s of [-1, 1]) {
    b.move(s * 0.257, 0.2, 0.032, () => b.turn(s * -0.16, () => b.roll(s * -0.13, () => b.turn(s * (Math.PI / 2), () => {
      const shape: Array<readonly [number, number]> = [[-0.075, 0.075], [-0.07, -0.02], [-0.04, -0.105], [0.0, -0.14], [0.03, -0.13], [0.02, -0.05], [0.025, 0.02], [0.05, 0.075]];
      const cut = shape.map(([z, y]): readonly [number, number] => [-s * z, y]);
      b.use(color, STILL).slab(s < 0 ? cut : [...cut].reverse(), 0.022);
      if (far()) return;
      b.move(s * 0.026, -0.055, 0.012, () => stud(b, 0.02, trim));
      b.use(trim, STILL).tube(cut.slice(1, 8).map(([x, y]): Vec3 => [x, y, 0.011]), 0.0075, 4);
    }))));
  }
}
/** Le timbre d'un casque ouvert : une carène au-dessus du bord, un frontal en pointe. */
function skullcap(b: Builder, color: string): void {
  const bell: Ring = [[0.25, -0.004], [0.256, 0.03], [0.25, 0.052], [0.235, 0.06], [0.223, 0.1], [0.188, 0.158], [0.12, 0.2], [0, 0.215]];
  b.use(color, { vary: 0.02, snow: 0.2 }).lathe(far() ? bell.filter((_, k) => k !== 2 && k !== 4 && k !== 6) : bell, 16);
  b.use(SHINE, STILL).lathe(far() ? [[0.266, -0.008], [0.264, 0.012]] : [[0.25, -0.012], [0.267, -0.008], [0.266, 0.008], [0.252, 0.013]], 16);
  if (!far()) {
    b.use(DEEP, STILL);
    zigzag(b, over(bell, 0.003), 17, 0.074, 0.026, 0.011);
  }
  // Le frontal, dressé comme un diadème.
  const at = over(bell, 0.013);
  const peak = (a: number): number => 0.05 + 0.062 * Math.max(0, 1 - Math.abs(a) / 1.05);
  const n = far() ? 4 : 8;
  for (let k = 0; k < n; k++) {
    const [a0, a1] = [-1.05 + (k / n) * 2.1, -1.05 + ((k + 1) / n) * 2.1];
    b.use('#eab359', STILL).face([at(a0, 0.01), at(a1, 0.01), at(a1, peak(a1)), at(a0, peak(a0))]);
    if (!far()) b.use(EDGE, STILL).tube([at(a0, peak(a0)), at(a1, peak(a1))], 0.0075, 4);
  }
  if (!far()) for (const s of [-1, 1]) b.use(DEEP, STILL).tube([[0.1, 0.034], [0.3, 0.056], [0.55, 0.046], [0.72, 0.03]].map(([a, y]) => over(bell, 0.016)(s * a, y)), [0.006, 0.006, 0.005, 0.002], 4);
}
/** Le couvre-nuque : il prend tout l'arrière, d'une joue à l'autre, et s'évase sur le cou. */
function nape(b: Builder, color: string): void {
  const wall: Ring = [[0.29, 0], [0.267, 0.2], [0.257, 0.56], [0.249, 1]];
  const n = far() ? 5 : 10;
  /** Les coins remontent : `v` va du bord, plus haut vers les joues, à la jointure du timbre. */
  const at = (k: number, v: number): Vec3 => {
    const u = Math.abs((k / n) * 2 - 1) ** 2.5;
    const [x, , z] = over(wall, 0)(Math.PI * (0.57 + (k / n) * 0.86), v);
    const low = 0.02 + 0.085 * u;
    const tuck = 1 - 0.07 * u * (1 - v);
    return [x * tuck, low + (0.235 - low) * v, z * tuck];
  };
  b.use(color, { vary: 0.012, snow: 0.1 }).move(0, 0, -0.008, () => {
    const rows = far() ? [0, 1] : [0, 0.2, 0.56, 1];
    for (let k = 0; k < n; k++) for (let j = 1; j < rows.length; j++) b.face([at(k, rows[j - 1]), at(k + 1, rows[j - 1]), at(k + 1, rows[j]), at(k, rows[j])]);
    b.use(SHINE, STILL).tube(Array.from({ length: n + 1 }, (_, k) => at(k, 0)), 0.0115, 4);
    if (!far()) for (const k of [2, 5, 8]) b.move(...at(k, 0.3), () => b.turn(Math.PI * (0.57 + (k / n) * 0.86), () => stud(b, 0.0125, EDGE)));
  });
}
/** Un seul cimier, immense, du front à la nuque. */
const crested = (): MeshData => {
  const b = new Builder(2841);
  b.move(0, 0.272, -0.014, () => b.pitch(-0.2, () => b.size(0.955, 1, 0.955, () => {
    skullcap(b, BRONZE);
    b.turn(Math.PI / 2, () => crescent(b, 0.42, Math.PI - 0.42, 0.215));
  })));
  nape(b, BRONZE);
  guards(b, BRONZE, SHINE);
  return b.build(0.25);
};
/** Le cimier en long, du front à la nuque, entre deux grandes cornes de bronze en lyre. */
const lyre = (): MeshData => {
  const b = new Builder(2842);
  b.move(0, 0.272, -0.014, () => b.pitch(-0.2, () => b.size(0.955, 1, 0.955, () => {
    skullcap(b, '#b56d33');
    crescent(b, 0.95, Math.PI + 0.12, 0.17, -0.12);
    for (const s of [-1, 1]) {
      const horn: Vec3[] = [[s * 0.19, 0.1, 0.07], [s * 0.262, 0.165, 0.085], [s * 0.292, 0.25, 0.092], [s * 0.272, 0.335, 0.098], [s * 0.218, 0.405, 0.108], [s * 0.196, 0.45, 0.128]];
      const thick = [0.044, 0.038, 0.031, 0.023, 0.014, 0.003];
      b.use(SHINE, STILL).tube(far() ? horn.filter((_, k) => k !== 1 && k !== 4) : horn, far() ? thick.filter((_, k) => k !== 1 && k !== 4) : thick, 7);
      b.use(BRONZE, STILL).tube([[s * 0.185, 0.095, 0.069], [s * 0.226, 0.133, 0.077]], [0.058, 0.05], 7);
      if (!far()) for (const k of [2, 3]) {
        const [q, r] = [horn[k], horn[k + 1]];
        b.use(DEEP, STILL).tube([q, [q[0] + (r[0] - q[0]) * 0.13, q[1] + (r[1] - q[1]) * 0.13, q[2]]], thick[k] * 1.16, 7);
      }
    }
  })));
  nape(b, '#b56d33');
  guards(b, '#b56d33', SHINE);
  return b.build(0.25);
};

// ------------------------------------------------------- les outils, tenus à l'origine : le manche le long de y, le coup vers +z

/** Un manche droit, tourné, gainé de cuir à la prise. */
function shaft(b: Builder, low: number, high: number, r = 0.0155): void {
  b.use(WOOD_PALE, STILL).tube([[0, low, 0], [0, high, 0]], [r * 1.05, r], 7);
  b.use('#8a4f2c', STILL).tube([[0, -0.045, 0], [0, 0.05, 0]], r * 1.32, 7);
  if (!far()) b.use(BRONZE, STILL).move(0, low - 0.006, 0, () => b.lathe([[0, 0], [r * 1.5, 0.003], [r * 1.4, 0.018], [r, 0.02]], 7));
}
/** La douille coulée qui emmanche le fer, son bourrelet, son anneau vers l'arrière. */
function socket(b: Builder, low: number, high: number, r = 0.029, loop = true): void {
  b.use(BRONZE, STILL).lathe([[r * 0.86, low], [r, low + 0.02], [r, high - 0.01], [r * 0.7, high], [0, high + 0.004]], 8);
  b.use(SHINE, STILL).lathe(far() ? [[r * 1.18, low], [r * 1.18, low + 0.016]] : [[r * 0.9, low - 0.003], [r * 1.22, low + 0.002], [r * 1.22, low + 0.013], [r * 0.9, low + 0.018]], 8);
  if (loop && !far()) b.tube(Array.from({ length: 6 }, (_, k): Vec3 => { const a = (k / 5) * Math.PI; return [0, low + 0.05 + Math.cos(a) * 0.022, -r - Math.sin(a) * 0.026]; }), 0.0065, 4);
}
const axe = (): MeshData => {
  const b = new Builder(2851);
  shaft(b, -0.15, 0.36);
  socket(b, 0.245, 0.385);
  // Le tranchant s'ouvre en éventail.
  b.move(0, 0.316, 0, () => ahead(b, () => {
    b.use(BRONZE, { vary: 0.03, snow: 0 });
    blade(b, [[0.01, 0.048, 0.024], [0.06, 0.044, 0.021], [0.115, 0.066, 0.015]]);
    b.use(EDGE, { vary: 0.02, snow: 0 });
    blade(b, [[0.115, 0.066, 0.015], [0.15, 0.097, 0.007], [0.165, 0.082, 0.002], [0.174, 0, 0]]);
  }));
  return b.build(0);
};
const pick = (): MeshData => {
  const b = new Builder(2852);
  shaft(b, -0.15, 0.38);
  socket(b, 0.29, 0.4, 0.03, false);
  b.move(0, 0.348, 0, () => {
    b.use(BRONZE, { vary: 0.03, snow: 0 }).tube([[0, 0, 0.0], [0, 0, 0.09], [0, -0.025, 0.17]], [0.034, 0.029, 0.018], 6);
    b.tube([[0, 0, 0.0], [0, 0, -0.07], [0, -0.012, -0.12]], [0.034, 0.028, 0.02], 6);
    b.use(EDGE, STILL).tube([[0, -0.0245, 0.169], [0, -0.062, 0.24]], [0.018, 0.001], 6);
    b.tube([[0, -0.0118, -0.119], [0, -0.034, -0.168]], [0.02, 0.001], 6);
  });
  return b.build(0);
};
const hoe = (): MeshData => {
  const b = new Builder(2853);
  shaft(b, -0.17, 0.44);
  socket(b, 0.375, 0.468, 0.028);
  // Une lame en cœur, rabattue vers celui qui travaille.
  b.move(0, 0.425, 0.012, () => b.pitch(1.9, () => {
    b.use(BRONZE, { vary: 0.03, snow: 0 });
    blade(b, [[0, 0.022, 0.018], [0.04, 0.034, 0.018], [0.075, 0.074, 0.013], [0.13, 0.076, 0.009]]);
    b.use(EDGE, STILL);
    blade(b, [[0.13, 0.076, 0.009], [0.168, 0.056, 0.003], [0.195, 0, 0]]);
  }));
  return b.build(0);
};
const hammer = (): MeshData => {
  const b = new Builder(2854);
  shaft(b, -0.12, 0.31);
  socket(b, 0.205, 0.33, 0.027, false);
  b.move(0, 0.272, 0, () => b.pitch(Math.PI / 2, () => {
    b.use(BRONZE, { vary: 0.02, snow: 0 }).lathe([[0.05, -0.085], [0.044, -0.03], [0.044, 0.03], [0.05, 0.085]], 9);
    b.use(EDGE, STILL);
    for (const s of [-1, 1]) b.lathe(s > 0 ? [[0.05, 0.08], [0.06, 0.086], [0.057, 0.112], [0, 0.117]] : [[0, -0.117], [0.057, -0.112], [0.06, -0.086], [0.05, -0.08]], 9);
    if (!far()) b.use(DEEP, STILL).lathe([[0.044, -0.012], [0.05, -0.009], [0.05, 0.009], [0.044, 0.012]], 9);
  }));
  return b.build(0);
};

/** Un haut panier tressé de deux osiers, plein de raisin et de blé. */
const basket = (): MeshData => {
  const b = new Builder(2855);
  const wall: Ring = [[0.056, -0.168], [0.074, -0.132], [0.08, -0.096], [0.086, -0.06]];
  if (far()) b.use(WICKER, STILL).lathe([[0, -0.168], wall[0], wall[2], wall[3]], 10);
  else {
    b.use('#8f5d2e', STILL).lathe([[0, -0.166], [0.054, -0.166], [0.079, -0.06]], 9);
    const at = over(wall, 0);
    for (let k = 1; k < wall.length; k++) round(12, (a, s) => patch(b.use((s + k) % 2 ? WICKER : k === 2 ? '#8a4f2c' : '#b9823c', { vary: 0.04, snow: 0 }), at, a, a + TAU / 12, wall[k - 1][1], wall[k][1]));
  }
  b.use('#8a4f2c', STILL).move(0, -0.066, 0, () => b.lathe([[0.084, 0], [0.094, 0.004], [0.093, 0.014], [0.082, 0.017]], 11));
  b.use(WICKER, STILL).tube([[-0.086, -0.06, 0], [-0.07, 0.0, 0], [-0.03, 0.03, 0], [0.03, 0.03, 0], [0.07, 0.0, 0], [0.086, -0.06, 0]], 0.0095, 5);
  b.use('#5f7f3a', STILL).move(0, -0.07, 0, () => b.lathe([[0.082, 0], [0, 0.016]], 9));
  for (const [x, y, z, c] of [[-0.03, 0, 0.034, 0], [0.008, 0.004, 0.05, 1], [-0.01, 0.022, 0.022, 0], [0.038, 0.002, 0.03, 0], [-0.05, 0, 0.002, 1], [0.018, 0.016, -0.012, 1]].slice(0, far() ? 3 : 6)) b.use(c ? '#7a4a9c' : '#5e3580', { vary: 0.05, snow: 0 }).move(x, -0.052 + y, z, () => b.ball(0.021, 0.021, 0.021, { detail: 0 }));
  for (const [x, z, r] of [[-0.03, -0.035, 0.42], [0.012, -0.045, 0.02], [0.045, -0.03, -0.42]] as const) b.move(x, -0.06, z, () => b.roll(r, () => { b.use('#efc75a', STILL); blade(b, [[0, 0.004, 0.004], [0.03, 0.013, 0.011], [0.075, 0.011, 0.01], [0.1, 0, 0]]); }));
  return b.build(0.2);
};

// ------------------------------------------------------- les armes

/** L'arc à double courbure, au repos ou bandé : de la poignée à la pointe, hauteur et profondeur. */
const LIMB: Record<'rest' | 'drawn', ReadonlyArray<readonly [number, number, number]>> = {
  rest: [[0, -0.004, 0.02], [0.05, 0.012, 0.019], [0.11, 0.034, 0.0215], [0.18, 0.022, 0.02], [0.245, -0.028, 0.016], [0.285, -0.056, 0.012], [0.318, -0.05, 0.009]],
  drawn: [[0, -0.004, 0.02], [0.05, 0.004, 0.019], [0.108, 0.008, 0.0215], [0.17, -0.024, 0.02], [0.22, -0.078, 0.016], [0.246, -0.114, 0.012], [0.278, -0.124, 0.009]],
};
function arc(b: Builder, state: 'rest' | 'drawn'): void {
  const limb = LIMB[state];
  for (const s of [-1, 1]) {
    const at = (k: number): Vec3 => [0, s * limb[k][0], limb[k][1]];
    const run = (ks: readonly number[], grow = 1): Builder => b.tube(ks.map(at), ks.map((k) => limb[k][2] * grow), 7);
    b.use('#a85a2c', STILL);
    run([1, 2, 3, 4]);
    b.use(INK, STILL);
    run([4, 5]);
    b.use(SHINE, STILL);
    run([5, 6], 1.15);
    // Les ligatures teintes.
    if (far()) continue;
    for (const k of [2, 4]) {
      const [p, q] = [at(k), at(k - 1)];
      const to: Vec3 = [0, p[1] + (q[1] - p[1]) * 0.35, p[2] + (q[2] - p[2]) * 0.35];
      b.use('#ffffff', { ...TEAM, snow: 0 }).tube([p, to], limb[k][2] * 1.2, 7);
    }
  }
  b.use(CREAM, STILL).tube([[0, -0.052, 0.012], [0, 0, -0.004], [0, 0.052, 0.012]], 0.0235, 7);
  const [y, z] = limb[5];
  b.use(LINEN, STILL);
  const cord: Vec3[] = state === 'rest' ? [[0, -y, z - 0.01], [0, y, z - 0.01]] : [[0, -y, z - 0.01], [0, 0, -0.2], [0, y, z - 0.01]];
  b.tube(cord, far() ? 0.006 : 0.0042, 3);
}
/** Une flèche le long de y, la pointe en haut : de l'encoche au bout du fer. */
function arrow(b: Builder, low: number, high: number, fat: number): void {
  b.use(WOOD, STILL).tube([[0, low, 0], [0, high - fat * 7, 0]], fat, 5);
  b.use(SHINE, STILL).move(0, high, 0, () => blade(b, [[-fat * 9, fat * 1.2, fat * 1.2], [-fat * 6.5, fat * 3.1, fat * 1.3], [0, 0, 0]]));
  if (!far()) b.use(BRONZE, STILL).tube([[0, high - fat * 10.5, 0], [0, high - fat * 7.5, 0]], [fat * 1.35, fat * 1.6], 5);
  fletch(b, low + fat, (high - low) * 0.25, fat * 3.6);
  if (!far()) b.use(CREAM, STILL).tube([[0, low + (high - low) * 0.3, 0], [0, low + (high - low) * 0.36, 0]], fat * 1.25, 5);
  b.use(BONE, STILL).tube([[0, low - fat * 0.6, 0], [0, low + fat * 1.6, 0]], fat * 1.3, 5);
}
const shot = (): MeshData => {
  const b = new Builder(2861);
  arc(b, 'rest');
  return b.build(0);
};
const drawn = (): MeshData => {
  const b = new Builder(2862);
  arc(b, 'drawn');
  b.within([1, 0, 0, 0.012, 0, 0, -1, 0.012, 0, 1, 0, 0], () => arrow(b, -0.2, 0.17, 0.0085));
  return b.build(0);
};
const dart = (): MeshData => {
  const b = new Builder(2863);
  arrow(b, -0.31, 0.31, 0.0135);
  return b.build(0);
};
/** Le grand étui du dos, sa courroie, ses flèches en éventail. */
const backHunter = (): MeshData => {
  const b = new Builder(2864);
  b.roll(0.6, () => {
    b.move(0, -0.2, 0, () => quiver(b, 0.27, 0.062));
    b.use('#ffffff', TEAM).move(0, -0.075, 0, () => b.lathe([[0.056, 0], [0.0615, 0.003], [0.064, 0.03], [0.058, 0.033]], 9));
    b.move(0, 0.04, 0, () => sheaf(b, far() ? [[-0.028, 0.008, 0.16, 0.16], [0.026, 0.01, 0.17, -0.14], [0, -0.02, 0.18, 0]] : [[-0.03, 0.01, 0.155, 0.2], [0.028, 0.014, 0.165, -0.18], [0, -0.026, 0.185, 0.02], [-0.012, 0.028, 0.15, 0.06], [0.016, -0.012, 0.175, -0.08]], 0.034));
  });
  return b.build(0.1);
};

/** Le glaive en feuille : le fil poli autour d'une âme plus sombre. */
const xiphos = (): MeshData => {
  const b = new Builder(2865);
  b.turn(Math.PI / 2, () => {
    b.use(EDGE, { vary: 0.02, snow: 0 });
    blade(b, [[0.045, 0.034, 0.012], [0.13, 0.027, 0.013], [0.27, 0.053, 0.013], [0.35, 0.052, 0.012], [0.48, 0, 0]]);
    b.use(BRONZE, STILL);
    blade(b, [[0.045, 0.017, 0.0165], [0.13, 0.012, 0.0185], [0.27, 0.022, 0.019], [0.34, 0.02, 0.017], [0.425, 0, 0.004]]);
    b.use(BRONZE, STILL).move(0, 0.044, 0, () => b.box(0.105, 0.028, 0.046, { bevel: 0.01, middle: true }));
    if (!far()) for (const s of [-1, 1]) b.use(SHINE, STILL).move(s * 0.058, 0.05, 0, () => b.ball(0.02, 0.02, 0.02, { detail: 0 }));
    b.use(BONE, STILL).tube([[0, -0.045, 0], [0, -0.004, 0], [0, 0.034, 0]], [0.017, 0.021, 0.017], 7);
    if (!far()) b.use(DARK, STILL).tube([[0, -0.012, 0], [0, 0.004, 0]], 0.0222, 7);
    b.use(SHINE, STILL).move(0, -0.062, 0, () => b.ball(0.036, 0.018, 0.028));
  });
  return b.build(0);
};
/** La lance courte : longue feuille de bronze, talon ferré, une houppe teinte au col. */
const dory = (): MeshData => {
  const b = new Builder(2866);
  b.use('#8f5431', STILL).tube([[0, -0.25, 0], [0, 0.44, 0]], 0.0155, 7);
  b.use('#ffffff', { ...TEAM, snow: 0 }).tube([[0, -0.05, 0], [0, 0.055, 0]], 0.0205, 7);
  b.turn(Math.PI / 2, () => {
    b.use(EDGE, { vary: 0.02, snow: 0 });
    blade(b, [[0.455, 0.016, 0.014], [0.5, 0.055, 0.015], [0.57, 0.046, 0.013], [0.71, 0, 0]]);
    b.use(BRONZE, STILL);
    blade(b, [[0.455, 0.013, 0.019], [0.56, 0.015, 0.0195], [0.665, 0, 0.004]]);
  });
  b.use(BRONZE, STILL).lathe([[0.019, 0.39], [0.024, 0.396], [0.018, 0.465]], 8);
  b.use(SHINE, STILL).lathe([[0, -0.335], [0.019, -0.25], [0.023, -0.24], [0.018, -0.23]], 6);
  b.use('#ffffff', { ...TEAM, snow: 0 });
  round(far() ? 3 : 7, (a) => b.turn(a, () => b.move(0, 0.398, 0.014, () => b.pitch(Math.PI - 0.42, () => blade(b, [[0, 0.012, 0.007], [0.06, 0.019, 0.008], [0.1, 0, 0]])))));
  return b.build(0);
};

/** Le grand bouclier : son rayon, celui de la calotte peinte, et le bombé. */
const SIZE = 0.262;
const BOWL = 0.216;
const hump = (r: number): number => 0.014 + 0.082 * Math.max(0, 1 - (r / BOWL) ** 2);
/** De la peinture sur la calotte, entre deux contours donnés par leur rayon à chaque angle ; l'angle part du haut, vers +x. */
function paint(b: Builder, n: number, from: number, to: number, inner: (a: number) => number, outer: (a: number) => number, steps = 1, lift = 0.004): void {
  const spot = (a: number, r: number): Vec3 => [Math.sin(a) * r, Math.cos(a) * r, hump(r) + lift];
  for (let k = 0; k < n; k++) {
    const [a0, a1] = [from + (k / n) * (to - from), from + ((k + 1) / n) * (to - from)];
    for (let s = 0; s < steps; s++) {
      const r = (a: number, v: number): number => inner(a) + (outer(a) - inner(a)) * v;
      const quad = [spot(a1, r(a1, s / steps)), spot(a1, r(a1, (s + 1) / steps)), spot(a0, r(a0, (s + 1) / steps)), spot(a0, r(a0, s / steps))];
      b.face(r(a0, s / steps) < 1e-4 ? quad.slice(0, 3) : quad);
    }
  }
}
const bowl = (b: Builder, sign: (b: Builder) => void): MeshData => {
  b.move(0, 0, 0.026, () => {
    b.pitch(Math.PI / 2, () => {
      b.use('#ffffff', { ...TEAM, snow: 0 }).lathe((far() ? [BOWL, 0.13, 0] : [BOWL, 0.18, 0.12, 0]).map((r): readonly [number, number] => [r, hump(r)]), 22);
      b.use(BRONZE, STILL).lathe(far() ? [[SIZE - 0.01, -0.014], [SIZE, 0.004], [BOWL, 0.018]] : [[SIZE - 0.012, -0.016], [SIZE, -0.008], [SIZE - 0.002, 0.012], [BOWL + 0.012, 0.014]], 22);
      if (!far()) b.use(SHINE, STILL).lathe([[BOWL + 0.014, 0.012], [BOWL + 0.007, 0.026], [BOWL - 0.006, 0.014]], 22);
      b.use(WOOD, STILL).lathe([[0, -0.01], [SIZE - 0.01, -0.012]], far() ? 10 : 14);
    });
    sign(b);
    b.use(SHINE, STILL);
    if (!far()) round(11, (a) => b.move(Math.sin(a) * 0.243, Math.cos(a) * 0.243, 0.011, () => b.pitch(Math.PI / 2, () => b.lathe([[0.013, 0], [0, 0.012]], 5))));
  });
  if (!far()) b.use(DARK, STILL).tube([[-0.07, 0, 0.018], [-0.035, 0, -0.012], [0.035, 0, -0.012], [0.07, 0, 0.018]], 0.013, 5);
  return b.build(0.15);
};
/** Un grand œil ouvert, cerné de noir, sous son sourcil. */
const eye = (): MeshData => bowl(new Builder(2871), (b) => {
  const [wide, high] = [0.176, 0.088];
  const almond = (grow: number) => (a: number): number => {
    const [s, c] = [Math.sin(a) ** 2, Math.abs(Math.cos(a))];
    const [w, h] = [wide + grow, high + grow];
    const q = (h * s) / (w * w);
    return q < 1e-3 ? h / c : (-c + Math.sqrt(c * c + 4 * q * h)) / (2 * q);
  };
  const n = far() ? 8 : 20;
  b.use(LINEN, STILL);
  paint(b, n, 0, TAU, () => 0.05, almond(0), far() ? 1 : 2);
  if (!far()) {
    b.use(INK, STILL);
    paint(b, n, 0, TAU, almond(-0.001), almond(0.014), 1, 0.005);
  }
  b.use(LINEN, STILL);
  paint(b, far() ? 5 : 9, -1.0, 1.0, (a) => 0.142 + 0.02 * (1 - Math.abs(a)), (a) => 0.16 + 0.03 * (1 - a * a * 0.9));
  // La prunelle est un umbo de bronze.
  b.pitch(Math.PI / 2, () => {
    b.use(BRONZE, STILL).lathe([[0.058, 0.084], [0.056, 0.098], [0.036, 0.106]], 14);
    b.use(INK, STILL).lathe([[0.036, 0.104], [0.03, 0.114], [0, 0.12]], 11);
  });
  b.use('#ffffff', STILL).move(0.012, 0.014, 0.116, () => b.ball(0.0095, 0.0095, 0.006, { detail: 0 }));
});
/** Un soleil de bronze qui se lève sur les vagues. */
const wave = (): MeshData => bowl(new Builder(2872), (b) => {
  const on = (x: number, y: number, lift: number): Vec3 => [x, y, hump(Math.hypot(x, y)) + lift];
  const n = far() ? 7 : 12;
  const sea = -0.062;
  b.use(LINEN, STILL);
  for (let k = 0; k < n; k++) {
    const half = Math.sqrt((BOWL - 0.004) ** 2 - sea * sea);
    const [x0, x1] = [-half + (k / n) * half * 2, -half + ((k + 1) / n) * half * 2];
    const low = (x: number): number => -Math.sqrt(Math.max(0, (BOWL - 0.004) ** 2 - x * x));
    const m = far() ? 2 : 3;
    const y = (x: number, v: number): number => low(x) + (sea - low(x)) * v;
    for (let j = 0; j < m; j++) b.face([on(x0, y(x0, j / m), 0.004), on(x1, y(x1, j / m), 0.004), on(x1, y(x1, (j + 1) / m), 0.004), on(x0, y(x0, (j + 1) / m), 0.004)]);
  }
  /** Un trait de pinceau qui suit un chemin, plus ou moins large. */
  const stroke = (path: ReadonlyArray<readonly [number, number, number]>, lift: number): void => {
    const side = path.map(([x, y, w], k) => {
      const [p, q] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const [nx, ny] = [(-(q[1] - p[1]) / l) * w, ((q[0] - p[0]) / l) * w];
      return [on(x + nx, y + ny, lift), on(x - nx, y - ny, lift)] as const;
    });
    for (let k = 1; k < path.length; k++) b.face([side[k - 1][1], side[k][1], side[k][0], side[k - 1][0]]);
  };
  // Trois rouleaux qui s'enroulent.
  const curl = [[-0.062, -0.078, 0.034], [-0.04, -0.036, 0.029], [-0.012, 0.002, 0.021], [0.022, 0.014, 0.0145], [0.046, -0.002, 0.0105], [0.044, -0.026, 0.008], [0.026, -0.032, 0.003]] as const;
  for (const [x, k] of [[-0.118, 0.92], [0.004, 1.12], [0.126, 0.92]]) stroke((far() ? curl.slice(0, 5) : curl).map(([u, v, w]) => [x + u * k, -0.066 + (v + 0.066) * k, w * k] as const), 0.005);
  if (!far()) {
    b.use('#ffffff', { ...TEAM, snow: 0 });
    for (const [y, half] of [[-0.1, 0.165], [-0.148, 0.125]]) stroke(Array.from({ length: 13 }, (_, k) => [-half + (k / 12) * half * 2, y + Math.sin(k * 1.57) * 0.007, k % 12 ? 0.0065 : 0.001] as const), 0.008);
  }
  // Le soleil et ses rayons.
  const [cx, cy] = [0, 0.092];
  b.use(EDGE, STILL);
  round(far() ? 6 : 9, (a) => {
    const ray = (t: number, r: number): Vec3 => on(cx + Math.sin(a + t) * r, cy + Math.cos(a + t) * r, 0.007);
    if (cy + Math.cos(a) * 0.1 < 0.045) return;
    b.face([ray(0.2, 0.05), ray(0, 0.105), ray(-0.2, 0.05)]);
  });
  b.move(cx, cy, hump(cy) - 0.002, () => b.pitch(-0.72, () => b.pitch(Math.PI / 2, () => b.use(SHINE, STILL).lathe([[0.05, 0], [0.046, 0.012], [0.026, 0.024], [0, 0.028]], 14))));
});

export const BRONZE_FOLK: Record<string, () => MeshData> = {
  'garb:settler0@2': exomis,
  'garb:settler1@2': peplos,
  'garb:hunter0@2': kaftan,
  'garb:hunter1@2': nebris,
  'garb:warrior0@2': cuirass,
  'garb:warrior1@2': linothorax,
  'hat:settler0@2': petasos,
  'hat:settler1@2': veil,
  'hat:hunter0@2': phrygian,
  'hat:hunter1@2': plumes,
  'hat:warrior0@2': crested,
  'hat:warrior1@2': lyre,
  'arm:settler@2': armSettler,
  'arm:hunter@2': armHunter,
  'arm:warrior@2': armWarrior,
  'leg:settler@2': legSettler,
  'leg:hunter@2': legHunter,
  'leg:warrior@2': legWarrior,
  'basket@2': basket,
  'axe@2': axe,
  'pick@2': pick,
  'hoe@2': hoe,
  'hammer@2': hammer,
  'shot@2': shot,
  'shot:drawn@2': drawn,
  'back:hunter@2': backHunter,
  'dart@2': dart,
  'blade0@2': xiphos,
  'blade1@2': dory,
  'shield0@2': eye,
  'shield1@2': wave,
  'back:warrior@2': cape,
};
