import {
  agave, AMBER, AQUA, arch, ASHLAR, awning, bar, blocks, blooms, box, BRICK, bricks, bronzeShield, ceramic, CERAMIC, CHROME, CLAYTILE, coping, COPPER, DARK, disc, DRESSED, drum, framed, gaslight, GLASS, GOLD, HONEY, honey, IRON,
  KILN, LAMP, LIME, loft, MINT, MUSTARD, OAK, oblong, painted, pans, PATINA, petal, PLASTER, plate, plaza, prow, quoins, round, roundDoor, roundShield, sash, SEA, sheer, SHELLAC, shell, shrub, slabs, SLATE, slopes, starburst, TEAK,
  TERRAZZO, TILE, tiles, timber, walls, type Flat, type Skin,
} from '../epochs.ts';
import { along, axe, basket, cream, CREAM, crown, EARTH, ground, heap, jar, motif, over, pan, pile, pole, rock, ROPE, TAU, team, upright, WHITE, type Spot } from '../buildings.ts';
import { barrel, WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Les deux métiers du village, du bronze (2) au stellaire (6).
 * L'atelier : un établi ouvert à droite sous l'auvent rayé, un outil géant sur le toit, comme la hache du premier.
 * La fonderie : une gueule de feu devant, une cheminée ouverte sur la braise, le minerai et les lingots de part et d'autre.
 * Façade vers +z. Même emprise que les modèles de l'âge de pierre.
 */

export type Draw = (b: Builder) => void;
/** Un bâtiment en cinq pièces. Une version par terrain n'en remplace qu'une ou deux : `raise({ ...turnery, base: stilts })`. */
export interface Craft {
  seed: number;
  /** Le sol et ce qui porte. */
  base: Draw;
  walls: Draw;
  roof: Draw;
  /** Ce qui dit le métier. */
  trade: Draw;
  decor: Draw;
}
export const raise = (c: Craft) => (): MeshData => {
  const b = new Builder(c.seed);
  for (const draw of [c.base, c.walls, c.roof, c.trade, c.decor]) draw(b);
  return b.build();
};

// -------------------------------------------------- outils communs

const SHINGLE = ['#b98f5c', '#a67c4b', '#c79e69'] as const;
const BRASS = '#d9a441';
const STEEL = '#aeb9bf';
const BRONZED = '#e0a24c';
const BRONZE_CAP = '#c9853a';

/** Le collier en dents de scie, sur des rangs de tuiles : un rang clair, `full` rangs pleins, puis trois rangs de dents. `t`, pair, est le premier rang de dents. */
const toothed = (b: Builder, base: readonly string[], t: number, full = 1) => (row: number, k: number): void => {
  const i = ((k % 4) + 4) % 4;
  const d = t - row;
  const on = d < 0 ? -d <= full : d === 0 ? i < 3 : d === 1 ? i === 1 || i === 2 : d === 2 && i === 1;
  const pale = d === -full - 1;
  b.use(on ? WHITE : pale ? CREAM : base[Math.floor(b.random() * base.length)], { tint: on ? 1 : 0, vary: on || pale ? 0.03 : 0.07, snow: 1 });
};
/** Des écailles à bout rond, la « queue de castor » des toits médiévaux : l'arrondi prend tout ce que l'on voit, aucun rang ne dessine d'hexagones. */
function scales(b: Builder, roof: Spot, o: { rows: number; wide: number; paint: (row: number, k: number) => void; closed?: boolean; under?: string }): void {
  const { rows, wide, paint, closed = false, under = '#4b352a' } = o;
  const [nu, nv] = closed ? [14, 2] : [4, 3];
  b.use(under, { vary: 0, snow: 0 });
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => roof(p / nu, q / nv));
    b.face(quad);
    if (!closed) b.face(quad.map(([x, y, z]): Vec3 => [x, y - 0.014, z]).reverse(), 0.85);
  }
  for (let row = 0; row < rows; row++) {
    const v = row / rows;
    let far = 0;
    for (let i = 0; i < 12; i++) far += Math.hypot(...sub(roof((i + 1) / 12, v), roof(i / 12, v)));
    const n = Math.max(1, Math.round(far / wide));
    const shift = (row % 2) / 2;
    for (let k = 0; k < n + (closed ? 0 : row % 2); k++) {
      const at = (f: number): number => { const u = (k - shift + 0.02 + f * 0.96) / n; return closed ? u : Math.max(0, Math.min(1, u)); };
      const foot = [[0, 0.86], [0.13, 0.33], [0.5, 0], [0.87, 0.33], [1, 0.86]].map(([f, w]): Flat => [at(f), Math.min(1, v + w / rows)]);
      // L'écaille est plate : plus haute au bout, posée au sommet.
      const rise = (w: number): number => 0.019 - 0.0092 * (w - v) * rows;
      const [edge, deep] = [0, 0.012].map((sunk) => foot.map(([u, w]) => over(roof, u, w, rise(w) - sunk)));
      const top = Math.min(1, v + 1.9 / rows);
      paint(row, k);
      b.face([over(roof, at(0), top, rise(top)), ...edge, over(roof, at(1), top, rise(top))]);
      paint(row, k);
      for (let e = 1; e < 5; e++) b.face([edge[e - 1], deep[e - 1], deep[e], edge[e]], 0.8);
    }
  }
}
/** Une couronne plate, face à +z, percée d'un trou. */
const annulus = (b: Builder, r0: number, r1: number, d: number, n = 18): void => void b.pitch(Math.PI / 2, () => b.lathe([[r0, -d / 2], [r1, -d / 2], [r1, d / 2], [r0, d / 2], [r0, -d / 2]], n));
/** Un disque plein, face à +z. */
const puck = (b: Builder, r: number, d: number, n = 14): void => void b.pitch(Math.PI / 2, () => b.lathe([[0, -d / 2], [r, -d / 2], [r, d / 2], [0, d / 2]], n));
/** Une roue dentée, face à +z. */
function cog(b: Builder, r: number, teeth: number, d: number, o: { rim: () => void; spoke?: () => void; spokes?: number }): void {
  const { rim, spoke = rim, spokes = 5 } = o;
  rim();
  annulus(b, r * 0.62, r * 0.86, d, Math.max(14, teeth * 2));
  for (let k = 0; k < teeth; k++) b.roll((k * TAU) / teeth, () => b.move(0, r * 0.83, 0, () => b.box(((r * TAU) / teeth) * 0.52, r * 0.2, d * 0.96, { bevel: 0, taper: 0.7, taperZ: 1 })));
  spoke();
  for (let k = 0; k < spokes; k++) b.roll(((k + 0.5) * TAU) / spokes, () => b.move(0, r * 0.1, 0, () => b.box(r * 0.13, r * 0.56, d * 0.6, { bevel: 0 })));
  puck(b, r * 0.2, d * 1.35, 10);
}
/** Un tuyau qui tourne sans se pincer : `tube` vrille quand il passe de la verticale à l'horizontale. */
function pipe(b: Builder, path: readonly Vec3[], radius: number | readonly number[], n = 8): void {
  let side: Vec3 | undefined;
  const rows = path.map((p, k) => {
    const d = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    const s: Vec3 = side ?? cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d);
    const f = dot(s, d);
    const x = side = unit([s[0] - d[0] * f, s[1] - d[1] * f, s[2] - d[2] * f]);
    const y = cross(d, x);
    const r = typeof radius === 'number' ? radius : radius[k];
    return Array.from({ length: n + 1 }, (_, i): Vec3 => { const [u, v] = [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]; return [p[0] + x[0] * u + y[0] * v, p[1] + x[1] * u + y[1] * v, p[2] + x[2] * u + y[2] * v]; });
  });
  for (let k = 1; k < rows.length; k++) for (let i = 0; i < n; i++) b.face([rows[k - 1][i], rows[k - 1][i + 1], rows[k][i + 1], rows[k][i]]);
}
/** Une courroie tendue entre deux poulies `[x, y, rayon]`, d'axe z. */
function belt(b: Builder, p: Vec3, q: Vec3, z: number, w = 0.03, color = '#6b4a34'): void {
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  const turn = Math.atan2(dy, dx);
  const open = Math.acos((p[2] - q[2]) / Math.hypot(dx, dy));
  const arcs = [[p, turn + open, turn + TAU - open], [q, turn - open, turn + open]] as const;
  const line = arcs.flatMap(([c, from, to]) => Array.from({ length: 7 }, (_, k): readonly [Flat, Flat] => {
    const a = lerp(from, to, k / 6);
    return [[c[0] + Math.cos(a) * (c[2] + 0.009), c[1] + Math.sin(a) * (c[2] + 0.009)], [c[0] + Math.cos(a) * c[2], c[1] + Math.sin(a) * c[2]]];
  }));
  b.use(color, { vary: 0.02, snow: 0.1 });
  line.forEach(([o0, i0], k) => {
    const [o1, i1] = line[(k + 1) % line.length];
    const [f, g] = [z + w / 2, z - w / 2];
    b.face([[...o0, f], [...o0, g], [...o1, g], [...o1, f]]).face([[...i1, f], [...i1, g], [...i0, g], [...i0, f]], 0.85);
    b.face([[...i0, f], [...o0, f], [...o1, f], [...i1, f]], 1.1).face([[...i1, g], [...o1, g], [...o0, g], [...i0, g]]);
  });
}
/** Une roue à rayons, d'axe z, en deux jantes ; `slat` dessine chaque barreau ou aube, à plat sur le bord. */
function wheel(b: Builder, r: number, d: number, o: { rim: () => void; spoke: () => void; spokes?: number; slats?: number; slat?: () => void; n?: number }): void {
  const { rim, spoke, spokes = 6, slats = 0, slat, n = 20 } = o;
  for (const s of [-1, 1]) {
    rim();
    b.move(0, 0, (s * d) / 2, () => annulus(b, r * 0.84, r, 0.018, n));
    spoke();
    for (let k = 0; k < spokes / 2; k++) b.roll((k * TAU) / spokes, () => b.move(0, 0, (s * d) / 2, () => b.box(r * 0.1, r * 1.74, 0.012, { bevel: 0, middle: true })));
  }
  if (slat) for (let k = 0; k < slats; k++) b.roll(((k + 0.5) * TAU) / slats, () => b.move(0, r * 0.93, 0, slat));
  spoke();
  puck(b, r * 0.17, d + 0.04, 9);
}
/** Un marteau : le manche monte le long de y, la tête est en travers. */
function hammer(b: Builder, long: number, s = 1, head: string = STEEL, grip: string = WOOD_PALE, skin: Skin = { vary: 0.03, snow: 0.3 }): void {
  b.use(grip, { vary: 0.04, snow: 0.3 }).tube([[0, 0, 0], [0, long, 0]], [0.013 * s, 0.01 * s], 6);
  b.use(head, skin).move(0, long - 0.012 * s, 0, () => {
    b.box(0.06 * s, 0.044 * s, 0.044 * s, { bevel: 0.006 * s, middle: true });
    for (const q of [-1, 1]) b.move(q * 0.048 * s, 0, 0, () => b.box(0.038 * s, 0.056 * s, 0.056 * s, { bevel: 0.01 * s, middle: true }));
  });
}
/** Une clé plate, le manche le long de y, la mâchoire en haut. */
function wrench(b: Builder, long: number, s: number, paint: () => void, grip: () => void = paint): void {
  paint();
  b.slab([[-0.017 * s, 0.02 * s], [0.017 * s, 0.02 * s], [0.021 * s, long], [-0.021 * s, long]], 0.024 * s);
  annulus(b, 0.018 * s, 0.045 * s, 0.032 * s, 14);
  b.move(0, long, 0, () => b.roll(0.22, () => {
    b.slab([[-0.05 * s, 0], [-0.03 * s, -0.026 * s], [0.03 * s, -0.026 * s], [0.05 * s, 0], [0.066 * s, 0.03 * s], [-0.066 * s, 0.03 * s]], 0.036 * s);
    const jaw: Flat[] = [[0.026, 0.0295], [0.066, 0.0295], [0.068, 0.07], [0.048, 0.1], [0.026, 0.094]];
    for (const q of [-1, 1]) b.slab((q > 0 ? jaw : [...jaw].reverse()).map(([x, y]): Flat => [x * q * s, y * s]), 0.036 * s);
  }));
  grip();
  b.slab([[-0.0215 * s, long * 0.3], [0.0215 * s, long * 0.3], [0.0225 * s, long * 0.72], [-0.0225 * s, long * 0.72]], 0.03 * s);
}
/** Une scie à main pendue par sa poignée, la lame vers le bas. */
function handsaw(b: Builder, s: number, metal: string, grip: string = WOOD): void {
  b.use(metal, { vary: 0.03, snow: 0.2, glow: 1 }).slab([[-0.014 * s, -0.2 * s], [0.012 * s, -0.2 * s], [0.03 * s, -0.03 * s], [-0.03 * s, -0.03 * s]], 0.008 * s);
  b.use(grip, { vary: 0.04, snow: 0.2 }).move(0, -0.015 * s, 0, () => b.box(0.075 * s, 0.045 * s, 0.022 * s, { bevel: 0.008 * s, middle: true }));
}
/** Des outils pendus à une barre, de `x0` à `x1`. */
function rack(b: Builder, x0: number, x1: number, y: number, z: number, kinds: readonly ('axe' | 'hammer' | 'saw')[], metal: string, rail: string, s = 1): void {
  b.use(rail, { vary: 0.03, snow: 0.2 }).tube([[x0 - 0.04, y, z], [x1 + 0.04, y, z]], 0.009, 5);
  kinds.forEach((kind, k) => b.move(lerp(x0, x1, kinds.length > 1 ? k / (kinds.length - 1) : 0.5), y - 0.012, z + 0.014 + (k % 2) * 0.012, () => {
    if (kind === 'saw') return handsaw(b, s, metal);
    b.move(0, -0.2 * s, 0, () => (kind === 'axe' ? axe(b, 0.2 * s, 0.66 * s, metal) : hammer(b, 0.2 * s, 0.86 * s, metal)));
  }));
}
/** L'établi : un plateau épais, des pieds, une tablette. */
function bench(b: Builder, w: number, d: number, h: number, top: () => void, leg: () => void): void {
  leg();
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.move(x * (w / 2 - 0.035), -0.06, z * (d / 2 - 0.03), () => b.box(0.03, h + 0.03, 0.03, { bevel: 0 }));
  b.move(0, h * 0.35, 0, () => b.box(w - 0.07, 0.014, d - 0.05, { bevel: 0 }));
  top();
  b.move(0, h - 0.032, 0, () => b.box(w, 0.04, d, { bevel: 0.01 }));
}
/** Un étau, face à +z. */
function vise(b: Builder, s: number, body: string, jaw: string): void {
  b.use(body, { vary: 0.02, snow: 0.2 }).lathe([[0.03 * s, 0], [0.024 * s, 0.02 * s], [0.016 * s, 0.045 * s]], 8);
  b.move(0, 0.06 * s, 0, () => b.box(0.075 * s, 0.04 * s, 0.04 * s, { bevel: 0.006 * s, middle: true }));
  b.use(jaw, { vary: 0.02, snow: 0.2, glow: 1 }).move(0.05 * s, 0.066 * s, 0, () => b.box(0.018 * s, 0.056 * s, 0.056 * s, { bevel: 0, middle: true }));
  b.tube([[0.055 * s, 0.056 * s, 0], [0.105 * s, 0.056 * s, 0]], 0.007 * s, 5);
  b.tube([[0.1 * s, 0.03 * s, 0.018 * s], [0.1 * s, 0.082 * s, -0.018 * s]], 0.005 * s, 4);
}
/** Des copeaux au sol. */
const shavings = (b: Builder, x: number, z: number, r: number, n: number, colors: readonly string[]): void => {
  for (let k = 0; k < n; k++) b.use(colors[k % colors.length], { vary: 0.08, snow: 0.3 }).move(x + Math.sin(k * 2.4) * r * Math.sqrt((k + 1) / n), 0.03, z + Math.cos(k * 2.4) * r * Math.sqrt((k + 1) / n), () => b.turn(k * 1.7, () => b.box(0.034, 0.012, 0.018, { bevel: 0, taper: 0.5 })));
};
/** Des planches empilées, le bout vers +z. */
const planks = (b: Builder, x: number, y: number, z: number, yaw: number, rows: number, o: { w?: number; l?: number; n?: number; colors?: readonly string[] } = {}): void => {
  const { w = 0.05, l = 0.34, n = 3, colors = ['#d8ae78', '#c79a66', '#e2bd8a'] } = o;
  b.move(x, y, z, () => b.turn(yaw, () => { for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) b.use(colors[(r * 2 + k) % colors.length], { vary: 0.06, snow: 0.5 }).move((k - (n - 1) / 2) * (w + 0.004) + (r % 2) * 0.006, r * 0.026, (b.random() - 0.5) * 0.03, () => b.box(w, 0.023, l, { bevel: 0 })); }));
};
/** Le même disque clair, cerclé, sur la porte des derniers âges. */
const porthole = (b: Builder, r: number, ringed: () => void, light: () => void) => (): void => {
  b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
  plate(b, disc(r * 0.92, 0.14), 0.008);
  ringed();
  b.move(0, r * 0.42, 0.008, () => plate(b, disc(r * 0.4, 0, 12), 0.006));
  light();
  b.move(0, r * 0.5, 0.0155, () => b.face(disc(r * 0.32, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
};

// ------------------------------------------------- atelier, bronze (2)

/** La hache du premier atelier, coulée dans le bronze. */
function greatAxe(b: Builder, long: number): void {
  b.use(WOOD_PALE, { vary: 0.03, snow: 0.4 }).tube([[0, -0.06, 0], [0, long * 0.5, 0], [0, long + 0.05, 0]], [0.028, 0.024, 0.027], 8);
  for (const y of [0.3, 0.52]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, long * y, 0, () => b.lathe([[0.025, 0], [0.033, 0.004], [0.033, 0.046], [0.025, 0.05]], 8));
  b.move(0, long - 0.05, 0, () => {
    b.use(BRONZED, { glow: 1, vary: 0.02, snow: 0.3 }).slab([[-0.075, -0.05], [0.12, -0.062], [0.12, 0.062], [-0.075, 0.05]], 0.066);
    b.slab([[0.1, -0.06], [0.2, -0.155], [0.245, -0.08], [0.258, 0], [0.245, 0.08], [0.2, 0.155], [0.1, 0.06]], 0.044);
    b.use('#f6cf86', { glow: 1, vary: 0, snow: 0.3 }).slab([[0.196, -0.176], [0.262, -0.09], [0.278, 0], [0.262, 0.09], [0.196, 0.176]], 0.018);
    for (const x of [-0.05, 0.06]) b.use('#a8662c', { glow: 1, vary: 0, snow: 0.2 }).move(x, 0, 0, () => b.box(0.018, 0.128, 0.078, { bevel: 0, middle: true }));
  });
}

/** Bronze : une galerie peinte devant la maison du tourneur, le tour à perche, la meule, la grande hache de bronze. */
export const turnery: Craft = (() => {
  const front = pan([-0.54, 0.64, 0.13], [0.54, 0.64, 0.13], [0.53, 1.0, -0.2], [-0.53, 1.0, -0.2], 0.02);
  const back = pan([0.54, 0.44, -0.5], [-0.54, 0.44, -0.5], [-0.53, 1.0, -0.2], [0.53, 1.0, -0.2], 0.02);
  return {
    seed: 3042,
    base: (b) => {
      ground(b, (a) => 0.705 + 0.02 * Math.sin(a * 3 + 0.4), 7);
      b.move(0, 0, -0.18, () => {
        b.use('#8d8477', { vary: 0.02, snow: 0.6 });
        loft(b, oblong(1.0, 0.62, 0.05), [[0, -0.3], [0, 0.044], [-0.015, 0.058]]);
        walls(b, 1.0, 0.62, (len) => blocks(b, sheer(len - 0.08, -0.05, 0.05), 1, 0.12, (_, k) => b.use(k % 3 ? '#b9b0a2' : '#a39a8c', { vary: 0.08, snow: 0.6 }), { depth: 0.014 }));
      });
    },
    walls: (b) => {
      const [w, d] = [0.92, 0.42];
      b.use(LIME, { vary: 0.015, snow: 0.2 }).turn(Math.PI / 2, () => b.slab([[0.03, 0.05], [0.45, 0.05], [0.45, 0.5], [0.2, 0.955], [0.03, 0.775]], w));
      b.move(0, 0, -0.24, () => walls(b, w, d, (len, side) => {
        b.use(PATINA, { vary: 0.02, snow: 0.1 });
        plate(b, box(len - 0.03, 0.05, 0, 0.057), 0.006);
        if (side) motif(b, (u) => [(u - 0.5) * (len - 0.07), 0.008], 0.11, 0.08, Math.round(len / 0.075), 0, 1);
        const n = side % 2 ? 2 : 5;
        for (let k = 0; k < n; k++) {
          if (!side && k === 1) continue;
          const x = (k / (n - 1) - 0.5) * (len - 0.01);
          const h = side === 0 ? 0.77 : side === 2 ? 0.5 : x > 0 === (side === 1) ? 0.5 : 0.77;
          pole(b, [x, 0.05, 0.004], [x, h, 0.004], 0.018, WOOD_DARK, { tip: 'none', around: 5, bend: 0.1 });
        }
        if (side % 2) {
          b.use(WOOD, { vary: 0.05, snow: 0.2 });
          timber(b, -len / 2, 0.47, len / 2, 0.47, 0.034, 0.02);
          b.move(side === 1 ? -0.02 : 0.02, 0.64, 0.01, () => bronzeShield(b, 0.082, 9));
        }
      }));
      // La galerie : quatre colonnes peintes, une sablière en dents de couleur.
      for (const x of [-0.46, -0.17, 0.13, 0.46]) b.move(x, 0.055, 0.085, () => painted(b, 0.535, 0.029));
      b.use(WOOD, { vary: 0.03, snow: 0.3 });
      bar(b, [-0.51, 0.612, 0.085], [0.51, 0.612, 0.085], 0.05, 0.05);
      for (const x of [-0.46, 0.46]) bar(b, [x, 0.612, 0.085], [x, 0.612, -0.03], 0.04, 0.04);
    },
    roof: (b) => {
      for (const s of [front, back]) {
        tiles(b, s, { rows: 7, wide: 0.075, thick: 0.02, paint: toothed(b, SHINGLE, 4) });
        for (const u of [0, 1]) b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.03, 0.5, 1.02].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.008, p[2]] as Vec3; }), 0.022, 4);
      }
      coping(b, (f) => [(f - 0.5) * 1.06, 1.018, -0.2], 13, 0.04, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
      for (const q of [-1, 1]) b.move(q * 0.53, 1.03, -0.2, () => b.turn(q > 0 ? 0 : Math.PI, () => prow(b, 0.82)));
      b.move(0.06, 1.02, -0.2, () => b.turn(0.12, () => b.roll(-0.34, () => greatAxe(b, 0.5))));
    },
    trade: (b) => {
      b.move(-0.315, 0.06, -0.03, () => roundDoor(b, 0.118, { frame: PATINA, sill: '#b9b0a2', step: 0.09 }));
      rack(b, -0.11, 0.07, 0.43, 0.0, ['axe', 'saw', 'hammer'], BRONZED, WOOD_DARK, 1.1);
      // L'auvent et l'établi, à la place des premiers.
      b.move(0.31, 0, 0, () => {
        for (const s of [-1, 1]) b.use(PATINA, { vary: 0.02, snow: 0.2 }).move(s * 0.225, 0, 0.42, () => { b.lathe([[0.02, -0.2], [0.016, 0.5]], 7); b.use(BRONZE_CAP, { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.51, 0, () => b.ball(0.024, 0.024, 0.024, { detail: 0 })); });
        awning(b, 0.44, [0.625, 0.12], [0.485, 0.42], 5, 1.06, 0.02);
        b.move(0, 0.02, 0.285, () => {
          bench(b, 0.42, 0.17, 0.2, () => b.use('#d9a86c', { vary: 0.03, snow: 0.3 }), () => b.use(WOOD_DARK, { vary: 0.05, snow: 0.2 }));
          // Une hache que l'on emmanche, des lames neuves, un marteau.
          b.move(-0.17, 0.218, 0.03, () => b.turn(0.25, () => b.roll(-Math.PI / 2, () => axe(b, 0.2, 0.85, BRONZED))));
          for (let k = 0; k < 3; k++) b.use(BRONZED, { glow: 1, vary: 0.05, snow: 0.2 }).move(0.09 + k * 0.038, 0.2145 + k * 0.0045, -0.03 + k * 0.022, () => b.turn(0.5, () => b.pitch(-Math.PI / 2, () => b.slab([[-0.013, -0.03], [0.013, -0.03], [0.03, 0.035], [-0.03, 0.035]], 0.014))));
        });
      });
      // Le tour à perche : deux poupées, l'ouvrage, la perche qui le fait tourner.
      b.move(-0.13, 0, 0.44, () => b.turn(-0.12, () => {
        b.use(WOOD_DARK, { vary: 0.05, snow: 0.3 });
        for (const s of [-1, 1]) for (const q of [-1, 1]) bar(b, [s * 0.15, -0.06, q * 0.075], [s * 0.14, 0.16, q * 0.02], 0.026, 0.026);
        b.use('#c79a66', { vary: 0.05, snow: 0.4 });
        for (const q of [-1, 1]) b.move(0, 0.15, q * 0.032, () => b.box(0.4, 0.034, 0.034, { bevel: 0 }));
        for (const s of [-1, 1]) b.use(PATINA, { vary: 0.03, snow: 0.4 }).move(s * 0.13, 0.13, 0, () => b.box(0.04, 0.17, 0.06, { bevel: 0.008, taper: 0.8 }));
        b.use('#ecc795', { vary: 0.02, snow: 0.2 });
        upright(b, [-0.11, 0.25, 0], [0.11, 0.25, 0], () => b.lathe([[0.018, 0], [0.034, 0.02], [0.02, 0.045], [0.042, 0.085], [0.036, 0.115], [0.018, 0.14], [0.036, 0.17], [0.03, 0.2], [0.016, 0.22]], 9));
        pole(b, [-0.24, -0.1, -0.09], [-0.2, 0.36, -0.07], 0.016, WOOD, { around: 5, tip: 'none' });
        b.use('#c79a66', { vary: 0.03, snow: 0.3 }).tube([[-0.2, 0.34, -0.07], [-0.13, 0.45, -0.045], [-0.05, 0.49, -0.02], [0.0, 0.475, 0]], [0.014, 0.012, 0.009, 0.007], 5);
        b.use(ROPE, { vary: 0 }).tube([[0, 0.475, 0], [0, 0.28, 0.03]], 0.005, 3).tube([[0, 0.22, 0.03], [0.02, 0.03, 0.1]], 0.005, 3);
        b.use(WOOD, { vary: 0.05 });
        bar(b, [0.02, 0.028, 0.12], [-0.05, 0.02, -0.02], 0.05, 0.012);
      }));
      // La meule, son bac, sa manivelle.
      b.move(-0.5, 0, 0.26, () => b.turn(0.2, () => {
        b.use(WOOD_DARK, { vary: 0.05, snow: 0.3 });
        for (const q of [-1, 1]) for (const s of [-1, 1]) bar(b, [s * 0.09, -0.06, q * 0.05], [s * 0.012, 0.18, q * 0.042], 0.022, 0.02, [1, 0, 0]);
        b.move(0, 0.19, 0, () => {
          b.use('#cfc6b6', { vary: 0.02, snow: 0.3 });
          puck(b, 0.115, 0.058, 18);
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 });
          puck(b, 0.05, 0.068, 12);
          b.use(BRONZED, { glow: 1, vary: 0, snow: 0.1 });
          puck(b, 0.02, 0.15, 8);
          bar(b, [0, 0, 0.07], [0.05, 0.05, 0.07], 0.012, 0.012);
          b.tube([[0.05, 0.05, 0.066], [0.05, 0.05, 0.11]], 0.009, 5);
        });
        b.use(WOOD, { vary: 0.05, snow: 0.3 }).move(0, -0.01, 0, () => b.box(0.17, 0.07, 0.075, { bevel: 0.006 }));
      }));
    },
    decor: (b) => {
      pile(b, 0.6, -0.02, 1.57, 6, 0.8);
      basket(b, 0.44, 0.49, 0.9, '#e0a24c');
      jar(b, -0.6, 0.02, 1.0);
      shavings(b, -0.14, 0.54, 0.13, 12, ['#ecc795', '#d8ae78']);
      slabs(b, [[-0.31, 0.2, 0.06], [-0.33, 0.32, 0.065], [-0.37, 0.45, 0.055]], ['#b9b0a2', '#a39a8c']);
    },
  };
})();

