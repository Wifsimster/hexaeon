import { along, basket, cloth, cover, CREAM, cream, ground, jar, ladder, over, pan, pole, rock, ROPE, sheaf, TAU, team, WHITE, type Spot } from '../buildings.ts';
import {
  agave, AMBER, AQUA, arch, ASHLAR, awning, bar, blocks, blooms, BLUSH, box, BRICK, bricks, ceramic, CERAMIC, CHROME, CLAYTILE, clock, coping, COPPER, crownOf, DARK, DRESSED, framed, frieze, gaslight, GLASS, glazed, GOLD, honey, HONEY,
  IRON, KILN, LAMP, LEAF, LIME, loft, MINT, MUSTARD, OAK, oblong, painted, pans, PATINA, PLASTER, plate, plaza, prow, round, sash, SEA, sheer, SHELLAC, shell, shrub, SLATE, slopes, starburst, TEAK, TERRAZZO, TILE, tiles, timber, walls,
  type Flat,
} from '../epochs.ts';
import { WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { lerp, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';
import { raise, type Scheme } from './arms.ts';

/**
 * Le marché, du bronze (2) au stellaire (6), dans la prairie ; puis les échafaudages d'un bâtiment qui change d'époque.
 * Ce qui ne change jamais au marché : la halle au fond, un étal rayé de chaque côté tourné vers la place, la balance, et la pièce
 * de l'époque dressée bien haut, à la place de la coquille du premier. Façade vers +z.
 * Devant, au milieu, rien ne dépasse du sol : c'est là qu'un convoi vient mettre le nez (|x| < 0,2 et z > 0,42).
 */

// -------------------------------------------------- outils communs

const both = (draw: (s: number) => void): void => { for (const s of [-1, 1]) draw(s); };
const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);
const metal = (b: Builder, color: string): void => void b.use(color, { glow: 1, vary: 0.02, snow: 0.2 });

/** Le pied du marché, le même contour depuis l'âge de pierre. */
const YARD = (a: number): number => 0.775 + 0.02 * Math.sin(a * 3 + 0.6);
/** La place de chaque étal, tourné vers le milieu, comme au premier marché. */
const left = (b: Builder, draw: () => void): void => void b.move(-0.47, 0, 0.115, () => b.turn(1.02, draw));
const right = (b: Builder, draw: () => void): void => void b.move(0.475, 0, 0.1, () => b.turn(-1.02, draw));

/** Une pièce dressée, gravée des deux côtés, centrée ; `mark` dessine son motif, qui sort de z = 0. */
function coin(b: Builder, r: number, color: string, mark: () => void, n = 16, thick = r * 0.24): void {
  for (const side of [0, Math.PI]) b.turn(side, () => {
    b.pitch(Math.PI / 2, () => {
      b.use(mix(color, '#fff3c4', 0.35), { glow: 1, vary: 0, snow: 0.2 }).lathe([[r, 0], [r, thick * 0.42], [r * 0.96, thick / 2], [r * 0.82, thick / 2], [r * 0.79, thick * 0.22]], n);
      b.use(mix(color, '#7a3f12', 0.24), { glow: 1, vary: 0, snow: 0.2 }).lathe([[r * 0.79, thick * 0.22], [0, thick * 0.22]], n);
    });
    b.use(mix(color, '#fff6d8', 0.5), { glow: 1, vary: 0, snow: 0.2 }).move(0, 0, thick * 0.22, mark);
  });
}
/** Une pile de pièces. */
function stack(b: Builder, x: number, y: number, z: number, n: number, r: number, color: string): void {
  for (let k = 0; k < n; k++) b.use(k % 2 ? color : mix(color, '#6b3a14', 0.18), { glow: 1, vary: 0.03, snow: 0.3 }).move(x + (b.random() - 0.5) * r * 0.2, y + k * r * 0.36, z + (b.random() - 0.5) * r * 0.2, () => b.lathe([[r, 0], [r, r * 0.34], ...(k === n - 1 ? [[0, r * 0.35] as const] : [])], 8));
}
type Balance = { lean?: number; t?: number; drop?: number; pan?: number; beam: () => void; line: () => void; dish: () => void; load: (s: number) => void };
/** Un fléau et ses deux plateaux, le pivot en (0, 0, 0) ; `lean` : de combien il penche à droite. */
function balance(b: Builder, w: number, o: Balance): void {
  const { lean = 0.04, t = 0.013, drop = 0.2, pan: r = 0.075, beam, line, dish, load } = o;
  beam();
  b.tube([[-w, lean, 0], [-w * 0.45, lean * 0.45 + t * 1.1, 0], [0, t * 0.8, 0], [w * 0.45, t * 1.1 - lean * 0.45, 0], [w, -lean, 0]], [t * 0.55, t * 0.95, t * 1.35, t * 0.95, t * 0.55], 6);
  both((s) => {
    const [x, y] = [s * w, -s * lean];
    beam();
    b.move(x, y, 0, () => b.ball(t * 1.1, t * 1.1, t * 1.1, { detail: 0 }));
    line();
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; b.tube([[x, y, 0], [x + Math.cos(a) * r * 0.93, y - drop + r * 0.12, Math.sin(a) * r * 0.93]], t * 0.32, 3); }
    b.move(x, y - drop, 0, () => {
      dish();
      b.lathe([[0, -r * 0.3], [r * 0.5, -r * 0.24], [r, r * 0.1], [r * 0.93, r * 0.13], [r * 0.5, -r * 0.08], [0, -r * 0.1]], 11);
      load(s);
    });
  });
}
/** Des fruits en pyramide, sur `n` au pied. */
function fruits(b: Builder, colors: readonly string[], n: number, spread: number, r: number, y = 0): void {
  for (let k = 0; k < n; k++) b.use(colors[k % colors.length], { vary: 0.09, snow: 0.4 }).move(Math.cos((k * TAU) / n) * spread, y + r * 0.7, Math.sin((k * TAU) / n) * spread, () => b.ball(r, r * 0.92, r, { detail: 0 }));
  b.use(colors[0], { vary: 0.09, snow: 0.4 }).move(0, y + r * 1.75, 0, () => b.ball(r * 1.08, r, r * 1.08, { detail: 0 }));
}
/** Une corbeille plate et ce qu'elle offre. */
function tray(b: Builder, x: number, y: number, z: number, s: number, colors: readonly string[], paint: () => void = () => b.use('#c69753', { vary: 0.05, snow: 0.3 })): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    paint();
    b.lathe([[0.058, 0], [0.09, 0.046], [0.08, 0.046], [0, 0.03]], 9);
    fruits(b, colors, 5, 0.047, 0.031, 0.032);
  }));
}
/** Un cageot plein, incliné vers l'acheteur. */
function cageot(b: Builder, x: number, y: number, z: number, colors: readonly string[], o: { w?: number; d?: number; tilt?: number; wood?: () => void; r?: number } = {}): void {
  const { w = 0.13, d = 0.11, tilt = 0.3, r = 0.024, wood = () => b.use('#d8ae78', { vary: 0.06, snow: 0.4 }) } = o;
  b.move(x, y, z, () => b.pitch(tilt, () => {
    wood();
    loft(b, oblong(w, d, 0.004), [[0, 0], [0.004, 0.05], [-0.008, 0.05], [-0.01, 0.034]]);
    const [nx, nz] = [Math.max(2, Math.round(w / (r * 1.95))), Math.max(2, Math.round(d / (r * 2)))];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.use(colors[(i + j) % colors.length], { vary: 0.09, snow: 0.4 }).move((i - (nx - 1) / 2) * r * 1.85, 0.04 + b.random() * 0.012, (j - (nz - 1) / 2) * r * 1.85, () => b.turn(b.random() * 3, () => b.ball(r, r * 0.9, r, { detail: 0 })));
  }));
}
/** Une pièce d'étoffe roulée, couchée le long de x. */
function bolt(b: Builder, x: number, y: number, z: number, yaw: number, long: number, r: number, color: string, band: string): void {
  b.move(x, y + r, z, () => b.turn(yaw, () => b.roll(Math.PI / 2, () => {
    b.use(color, { vary: 0.03, snow: 0.5 }).lathe([[0, -long / 2], [r, -long / 2], [r, long / 2], [0, long / 2]], 8);
    b.use(band, { vary: 0.03, snow: 0.5 });
    both((s) => b.lathe([[r, s * long * 0.3 - 0.012], [r * 1.08, s * long * 0.3 - 0.01], [r * 1.08, s * long * 0.3 + 0.01], [r, s * long * 0.3 + 0.012]], 8));
  })));
}
/** Un sac ouvert, plein à ras bord. */
function sack(b: Builder, x: number, y: number, z: number, s: number, grain: string, color = '#dcc39a'): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.04, snow: 0.5 }).lathe([[0.07, 0], [0.092, 0.05], [0.08, 0.125], [0.096, 0.133], [0.092, 0.152], [0.074, 0.142]], 9, { rough: 0.03 });
    b.use(grain, { vary: 0.04, snow: 0.3 }).lathe([[0.078, 0.138], [0.045, 0.165], [0, 0.176]], 9, { rough: 0.04 });
  }));
}
/** Un ballot d'étoffe, ses cordes en croix. */
function bale(b: Builder, x: number, y: number, z: number, yaw: number, [w, h, d]: Vec3, color: string, rope = '#8a6a3c'): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    b.use(color, { vary: 0.04, snow: 0.6 }).box(w, h, d, { bevel: Math.min(w, h, d) * 0.2 });
    b.use(rope, { snow: 0.3 });
    both((q) => b.move(q * 0.26 * w, -0.003, 0, () => b.box(0.013, h + 0.008, d + 0.008, { bevel: 0 })));
  }));
}
/** Une caisse : ses planches, son cadre. */
function crate(b: Builder, x: number, y: number, z: number, yaw: number, [w, h, d]: Vec3, wood = '#d8ae78', frame = '#a5764a'): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    b.use(wood, { vary: 0.05, snow: 0.6 });
    loft(b, oblong(w, d, 0.002), [[0, 0], [0, h]]);
    const t = Math.min(w, h) * 0.16;
    walls(b, w, d, (len) => {
      b.use(frame, { vary: 0.04, snow: 0.4 });
      for (const [p, q] of [[0, t], [h - t, h]]) b.face([[-len / 2, p, 0.004], [len / 2, p, 0.004], [len / 2, q, 0.004], [-len / 2, q, 0.004]]);
      both((s) => b.face([[s * (len / 2 - t / 2) - t / 2, t, 0.004], [s * (len / 2 - t / 2) + t / 2, t, 0.004], [s * (len / 2 - t / 2) + t / 2, h - t, 0.004], [s * (len / 2 - t / 2) - t / 2, h - t, 0.004]]));
    });
  }));
}
/** Une pointe d'étoffe qui pend entre `p` et `q`, visible des deux côtés. */
function flap(b: Builder, p: Vec3, q: Vec3, drop: number, paint: () => void): void {
  const m: Vec3 = [(p[0] + q[0]) / 2, Math.min(p[1], q[1]) - drop, (p[2] + q[2]) / 2];
  for (const t of [[p, m, q], [q, m, p]]) { paint(); b.face(t); }
}
/** Une corde qui pend de `from` à `to`. */
const swag = (from: Vec3, to: Vec3, sag: number) => (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - sag * Math.sin(f * Math.PI), p[2]]; };
/** Les fanions tendus du mât aux étals, les mêmes depuis le premier marché. */
function bunting(b: Builder, from: Vec3, to: Vec3, sag: number, n: number, rope: () => void = () => b.use(ROPE, { vary: 0, snow: 0.2 })): void {
  const at = swag(from, to, sag);
  rope();
  b.tube(seq(6).map(at), 0.005, 3);
  for (let k = 0; k < n; k++) flap(b, at((k + 0.14) / n), at((k + 0.86) / n), 0.07, () => (k % 2 ? cream(b, 0.03) : team(b, 0.03)));
}
/** Un étal : quatre montants, l'auvent rayé, un comptoir à la hauteur `h`. */
function booth(b: Builder, o: { w?: number; d?: number; low?: number; high?: number; h?: number; n?: number; post: (x: number, z: number, y: number) => void; top: (w: number, d: number, h: number) => void }): void {
  const { w = 0.46, d = 0.25, low = 0.42, high = 0.6, h = 0.16, n = 5, post, top } = o;
  both((s) => { post(s * w * 0.51, d / 2 + 0.035, low + 0.012); post(s * w * 0.49, -d / 2, high); });
  awning(b, w, [high + 0.012, -d / 2 - 0.025], [low + 0.012, d / 2 + 0.065], n, 1.1, 0.02);
  top(w - 0.03, 0.2, h);
}

// -------------------------------------------- marché, bronze et fer (2)

const BRONZED = '#e0a24c';
const COPPERY = '#c25a24';
/** Un lingot de cuivre en peau de bœuf, la monnaie d'avant les pièces : creux sur ses quatre côtés, à plat le long de z. */
function oxhide(b: Builder, s: number, thick: number): void {
  const at = (x: number, y: number, z: number): Vec3 => [x * s, y * s, z * thick];
  for (const turn of [0, Math.PI]) b.turn(turn, () => {
    b.face([at(-0.45, -0.5, 0.5), at(0.45, -0.5, 0.5), at(0.78, 0, 0.5), at(0.45, 0.5, 0.5), at(-0.45, 0.5, 0.5), at(-0.78, 0, 0.5)], 1.06);
    both((q) => { const horn = [at(q * 0.45, -0.5, 0.5), at(q * 1.02, -0.8, 0.5), at(q * 0.78, 0, 0.5), at(q * 1.02, 0.8, 0.5), at(q * 0.45, 0.5, 0.5)]; for (const t of [horn.slice(0, 3), horn.slice(2)]) b.face(q > 0 ? t : t.reverse()); });
  });
  for (const turn of [0, Math.PI]) b.roll(turn, () => {
    const edge = [[0.45, -0.5], [1.02, -0.8], [0.78, 0], [1.02, 0.8], [0.45, 0.5], [-0.45, 0.5]];
    for (let k = 1; k < 6; k++) { const [p, q] = [edge[k - 1], edge[k]]; b.face([at(p[0], p[1], 0.5), at(p[0], p[1], -0.5), at(q[0], q[1], -0.5), at(q[0], q[1], 0.5)], 0.86); }
  });
}
const ingot = (b: Builder, x: number, y: number, z: number, yaw: number, s = 0.1): void => void b.use(COPPERY, { glow: 1, vary: 0.07, snow: 0.3 }).move(x, y, z, () => b.turn(yaw, () => b.pitch(-Math.PI / 2, () => oxhide(b, s, s * 0.24))));
/** Une amphore à deux anses, sa pointe dans le sable. */
function amphora(b: Builder, x: number, y: number, z: number, s: number, color: string, lean = 0, n = 7): void {
  b.move(x, y, z, () => b.pitch(lean, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.03, snow: 0.3 }).lathe([[0.012, 0], [0.05, 0.075], [0.068, 0.15], [0.056, 0.2], [0.024, 0.235], [0.022, 0.275], [0.034, 0.285], [0.03, 0.295], [0, 0.29]], n);
    b.use(CREAM, { vary: 0.02, snow: 0.2 }).lathe([[0.0655, 0.135], [0.0705, 0.15], [0.0655, 0.168]], n);
    b.use(mix(color, '#6b3018', 0.35), { vary: 0.02, snow: 0.2 });
    both((q) => b.tube([[q * 0.022, 0.27, 0], [q * 0.056, 0.258, 0], [q * 0.054, 0.2, 0]], 0.0085, 3));
  })));
}
const patinaPost = (b: Builder) => (x: number, z: number, y: number): void => {
  b.use(PATINA, { vary: 0.02, snow: 0.2 }).move(x, 0, z, () => b.lathe([[0.021, -0.25], [0.017, y]], 7));
  metal(b, BRONZED);
  b.move(x, y + 0.012, z, () => b.ball(0.024, 0.024, 0.024, { detail: 0 }));
};
const trestle = (b: Builder, w: number, d: number, h: number, boards: readonly string[], leg = WOOD_DARK): void => {
  b.use(leg, { vary: 0.05, snow: 0.2 });
  both((s) => { for (const q of [-1, 1]) bar(b, [s * w * 0.42, -0.1, q * d * 0.42], [s * w * 0.38, h, q * d * 0.22], 0.022, 0.022, [1, 0, 0]); });
  for (let k = 0; k < 3; k++) b.use(boards[k % boards.length], { vary: 0.05, snow: 0.5 }).move((k - 1) * 0.006, h, ((k - 1) * d) / 3, () => b.box(w, 0.022, d / 3 - 0.004, { bevel: 0 }));
};
const COUNTER = ['#c79a66', '#b98b5c', '#d2a873'] as const;

