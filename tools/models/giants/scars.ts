import { far, stem, TAU } from '../fauna/craft.ts';
import { dice, lerp, smoothstep, unit, type Vec3 } from '../lib/engine/math.ts';
import { type MeshData, mix } from '../lib/engine/mesh.ts';
import { Giant, grain } from './kit.ts';

/** Ce qu'il laisse : la cuvette où il dormait, l'empreinte de ses pas, les mottes qui tombent de lui. La teinte 1 est celle de la terre. */

/**
 * Un creux : on ne peut pas trouer le sol, alors il est presque à plat, un bourrelet autour, et ce sont ses normales et
 * ses teintes qui le creusent. `rim` : son bord dans chaque direction ; `deep` : de combien il a l'air creusé.
 */
function hollow(b: Giant, rim: (a: number) => number, deep: number, lip: number, { sides = 20, dark = 0.55, seed = 1, rows = [0, 0.3, 0.58, 0.8, 0.92, 1.05, 1.18] }: { sides?: number; dark?: number; seed?: number; rows?: readonly number[] } = {}): void {
  const n = far() ? Math.max(6, Math.round(sides * 0.5)) : sides;
  const steps = far() ? rows.filter((_, k) => k % 2 === 0) : rows;
  // Sa hauteur vraie, puis sa pente : elle regarde vers le milieu, sauf derrière le bourrelet.
  const high = (f: number): number => 0.012 + lip * smoothstep(0.62, 0.95, f) * (1 - smoothstep(0.98, 1.18, f)) - 0.05 * smoothstep(1.05, 1.18, f);
  const slope = (f: number): number => (f < 0.95 ? deep * smoothstep(0.25, 0.8, f) : -deep * 0.7);
  const at = (a: number, f: number): Vec3 => {
    const r = rim(a) * f;
    return [Math.sin(a) * r, high(f) * (1 + 0.4 * grain([Math.sin(a) * r * 6, 0, Math.cos(a) * r * 6], 3, seed)), Math.cos(a) * r];
  };
  const ids = steps.map((f) => Array.from({ length: n }, (_, s) => {
    const a = (s / n) * TAU;
    const p = at(a, f);
    const g = 0.12 * grain([p[0] * 5, 0, p[2] * 5], 3, seed + 2);
    b.use('#ffffff', { tint: 1, snow: 0.25, vary: 0.05 });
    const shade = mix('#000000', '#ffffff', Math.min(1, lerp(dark, 1, smoothstep(0.35, 1, f)) + g));
    return b.point(p, unit([-Math.sin(a) * slope(f), 1, -Math.cos(a) * slope(f)]), shade);
  }));
  for (let k = 1; k < steps.length; k++) for (let s = 0; s < n; s++) {
    const t = (s + 1) % n;
    if (k > 1 || steps[0] > 0) b.weave(ids[k - 1][s], ids[k][s], ids[k - 1][t]);
    b.weave(ids[k - 1][t], ids[k][s], ids[k][t]);
  }
}

/** La cuvette de terre nue : au sol, un peu plus longue que large, des cailloux et des racines dedans. */
const bed = (): MeshData => {
  const b = new Giant(4701, 0.4);
  const roll = dice(4702);
  const rim = (a: number): number => (1.12 + 0.18 * Math.cos(a) ** 2) * (1 + 0.05 * Math.sin(a * 5 + 1) + 0.035 * Math.sin(a * 11));
  hollow(b, rim, 0.55, 0.05, { sides: 44, dark: 0.5, seed: 3, rows: [0, 0.18, 0.36, 0.54, 0.7, 0.82, 0.92, 1, 1.08, 1.18] });
  for (let k = 0; k < (far() ? 7 : 26); k++) {
    const [a, f] = [k * 2.39996, Math.sqrt((k + 1) / 27) * 0.98];
    const r = 0.022 + roll() * 0.045;
    b.use(['#ffffff', '#d8d2c8', '#b9b2a8'][k % 3], { tint: 1, snow: 0.6, vary: 0.12 }).move(Math.sin(a) * rim(a) * f, r * 0.35, Math.cos(a) * rim(a) * f, () => b.turn(k, () => b.ball(r * 1.2, r * 0.75, r, { detail: 0, flat: true, rough: 0.2 })));
  }
  if (!far()) for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + roll() * 0.4;
    const p = (f: number, bend: number, y: number): Vec3 => [Math.sin(a + bend) * rim(a) * f, y, Math.cos(a + bend) * rim(a) * f];
    stem(b, [p(1.0, 0, 0.02), p(0.86, 0.06, 0.055), p(0.72, -0.05, 0.03), p(0.6, 0.05, 0.0)], (u) => 0.02 * (1 - u * 0.75), '#a8835c', { around: 5, steps: 2, finish: { snow: 0.3 } });
  }
  return b.build(0.4);
};

