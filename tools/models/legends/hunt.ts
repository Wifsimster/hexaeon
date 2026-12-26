import { blade, BONE, BRONZE, CORD, CREAM, far, LEATHER, round, SHINE, STILL } from '../folk.ts';
import { quill } from '../folk/medieval.ts';
import { curve, forth, piece, polar, wheel } from '../folk/riders.ts';
import { jewel, petal, piece as glazed, seam } from '../folk/stars.ts';
import { lerp, type Vec3 } from '../lib/engine/math.ts';
import type { Builder } from '../lib/engine/mesh.ts';
import { beam, clasp, clay, cloak, crown, crystal, dyed, fangs, fur, GLAZE, honey, lace, laurel, light, METAL, old, plume, ringed, ruff, SIDES, TAU, worn, type Make, type Paint } from './kit.ts';

/**
 * Qui a abattu dix bêtes : une ramure sur la coiffe, une dépouille sur les épaules, des crocs au cou, et une arme de tir plus
 * longue que celle des autres. La tête de loup devient bonnet de cerf, capuche, toque de trappeur, chapka, coquille ; la ramure
 * passe du bois au bronze, au chrome, à la lumière.
 */

const WOLF = ['#8b8e99', '#a7aab4', '#6f727e', '#bfc2ca'] as const;
const FAWN = ['#c98a4e', '#b57a41', '#d89c60'] as const;
const BEAR = ['#5b3f2c', '#74523a', '#48311f'] as const;
const COON = ['#8d7a66', '#6d5c4b', '#a8957e'] as const;
const WOOL = ['#fbeed3', '#f0dfbd', '#fff7e6'] as const;
const BRASS = '#d79f38';
const STEEL = '#8f9cab';
const CHROME = ['#e2ecf1', '#7b8fa0', '#b9c7d0'] as const;
const team: Paint = (b) => void dyed(b);
const shade: Paint = (b) => void dyed(b, '#d6cbc2');
const gloss = (color: string): Paint => (b) => void b.use(color, { vary: 0.012, snow: 0 });

// ------------------------------------------------------- les coiffes

interface Rack { horn: Paint; tip: Paint; big?: number; band?: Paint; ends?: Paint; }
/** Une ramure dressée sur la coiffe : deux merrains qui s'ouvrent, quatre andouillers chacun. */
function rack(b: Builder, { horn, tip, big = 1.36, band, ends }: Rack, [x0, y0, z0]: Vec3 = [0.1, 0.165, -0.03]): void {
  for (const s of SIDES) b.move(s * x0, y0, z0, () => b.size(big, big, big, () => {
    const beamAt = curve(far() ? 4 : 8, [0, -0.03, 0], [s * 0.15, 0.1, -0.13], [s * 0.36, 0.24, -0.06], [s * 0.24, 0.47, 0.07]);
    const n = beamAt.length - 1;
    const thick = (k: number): number => lerp(far() ? 0.042 : 0.038, 0.014, (k / n) ** 0.8);
    horn(b);
    b.tube(beamAt, beamAt.map((_, k) => thick(k)), 6);
    if (!far()) { b.move(0, 0.0, 0, () => b.lathe([[0.04, -0.012], [0.049, 0.0], [0.038, 0.012]], 7)); }
    // Chaque andouiller part vers l'avant et vers le haut.
    const tines: ReadonlyArray<readonly [number, Vec3]> = [[0.12, [s * 0.015, 0.1, 0.17]], [0.42, [s * 0.09, 0.15, 0.12]], [0.64, [s * 0.12, 0.13, 0.02]], [0.82, [s * -0.07, 0.13, -0.05]]];
    for (const [f, way] of far() ? tines.slice(0, 3) : tines) {
      const p = beamAt[Math.round(f * n)];
      const mid: Vec3 = [p[0] + way[0] * 0.55, p[1] + way[1] * 0.4, p[2] + way[2] * 0.7];
      const top: Vec3 = [p[0] + way[0], p[1] + way[1], p[2] + way[2]];
      horn(b);
      b.tube([p, mid], [0.026, 0.02], 5);
      tip(b);
      b.tube([mid, top], [0.02, 0.003], 5);
      ends?.(b);
      if (ends) b.move(...top, () => b.lathe(far() ? [[0, -0.024], [0.024, 0], [0, 0.024]] : [[0, -0.022], [0.019, -0.012], [0.022, 0.004], [0.014, 0.018], [0, 0.023]], far() ? 5 : 7));
    }
    tip(b);
    b.tube([beamAt[n], [s * 0.2, 0.56, 0.12]], [0.0145, 0.003], 5);
    if (ends) { ends(b); b.move(s * 0.2, 0.56, 0.12, () => b.lathe(far() ? [[0, -0.026], [0.026, 0], [0, 0.026]] : [[0, -0.025], [0.022, -0.013], [0.025, 0.004], [0.016, 0.02], [0, 0.026]], far() ? 5 : 7)); }
    if (band && !far()) for (const k of [2, 5]) { band(b); b.tube([beamAt[k], beamAt[k].map((v, i) => lerp(v, beamAt[k + 1][i], 0.4)) as unknown as Vec3], thick(k) + 0.005, 6); }
  }));
}

/** Une capuche qui laisse la figure libre, bordée de poils. */
function hood(b: Builder, cover: Paint, furs: readonly string[], back = 0.12): void {
  cover(b);
  b.move(0, 0.21, -0.02, () => b.ball(0.268, 0.262, 0.256, { detail: 3, shape: (n) => (n[2] > 0.35 && n[1] < 0.6 ? 0.78 : 1 + Math.max(0, -n[2]) * (n[1] > 0 ? n[1] * back : 0.07)) }));
  const rim = (a: number, r: number, z: number): Vec3 => [Math.cos(a) * r, 0.206 + Math.sin(a) * r, z + Math.max(0, Math.sin(a)) * 0.018];
  const [n, m] = far() ? [7, 9] : [12, 16];
  b.use(furs[0], { vary: 0.04, snow: 0.2 }).tube(Array.from({ length: n + 1 }, (_, k) => rim(-0.72 + (k / n) * (Math.PI + 1.44), 0.232, 0.085)), 0.028, 5);
  for (let k = 0; k <= m; k++) {
    const a = -0.72 + (k / m) * (Math.PI + 1.44);
    b.use(furs[k % furs.length], { vary: 0.06, snow: 0.2 }).blade(rim(a, 0.222, 0.1), [Math.cos(a), Math.sin(a), 0.3 - (k % 3) * 0.3], 0.07 + b.random() * 0.02, 1.15 / m, [Math.cos(a) * 0.4, Math.sin(a) * 0.4 + 0.3, 1]);
  }
}
/** Un crochet de dents le long d'une mâchoire. */
const teeth = (b: Builder, n: number, at: (f: number) => Vec3, long: number): void => {
  b.use('#fbf3e0', STILL);
  for (let k = 0; k < n; k++) b.move(...at((k + 0.5) / n), () => b.pitch(Math.PI, () => blade(b, [[-0.004, 0.01, 0.008], [long * (k === 0 || k === n - 1 ? 1.5 : 0.8), 0, 0]])));
};

