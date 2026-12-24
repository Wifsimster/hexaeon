import { barrel, WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { clamp, lerp, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';
import { bison, bones, CREAM, cloth, cover, cream, crown, firepit, ground, hanging, motif, over, pan, pennon, pole, ring, ROPE, sheaf, TAU, team, tuft, WHITE, type Spot } from '../buildings.ts';
import {
  agave, AMBER, AQUA, arch, ASHLAR, awning, blocks, blooms, box, BRICK, bricks, bricksOn, BRONZE, bronzeShield, ceramic, CERAMIC, CHROME, CLAYTILE, coping, COPPER, DARK, disc, DRESSED, drum, framed, frieze, gaslight, GLASS, glazed, GOLD, halo, HONEY, honey, IRON,
  KILN, LAMP, LIME, loft, MINT, MUSTARD, OAK, oblong, pans, PATINA, petal, PLASTER, plate, plaza, prow, quoins, ringed, round, roundDoor, roundShield, sash, SEA, sheer, SHELLAC, shell, shrub, slabs, SLATE, slopes, starburst, TEAK, TERRAZZO, TILE, tiles, timber, walls, type Flat,
} from '../epochs.ts';

/**
 * Les deux maisons des armes, du bronze (2) au stellaire (6), dans la prairie.
 * Le camp : une grande pointe de toile au fond à gauche, la cible ronde à droite, le fanion. On y tire et on part en éclaireur.
 * La caserne : une enceinte ronde et fermée, la porte ronde entre deux boucliers, la cour, l'étendard. On s'y bat au contact.
 *
 * Chaque bâtiment tient en cinq parts. Une version de marais ou de montagne n'en remplacera qu'une ou deux :
 * `raise(1, { ...SCHEMES['make:camp@3'], base: stilts })`.
 */
export interface Scheme {
  /** Le socle : le sol, la dalle, la cour. */
  base: Part;
  walls: Part;
  roof: Part;
  /** Ce qui dit le métier : cible, boucliers, étendard, ce que l'on y apprend. */
  trade: Part;
  decor: Part;
}
export type Part = (b: Builder) => void;
export const raise = (seed: number, s: Scheme): MeshData => {
  const b = new Builder(seed);
  for (const part of [s.base, s.walls, s.roof, s.trade, s.decor]) part(b);
  return b.build();
};

// ------------------------------------------------- outils communs aux deux

/** Une bande qui tourne autour du centre, du rang (r0, y0) au rang (r1, y1). `u0` > `u1` : elle regarde vers la cour. */
export const arc = (r0: number, y0: number, r1: number, y1: number, u0 = 0, u1 = 1): Spot => (u, v) => {
  const [a, r] = [lerp(u0, u1, u) * TAU, lerp(r0, r1, v)];
  return [Math.sin(a) * r, lerp(y0, y1, v), Math.cos(a) * r];
};
const strip = (b: Builder, s: Spot, nu: number, nv = 1, paint?: (i: number, j: number) => void): void => {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    paint?.(i, j);
    b.face([s(i / nu, j / nv), s((i + 1) / nu, j / nv), s((i + 1) / nu, (j + 1) / nv), s(i / nu, (j + 1) / nv)]);
  }
};
/** Un mur courbe : dehors, dedans, dessus et les deux bouts. */
export function curtain(b: Builder, r: number, t: number, y0: number, y1: number, u0: number, u1: number, n: number): void {
  strip(b, arc(r, y0, r, y1, u0, u1), n);
  strip(b, arc(r - t, y0, r - t, y1, u1, u0), n);
  strip(b, arc(r, y1, r - t, y1, u0, u1), n);
  if (u1 - u0 > 0.999) return;
  for (const [u, s] of [[u0, 1], [u1, -1]]) {
    const at = (q: number, y: number): Vec3 => [Math.sin(u * TAU) * q, y, Math.cos(u * TAU) * q];
    const end = [at(r - t, y0), at(r, y0), at(r, y1), at(r - t, y1)];
    b.face(s > 0 ? end : end.reverse());
  }
}
/** Un plan carré à angles vifs : piles, merlons, chapeaux. */
const sq = (w: number, d = w): Flat[] => [[-w / 2, d / 2], [w / 2, d / 2], [w / 2, -d / 2], [-w / 2, -d / 2]];
/** Se placer sur le cercle, face au dehors ; `u` en tours, 0 devant. */
const around = (b: Builder, u: number, r: number, y: number, draw: () => void): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));

/** La toile du camp, tendue en pointe : creuse entre les perches, `n` lés autour. */
export const canvas = (r: number, low: number, high: number, n: number, hollow = 0.16, sag = 0.05): Spot => (u, v) => {
  const w = Math.max(0, 1 - v);
  const q = r * w * (1 - hollow * Math.sin(clamp(v, 0, 1) * Math.PI)) * (1 - sag * w * Math.abs(Math.sin(u * n * Math.PI)));
  return [Math.sin(u * TAU) * q, lerp(low, high, v), Math.cos(u * TAU) * q];
};
const stretch = (b: Builder, roof: Spot, n: number, rows: number, paint: (i: number, j: number) => void): void => cloth(b, roof, n * 2, rows, (i, j) => paint(i >> 1, j));
/** Le lambrequin : le bas d'une toile, taillé en dents de scie. */
export function teeth(b: Builder, roof: Spot, n: number, drop: number, paint: (i: number) => void, from = 0): void {
  for (let i = 0; i < n; i++) {
    const [p, q] = [over(roof, i / n, from, 0.004), over(roof, (i + 1) / n, from, 0.004)];
    const [pl, ql] = [p, q].map(([x, y, z]): Vec3 => [x, y - drop * 0.35, z]);
    const tip: Vec3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - drop, (p[2] + q[2]) / 2];
    const line = [pl, tip, ql, q, p];
    paint(i);
    b.face(line);
    paint(i);
    b.face(line.map(([x, y, z]): Vec3 => [x * 0.99, y, z * 0.99]).reverse(), 0.85);
  }
}
const striped = (b: Builder, sway = 0) => (i: number): void => (i % 2 ? cream(b, sway) : team(b, sway));

/** La grande cible, la même depuis les chasseurs : la couleur du joueur, du clair, la couleur, le mille. Face à +z. */
export function bullseye(b: Builder, r: number, o: { rim: () => void; heart: () => void; thick?: number; pale?: string; n?: number }): void {
  const { rim, heart, thick = 0.04, pale = CREAM, n = 22 } = o;
  b.pitch(Math.PI / 2, () => {
    rim();
    b.lathe([[0, -thick], [r * 0.95, -thick], [r * 1.13, -thick * 0.4], [r * 1.13, 0.014], [r * 1.02, 0.024], [r * 0.98, 0.012]], n);
    for (const [r0, r1, tint] of [[1, 0.7, 1], [0.7, 0.42, 0], [0.42, 0.15, 1]]) b.use(tint ? WHITE : pale, { tint: tint ? 1 : 0, vary: 0.01, snow: 0.2 }).lathe([[r * r0, 0.012 + (1 - r0) * 0.01], [r * r1, 0.012 + (1 - r1) * 0.01]], n);
    heart();
    b.lathe([[r * 0.17, 0.016], [r * 0.14, 0.034], [0, 0.04]], 12);
  });
}
/** Des flèches plantées dans la cible, dans son repère à plat. */
const shafts = (b: Builder, spots: ReadonlyArray<Flat>, wood = WOOD_PALE, vane = CREAM): void =>
  void b.pitch(Math.PI / 2, () => {
    for (const [x, z] of spots) {
      const tail: Vec3 = [x * 1.5, 0.23, z * 1.45 + 0.05];
      b.use(wood, { vary: 0.05, snow: 0.2 }).tube([[x, 0.012, z], tail], 0.0085, 4);
      const back: Vec3 = [lerp(x, tail[0], 0.62), 0.15, lerp(z, tail[2], 0.62)];
      for (const q of [0.4, 2.5, 4.6]) b.use(vane, { vary: 0.02 }).blade([back[0] + Math.cos(q) * 0.008, back[1], back[2] + Math.sin(q) * 0.008], [Math.cos(q) * 0.42, 1, Math.sin(q) * 0.42], 0.085, 0.034, [Math.sin(q), 0, -Math.cos(q)]);
    }
  });
/** Des flèches debout dans un pot, un carquois, un tonneau. */
const sheafOf = (b: Builder, n: number, r: number, h: number, vane: (k: number) => void): void => {
  for (let k = 0; k < n; k++) {
    const [x, z] = [Math.sin(k * 2.4) * r * (0.4 + (k % 3) * 0.3), Math.cos(k * 2.4) * r * (0.4 + (k % 3) * 0.3)];
    b.use(WOOD_PALE, { vary: 0.05 }).tube([[x * 0.5, 0, z * 0.5], [x * 1.3, h, z * 1.3]], 0.006, 3);
    vane(k);
    for (const q of [0, 1.57]) b.blade([x * 1.2, h * 0.84, z * 1.2], [x * 0.3 + Math.cos(q + k) * 0.25, 1, z * 0.3 + Math.sin(q + k) * 0.25], 0.06, 0.03, [Math.sin(q + k), 0.1, -Math.cos(q + k)]);
  }
};
/** Une roue à rayons, son essieu le long de x. */
function wheel(b: Builder, r: number, spokes: number, rim: () => void, spoke: () => void, t = 0.011): void {
  b.roll(Math.PI / 2, () => {
    rim();
    b.lathe([[r * 0.82, -t], [r, -t], [r, t], [r * 0.82, t], [r * 0.82, -t]], 14);
    spoke();
    for (let k = 0; k < spokes; k++) b.turn((k * TAU) / spokes, () => b.tube([[0, 0, 0], [0, 0, r * 0.84]], r * 0.055, 4));
    b.lathe([[0, -t * 2], [r * 0.2, -t * 1.8], [r * 0.2, t * 1.8], [0, t * 2]], 7);
  });
}
/** Une colonne peinte, plus légère que celle du foyer : on en aligne huit. */
function column(b: Builder, h: number, r: number): void {
  b.use(PATINA, { vary: 0.02, snow: 0.1 }).lathe([[r * 1.4, 0], [r * 0.9, 0.02], [r * 1.1, h * 0.62]], 8);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }).lathe([[r * 1.2, h * 0.6], [r * 1.24, h * 0.76]], 8);
  b.use(CREAM, { vary: 0.02, snow: 0.2 }).lathe([[r * 1.1, h * 0.75], [r * 1.7, h * 0.93], [r * 1.7, h]], 8);
}
/** L'étendard de la caserne : une hampe, sa traverse, une longue bannière. */
export function standard(b: Builder, h: number, wood: string, top: () => void, w = 0.19, long = 0.42): void {
  b.use(wood, { vary: 0.03, snow: 0.2 }).tube([[0, -0.15, 0], [0, h, 0]], [0.019, 0.014], 6);
  b.move(0, h - 0.045, 0.026, () => hanging(b, w, long));
  b.move(0, h, 0, top);
}
/** Un écu que l'on voit aussi de dos. */
const buckler = (b: Builder, r: number): void => {
  roundShield(b, r);
  b.turn(Math.PI, () => b.pitch(Math.PI / 2, () => b.use(WOOD_DARK, { vary: 0.03, snow: 0.2 }).lathe([[r * 0.98, 0], [0, 0.004]], 10)));
};
/** Un mannequin de paille lié sur son pieu, un anneau à la couleur du joueur. */
function strawman(b: Builder, helm: () => void, wood = WOOD_DARK): void {
  pole(b, [0, -0.2, 0], [0, 0.46, 0], 0.02, wood, { around: 5 });
  b.use('#e0b45c', { vary: 0.04 }).move(0, 0.12, 0, () => b.lathe([[0.055, 0], [0.085, 0.05], [0.09, 0.17], [0.055, 0.25], [0, 0.26]], 9, { rough: 0.05 }));
  for (const s of [-1, 1]) {
    b.use('#e0b45c', { vary: 0.04 }).tube([[s * 0.04, 0.32, 0], [s * 0.18, 0.33, 0]], [0.042, 0.034], 6);
    for (let k = 0; k < 3; k++) b.use('#efca7c', { vary: 0.1, sway: 0.02 }).blade([s * 0.17, 0.33, 0], [s, (k - 1) * 0.5, Math.sin(k * 2) * 0.4], 0.08, 0.026, [0, 1, 0.3]);
  }
  b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.19, 0, () => b.lathe([[0.09, 0], [0.099, 0.008], [0.096, 0.05], [0.085, 0.056]], 9));
  b.use('#ecd2a0', { vary: 0.02 }).move(0, 0.45, 0, () => b.ball(0.064, 0.068, 0.062));
  for (const s of [-1, 1]) b.use('#3a2a22', { snow: 0 }).move(s * 0.024, 0.455, 0.059, () => b.ball(0.009, 0.012, 0.005, { detail: 0 }));
  b.use('#a5482f', { snow: 0, vary: 0 }).tube([[-0.022, 0.428, 0.058], [0, 0.42, 0.063], [0.022, 0.428, 0.058]], 0.005, 3);
  b.move(0, 0.47, 0, helm);
}
/** Une porte ronde à hublot, pour les âges d'émail et de céramique. */
const porthole = (b: Builder, r: number, rim: () => void, heart: () => void) => (): void => {
  b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
  plate(b, disc(r * 0.92, 0.14), 0.008);
  rim();
  b.move(0, r * 0.44, 0.008, () => plate(b, disc(r * 0.4, 0, 14), 0.006));
  heart();
  b.move(0, r * 0.52, 0.0155, () => b.face(disc(r * 0.32, 0, 14).map(([x, y]): Vec3 => [x, y, 0])));
};
const lit = (b: Builder, color: string, glow: 1 | 2 | 3 = 2): void => void b.use(color, { glow, snow: 0, vary: 0 });
const brass = (b: Builder, color = '#d9a441'): void => void b.use(color, { glow: 1, vary: 0.02, snow: 0.2 });

/** L'emprise des premiers modèles : le camp, la caserne. */
const CAMP = (a: number): number => 0.71 + 0.028 * Math.sin(a * 2 + 1.4);
const FORT = (a: number): number => 0.885 + 0.02 * Math.sin(a * 3 + 1);
/** La place de la tente, et celle de la cible. */
const [TX, TZ] = [-0.15, -0.19];
const MARK: Vec3 = [0.45, 0, 0.16];

// ============================================================== le camp

// ------------------------------------------------- 2 : le pavillon et le char

