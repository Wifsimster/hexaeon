import { WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { cross, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';
import { along, antlers, axe, basket, BONE, bones, cloth, cream, CREAM, drape, drystone, facing, firepit, FLINT, ground, hanging, heap, HEARTH_FIRE, HIDE, jar, knot, ladder, normal, over, pan, pegs, pennon, pole, ring, rock, ROPE, scaffold, seat, shield, size, spear, stretched, TAU, team, upright, WHITE, type Plan, type Spot, type Stage } from '../buildings.ts';

/**
 * Le village de la forêt : on bâtit autour des arbres, jamais à leur place. Rondins empilés et croisés aux coins, toits
 * raides de plaques d'écorce que la mousse gagne, perches croisées au faîte, plates-formes hors de portée des bêtes.
 * Mêmes règles que `buildings.ts` : trois états par la même fonction, façade vers +z, `tint: 1` pour le joueur.
 */

const LOG = ['#8d6540', '#7c5636', '#9f744a'] as const;
const CUT = '#e2b981';
const SKIN = { low: '#5a3d28', mid: '#76543a', high: '#8d6846' } as const;
const MOSS = ['#5b6d35', '#687b3a', '#788c42'] as const;
const LEAF = { low: '#4c9440', high: '#8cc552' } as const;
const HUMUS = '#8d6b44';
const HONEY = '#f0a93a';

const pick = <T>(b: Builder, list: readonly T[]): T => list[Math.floor(b.random() * list.length)];

// ------------------------------------------------------------- arbres

type Lobe = readonly [x: number, y: number, z: number, r: number, squash?: number];

/** Un tronc vivant : cannelé, évasé sur ses racines, la mousse au pied et d'un côté. `free` : l'angle (en tours) sans racine. */
function bole(b: Builder, path: readonly Vec3[], r: readonly number[], o: { around?: number; roots?: number; moss?: number; free?: number } = {}): void {
  const { around = 14, roots = 5, moss = 3, free = -1 } = o;
  const at = (k: number, i: number, f = 1): Vec3 => {
    const a = (i / around) * TAU + k * 0.09;
    const q = r[k] * (i % 2 ? 1.1 : 0.92) * f;
    return [path[k][0] + Math.sin(a) * q, path[k][1], path[k][2] + Math.cos(a) * q];
  };
  for (let k = 1; k < path.length; k++) {
    for (let i = 0; i < around; i++) {
      const tone = i % 2 ? SKIN.mid : mix(SKIN.low, SKIN.mid, 0.45);
      b.use(path[k][1] < 0.3 ? mix(tone, MOSS[0], 0.3 + 0.25 * Math.cos((i / around) * TAU + 1.2)) : tone, { vary: 0.05, snow: 0.3 }).face([at(k - 1, i), at(k - 1, i + 1), at(k, i + 1), at(k, i)]);
    }
  }
  // Des plaques de mousse, par trois ou quatre, serrées au pied et d'un seul côté.
  for (let q = 0; q < moss; q++) {
    const k = 2 + Math.floor(b.random() ** 1.5 * (path.length - 3));
    const [i, f] = [Math.floor(around * (0.6 + b.random() * 0.4)), b.random()];
    for (const [di, df, big] of [[0, 0, 0.42], [1, 0.16, 0.34], [-1, -0.14, 0.3], [0, -0.3, 0.26]]) {
      const [lo, hi] = [at(k - 1, i + di, 0.985), at(k, i + di, 0.985)];
      const [p, up, a] = [along(lo, hi, f + df), sub(hi, lo), ((i + di) / around) * TAU + k * 0.09];
      facing(b, p, [Math.cos(a), 0, -Math.sin(a)], [-up[0], -up[1], -up[2]], () => b.size(1, 1, 1.35, () => pad(b, r[k] * big, 0.014)));
    }
  }
  const [foot, w] = [path[0], r[1]];
  for (let k = 0; k < roots; k++) {
    const u = (k + 0.35 + b.random() * 0.3) / roots;
    const long = w * (1.62 + b.random() * 0.33);
    if (free >= 0 && Math.abs(((u - free + 1.5) % 1) - 0.5) < 0.12) continue;
    const p = (f: number, y: number): Vec3 => [foot[0] + Math.sin(u * TAU) * f, y, foot[2] + Math.cos(u * TAU) * f];
    b.use(mix(SKIN.mid, MOSS[0], k % 2 ? 0.1 : 0.4), { vary: 0.06, snow: 0.5 }).tube([p(w * 0.55, w * 0.85), p(w * 1.25, w * 0.2), p(long, -0.05)], [w * 0.42, w * 0.3, w * 0.12], 6);
  }
}
const bough = (b: Builder, from: Vec3, to: Vec3, r: number, lift = 0.06): void => {
  const m = along(from, to, 0.55);
  b.use(SKIN.mid, { vary: 0.05, snow: 0.8, sway: 0.01 }).tube([from, [m[0], m[1] - lift, m[2]], to], [r, r * 0.72, r * 0.35], 6);
};
/** Une ramure : un cœur sombre par boule, puis des feuilles, plus claires vers le ciel. Aucune ne passe `reach`, l'emprise. */
function foliage(b: Builder, lobes: readonly Lobe[], stage: Stage, count: number, reach: number, size = 0.145): void {
  const r = b.random;
  const [tone, sway] = [LEAF, 0.09];
  // Pendant le chantier, moins de feuilles, plus larges : la même ramure pour moitié moins de triangles.
  const [leaves, long] = stage === 2 ? [count, size] : [count * 0.42, size * 1.42];
  const [low, high] = [Math.min(...lobes.map(([, y, , q, s = 1]) => y - q * s)), Math.max(...lobes.map(([, y, , q, s = 1]) => y + q * s))];
  const area = lobes.reduce((s, l) => s + l[3] ** 2, 0);
  const mid = [0, 1, 2].map((k) => lobes.reduce((s, l) => s + l[k], 0) / lobes.length);
  for (const [x, y, z, q, s = 1] of lobes) b.use(mix(tone.low, '#1d3a22', 0.22), { sway, vary: 0.03, snow: 0.6 }).move(x, y, z, () => b.ball(q * 0.88, q * 0.88 * s, q * 0.88, { detail: q < 0.15 || stage < 2 ? 0 : 1, under: 0.62, flat: true, rough: 0.05 }));
  for (const [x, y, z, q, s = 1] of lobes) {
    for (let k = Math.round((leaves * q * q) / area); k > 0; k--) {
      const up = 1 - 1.6 * r();
      const a = r() * TAU;
      const flat = Math.sqrt(1 - up * up);
      const d: Vec3 = [Math.cos(a) * flat, up, Math.sin(a) * flat];
      const p: Vec3 = [x + d[0] * q * 0.92, y + d[1] * q * s * 0.92, z + d[2] * q * 0.92];
      if (lobes.some(([u, v, w, e, f = 1]) => (u !== x || v !== y || w !== z) && ((p[0] - u) / e) ** 2 + ((p[1] - v) / (e * f)) ** 2 + ((p[2] - w) / e) ** 2 < 0.6)) continue;
      const whole = unit([p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]]);
      const h = (p[1] - low) / (high - low);
      b.use(mix(tone.low, tone.high, h), { sway, vary: 0.1, snow: 0.95 });
      const dir = unit([d[0] + whole[0] * 0.7, d[1] + whole[1] * 0.7 + 0.18, d[2] + whole[2] * 0.7]);
      let l = long * (0.75 + r() * 0.5);
      while (l > 0.04 && Math.hypot(p[0] + dir[0] * l, p[2] + dir[2] * l) > reach) l *= 0.9;
      b.leaf(p, dir, l, 0.62 + 0.4 * h + (r() - 0.5) * 0.14, sway * (0.85 + 0.3 * h));
    }
  }
}
/** Les étages d'un sapin, de `y0` à `y1`, qui retombent. */
function pine(b: Builder, x: number, z: number, y0: number, y1: number, rad: number, tiers: number): void {
  const r = b.random;
  b.move(x, 0, z, () => {
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const y = lerp(y0, y1 - 0.22, f);
      const q = rad * (1 - f) ** 0.86 + 0.06;
      b.use('#2b5a3e', { sway: 0.02 + f * 0.06, vary: 0.03, snow: 0.5 }).move(0, y - 0.06, 0, () => b.lathe([[q * 0.72, 0], [q * 0.3, 0.15], [0, 0.28]], 8));
      const n = Math.round(8 + (1 - f) * 9);
      for (const row of [0, 1]) {
        for (let k = 0; k < n; k++) {
          const a = ((k + row * 0.5) / n) * TAU + t * 0.7 + (r() - 0.5) * 0.15;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const from = q * (row ? 0.12 : 0.34);
          const long = q * (row ? 0.62 : 0.72) * (0.85 + r() * 0.3);
          b.use(mix('#3f8358', '#6bb377', f * 0.6 + row * 0.35), { vary: 0.09, snow: 1 });
          b.blade([c * from, y + (row ? 0.12 : 0.03), s * from], [c, row ? -0.16 : -0.42, s], long, 0.2 * (0.45 + q), [c * 0.62, 0.78, s * 0.62], 0.72 + f * 0.2 + row * 0.1 + (r() - 0.5) * 0.1, 0.03 + f * 0.07, long * 0.22);
        }
      }
    }
  });
}

// ---------------------------------------------------------- sous-bois

function fern(b: Builder, x: number, z: number, s = 1, y = -0.012): void {
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4 + x * 9;
    b.use(k % 2 ? '#5f9440' : '#7fb04e', { vary: 0.08, sway: 0.05, snow: 0.8 }).blade([x, y, z], [Math.cos(a), 0.8 - (k % 3) * 0.2, Math.sin(a)], (0.12 + b.random() * 0.04) * s, 0.042 * s, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.95, 0.06, 0.035 * s);
  }
}
/** Un champignon : le chapeau rouge, ou celui que l'on mange. */
function cap(b: Builder, x: number, y: number, z: number, s = 1, red = true): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#f3e8d4', { snow: 0.2 }).lathe([[0.014, -0.01], [0.012, 0.045]], 5);
    b.use(red ? '#d8452f' : '#b9763f', { vary: 0.08, snow: 0.8 }).move(0, 0.036, 0, () => b.lathe([[0.012, 0], [0.042, 0.004], [0.034, 0.024], [0, 0.036]], 7));
    if (red) for (let k = 0; k < 3; k++) b.use(CREAM, { snow: 0 }).move(Math.cos(k * 2.1) * 0.02, 0.066, Math.sin(k * 2.1) * 0.02, () => b.ball(0.0065, 0.004, 0.0065, { detail: 0 }));
  }));
}
/** Une langue de bois : le champignon en tablette, sur l'écorce. */
const shelf = (b: Builder, x: number, y: number, z: number, r = 0.045): void =>
  void b.use(b.random() < 0.5 ? '#e6a54e' : '#f0d3a0', { vary: 0.07, snow: 0.9 }).move(x, y, z, () => b.lathe([[r * 0.4, -r * 0.35], [r, 0], [r * 0.85, r * 0.28], [0, r * 0.4]], 8));
/** Un coussin de mousse. */
const pad = (b: Builder, r: number, h = r * 0.42): void => void b.use(pick(b, MOSS), { vary: 0.07, snow: 1 }).lathe([[r, -0.004], [r * 0.8, h * 0.65], [0, h]], 6, { rough: 0.14 });
/** Le sol du sous-bois : humus, feuilles mortes, fougères et champignons au bord. */
function clearing(b: Builder, reach: (a: number) => number, ferns: readonly number[], caps: readonly number[] = []): void {
  ground(b, reach, 0, HUMUS);
  const at = (u: number, f: number): readonly [number, number] => [Math.sin(u * TAU) * reach(u * TAU) * f, Math.cos(u * TAU) * reach(u * TAU) * f];
  for (let k = 0; k < 16; k++) {
    const [x, z] = at(k * 0.381, 0.55 + 0.4 * b.random());
    const a = b.random() * TAU;
    b.use(pick(b, ['#b5803c', '#c9973f', '#a4602f', '#93ad4f']), { vary: 0.08, snow: 0.5 }).blade([x, 0.029, z], [Math.cos(a), 0.16, Math.sin(a)], 0.045, 0.026, [0, 1, 0]);
  }
  for (const u of ferns) { const [x, z] = at(u, 1 - 0.1 / reach(u * TAU)); fern(b, x, z, 0.75 + b.random() * 0.25); }
  for (const u of caps) { const [x, z] = at(u, 0.88); cap(b, x, 0.008, z, 1.1); cap(b, x + 0.04, 0.006, z - 0.03, 0.7); }
}

// ---------------------------------------------------- bois et écorce

