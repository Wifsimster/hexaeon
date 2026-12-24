import { barrel, logs, STONE, WOOD, WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import { clamp, lerp, sub, unit, type Vec3 } from './lib/engine/math.ts';
import { Builder, mix, type MeshData, type Stuff } from './lib/engine/mesh.ts';
import { along, basket, BONE, cloth, collar, cover, CREAM, cream, crown, facing, firepit, ground, hanging, HEARTH_FIRE, heap, hoop, jar, ladder, motif, normal, over, pan, pennon, pole, ring, ROPE, size, TAU, team, totem, tuft, wattle, WHITE, type Spot } from './buildings.ts';

/**
 * Le même village, d'âge en âge, dans la prairie : le foyer, la hutte et la tour, du bronze (2) au stellaire (6).
 * Ce qui ne change jamais : la façade vers +z, le foyer à droite et le totem à gauche de la grande maison, la porte ronde et
 * l'auvent rayé de la hutte, le fanion de la tour, et le collier de toile en dents de scie, qui devient tuiles, ardoises, émail, anneau.
 */

// ------------------------------------------- outils, communs aux six époques

export type Flat = readonly [number, number];
export type Skin = Omit<Stuff, 'color'>;

export type Draw = (b: Builder) => void;
/** Un bâtiment en cinq pièces, posées dans cet ordre. Une version par terrain n'en remplace qu'une ou deux : `raise({ ...hall, base: stilts })`. */
export interface Craft {
  seed: number;
  /** L'ombre des creux, si elle n'est pas celle de tous. */
  ao?: number;
  /** Le sol et ce qui porte. */
  base: Draw;
  walls: Draw;
  roof: Draw;
  /** Ce qui dit le métier, ou qui l'on est. */
  trade: Draw;
  decor: Draw;
}
export const raise = (c: Craft) => (): MeshData => {
  const b = new Builder(c.seed);
  for (const draw of [c.base, c.walls, c.roof, c.trade, c.decor]) draw(b);
  return b.build(c.ao);
};

export const DARK = '#33231b';
export const LIME = '#f5e8cf';
export const BRONZE = '#c9853a';
export const GLASS = '#8ecbe0';
export const LAMP = '#e2a248';

/** Un rectangle vu de dessus, aux coins arrondis, dans le sens de `ring`. */
export const oblong = (w: number, d: number, r = 0.02, n = 1): Flat[] =>
  [0, 1, 2, 3].flatMap((q) => Array.from({ length: n + 1 }, (_, k): Flat => {
    const a = ((q + k / n) * Math.PI) / 2;
    return [(q < 2 ? 1 : -1) * (w / 2 - r) + Math.sin(a) * r, (q % 3 ? -1 : 1) * (d / 2 - r) + Math.cos(a) * r];
  }));
export const round = (r: number, n: number, spin = 0, rz = r): Flat[] => Array.from({ length: n }, (_, k): Flat => [Math.sin((k / n) * TAU + spin) * r, Math.cos((k / n) * TAU + spin) * rz]);
/** Un volume monté sur un contour : chaque rang dit de combien il déborde, et sa hauteur. */
export function loft(b: Builder, plan: readonly Flat[], rows: readonly Flat[], cap = true): void {
  const n = plan.length;
  const out = plan.map(([x, z], k): Flat => {
    const [a, c] = [plan[(k + n - 1) % n], plan[(k + 1) % n]];
    const [l, m] = [Math.hypot(x - a[0], z - a[1]), Math.hypot(c[0] - x, c[1] - z)];
    const [n1, n2]: Flat[] = [[(a[1] - z) / l, (x - a[0]) / l], [(z - c[1]) / m, (c[0] - x) / m]];
    const k2 = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    return [(n1[0] + n2[0]) / k2, (n1[1] + n2[1]) / k2];
  });
  const at = (k: number, [off, y]: Flat): Vec3 => [plan[k % n][0] + out[k % n][0] * off, y, plan[k % n][1] + out[k % n][1] * off];
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) b.face([at(k, rows[r - 1]), at(k + 1, rows[r - 1]), at(k + 1, rows[r]), at(k, rows[r])]);
  if (cap) b.face(plan.map((_, k) => at(k, rows[rows.length - 1])));
}
/** Le milieu de chaque mur d'un rectangle, tourné vers dehors : 0 devant, 1 à droite, 2 derrière, 3 à gauche. */
export const walls = (b: Builder, w: number, d: number, draw: (len: number, side: number) => void, which: readonly number[] = [0, 1, 2, 3]): void =>
  which.forEach((k) => b.turn((k * Math.PI) / 2, () => b.move(0, 0, (k % 2 ? w : d) / 2, () => draw(k % 2 ? d : w, k))));
/** Une plaque posée sur un mur : le devant et la tranche. */
export function plate(b: Builder, line: readonly Flat[], depth: number): void {
  b.face(line.map(([x, y]): Vec3 => [x, y, depth]));
  line.forEach(([x, y], k) => { const [u, v] = line[(k + 1) % line.length]; b.face([[x, y, depth], [x, y, 0], [u, v, 0], [u, v, depth]], 0.93); });
}
export const box = (w: number, h: number, x = 0, y = 0): Flat[] => [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]];
export const arch = (w: number, h: number, n = 6, x = 0, y = 0): Flat[] => [[x - w / 2, y], [x + w / 2, y], ...Array.from({ length: n + 1 }, (_, k): Flat => [x + (Math.cos((k / n) * Math.PI) * w) / 2, y + h - w / 2 + (Math.sin((k / n) * Math.PI) * w) / 2])];
/** Un disc coupé net au sol, comme la porte ronde ; `sink` : ce qu'il en manque, en part du rayon. */
export const disc = (r: number, sink = 0, n = 14): Flat[] => {
  const a = Math.asin(1 - sink);
  return Array.from({ length: n + 1 }, (_, k): Flat => { const t = -a + (k / n) * (Math.PI + a * 2); return [Math.cos(t) * r, Math.sin(t) * r + r * (1 - sink)]; });
};
/** Une barre droite de `a` à `c` ; `side` donne le sens de sa largeur. */
export const bar = (b: Builder, a: Vec3, c: Vec3, w: number, h = w, side: Vec3 = [0, 0, 0], bevel = 0): void => {
  const d = sub(c, a);
  const flat = Math.hypot(d[0], d[2]) > 1e-4;
  facing(b, along(a, c, 0.5), size(side) ? side : flat ? [d[2], 0, -d[0]] : [1, 0, 0], d, () => b.box(w, h, size(d), { bevel, middle: true }));
};
/** Une pièce de charpente à plat sur un mur. */
export function timber(b: Builder, x0: number, y0: number, x1: number, y1: number, t = 0.032, depth = 0.016): void {
  const l = Math.hypot(x1 - x0, y1 - y0);
  const [nx, ny] = [(-(y1 - y0) / l) * (t / 2), ((x1 - x0) / l) * (t / 2)];
  plate(b, [[x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], [x0 + nx, y0 + ny]], depth);
}

/** Les deux pans d'un toit dont le faîte suit x. `flare` creuse la pente, `dip` relève les bouts du faîte. */
export const slopes = (w: number, d: number, low: number, high: number, flare = 0, dip = 0): Spot[] =>
  [1, -1].map((s): Spot => (u, v) => { const q = u * 2 - 1; return [(s * q * w) / 2, lerp(low, high, v) - flare * Math.sin(v * Math.PI) + dip * q * q * v, ((s * d) / 2) * (1 - v)]; });
/** Les quatre pans d'un toit en pavillon, du carré `w` au carré `t`. */
export const pans = (w: number, t: number, low: number, high: number, flare = 0, d = w, td = t): Spot[] =>
  [0, 1, 2, 3].map((q): Spot => (u, v) => {
    const [half, out] = q % 2 ? [lerp(d, td, v) / 2, lerp(w, t, v) / 2] : [lerp(w, t, v) / 2, lerp(d, td, v) / 2];
    const x = (u * 2 - 1) * half;
    const y = lerp(low, high, v) - flare * Math.sin(v * Math.PI);
    return q === 0 ? [x, y, out] : q === 1 ? [out, y, -x] : q === 2 ? [-x, y, -out] : [-out, y, x];
  });
/** Tuiles, ardoises, bardeaux ou écailles, rang sur rang. `tip` : combien le bas est taillé en pointe ; `paint` choisit chacune. */
export function tiles(b: Builder, roof: Spot, o: { rows: number; wide: number; paint: (row: number, k: number, n: number) => void; tip?: number; thick?: number; closed?: boolean; under?: string; from?: number; to?: number }): void {
  const { rows, wide, paint, tip = 0, thick = 0.018, closed = false, under = '#4b352a', from = 0, to = 1 } = o;
  const [nu, nv] = closed ? (rows > 5 ? [12, 3] : [9, 2]) : [4, 3];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => roof(p / nu, lerp(from, to, q / nv)));
    b.use(under, { vary: 0, snow: 0 }).face(quad).face(quad.map(([x, y, z]): Vec3 => [x, y - 0.014, z]).reverse(), 0.85);
  }
  const step = (to - from) / rows;
  for (let k = 0; k < rows; k++) {
    const v = from + k * step;
    const top = Math.min(to, v + step * 1.25);
    let far = 0;
    for (let i = 0; i < 12; i++) far += size(sub(roof((i + 1) / 12, v + step * 0.3), roof(i / 12, v + step * 0.3)));
    const n = Math.max(closed ? 5 : 1, Math.round(far / wide));
    const shift = k % 2 ? 0.5 : 0;
    const fit = (u: number): number => (closed ? u : clamp(u, 0, 1));
    for (let i = 0; i < n + (closed || !shift ? 0 : 1); i++) {
      const [u0, u1] = [fit((i - shift + 0.03) / n), fit((i + 0.97 - shift) / n)];
      const cut = v + step * tip;
      const foot: Flat[] = tip ? [[u0, cut], [(u0 + u1) / 2, v], [u1, cut]] : [[u0, v], [u1, v]];
      const edge = foot.map(([u, w]) => over(roof, u, w, thick));
      const deep = foot.map(([u, w]) => over(roof, u, w, 0));
      paint(k, i, n);
      b.face([over(roof, u0, top, thick * 0.12), ...edge, over(roof, u1, top, thick * 0.12)]);
      paint(k, i, n);
      for (let e = 1; e < edge.length; e++) b.face([edge[e - 1], deep[e - 1], deep[e], edge[e]], 0.8);
    }
  }
}
/** Le collier du premier foyer, sur un pan de toit : une bande d'étoffe, un lé sur deux à la couleur du joueur, le bas en pointes. */
export function frieze(b: Builder, roof: Spot, v0: number, v1: number, n: number, lift = 0.05, point = 0.06, sway = 0): void {
  for (let i = 0; i < n; i++) {
    const [a, m, c] = [i / n, (i + 0.5) / n, (i + 1) / n];
    const quad = [over(roof, a, v0, lift), over(roof, c, v0, lift), over(roof, c, v1, lift * 0.8), over(roof, a, v1, lift * 0.8)];
    b.use(i % 2 ? CREAM : WHITE, { tint: i % 2 ? 0 : 1, vary: 0.02, snow: 0.6, sway }).face(quad).face([quad[0], over(roof, m, v0 - point, lift), quad[1]]);
  }
}
/** Des tuiles faîtières, de `from` à `to`. */
export function coping(b: Builder, path: (f: number) => Vec3, n: number, r: number, paint: (k: number) => void): void {
  for (let k = 0; k < n; k++) { paint(k); b.tube([path(k / n), path((k + 1.12) / n)], [r, r * 0.86], 6); }
}
/** Des pierres taillées en léger relief sur une surface ; `share` : la part que l'on dessine. */
export function blocks(b: Builder, wall: Spot, rows: number, wide: number, paint: (row: number, k: number) => void, o: { depth?: number; share?: number; closed?: boolean; gap?: number } = {}): void {
  const { depth = 0.012, share = 1, closed = false, gap = 0.035 } = o;
  for (let k = 0; k < rows; k++) {
    let far = 0;
    for (let i = 0; i < 12; i++) far += size(sub(wall((i + 1) / 12, (k + 0.5) / rows), wall(i / 12, (k + 0.5) / rows)));
    const n = Math.max(1, Math.round(far / wide));
    const shift = k % 2 ? 0.5 : 0;
    for (let i = 0; i < n + (closed || !shift ? 0 : 1); i++) {
      const j = closed ? 0 : (b.random() - 0.5) * 0.24;
      const [u0, u1] = [i - shift + (i ? j : 0), i + 1 - shift + (closed ? 0 : (b.random() - 0.5) * 0.24)].map((u) => (closed ? u / n : clamp(u / n, 0, 1)));
      if (u1 - u0 < 0.15 / n || b.random() > share) continue;
      const at = (f: number, lift: number): Vec3[] => {
        const [du, dv] = [(f * wide) / far, f / rows];
        return [over(wall, u0 + du, k / rows + dv, lift), over(wall, u1 - du, k / rows + dv, lift), over(wall, u1 - du, (k + 1) / rows - dv, lift), over(wall, u0 + du, (k + 1) / rows - dv, lift)];
      };
      const [low, high] = [at(gap, 0.0005), at(gap + 0.1, depth)];
      paint(k, i);
      b.face(high);
      paint(k, i);
      for (let e = 0; e < 4; e++) b.face([low[e], low[(e + 1) % 4], high[(e + 1) % 4], high[e]], e === 2 ? 1.05 : 0.92);
    }
  }
}
/** La peau d'un mur droit de largeur `w`, de `y0` à `y1`, en z = 0. */
export const sheer = (w: number, y0: number, y1: number, x = 0): Spot => pan([x - w / 2, y0, 0], [x + w / 2, y0, 0], [x + w / 2, y1, 0], [x - w / 2, y1, 0]);
/** Une tour ronde dont le rayon change avec la hauteur. */
export const drum = (r: (y: number) => number, y0: number, y1: number): Spot => (u, v) => { const y = lerp(y0, y1, v); return [Math.sin(u * TAU) * r(y), y, Math.cos(u * TAU) * r(y)]; };

/** Une fenêtre : cadre, vitre, croisillons. Le mur est en z = 0, l'appui en y = 0. */
export function sash(b: Builder, w: number, h: number, o: { frame?: string; lit?: boolean; round?: boolean; bars?: Flat; edge?: number; pane?: string } = {}): void {
  const { frame = WOOD_DARK, lit = false, round = false, bars = [1, 1], edge = 0.016, pane = lit ? LAMP : GLASS } = o;
  const line = (e: number): Flat[] => (round ? arch(w + e * 2, h + e * 2, 6, 0, -e) : box(w + e * 2, h + e * 2, 0, -e));
  b.use(frame, { vary: 0.03, snow: 0.2 });
  plate(b, line(edge), 0.014);
  b.use(pane, { glow: lit ? 2 : 1, snow: 0, vary: 0.02 }).face(line(0).map(([x, y]): Vec3 => [x, y, 0.017]));
  b.use(frame, { vary: 0.03, snow: 0.2 });
  for (let k = 1; k <= bars[0]; k++) { const x = -w / 2 + (k * w) / (bars[0] + 1); b.face(box(0.011, h - (round ? 0.012 : 0), x).map(([p, q]): Vec3 => [p, q, 0.022])); }
  for (let k = 1; k <= bars[1]; k++) b.face(box(w, 0.011, 0, (k * h) / (bars[1] + 1) - 0.005).map(([p, q]): Vec3 => [p, q, 0.022]));
}
/** La porte ronde, la même depuis la hutte : un cercle dans le mur, un battant à la couleur du joueur, un seuil. */
export function roundDoor(b: Builder, r: number, o: { frame: string; sill: string; metal?: string; leaf?: () => void; deep?: number; step?: number }): void {
  const { frame, sill, metal = BRONZE, leaf, deep = 0.034, step = 0.15 } = o;
  const lift = (r * 1.18 - r) * 0.8;
  b.use(frame, { vary: 0.03, snow: 0.3 }).move(0, -lift * 0.6, 0, () => plate(b, disc(r * 1.2, 0.2), deep));
  b.use(DARK, { snow: 0, vary: 0 }).move(0, lift * 0.5, deep, () => plate(b, disc(r * 1.02, 0.16), 0.004));
  b.move(0, lift * 0.5 + 0.004, deep + 0.004, () => {
    if (leaf) return leaf();
    b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.1 });
    plate(b, disc(r * 0.92, 0.14), 0.008);
    b.use(DARK, { snow: 0, vary: 0 });
    for (const x of [-0.45, 0, 0.45]) b.face(box(0.006, r * 1.55 * Math.sqrt(1 - x * x * 0.7), x * r, r * 0.12 + Math.abs(x) * r * 0.16).map(([p, q]): Vec3 => [p, q, 0.0105]));
    b.use(metal, { glow: 1, snow: 0, vary: 0.02 });
    for (const y of [0.55, 1.3]) plate(b, box(r * 1.35, r * 0.11, -r * 0.08, r * y), 0.013);
    b.move(r * 0.52, r * 0.92, 0.018, () => b.ball(r * 0.09, r * 0.09, r * 0.07, { detail: 0 }));
  });
  b.use(sill, { vary: 0.04, snow: 0.6 }).move(0, -0.1, step / 2, () => b.box(r * 2.3, 0.115, step, { bevel: 0.015 }));
}
/** L'auvent rayé de la hutte : `n` lés entre quatre coins, un lambrequin en pointes au bord. */
export function awning(b: Builder, w: number, back: readonly [y: number, z: number], front: readonly [y: number, z: number], n = 5, spread = 1.08, sag = 0.02): void {
  const roof = pan([(-w / 2) * spread, front[0], front[1]], [(w / 2) * spread, front[0], front[1]], [w / 2, back[0], back[1]], [-w / 2, back[0], back[1]], sag);
  const paint = (i: number): void => (i % 2 ? cream(b, 0.004) : team(b, 0.004));
  cloth(b, roof, n, 3, paint);
  for (let i = 0; i < n; i++) {
    const [p, q] = [roof(i / n, 0), roof((i + 1) / n, 0)];
    const tip: Vec3 = [(p[0] + q[0]) / 2, p[1] - 0.05, p[2] + 0.004];
    paint(i);
    b.face([p, tip, q]);
    paint(i);
    b.face([q, tip, p], 0.85);
  }
}
/** Quelques briques d'un autre ton sur un mur droit. */
export function bricks(b: Builder, w: number, y0: number, h: number, tones: readonly string[], share = 0.42, bw = 0.062, bh = 0.029): void {
  const rows = Math.floor(h / bh);
  const n = Math.max(1, Math.round(w / bw));
  for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
    if (b.random() > share) continue;
    const x = -w / 2 + ((i + 0.5 + (k % 2 ? 0.5 : 0)) * w) / n;
    if (x > w / 2 - (w / n) * 0.5) continue;
    b.use(tones[Math.floor(b.random() * tones.length)], { vary: 0.06, snow: 0.3 }).face(box((w / n) * 0.9, bh * 0.82, x, y0 + k * bh + bh * 0.1).map(([p, q]): Vec3 => [p, q, 0.004]));
  }
}
/** Des feuilles autour d'un cœur sombre. */
export function shrub(b: Builder, x: number, y: number, z: number, r: number, n = 14, low = '#5f8f3c', high = '#a4c95a', squash = 0.85): void {
  b.use(mix(low, '#2f4a24', 0.4), { vary: 0.03, snow: 0.6, sway: 0.01 }).move(x, y, z, () => b.ball(r * 0.8, r * 0.8 * squash, r * 0.8, { detail: r > 0.09 ? 1 : 0 }));
  for (let k = 0; k < n; k++) {
    const up = 1 - (1.5 * (k + 0.5)) / n;
    const a = k * 2.4;
    const f = Math.sqrt(1 - up * up);
    const out = unit([Math.cos(a) * f, up + 0.15, Math.sin(a) * f]);
    b.use(mix(low, high, clamp(0.5 + up * 0.55, 0, 1)), { vary: 0.09, snow: 0.9, sway: 0.02 }).leaf([x + out[0] * r * 0.72, y + out[1] * r * 0.72 * squash, z + out[2] * r * 0.72], out, r * 0.8, 1, 0.02, 0.4);
  }
}
/** Des fleurs piquées au-dessus d'un bac ou d'un massif. */
export const blooms = (b: Builder, n: number, at: (k: number) => Vec3, r: number, colors: readonly string[]): void => {
  for (let k = 0; k < n; k++) { const [x, y, z] = at(k); b.use(colors[k % colors.length], { vary: 0.05, sway: 0.02, snow: 0.6 }).move(x, y, z, () => b.ball(r, r * 0.8, r, { detail: 0 })); }
};
/** Redonne d'autres matières à ce qu'une fonction dessine ; la couleur du joueur ne change pas. */
export function recast(b: Builder, dye: (color: string, stuff: Skin) => readonly [string, Skin], draw: () => void): void {
  const use = b.use;
  b.use = (color, stuff = {}) => (stuff.tint ? use.call(b, color, stuff) : use.call(b, ...dye(color, stuff)));
  draw();
  b.use = use;
}
/** La même lumière, d'autres couleurs : du plus sombre au plus clair. */
export const graded = (dark: string, pale: string, extra: Skin = {}) => (color: string, stuff: Skin): readonly [string, Skin] => {
  const v = parseInt(color.slice(1), 16);
  const light = (((v >> 16) & 255) * 0.3 + ((v >> 8) & 255) * 0.6 + (v & 255) * 0.1) / 255;
  return [mix(dark, pale, clamp((light - 0.12) / 0.8, 0, 1)), { ...stuff, ...extra }];
};
export const slabs = (b: Builder, spots: ReadonlyArray<readonly [number, number, number]>, colors: readonly string[], y = 0.018): void => {
  spots.forEach(([x, z, r], k) => b.use(colors[k % colors.length], { vary: 0.05, snow: 0.8 }).move(x, y, z, () => b.lathe([[r, 0], [r * 0.9, 0.018], [0, 0.021]], 7, { smooth: false, rough: 0.09, spin: k })));
};

