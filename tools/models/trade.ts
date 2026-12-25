import { along, basket, BONE, CLAY, cloth, cover, cream, CREAM, crown, drystone, ground, heap, HIDE, jar, knot, ladder, over, pan, pegs, pennon, pile, pole, ridgecap, ring, rock, ROPE, sheaf, TAU, team, WHITE, wattle, type Spot, type Stage } from './buildings.ts';
import { STONE, WOOD, WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import { lerp, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, type MeshData } from './lib/engine/mesh.ts';
import { joint, Rig } from './rig.ts';

/**
 * Le commerce : le marché, les comptoirs neutres, les convois des six époques et la monnaie.
 * Un convoi regarde +z, le sens de sa marche, et porte la couleur du joueur (`tint: 1`) sur sa bâche ou sa voile.
 * Les bateaux ont leur ligne d'eau à y = 0.
 */

export const BRASS = '#e0a83c';
export const BRONZE = '#c98345';
const COPPER = '#d9824a';
export const IRON = '#565a60';
export const CHROME = '#dfe7ec';
const INDIGO = '#3b3d66';
const ECRU = '#efe2c6';
const SACK = '#dcc39a';
export const LAMP = '#ffc257';
const COWRIE = '#fff3e0';

export const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);
export const both = (draw: (s: number) => void): void => { for (const s of [-1, 1]) draw(s); };

// ------------------------------------------------------------ formes

/** Une boule presque carrée : les tôles rondes, les ballots pleins. */
function pillow(b: Builder, x: number, y: number, z: number, rx: number, ry: number, rz: number, detail = 2, p = 4): void {
  b.move(x, y, z, () => b.ball(rx, ry, rz, { detail, shape: (v) => (Math.abs(v[0]) ** p + Math.abs(v[1]) ** p + Math.abs(v[2]) ** p) ** (-1 / p) }));
}
/** Une bâche sur ses arceaux : `u` va de gauche à droite, `v` de l'avant (`z1`) à l'arrière (`z0`). `close` la rabat à ses bouts. */
export const tilt = (w: number, y: number, h: number, z0: number, z1: number, o: { close?: number; full?: number; lift?: number } = {}): Spot => (u, v) => {
  const { close = 0, full = 0.75, lift = 0 } = o;
  const e = close ? Math.max(0.04, Math.sin(Math.min(1, Math.max(0, v)) * Math.PI)) ** close : 1;
  const a = u * Math.PI;
  return [-Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** full * w * (0.8 + 0.2 * e), y + Math.max(0, Math.sin(a)) ** full * h * e + lift * (1 - v) ** 3, lerp(z1, z0, v)];
};
/** Une bâche dont on ne voit le dessous qu'à ses deux bouts, sur `front` et `back` rangs. */
function sheet(b: Builder, roof: Spot, nu: number, nv: number, paint: (i: number, j: number) => void, front = 0, back = 0): void {
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const quad = [roof(i / nu, j / nv), roof((i + 1) / nu, j / nv), roof((i + 1) / nu, (j + 1) / nv), roof(i / nu, (j + 1) / nv)];
    paint(i, j);
    b.face(quad);
    if (j < front || j >= nv - back) { paint(i, j); b.face(quad.reverse(), 0.86); }
  }
}
/** Le pan d'étoffe qui ferme une bâche à l'arrière. */
const shut = (b: Builder, roof: Spot, n: number): void => void b.face(seq(n).map((u) => roof(u, 1)), 0.92);
/** Une corde passée par-dessus une bâche. */
const lashing = (b: Builder, roof: Spot, v: number, r = 0.007, lift = 0.006): void => void b.use(ROPE, { snow: 0.3 }).tube(seq(8).map((u) => over(roof, u, v, lift)), r, 4);

export function sack(b: Builder, x: number, y: number, z: number, s = 1, color = SACK): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.05, snow: 0.6 }).lathe([[0.07, 0], [0.092, 0.05], [0.074, 0.125], [0.026, 0.155], [0.046, 0.188], [0, 0.18]], 8);
    b.use(ROPE).move(0, 0.148, 0, () => b.lathe([[0.026, 0], [0.036, 0.007], [0.026, 0.015]], 6));
  }));
}
/** Un ballot d'étoffe, deux cordes autour. */
export function bale(b: Builder, x: number, y: number, z: number, yaw: number, [w, h, d]: Vec3, color: string, rope = '#8a6a3c'): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    b.use(color, { vary: 0.04, snow: 0.7 }).box(w, h, d, { bevel: Math.min(w, h, d) * 0.22 });
    b.use(rope, { snow: 0.3 });
    for (const q of [-0.26, 0.26]) b.move(q * w, -0.003, 0, () => b.box(0.013, h + 0.008, d + 0.008, { bevel: 0 }));
    b.move(0, -0.003, 0, () => b.box(w + 0.008, h + 0.006, 0.013, { bevel: 0 }));
  }));
}
export function crate(b: Builder, x: number, y: number, z: number, s: number, yaw = 0, color = WOOD, slat = WOOD_PALE): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    b.use(color, { vary: 0.05, snow: 0.6 }).box(s * 0.94, s * 0.94, s * 0.94, { bevel: 0 });
    b.use(slat, { vary: 0.07, snow: 0.7 });
    for (const h of [0, 0.8]) b.move(0, h * s, 0, () => b.box(s, s * 0.2, s, { bevel: 0 }));
    for (const q of [-1, 1]) b.move(q * s * 0.4, 0, 0, () => b.box(s * 0.16, s * 0.99, s * 1.01, { bevel: 0 }));
  }));
}
export function keg(b: Builder, x: number, y: number, z: number, r: number, h: number, color = WOOD, hoop = IRON): void {
  b.move(x, y, z, () => {
    b.use(color, { vary: 0.05, snow: 0.6 }).lathe([[r * 0.84, 0], [r, h * 0.35], [r, h * 0.65], [r * 0.84, h]], 8, { smooth: false });
    b.use(mix(color, '#3a2618', 0.35), { snow: 0.6 }).move(0, h * 0.95, 0, () => b.lathe([[r * 0.84, 0], [0, 0.001]], 8));
    b.use(hoop, { snow: 0.3 });
    for (const f of [0.2, 0.72]) b.move(0, h * f, 0, () => b.lathe([[r * 0.98, 0], [r * 1.03, h * 0.08]], 8));
  });
}
/** Un tapis ou une couverture en rouleau, couché le long de x. */
export function rolled(b: Builder, x: number, y: number, z: number, yaw: number, long: number, r: number, color: string, band: string): void {
  b.move(x, y + r, z, () => b.turn(yaw, () => b.roll(Math.PI / 2, () => {
    b.use(color, { vary: 0.03, snow: 0.6 }).move(0, -long / 2, 0, () => b.lathe([[0, 0], [r, 0.001], [r, long - 0.001], [0, long]], 7));
    for (const q of [-0.3, 0.3]) b.use(band, { vary: 0.03, snow: 0.5 }).move(0, q * long - 0.012, 0, () => b.lathe([[r, 0], [r * 1.07, 0.003], [r * 1.07, 0.022], [r, 0.025]], 7));
  })));
}
/** Une lanterne pendue en `y` = 0. */
export function lantern(b: Builder, s = 1, metal = WOOD_DARK): void {
  b.size(s, s, s, () => {
    b.use(ROPE).tube([[0, 0, 0], [0, -0.035, 0]], 0.004, 3);
    b.use(metal, { snow: 0.6 }).move(0, -0.06, 0, () => b.lathe([[0.034, 0], [0.012, 0.022], [0, 0.028]], 7));
    b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, -0.118, 0, () => b.lathe([[0.02, 0], [0.03, 0.016], [0.03, 0.044], [0.022, 0.058]], 7));
    b.use(metal, { snow: 0.2 }).move(0, -0.13, 0, () => b.lathe([[0, 0], [0.026, 0.002], [0.026, 0.014]], 7));
  });
}

type Rim = { rim: string; hub: string; spoke?: string; spokes?: number; sides?: number };
/** Une roue dont l'essieu suit x ; sans rais, elle est pleine. */
export function wheel(b: Builder, x: number, y: number, z: number, r: number, w: number, o: Rim): void {
  const { rim, hub, spoke = rim, spokes = 0, sides = 14 } = o;
  b.move(x, y, z, () => b.roll(Math.PI / 2, () => {
    const t = Math.max(0.016, r * 0.17);
    b.use(rim, { vary: 0.02, snow: 0.3 });
    if (spokes) b.lathe([[r - t, -w / 2], [r, -w / 2], [r, w / 2], [r - t, w / 2], [r - t, -w / 2]], sides, { smooth: false });
    else b.lathe([[0, -w / 2], [r, -w / 2], [r, w / 2], [0, w / 2]], sides, { smooth: false });
    for (let k = 0; k < spokes; k++) b.use(spoke, { vary: 0.05, snow: 0.2 }).turn(((k + 0.5) / spokes) * TAU, () => b.move(0, 0, r * 0.5, () => b.box(r * 0.12, w * 0.55, r * 0.8, { bevel: 0, middle: true })));
    b.use(hub, { snow: 0.2 }).lathe([[0, -w * 0.95], [r * 0.2, -w * 0.85], [r * 0.2, w * 0.85], [0, w * 0.95]], 6, { smooth: false });
  }));
}

// ------------------------------------------------------------ bêtes

const stout = (p: number) => (v: Vec3): number => (Math.abs(v[0]) ** p + Math.abs(v[1]) ** p + Math.abs(v[2]) ** p) ** (-1 / p);
/** Où en est chaque patte dans la foulée : devant à droite, devant à gauche, derrière à droite, derrière à gauche. */
const PACED = [0.75, 0.25, 0.5, 0];
const TROT = [0, 0.5, 0.54, 0.04];
/** Quatre pattes, qui plient au genou. */
function legs(b: Builder, wide: number, deep: number, high: number, r: number, color: string, hoof: string, gait: readonly number[], sock = r * 1.2): void {
  [[-1, 1, 0.012], [1, 1, -0.01], [-1, -1, -0.01], [1, -1, 0.012]].forEach(([sx, sz, step], k) => {
    const hip: Vec3 = [sx * wide * 0.86, high * 1.2, sz * deep * 0.88];
    const knee: Vec3 = [sx * wide, high * 0.55, sz * deep + step * 0.3 - 0.004];
    joint(b, 'thigh', hip, () => {
      b.use(color, { vary: 0.02, snow: 0 }).tube([knee, hip], [r * 0.95, r * 1.6], 5);
      joint(b, 'shin', knee, () => {
        b.use(color, { vary: 0.02, snow: 0 }).tube([[sx * wide, 0.014, sz * deep + step], knee], [r * 0.85, r * 0.92], 5);
        b.move(knee[0], knee[1], knee[2], () => b.ball(r, r * 1.05, r, { detail: 0 }));
        b.use(hoof, { snow: 0 }).move(sx * wide, 0, sz * deep + step, () => b.lathe([[sock, 0], [r * 0.9, sock * 1.1]], 6));
      }, 0, gait[k]);
    }, 0, gait[k]);
  });
}
function eyes(b: Builder, x: number, y: number, z: number, r = 0.0095): void {
  both((s) => {
    b.use(WHITE, { snow: 0 }).move(s * x, y, z, () => b.ball(r, r * 1.2, r * 0.9, { detail: 0 }));
    b.use('#1d1512', { snow: 0 }).move(s * (x + 0.0025), y, z + 0.006, () => b.ball(r * 0.68, r * 0.95, r * 0.7, { detail: 0 }));
  });
}
/** Un bœuf trapu, de -0,17 à 0,25 le long de z. `gear` : ce qu'il a sur le dos. */
function ox(b: Builder, coat = '#a96a40', pale = '#f1dcbd', gear?: () => void): void {
  legs(b, 0.054, 0.095, 0.13, 0.023, mix(coat, '#5a3826', 0.25), '#4a3a32', PACED);
  joint(b, 'trunk', [0, 0.2, 0], () => {
    b.use(coat, { vary: 0.01, snow: 0.4 }).move(0, 0.205, 0, () => b.ball(0.084, 0.086, 0.15, { detail: 2, under: 0.86, shape: stout(2.7) }));
    b.move(0, 0.255, 0.075, () => b.ball(0.055, 0.045, 0.07));
    gear?.();
    joint(b, 'neck', [0, 0.225, 0.09], () => {
      b.use(coat, { vary: 0.01, snow: 0.4 }).tube([[0, 0.225, 0.09], [0, 0.236, 0.18]], [0.07, 0.047], 8);
      joint(b, 'head', [0, 0.236, 0.175], () => {
        b.use(coat, { vary: 0.01, snow: 0.4 }).move(0, 0.23, 0.2, () => b.pitch(0.45, () => b.ball(0.046, 0.046, 0.058)));
        eyes(b, 0.037, 0.242, 0.228);
        both((s) => {
          b.use(BONE, { snow: 0.2 }).tube([[s * 0.03, 0.262, 0.185], [s * 0.088, 0.274, 0.19], [s * 0.108, 0.33, 0.205]], [0.016, 0.013, 0.003], 5);
          joint(b, 'ear', [s * 0.036, 0.25, 0.175], () => b.use(mix(coat, '#5a3826', 0.2), { snow: 0.2 }).move(s * 0.064, 0.24, 0.175, () => b.roll(-s * 0.35, () => b.ball(0.03, 0.011, 0.016, { detail: 0 }))), s, 0.3 + s * 0.17);
        });
        // Il rumine : son mufle va de droite et de gauche.
        joint(b, 'jaw', [0, 0.203, 0.236], () => {
          b.use(pale, { snow: 0 }).move(0, 0.203, 0.236, () => b.ball(0.037, 0.03, 0.026));
          both((s) => b.use('#6b4438', { snow: 0 }).move(s * 0.015, 0.206, 0.259, () => b.ball(0.006, 0.007, 0.004, { detail: 0 })));
        });
      }, 0.09);
    }, 0.95);
    // La queue et son toupet.
    joint(b, 'tail', [0, 0.25, -0.145], () => {
      b.use(coat, { snow: 0.2 }).tube([[0, 0.25, -0.145], [0.01, 0.2, -0.175], [0.014, 0.12, -0.17]], [0.012, 0.008, 0.006], 4);
      b.use('#5a3826', { snow: 0.1 }).move(0.014, 0.1, -0.168, () => b.ball(0.014, 0.028, 0.014, { detail: 0 }));
    }, 1);
  });
}
/** Un renne : col de laine claire, grands bois. */
function deer(b: Builder, gear?: () => void): void {
  const coat = '#a37a58';
  legs(b, 0.046, 0.09, 0.15, 0.018, '#6d4f3b', '#33281f', TROT);
  joint(b, 'trunk', [0, 0.215, 0], () => {
    b.use(coat, { vary: 0.01, snow: 0.4 }).move(0, 0.222, 0, () => b.ball(0.068, 0.072, 0.138, { detail: 2, under: 0.9, shape: stout(2.4) }));
    gear?.();
    joint(b, 'tail', [0, 0.215, -0.13], () => b.use('#f3e6cf', { snow: 0.4 }).move(0, 0.206, -0.142, () => b.ball(0.026, 0.034, 0.022, { detail: 0 })), 0.5);
    joint(b, 'neck', [0, 0.225, 0.095], () => {
      b.use('#f3e6cf', { snow: 0.4 }).tube([[0, 0.215, 0.09], [0, 0.262, 0.145], [0, 0.31, 0.172]], [0.066, 0.058, 0.04], 8);
      b.use('#fff5e2', { snow: 0.4 }).move(0, 0.232, 0.142, () => b.pitch(-0.6, () => b.ball(0.046, 0.066, 0.04)));
      joint(b, 'head', [0, 0.315, 0.172], () => {
        b.use(coat, { snow: 0.2 }).move(0, 0.327, 0.192, () => b.pitch(0.5, () => b.ball(0.036, 0.037, 0.058)));
        b.use('#4a362b', { snow: 0 }).move(0, 0.3, 0.238, () => b.ball(0.021, 0.018, 0.018, { detail: 0 }));
        both((s) => {
          joint(b, 'ear', [s * 0.026, 0.338, 0.168], () => b.use(coat, { snow: 0.2 }).move(s * 0.05, 0.342, 0.165, () => b.roll(s * 0.35, () => b.ball(0.027, 0.01, 0.015, { detail: 0 }))), s, 0.3 + s * 0.17);
          b.use('#e9d3ab', { vary: 0.03, snow: 0.2 });
          b.tube([[s * 0.018, 0.35, 0.18], [s * 0.075, 0.4, 0.13], [s * 0.115, 0.47, 0.135], [s * 0.085, 0.545, 0.185]], [0.011, 0.01, 0.009, 0.003], 5);
          b.tube([[s * 0.045, 0.375, 0.158], [s * 0.05, 0.42, 0.225]], [0.008, 0.003], 4);
          b.tube([[s * 0.1, 0.44, 0.13], [s * 0.155, 0.485, 0.105]], [0.008, 0.003], 4);
          b.tube([[s * 0.113, 0.475, 0.137], [s * 0.15, 0.535, 0.16]], [0.008, 0.003], 4);
        });
        eyes(b, 0.03, 0.337, 0.214, 0.0085);
      }, 0.08);
    }, 1.5);
  });
}
/** Un cheval de trait, une couverture à la couleur du joueur sur le dos. `late` : son retard sur l'autre, en foulées. */
function horse(b: Builder, coat: string, mane: string, nod = 0, late = 0, gear?: () => void): void {
  legs(b, 0.045, 0.1, 0.165, 0.019, coat, CREAM, TROT.map((g) => g + late), 0.03);
  joint(b, 'trunk', [0, 0.23, 0], () => {
    b.use(coat, { vary: 0.01, snow: 0.4 }).move(0, 0.24, 0, () => b.ball(0.066, 0.068, 0.148, { detail: 2, under: 0.88, shape: stout(2.4) }));
    sheet(b, (u, v) => [-Math.cos(0.35 + u * 2.44) * 0.073, 0.24 + Math.sin(0.35 + u * 2.44) * 0.075, 0.055 - v * 0.13], 4, 2, () => team(b, 0));
    gear?.();
    joint(b, 'neck', [0, 0.25, 0.09], () => {
      b.use(coat, { vary: 0.01, snow: 0.4 }).tube([[0, 0.245, 0.085], [0, 0.31, 0.142], [0, 0.375 - nod, 0.175]], [0.062, 0.047, 0.034], 8);
      b.use(mane, { vary: 0.05, snow: 0.3 }).tube([[0, 0.41 - nod, 0.172], [0, 0.375 - nod * 0.8, 0.135], [0, 0.312, 0.092], [0, 0.285, 0.055]], [0.012, 0.021, 0.022, 0.006], 5);
      joint(b, 'head', [0, 0.378 - nod, 0.178], () => {
        b.use(coat, { vary: 0.01, snow: 0.4 }).move(0, 0.372 - nod, 0.205, () => b.pitch(0.75, () => b.ball(0.031, 0.031, 0.062)));
        b.use(mix(coat, '#3a2620', 0.4), { snow: 0 }).move(0, 0.337 - nod, 0.243, () => b.ball(0.023, 0.021, 0.021, { detail: 0 }));
        both((s) => joint(b, 'ear', [s * 0.017, 0.406 - nod, 0.18], () => b.use(coat, { snow: 0.2 }).move(s * 0.019, 0.408 - nod, 0.18, () => b.roll(-s * 0.2, () => b.lathe([[0.011, 0], [0, 0.036]], 4))), s, 0.3 + s * 0.17));
        both((s) => b.use('#1d1512', { snow: 0 }).move(s * 0.027, 0.383 - nod, 0.218, () => b.ball(0.0075, 0.0105, 0.009, { detail: 0 })));
      }, 0.08, late);
    }, 1.45, late);
    joint(b, 'tail', [0, 0.285, -0.135], () => b.use(mane, { vary: 0.05, snow: 0.3 }).tube([[0, 0.285, -0.135], [0, 0.25, -0.172], [0, 0.18, -0.182], [0, 0.11, -0.17]], [0.012, 0.018, 0.019, 0.004], 5), 1, late);
  }, 0, late);
}