/** Le portique : une colonnade peinte sous un long pan de chaume, et sur son faîte la grande balance de bronze. */
const stoa: Scheme = (() => {
  const [z0, w, front, back, floor, eave, top] = [-0.385, 0.94, -0.21, -0.55, 0.062, 0.5, 0.82];
  const ridge = -0.45;
  const slope = pan([-0.485, eave, front + 0.085], [0.485, eave, front + 0.085], [0.465, top, ridge], [-0.465, top, ridge], 0.02);
  const lee = pan([0.47, 0.56, back - 0.07], [-0.47, 0.56, back - 0.07], [-0.465, top, ridge], [0.465, top, ridge], 0.012);
  return {
    base: (b) => {
      ground(b, YARD, 6);
      b.move(0, 0, z0, () => {
        b.use('#8d8477', { vary: 0.02, snow: 0.6 });
        loft(b, oblong(w, 0.42, 0.05), [[0, -0.3], [0, 0.045]], false);
        b.use('#c3b7a4', { vary: 0.02, snow: 0.7 });
        loft(b, oblong(w, 0.42, 0.05), [[0.006, 0.043], [0.006, 0.055], [-0.008, floor]]);
        walls(b, w, 0.42, (len) => blocks(b, sheer(len - 0.1, -0.06, 0.043), 1, 0.12, (_, k) => b.use(k % 3 ? '#b9b0a2' : '#a39a8c', { vary: 0.08, snow: 0.6 }), { depth: 0.014 }));
      });
      // La place : quelques dalles usées, à fleur de terre.
      for (const [k, [x, z, w1, d1, a]] of [[-0.02, -0.06, 0.2, 0.11, 0.05], [0.16, 0.06, 0.15, 0.11, -0.2], [-0.13, 0.09, 0.16, 0.12, 0.15], [0.04, 0.2, 0.17, 0.11, 0.1], [-0.1, 0.32, 0.14, 0.1, -0.2], [0.12, 0.35, 0.13, 0.1, 0.3]].entries()) b.use(['#c3b7a4', '#b3a999', '#cfc4b1'][k % 3], { vary: 0.04, snow: 0.8 }).move(x, 0.022, z, () => b.turn(a, () => loft(b, oblong(w1, d1, 0.025), [[0, 0], [0, 0.02], [-0.008, 0.026]])));
    },
    walls: (b) => {
      // Le mur du fond, chaulé : ses pointes peintes dehors, des tentures dedans.
      b.move(0, 0, back + 0.025, () => {
        b.use(LIME, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(0.86, 0.05, 0.004), [[0, floor - 0.02], [0, 0.6]], false);
        walls(b, 0.86, 0.05, (len, side) => {
          b.use(PATINA, { vary: 0.02, snow: 0.1 });
          plate(b, box(len + 0.012, 0.06, 0, floor), 0.007);
          if (side !== 2) return;
          for (let k = 0; k < 10; k++) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.1 }).face([-0.036, 0.036, 0].map((x, i): Vec3 => [(k - 4.5) * 0.084 + x, floor + (i < 2 ? 0.064 : 0.15), 0.003]));
          for (let k = 0; k < 6; k++) pole(b, [(k / 5 - 0.5) * 0.84, floor, 0.003], [(k / 5 - 0.5) * 0.84, 0.6, 0.003], 0.017, WOOD_DARK, { tip: 'none', around: 5, bend: 0.1 });
        }, [0, 1, 2, 3]);
      });
      // Quatre colonnes devant, une de chaque côté, la poutre et ses plaques.
      for (const [x, z] of [[-0.41, front], [-0.155, front], [0.155, front], [0.41, front]]) b.move(x, floor, z, () => painted(b, eave - floor - 0.05, 0.032));
      b.use(WOOD, { vary: 0.03, snow: 0.3 }).move(0, eave - 0.052, front, () => b.box(0.92, 0.056, 0.062, { bevel: 0 }));
      both((s) => { b.use(WOOD, { vary: 0.03, snow: 0.3 }); bar(b, [s * 0.42, eave - 0.024, front], [s * 0.42, 0.585, back + 0.03], 0.05, 0.05); });
      for (let k = 0; k < 15; k++) { const on = k % 2 === 0; b.use(on ? WHITE : BRONZED, { tint: on ? 1 : 0, glow: on ? 0 : 1, vary: 0.02, snow: 0.1 }).move((k - 7) * 0.06, eave - 0.046, front + 0.031, () => plate(b, box(0.05, 0.044), 0.006)); }
      // Les pignons.
      both((s) => {
        const line: Vec3[] = [[s * 0.43, eave - 0.01, front], [s * 0.43, 0.59, back], [s * 0.43, top - 0.03, ridge]];
        b.use(LIME, { vary: 0.012, snow: 0.2 }).face(s > 0 ? line : [...line].reverse()).face((s > 0 ? [...line].reverse() : line).map(([x, y, z]): Vec3 => [x - s * 0.02, y, z]));
        metal(b, BRONZED);
        b.move(s * 0.437, 0.66, -0.43, () => b.turn((s * Math.PI) / 2, () => b.pitch(Math.PI / 2, () => b.lathe([[0.052, -0.01], [0.05, 0.008], [0.02, 0.016], [0, 0.024]], 9))));
      });
    },
    roof: (b) => {
      cover(b, slope, { rows: 4, width: 0.118, u1: 0.998, thick: 0.034, fringe: false });
      cover(b, lee, { rows: 2, width: 0.135, u1: 0.998, thick: 0.034, fringe: false });
      frieze(b, slope, 0.33, 0.8, 11, 0.08, 0.13);
      frieze(b, lee, 0.45, 0.86, 11, 0.08, 0.2);
      for (const s of [slope, lee]) b.use('#a9773a', { vary: 0.03, snow: 0.4 }).tube(seq(6).map((u) => over(s, u, s === slope ? 0.81 : 0.88, 0.07)), 0.01, 4);
      coping(b, (f) => [lerp(-0.47, 0.47, f), top + 0.022, ridge], 13, 0.042, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
      both((q) => {
        for (const s of [slope, lee]) { const u = (s === slope) === q > 0 ? 1 : 0; b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.04, 0.5, 1.03].map((v) => { const p = s(u, v); return [p[0] + q * 0.012, p[1] + 0.014, p[2]] as Vec3; }), 0.02, 4); }
        b.move(q * 0.475, top + 0.05, ridge, () => b.turn(q > 0 ? 0 : Math.PI, () => prow(b, 0.78)));
      });
      left(b, () => booth(b, { post: patinaPost(b), top: (w, d, h) => trestle(b, w, d, h, COUNTER) }));
      right(b, () => booth(b, { post: patinaPost(b), top: (w, d, h) => trestle(b, w, d, h, COUNTER) }));
    },
    trade: (b) => {
      // La grande balance : un lingot d'un côté, de l'or de l'autre ; la pièce au sommet.
      b.move(0, 0, ridge, () => {
        b.use(PATINA, { vary: 0.02, snow: 0.3 }).lathe([[0.05, top - 0.02], [0.044, top + 0.07], [0.022, top + 0.1], [0.018, top + 0.36]], 8);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[0.024, top + 0.16], [0.032, top + 0.165], [0.032, top + 0.205], [0.024, top + 0.21]], 8);
        b.move(0, top + 0.37, 0, () => balance(b, 0.27, {
          lean: 0.035, t: 0.021, drop: 0.2, pan: 0.1,
          beam: () => metal(b, BRONZED), line: () => b.use('#8a5a2c', { vary: 0, snow: 0.2 }), dish: () => metal(b, '#d9963f'),
          load: (s) => { if (s < 0) for (let k = 0; k < 2; k++) ingot(b, 0, 0.022 + k * 0.03, 0, 0.4 + k * 0.5, 0.068); else fruits(b, ['#f2b93b', '#ffd45a'], 5, 0.046, 0.03, 0.0); },
        }));
        b.move(0, top + 0.5, 0, () => coin(b, 0.095, '#d39a4a', () => b.move(0, 0, 0.004, () => oxhide(b, 0.05, 0.012))));
      });
      // Sous le portique : des amphores couchées dans le sable, de grandes jarres.
      for (const [x, z, s, c, l] of [[-0.29, -0.33, 1.1, '#d9804a', 0.05], [-0.07, -0.34, 1.15, '#efc98c', 0], [0.05, -0.3, 1.0, '#d9804a', 0.05], [0.28, -0.33, 1.15, '#efc98c', 0]] as const) amphora(b, x, floor - 0.01, z, s, c, l);
      // À gauche, les fruits, les olives, le pain ; à droite, la pourpre, le safran et la vaisselle de bronze.
      left(b, () => {
        tray(b, -0.14, 0.182, 0.02, 0.9, ['#8a4fa8', '#a566c0']);
        tray(b, 0.0, 0.182, 0.035, 0.9, ['#ffd45a', '#f0a53a']);
        tray(b, 0.14, 0.182, 0.02, 0.9, ['#d8344a', '#e8604a']);
        basket(b, -0.1, 0.24, 0.95, '#8fbf45');
        basket(b, 0.09, 0.25, 0.85, '#e8c98a');
      });
      right(b, () => {
        ['#8e3b7a', '#e6b04a', '#3f6fa0', '#c9543f'].forEach((c, k) => bolt(b, -0.16 + k * 0.066, 0.182 + (k % 2) * 0.003, 0, Math.PI / 2, 0.18, 0.031, c, CREAM));
        metal(b, '#d9963f');
        b.move(0.15, 0.182, 0.015, () => b.lathe([[0.03, 0], [0.066, 0.045], [0.052, 0.085], [0.062, 0.1], [0.05, 0.1], [0.04, 0.08], [0, 0.03]], 11));
        for (const [x, r] of [[-0.12, 0.036], [0.0, 0.045], [0.12, 0.036]]) { b.use(ROPE, { vary: 0, snow: 0 }).tube([[x, 0.43, 0.16], [x, 0.4 - r, 0.162]], 0.004, 3); metal(b, '#d9963f'); b.move(x, 0.38 - r, 0.166, () => b.pitch(Math.PI / 2, () => b.lathe([[r, -0.006], [r * 0.9, 0.006], [r * 0.4, 0.004], [0, 0.012]], 10))); }
      });
      // Devant, à droite : les lingots de cuivre et les ballots prêts à partir.
      for (let k = 0; k < 4; k++) ingot(b, 0.41, 0.042 + k * 0.026, 0.5, 0.35 + (k % 2) * 0.32, 0.1);
      bale(b, 0.575, 0.012, 0.4, -0.15, [0.14, 0.11, 0.17], '#efe2c6');
      amphora(b, 0.29, 0.0, 0.6, 0.9, '#c8703f', 0, 9);
      // À gauche, la table du changeur.
      b.move(-0.36, 0, 0.52, () => b.turn(0.45, () => {
        trestle(b, 0.25, 0.14, 0.13, ['#8e5f3a', '#a5764a']);
        both((s) => b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.4 }).face([[-0.035 + s * 0.06, 0.154, 0.074], [0.035 + s * 0.06, 0.154, 0.074], [0.035 + s * 0.06, 0.154, -0.074], [-0.035 + s * 0.06, 0.154, -0.074]]).face([[-0.035 + s * 0.06, 0.09, 0.074], [0.035 + s * 0.06, 0.09, 0.074], [0.035 + s * 0.06, 0.154, 0.074], [-0.035 + s * 0.06, 0.154, 0.074]]));
        for (const [x, z, n] of [[-0.085, 0.01, 4], [-0.03, -0.02, 6], [-0.02, 0.035, 2], [0.05, 0.0, 5], [0.095, 0.03, 3]]) stack(b, x, 0.155, z, n, 0.024, '#dba552');
      }));
      jar(b, -0.55, 0.42, 1.1, '#d9b27a');
    },
    decor: (b) => {
      both((s) => bunting(b, [0, 1.1, ridge + 0.02], s < 0 ? [-0.62, 0.46, 0.36] : [0.625, 0.46, 0.345], 0.07, 9));
    },
  };
})();

// ------------------------------------------------ marché, médiéval (3)

/** Un tonneau debout, cerclé de fer. */
function cask(b: Builder, x: number, y: number, z: number, s: number, hoop = '#5d5a57', wood = '#b07b48'): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use(wood, { vary: 0.05, snow: 0.6 }).lathe([[0.06, 0], [0.076, 0.06], [0.076, 0.11], [0.06, 0.17], [0.052, 0.17], [0.05, 0.158], [0, 0.158]], 8);
    b.use(hoop, { vary: 0.03, snow: 0.4 });
    for (const [y0, r0, r1] of [[0.022, 0.069, 0.0745], [0.128, 0.0745, 0.069]]) b.lathe([[r0, y0], [r0 + 0.004, y0 + 0.001], [r1 + 0.004, y0 + 0.022], [r1, y0 + 0.023]], 8);
  }));
}
/** Une meule de fromage, sa croûte de cire ; `cut` : la part déjà vendue, en tours. */
function cheese(b: Builder, x: number, y: number, z: number, r: number, h: number, rind: string, cut = 0, yaw = 0): void {
  const n = 10;
  const rim = Array.from({ length: n + 1 }, (_, k): Flat => { const a = yaw + (k / n) * (1 - cut) * TAU; return [Math.sin(a) * r, Math.cos(a) * r]; });
  b.move(x, y, z, () => {
    b.use(rind, { vary: 0.04, snow: 0.4 });
    for (let k = 0; k < n; k++) { const [p, q] = [rim[k], rim[k + 1]]; b.face([[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], h, q[1]], [p[0], h, p[1]]]); }
    b.use(cut ? '#ffdf86' : mix(rind, '#fff1c0', 0.3), { vary: 0.02, snow: 0.4 });
    for (let k = 0; k < n; k++) b.face([[0, h, 0], [rim[k][0], h, rim[k][1]], [rim[k + 1][0], h, rim[k + 1][1]]]);
    if (cut) for (const [p, q] of [[[0, 0], rim[0]], [rim[n], [0, 0]]] as Array<[Flat, Flat]>) b.face([[p[0], 0, p[1]], [q[0], 0, q[1]], [q[0], h, q[1]], [p[0], h, p[1]]]);
  });
}
const loaf = (b: Builder, x: number, y: number, z: number, yaw: number, s = 1, color = '#d9954a'): void => {
  b.use(color, { vary: 0.07, snow: 0.3 }).move(x, y + 0.02 * s, z, () => b.turn(yaw, () => { b.size(1, 1, 0.62, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.055 * s], [0.026 * s, -0.045 * s], [0.034 * s, 0], [0.026 * s, 0.045 * s], [0, 0.055 * s]], 7))); }));
};
/** Un poteau d'étal en chêne, sa pomme dorée. */
const oakPost = (b: Builder) => (x: number, z: number, y: number): void => {
  b.use('#8a5c3b', { vary: 0.05, snow: 0.2 }).move(x, -0.22, z, () => b.box(0.034, y + 0.22, 0.034, { bevel: 0 }));
  b.use('#f2b632', { glow: 1, vary: 0, snow: 0.3 }).move(x, y + 0.014, z, () => b.ball(0.024, 0.024, 0.024, { detail: 0 }));
};
/** Le florin : une croix de quatre feuilles. */
const florin = (b: Builder, r: number) => (): void => { for (let k = 0; k < 4; k++) b.roll((k * TAU) / 4, () => b.face([[0, r * 0.04, 0.006], [r * 0.24, r * 0.4, 0.006], [0, r * 0.7, 0.006], [-r * 0.24, r * 0.4, 0.006]])); };

