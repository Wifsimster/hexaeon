import { WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { clamp, cross, dice, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';
import {
  along, basket, bones, BONE, cloth, cover, CREAM, cream, drystone, ground, hanging, heap, jar, ladder, over, pan, pegs, pennon, pile, pole, ring, rock, ROPE, scaffold, sheaf, TAU, team, tuft, upright, wattle, WHITE,
  type Spot, type Stage,
} from '../buildings.ts';
import {
  agave, AMBER, AQUA, arch, ASHLAR, bar, blocks, blooms, box, BRICK, BRONZE, bricksOn, bronzeShield, ceramic, CHROME, clock, coping, COPPER, DARK, disc, DRESSED, drum, frieze, GLASS, GOLD, halo, HONEY, honey, IRON,
  KILN, LAMP, LIME, loft, MINT, MUSTARD, OAK, oblong, PATINA, petal, PLASTER, plate, recast, round, roundShield, SEA, SHELLAC, shrub, slabs, starburst, TEAK, TERRAZZO, TILE, type Flat, type Skin,
} from '../epochs.ts';
import { arc, canvas, curtain, raise, teeth, type Scheme } from './arms.ts';

/**
 * L'enclos, où l'on dresse les montures, de l'âge de pierre au stellaire, dans les six terrains.
 * Ce qui ne change jamais : la piste ronde et libre un peu en avant du milieu, la façade ouverte vers +z, le bâti bas devant et haut
 * derrière, la tête de la bête du pays au portail, et le bandeau rayé à la couleur du joueur.
 *
 * Âge de pierre : le corral (0 : tracé, 1 : charpente, 2 : fini). Puis les écuries rondes, les lices, le manège, la réserve, le biodôme.
 */

/** La piste, la même partout, en unités du modèle : le jeu y fait tourner la bête, rien ne s'y dresse. */
export const PADDOCK = { x: 0, z: 0.14, r: 0.4 } as const;

export type Land = 'meadow' | 'forest' | 'marsh' | 'mountain' | 'volcano' | 'coast';
type Paint = () => void;

// ------------------------------------------------------------- la trousse

/** L'emprise de la caserne : l'enclos se pose sur la même. */
const FORT = (a: number): number => 0.885 + 0.02 * Math.sin(a * 3 + 1);
const on = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
/** Se placer sur le cercle, face au dehors ; `u` en tours, 0 devant. */
const around = (b: Builder, u: number, r: number, y: number, draw: Paint): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));
const seq = <T>(n: number, f: (q: number, k: number) => T): T[] => Array.from({ length: n + 1 }, (_, k) => f(k / n, k));
const both = (draw: (s: number) => void): void => { draw(-1); draw(1); };
const pick = <T>(b: Builder, of: readonly T[]): T => of[Math.floor(b.random() * of.length) % of.length];
const strip = (b: Builder, s: Spot, nu: number, nv = 1, paint?: (i: number, j: number) => void): void => {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    paint?.(i, j);
    b.face([s(i / nu, j / nv), s((i + 1) / nu, j / nv), s((i + 1) / nu, (j + 1) / nv), s(i / nu, (j + 1) / nv)]);
  }
};
const lit = (b: Builder, color: string, glow: 1 | 2 | 3 = 2): void => void b.use(color, { glow, snow: 0, vary: 0 });
const metal = (b: Builder, color: string): void => void b.use(color, { glow: 1, vary: 0.02, snow: 0.2 });
const striped = (b: Builder, sway = 0) => (i: number): void => (i % 2 ? cream(b, sway) : team(b, sway));
/** Un tube couché sur un cercle : corde, lisse, gouttière. */
const hoopOf = (b: Builder, r: number, y: number, u0: number, u1: number, t: number, n = 16, sides = 4): void => void b.tube(seq(n, (f) => on(lerp(u0, u1, f), r, y)), t, sides);

type Reach = (a: number) => number;
/** Un sol en anneaux, du milieu vers le bord : part du rayon, hauteur, couleur. */
type Band = readonly [f: number, y: number, color: string, skin?: Skin];
const floor = (b: Builder, reach: Reach, rows: readonly Band[], n = 28): void => {
  const at = (k: number, [f, y]: Band): Vec3 => { const a = (k / n) * TAU; const r = reach(a) * f; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) {
    const quad = [at(k, rows[r]), at(k + 1, rows[r]), at(k + 1, rows[r - 1]), at(k, rows[r - 1])];
    b.use(rows[r][2], { vary: 0.03, snow: 0.8, ...rows[r][3] }).face(rows[r - 1][0] ? quad : quad.slice(0, 3));
  }
};
/** La piste : sa bordure, le sable, et la trace plus sombre que les sabots y creusent. */
function pen(b: Builder, sand: string, edge: Paint, y = 0.044, n = 26): void {
  const { z, r } = PADDOCK;
  b.move(0, y, z, () => {
    edge();
    b.lathe([[r + 0.04, -0.035], [r + 0.024, 0.004], [r, 0.002]], n);
    for (const [r0, r1, c] of [[r, 0.85, sand], [r * 0.85, 0.62, mix(sand, '#6b4a2c', 0.2)], [r * 0.62, 0, mix(sand, '#ffffff', 0.1)]] as const) b.use(c, { vary: 0.012, snow: 0.8 }).lathe([[r0, 0], [r === r0 ? r * r1 : r1 === 0 ? 0 : r * r1, 0]], n);
  });
}
/** Des rangs de couverture légers : tuiles, bardeaux, bottes ou lauzes, le bas décollé. `jag` : le bas irrégulier. */
function laid(b: Builder, roof: Spot, rows: number, cols: number, paint: (row: number, k: number) => void, o: { thick?: number; jag?: number; under?: string; from?: number; to?: number } = {}): void {
  const { thick = 0.02, jag = 0, under = '#4b352a', from = 0, to = 1 } = o;
  const n = Math.max(1, Math.ceil(cols / 3));
  b.use(under, { vary: 0, snow: 0 });
  for (let i = 0; i < n; i++) {
    const quad = [roof(i / n, from), roof((i + 1) / n, from), roof((i + 1) / n, to), roof(i / n, to)];
    b.face(quad.map(([x, y, z]): Vec3 => [x, y - 0.012, z]).reverse(), 0.85);
  }
  const step = (to - from) / rows;
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    const top = Math.min(to, v + step * 1.18);
    const cuts = seq(cols, (f, i) => clamp(f + (i % cols ? ((k % 2 ? 0.25 : -0.25) + (b.random() - 0.5) * 0.3) / cols : 0), 0, 1));
    for (let i = 0; i < cols; i++) {
      const [p, q] = [cuts[i] + 0.012 / cols, cuts[i + 1] - 0.012 / cols];
      const [vp, vq] = [v - b.random() * jag * step, v - b.random() * jag * step];
      const [lp, lq] = [over(roof, p, vp, thick), over(roof, q, vq, thick)];
      paint(k, i);
      b.face([lp, lq, over(roof, q, top, thick * 0.15), over(roof, p, top, thick * 0.15)]);
      paint(k, i);
      b.face([over(roof, p, vp, -0.004), over(roof, q, vq, -0.004), lq, lp], 0.78);
    }
  }
}
/** Un bandeau de toile sur une pente, un pan sur deux à la couleur du joueur, le bas en pointes ; visible des deux côtés. */
const sash = (b: Builder, roof: Spot, v0: number, v1: number, n: number, lift = 0.035, point = 0.08): void => frieze(b, roof, v0, v1, n, lift, point);
/** Un tapis de selle jeté sur une barrière : le tissu du joueur, deux galons clairs. */
function rug(b: Builder, u: number, r: number, y: number, w: number, drop: number, stout = 0.02): void {
  const half = w / r / TAU / 2;
  const skin: Spot = (p, v) => { const s = v * 2 - 1; const l = Math.abs(s); return on(u + (p * 2 - 1) * half, r - Math.sign(s) * (0.006 + stout * Math.sqrt(l)), y + 0.018 - l * drop); };
  cloth(b, skin, 1, 6, (_, j) => (j === 1 || j === 4 ? cream(b, 0) : team(b, 0)), 0.006);
}
/** Une auge pleine d'eau ou de grain, le long de x. */
function trough(b: Builder, x: number, z: number, yaw: number, l: number, side: Paint, fill: Paint, y = 0.02, d = 0.12, h = 0.075): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    side();
    loft(b, oblong(l, d, 0.03, 2), [[-0.012, -0.04], [0, h], [-0.02, h], [-0.026, h * 0.6]], false);
    fill();
    b.face(oblong(l - 0.05, d - 0.05, 0.02, 2).map(([p, q]): Vec3 => [p, h * 0.72, q]));
  }));
}
const water = (b: Builder, color = '#6fb7c4') => (): void => lit(b, color, 1);
/** Une meule : la paille tassée, ses mèches, la perche qui dépasse. */
function rick(b: Builder, x: number, z: number, r: number, h: number, y = 0, low = '#d5a448', high = '#f3d688', n = 13): void {
  b.move(x, y, z, () => {
    const line: Flat[] = [[r * 0.84, -0.04], [r, h * 0.24], [r * 0.9, h * 0.5], [r * 0.5, h * 0.82], [0, h]];
    b.use(mix(low, high, 0.35), { vary: 0.07 }).lathe(line, 10, { smooth: false, rough: 0.05 });
    for (let k = 0; k < n; k++) {
      const [a, f] = [k * 2.4, 0.3 + 0.62 * ((k * 0.37) % 1)];
      const q = lerp(r * 1.02, r * 0.35, f * f);
      b.use(mix(low, high, 0.3 + f * 0.7), { vary: 0.08 }).blade([Math.sin(a) * q * 0.9, h * (0.12 + f * 0.8), Math.cos(a) * q * 0.9], [Math.sin(a), -1.1 - f, Math.cos(a)], h * 0.4, r * 0.5, [Math.sin(a), 0.7, Math.cos(a)]);
    }
    pole(b, [0, h * 0.9, 0], [0, h * 1.18, 0], 0.012, WOOD_DARK, { around: 4, tip: 'point' });
  });
}
/** Un arbre rond : le tronc, sa ramure en boules de feuilles. */
function tree(b: Builder, x: number, z: number, h: number, r: number, leaves = 16, low = '#4c8a3c', high = '#9ccb58', bark = '#76543a', y = 0): void {
  b.use(bark, { vary: 0.04, snow: 0.3 }).tube([[x, y - 0.12, z], [x + r * 0.08, y + h * 0.5, z], [x, y + h, z]], [r * 0.34, r * 0.2, r * 0.17], 7);
  for (const [dx, dy, dz, q] of [[0, 0.75, 0, 0.78], [-0.58, 0.28, 0.12, 0.58], [0.55, 0.34, 0.08, 0.6], [0.04, 0.2, 0.5, 0.52], [0.02, 0.3, -0.5, 0.5]]) shrub(b, x + dx * r, y + h + dy * r, z + dz * r, r * q, q > 0.7 ? leaves : Math.round(leaves * 0.7), low, high, 0.88);
}
/** Un sapin : des jupes en cloche, le bas en dents. */
function pine(b: Builder, x: number, z: number, h: number, r: number, tiers = 4, low = '#2f6446', high = '#6cb277', y = 0): void {
  b.use('#6b4a33', { vary: 0.04, snow: 0.3 }).tube([[x, y - 0.12, z], [x, y + h * 0.3, z]], [r * 0.2, r * 0.13], 6);
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers;
    const [q, y0, y1] = [r * (1 - f * 0.78), y + h * (0.2 + f * 0.68), y + h * Math.min(1, 0.52 + f * 0.62)];
    const n = 8;
    b.move(x, 0, z, () => {
      b.use(mix(low, high, f * 0.75), { vary: 0.09, snow: 1, sway: 0.01 + f * 0.02 });
      for (let k = 0; k < n; k++) { const [a, m, c] = [k, k + 0.5, k + 1].map((i) => ((i / n) * TAU) + t * 0.5); const p = (w: number, d: number, up: number): Vec3 => [Math.sin(w) * d, up, Math.cos(w) * d]; b.face([p(a, q * 0.8, y0 + h * 0.035), p(m, q * 1.08, y0 - h * 0.03), p(c, q * 0.8, y0 + h * 0.035), [0, y1, 0]]); }
      b.use(mix(low, '#1c3a2c', 0.4), { vary: 0, snow: 0 }).face(seq(n - 1, (_, k): Vec3 => { const a = -((k / n) * TAU) + t * 0.5; return [Math.sin(a) * q * 0.8, y0 + h * 0.036, Math.cos(a) * q * 0.8]; }));
    });
  }
}
/** Un rocher en bancs : chaque ressaut rentre un peu, sa lèvre prend la lumière, l'herbe ou la neige y tient. */
function crag(b: Builder, x: number, z: number, r: number, h: number, colors: readonly string[], o: { steps?: number; slim?: number; top?: string; sides?: number; foot?: number; oval?: number } = {}): void {
  const { steps = 3, slim = 0.55, top = '#f7fbfd', sides = 7, foot = -0.3, oval = 1 } = o;
  const own = dice(Math.round(Math.abs(x * 31 + z * 17 + h * 7 + r * 3) * 1000) + 1);
  const spin = own() * 6;
  const angles = Array.from({ length: sides }, (_, k) => spin + ((k + (own() - 0.5) * 0.7) / sides) * TAU);
  let reach = angles.map(() => 0.84 + own() * 0.24);
  let [sx, sz] = [0, 0];
  const lay = (f: number, y: number, chips: readonly number[]): Vec3[] => angles.map((a, k) => [x + sx + Math.sin(a) * r * reach[k] * f, y + chips[k], z + sz + Math.cos(a) * r * reach[k] * f * oval]);
  const none = angles.map(() => 0);
  let from = lay(1.05, foot, none);
  for (let s = 0; s < steps; s++) {
    const y = (h * (s + 1)) / steps;
    const chips = angles.map(() => (own() - 0.5) * (h / steps) * 0.32);
    const [edge, lip] = [lay(0.96, y - 0.02, chips), lay(0.88, y, chips)];
    const color = colors[s % colors.length];
    b.use(color, { vary: 0.08, snow: 1 });
    for (let k = 0; k < sides; k++) { const j = (k + 1) % sides; if (k % 2) b.face([from[k], from[j], edge[j]]).face([from[k], edge[j], edge[k]]); else b.face([from[k], from[j], edge[k]]).face([from[j], edge[j], edge[k]]); }
    b.use(mix(color, '#fff6e4', 0.28), { vary: 0.05, snow: 1 });
    for (let k = 0; k < sides; k++) b.face([edge[k], edge[(k + 1) % sides], lip[(k + 1) % sides], lip[k]]);
    if (s === steps - 1) {
      const tip: Vec3 = [x + sx, y + r * 0.1, z + sz];
      for (let k = 0; k < sides; k++) b.use(own() < 0.7 ? top : color, { vary: 0.03, snow: 1 }).face([lip[k], lip[(k + 1) % sides], tip]);
      return;
    }
    reach = reach.map((q) => q * (1 - slim / steps) * (0.88 + own() * 0.24));
    [sx, sz] = [sx + (own() - 0.5) * r * 0.16, sz - own() * r * 0.08];
    from = lay(1, y + 0.002, chips);
    for (let k = 0; k < sides; k++) b.use(own() < 0.55 ? top : mix(color, '#fff6e4', 0.12), { vary: 0.03, snow: 1 }).face([lip[k], lip[(k + 1) % sides], from[(k + 1) % sides], from[k]]);
  }
}
/** Une colonne à pans inégaux, basalte ou menhir, la tête plus claire. */
function prism(b: Builder, x: number, z: number, h: number, r: number, tone: string, pale: string, o: { sides?: number; lean?: number; from?: number; slim?: number } = {}): void {
  const { sides = 6, lean = 0.06, from = -0.3, slim = 0.06 } = o;
  const spin = b.random() * TAU;
  const plan = Array.from({ length: sides }, (_, k): Flat => { const a = ((k + (b.random() - 0.5) * 0.5) / sides) * TAU + spin; const q = r * (0.86 + b.random() * 0.26); return [Math.sin(a) * q, Math.cos(a) * q]; });
  b.move(x, 0, z, () => b.pitch((b.random() - 0.5) * lean, () => b.roll((b.random() - 0.5) * lean, () => {
    b.use(tone, { vary: 0.09, snow: 0.6 });
    loft(b, plan, [[r * slim, from], [-r * slim, h - r * 0.25]], false);
    b.use(pale, { vary: 0.05 });
    loft(b, plan, [[-r * slim, h - r * 0.25], [-r * (slim + 0.2), h]]);
  })));
}
/** Des feuilles de nénuphar, une fleur. */
function pads(b: Builder, x: number, y: number, z: number, n = 3, flower = '', s = 1): void {
  for (let k = 0; k < n; k++) { const [a, r] = [k * 2.3 + x * 9, (0.036 + b.random() * 0.014) * s]; b.use(k % 2 ? '#6f9c4c' : '#8fba5c', { vary: 0.08, snow: 0.3 }).move(x + Math.cos(a) * 0.055 * s, y + 0.004 + k * 0.0015, z + Math.sin(a) * 0.055 * s, () => b.lathe([[r, 0], [0, 0.005]], 7, { smooth: false })); }
  if (flower) for (let k = 0; k < 6; k++) b.use(flower, { snow: 0 }).blade([x, y + 0.01, z], [Math.cos(k * 1.05), 0.9, Math.sin(k * 1.05)], 0.042 * s, 0.024 * s, [0, 1, 0], 1, 0);
}
/** Une touffe de joncs, ses massettes brunes. */
function rush(b: Builder, x: number, z: number, s = 1, heads = 2, y = 0): void {
  for (let k = 0; k < 6; k++) { const a = k * 1.05 + b.random(); b.use(k % 3 ? '#7f9448' : '#a9b35e', { vary: 0.1, sway: 0.08, snow: 0.4 }).blade([x + Math.cos(a) * 0.02, y, z + Math.sin(a) * 0.02], [Math.cos(a) * 0.28, 1, Math.sin(a) * 0.28], (0.17 + b.random() * 0.12) * s, 0.027 * s, [Math.cos(a) * 0.5, 0.8, Math.sin(a) * 0.5]); }
  for (let k = 0; k < heads; k++) {
    const [dx, dz, h] = [(b.random() - 0.5) * 0.07, (b.random() - 0.5) * 0.07, (0.24 + b.random() * 0.08) * s];
    b.use('#a3ad5c', { sway: 0.08, snow: 0.3 }).tube([[x + dx, y, z + dz], [x + dx * 1.6, y + h, z + dz * 1.6]], 0.005, 3);
    b.use('#7c4a2a', { sway: 0.08, snow: 0.4 }).tube([[x + dx * 1.5, y + h * 0.86, z + dz * 1.5], [x + dx * 1.62, y + h * 1.12, z + dz * 1.62]], [0.014, 0.011], 5);
  }
}
function fern(b: Builder, x: number, z: number, s = 1, y = 0): void {
  for (let k = 0; k < 7; k++) { const a = k * 2.4 + x * 9; b.use(k % 2 ? '#5f9440' : '#7fb04e', { vary: 0.08, sway: 0.04, snow: 0.8 }).blade([x, y, z], [Math.cos(a), 0.8 - (k % 3) * 0.2, Math.sin(a)], 0.15 * s, 0.05 * s, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.95, 0.04, 0.035 * s); }
}
function mushroom(b: Builder, x: number, y: number, z: number, s = 1, hue = '#d8452f', glow: 0 | 3 = 0): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#f3e8d4', { snow: 0.2 }).lathe([[0.014, -0.01], [0.012, 0.045]], 5);
    b.use(hue, { vary: 0.06, snow: glow ? 0.3 : 0.8, glow }).move(0, 0.036, 0, () => b.lathe([[0.012, 0], [0.044, 0.004], [0.034, 0.026], [0, 0.038]], 8));
    if (!glow) for (let k = 0; k < 3; k++) b.use(CREAM, { snow: 0 }).move(Math.cos(k * 2.1) * 0.021, 0.067, Math.sin(k * 2.1) * 0.021, () => b.ball(0.007, 0.004, 0.007, { detail: 0 }));
  }));
}
/** Une coquille Saint-Jacques, la charnière vers -z, bombée vers le haut. */
function scallop(b: Builder, x: number, y: number, z: number, s: number, yaw = 0, color = '#f0c9b4', ribs = 4): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    const p = (k: number, f: number, h: number): Vec3 => { const a = lerp(-1.25, 1.25, k / ribs); return [Math.sin(a) * s * f, h * s, (Math.cos(a) * 1.15 * f - 0.55) * s]; };
    for (let k = 0; k < ribs; k++) b.use(k % 2 ? color : mix(color, '#ffffff', 0.35), { vary: 0.03, snow: 0.5 }).face([p(k, 0.1, 0.12), p(k, 0.62, 0.4), p(k + 1, 0.62, 0.4), p(k + 1, 0.1, 0.12)]).face([p(k, 0.62, 0.4), p(k, 1, 0), p(k + 1, 1, 0), p(k + 1, 0.62, 0.4)], 0.95);
  }));
}
const starfish = (b: Builder, x: number, y: number, z: number, r: number, color = '#ea8a4e'): void =>
  void b.use(color, { vary: 0.04, snow: 0.5 }).move(x, y, z, () => { for (let k = 0; k < 5; k++) { const a = (q: number): Vec3 => on((k + q) / 5, r * (q ? 0.42 : 1)); b.face([[0, r * 0.3, 0], a(-0.5), a(0)]).face([[0, r * 0.3, 0], a(0), a(0.5)], 0.93); } });
/** Un filet à larges mailles sur une surface, ses flotteurs le long du haut. */
function net(b: Builder, at: Spot, nu: number, nv: number, floats = 0, color = '#7a6b52'): void {
  b.use(color, { vary: 0.05, snow: 0.2 });
  for (const s of [0, 1]) for (let k = -nv + 1; k < nu; k++) {
    const pts: Vec3[] = [];
    for (let j = 0; j <= nv; j++) if (k + j >= 0 && k + j <= nu) pts.push(at(s ? 1 - (k + j) / nu : (k + j) / nu, j / nv));
    if (pts.length > 1) b.tube([pts[0], ...pts.slice(1, -1).filter((_, i) => i % 2), pts[pts.length - 1]], 0.0052, 3);
  }
  b.use(ROPE, { vary: 0.03, snow: 0.2 }).tube(seq(nu >> 1, (f) => at(f, 1)), 0.0085, 4);
  for (let k = 0; k < floats; k++) b.use(k % 2 ? '#e0a24c' : CREAM, { vary: 0.05, snow: 0.5 }).move(...at((k + 0.5) / floats, 1), () => b.ball(0.026, 0.022, 0.022, { detail: 0 }));
}

/** Une coque retournée, la quille au ciel, le long de x : `f` de la poupe à la proue, `s` d'un plat-bord à l'autre. */
type Hull = (f: number, s: number) => Vec3;
const hull = (long: number, beam: number, deep: number, y: number, sheer = 0.08): Hull => (f, s) => {
  const e = clamp(2 * f - 1, -1, 1);
  return [(e * long) / 2, y - sheer * e * e + deep * (1 - Math.abs(e) ** 4) * (1 - Math.abs(s) ** lerp(2, 1.2, e * e)), (beam / 2) * (1 - Math.abs(e) ** 2.3) * Math.sign(s) * Math.abs(s) ** 0.84];
};
const flank = (h: Hull, s: number): Spot => (u, v) => h(s > 0 ? u : 1 - u, s * (1 - v));
/** Le bordage d'une coque retournée : des virures à clins, la quille, l'étrave relevée. */
function upturned(b: Builder, h: Hull, rows: number, cols: number, paint: (row: number, k: number) => void, keel: Paint, r = 0.02): void {
  for (const s of [-1, 1]) laid(b, flank(h, s), rows, cols, paint, { thick: 0.016, under: '#8f8371', to: 0.985 });
  keel();
  b.tube(seq(8, (f): Vec3 => { const p = h(f, 0); return [p[0] * 1.02, p[1] + 0.008, p[2]]; }), r, 5);
}
const salted = (f: number): string => mix('#a69b89', '#efe8da', f);

// ---------------------------------------------------- les bêtes du portail

/** De quoi est faite une tête : le poil, les cornes, le museau, l'œil. */
interface Hide { coat: Paint; horn: Paint; muzzle: Paint; eye?: Paint }
/** La tête de la bête du pays, face à +z, l'encolure derrière ; environ 0,2 de haut sans ses cornes. */
const HEADS: Record<Land, (b: Builder, h: Hide) => void> = {
  meadow(b, { coat, horn, muzzle, eye }) {
    coat();
    b.move(0, 0, -0.01, () => b.ball(0.088, 0.085, 0.08, { detail: 1 }));
    b.move(0, -0.05, 0.062, () => b.pitch(0.62, () => b.ball(0.058, 0.052, 0.088, { detail: 1 })));
    for (const q of [-1, 1]) b.move(q * 0.115, 0.012, -0.01, () => b.roll(q * -0.35, () => b.ball(0.045, 0.02, 0.026, { detail: 0 })));
    muzzle();
    b.move(0, -0.098, 0.118, () => b.ball(0.05, 0.036, 0.032, { detail: 1 }));
    horn();
    for (const q of [-1, 1]) b.tube([[q * 0.045, 0.05, 0], [q * 0.14, 0.07, 0.0], [q * 0.22, 0.13, 0.03], [q * 0.235, 0.225, 0.05], [q * 0.185, 0.3, 0.05]], [0.034, 0.033, 0.026, 0.016, 0.004], 7);
    (eye ?? ((): void => void b.use('#241a16', { snow: 0, vary: 0 })))();
    for (const q of [-1, 1]) b.move(q * 0.068, 0.008, 0.055, () => b.ball(0.014, 0.014, 0.012, { detail: 0 }));
  },
  forest(b, { coat, horn, muzzle, eye }) {
    coat();
    b.move(0, 0.005, -0.01, () => b.ball(0.058, 0.07, 0.066, { detail: 1 }));
    b.move(0, -0.045, 0.058, () => b.pitch(0.75, () => b.ball(0.038, 0.036, 0.088, { detail: 1 })));
    for (const q of [-1, 1]) b.move(q * 0.088, 0.05, -0.015, () => b.roll(q * 0.45, () => b.ball(0.042, 0.017, 0.024, { detail: 0 })));
    muzzle();
    b.move(0, -0.098, 0.106, () => b.ball(0.025, 0.02, 0.022, { detail: 0 }));
    horn();
    for (const q of [-1, 1]) {
      const beam: Vec3[] = [[q * 0.03, 0.06, 0], [q * 0.1, 0.14, -0.02], [q * 0.19, 0.24, 0.0], [q * 0.21, 0.36, 0.04], [q * 0.15, 0.46, 0.07]];
      b.tube(beam, [0.019, 0.018, 0.016, 0.012, 0.004], 5);
      for (const [k, to] of [[0, [0.06, 0.13, 0.11]], [1, [0.2, 0.17, 0.09]], [2, [0.29, 0.31, 0.03]], [3, [0.28, 0.44, 0.03]]] as const) b.tube([beam[k], [q * to[0], to[1], to[2]]], [0.013, 0.004], 4);
    }
    (eye ?? ((): void => void b.use('#241a16', { snow: 0, vary: 0 })))();
    for (const q of [-1, 1]) b.move(q * 0.047, 0.018, 0.042, () => b.ball(0.013, 0.014, 0.012, { detail: 0 }));
  },
  marsh(b, { coat, horn, muzzle, eye }) {
    coat();
    b.move(0, 0.01, -0.01, () => b.ball(0.066, 0.072, 0.076, { detail: 1 }));
    b.move(0, -0.045, 0.075, () => b.pitch(0.7, () => b.ball(0.048, 0.05, 0.105, { detail: 1 })));
    for (const q of [-1, 1]) b.move(q * 0.09, 0.035, -0.02, () => b.roll(q * 0.35, () => b.ball(0.045, 0.019, 0.026, { detail: 0 })));
    muzzle();
    b.move(0, -0.108, 0.135, () => b.ball(0.048, 0.044, 0.04, { detail: 1 }));
    // Les palettes, larges comme des mains ouvertes.
    horn();
    const palm: Flat[] = [[0, -0.02], [0.05, -0.05], [0.13, -0.06], [0.115, -0.012], [0.2, 0.0], [0.155, 0.05], [0.225, 0.1], [0.15, 0.115], [0.165, 0.19], [0.085, 0.15], [0.055, 0.2], [0, 0.09]];
    for (const q of [-1, 1]) {
      b.tube([[q * 0.035, 0.055, -0.01], [q * 0.13, 0.09, 0.0]], [0.02, 0.024], 6);
      b.move(q * 0.11, 0.09, 0, () => b.pitch(-0.35, () => b.slab(q > 0 ? palm : palm.map(([x, y]): Flat => [-x, y]).reverse(), 0.026)));
    }
    (eye ?? ((): void => void b.use('#241a16', { snow: 0, vary: 0 })))();
    for (const q of [-1, 1]) b.move(q * 0.056, 0.02, 0.05, () => b.ball(0.013, 0.014, 0.012, { detail: 0 }));
  },
  mountain(b, { coat, horn, muzzle, eye }) {
    coat();
    b.move(0, 0.005, -0.005, () => b.ball(0.062, 0.066, 0.068, { detail: 1 }));
    b.move(0, -0.045, 0.056, () => b.pitch(0.8, () => b.ball(0.042, 0.04, 0.08, { detail: 1 })));
    for (const q of [-1, 1]) b.move(q * 0.09, 0.005, -0.02, () => b.roll(q * -0.15, () => b.ball(0.042, 0.015, 0.024, { detail: 0 })));
    b.move(0, -0.12, 0.07, () => b.lathe([[0, -0.07], [0.022, 0], [0.014, 0.03]], 5));
    muzzle();
    b.move(0, -0.09, 0.096, () => b.ball(0.027, 0.022, 0.022, { detail: 0 }));
    // De longues cornes annelées, arquées vers l'arrière.
    horn();
    const n = 9;
    for (const q of [-1, 1]) b.tube(seq(n, (f): Vec3 => { const a = f * 2.7; return [q * (0.03 + 0.13 * f ** 1.3), 0.05 + Math.sin(a) * 0.29 + a * 0.012, 0.015 - (1 - Math.cos(a)) * 0.125]; }), seq(n, (f, k) => 0.036 * (1 - f * 0.88) * (k % 2 ? 0.84 : 1.14)), 6);
    (eye ?? ((): void => void b.use('#241a16', { snow: 0, vary: 0 })))();
    for (const q of [-1, 1]) b.move(q * 0.052, 0.014, 0.044, () => b.ball(0.013, 0.013, 0.012, { detail: 0 }));
  },
  volcano(b, { coat, horn, muzzle, eye }) {
    coat();
    b.move(0, 0.0, 0.0, () => b.ball(0.1, 0.068, 0.088, { detail: 1 }));
    b.move(0, -0.028, 0.095, () => b.ball(0.07, 0.042, 0.085, { detail: 1 }));
    for (const q of [-1, 1]) b.move(q * 0.064, 0.05, 0.04, () => b.ball(0.03, 0.026, 0.034, { detail: 0 }));
    muzzle();
    b.move(0, -0.056, 0.085, () => b.ball(0.068, 0.024, 0.088, { detail: 1 }));
    // La collerette de pointes, et la crête.
    horn();
    for (let k = 0; k < 7; k++) { const a = (k - 3) * 0.44; b.move(Math.sin(a) * 0.055, Math.cos(a) * 0.03, -0.035, () => b.roll(-a, () => b.pitch(-0.3, () => b.slab([[-0.03, 0], [0.03, 0], [0.016, 0.13], [0, 0.2 - Math.abs(k - 3) * 0.012], [-0.016, 0.13]], 0.018)))); }
    (eye ?? ((): void => void b.use('#ffcf3a', { glow: 1, snow: 0, vary: 0 })))();
    for (const q of [-1, 1]) b.move(q * 0.082, 0.056, 0.05, () => b.ball(0.016, 0.017, 0.02, { detail: 0 }));
    b.use('#241a16', { snow: 0, vary: 0 });
    for (const q of [-1, 1]) { b.move(q * 0.093, 0.056, 0.058, () => b.ball(0.007, 0.014, 0.009, { detail: 0 })); b.move(q * 0.026, -0.012, 0.172, () => b.ball(0.009, 0.007, 0.007, { detail: 0 })); }
  },
  coast(b, { coat, horn, muzzle, eye }) {
    // Le crabe : la carapace, les pinces levées, les yeux sur leurs tiges.
    coat();
    b.move(0, 0.0, -0.01, () => b.ball(0.15, 0.07, 0.095, { detail: 1, shape: (v) => 1 - Math.max(0, -v[2]) * 0.18 }));
    for (const q of [-1, 1]) for (let k = 0; k < 3; k++) b.tube([[q * 0.11, -0.02, -0.03 + k * 0.03], [q * (0.2 + k * 0.012), 0.012, -0.05 + k * 0.045], [q * (0.225 + k * 0.012), -0.075, -0.06 + k * 0.06]], [0.016, 0.013, 0.004], 4);
    muzzle();
    b.move(0, -0.03, 0.02, () => b.ball(0.12, 0.045, 0.08, { detail: 1 }));
    horn();
    for (const q of [-1, 1]) {
      b.tube([[q * 0.11, 0.0, 0.05], [q * 0.19, 0.03, 0.1], [q * 0.185, 0.11, 0.11]], [0.022, 0.024, 0.02], 6);
      b.move(q * 0.185, 0.16, 0.115, () => b.roll(q * 0.18, () => {
        b.ball(0.055, 0.06, 0.036, { detail: 1 });
        b.tube([[q * 0.03, 0.03, 0], [q * 0.062, 0.09, 0.004], [q * 0.02, 0.165, 0.006]], [0.032, 0.026, 0.004], 6);
        b.tube([[-q * 0.032, 0.03, 0], [-q * 0.05, 0.08, 0.004], [-q * 0.012, 0.135, 0.006]], [0.024, 0.018, 0.004], 5);
      }));
    }
    coat();
    for (const q of [-1, 1]) b.tube([[q * 0.036, 0.045, 0.05], [q * 0.043, 0.115, 0.065]], 0.01, 5);
    (eye ?? ((): void => void b.use('#241a16', { snow: 0, vary: 0 })))();
    for (const q of [-1, 1]) b.move(q * 0.044, 0.125, 0.068, () => b.ball(0.02, 0.022, 0.02, { detail: 0 }));
  },
};
/** Le poil de chaque bête, sculpté dans le bois et peint. */
const COATS: Record<Land, readonly [coat: string, horn: string, muzzle: string]> = {
  meadow: ['#5b3a28', '#f1e3c6', '#e9d9bd'],
  forest: ['#b57945', '#f1e3c6', '#3a2a22'],
  marsh: ['#6d4b34', '#e8d5ae', '#93705a'],
  mountain: ['#b9a488', '#6a5444', '#f0e6d4'],
  volcano: ['#5f8f5a', '#e2632f', '#e3d3a4'],
  coast: ['#e06a3c', '#ec8150', '#f6d3b0'],
};
/** La tête peinte des premiers âges. */
const carved = (b: Builder, land: Land, s: number, gloss: 0 | 1 = 0): void => {
  const [coat, horn, muzzle] = COATS[land];
  b.size(s, s, s, () => HEADS[land](b, { coat: () => b.use(coat, { vary: 0.03, snow: 0.4, glow: gloss }), horn: () => b.use(horn, { vary: 0.03, snow: 0.3, glow: gloss }), muzzle: () => b.use(muzzle, { vary: 0.02, snow: 0.2, glow: gloss }) }));
};
/** La même, fondue : un métal pour le poil, un autre pour les cornes ; le jeu y fait courir la lumière. */
const cast = (b: Builder, land: Land, s: number, coat: string, horn: string, muzzle = horn): void =>
  void b.size(s, s, s, () => HEADS[land](b, { coat: () => metal(b, coat), horn: () => metal(b, horn), muzzle: () => metal(b, muzzle) }));

// ------------------------------------------------- 1 : l'enclos de pierre

/** Le portail : deux montants, une traverse, la tête au milieu. `x` : l'écart, `z` : sa place. */
const GATE = 0.785;
/** Le tapis de sol du portail, usé par les sabots. */
const doorstep = (b: Builder, spots: readonly (readonly [number, number, number])[], colors: readonly string[]): void => slabs(b, spots, colors, 0.016);