// -------------------------------------------------- convois par la route

/** Une roue qui roule : le jeu en connaît le rayon. */
const rolling = (b: Rig, x: number, y: number, z: number, r: number, w: number, o: Rim, more?: () => void): void =>
  void b.joint('wheel', [x, y, z], () => { wheel(b, x, y, z, r, w, o); more?.(); }, r);
/** Ce qui est posé sur le plateau, et saute quand on passe une pierre. */
const cargo = (b: Rig, x: number, y: number, z: number, when: number, draw: () => void): void => void b.joint('load', [x, y, z], draw, 0, when);

/** Pierre : un renne tire un traîneau de peaux et de jarres. */
const sledge = (): Rig => {
  const b = new Rig(5101);
  // Le renne, son collier de laine, et les traits qui le relient au traîneau.
  b.joint('lead', [0, 0.1, 0.075], () => {
    b.move(0, 0, 0.225, () => deer(b, () => b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }).move(0, 0.24, 0.085, () => b.pitch(0.75, () => b.lathe([[0.066, -0.014], [0.079, 0], [0.066, 0.014]], 10)))));
    both((s) => b.use(ROPE).tube([[s * 0.115, 0.1, 0.075], [s * 0.085, 0.17, 0.2], [s * 0.066, 0.225, 0.3]], 0.0065, 4));
  });
  b.joint('sled', [0, 0.02, -0.2], () => {
    both((s) => {
      b.use(WOOD_PALE, { vary: 0.04, snow: 0.4 }).tube([[s * 0.135, 0.02, -0.47], [s * 0.138, 0.017, -0.1], [s * 0.13, 0.03, 0.02], [s * 0.115, 0.1, 0.075], [s * 0.1, 0.155, 0.06]], [0.016, 0.018, 0.018, 0.015, 0.01], 6);
      for (const z of [-0.41, -0.22, -0.03]) pole(b, [s * 0.136, 0.02, z], [s * 0.125, 0.1, z], 0.012, WOOD_DARK, { around: 5, tip: 'none' });
      knot(b, s * 0.112, 0.105, 0.072, 0.017);
    });
    for (const z of [-0.41, -0.22, -0.03]) pole(b, [-0.17, 0.1, z], [0.17, 0.1, z], 0.015, WOOD_DARK, { around: 5, both: true });
    for (let k = 0; k < 6; k++) pole(b, [-0.125 + k * 0.05, 0.122, -0.46], [-0.125 + k * 0.05, 0.122, 0.03], 0.017, k % 2 ? WOOD : WOOD_PALE, { around: 5, both: true, bend: 0.2 });
    // Le chargement sous une peau peinte, cordée ; dessus, une peau roulée.
    cargo(b, 0, 0.13, -0.145, 0, () => {
      const load = tilt(0.15, 0.13, 0.19, -0.3, 0.02, { close: 0.3 });
      sheet(b, load, 6, 7, (_, j) => (j === 1 || j === 5 ? cream(b, 0) : team(b, 0)));
      for (const v of [0.36, 0.64]) lashing(b, load, v);
      cargo(b, 0, 0.3, -0.145, 0.12, () => rolled(b, 0, 0.3, -0.145, 0.05, 0.27, 0.036, HIDE[2], '#7a5232'));
    });
    cargo(b, -0.082, 0.137, -0.385, 0.3, () => jar(b, -0.082, -0.385, 1.0, CLAY, 0.137));
    cargo(b, 0.03, 0.137, -0.4, 0.55, () => jar(b, 0.03, -0.4, 0.86, '#d08a52', 0.137));
    cargo(b, 0.115, 0.137, -0.38, 0.8, () => basket(b, 0.115, -0.38, 0.62, '#d8344a', 0.137, 7));
    b.use(HIDE[0], { vary: 0.03, snow: 0.5 }).move(0, 0.137, -0.33, () => b.box(0.3, 0.03, 0.06, { bevel: 0.01 }));
  });
  return b;
};

/** Bronze et Fer : un char bâché à roues pleines, un bœuf sous le joug. */
const oxcart = (): Rig => {
  const b = new Rig(5102);
  // Le timon tourne avec la bête, qui porte le joug.
  b.joint('lead', [0, 0.16, -0.05], () => {
    pole(b, [0, 0.16, -0.05], [0, 0.315, 0.33], 0.015, WOOD_DARK, { around: 6 });
    b.move(0, 0, 0.215, () => ox(b, '#b27145', '#f1dcbd', () => {
      b.use(WOOD, { snow: 0.4 }).tube([[-0.115, 0.29, 0.11], [-0.05, 0.32, 0.11], [0.05, 0.32, 0.11], [0.115, 0.29, 0.11]], [0.013, 0.018, 0.018, 0.013], 6);
      both((s) => {
        b.use(ROPE).tube([[s * 0.075, 0.305, 0.11], [s * 0.074, 0.22, 0.115], [0, 0.155, 0.12]], 0.006, 4);
        b.use(WHITE, { tint: 1, snow: 0.2 }).move(s * 0.118, 0.285, 0.11, () => b.ball(0.02, 0.024, 0.02, { detail: 0 }));
      });
    }));
  });
  // Roues pleines : trois planches, deux traverses de bronze.
  both((s) => rolling(b, s * 0.182, 0.13, -0.22, 0.13, 0.034, { rim: '#9a6d42', hub: BRONZE }, () => b.move(s * 0.201, 0.13, -0.22, () => b.pitch(0.35, () => {
    b.use('#6f4a2c', { snow: 0.2 });
    for (const q of [-1, 1]) b.move(0, 0, q * 0.062, () => b.box(0.004, 0.2, 0.024, { bevel: 0, middle: true }));
    b.use('#5d3d26').move(-s * 0.0012, 0, 0, () => b.box(0.004, 0.05, 0.2, { bevel: 0, middle: true }));
  }))));
  // Le plateau et ses ridelles.
  b.joint('cart', [0, 0.13, -0.22], () => {
    for (let k = 0; k < 5; k++) b.use(k % 2 ? '#a5784c' : '#b98b5c', { vary: 0.07 }).move(-0.112 + k * 0.056, 0.148, -0.225, () => b.box(0.053, 0.022, 0.48, { bevel: 0 }));
    pole(b, [-0.2, 0.125, -0.22], [0.2, 0.125, -0.22], 0.018, WOOD_DARK, { both: true });
    both((s) => b.use(WOOD, { vary: 0.05 }).move(s * 0.137, 0.17, -0.225, () => b.box(0.02, 0.07, 0.48, { bevel: 0.006 })));
    b.use(WOOD_PALE, { vary: 0.05 }).move(0, 0.17, 0.008, () => b.box(0.27, 0.05, 0.018, { bevel: 0.005 }));
    b.use('#3a2a20', { snow: 0, vary: 0 }).face([[-0.13, 0.17, -0.06], [0.13, 0.17, -0.06], [0.13, 0.33, -0.06], [0.06, 0.43, -0.06], [-0.06, 0.43, -0.06], [-0.13, 0.33, -0.06]]);
    // La bâche ronde, bordée de clair, trois arceaux.
    b.joint('cloth', [0, 0.2, -0.175], () => {
      const hood = tilt(0.15, 0.225, 0.235, -0.345, -0.005, { full: 0.85, lift: 0.03 });
      sheet(b, hood, 7, 6, (_, j) => (j === 0 || j === 5 ? cream(b, 0) : team(b, 0)), 1, 1);
      for (const v of [0.0, 0.5, 1]) b.use(WOOD_DARK, { snow: 0.4 }).tube(seq(8).map((u) => over(hood, u, Math.min(v, 0.97), v === 0.5 ? 0.006 : -0.004)), 0.0085, 4);
    });
    // Les jarres qui dépassent derrière, un sac et un lingot de cuivre devant.
    ([[-0.085, -0.378, 1.1, CLAY], [0.005, -0.375, 1.15, '#d08a52'], [0.09, -0.38, 1.05, '#b5602f']] as const).forEach(([x, z, s, c], k) => cargo(b, x, 0.17, z, 0.2 + k * 0.3, () => jar(b, x, z, s, c, 0.17)));
    cargo(b, -0.06, 0.17, -0.022, 0.4, () => sack(b, -0.06, 0.17, -0.022, 0.62));
    cargo(b, 0.065, 0.19, -0.02, 0.65, () => b.move(0.065, 0.19, -0.02, () => b.pitch(0.15, () => oxhide(b, 0.5))));
  });
  return b;
};

/** Un lingot de cuivre en peau de bœuf, à plat : deux moitiés, chacune en éventail depuis le centre. */
function oxhide(b: Builder, s = 1, color = COPPER): void {
  const k = 0.11 * s;
  const half = (outline: ReadonlyArray<readonly [number, number]>, thick: number): void => { for (const turn of [0, Math.PI]) b.roll(turn, () => b.slab(outline.map(([x, y]) => [x * k, y * k] as const), thick * s)); };
  b.pitch(-Math.PI / 2, () => {
    b.use(color, { vary: 0.03, snow: 0.3 });
    half([[0, 0], [0, -0.56], [0.6, -0.56], [1, -0.74], [0.78, 0], [1, 0.74], [0.6, 0.56], [0, 0.56]], 0.026);
    b.use(mix(color, '#ffe0b0', 0.35), { vary: 0.02, snow: 0.3 }).move(0, 0, 0.0135 * s, () => half([[0, 0], [0, -0.34], [0.6, -0.34], [0.52, 0], [0.6, 0.34], [0, 0.34]], 0.005));
  });
}

/** Médiéval : une charrette à rais, bâche rayée, deux chevaux. */
const wagon = (): Rig => {
  const b = new Rig(5103);
  const iron = { rim: '#6d4a30', hub: IRON, spoke: '#c79a66', spokes: 6, sides: 10 };
  const collar = (): void => {
    b.use('#6b3f2a', { snow: 0.2 }).move(0, 0.262, 0.092, () => b.pitch(0.75, () => b.lathe([[0.056, -0.014], [0.068, 0], [0.056, 0.014]], 7)));
    for (const q of [-1, 1]) b.use('#5d4030').tube([[q * 0.055, 0.25, 0.07], [q * 0.066, 0.225, -0.07], [q * 0.045, 0.17, -0.18]], 0.005, 3);
  };
  // L'avant-train : l'essieu, ses deux roues et l'attelage tournent ensemble.
  b.joint('lead', [0, 0.1, -0.075], () => {
    b.move(-0.1, 0, 0.23, () => horse(b, '#a4633c', '#f0dcb4', 0, 0, collar));
    b.move(0.1, 0, 0.225, () => horse(b, '#d9c7ab', '#6b4a38', 0.02, 0.31, collar));
    pole(b, [0, 0.12, -0.09], [0, 0.2, 0.37], 0.012, WOOD_DARK, { around: 5 });
    pole(b, [-0.15, 0.17, 0.05], [0.15, 0.17, 0.05], 0.011, WOOD_DARK, { around: 5, both: true });
    pole(b, [-0.17, 0.085, -0.075], [0.17, 0.085, -0.075], 0.013, IRON, { around: 4, tip: 'none' });
    both((s) => rolling(b, s * 0.176, 0.085, -0.075, 0.085, 0.024, iron));
  });
  both((s) => rolling(b, s * 0.176, 0.102, -0.355, 0.102, 0.024, iron));
  // La caisse, évasée, cerclée de fer.
  b.joint('cart', [0, 0.1, -0.215], () => {
    for (let k = 0; k < 4; k++) b.use(k % 2 ? '#a5784c' : '#b98b5c', { vary: 0.06 }).move(-0.096 + k * 0.064, 0.155, -0.215, () => b.box(0.06, 0.02, 0.47, { bevel: 0 }));
    both((s) => b.move(s * 0.135, 0.165, -0.215, () => b.roll(-s * 0.16, () => {
      b.use('#8d5f38', { vary: 0.04 }).box(0.018, 0.085, 0.47, { bevel: 0 });
      b.use(IRON, { snow: 0.3 });
      for (const z of [-0.2, 0.2]) b.move(s * 0.004, -0.004, z, () => b.box(0.02, 0.092, 0.018, { bevel: 0 }));
    })));
    pole(b, [-0.17, 0.102, -0.355], [0.17, 0.102, -0.355], 0.013, IRON, { around: 4, tip: 'none' });
    b.use('#8d5f38').move(0, 0.165, 0.018, () => b.box(0.25, 0.075, 0.016, { bevel: 0 }));
    b.use('#3a2a20', { snow: 0, vary: 0 }).face([[-0.13, 0.2, -0.05], [0.13, 0.2, -0.05], [0.13, 0.36, -0.05], [0.07, 0.455, -0.05], [-0.07, 0.455, -0.05], [-0.13, 0.36, -0.05]]);
    // La bâche : une bande sur deux, le bord en festons.
    b.joint('cloth', [0, 0.23, -0.185], () => {
      const hood = tilt(0.155, 0.25, 0.235, -0.37, 0.0, { full: 0.7 });
      const n = 7;
      sheet(b, hood, 6, n, (_, j) => (j % 2 ? cream(b, 0) : team(b, 0)), 1);
      cream(b, 0);
      shut(b, hood, 6);
      for (let j = 0; j < n; j++) both((s) => {
        const [p, q] = [hood(s < 0 ? 0 : 1, j / n), hood(s < 0 ? 0 : 1, (j + 1) / n)];
        const m: Vec3 = [p[0] + s * 0.006, p[1] - 0.045, (p[2] + q[2]) / 2];
        if (j % 2) cream(b, 0.004); else team(b, 0.004);
        b.face(s < 0 ? [q, p, m] : [p, q, m]);
      });
      for (const v of [0.012, 0.97]) b.use(WOOD_DARK, { snow: 0.4 }).tube(seq(6).map((u) => over(hood, u, v, 0)), 0.009, 4);
    });
    // Tonneaux au bout du plateau, coffre du cocher, et sa lanterne qui se balance.
    both((s) => cargo(b, s * 0.062, 0.175, -0.398, 0.5 + s * 0.2, () => keg(b, s * 0.062, 0.175, -0.398, 0.05, 0.15)));
    cargo(b, 0.045, 0.24, -0.01, 0.1, () => b.use('#7a4a2c', { vary: 0.04 }).move(0.045, 0.24, -0.01, () => b.box(0.11, 0.05, 0.06, { bevel: 0 })));
    b.joint('swing', [-0.1, 0.44, 0.022], () => b.move(-0.1, 0.44, 0.022, () => lantern(b, 0.8, IRON)));
  });
  return b;
};