/** La halle : un plancher de pierre ouvert à tous les vents, une forêt de poteaux, deux toits de tuile l'un sur l'autre. */
const halle: Scheme = (() => {
  const [z0, w, d, floor, eave] = [-0.36, 0.82, 0.43, 0.062, 0.41];
  const skirt = pans(0.93, 0.7, eave, 0.6, 0.018, 0.56, 0.33);
  const loft2 = slopes(0.84, 0.48, 0.765, 1.1, 0.03);
  const cols = [-0.385, -0.145, 0.145, 0.385];
  const ridge = 1.1;
  const hips = (b: Builder, four: readonly Spot[], n: number): void => four.forEach((s) => coping(b, (f) => { const p = s(0, f); return [p[0], p[1] + 0.012, p[2]]; }, n, 0.021, (k) => b.use(TILE[k % 2 ? 0 : 2], { vary: 0.05 })));
  return {
    base: (b) => {
      ground(b, YARD, 5, '#b59a70');
      b.move(0, 0, z0, () => {
        b.use('#9b8f7c', { vary: 0.02, snow: 0.6 });
        loft(b, oblong(w + 0.06, d + 0.05, 0.03), [[0, -0.3], [0, 0.045]], false);
        b.use('#cdc0a8', { vary: 0.02, snow: 0.7 });
        loft(b, oblong(w + 0.06, d + 0.05, 0.03), [[0.007, 0.043], [0.007, 0.055], [-0.006, floor]]);
        walls(b, w + 0.06, d + 0.05, (len) => blocks(b, sheer(len - 0.07, -0.05, 0.042), 1, 0.13, (_, k) => b.use(ASHLAR[k % 3], { vary: 0.06, snow: 0.6 }), { depth: 0.012 }));
      });
      // Le pavé de la place.
      const stones: Array<readonly [number, number, number]> = [];
      for (let k = 0; k < 10; k++) { const [i, j] = [k % 4, Math.floor(k / 4)]; stones.push([(i - 1.5) * 0.115 + (j % 2) * 0.05 + (b.random() - 0.5) * 0.02, 0.0 + j * 0.135 + (b.random() - 0.5) * 0.02, 0.048 + b.random() * 0.012]); }
      stones.forEach(([x, z, r], k) => b.use(ASHLAR[k % 3], { vary: 0.05, snow: 0.8 }).move(x, 0.024, z, () => b.turn(b.random() * 0.4, () => loft(b, oblong(r * 2.1, r * 1.8, r * 0.5), [[0, 0], [0, 0.014], [-0.008, 0.02]]))));
    },
    walls: (b) => b.move(0, 0, z0, () => {
      // Les poteaux sur leurs dés de pierre, les aisseliers, la sablière.
      const post = (x: number, z: number): void => {
        b.use('#a99e8a', { vary: 0.05, snow: 0.5 }).move(x, floor - 0.01, z, () => b.box(0.066, 0.04, 0.066, { bevel: 0, taper: 0.8 }));
        b.use('#8a5c3b', { vary: 0.05, snow: 0.2 }).move(x, floor + 0.028, z, () => b.box(0.044, eave - floor - 0.02, 0.044, { bevel: 0 }));
      };
      for (const x of cols) both((s) => post(x, s * 0.185));
      both((s) => post(s * 0.385, 0));
      b.use('#7a5034', { vary: 0.05, snow: 0.2 });
      both((s) => { b.move(0, eave - 0.02, s * 0.185, () => b.box(w, 0.046, 0.05, { bevel: 0 })); b.move(s * 0.385, eave - 0.018, 0, () => b.box(0.05, 0.042, 0.33, { bevel: 0 })); });
      for (const x of cols) both((s) => { if (Math.abs(x + s * 0.09) < 0.4) both((q) => { if (q > 0) bar(b, [x + s * 0.012, eave - 0.115, 0.185], [x + s * 0.09, eave - 0.012, 0.185], 0.026, 0.026); }); });
      // Derrière, un mur bas à colombages ferme la halle.
      b.move(0, 0, -0.185, () => {
        b.use(PLASTER, { vary: 0.015, snow: 0.2 });
        loft(b, oblong(0.73, 0.03, 0.002), [[0, floor], [0, 0.27]], false);
        b.turn(Math.PI, () => b.move(0, 0, 0.015, () => framed(b, 0.74, floor, 0.275, 6, { t: 0.03, brace: 'cross' })));
        b.use('#7a5034', { vary: 0.04, snow: 0.3 }).move(0, 0.265, 0, () => b.box(0.76, 0.022, 0.066, { bevel: 0 }));
      });
      // L'étage : le grenier de la halle, ses fenêtres éclairées.
      b.use(PLASTER, { vary: 0.015, snow: 0.2 });
      loft(b, oblong(0.7, 0.32, 0.004), [[0, 0.56], [0, 0.82]], false);
      walls(b, 0.7, 0.32, (len, side) => {
        framed(b, len + 0.02, 0.575, 0.81, side % 2 ? 2 : 6, { t: 0.026, brace: side % 2 ? 'none' : 'ends' });
        for (const x of side % 2 ? [0.075, -0.075] : [-0.057, 0.057, -0.172, 0.172]) b.move(x, 0.632, 0.012, () => sash(b, 0.062, 0.11, { frame: OAK, lit: true, bars: [1, 1], edge: 0.01 }));
      });
    }),
    roof: (b) => {
      b.move(0, 0, z0, () => {
        skirt.forEach((s, q) => tiles(b, s, { rows: 4, wide: 0.084, paint: glazed(b, TILE, 2), under: q === 2 ? '#5a4132' : '#4b352a' }));
        for (const s of loft2) tiles(b, s, { rows: 5, wide: 0.072, paint: glazed(b, TILE, 2) });
        hips(b, skirt, 3);
        // Les rives du grand toit, et ses deux pignons à colombages.
        both((q) => {
          for (const s of loft2) { const u = (s === loft2[0]) === q > 0 ? 1 : 0; b.use('#7a5034', { vary: 0.04, snow: 0.4 }).tube([-0.02, 0.5, 1.0].map((v) => { const p = s(u, v); return [p[0] + q * 0.008, p[1] + 0.004, p[2]] as Vec3; }), 0.017, 4); }
          b.turn((q * Math.PI) / 2, () => b.move(0, 0, 0.35, () => {
            b.use(PLASTER, { vary: 0.015, snow: 0.2 }).face([[-0.17, 0.805, 0], [0.17, 0.805, 0], [0, 1.06, 0]]);
            b.use(OAK, { vary: 0.07, snow: 0.2 });
            timber(b, 0, 0.82, 0, 1.05, 0.026, 0.014); timber(b, -0.09, 0.92, 0.09, 0.92, 0.024, 0.012);
            both((k) => timber(b, k * 0.075, 0.82, k * 0.075, 0.93, 0.022, 0.013));
          }));
        });
        coping(b, (f) => [lerp(-0.43, 0.43, f), ridge + 0.012, 0], 8, 0.03, (k) => b.use(TILE[k % 2 ? 0 : 2], { vary: 0.05 }));
      });
      // Le porche où l'on pèse : un petit pignon qui avance au milieu.
      b.move(0, 0, -0.085, () => b.turn(Math.PI / 2, () => {
        for (const s of slopes(0.27, 0.42, 0.44, 0.665, 0.012)) tiles(b, s, { rows: 3, wide: 0.084, paint: (row) => (row === 1 ? team(b, 0) : b.use(TILE[Math.floor(b.random() * 3)], { vary: 0.07 })) });
        coping(b, (f) => [lerp(-0.14, 0.1, f), 0.672, 0], 4, 0.024, (k) => b.use(TILE[k % 2 ? 0 : 2], { vary: 0.05 }));
      }));
      left(b, () => booth(b, { post: oakPost(b), top: (w1, d1, h) => trestle(b, w1, d1, h, ['#c08a56', '#b27d4c', '#cc9863'], '#7a5034') }));
      right(b, () => booth(b, { post: oakPost(b), top: (w1, d1, h) => trestle(b, w1, d1, h, ['#c08a56', '#b27d4c', '#cc9863'], '#7a5034') }));
    },
    trade: (b) => {
      // Le pignon du porche, et la balance publique pendue à sa poutre.
      b.use(PLASTER, { vary: 0.015, snow: 0.2 }).face([[-0.165, 0.446, 0.02], [0.165, 0.446, 0.02], [0, 0.63, 0.02]]);
      b.use('#7a5034', { vary: 0.05, snow: 0.2 });
      b.move(0, 0.425, 0.018, () => b.box(0.4, 0.036, 0.04, { bevel: 0 }));
      b.move(0, 0, 0.021, () => { timber(b, 0, 0.455, 0, 0.61, 0.026, 0.012); both((s) => timber(b, s * 0.165, 0.45, 0, 0.632, 0.026, 0.014)); });
      both((s) => { b.use('#7a5034', { vary: 0.05, snow: 0.2 }); b.move(s * 0.145, 0.425, -0.075, () => b.box(0.036, 0.034, 0.18, { bevel: 0 })); bar(b, [s * 0.145, 0.27, -0.158], [s * 0.145, 0.43, -0.01], 0.028, 0.028, [1, 0, 0]); });
      b.move(0, 0.36, 0.045, () => {
        b.use('#4a4a50', { glow: 1, vary: 0, snow: 0 }).tube([[0, 0.075, 0], [0, 0.0, 0]], 0.007, 4);
        balance(b, 0.17, {
          lean: 0.022, t: 0.013, drop: 0.15, pan: 0.07,
          beam: () => metal(b, '#5b5f6a'), line: () => b.use('#4a4a50', { vary: 0, snow: 0 }), dish: () => metal(b, '#f0b03a'),
          load: (s) => { if (s > 0) for (const [x, z, h, r] of [[-0.018, 0, 0.05, 0.02], [0.022, 0.008, 0.035, 0.016]] as const) { metal(b, '#5b5f6a'); b.move(x, 0, z, () => b.lathe([[r, -0.005], [r * 0.9, h], [r * 0.4, h + 0.004], [r * 0.4, h + 0.012], [0, h + 0.014]], 7)); } else b.size(0.62, 0.62, 0.62, () => sack(b, 0, -0.012, 0, 0.95, '#f0cf72')); },
        });
      });
      // La pièce d'or au faîte.
      b.move(0, 0, z0, () => {
        b.use('#4a4a50', { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.036, ridge], [0.024, ridge + 0.05], [0.01, ridge + 0.06], [0.01, ridge + 0.12]], 7);
        b.move(0, ridge + 0.185, 0, () => coin(b, 0.115, '#f2b632', florin(b, 0.115)));
      });
      // Sous la halle, ce qui se vend au tonneau et au sac.
      b.move(0, floor, z0, () => {
        cask(b, -0.26, 0, 0.05, 1.1);
        sack(b, 0.21, 0, 0.09, 0.85, '#f0cf72'); sack(b, 0.27, 0, -0.06, 0.95, '#c9733a', '#d3b685');
        crate(b, 0.0, 0, -0.1, 0.1, [0.16, 0.1, 0.11]);
      });
      // À gauche, les fromages et le pain ; à droite, le drap, l'étain et les pommes.
      left(b, () => {
        cheese(b, -0.15, 0.182, 0.01, 0.055, 0.042, '#e9a63a', 0.2, 1.2);
          cheese(b, -0.045, 0.182, -0.02, 0.05, 0.036, '#f0c65a'); cheese(b, -0.045, 0.218, -0.02, 0.046, 0.034, '#e9a63a');
        loaf(b, 0.055, 0.182, 0.045, 0.3); loaf(b, 0.065, 0.182, -0.035, -0.2, 1.1, '#c9803c'); loaf(b, 0.06, 0.218, 0.005, 0.1, 0.95);
        tray(b, 0.16, 0.182, 0.01, 0.9, ['#d8344a', '#e8604a']);
        basket(b, 0.07, 0.25, 0.95, '#f0d9a8');
      });
      right(b, () => {
        ['#3f6fa0', '#efe2c6', '#7d4f96', '#5f8f4a'].forEach((c, k) => bolt(b, -0.16 + k * 0.066, 0.182 + (k % 2) * 0.003, 0, Math.PI / 2, 0.18, 0.031, c, '#f2d27a'));
        for (const [x, z, s] of [[0.115, 0.04, 1], [0.165, -0.03, 1.15]] as const) { metal(b, '#b9c3cc'); b.move(x, 0.182, z, () => b.size(s, s, s, () => b.lathe([[0.022, 0], [0.03, 0.02], [0.018, 0.05], [0.026, 0.07], [0.018, 0.07], [0, 0.03]], 8))); }
      });
      // Devant, à droite : la laine et les tonneaux qui partent ; à gauche, les choux et le blé.
      bale(b, 0.57, 0.014, 0.37, -0.35, [0.17, 0.11, 0.13], '#f2e6cc');
      bale(b, 0.56, 0.124, 0.37, -0.2, [0.14, 0.09, 0.11], '#e6d3ae');
      cask(b, 0.42, 0.012, 0.52, 0.95);
      sack(b, 0.3, 0.02, 0.58, 0.72, '#f0cf72');
      cageot(b, -0.38, 0.022, 0.55, ['#8fbf45', '#a9d65c'], { w: 0.17, d: 0.13, r: 0.034, tilt: 0.16 });
      cageot(b, -0.54, 0.022, 0.41, ['#e8823a', '#f09a4a'], { w: 0.15, d: 0.12, r: 0.03, tilt: 0.16 });
      sheaf(b, -0.66, 0.0, 0.22, 0.85);
    },
    decor: (b) => {
      both((s) => bunting(b, [s * 0.1, 1.07, z0 + 0.04], s < 0 ? [-0.61, 0.46, 0.36] : [0.61, 0.46, 0.345], 0.07, 9));
    },
  };
})();

// ----------------------------------------------- marché, industriel (4)

/** Une colonnette de fonte, sa bague de cuivre. */
function castIron(b: Builder, h: number, r = 0.013, around = 7): void {
  b.use(IRON, { vary: 0.02, snow: 0.2 }).lathe([[r * 2, 0], [r * 1.9, 0.03], [r * 1.05, 0.042], [r * 0.9, h - 0.045], [r * 2.1, h - 0.01], [r * 2.1, h]], around);
  metal(b, '#d98a52');
  b.lathe([[r * 1.1, h - 0.07], [r * 1.6, h - 0.064], [r * 1.6, h - 0.05], [r * 1.1, h - 0.044]], around);
}
const ironPost = (b: Builder) => (x: number, z: number, y: number): void => {
  b.use(IRON, { vary: 0.02, snow: 0.2 }).move(x, 0, z, () => b.lathe([[0.024, -0.22], [0.022, 0.05], [0.012, 0.062], [0.012, y]], 7));
  metal(b, '#d98a52');
  b.move(x, y + 0.012, z, () => b.ball(0.022, 0.024, 0.022, { detail: 0 }));
};
/** Un comptoir de marbre sur deux pieds de fonte. */
const marble = (b: Builder, w: number, d: number, h: number): void => {
  b.use(IRON, { vary: 0.02, snow: 0.2 });
  both((s) => { both((q) => bar(b, [s * w * 0.4, -0.12, q * d * 0.44], [s * w * 0.4, h, q * d * 0.16], 0.018, 0.018, [1, 0, 0])); });
  b.use('#c79a66', { vary: 0.04, snow: 0.4 }).move(0, h - 0.028, 0, () => b.box(w * 0.94, 0.028, d * 0.9, { bevel: 0 }));
  b.use('#fbf3e2', { vary: 0.01, snow: 0.6 }).move(0, h, 0, () => b.box(w, 0.022, d, { bevel: 0 }));
};
/** Une boîte de conserve : le fer-blanc et son étiquette. */
function tin(b: Builder, x: number, y: number, z: number, label: string | null, r = 0.024, h = 0.052): void {
  b.move(x, y, z, () => {
    metal(b, '#c4ccd4');
    b.lathe([[r, 0], [r, h], [r * 0.86, h], [r * 0.86, h - 0.004], [0, h - 0.004]], 8);
    b.use(label ?? WHITE, { tint: label ? 0 : 1, vary: 0.02, snow: 0.2 }).lathe([[r * 1.05, h * 0.2], [r * 1.05, h * 0.8]], 8);
  });
}
const bottle = (b: Builder, x: number, y: number, z: number, color: string, s = 1): void => void b.use(color, { glow: 1, vary: 0.05, snow: 0.1 }).move(x, y, z, () => b.lathe([[0.017 * s, 0], [0.017 * s, 0.045 * s], [0.006 * s, 0.062 * s], [0.007 * s, 0.084 * s], [0, 0.084 * s]], 7));
/** Une verrière en éventail au-dessus d'une arche : z = 0, la naissance en y = 0. */
function fanlight(b: Builder, r: number, n: number, glow: (k: number) => boolean): void {
  const at = (f: number, k: number, z = 0): Vec3 => { const a = (k / n) * Math.PI; return [Math.cos(a) * r * f, Math.sin(a) * r * f, z]; };
  for (let k = 0; k < n; k++) for (const [p, q] of [[0.36, 1], [0, 0.36]]) {
    const on = glow(k) === q > 0.5;
    b.use(on ? LAMP : GLASS, { glow: on ? 2 : 1, vary: 0.04, snow: 0 }).face(p ? [at(p, k), at(q, k), at(q, k + 1), at(p, k + 1)] : [at(0, 0), at(q, k), at(q, k + 1)]);
  }
  b.use(IRON, { vary: 0.02, snow: 0.2 });
  for (let k = 0; k <= n; k++) { const a = (k / n) * Math.PI; b.roll(a - Math.PI / 2, () => b.face(box(0.013, r).map(([x, y]): Vec3 => [x, y, 0.005]))); }
  for (let k = 0; k < n; k++) b.face([at(0.33, k, 0.007), at(0.41, k, 0.007), at(0.41, k + 1, 0.007), at(0.33, k + 1, 0.007)]);
}
/** Le diable du quai : deux montants, deux roues, sa caisse. */
function handTruck(b: Builder, x: number, z: number, yaw: number): void {
  b.move(x, 0, z, () => b.turn(yaw, () => {
    b.use('#8a5c3b', { vary: 0.04, snow: 0.3 });
    both((s) => bar(b, [s * 0.055, 0.045, 0], [s * 0.05, 0.37, -0.14], 0.018, 0.018, [1, 0, 0]));
    for (const f of [0.35, 0.65, 0.92]) bar(b, [-0.05, 0.045 + f * 0.325, -f * 0.14], [0.05, 0.045 + f * 0.325, -f * 0.14], 0.014, 0.014);
    b.use(IRON, { vary: 0.02, snow: 0.3 }).move(0, 0.032, 0.045, () => b.box(0.14, 0.012, 0.11, { bevel: 0 }));
    both((s) => b.move(s * 0.078, 0.052, -0.012, () => b.roll(Math.PI / 2, () => { b.use(IRON, { vary: 0, snow: 0.2 }).lathe([[0, -0.009], [0.042, -0.009], [0.042, 0.009], [0, 0.009]], 9); })));
    b.move(0, 0.045, 0.052, () => b.pitch(-0.2, () => { crate(b, 0, 0, 0, 0, [0.13, 0.12, 0.09]); crate(b, 0.005, 0.12, 0, 0.12, [0.1, 0.08, 0.08], '#cf9f68'); }));
  }));
}