// ------------------------------------------------- bronze et fer (2)

/** Le vert-de-gris des bois peints : aucun joueur ne porte cette couleur. */
export const PATINA = '#3f8a78';
export const CLAYTILE = ['#a5593a', '#b8694a'] as const;

/** Une colonne peinte, plus large en haut, un anneau à la couleur du joueur. */
export function painted(b: Builder, h: number, r = 0.034): void {
  b.use('#a9a093', { vary: 0.04, snow: 0.5 }).lathe([[r * 1.5, -0.05], [r * 1.5, 0.025], [r * 1.1, 0.03]], 8, { smooth: false });
  b.use(PATINA, { vary: 0.02, snow: 0.1 }).lathe([[r * 0.86, 0.025], [r * 1.12, h - 0.075]], 8);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }).lathe([[r * 1.08, h * 0.6], [r * 1.24, h * 0.61], [r * 1.26, h * 0.7], [r * 1.12, h * 0.71]], 8);
  b.use(CREAM, { vary: 0.02, snow: 0.2 }).lathe([[r * 1.1, h - 0.08], [r * 1.6, h - 0.055], [r * 1.5, h - 0.03]], 8);
  b.use(WOOD_DARK, { snow: 0.2 }).move(0, h - 0.032, 0, () => b.box(r * 3.4, 0.032, r * 3.4, { bevel: 0 }));
}
/** Un bouclier de bronze repoussé, face à +z. */
export function bronzeShield(b: Builder, r: number, n = 14): void {
  b.pitch(Math.PI / 2, () => {
    b.use(mix(BRONZE, '#6b3d1c', 0.35), { glow: 1, vary: 0.02, snow: 0.1 }).lathe([[0, -0.006], [r, -0.004], [r * 1.02, 0.014], [r * 0.88, 0.022]], n);
    b.use('#e0a24c', { glow: 1, vary: 0.02, snow: 0.1 }).lathe([[r * 0.88, 0.016], [r * 0.62, 0.036], [r * 0.6, 0.03], [r * 0.3, 0.044]], n);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.1 }).lathe([[r * 0.6, 0.0385], [r * 0.32, 0.0475]], n);
    b.use('#f0bd68', { glow: 1, vary: 0, snow: 0.1 }).lathe([[r * 0.32, 0.04], [r * 0.26, 0.066], [0, 0.082]], 8);
    if (n > 10) for (let k = 0; k < 8; k++) b.turn((k * TAU) / 8, () => b.move(0, 0.03, r * 0.77, () => b.ball(r * 0.07, r * 0.06, r * 0.07, { detail: 0 })));
  });
}
/** Une tête de cheval sculptée au bout d'une planche de rive, tournée vers +x. */
export function prow(b: Builder, s = 1): void {
  b.size(s, s, s, () => {
    b.use(PATINA, { vary: 0.03, snow: 0.5 }).slab([[-0.02, -0.05], [0.03, -0.05], [0.045, 0.05], [0.085, 0.085], [0.135, 0.06], [0.15, 0.085], [0.09, 0.15], [0.035, 0.155], [-0.005, 0.1]], 0.03);
    b.use(CREAM, { vary: 0.03, snow: 0.5 }).slab([[-0.005, 0.1], [0.035, 0.155], [0.02, 0.19], [-0.03, 0.12], [-0.045, 0.02], [-0.02, -0.02]], 0.018);
    for (const q of [-1, 1]) b.use(BONE, { snow: 0 }).move(0.072, 0.115, q * 0.016, () => b.ball(0.011, 0.011, 0.006, { detail: 0 }));
  });
}

/** Le foyer du bronze : une grande halle de chaume, son porche à colonnes et son bouclier. */
export const hall: Craft = (() => {
  const [z0, w, d, eave, peak] = [-0.15, 0.86, 0.45, 0.53, 1.2];
  const [front, half] = [0.35, 0.235];
  return {
    seed: 3012,
    base: (b) => {
      ground(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 1), 6);
      b.move(0, 0, z0, () => {
        b.use('#8d8477', { vary: 0.02, snow: 0.6 });
        loft(b, oblong(w + 0.1, d + 0.1, 0.05), [[0, -0.3], [0, 0.06], [-0.015, 0.075]]);
        walls(b, w + 0.1, d + 0.1, (len) => blocks(b, sheer(len - 0.08, -0.05, 0.066), 1, 0.12, (_, k) => b.use(k % 3 ? '#b9b0a2' : '#a39a8c', { vary: 0.08, snow: 0.6 }), { depth: 0.014 }));
      });
      b.use('#a39a8c', { vary: 0.03, snow: 0.6 }).move(0, 0, 0.235, () => loft(b, oblong(0.6, 0.38, 0.04), [[0, -0.3], [0, 0.042], [-0.014, 0.055]]));
      b.use('#c3baab', { vary: 0.03, snow: 0.6 }).move(0, 0, 0.455, () => loft(b, oblong(0.34, 0.12, 0.03), [[0, -0.2], [0, 0.028], [-0.008, 0.034]]));
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        b.use(LIME, { vary: 0.015, snow: 0.2 });
        loft(b, oblong(w, d, 0.03), [[0, 0.07], [0, eave + 0.02]], false);
        walls(b, w, d, (len, side) => {
          b.use(PATINA, { vary: 0.02, snow: 0.1 });
          plate(b, box(len - 0.04, 0.05, 0, 0.075), 0.006);
          motif(b, (u) => [(u - 0.5) * (len - 0.06), 0.008], 0.127, 0.085, Math.round(len / 0.075), 0, 1);
          const n = side % 2 ? 4 : 7;
          for (let k = 0; k < n; k++) if (side || Math.abs(k - 3) > 1) pole(b, [(k / (n - 1) - 0.5) * len, 0.05, 0.002], [(k / (n - 1) - 0.5) * len, eave + 0.02, 0.002], 0.019, WOOD_DARK, { tip: 'none', around: 5, bend: 0.1 });
          if (side % 2) {
            // Le pignon : enduit clair, un soleil de bronze.
            b.use(LIME, { vary: 0.015, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave - 0.01], [len / 2, eave - 0.01], [0, peak - 0.06]], 0.03));
            b.use(WOOD, { vary: 0.05, snow: 0.2 });
            timber(b, -len / 2 - 0.02, eave + 0.01, len / 2 + 0.02, eave + 0.01, 0.036, 0.02);
            timber(b, 0, eave, 0, peak - 0.08, 0.03, 0.014);
            b.move(0, eave + 0.2, 0.012, () => bronzeShield(b, 0.07, 9));
          }
        });
      });
      // Le porche : quatre colonnes peintes, un fronton, le grand bouclier.
      for (const x of [-half, -0.1, 0.1, half]) b.move(x, 0.055, front, () => painted(b, 0.46));
      for (const x of [-half, half]) bar(b, [x, 0.53, front + 0.05], [x, 0.53, 0.05], 0.05, 0.05);
      b.use(WOOD, { vary: 0.03, snow: 0.3 }).move(0, 0.505, front, () => b.box(0.57, 0.055, 0.075, { bevel: 0.008 }));
      for (let k = 0; k < 9; k++) b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.1 }).move(-0.24 + k * 0.06, 0.513, front + 0.038, () => plate(b, box(0.05, 0.038), 0.006));
      b.move(0, 0.055, z0 + d / 2, () => roundDoor(b, 0.155, { frame: PATINA, sill: '#b9b0a2' }));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const roof = slopes(w + 0.15, d + 0.225, eave - 0.05, peak, 0.03, 0.055);
        for (const s of roof) {
          cover(b, s, { rows: 5, width: 0.128, u1: 0.998, thick: 0.036 });
          frieze(b, s, 0.58, 0.84, 11, 0.086, 0.075);
          b.use('#a9773a', { vary: 0.03, snow: 0.4 }).tube(Array.from({ length: 9 }, (_, k) => over(s, k / 8, 0.845, 0.074)), 0.011, 4);
        }
        // Le faîte de tuiles d'argile, ses chevaux aux deux bouts.
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.022, p[2]]; }, 13, 0.045, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
        for (const q of [-1, 1]) {
          for (const s of roof) {
            const u = s === roof[0] ? (q + 1) / 2 : (1 - q) / 2;
            b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.04, 0.3, 0.65, 1.03].map((v) => { const p = s(u, v); return [p[0] + q * 0.012, p[1] + 0.01, p[2]] as Vec3; }), 0.024, 4);
          }
          const p = roof[0]((q + 1) / 2, 1);
          b.move(p[0], p[1] + 0.05, 0, () => b.turn(q > 0 ? 0 : Math.PI, () => prow(b, 0.95)));
        }
        // La lanterne par où sort la fumée.
        b.move(0, peak + 0.01, 0, () => {
          for (const x of [-0.1, 0.1]) for (const z of [-0.045, 0.045]) b.use(WOOD_DARK, { snow: 0.3 }).move(x, -0.04, z, () => b.box(0.024, 0.13, 0.024, { bevel: 0 }));
          for (const s of slopes(0.34, 0.25, 0.07, 0.21, 0.008)) cover(b, s, { rows: 2, width: 0.11, u1: 0.998, thick: 0.03 });
          coping(b, (f) => [(f - 0.5) * 0.34, 0.222, 0], 4, 0.032, () => b.use(CLAYTILE[0], { vary: 0.06 }));
        });
        pennon(b, [0, peak + 0.21, 0], 0.4, 0.014, 0.36);
        b.use('#e0a24c', { glow: 1, snow: 0.2 }).move(0, peak + 0.6, 0, () => b.ball(0.022, 0.022, 0.022, { detail: 0 }));
      });
      b.use(LIME, { vary: 0.015, snow: 0.2 }).move(0, 0.558, front - 0.02, () => plate(b, [[-0.27, 0], [0.27, 0], [0, 0.325]], 0.03));
      b.move(0, 0, 0.13, () => b.turn(Math.PI / 2, () => {
        const roof = slopes(0.62, 0.68, 0.515, 0.94, 0.012);
        for (const s of roof) cover(b, s, { rows: 3, width: 0.11, u1: 0.998, thick: 0.034 });
        coping(b, (f) => [-0.31 + f * 0.5, 0.958, 0], 6, 0.036, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
        for (const s of roof) b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.05, 0.5, 1.03].map((v) => { const p = s(s === roof[0] ? 0 : 1, v); return [p[0] - 0.012, p[1] + 0.012, p[2]] as Vec3; }), 0.021, 4);
        b.move(-0.32, 0.965, 0, () => b.turn(Math.PI, () => prow(b, 0.8)));
      }));
    },
    trade: (b) => {
      b.move(0, 0.662, front + 0.01, () => bronzeShield(b, 0.092));
      b.move(-0.48, 0, 0.3, () => b.turn(-0.35, () => b.size(0.82, 1, 0.82, () => totem(b))));
      b.use('#a39a8c', { vary: 0.04, snow: 0.6 }).move(-0.48, 0, 0.3, () => b.lathe([[0.15, -0.2], [0.145, 0.03], [0.1, 0.045]], 11, { smooth: false }));
      firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.125, 0);
      // Les landiers de bronze, qui tiennent les bûches.
      for (const s of [-1, 1]) b.move(HEARTH_FIRE[0] + s * 0.11, 0, HEARTH_FIRE[2] + 0.01, () => {
        b.use('#e0a24c', { glow: 1, snow: 0.2 }).tube([[0, 0.0, 0.05], [0, 0.17, 0.03], [s * 0.035, 0.215, 0.03]], [0.014, 0.011, 0.007], 5);
        b.tube([[0, 0.09, 0.04], [0, 0.07, -0.1]], 0.009, 4);
        b.move(s * 0.045, 0.225, 0.03, () => b.ball(0.017, 0.017, 0.017, { detail: 0 }));
      });
    },
    decor: (b) => {
      jar(b, 0.52, 0.06, 1.05);
      jar(b, 0.585, -0.03, 0.8, '#d9b27a');
    },
  };
})();

// -------------------------------------------------------- médiéval (3)

export const TILE = ['#bb744c', '#c9875c', '#a6623f'] as const;
export const PLASTER = '#f3e4c6';
export const OAK = '#6a4631';
export const ASHLAR = ['#c9bda6', '#b6a98f', '#d6cbb4'] as const;

/** Le collier, en tuiles vernissées : un rang plein, puis des dents. `t` : le rang plein, toujours pair. */
export const glazed = (b: Builder, base: readonly string[], t: number) => (row: number, k: number): void => {
  const i = ((k % 4) + 4) % 4;
  const on = row === t + 1 ? 2 : row === t ? (i < 3 ? 1 : 2) : row === t - 1 ? (i === 1 || i === 2 ? 1 : 0) : row === t - 2 ? (i === 1 ? 1 : 0) : 0;
  b.use(on === 1 ? WHITE : on ? CREAM : base[Math.floor(b.random() * base.length)], { tint: on === 1 ? 1 : 0, vary: on ? 0.03 : 0.07, snow: 1 });
};
/** Le collier autour d'un cône : des rangs entiers, un de couleur, un clair. */
export const ringed = (b: Builder, base: readonly string[], team: readonly number[], pale: readonly number[]) => (row: number): void => {
  const on = team.includes(row);
  b.use(on ? WHITE : pale.includes(row) ? CREAM : base[Math.floor(b.random() * base.length)], { tint: on ? 1 : 0, vary: 0.05, snow: 1 });
};
/** Un pan de bois, en z = 0, de `y0` à `y1` : sablières, poteaux, croix ou décharges aux bouts, clefs peintes. */
export function framed(b: Builder, len: number, y0: number, y1: number, n: number, o: { t?: number; brace?: 'ends' | 'cross' | 'none'; skip?: readonly number[] } = {}): void {
  const { t = 0.03, brace = 'ends', skip = [] } = o;
  const x = (k: number): number => (k / n - 0.5) * (len - t);
  b.use(OAK, { vary: 0.07, snow: 0.2 });
  for (const y of [y0 + t / 2, y1 - t / 2]) timber(b, -len / 2, y, len / 2, y, t, 0.018);
  for (let k = 0; k <= n; k++) if (!skip.includes(k)) timber(b, x(k), y0, x(k), y1, t * 0.9, 0.016);
  for (let k = 0; k < n; k++) {
    if (brace === 'cross' && k % 2 === 0) { timber(b, x(k), y0 + t, x(k + 1), y1 - t, t * 0.75, 0.012); timber(b, x(k + 1), y0 + t, x(k), y1 - t, t * 0.75, 0.0135); }
    if (brace === 'ends' && (k === 0 || k === n - 1)) timber(b, k ? x(k) : x(1), y1 - t, k ? x(n) : x(0), y0 + t, t * 0.75, 0.012);
  }
}
/** Une échauguette : cul-de-lampe, fût de pierre, meurtrière, poivrière à la couleur du joueur. */
export function turret(b: Builder, r: number, y0: number, y1: number, high: number): void {
  b.use(ASHLAR[1], { vary: 0.03, snow: 0.3 }).lathe([[0.012, y0 - r * 1.5], [r * 0.45, y0 - r * 0.9], [r * 0.6, y0 - r * 0.85], [r * 0.9, y0 - r * 0.2], [r * 1.12, y0 - r * 0.1], [r * 1.12, y0 + 0.015], [r, y0 + 0.02]], 9);
  b.use(PLASTER, { vary: 0.02, snow: 0.2 }).lathe([[r, y0], [r, y1]], 8);
  b.use(OAK, { vary: 0.05, snow: 0.2 });
  for (const k of [6, 7, 0, 1]) b.turn(((k + 0.5) * TAU) / 8, () => b.move(0, 0, r * 0.97, () => timber(b, 0, y0 + 0.015, 0, y1, 0.018, 0.012)));
  for (const a of [0, 1.26, -1.26]) b.turn(a, () => b.move(0, (y0 + y1) / 2 - 0.045, r * 0.98, () => sash(b, 0.036, 0.09, { frame: OAK, lit: a === 0, round: true, bars: [0, 0], edge: 0.01 })));
  tiles(b, crown({ rx: r * 1.55, low: y1 - 0.02, high, belly: -0.07 }), { rows: 4, wide: 0.074, tip: 0.4, closed: true, paint: ringed(b, TILE, [0, 2, 3], [1]) });
  b.use('#d9a441', { glow: 1, snow: 0.3 }).move(0, high - 0.02, 0, () => b.lathe([[0.016, -0.02], [0.01, 0.03], [0.02, 0.045], [0, 0.11]], 6));
}