/** Industriel : une locomotive routière et sa remorque. */
const steamer = (): Rig => {
  const b = new Rig(5104);
  const GREEN = '#2f6350';
  const SPOKE = '#d9a441';
  const spoked = (spokes: number, sides: number): Rim => ({ rim: '#4a4d52', hub: BRASS, spoke: SPOKE, spokes, sides });
  b.joint('engine', [0, 0.12, 0.12], () => {
    // La chaudière, ses cercles de laiton, la porte de la boîte à fumée.
    b.move(0, 0.205, 0.11, () => b.pitch(Math.PI / 2, () => {
      b.use(GREEN, { vary: 0, snow: 0.4 }).lathe([[0.07, 0], [0.07, 0.235]], 12);
      b.use('#3a3d42', { snow: 0.3 }).lathe([[0.074, 0.235], [0.074, 0.31], [0.062, 0.325], [0, 0.33]], 12);
      b.use(BRASS, { glow: 1, snow: 0.1, vary: 0 });
      for (const y of [0.05, 0.14, 0.222]) b.move(0, y, 0, () => b.lathe([[0.07, 0], [0.079, 0.008], [0.07, 0.016]], 12));
      b.move(0, 0.331, 0, () => b.lathe([[0.02, 0], [0, 0.012]], 6));
    }));
    // Le foyer, la plate-forme et le charbon.
    b.use(GREEN, { vary: 0.02 }).move(0, 0.1, 0.075, () => b.box(0.15, 0.2, 0.11, { bevel: 0.014 }));
    b.use(IRON, { vary: 0.02 }).move(0, 0.1, -0.015, () => b.box(0.2, 0.02, 0.12, { bevel: 0 }));
    b.use(GREEN, { vary: 0.02 }).move(0, 0.12, -0.05, () => b.box(0.2, 0.1, 0.06, { bevel: 0.01 }));
    cargo(b, 0, 0.222, -0.045, 0.5, () => { for (let k = 0; k < 6; k++) b.use(k % 2 ? '#33313a' : '#25242b', { vary: 0.08 }).move(-0.07 + k * 0.028, 0.222, -0.05 + (k % 2) * 0.012, () => b.ball(0.024, 0.02, 0.022, { detail: 0, flat: true })); });
    // La cheminée évasée, qui se gonfle à chaque bouffée ; le dôme.
    b.joint('stack', [0, 0.265, 0.385], () => b.move(0, 0.265, 0.385, () => {
      b.use('#3a3d42', { snow: 0.3 }).lathe([[0.036, 0], [0.026, 0.03], [0.03, 0.17]], 10);
      b.use(BRASS, { glow: 1, snow: 0.2, vary: 0 }).move(0, 0.17, 0, () => b.lathe([[0.03, 0], [0.052, 0.022], [0.052, 0.034], [0.03, 0.036]], 10));
      b.use('#1d1c20', { snow: 0 }).move(0, 0.2, 0, () => b.lathe([[0.04, 0], [0, 0.001]], 8));
    }), 0.21);
    b.use(BRASS, { glow: 1, snow: 0.1, vary: 0 }).move(0, 0.265, 0.24, () => b.lathe([[0.03, 0], [0.03, 0.03], [0.018, 0.048], [0, 0.052]], 8));
    // Le volant et sa manivelle ; la bielle, puis la tige qui entre dans le cylindre.
    const [x, y, z, arm, long] = [-0.056, 0.29, 0.17, 0.021, 0.075];
    b.joint('crank', [0, y, z], () => {
      wheel(b, 0.098, y, z, 0.062, 0.018, { rim: IRON, hub: BRASS, spoke: SPOKE, spokes: 5, sides: 12 });
      b.use(CHROME, { glow: 1, snow: 0 }).tube([[0.098, y, z], [x + 0.012, y, z]], 0.007, 5);
      b.move(x + 0.013, y, z + arm / 2, () => b.box(0.008, 0.018, arm + 0.016, { bevel: 0, middle: true }));
      b.tube([[x + 0.012, y, z + arm], [x - 0.008, y, z + arm]], 0.0055, 5);
    });
    b.joint('rod', [x, y, z + arm], () => {
      b.use(BRASS, { glow: 1, snow: 0, vary: 0 }).move(x, y, z + arm + long / 2, () => b.box(0.008, 0.01, long, { bevel: 0, middle: true }));
      b.move(x, y, z + arm, () => b.ball(0.012, 0.012, 0.012, { detail: 0 }));
    }, arm, long);
    b.joint('slide', [x, y, z + arm + long], () => {
      b.use(IRON, { snow: 0 }).move(x, y, z + arm + long, () => b.box(0.016, 0.022, 0.018, { bevel: 0, middle: true }));
      b.use(CHROME, { glow: 1, snow: 0 }).tube([[x, y, z + arm + long], [x, y, z + arm + long + 0.056]], 0.005, 5);
    }, arm, long);
    b.move(x, y, 0.278, () => b.pitch(Math.PI / 2, () => {
      b.use(GREEN, { vary: 0, snow: 0.4 }).lathe([[0, 0], [0.021, 0.001], [0.021, 0.07], [0, 0.071]], 8);
      b.use(BRASS, { glow: 1, snow: 0.1, vary: 0 });
      for (const q of [0, 0.06]) b.move(0, q, 0, () => b.lathe([[0.02, 0], [0.025, 0.002], [0.025, 0.01], [0.02, 0.012]], 8));
    }));
    // L'auvent sur ses quatre montants.
    both((s) => { for (const q of [-0.07, 0.17]) b.use(BRASS, { snow: 0.2 }).tube([[s * 0.09, 0.2, q], [s * 0.1, 0.42, q]], 0.006, 4); });
    const top = tilt(0.135, 0.415, 0.035, -0.095, 0.2);
    cloth(b, top, 6, 3, () => team(b, 0));
    b.use(CREAM, { vary: 0.02, snow: 0.5 });
    both((s) => b.move(s * 0.134, 0.392, 0.0525, () => b.box(0.008, 0.034, 0.295, { bevel: 0 })));
    for (const q of [-0.096, 0.201]) b.move(0, 0.392, q, () => b.box(0.27, 0.034, 0.008, { bevel: 0 }));
    b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.292, 0.442, () => b.ball(0.02, 0.02, 0.014, { detail: 1 }));
    b.use(BRASS, { snow: 0.2 }).move(0, 0.292, 0.425, () => b.pitch(Math.PI / 2, () => b.lathe([[0.012, -0.02], [0.026, 0.004], [0.026, 0.014]], 8)));
  });
  both((s) => rolling(b, s * 0.15, 0.12, 0.045, 0.12, 0.045, spoked(7, 13)));
  b.joint('steer', [0, 0.07, 0.35], () => {
    b.use('#3a3d42').move(0, 0.07, 0.35, () => b.box(0.2, 0.024, 0.024, { bevel: 0, middle: true }));
    b.use('#3a3d42').tube([[0, 0.07, 0.35], [0, 0.14, 0.35]], 0.016, 6);
    both((s) => rolling(b, s * 0.11, 0.07, 0.35, 0.07, 0.034, spoked(5, 11)));
  });
  // La remorque, qui suit à son tour.
  b.joint('tow', [0, 0.1, -0.06], () => {
    b.use(IRON).tube([[0, 0.1, -0.06], [0, 0.1, -0.14]], 0.011, 5);
    b.use('#8a5a36', { vary: 0.03 }).move(0, 0.1, -0.295, () => b.box(0.27, 0.026, 0.35, { bevel: 0.005 }));
    both((s) => {
      for (const z of [-0.39, -0.2]) rolling(b, s * 0.148, 0.062, z, 0.062, 0.026, spoked(5, 10));
      b.use('#a8703f', { vary: 0.04 }).move(s * 0.13, 0.125, -0.295, () => b.box(0.014, 0.062, 0.35, { bevel: 0.004 }));
    });
    for (const z of [-0.468, -0.122]) b.use('#a8703f', { vary: 0.04 }).move(0, 0.125, z, () => b.box(0.27, 0.062, 0.014, { bevel: 0.004 }));
    b.joint('cloth', [0, 0.14, -0.235], () => {
      const tarp = tilt(0.128, 0.18, 0.13, -0.34, -0.13, { close: 0.22 });
      sheet(b, tarp, 6, 5, (_, j) => (j === 2 ? cream(b, 0) : team(b, 0)));
      for (const v of [0.4, 0.6]) lashing(b, tarp, v, 0.006, 0.004);
    });
    cargo(b, -0.062, 0.127, -0.405, 0.1, () => {
      crate(b, -0.062, 0.127, -0.405, 0.11, 0.06);
      cargo(b, -0.03, 0.226, -0.405, 0.25, () => sack(b, -0.03, 0.226, -0.405, 0.5));
    });
    cargo(b, 0.062, 0.127, -0.4, 0.6, () => crate(b, 0.062, 0.127, -0.4, 0.1, -0.1, '#a8703f'));
  });
  return b;
};

/** Atomique : un camion rond, chromé, deux tons. */
const truck = (): Rig => {
  const b = new Rig(5105);
  const PAINT = '#8fd0c0';
  const chrome = (): Builder => b.use(CHROME, { glow: 1, snow: 0.1, vary: 0 });
  // Des pavés sur la bande, des boulons sur l'enjoliveur : on voit la roue tourner.
  const tyre = (way: string, s: number, z: number, w = 0.04): void => void b.joint(way, [s * 0.135, 0.075, z], () => b.move(s * 0.135, 0.075, z, () => b.roll(-s * Math.PI / 2, () => {
    b.use('#33343a', { snow: 0.1, vary: 0 }).lathe([[0.071, -w / 2], [0.074, w * 0.3], [0.055, w / 2 + 0.002]], 12);
    b.use('#51535c', { snow: 0.1, vary: 0 });
    for (let k = 0; k < 9; k++) b.turn((k / 9) * TAU, () => b.move(0, -w * 0.08, 0.0725, () => b.box(0.014, w * 0.7, 0.007, { bevel: 0, middle: true })));
    b.use('#fff6e6', { snow: 0, vary: 0 }).lathe([[0.055, w / 2 + 0.002], [0.036, w / 2 + 0.002]], 12);
    chrome().lathe([[0.036, w / 2 + 0.002], [0, w / 2 + 0.016]], 9);
    b.use('#4a4d55', { snow: 0, vary: 0 });
    for (let k = 0; k < 5; k++) b.turn((k / 5) * TAU, () => b.move(0, w / 2 + 0.007, 0.024, () => b.box(0.01, 0.01, 0.012, { bevel: 0, middle: true })));
  })), 0.075);
  both((s) => { tyre('front', s, 0.315); tyre('wheel', s, -0.32, 0.05); });
  b.joint('truck', [0, 0.09, 0], () => {
    // Le châssis, le museau, la cabine et son toit crème.
    b.use('#4a4d55').move(0, 0.085, -0.03, () => b.box(0.2, 0.035, 0.84, { bevel: 0 }));
    b.use(PAINT, { vary: 0, snow: 0.4 });
    pillow(b, 0, 0.185, 0.325, 0.1, 0.085, 0.125);
    pillow(b, 0, 0.255, 0.125, 0.136, 0.137, 0.098);
    both((s) => {
      b.move(s * 0.118, 0.115, 0.315, () => b.ball(0.054, 0.078, 0.118, { shape: (v) => (v[1] < 0 ? 0.62 : 1) }));
      b.use(PAINT, { vary: 0, snow: 0.4 });
    });
    const cab = (yaw: number, up: number, k: number): Vec3 => {
      const d: Vec3 = [Math.sin(yaw) * Math.cos(up), Math.sin(up), Math.cos(yaw) * Math.cos(up)];
      const q = k * stout(4)(d);
      return [d[0] * q * 0.136, 0.255 + d[1] * q * 0.137, 0.125 + d[2] * q * 0.098];
    };
    const panel = (from: number, to: number, low: number, high: number, k: number, n: number): void => {
      for (let i = 0; i < n; i++) { const [p, q] = [lerp(from, to, i / n), lerp(from, to, (i + 1) / n)]; b.face([cab(p, low, k), cab(q, low, k), cab(q, high, k), cab(p, high, k)]); }
    };
    // Le toit crème, le pare-brise en deux, les vitres ; un jonc chromé autour.
    b.use('#fff3dc', { vary: 0, snow: 0.6 });
    pillow(b, 0, 0.375, 0.125, 0.119, 0.032, 0.088, 2, 3);
    const panes: ReadonlyArray<readonly [number, number, number]> = [[-0.72, -0.05, 3], [0.05, 0.72, 3], [1.08, 1.98, 3], [-1.98, -1.08, 3], [2.62, 3.66, 3]];
    for (const [p, q, n] of panes) {
      chrome();
      panel(p - 0.05, q + 0.05, 0.13, 0.7, 1.025, n);
      b.use('#4d8fae', { glow: 1, snow: 0, vary: 0 });
      panel(p, q, 0.18, 0.65, 1.04, n);
    }
    // Calandre, pare-chocs, phares, baguettes.
    chrome();
    for (let k = 0; k < 4; k++) b.move(0, 0.13 + k * 0.023, 0.448 - k * k * 0.0016, () => b.box(0.135 - k * 0.012, 0.012, 0.018, { bevel: 0, middle: true }));
    b.tube([[-0.165, 0.09, 0.42], [-0.12, 0.09, 0.458], [0.12, 0.09, 0.458], [0.165, 0.09, 0.42]], [0.01, 0.017, 0.017, 0.01], 6);
    b.tube([[0, 0.274, 0.24], [0, 0.272, 0.4], [0, 0.245, 0.452]], [0.004, 0.008, 0.004], 5);
    both((s) => {
      b.move(s * 0.118, 0.155, 0.418, () => b.pitch(Math.PI / 2, () => b.lathe([[0.02, -0.03], [0.035, 0], [0.035, 0.012], [0.028, 0.014]], 9)));
      b.move(s * 0.139, 0.235, 0.125, () => b.box(0.006, 0.01, 0.12, { bevel: 0, middle: true }));
    });
    both((s) => b.use('#fff2c0', { glow: 2, snow: 0, vary: 0 }).move(s * 0.118, 0.155, 0.43, () => b.pitch(Math.PI / 2, () => b.lathe([[0.028, 0], [0.016, 0.009], [0, 0.012]], 9))));
    // Le marchepied, le plateau.
    both((s) => b.use(PAINT, { vary: 0, snow: 0.3 }).move(s * 0.135, 0.075, 0.03, () => b.box(0.05, 0.02, 0.4, { bevel: 0.008 })));
    b.use('#fff3dc', { vary: 0, snow: 0.4 }).move(0, 0.13, -0.225, () => b.box(0.3, 0.06, 0.484, { bevel: 0.016 }));
    chrome();
    both((s) => b.move(s * 0.151, 0.162, -0.225, () => b.box(0.006, 0.014, 0.47, { bevel: 0, middle: true })));
    both((s) => b.use(PAINT, { vary: 0, snow: 0.3 }).move(s * 0.128, 0.115, -0.32, () => b.ball(0.042, 0.075, 0.1, { shape: (v) => (v[1] < 0 ? 0.55 : 1) })));
    // La bâche bombée ; derrière, des fûts de couleur.
    b.joint('cloth', [0, 0.188, -0.165], () => {
      const hood = tilt(0.142, 0.188, 0.2, -0.33, 0.0, { full: 0.55, close: 0.08 });
      sheet(b, hood, 7, 5, (_, j) => (j === 2 ? cream(b, 0) : team(b, 0)));
      cream(b, 0);
      shut(b, hood, 7);
    });
    ([[-0.09, '#f0b43c'], [0.0, '#6fa9d8'], [0.09, '#ef8f6b']] as const).forEach(([x, c], k) => cargo(b, x, 0.19, -0.405, 0.1 + k * 0.33, () => {
      b.use(c, { vary: 0.02, snow: 0.4 }).move(x, 0.19, -0.405, () => b.lathe([[0.04, 0], [0.04, 0.12], [0, 0.121]], 9));
      b.use(mix(c, '#ffffff', 0.35), { vary: 0 });
      for (const y of [0.036, 0.078]) b.move(x, 0.19 + y, -0.405, () => b.lathe([[0.04, 0], [0.0435, 0.004], [0.04, 0.008]], 9));
    }));
    // Les feux : ceux du frein grossissent, les clignotants ne se voient qu'allumés.
    both((s) => {
      b.joint('brake', [s * 0.115, 0.155, -0.466], () => b.use('#ff5a3c', { glow: 2, snow: 0, vary: 0 }).move(s * 0.115, 0.155, -0.466, () => b.ball(0.014, 0.014, 0.008, { detail: 0 })));
      for (const p of [[s * 0.166, 0.165, 0.37], [s * 0.142, 0.172, -0.466]] as Vec3[]) {
        b.use('#c9742c', { snow: 0, vary: 0 }).move(p[0], p[1], p[2], () => b.ball(0.012, 0.012, 0.01, { detail: 0 }));
        b.joint('blink', p, () => b.use('#ffa21f', { glow: 2, snow: 0, vary: 0 }).move(p[0], p[1], p[2], () => b.ball(0.022, 0.022, 0.018, { detail: 1 })), s);
      }
    });
    // Le pot d'échappement dressé derrière la cabine, et l'antenne à son fanion.
    b.joint('pipe', [0.156, 0.1, 0.012], () => {
      chrome().tube([[0.156, 0.1, 0.012], [0.156, 0.4, 0.012], [0.16, 0.43, 0.0]], [0.012, 0.012, 0.01], 7);
      b.use('#4a4d55', { snow: 0 }).tube([[0.156, 0.19, 0.012], [0.156, 0.3, 0.012]], 0.017, 7);
    }, 0.33);
    b.joint('whip', [-0.09, 0.385, 0.075], () => {
      b.use('#4a4d55', { snow: 0 }).tube([[-0.09, 0.385, 0.075], [-0.09, 0.47, 0.07], [-0.09, 0.56, 0.055]], [0.005, 0.004, 0.003], 4);
      cloth(b, (u, v) => [-0.09 + Math.sin(u * 5) * 0.01 * u, 0.505 + v * 0.045 * (1 - u * 0.5) + u * 0.012, 0.062 - u * 0.085], 3, 1, () => team(b, 0.03), 0.002);
    });
  });
  return b;
};