/** Un arc à double courbure, debout, corde vers -x. */
function bow(b: Builder, h: number, wood: string): void {
  b.use(wood, { vary: 0.04, snow: 0.2 }).tube([[-0.02, -h / 2, 0], [0.012, -h * 0.43, 0], [0.055, -h * 0.24, 0], [0.034, 0, 0], [0.055, h * 0.24, 0], [0.012, h * 0.43, 0], [-0.02, h / 2, 0]], [0.004, 0.009, 0.011, 0.012, 0.011, 0.009, 0.004], 5);
  b.use(WHITE, { tint: 1, vary: 0 }).tube([[0.036, -0.03, 0], [0.036, 0.03, 0]], 0.0155, 5);
  b.use(ROPE, { vary: 0 }).tube([[-0.02, -h / 2, 0], [-0.02, h / 2, 0]], 0.003, 3);
}
/** Le char léger, l'avant vers +z, le timon posé à terre. */
function chariot(b: Builder): void {
  const r = 0.125;
  b.move(0, r, 0, () => {
    b.use(WOOD_DARK, { snow: 0.2 }).tube([[-0.17, 0, 0], [0.17, 0, 0]], 0.013, 5);
    for (const s of [-1, 1]) b.move(s * 0.155, 0, 0, () => wheel(b, r, 8, () => brass(b, BRONZE), () => b.use(PATINA, { vary: 0.03, snow: 0.2 })));
    b.pitch(0.12, () => {
      b.use(WOOD, { vary: 0.04 }).move(0, 0.008, 0.01, () => b.box(0.22, 0.018, 0.17, { bevel: 0.004 }));
      // La caisse d'osier, ouverte derrière.
      const body: Spot = (u, v) => { const a = (u - 0.5) * 3.7; const h = 0.19 - 0.07 * Math.abs(u * 2 - 1) ** 3; return [Math.sin(a) * 0.12 * (1 + v * 0.1), 0.024 + v * h, 0.02 + Math.cos(a) * 0.095 * (1 + v * 0.14)]; };
      shell(b, body, 10, 3, 0.01, (i, j) => (j === 1 && i % 2 ? cream(b, 0) : team(b, 0)), () => b.use('#c69753', { vary: 0.05 }), () => brass(b, '#e0a24c'));
      brass(b, '#e0a24c');
      b.tube(Array.from({ length: 11 }, (_, k) => body(k / 10, 1)), 0.009, 5);
      b.move(0, 0.115, 0.122, () => b.pitch(-0.12, () => b.size(0.55, 0.55, 0.55, () => bronzeShield(b, 0.085, 9))));
      // Un carquois au flanc.
      b.move(-0.13, 0.05, 0.03, () => b.roll(0.18, () => { b.use('#a97848', { vary: 0.03 }).lathe([[0, 0], [0.024, 0], [0.034, 0.13], [0.022, 0.13]], 7); b.move(0, 0.1, 0, () => sheafOf(b, 4, 0.018, 0.12, () => cream(b))); }));
    });
    b.use(PATINA, { vary: 0.03, snow: 0.3 }).tube([[0, 0.005, 0.02], [0, -0.03, 0.15], [0, -0.085, 0.27], [0, -0.06, 0.36]], [0.016, 0.015, 0.013, 0.012], 6);
    b.use(WOOD_DARK, { snow: 0.3 }).tube([[-0.12, -0.075, 0.345], [-0.06, -0.035, 0.35], [0, -0.05, 0.35], [0.06, -0.035, 0.35], [0.12, -0.075, 0.345]], [0.007, 0.012, 0.013, 0.012, 0.007], 5);
  });
}
const LINEN = ['#f3e2bd', '#e7c88f'] as const;
const tent2 = canvas(0.5, 0.33, 1.16, 12);
const camp2: Scheme = {
  base(b) {
    ground(b, CAMP, 7);
    b.move(TX, 0, TZ, () => {
      b.use('#9b9184', { vary: 0.02, snow: 0.6 });
      loft(b, round(0.42, 20), [[0.02, -0.3], [0.02, 0.035], [0, 0.05]]);
      blocks(b, arc(0.44, -0.03, 0.44, 0.045), 1, 0.115, (_, k) => b.use(k % 3 ? '#b9b0a2' : '#c6beb0', { vary: 0.08, snow: 0.6 }), { depth: 0.014, closed: true });
    });
  },
  walls(b) {
    b.move(TX, 0, TZ, () => {
      cloth(b, arc(0.375, 0.05, 0.4, 0.38, 0.06, 0.94), 18, 1, (i) => b.use(LINEN[(i >> 1) % 2], { vary: 0.02, snow: 0.1 }));
      motif(b, ring(0, 0, 0.392), 0.065, 0.12, 22, 0.075, 0.925);
      for (let k = 0; k < 12; k++) { const u = k ? k / 12 : 0; if (k) around(b, u, 0.415, 0, () => { pole(b, [0, -0.05, 0], [0, 0.36, 0.02], 0.0145, PATINA, { around: 5, tip: 'none', bend: 0.2 }); }); }
      // L'entrée : le noir du dedans, deux pans relevés, deux planches croisées à têtes de cheval.
      b.move(0, 0, 0.37, () => {
        b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.05, 0, () => b.slab([[-0.15, 0], [0.15, 0], [0.15, 0.32], [-0.15, 0.32]], 0.02));
        for (const s of [-1, 1]) {
          cloth(b, (u, v) => { const q = s > 0 ? u : 1 - u; return [s * lerp(0.155, 0.02 + 0.11 * (1 - v) ** 0.7, 1 - q), 0.055 + v * 0.3, 0.03 + Math.sin(q * 5) * 0.012]; }, 3, 3, () => b.use(LINEN[0], { vary: 0.02, snow: 0.1 }));
          pole(b, [s * 0.17, -0.1, 0.035], [s * 0.165, 0.38, 0.05], 0.019, PATINA, { around: 6, tip: 'none', bend: 0.1 });
        }
      });
    });
  },
  roof(b) {
    b.move(TX, 0, TZ, () => {
      stretch(b, tent2, 12, 5, (i, j) => (j === 4 ? team(b, 0) : b.use(LINEN[i % 2], { vary: 0.02, snow: 0.6 })));
      frieze(b, tent2, 0.22, 0.8, 12, 0.012, 0.13);
      teeth(b, tent2, 24, 0.075, striped(b, 0.004));
      b.use('#a9773a', { vary: 0.03 });
      b.tube(Array.from({ length: 25 }, (_, k) => over(tent2, k / 24, 0.8, 0.014)), 0.009, 4);
      for (let k = 0; k < 12; k++) b.use('#b98a4d', { vary: 0.03, snow: 0.4 }).tube([0, 0.33].map((v) => over(tent2, k / 12, v, 0.004)), 0.007, 4);
      // Les perches se croisent encore au sommet, peintes et ferrées de bronze.
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * TAU + 0.3;
        const tip: Vec3 = [-Math.sin(a) * 0.095, 1.29 + (k % 2) * 0.035, -Math.cos(a) * 0.095];
        pole(b, [Math.sin(a) * 0.045, 1.05, Math.cos(a) * 0.045], tip, 0.014, k % 2 ? PATINA : WOOD_DARK, { around: 5, tip: 'none', bend: 0 });
        brass(b, '#e0a24c');
        b.move(...tip, () => b.ball(0.02, 0.022, 0.02, { detail: 0 }));
      }
      b.use(ROPE).move(0, 1.13, 0, () => b.lathe([[0.034, -0.02], [0.05, 0], [0.05, 0.02], [0.036, 0.04]], 9));
      pennon(b, [0, 1.1, 0], 0.56, 0.013, 0.34);
      // Le fronton de l'entrée.
      for (const s of [-1, 1]) {
        const [p, q]: Vec3[] = [[s * 0.215, 0.33, 0.5], [-s * 0.065, 0.62, 0.42]];
        b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([p, q], 0.021, 5);
        b.move(q[0], q[1] - 0.01, q[2], () => b.turn(s > 0 ? Math.PI : 0, () => b.roll(0.25, () => prow(b, 0.62))));
      }
      b.move(0, 0.5, 0.475, () => b.pitch(-0.35, () => bronzeShield(b, 0.075, 11)));
    });
  },
  trade(b) {
    b.move(...MARK, () => b.turn(-0.16, () => {
      for (const s of [-1, 1]) pole(b, [s * 0.19, -0.15, 0.07], [s * 0.035, 0.58, -0.05], 0.017, PATINA, { around: 6 });
      pole(b, [0, -0.15, -0.2], [0, 0.56, -0.055], 0.016, PATINA, { around: 5 });
      b.move(0, 0.31, 0.05, () => b.pitch(-0.2, () => { bullseye(b, 0.2, { rim: () => brass(b, BRONZE), heart: () => brass(b, '#f0bd68') }); shafts(b, [[0.03, 0.02], [-0.1, 0.05], [0.09, -0.08]]); }));
    }));
    b.move(-0.45, 0.015, 0.33, () => b.turn(0.95, () => chariot(b)));
    // Une petite cible de bronze pendue, pour les adroits.
    b.move(0.42, 0, -0.3, () => b.turn(0.3, () => {
      for (const s of [-1, 1]) pole(b, [s * 0.13, -0.2, 0], [s * 0.12, 0.42, 0], 0.014, WOOD_DARK, { around: 5 });
      pole(b, [-0.17, 0.39, 0], [0.17, 0.39, 0], 0.012, PATINA, { around: 5, both: true });
      b.use(ROPE).tube([[-0.05, 0.39, 0], [0, 0.31, 0.005], [0.05, 0.39, 0]], 0.004, 3);
      b.move(0, 0.225, 0.01, () => bronzeShield(b, 0.092, 11));
    }));
  },
  decor(b) {
    // Le râtelier aux arcs, une jarre de flèches, le feu des veilleurs.
    b.move(0.155, 0, 0.09, () => b.turn(0.1, () => {
      b.use('#c8703f', { vary: 0.03, snow: 0.3 }).lathe([[0.045, 0], [0.062, 0.05], [0.058, 0.12], [0.045, 0.15], [0.055, 0.165], [0.042, 0.165], [0.038, 0.14]], 10);
      b.use(CREAM, { vary: 0 }).move(0, 0.07, 0, () => b.lathe([[0.061, 0], [0.0645, 0.003], [0.063, 0.02], [0.059, 0.023]], 10));
      b.move(0, 0.1, 0, () => sheafOf(b, 6, 0.03, 0.2, (k) => (k % 2 ? cream(b) : team(b))));
    }));
    firepit(b, 0.17, 0.52, 0.08);
    b.move(-0.6, 0, -0.06, () => b.turn(-1.1, () => {
      for (const s of [-1, 1]) pole(b, [s * 0.12, -0.2, 0], [s * 0.12, 0.3, 0], 0.013, WOOD_DARK, { around: 5 });
      for (const y of [0.1, 0.27]) pole(b, [-0.15, y, 0.01], [0.15, y, 0.01], 0.01, WOOD, { around: 5, both: true });
      for (const x of [-0.07, 0.03]) b.move(x, 0.2, 0.035, () => bow(b, 0.32, x < 0 ? '#8d4f2c' : WOOD_PALE));
    }));
  },
};

// ------------------------------------------- 3 : la loge et ses faucons

/** Un faucon tourné vers +z, chaperonné à la couleur du joueur ; \`open\` : les ailes grandes ouvertes. */
function falcon(b: Builder, s = 1, open = false): void {
  b.size(s, s, s, () => {
    const [back, dark] = ['#a8693a', '#7a4826'];
    b.use('#e6c08c', { vary: 0.02, snow: 0.3 }).move(0, 0.06, 0, () => b.pitch(-0.45, () => b.ball(0.036, 0.062, 0.034)));
    for (let k = 0; k < 3; k++) b.use(dark, { vary: 0.05 }).slab([[-0.018 + k * 0.003, 0.05 + k * 0.021], [0, 0.04 + k * 0.021], [0.018 - k * 0.003, 0.05 + k * 0.021], [0, 0.047 + k * 0.021]].map(([x, y]): Flat => [x, y]), 0.08 - k * 0.008);
    for (const q of [-1, 0, 1]) b.use(q ? back : dark, { vary: 0.05, snow: 0.4 }).blade([q * 0.008, 0.035, -0.036], [q * 0.18, -0.75, -0.7], 0.12, 0.05, [0, 0.7, -0.7]);
    if (open) for (const q of [-1, 1]) for (let k = 0; k < 6; k++) {
      const a = 1.05 - k * 0.27;
      b.use(k % 2 ? back : dark, { vary: 0.05, snow: 0.4 }).blade([q * (0.02 + k * 0.004), 0.085 - k * 0.006, -0.012], [q * Math.cos(a), Math.sin(a) * 0.75 + 0.1, -0.22], 0.2 - k * 0.018, 0.062, [0, 0.35, 1]);
    }
    else for (const q of [-1, 1]) {
      b.use(back, { vary: 0.04, snow: 0.4 }).move(q * 0.027, 0.066, -0.016, () => b.pitch(-0.5, () => b.ball(0.019, 0.055, 0.031)));
      b.use(dark, { vary: 0.05, snow: 0.4 }).blade([q * 0.026, 0.06, -0.034], [-q * 0.22, -0.8, -0.72], 0.105, 0.036, [q * 0.5, 0.6, -0.6]);
    }
    b.use('#e6c08c', { vary: 0.02 }).move(0, 0.118, 0.022, () => b.ball(0.026, 0.025, 0.027));
    b.use(WHITE, { tint: 1, vary: 0.01 }).move(0, 0.127, 0.017, () => b.ball(0.028, 0.022, 0.029));
    b.use('#eeb03c', { snow: 0 }).tube([[0, 0.12, 0.042], [0, 0.115, 0.06], [0, 0.098, 0.062]], [0.012, 0.009, 0.002], 5);
    for (const q of [-1, 1]) b.use(CREAM, { vary: 0 }).blade([q * 0.004, 0.145, 0.008], [q * 0.3, 1, -0.7], 0.04, 0.014, [0, 0.6, 1]);
  });
}
const cone3 = crown({ rx: 0.49, low: 0.6, high: 1.66, belly: -0.085 });
const camp3: Scheme = {
  base(b) {
    ground(b, CAMP, 6, '#b59a70');
    b.move(TX, 0, TZ, () => {
      b.use('#a2967f', { vary: 0.02, snow: 0.3 }).lathe([[0.37, -0.3], [0.37, 0.05], [0.345, 0.07]], 16);
      slabs(b, [[0.03, 0.52, 0.08], [-0.08, 0.63, 0.07], [0.12, 0.66, 0.065]], ASHLAR, 0.02);
    });
    // La butte de tir : un talus d'herbe derrière la cible.
    b.move(MARK[0] + 0.03, 0, MARK[2] - 0.13, () => {
      b.use('#8eac4a', { vary: 0.02, snow: 0.9 }).lathe([[0.24, -0.02], [0.215, 0.07], [0.15, 0.2], [0.07, 0.275], [0, 0.29]], 13, { rough: 0.05, smooth: false });
      for (let k = 0; k < 7; k++) tuft(b, [Math.sin(k * 0.95 + 2.2) * 0.17, 0.12 + (k % 3) * 0.03, Math.cos(k * 0.95 + 2.2) * 0.17], 0.9);
    });
  },
  walls(b) {
    b.move(TX, 0, TZ, () => {
      b.use('#a2967f', { vary: 0.02, snow: 0.3 }).lathe([[0.345, 0.06], [0.33, 0.33]], 16);
      blocks(b, drum((y) => 0.348 - y * 0.05, 0.07, 0.32), 3, 0.13, (row, k) => b.use(ASHLAR[(k * 2 + row) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.012, closed: true, share: 0.8 });
      // L'étage de bois, percé de trous d'envol.
      const [r, y0, y1] = [0.375, 0.35, 0.66];
      b.use(PLASTER, { vary: 0.02, snow: 0.2 }).lathe([[0.33, y0 - 0.02], [r, y0], [r, y1]], 16);
      b.use(OAK, { vary: 0.06, snow: 0.2 });
      for (const y of [y0 - 0.005, y1 - 0.05]) b.move(0, y, 0, () => b.lathe([[r, 0], [r + 0.016, 0.004], [r + 0.016, 0.03], [r, 0.034]], 16));
      for (let k = 0; k < 16; k++) around(b, (k + 0.5) / 16, r * 0.985, 0, () => timber(b, 0, y0, 0, y1, 0.026, 0.018));
      for (let k = 0; k < 16; k += 1) if (k % 4 === 2) for (const s of [-1, 1]) around(b, k / 16, r * 0.982, 0, () => timber(b, s * 0.06, y0 + 0.03, -s * 0.06, y1 - 0.05, 0.02, 0.012 + s * 0.001));
      for (const [u, on] of [[0.875, 1], [0.125, 0], [0.375, 1], [0.625, 0], [0.75, 0]]) if (u !== 0.75) around(b, u, r * 0.984, y0 + 0.075, () => sash(b, 0.068, 0.13, { frame: OAK, round: true, lit: !!on, bars: [1, 0], edge: 0.014 }));
      b.move(0, 0.06, 0.345, () => roundDoor(b, 0.125, { frame: ASHLAR[2], sill: '#b6a98f', metal: '#4a4542' }));
    });
  },
  roof(b) {
    b.move(TX, 0, TZ, () => {
      tiles(b, cone3, { rows: 9, wide: 0.088, tip: 0.56, under: '#7d3d22', closed: true, paint: ringed(b, TILE, [3, 4, 5, 6], [2, 7]) });
      b.use('#d9a441', { glow: 1, snow: 0.3 }).move(0, 1.6, 0, () => b.lathe([[0.036, -0.03], [0.016, 0.03], [0.032, 0.055], [0.012, 0.085], [0, 0.1]], 8));
      pennon(b, [0, 1.66, 0], 0.4, 0.012, 0.34);
      // La lucarne de la fauconnerie, son perchoir et son guetteur.
      b.move(0, 0.8, 0.235, () => {
        b.use(PLASTER, { vary: 0.02, snow: 0.2 }).move(0, 0, -0.17, () => plate(b, [[-0.1, 0], [0.1, 0], [0.1, 0.18], [0, 0.29], [-0.1, 0.18]], 0.2));
        b.use(OAK, { vary: 0.05 });
        for (const s of [-1, 1]) b.move(0, 0, 0.03, () => { timber(b, s * 0.09, 0, s * 0.09, 0.19, 0.02, 0.012); timber(b, s * 0.1, 0.185, 0, 0.285, 0.02, 0.014); });
        b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.03, 0.033, () => b.face(arch(0.12, 0.17).map(([x, y]): Vec3 => [x, y, 0])));
        pole(b, [0, 0.025, 0.0], [0, 0.02, 0.15], 0.011, OAK, { around: 5 });
        pole(b, [-0.06, 0.03, 0.13], [0.06, 0.03, 0.13], 0.01, OAK, { around: 5, both: true });
        b.move(0, 0.03, 0.13, () => falcon(b, 1.15, true));
        b.turn(Math.PI / 2, () => { for (const s of slopes(0.29, 0.27, 0.155, 0.31)) b.move(0.045, 0, 0, () => tiles(b, s, { rows: 3, wide: 0.07, tip: 0.3, thick: 0.014, paint: () => b.use(TILE[Math.floor(b.random() * 3)], { vary: 0.07, snow: 1 }) })); });
      });
      // L'auvent en pointe, tendu au-dessus de l'entrée.
      const [back, tip] = [0.36, 0.7];
      for (const s of [-1, 1]) {
        const [a, c, d, e]: Vec3[] = [[s * 0.21, 0.36, back - 0.05], [s * 0.2, 0.36, tip - 0.09], [0, 0.6, tip], [0, 0.6, back]];
        cloth(b, s > 0 ? pan(c, a, e, d, 0.02) : pan(a, c, d, e, 0.02), 5, 3, (i) => striped(b)(s > 0 ? i : 4 - i));
        pole(b, [s * 0.215, -0.15, tip - 0.075], [s * 0.2, 0.385, tip - 0.09], 0.013, OAK, { around: 5 });
      }
      pole(b, [0, 0.585, back - 0.06], [0, 0.6, tip + 0.05], 0.015, OAK, { around: 5 });
      for (const s of [-1, 1]) pole(b, [s * 0.2, 0.37, tip - 0.09], [-s * 0.03, 0.645, tip + 0.01], 0.012, OAK, { around: 5 });
    });
  },
  trade(b) {
    b.move(...MARK, () => b.turn(-0.16, () => {
      for (const s of [-1, 1]) pole(b, [s * 0.18, -0.15, 0.09], [s * 0.05, 0.56, -0.03], 0.018, OAK, { around: 6 });
      b.move(0, 0.31, 0.055, () => b.pitch(-0.2, () => { bullseye(b, 0.205, { rim: () => b.use('#dcae56', { vary: 0.03, snow: 0.3 }), heart: () => brass(b) }); shafts(b, [[0.02, -0.015], [-0.09, -0.06], [0.08, 0.07], [-0.03, 0.12]]); }));
    }));
    // Le perchoir du dressage.
    b.move(-0.47, 0, 0.3, () => b.turn(0.25, () => {
      pole(b, [0, -0.2, 0], [0, 0.36, 0], 0.017, OAK, { around: 6 });
      pole(b, [-0.13, 0.365, 0], [0.13, 0.365, 0], 0.014, OAK, { around: 6, both: true });
      b.use(WHITE, { tint: 1, vary: 0.02 }).tube([[-0.1, 0.365, 0], [0.1, 0.365, 0]], 0.019, 6);
      cloth(b, (u, v) => [(u - 0.5) * 0.19, 0.24 + v * 0.125 + Math.abs(((u * 4) % 1) - 0.5) * 0.05 * (1 - v), 0.017], 4, 1, (i) => (i % 2 ? cream(b) : team(b)));
      for (const [x, a] of [[-0.065, 0.4], [0.065, -0.3]]) b.move(x, 0.38, 0, () => b.turn(a, () => falcon(b, 1.15)));
    }));
  },
  decor(b) {
    // Les grands arcs d'if au râtelier, un tonneau de flèches, un lierre.
    b.move(0.1, 0, 0.23, () => { b.size(0.62, 0.72, 0.62, () => barrel(b, 0.95)); b.move(0, 0.13, 0, () => sheafOf(b, 7, 0.04, 0.2, (k) => (k % 2 ? cream(b) : team(b)))); });
    b.move(-0.6, 0, 0.0, () => b.turn(-1.2, () => {
      for (const s of [-1, 1]) pole(b, [s * 0.12, -0.2, 0], [s * 0.12, 0.34, -0.03], 0.014, OAK, { around: 5 });
      for (const y of [0.09, 0.3]) pole(b, [-0.15, y, 0.005], [0.15, y, 0.005], 0.011, OAK, { around: 5, both: true });
      for (let k = 0; k < 3; k++) b.move(-0.07 + k * 0.07, 0.23, 0.035, () => b.pitch(-0.1, () => bow(b, 0.42, ['#c08a4c', '#8d4f2c', '#d2a066'][k])));
    }));
    for (let k = 0; k < 30; k++) { const y = 0.05 + b.random() ** 1.3 * 0.55; const a = 2.0 + b.random() * 0.75 * (1.1 - y); const r = 0.39; b.use(k % 3 ? '#6e9f48' : '#93bb58', { vary: 0.12, snow: 0.7, sway: 0.01 }).leaf([TX + Math.sin(a) * r, y, TZ + Math.cos(a) * r], [Math.sin(a), 0.15, Math.cos(a)], 0.075, 0.9 + b.random() * 0.2, 0.01, 0.55); }
    shrub(b, 0.24, 0.05, -0.38, 0.08, 12);
    blooms(b, 5, (k) => [0.21 + k * 0.022, 0.1 + (k % 2) * 0.015, -0.34 - (k % 2) * 0.03], 0.014, ['#ffffff', '#ff8fb0']);
    sheaf(b, 0.28, 0.02, 0.5, 0.7, 0.5, true);
  },
};

