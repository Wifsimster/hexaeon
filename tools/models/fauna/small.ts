import { cover, cup, dab, DARK, type Draw, type Dye, far, type Finish, FLAT, flip, type Form, horn, lock, looks, mien, part, type Pieces, place, plush, ramp, round, seam, SIDES, stalk, stem, TAU } from './craft.ts';
import { clamp, cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { type Builder, mix, type MeshData } from '../lib/engine/mesh.ts';

/** Le petit monde : lièvre, lézard, phoque, dauphin, oiseaux, papillons, libellules, grenouilles et crabes. */

// ------------------------------------------------------- les façons

const STILL: Finish = { vary: 0, snow: 0 };
const add = (p: Vec3, n: Vec3, k: number): Vec3 => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];
/** Une face qui regarde vers `out`, dans quelque ordre que viennent ses coins. */
const lay = (b: Builder, pts: readonly Vec3[], out: Vec3, light = 1): void => {
  const sum = pts.slice(2).reduce((s, p, k) => s + dot(cross(sub(pts[k + 1], pts[0]), sub(p, pts[0])), out), 0);
  b.face(sum < 0 ? [...pts].reverse() : pts, light);
};
/** Une petite boule, plus ou moins longue : une joue, un doigt, une truffe. */
const pod = (b: Builder, [x, y, z]: Vec3, [rx, ry, rz]: Vec3, hue: string, sides = 7, finish = FLAT): void =>
  void b.move(x, y, z, () => cover(b, round([[-rz, 0, 0, 0], [0, 0, rx, ry], [rz, 0, 0, 0]]), hue, { sides, steps: 2, finish }));
/** Une tache qui épouse la peau, un peu irrégulière. */
const blot = (b: Builder, form: Form, z: number, a: number, r: number, hue: string, long = 1, corners = 7): void => {
  const heart = place(form, z, a);
  const wide = Math.max(0.004, Math.hypot(...sub(heart.p, place(form, z, a + Math.PI).p)) / 2);
  const rim = Array.from({ length: corners }, (_, k) => {
    const [t, g] = [(k / corners) * TAU, r * (0.84 + b.random() * 0.32)];
    const s = place(form, z + Math.sin(t) * g * long, a + (Math.cos(t) * g) / wide);
    return add(s.p, s.n, 0.0026);
  });
  lay(b.use(hue, FLAT), rim, heart.n);
};
/** Les mêmes taches des deux côtés : où, à quel angle, quelle grosseur. */
const blots = (b: Builder, form: Form, where: ReadonlyArray<readonly [number, number, number]>, hue: string, long = 1): void =>
  where.filter((_, k) => !far() || k % 3 === 0).forEach(([z, a, r]) => SIDES.forEach((s) => blot(b, form, z, s * a, r * (far() ? 1.4 : 1), hue, long, far() ? 4 : 7)));

/** Un pelage en dégradé, du dos au ventre. */
interface Coat { coat: string; back: string; flank: string; belly: string }
const shade = (c: Coat, low = -0.5): Dye => (_, a) => ramp([[low - 0.12, c.belly], [low + 0.1, c.flank], [0.25, c.flank], [0.62, c.coat], [0.98, c.back]], Math.cos(a));

/** Les os d'une petite bête, comme dans `beasts.rs`, et la grosseur de la cuisse, du bras, du genou et du canon. */
interface Members { hind: readonly [number, number]; fore: readonly [number, number]; thigh: readonly [number, number]; arm: readonly [number, number]; knee: number; shank: number; upper: Dye; lower: Dye }
/** Quatre membres : la cuisse ronde se fond dans le corps, le canon est mince. */
const members = (seed: number, { hind, fore, thigh, arm, knee, shank, upper, lower }: Members, hindfoot: Draw, forefoot: Draw): Pieces => {
  const high = (l: number, [w, d]: readonly [number, number]): Draw => (b) =>
    cover(b, stalk([[l * 0.42, l * 0.04, 0, 0], [l * 0.18, l * 0.06, w * 0.86, d * 0.9], [-l * 0.2, l * 0.03, w, d], [-l * 0.62, 0, lerp(knee, w, 0.38), lerp(knee, d, 0.4)], [-l * 1.02, 0, knee, knee * 1.1]]), upper, { sides: 8, steps: 1.25 });
  const low = (l: number): Draw => (b) =>
    cover(b, stalk([[knee * 0.95, 0, 0, 0], [0, 0, knee, knee * 1.12], [-l * 0.45, 0, shank, shank * 1.12], [-l, 0, shank * 1.12, shank * 1.25]]), lower, { sides: 7, steps: 1 });
  return {
    hindleg: plush(seed, high(hind[0], thigh)),
    hindshin: plush(seed + 1, low(hind[1])),
    hindfoot: part(seed + 2, hindfoot),
    foreleg: plush(seed + 3, high(fore[0], arm)),
    foreshin: plush(seed + 4, low(fore[1])),
    forefoot: part(seed + 5, forefoot),
  };
};

// ------------------------------------------------------- le lièvre

/** Un pelage qui ne prend presque pas la neige, comme les paupières. */
const WARM: Finish = { snow: 0.03 };
/** Le roux, la blanche qui garde un manteau d'été sur le dos, le levraut. */
const HARE = [
  { coat: '#bd7a3a', back: '#8a5229', flank: '#d29a5c', belly: '#fff3de', leg: '#cf955a', tip: '#2d211d', inside: '#f2bd9f', eye: '#c9822e' },
  { coat: '#d9d3c8', back: '#a5937d', flank: '#f3efe6', belly: '#fffdf8', leg: '#f6f2ea', tip: '#2f2a2c', inside: '#eab9ab', eye: '#7a5a3c' },
  { coat: '#dba765', back: '#b57c42', flank: '#ebc48c', belly: '#fff6e4', leg: '#ecc791', tip: '#6a4a38', inside: '#f6c8ae', eye: '#8a5a30' },
];
const hare = (look: number): Pieces => {
  const c = HARE[look];
  const chest = round([[-0.05, 0, 0.054, 0.058, 0.054], [0, 0, 0.068, 0.071, 0.067], [0.06, 0, 0.071, 0.07, 0.072], [0.11, 0.004, 0.055, 0.058, 0.062], [0.142, 0.01, 0, 0]]);
  const rump = round([[0.045, 0, 0.056, 0.062, 0.055], [0, 0, 0.069, 0.074, 0.066], [-0.065, 0.004, 0.082, 0.088, 0.075], [-0.125, 0, 0.07, 0.075, 0.068], [-0.165, -0.005, 0, 0]]);
  const skull = round([[-0.046, 0.02, 0, 0], [-0.024, 0.021, 0.044, 0.043, 0.04], [0.015, 0.022, 0.057, 0.053, 0.05], [0.055, 0.012, 0.045, 0.041, 0.043], [0.084, 0.002, 0.029, 0.026, 0.028], [0.099, 0, 0, 0]], [[0.026, 2.0, 0.022, 0.5, 0.005]]);
  const face: Dye = ([, , z], a) => {
    const h = Math.cos(a);
    if (h < -0.42 && z > -0.02) return c.belly;
    const fur = ramp([[-0.3, c.flank], [0.2, c.coat], [0.75, c.coat], [0.98, c.back]], h);
    return ramp([[0.04, fur], [0.088, mix(fur, c.belly, h > 0.4 ? 0.3 : 0.85)]], z);
  };
  const foot = (long: number, w: number): Draw => (b) => {
    const h = 0.018;
    const sole = round([[-w * 0.45, -h, 0, 0], [0, -h, w * 0.86, h * 1.2, 0.0004], [long * 0.55, -h, w, h * 0.95, 0.0004], [long * 0.84, -h, w * 0.92, h * 0.72, 0.0004], [long * 0.95, -h * 0.98, 0, 0]]);
    cover(b, sole, ([, , z]) => (z > long * 0.62 ? c.belly : c.leg), { sides: 7, steps: 1 });
    if (!far()) for (const x of [-0.34, 0.34]) seam(b, sole, [[long * 0.66, x], [long * 0.95, x * 1.5]], 0.0035, mix(c.leg, c.tip, 0.45));
  };
  return {
    trunk: plush(5701, (b) => {
      cover(b, chest, shade(c), { sides: 12, steps: 1.75, finish: WARM });
      // Le jabot, une fourrure plus longue.
      if (!far()) for (const [z, a] of [[0.112, 1.75], [0.128, 2.3], [0.1, 2.5], [0.116, 3.14]]) for (const s of a > 3 ? [1] : SIDES) lock(b, place(chest, z, s * a), [0, -1, 0.1], 0.048, 0.036, c.belly, 0.4, false);
    }),
    rump: plush(5702, (b) => cover(b, rump, shade(c), { sides: 12, steps: 1.75, finish: WARM })),
    neck: plush(5703, (b) => cover(b, stalk([[-0.03, 0, 0.045, 0.049], [0.02, 0, 0.046, 0.049], [0.06, 0, 0.034, 0.036]]), (_, a) => ramp([[-0.7, c.back], [0, c.coat], [0.35, c.flank], [0.65, c.belly]], Math.cos(a)), { sides: 10, steps: 1.5, finish: WARM })),
    head: plush(5704, (b) => {
      cover(b, skull, face, { sides: 12, steps: 1.8, finish: WARM });
      // Le museau : deux joues, une truffe en Y, deux incisives, et de longues moustaches.
      for (const s of SIDES) {
        pod(b, [s * 0.0125, -0.009, 0.083], [0.0165, 0.0135, 0.018], c.belly);
        if (far()) continue;
        for (const [y, z, l] of [[0.16, 0.55, 0.07], [-0.06, 0.4, 0.078], [-0.34, 0.5, 0.062]]) b.use('#fffaf0', FLAT).blade([s * 0.022, -0.006, 0.088], [s, y, z], l, 0.0032, [0, 1, 0.5], 1, 0, 0.008);
      }
      pod(b, [0, 0.004, 0.0985], [0.0095, 0.0075, 0.0085], '#7d4840', 6);
      if (!far()) b.use('#5b3a34', FLAT).blade([0, -0.001, 0.104], [0, -1, -0.12], 0.015, 0.0035, [0, 0, 1]).use('#fffaf0', FLAT).blade([0, -0.014, 0.0965], [0, -1, 0], 0.012, 0.009, [0, 0, 1]);
    }),
    ...mien(5705, [0.0475, 0.0305, 0.041], look === 2 ? 0.0185 : 0.0175, { out: 1.08, up: 0.16, lid: mix(c.coat, c.back, 0.35), ring: mix(c.coat, c.belly, 0.45), iris: c.eye, heavy: 0.06, droop: 0.12 }),
    ear: plush(5707, cup(look === 2 ? 0.15 : 0.2, look === 2 ? 0.062 : 0.058, c.coat, c.inside, c.tip, mix(c.belly, c.inside, 0.3)), 0.1),
    ...members(5710, {
      hind: [0.1, 0.105], fore: [0.062, 0.066], thigh: [0.043, 0.066], arm: [0.029, 0.037], knee: 0.0195, shank: 0.0165,
      upper: ([, y], a) => (y < -0.075 ? c.leg : Math.cos(a) < -0.7 ? c.coat : c.flank), lower: (_, a) => (Math.cos(a) < -0.6 ? c.belly : c.leg),
    }, foot(0.085, 0.022), foot(0.04, 0.018)),
    // La houppe : noire dessus, blanche dessous.
    tail: plush(5717, (b) => {
      const puff = round([[0.022, -0.004, 0, 0], [0.004, -0.004, 0.034, 0.034], [-0.022, 0.002, 0.036, 0.038], [-0.043, 0.008, 0, 0]]);
      cover(b, puff, (_, a) => (Math.cos(a) > 0.35 && look !== 1 ? c.tip : '#fffaf0'), { sides: 9, steps: 1.7, finish: FLAT });
    }),
  };
};

// ------------------------------------------------------- le lézard de braise