// ----------------------------------------------- atelier, médiéval (3)

/** Un maillet de géant, cerclé de laiton. */
function greatHammer(b: Builder, long: number): void {
  b.use(WOOD_PALE, { vary: 0.03, snow: 0.4 }).tube([[0, -0.08, 0], [0, long * 0.5, 0], [0, long + 0.09, 0]], [0.026, 0.023, 0.025], 8);
  for (const y of [0.32, 0.54]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, long * y, 0, () => b.lathe([[0.024, 0], [0.032, 0.004], [0.032, 0.044], [0.024, 0.048]], 8));
  b.move(0, long, 0, () => {
    b.use('#8d979c', { vary: 0.02, snow: 0.6 }).box(0.17, 0.115, 0.115, { bevel: 0.014, middle: true });
    for (const s of [-1, 1]) {
      b.use(BRASS, { glow: 1, vary: 0, snow: 0.4 }).move(s * 0.09, 0, 0, () => b.box(0.026, 0.13, 0.13, { bevel: 0.008, middle: true }));
      b.use('#a9b4b9', { vary: 0.02, snow: 0.6 }).move(s * 0.13, 0, 0, () => b.box(0.066, 0.15, 0.15, { bevel: 0.024, middle: true }));
    }
  });
}

/** Médiéval : la maison de la guilde, son étage en surplomb, la grande roue qui mène la scie. */
export const guild: Craft = (() => {
  const [cx, cz, w, d] = [0.07, -0.19, 0.7, 0.4];
  const [w2, d2, z2] = [0.78, 0.5, -0.16];
  const [low, eave, peak] = [0.36, 0.67, 1.16];
  const face = cz + d / 2;
  const roof = slopes(0.92, 0.7, eave - 0.045, peak, 0.03, 0.025);
  return {
    seed: 3043,
    base: (b) => ground(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 0.4), 6, '#b59a70'),
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        b.use('#a2967f', { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.02), [[0.025, -0.3], [0.025, 0.05], [0, 0.07], [0, low]], false);
        walls(b, w, d, (len, side) => {
          blocks(b, sheer(len - 0.02, 0.07, low), 3, 0.12, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.011, share: 0.72 });
          if (side === 2) for (const x of [-0.2, 0.2]) b.move(x, 0.13, 0.008, () => sash(b, 0.09, 0.14, { frame: '#d9cdb5', round: true, lit: x > 0 }));
          if (side === 1) b.move(0, 0.13, 0.008, () => sash(b, 0.09, 0.14, { frame: '#d9cdb5', round: true, lit: true }));
        });
      });
      b.move(cx, 0, z2, () => {
        b.use(PLASTER, { vary: 0.015, snow: 0.2 });
        loft(b, oblong(w2, d2, 0.015), [[-0.04, low - 0.012], [0, low], [0, eave + 0.02]], false);
        walls(b, w2, d2, (len, side) => {
          b.use(OAK, { vary: 0.07, snow: 0.2 });
          const n = side % 2 ? 4 : 7;
          for (let k = 0; k < n; k++) b.move(((k + 0.5) / n - 0.5) * len, low - 0.055, -0.04, () => plate(b, box(0.03, 0.05), 0.05));
          framed(b, len, low, eave, side % 2 ? 4 : 6, { brace: side % 2 ? 'cross' : 'ends' });
          if (side % 2 === 0) for (const x of side ? [-0.19, 0.19] : [-0.19, -0.065]) b.move(x, low + 0.09, 0.004, () => sash(b, 0.09, 0.13, { frame: OAK, lit: x < -0.1, bars: [1, 1] }));
          if (side % 2) {
            b.use(PLASTER, { vary: 0.015, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave], [len / 2, eave], [0, peak - 0.05]], 0.03));
            b.use(OAK, { vary: 0.07, snow: 0.2 });
            timber(b, 0, eave + 0.19, 0, peak - 0.08, 0.028, 0.016);
            timber(b, -len * 0.28, eave + 0.18, len * 0.28, eave + 0.18, 0.026, 0.014);
            for (const s of [-1, 1]) timber(b, s * len * 0.42, eave + 0.01, s * 0.06, eave + 0.17, 0.022, 0.012);
            b.move(0, eave + 0.05, 0.004, () => sash(b, 0.07, 0.095, { frame: OAK, round: true, lit: true, bars: [1, 0] }));
          }
        });
      });
    },
    roof: (b) => b.move(cx, 0, z2, () => {
      for (const s of roof) {
        scales(b, s, { rows: 8, wide: 0.088, paint: toothed(b, TILE, 4) });
        for (const u of [0, 1]) b.use(OAK, { vary: 0.03, snow: 0.6 }).tube([0, 0.35, 0.7, 1].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.002, p[2]] as Vec3; }), 0.019, 4);
      }
      coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 11, 0.032, () => b.use(TILE[2], { vary: 0.07 }));
      for (const q of [-1, 1]) b.use(BRASS, { glow: 1, snow: 0.3 }).move(q * 0.44, peak + 0.04, 0, () => b.lathe([[0.02, 0], [0.012, 0.035], [0.022, 0.052], [0, 0.11]], 6));
      // La lucarne du palan, sa poutre et sa charge.
      b.move(-0.19, eave + 0.02, 0.22, () => {
        b.use(PLASTER, { vary: 0.015, snow: 0.2 }).move(0, 0, -0.18, () => plate(b, [[-0.085, 0], [0.085, 0], [0.085, 0.2], [0, 0.29], [-0.085, 0.2]], 0.18));
        b.use(OAK, { vary: 0.07, snow: 0.2 });
        for (const s of [-1, 1]) { timber(b, s * 0.075, 0, s * 0.075, 0.2, 0.022, 0.014); timber(b, s * 0.09, 0.19, 0, 0.285, 0.022, 0.015); }
        b.move(0, 0.03, 0.002, () => sash(b, 0.095, 0.15, { frame: OAK, lit: true, bars: [1, 1] }));
        b.turn(Math.PI / 2, () => { for (const s of slopes(0.3, 0.25, 0.17, 0.31)) b.move(0.095, 0, 0, () => scales(b, s, { rows: 3, wide: 0.08, paint: (row) => b.use(row ? TILE[row - 1] : CREAM, { vary: 0.05, snow: 1 }) })); });
        b.use(OAK, { vary: 0.03, snow: 0.4 });
        bar(b, [0, 0.262, -0.02], [0, 0.262, 0.17], 0.026, 0.03);
      });
      b.move(0.22, peak + 0.01, 0, () => b.turn(0.1, () => b.roll(-0.3, () => greatHammer(b, 0.36))));
    }),
    trade: (b) => {
      b.move(cx - 0.065, 0.05, face + 0.012, () => roundDoor(b, 0.115, { frame: OAK, sill: '#b6a98f', metal: '#4a4542', step: 0.12 }));
      // L'établi du maître sous l'auvent.
      b.move(0.345, 0, 0, () => {
        rack(b, -0.13, 0.12, 0.33, face + 0.035, ['hammer', 'saw', 'axe', 'hammer'], STEEL, OAK, 0.72);
        for (const s of [-1, 1]) pole(b, [s * 0.205, -0.2, 0.4], [s * 0.2, 0.475, 0.385], 0.014, OAK, { around: 5 });
        awning(b, 0.41, [0.575, 0.095], [0.465, 0.4], 5, 1.06, 0.014);
        b.move(0, 0.01, 0.28, () => {
          bench(b, 0.38, 0.17, 0.2, () => b.use('#c8935c', { vary: 0.03, snow: 0.3 }), () => b.use(OAK, { vary: 0.05, snow: 0.2 }));
          b.move(0.12, 0.206, 0.02, () => vise(b, 0.9, '#5b5450', STEEL));
          b.move(-0.16, 0.222, 0.035, () => b.turn(0.2, () => b.roll(-Math.PI / 2, () => hammer(b, 0.17, 0.9))));
          b.use('#ecc795', { vary: 0.03, snow: 0.2 }).move(-0.05, 0.208, -0.035, () => b.turn(-0.1, () => b.box(0.2, 0.018, 0.05, { bevel: 0 })));
        });
      });
      // La grande roue où l'on marche, et la scie de long qu'elle mène.
      b.move(-0.41, 0.275, 0.165, () => {
        wheel(b, 0.225, 0.095, { rim: () => b.use('#8f6440', { vary: 0.03, snow: 0.5 }), spoke: () => b.use(OAK, { vary: 0.04, snow: 0.3 }), slats: 18, slat: () => { b.use('#c79a66', { vary: 0.08, snow: 0.4 }).box(0.052, 0.012, 0.09, { bevel: 0, middle: true }); } });
        for (let k = 0; k < 6; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.2 }).roll((k * TAU) / 6 + 0.52, () => b.move(0, 0.207, 0.058, () => b.slab([[-0.026, -0.017], [0.026, -0.017], [0.026, 0.017], [-0.026, 0.017]], 0.006)));
        b.use('#4a4542', { vary: 0.02, snow: 0.2 }).tube([[0, 0, 0.04], [0, 0, 0.12]], 0.016, 6);
        b.use(BRASS, { glow: 1, snow: 0.2 }).move(0, 0, 0.12, () => b.ball(0.024, 0.024, 0.016, { detail: 0 }));
      });
      b.use(OAK, { vary: 0.05, snow: 0.3 });
      for (const s of [-1, 1]) for (const q of [-1, 1]) bar(b, [-0.41 + s * 0.13, -0.1, 0.165 + q * 0.082], [-0.41 + s * 0.012, 0.28, 0.165 + q * 0.082], 0.026, 0.02, [1, 0, 0]);
      b.move(-0.32, 0, 0.42, () => {
        for (const x of [-0.17, 0.17]) { b.use(OAK, { vary: 0.05, snow: 0.3 }); for (const q of [-1, 1]) bar(b, [x, -0.05, q * 0.085], [x, 0.115, q * 0.02], 0.026, 0.024); }
        // La grume, déjà fendue jusqu'à la lame.
        b.use('#8f6440', { vary: 0.05, snow: 0.6 });
        upright(b, [-0.235, 0.165, 0], [0.235, 0.165, 0], () => b.lathe([[0.05, 0], [0.053, 0.47]], 10));
        b.use('#ecc795', { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) upright(b, [s * 0.234, 0.165, 0], [s * 0.3, 0.165, 0], () => b.lathe([[0.052, 0], [0.046, 0.004], [0, 0.005]], 10));
        b.move(0.125, 0.2175, 0, () => b.box(0.215, 0.004, 0.012, { bevel: 0 }));
        // Le châssis et la lame, face à la rue.
        b.use(OAK, { vary: 0.04, snow: 0.4 });
        for (const x of [-0.115, 0.115]) b.move(x, 0.05, 0.075, () => b.box(0.026, 0.4, 0.026, { bevel: 0 }));
        for (const y of [0.4, 0.075]) b.move(0, y, 0.075, () => b.box(0.27, 0.03, 0.03, { bevel: 0 }));
        b.use('#c3ccd0', { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.1, 0.075, () => {
          b.box(0.036, 0.305, 0.008, { bevel: 0 });
          for (let k = 0; k < 9; k++) b.slab([[0.017, 0.012 + k * 0.032], [0.036, 0.028 + k * 0.032], [0.017, 0.044 + k * 0.032]], 0.0075);
        });
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, 0.397, 0.075, () => b.box(0.075, 0.037, 0.038, { bevel: 0 }));
      });
      // L'enseigne : un marteau doré sur un disque à la couleur du joueur.
      b.move(cx + 0.055, 0.5, z2 + d2 / 2, () => {
        b.use('#4a4542', { snow: 0.3 }).tube([[0, 0.06, 0], [0, 0.065, 0.17]], 0.007, 4).tube([[0, 0.0, 0], [0, 0.06, 0.1]], 0.005, 3);
        b.move(0, -0.018, 0.125, () => {
          b.use(OAK, { vary: 0.03 });
          puck(b, 0.062, 0.014, 14);
          b.use(WHITE, { tint: 1, vary: 0 });
          puck(b, 0.052, 0.02, 14);
          b.use(BRASS, { glow: 1, vary: 0, snow: 0.1 }).box(0.012, 0.07, 0.028, { bevel: 0, middle: true });
          b.move(0, 0.022, 0, () => b.box(0.056, 0.024, 0.03, { bevel: 0, middle: true }));
        });
      });
    },
    decor: (b) => {
      planks(b, -0.6, 0.02, 0.0, 0.25, 3, { l: 0.3, n: 2 });
      b.move(0.56, 0, 0.1, () => barrel(b, 0.85));
      shavings(b, -0.26, 0.53, 0.12, 12, ['#ecc795', '#e2bd8a']);
      slabs(b, [[0.0, 0.3, 0.06], [0.04, 0.42, 0.065], [0.01, 0.55, 0.06]], ASHLAR);
      // Une jardinière à l'étage.
      b.move(cx - 0.128, low + 0.045, z2 + d2 / 2 + 0.03, () => {
        b.use(WOOD, { vary: 0.05, snow: 0.4 }).box(0.24, 0.036, 0.05, { bevel: 0 });
        for (let k = 0; k < 5; k++) b.use('#7fae4b', { sway: 0.02 }).move(-0.09 + k * 0.045, 0.042, 0.002, () => b.ball(0.026, 0.02, 0.023, { detail: 0 }));
        blooms(b, 7, (k) => [-0.096 + k * 0.032, 0.058 + (k % 2) * 0.007, 0.012], 0.013, ['#ff8fb0', '#ffffff', '#ffd9e4']);
      });
    },
  };
})();