/** Des plaques d'écorce, rang sur rang, et la mousse qui les gagne (`moss` 0 à 1). `drift` déplace ses taches. */
function bark(b: Builder, roof: Spot, o: { rows: number; width?: number; thick?: number; moss?: number; drift?: number; from?: number; to?: number; u0?: number; u1?: number; low?: string; high?: string }): void {
  const { rows, width = 0.115, thick = 0.032, moss = 0.4, drift = 0, from = 0, to = 1, u0 = 0, u1 = 1, low = SKIN.low, high = SKIN.high } = o;
  const r = b.random;
  const step = (to - from) / rows;
  const cols = 4;
  // La mousse vient par taches : une grande près de la rive, d'autres au hasard.
  const spots = [0, 1, 2, 3].map((k) => [((drift * 0.37 + k * 0.29) % 1), k ? 0.1 + 0.75 * ((drift * 0.61 + k * 0.43) % 1) : 0.12, 0.17 + 0.09 * ((k * 0.7 + drift) % 1)] as const);
  const lush = (u: number, v: number): boolean => spots.some(([x, y, q]) => Math.hypot(u - x, (v - y) * 0.75) < q * (moss / 0.4) + (r() - 0.5) * 0.07);
  for (let i = 0; i < cols; i++) for (let k = 0; k < 3; k++) {
    const [a, c] = [u0 + (i / cols) * (u1 - u0), u0 + ((i + 1) / cols) * (u1 - u0)];
    const [d, e] = [from + (k / 3) * (to - from), from + ((k + 1) / 3) * (to - from)];
    const quad = [roof(a, d), roof(c, d), roof(c, e), roof(a, e)];
    b.use('#3b2818', { vary: 0, snow: 0 }).face(quad);
    b.face(quad.map(([x, y, z]): Vec3 => [x, y - 0.012, z]).reverse(), 0.8);
  }
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    const top = Math.min(to + 0.02, v + step * 1.45);
    let far = 0;
    for (let i = 0; i < 12; i++) far += size(sub(roof(u0 + ((i + 1) / 12) * (u1 - u0), v + step * 0.3), roof(u0 + (i / 12) * (u1 - u0), v + step * 0.3)));
    const n = Math.max(1, Math.round(far / width));
    // Un rang sur deux décalé, les joints irréguliers.
    const odd = k % 2 === 1;
    const joint = Array.from({ length: n + (odd ? 2 : 1) }, (_, i) => { const f = (i - (odd ? 0.5 : 0)) / n; return u0 + (u1 - u0) * (f <= 0.001 ? 0 : f >= 0.999 ? 1 : f + ((r() - 0.5) * 0.35) / n); });
    for (let i = 0; i < joint.length - 1; i++) {
      const half = (joint[i + 1] - joint[i]) / 2;
      const u = joint[i] + half;
      const [foot, head] = [roof(u, v), roof(u, top)];
      const side = sub(roof(u + half, v + step * 0.2), roof(u - half, v + step * 0.2));
      const w = size(side) * 0.53;
      const h = size(sub(roof(u + half, top), roof(u - half, top))) * 0.55;
      const l = size(sub(head, foot)) + (r() - 0.35) * 0.04;
      const green = moss > 0 && lush((u - u0) / (u1 - u0), v);
      const tone = green ? pick(b, MOSS) : mix(low, high, r());
      const t = thick * (0.8 + r() * 0.5) + (green ? 0.012 : 0);
      const [j, q] = [(r() - 0.5) * 0.04, (r() - 0.5) * 0.04];
      facing(b, head, side, sub(foot, head), () => {
        // Une plaque bombée, un bord un peu relevé.
        const [hl, hm, hr]: Vec3[] = [[-h, t * 0.3, 0], [0, t * 0.7, 0], [h, t * 0.3, 0]];
        const [fl, fm, fr]: Vec3[] = [[-w, t * 1.05, l + j], [w * (r() - 0.5) * 0.5, t * (green ? 1.9 : 1.55), l + (j + q) * 0.5 + 0.008], [w, t * 1.05, l + q]];
        const [gl, gr]: Vec3[] = [[-w, 0, l + j - 0.008], [w, 0, l + q - 0.008]];
        b.use(tone, { vary: 0.05, snow: 1 }).face([hl, fl, fm, hm], 0.94).face([hm, fm, fr, hr], 1.04);
        b.use(green ? mix(tone, '#3c5a22', 0.35) : mix(tone, '#2e1c10', 0.35), { vary: 0.05, snow: 0.3 }).face([fl, gl, gr, fr, fm]).face([hl, [-h, -0.01, 0], gl, fl]).face([hr, fr, gr, [h, -0.01, 0]]);
        if (green && r() < 0.25) b.move(w * (r() - 0.5), t * 1.1, l * (0.55 + r() * 0.35), () => pad(b, 0.034 + r() * 0.022, 0.012));
      });
    }
  }
}
/** Un rondin couché, ses deux bouts frais. */
function log(b: Builder, from: Vec3, to: Vec3, r: number, color: string = pick(b, LOG), around = 6): void {
  b.use(color, { vary: 0.09, snow: 0.5 }).tube([from, to], [r * 1.04, r * 0.97], around);
  for (const [end, start] of [[to, from], [from, to]]) {
    b.use(CUT, { vary: 0.05, snow: 0.3 });
    upright(b, end, along(start, end, 2), () => b.face(Array.from({ length: around }, (_, k): Vec3 => [Math.sin((k / around) * TAU) * r * 0.94, 0.001, Math.cos((k / around) * TAU) * r * 0.94])));
  }
}

/** Des rondins couchés en tas, bouts clairs vers l'avant. */
function stack(b: Builder, x: number, z: number, yaw: number, n: number, s = 1): void {
  const base = Math.ceil(n * 0.6);
  b.move(x, 0.012, z, () => b.turn(yaw, () => {
    for (let k = 0; k < n; k++) {
      const [row, i] = k < base ? [0, k] : [1, k - base + 0.5];
      const [px, j] = [(i - base / 2 + 0.5) * 0.075 * s, (b.random() - 0.5) * 0.03];
      log(b, [px, (0.037 + row * 0.064) * s, -0.115 * s + j], [px, (0.037 + row * 0.064) * s, 0.115 * s + j], 0.037 * s, pick(b, [SKIN.mid, SKIN.high, LOG[0]]), 7);
    }
  }));
}

/** Une maison de rondins, faîtage le long de x, centrée. `y` : le bas des murs ; `eave`, `top` : la rive et le faîte. */
interface Lodge { w: number; d: number; y?: number; rows: number; r?: number; hx: number; hz: number; eave: number; top: number; moss?: number; drift?: number; courses?: number }
const slopes = ({ hx, hz, eave, top }: Lodge): { front: Spot; back: Spot } => ({
  front: pan([-hx, eave, hz], [hx, eave, hz], [hx, top, 0], [-hx, top, 0], 0.012),
  back: pan([hx, eave, -hz], [-hx, eave, -hz], [-hx, top, 0], [hx, top, 0], 0.012),
});
function lodge(b: Builder, o: Lodge, stage: Stage): { front: Spot; back: Spot } {
  const { w, d, y = 0, rows, r = 0.036, hx, hz, eave, top, moss = 0.4, drift = 0, courses = 4 } = o;
  const { front, back } = slopes(o);
  const n = stage === 2 ? rows : Math.ceil(rows * 0.6);
  const lay = r * 1.86;
  b.use('#2f2017', { vary: 0, snow: 0 }).move(0, y, 0, () => b.box(w - 0.01, n * lay, d - 0.01, { bevel: 0 }));
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
    const j = (): number => 0.045 + b.random() * 0.03;
    log(b, [-w / 2 - j(), y + r + k * lay, (s * d) / 2], [w / 2 + j(), y + r + k * lay, (s * d) / 2], r);
    log(b, [(s * w) / 2, y + r * 1.9 + k * lay, -d / 2 - j()], [(s * w) / 2, y + r * 1.9 + k * lay, d / 2 + j()], r);
  }
  if (stage === 1) {
    for (const s of [-1, 1]) pole(b, [(s * w) / 2, y, 0], [(s * w) / 2, top, 0], r * 0.8, WOOD_DARK);
    log(b, [-hx, top, 0], [hx, top, 0], r * 0.8);
    for (let k = 0; k < 7; k++) for (const p of [front, back]) pole(b, p((k + 0.5) / 7, 0), p((k + 0.5) / 7, 1), 0.015, k % 2 ? WOOD : WOOD_PALE, { around: 5, tip: 'none' });
    bark(b, back, { rows: 2, from: 0, to: 0.55, u0: 0, u1: 0.6, moss: 0 });
    bark(b, front, { rows: 1, from: 0, to: 0.3, u0: 0.62, u1: 1, moss: 0 });
    return { front, back };
  }
  // Les pignons : des rondins de plus en plus courts.
  const wall = y + n * lay;
  const half = (h: number): number => hz * (1 - (h - eave) / (top - eave)) - 0.02;
  for (const s of [-1, 1]) for (let h = wall + r * 1.9; half(h) > 0.05; h += lay) log(b, [(s * w) / 2, h, -Math.min(d / 2, half(h))], [(s * w) / 2, h, Math.min(d / 2, half(h))], r);
  bark(b, front, { rows: courses, moss, drift });
  bark(b, back, { rows: courses, moss, drift: drift + 2 });
  log(b, [-hx - 0.05, top + 0.035, 0], [hx + 0.05, top + 0.035, 0], 0.034, SKIN.mid);
  // Deux perches croisées et liées, à chaque bout du faîte.
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) pole(b, [s * (hx + 0.012 + q * 0.012), eave - 0.015, q * (hz + 0.02)], along([s * (hx + 0.012 + q * 0.012), eave - 0.015, q * (hz + 0.02)], [s * (hx + 0.012 + q * 0.012), top + 0.05, 0], 1.28), 0.02, LOG[q > 0 ? 2 : 0], { around: 6, bend: 0.2 });
    b.use(ROPE, { vary: 0.05, snow: 0.3 }).move(s * (hx + 0.012), top + 0.05, 0, () => b.ball(0.04, 0.045, 0.036, { detail: 0 }));
  }
  return { front, back };
}
/** Une longue toile à cheval sur le faîte ; `x` et `w` en parts de la longueur. */
function strap(b: Builder, { front, back }: { front: Spot; back: Spot }, x: number, w: number, low = 0.12, lift = 0.085): void {
  const tops: Vec3[][] = [];
  for (const s of [0, 1]) {
    const lay: Spot = (u, v) => over(s ? back : front, (s ? 1 - x : x) + (u - 0.5) * w, low + v * (0.985 - low), lift + Math.sin(v * Math.PI) * 0.012);
    cloth(b, lay, 2, 5, (_, j) => (j === 1 ? cream(b, 0) : team(b, 0)));
    for (const q of [0, 0.5]) { const m = lay(q + 0.25, 0); const n = lay(q + 0.25, 0.1); team(b, 0); b.face([lay(q, 0), along(m, n, -0.55), lay(q + 0.5, 0)]); }
    tops.push([lay(0, 1), lay(1, 1)]);
  }
  const [a, c] = [front(x - w / 2, 1), front(x + w / 2, 1)].map((p): Vec3 => [p[0], p[1] + lift + 0.035, p[2]]);
  team(b, 0);
  b.face([tops[0][0], tops[0][1], c, a]).face([tops[1][0], tops[1][1], a, c]);
}
/** Une étoffe nouée autour d'un tronc, en pointes. */
function sash(b: Builder, x: number, z: number, y: number, r: number, h: number, n = 8): void {
  const p = (u: number, v: number): Vec3 => [x + Math.sin(u * TAU) * r, v, z + Math.cos(u * TAU) * r];
  for (let k = 0; k < n; k++) {
    const [u, w] = [k / n, (k + 1) / n];
    if (k % 2) cream(b, 0); else team(b, 0);
    b.face([p(u, y), p(w, y), p(w, y + h), p(u, y + h)]).face([p(u, y), p((u + w) / 2, y - h * 0.55), p(w, y)]);
  }
  b.use(ROPE, { snow: 0.3 }).tube(Array.from({ length: n + 1 }, (_, k) => p(k / n, y + h)), 0.012, 4);
}
/** Un tronc entaillé en marches. */
function notched(b: Builder, foot: Vec3, head: Vec3, r = 0.036): void {
  pole(b, foot, head, r, LOG[2], { around: 7, bend: 0.1 });
  const n = Math.round(size(sub(head, foot)) / 0.085);
  const out = unit(cross(unit(cross([0, 1, 0], sub(head, foot))), sub(head, foot)));
  for (let k = 1; k < n; k++) {
    const p = along(foot, head, k / n);
    b.use(CUT, { vary: 0.06, snow: 0.6 }).move(p[0] - out[0] * r * 0.55, p[1] - out[1] * r * 0.55, p[2] - out[2] * r * 0.55, () => b.box(r * 2.3, 0.022, r * 1.9, { bevel: 0, middle: true }));
  }
}
/** Des copeaux clairs autour d'un point. */
function chips(b: Builder, x: number, z: number, n: number, wide: number): void {
  for (let k = 0; k < n; k++) {
    const f = wide * Math.sqrt((k + 0.5) / n);
    b.use(k % 3 ? '#e9c48d' : '#f3d9ab', { vary: 0.08, snow: 0.4 }).move(x + Math.sin(k * 2.4) * f, 0.032, z + Math.cos(k * 2.4) * f, () => b.turn(k * 1.7, () => b.box(0.034, 0.009, 0.018, { bevel: 0, taper: 0.5 })));
  }
}
/** L'entrée dans un tronc creux : le noir en ogive, un bourrelet d'écorce, un seuil. L'écorce est en z = 0. */
function hollow(b: Builder, w: number, h: number, draw?: () => void): void {
  const arch: ReadonlyArray<readonly [number, number]> = [[-0.52, 0], [-0.55, 0.35], [-0.42, 0.72], [0, 1], [0.42, 0.72], [0.55, 0.35], [0.52, 0]];
  b.use('#2b1a12', { snow: 0, vary: 0 }).slab(arch.map(([x, y]) => [x * w, y * h] as const).reverse(), 0.06);
  b.use(SKIN.high, { vary: 0.03, snow: 0.4 }).tube(arch.map(([x, y]): Vec3 => [x * w * 1.12, y * h * 1.05 - 0.02, 0.02]), [0.046, 0.04, 0.036, 0.042, 0.036, 0.04, 0.046], 7);
  b.use('#b3aca0', { vary: 0.05, snow: 0.6 }).move(0, -0.06, 0.08, () => b.box(w + 0.08, 0.09, 0.14, { bevel: 0.022 }));
  draw?.();
}

// ------------------------------------------------------------- foyer

