import { barrel, dab, far, FLAT, place, round, SIDES, stalk, stem } from '../fauna/craft.ts';
import { HIGH_FLORA } from '../flora/high.ts';
import { type Vec3 } from '../lib/engine/math.ts';
import { mix } from '../lib/engine/mesh.ts';
import { add, claws, crust, eye, Giant, grain, leg, pipe, rooted, sod, upon } from './kit.ts';

/** La salamandre du volcan : une croûte de basalte qui se fend, et la lave dessous. */

const ROCK = ['#37313a', '#2a262c', '#433a3e', '#4d3a36', '#312b30'] as const;
const FIRE = { glow: 2, vary: 0, snow: 0 } as const;
const COLD = { snow: 0 } as const;
/** La lave : orange, plus claire par endroits, rouge au bord. */
const lava = (p: Vec3): string => {
  const g = grain(p, 8, 9);
  return g > 0 ? mix('#e8480c', '#ffab2e', g) : mix('#e8480c', '#9c1c06', -g);
};

const BODY = round([
  [-1.0, 0.76, 0, 0], [-0.92, 0.76, 0.25, 0.21, 0.2], [-0.66, 0.78, 0.44, 0.34, 0.3], [-0.2, 0.84, 0.55, 0.4, 0.36],
  [0.26, 0.93, 0.56, 0.42, 0.4], [0.62, 1.01, 0.46, 0.38, 0.38], [0.84, 1.06, 0.34, 0.3, 0.3], [0.94, 1.08, 0, 0],
], [[0.42, 1.5, 0.24, 0.5, 0.06], [-0.55, 1.5, 0.22, 0.5, 0.06]]);
const NECK = pipe([[1.06, 0.66, 0, 0], [1.08, 0.72, 0.36, 0.3], [1.15, 0.9, 0.31, 0.27], [1.24, 1.08, 0.27, 0.23], [1.29, 1.2, 0.24, 0.2], [1.3, 1.25, 0, 0]], 2);
/** Une tête plate et large, comme un coin. */
const SKULL = round([
  [-0.24, 0.02, 0, 0], [-0.18, 0.02, 0.25, 0.17, 0.1], [0.02, 0.04, 0.34, 0.2, 0.1], [0.24, 0.02, 0.32, 0.17, 0.085],
  [0.46, -0.01, 0.245, 0.125, 0.07], [0.62, -0.035, 0.15, 0.085, 0.055], [0.7, -0.045, 0, 0],
], [[0.12, 0.72, 0.1, 0.3, 0.05]]);
const CHIN = round([[-0.12, 0, 0, 0], [-0.06, 0, 0.24, 0.05, 0.1], [0.14, -0.005, 0.315, 0.05, 0.11], [0.38, 0.0, 0.26, 0.05, 0.085], [0.58, 0.01, 0.15, 0.045, 0.05], [0.67, 0.015, 0, 0]]);

