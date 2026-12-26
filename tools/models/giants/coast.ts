import { dab, far, FLAT, lock, place, round, SIDES, stalk, stem, TAU } from '../fauna/craft.ts';
import { SHORE_FLORA } from '../flora/shore.ts';
import { type Vec3 } from '../lib/engine/math.ts';
import { mix } from '../lib/engine/mesh.ts';
import { add, Giant, grain, leg, rooted, scute, sod, tuft, upon } from './kit.ts';

/** Le crabe de la côte : une dune sur le dos, avec son oyat, ses coquillages, son bois flotté et un palmier couché par le vent. */

const SHELL = ['#a8482d', '#8c3822', '#c06a42', '#652617'] as const;
const WEED = ['#4f5a2a', '#6b6a2e', '#3c4a26', '#7a7432'] as const;
const PALE = ['#e2c299', '#cfa877', '#eedcbb'] as const;
const TIP = ['#3b2320', '#5a2f27'] as const;

const BODY = round([
  [-0.84, 0.94, 0, 0], [-0.78, 0.94, 0.46, 0.2, 0.18], [-0.5, 0.94, 0.86, 0.4, 0.26], [-0.1, 0.95, 1.06, 0.5, 0.3],
  [0.28, 0.96, 1.08, 0.46, 0.29], [0.58, 0.96, 0.86, 0.32, 0.24], [0.74, 0.95, 0.56, 0.2, 0.18], [0.8, 0.94, 0, 0],
], [[0.1, 1.5, 0.6, 0.2, 0.05]]);

/** La livrée : des marbrures sombres, un semis de points clairs. */
const crab = (p: Vec3): string => {
  const [g, h] = [grain(p, 7, 4), grain(p, 21, 8)];
  const base = mix(SHELL[0], g > 0 ? SHELL[2] : SHELL[3], Math.min(1, Math.abs(g) * 1.1));
  return h > 0.62 ? mix(base, PALE[1], 0.55) : base;
};
/** Une patte de crabe : trois tronçons renflés, du clair dessous, des pointes. */
const bone = (b: Giant, line: readonly Vec3[], from: number, to: number, spines = 3): void => {
  stem(b, line, (u) => (from + (to - from) * u) * (1 + 0.16 * Math.sin(u * Math.PI)) * (u < 0.04 || u > 0.97 ? 0.72 : 1), (u, a) => mix(crab([u, a * 0.4, line[0][2]]), PALE[1], Math.sin(a) < -0.55 ? 0.55 : 0), { around: 10, steps: 3, finish: { snow: 0.3 } });
  const [p, q] = [line[0], line[line.length - 1]];
  for (let k = 0; k < (far() ? 0 : spines); k++) {
    const f = (k + 0.7) / (spines + 0.3);
    const j = f * (line.length - 1);
    const i = Math.min(line.length - 2, Math.floor(j));
    const at: Vec3 = [0, 1, 2].map((c) => line[i][c] + (line[i + 1][c] - line[i][c]) * (j - i)) as unknown as Vec3;
    b.use(PALE[0], { vary: 0.05, snow: 0.2 }).move(at[0], at[1] + (from + (to - from) * f) * 0.95, at[2], () => b.roll(-(q[0] - p[0]) * 0.8, () => b.lathe([[0.03, -0.02], [0.018, 0.03], [0, 0.075]], 5)));
  }
};