/** La chouette du village, taillée dans une souche. */
function owl(b: Builder): void {
  b.use(LOG[1], { vary: 0.03, snow: 0.4 }).lathe([[0.112, -0.25], [0.105, 0.02], [0.098, 0.2], [0.106, 0.34]], 10);
  // Le plastron, plume à plume.
  for (let k = 0; k < 3; k++) for (let i = 0; i < 4 - (k % 2); i++) b.use(k % 2 ? CREAM : '#e2c08a', { vary: 0.04, snow: 0.2 }).turn((i - (3 - (k % 2)) / 2) * 0.42, () => b.move(0, 0.1 + k * 0.07, 0.103, () => b.slab([[-0.02, 0.04], [-0.017, 0], [0, -0.022], [0.017, 0], [0.02, 0.04]], 0.012)));
  b.use(LOG[0], { vary: 0.03, snow: 0.5 }).lathe([[0.104, 0.33], [0.13, 0.4], [0.128, 0.48], [0.094, 0.56], [0, 0.585]], 10);
  for (const q of [-1, 1]) {
    b.use(CREAM, { vary: 0, snow: 0 }).move(q * 0.052, 0.455, 0.105, () => b.turn(q * 0.35, () => b.pitch(Math.PI / 2, () => b.lathe([[0.05, 0], [0.046, 0.016], [0, 0.018]], 10))));
    b.use('#2a1c16', { snow: 0 }).move(q * 0.056, 0.455, 0.122, () => b.ball(0.024, 0.026, 0.012));
    b.use(LOG[2], { vary: 0.03 }).move(q * 0.075, 0.55, 0.02, () => b.roll(-q * 0.35, () => b.lathe([[0.034, 0], [0, 0.1]], 6)));
    // L'aile, à la couleur du joueur.
    for (let k = 0; k < 3; k++) b.use(k === 1 ? CREAM : WHITE, { tint: k === 1 ? 0 : 1, vary: 0.02, snow: 0.3 }).turn(q * (1.05 + k * 0.34), () => b.move(0, 0.23, 0.115, () => b.slab([[-0.028, 0.1], [-0.028, -0.06 - k * 0.012], [0, -0.1 - k * 0.012], [0.028, -0.06 - k * 0.012], [0.028, 0.1]], 0.014)));
  }
  b.use('#eeb03c', { snow: 0.2 }).move(0, 0.425, 0.12, () => b.pitch(0.9, () => b.lathe([[0.02, 0], [0, 0.06]], 5)));
  b.move(0.0, 0.578, -0.01, () => pad(b, 0.06, 0.022));
}
const hearth = (stage: Stage): MeshData => {
  const b = new Builder(3001);
  const [tx, tz] = [-0.03, -0.05];
  clearing(b, (a) => 0.71 + 0.02 * Math.sin(a * 3 + 1), [0.13, 0.3, 0.47, 0.66, 0.9], [0.27, 0.72]);
  // Le chêne était là avant tout le monde : le même du premier piquet au faîte.
  const fork: Vec3 = [tx, 1.24, tz - 0.05];
  bole(b, [[tx, -0.14, tz], [tx, 0.03, tz], [tx, 0.24, tz], [tx + 0.01, 0.52, tz - 0.01], [tx, 0.85, tz - 0.03], [tx, 1.12, tz - 0.05], fork], [0.33, 0.265, 0.215, 0.18, 0.165, 0.165, 0.12], { free: 0, roots: 6, moss: 2 });
  const lobes: readonly Lobe[] = [[0.0, 1.95, -0.14, 0.32, 0.8], [-0.37, 1.74, -0.1, 0.25, 0.8], [0.36, 1.77, -0.1, 0.25, 0.8], [-0.06, 1.73, -0.38, 0.24, 0.8], [0.12, 1.73, 0.18, 0.2, 0.8]];
  for (const [x, y, z] of lobes) bough(b, [fork[0], fork[1] - 0.06, fork[2]], [x, y - 0.06, z], 0.075);
  foliage(b, lobes, stage, stage === 2 ? 480 : 400, 0.71);
  const o: Lodge = { w: 0.96, d: 0.42, rows: 5, hx: 0.53, hz: 0.285, eave: 0.31, top: 0.98, moss: 0.3, drift: 0.2 };
  const face = (draw: () => void): void => void b.move(tx, 0, tz + 0.225, draw);
  const hall = (draw: () => void): void => void b.move(0, 0, -0.18, draw);
  if (stage === 0) {
    hall(() => { for (const s of [-1, 1]) log(b, [s * 0.46, 0.05, -0.25], [s * 0.46, 0.05, 0.25], 0.036); for (const q of [-1, 1]) log(b, [-0.53, 0.05, q * 0.21], [0.53, 0.05, q * 0.21], 0.036); });
    face(() => hollow(b, 0.2, 0.4));
    pegs(b, (u) => { const [x, z] = ring(0, -0.16, 0.62, 0.42)(u); return [Math.max(-0.54, Math.min(0.54, x * 1.1)), z]; }, 9, 0.16);
    stack(b, 0.39, 0.35, 0.5, 8, 1.15);
    heap(b, -0.42, 0.36, 0.12, 8, 0.045, ['#b3aca0', '#a19a8e']);
    return b.build();
  }
  if (stage === 1) {
    hall(() => lodge(b, o, 1));
    face(() => hollow(b, 0.2, 0.4));
    scaffold(b, 0.4, 0.2, 0.15, 0.34, 0.36);
    ladder(b, [-0.34, 0, 0.42], [-0.32, 0.62, 0.04]);
    stack(b, 0.18, 0.5, 0.2, 3);
    b.move(-0.52, 0, 0.3, () => b.use(LOG[1]).lathe([[0.112, -0.25], [0.105, 0.02], [0.1, 0.34], [0, 0.345]], 10));
    pennon(b, [0.0, 1.75, -0.12], 0.6, 0.012, 0.22);
    return b.build();
  }
  hall(() => {
    const roof = lodge(b, o, 2);
    for (const x of [0.13, 0.87]) strap(b, roof, x, 0.15);
  });
  // Le creux du chêne, sous des bois de géant.
  face(() => {
    hollow(b, 0.2, 0.4, () => drape(b, 0.2, 0.36, () => team(b)));
    b.move(0, 0.56, -0.02, () => antlers(b, 1.55));
  });
  sash(b, tx, tz - 0.04, 1.08, 0.192, 0.1, 10);
  for (const [a, y] of [[-0.9, 0.55], [-0.75, 0.63], [0.95, 0.48], [0.8, 0.72]]) shelf(b, tx + Math.sin(a) * 0.19, y, tz + Math.cos(a) * 0.18, 0.05);
  pennon(b, [0.0, 1.8, -0.12], 0.62, 0.015, 0.36);
  b.move(-0.43, 0, 0.31, () => b.turn(0.3, () => owl(b)));
  firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.135);
  seat(b, 0.62, 0.2, -0.9, 0.17, 0.036);
  seat(b, 0.24, 0.585, 0.35, 0.19, 0.036);
  jar(b, 0.4, 0.12, 0.95);
  basket(b, -0.22, 0.42, 0.8, '#b9763f');
  basket(b, 0.26, 0.17, 0.7, '#d8344a');
  return b.build();
};

// ------------------------------------------------------------- dépôt

/** Un jambon, un poisson ou une tresse d'oignons, pendu en y = 0. */
function hung(b: Builder, kind: number, s = 1): void {
  b.size(s, s, s, () => {
    b.use(ROPE, { snow: 0.2 }).tube([[0, 0, 0], [0, -0.05, 0]], 0.006, 3);
    if (kind === 0) {
      b.use('#a8503a', { vary: 0.05, snow: 0.2 }).move(0, -0.115, 0, () => b.lathe([[0, -0.055], [0.036, -0.035], [0.042, 0], [0.018, 0.045], [0.012, 0.07]], 8));
      b.use(BONE, { snow: 0.2 }).move(0, -0.045, 0, () => b.ball(0.016, 0.014, 0.012, { detail: 0 }));
    } else if (kind === 1) {
      b.use('#a9c6d3', { vary: 0.05, snow: 0.1 }).move(0, -0.105, 0, () => b.ball(0.02, 0.055, 0.03));
      b.move(0, -0.17, 0, () => b.slab([[-0.004, 0.02], [0.004, 0.02], [0.026, -0.018], [-0.026, -0.018]], 0.01));
    } else for (let k = 0; k < 5; k++) b.use(k % 2 ? '#f0ddb5' : '#d99a4a', { vary: 0.06, snow: 0.2 }).move((k % 2 ? 1 : -1) * 0.014, -0.06 - k * 0.025, 0.004 * k, () => b.ball(0.022, 0.02, 0.022, { detail: 0 }));
  });
}
const store = (stage: Stage): MeshData => {
  const b = new Builder(3011);
  const deck = 0.5;
  const legs: ReadonlyArray<readonly [number, number]> = [[-0.35, -0.29], [0.35, -0.3], [-0.35, 0.19], [0.35, 0.18]];
  clearing(b, (a) => 0.595 + 0.02 * Math.sin(a * 2 + 0.8), [0.21, 0.36, 0.63, 0.8], [0.43]);
  for (const [x, z] of legs) for (let k = 0; k < 3; k++) rock(b, x + Math.sin(k * 2.1) * 0.05, 0.015, z + Math.cos(k * 2.1) * 0.05, 0.04);
  const o: Lodge = { w: 0.62, d: 0.34, y: deck + 0.035, rows: 4, hx: 0.4, hz: 0.27, eave: 0.77, top: 1.2, moss: 0.3, drift: 2.2 };
  const cache = (draw: () => void): void => void b.move(0, 0, -0.15, draw);
  if (stage === 0) {
    pegs(b, (u) => { const [x, z] = ring(0, -0.05, 0.52, 0.4)(u); return [Math.max(-0.43, Math.min(0.43, x * 1.1)), z]; }, 8, 0.14);
    for (const [x, z] of legs) pole(b, [x, -0.25, z], [x, 0.1 + b.random() * 0.08, z], 0.034, SKIN.mid);
    for (let k = 0; k < 5; k++) log(b, [-0.24, 0.05 + (k > 2 ? 0.06 : 0), -0.2 + (k % 3) * 0.075 + (k > 2 ? 0.037 : 0)], [0.22, 0.05 + (k > 2 ? 0.06 : 0), -0.21 + (k % 3) * 0.075 + (k > 2 ? 0.037 : 0)], 0.036);
    stack(b, -0.14, 0.36, 0.3, 8);
    heap(b, 0.32, 0.36, 0.12, 8, 0.045, ['#b3aca0', '#a19a8e']);
    b.move(0.02, 0.02, 0.22, () => b.turn(0.9, () => b.pitch(1.45, () => axe(b, 0.34, 0.95))));
    return b.build();
  }
  // Quatre poteaux coiffés d'une pierre plate : rien n'y grimpe.
  for (const [x, z] of legs) {
    pole(b, [x * 1.05, -0.28, z * 1.05], [x, deck - 0.03, z], 0.036, SKIN.mid, { around: 7, tip: 'none' });
    b.use('#b7b0a4', { vary: 0.06, snow: 0.7 }).move(x, deck - 0.1, z, () => b.lathe([[0.034, 0], [0.092, 0.014], [0.086, 0.034], [0.03, 0.044]], 8, { smooth: false, rough: 0.06 }));
  }
  for (const [i, j] of [[0, 1], [2, 3]]) log(b, [legs[i][0] - 0.07, deck - 0.03, legs[i][1]], [legs[j][0] + 0.07, deck - 0.03, legs[j][1]], 0.032);
  const floor = stage === 2 ? 14 : 7;
  for (let k = 0; k < floor; k++) log(b, [-0.4 + k * 0.0615, deck + 0.02, -0.36 + b.random() * 0.02], [-0.4 + k * 0.0615, deck + 0.02, 0.27 + b.random() * 0.025], 0.031, k % 2 ? LOG[2] : '#b08558');
  notched(b, [0.03, -0.04, 0.545], [0.03, deck + 0.1, 0.25]);
  if (stage === 1) {
    cache(() => lodge(b, { ...o, rows: 3 }, 1));
    scaffold(b, 0.29, 0.31, 0.05, 0.28, 0.36);
    stack(b, -0.23, 0.38, 0.3, 6);
    cloth(b, pan([0.36, 1.12, -0.15], [0.37, 1.12, 0.01], [0.37, 1.22, 0.01], [0.36, 1.22, -0.15]), 2, 1, () => team(b, 0.04));
    return b.build();
  }
  cache(() => {
    strap(b, lodge(b, o, 2), 0.5, 0.26);
    b.move(-0.05, deck + 0.04, 0.212, () => {
      b.use('#2b1a12', { snow: 0, vary: 0 }).slab([[-0.085, 0], [0.085, 0], [0.085, 0.2], [-0.085, 0.2]], 0.02);
      for (const s of [-1, 1]) pole(b, [s * 0.095, 0, 0.012], [s * 0.095, 0.24, 0.012], 0.016, SKIN.high, { around: 5 });
      log(b, [-0.14, 0.215, 0.018], [0.14, 0.215, 0.018], 0.018);
    });
  });
  // Les vivres sur le seuil et pendus à la rive, l'auvent rayé de l'autre côté.
  for (const s of [-1, 1]) pole(b, [s * 0.38, deck, 0.24], [s * 0.38, 0.79, 0.24], 0.016, WOOD_DARK, { around: 5 });
  log(b, [-0.43, 0.765, 0.24], [0.43, 0.765, 0.24], 0.015);
  for (let k = 0; k < 5; k++) b.move(-0.32 + k * 0.066, 0.755, 0.245, () => b.turn(k, () => hung(b, [0, 2, 1, 0, 2][k], 0.92)));
  cloth(b, pan([0.0, 0.77, 0.33], [0.43, 0.77, 0.32], [0.43, 1.02, 0.085], [0.02, 1.02, 0.085], 0.01), 6, 2, (i) => (i % 2 ? cream(b) : team(b)));
  basket(b, -0.32, 0.17, 0.85, '#d8344a', deck + 0.05);
  basket(b, -0.19, 0.2, 0.7, '#b9763f', deck + 0.05);
  jar(b, 0.27, 0.19, 0.8, '#b5602f', deck + 0.05);
  b.move(-0.4, 1.04, -0.15, () => b.turn(-Math.PI / 2, () => b.move(0, 0, 0.075, () => hanging(b, 0.13, 0.22))));
  // Dessous, au sec : les bûches, les jarres ; devant, les pierres.
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - (r % 2); k++) log(b, [-0.29 + (k + (r % 2) * 0.5) * 0.086, 0.065 + r * 0.076, -0.22 + b.random() * 0.03], [-0.29 + (k + (r % 2) * 0.5) * 0.086, 0.065 + r * 0.076, 0.19 + b.random() * 0.05], 0.042, pick(b, [SKIN.mid, SKIN.high, LOG[0]]), 7);
  jar(b, 0.2, 0.06, 1.15, '#c8703f');
  jar(b, 0.12, -0.12, 1, '#b5602f');
  b.use('#dcc39a', { vary: 0.05, snow: 0.3 }).move(0.27, 0.02, -0.12, () => b.lathe([[0.08, 0], [0.1, 0.06], [0.08, 0.16], [0.03, 0.2], [0.05, 0.235], [0, 0.225]], 9));
  heap(b, 0.315, 0.35, 0.12, 13, 0.05, ['#b7b1a6', '#a09a8f', '#c4beb2']);
  basket(b, -0.16, 0.43, 0.95, '#e8c98a');
  basket(b, -0.36, 0.34, 0.9, '#7f5ab0');
  return b.build();
};

// ----------------------------------------------------------- atelier