// --------------------------------------- 4 : le stand de tir et son ballon

/** Une surface tournée, un ton par fuseau. */
function gores(b: Builder, line: readonly Flat[], n: number, paint: (i: number, j: number) => void): void {
  for (let i = 0; i < n; i++) for (let j = 1; j < line.length; j++) {
    const at = (k: number, [r, y]: Flat): Vec3 => [Math.sin((k / n) * TAU) * r, y, Math.cos((k / n) * TAU) * r];
    const quad = [at(i, line[j - 1]), at(i + 1, line[j - 1]), at(i + 1, line[j]), at(i, line[j])];
    if (line[j - 1][0] < 1e-4) quad.splice(0, 1);
    else if (line[j][0] < 1e-4) quad.splice(2, 1);
    paint(i, j - 1);
    b.face(quad);
  }
}
/** Le ballon captif, sa nacelle en y = 0. */
function balloon(b: Builder): void {
  const line: Flat[] = [[0.045, 0.3], [0.09, 0.345], [0.19, 0.46], [0.27, 0.6], [0.305, 0.74], [0.29, 0.88], [0.22, 1.0], [0.12, 1.07], [0, 1.095]];
  gores(b, line, 16, (i, j) => (j === 3 ? b.use(i % 2 ? '#d9a441' : CREAM, { vary: 0.02, snow: 0.5 }) : (i >> 1) % 2 ? cream(b, 0) : team(b, 0)));
  brass(b);
  b.move(0, 0.292, 0, () => b.lathe([[0.042, 0], [0.056, 0.006], [0.05, 0.02], [0.04, 0.02]], 12));
  b.move(0, 1.085, 0, () => b.lathe([[0.03, 0], [0.012, 0.02], [0.016, 0.035], [0, 0.05]], 8));
  // Le filet, les suspentes, la nacelle d'osier et ses sacs de lest.
  b.use(ROPE, { vary: 0, snow: 0.2 });
  for (let k = 0; k < 8; k++) around(b, k / 8, 0, 0, () => b.tube([[0, 0.665, 0.296], [0, 0.56, 0.262], [0, 0.42, 0.175], [0, 0.13, 0.078]], 0.005, 3));
  b.use('#c69753', { vary: 0.04, snow: 0.2 }).lathe([[0, 0], [0.072, 0], [0.086, 0.12], [0.074, 0.12], [0.066, 0.03]], 12, { smooth: false });
  b.use('#96693a', { vary: 0 }).move(0, 0.115, 0, () => b.lathe([[0.08, 0], [0.094, 0.006], [0.094, 0.018], [0.076, 0.022]], 12));
  b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.05, 0, () => b.lathe([[0.078, 0], [0.083, 0.004], [0.086, 0.03], [0.081, 0.034]], 12));
  for (let k = 0; k < 5; k++) around(b, (k + 0.5) / 5, 0.095, 0.045, () => { b.use('#d8c39a', { vary: 0.06 }); b.ball(0.02, 0.028, 0.02, { detail: 0 }); });
}
/** Une longue-vue de laiton sur son trépied, tournée vers +z. */
function spyglass(b: Builder): void {
  for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5; b.use(OAK, { vary: 0.04, snow: 0.3 }).tube([[Math.sin(a) * 0.12, 0, Math.cos(a) * 0.12], [0, 0.27, 0]], 0.012, 5); }
  brass(b);
  b.move(0, 0.24, 0, () => b.lathe([[0.02, 0], [0.026, 0.02], [0.014, 0.05]], 8));
  b.move(0, 0.31, 0, () => b.pitch(Math.PI / 2 - 0.42, () => {
    brass(b);
    b.lathe([[0, -0.15], [0.024, -0.15], [0.024, -0.13], [0.017, -0.125], [0.017, -0.05]], 10);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.026, -0.05], [0.026, 0.06]], 10);
    brass(b);
    b.lathe([[0.029, 0.05], [0.036, 0.065], [0.036, 0.2], [0.046, 0.215], [0.046, 0.24], [0.036, 0.24]], 12);
    b.lathe([[0.017, -0.055], [0.03, -0.055], [0.03, -0.04]], 10);
    lit(b, '#bfe6f2', 1);
    b.lathe([[0.038, 0.225], [0, 0.236]], 10);
  }));
}
const bell4: Spot = (u, v) => {
  const w = Math.max(0, 1 - v);
  const r = 0.53 * (0.24 + 0.76 * w ** 1.45);
  return [Math.sin(u * TAU) * r, lerp(0.53, 0.98, clamp(v, -1, 1.2)), Math.cos(u * TAU) * r];
};
const camp4: Scheme = {
  base(b) {
    ground(b, CAMP, 4, '#b9a68c');
    b.move(TX, 0, TZ, () => {
      b.use(DRESSED, { vary: 0.02, snow: 0.6 });
      b.lathe([[0.45, -0.3], [0.45, 0.05], [0.435, 0.065], [0.42, 0.065], [0.42, 0.085], [0, 0.09]], 24);
      for (let k = 0; k < 2; k++) b.move(0, -0.2, 0.42 + k * 0.045, () => loft(b, oblong(0.32 + k * 0.08, 0.14, 0.02), [[0, 0], [0, 0.262 - k * 0.026], [-0.008, 0.268 - k * 0.026]]));
    });
    slabs(b, [[TX + 0.02, 0.43, 0.075], [TX - 0.02, 0.55, 0.07]], ['#d8cab0', '#cbbca2'], 0.02);
  },
  walls(b) {
    b.move(TX, 0, TZ, () => {
      const [r, n] = [0.385, 12];
      b.use(BRICK, { vary: 0.012, snow: 0.2 }).lathe([[r, 0.08], [r, 0.27]], 24);
      blocks(b, arc(r, 0.1, r, 0.25), 5, 0.066, () => b.use(KILN[Math.floor(b.random() * 4)], { vary: 0.06, snow: 0.2 }), { depth: 0.004, closed: true, share: 0.3, gap: 0.02 });
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[r, 0.255], [r + 0.02, 0.265], [r + 0.02, 0.285], [r - 0.01, 0.29]], 24);
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[r - 0.01, 0.49], [r + 0.02, 0.5], [r + 0.03, 0.535]], 24);
      // Douze travées : verre, verre éclairé, colonnettes de fonte.
      for (let k = 0; k < n; k++) {
        const wide = 2 * (r - 0.012) * Math.sin(Math.PI / n);
        around(b, k / n, (r - 0.012) * Math.cos(Math.PI / n), 0.288, () => {
          if (k === 0) return;
          const on = k % 5 === 1;
          lit(b, on ? LAMP : GLASS, on ? 2 : 1);
          b.face(box(wide, 0.21).map(([x, y]): Vec3 => [x, y, 0]));
          b.use(DRESSED, { vary: 0, snow: 0.1 });
          b.face(box(wide, 0.012, 0, 0.14).map(([x, y]): Vec3 => [x, y, 0.004])).face(box(0.012, 0.21).map(([x, y]): Vec3 => [x, y, 0.005]));
        });
        around(b, (k + 0.5) / n, r + 0.012, 0.075, () => { b.use(IRON, { vary: 0.02, snow: 0.2 }).lathe([[0.02, 0], [0.013, 0.03], [0.011, 0.38], [0.022, 0.42], [0.022, 0.45]], 7); });
      }
      // L'entrée, en pierre.
      b.use(DRESSED, { vary: 0.02, snow: 0.3 }).move(0, 0.08, r - 0.05, () => plate(b, box(0.32, 0.42), 0.055));
      b.move(0, 0.085, r + 0.005, () => roundDoor(b, 0.125, { frame: IRON, sill: DRESSED, metal: '#d9a441' }));
    });
  },
  roof(b) {
    b.move(TX, 0, TZ, () => {
      tiles(b, bell4, { rows: 7, wide: 0.076, tip: 0.56, thick: 0.013, closed: true, under: '#35424f', paint: ringed(b, SLATE, [2, 3, 4], [1, 5]) });
      teeth(b, bell4, 32, 0.07, striped(b));
      // La lanterne, sa pointe de cuivre, le fanion.
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[0.135, 0.955], [0.15, 0.965], [0.15, 0.985], [0.115, 0.99]], 14);
      lit(b, LAMP);
      b.lathe([[0.1, 0.98], [0.1, 1.09]], 10, { smooth: false });
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (let k = 0; k < 10; k++) around(b, k / 10, 0.103, 0.98, () => b.tube([[0, 0, 0], [0, 0.115, 0]], 0.008, 4));
      b.use(COPPER, { vary: 0.03, snow: 0.8 }).lathe([[0.1, 1.085], [0.15, 1.09], [0.152, 1.105], [0.1, 1.15], [0.05, 1.23], [0.026, 1.33], [0.036, 1.35], [0.012, 1.4], [0, 1.41]], 12);
      pennon(b, [0, 1.38, 0], 0.4, 0.011, 0.34);
    });
    b.move(TX, 0, TZ + 0.385, () => {
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (const s of [-1, 1]) b.tube([[s * 0.175, 0.3, 0.03], [s * 0.178, 0.33, 0.1], [s * 0.18, 0.405, 0.2]], 0.009, 4);
      awning(b, 0.36, [0.5, 0.05], [0.41, 0.23], 5, 1.05, 0.008);
    });
  },
  trade(b) {
    b.move(...MARK, () => b.turn(-0.16, () => {
      // Une cible de tôle émaillée sur son pied de fonte, sa cloche au-dessus.
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (const s of [-1, 1]) b.tube([[s * 0.17, 0.0, 0.1], [s * 0.13, 0.05, 0.03], [s * 0.16, 0.2, -0.01], [s * 0.2, 0.33, 0]], [0.014, 0.012, 0.012, 0.012], 5);
      b.tube([[-0.14, 0.06, 0.02], [0.14, 0.06, 0.02]], 0.01, 4);
      for (const s of [-1, 1]) b.tube([[s * 0.13, 0.05, 0.03], [s * 0.12, 0.02, -0.12]], 0.011, 4);
      b.move(0, 0.335, 0.03, () => b.pitch(-0.2, () => {
        bullseye(b, 0.2, { rim: () => b.use(IRON, { vary: 0.01, snow: 0.3 }), heart: () => brass(b), thick: 0.02, pale: '#fff4dd' });
        b.move(0, 0.235, 0.0, () => { b.use(IRON, { snow: 0.3 }).tube([[0, -0.02, 0], [0, 0.05, 0]], 0.009, 4); brass(b); b.move(0, 0.035, 0.028, () => b.lathe([[0.036, 0], [0.03, 0.014], [0.02, 0.034], [0, 0.04]], 10)); });
      }));
    }));
    // Les canards de tôle filent sur leur rail.
    b.move(0.34, 0, 0.47, () => b.turn(0.55, () => {
      b.use(BRICK, { vary: 0.02, snow: 0.3 }).move(0, -0.1, 0, () => b.box(0.36, 0.16, 0.06, { bevel: 0.006 }));
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).move(0, 0.058, 0, () => b.box(0.38, 0.018, 0.075, { bevel: 0.004 }));
      for (let k = 0; k < 4; k++) b.move(-0.13 + k * 0.088, 0.078, 0, () => {
        b.use(k === 1 ? WHITE : '#f3c24a', { tint: k === 1 ? 1 : 0, vary: 0.02, snow: 0.3 }).slab([[-0.036, 0.018], [-0.012, 0], [0.018, 0], [0.034, 0.018], [0.03, 0.036], [-0.02, 0.036], [-0.046, 0.04]], 0.014);
        b.move(0.024, 0.052, 0, () => { b.slab([[0.017, 0], [0.012, 0.012], [0, 0.017], [-0.012, 0.012], [-0.017, 0], [-0.012, -0.02], [0.012, -0.02]], 0.015); b.use('#e2793a', { snow: 0 }).slab([[0.014, -0.006], [0.034, -0.002], [0.014, 0.007]], 0.01); });
      });
    }));
    // Le ballon, son câble, son treuil.
    b.move(0.33, 0, -0.33, () => {
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[0.17, -0.2], [0.17, 0.04], [0.155, 0.055], [0, 0.056]], 18);
      for (const s of [-1, 1]) b.move(s * 0.085, 0.05, 0, () => { b.use(IRON, { vary: 0.02, snow: 0.3 }).slab([[-0.02, 0], [0.02, 0], [0.012, 0.13], [-0.012, 0.13]], 0.09); });
      b.move(0, 0.13, 0, () => { b.roll(Math.PI / 2, () => { b.use(ROPE, { vary: 0.03 }).lathe([[0.045, -0.065], [0.045, 0.065]], 10); b.use(COPPER, { vary: 0.02, snow: 0.3 }); for (const s of [-1, 1]) b.move(0, s * 0.065, 0, () => b.lathe([[0, -0.006], [0.068, -0.006], [0.068, 0.006], [0, 0.006]], 12)); }); b.move(0.12, 0, 0, () => wheel(b, 0.075, 5, () => b.use(WHITE, { tint: 1, vary: 0 }), () => b.use(IRON, { vary: 0 }), 0.008)); });
      b.use(ROPE, { vary: 0 }).tube([[0, 0.17, 0], [0.012, 0.7, 0], [0.0, 1.27, 0]], 0.0065, 4);
      b.move(0, 1.26, 0, () => balloon(b));
    });
  },
  decor(b) {
    b.move(-0.42, 0.015, 0.36, () => {
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[0.155, -0.2], [0.155, 0.02], [0.145, 0.032], [0, 0.033]], 18);
      b.move(0, 0.03, 0, () => b.turn(0.55, () => spyglass(b)));
    });
    gaslight(b, 0.14, 0.33, 0.3);
    for (const [x, z, r] of [[-0.56, 0.12, 0.06], [0.27, -0.08, 0.05], [-0.36, 0.2, 0.05]]) shrub(b, x, 0.05, z, r, 9);
    blooms(b, 6, (k) => [-0.57 + (k % 3) * 0.03, 0.09 + (k % 2) * 0.015, 0.1 + (k >> 1) * 0.025], 0.014, ['#ff9ab5', '#ffffff', '#ffc7d6']);
  },
};

// ------------------------------------------------ 5 : la caravane argentée