/** Le foyer médiéval : la halle a pris un étage à colombages, un beffroi et sa cloche. */
export const belfry: Craft = (() => {
  const [z0, w, d] = [-0.17, 0.84, 0.44];
  const [low, eave, peak] = [0.34, 0.63, 1.1];
  const [k0, kz, bell] = [0.3, 0.06, 1.3];
  return {
    seed: 3013,
    base: (b) => {
      ground(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 1), 4, '#b59a70');
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        b.use('#a2967f', { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.03), [[0.03, -0.3], [0.03, 0.05], [0, 0.075], [0, low]], false);
        walls(b, w, d, (len, side) => {
          blocks(b, sheer(len - 0.03, 0.075, low), 2, 0.155, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.06, snow: 0.3 }), { depth: 0.01, share: 0.7 });
          for (const x of side % 2 ? [0] : side ? [-0.22, 0.22] : [-0.3, 0.3]) b.move(x, 0.135, 0.008, () => sash(b, 0.085, 0.15, { frame: '#d9cdb5', round: true, lit: side === 0, bars: [1, 1] }));
        });
        // L'étage déborde sur ses corbeaux, entre deux sablières.
        const [w2, d2] = [w + 0.07, d + 0.07];
        b.use(PLASTER, { vary: 0.015, snow: 0.2 });
        loft(b, oblong(w2, d2, 0.015), [[-0.04, low - 0.012], [0, low], [0, eave + 0.02]], false);
        walls(b, w2, d2, (len, side) => {
          b.use(OAK, { vary: 0.07, snow: 0.2 });
          for (let k = 0; k < (side % 2 ? 3 : 6); k++) { const x = ((k + 0.5) / (side % 2 ? 3 : 6) - 0.5) * len; b.move(x, low - 0.055, -0.035, () => plate(b, box(0.03, 0.05), 0.045)); }
          framed(b, len, low, eave, side % 2 ? 4 : side ? 5 : 7, { brace: side % 2 ? 'cross' : 'ends', skip: side ? [] : [3, 4] });
          if (!(side % 2)) for (const x of [-0.26, 0.26]) b.move(x, low + 0.085, 0.004, () => {
            sash(b, 0.1, 0.12, { frame: OAK, lit: x < 0 && !side, bars: [2, 1] });
            if (side) return;
            b.use(WOOD, { vary: 0.05, snow: 0.4 }).move(0, -0.045, 0.035, () => b.box(0.14, 0.034, 0.05, { bevel: 0 }));
            for (let k = 0; k < 3; k++) b.use('#7fae4b', { sway: 0.02 }).move(-0.046 + k * 0.046, -0.006, 0.036, () => b.ball(0.026, 0.017, 0.019, { detail: 0 }));
            blooms(b, 4, (k) => [-0.052 + k * 0.035, 0.01 + (k % 2) * 0.006, 0.045], 0.013, ['#ff8fb0', '#ffffff', '#ffd9e4']);
          });
          if (side % 2) {
            b.use(PLASTER, { vary: 0.015, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave], [len / 2, eave], [0, peak - 0.05]], 0.03));
            b.use(OAK, { vary: 0.07, snow: 0.2 });
            timber(b, 0, eave, 0, peak - 0.08, 0.028, 0.016);
            timber(b, -len * 0.26, eave + 0.18, len * 0.26, eave + 0.18, 0.026, 0.014);
            for (const s of [-1, 1]) timber(b, s * len * 0.42, eave + 0.01, 0, eave + 0.17, 0.022, 0.012);
          }
        });
      });
      // Le beffroi, planté devant : la porte en bas, la cloche en haut.
      b.move(0, 0, kz, () => {
        b.use('#a2967f', { vary: 0.02, snow: 0.3 });
        loft(b, oblong(k0, k0, 0.025), [[0.045, -0.3], [0.04, 0.05], [0, 0.11], [0, bell], [0.035, bell + 0.03], [0.035, bell + 0.06], [-0.03, bell + 0.065]]);
        walls(b, k0, k0, (len, side) => {
          blocks(b, sheer(len - 0.02, side === 0 ? 0.42 : 0.7, bell), side === 0 ? 7 : 5, 0.13, (_, k) => b.use(ASHLAR[(k * 2 + side) % 3], { vary: 0.06, snow: 0.3 }), { depth: 0.01, share: side === 2 ? 0.35 : 0.6 });
          if (side % 2 === 0) b.move(0, 1.02, 0.008, () => sash(b, 0.07, 0.17, { frame: '#d9cdb5', round: true, lit: !side, bars: [1, 2] }));
          for (let k = 0; k < 3; k++) b.use(ASHLAR[2], { vary: 0.05, snow: 0.2 }).move((k - 1) * 0.1, bell - 0.04, 0, () => plate(b, [[-0.016, 0.0], [0.016, 0], [0.016, 0.05], [-0.016, 0.05]], 0.03));
        });
        // La chambre de la cloche, ouverte aux quatre vents.
        for (const x of [-1, 1]) for (const z of [-1, 1]) b.use(OAK, { vary: 0.05, snow: 0.3 }).move(x * 0.125, bell + 0.05, z * 0.125, () => b.box(0.036, 0.23, 0.036, { bevel: 0 }));
        walls(b, 0.286, 0.286, () => {
          b.use(OAK, { vary: 0.06, snow: 0.3 });
          timber(b, -0.143, bell + 0.26, 0.143, bell + 0.26, 0.036, 0.006);
          timber(b, -0.143, bell + 0.13, 0.143, bell + 0.13, 0.022, 0.004);
          for (const s of [-1, 1]) timber(b, s * 0.12, bell + 0.18, s * 0.06, bell + 0.25, 0.02, 0.002);
          for (const x of [-0.045, 0.045]) timber(b, x, bell + 0.05, x, bell + 0.13, 0.016, 0.002);
        });
        b.use('#d69a45', { glow: 1, snow: 0, vary: 0 }).move(0, bell + 0.11, 0, () => b.lathe([[0.072, 0], [0.066, 0.02], [0.048, 0.06], [0.043, 0.1], [0.02, 0.122], [0, 0.125]], 10));
        b.use('#8a5a24', { snow: 0 }).move(0, bell + 0.095, 0, () => b.ball(0.018, 0.022, 0.018, { detail: 0 }));
        // Deux longues bannières encadrent la porte.
        for (const s of [-1, 1]) b.move(s * 0.098, 0.93, k0 / 2 + 0.03, () => hanging(b, 0.08, 0.36));
        b.move(0, 0.055, k0 / 2 + 0.012, () => roundDoor(b, 0.125, { frame: '#d6cbb4', sill: '#b6a98f', metal: '#4a4542' }));
        for (let k = 0; k < 2; k++) b.use(ASHLAR[k], { vary: 0.04, snow: 0.6 }).move(0, -0.2, k0 / 2 + 0.11 + k * 0.035, () => b.box(0.34 + k * 0.08, 0.245 - k * 0.024, 0.2 + k * 0.05, { bevel: 0.012 }));
        for (const s of [-1, 1]) b.move(s * 0.185, 0.3, k0 / 2 + 0.03, () => {
          b.use('#4a4542', { snow: 0.3 }).tube([[-s * 0.03, 0.06, -0.03], [0, 0.075, 0.02]], 0.007, 4);
          b.use('#ffc46a', { glow: 2, snow: 0 }).move(0, 0.0, 0.02, () => b.box(0.034, 0.05, 0.034, { bevel: 0 }));
          b.use('#4a4542', { snow: 0.3 }).move(0, 0.05, 0.02, () => b.lathe([[0.032, 0], [0, 0.03]], 4, { smooth: false }));
        });
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        const roof = slopes(w + 0.18, d + 0.22, eave - 0.035, peak, 0.035, 0.03);
        for (const s of roof) tiles(b, s, { rows: 5, wide: 0.082, tip: 0.2, paint: glazed(b, TILE, 3) });
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 10, 0.032, () => b.use(TILE[2], { vary: 0.07 }));
        for (const s of roof) for (const u of [0, 1]) b.use(OAK, { vary: 0.03, snow: 0.6 }).tube([0, 0.35, 0.7, 1].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.002, p[2]] as Vec3; }), 0.019, 4);
        for (const q of [-1, 1]) b.use('#d9a441', { glow: 1, snow: 0.3 }).move(q * 0.5, peak + 0.045, 0, () => b.lathe([[0.02, 0], [0.012, 0.04], [0.024, 0.06], [0, 0.13]], 6));
        for (const q of [-1, 1]) b.move(q * 0.44, 0, d / 2 + 0.03, () => turret(b, 0.085, 0.36, 0.72, 1.18));
      });
      b.move(0, 0, kz, () => {
        const hat = pans(0.4, 0.012, bell + 0.25, bell + 0.68, 0.05);
        for (const s of hat) tiles(b, s, { rows: 4, wide: 0.07, tip: 0.36, paint: ringed(b, TILE, [0, 2, 3], [1]) });
        for (const s of hat) b.use('#c9b48a', { vary: 0.04, snow: 0.8 }).tube([0, 0.4, 0.75, 1].map((v) => over(s, 0, v, 0.012)), [0.014, 0.012, 0.01, 0.008], 4);
        pennon(b, [0, bell + 0.64, 0], 0.2, 0.011, 0.26);
      });
    },
    trade: (b) => {
      b.use(ASHLAR[1], { vary: 0.04, snow: 0.6 }).move(-0.47, 0, 0.32, () => b.lathe([[0.15, -0.2], [0.15, 0.035], [0.115, 0.04], [0.11, 0.075], [0.08, 0.08]], 8, { smooth: false }));
      b.move(-0.47, 0.05, 0.32, () => b.turn(-0.35, () => b.size(0.8, 0.95, 0.8, () => totem(b))));
      firepit(b, HEARTH_FIRE[0], HEARTH_FIRE[2], 0.115);
    },
    decor: (b) => {
      slabs(b, [[0.02, 0.5, 0.075], [-0.09, 0.56, 0.06], [0.1, 0.59, 0.07]], ASHLAR);
    },
  };
})();

// ------------------------------------------------------ industriel (4)

export const BRICK = '#ae6549';
export const KILN = ['#bf7757', '#9f573d', '#c08265', '#8f4f39'] as const;
export const DRESSED = '#efe2c8';
export const SLATE = ['#5b7189', '#6b8299', '#4f6379'] as const;
export const IRON = '#2c4a48';
export const COPPER = '#69b09a';

/** Des pierres claires aux angles d'un volume de brique, longues et courtes tour à tour. */
export function quoins(b: Builder, w: number, d: number, y0: number, y1: number, h = 0.055, s = 0.05): void {
  const n = Math.round((y1 - y0) / h);
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (let k = 0; k < n; k++) {
    const [p, q] = k % 2 ? [s * 1.5, s] : [s, s * 1.5];
    b.use(DRESSED, { vary: 0.03, snow: 0.3 }).move(x * (w / 2 - p / 2 + 0.008), y0 + (k * (y1 - y0)) / n, z * (d / 2 - q / 2 + 0.008), () => loft(b, oblong(p, q, 0.006), [[0, 0.002], [0, (y1 - y0) / n - 0.004]], false));
  }
}
/** Un cadran blanc cerclé de laiton, face à +z ; `hour` en tours. */
export function clock(b: Builder, r: number, hour = 0.42): void {
  const rim = (f: number): Flat[] => round(r * f, 16).map(([x, y]): Flat => [-x, y]);
  b.use('#d9a441', { glow: 1, snow: 0.1, vary: 0 });
  plate(b, rim(1), 0.016);
  b.use('#fff8e6', { snow: 0, vary: 0 }).face(rim(0.84).map(([x, y]): Vec3 => [x, y, 0.018]));
  b.use(IRON, { snow: 0, vary: 0 });
  for (let k = 0; k < 12; k++) b.roll((k * TAU) / 12, () => b.face(box(0.008, k % 3 ? 0.012 : 0.022, 0, r * 0.6).map(([x, y]): Vec3 => [x, y, 0.0195])));
  for (const [turn, l, t] of [[hour, 0.46, 0.014], [hour * 12, 0.68, 0.009]]) b.roll(-turn * TAU, () => b.face(box(t, r * l, 0, -r * 0.1).map(([x, y]): Vec3 => [x, y, 0.021])));
}
/** Une coque mince tendue sur une surface : dessus, dessous, chant. */
export function shell(b: Builder, skin: Spot, nu: number, nv: number, thick: number, out: (i: number, j: number) => void, under: (i: number, j: number) => void, rim: () => void = () => under(0, 0)): void {
  const grid = (lift: number): Vec3[][] => Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j) => (lift ? over(skin, i / nu, j / nv, lift) : skin(i / nu, j / nv))));
  const [top, low] = [grid(0), grid(-thick)];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    out(i, j);
    b.face([top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]]);
    under(i, j);
    b.face([low[i][j + 1], low[i + 1][j + 1], low[i + 1][j], low[i][j]]);
  }
  rim();
  for (let i = 0; i < nu; i++) { b.face([low[i][0], low[i + 1][0], top[i + 1][0], top[i][0]]); b.face([top[i][nv], top[i + 1][nv], low[i + 1][nv], low[i][nv]]); }
  for (let j = 0; j < nv; j++) { b.face([low[0][j + 1], low[0][j], top[0][j], top[0][j + 1]]); b.face([low[nu][j], low[nu][j + 1], top[nu][j + 1], top[nu][j]]); }
}
/** Une verrière en berceau, de `x0` à `x1`, sur ses arceaux de fonte. */
export function vault(b: Builder, x0: number, x1: number, y: number, r: number, ribs: number, lit = 0): void {
  const skin: Spot = (u, v) => { const a = (v - 0.5) * Math.PI; return [lerp(x0, x1, u), y + Math.cos(a) * r, -Math.sin(a) * r]; };
  for (let i = 0; i < ribs; i++) for (let j = 0; j < 5; j++) {
    const on = i === lit && j > 0 && j < 4;
    b.use(on ? LAMP : GLASS, { glow: on ? 2 : 1, snow: on ? 0 : 0.3, vary: 0.05 });
    b.face([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => skin(p / ribs, q / 5)));
  }
  for (const u of [0, 1]) { b.use(GLASS, { glow: 1, snow: 0, vary: 0.03 }); const fan = Array.from({ length: 6 }, (_, j) => skin(u, j / 5)); b.face(u ? fan : [...fan].reverse()); }
  b.use(IRON, { vary: 0.03, snow: 0.4 });
  for (let i = 0; i <= ribs; i++) b.tube(Array.from({ length: 6 }, (_, j) => over(skin, i / ribs, j / 5, 0.004)), 0.008, 4);
  for (const j of [0, 0.5, 1]) b.tube([over(skin, 0, j, 0.005), over(skin, 1, j, 0.005)], 0.009, 4);
}
/** Un bassin bas où brûle le feu du village, à la place du premier foyer. */
export function hearthstone(b: Builder, o: { wall: string; lip: string; wood?: string; skin?: Skin; around?: number }): void {
  const { wall, lip, wood = '#5d4230', skin = {}, around = 14 } = o;
  b.move(HEARTH_FIRE[0], 0, HEARTH_FIRE[2], () => {
    b.use(wall, { vary: 0.02, snow: 0.5, ...skin }).lathe([[0.14, -0.25], [0.14, 0.03], [0.125, 0.045]], around);
    b.use(lip, { vary: 0.02, snow: 0.5, ...skin }).lathe([[0.125, 0.042], [0.145, 0.047], [0.145, 0.066], [0.112, 0.07], [0.1, 0.03]], around);
    b.use('#4d4139', { snow: 0 }).lathe([[0.105, 0.032], [0, 0.04]], 10);
    for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.3; pole(b, [Math.cos(a) * 0.082, 0.04, Math.sin(a) * 0.082], [Math.cos(a) * -0.012, 0.15, Math.sin(a) * -0.012], 0.018, wood, { around: 5 }); }
  });
}
/** Un bec de gaz. */
export function gaslight(b: Builder, x: number, z: number, h = 0.36): void {
  b.move(x, 0, z, () => {
    b.use(IRON, { vary: 0.02, snow: 0.4 }).lathe([[0.03, -0.1], [0.028, 0.03], [0.014, 0.05], [0.01, h - 0.03], [0.026, h]], 7);
    b.use('#ffd083', { glow: 2, snow: 0, vary: 0 }).lathe([[0.02, h], [0.033, h + 0.055]], 5, { smooth: false });
    b.use(IRON, { snow: 0.5 }).lathe([[0.042, h + 0.052], [0.02, h + 0.082], [0.008, h + 0.088], [0, h + 0.105]], 6);
  });
}

/** L'hôtel de ville : brique et pierre, combles d'ardoise, horloge, verrière et cheminée. */
export const cityHall: Craft = (() => {
  const [z0, w, d, top] = [-0.17, 0.92, 0.46, 0.62];
  const [t, stage] = [0.29, 1.12];
  return {
    seed: 3014,
    base: (b) => {
      ground(b, (a) => 0.7 + 0.015 * Math.sin(a * 4 + 1), 3, '#b9a68c');
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        b.use(DRESSED, { vary: 0.02, snow: 0.5 });
        loft(b, oblong(w, d, 0.02), [[0.03, -0.3], [0.03, 0.06], [0.012, 0.08]], false);
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.015), [[0, 0.07], [0, top]], false);
        quoins(b, w, d, 0.08, top, 0.088, 0.054);
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(w, d, 0.015), [[0, 0.335], [0.016, 0.34], [0.016, 0.362], [0, 0.37]], false);
        loft(b, oblong(w, d, 0.015), [[0, top - 0.035], [0.02, top - 0.02], [0.02, top], [0.045, top + 0.018], [0.045, top + 0.034], [0, top + 0.04]]);
        walls(b, w, d, (len, side) => {
          bricks(b, len - 0.13, 0.085, top - 0.13, KILN, 0.17, 0.066, 0.031);
          const n = side % 2 ? 2 : side ? 4 : 5;
          for (let k = 0; k < n; k++) {
            if (!side && k === 2) continue;
            const x = ((k + 0.5) / n - 0.5) * (len - 0.12);
            for (const [y, h] of [[0.13, 0.155], [0.41, 0.135]]) b.move(x, y, 0.004, () => {
              sash(b, 0.076, h, { frame: DRESSED, lit: (k * 3 + side + (y > 0.3 ? 1 : 0)) % 4 === 0, round: y < 0.3, bars: [1, 1], edge: 0.017 });
              b.use(DRESSED, { vary: 0.02, snow: 0.6 }).move(0, -0.028, 0, () => plate(b, box(0.126, 0.016), 0.026));
            });
          }
        });
      });
      // La tour de l'horloge, à la place du beffroi.
      b.move(0, 0, 0.055, () => {
        b.use(DRESSED, { vary: 0.02, snow: 0.5 });
        loft(b, oblong(t, t, 0.015), [[0.03, -0.3], [0.03, 0.06], [0, 0.08]], false);
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(t, t, 0.015), [[0, 0.07], [0, stage]], false);
        quoins(b, t, t, 0.08, stage, 0.104, 0.045);
        walls(b, t, t, (len, side) => {
          if (side % 2) return void bricks(b, len - 0.13, 0.75, 0.34, KILN, 0.35);
          bricks(b, len - 0.12, 0.45, 0.62, KILN, 0.35);
          b.move(0, side ? 0.86 : 0.9, 0.004, () => sash(b, 0.085, 0.17, { frame: DRESSED, round: true, lit: !side, bars: [1, 2], edge: 0.018 }));
        });
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(t, t, 0.015), [[0, stage - 0.03], [0.025, stage - 0.01], [0.025, stage + 0.015], [0.004, stage + 0.025], [0.004, stage + 0.25], [0.04, stage + 0.275], [0.04, stage + 0.295], [0, stage + 0.3]]);
        walls(b, t + 0.008, t + 0.008, () => b.move(0, stage + 0.138, 0, () => clock(b, 0.098)));
        // L'entrée : la porte ronde, sa marquise de fonte et de verre, deux bannières.
        b.move(0, 0.075, t / 2 + 0.006, () => roundDoor(b, 0.12, { frame: DRESSED, sill: DRESSED, metal: '#d9a441' }));
        for (let k = 0; k < 2; k++) b.use(DRESSED, { vary: 0.02, snow: 0.6 }).move(0, -0.2, t / 2 + 0.09 + k * 0.03, () => loft(b, oblong(0.36 + k * 0.08, 0.2 + k * 0.05, 0.02), [[0, 0], [0, 0.255 - k * 0.026], [-0.008, 0.263 - k * 0.026]]));
        const canopy = pan([-0.2, 0.375, 0.35], [0.2, 0.375, 0.35], [0.165, 0.45, 0.14], [-0.165, 0.45, 0.14]);
        cloth(b, canopy, 5, 2, () => b.use(GLASS, { glow: 1, snow: 0.4, vary: 0.05 }), 0.008);
        b.use(IRON, { vary: 0.02, snow: 0.4 });
        for (let k = 0; k <= 5; k++) b.tube([over(canopy, k / 5, 0, 0.004), over(canopy, k / 5, 1, 0.004)], 0.007, 4);
        b.tube([over(canopy, 0, 0, 0.004), over(canopy, 1, 0, 0.004)], 0.011, 5);
        for (let k = 0; k < 7; k++) b.move(-0.18 + k * 0.06, 0.345, 0.352, () => plate(b, [[-0.019, 0.025], [0, 0], [0.019, 0.025]], 0.005));
        for (const s of [-1, 1]) b.tube([[s * 0.15, 0.24, 0.145], [s * 0.165, 0.27, 0.23], [s * 0.18, 0.365, 0.33]], 0.009, 4);
        for (const s of [-1, 1]) b.move(s * 0.093, 0.84, t / 2 + 0.03, () => hanging(b, 0.075, 0.3));
      });
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        // Les combles : quatre pans raides, le collier en ardoises émaillées, des œils-de-bœuf.
        for (const s of pans(w + 0.05, w - 0.15, top + 0.03, top + 0.27, 0.02, d + 0.05, d - 0.15)) {
          tiles(b, s, { rows: 6, wide: 0.078, thick: 0.013, under: '#35424f', paint: glazed(b, SLATE, 4) });
          b.use(COPPER, { vary: 0.04, snow: 0.6 }).tube([0, 0.5, 1].map((v) => over(s, 0, v, 0.008)), 0.014, 5);
        }
        b.use(COPPER, { vary: 0.03, snow: 0.8 });
        loft(b, oblong(w - 0.15, d - 0.15, 0.01), [[0.018, top + 0.262], [0.018, top + 0.285], [0, top + 0.292]]);
        for (const x of [-0.31, 0.31]) b.move(x, top + 0.06, d / 2 - 0.012, () => {
          b.use(DRESSED, { vary: 0.02, snow: 0.6 }).move(0, 0, -0.08, () => plate(b, arch(0.13, 0.16), 0.1));
          b.use(DARK, { snow: 0, vary: 0 }).move(0, 0.052, 0.021, () => b.face(disc(0.04, 0, 12).map(([p, q]): Vec3 => [p, q, 0])));
          b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.058, 0.0225, () => b.face(disc(0.033, 0, 12).map(([p, q]): Vec3 => [p, q, 0])));
        });
        for (const s of [-1, 1]) vault(b, s < 0 ? -0.37 : 0.14, s < 0 ? -0.14 : 0.37, top + 0.288, 0.105, 3, s < 0 ? 1 : 2);
        // La cheminée de la chaufferie, ronde, cerclée de clair.
        b.move(0.33, 0, -d / 2 - 0.02, () => {
          b.use(BRICK, { vary: 0.02, snow: 0.2 }).lathe([[0.075, -0.3], [0.072, 0.4], [0.05, 1.42]], 10, { smooth: false });
          b.use(DRESSED, { vary: 0.02, snow: 0.6 }).lathe([[0.055, 1.4], [0.068, 1.42], [0.068, 1.45], [0.056, 1.47], [0.056, 1.5], [0.036, 1.5], [0.036, 1.42]], 10);
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).lathe([[0.0545, 1.24], [0.0615, 1.245], [0.0595, 1.32], [0.0515, 1.325]], 10);
          b.use(DRESSED, { vary: 0, snow: 0.2 }).lathe([[0.055, 1.2], [0.0625, 1.205], [0.0615, 1.23], [0.0545, 1.235]], 10);
          b.use('#2a2320', { snow: 0 }).lathe([[0.037, 1.46], [0, 1.461]], 8);
        });
      });
      b.move(0, 0, 0.055, () => {
        b.use(COPPER, { vary: 0.035, snow: 0.8 });
        loft(b, oblong(t, t, 0.02), [[0.022, stage + 0.297], [0.012, stage + 0.33], [-0.012, stage + 0.4], [-0.05, stage + 0.45], [-0.085, stage + 0.475], [-0.095, stage + 0.51]]);
        for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.use(DRESSED, { vary: 0.02, snow: 0.6 }).move(x * 0.15, stage + 0.297, z * 0.15, () => b.lathe([[0.022, 0], [0.014, 0.03], [0.024, 0.05], [0, 0.085]], 6));
        for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.use(IRON, { snow: 0.3 }).move(x * 0.036, stage + 0.505, z * 0.036, () => b.box(0.011, 0.075, 0.011, { bevel: 0 }));
        b.use('#ffd083', { glow: 2, snow: 0, vary: 0 }).move(0, stage + 0.51, 0, () => b.box(0.045, 0.062, 0.045, { bevel: 0 }));
        b.use(COPPER, { vary: 0.03, snow: 0.8 }).move(0, stage + 0.578, 0, () => b.lathe([[0.066, 0], [0.05, 0.03], [0.02, 0.052], [0.008, 0.09], [0, 0.092]], 9));
        pennon(b, [0, stage + 0.64, 0], 0.35, 0.01, 0.34);
      });
    },
    trade: (b) => {
      // Le totem, coulé en bronze sur son socle.
      b.move(-0.47, 0, 0.32, () => {
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        loft(b, round(0.14, 8, TAU / 16), [[0.012, -0.25], [0.012, 0.03], [-0.02, 0.045], [-0.02, 0.09], [-0.03, 0.1]]);
        recast(b, graded('#5f3a1f', '#e8b465', { glow: 1 }), () => b.move(0, 0.09, 0, () => b.turn(-0.35, () => b.size(0.78, 0.9, 0.78, () => totem(b)))));
      });
      hearthstone(b, { wall: BRICK, lip: DRESSED, around: 12 });
    },
    decor: (b) => {
      for (const [x, z] of [[0.235, 0.53], [-0.235, 0.53]]) gaslight(b, x, z);
      slabs(b, [[0, 0.52, 0.07], [0.02, 0.63, 0.075]], ['#d8cab0', '#cbbca2']);
      for (const [x, z, r] of [[-0.36, 0.13, 0.06], [0.36, 0.13, 0.06], [0.25, 0.115, 0.05], [-0.25, 0.115, 0.05]]) shrub(b, x, 0.05, z, r, 9);
    },
  };
})();

