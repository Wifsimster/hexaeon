import { cup, dab, far, FLAT, lock, place, ramp, round, SIDES, stalk, stem, TAU } from '../fauna/craft.ts';
import { foliage, GREEN_FLORA } from '../flora/green.ts';
import { type Vec3 } from '../lib/engine/math.ts';
import { mix } from '../lib/engine/mesh.ts';
import { add, eye, Giant, grain, leg, pipe, rooted, shag, sod, tuft, upon } from './kit.ts';
import { hoof } from './meadow.ts';

/** Le cerf de la forêt : un corps d'écorce, un manteau de mousse, et des bois qui sont deux vraies branches. */

const BARK = ['#6e4b32', '#573a28', '#83603f', '#442c1f'] as const;
const MOSS = ['#567a30', '#6a913a', '#45662a', '#7f9f46'] as const;
/** Le lichen barbu, gris-vert. */
const BEARD = ['#a9b98a', '#8fa571', '#bfcaa2', '#7d9460'] as const;

const BODY = round([
  [-0.98, 1.22, 0, 0], [-0.9, 1.22, 0.24, 0.24, 0.24], [-0.66, 1.22, 0.39, 0.36, 0.36], [-0.28, 1.2, 0.41, 0.37, 0.38],
  [0.1, 1.18, 0.43, 0.4, 0.45], [0.46, 1.2, 0.42, 0.43, 0.5], [0.74, 1.24, 0.31, 0.36, 0.42], [0.88, 1.26, 0, 0],
], [[0.45, 1.4, 0.24, 0.6, 0.05], [-0.62, 1.6, 0.24, 0.6, 0.05]]);
const NECK = pipe([[1.2, 0.5, 0, 0], [1.24, 0.56, 0.3, 0.4], [1.42, 0.72, 0.245, 0.31], [1.66, 0.86, 0.175, 0.215], [1.88, 0.95, 0.145, 0.17], [2.02, 1.0, 0.12, 0.13], [2.06, 1.02, 0, 0]]);
const SKULL = round([
  [-0.17, 0.0, 0, 0], [-0.12, 0.0, 0.12, 0.13, 0.14], [0.02, 0.02, 0.165, 0.155, 0.16], [0.18, -0.01, 0.138, 0.125, 0.125],
  [0.36, -0.055, 0.092, 0.085, 0.075], [0.5, -0.085, 0.088, 0.075, 0.062], [0.575, -0.09, 0.066, 0.055, 0.045], [0.605, -0.09, 0, 0],
], [[0.11, 0.95, 0.07, 0.35, 0.02]]);
const CHIN = round([[-0.02, 0, 0, 0], [0.03, 0, 0.07, 0.04, 0.06], [0.2, -0.005, 0.066, 0.035, 0.045], [0.34, 0.0, 0.062, 0.03, 0.035], [0.39, 0.0, 0, 0]]);

/** Une branche maîtresse, ses fourches, et la grosseur de chacune : le côté droit, la nuque à l'origine. */
const BEAM: readonly Vec3[] = [[0.075, 0.13, -0.03], [0.17, 0.32, -0.14], [0.36, 0.56, -0.25], [0.56, 0.84, -0.22], [0.64, 1.12, -0.1], [0.58, 1.34, 0.04]];
const TINES: ReadonlyArray<readonly [number, readonly Vec3[], number, number]> = [
  // d'où elle part sur la branche, son fil, sa grosseur, la taille de son bouquet
  [0.1, [[0.12, 0.21, -0.07], [0.17, 0.3, 0.12], [0.19, 0.46, 0.3], [0.17, 0.62, 0.36]], 0.03, 0.12],
  [0.36, [[0.3, 0.47, -0.22], [0.42, 0.58, -0.06], [0.52, 0.76, 0.12], [0.55, 0.92, 0.2]], 0.03, 0.15],
  [0.5, [[0.44, 0.67, -0.25], [0.66, 0.72, -0.34], [0.86, 0.84, -0.36], [0.95, 0.98, -0.32]], 0.028, 0.16],
  [0.72, [[0.6, 0.98, -0.18], [0.76, 1.14, -0.24], [0.84, 1.32, -0.3]], 0.024, 0.13],
  [0.78, [[0.62, 1.04, -0.14], [0.46, 1.2, -0.24], [0.4, 1.38, -0.28]], 0.022, 0.12],
];