// --------------------------------------------- atelier, industriel (4)

/** Industriel : la manufacture, trois dents de scie vitrées, la machine, ses courroies, la scie circulaire. */
export const manufactory: Craft = (() => {
  const [w, d, cz, top, rise, lean] = [1.0, 0.48, -0.2, 0.52, 0.31, 0.1];
  const [n, face] = [3, cz + d / 2];
  const step = w / n;
  // Le bas du pan d'ardoises, à gauche ; la verrière est au bout, à `step`.
  const teeth = Array.from({ length: n }, (_, k) => -w / 2 + k * step);
  const peak = step - lean;
  const [zf, zb] = [face + 0.028, cz - d / 2 - 0.028];
  return {
    seed: 3044,
    base: (b) => {
      ground(b, (a) => 0.705 + 0.015 * Math.sin(a * 4 + 1), 4, '#b9a68c');
      b.use(DRESSED, { vary: 0.02, snow: 0.5 }).move(0, 0, cz, () => loft(b, oblong(w, d, 0.015), [[0.028, -0.3], [0.028, 0.055], [0.008, 0.075]], false));
    },
    walls: (b) => b.move(0, 0, cz, () => {
      b.use(BRICK, { vary: 0.012, snow: 0.2 });
      loft(b, oblong(w, d, 0.015), [[0, 0.065], [0, top]], false);
      for (const x of teeth) b.use(BRICK, { vary: 0.012, snow: 0.2 }).slab([[x + 0.004, top], [x + step - 0.004, top], [x + peak, top + rise - 0.012]], d);
      quoins(b, w, d, 0.075, top - 0.04, 0.068, 0.045);
      walls(b, w, d, (len, side) => {
        bricks(b, len - 0.13, 0.085, top - 0.12, KILN, 0.24, 0.064, 0.031);
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        plate(b, box(len + 0.02, 0.026, 0, top - 0.026), 0.016);
        if (!side) return void b.move(-0.36, 0.14, 0.004, () => sash(b, 0.15, 0.26, { frame: DRESSED, round: true, lit: true, bars: [2, 2], edge: 0.02 }));
        const xs = side % 2 ? [-0.1, 0.1] : [-1, 0, 1].map((k) => k * step);
        for (const x of xs) b.move(x, 0.15, 0.004, () => sash(b, side % 2 ? 0.1 : 0.15, 0.24, { frame: DRESSED, round: true, lit: x === 0 || x === 0.1, bars: [side % 2 ? 1 : 2, 2], edge: 0.02 }));
      });
      // Un œil rond dans chaque dent.
      walls(b, w, d, (_, side) => { for (const x of teeth) b.move((side ? -1 : 1) * (x + peak - 0.045), top + 0.06, 0.002, () => { b.use(DRESSED, { vary: 0, snow: 0.3 }); plate(b, disc(0.052, 0, 12), 0.01); b.use(side ? GLASS : LAMP, { glow: side ? 1 : 2, snow: 0, vary: 0 }).move(0, 0.014, 0.0125, () => b.face(disc(0.038, 0, 12).map(([p, q]): Vec3 => [p, q, 0]))); }); }, [0, 2]);
    }),
    roof: (b) => {
      teeth.forEach((x, k) => {
        const slope = pan([x, top + 0.012, zb], [x, top + 0.012, zf], [x + peak - 0.008, top + rise + 0.004, zf], [x + peak - 0.008, top + rise + 0.004, zb]);
        tiles(b, slope, { rows: 6, wide: 0.075, thick: 0.013, under: '#35424f', paint: toothed(b, SLATE, 2, 2) });
        // La verrière de la dent.
        const light = pan([x + step + 0.012, top + 0.006, zf - 0.02], [x + step + 0.012, top + 0.006, zb + 0.02], [x + peak + 0.006, top + rise, zb + 0.02], [x + peak + 0.006, top + rise, zf - 0.02]);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
          const lit = (i + k * 2 + j) % 3 === 0;
          b.use(lit ? LAMP : GLASS, { glow: lit ? 2 : 1, snow: 0.2, vary: 0.05 }).face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => light(p / 5, q / 2)));
        }
        b.use(IRON, { vary: 0.02, snow: 0.4 });
        for (let i = 0; i <= 5; i++) b.tube([over(light, i / 5, 0, 0.002), over(light, i / 5, 1, 0.002)], 0.007, 4);
        b.tube([over(light, 0, 0.5, 0.002), over(light, 1, 0.5, 0.002)], 0.006, 4);
        // Les rives de pierre dessinent la dent.
        b.use(DRESSED, { vary: 0.02, snow: 0.7 });
        for (const z of [zf - 0.004, zb + 0.004]) {
          bar(b, [x + step + 0.008, top - 0.004, z], [x + peak, top + rise + 0.006, z], 0.036, 0.028, [0, 0, 1]);
          bar(b, [x + peak, top + rise + 0.006, z], [x, top + 0.004, z], 0.034, 0.034, [0, 0, 1]);
        }
        b.use(COPPER, { vary: 0.03, snow: 0.6 }).tube([[x + peak - 0.002, top + rise + 0.018, zb - 0.01], [x + peak - 0.002, top + rise + 0.018, zf + 0.01]], 0.019, 6);
      });
      // L'enseigne : une roue dentée dorée, un marteau en travers.
      b.move(0.02, top + rise, face, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) b.tube([[s * 0.09, -0.12, 0], [s * 0.075, 0.13, 0]], 0.011, 5);
        b.move(0, 0.225, 0, () => {
          cog(b, 0.2, 12, 0.04, { rim: () => b.use(BRASS, { glow: 1, vary: 0.02, snow: 0.4 }), spokes: 0 });
          b.use(DRESSED, { vary: 0, snow: 0.3 });
          puck(b, 0.126, 0.02, 18);
          b.roll(-0.62, () => b.move(0, -0.215, 0, () => {
            b.use(IRON, { vary: 0.02, snow: 0.4 }).box(0.034, 0.4, 0.062, { bevel: 0 });
            b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).move(0, 0.37, 0, () => b.box(0.21, 0.1, 0.085, { bevel: 0.012, middle: true }));
            for (const s of [-1, 1]) b.use(DRESSED, { vary: 0, snow: 0.4 }).move(s * 0.075, 0.37, 0, () => b.box(0.018, 0.108, 0.093, { bevel: 0, middle: true }));
          }));
        });
      });
    },
    trade: (b) => {
      b.move(-0.055, 0.06, face + 0.006, () => roundDoor(b, 0.115, { frame: DRESSED, sill: DRESSED, metal: BRASS, step: 0.1 }));
      // La machine : chaudière de cuivre, piston, volant ; la courroie monte à la poulie, puis file à la scie.
      const [fly, high, low]: Vec3[] = [[-0.3, 0.2, 0.05], [-0.2, 0.455, 0.05], [0.24, 0.235, 0.03]];
      b.move(-0.5, 0, 0.27, () => {
        for (const x of [-0.05, 0.1]) b.use(DRESSED, { vary: 0.03, snow: 0.4 }).move(x, -0.08, 0, () => b.box(0.045, 0.14, 0.13, { bevel: 0.006 }));
        b.use(COPPER, { vary: 0.02, snow: 0.5 });
        upright(b, [-0.1, 0.13, 0], [0.13, 0.13, 0], () => b.lathe([[0, -0.028], [0.045, -0.02], [0.074, 0], [0.074, 0.22], [0.045, 0.24], [0, 0.246]], 14));
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.3 });
        for (const x of [-0.06, 0.09]) upright(b, [x, 0.13, 0], [x + 0.1, 0.13, 0], () => b.lathe([[0.074, 0], [0.081, 0.003], [0.081, 0.019], [0.074, 0.022]], 14));
        b.use(IRON, { vary: 0.02, snow: 0.3 }).move(-0.045, 0.19, 0, () => b.lathe([[0.024, 0], [0.02, 0.16], [0.034, 0.17], [0.034, 0.2], [0.02, 0.2], [0.018, 0.1]], 9));
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.3 }).move(0.05, 0.2, 0, () => { b.lathe([[0.022, 0], [0.016, 0.03], [0.02, 0.045], [0, 0.062]], 8); });
      });
      b.move(fly[0], fly[1], 0.27, () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
        annulus(b, 0.128, 0.16, 0.04, 22);
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.3 });
        annulus(b, 0.158, 0.17, 0.05, 22);
        b.use(IRON, { vary: 0.02, snow: 0.3 });
        for (let k = 0; k < 3; k++) b.roll((k * TAU) / 6 + 0.2, () => b.box(0.02, 0.27, 0.022, { bevel: 0, middle: true }));
        puck(b, 0.05, 0.05, 12);
        b.move(0, 0, 0.045, () => puck(b, fly[2], 0.034, 12));
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.2 });
        puck(b, 0.018, 0.16, 8);
        bar(b, [-0.12, -0.07, 0.034], [0, 0, 0.034], 0.016, 0.016);
      });
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (const s of [-1, 1]) bar(b, [fly[0] + s * 0.07, -0.05, 0.225], [fly[0], fly[1], 0.225], 0.022, 0.016, [1, 0, 0]);
      const line = 0.315;
      belt(b, fly, high, line, 0.026);
      b.move(high[0], high[1], line, () => { b.use(BRASS, { glow: 1, vary: 0, snow: 0.2 }); puck(b, high[2] - 0.001, 0.072, 14); b.use(IRON, { snow: 0.2 }); puck(b, 0.016, 0.1, 8); b.tube([[0, 0, 0], [0, 0, -line + face]], 0.012, 5); });
      belt(b, high, low, line + 0.03, 0.022);
      // L'établi de fonte, la scie circulaire, la planche qui avance.
      b.move(0.335, 0, 0, () => {
        for (const s of [-1, 1]) b.use(IRON, { vary: 0.02, snow: 0.3 }).tube([[s * 0.21, -0.1, 0.43], [s * 0.21, 0.485, 0.42]], [0.016, 0.011], 6);
        awning(b, 0.42, [0.6, face + 0.012], [0.48, 0.43], 5, 1.06, 0.012);
        b.move(0, 0, 0.29, () => {
          bench(b, 0.4, 0.18, 0.21, () => b.use('#5f7f7a', { vary: 0.02, snow: 0.3 }), () => b.use(IRON, { vary: 0.02, snow: 0.2 }));
          b.use('#e3eaec', { glow: 1, vary: 0, snow: 0.1 }).move(0.0, 0.225, 0.035, () => { puck(b, 0.078, 0.008, 20); for (let k = 0; k < 14; k++) b.roll((k * TAU) / 14, () => b.move(0, 0.076, 0, () => b.slab([[-0.012, 0], [0.012, 0], [0.01, 0.016]], 0.0075))); });
          b.use(BRASS, { glow: 1, vary: 0, snow: 0.1 }).move(0, 0.225, 0.035, () => puck(b, 0.02, 0.02, 8));
          b.use('#ecc795', { vary: 0.03, snow: 0.2 });
          for (const z of [0.002, 0.066]) b.move(-0.05, 0.2185, z, () => b.box(0.27, 0.02, 0.05, { bevel: 0 }));
          b.move(0.145, 0.21, -0.03, () => vise(b, 0.8, '#5b5450', STEEL));
        });
      });
      b.move(low[0], low[1], line + 0.03, () => { b.use(IRON, { snow: 0.2 }); puck(b, low[2] - 0.001, 0.03, 10); });
    },
    decor: (b) => {
      gaslight(b, 0.12, 0.56, 0.32);
      planks(b, 0.6, 0.02, 0.1, 0.15, 3, { l: 0.28, n: 2 });
      // Des caisses prêtes à partir.
      for (const [x, z, a, s] of [[-0.12, 0.5, 0.2, 1], [-0.24, 0.53, -0.25, 0.8]]) b.move(x, 0.01, z, () => b.turn(a, () => b.size(s, s, s, () => {
        b.use('#c79a66', { vary: 0.04, snow: 0.5 }).box(0.11, 0.09, 0.1, { bevel: 0 });
        b.use('#96693f', { vary: 0.04, snow: 0.4 });
        for (const y of [0.012, 0.072]) b.move(0, y, 0, () => b.box(0.118, 0.014, 0.108, { bevel: 0 }));
      })));
      slabs(b, [[-0.045, 0.24, 0.06], [-0.02, 0.36, 0.065]], ['#d8cab0', '#cbbca2']);
      for (const [x, z, r] of [[-0.62, 0.06, 0.05], [0.56, -0.3, 0.05]]) shrub(b, x, 0.05, z, r, 9);
    },
  };
})();

// ---------------------------------------------- atelier, atomique (5)

/** Une articulation du bras, d'axe z. */
function joint(b: Builder, r: number): void {
  b.use(SHELLAC, { vary: 0, snow: 0.5 });
  puck(b, r, 0.115, 16);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
  puck(b, r * 0.76, 0.125, 14);
  b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 });
  puck(b, r * 0.32, 0.145, 10);
}