// -------------------------------------------------------- atomique (5)

export const SHELLAC = '#fbf1dd';
export const MINT = '#8fd3c0';
export const MUSTARD = '#dba63a';
export const TEAK = '#b0753f';
export const CHROME = '#c3ccd0';
export const TERRAZZO = '#e2d6bd';
export const SEA = '#6fc4cf';

/** Une dalle claire bordée d'herbe, puis le talus. */
export function plaza(b: Builder, reach: (a: number) => number, stone: string, grass: string, tufts = 7, lawn = 0.8): void {
  const n = 28;
  const at = (k: number, f: number, y: number): Vec3 => { const a = (k / n) * TAU; const r = reach(a) * f; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0, 0.034, stone], [0.35, 0.034, stone], [0.6, 0.032, mix(stone, '#ffffff', 0.12)], [lawn, 0.03, stone], [lawn + 0.012, 0.016, mix(stone, '#8a7a60', 0.4)], [0.95, 0.012, grass], [1, -0.03, mix(grass, '#5d6b30', 0.4)], [0.985, -0.3, '#7c5f40']];
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) {
    const quad = [at(k, rows[r][0], rows[r][1]), at(k + 1, rows[r][0], rows[r][1]), at(k + 1, rows[r - 1][0], rows[r - 1][1]), at(k, rows[r - 1][0], rows[r - 1][1])];
    b.use(rows[r][2], { vary: 0.02, snow: 0.8 }).face(r === 1 ? quad.slice(0, 3) : quad);
  }
  for (let k = 0; k < tufts; k++) tuft(b, at((k + b.random() * 0.8) * (n / tufts), 0.92, 0));
}
/** Une étoile de fil et de boules, comme on en mettait sur les enseignes. */
export function starburst(b: Builder, r: number, n = 14): void {
  b.use('#ffd98a', { glow: 2, snow: 0, vary: 0 }).ball(r * 0.26, r * 0.26, r * 0.26, { detail: 1 });
  for (let k = 0; k < n; k++) {
    const y = 1 - ((k + 0.5) / n) * 2;
    const [a, f] = [k * 2.4, Math.sqrt(1 - y * y)];
    const l = r * (k % 2 ? 0.78 : 1);
    const tip: Vec3 = [Math.cos(a) * f * l, y * l, Math.sin(a) * f * l];
    b.use(CHROME, { glow: 1, snow: 0.2 }).tube([[0, 0, 0], tip], r * 0.03, 3);
    b.use(k % 3 ? SHELLAC : WHITE, { tint: k % 3 ? 0 : 1, vary: 0, snow: 0.3 }).move(...tip, () => b.ball(r * 0.09, r * 0.09, r * 0.09, { detail: 0 }));
  }
}
/** Un agave, tout en lames. */
export const agave = (b: Builder, x: number, y: number, z: number, s: number, n = 11): void => {
  for (let k = 0; k < n; k++) { const a = k * 2.4; const up = 0.45 + (k / n) * 1.6; b.use(k % 2 ? '#7fae86' : '#9cc79a', { vary: 0.06, snow: 0.7, sway: 0.01 }).blade([x, y, z], [Math.cos(a), up, Math.sin(a)], s * (1 - k * 0.02), s * 0.3, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.85 + (k / n) * 0.2, 0.01, s * 0.12); }
};

/** Le centre communal : un tambour de verre, une soucoupe, une coupole, et l'auvent en aile. */
export const civicCentre: Craft = (() => {
  const [z0, rx, rz] = [-0.15, 0.45, 0.37];
  return {
    seed: 3015,
    base: (b) => {
      plaza(b, (a) => 0.71 + 0.01 * Math.sin(a * 3), TERRAZZO, '#93b24d', 8);
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        b.size(rx, 1, rz, () => {
          b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).lathe([[1.1, -0.2], [1.1, 0.06], [1.07, 0.075], [0, 0.08]], 26);
          b.use(SEA, { glow: 1, snow: 0, vary: 0 }).lathe([[0.96, 0.075], [1.0, 0.58]], 26, { smooth: false });
        });
        // Des panneaux de teck, de menthe et de verre éclairé entre des ailettes blanches.
        const n = 20;
        for (let k = 0; k < n; k++) {
          const [u0, u1] = [k / n, (k + 1) / n];
          const wall = (u: number, y: number): Vec3 => { const f = 0.985 + (y - 0.075) * 0.1; return [Math.sin(u * TAU) * rx * f, y, Math.cos(u * TAU) * rz * f]; };
          const kind = Math.abs(k - 9.5) > 7.6 ? 0 : [1, 2, 0, 3, 1, 0, 2][k % 7];
          if (kind) b.use([SEA, TEAK, MINT, LAMP][kind], { vary: 0.04, snow: 0, glow: kind === 3 ? 2 : 0 }).face([wall(u0, 0.08), wall(u1, 0.08), wall(u1, 0.58), wall(u0, 0.58)]);
          else b.use(SHELLAC, { vary: 0, snow: 0.2 }).face([wall(u0, 0.36), wall(u1, 0.36), wall(u1, 0.375), wall(u0, 0.375)].map(([x, y, z]): Vec3 => [x * 1.006, y, z * 1.006]));
          const [p, q] = [wall(u0, 0.07), wall(u0, 0.6)];
          b.use(SHELLAC, { vary: 0.01, snow: 0.3 });
          bar(b, p, [q[0] * 1.045, q[1], q[2] * 1.045], 0.016, 0.034, [p[2] / rz, 0, -p[0] / rx]);
        }
      });
      b.move(0, 0.078, z0 + rz + 0.012, () => roundDoor(b, 0.13, { frame: SHELLAC, sill: SHELLAC, leaf: () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
        plate(b, disc(0.12, 0.14), 0.008);
        b.use(SHELLAC, { vary: 0, snow: 0 }).move(0, 0.055, 0.008, () => plate(b, disc(0.052, 0, 12), 0.006));
        b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.066, 0.016, () => b.face(disc(0.041, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
      } }));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        // La soucoupe, et le collier peint en rayons.
        const dish: Spot = (u, v) => { const f = lerp(1.24, 0.5, v); return [Math.sin(u * TAU) * rx * f, 0.645 + 0.115 * Math.sin((v * Math.PI) / 2), Math.cos(u * TAU) * rz * f]; };
        b.size(rx, 1, rz, () => {
          b.use(mix(SHELLAC, '#c9b48c', 0.35), { vary: 0, snow: 0 }).lathe([[0.9, 0.56], [1.2, 0.61]], 28);
          b.use(SHELLAC, { vary: 0, snow: 0.9 }).lathe([[1.2, 0.61], [1.25, 0.622], [1.25, 0.636], [1.23, 0.646], [0.88, 0.712], [0.5, 0.76]], 28);
        });
        frieze(b, dish, 0.24, 0.94, 22, 0.012, 0.2);
        // La coupole, ses hublots.
        b.move(0, 0.08, 0, () => b.size(1.06, 1.06, 0.92, () => {
          b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).lathe([[0.232, 0.66], [0.232, 0.735], [0.246, 0.742], [0.246, 0.755], [0.225, 0.762]], 22);
          b.use(MINT, { vary: 0.01, snow: 0.9 }).lathe([[0.226, 0.755], [0.215, 0.82], [0.178, 0.89], [0.112, 0.94], [0.05, 0.96], [0, 0.965]], 22);
          for (let k = 0; k < 11; k++) b.turn((k * TAU) / 11, () => b.move(0, 0.678, 0.23, () => { b.use(k % 2 ? LAMP : SEA, { glow: k % 2 ? 2 : 1, snow: 0, vary: 0 }); plate(b, disc(0.023, 0, 9), 0.006); }));
        }));
        b.use(CHROME, { glow: 1, snow: 0.3 }).move(0, 1.09, 0, () => b.lathe([[0.05, 0], [0.012, 0.03], [0.008, 0.12], [0, 0.12]], 8));
      });
      // L'auvent : une aile qui s'ouvre au-dessus de l'entrée.
      const wing: Spot = (u, v) => { const q = u * 2 - 1; const f = Math.abs(q); return [q * 0.52, 0.48 + 0.6 * f ** 1.8 + (1 - v) * 0.05 * (1 - f), lerp(0.55 - 0.3 * f ** 1.6, 0.13 - 0.02 * f, v)]; };
      shell(b, wing, 12, 2, 0.026, (i) => (i % 4 === 1 || i % 4 === 2 ? cream(b, 0) : team(b, 0)), () => b.use(TEAK, { vary: 0.05, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.8 }));
      for (const s of [-1, 1]) for (const q of [-1, 1]) b.use(SHELLAC, { vary: 0.01, snow: 0.2 }).tube([[s * 0.2, 0.0, 0.42], [s * (0.2 + q * 0.055), 0.535 + (q > 0 ? 0.03 : -0.02), 0.42]], [0.009, 0.014], 5);
    },
    trade: (b) => {
      // L'enseigne : une voile blanche, trois pastilles, une étoile.
      b.move(0.42, 0, 0.02, () => b.turn(0.25, () => {
        b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).slab([[-0.055, -0.2], [0.075, -0.2], [0.04, 0.9], [0.012, 1.62], [-0.012, 1.62], [-0.02, 0.9]], 0.03);
        for (const [y, r, c] of [[1.32, 0.085, ''], [1.12, 0.07, MINT], [0.95, 0.058, MUSTARD]] as const) for (const side of [0, Math.PI]) b.turn(side, () => b.move(side ? -0.02 : 0.02, y - r, 0.017, () => {
          b.use(c || WHITE, { tint: c ? 0 : 1, vary: 0, snow: 0.2 });
          plate(b, disc(r, 0, 14), 0.02);
          b.use(SHELLAC, { vary: 0, snow: 0 }).move(0, r * 0.5, 0.0215, () => b.face(disc(r * 0.5, 0, 10).map(([x, q]): Vec3 => [x, q, 0])));
        }));
        b.move(0, 1.72, 0, () => starburst(b, 0.17));
      }));
      // Le totem, émaillé.
      b.move(-0.47, 0, 0.31, () => {
        b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).lathe([[0.15, -0.2], [0.15, 0.05], [0.13, 0.065], [0, 0.068]], 18);
        recast(b, graded('#1f6a68', '#fff6e2'), () => b.move(0, 0.06, 0, () => b.turn(-0.35, () => b.size(0.78, 0.9, 0.78, () => totem(b)))));
      });
      hearthstone(b, { wall: SHELLAC, lip: MINT, around: 18 });
    },
    decor: (b) => {
      // Des agaves devant la baie, un banc.
      for (const [x, z, s] of [[-0.24, 0.36, 0.11], [-0.18, 0.44, 0.08]]) agave(b, x, 0.03, z, s);
      b.move(0.2, 0, 0.56, () => b.turn(0.35, () => {
        b.use(TEAK, { vary: 0.04, snow: 0.5 }).move(0, 0.075, 0, () => b.box(0.17, 0.016, 0.05, { bevel: 0.004 }));
        b.use(CHROME, { snow: 0.2 });
        for (const s of [-1, 1]) b.tube([[s * 0.06, 0.02, 0.012], [s * 0.06, 0.077, -0.012]], 0.005, 4);
      }));
    },
  };
})();

// ------------------------------------------------------- stellaire (6)

export const CERAMIC = '#f8f1e6';
export const BLUSH = '#ecd9c6';
export const HONEY = '#cf9a5f';
export const GOLD = '#e2b560';
export const AQUA = '#a4e6dd';
export const AMBER = '#f2b45c';
export const LEAF = ['#5f9a45', '#b7d866'] as const;

/** Un pétale de coque : `turn` en tours, `span` la largeur au pied en tours, `line` donne le rayon et la hauteur. */
export const petal = (turn: number, span: number, line: (v: number) => Flat, slim = (v: number): number => 1 - v ** 2.4 * 0.9): Spot => (u, w) => {
  const v = Math.max(0, w);
  const [r, y] = line(v);
  const a = (turn + (u - 0.5) * span * slim(v)) * TAU;
  return [Math.sin(a) * r, y, Math.cos(a) * r];
};
export const ceramic = (b: Builder, color: string = CERAMIC): void => void b.use(color, { vary: 0.012, snow: 0.8 });
export const honey = (b: Builder): void => void b.use(HONEY, { vary: 0.05, snow: 0.1 });
/** L'anneau qui flotte : le collier du premier foyer, détaché du toit. */
export function halo(b: Builder, r: number, h: number, n: number, teeth = true): void {
  const at = (u: number, f: number, y: number): Vec3 => [Math.sin(u * TAU) * r * f, y, Math.cos(u * TAU) * r * f];
  for (let i = 0; i < n; i++) {
    const [a, m, c] = [i / n, (i + 0.5) / n, (i + 1) / n];
    const paint = (): void => void (i % 2 ? b.use(CREAM, { vary: 0.01, snow: 0.5 }) : b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.5 }));
    paint();
    b.face([at(a, 1.04, 0), at(c, 1.04, 0), at(c, 0.99, h), at(a, 0.99, h)]);
    if (teeth) b.face([at(a, 1.04, 0), at(m, 1.055, -h * 0.75), at(c, 1.04, 0)]).face([at(c, 1.03, 0), at(m, 1.045, -h * 0.75), at(a, 1.03, 0)]);
    paint();
    b.face([at(a, 0.99, h), at(c, 0.99, h), at(c, 0.9, h * 0.86), at(a, 0.9, h * 0.86)]);
    honey(b);
    b.face([at(c, 0.9, 0), at(a, 0.9, 0), at(a, 0.9, h * 0.86), at(c, 0.9, h * 0.86)]);
    b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).face([at(c, 1.04, 0), at(a, 1.04, 0), at(a, 0.9, 0), at(c, 0.9, 0)]);
  }
  b.use(GOLD, { glow: 1, snow: 0.4, vary: 0 }).tube(Array.from({ length: n + 1 }, (_, k) => at(k / n, 0.99, h)), 0.008, 4);
}
/** Le feuillage d'un arbre, en boules. */
export function crownOf(b: Builder, lobes: ReadonlyArray<readonly [number, number, number, number]>, n: number, s = 0.11): void {
  for (const [x, y, z, r] of lobes) b.use('#4f7f3c', { vary: 0.03, sway: 0.03, snow: 0.6 }).move(x, y, z, () => b.ball(r * 0.84, r * 0.74, r * 0.84, { detail: 1, under: 0.7 }));
  const area = lobes.reduce((t, l) => t + l[3] ** 2, 0);
  const [low, high] = [Math.min(...lobes.map((l) => l[1] - l[3])), Math.max(...lobes.map((l) => l[1] + l[3]))];
  for (const lobe of lobes) {
    const [x, y, z, r] = lobe;
    for (let k = 0; k < (n * r * r) / area; k++) {
      const up = 1 - 1.6 * b.random();
      const a = b.random() * TAU;
      const f = Math.sqrt(1 - up * up);
      const p: Vec3 = [x + Math.cos(a) * f * r * 0.9, y + up * r * 0.8, z + Math.sin(a) * f * r * 0.9];
      if (lobes.some((q) => q !== lobe && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < q[3] * 0.72)) continue;
      const h = (p[1] - low) / (high - low);
      b.use(mix(LEAF[0], LEAF[1], h), { vary: 0.09, snow: 0.9 }).leaf(p, unit([Math.cos(a) * f, up + 0.2, Math.sin(a) * f]), s * (0.8 + b.random() * 0.4), 0.8 + h * 0.25, 0.04);
    }
  }
}

/** Le jardin d'hiver : cinq pétales de céramique doublés de bois, du verre entre eux, l'arbre dedans, l'anneau autour. */
export const arboretum: Craft = (() => {
  const z0 = -0.12;
  return {
    seed: 3016,
    base: (b) => {
      plaza(b, (a) => 0.71 + 0.012 * Math.sin(a * 5), '#ede3d3', '#8fb552', 8, 0.84);
    },
    walls: (b) => {
      b.move(0, 0, z0, () => {
        ceramic(b);
        b.lathe([[0.54, -0.2], [0.54, 0.06], [0.52, 0.078], [0.5, 0.078], [0.49, 0.06]], 30);
        b.use('#7a5a3d', { snow: 0.8 }).lathe([[0.5, 0.066], [0.43, 0.066]], 24);
        for (let k = 0; k < 26; k++) { const u = (k + 0.5) / 26; if (Math.abs(((u + 0.5) % 1) - 0.5) > 0.075) shrub(b, Math.sin(u * TAU) * 0.465, 0.085, Math.cos(u * TAU) * 0.465, 0.042 + b.random() * 0.014, 4, k % 3 ? '#6b9f49' : '#86a86a', k % 3 ? '#b7d866' : '#d9e8b0'); }
        b.use('#8a6a48', { snow: 0.6 }).lathe([[0.42, 0.075], [0, 0.082]], 20);
        // Le verre, en retrait, entre les pétales.
        const line = (v: number): Flat => [0.4 + 0.075 * Math.sin(v * 2.6) - 0.13 * v ** 2.6 + 0.07 * v ** 9, 0.07 + v * 1.1];
        for (let q = 0; q < 5; q++) {
          const glass = petal((q + 0.5) / 5, 0.2, (v) => { const [r, y] = line(v * 0.52); return [r * 0.955, y]; }, () => 1);
          for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
            if (j === 2 && (i === 1 || i === 2)) continue;
            const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => glass(x / 4, y / 3));
            b.use(AQUA, { glow: 1, snow: 0, vary: 0.05 }).face(quad).face([...quad].reverse());
          }
          b.use(GOLD, { glow: 1, snow: 0.3, vary: 0 });
          for (const j of [1, 2, 3]) b.tube(Array.from({ length: 5 }, (_, i) => glass(i / 4, j / 3)), 0.007, 4);
          b.tube([0, 0.33, 0.67, 1].map((v) => glass(0.5, v)), 0.007, 4);
          shell(b, petal(q / 5, 0.15, line, (v) => 1 - 0.2 * Math.sin(v * Math.PI) - 0.85 * v ** 4), 4, 9, 0.028, () => ceramic(b), () => honey(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 }));
          // Une nervure lumineuse, douce, au dos de chaque pétale.
          const back = petal(q / 5, 0.1, line);
          b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).tube([0.45, 0.6, 0.75, 0.9].map((v) => over(back, 0.5, v, 0.003)), [0.004, 0.007, 0.007, 0.003], 4);
        }
      });
      // L'entrée : une marche de bois, la porte ronde sous un pétale.
      b.move(0, 0.07, z0 + 0.45, () => roundDoor(b, 0.145, { frame: CERAMIC, sill: HONEY, deep: 0.05, leaf: () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
        plate(b, disc(0.134, 0.14), 0.008);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).move(0, 0.06, 0.008, () => plate(b, disc(0.06, 0, 14), 0.006));
        b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).move(0, 0.071, 0.0155, () => b.face(disc(0.049, 0, 14).map(([x, y]): Vec3 => [x, y, 0])));
      } }));
      for (let k = 0; k < 4; k++) b.use(k % 2 ? HONEY : '#d8a76c', { vary: 0.04, snow: 0.6 }).move(0, 0.028, 0.5 + k * 0.048, () => b.box(0.3 - k * 0.035, 0.018, 0.042, { bevel: 0 }));
    },
    roof: (b) => {
      b.move(0, 0, z0, () => {
        // L'arbre.
        b.use('#8d6748', { vary: 0.04, snow: 0.4 }).tube([[0, 0.05, 0], [0.02, 0.3, 0.01], [-0.02, 0.6, 0], [0.01, 0.95, 0.01]], [0.075, 0.05, 0.044, 0.03], 8);
        for (const [x, y, z] of [[0.18, 1.02, 0.05], [-0.17, 1.0, 0.08], [0.02, 0.98, -0.18], [0.03, 0.95, 0.17]]) b.tube([[0, 0.55, 0], [x * 0.55, 0.76, z * 0.55], [x, y, z]], [0.03, 0.022, 0.01], 5);
        crownOf(b, [[0, 1.33, 0, 0.22], [0.17, 1.13, 0.05, 0.16], [-0.16, 1.15, 0.08, 0.17], [0.03, 1.12, -0.16, 0.16], [0.02, 1.08, 0.16, 0.15]], 330, 0.1);
        // L'anneau, un peu penché, et trois graines de lumière.
        b.move(0, 0.93, 0, () => b.roll(0.09, () => b.pitch(0.1, () => halo(b, 0.555, 0.045, 28))));
        for (const [x, y, z, s] of [[0.24, 1.56, 0.1, 1], [-0.2, 1.64, -0.02, 1.15], [0.05, 1.8, -0.12, 0.85]]) b.move(x, y, z, () => b.size(s, s, s, () => {
          b.use(AMBER, { glow: 3, snow: 0, vary: 0 }).ball(0.03, 0.042, 0.03, { detail: 1 });
          b.use(GOLD, { glow: 1, snow: 0.4, vary: 0 }).move(0, 0.03, 0, () => b.lathe([[0.032, 0], [0.026, 0.014], [0.004, 0.024], [0, 0.07]], 8));
        }));
      });
    },
    trade: (b) => {
      // Le totem, en porcelaine, au-dessus d'une lueur.
      b.move(-0.47, 0, 0.31, () => {
        ceramic(b);
        b.lathe([[0.14, -0.2], [0.14, 0.045], [0.12, 0.06], [0, 0.062]], 18);
        b.use(AMBER, { glow: 3, snow: 0, vary: 0 }).lathe([[0.105, 0.064], [0, 0.066]], 14);
        recast(b, graded('#c08a55', '#fffaf0'), () => b.move(0, 0.08, 0, () => b.turn(-0.35, () => b.size(0.78, 0.9, 0.78, () => totem(b)))));
      });
      hearthstone(b, { wall: CERAMIC, lip: HONEY, around: 18 });
    },
    decor: (b) => {
      for (const [x, z, s] of [[-0.24, 0.5, 0.045], [0.24, 0.52, 0.04]]) shrub(b, x, 0.05, z, s, 7, '#6b9f49', '#c6de84');
    },
  };
})();

