import { AQUA } from '../epochs.ts';
import { blade, BONE, BRONZE, cheeks, CORD, CREAM, DARK, DOME, far, LEATHER, round, SHINE, STILL, TEAM } from '../folk.ts';
import { mail, ostrich } from '../folk/medieval.ts';
import { curve, forth, piece, polar, wheel } from '../folk/riders.ts';
import { jewel, petal, piece as glazed, seam } from '../folk/stars.ts';
import { clamp, lerp, type Vec3 } from '../lib/engine/math.ts';
import type { Builder } from '../lib/engine/mesh.ts';
import { beam, clasp, clay, cloak, crown, crystal, dyed, fangs, fur, GLAZE, honey, lace, laurel, light, METAL, old, patch, plume, ribbon, ringed, ruff, SIDES, TAU, worn, type Make, type Paint } from './kit.ts';

/**
 * Qui est sorti vivant de trois batailles : un cimier plus haut que tous les autres, une grande cape déchirée et recousue, des
 * trophées, et une lame que l'on reconnaît de loin. La cape de fourrure devient laine, broderie, manteau d'officier, blouson,
 * puis voile de lumière.
 */

const BEAR = ['#6b4a33', '#8a6244', '#543824', '#a07a58'] as const;
const IVORY = '#f7ecd2';
const STEEL = '#93a1b0';
const PALE = '#dfe8ee';
const SOOT = '#2d2a2c';
const CRIMSON = '#a83a34';
const CHROME = ['#e2ecf1', '#7b8fa0', '#b9c7d0'] as const;
const ivory: Paint = (b) => void b.use(IVORY, { vary: 0.03, snow: 0.1 });
const team: Paint = (b) => void dyed(b);
const shade: Paint = (b) => void dyed(b, '#d6cbc2');
const gloss = (color: string): Paint => (b) => void b.use(color, { vary: 0.012, snow: 0 });

// ------------------------------------------------------- les coiffes

/** Un cimier : des touffes hautes, serrées, du front à la nuque. `high` donne leur hauteur le long de l'arc. */
function ridge(b: Builder, n: number, [from, to]: readonly [number, number], high: (f: number) => number, wide: number, paint: (k: number) => void, base = 0.2): void {
  const m = far() ? Math.ceil(n * 0.6) : n;
  for (let k = 0; k < m; k++) {
    const f = (k + 0.5) / m;
    const a = lerp(from, to, f);
    const step = ((to - from) / m) * 0.25;
    b.move(0, Math.sin(a) * base, Math.cos(a) * (base + 0.03), () => b.pitch(Math.PI / 2 - a, () => {
      paint(k);
      b.box(wide, high(f), step * 0.96, { bevel: 0.007, taper: 1.0, taperZ: 1.0 + (high(f) / 0.23) * 1.06 });
    }));
  }
}

/** Un casque de cuir et d'os ; un grand éventail de plumes, et deux défenses. */
const hat1 = piece(9101, (b) => {
  crown(b, () => {
    b.use('#8a5a38', { vary: 0.02, snow: 0.2 }).lathe(DOME, 16);
    for (const a of [-0.62, 0.62]) b.turn(a, () => b.use(BRONZE, STILL).tube(Array.from({ length: far() ? 5 : 9 }, (_, k): Vec3 => { const e = 0.16 + (k / (far() ? 4 : 8)) * (Math.PI - 0.32); return [0, Math.sin(e) * 0.21 + 0.003, Math.cos(e) * 0.254]; }), 0.016, 5));
    laurel(b);
    // Le porte-plumes : un cimier de fourrure rase, puis l'éventail.
    // En travers, d'une oreille à l'autre : de face comme d'en haut, on ne voit qu'elles.
    b.turn(Math.PI / 2, () => {
      b.use(BEAR[0], { vary: 0.05, snow: 0.2 }).tube(Array.from({ length: 7 }, (_, k): Vec3 => { const e = 0.5 + (k / 6) * (Math.PI - 1); return [0, Math.sin(e) * 0.216, Math.cos(e) * 0.25]; }), [0.02, 0.034, 0.04, 0.042, 0.04, 0.034, 0.02], 6);
      const n = far() ? 7 : 11;
      for (let k = 0; k < n; k++) {
        const e = lerp(0.55, Math.PI - 0.55, k / (n - 1));
        const tall = 0.33 + Math.sin(e) ** 3 * 0.17;
        b.move(0, Math.sin(e) * 0.215, Math.cos(e) * 0.24, () => b.pitch(Math.PI / 2 - e, () => b.turn(Math.PI / 2, () => plume(b, tall, (far() ? 0.07 : 0.05), k % 2 ? team : ivory, k % 2 ? ivory : (c) => void c.use('#4a3327', STILL)))));
      }
    });
    // Les défenses d'un vieux sanglier, qui remontent de chaque côté du front.
    for (const s of SIDES) b.use(IVORY, { vary: 0.03, snow: 0 }).tube([[s * 0.13, 0.05, 0.232], [s * 0.185, 0.045, 0.275], [s * 0.25, 0.09, 0.275], [s * 0.272, 0.165, 0.235]], [0.026, 0.024, 0.017, 0.002], 6);
  });
  cheeks(b, LEATHER);
}, 0.25);

/** Le casque d'or à joues longues, un cimier sur sa tige, deux fois plus haut que celui des autres, et sa queue de crin. */
const hat2 = piece(9102, (b) => {
  crown(b, () => {
    b.use('#dc9c40', { vary: 0.02, snow: 0.2 }).lathe(DOME, 18);
    b.use(SHINE, STILL).lathe([[0.252, 0.03], [0.264, 0.036], [0.262, 0.05], [0.248, 0.054]], 18);
    laurel(b);
    // L'arête du front, et deux volutes repoussées.
    b.use(SHINE, STILL).tube([[0, 0.02, 0.262], [0, 0.1, 0.238], [0, 0.16, 0.188]], [0.02, 0.014, 0.008], 5);
    if (!far()) for (const s of SIDES) b.tube([[s * 0.05, 0.07, 0.246], [s * 0.12, 0.115, 0.2], [s * 0.17, 0.09, 0.178], [s * 0.15, 0.062, 0.2]], [0.007, 0.009, 0.008, 0.004], 4);
    // La tige, et la gouttière qui porte le crin.
    for (const s of SIDES) b.use(BRONZE, STILL).tube([[s * 0.07, 0.18, -0.01], [s * 0.08, 0.27, -0.012]], [0.03, 0.02], 7);
    // En travers, d'une oreille à l'autre : celui d'un chef.
    b.move(0, 0.06, -0.012, () => b.turn(Math.PI / 2, () => {
      ridge(b, 13, [0.3, Math.PI - 0.3], (f) => 0.17 + Math.sin(f * Math.PI) * 0.11, 0.075, (k) => void (k % 3 === 1 ? dyed(b) : b.use(k % 3 ? '#fff3d8' : '#f1ddb4', { vary: 0.02, snow: 0.1 })), 0.232);
      b.use(SHINE, STILL).tube(Array.from({ length: far() ? 6 : 12 }, (_, k): Vec3 => { const a = lerp(0.26, Math.PI - 0.26, k / (far() ? 5 : 11)); return [0, Math.sin(a) * 0.228, Math.cos(a) * 0.262]; }), 0.023, 5);
    }));
    // La queue descend jusqu'au milieu du dos.
    const tail = [[0, 0.02, -0.33], [0, -0.09, -0.4], [0, -0.21, -0.4], [0, -0.33, -0.35]] as const;
    for (const [x, r, c] of far() ? [[0, 0.06, '#ffffff']] as const : [[-0.026, 0.034, '#e2d8cd'], [0.026, 0.034, '#e2d8cd'], [0, 0.045, '#ffffff']] as const) dyed(b, c).tube(tail.map(([, y, z], k): Vec3 => [x * (1 + k * 0.4), y - (x ? 0 : k * 0.012), z]), [r, r * 1.2, r, 0.004], 7);
  });
  // Les longues joues, un liseré clair.
  for (const s of SIDES) b.move(s * 0.216, 0.14, 0.07, () => b.turn(s * -0.42, () => b.roll(s * -0.24, () => {
    b.use('#dc9c40', STILL).box(0.022, 0.21, 0.12, { bevel: 0.009, middle: true, taperZ: 1.2 });
    if (!far()) b.use(SHINE, STILL).move(s * 0.012, -0.01, 0, () => b.box(0.008, 0.13, 0.05, { bevel: 0.003, middle: true, taperZ: 1.4 }));
  })));
}, 0.25);