/** Cendre claire : sur la lave, un lézard noir ne se voyait pas. */
const LIZARD = [
  { coat: '#8d7a80', back: '#544552', flank: '#c4aa98', belly: '#e0ccb6', leg: '#75646c', plate: '#5d4d5a', ember: '#ff4a0c', hot: '#ffa51e' },
  { coat: '#b19a88', back: '#86705f', flank: '#d8c0a6', belly: '#ecdac2', leg: '#9b8478', plate: '#8f7868', ember: '#ff7a1c', hot: '#ffc23a' },
  { coat: '#c58a58', back: '#7d4a34', flank: '#e6bf8c', belly: '#f4dcb4', leg: '#a5744f', plate: '#94583a', ember: '#ff8420', hot: '#ffd048' },
];
const GLOW: Finish = { glow: 2, vary: 0.05, snow: 0 };
const lizard = (look: number): Pieces => {
  const c = LIZARD[look];
  const [male, young] = [look === 0, look === 2];
  const chest = round([[-0.12, 0, 0.1, 0.07, 0.065], [0, 0, 0.128, 0.086, 0.078], [0.12, 0, 0.134, 0.092, 0.08], [0.22, 0, 0.115, 0.086, 0.075], [0.3, 0.004, 0.08, 0.066, 0.058], [0.33, 0.005, 0, 0]]);
  const rump = round([[0.09, 0, 0.1, 0.07, 0.065], [0, 0, 0.127, 0.085, 0.077], [-0.13, 0, 0.12, 0.082, 0.072], [-0.24, 0, 0.09, 0.07, 0.062], [-0.33, 0, 0.066, 0.056, 0.052]]);
  const skin: Dye = (_, a, t) => {
    const h = Math.cos(a);
    // Le ventre est plissé en bandes, les flancs s'éclaircissent.
    if (h < -0.4) return Math.floor(t * 2) % 2 ? c.belly : mix(c.belly, c.flank, 0.4);
    return ramp([[-0.35, c.flank], [0.3, c.coat], [0.8, c.back]], h);
  };
  /** Des écailles en losange, en quinconce ; dessous rougeoie la braise. `reach` : jusqu'où elles descendent. */
  const mail = (b: Builder, form: Form, from: number, to: number, count: number, across: number, reach: number): void => {
    const on = (t: number, a: number, up: number): Vec3 => {
      const [p, over] = [form.at(t, a), form.at(t, a + Math.PI)];
      return add(p, unit(sub(p, over)), up);
    };
    const [dt, da] = [(to - from) / count, reach / across];
    // De loin, il ne reste que quelques lueurs.
    if (far()) {
      for (let i = 1; i < count; i += 2) for (const s of SIDES) lay(b.use(c.ember, GLOW), [on(from + dt * (i - 0.45), s * 0.62, 0.006), on(from + dt * i, s * 0.95, 0.006), on(from + dt * (i + 0.45), s * 0.62, 0.006), on(from + dt * i, s * 0.34, 0.006)], [s * 0.6, 1, 0]);
      return;
    }
    const cells = Math.round(reach / 0.449);
    for (let i = 0; i < (to - from) * 2; i++) for (let j = -cells; j < cells; j++) {
      const [t0, t1, a0, a1] = [from + i / 2, Math.min(to, from + (i + 1) / 2), (j * TAU) / 14, ((j + 1) * TAU) / 14];
      const heart = on((t0 + t1) / 2, (a0 + a1) / 2, 0);
      lay(b.use(Math.abs(j + 0.5) < 1 ? c.hot : c.ember, GLOW), [on(t0, a0, 0.0025), on(t0, a1, 0.0025), on(t1, a1, 0.0025), on(t1, a0, 0.0025)], [heart[0], heart[1], 0]);
    }
    for (let i = 0; i <= count * 2; i++) for (let j = -across; j <= across; j++) {
      if ((i + j) % 2 !== 0) continue;
      const [t, a] = [from + (dt * i) / 2, j * da];
      const k = 0.43;
      const rim = [[-1, 0], [0, 1], [1, 0], [0, -1]].map(([u, v]) => on(clamp(t + u * dt * k * 1.12, from - 0.12, to + 0.12), a + v * da * k * 2.06, 0.0045));
      const top = on(t - dt * 0.12, a, 0.0045 + (male ? 0.012 : 0.0085));
      const hue = mix(Math.abs(j) < 2 ? c.plate : c.coat, i % 4 < 2 ? c.back : c.flank, 0.22);
      for (let n = 0; n < 4; n++) lay(b.use(hue, { vary: 0.07, snow: 0.15 }), [rim[n], rim[(n + 1) % 4], top], sub(top, form.at(t, a + Math.PI)));
    }
  };
  /** Une épine de la crête, couchée en arrière, encore rouge au pied. */
  const spine = (b: Builder, y: number, z: number, h: number): void => {
    const [w, l] = [h * 0.17, h * 0.5];
    const at = (f: number, x: number, u: number): Vec3 => [x * w * (1 - f), y - 0.008 + (h + 0.008) * f, z + u * l * (1 - f) - l * 1.1 * f * f];
    for (const s of SIDES) {
      const out: Vec3 = [s, 0.2, 0];
      if (far()) lay(b.use(young ? c.ember : c.back, young ? GLOW : FLAT), [at(0, 0, 1), at(0, 0, -1), at(1, 0, 0)], out);
      else for (const [u, v] of [[1, 0], [0, -1]]) {
        const [p, q] = [(f: number): Vec3 => at(f, u ? 0 : s, u), (f: number): Vec3 => at(f, v ? 0 : s, v)];
        lay(b.use(c.ember, GLOW), [p(0), q(0), q(0.3), p(0.3)], out);
        lay(b.use(young ? c.hot : c.back, young ? GLOW : { vary: 0.08, snow: 0.1 }), [p(0.3), q(0.3), at(1, 0, 0)], out);
      }
    }
  };
  const crest = (b: Builder, form: Form, zs: readonly number[], h: number): void =>
    zs.filter((_, k) => !far() || k % 2 === 0).forEach((z, k) => spine(b, place(form, z, 0).p[1], z, h * (far() ? 1.2 : k % 2 ? 0.82 : 1)));
  const high = male ? 0.098 : young ? 0.045 : 0.05;
  const tail = (seed: number, l: number, r0: number, r1: number, spines: number): (() => MeshData) => plush(seed, (b) => {
    const g = lerp(r0, r1, 0.5);
    const form = round([[0.03, 0, r0 * 0.8, r0 * 0.74, r0 * 0.68], [0, 0, r0, r0 * 0.88, r0 * 0.8], [-l * 0.5, 0, g, g * 0.88, g * 0.8], [-l * 1.04, 0, r1, r1 * 0.88, r1 * 0.8]]);
    // Des anneaux sur la queue ; celle du petit flamboie.
    cover(b, form, (p, a, t) => {
      const band = Math.floor(t * 2) % 2 === 1;
      if (young) return band ? c.ember : c.hot;
      return band && Math.cos(a) > -0.4 ? mix(c.back, c.plate, 0.5) : (skin as (p: Vec3, a: number, t: number) => string)(p, a, t);
    }, { sides: 8, steps: 2, finish: young && seed > 5817 ? GLOW : {} });
    for (let k = 0; k < spines; k += far() ? 2 : 1) {
      const f = (k + 0.5) / spines;
      spine(b, lerp(r0, r1, f) * 0.86, -l * f, high * 0.72 * Math.max(0.4, lerp(r0, r1, f) / 0.066));
    }
  });
  const foot: Draw = (b) => {
    if (far()) return void b.use(c.leg).blade([0, -0.016, -0.02], [0, 0, 1], 0.11, 0.08, [0, 1, 0]);
    pod(b, [0, -0.006, 0.006], [0.021, 0.0115, 0.024], c.leg, 5);
    for (const [a, l] of [[-1.05, 0.05], [-0.5, 0.072], [0, 0.08], [0.5, 0.072], [1.05, 0.05]]) b.turn(a, () => {
      b.use(c.leg, FLAT).tube([[0, -0.006, 0.012], [0, -0.004, l * 0.55], [0, -0.0125, l]], [0.0085, 0.007, 0.0045], 3);
      b.use('#3a2c30', FLAT).blade([0, -0.0125, l - 0.004], [0, -0.12, 1], 0.026, 0.009, [0, 1, 0]);
    });
  };
  const skull = round([[-0.05, 0.004, 0, 0], [-0.03, 0.006, 0.082, 0.056, 0.05], [0.045, 0.01, 0.112, 0.064, 0.054], [0.12, 0.0, 0.09, 0.053, 0.044], [0.195, -0.01, 0.06, 0.036, 0.032], [0.24, -0.012, 0.03, 0.02, 0.019], [0.252, -0.012, 0, 0]], [[0.07, 0.95, 0.035, 0.32, 0.011], [0.21, 0.5, 0.02, 0.4, 0.004]]);
  /** Un œil de braise sous une arcade ; fermé, une paupière d'écailles. */
  const gem = (shut: boolean): Draw => (b) => {
    const r = young ? 0.025 : 0.0225;
    for (const s of SIDES) b.move(s * 0.079, 0.043, 0.094, () => b.turn(s * 0.95, () => b.pitch(-0.35, () => {
      if (!far()) cover(b, round([[-r * 0.5, 0, r * 1.45, r * 1.4], [r * 0.12, 0, r * 1.12, r * 1.08], [r * 0.14, 0, r * 0.9, r * 0.9]]), mix(c.leg, c.back, 0.4), { sides: 9, steps: 1, finish: FLAT });
      const dome = round([[-r * 0.2, 0, r, r], [r * 0.3, 0, r * 0.84, r * 0.84], [r * 0.62, 0, 0, 0]]);
      cover(b, dome, shut ? c.flank : (_, a) => (Math.cos(a) > 0.2 ? c.hot : mix(c.hot, c.ember, 0.6)), { sides: 9, steps: 1, finish: shut ? FLAT : { ...STILL, glow: 2 } });
      if (shut) b.use(DARK, STILL).tube([[-r, 0, r * 0.05], [0, -r * 0.3, r * 0.62], [r, 0, r * 0.05]], r * 0.14, 3);
      else dab(b.use(DARK, STILL), { p: [0, 0, r * 0.58], n: [0, 0, 1] }, r * 0.24, 3, 6);
      if (!shut && !far()) dab(b.use('#fffaf0', STILL), { p: [-s * r * 0.34, r * 0.36, r * 0.55], n: [0, 0, 1] }, r * 0.18, 1, 5);
    })));
  };
  return {
    trunk: plush(5801, (b) => {
      cover(b, chest, skin, { sides: 12, steps: 1.4 });
      mail(b, chest, 0.7, 4.1, 5, 4, 1.35);
      crest(b, chest, [0.0, 0.07, 0.14, 0.21, 0.27], high);
    }),
    rump: plush(5802, (b) => {
      cover(b, rump, skin, { sides: 12, steps: 1.5 });
      mail(b, rump, 0.7, 4, 5, 4, 1.35);
      crest(b, rump, [-0.07, -0.14, -0.21, -0.28], high * 0.9);
    }),
    neck: plush(5803, (b) => cover(b, stalk([[-0.06, 0, 0.08, 0.062], [0.03, 0, 0.078, 0.06], [0.1, 0, 0.07, 0.054]]), (_, a) => ramp([[-0.8, c.back], [-0.1, c.coat], [0.3, c.flank], [0.5, c.belly]], Math.cos(a)), { sides: 12, steps: 1.5 })),
    head: plush(5804, (b) => {
      cover(b, skull, ([, , z], a) => {
        const h = Math.cos(a);
        if (h < -0.42) return c.belly;
        return ramp([[-0.3, c.flank], [0.25, mix(c.flank, c.coat, 0.6)], [0.7, c.coat], [0.95, z > 0.13 ? c.coat : c.back]], h);
      }, { sides: 12, steps: 1.6 });
      // Des plaques sur le crâne, comme sur le dos.
      if (!far()) for (const [z, a, r] of [[0.0, 0, 0.026], [0.05, 0, 0.022], [0.026, 0.52, 0.018], [-0.012, 0.9, 0.015]]) for (const s of a ? SIDES : [1]) blot(b, skull, z, s * a, r, mix(c.plate, c.back, 0.3), 0.85, 6);
      for (const s of SIDES) {
        // La gueule laisse passer un trait de feu.
        b.use(c.hot, GLOW).tube(flip([[0.106, -0.014, 0.06], [0.089, -0.018, 0.13], [0.052, -0.022, 0.2], [0.02, -0.02, 0.243]], s), [0.0035, 0.006, 0.005, 0.0025], 3);
        if (!young) for (const [x, z, k] of [[0.07, -0.03, 1], [0.098, 0.015, 0.8]] as const) stem(b, flip([[x, 0.03, z], [x + 0.03 * k, 0.055, z - 0.05 * k], [x + 0.032 * k, 0.09, z - 0.11 * k]], s), (u) => 0.0185 * k * (1 - u) ** 0.8, (u) => (u > 0.6 ? c.belly : c.leg), { around: 5, steps: 1 });
        if (!far()) {
          dab(b.use(DARK, FLAT), place(skull, 0.232, s * 0.95), 0.0042, 1.3, 5);
          // Des écailles rondes au bas des joues.
          for (const [z, r] of [[0.03, 0.013], [0.0, 0.011], [0.058, 0.01]]) dab(b.use(mix(c.belly, c.flank, 0.5), FLAT), place(skull, z, s * 1.98), r, 1, 6);
        }
      }
    }),
    eyes: part(5805, gem(false), 0),
    shut: part(5806, gem(true), 0),
    tongue: part(5809, (b) => {
      cover(b, round([[-0.02, 0, 0.008, 0.004], [0.06, -0.004, 0.012, 0.0045], [0.1, -0.011, 0.0055, 0.003]]), c.hot, { sides: 5, steps: 1, finish: GLOW });
      for (const s of SIDES) b.use(c.hot, GLOW).tube([[s * 0.003, -0.01, 0.095], [s * 0.022, -0.012, 0.15]], [0.0055, 0.001], 3);
    }, 0),
    ...members(5810, {
      hind: [0.13, 0.135], fore: [0.12, 0.125], thigh: [0.044, 0.05], arm: [0.038, 0.042], knee: 0.029, shank: 0.0225,
      upper: (_, a, t) => (Math.floor(t * 2) % 2 && Math.cos(a) > -0.3 ? c.leg : c.coat), lower: (_, a) => (Math.cos(a) < -0.5 ? c.flank : c.leg),
    }, foot, foot),
    tail: tail(5817, 0.21, 0.066, 0.05, 3),
    tailmid: tail(5818, 0.21, 0.05, 0.032, 3),
    tailtip: tail(5819, 0.25, 0.032, 0.004, 2),
  };
};

// ------------------------------------------------------- le phoque et le dauphin

/** Une nageoire en feuille épaisse : elle pend sous son articulation, dans le plan y, z, la pointe en arrière. */
const fin = (long: number, deep: number, thick: number, hue: string, tip = hue): Draw => (b) =>
  cover(b, stalk([[long * 0.08, 0, thick * 0.8, deep * 0.6], [-long * 0.3, -deep * 0.06, thick, deep], [-long * 0.72, -deep * 0.3, thick * 0.7, deep * 0.72], [-long, -deep * 0.62, 0, 0]]), ([, y]) => ramp([[-0.95, tip], [-0.35, hue]], y / long), { sides: 8, steps: 1.7 });