/** Un têtard : le tronc que l'on étête chaque hiver pour ses perches, et sa boule de rejets. */
function pollard(b: Builder, x: number, z: number, h: number, stage: Stage, reach: number, r = 0.1, leaves = 150, lean = 0): void {
  bole(b, [-0.14, 0.03, 0.18, 0.45, h * 0.8, h].map((y): Vec3 => [x + lean * Math.max(0, y) ** 1.5, y, z]), [r * 1.6, r * 1.28, r * 1.06, r, r * 1.02, r * 1.25], { roots: 4, around: 12, moss: 1 });
  const t = x + lean * h ** 1.5;
  b.use(SKIN.mid, { vary: 0.05, snow: 0.4 }).move(t, h, z, () => b.ball(r * 1.45, r * 0.85, r * 1.4, { rough: 0.12 }));
  foliage(b, [[t, h + 0.21, z, 0.17, 0.95], [t - 0.07, h + 0.12, z + 0.08, 0.12], [t + 0.07, h + 0.13, z - 0.05, 0.13]], stage, leaves, reach, 0.1);
}
const workshop = (stage: Stage): MeshData => {
  const b = new Builder(3021);
  clearing(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 0.4), [0.08, 0.24, 0.4, 0.58, 0.86], [0.66]);
  const [tx, tz, tall] = [0.45, -0.18, 1.0];
  for (const s of [-1, 1]) pollard(b, s * tx, tz - s * 0.01, tall + s * 0.03, stage, 0.7, 0.1, 150, s * 0.01);
  const [hx, zr, high] = [0.41, -0.3, 0.98];
  const front = pan([-hx - 0.03, 0.6, 0.12], [hx + 0.03, 0.6, 0.1], [hx, high, zr], [-hx, high, zr], 0.035);
  const back = pan([hx, 0.62, -0.53], [-hx, 0.62, -0.53], [-hx, high, zr], [hx, high, zr], 0.02);
  const legs: ReadonlyArray<readonly [number, number, number]> = [[-0.38, 0.09, 0.6], [0.38, 0.07, 0.6], [-0.36, -0.49, 0.64], [0.36, -0.49, 0.64]];
  if (stage === 0) {
    for (const [x, z] of legs) for (let k = 0; k < 3; k++) rock(b, x + Math.sin(k * 2.1) * 0.05, 0.02, z + Math.cos(k * 2.1) * 0.05, 0.04);
    pegs(b, (u) => { const [x, z] = ring(0, -0.2, 0.46, 0.36)(u); return [Math.max(-0.36, Math.min(0.36, x * 1.1)), z]; }, 6, 0.12);
    for (let k = 0; k < 4; k++) b.use(k % 2 ? SKIN.high : SKIN.mid, { vary: 0.08 }).move(0.02, 0.028 + k * 0.02, -0.18, () => b.turn(k * 0.12, () => b.box(0.4, 0.017, 0.22, { bevel: 0.005 })));
    stack(b, -0.3, 0.4, 0.4, 8);
    heap(b, 0.36, 0.4, 0.12, 8, 0.045, [FLINT, '#a7b0b8', '#73808d']);
    return b.build();
  }
  // Le faîte passe derrière les deux troncs, lié à la corde.
  for (const [x, z, h] of legs) pole(b, [x, -0.28, z], [x, h, z], 0.026, WOOD_DARK);
  log(b, [-0.64, high + 0.025, zr], [0.64, high + 0.035, zr], 0.032, SKIN.high);
  for (const [i, j] of [[0, 1], [2, 3]]) log(b, [legs[i][0] - 0.09, legs[i][2] - 0.01, legs[i][1]], [legs[j][0] + 0.09, legs[j][2] - 0.01, legs[j][1]], 0.022);
  b.use(ROPE, { vary: 0.05, snow: 0.3 });
  for (const s of [-1, 1]) for (const y of [-0.035, 0, 0.035]) b.tube(Array.from({ length: 10 }, (_, k): Vec3 => [s * (tx + 0.005) + Math.sin((k / 9) * TAU) * 0.115, 0.86 + y, tz - 0.02 + Math.cos((k / 9) * TAU) * 0.13]), 0.014, 4);
  if (stage === 1) {
    for (let k = 0; k < 7; k++) for (const p of [front, back]) pole(b, p((k + 0.5) / 7, 0), p((k + 0.5) / 7, 1), 0.014, k % 2 ? WOOD : WOOD_PALE, { around: 5, tip: 'none' });
    bark(b, front, { rows: 2, from: 0, to: 0.62, u0: 0, u1: 0.4, moss: 0 });
    scaffold(b, 0.18, 0.28, -0.1, 0.4, 0.4);
    ladder(b, [-0.22, 0, 0.44], [-0.2, 0.76, 0.02]);
    stack(b, -0.46, 0.3, 1.2, 5);
    chips(b, 0.1, 0.48, 9, 0.14);
    cloth(b, pan([0.56, 0.88, zr], [0.57, 0.88, zr + 0.16], [0.57, 0.99, zr + 0.16], [0.56, 0.99, zr]), 2, 1, () => team(b, 0.04));
    return b.build();
  }
  bark(b, front, { rows: 4, moss: 0.3, drift: 1.4, width: 0.12 });
  bark(b, back, { rows: 2, moss: 0.4, drift: 3.1, width: 0.12 });
  for (const x of [0.17, 0.83]) strap(b, { front, back }, x, 0.18, 0.08);
  for (const s of [-1, 1]) sash(b, s * tx, tz, 0.62, 0.118, 0.07, 8);
  // L'enseigne : une hache de géant plantée dans le faîte.
  b.move(-0.13, high + 0.02, zr + 0.02, () => b.turn(0.25, () => b.roll(-0.42, () => axe(b, 0.42, 2))));
  // Outils pendus à la rive, haches plantées dans le tronc de gauche.
  for (let k = 0; k < 5; k++) {
    const x = -0.28 + k * 0.135;
    b.use(ROPE).tube([[x, 0.585, 0.1], [x, 0.53, 0.105]], 0.005, 3);
    b.move(x, 0.535, 0.11, () => b.roll(Math.PI, () => axe(b, 0.2 + (k % 2) * 0.05, 0.72, k % 3 === 1 ? '#6f8a74' : FLINT)));
  }
  for (const [y, a] of [[0.4, 0.5], [0.24, -0.3]]) b.move(-tx + Math.sin(a) * 0.1, y, tz + Math.cos(a) * 0.1, () => b.turn(a - Math.PI / 2, () => b.move(0.25, 0.09, 0, () => b.roll(1.9, () => axe(b, 0.28, 0.95)))));
  // L'établi : un tronc fendu, un manche que l'on dresse.
  b.move(0.14, 0, 0.27, () => b.turn(-0.08, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [s * 0.2, -0.1, q * 0.08], [s * 0.17, 0.18, q * 0.045], 0.018, SKIN.mid, { around: 5, tip: 'none' });
    b.use('#dcab70', { vary: 0.03, snow: 0.6 }).move(0, 0.175, 0, () => b.box(0.5, 0.05, 0.19, { bevel: 0.014 }));
    b.use(SKIN.mid, { snow: 0.2 }).move(0, 0.155, 0, () => b.box(0.48, 0.025, 0.17, { bevel: 0 }));
    b.move(-0.14, 0.24, 0.02, () => b.turn(0.4, () => b.roll(-Math.PI / 2, () => axe(b, 0.22, 0.8))));
    b.use('#c98a52', { vary: 0.04 }).move(0.17, 0.225, -0.02, () => b.lathe([[0.022, 0], [0.05, 0.03], [0.056, 0.045], [0.046, 0.045], [0, 0.02]], 9));
    for (let k = 0; k < 6; k++) b.use('#f0d09c', { vary: 0.06 }).move(0.02 + (k % 3) * 0.032, 0.232, -0.05 + (k > 2 ? 0.05 : 0), () => b.turn(k * 1.3, () => b.lathe([[0.013, 0], [0.018, 0.012], [0.013, 0.02]], 5)));
  }));
  // Le billot, sa hache, les copeaux.
  b.use(SKIN.mid, { vary: 0.05, snow: 0.3 }).move(-0.32, 0, 0.36, () => b.lathe([[0.135, -0.1], [0.12, 0.03], [0.108, 0.15]], 11, { smooth: false, rough: 0.05 }));
  b.use(CUT, { snow: 0.8 }).move(-0.32, 0.15, 0.36, () => b.lathe([[0.108, 0], [0.05, 0.003], [0, 0.003]], 11));
  b.use('#c08e56', { snow: 0.8 }).move(-0.32, 0.1535, 0.36, () => b.lathe([[0.062, 0], [0.048, 0.001]], 11));
  b.move(-0.32, 0.02, 0.36, () => b.turn(0.6, () => b.move(-0.2, 0.385, 0, () => b.roll(-2.07, () => axe(b, 0.36, 1.2)))));
  chips(b, -0.3, 0.38, 14, 0.25);
  // Le chevalet : un tronc à moitié écorcé.
  b.move(0.42, 0, 0.42, () => b.turn(0.75, () => {
    for (const s of [-1, 1]) for (const q of [-1, 1]) pole(b, [s * 0.1, -0.08, q * 0.075], [s * 0.1, 0.2, -q * 0.05], 0.014, WOOD, { around: 5 });
    log(b, [-0.22, 0.165, 0], [0.0, 0.165, 0], 0.045, SKIN.mid, 8);
    log(b, [0.0, 0.165, 0], [0.22, 0.165, 0], 0.041, '#e2bd8a', 8);
  }));
  chips(b, 0.42, 0.4, 8, 0.13);
  for (let k = 0; k < 5; k++) b.use(k % 2 ? '#c89a62' : '#dcb27c', { vary: 0.06, snow: 0.5 }).move(0.04, 0.03 + k * 0.026, -0.24, () => b.turn(0.06 * ((k * 3) % 5) - 0.1, () => b.box(0.46, 0.024, 0.15, { bevel: 0 })));
  stack(b, -0.12, 0.57, 0.15, 5, 0.85);
  return b.build();
};

// ------------------------------------------------------- bas fourneau