/** Un casque de tournoi : une couronne d'étoffe, et deux grandes ailes dressées. */
const hat3 = piece(9103, (b) => {
  crown(b, () => {
    b.use(STEEL, { vary: 0.02, snow: 0.2 }).lathe([[0.25, -0.02], [0.256, 0.03], [0.244, 0.09], [0.2, 0.155], [0.12, 0.2], [0, 0.214]], 18);
    worn(b);
    b.tube(Array.from({ length: far() ? 5 : 8 }, (_, k): Vec3 => { const e = 0.12 + (k / (far() ? 4 : 7)) * 1.4; return [0, Math.sin(e) * 0.208 + 0.004, Math.cos(e) * 0.256]; }), 0.015, 5);
    laurel(b);
    // Le tortil, deux couleurs tordues ensemble.
    round(far() ? 6 : 10, (a, k) => void (k % 2 ? b.use(CREAM, STILL) : dyed(b)).tube([polar(a - 0.34, 0.176, 0.128), polar(a, 0.192, 0.152), polar(a + 0.34, 0.15, 0.194)], [0.018, 0.033, 0.018], 5));
    old(b);
    b.lathe(far() ? [[0.07, 0.19], [0.05, 0.25], [0, 0.26]] : [[0.08, 0.185], [0.06, 0.2], [0.046, 0.235], [0.056, 0.25], [0.03, 0.275], [0, 0.29]], 10);
    // Les ailes : trois rangs de plumes sur un bras doré.
    for (const s of SIDES) b.move(s * 0.12, 0.17, -0.02, () => b.turn(s * -0.3, () => b.roll(s * -0.42, () => b.size(1.3, 1.25, 1.3, () => {
      worn(b);
      b.tube([[0, -0.03, 0], [s * 0.05, 0.1, -0.015], [s * 0.06, 0.21, -0.03], [s * 0.025, 0.31, -0.045]], [0.024, 0.022, 0.017, 0.01], 6);
      const n = far() ? 5 : 8;
      for (let k = 0; k < n; k++) {
        const f = k / (n - 1);
        const foot: Vec3 = [s * (0.01 + 0.05 * Math.sin(f * 2.4)), lerp(0.02, 0.29, f), -0.02 - f * 0.03];
        const lean = s * lerp(-1.75, -0.16, f ** 0.85);
        b.move(...foot, () => b.roll(lean, () => {
          const long = lerp(0.13, 0.25, Math.sin(f * 2.2));
          const w = far() ? 0.055 : 0.036;
          b.use(k % 2 ? '#fff4dc' : '#ecd9b2', { vary: 0.02, snow: 0.1 });
          blade(b, [[0, 0.012, 0.008], [long * 0.4, w, 0.012], [long * 0.78, w * 0.8, 0.008]]);
          team(b);
          blade(b, [[long * 0.78, w * 0.8, 0.008], [long, 0, 0]]);
        }));
        if (!far() && k < n - 1) b.move(foot[0], foot[1] + 0.012, foot[2] + 0.014, () => b.roll(lean * 0.92, () => {
          worn(b);
          blade(b, [[0, 0.012, 0.006], [0.05, 0.026, 0.008], [0.1, 0, 0]], [1]);
        }));
      }
    }))));
  });
  // Un camail doré, court, sur la nuque.
  mail(b, [[0.232, 0.02], [0.262, 0.12], [0.262, 0.26]], 15, 5, ['#8b97a4', '#76828f'], 1.15, TAU - 1.15);
  lace3(b);
}, 0.25);
const lace3 = (b: Builder): void => {
  old(b);
  b.tube(Array.from({ length: far() ? 7 : 13 }, (_, k) => polar(lerp(1.15, TAU - 1.15, k / (far() ? 6 : 12)), 0.24, 0.018)), 0.014, 4);
};

/** Le bicorne porté en travers, son galon, et un plumet plus haut que lui. */
const hat4 = piece(9104, (b) => {
  crown(b, () => {
    b.use(SOOT, STILL).lathe([[0.236, -0.03], [0.25, -0.02], [0.244, 0.03], [0.205, 0.098], [0.12, 0.15], [0, 0.172]], 18);
    laurel(b);
    // Deux ailes relevées, pincées aux bouts, presque jointes en haut.
    const n = far() ? 8 : 14;
    const brimmed = (f: number, z: number, up: number): Vec3 => {
      const u = f * 2 - 1;
      const k = 1 - Math.abs(u) ** 2.2;
      return [u * 0.4, lerp(0.02 + 0.03 * u * u, 0.06 + 0.21 * k ** 0.55, up), z * (lerp(0.262, 0.07, up) * k ** 0.5 + 0.014)];
    };
    for (const z of SIDES) for (let k = 0; k < n; k++) {
      const [p, q] = [k / n, (k + 1) / n];
      for (const [lo, hi, paint] of [[0, 0.8, team], [0.8, 1, worn]] as const) {
        const quad = [brimmed(p, z, lo), brimmed(q, z, lo), brimmed(q, z, hi), brimmed(p, z, hi)];
        paint(b);
        b.face(z > 0 ? quad : quad.reverse(), k % 2 ? 1 : 0.95);
        if (hi === 1) shade(b);
        else b.use(SOOT, STILL);
        b.face((z > 0 ? [brimmed(p, z, hi), brimmed(q, z, hi), brimmed(q, z, lo), brimmed(p, z, lo)] : [brimmed(p, z, lo), brimmed(q, z, lo), brimmed(q, z, hi), brimmed(p, z, hi)]).map(([x, y, d]): Vec3 => [x, y, d - z * 0.008]), 0.8);
      }
    }
    // La cocarde, sa ganse, et le plumet.
    b.move(0.05, 0.15, 0.19, () => b.pitch(-0.62, () => forth(b, () => {
      dyed(b).lathe([[0.052, 0], [0.05, 0.01], [0.034, 0.012]], 12);
      b.use(CREAM, STILL).lathe([[0.036, 0.009], [0.034, 0.017], [0.018, 0.018]], 12);
      old(b);
      b.lathe([[0.02, 0.014], [0, 0.026]], 8);
    })));
    if (!far()) for (const s of SIDES) { old(b); b.move(s * 0.385, 0.045, 0, () => b.lathe([[0.02, -0.085], [0.011, -0.03], [0.022, -0.012], [0, 0.02]], 6)); }
    const paths: ReadonlyArray<readonly [number, number, Paint]> = [[0, 0.1, team], [0.7, 0.082, (c) => void c.use(CREAM, STILL)], [-0.7, 0.082, shade]];
    for (const [turn, wide, paint] of far() ? paths.slice(0, 2) : paths) ostrich(b, curve(far() ? 4 : 9, [0.05, 0.2, 0.15], [0.05 + turn * 0.03, 0.42, 0.24], [0.04 + turn * 0.12, 0.66, 0.1], [0.02 + turn * 0.16, 0.6, -0.12]), wide, turn, () => paint(b));
  }, -0.16);
}, 0.25);