/** Une vraie tête de loup par-dessus la capuche : la gueule au-dessus du front, les oreilles, la ramure derrière. */
const hat1 = piece(9201, (b) => {
  hood(b, (c) => void c.use(WOLF[0], { vary: 0.02, snow: 0.2 }), WOLF);
  // Le crâne, le museau, la truffe, les yeux clos.
  b.move(0, 0.42, 0.1, () => b.pitch(0.12, () => {
    b.use(WOLF[1], { vary: 0.02, snow: 0.2 }).ball(0.17, 0.095, 0.16, { detail: 2 });
    b.use(WOLF[3], { vary: 0.02, snow: 0.2 }).tube([[0, 0.012, 0.08], [0, -0.002, 0.2], [0, -0.012, 0.27]], [0.088, 0.066, 0.05], 8);
    b.use('#26262c', STILL).move(0, 0.012, 0.302, () => b.ball(0.034, 0.026, 0.026, { detail: 1 }));
    for (const s of SIDES) {
      b.use('#26262c', STILL).tube([[s * 0.05, 0.075, 0.118], [s * 0.085, 0.066, 0.1], [s * 0.112, 0.046, 0.072]], [0.004, 0.0085, 0.004], 4);
      teeth(b, far() ? 2 : 4, (f) => [s * lerp(0.044, 0.07, f), -0.04, lerp(0.285, 0.16, f)], 0.036);
      // Les oreilles.
      b.move(s * 0.115, 0.06, -0.03, () => b.roll(-s * 0.4, () => b.turn(s * 0.2, () => {
        b.use(WOLF[0], { vary: 0.03, snow: 0.2 });
        blade(b, [[-0.02, 0.062, 0.034], [0.06, 0.058, 0.03], [0.155, 0, 0]]);
        b.use('#4c4d58', STILL).move(0, 0, 0.016, () => blade(b, [[0.01, 0.034, 0.018], [0.052, 0.034, 0.016], [0.115, 0, 0]]));
      })));
    }
  }));
  crown(b, () => {
    dyed(b).lathe(far() ? [[0.279, 0.004], [0.27, 0.07]] : [[0.268, 0.002], [0.28, 0.008], [0.272, 0.066], [0.256, 0.07]], 18);
    // Deux plumes à sa couleur, au-dessus de la tempe.
    if (!far()) for (const [s, tall] of [[-0.12, 0.2], [0.2, 0.25]] as const) b.move(-0.262, 0.05, 0.05, () => b.turn(-1.3, () => b.roll(s, () => b.pitch(-0.2, () => plume(b, tall, 0.032, s < 0 ? (c) => void c.use(CREAM, STILL) : team, (c) => void c.use('#33343d', STILL))))));
  }, -0.1);
  crown(b, () => laurel(b, 0.277, -0.014), -0.2);
  // La crinière, du front à la nuque.
  fur(b, 11, WOLF, 0.11, 0.08, (k, f) => {
    const a = lerp(1.2, 3.0, f);
    const s = k % 2 ? 1 : -1;
    return [[s * 0.014, 0.21 + Math.sin(a) * 0.272, -0.02 + Math.cos(a) * 0.272], [s * 0.35, Math.sin(a) * 0.5 - Math.cos(a) * 0.2, Math.cos(a) * 0.5 - Math.sin(a) * 0.9], [0, Math.sin(a), Math.cos(a)]];
  });
  rack(b, { horn: (c) => void c.use('#dcc190', { vary: 0.03, snow: 0.2 }), tip: (c) => void c.use(BONE, STILL) }, [0.1, 0.45, -0.05]);
}, 0.25);

/** Un bonnet de peau de cerf : le front et les longues oreilles de la bête, sa ramure cerclée de bronze. */
const hat2 = piece(9202, (b) => {
  hood(b, team, FAWN, 0.05);
  b.move(0, 0.43, 0.06, () => b.pitch(0.35, () => {
    b.use(FAWN[0], { vary: 0.02, snow: 0.2 }).ball(0.15, 0.085, 0.17, { detail: 2 });
    b.use(FAWN[2], { vary: 0.02, snow: 0.2 }).tube([[0, 0.0, 0.1], [0, -0.02, 0.18], [0, -0.03, 0.235]], [0.076, 0.056, 0.046], 8);
    b.use('#33231b', STILL).move(0, -0.012, 0.27, () => b.ball(0.034, 0.022, 0.02, { detail: 1 }));
    if (!far()) for (const [x, z] of [[0.045, 0.05], [-0.05, 0.03], [0.0, -0.02], [0.08, -0.03], [-0.09, -0.02]]) b.use(CREAM, STILL).move(x, 0.082 - Math.abs(x) * 0.28, z, () => b.ball(0.015, 0.007, 0.015, { detail: 0 }));
    for (const s of SIDES) {
      b.use('#33231b', STILL).move(s * 0.088, 0.046, 0.11, () => b.ball(0.019, 0.017, 0.021, { detail: 1 }));
      // De longues oreilles couchées sur le côté.
      b.move(s * 0.125, 0.03, -0.05, () => b.roll(-s * 1.12, () => b.turn(s * 0.3, () => {
        b.use(FAWN[1], { vary: 0.03, snow: 0.2 });
        blade(b, [[-0.02, 0.026, 0.022], [0.07, 0.05, 0.02], [0.17, 0, 0]]);
        b.use('#f3d9b4', STILL).move(0, 0, 0.012, () => blade(b, [[0.01, 0.018, 0.014], [0.07, 0.03, 0.012], [0.135, 0, 0]]));
      })));
    }
  }));
  crown(b, () => laurel(b, 0.276, -0.008), -0.2);
  rack(b, { horn: (c) => void c.use('#e2c793', { vary: 0.03, snow: 0.2 }), tip: (c) => void c.use(SHINE, METAL), band: (c) => void c.use(BRONZE, METAL) }, [0.095, 0.455, -0.07]);
}, 0.25);

/** La capuche du maître des bois : sa pointe, un bandeau de cuir qui tient la ramure, des plumes de faisan. */
const hat3 = piece(9203, (b) => {
  hood(b, team, ['#7d5a3c', '#96704c', '#66482f'], 0.2);
  dyed(b).tube([[0, 0.36, -0.1], [0, 0.42, -0.22], [0, 0.4, -0.34], [0, 0.31, -0.42]], [0.14, 0.098, 0.052, 0.008], 9);
  crown(b, () => {
    b.use('#6f4327', STILL).lathe(far() ? [[0.276, -0.016], [0.262, 0.05]] : [[0.262, -0.02], [0.279, -0.012], [0.272, 0.044], [0.254, 0.05]], 18);
    if (!far()) ringed(b, 13, 0.281, 0.018, () => { worn(b); forth(b, () => b.lathe([[0.011, -0.002], [0, 0.008]], 5)); }, 0.24, 0.24 + TAU);
  }, -0.12);
  crown(b, () => laurel(b, 0.278, -0.012), -0.2);
  // Une boucle au front, et deux plumes.
  b.move(0, 0.302, 0.262, () => b.pitch(-0.15, () => clasp(b, 0.034)));
  const barred = (k: number): void => void b.use(k % 2 ? '#5b3520' : k > 5 ? '#e3b064' : '#c78443', { vary: 0.02, snow: 0 });
  quill(b, curve(far() ? 5 : 10, [0.24, 0.3, 0.05], [0.36, 0.44, 0.02], [0.42, 0.56, -0.16], [0.42, 0.52, -0.38]), 0.032, [0.6, 0.5, 0.75], barred);
  if (!far()) quill(b, curve(6, [0.24, 0.29, 0.02], [0.34, 0.36, -0.02], [0.39, 0.42, -0.14], [0.39, 0.38, -0.27]), 0.03, [0.6, 0.5, 0.75], () => void b.use(CREAM, STILL));
  rack(b, { horn: (c) => void c.use('#ead3a4', { vary: 0.03, snow: 0.2 }), tip: (c) => void c.use('#fff6de', STILL), band: old }, [0.09, 0.44, -0.04]);
}, 0.25);