/** Prairie : des claies d'osier, des meules, deux cornes d'aurochs plus hautes qu'un homme. */
const corral = (stage: Stage): MeshData => {
  const b = new Builder(8101);
  const fence = ring(0, 0, 0.8);
  ground(b, FORT, stage === 2 ? 9 : 5);
  // L'abri : un pan de chaume bas, ouvert sur la piste, adossé à la clôture.
  const roof = arc(0.47, 0.29, 0.83, 0.53, 0.648, 0.352);
  const feet = [0.37, 0.435, 0.5, 0.565, 0.63];
  if (stage === 0) {
    pegs(b, fence, 15, 0.065);
    for (const u of feet) for (const r of [0.52, 0.79]) { const [x, , z] = on(u, r); rock(b, x, 0.02, z, 0.045); }
    pile(b, -0.34, 0.2, 0.4, 9, 1.35);
    for (let k = 0; k < 5; k++) pole(b, [0.18 + k * 0.045, 0.04, 0.34 + k * 0.02], [0.42 + k * 0.045, 0.045, -0.02 + k * 0.02], 0.017, WOOD_PALE, { around: 5, both: true });
    for (const [x, z, a] of [[-0.02, -0.38, 0.5], [0.1, -0.42, 1.1], [-0.16, -0.44, 2]]) sheaf(b, x, 0.05, z, 1.1, a, true);
    heap(b, 0.42, 0.34, 0.1, 7, 0.04, ['#b3aca0', '#a19a8e']);
    return b.build();
  }
  for (const u of feet) { pole(b, on(u, 0.52, -0.25), on(u, 0.51, 0.32), 0.022, WOOD_DARK); pole(b, on(u, 0.8, -0.25), on(u, 0.8, 0.5), 0.022, WOOD_DARK); }
  for (const s of [-1, 1]) pole(b, [s * 0.225, -0.3, GATE], [s * 0.215, 0.56, GATE - 0.01], 0.036, WOOD_DARK, { around: 7 });
  pole(b, [-0.3, 0.5, GATE], [0.3, 0.505, GATE], 0.026, WOOD, { both: true });
  if (stage === 1) {
    wattle(b, fence, 0.62, 0.8, 0.22, 7, 4);
    for (let k = 0; k <= 10; k++) { const [x, z] = fence(lerp(0.07, 0.6, k / 10)); pole(b, [x, -0.12, z], [x, 0.24 + b.random() * 0.05, z], 0.015, WOOD_DARK, { around: 5 }); }
    for (let k = 0; k < 9; k++) pole(b, roof((k + 0.5) / 9, -0.02), roof((k + 0.5) / 9, 1.03), 0.013, k % 2 ? WOOD : WOOD_PALE, { around: 5, both: true });
    cover(b, roof, { rows: 2, from: 0, to: 0.5, u0: 0.5, u1: 1, width: 0.12 });
    scaffold(b, -0.06, -0.24, 0.05, 0.4, 0.3);
    ladder(b, [0.32, 0, 0.62], [0.24, 0.5, 0.74]);
    pile(b, 0.36, 0.3, 0.6, 7, 1.2);
    sheaf(b, -0.34, 0.05, 0.3, 1.1, 0.8, true);
    pennon(b, [0.225, 0.5, GATE], 0.3, 0.012, 0.24);
    return b.build();
  }
  pen(b, '#d8b57f', () => b.use('#a98654', { vary: 0.03, snow: 0.8 }));
  wattle(b, fence, 0.058, 0.942, 0.21, 27, 4);
  for (const [u, w] of [[0.115, 0.15], [0.2, 0.13], [0.8, 0.13], [0.885, 0.15]]) rug(b, u, 0.8, 0.235, w, 0.15);
  cover(b, roof, { rows: 4, width: 0.115 });
  sash(b, roof, 0.56, 0.86, 13, 0.085, 0.14);
  // Le foin : trois meules, et la haie de bottes qui borde l'abri.
  rick(b, -0.63, -0.2, 0.135, 0.42);
  rick(b, 0.62, -0.24, 0.15, 0.5);
  rick(b, 0.66, 0.02, 0.1, 0.27);
  for (const [u, y, a] of [[0.4, 0.05, 1.1], [0.47, 0.05, 1.6], [0.54, 0.05, 1.4], [0.6, 0.05, 2]]) { const [x, , z] = on(u, 0.6); sheaf(b, x, y, z, 1.25, a, true); }
  // Le portail à cornes.
  for (const s of [-1, 1]) {
    b.use('#efdfc0', { vary: 0.03, snow: 0.3 }).tube([[s * 0.22, 0.5, GATE], [s * 0.3, 0.53, GATE], [s * 0.385, 0.62, GATE - 0.01], [s * 0.405, 0.75, GATE - 0.02], [s * 0.34, 0.9, GATE - 0.02]], [0.058, 0.054, 0.043, 0.027, 0.004], 8);
    b.use(WHITE, { tint: 1, vary: 0 }).tube([[s * 0.268, 0.518, GATE], [s * 0.318, 0.542, GATE]], [0.062, 0.057], 8);
    b.use(ROPE, { vary: 0.04 }).move(s * 0.217, 0.44, GATE - 0.006, () => b.lathe([[0.038, 0], [0.047, 0.012], [0.047, 0.04], [0.038, 0.052]], 7));
    b.move(s * 0.217, 0.36, GATE + 0.042, () => hanging(b, 0.11, 0.2));
  }
  b.move(0, 0.53, GATE + 0.04, () => carved(b, 'meadow', 0.9));
  // La claie du portail, ouverte ; l'auge, la mangeoire de foin, une jarre.
  b.move(-0.215, 0, GATE + 0.02, () => b.turn(-2.35, () => { for (const x of [0.03, 0.24]) pole(b, [x, -0.02, 0], [x, 0.24, 0], 0.013, WOOD_DARK, { around: 5 }); for (const y of [0.06, 0.125, 0.19]) pole(b, [0, y, 0], [0.28, y + 0.01, 0], 0.012, WOOD_PALE, { around: 5, both: true }); }));
  trough(b, -0.53, 0.13, 1.35, 0.27, () => b.use(WOOD, { vary: 0.05, snow: 0.3 }), water(b), 0.02);
  trough(b, 0.52, 0.3, -1.2, 0.25, () => b.use(WOOD_DARK, { vary: 0.05, snow: 0.3 }), () => b.use('#efcf7c', { vary: 0.06, snow: 0.6 }), 0.02);
  jar(b, 0.4, 0.62, 0.95);
  basket(b, -0.45, 0.55, 0.9, '#d8344a');
  pennon(b, [on(0.44, 0.8)[0], 0.4, on(0.44, 0.8)[2]], 0.62, 0.016, 0.38);
  doorstep(b, [[0.02, 0.8, 0.075], [-0.07, 0.68, 0.065], [0.08, 0.63, 0.06]], ['#c2b9a8', '#b3aa9a']);
  return b.build();
};

/** Forêt : des troncs couchés, un géant tombé que l'on a gardé pour toit, deux ramures croisées au-dessus de l'entrée. */
const LOGS = ['#8d6540', '#7c5636', '#9f744a'] as const;
const CUT = '#e2b981';
const MOSS = ['#5f7236', '#6d8a3a', '#809c43'] as const;
/** Un rondin couché, ses deux bouts frais. */
function log(b: Builder, from: Vec3, to: Vec3, r: number, color: string = pick(b, LOGS), n = 6, cut: string = CUT): void {
  b.use(color, { vary: 0.09, snow: 0.6 }).tube([from, to], [r * 1.04, r * 0.96], n);
  for (const [end, start] of [[to, from], [from, to]] as const) upright(b, end, [end[0] * 2 - start[0], end[1] * 2 - start[1], end[2] * 2 - start[2]], () => void b.use(cut, { vary: 0.05, snow: 0.3 }).lathe([[r, -0.001], [0, r * 0.08]], n));
}
const moss = (b: Builder, x: number, y: number, z: number, r: number): void => void b.use(pick(b, MOSS), { vary: 0.06, snow: 1 }).move(x, y, z, () => b.lathe([[r, -0.012], [r * 0.8, r * 0.26], [0, r * 0.4]], 7, { rough: 0.14 }));
/** Le tronc couché : cannelé, creux au bout, la mousse sur le dos. */
function fallen(b: Builder, from: Vec3, to: Vec3, r0: number, r1: number): void {
  const d = unit(sub(to, from));
  const side = unit(cross([0, 1, 0], d));
  const up = cross(d, side);
  const n = 12;
  const at = (f: number, k: number, q = 1): Vec3 => { const a = (k / n) * TAU; const p = along(from, to, f); const r = lerp(r0, r1, f) * (k % 2 ? 1.07 : 0.94) * q; return [0, 1, 2].map((i) => p[i] + (side[i] * Math.cos(a) + up[i] * Math.sin(a)) * r) as unknown as Vec3; };
  for (let j = 0; j < 4; j++) for (let k = 0; k < n; k++) {
    const top = Math.sin(((k + 0.5) / n) * TAU);
    b.use(top > 0.55 ? pick(b, MOSS) : k % 2 ? '#76543a' : '#634631', { vary: 0.07, snow: top > 0 ? 1 : 0.2 }).face([at(j / 4, k), at(j / 4, k + 1), at((j + 1) / 4, k + 1), at((j + 1) / 4, k)]);
  }
  for (const [f, s] of [[0, -1], [1, 1]] as const) for (let k = 0; k < n; k++) {
    const quad = [at(f, k), at(f, k + 1), at(f, k + 1, 0.62), at(f, k, 0.62)];
    b.use(CUT, { vary: 0.06, snow: 0.2 }).face(s > 0 ? quad : quad.reverse());
    const hole = [at(f, k, 0.62), at(f, k + 1, 0.62), at(f, 0, 0)];
    b.use('#2e2019', { vary: 0, snow: 0 }).face(s > 0 ? hole : hole.reverse());
  }
}
const glen = (stage: Stage): MeshData => {
  const b = new Builder(8201);
  ground(b, FORT, 3, '#8d6b44');
  const n = 13;
  // Une barrière en zigzag : chaque travée croise la suivante, sans un clou.
  const joint = (k: number, y: number): Vec3 => on(lerp(0.075, 0.925, k / n), k % 2 ? 0.86 : 0.74, y);
  const rail = (k: number, rows: number): void => {
    for (let r = 0; r < rows; r++) { const [p, q] = [joint(k, 0.045 + r * 0.078 + (k % 2) * 0.03), joint(k + 1, 0.045 + r * 0.078 + (k % 2) * 0.03)]; log(b, along(p, q, -0.1), along(p, q, 1.1), 0.036 - r * 0.003); }
  };
  const [tail, head]: Vec3[] = [[-0.66, 0.31, -0.42], [0.6, 0.35, -0.5]];
  const roof = pan([-0.46, 0.12, -0.27], [0.42, 0.13, -0.33], [0.42, 0.46, -0.5], [-0.46, 0.44, -0.46], 0.01);
  if (stage === 0) {
    pegs(b, ring(0, 0, 0.8), 14, 0.07);
    for (const k of [4, 5, 7]) rail(k, 1);
    pile(b, -0.3, 0.22, 0.4, 10, 1.5);
    pile(b, 0.42, 0.24, 1.2, 7, 1.3);
    for (const [x, z] of [[-0.5, -0.4], [0.02, -0.46], [0.48, -0.48]]) rock(b, x, 0.03, z, 0.07, '#a39d90');
    for (const u of [0.2, 0.7]) { const [x, , z] = on(u, 0.7); fern(b, x, z, 1); }
    return b.build();
  }
  fallen(b, tail, head, 0.19, 0.145);
  for (const [x, z, q] of [[-0.52, -0.43, 0.13], [0.5, -0.49, 0.2]]) for (const s of [-1, 1]) log(b, [x, -0.1, z + s * 0.1], [x + 0.02, q + 0.08, z - s * 0.04], 0.038);
  for (const s of [-1, 1]) { pole(b, [s * 0.235, -0.3, GATE], [s * 0.225, 0.5, GATE - 0.01], 0.044, '#76543a', { around: 7 }); pole(b, [s * 0.227, 0.36, GATE], [s * 0.31, 0.58, GATE + 0.01], 0.026, '#8d6846', { around: 6 }); }
  log(b, [-0.33, 0.5, GATE], [0.33, 0.505, GATE], 0.03);
  if (stage === 1) {
    for (let k = 3; k < 10; k++) rail(k, k < 7 ? 3 : 1);
    for (let k = 0; k < 7; k++) pole(b, roof((k + 0.5) / 7, -0.05), roof((k + 0.5) / 7, 1), 0.017, k % 2 ? '#8d6846' : WOOD_PALE, { around: 5, tip: 'none' });
    cover(b, roof, { rows: 2, u0: 0, u1: 0.45, plank: true, width: 0.13, low: '#6b4a33', high: '#8d6846' });
    ladder(b, [0.34, 0, 0.6], [0.24, 0.5, 0.74]);
    pile(b, -0.36, 0.28, 0.3, 8, 1.3);
    pile(b, 0.4, 0.22, 1.1, 5, 1.2);
    pennon(b, [0.225, 0.48, GATE], 0.32, 0.012, 0.24);
    return b.build();
  }
  pen(b, '#b08a5a', () => b.use('#6f5a35', { vary: 0.04, snow: 0.9 }));
  for (let k = 0; k < n; k++) rail(k, 3);
  for (let k = 1; k < n; k++) { const [x, , z] = joint(k, 0); for (const s of [-1, 1]) pole(b, [x + s * 0.03, -0.1, z + s * 0.02], [x - s * 0.035, 0.33, z - s * 0.02], 0.014, '#6b4a33', { around: 4, tip: 'none' }); }
  // L'abri : des écorces appuyées au géant, la mousse, les champignons, le tapis du joueur jeté dessus.
  cover(b, roof, { rows: 3, plank: true, width: 0.13, thick: 0.03, low: '#6b4a33', high: '#9a7148' });
  for (const x of [-0.3, 0.24]) cloth(b, (u, v) => { const p = over(roof, 0.5 + (x + (u - 0.5) * 0.2) / 0.88, 0.05 + v * 1.0, 0.055); return [p[0], p[1] + (v > 0.85 ? 0.06 : 0), p[2] - (v > 0.85 ? 0.05 : 0)]; }, 1, 6, (_, j) => (j === 1 || j === 4 ? cream(b, 0) : team(b, 0)));
  for (const [f, r] of [[0.12, 0.09], [0.45, 0.075], [0.78, 0.085]]) { const p = along(tail, head, f); moss(b, p[0], p[1] + lerp(0.19, 0.145, f) * 0.96, p[2], r); }
  for (const [x, y, z, s] of [[-0.55, 0.36, -0.24, 1.1], [-0.5, 0.29, -0.23, 0.8], [0.52, 0.4, -0.34, 0.9]]) b.use('#e6a54e', { vary: 0.06, snow: 0.9 }).move(x, y, z, () => b.lathe([[0.02 * s, -0.016], [0.05 * s, 0], [0.04 * s, 0.015], [0, 0.02]], 8));
  // Un chêne au fond, une souche, des fougères.
  tree(b, -0.42, -0.66, 0.62, 0.27, 18);
  pine(b, 0.62, -0.56, 0.86, 0.19, 4);
  for (const [u, r, s] of [[0.11, 0.71, 1.1], [0.23, 0.68, 0.9], [0.31, 0.72, 1.1], [0.71, 0.69, 1.1], [0.84, 0.7, 1]]) { const [x, , z] = on(u, r); fern(b, x, z, s); }
  for (const [x, z, s] of [[-0.55, 0.42, 1.5], [-0.51, 0.47, 1], [0.6, -0.02, 1.3], [0.42, 0.63, 1.2]]) mushroom(b, x, 0.012, z, s);
  // Le portail : deux grandes ramures qui se croisent, la tête du cerf, les bannières.
  for (const s of [-1, 1]) {
    const beam: Vec3[] = [[s * 0.23, 0.5, GATE], [s * 0.31, 0.64, GATE], [s * 0.29, 0.82, GATE + 0.01], [s * 0.17, 0.96, GATE + 0.02], [s * 0.04, 1.0, GATE + 0.03]];
    bones(b, beam, [0.034, 0.03, 0.025, 0.017, 0.005], 7);
    for (const [k, x, y, z] of [[1, 0.42, 0.72, 0.03], [2, 0.41, 0.93, 0.0], [2, 0.3, 0.98, -0.05], [3, 0.19, 1.08, 0.02], [1, 0.3, 0.7, 0.1]]) bones(b, [beam[k], [s * x, y, GATE + z]], [0.021, 0.005], 5);
    b.use(ROPE, { vary: 0.04 }).move(s * 0.227, 0.45, GATE - 0.004, () => b.lathe([[0.044, 0], [0.054, 0.012], [0.054, 0.05], [0.044, 0.062]], 7));
    b.move(s * 0.23, 0.4, GATE + 0.05, () => hanging(b, 0.11, 0.2));
  }
  b.move(0, 0.55, GATE + 0.035, () => carved(b, 'forest', 0.85));
  trough(b, -0.52, 0.16, 1.3, 0.27, () => b.use('#76543a', { vary: 0.05, snow: 0.3 }), water(b, '#5fa6a0'), 0.02);
  basket(b, 0.51, 0.34, 1, '#9db552');
  basket(b, 0.56, 0.22, 0.8, '#c98c3f');
  pennon(b, [0.34, 0.45, -0.52], 0.58, 0.016, 0.36);
  return b.build();
};

/** Marais : la piste est une île de tourbe sèche ; autour, l'eau, une passerelle en anneau, un berceau de roseaux. */
const REED = { low: '#a39a52', high: '#e2d78c' } as const;
const DRY = '#dccb86';
const WET = ['#5d4d3b', '#6b5742', '#4d3f31'] as const;
const DECK = ['#93805f', '#7f6c50', '#a18d69'] as const;
/** Une nappe d'eau et sa rive ; `y` : son niveau. */
function mere(b: Builder, deep: string, pale: string, bank: string, y = 0.03): void {
  floor(b, FORT, [[0, y, deep, { glow: 1, snow: 0 }], [0.62, y, deep, { glow: 1, snow: 0 }], [0.915, y, pale, { glow: 1, snow: 0 }], [0.93, 0.05, bank], [1, -0.03, mix(bank, '#7d7a40', 0.5)], [0.985, -0.3, '#4b4032']]);
  for (let k = 0; k < 8; k++) { const [u, l] = [(k + b.random() * 0.6) / 8, 0.04 + b.random() * 0.05]; b.use('#cfe4d0', { glow: 1, vary: 0.04, snow: 0 }); around(b, u, 0.8 - b.random() * 0.1, y + 0.003, () => b.face([[-l, 0, 0], [0, 0, 0.006], [l, 0, 0], [0, 0, -0.006]])); }
}
/** Un plancher en couronne, planche par planche. */
function ringway(b: Builder, r0: number, r1: number, y: number, n: number, tones: readonly string[], u0 = 0, u1 = 1, skin: Skin = {}): void {
  for (let k = 0; k < n; k++) {
    const [p, q, j, h] = [lerp(u0, u1, (k + 0.05) / n), lerp(u0, u1, (k + 0.95) / n), (b.random() - 0.5) * 0.02, y + b.random() * 0.005];
    const c = [on(p, r1 + j, h), on(q, r1 + j, h), on(q, r0 + j, h), on(p, r0 + j, h)];
    const low = c.map(([x, , z]): Vec3 => [x, h - 0.03, z]);
    b.use(tones[(k * 2) % tones.length], { vary: 0.07, snow: 0.9, ...skin }).face(c);
    for (let e = 0; e < 4; e++) b.face([low[e], low[(e + 1) % 4], c[(e + 1) % 4], c[e]], 0.85);
  }
}
/** Une passerelle droite ou bossue entre deux points. */
function gangway(b: Builder, from: Vec3, to: Vec3, w: number, tones: readonly string[], rise = 0, n = 6): void {
  const dir = unit(sub(to, from));
  const side = unit(cross([0, 1, 0], dir));
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] + Math.sin(f * Math.PI) * rise, p[2]]; };
  for (const s of [-1, 1]) b.use(tones[1], { vary: 0.05, snow: 0.3 }).tube(seq(4, (f): Vec3 => { const p = at(f); return [p[0] + side[0] * s * w * 0.42, p[1] - 0.028, p[2] + side[2] * s * w * 0.42]; }), 0.018, 4);
  for (let k = 0; k < n; k++) { b.use(tones[(k * 2) % tones.length], { vary: 0.08, snow: 0.9 }); bar(b, at((k + 0.06) / n), at((k + 0.94) / n), w * (0.96 + b.random() * 0.08), 0.02, side); }
}
/** Une gerbe de roseaux serrée le long d'un chemin, ses liens. */
function bundle(b: Builder, path: readonly Vec3[], r: number | readonly number[], ties: readonly number[] = [], color = DRY, tie: Paint = () => b.use(ROPE, { vary: 0.03 })): void {
  b.use(color, { vary: 0.05, snow: 0.6 }).tube(path, r, 7);
  for (const f of ties) { const k = Math.min(path.length - 2, Math.floor(f * (path.length - 1))); const p = along(path[k], path[k + 1], f * (path.length - 1) - k); const q = typeof r === 'number' ? r : lerp(r[k], r[k + 1], f * (path.length - 1) - k); const d = unit(sub(path[k + 1], path[k])); tie(); b.tube([-0.013, 0.013].map((e): Vec3 => [p[0] + d[0] * e, p[1] + d[1] * e, p[2] + d[2] * e]), q * 1.16, 7); }
}
const fen = (stage: Stage): MeshData => {
  const b = new Builder(8301);
  mere(b, '#38522b', '#5f8338', '#5a4a35');
  // L'île, un peu bombée, tenue par des pieux.
  const isle = (): void => { b.move(0, 0, PADDOCK.z, () => { b.use('#5a4433', { vary: 0.03, snow: 0.5 }).lathe([[0.475, -0.3], [0.47, 0.06], [0.44, 0.085]], 24, { rough: 0.02 }); }); pen(b, '#a88a5c', () => b.use('#7a5c3e', { vary: 0.05, snow: 0.8 }), 0.09); };
  const vault = (inner: boolean): Spot => (u, v) => { const a = v * Math.PI * 0.5; return on(inner ? lerp(0.632, 0.368, u) : lerp(0.368, 0.632, u), 0.665 + (inner ? -0.2 : 0.2) * Math.max(0, Math.cos(a)) ** 0.8, 0.13 + 0.42 * Math.sin(a)); };
  const arch = (u: number, r: number): void => { const pts = seq(8, (f): Vec3 => { const a = f * Math.PI; return on(u, 0.665 - 0.205 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.8, 0.13 + 0.435 * Math.sin(a)); }); bundle(b, [on(u, 0.46, 0.02), ...pts, on(u, 0.87, 0.02)], r, [0.3, 0.5, 0.7]); };
  const stake = (u: number, r: number, h: number, t = 0.026): void => pole(b, on(u, r, -0.3), on(u, r, h), t, pick(b, WET), { around: 6 });
  if (stage === 0) {
    isle();
    for (let k = 0; k < 16; k++) stake(lerp(0.06, 0.94, k / 15), 0.8, 0.16 + b.random() * 0.12);
    pegs(b, (u) => { const [x, , z] = on(0.36 + u * 0.28, 0.6); return [x, z]; }, 6, 0);
    pile(b, -0.18, 0.2, 0.4, 9, 1.35);
    for (const [x, z, a] of [[0.14, 0.18, 0.4], [0.2, 0.32, 0.7], [0.05, 0.0, 2]]) bundle(b, [[x - Math.cos(a) * 0.2, 0.13, z + Math.sin(a) * 0.2], [x + Math.cos(a) * 0.2, 0.13, z - Math.sin(a) * 0.2]], 0.04, [0.25, 0.75]);
    for (const [u, s] of [[0.2, 1], [0.8, 1], [0.44, 0.9]]) { const [x, , z] = on(u, 0.82); rush(b, x, z, s, 1); }
    return b.build();
  }
  isle();
  for (const s of [-1, 1]) bundle(b, [[s * 0.235, -0.3, GATE], [s * 0.23, 0.3, GATE], [s * 0.225, 0.62, GATE], [s * 0.225, 0.72, GATE]], [0.05, 0.046, 0.04, 0.058], [0.3, 0.6]);
  pole(b, [-0.3, 0.53, GATE], [0.3, 0.535, GATE], 0.024, WET[0], { both: true });
  gangway(b, [0, 0.1, 0.55], [0, 0.03, 0.89], 0.3, DECK);
  if (stage === 1) {
    for (let k = 0; k < 12; k++) stake(lerp(0.07, 0.93, k / 11), 0.79, 0.24);
    ringway(b, 0.6, 0.78, 0.125, 8, DECK, 0.34, 0.51);
    ringway(b, 0.6, 0.78, 0.125, 4, DECK, 0.7, 0.78);
    for (const u of [0.38, 0.5, 0.62]) arch(u, 0.026);
    cover(b, vault(false), { rows: 2, from: 0, to: 0.5, u0: 0, u1: 0.5, width: 0.12, ...REED });
    cover(b, vault(true), { rows: 2, from: 0.5, to: 1, u0: 0.5, u1: 1, width: 0.12, ...REED });
    ladder(b, [0.1, 0.1, -0.22], [0.1, 0.55, -0.5]);
    pile(b, -0.18, 0.18, 0.4, 3, 1.2);
    pennon(b, [0.225, 0.68, GATE], 0.28, 0.012, 0.24);
    return b.build();
  }
  // La passerelle en anneau sur ses pieux, sa lisse de roseaux, l'échancrure du bassin à gauche.
  ringway(b, 0.6, 0.79, 0.125, 27, DECK, 0.075, 0.66);
  ringway(b, 0.6, 0.79, 0.125, 7, DECK, 0.8, 0.925);
  for (const [u0, u1] of [[0.075, 0.365], [0.8, 0.925]]) {
    const n = Math.round((u1 - u0) / 0.036);
    for (let k = 0; k <= n; k++) stake(lerp(u0, u1, k / n), 0.795, 0.3);
    for (const [y, t] of [[0.2, 0.02], [0.275, 0.026]]) bundle(b, seq(n, (f) => on(lerp(u0, u1, f), 0.795, y)), t);
    for (let k = 0; k <= n; k += 2) stake(lerp(u0, u1, k / n), 0.62, 0.115, 0.03);
  }
  rug(b, 0.14, 0.795, 0.3, 0.14, 0.13, 0.028);
  rug(b, 0.225, 0.795, 0.3, 0.14, 0.13, 0.028);
  rug(b, 0.862, 0.795, 0.3, 0.14, 0.13, 0.028);
  // Le berceau, ses arches de gerbes, le bandeau du joueur sur le faîte.
  cover(b, vault(true), { rows: 3, from: 0.28, to: 1, width: 0.12, ...REED });
  cover(b, vault(false), { rows: 4, width: 0.13, ...REED, fringe: false });
  for (const u of [0.372, 0.456, 0.544, 0.628]) arch(u, 0.034);
  for (const inner of [true, false]) for (const c of [0.18, 0.5, 0.82]) cloth(b, (u, v) => over(vault(inner), c + (u - 0.5) * 0.17, 0.34 + v * 0.66, 0.085), 1, 4, (_, j) => (j === 1 ? cream(b, 0) : team(b, 0)));
  bundle(b, seq(8, (f) => on(lerp(0.355, 0.645, f), 0.665, 0.61 + 0.1 * (2 * f - 1) ** 4)), 0.042, [0.15, 0.38, 0.62, 0.85], '#d5c27a');
  // Le bassin : l'eau claire, une passerelle bossue, des nénuphars.
  for (const [u, r, n, c] of [[0.69, 0.68, 4, '#f1a0b6'], [0.74, 0.76, 3, ''], [0.77, 0.64, 3, '#ffffff'], [0.11, 0.55, 2, '']] as const) { const [x, , z] = on(u, r); pads(b, x, 0.03, z, n, c, 1.25); }
  gangway(b, on(0.665, 0.69, 0.125), on(0.8, 0.69, 0.125), 0.13, DECK, 0.07, 9);
  for (const [u, r, s] of [[0.7, 0.84, 1.15], [0.755, 0.85, 1.2], [0.045, 0.84, 0.8], [0.955, 0.84, 0.8], [0.34, 0.86, 1], [0.12, 0.86, 0.8]]) { const [x, , z] = on(u, r); rush(b, x, z, s); }
  // Le portail : deux colonnes de roseaux, la tête de l'élan et ses palettes.
  for (const s of [-1, 1]) { b.use('#e8dfa8', { vary: 0.08, sway: 0.03 }); for (let k = 0; k < 6; k++) b.blade([s * 0.225, 0.71, GATE], [Math.cos(k * 1.05) * 0.6, 1, Math.sin(k * 1.05) * 0.6], 0.15, 0.05, [Math.cos(k * 1.05), 0.6, Math.sin(k * 1.05)]); b.move(s * 0.23, 0.47, GATE + 0.055, () => hanging(b, 0.12, 0.23)); }
  b.move(0, 0.6, GATE + 0.03, () => carved(b, 'marsh', 1.05));
  trough(b, 0.55, 0.34, -1.1, 0.24, () => b.use(WET[1], { vary: 0.05, snow: 0.3 }), () => b.use('#8fae4c', { vary: 0.08, snow: 0.6 }), 0.13, 0.11, 0.07);
  pennon(b, [on(0.62, 0.7)[0], 0.4, on(0.62, 0.7)[2]], 0.66, 0.016, 0.38);
  return b.build();
};

/** Montagne : des pierres levées, un pierrier, des corniches en gradins sous un surplomb de roche. */
const STONES = ['#d6cfc2', '#c6bfb2', '#b3aca1', '#cfc2b0', '#beb7ad'] as const;
const LAUZE = ['#7c7f86', '#8b8f96', '#9aa0a6', '#898685', '#a3a4a4'] as const;
const CLIFF = ['#a7a198', '#979188', '#b6b0a6'] as const;
const LARCH = ['#b87741', '#a76838', '#c98d55'] as const;
const SNOW = '#f7fbfd';
/** Une corniche : un gradin courbe, sa face de pierres vers la piste, sa dalle claire. */
function ledge(b: Builder, r0: number, r1: number, y0: number, y1: number, u0: number, u1: number, tones: readonly string[], cap: string, wide = 0.12): void {
  const n = Math.max(3, Math.round((u1 - u0) * 26));
  b.use(mix(tones[0], '#6d655c', 0.45), { vary: 0.02, snow: 0.4 });
  strip(b, arc(r0, y0 - 0.05, r0, y1, u1, u0), n);
  blocks(b, arc(r0, y0, r0, y1, u1, u0), Math.max(1, Math.round((y1 - y0) / 0.07)), wide, () => b.use(pick(b, tones), { vary: 0.07, snow: 0.5 }), { depth: 0.014, share: 0.85 });
  b.use(cap, { vary: 0.05, snow: 1 });
  strip(b, arc(r1, y1, r0 - 0.014, y1, u0, u1), n);
  strip(b, arc(r0 - 0.014, y1 - 0.02, r0 - 0.014, y1, u1, u0), n);
  for (const [u, s] of [[u0, 1], [u1, -1]] as const) { const end = [on(u, r0, y0 - 0.05), on(u, r1, y0 - 0.05), on(u, r1, y1), on(u, r0, y1)]; b.use(tones[1], { vary: 0.05, snow: 0.4 }).face(s > 0 ? end : end.reverse()); }
}
/** Une plaque de neige qui ne fond pas. */
const drift = (b: Builder, x: number, y: number, z: number, r: number, h = 0.03): void => void b.use(SNOW, { vary: 0.01, snow: 1 }).move(x, y, z, () => b.lathe([[r, -0.012], [r * 0.85, h * 0.6], [r * 0.4, h], [0, h * 1.08]], 8, { rough: 0.12 }));
/** Un éboulis : des blocs qui diminuent en descendant. */
function scree(b: Builder, u: number, r0: number, r1: number, y0: number, n: number, tones: readonly string[], spread = 0.05): void {
  for (let k = 0; k < n; k++) { const f = (k + 0.5) / n; const [x, y, z] = on(u + (b.random() - 0.5) * spread * (0.6 + f), lerp(r0, r1, f), lerp(y0, 0.03, f ** 0.7)); rock(b, x, y, z, lerp(0.075, 0.026, f) * (0.8 + b.random() * 0.4), pick(b, tones)); }
}
const crags = (stage: Stage): MeshData => {
  const b = new Builder(8401);
  ground(b, FORT, stage === 2 ? 7 : 4, '#a99d88');
  const wall = ring(0, 0, 0.8);
  const back = (): void => {
    crag(b, -0.5, -0.5, 0.31, 0.86, CLIFF, { steps: 4, slim: 0.62 });
    crag(b, 0.2, -0.66, 0.25, 0.7, CLIFF, { steps: 3, slim: 0.5 });
    crag(b, 0.58, -0.42, 0.24, 0.52, CLIFF, { steps: 3, slim: 0.5 });
  };
  const menhir = (x: number, z: number, h: number, r: number): void => prism(b, x, z, h, r, pick(b, STONES), '#eee8dc', { sides: 6, slim: 0.1, lean: 0.1 });
  if (stage === 0) {
    pegs(b, wall, 14, 0.065);
    back();
    for (const u of [0.18, 0.25, 0.75]) { const [x, , z] = on(u, 0.8); menhir(x, z, 0.22 + b.random() * 0.08, 0.055); }
    heap(b, 0.36, 0.28, 0.15, 13, 0.05, STONES);
    pile(b, -0.32, 0.26, 0.4, 7, 1.25);
    for (let k = 0; k < 3; k++) log(b, [-0.12 + k * 0.09, 0.05, -0.2], [-0.12 + k * 0.09, 0.05, 0.12], 0.034, WOOD);
    return b.build();
  }
  back();
  ledge(b, 0.5, 0.88, 0.02, 0.15, 0.34, 0.72, STONES, '#d9d2c4');
  for (const s of [-1, 1]) prism(b, s * 0.235, GATE - 0.005, 0.58, 0.075, STONES[s > 0 ? 0 : 3], '#eee8dc', { sides: 6, lean: 0.03, slim: 0.12 });
  if (stage === 1) {
    drystone(b, wall, 0.62, 0.9, 0.16, 0.052);
    for (const u of [0.1, 0.17, 0.24]) { const [x, , z] = on(u, 0.8); menhir(x, z, 0.32, 0.055); }
    ladder(b, [0.05, 0.0, -0.3], [0.05, 0.46, -0.52]);
    scaffold(b, -0.02, 0.6, 0, 0.5, 0.42);
    heap(b, 0.34, 0.2, 0.13, 10, 0.05, STONES);
    pile(b, -0.32, 0.3, 0.4, 5, 1.2);
    pennon(b, [0.235, 0.55, GATE], 0.3, 0.012, 0.24);
    return b.build();
  }
  pen(b, '#cdbfa6', () => b.use('#9d9484', { vary: 0.05, snow: 0.9 }));
  // Les corniches montent vers la gauche ; le surplomb fait l'abri.
  ledge(b, 0.6, 0.88, 0.15, 0.29, 0.4, 0.69, STONES, '#e2dccf');
  ledge(b, 0.7, 0.9, 0.29, 0.44, 0.52, 0.67, CLIFF, '#d6cfc2');
  const roof = arc(0.475, 0.4, 0.8, 0.55, 0.535, 0.325);
  for (const u of [0.335, 0.4, 0.465, 0.525]) menhir(...((p: Vec3): [number, number] => [p[0], p[2]])(on(u, 0.52)), 0.41, 0.04);
  laid(b, roof, 3, 6, () => b.use(pick(b, LAUZE), { vary: 0.08, snow: 1 }), { thick: 0.045, jag: 0.35, under: '#4d4a4b' });
  cloth(b, (u, v) => { const p = over(roof, 0.16 + u * 0.68, -0.02 + v * 0.3, 0.052); return v < 0.34 ? [p[0], p[1] - 0.13 * (1 - v / 0.34) - (Math.abs((u * 8) % 1 - 0.5) < 0.26 ? 0.02 : 0), p[2] + 0.012] : p; }, 8, 3, (i) => striped(b)(i));
  // Le mur de pierre sèche et les pierres levées.
  drystone(b, wall, 0.73, 0.945, 0.15, 0.06);
  drystone(b, wall, 0.055, 0.3, 0.15, 0.06);
  for (const [u, h] of [[0.09, 0.34], [0.155, 0.42], [0.225, 0.38], [0.29, 0.48], [0.745, 0.5], [0.81, 0.4], [0.87, 0.44], [0.925, 0.33]]) { const [x, , z] = on(u, 0.81); menhir(x, z, h, 0.062); }
  for (const [u, w] of [[0.122, 0.13], [0.19, 0.13], [0.84, 0.13]]) rug(b, u, 0.8, 0.2, w, 0.13, 0.045);
  scree(b, 0.31, 0.78, 0.5, 0.4, 16, [...STONES, ...CLIFF], 0.06);
  scree(b, 0.7, 0.8, 0.47, 0.36, 10, STONES, 0.05);
  pine(b, 0.42, -0.52, 0.52, 0.12, 3, '#2f6446', '#6cb277', 0.36);
  for (const [x, y, z, r] of [[-0.2, 0.44, -0.72, 0.1], [0.44, 0.02, 0.6, 0.075], [-0.66, 0.02, 0.36, 0.08], [0.08, 0.56, -0.62, 0.09]]) drift(b, x, y, z, r);
  // Le portail : le linteau couché sur deux pierres, les cornes annelées du bouquetin.
  b.use(STONES[1], { vary: 0.05, snow: 0.9 }).move(0, 0.565, GATE - 0.005, () => b.roll(0.02, () => b.box(0.68, 0.085, 0.13, { bevel: 0.022 })));
  b.move(0, 0.71, GATE + 0.03, () => carved(b, 'mountain', 1.15));
  for (const s of [-1, 1]) {
    b.move(s * 0.235, 0.47, GATE + 0.085, () => hanging(b, 0.11, 0.21));
    b.move(s * 0.27, 0.64, GATE - 0.01, () => b.use('#6a5444', { vary: 0.05, snow: 0.3 }).tube(seq(8, (f): Vec3 => { const a = f * 2.5; return [s * (0.02 + 0.13 * f), Math.sin(a) * 0.24, 0.02 - (1 - Math.cos(a)) * 0.1]; }), seq(8, (f, k) => 0.042 * (1 - f * 0.88) * (k % 2 ? 0.84 : 1.14)), 6));
  }
  trough(b, -0.53, 0.18, 1.3, 0.26, () => b.use(STONES[2], { vary: 0.05, snow: 0.6 }), water(b, ICE), 0.02);
  trough(b, 0.52, 0.32, -1.15, 0.22, () => b.use(WOOD, { vary: 0.05, snow: 0.3 }), () => b.use('#d8c06c', { vary: 0.07, snow: 0.6 }), 0.02);
  for (const [u, r] of [[0.13, 0.63], [0.9, 0.64], [0.78, 0.6]]) tuft(b, on(u, r, 0.02), 1.3);
  pennon(b, [-0.5, 0.82, -0.52], 0.46, 0.015, 0.34);
  return b.build();
};
const ICE = '#a6dcf0';