/** Un casque de pilote ; un haut aileron chromé, un feu au bout, et deux autres qui s'ouvrent de chaque côté. */
const hat5 = piece(9105, (b) => {
  crown(b, () => {
    dyed(b).lathe(far() ? [[0.25, -0.02], [0.24, 0.09], [0.14, 0.18], [0, 0.206]] : [[0.25, -0.03], [0.256, 0.01], [0.246, 0.08], [0.206, 0.144], [0.13, 0.188], [0.05, 0.204], [0, 0.206]], 20);
    // Deux bandes crème courent du front à la nuque.
    if (!far()) for (const x of [-0.09, 0.09]) b.use('#fbf1dd', GLAZE).tube(Array.from({ length: 9 }, (_, k): Vec3 => { const e = 0.24 + (k / 8) * (Math.PI - 0.48); const s = Math.sqrt(1 - (x / 0.256) ** 2); return [x, Math.sin(e) * 0.206 * s, Math.cos(e) * 0.256 * s]; }), 0.012, 4);
    laurel(b);
    // Les ailerons d'une voiture de rêve.
    const fin = (z: number, tall: number, long: number, tip: Paint, sides: readonly string[] = CHROME): void => void b.move(0, 0, z, () => b.turn(Math.PI / 2, () => {
      const rows = [[0, long, 0.03], [tall * 0.45, long * 0.72, 0.024], [tall * 0.8, long * 0.46, 0.017], [tall, long * 0.3, 0.011]] as const;
      for (let k = 1; k < rows.length; k++) {
        const [[y0, l0, w0], [y1, l1, w1]] = [rows[k - 1], rows[k]];
        // Le haut file vers l'arrière.
        const at = (y: number, l: number, w: number): Vec3[] => { const back = (y / tall) ** 1.5 * 0.12; return [[back - l * 0.35, y, 0], [back + l * 0.1, y, w], [back + l * 0.65, y, 0], [back + l * 0.1, y, -w]]; };
        const [p, q] = [at(y0, l0, w0), at(y1, l1, w1)];
        for (let s = 0; s < 4; s++) { (k === 3 ? tip : gloss(sides[(s + k) % 3]))(b); b.face([p[s], p[(s + 1) % 4], q[(s + 1) % 4], q[s]]); }
        if (k === 3) { tip(b); b.face([q[0], q[1], q[2], q[3]]); }
      }
    }));
    const lamp: Paint = (c) => void c.use('#ff8a5a', { ...GLAZE, glow: 2 });
    fin(0.02, 0.5, 0.2, lamp);
    // Les deux autres s'ouvrent de chaque côté, comme à l'arrière d'une belle auto.
    for (const s of SIDES) b.move(s * 0.125, 0.12, -0.03, () => b.turn(s * (Math.PI / 2) - s * 0.25, () => b.pitch(0.3, () => b.turn(Math.PI, () => b.size(1.7, 1, 1, () => fin(0, 0.42, 0.26, lamp, ['#fff4da', '#f3cf6e', '#ffe7ad']))))));
    b.use('#fbf1dd', GLAZE).tube(Array.from({ length: far() ? 5 : 9 }, (_, k): Vec3 => { const e = 0.62 + (k / (far() ? 4 : 8)) * 2.1; return [0, Math.sin(e) * 0.2, Math.cos(e) * 0.25]; }), 0.034, 6);
    // Les lunettes relevées, verres dorés.
    for (const s of SIDES) b.turn(s * 0.36, () => b.move(0, 0.074, 0.246, () => b.pitch(-0.32, () => forth(b, () => {
      gloss(CHROME[2])(b);
      b.lathe(far() ? [[0.06, -0.01], [0.05, 0.026]] : [[0.06, -0.012], [0.062, 0.012], [0.052, 0.026], [0.046, 0.016]], 12);
      gloss('#f0b95a')(b);
      b.lathe([[0.049, 0.014], [0, 0.026]], 12);
    }))));
  }, -0.14);
  // Des oreillettes de cuir doublées de mouton.
  for (const s of SIDES) b.move(s * 0.226, 0.17, 0.0, () => b.roll(-s * (Math.PI / 2 + 0.12), () => {
    b.use('#f3e4c6', { vary: 0.03, snow: 0 }).lathe(far() ? [[0.078, -0.004], [0.064, 0.022]] : [[0.07, -0.014], [0.082, 0.0], [0.076, 0.016], [0.06, 0.022]], 11);
    b.use('#8a4f2e', STILL).lathe(far() ? [[0.062, 0.016], [0, 0.044]] : [[0.064, 0.016], [0.058, 0.034], [0.03, 0.044], [0, 0.046]], 11);
  }));
}, 0.25);

/** Une corolle, et d'une tempe à l'autre une crête de cristaux qui montent. */
const hat6 = glazed(9106, (b) => {
  crown(b, () => {
    dyed(b);
    wheel(b, [[0.25, -0.02], [0.257, 0.03], [0.243, 0.095], [0.2, 0.158], [0.12, 0.2], [0, 0.214]], 20);
    laurel(b);
    for (const s of SIDES) for (const [a, tall] of [[0.95, 0.2], [1.62, 0.27], [2.3, 0.22]] as const) petal(b, s * a, [[0.25, 0.03, 0.06], [0.288, tall * 0.4, 0.092], [0.3, tall * 0.72, 0.07], [0.282, tall, 0]], clay, clay, { nv: 4, nu: 3, thick: 0.01, vein: light });
    const n = far() ? 5 : 9;
    b.turn(Math.PI / 2, () => {
      for (let k = 0; k < n; k++) {
        const e = lerp(0.6, Math.PI - 0.6, k / (n - 1));
        const tall = 0.24 + 0.26 * Math.sin(e) ** 2.5;
        b.move(0, Math.sin(e) * 0.2, Math.cos(e) * 0.22, () => b.pitch((Math.PI / 2 - e) * 0.95, () => b.turn(Math.PI / 2, () => {
          (k % 2 ? beam : crystal)(b);
          blade(b, [[0, 0.03, 0.02], [tall * 0.42, far() ? 0.062 : 0.046, 0.026], [tall, 0, 0]]);
          if (far()) return;
          worn(b);
          b.move(0, 0.01, 0, () => b.lathe([[0.034, 0], [0.026, 0.026]], 6));
        })));
      }
    });
  }, -0.16);
  for (const s of SIDES) petal(b, s * 1.36, [[0.238, 0.26, 0.055], [0.258, 0.16, 0.05], [0.236, 0.05, 0]], clay, shade, { nv: 3, nu: 2 });
}, 0.25);

// ------------------------------------------------------- les capes

