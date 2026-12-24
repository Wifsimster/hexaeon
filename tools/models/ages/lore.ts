import { along, basket, BONE, cloth, cover, cream, CREAM, facing, ground, jar, knot, ladder, normal, over, pan, pegs, pile, pole, rafters, ridgecap, ring, rock, ROPE, scaffold, sheaf, size, TAU, team, tuft, upright, WHITE, wattle, type Spot, type Stage } from '../buildings.ts';
import {
  agave, AMBER, AQUA, arch, ASHLAR, bar, blocks, blooms, box, BRICK, bricksOn, ceramic, CHROME, CLAYTILE, coping, COPPER, crownOf, DARK, disc, DRESSED, gaslight, GOLD, halo, HONEY, honey, KILN, LAMP, LEAF, LIME, loft, MINT, MUSTARD, OAK, oblong,
  painted, PATINA, petal, PLASTER, plate, plaza, prow, round, roundDoor, sash, SEA, sheer, SHELLAC, shell, shrub, slabs, SLATE, slopes, TEAK, TERRAZZO, TILE, tiles, walls, type Flat,
} from '../epochs.ts';
import { WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';
import { arc, curtain, raise, type Scheme } from './arms.ts';

/**
 * La maison du savoir, là où l'on apprend de quoi changer d'époque : le cercle des anciens et ses six terrains, puis les scribes,
 * l'université, l'académie, le laboratoire, l'observatoire.
 * Ce qui ne change jamais : la roue du ciel dressée bien haut (un soleil d'or dans son anneau, une lune qui court dessus), et à ses
 * pieds le cercle de sièges autour de la pierre gravée. L'anneau devient sphère armillaire, coupole, atome, puis étoile.
 * Façade vers +z, ouverte : on entre dans le cercle. `tint: 1` porte la couleur du joueur.
 */

type Paint = (i: number, j: number) => void;

// ------------------------------------------------- outils, communs à toutes

const both = (draw: (s: number) => void): void => { for (const s of [-1, 1]) draw(s); };
const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);
const pick = <T>(b: Builder, of: readonly T[]): T => of[Math.floor(b.random() * of.length) % of.length];
const polar = (u: number, r: number, y: number): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
/** Se placer sur le cercle, face au dehors ; `u` en tours, 0 devant. */
const around = (b: Builder, u: number, r: number, y: number, draw: () => void): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));
const striped = (b: Builder, sway = 0): Paint => (i) => (i % 2 ? cream(b, sway) : team(b, sway));
/** Une face tournée vers `out`, quel que soit l'ordre de ses coins. */
const toward = (b: Builder, p: readonly Vec3[], out: Vec3, light = 1): void => void b.face(dot(cross(sub(p[1], p[0]), sub(p[2], p[0])), out) < 0 ? [...p].reverse() : p, light);

/** Une pente en croissant autour de la pierre, ouverte devant, plus haute au fond (`swell`). `inward` : elle regarde vers la cour. */
interface Moon { from: Flat; to: Flat; u0?: number; u1?: number; belly?: number; swell?: number; inward?: boolean }
const moon = ({ from, to, u0 = 0.15, u1 = 0.85, belly = 0, swell = 0.1, inward = false }: Moon): Spot => (u, v) => {
  const a = inward ? lerp(u1, u0, u) : lerp(u0, u1, u);
  const y = lerp(from[1], to[1], v) + belly * Math.sin(Math.min(1, Math.max(0, v)) * Math.PI);
  return polar(a, lerp(from[0], to[0], v), y * (1 - swell * Math.cos(a * TAU)));
};
/** Une étoffe à cheval sur le faîte de deux pentes qui se répondent ; `u` et `w` se comptent sur la pente du dehors. */
function strap(b: Builder, outer: Spot, inner: Spot, u: number, w: number, o: { low?: number; lift?: number; nu?: number; nv?: number; paint?: Paint } = {}): void {
  const { low = 0.08, lift = 0.1, nu = 2, nv = 5, paint = (_, j) => (j === 1 ? cream(b, 0) : team(b, 0)) } = o;
  for (const roof of [outer, inner]) {
    // Le long de la pente l'étoffe s'en écarte ; au faîte elle le coiffe, et les deux pans se rejoignent.
    const lay: Spot = (p, q) => {
      const [x, v] = [(roof === inner ? 1 - u : u) + (p - 0.5) * w, low + q * (1 - low)];
      const [at, out, top] = [roof(x, v), normal(roof, x, Math.min(v, 0.9)), Math.max(0, v - 0.6) / 0.4];
      const n = unit([lerp(out[0], 0, top), lerp(out[1], 1, top), lerp(out[2], 0, top)]);
      return [at[0] + n[0] * lift, at[1] + n[1] * lift, at[2] + n[2] * lift];
    };
    cloth(b, lay, nu, nv, paint);
    // Le bas, taillé en pointes.
    for (const q of [0, 0.5]) { const [m, n] = [lay(q + 0.25, 0), lay(q + 0.25, 0.1)]; team(b, 0); b.face([lay(q, 0), along(m, n, -0.6), lay(q + 0.5, 0)]); }
  }
}
/** Ferme un bout du croissant : `end` 0 à droite, 1 à gauche ; des piliers du bas au faîte, comme un pignon. */
function horn(b: Builder, outer: Spot, inner: Spot, end: 0 | 1, foot: number, paint: () => void, tuck = 0): void {
  const [o, i] = [(v: number): Vec3 => outer(end, v), (v: number): Vec3 => inner(1 - end, v)];
  const out = unit(sub(outer(end, 0.5), outer(end ? 0.95 : 0.05, 0.5)));
  const [p, q] = [along(o(0), i(0), tuck), along(i(0), o(0), tuck * 0.5)];
  const line = [[p[0], foot, p[2]], [q[0], foot, q[2]], ...[0, 0.33, 0.67, 1].map(i), ...[0.67, 0.33, 0].map(o)] as Vec3[];
  paint();
  toward(b, line.map((v): Vec3 => [v[0] + out[0] * 0.012, v[1], v[2] + out[2] * 0.012]), out);
}
/** Un anneau de section ronde autour de l'axe y, `n` tronçons peints un à un. */
function torus(b: Builder, r: number, t: number, n: number, m: number, paint: (i: number) => void, wave: (a: number) => number = () => 1): void {
  const at = (i: number, j: number): Vec3 => { const [a, c] = [((i % n) / n) * TAU, (j / m) * TAU]; const q = t * wave(i % n); return [Math.sin(a) * (r + Math.cos(c) * q), Math.sin(c) * q, Math.cos(a) * (r + Math.cos(c) * q)]; };
  for (let i = 0; i < n; i++) { paint(i); for (let j = 0; j < m; j++) b.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]); }
}
/** Des cordes tendues de l'anneau au soleil. */
const cords = (b: Builder, r: number, inner: number, n: number, spin = 0, color: string = ROPE): void => {
  for (let k = 0; k < n; k++) b.use(color, { vary: 0.03, snow: 0.2 }).tube([polar(k / n + spin, inner, 0), polar(k / n + spin, r, 0)], 0.0065, 3);
};
/** Le soleil d'or, un peu bosselé, cerclé de courts rayons dans le plan de l'anneau. */
function sun(b: Builder, r: number, color = '#f3b53a', rays = 8, long = 0.42, glow: 0 | 1 | 2 | 3 = 0): void {
  b.use(color, { vary: 0.04, snow: 0.3, glow }).ball(r, r, r, { detail: 1, flat: true });
  for (let k = 0; k < rays; k++) b.use(mix(color, '#fff0b8', 0.45), { vary: 0.03, snow: 0.3, glow }).turn((k * TAU) / rays, () => b.move(0, 0, r * 0.94, () => b.pitch(Math.PI / 2, () => b.lathe([[r * 0.2, 0], [0, r * long]], 4))));
}

/** La lune, une perle claire posée sur l'anneau, à `u` tours. */
const moonstone = (b: Builder, u: number, r: number): void => void b.use('#eef0ea', { vary: 0.02, snow: 0.3 }).move(...polar(u, r, 0.012), () => b.ball(0.044, 0.044, 0.044, { detail: 1 }));

/** La pierre gravée, au cœur du cercle : un soleil, son anneau, ses rayons, et le bâton dont l'ombre dit l'heure. */
interface Table { r: number; h: number; n?: number; foot?: number; rough?: number; rays?: number; side: () => void; top?: () => void; ink: () => void; style?: () => void }
function dial(b: Builder, { r, h, n = 14, foot = -0.2, rough = 0.03, rays = 8, side, top, ink, style }: Table): void {
  side();
  b.lathe([[r * 1.02, foot], [r * 1.05, h * 0.35], [r, h - 0.014], [r * 0.93, h]], n, { smooth: false, rough });
  (top ?? side)();
  b.lathe([[r * 0.95, h], [0, h + 0.002]], n);
  const y = h + 0.005;
  ink();
  b.lathe([[r * 0.8, y], [r * 0.7, y]], 18);
  b.lathe([[r * 0.33, y], [r * 0.24, y]], 14);
  b.lathe([[r * 0.13, y], [0, y]], 8);
  for (let k = 0; k < rays; k++) b.turn(((k + 0.5) * TAU) / rays, () => b.face([[r * 0.085, y, r * 0.4], [-r * 0.085, y, r * 0.4], [0, y, r * 0.66]]));
  if (style) { style(); b.tube([[0, h - 0.01, 0], [0, h + r * 0.62, -r * 0.12]], [r * 0.055, r * 0.012], 5); }
}
/** Le cercle des sièges, chacun tourné vers la pierre. */
const seats = (b: Builder, r: number, us: readonly number[], draw: (k: number) => void): void => us.forEach((u, k) => around(b, u, r, 0, () => b.turn(Math.PI, () => draw(k))));
/** Le coussin d'un ancien, à la couleur du joueur. */
const cushion = (b: Builder, y: number, r: number, pale = false): void => {
  if (pale) cream(b, 0); else team(b, 0);
  b.move(0, y, 0, () => loft(b, oblong(r * 1.98, r * 1.98, r * 0.32), [[-r * 0.1, 0], [r * 0.04, r * 0.17], [-r * 0.06, r * 0.34], [-r * 0.42, r * 0.4]]));
};

// ============================================= âge de pierre : la prairie

const YARD = (a: number): number => 0.72 + 0.016 * Math.sin(a * 3 + 0.9);
/** Les sièges : ouverts devant, où l'on entre. */
const RING = [0.13, 0.235, 0.34, 0.66, 0.765, 0.87] as const;
/** L'ocre des gravures. */
const OCHRE = '#a8431f';

/** Prairie : un croissant de chaume autour de la pierre, la roue du ciel tendue entre deux mâts. */
const plains = (stage: Stage): MeshData => {
  const b = new Builder(3301);
  ground(b, YARD, 7);
  const outer = moon({ from: [0.668, 0.27], to: [0.53, 0.6], belly: 0.045 });
  const inner = moon({ from: [0.395, 0.4], to: [0.53, 0.6], belly: 0.03, inward: true });
  const plan = (u: number): Flat => { const p = polar(lerp(0.155, 0.845, u), 0.6, 0); return [p[0], p[2]]; };
  const post = (u: number): Flat => { const p = polar(lerp(0.155, 0.845, u), 0.42, 0); return [p[0], p[2]]; };
  const mast = 0.335;

  dial(b, { r: 0.165, h: 0.1, side: () => b.use('#b5aa9b', { vary: 0.05, snow: 0.6 }), top: () => b.use('#cdc3b3', { vary: 0.02, snow: 0.7 }), ink: () => b.use(stage ? OCHRE : '#a69b8c', { vary: 0.03, snow: 0.2 }), style: stage === 2 ? () => b.use(BONE, { snow: 0.2 }) : undefined });
  if (stage < 2) {
    pegs(b, ring(0, 0, 0.665), 9, 0.13);
    for (let k = 0; k < 9; k++) { const [x, z] = post((k + 0.5) / 9); rock(b, x, 0.02, z, 0.04 + b.random() * 0.012); }
  }
  if (stage === 0) {
    pile(b, 0.44, 0.42, 0.7, 6);
    for (const [x, z, a] of [[-0.5, 0.3, 0.4], [-0.42, 0.42, 1.0], [-0.36, 0.3, 0.1]]) sheaf(b, x, 0.07, z, 1.05, a, true);
    basket(b, -0.24, -0.42, 1, '#b9b0a2');
    for (const [x, z, a] of [[0.36, -0.36, 0.5], [0.26, -0.46, 1.1]]) b.move(x, 0, z, () => b.turn(a, () => sheaf(b, 0, 0.02, 0, 1.1)));
    // L'anneau, encore à terre, une gaule que l'on plie.
    b.move(-0.02, 0.05, 0.44, () => b.pitch(0.05, () => torus(b, 0.2, 0.015, 20, 5, (i) => (i > 13 ? team(b, 0) : b.use('#b98f58', { vary: 0.08 })))));
    return b.build();
  }

  for (let k = 0; k < 8; k++) { const [x, z] = post((k + 0.5) / 8); pole(b, [x, -0.2, z], [x, 0.44, z], 0.021, k % 2 ? WOOD : WOOD_DARK, { around: 6 }); }
  if (stage === 1) {
    for (let k = 0; k < 9; k++) { const [x, z] = plan((k + 0.5) / 9); pole(b, [x, -0.2, z], [x, 0.36, z], 0.018, WOOD_DARK, { around: 5 }); }
    wattle(b, plan, 0.42, 0.98, 0.24, 11, 5);
    for (const roof of [outer, inner]) rafters(b, roof, 14, [0.4]);
    b.use(WOOD, { vary: 0.08 }).tube(seq(16).map((u) => over(outer, u, 1, 0.01)), 0.02, 6);
    cover(b, outer, { rows: 2, to: 0.45, u0: 0.62, u1: 0.99 });
    cover(b, inner, { rows: 2, to: 0.5, u0: 0.02, u1: 0.22 });
    strap(b, outer, inner, 0.5, 0.1, { nv: 4, lift: 0.035 });
    both((s) => pole(b, [s * mast, -0.25, -0.1], [s * mast * 0.94, 1.2, -0.1], 0.022, WOOD_DARK, { around: 6 }));
    b.move(0.02, 0.26, 0.3, () => b.pitch(1.15, () => torus(b, 0.23, 0.017, 20, 5, (i) => (i % 4 ? b.use('#b98f58', { vary: 0.08 }) : team(b, 0)))));
    ladder(b, [-0.24, 0.02, -0.18], [-0.31, 0.62, -0.42]);
    scaffold(b, 0.44, 0.34, -0.9, 0.26, 0.3);
    sheaf(b, -0.42, 0.07, 0.42, 1, 0.7, true);
    return b.build();
  }

  // Le mur du dehors, chaulé d'argile claire, une frise de pointes à la couleur du joueur.
  b.use('#e3c394', { vary: 0.02, snow: 0.2 });
  curtain(b, 0.61, 0.05, -0.3, 0.36, 0.155, 0.845, 22);
  for (let k = 0; k < 20; k++) { const [a, c, m] = [0.08, 0.92, 0.5].map((q) => lerp(0.17, 0.83, (k + q) / 20)); team(b, 0); b.face([polar(a, 0.616, 0.09), polar(c, 0.616, 0.09), polar(m, 0.616, 0.2)]); }
  for (const u of [0.155, 0.845]) around(b, u, 0.52, 0, () => pole(b, [0, -0.2, 0.1], [0, 0.36, 0.1], 0.026, WOOD_DARK, { around: 6 }));
  // Le chaume, puis les toiles qui l'enjambent, une par clan.
  for (const [u0, u1] of [[0, 0.34], [0.34, 0.67], [0.67, 1]]) {
    cover(b, outer, { rows: 4, width: 0.1, u0, u1 });
    cover(b, inner, { rows: 3, width: 0.1, u0, u1 });
  }
  for (const end of [0, 1] as const) horn(b, outer, inner, end, 0.33, () => b.use('#c99a52', { vary: 0.04, snow: 0.3 }));
  for (let k = 0; k < 12; k++) ridgecap(b, outer(k / 12, 1), outer((k + 1) / 12, 1));
  for (let k = 0; k < 5; k++) strap(b, outer, inner, 0.08 + k * 0.21, 0.11, { lift: 0.113 });

  // Les sièges : des billots et leurs coussins.
  seats(b, 0.305, RING, (k) => {
    b.use(k % 2 ? '#a5764a' : '#94683f', { vary: 0.06, snow: 0.3 }).lathe([[0.052, -0.05], [0.048, 0.075]], 8, { smooth: false });
    b.use('#e2bd8a', { snow: 0.4 }).move(0, 0.075, 0, () => b.lathe([[0.048, 0], [0, 0.002]], 8));
    cushion(b, 0.072, 0.052, k % 3 === 1);
  });

  // La roue du ciel : une gaule cintrée, gainée de cuir, le soleil de paille, la lune de silex.
  both((s) => {
    pole(b, [s * mast, -0.25, -0.1], [s * mast * 0.94, 1.27, -0.1], 0.024, WOOD_DARK, { around: 6, bend: 0.3 });
    b.use(WHITE, { tint: 1, vary: 0.02 }).move(s * mast * 0.97, 0.62, -0.1, () => b.lathe([[0.026, 0], [0.032, 0.008], [0.031, 0.09], [0.024, 0.1]], 7));
    for (let k = 0; k < 3; k++) b.use(k === 1 ? CREAM : WHITE, { tint: k === 1 ? 0 : 1, vary: 0.02, sway: 0.03 }).blade([s * mast * 0.945, 1.25, -0.1], [s * (0.5 - k * 0.45), 1, (k - 1) * 0.3], 0.15, 0.05, [0, 0.2, 1]);
  });
  const hub: Vec3 = [0, 0.955, -0.1];
  for (const [q, y] of [[1, 0.17], [-1, 0.13]]) both((s) => {
    const from: Vec3 = [s * mast * 0.95, hub[1] + q * y, -0.1];
    b.use(ROPE, { vary: 0.03 }).tube([from, [s * 0.215, hub[1] + q * 0.125, -0.1 - q * 0.05]], 0.0085, 4);
    knot(b, ...from, 0.03);
  });
  b.move(...hub, () => b.pitch(1.18, () => {
    torus(b, 0.25, 0.025, 24, 6, (i) => (i % 6 === 0 ? cream(b, 0) : i % 6 < 3 ? team(b, 0) : b.use('#b07c44', { vary: 0.05, snow: 0.3 })));
    cords(b, 0.24, 0.08, 8, 0.0625);
    sun(b, 0.098, '#f3b53a', 8, 0.5);
    moonstone(b, 0.62, 0.255);
  }));

  // La peau du ciel : les étoiles que l'on montre aux enfants.
  b.move(-0.42, 0, 0.43, () => b.turn(0.55, () => skymap(b, 0.27, 0.36)));
  jar(b, 0.44, 0.41, 0.72);
  basket(b, 0.34, 0.51, 0.72, '#e6dccb');
  return b.build();
};
/** Une peau teinte à l'indigo dans son cadre, semée d'étoiles : la grande casserole et sa polaire. Face à +z. */
function skymap(b: Builder, w: number, h: number, wood: string = WOOD_DARK, dye = '#37446e'): void {
  both((s) => pole(b, [s * w * 0.5, -0.2, 0.02], [s * w * 0.47, h + 0.07, -0.03], 0.014, wood, { around: 5 }));
  for (const y of [0.06, h + 0.02]) pole(b, [-w * 0.62, y, 0.012 - y * 0.12], [w * 0.62, y, 0.012 - y * 0.12], 0.012, wood, { around: 5, both: true });
  b.pitch(-0.12, () => {
    const at = (x: number, y: number, z: number): Vec3 => [x * w * 0.43, 0.085 + y * (h - 0.09), z];
    const rim = [[-0.92, 0.04], [-0.3, 0], [0.4, 0.02], [0.95, 0.06], [0.86, 0.5], [0.96, 0.95], [0.3, 1], [-0.4, 0.98], [-0.95, 0.94], [-0.86, 0.45]] as const;
    b.use(dye, { vary: 0.03, snow: 0.2 }).face(rim.map(([x, y]) => at(x, y, 0.012)));
    b.use(mix(dye, '#c9a070', 0.5), { vary: 0.03 }).face(rim.map(([x, y]) => at(x, y, 0.004)).reverse());
    const stars = [[-0.62, 0.7], [-0.34, 0.78], [-0.1, 0.66], [0.12, 0.58], [0.2, 0.34], [0.56, 0.36], [0.5, 0.62], [0.62, 0.86], [-0.55, 0.26]] as const;
    b.use('#ffe7a6', { vary: 0, snow: 0, glow: 3 });
    for (const [k, [x, y]] of stars.entries()) { const q = k > 6 ? 0.03 : 0.021; const [px, py] = at(x, y, 0); for (const [u, v] of [[q, q * 0.28], [q * 0.28, q]]) b.face([[px - u, py, 0.017], [px, py - v, 0.017], [px + u, py, 0.017], [px, py + v, 0.017]]); }
  });
}

// ======================================== âge de pierre : les autres terrains

const BARKS = { low: '#5a3d28', high: '#8d6846' } as const;
const MOSS = ['#5b6d35', '#687b3a', '#788c42'] as const;
const LOGS = ['#8d6540', '#7c5636', '#9f744a'] as const;
const CUT = '#e2b981';
/** Un coussin de mousse. */
const pad = (b: Builder, x: number, y: number, z: number, r: number): void => void b.use(pick(b, MOSS), { vary: 0.07, snow: 1 }).move(x, y, z, () => b.lathe([[r, -0.004], [r * 0.8, r * 0.28], [0, r * 0.42]], 6, { rough: 0.14 }));
/** Un tronc vivant, évasé sur ses racines ; rend sa tête. */
function trunk(b: Builder, x: number, z: number, h: number, r: number, lean: Flat = [0, 0]): Vec3 {
  const top: Vec3 = [x + lean[0], h, z + lean[1]];
  b.use('#76543a', { vary: 0.06, snow: 0.3 }).tube([[x, -0.3, z], [x, 0.04, z], [x + lean[0] * 0.2, h * 0.3, z + lean[1] * 0.2], [x + lean[0] * 0.55, h * 0.65, z + lean[1] * 0.55], top], [r * 1.5, r * 1.35, r, r * 0.86, r * 0.62], 8);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.57 + b.random();
    const p = (q: number, y: number): Vec3 => [x + Math.sin(a) * r * q, y, z + Math.cos(a) * r * q];
    b.use(k % 2 ? '#6b4c33' : '#6d6a3a', { vary: 0.06, snow: 0.5 }).tube([p(0.7, r * 1.5), p(1.6, 0.03), p(2.3, -0.05)], [r * 0.5, r * 0.4, r * 0.15], 5);
  }
  return top;
}

