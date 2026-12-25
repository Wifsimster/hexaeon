import { along, BONE, cream, knot, pole, ROPE, shield, spear, WHITE } from './buildings.ts';
import { far } from './folk.ts';
import { WOOD, WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import type { Vec3 } from './lib/engine/math.ts';
import { Builder, mix, type Glow, type MeshData } from './lib/engine/mesh.ts';

/**
 * Les mercenaires : la bannière que chacun porte dans le dos, une par époque, et le râtelier de leur camp. Leur fichier est à
 * part, `hire.bin`. Teinte 1 : la couleur de qui les paie. L'avant regarde vers +z.
 */

const GOLD = '#f4bd3c';

type Trim = { pole: string; tip: string; coin: string; mark: string; glow?: Glow };
const TRIMS: readonly Trim[] = [
  { pole: WOOD_DARK, tip: BONE, coin: '#fff0d8', mark: '#a5623a' },
  { pole: WOOD, tip: '#d08a3a', coin: '#e2a04c', mark: '#8c5420' },
  { pole: WOOD_DARK, tip: '#aeb6bf', coin: GOLD, mark: '#a86a12' },
  { pole: '#4a3a30', tip: '#e0a83c', coin: GOLD, mark: '#8c5a1c' },
  { pole: '#dfe7ec', tip: '#e4574a', coin: '#ffd23c', mark: '#e4574a', glow: 3 },
  { pole: '#eef2f7', tip: '#6ff2ff', coin: '#ffe27a', mark: '#12b7d8', glow: 2 },
];

/** Une pièce debout, vue de face : son cordon, son champ, sa marque. */
function coin(b: Builder, r: number, t: Trim, shell = false): void {
  const glow = t.glow ?? 0;
  const still = { vary: 0, snow: 0 } as const;
  if (shell) {
    // À l'âge de pierre, un cauri.
    b.size(0.8, 1.1, 0.42, () => {
      b.use(t.coin, still).ball(r, r, r, { detail: 2 });
      b.use(t.mark, still).move(0, 0, r * 0.93, () => b.box(r * 0.22, r * 1.3, r * 0.3, { middle: true, bevel: r * 0.08 }));
      if (!far()) for (let k = -2; k <= 2; k++) b.use(t.coin, still).move(0, k * r * 0.24, r * 1.08, () => b.box(r * 0.3, r * 0.09, r * 0.1, { middle: true, bevel: 0 }));
    });
    return;
  }
  b.pitch(Math.PI / 2, () => {
    b.use(mix(t.coin, '#fff6cf', 0.35), { ...still, glow }).lathe([[r * 0.8, 0.012], [r, 0.014], [r, -0.004], [0, -0.004]], 16);
    b.use(t.coin, { ...still, glow }).lathe([[r * 0.8, 0.012], [r * 0.78, 0.006], [0, 0.007]].reverse() as [number, number][], 16);
    b.use(t.mark, { ...still, glow: 0 }).move(0, 0.008, 0, () => b.turn(Math.PI / 4, () => b.box(r * 0.62, 0.008, r * 0.62, { bevel: 0, middle: true })));
    b.use(mix(t.coin, '#fff6cf', 0.5), { ...still, glow }).move(0, 0.013, 0, () => b.turn(Math.PI / 4, () => b.box(r * 0.26, 0.008, r * 0.26, { bevel: 0, middle: true })));
  });
}

/** Une toile qui pend d'une traverse, frappée d'une pièce sur ses deux faces. Le haut est en y = 0. */
function ensign(b: Builder, w: number, h: number, t: Trim, o: { r: number; shell?: boolean; team?: boolean; sway?: number }): void {
  const { sway = 0.05 } = o;
  const rows = far() ? 3 : 6;
  const wave = (v: number): number => Math.sin(v * 5.2) * 0.014 * v;
  const wide = (v: number): number => (w / 2) * (1 - 0.06 * Math.sin(v * Math.PI));
  const paint = (): void => void (o.team ? b.use(WHITE, { tint: 1, vary: 0, snow: 0.1, sway }) : cream(b, sway));
  for (let k = 0; k < rows; k++) {
    const [v0, v1] = [k / rows, (k + 1) / rows];
    const row = (v: number, x: number, z: number): Vec3 => [x * wide(v), -v * h, wave(v) + z];
    paint();
    b.face([row(v1, -1, 0.004), row(v1, 1, 0.004), row(v0, 1, 0.004), row(v0, -1, 0.004)]);
    b.face([row(v0, -1, -0.004), row(v0, 1, -0.004), row(v1, 1, -0.004), row(v1, -1, -0.004)], 0.92);
  }
  // Le bas fendu en deux langues.
  paint();
  const [y, z] = [-h, wave(1)];
  for (const s of [-1, 1]) {
    const tongue: Vec3[] = [[s * w * 0.04, y, z], [s * wide(1), y, z], [s * w * 0.3, y - h * 0.15, z + 0.004]];
    b.face(s > 0 ? [tongue[0], tongue[2], tongue[1]] : tongue);
    b.face(s > 0 ? tongue : [tongue[0], tongue[2], tongue[1]], 0.92);
  }
  for (const side of [0, Math.PI]) b.move(0, -h * 0.42, wave(0.42), () => b.turn(side, () => b.move(0, 0, 0.012, () => coin(b, o.r, t, o.shell))));
}

/** Le bout d'une hampe, selon l'époque. */
function tip(b: Builder, age: number, t: Trim): void {
  b.use(t.tip, { vary: 0.02, snow: 0, glow: age === 5 ? 2 : 0 });
  if (age === 0) b.lathe([[0.01, -0.01], [0.022, 0.012], [0, 0.085]], 6, { smooth: false });
  else if (age === 2) b.size(1, 1, 0.4, () => b.lathe([[0.012, 0], [0.034, 0.03], [0, 0.11]], 6, { smooth: false }));
  else if (age === 5) b.lathe([[0, -0.005], [0.022, 0.03], [0, 0.085]], 5, { smooth: false });
  else b.ball(0.026, 0.026, 0.026, { detail: 1 });
}

/** Ce que l'on porte dans le dos : la hampe part des reins, la toile flotte au-dessus de la tête. */
const flag = (age: number) => (): MeshData => {
  const b = new Builder(6200 + age);
  const t = TRIMS[age];
  const high = 0.98;
  const rod = { vary: 0.03, snow: 0.1 } as const;
  b.use(t.pole, rod).tube([[0, -0.14, 0], [0, high * 0.5, -0.004], [0, high, 0]], [0.014, 0.012, 0.01], 6);
  if (!far()) for (const y of [-0.02, 0.06]) knot(b, 0, y, 0.004, 0.019);
  // La traverse, un peu devant la hampe, et ses deux attaches.
  const top = high - 0.05;
  b.use(t.pole, rod).tube([[-0.135, top, 0.014], [0.135, top, 0.014]], 0.009, 5);
  b.use(t.tip, { vary: 0, snow: 0 });
  if (!far()) for (const s of [-1, 1]) b.move(s * 0.138, top, 0.014, () => b.ball(0.014, 0.014, 0.014, { detail: 0 }));
  b.move(0, high, 0, () => tip(b, age, t));
  b.move(0, top - 0.006, 0.014, () => ensign(b, 0.24, 0.36, t, { r: 0.085, shell: age === 0, team: true }));
  return b.build(0.15);
};

/** Le râtelier du camp : des lances, deux boucliers, une couverture roulée, un coffre, et l'enseigne qui dit qu'ils sont à louer. */
const rack = (): MeshData => {
  const b = new Builder(6300);
  const t = TRIMS[2];
  const [w, h] = [0.36, 0.44];
  for (const s of [-1, 1]) {
    pole(b, [s * w, -0.04, 0.09], [s * (w - 0.03), h + 0.05, -0.02], 0.02, WOOD, { around: 6 });
    pole(b, [s * w, -0.04, -0.13], [s * (w - 0.03), h + 0.05, 0.0], 0.02, WOOD_DARK, { around: 6 });
    knot(b, s * (w - 0.03), h, -0.01, 0.03);
  }
  pole(b, [-w - 0.05, h, 0.0], [w + 0.05, h, 0.0], 0.018, WOOD_PALE, { around: 6 });
  [-0.26, -0.13, 0.0, 0.14, 0.27].forEach((x, k) => {
    const [foot, head]: Vec3[] = [[x + (k % 2 ? 0.03 : -0.02), 0, 0.16], [x, h + 0.2 + (k % 3) * 0.03, -0.03]];
    spear(b, foot, along(foot, head, 1));
  });
  b.move(-0.18, 0.13, 0.17, () => b.pitch(-0.32, () => shield(b, 0.125, true)));
  b.move(0.15, 0.12, 0.18, () => b.pitch(-0.36, () => b.roll(0.5, () => shield(b, 0.115, true))));
  // Leur solde.
  b.move(0.5, 0, 0.1, () => b.turn(-0.4, () => {
    b.use(WOOD, { vary: 0.05, snow: 0.6 }).box(0.2, 0.11, 0.14, { bevel: 0.01 });
    b.use('#565a60', { snow: 0.3 });
    for (const s of [-1, 1]) b.move(s * 0.07, -0.001, 0, () => b.box(0.018, 0.116, 0.146, { bevel: 0 }));
    b.move(0, 0.1, -0.075, () => b.pitch(-1.1, () => { b.use(WOOD, { vary: 0.05, snow: 0.6 }).move(0, 0, 0.07, () => b.box(0.2, 0.03, 0.14, { bevel: 0.01 })); }));
    for (let k = 0; k < 9; k++) b.use(mix(GOLD, '#fff3c4', b.random() * 0.4), { vary: 0.03, snow: 0.2 }).move((b.random() - 0.5) * 0.13, 0.108 + b.random() * 0.012, (b.random() - 0.5) * 0.08, () => b.pitch((b.random() - 0.5) * 0.7, () => b.lathe([[0.028, 0], [0.028, 0.008], [0, 0.009]], 9)));
  }));
  // De quoi dormir, roulé et sanglé.
  for (const [x, z, yaw, c] of [[-0.55, 0.02, 0.3, '#b8584a'], [-0.53, 0.17, 0.1, '#5c7f8c']] as const) {
    b.move(x, 0.055, z, () => b.turn(yaw, () => b.roll(Math.PI / 2, () => {
      b.use(c, { vary: 0.03, snow: 0.6 }).move(0, -0.12, 0, () => b.lathe([[0, 0], [0.055, 0.002], [0.055, 0.238], [0, 0.24]], 9));
      for (const q of [-0.06, 0.06]) b.use(ROPE, { snow: 0.3 }).move(0, q, 0, () => b.lathe([[0.055, -0.007], [0.06, 0], [0.055, 0.007]], 9));
    })));
  }
  // L'enseigne, plus haute que tout le reste : on la voit de loin.
  b.move(0.0, 0, -0.16, () => {
    pole(b, [0, -0.05, 0], [0, 1.32, 0], 0.024, WOOD_DARK, { around: 7 });
    b.use(t.tip, { vary: 0, snow: 0.2 }).move(0, 1.32, 0, () => b.ball(0.036, 0.036, 0.036));
    pole(b, [-0.22, 1.22, 0.022], [0.22, 1.22, 0.022], 0.013, WOOD, { around: 5 });
    b.move(0, 1.21, 0.026, () => ensign(b, 0.38, 0.46, { ...t, coin: GOLD }, { r: 0.135, team: true, sway: 0.06 }));
  });
  return b.build(0.6);
};

export const HIRE: Record<string, () => MeshData> = {
  ...Object.fromEntries(TRIMS.map((_, age) => [`hire:flag@${age + 1}`, flag(age)])),
  'hire:rack': rack,
};