/** Les halles : une nef de verre et de fonte entre deux bas-côtés d'ardoise, l'horloge au sommet, et la balance qui la porte. */
const arcade: Scheme = (() => {
  const [z0, w, d, floor, spring, r] = [-0.35, 0.9, 0.53, 0.09, 0.6, 0.235];
  const [zf, zb] = [-0.115, -0.585];
  const aisles: Spot[] = [
    pan([0.475, 0.425, zf + 0.045], [0.475, 0.425, zb - 0.035], [r, 0.585, zb - 0.035], [r, 0.585, zf + 0.045]),
    pan([-0.475, 0.425, zb - 0.035], [-0.475, 0.425, zf + 0.045], [-r, 0.585, zf + 0.045], [-r, 0.585, zb - 0.035]),
  ];
  const long = zf - zb + 0.08;
  // Le berceau, dans un repère où il court le long de x.
  const nave: Spot = (u, v) => { const a = (v - 0.5) * Math.PI; return [(u - 0.5) * long, spring + Math.cos(a) * r, -Math.sin(a) * r]; };
  return {
    base: (b) => {
      ground(b, YARD, 4, '#b9a68c');
      b.move(0, 0, z0, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.3 });
        loft(b, oblong(w, d, 0.02), [[0, -0.3], [0, 0.062]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.7 });
        loft(b, oblong(w, d, 0.02), [[0, 0.058], [0.012, 0.062], [0.012, 0.082], [0.004, floor]]);
        walls(b, w, d, (len) => bricks(b, len - 0.05, -0.06, 0.12, KILN, 0.4, 0.066, 0.031));
      });
      // Le nez du quai : une lisse de bois rayée, trois tampons, deux marches au milieu.
      for (let k = 0; k < 12; k++) if (Math.abs(k - 5.5) > 2) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02, snow: 0.4 }).move((k - 5.5) * 0.076, 0.03, z0 + d / 2 + 0.018, () => b.box(0.076, 0.04, 0.026, { bevel: 0 }));
      b.use(DRESSED, { vary: 0.03, snow: 0.6 });
      b.move(0, -0.1, z0 + d / 2 + 0.03, () => b.box(0.3, 0.162, 0.06, { bevel: 0.008 }));
      b.move(0, -0.1, z0 + d / 2 + 0.085, () => b.box(0.34, 0.135, 0.07, { bevel: 0.008 }));
      // Le pavé, en rangs serrés.
      for (let j = 0; j < 4; j++) for (let k = 0; k < 4 - (j % 2); k++) b.use(['#cbb9a0', '#bba88e', '#d8c9b0'][(k + j * 2) % 3], { vary: 0.04, snow: 0.8 }).move((k - (3 - (j % 2)) / 2) * 0.12, 0.024, 0.09 + j * 0.105, () => loft(b, oblong(0.105, 0.086, 0.012), [[0, 0], [0, 0.012], [-0.007, 0.017]]));
    },
    walls: (b) => {
      // Trois murs de brique, leurs fenêtres en arche ; la façade n'est que de fonte.
      b.use(BRICK, { vary: 0.012, snow: 0.2 });
      b.move(0, 0, zb + 0.015, () => loft(b, oblong(0.86, 0.03, 0.002), [[0, floor], [0, 0.43]], false));
      b.move(0, 0, zb + 0.015, () => loft(b, oblong(r * 2, 0.03, 0.002), [[0, 0.42], [0, spring]], false));
      for (const a of [0, Math.PI]) b.move(0, 0, zb + 0.015, () => b.turn(a, () => b.face([[-0.43, 0.425, 0.0149], [0.43, 0.425, 0.0149], [0.235, 0.578, 0.0149], [-0.235, 0.578, 0.0149]])));
      both((s) => b.move(s * 0.415, 0, (zf + zb) / 2 - 0.02, () => loft(b, oblong(0.03, zf - zb - 0.04, 0.002), [[0, floor], [0, 0.445]], false)));
      b.move(0, 0, zb, () => b.turn(Math.PI, () => {
        bricks(b, 0.84, floor + 0.01, 0.31, KILN, 0.2, 0.066, 0.031);
        for (const x of [-0.31, 0.31]) b.move(x, 0.175, 0.002, () => sash(b, 0.105, 0.19, { frame: DRESSED, lit: true, round: true, bars: [1, 2], edge: 0.018 }));
        // La porte des livraisons, à la couleur du joueur.
        b.use(DRESSED, { vary: 0.02, snow: 0.3 });
        plate(b, arch(0.28, 0.36, 8, 0, floor), 0.02);
        b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.1 }).face(arch(0.225, 0.325, 8, 0, floor).map(([x, y]): Vec3 => [x, y, 0.023]));
        b.use(IRON, { snow: 0, vary: 0 });
        b.face(box(0.008, 0.32, 0, floor).map(([x, y]): Vec3 => [x, y, 0.026]));
        for (const y of [0.15, 0.27]) b.face(box(0.2, 0.018, 0, y).map(([x, y1]): Vec3 => [x, y1, 0.0275]));
        b.move(0, spring, 0.003, () => fanlight(b, r * 0.93, 6, (k) => k > 1 && k < 4));
        b.use(DRESSED, { vary: 0.02, snow: 0.3 });
        plate(b, box(r * 2 + 0.03, 0.028, 0, spring - 0.03), 0.018);
      }));
      both((s) => b.turn((s * Math.PI) / 2, () => b.move(0, 0, 0.43, () => {
        for (const k of [-1, 0, 1]) b.move(-s * z0 + k * 0.148, 0.165, 0.002, () => sash(b, 0.082, 0.19, { frame: DRESSED, lit: k === 0, round: true, bars: [1, 2], edge: 0.016 }));
      })));
      // La fonte : quatre colonnettes, la poutre, les arcs, et l'éventail de verre de l'arche.
      for (const x of [-0.415, -r, r, 0.415]) b.move(x, floor, zf, () => castIron(b, (Math.abs(x) > 0.3 ? 0.435 : spring) - floor));
      b.use(IRON, { vary: 0.02, snow: 0.2 });
      both((s) => {
        bar(b, [s * 0.44, 0.435, zf], [s * r, 0.575, zf], 0.026, 0.03);
        for (const [x, q, y, h] of [[0.415, -1, 0.42, 0.09], [r, 1, 0.5, 0.09], [r, -1, spring - 0.01, 0.11]]) b.tube([0, 0.33, 0.67, 1].map((f): Vec3 => { const a = (f * Math.PI) / 2; return [s * (x + q * h * (1 - Math.cos(a))), y - h * (1 - Math.sin(a)), zf]; }), 0.008, 4);
      });
      b.move(0, spring - 0.026, zf, () => b.box(r * 2 + 0.05, 0.034, 0.036, { bevel: 0 }));
      b.move(0, spring, zf + 0.012, () => fanlight(b, r * 0.93, 6, (k) => k > 1 && k < 4));
      for (let k = 0; k < 6; k++) flap(b, [(k / 6 - 0.5) * r * 1.9, spring - 0.026, zf + 0.02], [((k + 1) / 6 - 0.5) * r * 1.9, spring - 0.026, zf + 0.02], 0.055, () => (k % 2 ? cream(b, 0.004) : team(b, 0.004)));
    },
    roof: (b) => {
      for (const s of aisles) {
        tiles(b, s, { rows: 4, wide: 0.08, paint: glazed(b, SLATE, 2) });
        b.use(COPPER, { vary: 0.03, snow: 0.5 }).tube([over(s, 0, 0, 0.012), over(s, 1, 0, 0.012)], 0.014, 5);
        for (const u of [0, 1]) b.tube([over(s, u, 0, 0.012), over(s, u, 1, 0.012)], 0.013, 4);
      }
      b.move(0, 0, (zf + zb) / 2, () => b.turn(Math.PI / 2, () => {
        shell(b, nave, 7, 8, 0.012, (i, j) => (j > 1 && j < 6 ? b.use(i === 3 && (j === 3 || j === 4) ? LAMP : GLASS, { glow: i === 3 && (j === 3 || j === 4) ? 2 : 1, vary: 0.05, snow: 0.3 }) : i % 2 ? cream(b, 0) : team(b, 0)), () => b.use(CREAM, { vary: 0.02, snow: 0 }));
        b.use(IRON, { vary: 0.03, snow: 0.3 });
        for (const [u, t] of [[0, 0.016], [2 / 7, 0.007], [3.5 / 7, 0.007], [5 / 7, 0.007], [1, 0.016]]) b.tube(Array.from({ length: 9 }, (_, j) => over(nave, u, j / 8, 0.003)), t, 4);
        for (const v of [0.25, 0.5, 0.75]) b.tube([over(nave, 0, v, 0.004), over(nave, 1, v, 0.004)], v === 0.5 ? 0.014 : 0.009, 4);
      }));
      left(b, () => booth(b, { post: ironPost(b), top: (w1, d1, h) => marble(b, w1, d1, h) }));
      right(b, () => booth(b, { post: ironPost(b), top: (w1, d1, h) => marble(b, w1, d1, h) }));
    },
    trade: (b) => {
      // L'horloge au sommet de l'arche, et la grande balance dont elle est le pied.
      const top = spring + r;
      b.move(0, 0, zf - 0.02, () => {
        b.use(DRESSED, { vary: 0.02, snow: 0.5 });
        loft(b, oblong(0.2, 0.1, 0.01), [[0.01, top - 0.05], [0.01, top + 0.012], [-0.012, top + 0.022], [-0.03, top + 0.06]]);
        b.move(0, top + 0.13, 0, () => {
          b.pitch(Math.PI / 2, () => { b.use(COPPER, { vary: 0.03, snow: 0.5 }).lathe([[0.112, -0.045], [0.122, -0.035], [0.122, 0.035], [0.112, 0.045]], 18); });
          for (const a of [0, Math.PI]) b.turn(a, () => b.move(0, 0, 0.036, () => clock(b, 0.113, 0.42)));
        });
        b.use(COPPER, { vary: 0.03, snow: 0.5 }).lathe([[0.034, top + 0.235], [0.03, top + 0.262], [0.014, top + 0.28], [0.012, top + 0.32]], 8);
        b.move(0, top + 0.335, 0, () => {
          balance(b, 0.255, {
            lean: 0.028, t: 0.019, drop: 0.19, pan: 0.088,
            beam: () => metal(b, '#e0a840'), line: () => b.use('#6a4a2c', { vary: 0, snow: 0 }), dish: () => metal(b, '#e8b24c'),
            load: (s) => { if (s < 0) for (const [x, z, n] of [[-0.026, 0, 4], [0.026, 0.012, 3]] as const) stack(b, x, -0.008, z, n, 0.026, '#dfe6ec'); else crate(b, 0, -0.008, 0, 0.4, [0.075, 0.06, 0.06]); },
          });
          metal(b, '#e0a840');
          b.lathe([[0.03, -0.02], [0.03, 0.022], [0.012, 0.03], [0.02, 0.05], [0, 0.075]], 8);
        });
      });
      // Sous la nef : des caisses empilées, un tonneau, des sacs de café.
      b.move(0, floor, -0.35, () => {
        crate(b, -0.1, 0, -0.09, 0.1, [0.17, 0.13, 0.13]); crate(b, 0.09, 0, -0.1, -0.08, [0.15, 0.12, 0.13], '#cf9f68'); crate(b, -0.02, 0.13, -0.09, 0.25, [0.14, 0.11, 0.12], '#e2bd88');
        sack(b, 0.31, 0, 0.07, 0.95, '#7a4a2c', '#d3b685'); sack(b, 0.33, 0, -0.07, 0.95, '#f0cf72', '#e4cfa6');
        cask(b, -0.32, 0, 0.05, 1.1, '#3d4a4c', '#b9794a');
      });
      // À gauche, les conserves et les bouteilles ; à droite, le cuivre, la faïence et l'étoffe.
      left(b, () => {
        for (const [x, y, z, l] of [[-0.17, 0, 0.02, null], [-0.115, 0, 0.02, '#f2c14a'], [-0.06, 0, 0.02, null], [-0.142, 0.052, 0.02, '#f2c14a'], [-0.087, 0.052, 0.02, null], [-0.115, 0.104, 0.02, '#4f9aa8']] as const) tin(b, x, 0.182 + y, z, l);
        ['#4f8f5a', '#7a4a8a', '#4f8f5a', '#d9a03a'].forEach((c, k) => bottle(b, 0.01 + k * 0.045, 0.182, -0.035 + (k % 2) * 0.05, c, 1.1));
        tray(b, 0.175, 0.182, 0.035, 0.75, ['#ffb03a', '#f59a2a'], () => metal(b, '#c4ccd4'));
      });
      right(b, () => {
        ['#4f6f9a', '#efe2c6', '#b8503f'].forEach((c, k) => bolt(b, -0.165 + k * 0.066, 0.182 + (k % 2) * 0.003, 0, Math.PI / 2, 0.18, 0.031, c, '#e8c46a'));
        for (const [x, z, s, c] of [[0.06, 0.03, 1, '#d98a52'], [0.145, 0.0, 1.25, '#d98a52']] as const) b.move(x, 0.182, z, () => b.size(s, s, s, () => {
          metal(b, c);
          b.lathe([[0.02, 0], [0.034, 0.018], [0.028, 0.045], [0.012, 0.056], [0.006, 0.066], [0, 0.068]], 8);
          b.tube([[0.03, 0.02, 0], [0.048, 0.034, 0], [0.056, 0.052, 0]], [0.009, 0.006, 0.005], 4);
          b.tube([[-0.028, 0.044, 0], [-0.05, 0.038, 0], [-0.032, 0.014, 0]], 0.004, 3);
        }));
      });
      // Devant : le diable et sa charge à gauche, la malle et les caisses du départ à droite.
      handTruck(b, -0.47, 0.46, 0.5);
      crate(b, 0.55, 0.012, 0.36, -0.3, [0.17, 0.13, 0.14]);
      crate(b, 0.56, 0.142, 0.36, -0.1, [0.13, 0.1, 0.11], '#cf9f68');
      crate(b, 0.44, 0.012, 0.49, -0.55, [0.15, 0.11, 0.12], '#e2bd88');
    },
    decor: (b) => {
      gaslight(b, -0.33, 0.6, 0.36);
      gaslight(b, 0.33, 0.61, 0.36);
      both((s) => bunting(b, [s * 0.09, 0.92, zf + 0.03], s < 0 ? [-0.61, 0.46, 0.36] : [0.61, 0.46, 0.345], 0.06, 8, () => b.use(IRON, { vary: 0, snow: 0.2 })));
    },
  };
})();

// ------------------------------------------------ marché, atomique (5)