const SILVER = '#bac7ca';
/** La caravane ronde, sa porte vers +z. */
function caravan(b: Builder): void {
  const [w, d] = [0.64, 0.27];
  const plan = oblong(w, d, 0.13, 5);
  const metal = (): void => void b.use(SILVER, { glow: 1, vary: 0.015, snow: 0.6 });
  b.use('#8b979b', { vary: 0.02, snow: 0 });
  loft(b, plan, [[-0.05, 0.05], [-0.02, 0.075]], false);
  metal();
  loft(b, plan, [[-0.02, 0.07], [0, 0.1], [0.004, 0.15]], false);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 });
  loft(b, plan, [[0.004, 0.15], [0.006, 0.2]], false);
  metal();
  loft(b, plan, [[0.006, 0.2], [0.002, 0.29], [-0.012, 0.345], [-0.038, 0.385], [-0.07, 0.408]]);
  // Les joints des tôles.
  b.use('#aab4b6', { glow: 1, vary: 0, snow: 0.3 });
  for (const x of [-0.17, 0.03, 0.19]) b.tube(([[0.137, 0.1], [0.143, 0.29], [0.127, 0.345], [0.1, 0.386], [0.066, 0.41], [-0.066, 0.41], [-0.1, 0.386], [-0.127, 0.345], [-0.143, 0.29], [-0.137, 0.1]] as const).map(([z, y]): Vec3 => [x, y, z]), 0.005, 3);
  // Les hublots, devant, derrière, aux bouts.
  const eye = (x: number, side: number, on: boolean, r = 0.055): void => void b.turn(side ? Math.PI : 0, () => b.move(side ? -x : x, 0.2, d / 2 + 0.004, () => {
    b.use(SHELLAC, { vary: 0, snow: 0.2 });
    plate(b, oblong(r * 2.5, r * 1.9, 0.036, 3).map(([p, q]): Flat => [p, r - q + 0.01]), 0.01);
    lit(b, on ? LAMP : SEA, on ? 2 : 1);
    b.face(oblong(r * 2.1, r * 1.5, 0.03, 3).map(([p, q]): Vec3 => [p, r - q + 0.01, 0.0125]));
  }));
  eye(-0.2, 0, true);
  eye(0.2, 0, false);
  for (const x of [-0.18, 0, 0.18]) eye(x, 1, x === 0);
  b.move(0.015, 0.075, d / 2 + 0.002, () => roundDoor(b, 0.108, { frame: SHELLAC, sill: SHELLAC, deep: 0.02, step: 0.1, leaf: porthole(b, 0.108, () => b.use(SHELLAC, { vary: 0, snow: 0 }), () => lit(b, LAMP)) }));
  // Les roues, le garde-boue, l'attelage.
  for (const s of [-1, 1]) b.move(0.19, 0.055, s * 0.128, () => b.pitch((s * Math.PI) / 2, () => { b.use('#3b3836', { snow: 0.1 }).lathe([[0.06, -0.02], [0.06, 0.012], [0.04, 0.018]], 14); b.use(SHELLAC, { snow: 0 }).lathe([[0.041, 0.016], [0.02, 0.022]], 12); brass(b, CHROME); b.lathe([[0.02, 0.022], [0, 0.028]], 8); }));
  b.use('#8b979b', { vary: 0, snow: 0.3 }).tube([[-0.3, 0.07, 0], [-0.41, 0.06, 0]], 0.012, 5);
  b.use('#8b979b', { vary: 0, snow: 0.3 }).tube([[-0.4, 0.07, 0], [-0.4, -0.02, 0]], 0.009, 5);
  // Le canoë sur le toit.
  b.move(0.0, 0.425, 0.01, () => {
    for (const x of [-0.15, 0.15]) b.use(CHROME, { glow: 1, vary: 0 }).tube([[x, -0.02, -0.09], [x, 0.005, -0.09], [x, 0.005, 0.09], [x, -0.02, 0.09]], 0.007, 4);
    const hull = (inner: number): Spot => (u, v) => { const x = (u - 0.5) * 2; const wide = (0.075 - inner) * (1 - Math.abs(x) ** 2.6); const a = (v - 0.5) * Math.PI; return [x * (0.27 - inner), 0.075 - Math.cos(a) * (0.062 - inner) + 0.028 * x ** 4, -Math.sin(a) * wide]; };
    const [out, inn] = [hull(0), hull(0.008)];
    for (let i = 0; i < 10; i++) for (let j = 0; j < 6; j++) {
      const quad = (s: Spot): Vec3[] => [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => s(p / 10, q / 6));
      b.use(j === 0 || j === 5 ? SHELLAC : MINT, { vary: 0.01, snow: 0.5 }).face(quad(out).reverse());
      b.use(TEAK, { vary: 0.04, snow: 0.6 }).face(quad(inn));
    }
    b.use(TEAK, { vary: 0.03, snow: 0.5 });
    for (const x of [-0.12, 0.12]) b.tube([[x, 0.068, -0.062], [x, 0.068, 0.062]], 0.008, 4);
    b.use(WHITE, { tint: 1, vary: 0 }).tube([[-0.18, 0.085, 0.035], [0.12, 0.085, -0.03]], 0.008, 4);
    b.move(0.15, 0.085, -0.036, () => b.turn(0.21, () => b.size(1, 0.35, 0.6, () => b.ball(0.05, 0.02, 0.04, { detail: 1 }))));
  });
}
/** La toile googie : un chapeau pointu dont le bord ondule de mât en mât. */
const sail5: Spot = (u, v) => {
  const w = Math.max(0, 1 - v);
  const wave = Math.cos(u * 7 * TAU);
  const r = 0.415 * (0.035 + 0.965 * w ** 1.75) * (1 + 0.1 * wave * w ** 2);
  return [Math.sin(u * TAU) * r, lerp(0.56, 1.42, clamp(v, -1, 1)) + 0.075 * wave * w ** 3, Math.cos(u * TAU) * r];
};
const SAIL: Vec3 = [-0.12, 0, -0.27];
const camp5: Scheme = {
  base(b) {
    plaza(b, CAMP, TERRAZZO, '#93b24d', 9, 0.7);
  },
  walls(b) {
    b.move(-0.17, 0.034, 0.105, () => b.turn(0.1, () => caravan(b)));
  },
  roof(b) {
    b.move(...SAIL, () => {
      cloth(b, sail5, 28, 6, (i) => striped(b, 0.004)(i >> 1));
      brass(b, CHROME);
      b.lathe([[0.024, 1.39], [0.03, 1.41], [0.012, 1.45], [0, 1.46]], 8);
      b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[0, 0, 0], [0, 1.44, 0]], 0.013, 6);
      // Les mâts penchés, aux crêtes du bord, et leurs haubans.
      for (let k = 0; k < 7; k++) {
        const p = sail5(k / 7, 0);
        const foot: Vec3 = [p[0] * 0.86, 0, p[2] * 0.86];
        if (p[2] < 0.3) b.use(k % 2 ? TEAK : SHELLAC, { vary: 0.02, snow: 0.2 }).tube([foot, p], [0.009, 0.012], 5);
        b.use(k % 2 ? MUSTARD : MINT, { vary: 0, snow: 0.2 }).move(...p, () => b.ball(0.02, 0.02, 0.02, { detail: 0 }));
      }
      pennon(b, [0, 1.42, 0], 0.42, 0.01, 0.34);
      b.move(0, 1.9, 0, () => starburst(b, 0.075, 12));
      // Sous la toile : la table des cartes.
      b.use(TEAK, { vary: 0.03, snow: 0 }).move(0, 0.2, 0, () => b.lathe([[0, 0], [0.16, 0.004], [0.16, 0.02], [0, 0.022]], 16));
      b.use('#f2e3b8', { vary: 0 }).move(0, 0.223, 0, () => b.box(0.16, 0.003, 0.12, { bevel: 0 }));
    });
  },
  trade(b) {
    b.move(...MARK, () => b.turn(-0.16, () => {
      for (const s of [-1, 1]) { b.use(TEAK, { vary: 0.03, snow: 0.2 }).tube([[s * 0.17, 0.03, 0.1], [s * 0.05, 0.5, -0.02]], [0.011, 0.016], 5); lit(b, MUSTARD, 1); b.move(s * 0.17, 0.035, 0.1, () => b.ball(0.018, 0.018, 0.018, { detail: 0 })); }
      b.use(TEAK, { vary: 0.03, snow: 0.2 }).tube([[0, 0.03, -0.17], [0, 0.48, -0.03]], [0.011, 0.016], 5);
      b.move(0, 0.33, 0.05, () => b.pitch(-0.2, () => {
        bullseye(b, 0.205, { rim: () => b.use(SHELLAC, { vary: 0, snow: 0.4 }), heart: () => lit(b, LAMP), thick: 0.035, pale: '#fff6e2', n: 26 });
        // Des fléchettes à ventouse.
        b.pitch(Math.PI / 2, () => { for (const [x, z, c] of [[-0.09, -0.05, MINT], [0.07, 0.09, MUSTARD]] as const) b.move(x, 0.02, z, () => b.roll(-x * 1.5, () => { b.use('#d9694a', { snow: 0 }).lathe([[0.026, 0], [0.01, 0.018], [0.007, 0.03]], 9); b.use(SHELLAC, { snow: 0 }).tube([[0, 0.03, 0], [0, 0.14, 0]], 0.007, 5); for (let q = 0; q < 3; q++) b.use(c, { vary: 0 }).blade([0, 0.1, 0], [Math.cos(q * 2.1) * 0.7, 1, Math.sin(q * 2.1) * 0.7], 0.06, 0.03, [Math.sin(q * 2.1), 0.2, -Math.cos(q * 2.1)]); })); });
      }));
    }));
    // L'antenne du poste, sa coupelle.
    b.move(0.36, 0.03, -0.37, () => {
      b.use(SHELLAC, { vary: 0.01, snow: 0.5 }).lathe([[0.09, -0.1], [0.09, 0.03], [0.05, 0.05], [0.035, 0.09]], 12);
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 });
      const leg = (k: number, y: number): Vec3 => { const a = (k / 3) * TAU; const r = 0.055 * (1 - y / 1.75); return [Math.sin(a) * r, y, Math.cos(a) * r]; };
      for (let k = 0; k < 3; k++) { b.tube([leg(k, 0.03), leg(k, 1.4)], 0.0075, 4); for (let j = 0; j < 6; j++) b.tube([leg(k + (j % 2), 0.1 + j * 0.2), leg(k + 1 - (j % 2), 0.3 + j * 0.2)], 0.005, 3); }
      for (const [y, l] of [[1.22, 0.11], [1.32, 0.085], [1.41, 0.06]]) { b.tube([[-l, y, 0], [l, y, 0]], 0.006, 4); for (const s of [-1, 1]) { b.use(WHITE, { tint: 1, vary: 0 }).move(s * l, y, 0, () => b.ball(0.014, 0.014, 0.014, { detail: 0 })); b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }); } }
      lit(b, '#ffd98a');
      b.move(0, 1.46, 0, () => b.ball(0.026, 0.026, 0.026));
      b.move(0, 0.78, 0.04, () => b.pitch(0.95, () => { b.use(SHELLAC, { vary: 0, snow: 0.6 }).lathe([[0, 0], [0.06, 0.012], [0.105, 0.042], [0.112, 0.046], [0.1, 0.05]], 16); b.use(MINT, { vary: 0, snow: 0.6 }).lathe([[0.1, 0.048], [0.06, 0.02], [0, 0.01]], 16); lit(b, LAMP); b.move(0, 0.08, 0, () => b.ball(0.016, 0.016, 0.016, { detail: 0 })); }));
    });
  },
  decor(b) {
    // La lunette à pièces des éclaireurs.
    b.move(-0.5, 0.02, 0.37, () => {
      b.use(MINT, { vary: 0.01, snow: 0.4 }).lathe([[0.06, -0.05], [0.055, 0.015], [0.022, 0.03], [0.018, 0.22], [0.032, 0.25]], 10);
      b.move(0, 0.3, 0, () => b.turn(0.35, () => b.pitch(0.12, () => {
        for (const s of [-1, 1]) { b.use(CHROME, { glow: 1, vary: 0, snow: 0.5 }).move(s * 0.033, 0, 0, () => b.pitch(Math.PI / 2, () => { b.lathe([[0, -0.06], [0.026, -0.055], [0.036, -0.02], [0.036, 0.05], [0.042, 0.06], [0.042, 0.075], [0.032, 0.075]], 10); lit(b, SEA, 1); b.lathe([[0.033, 0.068], [0, 0.074]], 10); })); }
        b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.01, 0, () => b.box(0.03, 0.05, 0.05, { bevel: 0.006, middle: true }));
      })));
    });
    // Le feu de camp dans son cercle de galets blancs, deux tabourets rayés.
    b.move(0.03, 0.03, 0.5, () => {
      b.use('#4d4139', { snow: 0 }).lathe([[0.075, 0], [0, 0.012]], 10);
      for (let k = 0; k < 8; k++) around(b, k / 8, 0.082, 0.008, () => { b.use(k % 2 ? SHELLAC : '#e0cfae', { vary: 0.03, snow: 0.5 }); b.ball(0.026, 0.02, 0.022, { detail: 0 }); });
      for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.3; pole(b, [Math.cos(a) * 0.06, 0.005, Math.sin(a) * 0.06], [Math.cos(a) * -0.01, 0.12, Math.sin(a) * -0.01], 0.014, '#7a5236', { around: 5 }); }
    });
    for (const [x, z, c] of [[-0.16, 0.5, 0], [0.19, 0.42, 1]] as const) b.move(x, 0.03, z, () => {
      b.use(TEAK, { vary: 0.03 });
      for (let k = 0; k < 4; k++) { const a = (k + 0.5) * 1.571; b.tube([[Math.sin(a) * 0.04, 0, Math.cos(a) * 0.04], [Math.sin(a + 1.571) * 0.028, 0.075, Math.cos(a + 1.571) * 0.028]], 0.006, 4); }
      gores(b, [[0.045, 0.07], [0.045, 0.084], [0, 0.088]], 8, (i) => (i % 2 ? cream(b, 0) : c ? b.use(MUSTARD, { vary: 0 }) : team(b, 0)));
    });
    // Un jeune sapin, un agave, la guirlande.
    b.move(-0.58, 0.0, -0.18, () => {
      b.use('#8d6748').tube([[0, 0, 0], [0, 0.2, 0]], 0.02, 5);
      for (const [y, r, h] of [[0.1, 0.13, 0.17], [0.2, 0.105, 0.16], [0.3, 0.075, 0.16]]) b.use(mix('#4f8f55', '#8cc06a', (y - 0.1) * 3), { vary: 0.04, snow: 1, sway: 0.01 }).move(0, y, 0, () => b.lathe([[0, 0.02], [r, 0], [0, h]], 9, { smooth: false, rough: 0.1 }));
    });
    agave(b, 0.56, 0.03, -0.12, 0.1, 9);
    const [from, to]: Vec3[] = [[SAIL[0] + 0.27, 0.62, SAIL[2] - 0.2], [0.36, 1.12, -0.37]];
    const wire = (f: number): Vec3 => [lerp(from[0], to[0], f), lerp(from[1], to[1], f) - 0.09 * Math.sin(f * Math.PI), lerp(from[2], to[2], f)];
    b.use('#4a4542', { vary: 0 }).tube(Array.from({ length: 7 }, (_, k) => wire(k / 6)), 0.003, 3);
    for (let k = 1; k < 6; k++) { lit(b, k % 2 ? '#ffd98a' : '#ff9f7a', 3); const p = wire(k / 6); b.move(p[0], p[1] - 0.016, p[2], () => b.ball(0.015, 0.018, 0.015, { detail: 0 })); }
  },
};

// ------------------------------------------- 6 : la tente de coque

/** Un petit drone : une coque de porcelaine, un œil de lumière vers +z, quatre anneaux au bout de deux bras croisés. */
function drone(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    ceramic(b);
    b.lathe([[0, -0.026], [0.034, -0.018], [0.05, 0]], 12);
    team(b, 0);
    b.lathe([[0.05, 0], [0.044, 0.016], [0.024, 0.028], [0, 0.031]], 12);
    lit(b, AQUA, 3);
    b.move(0, 0.002, 0.042, () => b.ball(0.018, 0.014, 0.014));
    for (let k = 0; k < 4; k++) b.turn(((k + 0.5) * Math.PI) / 2, () => {
      honey(b);
      b.tube([[0, 0.004, 0.03], [0, 0.008, 0.066]], 0.007, 4);
      b.move(0, 0.01, 0.1, () => {
        honey(b);
        b.lathe([[0.03, -0.006], [0.042, -0.005], [0.042, 0.006], [0.03, 0.007]], 11);
        lit(b, AQUA, 3);
        b.lathe([[0.031, 0.002], [0, 0.004]], 11);
        b.lathe([[0, -0.004], [0.031, -0.004]], 11);
      });
    });
  });
}
const camp6: Scheme = {
  base(b) {
    plaza(b, CAMP, '#ede3d3', '#8fb552', 8, 0.8);
    b.move(TX, 0, TZ, () => {
      ceramic(b);
      b.lathe([[0.47, -0.2], [0.47, 0.05], [0.455, 0.066], [0.0, 0.07]], 28);
      b.use('#d8a76c', { vary: 0.03, snow: 0.3 }).lathe([[0.4, 0.069], [0.39, 0.08], [0, 0.082]], 24);
    });
  },
  walls(b) {
    // Cinq pétales qui se rejoignent en pointe, un pan de verre entre deux.
    b.move(TX, 0, TZ, () => {
      const line = (v: number): Flat => [0.45 * (1 - v) ** 1.18 * (1 + 0.32 * Math.sin(v * Math.PI)) + 0.02, 0.06 + v * 1.32];
      for (let q = 0; q < 5; q++) {
        const turn = (q + 0.5) / 5;
        const leaf = petal(turn, 0.186, line, (v) => 1 - 0.12 * Math.sin(v * Math.PI));
        shell(b, leaf, 4, 10, 0.024, (i, j) => {
          const on = j > 4 + (i === 0 || i === 3 ? 1 : 0) && j < 9;
          if (on) return void b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.6 });
          ceramic(b);
        }, () => honey(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 }));
        b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).tube([0.08, 0.18, 0.3, 0.4].map((v) => over(leaf, 0.5, v, 0.003)), [0.004, 0.008, 0.008, 0.003], 4);
        const low = q ? 0 : 0.18;
        lit(b, AQUA, 1);
        strip(b, petal(q / 5, 0.034, (v) => { const [r, y] = line(lerp(low, 0.97, v)); return [r * 0.965, y]; }, () => 1), 1, 7);
      }
      // L'entrée, entre les deux pétales de devant.
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.04; const r = lerp(0.2, 0.165, v); return [-Math.sin(a) * r, 0.07 + Math.cos(a) * (r + 0.09), lerp(0.57, 0.36, v) - Math.cos(a) * 0.03 * (1 - v)]; };
      shell(b, hood, 10, 2, 0.022, () => ceramic(b), () => honey(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
      b.move(0, 0.075, 0.45, () => roundDoor(b, 0.125, { frame: HONEY, sill: HONEY, deep: 0.03, step: 0.1, leaf: porthole(b, 0.125, () => b.use(GOLD, { glow: 1, vary: 0, snow: 0 }), () => lit(b, AQUA, 3)) }));
    });
  },
  roof(b) {
    b.move(TX, 0, TZ, () => {
      b.move(0, 0.72, 0, () => b.roll(0.07, () => b.pitch(0.1, () => halo(b, 0.5, 0.05, 24))));
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).move(0, 1.36, 0, () => b.lathe([[0.026, 0], [0.014, 0.03], [0.026, 0.055], [0.008, 0.08], [0, 0.12]], 8));
      pennon(b, [0, 1.4, 0], 0.46, 0.01, 0.34);
    });
  },
  trade(b) {
    // La cible de lumière : des anneaux d'émail qui flottent sur une lueur.
    b.move(...MARK, () => b.turn(-0.16, () => {
      ceramic(b);
      b.lathe([[0.13, -0.05], [0.13, 0.045], [0.11, 0.06], [0.06, 0.066], [0.045, 0.09]], 18);
      lit(b, AQUA, 3);
      b.move(0, 0.088, 0, () => b.lathe([[0.046, 0], [0.03, 0.012], [0, 0.016]], 12));
      b.move(0, 0.36, 0.03, () => b.pitch(-0.2, () => b.pitch(Math.PI / 2, () => {
        const band = (r0: number, r1: number, y: number, paint: () => void): void => { paint(); b.lathe([[r1, y - 0.016], [r0, y - 0.016], [r0, y + 0.006], [r1, y + 0.01], [r1, y - 0.016]], 24); };
        band(0.225, 0.168, 0, () => team(b, 0));
        band(0.143, 0.098, 0.018, () => ceramic(b));
        band(0.076, 0.036, 0.036, () => team(b, 0));
        lit(b, AQUA, 3);
        b.lathe([[0, -0.036], [0.15, -0.032], [0.155, -0.026], [0, -0.022]], 24);
        b.move(0, 0.05, 0, () => b.ball(0.024, 0.024, 0.024));
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).tube(Array.from({ length: 25 }, (_, k) => [Math.sin((k / 24) * TAU) * 0.229, -0.004, Math.cos((k / 24) * TAU) * 0.229] as Vec3), 0.006, 3);
      })));
    }));
    // Le perchoir : un arbre de bois miel, une coupelle au bout de chaque branche.
    b.move(0.33, 0.03, -0.32, () => {
      ceramic(b);
      b.lathe([[0.12, -0.1], [0.12, 0.03], [0.1, 0.045], [0, 0.048]], 16);
      const trunk: Vec3[] = [[0, 0.03, 0], [0.03, 0.35, 0.01], [-0.02, 0.7, 0], [0.01, 1.05, 0]];
      b.use(HONEY, { vary: 0.02, snow: 0.3 }).tube(trunk, [0.04, 0.03, 0.024, 0.018], 8);
      for (const [x, y, z, from, there] of [[0.19, 0.62, 0.1, 0.4, 1], [-0.2, 0.8, 0.09, 0.55, 1], [0.13, 1.0, -0.1, 0.74, 1], [0.01, 1.14, 0, 1.0, 0]]) {
        if (from < 1) b.use(HONEY, { vary: 0.02, snow: 0.3 }).tube([[0.0, from, 0], [x * 0.6, from + (y - from) * 0.35, z * 0.6], [x, y - 0.01, z]], [0.02, 0.016, 0.012], 6);
        b.move(x, y, z, () => {
          ceramic(b);
          b.lathe([[0.02, -0.03], [0.065, -0.012], [0.082, 0.012], [0.07, 0.012], [0, 0.0]], 14);
          b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.081, 0.008], [0.087, 0.013], [0.078, 0.018]], 14);
          if (!there) { team(b, 0); b.lathe([[0.055, 0.0105], [0, 0.011]], 14); }
          if (there) b.move(0, 0.046, 0, () => b.turn(x * 2, () => drone(b, 1.05)));
        });
      }
      // Celui-ci vient de s'envoler.
      b.move(0.06, 1.42, 0.05, () => b.turn(0.4, () => b.roll(0.16, () => drone(b, 1.2))));
    });
  },
  decor(b) {
    for (let k = 0; k < 3; k++) b.use(k % 2 ? HONEY : '#d8a76c', { vary: 0.04, snow: 0.6 }).move(TX, 0.03, 0.39 + k * 0.05, () => b.box(0.3 - k * 0.03, 0.018, 0.044, { bevel: 0 }));
    for (const [x, z, s] of [[-0.5, 0.29, 0.065], [-0.41, 0.38, 0.05], [0.13, 0.33, 0.045], [0.58, -0.08, 0.055], [0.11, -0.52, 0.06]]) shrub(b, x, 0.05, z, s, 9, '#6b9f49', '#c6de84');
    blooms(b, 9, (k) => [-0.5 + Math.sin(k * 2.4) * 0.07, 0.1 + (k % 3) * 0.012, 0.3 + Math.cos(k * 2.4) * 0.07], 0.014, ['#ffffff', '#ffb6c9', '#ffe3a0']);
    // Trois pas japonais, trois graines de lumière.
    slabs(b, [[0.1, 0.52, 0.06], [0.24, 0.47, 0.055]], [CERAMIC], 0.03);
    for (const [x, z] of [[-0.3, 0.53], [0.3, 0.55]]) b.move(x, 0.02, z, () => { honey(b); b.tube([[0, -0.03, 0], [0, 0.11, 0]], 0.008, 5); lit(b, AMBER, 3); b.move(0, 0.13, 0, () => b.ball(0.022, 0.028, 0.022)); });
  },
};

