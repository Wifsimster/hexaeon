import * as coast from '../ages/coast.ts';
import * as forest from '../ages/forest.ts';
import * as marsh from '../ages/marsh.ts';
import * as mountain from '../ages/mountain.ts';
import * as volcano from '../ages/volcano.ts';
import { CREAM, over, TAU, WHITE, type Spot } from '../buildings.ts';
import { agave, CHROME, disc, LAMP, loft, MINT, MUSTARD, oblong, plate, SEA, shell, SHELLAC, slopes, starburst, TEAK, TERRAZZO } from '../epochs.ts';
import { clamp, lerp, type Vec3 } from '../lib/engine/math.ts';
import { mix, type Builder } from '../lib/engine/mesh.ts';
import { joint } from '../rig.ts';
import { both, seq } from '../trade.ts';
import { afar, any, apron, banks, block, courses, derrick, few, fine, flagpole, jet, own, sagging, sheen, skin, sprig, staging, tiles, tread, wedge, type Dam, type Land, type Step } from './kit.ts';

/**
 * L'atome : une voûte de béton qui s'arc-boute contre le lac. Trois vannes de crête à gauche ; à droite trois conduites
 * forcées qui plongent vers les turbines, dont on voit tourner les rotors ; deux pylônes emportent le courant.
 */

/** Combien la voûte s'avance vers le lac, à cet endroit, et combien sa face aval s'élargit vers le pied. */
const bow = (x: number): number => { const q = clamp(x / 1.2, -1, 1); return 0.06 - 0.13 * (1 - q * q); };
/** Où courent les garde-corps, de part et d'autre de la voûte : le chemin reste droit entre eux. */
const RAIL = 0.3;
const batter = (y: number): number => 0.3 + 0.2 * clamp((0.32 - y) / 1.12, 0, 1) ** 1.3;
const DEEP = 0.32;
/** Les trois vannes : leurs milieux, leur demi-largeur, leur seuil, le haut de l'ouverture. */
const [GATES, HALF, SILL, HEAD] = [[-0.5, -0.27, -0.04], 0.085, 0.07, 0.385];
const PIERS = [-0.615, -0.385, -0.155, 0.075] as const;
const [LEFT, RIGHT] = [PIERS[0], PIERS[3]];
const [LIFT, REEL] = [0.27, 0.785];
/** Les conduites, et les turbines où elles arrivent. */
const PIPES = [0.24, 0.43, 0.62] as const;
const HALL = { x: 0.43, z: 0.49, w: 0.62, d: 0.21, sill: -0.27, eave: 0 } as const;
/** La tour de prise d'eau, les pieds dans le lac. */
const TOWER = { x: 0.52, z: -0.45 } as const;
const top = (step: Step): number => (step === 1 ? 0.06 : step === 2 ? 0.28 : 0.46);

const front = (x0: number, x1: number, y0: number, y1: number, lift = 0): Spot => (u, v) => { const [x, y] = [lerp(x0, x1, u), lerp(y0, y1, v)]; return [x, y, bow(x) + batter(y) + lift]; };
const rear = (x0: number, x1: number, y0: number, y1: number): Spot => (u, v) => { const [x, y] = [lerp(x1, x0, u), lerp(y0, y1, v)]; return [x, y, bow(x) - DEEP - 0.05 * clamp((0.3 - y) / 0.8, 0, 1)]; };
/** Le dessus : il suit la voûte, puis se resserre sur le chemin de la rive. */
const road = (x0: number, x1: number, a = 0.315, c = -0.315, lift = 0): Spot => (u, v) => {
  const x = lerp(x0, x1, u);
  const k = clamp((Math.abs(x) - 1.16) / 0.2, 0, 1);
  return [x, tread(x) + lift, bow(x) * (1 - k) + lerp(a, c, v) * lerp(1, 0.235 / 0.315, k)];
};

interface Kind {
  /** Le béton : deux tons de panneaux, et celui des piles et du couronnement. */
  conc: readonly [string, string];
  edge: string;
  /** Un morceau de la face aval, de `w` sur `h`. */
  face: (b: Builder, s: Spot, w: number, h: number) => void;
  /** Ce qui se dresse contre la face, une fois le barrage monté. */
  ribs?: (b: Builder) => void;
  deck: (b: Builder) => void;
  /** Le garde-corps, d'un côté ou de l'autre. */
  rail: (b: Builder, side: number) => void;
  metal: string;
  pipe: string;
  hoop: string;
  /** La halle : la couleur de ses murs, ce que l'on met sur sa façade, son toit. */
  hall: string;
  panes: (b: Builder) => void;
  roof: (b: Builder) => void;
  drum: readonly [string, string];
  blade: string;
  pylon: string;
  glass: string;
  tower: (b: Builder) => void;
  trim: (b: Builder) => void;
}

const poured = (b: Builder, color: string, snow = 0.4): void => void b.use(color, { vary: 0.012, snow });
const bright = (b: Builder, color: string): void => void b.use(color, { glow: sheen(color), vary: 0, snow: 0.2 });
/** Des panneaux de béton banché, et les trous des banches. */
const panels = (tones: readonly string[], wide = 0.2, high = 0.27) => (b: Builder, s: Spot, w: number, h: number): void => {
  const [nu, nv] = [Math.max(1, Math.round(w / wide)), Math.max(1, Math.round(h / high))];
  skin(b, s, nu, nv, (i, j) => poured(b, tones[(i + j) % tones.length], 0.3));
  fine(b, () => {
    b.use(mix(tones[0], '#5a5048', 0.35), { vary: 0, snow: 0 });
    for (let i = 0; i < nu; i++) for (let j = 1; j < nv; j++) for (const q of [0.22, 0.78]) { const p = over(s, (i + q) / nu, (j + 0.5) / nv, 0.002); b.face([[p[0] - 0.007, p[1] - 0.007, p[2]], [p[0] + 0.007, p[1] - 0.007, p[2]], [p[0] + 0.007, p[1] + 0.007, p[2]], [p[0] - 0.007, p[1] + 0.007, p[2]]]); }
  });
};
/** Un hublot : sa bague, sa vitre, allumée ou non. */
function eye(b: Builder, r: number, rim: () => void, pane: string, lit: boolean, n = few(9, 6)): void {
  rim();
  b.move(0, -r * 1.25, 0, () => (afar() ? void b.face(disc(r * 1.25, 0, n).map(([x, y]): Vec3 => [x, y, 0.01])) : plate(b, disc(r * 1.25, 0, n), 0.011)));
  b.use(pane, { glow: lit ? 2 : 1, vary: 0.02, snow: 0 }).move(0, -r, 0.0125, () => b.face(disc(r, 0, n).map(([x, y]): Vec3 => [x, y, 0])));
}
/** Un muret qui suit la voûte, à `off` de son axe. */
function ribbon(b: Builder, x0: number, x1: number, off: number, wide: number, y0: number, y1: number, paint: (k: number) => void, n = Math.max(2, Math.round((x1 - x0) / 0.17))): void {
  const at = (k: number, z: number, y: number): Vec3 => { const x = lerp(x0, x1, k / n); return [x, y, bow(x) + z]; };
  const [a, c] = [off - wide / 2, off + wide / 2];
  for (let k = 0; k < n; k++) {
    paint(k);
    b.face([at(k, c, y0), at(k + 1, c, y0), at(k + 1, c, y1), at(k, c, y1)]).face([at(k + 1, a, y0), at(k, a, y0), at(k, a, y1), at(k + 1, a, y1)]).face([at(k, c, y1), at(k + 1, c, y1), at(k + 1, a, y1), at(k, a, y1)]);
  }
  paint(0);
  b.face([at(0, a, y0), at(0, c, y0), at(0, c, y1), at(0, a, y1)]).face([at(n, c, y0), at(n, a, y0), at(n, a, y1), at(n, c, y1)]);
}
const arc = (x0: number, x1: number, off: number, y: number, n = few(12, 7)): Vec3[] => seq(n).map((f): Vec3 => { const x = lerp(x0, x1, f); return [x, y, bow(x) + off]; });
/** Un muret bas, une main courante dessus, un globe allumé de loin en loin. */
const parapet = (wall: string, bar: string, lamps = 5) => (b: Builder, side: number): void => {
  const off = side * RAIL;
  ribbon(b, -1.18, 1.18, off, 0.034, 0.48, 0.555, () => poured(b, wall, 0.8));
  bright(b, bar);
  b.tube(arc(-1.18, 1.18, off, 0.6), 0.008, 4);
  fine(b, () => { for (let k = 0; k < 15; k++) { const x = lerp(-1.18, 1.18, k / 14); b.tube([[x, 0.55, bow(x) + off], [x, 0.6, bow(x) + off]], 0.006, 3); } });
  for (let k = 0; k < lamps; k++) { const x = lerp(-1.12, 1.12, k / (lamps - 1)); if (side > 0 && x > LEFT - 0.05 && x < RIGHT + 0.05) continue; b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(x, 0.625, bow(x) + off, () => b.ball(0.024, 0.024, 0.024, { detail: 0 })); }
};
/** Une lisse et ses montants, sans muret. */
const balustrade = (post: () => void, bar: () => void, o: { every?: number; heights?: readonly number[]; h?: number; r?: number } = {}) => (b: Builder, side: number): void => {
  const { every = 0.21, heights = [0.5, 1], h = 0.13, r = 0.007 } = o;
  const n = Math.round(2.36 / few(every, every * 2));
  post();
  for (let k = 0; k <= n; k++) { const x = lerp(-1.18, 1.18, k / n); b.tube([[x, 0.48, bow(x) + side * RAIL], [x, 0.5 + h, bow(x) + side * RAIL]], r * 1.15, 4); }
  bar();
  for (const q of few(heights, [1])) b.tube(arc(-1.18, 1.18, side * RAIL, 0.5 + h * q), r, 4);
};