/** Atomique : un toit plissé en accordéon, le tapis roulant pour établi, un bras mécanique qui brandit la clé. */
export const assembly: Craft = (() => {
  const [w, zb, zf, floor] = [0.92, -0.47, -0.04, 0.05];
  const folds = 6;
  // Le toit monte vers la rue ; chaque pli avance en pointe.
  const crest = (j: number, back: boolean): Vec3 => {
    const x = (j / (folds * 2) - 0.5) * 1.06;
    const up = j % 2;
    return back ? [x * 0.95, 0.5 + up * 0.075, zb - 0.035 - up * 0.02] : [x, 0.63 + up * 0.13 + Math.abs(x) * 0.06, 0.12 + up * 0.075];
  };
  return {
    seed: 3045,
    base: (b) => {
      plaza(b, (a) => 0.705 + 0.01 * Math.sin(a * 3), TERRAZZO, '#93b24d', 8);
      b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).move(0, 0, (zb + zf) / 2, () => loft(b, oblong(w + 0.06, zf - zb + 0.06, 0.05, 2), [[0, -0.2], [0, floor - 0.008], [-0.01, floor]]));
    },
    walls: (b) => {
      const [cz, d] = [(zb + zf) / 2, zf - zb];
      b.use(SEA, { glow: 1, snow: 0, vary: 0 }).turn(Math.PI / 2, () => b.slab([[-zf, floor], [-zb, floor], [-zb, 0.485], [-zf, 0.575]], w));
      b.move(0, 0, cz, () => walls(b, w, d, (len, side) => {
        const n = side % 2 ? 4 : 9;
        const roofAt = (x: number): number => (side === 0 ? 0.575 : side === 2 ? 0.485 : lerp(0.485, 0.575, 0.5 - ((side === 1 ? 1 : -1) * x) / len));
        for (let k = 0; k < n; k++) {
          const [x0, x1] = [(k / n - 0.5) * len, ((k + 1) / n - 0.5) * len];
          const kind = side === 0 ? [0, 3, 0, 2, 1, 1, 1, 0, 3][k] : [1, 0, 2, 1, 3, 1, 0, 2, 1][(k + side) % 9];
          if (kind) b.use([SEA, TEAK, MINT, LAMP][kind], { vary: 0.04, snow: 0, glow: kind === 3 ? 2 : 0 }).face([[x0, floor, 0.003], [x1, floor, 0.003], [x1, roofAt(x1), 0.003], [x0, roofAt(x0), 0.003]]);
        }
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        for (let k = 0; k <= n; k++) { const x = (k / n - 0.5) * len; bar(b, [x, floor, 0.004], [x, roofAt(x) - 0.004, 0.004], 0.014, 0.022); }
      }));
      // Un triangle de lumière sous chaque pli, devant et derrière.
      for (const [z, y0, back] of [[zf, 0.57, false], [zb, 0.48, true]] as const) for (let j = 0; j < folds; j++) {
        const at = (k: number): Vec3 => { const [p, q] = [crest(k, false), crest(k, true)]; const f = (z - q[2]) / (p[2] - q[2]); return [Math.max(-w / 2, Math.min(w / 2, lerp(q[0], p[0], f))), Math.max(y0, lerp(q[1], p[1], f) - 0.022), z]; };
        const line = [at(j * 2), at(j * 2 + 2), at(j * 2 + 1)];
        b.use(j % 2 ? SHELLAC : LAMP, { glow: j % 2 ? 0 : 2, vary: 0, snow: 0 }).face(back ? line.reverse() : line);
      }
      // Les poteaux en V portent la pointe du toit.
      b.use(SHELLAC, { vary: 0.01, snow: 0.2 });
      for (const j of [1, 11]) for (const q of [-1, 1]) { const p = crest(j + q, false); b.tube([[crest(j, false)[0], 0, 0.125], [p[0] * 0.98, p[1] - 0.012, 0.11]], [0.01, 0.014], 5); }
    },
    roof: (b) => {
      const drop = ([x, y, z]: Vec3): Vec3 => [x, y - 0.026, z];
      for (let j = 0; j < folds * 2; j++) {
        const [a, c, e, f] = [crest(j, false), crest(j + 1, false), crest(j + 1, true), crest(j, true)];
        if (j % 2) b.use(CREAM, { vary: 0.01, snow: 0.8 }); else b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.8 });
        b.face([a, c, e]).face([a, e, f]);
        b.use(TEAK, { vary: 0.03, snow: 0 }).face([drop(e), drop(c), drop(a)]).face([drop(f), drop(e), drop(a)]);
        b.use(SHELLAC, { vary: 0, snow: 0.8 }).face([drop(a), drop(c), c, a]).face([drop(e), drop(f), f, e]);
        if (j % 2 === 0) b.tube([[c[0], c[1] + 0.002, c[2] + 0.004], [e[0], e[1] + 0.002, e[2] - 0.004]], 0.009, 4);
      }
      for (const j of [0, folds * 2]) { const [p, q] = [crest(j, false), crest(j, true)]; b.use(SHELLAC, { vary: 0, snow: 0.8 }); b.face(j ? [drop(p), drop(q), q, p] : [drop(q), drop(p), p, q]); }
      // Le mât de l'enseigne : trois pastilles, une étoile.
      b.move(0.33, 0, -0.38, () => {
        b.use(SHELLAC, { vary: 0, snow: 0.4 }).tube([[0, 0.45, 0], [0, 1.16, 0]], [0.016, 0.009], 6);
        for (const [y, r, c] of [[0.8, 0.055, MUSTARD], [0.93, 0.045, ''], [1.03, 0.034, MINT]] as const) { b.use(c || WHITE, { tint: c ? 0 : 1, vary: 0, snow: 0.2 }).move(0, y, 0, () => puck(b, r, 0.03, 14)); }
        b.move(0, 1.22, 0, () => starburst(b, 0.12, 12));
      });
    },
    trade: (b) => {
      b.move(-0.075, floor, zf + 0.006, () => roundDoor(b, 0.115, { frame: SHELLAC, sill: SHELLAC, step: 0.1, leaf: porthole(b, 0.115, () => b.use(SHELLAC, { vary: 0, snow: 0 }), () => b.use(LAMP, { glow: 2, snow: 0, vary: 0 })) }));
      // Le tapis roulant : l'établi, sous l'auvent. Il sort d'une machine ronde.
      b.move(0, 0, 0.32, () => {
        const [x0, x1, y] = [-0.14, 0.5, 0.2];
        for (const x of [-0.08, 0.13, 0.34]) for (const q of [-1, 1]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube([[x + 0.02, 0.02, q * 0.075], [x, y - 0.03, q * 0.055]], 0.008, 4);
        belt(b, [x0, y - 0.022, 0.022], [x1, y - 0.022, 0.022], 0, 0.13, '#4d5a5e');
        for (const q of [-1, 1]) b.use(SHELLAC, { vary: 0, snow: 0.5 }).move((x0 + x1) / 2, y - 0.022, q * 0.074, () => b.box(x1 - x0 + 0.02, 0.036, 0.016, { bevel: 0.004, middle: true }));
        b.use('#7d8b8f', { vary: 0, snow: 0.1 });
        for (let k = 0; k < 9; k++) b.move(x0 + 0.03 + k * 0.066, y + 0.0095, 0, () => b.box(0.008, 0.003, 0.122, { bevel: 0 }));
        // La machine : un tonneau de menthe, une bouche sombre, un voyant.
        b.move(0.53, 0, 0, () => {
          b.use(MINT, { vary: 0.01, snow: 0.7 });
          loft(b, oblong(0.15, 0.24, 0.05, 3), [[0, 0], [0.004, 0.02], [0.004, 0.3], [-0.012, 0.34], [-0.04, 0.355]]);
          b.use(SHELLAC, { vary: 0, snow: 0.3 });
          loft(b, oblong(0.15, 0.24, 0.05, 3), [[0.003, 0.24], [0.01, 0.245], [0.01, 0.268], [0.003, 0.273]], false);
          b.turn(-Math.PI / 2, () => b.move(0, 0.165, 0.078, () => { b.use(DARK, { snow: 0, vary: 0 }); plate(b, box(0.13, 0.066), 0.004); }));
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, 0.15, 0.122, () => puck(b, 0.04, 0.016, 14));
          b.use('#ffd98a', { glow: 2, vary: 0, snow: 0 }).move(0, 0.355, 0, () => b.ball(0.026, 0.03, 0.026, { detail: 1 }));
        });
        // Ce qui en sort : marteau, roue dentée, clé, lame.
        b.move(0.36, y + 0.022, 0.0, () => b.turn(0.4, () => b.pitch(-Math.PI / 2, () => b.move(0, -0.055, 0, () => hammer(b, 0.12, 0.82, CHROME, TEAK)))));
        b.move(0.235, y + 0.02, 0, () => b.pitch(-Math.PI / 2, () => cog(b, 0.052, 9, 0.02, { rim: () => b.use(MUSTARD, { vary: 0, snow: 0.2 }), spokes: 3 })));
        b.move(0.1, y + 0.02, 0, () => b.turn(-0.35, () => b.pitch(-Math.PI / 2, () => b.move(0, -0.06, 0, () => wrench(b, 0.1, 0.62, () => b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }))))));
        b.move(-0.05, y + 0.02, 0, () => b.pitch(-Math.PI / 2, () => { b.use('#e3eaec', { glow: 1, vary: 0, snow: 0.1 }); puck(b, 0.05, 0.01, 16); b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }); puck(b, 0.02, 0.018, 10); }));
      });
      b.move(0.3, 0, 0, () => {
        for (const s of [-1, 1]) b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[s * 0.2, 0, 0.47], [s * 0.23, 0.555, 0.43]], [0.008, 0.012], 5);
        awning(b, 0.42, [0.63, 0.11], [0.55, 0.43], 5, 1.14, -0.035);
      });
      // Le bras : trois articulations, et la clé de géant.
      const [root, elbow, wrist]: Vec3[] = [[-0.42, 0.2, 0.26], [-0.55, 0.66, 0.26], [-0.27, 0.98, 0.26]];
      b.move(root[0], 0, root[2], () => {
        b.use(SHELLAC, { vary: 0, snow: 0.6 }).lathe([[0.135, 0], [0.135, 0.06], [0.12, 0.078], [0.07, 0.09]], 20);
        b.use(MUSTARD, { vary: 0.01, snow: 0.5 }).lathe([[0.085, 0.08], [0.07, 0.13], [0.06, 0.2]], 16);
      });
      const limb = (p: Vec3, q: Vec3, r0: number, r1: number): void => {
        b.use(MUSTARD, { vary: 0.01, snow: 0.6 }).tube([p, along(p, q, 0.5), q], [r0, (r0 + r1) * 0.46, r1], 8);
        b.use(SHELLAC, { vary: 0, snow: 0.5 }).tube([along(p, q, 0.42), along(p, q, 0.58)], [(r0 + r1) * 0.5, (r0 + r1) * 0.5], 8);
      };
      limb(root, elbow, 0.05, 0.04);
      limb(elbow, wrist, 0.042, 0.03);
      b.move(...root, () => joint(b, 0.078));
      b.move(...elbow, () => joint(b, 0.066));
      b.move(...wrist, () => {
        joint(b, 0.046);
        b.roll(-0.75, () => {
          for (const s of [-1, 1]) b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).tube([[s * 0.02, 0.03, 0], [s * 0.062, 0.075, 0], [s * 0.03, 0.125, 0]], [0.016, 0.014, 0.011], 6);
          b.move(0, 0.115, 0, () => b.roll(1.15, () => b.move(0, -0.2, 0, () => wrench(b, 0.4, 1.7, () => b.use('#b4c3ca', { glow: 1, vary: 0, snow: 0.4 }), () => b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 })))));
        });
      });
    },
    decor: (b) => {
      for (const [x, z, s] of [[-0.23, 0.12, 0.1], [0.58, 0.02, 0.09], [-0.6, -0.12, 0.1]]) agave(b, x, 0.03, z, s, 9);
      slabs(b, [[-0.06, 0.16, 0.055], [-0.22, 0.44, 0.055], [-0.12, 0.54, 0.05]], [SHELLAC], 0.03);
      for (const [x, z, s] of [[0.2, 0.6, 0.042], [0.42, 0.55, 0.04]]) shrub(b, x, 0.05, z, s, 8, '#6b9f49', '#c6de84');
    },
  };
})();

// --------------------------------------------- atelier, stellaire (6)

/** L'anneau à dents, face à +y : la roue dentée de la manufacture, en porcelaine. */
function toothRing(b: Builder, r: number, h: number, n: number): void {
  const at = (u: number, f: number, y: number): Vec3 => [Math.sin(u * TAU) * r * f, y, Math.cos(u * TAU) * r * f];
  for (let i = 0; i < n; i++) {
    const [a, m, c] = [i / n, (i + 0.5) / n, (i + 1) / n];
    const paint = (): void => void (i % 2 ? b.use(CREAM, { vary: 0.01, snow: 0.5 }) : b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.5 }));
    paint();
    b.face([at(a, 1, h), at(c, 1, h), at(c, 0.82, h), at(a, 0.82, h)]);
    paint();
    b.face([at(a, 1, h), at(m, 1.15, h * 0.5), at(c, 1, h)]);
    honey(b);
    b.face([at(c, 1, 0), at(m, 1.15, h * 0.5), at(a, 1, 0)]).face([at(a, 0.82, 0), at(c, 0.82, 0), at(c, 1, 0), at(a, 1, 0)]);
    b.face([at(a, 1, 0), at(m, 1.15, h * 0.5), at(a, 1, h)]).face([at(c, 1, h), at(m, 1.15, h * 0.5), at(c, 1, 0)]);
    b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).face([at(c, 0.82, 0), at(a, 0.82, 0), at(a, 0.82, h), at(c, 0.82, h)]);
  }
  b.use(GOLD, { glow: 1, snow: 0.4, vary: 0 }).tube(Array.from({ length: n + 1 }, (_, k) => at(k / n, 0.82, h)), 0.008, 4);
}

/** Stellaire : une conque rayée pour auvent, un établi de bois en croissant, l'anneau qui tisse les outils en lumière. */
export const loom: Craft = (() => {
  const conch: Spot = (u, v) => {
    const [turn, open] = [(u - 0.5) * Math.PI * 0.97, lerp(1.86, 0.14, v)];
    return [Math.sin(open) * Math.sin(turn) * 0.47, 0.055 + Math.sin(open) * Math.cos(turn) * 0.62, -0.06 - Math.cos(open) * 0.44];
  };
  const ribs = 14;
  const eye: Vec3 = [0, 1.0, 0.06];
  return {
    seed: 3046,
    base: (b) => {
      plaza(b, (a) => 0.705 + 0.012 * Math.sin(a * 4 + 1), '#ede3d3', '#8fb552', 8, 0.86);
      ceramic(b);
      b.move(0, 0, -0.08, () => b.lathe([[0.53, -0.2], [0.53, 0.04], [0.515, 0.056], [0.47, 0.058]], 30));
      b.use('#d8a76c', { vary: 0.02, snow: 0.3 }).move(0, 0, -0.08, () => b.lathe([[0.48, 0.0575], [0, 0.06]], 26));
      // Une rosace d'émail : les dents du collier, posées au sol, là où la place est assez large.
      b.move(0, 0, -0.08, () => { for (let k = 0; k < 26; k++) { const a = ((k + 0.5) / 26) * TAU; if (Math.cos(a) > -0.2 && Math.cos(a) < 0.94) b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.5 }).turn(a, () => b.face([[0.056, 0.037, 0.533], [-0.056, 0.037, 0.533], [0, 0.037, 0.533 + 0.06 + 0.05 * Math.max(0, Math.cos(a))]])); } });
    },
    walls: () => undefined,
    roof: (b) => {
      // La conque : des côtes à la couleur du joueur, la charnière en céramique, l'intérieur de bois.
      shell(b, conch, ribs, 9, 0.026, (i, j) => (j > 6 ? ceramic(b) : i % 2 ? cream(b, 0) : team(b, 0)), () => honey(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 }));
      for (let i = 0; i < ribs; i++) {
        const [p, q] = [conch(i / ribs, 0), conch((i + 1) / ribs, 0)];
        const m = conch((i + 0.5) / ribs, -0.085);
        const paint = (): void => (i % 2 ? cream(b, 0) : team(b, 0));
        paint();
        b.face([p, m, q]);
        honey(b);
        b.face([[q[0] * 0.985, q[1] - 0.012, q[2]], [m[0] * 0.985, m[1] - 0.012, m[2]], [p[0] * 0.985, p[1] - 0.012, p[2]]]);
      }
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).tube(Array.from({ length: ribs + 1 }, (_, i) => over(conch, i / ribs, 7 / 9, 0.004)), 0.008, 4);
      // Le talon de la conque, comme sur une coquille Saint-Jacques.
      b.move(0, 0.055, -0.488, () => { ceramic(b); b.ball(0.1, 0.105, 0.05, { detail: 1 }); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, 0.045, -0.045, () => b.ball(0.026, 0.026, 0.016, { detail: 1 })); });
      // Une guirlande de lampes sous le bord.
      for (let k = 1; k < 8; k++) { const p = conch(k / 8, 0.05); b.use(k % 2 ? AMBER : AQUA, { glow: 3, vary: 0, snow: 0 }).move(p[0] * 0.93, p[1] * 0.93 - 0.012, p[2] - 0.01, () => b.ball(0.017, 0.022, 0.017, { detail: 0 })); }
      // Deux cornes de bois tiennent l'anneau.
      for (const s of [-1, 1]) {
        b.use(HONEY, { vary: 0.02, snow: 0.3 });
        pipe(b, Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8) * 1.42; return [s * (0.345 + 0.18 * Math.cos(a) ** 0.6 - 0.02 * (1 - k / 8)), 0.02 + Math.sin(a) * 0.99, k * 0.0075]; }), Array.from({ length: 9 }, (_, k) => 0.034 - k * 0.0024));
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(s * 0.5, 0.05, 0.0, () => b.lathe([[0.045, 0], [0.05, 0.012], [0.045, 0.03]], 10));
        b.tube([[s * 0.42, 1.0, 0.06], [s * 0.285, 1.0, 0.06]], 0.013, 6);
        b.move(s * 0.405, 1.0, 0.06, () => b.ball(0.034, 0.034, 0.034, { detail: 1 }));
      }
    },
    trade: (b) => {
      b.move(...eye, () => b.pitch(0.8, () => {
        toothRing(b, 0.33, 0.04, 20);
        // Les fils de lumière, puis le marteau qu'ils tissent.
        for (let k = 0; k < 14; k++) {
          const a = ((k + 0.5) / 14) * TAU;
          b.use(k % 2 ? AMBER : AQUA, { glow: 3, vary: 0, snow: 0 }).tube([[Math.sin(a) * 0.268, 0.02, Math.cos(a) * 0.268], [Math.sin(a + 0.9) * 0.1, 0.02, Math.cos(a + 0.9) * 0.1]], [0.003, 0.005], 3);
        }
        b.pitch(-Math.PI / 2, () => b.roll(-0.5, () => b.move(0, -0.18, 0.02, () => {
          b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).tube([[0, 0, 0], [0, 0.29, 0]], [0.019, 0.015], 7);
          b.use('#c9f6ee', { glow: 3, vary: 0, snow: 0 }).move(0, 0.28, 0, () => { b.box(0.11, 0.075, 0.06, { bevel: 0.012, middle: true }); for (const q of [-1, 1]) b.move(q * 0.078, 0, 0, () => b.box(0.05, 0.095, 0.078, { bevel: 0.016, middle: true })); });
        })));
      }));
      // La lumière descend sur l'ouvrage.
      for (const [x, z] of [[-0.03, 0.27], [0.03, 0.27], [0, 0.31]]) b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).tube([[x * 0.6, 0.86, 0.17], [x, 0.26, z]], [0.003, 0.005], 3);
      // L'établi en croissant.
      const top: Spot = (u, v) => { const a = (u - 0.5) * 2.5; const r = lerp(0.47, 0.31, v); return [Math.sin(a) * r, 0.23, -0.1 + Math.cos(a) * r]; };
      shell(b, top, 12, 1, 0.034, (i) => b.use(i % 2 ? HONEY : '#d8a76c', { vary: 0.03, snow: 0.3 }), () => honey(b), () => b.use('#b9824a', { vary: 0.02, snow: 0.3 }));
      for (const a of [-1.05, -0.36, 0.36, 1.05]) b.move(Math.sin(a) * 0.39, 0, -0.1 + Math.cos(a) * 0.39, () => { ceramic(b); b.lathe([[0.05, 0.03], [0.026, 0.09], [0.03, 0.17], [0.055, 0.197]], 10); });
      // Moitié bois, moitié lumière : ce qui sort du métier.
      b.move(0, 0.246, 0.29, () => b.turn(0.25, () => b.pitch(-Math.PI / 2, () => b.move(0, -0.08, 0, () => hammer(b, 0.15, 1.1, '#c9f6ee', HONEY, { glow: 3, vary: 0, snow: 0 })))));
      b.move(0.215, 0.246, 0.215, () => b.pitch(-Math.PI / 2, () => cog(b, 0.052, 9, 0.02, { rim: () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.2 }), spokes: 3 })));
      b.move(-0.21, 0.246, 0.22, () => b.turn(-0.5, () => b.pitch(-Math.PI / 2, () => b.move(0, 0.08, 0, () => handsaw(b, 0.8, '#c9f6ee')))));
      b.move(-0.33, 0.246, 0.1, () => { ceramic(b); b.lathe([[0.03, 0], [0.036, 0.05], [0.03, 0.05], [0.026, 0.02]], 10); for (let k = 0; k < 3; k++) b.use([GOLD, HONEY, AMBER][k], { vary: 0, snow: 0.2 }).tube([[0, 0.02, 0], [Math.cos(k * 2.1) * 0.022, 0.1, Math.sin(k * 2.1) * 0.022]], 0.006, 4); });
      // Au fond de la conque, la porte ronde.
      b.move(0, 0.06, -0.24, () => roundDoor(b, 0.12, { frame: CERAMIC, sill: HONEY, step: 0.08, leaf: porthole(b, 0.12, () => b.use(GOLD, { glow: 1, vary: 0, snow: 0 }), () => b.use(AQUA, { glow: 3, vary: 0, snow: 0 })) }));
    },
    decor: (b) => {
      for (const [a, s] of [[2.2, 0.065], [2.55, 0.05], [-2.3, 0.06], [-2.7, 0.05], [3.1, 0.055]]) shrub(b, Math.sin(a) * 0.6, 0.05, Math.cos(a) * 0.6, s, 9, '#6b9f49', '#c6de84');
      for (const [x, z, s] of [[-0.52, 0.32, 0.055], [0.53, 0.3, 0.05]]) { shrub(b, x, 0.05, z, s, 9, '#6b9f49', '#c6de84'); blooms(b, 4, (k) => [x + Math.cos(k * 2.4) * s * 0.7, 0.09 + (k % 2) * 0.01, z + Math.sin(k * 2.4) * s * 0.7], 0.014, ['#ffffff', '#ffb6c9', '#ffe3a0']); }
      for (let k = 0; k < 3; k++) b.use(k % 2 ? HONEY : '#d8a76c', { vary: 0.04, snow: 0.6 }).move(0, 0.03, 0.46 + k * 0.05, () => b.box(0.3 - k * 0.04, 0.018, 0.043, { bevel: 0 }));
    },
  };
})();