/** Un trou ovale, tourné et posé là. */
const hole = (b: Giant, x: number, z: number, wide: number, long: number, turn: number, more: { deep?: number; lip?: number; sides?: number; blunt?: number; seed?: number } = {}): void => {
  const { deep = 0.8, lip = 0.022, sides = 14, blunt = 2, seed = 1 } = more;
  b.move(x, 0, z, () => b.turn(turn, () => hollow(b, (a) => 1 / (Math.abs(Math.sin(a) / wide) ** blunt + Math.abs(Math.cos(a) / long) ** blunt) ** (1 / blunt), deep, lip, { sides, seed, dark: 0.42, rows: [0, 0.45, 0.8, 0.95, 1.2] })));
};
const print = (draw: (b: Giant) => void) => (): MeshData => {
  const b = new Giant(4711, 0.3);
  draw(b);
  return b.build(0.3);
};

/** Une motte ou un caillou. */
const clod = (seed: number, wide: number, high: number, long: number) => (): MeshData => {
  const b = new Giant(seed, 0.4);
  b.use('#ffffff', { tint: 1, vary: 0.14, snow: 0.3 }).ball(wide, high, long, { detail: far() ? 0 : 1, flat: true, rough: 0.24 });
  for (let k = 0; k < (far() ? 0 : 3); k++) b.use(k % 2 ? '#d9cbb8' : '#a89a8a', { tint: 1, vary: 0.1, snow: 0.3 }).move(Math.sin(k * 2.2 + seed) * wide * 0.7, high * (0.3 - k * 0.3), Math.cos(k * 2.2 + seed) * long * 0.7, () => b.ball(wide * 0.45, high * 0.45, long * 0.4, { detail: 0, flat: true, rough: 0.2 }));
  return b.build(0.4);
};

export const SCARS: Record<string, () => MeshData> = {
  'giant-bed': bed,
  // Un sabot fendu, une patte à cinq griffes, une patte ronde et une pointe de crabe : toutes vers +z.
  'giant-print0': print((b) => { for (const s of [-1, 1]) hole(b, s * 0.082, 0.03, 0.07, 0.17, s * 0.1, { seed: 2 + s }); }),
  'giant-print1': print((b) => {
    hole(b, 0, -0.03, 0.17, 0.17, 0, { blunt: 2.4, seed: 4, sides: 18 });
    for (let k = -2; k <= 2; k++) hole(b, k * 0.088, 0.19 - Math.abs(k) * 0.03, 0.036, 0.052, k * 0.2, { sides: 9, seed: k + 9, lip: 0.014 });
  }),
  'giant-print2': print((b) => {
    hole(b, 0, 0, 0.18, 0.18, 0, { blunt: 2.2, seed: 5, sides: 18 });
    for (let k = -1.5; k <= 1.5; k++) hole(b, Math.sin(k * 0.46) * 0.245, Math.cos(k * 0.46) * 0.245, 0.028, 0.055, k * 0.46, { sides: 8, seed: k + 12, lip: 0.012 });
  }),
  'giant-print3': print((b) => hole(b, 0, 0, 0.075, 0.1, 0, { deep: 1.3, lip: 0.045, seed: 6, sides: 12 })),
  'giant-clod0': clod(4721, 0.075, 0.06, 0.085),
  'giant-clod1': clod(4722, 0.055, 0.05, 0.05),
  'giant-clod2': clod(4723, 0.1, 0.065, 0.075),
};