/** Volcan : la cendre tiède où l'on couve, des orgues de basalte, une cage de côtes blanchies. */
const BASALT = ['#746a70', '#655c63', '#82777c', '#6d6369'] as const;
const EDGE = '#c0b3ae';
const SCORIA = ['#a4553d', '#8c4836', '#b8694f'] as const;
const OBSIDIAN = ['#2a2333', '#1a1620', '#372e43'] as const;
const LAVA = '#ff5f16';
const MOLTEN = '#ffbf4a';
const PUMICE = '#d6c8b8';
const REDEARTH = '#a85c42';
const ASHES = '#5d5051';
/** La terre du volcan : la cendre au bord, le rouge au milieu. */
const cinders = (b: Builder, red = REDEARTH, ash = ASHES): void => floor(b, FORT, [[0, 0.034, red], [0.55, 0.033, mix(red, '#d08a68', 0.22)], [0.8, 0.028, red], [0.93, 0.02, mix(ash, red, 0.35)], [1, -0.03, ash], [0.985, -0.3, '#463a3c']]);
/** Une faille : la lave entre deux lèvres sombres. */
function crack(b: Builder, path: readonly Flat[], w: number, y = 0.046, lips: Paint = () => b.use('#33272b', { vary: 0.05 }), rocks = true): void {
  const dir = path.map((_, k): Flat => { const [p, q] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]]; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
  const band = (half: number, up: number): void => { for (let k = 1; k < path.length; k++) { const at = (i: number, s: number): Vec3 => { const f = i === 0 || i === path.length - 1 ? 0.25 : 1; return [path[i][0] + dir[i][0] * s * half * f, up, path[i][1] + dir[i][1] * s * half * f]; }; b.face([at(k - 1, 1), at(k - 1, -1), at(k, -1), at(k, 1)]); } };
  lips();
  band(w / 2 + 0.022, y - 0.005);
  b.use(LAVA, { glow: 2, vary: 0.02 });
  band(w / 2, y);
  b.use(MOLTEN, { glow: 2, vary: 0.02 });
  band(w * 0.2, y + 0.003);
  if (rocks) path.forEach((p, k) => { for (const s of [-1, 1]) rock(b, p[0] + dir[k][0] * s * (w / 2 + 0.024), y - 0.012, p[1] + dir[k][1] * s * (w / 2 + 0.024), 0.02 + b.random() * 0.014, k % 3 === 1 ? pick(b, SCORIA) : pick(b, BASALT)); });
}
const puff = (b: Builder, x: number, y: number, z: number, s = 1): void => { for (const [dx, dy, dz, r] of [[0, 0, 0, 0.03], [0.026, 0.045, 0.01, 0.04], [-0.01, 0.1, -0.012, 0.03]]) b.use('#fbf6ef', { vary: 0.01, sway: 0.02 }).move(x + dx * s, y + dy * s, z + dz * s, () => b.ball(r * s, r * s * 0.86, r * s, { detail: 1 })); };
const organ = (b: Builder, u: number, r: number, h: number, t = 0.045): void => { const [x, , z] = on(u, r); prism(b, x, z, h, t, pick(b, BASALT), mix(pick(b, BASALT), EDGE, 0.55), { sides: 5 + Math.floor(b.random() * 3), slim: 0.02, lean: 0.04 }); };
/** Une vasque de braises : la nuit, elle éclaire l'entrée. */
function brazier(b: Builder, x: number, y: number, z: number, r: number, bowl: Paint = () => b.use(OBSIDIAN[2], { vary: 0.05, snow: 0.3 })): void {
  b.move(x, y, z, () => {
    bowl();
    b.lathe([[r * 0.3, -r], [r * 0.9, -r * 0.2], [r, 0.01], [r * 0.82, 0.01], [r * 0.7, -r * 0.2]], 8);
    lit(b, LAVA);
    b.lathe([[r * 0.74, -r * 0.16], [r * 0.4, r * 0.12], [0, r * 0.2]], 7, { rough: 0.2 });
    lit(b, MOLTEN);
    for (let k = 0; k < 4; k++) b.blade([Math.cos(k * 1.7) * r * 0.3, 0, Math.sin(k * 1.7) * r * 0.3], [Math.cos(k * 1.7) * 0.2, 1, Math.sin(k * 1.7) * 0.2], r * (1.1 + (k % 2) * 0.5), r * 0.55, [Math.sin(k * 1.7), 0, Math.cos(k * 1.7)]);
  });
}
const cinderpit = (stage: Stage): MeshData => {
  const b = new Builder(8501);
  cinders(b);
  const fence = ring(0, 0, 0.8);
  // Les côtes d'un géant : elles tiennent les peaux de l'abri.
  const rib = (u: number, h: number, r = 0.03): void => bones(b, [on(u, 0.86, -0.2), on(u, 0.885, h * 0.45), on(u, 0.8, h * 0.85), on(u, 0.62, h), on(u, 0.47, h * 0.86)], [r * 1.15, r, r * 0.9, r * 0.7, r * 0.2], 6);
  const ribs = [0.36, 0.415, 0.47, 0.53, 0.585, 0.64];
  const hide = (u0: number, u1: number): Spot => (u, v) => { const p = [on(lerp(u1, u0, u), 0.49, 0.47), on(lerp(u1, u0, u), 0.63, 0.545), on(lerp(u1, u0, u), 0.8, 0.47), on(lerp(u1, u0, u), 0.89, 0.24)]; const f = clamp(v, 0, 1) * 3; const k = Math.min(2, Math.floor(f)); const q = along(p[k], p[k + 1], f - k); return [q[0], q[1] - 0.035 * Math.sin(clamp(u, 0, 1) * Math.PI), q[2]]; };
  if (stage === 0) {
    pegs(b, fence, 14, 0.065);
    for (let k = 0; k < 8; k++) organ(b, 0.36 + k * 0.04, 0.8, 0.12 + b.random() * 0.1);
    for (const [x, z, a] of [[-0.34, 0.2, 0.3], [-0.28, 0.3, 0.5], [-0.38, 0.08, 0.15]]) bones(b, [[x - 0.2 * Math.cos(a), 0.05, z + 0.2 * Math.sin(a)], [x, 0.1, z], [x + 0.2 * Math.cos(a), 0.05, z - 0.2 * Math.sin(a)]], [0.03, 0.03, 0.01]);
    heap(b, 0.36, 0.26, 0.15, 12, 0.05, BASALT);
    crack(b, [[0.5, -0.42], [0.58, -0.3], [0.56, -0.14], [0.66, -0.04]], 0.03);
    return b.build();
  }
  ribs.forEach((u, k) => rib(u, k === 0 || k === 5 ? 0.46 : 0.56));
  for (const s of [-1, 1]) { prism(b, s * 0.24, GATE, 0.5, 0.062, BASALT[0], EDGE, { sides: 6, lean: 0.02, slim: 0.02 }); prism(b, s * 0.335, GATE - 0.03, 0.34, 0.055, BASALT[1], EDGE, { sides: 5, lean: 0.03, slim: 0.02 }); }
  if (stage === 1) {
    for (let k = 0; k < 11; k++) organ(b, 0.66 + k * 0.023, 0.8, 0.2 + b.random() * 0.08);
    cloth(b, hide(0.36, 0.47), 4, 3, (i) => b.use(['#65504c', '#785c54'][i % 2], { vary: 0.05, snow: 0.6 }));
    ladder(b, [0.05, 0, -0.32], [0.05, 0.54, -0.6]);
    heap(b, 0.36, 0.24, 0.13, 10, 0.05, BASALT);
    pile(b, -0.32, 0.26, 0.4, 5, 1.2);
    crack(b, [[0.5, -0.42], [0.58, -0.3], [0.56, -0.14], [0.66, -0.04]], 0.03);
    pennon(b, [0.24, 0.48, GATE], 0.3, 0.012, 0.24);
    return b.build();
  }
  pen(b, '#948a88', () => b.use('#6b4a44', { vary: 0.05, snow: 0.6 }));
  // Les orgues : hautes derrière, basses devant, l'une rouge de loin en loin.
  for (let k = 0; k < 34; k++) { const u = lerp(0.075, 0.925, k / 33); const far = Math.min(1, Math.abs(((u + 0.5) % 1) - 0.5) / 0.3); organ(b, u, 0.8 + (k % 2) * 0.035, 0.13 + 0.12 * far + b.random() * 0.06, 0.05); }
  for (let k = 0; k < 5; k++) { const c = lerp(ribs[k], ribs[k + 1], 0.5); cloth(b, hide(ribs[k], ribs[k + 1]), 2, 3, (_, j) => (k % 2 ? b.use(j === 1 ? '#785c54' : '#65504c', { vary: 0.05, snow: 0.6 }) : j === 1 ? team(b, 0) : b.use(j ? '#65504c' : CREAM, { vary: 0.04, snow: 0.6 }))); if (k % 2) around(b, c, 0.63, 0.55, () => b.use(BONE, { vary: 0.03, snow: 0.3 }).ball(0.04, 0.03, 0.05, { detail: 1 })); }
  bones(b, seq(8, (f) => on(lerp(0.345, 0.655, f), 0.635, 0.565 - 0.09 * (2 * f - 1) ** 4)), Array<number>(9).fill(0.024));
  // Le nid : des œufs tachetés dans la cendre chaude ; la faille qui les couve.
  crack(b, [[0.42, -0.4], [0.52, -0.3], [0.52, -0.14], [0.64, -0.02], [0.62, 0.14]], 0.036);
  crack(b, [[-0.6, 0.02], [-0.55, 0.14], [-0.6, 0.27]], 0.024);
  b.move(0.12, 0.03, -0.47, () => { b.use('#4d4245', { vary: 0.05, snow: 0 }).lathe([[0.17, 0], [0.13, 0.05], [0.08, 0.035], [0, 0.03]], 12, { rough: 0.05 }); for (const [x, z, c] of [[-0.04, 0.02, '#f2e3c2'], [0.045, 0.03, '#e8c9a0'], [0.0, -0.045, '#f2e3c2']] as const) { b.use(c, { vary: 0.02, snow: 0 }).move(x, 0.075, z, () => b.ball(0.036, 0.048, 0.036, { detail: 1 })); b.use('#a4553d', { snow: 0 }).move(x + 0.012, 0.09, z + 0.031, () => b.ball(0.01, 0.012, 0.006, { detail: 0 })); } });
  puff(b, 0.6, 0.12, -0.08, 1);
  for (const [u, w] of [[0.115, 0.13], [0.195, 0.13], [0.805, 0.13], [0.885, 0.13]]) rug(b, u, 0.815, 0.235, w, 0.14, 0.055);
  // Le portail : deux défenses, le grand lézard à crête.
  for (const s of [-1, 1]) {
    bones(b, [[s * 0.26, 0.42, GATE + 0.03], [s * 0.36, 0.56, GATE + 0.03], [s * 0.35, 0.78, GATE + 0.02], [s * 0.22, 0.95, GATE + 0.02], [s * 0.07, 1.0, GATE + 0.02]], [0.05, 0.047, 0.037, 0.023, 0.005], 8);
    b.use(WHITE, { tint: 1, vary: 0 }).tube([[s * 0.368, 0.6, GATE + 0.029], [s * 0.366, 0.665, GATE + 0.026]], [0.052, 0.049], 8);
    b.move(s * 0.24, 0.4, GATE + 0.07, () => hanging(b, 0.11, 0.21));
  }
  b.use(OBSIDIAN[2], { vary: 0.1, snow: 0.3 }).move(0, 0.5, GATE, () => b.box(0.6, 0.075, 0.12, { bevel: 0.02 }));
  b.move(0, 0.63, GATE + 0.03, () => carved(b, 'volcano', 1.15));
  trough(b, -0.5, 0.33, 0.95, 0.24, () => b.use(BASALT[1], { vary: 0.05, snow: 0.5 }), water(b, '#6fdccf'), 0.02);
  for (const [x, z] of [[0.52, 0.4], [-0.62, -0.18], [0.36, 0.64]]) rock(b, x, 0.03, z, 0.05, pick(b, SCORIA));
  for (const s of [-1, 1]) brazier(b, s * 0.43, 0.42, GATE - 0.08, 0.075);
  bones(b, [[0.56, 0.05, 0.16], [0.6, 0.1, 0.05], [0.55, 0.05, -0.05]], [0.028, 0.022, 0.026], 6);
  for (const [x, z] of [[-0.68, 0.42], [0.7, 0.3], [0.62, -0.5]]) crag(b, x, z, 0.075, 0.13, SCORIA, { steps: 2, top: '#c97a5c', sides: 6 });
  pennon(b, [on(0.5, 0.64)[0], 0.52, on(0.5, 0.64)[2]], 0.52, 0.016, 0.38);
  return b.build();
};

/** Rivage : un bassin que la marée remplit, des filets entre les pieux, une barque retournée, les pinces du crabe au portail. */
const SAND = '#ecd7a6';
const PEBBLES = ['#a3a5a2', '#c9c5bd', '#8f918f', '#e6e0d5', '#b9a59a'] as const;
const SHELLS = ['#f0c9b4', '#fbeadb', '#e79f86', '#f6d9c4'] as const;
const beach = (b: Builder, tufts = 6, bits = 9): void => {
  floor(b, FORT, [[0, 0.034, SAND], [0.5, 0.031, mix(SAND, '#fff6da', 0.3)], [0.8, 0.025, SAND], [0.93, 0.016, mix(SAND, '#a98a5a', 0.2)], [1, -0.03, mix(SAND, '#8f7348', 0.45)], [0.985, -0.3, '#a98d5e']]);
  for (let k = 0; k < tufts; k++) { const p = on((k + b.random() * 0.7) / tufts, 0.83, 0.01); for (let q = 0; q < 6; q++) { const a = q * 1.05 + b.random(); b.use(q % 2 ? '#a3ab62' : '#cdc682', { vary: 0.09, sway: 0.05, snow: 0.7 }).blade([p[0] + Math.cos(a) * 0.012, p[1], p[2] + Math.sin(a) * 0.012], [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45], 0.1 + b.random() * 0.06, 0.021, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.97, 0.05, 0.015); } }
  for (let k = 0; k < bits; k++) { const [x, y, z] = on((k + 0.3 + b.random() * 0.5) / bits, 0.79 + b.random() * 0.05, 0.022); if (k % 3 === 0) scallop(b, x, y, z, 0.036, b.random() * TAU, SHELLS[k % 4]); else b.use(pick(b, PEBBLES), { vary: 0.05, snow: 0.7 }).move(x, y, z, () => b.ball(0.026, 0.016, 0.021, { detail: 0 })); }
};
const spar = (b: Builder, from: Vec3, to: Vec3, r: number, f = 0.3 + b.random() * 0.5): void => pole(b, from, to, r, salted(f), { around: 6, bend: 0.8 });
/** Le bassin de marée : une couronne d'eau claire entre des galets, de `u0` à `u1`. */
function tidepool(b: Builder, u0: number, u1: number, r0: number, r1: number, y: number, rim: Paint | null, deep = '#3fa3ad', pale = '#8fd8d2'): void {
  const n = Math.round((u1 - u0) * 40);
  const wide = (f: number): number => Math.sin(clamp(f, 0.06, 0.94) * Math.PI) ** 0.5;
  const skin = (w: number): Spot => (u, v) => { const m = (r0 + r1) / 2; const h = ((r1 - r0) / 2) * wide(u) * w; return on(lerp(u0, u1, u), lerp(m + h, m - h, v), y); };
  lit(b, pale, 1);
  strip(b, skin(1), n);
  b.move(0, 0.002, 0, () => { lit(b, deep, 1); strip(b, skin(0.66), n); });
  if (rim) return rim();
  for (let k = 0; k <= n; k++) for (const v of [0, 1]) { const [x, , z] = skin(1.12)(k / n, v); b.use(pick(b, PEBBLES), { vary: 0.05, snow: 0.7 }).move(x, y, z, () => b.ball(0.036, 0.028, 0.032, { detail: 0, flat: true, rough: 0.1 })); }
}
const shore = (stage: Stage): MeshData => {
  const b = new Builder(8601);
  beach(b, stage === 2 ? 6 : 3, stage === 2 ? 10 : 5);
  const h = hull(1.12, 0.56, 0.3, 0.31, 0.1);
  const lodge = (draw: Paint): void => void b.move(0.03, 0, -0.58, () => b.turn(0.05, draw));
  const stake = (u: number, tall: number): void => spar(b, on(u, 0.81, -0.25), on(u + (b.random() - 0.5) * 0.008, 0.81, tall), 0.024);
  const jaw = (s: number): void => bones(b, [[s * 0.25, -0.25, GATE], [s * 0.31, 0.25, GATE], [s * 0.29, 0.58, GATE - 0.01], [s * 0.18, 0.84, GATE - 0.01], [s * 0.015, 0.97, GATE - 0.01]], [0.052, 0.05, 0.042, 0.032, 0.022], 8);
  if (stage === 0) {
    pegs(b, ring(0, 0, 0.8), 14, 0.065);
    for (const u of [0.2, 0.28, 0.72, 0.8]) stake(u, 0.3);
    lodge(() => { for (const x of [-0.36, 0, 0.36]) for (const s of [-1, 1]) rock(b, x, 0.02, s * 0.2, 0.05, PEBBLES[0]); });
    for (let k = 0; k < 7; k++) spar(b, [-0.44 + (k % 4) * 0.055, 0.045 + (k > 3 ? 0.05 : 0), 0.34], [-0.36 + (k % 4) * 0.055, 0.045 + (k > 3 ? 0.05 : 0), 0.0], 0.026);
    heap(b, 0.36, 0.26, 0.13, 10, 0.045, PEBBLES);
    bones(b, [[0.05, 0.05, 0.42], [0.2, 0.09, 0.5], [0.36, 0.05, 0.6]], [0.03, 0.03, 0.014]);
    return b.build();
  }
  lodge(() => { for (const x of [-0.4, -0.13, 0.13, 0.4]) for (const s of [-1, 1]) { const p = h(0.5 + x / 1.12, s); spar(b, [p[0], -0.2, p[2] * 0.94], [p[0], p[1] + 0.02, p[2] * 0.94], 0.024); } });
  for (const s of [-1, 1]) jaw(s);
  if (stage === 1) {
    for (let k = 0; k < 13; k++) stake(lerp(0.07, 0.93, k / 12), 0.3);
    lodge(() => {
      b.use(salted(0.2), { vary: 0.05, snow: 0.5 });
      for (const f of [0.2, 0.35, 0.5, 0.65, 0.8]) b.tube(seq(6, (q) => h(f, q * 2 - 1)), 0.015, 5);
      b.tube(seq(8, (f) => h(f, 0)), 0.022, 5);
      laid(b, flank(h, 1), 2, 6, () => b.use(salted(b.random()), { vary: 0.03, snow: 0.8 }), { from: 0, to: 0.45, under: '#8f8371' });
    });
    ladder(b, [-0.18, 0, -0.18], [-0.14, 0.58, -0.44]);
    pile(b, -0.34, 0.28, 0.4, 6, 1.2);
    pennon(b, [0.03, 0.6, -0.58], 0.34, 0.012, 0.26);
    return b.build();
  }
  pen(b, '#f3e3bb', () => b.use('#d2b57e', { vary: 0.04, snow: 0.9 }));
  tidepool(b, 0.655, 0.905, 0.49, 0.75, 0.036, null);
  for (const [u, r, c] of [[0.7, 0.6, '#ea8a4e'], [0.83, 0.64, '#d8584a']] as const) { const [x, , z] = on(u, r); starfish(b, x, 0.042, z, 0.045, c); }
  for (const [u, r, s] of [[0.755, 0.66, 0.07], [0.8, 0.57, 0.055]]) { const [x, , z] = on(u, r); rock(b, x, 0.04, z, s, '#8f918f'); b.use('#7a9a4c', { vary: 0.08, snow: 0.6 }).move(x, 0.04 + s * 0.6, z, () => b.lathe([[s * 0.75, 0], [0, s * 0.25]], 7, { rough: 0.15 })); }
  // Les pieux et leurs filets.
  for (let k = 0; k < 18; k++) { const u = lerp(0.075, 0.925, k / 17); if (Math.abs(u - 0.5) > 0.13) stake(u, 0.32 + b.random() * 0.06); }
  for (const [u0, u1] of [[0.08, 0.215], [0.225, 0.36], [0.64, 0.775], [0.785, 0.92]]) net(b, (u, v) => on(lerp(u0, u1, u), 0.812, 0.06 + v * (0.24 - 0.05 * Math.sin(u * Math.PI))), 10, 3, 4);
  // La barque retournée, un bordage sur trois au joueur, sa quille pâle.
  lodge(() => {
    upturned(b, h, 5, 7, (row) => (row === 1 ? team(b, 0) : row === 2 ? cream(b, 0) : b.use(salted(0.15 + b.random() * 0.8), { vary: 0.03, snow: 0.9 })), () => b.use(salted(0.9), { vary: 0.03, snow: 0.8 }), 0.026);
    for (const x of [-0.14, 0.18]) b.use('#3a2f28', { snow: 0 }).move(x, 0.05, 0.02, () => b.ball(0.02, 0.02, 0.02, { detail: 0 }));
    b.move(-0.52, 0.27, 0, () => b.use(salted(0.9), { snow: 0.6 }).tube([[0, 0, 0], [-0.07, 0.07, 0], [-0.08, 0.2, 0]], [0.03, 0.026, 0.01], 6));
    b.move(0.52, 0.27, 0, () => b.use(salted(0.9), { snow: 0.6 }).tube([[0, 0, 0], [0.08, 0.08, 0], [0.1, 0.26, 0]], [0.03, 0.026, 0.01], 6));
  });
  // Le portail : les mâchoires d'une baleine, le crabe, des chapelets de coquilles.
  b.use(ROPE, { vary: 0.04 }).move(0, 0.95, GATE - 0.01, () => b.box(0.09, 0.07, 0.07, { bevel: 0.016, middle: true }));
  spar(b, [-0.32, 0.56, GATE + 0.01], [0.32, 0.565, GATE + 0.01], 0.024, 0.4);
  b.move(0, 0.63, GATE + 0.045, () => carved(b, 'coast', 1.0));
  for (const s of [-1, 1]) {
    b.move(s * 0.215, 0.545, GATE + 0.05, () => hanging(b, 0.1, 0.2));
    b.use(WHITE, { tint: 1, vary: 0 }).tube([[s * 0.309, 0.3, GATE], [s * 0.306, 0.37, GATE]], 0.054, 8);
  }
  for (let k = 0; k < 5; k++) scallop(b, -0.12 + k * 0.06, 0.5 - Math.sin((k / 4) * Math.PI) * 0.05, GATE + 0.04, 0.026, 0, SHELLS[k % 4], 3);
  trough(b, 0.52, 0.3, -1.15, 0.25, () => b.use(salted(0.3), { vary: 0.05, snow: 0.4 }), () => b.use('#a9c6d3', { vary: 0.12, snow: 0.3 }), 0.02);
  basket(b, 0.42, 0.6, 0.9, '#e39a78');
  basket(b, 0.6, -0.12, 0.95, '#a9c6d3');
  pennon(b, [0.03, 0.6, -0.58], 0.6, 0.016, 0.38);
  return b.build();
};

const STONE: Record<Land, (stage: Stage) => MeshData> = { meadow: corral, forest: glen, marsh: fen, mountain: crags, volcano: cinderpit, coast: shore };

// ------------------------------------------- 2 : les écuries rondes

/** Une stalle : sa place en tours, sa demi-largeur, son rang, et combien elle domine les autres. */
interface Bay { u: number; half: number; k: number; tall: number }
/** Le fer à cheval des stalles : un toit plissé, un faîte par bête, ouvert sur la cour. */
interface Stables {
  n?: number; from?: number;
  /** Le bord du toit vers la cour et le bord dehors ; la hauteur des noues et des faîtes, de la cour vers dehors. */
  near?: number; far?: number; low: (q: number) => number; high: (q: number) => number;
  /** Le profil d'un pli : 0 à la noue, 1 au faîte. `slim` : sa largeur, de la cour vers dehors. */
  curve?: (x: number) => number; slim?: (q: number) => number;
  rows: number; cols: number; thick?: number; jag?: number; under?: string; tile: (row: number, k: number, bay: number) => void;
  crest: (line: (q: number) => Vec3, bay: Bay) => void;
  /** Le pignon et son contour, le devant d'une stalle dans son repère, le mur du fond. */
  gable: Paint; front: (w: number, h: number, bay: Bay) => void; back: Paint; footing?: number;
  /** Une toile tendue au fond des noues, quand les plis ne se touchent pas. */
  bed?: Paint;
}
function stables(b: Builder, o: Stables): Record<'walls' | 'roof', Paint> {
  const { n = 9, from = 0.142, near = 0.462, far = 0.9, low, high, curve = (x) => x, slim = () => 1, rows, cols, thick = 0.02, jag = 0, under, footing = 0 } = o;
  const half = (0.5 - from) / n;
  const bays = Array.from({ length: n }, (_, k): Bay => ({ u: from + half * (2 * k + 1), half, k, tall: 1 + 0.42 * Math.max(0, 1 - Math.abs(k - (n - 1) / 2) / (n / 2)) ** 1.5 }));
  const fold = (bay: Bay) => (p: number, q: number): Vec3 => on(bay.u + (p * 2 - 1) * bay.half * slim(q), lerp(near, far, q), low(q) + (high(q) - low(q)) * bay.tall * curve(clamp(1 - Math.abs(p * 2 - 1), 0, 1)));
  const span = (r: number): number => 2 * Math.sin(half * TAU) * r;
  const outline = (bay: Bay, q: number, w: number): Flat[] => [[-w / 2, footing], [w / 2, footing], ...seq(6, (f): Flat => [w / 2 - f * w, low(q) + (high(q) - low(q)) * bay.tall * curve(clamp(1 - Math.abs(f * 2 - 1), 0, 1)) - 0.012])];
  return {
    walls: () => {
      const [r0, r1] = [near + 0.05, far - 0.05];
      o.back();
      curtain(b, r1, 0.03, -0.25, low(0.9), from, 1 - from, n * 2);
      for (const bay of bays) {
        around(b, bay.u, r0, 0, () => b.turn(Math.PI, () => { o.gable(); plate(b, outline(bay, 0.1, span(r0) * slim(0.1)), 0.012); b.move(0, footing, 0.012, () => o.front(span(r0), low(0.1) - footing, bay)); }));
        around(b, bay.u, r1, 0, () => { o.back(); plate(b, outline(bay, 0.88, span(r1) * slim(0.88)).map(([x, y]): Flat => [x, Math.max(y, low(0.9) * 0.9)]), 0.004); });
      }
      for (const [u, s] of [[from, 1], [1 - from, -1]] as const) { const end = [on(u, r0, -0.2), on(u, r1, -0.2), on(u, r1, low(0.88)), on(u, r0, low(0.12))]; o.gable(); b.face(s > 0 ? end : end.reverse()); }
    },
    roof: () => {
      if (o.bed) { o.bed(); strip(b, arc(far - 0.04, low(0.8) - 0.004, near + 0.03, low(0) - 0.004, from, 1 - from), n * 2); }
      for (const bay of bays) {
        const at = fold(bay);
        for (const s of [0, 1]) laid(b, (u, v) => (s ? at(1 - v / 2, 1 - u) : at(v / 2, u)), rows, cols, (row, k) => o.tile(row, k, bay.k), { thick, jag, under });
        o.crest((q) => at(0.5, q), bay);
      }
    },
  };
}
/** La même écurie, coupée en deux parts d'un schéma. */
const stabled = (o: (b: Builder) => Stables): Pick<Scheme, 'walls' | 'roof'> => ({ walls: (b) => stables(b, o(b)).walls(), roof: (b) => stables(b, o(b)).roof() });
/** Le muret de devant, entre les stalles et le portail, un tapis de selle jeté dessus. */
function parapet(b: Builder, h: number, wall: Paint, top: Paint, u0 = 0.066, u1 = 0.148, r = 0.83, t = 0.06): void {
  for (const [p, q] of [[u0, u1], [1 - u1, 1 - u0]]) {
    wall();
    curtain(b, r, t, -0.25, h, p, q, 4);
    top();
    curtain(b, r + 0.014, t + 0.028, h, h + 0.026, p, q, 4);
    rug(b, (p + q) / 2, r - t / 2, h + 0.02, 0.2, h * 0.75, t / 2 + 0.018);
  }
}
/** Le portail : deux piles, sur chacune la tête de bronze de la bête du pays, la bannière dessous. */
function heads(b: Builder, land: Land, o: { h: number; w?: number; x?: number; s?: number; pile: Paint; cap: Paint; coat?: string; horn?: string; muzzle?: string }): void {
  const { h, w = 0.15, x = 0.27, s = 1.05, pile: stone, cap, coat = '#84501f', horn = '#eab25a', muzzle = '#bd7c34' } = o;
  both((q) => b.move(q * x, 0, GATE - 0.02, () => {
    stone();
    loft(b, oblong(w, w, 0.02), [[0.012, -0.28], [0.012, 0.05], [0, 0.065], [0, h]], false);
    cap();
    loft(b, oblong(w, w, 0.02), [[0, h], [0.022, h + 0.012], [0.022, h + 0.04], [0, h + 0.052]]);
    b.move(0, h * 0.92, w / 2 + 0.014, () => hanging(b, w * 0.78, h * 0.62));
    b.move(0, h + 0.12, 0.01, () => b.turn(q * 0.22, () => cast(b, land, s, coat, horn, muzzle)));
  }));
}
/** La demi-porte d'une stalle, son ouverture sombre, le tapis de la monture jeté dessus. */
function hatch(b: Builder, w: number, h: number, o: { frame: Paint; leaf: Paint; hue: 'team' | 'pale' | 'none'; round?: boolean }): void {
  const [p, q] = [w * 0.66, h * 0.94];
  b.use(DARK, { snow: 0, vary: 0 }).face((o.round ? arch(p, q, 5) : box(p, q)).map(([x, y]): Vec3 => [x, y, 0.004]));
  o.frame();
  for (const s of [-1, 1]) plate(b, box(0.03, q, s * p * 0.5), 0.022);
  if (!o.round) plate(b, box(p + 0.07, 0.03, 0, q), 0.026);
  o.leaf();
  plate(b, box(p - 0.03, q * 0.46, 0, 0.0), 0.02);
  if (o.hue === 'none') return;
  if (o.hue === 'team') team(b, 0); else cream(b, 0);
  plate(b, [[-p * 0.3, q * 0.12], [0, q * 0.04], [p * 0.3, q * 0.12], [p * 0.3, q * 0.49], [-p * 0.3, q * 0.49]], 0.028);
  if (o.hue === 'team') cream(b, 0); else team(b, 0);
  b.face(box(p * 0.6, q * 0.07, 0, q * 0.2).map(([x, y]): Vec3 => [x, y, 0.03]));
}
/** Un anneau d'or sur un faîte, une boule au bout. */
const finial = (b: Builder, p: Vec3, r: number, color = '#f0bd68'): void => { metal(b, color); b.move(p[0], p[1], p[2], () => b.lathe([[r * 0.7, -r * 0.4], [r * 0.5, r * 0.5], [r, r * 1.3], [r * 0.6, r * 2.1], [0, r * 3.2]], 7)); };

const PATIO = ['#d9ccb0', '#cbbd9f', '#e2d6bd'] as const;
/** Prairie : tuiles, chaux et bois peint, chaque stalle sous son propre pignon. */
const round2: Scheme = {
  base: (b) => {
    floor(b, FORT, [[0, 0.034, '#cdb68c'], [0.52, 0.034, '#cdb68c'], [0.8, 0.03, mix(PATIO[1], '#a98f68', 0.3)], [0.94, 0.012, '#8fae4c'], [1, -0.03, '#7d9a44'], [0.985, -0.3, '#7c5f40']]);
    pen(b, '#e0c08a', () => b.use(PATIO[2], { vary: 0.04, snow: 0.9 }));
    slabs(b, [[0.03, 0.83, 0.085], [-0.1, 0.74, 0.07], [0.12, 0.7, 0.07], [0.0, 0.64, 0.06]], ASHLAR, 0.024);
    for (let k = 0; k < 7; k++) tuft(b, on(0.1 + k * 0.133, 0.885, 0), 1.1);
  },
  ...stabled((b) => ({
    low: (q) => lerp(0.3, 0.25, q), high: (q) => lerp(0.47, 0.41, q), rows: 4, cols: 5, thick: 0.02,
    tile: (row, _, bay) => (row === 1 && bay % 2 === 0 ? team(b, 0) : b.use(pick(b, TILE), { vary: 0.07, snow: 1 })),
    crest: (line, bay) => { coping(b, (f) => { const p = line(f); return [p[0], p[1] + 0.012, p[2]]; }, 5, 0.022, (k) => (k % 2 ? cream(b, 0) : b.use(TILE[2], { vary: 0.05, snow: 1 }))); const p = line(-0.02); finial(b, [p[0], p[1] + 0.02, p[2]], bay.k === 4 ? 0.026 : 0.017); },
    gable: () => b.use(PLASTER, { vary: 0.02, snow: 0.3 }),
    front: (w, h, bay) => {
      hatch(b, w, h, { frame: () => b.use(PATINA, { vary: 0.03, snow: 0.2 }), leaf: () => b.use(OAK, { vary: 0.05, snow: 0.2 }), hue: bay.k % 2 ? 'pale' : 'team' });
      b.move(0, h + 0.075, 0.004, () => bronzeShield(b, 0.036 * bay.tall, 9));
    },
    back: () => b.use(PLASTER, { vary: 0.03, snow: 0.3 }),
  })),
  trade: (b) => {
    parapet(b, 0.15, () => b.use(PLASTER, { vary: 0.03, snow: 0.3 }), () => b.use(TILE[1], { vary: 0.05, snow: 0.9 }));
    heads(b, 'meadow', { h: 0.3, pile: () => b.use(DRESSED, { vary: 0.03, snow: 0.4 }), cap: () => b.use(TILE[0], { vary: 0.05, snow: 0.9 }) });
    trough(b, -0.47, 0.42, 0.75, 0.2, () => b.use(DRESSED, { vary: 0.04, snow: 0.5 }), water(b), 0.03);
    pennon(b, on(0.5, 0.66, 0.6), 0.52, 0.016, 0.42);
    // Le mur du dehors : un soubassement de pierre, des colombages verts, un tapis qui sèche.
    b.use(ASHLAR[1], { vary: 0.05, snow: 0.5 });
    curtain(b, 0.872, 0.03, -0.3, 0.075, 0.142, 0.858, 20);
    for (let k = 0; k <= 9; k++) around(b, lerp(0.142, 0.858, k / 9), 0.85, 0, () => { b.use(PATINA, { vary: 0.03, snow: 0.2 }); b.box(0.036, 0.26, 0.036, { bevel: 0 }); });
  },
  decor: (b) => {
    rick(b, -0.73, 0.5, 0.075, 0.2, 0, '#d5a448', '#f3d688', 7);
    for (const [x, z, a] of [[0.46, 0.46, 0.8], [0.54, 0.4, 0.2]] as const) sheaf(b, x, 0.05, z, 1, a, true);
    jar(b, 0.44, 0.6, 0.75);
  },
};

/** Forêt : des toits si pentus que leurs chevrons se croisent au ciel, la mousse dessus. */
const SHINGLE = ['#6f4c33', '#80593b', '#5f412c'] as const;
const round2forest: Scheme = {
  ...round2,
  base: (b) => {
    ground(b, FORT, 0, '#8d6b44');
    pen(b, '#c49a63', () => b.use('#5f7a38', { vary: 0.06, snow: 0.9 }));
    for (let k = 0; k < 5; k++) { b.use(k % 2 ? '#d8ad72' : CUT, { vary: 0.05, snow: 0.8 }).move(...([[0.02, 0.02, 0.84], [-0.11, 0.02, 0.76], [0.1, 0.02, 0.72], [-0.03, 0.02, 0.65], [0.2, 0.02, 0.62]][k] as unknown as Vec3), () => b.lathe([[0.062, 0], [0.056, 0.018], [0, 0.02]], 9)); }
    for (let k = 0; k < 8; k++) { const [x, , z] = on(0.13 + k * 0.105, 0.885); fern(b, x, z, 0.8); }
  },
  ...stabled((b) => ({
    low: (q) => lerp(0.25, 0.17, q), high: (q) => lerp(0.56, 0.5, q), rows: 5, cols: 4, thick: 0.024, jag: 0.4, under: '#3a281d',
    tile: (row, _, bay) => (row === 2 && bay % 2 === 0 ? team(b, 0) : row > 2 && b.random() < 0.55 + (bay % 3) * 0.1 ? b.use(pick(b, MOSS), { vary: 0.08, snow: 1 }) : b.use(pick(b, SHINGLE), { vary: 0.08, snow: 1 })),
    crest: (line, bay) => {
      const [p, q] = [line(0), line(0.96)];
      b.use(pick(b, LOGS), { vary: 0.05, snow: 0.9 }).tube([p, q], 0.02, 5);
      // Les deux derniers chevrons se croisent et finissent en andouillers.
      const t = on(bay.u + 0.25, 1);
      for (const s of [-1, 1]) { const c = (f: number, y: number): Vec3 => [p[0] + t[0] * s * f, p[1] + y, p[2] + t[2] * s * f]; b.use(BONE, { vary: 0.03, snow: 0.4 }).tube([c(-0.06, -0.1), c(0.04, 0.07), c(0.05, 0.16 * bay.tall)], [0.013, 0.013, 0.004], 5); b.tube([c(0.035, 0.06), c(0.09, 0.11)], [0.01, 0.003], 4); }
    },
    gable: () => b.use('#a4764a', { vary: 0.04, snow: 0.2 }),
    front: (w, h, bay) => {
      for (let k = 0; k < 3; k++) { b.use(LOGS[k], { vary: 0.05, snow: 0.2 }); plate(b, box(w * (0.72 - k * 0.2), 0.03, 0, h + 0.03 + k * 0.05), 0.014); }
      hatch(b, w, h, { frame: () => b.use(LOGS[1], { vary: 0.04, snow: 0.2 }), leaf: () => b.use(CUT, { vary: 0.05, snow: 0.2 }), hue: bay.k % 2 ? 'pale' : 'team', round: true });
    },
    back: () => b.use('#76543a', { vary: 0.05, snow: 0.3 }),
  })),
  trade: (b) => {
    for (const [p, q] of [[0.066, 0.146], [0.854, 0.934]]) { for (let j = 0; j < 3; j++) log(b, on(p, 0.8, 0.045 + j * 0.06), on(q, 0.8, 0.045 + j * 0.06), 0.034, LOGS[j]); rug(b, (p + q) / 2, 0.79, 0.19, 0.19, 0.13, 0.03); }
    heads(b, 'forest', { h: 0.32, w: 0.13, s: 1.15, pile: () => b.use(LOGS[1], { vary: 0.06, snow: 0.3 }), cap: () => b.use(CUT, { vary: 0.05, snow: 0.8 }) });
    trough(b, -0.47, 0.42, 0.75, 0.2, () => b.use('#76543a', { vary: 0.05, snow: 0.4 }), water(b, '#5fa6a0'), 0.03);
    pennon(b, on(0.5, 0.66, 0.72), 0.44, 0.016, 0.42);
    for (let k = 0; k <= 9; k++) log(b, on(lerp(0.142, 0.858, k / 9), 0.862, -0.25), on(lerp(0.142, 0.858, k / 9), 0.862, 0.24), 0.03, LOGS[k % 3], 6);
  },
  decor: (b) => {
    for (const [x, z, s] of [[-0.6, 0.55, 1.5], [-0.55, 0.61, 1], [0.6, 0.55, 1.3]] as const) mushroom(b, x, 0.012, z, s);
    basket(b, 0.46, 0.46, 0.8, '#9db552');
  },
};