// =========================================================== la caserne

/** La cour : une arène de terre claire, cernée d'un trait. */
const arena = (b: Builder, z: number, r: number, color: string, edge: () => void): void => void b.move(0, 0, z, () => {
  edge();
  b.lathe([[r + 0.03, 0.026], [r + 0.02, 0.042], [r, 0.043]], 28);
  b.use(color, { vary: 0.015, snow: 0.8 }).lathe([[r, 0.043], [0, 0.045]], 28);
});
/** La porte de l'enceinte est là, devant ; le cercle s'ouvre de `GAP` tours de chaque côté. */
const [GATE, GAP] = [0.775, 0.045];

// ----------------------------------------------- 2 : la palestre à colonnes

const RIDGE2 = [0.69, 0.62] as const;
const fort2: Scheme = {
  base(b) {
    ground(b, FORT, 4);
    b.use('#9b9184', { vary: 0.02, snow: 0.5 });
    curtain(b, 0.855, 0.42, -0.3, 0.05, 0.15, 0.85, 22);
    for (const [u0, u1] of [[GAP, 0.15], [0.85, 1 - GAP]]) curtain(b, 0.845, 0.1, -0.3, 0.045, u0, u1, 5);
    blocks(b, arc(0.855, -0.05, 0.855, 0.045, 0.15, 0.85), 1, 0.13, (_, k) => b.use(k % 3 ? '#b9b0a2' : '#c6beb0', { vary: 0.08, snow: 0.6 }), { depth: 0.014, share: 0.4 });
    arena(b, 0.12, 0.4, '#ecd3a0', () => team(b, 0));
  },
  walls(b) {
    b.use(LIME, { vary: 0.012, snow: 0.2 });
    curtain(b, 0.82, 0.05, 0.04, 0.47, 0.15, 0.85, 22);
    b.use(PATINA, { vary: 0.02, snow: 0.1 });
    strip(b, arc(0.826, 0.05, 0.826, 0.1, 0.15, 0.85), 26);
    motif(b, ring(0, 0, 0.828), 0.105, 0.11, 34, 0.155, 0.845);
    for (const u of [0.31, 0.69]) around(b, u, 0.835, 0.31, () => roundShield(b, 0.09));
    // Devant, le mur s'abaisse pour montrer la cour.
    for (const [u0, u1] of [[GAP, 0.15], [0.85, 1 - GAP]]) {
      b.use(LIME, { vary: 0.012, snow: 0.2 });
      curtain(b, 0.82, 0.06, 0.04, 0.2, u0, u1, 5);
      coping(b, (f) => { const a = lerp(u0, u1, f) * TAU; return [Math.sin(a) * 0.79, 0.215, Math.cos(a) * 0.79]; }, 8, 0.048, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
      b.use(PATINA, { vary: 0.02, snow: 0.1 });
      strip(b, arc(0.826, 0.05, 0.826, 0.085, u0, u1), 5);
      for (const f of [0.3, 0.72]) around(b, lerp(u0, u1, f), 0.83, 0.13, () => roundShield(b, 0.074));
    }
    // La colonnade peinte, son architrave.
    for (const u of [0.185, 0.28, 0.375]) for (const s of [u, 1 - u]) around(b, s, 0.485, 0.045, () => column(b, 0.33, 0.028));
    for (const [u0, u1] of [[0.17, 0.44], [0.56, 0.83]]) b.use(WOOD, { vary: 0.03, snow: 0.2 }).tube(Array.from({ length: 10 }, (_, k) => { const a = lerp(u0, u1, k / 9) * TAU; return [Math.sin(a) * 0.485, 0.39, Math.cos(a) * 0.485] as Vec3; }), 0.022, 5);
    // La grande salle, au fond.
    b.move(0, 0, -0.6, () => {
      b.use(LIME, { vary: 0.012, snow: 0.2 });
      loft(b, oblong(0.44, 0.36, 0.02), [[0, 0.04], [0, 0.68]], false);
      b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.05, 0.182, () => plate(b, box(0.2, 0.34), 0.004));
      for (const s of [-1, 1]) b.move(0, 0, s * 0.18, () => { b.use(LIME, { vary: 0.012, snow: 0.2 }); const line: Flat[] = [[-0.22, 0.66], [0.22, 0.66], [0, 0.97]]; b.turn(s > 0 ? 0 : Math.PI, () => plate(b, line, 0.006)); });
      for (const x of [-0.17, 0.17]) b.move(x, 0.05, 0.23, () => column(b, 0.6, 0.036));
      b.use(WOOD, { vary: 0.03, snow: 0.3 }).move(0, 0.645, 0.22, () => b.box(0.5, 0.05, 0.08, { bevel: 0.008 }));
      for (let k = 0; k < 7; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.1 }).move(-0.195 + k * 0.065, 0.651, 0.261, () => plate(b, box(0.054, 0.036), 0.005));
      b.move(0, 0.79, 0.19, () => bronzeShield(b, 0.085, 10));
      b.turn(Math.PI, () => { b.move(0, 0.78, 0.188, () => roundShield(b, 0.075)); for (let k = 0; k < 7; k++) { const x = (k - 3) * 0.06; team(b, 0); b.face([[x - 0.03, 0.545, 0.184], [x + 0.03, 0.545, 0.184], [x, 0.64, 0.184]]); } b.use(PATINA, { vary: 0.02, snow: 0.1 }).move(0, 0.51, 0.18, () => plate(b, box(0.44, 0.035), 0.004)); });
    });
  },
  roof(b) {
    // Le fer à cheval de chaume : un pan vers la cour, un pan dehors, un faîte de tuiles.
    const [r, y] = RIDGE2;
    for (const [u0, u1] of [[0.158, 0.3], [0.3, 0.442], [0.558, 0.7], [0.7, 0.842]]) {
      const inner = arc(0.43, 0.4, r, y, u1, u0);
      // Le chaume ne se voit qu'en bas : au-dessus, le collier de toile le couvre.
      const outer = arc(0.862, 0.44, r, y, u0, u1);
      cover(b, inner, { rows: 1, width: 0.12, to: 0.56, u1: 0.998, thick: 0.034 });
      cover(b, outer, { rows: 1, width: 0.13, to: 0.56, u1: 0.998, thick: 0.034, fringe: false });
      b.use('#4b352a', { vary: 0, snow: 0 });
      for (const [q, h] of [[0.43, 0.4], [0.862, 0.44]]) for (const up of [0, 0.02]) {
        const [a, c] = (q < r) === !up ? [u0, u1] : [u1, u0];
        strip(b, arc(lerp(q, r, 0.5), lerp(h, y, 0.5) - 0.01 + up, r, y - 0.01 + up, a, c), 5);
      }
      frieze(b, inner, 0.42, 0.95, 6, 0.076, 0.2);
      frieze(b, outer, 0.45, 0.95, 7, 0.076, 0.2);
      coping(b, (f) => { const a = lerp(u0, u1, f) * TAU; return [Math.sin(a) * r, y + 0.05, Math.cos(a) * r]; }, 4, 0.044, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
    }
    for (const u of [0.155, 0.845]) around(b, u, 0, 0, () => { b.use(PATINA, { vary: 0.03, snow: 0.5 }); b.tube([[0, 0.42, 0.42], [0, y + 0.05, r]], 0.02, 4); b.tube([[0, 0.45, 0.872], [0, y + 0.05, r]], 0.02, 4); });
    // Le toit de la salle, cornes au pignon.
    b.move(0, 0, -0.57, () => b.turn(Math.PI / 2, () => {
      const roof = slopes(0.58, 0.62, 0.62, 1.04, 0.012);
      for (const s of roof) { cover(b, s, { rows: 3, width: 0.13, u1: 0.998, thick: 0.034 }); frieze(b, s, 0.36, 0.8, 5, 0.075, 0.13); b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.05, 0.5, 1.03].map((v) => { const p = s(s === roof[0] ? 0 : 1, v); return [p[0] - 0.014, p[1] + 0.014, p[2]] as Vec3; }), 0.022, 4); }
      coping(b, (f) => [-0.3 + f * 0.6, 1.062, 0], 7, 0.04, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
    }));
    for (const s of [-1, 1]) {
      bones(b, [[s * 0.02, 1.07, -0.27], [s * 0.11, 1.09, -0.27], [s * 0.17, 1.18, -0.27], [s * 0.145, 1.3, -0.26]], [0.034, 0.032, 0.021, 0.004], 7);
      b.use(WHITE, { tint: 1, vary: 0 }).tube([[s * 0.075, 1.083, -0.27], [s * 0.1, 1.09, -0.27]], 0.037, 7);
    }
  },
  trade(b) {
    // La porte ronde entre deux pylônes, un grand bouclier de bronze sur chacun, le crâne des anciens au-dessus.
    b.move(0, 0, GATE, () => {
      b.use(LIME, { vary: 0.012, snow: 0.2 });
      loft(b, oblong(0.36, 0.08, 0.01), [[0, -0.2], [0, 0.43]]);
      for (const s of [-1, 1]) b.move(s * 0.245, 0, 0, () => {
        b.use('#a39a8c', { vary: 0.03, snow: 0.4 });
        loft(b, oblong(0.17, 0.15, 0.015), [[0.012, -0.3], [0.012, 0.06], [0, 0.075]], false);
        b.use(LIME, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(0.17, 0.15, 0.015), [[0, 0.07], [-0.008, 0.47]]);
        b.use(PATINA, { vary: 0.02, snow: 0.2 });
        loft(b, oblong(0.17, 0.15, 0.015), [[-0.008, 0.43], [0.012, 0.44], [0.012, 0.475], [-0.01, 0.48]]);
        b.use(CLAYTILE[0], { vary: 0.03, snow: 0.8 });
        loft(b, sq(0.17, 0.15), [[0.026, 0.478], [0.026, 0.492], [-0.07, 0.555]]);
        b.move(0, 0.255, 0.074, () => bronzeShield(b, 0.1, 13));
      });
      b.move(0, 0.05, 0.042, () => roundDoor(b, 0.13, { frame: PATINA, sill: '#b9b0a2', step: 0.1 }));
      b.use(WOOD, { vary: 0.03, snow: 0.4 }).move(0, 0.42, 0, () => b.box(0.34, 0.05, 0.13, { bevel: 0.008 }));
      b.move(0, 0.52, 0.04, () => bison(b, 0.72));
    });
    b.move(-0.45, 0.04, 0.3, () => b.turn(0.15, () => standard(b, 0.98, PATINA, () => { brass(b, '#e0a24c'); b.lathe([[0.02, -0.02], [0.03, 0], [0.012, 0.03], [0.03, 0.05], [0, 0.14]], 8, { smooth: false }); })));
    // Les mannequins casqués, le râtelier de lances.
    const helm = (): void => { brass(b, '#e0a24c'); b.lathe([[0.071, -0.004], [0.068, 0.03], [0.04, 0.072], [0, 0.084]], 10); b.use(WHITE, { tint: 1, vary: 0.02 }).slab([[-0.004, 0], [0.004, 0], [0.004, 0.02], [-0.004, 0.02]], 0.02); for (let k = 0; k < 5; k++) { const a = -0.9 + k * 0.45; team(b, 0.01); b.blade([0, 0.07 * Math.cos(a), 0.065 * -Math.sin(a)], [0, Math.cos(a), -Math.sin(a)], 0.075, 0.05, [1, 0, 0]); } };
    b.move(-0.18, 0.04, 0.02, () => b.turn(0.25, () => b.size(0.86, 0.86, 0.86, () => { strawman(b, helm); b.move(-0.18, 0.31, 0.05, () => buckler(b, 0.08)); })));
    b.move(0.2, 0.04, 0.12, () => b.turn(-0.4, () => b.size(0.86, 0.86, 0.86, () => strawman(b, helm))));
  },
  decor(b) {
    b.move(0.43, 0.03, 0.47, () => b.turn(-0.75, () => {
      for (const s of [-1, 1]) pole(b, [s * 0.15, -0.15, 0], [s * 0.15, 0.32, 0], 0.016, PATINA, { around: 5 });
      pole(b, [-0.19, 0.3, 0], [0.19, 0.3, 0], 0.013, WOOD, { both: true, around: 5 });
      for (let k = 0; k < 4; k++) { const [foot, head]: Vec3[] = [[-0.1 + k * 0.065, 0, 0.11], [-0.105 + k * 0.07, 0.5 + (k % 2) * 0.05, -0.05]]; pole(b, foot, head, 0.01, WOOD_PALE, { around: 4, tip: 'none' }); brass(b, '#e0a24c'); b.move(...head, () => b.pitch(-0.3, () => b.size(1, 1, 0.45, () => b.lathe([[0.012, -0.01], [0.034, 0.03], [0, 0.12]], 6, { smooth: false })))); }
    }));
    for (const s of [-1, 1]) b.move(s * 0.41, 0.0, 0.79, () => {
      b.use(PATINA, { vary: 0.02, snow: 0.2 }).lathe([[0.03, -0.1], [0.026, 0.02], [0.012, 0.04], [0.012, 0.16]], 7);
      brass(b, BRONZE);
      b.lathe([[0.012, 0.15], [0.045, 0.19], [0.05, 0.21], [0.036, 0.205]], 9);
      lit(b, '#ff9a3c');
      b.lathe([[0.034, 0.2], [0.02, 0.245], [0, 0.285]], 6, { smooth: false });
    });
  },
};

// --------------------------------------------- 3 : le petit châtelet