const COAL = ['#33313a', '#25242b', '#45434d'] as const;
/** La meule du charbonnier : des billes dressées sous une calotte de terre et de mousse, ouverte devant. `skin` : la calotte. */
function kiln(b: Builder, x: number, z: number, r: number, h: number, skin: boolean): void {
  const dome = crown3(x, z, r, h);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * TAU + 0.2;
    const burnt = skin ? '#3a3034' : pick(b, LOG);
    const foot = skin ? 0.78 : 0.86;
    log(b, [x + Math.sin(a) * r * foot, 0.02, z + Math.cos(a) * r * foot], [x + Math.sin(a) * r * 0.42, h * 0.74, z + Math.cos(a) * r * 0.42], 0.036, burnt, 6);
  }
  for (let k = 0; k < 5; k++) log(b, [x + Math.sin(k * 1.26) * r * 0.36, 0.02, z + Math.cos(k * 1.26) * r * 0.36], [x + Math.sin(k * 1.26) * r * 0.2, h * 0.92, z + Math.cos(k * 1.26) * r * 0.2], 0.036, skin ? '#3a3034' : pick(b, LOG), 6);
  if (!skin) return;
  // La calotte, motte à motte : terre brune, mousse par taches ; une gueule ouverte devant.
  const [n, m] = [18, 6];
  const bump = Array.from({ length: n * (m + 1) }, () => (b.random() - 0.5) * 0.026);
  const at = (i: number, k: number, lift = 0): Vec3 => over(dome, i / n, k / m, bump[(i % n) + k * n] + lift);
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    if ((i < 1 || i >= n - 1) && k < 2) continue;
    const green = Math.sin(i * 0.9 + 1) + Math.sin(k * 1.4 + i * 0.5) + (b.random() - 0.5) * 0.9 > 0.35;
    const quad = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)];
    b.use(green ? pick(b, MOSS) : mix('#6a5038', '#8a6b47', b.random()), { vary: 0.05, snow: 0.9 }).face(quad);
    if (k < 3 && (i < 3 || i > n - 4)) b.use('#3a2a22', { snow: 0 }).face([at(i, k, -0.03), at(i, k + 1, -0.03), at(i + 1, k + 1, -0.03), at(i + 1, k, -0.03)]);
  }
  for (const [u, v] of [[0.13, 0.45], [0.24, 0.6], [0.72, 0.25], [0.86, 0.5], [0.05, 0.66]]) facing(b, over(dome, u, v, 0.006), sub(dome(u + 0.02, v), dome(u - 0.02, v)), sub(dome(u, v), dome(u, v + 0.05)), () => pad(b, 0.055));
  // Un collier de billettes retient le pied, deux pierres encadrent la gueule.
  for (let k = 0; k < 13; k++) { const a = (k + 1.6) / 15.2 * TAU; log(b, [x + Math.sin(a) * r * 1.12, -0.03, z + Math.cos(a) * r * 1.12], [x + Math.sin(a) * r * 1.0, 0.115 + b.random() * 0.03, z + Math.cos(a) * r * 1.0], 0.026, pick(b, [SKIN.high, LOG[0], LOG[2]])); }
  for (const [q, y] of [[-1, 0.03], [1, 0.03], [-0.75, 0.1], [0.75, 0.1], [0, 0.15]]) rock(b, x + q * r * 0.4, y, z + r * 0.98, 0.04, '#8f877b');
  b.use('#7a2410', { glow: 2, snow: 0, vary: 0 }).move(x, 0.03, z, () => b.lathe([[r * 0.7, 0], [r * 0.4, 0.06], [0, 0.07]], 9));
  for (let k = 0; k < 7; k++) b.use(k % 3 ? '#ff7a1f' : '#ffc04a', { glow: 2, snow: 0 }).move(x - 0.06 + k * 0.02, 0.04 + (k % 2) * 0.02, z + r * (0.98 - Math.abs(k - 3) * 0.04), () => b.ball(0.02, 0.016, 0.02, { detail: 0 }));
  // Des évents qui rougeoient, une cheminée au sommet.
  for (const [u, v] of [[0.18, 0.5], [0.33, 0.55], [0.7, 0.55], [0.93, 0.56]]) {
    const p = over(dome, u, v, 0.008);
    facing(b, p, sub(dome(u + 0.02, v), dome(u - 0.02, v)), sub(dome(u, v), dome(u, v + 0.05)), () => {
      b.use('#3a2a22', { snow: 0 }).lathe([[0.036, -0.01], [0.03, 0.014], [0.018, 0.012]], 7);
      b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, 0.01, 0, () => b.lathe([[0.02, 0], [0, 0.001]], 7));
    });
  }
  b.move(x, h + 0.0, z, () => {
    b.use('#3a2a22', { snow: 0 }).lathe([[0.085, -0.02], [0.07, 0.045], [0.045, 0.05], [0.042, 0.02]], 9, { rough: 0.06 });
    b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, 0.03, 0, () => b.lathe([[0.046, 0], [0, 0.006]], 9));
  });
}
const crown3 = (x: number, z: number, r: number, h: number): Spot => (u, v) => {
  const a = Math.max(0, Math.min(1, v)) * Math.PI * 0.499;
  return [x + Math.sin(u * TAU) * r * Math.cos(a) ** 0.8, h * Math.sin(a) ** 0.9, z + Math.cos(u * TAU) * r * Math.cos(a) ** 0.8];
};
const smelter = (stage: Stage): MeshData => {
  const b = new Builder(3031);
  const [cx, cz] = [-0.2, -0.12];
  const [mx, mz, mr, mh] = [0.355, -0.2, 0.235, 0.42];
  const ORE = ['#9a6f58', '#d8763a', '#8d7468', '#f0a45c'] as const;
  clearing(b, (a) => 0.665 + 0.02 * Math.sin(a * 3 + 2), [0.17, 0.42, 0.6, 0.83], [0.52]);
  drystone(b, ring(cx, cz, 0.285), stage === 2 ? 0.1 : 0.07, stage === 2 ? 0.9 : 0.93, stage ? 0.08 : 0.05, 0.05);
  if (stage === 0) {
    pegs(b, ring(cx, cz, 0.38), 7);
    pegs(b, ring(mx, mz, 0.24), 5, 0.1);
    b.use('#5d4732', { snow: 0.4 }).move(mx, 0.02, mz, () => b.lathe([[0.22, 0], [0.18, 0.02], [0, 0.024]], 11, { rough: 0.06 }));
    stack(b, -0.24, 0.4, 0.3, 7);
    heap(b, 0.36, 0.26, 0.13, 7, 0.05, ['#b9794e', '#a5683f']);
    jar(b, 0.16, 0.48, 1);
    return b.build();
  }
  kiln(b, mx, mz, mr, mh, stage === 2);
  if (stage === 1) {
    b.move(cx, 0, cz, () => b.use('#c98a5c', { vary: 0.02 }).lathe([[0.27, -0.2], [0.27, 0.12], [0.25, 0.25], [0.225, 0.26], [0.22, 0.1], [0, 0.06]], 14, { rough: 0.03 }));
    for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU; b.use(WOOD_PALE, { vary: 0.08 }).tube([[cx + Math.sin(a) * 0.255, 0.1, cz + Math.cos(a) * 0.255], [cx + Math.sin(a) * 0.225, 0.4, cz + Math.cos(a) * 0.225], [cx + Math.sin(a) * 0.17, 0.62, cz + Math.cos(a) * 0.17]], 0.012, 4); }
    b.use('#b98f58');
    for (const [y, r] of [[0.33, 0.245], [0.43, 0.222], [0.54, 0.195]]) b.tube(Array.from({ length: 15 }, (_, k): Vec3 => [cx + Math.sin((k / 14) * TAU) * r, y, cz + Math.cos((k / 14) * TAU) * r]), 0.012, 4);
    ladder(b, [-0.24, 0, 0.42], [-0.22, 0.64, 0.05]);
    heap(b, -0.46, 0.26, 0.11, 8, 0.04, ORE);
    heap(b, 0.38, 0.28, 0.12, 6, 0.045, ['#b9794e', '#a5683f']);
    for (let k = 0; k < 6; k++) b.use(pick(b, MOSS), { vary: 0.08 }).move(0.12 + (k % 3) * 0.075, 0.03 + (k > 2 ? 0.035 : 0), 0.44, () => b.turn(k, () => b.box(0.075, 0.035, 0.1, { bevel: 0.01 })));
    pennon(b, [cx - 0.2, 0, cz - 0.24], 0.86, 0.014, 0.22);
    return b.build();
  }
  // Le four : trapu, de terre rouge lissée à la main, cerclé de branches ; un col large et noirci.
  b.move(cx, 0, cz, () => {
    b.use('#b5714a', { vary: 0.01, snow: 0.3 }).lathe([[0.285, -0.3], [0.292, 0.06], [0.285, 0.2], [0.25, 0.38], [0.205, 0.54], [0.185, 0.6]], 18, { rough: 0.03 });
    b.use('#7d5540', { snow: 0.2 }).lathe([[0.187, 0.59], [0.176, 0.67], [0.18, 0.71]], 18, { rough: 0.03 });
    b.use('#40302b', { snow: 0 }).lathe([[0.182, 0.7], [0.19, 0.76], [0.172, 0.785], [0.132, 0.775], [0.124, 0.68]], 14, { rough: 0.05 });
    for (let k = 0; k < 7; k++) b.use('#5a4036', { vary: 0.06, snow: 0 }).turn(k * 0.9 + 0.3, () => b.move(0, 0, 0.006, () => b.face([[-0.03, 0.7, 0.18], [-0.006, 0.55 - b.random() * 0.05, 0.203], [0.006, 0.55 - b.random() * 0.05, 0.203], [0.03, 0.7, 0.18]])));
    b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, 0.705, 0, () => b.lathe([[0.134, 0], [0, 0.014]], 12));
    for (let k = 0; k < 7; k++) b.use(k % 2 ? '#2b2422' : '#ffb347', { glow: k % 2 ? 0 : 2, snow: 0 }).move(Math.cos(k * 0.9) * 0.075, 0.722, Math.sin(k * 0.9) * 0.075, () => b.ball(0.03, 0.022, 0.03, { detail: 0 }));
    for (const [y, r] of [[0.13, 0.3], [0.56, 0.203]]) b.use(SKIN.high, { vary: 0.05, snow: 0.4 }).tube(Array.from({ length: 17 }, (_, k): Vec3 => [Math.sin((k / 16) * TAU) * r, y + (k % 2) * 0.008, Math.cos((k / 16) * TAU) * r]), 0.017, 5);
    b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }).lathe([[0.264, 0.365], [0.256, 0.366], [0.216, 0.52], [0.207, 0.522]], 18);
    for (let k = 0; k < 9; k++) b.use(CREAM, { vary: 0.02 }).turn((k / 9) * TAU + 0.35, () => b.move(0, 0.44, 0.2445, () => b.pitch(-0.27, () => b.slab([[-0.032, -0.036], [0.032, -0.036], [0, 0.036]], 0.008))));
    for (const [a, y, s] of [[1, 0.26, 1], [2.4, 0.2, 1.2], [4.1, 0.27, 0.9], [5.4, 0.22, 1]]) b.use('#cd8d63', { vary: 0.04 }).turn(a, () => b.move(0, y, 0.272, () => b.ball(0.05 * s, 0.04 * s, 0.018, { rough: 0.1 })));
    // La gueule rouge, son arc de pierres, le métal qui coule vers le moule.
    b.move(0, 0, 0.262, () => {
      b.use('#2b1712', { snow: 0, vary: 0 }).move(0, 0, -0.01, () => b.slab([[-0.125, 0], [0.125, 0], [0.125, 0.14], [0.07, 0.23], [-0.07, 0.23], [-0.125, 0.14]], 0.07));
      b.use('#ff5a14', { glow: 2, snow: 0, vary: 0 }).move(0, 0.012, 0.03, () => b.slab([[-0.108, 0], [0.108, 0], [0.095, 0.11], [0.03, 0.185], [-0.045, 0.165], [-0.1, 0.09]], 0.012));
      for (let k = 0; k < 13; k++) b.use(k % 4 === 2 ? '#3a2420' : k % 3 ? '#ff7a1f' : '#ffc04a', { glow: k % 4 === 2 ? 0 : 2, snow: 0 }).move(-0.09 + (k % 7) * 0.03, 0.03 + (k > 6 ? 0.032 : 0), 0.055 + (k > 6 ? -0.012 : 0.022), () => b.ball(0.024, 0.02, 0.024, { detail: 0 }));
      for (let k = 0; k < 8; k++) {
        const a = (k / 7) * Math.PI;
        b.use(k % 2 ? '#a59d90' : '#8f877b', { vary: 0.07, snow: 0.2 }).move(Math.cos(a) * 0.15, 0.1 + Math.sin(a) * 0.145, 0.025, () => b.roll(a - Math.PI / 2, () => b.box(0.062, 0.05, 0.09, { bevel: 0.014, middle: true })));
      }
      b.use('#6b4a3a', { snow: 0 }).move(0, 0.012, 0.135, () => b.box(0.075, 0.022, 0.17, { bevel: 0.006 }));
      b.use('#ff9a2e', { glow: 2, snow: 0, vary: 0 }).move(0, 0.034, 0.135, () => b.box(0.03, 0.006, 0.165, { bevel: 0 }));
      b.use('#8f877b', { vary: 0.05 }).move(0, 0, 0.265, () => b.box(0.17, 0.055, 0.11, { bevel: 0.014 }));
      b.use('#ffb648', { glow: 2, snow: 0, vary: 0 }).move(0, 0.053, 0.265, () => b.box(0.11, 0.007, 0.055, { bevel: 0 }));
    });
  });
  // Le soufflet de peau, sous l'auvent du joueur.
  const [sx, sz] = [-0.51, 0.1];
  b.use(SKIN.mid, { vary: 0.04 }).move(sx, 0, sz, () => b.lathe([[0.1, -0.05], [0.105, 0.05], [0.095, 0.075]], 10));
  b.use(HIDE[0], { vary: 0.03, snow: 0.2 }).move(sx, 0.06, sz, () => b.lathe([[0.1, 0], [0.12, 0.05], [0.105, 0.11], [0.045, 0.155], [0.02, 0.17], [0, 0.17]], 11));
  b.use('#b5653c').tube([[sx + 0.07, 0.06, sz - 0.03], [cx - 0.22, 0.1, cz + 0.1]], [0.03, 0.022], 7);
  for (const [x, z, h] of [[-0.63, 0.16, 0.36], [-0.63, -0.18, 0.4], [-0.4, 0.2, 0.44]] as const) pole(b, [x, -0.2, z], [x, h, z], 0.016, WOOD_DARK);
  cloth(b, pan([-0.64, 0.35, -0.2], [-0.64, 0.34, 0.2], [-0.38, 0.43, 0.22], [-0.45, 0.47, -0.16], 0.02), 5, 2, (i) => (i % 2 ? cream(b) : team(b)));
  // Charbon de bois devant sa meule, minerai devant le four, billettes à cuire.
  heap(b, 0.4, 0.27, 0.14, 18, 0.042, COAL);
  for (let k = 0; k < 5; k++) log(b, [0.31 + k * 0.04, 0.09 + (k % 2) * 0.02, 0.19 + k * 0.015], [0.35 + k * 0.042, 0.12, 0.35 + (k % 3) * 0.02], 0.016, '#2f2c33', 5);
  heap(b, -0.42, 0.38, 0.12, 14, 0.042, ORE);
  basket(b, 0.2, 0.42, 0.95, '#33313a');
  for (let k = 0; k < 4; k++) b.use('#d9824a', { vary: 0.07, snow: 0.2 }).move(0.02 + (k % 2) * 0.062 + (k > 1 ? 0.03 : 0), k > 1 ? 0.05 : 0.02, 0.52 - (k % 2) * 0.02, () => b.turn(0.3, () => b.box(0.05, 0.03, 0.11, { bevel: 0.008, taper: 0.75 })));
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) log(b, [0.02 + r * 0.03 + k * 0.062, 0.05 + r * 0.055, -0.6 + b.random() * 0.02], [0.02 + r * 0.03 + k * 0.062, 0.05 + r * 0.055, -0.42 + b.random() * 0.02], 0.031);
  // La grande perche avec laquelle on tasse la meule.
  pole(b, [0.1, 0.02, 0.1], [0.14, 0.6, -0.12], 0.014, WOOD_PALE, { around: 5 });
  b.use(WOOD, { snow: 0.3 }).move(0.098, 0.035, 0.105, () => b.roll(-0.2, () => b.box(0.09, 0.09, 0.022, { bevel: 0.008, middle: true })));
  return b.build();
};

// ------------------------------------------------------ tour de guet

const tower = (stage: Stage): MeshData => {
  const b = new Builder(3071);
  const deck = 1.32;
  clearing(b, (a) => 0.41 + 0.016 * Math.sin(a * 3), [0.22, 0.45, 0.8], [0.62]);
  const trunk = (y: number): number => lerp(0.15, 0.075, y / 2.3);
  bole(b, [-0.14, 0.03, 0.2, 0.6, 1.0, 1.4, 1.8, 2.3].map((y): Vec3 => [0.012 * Math.sin(y * 2), y, 0]), [0.24, 0.18, 0.148, trunk(0.6), trunk(1), trunk(1.4), trunk(1.8), 0.06], { roots: 5, free: 0 });
  pine(b, 0, 0, 2.06, 2.95, 0.33, 5);
  // Les chicots des branches que l'on a coupées pour monter.
  for (let k = 0; k < 7; k++) {
    const [a, y] = [k * 2.4 + 0.8, 0.42 + k * 0.12 + (k > 4 ? 0.62 : 0)];
    const q = trunk(y);
    pole(b, [Math.sin(a) * q * 0.8, y, Math.cos(a) * q * 0.8], [Math.sin(a) * (q + 0.05), y + 0.025, Math.cos(a) * (q + 0.05)], 0.018, SKIN.mid, { around: 5 });
  }
  const rim = ring(0, 0, 0.325);
  const spot = (k: number, y: number): Vec3 => { const [x, z] = rim((k + 0.5) / 8); return [x, y, z]; };
  if (stage === 0) {
    pegs(b, ring(0, 0, 0.375), 8, 0.04);
    for (let k = 0; k < 4; k++) log(b, [-0.2, 0.06 + (k === 3 ? 0.055 : 0), 0.2 + (k % 3) * 0.055 + (k === 3 ? 0.03 : 0)], [0.2, 0.06 + (k === 3 ? 0.055 : 0), 0.21 + (k % 3) * 0.055 + (k === 3 ? 0.03 : 0)], 0.027);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.5; rock(b, Math.sin(a) * 0.27, 0.02, Math.cos(a) * 0.27, 0.04); }
    sash(b, 0, 0, 0.62, 0.15, 0.07, 8);
    return b.build();
  }
  // Les jambes de force, liées au tronc.
  for (let k = 0; k < 8; k++) {
    const p = spot(k, deck - 0.03);
    pole(b, [p[0] * 0.36, deck - 0.44, p[2] * 0.36], [p[0] * 0.97, p[1], p[2] * 0.97], 0.02, LOG[k % 3], { around: 5, tip: 'none' });
  }
  b.use(ROPE, { vary: 0.04, snow: 0.3 });
  for (const y of [-0.44, -0.41, -0.38]) b.tube(Array.from({ length: 11 }, (_, k): Vec3 => [Math.sin((k / 10) * TAU) * 0.142, deck + y, Math.cos((k / 10) * TAU) * 0.142]), 0.014, 4);
  const floor = (from: number, to: number): void => { for (let k = from; k < to; k++) { const x = -0.3 + k * 0.06; const h = Math.sqrt(0.35 ** 2 - x * x); log(b, [x, deck, -h], [x, deck, h], 0.03, k % 2 ? LOG[2] : '#b08558'); } };
  if (stage === 1) {
    floor(0, 5);
    for (const k of [1, 2, 5]) pole(b, spot(k, deck - 0.02), spot(k, deck + 0.24), 0.017, WOOD_DARK, { around: 6 });
    ladder(b, [0.02, 0, 0.4], [0.02, deck + 0.1, 0.3], 0.06);
    stack(b, -0.23, 0.23, 0.4, 4, 0.7);
    pennon(b, [0, 2.8, 0], 0.32, 0.011, 0.22);
    return b.build();
  }
  floor(0, 11);
  // Le garde-corps : peaux peintes et plaques d'écorce, ouvert devant sur l'échelle.
  for (let k = 0; k < 8; k++) {
    const [p, q] = [spot(k, 0), spot(k + 1, 0)];
    pole(b, [p[0], deck - 0.04, p[2]], [p[0], deck + 0.27, p[2]], 0.019, WOOD_DARK, { around: 6 });
    knot(b, p[0], deck + 0.225, p[2], 0.027);
    if (k === 7) continue;
    pole(b, along([p[0], deck + 0.225, p[2]], [q[0], deck + 0.225, q[2]], -0.16), along([p[0], deck + 0.225, p[2]], [q[0], deck + 0.225, q[2]], 1.16), 0.014, LOG[2], { around: 5, both: true });
    const out = 1.045;
    const side: Spot = (u, v) => { const m = along(p, q, 0.05 + u * 0.9); const f = out + Math.sin(u * Math.PI) * 0.035; return [m[0] * f, deck + 0.035 + v * 0.18, m[2] * f]; };
    if (k % 2 === 0) cloth(b, side, 3, 2, (_, j) => (j ? team(b, 0.003) : cream(b, 0.003)));
    else for (let i = 0; i < 3; i++) { const [m, n] = [side(i / 3, 0), side((i + 1) / 3, 0)]; b.use(mix(SKIN.mid, SKIN.high, i % 2), { vary: 0.06, snow: 0.3 }); const quad: Vec3[] = [[m[0], deck - 0.03, m[2]], [n[0], deck - 0.03, n[2]], [n[0], deck + 0.2, n[2]], [m[0], deck + 0.2, m[2]]]; b.face(quad).face([...quad].reverse(), 0.7); }
  }
  for (const k of [6, 0]) { const p = spot(k, deck - 0.05); b.move(p[0] * 1.09, p[1], p[2] * 1.09, () => b.turn(((k + 0.5) / 8) * TAU, () => hanging(b, 0.11, 0.3))); }
  sash(b, 0, 0, 1.86, 0.105, 0.08, 8);
  ladder(b, [0.0, 0, 0.42], [0.0, deck + 0.16, 0.315], 0.06);
  bones(b, [[0.16, deck + 0.25, 0.27], [0.2, deck + 0.21, 0.28], [0.26, deck + 0.22, 0.24], [0.29, deck + 0.28, 0.2]], [0.006, 0.014, 0.022, 0.034], 7);
  for (const [a, y] of [[-0.9, 0.42], [-0.7, 0.5], [0.9, 0.7]]) shelf(b, Math.sin(a) * 0.145, y, Math.cos(a) * 0.145, 0.04);
  heap(b, 0.27, 0.12, 0.075, 6, 0.032, ['#b3aca0', '#a19a8e']);
  pennon(b, [0, 2.8, 0], 0.36, 0.013, 0.3);
  return b.build();
};

