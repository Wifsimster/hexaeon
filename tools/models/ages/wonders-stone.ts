import { clamp, cross, dice, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { mix, type Builder, type MeshData } from '../lib/engine/mesh.ts';
import { along, cloth, CREAM, cream, facing, over, size, TAU, team, upright, WHITE, type Spot } from '../buildings.ts';
import {
  AMBER, AQUA, blooms, CERAMIC, ceramic, disc, GOLD, halo, HONEY, LAMP, honey, plate, raise, recast, roundDoor, shell, shrub, tiles, type Craft, type Draw, type Flat,
} from '../epochs.ts';

/**
 * Les Merveilles de la pierre : le Pic de cristal, sur la montagne, et la Forge solaire, sur le volcan. La roche s'ouvre dans les
 * deux cas ; l'une laisse pousser ce qu'elle cachait, l'autre se referme sur ce qu'elle a pris au ciel.
 * Le cœur est un modèle à part : le jeu le fait tourner autour de x = z = 0, et rien d'ici ne le traverse.
 */

// ------------------------------------------------------------- la trousse

/** Un point autour de l'axe : `u` en tours, 0 devant, un quart à droite. */
const polar = (u: number, r: number, y = 0): Vec3 => [Math.sin(u * TAU) * r, y, Math.cos(u * TAU) * r];
const gilt = (b: Builder): void => void b.use(GOLD, { glow: 1, vary: 0.01, snow: 0.3 });
/** Se placer sur un cercle, face au dehors. */
const about = (b: Builder, u: number, r: number, y: number, draw: () => void): void => void b.turn(u * TAU, () => b.move(0, y, r, draw));
/** Une perle bien ronde, à peu de frais. */
function bead(b: Builder, r: number, h = r): void { b.lathe([[0, -h], [r * 0.8, -h * 0.6], [r, 0.1 * h], [r * 0.7, h * 0.7], [0, h]], 8); }
/** Une bande de sol entre deux rayons, vue d'en haut ; sa hauteur peut changer d'un bord à l'autre. */
const band = (b: Builder, r0: number, y0: number, r1: number, y1: number, n: number, u0 = 0, u1 = 1): void => {
  for (let k = 0; k < n; k++) { const [a, c] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)]; b.face([polar(a, r1, y1), polar(c, r1, y1), polar(c, r0, y0), polar(a, r0, y0)]); }
};

// ------------------------------------------------ l'échafaudage des étoiles

/** La matière d'un chantier : le bois ou la pierre qui porte, la coque, la lumière dessous, la lampe au bout. */
interface Site { frame: Draw; shell: Draw; deck: readonly [string, string]; light: string; lamp: string }
const STAR: Site = { frame: honey, shell: (b) => ceramic(b), deck: [HONEY, '#dcac70'], light: AQUA, lamp: AMBER };
/** Un anneau de circulation entre deux rayons : la piste, la lisse où le joueur a sa part, un trait de lumière dessous. */
function catwalk(b: Builder, s: Site, r0: number, r1: number, y: number, u0: number, u1: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const [p, q] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)];
    b.use(s.deck[k % 2], { vary: 0.04, snow: 0.4 }).face([polar(p, r1 - 0.03, y), polar(q, r1 - 0.03, y), polar(q, r0, y), polar(p, r0, y)]);
    if (k % 4 < 2) s.shell(b); else team(b, 0);
    b.face([polar(p, r1, y - 0.03), polar(q, r1, y - 0.03), polar(q, r1 + 0.008, y + 0.05), polar(p, r1 + 0.008, y + 0.05)]).face([polar(p, r1 + 0.008, y + 0.05), polar(q, r1 + 0.008, y + 0.05), polar(q, r1 - 0.032, y + 0.05), polar(p, r1 - 0.032, y + 0.05)]).face([polar(q, r1 - 0.032, y - 0.004), polar(p, r1 - 0.032, y - 0.004), polar(p, r1 - 0.032, y + 0.05), polar(q, r1 - 0.032, y + 0.05)]);
    s.shell(b);
    b.face([polar(q, r0, y - 0.03), polar(p, r0, y - 0.03), polar(p, r0, y + 0.004), polar(q, r0, y + 0.004)]);
    b.use(s.light, { glow: 2, vary: 0, snow: 0 }).face([polar(q, r1, y - 0.03), polar(p, r1, y - 0.03), polar(p, r0, y - 0.03), polar(q, r0, y - 0.03)]);
  }
  if (u1 - u0 > 0.999) return;
  s.shell(b);
  for (const [u, side] of [[u0, 1], [u1, -1]] as const) { const end = [polar(u, r0, y - 0.03), polar(u, r1, y - 0.03), polar(u, r1 + 0.008, y + 0.05), polar(u, r1 - 0.032, y + 0.05), polar(u, r1 - 0.032, y + 0.002), polar(u, r0, y + 0.004)]; b.face(side > 0 ? end : end.reverse()); }
}
/** Un mât courbé comme une tige, une goutte de lumière au bout. */
function mast(b: Builder, s: Site, u: number, foot: number, head: number, top: number): void {
  s.frame(b);
  b.tube([polar(u, foot, -0.3), polar(u, foot, top * 0.3), polar(u, foot * 0.99, top * 0.7), polar(u, head - 0.04, top)], [0.036, 0.028, 0.022, 0.014], 6);
  b.use(s.lamp, { glow: 2, vary: 0, snow: 0 }).move(...polar(u, head - 0.045, top + 0.025), () => bead(b, 0.034, 0.042));
}
/** Une bâche rayée tendue sous un anneau. */
function tarp(b: Builder, u0: number, u1: number, r: number, y0: number, y1: number, n = 4): void {
  const sail: Spot = (u, v) => polar(lerp(u0, u1, u), r + 0.04 * Math.sin(u * Math.PI) * Math.sin((1 - v) * 2.2), lerp(y0, y1, v));
  cloth(b, sail, n, 2, (i) => (i % 2 ? cream(b, 0.012) : team(b, 0.012)));
}
/** Une abeille porteuse : le corps à la couleur du joueur, deux fils de lumière, et sa charge, dessinée dessous. */
function bee(b: Builder, s: Site, load: () => void): void {
  s.shell(b);
  b.lathe([[0, -0.036], [0.066, -0.026], [0.1, 0.006], [0.066, 0.04], [0, 0.054]], 10);
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[0.1, -0.006], [0.14, 0.005], [0.1, 0.018]], 12);
  b.use(s.lamp, { glow: 2, vary: 0, snow: 0 }).move(0, 0.012, 0.09, () => b.ball(0.028, 0.024, 0.024, { detail: 1 }));
  b.use(s.light, { glow: 2, vary: 0, snow: 0 });
  for (const q of [-1, 1]) b.tube([[q * 0.045, -0.012, 0], [q * 0.1, -0.22, 0]], 0.006, 3);
  load();
}

// ============================================================== la montagne

const CLIFF = ['#a7a198', '#979188', '#b6b0a6', '#9f9a95'] as const;
const SNOW = '#f7fbfd';
const ICE = '#a6dcf0';
const DEEP = '#5fb1d6';
const [AMETHYST, VIOLET, NIGHT] = ['#c9a9ee', '#9673d0', '#5d4197'];

/** La peau d'une roche, rang de points après rang de points ; la neige reste où c'est plat, au-dessus de `white`. */
function cliff(b: Builder, rings: ReadonlyArray<readonly Vec3[]>, o: { white?: number; moss?: number } = {}): void {
  const { white = 0.7, moss = 0 } = o;
  for (let r = 1; r < rings.length; r++) for (let k = 0; k < rings[r].length; k++) {
    const j = (k + 1) % rings[r].length;
    const [p, q, s, t] = [rings[r - 1][k], rings[r - 1][j], rings[r][j], rings[r][k]];
    const own = CLIFF[(k * 3 + r) % CLIFF.length];
    for (const tri of (k + r) % 2 ? [[p, q, s], [p, s, t]] : [[p, q, t], [q, s, t]]) {
      const n = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]));
      const l = size(n);
      if (l < 1e-6) continue;
      const up = n[1] / l;
      const y = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
      if (up > (y > white + 0.8 ? 0.4 : 0.58) && y > white) b.use(SNOW, { vary: 0.012, snow: 1 });
      else if (up > 0.62 && b.random() < moss) b.use('#93a05a', { vary: 0.08, snow: 1 });
      else b.use(mix(own, '#fff6e4', clamp(up, 0, 1) * 0.4), { vary: 0.06, snow: clamp(0.35 + up, 0.2, 1) });
      b.face(tri);
    }
  }
}
/** Un rocher en gradins, qui se resserre. Rend sa cime. */
function bluff(b: Builder, x: number, z: number, r: number, h: number, o: { sides?: number; steps?: number; oval?: number; foot?: number; slim?: number; white?: number; moss?: number; lean?: readonly [number, number] } = {}): Vec3 {
  const { sides = 7, steps = 3, oval = 1, foot = -0.35, slim = 0.6, white, moss, lean = [0, 0] } = o;
  const own = dice(Math.round(Math.abs(x * 31 + z * 17 + h * 7 + r * 3) * 1000));
  const any = (k: number): number => (own() - 0.5) * 2 * k;
  const spin = own() * 6;
  const angles = Array.from({ length: sides }, (_, k) => spin + ((k + any(0.36)) / sides) * TAU);
  let reach = angles.map(() => 0.82 + own() * 0.2);
  const pull = (1 - slim) ** (1 / steps);
  const ringOf = (f: number, y: number, chips: readonly number[]): Vec3[] => angles.map((a, k) => { const q = r * reach[k] * f; const up = Math.max(y, 0) / h; return [x + Math.sin(a) * q + lean[0] * up, y + chips[k], z + Math.cos(a) * q * oval + lean[1] * up]; });
  const rings: Vec3[][] = [ringOf(1.05, foot, angles.map(() => 0))];
  let y = 0;
  for (let s = 0; s < steps; s++) {
    y = h * ((s + 1 + (s < steps - 1 ? any(0.22) : -0.12)) / steps);
    const chips = angles.map(() => any((h / steps) * 0.14));
    rings.push(ringOf(0.97, y - 0.03, chips), ringOf(0.9, y, chips));
    reach = reach.map((q) => q * pull * (0.86 + own() * 0.26));
    if (s < steps - 1) rings.push(ringOf(0.98, y + 0.01, chips));
  }
  const tip: Vec3 = [x + lean[0] + any(r * 0.1), h, z + lean[1] + any(r * 0.1)];
  rings.push(angles.map(() => tip));
  cliff(b, rings, { white, moss });
  return tip;
}

/** Un petit cristal à cinq pans. */
function crystal(b: Builder, p: Vec3, dir: Vec3, r: number, h: number, color: string = ICE, glow: 1 | 2 | 3 = 1): void {
  const y = unit(dir);
  const x = unit(cross(y, [0.3, 0.1, 1]));
  facing(b, p, x, cross(x, y), () => { b.use(color, { vary: 0.05, snow: 0.15, glow }).lathe([[r * 0.8, -0.03], [r, h * 0.16], [r * 0.86, h * 0.72], [0, h]], 5, { smooth: false, rough: 0.06, spin: b.random() * 3 }); });
}
/** Un grand prisme : `n` pans, leurs arêtes abattues, la couleur du pied à la pointe. `line` : son profil, en parts de `r` et de `h`. */
const FACETS = ['#8ed0f0', '#dcf2ff', '#b3a6f0', '#f2faff', '#78c0ea', '#d0bdf7', '#b8e6fa', '#ffd9ee'] as const;
const SHAFT: readonly Flat[] = [[0.8, 0], [1, 0.24], [0.97, 0.5], [0.86, 0.7]];
function prism(b: Builder, p: Vec3, dir: Vec3, r: number, h: number, n: number, o: { spin?: number; line?: readonly Flat[]; foot?: string; pale?: number } = {}): void {
  const { spin = 0.3, line = SHAFT, foot = AMETHYST, pale = 0 } = o;
  const y = unit(dir);
  const x = unit(cross(y, [0.3, 0.1, 1]));
  const edge = 0.09;
  const rows = line.length - 1;
  facing(b, p, x, cross(x, y), () => {
    const at = (a: number, [q, v]: Flat): Vec3 => [Math.sin(spin + (a / n) * TAU) * q * r, v * h, Math.cos(spin + (a / n) * TAU) * q * r];
    const paint = (k: number, v: number): void => {
      const own = mix(FACETS[(k * 3) % FACETS.length], '#ffffff', pale + 0.22 * v);
      b.use(v < 0.42 ? mix(foot, own, v / 0.42) : own, { vary: 0.012, snow: 0.05, glow: k % 3 ? 3 : 2 });
    };
    const top = line[rows];
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < rows; j++) {
        paint(k, (line[j][1] + line[j + 1][1]) / 2);
        b.face([at(k + edge, line[j]), at(k + 1 - edge, line[j]), at(k + 1 - edge, line[j + 1]), at(k + edge, line[j + 1])]);
        b.use('#ffffff', { vary: 0, snow: 0.05, glow: 2 }).face([at(k - edge, line[j]), at(k + edge, line[j]), at(k + edge, line[j + 1]), at(k - edge, line[j + 1])]);
      }
      // La pointe : une arête haute, une basse, comme une pierre taillée.
      const crest = (i: number): Flat => (i % n) % 2 ? [top[0] * 0.5, lerp(top[1], 1, 0.52)] : [top[0] * 0.34, lerp(top[1], 1, 0.68)];
      paint(k + 1, 0.8);
      b.face([at(k, top), at(k + 1, top), at(k + 1, crest(k + 1))]);
      paint(k + 2, 0.9);
      b.face([at(k, top), at(k + 1, crest(k + 1)), at(k, crest(k))]);
      paint(k, 1);
      b.face([at(k, crest(k)), at(k + 1, crest(k + 1)), [0, h, 0]]);
    }
  });
}