// ----------------------------------------------- outils des fonderies

/** Le minerai, le charbon et le feu gardent les couleurs du premier four. */
const ORE = ['#9a6f58', '#d8763a', '#8d7468', '#f0a45c'] as const;
const COAL = ['#33313a', '#25242b', '#45434d'] as const;
const EMBER = '#ff5a14';
const FLAME = '#ff7a1f';
const SPARK = '#ffc04a';
const MOLTEN = '#ff9a2e';
const hot = (b: Builder, color: string): void => void b.use(color, { glow: 2, snow: 0, vary: 0 });

/** La gueule : le noir, la braise, les charbons. Le mur est en z = 0. */
function maw(b: Builder, w: number, h: number, deep = 0.02): void {
  b.use('#2b1712', { snow: 0, vary: 0 });
  plate(b, arch(w, h, 8), deep);
  const flat = (f: number, g: number, z: number): void => void b.face(arch(w * f, h * g, 8, 0, 0.006).map(([x, y]): Vec3 => [x, y, z]));
  hot(b, EMBER);
  flat(0.88, 0.9, deep + 0.003);
  hot(b, FLAME);
  flat(0.62, 0.6, deep + 0.006);
  const n = Math.max(4, Math.round(w / 0.036));
  for (let k = 0; k < n * 2 - 1; k++) {
    const up = k >= n;
    const x = up ? ((k - n + 1) / n - 0.5) * w * 0.86 : ((k + 0.5) / n - 0.5) * w * 0.9;
    if (k % 4 === 2) b.use('#3a2420', { snow: 0 }); else hot(b, k % 3 ? FLAME : SPARK);
    b.move(x, up ? 0.046 : 0.018, deep + (up ? 0.012 : 0.028), () => b.ball(0.023, 0.019, 0.022, { detail: 0 }));
  }
}
/** L'arc de pierres autour de la gueule, ses deux piédroits. */
function voussoirs(b: Builder, w: number, h: number, n: number, t: number, depth: number, paint: (k: number) => void): void {
  const [r, y0] = [w / 2 + t / 2, h - w / 2];
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n) * Math.PI;
    paint(k);
    b.move(Math.cos(a) * r, y0 + Math.sin(a) * r, depth / 2, () => b.roll(a - Math.PI / 2, () => b.box(((Math.PI * r) / n) * 1.04, t, depth, { bevel: 0.008, middle: true })));
  }
  for (const s of [-1, 1]) { paint(s + 1); b.move(s * r, -0.05, depth / 2, () => b.box(t, y0 + 0.05, depth, { bevel: 0.008 })); }
}
/** Une rigole où coule le métal. */
function runnel(b: Builder, path: readonly Vec3[], w: number, lip: string, glow = MOLTEN): void {
  path.slice(1).forEach((q, k) => {
    const p = path[k];
    b.use(lip, { vary: 0.03, snow: 0.2 });
    bar(b, p, q, w + 0.036, 0.03);
    hot(b, glow);
    bar(b, [p[0], p[1] + 0.0168, p[2]], [q[0], q[1] + 0.0168, q[2]], w, 0.0032);
  });
}
/** Des lingots en pyramide : `rows` dit combien par rang. */
function ingots(b: Builder, x: number, y: number, z: number, yaw: number, rows: readonly number[], paint: (r: number, k: number) => void, s = 1): void {
  b.move(x, y, z, () => b.turn(yaw, () => rows.forEach((n, r) => { for (let k = 0; k < n; k++) { paint(r, k); b.move((k - (n - 1) / 2) * 0.062 * s, r * 0.032 * s, 0, () => b.box(0.054 * s, 0.031 * s, 0.115 * s, { bevel: 0.007 * s, taper: 0.74, taperZ: 0.86 })); } })));
}
/** Des lingots de cuivre en peau de bœuf, empilés. */
function oxhides(b: Builder, x: number, z: number, n: number): void {
  for (let k = 0; k < n; k++) b.move(x, 0.02 + k * 0.026, z, () => b.turn(0.3 + (k % 2 ? 0.16 : -0.05), () => {
    b.use('#d9824a', { vary: 0.07, snow: 0.2, glow: 1 }).box(0.12, 0.024, 0.075, { bevel: 0 });
    for (const p of [-1, 1]) for (const q of [-1, 1]) b.move(p * 0.062, 0.001, q * 0.042, () => b.turn(-p * q * 0.75, () => b.box(0.052, 0.022, 0.024, { bevel: 0 })));
  }));
}
/** Un tas de minerai, sa pelle. */
function oreHeap(b: Builder, x: number, z: number, wide = 0.15, n = 18): void {
  heap(b, x, z, wide, n, 0.043, ORE);
}
/** Le haut de la cheminée : le noir du dedans et la braise, que l'on voit d'en haut. */
function throat(b: Builder, r: number, y: number): void {
  hot(b, '#ff7a24');
  b.move(0, y, 0, () => b.lathe([[r, 0], [0, 0.012]], 12));
  for (let k = 0; k < 5; k++) { if (k % 2) b.use('#2b2422', { snow: 0 }); else hot(b, '#ffb347'); b.move(Math.cos(k * 1.26) * r * 0.5, y + 0.015, Math.sin(k * 1.26) * r * 0.5, () => b.ball(r * 0.26, r * 0.2, r * 0.26, { detail: 0 })); }
}
/** Les pointes peintes du premier four, tout autour d'un fût. */
function points(b: Builder, n: number, y: number, r: number, s: number, lean: number, paint: () => void, spin = 0): void {
  for (let k = 0; k < n; k++) { paint(); b.turn((k / n) * TAU + spin, () => b.move(0, y, r, () => b.pitch(-lean, () => b.slab([[-0.03 * s, -0.028 * s], [0.03 * s, -0.028 * s], [0, 0.032 * s]], 0.01)))); }
}
type Slab4 = readonly [w: number, d: number, z: number, y: number];
/** Les quatre faces d'un tronc de pyramide dont le haut peut reculer. */
const hopper = ([w, d, z, y]: Slab4, [w1, d1, z1, y1]: Slab4): Spot[] => [
  pan([-w / 2, y, z + d / 2], [w / 2, y, z + d / 2], [w1 / 2, y1, z1 + d1 / 2], [-w1 / 2, y1, z1 + d1 / 2]),
  pan([w / 2, y, z + d / 2], [w / 2, y, z - d / 2], [w1 / 2, y1, z1 - d1 / 2], [w1 / 2, y1, z1 + d1 / 2]),
  pan([w / 2, y, z - d / 2], [-w / 2, y, z - d / 2], [-w1 / 2, y1, z1 - d1 / 2], [w1 / 2, y1, z1 - d1 / 2]),
  pan([-w / 2, y, z - d / 2], [-w / 2, y, z + d / 2], [-w1 / 2, y1, z1 + d1 / 2], [-w1 / 2, y1, z1 - d1 / 2]),
];
const skin4 = (b: Builder, s: Spot): void => void b.face([s(0, 0), s(1, 0), s(1, 1), s(0, 1)]);

// ------------------------------------------------ fonderie, bronze (2)

/** Un moule de pierre, la forme d'une hache encore rouge dedans. */
function axeMould(b: Builder, x: number, z: number, yaw: number, color: string): void {
  b.move(x, 0, z, () => b.turn(yaw, () => {
    b.use('#a39a8c', { vary: 0.06, snow: 0.3 }).box(0.125, 0.06, 0.17, { bevel: 0.01 });
    hot(b, color);
    b.move(0, 0.0615, 0, () => b.pitch(-Math.PI / 2, () => {
      b.face([[-0.014, -0.055, 0], [0.014, -0.055, 0], [0.02, 0.01, 0], [-0.02, 0.01, 0]]);
      b.face([[-0.02, 0.01, 0], [0.02, 0.01, 0], [0.047, 0.045, 0], [0.026, 0.062, 0], [-0.026, 0.062, 0], [-0.047, 0.045, 0]]);
    }));
  }));
}

/** Bronze : le bas fourneau a grandi, une collerette de bardeaux, deux grands soufflets, des haches qui refroidissent. */
export const bloomery: Craft = (() => {
  const [cx, cz] = [-0.11, -0.14];
  const foot = (y: number): number => 0.325 - y * 0.08;
  const body: Flat[] = [[0.29, 0.26], [0.285, 0.36], [0.245, 0.6], [0.195, 0.85], [0.172, 1.02]];
  return {
    seed: 3052,
    base: (b) => {
      ground(b, (a) => 0.67 + 0.022 * Math.sin(a * 3 + 2), 7, mix(EARTH, '#8a6a50', 0.35));
      b.move(cx, 0, cz, () => {
        b.use('#8d8477', { vary: 0.02, snow: 0.4 }).lathe([[0.34, -0.3], [foot(0), 0], [foot(0.26), 0.26], [0.27, 0.275]], 20);
        blocks(b, drum(foot, 0.005, 0.262), 2, 0.135, (row, k) => b.use(['#b9b0a2', '#a39a8c', '#c6beb0'][(k + row) % 3], { vary: 0.08, snow: 0.5 }), { depth: 0.018, closed: true });
      });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      b.use('#c98f60', { vary: 0.01, snow: 0.3 }).lathe(body, 20, { rough: 0.012 });
      b.use('#8a5a42', { snow: 0.2 }).lathe([[0.174, 1.01], [0.16, 1.12], [0.15, 1.24]], 18, { rough: 0.02 });
      b.use('#40302b', { snow: 0 }).lathe([[0.152, 1.23], [0.168, 1.245], [0.168, 1.3], [0.146, 1.32], [0.104, 1.31], [0.096, 1.18]], 16, { rough: 0.02 });
      throat(b, 0.104, 1.225);
      for (let k = 0; k < 7; k++) b.use('#5f4133', { vary: 0.06, snow: 0 }).turn(k * 0.9 + 0.3, () => b.face([[-0.026, 1.24, 0.156], [-0.006, 1.1 - b.random() * 0.05, 0.168], [0.006, 1.1 - b.random() * 0.05, 0.168], [0.026, 1.24, 0.156]]));
      // La bande peinte du premier four, entre deux cercles de bronze.
      b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }).lathe([[0.2, 0.855], [0.202, 0.857], [0.183, 0.99], [0.176, 0.992]], 20);
      points(b, 9, 0.918, 0.193, 1, 0.14, () => b.use(CREAM, { vary: 0.02 }), 0.35);
      b.use(BRONZED, { glow: 1, vary: 0.02, snow: 0.2 });
      for (const [y, r] of [[0.83, 0.197], [0.99, 0.174]]) b.move(0, y, 0, () => b.lathe([[r, 0], [r + 0.018, 0.006], [r + 0.017, 0.024], [r - 0.006, 0.03]], 20));
      b.use('#a56a44', { vary: 0.02 }).move(0, 0.34, 0, () => b.lathe([[0.284, 0], [0.305, 0.012], [0.302, 0.03], [0.276, 0.044]], 20, { rough: 0.012 }));
    }),
    roof: (b) => {
      // La collerette : elle garde la terre du four à l'abri de la pluie.
      const skirt = crown({ x: cx, z: cz, rx: 0.385, low: 0.55, high: 1.02, belly: 0 });
      tiles(b, skirt, { rows: 4, wide: 0.088, thick: 0.02, closed: true, to: 0.47, paint: (row, k) => (row === 3 ? b.use(CREAM, { vary: 0.03, snow: 1 }) : row === 1 || row === 2 || (row === 0 && k % 2 === 0) ? team(b, 0) : b.use(SHINGLE[k % 3], { vary: 0.07, snow: 1 })) });
      b.move(cx, 0, cz, () => { for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => { b.use(PATINA, { vary: 0.03, snow: 0.1 }); bar(b, [0, 0.42, 0.268], [0, 0.565, 0.345], 0.022, 0.022, [1, 0, 0]); }); });
      // L'appentis du charbon.
      const lean = pan([0.2, 0.46, 0.04], [0.61, 0.44, 0.0], [0.56, 0.7, -0.4], [0.2, 0.72, -0.44], 0.02);
      tiles(b, lean, { rows: 6, wide: 0.075, thick: 0.02, paint: toothed(b, SHINGLE, 2, 2) });
      for (const u of [0, 1]) b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.04, 0.5, 1.03].map((v) => over(lean, u, v, 0.012)), 0.018, 4);
      b.use(PATINA, { vary: 0.02, snow: 0.2 });
      for (const [u, v] of [[0.06, 0.06], [0.94, 0.06], [0.94, 0.92], [0.1, 0.92]]) { const p = lean(u, v); b.move(p[0], 0, p[2], () => b.lathe([[0.022, -0.2], [0.018, p[1] - 0.01]], 7)); }
    },
    trade: (b) => {
      b.move(cx, 0.02, cz + 0.326, () => maw(b, 0.25, 0.27));
      b.move(cx, 0.02, cz + 0.27, () => {
        voussoirs(b, 0.25, 0.27, 7, 0.062, 0.118, (k) => b.use(k % 2 ? '#c6beb0' : '#a39a8c', { vary: 0.07, snow: 0.3 }));
      });
      // Le bronze court vers trois moules.
      runnel(b, [[cx, 0.03, 0.21], [cx, 0.026, 0.36]], 0.034, '#7d5540');
      runnel(b, [[cx, 0.026, 0.36], [cx - 0.12, 0.024, 0.42]], 0.024, '#7d5540');
      runnel(b, [[cx, 0.026, 0.36], [cx + 0.12, 0.024, 0.42]], 0.024, '#7d5540');
      for (const [x, z, a, c] of [[cx - 0.16, 0.5, -0.3, SPARK], [cx, 0.53, 0, SPARK], [cx + 0.16, 0.5, 0.3, FLAME]] as const) axeMould(b, x, z, a, c);
      // Deux grands soufflets de peau, cerclés de bronze.
      for (const [k, x, z] of [[0, 0.33, 0.22], [1, 0.52, 0.12]] as const) {
        const pump = k ? 1.15 : 0.72;
        b.use(PATINA, { vary: 0.02, snow: 0.3 }).move(x, 0, z, () => b.lathe([[0.1, -0.05], [0.112, 0.05], [0.106, 0.08]], 14));
        b.use(k ? '#ddb98a' : '#cf9f6c', { vary: 0.02, snow: 0.2 }).move(x, 0.075, z, () => b.lathe([[0.1, 0], [0.124, 0.05 * pump], [0.108, 0.12 * pump], [0.05, 0.165 * pump], [0.02, 0.18 * pump], [0, 0.18 * pump]], 13));
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(x, 0.075, z, () => b.lathe([[0.122, 0.058 * pump], [0.1265, 0.062 * pump], [0.118, 0.095 * pump], [0.113, 0.098 * pump]], 13));
        b.use(BRONZED, { glow: 1, vary: 0, snow: 0.2 }).move(x, 0.07, z, () => b.lathe([[0.104, 0], [0.118, 0.007], [0.104, 0.02]], 13));
        pole(b, [x, 0.07 + 0.17 * pump, z], [x + 0.03, 0.42 + k * 0.1, z - 0.03], 0.013, WOOD_PALE, { around: 5 });
        b.use('#b5653c').tube([[x - 0.08, 0.06, z - 0.03], [cx + 0.29, 0.11, cz + 0.17 - k * 0.09]], [0.032, 0.022], 7);
      }
      heap(b, 0.4, -0.2, 0.17, 18, 0.042, COAL);
      oreHeap(b, -0.47, 0.25);
      oxhides(b, 0.27, 0.5, 4);
    },
    decor: (b) => {
      jar(b, 0.44, 0.44, 0.95);
      basket(b, -0.6, 0.06, 0.8, '#d8763a');
      pole(b, [-0.5, 0.02, -0.12], [-0.385, 0.5, -0.2], 0.012, WOOD_PALE, { around: 5 });
      b.use(WOOD).move(-0.51, 0.035, -0.115, () => b.roll(-0.2, () => b.box(0.075, 0.1, 0.022, { bevel: 0.008, middle: true })));
      b.move(0.6, 0.14, -0.1, () => b.turn(1.3, () => b.pitch(-0.2, () => bronzeShield(b, 0.095, 12))));
    },
  };
})();