// ------------------------------------------------------- la hutte

/** Bronze : une longue maison ronde aux deux bouts, chaulée, son chaume bien peigné, un potager clos. */
export const longhouse: Craft = (() => {
  const [cx, cz, rx, rz] = [-0.03, -0.12, 0.415, 0.3];
  const roof = crown({ x: cx, z: cz, rx: 0.5, rz: 0.385, ridge: 0.29, low: 0.43, high: 0.95, brow: 0.11, dip: 0.06 });
  const plan = ring(cx, cz, rx, rz);
  return {
    seed: 3022,
    base: (b) => {
      ground(b, (a) => 0.63 + 0.025 * Math.cos(a * 2 + 2.6), 6);
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => b.size(rx, 1, rz, () => {
        b.use('#8d8477', { vary: 0.02, snow: 0.5 }).lathe([[1.1, -0.3], [1.1, 0.06], [1.02, 0.08]], 22);
        b.use(LIME, { vary: 0.01, snow: 0.2 }).lathe([[1.0, 0.07], [0.985, 0.24], [1, 0.5]], 22);
        b.use(PATINA, { vary: 0.01, snow: 0.1 }).lathe([[1.0, 0.075], [1.018, 0.08], [1.016, 0.125], [0.995, 0.13]], 22);
      }));
      blocks(b, (u, v) => [cx + Math.sin(u * TAU) * rx * 1.1, -0.05 + v * 0.105, cz + Math.cos(u * TAU) * rz * 1.1], 1, 0.1, (_, k) => b.use(k % 3 ? '#b9b0a2' : '#a39a8c', { vary: 0.08, snow: 0.6 }), { depth: 0.016, closed: true });
      for (let k = 0; k < 10; k++) { const [x, z] = ring(cx, cz, rx * 1.015, rz * 1.02)((k + 0.5) / 10); if (Math.abs(k - 4.5) < 4.2) pole(b, [x, 0.0, z], [x, 0.51, z], 0.019, WOOD_DARK, { tip: 'none', around: 5, bend: 0.1 }); }
      motif(b, ring(cx, cz, rx * 1.02, rz * 1.025), 0.135, 0.09, 22, 0.1, 0.9);
      b.move(cx, 0.06, cz + rz, () => roundDoor(b, 0.135, { frame: PATINA, sill: '#b9b0a2' }));
      for (const s of [-1, 1]) b.move(cx + s * 0.215, 0, 0.42, () => {
        b.use(PATINA, { vary: 0.02, snow: 0.2 }).lathe([[0.02, -0.2], [0.018, 0.42]], 7);
        b.use(CREAM, { vary: 0, snow: 0.2 }).lathe([[0.02, 0.29], [0.026, 0.295], [0.026, 0.32], [0.02, 0.325]], 7);
        b.use(BRONZE, { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.445, 0, () => b.ball(0.026, 0.026, 0.026, { detail: 0 }));
      });
    },
    roof: (b) => {
      cover(b, roof, { rows: 5, width: 0.1, thick: 0.044 });
      b.use('#a9773a', { vary: 0.05 });
      for (const v of [0.23, 0.27]) hoop(b, roof, v, 0.009, 0.078);
      collar(b, roof, 0.56, 0.82, 14, 0.115, 0.09);
      // Le faîte de tuiles d'argile, ses deux chevaux : une petite halle.
      coping(b, (f) => { const p = roof((f - 0.5) * 0.23, 1); return [p[0], p[1] + 0.052, cz]; }, 9, 0.05, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
      for (const q of [-1, 1]) b.move(cx + q * 0.29, 1.045, cz, () => b.turn(q > 0 ? 0 : Math.PI, () => prow(b, 0.92)));
    },
    trade: (b) => {
      awning(b, 0.42, [0.525, 0.18], [0.425, 0.44]);
    },
    decor: (b) => {
      // Le potager, le chaudron, la jarre.
      wattle(b, (u) => [lerp(0.27, 0.56, u), 0.36 + 0.09 * Math.sin(u * 3.1) - u * 0.2], 0, 1, 0.1, 5, 3);
      for (let k = 0; k < 5; k++) { const [x, z] = [0.35 + (k % 3) * 0.075, 0.27 - (k > 2 ? 0.09 : 0) - (k % 3) * 0.05]; for (let q = 0; q < 6; q++) b.use(q % 2 ? '#8fbf52' : '#74a844', { vary: 0.08, sway: 0.01, snow: 0.7 }).blade([x, 0.02, z], [Math.cos(q * 1.05), 0.7, Math.sin(q * 1.05)], 0.06, 0.05, [0, 1, 0], 0.9, 0.01, 0.01); }
      b.move(-0.42, 0, 0.29, () => {
        b.use(WOOD_DARK, { snow: 0.4 });
        for (let k = 0; k < 3; k++) b.tube([[Math.sin(k * 2.09) * 0.095, -0.02, Math.cos(k * 2.09) * 0.095], [Math.sin(k * 2.09) * -0.01, 0.27, Math.cos(k * 2.09) * -0.01]], 0.009, 4);
        b.use(mix(BRONZE, '#6b3d1c', 0.25), { glow: 1, vary: 0.02, snow: 0.2 }).lathe([[0, 0.06], [0.045, 0.068], [0.062, 0.105], [0.054, 0.14], [0.064, 0.152], [0.05, 0.152], [0.045, 0.135], [0, 0.135]], 10);
        b.use('#4d4139', { snow: 0 }).lathe([[0.08, 0.012], [0, 0.03]], 8);
      });
      jar(b, -0.27, 0.42, 0.95);
      basket(b, 0.31, 0.46, 0.7, '#e8c25c');
    },
  };
})();

/** Médiéval : le pignon sur la rue, l'étage à colombages, les tuiles, l'auvent de l'échoppe. */
export const timbered: Craft = (() => {
  const [cx, cz, w, d] = [-0.03, -0.1, 0.56, 0.5];
  const [low, eave, peak] = [0.36, 0.66, 1.08];
  return {
    seed: 3023,
    base: (b) => {
      ground(b, (a) => 0.62 + 0.03 * Math.sin(a * 2 + 2), 6, '#b59a70');
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        b.use('#a2967f', { vary: 0.02, snow: 0.3 });
        loft(b, oblong(w, d, 0.02), [[0.025, -0.3], [0.025, 0.05], [0, 0.07], [0, low]], false);
        walls(b, w, d, (len, side) => {
          blocks(b, sheer(len - 0.02, 0.07, low), 3, 0.115, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.011, share: side ? 0.7 : 0.8 });
          if (side) b.move(side === 2 ? 0.1 : 0, 0.14, 0.008, () => sash(b, 0.09, 0.13, { frame: OAK, bars: [1, 1], lit: side === 3 }));
        });
        const [w2, d2] = [w + 0.08, d + 0.08];
        b.use(PLASTER, { vary: 0.015, snow: 0.2 });
        loft(b, oblong(w2, d2, 0.015), [[-0.045, low - 0.012], [0, low], [0, eave + 0.02]], false);
        walls(b, w2, d2, (len, side) => {
          b.use(OAK, { vary: 0.07, snow: 0.2 });
          for (let k = 0; k < 6; k++) b.move(((k + 0.5) / 6 - 0.5) * len, low - 0.055, -0.04, () => plate(b, box(0.03, 0.05), 0.05));
          framed(b, len, low, eave, 4, { brace: side % 2 ? 'cross' : 'ends' });
          if (side % 2 === 0) for (const x of [-0.075, 0.075]) b.move(x, low + 0.095, 0.004, () => sash(b, 0.095, 0.13, { frame: OAK, lit: x > 0 && !side, bars: [1, 1] }));
          if (!side) {
            b.use(WOOD, { vary: 0.05, snow: 0.4 }).move(0, low + 0.045, 0.045, () => b.box(0.3, 0.036, 0.055, { bevel: 0 }));
            for (let k = 0; k < 7; k++) b.use('#7fae4b', { sway: 0.02 }).move(-0.125 + k * 0.042, low + 0.09, 0.046, () => b.ball(0.026, 0.02, 0.024, { detail: 0 }));
            blooms(b, 9, (k) => [-0.13 + k * 0.0325, low + 0.106 + (k % 2) * 0.007, 0.056], 0.013, ['#ff8fb0', '#ffffff', '#ffd9e4']);
          }
          // Le pignon, devant et derrière.
          if (side % 2) return;
          b.use(PLASTER, { vary: 0.015, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave], [len / 2, eave], [0, peak - 0.05]], 0.03));
          b.use(OAK, { vary: 0.07, snow: 0.2 });
          timber(b, 0, eave + 0.2, 0, peak - 0.08, 0.028, 0.016);
          timber(b, -len * 0.27, eave + 0.19, len * 0.27, eave + 0.19, 0.026, 0.014);
          for (const s of [-1, 1]) { timber(b, s * 0.075, eave, s * 0.075, eave + 0.18, 0.024, 0.015); timber(b, s * len * 0.42, eave + 0.01, s * 0.09, eave + 0.17, 0.022, 0.012); }
          b.move(0, eave + 0.045, 0.004, () => sash(b, 0.075, 0.1, { frame: OAK, round: true, lit: !side, bars: [1, 0] }));
        });
      });
      // La cheminée grimpe au flanc.
      b.move(cx + 0.335, 0, cz - 0.1, () => {
        b.use('#a2967f', { vary: 0.02, snow: 0.3 });
        loft(b, oblong(0.13, 0.17, 0.015), [[0.03, -0.3], [0.03, 0.42], [0, 0.5], [0, 1.16]], false);
        for (const [k, len] of [[0, 0.13], [1, 0.17], [2, 0.13], [3, 0.17]]) b.turn((k * Math.PI) / 2, () => b.move(0, 0, (k % 2 ? 0.13 : 0.17) / 2, () => blocks(b, sheer(len - 0.01, 0.66, 1.15), 5, 0.075, (_, q) => b.use(ASHLAR[(q + k) % 3], { vary: 0.07, snow: 0.4 }), { depth: 0.008, share: 0.8 })));
        b.use(ASHLAR[2], { vary: 0.03, snow: 0.8 });
        loft(b, oblong(0.13, 0.17, 0.015), [[0, 1.14], [0.022, 1.155], [0.022, 1.19], [-0.01, 1.195]]);
        for (const z of [-0.035, 0.035]) b.use('#b8694a', { vary: 0.05 }).move(0, 1.19, z, () => b.lathe([[0.03, 0], [0.024, 0.07], [0.031, 0.075], [0.018, 0.075], [0.016, 0.03]], 8));
      });
      // La porte ronde et l'étal, sous l'auvent rayé.
      b.move(cx - 0.12, 0.05, cz + d / 2 + 0.012, () => roundDoor(b, 0.125, { frame: OAK, sill: '#b6a98f', metal: '#4a4542' }));
      b.move(cx + 0.155, 0.15, cz + d / 2 + 0.008, () => sash(b, 0.17, 0.12, { frame: OAK, lit: true, bars: [2, 1] }));
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => b.turn(Math.PI / 2, () => {
        const roof = slopes(0.76, 0.8, eave - 0.05, peak, 0.035, 0.025);
        for (const s of roof) tiles(b, s, { rows: 7, wide: 0.062, tip: 0.24, paint: glazed(b, TILE, 4) });
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 9, 0.032, () => b.use(TILE[2], { vary: 0.07 }));
        for (const s of roof) for (const u of [0, 1]) b.use(OAK, { vary: 0.03, snow: 0.6 }).tube([0, 0.35, 0.7, 1].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.002, p[2]] as Vec3; }), 0.019, 4);
      }));
    },
    trade: (b) => {
      b.use(WOOD, { vary: 0.05, snow: 0.3 }).move(cx + 0.155, 0.115, cz + d / 2 + 0.05, () => b.box(0.23, 0.022, 0.1, { bevel: 0 }));
      for (let k = 0; k < 5; k++) b.use(['#d99a4e', '#c97f3a', '#e2b06a'][k % 3], { vary: 0.06, snow: 0.2 }).move(cx + 0.075 + k * 0.04, 0.148, cz + d / 2 + 0.06, () => b.ball(0.021, 0.015, 0.026, { detail: 0 }));
      for (const s of [-1, 1]) pole(b, [cx + 0.16 + s * 0.13, -0.2, 0.36], [cx + 0.16 + s * 0.125, 0.325, 0.35], 0.012, OAK, { around: 5 });
      b.move(cx + 0.16, 0, 0, () => awning(b, 0.26, [0.4, 0.17], [0.315, 0.375], 5, 1.08, 0.012));
      // L'enseigne, un tonneau, des bûches.
      b.move(cx - 0.32, 0.48, cz + d / 2 + 0.04, () => {
        b.use('#4a4542', { snow: 0.3 }).tube([[0, 0.05, 0], [0, 0.06, 0.14]], 0.007, 4);
        b.move(0, -0.045, 0.085, () => b.turn(-Math.PI / 2, () => { b.use(OAK, { vary: 0.03 }); plate(b, disc(0.045, 0, 12), 0.012); b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.01, 0.0135, () => b.face(disc(0.035, 0, 12).map(([x, y]): Vec3 => [x, y, 0]))); b.turn(Math.PI, () => { b.use(OAK, { vary: 0.03 }); plate(b, disc(0.045, 0, 12), 0.002); }); }));
      });
    },
    decor: (b) => {
      b.move(0.4, 0, 0.2, () => barrel(b, 0.95));
      b.move(-0.47, 0, 0.06, () => b.turn(1.45, () => b.size(0.85, 0.85, 0.85, () => logs(b, 6))));
      shrub(b, -0.42, 0.06, 0.3, 0.07, 12);
      blooms(b, 4, (k) => [-0.45 + k * 0.025, 0.105 + (k % 2) * 0.01, 0.33 - (k % 2) * 0.03], 0.013, ['#ffffff', '#ff8fb0']);
    },
  };
})();

/** Industriel : la maison de brique, son bow-window, sa clôture et ses roses. */
export const terrace: Craft = (() => {
  const [cx, cz, w, d] = [-0.03, -0.15, 0.7, 0.42];
  const [eave, peak] = [0.5, 0.86];
  const front = cz + d / 2;
  return {
    seed: 3024,
    base: (b) => {
      ground(b, (a) => 0.625 + 0.02 * Math.sin(a * 2 + 2), 5, '#b3a07a');
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        b.use(DRESSED, { vary: 0.02, snow: 0.5 });
        loft(b, oblong(w, d, 0.015), [[0.025, -0.3], [0.025, 0.05], [0, 0.07]], false);
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.015), [[0, 0.06], [0, eave + 0.02]], false);
        quoins(b, w, d, 0.07, eave - 0.02, 0.062, 0.045);
        b.use(DRESSED, { vary: 0.02, snow: 0.5 });
        loft(b, oblong(w, d, 0.015), [[0, eave - 0.025], [0.02, eave - 0.01], [0.02, eave + 0.012], [0, eave + 0.02]], false);
        walls(b, w, d, (len, side) => {
          bricks(b, len - 0.11, 0.08, eave - 0.12, KILN, 0.3, 0.06, 0.03);
          if (side) for (const x of side === 2 ? [-0.18, 0.18] : [0]) b.move(x, 0.17, 0.004, () => sash(b, 0.085, 0.16, { frame: DRESSED, bars: [1, 1], lit: side === 3 || x > 0, edge: 0.018 }));
          if (side % 2) {
            b.use(BRICK, { vary: 0.012, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave], [len / 2, eave], [0, peak - 0.03]], 0.03));
            b.use(DRESSED, { vary: 0, snow: 0.2 }).move(0, eave + 0.07, 0.002, () => plate(b, disc(0.05, 0, 12), 0.01));
            b.use(GLASS, { glow: 1, snow: 0 }).move(0, eave + 0.083, 0.014, () => b.face(disc(0.037, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
          }
        });
      });
      // Le bow-window.
      b.move(cx + 0.19, 0, front, () => {
        const bay: Flat[] = [[-0.13, -0.02], [-0.075, 0.075], [0.075, 0.075], [0.13, -0.02]];
        b.use(DRESSED, { vary: 0.02, snow: 0.4 });
        loft(b, bay, [[0.01, -0.2], [0.01, 0.13], [0, 0.135]], false);
        loft(b, bay, [[0, 0.32], [0.018, 0.33], [0.018, 0.35], [-0.03, 0.385]]);
        for (const [a, c, lit] of [[bay[0], bay[1], 0], [bay[1], bay[2], 1], [bay[2], bay[3], 0]] as const) {
          const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
          b.move((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2, () => b.turn(Math.atan2(-(c[1] - a[1]), c[0] - a[0]), () => { b.use(DRESSED, { vary: 0, snow: 0.2 }).move(0, 0, -0.012, () => plate(b, box(len, 0.2, 0, 0.13), 0.01)); b.move(0, 0.15, 0, () => sash(b, len - 0.03, 0.155, { frame: DRESSED, lit: !!lit, bars: [lit ? 2 : 0, 1], edge: 0.01 })); }));
        }
      });
      // La porte ronde, son auvent rayé sur deux consoles de fonte.
      b.move(cx - 0.13, 0.055, front + 0.004, () => roundDoor(b, 0.12, { frame: DRESSED, sill: DRESSED, metal: '#d9a441' }));
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => {
        const roof = slopes(w + 0.09, d + 0.13, eave - 0.02, peak, 0.012);
        for (const s of roof) {
          tiles(b, s, { rows: 7, wide: 0.058, thick: 0.013, under: '#35424f', paint: glazed(b, SLATE, 5) });
          for (const u of [0, 1]) b.use(DRESSED, { vary: 0.02, snow: 0.7 }).tube([0, 0.5, 1].map((v) => { const p = s(u, v); return [p[0] * 1.008, p[1], p[2]] as Vec3; }), 0.016, 4);
          b.use(IRON, { vary: 0, snow: 0.5 }).tube([s(0, -0.01), s(1, -0.01)], 0.012, 5);
        }
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.008, p[2]]; }, 9, 0.024, () => b.use('#b8694a', { vary: 0.05 }));
        // Deux souches de cheminée, leurs mitrons.
        for (const [q, h] of [[1, 1.13], [-1, 1.06]]) b.move(q * (w / 2 - 0.06), 0, 0, () => {
          b.use(BRICK, { vary: 0.02, snow: 0.3 });
          loft(b, oblong(0.11, 0.17, 0.008), [[0, peak - 0.16], [0, h - 0.06], [0.014, h - 0.045], [0.014, h - 0.015]], false);
          b.use(DRESSED, { vary: 0.02, snow: 0.8 });
          loft(b, oblong(0.11, 0.17, 0.008), [[0.02, h - 0.016], [0.02, h], [-0.01, h + 0.005]]);
          for (const z of [-0.045, 0.045]) b.use('#b8694a', { vary: 0.05, snow: 0.4 }).move(0, h, z, () => b.lathe([[0.03, 0], [0.022, 0.06], [0.03, 0.068], [0.017, 0.068], [0.016, 0.03]], 8));
        });
        // Une lucarne à fronton.
        b.move(-0.17, eave - 0.015, d / 2 - 0.02, () => {
          b.use(BRICK, { vary: 0.012, snow: 0.2 }).move(0, 0, -0.16, () => plate(b, [[-0.09, 0], [0.09, 0], [0.09, 0.19], [0, 0.27], [-0.09, 0.19]], 0.18));
          b.move(0, 0.06, 0.02, () => sash(b, 0.085, 0.12, { frame: DRESSED, lit: true, bars: [1, 1], edge: 0.018 }));
          b.turn(Math.PI / 2, () => { for (const s of slopes(0.27, 0.25, 0.165, 0.285)) b.move(0.09, 0, 0, () => { tiles(b, s, { rows: 2, wide: 0.07, thick: 0.012, under: '#35424f', paint: () => b.use(WHITE, { tint: 1, vary: 0.05, snow: 1 }) }); }); });
          for (const s of [-1, 1]) b.use(DRESSED, { vary: 0.02, snow: 0.7 }).tube([[s * 0.128, 0.163, 0.046], [0, 0.29, 0.046]], 0.012, 4);
        });
      });
    },
    trade: (b) => {
      b.move(cx - 0.13, 0, 0, () => {
        b.use(IRON, { vary: 0.02, snow: 0.3 });
        for (const s of [-1, 1]) b.tube([[s * 0.165, 0.26, front + 0.01], [s * 0.168, 0.3, front + 0.1], [s * 0.17, 0.375, front + 0.2]], 0.009, 4);
        awning(b, 0.34, [0.46, front + 0.01], [0.375, front + 0.22], 5, 1.06, 0.008);
      });
    },
    decor: (b) => {
      // Le jardinet : la clôture blanche, l'allée, les roses, un lampadaire.
      slabs(b, [[cx - 0.13, 0.28, 0.06], [cx - 0.12, 0.38, 0.058], [cx - 0.14, 0.48, 0.062]], ['#d8cab0', '#cbbca2'], 0.02);
      for (const [a0, a1, n] of [[-0.62, -0.34, 5], [-0.02, 0.98, 14]]) for (let k = 0; k < n; k++) {
        const at = (q: number): Vec3 => { const a = lerp(a0, a1, q / (n - 1)); return [Math.sin(a) * 0.575, 0, Math.cos(a) * 0.575]; };
        const p = at(k);
        b.use(CREAM, { vary: 0.03, snow: 0.7 }).move(p[0], -0.03, p[2], () => b.turn(lerp(a0, a1, k / (n - 1)), () => { const line: Flat[] = [[-0.014, 0], [0.014, 0], [0.014, 0.13], [0, 0.155], [-0.014, 0.13]]; plate(b, line, 0.012); b.face([...line].reverse().map(([x, y]): Vec3 => [x, y, 0])); }));
        if (k < n - 1) for (const y of [0.035, 0.085]) { const c = at(k + 1); b.use(CREAM, { vary: 0.02, snow: 0.7 }); bar(b, [p[0], y, p[2]], [c[0], y, c[2]], 0.008, 0.016); }
      }
      for (const [x, z, r] of [[0.08, 0.36, 0.06], [0.24, 0.3, 0.07], [0.37, 0.2, 0.06], [-0.36, 0.33, 0.055]]) {
        shrub(b, x, 0.055, z, r, 10);
        blooms(b, 6, (k) => [x + Math.cos(k * 2.4) * r * 0.75, 0.06 + r * (0.45 + (k % 3) * 0.16), z + Math.sin(k * 2.4) * r * 0.75], 0.015, ['#ff9ab5', '#ffffff', '#ffc7d6']);
      }
      gaslight(b, -0.34, 0.47, 0.3);
      b.move(-0.47, 0, 0.08, () => barrel(b, 0.95));
    },
  };
})();