export const hermit = (): Giant => {
  const b = new Giant(4601, 0.5);
  b.joint('trunk', [0, 0.95, 0], () => {
    b.skin(BODY, (p, a) => (Math.cos(a) < -0.2 ? mix(PALE[0], PALE[1], 0.5 + 0.5 * grain(p, 12)) : crab(p)), { sides: 30, steps: 3, finish: { snow: 0.4 } });
    // Le bord : des pointes émoussées, et des balanes.
    for (let k = 0; k < (far() ? 5 : 10); k++) for (const s of SIDES) {
      const z = -0.5 + (k / (far() ? 4 : 9)) * 1.14;
      const at = place(BODY, z, s * 1.42);
      b.use(k % 2 ? SHELL[2] : PALE[1], { vary: 0.06, snow: 0.4 });
      rooted(b, at, 0, () => b.lathe([[0.085, -0.04], [0.06, 0.04], [0.02, 0.11], [0, 0.125]], 7), { up: 0, sink: 0 });
    }
    for (let k = 0; k < (far() ? 3 : 12); k++) {
      const s = place(BODY, 0.45 + 0.22 * ((k * 0.618) % 1), (k % 2 ? 1 : -1) * (0.55 + ((k * 0.7548) % 1) * 0.7));
      rooted(b, s, k, () => {
        const r = 0.032 + 0.012 * (k % 3);
        b.use(PALE[2], { vary: 0.05, snow: 0.3 }).lathe([[r, 0], [r * 0.6, r * 1.2]], 7, { rough: 0.1 });
        b.use('#6a4a3c', FLAT).move(0, r * 1.05, 0, () => b.lathe([[r * 0.58, 0], [0, 0.002]], 6));
      }, { up: 0, sink: 0.005 });
    }
    // Des algues sèches sous la dune, des moules accrochées, et le front en dents de scie.
    for (let k = 0; k < (far() ? 10 : 46); k++) {
      const s = k % 2 ? 1 : -1;
      const z = -0.6 + ((k * 0.618) % 1) * 1.28;
      lock(b, place(BODY, z, s * (1.02 + 0.32 * ((k * 0.7548) % 1))), [s * 0.4, -1, z > 0.4 ? 0.9 : 0.1], 0.26 + 0.05 * (k % 4), 0.07 * (far() ? 2 : 1), WEED[k % 4], 0.14);
    }
    for (let k = 0; k < (far() ? 0 : 9); k++) rooted(b, place(BODY, 0.5 + 0.05 * (k % 3), -0.86 - k * 0.055), k, () => b.use(['#2c3350', '#3b4468', '#232842'][k % 3], { vary: 0.06, snow: 0.2 }).ball(0.022, 0.05, 0.036, { detail: 1 }), { up: 0.2, sink: 0 });
    for (let k = -3; k <= 3; k++) {
      const high = k === 0 ? 0.17 : 0.13 - Math.abs(k) * 0.012;
      b.use(k % 2 ? SHELL[2] : PALE[1], { vary: 0.06, snow: 0.4 }).move(k * 0.1, 1.07 - Math.abs(k) * 0.012, 0.715 - k * k * 0.008, () => b.turn(k * 0.12, () => b.pitch(1.15, () => b.lathe([[0.056, -0.05], [0.04, high * 0.4], [0, high]], 6))));
    }
    for (const [z, a] of [[0.5, 0], [0.42, 0.5], [0.42, -0.5]] as const) scute(b, BODY, [z, a], 0.12, 0.3, 0.03, [SHELL[0], SHELL[2], SHELL[1], SHELL[3]], true);

    // La dune : épaisse au milieu, ridée par le vent, une crête de travers.
    const dune = (p: Vec3): number => 1 + 1.15 * Math.exp(-(((p[0] - 0.12 + p[2] * 0.3) / 0.55) ** 2) - ((p[2] + 0.1) / 0.5) ** 2);
    sod(b, BODY, { from: 0.95, to: 5.3, thick: 0.13, lumps: 0.16, cols: 24, rows: 28, seed: 31, soil: ['#c9a56c', '#b08c57'], reach: (u, s) => 1.12 + 0.12 * Math.sin(u * 9 + s * 2), dip: dune, top: (p) => mix('#ffffff', '#d9cdb4', 0.5 + 0.5 * Math.sin((p[2] + p[0] * 0.35 + 0.05 * Math.sin(p[0] * 9)) * 44)) });
    const top = (at: number, a: number) => {
      const s = upon(BODY, at, a, 0);
      return { p: add(s.p, s.n, 0.115 * dune(s.p)), n: s.n };
    };
    for (let k = 0; k < (far() ? 5 : 14); k++) tuft(b, top(-0.55 + ((k + 0.5) / (far() ? 5 : 14)) * 1.0, (((k * 0.618) % 1) - 0.5) * 1.9), 5, 0.13, { tint: 0, hues: ['#a8a860', '#c2bb74', '#8f9a55'] });
    const grown = [
      ['dunegrass0', -0.3, 0.55, 0.62, 0.8], ['dunegrass1', 0.22, -0.5, 0.6, 0.8], ['shells', 0.34, 0.35, 0.6, 0.02], ['driftwood1', 0.12, 0.72, 0.5, 0.02],
      ['dunegrass0', -0.52, -0.42, 0.55, 0.8], ['seaholly', -0.02, -0.78, 0.5, 0.5], ['seapink', -0.5, 0.2, 0.55, 0.6], ['shells', -0.25, -0.62, 0.5, 0.02],
    ] as const;
    grown.forEach(([name, at, a, size, much], k) => {
      const s = top(at, a);
      b.joint('plant', s.p, () => rooted(b, s, name.startsWith('dune') ? 0.2 : k * 2.3, () => b.graft(SHORE_FLORA[name](), { tint: '#a8a860' }), { size, up: 0.7 }), much, (k * 0.37) % 1);
    });
    // Une étoile de mer.
    const star = top(0.42, -0.12);
    rooted(b, star, 0.4, () => {
      for (let k = 0; k < 5; k++) b.turn((k / 5) * TAU, () => stem(b, [[0, 0.012, 0], [0, 0.03, 0.06], [0, 0.012, 0.135]], (u) => 0.036 * (1 - u) ** 0.55, (u) => mix('#e8743c', '#f5b45e', u), { around: 6, steps: 2, finish: { snow: 0.4 } }));
    }, { up: 0.2, sink: 0 });
    // Le palmier, que le vent a couché.
    const foot = top(-0.12, 0.16);
    b.joint('plant', foot.p, () => rooted(b, foot, 0, () => {
      const trunk: Vec3[] = [[0, -0.08, 0], [0.05, 0.16, -0.04], [0.2, 0.42, -0.1], [0.42, 0.62, -0.14], [0.66, 0.74, -0.16]];
      stem(b, trunk, (u) => (0.062 - 0.026 * u) * (1 + 0.1 * Math.sign(Math.sin(u * 46))), (u) => (Math.sin(u * 46) > 0 ? '#a07b50' : '#84623e'), { around: 9, steps: 7, finish: { snow: 0.6 } });
      const crown: Vec3 = [0.7, 0.76, -0.165];
      const leaves = far() ? 6 : 10;
      for (let k = 0; k < leaves; k++) {
        const a = (k / leaves) * TAU + 0.3;
        const long = 0.52 + 0.1 * ((k * 3) % 4) * 0.4;
        // Le vent les couche toutes un peu du même côté.
        const d: Vec3 = [Math.sin(a) + 0.45, 0, Math.cos(a) - 0.1];
        const l = Math.hypot(d[0], d[2]);
        const on = (u: number): Vec3 => [crown[0] + (d[0] / l) * long * u, crown[1] + 0.26 * u * (1 - u) * 2.2 - 0.3 * u * u, crown[2] + (d[2] / l) * long * u];
        const side: Vec3 = [d[2] / l, 0, -d[0] / l];
        const steps = far() ? 3 : 8;
        for (let j = 0; j < steps; j++) for (const s of SIDES) {
          const u = (j + 0.6) / steps;
          const w = 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.1)) + 0.03;
          b.use(['#6f9c3c', '#85b048', '#5c8a35', '#9cbc55'][(j + k) % 4], { sway: 0.12 + 0.14 * u, vary: 0.06, snow: 0.7 }).blade(on(u - 0.1), [side[0] * s * w + (d[0] / l) * w * 0.8, -0.05 - 0.1 * u, side[2] * s * w + (d[2] / l) * w * 0.8], w * 1.35, far() ? 0.13 : 0.055, [side[0] * s * 0.3, 1, side[2] * s * 0.3], 1, 0.12 + 0.14 * u, 0.03);
        }
        if (!far()) b.use('#b7b465', { sway: 0.16, snow: 0.4 }).tube([on(0), on(0.35), on(0.7), on(1)], [0.011, 0.009, 0.006, 0.002], 3);
      }
      for (let k = 0; k < 3; k++) b.use('#6b4428', { vary: 0.08, snow: 0.3 }).move(crown[0] + Math.sin(k * 2.1) * 0.05, crown[1] - 0.05, crown[2] + Math.cos(k * 2.1) * 0.05, () => b.ball(0.045, 0.05, 0.045, { detail: far() ? 0 : 1 }));
    }, { up: 0.95, sink: 0 }), 0.3, 0.1);

    // Le visage : une bouche à volets, des antennes, deux yeux sur leurs pédoncules.
    for (const s of SIDES) {
      b.joint('jaw', [s * 0.17, 0.9, 0.7], () => {
        const form = stalk([[0.98, 0.72, 0, 0], [0.95, 0.73, 0.075, 0.05], [0.84, 0.77, 0.085, 0.06], [0.72, 0.76, 0.06, 0.05], [0.66, 0.74, 0, 0]]);
        b.move(s * 0.092, 0, 0, () => b.skin(form, (p) => mix(PALE[0], SHELL[2], Math.max(0, Math.sin(p[1] * 60)) * 0.4), { sides: 10, steps: 2, finish: { snow: 0 } }));
        for (let k = 0; k < (far() ? 2 : 5); k++) lock(b, { p: [s * (0.05 + k * 0.022), 0.7 + k * 0.006, 0.79], n: [0, -0.2, 1] }, [s * 0.1, -1, 0.25], 0.1, 0.03, PALE[k % 3], 0.2);
      }, s, 0);
      stem(b, [[s * 0.09, 1.02, 0.72], [s * 0.15, 1.12, 0.86], [s * 0.28, 1.16, 1.04], [s * 0.44, 1.1, 1.2]], (u) => 0.018 * (1 - u) + 0.003, (u) => mix(SHELL[0], PALE[0], u), { around: 5, steps: 3, finish: { snow: 0 } });
      b.joint('stalk', [s * 0.27, 1.06, 0.68], () => {
        stem(b, [[s * 0.27, 1.0, 0.64], [s * 0.3, 1.1, 0.74], [s * 0.34, 1.2, 0.8]], (u) => 0.085 - 0.018 * u, (u, a) => mix(crab([u, a, 1]), PALE[1], u * 0.4), { around: 9, steps: 3, finish: { snow: 0.1 } });
        b.move(s * 0.345, 1.235, 0.81, () => b.size(0.84, 0.84, 0.84, () => {
          b.use('#15110f', { vary: 0, snow: 0 }).ball(0.086, 0.094, 0.086, { detail: far() ? 1 : 2 });
          // L'iris couché des crabes, qui luit un peu.
          b.use('#d98a2a', { vary: 0, snow: 0, glow: 3 }).turn(s * 0.25, () => {
            const n = far() ? 5 : 11;
            const on = (f: number, y: number): Vec3 => [Math.sin(f) * 0.0885, y, Math.cos(f) * 0.0885];
            const high = (f: number): number => 0.03 * Math.sqrt(Math.max(0, 1 - (f / 1.05) ** 2));
            for (let k = 0; k < n; k++) {
              const [a, c] = [-1.05 + (k / n) * 2.1, -1.05 + ((k + 1) / n) * 2.1];
              const all = [on(a, -high(a)), on(c, -high(c)), on(c, high(c)), on(a, high(a))];
              b.face(all.filter((p, i) => Math.hypot(...add(p, all[(i + 1) % 4], -1)) > 1e-4));
            }
          });
          b.use('#0c0908', { vary: 0, snow: 0 }).turn(s * 0.25, () => dab(b, { p: [0, 0, 0.088], n: [0, 0, 1] }, 0.03, 0.72, 8));
          dab(b.use('#fffaf0', { vary: 0, snow: 0 }), { p: [-s * 0.026, 0.03, 0.079], n: [-s * 0.3, 0.3, 0.85] }, 0.01, 1, 6);
        }));
        b.joint('lid', [s * 0.345, 1.235, 0.81], () => b.move(s * 0.345, 1.235, 0.81, () => b.size(0.84, 0.84, 0.84, () => {
          const cap = (R: number, f0: number, f1: number): Vec3[][] => Array.from({ length: far() ? 3 : 6 }, (_, k) => {
            const f = f0 + (f1 - f0) * (k / (far() ? 2 : 5));
            return Array.from({ length: far() ? 5 : 9 }, (_, j): Vec3 => {
              const a = -1.5 + (j / (far() ? 4 : 8)) * 3;
              return [R * Math.sin(a), R * 1.08 * Math.cos(a) * Math.sin(f), R * Math.cos(a) * Math.cos(f)];
            });
          });
          b.turn(s * 0.25, () => b.sheet(cap(0.099, -0.7, 1.9), (_, __, k) => (k === 0 ? SHELL[3] : SHELL[0]), { ...FLAT, vary: 0.02 }));
        })), s * 0.25, 0);
      }, s, s > 0 ? 0.2 : 0.7);
    }

    // Les pinces : la droite, énorme, pour briser ; la gauche, plus fine.
    for (const s of SIDES) {
      const k = s > 0 ? 1.18 : 0.92;
      const [shoulder, elbow, wrist]: Vec3[] = [[s * 0.62, 0.9, 0.58], [s * 1.06, 0.92, 0.86], [s * 0.92, 0.72, 1.18]];
      b.joint('arm', shoulder, () => {
        bone(b, [[s * 0.5, 0.9, 0.5], shoulder, [s * 0.86, 0.95, 0.74], elbow], 0.13 * k, 0.15 * k, 2);
        b.joint('fore', elbow, () => {
          bone(b, [elbow, [s * 1.06, 0.88, 1.02], wrist], 0.155 * k, 0.12 * k, 2);
          b.joint('claw', wrist, () => b.move(wrist[0], wrist[1], wrist[2], () => b.turn(-s * 0.32, () => {
            // La main, son doigt fixe.
            const palm = round([[-0.06, 0, 0, 0], [0.0, 0, 0.1 * k, 0.12 * k], [0.18, 0.01, 0.155 * k, 0.21 * k, 0.2 * k], [0.36, 0.0, 0.14 * k, 0.19 * k, 0.2 * k], [0.46, -0.04, 0.1 * k, 0.1 * k, 0.16 * k], [0.5, -0.06, 0, 0]], [[0.22, 1.57, 0.12, 0.6, 0.03]]);
            b.skin(palm, (p, a) => mix(crab([p[0], p[1], p[2] + s]), PALE[1], Math.cos(a) < -0.5 ? 0.6 : 0), { sides: 16, steps: 3, finish: { snow: 0.4 } });
            stem(b, [[0, -0.1 * k, 0.36], [0, -0.13 * k, 0.56 * k], [0, -0.09 * k, 0.76 * k], [0, 0.0, 0.92 * k]], (u, a) => 0.095 * k * (1 - u) ** 0.6 * (1 + 0.12 * Math.max(0, Math.sin(u * 30)) * Math.max(0, Math.sin(a))), (u) => (u > 0.62 ? TIP[0] : mix(SHELL[0], TIP[1], u * 1.4)), { around: 10, steps: 4, finish: { snow: 0.2 } });
            for (let j = 0; j < (far() ? 1 : 5); j++) rooted(b, place(palm, 0.06 + j * 0.08, 0.25 * Math.sin(j * 2)), 0, () => b.use(PALE[0], { snow: 0.3 }).lathe([[0.03, -0.01], [0.018, 0.03], [0, 0.06]], 5), { up: 0, sink: 0 });
            b.joint('pinch', [0, 0.1 * k, 0.36], () => stem(b, [[0, 0.09 * k, 0.32], [0, 0.17 * k, 0.5 * k], [0, 0.17 * k, 0.7 * k], [0, 0.05 * k, 0.94 * k]], (u, a) => 0.088 * k * (1 - u) ** 0.55 * (1 + 0.14 * Math.max(0, Math.sin(u * 30 + 1)) * Math.max(0, -Math.sin(a))), (u) => (u > 0.58 ? TIP[0] : mix(SHELL[2], TIP[1], u * 1.4)), { around: 10, steps: 4, finish: { snow: 0.2 } }), s, 0);
          })), s, 0);
        }, s, 0);
      }, s, 0);
    }

    // Trois paires de pattes, qui se posent sur leur pointe.
    [0.3, -0.06, -0.42].forEach((z, i) => {
      for (const s of SIDES) {
        const out = [0.26, 0.02, -0.3][i];
        const when = (i * 0.34 + (s > 0 ? 0 : 0.5)) % 1;
        const [hip, knee, ankle]: Vec3[] = [[0.8, 0.88, z], [1.2, 1.08, z + out * 0.7], [1.5, 0.3, z + out * 1.35]];
        const at = ([x, y, d]: Vec3): Vec3 => [s * x, y, d];
        leg(b, s, when, [hip, knee, ankle], {
          thigh: () => bone(b, [at([0.66, 0.86, z]), at(hip), at([1.02, 1.03, z + out * 0.4]), at(knee)], 0.11, 0.12, 2),
          shin: () => bone(b, [at(knee), at([1.36, 0.8, z + out]), at(ankle)], 0.125, 0.075, 2),
          foot: () => stem(b, [at([ankle[0], ankle[1] + 0.03, ankle[2]]), at([ankle[0] + 0.05, 0.2, ankle[2] + 0.01]), at([ankle[0] + 0.05, 0.0, ankle[2] + 0.02])], (u) => 0.078 * (1 - u) ** 0.6 + 0.004, (u) => mix(SHELL[0], TIP[0], Math.min(1, u * 1.5)), { around: 8, steps: 3, finish: { snow: 0.2 } }),
        });
      }
    });
  });
  return b;
};