/** Stellaire : un porteur à quatre rotors carénés, sa caisse pendue dessous. Le bas de la caisse est à y = 0,35. */
const carrier = (): Rig => {
  const b = new Rig(5106, 0.35);
  const SHELL = '#f3f6fa';
  const LIGHT = '#6ff2ff';
  const y = 0.72;
  const glow = (): Builder => b.use(LIGHT, { glow: 2, snow: 0, vary: 0 });
  b.joint('drone', [0, y, 0], () => {
    // Le corps, sa coque à la couleur du joueur, l'œil devant.
    b.use(SHELL, { vary: 0, snow: 0.3 });
    pillow(b, 0, y - 0.012, 0, 0.066, 0.042, 0.23, 2, 3);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 });
    pillow(b, 0, y + 0.022, -0.02, 0.054, 0.04, 0.185, 2, 3);
    b.use('#22303f', { glow: 1, snow: 0, vary: 0 }).move(0, y + 0.004, 0.195, () => b.ball(0.05, 0.032, 0.05));
    b.joint('eye', [0, y + 0.004, 0.195], () => glow().move(0, y + 0.004, 0.239, () => b.ball(0.018, 0.011, 0.01)));
    for (const [z, up, when] of [[-0.228, 0.004, 0], [-0.09, 0.064, 0.5]]) b.joint('blink', [0, y + up, z], () => b.use('#ff6a4a', { glow: 2, snow: 0, vary: 0 }).move(0, y + up, z, () => b.ball(0.014, 0.012, 0.014, { detail: 0 })), 0, when);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const [x, z] = [sx * 0.1245, sz * 0.215];
      b.use(SHELL, { vary: 0, snow: 0.2 }).tube([[sx * 0.03, y - 0.004, sz * 0.13], [sx * 0.068, y - 0.002, sz * 0.162]], [0.026, 0.022], 6);
      // L'anneau s'incline pour pousser ; dedans, l'hélice tourne à l'inverse de ses voisines.
      b.joint('duct', [x, y, z], () => b.move(x, y, z, () => {
        b.use(SHELL, { vary: 0, snow: 0.5 }).lathe([[0.084, -0.026], [0.097, -0.026], [0.1, 0.0], [0.096, 0.026], [0.086, 0.03], [0.08, 0.012], [0.084, -0.026]], 14);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).lathe([[0.101, -0.008], [0.103, 0], [0.1, 0.012]], 14);
        glow().move(0, -0.029, 0, () => b.lathe([[0.082, 0.004], [0.09, 0], [0.097, 0.004]], 14));
        b.use('#39434f', { snow: 0 }).move(0, -0.016, 0, () => b.box(0.165, 0.007, 0.011, { bevel: 0, middle: true }));
        b.joint('rotor', [0, 0, 0], () => {
          b.use('#39434f', { snow: 0 }).lathe([[0.016, -0.02], [0.018, 0.012], [0, 0.024]], 7);
          for (let k = 0; k < 3; k++) b.turn(k * 2.094 + sx + sz * 0.4, () => b.use('#8b98a6', { vary: 0, snow: 0.2 }).move(0, 0.004, 0.046, () => b.roll(0.35, () => b.box(0.022, 0.004, 0.068, { bevel: 0, middle: true }))));
        }, sx * sz);
      }), sx, sz);
    }
    b.use('#39434f', { snow: 0.2 }).move(0, y - 0.075, 0, () => b.box(0.07, 0.035, 0.13, { bevel: 0.01 }));
    // Les filins qui tiennent la caisse, et se déroulent pour la poser.
    b.joint('cable', [0, y - 0.03, 0], () => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.use('#8b98a6', { snow: 0.2, vary: 0 }).tube([[sx * 0.035, y - 0.03, sz * 0.09], [sx * 0.085, 0.575, sz * 0.12]], 0.006, 4);
    }, y - 0.03 - 0.575);
    // La caisse : pans blancs, une sangle teinte, un joint de lumière, un voyant.
    b.joint('crate', [0, 0.575, 0], () => {
      b.use(SHELL, { vary: 0, snow: 0.6 }).move(0, 0.35, 0, () => b.box(0.23, 0.095, 0.31, { bevel: 0.026 }));
      glow().move(0, 0.445, 0, () => b.box(0.215, 0.016, 0.295, { bevel: 0 }));
      b.use(SHELL, { vary: 0, snow: 0.6 }).move(0, 0.461, 0, () => b.box(0.23, 0.115, 0.31, { bevel: 0.03 }));
      for (const z of [-0.085, 0.085]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.5 }).move(0, 0.463, z, () => b.box(0.24, 0.119, 0.055, { bevel: 0.008 }));
      b.use('#39434f', { snow: 0.3 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.move(sx * 0.1, 0.35, sz * 0.14, () => b.box(0.045, 0.05, 0.045, { bevel: 0.012 }));
      both((s) => glow().move(0, 0.52, s * 0.157, () => b.box(0.06, 0.022, 0.006, { bevel: 0, middle: true })));
    });
  });
  return b;
};

// ---------------------------------------------------- convois par la mer

/** Un côté de coque : `f` de la poupe à la proue, `v` de la quille au plat-bord, x compté depuis l'axe. */
type Side = (f: number, v: number) => Vec3;
/** Une coque bordée de virures, son dedans, sa poupe plate et son pont à la hauteur `floor` (part du creux). */
function hull(b: Builder, side: Side, fs: readonly number[], vs: readonly number[], paint: (k: number, r: number) => void, o: { floor: number; inside: string; deck: string }): void {
  const at = (f: number, s: number, v: number, w = 1): Vec3 => { const p = side(f, v); return [p[0] * s * w, p[1], p[2]]; };
  const quad = (s: number, q: Vec3[]): Vec3[] => (s > 0 ? [...q].reverse() : q);
  for (let k = 1; k < fs.length; k++) {
    const [f, g] = [fs[k - 1], fs[k]];
    for (const s of [-1, 1]) {
      for (let r = 1; r < vs.length; r++) {
        paint(k, r);
        b.face(quad(s, [at(f, s, vs[r - 1]), at(g, s, vs[r - 1]), at(g, s, vs[r]), at(f, s, vs[r])]));
      }
      b.use(o.inside, { vary: 0.04, snow: 0.4 }).face(quad(-s, [at(f, s, o.floor, 0.9), at(g, s, o.floor, 0.9), at(g, s, 1, 0.965), at(f, s, 1, 0.965)]));
    }
    b.use(o.deck, { vary: 0.05, snow: 0.8 }).face([at(f, -1, o.floor), at(f, 1, o.floor), at(g, 1, o.floor), at(g, -1, o.floor)].reverse());
  }
  for (let r = 1; r < vs.length; r++) {
    paint(0, r);
    const [p, q] = [at(fs[0], 1, vs[r - 1]), at(fs[0], 1, vs[r])];
    if (p[0] + q[0] > 0.01) b.face([p, [-p[0], p[1], p[2]], [-q[0], q[1], q[2]], q]);
  }
}
/** Le liston qui court le long du bord. */
const rail = (b: Builder, side: Side, fs: readonly number[], v: number, r: number, lift = 0): void => both((s) => void b.tube(fs.map((f): Vec3 => { const p = side(f, v); return [p[0] * s, p[1] + lift, p[2]]; }), r, 5));
/** Une voile carrée gonflée vers +z, une laize sur deux à la couleur du joueur. */
function square(b: Builder, y: number, z: number, w: number, h: number, n: number, belly = 0.11): void {
  const sail: Spot = (u, v) => [(u - 0.5) * w * (1.06 - 0.14 * v), y + v * h + Math.sin(u * Math.PI) * 0.03 * (1 - v), z + Math.sin(u * Math.PI) ** 0.7 * Math.sin((0.12 + v * 0.88) * Math.PI) ** 0.7 * belly];
  cloth(b, sail, n, 4, (i) => (i % 2 ? cream(b, 0.004) : team(b, 0.004)), 0);
  pole(b, [-w * 0.52, y + h + 0.004, z], [w * 0.52, y + h + 0.004, z], 0.012, WOOD_DARK, { around: 5, both: true, bend: 0 });
}

/** La pirogue à balancier, sa voile en pince de crabe. */
const outrigger = (): MeshData => {
  const b = new Builder(5111);
  const fs = [0, 0.05, 0.13, 0.25, 0.4, 0.55, 0.7, 0.82, 0.91, 0.965, 1];
  const side: Side = (f, v) => {
    const e = Math.abs(f - 0.5) * 2;
    const half = 0.105 * (1 - e ** 3.2) + 0.004;
    const top = 0.115 + e ** 4 * 0.17;
    const keel = -0.25 + e ** 3 * 0.24;
    return [half * (0.12 + 0.88 * Math.sin(v * 1.45) ** 0.8), lerp(keel, top, v), 0.05 + (f - 0.5) * (1.12 + 0.26 * v)];
  };
  b.move(0.115, 0, 0, () => {
    hull(b, side, fs, [0, 0.35, 0.68, 0.86, 1], (k, r) => (r === 3 ? b.use(CREAM, { vary: 0.02, snow: 0.3 }) : r === 4 ? b.use(k % 2 ? '#a5623a' : '#c0733f', { vary: 0.02, snow: 0.4 }) : b.use('#8a5a38', { vary: 0.03, snow: 0.2 })), { floor: 0.72, inside: '#8f6844', deck: '#a67a50' });
    b.use('#6b4529', { snow: 0.5 });
    rail(b, side, fs, 1, 0.013);
    // Une spirale claire à chaque bout, des plumes à la poupe.
    for (const f of [0, 1]) { const p = side(f, 1); b.use(BONE, { snow: 0.4 }).move(0, p[1] + 0.012, p[2], () => b.ball(0.02, 0.026, 0.024)); }
    for (let k = 0; k < 3; k++) b.use(k === 1 ? WHITE : CREAM, { tint: k === 1 ? 1 : 0, sway: 0.02, snow: 0.2 }).blade([0, side(0, 1)[1] + 0.03, side(0, 1)[2]], [(k - 1) * 0.35, 1, -0.4], 0.15, 0.045, [0, 0.3, -1]);
  });
  // Le balancier, ses deux bras, la claie entre les deux.
  const [fx, lx] = [-0.245, 0.115];
  b.use('#c09464', { vary: 0.02, snow: 0.3 }).tube([[fx, 0.075, -0.45], [fx, -0.005, -0.33], [fx, -0.02, 0.05], [fx, -0.005, 0.42], [fx, 0.085, 0.56]], [0.012, 0.034, 0.038, 0.034, 0.01], 7);
  for (const z of [-0.2, 0.26]) {
    b.use(WOOD_PALE, { vary: 0.05, snow: 0.5 }).tube([[lx + 0.15, 0.135, z], [0, 0.15, z], [fx + 0.06, 0.115, z], [fx, 0.02, z]], [0.013, 0.015, 0.014, 0.012], 6);
    knot(b, fx, 0.022, z, 0.03);
    both((s) => knot(b, lx + s * 0.1, 0.135, z, 0.024));
  }
  for (let k = 0; k < 7; k++) pole(b, [-0.145 + k * 0.024, 0.163, -0.23], [-0.145 + k * 0.024, 0.163, 0.29], 0.012, k % 2 ? '#d8b67c' : '#c79a5c', { around: 4, tip: 'none' });
  // La voile : deux vergues qui s'ouvrent, l'étoffe creusée entre elles.
  const foot: Vec3 = [lx, 0.14, 0.36];
  const [low, high]: Vec3[] = [[lx - 0.03, 0.42, -0.47], [lx - 0.02, 0.98, -0.1]];
  const spar = (to: Vec3, bow: Vec3): ((f: number) => Vec3) => (f) => { const p = along(foot, to, f); const q = Math.sin(f * Math.PI); return [p[0] + bow[0] * q, p[1] + bow[1] * q, p[2] + bow[2] * q]; };
  const [boom, yard] = [spar(low, [0, -0.045, 0]), spar(high, [0, 0.04, 0.06])];
  const claw: Spot = (u, v) => {
    const f = 0.06 + u * 0.94;
    const p = along(boom(f), yard(f), v);
    const q = Math.sin(v * Math.PI);
    return [p[0] - q * 0.11 * u, p[1], p[2] + q * 0.13 * u ** 2];
  };
  cloth(b, claw, 7, 5, (i) => (i === 2 || i === 5 ? cream(b, 0.004) : team(b, 0.004)), 0);
  for (const line of [boom, yard]) b.use(WOOD_DARK, { snow: 0.4 }).tube(seq(6).map(line), [0.014, 0.015, 0.014, 0.013, 0.011, 0.009, 0.005], 5);
  pole(b, [lx, -0.05, 0.05], [lx, 0.66, 0.11], 0.016, WOOD_DARK, { around: 6 });
  b.use(ROPE).tube([[lx, 0.65, 0.11], [fx + 0.03, 0.13, 0.26]], 0.004, 3);
  b.tube([low, [lx, 0.16, -0.36]], 0.004, 3);
  // Le chargement : ballots sur la claie, jarres et vivres dans la coque.
  bale(b, -0.075, 0.175, 0.17, 0.08, [0.13, 0.085, 0.17], '#d9b37a');
  bale(b, -0.08, 0.175, -0.06, -0.05, [0.13, 0.075, 0.15], '#c98f5a');
  rolled(b, -0.075, 0.25, -0.06, 0.1, 0.15, 0.03, CREAM, '#a5623a');
  jar(b, lx, -0.13, 0.95, CLAY, 0.07);
  jar(b, lx + 0.005, -0.27, 0.85, '#d08a52', 0.07);
  basket(b, lx, 0.22, 0.85, '#8fbf45', 0.06);
  basket(b, lx, -0.4, 0.62, '#f0a53a', 0.09, 7);
  return b.build(0.5);
};

/** La caravelle : château arrière, voiles rayées. */
const caravel = (): MeshData => {
  const b = new Builder(5112);
  const fs = [0, 0.1, 0.2, 0.3, 0.42, 0.54, 0.66, 0.77, 0.87, 0.94, 1];
  const plan = (f: number): number => 0.205 * Math.min(1, 0.68 + f * 0.95) * (1 - Math.max(0, (f - 0.5) / 0.5) ** 2.4) + 0.004;
  const side: Side = (f, v) => {
    const top = 0.125 + 0.24 * Math.abs(f - 0.5) ** 2;
    const keel = -0.25 + Math.max(0, f - 0.75) ** 2 * 2.6;
    return [plan(f) * (0.1 + 0.9 * Math.sin(Math.min(1, v * 1.15) * 1.5708) ** 0.75) * (v > 0.9 ? 0.97 : 1), lerp(keel, top, v), -0.66 + f * (1.12 + v * 0.16) - (1 - v) * 0.0];
  };
  hull(b, side, fs, [0, 0.38, 0.62, 0.8, 1], (k, r) => (r === 1 ? b.use('#5d4636', { vary: 0.02, snow: 0 }) : r === 4 ? b.use('#c9915a', { vary: 0.04, snow: 0.4 }) : b.use(r === 2 ? '#9a653c' : '#b07a48', { vary: 0.05, snow: 0.2 })), { floor: 0.8, inside: '#a06e42', deck: '#cfa46c' });
  b.use('#6b4429', { snow: 0.5 });
  for (const v of [0.8, 1]) rail(b, side, fs, v, v === 1 ? 0.014 : 0.009);
  // Les châteaux : des murs qui montent du plat-bord, une frise à la couleur du joueur.
  const castle = (from: number, to: number, h: number, n: number): void => {
    const steps = seq(n).map((k) => lerp(from, to, k));
    const wall = (f: number, s: number, y: number, w = 1): Vec3 => { const p = side(f, 1); return [p[0] * s * w, p[1] + y, p[2]]; };
    for (let k = 1; k <= n; k++) for (const s of [-1, 1]) {
      const [f, g] = [steps[k - 1], steps[k]];
      const turn = (q: Vec3[]): Vec3[] => (s > 0 ? q.reverse() : q);
      b.use(k % 2 ? '#b98450' : '#a8743f', { vary: 0.04, snow: 0.3 }).face(turn([wall(f, s, 0), wall(g, s, 0), wall(g, s, h * 0.55), wall(f, s, h * 0.55)]));
      b.use(k % 2 ? WHITE : CREAM, { tint: k % 2 ? 1 : 0, vary: 0.01, snow: 0.3 }).face(turn([wall(f, s, h * 0.55), wall(g, s, h * 0.55), wall(g, s, h), wall(f, s, h)]));
      b.use('#8d5f38', { snow: 0.3 }).face(turn([wall(f, s, h, 0.93), wall(g, s, h, 0.93), wall(g, s, h * 0.76, 0.93), wall(f, s, h * 0.76, 0.93)]));
    }
    for (let k = 1; k <= n; k++) b.use('#cfa46c', { vary: 0.05, snow: 0.8 }).face([wall(steps[k - 1], 1, h * 0.76), wall(steps[k - 1], -1, h * 0.76), wall(steps[k], -1, h * 0.76), wall(steps[k], 1, h * 0.76)]);
    for (const [f, face] of [[from, -1], [to, 1]] as const) {
      const q = [wall(f, -1, -0.04), wall(f, 1, -0.04), wall(f, 1, h), wall(f, -1, h)];
      b.use('#a8743f', { vary: 0.02, snow: 0.3 }).face(face > 0 ? q : [...q].reverse());
      // Vu du pont, le dedans du mur.
      const inner = [wall(f, -1, h * 0.7, 0.95), wall(f, 1, h * 0.7, 0.95), wall(f, 1, h, 0.95), wall(f, -1, h, 0.95)].map(([x, y, z]): Vec3 => [x, y, z - face * 0.012]);
      b.use('#8d5f38', { snow: 0.3 }).face(face > 0 ? inner.reverse() : inner);
    }
    b.use('#6b4429', { snow: 0.6 });
    both((s) => b.tube(steps.map((f) => wall(f, s, h + 0.004)), 0.012, 5));
    for (const f of [from, to]) b.tube([wall(f, -1, h + 0.004), wall(f, 1, h + 0.004)], 0.012, 5);
  };
  castle(0, 0.3, 0.17, 4);
  castle(0.8, 0.95, 0.09, 2);
  // Le tableau arrière : fenêtres et lanterne.
  const stern = side(0, 1);
  both((s) => {
    b.use('#6b4429').move(s * 0.058, 0.215, stern[2] - 0.004, () => b.box(0.062, 0.062, 0.014, { bevel: 0, middle: true }));
    b.use(LAMP, { glow: 1, snow: 0, vary: 0 }).move(s * 0.058, 0.215, stern[2] - 0.009, () => b.box(0.044, 0.044, 0.012, { bevel: 0, middle: true }));
  });
  pole(b, [0, 0.3, -0.655], [0, 0.44, -0.695], 0.009, WOOD_DARK, { around: 5, tip: 'none' });
  b.move(0, 0.545, -0.697, () => lantern(b, 0.8, BRASS));
  // Beaupré, mâts, vergues, nid-de-pie.
  pole(b, [0, 0.2, 0.52], [0, 0.345, 0.77], 0.015, WOOD_DARK, { around: 6 });
  for (const [z, h, r] of [[-0.02, 1.12, 0.02], [0.36, 0.86, 0.016], [-0.44, 0.84, 0.014]]) pole(b, [0, 0, z], [0, h, z - 0.01], r, WOOD_DARK, { around: 6, bend: 0 });
  b.use('#8d5f38').move(0, 0.93, -0.03, () => b.lathe([[0.02, 0], [0.045, 0.012], [0.052, 0.05], [0.042, 0.05], [0.036, 0.016], [0, 0.015]], 9));
  square(b, 0.35, 0.02, 0.56, 0.5, 7, 0.13);
  square(b, 0.36, 0.385, 0.38, 0.37, 5, 0.09);
  // L'artimon latin.
  const [tack, peak, clew]: Vec3[] = [[0.018, 0.4, -0.25], [0.018, 0.9, -0.6], [0.1, 0.38, -0.7]];
  const lateen: Spot = (u, v) => { const p = along(along(tack, peak, v), clew, (1 - u) * 0.97); return [p[0] + Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.06, p[1], p[2]]; };
  cloth(b, lateen, 4, 4, (i) => (i % 2 ? cream(b, 0.004) : team(b, 0.004)), 0);
  pole(b, along(peak, tack, 1.12), along(tack, peak, 1.06), 0.01, WOOD_DARK, { around: 5, tip: 'none' });
  // Haubans et étai.
  b.use('#8a6f4a', { snow: 0.2 });
  both((s) => { for (const z of [-0.12, -0.06]) b.tube([[s * 0.195, 0.14, z], [0, 0.92, -0.03]], 0.0045, 3); });
  b.tube([[0, 1.08, -0.03], [0, 0.85, 0.35], [0, 0.343, 0.76]], 0.0045, 3);
  // Le pont : tonneaux, caisses, ballot.
  keg(b, -0.095, 0.05, 0.12, 0.046, 0.11);
  keg(b, -0.09, 0.05, 0.22, 0.042, 0.1);
  keg(b, 0.11, 0.05, -0.16, 0.044, 0.105);
  crate(b, 0.09, 0.05, 0.12, 0.1, 0.1);
  crate(b, 0.075, 0.05, 0.235, 0.085, -0.15);
  bale(b, -0.09, 0.05, -0.15, 0.1, [0.12, 0.075, 0.1], '#e2c48c');
  pennon(b, [0, 1.08, -0.03], 0.13, 0.008, 0.2);
  return b.build(0.5);
};

