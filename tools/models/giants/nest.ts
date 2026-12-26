import { far, stem, TAU } from '../fauna/craft.ts';
import { GREEN_FLORA } from '../flora/green.ts';
import { HIGH_FLORA } from '../flora/high.ts';
import { SHORE_FLORA } from '../flora/shore.ts';
import { cross, dice, lerp, smoothstep, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { mix, type MeshData } from '../lib/engine/mesh.ts';
import { Giant, grain, rooted, tuft } from './kit.ts';

/**
 * Le nid : la terre qui a recouvert le géant endormi, en huit plaques. Fermées, elles font une butte avec son dos ; quand
 * il se lève, chacune (`slab`) bascule en arrière autour de son bord, vers `much`. Voir `giant.rs`.
 */
type Plant = readonly [name: string, a: number, f: number, size: number];
interface Nest {
  seed: number;
  /** Le bord et le dedans : à côté, derrière, devant. */
  out: Vec3;
  hole: Vec3;
  /** Sa hauteur contre la bête : à côté, derrière, devant, où sa tête affleure. */
  high: Vec3;
  soil: readonly [string, string, string];
  top?: { tint: 0 | 1; hue: (p: Vec3) => string };
  lumps?: number;
  tufts?: number;
  blade?: number;
  snow?: number;
  plants: readonly Plant[];
  tint?: string;
}

const FLORA: Record<string, () => MeshData> = { ...GREEN_FLORA, ...HIGH_FLORA, ...SHORE_FLORA };
const CUTS = 8;
/** Ce que vaut un trio (à côté, derrière, devant) dans cette direction. */
const around = ([side, back, front]: Vec3, a: number): number => {
  const [s, c] = [Math.sin(a), Math.cos(a)];
  const long = c > 0 ? front : back;
  return (side * long) / Math.hypot(long * s, side * c);
};
const mixed = ([side, back, front]: Vec3, a: number): number => {
  const c = Math.cos(a);
  return lerp(side, c > 0 ? front : back, c * c);
};

const nest = ({ seed, out, hole, high, soil, top = { tint: 1, hue: () => '#ffffff' }, lumps = 0.12, tufts = 5, blade = 0.12, snow = 1, plants, tint = '#64ad4a' }: Nest) => (): Giant => {
  const b = new Giant(seed, 0.5);
  const roll = dice(seed);
  const luck = Array.from({ length: CUTS * 3 }, () => roll() - 0.5);
  /** Où passe la fente `k`, à cette part du dedans au bord. */
  const crack = (k: number, f: number): number => {
    const j = ((k % CUTS) + CUTS) % CUTS;
    return ((k + 0.5 + luck[j] * 0.34) / CUTS) * TAU + 0.07 * Math.sin(f * 11 + j * 2.1) + luck[j + CUTS] * 0.3 * (f - 0.5);
  };
  const place = (a: number, f: number): Vec3 => {
    const rim = 1 + 0.05 * Math.sin(a * 5 + seed) + 0.035 * Math.sin(a * 9 + seed * 2);
    const r = lerp(around(hole, a), around(out, a) * rim, f);
    const hill = mixed(high, a) * (1 - smoothstep(-0.25, 1, f)) * (1.12 + 0.1 * Math.sin(a * 3 + seed));
    const p: Vec3 = [Math.sin(a) * r, 0, Math.cos(a) * r];
    const bump = lumps * grain(p, 5.2, seed) * smoothstep(1, 0.72, f) * smoothstep(0, 0.15, f);
    return [p[0], hill + bump - 0.05 * smoothstep(0.86, 1, f), p[2]];
  };
  for (let k = 0; k < CUTS; k++) {
    const middle = (crack(k, 0.5) + crack(k + 1, 0.5)) / 2;
    const rim = place(middle, 0.93);
    b.joint('slab', [rim[0], 0, rim[2]], () => {
      const [n, m] = far() ? [3, 2] : [7, 6];
      const at = (i: number, j: number): Vec3 => place(lerp(crack(k, j / m), crack(k + 1, j / m), i / n), j / m);
      const up = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => at(i, j)));
      b.sheet(up, (p) => top.hue(p), { tint: top.tint, snow, vary: 0.035 }, false, [0, 1, 0]);
      // Dessous, la terre arrachée, plus étroite, avec ses racines.
      const heart = place(middle, 0.5);
      const low = up.map((row, j) => row.map((p): Vec3 => {
        const s = 0.86;
        return [heart[0] + (p[0] - heart[0]) * s, Math.min(p[1] - 0.1, p[1] * 0.55 - 0.1) - 0.05 * Math.sin((j / m) * Math.PI) - 0.03 * grain(p, 9, seed), heart[2] + (p[2] - heart[2]) * s];
      }));
      b.sheet(low, (p) => mix(soil[0], soil[1], 0.5 + 0.5 * grain(p, 11, seed)), { snow: 0, vary: 0.1 }, false, [0, -1, 0]);
      const edge: Array<readonly [number, number]> = [
        ...Array.from({ length: n }, (_, i) => [0, i] as const), ...Array.from({ length: m }, (_, j) => [j, n] as const),
        ...Array.from({ length: n }, (_, i) => [m, n - i] as const), ...Array.from({ length: m }, (_, j) => [m - j, 0] as const),
      ];
      edge.forEach(([j, i], q) => {
        const [l, h] = edge[(q + 1) % edge.length];
        const quad = [up[j][i], up[l][h], low[l][h], low[j][i]];
        const face = cross(sub(quad[1], quad[0]), sub(quad[2], quad[0]));
        const away = sub(up[j][i], heart);
        b.use(soil[q % 3], { vary: 0.12, snow: 0 }).face(face[0] * away[0] + face[2] * away[2] < 0 ? quad.reverse() : quad);
      });
      const spot = (a: number, f: number) => {
        const [p, q, r] = [place(a, f), place(a + 0.03, f), place(a, f + 0.03)];
        const across = cross(sub(r, p), sub(q, p));
        return { p, n: unit(across[1] < 0 ? [-across[0], -across[1], -across[2]] : across) };
      };
      const inside = (u: number, f: number): number => lerp(crack(k, f), crack(k + 1, f), u);
      for (let t = 0; t < (far() ? Math.ceil(tufts / 3) : tufts); t++) {
        const f = 0.12 + 0.72 * ((t * 0.618 + k * 0.37) % 1);
        tuft(b, spot(inside(0.12 + 0.76 * ((t * 0.7548 + k * 0.21) % 1), f), f), 4, blade * (0.8 + roll() * 0.5));
      }
      // De loin, on ne garde que les plus gros.
      for (const [name, a, f, size] of far() ? plants.slice(0, 3) : plants) {
        const turn = ((a % TAU) + TAU) % TAU;
        const [from, to] = [crack(k, f), crack(k + 1, f)];
        const here = [turn, turn + TAU].find((v) => v >= from && v < to);
        if (here === undefined) continue;
        rooted(b, spot(here, f), a * 7, () => b.graft(FLORA[name](), { tint, snow }), { size, up: 0.55, sink: 0.03 });
      }
      if (!far()) for (let t = 0; t < 2; t++) {
        const [i, j] = [1 + ((t * 3 + k) % (n - 1)), 1 + ((t * 2 + k) % (m - 2))];
        const p = low[j][i];
        const long = 0.16 + roll() * 0.14;
        const d = [roll() - 0.5, -1, roll() - 0.5];
        stem(b, [p, [p[0] + d[0] * long * 0.5, p[1] - long * 0.45, p[2] + d[2] * long * 0.5], [p[0] + d[0] * long * 1.6, p[1] - long * 0.9, p[2] + d[2] * long * 1.6]], (u) => 0.016 * (1 - u * 0.8), soil[2], { around: 5, steps: 2, finish: { snow: 0 } });
      }
    }, middle, luck[k + CUTS * 2] + 0.5);
  }
  return b;
};