/** Une queue annelée. */
function brush(b: Builder, path: readonly Vec3[], r: number, colors: readonly string[], sway = 0): void {
  const n = path.length - 1;
  for (let k = 0; k < n; k++) {
    const fat = (f: number): number => r * (0.55 + 0.6 * Math.sin(Math.min(1, f + 0.12) * Math.PI * 0.86));
    b.use(colors[k % colors.length], { vary: 0.03, snow: 0.2, sway: sway * (k / n) }).tube([path[k], path[k + 1]], [fat(k / n) * 1.06, k === n - 1 ? 0.004 : fat((k + 1) / n)], 7);
  }
}

/** La toque de trappeur, sa queue annelée, une bande teinte, la ramure coiffée de laiton. */
const hat4 = piece(9204, (b) => {
  crown(b, () => {
    b.use(COON[0], { vary: 0.03, snow: 0.2 }).lathe(far() ? [[0.262, -0.03], [0.276, 0.09], [0.2, 0.18], [0, 0.2]] : [[0.244, -0.04], [0.268, -0.02], [0.282, 0.06], [0.272, 0.13], [0.21, 0.184], [0, 0.2]], 16);
    dyed(b).lathe(far() ? [[0.282, 0.05], [0.288, 0.105]] : [[0.276, 0.044], [0.288, 0.05], [0.29, 0.1], [0.276, 0.106]], 18);
    laurel(b, 0.279, 0.006);
    // Le poil, en deux rangs, et sur le dessus une rosace.
    fur(b, 20, COON, 0.07, 0.105, (_, f) => { const a = f * TAU; return [polar(a, 0.262, 0.004), [Math.sin(a) * 0.55, -1 + Math.max(0, Math.cos(a)) * 0.45, Math.cos(a) * 0.55], [Math.sin(a), 0.4, Math.cos(a)]]; });
    fur(b, 15, COON, 0.12, 0.1, (_, f) => { const a = f * TAU; return [polar(a, 0.13, 0.206), [Math.sin(a), -0.2, Math.cos(a)], [0, 1, 0]]; });
    for (const s of SIDES) if (!far()) { worn(b); b.move(s * 0.14, 0.076, 0.25, () => b.turn(s * 0.5, () => forth(b, () => b.lathe([[0.017, 0], [0, 0.011]], 7)))); }
    if (!far()) for (const [s, tall] of [[-0.16, 0.24], [0.1, 0.3]] as const) b.move(-0.262, 0.07, 0.07, () => b.turn(-1.3, () => b.roll(s, () => b.pitch(-0.12, () => plume(b, tall, 0.032, s < 0 ? (c) => void c.use(CREAM, STILL) : (c) => void c.use('#c78443', STILL), (c) => void c.use('#4a3327', STILL))))));
  }, -0.14);
  brush(b, curve(far() ? 5 : 8, [0.06, 0.26, -0.26], [0.1, 0.24, -0.42], [0.13, 0.08, -0.44], [0.14, -0.14, -0.36]), 0.058, ['#5b4b3c', '#b8a68e'], 0.05);
  rack(b, { horn: (c) => void c.use('#e6cc9a', { vary: 0.03, snow: 0.2 }), tip: (c) => void c.use(BRASS, METAL), band: (c) => void c.use(BRASS, METAL) }, [0.1, 0.44, -0.04]);
}, 0.25);

/** La chapka de nylon, ses oreilles de mouton, la ramure de chrome aux boules de couleur. */
const hat5 = piece(9205, (b) => {
  crown(b, () => {
    dyed(b).lathe(far() ? [[0.262, -0.02], [0.262, 0.09], [0.17, 0.18], [0, 0.206]] : [[0.25, -0.03], [0.264, 0.02], [0.262, 0.08], [0.226, 0.14], [0.146, 0.186], [0.05, 0.206], [0, 0.207]], 18);
    // Le revers relevé, en mouton.
    b.use(WOOL[1], { vary: 0.03, snow: 0.1 }).lathe(far() ? [[0.278, -0.02], [0.296, 0.09], [0.26, 0.1]] : [[0.258, -0.03], [0.284, -0.018], [0.298, 0.05], [0.288, 0.092], [0.26, 0.098]], 18);
    fur(b, 18, WOOL, 0.08, 0.11, (_, f) => { const a = f * TAU; return [polar(a, 0.284, 0.02), [Math.sin(a) * 0.5, 1, Math.cos(a) * 0.5], [Math.sin(a), 0.2, Math.cos(a)]]; });
    laurel(b, 0.292, -0.012);
    // Une lampe d'affût au front.
    b.move(0, 0.075, 0.292, () => forth(b, () => {
      gloss(CHROME[2])(b);
      b.lathe(far() ? [[0.044, -0.01], [0.04, 0.026]] : [[0.03, -0.02], [0.046, -0.004], [0.046, 0.022], [0.036, 0.028]], 11);
      b.use('#ffd98a', { ...GLAZE, glow: 2 }).lathe([[0.038, 0.02], [0, 0.034]], 11);
    }));
  }, -0.12);
  for (const s of SIDES) {
    b.use(WOOL[0], { vary: 0.03, snow: 0.1 }).move(s * 0.236, 0.13, 0.03, () => b.roll(s * 0.12, () => b.ball(0.05, 0.12, 0.09, { detail: far() ? 1 : 2 })));
    if (!far()) dyed(b).move(s * 0.264, 0.15, 0.02, () => b.roll(s * 0.12, () => b.ball(0.036, 0.1, 0.07, { detail: 1 })));
  }
  rack(b, { horn: gloss('#f6ead0'), tip: gloss('#fffaf0'), big: 1.3, ends: (c) => void c.use('#e8b13c', GLAZE), band: gloss('#2f7a86') }, [0.11, 0.42, -0.03]);
}, 0.25);

/** Une coquille à deux pans, et une ramure de lumière. */
const hat6 = glazed(9206, (b) => {
  crown(b, () => {
    dyed(b);
    wheel(b, [[0.25, -0.03], [0.26, 0.02], [0.248, 0.09], [0.206, 0.156], [0.12, 0.2], [0, 0.216]], 20);
    laurel(b);
    for (const s of SIDES) {
      petal(b, s * 0.52, [[0.258, 0.02, 0.1], [0.262, 0.1, 0.13], [0.19, 0.2, 0.11], [0.06, 0.262, 0]], clay, clay, { nv: 4, nu: 3, thick: 0.01, vein: light });
      petal(b, s * 1.75, [[0.262, 0.0, 0.07], [0.272, 0.09, 0.085], [0.218, 0.19, 0.06], [0.08, 0.25, 0]], shade, shade, { nv: 4, nu: 2, thick: 0.01, vein: light });
    }
    // Deux longues mèches de céramique dans la nuque.
    for (const s of SIDES) petal(b, Math.PI + s * 0.42, [[0.256, 0.03, 0.08], [0.31, -0.08, 0.09], [0.33, -0.22, 0.06], [0.3, -0.35, 0]], s < 0 ? team : clay, shade, { nv: 4, nu: 3, vein: light });
    b.move(0, 0.05, 0.262, () => b.pitch(-0.2, () => forth(b, () => jewel(b, 0.024, light, 11))));
  }, -0.14);
  for (const s of SIDES) petal(b, s * 1.36, [[0.238, 0.26, 0.055], [0.256, 0.16, 0.05], [0.236, 0.05, 0]], clay, shade, { nv: 3, nu: 2 });
  rack(b, { horn: clay, tip: beam, band: worn }, [0.1, 0.45, -0.04]);
}, 0.25);

// ------------------------------------------------------- les dépouilles

