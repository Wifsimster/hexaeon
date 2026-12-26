import { AMBER, AQUA, BLUSH, CERAMIC, GOLD, HONEY } from '../epochs.ts';
import { ahead, blade, DOME, far, round, SKIN, strap, TEAM, type Ring } from '../folk.ts';
import { clamp, cross, dot, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Les gens des étoiles (6) : la céramique, le miel et les joints de lumière de leurs maisons, taillés en pétales et en
 * coquilles. Le colon est une fleur ronde, le guetteur une coquille pointue, le gardien une corolle large.
 * L'eau (`light`) éclaire et tranche ; l'ambre (`ember`) pousse et bat.
 */

type Paint = (b: Builder) => void;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const GLAZE = { vary: 0, snow: 0 } as const;
const clay: Paint = (b) => void b.use(CERAMIC, GLAZE);
const team: Paint = (b) => void b.use('#ffffff', TEAM);
/** La même teinte, à l'ombre : une doublure, un revers. */
const shade: Paint = (b) => void b.use('#d3c8c2', TEAM);
const blush: Paint = (b) => void b.use(BLUSH, GLAZE);
const celadon: Paint = (b) => void b.use('#b9d6cd', GLAZE);
const honey: Paint = (b) => void b.use(HONEY, GLAZE);
const gold: Paint = (b) => void b.use(GOLD, { ...GLAZE, glow: 1 });
const light: Paint = (b) => void b.use(AQUA, { ...GLAZE, glow: 3 });
const ember: Paint = (b) => void b.use(AMBER, { ...GLAZE, glow: 3 });
const crystal: Paint = (b) => void b.use('#93e8db', { ...GLAZE, vary: 0.09, glow: 3 });
/** Le cœur d'une lame : la lumière elle-même. */
const glow: Paint = (b) => void b.use('#cffff6', { ...GLAZE, glow: 2 });
const flame: Paint = (b) => void b.use('#dd9440', { ...GLAZE, glow: 2 });
const glint: Paint = (b) => void b.use('#ffffff', { ...GLAZE, glow: 2 });

// ------------------------------------------------------- les façons

/** Arrondit les facettes voisines et laisse les arêtes vives : la céramique est lisse. */
export function polish(m: MeshData): MeshData {
  const meet = new Map<string, number[]>();
  const nrm = (k: number): Vec3 => [m.nrm[k * 4] / 127, m.nrm[k * 4 + 1] / 127, m.nrm[k * 4 + 2] / 127];
  for (let k = 0; k < m.pos.length / 3; k++) {
    const key = [0, 1, 2].map((i) => Math.round(m.pos[k * 3 + i] * 8000)).join();
    meet.set(key, [...(meet.get(key) ?? []), k]);
  }
  const soft = Array.from(meet.values()).flatMap((ids) => ids.map((k) => {
    const near = ids.filter((j) => dot(nrm(j), nrm(k)) > 0.76);
    const sum = near.map(nrm).reduce((s, n): Vec3 => [s[0] + n[0], s[1] + n[1], s[2] + n[2]], [0, 0, 0]);
    return [k, unit(sum), near.reduce((s, j) => s + m.col[j * 4 + 3], 0) / near.length] as const;
  }));
  for (const [k, n, open] of soft) {
    n.forEach((v, i) => (m.nrm[k * 4 + i] = Math.round(v * 127)));
    m.col[k * 4 + 3] = Math.round(open);
  }
  return m;
}
/** Une pièce. On la soulève le temps de l'ombrer : le sol, à y = 0, noircirait ce qui pend sous l'articulation. */
export const piece = (seed: number, draw: Paint, ao = 0.35) => (): MeshData => {
  const made = (up: number, k: number): MeshData => {
    const b = new Builder(seed);
    b.move(0, up, 0, () => draw(b));
    return b.build(k);
  };
  const up = -made(0, 0).pos.reduce((low, y, k) => (k % 3 === 1 ? Math.min(low, y) : low), 0);
  const m = made(up, ao);
  for (let k = 1; k < m.pos.length; k += 3) m.pos[k] -= up;
  m.top -= up;
  return polish(m);
};

/** Une face, sans les coins confondus. */
function facet(b: Builder, corners: readonly Vec3[]): void {
  const pts = corners.filter((p, k) => Math.hypot(...sub(p, corners[(k + 1) % corners.length])) > 1e-5);
  if (pts.length > 2) b.face(pts);
}
/** Une peau tendue d'un seul côté : u vers sa gauche, v vers le haut, vue de l'extérieur. */
function sheet(b: Builder, at: (u: number, v: number) => Vec3, nu: number, nv: number): void {
  if (far()) [nu, nv] = [Math.ceil(nu * 0.55), Math.ceil(nv * 0.55)];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) facet(b, [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)]);
}
/** Un tour de potier qui, de loin, saute un point du profil sur deux. */
const wheel = (b: Builder, ring: Ring, around: number): Builder => b.lathe(far() && ring.length > 3 ? ring.filter((_, k) => k % 2 === 0 || k === ring.length - 1) : ring, around);

/** Une boule tournée, trois fois plus légère que celle de la boîte à outils : une main, un pied. */
const orb = (b: Builder, x: number, y: number, z: number, around = 10): Builder => {
  const n = far() ? 3 : 5;
  return b.size(x, y, z, () => b.lathe(Array.from({ length: n + 1 }, (_, k) => [k % n ? Math.sin((k / n) * Math.PI) : 0, -Math.cos((k / n) * Math.PI)] as const), around));
};

/** Un pas le long d'un pétale : à quelle distance de l'axe, à quelle hauteur, et sa demi-largeur. */
export type Row = readonly [r: number, y: number, w: number];
/** Une ligne douce qui passe par tous ces pas. */
const flow = (rows: readonly Row[]) => (v: number): Row => {
  const f = clamp(v, 0, 1) * (rows.length - 1);
  const k = Math.min(rows.length - 2, Math.floor(f));
  const t = f - k;
  const [p, q, r, s] = [-1, 0, 1, 2].map((d) => rows[clamp(k + d, 0, rows.length - 1)]);
  return [0, 1, 2].map((i) => q[i] + 0.5 * t * (r[i] - p[i] + t * (2 * p[i] - 5 * q[i] + 4 * r[i] - s[i] + t * (3 * (q[i] - r[i]) + s[i] - p[i])))) as unknown as Row;
};
interface Cut { thick?: number; nu?: number; nv?: number; tip?: Paint; from?: number; vein?: Paint; lone?: boolean }
/**
 * Un pétale bombé, planté autour de l'axe y à l'angle `turn`. `out` peint sa face extérieure, `under` l'autre ; `tip` prend
 * le relais à partir de `from`, `vein` trace une nervure sur le dos, et `lone` oublie la face que rien ne montre.
 */
export function petal(b: Builder, turn: number, rows: readonly Row[], out: Paint, under: Paint = out, { thick = 0.007, nu = 4, nv = 5, tip, from = 0.6, vein, lone }: Cut = {}): void {
  if (far()) [nu, nv] = [2, tip ? 3 : 2];
  const at = flow(rows);
  const side = rows[rows.length - 1][1] < rows[0][1] ? -1 : 1;
  const spot = (u: number, v: number): Vec3 => {
    const [r, y, w] = at(v);
    const a = turn + u * Math.min(1.35, Math.max(0, w) / Math.max(r, 0.03));
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const lift = (u: number, v: number, by: number): Vec3 => {
    const w = clamp(v, 0.04, 0.93);
    const n = unit(cross(sub(spot(u + 0.05, w), spot(u - 0.05, w)), sub(spot(u, w + 0.03), spot(u, w - 0.03))));
    const p = spot(u, v);
    return [p[0] + n[0] * by * side, p[1] + n[1] * by * side, p[2] + n[2] * by * side];
  };
  const thin = (u: number, v: number): number => thick * (1 - u * u) * (1 - v ** 4);
  for (const face of lone ? [1] : [1, -1]) {
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => { const [u, v] = [(x / nu) * 2 - 1, y / nv]; return lift(u, v, face * thin(u, v)); });
      (tip && (j + 0.5) / nv > from ? tip : face > 0 ? out : under)(b);
      facet(b, face * side > 0 ? quad : quad.reverse());
    }
  }
  if (!vein || far()) return;
  vein(b);
  b.tube([0.12, 0.38, 0.62, 0.84].map((v) => lift(0, v, thin(0, v) + 0.001)), [0.002, 0.0055, 0.005, 0.0015], 4);
}
/** Un pétale dressé seul le long de y, le dos vers +z : `[y, z, demi-largeur]`, à peine creusé. */
export const vane = (b: Builder, rows: readonly Row[], out: Paint, under?: Paint, cut?: Cut, hollow = 0.22): Builder =>
  b.move(0, 0, -hollow, () => petal(b, 0, rows.map(([y, z, w]): Row => [hollow + z, y, w]), out, under, cut));