export const NESTS: Record<string, () => Giant> = {
  meadow: nest({
    seed: 4111, out: [1.24, 1.42, 1.86], hole: [0.4, 0.72, 0.85], high: [0.62, 0.52, 0.22], soil: ['#99683e', '#69462b', '#543824'], tufts: 7,
    plants: [['bush0', 1.9, 0.56, 0.7], ['berries1', 4.4, 0.62, 0.62], ['flowers2', 0.95, 0.5, 0.75], ['flowers0', 2.6, 0.55, 0.7], ['clover', 5.2, 0.6, 0.7], ['flowers3', 3.6, 0.6, 0.7], ['grass1', 0.35, 0.72, 0.6]],
  }),
  forest: nest({
    seed: 4211, out: [1.2, 1.46, 1.9], hole: [0.36, 0.72, 0.85], high: [0.58, 0.5, 0.2], soil: ['#785132', '#553b26', '#402d1d'], tufts: 6, lumps: 0.15, tint: '#4f8a40',
    plants: [['fern', 1.2, 0.5, 1.0], ['fern', 2.7, 0.55, 1.1], ['fern', 4.9, 0.45, 1.0], ['bush1', 4.1, 0.62, 0.62], ['moss', 2.0, 0.6, 0.8], ['foxglove', 5.6, 0.5, 0.75], ['fern', 0.2, 0.75, 0.8], ['fern', 3.4, 0.62, 0.8]],
  }),
  marsh: nest({
    seed: 4311, out: [1.42, 1.4, 1.72], hole: [0.62, 0.66, 0.85], high: [0.42, 0.42, 0.2], soil: ['#685338', '#4a3b29', '#3b2e20'], tufts: 5, lumps: 0.09, tint: '#86a15e',
    plants: [['reeds', 1.5, 0.55, 0.75], ['cottongrass', 2.4, 0.6, 0.9], ['reeds', 4.4, 0.6, 0.7], ['iris', 0.8, 0.6, 0.8], ['marigold', 5.4, 0.5, 0.8], ['horsetail', 3.3, 0.6, 0.8], ['moss', 2.0, 0.42, 0.6]],
  }),
  mountain: nest({
    seed: 4411, out: [1.26, 1.44, 1.84], hole: [0.4, 0.7, 0.85], high: [0.62, 0.54, 0.22], soil: ['#827462', '#5e5347', '#aba292'], tufts: 1, blade: 0.09, lumps: 0.2, tint: '#8fa34a',
    plants: [['rock0', 1.7, 0.52, 0.85], ['rock1', 4.5, 0.46, 0.8], ['heather', 1.05, 0.5, 0.95], ['heather', 3.3, 0.55, 0.95]],
  }),
  volcano: nest({
    seed: 4511, out: [1.24, 1.5, 1.86], hole: [0.4, 0.66, 0.8], high: [0.46, 0.38, 0.2], soil: ['#513e38', '#3b2e30', '#6c514c'], tufts: 0, lumps: 0.22, snow: 0.3,
    plants: [['cinder0', 1.6, 0.5, 1.1], ['obsidian0', 2.5, 0.55, 0.9], ['cinder1', 4.3, 0.5, 1.1], ['ashlily', 0.9, 0.55, 0.8], ['emberfern', 5.3, 0.55, 0.8], ['cinder1', 0.25, 0.66, 0.9]],
  }),
  coast: nest({
    seed: 4611, out: [1.62, 1.34, 1.5], hole: [0.86, 0.62, 0.62], high: [0.42, 0.44, 0.34], soil: ['#c4a468', '#a98a55', '#8f744a'], tufts: 0, lumps: 0.08, tint: '#a8ad5a',
    plants: [['dunegrass0', 1.5, 0.45, 0.8], ['shells', 0.7, 0.62, 1.2], ['dunegrass1', 2.7, 0.5, 0.8], ['driftwood1', 5.4, 0.6, 0.8], ['shells', 3.6, 0.7, 1.2], ['seapink', 0.1, 0.6, 0.7]],
  }),
};