// ---------------------------------------------- fonderie, médiéval (3)

const WATER = '#7cc4d8';

/** Médiéval : une hotte de pierre haute comme une tour, la roue du moulin qui lève le marteau-pilon. */
export const hammerForge: Craft = (() => {
  const [cx, hz] = [0.08, -0.22];
  const [w, d, eave, peak] = [0.7, 0.35, 0.41, 0.82];
  const [low, high]: Slab4[] = [[0.52, 0.36, 0, 0.38], [0.25, 0.25, -0.09, 0.95]];
  const top = 1.5;
  const front = low[2] + low[1] / 2;
  return {
    seed: 3053,
    base: (b) => {
      ground(b, (a) => 0.67 + 0.02 * Math.sin(a * 3 + 2), 6, '#b59a70');
      b.use(ASHLAR[1], { vary: 0.03, snow: 0.5 }).move(cx, 0, 0.06, () => loft(b, oblong(0.6, 0.4, 0.03), [[0, -0.2], [0, 0.024], [-0.012, 0.034]]));
    },
    walls: (b) => {
      b.move(cx, 0, hz, () => {
        b.use('#a2967f', { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.02), [[0.025, -0.3], [0.025, 0.05], [0, 0.07], [0, eave + 0.02]], false);
        walls(b, w, d, (len, side) => {
          blocks(b, sheer(len - 0.02, 0.07, eave), 3, 0.125, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.011, share: side ? 0.7 : 0.5 });
          if (side === 2) for (const x of [-0.2, 0.2]) b.move(x, 0.13, 0.008, () => sash(b, 0.09, 0.15, { frame: '#d9cdb5', round: true, lit: true }));
          if (side % 2) {
            b.use(PLASTER, { vary: 0.015, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave + 0.02], [len / 2, eave + 0.02], [0, peak - 0.05]], 0.03));
            b.use(OAK, { vary: 0.07, snow: 0.2 });
            timber(b, -len / 2, eave + 0.012, len / 2, eave + 0.012, 0.03, 0.018);
            timber(b, 0, eave, 0, peak - 0.08, 0.026, 0.014);
            for (const s of [-1, 1]) timber(b, s * len * 0.4, eave + 0.01, 0, eave + 0.2, 0.022, 0.012);
          }
        });
      });
      // La hotte : un bloc, un manteau, un tronc de pyramide, une souche.
      b.move(cx, 0, 0, () => {
        b.use('#a2967f', { vary: 0.02, snow: 0.3 }).move(0, 0, low[2], () => loft(b, oblong(low[0], low[1], 0.015), [[0.012, -0.2], [0.012, 0.05], [0, 0.06], [0, low[3]]], false));
        b.move(0, 0, low[2], () => walls(b, low[0], low[1], (len, side) => blocks(b, sheer(len - 0.02, 0.05, low[3] - 0.02), 3, 0.12, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.012, share: side ? 0.75 : 1 }), [0, 1, 3]));
        const sides = hopper(low, high);
        for (const [k, s] of sides.entries()) {
          b.use('#a99d86', { vary: 0.015, snow: 0.4 });
          skin4(b, s);
          if (k !== 2) blocks(b, s, 6, 0.115, (row, q) => b.use(ASHLAR[(q + row + k) % 3], { vary: 0.07, snow: 0.5 }), { depth: 0.012, share: 0.82 });
        }
        b.move(0, 0, high[2], () => {
          b.use('#a2967f', { vary: 0.02, snow: 0.3 });
          loft(b, oblong(0.235, 0.235, 0.015), [[0, high[3] - 0.02], [-0.008, top]], false);
          walls(b, 0.225, 0.225, (_, k) => blocks(b, sheer(0.2, 1.09, top - 0.02), 4, 0.085, (_r, q) => b.use(ASHLAR[(q + k) % 3], { vary: 0.07, snow: 0.4 }), { depth: 0.01, share: 0.75 }));
          b.use(ASHLAR[2], { vary: 0.03, snow: 0.7 });
          loft(b, oblong(0.235, 0.235, 0.015), [[-0.01, top - 0.02], [0.026, top], [0.026, top + 0.04], [-0.012, top + 0.045], [-0.04, top + 0.045], [-0.045, top - 0.06]], false);
          for (const x of [-1, 1]) for (const z of [-1, 1]) b.move(x * 0.1, top + 0.036, z * 0.1, () => b.box(0.058, 0.06, 0.058, { bevel: 0.006, taper: 0.8 }));
          b.use('#2b2422', { snow: 0, vary: 0 }).move(0, top - 0.04, 0, () => b.box(0.15, 0.008, 0.15, { bevel: 0 }));
          throat(b, 0.074, top - 0.028);
        });
      });
    },
    roof: (b) => {
      b.move(cx, 0, hz, () => {
        const roof = slopes(w + 0.1, d + 0.16, eave - 0.03, peak, 0.025, 0.02);
        for (const s of roof) {
          scales(b, s, { rows: 6, wide: 0.088, paint: toothed(b, TILE, 2, 2) });
          for (const u of [0, 1]) b.use(OAK, { vary: 0.03, snow: 0.6 }).tube([0, 0.5, 1].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.002, p[2]] as Vec3; }), 0.018, 4);
        }
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 11, 0.03, () => b.use(TILE[2], { vary: 0.07 }));
      });
      // Le collier de tuiles au pied de la souche.
      b.move(cx, 0, high[2], () => { for (const s of pans(0.42, 0.23, 0.9, 1.09, 0.012)) { scales(b, s, { rows: 3, wide: 0.08, paint: (row) => (row === 2 ? b.use(CREAM, { vary: 0.03, snow: 1 }) : team(b, 0)) }); b.use(TILE[2], { vary: 0.05, snow: 0.8 }).tube([over(s, 0, 0, 0.01), over(s, 0, 1, 0.01)], 0.013, 5); } });
    },
    trade: (b) => {
      b.move(cx, 0.034, front, () => {
        maw(b, 0.29, 0.27, 0.016);
        voussoirs(b, 0.29, 0.27, 9, 0.055, 0.05, (k) => b.use(ASHLAR[k % 2 ? 2 : 1], { vary: 0.05, snow: 0.3 }));
      });
      // Le manteau : une poutre, un lambrequin de carreaux vernissés.
      b.use(OAK, { vary: 0.04, snow: 0.4 }).move(cx, low[3] - 0.012, front - 0.02, () => b.box(0.6, 0.05, 0.13, { bevel: 0.006 }));
      for (let k = 0; k < 9; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02, snow: 0.2 }).move(cx + (k - 4) * 0.062, low[3] + 0.034, front + 0.046, () => plate(b, [[-0.03, 0], [-0.03, -0.05], [0, -0.092], [0.03, -0.05], [0.03, 0]], 0.008));
      // La roue, son canal, son eau.
      const [wx, wy, wz] = [-0.45, 0.25, 0.03];
      b.move(wx, wy, wz, () => wheel(b, 0.205, 0.1, { rim: () => b.use('#8f6440', { vary: 0.03, snow: 0.5 }), spoke: () => b.use(OAK, { vary: 0.04, snow: 0.3 }), slats: 12, slat: () => { b.use('#c79a66', { vary: 0.06, snow: 0.4 }).box(0.012, 0.07, 0.096, { bevel: 0, middle: true }); } }));
      const [from, to]: Vec3[] = [[-0.47, 0.56, -0.4], [-0.46, 0.5, 0]];
      b.use(WOOD, { vary: 0.05, snow: 0.4 });
      bar(b, from, to, 0.11, 0.016);
      for (const s of [-1, 1]) bar(b, [from[0] + s * 0.055, from[1] + 0.025, from[2]], [to[0] + s * 0.055, to[1] + 0.025, to[2]], 0.014, 0.06);
      b.use(WATER, { glow: 1, vary: 0, snow: 0 });
      bar(b, [from[0], from[1] + 0.022, from[2]], [to[0], to[1] + 0.022, to[2] + 0.01], 0.096, 0.01);
      const fall: Vec3[] = [[to[0], to[1] + 0.02, to[2]], [to[0] - 0.04, to[1] - 0.01, to[2] + 0.03], [wx - 0.17, wy + 0.13, wz], [wx - 0.21, wy - 0.05, wz], [wx - 0.19, 0.04, wz]];
      pipe(b, fall, [0.032, 0.03, 0.024, 0.02, 0.028], 7);
      for (const z of [-0.34, -0.14]) for (const s of [-1, 1]) pole(b, [-0.465 + s * 0.075, -0.2, z], [-0.465 + s * 0.03, lerp(from[1], to[1], (z + 0.4) / 0.4) - 0.01, z], 0.014, OAK, { around: 5, tip: 'none' });
      b.use(ASHLAR[1], { vary: 0.04, snow: 0.4 });
      b.move(wx - 0.02, 0, wz, () => { loft(b, round(0.15, 12, 0, 0.12), [[0.03, -0.1], [0.03, 0.04], [0.004, 0.044], [0, 0.026]], false); b.use(WATER, { glow: 1, vary: 0, snow: 0 }).face(round(0.152, 12, 0, 0.122).map(([x, z]): Vec3 => [x, 0.032, z])); });
      // Le marteau-pilon : l'arbre à cames soulève la poutre, la tête retombe sur l'enclume.
      const hz1 = 0.33;
      b.use(OAK, { vary: 0.04, snow: 0.3 }).tube([[wx, wy, wz], [wx, wy, hz1 + 0.07]], 0.028, 8);
      b.use(BRASS, { glow: 1, vary: 0, snow: 0.2 }).move(wx, wy, hz1 + 0.07, () => puck(b, 0.032, 0.016, 10));
      b.use('#5b5450', { vary: 0.03, snow: 0.2 }).move(wx, wy, hz1, () => { for (let k = 0; k < 4; k++) b.roll((k * TAU) / 4 + 0.25, () => b.move(0, 0.025, 0, () => b.box(0.026, 0.04, 0.044, { bevel: 0 }))); });
      const [tail, head]: Vec3[] = [[-0.6, 0.29, hz1], [-0.17, 0.375, hz1]];
      b.use('#a87a4c', { vary: 0.03, snow: 0.4 });
      bar(b, tail, head, 0.05, 0.052);
      for (const f of [0.3, 0.62]) { b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }); bar(b, along(tail, head, f), along(tail, head, f + 0.11), 0.058, 0.06); }
      b.use(OAK, { vary: 0.05, snow: 0.3 });
      for (const s of [-1, 1]) b.move(-0.585, -0.06, hz1 + s * 0.045, () => b.box(0.045, 0.42, 0.026, { bevel: 0 }));
      b.use('#5b5450', { vary: 0.02, snow: 0.2 }).move(-0.585, 0.293, hz1, () => puck(b, 0.014, 0.13, 8));
      b.move(head[0], head[1] - 0.03, hz1, () => b.roll(0.19, () => {
        b.use('#7d878c', { vary: 0.02, snow: 0.3 }).box(0.095, 0.17, 0.095, { bevel: 0.012, middle: true });
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.2 });
        for (const y of [-0.05, 0.05]) b.move(0, y, 0, () => b.box(0.104, 0.02, 0.104, { bevel: 0, middle: true }));
      }));
      b.use('#8f6440', { vary: 0.04, snow: 0.3 }).move(-0.155, -0.06, hz1, () => b.lathe([[0.075, 0], [0.068, 0.15], [0, 0.152]], 10));
      b.use('#5b5450', { vary: 0.02, snow: 0.2 }).move(-0.155, 0.09, hz1, () => { b.box(0.075, 0.055, 0.075, { bevel: 0.006 }); b.move(0, 0.045, 0, () => b.box(0.14, 0.03, 0.085, { bevel: 0.006 })); });
      hot(b, SPARK);
      b.move(-0.14, 0.166, hz1, () => b.box(0.14, 0.02, 0.026, { bevel: 0 }));
      oreHeap(b, 0.5, 0.12, 0.13, 15);
      ingots(b, 0.29, 0.02, 0.47, 0.25, [3, 2, 1], (r) => (r === 2 ? hot(b, MOLTEN) : b.use('#d9a06a', { vary: 0.05, snow: 0.2, glow: 1 })));
      runnel(b, [[cx, 0.046, front + 0.03], [cx, 0.044, 0.4]], 0.03, '#7d6650');
      b.use(ASHLAR[1], { vary: 0.05, snow: 0.3 }).move(cx, 0, 0.46, () => b.box(0.16, 0.05, 0.12, { bevel: 0.01 }));
      hot(b, SPARK);
      b.move(cx, 0.049, 0.46, () => b.box(0.11, 0.004, 0.07, { bevel: 0 }));
    },
    decor: (b) => {
      b.move(-0.06, 0, 0.53, () => barrel(b, 0.62));
      heap(b, 0.47, 0.35, 0.085, 9, 0.034, COAL);
      b.move(cx + w / 2 + 0.03, 0.12, -0.2, () => b.turn(Math.PI / 2, () => b.pitch(-0.16, () => roundShield(b, 0.085))));
      slabs(b, [[-0.02, 0.4, 0.05], [0.34, 0.3, 0.05]], ASHLAR);
    },
  };
})();

// -------------------------------------------- fonderie, industriel (4)

/** Un wagonnet basculant, plein de minerai ; il roule le long de x. */
function wagon(b: Builder, s: number): void {
  b.size(s, s, s, () => {
    b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.3 });
    loft(b, oblong(0.13, 0.1, 0.008), [[-0.012, 0.035], [0.008, 0.115], [-0.004, 0.115], [-0.01, 0.09]], false);
    b.use(BRASS, { glow: 1, vary: 0, snow: 0.2 });
    loft(b, oblong(0.13, 0.1, 0.008), [[0.006, 0.105], [0.014, 0.108], [0.014, 0.12], [0.004, 0.122]], false);
    b.use(IRON, { vary: 0, snow: 0.2 }).move(0, 0.02, 0, () => b.box(0.13, 0.016, 0.07, { bevel: 0 }));
    for (const x of [-0.04, 0.04]) for (const z of [-1, 1]) b.move(x, 0.018, z * 0.043, () => puck(b, 0.02, 0.014, 8));
    for (let k = 0; k < 7; k++) rock(b, ((k % 3) - 1) * 0.036, 0.11 + (k % 2) * 0.012, (k > 3 ? 0.022 : -0.02), 0.027, ORE[k % 4]);
  });
}

