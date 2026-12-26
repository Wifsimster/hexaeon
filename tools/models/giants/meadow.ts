import { cup, dab, far, FLAT, limb, lock, place, ramp, round, SIDES, stalk, stem, TAU } from '../fauna/craft.ts';
import { GREEN_FLORA } from '../flora/green.ts';
import { type Vec3 } from '../lib/engine/math.ts';
import { mix } from '../lib/engine/mesh.ts';
import { add, eye, Giant, grain, leg, rooted, shag, sod, tuft, upon } from './kit.ts';

/** Le bison de la prairie : son garrot est une butte d'herbe et de fleurs, où pousse un petit pommier. */

const WOOL = ['#4a2d1f', '#5b3826', '#6d452c', '#3b2419'] as const;
const CAPE = ['#7d5030', '#93602f', '#68411f', '#a06f3b'] as const;

const BODY = round([
  [-1.12, 1.0, 0, 0], [-1.04, 1.0, 0.3, 0.28, 0.3], [-0.78, 1.02, 0.47, 0.4, 0.42], [-0.35, 1.04, 0.53, 0.47, 0.47],
  [0.08, 1.07, 0.58, 0.64, 0.52], [0.46, 1.08, 0.62, 0.8, 0.56], [0.78, 1.04, 0.52, 0.66, 0.52], [1.0, 0.98, 0.32, 0.38, 0.36], [1.1, 0.95, 0, 0],
], [[0.42, 1.5, 0.3, 0.6, 0.07], [-0.72, 1.7, 0.26, 0.6, 0.06]]);

/** La tête, la nuque à l'origine, le front bas : le mufle est vers +z. */
const SKULL = round([
  [-0.2, 0.02, 0, 0], [-0.14, 0.02, 0.19, 0.2, 0.2], [0.04, 0.04, 0.26, 0.25, 0.25], [0.24, 0.0, 0.225, 0.21, 0.2],
  [0.44, -0.05, 0.165, 0.15, 0.13], [0.6, -0.07, 0.17, 0.135, 0.11], [0.69, -0.07, 0.13, 0.1, 0.085], [0.73, -0.07, 0, 0],
], [[0.18, 0.9, 0.12, 0.4, 0.03]]);
const CHIN = round([[-0.02, 0, 0, 0], [0.04, 0, 0.11, 0.06, 0.1], [0.24, -0.01, 0.12, 0.055, 0.09], [0.4, 0, 0.115, 0.045, 0.06], [0.47, 0.005, 0, 0]]);

const down = (k: number, out = 0.3) => (_: unknown, s: number): Vec3 => [s * out, -1, k];