interface Wing { side: 1 | -1; line: readonly Flat[]; eye: Flat; hollow: Flat; depth: number; lean: number; yaw: number }
/** La moitié droite, la plus haute, et la gauche : du pied de la charnière au bord, à la cime, et retour. */
const RIGHT: Wing = {
  side: 1, eye: [0.64, 1.28], hollow: [0.34, 0.7], depth: 0.45, lean: 0.15, yaw: 0.46,
  line: [[0.06, -0.35], [0.6, -0.35], [1.1, -0.35], [1.14, 0.3], [1.12, 0.7], [1.2, 1.0], [1.13, 1.36], [1.17, 1.62], [1.0, 1.94], [0.94, 2.28], [0.75, 2.44], [0.6, 2.86], [0.45, 2.54], [0.33, 2.24], [0.17, 2.02], [0.12, 1.6], [0.02, 1.25], [0.03, 0.7]],
};
const LEFT: Wing = {
  side: -1, eye: [0.62, 1.02], hollow: [0.33, 0.52], depth: 0.45, lean: 0.17, yaw: 0.46,
  line: [[0.06, -0.35], [0.6, -0.35], [1.08, -0.35], [1.13, 0.28], [1.1, 0.6], [1.18, 0.92], [1.08, 1.2], [1.04, 1.5], [0.84, 1.7], [0.74, 2.1], [0.58, 2.24], [0.42, 1.92], [0.26, 1.78], [0.12, 1.44], [0.02, 1.1], [0.03, 0.6]],
};
const HINGE = -0.62;
/** Se placer dans le plan de coupe d'une moitié : x le long de la coupe, z vers le dehors de la roche ouverte. */
const inwing = (b: Builder, w: Wing, draw: () => void): void => void b.move(0, 0, HINGE, () => b.turn(-w.side * w.yaw, () => b.pitch(-w.lean, draw)));
/** Une moitié de géode, grande comme une montagne : la roche dehors, l'agate sur la tranche, l'améthyste au creux. */
function wing(b: Builder, w: Wing, o: { grown?: number; crystals?: number } = {}): void {
  const { grown = 1, crystals = 1 } = o;
  const own = dice(w.side + 41);
  const kept = w.line.map(([x, y]): Flat => [x, y > 0 ? y * grown : y]);
  const line = w.side > 0 ? kept : kept.map(([x, y]): Flat => [-x, y]).reverse();
  const n = line.length;
  const eye: Flat = [w.eye[0] * w.side, w.eye[1] * grown];
  const rim = line.map(([x, y]): Flat => { const a = Math.atan2((y - eye[1]) / w.hollow[1], (x - eye[0]) / w.hollow[0]); return [eye[0] + Math.cos(a) * w.hollow[0], eye[1] + Math.sin(a) * w.hollow[1] * grown]; });
  const cut = (k: number, f: number, z = 0): Vec3 => { const [p, q] = [rim[k % n], line[k % n]]; return [lerp(p[0], q[0], f), lerp(p[1], q[1], f), z]; };
  inwing(b, w, () => {
    // La croûte, en gradins vers l'arrière.
    const rows: ReadonlyArray<readonly [number, number, number]> = [[1, 0, 0], [1.03, -0.16, 0.05], [0.95, -0.2, 0.04], [0.9, -0.46, 0.09], [0.78, -0.5, 0.05], [0.66, -0.86, 0.09], [0.4, -1, 0.05]];
    const rings = rows.map(([s, z, j], i) => line.map((own2, k): Vec3 => {
      const [x, y] = i === rows.length - 1 ? line[k - (k % 3)] : own2;
      const low = y < 0;
      if (i === rows.length - 1) return [eye[0] + (x - eye[0]) * s, low ? -0.35 : eye[1] + (y - eye[1]) * s, z * w.depth];
      return [eye[0] + (x - eye[0]) * lerp(s, 1, low ? 0.35 : 0) + (own() - 0.5) * j, low ? -0.35 : eye[1] + (y - eye[1]) * s + (own() - 0.5) * j * 1.6, z * w.depth + (own() - 0.5) * j];
    }));
    rings.push(line.map(() => [eye[0], eye[1] * 0.9, -w.depth * 1.04]));
    cliff(b, rings.map((q) => [...q].reverse()), { white: 0.9 });
    if (grown < 1) {
      // À peine fendue : la pierre brute, une première tache d'agate.
      for (const [f0, f1, c] of [[1, 0.3, '#d3ccc1'], [0.3, 0.05, '#efe4fb']] as const) for (let k = 0; k < n; k++) b.use(c, { vary: 0.03, snow: 0.3 }).face([cut(k, f0), cut(k + 1, f0), cut(k + 1, f1), cut(k, f1)]);
      const near = (k: number, f: number): Vec3 => { const p = cut(k, 0.05); return [lerp(eye[0], p[0], f), lerp(eye[1], p[1], f), 0]; };
      for (const [f0, f1, c] of [[1, 0.72, '#d8c8ee'], [0.72, 0.5, AMETHYST]] as const) for (let k = 0; k < n; k++) b.use(c, { vary: 0.02, snow: 0.2 }).face([near(k, f0), near(k + 1, f0), near(k + 1, f1), near(k, f1)]);
      b.use(VIOLET, { vary: 0.02, snow: 0, glow: 1 }).face(Array.from({ length: n }, (_, k) => near(k, 0.5)));
      return;
    }
    // La tranche polie : du gris au violet, un filet de glace.
    const cuts: ReadonlyArray<readonly [number, number, string, 0 | 1 | 3]> = [[1, 0.84, '#d3ccc1', 0], [0.84, 0.66, '#fbf6fd', 0], [0.66, 0.56, '#a98fe0', 1], [0.56, 0.36, '#efe4fb', 0], [0.36, 0.28, ICE, 3], [0.28, 0.1, AMETHYST, 1], [0.1, 0, VIOLET, 1]];
    for (const [f0, f1, c, glow] of cuts) for (let k = 0; k < n; k++) b.use(c, { vary: 0.015, snow: 0.2, glow }).face([cut(k, f0), cut(k + 1, f0), cut(k + 1, f1), cut(k, f1)]);
    // Le creux, et ce qui y pousse.
    const bowl = (k: number, a: number): Vec3 => { const p = rim[k % n]; return [eye[0] + (p[0] - eye[0]) * Math.cos(a), eye[1] + (p[1] - eye[1]) * Math.cos(a), -Math.sin(a) * w.depth * 0.8]; };
    const deep = [0, 0.55, 1.05, 1.56];
    for (let j = 0; j < 3; j++) for (let k = 0; k < n; k++) b.use([VIOLET, mix(VIOLET, NIGHT, 0.55), NIGHT][j], { vary: 0.07, snow: 0, glow: 1 }).face([bowl(k, deep[j]), bowl(k + 1, deep[j]), bowl(k + 1, deep[j + 1]), bowl(k, deep[j + 1])]);
    const count = Math.round(54 * crystals);
    for (let k = 0; k < count; k++) {
      const a = k * 2.39996;
      const f = Math.sqrt((k + 0.5) / count) * 1.02;
      const deepAt = -Math.sqrt(Math.max(0, 1 - Math.min(1, f) ** 2)) * w.depth * 0.78;
      const o3: Vec3 = [eye[0] + Math.cos(a) * w.hollow[0] * f, eye[1] + Math.sin(a) * w.hollow[1] * f, deepAt];
      const s = 0.7 + own() * 0.7;
      crystal(b, o3, [-Math.cos(a) * f * 0.8 + (own() - 0.5) * 0.4, -Math.sin(a) * f * 0.6 + 0.2, 0.9], 0.036 * s, 0.17 * s, [AMETHYST, VIOLET, '#e4d2fa', '#b48be4'][k % 4], k % 4 === 2 ? 3 : 1);
    }
  });
}