/** Industriel : le haut fourneau, le plan incliné où montent les wagonnets, la poche qui verse. */
export const blastFurnace: Craft = (() => {
  const [cx, cz] = [-0.04, -0.13];
  const [sw, sd, sh] = [0.5, 0.44, 0.33];
  const deck = 1.22;
  const face = cz + sd / 2;
  const stoves: ReadonlyArray<Flat> = [[0.31, -0.4], [0.5, -0.24]];
  return {
    seed: 3054,
    base: (b) => {
      ground(b, (a) => 0.67 + 0.015 * Math.sin(a * 4 + 1), 4, '#b9a68c');
      b.use('#cbb894', { vary: 0.02, snow: 0.4 }).move(0.0, 0, 0.32, () => loft(b, oblong(0.5, 0.44, 0.03), [[0, -0.2], [0, 0.026], [-0.01, 0.03]]));
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        // Le massif de brique, ses angles de pierre.
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(sw, sd, 0.015), [[0.02, -0.3], [0.02, 0.05], [0, 0.06], [0, sh]], false);
        quoins(b, sw, sd, 0.06, sh - 0.02, 0.066, 0.045);
        walls(b, sw, sd, (len, side) => { bricks(b, len - 0.12, 0.07, sh - 0.09, KILN, 0.3, 0.062, 0.031); if (side) b.move(0, 0.08, 0.004, () => sash(b, 0.13, 0.17, { frame: DRESSED, pane: DARK, round: true, bars: [0, 0], edge: 0.02 })); });
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(sw, sd, 0.015), [[0, sh - 0.03], [0.022, sh - 0.012], [0.022, sh + 0.012], [-0.01, sh + 0.02]]);
        for (const s of pans(0.57, 0.42, sh + 0.004, 0.43, 0.012)) {
          tiles(b, s, { rows: 2, wide: 0.064, thick: 0.013, under: '#35424f', paint: (row, k) => (row || k % 2 ? b.use(WHITE, { tint: 1, vary: 0.03, snow: 1 }) : b.use(SLATE[0], { vary: 0.05, snow: 1 })) });
          b.use(DRESSED, { vary: 0.02, snow: 0.7 }).tube([over(s, 0, 0, 0.006), over(s, 0, 1, 0.006)], 0.013, 5);
        }
        // La cuve : ventre, étalages, gueulard.
        b.use(BRICK, { vary: 0.01, snow: 0.2 }).lathe([[0.2, sh], [0.225, 0.44], [0.225, 0.52], [0.205, 0.64], [0.15, 1.08], [0.145, deck]], 20);
        b.use(IRON, { vary: 0.02, snow: 0.3 });
        for (const [y, r] of [[0.44, 0.226], [0.56, 0.22], [1.07, 0.152]]) b.move(0, y, 0, () => b.lathe([[r - 0.002, 0], [r + 0.012, 0.003], [r + 0.011, 0.026], [r - 0.006, 0.029]], 20));
        // La bande peinte et ses pointes, en tôle émaillée.
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[0.205, 0.62], [0.219, 0.623], [0.167, 1.03], [0.15, 1.033]], 20);
        points(b, 9, 0.76, 0.203, 1.8, 0.127, () => b.use(CREAM, { vary: 0, snow: 0.3 }), 0.35);
        // Le porte-vent, tout autour du ventre.
        b.use(COPPER, { vary: 0.02, snow: 0.5 }).tube(Array.from({ length: 21 }, (_, k): Vec3 => [Math.sin((k / 20) * TAU) * 0.272, 0.5, Math.cos((k / 20) * TAU) * 0.272]), 0.024, 6);
        for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => b.tube([[0, 0.49, 0.275], [0, 0.42, 0.262], [0, 0.395, 0.21]], [0.014, 0.013, 0.012], 5));
      });
      // Les fours à vent, leurs dômes émaillés.
      for (const [k, [x, z]] of stoves.entries()) b.move(x, 0, z, () => {
        b.use(DRESSED, { vary: 0.01, snow: 0.3 }).lathe([[0.104, -0.3], [0.104, 0.05], [0.092, 0.06], [0.09, 0.74]], 16);
        b.use(IRON, { vary: 0.02, snow: 0.3 });
        for (const y of [0.2, 0.42, 0.64]) b.move(0, y, 0, () => b.lathe([[0.09, 0], [0.098, 0.003], [0.098, 0.018], [0.09, 0.021]], 16));
        b.use(CREAM, { vary: 0, snow: 0.4 }).lathe([[0.09, 0.72], [0.106, 0.732], [0.106, 0.752], [0.096, 0.76]], 16);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.6 }).lathe([[0.098, 0.755], [0.094, 0.79], [0.07, 0.84], [0.03, 0.865], [0.02, 0.87]], 16);
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.024, 0.865], [0.028, 0.88], [0.012, 0.9], [0, 0.925]], 8);
        b.turn(k ? 1.3 : 0.5, () => b.move(0, 0.1, 0.092, () => { b.use(IRON, { snow: 0.2 }); plate(b, disc(0.036, 0, 10), 0.014); b.use(BRASS, { glow: 1, vary: 0 }).move(0, 0.036, 0.016, () => b.ball(0.012, 0.012, 0.008, { detail: 0 })); }));
      });
      b.use(COPPER, { vary: 0.02, snow: 0.5 });
      pipe(b, [[0.05, 1.375, -0.14], [0.17, 1.39, -0.25], [0.25, 1.375, -0.335], [0.295, 1.32, -0.383], [0.31, 1.22, -0.4], [0.31, 0.84, -0.4]], 0.028, 9);
      b.tube([[0.34, 0.68, -0.38], [0.5, 0.68, -0.25]], 0.022, 7);
      b.tube([[0.42, 0.3, -0.24], [0.3, 0.46, -0.18], [cx + 0.27, 0.5, cz - 0.02]], 0.024, 7);
    },
    roof: (b) => {
      // Le gueulard, sa galerie, sa braise à l'air libre.
      b.move(cx, 0, cz, () => {
        b.use(IRON, { vary: 0.02, snow: 0.4 }).lathe([[0.14, deck - 0.07], [0.225, deck - 0.012], [0.235, deck], [0.225, deck + 0.012], [0, deck + 0.013]], 20);
        // Le plancher de la galerie : le collier en dents de scie, en tôle émaillée.
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).lathe([[0.218, deck + 0.0145], [0.12, deck + 0.0155]], 20);
        for (let k = 0; k < 12; k++) b.use(CREAM, { vary: 0, snow: 0.4 }).turn(((k + 0.5) * TAU) / 12, () => b.face([[-0.045, deck + 0.018, 0.206], [0.045, deck + 0.018, 0.206], [0, deck + 0.018, 0.15]]));
        const rail = (k: number, y: number): Vec3 => [Math.sin((k * TAU) / 16) * 0.215, y, Math.cos((k * TAU) / 16) * 0.215];
        b.use(IRON, { vary: 0.02, snow: 0.3 }).tube(Array.from({ length: 17 }, (_, k) => rail(k, deck + 0.105)), 0.008, 4);
        for (let k = 0; k < 16; k += 2) b.tube([rail(k, deck), rail(k, deck + 0.105)], 0.006, 4);
        b.use(DRESSED, { vary: 0.02, snow: 0.3 }).lathe([[0.125, deck + 0.01], [0.115, deck + 0.05], [0.115, deck + 0.165]], 18);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.113, deck + 0.155], [0.14, deck + 0.17], [0.14, deck + 0.205], [0.106, deck + 0.212], [0.1, deck + 0.12]], 18);
        throat(b, 0.104, deck + 0.165);
      });
      // La maison du souffle : ardoises et collier.
      b.move(-0.37, 0, -0.27, () => {
        const [w, d, eave, peak] = [0.27, 0.28, 0.36, 0.56];
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.012), [[0.015, -0.3], [0.015, 0.05], [0, 0.06], [0, eave + 0.01]], false);
        walls(b, w, d, (len, side) => {
          bricks(b, len - 0.05, 0.07, eave - 0.1, KILN, 0.3, 0.06, 0.031);
          b.use(DRESSED, { vary: 0, snow: 0.3 });
          plate(b, box(len + 0.01, 0.024, 0, eave - 0.02), 0.012);
          b.move(0, 0.12, 0.004, () => sash(b, 0.09, 0.16, { frame: DRESSED, round: true, lit: side !== 1, bars: [1, 1], edge: 0.018 }));
          if (side % 2) b.use(BRICK, { vary: 0.012, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave + 0.01], [len / 2, eave + 0.01], [0, peak - 0.03]], 0.03));
        });
        for (const s of slopes(w + 0.07, d + 0.1, eave - 0.015, peak, 0.008)) {
          tiles(b, s, { rows: 5, wide: 0.06, thick: 0.013, under: '#35424f', paint: toothed(b, SLATE, 1, 2) });
          for (const u of [0, 1]) b.use(DRESSED, { vary: 0.02, snow: 0.7 }).tube([s(u, 0), s(u, 1)], 0.014, 4);
        }
        coping(b, (f) => [(f - 0.5) * (w + 0.06), peak + 0.008, 0], 5, 0.022, () => b.use('#b8694a', { vary: 0.05 }));
      });
    },
    trade: (b) => {
      b.move(cx, 0.03, face + 0.004, () => {
        maw(b, 0.24, 0.24, 0.014);
        voussoirs(b, 0.24, 0.24, 9, 0.045, 0.04, (k) => b.use(k % 2 ? DRESSED : '#dccba9', { vary: 0.02, snow: 0.3 }));
      });
      // Le lit de coulée : une rigole, des gueuses qui rougeoient.
      runnel(b, [[cx, 0.042, face + 0.03], [cx, 0.036, 0.5]], 0.03, '#a08a66');
      for (let k = 0; k < 3; k++) for (const s of [-1, 1]) runnel(b, [[cx + s * 0.03, 0.036, 0.27 + k * 0.095], [cx + s * 0.15, 0.036, 0.27 + k * 0.095]], 0.04, '#a08a66', k === 0 ? SPARK : k === 1 ? MOLTEN : FLAME);
      // Le plan incliné, du tas de minerai au gueulard.
      const [from, to]: Vec3[] = [[-0.53, 0.05, 0.27], [cx - 0.1, deck + 0.17, cz + 0.06]];
      const run: Vec3 = [to[0] - from[0], 0, to[2] - from[2]];
      const l = Math.hypot(run[0], run[2]);
      const side: Vec3 = [-run[2] / l, 0, run[0] / l];
      const off = (p: Vec3, s: number, y = 0): Vec3 => [p[0] + side[0] * s, p[1] + y, p[2] + side[2] * s];
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (const s of [-0.045, 0.045]) {
        bar(b, off(from, s), off(to, s), 0.014, 0.024);
        bar(b, off(from, s, -0.02), off(to, s, -0.1), 0.012, 0.016);
        for (let k = 1; k < 10; k++) b.tube([off(along(from, to, k / 10), s, -0.02 - 0.08 * (k / 10)), off(along(from, to, (k + 1) / 10), s)], 0.006, 3);
      }
      for (let k = 0; k < 14; k++) { const p = along(from, to, (k + 0.5) / 14); b.use('#8f6440', { vary: 0.06, snow: 0.3 }); bar(b, off(p, -0.055, -0.008), off(p, 0.055, -0.008), 0.02, 0.012); }
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (const s of [-1, 1]) { const p = off(along(from, to, 0.52), s * 0.045, -0.06); bar(b, [p[0] + side[0] * s * 0.05, -0.05, p[2] + side[2] * s * 0.05], p, 0.02, 0.02); }
      // Le wagonnet monte bien droit, sur sa cale, comme un funiculaire.
      b.move(...along(from, to, 0.38), () => b.turn(Math.atan2(run[2], -run[0]), () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 }).slab([[0.012, -0.01], [0.012 + (0.15 * l) / (to[1] - from[1]), -0.16], [0.17, -0.01]], 0.08);
        b.move(0.09, -0.012, 0, () => wagon(b, 1.05));
      }));
      b.use('#4a4542', { vary: 0, snow: 0.2 }).tube([off(along(from, to, 0.42), 0, 0.05), off(to, 0, 0.05)], 0.005, 3);
      b.use(BRASS, { glow: 1, vary: 0, snow: 0.3 }).move(to[0], to[1] + 0.03, to[2], () => b.turn(-0.6, () => puck(b, 0.045, 0.03, 12)));
      // Le portique, et la poche qui verse dans les lingotières.
      const [px, py, pz] = [0.39, 0.62, 0.27];
      b.use(IRON, { vary: 0.02, snow: 0.4 });
      for (const s of [-1, 1]) { for (const q of [-1, 1]) bar(b, [px + s * 0.2, -0.05, pz + q * 0.085], [px + s * 0.185, py, pz + q * 0.012], 0.022, 0.018, [1, 0, 0]); bar(b, [px + s * 0.193, 0.24, pz - 0.055], [px + s * 0.193, 0.24, pz + 0.055], 0.014, 0.014); }
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.5 }).move(px, py, pz, () => b.box(0.46, 0.05, 0.05, { bevel: 0.006, middle: true }));
      for (const x of [-0.15, -0.05, 0.05, 0.15]) b.use(CREAM, { vary: 0, snow: 0.5 }).move(px + x, py, pz, () => b.box(0.045, 0.053, 0.053, { bevel: 0, middle: true }));
      b.use(BRASS, { glow: 1, vary: 0, snow: 0.3 }).move(px, py + 0.035, pz, () => b.box(0.08, 0.034, 0.085, { bevel: 0.006, middle: true }));
      b.use('#4a4542', { vary: 0, snow: 0.2 });
      for (const s of [-1, 1]) b.tube([[px + s * 0.03, py, pz], [px + s * 0.092, 0.39, pz]], 0.006, 4);
      b.move(px, 0.37, pz, () => b.pitch(0.42, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 }).lathe([[0, -0.1], [0.066, -0.098], [0.086, 0.045], [0.078, 0.05], [0.074, 0.03]], 14);
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.2 });
        for (const y of [-0.05, 0.03]) b.move(0, y, 0, () => b.lathe([[0.076 + (y + 0.05) * 0.12, 0], [0.086 + (y + 0.05) * 0.12, 0.004], [0.086 + (y + 0.05) * 0.12, 0.016], [0.076 + (y + 0.05) * 0.12, 0.02]], 14));
        hot(b, SPARK);
        b.lathe([[0.0755, 0.036], [0, 0.038]], 12);
      }));
      hot(b, SPARK);
      b.tube([[px, 0.378, pz + 0.075], [px, 0.33, pz + 0.115], [px, 0.2, pz + 0.135], [px, 0.05, pz + 0.14]], [0.014, 0.014, 0.011, 0.012], 6);
      for (let k = 0; k < 3; k++) b.move(px + (k - 1) * 0.085, 0, pz + 0.145, () => { b.use('#6d6a66', { vary: 0.03, snow: 0.2 }).box(0.072, 0.055, 0.15, { bevel: 0.006 }); hot(b, k === 1 ? SPARK : k ? MOLTEN : FLAME); b.move(0, 0.053, 0, () => b.box(0.046, 0.005, 0.12, { bevel: 0 })); });
      oreHeap(b, -0.52, 0.17, 0.12, 14);
    },
    decor: (b) => {
      ingots(b, 0.24, 0.028, 0.56, 0.1, [2, 1], () => b.use('#d9a06a', { vary: 0.05, snow: 0.2, glow: 1 }), 0.95);
      gaslight(b, -0.27, 0.53, 0.3);
      shrub(b, 0.62, 0.05, -0.05, 0.05, 9);
      shrub(b, -0.24, 0.05, -0.55, 0.055, 9);
    },
  };
})();

// ---------------------------------------------- fonderie, atomique (5)

