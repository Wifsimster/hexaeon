import { dab, far, FLAT, lock, place, ramp, round, SIDES, stalk, stem, TAU } from '../fauna/craft.ts';
import { SHORE_FLORA } from '../flora/shore.ts';
import { type Vec3 } from '../lib/engine/math.ts';
import { mix } from '../lib/engine/mesh.ts';
import { add, eye, Giant, grain, leg, pipe, rooted, scute, sod, tuft, upon } from './kit.ts';

/** La tortue du marais : une carapace à trois crêtes, qui porte de la vase, des roseaux, et une mare aux nénuphars. */

const SHELL = ['#5d5530', '#4a4427', '#71683a', '#3a3520'] as const;
const SKIN = ['#5f6a3a', '#4c5630', '#76804a', '#3b4427'] as const;
const MOSS = ['#4f6f2c', '#628236', '#405c26', '#728f3e'] as const;

/** La carapace : bombée dessus, plate dessous, le bord qui s'ouvre comme un toit. */
const SHELL_FORM = round([
  [-1.1, 0.72, 0, 0, 0], [-1.05, 0.74, 0.34, 0.2, 0.1], [-0.82, 0.76, 0.7, 0.48, 0.16], [-0.44, 0.78, 0.9, 0.7, 0.2],
  [0.0, 0.79, 0.97, 0.79, 0.22], [0.42, 0.79, 0.92, 0.72, 0.2], [0.8, 0.78, 0.7, 0.5, 0.16], [1.0, 0.77, 0.4, 0.24, 0.1], [1.06, 0.76, 0, 0, 0],
], [[0, 1.5, 0.9, 0.2, 0.07]]);
const NECK = pipe([[0.8, 0.62, 0, 0], [0.82, 0.7, 0.3, 0.27], [0.86, 0.9, 0.27, 0.24], [0.96, 1.12, 0.22, 0.2], [1.12, 1.3, 0.19, 0.18], [1.26, 1.42, 0.17, 0.16], [1.3, 1.46, 0, 0]], 2);
const SKULL = round([
  [-0.24, 0.0, 0, 0], [-0.18, 0.0, 0.17, 0.15, 0.15], [0.0, 0.02, 0.255, 0.2, 0.17], [0.18, 0.02, 0.24, 0.18, 0.15],
  [0.34, 0.0, 0.165, 0.13, 0.1], [0.46, -0.02, 0.095, 0.085, 0.09], [0.53, -0.05, 0.035, 0.05, 0.075], [0.55, -0.07, 0, 0],
], [[0.12, 0.85, 0.08, 0.35, 0.035], [-0.1, 1.3, 0.1, 0.5, 0.03]]);
const CHIN = round([[-0.06, 0, 0, 0], [0.0, 0, 0.17, 0.05, 0.08], [0.2, -0.005, 0.185, 0.045, 0.075], [0.36, 0.0, 0.12, 0.04, 0.055], [0.46, 0.015, 0.045, 0.035, 0.035], [0.49, 0.03, 0, 0]]);

const scaly = (p: Vec3): string => {
  const g = grain(p, 13, 6);
  return mix(mix(SKIN[1], SKIN[0], 0.5 + g * 0.5), SKIN[3], Math.max(0, Math.sin(p[1] * 60 + p[2] * 30 + g * 3)) * 0.35);
};