// ------------------------------------------------- camp de chasseurs

/** Un arc, corde vers -x, debout, son milieu en y = 0. */
function bow(b: Builder, h: number, color: string): void {
  const at = (f: number): Vec3 => [0.24 * h * (1 - (f * 2 - 1) ** 2) - (Math.abs(f - 0.5) > 0.42 ? 0.012 : 0), (f - 0.5) * h, 0];
  b.use(color, { vary: 0.04, snow: 0.3 }).tube([0, 0.15, 0.35, 0.5, 0.65, 0.85, 1].map(at), [0.005, 0.009, 0.012, 0.013, 0.012, 0.009, 0.005], 5);
  b.use(CREAM, { snow: 0 }).tube([at(0.03), at(0.97)], 0.003, 3);
  b.use(WHITE, { tint: 1, vary: 0 }).tube([at(0.43), at(0.57)], 0.017, 5);
}
function target(b: Builder): void {
  for (const s of [-1, 1]) pole(b, [s * 0.15, -0.2, 0.05], [s * 0.03, 0.47, -0.02], 0.016, SKIN.mid, { around: 5 });
  pole(b, [0, -0.2, -0.17], [0, 0.45, -0.03], 0.015, SKIN.mid, { around: 5 });
  // Une rondelle sciée dans un tronc : l'écorce, le bois clair, les cercles peints.
  b.move(0, 0.26, 0.05, () => b.pitch(Math.PI / 2 - 0.16, () => {
    b.use(SKIN.high, { vary: 0.03 }).lathe([[0, -0.035], [0.16, -0.035], [0.168, 0], [0.16, 0.032]], 13, { smooth: false, rough: 0.03 });
    for (const [r, y, kind] of [[0.16, 0.032, 2], [0.142, 0.036, 0], [0.108, 0.04, 1], [0.07, 0.044, 0], [0.036, 0.048, 1]] as const) b.use(kind === 2 ? CUT : kind ? WHITE : CREAM, { tint: kind === 1 ? 1 : 0, vary: 0.01, snow: 0.2 }).lathe([[r, y - 0.004], [r, y], [0, y + 0.001]], 13);
    for (const [x, z] of [[0.02, 0.015], [-0.06, 0.05], [0.07, -0.06]]) {
      pole(b, [x, 0.03, z], [x * 1.5, 0.2, z * 1.4 + 0.03], 0.0065, WOOD_PALE, { around: 4, tip: 'none' });
      for (const q of [0, 2.1, 4.2]) b.use(CREAM).blade([x * 1.45, 0.17, z * 1.35 + 0.026], [Math.cos(q) * 0.7, 1, Math.sin(q) * 0.7], 0.045, 0.02, [Math.sin(q), 0.2, -Math.cos(q)]);
    }
  }));
}
/** Un lapin pendu par les pattes. */
function hare(b: Builder, color: string): void {
  b.use(ROPE, { snow: 0 }).tube([[0, 0, 0], [0, -0.05, 0]], 0.005, 3);
  b.use(color, { vary: 0.05, snow: 0.2 }).move(0, -0.1, 0, () => b.ball(0.026, 0.055, 0.024));
  b.move(0, -0.165, 0.004, () => b.ball(0.02, 0.024, 0.02, { detail: 0 }));
  for (const s of [-1, 1]) b.blade([s * 0.008, -0.18, 0], [s * 0.35, -1, 0.1], 0.055, 0.018, [0, 0, 1]);
}
const camp = (stage: Stage): MeshData => {
  const b = new Builder(3041);
  const deck = 0.66;
  clearing(b, (a) => 0.71 + 0.02 * Math.sin(a * 2 + 1.4), [0.06, 0.28, 0.47, 0.62, 0.7, 0.9], [0.4]);
  // Un vieil arbre penché, sa fourche à hauteur d'affût.
  const fork: Vec3 = [-0.12, 0.78, -0.3];
  bole(b, [[-0.25, -0.14, -0.3], [-0.24, 0.03, -0.3], [-0.215, 0.2, -0.3], [-0.18, 0.45, -0.3], fork], [0.23, 0.18, 0.14, 0.12, 0.11], { roots: 5, moss: 3 });
  const lobes: readonly Lobe[] = [[-0.32, 1.42, -0.28, 0.22, 0.8], [0.12, 1.4, -0.32, 0.225, 0.8], [-0.1, 1.6, -0.34, 0.22, 0.8]];
  for (const [x, y, z] of lobes) bough(b, [fork[0], fork[1] - 0.04, fork[2]], [x, y - 0.05, z], 0.07);
  foliage(b, lobes, stage, 290, 0.71);
  const [x0, x1, z0, z1] = [-0.5, 0.2, -0.46, 0.04];
  const legs: ReadonlyArray<readonly [number, number]> = [[x0 + 0.05, z1 - 0.04], [x1 - 0.05, z1 - 0.05], [x1 - 0.06, z0 + 0.06]];
  if (stage === 0) {
    for (const [x, z] of legs) for (let k = 0; k < 3; k++) rock(b, x + Math.sin(k * 2.1) * 0.05, 0.02, z + Math.cos(k * 2.1) * 0.05, 0.04);
    pegs(b, (u) => { const [x, z] = ring(-0.15, -0.18, 0.44, 0.32)(u); return [x, z]; }, 7, 0.1);
    for (let k = 0; k < 6; k++) pole(b, [0.2 + k * 0.045, 0.035 + (k % 2) * 0.03, 0.5 - k * 0.02], [0.4 + k * 0.032, 0.035 + (k % 2) * 0.03, -0.16], 0.017, k % 2 ? WOOD : WOOD_PALE, { both: true, around: 5 });
    for (let k = 0; k < 4; k++) b.use(HIDE[k], { vary: 0.03 }).move(-0.34, 0.02 + k * 0.03, 0.4, () => b.turn(k * 0.3, () => b.box(0.26, 0.034, 0.18, { bevel: 0.012 })));
    sash(b, -0.2, -0.3, 0.42, 0.14, 0.07, 8);
    return b.build();
  }
  for (const [x, z] of legs) {
    pole(b, [x * 1.04, -0.28, z * 1.04], [x, deck - 0.03, z], 0.028, WOOD_DARK, { tip: 'none' });
    pole(b, [x, 0.34, z], [lerp(x, fork[0], 0.4), deck - 0.05, lerp(z, fork[2], 0.4)], 0.016, WOOD, { around: 5, tip: 'none' });
  }
  for (const z of [z0 + 0.07, z1 - 0.05]) log(b, [x0 - 0.03, deck - 0.035, z], [x1 + 0.03, deck - 0.035, z], 0.026);
  const n = stage === 2 ? 12 : 6;
  for (let k = 0; k < n; k++) { const x = lerp(x0 + 0.03, x1 - 0.03, k / 11); log(b, [x, deck, z0 + b.random() * 0.03], [x, deck, z1 + b.random() * 0.03], 0.03, k % 2 ? LOG[2] : '#b08558'); }
  ladder(b, [0.1, 0, 0.31], [0.1, deck + 0.14, 0.03], 0.055);
  if (stage === 1) {
    for (const x of [x0 + 0.04, -0.14]) pole(b, [x, deck, z1 - 0.02], [x, deck + 0.34, z1 - 0.02], 0.015, WOOD_PALE, { around: 5 });
    for (let k = 0; k < 3; k++) b.use(HIDE[k], { vary: 0.03 }).move(-0.4, 0.02 + k * 0.03, 0.34, () => b.turn(k * 0.3, () => b.box(0.24, 0.034, 0.17, { bevel: 0.012 })));
    stack(b, 0.38, 0.32, 0.5, 6);
    scaffold(b, 0.4, -0.1, 1.4, 0.32, 0.42);
    cloth(b, pan([-0.14, deck + 0.24, z1 - 0.02], [0.02, deck + 0.23, z1], [0.02, deck + 0.33, z1], [-0.14, deck + 0.35, z1 - 0.02]), 3, 1, () => team(b, 0.05));
    return b.build();
  }
  // L'affût : un auvent de peaux rayé, un garde-corps de branches de sapin.
  for (const [x, z, h] of [[x0 + 0.03, z1 - 0.01, 0.28], [-0.02, z1 - 0.01, 0.29], [x0 + 0.04, -0.2, 0.43], [-0.03, -0.2, 0.43]] as const) pole(b, [x, deck, z], [x, deck + h, z], 0.015, WOOD_DARK, { around: 5 });
  cloth(b, pan([x0 - 0.04, deck + 0.27, z1 + 0.05], [0.03, deck + 0.28, z1 + 0.05], [0.03, deck + 0.49, -0.235], [x0 - 0.03, deck + 0.49, -0.225], 0.02), 6, 3, (i) => (i % 2 ? b.use(HIDE[2], { vary: 0.03, snow: 0.5, sway: 0.006 }) : team(b)));
  for (const y of [0.03, 0.14]) pole(b, [x0 - 0.02, deck + y + 0.02, z1 + 0.02], [0.02, deck + y + 0.02, z1 + 0.02], 0.012, WOOD, { around: 5, both: true });
  const sprig = (p: Vec3, dir: Vec3, out: Vec3): void => { for (let k = 0; k < 2; k++) b.use(k ? '#5f9f6c' : '#3f7d50', { vary: 0.1, sway: 0.02, snow: 0.9 }).blade([p[0] + k * 0.012, p[1], p[2]], [dir[0] + (k ? 0.45 : -0.45) * Math.abs(out[2]), dir[1], dir[2] + (k ? 0.45 : -0.45) * Math.abs(out[0])], 0.17 + b.random() * 0.05, 0.075, out, 1, 0.02, 0.01); };
  for (let k = 0; k < 13; k++) sprig([x0 - 0.01 + k * 0.042, deck + 0.2 + (k % 2) * 0.02, z1 + 0.04], [0.1, -1, 0.14], [0, 0.3, 1]);
  for (let k = 0; k < 9; k++) sprig([x0 - 0.02, deck + 0.2 + (k % 2) * 0.02, z1 - 0.02 - k * 0.05], [-0.14, -1, 0.1], [-1, 0.3, 0]);
  b.use(HIDE[1], { vary: 0.03, snow: 0.2 }).move(-0.22, deck + 0.03, -0.12, () => b.box(0.3, 0.02, 0.2, { bevel: 0.006 }));
  // Le gibier pendu sous l'affût, les bois au-dessus de l'échelle.
  log(b, [x0 - 0.02, deck - 0.09, z1 + 0.02], [0.02, deck - 0.09, z1 + 0.02], 0.013);
  for (let k = 0; k < 4; k++) b.move(-0.42 + k * 0.105, deck - 0.09, z1 + 0.025, () => (k === 2 ? hung(b, 1, 1.1) : hare(b, k ? '#b08a62' : '#8d7a68')));
  b.move(0.115, deck + 0.02, z1 + 0.05, () => { pole(b, [0.085, -0.1, -0.03], [0.085, 0.2, -0.03], 0.018, WOOD_DARK, { around: 6 }); b.move(0.085, 0.16, 0, () => antlers(b, 0.72)); });
  // Le râtelier d'arcs et son carquois.
  b.move(-0.41, 0, 0.36, () => b.turn(-0.5, () => {
    for (const s of [-1, 1]) { pole(b, [s * 0.17, -0.2, 0], [s * 0.17, 0.3, 0], 0.017, WOOD_DARK, { around: 6 }); for (const q of [-1, 1]) pole(b, [s * 0.17, 0.27, 0], [s * 0.17, 0.35, q * 0.045], 0.012, WOOD_DARK, { around: 5 }); }
    log(b, [-0.22, 0.305, 0], [0.22, 0.305, 0], 0.014);
    for (let k = 0; k < 3; k++) b.move(-0.1 + k * 0.095, 0.255, 0.05, () => b.pitch(-0.22, () => bow(b, 0.44, [LOG[2], '#a5502f', '#c79a66'][k])));
    b.move(0.2, 0.02, 0.07, () => b.roll(-0.12, () => {
      b.use(HIDE[3], { vary: 0.03, snow: 0.3 }).lathe([[0.03, 0], [0.04, 0.08], [0.044, 0.19], [0.036, 0.19], [0, 0.16]], 8);
      for (let k = 0; k < 5; k++) for (const q of [0, 1.6]) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0.02 }).blade([Math.cos(k * 1.26) * 0.02, 0.2, Math.sin(k * 1.26) * 0.02], [Math.cos(k * 1.26) * 0.2, 1, Math.sin(k * 1.26) * 0.2], 0.075, 0.022, [Math.cos(q), 0, Math.sin(q)]);
    }));
  }));
  b.move(0.49, 0, 0.12, () => b.turn(-0.15, () => target(b)));
  b.move(0.4, 0, -0.31, () => b.turn(0.4, () => stretched(b, 0.32, 0.5, HIDE[1])));
  // Le piège : un baliveau ployé, son nœud coulant, l'appât ; un assommoir de rondins à côté.
  b.use(SKIN.mid, { vary: 0.04, sway: 0.01 }).tube([[-0.13, -0.1, 0.52], [-0.12, 0.16, 0.52], [-0.05, 0.31, 0.53], [0.05, 0.31, 0.535], [0.1, 0.22, 0.54]], [0.02, 0.017, 0.014, 0.01, 0.006], 6);
  for (const [k, u] of [[1, 0.3], [2, 0.6], [2, -0.2]] as const) b.use(LEAF.high, { vary: 0.1, sway: 0.04, snow: 0.8 }).blade([-0.12 + k * 0.04 + u * 0.05, 0.12 + k * 0.09, 0.525], [u - 0.4, 0.5, 0.6], 0.08, 0.05, [0, 1, 0.3]);
  b.use(ROPE, { snow: 0 }).tube([[0.1, 0.22, 0.54], [0.1, 0.13, 0.54]], 0.006, 3);
  b.tube(Array.from({ length: 11 }, (_, k): Vec3 => [0.1 + Math.sin((k / 10) * TAU) * 0.045, 0.085 + Math.cos((k / 10) * TAU) * 0.045, 0.54]), 0.007, 4);
  b.move(0.31, 0, 0.46, () => b.turn(0.5, () => {
    for (let k = 0; k < 4; k++) log(b, [-0.075 + k * 0.05, 0.025, -0.1], [-0.075 + k * 0.05, 0.17, 0.1], 0.026, SKIN.mid);
    pole(b, [0, 0, 0.11], [0, 0.16, 0.1], 0.011, WOOD_PALE, { around: 5 });
    b.use('#d8344a').move(0.02, 0.03, 0.06, () => b.ball(0.02, 0.02, 0.02, { detail: 0 }));
  }));
  return b.build();
};