const IRONWARE = '#4a4542';
/** Des merlons sur un cercle, de `u0` à `u1`. */
const merlons = (b: Builder, r: number, y: number, u0: number, u1: number, n: number, w = 0.075): void => {
  for (let k = 0; k < n; k++) around(b, lerp(u0, u1, (k + 0.5) / n), r, y, () => { b.use(ASHLAR[k % 3], { vary: 0.05, snow: 0.6 }); loft(b, sq(w, 0.075), [[0, -0.01], [0, 0.062], [-0.012, 0.078]]); });
};
const [CZ3, R3] = [-0.055, 0.745];
const fort3: Scheme = {
  base(b) {
    ground(b, FORT, 4, '#b59a70');
    // La douve, devant : une margelle, l'eau, trois nénuphars.
    b.use(ASHLAR[1], { vary: 0.03, snow: 0.5 });
    curtain(b, 0.9, 0.045, -0.3, 0.058, -0.17, 0.17, 14);
    blocks(b, arc(0.9, -0.05, 0.9, 0.052, -0.17, 0.17), 1, 0.12, (_, k) => b.use(ASHLAR[k % 3], { vary: 0.07, snow: 0.5 }), { depth: 0.01 });
    lit(b, '#4fa9c0', 1);
    strip(b, arc(0.856, 0.036, 0.64, 0.036, -0.17, 0.17), 14);
    b.use('#d3f0ee', { glow: 1, snow: 0, vary: 0 });
    for (const [u, r] of [[0.09, 0.79], [-0.12, 0.77], [0.135, 0.76], [-0.075, 0.8]]) strip(b, arc(r + 0.004, 0.0375, r - 0.004, 0.0375, u - 0.014, u + 0.014), 3);
    for (const [u, r] of [[0.115, 0.8], [-0.1, 0.81], [-0.145, 0.79]]) around(b, u, r, 0.037, () => { b.use('#7fb04f', { vary: 0.06, snow: 0.6 }).lathe([[0.03, 0], [0, 0.005]], 9); b.use('#ffc7d6', { vary: 0.03 }).move(0.008, 0.012, 0, () => b.ball(0.012, 0.01, 0.012, { detail: 0 })); });
    slabs(b, [[0.02, 0.36, 0.09], [-0.1, 0.24, 0.08], [0.12, 0.2, 0.085], [0.0, 0.1, 0.08], [-0.2, 0.08, 0.07]], ASHLAR, 0.024);
  },
  walls(b) {
    b.move(0, 0, CZ3, () => {
      b.use('#a2967f', { vary: 0.015, snow: 0.4 });
      curtain(b, R3 + 0.012, 0.09, -0.3, 0.06, 0.07, 0.93, 24);
      curtain(b, R3, 0.07, 0.05, 0.33, 0.07, 0.93, 24);
      blocks(b, arc(R3, 0.06, R3, 0.32, 0.075, 0.925), 3, 0.17, (row, k) => b.use(ASHLAR[(k + row) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.012, share: 0.38 });
      bricksOn(b, arc(R3 - 0.07, 0.06, R3 - 0.07, 0.32, 0.93, 0.07), 3, 26, ASHLAR, 0.4);
      for (const [u0, u1, n] of [[0.085, 0.185, 3], [0.355, 0.645, 8], [0.815, 0.915, 3]]) merlons(b, R3 - 0.035, 0.33, u0, u1, n);
      // Le hourd : une galerie de bois sur chaque flanc, son toit au collier du joueur.
      for (const [u0, u1] of [[0.19, 0.35], [0.65, 0.81]]) {
        const [out, inn, n] = [arc(R3 + 0.06, 0.455, R3 - 0.035, 0.545, u0, u1), arc(R3 - 0.13, 0.455, R3 - 0.035, 0.545, u1, u0), 8];
        b.use(OAK, { vary: 0.05, snow: 0.2 });
        strip(b, arc(R3 + 0.035, 0.29, R3 + 0.035, 0.38, u0, u1), n);
        strip(b, arc(R3, 0.29, R3 + 0.035, 0.29, u0, u1), n);
        strip(b, arc(R3 + 0.035, 0.38, R3 + 0.01, 0.38, u0, u1), n);
        strip(b, arc(R3 + 0.01, 0.38, R3 + 0.01, 0.33, u1, u0), n);
        for (let k = 0; k <= 3; k++) for (const q of [0.03, -0.09]) around(b, lerp(u0 + 0.004, u1 - 0.004, k / 3), R3 + q, 0, () => b.tube([[0, 0.31, 0], [0, 0.475, 0]], 0.012, 4));
        for (const roof of [out, inn]) {
          strip(b, roof, n, 1, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
          teeth(b, roof, n, 0.05, striped(b));
          b.use('#4b352a', { vary: 0, snow: 0 });
          strip(b, (u, v) => { const [x, y, z] = roof(1 - u, v); return [x, y - 0.006, z]; }, n);
        }
        b.use(OAK, { vary: 0.03, snow: 0.6 }).tube(Array.from({ length: n + 1 }, (_, k) => arc(R3 - 0.035, 0.55, R3 - 0.035, 0.55, u0, u1)(k / n, 0)), 0.016, 4);
      }
    });
    // Le logis, à colombages, adossé au fond.
    b.move(-0.13, 0, -0.45, () => {
      const [w, d] = [0.52, 0.27];
      b.use('#a2967f', { vary: 0.02, snow: 0.3 });
      loft(b, oblong(w, d, 0.02), [[0.02, -0.2], [0.02, 0.05], [0, 0.07], [0, 0.31]], false);
      const [w2, d2, y0, y1] = [w + 0.06, d + 0.06, 0.31, 0.53];
      b.use(PLASTER, { vary: 0.015, snow: 0.2 });
      loft(b, oblong(w2, d2, 0.012), [[-0.035, y0 - 0.012], [0, y0], [0, y1 + 0.02]], false);
      walls(b, w, d, (len, side) => { if (side === 2) return; blocks(b, sheer(len - 0.02, 0.07, 0.29), 2, 0.12, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.01, share: 0.7 }); if (!side) for (const x of [-0.17, 0.17]) b.move(x, 0.11, 0.008, () => sash(b, 0.07, 0.12, { frame: '#d9cdb5', round: true, lit: x > 0, bars: [1, 0] })); });
      b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.06, d / 2 + 0.006, () => plate(b, arch(0.11, 0.19), 0.008));
      walls(b, w2, d2, (len, side) => {
        framed(b, len, y0, y1, side % 2 ? 2 : 5, { brace: side % 2 ? 'cross' : 'ends' });
        if (!side) for (const x of [-0.115, 0, 0.115]) b.move(x, y0 + 0.055, 0.004, () => sash(b, 0.075, 0.12, { frame: OAK, lit: !x, bars: [1, 1] }));
        if (side % 2) { b.use(PLASTER, { vary: 0.015, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, y1], [len / 2, y1], [0, 0.89]], 0.03)); b.use(OAK, { vary: 0.07 }); timber(b, 0, y1, 0, 0.86, 0.026, 0.014); }
      });
    });
    // Le donjon carré.
    b.move(0.33, 0, -0.42, () => {
      const [k, top] = [0.25, 1.06];
      b.use('#a2967f', { vary: 0.02, snow: 0.3 });
      loft(b, oblong(k, k, 0.02), [[0.03, -0.3], [0.03, 0.05], [0, 0.1], [0, top], [0.03, top + 0.03], [0.03, top + 0.075], [-0.02, top + 0.08]]);
      walls(b, k, k, (len, side) => {
        blocks(b, sheer(len - 0.02, 0.12, top), 8, 0.12, (row, q) => b.use(ASHLAR[(q + side + row) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.01, share: 0.36 });
        b.move(0, side ? 0.7 : 0.44, 0.008, () => sash(b, side ? 0.05 : 0.066, 0.15, { frame: '#d9cdb5', round: true, lit: side % 2 === 0, bars: [1, 1] }));
        for (const x of [-0.115, 0.015]) b.move(x, top + 0.075, 0.004, () => { b.use(ASHLAR[1], { vary: 0.05, snow: 0.6 }); loft(b, sq(0.075, 0.05), [[0, 0], [0, 0.062], [-0.01, 0.075]]); });
      });
    });
  },
  roof(b) {
    b.move(-0.13, 0, -0.45, () => {
      const roof = slopes(0.7, 0.55, 0.5, 0.94, 0.025, 0.02);
      for (const s of roof) { tiles(b, s, { rows: 6, wide: 0.07, paint: glazed(b, TILE, 4) }); for (const u of [0, 1]) b.use(OAK, { vary: 0.03, snow: 0.6 }).tube([0, 0.5, 1].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.002, p[2]] as Vec3; }), 0.018, 4); }
      coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 8, 0.03, () => b.use(TILE[2], { vary: 0.07 }));
    });
    b.move(0.33, 0, -0.42, () => {
      b.use(PLASTER, { vary: 0.02, snow: 0.2 });
      loft(b, oblong(0.17, 0.17, 0.01), [[0, 1.13], [0, 1.27]], false);
      for (const s of pans(0.29, 0.012, 1.24, 1.62, 0.04)) { tiles(b, s, { rows: 4, wide: 0.07, tip: 0.5, under: '#7d3d22', paint: ringed(b, TILE, [0, 1, 3], [2]) }); b.use('#c9b48a', { vary: 0.04, snow: 0.8 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.01)), [0.012, 0.01, 0.007], 4); }
      brass(b);
      b.move(0, 1.6, 0, () => b.lathe([[0.02, 0], [0.01, 0.03], [0.02, 0.05], [0, 0.08]], 7));
      pennon(b, [0, 1.62, 0], 0.32, 0.01, 0.28);
    });
    // Les poivrières de la porte.
    for (const s of [-1, 1]) b.move(s * 0.26, 0, 0.6, () => {
      tiles(b, crown({ rx: 0.18, low: 0.5, high: 0.86, belly: -0.06 }), { rows: 4, wide: 0.072, tip: 0.56, under: '#7d3d22', closed: true, paint: ringed(b, TILE, [0, 2, 3], [1]) });
      brass(b);
      b.move(0, 0.84, 0, () => b.lathe([[0.018, -0.02], [0.01, 0.025], [0.019, 0.04], [0, 0.1]], 6));
    });
  },
  trade(b) {
    // Le châtelet : deux tours, la porte ronde, la herse, le pont-levis et ses chaînes.
    for (const s of [-1, 1]) b.move(s * 0.26, 0, 0.6, () => {
      const r = (y: number): number => 0.138 - y * 0.012;
      b.use('#a2967f', { vary: 0.015, snow: 0.3 }).lathe([[0.15, -0.3], [0.142, 0.06], [r(0.45), 0.45], [0.148, 0.49], [0.148, 0.53]], 13);
      blocks(b, drum(r, 0.05, 0.45), 4, 0.12, (row, k) => b.use(ASHLAR[(k * 2 + row) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.012, closed: true, share: 0.5 });
      b.turn(s * 0.2, () => { b.move(0, 0.27, 0.14, () => { b.use(IRONWARE, { vary: 0, snow: 0.2 }); b.pitch(Math.PI / 2, () => b.lathe([[0, -0.012], [0.1, -0.008], [0.103, 0.004], [0.09, 0.012]], 16)); roundShield(b, 0.094); }); });
    });
    b.use('#a2967f', { vary: 0.02, snow: 0.3 }).move(0, 0, 0.62, () => loft(b, sq(0.3, 0.12), [[0, -0.3], [0, 0.41], [0.015, 0.425], [0.015, 0.45], [0, 0.455]]));
    for (const x of [-0.09, 0, 0.09]) b.use(ASHLAR[2], { vary: 0.05, snow: 0.6 }).move(x, 0.45, 0.66, () => loft(b, sq(0.055, 0.05), [[0, 0], [0, 0.052], [-0.01, 0.064]]));
    b.move(0, 0.06, 0.682, () => roundDoor(b, 0.13, { frame: '#d6cbb4', sill: '#b6a98f', metal: IRONWARE, step: 0.05 }));
    b.use(OAK, { vary: 0.05, snow: 0.3 }).move(0, 0.365, 0.69, () => b.box(0.26, 0.034, 0.04, { bevel: 0.006 }));
    for (let k = 0; k < 6; k++) b.use('#a87a4c', { vary: 0.1, snow: 0.6 }).move(0, 0.062, 0.722 + k * 0.036, () => b.box(0.27, 0.022, 0.032, { bevel: 0 }));
    for (const s of [-1, 1]) { b.use(OAK, { vary: 0.03, snow: 0.6 }).move(s * 0.125, 0.082, 0.815, () => b.box(0.022, 0.018, 0.22, { bevel: 0 })); b.use(IRONWARE, { vary: 0, snow: 0.2 }).tube([[s * 0.115, 0.385, 0.705], [s * 0.12, 0.23, 0.79], [s * 0.125, 0.095, 0.9]], 0.007, 4); }
    // L'étendard, sur la face du donjon ; la quintaine et le mannequin dans la cour.
    b.move(0.33, 0.99, -0.262, () => { b.pitch(-0.03, () => hanging(b, 0.15, 0.34)); });
    b.move(0.02, 0.02, 0.2, () => b.turn(0.2, () => {
      pole(b, [0, -0.2, 0], [0, 0.46, 0], 0.022, OAK, { around: 6 });
      b.use(ASHLAR[1], { vary: 0.03, snow: 0.6 }).lathe([[0.075, -0.1], [0.07, 0.03], [0.03, 0.045]], 9, { smooth: false });
      pole(b, [-0.2, 0.45, 0], [0.2, 0.45, 0], 0.014, OAK, { around: 6, both: true });
      b.move(-0.19, 0.345, 0.012, () => { b.use(ROPE).tube([[0, 0.1, 0], [0, 0.03, 0]], 0.005, 3); buckler(b, 0.092); });
      b.use(ROPE).tube([[0.18, 0.45, 0], [0.18, 0.37, 0]], 0.005, 3);
      b.use('#d8b981', { vary: 0.04, snow: 0.4 }).move(0.18, 0.235, 0, () => b.lathe([[0, 0], [0.042, 0.015], [0.048, 0.06], [0.022, 0.115], [0.03, 0.135], [0, 0.138]], 8));
    }));
    b.move(-0.44, 0.02, 0.14, () => b.turn(0.3, () => { strawman(b, () => { b.use('#8d949a', { glow: 1, vary: 0.02, snow: 0.3 }).lathe([[0.072, -0.012], [0.07, 0.03], [0.042, 0.07], [0, 0.086]], 10); b.lathe([[0.073, -0.012], [0.1, -0.006], [0.07, 0.008]], 10); }, OAK); b.move(0.17, 0.3, 0.05, () => buckler(b, 0.075)); }));
  },
  decor(b) {
    for (const [x, z, a] of [[0.53, -0.09, 0.4], [0.55, 0.02, 0.9]]) sheaf(b, x, 0.05, z, 0.85, a, true);
    // Le râtelier d'épées de bois.
    b.move(0.47, 0.02, 0.16, () => b.turn(-0.8, () => {
      for (const s of [-1, 1]) pole(b, [s * 0.13, -0.1, 0], [s * 0.13, 0.17, 0], 0.012, OAK, { around: 5 });
      pole(b, [-0.16, 0.15, 0], [0.16, 0.15, 0], 0.011, OAK, { around: 5, both: true });
      for (let k = 0; k < 4; k++) b.move(-0.08 + k * 0.053, 0.0, 0.06, () => b.pitch(-0.32, () => { b.use('#dcb27c', { vary: 0.06 }).slab([[-0.011, 0.02], [0, 0], [0.011, 0.02], [0.011, 0.17], [-0.011, 0.17]], 0.008); b.use(OAK).slab([[-0.03, 0.17], [0.03, 0.17], [0.03, 0.182], [-0.03, 0.182]], 0.014); b.use(WHITE, { tint: 1, vary: 0 }).slab([[-0.007, 0.182], [0.007, 0.182], [0.007, 0.225], [-0.007, 0.225]], 0.012); }));
    }));
    for (const [u, r] of [[0.24, 0.8], [0.44, 0.8], [0.6, 0.8]]) shrub(b, Math.sin(u * TAU) * r, 0.05, Math.cos(u * TAU) * r - 0.02, 0.06, 9);
  },
};

// ----------------------------------- 4 : la caserne de brique et son kiosque