/** Forêt : le cercle se tient entre des troncs vivants. La pierre est une souche dont on compte les cernes, l'anneau deux jeunes arbres noués. */
const woods = (stage: Stage): MeshData => {
  const b = new Builder(3302);
  const done = stage === 2;
  ground(b, YARD, 4, '#8d6b44');
  for (let k = 0; k < 12; k++) {
    const [x, , z] = polar(k * 0.381, 0.3 + 0.36 * b.random(), 0);
    const a = b.random() * TAU;
    b.use(pick(b, ['#b5803c', '#c9973f', '#a4602f', '#93ad4f']), { vary: 0.08, snow: 0.5 }).blade([x, 0.03, z], [Math.cos(a), 0.16, Math.sin(a)], 0.045, 0.026, [0, 1, 0]);
  }
  for (const u of [0.07, 0.42, 0.6, 0.93]) {
    const [x, , z] = polar(u, 0.65, 0);
    for (let k = 0; k < 7; k++) { const a = k * 2.4 + u * 9; b.use(k % 2 ? '#5f9440' : '#7fb04e', { vary: 0.08, sway: 0.05, snow: 0.8 }).blade([x, 0.005, z], [Math.cos(a), 0.8 - (k % 3) * 0.2, Math.sin(a)], 0.12, 0.042, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.95, 0.06, 0.03); }
  }

  // La souche : autant de cernes que d'hivers, et les entailles des anciens.
  const [r, h] = [0.185, 0.125];
  b.use('#6f4d33', { vary: 0.06, snow: 0.4 }).lathe([[r * 1.35, -0.2], [r * 1.25, 0.02], [r * 1.06, 0.06], [r, h]], 15, { smooth: false, rough: 0.05 });
  for (let k = 0; k < 5; k++) b.use(k % 2 ? '#c9935a' : CUT, { vary: 0.02, snow: 0.6 }).lathe([[r * (0.98 - k * 0.196), h + k * 0.0012], [Math.max(0, r * (0.784 - k * 0.196)), h + 0.0012 + k * 0.0012]], 15);
  if (stage) {
    b.use(OCHRE, { snow: 0.1 });
    for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.face([[r * 0.09, h + 0.008, r * 0.42], [-r * 0.09, h + 0.008, r * 0.42], [0, h + 0.008, r * 0.78]]));
    b.lathe([[r * 0.24, h + 0.009], [0, h + 0.009]], 9);
  }
  for (let k = 0; k < 4; k++) b.turn(k * 1.57 + 0.6, () => b.use('#6b4c33', { vary: 0.06, snow: 0.5 }).tube([[0, 0.06, r * 0.9], [0, 0.03, r * 1.4], [0, -0.03, r * 1.8]], [0.045, 0.032, 0.01], 5));

  // Trois arbres au fond, deux chandelles moussues devant, et quatre toits d'écorce entre eux.
  const feet = [0.155, 0.325, 0.5, 0.675, 0.845].map((u) => polar(u, 0.52, 0));
  const lush = [[0.74, 0.056, 0], [1.13, 0.06, 0.2], [1.27, 0.066, 0.21], [1.17, 0.06, 0.2], [0.74, 0.056, 0]] as const;
  lush.forEach(([high, q, s], k) => {
    const [x, , z] = feet[k];
    const top = trunk(b, x, z, high, q, [x * 0.1, z * 0.1]);
    if (s) return crownOf(b, [[top[0], top[1] + s * 0.4, top[2], s], [top[0] * 0.86 - z * 0.2, top[1], top[2] * 0.86 + x * 0.2, s * 0.72]], 62, 0.118);
    b.use(CUT, { snow: 0.5 }).move(...top, () => b.lathe([[q * 0.62, 0], [0, q * 0.12]], 8));
    if (done) for (const [y, pale] of [[0.62, 0], [0.655, 1], [0.69, 0]]) { if (pale) cream(b, 0); else team(b, 0); b.move(x + x * 0.09, y, z + z * 0.09, () => b.lathe([[q * 0.74, 0], [q * 0.82, 0.006], [q * 0.8, 0.034], [q * 0.7, 0.036]], 8)); }
  });
  for (let k = 0; k < 4; k++) {
    const [p, q] = [feet[k], feet[k + 1]];
    const n = unit([p[0] + q[0], 0, p[2] + q[2]]);
    const at = (f: number, out: number, y: number): Vec3 => { const m = along(p, q, f); return [m[0] + n[0] * out, y, m[2] + n[2] * out]; };
    if (!stage) {
      if (k !== 2) for (let j = 0; j < 2; j++) pole(b, at(0.14, 0.06 + j * 0.06, 0.035), at(0.86, 0.06 + j * 0.06, 0.035), 0.03, LOGS[j], { around: 7, both: true, bend: 0.3 });
      continue;
    }
    const top = k === 1 || k === 2 ? 0.74 : 0.66;
    const [left, right] = [at(0.05, 0, top), at(0.95, 0, top)];
    const outer = pan(at(0.02, 0.135, 0.2), at(0.98, 0.135, 0.2), right, left, 0.012);
    const inner = pan(at(0.96, -0.15, 0.34), at(0.04, -0.15, 0.34), left, right, 0.012);
    for (let j = 0; j < (done ? 4 : 2); j++) pole(b, at(0.1, 0.075, 0.03 + j * 0.056), at(0.9, 0.075, 0.03 + j * 0.056), 0.031, LOGS[(j + k) % 3], { around: 6, both: true, bend: 0.2 });
    pole(b, along(left, right, -0.06), along(left, right, 1.06), 0.024, BARKS.high, { around: 6, both: true });
    if (!done) {
      for (const roof of [outer, inner]) for (let j = 0; j < 4; j++) pole(b, roof((j + 0.5) / 4, 0), roof((j + 0.5) / 4, 1), 0.013, j % 2 ? WOOD : WOOD_PALE, { around: 5, tip: 'none' });
      if (k !== 1) cover(b, outer, { rows: 1, to: 0.34, width: 0.12, u1: 0.998, plank: true, ...BARKS });
      if (k === 2) cover(b, inner, { rows: 1, to: 0.4, width: 0.12, u1: 0.998, plank: true, ...BARKS });
      if (k === 1) strap(b, outer, inner, 0.5, 0.36, { lift: 0.03, nv: 4 });
      continue;
    }
    for (const roof of [outer, inner]) {
      cover(b, roof, { rows: 3, width: 0.135, thick: 0.036, u1: 0.998, plank: true, ...BARKS });
      for (let j = 0; j < 2; j++) pad(b, ...over(roof, 0.08 + ((k * 0.37 + j * 0.31) % 0.84), 0.12 + ((j * 0.43 + k * 0.2) % 0.7), 0.055), 0.045 + b.random() * 0.02);
    }
    strap(b, outer, inner, 0.5, 0.5, { lift: 0.085 });
  }

  // Les deux jeunes arbres, cintrés et noués : l'anneau est vivant.
  const [hy, hz, R] = [0.93, -0.12, 0.25];
  const turnAt = (t: number): number => lerp(-0.5, 0.53, t) * Math.PI;
  const bow = (s: number, t: number): Vec3 => { const a = turnAt(t); return [s * Math.cos(a) * R, hy + Math.sin(a) * R, hz - Math.sin(a) * 0.06]; };
  if (stage) both((s) => {
    const path: Vec3[] = [[s * 0.13, -0.2, hz + 0.02], [s * 0.115, 0.2, hz + 0.03], [s * 0.045, 0.5, hz + 0.05], ...seq(9).slice(1).map((t) => bow(s, 0.06 + t * 0.94)), [-s * 0.1, hy + R + 0.09, hz - 0.07]];
    b.use('#a98254', { vary: 0.05, snow: 0.4 }).tube(path, path.map((_, k) => lerp(0.033, 0.014, k / (path.length - 1))), 6);
    for (let k = 0; k < (done ? 15 : 5); k++) {
      const p = bow(s, 0.24 + (k / 15) * 0.8);
      const out = unit([p[0], p[1] - hy + 0.05, (k % 3) * 0.05 - 0.05]);
      b.use(k % 3 ? '#79b54c' : '#a3cf62', { vary: 0.09, sway: 0.04, snow: 0.8 }).leaf([p[0] + out[0] * 0.02, p[1] + out[1] * 0.02, p[2]], out, 0.1, 1, 0.04, 0.55);
    }
  });
  if (done) {
    for (const [y, z] of [[0.66, hz + 0.06], [1.19, hz - 0.06]]) b.use(ROPE, { vary: 0.04 }).move(0, y, z, () => b.ball(0.04, 0.034, 0.038, { detail: 0 }));
    // Des rubans noués, un par ancien.
    both((s) => { for (let k = 0; k < 4; k++) { const t = 0.2 + k * 0.2; if (k % 2) cream(b, 0.02); else team(b, 0.02); b.move(...bow(s, t), () => b.roll(s * turnAt(t), () => b.lathe([[0.027, -0.055], [0.034, -0.04], [0.034, 0.04], [0.027, 0.055]], 7))); } });
    b.move(0, hy, hz, () => b.pitch(Math.PI / 2 - 0.22, () => {
      cords(b, 0.24, 0.08, 6, 0.08, '#b9a06a');
      sun(b, 0.098, '#f2ab30', 8, 0.5);
      moonstone(b, 0.63, 0.25);
    }));
    seats(b, 0.315, [0.125, 0.225, 0.345, 0.655, 0.775, 0.875], (k) => {
      b.use(k % 2 ? LOGS[0] : LOGS[1], { vary: 0.06, snow: 0.3 }).lathe([[0.056, -0.05], [0.05, 0.08]], 8, { smooth: false });
      b.use(CUT, { snow: 0.4 }).move(0, 0.08, 0, () => b.lathe([[0.05, 0], [0, 0.002]], 8));
      cushion(b, 0.077, 0.052, k % 3 === 1);
    });
    // Le tronc aux entailles : l'histoire du clan, année après année ; des champignons au pied.
    b.move(-0.44, 0, 0.43, () => {
      b.use(LOGS[0], { vary: 0.03, snow: 0.4 }).lathe([[0.062, -0.2], [0.055, 0.3], [0.06, 0.4]], 9, { smooth: false });
      b.use(CUT, { snow: 0.5 }).lathe([[0.06, 0.4], [0, 0.405]], 9);
      for (let k = 0; k < 6; k++) b.use(k % 3 === 1 ? WHITE : CREAM, { tint: k % 3 === 1 ? 1 : 0, vary: 0.02, snow: 0.1 }).move(0, 0.06 + k * 0.055, 0, () => b.lathe([[0.0615, 0], [0.066, 0.004], [0.0655, 0.022], [0.06, 0.026]], 9));
    });
    for (const [x, z, s] of [[-0.34, 0.5, 1.1], [-0.31, 0.46, 0.7], [0.5, 0.36, 1.2], [0.46, 0.42, 0.8]]) b.move(x, 0.015, z, () => b.size(s, s, s, () => {
      b.use('#f3e8d4', { snow: 0.2 }).lathe([[0.014, -0.01], [0.012, 0.045]], 5);
      b.use('#c98a4b', { vary: 0.08, snow: 0.8 }).move(0, 0.036, 0, () => b.lathe([[0.012, 0], [0.042, 0.004], [0.034, 0.024], [0, 0.036]], 7));
    }));
    return b.build();
  }
  pegs(b, ring(0, 0, 0.665), 8, 0.14);
  b.move(0.42, 0, 0.42, () => b.turn(0.7, () => { for (let k = 0; k < 5; k++) { const [x, y] = [(k % 3) * 0.075 - 0.075 + (k > 2 ? 0.037 : 0), 0.04 + (k > 2 ? 0.062 : 0)]; pole(b, [x, y, -0.14], [x, y, 0.14], 0.036, LOGS[k % 3], { around: 7, both: true, bend: 0.1 }); } }));
  for (let k = 0; k < 5; k++) b.use(k % 2 ? BARKS.high : '#76543a', { vary: 0.06 }).move(-0.4 + (k % 2) * 0.02, 0.03 + k * 0.022, 0.42, () => b.turn(0.4 + k * 0.12, () => b.box(0.2, 0.018, 0.13, { bevel: 0 })));
  if (stage) { ladder(b, [0.2, 0.02, -0.16], [0.24, 0.6, -0.38]); b.move(-0.12, 0.09, 0.42, () => sun(b, 0.075, '#f0a02c', 0)); }
  return b.build();
};

const REEDS = { low: '#a39f58', high: '#dcd596' } as const;
const DRY = '#dccb86';
const WET = '#5d4d3b';
const DECK = ['#a18d69', '#8d7a59', '#b09a74'] as const;
/** Un marécage : la nappe d'eau, la vase de la rive, le talus. */
function pond(b: Builder, reach: (a: number) => number): void {
  const n = 28;
  const at = (k: number, f: number, y: number): Vec3 => { const a = (k / n) * TAU; const r = reach(a) * f; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0.8, 0.012, '#4b4032'], [0.93, 0.036, '#65553e'], [1, -0.03, '#66623c'], [0.985, -0.3, '#3d3429']];
  for (let i = 1; i < rows.length; i++) for (let k = 0; k < n; k++) b.use(rows[i][2], { vary: 0.05, snow: 0.8 }).face([at(k, rows[i][0], rows[i][1]), at(k + 1, rows[i][0], rows[i][1]), at(k + 1, rows[i - 1][0], rows[i - 1][1]), at(k, rows[i - 1][0], rows[i - 1][1])]);
  const deep = (k: number): number => 0.6 + 0.09 * Math.sin((k % n) * 0.673);
  for (let k = 0; k < n; k++) {
    b.use('#2f4a22', { glow: 1, vary: 0.02, snow: 0 }).face([at(k, deep(k), 0.021), at(k + 1, deep(k + 1), 0.021), [0, 0.021, 0]]);
    b.use('#5b7d36', { glow: 1, vary: 0.03, snow: 0 }).face([at(k, 0.89, 0.021), at(k + 1, 0.89, 0.021), at(k + 1, deep(k + 1), 0.021), at(k, deep(k), 0.021)]);
  }
}
/** Une touffe de joncs, une massette. */
function rush(b: Builder, x: number, z: number, s = 1): void {
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + b.random(); b.use(k % 3 ? '#7f9448' : '#a3ad5c', { vary: 0.1, sway: 0.12, snow: 0.4 }).blade([x + Math.cos(a) * 0.022, -0.03, z + Math.sin(a) * 0.022], [Math.cos(a) * 0.28, 1, Math.sin(a) * 0.28], (0.17 + b.random() * 0.12) * s, 0.026 * s, [Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5]); }
  b.use('#7c4a2a', { sway: 0.12, snow: 0.4 }).move(x + 0.02, 0.22 * s, z, () => b.lathe([[0, 0], [0.014, 0.01], [0.014, 0.06], [0, 0.072]], 5));
}
/** Une botte de roseau liée de place en place. */
function reed(b: Builder, path: readonly Vec3[], r: number | readonly number[], ties: readonly number[], n = 6): void {
  b.use(DRY, { vary: 0.08, snow: 0.7 }).tube(path, r, n);
  const last = path.length - 1;
  for (const [end, from] of [[0, 1], [last, last - 1]]) { const q = typeof r === 'number' ? r : r[end]; b.use('#c4b06a', { vary: 0.05, snow: 0.7 }); upright(b, path[end], along(path[from], path[end], 2), () => b.lathe([[q, -0.001], [0, q * 0.25]], n)); }
  for (const k of ties) {
    const [p, d] = [path[k], unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]))];
    b.use('#8a6236', { vary: 0.05, snow: 0.2 }).tube([-0.014, 0.014].map((f): Vec3 => [p[0] + d[0] * f, p[1] + d[1] * f, p[2] + d[2] * f]), (typeof r === 'number' ? r : r[k]) * 1.22, n);
  }
}
/** Un héron debout, face à +z. */
function heron(b: Builder): void {
  both((s) => b.use('#d9a441', { snow: 0 }).tube([[s * 0.018, 0, 0.005], [s * 0.02, 0.09, -0.01], [s * 0.016, 0.16, 0]], 0.0065, 4));
  b.use('#dfe5e6', { vary: 0.02, snow: 0.5 }).move(0, 0.2, -0.01, () => b.pitch(0.35, () => b.ball(0.05, 0.05, 0.095)));
  b.use('#eef1ee', { vary: 0.02, snow: 0.4 }).tube([[0, 0.215, 0.05], [0, 0.27, 0.085], [0, 0.33, 0.068], [0, 0.38, 0.06]], [0.03, 0.022, 0.018, 0.02], 6);
  b.move(0, 0.395, 0.07, () => b.ball(0.028, 0.026, 0.038));
  b.use('#eeb03c', { snow: 0.1 }).tube([[0, 0.393, 0.095], [0, 0.372, 0.2]], [0.013, 0.003], 5);
  both((s) => {
    b.use('#8b98a5', { vary: 0.03, snow: 0.5 }).move(s * 0.042, 0.205, -0.02, () => b.pitch(0.4, () => b.ball(0.016, 0.036, 0.09, { detail: 0 })));
    b.use('#2a1c16', { snow: 0 }).move(s * 0.024, 0.4, 0.082, () => b.ball(0.007, 0.008, 0.007, { detail: 0 }));
  });
  b.use('#39434d', { snow: 0.2, sway: 0.02 }).blade([0, 0.41, 0.045], [0, 0.15, -1], 0.1, 0.022, [0, 1, 0.2]);
}