/** Marais : des berceaux de roseaux au bord de l'eau, cerclés de bronze ; la cour est une île. */
const round2marsh: Scheme = {
  ...round2,
  base: (b) => {
    mere(b, '#2c4a2a', '#54783a', '#5a4a35', 0.026);
    b.move(0, 0, PADDOCK.z, () => { b.use(WET[2], { vary: 0.03, snow: 0.5 }).lathe([[0.455, -0.3], [0.455, 0.04], [0.43, 0.055]], 22, { rough: 0.02 }); });
    pen(b, '#b89a68', () => b.use(DECK[1], { vary: 0.05, snow: 0.8 }), 0.06);
    ringway(b, 0.49, 0.62, 0.1, 22, DECK, 0.14, 0.86);
    gangway(b, [0, 0.07, 0.56], [0, 0.03, 0.9], 0.3, DECK);
    for (const [u, r, n, c] of [[0.09, 0.62, 3, '#f1a0b6'], [0.91, 0.64, 4, '#ffffff'], [0.2, 0.88, 2, '']] as const) { const [x, , z] = on(u, r); pads(b, x, 0.026, z, n, c, 1.2); }
  },
  ...stabled((b) => ({
    low: (q) => lerp(0.27, 0.22, q), high: (q) => lerp(0.5, 0.42, q), curve: (x) => Math.sqrt(1 - (1 - x) ** 2), rows: 4, cols: 4, thick: 0.026, jag: 0.35, under: '#6b6236', footing: 0.09,
    tile: (row, _, bay) => (row === 1 && bay % 2 === 0 ? team(b, 0) : b.use(mix(REED.low, REED.high, 0.15 + row * 0.2 + b.random() * 0.25), { vary: 0.07, snow: 1 })),
    crest: (line, bay) => {
      bundle(b, seq(3, (f) => { const p = line(f * 1.02 - 0.03); return [p[0], p[1] + 0.012, p[2]]; }), [0.03, 0.028, 0.026, 0.02], [0.1, 0.5, 0.9], '#d5c27a', () => metal(b, BRONZE));
      const p = line(-0.03);
      finial(b, [p[0], p[1] + 0.03, p[2]], bay.k === 4 ? 0.024 : 0.014, '#e0a24c');
    },
    gable: () => b.use('#c9b777', { vary: 0.04, snow: 0.2 }),
    front: (w, h, bay) => {
      b.use('#a39a52', { vary: 0.06, snow: 0.2 });
      for (const x of [-0.3, 0, 0.3]) plate(b, box(0.018, 0.12 * bay.tall * (x ? 0.75 : 1), x * w, h), 0.012);
      hatch(b, w, h, { frame: () => b.use(WET[1], { vary: 0.04, snow: 0.2 }), leaf: () => b.use(DECK[2], { vary: 0.05, snow: 0.2 }), hue: bay.k % 2 ? 'pale' : 'team' });
    },
    back: () => b.use('#b5a563', { vary: 0.06, snow: 0.3 }),
  })),
  trade: (b) => {
    for (const [p, q] of [[0.07, 0.146], [0.854, 0.93]]) { for (const y of [0.13, 0.2]) bundle(b, seq(4, (f) => on(lerp(p, q, f), 0.8, y)), 0.02); for (const f of [0, 0.5, 1]) pole(b, on(lerp(p, q, f), 0.8, -0.3), on(lerp(p, q, f), 0.8, 0.23), 0.022, WET[0], { around: 6 }); rug(b, (p + q) / 2, 0.8, 0.215, 0.19, 0.12, 0.028); }
    heads(b, 'marsh', { h: 0.32, w: 0.13, s: 1.08, pile: () => b.use(WET[0], { vary: 0.05, snow: 0.3 }), cap: () => metal(b, BRONZE) });
    trough(b, -0.46, 0.41, 0.75, 0.18, () => b.use(WET[1], { vary: 0.05, snow: 0.4 }), () => b.use('#8fae4c', { vary: 0.08, snow: 0.6 }), 0.09, 0.1);
    pennon(b, on(0.5, 0.66, 0.62), 0.52, 0.016, 0.42);
    // Les pieux du dehors, cerclés de bronze.
    for (let k = 0; k <= 9; k++) { const u = lerp(0.142, 0.858, k / 9); b.use(pick(b, WET), { vary: 0.05, snow: 0.3 }).tube([on(u, 0.866, -0.3), on(u, 0.866, 0.25)], 0.026, 6); metal(b, BRONZE); b.tube([on(u, 0.866, 0.13), on(u, 0.866, 0.16)], 0.031, 6); }
  },
  decor: (b) => { for (const [u, r, s] of [[0.115, 0.87, 0.9], [0.885, 0.87, 1], [0.3, 0.89, 0.8], [0.66, 0.89, 0.9]]) { const [x, , z] = on(u, r); rush(b, x, z, s); } },
};

/** Montagne : la pierre sèche, des lauzes épaisses, un rocher qui porte l'écurie. */
const round2mountain: Scheme = {
  ...round2,
  base: (b) => {
    floor(b, FORT, [[0, 0.034, '#b9ad98'], [0.8, 0.034, '#aea28d'], [0.94, 0.014, '#8f9f6a'], [1, -0.03, '#7f8c5c'], [0.985, -0.3, '#7d756a']]);
    pen(b, '#d3c5aa', () => b.use(STONES[1], { vary: 0.05, snow: 0.9 }));
    slabs(b, [[0.03, 0.83, 0.085], [-0.1, 0.74, 0.07], [0.12, 0.7, 0.07], [0.0, 0.64, 0.06]], STONES, 0.024);
    crag(b, -0.72, -0.42, 0.22, 0.6, CLIFF, { steps: 3, slim: 0.6 });
    crag(b, 0.74, -0.4, 0.17, 0.42, CLIFF, { steps: 2, slim: 0.5 });
  },
  ...stabled((b) => ({
    low: (q) => lerp(0.3, 0.26, q), high: (q) => lerp(0.43, 0.38, q), rows: 3, cols: 4, thick: 0.034, jag: 0.45, under: '#4d4a4b',
    tile: (row, _, bay) => (row === 0 && bay % 2 === 0 ? team(b, 0) : row && b.random() < 0.3 ? b.use(SNOW, { vary: 0.02, snow: 1 }) : b.use(pick(b, LAUZE), { vary: 0.09, snow: 1 })),
    crest: (line) => { coping(b, (f) => { const p = line(f); return [p[0], p[1] + 0.02, p[2]]; }, 4, 0.03, () => b.use(pick(b, STONES), { vary: 0.06, snow: 1 })); },
    gable: () => b.use(STONES[3], { vary: 0.04, snow: 0.4 }),
    front: (w, h, bay) => {
      hatch(b, w, h, { frame: () => b.use(STONES[0], { vary: 0.05, snow: 0.4 }), leaf: () => b.use(LARCH[0], { vary: 0.05, snow: 0.2 }), hue: bay.k % 2 ? 'pale' : 'team' });
      b.use(LARCH[1], { vary: 0.04, snow: 0.3 });
      plate(b, box(w * 0.9, 0.04, 0, h * 0.96), 0.034);
    },
    back: () => b.use(STONES[2], { vary: 0.05, snow: 0.4 }),
  })),
  trade: (b) => {
    for (const [p, q] of [[0.066, 0.146], [0.854, 0.934]]) { drystone(b, ring(0, 0, 0.8), p, q, 0.16, 0.05); rug(b, (p + q) / 2, 0.8, 0.19, 0.19, 0.12, 0.055); }
    heads(b, 'mountain', { h: 0.3, s: 1.08, pile: () => b.use(STONES[0], { vary: 0.05, snow: 0.4 }), cap: () => b.use(LAUZE[2], { vary: 0.05, snow: 1 }) });
    trough(b, -0.47, 0.42, 0.75, 0.2, () => b.use(STONES[2], { vary: 0.05, snow: 0.6 }), water(b, ICE), 0.03);
    pennon(b, on(0.5, 0.66, 0.58), 0.54, 0.016, 0.42);
    blocks(b, arc(0.852, -0.05, 0.852, 0.25, 0.142, 0.858), 3, 0.15, () => b.use(pick(b, STONES), { vary: 0.07, snow: 0.5 }), { depth: 0.018, share: 0.9 });
  },
  decor: (b) => {
    pine(b, -0.72, -0.4, 0.38, 0.1, 3, '#2f6446', '#6cb277', 0.56);
    for (const [x, z, s] of [[-0.62, 0.55, 0.06], [0.62, 0.55, 0.07], [0.7, 0.45, 0.045]]) rock(b, x, 0.02, z, s, pick(b, STONES));
    sheaf(b, 0.48, 0.05, 0.44, 1, 0.5, true);
  },
};

/** Volcan : des pointes noires aux lèvres rouges, un fossé de braise entre la cour et les stalles. */
const round2volcano: Scheme = {
  ...round2,
  base: (b) => {
    cinders(b);
    pen(b, '#a89a94', () => b.use(BASALT[1], { vary: 0.05, snow: 0.6 }));
    slabs(b, [[0.03, 0.83, 0.085], [-0.1, 0.74, 0.07], [0.12, 0.7, 0.07], [0.0, 0.64, 0.06]], BASALT, 0.024);
    crack(b, seq(16, (f): Flat => { const p = on(lerp(0.2, 0.8, f), 0.475 + 0.012 * Math.sin(f * 21)); return [p[0], p[2]]; }), 0.04, 0.044, () => b.use('#33272b', { vary: 0.05 }), false);
  },
  ...stabled((b) => ({
    low: (q) => lerp(0.25, 0.2, q), high: (q) => lerp(0.56, 0.36, q), curve: (x) => x ** 1.25, rows: 4, cols: 4, thick: 0.026, under: LAVABRICK,
    tile: (row, _, bay) => (row === 1 && bay % 2 === 0 ? team(b, 0) : row === 0 ? b.use(LAVABRICK, { vary: 0.05, snow: 0.7 }) : b.use(pick(b, OBSIDIAN), { vary: 0.12, snow: 1, glow: row === 2 ? 1 : 0 })),
    crest: (line, bay) => {
      b.use(SCORIA[1], { vary: 0.05, snow: 0.7 }).tube([line(0), line(0.97)], [0.022, 0.018], 5);
      // Une corne de bronze au bout de chaque faîte, tournée vers la cour.
      const c = (r: number, y: number): Vec3 => on(bay.u, r, y);
      const y = line(0)[1];
      metal(b, bay.k % 2 ? BRONZE : '#e0a24c');
      b.tube([c(0.54, y - 0.02), c(0.475, y + 0.02), c(0.45, y + 0.09 * bay.tall), c(0.48, y + 0.18 * bay.tall)], [0.024, 0.022, 0.014, 0.003], 6);
    },
    gable: () => b.use(REDEARTH, { vary: 0.03, snow: 0.2 }),
    front: (w, h, bay) => {
      hatch(b, w, h, { frame: () => b.use(BASALT[2], { vary: 0.05, snow: 0.3 }), leaf: () => b.use(OBSIDIAN[2], { vary: 0.05, snow: 0.2 }), hue: bay.k % 2 ? 'pale' : 'team' });
      lit(b, LAMP);
      b.move(0, h + 0.07, 0.004, () => b.face([[-0.026, 0, 0], [0.026, 0, 0], [0, 0.07 * bay.tall, 0]]));
    },
    back: () => b.use(SCORIA[1], { vary: 0.05, snow: 0.3 }),
  })),
  trade: (b) => {
    for (const s of [0, 1]) for (let k = 0; k < 5; k++) { const u = lerp(0.074, 0.138, k / 4); organ(b, s ? 1 - u : u, 0.8, 0.14 + b.random() * 0.05, 0.048); }
    for (const u of [0.105, 0.895]) rug(b, u, 0.8, 0.195, 0.18, 0.13, 0.055);
    heads(b, 'volcano', { h: 0.3, s: 1.15, coat: '#4f8f78', muzzle: '#d3a45a', horn: '#d9622f', pile: () => b.use(BASALT[0], { vary: 0.05, snow: 0.4 }), cap: () => b.use(LAVABRICK, { vary: 0.05, snow: 0.7 }) });
    trough(b, -0.48, 0.41, 0.75, 0.18, () => b.use(BASALT[1], { vary: 0.05, snow: 0.5 }), water(b, '#6fdccf'), 0.03);
    pennon(b, on(0.5, 0.68, 0.62), 0.52, 0.016, 0.42);
    for (let k = 0; k < 26; k++) organ(b, lerp(0.15, 0.85, k / 25), 0.862, 0.1 + b.random() * 0.12, 0.04);
  },
  decor: (b) => {
    for (const s of [-1, 1]) brazier(b, s * 0.5, 0.26, GATE - 0.13, 0.062, () => metal(b, BRONZE));
    puff(b, 0.5, 0.1, 0.42, 0.8);
    for (const [x, z] of [[0.52, 0.46], [-0.7, 0.44], [0.68, 0.5]]) rock(b, x, 0.03, z, 0.045, pick(b, SCORIA));
  },
};
const LAVABRICK = '#8a4038';

/** Rivage : neuf barques retournées, la proue au large ; les filets sèchent entre elles. */
const round2coast: Scheme = {
  ...round2,
  base: (b) => {
    beach(b, 5, 7);
    pen(b, '#f3e3bb', () => b.use('#c9b58a', { vary: 0.04, snow: 0.9 }));
    ringway(b, 0.6, 0.92, 0.05, 4, [salted(0.5), salted(0.8), salted(0.3)], -0.045, 0.045);
  },
  ...stabled((b) => ({
    near: 0.468, far: 0.93, low: (q) => 0.26 + 0.1 * q ** 3, bed: () => b.use('#4a90a0', { vary: 0.03, snow: 1 }), high: (q) => 0.45 - 0.05 * Math.sin(q * Math.PI) + 0.03 * q, curve: (x) => x ** 0.62, slim: (q) => 1 - 0.75 * q ** 3, rows: 4, cols: 4, thick: 0.018, under: '#8f8371',
    tile: (row, _, bay) => (row === 1 ? (bay % 2 ? cream(b, 0) : team(b, 0)) : b.use(salted(0.2 + row * 0.15 + b.random() * 0.3), { vary: 0.03, snow: 1 })),
    crest: (line, bay) => {
      b.use(salted(0.05), { vary: 0.04, snow: 0.8 }).tube(seq(4, (f) => { const p = line(f); return [p[0], p[1] + 0.01, p[2]]; }), 0.02, 5);
      const [p, q] = [line(1), on(bay.u, 0.97, line(1)[1] + 0.13 * bay.tall)];
      b.tube([p, on(bay.u, 0.965, p[1] + 0.05), q], [0.022, 0.018, 0.008], 5);
      const t = line(0);
      metal(b, BRONZE);
      b.move(t[0], t[1] + 0.005, t[2], () => b.ball(0.024 * bay.tall, 0.024 * bay.tall, 0.024 * bay.tall, { detail: 1 }));
    },
    gable: () => b.use(LIME, { vary: 0.02, snow: 0.3 }),
    front: (w, h, bay) => {
      hatch(b, w, h, { frame: () => b.use('#4a90a0', { vary: 0.03, snow: 0.2 }), leaf: () => b.use(salted(0.4), { vary: 0.05, snow: 0.2 }), hue: bay.k % 2 ? 'pale' : 'team', round: true });
      b.pitch(-Math.PI / 2, () => scallop(b, 0, 0.004, -h - 0.085, 0.036 * bay.tall, Math.PI, SHELLS[bay.k % 4]));
    },
    back: () => b.use('#e9dcc4', { vary: 0.04, snow: 0.3 }),
  })),
  trade: (b) => {
    for (const [p, q] of [[0.07, 0.146], [0.854, 0.93]]) { for (const f of [0, 0.5, 1]) spar(b, on(lerp(p, q, f), 0.8, -0.3), on(lerp(p, q, f), 0.8, 0.24), 0.022); net(b, (u, v) => on(lerp(p, q, u), 0.812, 0.04 + v * 0.17), 6, 2, 3); rug(b, (p + q) / 2, 0.8, 0.22, 0.17, 0.12, 0.024); }
    heads(b, 'coast', { h: 0.3, s: 1.0, pile: () => b.use(LIME, { vary: 0.03, snow: 0.4 }), cap: () => b.use('#4a90a0', { vary: 0.04, snow: 0.8 }) });
    trough(b, -0.47, 0.42, 0.75, 0.2, () => b.use(salted(0.3), { vary: 0.04, snow: 0.5 }), water(b, '#8fd8d2'), 0.03);
    pennon(b, on(0.5, 0.66, 0.5), 0.6, 0.016, 0.42);
    for (let k = 0; k < 9; k++) { const u = lerp(0.142, 0.858, k / 8); if (k && k < 8) net(b, (p, v) => on(u + (p - 0.5) * 0.05, 0.93 - 0.05 * v, 0.02 + v * 0.27), 4, 3, 2); }
  },
  decor: (b) => {
    basket(b, 0.47, 0.45, 0.85, '#e39a78');
    const [x, , z] = on(0.9, 0.62);
    starfish(b, x, 0.04, z, 0.05);
    scallop(b, 0.36, 0.05, 0.64, 0.05, 0.6, SHELLS[2]);
  },
};
const STABLES: Record<Land, Scheme> = { meadow: round2, forest: round2forest, marsh: round2marsh, mountain: round2mountain, volcano: round2volcano, coast: round2coast };

// ----------------------------------------------------- 3 : les lices

/** La barrière de joute : des bandes obliques, une sur deux au joueur, des deux côtés, et la lisse par-dessus. */
function slashed(b: Builder, r: number, y0: number, y1: number, u0: number, u1: number, n: number, rail: Paint, skew = 0.8): void {
  const at = (k: number, y: number, d: number): Vec3 => on(lerp(u0, u1, clamp((k + (y > y0 ? skew : 0)) / n, 0, 1)), r + d, y);
  for (let k = -1; k < n; k++) for (const d of [0.008, -0.008]) {
    const quad = [at(k, y0, d), at(k + 1, y0, d), at(k + 1, y1, d), at(k, y1, d)];
    striped(b)(k + 1);
    b.face(d > 0 ? quad : quad.reverse());
  }
  rail();
  for (const y of [y0, y1]) hoopOf(b, r, y, u0, u1, 0.017, Math.round((u1 - u0) * 40), 5);
}
/** Des poteaux le long d'un cercle, leur boule peinte. */
function posts(b: Builder, r: number, h: number, us: readonly number[], wood: Paint, ball: Paint = () => metal(b, '#e0a24c'), t = 0.022): void {
  for (const u of us) { wood(); b.tube([on(u, r, -0.25), on(u, r, h)], t, 6); ball(); b.move(...on(u, r, h + t * 0.9), () => b.ball(t * 1.35, t * 1.35, t * 1.35, { detail: 0 })); }
}
/** Une tribune : des gradins courbes, du bord de la piste vers le fond. */
interface Stand { u0?: number; u1?: number; r0?: number; r1?: number; y0?: number; y1?: number; n?: number; riser: (k: number) => void; seat: (k: number) => void }
function stand(b: Builder, { u0 = 0.345, u1 = 0.655, r0 = 0.52, r1 = 0.9, y0 = 0.12, y1 = 0.38, n = 4, riser, seat }: Stand): void {
  const m = 12;
  const [r, y] = [(k: number): number => lerp(r0, r1, k / n), (k: number): number => lerp(y0, y1, k / (n - 1))];
  for (let k = 0; k < n; k++) {
    riser(k);
    strip(b, arc(r(k), k ? y(k - 1) : -0.1, r(k), y(k), u1, u0), m);
    seat(k);
    strip(b, arc(r(k + 1), y(k), r(k) - 0.012, y(k), u0, u1), m);
    strip(b, arc(r(k) - 0.012, y(k) - 0.02, r(k) - 0.012, y(k), u1, u0), m);
  }
  riser(n);
  strip(b, arc(r1, -0.25, r1, y1 + 0.13, u0, u1), m);
  strip(b, arc(r1 - 0.025, y1, r1 - 0.025, y1 + 0.13, u1, u0), m);
  seat(n);
  strip(b, arc(r1 + 0.012, y1 + 0.13, r1 - 0.037, y1 + 0.13, u0, u1), m);
  riser(0);
  for (const [u, s] of [[u0, 1], [u1, -1]] as const) for (let k = 0; k < n; k++) { const end = [on(u, r(k), -0.2), on(u, r(k + 1), -0.2), on(u, r(k + 1), y(k)), on(u, r(k), y(k))]; b.face(s > 0 ? end : end.reverse()); }
}
/** Des coussins et des étoffes sur les gradins. */
function cushions(b: Builder, n: number, colors: readonly string[], o: { r?: number; y?: number; u0?: number; u1?: number } = {}): void {
  const { r = 0.57, y = 0.13, u0 = 0.365, u1 = 0.635 } = o;
  for (let k = 0; k < n; k++) { const j = k % 3; if (k % 4 === 3) team(b, 0); else b.use(colors[k % colors.length], { vary: 0.04, snow: 0.6 }); around(b, lerp(u0, u1, (k + 0.5) / n), r + j * 0.095, y + j * 0.087, () => b.turn(k, () => b.box(0.075, 0.026, 0.06, { bevel: 0.012 }))); }
}
/** Le dos de la tribune : des montants, un écu entre deux. */
function escutcheons(b: Builder, wood: Paint, n = 7): void {
  for (let k = 0; k <= n; k++) { wood(); around(b, lerp(0.35, 0.65, k / n), 0.905, -0.1, () => b.box(0.034, 0.6, 0.026, { bevel: 0 })); if (k < n) around(b, lerp(0.35, 0.65, (k + 0.5) / n), 0.9, 0.3, () => roundShield(b, 0.066)); }
}
/** Le dais : une toile rayée du fond vers la piste, creusée entre ses mâts, son lambrequin. */
type Mast = readonly [u: number, v: number, foot: number];
function dais(b: Builder, roof: Spot, n: number, paint: (i: number) => void, mast: Paint, feet: readonly Mast[], drop = 0.07): void {
  const sag: Spot = (u, v) => { const p = roof(u, v); return [p[0], p[1] - 0.035 * Math.sin(clamp(v, 0, 1) * Math.PI) - 0.014 * Math.abs(Math.sin(u * n * Math.PI)), p[2]]; };
  cloth(b, sag, n, 4, paint);
  teeth(b, sag, n, drop, paint);
  for (const [u, v, foot] of feet) {
    const p = roof(u, v);
    mast();
    b.tube([[p[0], foot, p[2]], [p[0], p[1] + 0.05, p[2]]], 0.013, 5);
    metal(b, '#e0a24c');
    b.move(p[0], p[1] + 0.06, p[2], () => b.ball(0.022, 0.024, 0.022, { detail: 0 }));
  }
}
/** Une tente ronde de tournoi : les pans, le toit en flèche, le collier de pointes, la boule. */
function tent(b: Builder, x: number, z: number, r: number, low: number, high: number, o: { n?: number; roof: (i: number) => void; wall: (i: number) => void; tip?: string }): void {
  const { n = 10, roof, wall, tip = '#f0bd68' } = o;
  b.move(x, 0, z, () => {
    strip(b, (u, v) => on(u, r * lerp(0.98, 0.9, v), lerp(-0.1, low + 0.02, v)), n, 1, wall);
    const cone = canvas(r * 1.14, low, high, n, 0.34, 0.05);
    cloth(b, cone, n, 3, roof);
    teeth(b, cone, n, r * 0.34, (i) => roof(i + 1));
    finial(b, [0, high - 0.02, 0], r * 0.14, tip);
  });
}
/** Une guirlande de fanions entre deux points. */
function bunting(b: Builder, from: Vec3, to: Vec3, n: number, dip = 0.09, s = 0.05): void {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - dip * 4 * f * (1 - f), p[2]]; };
  b.use(ROPE, { vary: 0, snow: 0.2 }).tube(seq(6, at), 0.005, 3);
  for (let k = 0; k < n; k++) { const [p, q] = [at((k + 0.2) / n), at((k + 0.8) / n)]; const m: Vec3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - s * 1.5, (p[2] + q[2]) / 2]; striped(b, 0.012)(k); b.face([p, m, q]).face([q, m, p], 0.9); }
}
const beyond = (from: Vec3, to: Vec3): Vec3 => along(from, to, 2);
/** Une lance de joute, ses bandes, sa garde et sa pointe émoussée. */
function lance(b: Builder, from: Vec3, to: Vec3, r: number, n: number, odd: string = CREAM): void {
  const w = (f: number): number => r * lerp(1.15, 0.6, f);
  for (let k = 0; k < n; k++) { if (k % 2) b.use(odd, { vary: 0.01, snow: 0.2 }); else team(b, 0); b.tube([along(from, to, k / n), along(from, to, (k + 1) / n)], [w(k / n), w((k + 1) / n)], 6); }
  metal(b, '#e0a24c');
  upright(b, to, beyond(from, to), () => void b.lathe([[r * 0.7, -0.01], [r * 1.2, 0.008], [r * 0.9, 0.03], [0, 0.04]], 6));
  upright(b, along(from, to, 0.2), to, () => void b.lathe([[r * 2.6, 0], [r * 1.1, 0.07]], 8));
}
/** La quintaine : un mannequin qui pivote, l'écu d'un côté, le sac qui rend le coup de l'autre. Il regarde +z. */
function quintain(b: Builder, x: number, z: number, yaw: number, o: { post: Paint; helm?: string; y?: number; head?: Paint }): void {
  const { post, helm = '#aeb9bd', y = 0, head } = o;
  b.move(x, y, z, () => b.turn(yaw, () => {
    post();
    b.lathe([[0.075, -0.02], [0.07, 0.025], [0.02, 0.04], [0.018, 0.2]], 8);
    bar(b, [-0.19, 0.3, 0], [0.19, 0.3, 0], 0.024, 0.024);
    b.use('#e6c878', { vary: 0.06, snow: 0.4 }).lathe([[0.05, 0.13], [0.062, 0.18], [0.05, 0.2]], 8);
    team(b, 0);
    b.lathe([[0.052, 0.19], [0.066, 0.26], [0.06, 0.32], [0.028, 0.355]], 8);
    if (head) b.move(0, 0.42, 0, head);
    else {
      metal(b, helm);
      b.lathe([[0.03, 0.345], [0.047, 0.36], [0.05, 0.42], [0.032, 0.455], [0, 0.465]], 8);
      b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.4, 0.044, () => b.box(0.06, 0.012, 0.012, { bevel: 0 }));
      team(b, 0.02);
      for (let k = 0; k < 4; k++) b.blade([0, 0.455, -0.01], [0, 1 - k * 0.28, -0.35 - k * 0.3], 0.13, 0.05, [1, 0, 0], 0.9, 0.05);
    }
    b.move(-0.2, 0.3, 0.02, () => roundShield(b, 0.075));
    b.use(ROPE, { snow: 0.2 }).tube([[0.185, 0.3, 0], [0.185, 0.22, 0]], 0.006, 3);
    b.use('#c9a26a', { vary: 0.05, snow: 0.4 }).move(0.185, 0.18, 0, () => b.ball(0.036, 0.046, 0.036, { detail: 1 }));
  }));
}
/** Le râtelier : trois lances debout, un écu au pied. */
function rack(b: Builder, x: number, z: number, yaw: number, wood: Paint, draw: (from: Vec3, to: Vec3) => void = (p, q) => lance(b, p, q, 0.017, 6), y = 0): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    wood();
    for (const s of [-1, 1]) bar(b, [s * 0.13, -0.02, 0], [s * 0.13, 0.27, 0], 0.024, 0.024);
    for (const h of [0.1, 0.24]) bar(b, [-0.16, h, 0], [0.16, h, 0], 0.02, 0.026);
    for (const [p, q] of [[-0.08, -0.12], [0, 0.0], [0.08, 0.13]]) draw([p, 0.02, 0.05], [q, 0.72 - Math.abs(q) * 0.5, -0.05]);
    b.move(0, 0.1, 0.075, () => b.pitch(-0.25, () => roundShield(b, 0.07)));
  }));
}
/** L'entrée : deux lances géantes croisées sur leurs poteaux, l'écu et la tête de la bête à la croisée. */
function crossed(b: Builder, land: Land, o: { post: Paint; base: Paint; shield?: Paint; s?: number; odd?: string }): void {
  const { post, base, shield = () => cream(b, 0), s = 0.8, odd = CREAM } = o;
  const h = 0.36;
  both((q) => {
    b.move(q * 0.25, 0, GATE, () => { base(); loft(b, oblong(0.12, 0.12, 0.016), [[0.01, -0.28], [0.01, 0.06], [-0.012, 0.075]]); post(); b.tube([[0, 0.05, 0], [0, h, 0]], 0.03, 7); });
    lance(b, [q * 0.31, h - 0.1, GATE + q * 0.02], [-q * 0.27, h + 0.5, GATE + q * 0.02], 0.03, 8, odd);
    b.move(q * 0.25, h - 0.05, GATE + 0.045, () => hanging(b, 0.11, 0.18));
  });
  b.move(0, h + 0.2, GATE + 0.045, () => {
    metal(b, '#e0a24c');
    plate(b, round(0.142, 14).map(([x, y]): Flat => [-x, y]), 0.012);
    shield();
    b.move(0, 0, 0.012, () => plate(b, round(0.12, 14).map(([x, y]): Flat => [-x, y]), 0.006));
    b.move(0, 0.015, 0.07, () => carved(b, land, s));
  });
}
/** Des places régulières entre deux angles. */
const spread = (u0: number, u1: number, n: number): number[] => seq(n, (f) => lerp(u0, u1, f));
const DAIS = arc(0.5, 0.62, 0.95, 0.9, 0.665, 0.335);
const MASTS: readonly Mast[] = [[0.02, 0.04, 0], [0.98, 0.04, 0], [0.02, 0.92, 0], [0.98, 0.92, 0], [0.34, 0.92, 0.3], [0.66, 0.92, 0.3]];
/** Le pas de la porte, dalle par dalle. */
const PATH = [[0.03, 0.83, 0.085], [-0.1, 0.74, 0.07], [0.12, 0.7, 0.07], [0.0, 0.64, 0.06]] as const;

/** Prairie : le chêne peint, le dais de toile, les tentes de tournoi. */
const lists: Scheme = {
  base: (b) => {
    floor(b, FORT, [[0, 0.034, '#8fae4c'], [0.55, 0.034, '#8fae4c'], [0.8, 0.028, '#9ab858'], [0.94, 0.012, '#86a548'], [1, -0.03, '#7d9a44'], [0.985, -0.3, '#7c5f40']]);
    pen(b, '#dcb87c', () => b.use(ASHLAR[2], { vary: 0.05, snow: 0.9 }));
    slabs(b, PATH, ASHLAR, 0.024);
    for (let k = 0; k < 9; k++) tuft(b, on(0.08 + k * 0.105, 0.88, 0), 1.1);
  },
  walls: (b) => {
    const oak = (): void => void b.use(OAK, { vary: 0.04, snow: 0.3 });
    for (const [p, q] of [[0.062, 0.225], [0.775, 0.938]]) { slashed(b, 0.8, 0.055, 0.175, p, q, 11, oak); posts(b, 0.8, 0.23, spread(p, q, 4), oak); }
    stand(b, { riser: (k) => b.use(k % 2 ? OAK : '#7d5539', { vary: 0.04, snow: 0.2 }), seat: () => b.use('#c39a63', { vary: 0.05, snow: 0.7 }) });
    cushions(b, 13, ['#e7c65c', '#6fa7a0', CREAM]);
    escutcheons(b, () => b.use(OAK, { vary: 0.04, snow: 0.3 }));
  },
  roof: (b) => {
    dais(b, DAIS, 11, striped(b), () => b.use(OAK, { vary: 0.03, snow: 0.3 }), MASTS);
    for (const u of [0.285, 0.715]) { const [x, , z] = on(u, 0.72); tent(b, x, z, 0.165, 0.27, 0.72, { roof: striped(b), wall: (i) => (i % 2 ? team(b, 0) : cream(b, 0)) }); }
  },
  trade: (b) => {
    crossed(b, 'meadow', { post: () => b.use(OAK, { vary: 0.03, snow: 0.3 }), base: () => b.use(ASHLAR[1], { vary: 0.04, snow: 0.5 }) });
    quintain(b, -0.6, 0.24, Math.PI / 2, { post: () => b.use(OAK, { vary: 0.03, snow: 0.3 }) });
    rack(b, 0.6, 0.27, -1.15, () => b.use(OAK, { vary: 0.03, snow: 0.3 }));
    pennon(b, on(0.5, 0.93, 0.85), 0.42, 0.016, 0.42);
  },
  decor: (b) => {
    for (const s of [0, 1]) bunting(b, on(s ? 0.715 : 0.285, 0.72, 0.7), [s ? -0.25 : 0.25, 0.42, GATE], 9, 0.1);
    sheaf(b, 0.47, 0.05, 0.52, 1, 0.8, true);
    trough(b, -0.45, 0.5, 0.75, 0.18, () => b.use(OAK, { vary: 0.05, snow: 0.4 }), water(b), 0.03);
    for (const [u, c] of [[0.25, '#fff3d6'], [0.66, '#f2c14e'], [0.34, '#fff3d6'], [0.745, '#f2c14e']] as const) { const [x, , z] = on(u, 0.9); blooms(b, 3, (k) => [x + (k - 1) * 0.03, 0.05 + (k % 2) * 0.015, z], 0.014, [c]); }
  },
};

/** Forêt : une palissade de pieux taillés, des toits de bardeaux en flèche, un cerf de bois pour quintaine. */
const listsForest: Scheme = {
  ...lists,
  base: (b) => {
    ground(b, FORT, 0, '#7f8a45');
    pen(b, '#b98d58', () => b.use(LOGS[2], { vary: 0.06, snow: 0.9 }));
    PATH.forEach(([x, z, r], k) => b.use(k % 2 ? '#d8ad72' : CUT, { vary: 0.05, snow: 0.8 }).move(x, 0.02, z, () => b.lathe([[r * 0.8, 0], [r * 0.72, 0.018], [0, 0.02]], 9)));
    for (let k = 0; k < 7; k++) { const [x, , z] = on(0.1 + k * 0.13, 0.885); fern(b, x, z, 0.9); }
  },
  walls: (b) => {
    // La palissade : des pieux de toutes tailles, un bandeau rayé au milieu.
    for (const [p, q] of [[0.062, 0.24], [0.76, 0.938]]) {
      for (let k = 0; k < 17; k++) { const u = lerp(p, q, k / 16); pole(b, on(u, 0.82, -0.25), on(u, 0.82, 0.2 + b.random() * 0.07), 0.026, pick(b, LOGS), { around: 5, tip: 'point' }); }
      slashed(b, 0.787, 0.06, 0.14, p, q, 12, () => b.use(OAK, { vary: 0.04, snow: 0.3 }));
    }
    stand(b, { riser: (k) => b.use(LOGS[k % 3], { vary: 0.06, snow: 0.2 }), seat: () => b.use(CUT, { vary: 0.06, snow: 0.7 }) });
    cushions(b, 11, ['#6d8a3a', '#e9c98f', CREAM]);
    escutcheons(b, () => b.use(LOGS[1], { vary: 0.04, snow: 0.3 }));
  },
  roof: (b) => {
    const shingle = (mossy: number): void => void (b.random() < mossy ? b.use(pick(b, MOSS), { vary: 0.08, snow: 1 }) : b.use(pick(b, SHINGLE), { vary: 0.09, snow: 1 }));
    laid(b, DAIS, 5, 13, (row) => (row === 1 ? team(b, 0) : row === 2 ? cream(b, 0) : shingle(row > 3 ? 0.9 : 0.35)), { thick: 0.028, jag: 0.4, under: '#3a281d' });
    for (const [u, v, foot] of MASTS) { const p = DAIS(u, v); log(b, [p[0], foot - 0.05, p[2]], [p[0], p[1] - 0.01, p[2]], 0.026, LOGS[1], 6); }
    // Deux tours de bardeaux en chapeau de fée.
    for (const [u, h] of [[0.285, 0.86], [0.715, 0.74]]) {
      const [x, , z] = on(u, 0.72);
      b.move(x, 0, z, () => {
        b.use('#a4764a', { vary: 0.05, snow: 0.2 }).lathe([[0.15, -0.2], [0.145, 0.3]], 10, { smooth: false });
        for (let k = 0; k < 5; k++) { b.use(LOGS[k % 3], { vary: 0.05, snow: 0.3 }); around(b, k / 5, 0.15, -0.1, () => b.box(0.03, 0.4, 0.03, { bevel: 0 })); }
        lit(b, LAMP);
        for (const q of [0.1, -0.1, 0.5]) around(b, q, 0.152, 0.13, () => b.face(arch(0.05, 0.1, 5).map(([p, y]): Vec3 => [p, y, 0])));
        laid(b, canvas(0.215, 0.25, h, 6, 0.42, 0), 6, 9, (row) => (row === 1 ? team(b, 0) : shingle(row > 2 ? 0.45 : 0)), { thick: 0.022, jag: 0.35 });
        finial(b, [0, h - 0.03, 0], 0.02, '#e0a24c');
      });
    }
  },
  trade: (b) => {
    crossed(b, 'forest', { post: () => b.use(LOGS[1], { vary: 0.03, snow: 0.3 }), base: () => b.use('#8a8f80', { vary: 0.04, snow: 0.5 }), shield: () => b.use(MOSS[2], { vary: 0.03, snow: 0.2 }), s: 0.85 });
    quintain(b, -0.6, 0.24, Math.PI / 2, { post: () => b.use(LOGS[0], { vary: 0.03, snow: 0.3 }), head: () => carved(b, 'forest', 0.62) });
    rack(b, 0.6, 0.27, -1.15, () => b.use(LOGS[2], { vary: 0.03, snow: 0.3 }));
    pennon(b, on(0.5, 0.93, 0.85), 0.42, 0.016, 0.42);
  },
  decor: (b) => {
    pine(b, 0.8, -0.38, 0.62, 0.14, 4);
    pine(b, -0.82, -0.36, 0.8, 0.15, 4, '#3a6b3c', '#8fbb5a');
    for (const s of [0, 1]) bunting(b, on(s ? 0.715 : 0.285, 0.7, 0.62), [s ? -0.25 : 0.25, 0.42, GATE], 8, 0.09);
    for (const [x, z, s] of [[-0.5, 0.52, 1.3], [-0.45, 0.57, 0.9]] as const) mushroom(b, x, 0.015, z, s);
    basket(b, 0.46, 0.5, 0.8, '#9db552');
  },
};