/** La peau d'une bête, pattes et queue, sur une doublure teinte. `marks` y peint ce qu'elle a de particulier. */
interface Hide { long: number; furs: readonly string[]; lining: Paint; paws: Paint; claws?: Paint; trim?: Paint; rows?: number }
function hide(b: Builder, { long, furs, lining, paws, claws, trim, rows = 4 }: Hide): ReturnType<typeof cloak> {
  const at = cloak(b, { long, wide: [0.142, 0.3], open: [1.4, 0.98], cols: 10, rows: 4, fold: 0.012, torn: 0.05 }, () => void b.use(furs[0], { vary: 0.03, snow: 0.2 }), lining);
  if (trim) lace(b, at, 10, 0.86, 1.0, trim, 0.007);
  for (let j = 0; j < rows; j++) {
    const v = lerp(trim ? 0.6 : 0.8, 0.05, j / (rows - 1));
    fur(b, 13 - j, furs, 0.105, 0.062, (k, f) => {
      const a = (1 - 2 * f) * lerp(1.36, 0.98, v ** 0.7);
      return [at((f + (j % 2 ? 0.03 : 0)) * 10, v, 0.006), [Math.sin(a) * 0.3 + (k % 2 ? 0.08 : -0.08), -1, -Math.cos(a) * 0.32], [Math.sin(a), 0.4, -Math.cos(a)]];
    });
  }
  // Les pattes de derrière pendent aux deux coins.
  for (const s of SIDES) {
    const [x, y, z] = at(s > 0 ? 0.5 : 9.5, 0.9, 0.012);
    const foot: Vec3 = [x * 1.1, y - 0.1, z - 0.03];
    paws(b);
    b.tube([at(s > 0 ? 0.8 : 9.2, 0.5, 0.01), [x, y, z], foot], [0.036, 0.034, 0.03], 7);
    b.move(foot[0], foot[1] - 0.012, foot[2] + 0.004, () => b.ball(0.036, 0.026, 0.04, { detail: 1 }));
    if (claws && !far()) for (const d of [-1, 0, 1]) { claws(b); b.move(foot[0] + d * 0.018, foot[1] - 0.026, foot[2] - 0.016, () => b.pitch(Math.PI + 0.5, () => blade(b, [[-0.004, 0.008, 0.007], [0.034, 0, 0]]))); }
  }
  return at;
}
/** Un carquois couché sur la peau, et ce qui en dépasse. */
function quiver(b: Builder, body: Paint, rim: Paint, shaft: Paint, vane: Paint, long = 0.2): void {
  b.move(0.03, -0.09, -0.115, () => b.roll(0.5, () => b.pitch(0.06, () => {
    body(b);
    b.move(0, -0.13, 0, () => b.lathe(far() ? [[0, 0], [0.044, 0.01], [0.054, 0.25]] : [[0, 0], [0.04, 0.004], [0.054, 0.25], [0.046, 0.25], [0, 0.2]], 9));
    rim(b);
    b.move(0, 0.082, 0, () => b.lathe(far() ? [[0.058, 0], [0.06, 0.04]] : [[0.05, 0], [0.058, 0.004], [0.06, 0.036], [0.052, 0.042]], 9));
    for (const [x, z, tall] of far() ? [[0, 0, long]] : [[-0.024, 0.012, long * 0.86], [0.02, 0.016, long], [0.004, -0.022, long * 0.93]]) b.move(x, 0.08, z, () => {
      shaft(b);
      b.tube([[0, 0, 0], [0, tall, 0]], 0.0075, 4);
      vane(b);
      for (const turn of far() ? [0.7] : [0, Math.PI / 2]) b.turn(turn, () => b.move(0, tall - 0.06, 0, () => blade(b, [[0, 0.006, 0.004], [0.024, 0.026, 0.004], [0.088, 0.02, 0.004], [0.094, 0, 0]])));
    });
  })));
}
const wood: Paint = (b) => void b.use('#c99a5b', STILL);