/** Le petit cargo : une coque de jouet, des caisses de toutes les couleurs. */
const freighter = (): MeshData => {
  const b = new Builder(5113);
  const fs = [0, 0.06, 0.16, 0.3, 0.45, 0.6, 0.72, 0.82, 0.9, 0.96, 1];
  const side: Side = (f, v) => {
    const half = 0.225 * Math.min(1, (0.42 + f * 3.4) ** 0.6) * (1 - Math.max(0, (f - 0.55) / 0.45) ** 2.6) + 0.004;
    const top = 0.15 + Math.max(0, f - 0.55) ** 2 * 0.75 + Math.max(0, 0.15 - f) * 0.25;
    return [half * (0.3 + 0.7 * Math.sin(Math.min(1, v * 1.4) * 1.5708) ** 0.6), lerp(-0.25, top, v), -0.68 + f * (1.24 + v * 0.14) - (f < 0.1 ? v * 0.02 : 0)];
  };
  hull(b, side, fs, [0, 0.6, 0.7, 0.93, 1], (_, r) => (r === 1 ? b.use('#c2543e', { vary: 0, snow: 0 }) : r === 2 ? b.use('#fff3dc', { vary: 0, snow: 0.1 }) : b.use(r === 3 ? '#2f8f9a' : '#fff3dc', { vary: 0, snow: 0.3 })), { floor: 0.8, inside: '#e9dcc2', deck: '#c98a5c' });
  b.use('#fff3dc', { snow: 0.6, vary: 0 });
  rail(b, side, fs, 1, 0.016);
  // Hublots cerclés, une ancre, une bouée.
  both((s) => {
    for (const f of [0.2, 0.32, 0.44]) { const p = side(f, 0.83); b.move(s * (p[0] + 0.001), p[1], p[2], () => b.roll(-s * Math.PI / 2, () => { b.use(BRASS, { glow: 1, snow: 0, vary: 0 }).lathe([[0.025, -0.004], [0.022, 0.008], [0.014, 0.008]], 8); b.use('#24414f', { glow: 1, snow: 0, vary: 0 }).lathe([[0.016, 0.006], [0, 0.007]], 8); })); }
    const p = side(0.86, 0.72);
    b.use('#3b4550', { snow: 0 }).tube([[s * (p[0] + 0.012), p[1] + 0.06, p[2]], [s * (p[0] + 0.008), p[1] - 0.02, p[2]]], 0.008, 4);
    b.tube([[s * (p[0] + 0.012), p[1] + 0.008, p[2] - 0.034], [s * (p[0] + 0.01), p[1] - 0.022, p[2]], [s * (p[0] + 0.0), p[1] + 0.008, p[2] + 0.034]], [0.003, 0.009, 0.003], 4);
  });
  // Le château : deux étages ronds, la passerelle vitrée, la cheminée.
  const deck = 0.07;
  b.use('#fffaf0', { vary: 0, snow: 0.5 });
  pillow(b, 0, deck + 0.075, -0.46, 0.155, 0.1, 0.15, 2, 5);
  b.use('#f6c65b', { vary: 0, snow: 0.5 }).move(0, deck + 0.168, -0.46, () => b.box(0.34, 0.018, 0.32, { bevel: 0.007 }));
  b.use('#fffaf0', { vary: 0, snow: 0.5 }).move(0, deck + 0.18, -0.42, () => b.box(0.25, 0.13, 0.17, { bevel: 0.03 }));
  b.use('#2f5f78', { glow: 1, snow: 0, vary: 0 }).move(0, deck + 0.225, -0.42, () => b.box(0.256, 0.05, 0.176, { bevel: 0.024 }));
  b.use('#fffaf0', { vary: 0, snow: 0 });
  for (const x of [-0.045, 0.045]) b.move(x, deck + 0.222, -0.4, () => b.box(0.01, 0.056, 0.14, { bevel: 0 }));
  b.use('#fffaf0', { vary: 0, snow: 0.7 }).move(0, deck + 0.308, -0.42, () => b.box(0.28, 0.022, 0.2, { bevel: 0.009 }));
  b.move(0, deck + 0.17, -0.565, () => b.pitch(-0.1, () => {
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.058, 0], [0.058, 0.13]], 12);
    b.use('#fff3dc', { vary: 0 }).lathe([[0.058, 0.13], [0.0585, 0.17]], 12);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.0585, 0.17], [0.058, 0.215]], 12);
    b.use('#33363d', { vary: 0, snow: 0.2 }).lathe([[0.062, 0.21], [0.064, 0.25], [0.048, 0.25], [0.046, 0.225], [0, 0.224]], 12);
  }));
  b.use('#f2743f', { vary: 0, snow: 0.2 }).move(0.0, deck + 0.105, -0.318, () => b.pitch(Math.PI / 2, () => b.lathe([[0.022, 0], [0.042, 0], [0.042, 0.016], [0.022, 0.016], [0.022, 0]], 11, { smooth: false })));
  // Deux cales sous leur bâche, entre elles le mât de charge.
  const hatch = (z: number, long: number, w: number): void => {
    b.use('#e9dcc2', { vary: 0, snow: 0.4 }).move(0, deck - 0.01, z, () => b.box(w * 2 + 0.03, 0.075, long + 0.03, { bevel: 0.01 }));
    const tarp = tilt(w, deck + 0.062, 0.085, z - long / 2, z + long / 2, { close: 0.18, full: 0.5 });
    sheet(b, tarp, 6, 5, (_, j) => (j === 2 ? cream(b, 0) : team(b, 0)));
    for (const v of [0.4, 0.6]) lashing(b, tarp, v, 0.005, 0.004);
  };
  hatch(-0.13, 0.27, 0.13);
  // Caisses et fûts sur l'avant.
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string): void => {
    b.use(c, { vary: 0.02, snow: 0.6 }).move(x, deck + y, z, () => b.box(w, h, d, { bevel: 0.007 }));
    b.use(mix(c, '#ffffff', 0.4), { vary: 0, snow: 0.4 });
    for (const q of [-0.3, 0.3]) b.move(x, deck + y - 0.001, z + q * d, () => b.box(w + 0.006, h + 0.005, 0.012, { bevel: 0 }));
  };
  box(-0.075, 0, 0.22, 0.13, 0.11, 0.19, '#f0b43c');
  box(0.075, 0, 0.22, 0.13, 0.11, 0.19, '#ef8f6b');
  box(0.0, 0.112, 0.22, 0.13, 0.1, 0.19, '#74b56a');
  for (const [x, z, c] of [[-0.055, 0.37, '#6fa9d8'], [0.055, 0.37, '#f6d36b'], [0, 0.425, '#ef8f6b']] as const) {
    b.use(c, { vary: 0, snow: 0.5 }).move(x, deck, z, () => b.lathe([[0.036, 0], [0.036, 0.1], [0, 0.101]], 9));
    b.use(mix(c, '#ffffff', 0.4), { vary: 0 }).move(x, deck + 0.05, z, () => b.lathe([[0.036, 0], [0.0395, 0.005], [0.036, 0.01]], 9));
  }
  b.use('#f6c65b', { vary: 0, snow: 0.4 }).tube([[0, deck, 0.06], [0, 0.62, 0.06]], [0.018, 0.012], 7);
  b.tube([[0, 0.14, 0.075], [0.0, 0.52, 0.34]], [0.012, 0.008], 6);
  b.tube([[0, 0.14, 0.045], [0.0, 0.5, -0.16]], [0.012, 0.008], 6);
  b.use('#4a4d55', { snow: 0 });
  for (const [y, z] of [[0.52, 0.34], [0.5, -0.16]]) b.tube([[0, 0.61, 0.06], [0, y, z]], 0.004, 3);
  b.tube([[0, 0.52, 0.34], [0, deck + 0.225, 0.3]], 0.004, 3);
  b.use('#fff2c0', { glow: 2, snow: 0, vary: 0 }).move(0, 0.635, 0.06, () => b.ball(0.018, 0.018, 0.018, { detail: 0 }));
  // Un pavillon à la proue.
  const bow = side(0.97, 1);
  b.use('#fffaf0', { vary: 0 }).tube([[0, bow[1] - 0.02, bow[2]], [0, bow[1] + 0.15, bow[2] + 0.02]], 0.006, 4);
  cloth(b, (u, v) => [0.004 + u * 0.1, bow[1] + 0.085 + v * 0.06, bow[2] + 0.018 + Math.sin(u * 5) * 0.012], 3, 1, () => team(b, 0.03));
  return b.build(0.5);
};

// -------------------------------------------------------- marchandises

/** Un cauri posé sur le dos, sa fente en l'air. */
function cowrie(b: Builder, s = 1, detail = 1): void {
  b.use('#f0cfa0', { vary: 0.04, snow: 0.3 }).ball(0.037 * s, 0.021 * s, 0.05 * s, { detail });
  if (detail) b.use(COWRIE, { vary: 0.02, snow: 0.3 }).move(0, 0.006 * s, 0, () => b.ball(0.03 * s, 0.02 * s, 0.042 * s, { detail }));
  b.use('#7a4e38', { snow: 0, vary: 0 }).move(0, (detail ? 0.026 : 0.021) * s, 0, () => b.box(0.008 * s, 0.005 * s, 0.062 * s, { bevel: 0, middle: true }));
}
/** Un collier de cauris pendu entre deux points, `sag` plus bas au milieu. */
function necklace(b: Builder, from: Vec3, to: Vec3, sag: number, n: number, s = 0.62): void {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - sag * Math.max(0, Math.sin(f * Math.PI)) ** 0.6, p[2] + 0.004]; };
  b.use('#a5623a', { snow: 0.2 }).tube(seq(6).map(at), 0.004, 3);
  for (let k = 0; k < n; k++) {
    const [p, q] = [at((k + 0.5) / n), at((k + 0.9) / n)];
    b.move(p[0], p[1], p[2] + 0.012, () => b.roll(Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2, () => b.pitch(Math.PI / 2, () => cowrie(b, s, 0))));
  }
}
/** Une grande coquille Saint-Jacques dressée, face à +z : un disque de côtes parti de la charnière, en bas, et ses deux oreilles. */
function scallop(b: Builder, r: number, dark = '#ee7f62', pale = '#fff0df'): void {
  const [n, open] = [9, 2.25];
  // `a` fait le tour du bord, `t` va de la charnière au bord ; le bord ondule d'une côte à l'autre.
  const at = (a: number, t: number, lift: number, back = 1): Vec3 => [Math.sin(a) * r * t, (0.96 + Math.cos(a)) * r * t, back * r * (Math.sin(Math.min(1, t) * 2) * 0.24 + lift * 0.075 * t)];
  const rows = [0.08, 0.4, 0.74, 1];
  for (let k = 0; k < n; k++) {
    const [p, q] = [-open + (k / n) * open * 2, -open + ((k + 1) / n) * open * 2];
    const m = (p + q) / 2;
    for (let i = 1; i < rows.length; i++) {
      const [s, t] = [rows[i - 1], rows[i]];
      const end = i === rows.length - 1 ? 1.07 : t;
      b.use(mix(dark, pale, [0.1, 0.85, 0.35][i - 1]), { vary: 0.02, snow: 0.4 });
      b.face([at(m, end, 1), at(p, t, 0), at(p, s, 0), at(m, s, 1)]).face([at(q, t, 0), at(m, end, 1), at(m, s, 1), at(q, s, 0)]);
    }
    b.use('#f3cdb6', { vary: 0.03, snow: 0.4 }).face([at(p, 0.08, 0, 0.7), at(p, 1, 0, 0.7), at(q, 1, 0, 0.7), at(q, 0.08, 0, 0.7)]);
  }
  b.use(mix(dark, pale, 0.25), { vary: 0.02, snow: 0.3 }).move(0, r * 0.1, r * 0.02, () => b.slab([[-r * 0.2, -r * 0.14], [r * 0.2, -r * 0.14], [r * 0.46, r * 0.2], [0, r * 0.26], [-r * 0.46, r * 0.2]], r * 0.14));
}
/** Une corbeille plate et ce qu'elle offre. */
function tray(b: Builder, x: number, y: number, z: number, s: number, fill: string, n = 6, tall = 0.03): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#c69753', { vary: 0.05, snow: 0.3 }).lathe([[0.06, 0], [0.092, 0.05], [0.082, 0.05], [0, 0.034]], 9);
    for (let k = 0; k < n; k++) {
      const [a, out] = [(k * TAU) / Math.max(1, n - 1), k ? 0.05 : 0];
      b.use(fill, { vary: 0.13, snow: 0.4 }).move(Math.cos(a) * out, 0.056 + (k ? 0 : 0.018), Math.sin(a) * out, () => b.ball(0.031, tall, 0.031, { detail: 0 }));
    }
  }));
}
/** Une balance : un poteau, un fléau qui penche à peine, deux plateaux. */
function scales(b: Builder, h: number, w: number): void {
  pole(b, [0, -0.15, 0], [0, h + 0.05, 0], 0.02, WOOD_DARK, { tip: 'point' });
  for (const q of [0.4, 2.5, 4.6]) pole(b, [Math.cos(q) * 0.1, 0.0, Math.sin(q) * 0.1], [0, 0.12, 0], 0.012, WOOD, { around: 4, tip: 'none' });
  const lean = 0.045;
  pole(b, [-w, h + lean, 0.012], [w, h - lean, 0.012], 0.013, WOOD, { around: 5, both: true, bend: 0 });
  knot(b, 0, h, 0.012, 0.03);
  both((s) => {
    const y = h - s * lean;
    const low = y - 0.21;
    b.use(ROPE, { vary: 0 });
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; b.tube([[s * w * 0.94, y, 0.012], [s * w * 0.94 + Math.cos(a) * 0.066, low + 0.012, 0.012 + Math.sin(a) * 0.066]], 0.004, 3); }
    b.move(s * w * 0.94, low, 0.012, () => {
      b.use(BRONZE, { vary: 0.03, snow: 0.3 }).lathe([[0.03, -0.012], [0.074, 0.014], [0.068, 0.014], [0, -0.004]], 10);
      if (s < 0) for (const [x, z] of [[-0.02, 0.01], [0.022, -0.012]]) rock(b, x, 0.016, z, 0.024, '#8b98a5');
      else for (let k = 0; k < 4; k++) b.use(k % 2 ? '#f0c04a' : '#e59a35', { vary: 0.08 }).move(Math.cos(k * 1.6) * 0.026, 0.014 + (k === 3 ? 0.014 : 0), Math.sin(k * 1.6) * 0.026, () => b.ball(0.021, 0.018, 0.021, { detail: 0 }));
    });
  });
}
/** Les bâtons de compte : pendus à une traverse, une entaille par dette. */
function tallies(b: Builder, w: number, h: number, n: number): void {
  both((s) => pole(b, [s * w * 0.5, -0.15, 0], [s * w * 0.5, h + 0.02, 0], 0.013, WOOD_DARK, { around: 5 }));
  pole(b, [-w * 0.6, h, 0], [w * 0.6, h, 0], 0.011, WOOD, { around: 5, both: true });
  for (let k = 0; k < n; k++) {
    const x = ((k + 0.5) / n - 0.5) * w * 0.86;
    const long = 0.15 + (k % 3) * 0.022;
    b.use(ROPE, { vary: 0 }).tube([[x, h, 0.004], [x, h - 0.04, 0.008]], 0.004, 3);
    b.use(k % 2 ? '#ecd3a4' : '#dcb983', { vary: 0.04, snow: 0.2 }).move(x, h - 0.04 - long, 0.01, () => b.box(0.021, long, 0.016, { bevel: 0 }));
    b.use(k % 3 ? '#4a3427' : '#a5432f', { vary: 0, snow: 0 });
    for (let q = 0; q < 3 + (k % 2); q++) b.move(x, h - 0.075 - q * 0.026, 0.0112, () => b.box(0.0225, 0.007, 0.0165, { bevel: 0 }));
  }
}
/** Un tapis tissé : bordure, losanges, franges. */
function rug(b: Builder, x: number, y: number, z: number, yaw: number, w: number, d: number, [field, edge, mark]: readonly [string, string, string]): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    const lay = (rim: number, up: number, color: string): void => { const [p, q] = [w / 2 - rim, d / 2 - rim]; b.use(color, { vary: 0.02, snow: 0.7 }).face([[-p, up, q], [p, up, q], [p, up, -q], [-p, up, -q]]); };
    b.use(edge, { vary: 0.02, snow: 0.7 }).box(w, 0.01, d, { bevel: 0 });
    lay(w * 0.07, 0.013, mark);
    lay(w * 0.12, 0.016, field);
    const n = Math.max(1, Math.round((d / w) * 1.6));
    for (let k = 0; k < n; k++) {
      const c = ((k + 0.5) / n - 0.5) * d * 0.72;
      for (const [q, up, color] of [[0.3, 0.019, mark], [0.15, 0.022, edge]] as const) b.use(color, { vary: 0.02, snow: 0.7 }).face([[0, up, c + q * w * 0.75], [w * q, up, c], [0, up, c - q * w * 0.75], [-w * q, up, c]]);
    }
    for (let k = 0; k < 7; k++) both((s) => b.use(CREAM, { vary: 0.04, snow: 0.5 }).move(((k + 0.5) / 7 - 0.5) * w, 0, s * (d / 2 + 0.012), () => b.box(w * 0.05, 0.007, 0.024, { bevel: 0 })));
  }));
}
/** Une pointe d'étoffe qui pend entre `p` et `q`, visible des deux côtés. */
function flap(b: Builder, p: Vec3, q: Vec3, drop: number, paint: () => void, out = 0): void {
  const m: Vec3 = [(p[0] + q[0]) / 2, Math.min(p[1], q[1]) - drop, (p[2] + q[2]) / 2 + out];
  for (const t of [[p, m, q], [q, m, p]]) { paint(); b.face(t); }
}
/** Une guirlande de fanions entre deux points, un sur deux à la couleur du joueur. */
function bunting(b: Builder, from: Vec3, to: Vec3, sag: number, n: number): void {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - sag * Math.sin(f * Math.PI), p[2]]; };
  b.use(ROPE, { vary: 0, snow: 0.2 }).tube(seq(6).map(at), 0.005, 3);
  for (let k = 0; k < n; k++) flap(b, at((k + 0.14) / n), at((k + 0.86) / n), 0.075, () => (k % 2 ? cream(b, 0.03) : team(b, 0.03)));
}