/** Un pied d'étal en fuseau, un peu écarté, sa boule moutarde. */
const splayed = (b: Builder) => (x: number, z: number, y: number): void => {
  b.use(SHELLAC, { vary: 0.01, snow: 0.3 }).tube([[x * 0.84, -0.22, z * 0.6], [x * 0.87, 0, z * 0.7], [x, y, z]], [0.009, 0.01, 0.017], 6);
  b.use(MUSTARD, { vary: 0, snow: 0.4 }).move(x, y + 0.016, z, () => b.ball(0.024, 0.024, 0.024, { detail: 0 }));
};
/** Un comptoir de formica : le caisson de couleur, le plateau clair, le jonc de chrome. */
const formica = (color: string) => (b: Builder, w: number, d: number, h: number): void => {
  both((s) => b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[s * w * 0.36, -0.1, d * 0.2], [s * w * 0.4, h - 0.07, 0]], 0.009, 5));
  b.use(color, { vary: 0.02, snow: 0.2 });
  loft(b, oblong(w * 0.94, d * 0.86, 0.03, 2), [[-0.012, h - 0.085], [0, h]], false);
  b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 });
  loft(b, oblong(w, d, 0.035, 2), [[-0.004, h - 0.002], [0.003, h + 0.004], [0.003, h + 0.014], [-0.002, h + 0.02]], false);
  b.use(SHELLAC, { vary: 0.01, snow: 0.6 });
  loft(b, oblong(w, d, 0.035, 2), [[-0.002, h + 0.018], [-0.006, h + 0.022]]);
};
/** Le jeton des caisses : ses encoches claires, une étincelle au milieu ; il se lit des deux côtés. */
function token(b: Builder, r: number, color: string, heart: string, thick = r * 0.3): void {
  const n = 16;
  const at = (k: number, f: number, z: number): Vec3 => { const a = ((k + 0.5) / n) * TAU; return [Math.cos(a) * r * f, Math.sin(a) * r * f, z]; };
  for (const side of [0, Math.PI]) b.turn(side, () => {
    for (let k = 0; k < n; k++) {
      b.use(k % 4 < 2 ? color : CREAM, { vary: 0, snow: 0.3 });
      b.face([at(k, 0.7, thick / 2), at(k, 0.96, thick / 2), at(k + 1, 0.96, thick / 2), at(k + 1, 0.7, thick / 2)]);
      b.face([at(k, 0.96, thick / 2), at(k, 1, thick * 0.36), at(k + 1, 1, thick * 0.36), at(k + 1, 0.96, thick / 2)], 1.06);
      b.face([at(k, 1, thick * 0.36), at(k, 1, 0), at(k + 1, 1, 0), at(k + 1, 1, thick * 0.36)], 0.9);
    }
    b.use(heart, { vary: 0, snow: 0.1 }).face(Array.from({ length: n }, (_, k) => at(k, 0.72, thick * 0.4)));
    for (let k = 0; k < n; k++) b.use(mix(color, '#7a3f12', 0.25), { vary: 0, snow: 0 }).face([at(k, 0.72, thick * 0.4), at(k, 0.7, thick / 2), at(k + 1, 0.7, thick / 2), at(k + 1, 0.72, thick * 0.4)]);
    b.use('#fff6d8', { glow: 2, vary: 0, snow: 0 });
    for (let k = 0; k < 4; k++) b.roll((k * TAU) / 4, () => b.face([[0, 0, thick * 0.4 + 0.004], [r * 0.11, r * 0.11, thick * 0.4 + 0.004], [0, r * 0.58, thick * 0.4 + 0.004], [-r * 0.11, r * 0.11, thick * 0.4 + 0.004]]));
  });
}
/** La flèche de l'enseigne : elle fait le tour du jeton, de `a0` à `a1`, et montre la porte ; ses ampoules des deux côtés. */
function arrow(b: Builder, r: number, wide: number, a0: number, a1: number, thick: number): void {
  const n = 9;
  const at = (f: number, out: number, z: number): Vec3 => { const a = lerp(a0, a1, f); return [Math.cos(a) * (r + out), Math.sin(a) * (r + out), z]; };
  const t = thick / 2;
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
  for (let k = 0; k < n; k++) {
    const [p, q] = [k / n, (k + 1) / n];
    const w = (f: number): number => wide * (0.35 + f * 0.4);
    b.face([at(q, w(q), t), at(p, w(p), t), at(p, -w(p), t), at(q, -w(q), t)]).face([at(p, w(p), -t), at(q, w(q), -t), at(q, -w(q), -t), at(p, -w(p), -t)]);
    b.face([at(q, w(q), -t), at(p, w(p), -t), at(p, w(p), t), at(q, w(q), t)], 1.06).face([at(p, -w(p), -t), at(q, -w(q), -t), at(q, -w(q), t), at(p, -w(p), t)], 0.85);
  }
  b.face([at(0, wide * 0.35, t), at(0, wide * 0.35, -t), at(0, -wide * 0.35, -t), at(0, -wide * 0.35, t)]);
  const [p, m, q] = [at(1, wide * 1.6, 0), at(1 + 0.055 / ((a0 - a1) * r) * 1.6, 0, 0), at(1, -wide * 1.6, 0)];
  const lift = (v: Vec3, z: number): Vec3 => [v[0], v[1], z];
  b.face([lift(p, t), lift(q, t), lift(m, t)]).face([lift(q, -t), lift(p, -t), lift(m, -t)]);
  for (const [u, v] of [[p, q], [q, m], [m, p]]) b.face([lift(u, t), lift(u, -t), lift(v, -t), lift(v, t)], 0.9);
  b.use('#ffe6a8', { glow: 2, vary: 0, snow: 0 });
  for (let k = 0; k < 6; k++) both((s) => b.move(...at((k + 0.6) / 6.2, 0, s * t), () => b.ball(0.009, 0.009, 0.007, { detail: 0 })));
}
/** Un cadran de balance, face à +z : l'aiguille, les traits, le tour de chrome. */
function dial(b: Builder, r: number, needle: number, rim: string = CHROME): void {
  const line = (f: number): Flat[] => round(r * f, 16).map(([x, y]): Flat => [-x, y]);
  b.use(rim, { glow: 1, vary: 0, snow: 0.2 });
  plate(b, line(1), r * 0.2);
  b.use('#fffaf0', { snow: 0, vary: 0 }).face(line(0.86).map(([x, y]): Vec3 => [x, y, r * 0.2 + 0.002]));
  b.use(DARK, { snow: 0, vary: 0 });
  for (let k = -3; k <= 3; k++) b.roll(k * 0.72, () => b.face(box(r * 0.07, r * 0.17, 0, r * 0.6).map(([x, y]): Vec3 => [x, y, r * 0.2 + 0.004])));
  b.use(WHITE, { tint: 1, snow: 0, vary: 0 }).roll(needle, () => b.face([[-r * 0.08, -r * 0.1, r * 0.2 + 0.006], [r * 0.08, -r * 0.1, r * 0.2 + 0.006], [0, r * 0.7, r * 0.2 + 0.006]]));
}
/** Le chariot : panier de fil chromé, poignée à la couleur du joueur, les courses dedans. */
function trolley(b: Builder, x: number, z: number, yaw: number): void {
  b.move(x, 0.03, z, () => b.turn(yaw, () => {
    b.use(CHROME, { glow: 1, vary: 0.02, snow: 0.2 });
    both((s) => { b.tube([[s * 0.045, 0.024, 0.075], [s * 0.05, 0.03, -0.07], [s * 0.056, 0.17, -0.085], [s * 0.056, 0.2, -0.105]], 0.0065, 4); });
    b.move(0, 0.085, 0, () => loft(b, oblong(0.1, 0.15, 0.012), [[0, 0], [0.016, 0.085], [0.008, 0.085], [-0.006, 0.02]]));
    b.use('#8d989e', { vary: 0, snow: 0 });
    b.move(0, 0.085, 0, () => walls(b, 0.115, 0.165, (len) => { for (const y of [0.026, 0.054]) b.face(box(len * 0.92, 0.008, 0, y).map(([p, q]): Vec3 => [p, q, 0.0055])); }));
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).tube([[-0.066, 0.2, -0.105], [0.066, 0.2, -0.105]], 0.0105, 5);
    for (const s of [-1, 1]) for (const q of [-0.068, 0.072]) b.use(DARK, { snow: 0.1, vary: 0 }).move(s * 0.046, 0.013, q, () => b.ball(0.007, 0.015, 0.015, { detail: 0 }));
    fruits(b, ['#ffb03a', '#8fce4a', '#ffd84a'], 4, 0.032, 0.026, 0.12);
    b.use(SEA, { vary: 0, snow: 0.2 }).move(0.012, 0.13, -0.046, () => b.box(0.05, 0.085, 0.026, { bevel: 0 }));
  }));
}

/** Le marché couvert des belles années : trois vagues de béton rayées, une boutique ouverte, un pylône et son jeton géant. */
const superette: Scheme = (() => {
  const [z0, w, d, floor] = [-0.415, 0.82, 0.41, 0.078];
  const back = -0.6;
  /** Le grand auvent : trois arches qui s'ouvrent en éventail vers la place. */
  const wave: Spot = (u, v) => {
    const s = Math.sin(((u * 3) % 1) * Math.PI) * (u >= 1 ? 0 : 1);
    return [(u * 2 - 1) * lerp(0.62, 0.42, v), lerp(0.665, 0.49, v) + s * lerp(0.165, 0.09, v), lerp(0.05, -0.655, v) + s * 0.05 * (1 - v)];
  };
  const under = (u: number, v: number, dy = 0.022): Vec3 => { const p = wave(u, v); return [p[0], p[1] - dy, p[2]]; };
  const at = (z: number): number => (0.05 - z) / 0.705;
  return {
    base: (b) => {
      plaza(b, YARD, TERRAZZO, '#93b24d', 6, 0.9);
      b.move(0, 0, z0, () => {
        b.use(SHELLAC, { vary: 0.01, snow: 0.6 });
        loft(b, oblong(w, d, 0.05, 3), [[0, -0.3], [0, 0.058], [-0.006, 0.066]], false);
        b.use(mix(TERRAZZO, '#ffffff', 0.3), { vary: 0.01, snow: 0.6 });
        loft(b, oblong(w, d, 0.05, 3), [[-0.006, 0.064], [-0.012, floor]]);
      });
      // Le quai à camions : son nez rayé, et la place marquée au sol.
      for (let k = 0; k < 9; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.01, snow: 0.4 }).move((k - 4) * 0.074, 0.028, z0 + d / 2 + 0.008, () => b.box(0.074, 0.044, 0.03, { bevel: 0 }));
      const paint = (line: ReadonlyArray<Flat>): void => void b.face(line.map(([x, z]): Vec3 => [x, 0.038, z]));
      b.use(MUSTARD, { vary: 0.03, snow: 0.7 });
      both((s) => paint([[s * 0.215 - 0.011, 0.62], [s * 0.215 + 0.011, 0.62], [s * 0.215 + 0.011, 0.04], [s * 0.215 - 0.011, 0.04]]));
      b.use('#fffaf0', { vary: 0.02, snow: 0.7 });
      for (const z of [0.16, 0.3, 0.44]) both((s) => paint(s > 0 ? [[0.12, z + 0.04], [0.12, z], [0, z - 0.1], [0, z - 0.06]] : [[0, z - 0.06], [0, z - 0.1], [-0.12, z], [-0.12, z + 0.04]]));
    },
    walls: (b) => {
      // Le fond : du teck, de la menthe et du verre éclairé entre des ailettes blanches ; dessus, trois lunettes de verre.
      const top = under(0, at(back))[1];
      b.use(SHELLAC, { vary: 0.01, snow: 0.2 }).move(0, 0, back + 0.02, () => loft(b, oblong(0.79, 0.035, 0.004), [[0, floor - 0.02], [0, top]], false));
      b.move(0, 0, back + 0.0025, () => b.turn(Math.PI, () => {
        const looks = [TEAK, MINT, LAMP, TEAK, MUSTARD, LAMP, MINT, TEAK] as const;
        looks.forEach((c, k) => { const lamp = c === LAMP; b.use(c, { glow: lamp ? 2 : 0, vary: 0.03, snow: 0 }).face(box(0.088, top - floor - 0.03, (k - 3.5) * 0.098, floor + 0.012).map(([x, y]): Vec3 => [x, y, 0.004])); });
        b.use(SHELLAC, { vary: 0.01, snow: 0.2 });
        for (let k = 0; k <= 8; k++) plate(b, box(0.014, top - floor, (k - 4) * 0.098, floor), 0.024);
        b.use(DARK, { vary: 0, snow: 0 }).face(box(0.008, 0.05, 0.075, 0.26).map(([x, y]): Vec3 => [x, y, 0.006]));
      }));
      for (let k = 0; k < 3; k++) {
        const line = Array.from({ length: 7 }, (_, j): Vec3 => under((k + Math.min(0.999, j / 6)) / 3, at(back) - 0.004, 0.012)).map(([x, y]): Vec3 => [x, y, back + 0.012]);
        b.use(k === 1 ? LAMP : SEA, { glow: k === 1 ? 2 : 1, vary: 0, snow: 0 }).face(line).face(line.map(([x, y, z]): Vec3 => [x, y, z + 0.016]).reverse());
      }
      // Les deux joues, menthe dehors, crème dedans.
      both((s) => b.move(s * 0.39, 0, 0, () => b.turn(Math.PI / 2, () => {
        const line = [[0.33, floor - 0.02], [0.6, floor - 0.02], [0.6, under(0, at(-0.6))[1]], [0.33, under(0, at(-0.33))[1]]] as const;
        b.use(MINT, { vary: 0.015, snow: 0.2 }).slab(line, 0.03);
        b.move(0, 0, s * 0.015, () => b.turn(s > 0 ? 0 : Math.PI, () => { b.move(s * 0.47, 0.2, 0, () => { b.use(SHELLAC, { vary: 0, snow: 0.1 }); plate(b, round(0.07, 14).map(([x, y]): Flat => [-x, y + 0.07]), 0.012); b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face(round(0.054, 14).map(([x, y]): Vec3 => [-x, y + 0.07, 0.014])); }); }));
      })));
      // Dedans, les rayons du libre-service.
      b.move(0, 0, back + 0.04, () => {
        b.use('#8a5a34', { vary: 0.02, snow: 0 }).face(box(0.73, top - floor - 0.01, 0, floor).map(([x, y]): Vec3 => [x, y, 0.001]));
        const goods = ['#ffb93a', '#4fb3bf', '#f6ead0', '#f07a3a', '#8fce4a', '#c96fae', '#ffd84a', '#5a8fd0'];
        for (let j = 0; j < 3; j++) {
          b.use(SHELLAC, { vary: 0.01, snow: 0 }).move(0, floor + 0.03 + j * 0.115, 0.03, () => b.box(0.72, 0.014, 0.06, { bevel: 0 }));
          for (let k = 0; k < 11; k++) {
            const [x, h, w1] = [(k - 5) * 0.064, 0.05 + b.random() * 0.03, 0.042 + b.random() * 0.014];
            b.use(goods[(k * 3 + j * 5 + (k >> 2)) % goods.length], { glow: 1, vary: 0.03, snow: 0 }).move(x, floor + 0.044 + j * 0.115, 0.05, () => b.face(box(w1, h).map(([p, q]): Vec3 => [p, q, 0]))).face([[-w1 / 2, h, 0], [w1 / 2, h, 0], [w1 / 2, h, -0.045], [-w1 / 2, h, -0.045]].map(([p, q, z]): Vec3 => [p + x, q + floor + 0.044 + j * 0.115, z + 0.05]), 1.1);
          }
        }
      });
      // Le bac à glaces, arrondi, ses joncs de chrome.
      b.move(-0.03, floor, -0.4, () => {
        b.use(MINT, { vary: 0.01, snow: 0.1 });
        loft(b, oblong(0.4, 0.13, 0.05, 3), [[-0.01, 0], [0, 0.015], [0, 0.115]], false);
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.1 });
        for (const y of [0.04, 0.072]) loft(b, oblong(0.4, 0.13, 0.05, 3), [[-0.003, y - 0.002], [0.006, y + 0.002], [0.006, y + 0.011], [-0.003, y + 0.015]], false);
        loft(b, oblong(0.4, 0.13, 0.05, 3), [[0, 0.113], [0.007, 0.118], [0.004, 0.13], [-0.01, 0.13], [-0.014, 0.12]], false);
        b.use('#c9f0f2', { glow: 1, vary: 0, snow: 0 });
        loft(b, oblong(0.4, 0.13, 0.05, 3), [[-0.012, 0.118], [-0.014, 0.122]]);
        ['#ff9fb0', '#fff1c4', '#a8dca0', '#c98a5a', '#ffd84a'].forEach((c, k) => b.use(c, { vary: 0.02, snow: 0 }).move((k - 2) * 0.066, 0.125, 0, () => b.ball(0.027, 0.02, 0.035, { detail: 0 })));
      });
    },
    roof: (b) => {
      shell(b, wave, 18, 3, 0.02, (i) => ((i >> 1) % 2 ? cream(b, 0) : team(b, 0)), () => b.use('#fdf6e4', { vary: 0.01, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.6 }));
      // Le tube de néon qui court sous le bord, les poteaux en V.
      b.use('#ffd98a', { glow: 2, vary: 0, snow: 0 }).tube(Array.from({ length: 19 }, (_, k): Vec3 => { const p = under(Math.min(0.9999, k / 18), 0, 0.012); return [p[0], p[1], p[2] + 0.006]; }), 0.0085, 4);
      both((s) => {
        const foot: Vec3 = [s * 0.36, 0.02, -0.13];
        for (const u of s < 0 ? [0.03, 1 / 3] : [0.97, 2 / 3]) { const head = under(u, 0.09, 0.02); b.use(SHELLAC, { vary: 0.01, snow: 0.3 }).tube([foot, head], [0.013, 0.02], 7); }
        b.use(MUSTARD, { vary: 0, snow: 0.4 }).move(foot[0], 0, foot[2], () => b.lathe([[0.045, -0.1], [0.045, 0.035], [0.02, 0.06], [0, 0.062]], 9));
      });
      left(b, () => booth(b, { low: 0.37, high: 0.5, post: splayed(b), top: (w1, d1, h) => formica(SEA)(b, w1, d1, h) }));
      right(b, () => booth(b, { low: 0.37, high: 0.5, post: splayed(b), top: (w1, d1, h) => formica(MUSTARD)(b, w1, d1, h) }));
    },
    trade: (b) => {
      // Le pylône perce l'auvent : le jeton géant, la flèche qui montre la boutique, l'étoile.
      b.move(0.3, 0, -0.32, () => {
        b.use('#2f9aa8', { vary: 0.01, snow: 0.3 }).slab([[-0.03, floor], [0.03, floor], [0.05, 1.2], [-0.014, 1.23]], 0.05);
        b.use(SHELLAC, { vary: 0.01, snow: 0.3 }).slab([[0.036, floor], [0.056, floor], [0.082, 1.12], [0.056, 1.14]], 0.03);
        b.move(0.0, 1.0, 0, () => token(b, 0.155, '#f2b93b', '#2f9aa8', 0.066));
        b.move(0.0, 1.0, 0, () => arrow(b, 0.195, 0.022, 1.0, -1.75, 0.036));
        b.move(0.02, 1.33, 0, () => starburst(b, 0.105, 12));
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[0.018, 1.2, 0], [0.02, 1.33, 0]], 0.009, 5);
      });
      // Le pèse-personne à cadran, posté à l'entrée.
      b.move(-0.42, 0.03, 0.5, () => b.turn(0.42, () => {
        b.use(SEA, { vary: 0.01, snow: 0.3 });
        loft(b, oblong(0.13, 0.17, 0.03, 2), [[0, -0.05], [0, 0.03], [-0.008, 0.038]]);
        b.use('#5a6a70', { vary: 0, snow: 0.2 }).move(0, 0.039, 0.022, () => b.box(0.09, 0.006, 0.09, { bevel: 0 }));
        b.move(0, 0, -0.055, () => { b.use(SEA, { vary: 0.01, snow: 0.3 }); loft(b, oblong(0.062, 0.05, 0.02, 2), [[0, 0.03], [-0.01, 0.27]]); });
        b.move(0, 0.33, -0.055, () => {
          b.use(SEA, { vary: 0.01, snow: 0.3 }).pitch(Math.PI / 2, () => b.lathe([[0, -0.03], [0.07, -0.03], [0.09, -0.012], [0.09, 0.008]], 16));
          b.move(0, 0, 0.004, () => dial(b, 0.088, -0.7));
        });
      }));
      // À gauche, les fruits en pente ; à droite, la radio, le lait et les paquets.
      left(b, () => {
        const wood = (): void => void b.use(SHELLAC, { vary: 0.02, snow: 0.3 });
        [['#ff9a2a', '#ffb03a'], ['#ffd84a', '#ffe06a'], ['#8fce4a', '#a9d65c']].forEach((c, k) => cageot(b, (k - 1) * 0.138, 0.186, -0.012, c, { w: 0.122, d: 0.13, r: 0.03, tilt: 0.26, wood }));
      });
      right(b, () => {
        b.move(-0.13, 0.182, -0.01, () => b.turn(0.2, () => {
          b.use(TEAK, { vary: 0.02, snow: 0.3 });
          loft(b, oblong(0.13, 0.06, 0.018, 2), [[0, 0], [0, 0.088], [-0.006, 0.094]]);
          b.move(0, 0, 0.03, () => { b.use('#f6ead0', { vary: 0, snow: 0 }).face(box(0.066, 0.06, -0.022, 0.016).map(([x, y]): Vec3 => [x, y, 0.002])); b.use('#ffd98a', { glow: 2, vary: 0, snow: 0 }).face(round(0.019, 10).map(([x, y]): Vec3 => [0.04 - x, y + 0.056, 0.002])); });
          b.use(CHROME, { glow: 1, vary: 0, snow: 0 }).tube([[0.045, 0.09, -0.01], [0.075, 0.19, -0.02]], 0.0035, 3);
        }));
        for (let k = 0; k < 3; k++) { bottle(b, 0.0 + k * 0.042, 0.182, 0.03 - (k % 2) * 0.05, '#fdfaf2', 1.15); }
        [['#ff8a5a', 0.13, 0.1], ['#4fb3bf', 0.182, 0.085]].forEach(([c, x, h], k) => { b.use(c as string, { vary: 0.02, snow: 0.3 }).move(x as number, 0.182, -0.02 + k * 0.03, () => b.box(0.05, h as number, 0.032, { bevel: 0 })); b.use('#fff6d8', { vary: 0, snow: 0 }).face(round(0.016, 8).map(([p, q]): Vec3 => [(x as number) - p, 0.182 + (h as number) * 0.55 + q, -0.003 + k * 0.03])); });
      });
      trolley(b, 0.42, 0.5, -0.65);
      // Les cartons du prochain camion.
      crate(b, 0.6, 0.02, 0.33, -0.25, [0.14, 0.11, 0.12], '#d9b07c', '#4fb3bf');
      crate(b, 0.6, 0.13, 0.335, 0.05, [0.11, 0.085, 0.1], '#e2bd88', '#f2b93b');
    },
    decor: (b) => {
      b.use(TERRAZZO, { vary: 0.02, snow: 0.4 }).move(-0.63, 0, 0.36, () => b.lathe([[0.045, -0.05], [0.066, 0.075], [0.054, 0.075], [0, 0.06]], 9));
      agave(b, -0.63, 0.07, 0.36, 0.12, 8);
      both((s) => bunting(b, [s * 0.41, 0.84, 0.1], s < 0 ? [-0.6, 0.39, 0.36] : [0.6, 0.39, 0.345], 0.04, 6, () => b.use(SHELLAC, { vary: 0, snow: 0.2 })));
    },
  };
})();