/** Marais : la joute se court sur l'île et sur l'eau ; tentes de chaume sur pilotis, une barque et sa lance. */
const OAKEN = ['#5d4d3b', '#6b5742', '#4d3f31'] as const;
const OAKEN_DECK = ['#a08a66', '#8b7656', '#b19a73'] as const;
const wetPole = (b: Builder, from: Vec3, to: Vec3, t = 0.022): void => void b.use(pick(b, OAKEN), { vary: 0.05, snow: 0.3 }).tube([from, to], t, 5);
/** Le chaume peigné d'un toit : clair en haut, brun au bord. */
const thatch = (b: Builder, row: number): void => void b.use(mix('#a08a48', '#e6d48e', 0.1 + row * 0.17 + b.random() * 0.2), { vary: 0.08, snow: 1 });
const listsMarsh: Scheme = {
  ...lists,
  base: (b) => {
    mere(b, '#25514c', '#4b8468', '#6a5a3e', 0.024);
    b.move(0, 0, PADDOCK.z, () => { b.use(OAKEN[1], { vary: 0.03, snow: 0.5 }).lathe([[0.46, -0.3], [0.46, 0.05], [0.43, 0.064]], 22, { rough: 0.015 }); });
    pen(b, '#c2a26c', () => b.use('#7d9a4a', { vary: 0.05, snow: 0.8 }), 0.069);
    gangway(b, [0, 0.075, 0.55], [0, 0.025, 0.9], 0.27, OAKEN_DECK, 0.055, 7);
    for (const [u, r, n, c] of [[0.1, 0.66, 3, '#f1a0b6'], [0.9, 0.62, 3, '#ffffff'], [0.23, 0.6, 2, '#f1a0b6']] as const) { const [x, , z] = on(u, r); pads(b, x, 0.026, z, n, c, 1.15); }
  },
  walls: (b) => {
    const wet = (): void => void b.use(pick(b, OAKEN), { vary: 0.05, snow: 0.3 });
    for (const [p, q] of [[0.066, 0.2], [0.8, 0.934]]) { slashed(b, 0.81, 0.11, 0.21, p, q, 9, wet); posts(b, 0.81, 0.27, spread(p, q, 4), wet, () => b.use(DRY, { vary: 0.05, snow: 0.6 })); }
    for (const u of spread(0.35, 0.65, 6)) for (const r of [0.53, 0.87]) wetPole(b, on(u, r, -0.3), on(u, r, 0.16), 0.026);
    stand(b, { y0: 0.15, y1: 0.4, riser: (k) => b.use(OAKEN[k % 3], { vary: 0.05, snow: 0.2 }), seat: () => b.use(pick(b, OAKEN_DECK), { vary: 0.06, snow: 0.7 }) });
    cushions(b, 11, ['#f1c0cc', '#a9c97a', CREAM], { y: 0.16 });
    escutcheons(b, () => b.use(OAKEN[2], { vary: 0.04, snow: 0.3 }));
  },
  roof: (b) => {
    // Le dais de roseaux, arrondi comme un dos de loutre, le bandeau rayé au bord.
    const hood: Spot = (u, v) => { const p = DAIS(u, v); return [p[0], p[1] + 0.09 * Math.sin(clamp(v, 0, 1) * Math.PI), p[2]]; };
    laid(b, hood, 5, 12, (row) => thatch(b, row), { thick: 0.036, jag: 0.4, under: '#6b6236' });
    sash(b, hood, 0.2, 0.42, 12, 0.055, 0.1);
    for (const [u, v, foot] of MASTS) { const p = hood(u, v); wetPole(b, [p[0], foot ? foot : -0.3, p[2]], p); }
    bundle(b, seq(9, (f) => { const p = hood(1 - f, 0.97); return [p[0], p[1] + 0.02, p[2]]; }), 0.034, [0.2, 0.5, 0.8], '#d5c27a');
    for (const [u, h] of [[0.27, 0.72], [0.73, 0.8]]) {
      const [x, , z] = on(u, 0.72);
      b.move(x, 0, z, () => {
        for (let k = 0; k < 5; k++) wetPole(b, on(k / 5, 0.13, -0.3), on(k / 5, 0.13, 0.14));
        b.use(OAKEN_DECK[0], { vary: 0.05, snow: 0.8 }).lathe([[0.175, 0.1], [0.18, 0.125], [0, 0.13]], 12);
        strip(b, (p, v) => on(p, 0.13, lerp(0.12, 0.34, v)), 10, 1, striped(b));
        laid(b, canvas(0.215, 0.29, h, 6, 0.1, 0), 5, 9, (row) => thatch(b, row), { thick: 0.036, jag: 0.4, under: '#6b6236' });
        bundle(b, [[0, h - 0.07, 0], [0, h + 0.05, 0]], [0.036, 0.02], [0.5], '#d5c27a');
      });
    }
  },
  trade: (b) => {
    crossed(b, 'marsh', { post: () => b.use(OAKEN[1], { vary: 0.03, snow: 0.3 }), base: () => b.use(OAKEN[2], { vary: 0.04, snow: 0.5 }), shield: () => b.use('#7fb0a4', { vary: 0.03, snow: 0.2 }), s: 0.72 });
    quintain(b, 0.6, 0.27, -Math.PI / 2, { post: () => b.use(OAKEN[0], { vary: 0.03, snow: 0.3 }), y: 0.05 });
    // La barque de joute, sa lance couchée sur l'étrave.
    b.move(-0.6, 0.03, 0.25, () => b.turn(0.35, () => {
      const plan = seq(6, (f): Flat => [0.075 * Math.sin(f * Math.PI) ** 0.7 + 0.004, 0.24 - f * 0.48]);
      const line = [...plan, ...plan.map(([x, z]): Flat => [-x, z]).reverse()];
      team(b, 0);
      loft(b, [...line].reverse(), [[-0.02, -0.04], [0, 0.03], [0.004, 0.075]], false);
      b.use(OAKEN_DECK[2], { vary: 0.05, snow: 0.4 });
      b.face([...line].reverse().map(([x, z]): Vec3 => [x, 0.06, z]));
      cream(b, 0);
      for (const s of [-1, 1]) b.tube(plan.map(([x, z]): Vec3 => [x * s * 1.06, 0.077, z]), 0.01, 4);
      lance(b, [0.02, 0.09, -0.2], [0.0, 0.13, 0.4], 0.013, 6);
    }));
    pennon(b, on(0.5, 0.93, 0.85), 0.42, 0.016, 0.42);
  },
  decor: (b) => {
    for (const s of [0, 1]) bunting(b, on(s ? 0.73 : 0.27, 0.7, 0.62), [s ? -0.25 : 0.25, 0.42, GATE], 8, 0.09);
    for (const [u, r, s] of [[0.115, 0.88, 0.9], [0.87, 0.87, 1], [0.32, 0.89, 0.9], [0.68, 0.9, 1]]) { const [x, , z] = on(u, r); rush(b, x, z, s); }
  },
};

/** Montagne : des gradins de granit, deux tours d'ardoise, un balcon de mélèze, la neige qui reste. */
const GRANITE = ['#c8cbcd', '#b6bbbf', '#d8dad9'] as const;
const SLATES = ['#626a74', '#727b85', '#565e69'] as const;
/** L'ardoise, où la neige tient par plaques. */
const slate = (b: Builder, snowy: number): void => void (b.random() < snowy ? b.use(SNOW, { vary: 0.02, snow: 1 }) : b.use(pick(b, SLATES), { vary: 0.08, snow: 1 }));
const listsMountain: Scheme = {
  ...lists,
  base: (b) => {
    floor(b, FORT, [[0, 0.034, '#a9a596'], [0.55, 0.034, '#a9a596'], [0.8, 0.03, '#9a9d88'], [0.94, 0.012, '#849668'], [1, -0.03, '#75845a'], [0.985, -0.3, '#7d756a']]);
    pen(b, '#d8ccb2', () => b.use(GRANITE[2], { vary: 0.05, snow: 0.9 }));
    slabs(b, PATH, GRANITE, 0.024);
    for (const [x, z, r] of [[-0.66, 0.48, 0.09], [0.68, 0.46, 0.1], [0.38, 0.66, 0.06]]) drift(b, x, 0.02, z, r, 0.03);
  },
  walls: (b) => {
    const larch = (): void => void b.use(LARCH[1], { vary: 0.04, snow: 0.3 });
    for (const [p, q] of [[0.062, 0.225], [0.775, 0.938]]) {
      b.use(STONES[2], { vary: 0.03, snow: 0.4 });
      curtain(b, 0.83, 0.06, -0.25, 0.075, p, q, 7);
      blocks(b, arc(0.83, -0.02, 0.83, 0.07, p, q), 1, 0.1, () => b.use(pick(b, STONES), { vary: 0.07, snow: 0.5 }), { depth: 0.012 });
      slashed(b, 0.8, 0.085, 0.185, p, q, 11, larch);
      posts(b, 0.8, 0.235, spread(p, q, 4), larch, () => b.use(SNOW, { vary: 0.01, snow: 1 }));
    }
    stand(b, { riser: () => b.use(STONES[2], { vary: 0.05, snow: 0.4 }), seat: () => b.use(GRANITE[2], { vary: 0.05, snow: 0.9 }) });
    blocks(b, arc(0.9, -0.05, 0.9, 0.48, 0.345, 0.655), 4, 0.17, () => b.use(pick(b, STONES), { vary: 0.07, snow: 0.4 }), { depth: 0.014, share: 0.7 });
    cushions(b, 11, ['#c96f4a', '#e9e2d2', '#8fb0c0']);
  },
  roof: (b) => {
    laid(b, DAIS, 4, 12, (row) => (row === 1 ? team(b, 0) : slate(b, row > 1 ? 0.45 : 0)), { thick: 0.024, under: LARCH[1] });
    // La dentelle de bois du bord, et les mâts.
    for (let k = 0; k < 24; k++) { b.use(k % 2 ? LARCH[2] : LARCH[0], { vary: 0.04, snow: 0.3 }); const [p, q] = [DAIS(k / 24, 0.005), DAIS((k + 0.86) / 24, 0.005)]; const m: Vec3 = [(p[0] + q[0]) / 2, p[1] - 0.07, (p[2] + q[2]) / 2]; b.face([[p[0], p[1] - 0.04, p[2]], m, [q[0], q[1] - 0.04, q[2]], q, p]); }
    b.use(LARCH[1], { vary: 0.04, snow: 0.3 });
    for (const [u, v, foot] of MASTS) { const p = DAIS(u, v); b.tube([[p[0], foot, p[2]], p], 0.022, 5); }
    for (const [u, h, r] of [[0.28, 0.78, 0.15], [0.72, 0.92, 0.165]]) {
      const [x, , z] = on(u, 0.72);
      b.move(x, 0, z, () => {
        const top = h * 0.48;
        b.use(STONES[1], { vary: 0.03, snow: 0.3 }).lathe([[r * 1.06, -0.3], [r, 0.05], [r * 0.94, top]], 12, { smooth: false });
        blocks(b, drum((y) => lerp(r, r * 0.94, y / top), 0.0, top), 4, 0.1, () => b.use(pick(b, STONES), { vary: 0.07, snow: 0.3 }), { depth: 0.01, share: 0.4, closed: true });
        for (const q of [0.1, -0.1, 0.5]) around(b, q, r * 0.95, top - 0.16, () => { b.use(LARCH[1], { vary: 0.03 }); plate(b, box(0.075, 0.1), 0.012); lit(b, LAMP); b.face(box(0.05, 0.075, 0, 0.012).map(([p, y]): Vec3 => [p, y, 0.014])); });
        laid(b, canvas(r * 1.3, top - 0.03, h, 6, 0.12, 0), 5, 9, (row) => (row === 1 ? team(b, 0) : slate(b, row > 2 ? 0.6 : 0)), { thick: 0.02 });
        finial(b, [0, h - 0.03, 0], 0.02, '#e0a24c');
      });
    }
  },
  trade: (b) => {
    crossed(b, 'mountain', { post: () => b.use(LARCH[1], { vary: 0.03, snow: 0.3 }), base: () => b.use(GRANITE[1], { vary: 0.05, snow: 0.6 }), shield: () => b.use('#8fb0c0', { vary: 0.03, snow: 0.2 }), s: 0.8 });
    quintain(b, -0.6, 0.24, Math.PI / 2, { post: () => b.use(LARCH[1], { vary: 0.03, snow: 0.3 }) });
    rack(b, 0.6, 0.27, -1.15, () => b.use(LARCH[0], { vary: 0.03, snow: 0.3 }));
    pennon(b, on(0.5, 0.93, 0.85), 0.42, 0.016, 0.42);
  },
  decor: (b) => {
    crag(b, 0.0, -0.86, 0.12, 0.34, CLIFF, { steps: 2 });
    pine(b, -0.84, -0.3, 0.5, 0.12, 3);
    for (const s of [0, 1]) bunting(b, on(s ? 0.72 : 0.28, 0.7, 0.6), [s ? -0.25 : 0.25, 0.42, GATE], 8, 0.08);
    trough(b, -0.45, 0.5, 0.75, 0.18, () => b.use(GRANITE[1], { vary: 0.05, snow: 0.6 }), water(b, ICE), 0.03);
    sheaf(b, 0.47, 0.05, 0.52, 1, 0.8, true);
  },
};

/** Volcan : des ogives noires, des toiles de braise, une douve de lave entre la barrière et la piste. */
/** Une baie en ogive. */
const pointed = (w: number, h: number): Flat[] => [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.6], [w * 0.3, h * 0.84], [0, h], [-w * 0.3, h * 0.84], [-w / 2, h * 0.6]];
/** Un croissant de lave entre deux rayons, ses lèvres de basalte, une veine claire, des croûtes qui flottent. */
function moat(b: Builder, p: number, q: number, r0: number, r1: number, y = 0.046, lip = '#33272b', crusts = 5): void {
  const n = Math.max(4, Math.round((q - p) * 55));
  b.use(lip, { vary: 0.05, snow: 0.2 });
  strip(b, arc(r1 + 0.02, y - 0.004, r0 - 0.024, y - 0.004, p - 0.006, q + 0.006), n);
  lit(b, LAVA);
  strip(b, arc(r1, y, r0, y, p, q), n);
  lit(b, MOLTEN);
  strip(b, (u, v) => on(lerp(p, q, u), lerp(r0, r1, 0.5) + (v ? -1 : 1) * (r1 - r0) * 0.11 + (r1 - r0) * 0.2 * Math.sin(u * 15), y + 0.003), n + 3);
  for (let k = 0; k < crusts; k++) { const [x, , z] = on(lerp(p, q, (k + 0.3 + b.random() * 0.4) / crusts), lerp(r0, r1, 0.2 + b.random() * 0.6)); b.use('#4b3c40', { vary: 0.08, snow: 0.2 }).move(x, y + 0.004, z, () => b.lathe([[0.032, 0], [0, 0.008]], 6, { rough: 0.2, smooth: false })); }
}
const listsVolcano: Scheme = {
  ...lists,
  base: (b) => {
    cinders(b, '#7d463a', '#54484b');
    pen(b, '#a08f88', () => b.use(BASALT[0], { vary: 0.05, snow: 0.6 }));
    for (const [p, q] of [[0.075, 0.24], [0.76, 0.925]]) moat(b, p, q, 0.58, 0.735);
    slabs(b, PATH, BASALT, 0.024);
  },
  walls: (b) => {
    const black = (): void => void b.use(OBSIDIAN[2], { vary: 0.05, snow: 0.3 });
    for (const [p, q] of [[0.062, 0.24], [0.76, 0.938]]) { slashed(b, 0.81, 0.055, 0.175, p, q, 12, black); for (const u of spread(p, q, 4)) { const [x, , z] = on(u, 0.81); black(); b.move(x, 0, z, () => b.lathe([[0.03, -0.25], [0.028, 0.2], [0.042, 0.22], [0, 0.33]], 4, { smooth: false })); } }
    stand(b, { riser: () => b.use(BASALT[1], { vary: 0.05, snow: 0.3 }), seat: () => b.use(BASALT[2], { vary: 0.05, snow: 0.8 }) });
    cushions(b, 11, ['#8a2f3a', '#e8b45a', CREAM]);
    // Le mur du fond : une rangée d'ogives, une lueur dans chacune.
    for (let k = 0; k < 7; k++) around(b, lerp(0.367, 0.633, k / 6), 0.9, 0, () => { b.use(OBSIDIAN[k % 2 ? 1 : 2], { vary: 0.05, snow: 0.3 }); const h = k % 2 ? 0.86 : 1; b.box(0.05, h, 0.05, { bevel: 0 }); b.move(0, h, 0, () => { b.lathe([[0.046, -0.02], [0.03, 0.01], [0, 0.17]], 4, { smooth: false }); }); });
    lit(b, LAMP);
    for (let k = 0; k < 6; k++) around(b, lerp(0.367, 0.633, (k + 0.5) / 6), 0.904, 0.12, () => b.face(pointed(0.09, 0.27).map(([x, y]): Vec3 => [x, y, 0])));
  },
  roof: (b) => {
    const dark = (i: number): void => (i % 2 ? void b.use('#3b2f3d', { vary: 0.04, snow: 0.6 }) : team(b, 0));
    dais(b, arc(0.5, 0.62, 0.87, 0.86, 0.665, 0.335), 11, dark, () => b.use(OBSIDIAN[1], { vary: 0.03, snow: 0.3 }), MASTS.slice(0, 4), 0.09);
    for (const u of [0.285, 0.715]) { const [x, , z] = on(u, 0.72); tent(b, x, z, 0.165, 0.27, 0.86, { n: 8, roof: dark, wall: (i) => (i % 2 ? b.use('#5a4651', { vary: 0.03, snow: 0.3 }) : b.use('#a43d3a', { vary: 0.03, snow: 0.3 })), tip: '#e0a24c' }); }
  },
  trade: (b) => {
    crossed(b, 'volcano', { post: () => b.use(OBSIDIAN[1], { vary: 0.03, snow: 0.3 }), base: () => b.use(BASALT[1], { vary: 0.04, snow: 0.5 }), shield: () => b.use('#3b2f3d', { vary: 0.03, snow: 0.2 }), s: 0.85, odd: '#2f2632' });
    const isle = (x: number, z: number, r: number): void => void b.use(BASALT[0], { vary: 0.05, snow: 0.6 }).move(x, 0, z, () => b.lathe([[r * 1.04, -0.05], [r, 0.056], [0, 0.06]], 7, { smooth: false }));
    isle(-0.55, 0.42, 0.12);
    quintain(b, -0.55, 0.42, 2.0, { post: () => b.use(OBSIDIAN[2], { vary: 0.03, snow: 0.3 }), helm: '#5b5060', y: 0.045 });
    isle(0.55, 0.42, 0.15);
    rack(b, 0.55, 0.42, -0.9, () => b.use(OBSIDIAN[2], { vary: 0.03, snow: 0.3 }), (p, q) => lance(b, p, q, 0.017, 6, '#2f2632'), 0.055);
    pennon(b, on(0.5, 0.93, 0.85), 0.42, 0.016, 0.42);
  },
  decor: (b) => {
    for (const u of [0.24, 0.76]) { const [x, , z] = on(u, 0.86); b.use(OBSIDIAN[1], { vary: 0.03, snow: 0.3 }).tube([[x, -0.2, z], [x, 0.36, z]], 0.018, 5); brazier(b, x, 0.42, z, 0.055); }
    for (const s of [0, 1]) bunting(b, on(s ? 0.715 : 0.285, 0.7, 0.72), [s ? -0.25 : 0.25, 0.42, GATE], 8, 0.09);
    for (const [u, h] of [[0.32, 0.3], [0.335, 0.2], [0.68, 0.26], [0.695, 0.34]]) organ(b, u, 0.88, h, 0.05);
  },
};

/** Rivage : la tribune est un pont de navire, ses trois voiles gonflées font le dais, on jouste à la rame. */
const NAVY = '#34566b';
const PAINT = '#fbf5e8';
const listsCoast: Scheme = {
  ...lists,
  base: (b) => {
    beach(b, 6, 8);
    pen(b, '#f3e3bb', () => b.use(PEBBLES[1], { vary: 0.05, snow: 0.9 }));
    ringway(b, 0.6, 0.92, 0.05, 4, [salted(0.5), salted(0.8), salted(0.3)], -0.045, 0.045);
  },
  walls: (b) => {
    for (const [p, q] of [[0.066, 0.235], [0.765, 0.934]]) {
      slashed(b, 0.81, 0.11, 0.195, p, q, 11, () => b.use(NAVY, { vary: 0.03, snow: 0.4 }));
      posts(b, 0.81, 0.24, spread(p, q, 4), () => b.use(PAINT, { vary: 0.03, snow: 0.4 }), () => b.use(NAVY, { vary: 0.03, snow: 0.5 }), 0.026);
      net(b, (u, v) => on(lerp(p, q, u), 0.815, 0.01 + v * 0.09), 11, 1, 0);
    }
    // Le pont : des virures blanches et bleues, des lisses dorées, des hublots vers le large.
    stand(b, { riser: (k) => (k % 2 ? b.use(PAINT, { vary: 0.03, snow: 0.3 }) : b.use(NAVY, { vary: 0.03, snow: 0.3 })), seat: () => b.use('#d3b27c', { vary: 0.05, snow: 0.7 }) });
    for (const [y, c] of [[0.1, NAVY], [0.3, NAVY], [0.52, '#e0a24c']] as const) { b.use(c, { vary: 0.03, snow: 0.4 }); hoopOf(b, 0.905, y, 0.343, 0.657, 0.016, 12, 5); }
    for (const u of spread(0.38, 0.62, 5)) around(b, u, 0.9, 0.2, () => { metal(b, '#e0a24c'); plate(b, disc(0.036, 0, 8), 0.012); lit(b, SEA, 1); b.move(0, 0.01, 0.014, () => b.face(disc(0.026, 0, 8).map(([x, y]): Vec3 => [x, y, 0]))); });
    cushions(b, 11, ['#f2a893', '#7fb8c0', CREAM]);
  },
  roof: (b) => {
    // Trois voiles gonflées par le vent du large, chacune à sa vergue.
    for (const [c, h] of [[0.4, 0.98], [0.5, 1.12], [0.6, 0.98]]) {
      const sail: Spot = (u, v) => { const belly = Math.sin(clamp(v, 0, 1) * Math.PI * 0.85) * Math.cos((u - 0.5) * 2.4) * 0.13; return on(c + (0.5 - u) * 0.094, lerp(0.56, 0.87, v) - belly * 0.35, lerp(0.56, h, v) + belly * 0.75); };
      cloth(b, sail, 6, 5, striped(b, 0.01));
      b.use(OAK, { vary: 0.03, snow: 0.3 });
      b.tube([on(c, 0.89, 0.3), on(c, 0.89, h + 0.12)], 0.018, 6);
      b.tube([sail(-0.06, 1), sail(0.5, 1.01), sail(1.06, 1)], 0.014, 5);
      b.tube([sail(-0.06, 0), sail(0.5, -0.01), sail(1.06, 0)], 0.012, 5);
    }
    const blue = (i: number): void => (i % 2 ? cream(b, 0) : void b.use('#4a90a0', { vary: 0.03, snow: 0.6 }));
    for (const u of [0.285, 0.715]) { const [x, , z] = on(u, 0.72); tent(b, x, z, 0.165, 0.27, 0.68, { roof: blue, wall: (i) => blue(i + 1) }); }
  },
  trade: (b) => {
    const oar = (from: Vec3, to: Vec3): void => {
      b.use(CUT, { vary: 0.03, snow: 0.3 }).tube([from, to], 0.014, 5);
      team(b, 0);
      bar(b, along(from, to, 0.72), along(from, to, 1.02), 0.062, 0.014, [1, 0, 0]);
      cream(b, 0);
      bar(b, along(from, to, 0.78), along(from, to, 0.84), 0.064, 0.018, [1, 0, 0]);
    };
    crossed(b, 'coast', { post: () => b.use(PAINT, { vary: 0.03, snow: 0.3 }), base: () => b.use(NAVY, { vary: 0.04, snow: 0.5 }), shield: () => b.use('#7fb8c0', { vary: 0.03, snow: 0.2 }), s: 0.66 });
    quintain(b, -0.6, 0.24, Math.PI / 2, { post: () => b.use(salted(0.6), { vary: 0.03, snow: 0.3 }), helm: '#e0a24c' });
    rack(b, 0.6, 0.27, -1.15, () => b.use(NAVY, { vary: 0.03, snow: 0.3 }), oar);
    pennon(b, on(0.5, 0.89, 1.18), 0.3, 0.014, 0.4);
  },
  decor: (b) => {
    for (const s of [0, 1]) bunting(b, on(s ? 0.715 : 0.285, 0.7, 0.62), [s ? -0.25 : 0.25, 0.42, GATE], 8, 0.09);
    for (const [x, z, yaw] of [[0.45, 0.52, 0.4], [-0.44, 0.54, 2]] as const) scallop(b, x, 0.04, z, 0.07, yaw, SHELLS[yaw > 1 ? 2 : 0], 6);
    basket(b, -0.7, 0.02, 0.8, '#a9c6d3');
    const [x, , z] = on(0.13, 0.63);
    starfish(b, x, 0.04, z, 0.045, '#d8584a');
  },
};
const LISTS: Record<Land, Scheme> = { meadow: lists, forest: listsForest, marsh: listsMarsh, mountain: listsMountain, volcano: listsVolcano, coast: listsCoast };

// ----------------------------------------------------- 4 : le manège

/** La halle : une ronde de colonnes, et au fond une demi-coupole de verre grande ouverte sur la piste. */
interface Hall {
  /** Le muret et sa tablette, la fonte, le laiton, une colonne debout dans son repère. */
  plinth: Paint; lip: Paint; iron: Paint; brass: Paint; column: (h: number) => void;
  /** Les vitres d'une travée, les panneaux de la coupole (tranche, rang), sa doublure. */
  bay: (k: number) => void; pane: (i: number, j: number) => void; lining: (i: number, j: number) => void;
  /** Le profil de la coupole : rayon et hauteur, de la corniche (0) au sommet (1). */
  line?: (v: number) => Flat; gores?: number; rows?: number; rib?: number; foot?: number;
  /** Le soleil de verre au-dessus de l'ouverture : combien de rayons, d'où ils partent. */
  sun?: number; chord?: number; bulb?: string; cupola?: Paint;
}
const DRUM = 0.815;
const CORNICE = 0.45;
const dome4 = (v: number): Flat => { const t = (v * Math.PI) / 2; return [DRUM * Math.cos(t), CORNICE + 0.7 * Math.sin(t)]; };
/** Le collier du village, autour de la corniche : une bande rayée au joueur, le bas en pointes. */
function collar4(b: Builder, r: number, y0: number, y1: number, u0: number, u1: number, n: number, paint: (i: number) => void = striped(b)): void {
  for (let k = 0; k < n; k++) for (const [s, d] of [[1, 0.008], [-1, -0.012]]) {
    const [p, m, q] = [0, 0.5, 1].map((f) => lerp(u0, u1, (k + f) / n));
    const quad = [on(p, r + d, y0), on(m, r + d, y0 - (y1 - y0) * 0.75), on(q, r + d, y0), on(q, r + d, y1), on(p, r + d, y1)];
    paint(k);
    b.face(s > 0 ? quad : quad.reverse(), s > 0 ? 1 : 0.85);
  }
}
function hall(b: Builder, o: Hall): Record<'walls' | 'roof', Paint> {
  const { line = dome4, gores = 8, rows = 5, rib = 0.014, foot = 0.1, sun = 11, chord = 0.52, bulb = '#ffe2a0', cupola = o.brass } = o;
  const skin: Spot = (u, v) => { const [r, y] = line(clamp(v, 0, 1)); return on(lerp(0.25, 0.75, u), r, y); };
  const front = [0.075, 0.133, 0.192];
  const bays = 8;
  return {
    walls: () => {
      o.plinth();
      curtain(b, 0.86, 0.1, -0.3, foot, 0.062, 0.938, 26);
      o.lip();
      curtain(b, 0.874, 0.128, foot, foot + 0.022, 0.06, 0.94, 26);
      const us = [...front, ...spread(0.25, 0.75, bays), ...front.map((u) => 1 - u).reverse()];
      for (const u of us) around(b, u, DRUM, foot + 0.02, () => o.column(CORNICE - foot - 0.03));
      // Les vitres du fond, d'une colonne à l'autre.
      for (let k = 0; k < bays; k++) {
        const [p, q] = [lerp(0.25, 0.75, k / bays), lerp(0.25, 0.75, (k + 1) / bays)];
        o.bay(k);
        strip(b, arc(DRUM, foot + 0.02, DRUM, CORNICE - 0.03, p, q), 1);
        strip(b, arc(DRUM - 0.01, foot + 0.02, DRUM - 0.01, CORNICE - 0.03, q, p), 1);
        o.iron();
        for (const f of [1 / 3, 2 / 3]) { const [x, , z] = along(on(p, DRUM), on(q, DRUM), f); b.tube([[x, foot + 0.02, z], [x, CORNICE - 0.03, z]], 0.007, 4); }
        b.tube([on(p, DRUM, 0.32), on(q, DRUM, 0.32)], 0.007, 4);
      }
      // Devant, des arceaux nus et une balustrade croisée : on voit la bête de partout.
      for (const s of [0, 1]) for (let k = 0; k < 3; k++) {
        const flip = (u: number): number => (s ? 1 - u : u);
        const [p, q] = [[...front, 0.25][k], [...front, 0.25][k + 1]].map(flip);
        o.iron();
        b.tube(seq(4, (f) => on(lerp(p, q, f), DRUM, CORNICE - 0.15 + 0.1 * Math.sin(f * Math.PI) ** 0.6)), 0.011, 4);
        for (const [y0, y1] of [[foot + 0.03, 0.23], [0.23, foot + 0.03]]) b.tube([on(p, DRUM, y0), on(q, DRUM, y1)], 0.008, 4);
        b.tube([on(p, DRUM, 0.24), on(q, DRUM, 0.24)], 0.012, 5);
      }
      o.lip();
      hoopOf(b, DRUM, CORNICE - 0.005, front[0], 1 - front[0], 0.022, 28, 5);
      collar4(b, DRUM + 0.024, CORNICE - 0.05, CORNICE - 0.012, front[0], 1 - front[0], 40);
    },
    roof: () => {
      strip(b, skin, gores, rows, o.pane);
      strip(b, (u, v) => { const p = skin(1 - u, v); return [p[0] * 0.985, p[1] - 0.01, p[2] * 0.985]; }, gores, rows, o.lining);
      o.iron();
      for (let k = 0; k <= gores; k++) if (k % gores) b.tube(seq(rows, (f) => skin(k / gores, f)), rib, 4);
      for (let j = 1; j < rows; j++) b.tube(seq(gores, (f) => skin(f, j / rows)), rib * 0.7, 3);
      // Le grand arc de façade, ses ampoules, et le soleil de verre rayé.
      const rim = [...seq(rows * 2, (f) => skin(0, f)), ...seq(rows * 2, (f) => skin(1, 1 - f)).slice(1)];
      b.tube(rim, rib * 2.4, 6);
      const top = rim.slice(Math.round(chord * rows * 2), rim.length - Math.round(chord * rows * 2));
      const heart: Vec3 = [0, top[0][1], 0];
      for (let k = 0; k < sun; k++) {
        const at = (f: number): Vec3 => { const g = f * (top.length - 1); const i = Math.min(top.length - 2, Math.floor(g)); return along(top[i], top[i + 1], g - i); };
        const [p, m, q] = [at(k / sun), at((k + 0.5) / sun), at((k + 1) / sun)];
        striped(b)(k + 1);
        b.face([heart, p, m, q].map(([x, y]): Vec3 => [x, y, 0.004]).reverse());
        striped(b)(k + 1);
        b.face([heart, p, m, q].map(([x, y]): Vec3 => [x, y, -0.004]), 0.85);
      }
      o.iron();
      b.tube([top[0], top[top.length - 1]], rib * 1.5, 5);
      lit(b, bulb, 3);
      for (let k = 1; k < rim.length - 1; k++) b.move(rim[k][0], rim[k][1], rim[k][2] + rib * 2.6, () => b.ball(0.015, 0.015, 0.012, { detail: 0 }));
      // Le lanterneau.
      const y = line(1)[1];
      b.move(0, y - 0.03, -0.09, () => {
        o.iron();
        b.lathe([[0.1, -0.03], [0.1, 0.035], [0.085, 0.045]], 8, { smooth: false });
        lit(b, LAMP);
        b.lathe([[0.072, 0.04], [0.072, 0.11]], 8, { smooth: false });
        cupola();
        b.lathe([[0.112, 0.1], [0.1, 0.125], [0.075, 0.165], [0.03, 0.2], [0.012, 0.25], [0, 0.29]], 8);
      });
      pennon(b, [0, y + 0.2, -0.09], 0.34, 0.012, 0.36);
    },
  };
}
const halled = (o: (b: Builder) => Hall): Pick<Scheme, 'walls' | 'roof'> => ({ walls: (b) => hall(b, o(b)).walls(), roof: (b) => hall(b, o(b)).roof() });
/** Une colonne de fonte : sa base, son fût, son chapiteau en corolle. */
const castIron = (b: Builder, h: number, r: number, iron: Paint, band: Paint): void => {
  iron();
  b.lathe([[r * 1.7, 0], [r * 1.6, 0.03], [r, 0.045], [r * 0.85, h * 0.78]], 7);
  band();
  b.lathe([[r * 1.3, h * 0.76], [r * 1.25, h * 0.82], [r * 1.9, h * 0.97], [r * 1.9, h]], 7);
};
/** Deux piles à globe et, entre elles, un fer à cheval géant en guise de porte. */
function horseshoe(b: Builder, o: { pile: Paint; cap: Paint; shoe: Paint; globe?: string; h?: number }): void {
  const { pile: stone, cap, shoe, globe = '#ffe7b0', h = 0.27 } = o;
  both((s) => b.move(s * 0.27, 0, GATE, () => {
    stone();
    loft(b, oblong(0.13, 0.13, 0.014), [[0.012, -0.28], [0.012, 0.05], [0, 0.065], [0, h]], false);
    cap();
    loft(b, oblong(0.13, 0.13, 0.014), [[0, h], [0.02, h + 0.012], [0.02, h + 0.035], [-0.02, h + 0.055]]);
    b.lathe([[0.02, h + 0.05], [0.018, h + 0.09], [0.034, h + 0.1]], 6);
    lit(b, globe, 3);
    b.move(0, h + 0.14, 0, () => b.ball(0.046, 0.048, 0.046, { detail: 1 }));
    b.move(0, h * 0.92, 0.082, () => hanging(b, 0.1, h * 0.6));
  }));
  shoe();
  const path = seq(12, (f): Vec3 => { const a = lerp(-0.72, Math.PI + 0.72, f); return [Math.cos(a) * 0.2, 0.3 + Math.sin(a) * 0.215, GATE]; });
  b.tube([[0.2, 0.02, GATE], ...path, [-0.2, 0.02, GATE]], [0.024, 0.024, ...path.slice(1, -1).map(() => 0.034), 0.024, 0.024], 6);
  b.use(DARK, { snow: 0, vary: 0 });
  for (const k of [2, 3, 4, 8, 9, 10]) b.move(path[k][0], path[k][1], GATE + 0.033, () => b.ball(0.011, 0.011, 0.006, { detail: 0 }));
}
/** L'orgue de manège : ses tuyaux de laiton en éventail, sa caisse peinte. */
function organola(b: Builder, y: number, wood: Paint, pipe: Paint, r = 0.67): void {
  around(b, 0.5, r, y, () => b.turn(Math.PI, () => {
    wood();
    b.box(0.34, 0.1, 0.11, { bevel: 0.014 });
    cream(b, 0);
    plate(b, box(0.3, 0.05, 0, 0.026), 0.062);
    for (let k = 0; k < 9; k++) { const x = (k - 4) * 0.036; const h = 0.32 - Math.abs(k - 4) * 0.037; pipe(); b.move(x, 0.09, 0.012, () => b.lathe([[0.008, 0], [0.0155, 0.035], [0.0155, h], [0.011, h + 0.004]], 6)); }
    team(b, 0);
    for (let k = 0; k < 5; k++) b.face(round(0.016, 7).map(([p, q]): Vec3 => [-p + (k - 2) * 0.056, q + 0.051, 0.064]));
  }));
}
/** Un obstacle : deux montants, des barres rayées. */
function hurdle(b: Builder, x: number, z: number, yaw: number, post: Paint, w = 0.26, y = 0.03): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    post();
    for (const s of [-1, 1]) { bar(b, [s * w * 0.5, 0, 0], [s * w * 0.5, 0.18, 0], 0.026, 0.026); bar(b, [s * w * 0.5, 0.012, -0.05], [s * w * 0.5, 0.012, 0.05], 0.022, 0.024); }
    for (const h of [0.07, 0.14]) for (let k = 0; k < 6; k++) { striped(b)(k); b.tube([[lerp(-w / 2, w / 2, k / 6), h, 0.018], [lerp(-w / 2, w / 2, (k + 1) / 6), h, 0.018]], 0.013, 5); }
  }));
}
/** La promenade, au pied des vitres, un degré au-dessus de la piste. */
function promenade(b: Builder, y: number, face: Paint, top: Paint, r0 = 0.57, u0 = 0.262, u1 = 0.738): void {
  face();
  strip(b, arc(r0, -0.05, r0, y, u1, u0), 14);
  for (const [u, s] of [[u0, 1], [u1, -1]] as const) { const end = [on(u, r0, 0), on(u, 0.78, 0), on(u, 0.78, y), on(u, r0, y)]; b.face(s > 0 ? end : end.reverse()); }
  top();
  strip(b, arc(0.79, y, r0 - 0.012, y, u0, u1), 14);
}
/** Une plante en pot : des palmes en jet d'eau. */
function potted(b: Builder, x: number, y: number, z: number, s: number, pot: Paint, low = '#4f8f46', high = '#93c25c'): void {
  b.move(x, y, z, () => {
    pot();
    b.lathe([[0.03 * s, 0], [0.045 * s, 0.05 * s], [0.05 * s, 0.055 * s], [0.04 * s, 0.05 * s]], 7);
    for (let k = 0; k < 7; k++) { const a = k * 2.4; b.use(mix(low, high, (k % 3) / 2), { vary: 0.07, sway: 0.02, snow: 0.6 }).blade([0, 0.05 * s, 0], [Math.cos(a), 1.6 - (k % 3) * 0.4, Math.sin(a)], 0.17 * s, 0.05 * s, [Math.cos(a) * -0.3, 1, Math.sin(a) * -0.3], 0.95, 0.04, 0.05 * s); }
  });
}
/** La tête de la bête à la clef du grand arc, coulée en laiton, vue de tout le village. */
const keystone = (b: Builder, land: Land, y: number, s: number, coat = '#94601f', horn = '#eeb95a', muzzle = '#e0a24c'): void => {
  metal(b, horn);
  b.move(0, y, 0.02, () => plate(b, round(0.125, 14).map(([p, q]): Flat => [-p, q]), 0.022));
  b.move(0, y + 0.01, 0.09, () => cast(b, land, s, coat, horn, muzzle));
};
const pane4 = (b: Builder, color: string, k: number, lamp = 0.12): void => { if (b.random() < lamp) lit(b, LAMP, 3); else b.use(k % 2 ? mix(color, '#ffffff', 0.18) : color, { glow: 1, snow: 0.35, vary: 0.05 }); };