const flow1 = piece(9211, (b) => {
  b.move(0, -0.01, 0.012, () => cloak(b, { long: 0.35, wide: [0.13, 0.3], open: [1.2, 0.96], cols: 10, rows: 3, fold: 0.018, torn: 0.07 }, () => team(b), shade));
  const at = hide(b, { long: 0.25, furs: WOLF, lining: shade, paws: (c) => void c.use(WOLF[1], { vary: 0.03, snow: 0.2 }), claws: (c) => void c.use(BONE, STILL) });
  brush(b, [at(5, 0.8, 0.02), [0, -0.29, -0.27], [0, -0.35, -0.36], [0.03, -0.34, -0.45], [0.08, -0.29, -0.52]], 0.052, [WOLF[0], WOLF[1], WOLF[2], '#dfe1e6'], 0.05);
  quiver(b, (c) => void c.use(LEATHER, STILL), team, wood, (c) => void c.use(CREAM, STILL));
});
const flow2 = piece(9212, (b) => {
  const at = hide(b, { long: 0.32, furs: FAWN, lining: shade, paws: (c) => void c.use(FAWN[1], { vary: 0.03, snow: 0.2 }), claws: (c) => void c.use('#3a2a20', STILL), rows: 3 });
  // Les taches claires d'un faon.
  if (!far()) for (const [i, v] of [[1.6, 0.3], [3.2, 0.52], [2.3, 0.76], [6.8, 0.36], [8.2, 0.56], [7.2, 0.8], [5, 0.7], [4.4, 0.9]] as const) b.use('#fff4dc', STILL).move(...at(i, v, 0.02), () => b.ball(0.019, 0.019, 0.011, { detail: 0 }));
  b.use('#fff4dc', { vary: 0.03, snow: 0.2 });
  b.tube([at(5, 0.92, 0.02), [0, -0.37, -0.26], [0, -0.42, -0.27]], [0.034, 0.04, 0.008], 6);
  quiver(b, team, (c) => void c.use(SHINE, METAL), wood, (c) => void c.use(CREAM, STILL));
});
const flow3 = piece(9213, (b) => {
  // Sous la peau, un pan d'étoffe teinte plus long qu'elle.
  b.move(0, -0.01, 0.012, () => cloak(b, { long: 0.36, wide: [0.13, 0.3], open: [1.2, 0.96], cols: 10, rows: 3, fold: 0.018, torn: 0.05 }, () => team(b), shade));
  const at = hide(b, { long: 0.25, furs: ['#7d7f89', '#94969f', '#666873'], lining: shade, paws: (c) => void c.use('#94969f', { vary: 0.03, snow: 0.2 }), claws: (c) => void c.use(BONE, STILL) });
  brush(b, [at(5, 0.85, 0.02), [0, -0.29, -0.27], [0, -0.34, -0.36], [-0.03, -0.32, -0.45], [-0.07, -0.27, -0.51]], 0.05, ['#7d7f89', '#94969f', '#666873', '#e3e5ea'], 0.05);
  quiver(b, (c) => void c.use('#6f4327', STILL), old, wood, (c) => void c.use('#c9433a', STILL));
});
const flow4 = piece(9214, (b) => {
  const at = hide(b, { long: 0.33, furs: BEAR, lining: team, paws: (c) => void c.use(BEAR[1], { vary: 0.03, snow: 0.2 }), claws: (c) => void c.use('#f3e6c6', STILL), trim: team, rows: 3 });
  lace(b, at, 10, 0.8, 0.85, (c) => void c.use(CREAM, STILL), 0.008);
  // Le sac d'affût, sa couverture, des pièges de fer.
  b.move(0.012, -0.115, -0.118, () => b.pitch(0.2, () => {
    b.use('#a8733f', STILL).box(0.15, 0.13, 0.07, { bevel: 0.012, middle: true });
    dyed(b).move(0, 0.03, -0.012, () => b.box(0.158, 0.085, 0.07, { bevel: 0.01, middle: true }));
    if (!far()) for (const s of SIDES) { worn(b); b.move(s * 0.042, -0.016, -0.05, () => b.box(0.022, 0.024, 0.01, { bevel: 0.003, middle: true })); }
    b.use('#5a6069', METAL).move(0.088, -0.05, -0.01, () => b.turn(1.2, () => { round(far() ? 5 : 9, (a) => b.move(Math.sin(a) * 0.036, Math.cos(a) * 0.036, 0, () => b.roll(-a, () => blade(b, [[-0.01, 0.012, 0.007], [0.018, 0, 0]])))); forth(b, () => b.lathe([[0.03, -0.004], [0.039, 0], [0.03, 0.004]], 9)); }));
  }));
});
const flow5 = piece(9215, (b) => {
  // Une peau tachetée sur un poncho de nylon.
  b.move(0, -0.01, 0.012, () => {
    const under = cloak(b, { long: 0.34, wide: [0.13, 0.3], open: [1.24, 1.0], cols: 10, rows: 3, fold: 0.01 }, () => team(b), shade);
    lace(b, under, 10, 0.88, 0.96, gloss('#fbf1dd'));
  });
  const spots = ['#e3b062', '#d69f50', '#eec07a'] as const;
  const at = hide(b, { long: 0.24, furs: spots, lining: (c) => void c.use('#fbeed3', STILL), paws: (c) => void c.use(spots[1], { vary: 0.03, snow: 0.2 }), claws: (c) => void c.use('#454c57', STILL), rows: 2 });
  if (!far()) for (const [i, v] of [[1.4, 0.34], [3, 0.6], [2.1, 0.86], [4.4, 0.32], [6.2, 0.62], [7.4, 0.32], [8.6, 0.56], [7.4, 0.88], [4.8, 0.9]] as const) b.use('#4a3020', STILL).move(...at(i, v, 0.03), () => b.ball(0.021, 0.017, 0.012, { detail: 0 }));
  brush(b, [at(5, 0.88, 0.02), [0, -0.28, -0.29], [0.02, -0.32, -0.4], [0.07, -0.28, -0.5], [0.12, -0.2, -0.55]], 0.036, [spots[0], '#4a3020', spots[0], '#4a3020'], 0.05);
  // Une boîte à cartouches de couleur, une antenne courte.
  b.move(-0.01, -0.07, -0.1, () => b.pitch(0.14, () => {
    gloss('#8fd3c0')(b);
    b.box(0.13, 0.085, 0.06, { bevel: 0.016, middle: true });
    for (let k = 0; k < (far() ? 2 : 4); k++) { gloss(['#e8b13c', '#c8483c', '#e8b13c', '#fbf1dd'][k])(b); b.move(-0.042 + k * 0.028, 0.038, 0, () => b.lathe([[0.012, 0], [0.012, 0.035], [0, 0.05]], 7)); }
  }));
});
const flow6 = glazed(9216, (b) => {
  // Des écailles de céramique comme un pelage, de plus en plus longues, et une queue de lumière.
  b.move(0, 0, 0.1, () => {
    const rows = far() ? [[0.16, 0.0, 3]] as const : [[0.27, -0.2, 6], [0.22, -0.11, 6], [0.165, -0.02, 5]] as const;
    for (const [j, [r, y, n]] of rows.entries()) for (let k = 0; k < n; k++) {
      const a = Math.PI + ((k + 0.5) / n - 0.5) * 2 * lerp(1.05, 1.35, j / 2);
      const long = far() ? 0.33 : 0.16;
      petal(b, a, [[r - 0.012, y + 0.03, far() ? 0.12 : 0.05], [r + 0.03, y - long * 0.45, far() ? 0.16 : 0.066], [r + 0.075, y - long, 0]], (k + j) % 2 ? clay : team, shade, { nv: 3, nu: 2, thick: 0.01, tip: (k + j) % 3 === 0 ? light : undefined, from: 0.66 });
    }
    clay(b);
    b.tube([[0, -0.24, -0.28], [0, -0.33, -0.37], [0.03, -0.33, -0.47], [0.08, -0.26, -0.55]], [0.034, 0.03, 0.023, 0.014], 7);
    beam(b);
    b.move(0.08, -0.26, -0.55, () => b.pitch(-0.7, () => b.roll(-0.4, () => blade(b, [[-0.01, 0.018, 0.014], [0.05, 0.026, 0.014], [0.14, 0, 0]]))));
  });
});

// ------------------------------------------------------- les crocs, les griffes, la corne