// ------------------------------------------------ marché, stellaire (6)

/** Une fleur de nénuphar en céramique, ouverte vers le ciel : `n` pétales rayés, leur pointe relevée ; le cœur est à la hauteur `y`. */
function lily(b: Builder, r: number, y: number, n: number, rise = r * 0.26, thick = 0.016): void {
  const rows = [0.0, 0.42, 0.76, 1];
  const at = (k: number, half: boolean, j: number, drop = 0): Vec3 => {
    const a = ((k + (half ? 0.5 : 0)) / n) * TAU;
    const f = rows[j] * (j < 3 ? 1 : half ? 1.08 : 0.94);
    return [Math.sin(a) * r * f, y + rise * rows[j] ** 2 + (j === 3 ? (half ? 0.022 : -0.004) : 0) - drop, Math.cos(a) * r * f];
  };
  for (let k = 0; k < n; k++) for (const h of [false, true]) {
    const [p, q] = [(j: number, d = 0): Vec3 => at(k, h, j, d), (j: number, d = 0): Vec3 => at(h ? k + 1 : k, !h, j, d)];
    for (let j = 1; j < 4; j++) {
      if (k % 2) ceramic(b, '#fff4df'); else b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.8 });
      b.face(j === 1 ? [p(0), p(1), q(1)] : [p(j - 1), p(j), q(j), q(j - 1)]);
      b.use(BLUSH, { vary: 0.01, snow: 0 }).face(j === 1 ? [q(1, thick), p(1, thick), p(0, thick)] : [q(j - 1, thick), q(j, thick), p(j, thick), p(j - 1, thick)]);
    }
    ceramic(b);
    b.face([p(3, thick), q(3, thick), q(3), p(3)]);
  }
}
/** La tige de bois miel d'une fleur : elle part de `foot`, se cambre, et s'ouvre en cinq doigts sous les pétales. */
function stem(b: Builder, foot: Vec3, r: number, y: number, t: number, spin = 0): void {
  honey(b);
  b.tube([foot, [foot[0] * 1.1, y * 0.45, foot[2] * 1.1], [foot[0] * 0.45, y * 0.82, foot[2] * 0.45], [0, y - 0.004, 0]], [t * 1.5, t, t, t * 1.2], 6);
  for (let k = 0; k < 5; k++) { const a = spin + (k * TAU) / 5; b.tube([[foot[0] * 0.36, y * 0.86, foot[2] * 0.36], [Math.sin(a) * r * 0.4, y - 0.016, Math.cos(a) * r * 0.4], [Math.sin(a) * r * 0.76, y + r * 0.26 * 0.56 - 0.018, Math.cos(a) * r * 0.76]], [t * 0.6, t * 0.5, t * 0.3], 3); }
}
/** Le cœur d'une fleur : un anneau d'or, une goutte de lumière. */
function heart(b: Builder, r: number, y: number): void {
  b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r, y - 0.006], [r * 1.02, y + 0.012], [r * 0.8, y + 0.018]], 12);
  b.use(AMBER, { glow: 2, vary: 0, snow: 0 }).lathe([[r * 0.82, y + 0.012], [r * 0.7, y + 0.034], [0, y + 0.046]], 12);
}
/** Un cristal de lumière, la monnaie des étoiles : cinq pans, deux pointes. */
const gem = (b: Builder, x: number, y: number, z: number, s: number, color: string, lean = 0): void => void b.use(color, { glow: 2, snow: 0, vary: 0.04 }).move(x, y, z, () => b.roll(lean, () => b.lathe([[0, 0], [s * 0.34, s * 0.36], [s * 0.3, s * 0.72], [0, s * 1.12]], 5, { smooth: false, spin: lean * 3 })));
const GEMS = ['#5fe6ff', '#5b9dff', '#a884ff', '#ff9ad5'] as const;
/** Une coupe de céramique, son filet d'or. */
function bowl(b: Builder, x: number, y: number, z: number, r: number, color: string = CERAMIC): void {
  b.move(x, y, z, () => {
    ceramic(b, color);
    b.lathe([[r * 0.45, 0], [r * 0.85, r * 0.32], [r, r * 0.72], [r * 0.9, r * 0.72], [r * 0.6, r * 0.3], [0, r * 0.26]], 9);
    b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r * 1.02, r * 0.66], [r * 0.93, r * 0.77]], 9);
  });
}
/** Un comptoir en galet : le pied de céramique, le plateau de bois miel, son jonc de lumière. */
const pebble = (b: Builder, w: number, d: number, h: number): void => {
  const line = oblong(w, d, d * 0.48, 3);
  ceramic(b);
  loft(b, line, [[-0.075, -0.12], [-0.06, 0.03], [-0.012, h - 0.03]], false);
  b.use(AMBER, { glow: 2, vary: 0, snow: 0 });
  loft(b, line, [[-0.013, h - 0.031], [-0.006, h - 0.022], [-0.006, h - 0.012]], false);
  honey(b);
  loft(b, line, [[-0.006, h - 0.013], [0.004, h - 0.006], [0.004, h + 0.01], [-0.004, h + 0.018]]);
};

/** Le marché des étoiles : trois fleurs de nénuphar sur leurs tiges, un cristal entre deux anneaux, une piste au ras du sol. */
const lilypads: Scheme = (() => {
  const [z0, big, high] = [-0.355, 0.4, 0.68];
  const crest = high;
  const ring = (r: number, y: number, z: number, n = 24): Vec3[] => Array.from({ length: n + 1 }, (_, k) => [Math.sin((k / n) * TAU) * r, y, z + Math.cos((k / n) * TAU) * r]);
  return {
    base: (b) => {
      plaza(b, YARD, '#ede3d3', '#8fb552', 7, 0.9);
      b.move(0, 0, z0, () => {
        ceramic(b);
        b.lathe([[0.395, -0.3], [0.395, 0.052], [0.38, 0.066], [0.37, 0.068]], 28);
        honey(b);
        b.lathe([[0.372, 0.066], [0, 0.07]], 28);
        b.use('#b9854c', { vary: 0, snow: 0.1 });
        b.lathe([[0.2, 0.0715], [0.194, 0.0716]], 24);
      });
      // La piste des porteurs : tout est à plat, un anneau de dents, un anneau de lumière, la marque au milieu.
      b.move(0, 0, 0.4, () => {
        const flat = (r0: number, r1: number, y: number, n: number, paint: (k: number) => void): void => { for (let k = 0; k < n; k++) { const at = (f: number, r: number): Vec3 => [Math.sin((f / n) * TAU) * r, y, Math.cos((f / n) * TAU) * r]; paint(k); b.face(r0 ? [at(k, r0), at(k, r1), at(k + 1, r1), at(k + 1, r0)] : [[0, y, 0], at(k, r1), at(k + 1, r1)]); } };
        ceramic(b);
        b.lathe([[0.246, 0.02], [0.24, 0.044], [0.228, 0.046]], 24);
        flat(0.17, 0.228, 0.046, 24, (k) => (k % 2 ? ceramic(b) : b.use(WHITE, { tint: 1, vary: 0, snow: 0.7 })));
        flat(0.155, 0.17, 0.047, 24, () => b.use(AQUA, { glow: 3, vary: 0, snow: 0 }));
        flat(0.05, 0.155, 0.046, 24, () => ceramic(b, '#f6ead8'));
        flat(0, 0.05, 0.047, 12, () => b.use(AMBER, { glow: 3, vary: 0, snow: 0 }));
        honey(b);
        for (let k = 0; k < 4; k++) b.turn((k * TAU) / 4 + TAU / 8, () => b.face([[-0.012, 0.0485, 0.14], [0.012, 0.0485, 0.14], [0.012, 0.0485, 0.075], [-0.012, 0.0485, 0.075]]));
      });
    },
    walls: (b) => b.move(0, 0, z0, () => {
      // Le fond : un croissant de céramique bombée, bordé de bois miel, percé de trois hublots.
      const [u0, u1] = [0.23, 0.77];
      const n = 20;
      const skin: Flat[] = [[0.35, 0.06], [0.366, 0.13], [0.366, 0.25], [0.352, 0.34]];
      for (let k = 0; k < n; k++) {
        const [p, q] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)];
        const at = (u: number, r: number, y: number): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
        for (let j = 1; j < 4; j++) {
          if (j === 1) honey(b); else ceramic(b);
          b.face([at(p, ...skin[j - 1]), at(q, ...skin[j - 1]), at(q, ...skin[j]), at(p, ...skin[j])]);
        }
        b.use(k % 2 ? '#e6bd86' : '#dcac70', { vary: 0.03, snow: 0 }).face([at(q, 0.32, 0.062), at(p, 0.32, 0.062), at(p, 0.32, 0.36), at(q, 0.32, 0.36)]);
        honey(b);
        b.face([at(p, 0.362, 0.338), at(q, 0.362, 0.338), at(q, 0.362, 0.366), at(p, 0.362, 0.366)]).face([at(p, 0.362, 0.366), at(q, 0.362, 0.366), at(q, 0.31, 0.366), at(p, 0.31, 0.366)]).face([at(q, 0.31, 0.34), at(p, 0.31, 0.34), at(p, 0.31, 0.366), at(q, 0.31, 0.366)]);
        // Une étagère de lumière court à l'intérieur.
        b.use(AMBER, { glow: 2, vary: 0, snow: 0 }).face([at(q, 0.262, 0.2), at(p, 0.262, 0.2), at(p, 0.262, 0.209), at(q, 0.262, 0.209)]);
        ceramic(b);
        b.face([at(p, 0.262, 0.222), at(p, 0.32, 0.222), at(q, 0.32, 0.222), at(q, 0.262, 0.222)]).face([at(q, 0.262, 0.209), at(p, 0.262, 0.209), at(p, 0.262, 0.222), at(q, 0.262, 0.222)]);
        b.face([at(q, 0.262, 0.2), at(q, 0.32, 0.2), at(p, 0.32, 0.2), at(p, 0.262, 0.2)]);
      }
      for (const [u, s] of [[u0, 1], [u1, -1]]) {
        const at = (r: number, y: number): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
        ceramic(b);
        const end = [at(0.31, 0.062), at(0.36, 0.062), at(0.364, 0.34), at(0.31, 0.34)];
        b.face(s > 0 ? end : end.reverse());
      }
      for (const a of [0.36, 0.5, 0.64]) b.turn(a * TAU, () => b.move(0, 0.2, 0.36, () => {
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 });
        plate(b, round(0.07, 16).map(([x, y]): Flat => [-x, y]), 0.018);
        b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).face(round(0.053, 16).map(([x, y]): Vec3 => [-x, y, 0.02]));
      }));
      // Quatre tiges portent la grande feuille.
      honey(b);
      for (const a of [0.13, 0.87, 0.36, 0.64]) { const [s, c] = [Math.sin(a * TAU), Math.cos(a * TAU)]; b.tube([[s * 0.33, a > 0.3 && a < 0.7 ? 0.36 : 0.05, c * 0.33], [s * 0.35, 0.45, c * 0.35], [s * 0.3, 0.6, c * 0.3], [s * 0.2, high + 0.004, c * 0.2]], [0.022, 0.017, 0.016, 0.012], 6); }
    }),
    roof: (b) => {
      b.move(0, 0, z0, () => {
        b.turn(TAU / 28, () => lily(b, big, high, 14));
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(ring(big * 0.4, high + big * 0.26 * 0.16 + 0.004, 0, 20), 0.008, 4);
      });
      const shade = (draw: () => void): void => { b.turn(TAU / 20, () => lily(b, 0.262, 0.42, 10)); heart(b, 0.058, 0.426); draw(); };
      left(b, () => { shade(() => stem(b, [0.0, -0.1, -0.15], 0.262, 0.42, 0.016, 0.3)); pebble(b, 0.42, 0.19, 0.165); });
      right(b, () => { shade(() => stem(b, [0.0, -0.1, -0.15], 0.262, 0.42, 0.016, 0.3)); pebble(b, 0.42, 0.19, 0.165); });
    },
    trade: (b) => {
      // Sur la grande feuille : le jardin, le fléau de bois miel et ses deux coupes, l'anneau où flotte le cristal.
      b.move(0, 0, z0, () => {
        honey(b);
        b.lathe([[0.05, crest - 0.01], [0.026, crest + 0.06], [0.02, crest + 0.25], [0.03, crest + 0.27], [0, crest + 0.28]], 7);
        for (let k = 0; k < 7; k++) { const a = (k * TAU) / 7; shrub(b, Math.sin(a) * 0.082, crest + 0.012, Math.cos(a) * 0.082, 0.04 + (k % 2) * 0.01, 4, k % 3 ? '#6b9f49' : '#86a86a', k % 3 ? '#b7d866' : '#d9e8b0'); }
        blooms(b, 6, (k) => [Math.sin(k * 1.05 + 0.4) * 0.1, crest + 0.055, Math.cos(k * 1.05 + 0.4) * 0.1], 0.014, ['#ff9ab0', '#ffd56a', '#fff6ec']);
        b.move(0, crest + 0.25, 0, () => balance(b, 0.275, {
          lean: 0.026, t: 0.02, drop: 0.155, pan: 0.088,
          beam: () => honey(b), line: () => b.use('#a8743c', { vary: 0, snow: 0 }), dish: () => metal(b, GOLD),
          load: (s) => { if (s < 0) { gem(b, -0.022, -0.004, 0, 0.075, GEMS[0], 0.25); gem(b, 0.026, -0.004, 0.016, 0.06, GEMS[2], -0.2); } else fruits(b, ['#ffb45a', '#ff8f6a'], 4, 0.034, 0.024); },
        }));
        const [r, y] = [0.15, crest + 0.25 + 0.18];
        const arcOf = (a0: number, a1: number, n: number): Vec3[] => Array.from({ length: n + 1 }, (_, k) => { const a = lerp(a0, a1, k / n) * TAU; return [Math.sin(a) * r, y + Math.cos(a) * r, 0]; });
        ceramic(b);
        b.tube(arcOf(0, 1, 22), 0.0165, 6);
        // Un second anneau, d'or, tourne dans le premier ; trois perles à la couleur du joueur.
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }).move(0, y, 0, () => b.turn(1.05, () => b.roll(0.5, () => b.tube(Array.from({ length: 21 }, (_, k): Vec3 => [Math.sin((k / 20) * TAU) * 0.118, Math.cos((k / 20) * TAU) * 0.118, 0]), 0.0085, 5))));
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
        for (const a of [0, 0.25, 0.75]) b.move(Math.sin(a * TAU) * r, y + Math.cos(a * TAU) * r, 0, () => b.ball(0.03, 0.03, 0.03, { detail: 1 }));
        gem(b, 0, y - 0.088, 0, 0.16, GEMS[0]);
      });
      // Au fond, l'étagère : des vases, des cristaux, des plantes à emporter.
      b.move(0, 0.222, z0, () => {
        for (let k = 0; k < 9; k++) {
          const a = lerp(0.29, 0.71, k / 8) * TAU;
          const [x, z] = [Math.sin(a) * 0.29, Math.cos(a) * 0.29];
          if (k % 3 === 0) gem(b, x, 0, z, 0.075, GEMS[(k / 3) % 4]);
          else if (k % 3 === 1) b.move(x, 0, z, () => { ceramic(b, k === 4 ? '#f7c9a8' : '#bfe3d6'); b.lathe([[0.016, 0], [0.03, 0.025], [0.014, 0.055], [0.02, 0.07], [0, 0.066]], 8); });
          else shrub(b, x, 0.034, z, 0.03, 5, '#6b9f49', '#b7d866');
        }
      });
      // Le comptoir du milieu : trois coupes de cristaux, triées par couleur.
      b.move(0, 0.066, -0.27, () => { pebble(b, 0.4, 0.13, 0.12); for (let k = 0; k < 3; k++) { bowl(b, (k - 1) * 0.12, 0.136, 0, 0.044); gem(b, (k - 1) * 0.12 - 0.012, 0.142, 0, 0.055, GEMS[k], 0.2); gem(b, (k - 1) * 0.12 + 0.014, 0.142, 0.01, 0.045, GEMS[k], -0.3); } });
      // À gauche, les fruits des serres ; à droite, les cristaux et les étoffes.
      left(b, () => {
        [['#ff8f6a', '#ffb45a'], ['#ffd84a', '#ffe88a'], ['#b98cff', '#d4b2ff']].forEach((c, k) => { b.move((k - 1) * 0.125, 0.182, k === 1 ? 0.03 : 0, () => { bowl(b, 0, 0, 0, 0.055); fruits(b, c, 4, 0.027, 0.024, 0.026); }); });
      });
      right(b, () => {
        bolt(b, -0.14, 0.182, 0, Math.PI / 2, 0.14, 0.03, '#7fd0c8', '#fff4df'); bolt(b, -0.076, 0.182, 0, Math.PI / 2, 0.14, 0.03, '#f7b8a0', '#fff4df');
        bowl(b, 0.02, 0.182, 0.02, 0.05);
        gem(b, 0.01, 0.19, 0.02, 0.062, GEMS[1], 0.22); gem(b, 0.036, 0.19, 0.026, 0.05, GEMS[0], -0.3);
        b.move(0.13, 0.182, 0, () => { ceramic(b, '#bfe3d6'); b.lathe([[0.022, 0], [0.042, 0.035], [0.018, 0.08], [0.028, 0.1], [0.02, 0.1], [0, 0.07]], 10); });
      });
      // Devant, ce qui attend le prochain porteur : des coffrets de céramique à couvercle rayé, un pot d'arbre.
      const chest = (x: number, y: number, z: number, yaw: number, s: number): void => void b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
        ceramic(b);
        loft(b, oblong(0.15, 0.12, 0.035, 2), [[-0.01, 0], [0, 0.015], [0, 0.085]], false);
        b.use(AMBER, { glow: 2, vary: 0, snow: 0 });
        loft(b, oblong(0.15, 0.12, 0.035, 2), [[-0.004, 0.083], [-0.004, 0.095]], false);
        b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.6 });
        loft(b, oblong(0.15, 0.12, 0.035, 2), [[-0.003, 0.093], [0.004, 0.097], [0.004, 0.11], [-0.012, 0.122]]);
        honey(b);
        b.tube([[-0.03, 0.12, 0], [-0.02, 0.138, 0], [0.02, 0.138, 0], [0.03, 0.12, 0]], 0.007, 4);
      })));
      chest(0.55, 0.03, 0.37, -0.4, 1.05); chest(0.44, 0.03, 0.51, -0.8, 0.95); chest(0.55, 0.16, 0.37, -0.1, 0.8);
      b.move(-0.54, 0.0, 0.42, () => {
        ceramic(b);
        b.lathe([[0.05, -0.05], [0.075, 0.06], [0.082, 0.1], [0.068, 0.1], [0, 0.085]], 12);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.079, 0.088], [0.086, 0.096], [0.078, 0.104]], 12);
        honey(b);
        b.tube([[0, 0.08, 0], [0.012, 0.17, 0], [0, 0.24, 0]], [0.013, 0.01, 0.008], 5);
        crownOf(b, [[0, 0.27, 0, 0.085]], 16, 0.075);
        blooms(b, 5, (k) => [Math.sin(k * 2.4) * 0.07, 0.27 + (k % 3) * 0.03 - 0.02, Math.cos(k * 2.4) * 0.07], 0.018, ['#ffb45a', '#ff8f6a']);
      });
    },
    decor: (b) => {
      // De la verdure au pied du croissant et le long des tiges.
      for (let k = 0; k < 8; k++) { const u = lerp(0.27, 0.73, k / 7) * TAU; shrub(b, Math.sin(u) * 0.385, 0.075, z0 + Math.cos(u) * 0.385, 0.042 + (k % 3) * 0.008, 4, k % 3 ? '#6b9f49' : '#86a86a', k % 3 ? '#b7d866' : '#d9e8b0'); }
      // Des lampions de lumière tendus de la grande feuille aux deux petites.
      both((s) => {
        const at = swag([s * 0.17, high + 0.1, z0 + 0.36], [s * 0.35, 0.49, 0.22], 0.05);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).tube(seq(6).map(at), 0.004, 3);
        for (let k = 0; k < 4; k++) { const p = at((k + 0.5) / 4); b.use(k % 2 ? AMBER : AQUA, { glow: 2, vary: 0, snow: 0 }).move(p[0], p[1] - 0.02, p[2], () => b.ball(0.016, 0.02, 0.016, { detail: 0 })); }
      });
    },
  };
})();