/** Marais : un plancher rond sur pilotis, un tunnel de roseau courbé en croissant ; on lit le ciel dans une vasque d'eau. */
const fens = (stage: Stage): MeshData => {
  const b = new Builder(3303);
  const done = stage === 2;
  pond(b, (a) => 0.735 + 0.012 * Math.sin(a * 3 + 2));
  const y0 = 0.17;
  for (const [u, s] of [[0.09, 1], [0.2, 0.9], [0.43, 1], [0.62, 1.1], [0.9, 1.05], [0.8, 0.8]]) { const [x, , z] = polar(u, 0.655, 0); rush(b, x, z, s); }
  for (let k = 0; k < 7; k++) { const [x, , z] = polar(k < 4 ? 0.045 + k * 0.012 : 0.955 - k * 0.006, 0.66 - (k % 3) * 0.045, 0); b.use(k % 2 ? '#6f9c4c' : '#87b058', { vary: 0.08, snow: 0.3 }).move(x, 0.026 + k * 0.0006, z, () => b.lathe([[0.036, 0], [0, 0.004]], 7, { smooth: false })); }
  for (let k = 0; k < 10; k++) {
    const [x, , z] = polar((k + 0.5) / 10, 0.545, 0);
    pole(b, [x, -0.3, z], [x, stage ? y0 - 0.02 : y0 + 0.04 + (k % 3) * 0.02, z], 0.03, k % 2 ? WET : '#463a2d', { around: 6, bend: 0.3 });
    b.use('#5f6b3c', { vary: 0.1 }).move(x, 0, z, () => b.lathe([[0.037, 0], [0.034, 0.07]], 6));
  }
  // Le plancher : des planches fendues, coupées à la rondeur.
  const D = 0.605;
  for (const z of [-0.36, 0, 0.36]) { const x = Math.sqrt(D * D - z * z) * 0.95; pole(b, [-x, y0 - 0.045, z], [x, y0 - 0.045, z], 0.022, WET, { around: 5 }); }
  for (let k = 0; k < 16; k++) {
    const z = -D + ((k + 0.5) * 2 * D) / 16;
    if (!stage && (k < 5 || k > 10)) continue;
    b.use(DECK[(k * 2) % 3], { vary: 0.08, snow: 0.9 }).move((b.random() - 0.5) * 0.02, y0 - 0.03 + b.random() * 0.006, z, () => b.turn((b.random() - 0.5) * 0.02, () => b.box(Math.sqrt(D * D - z * z * 0.96) * 2 + (b.random() - 0.5) * 0.03, 0.03, (D / 8) * 0.92, { bevel: 0 })));
  }
  // La passerelle.
  const ramp = (f: number, s: number, y = 0): Vec3 => [s, lerp(y0 - 0.005, 0.03, f) + y, lerp(0.56, 0.728, f)];
  for (let k = 0; k < 4; k++) facing(b, ramp((k + 0.5) / 4, 0), [1, 0, 0], [0, -0.75, 1], () => b.use(DECK[k % 3], { vary: 0.1, snow: 0.9 }).box(0.26, 0.022, 0.052, { bevel: 0 }));
  both((s) => {
    for (const f of [0.1, 0.95]) { const p = ramp(f, s * 0.15); pole(b, [p[0], -0.25, p[2]], [p[0], p[1] + 0.15, p[2]], 0.014, WET, { around: 5 }); }
    b.use(ROPE, { vary: 0.03 }).tube([ramp(0.1, s * 0.15, 0.13), ramp(0.5, s * 0.15, 0.09), ramp(0.95, s * 0.15, 0.13)], 0.007, 4);
  });

  // La vasque, et le ciel dedans.
  b.move(0, y0, 0, () => {
    b.use('#a87c4a', { vary: 0.05, snow: 0.4 }).lathe([[0.12, 0], [0.175, 0.05], [0.19, 0.085]], 16, { smooth: false });
    for (const y of [0.02, 0.05]) b.use('#c79d63', { vary: 0.05 }).move(0, y, 0, () => b.lathe([[0.14 + y * 0.9, 0], [0.152 + y * 0.9, 0.009], [0.144 + y * 0.9, 0.018]], 16));
    b.use(DRY, { vary: 0.05, snow: 0.5 }).lathe([[0.19, 0.08], [0.203, 0.092], [0.196, 0.106], [0.172, 0.106], [0.166, 0.085]], 16);
    b.use('#3f8fa0', { glow: 1, vary: 0.01, snow: 0 }).lathe([[0.172, 0.09], [0, 0.0905]], 16);
    if (!done) return;
    b.use('#ffd873', { glow: 1, vary: 0, snow: 0 });
    b.lathe([[0.128, 0.0935], [0.112, 0.0935]], 18);
    b.move(0.02, 0, 0.012, () => b.lathe([[0.046, 0.094], [0, 0.0945]], 10));
    b.use('#dff3ee', { glow: 1, vary: 0, snow: 0 });
    for (const [x, z, q] of [[-0.075, 0.05, 0.014], [0.09, -0.04, 0.012], [-0.05, -0.07, 0.016], [0.07, 0.08, 0.011]]) b.face([[x - q, 0.095, z], [x, 0.095, z + q], [x + q, 0.095, z], [x, 0.095, z - q]]);
  });

  // Le tunnel de roseau et ses arches de bottes liées.
  const barrel = (inward: boolean, from = 0): Spot => (u, v) => {
    const [a, w] = [lerp(0.165, 0.835, inward ? 1 - u : u), lerp(from, 1, v) * Math.PI * 0.5];
    return polar(a, 0.462 + (inward ? -1 : 1) * 0.142 * Math.max(0, Math.cos(w)) ** 0.8, y0 + 0.42 * (1 - 0.13 * Math.cos(a * TAU)) * Math.sin(w));
  };
  const [outer, inner, low] = [barrel(false), barrel(true, 0.46), barrel(true)];
  if (stage) for (const u of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
    const path = [...seq(5).map((v) => over(outer, u, v * 0.96, 0.05)), ...seq(5).reverse().map((v) => over(low, 1 - u, v * 0.96, 0.05))];
    const last = path[path.length - 1];
    reed(b, [[path[0][0], y0 - 0.04, path[0][2]], ...path, [last[0], y0 - 0.04, last[2]]], 0.024, [3, 6, 10]);
  }
  if (stage === 1) {
    for (const [roof, v] of [[outer, 0.4], [outer, 0.75], [low, 0.72]] as const) b.use('#c79d63', { vary: 0.08 }).tube(seq(18).map((u) => over(roof, u, v, 0.02)), 0.012, 4);
    cover(b, outer, { rows: 2, to: 0.5, u0: 0.4, u1: 0.8, width: 0.075, thick: 0.03, ...REEDS });
    strap(b, outer, inner, 0.5, 0.1, { nv: 4, lift: 0.03 });
  }
  if (done) {
    for (const [u0, u1] of [[0, 0.33], [0.33, 0.67], [0.67, 1]]) { cover(b, outer, { rows: 4, u0, u1, width: 0.095, thick: 0.03, ...REEDS }); cover(b, inner, { rows: 2, u0, u1, width: 0.095, thick: 0.03, ...REEDS }); }
    for (let k = 0; k < 5; k++) strap(b, outer, inner, 0.1 + k * 0.2, 0.118, { lift: 0.075, nv: 6, paint: (_, j) => (j === 1 || j === 3 ? cream(b, 0) : team(b, 0)) });
  }

  // La roue du ciel : une gerbe en rond entre deux colonnes à panache.
  const mast = 0.325;
  const top = y0 + 1.02;
  if (stage) both((s) => {
    reed(b, [[s * mast, y0 - 0.02, -0.1], [s * mast, y0 + 0.35, -0.1], [s * mast * 0.97, y0 + 0.7, -0.1], [s * mast * 0.95, top, -0.1]], [0.042, 0.036, 0.031, 0.034], [1, 2], 7);
    if (done) for (let k = 0; k < 9; k++) b.use(k % 3 === 0 ? WHITE : k % 2 ? '#e9d998' : REEDS.high, { tint: k % 3 === 0 ? 1 : 0, vary: 0.08, sway: 0.015, snow: 0.6 }).blade([s * mast * 0.95, top - 0.02, -0.1], [Math.cos(k * 0.7) * 0.6, 1, Math.sin(k * 0.7) * 0.6], 0.14, 0.04, [Math.cos(k * 0.7), 0.8, Math.sin(k * 0.7)]);
  });
  const wheel = (): void => torus(b, 0.245, 0.028, 24, 6, (i) => (i % 6 === 0 ? b.use('#8a6236', { vary: 0.05 }) : b.use(i % 2 ? DRY : '#e3d59a', { vary: 0.06, snow: 0.6 })), (i) => (i % 6 === 0 ? 1.25 : 1));
  if (!done) {
    b.move(stage ? 0.02 : 0.05, stage ? 0.4 : y0 + 0.03, stage ? 0.24 : -0.36, () => b.pitch(stage ? 1.2 : 0, () => b.size(stage ? 1 : 0.7, 1, stage ? 1 : 0.7, wheel)));
    for (const [x, z, a] of [[-0.44, 0.2, 0.3], [-0.37, 0.24, 0.5], [0.42, 0.18, -0.4]]) b.move(x, y0, z, () => b.turn(a, () => reed(b, [[0, 0.03, -0.2], [0, 0.03, 0], [0, 0.03, 0.2]], [0.05, 0.038, 0.052], [1], 7)));
    if (stage) ladder(b, [-0.2, y0, -0.14], [-0.27, 0.6, -0.36]);
    else for (const u of [0.25, 0.85]) { const [x, , z] = polar(u, 0.545, 0); cloth(b, pan([x, 0.12, z], [x + 0.11, 0.14, z + 0.01], [x + 0.1, 0.24, z + 0.01], [x, 0.24, z]), 2, 1, () => team(b, 0.03)); }
    return b.build();
  }
  const hub: Vec3 = [0, y0 + 0.79, -0.1];
  for (const q of [1, -1]) both((s) => b.use(ROPE, { vary: 0.03 }).tube([[s * mast * 0.96, hub[1] + q * 0.17, -0.1], [s * 0.205, hub[1] + q * 0.13, -0.1 - q * 0.05]], 0.0085, 4));
  b.move(...hub, () => b.pitch(1.2, () => {
    wheel();
    for (let k = 0; k < 4; k++) b.turn(((k + 0.5) * TAU) / 4, () => b.move(0, 0, 0.245, () => b.roll(Math.PI / 2, () => { team(b, 0); b.lathe([[0.034, -0.05], [0.037, -0.035], [0.037, 0.035], [0.034, 0.05]], 7); })));
    cords(b, 0.235, 0.08, 8, 0.0625);
    sun(b, 0.1, '#eda83a', 8, 0.5);
    moonstone(b, 0.66, 0.25);
  }));
  // Les tabourets d'osier, un héron qui écoute.
  seats(b, 0.325, [0.13, 0.235, 0.345, 0.655, 0.765, 0.87], (k) => b.move(0, y0, 0, () => {
    b.use('#a87c4a', { vary: 0.05, snow: 0.3 }).lathe([[0.05, 0], [0.036, 0.036], [0.05, 0.072]], 9, { smooth: false });
    cushion(b, 0.07, 0.052, k % 3 === 1);
  }));
  b.move(-0.42, y0, 0.34, () => b.turn(0.5, () => heron(b)));
  b.move(0.4, y0 - 0.015, 0.36, () => { jar(b, 0, 0, 0.72); basket(b, -0.06, 0.09, 0.62, '#e6dccb', 0.02); });
  return b.build();
};

const STONES = ['#cfc8bb', '#bfb7aa', '#aca59a', '#c9bda9', '#b7b0a6'] as const;
const LAUZE = ['#7c7f86', '#8b8f96', '#9aa0a6', '#898685', '#a3a4a4'] as const;
/** De la pierre sèche : des assises inégales, des pierres de toutes largeurs. */
function masonry(b: Builder, wall: Spot, rows: number, wide: number, deep = 0.018): void {
  const cuts = [0];
  for (let k = 0; k < rows; k++) cuts.push(cuts[k] + 0.7 + b.random() * 0.6);
  let far = 0;
  for (let i = 0; i < 16; i++) far += size(sub(wall((i + 1) / 16, 0.5), wall(i / 16, 0.5)));
  const cols = Math.max(4, Math.round(far / 0.16));
  b.use('#7d756a', { vary: 0, snow: 0 });
  for (let i = 0; i < cols; i++) b.face([[i, 0], [i + 1, 0], [i + 1, 1], [i, 1]].map(([p, q]) => over(wall, p / cols, q, -0.012)));
  for (let k = 0; k < rows; k++) {
    const [lo, hi] = [cuts[k] / cuts[rows], cuts[k + 1] / cuts[rows]];
    const n = Math.max(1, Math.round(far / wide));
    const x = [0];
    for (let i = 0; i < n; i++) x.push(x[i] + 0.62 + b.random() * 0.86);
    const lean = x.map((_, i) => (i % n ? ((b.random() - 0.5) * 0.3) / n : 0));
    for (let i = 0; i < n; i++) {
      const [out, gu, gv] = [deep * (0.45 + b.random() * 0.9), 0.05 / n, 0.09 / rows];
      const at = (j: number, s: number, v: number, lift: number, inset: number): Vec3 => over(wall, x[j] / x[n] + lean[j] * s + inset * gu, v - (inset ? s * gv : 0), lift);
      const base = [at(i, -1, lo, -0.01, 0), at(i + 1, -1, lo, -0.01, 0), at(i + 1, 1, hi, -0.01, 0), at(i, 1, hi, -0.01, 0)];
      const top = [at(i, -1, lo, out, 1), at(i + 1, -1, lo, out, -1), at(i + 1, 1, hi, out, -1), at(i, 1, hi, out, 1)];
      const c = pick(b, STONES);
      b.use(c, { vary: 0.05, snow: 0.7 }).face(top);
      b.use(mix(c, '#fff6e4', 0.12), { vary: 0.03, snow: 1 }).face([top[3], top[2], base[2], base[3]]);
      b.use(mix(c, '#5d564c', 0.12), { vary: 0.03, snow: 0.4 }).face([base[0], top[0], top[3], base[3]]).face([top[1], base[1], base[2], top[2]]);
    }
  }
}
/** Une couronne à plat, de `r0` à `r1`, en y ; un ton par dalle. */
const paving = (b: Builder, r0: number, r1: number, y: number, u0: number, u1: number, n: number, colors: readonly string[] = STONES): void => {
  for (let i = 0; i < n; i++) { const [a, c] = [lerp(u0, u1, i / n), lerp(u0, u1, (i + 1) / n)]; b.use(pick(b, colors), { vary: 0.04, snow: 1 }).face([polar(a, r1, y), polar(c, r1, y), polar(c, r0, y), polar(a, r0, y)]); }
};
/** La pierre percée : un seul bloc dressé, l'œil en (0, 0) ; `drop` : de l'œil au sol. `painted` : des dents peintes autour de l'œil. */
function pierced(b: Builder, R: number, drop: number, painted: boolean): void {
  const m = 20;
  const edge = (k: number): Flat => {
    const a = ((k % m) / m) * TAU;
    const [s, c, q] = [Math.sin(a), Math.cos(a), R * 1.59 + 0.012 * Math.sin((k % m) * 2.7) + 0.01 * Math.sin((k % m) * 5.1)];
    return c > -0.55 ? [s * q, c * q] : [s * 0.31 * (1 - (c + 0.55) * 0.2), -drop];
  };
  const eye = (k: number, f = 1): Flat => [Math.sin((k / m) * TAU) * R * f, Math.cos((k / m) * TAU) * R * f];
  const deep = ([x, y]: Flat, z: number): Vec3 => [x, y, z];
  const inset = ([x, y]: Flat): Flat => [x * 0.94, y > -0.3 ? y * 0.94 : y];
  for (let k = 0; k < m; k++) {
    const [e0, e1] = [edge(k), edge(k + 1)];
    for (const s of [1, -1]) {
      b.use(STONES[1], { vary: 0.035, snow: 0.6 });
      toward(b, [deep(inset(e0), 0.075 * s), deep(inset(e1), 0.075 * s), deep(eye(k + 1, 1.2), 0.066 * s), deep(eye(k, 1.2), 0.066 * s)], [0, 0, s]);
      if (painted) { if (k % 2) cream(b, 0); else team(b, 0); }
      toward(b, [deep(eye(k, 1.2), 0.066 * s), deep(eye(k + 1, 1.2), 0.066 * s), deep(eye(k + 1), 0.052 * s), deep(eye(k), 0.052 * s)], [0, 0, s]);
      if (e0[1] === e1[1]) continue;
      b.use(STONES[0], { vary: 0.04, snow: 0.9 });
      toward(b, [deep(e0, 0.05 * s), deep(e1, 0.05 * s), deep(inset(e1), 0.075 * s), deep(inset(e0), 0.075 * s)], [e0[0], e0[1] + 0.3, s * 0.3]);
    }
    if (e0[1] !== e1[1]) { b.use(STONES[2], { vary: 0.05, snow: 1 }); toward(b, [deep(e0, -0.05), deep(e1, -0.05), deep(e1, 0.05), deep(e0, 0.05)], [e0[0] + e1[0], e0[1] === -drop || e1[1] === -drop ? 0 : e0[1] + e1[1], 0]); }
    b.use('#9d968b', { vary: 0.04, snow: 0.6 });
    toward(b, [deep(eye(k), -0.052), deep(eye(k + 1), -0.052), deep(eye(k + 1), 0.052), deep(eye(k), 0.052)], [-eye(k)[0], -eye(k)[1], 0]);
  }
}

/** Montagne : des gradins de pierre sèche creusés dans la pente, un toit de lauzes au fond, et la pierre percée où passe le soleil. */
const heights = (stage: Stage): MeshData => {
  const b = new Builder(3304);
  const done = stage === 2;
  masonry(b, (u, v) => polar(u, (0.705 + 0.012 * Math.sin(u * TAU * 3 + 1)) * (1 - v * 0.02), lerp(-0.3, 0.04, v)), 3, 0.24, 0.02);
  b.use('#b9ab93', { vary: 0.02, snow: 0.85 }).lathe([[0.698, 0.038], [0.5, 0.042], [0, 0.045]], 26);
  for (let k = 0; k < 9; k++) { const [x, , z] = polar(0.86 + k * 0.035, 0.27 + (k % 3) * 0.16, 0); b.use(pick(b, STONES), { vary: 0.05, snow: 0.9 }).move(x, 0.043, z, () => b.lathe([[0.066, 0], [0.058, 0.012], [0, 0.014]], 7, { smooth: false, rough: 0.12, spin: k })); }
  for (const u of [0.1, 0.17, 0.4, 0.55, 0.83, 0.9]) tuft(b, polar(u, 0.69, 0.035), 0.9);
  b.move(0, 0.04, 0, () => dial(b, { r: 0.165, h: 0.085, n: 11, rough: 0.05, side: () => b.use('#a9a297', { vary: 0.05, snow: 0.7 }), top: () => b.use('#d8d0c2', { vary: 0.02, snow: 0.8 }), ink: () => b.use(stage ? '#3d6a86' : '#c3baab', { vary: 0.02, snow: 0.2 }), style: done ? () => b.use('#5d4a3d', { snow: 0.2 }) : undefined }));

  // Deux gradins, un mur de fond plus haut au milieu.
  const [u0, u1] = [0.155, 0.845];
  const back = (u: number): number => (done ? 0.3 + 0.15 * Math.sin(((u - u0) / (u1 - u0)) * Math.PI) : 0.28);
  const inside = (r: number, lo: number, hi: (u: number) => number): Spot => (u, v) => { const a = lerp(u1, u0, u); return polar(a, r, lerp(lo, hi(a), v)); };
  masonry(b, inside(0.4, 0.03, () => 0.135), 1, 0.14, 0.014);
  paving(b, 0.4, 0.51, 0.137, u0, u1, 20);
  if (stage) {
    masonry(b, inside(0.505, 0.13, () => 0.235), 1, 0.15, 0.014);
    paving(b, 0.505, 0.62, 0.237, u0, u1, 20);
    masonry(b, inside(0.615, 0.23, back), 1, 0.16, 0.014);
    masonry(b, (u, v) => { const a = lerp(u0, u1, u); return polar(a, 0.69 - v * 0.02, lerp(-0.02, back(a), v)); }, done ? 4 : 3, 0.17, 0.02);
    for (let i = 0; i < 20; i++) {
      const [a, c] = [lerp(u0, u1, i / 20), lerp(u0, u1, (i + 1) / 20)];
      const [p, q] = [back(a) + 0.012, back(c) + 0.012];
      b.use(pick(b, STONES), { vary: 0.04, snow: 1 }).face([polar(a, 0.695, p), polar(c, 0.695, q), polar(c, 0.6, q), polar(a, 0.6, p)]).face([polar(a, 0.6, p), polar(c, 0.6, q), polar(c, 0.6, q - 0.03), polar(a, 0.6, p - 0.03)]);
    }
    // Les bouts des gradins.
    for (const u of [u0, u1]) for (const [r0, r1, y] of [[0.4, 0.51, 0.137], [0.505, 0.62, 0.237], [0.6, 0.695, back(u) + 0.012]]) { b.use(STONES[2], { vary: 0.05, snow: 0.4 }); toward(b, [polar(u, r0, 0), polar(u, r1, 0), polar(u, r1, y), polar(u, r0, y)], polar(u < 0.5 ? u - 0.25 : u + 0.25, 1, 0)); }
  }
  // Le toit du fond : des lauzes sur de courts piliers.
  const span = { u0: 0.305, u1: 0.695, swell: 0.06 };
  const outer = moon({ from: [0.7, 0.5], to: [0.585, 0.66], ...span });
  const inner = moon({ from: [0.455, 0.53], to: [0.585, 0.66], ...span, inward: true });
  if (stage) for (let k = 0; k < 5; k++) around(b, 0.325 + k * 0.0875, 0.485, 0.12, () => { for (let j = 0; j < 4; j++) b.use(STONES[(k + j) % 5], { vary: 0.05, snow: 0.6 }).move(0, j * 0.1, 0, () => b.turn((b.random() - 0.5) * 0.2, () => b.box(0.075 - j * 0.004, 0.101, 0.07, { bevel: 0 }))); });
  if (stage === 1) { rafters(b, outer, 8, [0.45]); rafters(b, inner, 8, [0.45]); strap(b, outer, inner, 0.5, 0.2, { nv: 3, lift: 0.03 }); }
  if (done) {
    for (const roof of [outer, inner]) tiles(b, roof, { rows: 3, wide: 0.125, thick: 0.03, under: '#4d4a4b', paint: () => b.use(pick(b, LAUZE), { vary: 0.08, snow: 1 }) });
    for (let k = 0; k < 9; k++) {
      const [p, q] = [outer(k / 9, 1), outer((k + 1) / 9, 1)];
      const m = along(p, q, 0.5);
      facing(b, [m[0], m[1] + 0.03, m[2]], sub(q, p), [m[0], 0, m[2]], () => b.use(pick(b, STONES), { vary: 0.05, snow: 1 }).box(0.17, 0.056, 0.1, { bevel: 0.01 }));
    }
    for (const end of [0, 1] as const) horn(b, outer, inner, end, 0.38, () => b.use(STONES[0], { vary: 0.03, snow: 0.3 }), 0.2);
    for (const u of [0.17, 0.5, 0.83]) strap(b, outer, inner, u, 0.16, { lift: 0.05, nv: 4 });
    // Les tapis tissés, sur les gradins : chacun a sa place.
    for (let k = 0; k < 9; k++) for (const [r0, r1, y, drop] of k % 2 ? [[0.392, 0.5, 0.14, 0.09]] : [[0.498, 0.61, 0.24, 0.09], [0.392, 0.5, 0.14, 0.075]]) {
      const lay: Spot = (p, v) => { const a = 0.19 + k * 0.0775 + (0.5 - p) * 0.071; return v < 0.45 ? polar(a, r0 - 0.012, y - drop * (1 - v / 0.45) + 0.004) : polar(a, lerp(r0 - 0.012, r1, (v - 0.45) / 0.55), y + 0.008); };
      for (const [v0, v1, pale] of [[0, 0.45, 0], [0.45, 0.62, 1], [0.62, 1, 0]]) { if (pale) cream(b, 0); else team(b, 0); b.face([lay(0, v0), lay(1, v0), lay(1, v1), lay(0, v1)]); }
    }
  }

  const [hy, hz, R] = [0.86, -0.255, 0.2];
  if (!done) {
    if (stage) { b.move(0, 0.13, 0.36, () => b.pitch(1.42, () => b.size(0.82, 0.74, 0.8, () => pierced(b, R, hy + 0.02, false)))); scaffold(b, 0, -0.26, 0, 0.34, 0.42); }
    pegs(b, ring(0, 0, 0.67), 8, 0.14);
    for (const x of [-0.42, 0.44]) for (let k = 0; k < 6; k++) b.use(pick(b, STONES), { vary: 0.06, snow: 0.6 }).move(x + ((k % 3) - 1) * 0.095, 0.045 + (k > 2 ? 0.062 : 0), 0.37 + (k > 2 ? 0.02 : 0), () => b.turn(b.random() * 0.4, () => b.box(0.088, 0.06, 0.1, { bevel: 0.01 })));
    return b.build();
  }
  // Le soleil d'ocre pend dans l'œil de la pierre.
  b.move(0, hy, hz, () => b.pitch(-0.1, () => {
    pierced(b, R, hy + 0.12, true);
    b.pitch(Math.PI / 2, () => { cords(b, R, 0.07, 6, 0.0833, '#8d6a4a'); sun(b, 0.092, '#eda436', 8, 0.5); moonstone(b, 0.58, R * 1.62); });
    for (const [k, y] of [-0.36, -0.44, -0.52].entries()) b.use(k === 1 ? CREAM : WHITE, { tint: k === 1 ? 0 : 1, vary: 0.02, snow: 0.1 }).face(([[-0.2, y], [0.2, y], [0.2, y + 0.05], [-0.2, y + 0.05]] as const).map(([x, q]): Vec3 => [x, q, 0.079]));
  }));
  seats(b, 0.29, [0.1, 0.225, 0.775, 0.9], (k) => { b.use(STONES[k % 5], { vary: 0.05, snow: 0.6 }).lathe([[0.056, 0], [0.05, 0.1]], 7, { smooth: false, rough: 0.06 }); cushion(b, 0.097, 0.052, k % 3 === 1); });
  // Des rochers où le cercle s'adosse, un cairn pour chaque passage.
  for (const [x, z, r, y] of [[-0.46, -0.44, 0.12, 0.2], [-0.4, -0.5, 0.095, 0.36], [0.48, -0.42, 0.105, 0.18]]) rock(b, x, y, z, r, pick(b, ['#a19b92', '#928c84', '#b0aaa0']), 1);
  let y = 0.045;
  for (let k = 0; k < 6; k++) { const r = 0.078 * (1 - k * 0.12); b.move(-0.44 + (b.random() - 0.5) * 0.015, y + r * 0.4, 0.42, () => b.size(1, 0.56, 1, () => rock(b, 0, 0, 0, r, STONES[(k * 2) % 5]))); y += r * 0.78; }
  b.move(0.42, 0.03, 0.42, () => b.turn(-0.5, () => skymap(b, 0.24, 0.3)));
  return b.build();
};