/** Une peau d'ours sur un cuir teint, les pattes au bord. */
const flow1 = piece(9111, (b) => {
  const at = cloak(b, { long: 0.33, wide: [0.142, 0.33], open: [1.42, 1.12], cols: 12, rows: 4, fold: 0.016, torn: 0.1 }, (v) => void (v > 0.86 ? dyed(b, '#e7dcd1') : dyed(b)), (c) => void c.use('#ecd3a0', STILL));
  // Des rangs de poils, du bas vers le haut ; le cuir teint paraît dessous.
  for (const [v, n, long] of [[0.42, 15, 0.12], [0.24, 14, 0.13], [0.06, 13, 0.13]] as const) fur(b, n, BEAR, long, 0.058, (_, f) => {
    const p = at(f * 12, v, 0.006);
    const a = (1 - 2 * f) * 1.2;
    return [p, [Math.sin(a) * 0.28, -1, -Math.cos(a) * 0.34], [Math.sin(a), 0.4, -Math.cos(a)]];
  });
  // Un zigzag peint, et les griffes aux deux coins.
  if (!far()) for (let i = 1; i < 11; i++) b.use(CREAM, STILL).face([at(i, i % 2 ? 0.86 : 0.76, 0.006), at(i + 1, i % 2 ? 0.76 : 0.86, 0.006), at(i + 1, i % 2 ? 0.7 : 0.8, 0.006), at(i, i % 2 ? 0.8 : 0.7, 0.006)]);
  patch(b, at, [3, 5], [0.86, 1.02], (c) => void c.use('#b07b48', STILL), DARK);
  for (const i of [0.6, 11.4]) {
    const [x, y, z] = at(i, 0.95, 0.01);
    b.use(BEAR[1], { vary: 0.03, snow: 0.2 }).tube([at(i, 0.5, 0.008), [x, y, z], [x * 1.04, y - 0.07, z - 0.02]], [0.034, 0.038, 0.034], 7);
    for (const d of [-1, 0, 1]) b.use(IVORY, STILL).move(x * 1.04 + d * 0.02, y - 0.09, z - 0.026, () => b.pitch(Math.PI + 0.2, () => blade(b, [[-0.006, 0.009, 0.008], [0.04, 0, 0]])));
  }
});
/** La laine épaisse, une grecque claire, des pièces à gros points. */
const flow2 = piece(9112, (b) => {
  const at = cloak(b, { long: 0.36, wide: [0.142, 0.345], open: [1.42, 1.1], cols: 14, rows: 6, fold: 0.026, torn: 0.062 }, (v, i) => void dyed(b, i % 4 === 1 ? '#efe6dc' : '#ffffff'), (c) => void c.use('#f6e3b8', STILL));
  const cream: Paint = (c) => void c.use(CREAM, STILL);
  lace(b, at, 14, 0.83, 0.87, cream);
  lace(b, at, 14, 0.62, 0.65, cream);
  if (!far()) for (let i = 0; i < 14; i++) {
    cream(b);
    const [lo, hi] = i % 2 ? [0.68, 0.72] : [0.76, 0.8];
    b.face([at(i, hi, 0.005), at(i + 1, hi, 0.005), at(i + 1, lo, 0.005), at(i, lo, 0.005)]);
    b.face([at(i + 0.72, 0.8, 0.0055), at(i + 1, 0.8, 0.0055), at(i + 1, 0.68, 0.0055), at(i + 0.72, 0.68, 0.0055)]);
  }
  patch(b, at, [2, 5], [0.34, 0.56], (c) => void c.use('#8f5a3a', STILL));
  patch(b, at, [9, 11], [0.86, 1.02], (c) => void c.use('#c9a15c', STILL), DARK);
  patch(b, at, [8, 10], [0.14, 0.3], shade);
});
/** L'étoffe brodée d'or, doublée d'ivoire, une bande d'hermine en haut. */
const flow3 = piece(9113, (b) => {
  const at = cloak(b, { long: 0.375, wide: [0.142, 0.365], open: [1.44, 1.12], cols: 14, rows: 6, fold: 0.03, torn: 0.055 }, (v, i) => void dyed(b, i % 2 ? '#ffffff' : '#ebe1d8'), (c) => void c.use('#f3dfb4', STILL));
  lace(b, at, 14, 0.88, 0.97, old);
  lace(b, at, 14, 0.8, 0.815, worn);
  if (!far()) {
    // Un semis de losanges, et des feuilles dans le galon.
    for (const [v, shift] of [[0.34, 0], [0.5, 1], [0.66, 0]] as const) for (let i = 1 + shift; i < 14; i += 2) {
      worn(b);
      const [p, h] = [i, 0.036];
      b.face([at(p, v + h, 0.007), at(p + 0.34, v, 0.007), at(p, v - h, 0.007), at(p - 0.34, v, 0.007)]);
    }
    for (let i = 0; i < 14; i++) { worn(b); b.face([at(i + 0.12, 0.925, 0.009), at(i + 0.5, 0.95, 0.009), at(i + 0.88, 0.925, 0.009), at(i + 0.5, 0.9, 0.009)]); }
  }
  patch(b, at, [3, 6], [0.56, 0.8], (c) => void c.use('#efe0c0', STILL), '#7c4a2b');
  patch(b, at, [10, 12], [0.26, 0.44], (c) => void c.use('#7f6a86', STILL));
});
/** Le manteau d'officier : la pèlerine, la martingale à boutons d'or, deux pans fendus, un galon au bord. */
const flow4 = piece(9114, (b) => {
  const at = cloak(b, { long: 0.375, wide: [0.142, 0.34], open: [1.4, 1.12], cols: 12, rows: 5, fold: 0.018, torn: 0.035 }, (v, i) => void dyed(b, i % 2 ? '#ffffff' : '#ebe1d8'), (c) => void c.use('#f7e2ac', STILL));
  lace(b, at, 12, 0.88, 0.94, old);
  // La fente du dos montre la doublure.
  b.use(CRIMSON, STILL).face([at(5.62, 1, 0.012), at(6.38, 1, 0.012), at(6, 0.56, 0.008)], 0.8);
  if (!far()) for (const s of SIDES) { worn(b); b.face([at(6 + (s > 0 ? 0.38 : -0.46), 1, 0.014), at(6 + (s > 0 ? 0.46 : -0.38), 1, 0.014), at(6 + s * 0.04 + 0.03, 0.55, 0.01), at(6 + s * 0.04 - 0.03, 0.55, 0.01)]); }
  patch(b, at, [2, 4], [0.62, 0.8], (c) => void c.use('#5d6470', STILL));
  patch(b, at, [9, 11], [0.68, 0.84], shade);
  // La pèlerine, par-dessus.
  b.move(0, 0.016, -0.004, () => {
    const at = cloak(b, { long: 0.17, wide: [0.142, 0.262], open: [1.5, 1.34], cols: 12, rows: 3, fold: 0.012 }, (v, i) => void dyed(b, i % 2 ? '#f3eae2' : '#dfd4ca'), shade);
    lace(b, at, 12, 0.84, 1.0, old, 0.006);
    if (!far()) lace(b, at, 12, 0.74, 0.79, worn, 0.006);
  });
  // La martingale, et ses deux boutons.
  b.use('#ffffff', TEAM).move(0, -0.235, -0.182, () => b.pitch(0.42, () => b.box(0.15, 0.036, 0.018, { bevel: 0.005, middle: true })));
  for (const x of [-0.05, 0.05]) b.move(x, -0.232, -0.193, () => b.pitch(-Math.PI / 2 + 0.42, () => { worn(b); b.lathe([[0.017, 0], [0, 0.012]], 8); }));
});
/** Un blouson de cuir jeté sur les épaules : le col de mouton, les manches vides, des écussons, et un bord côtelé. */
const flow5 = piece(9115, (b) => {
  const hide = '#9a5a34';
  const at = cloak(b, { long: 0.3, wide: [0.148, 0.262], open: [1.46, 1.3], cols: 12, rows: 4, fold: 0.009 }, (v, i) => void (Math.abs(i - 5.5) < (far() ? 1.6 : 2.9) && v > 0.2 ? dyed(b) : b.use(hide, { vary: 0.03, snow: 0.1 })), (c) => void c.use('#f0dfbd', STILL));
  lace(b, at, 12, 0.3, 0.36, gloss('#fbf1dd'));
  // Le bord côtelé resserre le bas.
  b.move(0, -0.29, 0, () => cloak(b, { long: 0.06, wide: [0.27, 0.236], open: [1.3, 1.34], cols: 24, rows: 1, fold: 0.006 }, (_, i) => void b.use(i % 2 ? '#3f434c' : '#565b66', STILL), (c) => void c.use('#3f434c', STILL)));
  // Des écussons : des ronds, des bandes, une aile. Pas une lettre, pas un emblème.
  const badge = (i: number, v: number, draw: () => void): void => {
    const [x, y, z] = at(i, v, 0.006);
    b.move(x, y, z, () => b.turn(Math.PI - (1 - (2 * i) / 12) * 1.36, () => b.pitch(-0.3, draw)));
  };
  const disc = (r: number, rows: ReadonlyArray<readonly [number, Paint]>): void => void forth(b, () => rows.forEach(([f, paint], k) => { paint(b); b.lathe([[r * f, k * 0.004], [0, 0.004 + k * 0.004]], 12); }));
  badge(6, 0.6, () => disc(0.052, [[1, gloss('#fbf1dd')], [0.8, team], [0.42, gloss('#e8b13c')]]));
  if (!far()) {
    badge(6, 0.6, () => { for (const s of SIDES) for (const k of [0, 1, 2]) { worn(b); b.move(s * 0.05, 0.012 - k * 0.013, 0.004, () => b.roll(-s * (1.5 + k * 0.14), () => blade(b, [[0, 0.006, 0.004], [0.04, 0.009, 0.004], [0.075 - k * 0.014, 0, 0]], [1]))); } });
    badge(2.2, 0.66, () => disc(0.032, [[1, gloss('#8fd3c0')], [0.6, gloss('#2f7a86')]]));
    badge(9.8, 0.62, () => { for (const [k, c] of ['#e8b13c', '#fbf1dd', '#c8483c'].entries()) { gloss(c)(b); b.move(0, 0.018 - k * 0.02, 0.003, () => b.box(0.062, 0.015, 0.006, { bevel: 0, middle: true })); } });
  }
  patch(b, at, [3, 5], [0.8, 0.98], (c) => void c.use('#c98a52', STILL), DARK);
  // Les manches pendent, vides.
  for (const s of SIDES) {
    const path: Vec3[] = [[s * 0.176, 0.0, 0.075], [s * 0.262, -0.055, 0.03], [s * 0.292, -0.18, -0.025], [s * 0.284, -0.285, -0.05]];
    b.use(hide, { vary: 0.03, snow: 0.1 }).tube(path, [0.06, 0.066, 0.056, 0.05], 8);
    dyed(b).tube([[s * 0.29, -0.13, -0.004], [s * 0.293, -0.168, -0.019]], 0.0625, 8);
    b.use('#565b66', STILL).tube([[s * 0.284, -0.28, -0.049], [s * 0.281, -0.325, -0.058]], [0.052, 0.045], 8);
    b.use('#2c2f36', STILL).move(s * 0.281, -0.3255, -0.058, () => b.lathe([[0, 0], [0.04, 0.002]], 8));
  }
});
/** Le voile de lumière : cinq longs pétales, leurs bords allumés, et ce qui s'en détache. */
const flow6 = glazed(9116, (b) => {
  b.move(0, 0, 0.1, () => {
    const all = far() ? [-0.9, 0, 0.9] : [-1.12, -0.56, 0, 0.56, 1.12];
    for (const [k, a] of all.entries()) {
      const mid = 1 - Math.abs(a) * 0.22;
      const w = far() ? 0.16 : 0.105;
      petal(b, Math.PI + a, [[0.142, 0.03, w * 0.62], [0.2, -0.08 * mid, w * 0.92], [0.262, -0.2 * mid, w], [0.31, -0.31 * mid, w * 0.72], [0.352, -0.4 * mid, 0]], k % 2 ? (c) => void dyed(c, '#f1e8df') : team, k % 2 ? beam : clay, { nu: 3, nv: 6, thick: 0.006, tip: k % 2 ? light : undefined, from: 0.8 });
      if (far()) continue;
      const edge = (s: number): Vec3[] => [[0.146, 0.026], [0.206, -0.08 * mid], [0.268, -0.2 * mid], [0.314, -0.31 * mid], [0.354, -0.398 * mid]].map(([r, y], j) => polar(Math.PI + a + s * [0.44, 0.43, 0.36, 0.21, 0][j] * (w / 0.105), r, y));
      for (const s of SIDES) seam(b, edge(s), light, 0.0055);
    }
  });
});