/** Des points à l'angle `a` autour de l'axe y. */
const upon = (a: number, line: Ring): Vec3[] => line.map(([r, y]) => [Math.sin(a) * r, y, Math.cos(a) * r]);
/** Un joint de lumière, ou un filet d'or. De loin, il s'épaissit un peu. */
export const seam = (b: Builder, path: readonly Vec3[], paint: Paint = light, r = 0.0048): void => { paint(b); b.tube(path, far() ? r * 1.5 : r, 4); };
/** Un anneau serré autour d'un membre, entre deux points de son axe. */
const band = (b: Builder, from: Vec3, to: Vec3, r: number, paint: Paint): void => { paint(b); b.tube([from, to], r, 9); };
const hoop = (r: number, y: number, n: number): Vec3[] => Array.from({ length: n + 1 }, (_, k) => [Math.sin((k / n) * TAU) * r, y, Math.cos((k / n) * TAU) * r]);
/** Ce que `draw` dresse le long de y part vers l'avant, ou vers l'arrière. */
const forth = (b: Builder, draw: () => void): Builder => b.pitch(Math.PI / 2, draw);
const behind = (b: Builder, draw: () => void): Builder => b.pitch(-Math.PI / 2, draw);
/** Un cabochon de lumière serti d'or, bombé vers +y. */
export function jewel(b: Builder, r: number, paint: Paint = light, around = 14): void {
  gold(b);
  b.lathe(far() ? [[r * 1.34, 0.002], [r, 0.009]] : [[r * 1.34, -0.008], [r * 1.34, 0.004], [r * 1.02, 0.01]], around);
  paint(b);
  b.lathe(far() ? [[r * 1.05, 0.007], [0, 0.006 + r * 0.4]] : [[r * 1.02, 0.006], [r * 0.62, 0.006 + r * 0.3], [0, 0.006 + r * 0.4]], around);
}

// ------------------------------------------------------- les tenues

/** La combinaison ajustée, le cou, et l'anneau où se pose le col. */
function suit(b: Builder, paint: Paint, body: Ring): void {
  paint(b);
  wheel(b, [[0, body[0][1] - 0.03], ...body, [0, 0.255]], 16);
  b.use('#ffffff', SKIN).move(0, 0.225, 0, () => b.lathe([[0.055, 0], [0.05, 0.06], [0, 0.065]], 9));
}
const SLIM: Ring = [[0.085, -0.066], [0.12, -0.03], [0.122, 0.03], [0.117, 0.075], [0.124, 0.14], [0.112, 0.2], [0.07, 0.245]];
/** Une ceinture de miel, son filet d'or et son cabochon. */
function girdle(b: Builder, y: number, r: number, gem = 0.021): void {
  honey(b);
  b.move(0, y, 0, () => b.lathe(far() ? [[r + 0.005, 0], [r + 0.004, 0.028]] : [[r - 0.004, -0.002], [r + 0.006, 0.003], [r + 0.005, 0.025], [r - 0.005, 0.03]], 16));
  b.move(0, y + 0.014, r + 0.003, () => forth(b, () => jewel(b, gem, light, 12)));
}

/** Combinaison blanche, cinq pans et un col en corolle. */
const bloom = piece(1601, (b) => {
  suit(b, clay, SLIM);
  round(5, (a) => petal(b, a, [[0.119, 0.06, 0.05], [0.142, 0.012, 0.072], [0.168, -0.046, 0.07], [0.182, -0.1, 0]], team, shade, { nv: 4 }));
  girdle(b, 0.046, 0.123);
  if (!far()) for (const a of [-0.62, 0.62, Math.PI]) seam(b, upon(a, [[0.122, 0.078], [0.1265, 0.14], [0.118, 0.19]]));
  round(7, (a) => petal(b, a, [[0.066, 0.262, 0.032], [0.118, 0.254, 0.058], [0.164, 0.222, 0.062], [0.192, 0.166, 0]], team, shade, { nv: 4, lone: true }), Math.PI / 7, Math.PI / 7 + TAU);
  clay(b);
  b.lathe(far() ? [[0.092, 0.244], [0.09, 0.272]] : [[0.088, 0.244], [0.098, 0.256], [0.094, 0.272], [0.076, 0.274]], 14);
});
/** Une tunique en cloche teinte, l'empiècement et l'ourlet de céramique, une gousse en bandoulière. */
const pod = piece(1602, (b) => {
  suit(b, team, [[0.166, -0.07], [0.142, -0.01], [0.124, 0.065], [0.125, 0.14], [0.112, 0.2], [0.07, 0.245]]);
  round(9, (a) => petal(b, a, [[0.15, -0.026, 0.03], [0.166, -0.058, 0.05], [0.179, -0.094, 0]], clay, blush, { nv: 3, nu: 2, lone: true }));
  light(b);
  b.lathe([[0.154, -0.036], [0.158, -0.032], [0.1525, -0.022]], 16);
  // Le plastron, d'un seul pétale, et deux revers ouverts sur le cou.
  petal(b, 0, [[0.116, 0.2, 0.05], [0.133, 0.15, 0.062], [0.134, 0.09, 0.052], [0.137, 0.035, 0]], clay, clay, { nv: 4, vein: light, lone: true });
  for (const s of SIDES) petal(b, s * 0.92, [[0.068, 0.262, 0.05], [0.12, 0.255, 0.075], [0.166, 0.222, 0.066], [0.188, 0.17, 0]], clay, blush, { nv: 4, lone: true });
  petal(b, Math.PI, [[0.068, 0.262, 0.05], [0.122, 0.25, 0.085], [0.15, 0.2, 0.075], [0.15, 0.12, 0]], clay, blush, { nv: 4, vein: light, lone: true });
  gold(b);
  b.lathe([[0.084, 0.25], [0.092, 0.258], [0.084, 0.27]], 14);
  strap(b, 0.138, HONEY, -1);
  b.move(-0.156, 0.0, 0.035, () => b.turn(-1.2, () => {
    clay(b);
    b.ball(0.057, 0.052, 0.034);
    team(b);
    b.move(0, 0.012, 0.004, () => b.ball(0.0595, 0.043, 0.036, { shape: (n) => (n[1] < -0.1 ? 0.9 : 1) }));
    b.move(0, -0.006, 0.034, () => forth(b, () => jewel(b, 0.011, light, 8)));
  }));
});