const paired = (b: Builder, r = 0.028): void => { for (const s of SIDES) b.move(s * 0.106, 0.205, 0.108, () => b.turn(s * 0.5, () => b.pitch(-0.5, () => clasp(b, r)))); };
/** Les deux pattes de devant, nouées sur la poitrine. */
function crossed(b: Builder, paint: Paint, claws: Paint): void {
  for (const s of SIDES) {
    paint(b);
    b.tube([[s * 0.118, 0.216, 0.085], [s * 0.085, 0.165, 0.142], [s * 0.018, 0.13, 0.158 + (s > 0 ? 0.018 : 0)], [s * -0.03, 0.082, 0.166 + (s > 0 ? 0.018 : 0)]], [0.034, 0.03, 0.026, 0.03], 7);
    if (!far()) for (const d of [-1, 0, 1]) { claws(b); b.move(s * -0.036 + d * 0.014, 0.058, 0.176 + (s > 0 ? 0.018 : 0), () => b.pitch(Math.PI - 0.2, () => blade(b, [[-0.004, 0.007, 0.006], [0.026, 0, 0]]))); }
  }
}
/** Un cor pendu à la hanche. */
const horn = (b: Builder, body: Paint, trim: Paint): void => {
  b.move(...polar(-1.1, 0.176, 0.02), () => b.turn(-1.1, () => {
    const path = curve(far() ? 3 : 6, [0.05, 0.035, 0], [0.02, -0.06, 0.02], [-0.05, -0.07, 0.025], [-0.085, -0.012, 0.02]);
    body(b);
    b.tube(path, path.map((_, k) => lerp(0.009, 0.033, k / (path.length - 1))), 7);
    trim(b);
    b.tube([path[path.length - 1], [-0.09, -0.002, 0.02]], [0.037, 0.036], 7);
  }));
};
const bone: Paint = (b) => void b.use(BONE, STILL);
const worn1 = piece(9221, (b) => {
  ruff(b, WOLF, 0.112, 0.25, 0.1, 2, 15);
  crossed(b, (c) => void c.use(WOLF[1], { vary: 0.03, snow: 0.2 }), bone);
  fangs(b, 11, 0.06, 0.128, 1.4);
  horn(b, (c) => void c.use('#d9c08e', STILL), old);
  paired(b);
});
const worn2 = piece(9222, (b) => {
  ruff(b, FAWN, 0.112, 0.25, 0.09, 2, 15);
  crossed(b, (c) => void c.use(FAWN[0], { vary: 0.03, snow: 0.2 }), (c) => void c.use('#3a2a20', STILL));
  fangs(b, 9, 0.06, 0.128, 1.4, SHINE);
  horn(b, (c) => void c.use(BRONZE, METAL), old);
  paired(b, 0.032);
});
const worn3 = piece(9223, (b) => {
  ruff(b, ['#7d7f89', '#94969f', '#666873'], 0.112, 0.25, 0.1, 2, 15);
  crossed(b, (c) => void c.use('#94969f', { vary: 0.03, snow: 0.2 }), bone);
  fangs(b, 11, 0.06, 0.128, 1.4);
  horn(b, (c) => void c.use('#5a3b26', STILL), old);
  paired(b, 0.032);
});
/** Des cartouches rangées sur une bande qui traverse la poitrine. */
function rounds(b: Builder, belt: Paint, shell: Paint, nose: Paint, r = 0.158): void {
  const at = (f: number): Vec3 => { const a = lerp(-0.92, 0.92, f); return [Math.sin(a) * r, lerp(0.2, 0.045, f), Math.cos(a) * r * (1 - 0.1 * (1 - f)) + 0.006]; };
  belt(b);
  b.tube(Array.from({ length: far() ? 5 : 9 }, (_, k) => at(k / (far() ? 4 : 8))), 0.018, 5);
  const n = far() ? 4 : 8;
  for (let k = 0; k < n; k++) b.move(...at((k + 0.5) / n), () => b.turn(lerp(-0.92, 0.92, (k + 0.5) / n), () => b.move(0, -0.022, 0.018, () => {
    shell(b);
    b.lathe([[0.0085 * (8 / n), 0], [0.0085 * (8 / n), 0.034]], 6);
    nose(b);
    b.lathe([[0.0085 * (8 / n), 0.034], [0, 0.054]], 6);
  })));
}
const worn4 = piece(9224, (b) => {
  ruff(b, BEAR, 0.112, 0.25, 0.11, 3, 15);
  rounds(b, (c) => void c.use('#7a4b2d', STILL), (c) => void c.use(BRASS, METAL), (c) => void c.use(STEEL, METAL));
  fangs(b, 9, 0.052, 0.13, 1.5);
  horn(b, (c) => void c.use('#4a3327', STILL), (c) => void c.use(BRASS, METAL));
  paired(b, 0.03);
});
const worn5 = piece(9225, (b) => {
  ruff(b, WOOL, 0.118, 0.254, 0.085, 3, 15);
  rounds(b, gloss('#2f7a86'), gloss('#e8b13c'), gloss('#c8483c'));
  fangs(b, 9, 0.052, 0.132, 1.5, '#fbf3e0', '#454c57');
  // Des jumelles sur la poitrine.
  for (const s of SIDES) b.move(-0.045 + s * 0.027, 0.075, 0.178, () => { gloss('#454c57')(b); b.lathe(far() ? [[0.026, -0.035], [0.018, 0.035]] : [[0.026, -0.035], [0.027, -0.01], [0.018, 0.0], [0.018, 0.035]], 8); gloss('#8ecbe0')(b); b.move(0, -0.036, 0, () => b.lathe([[0, -0.002], [0.022, 0]], 8)); });
  paired(b, 0.026);
});
const worn6 = glazed(9226, (b) => {
  round(9, (a, k) => petal(b, a, [[0.092, 0.258, 0.04], [0.138, 0.232, 0.052], [0.178, 0.186, 0]], k % 2 ? team : clay, shade, { nv: 2, nu: 2 }), 0.35, 0.35 + TAU);
  old(b);
  b.lathe([[0.1, 0.252], [0.104, 0.262], [0.088, 0.268]], 16);
  // Des crocs de cristal.
  const n = far() ? 4 : 9;
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) / n - 0.5) * 2.1;
    (k % 2 ? beam : crystal)(b);
    b.move(Math.sin(a) * 0.135, 0.2 - Math.cos(a) ** 2 * 0.07, 0.03 + Math.cos(a) * 0.128, () => b.turn(a, () => b.pitch(Math.PI - 0.25, () => blade(b, [[-0.01, 0.013, 0.01], [0.062, 0, 0]]))));
  }
  if (!far()) seam(b, Array.from({ length: 7 }, (_, k): Vec3 => { const a = (k / 6 - 0.5) * 2.3; return [Math.sin(a) * 0.135, 0.212 - Math.cos(a) ** 2 * 0.07, 0.03 + Math.cos(a) * 0.126]; }), worn, 0.005);
  honey(b);
  b.lathe(far() ? [[0.136, 0.036], [0.134, 0.06]] : [[0.126, 0.032], [0.137, 0.038], [0.135, 0.058], [0.124, 0.064]], 16);
});

// ------------------------------------------------------- les armes de tir : tenues comme celles des autres, et plus longues