// ------------------------------------------------------- les trophées

/** Un trophée suspendu à la hanche, à cet angle. */
const hung = (b: Builder, a: number, r: number, y: number, draw: () => void): Builder => b.move(...polar(a, r, y), () => b.turn(a, draw));

const worn1 = piece(9121, (b) => {
  ruff(b, BEAR, 0.112, 0.25, 0.105, 3, 15);
  fangs(b, 9, 0.088, 0.142, 1.25);
  // Trois pointes de lance prises à d'autres, et une corne.
  for (const [a, c] of [[-0.95, '#7f8c98'], [-1.2, SHINE], [-1.45, '#7f8c98']] as const) hung(b, a, 0.166, 0.045, () => {
    b.use(CORD, STILL).tube([[0, 0.02, 0], [0, -0.03, 0.012]], 0.005, 3);
    b.use(c, STILL).move(0, -0.03, 0.014, () => b.pitch(Math.PI, () => blade(b, [[-0.01, 0.01, 0.007], [0.022, 0.022, 0.01], [0.082, 0, 0]])));
  });
  clasped(b);
});
const clasped = (b: Builder, r = 0.03): void => { for (const s of SIDES) b.move(s * 0.108, 0.205, 0.108, () => b.turn(s * 0.5, () => b.pitch(-0.5, () => clasp(b, r)))); };
const worn2 = piece(9122, (b) => {
  // Le bord de la cape fait le tour du cou, roulé.
  dyed(b).lathe(far() ? [[0.158, 0.196], [0.1, 0.262]] : [[0.15, 0.19], [0.166, 0.204], [0.152, 0.236], [0.112, 0.264], [0.086, 0.262]], 16);
  b.use(CREAM, STILL).lathe(far() ? [[0.17, 0.192], [0.166, 0.208]] : [[0.162, 0.186], [0.172, 0.194], [0.166, 0.208]], 16);
  // Des phalères : une par combat gagné, sur deux sangles croisées.
  for (const s of SIDES) b.use(LEATHER, STILL).tube([[s * 0.13, 0.186, 0.112], [s * 0.05, 0.12, 0.158], [-s * 0.06, 0.045, 0.162]], 0.0115, 5);
  for (const [x, y, r] of [[0, 0.098, 0.04], [0.074, 0.142, 0.027], [-0.074, 0.142, 0.027], [0.058, 0.052, 0.024], [-0.058, 0.052, 0.024]] as const) b.move(x, y, 0.166 - Math.abs(x) * 0.22, () => b.turn(x * 3.2, () => clasp(b, r)));
  hung(b, -1.25, 0.17, 0.03, () => {
    // Un petit casque ennemi, pendu par son cimier.
    b.use('#a2683a', STILL).move(0, -0.07, 0.02, () => { b.lathe([[0.034, 0], [0.036, 0.02], [0.024, 0.045], [0, 0.054]], 9); b.use(DARK, STILL).lathe([[0, 0.004], [0.031, 0.001]], 8); });
    b.use(CORD, STILL).tube([[0, 0.02, 0], [0, -0.02, 0.02]], 0.005, 3);
  });
  clasped(b);
});
const worn3 = piece(9123, (b) => {
  // L'hermine : un col blanc moucheté.
  ruff(b, ['#fdf8ee', '#f3ead8', '#fffdf7'], 0.112, 0.252, 0.1, 3, 15);
  if (!far()) ringed(b, 13, 0.176, 0.194, () => { b.use('#2d2624', STILL).pitch(0.5, () => b.pitch(Math.PI, () => blade(b, [[-0.012, 0.006, 0.004], [0.026, 0.008, 0.005], [0.044, 0, 0]]))); }, 0.1, 0.1 + TAU);
  // La chaîne d'or, ses plaques, et l'éclat d'une épée brisée au bout.
  const chain = (f: number): Vec3 => { const a = (f - 0.5) * 2.7; return [Math.sin(a) * 0.15, 0.2 - Math.cos(a * 0.62) ** 2 * 0.1, 0.045 + Math.cos(a * 0.8) * 0.132]; };
  const n = far() ? 5 : 9;
  for (let k = 0; k <= n; k++) { (k % 2 ? worn : old)(b); b.move(...chain(k / n), () => b.turn((k / n - 0.5) * 2.0, () => b.roll(Math.PI / 4, () => b.box(0.03, 0.03, 0.012, { bevel: 0.004, middle: true })))); }
  b.use(PALE, METAL).move(0, 0.078, 0.18, () => b.pitch(Math.PI - 0.12, () => blade(b, [[0, 0.018, 0.008], [0.04, 0.016, 0.008], [0.062, 0.006, 0.004]])));
  // Un gantelet pris au dernier tournoi.
  hung(b, -1.22, 0.176, 0.03, () => {
    b.use('#b9c3cc', METAL).move(0, -0.045, 0.02, () => { b.lathe([[0.02, -0.03], [0.026, 0.0], [0.036, 0.04]], 8); b.box(0.034, 0.03, 0.022, { bevel: 0.004, middle: true }); });
    if (!far()) for (const x of [-0.012, 0, 0.012]) b.move(x, -0.098, 0.02, () => b.box(0.009, 0.036, 0.014, { bevel: 0, middle: true }));
  });
  clasped(b, 0.034);
});
const worn4 = piece(9124, (b) => {
  // Un col droit, à double galon.
  dyed(b).lathe(far() ? [[0.106, 0.2], [0.108, 0.27]] : [[0.12, 0.196], [0.106, 0.214], [0.108, 0.262], [0.096, 0.272]], 14);
  old(b);
  b.lathe(far() ? [[0.114, 0.256], [0.112, 0.274]] : [[0.108, 0.25], [0.115, 0.254], [0.113, 0.27], [0.1, 0.278]], 14);
  // Les épaulettes : un plateau d'or, un bourrelet, des franges.
  for (const s of SIDES) b.move(s * 0.176, 0.226, 0, () => b.roll(-s * 0.34, () => {
    old(b);
    b.size(1.1, 1, 0.92, () => b.lathe(far() ? [[0.088, 0], [0, 0.03]] : [[0.084, -0.008], [0.092, 0.004], [0.078, 0.02], [0.06, 0.018], [0, 0.026]], 14));
    worn(b);
    b.tube(Array.from({ length: far() ? 7 : 13 }, (_, k): Vec3 => { const a = (k / (far() ? 6 : 12)) * TAU; return [Math.sin(a) * 0.096, 0.002, Math.cos(a) * 0.084]; }), 0.0135, 5);
    const m = far() ? 7 : 15;
    round(m, (a, k) => { (k % 2 ? worn : old)(b); b.move(Math.sin(a) * 0.098, -0.004, Math.cos(a) * 0.086, () => b.turn(a, () => b.pitch(Math.PI - 0.16, () => blade(b, [[0, 0.013 * (15 / m), 0.007], [0.05, 0.015 * (15 / m), 0.007], [0.056, 0, 0]])))); }, s > 0 ? 0.1 : Math.PI + 0.1, (s > 0 ? 0.1 : Math.PI + 0.1) + Math.PI);
  }));
  // Les aiguillettes, de l'épaule à la boutonnière.
  for (const low of far() ? [0.1] : [0.075, 0.1, 0.125]) { worn(b); b.tube([[-0.142, 0.21, 0.07], [-0.11, low + 0.04, 0.148], [-0.05, low, 0.172], [0.0, low + 0.045, 0.168]], 0.0075, 4); }
  // Les médailles, chacune à son ruban.
  const ribbons = ['#c8483c', '#3f6db0', '#5f9a45', '#e8b13c'] as const;
  for (let k = 0; k < (far() ? 2 : 4); k++) b.move(0.036 + k * 0.03, 0.152 - k * 0.003, 0.172 - k * 0.014, () => b.turn(0.2 + k * 0.17, () => {
    b.use(ribbons[k], STILL).box(0.023, 0.04, 0.008, { bevel: 0, middle: true });
    if (!far()) b.use(CREAM, STILL).box(0.007, 0.041, 0.0095, { bevel: 0, middle: true });
    b.move(0, -0.036, 0.003, () => clasp(b, 0.0155));
  }));
  // La ceinture large, son nœud.
  b.use(CRIMSON, STILL).lathe(far() ? [[0.17, 0.028], [0.168, 0.066]] : [[0.162, 0.026], [0.173, 0.03], [0.171, 0.064], [0.16, 0.07]], 16);
  hung(b, 1.1, 0.172, 0.04, () => { for (const x of [-0.014, 0.014]) b.use(CRIMSON, STILL).move(x, 0, 0.006, () => b.pitch(Math.PI - 0.12, () => b.roll(x * 6, () => blade(b, [[0, 0.012, 0.007], [0.07, 0.021, 0.007], [0.1, 0.014, 0.004]])))); });
});
const worn5 = piece(9125, (b) => {
  // Le grand col de mouton, ouvert.
  const wool = ['#fbeed3', '#f0dfbd', '#fff7e6'] as const;
  b.use(wool[1], { vary: 0.03, snow: 0.1 }).tube(Array.from({ length: far() ? 7 : 13 }, (_, k): Vec3 => { const a = 0.55 + (k / (far() ? 6 : 12)) * (TAU - 1.1); return [Math.sin(a) * 0.15, 0.226 + 0.02 * -Math.cos(a), Math.cos(a) * 0.138]; }), [0.03, ...Array.from({ length: far() ? 5 : 11 }, () => 0.05), 0.03], 7);
  ruff(b, wool, 0.13, 0.262, 0.07, 2, 13);
  // Les deux revers descendent jusqu'à la poche.
  for (const s of SIDES) b.use('#9a5a34', { vary: 0.03, snow: 0 }).tube([[s * 0.1, 0.214, 0.128], [s * 0.1, 0.12, 0.158], [s * 0.116, 0.035, 0.158]], [0.032, 0.03, 0.026], 6);
  // Les plaques d'identité, et une bande de couleurs.
  b.use('#b9c7d0', METAL).tube([[-0.06, 0.216, 0.118], [-0.02, 0.13, 0.166], [0.0, 0.112, 0.172], [0.02, 0.13, 0.166], [0.06, 0.216, 0.118]], 0.0048, 3);
  for (const [x, c] of [[-0.01, CHROME[0]], [0.014, CHROME[2]]] as const) b.use(c, METAL).move(x, 0.092, 0.177, () => b.roll(x * 14, () => b.box(0.024, 0.04, 0.006, { bevel: 0.002, middle: true })));
  if (!far()) for (const [k, c] of ['#c8483c', '#e8b13c', '#3f6db0'].entries()) gloss(c)(b.move(0.118, 0.13 - 0.018 * k, 0.186, () => b.turn(0.5, () => { gloss(c)(b); b.box(0.036, 0.014, 0.01, { bevel: 0, middle: true }); })));
  clasped(b, 0.022);
});
const worn6 = glazed(9126, (b) => {
  // Une corolle autour du cou, et trois soleils pris en gage, qui flottent.
  round(7, (a) => petal(b, a, [[0.09, 0.262, 0.05], [0.142, 0.238, 0.07], [0.186, 0.206, 0.056], [0.206, 0.176, 0]], clay, shade, { nv: 3, nu: 3, vein: light }), 0.45, 0.45 + TAU);
  old(b);
  b.lathe([[0.1, 0.256], [0.104, 0.266], [0.088, 0.272]], 16);
  for (const [a, y, r] of [[-0.42, 0.115, 0.024], [0, 0.082, 0.032], [0.42, 0.115, 0.024]] as const) b.move(...polar(a, 0.178, y), () => b.turn(a, () => forth(b, () => jewel(b, r, (c) => void c.use('#ffd27a', { ...GLAZE, glow: 3 }), 12))));
  if (!far()) seam(b, [polar(-0.95, 0.15, 0.18), polar(-0.42, 0.172, 0.125), polar(0, 0.176, 0.1), polar(0.42, 0.172, 0.125), polar(0.95, 0.15, 0.18)], worn, 0.0055);
  honey(b);
  b.lathe(far() ? [[0.158, 0.034], [0.156, 0.062]] : [[0.148, 0.03], [0.16, 0.036], [0.158, 0.06], [0.146, 0.066]], 16);
});