const hide = (p: Vec3): string => {
  const g = grain(p, 16, 2);
  const rib = Math.sin((p[0] * 34 + p[2] * 9) + g * 2) * 0.5 + 0.5;
  return mix(mix(BARK[1], BARK[0], rib), BARK[3], Math.max(0, -g) * 0.5);
};
const down = (k: number, out = 0.2) => (_: unknown, s: number): Vec3 => [s * out, -1, k];

export const stag = (): Giant => {
  const b = new Giant(4201, 0.5);
  b.joint('trunk', [0, 1.2, 0], () => {
    b.skin(BODY, (p, a) => mix(hide(p), MOSS[2], Math.max(0, Math.min(1, Math.cos(a) * 0.9 + 0.35 + grain(p, 8) * 0.5)) * 0.8), { sides: 26, steps: 3 });
    shag(b, BODY, [-0.88, 0.72], [1.05, 1.7], 42, down(-0.35), 0.19, 0.14, MOSS, 0.3);
    shag(b, BODY, [-0.3, 0.78], [1.9, 3.0], 22, down(-0.15, 0.05), 0.26, 0.09, BEARD, 0.12);
    shag(b, BODY, [0.4, 0.84], [0.9, 2.2], 16, down(-0.1, 0.15), 0.24, 0.13, [...MOSS, BEARD[1]], 0.3);
    sod(b, BODY, { from: 1.2, to: 6.1, thick: 0.07, lumps: 0.7, cols: 18, rows: 28, seed: 5, soil: ['#4b3423', '#33241a'], reach: (u, s) => 1.12 + 0.15 * Math.sin(u * 8 + s * 2) });
    const top = (at: number, a: number) => upon(BODY, at, a, 0.06);
    // De gros coussins de mousse, plus clairs.
    const cushions = far() ? 7 : 22;
    for (let k = 0; k < cushions; k++) {
      const s = top(-0.76 + ((k + 0.5) / cushions) * 1.42, (((k * 0.618034) % 1) - 0.5) * 2.1);
      const r = 0.08 + 0.05 * ((k * 5) % 3) * 0.6;
      rooted(b, s, k, () => b.use(MOSS[k % 4], { vary: 0.08, snow: 1 }).ball(r * 1.3, r * 0.55, r, { detail: far() ? 0 : 1, flat: true, rough: 0.1, under: 0.7 }), { sink: 0.015 });
    }
    for (let k = 0; k < (far() ? 9 : 26); k++) tuft(b, top(-0.76 + ((k + 0.5) / (far() ? 9 : 26)) * 1.4, (((k * 0.7548) % 1) - 0.5) * 2.0), 4, 0.09);
    const grown = [
      ['fern', 0.42, 0.62, 0.62, 0.7], ['fern', -0.3, -0.72, 0.6, 0.7], ['fern', -0.62, 0.45, 0.55, 0.7], ['mushrooms', 0.1, 0.72, 0.6, 0.25],
      ['foxglove', 0.02, -0.5, 0.6, 0.6], ['sapling1', -0.36, 0.12, 0.72, 0.5], ['mushrooms', -0.72, -0.35, 0.5, 0.25], ['fern', 0.5, -0.55, 0.5, 0.7],
    ] as const;
    grown.forEach(([name, at, a, size, much], k) => {
      const s = top(at, a);
      b.joint('plant', s.p, () => rooted(b, s, k * 2.3, () => b.graft(GREEN_FLORA[name](), { tint: name === 'fern' ? '#4f8a40' : '#57a645' }), { size, up: 0.55 }), much, (k * 0.37) % 1);
    });

    b.joint('neck', [0, 1.3, 0.62], () => {
      b.skin(NECK, (p, a) => mix(hide(p), MOSS[2], Math.max(0, Math.min(1, -Math.cos(a) * 0.9 + 0.25 + grain(p, 9) * 0.5)) * 0.85), { sides: 18, steps: 3 });
      // Une crinière de mousse sur la nuque, une barbe de lichen sous la gorge.
      shag(b, NECK, [1.3, 1.98], [1.9, 3.1], 34, (_, s) => [s * 0.25, -0.9, -0.55], 0.2, 0.14, MOSS, 0.5);
      shag(b, NECK, [1.34, 1.96], [0.0, 1.0], 40, (_, s) => [s * 0.12, -1, 0.12], 0.32, 0.1, [...BEARD, MOSS[2]], 0.22);
      b.joint('head', [0, 1.98, 0.98], () => b.move(0, 2.05, 1.02, () => b.pitch(0.34, () => {
        b.skin(SKULL, (p, a) => {
          if (p[2] > 0.5) return ramp([[0.5, '#4a3226'], [0.56, '#241815']], p[2]);
          return mix(mix(BARK[2], BARK[0], 0.4 + 0.4 * grain(p, 15)), Math.cos(a) < -0.3 ? BEARD[1] : MOSS[2], Math.max(0, Math.cos(a) < -0.3 ? 0.45 : 0.55 - p[2] * 2.2));
        }, { sides: 18, steps: 3 });
        // Une étoile de lichen clair sur le front, la mousse entre les bois.
        shag(b, SKULL, [-0.14, 0.12], [0, 0.9], 16, (_, s) => [s * 0.3, 0.1, 1], 0.13, 0.09, MOSS, 0.6);
        for (const s of SIDES) {
          dab(b.use('#120b0a', FLAT), place(SKULL, 0.565, s * 0.95), 0.019, 1.3, 7);
          b.use('#1c1210', FLAT).tube([0.3, 0.42, 0.52, 0.575].map((z) => add(place(SKULL, z, s * 1.95).p, [s * 0.003, 0, 0])), 0.006, 4);
          b.joint('ear', [s * 0.13, 0.08, -0.07], () => b.move(s * 0.13, 0.08, -0.07, () => b.turn(s * 0.45, () => b.roll(-s * 1.15, () => cup(0.3, 0.17, BARK[0], '#b9a07c', BARK[1], BEARD[2])(b)))), s, s > 0 ? 0.15 : 0.65);
          eye(b, s, [0.137, 0.052, 0.13], 0.04, { yaw: 1.05, up: 0.1, iris: '#9fc43f', lid: BARK[0], ring: '#3a281d', pupil: 'bar' });
          const side = (line: readonly Vec3[]): Vec3[] => line.map(([x, y, z]) => [x * s, y, z]);
          const wood = (u: number, a: number): string => mix(mix(BARK[0], BARK[2], Math.sin(a * 3 + u * 9) * 0.5 + 0.5), BARK[3], u * 0.25);
          stem(b, side(BEAM), (u, a) => 0.058 * (1 - u * 0.78) * (1 + 0.12 * Math.sin(a * 3 + u * 9)), wood, { around: 8, steps: 3, finish: { snow: 0.5 } });
          const lobes: Array<readonly [number, number, number, number, number]> = [];
          TINES.forEach(([, line, r, puff]) => {
            stem(b, side(line), (u) => r * (1 - u * 0.75), wood, { around: 6, steps: 2, finish: { snow: 0.5 } });
            // Un bouquet n'est pas une boule : une nappe, un étage au-dessus, une retombée.
            const [x, y, z] = side(line)[line.length - 1];
            const [u, v, w] = side(line)[line.length - 2];
            lobes.push([x, y + puff * 0.3, z, puff * 1.05, 0.58], [x + (x - u) * 0.35 - 0.03, y + puff * 0.8, z + (z - w) * 0.3, puff * 0.66, 0.7], [(x + u) / 2 + s * 0.05, (y + v) / 2 + puff * 0.42, (z + w) / 2 - 0.05, puff * 0.62, 0.62]);
          });
          const [x, y, z] = side(BEAM)[BEAM.length - 1];
          lobes.push([x, y + 0.03, z, 0.18, 0.6], [x - s * 0.1, y + 0.15, z + 0.04, 0.12, 0.75], [x + s * 0.13, y - 0.02, z - 0.08, 0.12, 0.65], [s * 0.6, 1.16, -0.1, 0.11, 0.7]);
          foliage(b, lobes, { seed: 4210 + s, leaves: far() ? 230 : 760, size: 0.1, sway: 0.1, hues: ['#2c5227', '#457f35', '#7db043'], tint: 0, fine: 0.3 });
          // La mousse gagne le dessus de la branche ; du lichen y pend.
          const beam = side(BEAM);
          for (let k = 0; k < (far() ? 3 : 9); k++) {
            const u = 0.08 + k * 0.1;
            const j = Math.min(beam.length - 2, Math.floor(u * (beam.length - 1)));
            const f = u * (beam.length - 1) - j;
            const p: Vec3 = [0, 1, 2].map((i) => beam[j][i] + (beam[j + 1][i] - beam[j][i]) * f) as unknown as Vec3;
            b.use(MOSS[k % 4], { vary: 0.08, snow: 1 }).move(p[0], p[1] + 0.035, p[2] - 0.02, () => b.ball(0.055 - u * 0.02, 0.024, 0.05, { detail: 0, flat: true, rough: 0.12, under: 0.7 }));
            if (k % 2 === 0) for (const o of [-0.3, 0.4]) lock(b, { p: add(p, [o * 0.05, -0.03, 0]), n: [s * o, 0, 1] }, [o * 0.3, -1, 0.1], 0.2 + 0.05 * (k % 3), 0.05, BEARD[k % 4], 0.05);
          }
        }
        // Un nid, à la fourche du bois droit, et ses trois œufs.
        b.move(0.5, 0.78, -0.24, () => {
          for (let k = 0; k < (far() ? 1 : 3); k++) b.use(['#8a6a42', '#a5834f', '#70522f'][k], { vary: 0.12, snow: 0.8 }).move(0, k * 0.022, 0, () => b.turn(k * 0.9, () => b.lathe([[0.045 + k * 0.012, 0], [0.085 + k * 0.012, 0.022], [0.07 + k * 0.008, 0.045], [0.02, 0.018]], 9, { rough: 0.12 })));
          if (!far()) for (let k = 0; k < 3; k++) b.use('#8fd0d8', { vary: 0.03, snow: 0 }).move(Math.sin(k * 2.1) * 0.03, 0.065, Math.cos(k * 2.1) * 0.03, () => b.ball(0.022, 0.028, 0.022, { detail: 1 }));
        });
        b.joint('jaw', [0, -0.075, 0.1], () => b.move(0, -0.11, 0.15, () => {
          b.skin(CHIN, (p) => (p[2] > 0.27 ? '#33241d' : BARK[0]), { sides: 10, steps: 2 });
          b.use('#7a3a3c', FLAT).move(0, 0.028, 0.18, () => b.box(0.075, 0.012, 0.3, { bevel: 0.004 }));
          for (let k = 0; k < (far() ? 5 : 16); k++) {
            const [u, s] = [k / (far() ? 5 : 16), k % 2 ? 1 : -1];
            lock(b, place(CHIN, 0.0 + u * 0.32, Math.PI - s * (0.1 + ((k * 0.618) % 1) * 0.9)), [s * 0.08, -1, -0.4], 0.28 - Math.abs(u - 0.6) * 0.2, 0.06 * (far() ? 1.8 : 1), BEARD[k % 4], 0.08);
          }
        }));
      })));
    });

    for (const s of SIDES) {
      const fore = [[0.27, 1.12, 0.48], [0.28, 0.64, 0.6], [0.27, 0.17, 0.48]] as const;
      const shank = (y: number, p: Vec3): string => mix(ramp([[0.12, '#2f2018'], [0.4, BARK[3]], [0.62, BARK[1]], [0.9, BARK[0]]], y), MOSS[2], Math.max(0, grain(p, 11, 4)) * 0.7);
      leg(b, s, s > 0 ? 0.25 : 0.75, fore, {
        thigh: () => b.move(s * 0.27, 0, 0, () => {
          const form = stalk([[1.36, 0.46, 0, 0], [1.26, 0.46, 0.13, 0.2], [1.02, 0.5, 0.155, 0.21], [0.8, 0.565, 0.105, 0.13], [0.64, 0.605, 0.082, 0.092], [0.55, 0.595, 0.062, 0.07]]);
          b.skin(form, (p) => shank(p[1], p), { sides: 13, steps: 2 });
          for (let k = 0; k < (far() ? 6 : 22); k++) lock(b, place(form, 1.16 - ((k * 0.618) % 1) * 0.42, k * 2.4), [0, -1, -0.1], 0.17, 0.11 * (far() ? 2 : 1), MOSS[k % 4], 0.35);
        }),
        shin: () => b.move(s * 0.275, 0, 0, () => {
          b.skin(stalk([[0.72, 0.6, 0, 0], [0.67, 0.61, 0.078, 0.088], [0.56, 0.59, 0.07, 0.078], [0.36, 0.53, 0.052, 0.06], [0.2, 0.485, 0.064, 0.074], [0.12, 0.48, 0.055, 0.066]]), (p) => shank(p[1], p), { sides: 11, steps: 2 });
          b.use(MOSS[1], { vary: 0.08, snow: 1 }).move(0, 0.68, 0.66, () => b.ball(0.06, 0.05, 0.035, { detail: 0, flat: true, rough: 0.12 }));
        }),
        foot: () => hoof(b, [s * 0.27, 0.17, 0.48], 0.082, '#33261c', BARK[3]),
      });
      const hind = [[0.26, 1.16, -0.62], [0.28, 0.6, -0.84], [0.28, 0.17, -0.68]] as const;
      leg(b, s, s > 0 ? 0 : 0.5, hind, {
        thigh: () => b.move(s * 0.26, 0, 0, () => {
          const form = stalk([[1.46, -0.62, 0, 0], [1.36, -0.62, 0.13, 0.22], [1.12, -0.58, 0.17, 0.28], [0.88, -0.66, 0.12, 0.19], [0.68, -0.79, 0.074, 0.1], [0.55, -0.84, 0.062, 0.072]]);
          b.skin(form, (p) => shank(p[1], p), { sides: 14, steps: 2 });
          for (let k = 0; k < (far() ? 6 : 22); k++) lock(b, place(form, 1.3 - ((k * 0.618) % 1) * 0.42, k * 2.4), [0, -1, -0.25], 0.18, 0.12 * (far() ? 2 : 1), MOSS[k % 4], 0.35);
        }),
        shin: () => b.move(s * 0.28, 0, 0, () => b.skin(stalk([[0.68, -0.84, 0, 0], [0.63, -0.85, 0.062, 0.088], [0.52, -0.83, 0.058, 0.074], [0.34, -0.75, 0.05, 0.058], [0.2, -0.685, 0.064, 0.074], [0.12, -0.68, 0.055, 0.066]]), (p) => shank(p[1], p), { sides: 11, steps: 2 })),
        foot: () => hoof(b, [s * 0.28, 0.17, -0.68], 0.08, '#33261c', BARK[3]),
      });
    }
    b.joint('tail', [0, 1.36, -0.9], () => {
      for (let k = 0; k < (far() ? 4 : 12); k++) {
        const a = (k / 12) * TAU;
        lock(b, { p: [Math.sin(a) * 0.03, 1.38, -0.92], n: [Math.sin(a), 0.2, -0.6 + Math.cos(a) * 0.5] }, [Math.sin(a) * 0.35, -1, -0.25], 0.26, 0.1, [...MOSS, BEARD[2]][k % 5], 0.35);
      }
    }, 0, 0.3);
  });
  return b;
};