const BASALT = ['#61585c', '#534a50', '#6f656a', '#5b5156'] as const;
/** Une colonne de basalte : des pans inégaux, fendue en tambours, la tête plus claire. */
function organ(b: Builder, x: number, z: number, h: number, r: number): void {
  const [n, spin] = [5, b.random() * 2];
  const plan = Array.from({ length: n }, (_, k): Flat => { const [a, q] = [spin + ((k + (b.random() - 0.5) * 0.7) / n) * TAU, r * (0.94 + b.random() * 0.24)]; return [Math.sin(a) * q, Math.cos(a) * q]; });
  b.move(x, 0, z, () => {
    const cut = h * (0.35 + b.random() * 0.3);
    for (const [lo, hi, off] of [[-0.3, cut, 0], [cut, h, -0.004]]) { b.use(pick(b, BASALT), { vary: 0.09, snow: 0.25 }); loft(b, plan, [[off, lo], [off, hi - r * 0.17], [off - r * 0.14, hi]], false); }
    b.use(mix(BASALT[2], '#b0a5a2', 0.6), { vary: 0.06, snow: 0.5 });
    b.face(plan.map(([px, pz]): Vec3 => [px * 0.86, h - 0.001, pz * 0.86]));
  });
}
/** Un filet de lave entre deux lèvres noires, à plat. */
function vein(b: Builder, path: readonly Flat[], w: number, y: number): void {
  for (const [f, more, up, color, glow] of [[1, 0.018, 0, '#2a2125', 0], [1, 0, 0.004, '#ff5f16', 2], [0.42, 0, 0.007, '#ffbf4a', 2]] as const) for (let k = 1; k < path.length; k++) {
    const at = (i: number, s: number): Vec3 => {
      const [p, q] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const e = (w * 0.5 * (i === path.length - 1 ? 0.35 : 1) * f + more) * s;
      return [path[i][0] + ((q[1] - p[1]) / l) * e, y + up, path[i][1] - ((q[0] - p[0]) / l) * e];
    };
    b.use(color, { glow, vary: 0.03, snow: 0 });
    toward(b, [at(k - 1, 1), at(k - 1, -1), at(k, -1), at(k, 1)], [0, 1, 0]);
  }
}
/** Un claveau de l'anneau debout, le `k`-ième sur `n`, dans le plan x, y. */
function voussoir(b: Builder, k: number, n: number, R: number, paint: () => void): void {
  const [a0, a1] = [((k + 0.04) / n) * TAU, ((k + 0.96) / n) * TAU];
  const at = (a: number, r: number, z: number): Vec3 => [Math.sin(a) * r, Math.cos(a) * r, z];
  const [r0, r1, t, m] = [R - 0.042, R + 0.045 + (k % 2) * 0.008, 0.05, (a0 + a1) / 2];
  paint();
  for (const s of [1, -1]) toward(b, [at(a0, r0, t * s), at(a1, r0, t * s), at(a1, r1, t * s), at(a0, r1, t * s)], [0, 0, s]);
  for (const [r, s] of [[r1, 1], [r0, -1]]) toward(b, [at(a0, r, -t), at(a1, r, -t), at(a1, r, t), at(a0, r, t)], at(m, s, 0));
  for (const [a, s] of [[a0, -1], [a1, 1]]) toward(b, [at(a, r0, -t), at(a, r1, -t), at(a, r1, t), at(a, r0, t)], [Math.cos(a) * s, -Math.sin(a) * s, 0]);
}

/** Volcan : des orgues de basalte en demi-cercle, un vélum tendu sur leurs têtes ; la pierre est d'obsidienne, ses gravures de lave. */
const craters = (stage: Stage): MeshData => {
  const b = new Builder(3305);
  const done = stage === 2;
  ground(b, YARD, 0, '#875442');
  for (let k = 0; k < 12; k++) { const [x, , z] = polar((k + b.random() * 0.6) / 12, 0.67, 0); rock(b, x, 0.015, z, 0.02 + b.random() * 0.016, k % 3 ? pick(b, BASALT) : '#cfc3b4'); }
  // Les orgues, hautes au fond, basses aux deux bouts.
  const tall = (u: number): number => Math.sin(((u - 0.15) / 0.7) * Math.PI);
  for (let k = 0; k < 19; k++) {
    const u = 0.165 + (k / 18) * 0.67;
    const [x, , z] = polar(u, 0.625, 0);
    organ(b, x, z, Math.max(0.05, (0.3 + 0.42 * tall(u) ** 1.3 + (b.random() - 0.5) * 0.09) * (!stage ? 0.16 : !done && k > 11 ? 0.45 : 1)), 0.066 + b.random() * 0.008);
  }
  for (let k = 0; k < 15 && stage; k++) { const u = 0.17 + (k / 14) * 0.66; const [x, , z] = polar(u, 0.505, 0); organ(b, x, z, 0.12 + 0.13 * tall(u) + (k % 2) * 0.045, 0.062); }
  if (stage) for (const u of [0.035, 0.31, 0.7]) vein(b, [0.19, 0.26, 0.34, 0.41, 0.48].map((r, k): Flat => { const p = polar(u + [0, 0.012, -0.004, 0.02, 0.012][k], r, 0); return [p[0], p[2]]; }), 0.04, 0.034);
  dial(b, { r: 0.175, h: 0.095, n: 11, rough: 0.05, side: () => b.use('#2a2333', { vary: 0.12, glow: 1, snow: 0.1 }), top: () => b.use('#241d2e', { vary: 0.02, glow: 1, snow: 0.1 }), ink: () => (stage ? b.use('#ff8a2a', { glow: 2, vary: 0, snow: 0 }) : b.use('#51486a', { glow: 1, vary: 0, snow: 0 })), style: done ? () => b.use('#51486a', { glow: 1, snow: 0 }) : undefined });

  // L'anneau : des claveaux de basalte et de scorie, debout sur deux colonnes ; la bombe de lave tient sur sa pointe d'obsidienne.
  const [hy, hz, R] = [0.87, -0.2, 0.245];
  const raw = (k: number): void => void b.use(k % 2 ? '#95523f' : BASALT[k % 4], { vary: 0.05, snow: 0.4 });
  if (stage) both((s) => { organ(b, s * 0.125, hz, done ? 0.61 : 0.5, 0.075); organ(b, s * 0.235, hz + 0.03, 0.36, 0.06); });
  if (!done) {
    pegs(b, ring(0, 0, 0.675), 8, 0.14);
    for (let k = 0; k < 7; k++) b.move(-0.42 + (k % 3) * 0.09, 0.02 + (k > 2 ? 0.075 : 0) + (k > 5 ? 0.075 : 0), 0.4 + (k % 2) * 0.03, () => { raw(k); b.turn(b.random() * 0.4, () => b.box(0.085, 0.074, 0.09, { bevel: 0.011 })); });
    b.move(0.42, 0.055, 0.4, () => b.turn(0.7, () => { for (let k = 0; k < 5; k++) b.move(((k % 3) - 1 + (k > 2 ? 0.5 : 0)) * 0.092, k > 2 ? 0.08 : 0, -0.14, () => b.pitch(Math.PI / 2, () => { b.use(BASALT[k % 4], { vary: 0.08, snow: 0.3 }).lathe([[0, 0], [0.045, 0.001], [0.045, 0.28]], 7, { smooth: false }); b.use('#90868a', { vary: 0.05 }).lathe([[0.045, 0.28], [0, 0.283]], 7); })); }));
    if (stage) {
      b.move(0, 0.3, 0.32, () => b.pitch(-1.1, () => { for (let k = 0; k < 18; k++) if (k < 7 || k > 11) voussoir(b, k, 18, R, () => raw(k)); }));
      scaffold(b, 0, -0.06, 0, 0.36, 0.42);
      cloth(b, pan([-0.3, 0.42, -0.36], [-0.14, 0.42, -0.43], [-0.16, 0.6, -0.55], [-0.33, 0.58, -0.47]), 2, 2, striped(b));
    }
    return b.build();
  }
  organ(b, 0, hz + 0.03, 0.5, 0.07);
  b.move(0, hy, hz, () => b.pitch(-0.14, () => {
    for (let k = 0; k < 18; k++) voussoir(b, k, 18, R, () => (k % 6 === 0 ? team(b, 0) : k % 6 === 3 ? cream(b, 0) : raw(k >> 1)));
    b.use('#2a2333', { glow: 1, vary: 0.15, snow: 0 }).move(0, -R + 0.035, 0, () => b.lathe([[0.036, 0], [0.024, 0.06], [0.012, 0.12]], 5, { smooth: false }));
    b.pitch(Math.PI / 2, () => { sun(b, 0.1, '#f9a52c', 8, 0.5, 3); moonstone(b, 0.6, R + 0.055); });
  }));
  // Le vélum : onze lés, des orgues du fond aux piliers de la cour, le bas en pointes.
  const veil = moon({ from: [0.35, 0.4], to: [0.6, 0.66], u0: 0.235, u1: 0.765, belly: -0.03, swell: 0.12, inward: true });
  cloth(b, veil, 11, 3, striped(b));
  for (let i = 0; i < 11; i++) {
    const [p, q, m] = [veil(i / 11, 0), veil((i + 1) / 11, 0), veil((i + 0.5) / 11, -0.14)];
    for (const s of [0, 1]) { striped(b)(i, 0); const tip: Vec3 = [m[0] * (1 - s * 0.01), m[1] - 0.04, m[2] * (1 - s * 0.01)]; b.face(s ? [p, tip, q] : [q, tip, p]); }
  }
  for (const u of [0.25, 0.365, 0.635, 0.75]) { const p = veil((0.765 - u) / 0.53, 0.02); organ(b, p[0], p[2], p[1] + 0.005, 0.034); }
  seats(b, 0.3, [0.125, 0.235, 0.355, 0.645, 0.765, 0.875], (k) => { b.use(BASALT[k % 4], { vary: 0.06, snow: 0.3 }).lathe([[0.056, -0.05], [0.056, 0.07], [0.049, 0.08]], k % 2 ? 7 : 5, { smooth: false, spin: k }); cushion(b, 0.078, 0.052, k % 3 === 1); });
  b.move(-0.41, 0, 0.44, () => b.turn(0.28, () => skymap(b, 0.26, 0.33, BONE, '#5a2f45')));
  // Les éclats gravés, rangés par saison.
  for (let k = 0; k < 4; k++) b.move(0.36 + k * 0.055, 0.02, 0.5 - k * 0.055, () => b.turn(-0.5, () => b.pitch(-0.2, () => b.use(k % 2 ? '#75699a' : '#453b5c', { glow: 1, vary: 0.15, snow: 0.05 }).slab([[-0.024, 0], [0.024, 0], [0.032, 0.08], [0, 0.17 + (k % 2) * 0.04], [-0.032, 0.08]], 0.024))));
  jar(b, 0.52, 0.27, 0.6, '#a5482f');
  return b.build();
};

const DRIFT = { low: '#a99c88', high: '#ece5d7' } as const;
const HEMP = '#a8824a';
const driftwood = (b: Builder): string => mix(DRIFT.low, DRIFT.high, b.random());
/** Du bois flotté : pâle, un peu tordu, le bout usé. */
function drift(b: Builder, from: Vec3, to: Vec3, r: number, n = 6): void {
  const [m, j] = [along(from, to, 0.5), (): number => (b.random() - 0.5) * size(sub(to, from)) * 0.05];
  b.use(driftwood(b), { vary: 0.03, snow: 0.6 }).tube([from, [m[0] + j(), m[1] + j(), m[2] + j()], to], [r * 1.1, r * 0.95, r * 0.8], n);
  upright(b, to, along(from, to, 2), () => b.lathe([[r * 0.8, -0.001], [0, r * 0.4]], n));
}
/** Une vertèbre de baleine à plat : table ou siège. */
function vertebra(b: Builder, r: number, h: number, n = 9): void {
  for (const a of [0, 2.1, -2.1]) b.turn(a + Math.PI, () => b.use('#ecdcbb', { vary: 0.03, snow: 0.6 }).move(0, h * 0.5, r * 0.7, () => b.pitch(Math.PI / 2, () => b.slab([[-0.24 * r, 0], [0.24 * r, 0], [0.36 * r, r * 0.8], [0, r * 0.95], [-0.36 * r, r * 0.8]], h * 0.32))));
  b.use(BONE, { vary: 0.02, snow: 0.6 }).lathe([[r * 0.98, -0.03], [r, h * 0.08], [r * 0.86, h * 0.5], [r, h * 0.92], [r * 0.92, h], [0, h + 0.002]], n);
}
/** Une coquille Saint-Jacques à plat, la charnière vers -z. */
function scallop(b: Builder, [x, y, z]: Vec3, s: number, yaw: number, color: string): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    const p = (k: number, f: number, h: number): Vec3 => { const a = lerp(-1.25, 1.25, k / 5); return [Math.sin(a) * s * f, h * s, (Math.cos(a) * 1.15 * f - 0.55) * s]; };
    for (let k = 0; k < 5; k++) b.use(k % 2 ? color : mix(color, '#ffffff', 0.4), { vary: 0.03, snow: 0.5 }).face([p(k, 0.1, 0.12), p(k, 0.62, 0.4), p(k + 1, 0.62, 0.4), p(k + 1, 0.1, 0.12)]).face([p(k, 0.62, 0.4), p(k, 1, 0), p(k + 1, 1, 0), p(k + 1, 0.62, 0.4)], 0.95);
  }));
}
/** La carte des houles : des baguettes nouées pour les vagues, des coquillages pour les îles. Face à +z. */
function swellchart(b: Builder): void {
  both((s) => drift(b, [s * 0.15, -0.2, 0.02], [s * 0.14, 0.42, -0.03], 0.013, 5));
  b.move(0, 0.06, 0, () => b.pitch(-0.1, () => {
    const rods: ReadonlyArray<readonly [Flat, Flat, Flat]> = [
      ...[0, 0.17, 0.33].map((y) => [[-0.17, y], [0, y], [0.17, y]] as const),
      [[-0.13, 0], [-0.02, 0.17], [-0.13, 0.33]], [[0.13, 0], [0.02, 0.17], [0.13, 0.33]], [[-0.13, 0.05], [0, 0.12], [0.13, 0.05]], [[-0.13, 0.28], [0, 0.22], [0.13, 0.28]],
    ];
    for (const [k, rod] of rods.entries()) b.use('#8a6236', { vary: 0.06, snow: 0.3 }).tube(rod.map(([x, y], i): Vec3 => [x, y, 0.012 + (i % 2) * 0.008 + k * 0.001]), 0.0075, 4);
    for (const [x, y, c] of [[-0.06, 0.09, '#fff1e0'], [0.07, 0.25, '#fff1e0'], [0, 0.17, '#f0a03c'], [0.09, 0.09, '#e79f86'], [-0.09, 0.26, '#fff1e0']] as const) b.use(c, { vary: 0.02 }).move(x, y, 0.028, () => b.ball(0.02, 0.017, 0.012, { detail: 0 }));
  }));
}

/** Rivage : une cage de côtes de baleine, une voile cousue dessus, la roue pendue à sa vergue ; on y apprend la carte des houles. */
const shores = (stage: Stage): MeshData => {
  const b = new Builder(3306);
  const done = stage === 2;
  ground(b, YARD, 5, '#e8cf99');
  for (let k = 0; k < 9; k++) { const p = polar((k + 0.4) / 9, 0.655, 0.02); if (k % 2) scallop(b, p, 0.036, k * 2, ['#f0c9b4', '#e79f86', '#f6d9c4'][k % 3]); else rock(b, ...p, 0.02, pick(b, ['#a3a5a2', '#c9c5bd', '#b59f94'])); }
  // La pierre : la plus grande vertèbre, gravée au bleu de moule.
  b.move(0, 0.02, 0, () => {
    vertebra(b, 0.17, 0.1, 13);
    const y = 0.107;
    b.use(stage ? '#33607e' : '#d9c8a4', { vary: 0.02, snow: 0.2 });
    for (const [q0, q1] of [[0.136, 0.12], [0.056, 0.042], [0.022, 0]]) b.lathe([[q0, y], [q1, y]], 16);
    for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.face([[0.015, y, 0.068], [-0.015, y, 0.068], [0, y, 0.112]]));
    if (done) b.tube([[0, 0.1, 0], [0, 0.21, -0.02]], [0.009, 0.002], 5);
  });
  // Les côtes : le pied planté dehors, la pointe au-dessus du cercle.
  const cage: Spot = (u, v) => {
    const [a, t] = [lerp(0.16, 0.84, u), Math.max(0, v)];
    return polar(a, 0.655 + 0.05 * Math.sin(t * 2.2) - 0.36 * t ** 2.1, (0.02 + 0.74 * Math.sin(Math.min(1, t) * 1.45)) * (1 - 0.13 * Math.cos(a * TAU)));
  };
  const bays = 8;
  if (stage) for (let k = 0; k <= bays; k++) {
    if (!done && (k === 5 || k === 7)) continue;
    const path = seq(7).map((v) => over(cage, k / bays, v * 1.03, -0.022));
    path.unshift([path[0][0], -0.25, path[0][2]]);
    b.use(BONE, { vary: 0.03, snow: 0.4 }).tube(path, [0.03, 0.036, 0.037, 0.036, 0.033, 0.029, 0.024, 0.018, 0.01], 6);
  }
  if (stage) for (const v of done ? [0.27, 0.95] : [0.3, 0.66]) b.use(HEMP, { vary: 0.05, snow: 0.3 }).tube(seq(24).map((u) => over(cage, u, v, 0.016)), 0.0125, 4);
  // L'anneau : du bois cintré, gainé de toile, serré de chanvre.
  const wheel = (): void => torus(b, 0.245, 0.026, 24, 6, (i) => (i % 6 === 0 ? b.use(HEMP, { vary: 0.05 }) : i % 6 < 3 ? team(b, 0) : b.use(i % 2 ? '#d9cfbd' : '#e6decd', { vary: 0.03, snow: 0.5 })), (i) => (i % 6 === 0 ? 1.25 : 1));
  const [mx, mz] = [-0.36, -0.06];
  if (stage) drift(b, [mx, -0.25, mz], [mx + 0.05, 1.18, mz], 0.032);
  if (!done) {
    pegs(b, ring(0, 0, 0.675), 8, 0.14);
    for (let k = 0; k < 5; k++) { const [q, y] = [k % 3, 0.045 + (k > 2 ? 0.05 : 0)]; drift(b, [0.3 + q * 0.06, y, 0.3 + q * 0.03], [0.5 + q * 0.05, y, 0.52 - q * 0.04], 0.026); }
    b.move(0, stage ? 0.27 : 0.05, stage ? 0.31 : -0.4, () => b.pitch(stage ? 1.15 : 0.05, wheel));
    if (stage) { cloth(b, (u, v) => over(cage, 0.375 + u * 0.125, 0.3 + v * 0.6, 0.02), 2, 3, () => team(b)); ladder(b, [0.2, 0.02, -0.2], [0.27, 0.6, -0.42]); }
    else for (let k = 0; k < 3; k++) b.use(BONE, { vary: 0.03, snow: 0.4 }).tube(seq(6).map((t): Vec3 => [-0.46 + k * 0.05 + Math.sin(t * Math.PI) * 0.13, 0.04 + k * 0.025, 0.42 - t * 0.6]), [0.032, 0.035, 0.034, 0.03, 0.026, 0.02, 0.012], 6);
    return b.build();
  }
  // La voile, cousue d'une côte à l'autre, un lé sur deux ; dessous, un clayonnage bas en bois flotté.
  const sail: Spot = (u, v) => over(cage, u, lerp(0.3, 0.95, v), 0.02 - Math.abs(Math.sin(u * bays * Math.PI)) * 0.022);
  cloth(b, sail, bays * 2, 5, (i) => striped(b)(i >> 1, 0));
  for (let i = 0; i < bays * 2; i++) {
    const [p, q] = [sail(i / 16, 0), sail((i + 1) / 16, 0)];
    const m = along(p, q, 0.5);
    for (const s of [0, 1]) { striped(b)(i >> 1, 0); const tip: Vec3 = [m[0] * (1 - s * 0.008), m[1] - 0.055, m[2] * (1 - s * 0.008)]; b.face(s ? [q, tip, p].reverse() : [q, p, tip].reverse()); }
  }
  for (let k = 0; k < 24; k++) around(b, 0.17 + (k / 23) * 0.66, 0.655, -0.2, () => b.use(driftwood(b), { vary: 0.03, snow: 0.6 }).box(0.085, 0.33 + b.random() * 0.06, 0.022, { bevel: 0 }));

  // Le mât, sa vergue, la roue qui pend au vent.
  const [hy, tip] = [0.87, [0.12, 1.27, 0] as Vec3];
  drift(b, [mx - 0.1, 0.93, mz], tip, 0.021);
  b.use(HEMP, { vary: 0.05 }).move(mx + 0.045, 1.0, mz, () => b.ball(0.05, 0.05, 0.046, { detail: 0 }));
  const lines: ReadonlyArray<readonly [Vec3, Vec3]> = [[[0.09, 1.245, 0], [0.1, hy + 0.225, -0.03]], [[0.02, 1.2, 0], [-0.1, hy + 0.225, -0.03]], [[mx + 0.04, 0.72, mz], [-0.23, hy - 0.09, 0]], [[mx + 0.05, 1.16, mz], [-0.56, 0.05, 0.28]]];
  for (const [p, q] of lines) b.use(HEMP, { vary: 0.03 }).tube([p, q], 0.0075, 4);
  b.move(0, hy, 0, () => b.pitch(1.24, () => {
    wheel();
    cords(b, 0.235, 0.08, 8, 0.0625, '#c9b98d');
    // Le soleil est un oursin : des piquants de tous côtés.
    sun(b, 0.092, '#f3a032', 14, 0.62);
    for (const y of [1, -1]) for (let k = 0; k < 6; k++) b.turn(k * 1.047, () => b.pitch(y * 0.85, () => b.move(0, 0, 0.086, () => b.use('#ffc07a', { vary: 0.03 }).pitch(Math.PI / 2, () => b.lathe([[0.016, 0], [0, 0.05]], 4)))));
    moonstone(b, 0.62, 0.25);
  }));
  for (let k = 0; k < 3; k++) b.use(k === 1 ? CREAM : WHITE, { tint: k === 1 ? 0 : 1, vary: 0.02, sway: 0.05 }).blade([mx + 0.05, 1.17, mz], [-0.7, 0.5 - k * 0.45, 0.2], 0.17, 0.05, [0, 0.3, 1]);
  seats(b, 0.305, [0.115, 0.23, 0.345, 0.655, 0.77, 0.885], (k) => { vertebra(b, 0.05, 0.075, 7); cushion(b, 0.073, 0.05, k % 3 === 1); });
  b.move(-0.41, 0, 0.42, () => b.turn(0.28, () => swellchart(b)));
  basket(b, 0.42, 0.42, 0.85, '#f6d9c4');
  return b.build();
};