const [BZ4, BW4, BD4] = [-0.5, 1.04, 0.29];
/** Un vieux canon de laiton qui ne tire plus que des confettis, la gueule vers +z. */
function cannon(b: Builder): void {
  for (const s of [-1, 1]) b.move(s * 0.085, 0.1, 0, () => wheel(b, 0.1, 8, () => b.use(IRON, { vary: 0.02, snow: 0.3 }), () => b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 })));
  b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.3 });
  for (const s of [-1, 1]) b.move(s * 0.045, 0, 0, () => b.turn(-Math.PI / 2, () => b.slab([[-0.27, 0.0], [-0.235, 0.0], [0.05, 0.085], [0.07, 0.135], [-0.02, 0.15], [-0.1, 0.12]], 0.022)));
  b.use(WOOD_DARK, { snow: 0.2 }).tube([[-0.1, 0.1, 0], [0.1, 0.1, 0]], 0.014, 5);
  b.move(0, 0.165, 0, () => b.pitch(Math.PI / 2 - 0.22, () => { brass(b, '#dfa94a'); b.lathe([[0, -0.135], [0.018, -0.13], [0.014, -0.11], [0.05, -0.1], [0.055, -0.07], [0.046, -0.06], [0.043, 0.04], [0.05, 0.045], [0.05, 0.06], [0.04, 0.065], [0.036, 0.2], [0.05, 0.215], [0.05, 0.235], [0.03, 0.238], [0.028, 0.2]], 14); b.use('#33231b', { snow: 0 }).lathe([[0.029, 0.21], [0, 0.211]], 10); }));
}
const drumkit = (b: Builder, r: number, h: number): void => {
  gores(b, [[r, 0], [r, h]], 12, (i) => b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0, snow: 0.2 }));
  brass(b);
  for (const y of [0, h - 0.014]) b.move(0, y, 0, () => b.lathe([[r, 0], [r + 0.007, 0.002], [r + 0.007, 0.012], [r, 0.014]], 12));
  b.use('#fbf0d8', { vary: 0, snow: 0.4 }).move(0, h, 0, () => b.lathe([[r, 0], [0, 0.002]], 12));
};
const kiosk4: Spot = (u, v) => { const w = Math.max(0, 1 - v); const r = 0.255 * (0.06 + 0.94 * w ** 1.3) ; return [Math.sin(u * TAU) * r, lerp(0.45, 0.72, clamp(v, -1, 1.1)), Math.cos(u * TAU) * r]; };
const fort4: Scheme = {
  base(b) {
    ground(b, FORT, 4, '#b9a68c');
    arena(b, 0.13, 0.44, '#e6d7b8', () => b.use(DRESSED, { vary: 0.02, snow: 0.6 }));
    // La piste de la parade, d'émail.
    team(b, 0);
    b.move(0, 0, 0.13, () => b.lathe([[0.425, 0.0445], [0.36, 0.0465]], 28));
    b.move(0, 0, BZ4, () => { b.use(DRESSED, { vary: 0.02, snow: 0.5 }); loft(b, oblong(BW4, BD4, 0.02), [[0.025, -0.3], [0.025, 0.06], [0.008, 0.08]], false); });
  },
  walls(b) {
    const top = 0.52;
    b.move(0, 0, BZ4, () => {
      b.use(BRICK, { vary: 0.012, snow: 0.2 });
      loft(b, oblong(BW4, BD4, 0.015), [[0, 0.07], [0, top]], false);
      quoins(b, BW4, BD4, 0.08, top, 0.088, 0.05);
      b.use(DRESSED, { vary: 0.02, snow: 0.6 });
      loft(b, oblong(BW4, BD4, 0.015), [[0, 0.285], [0.014, 0.29], [0.014, 0.31], [0, 0.316]], false);
      loft(b, oblong(BW4, BD4, 0.015), [[0, top - 0.03], [0.02, top - 0.015], [0.02, top + 0.002], [0.04, top + 0.015], [0.04, top + 0.03], [0, top + 0.036]]);
      walls(b, BW4, BD4, (len, side) => {
        bricks(b, len - 0.12, 0.085, top - 0.12, KILN, 0.14, 0.066, 0.031);
        const n = side % 2 ? 2 : side ? 4 : 8;
        for (let k = 0; k < n; k++) {
          if (!side && (k === 3 || k === 4)) continue;
          const x = ((k + 0.5) / n - 0.5) * (len - 0.1);
          for (const [y, h] of [[0.115, 0.125], [0.35, 0.115]]) b.move(x, y, 0.004, () => sash(b, 0.062, h, { frame: DRESSED, lit: (k * 3 + side + (y > 0.3 ? 1 : 0)) % 5 === 0, round: y < 0.3, bars: [1, 1], edge: 0.014 }));
        }
      });
      // L'avant-corps, son fronton, son blason rond.
      b.move(0, 0, BD4 / 2, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(0.27, 0.1, 0.01), [[0, -0.1], [0, 0.6]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.3 });
        for (const x of [-0.112, 0.112]) b.move(x, 0, 0.05, () => plate(b, box(0.046, 0.57), 0.006));
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(0.27, 0.1, 0.01), [[0, 0.575], [0.025, 0.59], [0.025, 0.612], [0, 0.616]]);
        b.move(0, 0.612, 0.03, () => { plate(b, [[-0.16, 0], [0.16, 0], [0, 0.16]], 0.03); b.move(0, 0.03, 0.03, () => { brass(b); plate(b, disc(0.042, 0, 14), 0.008); b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.008, 0.009, () => b.face(disc(0.034, 0, 14).map(([x, y]): Vec3 => [x, y, 0]))); }); });
        b.move(0, 0.05, 0.05, () => { b.use(DRESSED, { vary: 0.02, snow: 0.3 }); plate(b, arch(0.17, 0.24), 0.012); b.use(IRON, { vary: 0.02, snow: 0.1 }).move(0, 0, 0.012, () => plate(b, arch(0.13, 0.215), 0.006)); lit(b, LAMP); b.move(0, 0.12, 0.019, () => b.face(arch(0.1, 0.075).map(([x, y]): Vec3 => [x, y, 0]))); });
        for (const x of [-0.055, 0.055]) b.move(x, 0.35, 0.053, () => sash(b, 0.06, 0.16, { frame: DRESSED, round: true, lit: x < 0, bars: [1, 2], edge: 0.013 }));
      });
    });
    // Le mur d'enceinte : brique basse, piles de pierre, grille de fonte.
    for (const [u0, u1] of [[0.06, 0.375], [0.625, 0.94]]) {
      b.use(BRICK, { vary: 0.015, snow: 0.3 });
      curtain(b, 0.835, 0.05, -0.3, 0.13, u0, u1, 12);
      bricksOn(b, arc(0.835, 0.01, 0.835, 0.125, u0, u1), 4, 26, KILN, 0.3);
      b.use(DRESSED, { vary: 0.02, snow: 0.7 });
      curtain(b, 0.845, 0.07, 0.126, 0.146, u0, u1, 12);
      const at = (f: number, y: number): Vec3 => { const a = lerp(u0, u1, f) * TAU; return [Math.sin(a) * 0.81, y, Math.cos(a) * 0.81]; };
      b.use(IRON, { vary: 0.02, snow: 0.4 });
      for (const y of [0.18, 0.285]) b.tube(Array.from({ length: 13 }, (_, k) => at(k / 12, y)), 0.0075, 3);
      for (let k = 1; k < 16; k++) if (k % 4) { const p = at(k / 16, 0); b.use(IRON, { vary: 0, snow: 0.4 }).tube([[p[0], 0.14, p[2]], [p[0], 0.31, p[2]]], 0.0065, 3); brass(b); b.move(p[0], 0.305, p[2], () => b.lathe([[0.013, 0], [0, 0.036]], 4, { smooth: false })); }
      for (let k = 0; k <= 4; k++) { const p = at(k / 4, 0); b.move(p[0], 0, p[2], () => b.turn(lerp(u0, u1, k / 4) * TAU, () => { b.use(DRESSED, { vary: 0.02, snow: 0.5 }); loft(b, sq(0.066), [[0, 0], [0, 0.32], [0.012, 0.33], [0.012, 0.345], [-0.02, 0.37]]); })); }
    }
  },
  roof(b) {
    b.move(0, 0, BZ4, () => {
      for (const s of pans(BW4 + 0.05, BW4 - 0.24, 0.535, 0.79, 0.012, BD4 + 0.05, 0.03)) { tiles(b, s, { rows: 5, wide: 0.08, thick: 0.013, under: '#35424f', paint: glazed(b, SLATE, 4) }); b.use(COPPER, { vary: 0.04, snow: 0.6 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.008)), 0.013, 5); }
      coping(b, (f) => [(f - 0.5) * (BW4 - 0.22), 0.8, 0], 11, 0.024, () => b.use(COPPER, { vary: 0.05, snow: 0.8 }));
      // Le petit toit de l'avant-corps, les souches.
      b.move(0, 0, 0.09, () => b.turn(Math.PI / 2, () => { for (const s of slopes(0.24, 0.35, 0.605, 0.785)) tiles(b, s, { rows: 3, wide: 0.075, thick: 0.012, under: '#35424f', paint: () => b.use(WHITE, { tint: 1, vary: 0.05, snow: 1 }) }); }));
      for (const x of [-0.36, 0.36]) b.move(x, 0, -0.07, () => {
        b.use(BRICK, { vary: 0.02, snow: 0.3 });
        loft(b, sq(0.1, 0.075), [[0, 0.58], [0, 0.89], [0.012, 0.9], [0.012, 0.92]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.8 });
        loft(b, sq(0.1, 0.075), [[0.018, 0.918], [0.018, 0.936], [-0.01, 0.942]]);
        for (const q of [-0.024, 0.024]) b.use('#b8694a', { vary: 0.05, snow: 0.4 }).move(q, 0.936, 0, () => b.lathe([[0.022, 0], [0.017, 0.05], [0.022, 0.056], [0.013, 0.056], [0.012, 0.03]], 7));
      });
    });
    // Le kiosque à musique : le toit rayé au milieu de la cour.
    b.move(0, 0.04, 0.12, () => {
      cloth(b, kiosk4, 16, 5, (i) => striped(b)(i));
      teeth(b, kiosk4, 16, 0.06, (i) => striped(b)(i + 1));
      b.use(COPPER, { vary: 0.03, snow: 0.7 }).lathe([[0.026, 0.7], [0.034, 0.72], [0.012, 0.76], [0.024, 0.785], [0, 0.85]], 9);
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (let k = 0; k < 8; k++) around(b, (k + 0.5) / 8, 0.185, 0, () => { b.tube([[0, 0.08, 0], [0, 0.46, 0]], 0.0105, 4); b.tube([[0, 0.36, 0], [0, 0.44, 0.045]], 0.006, 3); });
      b.use(BRICK, { vary: 0.02, snow: 0.3 }).lathe([[0.215, 0], [0.215, 0.07]], 20);
      b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[0.215, 0.066], [0.232, 0.074], [0.232, 0.096], [0, 0.098]], 20);
      b.move(0, 0, 0.235, () => loft(b, oblong(0.16, 0.07, 0.008), [[0, -0.05], [0, 0.05]]));
      for (const y of [0.2]) for (let k = 0; k < 8; k++) if (k !== 7) { const [p, q] = [arc(0.185, y, 0.185, y)((k + 0.5) / 8, 0), arc(0.185, y, 0.185, y)((k + 1.5) / 8, 0)]; b.use(IRON, { vary: 0, snow: 0.3 }).tube([p, q], 0.006, 3); }
    });
  },
  trade(b) {
    // L'entrée : deux piles de pierre, un arc, la porte ronde, un écu d'émail de chaque côté.
    b.move(0, 0, GATE, () => {
      b.use(BRICK, { vary: 0.012, snow: 0.2 }).move(0, -0.1, 0, () => b.slab(arch(0.38, 0.57, 10), 0.09));
      b.use(DRESSED, { vary: 0.02, snow: 0.6 });
      for (let k = 0; k < 9; k++) { const a = ((k + 0.5) / 9) * Math.PI; b.move(Math.cos(a) * 0.19, 0.28 + Math.sin(a) * 0.19, 0, () => b.roll(a - Math.PI / 2, () => b.box(0.064, 0.05, 0.12, { bevel: 0, middle: true, taper: 1.12, taperZ: 1 }))); }
      for (const s of [-1, 1]) b.move(s * 0.255, 0, 0, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, sq(0.17, 0.14), [[0, 0.05], [0, 0.42]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        for (const y of [0.1, 0.345]) loft(b, sq(0.17, 0.14), [[0, y], [0.007, y + 0.004], [0.007, y + 0.026], [0, y + 0.03]], false);
        loft(b, sq(0.17, 0.14), [[0.015, -0.3], [0.015, 0.055], [0, 0.065]], false);
        loft(b, sq(0.17, 0.14), [[0, 0.41], [0.02, 0.425], [0.02, 0.45], [-0.04, 0.478]]);
        lit(b, '#ffd083');
        b.move(0, 0.475, 0, () => b.lathe([[0.022, 0], [0.036, 0.06]], 6, { smooth: false }));
        b.use(COPPER, { snow: 0.5, vary: 0.02 }).move(0, 0.53, 0, () => b.lathe([[0.046, 0], [0.02, 0.034], [0.008, 0.04], [0, 0.065]], 8));
        b.move(0, 0.235, 0.074, () => { b.pitch(Math.PI / 2, () => { b.use(IRON, { vary: 0, snow: 0.2 }).lathe([[0, -0.004], [0.097, -0.002], [0.1, 0.008], [0.088, 0.014]], 18); b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.088, 0.012], [0.055, 0.022]], 18); b.use('#fff4dd', { vary: 0, snow: 0.2 }).lathe([[0.055, 0.022], [0.03, 0.028]], 18); brass(b); b.lathe([[0.031, 0.026], [0.024, 0.042], [0, 0.048]], 12); }); });
      });
      b.move(0, 0.05, 0.05, () => roundDoor(b, 0.13, { frame: DRESSED, sill: DRESSED, metal: '#d9a441', step: 0.1 }));
    });
    b.move(-0.5, 0.043, 0.25, () => b.turn(0.4, () => cannon(b)));
    b.move(-0.6, 0.035, 0.05, () => { b.use('#3d4a52', { vary: 0.04, snow: 0.4 }); for (const [x, y, z] of [[-0.03, 0.026, -0.018], [0.03, 0.026, -0.018], [0, 0.026, 0.034], [0, 0.07, 0]]) b.move(x, y, z, () => b.ball(0.03, 0.03, 0.03)); });
    b.move(0.61, 0.035, 0.27, () => b.turn(-0.2, () => standard(b, 1.08, '#efe2c8', () => { brass(b); b.ball(0.03, 0.03, 0.03); b.lathe([[0.012, 0.025], [0.02, 0.045], [0, 0.11]], 6); })));
  },
  decor(b) {
    // Les tambours de la fanfare, les buis taillés, les becs de gaz.
    b.move(0.3, 0.043, 0.36, () => { drumkit(b, 0.062, 0.075); b.use(WOOD_PALE).tube([[-0.03, 0.08, 0.01], [0.05, 0.084, 0.03]], 0.005, 3); });
    for (const x of [-0.46, 0.46]) b.move(x, 0.03, BZ4 + BD4 / 2 + 0.075, () => { b.use('#c08265', { vary: 0.03, snow: 0.3 }).lathe([[0.026, 0], [0.036, 0.055]], 8); shrub(b, 0, 0.09, 0, 0.045, 8, '#4f8a45', '#a4c95a', 1); });
    for (const s of [-1, 1]) gaslight(b, s * 0.5, -0.2, 0.28);
  },
};

// ---------------------------------------------- 5 : le dôme et la fusée