/** La voûte : ses deux faces, son dessus, et l'évacuateur que ses piles découpent. */
function body(b: Builder, kind: Kind, step: Step): void {
  const y1 = top(step);
  skin(b, rear(-1.24, 1.24, -0.55, y1), few(12, 8), 2, (i, j) => poured(b, kind.conc[(i + j) % 2]));
  for (const [x0, x1] of [[-1.24, LEFT], [RIGHT, 1.24]] as const) kind.face(b, front(x0, x1, -0.8, y1), x1 - x0, y1 + 0.8);
  // Le coursier, que l'eau a poli, et ses traînées.
  const sill = Math.min(SILL, y1);
  skin(b, front(LEFT, RIGHT, -0.8, sill), 6, few(5, 3), (i, j) => poured(b, mix(kind.conc[0], j < 2 ? '#7d9a94' : '#ffffff', j < 2 ? 0.22 : 0.12), 0.2));
  if (step === 1) { skin(b, (u, v) => { const x = lerp(-1.24, 1.24, u); return [x, y1, bow(x) + lerp(batter(y1), -DEEP - 0.03, v)]; }, 10, 1, () => poured(b, kind.edge)); return; }
  // Le fond des trois passes, dans l'ombre, et leur seuil.
  skin(b, (u, v) => { const x = lerp(LEFT, RIGHT, u); return [x, SILL, bow(x) + lerp(batter(SILL), 0.02, v)]; }, 6, 1, () => poured(b, kind.conc[1]));
  skin(b, (u, v) => { const x = lerp(LEFT, RIGHT, u); return [x, lerp(SILL, y1, v), bow(x) + 0.03]; }, 6, 1, () => b.use('#26302f', { vary: 0, snow: 0 }));
  for (const x of PIERS) {
    poured(b, kind.edge, 0.7);
    const z = bow(x);
    wedge(b, [x - 0.03, x + 0.03], [-0.8, step === 2 ? y1 + 0.06 : 0.51], (y) => z + batter(y) + 0.045, () => z + 0.02);
  }
  if (step === 2) {
    for (const [x0, x1, a] of [[-1.24, LEFT, 0.3], [LEFT, RIGHT, 0.03], [RIGHT, 1.24, 0.3]] as const) skin(b, (u, v) => { const x = lerp(x0, x1, u); return [x, y1, bow(x) + lerp(a, -DEEP, v)]; }, 4, 1, () => poured(b, kind.edge));
    return;
  }
  skin(b, front(LEFT, RIGHT, HEAD, 0.47), 6, 1, () => poured(b, kind.edge));
  skin(b, (u, v) => { const x = lerp(LEFT, RIGHT, u); return [x, HEAD, bow(x) + lerp(0.03, 0.3, v)]; }, 6, 1, () => poured(b, mix(kind.conc[1], '#2b2723', 0.4), 0));
  // Le couronnement déborde un peu des deux côtés.
  for (const s of [-1, 1]) ribbon(b, -1.24, 1.24, s * 0.322, 0.05, 0.42, 0.485, () => poured(b, kind.edge, 0.9));
}
/** Le portique des vannes : une passerelle sur les piles, un tambour par vanne, son câble, et le tablier au joueur. */
function gates(b: Builder, kind: Kind): void {
  const z = (x: number): number => bow(x) + 0.337;
  poured(b, kind.edge, 0.7);
  for (const x of PIERS) block(b, [x - 0.021, x + 0.021], [0.49, 0.86], [z(x) - 0.035, z(x) + 0.03]);
  ribbon(b, LEFT - 0.045, RIGHT + 0.045, 0.337, 0.11, 0.85, 0.885, () => poured(b, kind.edge, 0.9), 6);
  b.use(kind.metal, { glow: sheen(kind.metal), vary: 0.01, snow: 0.3 });
  fine(b, () => { for (const off of [0.287, 0.386]) { b.tube(arc(LEFT - 0.04, RIGHT + 0.04, off, 0.965, 4), 0.005, 3); for (const x of PIERS) b.tube([[x, 0.88, bow(x) + off], [x, 0.965, bow(x) + off]], 0.005, 3); } });
  for (const x of GATES) b.use(kind.drum[0], { vary: 0.01, snow: 0.6 }).move(x, 0.885, z(x) - 0.003, () => { b.box(0.085, 0.05, 0.062, { bevel: 0.008 }); });
}
function flaps(b: Builder, kind: Kind): void {
  for (const x of GATES) {
    const z = bow(x) + 0.337;
    joint(b, 'winch', [x, REEL, z], () => b.move(x, REEL, z, () => b.roll(Math.PI / 2, () => {
      b.use(kind.metal, { glow: sheen(kind.metal), vary: 0.02, snow: 0.2 }).lathe([[0, -0.09], [0.016, -0.088], [0.03, -0.042], [0.021, -0.03], [0.021, 0.03], [0.03, 0.042], [0.016, 0.088], [0, 0.09]], few(6, 4));
      b.use(MUSTARD, { vary: 0, snow: 0.2 });
      for (const q of [-0.04, 0.04]) b.move(0, q, 0.0, () => b.box(0.064, 0.011, 0.012, { bevel: 0, middle: true }));
    })), -1.6);
    joint(b, 'cord', [x, REEL, z + 0.02], () => { b.use('#4a4d4f', { vary: 0, snow: 0 }); for (const s of [-1, 1]) b.tube([[x + s * 0.02, REEL, z + 0.02], [x + s * 0.02, 0.385, z + 0.02]], 0.005, 3); }, LIFT / 0.4);
    joint(b, 'gate', [x, 0, z], () => {
      // Un tablier cintré, comme une vanne segment ; ses raidisseurs, et l'œilleton du câble.
      const skinned: Spot = (u, v) => [x + lerp(-0.081, 0.081, u), lerp(0.05, 0.39, v), z + 0.012 + 0.028 * Math.sin(v * Math.PI)];
      skin(b, skinned, 1, 6, (_, j) => (j === 2 || j === 3 ? b.use(CREAM, { vary: 0, snow: 0.2 }) : own(b)));
      b.use(kind.metal, { glow: sheen(kind.metal), vary: 0.01, snow: 0.2 });
      block(b, [x - 0.081, x + 0.081], [0.05, 0.39], [z - 0.02, z + 0.0115]);
      for (const s of [-1, 1]) b.tube([0, 0.25, 0.5, 0.75, 1].map((v) => over(skinned, 0.5 + s * 0.31, v, 0.003)), 0.0085, 4);
      block(b, [x - 0.035, x + 0.035], [0.385, 0.405], [z - 0.005, z + 0.035]);
    }, LIFT);
  }
}
/** Les conduites forcées, du haut de la voûte jusqu'aux turbines ; leurs cerclages. */
function penstocks(b: Builder, kind: Kind, step: Step): void {
  for (const [k, x] of PIPES.entries()) {
    const at = (y: number): Vec3 => [x, y, bow(x) + batter(y) + 0.052];
    const line: Vec3[] = [[x, 0.335, bow(x) + 0.24], [x, 0.325, bow(x) + 0.315], at(0.255), at(0.12), [x, 0.0, HALL.z - 0.075]];
    if (step === 2) { if (k === 2) continue; b.use(kind.pipe, { vary: 0.02, snow: 0.4, glow: sheen(kind.pipe) }).tube(line.slice(2).map(([p, y, z]): Vec3 => [p, Math.min(y, 0.2 - k * 0.1), z]), 0.047, 8); continue; }
    b.use(kind.pipe, { vary: 0.012, snow: 0.5, glow: sheen(kind.pipe) }).tube(line, 0.047, few(9, 6));
    b.use(kind.hoop, { vary: 0, snow: 0.4 });
    b.move(x, 0.335, bow(x) + 0.3, () => b.pitch(Math.PI / 2, () => b.lathe([[0.066, -0.01], [0.07, 0.012], [0.047, 0.016]], few(10, 7))));
    for (const y of [0.2, 0.06]) { const [p, q] = [at(y + 0.012), at(y - 0.012)]; b.tube([p, q], 0.056, few(9, 6)); }
  }
}
/** La salle des turbines : ses bouches de fuite, sa façade, son toit, et trois alternateurs dont le rotor dépasse. */
function hall(b: Builder, kind: Kind, step: Step): void {
  const { x, z, w, d, sill, eave } = HALL;
  const [x0, x1, z1] = [x - w / 2, x + w / 2, z + d / 2];
  poured(b, kind.conc[1], 0.3);
  const y0 = step === 1 ? -0.5 : sill;
  block(b, [x0 - 0.015, x1 + 0.015], [-0.8, y0], [z - d / 2 - 0.06, z1 + 0.012]);
  if (step === 1) return;
  for (const p of PIPES) {
    b.use('#1f2a2c', { vary: 0, snow: 0 }).move(p, 0, z1 + 0.0135, () => b.face([[-0.062, -0.74, 0], [0.062, -0.74, 0], [0.062, -0.4, 0], [0.04, -0.355, 0], [0, -0.335, 0], [-0.04, -0.355, 0], [-0.062, -0.4, 0]]));
    poured(b, kind.edge, 0.3);
    fine(b, () => { const line = [[-0.068, -0.74], [-0.068, -0.4], [-0.044, -0.35], [0, -0.327], [0.044, -0.35], [0.068, -0.4], [0.068, -0.74]].map(([q, y]): Vec3 => [p + q, y, z1 + 0.014]); b.tube(line, 0.011, 4); });
  }
  if (step === 2) {
    poured(b, kind.hall, 0.3);
    for (const [a, c, e, f] of [[x0, x1, z1 - 0.03, z1], [x0, x0 + 0.03, z - d / 2, z1], [x1 - 0.03, x1, z - d / 2, z1]] as const) block(b, [a, c], [sill, sill + (a === x0 && c === x1 ? 0.12 : 0.2)], [e, f]);
    for (const p of PIPES) b.use(kind.drum[0], { vary: 0.01, snow: 0.5 }).move(p, 0, z + 0.01, () => b.lathe([[0.07, sill], [0.07, -0.06], [0.055, -0.06], [0.055, -0.14], [0, -0.14]], 10));
    return;
  }
  poured(b, kind.hall, 0.3);
  block(b, [x0, x1], [sill, eave], [z - d / 2 - 0.02, z1]);
  b.move(x, 0, z1, () => kind.panes(b));
  b.move(x, eave, z, () => kind.roof(b));
  const [shellOf, collar] = kind.drum;
  for (const p of PIPES) b.move(p, 0, z + 0.012, () => {
    b.use(shellOf, { vary: 0.01, snow: 0.5 }).lathe([[0.078, eave - 0.02], [0.078, 0.095]], few(12, 8));
    b.use(collar, { vary: 0.01, snow: 0.7, glow: sheen(collar) }).lathe([[0.078, 0.092], [0.09, 0.098], [0.09, 0.122], [0.082, 0.127], [0.068, 0.122], [0.066, 0.085]], few(10, 8));
    b.use('#2f3a3c', { vary: 0, snow: 0 }).lathe([[0.07, 0.088], [0, 0.088]], 9);
  });
}
/** Les rotors : quatre pales et un moyeu clair, chacun à son allure. */
function rotors(b: Builder, kind: Kind): void {
  PIPES.forEach((p, k) => joint(b, 'fan', [p, 0.105, HALL.z + 0.012], () => b.move(p, 0.105, HALL.z + 0.012, () => {
    for (let q = 0; q < 5; q++) b.turn((q * TAU) / 5, () => { b.use(q ? kind.blade : WHITE, { tint: q ? 0 : 1, vary: 0, snow: 0.2 }).face([[-0.004, 0, 0.012], [0.02, 0.004, 0.02], [0.026, 0.012, 0.062], [-0.012, -0.006, 0.064]]).face([[-0.012, -0.006, 0.064], [0.026, 0.012, 0.062], [0.02, 0.004, 0.02], [-0.004, 0, 0.012]]); });
    bright(b, CHROME);
    b.lathe([[0.02, -0.012], [0.02, 0.012], [0.012, 0.022], [0, 0.026]], 7);
  }), 1 + (k % 2 ? -0.12 : 0.08) * (k + 1)));
}
/** Un pylône : quatre jambes qui se rejoignent, deux bras, et ce qui pend au bout. */
function pylon(b: Builder, kind: Kind, [x, y, z]: Vec3, high: number, bare = false): Vec3[] {
  const steel = (): void => void b.use(kind.pylon, { vary: 0.02, snow: 0.4 });
  const half = (f: number): number => (f < 0.62 ? lerp(0.085, 0.026, f / 0.62) : lerp(0.026, 0.014, (f - 0.62) / 0.38));
  const leg = (sx: number, sz: number, f: number): Vec3 => [x + sx * half(f), y + high * f, z + sz * half(f)];
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const;
  steel();
  const most = bare ? 0.6 : 1;
  for (const [sx, sz] of corners) b.tube([leg(sx, sz, -0.1), leg(sx, sz, 0.62 * most), leg(sx, sz, most)], 0.0095, 4);
  const cuts = [0, 0.24, 0.44, 0.6, 0.8, 1].filter((f) => f <= most);
  cuts.slice(1).forEach((f, k) => corners.forEach(([sx, sz], q) => {
    const [tx, tz] = corners[(q + 1) % 4];
    if (k < 3) b.tube([leg(sx, sz, f), leg(tx, tz, f)], 0.006, 3);
    fine(b, () => { b.tube([leg(sx, sz, cuts[k]), leg(tx, tz, f)], 0.0055, 3); if (k < 2) b.tube([leg(tx, tz, cuts[k]), leg(sx, sz, f)], 0.0055, 3); });
  }));
  if (bare) return [];
  const ends: Vec3[] = [];
  for (const [f, reach] of [[0.74, 0.135], [0.93, 0.095]] as const) for (const s of [-1, 1]) {
    const [root, tip]: Vec3[] = [[x, y + high * f, z], [x, y + high * f + 0.012, z + s * reach]];
    steel();
    b.tube([[x, root[1] - 0.045, z + s * 0.018], tip], 0.007, 3);
    b.tube([[x, root[1] + 0.02, z], tip], 0.0085, 4);
    // Les isolateurs, en chapelet.
    b.use(kind.glass, { glow: sheen(kind.glass), vary: 0, snow: 0.2 }).move(tip[0], tip[1], tip[2], () => b.lathe([[0.004, 0], [0.019, -0.016], [0.006, -0.028], [0.02, -0.046], [0, -0.066]], few(6, 4), { smooth: false }));
    ends.push([tip[0], tip[1] - 0.064, tip[2]]);
  }
  return ends;
}
/** Le courant : des alternateurs au pylône, puis d'une rive à l'autre. */
function lines(b: Builder, right: Vec3[], left: Vec3[], sag = 0.13): void {
  b.use('#3a4144', { vary: 0, snow: 0.15 });
  right.forEach((p, k) => b.tube(sagging(left[k], p, sag, few(9, 5)), 0.0045, 3));
  for (const [k, p] of [0, 1, 2].entries()) b.tube(sagging([PIPES[k], 0.165, HALL.z - 0.075], right[k === 1 ? 0 : 1], 0.05, few(5, 3)), 0.004, 3), void p;
}
/** Les bornes des alternateurs, sur le toit, où s'accrochent les câbles. */
const bushings = (b: Builder, kind: Kind): void => { for (const p of PIPES) b.use(kind.glass, { glow: sheen(kind.glass), vary: 0, snow: 0.3 }).move(p, 0.0, HALL.z - 0.075, () => b.lathe([[0.02, 0], [0.02, 0.05], [0.026, 0.07], [0.011, 0.09], [0.023, 0.12], [0.008, 0.138], [0, 0.166]], few(7, 5), { smooth: false })); };