/** Les trois états d'un bâtiment de l'âge de pierre. */
const early = (land: string, make: (stage: Stage) => MeshData): Record<string, () => MeshData> => ({ [`make:lore${land}0`]: () => make(2), [`site:lore${land}0`]: () => make(0), [`site:lore${land}1`]: () => make(1) });

// ================================================= du bronze aux étoiles

/*
 * Cinq parts par bâtiment, comme le camp et la caserne : une version de marais ou de montagne n'en remplacera qu'une ou deux,
 * `raise(1, { ...SCHOOLS['make:lore@3'], base: stilts })`. Le plan aussi reste celui des anciens : deux bras en croissant qui
 * se referment sur la pierre, la grande pièce au fond, l'entrée devant.
 */

const SHINGLE = ['#b98f5c', '#a67c4b', '#c79e69'] as const;
const BRASS = '#d9a441';
const BRONZED = '#e0a24c';
const brass = (b: Builder): void => void b.use(BRASS, { glow: 1, vary: 0.02, snow: 0.2 });
const cut = (roof: Spot, u0: number, u1: number): Spot => (u, v) => roof(lerp(u0, u1, u), v);

/** Un anneau plat, de section droite : `w` sa demi-hauteur le long de l'axe, `t` son épaisseur. */
function band(b: Builder, r: number, w: number, t: number, n: number, paint: (i: number) => void): void {
  const line = [[r, -w], [r, w], [r - t, w], [r - t, -w], [r, -w]] as const;
  for (let i = 0; i < n; i++) { paint(i); for (let k = 0; k < 4; k++) b.face([polar(i / n, ...line[k]), polar((i + 1) / n, ...line[k]), polar((i + 1) / n, ...line[k + 1]), polar(i / n, ...line[k + 1])]); }
}
/** Un cercle de la sphère du ciel : `tip` le penche vers la cour, `yaw` et `lean` l'orientent. */
interface Hoop { r: number; w?: number; t?: number; n?: number; tip?: number; yaw?: number; lean?: number; paint?: (i: number) => void }
/** La sphère du ciel : le grand cercle à la couleur du joueur face à la cour, d'autres emboîtés, la lune, le soleil d'or. */
function sky(b: Builder, r: number, metal: () => void, hoops: readonly Hoop[], heart = 0.098): void {
  b.pitch(1.2, () => {
    band(b, r, 0.024, 0.034, 28, (i) => (i % 7 === 0 ? metal() : i % 7 < 4 ? team(b, 0) : cream(b, 0)));
    moonstone(b, 0.62, r);
  });
  for (const { r: q, w = 0.013, t = 0.016, n = 26, tip = 0, yaw = 0, lean = 0, paint = metal } of hoops) b.turn(yaw, () => b.pitch(tip, () => b.roll(lean, () => band(b, q, w, t, n, paint))));
  metal();
  // Une tige la porte, une autre traverse les cercles là où ils se croisent.
  b.tube([[0, -r * 1.05, 0], [0, 0, 0]], 0.011, 5).tube([[-r, 0, 0], [r, 0, 0]], 0.0075, 4);
  b.pitch(1.2, () => sun(b, heart, '#f3b53a', 8, 0.42));
}

/** Le collier en dents de scie sur `rows` rangs de tuiles : le rang du faîte clair, puis des dents qui descendent. */
const crest = (b: Builder, base: readonly string[], rows: number, teethOn: number, full = 0.65) => (row: number, k: number, n: number): void => {
  const u = ((k + (row % 2 ? 0 : 0.5)) / n) * teethOn;
  const [peak, d] = [1 - Math.abs((((u % 1) + 1) % 1) * 2 - 1), rows - 1 - row];
  const on = d > 0 && d < full + peak * (rows - 1.5);
  b.use(on ? WHITE : d ? pick(b, base) : CREAM, { tint: on ? 1 : 0, vary: on || !d ? 0.03 : 0.07, snow: 1 });
};
/** Les deux bras du croissant : `a` et `c` en tours pour celui de droite, l'autre en miroir ; `front` dit lequel des bouts regarde l'entrée. */
interface Wing { a: number; c: number; r0: number; r1: number; eave: number; peak: number; lip?: number }
interface Arm { s: number; u0: number; u1: number; front: 0 | 1; outer: Spot; inner: Spot }
const arms = ({ a, c, r0, r1, eave, peak, lip = 0.045 }: Wing): Arm[] => ([-1, 1] as const).map((s) => {
  const span = s > 0 ? { u0: a, u1: c } : { u0: 1 - c, u1: 1 - a };
  const to: Flat = [(r0 + r1) / 2, peak];
  return { s, ...span, front: s > 0 ? 0 : 1, outer: moon({ from: [r1 + lip, eave], to, swell: 0, ...span }), inner: moon({ from: [r0 - lip, eave], to, swell: 0, inward: true, ...span }) };
});
/** Couvre un bras : tuiles des deux côtés, faîtières, pignons. */
function cap(b: Builder, arm: Arm, foot: number, base: readonly string[], rows: number, wide: number, ridge: () => void, gable: () => void, o: { under?: string; full?: number } = {}): void {
  for (const roof of [arm.outer, arm.inner]) for (const k of [0, 1]) tiles(b, cut(roof, k / 2, (k + 1) / 2), { rows, wide, thick: 0.016, under: o.under, paint: crest(b, base, rows, 2, o.full) });
  coping(b, (f) => { const p = arm.outer(f, 1); return [p[0], p[1] + 0.008, p[2]]; }, 8, 0.022, ridge);
  for (const end of [0, 1] as const) horn(b, arm.outer, arm.inner, end, foot, gable, 0.2);
}
/** L'entrée d'un bras, dans son pignon : une baie ronde, l'encadrement de l'époque ; `out` : le dehors. */
function portal(b: Builder, arm: { outer: Spot; inner: Spot }, end: 0 | 1, y: number, w: number, h: number, frame: () => void, deep = (): void => void b.use(DARK, { vary: 0, snow: 0 })): void {
  const [p, q] = [arm.outer(end, 0), arm.inner(1 - end, 0)];
  const out = unit(sub(arm.outer(end, 1), arm.outer(end ? 0.97 : 0.03, 1)));
  b.move((p[0] + q[0]) / 2 + out[0] * 0.013, y, (p[2] + q[2]) / 2 + out[2] * 0.013, () => b.turn(Math.atan2(out[0], out[2]), () => {
    frame();
    plate(b, arch(w + 0.044, h + 0.022), 0.014);
    deep();
    b.face(arch(w, h).map(([x, v]): Vec3 => [x, v, 0.016]));
  }));
}
/** Un rouleau couché le long de x, son ruban à la couleur du joueur, ou à la sienne. */
function scroll(b: Builder, len: number, r: number, ribbon: boolean | string = true, n = 7): void {
  b.roll(Math.PI / 2, () => {
    b.use('#f3e3c0', { vary: 0.04, snow: 0.3 }).lathe([[0, -len / 2], [r, -len / 2], [r, len / 2], [0, len / 2]], n);
    if (ribbon) { if (ribbon === true) team(b, 0); else b.use(ribbon, { vary: 0, snow: 0.2 }); b.lathe([[r, -r * 0.7], [r * 1.12, -r * 0.6], [r * 1.12, r * 0.6], [r, r * 0.7]], n); }
  });
}
/** Une tablette d'argile debout, face à +z, le pied en y = 0 : des rangs de signes. */
function tablet(b: Builder, w: number, h: number, rows: number, clay = '#c98a5c', ink = '#7a4326'): void {
  b.use(clay, { vary: 0.03, snow: 0.4 }).slab([[-w * 0.46, 0], [w * 0.46, 0], [w * 0.5, h * 0.08], [w * 0.49, h * 0.9], [w * 0.4, h], [-w * 0.42, h], [-w * 0.5, h * 0.92], [-w * 0.49, h * 0.08]], w * 0.16);
  b.use(ink, { vary: 0, snow: 0 });
  for (let k = 0; k < rows; k++) for (let i = 0; i < 4; i++) {
    const [x, y, q] = [(i - 1.5) * w * 0.21, h * (0.88 - ((k + 0.5) * 0.78) / rows), w * 0.065];
    b.face((k + i) % 3 ? [[x - q, y + q, w * 0.083], [x, y - q, w * 0.083], [x + q * 0.6, y + q, w * 0.083]] : [[x - q, y - q * 0.3, w * 0.083], [x + q, y - q * 0.3, w * 0.083], [x + q, y + q * 0.4, w * 0.083], [x - q, y + q * 0.4, w * 0.083]]);
  }
}
/** Un livre ouvert à plat, lu depuis +z ; `w` : la largeur d'une page. */
function openbook(b: Builder, w: number, d: number, leather: () => void, o: { gilt?: string; thick?: number; dye?: () => void } = {}): void {
  const { gilt = '#e7c98a', thick = 0.12, dye = () => team(b, 0) } = o;
  const lift = (f: number): number => w * (0.06 + thick * (0.35 + Math.sin(Math.min(1, f * 1.3) * Math.PI * 0.72)));
  const at = (s: number, f: number, z: number, up = 0): Vec3 => [s * f * w, lift(f) + up, z * d];
  const steps = [0, 0.14, 0.34, 0.62, 1];
  leather();
  b.move(0, 0, 0, () => b.box(w * 2.14, w * 0.06, d * 1.1, { bevel: 0 }));
  both((s) => {
    for (let k = 0; k < 4; k++) { b.use('#fff6e2', { vary: 0.012, snow: 0.3 }); toward(b, [at(s, steps[k], 0.5), at(s, steps[k + 1], 0.5), at(s, steps[k + 1], -0.5), at(s, steps[k], -0.5)], [0, 1, 0]); }
    b.use(gilt, { vary: 0.03, snow: 0.2 });
    for (const z of [0.5, -0.5]) toward(b, [...steps.map((f) => at(s, f, z)), [s * w, w * 0.05, z * d], [0, w * 0.05, z * d]], [0, 0, z]);
    toward(b, [at(s, 1, 0.5), at(s, 1, -0.5), [s * w, w * 0.05, -0.5 * d], [s * w, w * 0.05, 0.5 * d]], [s, 0, 0]);
    // Les lignes ; à gauche une image, à droite une lettrine.
    const patch = (f0: number, f1: number, z0: number, z1: number, up: number): void => toward(b, [at(s, f0, z0, up), at(s, f1, z0, up), at(s, f1, z1, up), at(s, f0, z1, up)], [0, 1, 0]);
    b.use('#8a5a3a', { vary: 0, snow: 0 });
    for (let k = 0; k < 6; k++) if (s > 0 ? k > 0 : k > 2) for (const [f0, f1] of [[0.18, 0.5], [0.5, k % 2 ? 0.74 : 0.88]]) patch(s > 0 && k < 3 ? Math.max(f0, 0.5) : f0, f1, -0.36 + k * 0.145, -0.31 + k * 0.145, w * 0.012);
    dye();
    if (s > 0) patch(0.18, 0.46, -0.24, 0.02, w * 0.014); else patch(0.18, 0.86, -0.4, 0.02, w * 0.014);
    b.use('#f2b632', { glow: 1, vary: 0, snow: 0 });
    if (s > 0) patch(0.27, 0.37, -0.19, -0.03, w * 0.02);
    else { const [m, z] = [0.52, -0.19]; const c = at(s, m, z, w * 0.026); toward(b, Array.from({ length: 10 }, (_, k): Vec3 => [c[0] + Math.sin((k * TAU) / 10) * w * 0.16, c[1], c[2] + Math.cos((k * TAU) / 10) * w * 0.16]), [0, 1, 0]); }
  });
}
/** Un volume fermé à plat, le dos vers -x : plats de cuir, tranche dorée, fermoir. */
function tome(b: Builder, w: number, h: number, d: number, leather: () => void, metal = BRASS): void {
  b.use('#f6e7c6', { vary: 0.03, snow: 0.2 }).move(w * 0.02, h * 0.12, 0, () => b.box(w * 0.94, h * 0.76, d * 0.93, { bevel: 0 }));
  leather();
  for (const y of [0, h * 0.86]) b.move(0, y, 0, () => b.box(w, h * 0.14, d, { bevel: 0 }));
  b.move(-w * 0.5, h * 0.5, 0, () => b.pitch(Math.PI / 2, () => b.size(0.45, 1, 1, () => b.lathe([[0, -d / 2], [h * 0.5, -d / 2], [h * 0.5, d / 2], [0, d / 2]], 8))));
  b.use(metal, { glow: 1, vary: 0, snow: 0.1 });
  for (const z of [-0.3, 0.3]) b.move(w * 0.42, h * 0.1, z * d, () => b.box(w * 0.2, h * 0.93, d * 0.09, { bevel: 0 }));
}

// ----------------------------------------- bronze et fer : la maison des scribes

const UNDER2 = { u0: 0.15, u1: 0.85 } as const;
const OUTER2 = moon({ from: [0.705, 0.43], to: [0.535, 0.72], belly: -0.02, ...UNDER2 });
const INNER2 = moon({ from: [0.365, 0.48], to: [0.535, 0.72], belly: -0.02, inward: true, ...UNDER2 });
const swell2 = (a: number): number => 1 - 0.1 * Math.cos(a * TAU);

/** Un portique en fer à cheval autour de la pierre, les rouleaux rangés au fond ; deux cols de cheval portent la sphère de bronze. */
const scribes: Scheme = {
  base(b) {
    ground(b, YARD, 6);
    b.use('#b9b0a2', { vary: 0.02, snow: 0.6 });
    curtain(b, 0.675, 0.315, -0.3, 0.07, 0.145, 0.855, 26);
    for (const [r, u0, u1] of [[0.676, 0.148, 0.852], [0.359, 0.85, 0.15]]) blocks(b, arc(r, r > 0.5 ? -0.04 : 0.005, r, 0.066, u0, u1), 1, 0.14, (_, k) => b.use(k % 3 ? '#c9c0b1' : '#a9a093', { vary: 0.07, snow: 0.6 }), { depth: 0.012 });
    dial(b, { r: 0.165, h: 0.11, n: 16, rough: 0.02, side: () => b.use('#b5aa9b', { vary: 0.04, snow: 0.6 }), top: () => b.use('#e6dcc8', { vary: 0.01, snow: 0.7 }), ink: () => b.use('#a8622c', { glow: 1, vary: 0.02, snow: 0.1 }), style: () => b.use(BRONZED, { glow: 1, snow: 0.1 }) });
  },
  walls(b) {
    b.use(LIME, { vary: 0.012, snow: 0.2 });
    curtain(b, 0.63, 0.035, 0.05, 0.5, 0.158, 0.842, 26);
    b.use(PATINA, { vary: 0.02, snow: 0.1 });
    for (let k = 0; k < 22; k++) { const [p, q] = [lerp(0.158, 0.842, k / 22), lerp(0.158, 0.842, (k + 1) / 22)]; b.face([polar(p, 0.635, 0.06), polar(q, 0.635, 0.06), polar(q, 0.635, 0.125), polar(p, 0.635, 0.125)]); }
    for (let k = 0; k < 22; k++) { const [p, q, m] = [0.08, 0.92, 0.5].map((f) => lerp(0.165, 0.835, (k + f) / 22)); team(b, 0); b.face([polar(p, 0.634, 0.17), polar(q, 0.634, 0.17), polar(m, 0.634, 0.27)]); }
    for (const end of [0, 1] as const) {
      horn(b, OUTER2, INNER2, end, 0.07, () => b.use(LIME, { vary: 0.012, snow: 0.2 }), 0.24);
      b.use(PATINA, { vary: 0.03, snow: 0.4 });
      b.tube([0.02, 0.5, 1.02].map((v) => over(OUTER2, end, v, 0.022)), 0.018, 5);
      b.tube([0.02, 0.5, 1.02].map((v) => over(INNER2, 1 - end, v, 0.022)), 0.018, 5);
      // Une tête de cheval au bout du faîte.
      const [p, q] = [OUTER2(end, 1), OUTER2(end ? 0.97 : 0.03, 1)];
      b.move(p[0], p[1] + 0.03, p[2], () => b.turn(Math.atan2(-(p[2] - q[2]), p[0] - q[0]), () => prow(b, 0.95)));
      // Un disque de bronze sur le pignon.
      const g = along(OUTER2(end, 0.55), INNER2(1 - end, 0.55), 0.5);
      const out = unit(sub(p, q));
      portal(b, { outer: OUTER2, inner: INNER2 }, end, 0.07, 0.13, 0.255, () => b.use(PATINA, { vary: 0.02, snow: 0.2 }));
      facing(b, [g[0] + out[0] * 0.014, g[1] - 0.045, g[2] + out[2] * 0.014], [-out[2], 0, out[0]], [0, 1, 0], () => { b.use(BRONZED, { glow: 1, snow: 0.1 }).lathe([[0.056, 0], [0.049, 0.016], [0.029, 0.02]], 14); team(b, 0); b.lathe([[0.031, 0.02], [0, 0.032]], 10); });
    }
    for (let k = 0; k < 8; k++) { const u = lerp(0.18, 0.82, k / 7); around(b, u, 0.415, 0.07, () => painted(b, 0.478 * swell2(u) - 0.06, 0.03)); }
    b.use(WOOD_DARK, { vary: 0.05, snow: 0.2 }).tube(seq(18).map((f) => { const a = lerp(0.165, 0.835, f); return polar(a, 0.415, 0.487 * swell2(a)); }), 0.019, 5);
    // Les rayonnages, contre le mur, entre les colonnes.
    for (const y of [0.12, 0.225]) { b.use(WOOD, { vary: 0.05, snow: 0 }); curtain(b, 0.594, 0.075, y - 0.014, y, 0.24, 0.76, 14); }
    for (let k = 0; k < 13; k++) for (const [j, y] of [0.12, 0.225].entries()) if ((k * 5 + j * 3) % 7) around(b, 0.262 + k * 0.0397, 0.552, y + 0.029, () => b.turn(Math.PI / 2, () => scroll(b, 0.1, 0.028, (k + j) % 2 === 0, 5)));
  },
  roof(b) {
    for (let k = 0; k < 3; k++) {
      tiles(b, cut(OUTER2, k / 3, (k + 1) / 3), { rows: 5, wide: 0.088, thick: 0.02, paint: crest(b, SHINGLE, 5, 3) });
      tiles(b, cut(INNER2, k / 3, (k + 1) / 3), { rows: 3, wide: 0.084, thick: 0.02, paint: crest(b, SHINGLE, 3, 2) });
    }
    coping(b, (f) => { const p = OUTER2(f, 1); return [p[0], p[1] + 0.014, p[2]]; }, 22, 0.032, (k) => b.use(CLAYTILE[k % 2], { vary: 0.06, snow: 0.7 }));
  },
  trade(b) {
    const hub: Vec3 = [0, 1.02, -0.14];
    b.move(0, 0, -0.2, () => {
      b.use('#b5aa9b', { vary: 0.03, snow: 0.6 });
      loft(b, oblong(0.24, 0.13, 0.02), [[0.022, -0.2], [0.022, 0.03], [0, 0.05], [0, 0.15], [0.018, 0.158], [0.018, 0.182], [0, 0.188]]);
    });
    both((s) => {
      b.use(PATINA, { vary: 0.03, snow: 0.3 }).tube([[s * 0.05, 0.16, -0.2], [s * 0.12, 0.36, -0.185], [s * 0.255, 0.64, -0.16], [s * 0.315, 0.88, -0.145], [s * 0.315, 1.06, -0.14]], [0.038, 0.034, 0.03, 0.026, 0.022], 7);
      for (const [from, to, r] of [[[s * 0.12, 0.36, -0.185], [s * 0.255, 0.64, -0.16], 0.037], [[s * 0.255, 0.64, -0.16], [s * 0.315, 0.88, -0.145], 0.033]] as const) upright(b, along(from, to, 0.35), to, () => { team(b, 0); b.lathe([[r * 0.8, 0], [r, 0.006], [r, 0.04], [r * 0.8, 0.046]], 8); });
      b.move(s * 0.315, 1.08, -0.14, () => b.turn(s > 0 ? 0 : Math.PI, () => prow(b, 0.95)));
      b.use(BRONZED, { glow: 1, snow: 0.1 }).tube([[s * 0.24, hub[1], hub[2]], [s * 0.325, hub[1], hub[2]]], 0.014, 5);
    });
    b.move(...hub, () => sky(b, 0.255, () => b.use(BRONZED, { glow: 1, vary: 0.02, snow: 0.1 }), [{ r: 0.205, tip: 0.5, lean: 0.12 }]));
    seats(b, 0.29, [0.135, 0.245, 0.35, 0.65, 0.755, 0.865], (k) => { b.use(k % 2 ? WOOD : WOOD_PALE, { vary: 0.05, snow: 0.3 }).lathe([[0.034, -0.03], [0.03, 0.03], [0.05, 0.062], [0.05, 0.078]], 9, { smooth: false }); cushion(b, 0.076, 0.052, k % 3 === 1); });
  },
  decor(b) {
    // L'écritoire et ses tablettes ; en face, les rouleaux du jour.
    b.move(-0.42, 0, 0.45, () => b.turn(0.6, () => {
      b.use(WOOD, { vary: 0.05, snow: 0.4 }).move(0, 0.11, 0, () => b.box(0.24, 0.022, 0.13, { bevel: 0.005 }));
      both((s) => b.use(WOOD_DARK, { vary: 0.04, snow: 0.2 }).move(s * 0.09, -0.04, 0, () => b.box(0.022, 0.152, 0.1, { bevel: 0 })));
      b.move(-0.035, 0.132, -0.035, () => b.pitch(-0.35, () => tablet(b, 0.115, 0.15, 4)));
      b.use('#3d5c8a', { vary: 0, snow: 0 }).move(0.075, 0.132, 0.01, () => b.lathe([[0.02, 0], [0.024, 0.02], [0.016, 0.032], [0, 0.028]], 8));
      b.use(BONE, { snow: 0 }).tube([[0.075, 0.14, 0.01], [0.1, 0.235, -0.005]], [0.004, 0.007], 4);
    }));
    b.move(0.43, 0.02, 0.45, () => {
      basket(b, 0, 0, 0.95, '#d9b777', 0);
      for (let k = 0; k < 6; k++) { const [x, z] = [Math.sin(k * 2.4) * 0.04, Math.cos(k * 2.4) * 0.04]; b.move(x, 0.1, z, () => b.pitch(z * 4, () => b.roll(Math.PI / 2 - x * 4, () => scroll(b, 0.19, 0.024, k % 2 === 0, 7)))); }
    });
    jar(b, 0.32, 0.56, 0.62);
  },
};