/** Une coulée d'eau de fonte : un ruban qui luit, des filets blancs, l'écume au pied. */
function cascade(b: Builder, path: readonly Vec3[], w: number, side: Vec3, foam = true): void {
  const e = unit(side);
  const at = (k: number, f: number, lift: number): Vec3 => { const [p, q] = [path[Math.max(0, k - 1)], path[Math.min(path.length - 1, k + 1)]]; const n = unit(cross(e, sub(p, q))); return [0, 1, 2].map((i) => path[k][i] + e[i] * f * w * 0.5 + n[i] * lift) as unknown as Vec3; };
  for (let k = 1; k < path.length; k++) {
    b.use(k % 2 ? AQUA : '#8fdcea', { glow: 1, vary: 0.03, snow: 0 }).face([at(k, -1, 0), at(k, 1, 0), at(k - 1, 1, 0), at(k - 1, -1, 0)]);
    b.use('#f4feff', { glow: 1, vary: 0, snow: 0 });
    for (const [f, d] of [[-0.86, 0.14], [-0.22, 0.09], [0.34, 0.12], [0.8, 0.1]]) b.face([at(k, f - d, 0.006), at(k, f + d, 0.006), at(k - 1, f + d * 0.5, 0.006), at(k - 1, f - d * 0.5, 0.006)]);
  }
  if (!foam) return;
  const end = path[path.length - 1];
  for (let k = 0; k < 5; k++) { const f = (k - 2) / 2.4; b.use('#f4feff', { glow: 1, vary: 0.02, snow: 0 }).move(end[0] + e[0] * f * w * 0.6, end[1] + 0.004, end[2] + e[2] * f * w * 0.6, () => bead(b, w * 0.17, w * 0.11)); }
}
/** Un bassin rond, sa margelle, l'eau qui luit et deux rides. */
function pool(b: Builder, r: number, y: number, h: number): void {
  ceramic(b);
  b.lathe([[r + 0.045, -0.3], [r + 0.045, y + h - 0.015], [r + 0.03, y + h], [r + 0.005, y + h], [r, y]], 20);
  b.use('#7fd6e2', { glow: 1, vary: 0, snow: 0 }).lathe([[r, y + h * 0.6], [r * 0.72, y + h * 0.62]], 20);
  b.use(AQUA, { glow: 1, vary: 0, snow: 0 }).lathe([[r * 0.72, y + h * 0.62], [0, y + h * 0.63]], 16);
  b.use('#f4feff', { glow: 1, vary: 0, snow: 0 }).lathe([[r * 0.52, y + h * 0.66], [r * 0.47, y + h * 0.66]], 18);
}
/** Un bloc courbe, entre deux rayons et deux angles : une marche, un parapet, un claveau. */
function wedge(b: Builder, r0: number, r1: number, u0: number, u1: number, y0: number, y1: number, n = 1): void {
  for (let k = 0; k < n; k++) {
    const [a, c] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)];
    const [p, q, s, t] = [polar(a, r1), polar(c, r1), polar(c, r0), polar(a, r0)];
    const up = (v: Vec3, y: number): Vec3 => [v[0], y, v[2]];
    b.face([up(p, y1), up(q, y1), up(s, y1), up(t, y1)]).face([up(p, y0), up(q, y0), up(q, y1), up(p, y1)], 0.94).face([up(s, y0), up(t, y0), up(t, y1), up(s, y1)], 0.9).face([up(t, y0), up(s, y0), up(q, y0), up(p, y0)], 0.8);
    if (!k) b.face([up(t, y0), up(p, y0), up(p, y1), up(t, y1)], 0.92);
    if (k === n - 1) b.face([up(q, y0), up(s, y0), up(s, y1), up(q, y1)], 0.92);
  }
}
/** La cellule du veilleur : un dôme de céramique, sa calotte aux couleurs du joueur, la lampe allumée. */
function cell(b: Builder, s: number, door = false): void {
  const dome: Spot = (u, v) => { const a = clamp(v, 0, 1) * Math.PI * 0.5; const q = 0.2 * Math.cos(a) ** 0.8; return [Math.sin(u * TAU) * q, 0.03 + Math.sin(a) * 0.3, Math.cos(u * TAU) * q]; };
  b.size(s, s, s, () => {
    ceramic(b, '#dfe6e6');
    b.lathe([[0.25, -0.12], [0.25, 0.02], [0.235, 0.035], [0.2, 0.036]], 16);
    ceramic(b);
    b.lathe(Array.from({ length: 6 }, (_, k): Flat => { const p = dome(0, (k / 5) * 0.62); return [p[2], p[1]]; }), 16);
    tiles(b, dome, { rows: 3, from: 0.5, to: 0.96, wide: 0.09, tip: 0.55, thick: 0.014, closed: true, under: '#dfe6e6', paint: (row, k) => (row === 1 || (row === 0 && k % 2) ? team(b, 0) : cream(b, 0)) });
    gilt(b);
    b.move(0, 0.32, 0, () => b.lathe([[0.03, 0], [0.034, 0.012], [0.01, 0.025]], 8));
    crystal(b, [0, 0.33, 0], [0, 1, 0], 0.026, 0.13, ICE, 3);
    // La porte et deux hublots ; sans porte, ce n'est qu'une grosse lanterne.
    if (door) b.move(0, 0.03, 0.185, () => {
      b.use('#d3e4ea', { vary: 0, snow: 0.4 });
      plate(b, disc(0.088, 0.2, 10), 0.03);
      b.use(WHITE, { tint: 1, vary: 0, snow: 0 }).move(0, 0.006, 0.03, () => plate(b, disc(0.07, 0.18, 10), 0.004));
      b.use('#fff3c4', { glow: 2, vary: 0, snow: 0 }).move(0, 0.04, 0.0355, () => b.face(disc(0.026, 0, 8).map(([x, y]): Vec3 => [x, y, 0])));
    });
    for (const u of door ? [0.3, -0.3] : [0, 0.33, -0.33]) { const p = dome(u, 0.3); b.move(...p, () => b.turn(u * TAU, () => b.pitch(-0.32, () => { b.use(DEEP, { glow: 1, vary: 0, snow: 0.2 }); b.move(0, -0.045, -0.012, () => plate(b, disc(0.045, 0, 10), 0.024)); b.use(LAMP, { glow: 2, vary: 0, snow: 0 }).move(0, -0.032, 0.0135, () => b.face(disc(0.032, 0, 10).map(([x, y]): Vec3 => [x, y, 0]))); }))); }
  });
}
/** Une étoffe longue, à la couleur du joueur, sur sa barre d'or ; elle pend de y = 0. */
function drape(b: Builder, w: number, h: number): void {
  const flag: Spot = (u, v) => [(u - 0.5) * w, (v - 1) * h, 0.012 * Math.sin(v * 5 + u * 2)];
  cloth(b, flag, 2, 6, (_, j) => (j === 1 || j === 4 ? cream(b, 0.01) : team(b, 0.01)));
  for (const q of [0, 1]) { team(b, 0.01); b.face([flag(q / 2, 0), [(q / 2 - 0.25) * w, -h - w * 0.35, 0.004], flag((q + 1) / 2, 0)]); }
  gilt(b);
  b.tube([[-w * 0.62, 0.004, 0], [w * 0.62, 0.004, 0]], 0.014, 5);
  for (const q of [-1, 1]) b.move(q * w * 0.64, 0.004, 0, () => bead(b, 0.024, 0.024));
}
/** Un œil-de-bœuf dans la roche : quelqu'un habite là. */
function eyelet(b: Builder, r: number): void {
  const wheel = (q: number, z: number): Vec3[] => Array.from({ length: 12 }, (_, k): Vec3 => [Math.cos((k / 12) * TAU) * q, Math.sin((k / 12) * TAU) * q, z]);
  ceramic(b);
  plate(b, wheel(r * 1.35, 0).map(([x, y]): Flat => [x, y]), 0.035);
  b.use('#ffc76a', { glow: 2, vary: 0, snow: 0 }).face(wheel(r, 0.038));
  b.use('#fff0c0', { glow: 2, vary: 0, snow: 0 }).face(wheel(r * 0.55, 0.041));
}
/** Un bouquetin sculpté, face à +z : l'emblème de la montagne, les cornes en glace. */
function ibex(b: Builder): void {
  b.use('#fbf8f1', { vary: 0.005, snow: 0.6 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube([[x * 0.034, 0.19, z * 0.075], [x * 0.042, 0.1, z * 0.088 - (z < 0 ? 0.012 : 0)], [x * 0.04, -0.005, z * 0.082]], [0.03, 0.017, 0.014], 5);
  b.move(0, 0.215, -0.005, () => b.ball(0.062, 0.066, 0.13, { detail: 1 }));
  b.tube([[0, 0.22, 0.075], [0, 0.29, 0.125], [0, 0.355, 0.15]], [0.055, 0.041, 0.03], 7);
  b.move(0, 0.365, 0.175, () => b.pitch(0.45, () => b.ball(0.031, 0.033, 0.056, { detail: 1 })));
  for (const q of [-1, 1]) {
    b.blade([q * 0.022, 0.375, 0.155], [q, 0.15, -0.3], 0.055, 0.026, [0, 1, 0.3], 0.95, 0);
    b.use(ICE, { glow: 3, vary: 0, snow: 0.1 }).tube(Array.from({ length: 6 }, (_, k): Vec3 => { const a = (k / 5) * 2.6; return [q * (0.022 + 0.11 * (k / 5)), 0.385 + Math.sin(a) * 0.17 + a * 0.012, 0.175 - (1 - Math.cos(a)) * 0.11]; }), [0.027, 0.024, 0.021, 0.017, 0.012, 0.004], 5);
    b.use('#fbf8f1', { vary: 0.005, snow: 0.6 });
  }
}
/** Un coussin de fleurs d'altitude. */
function cushion(b: Builder, [x, y, z]: Vec3, r: number, colors: readonly string[]): void {
  shrub(b, x, y, z, r, 6, '#5d8a54', '#a9c77a', 0.6);
  blooms(b, 6, (k) => [x + Math.cos(k * 2.4) * r * 0.62, y + r * 0.62, z + Math.sin(k * 2.4) * r * 0.62], r * 0.2, colors);
}
/** Un sapin d'altitude, la neige sur les branches. */
function fir(b: Builder, [x, y, z]: Vec3, h: number): void {
  b.move(x, y, z, () => {
    b.use('#6d5140', { vary: 0.05, snow: 0.2 }).lathe([[h * 0.06, -0.06], [h * 0.05, h * 0.25]], 5);
    for (let k = 0; k < 4; k++) { const [r, y0] = [h * (0.27 - k * 0.055), h * (0.16 + k * 0.2)]; b.use(['#4d7355', '#567f5e', '#60896a', '#6d9676'][k], { vary: 0.05, snow: 0.8 }).lathe([[r * 0.3, y0 + 0.01], [r, y0], [r * 0.12, y0 + h * 0.27]], 7, { smooth: false, rough: 0.1, spin: k }); if (k % 2) b.use(SNOW, { vary: 0.01, snow: 1 }).lathe([[r * 0.62, y0 + h * 0.118], [r * 0.1, y0 + h * 0.28]], 7, { smooth: false, rough: 0.1, spin: k }); }
  });
}
/** Un contrefort de céramique : une côte mince qui monte du sol au collier, un liseré de glace, deux lés au joueur. */
function rib(b: Builder, u: number, line: (v: number) => Flat, span: number, n = 9, bare = false): void {
  const skin: Spot = (p, w) => { const v = clamp(w, 0, 1); const [r, y] = line(v); const half = span * (1 - 0.55 * v); const [x, , z] = polar(u, r); const [cx, cz] = [Math.cos(u * TAU), -Math.sin(u * TAU)]; return [x + cx * (p - 0.5) * half, y, z + cz * (p - 0.5) * half]; };
  shell(b, skin, 2, n, 0.07, (_, j) => (!bare && j > 3 && j < 7 ? team(b, 0) : ceramic(b)), () => ceramic(b, '#d3e4ea'), () => ceramic(b));
  if (!bare) b.use(ICE, { glow: 3, vary: 0, snow: 0.2 }).tube(Array.from({ length: 8 }, (_, k) => over(skin, 0.5, 0.06 + (k / 7) * 0.88, 0.004)), 0.011, 4);
}

/** Le grand cristal, sa hauteur `top`, et ceux qui sont nés à son pied. */
const FOOT = 0.6;
const TIP = 4.38;
function cluster(b: Builder, top: number = TIP, small = 1): void {
  prism(b, [0, FOOT, 0], [0, 1, 0], 0.28, top - FOOT, 8, { spin: 0.2, line: [[0.86, 0], [1, 0.14], [0.99, 0.32], [0.93, 0.5], [0.82, 0.68]] });
  // Deux jumeaux, soudés au grand.
  prism(b, [0.17, FOOT, -0.1], [0.05, 1, -0.03], 0.2, (top - FOOT) * 0.72, 7, { spin: 0.5, foot: VIOLET });
  prism(b, [-0.17, FOOT, 0.04], [-0.07, 1, 0.05], 0.17, (top - FOOT) * 0.55, 7, { spin: 0.9 });
  const around: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [0.52, 0.27, 0.2, 0.17, 2.15, 8], [0.38, 0.3, 0.3, 0.14, 1.5, 5], [0.66, 0.3, 0.32, 0.13, 1.35, 5],
    [0.1, 0.3, 0.3, 0.13, 1.12, 5], [0.92, 0.3, 0.36, 0.115, 0.86, 7], [0.01, 0.36, 0.52, 0.085, 0.6, 5],
    [0.2, 0.38, 0.6, 0.095, 0.72, 4], [0.81, 0.38, 0.62, 0.09, 0.62, 5], [0.29, 0.36, 0.42, 0.075, 0.6, 5], [0.73, 0.38, 0.5, 0.08, 0.7, 4],
  ];
  around.forEach(([u, r, out, w, h, n], k) => prism(b, polar(u, r * 0.8, FOOT - 0.03), [Math.sin(u * TAU) * out, 1, Math.cos(u * TAU) * out], w, h * small, n, { spin: k * 0.7, foot: k % 2 ? VIOLET : AMETHYST, line: [[0.8, 0], [1, 0.2], [0.94, 0.68]] }));
}
/** Les griffes qui sertissent la roche : une côte de céramique passe le bord, sa pointe est à la couleur du joueur. */
function claws(b: Builder, w: Wing, picks: readonly number[]): void {
  const hook: readonly (readonly [out: number, z: number, wide: number])[] = [[-0.06, -0.26, 0.05], [0.035, -0.2, 0.08], [0.075, -0.09, 0.1], [0.075, 0.02, 0.105], [0.03, 0.085, 0.105], [-0.07, 0.085, 0.09], [-0.18, 0.06, 0.055], [-0.27, 0.03, 0.004]];
  inwing(b, w, () => {
    for (const k of picks) {
      const [p, q, e] = [w.line[k - 1], w.line[k], w.line[k + 1]];
      const out = unit([e[1] - p[1], -(e[0] - p[0]), 0]);
      b.move(q[0] * w.side, q[1], 0, () => b.roll(-Math.atan2(out[0] * w.side, out[1]), () => {
        const skin: Spot = (u, v) => { const f = clamp(v, 0, 1) * (hook.length - 1); const i = Math.min(hook.length - 2, Math.floor(f)); const [m, n] = [hook[i], hook[i + 1]]; const at = (g: 0 | 1 | 2): number => lerp(m[g], n[g], f - i); return [(1 - u * 2) * at(2), at(0) - Math.abs(u * 2 - 1) ** 2 * 0.02, at(1)]; };
        shell(b, skin, 2, 7, 0.04, (_, j) => (j > 3 ? team(b, 0) : ceramic(b)), () => ceramic(b, '#d3e4ea'), () => gilt(b));
        // Un filet d'or, là où la couleur commence.
        gilt(b);
        b.tube([0.02, 0.35, 0.65, 0.98].map((u) => over(skin, u, 0.57, 0.004)), 0.012, 4);
      }));
    }
  });
}

const [LOW, HIGH] = [0.23, 0.56];
/** L'escalier qui tourne derrière la montagne : du pied droit à la terrasse du col. */
const STAIR = { u0: 0.215, u1: 0.455, y0: 0.05, y1: 1.24, n: 26 } as const;
const PASS = 1.24;
const [COLLAR, RINGED] = [0.43, 2.02];
const portal = (v: number): Flat => [lerp(1.02, COLLAR, v ** 1.7), 0.03 + RINGED * Math.sin(v * Math.PI * 0.5) ** 0.9];
/** Une frise en dents de scie sur une surface ronde : un pan sur deux à la couleur du joueur. */
function teeth(b: Builder, skin: Spot, n: number, v0: number, point: number): void {
  for (let k = 0; k < n; k++) {
    const [a, m, c] = [k / n, (k + 0.5) / n, (k + 1) / n];
    if (k % 2) cream(b, 0); else team(b, 0);
    b.face([over(skin, a, v0, 0.004), over(skin, m, point, 0.004), over(skin, c, v0, 0.004), over(skin, c, 1, 0.004), over(skin, a, 1, 0.004)]);
  }
}

/** Le parvis : des dalles en couronne, un filet d'eau de fonte, une margelle de céramique. */
function forecourt(b: Builder, wet = true): void {
  b.use('#aeb0ae', { vary: 0.02, snow: 0.9 });
  band(b, 0.5, 0.036, 1.2, 0.03, 36);
  for (const [r0, r1, n] of [[0.8, 0.94, 22], [0.955, 1.085, 26]] as const) for (let k = 0; k < n; k++) {
    const [u0, u1] = [(k + 0.05) / n, (k + 0.95) / n];
    b.use(['#d6d6d1', '#c6c7c5', '#dcd8df', '#cfcac3'][(k * 3 + (n > 23 ? 1 : 0)) % 4], { vary: 0.03, snow: 0.9 }).face([polar(u0, r1, 0.042), polar(u1, r1, 0.042), polar(u1, r0, 0.045), polar(u0, r0, 0.045)]);
  }
  ceramic(b);
  b.lathe([[1.26, -0.35], [1.29, 0.02], [1.28, 0.05], [1.2, 0.056], [1.19, 0.03]], 44);
  b.lathe([[1.12, 0.03], [1.115, 0.052], [1.09, 0.052], [1.085, 0.03]], 44);
  if (!wet) return;
  for (let k = 0; k < 40; k++) { team(b, 0); b.face([polar(k / 40, 1.286, 0.052), polar((k + 1) / 40, 1.286, 0.052), polar((k + 1) / 40, 1.264, 0.0585), polar((k + 0.5) / 40, 1.2, 0.0595), polar(k / 40, 1.264, 0.0585)]); }
  b.use(AQUA, { glow: 1, vary: 0.02, snow: 0 }).lathe([[1.19, 0.04], [1.12, 0.04]], 44);
}
/** Les rochers d'où tout part, en gradins ; `share` : ce qu'il y en a déjà. */
function crags(b: Builder, share = 1): void {
  for (const [u, r, w, h, s] of [[0.5, 0.8, 0.33, 1.2, 4], [0.41, 0.98, 0.25, 1.5, 4], [0.6, 0.98, 0.27, 1.35, 4], [0.33, 1.02, 0.23, 0.98, 3], [0.7, 1.05, 0.23, 0.74, 3], [0.255, 1.08, 0.2, 0.5, 2], [0.765, 1.1, 0.19, 0.42, 2]] as const) { const [x, , z] = polar(u, r); bluff(b, x, z, w, h * (h > 0.6 ? share : 1), { steps: s, moss: 0.4 }); }
}
/** Le pied du socle, et la douve d'eau de fonte. */
function moat(b: Builder, wet = true): void {
  ceramic(b);
  b.lathe([[0.78, -0.2], [0.78, LOW - 0.02], [0.765, LOW], [0.73, LOW], [0.72, LOW - 0.05]], 40);
  if (wet) b.use('#7fd6e2', { glow: 1, vary: 0.02, snow: 0 }); else b.use('#c9cbc8', { vary: 0.02, snow: 0.8 });
  b.lathe([[0.72, LOW - 0.03], [0.5, LOW - 0.03]], 36);
  if (wet) teeth(b, (u, v) => polar(u, 0.782, lerp(0.03, LOW - 0.02, v)), 34, 0.55, 0.16);
}
/** Le tambour où l'on entre, sa porte, son pont et ses marches. */
function entry(b: Builder): void {
  ceramic(b);
  b.lathe([[0.555, LOW - 0.08], [0.535, LOW + 0.05], [0.53, HIGH - 0.06], [0.575, HIGH - 0.03], [0.575, HIGH], [0.55, HIGH + 0.012], [0, HIGH + 0.014]], 40);
  teeth(b, (u, v) => polar(u, 0.532, lerp(LOW + 0.04, HIGH - 0.06, v)), 26, 0.72, 0.42);
  const hood: Spot = (u, v) => { const a = (0.5 - u) * Math.PI * 1.04; const r = lerp(0.215, 0.185, v); return [-Math.sin(a) * r, LOW + Math.cos(a) * (r + 0.06), lerp(0.7, 0.5, v) - Math.cos(a) * 0.02 * (1 - v)]; };
  shell(b, hood, 10, 1, 0.024, () => ceramic(b), () => ceramic(b, '#d3e4ea'), () => b.use(ICE, { glow: 3, vary: 0, snow: 0.3 }));
  b.move(0, LOW, 0.535, () => roundDoor(b, 0.15, { frame: '#d3e4ea', sill: CLIFF[2], deep: 0.03, leaf: () => {
    b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
    plate(b, disc(0.138, 0.14), 0.008);
    gilt(b);
    b.move(0, 0.058, 0.008, () => plate(b, disc(0.054, 0, 12), 0.006));
    b.use('#fff3c4', { glow: 2, snow: 0, vary: 0 }).move(0, 0.069, 0.0155, () => b.face(disc(0.043, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
  } }));
  steps(b, 6, true);
  ceramic(b);
  b.move(0, LOW - 0.045, 0.665, () => { b.box(0.4, 0.05, 0.2, { bevel: 0.008 }); team(b, 0); b.move(0, 0.006, 0, () => b.box(0.17, 0.05, 0.19, { bevel: 0 })); });
}
/** Les marches du parvis, et leur tapis. */
function steps(b: Builder, n: number, carpet: boolean): void {
  for (let k = 6 - n; k < 6; k++) { ceramic(b, k % 2 ? '#e3e3df' : CERAMIC); b.move(0, -0.05, 0.79 + k * 0.062, () => { b.box(0.44 + k * 0.035, LOW + 0.05 - k * 0.034, 0.066, { bevel: 0.008 }); if (carpet) { team(b, 0); b.move(0, 0.006, 0.003, () => b.box(0.17, LOW + 0.05 - k * 0.034, 0.066, { bevel: 0 })); } }); }
}
/** Ce qui reste de roche au pied des cristaux. */
const matrix: Draw = (b) => {
  for (let k = 0; k < 9; k++) { const [x, , z] = polar(k / 9 + 0.03, 0.4 + (k % 2) * 0.05); bluff(b, x, z, 0.1 + (k % 3) * 0.02, 0.64 + (k % 3) * 0.05, { sides: 5, steps: 1, foot: HIGH - 0.05, slim: 0.3, white: 9 }); }
};
/** Le collier serre les cristaux ; deux contreforts le portent, au-dessus de l'entrée. */
const necklace: Draw = (b) => {
  const [r, y] = [COLLAR, RINGED];
  for (const u of [0.085, -0.085]) rib(b, u, portal, 0.13);
  ceramic(b);
  b.lathe([[r - 0.03, y - 0.02], [r + 0.03, y - 0.01], [r + 0.047, y + 0.04], [r + 0.036, y + 0.14], [r - 0.03, y + 0.15]], 32);
  teeth(b, (u, v) => polar(u, r + 0.044 - 0.012 * v, lerp(y + 0.018, y + 0.135, v)), 22, 0, -0.75);
  gilt(b);
  b.lathe([[r + 0.03, y + 0.136], [r + 0.043, y + 0.148], [r + 0.028, y + 0.162], [r - 0.01, y + 0.156]], 32);
};
/** L'eau de fonte : elle naît dans chaque géode et sous les cristaux, remplit la douve, et déborde vers les bassins. */
const meltwater: Draw = (b) => {
  for (const w of [RIGHT, LEFT]) inwing(b, w, () => { const [x, y] = [w.eye[0] * w.side, w.eye[1] - w.hollow[1]]; cascade(b, [[x, y + 0.05, -0.16], [x, y + 0.035, 0.0], [x, y - 0.03, 0.045], [x, y - 0.18, 0.06], [x, LOW - 0.02, 0.075]], 0.24, [1, 0, 0]); });
  for (const s of [1, -1]) {
    const [u, v] = [0.142 * s, 0.165 * s];
    const side = (q: number): Vec3 => [Math.cos(q * TAU), 0, -Math.sin(q * TAU)];
    cascade(b, [polar(v, 0.5, HIGH + 0.02), polar(v, 0.58, HIGH + 0.02), polar(v, 0.612, HIGH - 0.05), polar(v, 0.62, LOW - 0.02)], 0.18, side(v));
    cascade(b, [polar(u, 0.7, LOW - 0.015), polar(u, 0.785, LOW + 0.004), polar(u, 0.82, LOW - 0.05), polar(u, 0.835, 0.075)], 0.2, side(u));
    b.move(...polar(u, 0.985), () => pool(b, 0.165, 0.02, 0.07));
    for (const [du, r, h] of [[0.034, 0.98, 0.17], [-0.028, 1.13, 0.13]] as const) crystal(b, polar(u + du * s, r, 0.06), [Math.sin(u * TAU) * 0.3, 1, Math.cos(u * TAU) * 0.2], 0.035, h, ICE, 3);
  }
  // Derrière, la grande cascade tombe du col.
  cascade(b, [polar(0.5, 1.02, PASS - 0.1), polar(0.5, 1.13, PASS - 0.115), polar(0.5, 1.165, PASS - 0.2), polar(0.5, 1.175, PASS - 0.55), polar(0.5, 1.17, PASS - 0.9), polar(0.5, 1.16, 0.09)], 0.2, [-1, 0, 0]);
  b.move(...polar(0.5, 1.125), () => pool(b, 0.145, 0.02, 0.07));
};
/** L'escalier du col, en encorbellement sur la roche ; `laid` : combien de marches sont posées. */
function climb(b: Builder, laid: number = STAIR.n): void {
  const { u0, u1, y0, y1, n } = STAIR;
  for (let k = 0; k < laid; k++) {
    const [a, c] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 1) / n)];
    const y = lerp(y0, y1, (k + 1) / n);
    const r = lerp(1.24, 1.455, clamp((k - 1.5) / 6.5, 0, 1)) - 0.12 * clamp((k - 19) / 6, 0, 1);
    ceramic(b, k % 2 ? '#dcdcd6' : CERAMIC);
    wedge(b, r - 0.26, r, a, c + 0.001, y - 0.07, y);
    ceramic(b);
    wedge(b, r - 0.005, r + 0.025, a, c, y - 0.09, y + 0.075);
    const face = (g: number, h: number): Vec3 => polar(lerp(a, c, g), r + 0.028, y + h);
    if (k % 2) cream(b, 0); else team(b, 0);
    b.face([face(0, 0.0), face(0.5, -0.085), face(1, 0.0), face(1, 0.07), face(0, 0.07)]);
    if (k % 5 === 2) { b.use(CLIFF[k % 4], { vary: 0.04, snow: 0.3 }); const [p, q] = [polar((a + c) / 2, r - 0.05, y - 0.07), polar((a + c) / 2, r - 0.2, y - 0.4)]; b.tube([q, along(q, p, 0.6), p], [0.075, 0.06, 0.035], 5); }
    if (k % 6 === 4) b.use('#fff3c4', { glow: 2, vary: 0, snow: 0 }).move(...polar((a + c) / 2, r + 0.01, y + 0.1), () => bead(b, 0.022, 0.028));
  }
}
/** La terrasse du col, au-dessus de la cascade. */
const lookout: Draw = (b) => {
  ceramic(b);
  b.move(...polar(0.5, 0.99), () => b.lathe([[0.2, PASS - 0.24], [0.24, PASS - 0.13], [0.32, PASS - 0.06], [0.335, PASS - 0.03], [0.33, PASS], [0, PASS + 0.004]], 22));
  wedge(b, 1.0, 1.34, STAIR.u1, 0.475, PASS - 0.07, PASS - 0.002, 2);
};
/** Une touffe de cristaux qui perce la roche, à cet angle et à cette hauteur. */
function sprig(b: Builder, u: number, r: number, y: number, s: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + u * 9;
    const [x, , z] = polar(u, r - 0.05);
    const [f, d] = k ? [0.5, 0.05 * s] : [0.1, 0];
    crystal(b, [x + Math.cos(a) * d, y, z + Math.sin(a) * d], [Math.cos(a) * f + Math.sin(u * TAU) * 0.8, 1, Math.sin(a) * f + Math.cos(u * TAU) * 0.8], (k ? 0.042 : 0.062) * s, (k ? 0.17 + (k % 3) * 0.05 : 0.38) * s, k % 3 === 1 ? AMETHYST : k % 3 ? '#cdeefa' : ICE, k ? 1 : 3);
  }
}