export const bison = (): Giant => {
  const b = new Giant(4101, 0.5);
  b.joint('trunk', [0, 1.0, 0], () => {
    b.skin(BODY, (p, a) => {
      const g = grain(p, 7, 3);
      const wool = ramp([[0.5, WOOL[3]], [0.9, WOOL[0]], [1.3, WOOL[1]]], p[1] + g * 0.1);
      return mix(wool, CAPE[0], Math.max(0, Math.min(1, (p[2] - 0.05) * 1.6 + g * 0.3)) * (Math.cos(a) > -0.7 ? 0.75 : 0.3));
    }, { sides: 26, steps: 3 });
    // La toison des épaules et du poitrail, qui pend en rideau.
    shag(b, BODY, [0.02, 0.98], [1.05, 1.75], 34, down(-0.25), 0.26, 0.17, CAPE, 0.34);
    shag(b, BODY, [0.1, 1.0], [1.7, 2.6], 26, down(-0.1, 0.15), 0.3, 0.16, [...WOOL, CAPE[2]], 0.3);
    shag(b, BODY, [-1.0, 0.0], [1.3, 2.0], 22, down(-0.5, 0.2), 0.17, 0.13, WOOL, 0.25);
    // La butte : elle descend sur les flancs, et s'arrête à la nuque.
    sod(b, BODY, { from: 1.35, to: 6.35, thick: 0.075, lumps: 0.6, cols: 20, rows: 30, seed: 2, reach: (u, s) => 1.12 + 0.16 * Math.sin(u * 9 + s) - 0.55 * Math.max(0, u - 0.8) * 5 * 0.5 });
    const top = (at: number, a: number) => upon(BODY, at, a, 0.07);
    for (let k = 0; k < (far() ? 16 : 54); k++) {
      const [u, v] = [(k + 0.5) / (far() ? 16 : 54), (k * 0.618034) % 1];
      tuft(b, top(-0.86 + u * 1.68, (v - 0.5) * 2.1), 5, 0.1 + 0.05 * ((k * 7) % 3));
    }
    // Un bloc de grès sur la croupe, à demi enfoui.
    rooted(b, top(-0.62, 0.42), 0.6, () => b.graft(GREEN_FLORA.moss()), { size: 0.42, sink: 0.05, up: 0.7 });
    const bloom = [
      ['flowers0', 0.5, 0.5, 0.62], ['flowers2', 0.24, -0.66, 0.56], ['flowers3', -0.42, 0.55, 0.6], ['flowers1', -0.5, -0.5, 0.58],
      ['flowers5', 0.62, -0.28, 0.5], ['clover', -0.05, 0.75, 0.55], ['flowers4', -0.82, 0.1, 0.5],
    ] as const;
    bloom.forEach(([name, at, a, size], k) => {
      const s = top(at, a);
      b.joint('plant', s.p, () => rooted(b, s, k * 1.9, () => b.graft(GREEN_FLORA[name](), { tint: '#64ad4a' }), { size, up: 0.6 }), 0.6, (k * 0.37) % 1);
    });
    // Le pommier.
    const foot = top(-0.12, -0.1);
    b.joint('plant', foot.p, () => rooted(b, foot, 0.7, () => {
      b.graft(GREEN_FLORA.oakTrunk0(), { tint: '#ffffff' });
      b.graft(GREEN_FLORA.oak0(), { tint: '#7fc04c' });
      const crown: ReadonlyArray<readonly [number, number, number, number]> = [[0, 1.12, 0, 0.4], [0.44, 0.93, 0.14, 0.29], [0.12, 0.86, 0.45, 0.27], [-0.4, 0.96, 0.25, 0.29], [-0.36, 0.88, -0.26, 0.28], [0.14, 0.92, -0.43, 0.29], [0.1, 1.4, 0.04, 0.26]];
      crown.forEach(([x, y, z, r], k) => {
        for (let j = 0; j < (far() ? 1 : 5); j++) {
          const a = Math.atan2(x, z) + (j - 2) * 0.75 + k;
          const h = [0.1, -0.35, 0.3, -0.15, 0.5][j];
          const w = Math.sqrt(1 - h * h) * r * 1.04;
          b.use(['#d8392b', '#e4552f', '#c92d2a'][(k + j) % 3], { vary: 0.06, snow: 0.2, sway: 0.1 }).move(x + Math.sin(a) * w, y + h * r, z + Math.cos(a) * w, () => b.ball(0.058, 0.054, 0.058, { detail: far() ? 0 : 1, under: 0.75 }));
        }
      });
    }, { size: 0.5, up: 0.85, sink: 0.03 }), 0.35, 0.1);

    b.joint('neck', [0, 1.08, 0.72], () => {
      const NECK = round([[0.62, 1.1, 0, 0], [0.66, 1.1, 0.4, 0.46, 0.44], [0.86, 1.08, 0.36, 0.4, 0.42], [1.06, 1.02, 0.29, 0.3, 0.32], [1.2, 0.99, 0, 0]]);
      b.skin(NECK, (p) => mix(CAPE[2], CAPE[0], 0.5 + 0.5 * grain(p, 9)), { sides: 16, steps: 2 });
      shag(b, NECK, [0.72, 1.12], [0.05, 1.2], 16, (_, s) => [s * 0.5, -0.35, 0.9], 0.24, 0.17, CAPE, 0.5);
      shag(b, NECK, [0.72, 1.1], [1.2, 2.9], 24, down(0.1, 0.15), 0.34, 0.17, [...CAPE, WOOL[1]], 0.3);
      b.joint('head', [0, 1.02, 1.08], () => b.move(0, 1.02, 1.12, () => b.pitch(0.62, () => {
        b.skin(SKULL, (p, a) => {
          const g = grain(p, 14, 5);
          if (p[2] > 0.52) return ramp([[0.52, '#5a3a2a'], [0.6, '#3a2620'], [0.7, '#2c1c19']], p[2] + g * 0.01);
          return mix(Math.cos(a) > 0.2 ? '#6a4329' : '#553421', WOOL[3], 0.3 + 0.3 * g);
        }, { sides: 20, steps: 3 });
        // Le toupet : une perruque de laine entre les cornes.
        shag(b, SKULL, [-0.16, 0.17], [0, 0.8], 24, (_, s) => [s * 0.25, 0.05, 1], 0.2, 0.15, [CAPE[2], WOOL[2], CAPE[0], WOOL[1]], 0.75);
        shag(b, SKULL, [-0.12, 0.08], [1.0, 2.2], 14, (_, s) => [s * 0.2, -0.7, -0.4], 0.2, 0.13, WOOL, 0.4);
        // Les naseaux, et le pli de la bouche.
        for (const s of SIDES) {
          dab(b.use('#120b0a', FLAT), place(SKULL, 0.685, s * 0.95), 0.032, 1.3, 7);
          const line = [0.36, 0.48, 0.6, 0.69].map((z) => add(place(SKULL, z, s * 1.95).p, [s * 0.004, 0, 0]));
          b.use('#1c1210', FLAT).tube(line, 0.009, 4);
          // Les cornes, courtes et lourdes.
          stem(b, [[s * 0.17, 0.12, -0.02], [s * 0.34, 0.15, 0.0], [s * 0.47, 0.27, 0.04], [s * 0.47, 0.44, 0.08], [s * 0.42, 0.54, 0.1]], (u) => 0.078 * (1 - u) ** 0.75 * (1 + 0.06 * Math.sin(u * 40) * (1 - u)), (u) => ramp([[0, '#8a7458'], [0.3, '#b7a27c'], [0.65, '#77614a'], [0.9, '#2f241d']], u), { around: 9, steps: 4 });
          b.joint('ear', [s * 0.2, 0.03, -0.06], () => b.move(s * 0.2, 0.03, -0.06, () => b.turn(s * 0.5, () => b.roll(-s * 1.75, () => cup(0.22, 0.13, WOOL[1], '#8a6a55', WOOL[3], CAPE[1])(b)))), s, s > 0 ? 0.2 : 0.7);
          eye(b, s, [0.205, 0.075, 0.27], 0.052, { yaw: 0.98, up: 0.12, iris: '#c8792a', lid: '#4a2e20', ring: '#33201a', pupil: 'bar' });
        }
        b.joint('jaw', [0, -0.13, 0.16], () => b.move(0, -0.155, 0.18, () => {
          b.skin(CHIN, (p) => (p[2] > 0.3 ? '#38251f' : '#4a2e20'), { sides: 12, steps: 2 });
          // La gueule : des dents d'herbivore, la langue ; puis la barbe.
          b.use('#7a3a3c', FLAT).move(0, 0.045, 0.2, () => b.box(0.13, 0.02, 0.36, { bevel: 0.006 }));
          if (!far()) for (let k = 0; k < 6; k++) b.use('#e6dcc0', FLAT).move((k - 2.5) * 0.03, 0.03, 0.42 - Math.abs(k - 2.5) * 0.012, () => b.box(0.026, 0.05, 0.02, { bevel: 0.005 }));
          for (let k = 0; k < (far() ? 7 : 26); k++) {
            const [u, s] = [k / (far() ? 7 : 26), k % 2 ? 1 : -1];
            const at = place(CHIN, 0.02 + u * 0.36, Math.PI - s * (0.1 + ((k * 0.618) % 1) * 1.0));
            lock(b, at, [s * 0.1, -1, -0.62], 0.36 - Math.abs(u - 0.45) * 0.25, 0.12 * (far() ? 1.8 : 1), [WOOL[3], WOOL[0], WOOL[1]][k % 3], 0.1);
          }
        }));
      })));
    });

    for (const s of SIDES) {
      const fore = [[0.36, 0.98, 0.5], [0.37, 0.52, 0.62], [0.36, 0.17, 0.5]] as const;
      leg(b, s, s > 0 ? 0.25 : 0.75, fore, {
        thigh: () => {
          b.move(s * 0.36, 0, 0, () => {
            b.skin(stalk([[1.2, 0.46, 0, 0], [1.1, 0.46, 0.16, 0.24], [0.86, 0.5, 0.2, 0.27], [0.66, 0.58, 0.155, 0.19], [0.5, 0.62, 0.115, 0.125], [0.42, 0.61, 0.09, 0.1]]), (p) => ramp([[0.45, WOOL[3]], [0.7, WOOL[0]], [1.05, CAPE[2]]], p[1]), { sides: 13, steps: 2 });
            // La culotte de laine, jusqu'au genou.
            const pants = stalk([[1.1, 0.46, 0.17, 0.24], [0.86, 0.5, 0.2, 0.27], [0.66, 0.58, 0.155, 0.19], [0.5, 0.62, 0.115, 0.125]]);
            for (let k = 0; k < (far() ? 8 : 34); k++) lock(b, place(pants, 1.0 - ((k * 0.618) % 1) * 0.4, k * 2.4), [0, -1, -0.05], 0.24, 0.13 * (far() ? 2 : 1), [...WOOL, CAPE[2]][k % 5], 0.35);
          });
        },
        shin: () => b.move(s * 0.365, 0, 0, () => b.skin(stalk([[0.6, 0.62, 0, 0], [0.55, 0.63, 0.105, 0.115], [0.45, 0.6, 0.098, 0.105], [0.3, 0.54, 0.075, 0.085], [0.18, 0.5, 0.09, 0.1], [0.12, 0.5, 0.075, 0.09]]), (p) => ramp([[0.15, '#2b1b16'], [0.35, WOOL[3]], [0.55, WOOL[0]]], p[1]), { sides: 11, steps: 2 })),
        foot: () => hoof(b, [s * 0.36, 0.17, 0.5], 0.115),
      });
      const hind = [[0.31, 0.98, -0.68], [0.33, 0.5, -0.82], [0.33, 0.17, -0.7]] as const;
      leg(b, s, s > 0 ? 0 : 0.5, hind, {
        thigh: () => b.move(s * 0.31, 0, 0, () => b.skin(stalk([[1.24, -0.7, 0, 0], [1.14, -0.7, 0.16, 0.26], [0.92, -0.66, 0.2, 0.31], [0.72, -0.7, 0.155, 0.22], [0.56, -0.79, 0.1, 0.13], [0.44, -0.82, 0.085, 0.1]]), (p) => ramp([[0.45, WOOL[3]], [0.8, WOOL[0]], [1.1, WOOL[1]]], p[1] + 0.05 * grain(p, 12)), { sides: 14, steps: 2 })),
        shin: () => b.move(s * 0.33, 0, 0, () => b.skin(stalk([[0.6, -0.82, 0, 0], [0.54, -0.83, 0.088, 0.12], [0.42, -0.81, 0.08, 0.1], [0.28, -0.74, 0.07, 0.08], [0.18, -0.7, 0.088, 0.098], [0.12, -0.7, 0.075, 0.088]]), (p) => ramp([[0.15, '#2b1b16'], [0.35, WOOL[3]], [0.55, WOOL[0]]], p[1]), { sides: 11, steps: 2 })),
        foot: () => hoof(b, [s * 0.33, 0.17, -0.7], 0.11),
      });
    }
    // La queue, courte, et son toupet.
    b.joint('tail', [0, 1.12, -1.05], () => {
      stem(b, [[0, 1.16, -1.02], [0, 1.1, -1.16], [0, 0.9, -1.2], [0, 0.74, -1.18]], (u) => 0.042 * (1 - u * 0.55), WOOL[0], { around: 6 });
      for (let k = 0; k < (far() ? 3 : 9); k++) lock(b, { p: [0, 0.78, -1.18], n: [Math.sin(k * 0.7), 0.1, Math.cos(k * 0.7)] }, [Math.sin(k * 0.7) * 0.25, -1, Math.cos(k * 0.7) * 0.25], 0.26, 0.09, WOOL[k % 4], 0.2);
    }, 0, 0.3);
  });
  return b;
};