// ------------------------------------------------------- échafaudages

/**
 * Un bâtiment de rayon 1 change d'époque : une couronne de huit travées l'entoure, ouverte devant, creuse au milieu.
 * `scaffoldN` porte les outils de l'époque où l'on arrive. Rien n'entre dans le rayon 1, rien ne ferme la façade.
 */
const OPEN = 0.76;
const BAYS = 8;
const LEVELS = [0.4, 0.78] as const;
const [INNER, OUTER] = [1.06, 1.25];
/** Le montant `k`, de 0 (devant à droite) à 8 (devant à gauche), en radians. */
const upright = (k: number): number => lerp(OPEN, TAU - OPEN, k / BAYS);
const on = (a: number, r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
interface Works {
  /** Un montant, du sol au sommet ; un lien entre deux points ; un nœud. */
  post: (from: Vec3, to: Vec3) => void;
  rail: (from: Vec3, to: Vec3) => void;
  joint: (at: Vec3) => void;
  board: (k: number) => void;
  /** Les travées qui ont un plancher, à chaque niveau. */
  floors?: ReadonlyArray<readonly number[]>;
  brace?: (from: Vec3, to: Vec3) => void;
  braced?: readonly number[];
}
function gantry(b: Builder, o: Works): void {
  const { post, rail, joint, board, floors = [[0, 1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6]], brace, braced = [] } = o;
  for (let k = 0; k <= BAYS; k++) {
    const a = upright(k);
    const tall = k > 0 && k < BAYS ? 1.02 : 0.64;
    post(on(a, OUTER, -0.26), on(a, OUTER, tall));
    post(on(a, INNER, -0.26), on(a, INNER, tall - 0.1));
    LEVELS.forEach((y, l) => {
      if (!floors[l].includes(k) && !floors[l].includes(k - 1)) return;
      rail(on(a, INNER - 0.03, y - 0.034), on(a, OUTER + 0.045, y - 0.034));
      if (l === 0 || k % 3 === 1) joint(on(a, OUTER, y - 0.034));
    });
  }
  LEVELS.forEach((y, l) => {
    for (const k of floors[l]) {
      const [p, q] = [upright(k) - 0.03, upright(k + 1) + 0.03];
      for (let j = 0; j < 2; j++) {
        const [r0, r1] = [INNER + 0.014 + j * 0.083, INNER + 0.09 + j * 0.083];
        const lift = b.random() * 0.006;
        const plank = (dy: number): Vec3[] => [on(p, r0, y + dy), on(p, r1, y + dy), on(q, r1, y + dy), on(q, r0, y + dy)];
        const [low, top] = [plank(lift - 0.022), plank(lift)];
        board(k + j + l);
        b.face(top).face([...low].reverse(), 0.8);
        for (let e = 0; e < 4; e++) b.face([low[e], low[(e + 1) % 4], top[(e + 1) % 4], top[e]], 0.88);
      }
      rail(on(upright(k), OUTER + 0.012, y + 0.17), on(upright(k + 1), OUTER + 0.012, y + 0.17));
    }
  });
  if (brace) for (const k of braced) brace(on(upright(k), OUTER + 0.014, 0.02), on(upright(k + 1), OUTER + 0.014, LEVELS[0] - 0.05));
}
/** Les trois bâches d'un chantier : une grande devant à gauche, jusqu'au sol, deux à l'étage. */
function tarps(b: Builder, n = 4): void { tarp(b, 7, 0.05, 0.59, n); tarp(b, 2, 0.42, 0.97, n); tarp(b, 5, 0.42, 0.97, n); }
/** Une bâche rayée tendue dehors, de la travée `k` à la suivante, de `y0` à `y1`. */
function tarp(b: Builder, k: number, y0: number, y1: number, n = 4, belly = 0.05): void {
  const [p, q] = [upright(k) + 0.03, upright(k + 1) - 0.03];
  const sail: Spot = (u, v) => on(lerp(p, q, u), OUTER * (1 - 0.045 * Math.sin(u * Math.PI)) + 0.035 + belly * Math.sin(u * Math.PI) * Math.sin((1 - v) * 2.2), lerp(y0, y1, v) - (v < 0.01 ? 0.02 * Math.sin(u * 9) : 0));
  cloth(b, sail, n, 2, (i) => (i % 2 ? cream(b, 0.012) : team(b, 0.012)));
}
/** Un travail au pied de la couronne : l'angle `a`, la distance `r`, tourné vers dehors. */
const foot = (b: Builder, a: number, r: number, draw: () => void): void => void b.turn(a, () => b.move(0, 0, r, draw));
/** Une poulie et sa corde, qui descend de `y` à `low`, face à +z. */
function pulley(b: Builder, y: number, low: number, r: number, wheel: () => void, line: () => void): void {
  b.move(0, y, 0, () => b.pitch(Math.PI / 2, () => { wheel(); b.lathe([[0, -r * 0.35], [r, -r * 0.35], [r * 0.72, 0], [r, r * 0.35], [0, r * 0.35]], 7); }));
  line();
  both((s) => b.tube([[s * r * 0.8, y, 0], [s * r * 0.8, s < 0 ? low : lerp(y, low, 0.55), 0]], 0.007, 3));
}

/** Vers le bronze : des perches, des cordes, une échelle, une chèvre et son panier. */
function polesAndRopes(b: Builder): void {
  const tones = ['#c9a06a', WOOD_PALE, '#b98a5a'];
  let n = 0;
  gantry(b, {
    post: (p, q) => { const j = (): number => (b.random() - 0.5) * 0.03; pole(b, p, [q[0] * (1 + j()), q[1] + j() * 2.4, q[2] * (1 + j())], 0.024, tones[n++ % 3], { around: 5, bend: 0.8, tip: 'cut' }); },
    rail: (p, q) => { b.use(tones[n++ % 3], { vary: 0.08, snow: 0.3 }).tube([along(p, q, -0.06), along(p, q, 1.06)], 0.015, 4); },
    joint: (p) => void b.use('#efd9a4', { vary: 0.04, snow: 0.2 }).move(...p, () => b.lathe([[0.032, -0.04], [0.045, 0], [0.032, 0.04]], 5)),
    board: (k) => b.use(['#c89a63', '#b98a55', '#d6ac76'][k % 3], { vary: 0.07, snow: 0.6 }),
  });
  tarps(b);
  foot(b, 1.7, 1.33, () => ladder(b, [0.02, -0.05, 0.13], [0.02, 0.6, -0.03], 0.055));
  // La chèvre : trois perches liées, la poulie de bois, le panier de pierres qui monte.
  foot(b, 1.06, 1.3, () => {
    for (const [x, z] of [[-0.19, 0.12], [0.19, 0.12], [0, -0.15]]) pole(b, [x, -0.1, z], [-x * 0.12, 1.12, -z * 0.12], 0.02, WOOD_DARK, { around: 5 });
    b.use('#efd9a4', { vary: 0.04, snow: 0.2 }).move(0, 1.0, 0, () => b.lathe([[0.04, -0.04], [0.056, 0], [0.04, 0.05]], 7));
    pulley(b, 0.9, 0.5, 0.05, () => b.use(WOOD_PALE, { vary: 0.03, snow: 0.2 }), () => b.use(ROPE, { vary: 0, snow: 0 }));
    b.move(-0.04, 0.36, 0, () => { b.use('#c69753', { vary: 0.04, snow: 0.3 }).lathe([[0.06, 0], [0.095, 0.1], [0.08, 0.1], [0, 0.075]], 8); for (const [x, z] of [[0.034, 0.01], [-0.034, -0.01]]) rock(b, x, 0.11, z, 0.048, '#c3b7a4'); for (const x of [-0.08, 0.08]) b.use(ROPE, { vary: 0, snow: 0 }).tube([[x, 0.1, 0], [0, 0.2, 0]], 0.006, 3); });
  });
  // Au pied : le bois écorcé, la pierre, un pot de chaux.
  foot(b, TAU - 0.98, 1.42, () => { for (const [x, y] of [[-0.05, 0.035], [0.05, 0.035], [0, 0.1]]) pole(b, [x - 0.2, y, 0.0], [x + 0.2, y, 0.04], 0.036, tones[n++ % 3], { around: 5, bend: 0.1 }); });
  foot(b, TAU - 1.36, 1.42, () => { for (const [x, y, z] of [[-0.08, 0.05, 0], [0.07, 0.05, 0.02], [0, 0.14, 0.01]]) rock(b, x, y, z, 0.085, '#c3b7a4'); });
}

/** Vers le Moyen Âge : du chêne équarri, et la grue à roue où l'on marche. */
function oakAndWheel(b: Builder): void {
  gantry(b, {
    post: (p, q) => { b.use('#7d5236', { vary: 0.06, snow: 0.3 }); bar(b, p, q, 0.054, 0.054, [-p[2], 0, p[0]]); },
    rail: (p, q) => { b.use('#94663f', { vary: 0.06, snow: 0.3 }); bar(b, p, q, 0.034, 0.034); },
    joint: () => undefined,
    board: (k) => b.use(['#c89a63', '#b98a55', '#d6ac76'][k % 3], { vary: 0.07, snow: 0.6 }),
    brace: (p, q) => { b.use('#7a5034', { vary: 0.05, snow: 0.2 }); bar(b, p, q, 0.032, 0.024); bar(b, [p[0], q[1], p[2]], [q[0], p[1], q[2]], 0.032, 0.02); },
    braced: [0, 1, 3, 4, 6],
  });
  tarps(b);
  // La grue : un mât, une flèche à contrefiche, la roue, et la pierre dans sa pince.
  foot(b, 1.06, 1.3, () => {
    b.use('#7a5034', { vary: 0.04, snow: 0.3 });
    bar(b, [0, -0.2, 0], [0, 1.22, 0], 0.06, 0.06);
    bar(b, [0.22, 1.13, 0], [-0.34, 1.29, 0], 0.045, 0.045);
    bar(b, [0, 0.86, 0], [-0.22, 1.24, 0], 0.034, 0.034);
    both((s) => bar(b, [s * 0.16, -0.08, 0.02], [0, 0.34, 0.0], 0.034, 0.034));
    b.move(0.0, 0.5, 0.1, () => {
      const r = 0.2;
      for (let k = 0; k < 14; k++) {
        const at = (f: number, z: number, q = r): Vec3 => { const a = (f / 14) * TAU; return [Math.cos(a) * q, Math.sin(a) * q, z]; };
        b.use(k % 2 ? '#c89a63' : '#b98a55', { vary: 0.05, snow: 0.3 }).face([at(k, 0.055), at(k, -0.055), at(k + 1, -0.055), at(k + 1, 0.055)]).face([at(k + 1, 0.055, r * 0.9), at(k + 1, -0.055, r * 0.9), at(k, -0.055, r * 0.9), at(k, 0.055, r * 0.9)], 0.8);
        b.use('#7a5034', { vary: 0.03, snow: 0.2 }).face([at(k, 0.055, r * 0.84), at(k, 0.055), at(k + 1, 0.055), at(k + 1, 0.055, r * 0.84)]).face([at(k + 1, -0.055, r * 0.84), at(k + 1, -0.055), at(k, -0.055), at(k, -0.055, r * 0.84)]);
      }
      b.use('#7a5034', { vary: 0.03, snow: 0.2 });
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI + 0.2; bar(b, [Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, 0.045], [-Math.cos(a) * r * 0.9, -Math.sin(a) * r * 0.9, 0.045], 0.024, 0.018); }
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).pitch(Math.PI / 2, () => b.lathe([[0.034, -0.11], [0.034, 0.07], [0, 0.074]], 8));
    });
    b.use(ROPE, { vary: 0, snow: 0 }).tube([[0.03, 0.68, 0.02], [0, 1.24, 0.03], [-0.32, 1.31, 0], [-0.32, 0.66, 0]], 0.009, 4);
    b.move(-0.32, 0.5, 0, () => { b.use(ASHLAR[2], { vary: 0.02, snow: 0.5 }).box(0.17, 0.12, 0.12, { bevel: 0.012 }); b.use('#4a4a50', { vary: 0, snow: 0 }); both((s) => bar(b, [s * 0.094, 0.05, 0], [0, 0.18, 0], 0.014, 0.014, [0, 0, 1])); });
  });
  // Au pied : la pierre taillée, le bac à mortier, des poutres.
  foot(b, TAU - 0.98, 1.42, () => { for (const [x, y, z, t] of [[-0.1, 0, 0.02, 0.1], [0.1, 0, 0, -0.06], [0, 0.11, 0.01, 0.2]]) b.use(ASHLAR[Math.round((x + 0.1) * 10)], { vary: 0.03, snow: 0.6 }).move(x, y - 0.01, z, () => b.turn(t, () => b.box(0.18, 0.12, 0.13, { bevel: 0.012 }))); });
  foot(b, TAU - 1.3, 1.44, () => { b.use('#a5764a', { vary: 0.04, snow: 0.3 }); loft(b, oblong(0.2, 0.15, 0.01), [[-0.02, 0], [0.01, 0.08], [-0.008, 0.08], [-0.02, 0.055]], false); b.use('#efe6d2', { vary: 0.01, snow: 0.3 }).move(0, 0.058, 0, () => b.face([[-0.09, 0, 0.065], [0.09, 0, 0.065], [0.09, 0, -0.065], [-0.09, 0, -0.065]])); });
}