/** Le Pic de cristal : la montagne s'est ouverte comme une géode, et le cristal qu'elle gardait depuis le premier âge a trouvé le ciel. */
const crystalPeak: Craft = {
  seed: 8014,
  base: (b) => { forecourt(b); crags(b); },
  walls: (b) => { wing(b, RIGHT); wing(b, LEFT); moat(b); entry(b); },
  roof: (b) => { matrix(b); cluster(b); claws(b, RIGHT, [4, 7, 9, 12]); claws(b, LEFT, [4, 7, 9]); necklace(b); },
  trade: (b) => { meltwater(b); climb(b); },
  decor: (b) => {
    lookout(b);
    about(b, 0.5, 0.95, PASS, () => cell(b, 1.4, true));
    for (const [u, r, y, s] of [[0.7, 1.05, 0.7, 0.85], [0.255, 1.08, 0.47, 0.72]] as const) about(b, u, r, y, () => cell(b, s));
    about(b, 0.768, 1.09, 0.4, () => b.turn(0.95, () => b.size(1.05, 1.05, 1.05, () => ibex(b))));
    for (const [u, r, h] of [[0.215, 0.98, 0.36], [0.8, 0.98, 0.36], [0.825, 1.08, 0.26], [0.66, 1.24, 0.3], [0.555, 1.22, 0.34], [0.735, 1.24, 0.24], [0.452, 1.2, 0.27]] as const) fir(b, polar(u, r, 0.04), h);
    // La montagne est habitée : des œils-de-bœuf, deux longues étoffes, des cristaux qui percent.
    for (const [u, r, y, q, lean] of [[0.325, 1.255, 1.28, 0.055, 0], [0.6, 1.175, 0.74, 0.055, 0.1], [0.675, 1.225, 0.92, 0.05, 0], [0.4, 1.15, 0.66, 0.05, 0], [0.575, 1.15, 0.92, 0.045, 0.1], [0.325, 1.22, 1.62, 0.045, 0]] as const) about(b, u, r + 0.01, y, () => b.pitch(-lean, () => eyelet(b, q)));
    for (const [u, r, y, w, h] of [[0.378, 1.365, 1.98, 0.24, 0.66], [0.64, 1.355, 1.6, 0.22, 0.62]] as const) about(b, u, r, y, () => drape(b, w, h));
    for (const [u, r, y, s, n] of [[0.42, 1.06, 1.5, 1.1, 6], [0.56, 1.0, 1.05, 1.1, 6], [0.3, 1.18, 1.0, 0.9, 5], [0.692, 1.16, 1.2, 1.1, 6], [0.605, 1.2, 0.35, 1.2, 6], [0.35, 1.2, 2.25, 0.9, 5]] as const) sprig(b, u, r, y, s, n);
    // Des fleurs d'altitude et deux bancs, au bord des bassins.
    for (const [u, r, q, c] of [[0.19, 1.05, 0.06, 0], [0.1, 1.13, 0.05, 1], [-0.1, 1.13, 0.05, 0], [-0.185, 1.11, 0.05, 1], [0.06, 0.88, 0.05, 1], [-0.06, 0.88, 0.05, 0]] as const) cushion(b, polar(u, r, 0.06), q, c ? ['#5b7fd8', '#7f9cf0'] : ['#ffffff', '#fff0c8']);
    for (const s of [-1, 1]) about(b, 0.112 * s, 0.9, 0.04, () => b.turn(s * 0.5, () => { honey(b); b.move(0, 0.075, 0, () => b.box(0.2, 0.022, 0.085, { bevel: 0.006 })); ceramic(b); for (const q of [-1, 1]) b.move(q * 0.07, 0, 0, () => b.box(0.025, 0.076, 0.07, { bevel: 0 })); }));
  },
};