/** Un sabot fendu, sous sa cheville. */
export function hoof(b: Giant, [x, y, z]: Vec3, w: number, hue = '#2a1e1b', cuff = '#3a251b'): void {
  b.move(x, y, z, () => {
    limb(b, [[w * 0.5, 0, w * 0.75, w * 0.85], [0, 0.0, w * 0.95, w * 1.0], [-y * 0.42, w * 0.1, w * 1.12, w * 1.2]], 9, cuff);
    if (far()) return void b.use(hue, { snow: 0 }).move(0, -y, w * 0.25, () => b.box(w * 2.3, y * 0.7, w * 2.7, { taper: 0.8 }));
    for (const s of SIDES) b.move(s * w * 0.6, -y, w * 0.2, () => {
      const rows = [[0, 1.12], [0.35, 1.08], [0.72, 0.86]].map(([h, k]) => Array.from({ length: 9 }, (_, j): Vec3 => {
        const a = (j / 9) * TAU;
        return [Math.sin(a) * w * 0.58 * k, h * y, Math.cos(a) * w * (Math.cos(a) > 0 ? 1.35 : 1.0) * k + (1 - k) * w * 0.3];
      }));
      b.sheet(rows, (_, __, k) => (k > 1 ? mix(hue, '#6b564a', 0.5) : hue), { snow: 0, vary: 0.05 }, true);
      b.use(mix(hue, '#6b564a', 0.5), { snow: 0 }).face(rows[2]);
    });
  });
}