// ------------------------------------------------------- les lames : la main à l'origine, le haut le long de y, le fil vers ±z

const wedge = (b: Builder, draw: () => void): Builder => b.turn(Math.PI / 2, draw);
/** La fusée : du cuir ou de l'étoffe, un pommeau de vieil or. */
function hilt(b: Builder, low: number, high: number, wrap: Paint, r = 0.019): void {
  wrap(b);
  b.tube([[0, low, 0], [0, (low + high) / 2, 0], [0, high, 0]], [r * 0.94, r * 1.1, r * 0.98], 7);
  if (!far()) for (const f of [0.22, 0.5, 0.78]) { old(b); b.move(0, lerp(low, high, f), 0, () => b.lathe([[r, -0.003], [r * 1.24, 0], [r, 0.003]], 7)); }
}
/** Un ruban noué sous la garde. */
const knot = (b: Builder, y: number): void => {
  for (const [s, long] of [[-1, 0.17], [1, 0.13]] as const) ribbon(b, [[0, y, -0.016], [s * 0.02, y - 0.05, -0.05], [s * 0.012, y - 0.1, -0.052], [s * 0.034, y - long, -0.074]], 0.0155, [1, 0, 0.35], () => void dyed(b.use('#ffffff', { ...TEAM, sway: 0.1 })));
};
const blade1 = piece(9131, (b) => {
  wedge(b, () => {
    b.use('#f0bd62', { vary: 0.05, snow: 0 });
    blade(b, [[0.06, 0.034, 0.016], [0.17, 0.034, 0.017], [0.36, 0.068, 0.016], [0.46, 0.058, 0.013], [0.62, 0, 0]]);
    b.use('#c07c32', METAL);
    blade(b, [[0.06, 0.012, 0.0205], [0.36, 0.014, 0.0195], [0.52, 0, 0.0105]]);
    // La garde est un bois de cerf.
    for (const s of SIDES) b.use(BONE, STILL).tube([[0, 0.05, 0], [s * 0.055, 0.05, 0], [s * 0.1, 0.086, 0], [s * 0.112, 0.13, 0]], [0.026, 0.021, 0.014, 0.003], 6);
    hilt(b, -0.07, 0.04, (c) => void dyed(c, '#e0d5ca'));
    old(b);
    b.move(0, -0.086, 0, () => b.ball(0.033, 0.025, 0.029));
  });
  knot(b, 0.03);
}, 0);
const blade2 = piece(9132, (b) => {
  wedge(b, () => {
    b.use('#f6cd74', { vary: 0.04, snow: 0 });
    blade(b, [[0.06, 0.03, 0.013], [0.2, 0.027, 0.013], [0.42, 0.054, 0.013], [0.53, 0.046, 0.011], [0.68, 0, 0]]);
    b.use('#b8702e', METAL);
    blade(b, [[0.07, 0.008, 0.018], [0.42, 0.01, 0.017], [0.58, 0, 0.01]]);
    // La garde : deux volutes, et un soleil au milieu.
    old(b);
    b.move(0, 0.05, 0, () => b.box(0.15, 0.028, 0.038, { bevel: 0.009, middle: true }));
    for (const s of SIDES) b.tube([[s * 0.07, 0.05, 0], [s * 0.106, 0.066, 0], [s * 0.112, 0.1, 0], [s * 0.086, 0.106, 0]], [0.015, 0.015, 0.012, 0.007], 6);
    for (const z of SIDES) b.move(0, 0.052, z * 0.02, () => b.turn(z > 0 ? 0 : Math.PI, () => clasp(b, 0.026)));
    hilt(b, -0.07, 0.038, (c) => void dyed(c, '#e0d5ca'));
    worn(b);
    b.move(0, -0.09, 0, () => b.lathe([[0, -0.022], [0.026, -0.012], [0.032, 0.004], [0.018, 0.022]], 8));
  });
  knot(b, 0.032);
}, 0);
const blade3 = piece(9133, (b) => {
  wedge(b, () => {
    b.use('#eaf1f6', { vary: 0.03, snow: 0 });
    blade(b, [[0.06, 0.04, 0.012], [0.3, 0.037, 0.012], [0.58, 0.03, 0.01], [0.74, 0, 0]]);
    // La gouttière dorée, gravée.
    worn(b);
    blade(b, [[0.06, 0.011, 0.0165], [0.34, 0.009, 0.0152], [0.42, 0, 0.0115]]);
    // La garde en ailes ouvertes.
    old(b);
    b.move(0, 0.052, 0, () => b.box(0.075, 0.036, 0.04, { bevel: 0.009, middle: true }));
    for (const s of SIDES) for (const [k, long] of (far() ? [0.13] : [0.14, 0.115, 0.088]).entries()) b.move(s * 0.03, 0.056 - k * 0.011, 0, () => b.roll(-s * (1.18 + k * 0.24), () => { (k % 2 ? old : worn)(b); blade(b, [[0, 0.013, 0.012], [long * 0.6, 0.017, 0.01], [long, 0, 0]]); }));
    for (const z of SIDES) b.move(0, 0.052, z * 0.021, () => b.turn(z > 0 ? 0 : Math.PI, () => forth(b, () => dyed(b).lathe([[0.016, 0], [0.012, 0.008], [0, 0.011]], 8))));
    hilt(b, -0.1, 0.04, (c) => void dyed(c, '#d8cdc2'));
    worn(b);
    b.move(0, -0.118, 0, () => forth(b, () => b.lathe([[0, -0.021], [0.024, -0.018], [0.036, -0.006], [0.036, 0.006], [0.024, 0.018], [0, 0.021]], 11)));
  });
  knot(b, 0.03);
}, 0);
/** Un sabre courbe : à chaque hauteur, le dos, le fil, la demi-épaisseur. */
function curved(b: Builder, rows: ReadonlyArray<readonly [number, number, number, number]>, back: (k: number) => void, edge: (k: number) => void, keen = 0.4): void {
  for (let k = 1; k < rows.length; k++) {
    const [[y0, d0, e0, t0], [y1, d1, e1, t1]] = [rows[k - 1], rows[k]];
    const [m0, m1] = [lerp(e0, d0, keen), lerp(e1, d1, keen)];
    for (const s of SIDES) {
      const put = (paint: (k: number) => void, pts: Vec3[]): void => {
        const kept = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) > 1e-5);
        paint(k);
        if (kept.length > 2) b.face(s > 0 ? kept : kept.reverse());
      };
      put(back, [[s * t0, y0, m0], [s * t0, y0, d0], [s * t1, y1, d1], [s * t1, y1, m1]]);
      put(edge, [[0, y0, e0], [s * t0, y0, m0], [s * t1, y1, m1], [0, y1, e1]]);
    }
    back(k);
    b.face(t1 ? [[t0, y0, d0], [-t0, y0, d0], [-t1, y1, d1], [t1, y1, d1]] : [[t0, y0, d0], [-t0, y0, d0], [0, y1, d1]]);
  }
}
const blade4 = piece(9134, (b) => {
  // Bleuie et dorée près de la garde, puis l'acier.
  curved(b, [[0.05, -0.026, 0.03, 0.012], [0.18, -0.02, 0.036, 0.012], [0.32, -0.028, 0.034, 0.011], [0.46, -0.056, 0.022, 0.01], [0.57, -0.1, -0.018, 0.008], [0.66, -0.15, -0.15, 0]], (k) => void (k < 2 ? b.use('#3b5688', METAL) : b.use(STEEL, METAL)), (k) => void (k < 2 ? worn(b) : b.use(PALE, METAL)));
  hilt(b, -0.066, 0.045, (c) => void c.use('#efe2c4', STILL));
  old(b);
  b.move(0, 0.052, 0.004, () => b.size(0.66, 1, 1, () => b.lathe(far() ? [[0, -0.006], [0.082, 0], [0, 0.016]] : [[0.022, -0.016], [0.07, -0.013], [0.082, 0.002], [0.07, 0.014], [0, 0.016]], 12)));
  worn(b);
  for (const x of far() ? [0] : [-0.026, 0, 0.026]) b.tube([[x * 0.6, 0.05, 0.07], [x, 0.02, 0.09], [x, -0.03, 0.082], [x * 0.5, -0.066, 0.03], [0, -0.076, 0.0]], 0.009, 4);
  b.move(0, -0.078, -0.008, () => b.ball(0.028, 0.024, 0.03, { detail: far() ? 0 : 1 }));
  // La dragonne, son gland d'or.
  dyed(b).tube([[0, -0.07, 0.02], [0.012, -0.11, 0.05], [0.004, -0.15, 0.052]], 0.0075, 4);
  worn(b);
  b.move(0.004, -0.205, 0.052, () => b.lathe([[0.02, 0], [0.014, 0.03], [0.019, 0.045], [0, 0.058]], 7));
}, 0);
const blade5 = piece(9135, (b) => {
  // Une lame chromée fendue, l'arc électrique entre ses deux moitiés.
  for (const z of SIDES) {
    const rows = [[0.08, 0.012, 0.036, 0.013], [0.3, 0.014, 0.05, 0.013], [0.5, 0.016, 0.046, 0.011], [0.64, 0.02, 0.022, 0.002]] as const;
    for (let k = 1; k < rows.length; k++) for (const s of SIDES) {
      const [[y0, a0, c0, t0], [y1, a1, c1, t1]] = [rows[k - 1], rows[k]];
      const flip = s * z > 0;
      const face = (pts: Vec3[], color: string): void => void b.use(color, METAL).face(flip ? pts : pts.reverse());
      face([[0, y0, z * c0], [s * t0, y0, z * lerp(a0, c0, 0.4)], [s * t1, y1, z * lerp(a1, c1, 0.4)], [0, y1, z * c1]], CHROME[0]);
      face([[s * t0, y0, z * lerp(a0, c0, 0.4)], [0, y0, z * a0], [0, y1, z * a1], [s * t1, y1, z * lerp(a1, c1, 0.4)]], CHROME[1]);
    }
  }
  const spark = Array.from({ length: far() ? 4 : 8 }, (_, k): Vec3 => [k % 2 ? 0.004 : -0.004, 0.1 + (k / (far() ? 3 : 7)) * 0.5, k % 2 ? 0.008 : -0.008]);
  b.use('#9fe8ff', { ...GLAZE, glow: 2 }).tube(spark, 0.0085, 4);
  gloss('#fbf1dd')(b);
  b.move(0, 0.062, 0, () => b.size(0.62, 1, 1, () => b.lathe(far() ? [[0.074, -0.014], [0.05, 0.026]] : [[0.03, -0.022], [0.072, -0.014], [0.078, 0.004], [0.052, 0.028], [0.02, 0.032]], 14)));
  old(b);
  b.move(0, 0.062, 0, () => b.size(0.66, 1, 1, () => b.lathe([[0.079, -0.008], [0.083, 0], [0.077, 0.008]], 14)));
  dyed(b).tube([[0, -0.075, 0], [0, 0.044, 0]], 0.024, 8);
  if (!far()) for (const y of [-0.05, -0.02, 0.01]) gloss('#454c57')(b.move(0, y, 0, () => { gloss('#454c57')(b); b.lathe([[0.0245, -0.006], [0.028, 0], [0.0245, 0.006]], 8); }));
  gloss('#e8b13c')(b);
  b.move(0, -0.092, 0, () => b.ball(0.032, 0.026, 0.032));
  knot(b, 0.02);
}, 0);
const blade6 = glazed(9136, (b) => {
  // Une feuille de lumière, une nervure d'or, deux pétales pour la garde.
  wedge(b, () => {
    crystal(b);
    blade(b, [[0.07, 0.024, 0.014], [0.24, 0.05, 0.016], [0.42, 0.058, 0.014], [0.58, 0.036, 0.009]]);
    beam(b);
    blade(b, [[0.58, 0.036, 0.009], [0.72, 0, 0]]);
    blade(b, [[0.09, 0.007, 0.021], [0.42, 0.009, 0.02], [0.6, 0, 0.011]]);
    for (const s of SIDES) {
      worn(b);
      b.tube([[s * 0.012, 0.07, 0], [s * 0.038, 0.18, 0.01], [s * 0.05, 0.27, 0], [s * 0.074, 0.31, 0]], [0.007, 0.006, 0.005, 0.002], 4);
      clay(b);
      b.tube([[0, 0.055, 0], [s * 0.05, 0.05, 0], [s * 0.1, 0.075, 0], [s * 0.125, 0.125, 0]], [0.027, 0.023, 0.016, 0.002], 7);
    }
    clay(b);
    b.tube([[0, -0.08, 0], [0, -0.02, 0], [0, 0.05, 0]], [0.016, 0.0215, 0.019], 8);
    dyed(b).tube([[0, -0.04, 0], [0, 0.02, 0]], 0.0235, 8);
    for (const z of SIDES) b.move(0, 0.056, z * 0.018, () => b.turn(z > 0 ? 0 : Math.PI, () => forth(b, () => jewel(b, 0.015, (c) => void c.use(AQUA, { ...GLAZE, glow: 3 }), 10))));
    worn(b);
    b.move(0, -0.092, 0, () => b.lathe([[0, -0.026], [0.02, -0.008], [0.022, 0.006], [0.012, 0.018]], 8));
  });
  knot(b, 0.03);
}, 0);