// ---------------------------------------------------------- caserne

/** Un rondin dressé, son écorce encore dessus, épointé à la hache. `lean` le penche vers dehors. */
function stake(b: Builder, x: number, z: number, h: number, r: number, lean = 0, around = 7): void {
  const [dx, dz] = [x * lean, z * lean];
  const head: Vec3 = [x + dx, h, z + dz];
  const mossy = b.random() < 0.3;
  b.use(pick(b, [SKIN.mid, SKIN.high, LOG[0], LOG[1]]), { vary: 0.08, snow: 0.5 }).tube([[x - dx * 0.4, -0.3, z - dz * 0.4], head], [r * 1.06, r * 0.96], around);
  upright(b, head, [head[0] + dx, h * 2, head[2] + dz], () => b.use(CUT, { vary: 0.07, snow: 0.5 }).lathe([[r * 0.96, -0.004], [0, r * 2.3]], around, { smooth: false }));
  if (mossy) b.use(pick(b, MOSS), { vary: 0.06, snow: 0.6 }).tube([[x, -0.02, z], [x + dx * 0.2, 0.05 + b.random() * 0.06, z + dz * 0.2]], [r * 1.2, r * 1.08], around);
}
/** Le mannequin : une bille de bois, des bras de branche, une tête d'écorce, des entailles partout. */
function dummy(b: Builder): void {
  pole(b, [0, -0.2, 0], [0, 0.44, 0], 0.024, WOOD_DARK);
  b.use(LOG[2], { vary: 0.04, snow: 0.3 }).move(0, 0.12, 0, () => b.lathe([[0.066, 0], [0.078, 0.02], [0.08, 0.23], [0.06, 0.255], [0, 0.26]], 9, { smooth: false }));
  for (const [a, y, t] of [[0.3, 0.2, 0.5], [-0.5, 0.26, -0.4], [0.1, 0.3, -0.6]]) b.use(CUT, { snow: 0 }).turn(a, () => b.move(0, y, 0.078, () => b.roll(t, () => b.box(0.06, 0.012, 0.01, { bevel: 0, middle: true }))));
  log(b, [-0.2, 0.31, 0], [0.2, 0.34, 0], 0.02, SKIN.high);
  b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.205, 0, () => b.lathe([[0.079, 0], [0.086, 0.006], [0.086, 0.05], [0.079, 0.056]], 9));
  b.use('#c99b63', { vary: 0.03, snow: 0.4 }).move(0, 0.43, 0, () => b.lathe([[0.04, 0], [0.066, 0.03], [0.064, 0.09], [0.03, 0.125], [0, 0.13]], 9));
  b.move(0, 0.555, 0, () => pad(b, 0.055, 0.03));
  for (const s of [-1, 1]) b.use('#3a2a22', { snow: 0 }).move(s * 0.024, 0.49, 0.064, () => b.roll(0.78, () => { b.box(0.026, 0.007, 0.006, { bevel: 0, middle: true }); b.box(0.007, 0.026, 0.006, { bevel: 0, middle: true }); }));
  b.move(-0.18, 0.32, 0.045, () => shield(b, 0.078));
}
const barracks = (stage: Stage): MeshData => {
  const b = new Builder(3061);
  const yard: Plan = (u) => { const a = u * TAU; const r = 0.808 + 0.022 * Math.sin(a * 3 + 1) + 0.012 * Math.cos(a * 4); return [Math.sin(a) * r, Math.cos(a) * r]; };
  clearing(b, (a) => 0.88 + 0.018 * Math.sin(a * 3 + 1), [0.16, 0.34, 0.58, 0.8], [0.27, 0.69]);
  const o: Lodge = { w: 0.88, d: 0.36, rows: 4, hx: 0.495, hz: 0.265, eave: 0.25, top: 0.72, moss: 0.36, drift: 1.1 };
  const hall = (draw: () => void): void => void b.move(-0.01, 0, -0.38, () => b.turn(0.04, draw));
  const fence = (from: number, to: number, tall: (u: number) => number): void => {
    const n = Math.round((to - from) / 0.0189);
    for (let k = 0; k <= n; k++) { const u = lerp(from, to, k / n); const [x, z] = yard(u); stake(b, x, z, tall(u) * (0.86 + b.random() * 0.26), 0.043 + b.random() * 0.007, 0, 6); }
  };
  if (stage === 0) {
    hall(() => { for (const s of [-1, 1]) { log(b, [-0.5, 0.04, s * 0.18], [0.5, 0.04, s * 0.18], 0.038); log(b, [s * 0.44, 0.075, -0.23], [s * 0.44, 0.075, 0.23], 0.038); } });
    pegs(b, (u) => yard(u).map((q) => q * 0.98) as unknown as [number, number], 13, 0.07);
    stack(b, -0.36, 0.28, 0.3, 10, 1.35);
    stack(b, 0.42, 0.12, 1.1, 8, 1.3);
    heap(b, 0.3, 0.5, 0.12, 8, 0.045, ['#b3aca0', '#a19a8e']);
    fence(0.7, 0.78, () => 0.34);
    chips(b, -0.1, 0.5, 10, 0.16);
    return b.build();
  }
  if (stage === 1) {
    hall(() => lodge(b, o, 1));
    fence(0.62, 0.86, () => 0.36);
    pegs(b, (u) => yard(0.12 + u * 0.24).map((q) => q * 0.98) as unknown as [number, number], 5, 0);
    scaffold(b, 0.22, -0.04, 0.05, 0.44, 0.36);
    ladder(b, [-0.26, 0, 0.16], [-0.26, 0.62, -0.3]);
    stack(b, 0.4, 0.42, 0.5, 8, 1.25);
    stack(b, -0.24, 0.52, -0.2, 6, 1.15);
    chips(b, 0.05, 0.42, 9, 0.14);
    b.move(-0.01, 0, -0.38, () => pennon(b, [0, 0.7, 0], 0.32, 0.013, 0.26));
    return b.build();
  }
  hall(() => {
    const roof = lodge(b, o, 2);
    for (const x of [0.2, 0.8]) strap(b, roof, x, 0.17);
    b.move(0, 0, o.d / 2 + 0.036, () => {
      b.use('#2b1a12', { snow: 0, vary: 0 }).move(0, 0, 0.004, () => b.slab([[-0.11, 0], [0.11, 0], [0.11, 0.24], [-0.11, 0.24]], 0.03));
      for (const s of [-1, 1]) pole(b, [s * 0.125, -0.1, 0.022], [s * 0.125, 0.27, 0.022], 0.026, SKIN.high, { around: 6 });
      log(b, [-0.19, 0.25, 0.03], [0.19, 0.25, 0.03], 0.026, SKIN.mid);
      drape(b, 0.22, 0.24, () => b.use(HIDE[1], { vary: 0.04, snow: 0 }));
      for (const [x, plain] of [[-0.36, true], [-0.23, false], [0.23, false], [0.36, true]] as const) b.move(x, 0.14, 0.02, () => shield(b, 0.07, plain));
    });
  });
  // La palissade, haute derrière, plus basse devant ; des lisses la tiennent dedans.
  const tall = (u: number): number => 0.25 + 0.15 * Math.min(1, Math.min(u, 1 - u) / 0.28);
  fence(0.056, 0.944, tall);
  for (const [u0, u1] of [[0.06, 0.32], [0.68, 0.94]]) b.use(LOG[2], { vary: 0.03 }).tube(Array.from({ length: 9 }, (_, k): Vec3 => { const [x, z] = yard(lerp(u0, u1, k / 8)); return [x * 0.93, 0.17, z * 0.93]; }), 0.018, 5);
  // Des pieux penchés vers dehors, de part et d'autre de la porte.
  for (const u of [0.088, 0.122, 0.156, 0.844, 0.878, 0.912]) { const [x, z] = yard(u); stake(b, x * 1.02, z * 1.02, 0.2, 0.024, 0.055, 5); }
  for (const u of [0.2, 0.245, 0.755, 0.8]) { const [x, z] = yard(u); b.move(x * 1.05, 0.17, z * 1.05, () => b.turn(u * TAU, () => shield(b, 0.085))); }
  // La porte : deux grands fûts, un linteau double, des bois de cerf, deux bannières.
  for (const s of [-1, 1]) {
    b.use(SKIN.mid, { vary: 0.03, snow: 0.4 }).tube([[s * 0.25, -0.3, 0.79], [s * 0.245, 0.3, 0.785], [s * 0.235, 0.74, 0.78]], [0.062, 0.054, 0.046], 8);
    b.use(CUT, { snow: 0.6 }).move(s * 0.235, 0.74, 0.78, () => b.lathe([[0.046, -0.002], [0.02, 0.07], [0, 0.11]], 8, { smooth: false }));
    b.move(s * 0.225, 0.47, 0.853, () => hanging(b, 0.12, 0.25));
    b.use(ROPE, { vary: 0.05 }).move(s * 0.238, 0.575, 0.78, () => b.lathe([[0.05, 0], [0.064, 0.015], [0.064, 0.055], [0.05, 0.07]], 8));
  }
  log(b, [-0.36, 0.585, 0.785], [0.36, 0.6, 0.785], 0.034, SKIN.high, 7);
  log(b, [-0.33, 0.645, 0.785], [0.33, 0.655, 0.785], 0.026, LOG[2], 7);
  b.move(0, 0.63, 0.82, () => antlers(b, 1.05));
  // La cour : le mannequin, les lances et les boucliers, le feu de veille.
  b.move(-0.36, 0, 0.26, () => b.turn(0.3, () => dummy(b)));
  b.move(0.46, 0, 0.16, () => b.turn(-0.85, () => {
    for (const s of [-1, 1]) pole(b, [s * 0.19, -0.2, 0], [s * 0.19, 0.32, 0], 0.018, WOOD_DARK);
    log(b, [-0.24, 0.3, 0], [0.24, 0.3, 0], 0.015);
    for (let k = 0; k < 5; k++) spear(b, [-0.15 + k * 0.072, 0.01, 0.12], [-0.16 + k * 0.077, 0.5 + (k % 2) * 0.06, -0.05]);
    b.move(-0.07, 0.13, 0.13, () => b.pitch(-0.3, () => shield(b, 0.08)));
    b.move(0.09, 0.13, 0.13, () => b.pitch(-0.3, () => shield(b, 0.08, true)));
  }));
  firepit(b, 0.1, 0.38, 0.1);
  seat(b, 0.28, 0.46, 0.9, 0.2, 0.034);
  seat(b, -0.07, 0.44, -1.1, 0.18, 0.034);
  stack(b, -0.58, -0.04, 1.3, 5);
  return b.build();
};

// ------------------------------------------------------------ marché