/** Le gris tacheté, la dorée aux ocelles, le blanchon. */
const SEAL = [
  { coat: '#6d7683', back: '#4b5462', flank: '#8d949c', belly: '#d5d3c9', spot: '#3d4552', nose: '#e2dccf', eye: '#5a3a26' },
  { coat: '#b3a78f', back: '#8c7f6c', flank: '#cbbfa8', belly: '#f1e8d6', spot: '#6e6152', nose: '#f6eedf', eye: '#5a3a26' },
  { coat: '#fcf5e8', back: '#f2e8d4', flank: '#fffbf2', belly: '#fffbf2', spot: '#e6d8bf', nose: '#fffbf2', eye: '#3d2a24' },
];
const seal = (look: number): Pieces => {
  const c = SEAL[look];
  const pup = look === 2;
  const w = pup ? 1.12 : look ? 0.95 : 1.05;
  const chest = round([[-0.12, 0, 0.19 * w, 0.178, 0.165], [0, 0, 0.216 * w, 0.2, 0.18], [0.14, 0.012, 0.214 * w, 0.202, 0.186], [0.27, 0.04, 0.172 * w, 0.17, 0.176], [0.36, 0.07, 0.1 * w, 0.11, 0.12], [0.39, 0.075, 0, 0]]);
  const rump = round([[0.1, 0, 0.19 * w, 0.18, 0.165], [0, 0, 0.215 * w, 0.198, 0.178], [-0.17, -0.012, 0.19 * w, 0.165, 0.16], [-0.33, -0.03, 0.132 * w, 0.112, 0.116], [-0.46, -0.045, 0.074, 0.06, 0.064], [-0.5, -0.048, 0, 0]]);
  const skull = round([[-0.08, 0.02, 0, 0], [-0.05, 0.022, 0.082, 0.077, 0.072], [0.02, 0.028, 0.112, 0.1, 0.09], [0.09, 0.016, 0.094, 0.074, 0.078], [0.15, -0.006, 0.066, 0.042, 0.054], [0.186, -0.01, 0, 0]], [[0.05, 1.9, 0.035, 0.5, 0.008]]);
  /** Une grosse tache, une petite ; chez la femelle, des ocelles au cœur clair ; le petit porte des mèches. */
  const speckle = (b: Builder, form: Form, where: ReadonlyArray<readonly [number, number, number]>): void => {
    if (!pup) blots(b, form, where, c.spot, 1.15);
    if (look === 1 && !far()) for (const [z, a, r] of where) if (r > 0.02) for (const s of SIDES) {
      const at = place(form, z, s * a);
      dab(b.use(c.flank, FLAT), { p: add(at.p, at.n, 0.002), n: at.n }, r * 0.45, 1.1, 6);
    }
    if (pup && !far()) for (const [z, a, r] of where) for (const s of SIDES) {
      const at = place(form, z, s * a);
      b.use(r > 0.02 ? c.belly : c.back, { vary: 0.03, snow: 0.1 }).blade(add(at.p, at.n, -0.004), [at.n[0] * 0.5, at.n[1] * 0.4 - 0.2, -1], 0.05, 0.026, at.n);
    }
  };
  return {
    trunk: plush(5901, (b) => {
      cover(b, chest, shade(c, -0.35), { sides: 16, steps: 1.6 });
      speckle(b, chest, [[0.02, 0.42, 0.026], [0.1, 0.95, 0.029], [0.17, 0.3, 0.02], [0.22, 0.8, 0.022], [0.04, 1.35, 0.024], [0.15, 1.4, 0.017], [0.09, 0.62, 0.013], [-0.01, 0.9, 0.014], [0.26, 0.42, 0.013]]);
    }),
    rump: plush(5902, (b) => {
      cover(b, rump, shade(c, -0.35), { sides: 16, steps: 1.6 });
      speckle(b, rump, [[-0.07, 0.85, 0.028], [-0.12, 0.3, 0.025], [-0.2, 0.72, 0.023], [-0.26, 1.2, 0.02], [-0.14, 1.32, 0.025], [-0.32, 0.45, 0.019], [-0.03, 0.55, 0.013], [-0.17, 1.0, 0.012], [-0.25, 0.25, 0.013], [-0.37, 0.95, 0.013]]);
    }),
    neck: plush(5903, (b) => cover(b, stalk([[-0.1, 0, 0.14 * w, 0.17], [0.02, 0, 0.146 * w, 0.162], [0.12, 0, 0.118, 0.126], [0.2, 0, 0.096, 0.096]]), (_, a) => ramp([[-0.85, c.back], [-0.3, c.coat], [0.2, c.flank], [0.9, c.belly]], Math.cos(a)), { sides: 16, steps: 2 })),
    head: plush(5904, (b) => {
      cover(b, skull, ([, , z], a) => {
        const h = Math.cos(a);
        if (z > 0.135) return c.nose;
        if (h < -0.35) return c.belly;
        return ramp([[-0.25, c.flank], [0.3, c.coat], [0.9, c.back]], h);
      }, { sides: 14, steps: 1.7 });
      // Deux joues rondes, un menton, un nez luisant, et de longues moustaches plantées dans leurs points.
      pod(b, [0, -0.044, 0.142], [0.034, 0.022, 0.03], c.belly);
      for (const s of SIDES) {
        pod(b, [s * 0.03, -0.024, 0.156], [0.037, 0.03, 0.034], c.nose, 9);
        if (far()) continue;
        for (const [x, y, z] of [[0.041, -0.018, 0.1865], [0.052, -0.026, 0.178], [0.042, -0.034, 0.1825]]) dab(b.use(mix(c.spot, DARK, 0.4), FLAT), { p: [s * x, y, z - 0.003], n: unit([s * 0.5, 0, 1]) }, 0.0036, 1, 5);
        for (const [y, z, l] of [[0.34, 0.5, 0.11], [0.12, 0.4, 0.135], [-0.08, 0.5, 0.14], [-0.3, 0.42, 0.115]]) b.use('#fffaf0', FLAT).blade([s * 0.05, -0.022 + y * 0.02, 0.17], [s, y, z], l, 0.0045, [0, 1, 0.5], 1, 0, 0.022);
        dab(b.use(mix(c.back, DARK, 0.55), FLAT), place(skull, 0.012, s * 1.32), 0.0065, 1.6, 6);
      }
      pod(b, [0, 0.006, 0.181], [0.0215, 0.0145, 0.014], '#2b2324', 8);
      if (!far()) {
        dab(b.use('#8d858a', FLAT), { p: [0, 0.0135, 0.1885], n: unit([0, 0.8, 0.6]) }, 0.0055, 0.5, 6);
        b.use('#2b2324', FLAT).blade([0, -0.004, 0.19], [0, -1, -0.1], 0.028, 0.0055, [0, 0, 1]);
      }
    }),
    ...mien(5905, [0.077, 0.052, 0.094], pup ? 0.036 : 0.031, { out: 0.8, up: 0.26, lid: pup ? c.back : mix(c.coat, c.back, 0.3), ring: pup ? '#e4d5ba' : mix(c.coat, c.belly, 0.4), iris: c.eye, heavy: 0.14, droop: 0.2 }),
    flipper: plush(5907, (b) => {
      fin(0.25, 0.085, 0.024, c.back, mix(c.back, c.spot, 0.6))(b);
      // Cinq doigts sous la peau, une griffe au bout de chacun.
      if (!far()) for (const s of SIDES) for (const k of [-1, 0, 1]) {
        b.use(mix(c.back, c.spot, 0.8), FLAT).blade([s * 0.021, -0.09, k * 0.034 - 0.004], [-s * 0.05, -1, -0.24 + k * 0.03], 0.125, 0.009, [s, 0, 0]);
        if (s > 0) b.use('#3a3236', FLAT).blade([0.004, -0.222 + Math.abs(k) * 0.014 + k * 0.012, k * 0.019 - 0.048], [0, -1, -0.45], 0.026, 0.008, [1, 0, 0]);
      }
    }, 0.2),
    tail: plush(5908, (b) => {
      // Les pieds palmés, joints comme deux mains.
      for (const s of SIDES) b.turn(s * 0.42, () => {
        cover(b, round([[0.03, 0, 0.034, 0.03], [-0.06, 0, 0.048, 0.022], [-0.13, 0, 0.068, 0.014], [-0.17, 0, 0.066, 0.007]]), ([, , z]) => ramp([[-0.17, c.spot], [-0.05, c.back]], z), { sides: 8, steps: 1.4 });
        if (far()) return;
        for (const [x, l] of [[-0.9, 0.05], [-0.45, 0.036], [0, 0.03], [0.45, 0.036], [0.9, 0.05]]) {
          b.use(mix(c.spot, c.back, 0.4), FLAT).blade([x * 0.056, 0, -0.15], [x * 0.5, 0, -1], l + 0.022, 0.03, [0, 1, 0]);
          b.use(mix(c.back, c.flank, 0.25), FLAT).blade([x * 0.03, 0.021, -0.06], [x * 0.3, -0.14, -1], 0.095, 0.008, [0, 1, 0]);
        }
      });
    }, 0.2),
  };
};

/** Le grand bleu, le dauphin commun à la cape sombre et au sablier doré, le jeune gris rose. */
const DOLPHIN = [
  { coat: '#5c8cb4', back: '#39658c', flank: '#93b8d0', belly: '#f7f6ee' },
  { coat: '#3f5480', back: '#2b3a5e', flank: '#efcf8c', belly: '#fbf7ea' },
  { coat: '#9aa7b4', back: '#74838f', flank: '#c5ced4', belly: '#fbe3da' },
];
const dolphin = (look: number): Pieces => {
  const c = DOLPHIN[look];
  // La même robe d'un bout à l'autre, comptée depuis le milieu du corps : la tête commence à 0,31, la queue à -0,4.
  const skin = (from: number): Dye => ([, , z], a) => {
    const [h, at] = [Math.cos(a), z + from];
    const low = at > 0.28 ? -0.35 : -0.42 - 0.35 * clamp(-at / 0.4, 0, 1);
    if (h < low) return c.belly;
    if (look !== 1) return ramp([[low, c.flank], [low + 0.35, c.flank], [0.42, c.coat], [0.9, c.back]], h);
    // La cape descend en pointe sous l'aileron : devant, le sable ; derrière, le gris.
    const cape = 0.42 - 0.75 * clamp(1 - Math.abs(at + 0.02) / 0.2, 0, 1);
    if (h > cape) return h > cape + 0.4 ? c.back : c.coat;
    return at > -0.02 ? c.flank : '#93a4b8';
  };
  const girth = { sides: 20, steps: 2.6 };
  const skull = round([[-0.06, 0, 0.11, 0.11, 0.112], [0.02, 0, 0.13, 0.13, 0.126], [0.1, 0, 0.116, 0.119, 0.11], [0.16, -0.01, 0.08, 0.082, 0.078], [0.188, -0.034, 0.047, 0.036, 0.036], [0.24, -0.041, 0.034, 0.024, 0.025], [0.285, -0.042, 0.025, 0.017, 0.018], [0.3, -0.042, 0, 0]]);
  return {
    trunk: plush(6001, (b) => {
      cover(b, round([[-0.16, 0, 0, 0], [-0.09, 0, 0.134, 0.14, 0.132], [0, 0, 0.161, 0.167, 0.159], [0.14, 0, 0.166, 0.166, 0.162], [0.28, 0, 0.145, 0.142, 0.142], [0.36, 0, 0.118, 0.118, 0.12]]), skin(0), girth);
      // L'aileron, une faucille épaisse au pied : un bord d'attaque, un cœur, un bord de fuite.
      const line = ([[0.13, 0.125, 0.02, -0.12], [0.19, 0.055, -0.03, -0.092], [0.26, -0.022, -0.07, -0.096], [0.315, -0.082, -0.105, -0.118], [0.348, -0.142, -0.142, -0.142]] as const).filter((_, k) => !far() || k % 2 === 0);
      for (const s of SIDES) for (let k = 1; k < line.length; k++) {
        const rib = ([y, lead, mid, trail]: (typeof line)[number]): Vec3[] => [[0, y, lead], [s * 0.026 * (1 - (y - 0.13) / 0.235), y, mid], [0, y, trail]];
        const [p, q] = [rib(line[k - 1]), rib(line[k])];
        for (const j of [0, 1]) lay(b.use(k < 3 ? c.back : mix(c.back, '#1d2a3c', 0.25), FLAT), k === line.length - 1 ? [p[j], p[j + 1], q[j]] : [p[j], p[j + 1], q[j + 1], q[j]], [s, 0, 0]);
      }
    }, 0.35, 700),
    rump: plush(6002, (b) => cover(b, round([[0.16, 0, 0, 0], [0.09, 0, 0.134, 0.14, 0.132], [0, 0, 0.161, 0.167, 0.159], [-0.16, 0.004, 0.132, 0.14, 0.125], [-0.3, 0.01, 0.085, 0.1, 0.085], [-0.41, 0.014, 0.05, 0.068, 0.058], [-0.455, 0.014, 0, 0]]), skin(0), girth), 0.35, 700),
    tail: plush(6003, (b) => {
      cover(b, round([[0.06, 0, 0.05, 0.06], [-0.06, 0, 0.034, 0.038], [-0.17, 0, 0.022, 0.014]]), (_, a) => (Math.cos(a) < -0.6 && look !== 0 ? c.coat : c.back), { sides: 9, steps: 1.5 });
      // Une nageoire couchée, en croissant, renflée devant.
      const line = ([[0.0, -0.05, -0.13, -0.185], [0.07, -0.085, -0.15, -0.2], [0.14, -0.13, -0.175, -0.213], [0.2, -0.19, -0.215, -0.232], [0.24, -0.255, -0.255, -0.255]] as const).filter((_, k) => !far() || k % 2 === 0);
      for (const s of SIDES) for (const up of SIDES) for (let k = 1; k < line.length; k++) {
        const rib = ([x, lead, mid, trail]: (typeof line)[number]): Vec3[] => [[s * x, 0, lead], [s * x, up * 0.013 * (1 - x / 0.26), mid], [s * x, 0, trail]];
        const [p, q] = [rib(line[k - 1]), rib(line[k])];
        for (const j of [0, 1]) lay(b.use(up > 0 ? c.back : look === 1 ? '#93a4b8' : c.flank, FLAT), k === line.length - 1 ? [p[j], p[j + 1], q[j]] : [p[j], p[j + 1], q[j + 1], q[j]], [0, up, 0]);
      }
    }, 0.2),
    head: plush(6004, (b) => {
      cover(b, skull, (p, a, t) => (p[2] > 0.18 ? (Math.cos(a) < -0.1 ? c.belly : c.back) : (skin(0.31) as (p: Vec3, a: number, t: number) => string)(p, a, t)), { sides: 20, steps: 2 });
      if (far()) return;
      // Le sourire remonte vers l'œil ; l'évent s'ouvre sur le front.
      const smile: ReadonlyArray<readonly [number, number]> = [[0.29, 1.62], [0.25, 1.66], [0.205, 1.7], [0.175, 1.78], [0.15, 1.74], [0.128, 1.62]];
      for (const s of SIDES) seam(b, skull, smile.map(([z, a]) => [z, s * a]), 0.0065, '#33414f');
      blot(b, skull, 0.03, 0, 0.011, '#26384c', 0.5, 6);
    }, 0.35, 700),
    eyes: part(6005, (b) => orbs(b, [0.1165, 0.02, 0.08], 0.0195, { out: 1.3, up: 0.05, ring: mix(c.back, '#1d2a3c', 0.2), hue: '#241a1a' }), 0),
    flipper: plush(6006, fin(0.22, 0.062, 0.016, c.back, mix(c.back, '#1d2a3c', 0.25)), 0.2),
  };
};

// ------------------------------------------------------- les oiseaux