export const salamander = (): Giant => {
  const b = new Giant(4501, 0.45);
  b.joint('trunk', [0, 0.85, 0], () => {
    b.skin(BODY, lava, { sides: 20, steps: 2, finish: FIRE });
    crust(b, BODY, { sides: 17, rows: 15, gap: 0.03, thick: 0.055, hues: ROCK, finish: COLD });
    // La cendre et les scories qui l'ont recouverte.
    sod(b, BODY, { from: 1.7, to: 5.7, thick: 0.085, lumps: 0.8, cols: 14, rows: 22, seed: 21, soil: ['#3a2c28', '#2a2122'], snow: 0.3, reach: (u, s) => 0.5 + 0.2 * Math.sin(u * 12 + s * 2) });
    const top = (at: number, a: number) => upon(BODY, at, a, 0.05);
    // La crête : des éclats de basalte, le pied dans la braise.
    const spine = far() ? 6 : 11;
    for (let k = 0; k < spine; k++) {
      const u = k / (spine - 1);
      const at = -0.84 + u * 1.6;
      const high = (0.2 + 0.16 * Math.sin(u * Math.PI)) * (k % 2 ? 0.72 : 1);
      rooted(b, top(at, 0.13 * Math.sin(k * 2.7)), 0, () => b.pitch(-0.42, () => {
        b.use('#ff7a1c', FIRE).lathe([[0.085, 0], [0.07, 0.035]], 6);
        b.use(ROCK[k % 5], { snow: 0.1, vary: 0.08 }).size(0.62, 1, 1.15, () => b.lathe([[0.1, -0.03], [0.085, high * 0.4], [0.04, high * 0.8], [0, high]], 5, { smooth: false, rough: 0.12, spin: k }));
      }), { up: 0.2, sink: 0.0 });
    }
    const grown = [
      ['vent', -0.3, 0.42, 0.52, 0.05], ['ashlily', 0.16, -0.62, 0.62, 0.5], ['sulphur', 0.3, 0.6, 0.5, 0.05], ['obsidian0', -0.5, -0.5, 0.6, 0.05],
      ['emberfern', -0.02, 0.72, 0.5, 0.5], ['ashlily', -0.62, 0.36, 0.55, 0.5], ['cinder0', 0.42, -0.42, 0.5, 0.05], ['firecap', -0.16, -0.72, 0.42, 0.1],
    ] as const;
    grown.forEach(([name, at, a, size, much], k) => {
      const s = top(at, a);
      b.joint('plant', s.p, () => rooted(b, s, k * 2.3, () => b.graft(HIGH_FLORA[name](), { snow: 0.15 }), { size, up: 0.5 }), much, (k * 0.37) % 1);
    });

    b.joint('neck', [0, 1.06, 0.7], () => {
      b.skin(NECK, lava, { sides: 14, steps: 2, finish: FIRE });
      crust(b, NECK, { sides: 13, rows: 5, gap: 0.026, thick: 0.045, hues: ROCK, finish: COLD, from: 0.8 });
      b.joint('head', [0, 1.28, 1.14], () => b.move(0, 1.3, 1.26, () => b.pitch(0.1, () => {
        b.skin(SKULL, (p, a) => (Math.cos(a) < -0.5 ? '#c4330c' : lava(p)), { sides: 18, steps: 2, finish: FIRE });
        crust(b, SKULL, { sides: 15, rows: 9, gap: 0.02, thick: 0.036, wild: 0.26, hues: ROCK, finish: COLD, keep: (p, a) => Math.cos(a) > -0.45 && Math.hypot(Math.abs(p[0]) - 0.235, p[1] - 0.15, p[2] - 0.19) > 0.085 });
        // Le bout du museau, d'une seule pierre.
        barrel(b, [[0.52, -0.012, 0.205, 0.122, 0.06], [0.64, -0.03, 0.15, 0.1, 0.055], [0.72, -0.04, 0.075, 0.055, 0.04], [0.735, -0.045, 0, 0]], 11, (_, a) => ROCK[Math.floor(a * 1.6) % 5], { ...COLD, vary: 0.07 });
        for (const s of SIDES) {
          dab(b.use('#ff8a2a', FIRE), { p: [s * 0.075, 0.036, 0.683], n: [s * 0.35, 0.5, 0.8] }, 0.02, 1.3, 6);
          // La lèvre de pierre, et la rangée de crocs.
          const lip = [0.0, 0.16, 0.32, 0.46, 0.58, 0.67].map((z) => place(SKULL, z, s * 1.72));
          stem(b, lip.map(({ p, n }) => add(p, n, 0.012)), (u) => 0.03 * (1 - u * 0.4), ROCK[3], { around: 6, steps: 2, finish: COLD });
          if (!far()) lip.slice(1, 5).forEach(({ p }, k) => b.use('#e9dcc2', FLAT).move(p[0] * 0.94, p[1] - 0.02, p[2] + (k % 2) * 0.03, () => b.size(1, -1, 1, () => b.lathe([[0.022, -0.01], [0.014, 0.03], [0, 0.07 - k * 0.008]], 5))));
          // L'arcade, en éclat.
          b.move(s * 0.24, 0.21, 0.17, () => b.turn(s * 0.85, () => b.roll(s * 0.35, () => b.pitch(0.25, () => b.use(ROCK[2], { ...COLD, vary: 0.05 }).box(0.2, 0.045, 0.13, { bevel: 0.012, taper: 0.7 })))));
          eye(b, s, [0.243, 0.15, 0.2], 0.056, { yaw: 0.9, up: 0.2, iris: '#ffb31e', lid: '#3a3136', ring: '#241d20', pupil: 'slit', dark: '#2a0d05' });
          // Trois houppes de pierre derrière la joue : ses branchies.
          b.joint('ear', [s * 0.26, 0.03, -0.12], () => {
            for (let k = 0; k < 3; k++) {
              const [y, z] = [0.1 - k * 0.085, -0.1 - k * 0.015];
              const line: Vec3[] = [[s * 0.24, y, z], [s * (0.36 + 0.02 * k), y + 0.09 - k * 0.07, z - 0.1], [s * (0.44 + 0.02 * k), y + 0.18 - k * 0.12, z - 0.24]];
              stem(b, line, (u) => 0.036 * (1 - u) ** 0.7 + 0.002, (u) => mix(ROCK[3], '#7a2f18', u), { around: 5, steps: 2, finish: COLD });
              if (!far()) for (let j = 1; j < 5; j++) {
                const f = j / 5;
                const p: Vec3 = [s * (0.24 + 0.2 * f + 0.02 * k * f), y + (0.18 - k * 0.12) * f, z - 0.24 * f * f - 0.02];
                for (const o of [-1, 1]) b.use('#ff6a14', FIRE).blade(p, [s * 0.35, o * 0.9, -0.55], 0.075 * (1.2 - f), 0.024, [0, 0.3, 1], 1, 0);
              }
            }
          }, s, s > 0 ? 0.2 : 0.7);
        }
        b.joint('jaw', [0, -0.04, -0.1], () => b.move(0, -0.07, 0.0, () => {
          b.skin(CHIN, (p, a) => (Math.cos(a) > 0.2 ? mix('#ff9c26', '#c4330c', Math.min(1, Math.abs(p[0]) * 3.4)) : lava(p)), { sides: 16, steps: 2, finish: FIRE });
          crust(b, CHIN, { sides: 12, rows: 6, gap: 0.02, thick: 0.03, hues: ROCK, finish: COLD, keep: (_, a) => Math.cos(a) < 0.12 });
          for (const s of SIDES) {
            stem(b, [0.0, 0.16, 0.32, 0.46, 0.57, 0.64].map((z) => add(place(CHIN, z, s * 1.45).p, [s * 0.008, 0.008, 0])), (u) => 0.026 * (1 - u * 0.4), ROCK[4], { around: 5, steps: 2, finish: COLD });
            if (!far()) [0.24, 0.38, 0.51].forEach((z, k) => b.use('#e9dcc2', FLAT).move(place(CHIN, z, s * 1.4).p[0] * 0.95, 0.03, z, () => b.lathe([[0.02, -0.01], [0.013, 0.03], [0, 0.066 - k * 0.008]], 5)));
          }
          b.use('#ffc85a', FIRE).move(0, 0.045, 0.24, () => b.ball(0.1, 0.022, 0.24, { detail: 1 }));
        }));
      })));
    });

    for (const s of SIDES) {
      const limb = (front: boolean): void => {
        const [hip, knee, ankle] = front ? [[0.4, 0.92, 0.5], [0.76, 0.8, 0.44], [0.8, 0.14, 0.6]] as const : [[0.38, 0.76, -0.56], [0.76, 0.72, -0.5], [0.8, 0.14, -0.64]] as const;
        leg(b, s, front ? (s > 0 ? 0.25 : 0.75) : s > 0 ? 0 : 0.5, [hip, knee, ankle], {
          thigh: () => {
            const path: Vec3[] = [[s * (hip[0] - 0.16), hip[1] - 0.02, hip[2]], [s * hip[0], hip[1], hip[2]], [s * (hip[0] + knee[0]) * 0.5, (hip[1] + knee[1]) / 2 + 0.05, (hip[2] + knee[2]) / 2], [s * knee[0], knee[1], knee[2]], [s * (knee[0] + 0.05), knee[1] - 0.05, knee[2]]];
            stem(b, path, (u) => (0.2 - 0.07 * u) * (u > 0.9 ? 0.75 : 1), (u, a) => lava([u, a * 0.3, hip[2]]), { around: 9, steps: 3, finish: FIRE });
            const half = far() ? 4 : 9;
            for (let k = 0; k < (far() ? 1 : 4); k++) for (let j = 0; j < half; j++) {
              // Des plaques en tuiles autour de la cuisse.
              const [u0, u1] = [0.16 + k * (far() ? 0.7 : 0.2), 0.16 + (k + 1) * (far() ? 0.72 : 0.2) - 0.022];
              const [a0, a1] = [((j + 0.09 + (k % 2) * 0.5) / half) * Math.PI * 2, ((j + 0.91 + (k % 2) * 0.5) / half) * Math.PI * 2];
              const on = (u: number, a: number, up: number): Vec3 => {
                const f = u * (path.length - 1);
                const i = Math.min(path.length - 2, Math.floor(f));
                const c: Vec3 = [0, 1, 2].map((q) => path[i][q] + (path[i + 1][q] - path[i][q]) * (f - i)) as unknown as Vec3;
                const r = 0.2 - 0.07 * u + up;
                return [c[0], c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r];
              };
              const lid = [on(u0, a0, 0.05), on(u0, a1, 0.05), on(u1, a1, 0.04), on(u1, a0, 0.04)];
              const foot = [on(u0, a0, -0.02), on(u0, a1, -0.02), on(u1, a1, -0.02), on(u1, a0, -0.02)];
              b.use(ROCK[(k * 3 + j) % 5], { ...COLD, vary: 0.06 });
              const quad = (q: Vec3[], out: Vec3): void => {
                const [p0, p1, p2] = q;
                const [e, f] = [add(p1, p0, -1), add(p2, p0, -1)];
                const nx = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
                b.face(nx[0] * out[0] + nx[1] * out[1] + nx[2] * out[2] < 0 ? [...q].reverse() : q);
              };
              const am = (a0 + a1) / 2;
              const out: Vec3 = [0, Math.cos(am), Math.sin(am)];
              quad(lid, out);
              quad([foot[0], foot[1], lid[1], lid[0]], [-s, 0, 0]);
              quad([foot[3], foot[2], lid[2], lid[3]], [s, 0, 0]);
              quad([foot[0], foot[3], lid[3], lid[0]], [0, -Math.sin(am) * -1, -Math.cos(am)]);
              quad([foot[1], foot[2], lid[2], lid[1]], [0, -Math.sin(am), Math.cos(am)]);
            }
          },
          shin: () => {
            const form = stalk([[knee[1] + 0.13, knee[2], 0, 0], [knee[1] + 0.07, knee[2], 0.11, 0.11], [knee[1] - 0.12, knee[2] + (ankle[2] - knee[2]) * 0.2, 0.125, 0.13], [0.36, knee[2] + (ankle[2] - knee[2]) * 0.65, 0.105, 0.11], [0.16, ankle[2], 0.12, 0.125], [0.09, ankle[2], 0, 0]]);
            b.move(s * 0.78, 0, 0, () => {
              b.skin(form, lava, { sides: 11, steps: 2, finish: FIRE });
              crust(b, form, { sides: 8, rows: 6, gap: 0.024, thick: 0.036, hues: ROCK, finish: COLD });
            });
          },
          foot: () => b.move(s * ankle[0], 0, 0, () => {
            const paw = stalk([[0.18, ankle[2], 0, 0], [0.155, ankle[2], 0.12, 0.13], [0.09, ankle[2] + 0.05, 0.16, 0.2], [0.03, ankle[2] + 0.06, 0.175, 0.22], [0, ankle[2] + 0.06, 0.16, 0.2], [-0.001, ankle[2] + 0.06, 0, 0]]);
            b.skin(paw, lava, { sides: 11, steps: 1, finish: FIRE });
            crust(b, paw, { sides: 8, rows: 3, gap: 0.018, thick: 0.032, hues: ROCK, finish: COLD, from: 0.6, to: 4 });
            claws(b, [0, 0.06, ankle[2] + 0.06], s * 0.25, 4, 0.5, 0.17, 0.034, ['#2a2328', '#ff7a1c'], { snow: 0, glow: 0 });
          }),
        });
      };
      limb(true);
      limb(false);
    }

    // La queue : cinq tronçons, qui s'enroulent quand elle dort.
    const line: ReadonlyArray<readonly [number, number, number]> = [[-0.86, 0.76, 0.25], [-1.18, 0.7, 0.2], [-1.5, 0.62, 0.155], [-1.82, 0.54, 0.115], [-2.12, 0.48, 0.075], [-2.42, 0.44, 0]];
    const link = (k: number): void => {
      if (k >= 5) return;
      const [[z0, y0, w0], [z1, y1, w1]] = [line[k], line[k + 1]];
      b.joint('tail', [0, y0, z0], () => {
        const form = round([[z1 - (k < 4 ? 0.05 : 0), y1, k < 4 ? w1 * 0.8 : 0, k < 4 ? w1 * 0.7 : 0], [z1 * 0.75 + z0 * 0.25, y1 * 0.75 + y0 * 0.25, w1 * 0.8 + w0 * 0.25, (w1 * 0.8 + w0 * 0.25) * 0.85], [(z0 + z1) / 2, (y0 + y1) / 2, (w0 + w1) * 0.52, (w0 + w1) * 0.44], [z0, y0, w0, w0 * 0.85], [z0 + 0.08, y0, w0 * 0.7, w0 * 0.6], [z0 + 0.12, y0, 0, 0]]);
        b.skin(form, lava, { sides: 10, steps: 2, finish: FIRE });
        crust(b, form, { sides: 9 - k, rows: 4, gap: 0.024, thick: 0.04 - k * 0.004, hues: ROCK, finish: COLD, from: 0.1, to: 4.2 });
        for (let j = 0; j < (far() ? 1 : 2); j++) {
          const at = z0 - 0.06 - j * 0.16;
          const high = 0.2 - k * 0.025;
          rooted(b, upon(form, at, 0, 0.02), 0, () => b.pitch(-0.5, () => b.use(ROCK[(k + j) % 5], { snow: 0.1, vary: 0.08 }).size(0.6, 1, 1.1, () => b.lathe([[0.075 - k * 0.008, -0.03], [0.05, high * 0.5], [0, high]], 5, { smooth: false, rough: 0.12, spin: j }))), { up: 0.1, sink: 0 });
        }
        link(k + 1);
      }, k + 1, k / 5);
    };
    link(0);
  });
  return b;
};