/** Le tiers : le parvis est tracé, la roche à peine fendue, le cristal n'est qu'une pousse dans son échafaudage. */
const peakFounded: Draw = (b) => {
  forecourt(b, false);
  crags(b, 0.62);
  for (const w of [RIGHT, LEFT]) wing(b, w, { grown: 0.42 });
  moat(b, false);
  // Le tambour n'est encore qu'une couronne de cintres.
  honey(b);
  for (let k = 0; k < 13; k++) b.tube([polar(k / 13, 0.54, LOW - 0.05), polar(k / 13, 0.535, HIGH - 0.06), polar(k / 13, 0.48, HIGH)], [0.017, 0.015, 0.012], 5);
  b.lathe([[0.525, HIGH - 0.07], [0.555, HIGH - 0.05], [0.525, HIGH - 0.03]], 26);
  // La motte où le cristal prend racine.
  bluff(b, 0, 0, 0.47, 0.66, { sides: 9, steps: 2, slim: 0.25, white: 9 });
  matrix(b);
  cluster(b, 1.75, 0.42);
  steps(b, 2, false);
  catwalk(b, STAR, 0.86, 1.04, 1.02, 0.12, 0.88, 22);
  for (let k = 0; k < 7; k++) mast(b, STAR, lerp(0.135, 0.865, k / 6), 1.13, 1.05, 1.34);
  tarp(b, 0.8, 0.87, 1.075, 0.62, 0.99);
  tarp(b, 0.13, 0.2, 1.075, 0.62, 0.99);
  b.move(...polar(0.09, 0.78, 1.62), () => b.turn(0.5, () => bee(b, STAR, () => { ceramic(b); b.move(0, -0.4, 0, () => b.box(0.3, 0.2, 0.03, { bevel: 0.01 })); })));
  b.move(...polar(0.9, 0.62, 1.95), () => b.turn(-0.4, () => bee(b, STAR, () => crystal(b, [0, -0.48, 0], [0.1, 1, 0], 0.07, 0.34, ICE, 3))));
  // Ce qui attend, rangé devant : des panneaux, des prismes couchés dans leur caisse, un voussoir.
  about(b, 0.135, 1.06, 0.045, () => { for (let k = 0; k < 4; k++) { if (k === 2) honey(b); else ceramic(b); b.move((k % 2) * 0.012, k * 0.036, 0, () => b.turn(k * 0.1, () => b.box(0.3, 0.032, 0.2, { bevel: 0.008 }))); } });
  about(b, -0.135, 1.05, 0.045, () => { honey(b); b.box(0.34, 0.025, 0.22, { bevel: 0.006 }); for (const q of [-1, 1]) b.move(0, 0.02, q * 0.1, () => b.box(0.34, 0.07, 0.022, { bevel: 0.005 })); for (let k = 0; k < 4; k++) crystal(b, [-0.13, 0.055 + (k === 3 ? 0.05 : 0), -0.055 + (k % 3) * 0.055], [1, 0, 0], 0.036, 0.27, k % 2 ? AMETHYST : ICE, 3); });
  about(b, 0.052, 1.07, 0.045, () => b.turn(0.7, () => { ceramic(b); b.tube([[-0.12, 0.03, 0], [0, 0.045, 0.03], [0.12, 0.03, 0]], 0.03, 6); }));
};
/** Les deux tiers : la géode est ouverte et polie, le cristal a passé le collier, le reste n'est qu'armature. */
const peakRaised: Draw = (b) => {
  forecourt(b);
  crags(b);
  wing(b, RIGHT, { crystals: 0.5 });
  wing(b, LEFT, { crystals: 0.5 });
  moat(b);
  entry(b);
  matrix(b);
  cluster(b, 3.25, 0.82);
  claws(b, RIGHT, [4]);
  claws(b, LEFT, [4]);
  // Les contreforts : la côte nue, et la céramique posée jusqu'à mi-hauteur.
  for (const u of [0.085, -0.085]) {
    rib(b, u, (v) => portal(v * 0.42), 0.13, 5, true);
    honey(b);
    for (const q of [-1, 1]) b.tube(Array.from({ length: 9 }, (_, k): Vec3 => { const [r, y] = portal(lerp(0.36, 1, k / 8)); return polar(u + (q * 0.006) / r, r - 0.02, y); }), 0.013, 5);
  }
  gilt(b);
  for (const y of [RINGED, RINGED + 0.09]) b.lathe([[COLLAR + 0.02, y - 0.012], [COLLAR + 0.035, y], [COLLAR + 0.02, y + 0.012], [COLLAR + 0.005, y], [COLLAR + 0.02, y - 0.012]], 26);
  climb(b, 15);
  // Du dôme du veilleur, on ne voit que les arceaux.
  lookout(b);
  b.move(...polar(0.5, 0.95, PASS), () => { honey(b); for (let k = 0; k < 5; k++) b.turn((k / 5) * Math.PI, () => b.tube(Array.from({ length: 9 }, (_, j): Vec3 => { const a = (j / 8) * Math.PI; return [Math.cos(a) * 0.28, Math.sin(a) * 0.42 + 0.02, 0]; }), 0.013, 4)); });
  for (const [u, r, y, s, n] of [[0.42, 1.06, 1.5, 1.1, 5], [0.692, 1.16, 1.2, 1.1, 5]] as const) sprig(b, u, r, y, s, n);
  // L'échafaudage : un anneau autour de la pointe, tenu par de longues tiges.
  catwalk(b, STAR, 0.5, 0.68, 2.62, 0, 1, 24);
  for (let k = 0; k < 7; k++) { const u = (k + 0.5) / 7; honey(b); b.tube([polar(u, 1.24, -0.3), polar(u, 1.33, 0.9), polar(u, 1.2, 1.9), polar(u, 0.71, 2.63)], [0.036, 0.03, 0.024, 0.015], 6); b.use(STAR.lamp, { glow: 2, vary: 0, snow: 0 }).move(...polar(u, 0.7, 2.7), () => bead(b, 0.034, 0.042)); }
  tarp(b, 0.93, 1.07, 0.71, 2.2, 2.58, 6);
  tarp(b, 0.6, 0.72, 0.71, 2.2, 2.58, 5);
  b.move(...polar(0.12, 0.8, 3.2), () => b.turn(0.6, () => bee(b, STAR, () => crystal(b, [0, -0.52, 0], [0.1, 1, 0], 0.075, 0.38, ICE, 3))));
  b.move(...polar(0.83, 0.86, 2.95), () => b.turn(-0.6, () => bee(b, STAR, () => { ceramic(b); b.move(0, -0.4, 0, () => b.box(0.3, 0.2, 0.03, { bevel: 0.01 })); })));
  about(b, 0.135, 1.13, 0.056, () => { for (let k = 0; k < 3; k++) { ceramic(b); b.move((k % 2) * 0.012, k * 0.036, 0, () => b.turn(k * 0.1, () => b.box(0.28, 0.032, 0.17, { bevel: 0.008 }))); } });
};

const crystalHeart: Draw = (b) => {
  // Une ronde d'éclats autour de la pointe, sur un anneau de lumière.
  const two: readonly Flat[] = [[0.9, 0], [1, 0.12], [0.92, 0.42]];
  for (let k = 0; k < 9; k++) {
    const u = (k + (k % 3) * 0.16) / 9;
    const [r, y, s] = [0.64 + (k % 3) * 0.1, 3.42 + [0, 0.42, 0.18, 0.6, 0.08, 0.5, 0.26, 0.66, 0.34][k], 0.85 + ((k * 5) % 7) * 0.1];
    b.move(...polar(u, r, y), () => b.turn(u * TAU, () => b.pitch(0.3, () => { prism(b, [0, 0, 0], [0.06, 1, 0], 0.075 * s, 0.3 * s, 5, { line: two, foot: ICE, spin: k }); prism(b, [0, 0, 0], [-0.06, -1, 0], 0.075 * s, 0.19 * s, 5, { line: two, foot: ICE, spin: -k }); })));
  }
  b.move(0, 3.72, 0, () => b.roll(0.12, () => b.pitch(0.1, () => { b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.79, -0.006], [0.8, 0], [0.79, 0.006], [0.78, 0], [0.79, -0.006]], 44); for (let k = 0; k < 14; k++) crystal(b, polar(k / 14, 0.79, -0.03), [0, 1, 0], 0.016, 0.07, '#ffffff', 3); })));
};

// ================================================================ le volcan

const [ONYX, ONYXPALE, ONYXDEEP] = ['#5b5060', '#766a7c', '#43394a'];
const [LAVA, MOLTEN] = ['#ff6a26', '#ffbf4a'];
const BASALT = ['#746a70', '#655c63', '#82777c', '#6d6369'] as const;
const EDGE = '#c0b3ae';
const onyx = (b: Builder, color: string = ONYX): void => void b.use(color, { glow: 1, vary: 0.02, snow: 0.2 });
const lava = (b: Builder, color: string = LAVA): void => void b.use(color, { glow: 2, vary: 0, snow: 0 });
/** Le même échafaudage qu'ailleurs, en céramique noire et en braise. */
const FORGE: Site = { frame: (b) => onyx(b), shell: (b) => onyx(b, ONYXPALE), deck: ['#94869a', '#857889'], light: '#ff8a3a', lamp: '#ffc060' };

/** Les joints d'or d'une coque recousue : des lignes brisées, chacune sa branche. */
function kintsugi(b: Builder, skin: Spot, n: number, v0: number, v1: number, r = 0.008, u0 = 0, u1 = 1): void {
  const step = (u1 - u0) / n;
  gilt(b);
  for (let k = 0; k < n; k++) {
    let u = u0 + (k + 0.3 + b.random() * 0.4) * step;
    const line = Array.from({ length: 5 }, (_, j): Flat => { if (j) u = clamp(u + (b.random() - 0.5) * step * 0.7, u0, u1); return [u, lerp(v0, v1, j / 4)]; });
    b.tube(line.map(([p, v]) => over(skin, p, v, r * 0.4)), r, 4);
    const [p, v] = line[2];
    const s = p > (u0 + u1) / 2 ? -1 : 1;
    b.tube(([[p, v], [p + s * step * 0.3, v + (v1 - v0) * 0.1], [p + s * step * 0.42, v + (v1 - v0) * 0.26]] as const).map(([q, e]) => over(skin, clamp(q, u0, u1), e, r * 0.4)), [r, r * 0.9, r * 0.6], 4);
  }
}
/** Une colonne de basalte : cinq ou huit pans, la tête plus claire. */
function column(b: Builder, [x, , z]: Vec3, h: number, r: number): void {
  const [sides, spin] = [[5, 8, 8, 5][Math.floor(b.random() * 4)], b.random() * TAU];
  const tone = mix(BASALT[Math.floor(b.random() * 4)], EDGE, 0.16);
  b.move(x, 0, z, () => {
    b.use(tone, { vary: 0.08, snow: 0.3 }).lathe([[r * 1.04, -0.35], [r, h - r * 0.2]], sides, { smooth: false, spin });
    b.use(mix(tone, EDGE, 0.55), { vary: 0.05, snow: 0.7 }).lathe([[r, h - r * 0.2], [r * 0.82, h], [0, h + 0.002]], sides, { smooth: false, spin });
  });
}

/** Le milieu du soleil captif. */
const SUN = 2.86;
/** Une côte de la forge : sa place autour du soleil, sa hauteur, le rayon où sa pointe s'arrête. Devant, elles sont basses : c'est par là qu'on le voit. */
interface Horn { u: number; h: number; tip: number }
const HORNS: readonly Horn[] = [{ u: 0.5, h: 4.42, tip: 0.3 }, { u: 0.362, h: 4.14, tip: 0.4 }, { u: -0.362, h: 4.14, tip: 0.4 }, { u: 0.226, h: 3.46, tip: 0.94 }, { u: -0.226, h: 3.46, tip: 0.94 }, { u: 0.097, h: 1.95, tip: 0.9 }, { u: -0.097, h: 1.95, tip: 0.9 }];
/** Le profil d'une côte : elle s'écarte, monte, et revient au-dessus de ce qu'elle tient. */
const bow = ({ h, tip }: Horn, v: number): Flat => {
  const p: readonly Flat[] = [[1.06, -0.3], [1.45, h * 0.3], [h > 4 ? 1.47 : 1.46, h * 0.85], [tip, h]];
  const w = 1 - v;
  const at = (i: 0 | 1): number => w ** 3 * p[0][i] + 3 * w * w * v * p[1][i] + 3 * w * v * v * p[2][i] + v ** 3 * p[3][i];
  return [at(0), at(1)];
};
/** Sa peau : large au ventre, une arête au milieu, une pointe au bout. */
const horn = (c: Horn): Spot => (p, w) => {
  const { u, h } = c;
  const v = clamp(w, 0, 1);
  const [r, y] = bow(c, v);
  const [r1, y1] = bow(c, Math.min(1, v + 0.01));
  const [r0, y0] = bow(c, Math.max(0, v - 0.01));
  const l = Math.hypot(r1 - r0, y1 - y0) || 1;
  const [nr, ny] = [(y1 - y0) / l, -(r1 - r0) / l];
  const half = (h < 3 ? 0.88 : 1) * (0.15 + 0.115 * Math.sin(Math.min(1, v / 0.46) * Math.PI * 0.5)) * (1 - clamp((v - 0.42) / 0.58, 0, 1) ** 1.75) + 0.005;
  const q = p * 2 - 1;
  const sag = half * 0.52 * Math.abs(q) ** 1.5;
  const [x, , z] = polar(u, r - nr * sag);
  return [x + Math.cos(u * TAU) * q * half, y - ny * sag, z - Math.sin(u * TAU) * q * half];
};
/** La hauteur où la côte passe à ses couleurs. */
const [BAND0, BAND1] = [0.6, 0.735];
const PLAQUES = [0.17, 0.32, 0.47] as const;
/** Une côte posée jusqu'à `laid` : la céramique, l'or des chants et des joints, la lave qui y monte, la bande au joueur. */
function forged(b: Builder, c: Horn, laid = 1): void {
  const all = horn(c);
  // Les rangs tombent juste sur les joints et sur la bande.
  const stops = [0, ...PLAQUES, BAND0, BAND1, 0.945, 1].filter((v) => v < laid);
  const cuts = [0];
  stops.forEach((v, k) => { const end = stops[k + 1] ?? laid; const n = Math.max(1, Math.round((end - v) * (4 + c.h * 2.4))); for (let i = 1; i <= n; i++) cuts.push(lerp(v, end, i / n)); });
  const nv = cuts.length - 1;
  const skin: Spot = (p, w) => { const f = clamp(w, 0, 1) * nv; const j = Math.min(nv - 1, Math.floor(f)); return all(p, lerp(cuts[j], cuts[j + 1], f - j)); };
  const at = (j: number): number => (cuts[j] + cuts[j + 1]) / 2;
  shell(b, skin, 4, nv, 0.075, (i, j) => {
    const v = at(j);
    if (v > 0.945) return gilt(b);
    if (v > BAND0 && v < BAND1) return team(b, 0);
    const plaque = v < PLAQUES[0] ? -1 : PLAQUES.filter((q) => v > q).length % 2;
    onyx(b, plaque < 0 ? mix(ONYX, ONYXDEEP, 0.5) : mix(ONYX, ONYXPALE, (i === 1 || i === 2 ? 0.4 : 0) + 0.45 * plaque));
  }, (_, j) => {
    // Dedans, la céramique rougeoie : d'autant plus qu'elle est près du soleil.
    const [q, y] = bow(c, at(j));
    const f = clamp((1.75 - Math.hypot(q, y - SUN)) / 0.8, 0, 1);
    b.use(f < 0.4 ? mix('#6a3a3c', '#b0442c', f / 0.4) : mix('#b0442c', '#f07a34', (f - 0.4) / 0.6), { glow: f > 0.25 ? 2 : 1, vary: 0.03, snow: 0 });
  }, () => gilt(b));
  if (laid > BAND1) for (let k = 0; k < 4; k++) { const [a, m, e] = [k / 4, (k + 0.5) / 4, (k + 1) / 4]; cream(b, 0); b.face([over(all, m, BAND0 + 0.058, 0.006), over(all, a, BAND0 + 0.002, 0.006), over(all, e, BAND0 + 0.002, 0.006)]); }
  gilt(b);
  for (const v of [...PLAQUES, BAND0, BAND1]) if (v < laid - 0.01) b.tube([0, 0.25, 0.5, 0.75, 1].map((p) => over(all, p, v, 0.004)), 0.014, 4);
  if (laid > 0.35) kintsugi(b, all, 2, 0.18, Math.min(BAND0 - 0.04, laid - 0.02), 0.01, 0.1, 0.9);
  const top = Math.min(laid - 0.02, 0.92);
  lava(b, '#ff7a2a');
  b.tube(Array.from({ length: 9 }, (_, k) => over(all, 0.5, lerp(0.09, top, k / 8), 0.006)), 0.019, 5);
}

/** La même côte, quand elle n'est encore qu'un tracé : trois lisses d'or et leurs cerces. */
function traced(b: Builder, c: Horn, from: number, to = 0.985, n = 6): void {
  const all = horn(c);
  gilt(b);
  for (const p of [0.04, 0.5, 0.96]) b.tube(Array.from({ length: n + 1 }, (_, k) => over(all, p, lerp(from, to, k / n), -0.03)), p === 0.5 ? 0.019 : 0.014, 4);
  onyx(b, ONYXPALE);
  for (let v = from + 0.07; v < to - 0.05; v += 0.1) b.tube([0.04, 0.27, 0.5, 0.73, 0.96].map((p) => over(all, p, v, -0.032)), 0.011, 4);
}