export const turtle = (): Giant => {
  const b = new Giant(4301, 0.5);
  b.joint('trunk', [0, 0.8, 0], () => {
    b.skin(SHELL_FORM, (p, a) => (Math.cos(a) < -0.15 ? '#8c8252' : mix(SHELL[1], SHELL[0], 0.5 + 0.5 * grain(p, 6))), { sides: 30, steps: 2, finish: { snow: 0.6 } });
    // Les écailles : trois crêtes de pyramides à cernes, puis une couronne au bord.
    for (const [z, long] of [[-0.78, 0.17], [-0.4, 0.2], [0.04, 0.22], [0.46, 0.2], [0.8, 0.14]] as const) {
      scute(b, SHELL_FORM, [z, 0], long, 0.33 - Math.abs(z) * 0.08, 0.1, SHELL);
      for (const s of SIDES) scute(b, SHELL_FORM, [z * 0.94 + 0.02, s * 0.82], long * 1.02, 0.42, 0.13, SHELL);
    }
    for (let k = 0; k < 11; k++) for (const s of SIDES) {
      const z = -0.92 + (k / 10) * 1.8;
      scute(b, SHELL_FORM, [z, s * 1.42], 0.105, 0.17, 0.055, [SHELL[2], '#857a48', SHELL[0], SHELL[1]], true);
    }
    sod(b, SHELL_FORM, { from: 1.75, to: 6.4, thick: 0.13, lumps: 0.45, cols: 20, rows: 24, seed: 8, soil: ['#4a3722', '#33261a'], reach: (u, s) => 0.86 + 0.17 * Math.sin(u * 10 + s * 1.5), dip: (p) => Math.min(1, Math.max(0.1, (Math.hypot(p[0] - 0.05, (p[2] + 0.02) * 0.85) - 0.34) * 4)) });
    const top = (at: number, a: number) => upon(SHELL_FORM, at, a, 0.12);
    // La mare, au sommet : un bourrelet de vase, une eau sombre, des nénuphars.
    b.joint('plant', [0, 1.6, -0.05], () => b.move(0.05, 1.61, -0.02, () => {
      const n = far() ? 9 : 22;
      const rim = (r: number, y: number, w: number): Vec3[] => Array.from({ length: n }, (_, k) => {
        const a = (k / n) * TAU;
        const f = r * (1 + 0.1 * Math.sin(a * 2 + 1) + 0.05 * Math.sin(a * 5) + w * Math.sin(a * 7));
        const [x, z] = [Math.sin(a) * f * 0.92, Math.cos(a) * f * 1.12];
        // Le pied du bourrelet épouse la bosse.
        return [x, r > 0.42 ? Math.min(y, -0.42 * x * x - 0.3 * z * z + 0.06) : y, z];
      });
      b.sheet([rim(0.6, 0.02, 0.03), rim(0.5, 0.05, 0.03), rim(0.42, 0.075, 0.02), rim(0.36, 0.05, 0.01), rim(0.31, -0.03, 0)], (_, s, k) => (k < 1 ? '#ffffff' : k < 2 ? '#d8d0b0' : '#8d7a55'), { snow: 0.8, tint: 1 }, true, [0, 1, 0]);
      b.use('#1c4540', { glow: 1, snow: 0.25, vary: 0 }).face(rim(0.375, 0.045, 0.01));
      b.move(0.02, 0.045, 0.03, () => b.size(0.6, 0.8, 0.68, () => b.graft(SHORE_FLORA.lilypads(), { sway: 0 })));
      b.move(-0.12, 0.05, -0.2, () => b.size(0.24, 0.5, 0.24, () => b.graft(SHORE_FLORA.duckweed(), { sway: 0 })));
    }), 0.12, 0.5);
    for (let k = 0; k < (far() ? 12 : 40); k++) {
      const a = ((k * 0.618034) % 1) * 2 - 1;
      tuft(b, top(-0.72 + ((k + 0.5) / (far() ? 12 : 40)) * 1.4, Math.sign(a) * (0.45 + Math.abs(a) * 0.4)), 4, 0.1);
    }
    for (let k = 0; k < (far() ? 6 : 18); k++) {
      const r = 0.07 + 0.03 * (k % 3);
      rooted(b, upon(SHELL_FORM, -0.85 + ((k * 0.7548) % 1) * 1.7, (k % 2 ? 1 : -1) * (0.95 + 0.4 * ((k * 0.618) % 1)), 0.03), k, () => b.use(MOSS[k % 4], { vary: 0.08, snow: 1 }).ball(r * 1.4, r * 0.5, r, { detail: far() ? 0 : 1, flat: true, rough: 0.1, under: 0.7 }), { up: 0.1 });
    }
    const grown = [
      ['reeds', -0.5, 0.42, 0.62], ['reeds', -0.62, -0.25, 0.7], ['iris', 0.48, -0.5, 0.55], ['reeds', 0.42, 0.62, 0.5],
      ['marigold', 0.62, 0.15, 0.5], ['cottongrass', -0.28, -0.75, 0.55], ['bogflower', 0.05, 0.85, 0.5], ['horsetail', -0.8, 0.12, 0.5],
    ] as const;
    grown.forEach(([name, at, a, size], k) => {
      const s = top(at, a);
      b.joint('plant', s.p, () => rooted(b, s, k * 2.3, () => b.graft(SHORE_FLORA[name](), { tint: '#86a15e' }), { size, up: 0.75 }), 0.8, (k * 0.37) % 1);
    });

    // Le cou, à gros plis ; il rentre sous la carapace.
    b.joint('neck', [0, 0.84, 0.6], () => {
      b.skin(NECK, (p, a) => (Math.cos(a) < -0.4 ? mix('#a59c66', SKIN[2], 0.3 + 0.3 * Math.sin(p[2] * 60)) : scaly(p)), { sides: 18, steps: 3 });
      for (let k = 0; k < (far() ? 2 : 6); k++) {
        const z = 0.86 + k * 0.095;
        const fold = Array.from({ length: 11 }, (_, j) => place(NECK, z + 0.015 * Math.sin(j), -2.4 + (j / 10) * 4.8).p);
        b.use(SKIN[k % 2 ? 0 : 2], { vary: 0.05, snow: 0.1 }).tube(fold, 0.026, 5);
      }
      for (const s of SIDES) for (let k = 0; k < (far() ? 2 : 6); k++) lock(b, place(NECK, 0.86 + k * 0.085, s * (1.7 + 0.25 * (k % 3))), [s * 0.4, -1, 0.1], 0.12, 0.05, SKIN[k % 3], 0.3);
      b.joint('head', [0, 1.24, 1.38], () => b.move(0, 1.28, 1.46, () => b.pitch(0.12, () => {
        b.skin(SKULL, (p, a) => (p[2] > 0.36 ? ramp([[0.36, '#a08c52'], [0.5, '#54482b']], p[2]) : mix(scaly(p), MOSS[2], Math.max(0, Math.cos(a) * 0.8 - 0.3 - p[2]) * 0.9)), { sides: 20, steps: 3 });
        // Des plaques sur le crâne, une arcade lourde.
        for (const [z, a, l, w] of [[-0.06, 0, 0.09, 0.42], [0.12, 0.38, 0.075, 0.3], [0.12, -0.38, 0.075, 0.3], [0.27, 0, 0.07, 0.4], [-0.06, 0.85, 0.07, 0.26], [-0.06, -0.85, 0.07, 0.26]] as const) scute(b, SKULL, [z, a], l, w, 0.014, ['#566234', '#5f6a3a', '#4c5630', '#444f2b'], true);
        for (const s of SIDES) {
          dab(b.use('#17130c', FLAT), place(SKULL, 0.5, s * 0.6), 0.015, 1.2, 6);
          // Le bec : une lame de corne le long de la bouche.
          const lip = [0.06, 0.18, 0.3, 0.4, 0.48, 0.535].map((z) => place(SKULL, z, s * 1.95).p);
          b.use('#c2a867', { vary: 0.04, snow: 0 }).tube(lip, [0.01, 0.016, 0.02, 0.02, 0.018, 0.012], 5);
          eye(b, s, [0.2, 0.09, 0.17], 0.05, { yaw: 0.85, up: 0.22, iris: '#e0b02c', lid: SKIN[0], ring: SKIN[3], pupil: 'round' });
          // Une barbe de mousse et d'algues, sous la joue.
          for (let k = 0; k < (far() ? 2 : 6); k++) lock(b, place(SKULL, -0.12 + k * 0.05, s * (1.9 + 0.1 * (k % 2))), [s * 0.15, -1, -0.1], 0.2 + 0.05 * (k % 3), 0.055, MOSS[k % 4], 0.12);
        }
        b.use('#c2a867', { vary: 0.03, snow: 0 }).move(0, -0.115, 0.53, () => b.pitch(0.25, () => b.size(1, -1, 1, () => b.lathe([[0.028, -0.02], [0.02, 0.03], [0, 0.075]], 6))));
        b.joint('jaw', [0, -0.08, -0.02], () => b.move(0, -0.125, 0.0, () => {
          b.skin(CHIN, (p, a) => (Math.cos(a) > 0.2 ? '#8a4f48' : p[2] > 0.3 ? '#b59d60' : mix('#a59c66', SKIN[0], 0.4)), { sides: 14, steps: 2 });
          b.use('#b8636a', FLAT).move(0, 0.045, 0.16, () => b.ball(0.085, 0.022, 0.16, { detail: 1 }));
        }));
      })));
    });

    for (const s of SIDES) {
      const limb = (front: boolean): void => {
        const z = front ? 1 : -1;
        const [hip, knee, ankle] = front
          ? [[0.56, 0.78, 0.52], [0.76, 0.52, 0.72], [0.74, 0.17, 0.62]] as const
          : [[0.52, 0.78, -0.56], [0.72, 0.5, -0.76], [0.7, 0.17, -0.68]] as const;
        const w = front ? 1 : 0.94;
        leg(b, s, front ? (s > 0 ? 0.25 : 0.75) : s > 0 ? 0 : 0.5, [hip, knee, ankle], {
          thigh: () => stem(b, [[s * 0.44, 0.84, z * 0.44], [s * hip[0], hip[1], hip[2]], [s * (hip[0] + knee[0]) * 0.51, 0.67, (hip[2] + knee[2]) / 2], [s * knee[0], knee[1], knee[2]], [s * (knee[0] + 0.01), knee[1] - 0.05, knee[2]]], (u) => w * (0.225 - 0.045 * u) * (u > 0.93 ? 0.55 : 1), (u, a) => scaly([a * 0.2, u, 0.3]), { around: 14, steps: 3 }),
          shin: () => {
            const form = stalk([[0.62, 0, 0, 0], [0.57, 0.0, 0.15, 0.15], [0.46, 0.0, 0.178, 0.178], [0.3, -0.03, 0.165, 0.168], [0.16, -0.05, 0.185, 0.19], [0.06, -0.04, 0.2, 0.21], [0.03, -0.04, 0, 0]].map(([y, d, x, e]) => [y, z > 0 ? knee[2] + d * 1.6 : knee[2] + d * -1.3, x * w, e * w] as const));
            b.move(s * 0.75, 0, 0, () => {
              b.skin(form, (p) => mix(scaly(p), SKIN[3], Math.max(0, 0.3 - p[1])), { sides: 15, steps: 2 });
              // De grosses écailles sur le devant.
              for (let k = 0; k < (far() ? 3 : 9); k++) scute(b, form, [0.46 - Math.floor(k / 3) * 0.13, ((k % 3) - 1) * 0.62 + (Math.floor(k / 3) % 2) * 0.25], 0.06, 0.28, 0.026, [SKIN[2], SKIN[0], SKIN[1], SKIN[3]], true);
            });
          },
          foot: () => {
            b.move(s * ankle[0], 0, ankle[2], () => {
              b.skin(stalk([[0.2, 0, 0, 0], [0.18, 0, 0.17, 0.18], [0.08, 0.03, 0.205, 0.23], [0.005, 0.04, 0.215, 0.24], [0, 0.04, 0, 0]].map(([y, d, x, e]) => [y, d, x * w, e * w] as const)), (p) => mix(scaly(p), SKIN[3], 0.35), { sides: 14, steps: 2 });
              for (let k = -2; k <= 2; k++) {
                const a = k * 0.42 + s * 0.12;
                const dir: Vec3 = [Math.sin(a), 0, Math.cos(a)];
                stem(b, [add([0, 0.075, 0.03], dir, 0.17 * w), add([0, 0.07, 0.03], dir, 0.27 * w), add([0, 0.008, 0.03], dir, 0.34 * w)], (u) => 0.036 * (1 - u) ** 0.6, (u) => mix('#a89668', '#4a3d28', u), { around: 6, steps: 2, finish: { snow: 0 } });
              }
            });
          },
        });
      };
      limb(true);
      limb(false);
    }
    b.joint('tail', [0, 0.76, -0.95], () => {
      stem(b, [[0, 0.8, -0.86], [0, 0.72, -1.12], [0, 0.55, -1.36], [0, 0.42, -1.62]], (u) => 0.12 * (1 - u) ** 0.8 + 0.004, (u) => mix(SKIN[1], SKIN[3], u), { around: 9, steps: 3 });
      for (let k = 0; k < (far() ? 2 : 6); k++) {
        const u = k / 6;
        const p: Vec3 = [0, 0.88 - u * 0.44, -0.92 - u * 0.62];
        b.use(SHELL[2], { vary: 0.06, snow: 0.4 }).move(...p, () => b.pitch(-0.9, () => b.lathe([[0.045 * (1 - u * 0.5), -0.03], [0.02, 0.04], [0, 0.085 - u * 0.04]], 5)));
      }
    }, 0, 0.3);
  });
  return b;
};