interface Orb { out?: number; up?: number; hue?: string; pupil?: readonly [size: number, tall: number]; ring?: string; brow?: string }
/** L'œil rond d'une petite bête : un cerne, un iris bombé, la pupille, l'éclat ; `brow` : une arcade, qui le rend sévère. */
function orbs(b: Builder, [x, y, z]: Vec3, r: number, { out = 1.15, up = 0, hue = DARK, pupil, ring, brow }: Orb = {}): void {
  for (const s of SIDES) b.move(s * x, y, z, () => b.turn(s * out, () => b.pitch(-up, () => {
    if (ring && !far()) dab(b.use(ring, FLAT), { p: [0, 0, -r * 0.1], n: [0, 0, 1] }, r * 1.26, 1.06, 9);
    cover(b, round([[-r * 0.3, 0, r, r * 1.06], [r * 0.18, 0, r * 0.8, r * 0.86], [r * 0.42, 0, 0, 0]]), hue, { sides: 9, steps: 1, finish: STILL });
    if (pupil) dab(b.use(DARK, STILL), { p: [0, 0, r * 0.32], n: [0, 0, 1] }, r * pupil[0], pupil[1], 7);
    if (far()) return;
    dab(b.use('#fffaf0', STILL), { p: [-s * r * 0.32, r * 0.36, r * 0.36], n: [0, 0, 1] }, r * 0.28, 1.1, 5);
    if (!brow) return;
    const turns = [-1.25, -0.4, 0.4, 1.25];
    const hood = turns.map((a): Vec3 => [Math.sin(a) * r * 1.6, r * (0.9 + 0.55 * Math.cos(a)), -r * 0.35]);
    const edge = turns.map((a): Vec3 => [Math.sin(a) * r * 1.25, r * (0.62 + s * Math.sin(a) * 0.2), r * 0.62]);
    for (const k of [0, 1, 2]) lay(b.use(brow, FLAT), [hood[k], hood[k + 1], edge[k + 1], edge[k]], [0, 0.6, 1]);
  })));
}

/** Où tombe un point d'une plume : `f` du pied à la pointe, `w` d'un bord à l'autre, soulevé de `up`. */
type Sheet = (f: number, w: number, up: number) => Vec3;
interface Vane { hue: string; tip?: string; under?: string; blunt?: boolean; lift?: number; flat?: boolean }
/** Une plume, bombée sur son rachis ; le bout et le dessous ont leur couleur. `flat` : une simple feuille. */
function plume(b: Builder, on: Sheet, up: Vec3, { hue, tip, under, blunt = false, lift = 0.0025, flat = far() }: Vane): void {
  const edge = (blunt ? [[0, 0.72], [0.62, 1], [0.9, 0.66]] : [[0, 0.7], [0.66, 1], [0.86, 0.62]]) as ReadonlyArray<readonly [number, number]>;
  const leaf = (high: number): Vec3[] => [on(0, -0.72, high), on(0.66, -1, high), on(1, 0, high), on(0.66, 1, high), on(0, 0.72, high)];
  if (flat) lay(b.use(hue, FLAT), leaf(0), up);
  else for (const s of SIDES) {
    const side = edge.map(([f, w]) => on(f, s * w, 0));
    const spine = [on(0, 0, lift), on(edge[1][0], 0, lift), on(1, 0, 0)];
    b.use(hue, { vary: 0.05, snow: 0.12 });
    lay(b, [spine[0], side[0], side[1], spine[1]], up, 1 + s * 0.035);
    lay(tip ? b.use(tip, { vary: 0.04, snow: 0.12 }) : b, [spine[1], side[1], side[2], spine[2]], up, 1 + s * 0.035);
  }
  if (under) lay(b.use(under, FLAT), leaf(-0.0035), [-up[0], -up[1], -up[2]]);
}

/** Une station le long d'une aile : où, le bord d'attaque, le bord de fuite, la hauteur. */
type Rib = readonly [x: number, lead: number, trail: number, y?: number];
/** Les teintes d'une aile : petites couvertures, grandes couvertures et leur liseré, rémiges et leur bout, celles de la main et le leur, dessous. */
interface Feathers { wing: string; cover: string; edge?: string; quill: string; tip?: string; prime?: string; point?: string; under: string }
/** Une aile ouverte. Le bras porte `many[0]` rémiges, la main `many[1]`, rangées en éventail de `aim[0]` (vers le bout) à `aim[1]`. */
interface Wing { arm: readonly Rib[]; hand: readonly Rib[]; many: readonly [number, number]; long: readonly [outer: number, inner: number]; aim: readonly [outer: number, inner: number]; wide: number; mirror?: string }

/** Un point d'une aile : `x` le long de l'os, `f` du bord d'attaque au bord de fuite, un peu cambré. */
const foil = (s: number, ribs: readonly Rib[]) => (x: number, f: number, up = 0): Vec3 => {
  const k = Math.max(1, ribs.findIndex((r) => r[0] >= x) < 0 ? ribs.length - 1 : ribs.findIndex((r) => r[0] >= x));
  const [p, q] = [ribs[k - 1], ribs[k]];
  const g = (x - p[0]) / (q[0] - p[0]);
  const [lead, trail, y] = [lerp(p[1], q[1], g), lerp(p[2], q[2], g), lerp(p[3] ?? 0, q[3] ?? 0, g)];
  return [s * x, y + up + (lead - trail) * 0.075 * Math.sin(Math.PI * clamp(f, 0, 1) ** 0.6), lerp(lead, trail, f)];
};
const UP: Vec3 = [0, 1, 0];
/** Le bord d'attaque : un bourrelet de petites plumes dessus, un duvet clair dessous. */
const leading = (b: Builder, on: ReturnType<typeof foil>, xs: readonly number[], c: Feathers, deep: number): void => {
  for (let k = 1; k < xs.length; k++) {
    const [p, q] = [xs[k - 1], xs[k]];
    const rows = (far() ? [[0, 0], [deep, 0.003]] : [[0, 0], [deep * 0.35, 0.011], [deep, 0.0125]]) as ReadonlyArray<readonly [number, number]>;
    for (let j = 1; j < rows.length; j++) lay(b.use(c.wing, { vary: 0.05, snow: 0.12 }), [on(p, ...rows[j - 1]), on(q, ...rows[j - 1]), on(q, ...rows[j]), on(p, ...rows[j])], UP);
    lay(b.use(c.under, FLAT), [on(p, 0), on(q, 0), on(q, 0.56, -0.012), on(p, 0.56, -0.012)], [0, -1, 0]);
  }
};
/** Un rang de plumes le long du bras, de `from` à `to` dans la largeur de l'aile. */
const row = (b: Builder, on: ReturnType<typeof foil>, [x0, x1]: readonly [number, number], many: number, [from, to]: readonly [number, number], up: number, vane: Vane): void => {
  const n = far() ? Math.ceil(many / 2) : many;
  const half = ((x1 - x0) / n) * 0.62;
  for (let k = 0; k < n; k++) {
    const x = lerp(x0, x1, (k + 0.5) / n);
    const last = to * (1 + (k % 2 ? 0 : 0.03));
    plume(b, (f, w, lift) => on(clamp(x + w * half, x0 - 0.02, x1 + 0.02), lerp(from, last, f), up + lift + k * 0.0004), UP, vane);
  }
};
const armed = (s: number, { arm, many }: Wing, c: Feathers): Draw => (b) => {
  const on = foil(s, arm);
  const [x0, x1] = [arm[0][0], arm[arm.length - 1][0]];
  row(b, on, [x0 + 0.012, x1 + 0.004], many[0], [0.32, 1.04], 0, { hue: c.quill, tip: c.tip, under: mix(c.under, c.quill, 0.4), blunt: true });
  if (!far()) row(b, on, [x0 + 0.008, x1], many[0], [0.24, 0.66], 0.004, { hue: c.cover, tip: c.edge, blunt: true });
  row(b, on, [x0 + 0.004, x1], many[0] - 1, [0.14, far() ? 0.6 : 0.44], 0.008, { hue: far() ? c.cover : mix(c.wing, c.cover, 0.2), flat: true });
  leading(b, on, arm.map((r) => r[0]).filter((_, k) => !far() || k % 3 === 0), c, 0.3);
};
const handed = (s: number, { hand, many, long, aim, wide, mirror }: Wing, c: Feathers): Draw => (b) => {
  const on = foil(s, hand);
  const x1 = hand[hand.length - 1][0];
  const n = far() ? Math.ceil(many[1] / 2) : many[1];
  const fan = (k: number, l: number, up: number, half: number): Sheet => {
    const g = k / (n - 1);
    const a = lerp(aim[0], aim[1], g);
    const root = on(lerp(x1 * 0.82, 0.012, g), lerp(0.24, 0.28, g));
    const reach = lerp(long[0], long[1], g ** 0.8) * l;
    return (f, w, lift) => {
      const [u, v] = [f * reach, w * half];
      return [root[0] + s * (Math.cos(a) * u - Math.sin(a) * v), root[1] + up + lift + k * 0.0011 - f * 0.002, root[2] + Math.sin(a) * u + Math.cos(a) * v];
    };
  };
  const half = wide * (many[1] / n) ** 0.6;
  const [prime, point] = [c.prime ?? c.quill, c.point ?? c.tip];
  for (let k = 0; k < n; k++) {
    // Les premières plumes sont sombres d'un bout à l'autre, les suivantes au bout seulement.
    const hue = c.point && !c.prime && k < n * 0.3 ? c.point : prime;
    plume(b, fan(k, 1, 0, half), UP, { hue, tip: point, under: mix(c.under, k < n * 0.45 ? (point ?? prime) : prime, 0.42) });
  }
  // Les mouettes ont une perle blanche au bout des plumes noires.
  if (mirror && !far()) for (const k of [0, 1]) plume(b, ((sheet: Sheet): Sheet => (f, w, up) => sheet(0.78 + f * 0.12, w * 0.55, up + 0.004))(fan(k, 1, 0, half)), UP, { hue: mirror });
  const few = far() ? n : Math.ceil(n * 0.62);
  for (let k = 0; k < few; k++) plume(b, fan((k * (n - 1)) / (few - 1), far() ? 0.5 : 0.44, 0.0075, half * (far() ? 1 : 1.45)), UP, { hue: c.cover, tip: far() ? undefined : c.edge, blunt: true });
  // Le bord d'attaque rentre sous le bras : le poignet plie sans s'ouvrir.
  leading(b, on, [-0.2 * x1, ...hand.map((r) => r[0])].filter((_, k) => !far() || k === 0 || k === hand.length), c, 0.4);
};

/** Une aile repliée contre le flanc : l'épaule lisse, puis des plumes en tuiles, de plus en plus longues vers la queue. */
const folded = (b: Builder, s: number, [w, h, l]: Vec3, c: Feathers, back: string, many: number): void => {
  const at = (u: number, all: readonly number[]): number => {
    const x = clamp(u, 0, 1) * (all.length - 1);
    const k = Math.min(all.length - 2, Math.floor(x));
    return lerp(all[k], all[k + 1], x - k);
  };
  // Elle épouse le corps : `v` tourne autour de lui, du dos au flanc ; vers la queue, les deux ailes se croisent.
  const on = (u: number, v: number, up: number): Vec3 => {
    const a = lerp(at(u, [0.9, 0.5, 0.26, 0.02, -0.1, -0.2]), at(u, [1.7, 2.05, 2.1, 1.95, 1.75, 1.6]), v);
    const [wide, high, y] = [at(u, [0.6, 1.07, 1.1, 0.9, 0.58, 0.22]), at(u, [0.48, 0.95, 1.04, 0.82, 0.46, 0.16]), at(u, [0.1, 0, 0.02, 0.12, 0.26, 0.36])];
    const over = (up > 0 ? up * clamp(0.3 + v * 3, 0, 1) : up) + (s > 0 ? 0.004 * u : 0);
    return [s * Math.sin(a) * (w * wide + over), h * y + Math.cos(a) * (h * high + over), l * lerp(0.8, -1.35, u)];
  };
  const out: Vec3 = [s, 0.3, 0];
  const us = far() ? [0, 0.35, 0.65, 1] : [0, 0.09, 0.2, 0.32, 0.5, 0.72, 0.94];
  // Le premier rang plonge dans le dos : on ne voit pas sous l'aile.
  const vs = (far() ? [[0, 0], [0.5, 0], [1, 0]] : [[0, -0.2 * h], [0, 0], [0.33, 0], [0.67, 0], [1, 0]]) as ReadonlyArray<readonly [number, number]>;
  for (let i = 1; i < us.length; i++) for (let j = 1; j < vs.length; j++) {
    const step = far() ? i : i - 2;
    const hue = !far() && j === 1 && i < 6 ? back : step < 2 ? c.wing : step === 2 ? c.cover : (c.point ?? c.quill);
    lay(b.use(hue, { vary: 0.05, snow: 0.15 }), [on(us[i - 1], ...vs[j - 1]), on(us[i - 1], ...vs[j]), on(us[i], ...vs[j]), on(us[i], ...vs[j - 1])], !far() && j === 1 ? [-s, 1, 0] : out);
  }
  if (far()) return;
  const rank = (n: number, [u0, u1]: readonly [number, number], up: number, vane: Vane, sag = 0): void => {
    for (let k = 0; k < n; k++) {
      const v = (k + 0.5) / n;
      plume(b, (f, x, lift) => on(lerp(u0, u1 - Math.abs(v - 0.35) * sag, f), lerp(v, lerp(v, 0.45, 0.35), f) + (x * 0.62) / n, up + lift + (n - k) * 0.0006), out, vane);
    }
  };
  rank(3, [0.5, 1.02], 0.002, { hue: c.point ?? c.quill, tip: c.point ?? c.tip }, 0.12);
  rank(many, [0.36, 0.76], 0.005, { hue: c.quill, tip: mix(c.quill, c.cover, 0.4), blunt: true }, 0.12);
  rank(many, [0.24, 0.53], 0.008, { hue: c.cover, tip: c.edge, blunt: true }, 0.08);
  rank(many, [0.12, 0.37], 0.011, { hue: c.wing, blunt: true }, 0.05);
};

/** Une robe : la place d'avant en arrière, de 1 à -1, la hauteur du haut, 1, au bas, -1, et la teinte ordinaire. */
type Robe = (z: number, h: number, usual: string) => string;
/** Un plumage : le dos, le corps, le ventre, la gorge, l'aile, le bec, la patte. */
interface Plume extends Feathers { back: string; coat: string; belly: string; breast: string; head: string; tail: string; tailtip?: string; beak: string; leg: string; eye?: Orb; body?: Robe; mask?: Robe }
/** Un corps d'oiseau : demi-largeur, demi-hauteur, demi-longueur ; la tête, plus grosse que nature ; queue et pattes. */
interface Fowl { size: Vec3; skull: number; tail: readonly [long: number, wide: number, many: number, step: number]; leg: readonly [long: number, thick: number, toe: number]; fold: number }