// ------------------------------------------------ médiéval : l'université

const [NZ, NW, ND, NE, NP] = [-0.3, 0.42, 0.56, 0.6, 1.03];
const CLOISTER = arms({ a: 0.155, c: 0.385, r0: 0.46, r1: 0.64, eave: 0.29, peak: 0.45 });
const STAINED = ['#4f9fd0', '#e2a248', '#5fb7a0', '#7f8fd8'] as const;

/** La rosace : des pétales de verre dans un cercle de pierre. */
function rose(b: Builder, r: number): void {
  b.use(ASHLAR[2], { vary: 0.03, snow: 0.3 });
  plate(b, round(r * 1.24, 18), 0.02);
  b.use(DARK, { snow: 0, vary: 0 }).face(round(r, 18).map(([x, y]): Vec3 => [x, y, 0.0215]).reverse());
  for (let k = 0; k < 8; k++) {
    const at = (a: number, q: number): Vec3 => [Math.sin(a) * q * r, Math.cos(a) * q * r, 0.024];
    const [a0, a1] = [((k + 0.07) * TAU) / 8, ((k + 0.93) * TAU) / 8];
    b.use(STAINED[k % 2], { glow: k % 2 ? 2 : 1, vary: 0.02, snow: 0 });
    toward(b, [at(a0 + 0.12, 0.38), at(a0, 0.72), at(a0 + 0.1, 0.92), at((a0 + a1) / 2, 0.97), at(a1 - 0.1, 0.92), at(a1, 0.72), at(a1 - 0.12, 0.38)], [0, 0, 1]);
  }
  team(b, 0);
  b.face(round(r * 0.3, 12).map(([x, y]): Vec3 => [x, y, 0.026]).reverse());
}
/** Une chouette perchée, face à +z. */
function owl(b: Builder): void {
  b.use('#9a6b45', { vary: 0.04, snow: 0.5 }).lathe([[0.03, 0], [0.056, 0.03], [0.058, 0.08], [0.046, 0.125], [0.05, 0.15], [0.036, 0.182], [0, 0.19]], 9);
  b.use('#efdcb8', { vary: 0.03, snow: 0.2 }).move(0, 0.062, 0.03, () => b.ball(0.038, 0.046, 0.032, { detail: 0 }));
  both((s) => {
    b.use('#fff6e2', { snow: 0 }).move(s * 0.022, 0.148, 0.037, () => b.ball(0.02, 0.02, 0.012, { detail: 1 }));
    b.use('#2a1c16', { snow: 0 }).move(s * 0.02, 0.148, 0.047, () => b.ball(0.009, 0.01, 0.006, { detail: 0 }));
    b.use('#7f5535', { vary: 0.04, snow: 0.4 }).move(s * 0.05, 0.075, -0.002, () => b.roll(s * 0.18, () => b.ball(0.016, 0.05, 0.034, { detail: 0 })));
    b.use('#7f5535', { snow: 0.3 }).move(s * 0.032, 0.172, 0.01, () => b.roll(-s * 0.4, () => b.lathe([[0.014, 0], [0, 0.034]], 4)));
  });
  b.use('#eeb03c', { snow: 0 }).move(0, 0.137, 0.045, () => b.pitch(1.9, () => b.lathe([[0.009, 0], [0, 0.024]], 4)));
}

/** Une nef et sa rosace, un cloître en croissant de chaque côté ; sur le faîte, la sphère de laiton des astronomes. */
const college: Scheme = {
  base(b) {
    ground(b, YARD, 5, '#b59a70');
    b.use('#a2967f', { vary: 0.02, snow: 0.5 });
    for (const { u0, u1 } of CLOISTER) curtain(b, 0.665, 0.225, -0.3, 0.05, u0 - 0.004, u1 + 0.004, 10);
    slabs(b, [[-0.05, 0.155, 0.06], [0.07, 0.17, 0.05], [-0.03, 0.6, 0.075], [0.09, 0.62, 0.05], [-0.13, 0.63, 0.045]], ASHLAR);
    b.move(0, 0, 0.38, () => dial(b, { r: 0.145, h: 0.12, n: 16, rough: 0.012, side: () => b.use('#b8ac94', { vary: 0.03, snow: 0.6 }), top: () => b.use('#e4d9c0', { vary: 0.01, snow: 0.7 }), ink: () => b.use('#3f6f9a', { vary: 0.02, snow: 0.1 }), style: () => brass(b) }));
  },
  walls(b) {
    b.move(0, 0, NZ, () => {
      b.use('#d2c6ae', { vary: 0.012, snow: 0.3 });
      loft(b, oblong(NW, ND, 0.02), [[0.035, -0.3], [0.035, 0.05], [0, 0.085], [0, NE]], false);
      walls(b, NW, ND, (len, side) => {
        const long = side % 2 === 1;
        blocks(b, sheer(len - 0.03, 0.09, NE), 5, 0.15, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.05, snow: 0.3 }), { depth: 0.009, share: long ? 0.35 : 0.55 });
        if (long) {
          for (const x of [-0.175, 0, 0.175]) b.move(x, 0.17, 0.009, () => sash(b, 0.075, 0.33, { frame: '#e4d9c0', round: true, lit: x === 0, bars: [1, 3], pane: x ? STAINED[0] : LAMP }));
          for (const x of [-0.26, -0.088, 0.088, 0.26]) b.move(x, 0, 0.03, () => { b.use(ASHLAR[1], { vary: 0.03, snow: 0.6 }); loft(b, oblong(0.05, 0.09, 0.006), [[0.012, -0.3], [0.012, 0.09], [0, 0.11], [0, 0.42]], false); b.face([[-0.025, 0.42, 0.045], [0.025, 0.42, 0.045], [0.025, 0.55, -0.028], [-0.025, 0.55, -0.028]]); for (const q of [-1, 1]) toward(b, [[q * 0.025, 0.42, 0.045], [q * 0.025, 0.42, -0.045], [q * 0.025, 0.55, -0.045], [q * 0.025, 0.55, -0.028]], [q, 0, 0]); });
          return;
        }
        // Les pignons.
        b.use('#d2c6ae', { vary: 0.012, snow: 0.3 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, NE - 0.01], [len / 2, NE - 0.01], [len / 2, NE + 0.064], [0, NP - 0.004], [-len / 2, NE + 0.064]], 0.03));
        if (side) return b.move(0, 0.2, 0.009, () => sash(b, 0.12, 0.42, { frame: '#e4d9c0', round: true, bars: [1, 4], pane: STAINED[2] }));
        b.move(0, 0.64, 0.002, () => rose(b, 0.122));
        b.move(0, 0.05, 0.002, () => roundDoor(b, 0.135, { frame: ASHLAR[2], sill: ASHLAR[1], metal: BRASS, step: 0.12 }));
      });
      // Quatre pinacles aux coins.
      for (const x of [-1, 1]) for (const z of [-1, 1]) b.move((x * NW) / 2, 0, (z * ND) / 2, () => {
        b.use(ASHLAR[2], { vary: 0.03, snow: 0.4 });
        loft(b, oblong(0.085, 0.085, 0.01), [[0.015, -0.3], [0.015, 0.09], [0, 0.11], [0, 0.72], [0.014, 0.73], [0.014, 0.755], [0, 0.76]]);
        team(b, 0);
        b.lathe([[0.062, 0.755], [0, 0.93]], 4, { smooth: false, spin: Math.PI / 4 });
        brass(b);
        b.move(0, 0.935, 0, () => b.ball(0.018, 0.018, 0.018, { detail: 0 }));
      });
    });
    // Le cloître : un mur dehors, des arcades sur la cour.
    for (const { s, u0, u1 } of CLOISTER) {
      b.use('#c9bda6', { vary: 0.02, snow: 0.3 });
      curtain(b, 0.64, 0.03, 0.04, 0.31, u0, u1, 10);
      curtain(b, 0.478, 0.026, 0.235, 0.32, u0, u1, 12);
      blocks(b, arc(0.641, 0.05, 0.641, 0.29, u0, u1), 3, 0.14, (_, k) => b.use(ASHLAR[k % 3], { vary: 0.05, snow: 0.3 }), { depth: 0.009, share: 0.5 });
      const n = 5;
      for (let k = 0; k <= n; k++) around(b, lerp(u0 + 0.008, u1 - 0.008, k / n), 0.465, 0.05, () => { b.use('#e4d9c0', { vary: 0.02, snow: 0.2 }).lathe([[0.026, 0], [0.026, 0.014], [0.014, 0.022], [0.014, 0.14], [0.028, 0.165], [0.028, 0.19]], 7); });
      // Les écoinçons arrondissent les baies.
      for (let k = 0; k < n; k++) for (const [e, f] of [[0, 0.32], [1, 0.68]]) { const [p, q] = [e, f].map((g) => lerp(u0 + 0.008, u1 - 0.008, (k + g) / n)); b.use('#c9bda6', { vary: 0.02, snow: 0 }); toward(b, [polar(p, 0.453, 0.238), polar(q, 0.453, 0.238), polar(p, 0.453, 0.16)], polar(p, -1, 0)); }
      b.use(OAK, { vary: 0.05, snow: 0 });
      around(b, s * 0.27, 0.607, 0.14, () => b.box(0.3, 0.02, 0.05, { bevel: 0 }));
      for (let k = 0; k < 6; k++) around(b, s * (0.232 + k * 0.0152), 0.607, 0.16, () => b.use([STAINED[0], '#b5482f', '#e0b45c', '#5fa08a'][k % 4], { vary: 0.06, snow: 0 }).box(0.032, 0.085 - (k % 3) * 0.012, 0.04, { bevel: 0 }));
    }
  },
  roof(b) {
    b.move(0, 0, NZ, () => b.turn(Math.PI / 2, () => {
      const pair = slopes(ND + 0.035, NW + 0.17, NE - 0.05, NP, 0.03, 0.02);
      for (const s of pair) {
        tiles(b, s, { rows: 6, wide: 0.075, thick: 0.02, paint: crest(b, TILE, 6, 2) });
        for (const u of [0, 1]) b.use(ASHLAR[2], { vary: 0.03, snow: 0.8 }).tube([0, 0.35, 0.7, 1.01].map((v) => over(s, u, v, 0.016)), 0.022, 5);
      }
      coping(b, (f) => { const p = pair[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 8, 0.03, () => b.use(TILE[2], { vary: 0.07, snow: 0.8 }));
    }));
    for (const z of [NZ + ND / 2 + 0.015, NZ - ND / 2 - 0.015]) { brass(b); b.move(0, NP + 0.03, z, () => b.lathe([[0.022, 0], [0.012, 0.03], [0.022, 0.05], [0, 0.1]], 6)); }
    for (const arm of CLOISTER) {
      cap(b, arm, 0.05, TILE, 3, 0.082, () => b.use(TILE[2], { vary: 0.07, snow: 0.8 }), () => b.use('#d2c6ae', { vary: 0.02, snow: 0.3 }));
      portal(b, arm, arm.front, 0.05, 0.1, 0.2, () => b.use('#e4d9c0', { vary: 0.02, snow: 0.3 }));
    }
  },
  trade(b) {
    b.move(0, 0, NZ + 0.06, () => {
      b.use(PLASTER, { vary: 0.015, snow: 0.3 });
      loft(b, oblong(0.18, 0.18, 0.02), [[0, 0.8], [0, 1.08], [0.022, 1.095], [0.022, 1.125], [-0.02, 1.13]]);
      team(b, 0);
      loft(b, oblong(0.18, 0.18, 0.02), [[0.001, 1.005], [0.01, 1.01], [0.01, 1.06], [0.001, 1.065]], false);
      brass(b);
      b.lathe([[0.06, 1.128], [0.05, 1.145], [0.02, 1.165], [0.016, 1.2]], 9);
      b.move(0, 1.43, 0, () => sky(b, 0.25, () => brass(b), [{ r: 0.212, tip: 0.42, lean: 0.12 }, { r: 0.226, yaw: 0.75, lean: Math.PI / 2 }]));
    });
    b.move(0, 0, 0.38, () => seats(b, 0.245, [0.12, 0.25, 0.375, 0.625, 0.75, 0.88], (k) => {
      b.use(OAK, { vary: 0.05, snow: 0.3 });
      for (let j = 0; j < 3; j++) b.turn((j * TAU) / 3, () => b.tube([[0, 0.07, 0.022], [0, -0.03, 0.042]], 0.009, 4));
      b.use('#8d6040', { vary: 0.04, snow: 0.4 }).move(0, 0.066, 0, () => b.lathe([[0.05, 0], [0.05, 0.014], [0, 0.015]], 9));
      cushion(b, 0.08, 0.048, k % 3 === 1);
    }));
    // Le lutrin, son livre ouvert, et la chouette qui a tout lu.
    b.move(-0.37, 0, 0.47, () => b.turn(0.42, () => {
      b.use(OAK, { vary: 0.05, snow: 0.3 }).lathe([[0.07, -0.05], [0.066, 0.03], [0.024, 0.05], [0.02, 0.22], [0.04, 0.25]], 8);
      b.move(0, 0.27, 0, () => b.pitch(0.5, () => { b.use(OAK, { vary: 0.05, snow: 0.3 }).move(0, -0.022, 0, () => b.box(0.3, 0.022, 0.2, { bevel: 0.004 })); openbook(b, 0.125, 0.165, () => team(b, 0)); }));
    }));
  },
  decor(b) {
    b.move(0.4, 0, 0.46, () => b.turn(-0.4, () => {
      for (const [y, yaw, w, c] of [[0.0, 0.1, 0.17, '#3f6f9a'], [0.055, -0.2, 0.155, '#8f3f35'], [0.105, 0.25, 0.14, '#5b7f46']] as const) b.move(0, y + 0.005, 0, () => b.turn(yaw, () => tome(b, w, 0.05, w * 0.74, () => b.use(c, { vary: 0.03, snow: 0.5 }))));
      b.move(0, 0.156, 0, () => owl(b));
    }));
    for (const [x, z] of [[0.3, 0.6], [-0.22, 0.66]]) tuft(b, [x, 0.02, z], 0.9);
  },
};

// ------------------------------------------ industriel : l'académie des sciences

const [AZ, AR] = [-0.27, 0.33];
const GALLERY = arms({ a: 0.165, c: 0.395, r0: 0.47, r1: 0.64, eave: 0.31, peak: 0.45, lip: 0.035 });
const SLIT = 1;
/** Une lunette de laiton pointée le long de y, le pied à l'origine, longue de `l`. */
function scope(b: Builder, l: number, r: number, metal: () => void): void {
  metal();
  b.lathe([[r * 0.6, -l * 0.12], [r * 0.6, l * 0.3], [r * 0.8, l * 0.32], [r * 0.8, l * 0.36]], 12);
  team(b, 0);
  b.lathe([[r * 0.78, l * 0.36], [r * 0.78, l * 0.62]], 12);
  metal();
  b.lathe([[r * 0.9, l * 0.62], [r, l * 0.64], [r, l * 0.9], [r * 1.22, l * 0.92], [r * 1.22, l], [r * 0.98, l]], 12);
  b.use('#bfe6f2', { glow: 1, vary: 0, snow: 0 }).lathe([[r, l * 0.965], [0, l * 0.985]], 12);
}

/** Un tambour de brique sous une coupole qui s'ouvre pour la lunette ; au sommet le planétaire, en bas deux galeries d'ardoise. */
const academy: Scheme = {
  base(b) {
    ground(b, YARD, 4, '#b9a68c');
    b.use(DRESSED, { vary: 0.02, snow: 0.5 });
    b.move(0, 0, AZ, () => b.lathe([[AR + 0.03, -0.3], [AR + 0.03, 0.06], [AR + 0.012, 0.08], [AR, 0.08]], 28));
    for (const { u0, u1 } of GALLERY) curtain(b, 0.66, 0.21, -0.3, 0.06, u0 - 0.004, u1 + 0.004, 10);
    for (let k = 0; k < 2; k++) b.move(0, -0.2, 0.09 + k * 0.05, () => loft(b, oblong(0.46 + k * 0.05, 0.3, 0.02), [[0, 0], [0, 0.272 - k * 0.034], [-0.008, 0.278 - k * 0.034]]));
    b.move(0, 0, 0.475, () => dial(b, { r: 0.13, h: 0.11, n: 20, rough: 0, side: () => b.use(DRESSED, { vary: 0.02, snow: 0.6 }), top: () => b.use('#fff6e2', { vary: 0.01, snow: 0.7 }), ink: () => b.use('#2f6f69', { vary: 0.01, snow: 0.1 }), style: () => brass(b) }));
  },
  walls(b) {
    b.move(0, 0, AZ, () => {
      b.use(BRICK, { vary: 0.012, snow: 0.2 }).lathe([[AR, 0.07], [AR, 0.6]], 28);
      bricksOn(b, arc(AR, 0.09, AR, 0.56, 0.12, 0.88), 14, 24, KILN, 0.16);
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[AR, 0.56], [AR + 0.02, 0.575], [AR + 0.02, 0.6], [AR + 0.05, 0.62], [AR + 0.05, 0.645], [AR + 0.012, 0.655], [AR + 0.012, 0.7]], 28);
      for (let k = 0; k < 10; k++) {
        const u = 0.14 + (k / 9) * 0.72;
        around(b, u, AR - 0.004, 0, () => { b.use(DRESSED, { vary: 0.02, snow: 0.3 }).move(0, 0.08, 0, () => plate(b, box(0.036, 0.49), 0.022)); });
        if (k < 9) around(b, u + 0.04, AR - 0.008, 0.2, () => sash(b, 0.085, 0.26, { frame: DRESSED, round: true, lit: k % 3 === 0, bars: [1, 2], edge: 0.017 }));
      }
    });
    // Le portique : quatre colonnes, un fronton, la porte ronde.
    const PZ = 0.17;
    b.use(BRICK, { vary: 0.012, snow: 0.2 }).move(0, 0.07, 0.03, () => b.box(0.38, 0.38, 0.1, { bevel: 0 }));
    b.move(0, 0.07, 0.08, () => roundDoor(b, 0.135, { frame: DRESSED, sill: DRESSED, metal: BRASS, step: 0.04 }));
    for (const x of [-0.19, -0.115, 0.115, 0.19]) b.move(x, 0.075, PZ, () => b.use('#fff6e2', { vary: 0.01, snow: 0.3 }).lathe([[0.03, 0], [0.03, 0.016], [0.021, 0.028], [0.0185, 0.335], [0.03, 0.352], [0.032, 0.372]], 9));
    b.use(DRESSED, { vary: 0.02, snow: 0.6 });
    b.move(0, 0.445, 0.095, () => b.box(0.46, 0.05, 0.21, { bevel: 0.004 }));
    b.move(0, 0.495, -0.01, () => plate(b, [[-0.21, 0], [0.21, 0], [0, 0.135]], 0.19));
    b.move(0, 0.505, PZ + 0.0125, () => { brass(b); plate(b, disc(0.045, 0, 14), 0.008); b.use('#f3b53a', { snow: 0 }); for (let k = 0; k < 8; k++) b.move(0, 0.045, 0, () => b.roll((k * TAU) / 8, () => b.face([[-0.009, 0.045, 0.004], [0.009, 0.045, 0.004], [0, 0.066, 0.004]]))); });
    // Les galeries.
    for (const { s, u0, u1 } of GALLERY) {
      b.use(BRICK, { vary: 0.012, snow: 0.2 });
      curtain(b, 0.64, 0.17, 0.05, 0.33, u0, u1, 10);
      bricksOn(b, arc(0.64, 0.07, 0.64, 0.3, u0, u1), 7, 13, KILN, 0.18);
      b.use(DRESSED, { vary: 0.02, snow: 0.6 });
      curtain(b, 0.652, 0.194, 0.285, 0.325, u0 - 0.002, u1 + 0.002, 10);
      for (let k = 0; k < 4; k++) {
        const u = lerp(u0, u1, (k + 0.6) / 4.2);
        around(b, u, 0.632, 0.11, () => sash(b, 0.075, 0.14, { frame: DRESSED, round: true, lit: k === 2, bars: [1, 1], edge: 0.015 }));
        around(b, u, 0.468, 0.11, () => b.turn(Math.PI, () => sash(b, 0.07, 0.14, { frame: DRESSED, round: true, lit: (k + s) % 2 === 0, bars: [1, 1], edge: 0.015 })));
      }
    }
  },
  roof(b) {
    for (const arm of GALLERY) {
      cap(b, arm, 0.06, SLATE, 3, 0.072, () => b.use(COPPER, { vary: 0.04, snow: 0.7 }), () => b.use(DRESSED, { vary: 0.02, snow: 0.4 }), { under: '#35424f', full: 1.3 });
      portal(b, arm, arm.front, 0.1, 0.085, 0.17, () => b.use('#fff6e2', { vary: 0.02, snow: 0.3 }), () => b.use(LAMP, { glow: 2, vary: 0.02, snow: 0 }));
    }
    const peak = slopes(0.27, 0.5, 0.485, 0.655, 0, 0);
    b.move(0, 0, 0.075, () => b.turn(Math.PI / 2, () => { for (const s of peak) tiles(b, s, { rows: 3, wide: 0.068, thick: 0.014, under: '#35424f', paint: () => b.use(pick(b, SLATE), { vary: 0.06, snow: 1 }) }); b.use(COPPER, { vary: 0.03, snow: 0.7 }).tube([peak[0](0, 1), peak[0](1, 1)].map(([x, y, z]): Vec3 => [x, y + 0.008, z]), 0.016, 5); }));
    // La coupole : seize fuseaux, un sur deux au joueur, l'un d'eux ouvert.
    b.move(0, 0, AZ, () => {
      const R = AR + 0.012;
      const dome: Spot = (u, v) => polar(u, R * Math.cos(v * 1.44), 0.7 + R * 1.04 * Math.sin(v * 1.44));
      const [n, m] = [16, 5];
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const open = i === SLIT && j < m - 1;
        if (open) b.use('#23303a', { vary: 0, snow: 0 }); else if (i % 2) team(b, 0); else b.use(COPPER, { vary: 0.03, snow: 0.8 });
        const f = open ? -0.05 : 0;
        b.face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => over(dome, p / n, q / m, f)));
      }
      for (const u of [SLIT / n, (SLIT + 1) / n]) for (let j = 0; j < m - 1; j++) { b.use(COPPER, { vary: 0.02, snow: 0.3 }); const mid = polar((SLIT + 0.5) / n, 1, 0); const at = dome(u, 0.4); toward(b, [over(dome, u, j / m, 0.012), over(dome, u, (j + 1) / m, 0.012), over(dome, u, (j + 1) / m, -0.05), over(dome, u, j / m, -0.05)], [mid[0] - at[0] / R, 0, mid[2] - at[2] / R]); }
      b.use('#8cc9b3', { vary: 0.02, snow: 0.7 });
      for (let i = 0; i < n; i++) b.tube([0, 0.33, 0.66, 1].map((v) => over(dome, i / n, v, 0.003)), 0.0085, 4);
      const eye = polar((SLIT + 0.5) / n, 0.78, 0.6);
      upright(b, [eye[0] * 0.12, 0.72 + 0.6 * 0.12, eye[2] * 0.12], [eye[0], 0.72 + eye[1], eye[2]], () => scope(b, 0.5, 0.054, () => brass(b)));
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).move(0, 0.7 + R * 1.02, 0, () => b.lathe([[0.075, 0], [0.075, 0.05], [0.09, 0.056], [0.09, 0.074], [0.03, 0.09]], 12));
    });
  },
  trade(b) {
    // Le planétaire : le soleil, ses cercles, et les mondes connus dessus.
    b.move(0, 1.43, AZ, () => {
      brass(b);
      b.lathe([[0.034, -0.31], [0.016, -0.285], [0.013, -0.24]], 8);
      sky(b, 0.26, () => brass(b), [{ r: 0.2, tip: 0.5, lean: 0.14 }], 0.1);
      b.pitch(0.5, () => b.roll(0.14, () => { for (const [u, r, c] of [[0.08, 0.03, '#4f9fd0'], [0.8, 0.026, '#cf6a3c'], [0.45, 0.034, '#e9c987']] as const) b.use(c, { vary: 0.02, snow: 0.2 }).move(...polar(u, 0.193, 0), () => b.ball(r, r, r, { detail: 1 })); }));
    });
    b.move(0, 0, 0.475, () => seats(b, 0.215, [0.155, 0.285, 0.715, 0.845], (k) => { b.use(DRESSED, { vary: 0.02, snow: 0.5 }).lathe([[0.046, -0.03], [0.046, 0.016], [0.034, 0.028], [0.034, 0.06], [0.048, 0.078]], 10); cushion(b, 0.076, 0.052, k === 1 || k === 2); }));
    // Le globe céleste.
    b.move(-0.38, 0, 0.46, () => {
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[0.075, -0.1], [0.075, 0.03], [0.045, 0.05], [0.036, 0.14], [0.055, 0.16]], 12);
      b.move(0, 0.265, 0, () => b.roll(0.4, () => {
        b.use('#3f7fae', { vary: 0.02, snow: 0.5 }).ball(0.088, 0.088, 0.088, { detail: 1 });
        b.use('#ffe7a6', { glow: 3, vary: 0, snow: 0 });
        for (let k = 0; k < 9; k++) b.turn(k * 2.4, () => b.pitch(0.5 + (k % 4) * 0.42, () => b.move(0, 0.087, 0, () => b.ball(0.012, 0.005, 0.012, { detail: 0 }))));
        b.pitch(Math.PI / 2, () => band(b, 0.112, 0.01, 0.014, 20, () => brass(b)));
      }));
    });
  },
  decor(b) {
    // Le pommier.
    b.move(0.38, 0, 0.45, () => {
      b.use('#7a5438', { vary: 0.04, snow: 0.3 }).tube([[0, -0.1, 0], [0.01, 0.12, 0], [-0.01, 0.28, 0.01]], [0.032, 0.022, 0.016], 6);
      crownOf(b, [[0, 0.37, 0, 0.125], [0.055, 0.31, 0.045, 0.085]], 80, 0.055);
      for (let k = 0; k < 7; k++) { const a = k * 2.4; const p: Vec3 = [Math.cos(a) * 0.115, 0.33 + (k % 3) * 0.045, Math.sin(a) * 0.115]; b.use('#e2384c', { vary: 0.08, snow: 0.2 }).move(...p, () => b.ball(0.021, 0.02, 0.021, { detail: 0 })); }
      b.use('#e2384c', { vary: 0.05, snow: 0.2 }).move(-0.1, 0.035, 0.09, () => b.ball(0.02, 0.019, 0.02, { detail: 0 }));
    });
    for (const x of [-0.24, 0.24]) gaslight(b, x, 0.62, 0.3);
  },
};

