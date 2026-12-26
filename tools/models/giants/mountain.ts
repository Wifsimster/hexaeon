import { barrel, dab, far, FLAT, lock, place, round, SIDES, stalk } from '../fauna/craft.ts';
import { boulder, carpet, hew, HIGH_FLORA, lids } from '../flora/high.ts';
import { dice, type Vec3 } from '../lib/engine/math.ts';
import { mix } from '../lib/engine/mesh.ts';
import { add, claws, crust, eye, gem, Giant, grain, leg, pipe, rooted, shag, sod, tuft, upon } from './kit.ts';

/** L'ours de la montagne : des blocs fendus, un pelage d'ardoise, un éboulis et de la bruyère sur le dos. */

const STONE = ['#9a9d9e', '#878b8f', '#a9a8a3', '#767b81', '#928d86'] as const;
const SLATE = ['#6c7279', '#7d838a', '#5b6168', '#8b8f93'] as const;
const SEAM = '#4a4a46';
const MOSS = ['#6e8238', '#7f9440', '#5f7434'] as const;

const BODY = round([
  [-1.06, 1.0, 0, 0], [-0.96, 1.0, 0.33, 0.3, 0.32], [-0.68, 1.0, 0.53, 0.46, 0.46], [-0.22, 1.0, 0.57, 0.5, 0.5],
  [0.24, 1.04, 0.59, 0.58, 0.52], [0.58, 1.07, 0.55, 0.62, 0.54], [0.86, 1.04, 0.36, 0.42, 0.42], [0.98, 1.02, 0, 0],
], [[0.5, 1.4, 0.26, 0.6, 0.06], [-0.66, 1.5, 0.28, 0.6, 0.06]]);
const NECK = pipe([[1.12, 0.62, 0, 0], [1.14, 0.68, 0.36, 0.4], [1.19, 0.88, 0.33, 0.34], [1.23, 1.06, 0.28, 0.28], [1.25, 1.2, 0.24, 0.24], [1.25, 1.24, 0, 0]], 2);
const SKULL = round([
  [-0.26, 0.02, 0, 0], [-0.2, 0.02, 0.22, 0.22, 0.22], [-0.02, 0.04, 0.31, 0.27, 0.25], [0.16, 0.0, 0.265, 0.21, 0.2],
  [0.3, -0.05, 0.165, 0.135, 0.12], [0.44, -0.065, 0.145, 0.115, 0.1], [0.53, -0.07, 0.105, 0.09, 0.075], [0.56, -0.07, 0, 0],
], [[0.12, 0.8, 0.07, 0.3, 0.035], [-0.02, 1.9, 0.12, 0.5, 0.05]]);
const CHIN = round([[-0.04, 0, 0, 0], [0.02, 0, 0.15, 0.05, 0.09], [0.2, -0.005, 0.13, 0.045, 0.075], [0.34, 0, 0.11, 0.04, 0.055], [0.42, 0.005, 0, 0]]);

const down = (k: number, out = 0.2) => (_: unknown, s: number): Vec3 => [s * out, -1, k];
/** Dans les fentes, la mousse et l'ombre ; de loin, la pierre elle-même : les plaques y laissent plus de jour. */
const seam = (p: Vec3): string => mix(far() ? STONE[1] : SEAM, MOSS[2], Math.max(0, (far() ? 0 : 0.45) + 0.5 * grain(p, 6)));