/** La forme d'une tête d'oiseau de rayon `r`, avec des joues. */
const poll = (r: number): Form => round([[-r * 0.86, r * 0.48, 0, 0], [-r * 0.6, r * 0.5, r * 0.72, r * 0.72], [r * 0.1, r * 0.52, r, r * 0.98], [r * 0.7, r * 0.42, r * 0.66, r * 0.66], [r * 0.98, r * 0.36, 0, 0]], [[r * 0.2, 1.9, r * 0.4, 0.5, r * 0.06]]);
function fowl(seed: number, { size: [w, h, l], skull: r, tail: [fan, wide, many, step], leg: [long, thick, toe], fold }: Fowl, c: Plume, beak: Draw, wing: Wing, more: Pieces = {}, crown?: Draw): Pieces {
  const plump = round([[-l, h * 0.32, 0, 0], [-l * 0.78, h * 0.2, w * 0.46, h * 0.42], [-l * 0.3, 0, w * 0.9, h * 0.88], [l * 0.2, -h * 0.03, w, h], [l * 0.66, h * 0.08, w * 0.8, h * 0.82], [l * 0.95, h * 0.24, w * 0.42, h * 0.46], [l, h * 0.26, 0, 0]]);
  const robe = (z: number, up: number): string => {
    const usual = z > 0.35 && up < 0.45 ? ramp([[-0.75, c.belly], [-0.35, c.breast]], up - z + 0.35) : ramp([[-0.55, c.belly], [-0.1, c.coat], [0.35, c.coat], [0.7, c.back]], up);
    return c.body?.(z, up, usual) ?? usual;
  };
  return {
    body: plush(seed, (b) => {
      cover(b, plump, ([, , z], a) => robe(z / l, Math.cos(a)), { sides: 12, steps: 1.34 });
      if (far()) return;
      // Des plumes gonflées sur le poitrail, et le croupion en pointe sous la queue.
      for (const [z, a] of [[0.5, 2.5], [0.5, 3.14], [0.72, 2.75], [0.3, 2.85], [0.12, 3.14], [0.68, 2.05]]) for (const s of a > 3.1 ? [1] : SIDES) {
        lock(b, place(plump, z * l, s * a), [0, -0.35, -1], l * 0.34, w * 0.44, mix(robe(z, Math.cos(a)), '#ffffff', 0.1), 0.35, false);
      }
    }),
    head: plush(seed + 1, (b) => {
      cover(b, poll(r), ([, , z], a) => {
        const up = Math.cos(a);
        const usual = up < -0.45 && z > 0 ? c.breast : c.head;
        return c.mask?.(z / r, up, usual) ?? usual;
      }, { sides: 13, steps: 1.75 });
      beak(b);
      crown?.(b);
    }),
    eyes: part(seed + 2, (b) => orbs(b, [r * 0.9, r * 0.6, r * 0.34], r * 0.245, c.eye), 0),
    fold: plush(seed + 3, (b) => SIDES.forEach((s) => folded(b, s, [w, h, l], c, c.back, fold)), 0.15),
    armr: plush(seed + 4, armed(-1, wing, c), 0.1),
    arml: plush(seed + 4, armed(1, wing, c), 0.1),
    handr: plush(seed + 5, handed(-1, wing, c), 0.1),
    handl: plush(seed + 5, handed(1, wing, c), 0.1),
    // La queue en éventail, la plume du milieu par-dessus ; `step` : de combien celles des bords sont plus courtes.
    tail: plush(seed + 6, (b) => {
      const n = far() ? 3 : many;
      const order = Array.from({ length: n }, (_, k) => (k / (n - 1)) * 2 - 1).sort((p, q) => Math.abs(q) - Math.abs(p));
      order.forEach((g, k) => plume(b, (f, x, lift) => {
        const half = (wide / n) * lerp(1.1, 1.75, f);
        return [g * wide * lerp(0.34, 0.86, f) + x * half, lift + k * 0.0011, lerp(0.03, -fan * (1 - step * Math.abs(g)), f)];
      }, UP, { hue: c.tail, tip: c.tailtip, under: mix(c.tail, c.belly, 0.3), blunt: true }));
      if (!far()) plume(b, (f, x, lift) => [x * wide * 0.42, lift + 0.007, lerp(0.04, -fan * 0.36, f)], UP, { hue: c.back, blunt: true });
    }, 0.1),
    leg: part(seed + 7, (b) => {
      const y = -long;
      b.use(c.leg, FLAT).tube([[0, 0.012, 0], [0, y * 0.5, -thick * 0.25], [0, y + thick * 0.7, 0]], [thick * 1.15, thick * 0.92, thick * 1.12], far() ? 3 : 5);
      for (const a of far() ? [0] : [-0.6, 0, 0.6, Math.PI]) {
        const [x, z, t] = [Math.sin(a), Math.cos(a), a > 3 ? toe * 0.6 : toe];
        if (far()) b.use(c.leg, FLAT).blade([0, y + 0.006, 0], [x, 0, z], t, thick * 4, UP);
        else {
          b.use(c.leg, FLAT).tube([[0, y + thick * 0.8, 0], [x * t * 0.5, y + thick * 0.85, z * t * 0.5], [x * t * 0.86, y + thick * 0.5, z * t * 0.86]], [thick * 0.95, thick * 0.8, thick * 0.5], 3);
          b.use(mix(c.leg, DARK, 0.7), FLAT).blade([x * t * 0.8, y + thick * 0.8, z * t * 0.8], [x, -0.22, z], t * 0.3, thick * 0.9, UP);
        }
      }
    }, 0.1),
    ...more,
  };
}
/** Un bec : la mandibule du haut, droite ou crochue, celle du bas, la fente et la narine ; le bout a sa couleur. */
const bill = (path: readonly Vec3[], radii: readonly number[], hue: string, { tip = hue, cere = hue }: { tip?: string; cere?: string } = {}): Draw => (b) => {
  const last = path.length - 1;
  const finish = { vary: 0.02, snow: 0 };
  const along = (u: number): readonly [Vec3, number] => {
    const k = Math.min(last - 1, Math.floor(u * last));
    const f = u * last - k;
    return [[0, lerp(path[k][1], path[k + 1][1], f), lerp(path[k][2], path[k + 1][2], f)], lerp(radii[k], radii[k + 1], f)];
  };
  stem(b, path, (u) => along(u)[1], (u) => (u * last < 1 ? cere : u * last > last - 1 ? tip : hue), { around: 6, steps: last > 3 ? 1.5 : 2, finish });
  if (far()) return;
  const [chin, r] = along(0.72);
  b.use(mix(hue, DARK, 0.18), finish).tube([[0, path[0][1] - radii[0] * 0.55, path[0][2]], [0, chin[1] - r * 0.85, chin[2]]], [radii[0] * 0.66, radii[0] * 0.14], 5);
  const [nose, wide] = along(0.6 / last);
  for (const s of SIDES) dab(b.use(mix(hue, DARK, 0.75), FLAT), { p: [s * wide * 0.86, nose[1] + wide * 0.42, nose[2]], n: unit([s, 0.45, 0]) }, radii[0] * 0.15, 0.6, 5);
};
/** Les cuisses emplumées des grands oiseaux, en culotte. */
const thigh = (seed: number, long: number, wide: number, hue: string, tuft = hue): Pieces => ({ thigh: plush(seed, (b) => {
  cover(b, stalk([[0.045, 0, 0, 0], [0.015, 0, wide * 0.8, wide * 1.05], [-long * 0.4, 0, wide, wide * 1.2], [-long, 0, wide * 0.42, wide * 0.46]]), hue, { sides: 7, steps: 1.34 });
  if (!far()) for (const a of [0, 1.6, 3.14, 4.7]) b.use(tuft, FLAT).blade([Math.sin(a) * wide * 0.6, -long * 0.5, Math.cos(a) * wide * 0.7], [Math.sin(a) * 0.15, -1, Math.cos(a) * 0.05], long * 0.72, wide * 0.8, [Math.sin(a), 0.2, Math.cos(a)]);
}) });

/** Le rouge-gorge, la mésange bleue, le chardonneret jaune. */
const SONGBIRD: Plume[] = [
  {
    back: '#8c6b48', coat: '#a88660', belly: '#fff6e6', breast: '#f0672a', head: '#9a7850', wing: '#8d6d4b', cover: '#7c5d3f', edge: '#d9b07c', quill: '#66492f', under: '#e2c9a4', tail: '#7a583a', beak: '#3a2d28', leg: '#a8603a', eye: {},
    // Le plastron orange, bordé de gris bleu, monte jusqu'au front.
    mask: (z, h, usual) => (z > 0.02 && h < 0.72 ? '#f0672a' : z > -0.42 && h < 0.5 ? '#8d9197' : usual),
    body: (z, h, usual) => (z > 0.42 && h < 0.35 ? '#f0672a' : z > 0.2 && h < 0.5 && h > -0.6 ? '#a59f93' : usual),
  },
  {
    back: '#7fae52', coat: '#a5c45a', belly: '#ffe88c', breast: '#ffdc4e', head: '#fffdf4', wing: '#4a8fdc', cover: '#3f7ccb', edge: '#fffdf4', quill: '#3563a6', under: '#d8e6f0', tail: '#3f7cc4', beak: '#2f3038', leg: '#66788c', eye: {},
    mask: (z, h) => (h > 0.7 && z < 0.72 ? '#3b86dd' : Math.abs(h) < 0.2 || z < -0.5 ? '#26407a' : h < -0.85 && z > 0.1 ? '#26304e' : '#fffdf4'),
    body: (z, h, usual) => (h < -0.95 && z > -0.2 ? '#5a6f8a' : usual),
  },
  {
    back: '#e8b52e', coat: '#f7ca3c', belly: '#fff2bc', breast: '#ffd840', head: '#ffd840', wing: '#3a2f30', cover: '#2f2628', edge: '#fff6e0', quill: '#261f22', tip: '#4a3d3c', under: '#f4e6b4', tail: '#2c2426', tailtip: '#fff6e0', beak: '#ff9646', leg: '#d9854a', eye: { ring: '#ffe88c' },
    mask: (z, h, usual) => (h > 0.55 && z > -0.35 ? '#2c2426' : usual),
  },
];
const songbird = (look: number): Pieces => fowl(6100, { size: [0.068, 0.07, 0.112], skull: 0.066, tail: [0.12, 0.034, 5, look === 1 ? -0.08 : 0.06], leg: [0.0705, 0.0052, 0.038], fold: 4 }, SONGBIRD[look],
  bill([[0, 0.024, 0.056], [0, 0.021, 0.078], [0, 0.014, look === 2 ? 0.1 : 0.106]], look === 2 ? [0.0205, 0.0145, 0.001] : [0.0155, 0.0105, 0.001], SONGBIRD[look].beak),
  { arm: [[-0.01, 0.045, -0.06], [0.03, 0.051, -0.066, 0.005], [0.07, 0.052, -0.072, 0.009], [0.11, 0.045, -0.075, 0.01]], hand: [[0, 0.045, -0.075], [0.03, 0.04, -0.075], [0.06, 0.03, -0.075]], many: [5, 6], long: [0.088, 0.108], aim: [-0.55, -1.5], wide: 0.0118 });

/** Le corbeau, la corneille mantelée, la pie. */
const CROW: Plume[] = [
  { back: '#34374a', coat: '#3a3e54', belly: '#2f313f', breast: '#444a66', head: '#383c52', wing: '#46506e', cover: '#3a4260', edge: '#56628a', quill: '#2c2f3e', tip: '#23242f', under: '#565a70', tail: '#2d3042', beak: '#4a4a55', leg: '#3a3a42', eye: { hue: '#14131c', ring: '#6d7698' }, body: (z, h, usual) => (h > 0.8 && z < 0.3 ? '#454c69' : usual), mask: (z, h, usual) => (h > 0.6 && z < 0.5 ? '#4a5375' : usual) },
  { back: '#b0a69a', coat: '#c4baac', belly: '#cbc1b3', breast: '#3a3b48', head: '#343645', wing: '#3d4154', cover: '#343747', edge: '#4a5068', quill: '#2a2b36', under: '#5f606c', tail: '#2d2e3a', beak: '#45454f', leg: '#3a3a42', eye: { hue: '#14131c', ring: '#6d7698' }, body: (z, h, usual) => (z > 0.72 || (z > 0.5 && h < 0.1) ? '#3a3b48' : usual) },
  { back: '#30323f', coat: '#fffdf6', belly: '#fffdf6', breast: '#333543', head: '#30323f', wing: '#fffdf6', cover: '#2f7ba0', edge: '#46a5bd', quill: '#256184', prime: '#fffdf6', point: '#2b3440', under: '#eef0ec', tail: '#1f6a6c', tailtip: '#3a3f6e', beak: '#30303a', leg: '#36363e', eye: { hue: '#14131c', ring: '#6d7698' }, body: (z, h, usual) => (z < -0.62 && h < 0.4 ? '#30323f' : usual) },
];
const crow = (look: number): Pieces => {
  const c = CROW[look];
  const magpie = look === 2;
  return fowl(6200, { size: [0.08, 0.082, 0.165], skull: 0.074, tail: magpie ? [0.26, 0.036, 7, 0.5] : [0.16, 0.05, 7, 0.16], leg: [0.1255, 0.0085, 0.058], fold: 4 }, c,
    bill([[0, 0.032, 0.058], [0, 0.034, 0.095], [0, 0.026, 0.13], [0, 0.01, 0.152]], magpie ? [0.022, 0.018, 0.0105, 0.001] : [0.027, 0.0225, 0.0135, 0.001], c.beak),
    { arm: [[-0.01, 0.075, -0.095], [0.07, 0.09, -0.105, 0.012], [0.14, 0.095, -0.11, 0.018], [0.18, 0.09, -0.107, 0.017], [0.206, 0.068, -0.105, 0.016]], hand: [[0, 0.08, -0.105], [0.04, 0.08, -0.1], [0.072, 0.07, -0.092], [0.1, 0.03, -0.08]], many: [6, 8], long: [0.168, 0.15], aim: [0.1, -1.5], wide: 0.0195 }, {},
    // Les soies du bec et la barbe du corbeau.
    magpie ? undefined : (b) => {
      if (far()) return;
      for (const s of SIDES) b.use(c.head, FLAT).blade([s * 0.014, 0.052, 0.06], [s * 0.18, -0.1, 1], 0.036, 0.013, [s * 0.4, 1, 0]);
      for (const [x, y] of [[0, -0.022], [-0.018, -0.012], [0.018, -0.012]]) b.use(c.breast, FLAT).blade([x, y, 0.046], [x * 4, -1, 0.35], 0.042, 0.018, [x * 6, 0.2, 1]);
    });
};