// ------------------------------------------------- atomique : le laboratoire

const [LZ, LR] = [-0.18, 0.375];
const SCREENS = [[0.172, 0.297], [0.703, 0.828]] as const;

/** Un tambour de verre sous un toit plissé en étoile, l'atome sur son mât ; un ballon qui bout, des paravents perforés. */
const laboratory: Scheme = {
  base(b) {
    plaza(b, (a) => 0.72 + 0.01 * Math.sin(a * 3), TERRAZZO, '#93b24d', 8);
    b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).move(0, 0, LZ, () => b.lathe([[LR + 0.05, -0.2], [LR + 0.05, 0.06], [LR + 0.035, 0.075], [0, 0.08]], 28));
    b.move(0, 0.02, 0.41, () => {
      dial(b, { r: 0.14, h: 0.09, n: 24, rough: 0, side: () => b.use(MINT, { vary: 0.01, snow: 0.5 }), top: () => b.use(SHELLAC, { vary: 0.01, snow: 0.7 }), ink: () => b.use('#2f7f80', { vary: 0, snow: 0 }) });
      b.use(CHROME, { glow: 1, snow: 0.2 }).tube([[0, 0.08, 0], [0, 0.2, -0.02]], [0.01, 0.005], 5);
      team(b, 0);
      b.move(0, 0.205, -0.021, () => b.ball(0.022, 0.022, 0.022, { detail: 1 }));
    });
  },
  walls(b) {
    b.move(0, 0, LZ, () => {
      b.use(SEA, { glow: 1, snow: 0, vary: 0 }).lathe([[LR - 0.012, 0.075], [LR - 0.004, 0.52]], 30, { smooth: false });
      const n = 20;
      for (let k = 0; k < n; k++) {
        const [u0, u1] = [k / n, (k + 1) / n];
        const kind = Math.abs(k - 9.5) > 7.6 ? 0 : [1, 0, 2, 3, 0, 4][k % 6];
        if (kind) b.use([SEA, TEAK, MINT, LAMP, MUSTARD][kind], { vary: 0.03, snow: 0, glow: kind === 3 ? 2 : 0 }).face([polar(u0, LR, 0.08), polar(u1, LR, 0.08), polar(u1, LR, 0.51), polar(u0, LR, 0.51)]);
        else b.use(SHELLAC, { vary: 0, snow: 0.2 }).face([polar(u0, LR, 0.33), polar(u1, LR, 0.33), polar(u1, LR, 0.346), polar(u0, LR, 0.346)]);
        b.use(SHELLAC, { vary: 0.01, snow: 0.3 });
        bar(b, polar(u0, LR, 0.07), polar(u0, LR + 0.015, 0.54), 0.014, 0.034, polar(u0 + 0.25, 1, 0));
      }
      b.move(0, 0.078, LR + 0.004, () => roundDoor(b, 0.13, { frame: SHELLAC, sill: SHELLAC, step: 0.09, leaf: () => {
        team(b, 0);
        plate(b, disc(0.12, 0.14), 0.008);
        b.use(SHELLAC, { vary: 0, snow: 0 }).move(0, 0.055, 0.008, () => plate(b, disc(0.052, 0, 12), 0.006));
        b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.066, 0.016, () => b.face(disc(0.041, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
      } }));
    });
    // Les paravents : des cartes perforées, debout en croissant.
    for (const [a, c] of SCREENS) {
      const n = 5;
      for (let k = 0; k < n; k++) {
        const [u0, u1] = [lerp(a, c, k / n), lerp(a, c, (k + 1) / n)];
        const j = a < 0.5 ? k : n - 1 - k;
        const h = 0.24 + j * 0.035;
        const paint = (): void => void (j % 3 === 0 ? b.use(SHELLAC, { vary: 0.01, snow: 0.5 }) : j === 1 ? team(b, 0) : b.use([MINT, MUSTARD, '#6fc4cf', TEAK][(j + 2) % 4], { vary: 0.02, snow: 0.4 }));
        paint();
        curtain(b, 0.645, 0.018, 0.06, 0.06 + h, u0 + 0.001, u1 - 0.001, 1);
        for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if ((x * 5 + y * 3 + j * 2) % 4 < 2) {
          b.use(j % 3 === 0 ? '#2f7f80' : SHELLAC, { vary: 0, snow: 0 });
          const [p, q, y0] = [lerp(u0, u1, 0.2 + x * 0.24), lerp(u0, u1, 0.32 + x * 0.24), 0.09 + (y * (h - 0.05)) / 5];
          for (const [r, s] of [[0.6245, -1], [0.6465, 1]]) toward(b, [polar(p, r, y0), polar(q, r, y0), polar(q, r, y0 + 0.03), polar(p, r, y0 + 0.03)], polar(p, s, 0));
        }
      }
      for (let k = 0; k <= n; k++) { const j = a < 0.5 ? k : n - k; const p = polar(lerp(a, c, k / n), 0.637, 0); b.use(CHROME, { glow: 1, snow: 0.2 }).tube([[p[0], -0.05, p[2]], [p[0], 0.3 + j * 0.035, p[2]]], 0.0085, 5); b.use(SHELLAC, { snow: 0.3 }).move(p[0], 0.3 + j * 0.035, p[2], () => b.ball(0.016, 0.016, 0.016, { detail: 0 })); }
    }
  },
  roof(b) {
    // Seize plis, un sur deux au joueur ; dessous, du teck.
    b.move(0, 0, LZ, () => {
      const n = 32;
      const at = (j: number, v: number, drop = 0): Vec3 => { const up = j % 2; return polar(j / n, lerp(up ? 0.58 : 0.545, 0.13, v), lerp(up ? 0.605 : 0.5, up ? 0.785 : 0.75, v) - drop); };
      for (let j = 0; j < n; j++) {
        if ((j >> 1) % 2) cream(b, 0); else team(b, 0);
        b.face([at(j, 0), at(j + 1, 0), at(j + 1, 1), at(j, 1)]);
        b.use(TEAK, { vary: 0.04, snow: 0 }).face([at(j, 1, 0.02), at(j + 1, 1, 0.02), at(j + 1, 0, 0.02), at(j, 0, 0.02)]);
        b.use(SHELLAC, { vary: 0, snow: 0.8 }).face([at(j, 0, 0.02), at(j + 1, 0, 0.02), at(j + 1, 0), at(j, 0)]);
      }
      b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).lathe([[0.155, 0.74], [0.155, 0.8], [0.165, 0.805], [0.165, 0.82], [0.145, 0.828]], 20);
      b.use(MINT, { vary: 0.01, snow: 0.9 }).lathe([[0.146, 0.822], [0.13, 0.87], [0.085, 0.91], [0.03, 0.926], [0, 0.928]], 20);
      for (let k = 0; k < 9; k++) around(b, k / 9, 0.154, 0.75, () => { b.use(k % 2 ? LAMP : SEA, { glow: k % 2 ? 2 : 1, snow: 0, vary: 0 }); plate(b, disc(0.018, 0, 9), 0.006); });
    });
  },
  trade(b) {
    // L'atome : le soleil d'or au cœur, trois orbites.
    b.move(0, 1.32, LZ, () => {
      b.use(CHROME, { glow: 1, snow: 0.3 }).lathe([[0.034, -0.4], [0.014, -0.37], [0.01, -0.1]], 8);
      b.pitch(0.95, () => {
        for (let k = 0; k < 3; k++) b.turn((k * Math.PI) / 3 + 0.26, () => b.roll(1.12, () => {
          torus(b, 0.275, 0.0145, 30, 5, () => (k === 0 ? team(b, 0) : b.use(k === 1 ? SHELLAC : MUSTARD, { vary: 0, snow: 0.4 })));
          for (const [u, c] of [[0.04, k], [0.58, k + 1]]) { if (c % 3 === 0) team(b, 0); else b.use(c % 3 === 1 ? '#eef0ea' : MINT, { vary: 0, snow: 0.3 }); b.move(...polar(u, 0.275, 0), () => b.ball(0.036, 0.036, 0.036, { detail: 1 })); }
        }));
      });
      sun(b, 0.092, '#f3b53a', 0);
      for (let k = 0; k < 7; k++) { const [y, a] = [1 - ((k + 0.5) / 7) * 2, k * 2.4]; const f = Math.sqrt(1 - y * y); if (k % 2) team(b, 0); else b.use('#ffd873', { vary: 0, snow: 0.2 }); b.move(Math.cos(a) * f * 0.07, y * 0.07, Math.sin(a) * f * 0.07, () => b.ball(0.044, 0.044, 0.044, { detail: 1 })); }
    });
    b.move(0, 0.03, 0.41, () => seats(b, 0.23, [0.125, 0.25, 0.375, 0.625, 0.75, 0.875], (k) => { b.use(CHROME, { glow: 1, snow: 0.2 }); for (const j of [0, 1, 2, 3]) b.turn((j + 0.5) * TAU / 4, () => b.tube([[0, 0.07, 0.016], [0, -0.01, 0.046]], 0.006, 4)); b.use(SHELLAC, { vary: 0, snow: 0.5 }).move(0, 0.066, 0, () => loft(b, oblong(0.104, 0.104, 0.026), [[0, 0], [0, 0.012]])); if (k % 3 === 1) b.use(MUSTARD, { vary: 0, snow: 0.5 }); else team(b, 0); b.move(0, 0.077, 0, () => loft(b, oblong(0.092, 0.092, 0.024), [[0, 0], [0, 0.012], [-0.012, 0.018]])); b.use(SHELLAC, { vary: 0, snow: 0.5 }).move(0, 0.078, -0.05, () => b.pitch(-0.2, () => b.slab([[-0.045, 0.02], [0.045, 0.02], [0.05, 0.07], [0.034, 0.088], [-0.034, 0.088], [-0.05, 0.07]], 0.01))); }));
    // Le grand ballon : ça bout, ça colore, et rien n'explose.
    b.move(-0.455, 0.03, 0.27, () => {
      b.use(CHROME, { glow: 1, snow: 0.3 });
      for (let k = 0; k < 3; k++) { const p = polar(k / 3 + 0.1, 0.115, 0); b.tube([[p[0], -0.05, p[2]], [p[0] * 0.8, 0.13, p[2] * 0.8]], 0.009, 5); }
      b.move(0, 0.12, 0, () => band(b, 0.1, 0.008, 0.012, 16, () => b.use(CHROME, { glow: 1, snow: 0.3 })));
      b.use('#3fbf9f', { glow: 1, vary: 0, snow: 0 }).lathe([[0, 0.06], [0.07, 0.075], [0.115, 0.13], [0.125, 0.185], [0.114, 0.23]], 16);
      b.use('#b4ebe0', { glow: 1, vary: 0, snow: 0.2 }).lathe([[0.114, 0.23], [0.06, 0.285], [0.036, 0.31], [0.034, 0.4], [0.046, 0.405], [0.046, 0.418], [0.03, 0.418]], 16);
      team(b, 0);
      b.lathe([[0.037, 0.335], [0.041, 0.338], [0.041, 0.365], [0.037, 0.368]], 12);
      for (const [x, y, z, r] of [[0.01, 0.45, 0, 0.022], [-0.015, 0.5, 0.01, 0.03], [0.02, 0.565, -0.01, 0.024]]) b.use('#a9f0dc', { glow: 1, vary: 0, snow: 0 }).move(x, y, z, () => b.ball(r, r, r, { detail: 1 }));
      b.use(CHROME, { glow: 1, snow: 0.3 }).tube([[0.034, 0.39, 0], [0.12, 0.42, -0.06], [0.15, 0.36, -0.13], [0.17, 0.3, -0.2]], 0.012, 6);
    });
  },
  decor(b) {
    for (const [x, z, s] of [[0.46, 0.3, 0.11], [0.52, 0.22, 0.08], [-0.3, 0.6, 0.08], [0.32, 0.6, 0.07]]) agave(b, x, 0.03, z, s);
  },
};

// ---------------------------------------- stellaire : l'observatoire des étoiles

/** La hauteur d'un pétale : basse devant, haute au fond, comme le croissant des anciens. */
const bloom = (u: number): number => 0.62 - 0.32 * Math.cos(u * TAU);
const corolla = (u: number, r: number, reach: number, h: number, span: number): Spot => petal(u, span, (v) => [r + 0.04 * Math.sin(v * 2.8) + reach * v ** 2.3, 0.05 + v * h], (v) => 1 + 0.32 * Math.sin(v * 2.5) - 1.12 * v ** 3.6);