/** Une bande de fenêtres allumées, entre des montants. */
function strip(b: Builder, w: number, y0: number, y1: number, n: number, frame: string, lit: (k: number) => boolean = (k) => k % 3 !== 1): void {
  poured(b, frame, 0.3);
  block(b, [-w / 2 - 0.012, w / 2 + 0.012], [y0 - 0.014, y0], [0, 0.014]);
  block(b, [-w / 2 - 0.012, w / 2 + 0.012], [y1, y1 + 0.014], [0, 0.02]);
  for (let k = 0; k < n; k++) {
    const [a, c] = [lerp(-w / 2, w / 2, k / n) + 0.005, lerp(-w / 2, w / 2, (k + 1) / n) - 0.005];
    b.use(lit(k) ? LAMP : SEA, { glow: lit(k) ? 2 : 1, vary: 0.02, snow: 0 }).face([[a, y0, 0.004], [c, y0, 0.004], [c, y1, 0.004], [a, y1, 0.004]]);
  }
}
/** La pile de la tour, dans le lac, et la passerelle qui la joint à la crête. */
function shaft(b: Builder, color: string, r = 0.115, n = 12): void {
  poured(b, color, 0.4);
  b.move(TOWER.x, 0, TOWER.z, () => b.lathe([[r * 1.12, -0.6], [r, 0.1], [r, 0.47], [r * 1.18, 0.48], [r * 1.18, 0.51], [0, 0.512]], few(n, 8)));
}
const inTower = (b: Builder, draw: () => void): void => void b.move(TOWER.x, 0.505, TOWER.z, draw);