export const bear = (): Giant => {
  const b = new Giant(4401, 0.5);
  const r = dice(4402);
  b.joint('trunk', [0, 1.0, 0], () => {
    b.skin(BODY, seam, { sides: 20, steps: 2 });
    crust(b, BODY, { sides: 14, rows: 12, gap: 0.022, thick: 0.045, hues: STONE, keep: (p) => p[1] < (far() ? 1.62 : 1.36) });
    shag(b, BODY, [-0.92, 0.84], [1.55, 2.2], 34, down(-0.4), 0.22, 0.13, SLATE, 0.32);
    shag(b, BODY, [-0.8, 0.8], [2.2, 3.0], 22, down(-0.2, 0.1), 0.2, 0.13, SLATE, 0.25);
    sod(b, BODY, { from: 1.3, to: 6.05, thick: 0.06, lumps: 0.7, cols: 18, rows: 28, seed: 11, soil: ['#5d5346', '#433b33'], reach: (u, s) => 1.0 + 0.2 * Math.sin(u * 11 + s * 2) });
    const top = (at: number, a: number) => upon(BODY, at, a, 0.05);
    // Des blocs sur les épaules, l'échine et la croupe, la mousse sur leur dessus.
    const blocks = [[0.52, 0.55, 0.42, 0.3, 0.4], [0.46, -0.62, 0.38, 0.26, 0.36], [0.62, 0.02, 0.3, 0.2, 0.28], [-0.62, 0.6, 0.38, 0.24, 0.4], [-0.66, -0.55, 0.34, 0.22, 0.34], [-0.1, 0.78, 0.3, 0.18, 0.34], [0.05, -0.85, 0.28, 0.17, 0.3], [-0.86, 0.05, 0.28, 0.17, 0.24]] as const;
    blocks.forEach(([at, a, w, h, d], k) => rooted(b, top(at, a), k * 1.3, () => {
      const faces = hew(b, boulder(r, w, h, d, { wild: 0.5, high: 4 }), STONE.slice(0, 4), {});
      if (k % 2 === 0 && !far()) for (const f of lids(faces).slice(0, 1)) carpet(b, r, f, [Math.sin(k), 0, Math.cos(k)], 0.62, MOSS, 0.022);
    }, { sink: 0.07, up: 0.35 }));
    // La neige qui tient sur l'échine, entre les blocs.
    sod(b, BODY, { from: 1.6, to: 5.3, thick: 0.1, lumps: 0.35, cols: 8, rows: 26, seed: 17, soil: ['#d7e3f0', '#c3d3e6'], tint: 0, top: (p) => mix('#f4f8fd', '#dde8f4', Math.max(0, -grain(p, 8))), reach: (u, s) => 0.2 + 0.14 * Math.sin(u * 15 + s * 2.4) });
    for (let k = 0; k < (far() ? 8 : 24); k++) tuft(b, top(-0.8 + ((k + 0.5) / (far() ? 8 : 24)) * 1.5, (((k * 0.618) % 1) - 0.5) * 1.9), 4, 0.075);
    const grown = [
      ['heather', 0.24, 0.42, 0.62, 0.35], ['heather', -0.32, -0.45, 0.62, 0.35], ['heather', -0.46, 0.3, 0.55, 0.35], ['scree', -0.2, 0.1, 0.62, 0.05],
      ['heather', 0.3, -0.35, 0.5, 0.35], ['gentian', 0.02, 0.5, 0.5, 0.4], ['edelweiss', -0.55, -0.12, 0.5, 0.4], ['alpine', 0.1, -0.42, 0.5, 0.4],
    ] as const;
    grown.forEach(([name, at, a, size, much], k) => {
      const s = top(at, a);
      b.joint('plant', s.p, () => rooted(b, s, k * 2.3, () => b.graft(HIGH_FLORA[name](), { tint: '#8fa34a' }), { size, up: 0.4 }), much, (k * 0.37) % 1);
    });
    // Deux gerbes de cristaux, là où la pierre s'est ouverte.
    for (const [at, a, k] of [[-0.42, 1.02, 0], [0.3, -1.08, 1], [-0.72, -0.98, 2]] as const) {
      for (let j = 0; j < (far() ? 2 : 6); j++) {
        const s = upon(BODY, at + Math.cos(j * 2.4) * 0.05 * (j ? 1 : 0), a + Math.sin(j * 2.4) * 0.12 * (j ? 1 : 0), 0.02);
        gem(b, s, 0.03 - j * 0.0025, 0.24 - j * 0.025, j * 2.4 + k, ['#7fcbe6', '#a7dff0', '#9ab0f0'][(j + k) % 3], j ? 0.42 : 0);
      }
    }

    b.joint('neck', [0, 1.14, 0.72], () => {
      b.skin(NECK, seam, { sides: 16, steps: 2 });
      crust(b, NECK, { sides: 13, rows: 5, gap: 0.02, thick: 0.04, hues: STONE, from: 0.9 });
      shag(b, NECK, [0.72, 1.16], [1.2, 3.0], 26, down(0.05, 0.12), 0.24, 0.13, SLATE, 0.3);
      shag(b, NECK, [0.74, 1.14], [0.1, 1.2], 14, (_, s) => [s * 0.6, -0.1, 0.9], 0.18, 0.13, [...SLATE, STONE[0]], 0.45);
      b.joint('head', [0, 1.24, 1.14], () => b.move(0, 1.26, 1.3, () => b.pitch(0.2, () => {
        b.skin(SKULL, (p) => (p[2] > 0.36 ? '#a7a59f' : seam(p)), { sides: 18, steps: 3 });
        crust(b, SKULL, { sides: 12, rows: 9, gap: 0.013, thick: 0.026, wild: 0.24, hues: [...STONE.slice(0, 3), '#b4b3ae'], keep: (p) => p[2] < 0.4 && Math.hypot(Math.abs(p[0]) - 0.17, p[1] - 0.09, p[2] - 0.2) > 0.075 });
        // La truffe de granit noir.
        barrel(b, [[0.47, 0.012, 0.045, 0.025, 0.03], [0.55, 0.012, 0.062, 0.034, 0.045], [0.58, 0.004, 0.042, 0.022, 0.032], [0.586, 0.002, 0, 0]], 10, '#26272b', { ...FLAT, vary: 0.05 });
        for (const s of SIDES) {
          dab(b.use('#0d0d0f', FLAT), { p: [s * 0.03, 0.0, 0.582], n: [s * 0.3, 0, 1] }, 0.013, 1.2, 6);
          b.use('#26262a', FLAT).tube([0.2, 0.32, 0.44, 0.54].map((z) => add(place(SKULL, z, s * 1.95).p, [s * 0.012, 0, 0])), 0.009, 4);
          // L'arcade : un éclat de roche au-dessus de l'œil.
          b.move(s * 0.172, 0.165, 0.2, () => b.turn(s * 0.55, () => b.roll(s * 0.3, () => b.pitch(0.3, () => {
            b.use(STONE[0], { vary: 0.05, snow: 0.8 }).box(0.17, 0.042, 0.12, { bevel: 0.012, taper: 0.8 });
          }))));
          eye(b, s, [0.178, 0.105, 0.212], 0.046, { yaw: 0.6, up: 0.1, iris: '#7fd0ea', lid: '#7b7f84', ring: '#3c3d40' });
          // L'oreille : une demi-lune de pierre, le creux moussu.
          b.joint('ear', [s * 0.23, 0.2, -0.06], () => b.move(s * 0.235, 0.21, -0.06, () => b.turn(s * 0.35, () => b.roll(-s * 0.45, () => {
            b.use(STONE[1], { vary: 0.05, snow: 0.8 }).ball(0.115, 0.13, 0.055, { detail: far() ? 0 : 1, flat: true, rough: 0.05 });
            b.use(MOSS[2], { vary: 0.08, snow: 0.3 }).move(0, 0.005, 0.034, () => b.ball(0.07, 0.085, 0.03, { detail: 0, flat: true, rough: 0.06 }));
          }))), s, s > 0 ? 0.2 : 0.7);
        }
        for (let k = 0; k < (far() ? 5 : 16); k++) {
          const s = k % 2 ? 1 : -1;
          lock(b, place(SKULL, -0.2 + 0.018 * k, s * (1.5 + 0.09 * (k % 8))), [s * 0.5, -0.7, -0.5], 0.17, 0.11 * (far() ? 1.8 : 1), SLATE[k % 4], 0.4);
        }
        b.joint('jaw', [0, -0.12, 0.02], () => b.move(0, -0.165, 0.09, () => {
          b.skin(CHIN, (p, a) => (Math.cos(a) > 0.3 ? '#5b3a3c' : mix(STONE[3], SLATE[2], 0.5 + 0.5 * grain(p, 14))), { sides: 12, steps: 2 });
          b.use('#9c5058', FLAT).move(0, 0.04, 0.18, () => b.ball(0.055, 0.018, 0.14, { detail: 1 }));
          // Des crocs d'ivoire.
          for (const s of SIDES) {
            b.use('#ece3cd', FLAT).move(s * 0.078, 0.028, 0.35, () => b.lathe([[0.019, -0.01], [0.015, 0.03], [0, 0.075]], 6));
            if (!far()) for (let k = 0; k < 4; k++) b.move(s * (0.1 + k * 0.006), 0.03, 0.27 - k * 0.05, () => b.lathe([[0.013, -0.01], [0, 0.03]], 5));
          }
        }));
        if (!far()) for (const s of SIDES) b.use('#ece3cd', FLAT).move(s * 0.082, -0.13, 0.46, () => b.size(1, -1, 1, () => b.lathe([[0.02, -0.02], [0.016, 0.02], [0, 0.07]], 6)));
      })));
    });

    for (const s of SIDES) {
      const limb = (front: boolean): void => {
        const [hip, knee, ankle] = front ? [[0.38, 0.98, 0.52], [0.45, 0.55, 0.42], [0.43, 0.16, 0.56]] as const : [[0.35, 0.96, -0.64], [0.43, 0.55, -0.48], [0.41, 0.16, -0.68]] as const;
        leg(b, s, front ? (s > 0 ? 0.25 : 0.75) : s > 0 ? 0 : 0.5, [hip, knee, ankle], {
          thigh: () => b.move(s * (hip[0] + 0.02), 0, 0, () => {
            const z = hip[2];
            const lean = knee[2] - hip[2];
            const form = stalk([[1.24, z, 0, 0], [1.14, z, 0.17, 0.28], [0.9, z + lean * 0.2, 0.215, 0.29], [0.7, z + lean * 0.7, 0.185, 0.215], [0.54, z + lean, 0.15, 0.165], [0.45, z + lean, 0.12, 0.13]]);
            b.skin(form, seam, { sides: 12, steps: 2 });
            crust(b, form, { sides: 9, rows: 6, gap: 0.02, thick: 0.036, hues: STONE });
            for (let k = 0; k < (far() ? 4 : 18); k++) lock(b, place(form, 0.98 - ((k * 0.618) % 1) * 0.4, k * 2.4), [0, -1, -0.12], 0.19, 0.13 * (far() ? 2 : 1), SLATE[k % 4], 0.35);
          }),
          shin: () => b.move(s * knee[0], 0, 0, () => {
            const form = stalk([[0.66, knee[2], 0, 0], [0.6, knee[2], 0.14, 0.15], [0.46, knee[2] + (ankle[2] - knee[2]) * 0.25, 0.15, 0.16], [0.28, knee[2] + (ankle[2] - knee[2]) * 0.75, 0.135, 0.145], [0.14, ankle[2], 0.15, 0.16], [0.1, ankle[2], 0, 0]]);
            b.skin(form, seam, { sides: 11, steps: 2 });
            crust(b, form, { sides: 8, rows: 5, gap: 0.018, thick: 0.034, hues: STONE });
            for (let k = 0; k < (far() ? 2 : 12); k++) lock(b, place(form, 0.42 - ((k * 0.618) % 1) * 0.22, k * 2.4 + 1), [0, -1, -0.1], 0.16, 0.11 * (far() ? 2 : 1), SLATE[k % 4], 0.3);
          }),
          foot: () => {
            const paw = stalk([[0.2, -0.02, 0, 0], [0.18, 0, 0.13, 0.15], [0.12, 0.05, 0.175, 0.215], [0.04, 0.07, 0.19, 0.245], [0, 0.07, 0.17, 0.225], [-0.001, 0.07, 0, 0]].map(([y, z, w, d]) => [y, z + ankle[2], w, d] as const));
            b.move(s * ankle[0], 0, 0, () => {
              b.skin(paw, () => SEAM, { sides: 12, steps: 1 });
              crust(b, paw, { sides: 9, rows: 3, gap: 0.016, thick: 0.03, hues: STONE.slice(0, 4), from: 0.6, to: 4 });
              claws(b, [0, 0.07, ankle[2] + 0.08], s * 0.06, 5, 0.36, 0.19, 0.027, ['#3a3b40', '#15161a']);
            });
          },
        });
      };
      limb(true);
      limb(false);
    }
    b.joint('tail', [0, 1.12, -1.0], () => b.move(0, 1.12, -1.06, () => {
      b.use(STONE[1], { vary: 0.05 }).ball(0.12, 0.11, 0.11, { detail: far() ? 0 : 1, flat: true, rough: 0.08 });
      for (let k = 0; k < (far() ? 2 : 6); k++) lock(b, { p: [Math.sin(k) * 0.05, 0, -0.08], n: [Math.sin(k), 0.1, -1] }, [Math.sin(k) * 0.4, -1, -0.3], 0.16, 0.09, SLATE[k % 4], 0.3);
    }), 0, 0.3);
  });
  return b;
};