// ------------------------------------------------------------- marché

const COUNTER = ['#c79a66', '#b98b5c', '#d2a873'] as const;
/** Des planches sur deux tréteaux, le long de x. */
function counter(b: Builder, w: number, d: number, h: number): void {
  both((s) => { for (const q of [-1, 1]) pole(b, [s * w * 0.4, -0.12, q * d * 0.42], [s * w * 0.36, h, q * d * 0.2], 0.013, WOOD_DARK, { around: 4, tip: 'none' }); });
  for (let k = 0; k < 3; k++) b.use(COUNTER[k], { vary: 0.05, snow: 0.6 }).move((k - 1) * 0.008, h, ((k - 1) * d) / 3, () => b.box(w, 0.022, d / 3 - 0.004, { bevel: 0 }));
}
/** Un étal : quatre perches et sa toile rayée, plus haute derrière ; à la charpente, on n'en a tendu que la moitié. */
function booth(b: Builder, w: number, d: number, stage: Stage, flip = 0): void {
  both((s) => {
    pole(b, [s * w * 0.5, -0.25, d / 2 + 0.03], [s * w * 0.5, 0.4, d / 2 + 0.03], 0.016, WOOD_DARK);
    pole(b, [s * w * 0.48, -0.25, -d / 2], [s * w * 0.48, 0.63, -d / 2], 0.017, WOOD_DARK);
    knot(b, s * w * 0.5, 0.375, d / 2 + 0.036, 0.024);
    if (stage === 1) pole(b, [s * w * 0.5, 0.4, d / 2 + 0.05], [s * w * 0.48, 0.6, -d / 2 - 0.02], 0.012, WOOD, { around: 5, both: true });
  });
  for (const [y, z] of [[0.402, d / 2 + 0.05], [0.592, -d / 2 - 0.01]]) pole(b, [-w * 0.58, y, z], [w * 0.58, y, z], 0.013, WOOD, { around: 5, both: true });
  const top = pan([-w / 2 - 0.03, 0.4, d / 2 + 0.06], [w / 2 + 0.03, 0.4, d / 2 + 0.06], [w / 2, 0.6, -d / 2 - 0.02], [-w / 2, 0.6, -d / 2 - 0.02], 0.028);
  if (stage === 1) { cloth(b, (u, v) => over(top, u * 0.42, v, 0.02), 3, 3, (i) => (i % 2 ? cream(b) : team(b))); return; }
  const n = 7;
  cloth(b, (u, v) => over(top, u, v, 0.02), n, 3, (i) => ((i + flip) % 2 ? cream(b) : team(b)));
  for (let i = 0; i < n; i++) flap(b, over(top, i / n, 0, 0.018), over(top, (i + 1) / n, 0, 0.018), 0.075, () => ((i + flip) % 2 ? cream(b, 0.015) : team(b, 0.015)), 0.008);
}

const market = (stage: Stage): MeshData => {
  const b = new Builder(5001);
  ground(b, (a) => 0.775 + 0.02 * Math.sin(a * 3 + 0.6), 5);
  // La halle au fond, un étal de chaque côté, la place au milieu ouverte vers +z.
  const [hx, top] = [0.445, 0.86];
  const back = pan([hx, 0.44, -0.615], [-hx, 0.44, -0.605], [-hx + 0.03, top, -0.43], [hx - 0.03, top, -0.445], 0.014);
  const front = pan([-hx, 0.52, -0.2], [hx, 0.52, -0.215], [hx - 0.03, top, -0.445], [-hx + 0.03, top, -0.43], 0.014);
  const feet: ReadonlyArray<readonly [number, number, number]> = [[-0.385, -0.555, 0.48], [0.385, -0.565, 0.48], [-0.395, -0.25, 0.55], [0.395, -0.26, 0.55], [-0.385, -0.435, top - 0.03], [0.385, -0.445, top - 0.03]];
  const left = (draw: () => void): void => void b.move(-0.485, 0, 0.115, () => b.turn(1.02, draw));
  const right = (draw: () => void): void => void b.move(0.49, 0, 0.1, () => b.turn(-1.02, draw));
  const [w, d] = [0.44, 0.24];
  if (stage === 0) {
    for (const [x, z] of feet.slice(0, 4)) for (let k = 0; k < 3; k++) rock(b, x + Math.sin(k * 2.1) * 0.05, 0.02, z + Math.cos(k * 2.1) * 0.05, 0.043);
    pegs(b, (u) => { const a = u * TAU; return [Math.max(-0.46, Math.min(0.46, Math.sin(a) * 0.62)), -0.42 + Math.max(-0.21, Math.min(0.21, Math.cos(a) * 0.3))]; }, 8, 0.1);
    for (const at of [left, right]) at(() => both((s) => { for (const q of [-1, 1]) { rock(b, s * w * 0.5 + 0.04, 0.015, (q * d) / 2 + 0.02, 0.038); pole(b, [s * w * 0.5, -0.2, (q * d) / 2], [s * w * 0.5, 0.16 + b.random() * 0.08, (q * d) / 2], 0.016, WOOD_PALE, { around: 5 }); } }));
    for (let k = 0; k < 5; k++) pole(b, [-0.3, 0.035 + (k > 2 ? 0.045 : 0), -0.5 + (k % 3) * 0.055 + (k > 2 ? 0.025 : 0)], [0.32, 0.035 + (k > 2 ? 0.045 : 0), -0.47 + (k % 3) * 0.05 + (k > 2 ? 0.025 : 0)], 0.024, k % 2 ? WOOD : WOOD_PALE, { both: true });
    for (const [x, z, a] of [[0.16, -0.24, 0.3], [0.3, -0.2, 0.9], [0.24, -0.12, 0.5]]) sheaf(b, x, 0.05, z, 1, a, true);
    // Les toiles attendent, roulées.
    for (const [x, y, z, tint] of [[-0.36, 0.022, 0.46, 1], [-0.33, 0.022, 0.54, 0], [-0.345, 0.082, 0.5, 1]]) b.move(x, y + 0.036, z, () => b.turn(0.4, () => b.roll(Math.PI / 2, () => { if (tint) team(b, 0); else cream(b, 0); b.move(0, -0.15, 0, () => b.lathe([[0, 0], [0.036, 0.001], [0.036, 0.299], [0, 0.3]], 8)); })));
    heap(b, 0.4, 0.44, 0.12, 8, 0.043, [STONE, '#a19a8e']);
    return b.build();
  }
  for (const [x, z, h] of feet) pole(b, [x, -0.28, z], [x, h, z], 0.025, WOOD_DARK);
  for (const [i, j] of [[0, 1], [2, 3], [4, 5]]) pole(b, [feet[i][0] - 0.06, feet[i][2] - 0.01, feet[i][1]], [feet[j][0] + 0.06, feet[j][2] - 0.01, feet[j][1]], 0.02, WOOD, { both: true });
  left(() => booth(b, w, d, stage));
  right(() => booth(b, w, d, stage, 1));
  if (stage === 1) {
    for (let k = 0; k < 7; k++) for (const p of [back, front]) pole(b, p((k + 0.5) / 7, 0), p((k + 0.5) / 7, 1.02), 0.013, k % 2 ? WOOD : WOOD_PALE, { around: 4, tip: 'none' });
    cover(b, front, { rows: 2, from: 0, to: 0.55, u0: 0.52, u1: 1, width: 0.11 });
    ladder(b, [-0.22, 0, -0.02], [-0.2, 0.78, -0.36]);
    for (const [x, z, a] of [[0.12, -0.12, 0.3], [0.24, -0.08, 0.8]]) sheaf(b, x, 0.05, z, 1, a, true);
    pile(b, -0.31, 0.45, 0.5, 6);
    bale(b, 0.4, 0.02, 0.46, 0.5, [0.17, 0.1, 0.13], '#d9b37a');
    pennon(b, [0, top, -0.44], 0.32, 0.012, 0.24);
    return b.build();
  }
  const straw = { rows: 4, width: 0.116, thick: 0.045 } as const;
  cover(b, back, { ...straw, rows: 3, width: 0.125 });
  cover(b, front, straw);
  ridgecap(b, [-hx + 0.03, top + 0.045, -0.43], [hx - 0.03, top + 0.045, -0.445]);
  wattle(b, (u) => [lerp(-0.385, 0.385, u), -0.56], 0, 1, 0.34, 4, 4, 0);
  // Deux toiles à cheval sur le faîte, l'auvent rayé devant.
  both((s) => { for (const p of [front, back]) cloth(b, (u, v) => over(p, 0.5 + (p === front ? s : -s) * 0.29 + (u - 0.5) * 0.17, 0.1 + v * 0.93, 0.118 + v * 0.035), 1, 4, (_, j) => (j === 1 ? cream(b, 0) : team(b, 0))); });
  both((s) => pole(b, [s * 0.31, -0.2, -0.045], [s * 0.31, 0.445, -0.05], 0.015, WOOD_DARK));
  const lip = pan([-0.33, 0.41, -0.02], [0.33, 0.41, -0.025], [0.31, 0.56, -0.235], [-0.31, 0.56, -0.23], 0.025);
  cloth(b, lip, 7, 3, (i) => (i % 2 ? cream(b) : team(b)));
  for (let i = 0; i < 7; i++) flap(b, lip(i / 7, 0), lip((i + 1) / 7, 0), 0.065, () => (i % 2 ? cream(b, 0.015) : team(b, 0.015)), 0.004);
  // Le comptoir de la halle : jarres et corbeilles.
  b.move(0, 0, -0.17, () => {
    counter(b, 0.56, 0.17, 0.16);
    tray(b, -0.2, 0.182, 0.015, 0.8, '#d8344a');
    tray(b, -0.06, 0.182, 0.03, 0.75, '#f0a53a');
    tray(b, 0.075, 0.182, 0.02, 0.8, '#8fbf45');
    jar(b, 0.205, 0.01, 0.75, CLAY, 0.182);
  });
  jar(b, 0.31, -0.4, 1.25, '#b5602f');
  // À gauche, fruits et peaux ; à droite, étoffes et colliers.
  left(() => {
    counter(b, 0.42, 0.2, 0.15);
    tray(b, -0.13, 0.172, 0.03, 0.85, '#8a4fa8');
    tray(b, 0.015, 0.172, 0.04, 0.8, '#ffd45a');
    tray(b, 0.145, 0.172, 0.02, 0.8, '#e8703a');
    rolled(b, 0, 0.172, -0.06, 0, 0.34, 0.028, HIDE[1], '#7a5232');
    tray(b, -0.12, 0.012, 0.23, 1.0, '#e8c98a', 7);
    tray(b, 0.08, 0.012, 0.25, 0.95, '#74a83e', 6, 0.036);
  });
  right(() => {
    counter(b, 0.42, 0.2, 0.15);
    ['#c9543f', '#e6b04a', '#5b7f9c', '#7f9a4f'].forEach((c, k) => rolled(b, -0.14 + k * 0.062, 0.172 + (k % 2) * 0.004, -0.005, Math.PI / 2, 0.17, 0.029, c, CREAM));
    ['#cf9f6c', '#fff1d6', '#a5623a'].forEach((c, k) => b.use(c, { vary: 0.03, snow: 0.5 }).move(0.155, 0.172 + k * 0.021, 0.01, () => b.turn(k * 0.15, () => b.box(0.085, 0.02, 0.13, { bevel: 0.006 }))));
    for (const [x, sag] of [[-0.13, 0.13], [0.0, 0.16], [0.13, 0.12]]) necklace(b, [x - 0.036, 0.385, 0.165], [x + 0.036, 0.385, 0.165], sag, 5, 0.66);
  });
  // La balance et les bâtons de compte à gauche de l'entrée, les cauris sur leur natte.
  b.move(-0.32, 0, 0.485, () => b.turn(0.2, () => scales(b, 0.42, 0.175)));
  b.move(-0.575, 0, 0.335, () => b.turn(0.95, () => tallies(b, 0.2, 0.3, 4)));
  rug(b, -0.17, 0.03, 0.66, 0.1, 0.17, 0.12, ['#e8cf96', '#b9854a', '#a5432f']);
  for (const [x, z, a] of [[-0.2, 0.65, 0.4], [-0.145, 0.68, 1.3], [-0.15, 0.63, 2.4]]) b.move(x, 0.066, z, () => b.turn(a, () => cowrie(b, 0.75, 0)));
  // Les ballots prêts à partir, à droite.
  for (const z of [0.42, 0.56]) pole(b, [0.28, 0.035, z], [0.6, 0.035, z - 0.05], 0.018, WOOD, { around: 5, both: true });
  bale(b, 0.375, 0.05, 0.5, -0.15, [0.17, 0.12, 0.2], '#e2c48c');
  bale(b, 0.532, 0.05, 0.45, -0.12, [0.15, 0.1, 0.19], '#cf9f6c');
  bale(b, 0.45, 0.165, 0.485, 0.25, [0.17, 0.09, 0.15], '#efe2c6');
  jar(b, 0.36, 0.635, 0.78);
  // Le grand mât, son fanion, une coquille au sommet et deux guirlandes jusqu'aux étals.
  pole(b, [0, 0.3, -0.44], [0, 1.4, -0.44], 0.02, WOOD_DARK, { around: 6, bend: 0.2 });
  pennon(b, [0, 1.36, -0.44], 0.14, 0.013, 0.42);
  b.move(0, 1.1, -0.41, () => scallop(b, 0.085));
  both((s) => bunting(b, [0, 1.12, -0.44], s < 0 ? [-0.62, 0.44, 0.35] : [0.625, 0.44, 0.34], 0.07, 9));
  return b.build();
};

// ---------------------------------------------------- comptoirs neutres