/** Une fusée de foire, rayée, le pied en y = 0. */
function rocket(b: Builder): void {
  const line: Flat[] = [[0.05, 0.03], [0.074, 0.12], [0.088, 0.22], [0.092, 0.33], [0.086, 0.44], [0.07, 0.55], [0.046, 0.64], [0.02, 0.71], [0, 0.735]];
  gores(b, line, 16, (_, j) => (j === 0 ? b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }) : j === 1 || j === 3 || j >= 6 ? team(b, 0) : cream(b, 0)));
  b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0, 0.02], [0.05, 0.01], [0.056, 0.03], [0.05, 0.04]], 12);
  b.lathe([[0.008, 0.725], [0.005, 0.8], [0, 0.8]], 5);
  lit(b, '#ffd98a');
  b.move(0, 0.8, 0, () => b.ball(0.014, 0.014, 0.014, { detail: 0 }));
  for (let k = 0; k < 3; k++) around(b, k / 3 + 1 / 6, 0, 0, () => b.turn(-Math.PI / 2, () => { team(b, 0); b.slab([[0.05, 0.24], [0.06, 0.05], [0.125, -0.02], [0.16, -0.02], [0.15, 0.06], [0.1, 0.17]], 0.016); b.use(MINT, { vary: 0, snow: 0.3 }).move(0.142, -0.02, 0, () => b.ball(0.016, 0.024, 0.016, { detail: 0 })); }));
  b.move(0, 0.34, 0.09, () => b.pitch(0.06, () => { b.use(SHELLAC, { vary: 0, snow: 0 }); b.move(0, -0.036, 0, () => plate(b, disc(0.036, 0, 14), 0.01)); lit(b, SEA, 1); b.move(0, -0.026, 0.0115, () => b.face(disc(0.026, 0, 14).map(([x, y]): Vec3 => [x, y, 0]))); }));
}
/** Le culbuto : on le frappe, il revient, il sourit. */
function wobbler(b: Builder, s: number, color: string, lean: number): void {
  b.size(s, s, s, () => b.roll(lean, () => {
    const line: Flat[] = [[0, 0], [0.05, 0.008], [0.088, 0.045], [0.1, 0.1], [0.092, 0.16], [0.075, 0.215], [0.074, 0.255], [0.073, 0.29], [0.064, 0.318], [0.04, 0.35], [0, 0.362]];
    gores(b, line, 14, (_, j) => (j < 3 ? b.use(color, { vary: 0, snow: 0.2 }) : j === 3 ? b.use(SHELLAC, { vary: 0, snow: 0.2 }) : j < 6 ? team(b, 0) : j < 8 ? b.use('#ffdfae', { vary: 0, snow: 0.2 }) : b.use(color, { vary: 0, snow: 0.6 })));
    for (const q of [-1, 1]) b.use('#3a2a22', { snow: 0, vary: 0 }).move(q * 0.026, 0.292, 0.063, () => b.ball(0.009, 0.013, 0.006, { detail: 0 }));
    b.use('#c9543c', { snow: 0, vary: 0 }).tube([[-0.024, 0.266, 0.068], [0, 0.256, 0.071], [0.024, 0.266, 0.068]], 0.005, 4);
  }));
}
const [DZ5, DR5] = [-0.27, 0.5];
const dome5: Flat[] = [[DR5, 0.2], [0.485, 0.27], [0.445, 0.345], [0.375, 0.42], [0.28, 0.48], [0.17, 0.522]];
const fort5: Scheme = {
  base(b) {
    plaza(b, FORT, TERRAZZO, '#93b24d', 8, 0.9);
    arena(b, 0.3, 0.32, '#f0e2c2', () => b.use(MINT, { vary: 0, snow: 0.5 }));
    b.move(0, 0, DZ5, () => b.use(SHELLAC, { vary: 0.01, snow: 0.5 }).lathe([[0.55, -0.2], [0.55, 0.05], [0.535, 0.065], [0.5, 0.07]], 32));
  },
  walls(b) {
    b.move(0, 0, DZ5, () => {
      // La jupe du dôme : verre, teck, menthe, entre des ailettes.
      const n = 28;
      for (let k = 0; k < n; k++) {
        if (k < 3 || k > n - 4) continue;
        const kind = [1, 2, 0, 1, 3, 0, 2, 0][k % 8];
        b.use([SEA, TEAK, MINT, LAMP][kind], { vary: 0.03, snow: 0, glow: kind === 3 ? 2 : kind ? 0 : 1 });
        strip(b, arc(0.485, 0.06, 0.485, 0.2, k / n, (k + 1) / n), 1);
        around(b, k / n, 0.487, 0.06, () => { b.use(SHELLAC, { vary: 0, snow: 0.2 }); b.box(0.014, 0.14, 0.024, { bevel: 0 }); });
      }
      b.use(SHELLAC, { vary: 0, snow: 0.8 }).lathe([[0.485, 0.17], [0.53, 0.182], [0.54, 0.196], [0.53, 0.21], [0.49, 0.216]], 32);
    });
    // L'enceinte : un muret d'émail, des pastilles de couleur.
    for (const [u0, u1] of [[GAP + 0.01, 0.99 - GAP]]) {
      b.use(SHELLAC, { vary: 0.01, snow: 0.7 });
      curtain(b, 0.845, 0.045, -0.2, 0.19, u0, u1, 40);
      b.use(MINT, { vary: 0, snow: 0.8 });
      curtain(b, 0.853, 0.061, 0.186, 0.206, u0, u1, 40);
      for (let k = 0; k < 28; k++) { const u = lerp(u0, u1, (k + 0.5) / 28); for (const side of [0, 1]) around(b, u, side ? 0.798 : 0.846, 0.055, () => b.turn(side ? Math.PI : 0, () => { b.use([WHITE, MUSTARD, SEA, TEAK][k % 4], { tint: k % 4 ? 0 : 1, vary: 0, snow: 0.1 }); if (!side) plate(b, disc(0.047, 0, 12), 0.006); else if (k < 8 || k > 19) b.face(disc(0.047, 0, 10).map(([x, y]): Vec3 => [x, y, 0.004])); })); }
    }
  },
  roof(b) {
    b.move(0, 0, DZ5, () => {
      gores(b, dome5, 32, (i, j) => (j === 0 || (j === 1 && (i >> 1) % 2 === 0) ? b.use(SHELLAC, { vary: 0.005, snow: 0.9 }) : (i >> 1) % 2 ? team(b, 0) : cream(b, 0)));
      b.use(SHELLAC, { vary: 0, snow: 0.8 }).lathe([[0.18, 0.512], [0.185, 0.53], [0.18, 0.55], [0.16, 0.555]], 24);
      b.use(MINT, { vary: 0.01, snow: 0.9 }).lathe([[0.165, 0.55], [0.155, 0.59], [0.115, 0.63], [0.05, 0.655], [0, 0.66]], 22);
      brass(b, CHROME);
      b.lathe([[0.045, 0.652], [0.012, 0.68], [0.009, 0.78], [0, 0.78]], 8);
      b.move(0, 0.84, 0, () => starburst(b, 0.09, 12));
      // Le portail du hangar, ses deux battants glissés de côté.
      b.use(SHELLAC, { vary: 0, snow: 0.6 }).move(0, 0.05, 0.42, () => b.slab(arch(0.46, 0.36, 12), 0.2));
      b.move(0, 0.055, 0.521, () => {
        b.use(DARK, { snow: 0, vary: 0 }).face(arch(0.36, 0.29, 12).map(([x, y]): Vec3 => [x, y, 0.002]));
        lit(b, LAMP);
        for (const x of [-0.1, 0, 0.1]) b.move(x, 0.02, 0.004, () => b.face(box(0.05, 0.18 - Math.abs(x) * 0.5).map(([p, q]): Vec3 => [p, q, 0])));
        for (const s of [-1, 1]) b.move(s * 0.125, 0, 0.006, () => {
          const leaf = Array.from({ length: 7 }, (_, k): Flat => { const a = (k / 6) * (Math.PI / 2); return [s * Math.cos(a) * 0.17, 0.11 + Math.sin(a) * 0.17]; });
          const line: Flat[] = [[0, 0], [s * 0.17, 0], ...leaf];
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 });
          b.move(0, 0, 0.006, () => b.slab(s > 0 ? line : [...line].reverse(), 0.012));
          b.use(SHELLAC, { vary: 0, snow: 0.1 });
          for (const y of [0.05, 0.11]) b.face(box(0.14, 0.02, s * 0.078, y).map(([p, q]): Vec3 => [p, q, 0.0135]));
        });
        b.use(CHROME, { glow: 1, vary: 0 }).tube([[-0.3, -0.002, 0.03], [0.3, -0.002, 0.03]], 0.006, 4);
      });
    });
  },
  trade(b) {
    // L'entrée : une voûte d'émail, un toit plié, un écu de chrome sur chaque aile penchée.
    b.move(0, 0, GATE, () => {
      b.use(SHELLAC, { vary: 0, snow: 0.5 }).move(0, -0.1, 0, () => b.slab(arch(0.37, 0.52, 12), 0.08));
      for (const s of [-1, 1]) {
        b.use(SHELLAC, { vary: 0, snow: 0.6 }).slab((s > 0 ? [[0.16, -0.2], [0.34, -0.2], [0.365, 0.425], [0.19, 0.425]] : [[-0.34, -0.2], [-0.16, -0.2], [-0.19, 0.425], [-0.365, 0.425]]) as Flat[], 0.07);
        b.move(s * 0.265, 0.24, 0.036, () => b.pitch(Math.PI / 2, () => {
          b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).lathe([[0, -0.004], [0.098, -0.002], [0.103, 0.01], [0.09, 0.017]], 20);
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.09, 0.014], [0.056, 0.024]], 20);
          b.use(MINT, { vary: 0, snow: 0.2 }).lathe([[0.056, 0.024], [0.034, 0.029]], 18);
          lit(b, LAMP);
          b.lathe([[0.035, 0.026], [0.026, 0.042], [0, 0.046]], 12);
        }));
      }
      const fold: Spot = (u, v) => { const k = u * 6; const z = Math.abs((k % 2) - 1); return [(u - 0.5) * 0.8, 0.425 + (1 - z) * 0.06, lerp(0.085, -0.06, v)]; };
      shell(b, fold, 6, 1, 0.014, (i) => (i % 4 < 2 ? team(b, 0) : cream(b, 0)), () => b.use(TEAK, { vary: 0.03, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.6 }));
      b.move(0, 0.05, 0.042, () => roundDoor(b, 0.13, { frame: MINT, sill: SHELLAC, step: 0.1, leaf: porthole(b, 0.13, () => b.use(SHELLAC, { vary: 0, snow: 0 }), () => lit(b, LAMP)) }));
    });
    // La fusée dans son puits.
    b.move(0.47, 0, 0.27, () => {
      b.use(SHELLAC, { vary: 0, snow: 0.5 }).lathe([[0.185, 0.02], [0.185, 0.075], [0.17, 0.09], [0.135, 0.09], [0.13, 0.05]], 24);
      gores(b, [[0.187, 0.03], [0.187, 0.07]], 24, (i) => (i % 2 ? b.use('#3b3836', { vary: 0, snow: 0.1 }) : b.use(MUSTARD, { vary: 0, snow: 0.2 })));
      b.use('#3a332e', { snow: 0 }).lathe([[0.132, 0.052], [0, 0.05]], 18);
      b.move(0, 0.07, 0, () => b.size(1.12, 1.12, 1.12, () => rocket(b)));
    });
    b.move(-0.36, 0.03, 0.24, () => b.turn(0.35, () => wobbler(b, 1.05, MINT, 0.1)));
    b.move(-0.5, 0.03, 0.4, () => b.turn(0.5, () => wobbler(b, 0.82, MUSTARD, -0.14)));
    b.move(-0.62, 0.03, 0.1, () => b.turn(0.2, () => standard(b, 1.1, SHELLAC, () => { lit(b, '#ffd98a'); b.ball(0.03, 0.03, 0.03); })));
  },
  decor(b) {
    // Un sac de frappe à ressort, des agaves, des lampes boules.
    for (const [x, z, s] of [[0.66, -0.1, 0.1], [-0.68, -0.14, 0.11], [0.26, 0.55, 0.07]]) agave(b, x, 0.03, z, s, 10);
    for (const [x, z] of [[-0.24, 0.62], [0.63, 0.06]]) b.move(x, 0.03, z, () => { b.use(TEAK, { vary: 0.02 }).tube([[0, -0.03, 0], [0, 0.17, 0]], 0.009, 5); lit(b, '#ffe0a0', 3); b.move(0, 0.2, 0, () => b.ball(0.036, 0.036, 0.036)); });
    for (const [u, s] of [[0.36, 0.05], [0.44, 0.045], [0.6, 0.055]]) shrub(b, Math.sin(u * TAU) * 0.74, 0.05, Math.cos(u * TAU) * 0.74, s, 8, '#6b9f49', '#c6de84');
  },
};

// ------------------------------------- 6 : le cloître et son bouclier de lumière

const fort6: Scheme = {
  base(b) {
    plaza(b, FORT, '#ede3d3', '#8fb552', 9, 0.95);
    ceramic(b);
    b.lathe([[0.85, -0.2], [0.85, 0.045], [0.835, 0.06], [0.8, 0.062]], 36);
    b.use('#d8a76c', { vary: 0.03, snow: 0.3 }).lathe([[0.81, 0.06], [0.52, 0.062], [0.51, 0.05]], 32);
    // Le jardin de la cour, un cercle d'or où l'on s'entraîne.
    b.use('#9cc25c', { vary: 0.02, snow: 0.9 }).lathe([[0.515, 0.045], [0.28, 0.05]], 28);
    b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 }).lathe([[0.285, 0.046], [0.28, 0.058], [0.268, 0.058]], 28);
    team(b, 0);
    b.lathe([[0.268, 0.058], [0.215, 0.0575]], 28);
    b.use('#f3ead9', { vary: 0.01, snow: 0.8 }).lathe([[0.217, 0.0565], [0, 0.058]], 24);
  },
  walls(b) {
    const [u0, u1] = [0.055, 0.945];
    ceramic(b);
    curtain(b, 0.82, 0.04, 0.05, 0.36, u0, u1, 36);
    for (let k = 0; k < 8; k++) around(b, lerp(0.14, 0.86, k / 7), 0.821, 0.14, () => { honey(b); plate(b, disc(0.062, 0, 16), 0.012); lit(b, k % 3 === 1 ? LAMP : AQUA, k % 3 === 1 ? 2 : 1); b.move(0, 0.013, 0.0135, () => b.face(disc(0.049, 0, 16).map(([x, y]): Vec3 => [x, y, 0]))); });
    // L'arcade : des tiges de porcelaine qui s'ouvrent en corolle.
    const n = 13;
    for (let k = 0; k < n; k++) around(b, lerp(0.085, 0.915, k / (n - 1)), 0.545, 0.055, () => { ceramic(b); b.lathe([[0.028, 0], [0.014, 0.04], [0.018, 0.22], [0.062, 0.315]], 8); });
  },
  roof(b) {
    // Le toit en anneau : dehors un jardin suspendu, dedans le collier d'émail.
    const [u0, u1] = [0.039, 0.961];
    ceramic(b);
    strip(b, arc(0.515, 0.362, 0.505, 0.385, u1, u0), 40);
    b.use(HONEY, { vary: 0.03, snow: 0 });
    strip(b, arc(0.82, 0.352, 0.515, 0.362, u1, u0), 36);
    strip(b, arc(0.505, 0.385, 0.715, 0.47, u1, u0), 44, 1, (i) => (i % 2 ? ceramic(b) : team(b, 0)));
    for (let k = 0; k < 44; k++) {
      const s = arc(0.505, 0.385, 0.715, 0.47, u1, u0);
      const [p, m, q] = [over(s, k / 44, 0, 0.002), over(s, (k + 0.5) / 44, 0, 0.002), over(s, (k + 1) / 44, 0, 0.002)];
      const tip: Vec3 = [m[0] * 0.985, m[1] - 0.055, m[2] * 0.985];
      if (k % 2) ceramic(b); else team(b, 0);
      b.face([p, tip, q]).face([q, tip, p]);
    }
    b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 });
    b.tube(Array.from({ length: 41 }, (_, k) => arc(0.715, 0.474, 0.715, 0.474, u0, u1)(k / 40, 0)), 0.009, 4);
    ceramic(b);
    strip(b, arc(0.86, 0.36, 0.86, 0.4, u0, u1), 40);
    strip(b, arc(0.86, 0.4, 0.835, 0.405, u0, u1), 40);
    strip(b, arc(0.82, 0.352, 0.86, 0.36, u0, u1), 36);
    b.use('#8db655', { vary: 0.03, snow: 0.9 });
    strip(b, arc(0.835, 0.4, 0.715, 0.468, u0, u1), 40);
    for (let k = 0; k < 19; k++) { const u = lerp(0.075, 0.925, (k + 0.5) / 19); const r = 0.782 + ((k * 7) % 5) * 0.007; shrub(b, Math.sin(u * TAU) * r, 0.44, Math.cos(u * TAU) * r, 0.042 + b.random() * 0.018, 8, k % 3 ? '#84b451' : '#8dbb8c', k % 3 ? '#b9d873' : '#c5dcaf', 0.75); }
    for (const [u, s] of [[u0, 1], [u1, -1]]) around(b, u, 0, 0, () => { ceramic(b); const line: Vec3[] = [[0, 0.354, 0.515], [0, 0.354, 0.86], [0, 0.405, 0.86], [0, 0.472, 0.715], [0, 0.386, 0.505]]; b.face(s > 0 ? line : line.reverse()); });
  },
  trade(b) {
    // La porte sous sa coque, gardée par deux boucliers posés sur le mur.
    b.move(0, 0, 0.62, () => {
      const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.03; const r = lerp(0.29, 0.265, v); return [-Math.sin(a) * r, 0.055 + Math.cos(a) * (r + 0.12), lerp(0.2, -0.13, v) - Math.cos(a) * 0.03 * (1 - v)]; };
      shell(b, hood, 14, 3, 0.026, (i, j) => (j === 1 && i > 1 && i < 12 ? (i % 2 ? team(b, 0) : cream(b, 0)) : ceramic(b)), () => honey(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 }));
      ceramic(b);
      b.move(0, 0.05, 0.055, () => b.slab(arch(0.5, 0.33, 12), 0.05));
      b.move(0, 0.06, 0.085, () => roundDoor(b, 0.135, { frame: HONEY, sill: HONEY, deep: 0.03, step: 0.13, leaf: porthole(b, 0.135, () => b.use(GOLD, { glow: 1, vary: 0, snow: 0 }), () => lit(b, AQUA, 3)) }));
    });
    for (const s of [-1, 1]) around(b, s * 0.085, 0.832, 0.225, () => b.pitch(-0.1, () => b.pitch(Math.PI / 2, () => {
      honey(b);
      b.lathe([[0.1, -0.02], [0.122, 0.002]], 20);
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.12, -0.002], [0.128, 0.004], [0.122, 0.012], [0.112, 0.012]], 20);
      team(b, 0);
      b.lathe([[0.114, 0.01], [0.07, 0.028]], 20);
      cream(b, 0);
      b.lathe([[0.07, 0.028], [0.036, 0.036]], 18);
      lit(b, AQUA, 3);
      b.lathe([[0.037, 0.034], [0.028, 0.05], [0, 0.056]], 12);
    })));
    // Le bouclier d'énergie : un filet de lumière, deux nappes d'arcs qui se croisent du toit jusqu'à l'anneau.
    const n = 9;
    const arcOf = (k: number, way: number, f: number): Vec3 => { const a = f * 1.17; const t = ((k + 0.5) / n + way * f * (1.5 / n)) * TAU; return [Math.sin(t) * 0.705 * Math.cos(a), 0.49 + 0.62 * Math.sin(a), Math.cos(t) * 0.705 * Math.cos(a)]; };
    for (let k = 0; k < n; k++) {
      lit(b, AQUA, 3);
      for (const way of [-1, 1]) b.tube(Array.from({ length: 8 }, (_, j) => arcOf(k, way, j / 7)), 0.0065, 3);
      for (const f of [1 / 3, 2 / 3]) b.move(...arcOf(k, 1, f), () => b.ball(0.017, 0.017, 0.017, { detail: 0 }));
      around(b, (k + 0.5) / n, 0.705, 0.468, () => { b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.03, 0], [0.022, 0.024], [0, 0.03]], 8); });
    }
    b.move(0, 1.06, 0, () => halo(b, 0.27, 0.045, 18));
    lit(b, AQUA, 3);
    b.move(0, 1.12, 0, () => b.ball(0.075, 0.085, 0.075, { detail: 2 }));
    b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, 1.12, 0, () => { b.lathe([[0.077, -0.01], [0.086, 0], [0.077, 0.01]], 18); for (let k = 0; k < 4; k++) around(b, k / 4, 0, 0, () => b.tube([[0, 0, 0.08], [0, -0.03, 0.245]], 0.006, 4)); });
    b.move(-0.42, 0.04, 0.26, () => b.turn(0.2, () => standard(b, 0.98, HONEY, () => { b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.02, 0], [0.012, 0.02], [0.022, 0.04], [0, 0.12]], 8); })));
  },
  decor(b) {
    // L'exercice : des anneaux à traverser, chacun sur sa tige, une balle qui danse sur un souffle de lumière.
    honey(b);
    for (const [x, y, z, r] of [[-0.12, 0.2, 0.03, 0.1], [0.13, 0.26, -0.06, 0.085]]) b.tube([[x, 0.05, z], [x, y - r, z]], [0.014, 0.008], 6);
    lit(b, AQUA, 3);
    b.move(0.01, 0.056, 0.13, () => b.lathe([[0.05, 0], [0.036, 0.012], [0, 0.014]], 14));
    for (const [x, y, z, r, a] of [[-0.12, 0.2, 0.03, 0.1, 0.5], [0.13, 0.26, -0.06, 0.085, -0.5]]) b.move(x, y, z, () => b.turn(a, () => b.pitch(Math.PI / 2, () => { team(b, 0); b.lathe([[r - 0.014, -0.01], [r, -0.012], [r + 0.004, 0], [r, 0.012], [r - 0.014, 0.01], [r - 0.014, -0.01]], 18); })));
    b.use(CERAMIC, { vary: 0, snow: 0.4 }).move(0.01, 0.17, 0.13, () => b.ball(0.045, 0.045, 0.045));
    lit(b, AMBER, 3);
    b.move(0.01, 0.17, 0.13, () => b.lathe([[0.045, -0.006], [0.049, 0], [0.045, 0.006]], 14));
    for (const [x, z, s] of [[-0.3, -0.22, 0.07], [0.31, -0.18, 0.075], [0.0, -0.38, 0.08], [0.36, 0.14, 0.06]]) shrub(b, x, 0.08, z, s, 9, '#6b9f49', '#c6de84');
    blooms(b, 12, (k) => [Math.sin(k * 2.4) * 0.4, 0.09 + (k % 3) * 0.012, Math.cos(k * 2.4) * 0.36], 0.016, ['#ffffff', '#ffb6c9', '#ffe3a0']);
    for (let k = 0; k < 2; k++) b.use(k % 2 ? HONEY : '#d8a76c', { vary: 0.04, snow: 0.6 }).move(0, 0.03, 0.845 + k * 0.03, () => b.box(0.34 - k * 0.03, 0.016, 0.028, { bevel: 0 }));
  },
};

/** Les plans, part par part : de quoi en tirer une version par terrain. */
export const SCHEMES: Record<string, Scheme> = {
  'make:camp@2': camp2,
  'make:camp@3': camp3,
  'make:camp@4': camp4,
  'make:camp@5': camp5,
  'make:camp@6': camp6,
  'make:barracks@2': fort2,
  'make:barracks@3': fort3,
  'make:barracks@4': fort4,
  'make:barracks@5': fort5,
  'make:barracks@6': fort6,
};
export const ARMS: Record<string, () => MeshData> = Object.fromEntries(Object.entries(SCHEMES).map(([name, plan], k) => [name, () => raise(3032 + k, plan)]));