/** Le flanc du volcan de céramique : son rayon à cette hauteur. */
const [SILL, BRIM] = [0.27, 1.5];
const flank = (y: number): number => 0.38 + 0.41 * (1 - clamp((y - SILL) / (BRIM - SILL), 0, 1)) ** 1.35;
const slope: Spot = (u, v) => { const y = lerp(SILL, BRIM, v); return polar(u, flank(y), y); };
const cone = (b: Builder, drums = 3): void => {
  for (let q = 0; q < drums; q++) {
    onyx(b, mix(ONYX, ONYXPALE, 0.35 + q * 0.3));
    b.lathe([0, 0.5, 1].map((t): Flat => { const p = slope(0, (q + t) / 3); return [p[2], p[1]]; }), 36);
    if (q) { gilt(b); const p = slope(0, q / 3); b.lathe([[p[2] + 0.004, p[1] - 0.014], [p[2] + 0.013, p[1]], [p[2] + 0.002, p[1] + 0.014]], 36); }
  }
};
const crucible = (b: Builder, lit = true): void => {
  onyx(b);
  b.lathe([[0.36, 1.46], [0.38, 1.52], [0.5, 1.62], [0.58, 1.74], [0.6, 1.84], [0.585, 1.875], [0.55, 1.87], [0.5, 1.76]], 32);
  gilt(b);
  b.lathe([[0.585, 1.835], [0.612, 1.85], [0.606, 1.885], [0.57, 1.892], [0.545, 1.872]], 32);
  b.lathe([[0.375, 1.49], [0.4, 1.505], [0.395, 1.53], [0.38, 1.53]], 28);
  if (!lit) { b.use(ONYXDEEP, { vary: 0, snow: 0.1 }).lathe([[0.51, 1.78], [0.3, 1.7], [0, 1.68]], 24); return; }
  lava(b);
  b.lathe([[0.55, 1.8], [0.3, 1.82]], 28);
  lava(b, MOLTEN);
  b.lathe([[0.3, 1.82], [0.16, 1.845], [0.09, 1.9], [0.045, 1.98], [0, 2.06]], 28);
  // Des langues et des gouttes, que le soleil tire à lui.
  for (let k = 0; k < 5; k++) { const [u, q] = [[0.07, 0.24, 0.43, 0.6, 0.86][k], 0.43 + (k % 2) * 0.03]; const h = 0.1 + (k % 3) * 0.04; lava(b, k % 2 ? '#ff8a35' : LAVA); b.move(...polar(u, q, 1.8), () => b.lathe([[0.07, 0], [0.035, h * 0.4], [0.02, h * 0.8], [0, h]], 7)); lava(b, k % 2 ? MOLTEN : '#ff8a35'); b.move(...polar(u, q * 0.88, 1.8 + h + 0.07), () => bead(b, 0.026, 0.034)); }
};
/** Une coulée du volcan, dans son lit d'or : du creuset au socle, puis dans la douve. */
function runnel(b: Builder, u: number, sway: number): void {
  const at = (d: number, lift: number) => (k: number): Vec3 => { const y = lerp(BRIM - 0.02, SILL + 0.02, k / 7); return polar(u + sway * Math.sin((k / 7) * Math.PI * 1.6) + (k / 7) * sway * 0.8 + d / flank(y) / TAU, flank(y) + lift, y); };
  const run = (d: number, lift: number): Vec3[] => { const line = Array.from({ length: 8 }, (_, k) => at(d, lift)(k)); const [x, , z] = line[7]; const l = Math.hypot(x, z); return [...line, [(x / l) * (0.855 + lift), SILL + lift * 0.6, (z / l) * (0.855 + lift)], [(x / l) * (0.875 + lift), SILL - 0.06, (z / l) * (0.875 + lift)], [(x / l) * (0.885 + lift), 0.0, (z / l) * (0.885 + lift)]]; };
  lava(b);
  b.tube(run(0, 0.004), [0.03, 0.03, 0.032, 0.034, 0.036, 0.038, 0.04, 0.042, 0.042, 0.042, 0.05], 6);
  lava(b, MOLTEN);
  b.tube(run(0, 0.026), 0.014, 4);
  gilt(b);
  for (const q of [-1, 1]) b.tube(run(q * 0.045, 0.004).slice(0, 9), 0.013, 4);
}
/** Un hublot sur la braise, face à +z. */
function glim(b: Builder, r: number): void {
  const wheel = (q: number, z: number, low = 0): Vec3[] => Array.from({ length: 12 }, (_, k): Vec3 => [Math.cos((k / 12) * TAU) * q, Math.sin((k / 12) * TAU) * q - low, z]);
  gilt(b);
  plate(b, wheel(r * 1.3, 0).map(([x, y]): Flat => [x, y]), 0.03);
  for (const [c, f, z] of [['#b8381a', 1, 0.032], ['#ff7a2a', 0.8, 0.034], ['#ffc060', 0.48, 0.036]] as const) b.use(c, { glow: 2, vary: 0, snow: 0 }).face(wheel(r * f, z, r * (1 - f) * 0.6));
}
/** L'avant-corps : la porte ronde, un balcon au-dessus, des losanges au joueur. */
const PORCH = { z: 0.5, r: 0.27, top: 0.72 } as const;
const porch: Draw = (b) => {
  const { z, r, top } = PORCH;
  b.move(0, 0, z, () => {
    onyx(b);
    b.lathe([[r + 0.012, SILL - 0.05], [r + 0.012, SILL + 0.03], [r, SILL + 0.04], [r, top - 0.09], [r + 0.045, top - 0.02], [r + 0.045, top + 0.075], [r + 0.015, top + 0.075], [r + 0.015, top], [0, top + 0.002]], 28);
    lozenges(b, (u, v) => polar(u, r + 0.046, lerp(top - 0.012, top + 0.066, v)), 24, 0.6, 1.4);
    gilt(b);
    b.lathe([[r + 0.045, top + 0.07], [r + 0.055, top + 0.08], [r + 0.03, top + 0.094], [r + 0.008, top + 0.08], [r + 0.012, top + 0.07]], 28).lathe([[r + 0.004, top - 0.085], [r + 0.02, top - 0.075], [r + 0.012, top - 0.055]], 28);
    b.move(0, SILL + 0.004, r - 0.012, () => {
      b.use('#ff7a2a', { glow: 2, vary: 0, snow: 0 }).move(0, 0, -0.004, () => plate(b, disc(0.185, 0.3), 0.024));
      roundDoor(b, 0.142, { frame: ONYX, sill: GOLD, deep: 0.05, leaf: () => {
        b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
        plate(b, disc(0.131, 0.14), 0.008);
        gilt(b);
        b.move(0, 0.057, 0.008, () => plate(b, disc(0.056, 0, 12), 0.006));
        b.use('#ff9a3c', { glow: 2, vary: 0, snow: 0 }).move(0, 0.068, 0.016, () => b.face(disc(0.044, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
      } });
    });
  });
  // Au-dessus du balcon, une haute baie en ogive sur le cœur du volcan ; deux lampes.
  const tall = (w: number, y0: number, y1: number, lift: number): Vec3[] => { const at = (x: number, y: number): Vec3 => [x, y, Math.sqrt(Math.max(0, flank(y) ** 2 - x * x)) + lift]; const side = [0, 0.2, 0.4, 0.6, 0.75, 0.88].map((t) => [w * (1 - Math.max(0, (t - 0.4) / 0.6) ** 2), lerp(y0, y1, t)] as const); return [...side.map(([x, y]) => at(x, y)), at(0, y1), ...[...side].reverse().map(([x, y]) => at(-x, y))]; };
  gilt(b);
  const frame = tall(0.088, top - 0.01, 1.3, 0.012);
  b.tube(frame, 0.017, 5);
  for (const [c, w, y1, lift] of [['#b8381a', 0.082, 1.29, 0.008], ['#ff7a2a', 0.06, 1.18, 0.012], ['#ffc060', 0.034, 1.02, 0.016]] as const) { b.use(c, { glow: 2, vary: 0, snow: 0 }); const line = tall(w, top - 0.01, y1, lift); for (let k = 0; k < 6; k++) b.face(k === 5 ? [line[7], line[5], line[6]] : [line[12 - k], line[k], line[k + 1], line[11 - k]]); }
  onyx(b);
  for (const y of [0.88, 1.03, 1.16]) { const w = y > 1.1 ? 0.062 : 0.08; b.tube([[-w, y, flank(y) + 0.012], [0, y, flank(y) + 0.02], [w, y, flank(y) + 0.012]], 0.008, 4); }
  for (const s of [-1, 1]) b.move(s * 0.2, top + 0.08, z + 0.24, () => { onyx(b); b.lathe([[0.022, 0], [0.012, 0.05]], 6); b.use(FORGE.lamp, { glow: 2, vary: 0, snow: 0 }).move(0, 0.075, 0, () => bead(b, 0.027, 0.034)); });
};
/** Une bande de losanges noirs sur fond au joueur et crème, entre deux hauteurs d'une surface ronde. */
function lozenges(b: Builder, skin: Spot, n: number, u0 = 0, u1 = 1): void {
  for (let k = 0; k < n; k++) {
    const [a, m, c] = [lerp(u0, u1, k / n), lerp(u0, u1, (k + 0.5) / n), lerp(u0, u1, (k + 1) / n)];
    if (k % 2) cream(b, 0); else team(b, 0);
    b.face([over(skin, a, 0, 0.003), over(skin, c, 0, 0.003), over(skin, c, 1, 0.003), over(skin, a, 1, 0.003)]);
    onyx(b);
    b.face([over(skin, m, 0.14, 0.006), over(skin, lerp(m, c, 0.62), 0.5, 0.006), over(skin, m, 0.86, 0.006), over(skin, lerp(m, a, 0.62), 0.5, 0.006)]);
  }
}
/** Le perron, au-dessus de la douve, et son tapis. */
function perron(b: Builder, n = 6, carpet = true): void {
  for (let k = 6 - n; k < 6; k++) {
    onyx(b, k % 2 ? ONYXPALE : ONYX);
    const h = SILL + 0.05 - k * 0.039;
    b.move(0, -0.05, 0.885 + k * 0.06, () => { b.box(0.4 + k * 0.03, h, 0.064, { bevel: 0.007 }); if (carpet) { team(b, 0); b.move(0, 0.006, 0.003, () => b.box(0.17, h, 0.063, { bevel: 0 })); } });
  }
  for (const s of [-1, 1]) { gilt(b); b.tube([[s * 0.215, SILL + 0.03, 0.86], [s * 0.25, 0.16, 1.05], [s * 0.3, 0.06, 1.22]], 0.017, 5); }
}
/** La noria : elle puise la lave dans la douve et la verse en tête de l'aqueduc. */
function noria(b: Builder): void {
  about(b, DUCT.u0 + 0.004, 0.94, 0.39, () => {
    const hoop = (q: number, z: number): Vec3[] => Array.from({ length: 19 }, (_, k): Vec3 => [Math.sin((k / 18) * TAU) * q, Math.cos((k / 18) * TAU) * q, z]);
    gilt(b);
    b.pitch(Math.PI / 2, () => b.lathe([[0.3, -0.03], [0.3, 0.03], [0.255, 0.03], [0.255, -0.03], [0.3, -0.03]], 22));
    b.tube(hoop(0.12, 0), 0.016, 4);
    for (let k = 0; k < 9; k++) b.roll((k / 9) * TAU, () => {
      onyx(b, ONYXPALE);
      b.move(0, 0.17, 0, () => b.box(0.026, 0.2, 0.03, { bevel: 0, middle: true }));
      b.move(0, 0.325, 0, () => { if (k % 2) onyx(b, ONYXPALE); else team(b, 0); b.box(0.09, 0.075, 0.115, { bevel: 0.01, middle: true }); if (k < 6) { lava(b); b.move(0.036, 0.004, 0, () => b.box(0.03, 0.055, 0.092, { bevel: 0, middle: true })); } });
    });
    gilt(b);
    b.pitch(Math.PI / 2, () => { b.lathe([[0, -0.09], [0.055, -0.085], [0.055, 0.085], [0, 0.09]], 10); });
    // Ses deux montants, un pied dans la cour.
    onyx(b);
    for (const s of [-1, 1]) b.tube([[s * 0.17, -0.42, 0.11], [s * 0.07, -0.12, 0.085], [0, 0, 0.075]], [0.03, 0.025, 0.022], 5);
    lava(b, '#ff8a35');
    b.move(0, 0, 0.09, () => b.ball(0.032, 0.032, 0.014, { detail: 1 }));
  });
}
/** L'orgue de basalte au pied d'une côte : ce qu'était le volcan avant qu'on le recouse. */
function organ(b: Builder, c: Horn): void {
  const wide = 0.034 * (c.h < 3 ? 0.92 : 1);
  for (const [d, r, h, q] of [[-0.95, 1.13, 0.26, 0.078], [0.95, 1.14, 0.2, 0.075], [-0.38, 1.2, 0.17, 0.07], [0.42, 1.2, 0.12, 0.074], [-1.35, 1.19, 0.12, 0.058]] as const) column(b, polar(c.u + d * wide, r), h * (c.h > 3 ? 1.25 : 0.85), q);
}
/** Une vasque de braise sur son pied. */
function brazier(b: Builder, p: Vec3): void {
  b.move(...p, () => {
    onyx(b, ONYXPALE);
    b.lathe([[0.05, -0.05], [0.045, 0.012], [0.018, 0.03], [0.016, 0.15], [0.06, 0.19], [0.066, 0.215], [0.05, 0.21]], 12);
    gilt(b);
    b.lathe([[0.064, 0.208], [0.073, 0.216], [0.06, 0.226], [0.052, 0.214]], 12);
    lava(b, MOLTEN);
    b.lathe([[0.054, 0.212], [0.034, 0.24], [0.014, 0.3], [0, 0.32]], 7);
  });
}
/** Des lingots d'or, en pile croisée. */
function ingots(b: Builder, beds: number): void {
  for (let k = 0; k < beds; k++) for (let i = 0; i < 3 - k; i++) { gilt(b); b.move((i - (2 - k) / 2) * 0.062, k * 0.036, 0, () => b.box(0.052, 0.035, 0.12, { bevel: 0.006, taper: 0.8 })); }
}
/** L'enclume, et ce que l'on y bat : un croissant de soleil. */
function anvil(b: Builder): void {
  onyx(b, ONYXPALE);
  b.lathe([[0.075, -0.05], [0.07, 0.03], [0.042, 0.055], [0.04, 0.085]], 8, { smooth: false });
  onyx(b);
  b.move(0, 0.085, 0, () => b.box(0.17, 0.045, 0.08, { bevel: 0.01 }));
  b.tube([[0.08, 0.112, 0], [0.12, 0.116, 0], [0.16, 0.124, 0]], [0.03, 0.02, 0.004], 6);
  gilt(b);
  b.move(0, 0.13, 0, () => b.box(0.15, 0.008, 0.06, { bevel: 0 }));
  lava(b, MOLTEN);
  b.tube([[-0.05, 0.15, 0.015], [0, 0.15, -0.012], [0.05, 0.15, 0.015]], [0.006, 0.014, 0.006], 5);
}
/** Un banc de céramique, face au volcan. */
function bench(b: Builder): void {
  onyx(b, '#94869a');
  b.move(0, 0.075, 0, () => b.box(0.2, 0.022, 0.08, { bevel: 0.006 }));
  gilt(b);
  for (const q of [-1, 1]) b.move(q * 0.07, 0, 0, () => b.box(0.022, 0.076, 0.065, { bevel: 0 }));
}
/** La galerie des veilleurs, d'une côte à l'autre, derrière le soleil. */
const [WATCH, WATCH0, WATCH1] = [2.0, 0.222, 0.778];
const gallery: Draw = (b) => {
  catwalk(b, FORGE, 0.88, 1.03, WATCH, WATCH0, WATCH1, 30);
  for (let k = 0; k <= 10; k++) { const u = lerp(WATCH0 + 0.012, WATCH1 - 0.012, k / 10); gilt(b); b.tube([polar(u, 0.885, WATCH), polar(u, 0.885, WATCH + 0.085)], 0.007, 3); }
  gilt(b);
  b.tube(Array.from({ length: 23 }, (_, k) => polar(lerp(WATCH0 + 0.012, WATCH1 - 0.012, k / 22), 0.885, WATCH + 0.085)), 0.009, 4);
  // Une étoffe pend dans chaque jour.
  for (const u of [0.294, 0.431, 0.569, 0.706]) about(b, u, 1.052, WATCH - 0.02, () => drape(b, 0.19, 0.36));
  // Chaque côte la porte sur une console d'or.
  for (const { u, h } of HORNS) if (h > 3) b.tube([polar(u, 1.17, WATCH - 0.34), polar(u, 1.06, WATCH - 0.12), polar(u, 0.93, WATCH - 0.035)], [0.026, 0.022, 0.014], 5);
};
/** Un aloès : des lames charnues, une hampe de fleurs de feu. */
function aloe(b: Builder, [x, y, z]: Vec3, s: number, bloom = true): void {
  for (let k = 0; k < 9; k++) { const a = k * 2.4; b.use(k % 2 ? '#6fae86' : '#a5cc98', { vary: 0.06, sway: 0.01, snow: 0.4 }).blade([x, y, z], [Math.cos(a), 0.45 + (k / 9) * 1.6, Math.sin(a)], s * (1 - k * 0.02), s * 0.28, [Math.cos(a) * -0.4, 1, Math.sin(a) * -0.4], 0.85 + k * 0.02, 0.01, s * 0.12); }
  if (!bloom) return;
  b.use('#8fae6a', { sway: 0.02, snow: 0.2 }).tube([[x, y, z], [x + s * 0.12, y + s * 1.7, z]], s * 0.035, 4);
  for (let k = 0; k < 4; k++) b.use(k % 2 ? '#ff6a3a' : '#ff8f4a', { vary: 0.05, sway: 0.02, snow: 0.2 }).move(x + s * (0.08 + k * 0.011), y + s * (1.15 + k * 0.16), z, () => b.lathe([[s * 0.11 * (1 - k * 0.14), 0], [s * 0.04, s * 0.16], [0, s * 0.17]], 5, { smooth: false }));
}
/** Une source chaude : la margelle noire, sa lèvre d'or, deux bleus, une vapeur. */
function spring(b: Builder, p: Vec3, r: number, h: number, steam = true): void {
  b.move(p[0], 0, p[2], () => {
    onyx(b, ONYXPALE);
    b.lathe([[r + 0.024, -0.2], [r + 0.026, h - 0.012]], 16);
    gilt(b);
    b.lathe([[r + 0.027, h - 0.014], [r + 0.033, h], [r + 0.012, h + 0.008], [r, h - 0.02]], 16);
    b.use('#2f9fa6', { glow: 1, vary: 0, snow: 0 }).lathe([[r + 0.003, h - 0.012], [r * 0.7, h - 0.01]], 16);
    b.use('#6fdccf', { glow: 1, vary: 0, snow: 0 }).lathe([[r * 0.7, h - 0.01], [0, h - 0.008]], 14);
    if (steam) for (const [dx, dy, dz, q] of [[0.01, 0.03, 0, 0.026], [0.03, 0.075, 0.008, 0.036], [0.0, 0.125, -0.01, 0.027]]) b.use('#fbf6ef', { vary: 0.01, sway: 0.02, snow: 0 }).move(dx, h + dy, dz, () => bead(b, q, q * 0.86));
  });
}
/** Une voile qui boit la chaleur du soleil : un pétale mince aux couleurs du joueur, une nervure de braise. */
function heatsail(b: Builder, foot: Vec3, head: Vec3, w: number, lean = 0.4): void {
  const axis = sub(head, foot);
  const l = size(axis);
  b.move(...foot, () => b.turn(Math.atan2(axis[0], axis[2]), () => b.pitch(-Math.atan2(axis[1], Math.hypot(axis[0], axis[2])), () => {
    const skin: Spot = (u, v) => { const t = clamp(1 - v, 0, 1); const half = w * Math.sin(Math.min(1, 0.12 + t * 0.9) * Math.PI) ** 0.62 * 0.5; const q = u * 2 - 1; return [q * half, lean * (t * t - t) * l * 0.6 + q * q * half * 0.45, t * l]; };
    const weave = (i: number, j: number, c: string, d: string): void => (j === 2 || j === 4 ? team(b, 0.004) : void b.use(j === 1 || j === 3 ? CREAM : (i + j) % 2 ? c : d, { glow: 1, vary: 0.02, sway: 0.004, snow: 0.3 }));
    shell(b, skin, 4, 6, 0.012, (i, j) => weave(i, j, ONYXPALE, '#857a90'), (i, j) => weave(i, j, '#e8a05a', '#dc8f4c'), () => gilt(b));
    lava(b, '#ff7a2a');
    b.tube([0.05, 0.35, 0.65, 0.95].map((v) => over(skin, 0.5, v, 0.004)), 0.007, 4);
    onyx(b);
    b.tube([0.98, 0.65, 0.35, 0.05].map((v) => over(skin, 0.5, v, -0.02)), [0.018, 0.013, 0.01, 0.005], 5);
  })));
}

/** L'aqueduc : du pied de la roue au bord du creuset, par derrière, toujours en montant. */
const DUCT = { u0: -0.165, u1: -0.88, y0: 0.66, y1: 1.93, r0: 0.8, r1: 0.7, n: 33 } as const;
const duct = (s: number): readonly [u: number, r: number, y: number] => [lerp(DUCT.u0, DUCT.u1, s), lerp(DUCT.r0, DUCT.r1, s), lerp(DUCT.y0, DUCT.y1, s)];
function aqueduct(b: Builder, share = 1, wet = true): void {
  const n = Math.round(DUCT.n * share);
  const half = 0.066;
  const p = (s: number, out: number, up: number): Vec3 => { const [u, r, y] = duct(s); return polar(u, r + out, y + up); };
  const bay = 3;
  // La travée : le bas du tablier remonte en arc entre deux piles.
  const drop = (k: number): number => { const f = (k % bay) / bay; return -0.05 - 0.13 * (1 - Math.sin(f * Math.PI)) ** 1.6; };
  for (let k = 0; k < n; k++) {
    const [s, t] = [k / DUCT.n, (k + 1) / DUCT.n];
    const [d, e] = [drop(k), k % bay === bay - 1 ? drop(0) : drop(k + 1)];
    onyx(b, (Math.floor(k / bay) % 2) ? ONYX : mix(ONYX, ONYXPALE, 0.4));
    b.face([p(t, half, e), p(s, half, d), p(s, half, 0.035), p(t, half, 0.035)]);
    b.face([p(s, -half, d), p(t, -half, e), p(t, -half, 0.035), p(s, -half, 0.035)], 0.9);
    b.face([p(s, half, d), p(t, half, e), p(t, -half, e), p(s, -half, d)], 0.8);
    gilt(b);
    for (const q of [1, -1]) {
      const [o, i] = [half * q * 1.12, half * q * 0.68];
      const top = [p(t, o, 0.045), p(s, o, 0.045), p(s, i, 0.04), p(t, i, 0.04)];
      b.face(q > 0 ? top : top.reverse());
      const rim = [p(t, o, 0.02), p(s, o, 0.02), p(s, o, 0.045), p(t, o, 0.045)];
      b.face(q > 0 ? rim : rim.reverse());
    }
    if (wet) lava(b, k % 4 === 1 ? '#ff8a35' : LAVA); else b.use(ONYXDEEP, { vary: 0.02, snow: 0.2 });
    b.face([p(t, half * 0.7, 0.03), p(s, half * 0.7, 0.03), p(s, -half * 0.7, 0.03), p(t, -half * 0.7, 0.03)]);
  }
  { const [u, r, y] = duct(0); onyx(b, ONYXPALE); about(b, u + 0.004, r, y - 0.05, () => b.box(0.05, 0.15, 0.17, { bevel: 0.01, middle: true })); }
  if (share === 1) {
    // Au bout, un tablier d'or, et la lave verse dans le creuset.
    const [u, r, y] = duct(1);
    onyx(b, ONYXPALE);
    about(b, u - 0.006, r, y, () => b.box(0.06, 0.13, 0.17, { bevel: 0.01, middle: true }));
    gilt(b);
    about(b, u + 0.02, r - 0.055, y + 0.012, () => b.box(0.17, 0.03, 0.1, { bevel: 0.006, middle: true }));
    lava(b);
    b.tube([polar(u + 0.02, r + 0.02, y + 0.03), polar(u + 0.02, r - 0.08, y + 0.034), polar(u + 0.02, r - 0.14, y - 0.01), polar(u + 0.02, r - 0.19, 1.79)], [0.035, 0.04, 0.04, 0.055], 7);
    lava(b, MOLTEN);
    b.tube([polar(u + 0.02, r - 0.02, y + 0.06), polar(u + 0.02, r - 0.1, y + 0.06), polar(u + 0.02, r - 0.172, y - 0.01), polar(u + 0.02, r - 0.22, 1.8)], 0.016, 4);
  }
  // Les piles, jusqu'au flanc du volcan.
  for (let k = 0; k <= n; k += bay) {
    const [u, r, y] = duct(k / DUCT.n);
    let foot = y;
    while (foot > SILL && flank(foot) < r + 0.02) foot -= 0.03;
    onyx(b, k % 2 ? ONYXPALE : ONYX);
    b.turn(u * TAU, () => b.move(0, foot - 0.03, r, () => b.box(0.05, y - foot - 0.02, 0.1, { bevel: 0 })));
  }
}

/** Le trop-plein : un bec d'or au bord de l'aqueduc, et la lave retombe dans la douve. */
function spill(b: Builder, s: number): void {
  const [u, r, y] = duct(s);
  const run = [polar(u, r + 0.04, y + 0.036), polar(u, r + 0.085, y + 0.03), polar(u, r + 0.12, y - 0.05), polar(u, 0.915, y * 0.55), polar(u, 0.92, 0.0)];
  lava(b);
  b.tube(run, [0.026, 0.03, 0.03, 0.034, 0.046], 6);
  lava(b, MOLTEN);
  b.tube(run.slice(1).map(([x, h, z]): Vec3 => [x * 1.026, h, z * 1.026]), 0.012, 4);
  b.move(...polar(u, 0.92, 0.024), () => b.lathe([[0.075, 0], [0.04, 0.022], [0, 0.026]], 10));
  gilt(b);
  about(b, u, r + 0.075, y + 0.0, () => b.box(0.1, 0.028, 0.07, { bevel: 0.006, middle: true }));
}
/** La cour : de grandes dalles noires sur un lit d'or, la douve de lave autour du volcan, la bordure au joueur. */
function court(b: Builder, wet = true): void {
  gilt(b);
  band(b, 0.99, 0.034, 1.22, 0.032, 40);
  for (const [r0, r1, n] of [[1.0, 1.105, 25], [1.12, 1.205, 31]] as const) for (let k = 0; k < n; k++) {
    const [u0, u1] = [(k + 0.06) / n, (k + 0.94) / n];
    onyx(b, k % 4 === 1 ? '#8a7d90' : mix(ONYX, ONYXPALE, b.random() * 0.8));
    b.face([polar(u0, r1, 0.04), polar(u1, r1, 0.04), polar(u1, r0, 0.041), polar(u0, r0, 0.041)]);
  }
  onyx(b);
  b.lathe([[1.27, -0.35], [1.3, 0.02], [1.29, 0.05], [1.21, 0.056], [1.2, 0.03]], 44);
  for (let k = 0; k < 40; k++) { if (wet) team(b, 0); else onyx(b, ONYXPALE); b.face([polar(k / 40, 1.296, 0.052), polar((k + 1) / 40, 1.296, 0.052), polar((k + 1) / 40, 1.274, 0.0585), polar((k + 0.5) / 40, 1.212, 0.0595), polar(k / 40, 1.274, 0.0585)]); }
  if (wet) lava(b); else b.use('#4b3f45', { vary: 0.03, snow: 0.3 });
  b.lathe([[0.99, 0.02], [0.84, 0.02]], 40);
  if (wet) { lava(b, MOLTEN); b.lathe([[0.94, 0.024], [0.9, 0.024]], 40); }
  gilt(b);
  b.lathe([[1.0, 0.02], [1.0, 0.054], [0.975, 0.054], [0.97, 0.01]], 40);
}
/** Le socle du volcan. */
const plinth: Draw = (b) => {
  onyx(b);
  b.lathe([[0.87, -0.3], [0.86, SILL - 0.03], [0.845, SILL], [0, SILL + 0.004]], 40);
  gilt(b);
  b.lathe([[0.862, SILL - 0.045], [0.876, SILL - 0.03], [0.868, SILL + 0.012], [0.835, SILL + 0.012], [0.83, SILL]], 40);
};

const solarForge: Craft = {
  seed: 8024,
  base: (b) => { court(b); plinth(b); },
  walls: (b) => { cone(b); kintsugi(b, slope, 9, 0.06, 0.92, 0.009); porch(b); perron(b); for (const c of HORNS) forged(b, c); },
  roof: (b) => {
    crucible(b);
    gallery(b);
  },
  trade: (b) => { for (const s of [-1, 1]) runnel(b, s * 0.098, s * 0.016); aqueduct(b); for (const s of [0.17, 0.37, 0.565]) spill(b, s); noria(b); },
  decor: (b) => {
    for (const c of HORNS) organ(b, c);
    for (const u of [0.294, 0.431, 0.569, 0.706]) heatsail(b, polar(u, 1.14, 0.03), polar(u, 1.43, 0.98), 0.36);
    for (const [u, r, q, h] of [[0.142, 1.11, 0.082, 0.075], [0.172, 1.12, 0.094, 0.11], [0.402, 1.12, 0.075, 0.08]] as const) spring(b, polar(u, r), q, h);
    for (const [u, r, y] of [[0.17, 0, 0.66], [0.31, 0, 0.7], [-0.31, 0, 0.55], [-0.175, 0, 1.06], [0.5, 0, 0.6]] as const) about(b, u, flank(y) - 0.012 + r, y, () => b.pitch(-0.45, () => glim(b, 0.052)));
    for (const s of [-1, 1]) brazier(b, [s * 0.385, 0.035, 1.12]);
    about(b, -0.128, 1.13, 0.04, () => b.turn(0.5, () => ingots(b, 3)));
    about(b, -0.197, 1.13, 0.04, () => b.turn(-0.4, () => anvil(b)));
    about(b, 0.115, 1.17, 0.036, () => b.turn(0.2, () => bench(b)));
    for (const [u, r, s] of [[0.2, 1.13, 0.1], [0.3, 1.13, 0.12], [-0.43, 1.1, 0.12], [-0.415, 1.17, 0.09], [0.445, 1.14, 0.1]] as const) aloe(b, polar(u, r, 0.035), s, r > 1.12);
  },
};

/** Le tiers : la cour est tracée, la douve à sec ; du volcan, un tambour et des cerces ; les côtes sortent du sol. */
const forgeFounded: Draw = (b) => {
  court(b, false);
  plinth(b);
  cone(b, 1);
  // Le dedans du tambour, et au fond la première lave.
  const lip = slope(0, 1 / 3);
  onyx(b, ONYXDEEP);
  b.lathe([[lip[2] - 0.035, lip[1]], [flank(SILL + 0.1) - 0.04, SILL + 0.1], [flank(SILL) - 0.05, SILL + 0.006]], 30);
  gilt(b);
  b.lathe([[lip[2] + 0.004, lip[1] - 0.012], [lip[2] + 0.012, lip[1] + 0.004], [lip[2] - 0.036, lip[1] + 0.004], [lip[2] - 0.036, lip[1] - 0.012]], 30);
  b.lathe([[0.25, SILL], [0.25, SILL + 0.05], [0.21, SILL + 0.05], [0.2, SILL + 0.01]], 22);
  lava(b);
  b.lathe([[0.21, SILL + 0.026], [0, SILL + 0.032]], 18);
  lava(b, MOLTEN);
  b.lathe([[0.1, SILL + 0.033], [0.03, SILL + 0.07], [0, SILL + 0.15]], 9);
  gilt(b);
  for (let k = 0; k < 11; k++) b.tube([0.33, 0.6, 1].map((v) => slope(k / 11, v)), 0.013, 4);
  for (const v of [0.6, 1]) { const p = slope(0, v); b.lathe([[p[2] - 0.012, p[1]], [p[2], p[1] - 0.014], [p[2] + 0.014, p[1]], [p[2], p[1] + 0.014], [p[2] - 0.012, p[1]]], 30); }
  HORNS.forEach((c, k) => { const laid = c.h < 3 ? 0.42 : [0.26, 0.23, 0.2, 0.3, 0.27][k]; forged(b, c, laid); if (c.h > 3) traced(b, c, laid, laid + 0.16, 3); organ(b, c); });
  perron(b, 2, false);
  catwalk(b, FORGE, 1.31, 1.45, 1.2, 0.13, 0.87, 26);
  for (const u of [0.147, 0.294, 0.431, 0.569, 0.706, 0.853]) mast(b, FORGE, u, 1.23, 1.44, 1.46);
  tarp(b, 0.262, 0.326, 1.462, 0.82, 1.17);
  tarp(b, 0.538, 0.6, 1.462, 0.82, 1.17);
  b.move(...polar(0.08, 0.85, 1.75), () => b.turn(0.5, () => bee(b, FORGE, () => { gilt(b); b.tube(Array.from({ length: 7 }, (_, k): Vec3 => [lerp(-0.2, 0.2, k / 6), -0.34 - 0.08 * Math.cos((k / 6 - 0.5) * 3), 0]), 0.016, 5); for (const q of [-1, 1]) b.tube([[q * 0.1, -0.22, 0], [q * 0.2, -0.345, 0]], 0.006, 3); })));
  b.move(...polar(0.9, 0.7, 2.05), () => b.turn(-0.4, () => bee(b, FORGE, () => { onyx(b, ONYXPALE); b.move(0, -0.42, 0, () => b.box(0.28, 0.2, 0.04, { bevel: 0.01 })); gilt(b); b.move(0, -0.33, 0.022, () => b.box(0.28, 0.014, 0.006, { bevel: 0 })); })));
  // Ce qui attend : des plaques de céramique, de l'or, l'obsidienne, la roue de la noria couchée.
  about(b, 0.142, 1.1, 0.04, () => { for (let k = 0; k < 4; k++) { onyx(b, k % 2 ? '#8a7d90' : ONYXPALE); b.move((k % 2) * 0.012, k * 0.036, 0, () => b.turn(k * 0.12, () => b.box(0.28, 0.032, 0.17, { bevel: 0.008 }))); } });
  about(b, -0.175, 1.12, 0.04, () => b.turn(0.3, () => ingots(b, 3)));
  about(b, -0.142, 1.12, 0.04, () => b.turn(0.1, () => ingots(b, 2)));
  about(b, 0.05, 1.13, 0.04, () => { gilt(b); b.lathe([[0.14, 0], [0.14, 0.045], [0.11, 0.045], [0.11, 0], [0.14, 0]], 18); onyx(b, ONYXPALE); for (let k = 0; k < 3; k++) b.turn((k / 3) * Math.PI, () => b.move(0, 0.022, 0, () => b.box(0.24, 0.022, 0.026, { bevel: 0, middle: true }))); });
  about(b, -0.05, 1.13, 0.04, () => { for (const [x, z, q] of [[0, 0, 0.07], [0.09, 0.04, 0.05], [-0.08, 0.05, 0.055]]) b.use('#2a2333', { vary: 0.1, snow: 0.3 }).move(x, q * 0.5, z, () => b.ball(q, q * 0.8, q, { detail: 0, flat: true })); });
};
/** Les deux tiers : le volcan est recousu, la lave remplit la douve, les côtes se ferment en tracé d'or autour d'une place vide. */
const forgeRaised: Draw = (b) => {
  court(b);
  plinth(b);
  cone(b);
  kintsugi(b, slope, 9, 0.06, 0.92, 0.009);
  porch(b);
  perron(b);
  crucible(b, false);
  aqueduct(b, 0.56, false);
  noria(b);
  HORNS.forEach((c, k) => { const laid = c.h < 3 ? 1 : [0.58, 0.5, 0.44, 0.54, 0.47][k]; forged(b, c, laid); if (laid < 1) traced(b, c, laid); organ(b, c); });
  heatsail(b, polar(0.431, 1.14, 0.03), polar(0.431, 1.43, 0.98), 0.36);
  for (const [u, r, y] of [[0.17, 0, 0.66], [0.31, 0, 0.7], [0.5, 0, 0.6]] as const) about(b, u, flank(y) - 0.012 + r, y, () => b.pitch(-0.45, () => glim(b, 0.052)));
  catwalk(b, FORGE, 1.27, 1.41, 2.6, 0.17, 0.83, 24);
  for (const u of [0.294, 0.431, 0.569, 0.706]) { onyx(b); b.tube([polar(u, 1.23, -0.3), polar(u, 1.39, 0.9), polar(u, 1.42, 1.9), polar(u, 1.39, 2.74)], [0.036, 0.03, 0.024, 0.015], 6); b.use(FORGE.lamp, { glow: 2, vary: 0, snow: 0 }).move(...polar(u, 1.39, 2.79), () => bead(b, 0.034, 0.042)); }
  tarp(b, 0.262, 0.326, 1.422, 2.2, 2.57);
  tarp(b, 0.674, 0.738, 1.422, 2.2, 2.57);
  // Une abeille pose une plaque ; l'autre apporte la première étincelle.
  b.move(...polar(0.8, 0.95, 3.3), () => b.turn(-0.6, () => bee(b, FORGE, () => { onyx(b, ONYXPALE); b.move(0, -0.42, 0, () => b.box(0.28, 0.2, 0.04, { bevel: 0.01 })); gilt(b); b.move(0, -0.33, 0.022, () => b.box(0.28, 0.014, 0.006, { bevel: 0 })); })));
  b.move(0.05, 2.95, 0.1, () => b.turn(0.4, () => bee(b, FORGE, () => { b.move(0, -0.36, 0, () => { lava(b, '#ffa63c'); b.ball(0.085, 0.085, 0.085, { detail: 1 }); for (let k = 0; k < 12; k++) { const y = 1 - ((k + 0.5) / 12) * 2; const f = Math.sqrt(1 - y * y); const d: Vec3 = [Math.cos(k * 2.4) * f, y, Math.sin(k * 2.4) * f]; upright(b, [d[0] * 0.075, d[1] * 0.075, d[2] * 0.075], d, () => { lava(b, MOLTEN); b.lathe([[0.026, 0], [0, 0.06]], 5); }); } }); })));
  about(b, 0.142, 1.1, 0.04, () => { for (let k = 0; k < 3; k++) { onyx(b, k % 2 ? '#8a7d90' : ONYXPALE); b.move((k % 2) * 0.012, k * 0.036, 0, () => b.turn(k * 0.12, () => b.box(0.26, 0.032, 0.16, { bevel: 0.008 }))); } });
  about(b, 0.18, 1.12, 0.04, () => ingots(b, 3));
};

const captiveSun: Draw = (b) => {
  b.move(0, SUN, 0, () => {
    lava(b, '#ffa63c');
    b.ball(0.44, 0.44, 0.44, { detail: 2 });
    const n = 28;
    for (let k = 0; k < n; k++) {
      const [y, a] = [1 - ((k + 0.5) / n) * 2, k * 2.4];
      const f = Math.sqrt(1 - y * y);
      const d: Vec3 = [Math.cos(a) * f, y, Math.sin(a) * f];
      upright(b, [d[0] * 0.415, d[1] * 0.415, d[2] * 0.415], d, () => { lava(b, [MOLTEN, '#ff8a35', '#ffd070'][k % 3]); b.lathe([[0.086, 0], [0.036, 0.075], [0, k % 3 ? 0.14 : 0.2]], 7); });
    }
    // Des arches de feu, qui sortent et retombent.
    lava(b, '#ff7a2a');
    for (const [yaw, tilt, w] of [[0.4, 0.3, 0.42], [2.5, -0.5, 0.36], [4.4, 0.75, 0.4]]) b.turn(yaw, () => b.pitch(tilt, () => b.tube(Array.from({ length: 9 }, (_, k): Vec3 => { const a = (k / 8 - 0.5) * w * 2; const q = 0.43 + 0.16 * Math.sin((k / 8) * Math.PI) ** 0.7; return [Math.sin(a) * q, 0, Math.cos(a) * q]; }), [0.03, 0.026, 0.02, 0.017, 0.016, 0.017, 0.02, 0.026, 0.03], 5)));
    // Les anneaux qui le tiennent, l'un dans l'autre.
    b.roll(0.16, () => b.pitch(0.12, () => recast(b, (c, s) => (c === AQUA ? ['#ff8a3a', { ...s, glow: 2 }] : c === HONEY || c === CREAM ? [ONYXPALE, { ...s, glow: 1 }] : [c, s]), () => halo(b, 0.785, 0.07, 28))));
    const gimbal = (r: number, yaw: number, tilt: number, paint: () => void): void => void b.turn(yaw, () => b.pitch(tilt, () => { paint(); b.lathe([[r, -0.024], [r, 0.024], [r - 0.045, 0.024], [r - 0.045, -0.024], [r, -0.024]], 34); lava(b, '#ff9a3c'); b.lathe([[r - 0.046, 0.01], [r - 0.046, -0.01]], 34); for (const s of [-1, 1]) { gilt(b); b.move(s * (r - 0.02), 0, 0, () => b.lathe([[0, -0.042], [0.034, -0.026], [0.042, 0], [0.034, 0.026], [0, 0.042]], 7)); } }));
    gimbal(0.73, 0.6, 1.05, () => gilt(b));
    gimbal(0.665, -0.9, -0.8, () => onyx(b, ONYXPALE));
  });
};

const only = (seed: number, draw: Draw): Craft => ({ seed, base: draw, walls: () => undefined, roof: () => undefined, trade: () => undefined, decor: () => undefined });

export const STONE_WONDERS: Record<string, () => MeshData> = {
  'make:wonder.mountain@6': raise(crystalPeak),
  'heart:wonder.mountain@6': raise(only(8015, crystalHeart)),
  'rise1:wonder.mountain@6': raise(only(8016, peakFounded)),
  'rise2:wonder.mountain@6': raise(only(8017, peakRaised)),
  'make:wonder.volcano@6': raise(solarForge),
  'heart:wonder.volcano@6': raise(only(8025, captiveSun)),
  'rise1:wonder.volcano@6': raise(only(8026, forgeFounded)),
  'rise2:wonder.volcano@6': raise(only(8027, forgeRaised)),
};