/** L'indigo et l'écru des marchands, jamais la couleur d'un joueur. */
const indigo = (b: Builder, sway = 0.004): void => void b.use(INDIGO, { vary: 0.04, snow: 0.5, sway });
const ecru = (b: Builder, sway = 0.004): void => void b.use(ECRU, { vary: 0.025, snow: 0.5, sway });
const RUST = '#a83f3a';
const SAFFRON = '#d9a441';
/** La seule étoffe qui change de main : une longue bannière à la couleur de qui commerce ici. */
function standard(b: Builder, x: number, y: number, z: number, h: number, yaw = 0): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    pole(b, [0, -0.25, 0], [0, h, 0], 0.018, WOOD_DARK, { around: 6, bend: 0.2 });
    b.use(BRASS, { snow: 0.3 }).move(0, h + 0.015, 0, () => b.ball(0.026, 0.03, 0.026));
    pole(b, [-0.14, h - 0.05, 0.022], [0.14, h - 0.05, 0.022], 0.011, WOOD, { around: 5, both: true, bend: 0 });
    const flag: Spot = (u, v) => [(u - 0.5) * 0.24, h - 0.055 - (1 - v) * 0.44, 0.03 + Math.sin(v * 5 + u * 1.5) * 0.014];
    const dress = (): void => void b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.3, sway: 0.012 });
    cloth(b, flag, 2, 6, dress);
    for (const s of [0, 0.5]) flap(b, flag(s, 0), flag(s + 0.5, 0), 0.07, dress);
  }));
}
/** Une potence courbe et sa lanterne. */
function crook(b: Builder, x: number, y: number, z: number, h: number, yaw: number, s = 1.15): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    b.use(WOOD_DARK, { snow: 0.5 }).tube([[0, -0.25, 0], [0, h * 0.8, 0], [0.03, h, 0], [0.09, h + 0.015, 0], [0.125, h - 0.03, 0]], [0.016, 0.014, 0.012, 0.01, 0.007], 5);
    b.move(0.12, h - 0.025, 0, () => lantern(b, s, INDIGO));
  }));
}
/** L'enseigne : une grande coquille sur son billot cerclé. */
function emblem(b: Builder, x: number, y: number, z: number, r: number, yaw: number): void {
  b.move(x, y, z, () => b.turn(yaw, () => {
    b.use('#8a5f3a', { vary: 0.04, snow: 0.5 }).lathe([[0.085, -0.25], [0.08, 0.02], [0.07, 0.13], [0, 0.132]], 9);
    b.use(BRASS, { snow: 0.2 }).move(0, 0.09, 0, () => b.lathe([[0.071, 0], [0.079, 0.007], [0.07, 0.022]], 9));
    b.move(0, 0.13, 0.01, () => b.pitch(-0.22, () => scallop(b, r * 0.72)));
  }));
}
/** Un coussin. */
const cushion = (b: Builder, x: number, y: number, z: number, color: string): void => { b.use(color, { vary: 0.03, snow: 0.5 }); pillow(b, x, y, z, 0.055, 0.026, 0.05, 1, 3); };

/** Prairie et forêt : le pavillon rond, l'auvent d'indigo, le bœuf de bât qui se repose. */
const camp = (): MeshData => {
  const b = new Builder(5201);
  ground(b, (a) => 0.68 + 0.02 * Math.sin(a * 3 + 2), 8);
  const [cx, cz] = [-0.17, -0.22];
  const n = 14;
  const skirt: Spot = (u, v) => { const r = 0.32 - v * 0.012; return [cx + Math.sin(u * TAU) * r, v * 0.33, cz + Math.cos(u * TAU) * r]; };
  const top: Spot = (u, v) => { const r = 0.4 * (1 - v) ** 1.28 + 0.012; return [cx + Math.sin(u * TAU) * r, 0.3 + v * 0.62, cz + Math.cos(u * TAU) * r]; };
  // Les murs de toile, ouverts devant, puis le toit creusé en pavillon, ses bandes d'indigo, son lambrequin.
  for (let i = 1; i < n - 1; i++) {
    const [p, q] = [i / n, (i + 1) / n];
    ecru(b, 0); b.face([skirt(p, 0), skirt(q, 0), skirt(q, 0.72), skirt(p, 0.72)]);
    indigo(b, 0); b.face([skirt(p, 0.72), skirt(q, 0.72), skirt(q, 1), skirt(p, 1)]);
    b.use('#5a4636', { vary: 0.02, snow: 0 }).face([skirt(p, 0), skirt(q, 0), skirt(q, 1), skirt(p, 1)].map(([x, y, z]): Vec3 => [cx + (x - cx) * 0.97, y, cz + (z - cz) * 0.97]).reverse());
  }
  cloth(b, top, n, 5, (i, j) => (j === 1 || (j > 1 && i % 2 === 0) ? indigo(b, 0) : ecru(b, 0)));
  for (let i = 0; i < n; i++) flap(b, top(i / n, 0), top((i + 1) / n, 0), 0.075, () => (i % 2 ? ecru(b, 0.01) : void b.use(SAFFRON, { vary: 0.03, snow: 0.4, sway: 0.01 })));
  both((s) => {
    const f = s / n;
    const [p, q] = [skirt(f, 0), skirt(f, 0.95)];
    pole(b, [p[0], -0.2, p[2]], q, 0.018, WOOD_DARK, { tip: 'none', around: 6 });
    // Les deux pans de l'entrée, retenus sur le côté.
    cloth(b, (u, v) => { const t = skirt(f * (1 - (s < 0 ? u : 1 - u) * (0.25 + v * 0.7)), v * 0.95); return [t[0], t[1], t[2] + 0.02 + Math.sin(u * 7) * 0.008]; }, 2, 3, () => indigo(b, 0));
  });
  b.use(BRASS, { snow: 0.3 }).move(cx, 0.91, cz, () => b.lathe([[0.02, 0], [0.036, 0.03], [0.012, 0.055], [0.024, 0.085], [0, 0.14]], 8));
  // L'auvent, ses ballots à l'abri.
  const shade = pan([0.13, 0.4, 0.13], [0.6, 0.38, 0.03], [0.52, 0.56, -0.34], [0.1, 0.58, -0.27], 0.035);
  for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = shade(u, v); pole(b, [p[0], -0.2, p[2]], [p[0], p[1] + 0.03, p[2]], 0.015, WOOD_DARK, { around: 5 }); }
  cloth(b, shade, 6, 3, (i) => (i % 2 ? ecru(b) : indigo(b)));
  bale(b, 0.25, 0.02, -0.2, 0.1, [0.17, 0.13, 0.15], '#e2c48c');
  bale(b, 0.43, 0.02, -0.24, -0.15, [0.16, 0.11, 0.15], '#c98f5a');
  bale(b, 0.33, 0.152, -0.215, 0.3, [0.16, 0.08, 0.13], '#8a9fc4');
  jar(b, 0.5, -0.07, 1.05, '#d08a52');
  tray(b, 0.35, 0.012, 0.0, 1.05, '#f0a53a', 7);
  tray(b, 0.2, 0.012, -0.02, 0.9, '#c9473f', 6);
  // Les tapis, la table basse de laiton, les coussins.
  rug(b, -0.15, 0.034, 0.27, 0.04, 0.26, 0.34, [RUST, '#e8cf96', INDIGO]);
  rug(b, 0.23, 0.032, 0.3, -0.32, 0.23, 0.28, [INDIGO, SAFFRON, ECRU]);
  b.move(0.23, 0.05, 0.3, () => {
    b.use(WOOD_DARK).lathe([[0.05, 0], [0.03, 0.045]], 6);
    b.use(BRASS, { glow: 1, snow: 0.2, vary: 0 }).move(0, 0.045, 0, () => b.lathe([[0.03, 0], [0.085, 0.008], [0.088, 0.018], [0.078, 0.012], [0, 0.011]], 12));
    b.move(-0.02, 0.055, 0.0, () => b.lathe([[0.018, 0], [0.032, 0.02], [0.016, 0.045], [0.02, 0.052], [0, 0.068]], 8));
    for (const [x, z] of [[0.035, 0.025], [0.04, -0.025]]) b.use(CREAM).move(x, 0.055, z, () => b.lathe([[0.009, 0], [0.015, 0.018], [0, 0.012]], 6));
  });
  cushion(b, 0.12, 0.055, 0.4, SAFFRON);
  cushion(b, 0.37, 0.055, 0.36, '#c9473f');
  emblem(b, -0.365, 0, 0.365, 0.185, 0.3);
  crook(b, -0.27, 0, 0.55, 0.48, 0.3);
  crook(b, 0.07, 0, 0.54, 0.46, -0.2, 1.05);
  standard(b, 0.5, 0, 0.27, 1.08, -0.1);
  // Le bœuf couché, sa couverture et ses deux paniers de bât.
  b.move(-0.56, -0.105, 0.03, () => {
    ox(b, '#e9d8bb', '#fff3e0');
    sheet(b, (u, v) => [-Math.cos(0.3 + u * 2.54) * 0.098, 0.205 + Math.sin(0.3 + u * 2.54) * 0.1, 0.06 - v * 0.14], 4, 3, (_, j) => (j === 1 ? ecru(b, 0) : indigo(b, 0)));
  });
  crate(b, -0.55, 0.012, -0.24, 0.12, 0.4);
  return b.build();
};

/** Marais et rivage : le comptoir sur son ponton, une pirogue amarrée. */
const pier = (): MeshData => {
  const b = new Builder(5202);
  const deck = 0.17;
  const PLANK = ['#a08a68', '#8b7657', '#b19a76'] as const;
  const WET = '#6d5a45';
  ground(b, (a) => 0.5 + 0.03 * Math.sin(a * 2 + 1), 4, '#8d7a58', 0.006);
  // Pilotis, planches usées de longueurs inégales.
  for (const [x, z] of [[-0.5, -0.34], [0, -0.46], [0.46, -0.34], [-0.56, 0.04], [0.47, 0.06], [-0.42, 0.32], [0.4, 0.32]]) pole(b, [x, -0.34, z], [x, deck + (z > 0.2 ? 0.1 : 0.02), z], 0.027, WET, { around: 6 });
  for (let k = 0; k < 11; k++) {
    const z = -0.45 + k * 0.078;
    const half = Math.sqrt(Math.max(0, 0.62 ** 2 - (z * 1.02 + 0.03) ** 2)) * 0.94;
    const cut = Math.min(half, 0.5);
    b.use(PLANK[k % 3], { vary: 0.07, snow: 0.9 }).move((cut - half) / 2 + (b.random() - 0.5) * 0.025, deck - 0.026, z, () => b.turn((b.random() - 0.5) * 0.03, () => b.box(half + cut, 0.028, 0.071, { bevel: 0 })));
  }
  for (const x of [-0.32, 0.32]) pole(b, [x, deck - 0.04, -0.45], [x, deck - 0.04, 0.36], 0.02, WET, { around: 5, tip: 'none' });
  // La passerelle descend vers +z.
  const slope = Math.atan2(deck, 0.31);
  both((s) => pole(b, [s * 0.1, deck - 0.03, 0.34], [s * 0.1, -0.05, 0.69], 0.017, WET, { around: 5, both: true }));
  for (let k = 0; k < 6; k++) b.move(0, lerp(deck - 0.012, 0.004, (k + 0.5) / 6), lerp(0.37, 0.67, (k + 0.5) / 6), () => b.pitch(slope, () => b.use(PLANK[(k + 1) % 3], { vary: 0.08, snow: 0.9 }).box(0.26, 0.018, 0.044, { bevel: 0, middle: true })));
  b.move(0, deck, 0, () => {
    // Un berceau de toile sur trois arceaux, ouvert devant ; ses pans d'indigo et d'écru.
    const arch = (x: number, a: number): Vec3 => [x, 0.1 + Math.max(0, Math.sin(a)) ** 0.8 * 0.46, -0.2 + Math.cos(a) * 0.25];
    cloth(b, (u, v) => arch(lerp(-0.36, 0.36, u), lerp(0.17, 1, v) * Math.PI), 7, 7, (i) => (i % 2 ? ecru(b, 0) : indigo(b, 0)));
    for (let i = 0; i < 7; i++) flap(b, arch(lerp(-0.36, 0.36, i / 7), 0.17 * Math.PI), arch(lerp(-0.36, 0.36, (i + 1) / 7), 0.17 * Math.PI), 0.07, () => (i % 2 ? void b.use(SAFFRON, { vary: 0.03, snow: 0.4, sway: 0.01 }) : ecru(b, 0.01)), 0.006);
    for (const x of [-0.365, 0, 0.365]) b.use(WOOD_DARK, { snow: 0.5 }).tube([[x, 0, 0.05], ...seq(9).map((f) => { const p = arch(x, f * Math.PI); return (x ? p : [x, lerp(0.1, p[1], 0.93), lerp(-0.2, p[2], 0.93)]) as Vec3; }), [x, 0, -0.45]], 0.012, 5);
    rug(b, 0.03, 0.004, 0.19, 0.05, 0.22, 0.3, [RUST, '#e8cf96', INDIGO]);
    crate(b, -0.24, 0, -0.24, 0.15, 0.1);
    bale(b, -0.06, 0, -0.24, -0.08, [0.17, 0.12, 0.14], '#e2c48c');
    bale(b, 0.14, 0, -0.23, 0.12, [0.16, 0.13, 0.15], '#8a9fc4');
    jar(b, 0.29, -0.2, 1.15, '#d08a52', 0);
    tray(b, -0.14, 0, -0.06, 1.0, '#f0a53a', 7);
    // Des poissons et des coquilles en corbeille, deux tonnelets.
    tray(b, 0.27, 0, 0.09, 1.05, '#a9c6d3', 6, 0.02);
    tray(b, 0.41, 0, -0.02, 0.95, '#f0a58a', 6);
    keg(b, -0.46, 0, -0.02, 0.066, 0.16, '#94775a');
    keg(b, -0.44, 0, -0.19, 0.06, 0.145, '#a5865f');
    emblem(b, -0.35, 0, 0.21, 0.185, 0.25);
    standard(b, 0.38, 0, 0.23, 1.0, -0.12);
    crook(b, -0.17, 0, 0.36, 0.42, 0.2);
    crook(b, 0.19, 0, 0.36, 0.42, Math.PI - 0.2);
  });
  // La pirogue à quai, chargée de deux ballots, son amarre.
  const fs = [0, 0.08, 0.22, 0.4, 0.6, 0.78, 0.92, 1];
  const side: Side = (f, v) => { const e = Math.abs(f - 0.5) * 2; return [0.075 * (1 - e ** 3) * (0.3 + 0.7 * v ** 0.6) + 0.003, lerp(-0.05 + e ** 4 * 0.05, 0.075 + e ** 3 * 0.07, v), (f - 0.5) * (0.62 + v * 0.12)]; };
  b.move(0.575, 0, -0.01, () => b.turn(-0.03, () => {
    hull(b, side, fs, [0, 0.7, 1], (_, r) => (r === 2 ? b.use(SAFFRON, { vary: 0.02, snow: 0.3 }) : b.use('#7d5a3e', { vary: 0.03, snow: 0.2 })), { floor: 0.5, inside: '#8f6844', deck: '#a67a50' });
    bale(b, 0, 0.03, 0.06, 0, [0.085, 0.08, 0.13], '#efe2c6');
    bale(b, 0, 0.03, -0.1, 0, [0.085, 0.07, 0.11], '#c98f5a');
  }));
  b.use(ROPE).tube([[0.47, 0.17, 0.06], [0.52, 0.12, 0.16], [0.58, 0.14, 0.3]], 0.006, 4);
  for (const [x, z] of [[-0.5, 0.35], [0.45, 0.42], [-0.6, -0.17], [0.22, -0.56]]) {
    for (let k = 0; k < 8; k++) {
      const a = k * 0.8 + b.random();
      b.use(k % 3 ? '#8f9a5e' : '#b9bd78', { vary: 0.08, sway: 0.09, snow: 0.4 }).blade([x + Math.cos(a) * 0.025, -0.05, z + Math.sin(a) * 0.025], [Math.cos(a) * 0.15, 1, Math.sin(a) * 0.15], 0.22 + b.random() * 0.1, 0.026, [Math.cos(a) * 0.4, 0.5, 1]);
    }
  }
  return b.build();
};