/** Vers l'industrie : des fers rivetés, des croix, le palan et sa palette de briques. */
function ironAndHoist(b: Builder): void {
  gantry(b, {
    post: (p, q) => { b.use(IRON, { vary: 0.03, snow: 0.3 }); bar(b, p, q, 0.05, 0.014, [-p[2], 0, p[0]]); bar(b, p, q, 0.014, 0.05, [-p[2], 0, p[0]]); },
    rail: (p, q) => { b.use('#3f6663', { vary: 0.03, snow: 0.3 }); bar(b, p, q, 0.02, 0.032); },
    joint: (p) => { b.use('#d98a52', { glow: 1, vary: 0, snow: 0.2 }); const a = Math.atan2(p[0], p[2]); b.move(...p, () => b.turn(a, () => { b.move(0, 0, 0.014, () => b.box(0.09, 0.075, 0.016, { bevel: 0, middle: true })); })); },
    board: (k) => b.use(['#c79a66', '#b98b5c', '#d2a873'][k % 3], { vary: 0.06, snow: 0.6 }),
    brace: (p, q) => { b.use('#3f6663', { vary: 0.03, snow: 0.2 }); bar(b, p, q, 0.022, 0.012); bar(b, [p[0], q[1], p[2]], [q[0], p[1], q[2]], 0.022, 0.012); },
    braced: [1, 3, 4, 6],
  });
  tarps(b);
  // Le palan : une potence de fer, sa contrefiche, la chaîne, la palette.
  foot(b, 1.06, 1.29, () => {
    b.use(IRON, { vary: 0.02, snow: 0.3 });
    both((s) => bar(b, [s * 0.05, -0.2, 0], [s * 0.05, 1.24, 0], 0.022, 0.034, [1, 0, 0]));
    for (let k = 0; k < 6; k++) bar(b, [k % 2 ? -0.05 : 0.05, 0.1 + k * 0.18, 0], [k % 2 ? 0.05 : -0.05, 0.28 + k * 0.18, 0], 0.014, 0.014);
    b.use('#d98a52', { glow: 1, vary: 0, snow: 0.3 });
    bar(b, [0.16, 1.26, 0], [-0.4, 1.26, 0], 0.05, 0.05);
    b.use(IRON, { vary: 0.02, snow: 0.3 });
    bar(b, [-0.04, 0.96, 0], [-0.26, 1.24, 0], 0.026, 0.026);
    b.move(-0.32, 0, 0, () => {
      pulley(b, 1.15, 0.6, 0.058, () => b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }), () => b.use('#5c6b70', { glow: 1, vary: 0, snow: 0 }));
      b.use('#8a5c3b', { vary: 0.05, snow: 0.3 }).move(-0.04, 0.4, 0, () => b.box(0.22, 0.025, 0.16, { bevel: 0 }));
      for (const [x, y] of [[-0.05, 0], [0.05, 0], [0, 0.055]]) b.use(KILN[Math.round((x + 0.05) * 20)], { vary: 0.05, snow: 0.3 }).move(x - 0.04, 0.426 + y, 0, () => b.box(0.092, 0.052, 0.13, { bevel: 0 }));
      b.use('#5c6b70', { glow: 1, vary: 0, snow: 0 });
      both((s) => b.tube([[-0.04 + s * 0.1, 0.42, 0], [-0.04, 0.61, 0]], 0.007, 3));
    });
  });
  // Au pied : les briques en pile, les poutrelles, un fût de rivets.
  foot(b, TAU - 0.98, 1.43, () => { for (let j = 0; j < 3; j++) for (let k = 0; k < 3 - (j === 2 ? 1 : 0); k++) b.use(KILN[(j + k * 2) % 4], { vary: 0.05, snow: 0.5 }).move((k - (j === 2 ? 0.5 : 1)) * 0.105, j * 0.058, j % 2 ? 0.006 : -0.004, () => b.box(0.1, 0.055, 0.15, { bevel: 0 })); });
  foot(b, TAU - 1.34, 1.43, () => { b.use('#d98a52', { glow: 1, vary: 0.04, snow: 0.3 }); for (const [x, y] of [[-0.045, 0.03], [0.045, 0.03], [0, 0.085]]) { bar(b, [-0.2, y, x], [0.2, y, x], 0.06, 0.014, [0, 0, 1]); bar(b, [-0.2, y, x], [0.2, y, x], 0.016, 0.05, [0, 0, 1]); } });
}

/** Vers l'atomique : des tubes de couleur et leurs colliers, une bâche en grand, la bétonnière et les cônes. */
function tubesAndSheets(b: Builder): void {
  let n = 0;
  gantry(b, {
    post: (p, q) => { b.use((n++ >> 1) % 2 ? MUSTARD : SEA, { vary: 0.01, snow: 0.3 }).tube([p, q], 0.023, 5); b.use(SHELLAC, { vary: 0, snow: 0.6 }).move(...q, () => b.lathe([[0.029, -0.012], [0, 0.016]], 5)); },
    rail: (p, q) => { b.use(SHELLAC, { vary: 0.01, snow: 0.3 }).tube([along(p, q, -0.03), along(p, q, 1.03)], 0.0155, 4); },
    joint: (p) => { b.use('#e8684a', { vary: 0, snow: 0.2 }); const a = Math.atan2(p[0], p[2]); b.move(...p, () => b.turn(a, () => b.box(0.064, 0.056, 0.064, { bevel: 0, middle: true }))); },
    board: (k) => b.use(k % 2 ? TEAK : '#c58a50', { vary: 0.03, snow: 0.6 }),
    brace: (p, q) => { b.use('#e8684a', { vary: 0.01, snow: 0.2 }).tube([p, q], 0.012, 4); },
    braced: [1, 3, 4, 6],
  });
  tarp(b, 7, 0.04, 0.6, 5, 0.03);
  tarp(b, 2, 0.06, 0.98, 5, 0.03);
  tarp(b, 5, 0.06, 0.98, 5, 0.03);
  // La bétonnière, le ventre à la couleur du joueur.
  foot(b, 1.06, 1.43, () => b.turn(-0.3, () => {
    b.use(MUSTARD, { vary: 0.01, snow: 0.3 });
    both((s) => { b.tube([[s * 0.11, -0.05, 0.1], [s * 0.11, 0.24, 0], [s * 0.11, -0.05, -0.1]], 0.014, 4); });
    b.move(0, 0.24, 0, () => b.pitch(0.75, () => {
      b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.3 }).lathe([[0, -0.14], [0.07, -0.13], [0.115, -0.04], [0.115, 0.03]], 10);
      b.use(SHELLAC, { vary: 0.01, snow: 0.3 }).lathe([[0.119, -0.012], [0.119, 0.03], [0.07, 0.13], [0.056, 0.13]], 10);
      b.use('#9aa0a0', { vary: 0, snow: 0 }).lathe([[0.058, 0.122], [0, 0.112]], 9);
    }));
    both((s) => b.move(s * 0.135, 0.05, 0.1, () => b.roll(Math.PI / 2, () => b.use(DARK, { vary: 0, snow: 0.2 }).lathe([[0, -0.014], [0.052, -0.014], [0.052, 0.014], [0, 0.014]], 9))));
  }));
  // Les cônes rayés gardent l'entrée du chantier.
  for (const [a, r] of [[0.62, 1.24], [TAU - 0.62, 1.24]]) foot(b, a, r, () => {
    b.use('#ff8a3a', { vary: 0.01, snow: 0.4 }).box(0.13, 0.018, 0.13, { bevel: 0 });
    b.lathe([[0.048, 0.016], [0.036, 0.07]], 8);
    b.use('#fffaf0', { vary: 0, snow: 0.4 }).lathe([[0.036, 0.07], [0.026, 0.115]], 8);
    b.use('#ff8a3a', { vary: 0, snow: 0.4 }).lathe([[0.026, 0.115], [0.01, 0.172], [0, 0.174]], 8);
  });
  // Les pots de peinture, sur une palette de carreaux clairs.
  foot(b, TAU - 1.02, 1.44, () => {
    b.use(TEAK, { vary: 0.04, snow: 0.4 }).box(0.3, 0.03, 0.18, { bevel: 0 });
    b.use(SHELLAC, { vary: 0.02, snow: 0.6 }).move(-0.07, 0.03, 0, () => b.box(0.13, 0.11, 0.14, { bevel: 0.01 }));
    for (const [x, y, z, c] of [[0.06, 0.03, 0.03, SEA], [0.06, 0.03, -0.05, MUSTARD], [-0.07, 0.14, 0, '#e8684a']] as const) b.move(x, y, z, () => { b.use(CHROME, { glow: 1, vary: 0, snow: 0.1 }).lathe([[0.036, 0], [0.036, 0.07]], 8); b.use(c, { vary: 0, snow: 0 }).lathe([[0.038, 0.05], [0.038, 0.074], [0, 0.07]], 8); });
  });
}

/** Vers les étoiles : deux anneaux ouverts sur des mâts de bois miel, des fils de lumière, des abeilles porteuses. */
function ringsOfLight(b: Builder): void {
  const n = 22;
  const u = (k: number): number => lerp(OPEN - 0.06, TAU - OPEN + 0.06, k / n);
  // Un anneau : la piste de bois miel, la lisse de céramique, un trait de lumière dessous.
  LEVELS.forEach((level, l) => {
    const y = level + l * 0.12;
    const [from, to] = l ? [3, n - 3] : [0, n];
    const [r0, r1] = [INNER - 0.01, OUTER + 0.01];
    for (let k = from; k < to; k++) {
      const [p, q] = [u(k), u(k + 1)];
      b.use(k % 2 ? HONEY : '#dcac70', { vary: 0.04, snow: 0.4 }).face([on(p, r0 + 0.02, y), on(p, r1 - 0.03, y), on(q, r1 - 0.03, y), on(q, r0 + 0.02, y)]);
      if (k % 4 < 2) ceramic(b); else b.use(WHITE, { tint: 1, vary: 0, snow: 0.5 });
      b.face([on(p, r1, y - 0.03), on(q, r1, y - 0.03), on(q, r1 + 0.008, y + 0.045), on(p, r1 + 0.008, y + 0.045)]).face([on(p, r1 + 0.008, y + 0.045), on(q, r1 + 0.008, y + 0.045), on(q, r1 - 0.032, y + 0.045), on(p, r1 - 0.032, y + 0.045)]);
      b.face([on(q, r1 - 0.032, y - 0.004), on(p, r1 - 0.032, y - 0.004), on(p, r1 - 0.032, y + 0.045), on(q, r1 - 0.032, y + 0.045)]);
      ceramic(b);
      b.face([on(q, r0, y - 0.03), on(p, r0, y - 0.03), on(p, r0, y + 0.014), on(q, r0, y + 0.014)]).face([on(q, r0, y + 0.014), on(p, r0, y + 0.014), on(p, r0 + 0.024, y + 0.014), on(q, r0 + 0.024, y + 0.014)]);
      b.use(AQUA, { glow: 2, vary: 0, snow: 0 }).face([on(q, r1, y - 0.03), on(p, r1, y - 0.03), on(p, r0, y - 0.03), on(q, r0, y - 0.03)]);
    }
    for (const [k, s] of [[from, 1], [to, -1]]) { const a = u(k); const end = [on(a, r0, y - 0.03), on(a, r1, y - 0.03), on(a, r1 + 0.008, y + 0.045), on(a, r1 - 0.032, y + 0.045), on(a, r1 - 0.032, y + 0.002), on(a, r0, y + 0.014)]; ceramic(b); b.face(s > 0 ? end : end.reverse()); }
  });
  // Les mâts, courbés comme des tiges, une goutte de lumière au bout.
  for (let k = 0; k <= BAYS; k++) {
    const a = upright(k);
    const top = k > 0 && k < BAYS ? 1.12 : 0.62;
    honey(b);
    b.tube([on(a, OUTER + 0.07, -0.26), on(a, OUTER + 0.05, 0.3), on(a, OUTER + 0.055, top * 0.7), on(a, OUTER - 0.04, top)], [0.034, 0.026, 0.021, 0.014], 6);
    b.use(AMBER, { glow: 2, vary: 0, snow: 0 }).move(...on(a, OUTER - 0.045, top + 0.02), () => b.ball(0.03, 0.036, 0.03, { detail: 0 }));
  }
  // Les fils de lumière tissent la paroi, d'un anneau à l'autre.
  b.use(AQUA, { glow: 2, vary: 0, snow: 0 });
  for (let k = 0; k < 20; k++) { const a = lerp(upright(1), upright(7), (k + 0.5) / 20); b.tube([on(a - 0.07, INNER, LEVELS[0]), on(a + 0.07, INNER, LEVELS[1] + 0.1)], 0.005, 3); }
  tarp(b, 7, 0.06, 0.38, 4, 0.03);
  tarp(b, 2, 0.46, 0.87, 4, 0.04);
  tarp(b, 5, 0.46, 0.87, 4, 0.04);
  // Deux abeilles porteuses, un panneau de céramique au bout de leurs fils.
  for (const [a, r, y, yaw] of [[1.0, 1.34, 1.0, 0.3], [TAU - 0.95, 1.34, 0.94, -0.2]]) foot(b, a, r, () => b.move(0, y, 0, () => b.turn(yaw, () => {
    ceramic(b);
    b.lathe([[0, -0.03], [0.055, -0.022], [0.085, 0.005], [0.055, 0.034], [0, 0.045]], 10);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[0.084, -0.004], [0.112, 0.004], [0.084, 0.014]], 10);
    b.use(AMBER, { glow: 2, vary: 0, snow: 0 }).move(0, 0.01, 0.075, () => b.ball(0.024, 0.02, 0.02, { detail: 0 }));
    b.use(AQUA, { glow: 2, vary: 0, snow: 0 });
    both((s) => b.tube([[s * 0.04, -0.01, 0], [s * 0.09, -0.2, 0]], 0.005, 3));
    b.move(0, -0.36, 0, () => { ceramic(b); b.box(0.24, 0.17, 0.028, { bevel: 0.01 }); b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }); both((q) => b.move(0, 0.03, q * 0.0145, () => b.turn(q > 0 ? 0 : Math.PI, () => b.face(box(0.19, 0.012, 0, 0).map(([x, z]): Vec3 => [x, z, 0.001]))))); });
  })));
  // Au pied : les panneaux qui attendent, un jeune plant.
  foot(b, 1.02, 1.44, () => { for (let k = 0; k < 3; k++) { if (k === 1) honey(b); else ceramic(b); b.move((k - 1) * 0.008, k * 0.034, 0, () => b.turn(k * 0.12, () => b.box(0.24, 0.03, 0.17, { bevel: 0.008 }))); } });
  foot(b, TAU - 1.1, 1.44, () => { ceramic(b); b.lathe([[0.045, -0.04], [0.075, 0.07], [0.062, 0.07], [0, 0.058]], 10); shrub(b, 0, 0.12, 0, 0.075, 9, LEAF[0], LEAF[1]); });
}

const SCAFFOLDS: ReadonlyArray<(b: Builder) => void> = [polesAndRopes, oakAndWheel, ironAndHoist, tubesAndSheets, ringsOfLight];

export const SCHEMES: Record<string, Scheme> = {
  'make:market@2': stoa,
  'make:market@3': halle,
  'make:market@4': arcade,
  'make:market@5': superette,
  'make:market@6': lilypads,
};

/** Une part changée suffit à une version de terrain : `raise(5012, { ...SCHEMES['make:market@2'], base: stilts })`. */
/** Une part changée suffit à une version de terrain : `raise(5012, { ...SCHEMES['make:market@2'], base: stilts })`. */
/** Une part changée suffit à une version de terrain : `raise(5012, { ...SCHEMES['make:market@2'], base: stilts })`. */
/** Une part changée suffit à une version de terrain : `raise(5012, { ...SCHEMES['make:market@2'], base: stilts })`. */
export const MARKETS: Record<string, () => MeshData> = {
  ...Object.fromEntries(Object.entries(SCHEMES).map(([name, plan], k) => [name, (): MeshData => raise(5012 + k, plan)])),
  ...Object.fromEntries(SCAFFOLDS.map((draw, k) => [`scaffold${k + 2}`, (): MeshData => { const b = new Builder(5032 + k); draw(b); return b.build(); }])),
};
