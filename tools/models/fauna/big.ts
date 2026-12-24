import { blot, cloven, type Coat, cover, cup, dab, far, FLAT, flip, type Form, girdle, lock, locks, looks, mien, part, type Pieces, place, plush, ramp, round, sash, seam, shanks, SIDES, stalk, stem, tongue } from './craft.ts';
import { cross, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { type Builder, mix } from '../lib/engine/mesh.ts';

/** Les grandes bêtes : cerf, aurochs, sanglier, élan, bouquetin et chèvre. */

// ------------------------------------------------------- les façons communes

/** Un pelage qui s'éclaircit du dos au ventre ; la lisière du ventre ondule, elle n'est pas tirée au cordeau. */
const hide = (c: Coat, low = -0.5, soft = 0.12) => (p: Vec3, a: number): string => {
  const v = Math.cos(a) + (Math.cos(a) < 0 ? 0.07 * Math.sin(p[2] * 34 + 1) : 0);
  return ramp([[low - soft, c.belly], [low + soft, c.flank], [0.05, c.flank], [0.5, c.coat], [0.72, mix(c.coat, c.back, 0.25)], [0.98, c.back]], v);
};
/** Une truffe : un coussin arrondi, deux narines en virgule. */
const nose = (b: Builder, [y, z]: readonly [number, number], w: number, h: number, hue: string, hole: string): void => {
  const pad = round([[z - h * 1.1, y + h * 0.35, w * 0.7, h * 0.5], [z - h * 0.2, y, w, h], [z + h * 0.45, y - h * 0.1, w * 0.72, h * 0.72], [z + h * 0.62, y - h * 0.12, 0, 0]]);
  cover(b, pad, (_, a) => (Math.cos(a) > 0.5 ? mix(hue, '#ffffff', 0.1) : hue), { sides: 8, steps: 1, finish: FLAT });
  if (!far()) for (const s of SIDES) dab(b.use(hole, FLAT), place(pad, z + h * 0.42, s * 1.2), h * 0.24, 1.2);
};

// ------------------------------------------------------- le cerf

const DEER = [
  { coat: '#b0592a', back: '#7f3d1d', flank: '#c06a34', belly: '#f3dcb2', leg: '#6d3a20', neck: '#7c3c1d', nose: '#33211c' },
  { coat: '#c67c42', back: '#a35c2e', flank: '#d48f55', belly: '#fae9c9', leg: '#97592f', neck: '#c0763c', nose: '#3b2620' },
  { coat: '#d4853f', back: '#b1642c', flank: '#e29f5c', belly: '#fff0d6', leg: '#b8743e', neck: '#d4853f', nose: '#4a302a' },
];
const deer = (look: number): Pieces => {
  const c = DEER[look];
  const [stag, doe, fawn] = [look === 0, look === 1, look === 2];
  const w = stag ? 1.06 : 0.95;
  const chest = round(
    [[-0.12, 0.0, 0.112 * w, 0.122, 0.116], [-0.05, 0, 0.139 * w, 0.14, 0.142], [0.02, 0, 0.142 * w, 0.141, 0.149], [0.12, 0.0, 0.156 * w, 0.154, 0.182], [0.22, 0.012, 0.146 * w, 0.158, 0.186], [0.305, 0.03, 0.104 * w, 0.118, 0.142], [0.348, 0.036, 0, 0]],
    [[0.17, 0.62, 0.09, 0.45, 0.014], [0.2, 1.75, 0.08, 0.6, 0.016]],
  );
  const rump = round(
    [[0.12, 0, 0.112 * w, 0.122, 0.112], [0.05, 0, 0.137 * w, 0.139, 0.142], [-0.02, 0, 0.137 * w, 0.14, 0.139], [-0.12, 0.004, 0.148 * w, 0.15, 0.136], [-0.225, 0, 0.142 * w, 0.15, 0.15], [-0.295, -0.005, 0.096 * w, 0.112, 0.118], [-0.326, -0.01, 0, 0]],
    [[-0.08, 1.75, 0.05, 0.6, -0.01], [-0.2, 0.75, 0.09, 0.45, 0.014], [-0.2, 1.7, 0.08, 0.6, 0.012]],
  );
  const coat = hide(c);
  /** Les taches du faon : deux rangs le long de l'échine, puis semées sur le flanc. */
  const dapple = (b: Builder, form: Form, where: ReadonlyArray<readonly [number, number, number]>): void => {
    if (fawn) for (const [z, a, r] of where) for (const s of SIDES) if (!far() || a < 0.7) dab(b.use('#fff6e2', FLAT), place(form, z, s * a), r * (far() ? 1.3 : 1), 0.85, 6);
  };
  return {
    trunk: plush(5101, (b) => {
      cover(b, chest, coat, { sides: stag ? 15 : 16, steps: 1.67 });
      dapple(b, chest, [[-0.01, 0.34, 0.013], [0.05, 0.38, 0.014], [0.11, 0.36, 0.013], [0.17, 0.4, 0.012], [0.02, 0.78, 0.016], [0.085, 0.84, 0.017], [0.15, 0.8, 0.015], [0.05, 1.22, 0.014], [0.12, 1.25, 0.015], [0.2, 1.1, 0.012]]);
      // Le poitrail : des mèches claires qui descendent entre les pattes.
      if (!fawn) locks(b, chest, [[0.3, 2.5], [0.27, 2.85], [0.2, 2.75], [0.14, Math.PI]], (s) => [s.p[0] * 0.5, -1, -0.5], stag ? 0.085 : 0.06, 0.055, [c.belly, mix(c.belly, c.flank, 0.35)]);
    }),
    rump: plush(5102, (b) => {
      // Le miroir clair des fesses, ourlé de sombre : des facettes au milieu, un bord lisse posé dessus.
      const edge = (a: number): number => -0.256 - 0.03 * Math.cos(a) + 0.004 * Math.sin(a * 4);
      cover(b, rump, (p, a) => (edge(a) - p[2] > 0.012 ? '#ffefd0' : coat(p, a)), { sides: stag ? 15 : 16, steps: 1.67 });
      if (!far()) girdle(b, rump, 2.7, (a) => [edge(a) + 0.013, edge(a)], mix(c.back, c.leg, 0.5));
      girdle(b, rump, 2.7, (a) => [edge(a), edge(a) - 0.026], '#ffefd0');
      dapple(b, rump, [[-0.03, 0.36, 0.013], [-0.085, 0.4, 0.014], [-0.14, 0.37, 0.013], [-0.195, 0.42, 0.012], [-0.055, 0.82, 0.016], [-0.115, 0.78, 0.016], [-0.175, 0.86, 0.015], [-0.03, 1.22, 0.014], [-0.1, 1.2, 0.014]]);
    }),
    neck: plush(5103, (b) => {
      const g = stag ? 1.16 : 0.9;
      const neck = stalk([[-0.115, 0.02, 0, 0], [-0.07, 0.012, 0.066 * g, 0.074 * g], [0, 0, 0.084 * g, 0.1 * g], [0.08, 0.002, 0.074 * g, 0.09 * g], [0.17, 0.004, 0.06 * g, 0.072 * g], [0.265, 0, 0.055, 0.06]], [[0.03, 1.2, 0.08, 0.5, 0.008]]);
      cover(b, neck, (p, a) => (stag ? ramp([[-0.7, mix(c.neck, c.back, 0.6)], [0.3, c.neck], [0.9, mix(c.neck, c.leg, 0.4)]], Math.cos(a)) : ramp([[-0.8, c.back], [-0.2, c.coat], [0.55, c.flank], [0.72, c.belly]], Math.cos(a) + 0.06 * Math.sin(p[1] * 60))), { sides: 13, steps: 1.75 });
      // La fraise du mâle : trois rangs de mèches longues, du plus sombre au plus clair.
      if (stag) for (const [y, n, l, hue] of [[0.062, 4, 0.1, '#5f2f17'], [0.1, 4, 0.1, '#74391a'], [0.155, 3, 0.09, '#8c4a24']] as const) {
        locks(b, neck, Array.from({ length: n }, (_, k) => [y + (k % 2) * 0.02, k * 0.42] as const), (s) => [s.p[0] * 2.4, -1, 0.15], l, 0.07, [hue, mix(hue, c.coat, 0.25)], 0.4);
      }
    }),
    head: plush(5104, (b) => {
      const skull = round(
        [[-0.054, 0.03, 0, 0], [-0.03, 0.032, 0.056, 0.054, 0.052], [0.03, 0.034, 0.078, 0.071, 0.068], [0.09, 0.02, 0.064, 0.058, 0.062], [0.145, 0.0, 0.043, 0.039, 0.045], [0.196, -0.008, 0.04, 0.031, 0.037], [0.222, -0.01, 0.024, 0.019, 0.022], [0.23, -0.012, 0, 0]],
        [[0.075, 0.95, 0.03, 0.4, 0.007], [0.05, 1.95, 0.04, 0.5, 0.006], [0.115, 1.25, 0.03, 0.5, -0.005], [0.2, 2.1, 0.02, 0.6, 0.004]],
      );
      const face = stag ? c.coat : c.flank;
      cover(b, skull, (p, a) => {
        const [v, z] = [Math.cos(a), p[2]];
        // Le museau clair fond vers la joue.
        const pale = Math.max(1 - (v - 0.25) / 0.9 - (0.2 - z) * 12, z > 0 ? (-0.3 - v) / 0.3 : 0);
        if (pale > 0) return mix(face, c.belly, Math.min(1, pale));
        // Le chanfrein sombre s'affine vers le nez.
        if (v > 0.72 + Math.max(0, z - 0.06) * 0.9) return z > 0.03 ? mix(c.back, c.coat, 0.25) : c.back;
        return ramp([[0, face], [0.8, mix(face, c.back, 0.4)]], v);
      }, { sides: 15, steps: 1.72 });
      nose(b, [0.004, 0.222], 0.024, 0.018, c.nose, '#120b09');
      if (!far()) for (const s of SIDES) seam(b, skull, [[0.219, 2.55], [0.19, s * 2.28], [0.158, s * 2.12], [0.142, s * 1.98]].map(([z, a]) => [z, Math.abs(a) * s] as const), 0.0065, mix(c.nose, c.leg, 0.4));
      // Un épi entre les oreilles.
      if (!stag) locks(b, skull, [[0.0, 0], [0.012, 0.35]], () => [0, 0.2, 1], 0.05, 0.04, [c.back, c.coat], 0.3);
      else locks(b, skull, [[0.03, 0], [0.022, 0.4], [0.05, 0.22]], () => [0, 0.1, 1], 0.055, 0.045, [c.back, c.neck], 0.35);
    }, 0.35, 300),
    ...mien(5105, [0.066, 0.046, 0.078], fawn ? 0.027 : 0.0235, { lid: mix(c.coat, c.back, 0.3), ring: mix(c.belly, c.flank, 0.4), lash: doe, droop: stag ? 0.02 : 0.1, heavy: stag ? 0.22 : 0.16 }),
    ear: part(5107, cup(0.13, fawn ? 0.09 : 0.084, c.coat, '#f4cdb0', c.back, '#fff4e2'), 0.2),
    ...(stag && { antlers: plush(5108, (b) => {
      const beam: Vec3[] = [[0.032, 0.085, 0.005], [0.072, 0.165, -0.045], [0.14, 0.255, -0.07], [0.172, 0.345, -0.045], [0.15, 0.435, 0.005]];
      const tines: Vec3[][] = [
        [[0.042, 0.112, -0.01], [0.064, 0.132, 0.06], [0.07, 0.2, 0.1]],
        [[0.062, 0.15, -0.035], [0.1, 0.17, 0.02], [0.112, 0.225, 0.05]],
        [[0.12, 0.232, -0.065], [0.155, 0.25, 0.0], [0.156, 0.31, 0.035]],
        [[0.165, 0.32, -0.055], [0.212, 0.36, -0.08], [0.228, 0.425, -0.075]],
        [[0.172, 0.355, -0.04], [0.142, 0.4, -0.085], [0.13, 0.45, -0.09]],
      ];
      // Brun et perlé à la meule, ivoire aux pointes.
      const horny = (u: number): string => ramp([[0, '#8d6a42'], [0.35, '#c9a56c'], [0.8, '#f0dcae'], [1, '#fff4d8']], u);
      for (const s of SIDES) {
        stem(b, flip(beam, s), (u) => (u < 0.03 ? 0.03 : u > 0.99 ? 0 : lerp(0.022, 0.009, u) * (1 + 0.07 * Math.sin(u * 50))), horny, { around: 5 });
        tines.forEach((t, k) => stem(b, flip(t, s), (u) => 0.0165 * (1 - u) ** 0.6, (u) => horny(0.3 + k * 0.06 + u * 0.6), { around: 4 }));
      }
    }, 0.2) }),
    ...shanks(5110, { hind: [0.25, 0.275, 0.05], fore: [0.23, 0.25, 0.05], thick: [0.077, 0.031, 0.0225], coat: mix(c.coat, c.flank, 0.5), knee: mix(c.coat, c.leg, 0.6), sock: c.leg, cuff: mix(c.leg, c.belly, 0.25) }, cloven(0.05, 0.029, '#2e211d', mix(c.leg, c.belly, 0.2))),
    tail: plush(5117, (b) => {
      const tail = stalk([[0.02, 0, 0.014, 0.014], [-0.03, -0.004, 0.032, 0.022], [-0.085, 0, 0.026, 0.017], [-0.125, 0.004, 0, 0]]);
      cover(b, tail, (_, a) => (Math.cos(a) > -0.2 ? '#fff3da' : c.back), { sides: 8, steps: 1.7 });
      if (doe) locks(b, tail, [[-0.07, 0.5], [-0.05, 1.4]], () => [0, -1, 0], 0.07, 0.03, ['#fff3da'], 0.2);
    }),
  };
};

// ------------------------------------------------------- l'aurochs

const AUROCHS = [
  { coat: '#4b2f24', back: '#35211a', flank: '#5a3a2b', belly: '#7a553f', leg: '#2c1c17', lock: '#8a5532', ring: '#f1e2c4' },
  { coat: '#94552f', back: '#6d3a20', flank: '#a9673e', belly: '#d3a77c', leg: '#5a3421', lock: '#b87848', ring: '#f8ead0' },
  { coat: '#dcae7a', back: '#bd8a58', flank: '#e8c193', belly: '#fbead0', leg: '#c0915f', lock: '#f3d6ac', ring: '#fff6e4' },
];
const aurochs = (look: number): Pieces => {
  const c = AUROCHS[look];
  const [bull, cow, calf] = [look === 0, look === 1, look === 2];
  const w = bull ? 1.05 : 0.95;
  const hump = bull ? 1.12 : 0.94;
  const chest = round(
    [[-0.17, 0, 0.19 * w, 0.2, 0.19], [-0.07, 0, 0.234 * w, 0.236, 0.242], [0.03, 0, 0.241 * w, 0.243, 0.256], [0.16, 0.0, 0.262 * w, 0.283 * hump, 0.296], [0.3, 0.0, 0.244 * w, 0.306 * hump, 0.305], [0.42, 0.02, 0.172 * w, 0.232 * hump, 0.252], [0.487, 0.03, 0, 0]],
    [[0.26, 0.95, 0.12, 0.45, bull ? 0.028 : 0.014], [0.3, 1.75, 0.1, 0.55, 0.026], [0.1, 1.7, 0.05, 0.6, -0.008]],
  );
  const rump = round(
    [[0.16, 0, 0.19 * w, 0.205, 0.19], [0.07, 0, 0.233 * w, 0.236, 0.242], [-0.03, 0, 0.235 * w, 0.24, 0.236], [-0.18, 0, 0.24 * w, 0.242, 0.222], [-0.34, -0.004, 0.22 * w, 0.236, 0.215], [-0.44, -0.015, 0.142 * w, 0.17, 0.168], [-0.482, -0.02, 0, 0]],
    [[-0.12, 1.75, 0.07, 0.6, -0.014], [-0.31, 0.85, 0.1, 0.4, 0.024], [-0.3, 1.75, 0.11, 0.6, 0.02]],
  );
  const coat = hide(c, bull ? -0.86 : -0.68, 0.14);
  return {
    trunk: plush(5201, (b) => {
      cover(b, chest, coat, { sides: 17, steps: 1.67 });
      // La raie claire du taureau, tout le long de l'échine.
      if (bull) {
        sash(b, chest, 0, -0.1, 0.35, (u) => 0.085 * (1 - u) ** 0.45, mix('#c9995f', c.back, 0.55), 0.003);
        sash(b, chest, 0, -0.1, 0.32, (u) => 0.045 * (1 - u) ** 0.45, '#d3a469', 0.007);
      }
      if (!calf) locks(b, chest, [[0.4, 2.6], [0.36, 2.95], [0.29, 2.8]], (q) => [q.p[0], -1, -0.4], 0.1, 0.08, [c.flank, c.belly], 0.3);
    }),
    rump: plush(5202, (b) => {
      cover(b, rump, coat, { sides: 17, steps: 1.67 });
      if (bull) {
        sash(b, rump, 0, 0.1, -0.33, (u) => 0.085 * (1 - u) ** 0.45, mix('#c9995f', c.back, 0.55), 0.003);
        sash(b, rump, 0, 0.1, -0.3, (u) => 0.045 * (1 - u) ** 0.45, '#d3a469', 0.007);
      }
      // Le pis de la vache.
      if (cow) {
        cover(b, stalk([[-0.16, -0.24, 0.07, 0.08], [-0.22, -0.24, 0.074, 0.084], [-0.262, -0.24, 0.044, 0.05], [-0.274, -0.24, 0, 0]]), '#eab398', { sides: 8, steps: 1 });
        if (!far()) for (const q of SIDES) for (const z of [-0.21, -0.272]) stem(b, [[q * 0.03, -0.25, z], [q * 0.036, -0.292, z]], (u) => 0.012 * (1 - u * 0.5), '#dd977f', { around: 4, steps: 1 });
      }
    }),
    neck: plush(5203, (b) => {
      const neck = stalk([[-0.17, 0.04, 0, 0], [-0.11, 0.03, 0.124 * w, 0.136], [-0.01, 0.005, 0.165 * w, 0.2], [0.07, 0.0, 0.156 * w, 0.196], [0.15, 0.0, 0.136 * w, 0.16], [0.235, 0, 0.112, 0.122]], [[0.02, 1.3, 0.1, 0.5, 0.012]]);
      cover(b, neck, (_, a) => ramp([[-0.98, c.back], [-0.6, c.coat], [0.1, bull ? c.coat : c.flank], [0.9, c.flank]], Math.cos(a)), { sides: 14, steps: 1.5 });
      // Le fanon, souple et plissé, pend sous la gorge.
      const flap = stalk([[0.215, 0.085, 0, 0], [0.17, 0.1, 0.03, 0.062], [0.08, 0.15, 0.034, 0.096], [-0.03, 0.186, 0.03, 0.104], [-0.12, 0.178, 0.018, 0.066], [-0.16, 0.16, 0, 0]], [[0.12, 0.4, 0.025, 0.5, 0.012], [0.02, 0.4, 0.025, 0.5, 0.014], [-0.075, 0.4, 0.022, 0.5, 0.01]]);
      cover(b, flap, (_, a) => (Math.cos(a) > 0.6 ? c.belly : c.flank), { sides: 8, steps: 1.8 });
    }),
    head: plush(5204, (b) => {
      const skull = round(
        [[-0.078, 0.02, 0, 0], [-0.05, 0.02, 0.09, 0.082, 0.082], [0.04, 0.025, 0.124, 0.104, 0.102], [0.13, 0.0, 0.102, 0.084, 0.096], [0.215, -0.028, 0.08, 0.062, 0.07], [0.285, -0.042, 0.083, 0.056, 0.064], [0.322, -0.046, 0.06, 0.038, 0.046], [0.336, -0.046, 0, 0]],
        [[0.085, 0.95, 0.04, 0.4, 0.012], [0.07, 2.0, 0.06, 0.5, 0.012], [0.17, 1.2, 0.04, 0.5, -0.008], [0.29, 1.5, 0.03, 0.5, 0.008]],
      );
      cover(b, skull, (p, a) => {
        const [v, z] = [Math.cos(a), p[2]];
        // Le museau : un anneau clair qui se fond vers les joues.
        const face = v > 0.66 && z > 0 ? mix(c.coat, c.lock, bull ? 0.25 : 0.4) : ramp([[-0.95, c.belly], [-0.4, c.flank], [0.3, c.coat], [1, mix(c.coat, c.back, 0.3)]], v);
        return ramp([[0.14, face], [0.2, mix(face, c.ring, 0.5)], [0.245, c.ring], [0.3, c.ring], [0.312, mix(c.ring, '#4a342d', 0.6)]], z + 0.02 * v);
      }, { sides: 16, steps: 1.72 });
      // Un mufle large et humide.
      const pad = round([[0.292, -0.028, 0.05, 0.03, 0.026], [0.318, -0.036, 0.058, 0.034, 0.028], [0.342, -0.042, 0.042, 0.022, 0.02], [0.35, -0.043, 0, 0]]);
      const damp = calf ? '#8b5c50' : '#33231f';
      cover(b, pad, (_, a) => (Math.cos(a) > 0.3 ? mix(damp, '#ffffff', 0.12) : damp), { sides: 10, steps: 1, finish: FLAT });
      if (!far()) for (const q of SIDES) {
        dab(b.use('#120b0a', FLAT), place(pad, 0.341, q * 1.15), 0.0095, 1.3, 6);
        seam(b, skull, [[0.322, q * 2.5], [0.285, q * 2.2], [0.23, q * 2.08], [0.19, q * 1.95]], 0.01, mix(damp, c.leg, 0.4));
      }
      // Le toupet frisé entre les cornes, en boucles qui retombent sur le front.
      const curl: ReadonlyArray<readonly [number, number]> = calf ? [[0.0, 0], [0.01, 0.4], [0.05, 0.18]] : [[-0.03, 0], [-0.025, 0.42], [0.012, 0.2], [0.016, 0.62], [0.055, 0], [0.056, 0.42], [0.095, 0.2]];
      locks(b, skull, curl, (q) => [q.p[0] * 5, 0, 1], calf ? 0.06 : bull ? 0.095 : 0.075, calf ? 0.045 : 0.062, [c.lock, mix(c.lock, c.coat, 0.4), mix(c.lock, '#ffffff', 0.08)], 0.45);
    }, 0.35, 300),
    ...mien(5205, [0.107, 0.042, 0.092], calf ? 0.034 : 0.031, { out: 1.0, lid: mix(c.coat, c.back, 0.3), ring: bull ? '#a9805e' : mix(c.belly, c.flank, 0.4), lash: cow, droop: bull ? -0.06 : 0.1, heavy: bull ? 0.3 : 0.16 }),
    ear: part(5207, cup(0.15, 0.1, c.coat, calf ? '#f3c3a4' : '#dba184', c.leg, mix(c.ring, c.coat, 0.2)), 0.2),
    ...(!calf && { horns: plush(5208, (b) => {
      // La lyre : dehors, en avant, puis vers le ciel. La vache a la même, plus fine et plus serrée.
      const line: Vec3[] = bull
        ? [[0.075, 0.095, 0.0], [0.185, 0.14, -0.005], [0.275, 0.19, 0.05], [0.305, 0.275, 0.14], [0.265, 0.38, 0.185]]
        : [[0.075, 0.095, 0.0], [0.155, 0.135, 0.0], [0.21, 0.17, 0.045], [0.225, 0.24, 0.1], [0.195, 0.32, 0.125]];
      const g = bull ? 1 : 0.72;
      const hue = (u: number): string => ramp([[0, '#8d7455'], [0.14, '#d9c49a'], [0.3, '#f6ead0'], [0.66, '#efe0bc'], [0.8, '#7a6250'], [0.9, '#33231f']], u);
      for (const q of SIDES) stem(b, flip(line, q), (u) => (u < 0.02 ? 0.047 : lerp(0.043, 0.02, u) * (1 - u ** 7) * (1 + (u < 0.35 ? 0.05 * Math.sin(u * 90) : 0))) * g, hue, { around: 7, steps: 2.25 });
    }, 0.2) }),
    ...shanks(5210, { hind: [0.33, 0.33, 0.075], fore: [0.29, 0.29, 0.075], thick: [0.128, 0.058, 0.044], coat: mix(c.coat, c.flank, 0.5), knee: mix(c.coat, c.leg, 0.6), sock: c.leg, cuff: bull ? '#d9c39c' : mix(c.leg, c.ring, calf ? 0.5 : 0.3) }, cloven(0.075, 0.05, calf ? '#5a4034' : '#2a1e1a', bull ? '#c9b189' : mix(c.leg, c.ring, 0.3))),
    tail: plush(5217, (b) => {
      const tail = stalk([[0.03, 0, 0.026, 0.026], [-0.1, 0, 0.019, 0.019], [-0.22, 0.004, 0.014, 0.014], [-0.34, 0, 0.012, 0.012]]);
      cover(b, tail, (p) => mix(c.coat, c.leg, Math.max(0, -p[1] * 2.4)), { sides: 6, steps: 1.4 });
      // Le toupillon.
      cover(b, stalk([[-0.29, 0, 0.012, 0.012], [-0.35, 0, 0.032, 0.03], [-0.42, 0, 0.024, 0.022], [-0.47, 0, 0, 0]]), c.leg, { sides: 6, steps: 1 });
      locks(b, tail, [[-0.3, 0.3], [-0.31, 1.4], [-0.3, 2.6]], (q) => [q.p[0] * 3, -1, q.p[2] * 3], 0.13, 0.034, [c.leg, mix(c.leg, c.lock, 0.35)], 0.25);
    }),
  };
};

// ------------------------------------------------------- le sanglier

const BOAR = [
  { coat: '#5f4335', back: '#2f201b', flank: '#755342', belly: '#8d6a55', leg: '#362520', tips: '#b08a66', snout: '#d08e78' },
  { coat: '#9a7050', back: '#6b4932', flank: '#ae855f', belly: '#cba883', leg: '#5f4231', tips: '#d8b68c', snout: '#dc9c84' },
  { coat: '#b5703a', back: '#7d4523', flank: '#c98a50', belly: '#f1d3a2', leg: '#8a5a36', tips: '#f7e0ac', snout: '#e6a48c' },
];
const boar = (look: number): Pieces => {
  const c = BOAR[look];
  const [male, sow, piglet] = [look === 0, look === 1, look === 2];
  const w = male ? 1.05 : 0.96;
  const chest = round(
    [[-0.11, 0, 0.125 * w, 0.135, 0.125], [-0.04, 0, 0.152 * w, 0.162, 0.151], [0.03, 0, 0.159 * w, 0.17, 0.156], [0.11, 0.0, 0.172 * w, 0.194, 0.168], [0.2, 0.0, 0.163 * w, 0.2, 0.165], [0.285, 0.0, 0.118 * w, 0.152, 0.132], [0.325, 0, 0, 0]],
    [[0.17, 1.15, 0.08, 0.5, male ? 0.018 : 0.01], [0.2, 1.8, 0.06, 0.5, 0.01]],
  );
  const rump = round(
    [[0.1, 0, 0.125 * w, 0.138, 0.12], [0.04, 0, 0.151 * w, 0.162, 0.15], [-0.03, 0, 0.152 * w, 0.161, 0.148], [-0.1, 0, 0.15 * w, 0.152, 0.142], [-0.19, 0, 0.13 * w, 0.132, 0.132], [-0.252, -0.005, 0.082 * w, 0.088, 0.092], [-0.28, -0.005, 0, 0]],
    [[-0.17, 1.6, 0.07, 0.6, 0.012]],
  );
  const coat = hide(c, piglet ? -0.62 : -0.8, 0.12);
  /** Le marcassin est rayé dans le sens de la longueur, en rubans qui s'effilent. */
  const stripes = (b: Builder, form: Form, from: number, to: number): void => {
    for (const [a, wide] of far() ? [[0.45, 0.036], [1.1, 0.036]] : [[0.36, 0.027], [0.82, 0.029], [1.27, 0.026]]) for (const q of SIDES) {
      sash(b, form, q * a, from, to - Math.sign(to) * a * 0.03, (u) => wide * Math.min(1, (1 - u) * 3.2), c.tips);
    }
  };
  /** La crinière : des soies dressées sur l'échine, en quinconce. */
  const mane = (b: Builder, form: Form, zs: readonly number[]): void => zs.filter((_, k) => !far() || k % 2 === 0).forEach((z, k) => {
    const y = place(form, z, 0).p[1] - 0.014;
    const long = (male ? 0.105 : 0.062) * (0.85 + b.random() * 0.3);
    for (const q of far() ? [k % 2 ? 1 : -1] : SIDES) lock(b, { p: [q * 0.011, y, z + q * 0.008], n: [q, 0.12, 0.1] }, [q * 0.12, 1, -0.8], long * (far() ? 1.15 : 1), (male ? 0.055 : 0.045) * (far() ? 2.1 : 1), [male ? '#241814' : c.back, c.back, male ? mix(c.back, c.tips, 0.55) : c.tips][(k + (q > 0 ? 1 : 0)) % 3], 0.12, true);
  });
  /** Le poil rude des flancs, un peu de blond au bout. */
  const shag = (b: Builder, form: Form, where: ReadonlyArray<readonly [number, number]>): void => {
    if (!piglet && !far()) for (const [z, a] of where) for (const q of SIDES) {
      const at = place(form, z, q * a);
      lock(b, at, [0, -0.7, -1], (male ? 0.1 : 0.08) * (0.8 + b.random() * 0.4), 0.034, mix(coat(at.p, a), a < 1.2 ? c.back : c.tips, 0.16), 0.09, false);
    }
  };
  return {
    trunk: plush(5301, (b) => {
      cover(b, chest, coat, { sides: 16, steps: 1.67 });
      if (piglet) stripes(b, chest, -0.06, 0.29);
      else mane(b, chest, [-0.01, 0.045, 0.1, 0.155, 0.21, 0.26]);
      shag(b, chest, [[0.26, 0.75], [0.2, 1.15], [0.12, 0.8], [0.07, 1.35], [0.16, 1.7]]);
      if (!piglet) locks(b, chest, [[0.28, 2.6], [0.24, 2.95], [0.12, 2.8]], () => [0, -1, -0.5], 0.075, 0.05, [c.flank, c.belly], 0.35);
    }),
    rump: plush(5302, (b) => {
      cover(b, rump, coat, { sides: 16, steps: 1.67 });
      if (piglet) stripes(b, rump, 0.06, -0.25);
      else mane(b, rump, [-0.06, -0.115, -0.17]);
      shag(b, rump, [[-0.05, 1.0], [-0.12, 1.4], [-0.16, 0.8]]);
    }),
    neck: plush(5303, (b) => {
      const neck = stalk([[-0.09, 0, 0.126 * w, 0.148], [-0.01, 0, 0.137 * w, 0.151], [0.06, 0, 0.12, 0.128], [0.1, 0, 0.1, 0.104]]);
      cover(b, neck, (_, a) => ramp([[-0.95, c.back], [-0.55, c.coat], [0.6, c.flank], [1, c.belly]], Math.cos(a)), { sides: 13, steps: 1.67 });
      if (!piglet) locks(b, neck, [[0.03, 1.1], [0.05, 1.7], [0.02, 0.5]], (q) => [q.p[0] * 2, -1, -0.2], 0.08, 0.05, [c.flank, mix(c.flank, c.tips, 0.5)], 0.3);
    }),
    head: plush(5304, (b) => {
      const skull = round(
        [[-0.062, 0.02, 0, 0], [-0.035, 0.022, 0.094, 0.093, 0.084], [0.04, 0.02, 0.11, 0.098, 0.096], [0.115, -0.012, 0.084, 0.069, 0.078], [0.195, -0.034, 0.056, 0.045, 0.05], [0.268, -0.043, 0.046, 0.037, 0.04]],
        [[0.08, 0.95, 0.035, 0.4, 0.009], [0.035, 1.9, 0.045, 0.5, 0.012], [0.2, 1.7, 0.03, 0.5, 0.005]],
      );
      cover(b, skull, (p, a) => {
        const [v, z] = [Math.cos(a), p[2]];
        const face = ramp([[-0.7, c.belly], [0, c.flank], [0.55, c.coat], [0.95, c.back]], v);
        return ramp([[0.17, face], [0.235, mix(face, c.snout, 0.55)], [0.265, c.snout]], z);
      }, { sides: 15, steps: 2 });
      // Le boutoir : un disque rose, un bourrelet, deux narines.
      const disc = round([[0.254, -0.043, 0.047, 0.039, 0.041], [0.27, -0.043, 0.057, 0.049, 0.049], [0.292, -0.041, 0.056, 0.047, 0.047], [0.2985, -0.041, 0.034, 0.028, 0.028], [0.2985, -0.041, 0, 0]]);
      cover(b, disc, (p) => (p[2] > 0.29 ? mix(c.snout, '#ffd9c8', 0.25) : c.snout), { sides: 12, steps: 1, finish: FLAT });
      if (!far()) for (const q of SIDES) {
        dab(b.use('#5a2c26', FLAT), { p: [q * 0.02, -0.038, 0.2985], n: [0, 0, 1] }, 0.0095, 1.45, 6);
        seam(b, skull, [[0.255, q * 2.35], [0.21, q * 2.2], [0.16, q * 2.12], [0.12, q * 1.95]], 0.008, mix(c.leg, '#000000', 0.2));
      }
      // Les défenses, qui retroussent la lèvre ; la laie n'en montre que la pointe.
      if (male) for (const q of SIDES) {
        stem(b, flip([[0.036, -0.075, 0.176], [0.078, -0.082, 0.2], [0.1, -0.045, 0.212], [0.1, 0.014, 0.2]], q), (u) => 0.02 * (1 - u ** 2.2) + 0.0005, (u) => ramp([[0, '#d8bd8c'], [0.4, '#fbeed0'], [1, '#fffaf0']], u), { around: 6 });
        stem(b, flip([[0.045, -0.045, 0.2], [0.07, -0.03, 0.212], [0.076, -0.006, 0.206]], q), (u) => 0.011 * (1 - u ** 2), '#f7e6c2', { around: 4, steps: 1 });
      } else if (sow) for (const q of SIDES) stem(b, flip([[0.044, -0.07, 0.19], [0.064, -0.058, 0.2], [0.066, -0.036, 0.198]], q), (u) => 0.011 * (1 - u ** 2), '#fbeed0', { around: 4, steps: 1 });
      if (piglet) {
        for (const q of SIDES) sash(b, skull, q * 0.42, -0.02, 0.17, (u) => 0.024 * Math.sin(Math.PI * (0.12 + u * 0.88)), c.tips);
        return;
      }
      // Les favoris et le toupet.
      locks(b, skull, [[0.03, 1.75], [0.06, 2.1], [0.0, 2.2], [0.02, 1.4]], (q) => [q.p[0] * 3, -1, -0.8], male ? 0.09 : 0.07, 0.046, [mix(c.flank, c.tips, 0.7), mix(c.flank, c.tips, 0.35)], 0.35);
      for (const [x, z] of [[-0.018, 0.02], [0.018, 0.025], [0, -0.01]]) lock(b, { p: [x, place(skull, z, 0).p[1] - 0.01, z], n: [x < 0 ? -1 : 1, 0.2, 0.3] }, [x * 8, 1, -0.6], male ? 0.095 : 0.055, 0.05, z < 0 ? c.tips : c.back, 0.12, true);
    }, 0.35, 300),
    ...mien(5305, [0.088, 0.05, 0.085], piglet ? 0.027 : 0.021, { out: 0.8, lid: mix(c.coat, c.back, 0.4), ring: mix(c.tips, c.flank, 0.4), iris: '#7a3f1c', lash: sow, droop: male ? -0.14 : 0.08, heavy: male ? 0.36 : 0.16 }),
    ear: part(5307, cup(0.11, piglet ? 0.09 : 0.086, c.coat, '#dfa48c', c.back, piglet ? undefined : c.tips), 0.2),
    ...shanks(5310, { hind: [0.165, 0.165, 0.04], fore: [0.15, 0.15, 0.04], thick: [0.078, 0.034, 0.026], coat: c.flank, knee: mix(c.flank, c.leg, 0.6), sock: c.leg }, cloven(0.04, 0.029, male ? '#1f1613' : '#33241e', c.leg)),
    tail: plush(5317, (b) => {
      const tail = stalk([[0.02, 0, 0.015, 0.015], [-0.05, 0.004, 0.01, 0.01], [-0.1, 0, 0.007, 0.007]]);
      cover(b, tail, c.coat, { sides: 5, steps: 1.5 });
      locks(b, tail, [[-0.075, 0.4], [-0.08, 2.0]], (q) => [q.p[0] * 4, -1, q.p[2] * 4], 0.085, 0.028, [c.back, piglet ? c.tips : c.leg], 0.2);
    }),
  };
};

// ------------------------------------------------------- l'élan

const MOOSE = [
  { coat: '#4a3428', back: '#33231c', flank: '#5c4334', belly: '#836551', leg: '#d9c7a8', nose: '#a08066', mane: '#a9815a' },
  { coat: '#7d5d47', back: '#5d4332', flank: '#917058', belly: '#b3947a', leg: '#e6d7b8', nose: '#bd9d82', mane: '#c49e74' },
  { coat: '#b57a4c', back: '#925c37', flank: '#c68e60', belly: '#e6c49b', leg: '#f0e0c0', nose: '#dcb48e', mane: '#c68e60' },
];
/** Le bord de la palme, du devant au dedans, et les doigts : d'où ils partent, vers où. `u` va vers le dehors. */
const PALM: readonly Vec3[] = [[0.13, 0.03, 0.035], [0.2, 0.0, 0.075], [0.29, 0.015, 0.09], [0.365, 0.08, 0.075], [0.4, 0.165, 0.035], [0.385, 0.245, -0.01], [0.325, 0.29, -0.04], [0.25, 0.285, -0.05], [0.185, 0.225, -0.04], [0.14, 0.13, -0.012]];
const FINGERS: ReadonlyArray<readonly [Vec3, Vec3]> = [
  [[0.17, 0.005, 0.055], [0.2, 0.02, 0.19]], [[0.26, 0.012, 0.08], [0.315, 0.035, 0.18]], [[0.345, 0.065, 0.075], [0.435, 0.095, 0.135]],
  [[0.39, 0.15, 0.04], [0.485, 0.215, 0.06]], [[0.38, 0.235, -0.005], [0.455, 0.325, -0.01]], [[0.325, 0.28, -0.035], [0.365, 0.38, -0.05]], [[0.245, 0.275, -0.045], [0.235, 0.355, -0.075]],
];
const moose = (look: number): Pieces => {
  const c = MOOSE[look];
  const [bull, cow, calf] = [look === 0, look === 1, look === 2];
  const w = bull ? 1.05 : 0.97;
  const chest = round(
    [[-0.14, 0, 0.165 * w, 0.18, 0.17], [-0.05, 0, 0.2 * w, 0.212, 0.216], [0.03, 0, 0.206 * w, 0.224, 0.228], [0.13, 0, 0.222 * w, 0.262, 0.248], [0.245, 0.0, 0.212 * w, 0.302, 0.25], [0.35, 0.03, 0.148 * w, 0.22, 0.212], [0.406, 0.04, 0, 0]],
    [[0.22, 1.1, 0.1, 0.5, 0.02], [0.25, 1.8, 0.08, 0.5, 0.018]],
  );
  const rump = round(
    [[0.13, 0, 0.165 * w, 0.18, 0.17], [0.05, 0, 0.199 * w, 0.212, 0.216], [-0.03, 0, 0.202 * w, 0.212, 0.212], [-0.14, 0, 0.205 * w, 0.2, 0.198], [-0.27, -0.01, 0.185 * w, 0.194, 0.19], [-0.352, -0.02, 0.12 * w, 0.138, 0.146], [-0.39, -0.025, 0, 0]],
    [[-0.1, 1.75, 0.06, 0.6, -0.012], [-0.24, 0.8, 0.09, 0.4, 0.018], [-0.24, 1.7, 0.09, 0.6, 0.018]],
  );
  const coat = hide(c, -0.84, 0.16);
  return {
    trunk: plush(5401, (b) => {
      cover(b, chest, coat, { sides: 16, steps: 1.67 });
      // La bosse porte une crinière plus claire ; le poil pend sous le poitrail.
      if (!calf) {
        locks(b, chest, [[0.34, 0.12], [0.29, 0], [0.26, 0.26], [0.21, 0.1], [0.16, 0.28], [0.13, 0]], () => [0, -0.1, -1], 0.12, 0.062, [c.back, mix(c.back, c.mane, 0.22)], 0.55);
        locks(b, chest, [[0.35, 2.7], [0.31, 2.95], [0.25, 2.7], [0.17, 2.95]], () => [0, -1, -0.5], 0.1, 0.07, [c.flank, c.coat], 0.35);
      }
    }),
    rump: plush(5402, (b) => cover(b, rump, coat, { sides: 16, steps: 1.67 })),
    neck: plush(5403, (b) => {
      const neck = stalk([[-0.15, 0.04, 0, 0], [-0.095, 0.03, 0.1 * w, 0.112], [-0.01, 0.005, 0.128 * w, 0.16], [0.07, 0, 0.118 * w, 0.15], [0.15, 0, 0.1, 0.122], [0.235, 0, 0.084, 0.094]], [[0.0, 1.3, 0.08, 0.5, 0.01]]);
      cover(b, neck, (_, a) => ramp([[-0.95, c.back], [-0.5, c.coat], [0.4, c.coat], [1, c.flank]], Math.cos(a)), { sides: 13, steps: 1.5 });
      if (!calf) locks(b, neck, [[0.14, Math.PI], [0.13, 2.7], [0.07, Math.PI], [0.05, 2.65]], (q) => [q.p[0] * 3, -1, -0.5], 0.09, 0.06, [mix(c.back, c.mane, 0.5), c.mane], 0.4);
    }),
    head: plush(5404, (b) => {
      // Un long nez busqué, une lèvre qui tombe sur une petite mâchoire.
      const skull = round(
        [[-0.062, 0.02, 0, 0], [-0.04, 0.02, 0.078, 0.074, 0.072], [0.035, 0.022, 0.099, 0.085, 0.082], [0.125, 0.002, 0.077, 0.066, 0.074], [0.215, -0.014, 0.066, 0.061, 0.062], [0.295, -0.03, 0.079, 0.073, 0.07], [0.358, -0.05, 0.073, 0.06, 0.066], [0.39, -0.062, 0.042, 0.032, 0.04], [0.401, -0.066, 0, 0]],
        [[0.08, 0.95, 0.035, 0.4, 0.01], [0.05, 1.95, 0.05, 0.5, 0.01], [0.33, 1.15, 0.03, 0.4, 0.01]],
      );
      cover(b, skull, (p, a) => {
        const v = Math.cos(a);
        const face = ramp([[-0.9, c.flank], [-0.2, c.coat], [0.5, c.coat], [0.95, c.back]], v);
        return ramp([[0.15, face], [0.25, mix(face, c.nose, 0.6)], [0.31, c.nose], [0.37, mix(c.nose, '#f3dcbc', 0.45)]], p[2] - 0.02 * v);
      }, { sides: 15, steps: 1.63 });
      if (!far()) for (const q of SIDES) {
        const { p, n } = place(skull, 0.342, q * 1.05);
        // Un peu rentré : la peau à facettes passe sous la courbe.
        dab(b.use('#2a1a15', FLAT), { p: [p[0] - n[0] * 0.005, p[1] - n[1] * 0.005, p[2] - n[2] * 0.005], n }, 0.013, 1.5, 6);
        seam(b, skull, [[0.388, q * 2.5], [0.34, q * 2.25], [0.28, q * 2.2], [0.23, q * 2.05]], 0.01, mix(c.back, '#000000', 0.2));
      }
      // La mâchoire du dessous, un peu en retrait.
      cover(b, round([[0.19, -0.07, 0, 0], [0.24, -0.09, 0.044, 0.03, 0.026], [0.32, -0.112, 0.046, 0.028, 0.022], [0.352, -0.112, 0, 0]]), mix(c.nose, '#f3dcbc', 0.3), { sides: 8, steps: 1 });
      // La cloche, qui pend sous la gorge avec sa mèche.
      if (!calf) {
        const l = bull ? 1 : 0.6;
        const bell = stalk([[-0.045, 0.05, 0.03, 0.04], [-0.05 - 0.05 * l, 0.052, 0.033, 0.038], [-0.05 - 0.12 * l, 0.05, 0.024, 0.027], [-0.05 - 0.17 * l, 0.046, 0, 0]]);
        cover(b, bell, c.back, { sides: 7, steps: 1.3 });
        locks(b, bell, [[-0.05 - 0.09 * l, 0.5], [-0.05 - 0.08 * l, 2.2]], () => [0, -1, 0], 0.115 * l, 0.036, [c.coat, c.back], 0.15);
      }
      if (calf) locks(b, skull, [[0.0, 0], [0.02, 0.4]], () => [0, 0.1, 1], 0.055, 0.045, [c.back, c.coat], 0.35);
      else locks(b, skull, [[-0.01, 0.2], [0.03, 0], [0.03, 0.5]], () => [0, 0, 1], 0.075, 0.055, [c.back, mix(c.back, c.coat, 0.6)], 0.3);
    }, 0.35, 300),
    ...mien(5405, [0.085, 0.048, 0.078], calf ? 0.03 : 0.0265, { out: 1.0, lid: mix(c.coat, c.back, 0.3), ring: mix(c.nose, c.flank, 0.25), lash: cow, droop: 0.08, heavy: bull ? 0.24 : 0.16 }),
    ear: part(5407, cup(0.17, 0.1, c.coat, '#e6bf9b', c.back, mix(c.leg, c.coat, 0.2)), 0.2),
    ...(bull && { antlers: plush(5408, (b) => {
      for (const s of SIDES) {
        const at = ([u, v, z]: Vec3): Vec3 => [s * (0.05 + u * 0.93), 0.09 + v, -0.03 + z - u * 0.16];
        const wood = (u: number): string => ramp([[0, '#8a6540'], [0.5, '#c99f68'], [1, '#e9cb94']], u);
        stem(b, [at([-0.01, -0.02, 0]), at([0.06, 0.012, 0]), at([0.12, 0.05, 0.006]), at([0.18, 0.09, 0.0])], (u) => (u < 0.05 ? 0.041 : 0.031), wood, { around: 6, steps: 1.4 });
        // La palme : une pelle creuse, veinée depuis la perche, un peu épaisse, au bord clair.
        const foot = at([0.15, 0.08, 0.0]);
        const rim = far() ? PALM.filter((_, k) => k % 2 === 0) : PALM;
        const n = rim.length;
        const mid = (p: Vec3, f: number): Vec3 => {
          const q = at(p);
          return [0, 1, 2].map((i) => lerp(foot[i], q[i], f) + [0, -0.03, -0.032][i] * Math.sin(Math.PI * f)) as unknown as Vec3;
        };
        const under = ([x, y, z]: Vec3): Vec3 => [x - s * 0.004, y - 0.017, z - 0.014];
        const sheet = (ps: Vec3[], hue: string, up: boolean): void => {
          const [e, f] = [sub(ps[1], ps[0]), sub(ps[2], ps[0])];
          const y = cross(e, f)[1] + cross(e, f)[2] * 0.6;
          b.use(hue, { vary: 0.025, snow: up ? 0.35 : 0.05 }).face(y > 0 === up ? ps : [...ps].reverse());
        };
        for (let k = 0; k < n; k++) {
          const [p, q] = [rim[k], rim[(k + 1) % n]];
          const [near, edge] = [[mid(p, 0.56), mid(q, 0.56)], [at(p), at(q)]];
          const pale = k % 2 ? '#f0d39c' : '#e6c388';
          sheet([foot, near[0], near[1]], mix(pale, '#b98f5c', 0.4), true);
          sheet([near[0], edge[0], edge[1], near[1]], pale, true);
          sheet([under(foot), under(near[0]), under(near[1])], '#98774f', false);
          sheet([under(near[0]), edge[0], edge[1], under(near[1])], '#b3916a', false);
        }
        // Les veines suivent les doigts.
        if (!far()) for (const [from] of FINGERS.slice(1)) {
          const line = [0.18, 0.56, 0.96].map((f) => mid(from, f));
          for (const k of [1, 2]) {
            const across = unit(cross(sub(line[k], line[k - 1]), [0, 0.7, 0.7]));
            const on = (p: Vec3, x: number): Vec3 => [0, 1, 2].map((i) => p[i] + across[i] * x + [0, 0.005, 0.005][i]) as unknown as Vec3;
            const r = [0.0065, 0.005, 0.002];
            sheet([on(line[k - 1], r[k - 1]), on(line[k - 1], -r[k - 1]), on(line[k], -r[k]), on(line[k], r[k])], '#b78a55', true);
          }
        }
        FINGERS.forEach(([from, to], k) => {
          if (far() && k % 2) return;
          const bend: Vec3 = [lerp(from[0], to[0], 0.62), lerp(from[1], to[1], 0.45), lerp(from[2], to[2], 0.6)];
          stem(b, [at([lerp(0.26, from[0], 0.85), lerp(0.14, from[1], 0.85), from[2] * 0.85]), at(bend), at(to)], (u) => 0.0225 * (1 - u) ** 0.6, (u) => ramp([[0.2, '#e6c388'], [1, '#fff2d2']], u), { around: 5, steps: 1 });
        });
      }
    }, 0.2) }),
    ...shanks(5410, { hind: [0.41, 0.44, 0.07], fore: [0.39, 0.41, 0.07], thick: [0.107, 0.047, 0.035], coat: mix(c.coat, c.flank, 0.4), knee: mix(c.leg, c.coat, 0.35), sock: c.leg, cuff: mix(c.leg, '#ffffff', 0.2) }, cloven(0.07, 0.043, '#33241d', mix(c.leg, c.coat, 0.15))),
    tail: plush(5417, (b) => cover(b, stalk([[0.02, 0, 0.02, 0.02], [-0.04, -0.004, 0.034, 0.028], [-0.085, 0, 0.022, 0.02], [-0.108, 0, 0, 0]]), (_, a) => (Math.cos(a) > 0.2 ? c.belly : c.back), { sides: 6, steps: 1.4 })),
  };
};

// ------------------------------------------------------- le bouquetin et la chèvre

interface Caprine extends Coat { leg: string; face: string; patch?: string; horn: string; ridge: string }
const IBEX: Caprine[] = [
  { coat: '#96704d', back: '#5f432f', flank: '#ad8860', belly: '#f6e9cf', leg: '#4b3226', face: '#8a6546', horn: '#5f4c3b', ridge: '#b39a76' },
  { coat: '#c0966a', back: '#946c49', flank: '#d2ac80', belly: '#f9efda', leg: '#80593e', face: '#b0865d', horn: '#77624c', ridge: '#b7a07c' },
  { coat: '#d8ad7e', back: '#b2855a', flank: '#e4c096', belly: '#fff6e6', leg: '#a07a55', face: '#cda075', horn: '#7a644e', ridge: '#a58d6c' },
];
/** Les robes de la chèvre de l'enclos, comme celles de `foods.ts`. */
const GOAT: Caprine[] = [
  { coat: '#fff8ea', back: '#efe2c8', flank: '#fffaf0', belly: '#f3e6d0', leg: '#dcc9aa', face: '#fffaf0', patch: '#d8bd94', horn: '#6a5444', ridge: '#94795f' },
  { coat: '#c07a44', back: '#9c5b2e', flank: '#cf8d56', belly: '#fbeedb', leg: '#8f562f', face: '#c07a44', patch: '#fbeedb', horn: '#cdb98c', ridge: '#efe0b8' },
  { coat: '#6a554b', back: '#4e3d36', flank: '#7b655b', belly: '#f3e8d6', leg: '#f3e8d6', face: '#6a554b', patch: '#f7eddc', horn: '#d9c8a0', ridge: '#efe0b8' },
];
/** `tame` : la chèvre a un collier à la couleur du joueur, des taches et l'oreille basse. */
const caprine = (c: Caprine, look: number, tame: boolean, seed: number): Pieces => {
  const [buck, nanny, kid] = [look === 0, look === 1, look === 2];
  const w = buck && !tame ? 1.06 : 0.96;
  const chest = round(
    [[-0.09, 0, 0.108 * w, 0.115, 0.11], [-0.03, 0, 0.131 * w, 0.134, 0.133], [0.02, 0, 0.135 * w, 0.138, 0.14], [0.1, 0, 0.149 * w, 0.154, 0.162], [0.185, 0.01, 0.137 * w, 0.154, 0.158], [0.255, 0.025, 0.092 * w, 0.11, 0.126], [0.292, 0.03, 0, 0]],
    [[0.15, 0.95, 0.07, 0.5, 0.012], [0.18, 1.75, 0.06, 0.5, 0.013]],
  );
  const rump = round(
    [[0.08, 0, 0.108 * w, 0.116, 0.108], [0.03, 0, 0.13 * w, 0.135, 0.132], [-0.02, 0, 0.132 * w, 0.137, 0.131], [-0.1, 0.004, 0.139 * w, 0.146, 0.133], [-0.185, 0, 0.13 * w, 0.14, 0.137], [-0.243, -0.005, 0.08 * w, 0.098, 0.104], [-0.27, -0.01, 0, 0]],
    [[-0.07, 1.75, 0.04, 0.6, tame ? 0 : -0.01], [-0.16, 0.8, 0.07, 0.4, 0.012], [-0.17, 1.7, 0.06, 0.6, 0.011]],
  );
  const own = hide(c, tame ? -0.85 : -0.5, 0.12);
  // Le blanc de la robe : la croupe, et chez elle une ceinture, aux bords qui ondulent.
  const pied = !!c.patch && !buck;
  const wave = (a: number): number => 0.013 * Math.sin(a * 2.3 + 1) + 0.008 * Math.sin(a * 5);
  const coat = (rear: boolean) => (p: Vec3, a: number): string => {
    if (pied && rear && p[2] < -0.15 && Math.cos(a) > -0.85) return c.patch ?? c.coat;
    // Le bouquetin a une bande sombre entre le flanc et le ventre.
    if (!tame && Math.abs(Math.cos(a) + 0.32) < 0.13) return mix(c.flank, c.leg, buck ? 0.7 : 0.4);
    return own(p, a);
  };
  return {
    trunk: plush(seed + 1, (b) => {
      cover(b, chest, coat(false), { sides: 16, steps: 1.67 });
      if (c.patch && buck) blot(b, chest, [0.125, 1.0], 0.068, 0.5, c.patch);
      if (c.patch && nanny) girdle(b, chest, 2.3, (a) => [0.018 + wave(a), 0.085 - wave(a + 2)], c.patch);
      // Le poil long des flancs pend en frange.
      if (tame && !kid) locks(b, chest, [[-0.02, 1.75], [0.03, 1.95], [0.08, 1.8], [0.13, 2.0], [0.24, 2.4], [0.2, 2.8]], (q) => [q.p[0] * -0.4, -1, -0.12], buck ? 0.105 : 0.075, 0.058, [c.coat, c.flank, mix(c.coat, c.back, 0.5)], 0.22);
      if (!tame && !kid) locks(b, chest, [[0.26, 2.5], [0.23, 2.85], [0.16, 2.95]], () => [0, -1, -0.5], buck ? 0.07 : 0.05, 0.048, [mix(c.leg, c.coat, 0.4), c.flank], 0.3);
    }),
    rump: plush(seed + 2, (b) => {
      cover(b, rump, coat(true), { sides: 16, steps: 1.67 });
      if (c.patch && buck) for (const [z, a, l] of [[-0.14, -0.75, 0.078], [-0.17, 1.15, 0.05]]) blot(b, rump, [z, a], l, l * 7, c.patch);
      if (c.patch && pied) girdle(b, rump, 2.5, (a) => [-0.118 + wave(a), -0.21], c.patch);
      if (tame && !kid) locks(b, rump, [[-0.05, 1.8], [-0.1, 1.95]], (q) => [q.p[0] * -0.4, -1, -0.12], buck ? 0.1 : 0.07, 0.056, [c.coat, c.flank], 0.22);
      if (tame && nanny) {
        cover(b, stalk([[-0.1, -0.13, 0.044, 0.048], [-0.145, -0.13, 0.05, 0.054], [-0.172, -0.13, 0.03, 0.034], [-0.18, -0.13, 0, 0]]), '#efbfa6', { sides: 7, steps: 1 });
        if (!far()) for (const q of SIDES) stem(b, [[q * 0.022, -0.165, -0.13], [q * 0.028, -0.2, -0.128]], (u) => 0.01 * (1 - u * 0.5), '#e2a088', { around: 4, steps: 1 });
      }
    }),
    neck: plush(seed + 3, (b) => {
      const g = buck ? 1.1 : 0.92;
      const neck = stalk([[-0.095, 0.02, 0, 0], [-0.055, 0.012, 0.064 * g, 0.072 * g], [0, 0, 0.078 * g, 0.094 * g], [0.06, 0, 0.071 * g, 0.086 * g], [0.12, 0, 0.06 * g, 0.071 * g], [0.185, 0, 0.051, 0.055]]);
      cover(b, neck, (_, a) => ramp([[-0.95, c.back], [-0.4, c.coat], [0.45, tame ? c.coat : c.flank], [0.85, tame || buck ? c.flank : c.belly]], Math.cos(a)), { sides: 13, steps: 1.5 });
      if (buck && !tame) locks(b, neck, [[0.09, 0.3], [0.05, 0.7], [0.03, 0.2]], (q) => [q.p[0] * 2, -1, 0.1], 0.075, 0.046, [c.coat, mix(c.coat, c.leg, 0.4)], 0.35);
      if (!tame) return;
      // Le collier à la couleur du joueur, et son grelot.
      b.use('#ffffff', { tint: 1, vary: 0, snow: 0 }).move(0, 0.1, 0, () => b.size(1, 1, 1.16, () => b.lathe([[0.07 * g, -0.003], [0.0755 * g, 0.002], [0.0725 * g, 0.03], [0.064 * g, 0.034]], 12)));
      if (far()) return;
      const bell = stalk([[0.016, 0, 0.006, 0.006], [0.006, 0, 0.015, 0.015], [-0.016, 0, 0.0175, 0.0175], [-0.028, 0, 0.022, 0.022], [-0.03, 0, 0, 0]]);
      b.move(0, 0.092, 0.088 * g, () => cover(b, bell, (p) => (p[1] < -0.024 ? '#8a5c22' : p[1] > 0 ? '#ffdc8c' : '#eeb850'), { sides: 8, steps: 1, finish: FLAT }));
    }),
    head: plush(seed + 4, (b) => {
      const skull = round(
        [[-0.048, 0.026, 0, 0], [-0.026, 0.028, 0.052, 0.051, 0.049], [0.026, 0.03, 0.07, 0.063, 0.061], [0.078, 0.015, 0.058, 0.052, 0.057], [0.128, -0.005, 0.041, 0.035, 0.041], [0.166, -0.015, 0.037, 0.027, 0.034], [0.186, -0.018, 0.022, 0.017, 0.02], [0.193, -0.019, 0, 0]],
        [[0.066, 0.95, 0.026, 0.4, 0.007], [0.04, 1.95, 0.035, 0.5, 0.006], [0.1, 1.2, 0.025, 0.5, -0.004]],
      );
      const muzzle = tame && buck ? mix(c.coat, '#e8b79a', 0.35) : c.belly;
      cover(b, skull, (p, a) => {
        const [v, z] = [Math.cos(a), p[2]];
        // La liste : une bande claire du front au nez.
        if (c.patch && !buck && v > 0.76 && z > 0) return c.patch;
        const pale = Math.max(1 - (v - 0.25) / 0.9 - (0.165 - z) * 14, z > 0 ? (-0.35 - v) / 0.3 : 0);
        const face = ramp([[-0.2, c.face], [0.5, c.face], [0.95, mix(c.face, c.back, 0.6)]], v);
        return pale > 0 ? mix(face, muzzle, Math.min(1, pale)) : face;
      }, { sides: 15, steps: 1.72 });
      nose(b, [-0.006, 0.184], 0.019, 0.0135, tame && buck ? '#c98d7c' : '#4a332c', '#1c110e');
      if (!far()) for (const q of SIDES) seam(b, skull, [[0.186, q * 2.4], [0.16, q * 2.25], [0.132, q * 2.12], [0.118, q * 1.98]], 0.006, mix(c.leg, '#3a2620', 0.6));
      // La barbiche, et un toupet entre les cornes.
      if (!kid) {
        const beard = buck ? 0.13 : 0.08;
        for (const [x, z, l] of [[-0.012, 0.118, 0.85], [0.012, 0.118, 0.9], [0, 0.128, 1], [0, 0.1, 0.8]]) if (!far() || x === 0) lock(b, { p: [x, -0.04, z], n: [x * 40, 0.1, z > 0.11 ? 1 : -1] }, [x, -1, -0.25], beard * l, 0.04, tame ? (x ? '#fff3da' : c.belly) : x ? c.leg : mix(c.leg, c.back, 0.6), 0.1, true);
      }
      locks(b, skull, kid ? [[0.0, 0], [0.012, 0.4]] : [[0.036, 0], [0.034, 0.36]], () => [0, 0.05, 1], kid ? 0.045 : 0.055, 0.04, [c.patch && !buck ? c.patch : c.back, c.face], 0.35);
    }, 0.35, 300),
    ...mien(seed + 5, [0.0595, 0.04, 0.07], kid ? 0.0245 : 0.0215, { lid: mix(c.face, c.back, 0.4), ring: tame && buck ? '#eccdb0' : mix(c.belly, c.flank, 0.4), iris: tame ? '#9a5f26' : '#7a4a22', lash: nanny, droop: buck && !tame ? 0 : 0.16, heavy: tame ? 0.05 : buck ? 0.2 : 0.13 }),
    ...(!tame && { tongue: part(seed + 9, tongue(0.018, 0.075), 0) }),
    ear: part(seed + 7, cup(tame ? 0.125 : 0.1, 0.064, tame && !buck ? c.coat : (c.patch ?? c.coat), '#f3c9ae', c.back, tame ? undefined : c.belly), 0.2),
    ...(!kid && { horns: plush(seed + 8, (b) => {
      // De grands cimeterres : des bourrelets devant, le dos lisse.
      const [reach, r, n] = tame ? [buck ? 0.62 : 0.48, buck ? 0.024 : 0.018, 12] : [buck ? 1 : 0.42, buck ? 0.034 : 0.019, buck ? 20 : 12];
      const at = (t: number): Vec3 => [0.026 + 0.05 * t * (tame ? 1.3 : 0.8) * reach, 0.075 + Math.sin(t) * 0.24 * reach, 0.005 - (1 - Math.cos(t)) * 0.19 * reach];
      const end = 2.5 * (0.55 + reach * 0.45);
      // Un anneau sur deux est un bourrelet ; la pointe est lisse.
      const count = far() ? 5 : n;
      const path = Array.from({ length: far() ? count + 2 : count + 1 }, (_, k) => at((k / (far() ? count + 1 : count)) * end));
      const knot = (u: number): number => (!far() && u < 0.87 && Math.round(u * count) % 2 ? 1 : 0);
      const front = (a: number): number => Math.max(0, -Math.sin(a));
      const thick = (u: number, a: number): number => (u > 0.99 ? 0 : lerp(r, r * 0.3, u ** 1.2) * (1 + knot(u) * (0.1 + front(a) * (buck && !tame ? 0.3 : 0.2)) + front(a) * 0.12));
      const hue = (u: number, a: number): string => {
        const k = Math.floor(u * count);
        return u > 0.87 ? mix(c.horn, '#2a1e18', 0.35) : mix(k % 2 ? c.horn : c.ridge, c.horn, k % 2 ? 0 : 0.3 + 0.4 * (1 - front(a)));
      };
      for (const q of SIDES) stem(b, flip(path, q), thick, hue, { around: 6, steps: 1 });
    }, 0.2) }),
    ...shanks(seed + 10, { hind: [0.2, 0.21, 0.042], fore: [0.185, 0.195, 0.042], thick: [0.069, 0.031, 0.0235], coat: tame && look === 2 ? c.coat : mix(c.coat, c.flank, 0.4), knee: mix(c.coat, c.leg, 0.6), sock: c.leg, cuff: tame ? c.leg : c.belly }, cloven(0.042, 0.028, tame ? '#4a3a30' : '#2a1f1b', tame ? c.leg : mix(c.belly, c.leg, 0.2))),
    tail: plush(seed + 17, (b) => {
      const tail = stalk([[0.028, 0, 0, 0], [0.014, 0, 0.015, 0.013], [-0.03, -0.004, 0.027, 0.018], [-0.075, 0, 0.018, 0.012], [-0.096, 0, 0, 0]]);
      cover(b, tail, (_, a) => (Math.cos(a) > 0 ? c.belly : (c.patch && !buck ? c.patch : c.back)), { sides: 7, steps: 1.4 });
    }),
  };
};

export const BIG: Pieces = {
  ...looks('aurochs', aurochs),
  ...looks('deer', deer),
  ...looks('boar', boar),
  ...looks('moose', moose),
  ...looks('ibex', (look) => caprine(IBEX[look], look, false, 5500)),
  ...looks('goat', (look) => caprine(GOAT[look], look, true, 5600)),
};