/** Une écharpe raide : un tour de cou, et un pan qui part comme une dérive. */
function scarf(b: Builder, tails: ReadonlyArray<readonly [at: Vec3, turn: number, lean: number, long: number]>): void {
  team(b);
  b.move(0, 0.232, 0, () => b.pitch(0.12, () => b.tube(hoop(0.09, 0, far() ? 7 : 11), 0.036, 6)));
  for (const [at, turn, lean, long] of tails) {
    b.move(...at, () => b.turn(turn, () => b.pitch(lean, () => vane(b, [[0, 0, 0.022], [long * 0.35, 0.004, 0.034], [long * 0.78, 0, 0.05], [long, -0.004, 0.018]], team, shade, { nv: 3, nu: 2, thick: 0.01, tip: clay, from: 0.8 }))));
  }
}
/** Une longue veste-pétale, ouverte devant et fendue en quatre pans. */
function coat(b: Builder, out: Paint, lining: Paint, edge: Paint, tip: Paint): void {
  const front = 0.34;
  out(b);
  const side: Ring = [[0.121, 0.035], [0.122, 0.075], [0.129, 0.14], [0.121, 0.2], [0.075, 0.25]];
  const body = flow(side.map(([r, y]): Row => [r, y, 0]));
  sheet(b, (u, v) => { const [r, y] = body(v); const a = front + u * (TAU - front * 2); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, 14, 4);
  for (const a of [-0.86, 0.86, Math.PI - 0.72, Math.PI + 0.72]) petal(b, a, [[0.117, 0.06, 0.07], [0.134, 0.0, 0.09], [0.158, -0.08, 0.078], [0.178, -0.165, 0]], out, lining, { nv: 5, vein: edge, tip, from: 0.62 });
  for (const s of SIDES) seam(b, upon(s * front, side.slice(0, 4).map(([r, y]) => [r + 0.001, y])), edge, 0.006);
}
/** Le guetteur : veste blanche, écharpe au vent. */
const watcher = piece(1603, (b) => {
  suit(b, celadon, [[0.08, -0.06], [0.112, -0.03], [0.112, 0.03], [0.112, 0.14], [0.104, 0.2], [0.07, 0.245]]);
  coat(b, clay, shade, light, team);
  girdle(b, 0.044, 0.123, 0.017);
  scarf(b, [[[0.075, 0.225, -0.06], 2.25, 1.25, 0.24], [[0.04, 0.21, 0.108], 0.3, 2.95, 0.15]]);
}, 0.3);
/** Le même, veste teinte et mantelet d'écailles sur une épaule. */
const stalker = piece(1604, (b) => {
  suit(b, clay, [[0.08, -0.06], [0.112, -0.03], [0.112, 0.03], [0.112, 0.14], [0.104, 0.2], [0.07, 0.245]]);
  coat(b, team, blush, gold, clay);
  strap(b, 0.134, HONEY);
  if (!far()) b.move(0.1, 0.05, 0.085, () => b.turn(0.85, () => { for (const x of [-0.021, 0.021]) b.move(x, 0, 0, () => { clay(b); b.lathe([[0, -0.034], [0.017, -0.026], [0.018, 0.02]], 7); light(b); b.lathe([[0.0175, 0.02], [0.011, 0.034], [0, 0.038]], 7); }); }));
  for (const [r, y] of [[0.0, 0], [-0.03, 0.03]]) for (const a of [-0.55, 0.05, 0.65]) petal(b, Math.PI / 2 + a, [[0.08, 0.258 + y * 0.2, 0.04], [0.135 + r, 0.25 + y * 0.6, 0.056], [0.176 + r, 0.212 + y, 0.05], [0.196 + r, 0.158 + y, 0]], clay, blush, { nv: 3, lone: true });
  scarf(b, [[[-0.07, 0.225, -0.065], -2.25, 1.2, 0.24]]);
}, 0.3);

/** Une épaulière en corolle : une coupole, et des pétales qui s'ouvrent dessus. */
function corolla(b: Builder, n: number, dome: Paint, leaf: Paint, tip: Paint, gem: Paint): void {
  dome(b);
  b.lathe(far() ? [[0.092, -0.035], [0.07, 0.022], [0, 0.044]] : [[0.088, -0.04], [0.093, -0.03], [0.08, 0.004], [0.05, 0.032], [0, 0.044]], 13);
  round(n, (a) => petal(b, a, [[0.016, 0.052, 0.016], [0.058, 0.046, 0.05], [0.098, 0.012, 0.052], [0.122, -0.022, 0]], leaf, blush, { nv: 4, lone: true, tip: far() ? undefined : tip, from: 0.55 }));
  b.move(0, 0.058, 0, () => jewel(b, 0.016, gem, 9));
}
/** Le gardien : une cuirasse ronde comme un bourgeon, un cœur de lumière, deux corolles aux épaules. */
const guardian = (v: number): (() => MeshData) => piece(1607 + v, (b) => {
  b.size(1.1, 1, 0.98, () => {
    suit(b, team, [[0.176, -0.066], [0.146, 0.02], [0.142, 0.05], [0.13, 0.2], [0.08, 0.245]]);
    round(7, (a) => petal(b, a, [[0.146, 0.05, 0.034], [0.168, 0.008, 0.052], [0.184, -0.045, 0.045], [0.192, -0.088, 0]], v ? shade : clay, blush, { nv: 4, nu: 2, lone: true }), v ? 0 : Math.PI / 7, TAU + (v ? 0 : Math.PI / 7));
    clay(b);
    wheel(b, [[0.142, 0.036], [0.16, 0.06], [0.169, 0.11], [0.162, 0.165], [0.134, 0.214], [0.1, 0.238], [0.07, 0.25]], 16);
    gold(b);
    b.move(0, 0.03, 0, () => b.lathe(far() ? [[0.158, 0], [0.158, 0.024]] : [[0.146, 0], [0.158, 0.004], [0.159, 0.02], [0.15, 0.026]], 16));
    // Le col qui protège la nuque.
    v ? team(b) : clay(b);
    wheel(b, [[0.108, 0.226], [0.132, 0.25], [0.134, 0.27], [0.12, 0.27], [0.1, 0.245]], 14);
  });
  if (v) {
    // Un plastron teint, et le cœur en goutte.
    petal(b, 0, [[0.128, 0.216, 0.05], [0.166, 0.168, 0.095], [0.176, 0.11, 0.08], [0.166, 0.05, 0]], team, team, { nv: 4, lone: true });
    petal(b, Math.PI, [[0.128, 0.216, 0.05], [0.166, 0.168, 0.1], [0.176, 0.11, 0.09], [0.166, 0.05, 0]], team, team, { nv: 4, lone: true });
  }
  b.move(0, 0.132, v ? 0.176 : 0.165, () => forth(b, () => jewel(b, 0.036, v ? flame : light, 16)));
  if (!v && !far()) {
    for (const s of SIDES) seam(b, [[s * 0.151, 0.142, 0.158], [s * 0.164, 0.175, 0.142], [s * 0.151, 0.205, 0.118]]);
    seam(b, [[0, 0.09, 0.1665], [0, 0.066, 0.1615]]);
  }
  for (const s of SIDES) b.move(s * 0.172, 0.206, 0, () => b.roll(-s * 0.5, () => b.turn(v ? 0 : Math.PI / 5, () => corolla(b, 5, shade, v ? clay : team, team, v ? flame : light))));
}, 0.3);

/** Un bras de combinaison ; la main reste nue. */
const arm = (kind: 'settler' | 'hunter' | 'warrior') => piece(1613, (b) => {
  const [upper, lower] = kind === 'settler' ? [clay, clay] : kind === 'hunter' ? [celadon, clay] : [team, clay];
  upper(b);
  b.tube([[0, 0.012, 0], [0.008, -0.05, 0], [0.011, -0.1, 0.003]], [0.045, 0.045, 0.04], 9);
  if (kind === 'settler') {
    team(b);
    b.move(0, 0.008, 0, () => b.ball(0.051, 0.045, 0.051));
    band(b, [0.0095, -0.074, 0.0015], [0.0105, -0.086, 0.002], 0.0455, light);
    clay(b);
    b.tube([[0.011, -0.095, 0.003], [0.012, -0.135, 0.007]], [0.04, 0.039], 9);
    team(b);
    b.tube([[0.012, -0.116, 0.005], [0.012, -0.148, 0.008]], [0.041, 0.051], 9);
  } else if (kind === 'hunter') {
    b.move(0, 0.012, 0, () => b.ball(0.045));
    b.roll(0.12, () => petal(b, Math.PI / 2, [[0.01, 0.062, 0.03], [0.05, 0.036, 0.05], [0.058, -0.02, 0.036], [0.056, -0.075, 0]], team, team, { nv: 3, lone: true }));
    petal(b, -Math.PI / 2, [[0.01, 0.062, 0.03], [0.05, 0.036, 0.05], [0.05, -0.02, 0.036], [0.04, -0.075, 0]], team, team, { nv: 3, lone: true });
    lower(b);
    b.tube([[0.011, -0.084, 0.003], [0.012, -0.148, 0.008]], [0.047, 0.041], 9);
    band(b, [0.011, -0.088, 0.003], [0.0112, -0.098, 0.0035], 0.0495, light);
  } else {
    lower(b);
    b.tube([[0.01, -0.076, 0.002], [0.011, -0.108, 0.004], [0.012, -0.15, 0.008]], [0.05, 0.056, 0.045], 9);
    band(b, [0.0095, -0.066, 0.0015], [0.0104, -0.078, 0.003], 0.0505, light);
    gold(b);
    b.tube([[0.012, -0.142, 0.0075], [0.012, -0.153, 0.0085]], [0.049, 0.048], 9);
  }
  b.use('#ffffff', SKIN).move(0.012, -0.172, 0.011, () => orb(b, 0.039, 0.042, 0.041));
  if (!far()) b.move(0.0, -0.163, 0.045, () => b.ball(0.014, 0.018, 0.014, { detail: 0 }));
}, 0.2);
/** Une jambe, sa botte de céramique, et la semelle qui luit. */
const leg = (kind: 'settler' | 'hunter' | 'warrior') => piece(1615, (b) => {
  (kind === 'warrior' ? shade : celadon)(b);
  b.tube([[0, 0.03, 0], [0, -0.09, 0], [0, -0.15, 0]], kind === 'warrior' ? [0.062, 0.056, 0.05] : [0.06, 0.051, 0.045], 9);
  clay(b);
  if (kind === 'settler') {
    b.tube([[0, -0.15, 0], [0, -0.215, 0.002]], [0.053, 0.053], 9);
    team(b);
    b.move(0, -0.166, 0, () => b.lathe(far() ? [[0.054, 0], [0.066, 0.032]] : [[0.052, -0.002], [0.056, 0.004], [0.067, 0.03], [0.06, 0.034], [0.045, 0.02]], 10));
  } else {
    const top = kind === 'hunter' ? -0.115 : -0.12;
    const wide = kind === 'hunter' ? 0.054 : 0.061;
    b.tube([[0, top, 0], [0, -0.17, 0], [0, -0.215, 0.002]], [wide, wide * 0.96, 0.053], 9);
    petal(b, 0, [[wide - 0.004, -0.19, 0.014], [wide + 0.004, -0.14, 0.036], [wide + 0.012, -0.095, 0.034], [wide + 0.012, -0.05, 0]], kind === 'hunter' ? team : clay, blush, { nv: 3, vein: kind === 'hunter' ? undefined : light });
    band(b, [0, top - 0.004, 0], [0, top + 0.007, 0], wide + 0.002, kind === 'hunter' ? light : gold);
  }
  clay(b);
  b.move(0, -0.214, 0.02, () => orb(b, 0.057, 0.036, 0.082, 11));
  light(b);
  b.move(0, -0.252, 0.02, () => b.size(1, 1, 1.4, () => b.lathe([[0.05, 0], [0.0605, 0.004], [0.0605, 0.013], [0.054, 0.018]], 11)));
}, 0.2);

// ------------------------------------------------------- les coiffes

/** Le bord d'une calotte ou d'un casque, un peu relevé sur le front. */
const crown = (b: Builder, draw: () => void, size = 0.955): Builder => b.move(0, 0.272, -0.014, () => b.pitch(-0.2, () => b.size(size, 1, size, draw)));
const dome = (b: Builder, paint: Paint): void => { paint(b); wheel(b, DOME, 16); };
/** Un béguin au plus près du crâne, sous une bulle ou une capuche. */
const coif = (b: Builder, paint: Paint, edge: Paint): Builder => b.move(0, 0.205, 0.002, () => b.pitch(-0.22, () => b.size(1, 1, 0.945, () => {
  const n = far() ? 3 : 5;
  // De loin, ses pans plus larges couperaient dans le crâne.
  const k0 = far() ? 1.07 : 1;
  paint(b);
  b.lathe(Array.from({ length: n + 1 }, (_, k) => { const a = 0.3 + (k / n) * (Math.PI / 2 - 0.3); return [k === n ? 0 : Math.cos(a) * 0.236 * k0, Math.sin(a) * 0.218 * k0] as const; }), 14);
  edge(b);
  b.lathe(far() ? [[0.246, 0.052], [0.244, 0.08]] : [[0.226, 0.054], [0.233, 0.056], [0.231, 0.076], [0.222, 0.08]], 14);
})));

/** Une fleur de céramique posée à plat, large comme un chapeau de paille. */
const lotus = piece(1631, (b) => crown(b, () => {
  dome(b, team);
  round(7, (a) => petal(b, a, [[0.19, 0.09, 0.075], [0.262, 0.024, 0.115], [0.318, -0.004, 0.1], [0.366, 0.012, 0]], team, shade));
  round(7, (a) => petal(b, a, [[0.045, 0.218, 0.022], [0.15, 0.2, 0.056], [0.258, 0.11, 0.078], [0.338, 0.07, 0]], clay, blush, { nv: 6, thick: 0.01, vein: light, lone: true }), Math.PI / 7, Math.PI / 7 + TAU);
  gold(b);
  b.move(0, 0.216, 0, () => b.lathe([[0.058, -0.008], [0.056, 0.012], [0.036, 0.02]], 12));
  ember(b);
  b.move(0, 0.238, 0, () => b.ball(0.036, 0.034, 0.036));
}));

/** Autour de la tête, l'axe vers l'arrière : un anneau s'ouvre sur la figure, son haut un peu avancé. */
const about = (b: Builder, tilt: number, draw: () => void): Builder => b.move(0, 0.205, -0.004, () => b.pitch(-Math.PI / 2 + tilt, draw));
/** Une goutte de rosée tenue par son calice : une bulle pâle, ouverte à demi. */
const dew = piece(1632, (b) => {
  coif(b, team, clay);
  about(b, 0.16, () => {
    const R = 0.282;
    const n = far() ? 5 : 9;
    const skin = (f: number, lift = 0): readonly [number, number] => [Math.max(0, Math.sin(f) * (R + lift)), -Math.cos(f) * (R + lift)];
    b.use('#cdeee8', { ...GLAZE, glow: 1 }).lathe(Array.from({ length: n + 1 }, (_, k) => skin(1.22 + (k / n) * (Math.PI - 1.22))), 20);
    celadon(b);
    b.lathe([[0.205, -0.035], [0.264, -0.092]], 18);
    clay(b);
    b.lathe(far() ? [[0.256, -0.102], [0.285, -0.104], [0.277, -0.076]] : [[0.255, -0.092], [0.26, -0.112], [0.277, -0.114], [0.287, -0.1], [0.279, -0.082]], 20);
    light(b);
    b.lathe(far() ? [[0.284, -0.086], [0.28, -0.062]] : [[0.277, -0.086], [0.288, -0.08], [0.287, -0.07], [0.277, -0.06]], 20);
    round(5, (a) => petal(b, a, ([[2.98, 0.03], [2.55, 0.105], [2.05, 0.128], [1.62, 0.106], [1.33, 0]] as const).map(([f, w]): Row => [...skin(f, far() ? 0.02 : 0.007), w]), team, shade, { nv: 5, vein: gold, lone: true }));
    // Un reflet, pour que l'on voie du verre.
    if (!far()) for (const [a, w] of [[-0.62, 0.019], [-0.4, 0.008]]) petal(b, a, ([[1.42, 0.3], [1.52, 1], [1.72, 1], [1.84, 0.2]] as const).map(([f, k]): Row => [...skin(f, 0.003), w * k]), glint, glint, { nv: 3, nu: 2, thick: 0.002, lone: true });
    honey(b);
    b.tube([[0, R - 0.004, 0], [0, R + 0.03, 0.006], [0, R + 0.052, 0.03]], [0.026, 0.015, 0.017], 7);
  });
});

/** Une spire : un ruban qui monte en tournant, chaque tour assis sur le précédent, la pointe couchée vers l'arrière. */
function spire(b: Builder, wide: number, high: number): void {
  const turns = 4.2;
  const shrink = 0.6;
  const [n, cuts, paints] = far() ? [7, [0, 0.5, 1], [clay, team]] as const : [15, [0, 0.13, 0.5, 1], [light, clay, team]] as const;
  const at = (w: number, t: number): Vec3 => {
    const k = shrink ** Math.min(turns, Math.max(0, w + t));
    // Elle naît dans la nuque, cachée sous la capuche, et prend son ampleur en un demi-tour.
    const [r, y] = [wide * k * (1 + 0.2 * Math.sin(Math.PI * t ** 0.7)) * (0.6 + 0.4 * clamp(w * 2.4, 0, 1)), (high * (1 - k)) / (1 - shrink ** turns)];
    return [-Math.sin(w * TAU) * r, y, -Math.cos(w * TAU) * r - y * y * 0.9];
  };
  const steps = Math.round(n * turns);
  for (let i = 0; i < steps; i++) paints.forEach((paint, j) => {
    const [p, q] = [(i / steps) * turns, ((i + 1) / steps) * turns];
    paint(b);
    facet(b, [at(p, cuts[j]), at(q, cuts[j]), at(q, cuts[j + 1]), at(p, cuts[j + 1])]);
  });
  clay(b);
  b.move(0, high + 0.004, -high * high * 0.9, () => b.ball(0.032, 0.036, 0.032));
}
/** Une capuche tournée en coquille : la lèvre ouverte sur la figure, la spire dressée. */
const whelk = piece(1636, (b) => {
  coif(b, shade, gold);
  about(b, 0.14, () => {
    team(b);
    wheel(b, [[0.25, -0.1], [0.264, -0.05], [0.268, 0.03], [0.242, 0.125], [0.18, 0.205], [0.095, 0.25], [0, 0.262]], 18);
    blush(b);
    b.lathe([[0.205, -0.035], [0.243, -0.09], [0.263, -0.126]], 18);
    clay(b);
    b.lathe(far() ? [[0.262, -0.128], [0.281, -0.112], [0.258, -0.068]] : [[0.26, -0.126], [0.272, -0.132], [0.282, -0.12], [0.276, -0.094], [0.26, -0.068]], 18);
    light(b);
    b.lathe(far() ? [[0.272, -0.074], [0.27, -0.05]] : [[0.258, -0.074], [0.273, -0.068], [0.275, -0.056], [0.262, -0.046]], 18);
  });
  b.move(0, 0.335, -0.1, () => b.pitch(-0.28, () => spire(b, 0.18, 0.34)));
});

/** Une calotte en goutte, un diadème, et deux longues antennes couchées par le vent. */
const antennae = piece(1637, (b) => {
  crown(b, () => {
    const hull = flow(DOME.map(([r, y]): Row => [r, y, 0]));
    team(b);
    const skin = (u: number, v: number): Vec3 => {
      const [r, y] = hull(v);
      const a = u * TAU;
      const back = Math.max(0, -Math.cos(a)) ** 4;
      return [Math.sin(a) * r, y + back * 0.03 * (1 - v), Math.cos(a) * r * (1 + back * 0.46 * (1 - v * 0.7))];
    };
    sheet(b, skin, 20, 6);
    if (!far()) for (const a of [0, 0.72, -0.72]) seam(b, [0.3, 0.46, 0.62, 0.76].map((v) => { const p = skin(a / TAU, v); return [p[0] * 1.01, p[1] + 0.002, p[2] * 1.01] as Vec3; }), light, 0.0055);
    clay(b);
    b.lathe([[0.246, -0.014], [0.266, -0.008], [0.268, 0.022], [0.252, 0.032]], 18);
    for (const [a, high, w] of [[-0.72, 0.075, 0.05], [0.72, 0.075, 0.05], [0, 0.125, 0.062]]) petal(b, a, [[0.262, -0.012, w * 0.8], [0.27, high * 0.4, w], [0.262, high, 0]], clay, blush, { nv: 3 });
    b.move(0, 0.038, 0.276, () => forth(b, () => b.size(0.8, 1, 1.25, () => jewel(b, 0.021, light, 10))));
    // Trois nervures courent du diadème à la pointe.
    for (const [a, w] of [[Math.PI, 0.036], [Math.PI - 0.62, 0.02], [Math.PI + 0.62, 0.02]]) petal(b, a, [0.02, 0.18, 0.36, 0.54, 0.7].map((v, k): Row => { const p = skin(a / TAU, v); return [Math.hypot(p[0], p[2]) + 0.004, p[1] + 0.003, [0.5, 1, 0.9, 0.7, 0][k] * w]; }), clay, clay, { nv: 5, nu: 2, thick: 0.008, lone: true, vein: w > 0.03 ? light : undefined });
  });
  for (const s of SIDES) {
    b.move(s * 0.252, 0.246, -0.03, () => b.roll(-s * Math.PI / 2, () => {
      clay(b);
      b.lathe([[0.05, -0.02], [0.054, 0.006], [0.036, 0.022]], 12);
      b.move(0, 0.014, 0, () => jewel(b, 0.026, light, 12));
    }));
    clay(b);
    b.tube([[s * 0.262, 0.27, -0.035], [s * 0.285, 0.37, -0.06], [s * 0.275, 0.46, -0.11]], [0.016, 0.0105, 0.0095], 6);
    b.move(s * 0.275, 0.45, -0.104, () => b.roll(s * 0.12, () => b.pitch(-0.62, () => b.turn(s * 0.5, () => vane(b, [[0, 0, 0.01], [0.06, 0, 0.032], [0.13, -0.008, 0.028], [0.2, -0.024, 0]], team, clay, { nv: 4, nu: 2, thick: 0.01 })))));
  }
});

/** Les joues d'un casque : deux pétales qui tombent sur les tempes. */
const lappets = (b: Builder): void => { for (const s of SIDES) petal(b, s * 1.36, [[0.246, 0.29, 0.036], [0.256, 0.225, 0.056], [0.248, 0.15, 0.05], [0.222, 0.075, 0]], clay, blush, { nv: 4, thick: 0.01, vein: light }); };
/** Un casque rond, couronné de pétales dressés comme une tulipe. */
const tulip = piece(1641, (b) => {
  crown(b, () => {
    dome(b, team);
    gold(b);
    b.lathe([[0.25, -0.012], [0.268, -0.006], [0.268, 0.02], [0.254, 0.028]], 18);
    round(5, (a) => petal(b, a, [[0.254, 0.02, 0.05], [0.292, 0.075, 0.066], [0.312, 0.135, 0.052], [0.302, 0.205, 0]], team, shade, { nv: 3, nu: 2, thick: 0.01 }), Math.PI / 5, Math.PI / 5 + TAU);
    round(5, (a) => petal(b, a, [[0.25, 0.02, 0.06], [0.28, 0.085, 0.106], [0.292, 0.17, 0.096], [0.258, 0.275, 0]], clay, clay, { nv: 4, thick: 0.01, vein: light }));
    gold(b);
    b.move(0, 0.2, 0, () => b.lathe([[0.056, -0.006], [0.04, 0.02]], 10));
    // Le pistil, taillé comme leurs cristaux.
    crystal(b);
    b.move(0, 0.21, 0, () => b.lathe([[0.024, 0], [0.041, 0.042], [0, 0.135]], 5, { smooth: false }));
  }, 0.965);
  lappets(b);
});
/** Un casque teint à nervure blanche, et derrière la tête l'arche de leurs toits. */
const arch = piece(1642, (b) => {
  crown(b, () => {
    dome(b, team);
    clay(b);
    b.lathe([[0.25, -0.014], [0.27, -0.008], [0.27, 0.03], [0.253, 0.04]], 18);
    light(b);
    b.lathe([[0.254, 0.038], [0.26, 0.044], [0.25, 0.05]], 18);
    // La nervure passe sur le sommet, du front à la nuque ; le casque a presque la forme d'un galet.
    clay(b);
    sheet(b, (u, v) => {
      const a = 0.08 + v * (Math.PI - 0.16);
      const [x, y, z] = [(u * 2 - 1) * (0.034 + 0.024 * Math.cos(a) ** 2), Math.sin(a) * 0.205, Math.cos(a) * 0.254];
      const k = ((Math.hypot(x, z) / 0.254) ** 2.4 + (y / 0.205) ** 2.4) ** (-1 / 2.4) + 0.012 + 0.028 * (1 - (u * 2 - 1) ** 2);
      return [x, y * k, z * k];
    }, 4, 14);
    b.move(0, 0.05, 0.264, () => b.pitch(-0.2, () => forth(b, () => jewel(b, 0.024, light, 12))));
  });
  b.move(0, 0.26, -0.15, () => b.pitch(-0.14, () => {
    const n = far() ? 9 : 11;
    /** Un coin de l'arche : l'avancée, dedans ou dehors, devant ou derrière. */
    const at = (f: number, out: number, z: number): Vec3 => {
      const a = -0.42 + (f / n) * (Math.PI + 0.84);
      const full = Math.sin(clamp(f / n, 0, 1) * Math.PI) ** 0.6;
      const r = 0.318 + out * (0.01 + 0.02 * full);
      return [Math.cos(a) * r, Math.sin(a) * r, z * (0.014 + 0.03 * full)];
    };
    for (let k = 0; k < n; k++) {
      const [p, q] = [k, k + 1];
      (k % 2 ? clay : team)(b);
      facet(b, [at(p, 1, 1), at(q, 1, 1), at(q, 1, -1), at(p, 1, -1)].reverse());
      facet(b, [at(p, -1, 1), at(p, 1, 1), at(q, 1, 1), at(q, -1, 1)]);
      facet(b, [at(p, -1, -1), at(q, -1, -1), at(q, 1, -1), at(p, 1, -1)]);
      light(b);
      facet(b, [at(p, -1, 1), at(q, -1, 1), at(q, -1, -1), at(p, -1, -1)]);
    }
  }));
  for (const s of SIDES) { gold(b); b.tube([[s * 0.236, 0.27, -0.06], [s * 0.285, 0.235, -0.12], [s * 0.303, 0.19, -0.143]], [0.018, 0.015, 0.019], 6); }
  lappets(b);
});

// ------------------------------------------------------- les outils, tenus à l'origine : le manche le long de y, le coup vers +z

/** Un manche blanc effilé, sa poignée de miel, et une goutte de lumière au talon. */
function shaft(b: Builder, low: number, high: number, r = 0.0165): void {
  clay(b);
  b.tube([[0, low, 0], [0, low + (high - low) * 0.42, 0], [0, high, 0]], [r * 0.72, r * 1.12, r * 0.86], 8);
  honey(b);
  b.lathe(far() ? [[r * 1.35, -0.055], [r * 1.35, 0.055]] : [[r, -0.062], [r * 1.36, -0.055], [r * 1.42, 0], [r * 1.36, 0.055], [r, 0.062]], 8);
  if (far()) return;
  light(b);
  b.move(0, low, 0, () => b.ball(r * 0.95, r * 1.2, r * 0.95, { detail: 0 }));
}
/** Une bague d'or autour du manche. */
const ringed = (b: Builder, y: number, r: number): void => { gold(b); b.move(0, y, 0, () => b.lathe(far() ? [[r, -0.008], [r, 0.008]] : [[r * 0.8, -0.01], [r, -0.006], [r, 0.006], [r * 0.8, 0.01]], 8)); };

const axe = piece(1651, (b) => {
  shaft(b, -0.15, 0.37);
  b.move(0, 0.3, 0, () => ahead(b, () => {
    clay(b);
    blade(b, [[-0.082, 0.02, 0.01], [-0.05, 0.034, 0.026], [0.02, 0.036, 0.03], [0.07, 0.056, 0.022], [0.098, 0.074, 0.012]]);
    crystal(b);
    blade(b, [[0.08, 0.054, 0.01], [0.1, 0.08, 0.0125], [0.148, 0.108, 0.007]]);
    glow(b);
    blade(b, [[0.148, 0.108, 0.007], [0.176, 0.068, 0.003], [0.186, 0, 0]]);
  }));
  ringed(b, 0.252, 0.024);
  ringed(b, 0.348, 0.022);
}, 0);
const pick = piece(1652, (b) => {
  shaft(b, -0.15, 0.36);
  for (const [z, drop] of [[1, 1], [-1, 0.7]]) {
    clay(b);
    b.tube([[0, 0.352, 0], [0, 0.358, z * 0.07 * drop], [0, 0.334, z * 0.15 * drop]], [0.034, 0.029, 0.021], 7);
    crystal(b);
    b.tube([[0, 0.338, z * 0.142 * drop], [0, 0.306, z * 0.2 * drop]], [0.024, 0.016], 5);
    glow(b);
    b.tube([[0, 0.306, z * 0.2 * drop], [0, 0.258, z * 0.25 * drop]], [0.016, 0.001], 5);
  }
  honey(b);
  b.move(0, 0.352, 0, () => b.ball(0.044, 0.036, 0.04));
  ringed(b, 0.305, 0.024);
}, 0);
const hoe = piece(1653, (b) => {
  shaft(b, -0.17, 0.42, 0.016);
  clay(b);
  b.tube([[0, 0.41, 0], [0, 0.452, 0.012], [0, 0.462, 0.05]], [0.0145, 0.016, 0.02], 7);
  b.move(0, 0.455, 0.035, () => b.pitch(1.98, () => {
    clay(b);
    blade(b, [[-0.01, 0.022, 0.018], [0.03, 0.05, 0.02], [0.075, 0.07, 0.014]]);
    crystal(b);
    blade(b, [[0.06, 0.05, 0.01], [0.078, 0.071, 0.0135], [0.142, 0.076, 0.006]]);
    glow(b);
    blade(b, [[0.142, 0.076, 0.006], [0.168, 0.05, 0.003], [0.182, 0, 0]]);
  }));
  ringed(b, 0.4, 0.022);
}, 0);
const hammer = piece(1654, (b) => {
  shaft(b, -0.12, 0.3);
  b.move(0, 0.27, 0, () => forth(b, () => {
    clay(b);
    b.lathe(far() ? [[0.056, -0.1], [0.056, 0.1]] : [[0.05, -0.1], [0.06, -0.088], [0.05, -0.03], [0.05, 0.03], [0.06, 0.088], [0.05, 0.1]], 11);
    team(b);
    b.lathe(far() ? [[0.062, -0.026], [0.062, 0.026]] : [[0.049, -0.028], [0.06, -0.022], [0.06, 0.022], [0.049, 0.028]], 11);
    crystal(b);
    b.lathe(far() ? [[0.056, 0.098], [0, 0.116]] : [[0.051, 0.098], [0.042, 0.112], [0, 0.116]], 11);
    b.lathe(far() ? [[0, -0.116], [0.056, -0.098]] : [[0, -0.116], [0.042, -0.112], [0.051, -0.098]], 11);
  }));
  ringed(b, 0.2, 0.024);
}, 0);
/** Un petit globe de verger, qui flotte sous la paume. */
const basket = piece(1655, (b) => {
  clay(b);
  b.move(0, -0.042, 0, () => b.lathe(far() ? [[0.036, 0], [0, 0.012]] : [[0.022, -0.007], [0.036, 0], [0.03, 0.01]], 10));
  light(b);
  b.move(0, -0.051, 0, () => b.lathe([[0, -0.008], [0.026, 0.004]], 10));
  b.move(0, -0.158, 0, () => {
    clay(b);
    b.lathe(far() ? [[0, -0.076], [0.062, -0.046], [0.082, 0.002]] : [[0.026, -0.072], [0.056, -0.054], [0.077, -0.02], [0.081, 0.002]], 13);
    team(b);
    b.lathe(far() ? [[0.089, -0.006], [0.084, 0.022]] : [[0.08, -0.008], [0.09, 0.0], [0.088, 0.018], [0.07, 0.02]], 13);
    b.use('#5f9a45', GLAZE).lathe([[0.084, 0.012], [0, 0.022]], 9);
    round(6, (a, k) => b.use(['#d8344a', '#f0a53a', '#d8344a', '#8cc84b', '#d8344a', '#f0a53a'][k], GLAZE).move(k ? Math.sin(a) * 0.045 : 0, k ? 0.026 : 0.036, k ? Math.cos(a) * 0.045 : 0, () => (far() ? b.lathe([[0.026, -0.006], [0, 0.028]], 5) : b.ball(0.024, 0.024, 0.024, { detail: 0 }))));
    if (far()) return;
    light(b);
    b.lathe([[0, -0.086], [0.03, -0.075], [0.032, -0.066]], 9);
    // Trois arceaux, et la goutte où ils se rejoignent.
    for (const turn of [0.3, 1.35, 2.4]) seam(b, Array.from({ length: 6 }, (_, k) => { const f = (k / 5) * Math.PI; return [Math.sin(turn) * Math.cos(f) * 0.084, 0.012 + Math.sin(f) * 0.058, Math.cos(turn) * Math.cos(f) * 0.084] as Vec3; }), gold, 0.0042);
    ember(b);
    b.move(0, 0.072, 0, () => b.ball(0.012, 0.014, 0.012, { detail: 0 }));
  });
}, 0.2);

// ------------------------------------------------------- les armes

/** Un fusil fin comme une tige : un cristal au cœur, un bourgeon de lumière au bout. */
const rifle = piece(1661, (b) => {
  honey(b);
  b.tube([[0, 0.026, 0.006], [0, -0.012, -0.004], [0, -0.048, -0.02]], [0.013, 0.015, 0.012], 6);
  // La crosse, une feuille étroite.
  b.size(0.62, 1, 1, () => {
    clay(b);
    b.tube([[0, 0.036, 0.056], [0, 0.034, 0.0], [0, 0.02, -0.08], [0, 0.004, -0.145]], [0.019, 0.02, 0.019, 0.034], 8);
    team(b);
    b.tube([[0, 0.004, -0.142], [0, 0.003, -0.158], [0, 0.003, -0.159]], [0.0365, 0.034, 0], 8);
  });
  b.move(0, 0.036, 0, () => forth(b, () => {
    crystal(b);
    b.lathe([[0.01, 0.046], [0.03, 0.074], [0.031, 0.1], [0.009, 0.15]], 5, { smooth: false });
    clay(b);
    b.lathe(far() ? [[0.016, 0.146], [0.009, 0.35]] : [[0.012, 0.14], [0.0165, 0.15], [0.0125, 0.24], [0.009, 0.345]], 8);
    team(b);
    b.lathe(far() ? [[0.021, 0.16], [0.017, 0.21]] : [[0.015, 0.158], [0.021, 0.164], [0.018, 0.206], [0.013, 0.212]], 8);
    light(b);
    b.move(0, 0.355, 0, () => (far() ? b.lathe([[0.014, -0.02], [0, 0.024]], 5) : b.ball(0.013, 0.024, 0.013, { detail: 0 })));
    if (far()) return;
    gold(b);
    b.lathe([[0.012, 0.036], [0.022, 0.044], [0.018, 0.056]], 8);
    b.lathe([[0.01, 0.136], [0.0195, 0.142], [0.015, 0.152]], 8);
    for (const a of [Math.PI, Math.PI + TAU / 3, Math.PI - TAU / 3]) petal(b, a, [[0.008, 0.296, 0.006], [0.018, 0.326, 0.013], [0.023, 0.352, 0.01], [0.032, 0.38, 0]], clay, clay, { nv: 3, nu: 2, thick: 0.004 });
  }));
  // La lunette, sur un pied d'or.
  b.move(0, 0.084, 0.012, () => forth(b, () => {
    clay(b);
    b.lathe(far() ? [[0.011, -0.034], [0.016, 0.06]] : [[0, -0.036], [0.0105, -0.032], [0.0105, 0.04], [0.016, 0.062]], 7);
    light(b);
    b.lathe([[0.0155, 0.061], [0, 0.068]], 7);
  }));
  if (far()) return;
  gold(b);
  b.tube([[0, 0.046, 0.02], [0, 0.078, 0.02]], 0.006, 4);
}, 0.15);
/** Une aiguille de lumière, trois ailettes au talon. */
const needle = piece(1662, (b) => {
  crystal(b);
  b.lathe([[0.008, -0.2], [0.021, 0.02], [0.013, 0.2], [0, 0.4]], 5, { smooth: false });
  glint(b);
  b.lathe([[0.0135, 0.19], [0.0165, 0.215], [0, 0.42]], 5, { smooth: false });
  clay(b);
  b.lathe(far() ? [[0, -0.31], [0.02, -0.19], [0.012, -0.13]] : [[0, -0.31], [0.014, -0.27], [0.02, -0.19], [0.012, -0.13]], 6);
  team(b);
  for (let k = 0; k < 3; k++) {
    b.turn((k / 3) * TAU, () => {
      const fin: Vec3[] = [[0, -0.16, 0.012], [0, -0.3, 0.012], [0, -0.38, 0.075], [0, -0.26, 0.066]];
      b.face(fin).face([...fin].reverse());
    });
  }
}, 0);
/** Deux ailerons-capteurs, qui sortent d'une graine. */
const fins = piece(1663, (b) => {
  clay(b);
  b.move(0, 0.01, -0.028, () => b.ball(0.05, 0.085, 0.04));
  b.move(0, 0.01, -0.066, () => behind(b, () => jewel(b, 0.022, light, 10)));
  for (const s of SIDES) b.move(s * 0.03, 0.03, -0.04, () => b.roll(-s * 0.86, () => b.turn(s * 0.25, () => {
    vane(b, [[0, 0, 0.018], [0.09, -0.012, 0.045], [0.2, -0.02, 0.042], [0.32, -0.05, 0]], clay, clay, { nv: 5, tip: team, from: 0.35, thick: 0.009 });
    seam(b, [[0, 0.05, -0.016], [0, 0.13, -0.027], [0, 0.22, -0.034]], light, 0.0055);
    seam(b, [[0, 0.05, 0.006], [0, 0.13, -0.004], [0, 0.22, -0.014]], light, 0.0055);
  })));
}, 0.1);

/** Une lame de lumière en feuille, la garde ouverte comme un calice. */
const saber = piece(1665, (b) => b.turn(Math.PI / 2, () => {
  crystal(b);
  blade(b, [[0.045, 0.022, 0.01], [0.12, 0.036, 0.011], [0.29, 0.05, 0.01], [0.39, 0.04, 0.008], [0.51, 0, 0]]);
  // Le cœur de la lame, plus clair que son fil.
  glow(b);
  blade(b, [[0.05, 0.01, 0.017], [0.28, 0.02, 0.016], [0.45, 0, 0]]);
  clay(b);
  for (const s of SIDES) b.tube([[s * 0.004, 0.036, 0], [s * 0.045, 0.046, 0], [s * 0.078, 0.078, 0], [s * 0.088, 0.112, 0]], [0.022, 0.019, 0.013, 0.002], 7);
  b.move(0, 0.045, 0, () => b.ball(0.03, 0.028, 0.026));
  if (!far()) for (const s of SIDES) b.move(0, 0.045, s * 0.022, () => b.pitch(s * Math.PI / 2, () => jewel(b, 0.013, ember, 8)));
  team(b);
  b.tube([[0, -0.052, 0], [0, 0.03, 0]], [0.018, 0.0195], 8);
  gold(b);
  b.move(0, -0.062, 0, () => b.ball(0.026, 0.022, 0.026));
}), 0);
/** Un bourdon : trois griffes de céramique tiennent un cristal. */
const staff = piece(1666, (b) => {
  shaft(b, -0.2, 0.3, 0.0175);
  crystal(b);
  b.move(0, 0.3, 0, () => b.lathe([[0, 0], [0.045, 0.05], [0.062, 0.1], [0.044, 0.165], [0, 0.235]], 5, { smooth: false }));
  round(3, (a) => petal(b, a, [[0.012, 0.26, 0.014], [0.05, 0.3, 0.03], [0.082, 0.365, 0.026], [0.076, 0.44, 0]], clay, blush, { nv: 4, nu: 2, thick: 0.01 }));
  team(b);
  b.move(0, 0.262, 0, () => b.lathe([[0.02, -0.03], [0.034, -0.016], [0.038, 0.004], [0.022, 0.02]], 10));
  ringed(b, 0.226, 0.026);
}, 0);

/** Une coquille ouverte en éventail, sa perle de lumière à la charnière. */
const scallop = piece(1671, (b) => {
  const ribs = 9;
  const reach = 1.32;
  /** Un point de la valve : l'éventail de -1 à 1, puis de la charnière au bord. */
  const at = (u: number, v: number, lift = 0): Vec3 => {
    const a = u * reach;
    const crest = Math.cos(((u + 1) / 2) * ribs * TAU + Math.PI) * 0.5 + 0.5;
    const long = 0.385 * (1 - 0.26 * u * u) * (1 + 0.05 * crest);
    const r = 0.03 + (long - 0.03) * v;
    return [-Math.sin(a) * r, -0.165 + Math.cos(a) * r, 0.022 + Math.sin(Math.min(1, v * 1.05) * Math.PI) * 0.052 + crest * 0.013 * v + lift];
  };
  const [n, m] = far() ? [ribs, 2] : [ribs * 2, 4];
  b.move(0, 0, 0.012, () => {
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => at((x / n) * 2 - 1, y / m));
      (Math.floor(i / (n / ribs)) % 2 ? clay : team)(b);
      facet(b, [...quad].reverse());
    }
    // Dedans, la nacre, presque plate.
    blush(b);
    for (let i = 0; i < ribs; i++) facet(b, [[i, 0], [i + 1, 0], [i + 1, 1], [i, 1]].map(([x, y]) => { const p = at((x / ribs) * 2 - 1, y); return [p[0], p[1], p[2] - 0.012] as Vec3; }));
    gold(b);
    b.tube(Array.from({ length: n + 1 }, (_, i) => { const [x, y, z] = at((i / n) * 2 - 1, 1); return [x, y, z - 0.006] as Vec3; }), 0.0095, 4);
    if (!far()) for (const u of [-0.667, -0.222, 0.222, 0.667]) seam(b, [0.42, 0.6, 0.78, 0.94].map((v) => at(u, v, 0.002)), light, 0.0055);
    clay(b);
    if (!far()) for (const s of SIDES) b.move(s * 0.055, -0.152, 0.016, () => b.roll(s * -0.25, () => b.box(0.085, 0.058, 0.026, { bevel: 0.01, middle: true })));
    gold(b);
    b.move(0, -0.132, 0.046, () => forth(b, () => b.lathe(far() ? [[0.052, -0.02], [0.038, 0.01]] : [[0.05, -0.03], [0.05, 0.0], [0.038, 0.01]], 12)));
    light(b);
    b.move(0, -0.132, 0.062, () => b.ball(0.04, 0.04, 0.034));
  });
  if (!far()) { honey(b); b.tube([[-0.07, 0, 0.03], [-0.035, 0, -0.012], [0.035, 0, -0.012], [0.07, 0, 0.03]], 0.012, 5); }
}, 0.15);
/** Un bouclier rond : l'anneau de lumière flotte sur l'émail teint. */
const orbit = piece(1672, (b) => {
  b.move(0, 0, 0.03, () => {
    forth(b, () => {
      const bulge = (r: number): number => 0.058 * (1 - (r / 0.212) ** 2);
      team(b);
      b.lathe((far() ? [0.206, 0.08] : [0.206, 0.165, 0.08]).map((r) => [r, bulge(r)] as const), 20);
      clay(b);
      b.lathe(far() ? [[0.2, -0.02], [0.232, 0.0], [0.196, 0.02]] : [[0.2, -0.018], [0.224, -0.014], [0.232, 0.002], [0.222, 0.016], [0.196, 0.018]], 20);
      b.lathe(far() ? [[0.09, 0.044], [0.034, 0.081]] : [[0.092, 0.042], [0.088, 0.056], [0.06, 0.074], [0.034, 0.081]], 14);
      blush(b);
      b.lathe([[0, -0.012], [0.204, -0.016]], 12);
      light(b);
      b.lathe(far() ? [[0.154, 0.05], [0.126, 0.064]] : [[0.146, 0.04], [0.154, 0.051], [0.14, 0.064], [0.126, 0.053]], 20);
      b.move(0, 0.078, 0, () => jewel(b, 0.028, light, 12));
    });
    // Cinq attaches d'or portent l'anneau.
    if (!far()) round(5, (a) => b.roll(-a, () => { gold(b); b.move(0, 0.138, 0.042, () => b.box(0.02, 0.058, 0.026, { bevel: 0, middle: true })); }));
  });
  if (!far()) { honey(b); b.tube([[-0.07, 0, 0.018], [-0.035, 0, -0.012], [0.035, 0, -0.012], [0.07, 0, 0.018]], 0.013, 5); }
}, 0.15);
/** Deux ailes courtes, et un petit réacteur en bourgeon. */
const wings = piece(1673, (b) => {
  clay(b);
  b.move(0, -0.005, -0.04, () => b.ball(0.07, 0.09, 0.05));
  b.move(0, 0.012, -0.086, () => behind(b, () => jewel(b, 0.03, flame, 12)));
  honey(b);
  b.move(0, -0.13, -0.045, () => b.lathe([[0.036, 0], [0.046, 0.006], [0.042, 0.05], [0.03, 0.06]], 10));
  flame(b);
  b.move(0, -0.13, -0.045, () => b.lathe([[0, -0.03], [0.022, -0.008], [0.037, 0.002]], 10));
  for (const s of SIDES) b.move(s * 0.045, 0.02, -0.05, () => b.roll(-s * 1.02, () => b.turn(s * 0.2, () => {
    vane(b, [[0, 0, 0.026], [0.07, -0.012, 0.066], [0.16, -0.026, 0.074], [0.25, -0.06, 0]], clay, clay, { nv: 5, tip: team, from: 0.55, thick: 0.012 });
    seam(b, [[0, 0.04, -0.018], [0, 0.1, -0.03], [0, 0.17, -0.042]], light, 0.006);
  })));
}, 0.15);

export const STARS_FOLK: Record<string, () => MeshData> = {
  'garb:settler0@6': bloom,
  'garb:settler1@6': pod,
  'garb:hunter0@6': watcher,
  'garb:hunter1@6': stalker,
  'garb:warrior0@6': guardian(0),
  'garb:warrior1@6': guardian(1),
  'hat:settler0@6': lotus,
  'hat:settler1@6': dew,
  'hat:hunter0@6': whelk,
  'hat:hunter1@6': antennae,
  'hat:warrior0@6': tulip,
  'hat:warrior1@6': arch,
  'arm:settler@6': arm('settler'),
  'arm:hunter@6': arm('hunter'),
  'arm:warrior@6': arm('warrior'),
  'leg:settler@6': leg('settler'),
  'leg:hunter@6': leg('hunter'),
  'leg:warrior@6': leg('warrior'),
  'basket@6': basket,
  'axe@6': axe,
  'pick@6': pick,
  'hoe@6': hoe,
  'hammer@6': hammer,
  'shot@6': rifle,
  'back:hunter@6': fins,
  'dart@6': needle,
  'blade0@6': saber,
  'blade1@6': staff,
  'shield0@6': scallop,
  'shield1@6': orbit,
  'back:warrior@6': wings,
};