/** Prairie : fonte verte, verre clair, brique et pierre de taille. */
const manege: Scheme = {
  base: (b) => {
    floor(b, FORT, [[0, 0.034, '#cbb48c'], [0.6, 0.034, '#cbb48c'], [0.94, 0.012, '#86b04e'], [1, -0.03, '#6f9444'], [0.985, -0.3, '#7c5f40']]);
    pen(b, '#e2c394', () => b.use(DRESSED, { vary: 0.03, snow: 0.9 }));
    for (let k = 0; k < 5; k++) b.use(k % 2 ? DRESSED : '#cdb68c', { vary: 0.03, snow: 0.8 }).move(0, 0.03, 0.64 + k * 0.062, () => b.box(0.32, 0.012, 0.055, { bevel: 0 }));
  },
  ...halled((b) => ({
    plinth: () => b.use(BRICK, { vary: 0.03, snow: 0.4 }), lip: () => b.use(DRESSED, { vary: 0.02, snow: 0.7 }), iron: () => b.use(IRON, { vary: 0.02, snow: 0.4 }), brass: () => metal(b, '#d9a441'),
    column: (h) => castIron(b, h, 0.02, () => b.use(IRON, { vary: 0.02, snow: 0.3 }), () => metal(b, '#d9a441')),
    bay: (k) => pane4(b, GLASS, k, 0.3), pane: (i, j) => (j === 1 ? striped(b)(i) : pane4(b, GLASS, i + j)), lining: (i, j) => (j === 1 ? striped(b)(i) : b.use('#bfe4ee', { glow: 1, vary: 0.04, snow: 0 })),
    cupola: () => b.use(COPPER, { vary: 0.03, snow: 0.8 }),
  })),
  trade: (b) => {
    keystone(b, 'meadow', 0.98, 1.2);
    horseshoe(b, { pile: () => b.use(BRICK, { vary: 0.03, snow: 0.4 }), cap: () => b.use(DRESSED, { vary: 0.02, snow: 0.7 }), shoe: () => metal(b, '#aab4b8') });
    promenade(b, 0.09, () => b.use('#8a5238', { vary: 0.03, snow: 0.2 }), () => b.use('#c79a68', { vary: 0.05, snow: 0.5 }));
    organola(b, 0.09, () => b.use('#8f3f36', { vary: 0.03, snow: 0.2 }), () => metal(b, '#e8bd62'));
    hurdle(b, 0.57, 0.3, 1.1, () => b.use(SHELLAC, { vary: 0.02, snow: 0.4 }));
    trough(b, -0.55, 0.3, 1.1, 0.2, () => b.use(IRON, { vary: 0.03, snow: 0.4 }), water(b), 0.03);
    rug(b, 0.104, DRUM, 0.255, 0.18, 0.11, 0.022);
    rug(b, 0.896, DRUM, 0.255, 0.18, 0.11, 0.022);
  },
  decor: (b) => {
    bricksOn(b, arc(0.861, -0.03, 0.861, 0.095, 0.07, 0.93), 3, 42, KILN, 0.4);
    for (const u of [0.32, 0.42, 0.58, 0.68]) { const [x, , z] = on(u, 0.7); potted(b, x, 0.09, z, 1, () => b.use(KILN[0], { vary: 0.03, snow: 0.3 })); }
    for (let k = 0; k < 9; k++) { const u = 0.16 + k * 0.085; const [x, , z] = on(u, 0.9); shrub(b, x, 0.03, z, 0.045, 5, '#4c8a3c', '#9ccb58'); }
    blooms(b, 12, (k) => { const [x, , z] = on(0.2 + k * 0.052, 0.905); return [x, 0.065, z]; }, 0.013, ['#fff3d6', '#f2c14e', '#f7b7c4']);
  },
};

/** Forêt : une serre de bois roux et de dentelle, les fougères dedans, la vigne dessus. */
const REDWOOD = '#a2583a';
const LACE = '#f8edd4';
const manegeForest: Scheme = {
  ...manege,
  base: (b) => {
    ground(b, FORT, 0, '#8d6b44');
    pen(b, '#c49a63', () => b.use(LOGS[2], { vary: 0.05, snow: 0.9 }));
    PATH.forEach(([x, z, r], k) => b.use(k % 2 ? '#d8ad72' : CUT, { vary: 0.05, snow: 0.8 }).move(x, 0.02, z, () => b.lathe([[r * 0.85, 0], [r * 0.77, 0.018], [0, 0.02]], 9)));
    for (let k = 0; k < 8; k++) { const [x, , z] = on(0.12 + k * 0.108, 0.89); fern(b, x, z, 0.85); }
  },
  ...halled((b) => ({
    plinth: () => b.use('#76543a', { vary: 0.05, snow: 0.4 }), lip: () => b.use(LACE, { vary: 0.02, snow: 0.7 }), iron: () => b.use(REDWOOD, { vary: 0.03, snow: 0.4 }), brass: () => metal(b, '#d9a441'),
    column: (h) => { castIron(b, h, 0.024, () => b.use(REDWOOD, { vary: 0.04, snow: 0.3 }), () => b.use(LACE, { vary: 0.02, snow: 0.3 })); },
    line: (v) => [DRUM * (1 - v ** 1.7) ** 0.72, CORNICE + 0.86 * Math.sin((v * Math.PI) / 2) ** 0.92], rib: 0.017, chord: 0.58,
    bay: (k) => pane4(b, '#a7cf9e', k, 0.3), pane: (i, j) => (j === 0 ? striped(b)(i) : pane4(b, '#a7cf9e', i + j)), lining: (i, j) => (j === 0 ? striped(b)(i) : b.use('#c9e6bd', { glow: 1, vary: 0.04, snow: 0 })),
    cupola: () => b.use(SHINGLE[1], { vary: 0.05, snow: 0.9 }),
  })),
  trade: (b) => {
    keystone(b, 'forest', 1.06, 1.15);
    horseshoe(b, { pile: () => b.use(LOGS[1], { vary: 0.05, snow: 0.4 }), cap: () => b.use(LACE, { vary: 0.02, snow: 0.7 }), shoe: () => metal(b, '#c98a45') });
    promenade(b, 0.09, () => b.use(LOGS[1], { vary: 0.04, snow: 0.2 }), () => b.use('#d3a05c', { vary: 0.05, snow: 0.5 }));
    organola(b, 0.09, () => b.use('#4f7a4a', { vary: 0.03, snow: 0.2 }), () => metal(b, '#e8bd62'));
    hurdle(b, 0.57, 0.3, 1.1, () => b.use(LOGS[2], { vary: 0.04, snow: 0.4 }));
    trough(b, -0.55, 0.3, 1.1, 0.2, () => b.use('#76543a', { vary: 0.05, snow: 0.4 }), water(b, '#5fa6a0'), 0.03);
    rug(b, 0.104, DRUM, 0.255, 0.18, 0.11, 0.022);
    rug(b, 0.896, DRUM, 0.255, 0.18, 0.11, 0.022);
  },
  decor: (b) => {
    // La dentelle de bois sous le grand arc, la vigne sur la verrière, un tapis de fougères.
    const edge = (f: number): Vec3 => { const v = f < 0.5 ? f * 2 : 2 - f * 2; const [r, y] = [DRUM * (1 - v ** 1.7) ** 0.72, CORNICE + 0.86 * Math.sin((v * Math.PI) / 2) ** 0.92]; return [f < 0.5 ? r : -r, y, 0.03]; };
    b.use(LACE, { vary: 0.02, snow: 0.4 });
    for (let k = 0; k < 30; k++) { const [p, q] = [edge((k + 0.05) / 30), edge((k + 0.95) / 30)]; const m: Vec3 = [((p[0] + q[0]) / 2) * 0.9, (p[1] + q[1]) / 2 - 0.05, 0.03]; b.face([p, q, m]).face([m, q, p], 0.9); }
    for (const [f, high] of [[0.05, 0.5], [0.13, 0.75], [0.24, 0.35], [0.72, 0.4], [0.86, 0.8], [0.95, 0.55]]) for (let k = 0; k < 13; k++) { const v = 0.02 + (k / 13) * high; const p = on(0.255 + (f + 0.02 * Math.sin(k * 1.7)) * 0.49, DRUM * (1 - v ** 1.7) ** 0.72 + 0.012, CORNICE + 0.86 * Math.sin((v * Math.PI) / 2) ** 0.92); b.use(mix('#4c8a3c', '#9ccb58', b.random()), { vary: 0.08, snow: 0.9, sway: 0.01 }).leaf(p, unit([p[0], 0.5, p[2]]), 0.1, 1, 0.02, 0.36); }
    for (const u of [0.31, 0.36, 0.42, 0.58, 0.64, 0.69]) { const [x, , z] = on(u, 0.69); fern(b, x, z, 1.1, 0.09); }
    for (let k = 0; k < 14; k++) log(b, on(0.08 + k * 0.0646, 0.872, -0.2), on(0.08 + k * 0.0646, 0.872, 0.115), 0.03, LOGS[k % 3], 6);
    for (const [x, z, s] of [[-0.5, 0.52, 1.3], [-0.45, 0.57, 0.9]] as const) mushroom(b, x, 0.015, z, s);
  },
};

/** Marais : la halle est posée sur l'eau, fonte rivetée et zinc, une roue à aubes sur le flanc. */
const ZINC = ['#a7b6bb', '#97a8af', '#b6c3c6'] as const;
const PLATE = '#3c5557';
const rivets = (b: Builder, r: number, y: number, u0: number, u1: number, n: number, color = '#8fa3a6'): void => { b.use(color, { glow: 1, vary: 0, snow: 0.2 }); for (const u of spread(u0, u1, n)) b.move(...on(u, r, y), () => b.ball(0.0085, 0.0085, 0.0085, { detail: 0 })); };
const manegeMarsh: Scheme = {
  ...manege,
  base: (b) => {
    mere(b, '#27474c', '#456f6a', '#55604a', 0.02);
    b.move(0, 0, PADDOCK.z, () => { b.use(PLATE, { vary: 0.02, snow: 0.5 }).lathe([[0.47, -0.3], [0.47, 0.05], [0.44, 0.068]], 24); });
    pen(b, '#c9a873', () => b.use(ZINC[0], { glow: 1, vary: 0.03, snow: 0.8 }), 0.073);
    gangway(b, [0, 0.08, 0.54], [0, 0.03, 0.9], 0.3, ['#8d8a72', '#7c7a66', '#9b987f'], 0.02, 7);
    for (const [u, r, n, c] of [[0.12, 0.65, 4, '#f3b6b0'], [0.87, 0.62, 3, '#ffffff'], [0.2, 0.62, 3, '#f3b6b0'], [0.79, 0.66, 2, '']] as const) { const [x, , z] = on(u, r); pads(b, x, 0.022, z, n, c, 1.2); }
  },
  ...halled((b) => ({
    plinth: () => b.use(PLATE, { vary: 0.03, snow: 0.4 }), lip: () => b.use(ZINC[2], { glow: 1, vary: 0.02, snow: 0.8 }), iron: () => b.use('#4c6b6c', { vary: 0.02, snow: 0.4 }), brass: () => metal(b, '#c98a45'),
    column: (h) => { castIron(b, h, 0.026, () => b.use('#4c6b6c', { vary: 0.03, snow: 0.3 }), () => metal(b, '#c98a45')); },
    line: (v) => { const t = (v * Math.PI) / 2; return [DRUM * Math.cos(t) ** 0.8, CORNICE + 0.6 * Math.sin(t)]; }, foot: 0.11,
    bay: (k) => pane4(b, '#8fc4c0', k, 0.3),
    pane: (i, j) => (j === 1 ? striped(b)(i) : j === 0 || j === 4 ? b.use(pick(b, ZINC), { glow: 1, vary: 0.06, snow: 1 }) : pane4(b, '#8fc4c0', i + j)), lining: (i, j) => (j === 1 ? striped(b)(i) : b.use('#b9dcd6', { glow: 1, vary: 0.04, snow: 0 })),
    cupola: () => b.use(ZINC[1], { glow: 1, vary: 0.03, snow: 0.9 }),
  })),
  trade: (b) => {
    keystone(b, 'marsh', 0.9, 0.95);
    horseshoe(b, { pile: () => b.use(PLATE, { vary: 0.03, snow: 0.4 }), cap: () => b.use(ZINC[2], { glow: 1, vary: 0.02, snow: 0.8 }), shoe: () => metal(b, '#c98a45'), globe: '#c9f3d2' });
    promenade(b, 0.12, () => b.use(PLATE, { vary: 0.03, snow: 0.2 }), () => b.use('#8d8a72', { vary: 0.05, snow: 0.5 }));
    organola(b, 0.12, () => b.use('#3f7f86', { vary: 0.03, snow: 0.2 }), () => metal(b, '#d39a52'));
    // La roue à aubes : elle remonte l'eau du bassin et fait souffler l'orgue.
    around(b, 0.262, 0.9, 0.16, () => {
      const [r, w] = [0.17, 0.1];
      for (const z of [-w / 2, w / 2]) { metal(b, '#c98a45'); b.tube(seq(12, (f): Vec3 => [Math.sin(f * TAU) * r * 0.86, Math.cos(f * TAU) * r * 0.86, z]), 0.01, 4); }
      for (let k = 0; k < 10; k++) b.roll((k / 10) * TAU, () => { if (k % 2) team(b, 0); else cream(b, 0); b.move(0, r * 0.66, 0, () => b.box(0.012, r * 0.42, w * 1.1, { bevel: 0 })); });
      b.use(PLATE, { vary: 0.02 }).tube([[0, 0, -0.12], [0, 0, w * 0.75]], 0.022, 6);
      for (let k = 0; k < 5; k++) b.roll((k / 10) * TAU, () => b.box(0.014, r * 1.7, 0.014, { bevel: 0, middle: true }));
    });
    trough(b, 0.58, 0.32, -1.1, 0.18, () => b.use(PLATE, { vary: 0.05, snow: 0.4 }), () => b.use('#8fae4c', { vary: 0.08, snow: 0.6 }), 0.05, 0.11);
    b.use(PLATE, { vary: 0.04, snow: 0.4 }).move(0.58, -0.2, 0.32, () => b.box(0.05, 0.25, 0.05, { bevel: 0 }));
    rug(b, 0.104, DRUM, 0.255, 0.18, 0.11, 0.022);
    rug(b, 0.896, DRUM, 0.255, 0.18, 0.11, 0.022);
  },
  decor: (b) => {
    rivets(b, 0.864, 0.07, 0.075, 0.925, 34);
    // Les pieux à vis sous le plancher.
    for (const u of spread(0.1, 0.9, 10)) b.use('#33474a', { vary: 0.03, snow: 0.2 }).tube([on(u, 0.875, -0.3), on(u, 0.875, 0.06)], 0.026, 6);
    for (const u of [0.33, 0.43, 0.57, 0.67]) { const [x, , z] = on(u, 0.7); potted(b, x, 0.12, z, 1.05, () => b.use(ZINC[1], { glow: 1, vary: 0.03, snow: 0.3 }), '#6f8f4a', '#c4cf7a'); }
    for (const [u, r, s] of [[0.13, 0.9, 0.9], [0.86, 0.9, 1], [0.36, 0.91, 0.9], [0.71, 0.91, 1]]) { const [x, , z] = on(u, r); rush(b, x, z, s); }
  },
};

/** Montagne : des piles de granit, une flèche d'ardoise à grands pans, la neige sur ses épaules. */
const spire4 = (v: number): Flat => [DRUM * 1.04 * (1 - v) ** 0.92 + 0.06 * v, CORNICE + 0.84 * v ** 0.94];
const manegeMountain: Scheme = {
  ...manege,
  base: (b) => {
    floor(b, FORT, [[0, 0.034, '#b5b2a9'], [0.6, 0.034, '#b5b2a9'], [0.8, 0.03, GRANITE[1]], [0.94, 0.012, '#8a9a70'], [1, -0.03, '#75845a'], [0.985, -0.3, '#7d756a']]);
    pen(b, '#d8ccb2', () => b.use(GRANITE[2], { vary: 0.04, snow: 0.9 }));
    for (let k = 0; k < 5; k++) b.use(GRANITE[k % 3], { vary: 0.03, snow: 0.8 }).move(0, 0.03, 0.64 + k * 0.062, () => b.box(0.32, 0.012, 0.055, { bevel: 0 }));
  },
  ...halled((b) => ({
    plinth: () => b.use(GRANITE[1], { vary: 0.03, snow: 0.4 }), lip: () => b.use(GRANITE[2], { vary: 0.02, snow: 0.9 }), iron: () => b.use(LARCH[1], { vary: 0.03, snow: 0.4 }), brass: () => metal(b, '#d9a441'),
    column: (h) => {
      b.use(GRANITE[0], { vary: 0.05, snow: 0.4 });
      loft(b, oblong(0.075, 0.075, 0.012), [[0.012, 0], [0.012, 0.04], [0, 0.05], [0, h - 0.06]], false);
      b.use(GRANITE[2], { vary: 0.03, snow: 0.6 });
      loft(b, oblong(0.075, 0.075, 0.012), [[0, h - 0.06], [0.018, h - 0.045], [0.018, h]]);
    },
    line: spire4, gores: 8, rows: 6, rib: 0.016, chord: 0.5,
    bay: (k) => pane4(b, '#a9cde0', k, 0.4), pane: (i, j) => (j === 1 ? striped(b)(i) : slate(b, j > 2 ? 0.55 : 0.1)), lining: (i, j) => (j === 1 ? striped(b)(i) : b.use(LARCH[(i + j) % 3], { vary: 0.05, snow: 0 })),
    cupola: () => b.use(SLATES[0], { vary: 0.03, snow: 0.9 }),
  })),
  trade: (b) => {
    keystone(b, 'mountain', 0.93, 1.05);
    horseshoe(b, { pile: () => b.use(GRANITE[0], { vary: 0.04, snow: 0.4 }), cap: () => b.use(GRANITE[2], { vary: 0.02, snow: 0.9 }), shoe: () => b.use('#6c7680', { glow: 1, vary: 0.02, snow: 0.3 }) });
    promenade(b, 0.09, () => b.use(GRANITE[1], { vary: 0.03, snow: 0.2 }), () => b.use(LARCH[2], { vary: 0.05, snow: 0.5 }));
    organola(b, 0.09, () => b.use('#4f6f86', { vary: 0.03, snow: 0.2 }), () => metal(b, '#d5dde0'));
    hurdle(b, 0.57, 0.3, 1.1, () => b.use(LARCH[0], { vary: 0.03, snow: 0.4 }));
    trough(b, -0.55, 0.3, 1.1, 0.2, () => b.use(GRANITE[1], { vary: 0.03, snow: 0.5 }), water(b, ICE), 0.03);
    rug(b, 0.104, DRUM, 0.255, 0.18, 0.11, 0.022);
    rug(b, 0.896, DRUM, 0.255, 0.18, 0.11, 0.022);
  },
  decor: (b) => {
    blocks(b, arc(0.861, -0.05, 0.861, 0.095, 0.065, 0.935), 2, 0.15, () => b.use(pick(b, GRANITE), { vary: 0.06, snow: 0.5 }), { depth: 0.014 });
    // Des paquets de neige retenus par le bas du toit, des glaçons à la corniche.
    for (const u of [0.29, 0.355, 0.44, 0.53, 0.6, 0.7]) { const [r, y] = spire4(0.03); const p = on(u, r, y); drift(b, p[0], p[1], p[2], 0.075, 0.045); }
    b.use('#d9f1fa', { glow: 1, vary: 0.02, snow: 0.3 });
    for (let k = 0; k < 26; k++) { const p = on(0.27 + k * 0.0184, DRUM + 0.05, CORNICE - 0.05); const l = 0.04 + b.random() * 0.06; b.tube([p, [p[0], p[1] - l, p[2]]], [0.0085, 0.001], 3); }
    crag(b, -0.86, -0.34, 0.14, 0.42, CLIFF, { steps: 2 });
    pine(b, 0.88, -0.26, 0.5, 0.12, 3);
    for (const [x, z, r] of [[0.7, 0.55, 0.08], [-0.7, 0.55, 0.07]]) drift(b, x, 0.01, z, r);
  },
};

/** Volcan : une cloche de cuivre rouge, des vitres d'ambre, la vapeur du sol pour souffler l'orgue. */
const REDCOPPER = '#bd632a';
const manegeVolcano: Scheme = {
  ...manege,
  base: (b) => {
    cinders(b, '#8a4c3c', '#54484b');
    pen(b, '#a5938b', () => b.use(BASALT[0], { vary: 0.05, snow: 0.6 }));
    for (const [p, q] of [[0.09, 0.235], [0.765, 0.91]]) moat(b, p, q, 0.62, 0.7, 0.046, '#33272b', 2);
    for (let k = 0; k < 5; k++) b.use(k % 2 ? BASALT[2] : BASALT[1], { vary: 0.03, snow: 0.8 }).move(0, 0.03, 0.64 + k * 0.062, () => b.box(0.32, 0.012, 0.055, { bevel: 0 }));
  },
  ...halled((b) => ({
    plinth: () => b.use(LAVABRICK, { vary: 0.04, snow: 0.4 }), lip: () => b.use(BASALT[1], { vary: 0.02, snow: 0.7 }), iron: () => b.use('#3d3034', { vary: 0.02, snow: 0.4 }), brass: () => metal(b, '#e0a24c'),
    column: (h) => castIron(b, h, 0.025, () => metal(b, REDCOPPER), () => metal(b, '#e0a24c')),
    line: (v) => { const t = (v * Math.PI) / 2; return [DRUM * (Math.cos(t) ** 0.75 * 1.0 + 0.05 * Math.sin(v * Math.PI)), CORNICE + 0.7 * Math.sin(t)]; }, rib: 0.017,
    bay: (k) => (k % 2 ? lit(b, '#ffb45a', 3) : b.use('#e9a55c', { glow: 1, vary: 0.05, snow: 0.2 })),
    pane: (i, j) => (j === 1 ? striped(b)(i) : j === 2 ? (i % 2 ? lit(b, '#ffb45a', 3) : b.use('#f0b46a', { glow: 1, vary: 0.04, snow: 0.2 })) : b.use(i % 2 ? REDCOPPER : '#cf7a3c', { glow: 1, vary: 0.05, snow: 0.9 })), lining: (i, j) => (j === 1 ? striped(b)(i) : b.use('#d98a48', { glow: 1, vary: 0.05, snow: 0 })),
    bulb: '#ffb45a', cupola: () => b.use('#e0a24c', { glow: 1, vary: 0.03, snow: 0.8 }),
  })),
  trade: (b) => {
    keystone(b, 'volcano', 0.97, 1.2, '#4f8f78', '#e0682f', '#e0a24c');
    horseshoe(b, { pile: () => b.use(LAVABRICK, { vary: 0.03, snow: 0.4 }), cap: () => b.use(BASALT[1], { vary: 0.02, snow: 0.7 }), shoe: () => metal(b, REDCOPPER), globe: '#ffb45a' });
    promenade(b, 0.09, () => b.use(BASALT[1], { vary: 0.03, snow: 0.2 }), () => b.use('#9a5a48', { vary: 0.05, snow: 0.5 }));
    organola(b, 0.09, () => b.use('#3d3034', { vary: 0.03, snow: 0.2 }), () => metal(b, '#d97a3a'));
    hurdle(b, 0.52, 0.46, 0.8, () => b.use(BASALT[2], { vary: 0.03, snow: 0.4 }), 0.22);
    trough(b, -0.5, 0.47, 0.75, 0.18, () => metal(b, REDCOPPER), water(b, '#6fdccf'), 0.03);
    rug(b, 0.104, DRUM, 0.255, 0.18, 0.11, 0.022);
    rug(b, 0.896, DRUM, 0.255, 0.18, 0.11, 0.022);
  },
  decor: (b) => {
    bricksOn(b, arc(0.861, -0.03, 0.861, 0.095, 0.07, 0.93), 3, 42, ['#9a4a3e', '#74332f', '#a85c4a'], 0.4);
    // Deux conduites de cuivre montent du sol chaud, un collier rayé, un panache.
    for (const s of [0, 1]) {
      const u = s ? 0.705 : 0.295;
      const p = (r: number, y: number): Vec3 => on(u, r, y);
      metal(b, REDCOPPER);
      b.tube([p(0.93, -0.2), p(0.93, 0.5), p(0.9, 0.62), p(0.9, s ? 0.98 : 0.86)], 0.042, 8);
      metal(b, '#e0a24c');
      const top = s ? 0.98 : 0.86;
      b.move(...p(0.9, top), () => b.lathe([[0.044, -0.01], [0.062, 0.01], [0.062, 0.035], [0.04, 0.03]], 8));
      team(b, 0);
      b.tube([p(0.93, 0.3), p(0.93, 0.36)], 0.046, 8);
      const [x, , z] = on(u, 0.9);
      puff(b, x, top + 0.06, z, 1.25);
      b.move(...p(0.975, 0.18), () => b.turn(u * TAU, () => clock(b, 0.055, 0.2)));
    }
    for (const u of [0.35, 0.44, 0.56, 0.65]) { const [x, , z] = on(u, 0.7); agave(b, x, 0.09, z, 0.12, 9); }
    for (const [u, h] of [[0.16, 0.13], [0.175, 0.09], [0.85, 0.15], [0.38, 0.2], [0.62, 0.17]]) organ(b, u, 0.9, h, 0.045);
  },
};

/** Rivage : une rotonde de jetée, bois blanc et bleu, sur ses pilotis, les ampoules allumées. */
const BLUE = '#4a90a0';
const manegeCoast: Scheme = {
  ...manege,
  base: (b) => {
    beach(b, 6, 8);
    pen(b, '#f3e3bb', () => b.use(BLUE, { vary: 0.03, snow: 0.9 }));
    ringway(b, 0.58, 0.92, 0.055, 5, [PAINT, '#e4d8c0', '#f1e6d0'], -0.05, 0.05);
    for (const [p, q] of [[0.085, 0.24], [0.76, 0.915]]) { lit(b, '#8fd8d2', 1); strip(b, arc(0.74, 0.034, 0.6, 0.034, p, q), 8); lit(b, '#3fa3ad', 1); strip(b, arc(0.72, 0.036, 0.64, 0.036, p + 0.012, q - 0.012), 8); }
  },
  ...halled((b) => ({
    plinth: () => b.use(PAINT, { vary: 0.02, snow: 0.5 }), lip: () => b.use(BLUE, { vary: 0.02, snow: 0.8 }), iron: () => b.use(PAINT, { vary: 0.02, snow: 0.5 }), brass: () => metal(b, '#e0a24c'),
    column: (h) => castIron(b, h, 0.024, () => b.use(PAINT, { vary: 0.02, snow: 0.4 }), () => b.use(BLUE, { vary: 0.02, snow: 0.4 })),
    line: (v) => { const t = (v * Math.PI) / 2; return [DRUM * Math.cos(t) ** 1.25, CORNICE + 0.72 * Math.sin(t) ** 0.92 + 0.05 * v ** 6]; }, gores: 10, rib: 0.017, chord: 0.5,
    bay: (k) => pane4(b, '#8fd3d8', k, 0.3), pane: (i, j) => (j === 1 ? striped(b)(i) : j === 0 ? b.use(i % 2 ? PAINT : BLUE, { vary: 0.03, snow: 0.9 }) : pane4(b, '#8fd3d8', i + j)), lining: (i, j) => (j === 1 ? striped(b)(i) : b.use('#c9eef0', { glow: 1, vary: 0.04, snow: 0 })),
    cupola: () => b.use(BLUE, { vary: 0.03, snow: 0.8 }),
  })),
  trade: (b) => {
    keystone(b, 'coast', 0.98, 0.95, '#d8743a', '#f0b45e', '#f6d9a4');
    horseshoe(b, { pile: () => b.use(PAINT, { vary: 0.02, snow: 0.4 }), cap: () => b.use(BLUE, { vary: 0.02, snow: 0.7 }), shoe: () => metal(b, '#e0a24c') });
    promenade(b, 0.09, () => b.use(BLUE, { vary: 0.03, snow: 0.2 }), () => b.use('#e4cfa4', { vary: 0.05, snow: 0.5 }));
    organola(b, 0.09, () => b.use('#e79f86', { vary: 0.03, snow: 0.2 }), () => metal(b, '#e8bd62'));
    hurdle(b, 0.52, 0.46, 0.8, () => b.use(PAINT, { vary: 0.03, snow: 0.4 }), 0.22);
    basket(b, -0.5, 0.47, 0.95, '#a9c6d3');
    rug(b, 0.104, DRUM, 0.255, 0.18, 0.11, 0.022);
    rug(b, 0.896, DRUM, 0.255, 0.18, 0.11, 0.022);
  },
  decor: (b) => {
    // Des planches debout sur le muret, des bouées à la balustrade, les pilotis.
    for (let k = 0; k < 30; k++) { b.use(k % 2 ? BLUE : '#e8dcc6', { vary: 0.03, snow: 0.3 }); around(b, 0.08 + k * 0.029, 0.861, -0.05, () => b.face(box(0.075, 0.14).map(([x, y]): Vec3 => [x, y, 0.003]))); }
    for (const u of [0.163, 0.837]) around(b, u, DRUM + 0.028, 0.19, () => { for (let k = 0; k < 8; k++) { striped(b)(k); b.tube(seq(2, (f): Vec3 => { const a = ((k + f) / 8) * TAU; return [Math.sin(a) * 0.056, Math.cos(a) * 0.056, 0]; }), 0.019, 5); } });
    for (const u of spread(0.12, 0.88, 9)) b.use(salted(0.2), { vary: 0.04, snow: 0.3 }).tube([on(u, 0.885, -0.3), on(u, 0.885, 0.03)], 0.026, 6);
    // Un palmier penché derrière la rotonde.
    palmTree(b, [-0.8, -0.1, -0.36], [-0.86, 0.72, -0.36], 0.3);
    for (const u of [0.35, 0.44, 0.56, 0.65]) { const [x, , z] = on(u, 0.7); potted(b, x, 0.09, z, 1, () => b.use('#e79f86', { vary: 0.03, snow: 0.3 })); }
    scallop(b, 0.42, 0.05, 0.62, 0.06, 0.4, SHELLS[2], 6);
  },
};
const MANEGES: Record<Land, Scheme> = { meadow: manege, forest: manegeForest, marsh: manegeMarsh, mountain: manegeMountain, volcano: manegeVolcano, coast: manegeCoast };

// ----------------------------------------------------- 5 : la réserve

/** La rampe de béton : un ruban qui monte en tournant, sa bordure rayée, ses piliers ronds, des tanières rondes dessous. */
interface Ramp { u0?: number; u1?: number; r0?: number; r1?: number; y0?: number; y1?: number; deck: Paint; side: Paint; pier: Paint; den?: Paint; edge?: (k: number) => void }
function ramp(b: Builder, o: Ramp): void {
  const { u0 = 0.255, u1 = 0.575, r0 = 0.6, r1 = 0.8, y0 = 0.03, y1 = 0.56, deck, side, pier, den, edge = striped(b) } = o;
  const n = 18;
  const y = (f: number): number => lerp(y0, y1, f * f * (3 - 2 * f));
  const at = (r: number, d = 0) => (f: number): Vec3 => on(lerp(u0, u1, f), r, y(f) + d);
  const band = (p: (f: number) => Vec3, q: (f: number) => Vec3, paint: (k: number) => void, m = n): void => { for (let k = 0; k < m; k++) { paint(k); b.face([p(k / m), p((k + 1) / m), q((k + 1) / m), q(k / m)]); } };
  band(at(r1, 0.02), at(r0, 0.02), deck);
  side();
  band(at(r0, -0.035), at(r1, -0.035), side);
  // Les deux bordures : relevées, rayées au joueur, dehors comme dedans.
  for (const [r, s] of [[r1, 1], [r0, -1]] as const) {
    const [out, inn] = [at(r + s * 0.012, -0.04), at(r + s * 0.012, 0.06)];
    if (s > 0) band(out, inn, edge); else band(inn, out, edge);
    const [p, q] = [at(r - s * 0.012, 0.0), at(r - s * 0.012, 0.06)];
    if (s > 0) band(q, p, edge); else band(p, q, edge);
    if (s > 0) band(inn, q, edge); else band(q, inn, edge);
  }
  side();
  for (const [f, s] of [[0, 1], [1, -1]] as const) { const end = [at(r0, -0.04)(f), at(r1, -0.04)(f), at(r1, 0.03)(f), at(r0, 0.03)(f)]; b.face(s > 0 ? end : end.reverse()); }
  for (const f of [0.45, 0.62, 0.8, 0.97]) { pier(); const [x, h, z] = at((r0 + r1) / 2, -0.03)(f); b.move(x, 0, z, () => b.lathe([[0.06, -0.25], [0.04, 0.06], [0.04, h * 0.6], [0.085, h]], 7)); }
  if (!den) return;
  // Sous la rampe, un mur bombé percé de tanières rondes.
  den();
  const wall: Spot = (u, v) => { const f = lerp(1, 0.36, u); return on(lerp(u0, u1, f), r0 + 0.03, lerp(-0.1, y(f) - 0.03, v)); };
  strip(b, wall, 10);
  strip(b, (u, v) => wall(1 - u, v), 10);
  for (const f of [0.52, 0.69, 0.87]) around(b, lerp(u0, u1, f), r0 + 0.028, 0.02, () => b.turn(Math.PI, () => {
    const r = Math.min(0.105, y(f) * 0.36);
    edge(f > 0.6 && f < 0.8 ? 1 : 0);
    plate(b, disc(r * 1.22, 0.2, 12), 0.014);
    b.use(DARK, { snow: 0, vary: 0 }).move(0, r * 0.14, 0.016, () => b.face(disc(r, 0.2, 12).map(([x, q]): Vec3 => [x, q, 0])));
  }));
}
/** La tour d'observation : un pied évasé, une soucoupe, son bandeau de hublots, un néon dessous. */
interface Saucer { stem: Paint; hull: Paint; belt?: (k: number) => void; glass?: string; top: Paint; neon: string; r?: number; y?: number; foot?: number; n?: number; crest?: Paint }
function saucer(b: Builder, x: number, z: number, o: Saucer): void {
  const { stem, hull, belt = striped(b), glass = SEA, top, neon, r = 0.29, y = 0.6, foot = 0.12, n = 20, crest } = o;
  b.move(x, 0, z, () => {
    stem();
    b.lathe([[foot, -0.3], [foot * 0.9, 0.02], [foot * 0.48, y * 0.45], [foot * 0.52, y * 0.75], [foot * 1.15, y]], 12);
    hull();
    b.lathe([[foot * 1.1, y - 0.01], [r * 0.8, y + 0.04], [r, y + 0.08]], n);
    strip(b, arc(r, y + 0.08, r * 1.0, y + 0.115), n, 1, belt);
    lit(b, neon, 3);
    b.lathe([[r * 1.005, y + 0.114], [r * 1.03, y + 0.122], [r * 1.005, y + 0.13]], n);
    hull();
    b.lathe([[r * 1.0, y + 0.13], [r * 0.8, y + 0.145]], n);
    for (let k = 0; k < 14; k++) { if (k % 4 === 1) lit(b, LAMP, 3); else b.use(glass, { glow: 1, vary: 0.05, snow: 0.1 }); strip(b, arc(r * 0.8, y + 0.145, r * 0.74, y + 0.245, k / 14 + 0.004, (k + 1) / 14 - 0.004), 1); }
    b.use(SHELLAC, { vary: 0.01, snow: 0.3 });
    for (let k = 0; k < 14; k++) b.tube([on(k / 14, r * 0.805, y + 0.145), on(k / 14, r * 0.745, y + 0.245)], 0.008, 4);
    top();
    b.lathe([[r * 0.72, y + 0.24], [r * 0.95, y + 0.25], [r * 0.93, y + 0.272], [r * 0.5, y + 0.335], [r * 0.2, y + 0.36], [0, y + 0.365]], n);
    if (crest) b.move(0, y + 0.36, 0, crest);
  });
}
/** Le mât de la soucoupe : un trépied de fil, l'étoile au bout. */
const beacon = (b: Builder, h = 0.26, s = 0.085, wire: Paint = () => metal(b, CHROME)): void => {
  wire();
  for (let k = 0; k < 3; k++) b.tube([on(k / 3, 0.06, -0.01), [0, h * 0.62, 0]], 0.0075, 4);
  b.tube([[0, h * 0.3, 0], [0, h, 0]], 0.0085, 4);
  b.move(0, h, 0, () => starburst(b, s, 12));
};
/** La clôture : deux lisses fines, des boules de couleur au bout des piquets. */
function globes(b: Builder, r: number, u0: number, u1: number, n: number, colors: readonly string[], rail: Paint, h = 0.17): void {
  rail();
  for (const y of [h * 0.42, h * 0.8]) hoopOf(b, r, y, u0, u1, 0.0105, Math.max(4, Math.round((u1 - u0) * 44)), 4);
  for (let k = 0; k <= n; k++) {
    const u = lerp(u0, u1, k / n);
    rail();
    b.tube([on(u, r, -0.2), on(u, r, h)], 0.013, 4);
    if (k % 2) b.use(colors[(k >> 1) % colors.length], { vary: 0.02, snow: 0.7 }); else team(b, 0);
    b.move(...on(u, r, h + 0.024), () => b.ball(0.031, 0.031, 0.031, { detail: 1 }));
  }
}
/** Le distributeur de fourrage : un bocal plein de granulés, son socle au joueur, sa goulotte et son écuelle. */
function dispenser(b: Builder, x: number, z: number, yaw: number, o: { body: Paint; feed: readonly string[]; lid: Paint; globe?: string; y?: number }): void {
  const { body, feed, lid, globe = '#d6f1f0', y = 0 } = o;
  b.move(x, y, z, () => b.turn(yaw, () => {
    body();
    b.lathe([[0.105, -0.1], [0.1, 0.03], [0.066, 0.05], [0.072, 0.17], [0.088, 0.19]], 12);
    team(b, 0);
    b.lathe([[0.072, 0.075], [0.076, 0.145]], 12);
    b.use(globe, { glow: 1, vary: 0.02, snow: 0.2 }).move(0, 0.285, 0, () => b.ball(0.108, 0.108, 0.108, { detail: 2 }));
    for (let k = 0; k < 14; k++) { const a = k * 2.4; const v = -0.85 + ((k * 0.62) % 1) * 1.05; const q = Math.sqrt(1 - v * v) * 0.108; b.use(feed[k % feed.length], { vary: 0.05, snow: 0 }).move(Math.sin(a) * q, 0.285 + v * 0.108, Math.cos(a) * q, () => b.ball(0.024, 0.024, 0.024, { detail: 0 })); }
    lid();
    b.lathe([[0.075, 0.362], [0.08, 0.375], [0.055, 0.405], [0.014, 0.415], [0.02, 0.432], [0, 0.445]], 12);
    metal(b, CHROME);
    b.tube([[0, 0.12, 0.06], [0, 0.1, 0.12], [0, 0.065, 0.15]], [0.03, 0.028, 0.034], 7);
    b.move(0, 0, 0.19, () => { body(); b.lathe([[0.05, 0], [0.085, 0.035], [0.073, 0.036], [0.05, 0.018]], 10); b.use(feed[0], { vary: 0.08, snow: 0.2 }).lathe([[0.07, 0.03], [0, 0.045]], 9, { rough: 0.1 }); });
  }));
}
/** Un projecteur sur son mât, trois œils ronds tournés vers la piste. */
function flood(b: Builder, u: number, r: number, h: number, pole5: Paint, cap: Paint): void {
  around(b, u, r, 0, () => b.turn(Math.PI, () => {
    pole5();
    b.tube([[0, -0.2, 0], [0, h, 0]], [0.019, 0.012], 6);
    b.tube([[-0.075, h, 0.012], [0.075, h, 0.012]], 0.011, 4);
    for (const k of [-1, 0, 1]) b.move(k * 0.07, h + 0.02, 0.02, () => b.pitch(0.95, () => {
      cap();
      b.pitch(Math.PI / 2, () => b.lathe([[0.014, -0.045], [0.034, -0.015], [0.038, 0.02]], 8));
      lit(b, '#fff0bf', 3);
      b.face(round(0.034, 8).map(([p, q]): Vec3 => [-p, q, 0.017]));
    }));
  }));
}
/** L'entrée : une arche en boomerang peinte par bandes, la tête émaillée au milieu, l'étoile sur une corne. */
function boomerang(b: Builder, land: Land, o: { leg: (k: number) => void; badge: Paint; ring: Paint; s?: number; star?: boolean; h?: number }): void {
  const { leg, badge, ring: hoop, s = 0.8, star = true, h = 0.56 } = o;
  const path = (f: number): Vec3 => [lerp(-0.31, 0.31, f), h * (1 - Math.abs(2 * f - 1) ** 2.6), GATE + 0.02];
  for (let k = 0; k < 10; k++) { leg(k); const w = (f: number): number => 0.026 + 0.024 * (1 - Math.abs(2 * f - 1)); b.tube([path(k / 10), path((k + 0.5) / 10), path((k + 1) / 10)], [w(k / 10), w((k + 0.5) / 10), w((k + 1) / 10)], 6); }
  b.move(0, h + 0.015, GATE + 0.065, () => {
    hoop();
    plate(b, round(0.138, 16).map(([x, y]): Flat => [-x, y]), 0.014);
    badge();
    b.move(0, 0, 0.014, () => plate(b, round(0.116, 16).map(([x, y]): Flat => [-x, y]), 0.006));
    b.move(0, 0.01, 0.07, () => carved(b, land, s, 1));
  });
  if (star) { metal(b, CHROME); b.tube([[0.27, 0.2, GATE + 0.02], [0.33, h + 0.12, GATE + 0.02]], 0.009, 4); b.move(0.33, h + 0.13, GATE + 0.02, () => starburst(b, 0.085, 11)); }
}
/** Le sol poli : la dalle, un ruban de couleur autour de la piste, la pelouse au bord. */
function polished(b: Builder, stone: string, ribbon: string, lawn: string, bank = '#7c5f40'): void {
  floor(b, FORT, [[0, 0.034, stone], [0.6, 0.034, stone], [0.655, 0.035, ribbon], [0.86, 0.033, mix(stone, '#ffffff', 0.2)], [0.875, 0.018, mix(stone, '#8a7a60', 0.4)], [0.96, 0.012, lawn], [1, -0.03, mix(lawn, '#5d6b30', 0.4)], [0.985, -0.3, bank]], 32);
}
/** Le dallage de l'entrée : des bandes de couleur qui s'élargissent. */
const welcome = (b: Builder, colors: readonly string[], y = 0.036): void => { for (let k = 0; k < 5; k++) b.use(colors[k % colors.length], { vary: 0.02, snow: 0.8 }).move(0, y, 0.61 + k * 0.066, () => b.box(0.26 + k * 0.018, 0.01, 0.06, { bevel: 0 })); };
const PINK = '#f3b6b0';
const LEMON = '#f6dc8f';