const HW = HALL.w / 2;
const HD = HALL.d / 2;
/** Un toit plat et mince qui déborde. */
const flatroof = (b: Builder, color: string, edge: string, over_ = 0.025): void => { poured(b, edge, 0.6); loft(b, oblong(HALL.w + over_ * 2, HALL.d + over_ + 0.02, 0.03, few(3, 1)), [[-0.012, -0.004], [0, 0.004], [0, 0.026]], false); poured(b, color, 1); loft(b, oblong(HALL.w + over_ * 2, HALL.d + over_ + 0.02, 0.03, few(3, 1)), [[0, 0.025], [-0.012, 0.034]]); };
const dashes = (b: Builder, color: string, long = 0.09, step = 0.22): void => { b.use(color, { vary: 0.01, snow: 0.9 }); for (let x = -1.1; x < 1.15; x += step) b.face([[x - long / 2, 0.504, bow(x) * 0.6 + 0.011], [x + long / 2, 0.504, bow(x) * 0.6 + 0.011], [x + long / 2, 0.504, bow(x) * 0.6 - 0.011], [x - long / 2, 0.504, bow(x) * 0.6 - 0.011]]); };

const KINDS: Record<Land, Kind> = {
  // Du béton crème, de la menthe et de la moutarde, une soucoupe sur la tour : le centre communal au bord de l'eau.
  meadow: {
    conc: ['#efe6d2', '#e4d9c1'], edge: SHELLAC, metal: '#5d8a80', pipe: MINT, hoop: SHELLAC, hall: SHELLAC, drum: [MUSTARD, SHELLAC], blade: '#f7efdd', pylon: '#e8dfca', glass: '#6cb9a6',
    face: panels(['#efe6d2', '#e4d9c1', '#eadfca']),
    deck: (b) => { skin(b, road(-1.36, 1.36), 20, 3, (i, j) => b.use(j === 1 ? ['#cfc2a6', '#c7b99b'][i % 2] : TERRAZZO, { vary: 0.02, snow: 1 })); dashes(b, MUSTARD); },
    rail: parapet(SHELLAC, CHROME),
    panes: (b) => { strip(b, 0.54, -0.2, -0.045, 9, SHELLAC); fine(b, () => { for (const [k, c] of [MINT, MUSTARD, '#e58f6a'].entries()) b.use(c, { vary: 0, snow: 0 }).face([[-0.18 + k * 0.18 - 0.055, -0.2, 0.0045], [-0.18 + k * 0.18, -0.2, 0.0045], [-0.18 + k * 0.18, -0.14, 0.0045], [-0.18 + k * 0.18 - 0.055, -0.14, 0.0045]]); }); },
    roof: (b) => {
      // Une aile de papillon, relevée aux deux bouts.
      const wing: Spot = (u, v) => { const q = Math.abs(u * 2 - 1); return [(u - 0.5) * (HALL.w + 0.12), 0.006 + 0.075 * q ** 2.4, lerp(HD + 0.03, -HD - 0.01, v)]; };
      shell(b, wing, few(10, 6), 1, 0.018, () => poured(b, SHELLAC, 1), () => b.use(TEAK, { vary: 0.04, snow: 0 }), () => poured(b, MINT, 0.8));
    },
    tower: (b) => {
      shaft(b, '#efe6d2');
      inTower(b, () => {
        b.use(SEA, { glow: 1, vary: 0, snow: 0 }).lathe([[0.1, 0], [0.108, 0.2]], few(14, 9), { smooth: false });
        for (let k = 0; k < few(14, 9); k++) if (k % 3 === 0) b.turn((k * TAU) / few(14, 9), () => { b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face([[-0.02, 0.04, 0.1025], [0.02, 0.04, 0.1025], [0.02, 0.17, 0.1085], [-0.02, 0.17, 0.1085]]); });
        poured(b, SHELLAC, 0.9);
        b.lathe([[0.1, 0.19], [0.185, 0.215], [0.2, 0.228], [0.196, 0.24], [0.09, 0.27]], few(18, 10));
        own(b);
        b.lathe([[0.17, 0.2475], [0.12, 0.2625]], few(18, 10));
        poured(b, MINT, 0.9);
        b.lathe([[0.088, 0.262], [0.082, 0.3], [0.05, 0.335], [0, 0.345]], few(14, 8));
        fine(b, () => b.move(0, 0.42, 0, () => starburst(b, 0.075, 10)));
        bright(b, CHROME);
        b.lathe([[0.008, 0.34], [0.006, 0.42]], 5);
      });
    },
    trim: (b) => {
      flagpole(b, [TOWER.x + 0.14, 0.73, TOWER.z - 0.05], 0.42, 0.011, 0.27);
      agave(b, 0.92, 0.2, 0.46, 0.11); agave(b, -0.86, 0.13, 0.5, 0.1); agave(b, -0.98, 0.18, 0.44, 0.075);
      sprig(b, 'meadow', [-0.76, 0.05, 0.52], 0, 1);
    },
  },
  // Le béton prend l'empreinte des planches, le séquoia habille le reste, et la tour est un chalet en A.
  forest: {
    conc: ['#cfc6b2', '#c2b8a3'], edge: '#ded6c3', metal: '#3f5e46', pipe: '#567a5b', hoop: '#c98f58', hall: forest.REDWOOD[1], drum: ['#4a6b50', '#d9a45c'], blade: '#f0e2c4', pylon: '#8a5a3a', glass: '#7fb79c',
    face: (b, s, w, h) => {
      const nu = Math.max(2, Math.round(w / 0.085));
      // Des lames de séquoia d'une travée sur deux ; entre elles, le béton veiné.
      skin(b, s, few(nu, Math.max(1, nu >> 1)), 1, (i) => poured(b, ['#cfc6b2', '#c2b8a3', '#c9bfaa'][i % 3], 0.3));
      const n = Math.max(1, Math.round(w / 0.36));
      for (let k = 0; k < n; k++) for (let q = 0; q < 4; q++) {
        const [u0, u1] = [(k + 0.12 + q * 0.12) / n, (k + 0.12 + q * 0.12 + 0.095) / n];
        const v0 = 0.36 + ((k * 2 + q) % 3) * 0.05;
        const at = (u: number, v: number, l: number): Vec3 => over(s, u, v, l);
        b.use(forest.REDWOOD[(k + q) % 3], { vary: 0.04, snow: 0.3 }).face([at(u0, v0, 0.018), at(u1, v0, 0.018), at(u1, 0.97, 0.018), at(u0, 0.97, 0.018)]).face([at(u0, v0, 0), at(u1, v0, 0), at(u1, v0, 0.018), at(u0, v0, 0.018)]).face([at(u0, v0, 0), at(u0, v0, 0.018), at(u0, 0.97, 0.018), at(u0, 0.97, 0)]).face([at(u1, v0, 0.018), at(u1, v0, 0), at(u1, 0.97, 0), at(u1, 0.97, 0.018)]);
      }
      void h;
    },
    ribs: (b) => fine(b, () => { for (const [x, y] of [[-1.0, 0.0], [-0.76, -0.3], [0.96, 0.05], [0.84, -0.2]] as const) b.move(x, y, bow(x) + batter(y) + 0.01, () => b.pitch(1.2, () => forest.pad(b, 0.06, 0.03))); }),
    deck: (b) => { skin(b, road(-1.36, 1.36), few(34, 18), 1, (i) => b.use(forest.CEDAR[(i * 2) % 3], { vary: 0.05, snow: 1 })); for (const s of [-1, 1]) ribbon(b, -1.2, 1.2, s * 0.25, 0.03, 0.49, 0.512, () => b.use(forest.REDWOOD[0], { vary: 0.03, snow: 0.9 })); },
    rail: (b, side) => { balustrade(() => b.use(forest.REDWOOD[1], { vary: 0.04, snow: 0.5 }), () => b.use(forest.REDWOOD[2], { vary: 0.03, snow: 0.8 }), { r: 0.0105, every: 0.24 })(b, side); },
    panes: (b) => { fine(b, () => { for (let k = 0; k < 14; k++) b.use(forest.REDWOOD[k % 3], { vary: 0.04, snow: 0.2 }).face([[-HW + k * (HALL.w / 14) + 0.003, -0.27, 0.003], [-HW + (k + 1) * (HALL.w / 14) - 0.003, -0.27, 0.003], [-HW + (k + 1) * (HALL.w / 14) - 0.003, -0.002, 0.003], [-HW + k * (HALL.w / 14) + 0.003, -0.002, 0.003]]); }); b.move(0, 0, 0.004, () => strip(b, 0.52, -0.17, -0.05, 6, '#f0e2c4')); },
    roof: (b) => { flatroof(b, forest.MOSS[1], forest.REDWOOD[1]); fine(b, () => { for (let k = 0; k < 6; k++) b.move(-0.28 + k * 0.11, 0.034, k % 2 ? 0.09 : -0.085, () => forest.pad(b, 0.036, 0.018)); }); },
    tower: (b) => {
      shaft(b, '#cfc6b2');
      inTower(b, () => b.turn(Math.PI / 2, () => {
        const [w, d, high] = [0.3, 0.26, 0.42];
        b.use(TEAK, { vary: 0.03, snow: 0.6 });
        block(b, [-w / 2 + 0.01, w / 2 - 0.01], [0, 0.02], [-d / 2, d / 2]);
        slopes(d, w, 0.0, high).forEach((s, k) => b.turn(Math.PI / 2, () => tiles(b, s, { rows: 7, wide: 0.07, thick: 0.013, under: '#6b3a28', paint: forest.shingled(b, forest.REDWOOD, { rows: 7, collar: 2, moss: 0.15, seed: k + 0.4 }) })));
        // Les pignons, tout en verre.
        for (const s of [-1, 1]) b.turn(s > 0 ? 0 : Math.PI, () => b.move(0, 0, d / 2 - 0.03, () => {
          b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face([[-0.118, 0.022, 0], [0.118, 0.022, 0], [0.055, 0.21, 0], [-0.055, 0.21, 0]]);
          b.use(SEA, { glow: 1, vary: 0, snow: 0 }).face([[-0.055, 0.21, 0], [0.055, 0.21, 0], [0, 0.375, 0]]);
          b.use(forest.CEDAR[2], { vary: 0.02, snow: 0.2 });
          for (const x of [-0.04, 0.04]) block(b, [x - 0.006, x + 0.006], [0.02, 0.25], [0, 0.012]);
          block(b, [-0.06, 0.06], [0.204, 0.216], [0, 0.012]);
        }));
      }));
    },
    trim: (b) => {
      flagpole(b, [TOWER.x, 0.9, TOWER.z], 0.42, 0.012, 0.27);
      forest.fern(b, -0.8, 0.5, 1.05, 0.08); forest.fern(b, 0.96, 0.44, 1, 0.2); forest.fern(b, -1.0, 0.42, 0.8, 0.18);
      forest.cap(b, 0.86, 0.12, 0.54, 1); forest.cap(b, 0.92, 0.14, 0.58, 0.7);
    },
  },
  // Rien ne tient droit dans la vase : la voûte est une chaîne de caissons moulés, chacun de sa couleur, qui se serrent.
  marsh: {
    conc: ['#eee4d2', '#e2d7c3'], edge: SHELLAC, metal: '#5f9c96', pipe: marsh.LEMON, hoop: SHELLAC, hall: marsh.POOL, drum: [marsh.PINK, SHELLAC], blade: '#fffaf0', pylon: '#8dc8bf', glass: '#f3b6b0',
    face: (b, s, w) => {
      poured(b, '#7d8f86', 0);
      skin(b, s, 2, 1, () => poured(b, '#9db0a4', 0));
      const n = Math.max(1, Math.round(w / 0.29));
      for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) {
        const tone = [marsh.PINK, marsh.LEMON, marsh.POOL][(k + j * 2 + (w > 1 ? 1 : 0)) % 3];
        // Un caisson : un coussin aux bords ronds, son bourrelet clair en haut.
        const pillow: Spot = (u, v) => { const m = (q: number): number => clamp(Math.min(q, 1 - q) * 5, 0, 1) ** 0.6; return over(s, (k + 0.02 + u * 0.96) / n, (j + 0.02 + v * 0.96) / 3, 0.05 * Math.min(m(u), m(v))); };
        const [across, up] = [few([0, 0.07, 0.2, 0.8, 0.93, 1], [0, 0.15, 0.85, 1]), [0, 0.13, 0.86, 1]];
        for (let p = 1; p < across.length; p++) for (let q = 1; q < up.length; q++) { b.use(q === up.length - 1 ? SHELLAC : tone, { vary: 0.008, snow: 0.4 }).face([pillow(across[p - 1], up[q - 1]), pillow(across[p], up[q - 1]), pillow(across[p], up[q]), pillow(across[p - 1], up[q])]); }
      }
    },
    deck: (b) => { skin(b, road(-1.36, 1.36), 20, 3, (i, j) => b.use(j === 1 ? ['#f4ead6', '#eadfc9'][i % 2] : [marsh.POOL, '#aee6de'][i % 2], { vary: 0.01, snow: 1 })); },
    rail: (b, side) => {
      balustrade(() => poured(b, SHELLAC, 0.5), () => bright(b, CHROME), { every: 0.2 })(b, side);
      fine(b, () => { for (const x of side > 0 ? [-0.92, 0.98] : [-0.7, 0.1]) b.move(x, 0.505 + 0.02, bow(x) + side * RAIL + side * 0.012, () => b.turn(side > 0 ? 0 : Math.PI, () => marsh.lifebuoy(b, 0.045))); });
    },
    panes: (b) => { strip(b, 0.54, -0.19, -0.06, 6, SHELLAC, (k) => k % 2 === 0); },
    roof: (b) => { flatroof(b, SHELLAC, marsh.PINK, 0.03); },
    tower: (b) => {
      // Une bouée-phare : trois boudins, un œil de verre, un dôme.
      shaft(b, marsh.POOL);
      inTower(b, () => {
        marsh.donut(b, 0.12, 0.045, 0.02, few(14, 9), few(7, 5), (i) => (i % 4 < 2 ? own(b) : poured(b, SHELLAC, 0.6)));
        b.use(SEA, { glow: 1, vary: 0, snow: 0 }).lathe([[0.105, 0.04], [0.1, 0.21]], few(14, 9), { smooth: false });
        for (let k = 0; k < 4; k++) b.turn(k * (TAU / 4) + 0.3, () => b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face([[-0.026, 0.08, 0.1055], [0.026, 0.08, 0.1055], [0.026, 0.185, 0.103], [-0.026, 0.185, 0.103]]));
        poured(b, marsh.PINK, 0.9);
        b.lathe([[0.1, 0.2], [0.135, 0.208], [0.138, 0.222], [0.115, 0.27], [0.07, 0.31], [0, 0.325]], few(16, 9));
        poured(b, marsh.LEMON, 0.9);
        b.lathe([[0.045, 0.31], [0.045, 0.335], [0, 0.34]], 9);
        b.use('#fff0c0', { glow: 2, vary: 0, snow: 0 }).move(0, 0.365, 0, () => b.ball(0.03, 0.03, 0.03, { detail: 1 }));
      });
    },
    trim: (b) => {
      flagpole(b, [TOWER.x + 0.12, 0.68, TOWER.z - 0.06], 0.46, 0.011, 0.27);
      for (const [x, y, z, k] of [[-0.74, -0.04, 0.55, 2], [-0.92, 0.1, 0.5, 1], [0.86, 0.06, 0.52, 2], [1.0, 0.16, 0.46, 1], [0.05, -0.62, 0.6, 1]] as const) b.move(0, y, 0, () => marsh.rush(b, x, z, 1.1, k));
      // Deux flotteurs sous le pylône de gauche.
      b.move(-1.1, 0.14, 0.47, () => marsh.floatbox(b, 0.26, 0.2, 0.09, marsh.LEMON, { r: 0.05 }));
    },
  },
  // Du béton doux et de la pierre plate, des contreforts qui prennent la poussée, de la neige sur chaque dalle.
  mountain: {
    conc: [mountain.CONCRETE, '#d9d3c6'], edge: '#efebe2', metal: '#54656e', pipe: '#c9d2d4', hoop: '#e0744a', hall: '#c9bda9', drum: ['#e0744a', '#efebe2'], blade: '#f6f3ea', pylon: '#7f8a90', glass: '#8ecbe0',
    face: (b, s, w, h) => { void h; skin(b, s, 1, 1, () => poured(b, '#8f877d', 0.3)); courses(b, s, { rows: 8, width: 0.24, deep: 0.022, wild: 0.35, colors: mountain.FLAG, snow: 0.6 }); void w; },
    ribs: (b) => { for (const x of [-1.02, -0.8, 0.82, 1.02]) { const z = bow(x); poured(b, mountain.CONCRETE, 0.9); b.face([[x - 0.035, -0.8, z + 0.64], [x + 0.035, -0.8, z + 0.64], [x + 0.035, 0.43, z + 0.31], [x - 0.035, 0.43, z + 0.31]]); for (const s of [-1, 1]) { const line: Vec3[] = [[x + s * 0.035, -0.8, z + 0.3], [x + s * 0.035, 0.43, z + 0.25], [x + s * 0.035, 0.43, z + 0.31], [x + s * 0.035, -0.8, z + 0.64]]; b.face(s > 0 ? line : line.reverse()); } } },
    deck: (b) => { skin(b, road(-1.36, 1.36, 0.315, -0.315, -0.012), 20, 1, () => poured(b, '#8f877d', 1)); courses(b, road(-1.34, 1.34, 0.305, -0.305, -0.012), { rows: 3, width: 0.24, deep: 0.013, wild: 0.4, colors: ['#cbbfac', '#d6cbb9', '#c1b4a1'], snow: 1 }); },
    rail: (b, side) => { ribbon(b, -1.18, 1.18, side * RAIL, 0.042, 0.48, 0.58, (k) => b.use(k % 2 ? '#efebe2' : '#e2dccf', { vary: 0.01, snow: 1 })); fine(b, () => { for (const x of [-0.98, -0.2, 0.66]) if (side < 0 || x > 0.1 || x < -0.7) mountain.drift(b, x, 0.582, bow(x) + side * (RAIL + 0.012), 0.042, 0.018); }); },
    panes: (b) => strip(b, 0.54, -0.2, -0.05, 6, '#efebe2'),
    roof: (b) => { flatroof(b, '#f4f7f8', '#efebe2', 0.045); for (const x of [-0.31, 0.31]) mountain.drift(b, x, 0.03, 0.02, 0.06, 0.03); },
    tower: (b) => {
      poured(b, mountain.CONCRETE, 0.5);
      b.move(TOWER.x, 0, TOWER.z, () => { loft(b, oblong(0.21, 0.21, 0.02), [[0.02, -0.6], [0, 0.47]], false); });
      inTower(b, () => {
        // Trois dalles en porte-à-faux, du verre entre elles, un mur de pierre plate qui les tient.
        poured(b, '#efebe2', 1);
        for (const [y, w, d, x, z] of [[-0.02, 0.3, 0.27, 0, 0], [0.18, 0.34, 0.31, -0.03, 0.0], [0.33, 0.24, 0.28, 0.03, -0.01]] as const) b.move(x, y, z, () => loft(b, oblong(w, d, 0.012), [[-0.008, 0], [0, 0.007], [0, 0.026], [-0.008, 0.033]]));
        b.use(LAMP, { glow: 2, vary: 0, snow: 0 });
        block(b, [-0.12, 0.07], [0.01, 0.185], [-0.1, 0.1]);
        b.use(SEA, { glow: 1, vary: 0, snow: 0 });
        block(b, [-0.05, 0.07], [0.21, 0.335], [-0.09, 0.09]);
        poured(b, '#54656e', 0.2);
        for (const x of [-0.12, -0.03]) for (const z of [-0.1, 0.1]) block(b, [x - 0.005, x + 0.005], [0.01, 0.185], [z - 0.006, z + 0.006]);
        block(b, [0.06, 0.13], [-0.0, 0.42], [-0.11, 0.11]);
        for (const s of [-1, 1]) b.turn(s > 0 ? 0 : Math.PI, () => courses(b, (u, v) => [s * 0.095 + (u - 0.5) * 0.07, v * 0.42, 0.111], { rows: 5, width: 0.07, deep: 0.01, colors: mountain.FLAG }));
        courses(b, (u, v) => [0.131, v * 0.42, 0.11 - u * 0.22], { rows: 5, width: 0.1, deep: 0.012, colors: mountain.FLAG });
        mountain.drift(b, -0.1, 0.21, 0.02, 0.07, 0.03); mountain.drift(b, 0.0, 0.36, -0.03, 0.08, 0.035);
        own(b);
        block(b, [0.072, 0.118], [0.42, 0.46], [-0.09, 0.09]);
      });
    },
    trim: (b) => {
      flagpole(b, [TOWER.x + 0.095, 0.95, TOWER.z], 0.38, 0.012, 0.26);
      mountain.crag(b, -0.72, 0.54, 0.1, 0.06, { foot: -0.6, steps: 2 }); mountain.crag(b, 0.92, 0.52, 0.11, 0.22, { foot: -0.4, steps: 3 });
      mountain.grass(b, [-0.9, 0.14, 0.52], 1.3);
    },
  },
  // Des coques de lave sombre, nervurées, des hublots sur la braise ; la tour est une lampe à lave.
  volcano: {
    conc: [volcano.CRUST, '#6b5e67'], edge: '#7d6e78', metal: '#3f3338', pipe: volcano.CORAL, hoop: '#5c5058', hall: volcano.CRUST, drum: [volcano.PEACH, '#7d6e78'], blade: '#fff0dc', pylon: '#c87a5e', glass: volcano.PEACH,
    face: (b, s, w) => {
      const n = Math.max(1, Math.round(w / 0.3));
      skin(b, s, n * 2, few(3, 2), (i, j) => b.use([volcano.CRUST, '#655862', '#554952'][(i + j) % 3], { vary: 0.02, snow: 0.4 }));
      for (let k = 0; k < n; k++) {
        // Une nervure corail, et un œil de braise entre deux.
        const u = (k + 0.04) / n;
        b.use(k % 2 ? volcano.PEACH : volcano.CORAL, { vary: 0.01, snow: 0.3 }).tube([0.02, 0.35, 0.7, 0.985].map((v) => over(s, u, v, 0.008)), 0.017, few(5, 4));
        for (const [v, r] of [[0.72, 0.055], [0.42, 0.04]] as const) {
          const p = over(s, (k + 0.54) / n, v, 0.004);
          b.move(p[0], p[1], p[2], () => b.pitch(-0.08, () => {
            eye(b, r, () => b.use('#8a7a84', { vary: 0, snow: 0.3 }), '#ff9a3c', true);
            b.use('#ffd68c', { glow: 2, vary: 0, snow: 0 }).face([[-r * 0.5, -r * 0.62, 0.015], [r * 0.5, -r * 0.62, 0.015], [r * 0.34, -r * 0.1, 0.015], [0, r * 0.14, 0.015], [-r * 0.36, -r * 0.16, 0.015]]);
          }));
        }
      }
    },
    deck: (b) => { skin(b, road(-1.36, 1.36), 20, 3, (i, j) => b.use(j === 1 ? ['#86777f', '#7d6e78'][i % 2] : '#6b5e67', { vary: 0.02, snow: 0.9 })); dashes(b, volcano.CORAL); },
    rail: parapet('#7d6e78', volcano.BRASS),
    panes: (b) => { for (let k = 0; k < 6; k++) b.move(-0.25 + k * 0.1, -0.125, 0.002, () => eye(b, 0.032, () => b.use('#8a7a84', { vary: 0, snow: 0.2 }), '#ff9a3c', true, few(9, 6))); },
    roof: (b) => flatroof(b, '#7d6e78', volcano.CORAL),
    tower: (b) => {
      shaft(b, volcano.CRUST);
      inTower(b, () => {
        const [h, r] = [0.5, 0.098];
        b.use(volcano.BRASS, { glow: 1, vary: 0.01, snow: 0.3 }).lathe([[0.125, 0], [0.066, 0.055], [0.064, 0.065], [r, 0.12], [r * 1.05, 0.128]], few(14, 9));
        for (const [c, r0, y0, r1, y1] of [['#ff6a26', 0.98, 0.25, 1, 0.36], ['#ff8636', 1, 0.36, 0.92, 0.5], ['#ffa24a', 0.92, 0.5, 0.8, 0.64], ['#ffbe66', 0.8, 0.64, 0.66, 0.77], ['#ffd68c', 0.66, 0.77, 0.55, 0.87]] as const) b.use(c, { glow: 2, vary: 0, snow: 0 }).lathe([[r * r0, h * y0], [r * r1, h * y1]], few(14, 9));
        b.use(volcano.BRASS, { glow: 1, vary: 0.01, snow: 0.5 }).lathe([[r * 0.6, h * 0.86], [r * 0.62, h * 0.88], [r * 0.34, h * 0.99], [0, h]], few(14, 9));
        fine(b, () => { for (const [y, a, q, s] of [[0.42, 1.9, 0.6, 0.46], [0.5, 4.2, 0.56, 0.42], [0.58, 0.2, 0.56, 0.38], [0.68, 2.6, 0.46, 0.34]] as const) b.use('#e8340f', { glow: 2, vary: 0, snow: 0 }).move(Math.sin(a) * r * q, h * y, Math.cos(a) * r * q, () => b.ball(r * s, r * s * 1.25, r * s, { detail: 0 })); });
      });
      own(b);
      b.move(TOWER.x, 0, TOWER.z, () => b.lathe([[0.118, 0.33], [0.118, 0.42]], few(12, 8)));
    },
    trim: (b) => {
      flagpole(b, [TOWER.x + 0.13, 0.5, TOWER.z - 0.05], 0.62, 0.012, 0.27);
      // La vapeur que la voûte prend au volcan se refroidit sur la rive.
      b.move(-0.88, 0.14, 0.5, () => volcano.cooler(b, 0.125, 0.44, volcano.PEACH, { around: few(10, 8), legs: false, steam: 0 }));
      volcano.aloe(b, 0.95, 0.2, 0.48, 0.1); volcano.column(b, 0.86, 0.56, 0.2, 0.045); volcano.column(b, -0.7, 0.56, 0.02, 0.045);
    },
  },
  // Un paquebot échoué en travers de la rivière : murs blancs, hublots, ligne de flottaison, bastingages et cheminée.
  coast: {
    conc: ['#fbf6ea', '#f2ebdb'], edge: SHELLAC, metal: '#2f4d66', pipe: SEA, hoop: SHELLAC, hall: SHELLAC, drum: ['#2f4d66', SHELLAC], blade: '#fffdf4', pylon: '#f4eddd', glass: '#4f9fb0',
    face: (b, s, w) => {
      const n = Math.max(1, Math.round(w / 0.22));
      // La coque : rouge sous l'eau, un filet blanc, puis tout blanc.
      const line = [0, 0.3, 0.345, 0.62, 1];
      const tone = ['#c9604a', '#2f4d66', '#fbf6ea', '#f5eede'];
      for (let j = 0; j < 4; j++) skin(b, (u, v) => s(u, lerp(line[j], line[j + 1], v)), few(n, Math.max(2, n >> 1)), 1, () => poured(b, tone[j], 0.3));
      for (let k = 0; k < n; k++) { const p = over(s, (k + 0.5) / n, 0.76, 0.003); b.move(p[0], p[1], p[2], () => eye(b, 0.036, () => bright(b, CHROME), k % 3 !== 1 ? LAMP : SEA, k % 3 !== 1)); }
      bright(b, CHROME);
      b.tube([0, 0.33, 0.66, 1].map((u) => over(s, u, 0.62, 0.006)), 0.008, 4);
    },
    deck: (b) => { skin(b, road(-1.36, 1.36), few(15, 10), few(9, 5), (i, j) => b.use(['#c98f58', '#bd8450', '#d29a63'][(j * 2 + (i % 4 ? 0 : 1)) % 3], { vary: 0.03, snow: 1 })); },
    rail: (b, side) => { balustrade(() => poured(b, WHITE, 0.4), () => poured(b, WHITE, 0.6), { heights: [0.33, 0.66], every: 0.22, r: 0.0055 })(b, side); b.use('#c98f58', { vary: 0.02, snow: 0.8 }).tube(arc(-1.18, 1.18, side * RAIL, 0.632), 0.01, 4); },
    panes: (b) => { for (let k = 0; k < 6; k++) b.move(-0.25 + k * 0.1, -0.13, 0.003, () => eye(b, 0.03, () => bright(b, CHROME), k % 3 !== 1 ? LAMP : SEA, k % 3 !== 1, few(9, 6))); poured(b, '#2f4d66', 0.2); block(b, [-HW, HW], [-0.235, -0.205], [0, 0.006]); },
    roof: (b) => {
      flatroof(b, '#c98f58', SHELLAC);
      fine(b, () => { b.move(-HW - 0.0, 0.03, 0.02, () => coast.parasol(b, 0.09, 0.16, (k) => void (k % 2 ? poured(b, SHELLAC, 0.8) : own(b)), 8)); });
    },
    tower: (b) => {
      // La passerelle de commandement, et sa cheminée.
      poured(b, '#fbf6ea', 0.4);
      const plan = oblong(0.26, 0.23, 0.1, few(4, 2));
      b.move(TOWER.x, 0, TOWER.z, () => { loft(b, plan, [[-0.02, -0.6], [-0.02, 0.44]], false); poured(b, '#2f4d66', 0.3); loft(b, plan, [[-0.017, 0.3], [-0.017, 0.36]], false); });
      inTower(b, () => {
        poured(b, SHELLAC, 1);
        loft(b, plan, [[-0.02, -0.06], [0.012, -0.045], [0.012, -0.004], [0, 0]]);
        loft(b, plan, [[-0.03, 0], [-0.03, 0.05]], false);
        b.use(LAMP, { glow: 2, vary: 0, snow: 0 });
        loft(b, plan, [[-0.034, 0.05], [-0.026, 0.13]], false);
        poured(b, SHELLAC, 1);
        loft(b, plan, [[-0.03, 0.13], [0.004, 0.138], [0.004, 0.158], [-0.02, 0.165]]);
        b.move(0.02, 0.165, -0.01, () => b.turn(Math.PI / 2, () => coast.funnel(b, 0.052, 0.22, -0.14, 1.3)));
        bright(b, CHROME);
        b.tube([[-0.07, 0.16, 0.03], [-0.075, 0.42, 0.03]], 0.006, 4);
        b.tube([[-0.074, 0.36, -0.015], [-0.074, 0.36, 0.075]], 0.005, 3);
      });
    },
    trim: (b) => {
      flagpole(b, [-1.18, 0.5, bow(-1.18) - 0.34], 0.56, 0.012, 0.27);
      coast.buoy(b, -0.76, 0.05, 0.55, 0.9, 0.18);
      coast.oyat(b, [-0.92, 0.14, 0.5], 1.1); coast.oyat(b, [0.98, 0.17, 0.46], 1);
      coast.gull(b, [-0.9, 0.655, bow(-0.9) + RAIL], 0.6, 0.9);
    },
  },
};