/** Ce que `draw` trace le long de y file vers l'avant, à la hauteur `y`. */
const along = (b: Builder, y: number, draw: () => void): Builder => b.move(0, y, 0, () => forth(b, draw));
/** Deux plumes et un croc, pendus au canon. */
function token(b: Builder, y: number, z: number): void {
  b.move(0, y, z, () => {
    old(b);
    forth(b, () => b.lathe([[0.02, -0.007], [0.026, 0], [0.02, 0.007]], 8));
    for (const [s, long] of [[-0.35, 0.115], [0.18, 0.14]] as const) b.pitch(Math.PI - s * 0.4, () => b.roll(s, () => b.move(0, 0.02, 0, () => plume(b, long, 0.021, s < 0 ? team : (c) => void c.use(CREAM, STILL), (c) => void c.use('#4a3327', STILL)))));
  });
}
/** La lance : un long fer barbelé, des plumes en couronne, un croc au talon. */
const shot1 = piece(9231, (b) => {
  b.use('#8a5a34', STILL).tube([[0, -0.255, 0], [0, 0.1, 0.004], [0, 0.7, 0]], [0.014, 0.0185, 0.015], 7);
  dyed(b).tube([[0, -0.05, 0.003], [0, 0.055, 0.004]], 0.0225, 7);
  b.use('#8fa0ad', { vary: 0.09, snow: 0 });
  blade(b, [[0.655, 0.016, 0.014], [0.71, 0.062, 0.022], [0.8, 0.048, 0.018], [0.96, 0, 0]]);
  for (const s of SIDES) for (const y of [0.6, 0.655]) b.use(BONE, STILL).move(s * 0.012, y, 0, () => b.roll(-s * 2.35, () => blade(b, [[0, 0.012, 0.009], [0.05, 0, 0]])));
  b.use(CORD, STILL);
  for (const y of [0.56, 0.64]) b.move(0, y, 0, () => b.lathe([[0.015, 0], [0.023, 0.008], [0.023, 0.03], [0.015, 0.038]], 7));
  old(b);
  b.move(0, 0.52, 0, () => b.lathe([[0.016, 0], [0.026, 0.006], [0.026, 0.024], [0.016, 0.03]], 8));
  round(far() ? 3 : 5, (a, k) => b.move(0, 0.53, 0, () => b.turn(a, () => b.pitch(2.75, () => plume(b, 0.17, 0.027, k % 2 ? (c) => void c.use(CREAM, STILL) : team, (c) => void c.use('#4a3327', STILL))))));
  b.use(BONE, STILL).move(0, -0.25, 0, () => b.pitch(Math.PI, () => blade(b, [[-0.02, 0.015, 0.013], [0.06, 0, 0]])));
}, 0);
/** Le grand arc à double courbure, garni de corne et d'or. `pulled` : bandé. */
const bow = (pulled: boolean): Make => piece(9232, (b) => {
  const reach = pulled ? 0.4 : 0.45;
  const belly = pulled ? 0.14 : 0.085;
  const arc = (t: number): Vec3 => {
    const a = Math.abs(t);
    // Les bouts repartent vers l'avant, et la branche du bas, plus courte, ne touche pas le sol.
    return [0, t * reach * (t < 0 ? 0.72 : 1.08), 0.012 - belly * a ** 1.5 + 0.085 * Math.max(0, a - 0.74) * 4];
  };
  const n = far() ? 6 : 14;
  const line = Array.from({ length: n + 1 }, (_, k) => arc((k / n) * 2 - 1));
  b.use('#7a4526', STILL).tube(line, line.map((_, k) => lerp(0.021, 0.009, Math.abs((k / n) * 2 - 1))), 6);
  b.use('#efd9a4', STILL).tube(line.slice(1, -1).map(([x, y, z]): Vec3 => [x, y, z + 0.011]), 0.009, 4);
  dyed(b).tube([[0, -0.05, 0.012], [0, 0.05, 0.012]], 0.027, 7);
  for (const t of [-0.62, -0.17, 0.17, 0.62]) { old(b); b.tube([arc(t - 0.02), arc(t + 0.02)], 0.0265 - Math.abs(t) * 0.011, 7); }
  for (const s of SIDES) { worn(b); b.move(...arc(s), () => b.ball(0.017, 0.022, 0.017, { detail: 0 })); }
  const nock: Vec3 = pulled ? [0, 0, -0.27] : [0, 0, arc(1)[2] - 0.004];
  b.use('#fff6e0', STILL);
  for (const s of SIDES) b.tube([arc(s * 0.985), nock], 0.0038, 3);
  // La flèche encochée quand il est bandé, et deux plumes au-dessus de la main.
  if (pulled) b.move(0, 0.012, 0, () => forth(b, () => {
    b.use('#e2c193', STILL).tube([[0, -0.27, 0], [0, 0.13, 0]], 0.0075, 5);
    b.use(SHINE, METAL).move(0, 0.12, 0, () => blade(b, [[-0.01, 0.012, 0.009], [0.02, 0.022, 0.009], [0.085, 0, 0]]));
    dyed(b);
    for (const turn of [0, Math.PI / 2]) b.turn(turn, () => b.move(0, -0.26, 0, () => blade(b, [[0, 0.005, 0.003], [0.02, 0.02, 0.003], [0.085, 0.005, 0.003]])));
  }));
  for (const [s, long] of [[-0.25, 0.12], [0.25, 0.15]] as const) b.move(0, 0.29, -0.02, () => b.pitch(Math.PI - 0.12, () => b.roll(s, () => plume(b, long, 0.021, s < 0 ? team : (c) => void c.use(CREAM, STILL), (c) => void c.use('#4a3327', STILL)))));
}, 0);
/** La grande arbalète : l'arc est fait de deux bois de cerf ferrés. */
const shot3 = piece(9233, (b) => {
  const bar = (rows: ReadonlyArray<readonly [number, number, number, number]>): void => { for (let k = 1; k < rows.length; k++) { const [[z0, l0, h0, w0], [z1, l1, h1, w1]] = [rows[k - 1], rows[k]]; b.move(0, 0, 0, () => { const p: Vec3[] = [[-w0, l0, z0], [w0, l0, z0], [w0, h0, z0], [-w0, h0, z0]]; const q: Vec3[] = [[-w1, l1, z1], [w1, l1, z1], [w1, h1, z1], [-w1, h1, z1]]; for (let s = 0; s < 4; s++) b.face([q[s], q[(s + 1) % 4], p[(s + 1) % 4], p[s]].reverse()); if (k === 1) b.face([p[0], p[1], p[2], p[3]].reverse()); if (k === rows.length - 1) b.face(q); }); } };
  b.use('#7a4526', STILL);
  bar([[-0.18, -0.05, 0.014, 0.018], [-0.12, -0.045, 0.024, 0.023], [-0.035, -0.012, 0.03, 0.019], [0.05, -0.016, 0.035, 0.024], [0.28, -0.006, 0.034, 0.021], [0.42, 0.002, 0.032, 0.022]]);
  worn(b);
  b.move(0, 0.034, 0.24, () => b.box(0.018, 0.008, 0.34, { bevel: 0, middle: true }));
  if (!far()) for (const s of SIDES) for (const z of [-0.14, 0.06, 0.2]) { old(b); b.move(s * 0.0225, z < 0 ? -0.01 : 0.012, z, () => b.box(0.006, 0.022, 0.044, { bevel: 0, middle: true })); }
  b.use('#474d56', METAL).tube([[0, -0.006, 0.05], [0, -0.04, 0.02], [0, -0.056, -0.1]], 0.0065, 4);
  // Les deux bois.
  for (const s of SIDES) {
    const limb = curve(far() ? 3 : 7, [0, 0.018, 0.4], [s * 0.12, 0.02, 0.42], [s * 0.2, 0.022, 0.33], [s * 0.245, 0.024, 0.24]);
    b.use('#cfa877', { vary: 0.03, snow: 0 }).tube(limb, limb.map((_, k) => lerp(0.024, 0.011, k / (limb.length - 1))), 6);
    b.tube([limb[Math.floor(limb.length * 0.45)], [s * 0.155, 0.026, 0.475]], [0.014, 0.002], 5);
    if (!far()) b.tube([limb[Math.floor(limb.length * 0.72)], [s * 0.245, 0.028, 0.39]], [0.011, 0.002], 5);
    b.use('#8f9cab', METAL).tube([limb[limb.length - 1], [s * 0.252, 0.024, 0.222]], [0.016, 0.014], 6);
    b.use(CREAM, STILL).tube([[s * 0.248, 0.026, 0.23], [0, 0.042, 0.08]], 0.005, 3);
  }
  dyed(b).move(0, 0.017, 0.385, () => b.box(0.056, 0.052, 0.046, { bevel: 0.008, middle: true }));
  along(b, 0.05, () => {
    b.use('#e2c193', STILL).tube([[0, 0.07, 0], [0, 0.4, 0]], 0.009, 5);
    b.use('#8f9cab', METAL).lathe([[0.019, 0.39], [0, 0.48]], 4, { smooth: false });
  });
  token(b, 0.0, 0.31);
}, 0);
/** Le long fusil de trappeur : fût gravé, bandes de laiton, une lunette d'un pied de long. */
const shot4 = piece(9234, (b) => {
  b.turn(-Math.PI / 2, () => {
    b.use('#8a4f2c', STILL).slab([[-0.19, -0.1], [-0.16, -0.098], [-0.035, -0.034], [-0.03, 0.02], [-0.15, 0.008], [-0.185, 0.012]], 0.04);
    b.use(BRASS, METAL).slab([[-0.2, -0.106], [-0.186, -0.102], [-0.182, 0.014], [-0.2, 0.012]], 0.045);
  });
  if (!far()) for (const s of SIDES) { worn(b); b.move(s * 0.022, -0.038, -0.12, () => b.turn(s * Math.PI / 2, () => b.pitch(0.0, () => forth(b, () => b.size(1, 1, 0.7, () => b.lathe([[0.024, -0.004], [0, 0.005]], 6)))))); }
  b.use('#8a4f2c', STILL).tube([[0, -0.008, -0.06], [0, 0.004, 0.0], [0, 0.006, 0.2], [0, 0.012, 0.42]], [0.025, 0.024, 0.029, 0.02], 7);
  b.use(BRASS, METAL).move(0, 0.024, 0.045, () => b.box(0.052, 0.052, 0.09, { bevel: 0.01, middle: true }));
  if (!far()) b.tube([[0, -0.012, 0.075], [0, -0.044, 0.06], [0, -0.046, 0.02], [0, -0.012, 0.005]], 0.0055, 4);
  b.use('#59636f', METAL).tube([[0, 0.03, 0.0], [0, 0.062, -0.016], [0, 0.066, -0.034]], [0.01, 0.009, 0.005], 5);
  b.use('#6f7a88', METAL);
  along(b, 0.034, () => b.lathe([[0.0195, 0.06], [0.0165, 0.56]], 8));
  worn(b);
  along(b, 0.034, () => b.lathe([[0.02, 0.535], [0.0235, 0.565], [0.011, 0.568]], 8));
  for (const z of far() ? [0.3] : [0.16, 0.28, 0.4]) { old(b); along(b, 0.02, () => b.lathe([[0.035, z], [0.034, z + 0.018], [0.016, z + 0.02]], 8)); }
  b.use('#b5632f', METAL);
  along(b, 0.092, () => b.lathe(far() ? [[0.019, -0.04], [0.021, 0.2], [0, 0.202]] : [[0, -0.045], [0.02, -0.045], [0.014, -0.012], [0.014, 0.15], [0.024, 0.17], [0.024, 0.2]], 8));
  b.use('#8ecbe0', METAL);
  along(b, 0.092, () => b.lathe([[0.02, 0.196], [0, 0.202]], 8));
  if (!far()) for (const z of [0.015, 0.125]) b.use('#474d56', METAL).move(0, 0.066, z, () => b.box(0.011, 0.034, 0.014, { bevel: 0, middle: true }));
  token(b, 0.01, 0.46);
}, 0);
/** La longue carabine de chasse : crosse de teck, canon chromé à ailettes, une grosse lunette. */
const shot5 = piece(9235, (b) => {
  gloss('#fbf1dd')(b);
  b.move(0, 0.05, 0.06, () => b.box(0.05, 0.06, 0.22, { bevel: 0.014, middle: true }));
  dyed(b).move(0, 0.05, 0.065, () => b.box(0.058, 0.03, 0.17, { bevel: 0, middle: true }));
  gloss('#454c57')(b);
  b.move(0, -0.006, -0.006, () => b.pitch(0.24, () => b.box(0.034, 0.09, 0.044, { bevel: 0.01, middle: true })));
  b.turn(-Math.PI / 2, () => {
    gloss('#b0753f')(b);
    b.slab([[-0.045, 0.076], [-0.18, 0.07], [-0.184, -0.04], [-0.12, -0.026], [-0.045, 0.026]], 0.038);
    gloss('#e8b13c')(b);
    b.slab([[-0.18, 0.074], [-0.196, 0.068], [-0.198, -0.038], [-0.184, -0.044]], 0.042);
  });
  along(b, 0.05, () => {
    gloss('#b0753f')(b);
    b.lathe(far() ? [[0.03, 0.165], [0.026, 0.33]] : [[0.024, 0.165], [0.033, 0.175], [0.028, 0.32], [0.02, 0.33]], 9);
    for (let k = 0; k < (far() ? 1 : 3); k++) { gloss(CHROME[k])(b); b.lathe([[0.0165, 0.32 + k * 0.08], [0.0165, far() ? 0.56 : 0.4 + k * 0.08]], 8); }
    if (!far()) for (const z of [0.38, 0.41, 0.44]) { gloss(CHROME[0])(b); b.lathe([[0.016, z], [0.03, z + 0.006], [0.016, z + 0.012]], 9); }
    gloss('#8fd3c0')(b);
    b.lathe([[0.018, 0.54], [0.036, 0.59], [0.022, 0.592], [0.01, 0.57]], 9);
  });
  along(b, 0.125, () => {
    gloss('#2f7a86')(b);
    b.lathe(far() ? [[0.028, -0.06], [0.022, 0.1], [0.038, 0.18]] : [[0.03, -0.066], [0.03, -0.024], [0.021, 0], [0.021, 0.11], [0.038, 0.14], [0.038, 0.186]], 10);
    b.use('#c8f3f6', { ...GLAZE, glow: 1 }).lathe([[0.034, 0.18], [0, 0.188]], 10);
  });
  for (const z of [0.01, 0.09]) { old(b); b.move(0, 0.092, z, () => b.box(0.02, 0.03, 0.022, { bevel: 0, middle: true })); }
  gloss('#e8b13c')(b);
  b.move(0, -0.012, 0.105, () => b.pitch(-0.22, () => b.box(0.034, 0.08, 0.05, { bevel: 0.006, middle: true })));
  token(b, 0.02, 0.49);
}, 0);
/** Un long fusil-tige, deux branches de lumière ouvertes comme un arc. */
const shot6 = glazed(9236, (b) => {
  honey(b);
  b.tube([[0, 0.026, 0.006], [0, -0.012, -0.004], [0, -0.05, -0.02]], [0.013, 0.015, 0.012], 6);
  b.size(0.62, 1, 1, () => {
    clay(b);
    b.tube([[0, 0.036, 0.07], [0, 0.034, 0.0], [0, 0.018, -0.1], [0, 0.0, -0.18]], [0.02, 0.022, 0.02, 0.038], 8);
    team(b);
    b.tube([[0, 0.0, -0.177], [0, -0.001, -0.194], [0, -0.001, -0.195]], [0.04, 0.037, 0], 8);
  });
  along(b, 0.036, () => {
    crystal(b);
    b.lathe([[0.01, 0.05], [0.036, 0.085], [0.037, 0.125], [0.01, 0.2]], 5, { smooth: false });
    clay(b);
    b.lathe(far() ? [[0.017, 0.19], [0.009, 0.54]] : [[0.012, 0.18], [0.0175, 0.2], [0.013, 0.36], [0.009, 0.54]], 8);
    team(b);
    b.lathe(far() ? [[0.022, 0.22], [0.018, 0.29]] : [[0.015, 0.216], [0.022, 0.222], [0.019, 0.284], [0.013, 0.29]], 8);
    beam(b);
    b.move(0, 0.56, 0, () => b.lathe([[0.01, -0.02], [0.017, 0], [0, 0.05]], 6));
  });
  // Les deux branches.
  for (const s of SIDES) {
    const limb = curve(far() ? 3 : 6, [0, 0.036, 0.4], [s * 0.1, 0.04, 0.43], [s * 0.18, 0.045, 0.34], [s * 0.2, 0.05, 0.22]);
    clay(b);
    b.tube(limb, limb.map((_, k) => lerp(0.018, 0.007, k / (limb.length - 1))), 6);
    worn(b);
    b.tube([limb[1], limb[1].map((v, i) => lerp(v, limb[2][i], 0.4)) as unknown as Vec3], 0.021, 6);
    b.use('#cffff6', { ...GLAZE, glow: 2 }).tube([limb[limb.length - 1], [0, 0.05, 0.1]], 0.0045, 3);
    crystal(b);
    b.move(...limb[limb.length - 1], () => b.ball(0.016, 0.022, 0.016, { detail: 0 }));
  }
}, 0.1);