/** Prairie : béton crème et menthe, moutarde et corail, la pelouse tondue. */
const reserve: Scheme = {
  base: (b) => {
    polished(b, TERRAZZO, MINT, '#8fb552');
    pen(b, '#ecd0a0', () => b.use(SHELLAC, { vary: 0.02, snow: 0.9 }));
    welcome(b, [MUSTARD, SHELLAC, '#e98f6a']);
    for (let k = 0; k < 5; k++) tuft(b, on(0.18 + k * 0.16, 0.875, 0), 1);
  },
  walls: (b) => {
    ramp(b, { deck: () => b.use('#f0b48c', { vary: 0.02, snow: 0.9 }), side: () => b.use(SHELLAC, { vary: 0.015, snow: 0.3 }), pier: () => b.use(SHELLAC, { vary: 0.015, snow: 0.2 }), den: () => b.use(MINT, { vary: 0.02, snow: 0.2 }) });
    const rail = (): void => metal(b, CHROME);
    globes(b, 0.8, 0.062, 0.235, 5, [MUSTARD, MINT, '#e98f6a'], rail);
    globes(b, 0.8, 0.7, 0.938, 7, [MUSTARD, MINT, '#e98f6a'], rail);
  },
  roof: (b) => {
    saucer(b, -0.42, -0.45, { stem: () => b.use(SHELLAC, { vary: 0.015, snow: 0.3 }), hull: () => b.use(SHELLAC, { vary: 0.015, snow: 0.7 }), top: () => b.use(MINT, { vary: 0.02, snow: 0.9 }), neon: '#ff9d7a', crest: () => beacon(b) });
  },
  trade: (b) => {
    boomerang(b, 'meadow', { leg: striped(b), badge: () => b.use(MINT, { glow: 1, vary: 0.01, snow: 0.2 }), ring: () => metal(b, CHROME) });
    dispenser(b, 0.6, 0.24, -1.2, { body: () => b.use(SHELLAC, { vary: 0.01, snow: 0.4 }), feed: ['#e7c65c', '#d98a4a', '#8fb04a', '#f3e3b0'], lid: () => b.use(MUSTARD, { vary: 0.02, snow: 0.7 }) });
    for (const u of [0.24, 0.79]) flood(b, u, 0.86, 0.66, () => metal(b, CHROME), () => b.use(MUSTARD, { vary: 0.02, snow: 0.6 }));
    rug(b, 0.115, 0.8, 0.14, 0.18, 0.11, 0.018);
    rug(b, 0.885, 0.8, 0.14, 0.18, 0.11, 0.018);
    trough(b, -0.6, 0.26, 1.25, 0.24, () => b.use(SEA, { vary: 0.02, snow: 0.5 }), water(b, '#bfeef0'), 0.03);
  },
  decor: (b) => {
    for (const [u, r, s] of [[0.31, 0.86, 0.07], [0.66, 0.86, 0.075], [0.72, 0.72, 0.06], [0.75, 0.66, 0.045]]) { const [x, , z] = on(u, r); shrub(b, x, 0.05, z, s, 7, '#5f9a45', '#b7d866'); }
    tree(b, -0.74, -0.02, 0.3, 0.13, 7);
    const [x, , z] = on(0.68, 0.72);
    b.use(SHELLAC, { vary: 0.02, snow: 0.6 }).move(x, 0, z, () => b.lathe([[0.075, -0.05], [0.085, 0.07], [0.07, 0.07]], 10));
    blooms(b, 6, (k) => [x + Math.sin(k * 2.4) * 0.05, 0.085, z + Math.cos(k * 2.4) * 0.05], 0.021, ['#e98f6a', LEMON, '#ffffff']);
  },
};

/** Forêt : la soucoupe est un chapeau de champignon, la rampe un chemin de teck entre les pins. */
const reserveForest: Scheme = {
  ...reserve,
  base: (b) => {
    polished(b, '#d9c39a', '#7fa860', '#7d9a44', '#6b4f36');
    pen(b, '#cfa26a', () => b.use(TEAK, { vary: 0.04, snow: 0.9 }));
    PATH.forEach(([x, z, r], k) => b.use(k % 2 ? '#d8ad72' : CUT, { vary: 0.05, snow: 0.8 }).move(x, 0.032, z, () => b.lathe([[r * 0.85, 0], [r * 0.77, 0.016], [0, 0.018]], 10)));
    for (let k = 0; k < 7; k++) { const [x, , z] = on(0.16 + k * 0.115, 0.885); fern(b, x, z, 0.8); }
  },
  walls: (b) => {
    ramp(b, { deck: () => b.use(pick(b, [TEAK, '#c08a50', '#a2693a']), { vary: 0.04, snow: 0.9 }), side: () => b.use('#8a5a34', { vary: 0.03, snow: 0.3 }), pier: () => b.use('#76543a', { vary: 0.05, snow: 0.2 }), den: () => b.use('#8fae6a', { vary: 0.03, snow: 0.2 }) });
    const rail = (): void => void b.use(TEAK, { vary: 0.04, snow: 0.3 });
    globes(b, 0.8, 0.062, 0.235, 5, ['#d8452f', LEMON, '#8fbb5a'], rail);
    globes(b, 0.8, 0.7, 0.938, 7, ['#d8452f', LEMON, '#8fbb5a'], rail);
  },
  roof: (b) => {
    // Le grand champignon : pied de bois, lamelles éclairées, chapeau moucheté.
    saucer(b, -0.42, -0.45, {
      stem: () => b.use('#e9d9b8', { vary: 0.03, snow: 0.3 }), hull: () => b.use('#f3e8d4', { vary: 0.02, snow: 0.4 }), top: () => b.use('#d8452f', { vary: 0.03, snow: 0.8 }), neon: '#ffd98a', foot: 0.15,
      crest: () => {
        b.use('#d8452f', { vary: 0.03, snow: 0.9 }).lathe([[0.3, -0.13], [0.31, -0.1], [0.26, -0.01], [0.17, 0.07], [0.07, 0.11], [0, 0.118]], 20);
        b.use('#fff3df', { vary: 0.02, snow: 0.2 });
        for (const [u, r, y, s] of [[0.02, 0.24, 0.02, 0.045], [0.18, 0.17, 0.075, 0.036], [0.33, 0.25, 0.005, 0.04], [0.5, 0.15, 0.085, 0.04], [0.64, 0.24, 0.02, 0.044], [0.83, 0.18, 0.07, 0.038], [0.93, 0.08, 0.112, 0.03]]) { const p = on(u, r, y); upright(b, p, [p[0] * 1.5, p[1] + 0.12, p[2] * 1.5], () => void b.lathe([[s, -0.004], [s * 0.8, 0.012], [0, 0.018]], 8)); }
        b.move(0, 0.1, 0, () => beacon(b, 0.2, 0.07));
      },
    });
  },
  trade: (b) => {
    boomerang(b, 'forest', { leg: (k) => (k % 2 ? b.use(TEAK, { vary: 0.03, snow: 0.3 }) : team(b, 0)), badge: () => b.use('#8fbb7a', { glow: 1, vary: 0.01, snow: 0.2 }), ring: () => b.use('#8a5a34', { vary: 0.02, snow: 0.3 }), s: 0.78 });
    dispenser(b, 0.6, 0.24, -1.2, { body: () => b.use(TEAK, { vary: 0.03, snow: 0.4 }), feed: ['#7d9a44', '#b98a4e', '#c4d676', '#d8452f'], lid: () => b.use('#d8452f', { vary: 0.02, snow: 0.7 }) });
    for (const u of [0.24, 0.79]) flood(b, u, 0.86, 0.66, () => b.use('#8a5a34', { vary: 0.03, snow: 0.3 }), () => b.use('#5f9440', { vary: 0.02, snow: 0.6 }));
    rug(b, 0.115, 0.8, 0.14, 0.18, 0.11, 0.018);
    rug(b, 0.885, 0.8, 0.14, 0.18, 0.11, 0.018);
    trough(b, -0.6, 0.26, 1.25, 0.24, () => b.use('#8a5a34', { vary: 0.03, snow: 0.5 }), water(b, '#9fd8c8'), 0.03);
  },
  decor: (b) => {
    pine(b, -0.8, -0.08, 0.62, 0.13, 4);
    pine(b, 0.1, -0.88, 0.74, 0.14, 4, '#3a6b3c', '#8fbb5a');
    pine(b, 0.46, -0.76, 0.5, 0.11, 3);
    for (const [u, r, s] of [[0.69, 0.68, 2.2], [0.715, 0.74, 1.5], [0.735, 0.68, 1.1]]) { const [x, , z] = on(u, r); mushroom(b, x, 0.03, z, s, s > 2 ? '#d8452f' : '#e0913e'); }
    for (const [u, r] of [[0.3, 0.87], [0.66, 0.87]]) { const [x, , z] = on(u, r); fern(b, x, z, 1.2); }
  },
};

/** Marais : un lagon de carte postale, la soucoupe rose les pieds dans l'eau, des bouées et des flamants. */
const flamingo = (b: Builder, x: number, y: number, z: number, yaw: number, s = 1): void => {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#f08a94', { vary: 0.02, snow: 0.3 });
    b.move(0, 0.15, 0, () => b.ball(0.036, 0.034, 0.058, { detail: 1 }));
    b.tube([[0, 0.165, 0.045], [0, 0.215, 0.085], [0, 0.27, 0.06], [0, 0.285, 0.09]], [0.014, 0.0115, 0.0115, 0.018], 5);
    b.blade([0, 0.16, -0.04], [0, -0.3, -1], 0.06, 0.05, [0, 1, 0]);
    b.use('#3a2f35', { snow: 0 }).tube([[0, 0.283, 0.1], [0, 0.262, 0.12]], [0.01, 0.003], 4);
    b.use('#e9a0a0', { snow: 0.1 }).tube([[0.012, 0.13, 0], [0.012, -0.04, 0]], 0.005, 3);
    b.tube([[-0.012, 0.13, 0], [-0.012, 0.08, 0.03], [-0.004, 0.06, 0]], 0.005, 3);
  })));
};
const reserveMarsh: Scheme = {
  ...reserve,
  base: (b) => {
    mere(b, '#2f97a6', '#62c8c4', '#8fb06a', 0.024);
    b.move(0, 0, PADDOCK.z, () => { b.use(TERRAZZO, { vary: 0.02, snow: 0.6 }).lathe([[0.48, -0.3], [0.48, 0.045], [0.44, 0.06]], 26); });
    pen(b, '#f0d6a8', () => b.use(PINK, { vary: 0.02, snow: 0.9 }), 0.066);
    for (let k = 0; k < 6; k++) b.use(k % 2 ? LEMON : SHELLAC, { vary: 0.02, snow: 0.8 }).move(0, 0.05 - k * 0.004, 0.6 + k * 0.06, () => b.box(0.3, 0.026, 0.05, { bevel: 0.008 }));
    for (const [u, r, n, c] of [[0.13, 0.62, 4, '#ffffff'], [0.73, 0.62, 4, '#f3b6b0'], [0.7, 0.8, 3, '#f6dc8f']] as const) { const [x, , z] = on(u, r); pads(b, x, 0.026, z, n, c, 1.35); }
  },
  walls: (b) => {
    ramp(b, { deck: () => b.use('#f7cfc4', { vary: 0.02, snow: 0.9 }), side: () => b.use(SHELLAC, { vary: 0.015, snow: 0.3 }), pier: () => b.use(PINK, { vary: 0.015, snow: 0.2 }), den: () => b.use('#bfe6dc', { vary: 0.02, snow: 0.2 }) });
    // Des bouées pastel en collier, reliées par un cordage.
    for (const [p, q, n] of [[0.066, 0.235, 7], [0.7, 0.934, 9]] as const) {
      b.use(SHELLAC, { vary: 0.02, snow: 0.3 });
      hoopOf(b, 0.8, 0.1, p, q, 0.011, Math.round((q - p) * 44), 4);
      for (let k = 0; k <= n; k++) { const u = lerp(p, q, k / n); if (k % 2) b.use([PINK, LEMON, MINT][(k >> 1) % 3], { vary: 0.02, snow: 0.6 }); else team(b, 0); b.move(...on(u, 0.8, 0.025), () => { b.lathe([[0.03, -0.05], [0.046, 0.005], [0.038, 0.035], [0.015, 0.06], [0.015, 0.1]], 8); cream(b, 0); b.lathe([[0.047, 0.0], [0.044, 0.02]], 8); lit(b, '#fff0bf', 3); b.move(0, 0.115, 0, () => b.ball(0.02, 0.02, 0.02, { detail: 0 })); }); }
    }
  },
  roof: (b) => {
    saucer(b, -0.42, -0.45, { stem: () => b.use('#f7e3d8', { vary: 0.015, snow: 0.3 }), hull: () => b.use(PINK, { vary: 0.015, snow: 0.7 }), top: () => b.use('#f7cfc4', { vary: 0.02, snow: 0.9 }), neon: '#8ff0e0', glass: '#8fdcd6', crest: () => beacon(b) });
  },
  trade: (b) => {
    boomerang(b, 'marsh', { leg: striped(b), badge: () => b.use('#8fdcd6', { glow: 1, vary: 0.01, snow: 0.2 }), ring: () => b.use(LEMON, { vary: 0.02, snow: 0.3 }), s: 0.68 });
    b.use(TERRAZZO, { vary: 0.02, snow: 0.6 }).move(0.6, 0, 0.24, () => b.lathe([[0.17, -0.3], [0.17, 0.035], [0, 0.045]], 14));
    dispenser(b, 0.6, 0.24, -1.2, { body: () => b.use(PINK, { vary: 0.01, snow: 0.4 }), feed: ['#8fae4c', '#c4cf7a', '#f3b6b0', '#5f8f6a'], lid: () => b.use(LEMON, { vary: 0.02, snow: 0.7 }), y: 0.04 });
    for (const u of [0.24, 0.79]) flood(b, u, 0.86, 0.66, () => b.use(SHELLAC, { vary: 0.02, snow: 0.3 }), () => b.use(PINK, { vary: 0.02, snow: 0.6 }));
    for (const [x, z, yaw, s] of [[-0.62, 0.22, 0.6, 1.1], [-0.55, 0.36, 2.2, 0.95], [-0.7, 0.06, 1.4, 1]]) flamingo(b, x, 0.024, z, yaw, s);
  },
  decor: (b) => {
    for (const [u, r, s] of [[0.16, 0.88, 0.9], [0.84, 0.88, 0.9], [0.3, 0.9, 1], [0.68, 0.9, 1.1]]) { const [x, , z] = on(u, r); rush(b, x, z, s); }
    for (const [u, r, s] of [[0.665, 0.84, 0.17], [0.33, 0.87, 0.14]]) { const [x, , z] = on(u, r); agave(b, x, 0.03, z, s, 9); }
  },
};

/** Montagne : un rocher de béton pour grimper, et la nacelle d'un téléphérique qui part de la soucoupe. */
const CONCRETE = '#e6e1d6';
const reserveMountain: Scheme = {
  ...reserve,
  base: (b) => {
    polished(b, '#d5d2ca', '#8fc3dc', '#8a9a70', '#7d756a');
    pen(b, '#e2d6bd', () => b.use(CONCRETE, { vary: 0.02, snow: 0.9 }));
    welcome(b, [GRANITE[1], '#8fc3dc', GRANITE[2]]);
    for (const [u, r, s] of [[0.17, 0.87, 0.07], [0.8, 0.88, 0.08], [0.3, 0.88, 0.07]]) { const [x, , z] = on(u, r); drift(b, x, 0.01, z, s); }
  },
  walls: (b) => {
    ramp(b, { deck: () => b.use('#d9dde0', { vary: 0.02, snow: 0.9 }), side: () => b.use(CONCRETE, { vary: 0.015, snow: 0.3 }), pier: () => b.use(CONCRETE, { vary: 0.015, snow: 0.2 }), den: () => b.use('#8fc3dc', { vary: 0.02, snow: 0.2 }) });
    const rail = (): void => void b.use(LARCH[0], { vary: 0.03, snow: 0.4 });
    globes(b, 0.8, 0.062, 0.235, 5, [SNOW, '#8fc3dc', LEMON], rail);
    globes(b, 0.8, 0.7, 0.938, 7, [SNOW, '#8fc3dc', LEMON], rail);
  },
  roof: (b) => {
    saucer(b, -0.42, -0.45, {
      stem: () => b.use(CONCRETE, { vary: 0.015, snow: 0.3 }), hull: () => b.use(LARCH[0], { vary: 0.03, snow: 0.5 }), top: () => b.use(SNOW, { vary: 0.01, snow: 1 }), neon: '#9fe4ff', glass: '#a9d8ea', y: 0.6,
      crest: () => { b.use('#8fc3dc', { vary: 0.02, snow: 0.6 }).lathe([[0.09, -0.02], [0.08, 0.05], [0, 0.07]], 10); b.move(0, 0.05, 0, () => beacon(b, 0.22)); },
    });
  },
  trade: (b) => {
    boomerang(b, 'mountain', { leg: striped(b), badge: () => b.use('#8fc3dc', { glow: 1, vary: 0.01, snow: 0.2 }), ring: () => b.use(LARCH[1], { vary: 0.02, snow: 0.3 }), s: 0.76, star: false });
    dispenser(b, 0.6, 0.24, -1.2, { body: () => b.use(CONCRETE, { vary: 0.01, snow: 0.4 }), feed: ['#e7c65c', '#c98d55', '#8fb04a', '#ffffff'], lid: () => b.use(SNOW, { vary: 0.02, snow: 0.9 }) });
    for (const u of [0.24, 0.79]) flood(b, u, 0.86, 0.66, () => b.use(LARCH[1], { vary: 0.03, snow: 0.3 }), () => b.use('#8fc3dc', { vary: 0.02, snow: 0.6 }));
    rug(b, 0.115, 0.8, 0.14, 0.18, 0.11, 0.018);
    rug(b, 0.885, 0.8, 0.14, 0.18, 0.11, 0.018);
    // Le téléphérique : le pylône sur le rocher, le câble, la nacelle ronde du joueur.
    const [from, to]: Vec3[] = [[-0.42, 0.99, -0.45], [0.42, 1.06, -0.62]];
    b.use(LARCH[1], { vary: 0.03, snow: 0.4 });
    for (const s of [-1, 1]) b.tube([[to[0] + s * 0.06, 0.55, to[2]], to], 0.013, 4);
    b.use('#3a3f45', { snow: 0.2 }).tube(seq(6, (f): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - 0.16 * f * (1 - f), p[2]]; }), 0.006, 3);
    b.move(0.06, 0.995, -0.547, () => b.turn(0.2, () => {
      b.use('#3a3f45', { snow: 0.2 }).tube([[0, 0, 0], [0, -0.09, 0]], 0.008, 4);
      cream(b, 0);
      b.move(0, -0.09, 0, () => b.lathe([[0.095, -0.03], [0.07, 0], [0, 0.012]], 12));
      b.use('#a9d8ea', { glow: 1, vary: 0.03, snow: 0.1 }).move(0, -0.17, 0, () => b.lathe([[0.088, 0], [0.09, 0.055]], 12));
      team(b, 0);
      b.move(0, -0.26, 0, () => b.lathe([[0, 0], [0.06, 0.012], [0.09, 0.05], [0.092, 0.095]], 12));
    }));
  },
  decor: (b) => {
    // Le rocher : des ressauts de béton peint où le bouquetin s'exerce, au bout de la rampe.
    crag(b, 0.42, -0.62, 0.21, 0.62, ['#c2bdb2', '#b3aea3', '#d0cbc0'], { steps: 4, slim: 0.6 });
    crag(b, -0.72, 0.08, 0.13, 0.2, ['#c2bdb2', '#b3aea3'], { steps: 2 });
    pine(b, -0.82, -0.16, 0.5, 0.12, 3);
    pine(b, 0.12, -0.9, 0.46, 0.11, 3);
    trough(b, -0.57, 0.36, 1.0, 0.18, () => b.use(CONCRETE, { vary: 0.02, snow: 0.5 }), water(b, ICE), 0.03);
  },
};

/** Volcan : la tour est une lampe à lave, la rampe serpente devant un petit cratère de béton. */
const CORAL = '#ff9a7a';
const PEACH = '#ffd0a8';
const AQUAPALE = '#9fdccf';
const ONYX = '#5b5060';
const reserveVolcano: Scheme = {
  ...reserve,
  base: (b) => {
    polished(b, '#8d7a80', CORAL, '#6b4f4c', '#463a3c');
    pen(b, '#d9a98e', () => b.use(ONYX, { vary: 0.02, snow: 0.7 }));
    welcome(b, [ONYX, CORAL, PEACH]);
    moat(b, 0.715, 0.915, 0.62, 0.7, 0.045, ONYX, 3);
  },
  walls: (b) => {
    ramp(b, { deck: () => b.use(CORAL, { vary: 0.02, snow: 0.9 }), side: () => b.use('#e9d3c4', { vary: 0.015, snow: 0.3 }), pier: () => b.use(ONYX, { vary: 0.02, snow: 0.2 }), den: () => b.use(AQUAPALE, { vary: 0.02, snow: 0.2 }) });
    const rail = (): void => void b.use(ONYX, { vary: 0.02, snow: 0.4 });
    globes(b, 0.8, 0.062, 0.235, 5, [CORAL, AQUAPALE, PEACH], rail);
    globes(b, 0.8, 0.7, 0.938, 7, [CORAL, AQUAPALE, PEACH], rail);
  },
  roof: (b) => {
    // Le pied de la soucoupe : une ampoule de verre où montent des bulles de braise.
    saucer(b, -0.42, -0.45, { stem: () => b.use(ONYX, { vary: 0.02, snow: 0.3 }), hull: () => b.use('#f3ddcf', { vary: 0.015, snow: 0.7 }), top: () => b.use(CORAL, { vary: 0.02, snow: 0.9 }), neon: '#ffb45a', glass: AQUAPALE, y: 0.64, foot: 0.13, crest: () => beacon(b) });
    b.move(-0.42, 0, -0.45, () => {
      lit(b, '#ff8a4a', 3);
      b.lathe([[0.1, 0.1], [0.135, 0.2], [0.13, 0.36], [0.085, 0.56]], 14);
      lit(b, '#ffd27a');
      for (const [u, y, s] of [[0.06, 0.2, 0.05], [0.3, 0.3, 0.042], [0.9, 0.36, 0.045], [0.52, 0.24, 0.05], [0.72, 0.42, 0.034], [0.14, 0.45, 0.03]]) around(b, u, 0.115 - Math.max(0, y - 0.36) * 0.22, y, () => b.ball(s, s * 1.25, 0.026, { detail: 1 }));
      metal(b, CHROME);
      b.lathe([[0.15, 0.06], [0.15, 0.085], [0.105, 0.11]], 14);
    });
  },
  trade: (b) => {
    boomerang(b, 'volcano', { leg: striped(b), badge: () => b.use(ONYX, { glow: 1, vary: 0.01, snow: 0.2 }), ring: () => b.use(PEACH, { vary: 0.02, snow: 0.3 }), s: 0.85 });
    dispenser(b, 0.6, 0.24, -1.2, { body: () => b.use('#e9d3c4', { vary: 0.01, snow: 0.4 }), feed: [CORAL, '#ffbf4a', AQUAPALE, '#a4553d'], lid: () => b.use(ONYX, { vary: 0.02, snow: 0.7 }), globe: '#ffe3c4' });
    for (const u of [0.24, 0.79]) flood(b, u, 0.86, 0.66, () => b.use(ONYX, { vary: 0.02, snow: 0.3 }), () => b.use(CORAL, { vary: 0.02, snow: 0.6 }));
    rug(b, 0.115, 0.8, 0.14, 0.18, 0.11, 0.018);
    rug(b, 0.885, 0.8, 0.14, 0.18, 0.11, 0.018);
  },
  decor: (b) => {
    // Le petit cratère d'agrément, sa coulée, son panache.
    b.move(0.45, 0, -0.62, () => {
      b.use('#7a6468', { vary: 0.05, snow: 0.7 }).lathe([[0.25, -0.2], [0.23, 0.05], [0.15, 0.3], [0.1, 0.46], [0.075, 0.44], [0.05, 0.38]], 10, { smooth: false, rough: 0.05 });
      lit(b, LAVA);
      b.lathe([[0.07, 0.42], [0, 0.43]], 10);
      for (const [u, l] of [[0.93, 1], [0.05, 0.75], [0.78, 0.6]]) { const p = (f: number): Vec3 => on(u + 0.012 * Math.sin(f * 7), lerp(0.103, 0.245, f), lerp(0.462, 0.06, f ** 0.8)); b.tube(seq(5, (f) => p(f * l)), seq(5, (f) => lerp(0.024, 0.032, f)), 5); }
      puff(b, 0, 0.5, 0, 1.6);
    });
    for (const [u, r, s] of [[0.66, 0.86, 0.17], [0.31, 0.88, 0.14], [0.9, 0.87, 0.1]]) { const [x, , z] = on(u, r); agave(b, x, 0.03, z, s, 9); }
    for (const [u, h] of [[0.335, 0.2], [0.35, 0.13], [0.64, 0.18]]) organ(b, u, 0.89, h, 0.045);
  },
};

/** Rivage : le phare sert de tour, un bassin turquoise, un palmier et des parasols. */
const reserveCoast: Scheme = {
  ...reserve,
  base: (b) => {
    beach(b, 5, 6);
    pen(b, '#f6e8c4', () => b.use('#7fd0d2', { vary: 0.02, snow: 0.9 }));
    welcome(b, ['#7fd0d2', SHELLAC, '#f2a893'], 0.03);
    // Le bassin en haricot, sa margelle blanche.
    const lagoon = (g: number, y: number): Vec3[] => seq(17, (f): Vec3 => { const a = f * TAU; const r = 0.115 * g * (1 + 0.22 * Math.sin(a * 2 + 0.6)); return [-0.625 + Math.sin(a) * r * 0.8, y, 0.2 + Math.cos(a) * r * 1.45]; });
    b.use(SHELLAC, { vary: 0.02, snow: 0.7 }).face(lagoon(1.2, 0.042));
    lit(b, '#5fd0d6', 1);
    b.face(lagoon(1.0, 0.046));
    lit(b, '#b5f0ea', 1);
    b.face(lagoon(0.55, 0.049));
  },
  walls: (b) => {
    ramp(b, { deck: () => b.use('#7fd0d2', { vary: 0.02, snow: 0.9 }), side: () => b.use(SHELLAC, { vary: 0.015, snow: 0.3 }), pier: () => b.use(SHELLAC, { vary: 0.015, snow: 0.2 }), den: () => b.use('#f6c9b4', { vary: 0.02, snow: 0.2 }) });
    const rail = (): void => void b.use(PAINT, { vary: 0.02, snow: 0.4 });
    globes(b, 0.8, 0.062, 0.235, 5, ['#f2a893', '#7fd0d2', LEMON], rail);
    globes(b, 0.8, 0.7, 0.938, 7, ['#f2a893', '#7fd0d2', LEMON], rail);
  },
  roof: (b) => {
    // Le phare : une tour à bandes, la soucoupe en passerelle de paquebot, la lanterne au sommet.
    saucer(b, -0.42, -0.45, {
      stem: () => b.use(PAINT, { vary: 0.015, snow: 0.3 }), hull: () => b.use(PAINT, { vary: 0.015, snow: 0.7 }), top: () => b.use('#7fd0d2', { vary: 0.02, snow: 0.9 }), neon: '#ffe08a', glass: '#8fdcdc', r: 0.27, foot: 0.14,
      crest: () => {
        b.use(PAINT, { vary: 0.02, snow: 0.4 }).lathe([[0.1, -0.03], [0.085, 0.1], [0.105, 0.11], [0.105, 0.13], [0.06, 0.135]], 12);
        lit(b, '#fff0a8', 3);
        b.lathe([[0.058, 0.13], [0.058, 0.23]], 8, { smooth: false });
        team(b, 0);
        b.lathe([[0.09, 0.225], [0.07, 0.26], [0.02, 0.3], [0, 0.335]], 12);
      },
    });
    b.move(-0.42, 0, -0.45, () => { for (const [y, r] of [[0.1, 0.108], [0.3, 0.073]]) { team(b, 0); b.lathe([[r + 0.012, y], [r - 0.004, y + 0.09]], 14); } });
  },
  trade: (b) => {
    boomerang(b, 'coast', { leg: striped(b), badge: () => b.use('#7fd0d2', { glow: 1, vary: 0.01, snow: 0.2 }), ring: () => b.use('#f2a893', { vary: 0.02, snow: 0.3 }), s: 0.64 });
    dispenser(b, 0.6, 0.24, -1.2, { body: () => b.use(PAINT, { vary: 0.01, snow: 0.4 }), feed: ['#a9c6d3', '#f2a893', '#7fb8c0', '#fbeadb'], lid: () => b.use('#f2a893', { vary: 0.02, snow: 0.7 }) });
    for (const u of [0.24, 0.79]) flood(b, u, 0.86, 0.66, () => b.use(PAINT, { vary: 0.02, snow: 0.3 }), () => b.use('#f2a893', { vary: 0.02, snow: 0.6 }));
    rug(b, 0.115, 0.8, 0.14, 0.18, 0.11, 0.018);
    rug(b, 0.885, 0.8, 0.14, 0.18, 0.11, 0.018);
  },
  decor: (b) => {
    palmTree(b, [-0.8, -0.1, -0.08], [-0.86, 0.62, -0.12], 0.27);
    palmTree(b, [0.34, -0.1, -0.86], [0.4, 0.78, -0.88], 0.29);
    // Un parasol au bord du bassin, un autre sur le sable.
    for (const [x, z, h, r] of [[-0.68, 0.46, 0.3, 0.14], [0.72, 0.02, 0.34, 0.13]]) b.move(x, 0, z, () => b.roll(x > 0 ? -0.12 : 0.14, () => { b.use(PAINT, { snow: 0.2 }).tube([[0, -0.1, 0], [0, h + 0.05, 0]], 0.0095, 5); const top = canvas(r, h - 0.05, h + 0.045, 8, -0.32, 0.02); cloth(b, top, 8, 3, striped(b)); }));
    scallop(b, 0.46, 0.05, 0.56, 0.06, 0.4, SHELLS[2], 6);
    starfish(b, -0.44, 0.045, 0.56, 0.04, '#d8584a');
  },
};
/** Un palmier penché : le tronc, ses huit palmes qui retombent. */
function palmTree(b: Builder, foot: Vec3, top: Vec3, s: number): void {
  b.use('#a8835a', { vary: 0.06, snow: 0.4 }).tube(seq(4, (f): Vec3 => { const p = along(foot, top, f); return [p[0] + 0.05 * Math.sin(f * Math.PI), p[1], p[2]]; }), [0.04, 0.032, 0.028, 0.025, 0.03], 7);
  for (let k = 0; k < 8; k++) { const a = k * 0.785; b.use(k % 2 ? '#5f9a4a' : '#86b85a', { vary: 0.06, sway: 0.03, snow: 0.7 }).blade(top, [Math.cos(a), 0.6, Math.sin(a)], s, s * 0.32, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.95, 0.03, s * 0.75); }
}
const RESERVES: Record<Land, Scheme> = { meadow: reserve, forest: reserveForest, marsh: reserveMarsh, mountain: reserveMountain, volcano: reserveVolcano, coast: reserveCoast };

// ----------------------------------------------------- 6 : le biodôme