/** Les fers qui dépassent d'une levée de béton. */
function rebars(b: Builder, y: number, n: number, high: number): void {
  b.use('#a4603c', { vary: 0.05, snow: 0.2 });
  for (let k = 0; k < n; k++) for (const off of [0.2, -0.2]) { const x = lerp(-1.1, 1.1, (k + 0.5) / n); if (off > 0 && x > LEFT && x < RIGHT && y > 0) continue; b.tube([[x, y - 0.03, bow(x) + off], [x + any(b, 0.012), y + high + any(b, 0.03), bow(x) + off]], 0.0075, 3); }
}

export const atom: Dam = (b, land, step) => {
  const kind = KINDS[land];
  let [left, right]: Vec3[][] = [[], []];
  joint(b, 'still', [0, 0, 0], () => {
    body(b, kind, step);
    hall(b, kind, step);
    if (step > 1) penstocks(b, kind, step);
    apron(b, [kind.conc[0], kind.conc[1], mix(kind.conc[1], '#6b6258', 0.35)], step === 3 ? 9 : 6, { z: [0.5, 0.6], clear: (x) => (step === 3 && x > LEFT && x < RIGHT) || (x > 0.05 && x < 0.8) });
    banks(b, land, { from: 1.12, skip: (x, z) => z > 0.2 && Math.abs(x) < 1.24 });
    if (step === 3) {
      kind.ribs?.(b);
      kind.deck(b);
      both((s) => kind.rail(b, s));
      gates(b, kind);
      kind.tower(b);
      bushings(b, kind);
      right = pylon(b, kind, [1.12, 0.18, 0.46], 1.12);
      left = pylon(b, kind, [-1.12, 0.18, 0.46], 1.12);
      lines(b, right, left);
      kind.trim(b);
      return;
    }
    const steel = (p: Vec3, q: Vec3, r: number): void => void b.use(MUSTARD, { vary: 0.03, snow: 0.4 }).tube([p, q], r, 4);
    const board = (): void => void b.use('#d9b27a', { vary: 0.06, snow: 0.8 });
    rebars(b, top(step), step === 1 ? 14 : 10, 0.13);
    if (step === 2) { shaft(b, kind.conc[0]); pylon(b, kind, [1.12, 0.18, 0.46], 1.12, true); }
    // Les banches, de travers sur la face, et l'échafaudage qui les tient.
    b.use('#c99a5e', { vary: 0.05, snow: 0.5 });
    for (const x of step === 1 ? [-0.95, -0.73] : [-0.95, -0.73, 0.96]) { const y = step === 1 ? -0.4 : 0.1; b.move(x, y, bow(x) + batter(y) + 0.03, () => b.box(0.2, 0.26, 0.022, { bevel: 0 })); }
    staging(b, -1.04, -0.64, 0.56, -0.5, step === 1 ? [0.09] : [-0.2, 0.12], steel, board);
    if (step === 2) staging(b, -0.52, 0.02, 0.56, -0.72, [-0.22], steel, board);
    // La grue apporte une benne de béton.
    derrick(b, [0.95, 0.2, 0.44], step === 1 ? 0.72 : 1.05, step === 1 ? -0.42 : -0.72, steel, () => b.use('#4a4d4f', { vary: 0, snow: 0.2 }), () => { own(b); b.lathe([[0.022, -0.15], [0.06, -0.09], [0.06, -0.02], [0.05, -0.02], [0.04, -0.05], [0, -0.05]], 8); });
    // Ce qui attend sur la rive : des tuyaux, des fers.
    for (let k = 0; k < 3; k++) b.use(kind.pipe, { vary: 0.02, snow: 0.5, glow: sheen(kind.pipe) }).move(-1.33 + (k % 2) * 0.12 + (k > 1 ? 0.06 : 0), 0.5 + (k > 1 ? 0.12 : 0.03), 0, () => b.pitch(Math.PI / 2, () => b.lathe([[0.044, -0.17], [0.054, -0.17], [0.054, 0.17], [0.044, 0.17], [0.044, -0.17]], 9)));
  });
  if (step < 3) return;
  flaps(b, kind);
  rotors(b, kind);
  GATES.forEach((x, k) => jet(b, land, [x, SILL + 0.06, bow(x) + 0.31], HALF * 1.8, { thick: 0.1, reach: 0.21, back: 0.22, drops: 2, strands: 3, when: [0, 0.4, 0.7][k] }));
};