/** Une fleur de céramique doublée de miel, ouverte sur le ciel ; le cercle de sièges est dedans, une étoile flotte au-dessus de la pierre. */
const observatory: Scheme = {
  base(b) {
    plaza(b, (a) => 0.72 + 0.012 * Math.sin(a * 5), '#ede3d3', '#8fb552', 8, 0.82);
    ceramic(b);
    b.lathe([[0.52, -0.2], [0.52, 0.045], [0.5, 0.062], [0.4, 0.064]], 32);
    for (let k = 0; k < 24; k++) { b.use(k % 2 ? HONEY : '#d8a76c', { vary: 0.04, snow: 0.3 }).face([polar(k / 24, 0.4, 0.064), polar((k + 1) / 24, 0.4, 0.064), polar((k + 1) / 24, 0.15, 0.066), polar(k / 24, 0.15, 0.066)]); }
    for (let k = 0; k < 4; k++) b.use(k % 2 ? HONEY : '#d8a76c', { vary: 0.04, snow: 0.6 }).move(0, 0.026, 0.53 + k * 0.045, () => b.box(0.3 - k * 0.035, 0.02, 0.039, { bevel: 0 }));
    b.move(0, 0.06, 0, () => dial(b, { r: 0.155, h: 0.1, n: 26, foot: -0.02, rough: 0, side: () => ceramic(b), top: () => ceramic(b, '#fffaf0'), ink: () => b.use('#4fc3b4', { glow: 3, vary: 0, snow: 0 }) }));
  },
  walls(b) {
    // Les grands pétales, leur pointe à la couleur du joueur ; dehors, entre eux, des sépales verts.
    for (let k = 0; k < 7; k++) {
      const u = 0.185 + k * 0.105;
      const skin = corolla(u, 0.45, 0.23, bloom(u), 0.105);
      shell(b, skin, 4, 9, 0.024, (_, j) => (j > 5 || j === 4 ? team(b, 0) : ceramic(b)), (_, j) => (j > 5 ? team(b, 0) : j === 5 ? ceramic(b) : b.use(HONEY, { vary: 0.022, snow: 0.1 })), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 }));
    }
    for (let k = 1; k < 7; k++) {
      const u = 0.1325 + k * 0.105;
      shell(b, corolla(u, 0.495, 0.13, bloom(u) * 0.5, 0.088), 4, 6, 0.016, (i, j) => b.use(mix(LEAF[0], LEAF[1], 0.25 + j * 0.11 + (i % 3 ? 0.1 : 0)), { vary: 0.03, snow: 0.7 }), () => b.use(LEAF[1], { vary: 0.03, snow: 0.4 }), () => b.use(LEAF[1], { vary: 0.03, snow: 0.6 }));
    }
  },
  roof(b) {
    // L'étoile, son anneau, et les étincelles qui montent de la pierre.
    b.move(0, 1.2, -0.03, () => {
      b.pitch(1.02, () => halo(b, 0.3, 0.045, 24, false));
      b.turn(0.5, () => b.pitch(0.35, () => band(b, 0.225, 0.011, 0.018, 28, () => honey(b))));
      b.pitch(1.02, () => { moonstone(b, 0.62, 0.3); b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(...polar(0.17, 0.3, 0.02), () => b.ball(0.03, 0.03, 0.03, { detail: 1 })); });
      b.use('#f7bd45', { glow: 3, vary: 0.03, snow: 0 }).ball(0.105, 0.105, 0.105, { detail: 1, flat: true });
      for (let k = 0; k < 14; k++) { const [y, a] = [1 - ((k + 0.5) / 14) * 2, k * 2.4]; const f = Math.sqrt(1 - y * y); const d: Vec3 = [Math.cos(a) * f, y, Math.sin(a) * f]; upright(b, [d[0] * 0.098, d[1] * 0.098, d[2] * 0.098], d, () => b.use('#ffd97c', { glow: 3, vary: 0, snow: 0 }).lathe([[0.024, 0], [0, k % 2 ? 0.08 : 0.055]], 4)); }
    });
    for (const [x, y, z, r] of [[0.01, 0.32, 0, 0.024], [-0.025, 0.47, -0.02, 0.02], [0.02, 0.62, -0.01, 0.017], [-0.008, 0.76, -0.03, 0.014]]) b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).move(x, y, z, () => b.ball(r, r * 1.3, r, { detail: 1 }));
  },
  trade(b) {
    seats(b, 0.285, [0.125, 0.235, 0.345, 0.655, 0.765, 0.875], (k) => b.move(0, 0.062, 0, () => { honey(b); b.lathe([[0.03, 0], [0.026, 0.03], [0.05, 0.066], [0.05, 0.074]], 12); cushion(b, 0.073, 0.052, k % 3 === 1); }));
    // La lunette de bois miel, pour les petits yeux.
    b.move(0.4, 0.02, 0.43, () => b.turn(0.4, () => {
      for (let k = 0; k < 3; k++) { const p = polar(k / 3 + 0.08, 0.075, 0); b.use(HONEY, { vary: 0.04, snow: 0.3 }).tube([[p[0], -0.03, p[2]], [0, 0.2, 0]], [0.009, 0.012], 5); }
      upright(b, [0, 0.21, -0.03], [0, 0.45, 0.16], () => scope(b, 0.25, 0.034, () => ceramic(b)));
    }));
  },
  decor(b) {
    // De la verdure au pied des pétales, un petit arbre rond dans sa coupe.
    for (let k = 0; k < 6; k++) { const p = polar(0.185 + k * 0.126, 0.625, 0.04); shrub(b, ...p, 0.07, 9, k % 2 ? '#6b9f49' : '#86a86a', k % 2 ? '#b7d866' : '#d9e8b0'); }
    blooms(b, 10, (k) => polar(0.2 + k * 0.066, 0.655, 0.075 + (k % 3) * 0.01), 0.016, ['#ffb9c8', '#fff3d6', '#ffd08a']);
    b.move(-0.43, 0.02, 0.44, () => {
      ceramic(b);
      b.lathe([[0.05, -0.03], [0.045, 0.02], [0.085, 0.075], [0.078, 0.08], [0.07, 0.066]], 14);
      b.use('#7a5a3d', { snow: 0.6 }).lathe([[0.072, 0.07], [0, 0.074]], 10);
      b.use('#8d6748', { vary: 0.04, snow: 0.3 }).tube([[0, 0.06, 0], [0.012, 0.15, 0], [0, 0.23, 0]], [0.018, 0.013, 0.01], 5);
      crownOf(b, [[0, 0.3, 0, 0.115]], 56, 0.052);
    });
  },
};

/** Les cinq maisons du savoir en prairie, pièce par pièce, pour les versions par terrain. */
export const SCHOOLS: Record<string, Scheme> = { 'make:lore@2': scribes, 'make:lore@3': college, 'make:lore@4': academy, 'make:lore@5': laboratory, 'make:lore@6': observatory };

// ================================================ ce que l'on y apprend

/*
 * Le savoir, petit, une nature morte par époque : l'icône de la barre du haut, et ce que l'on voit sortir de la maison.
 * Le soleil dans son anneau est gravé, peint ou posé sur chacun.
 */

/** Le signe, à plat en y : le soleil, ses rayons, son anneau, sa lune. */
function emblem(b: Builder, r: number, y: number, ink: () => void, n = 16): void {
  ink();
  b.lathe([[r, y], [r * 0.86, y]], n);
  b.lathe([[r * 0.36, y], [0, y]], 10);
  for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.face([[r * 0.09, y, r * 0.44], [-r * 0.09, y, r * 0.44], [0, y, r * 0.74]]));
}
/** Un rouleau à baguettes, couché le long de x. */
function volume(b: Builder, len: number, r: number, wood: string, knob: () => void): void {
  scroll(b, len, r, '#c9433a', 9);
  b.roll(Math.PI / 2, () => {
    b.use(wood, { vary: 0.03, snow: 0.2 }).lathe([[r * 0.4, -len * 0.58], [r * 0.4, len * 0.58]], 6);
    knob();
    for (const s of [-1, 1]) b.move(0, s * len * 0.59, 0, () => b.ball(r * 0.56, r * 0.4, r * 0.56, { detail: 0 }));
  });
}

/** Âge de pierre : un galet gravé, le poinçon d'os et l'ocre qui ont servi. */
const pebble = (): MeshData => {
  const b = new Builder(5311);
  b.move(0, 0.165, -0.03, () => b.pitch(1.02, () => {
    b.use('#c4b9a9', { vary: 0.03, snow: 0.4 }).size(1, 1, 1.08, () => b.lathe([[0, -0.052], [0.11, -0.046], [0.17, -0.004], [0.142, 0.036], [0.128, 0.042], [0, 0.044]], 15, { rough: 0.03 }));
    emblem(b, 0.116, 0.0465, () => b.use(OCHRE, { vary: 0.02, snow: 0.1 }));
    b.use('#fff6e2', { vary: 0, snow: 0.2 }).move(...polar(0.62, 0.108, 0.046), () => b.lathe([[0.024, 0], [0.018, 0.01], [0, 0.013]], 9));
  }));
  rock(b, 0.02, 0.04, -0.15, 0.062, '#9d9488');
  b.use(BONE, { vary: 0.02, snow: 0.3 }).tube([[-0.19, 0.018, 0.1], [-0.07, 0.02, 0.165], [0.05, 0.014, 0.2]], [0.019, 0.013, 0.003], 6);
  b.use(BONE, { snow: 0.3 }).move(-0.2, 0.022, 0.093, () => b.ball(0.026, 0.02, 0.022, { detail: 0 }));
  b.move(0.18, 0, 0.09, () => {
    b.use('#e9dcc6', { vary: 0.03, snow: 0.3 }).lathe([[0.03, 0], [0.066, 0.034], [0.057, 0.036], [0.04, 0.022]], 10, { rough: 0.04 });
    b.use(OCHRE, { vary: 0.05, snow: 0 }).lathe([[0.054, 0.03], [0.02, 0.036], [0, 0.034]], 9);
  });
  return b.build(0.5);
};
/** Bronze et fer : une tablette d'argile, un rouleau déplié devant. */
const writings = (): MeshData => {
  const b = new Builder(5312);
  b.move(-0.075, 0.002, -0.09, () => b.turn(0.16, () => b.pitch(-0.28, () => tablet(b, 0.185, 0.25, 5))));
  b.move(0.13, 0.038, -0.1, () => b.turn(-0.25, () => volume(b, 0.17, 0.036, WOOD_DARK, () => b.use(BRONZED, { glow: 1, snow: 0.1 }))));
  // Le rouleau ouvert : une feuille un peu creuse entre ses deux baguettes.
  b.move(0.02, 0, 0.1, () => b.turn(-0.12, () => {
    const sheet: Spot = (u, v) => { const q = u * 2 - 1; return [q * 0.165, 0.012 + 0.03 * q ** 4, lerp(0.085, -0.085, v)]; };
    for (let k = 0; k < 6; k++) { b.use('#f7e9c8', { vary: 0.015, snow: 0.3 }).face([sheet(k / 6, 0), sheet((k + 1) / 6, 0), sheet((k + 1) / 6, 1), sheet(k / 6, 1)]); }
    both((s) => b.move(s * 0.18, 0.038, 0, () => b.turn(Math.PI / 2, () => volume(b, 0.172, 0.029, WOOD_DARK, () => b.use(BRONZED, { glow: 1, snow: 0.1 })))));
    b.use('#8a5a3a', { vary: 0, snow: 0 });
    for (let k = 0; k < 4; k++) b.face([[0.018, 0.0155, -0.043 + k * 0.03], [0.098 - (k % 2) * 0.022, 0.0155, -0.043 + k * 0.03], [0.098 - (k % 2) * 0.022, 0.0155, -0.054 + k * 0.03], [0.018, 0.0155, -0.054 + k * 0.03]]);
    b.move(-0.055, 0, 0, () => emblem(b, 0.052, 0.0158, () => b.use('#c9433a', { vary: 0, snow: 0 }), 12));
  }));
  return b.build(0.5);
};
/** Médiéval : un livre enluminé, la plume dans l'encrier. */
const missal = (): MeshData => {
  const b = new Builder(5313);
  b.use(OAK, { vary: 0.04, snow: 0.3 }).move(-0.02, 0, -0.07, () => b.box(0.3, 0.075, 0.06, { bevel: 0.006 }));
  b.move(-0.02, 0.055, 0.02, () => b.pitch(0.36, () => {
    openbook(b, 0.17, 0.25, () => b.use('#b23a30', { vary: 0.02, snow: 0.3 }), { gilt: '#e8c15c', thick: 0.16, dye: () => b.use('#c9433a', { vary: 0, snow: 0.2 }) });
    b.use(BRASS, { glow: 1, vary: 0, snow: 0.2 });
    both((s) => { for (const z of [-1, 1]) b.move(s * 0.168, -0.004, z * 0.124, () => b.box(0.032, 0.019, 0.032, { bevel: 0.004 })); });
    b.use('#3f6f9a', { vary: 0, snow: 0.2 }).tube([[0.004, 0.026, -0.1], [0.004, 0.03, 0.05], [0.012, 0.022, 0.13], [0.03, -0.004, 0.17]], [0.006, 0.006, 0.006, 0.009], 4);
  }));
  b.move(0.235, 0, 0.03, () => {
    b.use('#33506e', { vary: 0.03, snow: 0.2 }).lathe([[0.034, 0], [0.044, 0.02], [0.036, 0.05], [0.02, 0.058], [0.026, 0.068], [0.016, 0.068]], 9);
    b.use('#fffaf0', { vary: 0.02, snow: 0.3 }).tube([[0, 0.05, 0], [0.012, 0.15, -0.012], [0.05, 0.25, -0.03]], [0.004, 0.005, 0.002], 4);
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) b.use(k % 2 ? '#fffaf0' : '#e6eef2', { vary: 0.02, snow: 0.3 }).blade([0.014 + k * 0.008, 0.135 + k * 0.024, -0.013 - k * 0.004], [0.4 + s * 0.75, 1, -0.2], 0.062 - k * 0.005, 0.026, [0, 0.2, 1]);
  });
  return b.build(0.5);
};
/** Industriel : deux gros volumes, un plan roulé, le compas debout dessus. */
const treatise = (): MeshData => {
  const b = new Builder(5314);
  b.size(0.88, 0.86, 0.88, () => b.move(-0.02, 0, -0.02, () => {
    b.turn(0.12, () => tome(b, 0.3, 0.085, 0.22, () => b.use('#2f5f78', { vary: 0.02, snow: 0.4 })));
    b.move(0.005, 0.0855, 0, () => b.turn(-0.14, () => { tome(b, 0.255, 0.07, 0.19, () => b.use('#9c3b32', { vary: 0.02, snow: 0.4 })); emblem(b, 0.062, 0.0718, () => b.use('#e8c15c', { glow: 1, vary: 0, snow: 0 }), 14); }));
    // Le compas.
    b.move(-0.01, 0.157, -0.02, () => {
      brass(b);
      both((s) => { b.tube([[s * 0.012, 0.185, 0], [s * 0.05, 0.09, 0]], [0.012, 0.01], 5); b.use('#aeb9bf', { glow: 1, snow: 0.2 }).tube([[s * 0.05, 0.09, 0], [s * 0.084, 0.002, 0]], [0.008, 0.002], 5); brass(b); });
      b.pitch(Math.PI / 2, () => b.move(0, 0, -0.192, () => b.lathe([[0, -0.014], [0.024, -0.014], [0.024, 0.014], [0, 0.014]], 10)));
      b.move(0, 0.2, 0, () => b.lathe([[0.008, 0], [0.01, 0.034], [0, 0.038]], 6));
      b.tube([-0.052, -0.02, 0.02, 0.052].map((x): Vec3 => [x, 0.098 - (x * x) * 4, 0]), 0.005, 4);
    });
  }));
  b.move(0.03, 0.032, 0.15, () => b.turn(0.1, () => { b.use('#4f86ad', { vary: 0.02, snow: 0.3 }).roll(Math.PI / 2, () => b.lathe([[0, -0.17], [0.032, -0.17], [0.032, 0.17], [0, 0.17]], 10)); b.use('#dff0f7', { vary: 0, snow: 0.2 }).roll(Math.PI / 2, () => { for (const s of [-1, 1]) b.move(0, s * 0.1705, 0, () => b.lathe(s > 0 ? [[0.024, 0], [0, 0.001]] : [[0, -0.001], [0.024, 0]], 8)); }); b.use('#c9433a', { vary: 0, snow: 0.2 }).roll(Math.PI / 2, () => b.lathe([[0.032, -0.02], [0.0365, -0.018], [0.0365, 0.018], [0.032, 0.02]], 10)); }));
  return b.build(0.5);
};
/** Atomique : l'atome sur son socle, une carte perforée à ses pieds. */
const nuclide = (): MeshData => {
  const b = new Builder(5315);
  b.move(0, 0, -0.03, () => {
    b.use(TEAK, { vary: 0.03, snow: 0.3 }).lathe([[0.085, 0], [0.09, 0.012], [0.078, 0.03], [0, 0.032]], 14);
    b.use(CHROME, { glow: 1, snow: 0.2 }).tube([[0, 0.03, 0], [0, 0.17, 0]], [0.01, 0.006], 5);
    b.move(0, 0.195, 0, () => {
      b.pitch(0.95, () => { for (let k = 0; k < 3; k++) b.turn((k * Math.PI) / 3 + 0.26, () => b.roll(1.12, () => {
        torus(b, 0.165, 0.0085, 22, 3, () => b.use(['#d8492f', SHELLAC, '#3fa995'][k], { vary: 0, snow: 0.3 }));
        b.use(['#d8492f', '#eef0ea', '#3fa995'][k], { vary: 0, snow: 0.2 }).move(...polar(0.04 + k * 0.2, 0.165, 0), () => b.ball(0.024, 0.024, 0.024, { detail: 0 }));
      })); });
      sun(b, 0.055, '#f3b53a', 0);
      for (let k = 0; k < 5; k++) { const [y, a] = [1 - ((k + 0.5) / 5) * 2, k * 2.4]; const f = Math.sqrt(1 - y * y); b.use(k % 2 ? '#d8492f' : '#ffd873', { vary: 0, snow: 0.2 }).move(Math.cos(a) * f * 0.042, y * 0.042, Math.sin(a) * f * 0.042, () => b.ball(0.029, 0.029, 0.029, { detail: 0 })); }
    });
  });
  b.move(-0.02, 0.0, 0.15, () => b.turn(-0.12, () => b.pitch(-1.05, () => {
    b.use('#f6e6bd', { vary: 0.01, snow: 0.3 }).slab([[-0.14, 0], [0.14, 0], [0.14, 0.13], [-0.115, 0.13], [-0.14, 0.105]], 0.008);
    b.use('#6b4a35', { vary: 0, snow: 0 });
    for (let y = 0; y < 4; y++) for (let x = 0; x < 9; x++) if ((x * 5 + y * 3) % 7 < 3) b.face([[-0.121 + x * 0.027, 0.018 + y * 0.026, 0.0048], [-0.108 + x * 0.027, 0.018 + y * 0.026, 0.0048], [-0.108 + x * 0.027, 0.036 + y * 0.026, 0.0048], [-0.121 + x * 0.027, 0.036 + y * 0.026, 0.0048]]);
  })));
  return b.build(0.5);
};
/** Stellaire : une étoile qui tient dans une coupe de céramique, son anneau autour. */
const lumen = (): MeshData => {
  const b = new Builder(5316);
  ceramic(b);
  b.lathe([[0.075, 0], [0.08, 0.012], [0.03, 0.035], [0.03, 0.055], [0.105, 0.1], [0.125, 0.135], [0.112, 0.137]], 16);
  honey(b);
  b.lathe([[0.112, 0.137], [0.08, 0.1], [0, 0.088]], 16);
  b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.055, 0, () => band(b, 0.04, 0.008, 0.012, 12, () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 })));
  b.move(0, 0.215, 0, () => {
    b.use('#f7bd45', { glow: 3, vary: 0.03, snow: 0 }).ball(0.09, 0.09, 0.09, { detail: 1, flat: true });
    for (let k = 0; k < 10; k++) { const [y, a] = [1 - ((k + 0.5) / 10) * 2, k * 2.4 + 0.4]; const f = Math.sqrt(1 - y * y); const d: Vec3 = [Math.cos(a) * f, y, Math.sin(a) * f]; upright(b, [d[0] * 0.084, d[1] * 0.084, d[2] * 0.084], d, () => b.use('#ffd97c', { glow: 3, vary: 0, snow: 0 }).lathe([[0.019, 0], [0, 0.05]], 4)); }
    b.pitch(0.62, () => b.roll(0.2, () => {
      band(b, 0.182, 0.011, 0.016, 24, (i) => (i % 4 < 2 ? ceramic(b) : honey(b)));
      b.use('#eef0ea', { vary: 0.02, snow: 0.3 }).move(...polar(0.12, 0.176, 0.004), () => b.ball(0.028, 0.028, 0.028, { detail: 0 }));
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(...polar(0.66, 0.176, 0.004), () => b.ball(0.02, 0.02, 0.02, { detail: 0 }));
    }));
  });
  return b.build(0.5);
};
/** Une charge de savoir, dans les bras : trois rouleaux liés, la pierre gravée par-dessus. */
const load = (): MeshData => {
  const b = new Builder(1231);
  for (const [x, y, z, len, r] of [[0, 0.046, -0.05, 0.38, 0.046], [0.015, 0.045, 0.05, 0.35, 0.044], [-0.01, 0.122, 0, 0.37, 0.043]] as const) b.move(x, y, z, () => b.roll(Math.PI / 2, () => {
    b.use('#f0dfba', { vary: 0.04, snow: 0.4 }).lathe([[r, -len / 2], [r, len / 2]], 9);
    b.use('#c79d63', { vary: 0.04, snow: 0.3 }).lathe([[0, -len / 2 + 0.004], [r, -len / 2]], 9).lathe([[r, len / 2], [0, len / 2 - 0.004]], 9);
  }));
  for (const x of [-0.115, 0.115]) b.move(x, 0.08, 0, () => { team(b, 0); b.roll(Math.PI / 2, () => b.size(1, 1, 1.12, () => b.lathe([[0.088, -0.018], [0.097, -0.014], [0.097, 0.014], [0.088, 0.018]], 9))); });
  b.move(0, 0.185, 0.015, () => b.pitch(0.5, () => {
    b.use('#c4b9a9', { vary: 0.03, snow: 0.4 }).lathe([[0, -0.024], [0.1, -0.024], [0.125, 0], [0.108, 0.02], [0, 0.022]], 12, { rough: 0.03 });
    emblem(b, 0.09, 0.0245, () => b.use(OCHRE, { vary: 0.02, snow: 0.1 }), 14);
  }));
  return b.build(0.3);
};

/** Tous les modèles de la maison du savoir. */
export const LORE: Record<string, () => MeshData> = {
  ...early('', plains),
  ...early('.forest', woods),
  ...early('.marsh', fens),
  ...early('.mountain', heights),
  ...early('.volcano', craters),
  ...early('.coast', shores),
  ...Object.fromEntries(Object.entries(SCHOOLS).map(([name, scheme], k) => [name, () => raise(3312 + k, scheme)])),
  lore1: pebble,
  lore2: writings,
  lore3: missal,
  lore4: treatise,
  lore5: nuclide,
  lore6: lumen,
  'carried:lore': load,
};