/** Le dôme qui s'est ouvert : de grands pétales de verre, hauts au fond, couchés devant, un rang de sépales entre eux. */
interface Bloom {
  rim: Paint; lip: Paint;
  /** Le cadre d'un pétale, son verre vu de dehors, puis de la cour, sa nervure, sa lueur. */
  frame: (k: number) => void; glass: (k: number, j: number) => void; inner: (k: number, j: number) => void; vein: Paint; glow: string;
  sepal: (k: number) => void; back: Paint;
  /** `slim` : la forme du pétale ; `tall` : ce qu'il monte ; `curl` : ce qu'il se referme ; `nu` : ses facettes. */
  slim?: (v: number) => number; tall?: number; curl?: number; nu?: number; nv?: number; swell?: number;
}
const PETALS = [[0.128, 0.1, 0.17], [0.238, 0.115, 0.42], [0.36, 0.135, 0.84], [0.5, 0.15, 1.12], [0.64, 0.135, 0.84], [0.762, 0.115, 0.42], [0.872, 0.1, 0.17]] as const;
const SEPALS = [[0.183, 0.075, 0.17], [0.299, 0.08, 0.32], [0.43, 0.085, 0.5], [0.57, 0.085, 0.5], [0.701, 0.08, 0.32], [0.817, 0.075, 0.17]] as const;
/** Une étoffe raide à deux faces, épaisse d'un doigt : le dehors, le dedans, le chant. */
function bract(b: Builder, skin: Spot, nu: number, nv: number, out: (i: number, j: number) => void, inn: (i: number, j: number) => void, edge: Paint, thick = 0.018): void {
  const low: Spot = (u, v) => over(skin, clamp(u, 0.001, 0.999), clamp(v, 0.001, 0.985), -thick);
  strip(b, skin, nu, nv, out);
  strip(b, (u, v) => low(1 - u, v), nu, nv, (i, j) => inn(nu - 1 - i, j));
  edge();
  for (const u of [0, 1]) for (let j = 0; j < nv; j++) { const q = [skin(u, j / nv), low(u, j / nv), low(u, (j + 1) / nv), skin(u, (j + 1) / nv)]; b.face(u ? q : q.reverse()); }
}
function bloom(b: Builder, o: Bloom): void {
  const { slim = (v) => 1 - v ** 2.6 * 0.92, tall = 1, curl = 0.1, nu = 4, nv = 7, swell = 0.19 } = o;
  o.rim();
  b.lathe([[0.875, -0.3], [0.872, 0.03], [0.85, 0.075], [0.79, 0.08], [0.775, 0.036]], 36);
  o.lip();
  b.lathe([[0.79, 0.078], [0.782, 0.088], [0.775, 0.078]], 36);
  const line = (h: number) => (v: number): Flat => [0.815 + swell * Math.min(1, 0.45 + h) * Math.sin(v * 2.1) - curl * h * v ** 3, 0.06 + h * tall * v];
  SEPALS.forEach(([u, span, h], k) => {
    const skin = petal(u, span, (v) => { const [r, y] = line(h)(v); return [r + 0.02, y]; });
    bract(b, skin, 2, 4, () => o.sepal(k), () => o.back(), o.lip, 0.02);
  });
  PETALS.forEach(([u, span, h], k) => {
    const skin = petal(u, span, line(h), slim);
    const rows = h < 0.3 ? 3 : h < 0.6 ? 5 : nv;
    const edge = (i: number, j: number): boolean => i === 0 || i === nu - 1 || j === rows - 1;
    bract(b, skin, nu, rows, (i, j) => (edge(i, j) ? o.frame(k) : j === 1 ? striped(b)(i + k) : o.glass(k, j)), (i, j) => (edge(i, j) ? o.frame(k) : j === 1 ? striped(b)(i + k) : o.inner(k, j)), o.vein);
    if (h < 0.3) return;
    // La nervure et les membrures, et la lueur qui remonte le dos.
    o.vein();
    for (let j = 2; j < rows - 1; j++) b.tube([over(skin, 1 / nu, j / rows, -0.02), over(skin, 0.5, j / rows, -0.024), over(skin, 1 - 1 / nu, j / rows, -0.02)], 0.0075, 3);
    lit(b, o.glow, 3);
    b.tube(seq(5, (f) => over(skin, 0.5, 0.22 + f * 0.72, -0.024)), [0.004, 0.0095, 0.0105, 0.0095, 0.0075, 0.003], 4);
    b.tube(seq(3, (f) => over(skin, 0.5, 0.3 + f * 0.62, 0.005)), [0.004, 0.009, 0.008, 0.003], 4);
  });
}
/** Les anneaux de lumière : le collier du village, qui flotte et penche au-dessus des pétales, un plus petit plus haut. */
function rings(b: Builder, o: { dye?: (color: string, stuff: Skin) => readonly [string, Skin]; spark: string; cap: Paint }): void {
  const draw = (): void => {
    b.move(0, 1.0, -0.42, () => b.pitch(0.2, () => b.roll(0.06, () => halo(b, 0.41, 0.04, 26))));
    b.move(0.04, 1.3, -0.5, () => b.pitch(0.3, () => b.roll(-0.12, () => halo(b, 0.18, 0.028, 16, false))));
  };
  if (o.dye) recast(b, o.dye, draw); else draw();
  for (const [x, y, z, s] of [[-0.3, 1.32, -0.2, 0.85], [0.38, 1.4, -0.3, 1], [0.02, 1.56, -0.5, 1.15]]) b.move(x, y, z, () => { lit(b, o.spark, 3); b.ball(0.027 * s, 0.038 * s, 0.027 * s, { detail: 1 }); o.cap(); b.move(0, 0.027 * s, 0, () => b.lathe([[0.029 * s, 0], [0.022 * s, 0.013 * s], [0.004, 0.022 * s], [0, 0.06 * s]], 7)); });
}
/** La barrière de lumière : deux filets qui flottent autour de la piste, tenus par des perles. */
function lightfence(b: Builder, color: string, bead: Paint, y = 0.05): void {
  b.move(0, y, PADDOCK.z, () => {
    // Ouverte devant, vers le portail.
    for (const [h, t] of [[0.06, 0.0085], [0.115, 0.0065]]) { lit(b, color, 2); hoopOf(b, 0.462, h, 0.075, 0.925, t, 24, 4); }
    for (const u of spread(0.075, 0.925, 8)) { bead(); b.move(...on(u, 0.462, 0), () => b.lathe([[0.02, -0.02], [0.012, 0.03], [0.018, 0.06], [0.01, 0.1], [0.02, 0.12], [0, 0.142]], 6)); }
  });
}
/** Le portail : un anneau debout, une lueur au-dedans, la tête de porcelaine et d'or au sommet. */
function hoopgate(b: Builder, land: Land, o: { ring: (k: number) => void; light: string; coat: Paint; horn: Paint; muzzle: Paint; s?: number; foot: Paint; r?: number }): void {
  const { ring: paint, light, coat, horn, muzzle, s = 0.95, foot, r = 0.235 } = o;
  const at = (f: number, q = r): Vec3 => { const a = f * TAU; return [Math.sin(a) * q, 0.21 + Math.cos(a) * q, GATE]; };
  for (let k = 0; k < 16; k++) { if (k === 7 || k === 8) continue; paint(k); b.tube([at(k / 16), at((k + 1) / 16)], 0.031, 8); }
  lit(b, light, 2);
  b.tube(seq(14, (f) => at(lerp(-0.41, 0.41, f), r - 0.03)), 0.009, 4);
  foot();
  for (const q of [-1, 1]) b.move(q * 0.185, 0, GATE, () => b.lathe([[0.085, -0.28], [0.08, 0.03], [0.055, 0.06], [0.03, 0.085]], 10));
  b.move(0, 0.21 + r + 0.075, GATE + 0.035, () => b.size(s, s, s, () => HEADS[land](b, { coat, horn, muzzle })));
  for (const q of [-1, 1]) b.move(q * 0.3, 0.3, GATE + 0.01, () => hanging(b, 0.1, 0.2));
}
/** Une cascade : la nappe qui glisse, le saut, la vasque ronde et son écume. */
function cascade(b: Builder, u: number, y: number, w: number, tones: readonly [deep: string, pale: string, foam: string], glow: 1 | 2 = 1, r0 = 0.74, r1 = 0.56): void {
  const line = (v: number): Flat => (v < 0.25 ? [lerp(r0, r0 - 0.07, v * 4), y - v * 0.05] : [lerp(r0 - 0.07, r1 + 0.03, (v - 0.25) / 0.75) - 0.012 * Math.sin(v * 9), lerp(y - 0.0125, 0.055, ((v - 0.25) / 0.75) ** 1.35)]);
  const skin: Spot = (p, v) => { const [r, h] = line(1 - v); return on(u + (0.5 - p) * w * (1 + (1 - v) * 0.35), r, h); };
  strip(b, skin, 5, 8, (i, j) => lit(b, i === 2 ? tones[1] : i === 1 && j > 5 ? tones[2] : i === 3 && j < 3 ? tones[2] : tones[0], glow));
  const [x, , z] = on(u, r1);
  b.move(x, 0.052, z, () => {
    lit(b, tones[0], glow);
    b.lathe([[0.115, 0], [0, 0.001]], 14);
    lit(b, tones[1], glow);
    b.move(0, 0.003, 0, () => b.lathe([[0.075, 0], [0, 0.001]], 12));
  });
  for (let k = 0; k < 4; k++) { lit(b, tones[2], glow); b.move(x + (k - 1.5) * 0.035, 0.058, z - 0.045 + (k % 2) * 0.014, () => b.ball(0.019, 0.013, 0.017, { detail: 0 })); }
}
/** Des cristaux en gerbe : cinq pans, la pointe claire. */
function shards(b: Builder, x: number, y: number, z: number, s: number, tone: string, tip: string, n = 5, glow: 0 | 1 | 3 = 1): void {
  for (let k = 0; k < n; k++) {
    const a = k * 2.4;
    const h = s * (k ? 0.55 + (k % 3) * 0.17 : 1.25);
    const lean = k ? 0.38 : 0.05;
    const top: Vec3 = [x + Math.sin(a) * (0.13 * s + lean * h), y + h, z + Math.cos(a) * (0.13 * s + lean * h)];
    upright(b, [x + Math.sin(a) * 0.13 * s, y - 0.02, z + Math.cos(a) * 0.13 * s], top, () => {
      b.use(k % 2 ? tone : mix(tone, '#ffffff', 0.2), { glow, vary: 0.06, snow: 0.4 }).lathe([[s * 0.1, 0], [s * 0.125, h * 0.7]], 5, { smooth: false });
      b.use(tip, { glow, vary: 0.03, snow: 0.6 }).lathe([[s * 0.125, h * 0.7], [0, h * 1.05]], 5, { smooth: false });
    });
  }
}
/** Le jardin d'un biodôme : la terre fine entre l'anneau de céramique et la piste. */
const garden = (b: Builder, inner: string, outer: string, rim: string): void => floor(b, FORT, [[0, 0.034, inner], [0.6, 0.04, inner], [0.8, 0.05, outer], [0.92, 0.046, outer], [0.93, 0.02, rim], [1, -0.03, rim], [0.985, -0.3, mix(rim, '#6b5a48', 0.5)]]);
/** Le perron : des marches qui flottent. */
const steps6 = (b: Builder, tone: Paint, light: string): void => { for (let k = 0; k < 3; k++) { tone(); b.move(0, 0.058 - k * 0.016, 0.665 + k * 0.1, () => b.box(0.24 + k * 0.03, 0.02, 0.078, { bevel: 0.006 })); lit(b, light, 3); b.move(0, 0.05 - k * 0.016, 0.665 + k * 0.1, () => b.box(0.2 + k * 0.03, 0.01, 0.06, { bevel: 0 })); } };

/** Prairie : céramique crème, miel et or ; un tertre fleuri, son arbre, son ruisseau. */
const biodome: Scheme = {
  base: (b) => {
    garden(b, '#8fb552', '#79a544', '#a8b57a');
    pen(b, '#ecd2a4', () => ceramic(b), 0.05);
    steps6(b, () => ceramic(b), AQUA);
  },
  walls: (b) => bloom(b, {
    rim: () => ceramic(b), lip: () => metal(b, GOLD), frame: () => ceramic(b), glass: (_, j) => b.use(j % 2 ? AQUA : '#bdeee6', { glow: 1, vary: 0.04, snow: 0.3 }), inner: (_, j) => b.use(j % 2 ? '#c6f0ea' : '#d9f7f1', { glow: 2, vary: 0.03, snow: 0 }),
    vein: () => metal(b, GOLD), glow: AMBER, sepal: () => honey(b), back: () => b.use('#d8a76c', { vary: 0.04, snow: 0.3 }),
  }),
  roof: (b) => rings(b, { spark: AMBER, cap: () => metal(b, GOLD) }),
  trade: (b) => {
    hoopgate(b, 'meadow', { ring: (k) => (k % 4 < 2 ? ceramic(b) : team(b, 0)), light: AQUA, coat: () => ceramic(b, '#fffaf0'), horn: () => metal(b, GOLD), muzzle: () => b.use('#ecd9c6', { snow: 0.3 }), foot: () => ceramic(b) });
    lightfence(b, AQUA, () => ceramic(b));
  },
  decor: (b) => {
    for (const [u, r, s, h] of [[0.43, 0.68, 0.17, 0.2], [0.56, 0.7, 0.16, 0.13]] as const) { const [x, , z] = on(u, r); b.use('#83ad48', { vary: 0.04, snow: 0.9 }).move(x, 0.03, z, () => b.lathe([[s, 0], [s * 0.85, h * 0.55], [s * 0.45, h * 0.93], [0, h]], 12, { rough: 0.05 })); }
    const [x, , z] = on(0.43, 0.68);
    tree(b, x, z, 0.2, 0.2, 16, '#5f9a45', '#b7d866', '#8d6748', 0.18);
    cascade(b, 0.53, 0.22, 0.05, ['#7fd6e0', '#b5ecee', '#ffffff']);
    for (const [u, r, s] of [[0.62, 0.68, 0.06], [0.68, 0.65, 0.05], [0.31, 0.67, 0.065], [0.25, 0.66, 0.045], [0.75, 0.66, 0.05]]) { const p = on(u, r); shrub(b, p[0], 0.07, p[2], s, 7, '#5f9a45', '#b7d866'); }
    blooms(b, 26, (k) => { const u = 0.17 + ((k * 0.37) % 1) * 0.66; const p = on(u, 0.6 + ((k * 0.61) % 1) * 0.12); return [p[0], 0.078, p[2]]; }, 0.016, ['#ffffff', '#f7c9d2', '#f2c14e', '#a9c6f5']);
  },
};

/** Forêt : des pétales de bois vivant, des champignons qui luisent lilas dans la pénombre. */
const LILAC6 = '#c9a6f5';
const biodomeForest: Scheme = {
  ...biodome,
  base: (b) => {
    garden(b, '#6f8a44', '#5a7a3c', '#7d6a48');
    pen(b, '#cfa670', () => b.use(CUT, { vary: 0.04, snow: 0.9 }), 0.05);
    steps6(b, () => b.use(CUT, { vary: 0.04, snow: 0.8 }), LILAC6);
  },
  walls: (b) => bloom(b, {
    rim: () => b.use('#9a6f48', { vary: 0.04, snow: 0.6 }), lip: () => b.use(MOSS[1], { vary: 0.06, snow: 0.9 }), frame: (k) => b.use(k % 2 ? '#8a5f3e' : '#9a6f48', { vary: 0.05, snow: 0.7 }), glass: (_, j) => b.use(j % 2 ? '#a9d68a' : '#c2e59f', { glow: 1, vary: 0.05, snow: 0.3 }), inner: (_, j) => b.use(j % 2 ? '#cbeab0' : '#dcf3c8', { glow: 2, vary: 0.03, snow: 0 }),
    vein: () => b.use('#76543a', { vary: 0.04, snow: 0.3 }), glow: LILAC6, sepal: () => b.use(pick(b, MOSS), { vary: 0.06, snow: 0.9 }), back: () => b.use('#6d8a3a', { vary: 0.05, snow: 0.3 }),
    slim: (v) => 0.86 + 0.22 * Math.sin(v * Math.PI) - v ** 3 * 0.8,
  }),
  roof: (b) => rings(b, { dye: (color, stuff) => (color === AQUA ? [LILAC6, stuff] : color === HONEY ? ['#8a5f3e', stuff] : [color, stuff]), spark: LILAC6, cap: () => b.use('#8a5f3e', { vary: 0.03, snow: 0.4 }) }),
  trade: (b) => {
    hoopgate(b, 'forest', { ring: (k) => (k % 4 < 2 ? b.use('#8a5f3e', { vary: 0.05, snow: 0.5 }) : team(b, 0)), light: LILAC6, coat: () => b.use(CUT, { vary: 0.03, snow: 0.3 }), horn: () => metal(b, GOLD), muzzle: () => b.use('#8a5f3e', { snow: 0.3 }), foot: () => b.use('#9a6f48', { vary: 0.04, snow: 0.6 }), s: 0.98 });
    lightfence(b, LILAC6, () => b.use('#9a6f48', { vary: 0.04, snow: 0.4 }));
  },
  decor: (b) => {
    // Un vieux chêne et ses racines, les grands champignons, les fougères.
    const [x, , z] = on(0.46, 0.66);
    tree(b, x, z, 0.4, 0.25, 20, '#3f7a38', '#a5cf5c', '#6b4a33', 0.03);
    b.use('#6b4a33', { vary: 0.04, snow: 0.4 });
    for (let k = 0; k < 5; k++) { const a = k * 1.256; b.tube([[x + Math.sin(a) * 0.04, 0.16, z + Math.cos(a) * 0.04], [x + Math.sin(a) * 0.1, 0.07, z + Math.cos(a) * 0.1], [x + Math.sin(a) * 0.17, 0.035, z + Math.cos(a) * 0.17]], [0.036, 0.026, 0.008], 5); }
    for (const [u, r, s, c] of [[0.56, 0.68, 4.2, LILAC6], [0.6, 0.62, 2.8, '#e0b8ff'], [0.62, 0.72, 3.4, '#a88bf0'], [0.34, 0.66, 3.4, LILAC6], [0.31, 0.62, 2.2, '#e0b8ff'], [0.23, 0.67, 2.4, '#a88bf0'], [0.77, 0.67, 2.6, LILAC6]] as const) { const p = on(u, r); mushroom(b, p[0], 0.045, p[2], s, c, 3); }
    for (const [u, r, s] of [[0.395, 0.6, 1.2], [0.52, 0.58, 1.1], [0.67, 0.66, 1.4], [0.275, 0.67, 1.3], [0.72, 0.68, 1.1], [0.185, 0.67, 1], [0.815, 0.67, 1]]) { const p = on(u, r); fern(b, p[0], p[2], s, 0.05); }
  },
};

/** Marais : un lotus de céladon ouvert sur son miroir d'eau. */
const CELADON = ['#a9d6b4', '#bfe2c2', '#97c9a8'] as const;
const BLUSHED = '#f4c3cd';
const biodomeMarsh: Scheme = {
  ...biodome,
  base: (b) => {
    floor(b, FORT, [[0, 0.03, '#3faeb0', { glow: 1, snow: 0 }], [0.62, 0.03, '#3faeb0', { glow: 1, snow: 0 }], [0.91, 0.03, '#8fe4d6', { glow: 1, snow: 0 }], [0.93, 0.02, CELADON[1]], [1, -0.03, '#8fb07a'], [0.985, -0.3, '#5d6b48']]);
    b.move(0, 0, PADDOCK.z, () => { ceramic(b, CELADON[1]); b.lathe([[0.49, -0.3], [0.49, 0.035], [0.46, 0.052], [0.4, 0.05]], 30); });
    pen(b, '#e8d3a8', () => b.use(BLUSHED, { vary: 0.02, snow: 0.9 }), 0.056);
    steps6(b, () => ceramic(b, CELADON[1]), '#b8fff0');
  },
  walls: (b) => bloom(b, {
    rim: () => ceramic(b, CELADON[0]), lip: () => metal(b, GOLD), frame: () => ceramic(b, '#fbe6e6'), glass: (_, j) => b.use(mix('#fbe6e6', '#ef9fb2', clamp(j / 6, 0, 1)), { glow: 1, vary: 0.02, snow: 0.4 }), inner: (_, j) => b.use(mix('#fff4ee', '#f4a9ba', clamp(j / 5.5, 0, 1)), { glow: 2, vary: 0.02, snow: 0 }),
    vein: () => ceramic(b, '#fbd3da'), glow: '#ffd6a0', sepal: () => b.use(pick(b, CELADON), { vary: 0.03, snow: 0.8 }), back: () => b.use(CELADON[2], { vary: 0.03, snow: 0.3 }),
    slim: (v) => 0.8 + 0.42 * Math.sin(v * Math.PI * 0.85) - v ** 3 * 0.86, curl: 0.05, tall: 0.88, swell: 0.21,
  }),
  roof: (b) => rings(b, { dye: (color, stuff) => (color === AQUA ? ['#b8fff0', stuff] : color === HONEY ? [CELADON[2], stuff] : [color, stuff]), spark: '#ffd6a0', cap: () => metal(b, GOLD) }),
  trade: (b) => {
    hoopgate(b, 'marsh', { ring: (k) => (k % 4 < 2 ? ceramic(b, CELADON[0]) : team(b, 0)), light: '#b8fff0', coat: () => ceramic(b, '#fdf2ea'), horn: () => metal(b, GOLD), muzzle: () => b.use(BLUSHED, { snow: 0.3 }), foot: () => ceramic(b, CELADON[0]), s: 0.82 });
    lightfence(b, '#b8fff0', () => ceramic(b, CELADON[0]), 0.056);
  },
  decor: (b) => {
    // Le jardin d'eau : des lotus dressés, des feuilles larges, une île de joncs, une cascade.
    const isle = on(0.47, 0.69);
    b.use('#7fa65a', { vary: 0.05, snow: 0.8 }).move(isle[0], 0, isle[2], () => b.lathe([[0.15, -0.05], [0.14, 0.05], [0.09, 0.2], [0.05, 0.31], [0, 0.32]], 10, { rough: 0.08 }));
    cascade(b, 0.49, 0.31, 0.05, ['#7fe0d6', '#c6fff2', '#ffffff'], 1, 0.7, 0.56);
    for (const [u, r, s] of [[0.42, 0.7, 1.4], [0.55, 0.72, 1.5], [0.6, 0.69, 1.1], [0.33, 0.71, 1.2], [0.23, 0.68, 0.9], [0.77, 0.68, 0.9]]) { const p = on(u, r); rush(b, p[0], p[2], s, 2, 0.03); }
    for (const [u, r, h, s] of [[0.58, 0.62, 0.16, 1.1], [0.64, 0.68, 0.22, 1.3], [0.38, 0.62, 0.15, 1.1], [0.3, 0.66, 0.2, 1.2], [0.71, 0.66, 0.14, 1], [0.2, 0.66, 0.12, 0.9]]) {
      const p = on(u, r);
      b.use('#6fa065', { vary: 0.04, sway: 0.02, snow: 0.3 }).tube([[p[0], 0, p[2]], [p[0] + 0.01, h, p[2]]], 0.007, 4);
      for (let q = 0; q < 8; q++) { const a = q * 0.785 + (q % 2) * 0.1; b.use(q % 2 ? '#f7a8bb' : '#fdd3da', { vary: 0.03, sway: 0.02, snow: 0.3 }).blade([p[0] + 0.01, h, p[2]], [Math.cos(a), q % 2 ? 1.5 : 0.75, Math.sin(a)], 0.07 * s, 0.042 * s, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4]); }
      lit(b, '#ffd98a', 3);
      b.move(p[0] + 0.01, h + 0.018, p[2], () => b.ball(0.015, 0.013, 0.015, { detail: 0 }));
    }
    for (const [u, r, n, c] of [[0.66, 0.6, 4, '#ffffff'], [0.27, 0.6, 4, '#f7a8bb'], [0.76, 0.6, 3, ''], [0.17, 0.72, 3, '#f7a8bb'], [0.835, 0.72, 3, '#ffffff']] as const) { const p = on(u, r); pads(b, p[0], 0.03, p[2], n, c, 1.3); }
  },
};

/** Montagne : une géode qui s'est fendue, ses éclats de glace dressés autour d'un sommet en réduction. */
const biodomeMountain: Scheme = {
  ...biodome,
  base: (b) => {
    garden(b, '#c3c8c6', '#dfe6e8', '#9aa594');
    pen(b, '#e6dcc6', () => b.use('#a6dcf0', { glow: 1, vary: 0.02, snow: 0.6 }), 0.05);
    steps6(b, () => ceramic(b, '#eef4f6'), '#9fe4ff');
  },
  walls: (b) => bloom(b, {
    rim: () => b.use(GRANITE[2], { vary: 0.04, snow: 0.8 }), lip: () => b.use(ICE, { glow: 1, vary: 0.03, snow: 0.5 }), frame: (k) => b.use(k % 2 ? '#d5eef8' : '#eef8fc', { glow: 1, vary: 0.05, snow: 0.6 }), glass: (k, j) => b.use((k + j) % 2 ? '#7cc4e4' : ICE, { glow: 1, vary: 0.08, snow: 0.3 }), inner: (k, j) => b.use((k + j) % 2 ? '#a9dcf0' : '#cdeefa', { glow: 2, vary: 0.06, snow: 0 }),
    vein: () => ceramic(b, '#ffffff'), glow: '#9fe4ff', sepal: () => b.use(pick(b, GRANITE), { vary: 0.05, snow: 0.8 }), back: () => b.use(STONES[2], { vary: 0.05, snow: 0.4 }),
    // Des éclats droits, larges à l'épaule, taillés en pointe.
    slim: (v) => (v < 0.62 ? 0.78 + v * 0.3 : lerp(0.966, 0.04, (v - 0.62) / 0.38)), curl: 0, tall: 1.08, swell: 0.15,
  }),
  roof: (b) => rings(b, { dye: (color, stuff) => (color === AQUA ? ['#9fe4ff', stuff] : color === HONEY ? ['#b9d3de', stuff] : [color, stuff]), spark: '#9fe4ff', cap: () => ceramic(b, '#ffffff') }),
  trade: (b) => {
    hoopgate(b, 'mountain', { ring: (k) => (k % 4 < 2 ? ceramic(b, '#e3f1f7') : team(b, 0)), light: '#9fe4ff', coat: () => ceramic(b, '#ffffff'), horn: () => metal(b, GOLD), muzzle: () => b.use('#d5e4ea', { snow: 0.3 }), foot: () => b.use(GRANITE[2], { vary: 0.03, snow: 0.8 }), s: 0.88 });
    lightfence(b, '#9fe4ff', () => ceramic(b, '#eef4f6'));
  },
  decor: (b) => {
    const [x, , z] = on(0.47, 0.67);
    crag(b, x, z, 0.19, 0.66, CLIFF, { steps: 5, slim: 0.75 });
    const [x2, , z2] = on(0.58, 0.7);
    crag(b, x2, z2, 0.14, 0.36, CLIFF, { steps: 3, slim: 0.6 });
    cascade(b, 0.525, 0.4, 0.045, ['#8fd6f0', '#cdf0fb', '#ffffff'], 1, 0.72, 0.55);
    for (const [u, r, s] of [[0.36, 0.68, 0.2], [0.65, 0.67, 0.18], [0.29, 0.67, 0.13], [0.73, 0.68, 0.14], [0.2, 0.68, 0.1], [0.8, 0.68, 0.1]]) { const p = on(u, r); shards(b, p[0], 0.045, p[2], s, '#7cc4e4', '#eafaff', 5, 1); }
    for (const [u, r, h] of [[0.4, 0.6, 0.24], [0.68, 0.7, 0.26], [0.325, 0.71, 0.3]]) { const p = on(u, r); pine(b, p[0], p[2], h, h * 0.27, 3, '#3f7f70', '#a9dcc0', 0.03); }
    for (const [u, r, s] of [[0.25, 0.68, 0.06], [0.77, 0.67, 0.06], [0.61, 0.6, 0.05]]) { const p = on(u, r); drift(b, p[0], 0.05, p[2], s, 0.03); }
  },
};

/** Volcan : des pétales d'onyx recousus d'or, une coulée de lave en cascade, l'anneau couleur de braise. */
const biodomeVolcano: Scheme = {
  ...biodome,
  base: (b) => {
    garden(b, '#6b4a48', '#574247', '#4a3d40');
    pen(b, '#c9aa9c', () => b.use(ONYX, { vary: 0.03, snow: 0.7 }), 0.05);
    steps6(b, () => b.use(ONYX, { vary: 0.03, snow: 0.8 }), '#ffb45a');
    moat(b, 0.14, 0.4, 0.55, 0.6, 0.056, '#33272b', 2);
    moat(b, 0.6, 0.86, 0.55, 0.6, 0.056, '#33272b', 2);
  },
  walls: (b) => bloom(b, {
    rim: () => b.use(ONYX, { vary: 0.03, snow: 0.7 }), lip: () => metal(b, GOLD), frame: (k) => b.use(k % 2 ? '#3f3646' : '#4c4254', { vary: 0.04, snow: 0.7 }), glass: (_, j) => b.use(j % 2 ? '#ffb765' : '#f79a52', { glow: 1, vary: 0.05, snow: 0.2 }), inner: (_, j) => b.use(j % 2 ? '#ffd093' : '#ffbd78', { glow: 2, vary: 0.04, snow: 0 }),
    vein: () => metal(b, GOLD), glow: '#ff8a4a', sepal: () => b.use(pick(b, OBSIDIAN), { vary: 0.08, snow: 0.7, glow: 1 }), back: () => b.use(OBSIDIAN[2], { vary: 0.05, snow: 0.3 }),
    slim: (v) => 1.02 - v ** 1.5 * 0.96, tall: 1.05, curl: 0.16,
  }),
  roof: (b) => rings(b, { dye: (color, stuff) => (color === AQUA ? ['#ffb45a', stuff] : color === HONEY ? [ONYX, stuff] : color === CREAM ? ['#4c4254', stuff] : [color, stuff]), spark: '#ff9a4a', cap: () => metal(b, GOLD) }),
  trade: (b) => {
    hoopgate(b, 'volcano', { ring: (k) => (k % 4 < 2 ? b.use('#4c4254', { vary: 0.03, snow: 0.5 }) : team(b, 0)), light: '#ffb45a', coat: () => b.use('#51485a', { glow: 1, vary: 0.03, snow: 0.3 }), horn: () => metal(b, GOLD), muzzle: () => b.use('#d6c8b8', { snow: 0.3 }), foot: () => b.use(ONYX, { vary: 0.04, snow: 0.6 }) });
    lightfence(b, '#ffb45a', () => b.use(ONYX, { vary: 0.04, snow: 0.4 }));
  },
  decor: (b) => {
    // La falaise d'orgues, la lave qui en tombe, des aloès et des pierres ponces.
    for (const [u, r, h, t] of [[0.42, 0.72, 0.3, 0.06], [0.445, 0.7, 0.44, 0.062], [0.47, 0.74, 0.56, 0.065], [0.535, 0.74, 0.52, 0.065], [0.56, 0.7, 0.38, 0.06], [0.585, 0.73, 0.26, 0.055], [0.445, 0.63, 0.2, 0.05], [0.555, 0.63, 0.17, 0.05], [0.5, 0.79, 0.46, 0.06]]) { const p = on(u, r); prism(b, p[0], p[2], h, t, pick(b, BASALT), EDGE, { sides: 6, slim: 0.02, lean: 0.03 }); }
    cascade(b, 0.502, 0.47, 0.055, [LAVA, '#ff8a2f', MOLTEN], 2, 0.76, 0.555);
    for (const [u, r, s] of [[0.36, 0.69, 0.15], [0.645, 0.69, 0.15], [0.28, 0.68, 0.12], [0.72, 0.68, 0.12], [0.19, 0.69, 0.09], [0.81, 0.69, 0.09]]) { const p = on(u, r); agave(b, p[0], 0.045, p[2], s, 9); }
    for (const [u, r, s] of [[0.32, 0.71, 0.11], [0.68, 0.71, 0.12], [0.24, 0.7, 0.08]]) { const p = on(u, r); shards(b, p[0], 0.045, p[2], s, '#ff9a5a', '#ffe0a8', 5, 3); }
    for (const [u, r] of [[0.395, 0.64], [0.61, 0.65], [0.76, 0.7]]) { const p = on(u, r); rock(b, p[0], 0.05, p[2], 0.04, pick(b, [PUMICE, ...SCORIA])); }
    puff(b, on(0.45, 0.6)[0], 0.1, on(0.45, 0.6)[2], 1);
  },
};

/** Rivage : une coquille géante entrouverte, son récif de corail et sa lagune. */
const NACRE = '#fbf3ee';
const biodomeCoast: Scheme = {
  ...biodome,
  base: (b) => {
    garden(b, '#f1dfb4', '#ecd7a6', '#d8c08a');
    pen(b, '#f8ebcb', () => b.use('#d8c9e6', { glow: 1, vary: 0.02, snow: 0.8 }), 0.05);
    steps6(b, () => ceramic(b, NACRE), '#aef3ec');
    lit(b, '#5fd0d6', 1);
    for (const [p, q] of [[0.15, 0.4], [0.6, 0.85]]) strip(b, (u, v) => { const f = Math.sin(clamp(u, 0.02, 0.98) * Math.PI) ** 0.4; return on(lerp(p, q, u), 0.625 + (v ? -1 : 1) * 0.055 * f, 0.054); }, 10);
    lit(b, '#b5f0ea', 1);
    for (const [p, q] of [[0.18, 0.37], [0.63, 0.82]]) strip(b, (u, v) => { const f = Math.sin(clamp(u, 0.02, 0.98) * Math.PI) ** 0.4; return on(lerp(p, q, u), 0.625 + (v ? -1 : 1) * 0.024 * f, 0.057); }, 8);
  },
  walls: (b) => bloom(b, {
    rim: () => ceramic(b, '#f3e6da'), lip: () => metal(b, '#e8b9a4'), frame: (k) => b.use(k % 2 ? '#f3cdbf' : '#fbe3da', { glow: 1, vary: 0.03, snow: 0.6 }), glass: (k, j) => b.use((j + k) % 2 ? '#f7d8cc' : NACRE, { glow: 1, vary: 0.03, snow: 0.4 }), inner: (_, j) => b.use(['#fdf4f0', '#e6dcf2', '#d3ecee', '#f8dfe0'][j % 4], { glow: 2, vary: 0.03, snow: 0 }),
    vein: () => b.use('#e79f86', { vary: 0.03, snow: 0.3 }), glow: '#aef3ec', sepal: () => b.use('#f2a893', { vary: 0.04, snow: 0.6 }), back: () => b.use('#f7c9b8', { vary: 0.03, snow: 0.3 }),
    // Une valve : étroite au pied, large et festonnée au bord.
    slim: (v) => 0.55 + 0.72 * Math.sin(Math.min(1, v * 1.18) * Math.PI * 0.5) - Math.max(0, v - 0.8) ** 1.4 * 7.2, nu: 6, curl: 0, tall: 0.86, swell: 0.2,
  }),
  roof: (b) => rings(b, { dye: (color, stuff) => (color === AQUA ? ['#aef3ec', stuff] : color === HONEY ? ['#e8b9a4', stuff] : [color, stuff]), spark: '#ffe9d6', cap: () => metal(b, '#e8b9a4') }),
  trade: (b) => {
    hoopgate(b, 'coast', { ring: (k) => (k % 4 < 2 ? ceramic(b, NACRE) : team(b, 0)), light: '#aef3ec', coat: () => ceramic(b, '#f7cdbd'), horn: () => metal(b, '#eab26a'), muzzle: () => ceramic(b, NACRE), foot: () => ceramic(b, '#f3e6da'), s: 0.75 });
    lightfence(b, '#aef3ec', () => ceramic(b, NACRE));
  },
  decor: (b) => {
    // Le récif : des roches rondes, des branches de corail, la perle dans sa coquille.
    for (const [u, r, s, h] of [[0.46, 0.7, 0.13, 0.26], [0.53, 0.72, 0.12, 0.18]] as const) { const p = on(u, r); b.use('#d9b8a4', { vary: 0.05, snow: 0.7 }).move(p[0], 0.03, p[2], () => b.lathe([[s, 0], [s * 0.95, h * 0.5], [s * 0.6, h * 0.9], [0, h]], 9, { rough: 0.1, smooth: false })); }
    cascade(b, 0.495, 0.25, 0.05, ['#7fdcde', '#c6f7f2', '#ffffff'], 1, 0.72, 0.555);
    for (const [u, r, s, c] of [[0.42, 0.71, 1.5, '#f0806a'], [0.57, 0.71, 1.7, '#f6a45c'], [0.36, 0.71, 1.2, '#e879a4'], [0.64, 0.71, 1.25, '#f0806a'], [0.29, 0.71, 1, '#f6a45c'], [0.72, 0.71, 1, '#e879a4']] as const) {
      const p = on(u, r);
      b.use(c, { vary: 0.05, snow: 0.5 });
      for (let k = 0; k < 6; k++) { const a = k * 1.05 + u * 20; const h = (0.12 + (k % 3) * 0.035) * s; const at = (f: number, q: number): Vec3 => [p[0] + Math.cos(a) * f * s, 0.04 + q, p[2] + Math.sin(a) * f * s]; b.tube([at(0.006, 0), at(0.03, h * 0.5), at(0.036, h)], [0.017 * s, 0.013 * s, 0.009 * s], 5); b.tube([at(0.03, h * 0.45), at(0.07, h * 0.78)], [0.011 * s, 0.006 * s], 4); }
    }
    for (const [u, r, s, yaw] of [[0.52, 0.6, 0.085, 0.3], [0.77, 0.7, 0.07, 2], [0.23, 0.7, 0.07, 4]]) { const p = on(u, r); scallop(b, p[0], 0.06, p[2], s, yaw, SHELLS[2], 6); }
    const p = on(0.47, 0.7);
    b.use('#fff8f4', { glow: 1, snow: 0.2 }).move(p[0], 0.34, p[2], () => b.ball(0.062, 0.062, 0.062, { detail: 2 }));
    starfish(b, on(0.18, 0.72)[0], 0.06, on(0.18, 0.72)[2], 0.045, '#ea8a4e');
    starfish(b, on(0.83, 0.71)[0], 0.06, on(0.83, 0.71)[2], 0.04, '#d8584a');
  },
};
const BIODOMES: Record<Land, Scheme> = { meadow: biodome, forest: biodomeForest, marsh: biodomeMarsh, mountain: biodomeMountain, volcano: biodomeVolcano, coast: biodomeCoast };

/** Un schéma par terrain, du bronze au stellaire : la graine suit l'époque et le terrain. */
const AGES: readonly Record<Land, Scheme>[] = [STABLES, LISTS, MANEGES, RESERVES, BIODOMES];
const LANDS = Object.keys(STONE) as Land[];
const nameOf = (land: Land): string => (land === 'meadow' ? 'den' : `den.${land}`);

export const DENS: Record<string, () => MeshData> = Object.fromEntries(LANDS.flatMap((land, l) => [
  [`make:${nameOf(land)}0`, () => STONE[land](2)] as const,
  [`site:${nameOf(land)}0`, () => STONE[land](0)] as const,
  [`site:${nameOf(land)}1`, () => STONE[land](1)] as const,
  ...AGES.map((age, k) => [`make:${nameOf(land)}@${k + 2}`, () => raise(8002 + k * 10 + l * 100, age[land])] as const),
]));