/** Une petite voiture ronde, l'avant vers +z. */
export function bubbleCar(b: Builder, color: string): void {
  b.use(color, { vary: 0.01, snow: 0.8, glow: 1 }).move(0, 0.075, 0, () => b.ball(0.088, 0.05, 0.145, { detail: 2 }));
  b.use(SEA, { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.118, -0.012, () => b.ball(0.066, 0.05, 0.078, { detail: 1 }));
  b.use(SHELLAC, { vary: 0, snow: 0.9 }).move(0, 0.146, -0.016, () => b.ball(0.05, 0.026, 0.056, { detail: 1 }));
  b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.05, 0.142, () => b.box(0.13, 0.014, 0.016, { bevel: 0 }));
  for (const s of [-1, 1]) {
    b.use('#ffe3a0', { glow: 2, vary: 0, snow: 0 }).move(s * 0.05, 0.085, 0.118, () => b.ball(0.017, 0.017, 0.012, { detail: 0 }));
    for (const z of [-0.075, 0.08]) b.move(s * 0.078, 0.034, z, () => b.roll(-s * (Math.PI / 2), () => { b.use('#33302e', { snow: 0.1 }).lathe([[0.034, 0], [0.034, 0.018], [0.02, 0.022]], 9); b.use(SHELLAC, { snow: 0.1 }).lathe([[0.021, 0.021], [0, 0.025]], 8); }));
  }
}

/** Atomique : le pavillon au toit papillon, ses baies, sa voiture et son flamant. */
export const pavilion: Craft = (() => {
  const [x0, x1, z0, z1, floor] = [-0.44, 0.16, -0.36, 0.08, 0.06];
  // Le toit : deux ailes qui remontent depuis un chéneau.
  const valley = 0.05;
  const height = (x: number): number => 0.47 + (x < valley ? ((valley - x) / 0.55) ** 1.15 * 0.32 : ((x - valley) / 0.5) ** 1.15 * 0.2);
  const left: Spot = (u, v) => { const x = lerp(-0.52, valley, u); return [x, height(x) + 0.03, lerp(0.2 + (valley - x) * 0.12, -0.42 + (valley - x) ** 2 * 0.2, v)]; };
  const right: Spot = (u, v) => { const x = lerp(valley, 0.55, u); return [x, height(x) + 0.03, lerp(0.2 - (x - valley) * 0.1, -0.42 + (x - valley) * 0.32, v)]; };
  const cuts = [x0, -0.33, -0.22, -0.11, 0.02, x1];
  return {
    seed: 3025,
    base: (b) => {
      plaza(b, (a) => 0.635 + 0.015 * Math.sin(a * 2 + 2), TERRAZZO, '#93b24d', 8, 0.72);
      b.use(SHELLAC, { vary: 0.01, snow: 0.5 }).move((x0 + x1) / 2, 0, (z0 + z1) / 2, () => loft(b, oblong(x1 - x0 + 0.08, z1 - z0 + 0.08, 0.03, 2), [[0, -0.2], [0, floor - 0.01], [-0.01, floor]]));
    },
    walls: (b) => {
      // Les murs montent jusqu'au toit : teck, menthe, verre.
      const wall = (a: Flat, c: Flat, paint: () => void, from = floor, lift = 0): void => {
        paint();
        const [p, q] = [a, c].map(([x, z]): Vec3 => [x, height(x) + 0.004, z]);
        b.face([[a[0], from, a[1] + lift], [c[0], from, c[1] + lift], [q[0], q[1], q[2] + lift], [p[0], p[1], p[2] + lift]]);
      };
      const glass = (lit = false) => (): void => void b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, vary: 0.02, snow: 0 });
      const board = (): void => void b.use(TEAK, { vary: 0.05, snow: 0.1 });
      // Des couvre-joints sur le teck, de `a` à `c`.
      const battens = (a: Flat, c: Flat, n: number): void => {
        b.use(mix(TEAK, '#5d3a1c', 0.35), { vary: 0.06, snow: 0.1 });
        for (let k = 0; k <= n; k++) { const [x, z] = [lerp(a[0], c[0], k / n), lerp(a[1], c[1], k / n)]; bar(b, [x, floor, z], [x, height(x), z], 0.012, 0.012, [c[0] - a[0], 0, c[1] - a[1]]); }
      };
      cuts.slice(1).forEach((x, k) => wall([cuts[k], z1], [x, z1], k < 3 ? glass(k === 1) : k === 3 ? () => b.use(MINT, { vary: 0.01, snow: 0 }) : board));
      for (let k = 0; k < 6; k++) wall([lerp(x1, x0, k / 6), z0], [lerp(x1, x0, (k + 1) / 6), z0], k % 3 === 1 ? glass(k === 4) : board);
      for (let k = 0; k < 4; k++) { const [a, c] = [lerp(z1, z0, k / 4), lerp(z1, z0, (k + 1) / 4)]; wall([x1, a], [x1, c], board); wall([x0, c], [x0, a], k < 3 ? glass() : board); }
      battens([0.045, z1], [x1, z1], 3);
      battens([x1, z1], [x1, z0], 11);
      battens([x1, z0], [0.06, z0], 2);
      battens([-0.14, z0], [-0.24, z0], 2);
      b.use(SHELLAC, { vary: 0, snow: 0.2 });
      for (const x of cuts.slice(0, 4)) bar(b, [x, floor, z1 + 0.004], [x, height(x), z1 + 0.004], 0.014, 0.02);
      for (const z of [z1, -0.03, -0.14, -0.25]) bar(b, [x0 - 0.004, floor, z], [x0 - 0.004, height(x0), z], 0.02, 0.014);
      bar(b, [x0, 0.3, z1 + 0.004], [-0.11, 0.3, z1 + 0.004], 0.01, 0.012);
      // La cheminée de pierre plate, souvenir des premiers murs.
      b.move(-0.02, 0, -0.17, () => {
        b.use('#9c8f7a', { vary: 0.02, snow: 0.4 });
        loft(b, oblong(0.13, 0.24, 0.01), [[0, 0.3], [0, 0.93]], false);
        walls(b, 0.13, 0.24, (len) => blocks(b, sheer(len, 0.5, 0.93), 8, 0.085, (_, k) => b.use(['#cbb89a', '#b39a7c', '#d9cbb2', '#a98f78'][k % 4], { vary: 0.08, snow: 0.5 }), { depth: 0.012, gap: 0.02 }));
        b.use(SHELLAC, { vary: 0, snow: 0.9 });
        loft(b, oblong(0.13, 0.24, 0.01), [[0.0, 0.925], [0.025, 0.93], [0.025, 0.955], [0, 0.96]]);
        // L'antenne de la télévision.
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).tube([[0, 0.95, -0.06], [0, 1.32, -0.06]], 0.007, 4);
        b.tube([[-0.13, 1.27, -0.06], [0.13, 1.27, -0.06]], 0.005, 3);
        for (let k = 0; k < 5; k++) b.tube([[-0.12 + k * 0.06, 1.27, -0.06 - 0.085 + k * 0.01], [-0.12 + k * 0.06, 1.27, -0.06 + 0.085 - k * 0.01]], 0.0045, 3);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(0, 1.335, -0.06, () => b.ball(0.018, 0.018, 0.018, { detail: 0 }));
      });
      // La porte ronde et son hublot.
      b.move(-0.045, floor, z1 + 0.004, () => roundDoor(b, 0.115, { frame: SHELLAC, sill: SHELLAC, leaf: () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
        plate(b, disc(0.106, 0.14), 0.008);
        b.use(SHELLAC, { vary: 0, snow: 0 }).move(0, 0.05, 0.008, () => plate(b, disc(0.045, 0, 12), 0.006));
        b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.059, 0.016, () => b.face(disc(0.036, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
      } }));
    },
    roof: (b) => {
      shell(b, left, 7, 3, 0.03, (i, j) => (i > 0 && j === 1 ? cream(b, 0) : i === 0 ? cream(b, 0) : team(b, 0)), () => b.use(TEAK, { vary: 0.04, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.9 }));
      shell(b, right, 6, 2, 0.03, (i) => (i % 2 ? cream(b, 0) : team(b, 0)), () => b.use(TEAK, { vary: 0.04, snow: 0 }), () => b.use(SHELLAC, { vary: 0, snow: 0.9 }));
    },
    trade: (b) => {
      // L'abri et la voiture.
      for (const z of [0.1, -0.2]) for (const q of [-1, 1]) b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([[0.47, 0, z], [0.47 + q * 0.035, height(0.47 + q * 0.035), z + q * 0.02]], [0.007, 0.011], 5);
      b.move(0.325, 0.03, -0.02, () => b.turn(0.12, () => bubbleCar(b, MINT)));
    },
    decor: (b) => {
      // Le bassin en haricot, un flamant, un agave, une boîte aux lettres.
      const pool = Array.from({ length: 16 }, (_, k): Flat => { const a = (k / 16) * TAU; const r = 0.115 + 0.022 * Math.cos(a * 2 + 0.6) + 0.018 * Math.sin(a); return [Math.sin(a) * r * 1.35, Math.cos(a) * r * 0.8]; });
      b.move(-0.29, 0, 0.32, () => b.turn(0.35, () => {
        b.use(SHELLAC, { vary: 0, snow: 0.8 });
        loft(b, pool, [[0.02, -0.05], [0.02, 0.048], [0.012, 0.054], [0, 0.054], [0, 0.045]], false);
        b.use('#4fb9c9', { glow: 1, vary: 0, snow: 0 }).face(pool.map(([x, z]): Vec3 => [x, 0.047, z]));
      }));
      b.move(-0.07, 0.02, 0.49, () => b.turn(-0.5, () => {
        b.use('#f59db4', { vary: 0.02, snow: 0.5 }).move(0, 0.105, 0, () => b.ball(0.026, 0.024, 0.042, { detail: 1 }));
        b.tube([[0, 0.115, 0.03], [0, 0.15, 0.052], [0, 0.185, 0.04], [0, 0.195, 0.058], [0, 0.18, 0.076]], [0.012, 0.009, 0.008, 0.012, 0.004], 5);
        for (const s of [-1, 1]) b.use('#c97f8c').tube([[s * 0.01, 0, 0], [s * 0.01, 0.09, 0]], 0.004, 3);
      }));
      // Une jardinière sous la baie, un parasol, deux transats.
      b.use(SHELLAC, { vary: 0, snow: 0.6 }).move(-0.3, 0.03, 0.115, () => b.box(0.24, 0.06, 0.055, { bevel: 0.008 }));
      for (let k = 0; k < 5; k++) shrub(b, -0.395 + k * 0.048, 0.1, 0.115, 0.032, 5, k % 2 ? '#6b9f49' : '#7fae86', k % 2 ? '#b7d866' : '#c9e0a8');
      b.move(-0.49, 0.02, 0.17, () => b.roll(0.06, () => {
        b.use(TEAK, { vary: 0.03 }).tube([[0, -0.05, 0], [0, 0.33, 0]], 0.008, 5);
        const rim = (k: number, r: number, y: number): Vec3 => [Math.sin((k * TAU) / 10) * r, y, Math.cos((k * TAU) / 10) * r];
        for (let k = 0; k < 10; k++) {
          b.use(k % 2 ? SHELLAC : MUSTARD, { vary: 0, snow: 0.8, sway: 0.004 });
          b.face([rim(k, 0.115, 0.265), rim(k + 1, 0.115, 0.265), [0, 0.33, 0]]).face([[0, 0.322, 0], rim(k + 1, 0.115, 0.257), rim(k, 0.115, 0.257)], 0.8);
          b.face([rim(k + 0.5, 0.117, 0.235), rim(k + 1, 0.115, 0.265), rim(k, 0.115, 0.265)]).face([rim(k, 0.115, 0.265), rim(k + 1, 0.115, 0.265), rim(k + 0.5, 0.117, 0.235)]);
        }
        b.use(TEAK, { vary: 0 }).move(0, 0.33, 0, () => b.ball(0.013, 0.016, 0.013, { detail: 0 }));
      }));
      for (const [x, z, a] of [[-0.13, 0.43, -0.75], [-0.42, 0.41, 0.35]]) b.move(x, 0.026, z, () => b.turn(a, () => {
        const seat: Spot = (u, v) => [(u - 0.5) * 0.07, 0.03 + 0.085 * Math.max(0, v) ** 2.4, 0.075 - v * 0.15];
        shell(b, seat, 2, 4, 0.006, (i) => (i ? cream(b, 0) : team(b, 0)), () => b.use(SHELLAC, { vary: 0, snow: 0 }));
        b.use(TEAK, { vary: 0.04, snow: 0.3 });
        for (const s of [-1, 1]) { bar(b, [s * 0.04, 0, -0.03], [s * 0.04, 0.045, 0.085], 0.008, 0.01, [1, 0, 0]); bar(b, [s * 0.04, 0, 0.045], [s * 0.04, 0.125, -0.085], 0.008, 0.01, [1, 0, 0]); }
      }));
      agave(b, 0.12, 0.03, 0.3, 0.12);
      agave(b, 0.19, 0.03, 0.38, 0.08, 8);
      b.move(0.14, 0, 0.53, () => { b.use(TEAK, { vary: 0.04 }).tube([[0, -0.05, 0], [0, 0.13, 0]], 0.009, 4); b.use(WHITE, { tint: 1, vary: 0, snow: 0.8 }).move(0, 0.13, 0, () => b.box(0.045, 0.04, 0.075, { bevel: 0.012 })); });
      slabs(b, [[-0.03, 0.27, 0.05], [0.0, 0.36, 0.05]], [SHELLAC], 0.03);
    },
  };
})();

/** Stellaire : une coquille de céramique, sa terrasse plantée, sa fleur qui boit le soleil. */
export const shellHome: Craft = (() => {
  const [cx, cz] = [-0.09, -0.11];
  const dome = (r: number, h: number): Spot => (u, v) => { const a = clamp(v, 0, 1) * Math.PI * 0.5; const f = r * Math.cos(a) ** 0.8 * (1 + 0.06 * Math.sin(a * 2)); return [Math.sin(u * TAU) * f, 0.06 + Math.sin(a) * h, Math.cos(u * TAU) * f]; };
  const turned = (s: Spot, v0: number, v1: number, n: number): Flat[] => Array.from({ length: n + 1 }, (_, k) => { const p = s(0, lerp(v0, v1, k / n)); return [Math.max(p[2], 1e-5), p[1]] as Flat; });
  const big = dome(0.4, 0.68);
  return {
    seed: 3026,
    base: (b) => {
      plaza(b, (a) => 0.63 + 0.015 * Math.sin(a * 3 + 1), '#ede3d3', '#8fb552', 7, 0.78);
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        ceramic(b);
        b.lathe([[0.45, -0.2], [0.45, 0.045], [0.43, 0.062], [0.38, 0.064]], 28);
        b.use(CERAMIC, { vary: 0, snow: 0.9 }).lathe(turned(big, 0, 0.985, 10), 30);
        // Des hublots cerclés de bois, tout autour.
        for (const u of [0.22, 0.36, 0.5, 0.64, 0.78]) {
          const [p, n] = [big(u, 0.3), normal(big, u, 0.3)];
          facing(b, [p[0], p[1], p[2]], [Math.cos(u * TAU), 0, -Math.sin(u * TAU)], [n[0] * n[1], n[1] ** 2 - 1, n[2] * n[1]], () => {
            b.use(HONEY, { vary: 0.02, snow: 0.2 }).lathe([[0.076, -0.02], [0.076, 0.012], [0.056, 0.014]], 14);
            b.use(u === 0.36 || u === 0.78 ? LAMP : AQUA, { glow: u === 0.36 || u === 0.78 ? 2 : 1, snow: 0, vary: 0 }).lathe([[0.057, 0.01], [0, 0.014]], 14);
          });
        }
        // Le porche : une coque qui se soulève au-dessus de la porte.
        const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.02; const r = lerp(0.215, 0.18, v); return [-Math.sin(a) * r, 0.06 + Math.cos(a) * (r + 0.07), lerp(0.43, 0.24, v) - Math.cos(a) * 0.02 * (1 - v)]; };
        shell(b, hood, 10, 2, 0.022, () => ceramic(b), () => honey(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
        b.move(0, 0.06, 0.36, () => roundDoor(b, 0.13, { frame: HONEY, sill: HONEY, deep: 0.03, leaf: () => {
          b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
          plate(b, disc(0.12, 0.14), 0.008);
          b.use(GOLD, { glow: 1, vary: 0, snow: 0 }).move(0, 0.052, 0.008, () => plate(b, disc(0.054, 0, 14), 0.006));
          b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).move(0, 0.062, 0.0155, () => b.face(disc(0.044, 0, 14).map(([x, y]): Vec3 => [x, y, 0])));
        } }));
      });
      // La terrasse : un tambour bas, un jardin dessus, un garde-corps de bois.
      b.move(0.29, 0, 0.02, () => {
        ceramic(b);
        b.lathe([[0.25, -0.2], [0.25, 0.03], [0.235, 0.05], [0.225, 0.25], [0.245, 0.28], [0.245, 0.3], [0.22, 0.3], [0.215, 0.28]], 24);
        b.use('#7a5a3d', { snow: 0.7 }).lathe([[0.22, 0.282], [0, 0.29]], 18);
        for (const a of [0.2, 0.9, 1.6]) b.turn(a, () => b.move(0, 0.1, 0.231, () => sash(b, 0.085, 0.11, { frame: HONEY, round: true, lit: a === 0.9, bars: [0, 0], pane: a === 0.9 ? LAMP : AQUA })));
        for (let k = 0; k < 9; k++) { const a = k * 2.4; const f = 0.05 + Math.sqrt(k / 9) * 0.13; shrub(b, Math.sin(a) * f, 0.31, Math.cos(a) * f, 0.045 + b.random() * 0.02, 6, k % 3 ? '#6b9f49' : '#7fae86', k % 3 ? '#c6de84' : '#d9e8c0'); }
        blooms(b, 10, (k) => [Math.sin(k * 2.4 + 0.5) * 0.15, 0.365 + (k % 3) * 0.012, Math.cos(k * 2.4 + 0.5) * 0.15], 0.014, ['#ffffff', '#ffb6c9', '#ffe3a0']);
        // Un petit arbre penché.
        b.use('#8d6748', { vary: 0.04, snow: 0.4 }).tube([[0.02, 0.27, -0.03], [0.05, 0.4, -0.04], [0.03, 0.52, -0.03]], [0.018, 0.014, 0.009], 6);
        crownOf(b, [[0.03, 0.6, -0.03, 0.115], [0.1, 0.55, 0.01, 0.075]], 60, 0.075);
      });
    },
    roof: (b) => {
      b.move(cx, 0, cz, () => {
        // Un joint doré, puis le collier : des écailles émaillées.
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 });
        hoop(b, big, 0.14, 0.007, 0.002, 0, 1, 26);
        tiles(b, big, { rows: 3, from: 0.52, to: 0.8, wide: 0.085, tip: 0.6, thick: 0.016, closed: true, under: BLUSH, paint: (row, k) => (row === 1 || (row === 0 && k % 2) ? team(b, 0) : cream(b, 0)) });
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 });
        hoop(b, big, 0.81, 0.008, 0.008, 0, 1, 18);
        b.use(AQUA, { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.73, 0, () => b.lathe([[0.1, 0], [0.085, 0.03], [0.05, 0.052], [0, 0.06]], 16));
        b.use(HONEY, { vary: 0.02, snow: 0.6 }).move(0, 0.722, 0, () => b.lathe([[0.125, 0], [0.12, 0.022], [0.1, 0.02], [0.096, 0]], 18));
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }).move(0, 0.786, 0, () => b.lathe([[0.022, 0], [0.012, 0.02], [0.02, 0.04], [0.005, 0.06], [0, 0.13]], 8));
      });
    },
    trade: (b) => {
      // La fleur solaire : sept pétales de verre bleu sur une tige.
      b.move(-0.46, 0, -0.24, () => {
        b.use(HONEY, { vary: 0.02, snow: 0.3 }).tube([[0, -0.1, 0], [-0.03, 0.4, 0.0], [0.0, 0.86, 0.02], [0.05, 1.05, 0.05]], [0.026, 0.02, 0.016, 0.013], 7);
        b.move(0.055, 1.07, 0.055, () => b.turn(0.7, () => b.pitch(0.55, () => {
          for (let k = 0; k < 7; k++) {
            const leaf: Spot = (u, v) => { const w = 0.085 * Math.sin(Math.min(1, 0.22 + clamp(v, 0, 1) * 0.86) * Math.PI) ** 0.7; const r = 0.045 + v * 0.2; const [x, z] = [(0.5 - u) * w, r]; const a = (k / 7) * TAU; return [x * Math.cos(a) + z * Math.sin(a), 0.02 + v * v * 0.07, -x * Math.sin(a) + z * Math.cos(a)]; };
            shell(b, (u, v) => leaf(1 - u, 1 - v), 2, 4, 0.01, (i, j) => b.use(j % 2 ? '#356a80' : '#3a7389', { glow: 1, vary: 0.02, snow: 0.3 }), () => ceramic(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }));
          }
          b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, 0.03, 0, () => b.ball(0.03, 0.022, 0.03, { detail: 1 }));
          honey(b);
          b.lathe([[0, -0.03], [0.05, 0.0], [0.05, 0.02], [0, 0.03]], 12);
        })));
      });
      // L'auvent rayé, devenu voile, au-dessus de la terrasse ; des pas dans la pelouse.
      b.move(0.25, 0, 0, () => b.turn(0.6, () => {
        for (const s of [-1, 1]) b.use(HONEY, { vary: 0.02, snow: 0.3 }).tube([[s * 0.12, 0.27, 0.19], [s * 0.15, 0.53, 0.21]], [0.011, 0.008], 5);
        awning(b, 0.2, [0.64, -0.06], [0.53, 0.215], 5, 1.5, 0.03);
      }));
    },
    decor: (b) => {
      for (let k = 0; k < 2; k++) b.use(k % 2 ? HONEY : '#d8a76c', { vary: 0.04, snow: 0.6 }).move(cx, 0.03, 0.42 + k * 0.05, () => b.box(0.3 - k * 0.03, 0.018, 0.044, { bevel: 0 }));
      for (const [x, z, s] of [[-0.42, 0.24, 0.06], [-0.35, 0.33, 0.045], [0.2, 0.42, 0.05]]) shrub(b, x, 0.05, z, s, 9, '#6b9f49', '#c6de84');
    },
  };
})();