/** Le goéland argenté, le marin au manteau d'ardoise, le jeune tacheté. */
const GULL: Plume[] = [
  { back: '#c3d1dd', coat: '#fffdf8', belly: '#fffdf8', breast: '#fffdf8', head: '#fffdf8', wing: '#b9c8d6', cover: '#aebfce', edge: '#c9d6e0', quill: '#bccad6', tip: '#fffdf8', point: '#2e3038', under: '#fdfcf7', tail: '#fffdf8', beak: '#ffc23a', leg: '#f29a7c', eye: { hue: '#ffe07a', pupil: [0.64, 1], ring: '#f9cfa4' } },
  { back: '#56616f', coat: '#fffdf8', belly: '#fffdf8', breast: '#fffdf8', head: '#fffdf8', wing: '#525d6b', cover: '#475260', edge: '#5f6b7a', quill: '#4c5664', tip: '#fffdf8', point: '#262830', under: '#f0f2f2', tail: '#fffdf8', beak: '#ffb52e', leg: '#ffc45c', eye: { hue: '#ffe07a', pupil: [0.64, 1], ring: '#f7b08a' } },
  { back: '#b89c7a', coat: '#e8d9c0', belly: '#f6ecda', breast: '#eadbc3', head: '#f4e9d6', wing: '#b5987a', cover: '#94775a', edge: '#efdfc4', quill: '#7d654c', tip: '#a88d6d', point: '#4a3a2e', under: '#e0d0b6', tail: '#f0e4cf', tailtip: '#6a5240', beak: '#4a3a34', leg: '#e0a894', eye: { ring: '#cdb594' }, mask: (z, h, usual) => (z < -0.3 && h > -0.3 ? '#cdb594' : usual) },
];
const gull = (look: number): Pieces => {
  const c = GULL[look];
  const young = look === 2;
  return fowl(6300, { size: [0.08, 0.08, 0.17], skull: 0.068, tail: [0.12, 0.05, 7, 0.05], leg: [0.1105, 0.0082, 0.05], fold: 4 }, c,
    (b) => {
      bill([[0, 0.028, 0.054], [0, 0.03, 0.092], [0, 0.026, 0.12], [0, 0.009, 0.137]], [0.019, 0.016, 0.0135, 0.002], c.beak, { cere: young ? '#e0a894' : c.beak, tip: young ? '#2e2622' : c.beak })(b);
      // La tache rouge que tapent les petits.
      if (!young && !far()) for (const s of SIDES) dab(b.use('#e2442a', FLAT), { p: [s * 0.0075, 0.0125, 0.108], n: unit([s, -0.4, 0.2]) }, 0.0068, 0.9, 6);
    },
    { arm: [[-0.01, 0.06, -0.075], [0.09, 0.08, -0.078, 0.014], [0.17, 0.092, -0.07, 0.02], [0.23, 0.089, -0.062, 0.019], [0.26, 0.064, -0.06, 0.018]], hand: [[0, 0.085, -0.06], [0.1, 0.06, -0.055], [0.19, 0.012, -0.058]], many: [7, 8], long: [0.21, 0.13], aim: [-0.68, -1.5], wide: 0.0165, mirror: young ? undefined : '#fffdf8' });
};

/** L'aigle royal, le pygargue à tête blanche, le balbuzard. */
const EAGLE: Plume[] = [
  { back: '#6f4628', coat: '#83542f', belly: '#7a4c2b', breast: '#8a5a34', head: '#cf9549', wing: '#96643a', cover: '#7d5030', edge: '#b98650', quill: '#5b3a24', tip: '#3f281b', prime: '#8a6344', point: '#33221a', under: '#b98d62', tail: '#7a5636', tailtip: '#3f281b', beak: '#4a423e', leg: '#ffbe3c', eye: { hue: '#ffb52e', pupil: [0.52, 1], ring: '#8a5a30', brow: '#a06a34', up: 0.05 }, body: (z, h, usual) => (z > 0.6 && h > -0.2 ? '#c08a48' : usual) },
  { back: '#4e382c', coat: '#5c4232', belly: '#54392b', breast: '#644836', head: '#fffdf6', wing: '#65493a', cover: '#54392c', edge: '#7d5d48', quill: '#432e25', tip: '#33231c', under: '#80604a', tail: '#fffdf6', beak: '#ffb52e', leg: '#ffbe3c', eye: { hue: '#ffe07a', pupil: [0.52, 1], ring: '#e8dcc6', brow: '#efe4d0', up: 0.05 }, mask: () => '#fffdf6', body: (z, h, usual) => (z > 0.86 ? '#fffdf6' : usual) },
  {
    back: '#8d6b4a', coat: '#a98660', belly: '#fff6e4', breast: '#fbeed6', head: '#fff6e6', wing: '#93704c', cover: '#7d5d3f', edge: '#d3b48c', quill: '#634a34', tip: '#4a3627', under: '#fbeed8', tail: '#8d6d4c', tailtip: '#4f3b2b', beak: '#3f3a38', leg: '#c9d0c4', eye: { hue: '#ffc23a', pupil: [0.55, 1], ring: '#6a4a34', brow: '#8a684a', up: 0.05 },
    // Le bandeau brun du balbuzard, de l'œil à la nuque, et son collier.
    mask: (z, h, usual) => (Math.abs(h - 0.08) < 0.3 && z < 0.72 ? '#6a4a34' : h > 0.7 && z < -0.1 ? '#a27c55' : usual),
    body: (z, h, usual) => (z > 0.42 && z < 0.72 && h < 0.2 ? '#c9a578' : h > 0.1 ? usual : z > 0.72 ? '#fff6e6' : usual),
  },
];
const eagle = (look: number): Pieces => {
  const c = EAGLE[look];
  const cere = look === 2 ? '#9fb0b4' : '#ffc23a';
  return fowl(6400, { size: [0.118, 0.122, 0.225], skull: 0.092, tail: [0.2, 0.095, 7, 0.08], leg: [0.1705, 0.0165, 0.072], fold: 5 }, c,
    bill([[0, 0.047, 0.066], [0, 0.053, 0.106], [0, 0.05, 0.13], [0, 0.034, 0.15], [0, 0.0, 0.158]], [0.034, 0.0335, 0.028, 0.0185, 0.0015], c.beak, { cere, tip: look === 1 ? '#ffa51e' : '#33292a' }),
    { arm: [[-0.01, 0.1, -0.13], [0.1, 0.125, -0.15, 0.018], [0.21, 0.135, -0.155, 0.028], [0.3, 0.129, -0.151, 0.027], [0.342, 0.095, -0.15, 0.026]], hand: [[0, 0.12, -0.15], [0.06, 0.118, -0.14], [0.108, 0.1, -0.13], [0.15, 0.045, -0.12]], many: [7, 8], long: [0.275, 0.2], aim: [0.28, -1.45], wide: 0.021 },
    thigh(6408, 0.11, 0.05, c.belly, look === 2 ? c.belly : c.coat),
    // La nuque hérissée de plumes en lances.
    (b) => {
      if (far()) return;
      const crown = poll(0.092);
      for (const [z, a] of [[-0.012, 0.42], [-0.03, 0.95], [-0.05, 0.28], [-0.04, 1.45], [-0.06, 1.0]]) for (const s of SIDES) {
        const hue = c.mask?.(z / 0.092, Math.cos(a), c.head) ?? c.head;
        lock(b, place(crown, z, s * a), [0, -0.8, -1], 0.07, 0.042, look ? hue : mix(hue, '#ffcf7a', 0.22), 0.3, false);
      }
    });
};

/** Le héron cendré, l'aigrette, le héron pourpré. */
const HERON: Plume[] = [
  { back: '#8b9bac', coat: '#a3b0be', belly: '#f3f5f3', breast: '#f8f8f3', head: '#fdfcf6', wing: '#94a4b5', cover: '#8393a6', edge: '#aebbc8', quill: '#566074', tip: '#3c4454', under: '#c3ccd4', tail: '#8494a6', beak: '#ffb03a', leg: '#a8925a', eye: { hue: '#ffe07a', pupil: [0.5, 1], ring: '#c9d48a' }, mask: (z, h, usual) => (h > 0.1 && h < 0.8 && z < 0.55 ? '#2c3140' : usual) },
  { back: '#fffdf6', coat: '#fffdf6', belly: '#fffaf0', breast: '#fffdf6', head: '#fffdf6', wing: '#fffdf6', cover: '#fbf5e8', edge: '#fffdf6', quill: '#f6eedf', under: '#fbf6ea', tail: '#fffaf0', beak: '#3a3638', leg: '#3a3636', eye: { hue: '#ffe07a', pupil: [0.5, 1], ring: '#bfd98a' } },
  { back: '#7a4a52', coat: '#94595a', belly: '#7d4438', breast: '#d99a62', head: '#cf8450', wing: '#8a5660', cover: '#744854', edge: '#b07a70', quill: '#4d3642', tip: '#3a2832', under: '#b58690', tail: '#5f3c48', beak: '#ffc04a', leg: '#d39a48', eye: { hue: '#ffe07a', pupil: [0.5, 1], ring: '#d9c86a' }, mask: (_, h, usual) => (h > 0.6 ? '#33282f' : usual) },
];
const heron = (look: number): Pieces => {
  const c = HERON[look];
  const dark = look ? '#33282f' : '#4a5264';
  // Le cou est rayé devant de points sombres ; l'aigrette n'en a pas.
  const throat = (b: Builder, form: Form, ys: readonly number[]): void => {
    cover(b, form, (_, a) => ramp([[-0.5, c.coat], [0.1, mix(c.coat, c.breast, 0.5)], [0.5, c.breast]], Math.cos(a)), { sides: 9, steps: 1.25 });
    if (look !== 1 && !far()) for (const y of ys) for (const s of SIDES) blot(b, form, y + (b.random() - 0.5) * 0.02, s * (0.26 + b.random() * 0.3), 0.0036, dark, 3, 5);
  };
  return fowl(6500, { size: [0.088, 0.092, 0.2], skull: 0.056, tail: [0.1, 0.05, 5, 0.06], leg: [0.4005, 0.0098, 0.078], fold: 5 }, c,
    bill([[0, 0.026, 0.042], [0, 0.0255, 0.1], [0, 0.0135, 0.225]], [0.0185, 0.0145, 0.0012], c.beak, { cere: look === 1 ? '#c9c46a' : c.beak }),
    { arm: [[-0.01, 0.09, -0.12], [0.09, 0.105, -0.135, 0.018], [0.19, 0.11, -0.14, 0.028], [0.265, 0.107, -0.132, 0.027], [0.302, 0.078, -0.13, 0.026]], hand: [[0, 0.1, -0.13], [0.065, 0.095, -0.12], [0.112, 0.08, -0.112], [0.155, 0.03, -0.1]], many: [7, 8], long: [0.18, 0.185], aim: [0.02, -1.48], wide: 0.0235 }, {
      ...thigh(6508, 0.12, 0.034, look === 2 ? c.belly : mix(c.belly, c.coat, 0.3)),
      neck: plush(6509, (b) => {
        throat(b, stalk([[-0.05, 0, 0, 0], [-0.02, 0, 0.044, 0.05], [0.06, 0, 0.036, 0.04], [0.19, 0, 0.028, 0.03], [0.216, 0, 0, 0]]), [0.055, 0.085, 0.115, 0.145, 0.175]);
        // Le jabot de longues plumes fines.
        if (!far()) for (const [x, y, l] of [[0, 0.05, 0.13], [-0.016, 0.035, 0.11], [0.016, 0.035, 0.11], [-0.026, 0.015, 0.085], [0.026, 0.015, 0.085]]) b.use(mix(c.breast, '#ffffff', 0.3), FLAT).blade([x, y, 0.036 - Math.abs(x) * 0.4], [x * 3, -1, 0.28], l, 0.013, [x * 8, 0.2, 1]);
      }),
      nape: plush(6510, (b) => throat(b, stalk([[-0.028, 0, 0, 0], [0, 0, 0.028, 0.03], [0.09, 0, 0.0255, 0.0275], [0.17, 0, 0.027, 0.028], [0.2, 0, 0, 0]]), [0.015, 0.045, 0.075, 0.105])),
    },
    // L'aigrette derrière la nuque.
    (b) => {
      if (!far()) for (const x of [-0.013, 0, 0.013]) b.use(c.mask ? '#2c3140' : c.head, FLAT).blade([x, 0.052, -0.034], [x * 6, -0.2 - Math.abs(x) * 6, -1], x ? 0.125 : 0.145, 0.011, UP, 1, 0, 0.02);
    });
};

// ------------------------------------------------------- le menu peuple

type Mark = readonly [x: number, z: number];
/** Rapproche un contour de son milieu, d'une même distance partout. */
const shrink = (pts: readonly Mark[], by: number): Mark[] => {
  const [mx, mz] = [0, 1].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length);
  return pts.map(([x, z]) => {
    const f = Math.min(0.8, by / (Math.hypot(x - mx, z - mz) || 1));
    return [lerp(x, mx, f), lerp(z, mz, f)];
  });
};
/** Le fond d'une aile d'insecte, de la couleur des nervures dessus, et d'une autre dessous. */
const film = (b: Builder, s: number, edge: readonly Mark[], y: number, top: string, under: string): void => {
  lay(b.use(top, FLAT), edge.map(([x, z]): Vec3 => [s * x, y, z]), UP);
  lay(b.use(under, FLAT), edge.map(([x, z]): Vec3 => [s * x, y - 0.003, z]), [0, -1, 0]);
};
/** Une alvéole posée sur ce fond. */
const cell = (b: Builder, s: number, pts: readonly Mark[], hue: string, y: number, down = false): void =>
  lay(b.use(hue, { vary: 0.035, snow: 0 }), pts.map(([x, z]): Vec3 => [s * x, y, z]), down ? [0, -1, 0] : UP);