/** Atomique : le four à trois électrodes, la tour de refroidissement rayée comme un chapiteau, la pince à lingots. */
export const arcFurnace: Craft = (() => {
  const [tx, tz] = [-0.24, -0.22];
  const [fx, fz] = [0.13, 0.08];
  const waist = (y: number): number => 0.172 + 0.14 * ((1.02 - y) / 0.92) ** 2 * (y < 1.02 ? 1 : 2.6);
  const [y0, y1] = [0.12, 1.36];
  return {
    seed: 3055,
    base: (b) => {
      plaza(b, (a) => 0.67 + 0.01 * Math.sin(a * 3), TERRAZZO, '#93b24d', 7);
      b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).move(tx, 0, tz, () => b.lathe([[0.345, -0.2], [0.345, 0.044], [0.33, 0.058], [0.28, 0.06]], 28));
      b.use(SEA, { glow: 1, vary: 0, snow: 0 }).move(tx, 0.052, tz, () => b.lathe([[0.285, 0], [0, 0.002]], 22));
      b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).move(fx, 0, fz, () => b.lathe([[0.27, -0.2], [0.27, 0.036], [0.255, 0.05], [0, 0.052]], 26));
    },
    walls: (b) => b.move(tx, 0, tz, () => {
      // La tour, sur ses pieds en croix, un lé sur deux à la couleur du joueur.
      const n = 16;
      const at = (u: number, y: number, f = 1): Vec3 => [Math.sin(u * TAU) * waist(y) * f, y, Math.cos(u * TAU) * waist(y) * f];
      const rows = [0, 0.18, 0.36, 0.55, 0.74, 0.88, 1].map((v) => lerp(y0, y1, v));
      for (let k = 0; k < n; k++) for (let r = 1; r < rows.length; r++) {
        if (k % 2) b.use(SHELLAC, { vary: 0, snow: 0.4 }); else b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 });
        const quad = [at(k / n, rows[r - 1]), at((k + 1) / n, rows[r - 1]), at((k + 1) / n, rows[r]), at(k / n, rows[r])];
        b.face(quad);
        if (r > 3) b.use(MINT, { vary: 0, snow: 0 }).face([at(k / n, rows[r], 0.93), at((k + 1) / n, rows[r], 0.93), at((k + 1) / n, rows[r - 1], 0.93), at(k / n, rows[r - 1], 0.93)]);
      }
      b.use(SHELLAC, { vary: 0, snow: 0.7 });
      const [r0, r1] = [waist(y0), waist(y1)];
      b.lathe([[r0 - 0.02, y0 - 0.012], [r0 + 0.012, y0 - 0.008], [r0 + 0.012, y0 + 0.018], [r0 - 0.002, y0 + 0.022]], 24);
      b.lathe([[r1 - 0.002, y1 - 0.02], [r1 + 0.018, y1 - 0.01], [r1 + 0.018, y1 + 0.016], [r1 - 0.016, y1 + 0.018], [r1 - 0.018, y1 - 0.03]], 24);
      for (let k = 0; k < 12; k++) for (const s of [-1, 1]) b.tube([[Math.sin(((k + 0.5) / 12) * TAU) * 0.325, 0.04, Math.cos(((k + 0.5) / 12) * TAU) * 0.325], [Math.sin(((k + 0.5 + s * 0.42) / 12) * TAU) * (r0 - 0.004), y0, Math.cos(((k + 0.5 + s * 0.42) / 12) * TAU) * (r0 - 0.004)]], 0.011, 4);
      // La nappe tiède au fond, et l'éclair : ici, on fond à l'électricité.
      b.use('#eef7f2', { vary: 0, snow: 0, glow: 1 }).move(0, 0.94, 0, () => b.lathe([[0.166, 0], [0.1, 0.03], [0, 0.04]], 16));
      b.turn(0.5, () => b.move(0, 0.72, waist(0.72) + 0.012, () => b.pitch(-0.12, () => {
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        puck(b, 0.105, 0.024, 20);
        b.use(MINT, { vary: 0, snow: 0.2 });
        puck(b, 0.092, 0.03, 20);
        b.use('#ffd24a', { glow: 2, vary: 0, snow: 0 });
        for (const s of [1, -1]) b.roll(s > 0 ? 0 : Math.PI, () => b.face([[-0.034, -0.012, 0.0165], [0.012, -0.012, 0.0165], [0.036, 0.072, 0.0165], [-0.004, 0.072, 0.0165]]));
      })));
    }),
    roof: (b) => {
      // Une aile rayée abrite la salle des commandes.
      const wing: Spot = (w, v) => { const u = Math.max(0, w); const x = lerp(0.03, 0.62, u); return [x, 0.5 + 0.22 * u ** 1.6 + 0.05 * v, lerp(-0.02 + 0.1 * u, -0.5 + 0.2 * u ** 2, v)]; };
      shell(b, wing, 8, 3, 0.026, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use(TEAK, { vary: 0.04, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.8 }));
      b.move(0.33, 0, -0.27, () => b.turn(0.12, () => {
        const [w, d, h] = [0.36, 0.2, 0.47];
        b.use(SEA, { glow: 1, vary: 0, snow: 0 });
        loft(b, oblong(w, d, 0.02), [[0, -0.1], [0, h]]);
        walls(b, w, d, (len, side) => {
          const n = side % 2 ? 2 : 5;
          for (let k = 0; k < n; k++) { const kind = [1, 3, 0, 2, 1][(k + side) % 5]; if (kind) b.use([SEA, TEAK, MINT, LAMP][kind], { glow: kind === 3 ? 2 : 0, vary: 0.03, snow: 0 }).face(box((len - 0.03) / n, h - 0.04, ((k + 0.5) / n - 0.5) * (len - 0.03), 0.035).map(([x, y]): Vec3 => [x, y, 0.003])); }
          b.use(SHELLAC, { vary: 0, snow: 0.2 });
          for (let k = 0; k <= n; k++) { const x = (k / n - 0.5) * (len - 0.03); bar(b, [x, 0.03, 0.005], [x, h + 0.02, 0.005], 0.012, 0.018); }
        });
      }));
      b.use(SHELLAC, { vary: 0, snow: 0.2 });
      for (const [x, z] of [[0.585, 0.03], [0.575, -0.26]]) for (const q of [-1, 1]) b.tube([[x, 0, z], [x + q * 0.03 - 0.02, 0.655, z + q * 0.02]], [0.008, 0.012], 5);
    },
    trade: (b) => {
      // Le four : une marmite de menthe, son couvercle, ses trois électrodes.
      b.move(fx, 0, fz, () => {
        for (const s of [-1, 1]) b.use(SHELLAC, { vary: 0.01, snow: 0.4 }).move(s * 0.215, 0.03, -0.01, () => b.turn(Math.PI / 2, () => b.slab([[-0.1, 0], [0.1, 0], [0.045, 0.25], [-0.045, 0.25]], 0.035)));
        for (const s of [-1, 1]) { b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).move(s * 0.225, 0.25, -0.01, () => b.turn(Math.PI / 2, () => puck(b, 0.042, 0.05, 12))); }
        b.use(MINT, { vary: 0.01, snow: 0.3 }).lathe([[0, 0.06], [0.1, 0.07], [0.165, 0.11], [0.192, 0.18], [0.195, 0.33]], 24);
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.194, 0.32], [0.208, 0.326], [0.208, 0.35], [0.192, 0.356]], 24);
        b.use(SHELLAC, { vary: 0, snow: 0.7 }).lathe([[0.194, 0.352], [0.18, 0.4], [0.13, 0.44], [0.06, 0.458], [0, 0.46]], 24);
        for (let k = 0; k < 8; k++) b.use(WHITE, { tint: 1, vary: 0, snow: 0.6 }).turn(((k + 0.5) * TAU) / 8, () => b.face([[-0.05, 0.3995, 0.186], [0.05, 0.3995, 0.186], [0.035, 0.448, 0.132], [-0.035, 0.448, 0.132]]));
        for (let k = 0; k < 3; k++) b.turn((k * TAU) / 3 + 0.5, () => b.move(0, 0, 0.072, () => {
          b.use('#4a4744', { vary: 0.02, snow: 0.2 }).lathe([[0.022, 0.43], [0.022, 0.74], [0, 0.742]], 10);
          hot(b, FLAME);
          b.lathe([[0.034, 0.452], [0.03, 0.47], [0.022, 0.474]], 10);
          b.use(BRASS, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.022, 0.64], [0.034, 0.645], [0.034, 0.685], [0.022, 0.69]], 10);
          b.use(COPPER, { vary: 0, snow: 0.3 }).tube([[0, 0.665, -0.03], [0, 0.71, -0.072]], 0.01, 4);
        }));
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.4 }).move(0, 0.7, 0, () => b.lathe([[0.03, 0], [0.036, 0.01], [0.02, 0.04], [0, 0.05]], 10));
        // La gueule ronde, et le bec qui verse.
        b.move(0, 0.1, 0.17, () => {
          b.use(SHELLAC, { vary: 0, snow: 0.3 });
          plate(b, disc(0.128, 0.04, 18), 0.034);
          b.move(0, 0.014, 0.018, () => maw(b, 0.205, 0.212, 0.02));
        });
      });
      runnel(b, [[fx, 0.105, fz + 0.21], [fx, 0.085, fz + 0.3]], 0.032, SHELLAC);
      hot(b, SPARK);
      b.tube([[fx, 0.1, fz + 0.295], [fx, 0.08, fz + 0.32], [fx, 0.05, fz + 0.325]], 0.013, 5);
      b.move(fx, 0, fz + 0.36, () => {
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).box(0.4, 0.034, 0.13, { bevel: 0.006 });
        for (let k = 0; k < 5; k++) { b.use('#5f6a6d', { vary: 0, snow: 0.2 }).move((k - 2) * 0.076, 0.03, 0, () => b.box(0.062, 0.022, 0.11, { bevel: 0 })); hot(b, [EMBER, FLAME, SPARK, MOLTEN, FLAME][k]); b.move((k - 2) * 0.076, 0.052, 0, () => b.box(0.044, 0.004, 0.09, { bevel: 0 })); }
      });
      // La pince de levage, son bras courbe, un lingot encore chaud.
      const [mx, mz] = [0.54, 0.24];
      b.move(mx, 0, mz, () => {
        b.use(SHELLAC, { vary: 0, snow: 0.5 }).lathe([[0.075, 0], [0.075, 0.05], [0.05, 0.065], [0.032, 0.07]], 16);
        b.use(MUSTARD, { vary: 0.01, snow: 0.5 });
        pipe(b, [[0, 0.05, 0], [0, 0.5, 0], [-0.006, 0.68, 0.003], [-0.032, 0.78, 0.01], [-0.08, 0.838, 0.024], [-0.14, 0.858, 0.04], [-0.2, 0.86, 0.055]], [0.03, 0.026, 0.0245, 0.0235, 0.022, 0.02, 0.018]);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
        for (const y of [0.18, 0.34]) b.move(0, y, 0, () => b.lathe([[0.028, 0], [0.034, 0.004], [0.034, 0.056], [0.028, 0.06]], 12));
        b.move(-0.2, 0.86, 0.055, () => { b.use(SHELLAC, { vary: 0, snow: 0.4 }); puck(b, 0.036, 0.05, 12); b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }); puck(b, 0.022, 0.056, 10); });
        b.move(-0.2, 0, 0.055, () => {
          b.use('#5f6a6d', { vary: 0, snow: 0.2 }).tube([[0, 0.85, 0], [0, 0.55, 0]], 0.006, 4);
          b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).move(0, 0.5, 0, () => b.lathe([[0.03, 0], [0.036, 0.016], [0.03, 0.05], [0, 0.062]], 10));
          for (const s of [-1, 1]) for (const q of [-1, 1]) b.tube([[s * 0.02, 0.51, q * 0.02], [s * 0.066, 0.47, q * 0.03], [s * 0.042, 0.405, q * 0.03]], [0.012, 0.011, 0.007], 5);
          hot(b, SPARK);
          b.move(0, 0.4, 0, () => b.box(0.075, 0.042, 0.13, { bevel: 0.008, taper: 0.76, taperZ: 0.88 }));
        });
      });
      ingots(b, 0.42, 0.03, 0.44, -0.35, [3, 2], () => b.use('#e6b25e', { vary: 0.04, snow: 0.2, glow: 1 }), 0.95);
      // Le minerai, dans une vasque.
      b.move(-0.42, 0, 0.27, () => {
        b.use(MINT, { vary: 0.01, snow: 0.5 }).lathe([[0.15, -0.1], [0.165, 0.05], [0.172, 0.06], [0.172, 0.078], [0.15, 0.08], [0.146, 0.05]], 20);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).lathe([[0.171, 0.052], [0.179, 0.058], [0.179, 0.08], [0.146, 0.084], [0.144, 0.06]], 20);
      });
      heap(b, -0.42, 0.27, 0.132, 16, 0.042, ORE, 0.045);
    },
    decor: (b) => {
      for (const [x, z, s] of [[-0.17, 0.4, 0.1], [-0.6, 0.02, 0.09], [0.6, -0.12, 0.08]]) agave(b, x, 0.03, z, s, 9);
      for (const [x, z, s] of [[-0.1, 0.52, 0.045], [-0.24, 0.54, 0.05]]) shrub(b, x, 0.05, z, s, 8, '#6b9f49', '#c6de84');
      b.move(0.33, 0.78, -0.3, () => { b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[0, -0.2, 0], [0, 0.12, 0]], 0.009, 5); b.move(0, 0.2, 0, () => starburst(b, 0.1, 12)); });
    },
  };
})();

// --------------------------------------------- fonderie, stellaire (6)

/** Un petit soleil à facettes, plus clair en haut, et sa couronne de rayons. */
function sunball(b: Builder, r: number): void {
  const [n, m] = [16, 9];
  const at = (i: number, j: number): Vec3 => { const [a, o] = [((i + (j % 2) / 2) / n) * TAU, (j / m) * Math.PI]; return [Math.sin(a) * Math.sin(o) * r, Math.cos(o) * r, Math.cos(a) * Math.sin(o) * r]; };
  const tone = (p: Vec3): void => hot(b, mix('#ff8a24', '#ffe08a', Math.max(0, Math.min(1, 0.42 + (p[1] * 0.42 - p[0] * 0.16 + p[2] * 0.1) / r + (b.random() - 0.5) * 0.34))));
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const odd = j % 2;
    const [a, c, d, e] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
    for (const f of odd ? [[a, d, e], [a, e, c]] : [[a, d, c], [c, d, e]]) if (new Set(f.map((p) => p.map((q) => q.toFixed(4)).join())).size === 3) { tone(f[0]); b.face(f); }
  }
  b.pitch(0.3, () => { for (let k = 0; k < 16; k++) { hot(b, k % 2 ? '#ffc648' : '#ff9a2e'); b.turn((k * TAU) / 16, () => b.pitch(-Math.PI / 2, () => b.move(0, -r * 0.98, 0, () => b.slab([[-0.024, 0], [0, k % 2 ? -0.06 : -0.035], [0.024, 0]], 0.014)))); } });
}

/** Stellaire : la bouteille du premier four, en porcelaine ; un petit soleil tenu dans un anneau, l'or qui descend en spirale. */
export const sunForge: Craft = (() => {
  const [cx, cz] = [-0.05, -0.13];
  const line: Flat[] = [[0.315, 0.05], [0.318, 0.14], [0.295, 0.28], [0.235, 0.46], [0.175, 0.62], [0.145, 0.76], [0.148, 0.88]];
  const radius = (y: number): number => { const k = Math.max(1, line.findIndex((p) => p[1] >= y)); const [p, q] = [line[k - 1], line[k] ?? line[line.length - 1]]; return lerp(p[0], q[0], Math.max(0, Math.min(1, (y - p[1]) / (q[1] - p[1])))); };
  const sun: Vec3 = [0, 1.24, 0];
  return {
    seed: 3056,
    base: (b) => {
      plaza(b, (a) => 0.67 + 0.012 * Math.sin(a * 4 + 1), '#ede3d3', '#8fb552', 7, 0.84);
      ceramic(b);
      b.move(cx, 0, cz, () => b.lathe([[0.445, -0.2], [0.445, 0.04], [0.43, 0.056], [0.3, 0.06]], 30));
      // Une rosace d'émail : les dents du collier, posées au sol.
      b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.5 }).move(cx, 0, cz, () => b.lathe([[0.366, 0.0605], [0.3, 0.0625]], 30));
      b.move(cx, 0, cz, () => { for (let k = 0; k < 20; k++) b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.5 }).turn(((k + 0.5) * TAU) / 20, () => b.face([[0.056, 0.0605, 0.363], [-0.056, 0.0605, 0.363], [0, 0.0595, 0.427]])); });
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      b.use(CERAMIC, { vary: 0, snow: 0.6 }).lathe(line, 30);
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 });
      for (const y of [0.075, 0.78]) b.move(0, y, 0, () => b.lathe([[radius(y) - 0.002, 0], [radius(y) + 0.009, 0.004], [radius(y) + 0.009, 0.014], [radius(y) - 0.002, 0.018]], 26));
      // Cinq pétales s'ouvrent au sommet, doublés de bois : la cheminée devient une fleur.
      for (let q = 0; q < 5; q++) {
        const leaf = petal((q + 0.5) / 5, 0.19, (v) => [0.146 + 0.13 * v ** 1.7, 0.84 + 0.2 * v], (v) => 1 - 0.75 * v ** 2.2);
        shell(b, leaf, 3, 5, 0.018, () => ceramic(b), () => honey(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
      }
      b.use('#7a4a2c', { vary: 0, snow: 0 }).move(0, 0.86, 0, () => b.lathe([[0.14, 0], [0.08, 0.004]], 16));
      hot(b, FLAME);
      b.move(0, 0.862, 0, () => b.lathe([[0.09, 0], [0.05, 0.03], [0, 0.04]], 12));
    }),
    roof: (b) => b.move(cx, 0, cz, () => {
      // Le collier d'émail, posé en écailles sur l'épaule.
      const coat: Spot = (u, v) => { const y = lerp(0.3, 0.66, v); return [Math.sin(u * TAU) * radius(y), y, Math.cos(u * TAU) * radius(y)]; };
      scales(b, coat, { rows: 5, wide: 0.1, closed: true, under: '#ecd9c6', paint: (row) => (row < 4 ? team(b, 0) : cream(b, 0)) });
      // L'anneau et ses trois cornes.
      b.move(...sun, () => b.pitch(0.3, () => {
        b.move(0, -0.02, 0, () => toothRing(b, 0.34, 0.042, 22));
        for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8; b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).tube([[Math.sin(a) * 0.29, 0.02, Math.cos(a) * 0.29], [Math.sin(a) * 0.17, 0.0, Math.cos(a) * 0.17]], [0.005, 0.009], 4); }
      }));
      for (let k = 0; k < 3; k++) b.turn(((k + 0.5) * TAU) / 3, () => {
        const y = sun[1] - Math.sin(0.3) * 0.32 * Math.cos(((k + 0.5) * TAU) / 3);
        b.use(HONEY, { vary: 0.02, snow: 0.3 });
        pipe(b, Array.from({ length: 8 }, (_, i): Vec3 => { const f = i / 7; return [0, lerp(0.7, y, f), 0.15 + 0.23 * Math.sin(f * 1.9) - 0.028 * f]; }), Array.from({ length: 8 }, (_, i) => 0.022 - i * 0.0016), 7);
      });
    }),
    trade: (b) => {
      b.move(cx, 0, cz, () => {
        // Le petit soleil.
        b.move(...sun, () => {
          sunball(b, 0.15);
        });
        // L'or descend en spirale dans sa gorge, du calice à la gueule.
        const helix = (f: number): Vec3 => { const y = lerp(0.8, 0.27, f); const a = 3.6 + f * 8.5; const r = radius(y) + 0.022; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
        const path = Array.from({ length: 34 }, (_, k) => helix(k / 33));
        b.use(CERAMIC, { vary: 0, snow: 0.3 }).tube(path.map(([x, y, z]): Vec3 => [x, y - 0.012, z]), 0.022, 5);
        hot(b, SPARK);
        b.tube(path.map(([x, y, z]): Vec3 => [x * 1.045, y + 0.004, z * 1.045]), 0.014, 5);
        // La gueule, sous un arc de bois.
        b.move(0, 0.06, 0.288, () => {
          maw(b, 0.25, 0.25, 0.03);
          const rib = (w: number, h: number, z: number): Vec3[] => { const [, , ...top] = arch(w, h, 12); return [[w / 2, 0, z], ...top.map(([x, y]): Vec3 => [x, y, z]), [-w / 2, 0, z]]; };
          b.use(HONEY, { vary: 0.02, snow: 0.3 }).tube(rib(0.285, 0.27, 0.034), 0.024, 7);
          b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).tube(rib(0.25, 0.25, 0.05), 0.007, 4);
        });
      });
      // La coulée : une gorge, une vasque, des moules en feuille.
      runnel(b, [[cx, 0.06, cz + 0.33], [cx, 0.048, 0.35]], 0.036, CERAMIC, SPARK);
      b.move(cx, 0, 0.42, () => {
        ceramic(b);
        b.lathe([[0.09, 0.0], [0.1, 0.05], [0.094, 0.06], [0.078, 0.06], [0.074, 0.046]], 18);
        hot(b, SPARK);
        b.lathe([[0.076, 0.05], [0, 0.052]], 14);
      });
      for (const [s, a] of [[-1, 1.1], [1, 1.1], [-1, 0.42], [1, 0.42]]) b.move(cx, 0, 0.42, () => b.turn(s * a, () => b.move(0, 0, 0.165, () => {
        // Une amande : deux arcs, deux pointes.
        const n = 12;
        const leaf = (f: number, y: number): Vec3[] => Array.from({ length: n }, (_, k): Vec3 => { const a = (k / n) * TAU; return [Math.sin(a) * Math.abs(Math.sin(a)) ** 0.35 * 0.037 * f, y, (Math.cos(a) * 0.074 + 0.004) * f]; });
        ceramic(b);
        const [low, high] = [leaf(1.35, 0.02), leaf(1.35, 0.052)];
        b.face(high);
        for (let k = 0; k < n; k++) b.face([low[k], low[(k + 1) % n], high[(k + 1) % n], high[k]]);
        hot(b, a > 1 ? MOLTEN : SPARK);
        b.face(leaf(0.95, 0.054));
      })));
      ingots(b, 0.42, 0.055, 0.3, -0.5, [3, 2, 1], () => b.use('#f0c258', { vary: 0.03, snow: 0.2, glow: 1 }));
      b.move(0.42, 0, 0.3, () => b.turn(-0.5, () => { b.use(HONEY, { vary: 0.03, snow: 0.3 }).box(0.24, 0.05, 0.17, { bevel: 0.01 }); }));
      // Le minerai dans sa coupe de bois.
      b.move(-0.47, 0, 0.23, () => { b.use(HONEY, { vary: 0.02, snow: 0.4 }).lathe([[0.1, 0.0], [0.15, 0.05], [0.166, 0.09], [0.152, 0.095], [0.13, 0.06]], 20); b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.163, 0.082], [0.171, 0.09], [0.16, 0.099]], 20); });
      heap(b, -0.47, 0.23, 0.125, 15, 0.042, ORE, 0.06);
      // La voile rayée, au-dessus des lingots.
      b.move(0.45, 0, 0.05, () => b.turn(0.5, () => {
        for (const s of [-1, 1]) b.use(HONEY, { vary: 0.02, snow: 0.3 }).tube([[s * 0.13, 0, 0.13], [s * 0.16, 0.42, 0.16]], [0.012, 0.009], 5);
        b.use(HONEY, { vary: 0.02, snow: 0.3 }).tube([[0, 0, -0.16], [0, 0.3, -0.18], [0, 0.6, -0.14]], [0.016, 0.013, 0.009], 6);
        awning(b, 0.24, [0.575, -0.13], [0.42, 0.17], 5, 1.5, 0.03);
      }));
    },
    decor: (b) => {
      for (const [a, s] of [[2.5, 0.06], [2.9, 0.05], [-2.5, 0.06], [-1.75, 0.055], [1.95, 0.05]]) shrub(b, Math.sin(a) * 0.56, 0.05, Math.cos(a) * 0.56, s, 9, '#6b9f49', '#c6de84');
      for (const [x, z, s] of [[-0.31, 0.49, 0.05], [0.24, 0.53, 0.045]]) { shrub(b, x, 0.05, z, s, 8, '#6b9f49', '#c6de84'); blooms(b, 4, (k) => [x + Math.cos(k * 2.4) * s * 0.7, 0.085 + (k % 2) * 0.01, z + Math.sin(k * 2.4) * s * 0.7], 0.014, ['#ffffff', '#ffb6c9', '#ffe3a0']); }
    },
  };
})();

/** `make:<métier>@<époque>`, de l'âge du bronze (2) à l'âge stellaire (6). */
export const CRAFTS: Record<string, () => MeshData> = {
  'make:workshop@2': raise(turnery),
  'make:workshop@3': raise(guild),
  'make:workshop@4': raise(manufactory),
  'make:workshop@5': raise(assembly),
  'make:workshop@6': raise(loom),
  'make:smelter@2': raise(bloomery),
  'make:smelter@3': raise(hammerForge),
  'make:smelter@4': raise(blastFurnace),
  'make:smelter@5': raise(arcFurnace),
  'make:smelter@6': raise(sunForge),
};