/** Ce qu'elle noue à une arme ordinaire : un anneau d'or, un ruban, une pointe brisée. Le long de y. */
const charm = piece(9141, (b) => {
  old(b);
  b.lathe(far() ? [[0.03, -0.012], [0.03, 0.012]] : [[0.022, -0.014], [0.032, -0.01], [0.032, 0.01], [0.022, 0.014]], 9);
  for (const [s, long] of [[-1, 0.2], [1, 0.15]] as const) ribbon(b, [[0, 0, -0.03], [s * 0.026, -0.05, -0.07], [s * 0.012, -0.11, -0.075], [s * 0.044, -long, -0.1]], 0.02, [1, 0, 0.3], () => void b.use('#ffffff', { ...TEAM, sway: 0.12 }));
  b.use(PALE, METAL).move(0.0, -0.05, -0.036, () => b.pitch(Math.PI + 0.15, () => blade(b, [[-0.02, 0.008, 0.006], [0.012, 0.016, 0.007], [0.05, 0, 0]])));
}, 0);

const every = (what: string, all: readonly Make[]): Record<string, Make> => Object.fromEntries(all.map((make, k) => [`battle:${what}@${k + 1}`, make]));
export const BATTLE: Record<string, Make> = {
  ...every('hat', [hat1, hat2, hat3, hat4, hat5, hat6]),
  ...every('flow', [flow1, flow2, flow3, flow4, flow5, flow6]),
  ...every('worn', [worn1, worn2, worn3, worn4, worn5, worn6]),
  ...every('blade', [blade1, blade2, blade3, blade4, blade5, blade6]),
  'battle:charm': charm,
};