// --------------------------------------------------------- la tour

/** Bronze : un pied de pierre, un corps de planches, une baliste sous un toit pointu de bardeaux. */
export const ballista: Craft = (() => {
  const [base, deck, eave] = [0.62, 1.42, 2.0];
  const foot = 0.5;
  const [w0, w1] = [0.39, 0.35];
  const at = (sx: number, sz: number, y: number): Vec3 => { const k = lerp(w0, w1, (y - base) / (deck - base)) / 2; return [sx * k, y, sz * k]; };
  return {
    seed: 3082,
    base: (b) => {
      ground(b, (a) => 0.395 + 0.01 * Math.sin(a * 3), 5);
    },
    walls: (b) => {
      // Le pied, en fruit.
      b.use('#8d8477', { vary: 0.02, snow: 0.4 });
      loft(b, oblong(foot, foot, 0.04), [[0.03, -0.3], [0.03, 0.02], [-0.03, base], [-0.05, base + 0.02]]);
      walls(b, foot, foot, (len, side) => blocks(b, (u, v) => [(u - 0.5) * (len - 0.05) * (1 - v * 0.1), v * base, 0.03 - v * 0.06], 5, 0.125, (_, k) => b.use(['#b9b0a2', '#a39a8c', '#c6beb0'][(k + side) % 3], { vary: 0.08, snow: 0.5 }), { depth: 0.018 }));
      // Le corps de bois : planches debout, montants peints, croix.
      walls(b, 0, 0, () => {
        for (let k = 0; k < 6; k++) {
          const [x0, x1] = [(k / 6 - 0.5), ((k + 1) / 6 - 0.5)];
          b.use(k % 2 ? '#a87a4c' : '#96693f', { vary: 0.09, snow: 0.2 }).face([[x0 * w0, base, w0 / 2], [x1 * w0, base, w0 / 2], [x1 * w1, deck, w1 / 2], [x0 * w1, deck, w1 / 2]]);
        }
        b.use(WOOD_DARK, { vary: 0.06, snow: 0.2 });
        for (const [p, q] of [[base + 0.02, 1.0], [1.0, deck - 0.02]]) for (const s of [-1, 1]) { const [a, c] = [at(s, 1, p), at(-s, 1, q)]; bar(b, [a[0], a[1], a[2] + 0.008 + (s > 0 ? 0.003 : 0)], [c[0], c[1], c[2] + 0.008 + (s > 0 ? 0.003 : 0)], 0.026, 0.014, [1, 0, 0]); }
      });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) pole(b, at(sx * 1.02, sz * 1.02, base - 0.04), [sx * 0.19, eave + 0.04, sz * 0.19], 0.024, PATINA, { around: 6, tip: 'none', bend: 0.1 });
      for (const y of [base + 0.02, 1.0]) for (let q = 0; q < 4; q++) { const c: ReadonlyArray<Flat> = [[-1, 1], [1, 1], [1, -1], [-1, -1]]; pole(b, at(c[q][0] * 1.12, c[q][1] * 1.12, y), at(c[(q + 1) % 4][0] * 1.12, c[(q + 1) % 4][1] * 1.12, y), 0.018, WOOD, { around: 5, both: true }); }
      b.move(0, 0.045, foot / 2 + 0.024, () => b.pitch(-0.095, () => roundDoor(b, 0.115, { frame: PATINA, sill: '#b9b0a2', step: 0.13 })));
      // La plate-forme et ses boucliers.
      for (let k = 0; k < 7; k++) b.use(k % 2 ? '#c39a6b' : '#b0875a', { vary: 0.08 }).move(-0.258 + k * 0.086, deck, 0, () => b.box(0.082, 0.032, 0.6, { bevel: 0 }));
      for (const z of [-0.2, 0.2]) pole(b, [-0.31, deck - 0.018, z], [0.31, deck - 0.018, z], 0.022, WOOD_DARK, { both: true });
      walls(b, 0.55, 0.55, (len, side) => {
        for (const s of [-1, 1]) pole(b, [(s * len) / 2, deck, 0], [(s * len) / 2, deck + 0.24, 0], 0.017, WOOD_DARK, { around: 5 });
        pole(b, [-len / 2, deck + (side ? 0.2 : 0.09), 0], [len / 2, deck + (side ? 0.2 : 0.09), 0], 0.013, PATINA, { around: 5, both: true });
        for (let k = 0; k < 3; k++) if (side || k !== 1) b.move((k - 1) * 0.175, deck + 0.125, 0.014, () => (k === 1 ? bronzeShield(b, 0.082, 9) : roundShield(b, 0.082)));
      });
    },
    roof: (b) => {
      // Le toit de bardeaux, son collier, un cheval de bois à chaque angle.
      for (const s of pans(0.56, 0.02, eave - 0.03, 2.62, 0.05)) {
        tiles(b, s, { rows: 7, wide: 0.075, tip: 0, thick: 0.02, paint: (row) => (row === 3 || row === 4 ? team(b, 0) : row === 5 ? cream(b, 0) : b.use(['#b98f5c', '#a67c4b', '#c79e69'][Math.floor(b.random() * 3)], { vary: 0.07, snow: 1 })) });
        b.use(PATINA, { vary: 0.03, snow: 0.6 }).tube([-0.02, 0.4, 0.75, 1].map((v) => over(s, 0, v, 0.014)), [0.018, 0.015, 0.012, 0.01], 5);
        const p = s(0, 0);
        b.move(p[0] * 0.93, p[1] + 0.02, p[2] * 0.93, () => b.turn(Math.atan2(-p[2], p[0]), () => prow(b, 0.42)));
      }
      b.use('#e0a24c', { glow: 1, snow: 0.3 }).move(0, 2.6, 0, () => b.lathe([[0.03, 0], [0.036, 0.02], [0.016, 0.04], [0.03, 0.065], [0, 0.09]], 9));
      pennon(b, [0, 2.66, 0], 0.36, 0.013, 0.32);
    },
    trade: (b) => {
      // La baliste : fût, arc de corne, treuil, trait de bronze.
      b.move(0, deck + 0.03, -0.03, () => {
        b.use(WOOD_DARK, { snow: 0.2 }).lathe([[0.05, 0], [0.03, 0.05], [0.026, 0.13]], 8);
        b.move(0, 0.16, 0, () => b.pitch(0.06, () => {
          b.use(WOOD, { vary: 0.04, snow: 0.3 }).move(0, 0, 0.09, () => b.box(0.05, 0.045, 0.5, { bevel: 0.008, middle: true }));
          b.use(PATINA, { vary: 0.02, snow: 0.3 }).move(0, 0.01, 0.25, () => b.box(0.15, 0.09, 0.05, { bevel: 0.008, middle: true }));
          for (const s of [-1, 1]) {
            b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0.2 }).move(s * 0.062, -0.05, 0.25, () => b.lathe([[0.02, 0], [0.024, 0.01], [0.024, 0.11], [0.02, 0.12]], 7));
            b.use(BONE, { vary: 0.02, snow: 0.3 }).tube([[s * 0.06, 0.01, 0.26], [s * 0.15, 0.01, 0.295], [s * 0.225, 0.012, 0.25], [s * 0.25, 0.012, 0.2]], [0.018, 0.016, 0.011, 0.006], 6);
            b.use(ROPE, { vary: 0 }).tube([[s * 0.247, 0.012, 0.2], [0, 0.03, -0.06]], 0.005, 3);
            b.use(BRONZE, { glow: 1, vary: 0.02 }).move(s * 0.045, 0, -0.12, () => b.roll(Math.PI / 2, () => b.lathe([[0.03, -0.006], [0.03, 0.006], [0, 0.007]], 8)));
          }
          b.use(WOOD_PALE, { vary: 0.03 }).tube([[0, 0.034, -0.06], [0, 0.034, 0.34]], 0.01, 5);
          b.use('#f0bd68', { glow: 1, vary: 0 }).move(0, 0.034, 0.34, () => b.pitch(Math.PI / 2, () => b.lathe([[0.012, -0.01], [0.026, 0.01], [0, 0.075]], 6, { smooth: false })));
        }));
      });
    },
    decor: (b) => {
      ladder(b, [0.22, base - 0.02, 0.32], [0.19, deck + 0.05, 0.305], 0.045);
      heap(b, -0.32, 0.16, 0.065, 5, 0.032, [STONE, '#a19a8e']);
    },
  };
})();
/** Un bouclier de bois peint, léger, face à +z. */
export function roundShield(b: Builder, r: number): void {
  b.pitch(Math.PI / 2, () => {
    b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.2 }).lathe([[r, -0.004], [r, 0.01], [r * 0.4, 0.024]], 9);
    b.use(CREAM, { vary: 0, snow: 0.2 }).lathe([[r * 0.4, 0.024], [r * 0.3, 0.03]], 9);
    b.use('#e0a24c', { glow: 1, vary: 0, snow: 0.1 }).lathe([[r * 0.3, 0.026], [r * 0.2, 0.046], [0, 0.052]], 8);
  });
}

/** Médiéval : une tour ronde, ses mâchicoulis, ses créneaux, un guetteur sous sa poivrière. */
export const machicolated: Craft = (() => {
  const radius = (y: number): number => (y < 0.3 ? 0.335 - y * 0.18 : 0.281 - (y - 0.3) * 0.022);
  const top = 1.72;
  const n = 14;
  const wide = 0.355;
  const [r, y0, y1] = [0.185, top + 0.05, top + 0.47];
  return {
    seed: 3083,
    base: (b) => {
      ground(b, (a) => 0.4 + 0.01 * Math.sin(a * 3), 5, '#b59a70');
    },
    walls: (b) => {
      b.use('#a2967f', { vary: 0.015, snow: 0.3 }).lathe([[radius(0) + 0.02, -0.3], [radius(0), 0], [radius(0.3), 0.3], [radius(top), top]], 18);
      blocks(b, drum(radius, 0.0, top - 0.02), 11, 0.145, (row, k) => b.use(ASHLAR[(k * 2 + row) % 3], { vary: 0.07, snow: 0.4 }), { depth: 0.014, closed: true, share: 0.8 });
      // Les mâchicoulis : corbeaux, arcs sombres, chemin de ronde.
      for (let k = 0; k < n; k++) b.turn((k * TAU) / n, () => b.move(0, top - 0.17, radius(top) - 0.01, () => {
        b.use(ASHLAR[2], { vary: 0.05, snow: 0.3 });
        b.turn(-Math.PI / 2, () => b.slab([[0, 0], [0.03, 0.0], [0.05, 0.05], [0.075, 0.07], [0.09, 0.13], [0.09, 0.17], [0, 0.17]], 0.05));
      }));
      b.use('#c3b79f', { vary: 0.015, snow: 0.4 }).lathe([[radius(top), top - 0.005], [wide, top], [wide + 0.012, top + 0.012], [wide + 0.012, top + 0.035], [wide, top + 0.045], [wide, top + 0.16], [wide - 0.05, top + 0.16], [wide - 0.05, top + 0.05], [0, top + 0.052]], 20);
      blocks(b, drum(() => wide, top + 0.05, top + 0.155), 1, 0.12, (_, k) => b.use(ASHLAR[k % 3], { vary: 0.06, snow: 0.4 }), { depth: 0.012, closed: true });
      for (let k = 0; k < 10; k++) b.turn(((k + 0.5) * TAU) / 10, () => b.move(0, top + 0.158, wide - 0.026, () => {
        b.use(ASHLAR[k % 3], { vary: 0.05, snow: 0.4 });
        loft(b, oblong(0.115, 0.055, 0.008), [[0, 0], [0, 0.1], [-0.012, 0.115]]);
        if (k % 2) b.move(0, 0.03, 0.03, () => roundShield(b, 0.052));
      }));
      // Meurtrières, bannières, la porte et ses marches.
      for (const [a, y] of [[0.9, 0.62], [-1.1, 0.85], [2.6, 0.7], [3.9, 1.05], [0.55, 1.15]]) b.turn(a, () => b.move(0, y, radius(y) + 0.008, () => sash(b, 0.034, 0.13, { frame: ASHLAR[2], pane: DARK, bars: [0, 0], edge: 0.02 })));
      b.move(0, 0.94, radius(0.9) + 0.006, () => sash(b, 0.07, 0.15, { frame: ASHLAR[2], lit: true, round: true, bars: [1, 1], edge: 0.02 }));
      for (const s of [-1, 1]) b.turn(s * 0.62, () => b.move(0, top - 0.19, radius(top) + 0.045, () => hanging(b, 0.115, 0.46)));
      b.move(0, 0.055, radius(0.1) + 0.002, () => roundDoor(b, 0.115, { frame: ASHLAR[2], sill: '#b6a98f', metal: '#4a4542', step: 0.09 }));
    },
    roof: (b) => {
      // La poivrière du guetteur.
      b.use(PLASTER, { vary: 0.02, snow: 0.2 }).lathe([[r, y0], [r, y1]], 12);
      b.use(OAK, { vary: 0.06, snow: 0.2 });
      for (let k = 0; k < 12; k++) b.turn(((k + 0.5) * TAU) / 12, () => b.move(0, 0, r * 0.965, () => timber(b, 0, y0, 0, y1, 0.022, 0.014)));
      for (const y of [y0 + 0.17, y1 - 0.04]) b.move(0, y, 0, () => b.lathe([[r, 0], [r + 0.014, 0.003], [r + 0.014, 0.027], [r, 0.03]], 12));
      for (let k = 0; k < 6; k++) b.turn((k * TAU) / 6, () => b.move(0, y0 + 0.215, r * 0.968, () => sash(b, 0.06, 0.13, { frame: OAK, lit: k % 2 === 0, round: true, bars: [0, 0], edge: 0.01 })));
      tiles(b, crown({ rx: 0.29, low: y1 - 0.03, high: 2.78, belly: -0.07 }), { rows: 8, wide: 0.072, tip: 0.5, closed: true, paint: ringed(b, TILE, [0, 2, 3, 4, 5, 6, 7], [1]) });
      b.use('#d9a441', { glow: 1, snow: 0.3 }).move(0, 2.74, 0, () => b.lathe([[0.03, -0.03], [0.014, 0.02], [0.028, 0.045], [0.01, 0.07], [0, 0.08]], 8));
      pennon(b, [0, 2.78, 0], 0.32, 0.012, 0.32);
    },
    trade: (b) => {
      // Un brasero d'alerte, du lierre.
      b.turn(2.5, () => b.move(0, top + 0.05, 0.25, () => { b.use('#4a4542', { snow: 0.2 }).lathe([[0.02, 0], [0.012, 0.05], [0.04, 0.1], [0.045, 0.13], [0, 0.11]], 8); b.use('#ff9a3c', { glow: 2, snow: 0 }).lathe([[0.036, 0.12], [0.02, 0.17], [0, 0.2]], 6, { smooth: false }); }));
    },
    decor: (b) => {
      for (let k = 0; k < 46; k++) { const y = b.random() ** 1.3 * 0.95; const a = -0.85 - b.random() * 0.75 * (1.1 - y); const q = radius(y) + 0.02; b.use(k % 3 ? '#6e9f48' : '#93bb58', { vary: 0.12, snow: 0.7, sway: 0.01 }).leaf([Math.sin(a) * q, y, Math.cos(a) * q], [Math.sin(a), 0.15, Math.cos(a)], 0.075, 0.9 + b.random() * 0.2, 0.01, 0.55); }
    },
  };
})();