/** Un collier de coquillages, la monnaie, en guirlande entre deux points. */
function shells(b: Builder, from: Vec3, to: Vec3, sag: number, n: number, r = 0.019): void {
  const at = (f: number): Vec3 => { const p = along(from, to, f); return [p[0], p[1] - sag * Math.sin(f * Math.PI), p[2]]; };
  b.use(ROPE, { vary: 0.03, snow: 0 }).tube(Array.from({ length: 7 }, (_, k) => at(k / 6)), 0.006, 3);
  for (let k = 0; k < n; k++) { const p = at((k + 0.5) / n); b.use(k % 3 === 1 ? '#f0b9a0' : '#fff3df', { vary: 0.04, snow: 0.2 }).move(p[0], p[1] - r * 0.5, p[2], () => b.turn(k, () => b.ball(r * 0.8, r, r * 0.55, { detail: 0 }))); }
}
/** Un ballot prêt à partir : une peau nouée de corde, une bande du joueur. */
function bale(b: Builder, x: number, y: number, z: number, yaw: number, s: number, color: string): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    // Une coupe arrondie, tirée en long ; la bande et les cordes en font le tour.
    const ringed = (x: number, w: number, k: number): void => void b.move(x, 0.062, 0, () => b.turn(Math.PI / 2, () => b.slab(Array.from({ length: 8 }, (_, i) => [Math.cos((i + 0.5) * (TAU / 8)) * 0.074 * k, Math.sin((i + 0.5) * (TAU / 8)) * 0.066 * k] as const), w)));
    b.use(color, { vary: 0.03, snow: 0.6 });
    ringed(0, 0.17, 1);
    b.use(mix(color, '#5a3a24', 0.3), { vary: 0.03, snow: 0.4 });
    ringed(0, 0.2, 0.8);
    b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.4 });
    ringed(0, 0.05, 1.05);
    b.use(ROPE, { vary: 0.04, snow: 0.3 });
    for (const q of [-1, 1]) ringed(q * 0.055, 0.014, 1.07);
  })));
}
/** Un étal : un comptoir de tronc fendu, l'écorce derrière, la toile rayée devant. Face à +z. */
function stall(b: Builder, w: number, drift: number, goods: () => void): void {
  for (const s of [-1, 1]) {
    pole(b, [s * w * 0.5, -0.2, 0.1], [s * w * 0.5, 0.5, 0.1], 0.018, SKIN.mid, { around: 6 });
    pole(b, [s * w * 0.5, -0.2, -0.15], [s * w * 0.5, 0.47, -0.15], 0.02, SKIN.mid, { around: 6 });
  }
  const back = pan([w / 2 + 0.05, 0.42, -0.22], [-w / 2 - 0.05, 0.42, -0.22], [-w / 2 - 0.05, 0.64, -0.02], [w / 2 + 0.05, 0.64, -0.02]);
  bark(b, back, { rows: 2, moss: 0.36, drift, width: 0.1 });
  log(b, [-w / 2 - 0.08, 0.655, -0.02], [w / 2 + 0.08, 0.655, -0.02], 0.02, SKIN.high);
  const front = pan([-w / 2 - 0.05, 0.49, 0.15], [w / 2 + 0.05, 0.49, 0.15], [w / 2 + 0.05, 0.665, -0.01], [-w / 2 - 0.05, 0.665, -0.01], 0.025);
  const n = 7;
  cloth(b, front, n, 2, (i) => (i % 2 ? cream(b) : team(b)));
  for (let k = 0; k < n; k++) { if (k % 2) cream(b); else team(b); const [p, q] = [front(k / n, 0), front((k + 1) / n, 0)]; const m = along(p, q, 0.5); const tip: Vec3 = [m[0], m[1] - 0.05, m[2] + 0.008]; b.face([p, tip, q]).face([q, tip, p], 0.86); }
  b.use('#dcab70', { vary: 0.03, snow: 0.3 }).move(0, 0.165, 0.17, () => b.box(w + 0.04, 0.035, 0.18, { bevel: 0 }));
  for (let k = 0; k < 4; k++) log(b, [-w / 2 + 0.01, 0.04 + k * 0.038, 0.235], [w / 2 - 0.01, 0.04 + k * 0.038, 0.235], 0.019);
  b.move(0, 0, 0.085, goods);
}
const market = (stage: Stage): MeshData => {
  const b = new Builder(3081);
  clearing(b, (a) => 0.795 + 0.018 * Math.sin(a * 3 + 0.5), [0.2, 0.34, 0.5, 0.64, 0.78], [0.42]);
  // Deux têtards au fond : on tend les cordes de l'un à l'autre.
  for (const s of [-1, 1]) pollard(b, s * 0.345, -0.46, 0.98 + s * 0.04, stage, 0.8, 0.075, 110);
  const spots: ReadonlyArray<readonly [number, number, number, number]> = [[-0.47, -0.06, 1.05, 0.38], [0, -0.47, 0, 0.42], [0.47, -0.06, -1.05, 0.38]];
  const place = (k: number, draw: (w: number) => void): void => { const [x, z, yaw, w] = spots[k]; b.move(x, 0, z, () => b.turn(yaw, () => draw(w))); };
  const mast: Vec3 = [0, -0.1, -0.5];
  if (stage < 2) {
    for (let k = 0; k < 3; k++) place(k, (w) => {
      for (const s of [-1, 1]) for (const z of [-0.15, 0.15]) {
        if (stage === 0) { rock(b, s * w * 0.5, 0.01, z, 0.035); pole(b, [s * w * 0.5, -0.2, z], [s * w * 0.5, 0.1 + b.random() * 0.08, z], 0.018, SKIN.mid, { around: 6 }); }
        else pole(b, [s * w * 0.5, -0.2, z], [s * w * 0.5, 0.46, z], 0.019, SKIN.mid, { around: 6 });
      }
      if (stage === 0) return;
      for (const z of [-0.15, 0.15]) log(b, [-w / 2 - 0.06, 0.45, z], [w / 2 + 0.06, 0.45, z], 0.016);
      log(b, [-w / 2 - 0.08, 0.64, -0.02], [w / 2 + 0.08, 0.64, -0.02], 0.019);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) pole(b, [(i / 3 - 0.5) * w, 0.44, s * 0.18 - 0.0], [(i / 3 - 0.5) * w, 0.66, -0.02], 0.012, i % 2 ? WOOD : WOOD_PALE, { around: 5, tip: 'none' });
      if (k !== 2) bark(b, pan([w / 2, 0.44, -0.21], [-w / 2, 0.44, -0.21], [-w / 2, 0.64, -0.02], [w / 2, 0.64, -0.02]), { rows: 2, moss: 0, width: 0.1 });
    });
    if (stage === 0) {
      pegs(b, (u) => ring(0, 0.18, 0.4, 0.34)(u), 9, 0.12);
      stack(b, -0.36, 0.44, 0.4, 7);
      for (let k = 0; k < 4; k++) b.use(k % 2 ? SKIN.high : SKIN.mid, { vary: 0.08 }).move(0.42, 0.028 + k * 0.02, 0.38, () => b.turn(0.6 + k * 0.12, () => b.box(0.3, 0.017, 0.2, { bevel: 0.005 })));
      return b.build();
    }
    pole(b, mast, [0, 1.25, -0.5], 0.026, SKIN.high, { around: 7, tip: 'point' });
    cloth(b, pan([0, 1.05, -0.5], [0.2, 1.03, -0.48], [0.2, 1.15, -0.48], [0, 1.18, -0.5]), 3, 1, () => team(b, 0.05));
    ladder(b, [0.12, 0, 0.02], [0.08, 0.76, -0.44]);
    stack(b, -0.4, 0.42, 0.4, 7);
    bale(b, 0.44, 0.02, 0.4, 0.5, 1.1, HIDE[1]);
    return b.build();
  }
  // À gauche, les fourrures ; au fond, le miel et les champignons ; à droite, les bois précieux.
  place(0, (w) => stall(b, w, 0.7, () => {
    for (let k = 0; k < 4; k++) b.use(['#8a5a3a', '#cfa071', '#6d5a50', '#e3cfae'][k], { vary: 0.05, snow: 0.3 }).move(-0.1 + (k % 2) * 0.012, 0.2 + k * 0.022, 0.09, () => b.turn(k * 0.2, () => b.box(0.15, 0.024, 0.13, { bevel: 0.009 })));
    b.move(0.1, 0.2, 0.1, () => antlers(b, 0.42));
    for (const [x, c] of [[-0.12, '#7a4f34'], [0.04, '#d3a878'], [0.15, '#5f534d']] as const) {
      b.use(c, { vary: 0.04, snow: 0.1, sway: 0.01 }).move(x, 0.41, 0.075, () => b.slab([[-0.03, 0.06], [0.03, 0.06], [0.045, 0.0], [0.03, -0.05], [0.008, -0.055], [0, -0.13], [-0.008, -0.055], [-0.03, -0.05], [-0.045, 0.0]], 0.014));
    }
  }));
  place(1, (w) => stall(b, w, 2.4, () => {
    for (const [x, z, s] of [[-0.17, 0.06, 0.62], [-0.1, 0.12, 0.55], [-0.04, 0.06, 0.62]]) {
      jar(b, x, z, s, '#c8703f', 0.2);
      b.use(HONEY, { snow: 0, glow: 1 }).move(x, 0.2 + s * 0.166, z, () => b.lathe([[s * 0.047, 0], [s * 0.036, s * 0.022], [0, s * 0.034]], 8));
    }
    basket(b, 0.07, 0.09, 0.62, '#b9763f', 0.2);
    basket(b, 0.18, 0.09, 0.62, '#d8344a', 0.2);
  }));
  place(2, (w) => stall(b, w, 4.4, () => {
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) log(b, [-0.16 + r * 0.02 + k * 0.045, 0.22 + r * 0.036, 0.02], [-0.16 + r * 0.02 + k * 0.045, 0.22 + r * 0.036, 0.17], 0.021, ['#8e2f2a', '#c9822f', '#3b2b33'][(r + k) % 3]);
    b.use('#a8442f', { vary: 0.03 }).move(0.07, 0.2, 0.09, () => b.lathe([[0.025, 0], [0.055, 0.035], [0.06, 0.05], [0.05, 0.05], [0, 0.02]], 9));
    b.use('#d79a3e', { vary: 0.03 }).move(0.155, 0.2, 0.09, () => b.lathe([[0.03, 0], [0.02, 0.03], [0.034, 0.07], [0.02, 0.1], [0, 0.11]], 8));
  }));
  // Une ruche de tronc creux et ses abeilles.
  b.move(0.64, 0, 0.14, () => {
    b.use(SKIN.high, { vary: 0.04, snow: 0.3 }).lathe([[0.075, -0.05], [0.07, 0.04], [0.068, 0.2]], 9, { smooth: false });
    b.use('#2b1a12', { snow: 0 }).move(0, 0.09, 0.066, () => b.ball(0.02, 0.014, 0.01, { detail: 0 }));
    b.move(0, 0.2, 0, () => { b.use(SKIN.mid, { snow: 1 }).lathe([[0.095, -0.012], [0.088, 0.02], [0, 0.05]], 8, { smooth: false }); b.move(0.01, 0.036, 0, () => pad(b, 0.055)); });
    for (let k = 0; k < 5; k++) b.use(HONEY, { snow: 0 }).move(Math.sin(k * 2.4) * 0.12, 0.12 + (k % 3) * 0.05, 0.04 + Math.cos(k * 2.4) * 0.08, () => b.ball(0.009, 0.008, 0.011, { detail: 0 }));
  });
  // Le mât, son fanion, et la monnaie enfilée qui court d'un étal à l'autre.
  pole(b, mast, [0, 1.46, -0.5], 0.028, SKIN.high, { around: 7, tip: 'none' });
  sash(b, 0, -0.5, 1.02, 0.042, 0.09, 6);
  pennon(b, [0, 1.44, -0.5], 0.34, 0.016, 0.42);
  for (const s of [-1, 1]) shells(b, [0, 1.38, -0.49], [s * 0.605, 0.675, 0.135], 0.14, 11, 0.027);
  // La balance : un fléau, deux plateaux, des coquillages contre un lingot.
  b.move(0.47, 0, 0.36, () => b.turn(0.55, () => {
    pole(b, [0, -0.2, 0], [0, 0.47, 0], 0.022, SKIN.mid, { around: 7 });
    for (const a of [0.5, 2.6, 4.7]) log(b, [Math.sin(a) * 0.09, 0.015, Math.cos(a) * 0.09], [0, 0.12, 0], 0.013);
    pole(b, [-0.2, 0.42, 0.028], [0.2, 0.46, 0.028], 0.013, CUT, { around: 6, both: true, bend: 0 });
    b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.44, 0.03, () => b.ball(0.03, 0.03, 0.022, { detail: 0 }));
    for (const [s, y] of [[-1, 0.42], [1, 0.455]]) {
      const [px, py] = [s * 0.185, y - 0.21];
      b.use(ROPE, { snow: 0 });
      for (let k = 0; k < 3; k++) b.tube([[px, y - 0.01, 0.028], [px + Math.cos(k * 2.1) * 0.066, py + 0.018, 0.028 + Math.sin(k * 2.1) * 0.066]], 0.004, 3);
      b.use('#c69753', { vary: 0.03 }).move(px, py, 0.028, () => b.lathe([[0, 0], [0.05, 0.004], [0.074, 0.02], [0.066, 0.022], [0, 0.012]], 9));
      for (let k = 0; k < 5; k++) b.use(s < 0 ? (k % 2 ? '#f0b9a0' : '#fff3df') : '#d9824a', { vary: 0.05 }).move(px + Math.cos(k * 1.26) * 0.03, py + 0.025, 0.028 + Math.sin(k * 1.26) * 0.03, () => b.ball(0.017, 0.013, 0.014, { detail: 0 }));
    }
  }));
  // Les bâtons de compte, entaillés, et leurs colliers.
  b.move(-0.25, 0, 0.62, () => b.turn(0.35, () => {
    for (const s of [-1, 1]) pole(b, [s * 0.11, -0.2, 0], [s * 0.11, 0.24, 0], 0.013, WOOD_DARK, { around: 5 });
    log(b, [-0.145, 0.22, 0], [0.145, 0.22, 0], 0.012);
    for (let k = 0; k < 4; k++) {
      if (k % 2) { shells(b, [-0.075 + k * 0.05, 0.215, 0.012], [-0.045 + k * 0.05, 0.215, 0.012], 0.11, 6, 0.013); continue; }
      b.use(CUT, { vary: 0.05, snow: 0.2 }).move(-0.075 + k * 0.05, 0.13, 0.016, () => b.box(0.024, 0.15, 0.012, { bevel: 0, middle: true }));
      for (let q = 0; q < 4; q++) b.use('#5a3422', { snow: 0 }).move(-0.075 + k * 0.05, 0.08 + q * 0.03, 0.0235, () => b.box(0.02, 0.007, 0.002, { bevel: 0, middle: true }));
    }
  }));
  // Les ballots de la caravane, la barre où attacher les bêtes.
  bale(b, -0.5, 0.018, 0.4, 0.5, 1.15, HIDE[1]);
  bale(b, -0.36, 0.018, 0.47, -0.4, 1.05, HIDE[0]);
  bale(b, -0.44, 0.155, 0.43, 0.15, 1.05, HIDE[2]);
  basket(b, 0.31, 0.55, 0.9, '#fff3df');
  return b.build();
};

const STAGED = { hearth, store, workshop, smelter, camp, barracks, tower, market } as const;

export const FOREST: Record<string, () => MeshData> = Object.fromEntries(Object.entries(STAGED).flatMap(([name, make]) => [[`make:${name}.forest0`, () => make(2)], [`site:${name}.forest0`, () => make(0)], [`site:${name}.forest1`, () => make(1)]]));