interface Moth { rim: string; heart: string; pale: string; low: string; body: string; dot: string; under: string; fore: readonly Mark[]; hind: readonly Mark[] }
/** Le monarque, le bleu des prés, le machaon à queues. Le contour des ailes part de l'épaule et fait le tour par le bout. */
const BUTTERFLY: Moth[] = [
  { rim: '#33201e', heart: '#da780a', pale: '#f2a820', low: '#e8900e', body: '#33282a', dot: '#fffaf0', under: '#e8b070', fore: [[0.002, 0.03], [0.05, 0.078], [0.105, 0.116], [0.158, 0.133], [0.184, 0.118], [0.178, 0.078], [0.158, 0.036], [0.12, 0.004], [0.05, -0.006], [0.004, -0.002]], hind: [[0.004, 0.004], [0.06, 0.008], [0.112, -0.002], [0.134, -0.035], [0.126, -0.075], [0.098, -0.103], [0.06, -0.102], [0.028, -0.072], [0.006, -0.04]] },
  { rim: '#24305e', heart: '#2f86ea', pale: '#62bcff', low: '#4aa3f6', body: '#33344a', dot: '#fffaf0', under: '#c3cbd6', fore: [[0.002, 0.03], [0.045, 0.086], [0.1, 0.124], [0.15, 0.13], [0.176, 0.106], [0.182, 0.066], [0.162, 0.024], [0.118, 0.0], [0.05, -0.006], [0.004, -0.002]], hind: [[0.004, 0.004], [0.06, 0.006], [0.112, -0.006], [0.132, -0.042], [0.12, -0.084], [0.086, -0.105], [0.05, -0.094], [0.024, -0.066], [0.006, -0.04]] },
  { rim: '#33282a', heart: '#ffe06a', pale: '#fff0a0', low: '#ffe88a', body: '#4a3e36', dot: '#ffe88a', under: '#fff0b8', fore: [[0.002, 0.03], [0.055, 0.074], [0.115, 0.108], [0.172, 0.126], [0.186, 0.108], [0.172, 0.066], [0.15, 0.028], [0.112, 0.002], [0.05, -0.006], [0.004, -0.002]], hind: [[0.004, 0.004], [0.056, 0.008], [0.102, -0.002], [0.118, -0.034], [0.108, -0.072], [0.084, -0.094], [0.078, -0.142], [0.064, -0.144], [0.058, -0.096], [0.026, -0.066], [0.006, -0.036]] },
];
const butterfly = (look: number): Pieces => {
  const c = BUTTERFLY[look];
  const [blue, swallow] = [look === 1, look === 2];
  const out = (root: Mark, end: Mark, f: number): Mark => [lerp(root[0], end[0], f), lerp(root[1], end[1], f)];
  const wing = (s: number): Draw => (b) => {
    const [a, z]: Mark[] = [[0.014, 0.016], [0.014, -0.004]];
    // Les bouts des nervures ; celles du machaon évitent sa queue.
    const [fore, hind] = [c.fore.slice(1, -1), c.hind.slice(1, swallow ? 6 : -1)];
    const vein = blue ? 0.0024 : 0.0034;
    /** Des alvéoles entre les nervures, de `near` à `end` de leur longueur. */
    const cells = (root: Mark, ends: readonly Mark[], [near, end]: readonly [number, number], hue: (k: number) => string, y: number, down = false): void => {
      for (let k = 1; k < ends.length; k++) cell(b, s, shrink([out(root, ends[k - 1], near), out(root, ends[k], near), out(root, ends[k], end), out(root, ends[k - 1], end)], vein), hue(k), y, down);
    };
    const heart = (root: Mark, ends: readonly Mark[], f: number): Mark[] => shrink([root, ...ends.map((p) => out(root, p, f))], vein);
    film(b, s, c.fore, 0.004, c.rim, c.under);
    film(b, s, c.hind, 0, c.rim, c.under);
    if (far()) {
      cell(b, s, heart(a, fore.filter((_, k) => k % 2 === 0), 0.82), c.heart, 0.008);
      return cell(b, s, heart(z, hind.filter((_, k) => k % 2 === 0), 0.8), c.low, 0.004);
    }
    // Le machaon a trois bandes noires en travers ; les autres, un cœur et un rang d'alvéoles.
    if (swallow) for (const band of [[0.12, 0.3], [0.36, 0.56], [0.6, 0.8]] as const) cells(a, fore, band, (k) => (k % 2 ? c.pale : c.heart), 0.007);
    else {
      cell(b, s, heart(a, fore, 0.44), c.heart, 0.007);
      cells(a, fore, [0.47, 0.83], (k) => (k < 4 ? mix(c.heart, c.pale, 0.45) : c.pale), 0.007);
    }
    cell(b, s, heart(z, hind, 0.46), mix(c.low, c.heart, 0.35), 0.003);
    cells(z, hind, [0.49, swallow ? 0.76 : 0.82], (k) => (k % 2 ? c.low : mix(c.low, c.pale, 0.6)), 0.003);
    // Dessous, le même dessin, plus pâle.
    cells(a, fore, [0.4, 0.82], () => mix(c.under, c.heart, 0.45), -0.002, true);
    cells(z, hind, [0.42, 0.8], () => mix(c.under, c.low, 0.35), -0.006, true);
    // Un rang de perles dans le liseré.
    const pearl = ([x, w]: Mark, r: number, hue: string, y: number): void => cell(b, s, [[x - r, w], [x, w + r], [x + r, w], [x, w - r]], hue, y);
    const between = (ends: readonly Mark[], root: Mark, f: number): Mark[] => ends.slice(1).map((p, k) => out(root, [(p[0] + ends[k][0]) / 2, (p[1] + ends[k][1]) / 2], f));
    for (const p of between(fore, a, 0.925).slice(blue ? 2 : 0)) pearl(p, swallow ? 0.0062 : 0.0048, c.dot, 0.0075);
    for (const p of between(hind, z, 0.91)) pearl(p, swallow ? 0.0062 : 0.0044, swallow ? '#5aa8e8' : c.dot, 0.0035);
    if (swallow) {
      pearl([0.05, -0.078], 0.0125, '#3f7fd0', 0.0045);
      pearl([0.05, -0.076], 0.0085, '#ff5a2e', 0.006);
    }
  };
  return {
    body: part(6601, (b) => {
      cover(b, round([[-0.1, -0.002, 0, 0], [-0.055, 0, 0.0125, 0.013], [-0.018, 0, 0.012, 0.013], [0.012, 0, 0.0185, 0.0195], [0.042, 0, 0.0125, 0.0135], [0.062, 0.002, 0.0185, 0.018], [0.082, 0.002, 0, 0]]), ([, , z], a, t) => {
        if (z < -0.02 && Math.floor(t * 4) % 2) return mix(c.body, c.heart, blue ? 0.35 : 0.5);
        return z > -0.02 && z < 0.036 && Math.cos(a) > 0 ? mix(c.body, c.pale, 0.28) : c.body;
      }, { sides: 7, steps: 2 });
      for (const s of SIDES) {
        horn(b, flip([[0.006, 0.012, 0.075], [0.026, 0.04, 0.11], [0.046, 0.047, 0.134]], s), 0.0022, 0.0022, c.body, 3);
        if (far()) continue;
        pod(b, [s * 0.046, 0.047, 0.136], [0.0046, 0.0046, 0.0062], c.heart, 5);
        dab(b.use('#fffaf0', FLAT), { p: [s * 0.0165, 0.008, 0.067], n: unit([s, 0.35, 0.4]) }, 0.0052, 1, 5);
      }
      if (!far()) b.use(c.body, FLAT).tube([[0, -0.01, 0.076], [0, -0.02, 0.088], [0, -0.012, 0.094]], [0.002, 0.002, 0.0016], 3);
    }, 0.1),
    wingr: part(6602, wing(-1), 0),
    wingl: part(6602, wing(1), 0),
  };
};

/** La bleue, la rouge, la verte à l'œil d'or. */
const DRAGONFLY = [
  { body: '#2f93e0', ring: '#1d4676', eye: '#35c9c0', wing: '#e6f6fa', vein: '#7fb3cc', spot: '#1d4676' },
  { body: '#ec4a30', ring: '#8f2a26', eye: '#8a2f3a', wing: '#fdf0e0', vein: '#d9946e', spot: '#a8322a' },
  { body: '#5cbc4a', ring: '#2a5e34', eye: '#f0c83a', wing: '#f0f8e0', vein: '#93b878', spot: '#4a3a2a' },
];
/** Le bord d'attaque et le bord de fuite d'une aile de libellule, de l'attache au bout, à 0,211. */
const LEAD = [0.011, 0.022, 0.028, 0.03, 0.029, 0.025, 0.008];
const TRAIL = [-0.007, -0.02, -0.027, -0.027, -0.022, -0.014, 0.001];
const dragonfly = (look: number): Pieces => {
  const c = DRAGONFLY[look];
  /** `back` : l'aile de derrière est plus large vers l'attache ; `sweep` : de combien le bout avance. */
  const wing = (s: number, back: number, sweep: number): Draw => (b) => {
    const xs = far() ? [0, 0.09, 0.2, 0.211] : [0, 0.028, 0.062, 0.096, 0.13, 0.163, 0.191, 0.211];
    const on = (list: readonly number[], x: number): number => {
      const t = (x / 0.211) * (list.length - 1);
      const k = Math.min(list.length - 2, Math.floor(t));
      return lerp(list[k], list[k + 1], t - k);
    };
    const lead = (x: number): number => on(LEAD, x) + sweep * x;
    const trail = (x: number): number => on(TRAIL, x) + sweep * x - back * Math.sin(Math.PI * clamp(x / 0.211, 0, 1) ** 0.6);
    const edge = [...xs.map((x): Mark => [x, lead(x)]), ...[...xs].reverse().map((x): Mark => [x, trail(x)])];
    film(b, s, edge, 0, far() ? c.wing : c.vein, c.wing);
    if (far()) return cell(b, s, [[0, 0.013], [0.09, lead(0.09)], [0.09, lead(0.09) - 0.009], [0, 0.006]], c.vein, 0.004);
    // Une rangée de cases devant, dont la tache du bout, et des cases deux fois plus serrées derrière.
    const split = (x: number): number => lerp(lead(x), trail(x), 0.4 - x * 0.35);
    for (let k = 1; k < xs.length; k++) {
      const [p, q] = [xs[k - 1], xs[k]];
      cell(b, s, shrink([[p, lead(p)], [q, lead(q)], [q, split(q)], [p, split(p)]], 0.0021), k === 6 ? c.spot : c.wing, 0.003);
      for (const [u, v] of [[p, (p + q) / 2], [(p + q) / 2, q]]) cell(b, s, shrink([[u, split(u)], [v, split(v)], [v, trail(v)], [u, trail(u)]], 0.0017), c.wing, 0.003);
    }
  };
  return {
    body: part(6701, (b) => {
      const abdomen = round([[-0.262, 0.004, 0, 0], [-0.248, 0.004, 0.0115, 0.011], [-0.2, 0.004, 0.0088, 0.009], [-0.14, 0.003, 0.0085, 0.009], [-0.085, 0.001, 0.0105, 0.011], [-0.05, 0, 0.0145, 0.016]]);
      cover(b, abdomen, (_, a, t) => (Math.floor(t * 2) % 2 && Math.cos(a) > -0.6 ? c.body : c.ring), { sides: 7, steps: 2 });
      // Le thorax bossu, rayé de clair sur les flancs.
      cover(b, round([[-0.056, 0, 0, 0], [-0.034, 0.001, 0.021, 0.024], [0.008, 0.004, 0.027, 0.031], [0.038, 0.003, 0.016, 0.018], [0.052, 0.003, 0.009, 0.01]]), ([, , z], a) => {
        const h = Math.cos(a);
        if (h > 0.9) return c.ring;
        return Math.abs(h) < 0.5 && Math.abs(z) < 0.026 ? mix(c.body, '#fff6c8', 0.42) : c.body;
      }, { sides: 9, steps: 2 });
      for (const s of SIDES) {
        // Des yeux énormes, qui se touchent sur le front.
        b.use(c.eye, STILL).move(s * 0.0165, 0.008, 0.061, () => b.ball(0.022, 0.023, 0.022, { under: 0.72 }));
        if (far()) continue;
        dab(b.use('#fffaf0', STILL), { p: [s * 0.0235, 0.0235, 0.071], n: unit([s * 0.3, 0.7, 0.55]) }, 0.0048, 1, 6);
        for (const [z, x] of [[0.025, 0.034], [0.006, 0.04], [-0.016, 0.036]]) b.use(c.ring, FLAT).tube([[s * 0.012, -0.018, z], [s * x, -0.026, z + 0.012], [s * (x - 0.004), -0.05, z + 0.019]], [0.0032, 0.0026, 0.0016], 3);
        b.use(c.ring, FLAT).blade([s * 0.005, 0.005, -0.254], [s * 0.35, 0, -1], 0.022, 0.0065, UP);
      }
      pod(b, [0, -0.006, 0.068], [0.0145, 0.0125, 0.0145], mix(c.body, '#fff6c8', 0.35), 7);
    }, 0.1),
    wingr: part(6702, wing(-1, 0, 0.2), 0),
    wingl: part(6702, wing(1, 0, 0.2), 0),
    hindr: part(6703, wing(-1, 0.012, -0.3), 0),
    hindl: part(6703, wing(1, 0.012, -0.3), 0),
  };
};