/** Industriel : un fût de brique à huit pans, une galerie de fonte, le projecteur sous son dôme de cuivre. */
export const searchlight: Craft = (() => {
  const [y1, deck] = [1.62, 1.72];
  const plan = round(1, 8, TAU / 16);
  const radius = (y: number): number => 0.3 - (y / y1) * 0.085;
  const eave = 2.18;
  return {
    seed: 3084,
    base: (b) => {
      ground(b, (a) => 0.4 + 0.01 * Math.sin(a * 4), 5, '#b9a68c');
    },
    walls: (b) => {
      const facet = (k: number): Spot => (u, v) => { const y = lerp(0.1, y1 - 0.03, v); const r = radius(y); const [p, q] = [plan[k], plan[(k + 1) % 8]]; return [lerp(p[0], q[0], u) * r, y, lerp(p[1], q[1], u) * r]; };
      b.use(DRESSED, { vary: 0.02, snow: 0.5 });
      loft(b, round(0.3, 8, TAU / 16), [[0.05, -0.3], [0.05, 0.05], [0.02, 0.09], [0, 0.1]], false);
      b.use(BRICK, { vary: 0.012, snow: 0.2 });
      loft(b, round(0.3, 8, TAU / 16), [[0, 0.09], [radius(y1) - 0.3, y1]], false);
      for (let k = 0; k < 8; k++) {
        bricksOn(b, facet(k), 44, 3, KILN, 0.26);
        // Une chaîne de pierre à chaque arête.
        b.use(DRESSED, { vary: 0.03, snow: 0.3 }).tube([0, 0.5, 1].map((v) => { const p = facet(k)(0, v); return [p[0] * 0.985, p[1], p[2] * 0.985] as Vec3; }), 0.021, 5);
      }
      const belt = (y: number, h: number, out: number, paint: () => void): void => { paint(); loft(b, round(1, 8, TAU / 16).map(([x, z]): Flat => [x * radius(y), z * radius(y)]), [[0, y - 0.012], [out, y], [out, y + h], [0, y + h + 0.012]], false); };
      for (const y of [0.56, 1.06]) belt(y, 0.035, 0.024, () => b.use(DRESSED, { vary: 0.02, snow: 0.6 }));
      belt(1.32, 0.12, 0.014, () => b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.3 }));
      for (const y of [1.29, 1.45]) belt(y, 0.024, 0.026, () => b.use(DRESSED, { vary: 0, snow: 0.5 }));
      for (const [k, y, lit] of [[7.5, 0.7, 1], [1.5, 0.95, 0], [3.5, 0.7, 1], [5.5, 0.95, 0], [7.5, 1.12, 0]]) b.turn(((k + 0.5) * TAU) / 8, () => b.move(0, y, radius(y + 0.08) * Math.cos(TAU / 16) + 0.006, () => b.pitch(-0.05, () => sash(b, 0.072, 0.15, { frame: DRESSED, round: true, lit: !!lit, bars: [1, 1], edge: 0.018 }))));
      b.move(0, 0.07, 0.3 * Math.cos(TAU / 16) + 0.002, () => roundDoor(b, 0.108, { frame: DRESSED, sill: DRESSED, metal: '#d9a441', step: 0.125 }));
      // La galerie : consoles, plancher de fonte, garde-corps.
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => { b.tube([[0, y1 - 0.13, 0.205], [0, y1 - 0.02, 0.24], [0, deck - 0.02, 0.345]], 0.012, 5); b.tube([[0, y1 - 0.04, 0.21], [0, deck - 0.02, 0.25]], 0.009, 4); });
      b.lathe([[0.2, y1 - 0.01], [0.215, y1], [0.215, deck - 0.03], [0.37, deck - 0.02], [0.38, deck], [0.365, deck + 0.012], [0, deck + 0.014]], 16);
      const rail = (y: number, q: number): void => void b.tube(Array.from({ length: 17 }, (_, k) => [Math.sin((k * TAU) / 16) * 0.355, y, Math.cos((k * TAU) / 16) * 0.355] as Vec3), q, 4);
      rail(deck + 0.17, 0.011);
      rail(deck + 0.045, 0.007);
      for (let k = 0; k < 16; k++) { const a = (k * TAU) / 16; const c = ((k + 1) * TAU) / 16; const at = (t: number, y: number): Vec3 => [Math.sin(t) * 0.355, y, Math.cos(t) * 0.355]; b.tube([at(a, deck), at(a, deck + 0.17)], 0.008, 4); b.tube([at(a, deck + 0.05), at(c, deck + 0.165)], 0.005, 3); }
      for (let k = 0; k < 8; k++) if (k !== 7 && k !== 0) b.turn(((k + 0.5) * TAU) / 8, () => b.move(0, deck + 0.05, 0.362, () => { b.use(k % 2 ? CREAM : WHITE, { tint: k % 2 ? 0 : 1, vary: 0, snow: 0.2 }); const line: Flat[] = [[0, -0.02], [0.05, 0.05], [0, 0.12], [-0.05, 0.05]]; plate(b, line, 0.006); b.face([...line].reverse().map(([x, y]): Vec3 => [x, y, 0])); }));
    },
    roof: (b) => {
      // Le dôme, ses huit colonnettes, le collier d'ardoises.
      b.use(IRON, { vary: 0.02, snow: 0.3 });
      for (let k = 0; k < 8; k++) b.turn(((k + 0.5) * TAU) / 8, () => { b.tube([[0, deck, 0.265], [0, eave, 0.265]], 0.012, 5); b.tube([[0, eave - 0.1, 0.268], [0.0, eave - 0.02, 0.31]], 0.008, 3); });
      b.use(DRESSED, { vary: 0.01, snow: 0.3 }).lathe([[0.25, eave - 0.03], [0.33, eave - 0.012], [0.345, eave + 0.012], [0.33, eave + 0.03]], 16);
      tiles(b, crown({ rx: 0.345, low: eave + 0.02, high: 2.6, belly: 0.06 }), { rows: 5, wide: 0.066, tip: 0.3, thick: 0.013, closed: true, under: '#35424f', to: 0.8, paint: ringed(b, SLATE, [2, 3], [1, 4]) });
      b.use(COPPER, { vary: 0.03, snow: 0.8 }).lathe([[0.1, 2.49], [0.105, 2.52], [0.07, 2.55], [0.03, 2.6], [0.045, 2.63], [0.012, 2.68], [0, 2.7]], 12);
      pennon(b, [0, 2.66, 0], 0.38, 0.011, 0.32);
    },
    trade: (b) => {
      // Le projecteur, sur sa fourche, tourné vers l'avant.
      b.move(0, deck + 0.014, 0.03, () => {
        b.use(IRON, { vary: 0.02, snow: 0.2 }).lathe([[0.09, 0], [0.085, 0.03], [0.035, 0.05], [0.03, 0.09]], 10);
        for (const s of [-1, 1]) b.tube([[0, 0.07, 0], [s * 0.13, 0.1, 0], [s * 0.15, 0.2, 0]], 0.014, 5);
        b.move(0, 0.21, 0, () => b.pitch(0.13, () => b.pitch(Math.PI / 2, () => {
          b.use('#d9a441', { glow: 1, vary: 0.02, snow: 0.2 }).lathe([[0, -0.13], [0.05, -0.125], [0.1, -0.085], [0.122, -0.03], [0.128, 0.09]], 16);
          b.use(IRON, { vary: 0, snow: 0.2 }).lathe([[0.128, 0.075], [0.142, 0.08], [0.142, 0.115], [0.122, 0.118]], 16);
          b.use('#ffe2a0', { glow: 2, snow: 0, vary: 0 }).lathe([[0.122, 0.105], [0.07, 0.122], [0, 0.128]], 16);
          b.use(IRON, { vary: 0, snow: 0 });
          for (const x of [-0.045, 0.045]) b.tube([[x, 0.123, -0.108], [x, 0.132, 0], [x, 0.123, 0.108]], 0.006, 3);
        })));
      });
    },
    decor: (b) => {
      gaslight(b, 0.3, 0.24, 0.28);
      b.move(-0.32, 0, 0.17, () => barrel(b, 0.8));
    },
  };
})();
/** Les mêmes briques, sur n'importe quelle surface. */
export function bricksOn(b: Builder, wall: Spot, rows: number, n: number, tones: readonly string[], share: number): void {
  for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) {
    if (b.random() > share) continue;
    const [u0, u1] = [i, i + 0.88].map((u) => clamp((u + 0.06 + (k % 2 ? 0.35 : 0)) / (n + 0.35), 0.06, 0.94));
    b.use(tones[Math.floor(b.random() * tones.length)], { vary: 0.06, snow: 0.3 }).face([over(wall, u0, (k + 0.1) / rows, 0.004), over(wall, u1, (k + 0.1) / rows, 0.004), over(wall, u1, (k + 0.9) / rows, 0.004), over(wall, u0, (k + 0.9) / rows, 0.004)]);
  }
}

/** Atomique : trois jambes, une cabine en soucoupe, la grande parabole. */
export const radar: Craft = (() => {
  return {
    seed: 3085,
    base: (b) => {
      plaza(b, (a) => 0.4 + 0.008 * Math.sin(a * 3), TERRAZZO, '#93b24d', 5, 0.86);
    },
    walls: (b) => {
      // Le mât rayé, ses jambes en ailerons.
      const stripes = 7;
      for (let k = 0; k < stripes; k++) { const [y0, y1] = [0.03 + (k * 1.42) / stripes, 0.03 + ((k + 1) * 1.42) / stripes]; const r = (y: number): number => 0.125 - y * 0.03; b.use(k % 2 ? WHITE : SHELLAC, { tint: k % 2 ? 1 : 0, vary: 0, snow: 0.2 }).lathe([[r(y0), y0], [r(y1), y1]], 14); }
      for (let k = 0; k < 3; k++) b.turn(((k + 0.5) * TAU) / 3, () => {
        b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).move(0, 0, 0, () => b.turn(-Math.PI / 2, () => b.slab([[0.06, 0.72], [0.31, -0.2], [0.39, -0.2], [0.34, 0.12], [0.22, 0.62], [0.17, 1.12], [0.19, 1.5], [0.06, 1.5]], 0.045)));
        b.use(MINT, { vary: 0, snow: 0.2 });
        for (const s of [-1, 1]) b.turn(s > 0 ? Math.PI / 2 : -Math.PI / 2, () => b.move(0, 0, 0.024, () => b.face((s > 0 ? [[-0.31, 0.06], [-0.27, 0.06], [-0.16, 0.6], [-0.12, 1.1], [-0.145, 1.1], [-0.195, 0.6]] : [[0.27, 0.06], [0.31, 0.06], [0.195, 0.6], [0.145, 1.1], [0.12, 1.1], [0.16, 0.6]]).map(([x, y]): Vec3 => [x, y, 0]))));
      });
      b.move(0, 0.04, 0.115, () => roundDoor(b, 0.105, { frame: SHELLAC, sill: SHELLAC, leaf: () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
        plate(b, disc(0.097, 0.14), 0.008);
        b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.055, 0.0085, () => b.face(disc(0.034, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
      } }));
      // La cabine : soucoupe, vitres penchées, casquette au collier peint.
      b.use(SHELLAC, { vary: 0, snow: 0.5 }).lathe([[0.1, 1.4], [0.16, 1.44], [0.3, 1.53], [0.375, 1.575], [0.385, 1.595], [0.37, 1.615], [0.315, 1.625]], 26);
      b.use(MINT, { vary: 0, snow: 0.2 }).lathe([[0.302, 1.524], [0.382, 1.572]], 26);
      const n = 16;
      const pane = (k: number, y: number): Vec3 => { const a = (k / n) * TAU; const r = lerp(0.3, 0.345, (y - 1.62) / 0.19); return [Math.sin(a) * r, y, Math.cos(a) * r]; };
      for (let k = 0; k < n; k++) {
        const lit = k % 5 === 1;
        b.use(lit ? LAMP : SEA, { glow: lit ? 2 : 1, snow: 0, vary: 0.03 }).face([pane(k, 1.62), pane(k + 1, 1.62), pane(k + 1, 1.81), pane(k, 1.81)]);
        b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube([pane(k, 1.615), pane(k, 1.815)], 0.009, 4);
      }
      b.use(SHELLAC, { vary: 0, snow: 0.9 }).lathe([[0.32, 1.8], [0.4, 1.815], [0.41, 1.83], [0.4, 1.848], [0.16, 1.9], [0, 1.905]], 26);
      frieze(b, (u, v) => { const r = lerp(0.4, 0.16, v); return [Math.sin(u * TAU) * r, lerp(1.848, 1.9, v), Math.cos(u * TAU) * r]; }, 0.24, 0.98, 18, 0.008, 0.2);
      // La coursive des guetteurs, devant les vitres.
      const walk = (k: number, y: number): Vec3 => [Math.sin((k * TAU) / 24) * 0.376, y, Math.cos((k * TAU) / 24) * 0.376];
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).tube(Array.from({ length: 25 }, (_, k) => walk(k, 1.69)), 0.0075, 4);
      for (let k = 0; k < 12; k++) b.tube([walk(k * 2 + 1, 1.605), walk(k * 2 + 1, 1.69)], 0.0055, 3);
      // Sous la soucoupe : des nervures et des hublots.
      for (let k = 0; k < 12; k++) b.turn((k * TAU) / 12, () => {
        b.use(SHELLAC, { vary: 0, snow: 0.2 });
        bar(b, [0, 1.36, 0.1], [0, 1.545, 0.335], 0.014, 0.03, [1, 0, 0]);
        if (k % 2) return;
        b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(0, 1.845, 0.402, () => b.ball(0.014, 0.014, 0.014, { detail: 0 }));
      });
    },
    roof: (b) => {
      // Le mât du fanion, et son étoile.
      b.use(SHELLAC, { vary: 0, snow: 0.4 }).tube([[-0.16, 1.86, -0.24], [-0.16, 2.5, -0.24]], [0.014, 0.009], 5);
      pennon(b, [-0.16, 2.48, -0.24], 0.4, 0.009, 0.32);
      b.move(-0.16, 2.96, -0.24, () => starburst(b, 0.085, 12));
    },
    trade: (b) => {
      // La parabole, sur sa fourche, tournée vers le ciel et l'avant.
      b.use(SHELLAC, { vary: 0, snow: 0.6 }).lathe([[0.13, 1.89], [0.12, 1.94], [0.06, 1.97], [0.05, 2.06]], 14);
      b.use(CHROME, { glow: 1, vary: 0.02, snow: 0.3 });
      for (const s of [-1, 1]) b.tube([[0, 2.03, 0], [s * 0.13, 2.08, -0.03], [s * 0.15, 2.22, -0.05]], 0.016, 5);
      b.move(0, 2.26, -0.03, () => b.turn(0.35, () => b.pitch(0.95, () => {
        const bowl = (r: number): number => (r / 0.37) ** 2 * 0.135;
        const rings = [0, 0.1, 0.2, 0.29, 0.37];
        b.use(SHELLAC, { vary: 0, snow: 0.7 }).lathe([[0.37, bowl(0.37) - 0.012], ...[0.29, 0.2, 0.1].map((r): Flat => [r, bowl(r) - 0.014]), [0, -0.014]].map(([r, y]): Flat => [r, y]).reverse(), 24);
        for (let k = 1; k < rings.length; k++) b.use(k === 3 ? WHITE : k === 1 ? MINT : SHELLAC, { tint: k === 3 ? 1 : 0, vary: 0, snow: 0.6 }).lathe([[rings[k], bowl(rings[k])], [rings[k - 1], bowl(rings[k - 1])]], 24);
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.365, bowl(0.37) - 0.014], [0.382, bowl(0.37) - 0.006], [0.378, bowl(0.37) + 0.008], [0.362, bowl(0.37)]], 24);
        for (let k = 0; k < 8; k++) b.turn((k * TAU) / 8, () => b.tube([[0, -0.018, 0.04], [0, bowl(0.2) - 0.026, 0.2], [0, bowl(0.36) - 0.02, 0.36]], 0.009, 3));
        for (let k = 0; k < 3; k++) b.turn(((k + 0.5) * TAU) / 3, () => b.tube([[0, bowl(0.27), 0.27], [0, 0.3, 0.012]], 0.0065, 4));
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).move(0, 0.27, 0, () => b.lathe([[0, 0], [0.034, 0.014], [0.028, 0.045], [0, 0.06]], 10));
        b.use('#ffd98a', { glow: 2, vary: 0, snow: 0 }).move(0, 0.345, 0, () => b.ball(0.022, 0.022, 0.022, { detail: 1 }));
        b.use(CHROME, { vary: 0, snow: 0.3 }).move(0, -0.09, 0, () => b.lathe([[0.045, 0], [0.05, 0.02], [0.05, 0.07], [0.02, 0.08]], 10));
      })));
    },
    decor: (b) => {
      for (const [a, s] of [[1.3, 0.08], [-2.1, 0.09], [3.0, 0.07]]) agave(b, Math.sin(a) * 0.3, 0.03, Math.cos(a) * 0.3, s, 9);
      for (const [a, s] of [[0.62, 0.042], [-0.85, 0.05], [2.0, 0.045]]) shrub(b, Math.sin(a) * 0.32, 0.05, Math.cos(a) * 0.32, s, 9, '#6b9f49', '#c6de84');
    },
  };
})();

/** Stellaire : une flèche en bouton de fleur, la perle qui émet, trois boucliers doux qui tournent autour. */
export const spire: Craft = (() => {
  return {
    seed: 3086,
    base: (b) => {
      plaza(b, (a) => 0.4 + 0.008 * Math.sin(a * 3), '#ede3d3', '#8fb552', 6, 0.88);
    },
    walls: (b) => {
      ceramic(b);
      b.lathe([[0.36, -0.2], [0.36, 0.04], [0.34, 0.058], [0.2, 0.062]], 24);
      // Trois lames de céramique qui se vrillent autour d'un cœur de bois.
      b.use(HONEY, { vary: 0.03, snow: 0.2 }).lathe([[0.15, 0.05], [0.1, 0.45], [0.075, 1.1], [0.06, 1.75], [0.07, 2.02]], 12);
      for (let k = 0; k < 6; k++) b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, 0.42 + k * 0.27, 0, () => b.lathe([[0.112 - k * 0.009, 0], [0.118 - k * 0.009, 0.007], [0.112 - k * 0.009, 0.014]], 12));
      const line = (v: number): Flat => [0.305 * (1 - v) ** 1.7 + 0.085 + 0.13 * clamp((v - 0.72) / 0.28, 0, 1) ** 1.6, 0.05 + v * 2.2];
      for (let q = 0; q < 3; q++) {
        const blade: Spot = (u, w) => { const v = clamp(w, 0, 1); const [r, y] = line(v); const span = 0.2 - 0.05 * Math.sin(v * Math.PI) - 0.13 * v ** 6; const a = (q / 3 + 0.115 + v * 0.42 + (u - 0.5) * span) * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
        shell(b, blade, 3, 16, 0.02, () => ceramic(b), () => honey(b), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.5 }));
        b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).tube([0.12, 0.25, 0.4, 0.55, 0.7, 0.82].map((v) => over(blade, 0.5, v, 0.003)), [0.004, 0.008, 0.009, 0.009, 0.008, 0.003], 4);
      }
      // Deux balcons plantés.
      for (const [y, r, n] of [[0.86, 0.215, 8], [1.42, 0.175, 6]]) {
        ceramic(b);
        b.lathe([[0.07, y - 0.07], [r * 0.8, y - 0.02], [r, y], [r, y + 0.035], [r - 0.025, y + 0.038], [r - 0.03, y + 0.02]], 20);
        b.use('#7a5a3d', { snow: 0.7 }).lathe([[r - 0.028, y + 0.022], [0.06, y + 0.026]], 16);
        for (let k = 0; k < n; k++) { const a = (k / n) * TAU; shrub(b, Math.sin(a) * (r - 0.06), y + 0.05, Math.cos(a) * (r - 0.06), 0.046 + b.random() * 0.014, 6, k % 3 ? '#6b9f49' : '#7fae86', k % 3 ? '#c6de84' : '#d9e8c0'); }
        for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * TAU; for (let q = 0; q < 2; q++) b.use(q ? '#a9cf68' : '#7fb04f', { vary: 0.1, sway: 0.03, snow: 0.6 }).blade([Math.sin(a) * (r - 0.012), y + 0.04, Math.cos(a) * (r - 0.012)], [Math.sin(a + q * 0.3) * 0.5, -0.8 + q * 0.3, Math.cos(a + q * 0.3) * 0.5], 0.13 - q * 0.03, 0.032, [Math.sin(a), 0.5, Math.cos(a)], 1, 0.03, 0.03); }
      }
      b.move(0, 0.06, 0.21, () => roundDoor(b, 0.105, { frame: CERAMIC, sill: HONEY, deep: 0.06, leaf: () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
        plate(b, disc(0.097, 0.14), 0.008);
        b.use(AQUA, { glow: 3, snow: 0, vary: 0 }).move(0, 0.055, 0.0085, () => b.face(disc(0.034, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
      } }));
    },
    roof: (b) => {
      // La perle, son anneau, la pointe et le fanion.
      b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(0, 2.3, 0, () => b.ball(0.115, 0.125, 0.115, { detail: 2 }));
      b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).move(0, 2.3, 0, () => { b.lathe([[0.118, -0.012], [0.128, 0], [0.118, 0.012]], 20); b.move(0, 0.115, 0, () => b.lathe([[0.05, 0], [0.03, 0.02], [0.01, 0.06], [0.006, 0.12]], 8)); });
      b.move(0, 2.12, 0, () => b.roll(0.08, () => b.pitch(0.1, () => halo(b, 0.33, 0.045, 20))));
      pennon(b, [0, 2.44, 0], 0.5, 0.009, 0.3);
    },
    trade: (b) => {
      // Le bouclier doux : ceux des anciens guetteurs, en porcelaine doublée de bois, qui flottent autour du fût.
      for (let q = 0; q < 3; q++) b.turn((q / 3 + 0.02) * TAU, () => b.move(0, 1.17 + q * 0.07, 0.355, () => b.pitch(Math.PI / 2, () => b.size(1, 1, 1.28, () => {
        honey(b);
        b.lathe([[0, 0.012], [0.08, 0.006], [0.148, -0.012]], 18);
        b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 }).lathe([[0.146, -0.012], [0.156, -0.006], [0.154, 0.004], [0.142, 0.008]], 18);
        team(b, 0);
        b.lathe([[0.143, 0.006], [0.108, 0.024], [0.07, 0.034]], 18);
        cream(b, 0);
        b.lathe([[0.07, 0.034], [0.028, 0.041]], 18);
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.03, 0.039], [0.024, 0.052], [0, 0.06]], 12);
      }))));
    },
    decor: (b) => {
      for (const [a, s] of [[1.2, 0.05], [-1.3, 0.055], [2.6, 0.05], [-2.4, 0.045]]) shrub(b, Math.sin(a) * 0.32, 0.07, Math.cos(a) * 0.32, s, 8, '#6b9f49', '#c6de84');
    },
  };
})();

/** Foyers, huttes et tours, en pièces. */
export const HOMES: Record<string, Craft> = {
  'make:hearth@2': hall,
  'make:hearth@3': belfry,
  'make:hearth@4': cityHall,
  'make:hearth@5': civicCentre,
  'make:hearth@6': arboretum,
  'make:hut@2': longhouse,
  'make:hut@3': timbered,
  'make:hut@4': terrace,
  'make:hut@5': pavilion,
  'make:hut@6': shellHome,
  'make:tower@2': ballista,
  'make:tower@3': machicolated,
  'make:tower@4': searchlight,
  'make:tower@5': radar,
  'make:tower@6': spire,
};
export const EPOCHS: Record<string, () => MeshData> = Object.fromEntries(Object.entries(HOMES).map(([name, craft]) => [name, raise(craft)]));