/** Montagne et volcan : un abri de pierre sèche, son toit de lauzes, un auvent de toile et un brasero. */
const shelter = (): MeshData => {
  const b = new Builder(5203);
  ground(b, (a) => 0.67 + 0.025 * Math.sin(a * 3 + 0.7), 3, '#a3947c');
  const [cx, cz] = [-0.06, -0.21];
  drystone(b, ring(cx, cz, 0.4, 0.31), 0.15, 0.85, 0.36, 0.062);
  // Le toit de lauzes, posé bas ; des pierres l'alourdissent contre le vent.
  const roof = crown({ x: cx, z: cz, rx: 0.52, rz: 0.41, ridge: 0.13, low: 0.35, high: 0.72, belly: 0.09, brow: 0.12 });
  cover(b, roof, { rows: 5, plank: true, width: 0.125, thick: 0.034, low: '#74777f', high: '#a7acb1' });
  for (const [u, v] of [[0.21, 0.3], [0.78, 0.34], [0.36, 0.4], [0.62, 0.36]]) { const p = over(roof, u, v, 0.045); rock(b, p[0], p[1], p[2], 0.04); }
  [0.085, 0.062, 0.042].forEach((r, k) => b.use(k % 2 ? '#c9c1b3' : '#b0a99d', { vary: 0.05, snow: 0.9 }).move(cx, 0.71 + k * 0.045, cz, () => b.turn(k, () => b.box(r * 2, 0.045, r * 1.7, { bevel: 0.012 }))));
  b.use('#35291f', { snow: 0, vary: 0 }).move(cx, 0, cz + 0.17, () => b.box(0.5, 0.36, 0.02, { bevel: 0 }));
  // L'auvent d'indigo et d'écru, ses pointes de safran.
  const shade: Spot = (u, v) => {
    const laid = (t: number): Vec3 => over(roof, 1 + (u - 0.5) * (0.25 - t * 0.05), t, 0.08);
    return v < 0.5 ? along([cx + (u - 0.5) * 0.68, 0.375 - Math.sin(u * Math.PI) * 0.02, 0.4], laid(0), v * 2) : laid((v - 0.5) * 1.15);
  };
  for (const u of [0.02, 0.98]) { const p = shade(u, 0.03); pole(b, [p[0], -0.2, p[2]], [p[0], p[1] + 0.04, p[2]], 0.017, WOOD_DARK); }
  cloth(b, shade, 7, 4, (i) => (i % 2 ? ecru(b) : indigo(b)));
  for (const u of [0.03, 0.97]) { const p = shade(u, 0.95); rock(b, p[0], p[1] + 0.02, p[2], 0.042); }
  for (let i = 0; i < 7; i++) flap(b, shade(i / 7, 0), shade((i + 1) / 7, 0), 0.07, () => (i % 2 ? void b.use(SAFFRON, { vary: 0.03, snow: 0.4, sway: 0.01 }) : ecru(b, 0.01)), 0.006);
  // Sous la toile : le tapis, les corbeilles, une jarre.
  rug(b, -0.05, 0.034, 0.3, 0.05, 0.27, 0.36, [RUST, '#e8cf96', INDIGO]);
  tray(b, -0.27, 0.012, 0.2, 1.0, '#d8763a', 7);
  tray(b, 0.17, 0.012, 0.17, 0.95, '#8b98a5', 6);
  jar(b, -0.32, 0.06, 1.05, '#d08a52');
  cushion(b, 0.02, 0.06, 0.43, SAFFRON);
  // Les ballots au sec contre le mur, un traîneau de bât.
  for (const z of [-0.2, -0.06]) pole(b, [0.39, 0.03, z], [0.62, 0.03, z + 0.01], 0.018, WOOD, { around: 5, both: true });
  bale(b, 0.46, 0.046, -0.13, 0.08, [0.14, 0.12, 0.2], '#e2c48c');
  bale(b, 0.575, 0.046, -0.12, -0.06, [0.1, 0.1, 0.18], '#c98f5a');
  bale(b, 0.5, 0.165, -0.13, 0.25, [0.14, 0.08, 0.15], '#8a9fc4');
  sack(b, 0.51, 0.012, 0.05, 0.95);
  crate(b, -0.52, 0.012, -0.02, 0.14, 0.3);
  crate(b, -0.55, 0.012, -0.19, 0.12, -0.2);
  // Le brasero de pierre : braises vives.
  b.move(0.3, 0, 0.42, () => {
    b.use('#8f877b', { vary: 0.05, snow: 0.4 }).lathe([[0.07, -0.1], [0.05, 0.06], [0.092, 0.13], [0.092, 0.155], [0.074, 0.155], [0.06, 0.12], [0, 0.118]], 9, { smooth: false, rough: 0.03 });
    b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, 0.133, 0, () => b.lathe([[0.068, 0], [0, 0.01]], 9));
    for (let k = 0; k < 6; k++) b.use(k % 3 ? '#ffb347' : '#3a2a24', { glow: k % 3 ? 2 : 0, snow: 0 }).move(Math.cos(k * 1.05) * 0.04, 0.148, Math.sin(k * 1.05) * 0.04, () => b.ball(0.022, 0.018, 0.022, { detail: 0 }));
  });
  emblem(b, -0.5, 0, 0.27, 0.185, 0.45);
  crook(b, -0.24, 0, 0.55, 0.48, 0.25);
  crook(b, 0.14, 0, 0.55, 0.46, -0.2, 1.05);
  standard(b, 0.49, 0, 0.26, 1.08, -0.1);
  return b.build();
};

// ------------------------------------------------------------- monnaie

/** Une pile de pièces, chacune un rien de travers ; la dernière montre sa face. */
function stack(b: Builder, x: number, z: number, n: number, r: number, h: number, color: string, y = 0, sides = 10): void {
  for (let k = 0; k < n; k++) {
    const [dx, dz] = [(b.random() - 0.5) * r * 0.16, (b.random() - 0.5) * r * 0.16];
    b.use(k % 2 ? color : mix(color, '#6b3a14', 0.16), { vary: 0.03, snow: 0.4 }).move(x + dx, y + k * h, z + dz, () => b.lathe([[r, 0], [r, h * 0.96], ...(k === n - 1 ? [] : [[r * 0.8, h * 0.97] as const])], sides));
    if (k === n - 1) b.move(x + dx, y + k * h, z + dz, () => face(b, r, h * 0.96, color, sides));
  }
}
/** La face d'une pièce : un cordon, un creux, une marque. */
function face(b: Builder, r: number, y: number, color: string, sides = 10): void {
  b.use(mix(color, '#fff3c4', 0.4), { vary: 0, snow: 0.5 }).lathe([[r, y], [r * 0.8, y + 0.001]], sides);
  b.use(mix(color, '#7a3f12', 0.18), { vary: 0, snow: 0.5 }).lathe([[r * 0.8, y + 0.001], [0, y - 0.002]], sides);
  b.use(mix(color, '#fff3c4', 0.5), { vary: 0, snow: 0.5 }).move(0, y + 0.002, 0, () => b.turn(0.5, () => b.box(r * 0.28, 0.004, r * 0.9, { bevel: 0, middle: true })));
}
/** Une pièce tombée, penchée sur les autres. */
const loose = (b: Builder, x: number, y: number, z: number, r: number, h: number, color: string, lean = 0.12, yaw = 0): void =>
  void b.move(x, y, z, () => b.turn(yaw, () => b.pitch(lean, () => { b.use(mix(color, '#6b3a14', 0.1), { vary: 0.04, snow: 0.4 }).lathe([[0, 0], [r, 0], [r, h]], 10); face(b, r, h, color, 10); })));

/** Pierre : des cauris enfilés en couronne, trois gros au milieu. */
const shells = (): MeshData => {
  const b = new Builder(5301);
  const n = 12;
  const path = (k: number): Vec3 => { const a = (k / n) * TAU * 0.93 + 0.4; const r = 0.185 + 0.018 * Math.sin(a * 2); return [Math.sin(a) * r, 0.03, Math.cos(a) * r]; };
  b.use('#a5623a', { snow: 0.3 }).tube([...Array.from({ length: n }, (_, k) => path(k)), [0.03, 0.02, 0.26]], 0.008, 4);
  for (let k = 0; k < n; k++) {
    const [x, y, z] = path(k);
    b.move(x, y, z, () => b.turn((k / n) * TAU * 0.93 + 0.4, () => b.turn(Math.PI / 2, () => b.pitch((k % 2 ? 1 : -1) * 0.1, () => cowrie(b, 1.05, 0)))));
  }
  for (const [x, y, z, yaw, lean] of [[-0.055, 0.045, 0.03, 0.4, 0], [0.065, 0.045, -0.005, 2.0, 0.1], [0.0, 0.1, -0.02, 1.1, -0.12]]) b.move(x, y, z, () => b.turn(yaw, () => b.pitch(lean, () => cowrie(b, 2))));
  return b.build(0.5);
};
/** Bronze et Fer : deux lingots en peau de bœuf, des pièces de bronze. */
const bronzes = (): MeshData => {
  const b = new Builder(5302);
  b.move(-0.04, 0.026, -0.06, () => b.turn(0.2, () => oxhide(b, 1.6, '#c9713f')));
  b.move(-0.03, 0.072, -0.055, () => b.turn(-0.25, () => oxhide(b, 1.5, COPPER)));
  stack(b, 0.17, 0.0, 4, 0.058, 0.02, '#d39a4a');
  stack(b, 0.09, 0.13, 2, 0.056, 0.02, '#c98a3f');
  loose(b, -0.03, 0.095, -0.05, 0.054, 0.018, '#dba552', 0.05, 0.6);
  loose(b, -0.06, 0.002, 0.15, 0.054, 0.018, '#d39a4a', 0.03, 2);
  loose(b, -0.17, 0.004, 0.1, 0.05, 0.018, '#c98a3f', -0.05, 1);
  loose(b, 0.02, 0.028, 0.165, 0.052, 0.018, '#dba552', 0.42, 1.1);
  return b.build(0.5);
};
/** Médiéval : une bourse de cuir pleine, des piles d'or. */
const golds = (): MeshData => {
  const b = new Builder(5303);
  const GOLD = '#f2b632';
  b.move(-0.075, 0, -0.06, () => {
    b.use('#8f5534', { vary: 0.03, snow: 0.5 }).lathe([[0.07, 0], [0.118, 0.04], [0.122, 0.09], [0.075, 0.155], [0.05, 0.172], [0.082, 0.205], [0.066, 0.208], [0.04, 0.18]], 11, { rough: 0.035 });
    b.use('#e0b45c', { snow: 0.3 }).move(0, 0.163, 0, () => b.lathe([[0.056, 0], [0.066, 0.009], [0.056, 0.018]], 9));
    b.use('#e0b45c').tube([[0.05, 0.17, 0.03], [0.095, 0.13, 0.075], [0.1, 0.07, 0.092]], 0.007, 4);
    b.use('#c9433a', { snow: 0.2 }).move(0.1, 0.06, 0.094, () => b.ball(0.016, 0.02, 0.016, { detail: 0 }));
    for (const [x, z, y] of [[0.018, 0.012, 0.193], [-0.022, 0.008, 0.196]]) loose(b, x, y, z, 0.036, 0.012, GOLD, 0.5, x * 60);
  });
  stack(b, 0.13, -0.05, 5, 0.056, 0.02, GOLD);
  stack(b, 0.1, 0.08, 3, 0.056, 0.019, GOLD);
  stack(b, 0.215, 0.035, 2, 0.054, 0.019, GOLD);
  loose(b, -0.03, 0.002, 0.15, 0.054, 0.017, GOLD, 0.03);
  loose(b, -0.14, 0.004, 0.12, 0.052, 0.017, GOLD, -0.06, 1);
  loose(b, 0.03, 0.026, 0.165, 0.052, 0.017, GOLD, 0.45, 1.3);
  return b.build(0.5);
};
/** Industriel : des liasses ficelées, des piles d'argent et de cuivre. */
const notes = (): MeshData => {
  const b = new Builder(5304);
  const wad = (x: number, y: number, z: number, yaw: number, color: string): void => void b.move(x, y, z, () => b.turn(yaw, () => {
    b.use('#f3ead2', { vary: 0.02, snow: 0.5 }).box(0.216, 0.05, 0.116, { bevel: 0 });
    b.use(color, { vary: 0.02, snow: 0.6 }).move(0, 0.05, 0, () => b.box(0.22, 0.008, 0.12, { bevel: 0 }));
    b.use(mix(color, '#fff8e0', 0.65), { vary: 0, snow: 0.6 }).move(0, 0.0585, 0, () => { b.box(0.196, 0.0015, 0.096, { bevel: 0 }); });
    b.use(color, { vary: 0, snow: 0.6 });
    both((s) => b.move(s * 0.062, 0.0605, 0, () => b.lathe([[0.03, 0], [0, 0.0015]], 10)));
    b.use('#b5482f', { vary: 0.02, snow: 0.3 }).move(0, -0.001, 0, () => b.box(0.03, 0.064, 0.124, { bevel: 0 }));
    b.use(ROPE).move(0, 0.066, 0, () => b.ball(0.014, 0.008, 0.012, { detail: 0 }));
  }));
  wad(-0.08, 0, -0.07, 0.12, '#5f9a6e');
  wad(-0.07, 0.066, -0.065, -0.1, '#5f9a6e');
  wad(-0.085, 0, 0.08, -0.18, '#6b8fb5');
  stack(b, 0.12, -0.09, 6, 0.05, 0.018, '#c4ccd4');
  stack(b, 0.19, 0.01, 4, 0.052, 0.018, '#d98a52');
  stack(b, 0.1, 0.045, 3, 0.05, 0.018, '#c4ccd4');
  loose(b, 0.09, 0.002, 0.165, 0.048, 0.016, '#d98a52', 0.04, 1);
  loose(b, 0.19, 0.004, 0.12, 0.048, 0.016, '#c4ccd4', -0.05, 2);
  return b.build(0.5);
};
/** Atomique : des jetons à encoches et des rouleaux de couleur. */
const tokens = (): MeshData => {
  const b = new Builder(5305);
  const chips = (x: number, z: number, all: readonly string[]): void => all.forEach((c, k) => b.move(x + (b.random() - 0.5) * 0.01, k * 0.027, z + (b.random() - 0.5) * 0.01, () => b.turn(b.random() * 3, () => {
    const last = k === all.length - 1;
    b.use(c, { vary: 0, snow: 0.4 }).lathe([[0.06, 0], [0.06, 0.0255], [0.05, 0.026]], 10);
    // L'encoche claire : son chant, ses joues, et son dessus sur le jeton du haut.
    const [w, i, o, h] = [0.01, 0.044, 0.0612, 0.0268];
    for (let q = 0; q < 4; q++) b.use(CREAM, { vary: 0, snow: 0.4 }).turn((q * TAU) / 4, () => {
      b.face([[-w, 0, o], [w, 0, o], [w, h, o], [-w, h, o]]);
      both((s) => b.face(s > 0 ? [[w, 0, o], [w, 0, i], [w, h, i], [w, h, o]] : [[-w, 0, i], [-w, 0, o], [-w, h, o], [-w, h, i]]));
      if (last) b.face([[-w, h, o], [w, h, o], [w, h, i], [-w, h, i]]);
    });
    if (last) b.use(CREAM, { vary: 0, snow: 0.4 }).lathe([[0.05, 0.026], [0.034, 0.0263]], 10).use(c, { vary: 0, snow: 0.4 }).lathe([[0.034, 0.0263], [0, 0.0266]], 10);
  })));
  const roll = (x: number, y: number, z: number, yaw: number, c: string): void => void b.move(x, y + 0.041, z, () => b.turn(yaw, () => b.roll(Math.PI / 2, () => {
    b.use(c, { vary: 0, snow: 0.4 }).lathe([[0.04, -0.085], [0.04, 0.085]], 10);
    b.use(CREAM, { vary: 0, snow: 0.4 }).lathe([[0.04, -0.022], [0.0425, -0.02], [0.0425, 0.02], [0.04, 0.022]], 10);
    for (const s of [0, Math.PI]) b.roll(s, () => b.use(mix(c, '#ffffff', 0.55), { vary: 0, snow: 0.4 }).lathe([[0.04, 0.085], [0, 0.08]], 10));
  })));
  chips(-0.13, -0.07, ['#e4574a', '#f2b93b', '#e4574a', '#2f9aa8']);
  chips(-0.005, -0.12, ['#f2b93b', '#e4574a', '#2f9aa8']);
  chips(-0.11, 0.075, ['#2f9aa8', '#f2b93b']);
  roll(0.12, 0, -0.03, 0.35, '#e87f9b');
  roll(0.1, 0, 0.055, 0.35, '#2f9aa8');
  roll(0.11, 0.068, 0.012, 0.35, '#f2b93b');
  b.move(0.03, 0.028, 0.16, () => b.pitch(0.4, () => chips(0, 0, ['#e4574a'])));
  return b.build(0.5);
};
/** Stellaire : des cristaux de crédit dans leur écrin rond. */
const credits = (): MeshData => {
  const b = new Builder(5306);
  b.use('#eef2f7', { vary: 0, snow: 0.5 }).lathe([[0.17, 0], [0.2, 0.015], [0.2, 0.05], [0.185, 0.062], [0.165, 0.05], [0.155, 0.034], [0, 0.03]], 18);
  b.use('#6ff2ff', { glow: 2, snow: 0, vary: 0 }).lathe([[0.2005, 0.026], [0.203, 0.031], [0.2005, 0.036]], 18);
  const shard = (x: number, z: number, h: number, r: number, color: string, lean: number, yaw: number, y = 0.03): void => void b.move(x, y, z, () => b.turn(yaw, () => b.pitch(lean, () => {
    b.use(color, { glow: 3, snow: 0.1, vary: 0.07 }).lathe([[r * 0.6, -0.01], [r, h * 0.3], [r * 0.86, h * 0.74], [0, h]], 5, { smooth: false });
  })));
  const [CYAN, BLUE, VIOLET] = ['#5fe6ff', '#5b9dff', '#a884ff'];
  shard(0, -0.01, 0.31, 0.05, CYAN, 0, 0.3);
  for (const [k, h, c] of [[0, 0.21, BLUE], [1, 0.17, CYAN], [2, 0.23, VIOLET], [3, 0.16, CYAN], [4, 0.2, BLUE], [5, 0.15, VIOLET]] as const) { const a = k * 1.047 + 0.4; shard(Math.sin(a) * 0.085, Math.cos(a) * 0.085, h, 0.036, c, 0.3, a); }
  for (const [x, z, a, c] of [[0.2, 0.13, 0.7, CYAN], [-0.17, 0.165, 2.2, VIOLET], [0.04, 0.235, 1.5, BLUE]] as const) shard(x, z, 0.12, 0.03, c, Math.PI / 2 - 0.12, a, 0.034);
  return b.build(0.35);
};

export const TRADE: Record<string, () => MeshData> = {
  'make:market0': () => market(2),
  'site:market0': () => market(0),
  'site:market1': () => market(1),
  outpost0: camp,
  outpost1: pier,
  outpost2: shelter,
  coin1: shells,
  coin2: bronzes,
  coin3: golds,
  coin4: notes,
  coin5: tokens,
  coin6: credits,
  ship1: outrigger,
  ship3: caravel,
  ship5: freighter,
};

/** Les convois : le jeu les remonte, et fait bouger chaque pièce. */
export const CONVOYS: Record<string, () => Rig> = {
  convoy1: sledge,
  convoy2: oxcart,
  convoy3: wagon,
  convoy4: steamer,
  convoy5: truck,
  convoy6: carrier,
};