/** La verte à bandeau, la rousse mouchetée, la turquoise à taches orange. */
const FROG = [
  { coat: '#79bf3e', back: '#5a9a30', flank: '#a6d45a', belly: '#fbf3cc', spot: '#3f7a28', band: '#e8f08a', eye: '#ffc63a' },
  { coat: '#b3834a', back: '#8a5f32', flank: '#cda06a', belly: '#fbeed0', spot: '#5f4022', band: '#cda06a', eye: '#ffd05a' },
  { coat: '#2fb5a8', back: '#1f8f90', flank: '#5ad0ba', belly: '#ffe89a', spot: '#f08a18', band: '#5ad0ba', eye: '#ffe88a' },
];
const frog = (look: number): Pieces => {
  const c = FROG[look];
  const trunk = round([[-0.125, -0.012, 0, 0], [-0.098, -0.008, 0.052, 0.038, 0.035], [-0.03, 0, 0.089, 0.067, 0.056], [0.05, 0.004, 0.098, 0.064, 0.058], [0.11, 0, 0.077, 0.045, 0.044], [0.15, -0.004, 0, 0]], [[-0.03, 0.62, 0.05, 0.16, 0.004]]);
  const dark = look === 2 ? DARK : c.spot;
  /** Un os, rayé en travers chez la rousse et la turquoise. */
  const bone = (bands: Parameters<typeof stalk>[0], hue: string): Draw => (b) =>
    cover(b, stalk(bands), (_, a, t) => (look && Math.floor(t * 2) % 2 && Math.cos(a) > -0.2 ? mix(hue, c.spot, 0.75) : hue), { sides: 6, steps: 1.5 });
  /** Des doigts en éventail, palmés jusqu'à `web` de leur longueur, une pastille au bout. */
  const toes = (angles: readonly number[], long: number, web: number): Draw => (b) => {
    const at = (a: number, l: number, y: number): Vec3 => [Math.sin(a) * l, y, Math.cos(a) * l];
    angles.forEach((a, k) => {
      b.use(c.flank, FLAT).blade([0, -0.004, 0], [Math.sin(a), -0.03, Math.cos(a)], long, 0.013, UP);
      if (far()) return;
      dab(b.use(mix(c.flank, c.belly, 0.45), FLAT), { p: at(a, long * 0.95, -0.0085), n: UP }, 0.0072, 1, 6);
      if (k) lay(b.use(mix(c.flank, c.coat, 0.6), FLAT), [[0, -0.006, 0], at(angles[k - 1], long * web, -0.007), at((angles[k - 1] + a) / 2, long * web * 0.78, -0.007), at(a, long * web, -0.007)], UP);
    });
  };
  return {
    body: plush(6801, (b) => {
      cover(b, trunk, ([, , z], a) => {
        const h = Math.cos(a);
        if (h < -0.3) return c.belly;
        // Un bandeau de l'œil à la hanche.
        if (Math.abs(h - 0.06) < 0.18) return z < 0.07 ? c.band : c.flank;
        return ramp([[0.2, c.flank], [0.5, c.coat], [0.95, c.back]], h);
      }, { sides: 14, steps: 1.8 });
      // La peau mouchetée : de grosses taches, puis des points.
      blots(b, trunk, look === 2 ? [[-0.04, 0.45, 0.018], [0.03, 0.75, 0.016], [-0.075, 0.95, 0.013], [0.085, 0.3, 0.011]] : [[-0.05, 0.42, 0.015], [0.01, 0.8, 0.014], [0.035, 0.25, 0.012], [-0.082, 0.9, 0.011], [-0.012, 0.16, 0.007], [-0.03, 1.02, 0.008], [0.06, 0.62, 0.007], [-0.088, 0.35, 0.007]], c.spot);
      for (const s of SIDES) {
        pod(b, [s * 0.052, 0.054, 0.068], [0.034, 0.031, 0.036], c.coat, 8);
        if (far()) continue;
        // Le tympan derrière l'œil, la narine, une bouche fendue jusqu'aux joues.
        dab(b.use(mix(c.back, DARK, 0.2), FLAT), place(trunk, 0.028, s * 1.18), 0.0115, 1, 7);
        dab(b.use(mix(c.back, DARK, 0.5), FLAT), place(trunk, 0.137, s * 0.62), 0.0034, 1, 5);
        b.use(mix(dark, DARK, 0.35), FLAT).tube([[0.147, 1.6], [0.128, 1.62], [0.098, 1.66], [0.06, 1.54]].map(([z, a]) => place(trunk, z, s * a).p), 0.0026, 3);
      }
    }),
    eyes: part(6802, (b) => {
      const r = 0.0225;
      for (const s of SIDES) b.move(s * 0.066, 0.064, 0.082, () => b.turn(s * 0.95, () => b.pitch(-0.12, () => {
        cover(b, round([[-0.004, 0, r, r * 0.98], [0.008, 0, r * 0.9, r * 0.86], [0.0165, 0, 0, 0]]), ([, y]) => (y < 0 ? mix(c.eye, '#d9822e', 0.35) : c.eye), { sides: 9, steps: 1, finish: STILL });
        // La pupille couchée, son éclat, et une paupière lasse.
        dab(b.use(DARK, STILL), { p: [0, -0.001, 0.0135], n: [0, 0, 1] }, 0.0142, 0.56, 8);
        if (far()) return;
        dab(b.use('#fffaf0', STILL), { p: [-s * 0.0065, 0.0062, 0.0152], n: [0, 0, 1] }, 0.0042, 1, 5);
        const at = (a: number, g: number, z: number): Vec3 => [Math.sin(a) * r * g, Math.cos(a) * r * g + 0.001, z];
        for (const a of [-1.125, -0.375, 0.375, 1.125]) lay(b.use(c.back, FLAT), [at(a - 0.375, 1.18, -0.006), at(a + 0.375, 1.18, -0.006), at(a + 0.375, 0.78, 0.0125), at(a - 0.375, 0.78, 0.0125)], [Math.sin(a), 1, 1]);
      })));
    }, 0),
    thigh: plush(6803, bone([[0.024, 0, 0, 0], [0.01, 0, 0.021, 0.027], [-0.04, 0, 0.026, 0.034], [-0.112, 0, 0.0135, 0.016]], c.coat)),
    shin: plush(6804, bone([[0.012, 0, 0, 0], [0, 0, 0.0145, 0.017], [-0.042, 0, 0.018, 0.021], [-0.112, 0, 0.0085, 0.0095]], c.coat)),
    arm: plush(6805, bone([[0.014, 0, 0, 0], [0, 0, 0.0135, 0.015], [-0.062, 0, 0.0115, 0.0125]], c.coat)),
    wrist: plush(6806, bone([[0.01, 0, 0, 0], [0, 0, 0.0112, 0.0122], [-0.06, 0, 0.0085, 0.0085]], c.flank)),
    foot: part(6807, toes([-0.75, -0.25, 0.25, 0.75], 0.088, 0.66), 0),
    hand: part(6808, toes([-0.75, 0, 0.75], 0.042, 0.3), 0),
  };
};

/** Le tourteau rouge, le bleu aux pinces orange, le crabe des sables. */
const CRAB = [
  { shell: '#e4532c', back: '#b93a20', edge: '#ff8a4e', belly: '#ffdfb4', leg: '#ee7040', claw: '#f0683a', tip: '#3a2624', spot: '#ff9a5e', bump: '#f47848' },
  { shell: '#3f86c4', back: '#2b5f94', edge: '#8cc4e4', belly: '#f7e2bf', leg: '#62a2d0', claw: '#ff8f4a', tip: '#fff0d6', spot: '#a8d8ec', bump: '#5aa0d6' },
  { shell: '#dbb475', back: '#b98a4a', edge: '#f2dcab', belly: '#fff3dd', leg: '#e6c78c', claw: '#ebc07a', tip: '#8a5a3c', spot: '#9a6a3a', bump: '#e8c68c' },
];
/** Le tour de la carapace, plus large que longue, vu de dessus : du milieu du front au milieu de l'arrière. */
const SHELL: readonly Mark[] = [[0, 0.098], [0.05, 0.1], [0.098, 0.088], [0.132, 0.06], [0.15, 0.02], [0.128, -0.036], [0.084, -0.078], [0.03, -0.095]];
/** Le dessus de la carapace : un dôme, et des bosses de part et d'autre du cœur. `k` : 0 au milieu, 1 au bord. */
const dome = (x: number, z: number, k = Math.hypot(x / 0.15, z / 0.1)): number => {
  const hill = (u: number, v: number, r: number, up: number): number => up * Math.exp(-((Math.abs(x) - u) ** 2 + (z - v) ** 2) / (r * r));
  return 0.012 + 0.05 * (1 - Math.min(1, k) ** 2.4) + hill(0.06, 0.02, 0.06, 0.007) + hill(0, -0.035, 0.06, 0.005);
};
const crab = (look: number): Pieces => {
  const c = CRAB[look];
  const rim = [...SHELL, ...SHELL.slice(1).reverse().map(([x, z]): Mark => [-x, z])];
  const claw = (s: number): (() => MeshData) => plush(6903, (b) => {
    // La pince droite est la plus grosse.
    const g = s < 0 ? 1.25 : 0.95;
    stem(b, flip([[0, 0, 0], [0.034, 0.002, 0.014], [0.054, 0.006, 0.042], [0.036, 0.012, 0.084]], s), (u) => lerp(0.0125, 0.0165, Math.sin(Math.PI * u) ** 0.6), c.leg, { around: 6, steps: 1 });
    b.move(s * 0.03, 0.014, 0.085, () => b.turn(-s * 0.45, () => b.size(g, g, g, () => {
      const palm = round([[-0.014, 0, 0, 0], [-0.004, 0, 0.018, 0.018], [0.026, 0, 0.034, 0.03], [0.05, 0, 0.029, 0.025], [0.064, 0, 0, 0]]);
      cover(b, palm, (_, a) => (Math.cos(a) < -0.5 ? mix(c.claw, c.belly, 0.7) : c.claw), { sides: 8, steps: 1.25 });
      // Le doigt fixe et le pouce, d'une autre couleur au bout.
      const finger = (line: readonly Vec3[], r: number): void => stem(b, flip(line, s), (u) => r * (1 - u) ** 0.7, (u) => (u > 0.5 ? c.tip : c.claw), { around: 5, steps: 1.5 });
      finger([[0.02, 0.003, 0.044], [0.037, 0.005, 0.078], [0.012, 0.005, 0.118]], 0.019);
      finger([[-0.018, -0.002, 0.044], [-0.024, -0.002, 0.074], [-0.004, -0.002, 0.106]], 0.0145);
      if (far()) return;
      for (const [z, a] of [[0.012, 0.4], [0.03, -0.35], [0.042, 0.55]]) blot(b, palm, z, s * a, 0.0055, mix(c.claw, '#fff0d6', 0.45), 1, 5);
    })));
  });
  return {
    body: plush(6901, (b) => {
      // Des anneaux, du ventre au sommet ; le bord est clair.
      const ring = (k: number, y?: number): Vec3[] => rim.map(([x, z]) => [x * k, y ?? dome(x * k, z * k, k), z * k]);
      const rows = far() ? [ring(0.55, -0.03), ring(1, 0.01), ring(0.62), ring(0)] : [ring(0.6, -0.028), ring(1, 0.002), ring(0.97, 0.016), ring(0.8), ring(0.56), ring(0.3), ring(0)];
      rows.slice(1).forEach((r, i) => rim.forEach((_, s) => {
        const next = (s + 1) % rim.length;
        const quad = [rows[i][s], rows[i][next], r[next], r[s]].slice(0, i === rows.length - 2 ? 3 : 4);
        const heart = quad.reduce((m, p) => add(m, p, 1 / quad.length), [0, 0, 0] as Vec3);
        const hue = i < 1 ? c.belly : i === 1 && !far() ? c.edge : ramp([[0.1, c.bump], [0.45, c.shell], [0.85, mix(c.shell, c.back, 0.75)]], Math.hypot(heart[0] / 0.15, heart[2] / 0.1));
        lay(b.use(hue, { vary: 0.045, snow: i < 1 ? 0 : 0.6 }), quad, i < 1 ? [heart[0], -0.1, heart[2]] : [heart[0], 0.12, heart[2]]);
      }));
      if (far()) return;
      const dot = (x: number, z: number, r: number): void =>
        lay(b.use(c.spot, FLAT), Array.from({ length: 5 }, (_, k): Vec3 => {
          const [u, v] = [x + Math.cos((k / 5) * TAU) * r, z + Math.sin((k / 5) * TAU) * r];
          return [u, dome(u, v) + 0.002, v];
        }), UP);
      dot(0, -0.043, 0.0085);
      for (const s of SIDES) {
        // Des dents sur le bord, des taches sur les bosses, la bouche et les antennes.
        for (const [x, z, a] of [[0.07, 0.094, 0.25], [0.104, 0.084, 0.6], [0.129, 0.062, 0.95], [0.146, 0.03, 1.35], [0.143, -0.006, 1.75]]) {
          const at = (out: number, side: number, y: number): Vec3 => [s * (x + Math.sin(a) * out + Math.cos(a) * side), y, z + Math.cos(a) * out - Math.sin(a) * side];
          const [left, right, crest, tip] = [at(-0.008, -0.014, 0.004), at(-0.008, 0.014, 0.004), at(-0.01, 0, 0.021), at(0.017, 0, 0.006)];
          b.use(c.edge, FLAT);
          for (const [f, out] of [[[left, crest, tip], UP], [[crest, right, tip], UP], [[left, right, tip], [0, -1, 0]]] as Array<[Vec3[], Vec3]>) lay(b, f, out);
        }
        for (const [x, z, r] of [[0.052, 0.032, 0.0095], [0.084, -0.014, 0.0085], [0.034, -0.05, 0.007], [0.098, 0.03, 0.006], [0.02, 0.012, 0.005]]) dot(s * x, z, r);
        b.use(c.leg, FLAT).tube([[s * 0.012, -0.004, 0.096], [s * 0.026, -0.012, 0.1], [s * 0.03, -0.024, 0.09]], 0.0062, 4);
        b.use(c.leg, FLAT).blade([s * 0.018, 0.012, 0.096], [s * 0.35, 0.35, 1], 0.045, 0.0035, UP);
      }
      b.use(mix(c.back, DARK, 0.4), FLAT).tube([[-0.026, 0.0, 0.0985], [0, -0.005, 0.1], [0.026, 0.0, 0.0985]], 0.0032, 3);
    }),
    // Les yeux au bout de leurs tiges.
    eyes: part(6902, (b) => {
      for (const s of SIDES) {
        b.use(c.leg, FLAT).tube([[s * 0.034, -0.004, 0], [s * 0.042, 0.022, 0.004], [s * 0.047, 0.05, 0.006]], [0.0085, 0.0062, 0.0078], far() ? 3 : 5);
        b.move(s * 0.047, 0.062, 0.006, () => b.turn(s * 0.22, () => b.pitch(-0.16, () => {
          pod(b, [0, 0, 0], [0.0215, 0.0235, 0.021], '#fffaf0', 8, STILL);
          dab(b.use(DARK, STILL), { p: [0, 0.001, 0.0165], n: [0, 0, 1] }, 0.0118, 1.18, 8);
          if (!far()) dab(b.use('#fffaf0', STILL), { p: [-s * 0.0036, 0.0062, 0.0185], n: [0, 0, 1] }, 0.0036, 1, 5);
        })));
      }
    }, 0),
    clawr: claw(-1),
    clawl: claw(1),
    thigh: plush(6904, (b) => cover(b, stalk([[0.014, 0, 0, 0], [0, 0, 0.0135, 0.0165], [-0.083, 0, 0.0112, 0.0132], [-0.1, 0, 0, 0]]), ([, y]) => (y < -0.084 ? c.edge : c.leg), { sides: 5, steps: 1 })),
    shin: plush(6905, (b) => cover(b, stalk([[0.006, 0, 0, 0], [-0.006, 0, 0.0112, 0.0125], [-0.05, 0, 0.0088, 0.0105], [-0.106, 0, 0, 0]]), ([, y]) => (y < -0.062 ? c.tip : c.leg), { sides: 5, steps: 1 })),
  };
};

export const SMALL: Pieces = {
  ...looks('hare', hare),
  ...looks('lizard', lizard),
  ...looks('seal', seal),
  ...looks('songbird', songbird),
  ...looks('crow', crow),
  ...looks('gull', gull),
  ...looks('eagle', eagle),
  ...looks('heron', heron),
  ...looks('butterfly', butterfly),
  ...looks('dragonfly', dragonfly),
  ...looks('frog', frog),
  ...looks('crab', crab),
  ...looks('dolphin', dolphin),
};