/** Ce qu'elle noue à une arme ordinaire : un anneau d'or, deux plumes, un croc. Le long de y. */
const charm = piece(9241, (b) => {
  old(b);
  b.lathe(far() ? [[0.03, -0.012], [0.03, 0.012]] : [[0.022, -0.014], [0.032, -0.01], [0.032, 0.01], [0.022, 0.014]], 9);
  for (const [s, long] of [[-0.3, 0.17], [0.24, 0.2]] as const) b.move(0, -0.004, -0.028, () => b.pitch(Math.PI + 0.24, () => b.roll(s, () => plume(b, long, 0.026, s < 0 ? team : (c) => void c.use(CREAM, STILL), (c) => void c.use('#4a3327', STILL)))));
  b.use(BONE, STILL).move(0, -0.03, 0.032, () => b.pitch(Math.PI - 0.15, () => blade(b, [[-0.012, 0.012, 0.01], [0.06, 0, 0]])));
}, 0);

const every = (what: string, all: readonly Make[]): Record<string, Make> => Object.fromEntries(all.map((make, k) => [`hunt:${what}@${k + 1}`, make]));
export const HUNT: Record<string, Make> = {
  ...every('hat', [hat1, hat2, hat3, hat4, hat5, hat6]),
  ...every('flow', [flow1, flow2, flow3, flow4, flow5, flow6]),
  ...every('worn', [worn1, worn2, worn3, worn4, worn5, worn6]),
  ...every('shot', [shot1, bow(false), shot3, shot4, shot5, shot6]),
  'hunt:shot:drawn@2': bow(true),
  'hunt:charm': charm,
};
