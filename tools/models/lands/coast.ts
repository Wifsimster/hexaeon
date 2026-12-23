import { along, basket, BONE, CLAY, cloth, cover, cream, CREAM, firepit, HIDE, jar, knot, pan, ring, size, TAU, team, upright, WHITE, type Plan, type Spot, type Stage } from '../buildings.ts';
import { cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Le rivage : vent salé, sable, pas un arbre droit. On bâtit avec ce que la mer apporte : bois flotté blanchi, coques retournées,
 * os de baleine, voiles, filets, coquillages. Mêmes règles que `buildings.ts` : trois états par bâtiment, façade vers +z,
 * talus jusqu'à y = -0.3, `tint: 1` pour la couleur du joueur.
 */

const DRIFT = { low: '#9f9280', high: '#ece5d7' } as const;
const SAND = '#e8cf99';
const TAR = '#574a40';
const HEMP = '#a8824a';
const PLANKS = { plank: true, width: 0.2, thick: 0.026, low: DRIFT.low, high: DRIFT.high } as const;
const NET = '#6f6350';
const SEAL = '#8e8d89';
const SHELL = ['#f0c9b4', '#fbeadb', '#e79f86', '#f6d9c4'] as const;
const PEBBLE = ['#a3a5a2', '#c9c5bd', '#8a8c8a', '#e2ddd3', '#b59f94', '#b0b0aa'] as const;
const ORE = ['#d8763a', '#9a6f58', '#f0a45c', '#b9582c'] as const;

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);

// ------------------------------------------------------ bois flotté, os

/** Un tube dont le tracé tient dans le plan de normale `n` : sa section ne se tord jamais. */
function limb(b: Builder, pts: readonly Vec3[], r: number | readonly number[], around: number, n: Vec3): void {
  const y = unit(n);
  const z = unit(cross(Math.abs(y[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], y));
  const x = cross(y, z);
  b.within([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0], () => void b.tube(pts.map((p): Vec3 => [dot(p, x), dot(p, y), dot(p, z)]), r, around));
}
/** Une branche que la mer a rendue : pâle, tordue, le bout usé (`cut`) ou taillé (`point`), parfois un moignon. */
function drift(b: Builder, from: Vec3, to: Vec3, r: number, o: { tone?: number; bend?: number; around?: number; tip?: 'cut' | 'point' | 'none'; both?: boolean; stub?: number } = {}): void {
  const { tone = b.random(), bend = 1, around = 6, tip = 'cut', both = false, stub = 0 } = o;
  const d = unit(sub(to, from));
  const side = unit(cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d));
  const up = cross(d, side);
  const a = b.random() * TAU;
  const n = add([side[0] * Math.cos(a), side[1] * Math.cos(a), side[2] * Math.cos(a)], up, Math.sin(a));
  const t = cross(n, d);
  const w = bend * Math.min(0.03, size(sub(to, from)) * 0.05);
  const [p, q] = [(0.4 + b.random() * 0.6) * w, (b.random() - 0.7) * w];
  const color = mix(DRIFT.low, DRIFT.high, tone);
  const pts = [from, add(along(from, to, 0.3), t, p), add(along(from, to, 0.66), t, q), to];
  b.use(color, { vary: 0.03, snow: 0.6 });
  limb(b, pts, [r * 1.08, r * (0.9 + b.random() * 0.12), r * (0.94 + b.random() * 0.14), r * 0.86], around, n);
  for (const [end, back, k] of [[to, pts[2], 0.86], ...(both ? [[from, pts[1], 1.08]] : [])] as Array<[Vec3, Vec3, number]>) {
    if (tip === 'none') continue;
    b.use(tip === 'cut' ? mix(color, '#c2a887', 0.45) : mix(color, '#fffaf0', 0.5), { vary: 0.04, snow: 0.6 });
    upright(b, end, add(end, sub(end, back)), () => b.lathe(tip === 'cut' ? [[r * k, -0.001], [0, r * 0.3]] : [[r * k, -0.001], [0, r * 3]], around));
  }
  if (stub) {
    const foot = along(pts[1], pts[2], 0.5);
    b.use(color, { vary: 0.05, snow: 0.6 }).tube([foot, add(add(foot, t, stub), d, stub * 0.7)], [r * 0.6, r * 0.28], 5);
  }
}
/** Un os de baleine en arc, de `foot` à `head`, bombé vers `out`. */
function rib(b: Builder, foot: Vec3, head: Vec3, out: Vec3, bulge: number, r: number, around = 6): void {
  const pts = seq(7).map((f) => add(along(foot, head, f), out, bulge * Math.sin(Math.PI * f ** 0.85)));
  b.use(BONE, { vary: 0.03, snow: 0.4 });
  limb(b, pts, [0.8, 1.02, 1.08, 1.05, 0.96, 0.84, 0.68, 0.42].map((k) => k * r), around, cross(sub(head, foot), out));
}
/** Une vertèbre à plat, ses trois ailes autour : billot, tabouret ou établi. */
function vertebra(b: Builder, x: number, y: number, z: number, r: number, h: number, yaw = 0): void {
  const n = r < 0.08 ? 7 : 11;
  b.move(x, y, z, () => b.turn(yaw, () => {
    for (const [a, l] of [[0, 1], [2.1, 1.25], [-2.1, 1.25]] as const) b.turn(a, () => b.use(mix(BONE, '#d9c39a', 0.3), { vary: 0.03, snow: 0.6 }).move(0, h * 0.6, r * 0.7, () => b.pitch(Math.PI / 2, () => b.slab([[-0.24 * r, 0], [0.24 * r, 0], [0.42 * r, l * r], [0, l * r * 1.12], [-0.42 * r, l * r]], h * 0.32))));
    b.use(BONE, { vary: 0.02, snow: 0.6 }).lathe([[r * 0.98, -0.02], [r, h * 0.08], [r * 0.84, h * 0.5], [r, h * 0.92], [r * 0.9, h], [r * 0.72, h * 0.985]], n);
    b.use('#dcc7a0', { vary: 0.02, snow: 0.6 }).lathe([[r * 0.73, h * 0.985], [0, h * 0.95]], n);
  }));
}
const lash = (b: Builder, x: number, y: number, z: number, r: number, h = 0.03): void => void b.use(HEMP, { vary: 0.05, snow: 0.2 }).move(x, y - h / 2, z, () => b.lathe([[r * 0.85, 0], [r * 1.28, h * 0.5], [r * 0.85, h]], 7));

// -------------------------------------------------------------- coques

/** Une coque : `f` va de la poupe (0) à la proue (1), `s` d'un plat-bord (-1) à l'autre (1), la quille en 0. */
type Hull = (f: number, s: number) => Vec3;
interface Lines { long: number; beam: number; deep: number; sheer?: number; at?: Vec3; lean?: number; yaw?: number; afloat?: boolean }
/** Retournée, la quille au ciel, longue le long de x ; `lean` la couche sur un bord, `afloat` la remet à l'endroit. */
const hull = ({ long, beam, deep, sheer = 0.06, at = [0, 0, 0], lean = 0, yaw = 0, afloat = false }: Lines): Hull => {
  const [cl, sl, cy, sy] = [Math.cos(lean), Math.sin(lean), Math.cos(yaw), Math.sin(yaw)];
  return (f, s) => {
    const e = 2 * f - 1;
    const x = (e * long) / 2;
    // En amande vue de dessus ; ronde au milieu, en V vers les étraves.
    let y = -sheer * e * e + deep * (1 - Math.abs(e) ** 4) * (1 - Math.abs(s) ** lerp(2, 1.2, e * e));
    let z = (beam / 2) * (1 - Math.abs(e) ** 2.3) * Math.sign(s) * Math.abs(s) ** 0.84;
    if (afloat) [y, z] = [-y, -z];
    [y, z] = [y * cl + z * sl, z * cl - y * sl];
    return [at[0] + x * cy + z * sy, at[1] + y, at[2] + z * cy - x * sy];
  };
};
/** Un point de la coque, décollé vers le dehors. */
const off = (h: Hull, f: number, s: number, lift: number): Vec3 => {
  const [g, q] = [Math.max(0.05, Math.min(0.95, f)), Math.max(-0.97, Math.min(0.97, s))];
  return add(h(f, s), unit(cross(sub(h(g, q + 0.02), h(g, q - 0.02)), sub(h(g + 0.02, q), h(g - 0.02, q)))), lift);
};
/** Le bordé à clins : des virures qui se recouvrent, en bois flotté dépareillé ; la dernière est peinte à la couleur du joueur. */
function strakes(b: Builder, h: Hull, o: { n?: number; from?: number; to?: number; sides?: readonly number[]; first?: number; last?: number; lap?: number; wale?: boolean; cols?: number; light?: number } = {}): void {
  const { n = 5, from = 0, to = 1, sides = [-1, 1], first = 0, last = n, lap = 0.013, wale = true, cols = 14, light = 0 } = o;
  const fs = seq(cols).map((k) => lerp(from, to, k));
  for (const s of sides) {
    const turned = (q: Vec3[]): Vec3[] => (s > 0 ? q : q.reverse());
    for (let k = first; k < last; k++) {
      const [a, c] = [(k / n) * s, ((k + 1) / n) * s];
      const c2 = Math.min(1, (k + 1.22) / n) * s;
      const painted = wale && k === n - 1;
      let [left, tone] = [1 + Math.floor(b.random() * 4), b.random()];
      for (let i = 0; i < cols; i++) {
        const [f0, f1] = [fs[i], fs[i + 1]];
        // Dessous, une peau de brai sombre ; dedans, le bois à nu.
        const skin = [h(f0, c), h(f1, c), h(f1, a), h(f0, a)];
        b.use(TAR, { vary: 0.02, snow: 0 }).face(turned([...skin]));
        b.use(mix(DRIFT.low, TAR, 0.35), { vary: 0.03, snow: 0 }).face(turned([off(h, f0, c, -0.005), off(h, f1, c, -0.005), off(h, f1, a, -0.005), off(h, f0, a, -0.005)]).reverse());
        const end = left === 1 || i === cols - 1;
        const g1 = end ? f1 - 0.005 : f1;
        const [u0, u1, l0, l1] = [off(h, f0, a, 0.004), off(h, g1, a, 0.004), off(h, f0, c2, lap), off(h, g1, c2, lap)];
        if (painted) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.6 });
        else b.use(mix(DRIFT.low, DRIFT.high, Math.min(1, tone + light)), { vary: 0.012, snow: 0.8 });
        b.face(turned([l0, l1, u1, u0]));
        b.face(turned([l0, off(h, f0, c2, -0.002), off(h, g1, c2, -0.002), l1]), 0.72);
        if (end && k < n - 1) for (const q of [0.25, 0.7]) {
          const [d0, d1, w] = [g1 - 0.014, g1 - 0.006, 0.05 / n];
          const m = lerp(a, c2, q);
          const up = lerp(0.004, lap, q) + 0.002;
          b.use(TAR, { vary: 0, snow: 0 }).face(turned([off(h, d0, m + w * s, up), off(h, d1, m + w * s, up), off(h, d1, m - w * s, up), off(h, d0, m - w * s, up)]));
        }
        if (--left === 0) [left, tone] = [2 + Math.floor(b.random() * 3), b.random()];
      }
    }
  }
}
/** La quille, qui se prolonge en étrave à chaque bout, et les deux plats-bords. */
function keel(b: Builder, h: Hull, r: number, o: { stem?: number; rail?: number; normal?: Vec3 } = {}): void {
  const { stem = 0.06, rail = r * 0.55, normal } = o;
  const n = normal ?? unit(cross(sub(h(0.9, 0), h(0.1, 0)), sub(h(0.5, 0), along(h(0, 0), h(1, 0), 0.5))));
  const line = seq(12).map((f) => off(h, f, 0, r * 0.7));
  const tips = ([[h(0, 0), h(0.05, 0)], [h(1, 0), h(0.95, 0)]] as const).map(([p, q]) => add(p, unit(sub(p, q)), stem));
  b.use(mix(DRIFT.low, TAR, 0.42), { vary: 0.02, snow: 0.8 });
  limb(b, [tips[0], ...line, tips[1]], [r * 0.75, ...line.map(() => r), r * 0.75], 6, n);
  if (rail) for (const s of [-1, 1]) b.use(mix(DRIFT.low, DRIFT.high, 0.1), { vary: 0.03, snow: 0.6 }).tube(seq(10).map((f) => h(f, s)), rail, 5);
}
/** Les couples et les lisses, avant le bordé. */
function frames(b: Builder, h: Hull, n: number, r: number, bone = false): void {
  for (let k = 0; k < n; k++) {
    const f = lerp(0.08, 0.92, k / (n - 1));
    const pts = seq(8).map((q) => off(h, f, q * 2 - 1, -r));
    b.use(bone ? BONE : mix(DRIFT.low, DRIFT.high, b.random() * 0.7), { vary: 0.04, snow: 0.5 });
    limb(b, pts, r, 5, sub(h(Math.min(1, f + 0.05), 0), h(f - 0.05, 0)));
  }
}
/** Une étoffe jetée en travers d'une coque, de `s0` à `s1` : voile du joueur, un lé sur deux. */
function throwover(b: Builder, h: Hull, f0: number, f1: number, s0: number, s1: number, n: number, lift = 0.03, hang = 0): void {
  const lay: Spot = (u, v) => { const s = lerp(s1, s0, v); const p = off(h, lerp(f0, f1, u), Math.max(-1, Math.min(1, s)), lift); const past = Math.max(0, Math.abs(s) - 1); return [p[0], p[1] - past * hang, p[2]]; };
  cloth(b, lay, n, 9, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
}

// ------------------------------------------- cordes, voiles et filets

const rope = (b: Builder, pts: readonly Vec3[], r = 0.007, color: string = HEMP): void => void b.use(color, { vary: 0.03, snow: 0.2 }).tube(pts, r, r < 0.0076 ? 3 : 4);
/** Une corde qui pend entre deux points. */
const slack = (a: Vec3, c: Vec3, sag: number, n = 5): Vec3[] => seq(n).map((f) => { const p = along(a, c, f); return [p[0], p[1] - sag * Math.sin(f * Math.PI), p[2]]; });
/** Une voile : des lés cousus, une ralingue tout autour. */
function sail(b: Builder, at: Spot, nu: number, nv: number, paint: (i: number, j: number) => void = (i) => (i % 2 ? cream(b) : team(b))): void {
  cloth(b, at, nu, nv, paint);
  rope(b, [...seq(nu).map((u) => at(u, 0)), ...seq(nv).slice(1).map((v) => at(1, v)), ...seq(nu).slice(1).map((u) => at(1 - u, 1)), ...seq(nv).slice(1).map((v) => at(0, 1 - v))], 0.0075);
}
/** Un filet à larges mailles, posé sur une surface. */
function net(b: Builder, at: Spot, nu: number, nv: number, r = 0.0048, color: string = NET): void {
  b.use(color, { vary: 0.05, snow: 0.2 });
  for (const s of [0, 1]) for (let k = -nv + 1; k < nu; k++) {
    const pts: Vec3[] = [];
    for (let j = 0; j <= nv; j++) if (k + j >= 0 && k + j <= nu) pts.push(at(s ? 1 - (k + j) / nu : (k + j) / nu, j / nv));
    if (pts.length > 1) b.tube(pts, r, 3);
  }
}
/** Un ballot pris dans un filet : cailloux ou minerai. */
function netbag(b: Builder, x: number, y: number, z: number, r: number, colors: readonly string[], n = 11): void {
  b.move(x, y, z, () => {
    b.use(mix(colors[0], '#4a3a2a', 0.4), { vary: 0.02, snow: 0.3 }).ball(r * 0.82, r * 0.8, r * 0.82, { detail: 1 });
    for (let k = 0; k < n; k++) {
      const q = 1 - ((k + 0.5) / n) * 1.8;
      const w = Math.sqrt(Math.max(0, 1 - q * q));
      b.use(colors[k % colors.length], { vary: 0.1, snow: 0.5 }).move(Math.sin(k * 2.4) * w * r * 0.7, q * r * 0.68, Math.cos(k * 2.4) * w * r * 0.7, () => b.ball(r * 0.36, r * 0.32, r * 0.36, { detail: 0, flat: true, rough: 0.12 }));
    }
    net(b, (u, v) => { const a = v * 2.6 + 0.25; const w = Math.sin(a) * r * 1.07; return [Math.sin(u * TAU) * w, -Math.cos(a) * r * 1.05, Math.cos(u * TAU) * w]; }, 7, 4);
    b.use(HEMP, { snow: 0.2 }).move(0, r * 0.98, 0, () => b.lathe([[r * 0.34, 0], [r * 0.16, r * 0.12], [r * 0.3, r * 0.3], [0, r * 0.26]], 7));
  });
}
/** Une glène de cordage posée à plat. */
function coil(b: Builder, x: number, y: number, z: number, r: number, turns = 3): void {
  for (let k = 0; k < turns; k++) b.use(k % 2 ? HEMP : '#c39d62', { vary: 0.05, snow: 0.5 }).move(x + Math.sin(k * 2) * 0.004, y + k * 0.016, z, () => b.lathe([[r * 0.66, 0.002], [r * 0.8, -0.004], [r, 0.004], [r * 0.98, 0.016], [r * 0.8, 0.021], [r * 0.64, 0.01]], 11));
}
/** Une échelle de corde, un peu lâche. */
function ropeLadder(b: Builder, foot: Vec3, head: Vec3, w: number, step = 0.095): void {
  const side = unit(cross([0, 1, 0], sub(head, foot)));
  const l = size(sub(head, foot));
  const at = (f: number, s: number): Vec3 => add(add(along(foot, head, f), side, s * w), cross(unit(sub(head, foot)), side), 0.02 * Math.sin(f * Math.PI));
  for (const s of [-1, 1]) rope(b, seq(5).map((f) => at(f, s)), 0.009);
  for (let k = 1; k < Math.round(l / step); k++) b.use(mix(DRIFT.low, DRIFT.high, b.random()), { vary: 0.04, snow: 0.5 }).tube([at((k * step) / l, -1.3), at((k * step) / l, 1.3)], 0.0115, 5);
}

// ------------------------------------------------- ce que la grève rend

/** Le sable : bord mouillé, rides de vent, oyats, coquilles et galets semés. */
function shore(b: Builder, reach: (a: number) => number, o: { tufts?: number; bits?: number; color?: string } = {}): void {
  const { tufts = 6, bits = 9, color = SAND } = o;
  const n = 27;
  const at = (a: number, f: number, y: number): Vec3 => { const r = reach(a) * f * (f < 0.9 ? 1 + 0.05 * Math.sin(a * 3 + f * 9) + 0.03 * Math.sin(a * 7 + f * 5) : 1); return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  const rows: ReadonlyArray<readonly [number, number, string]> = [[0, 0.034, color], [0.3, 0.033, mix(color, '#fff2cf', 0.35)], [0.55, 0.029, mix(color, '#fff2cf', 0.2)], [0.78, 0.024, color], [0.93, 0.016, mix(color, '#a98a5a', 0.3)], [1, -0.03, mix(color, '#8f7348', 0.55)], [0.985, -0.3, '#9c7f52']];
  for (let r = 1; r < rows.length; r++) for (let k = 0; k < n; k++) {
    const [a, c] = [(k / n) * TAU, ((k + 1) / n) * TAU];
    const quad = [at(a, rows[r][0], rows[r][1]), at(c, rows[r][0], rows[r][1]), at(c, rows[r - 1][0], rows[r - 1][1]), at(a, rows[r - 1][0], rows[r - 1][1])];
    b.use(rows[r][2], { vary: 0.018, snow: 0.8 }).face(r === 1 ? quad.slice(0, 3) : quad);
  }
  for (let k = 0; k < 5; k++) {
    const [a, f] = [k * 1.31 + 0.5, 0.62 + (k % 3) * 0.1];
    b.use(mix(color, '#c79f62', 0.35), { vary: 0.02, snow: 0.9 }).tube([-0.2, -0.1, 0, 0.1, 0.2].map((q) => at(a + q, f + Math.sin(q * 16 + k) * 0.02, 0.0235)), [0.002, 0.009, 0.01, 0.009, 0.002], 4);
  }
  for (let k = 0; k < tufts; k++) oyat(b, at(((k + b.random() * 0.7) / tufts) * TAU, 0.88, 0.01));
  for (let k = 0; k < bits; k++) {
    const p = at(((k + 0.3 + b.random() * 0.5) / bits) * TAU, 0.86 + b.random() * 0.07, 0.022);
    if (k % 3 === 0) scallop(b, p[0], p[1], p[2], 0.032 + b.random() * 0.012, b.random() * TAU, SHELL[k % 4]);
    else pebble(b, p[0], p[1], p[2], 0.016 + b.random() * 0.016);
  }
}
/** Une touffe d'oyat, l'herbe des dunes. */
function oyat(b: Builder, p: Vec3, s = 1): void {
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + b.random();
    b.use(k % 2 ? '#8f9c55' : '#c5bd76', { vary: 0.09, sway: 0.06, snow: 0.7 }).blade([p[0] + Math.cos(a) * 0.012, p[1], p[2] + Math.sin(a) * 0.012], [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45], (0.1 + b.random() * 0.06) * s, 0.02 * s, [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.97, 0.06, 0.015);
  }
}
/** Un galet roulé par les vagues. */
const pebble = (b: Builder, x: number, y: number, z: number, r: number, color: string = PEBBLE[Math.floor(b.random() * 6)], detail = 0): void =>
  void b.use(color, { vary: 0.05, snow: 0.7 }).move(x, y, z, () => b.turn(b.random() * 6, () => b.ball(r * 1.12, r * 0.74, r * 0.92, { detail, under: 0.75 })));
/** Une coquille Saint-Jacques, la charnière vers -z, bombée vers le haut. */
function scallop(b: Builder, x: number, y: number, z: number, s: number, yaw = 0, color: string = SHELL[0], tilt = 0, ribs = 6): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.pitch(tilt, () => {
    const p = (k: number, f: number, h: number): Vec3 => { const a = lerp(-1.25, 1.25, k / ribs); return [Math.sin(a) * s * f, h * s, (Math.cos(a) * 1.15 * f - 0.55) * s]; };
    for (let k = 0; k < ribs; k++) {
      b.use(k % 2 ? color : mix(color, '#ffffff', 0.35), { vary: 0.03, snow: 0.5 });
      b.face([p(k, 0.1, 0.12), p(k, 0.62, 0.4), p(k + 1, 0.62, 0.4), p(k + 1, 0.1, 0.12)]).face([p(k, 0.62, 0.4), p(k, 1, 0), p(k + 1, 1, 0), p(k + 1, 0.62, 0.4)], 0.95);
    }
    b.use(mix(color, '#b9705a', 0.4), { vary: 0, snow: 0.5 }).face([[-0.36 * s, 0.03 * s, -0.55 * s], [-0.2 * s, 0.17 * s, -0.4 * s], [0.2 * s, 0.17 * s, -0.4 * s], [0.36 * s, 0.03 * s, -0.55 * s]]);
  })));
}
/** Un tas de coquillages. */
function shells(b: Builder, x: number, z: number, wide: number, high: number, n: number, y = 0): void {
  b.use('#e3b79c', { vary: 0.03, snow: 0.6 }).move(x, y - 0.02, z, () => b.lathe([[wide, 0], [wide * 0.62, high * 0.55], [0, high * 0.92]], 9, { smooth: false, rough: 0.08 }));
  for (let k = 0; k < n; k++) {
    const f = Math.sqrt((k + 0.4) / n);
    const a = k * 2.4;
    scallop(b, x + Math.sin(a) * f * wide * 0.96, y + high * (1 - f ** 1.25) * 0.94 + 0.012, z + Math.cos(a) * f * wide * 0.96, 0.036 + b.random() * 0.014, a + (b.random() - 0.5) * 1.4, SHELL[Math.floor(b.random() * 4)], 0.25 + f * 0.4, 4);
  }
}
const starfish = (b: Builder, x: number, y: number, z: number, r: number, color = '#e8743c'): void =>
  void b.use(color, { vary: 0.04, snow: 0.5 }).move(x, y, z, () => { for (let k = 0; k < 5; k++) { const a = (q: number): Vec3 => [Math.sin(((k + q) / 5) * TAU) * r * (q ? 0.42 : 1), 0, Math.cos(((k + q) / 5) * TAU) * r * (q ? 0.42 : 1)]; b.face([[0, r * 0.3, 0], a(-0.5), a(0)]).face([[0, r * 0.3, 0], a(0), a(0.5)], 0.93); } });
/** Un poisson couché, la tête vers +z. */
function fish(b: Builder, x: number, y: number, z: number, yaw: number, s = 1, color = '#a9c6d3'): void {
  b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use(color, { vary: 0.06, snow: 0.2 }).ball(0.022, 0.015, 0.06, { detail: 0, under: 1.15 });
    for (const q of [1, -1]) b.face([[0, 0.002 * q, -0.045], [0.022 * q, 0.002 * q, -0.085], [-0.022 * q, 0.002 * q, -0.085]]);
  })));
}
/** Un tonnelet d'écorce cerclé de corde. */
function keg(b: Builder, x: number, y: number, z: number, s = 1): void {
  b.move(x, y, z, () => b.size(s, s, s, () => {
    b.use('#8b6a4b', { vary: 0.05, snow: 0.3 }).lathe([[0.066, 0], [0.078, 0.06], [0.078, 0.11], [0.068, 0.17], [0.058, 0.17], [0.058, 0.158]], 9, { smooth: false, rough: 0.02 });
    b.use('#c9ab80', { vary: 0.03, snow: 0.5 }).move(0, 0.16, 0, () => b.lathe([[0.06, 0], [0, 0.003]], 9));
    for (const y0 of [0.03, 0.12]) b.use('#d9b87c', { vary: 0.03 }).move(0, y0, 0, () => b.lathe([[0.074, 0], [0.086, 0.011], [0.074, 0.022]], 9));
  }));
}
/** Un harpon : hampe sombre, ligature, tête d'os barbelée. */
function harpoon(b: Builder, foot: Vec3, head: Vec3, s = 1): void {
  b.use('#7d6145', { vary: 0.06, snow: 0.3 });
  limb(b, [foot, head], [0.011 * s, 0.013 * s], 5, cross(sub(head, foot), Math.abs(unit(sub(head, foot))[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  upright(b, head, along(foot, head, 2), () => {
    b.use(HEMP, { snow: 0.2 }).move(0, -0.045 * s, 0, () => b.lathe([[0.012 * s, 0], [0.02 * s, 0.012 * s], [0.02 * s, 0.045 * s], [0.012 * s, 0.055 * s]], 6));
    b.use(BONE, { vary: 0.03, snow: 0.3 }).slab([[-0.012, 0], [0.012, 0], [0.014, 0.04], [0.04, 0.022], [0.02, 0.085], [0.036, 0.075], [0, 0.17], [-0.036, 0.075], [-0.02, 0.085], [-0.04, 0.022], [-0.014, 0.04]].map(([x, y]) => [x * s, y * s] as const), 0.016 * s);
  });
}
/** Un bouclier de peau tendue sur un cercle d'os, une coquille en son milieu. Face à +z. */
const buckler = (b: Builder, r: number, plain = false): void => b.pitch(Math.PI / 2, () => {
  b.use(plain ? HIDE[0] : WHITE, { tint: plain ? 0 : 1, vary: 0.02, snow: 0.2 }).lathe([[r * 0.9, 0.013], [r * 0.45, 0.03], [0, 0.035]], 8);
  b.use(BONE, { vary: 0.03, snow: 0.3 }).lathe([[0, -0.01], [r, -0.005], [r, 0.012], [r * 0.87, 0.021]], 8);
  scallop(b, 0, 0.031, 0, r * 0.4, 0, SHELL[1], 0, 4);
});
/** Une mouette posée, face à +z. */
function gull(b: Builder, p: Vec3, yaw: number, s = 1): void {
  b.move(p[0], p[1], p[2], () => b.turn(yaw, () => b.size(s, s, s, () => {
    b.use('#e8a23a', { snow: 0 });
    for (const q of [-1, 1]) b.tube([[q * 0.014, 0, 0.004], [q * 0.014, 0.034, 0]], 0.005, 3);
    b.use('#ffffff', { vary: 0.01, snow: 0 }).move(0, 0.058, -0.004, () => b.pitch(-0.18, () => b.ball(0.034, 0.031, 0.062, { detail: 1 })));
    b.move(0, 0.1, 0.046, () => b.ball(0.025, 0.025, 0.027, { detail: 0 }));
    b.use('#33383e', { snow: 0 }).move(0, 0.066, -0.05, () => b.pitch(-1.75, () => b.slab([[-0.02, 0], [0.02, 0], [0.013, 0.062], [-0.013, 0.062]], 0.01)));
    b.use('#f2ac32', { snow: 0 }).move(0, 0.097, 0.068, () => b.pitch(Math.PI / 2, () => b.lathe([[0.009, 0], [0, 0.032]], 5)));
    for (const q of [-1, 1]) {
      b.use('#a9b6c2', { vary: 0.02, snow: 0 }).move(q * 0.03, 0.064, -0.018, () => b.pitch(-0.12, () => b.ball(0.011, 0.024, 0.058, { detail: 0 })));
      b.use('#33383e', { snow: 0 }).move(q * 0.02, 0.105, 0.057, () => b.ball(0.005, 0.006, 0.005, { detail: 0 }));
    }
  })));
}
/** Un fanion taillé dans une voile, au bout d'une perche de bois flotté. */
function streamer(b: Builder, from: Vec3, h: number, r = 0.013, long = 0.3): void {
  const head: Vec3 = [from[0], from[1] + h, from[2]];
  drift(b, from, head, r, { tone: 0.35, bend: 0.3, tip: 'point', around: 5 });
  cloth(b, (u, v) => [head[0] + u * long, head[1] - 0.03 - (1 - v) * 0.17 * (1 - u * 0.75) - u * 0.045, head[2] + Math.sin(u * 7) * 0.03 * u], 5, 1, () => team(b, 0.05));
}
const rag = (b: Builder, a: Vec3, c: Vec3, h: number): void => cloth(b, pan(add(a, [0, -h, 0]), add(c, [0, -h, 0]), c, a), 3, 1, () => team(b, 0.04));
/** Des piquets d'os et une corde : le tracé du chantier. */
function stakes(b: Builder, plan: Plan, n: number, gap = 0.08): void {
  const tops = seq(n).map((k): Vec3 => { const [x, z] = plan(gap + k * (1 - gap * 2)); const h = 0.15 + b.random() * 0.04; drift(b, [x, -0.2, z], [x + (b.random() - 0.5) * 0.02, h, z], 0.015, { around: 5 }); return [x, h - 0.03, z]; });
  for (let k = 0; k < n; k++) rope(b, slack(tops[k], tops[k + 1], 0.025, 2));
  for (const k of [0, n]) rag(b, add(tops[k], [0, 0.03, 0]), add(tops[k], [0.1, 0.02, 0.01]), 0.1);
}
/** Des branches flottées en tas, bout à bout avec la marée. */
function wrack(b: Builder, x: number, z: number, yaw: number, n: number, l = 0.34, r = 0.024): void {
  b.move(x, 0.02, z, () => b.turn(yaw, () => {
    for (let k = 0; k < n; k++) {
      const row = k < Math.ceil(n * 0.6) ? 0 : 1;
      const q = (row ? k - Math.ceil(n * 0.6) + 0.5 : k) - Math.ceil(n * 0.6) / 2 + 0.5;
      const [y, a] = [r * (0.9 + row * 1.7), (b.random() - 0.5) * 0.18];
      drift(b, [q * r * 2.2 - a * l * 0.5, y, -l / 2 + (b.random() - 0.5) * 0.05], [q * r * 2.2 + a * l * 0.5, y, l / 2 + (b.random() - 0.5) * 0.05], r * (0.8 + b.random() * 0.35), { both: true });
    }
  }));
}
/** L'échafaudage des charpentiers de marine. */
function staging(b: Builder, x: number, z: number, yaw: number, w: number, h: number): void {
  b.move(x, 0, z, () => b.turn(yaw, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) drift(b, [(sx * w) / 2, -0.2, sz * 0.08], [(sx * w) / 2, h + (sz > 0 ? 0.15 : 0.08), sz * 0.07], 0.015, { around: 5 });
    for (const sz of [-1, 1]) drift(b, [-w / 2 - 0.05, h - 0.02, sz * 0.085], [w / 2 + 0.05, h - 0.015, sz * 0.085], 0.012, { around: 5, both: true, bend: 0.4 });
    for (let k = 0; k < 3; k++) b.use(mix(DRIFT.low, DRIFT.high, 0.3 + k * 0.3), { vary: 0.04 }).move((b.random() - 0.5) * 0.04, h, -0.06 + k * 0.06, () => b.box(w + 0.1, 0.017, 0.054, { bevel: 0 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) knot(b, (sx * w) / 2, h - 0.02, sz * 0.08, 0.02);
  }));
}

/** Le plancher d'une barque à flot. */
function floor(b: Builder, h: Hull, s: number, from = 0.12, to = 0.88, n = 7): void {
  for (let k = 0; k < n; k++) {
    const [f0, f1] = [lerp(from, to, k / n), lerp(from, to, (k + 0.95) / n)];
    const quad = [h(f0, -s), h(f1, -s), h(f1, s), h(f0, s)];
    const up = cross(sub(quad[1], quad[0]), sub(quad[2], quad[0]))[1] > 0;
    b.use(mix('#8f7f6a', DRIFT.high, b.random() * 0.5), { vary: 0.03, snow: 0.6 }).face(up ? quad : quad.reverse());
  }
}
/** Une vasque d'argile coquillière pleine de braises, des flammes que le vent couche. */
function brazier(b: Builder, x: number, y: number, z: number, r: number): void {
  b.move(x, y, z, () => {
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU; pebble(b, Math.sin(a) * r * 0.75, 0.015, Math.cos(a) * r * 0.75, r * 0.32); }
    b.use('#b98468', { vary: 0.03, snow: 0.2 }).lathe([[r * 0.45, 0], [r * 0.6, r * 0.4], [r * 1.08, r * 1.05], [r * 1.12, r * 1.22], [r * 0.9, r * 1.2], [r * 0.8, r * 0.95]], 11);
    b.use('#ff6a1c', { glow: 2, snow: 0, vary: 0 }).move(0, r * 1.02, 0, () => b.lathe([[r * 0.86, 0], [0, r * 0.12]], 10));
    for (let k = 0; k < 7; k++) b.use(k % 3 === 0 ? '#3a2420' : k % 3 === 1 ? '#ffb347' : '#ff7a1f', { glow: k % 3 === 0 ? 0 : 2, snow: 0 }).move(Math.sin(k * 2.4) * r * 0.55, r * 1.12, Math.cos(k * 2.4) * r * 0.55, () => b.ball(r * 0.24, r * 0.2, r * 0.24, { detail: 0 }));
    for (const [a, q, l, c] of [[0, 0, 2.3, '#ffd257'], [0.6, 0.42, 1.7, '#ff9a2e'], [2.7, 0.42, 1.9, '#ff8322'], [4.6, 0.42, 1.5, '#ffb238']] as const) b.use(c, { glow: 2, snow: 0, vary: 0.02, sway: 0.02 }).move(Math.sin(a) * r * q, r * 1.05, Math.cos(a) * r * q, () => b.lathe([[r * 0.26, 0], [r * 0.38, r * l * 0.28], [r * 0.2, r * l * 0.65], [0, r * l]], 6, { smooth: false, rough: 0.1 }));
  });
}

// ------------------------------------------------------------- dépôt

const store = (stage: Stage): MeshData => {
  const b = new Builder(6021);
  shore(b, (a) => 0.585 + 0.02 * Math.sin(a * 2 + 0.8), { tufts: stage === 2 ? 6 : 4 });
  // Une barque retournée, couchée sur le dos du vent : basse derrière, haute devant.
  const h = hull({ long: 1.14, beam: 0.8, deep: 0.37, sheer: 0.12, at: [0, 0.48, -0.05], lean: 0.5 });
  const props: ReadonlyArray<readonly [number, number, number]> = [[0.16, 1, 0.03], [0.5, 1, 0.026], [0.86, 1, 0.032], [0.2, -1, 0.026], [0.8, -1, 0.026], [0.06, 0.6, 0.028], [0.94, 0.6, 0.028]];
  if (stage === 0) {
    for (const [f, s] of props) { const p = h(f, s); for (let k = 0; k < 3; k++) pebble(b, p[0] + Math.sin(k * 2.1) * 0.045, 0.03, p[2] + Math.cos(k * 2.1) * 0.045, 0.04); }
    stakes(b, (u) => { const [x, z] = ring(0, -0.06, 0.56, 0.42)(u); return [Math.max(-0.47, Math.min(0.47, x * 1.12)), z]; }, 8, 0.14);
    // La quille et l'étrave attendent sur leurs tins.
    for (const x of [-0.3, 0, 0.3]) drift(b, [x, 0.045, -0.2], [x + 0.02, 0.045, 0.02], 0.028, { both: true });
    limb(b.use(mix(DRIFT.low, DRIFT.high, 0.4), { vary: 0.02 }), [[-0.44, 0.17, -0.09], [-0.36, 0.1, -0.09], [0.32, 0.1, -0.09], [0.42, 0.16, -0.09], [0.47, 0.27, -0.09]], 0.026, 6, [0, 0, 1]);
    wrack(b, -0.24, 0.32, 0.9, 8);
    netbag(b, 0.3, 0.1, 0.33, 0.1, PEBBLE);
    return b.build();
  }
  for (const [f, s, r] of props) {
    const p = h(f, s);
    drift(b, [p[0] * 1.02, -0.25, p[2] + s * 0.015], add(p, [0, 0.01, 0]), r, { tone: 0.15 + b.random() * 0.4, bend: 0.8, tip: 'none', stub: stage === 2 && f === 0.86 ? 0.07 : 0 });
    lash(b, p[0], p[1] - 0.02, p[2], r, 0.045);
  }
  if (stage === 1) {
    keel(b, h, 0.026);
    frames(b, h, 9, 0.014);
    for (const s of [-0.55, 0.55]) b.use(mix(DRIFT.low, DRIFT.high, 0.6), { vary: 0.04 }).tube(seq(12).map((f) => off(h, f, s, 0.004)), 0.011, 4);
    strakes(b, h, { sides: [-1], first: 2, wale: false, from: 0.42, to: 1, cols: 8 });
    staging(b, 0.08, 0.3, 0.04, 0.4, 0.34);
    wrack(b, -0.36, 0.3, 1.2, 5, 0.26);
    coil(b, 0.42, 0.03, 0.26, 0.055);
    rag(b, add(h(0.5, 0), [0, 0.13, 0]), add(h(0.5, 0), [0.17, 0.12, 0.02]), 0.1);
    drift(b, h(0.5, 0), add(h(0.5, 0), [0, 0.15, 0]), 0.012);
    return b.build();
  }
  strakes(b, h, { n: 6, cols: 12 });
  keel(b, h, 0.034, { stem: 0.045 });
  frames(b, h, 5, 0.013);
  // Le fond fermé de planches d'épaves.
  for (let k = 0; k < 9; k++) { const p = h(0.16 + k * 0.085, -1); b.use(mix(DRIFT.low, DRIFT.high, 0.1 + b.random() * 0.5), { vary: 0.04, snow: 0.2 }).move(p[0], -0.2, p[2] + 0.02, () => b.roll((b.random() - 0.5) * 0.08, () => b.box(0.102, p[1] + 0.2 + b.random() * 0.03, 0.024, { bevel: 0 }))); }
  for (let k = 0; k < 6; k++) b.use(mix('#8f7f6a', DRIFT.high, b.random() * 0.5), { vary: 0.03, snow: 0.4 }).move((b.random() - 0.5) * 0.03, 0.022, -0.25 + k * 0.078, () => b.box(0.88 - Math.abs(k - 2) * 0.03, 0.026, 0.07, { bevel: 0 }));
  // La voile du joueur sanglée en travers, des cordes lestées de pierres contre le vent.
  throwover(b, h, 0.6, 0.79, -0.62, 1.14, 3, 0.032, 0.55);
  for (const f of [0.2, 0.36, 0.59, 0.8]) {
    rope(b, seq(12).map((q) => off(h, f, lerp(-1, 1, q), f > 0.5 ? 0.036 : 0.022)), 0.008);
    for (const s of [-1, 1]) { const p = off(h, f, s, 0.024); const low = p[1] - (s > 0 ? 0.1 : 0.12); rope(b, [p, [p[0], low, p[2]]], 0.006); pebble(b, p[0], low - 0.02, p[2], 0.032, PEBBLE[(f * 100) % 3 | 0]); }
  }
  gull(b, off(h, 0.44, 0, 0.058), 0.5, 0.85);
  starfish(b, ...off(h, 0.28, 0.42, 0.022), 0.05);
  // À gauche le bois flotté sous son filet.
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - r; k++) {
    const [x, y] = [-0.39 + (k + r * 0.5) * 0.083, 0.09 + r * 0.07];
    drift(b, [x, y, -0.17 + b.random() * 0.03], [x + (b.random() - 0.5) * 0.02, y, 0.24 + b.random() * 0.06], 0.04, { around: 7, both: true, bend: 0.35, tone: b.random() * 0.75 });
  }
  net(b, (u, v) => { const q = (v - 0.5) * 2; return [-0.265 + q * 0.215, 0.05 + 0.31 * (1 - Math.abs(q) ** 1.7), -0.1 + u * 0.27]; }, 4, 8);
  // Puis les tonnelets d'écorce, les jarres, les paniers de coquilles et de poisson, les galets.
  for (const [x, z, s, y] of [[0.06, -0.13, 1.1, 0.048], [0.23, -0.15, 1.15, 0.048], [0.39, -0.12, 1, 0.048], [0.14, -0.13, 0.9, 0.24]] as const) keg(b, x, y, z, s);
  for (const [x, z, s, c] of [[0.03, 0.08, 1.05, CLAY], [0.18, 0.05, 1.2, '#b5602f'], [0.34, 0.08, 1, '#d08a52']] as const) jar(b, x, z, s, c, 0.048);
  basket(b, 0.02, 0.29, 1.15, SHELL[0], 0.02);
  basket(b, 0.2, 0.36, 1.05, '#8a6f50', 0.02, 0);
  for (let k = 0; k < 6; k++) fish(b, 0.2 + Math.sin(k * 2.4) * 0.03, 0.108 + k * 0.006, 0.36 + Math.cos(k * 2.4) * 0.03, k * 2.1, 0.95, k % 3 === 2 ? '#e39a78' : '#a9c6d3');
  netbag(b, 0.38, 0.1, 0.28, 0.095, PEBBLE);
  shells(b, -0.1, 0.42, 0.1, 0.075, 9, 0.02);
  coil(b, -0.32, 0.03, 0.37, 0.06);
  return b.build();
};

// ----------------------------------------------------------- feu de mer

const tower = (stage: Stage): MeshData => {
  const b = new Builder(6081);
  shore(b, (a) => 0.405 + 0.014 * Math.sin(a * 3), { tufts: stage === 2 ? 5 : 3, bits: 6 });
  const deck = 1.2;
  /** Une jambe : elle s'évase en bas comme une racine. */
  const leg = (sx: number, sz: number, y: number): Vec3 => { const k = lerp(0.245, 0.115, Math.min(1, y / deck) ** 0.7); return [sx * k, y, sz * k * 1.1]; };
  for (let k = 0; k < 15; k++) { const a = (k / 15) * TAU; pebble(b, Math.sin(a) * 0.31, 0.03, Math.cos(a) * 0.31, 0.045 + b.random() * 0.012); }
  if (stage === 0) {
    b.use(mix(SAND, '#a98a5a', 0.3)).move(0, 0, 0, () => b.lathe([[0.28, 0], [0.25, 0.06], [0, 0.075]], 12, { rough: 0.03 }));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const p = leg(sx, sz, 0); drift(b, [p[0], -0.1, p[2]], [p[0] * 0.94, 0.22 + b.random() * 0.14, p[2] * 0.94], 0.034); for (let k = 0; k < 3; k++) pebble(b, p[0] + Math.sin(k * 2.1) * 0.05, 0.08, p[2] + Math.cos(k * 2.1) * 0.05, 0.034); }
    stakes(b, ring(0, 0, 0.385), 8, 0.04);
    wrack(b, 0, 0, 0.5, 5, 0.3);
    return b.build();
  }
  b.use(mix(SAND, '#a98a5a', 0.2), { vary: 0.02 }).move(0, 0, 0, () => b.lathe([[0.3, 0], [0.26, 0.07], [0, 0.09]], 12, { rough: 0.03 }));
  const high = stage === 2 ? deck + 0.05 : 0.92;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const top = high + (stage === 1 ? b.random() * 0.12 : 0);
    const pts = seq(4).map((f) => add(leg(sx, sz, f * top), [Math.sin(f * 7 + sx) * 0.012, 0, Math.cos(f * 6 + sz) * 0.012]));
    const tone = mix(DRIFT.low, DRIFT.high, b.random() * 0.6);
    b.use(tone, { vary: 0.03, snow: 0.5 });
    limb(b, pts, [0.046, 0.036, 0.032, 0.03, 0.028], 7, cross(sub(pts[4], pts[0]), [sx, 0, sz]));
    b.tube([pts[1], add(pts[1], [sx * 0.05, 0.05, sz * 0.02])], [0.02, 0.009], 5);
  }
  // Des côtes de baleine en arcs-boutants, des ceintures liées.
  const levels = stage === 2 ? [0.34, 0.68, 1.0] : [0.34, 0.7];
  for (const y of levels) for (let q = 0; q < 4; q++) {
    const c: ReadonlyArray<readonly [number, number]> = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    const [a, e] = [c[q], c[(q + 1) % 4]];
    drift(b, add(leg(a[0], a[1], y), sub(leg(a[0], a[1], y), leg(e[0], e[1], y)), 0.25), add(leg(e[0], e[1], y), sub(leg(e[0], e[1], y), leg(a[0], a[1], y)), 0.25), 0.015, { around: 5, both: true, bend: 0.5 });
    const p = leg(a[0], a[1], y);
    lash(b, p[0], p[1], p[2], 0.036, 0.05);
  }
  if (stage === 1) {
    for (const s of [-1, 1]) rib(b, [s * 0.33, -0.05, 0], [s * 0.15, 0.8, 0], [s, 0, 0], 0.07, 0.026);
    staging(b, 0, 0, 0.1, 0.4, 0.6);
    ropeLadder(b, [0.06, 0.03, 0.38], [0.05, 0.7, 0.2], 0.05);
    wrack(b, -0.25, 0.22, 0.4, 4, 0.22, 0.02);
    streamer(b, leg(1, -1, 0.93), 0.24, 0.011, 0.2);
    return b.build();
  }
  for (const s of [-1, 1]) { rib(b, [s * 0.34, -0.05, -0.02], [s * 0.17, 1.18, 0], [s, 0, 0], 0.075, 0.031); rib(b, [0.03 * s, -0.05, -0.345], [0.03 * s, 1.16, -0.19], [0, 0, -1], 0.05, 0.024); }
  for (const [y0, y1, s] of [[0.36, 0.66, 1], [0.7, 0.98, -1]] as const) for (const sz of [-1, 1]) drift(b, leg(-s, sz, y0), leg(s, sz, y1), 0.012, { around: 5, tip: 'none' });
  // Au sommet, une barque échouée en plein ciel : c'est la plate-forme.
  const h = hull({ long: 0.78, beam: 0.54, deep: 0.21, sheer: 0.1, at: [0, deck + 0.2, 0], yaw: -Math.PI / 2, afloat: true });
  const gun = h(0.5, 1)[0] > 0 ? 1 : -1;
  for (const z of [-0.14, 0.13]) drift(b, [-0.27, deck, z], [0.27, deck, z], 0.022, { both: true, bend: 0.3 });
  strakes(b, h, { n: 4, cols: 10, light: 0.12 });
  keel(b, h, 0.022, { stem: 0.05 });
  frames(b, h, 5, 0.011);
  floor(b, h, 0.62);
  // Le brasero, sur son lit de galets, à la proue.
  brazier(b, 0, deck + 0.1, 0.17, 0.115);
  // Le mât, la voile, le nid-de-pie et ses haubans.
  const mast = deck + 0.92;
  drift(b, [0, deck + 0.05, -0.08], [0.01, deck + 1.32, -0.08], 0.024, { tone: 0.2, bend: 0.25, tip: 'point' });
  drift(b, [-0.25, mast - 0.05, -0.05], [0.25, mast - 0.03, -0.05], 0.015, { tone: 0.3, bend: 0.4, both: true, around: 5 });
  sail(b, (u, v) => [(u - 0.5) * (0.4 + v * 0.04), deck + 0.44 + v * 0.42, -0.035 + Math.sin(v * Math.PI) * 0.075 + Math.sin(u * Math.PI) * 0.03 * (1 - v)], 5, 4);
  for (const s of [-1, 1]) rope(b, slack([s * 0.2, deck + 0.44, -0.035], h(0.42, s * gun), 0.01, 2), 0.006);
  b.move(0.008, mast + 0.02, -0.08, () => {
    b.use('#8b6a4b', { vary: 0.04, snow: 0.4 }).lathe([[0.03, -0.03], [0.088, 0], [0.112, 0.13], [0.096, 0.13], [0.078, 0.03], [0, 0.025]], 11, { smooth: false });
    for (const [y, r] of [[0.02, 0.092], [0.108, 0.108]]) b.use('#d9b87c', { vary: 0.03 }).move(0, y, 0, () => b.lathe([[r - 0.008, 0], [r + 0.01, 0.005], [r + 0.01, 0.02], [r - 0.008, 0.025]], 11));
  });
  for (const s of [-1, 1]) {
    const [p, q] = [h(0.24, s * gun), h(0.4, s * gun)];
    const top: Vec3 = [s * 0.022, mast - 0.02, -0.085];
    for (const e of [p, q]) rope(b, [e, top], 0.0065);
    for (const f of [0.16, 0.32, 0.48, 0.64]) rope(b, [along(p, top, f), along(q, top, f)], 0.005);
  }
  rope(b, slack(add(h(1, 0), [0, 0.04, 0.02]), [0.008, mast - 0.02, -0.06], 0.03), 0.0065);
  streamer(b, [0.01, deck + 1.26, -0.08], 0.3, 0.011, 0.29);
  ropeLadder(b, [0.29, 0.03, 0.27], add(h(0.7, gun), [0.012, 0.02, 0.012]), 0.052);
  gull(b, add(h(0, 0), [0, 0.03, 0.03]), 2.4, 0.95);
  // Au pied, du bois à brûler et une corne d'alarme.
  wrack(b, -0.23, 0.23, 0.6, 5, 0.2, 0.021);
  return b.build();
};

// ----------------------------------------------------------- atelier

/** L'abri en forme de vague : le dos au vent, la crête qui avance. `v` monte du pied (0) à la crête (1). */
const wave = (x: number, v: number): Vec3 => {
  const q = 1 - v;
  return [x, 3 * v * q * q * 0.5 + 3 * v * v * q * 0.94 + v ** 3 * 0.8, q ** 3 * -0.41 + 3 * v * q * q * -0.5 + 3 * v * v * q * -0.31 + v ** 3 * 0.1];
};
const workshop = (stage: Stage): MeshData => {
  const b = new Builder(6041);
  shore(b, (a) => 0.69 + 0.02 * Math.sin(a * 3 + 0.4), { tufts: stage === 2 ? 7 : 4 });
  const arcs = [-0.42, -0.22, -0.02, 0.18, 0.38];
  if (stage === 0) {
    for (const x of arcs) { const p = wave(x, 0); for (let k = 0; k < 3; k++) pebble(b, x + Math.sin(k * 2.1) * 0.045, 0.03, p[2] + Math.cos(k * 2.1) * 0.045, 0.042); }
    for (const [k, x] of arcs.slice(1, 4).entries()) rib(b, [x - 0.1, 0.05, 0.16 + k * 0.04], [x + 0.42, 0.05, 0.1 + k * 0.07], [0, 0, 1], 0.16, 0.026);
    stakes(b, (u) => { const [x, z] = ring(-0.04, -0.14, 0.58, 0.44)(u); return [Math.max(-0.56, Math.min(0.5, x * 1.15)), z]; }, 9, 0.1);
    wrack(b, -0.36, 0.42, 0.9, 7);
    shells(b, 0.42, 0.36, 0.11, 0.08, 8, 0.02);
    vertebra(b, -0.02, 0.03, -0.2, 0.1, 0.1, 0.4);
    return b.build();
  }
  const cage = (): void => {
    for (const x of arcs) {
      // Sous la voile, à gauche, les côtes s'arrêtent à la crête ; à droite elles la dépassent.
      const reach = stage === 2 && x < 0 ? 0.99 : 1.13;
      b.use(BONE, { vary: 0.03, snow: 0.5 });
      limb(b, [-0.06, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, lerp(0.85, reach, 0.55), reach].map((v) => { const p = wave(x, v); return v < 0 ? [x, -0.2, p[2]] : p; }), [0.034, 0.037, 0.037, 0.036, 0.034, 0.031, 0.027, 0.02, 0.009], 7, [1, 0, 0]);
      const p = wave(x, 0);
      for (const s of [-1, 1]) pebble(b, x + s * 0.05, 0.035, p[2] - 0.02, 0.038);
    }
  };
  const shell: Spot = (u, v) => add(wave(lerp(0.43, -0.46, u), v), [0, 0.034, -0.012]);
  if (stage === 1) {
    cage();
    for (const v of [0.3, 0.62, 0.95]) drift(b, wave(-0.48, v), wave(0.45, v), 0.015, { both: true, around: 5 });
    cover(b, shell, { ...PLANKS, rows: 3, from: 0, to: 0.42, u0: 0.3 });
    staging(b, 0.1, 0.24, 0.04, 0.42, 0.42);
    wrack(b, -0.4, 0.34, 1.1, 5, 0.28);
    coil(b, 0.42, 0.03, 0.34, 0.06);
    vertebra(b, -0.1, 0.03, 0.46, 0.09, 0.09, 0.4);
    rag(b, wave(0.38, 1), add(wave(0.38, 1), [0.03, -0.01, 0.16]), 0.1);
    return b.build();
  }
  cage();
  for (const v of [0.62, 0.97]) drift(b, wave(-0.51, v), wave(0.47, v), 0.016, { both: true, around: 5, bend: 0.4 });
  cover(b, shell, { ...PLANKS, rows: 7 });
  // Les côtes repassent par-dessus le bordé : c'est elles que l'on voit de dehors.
  for (const x of arcs) limb(b.use(BONE, { vary: 0.03, snow: 0.7 }), [0.02, 0.18, 0.34, 0.5, 0.66, 0.82, ...(x < -0.1 ? [0.9, 0.96] : [0.97, 1.1])].map((v) => add(wave(x + 0.07, v), [0, 0.042 + 0.033 * v, -0.064 + 0.045 * v])), [0.03, 0.031, 0.031, 0.029, 0.026, 0.022, 0.017, 0.007], 6, [1, 0, 0]);
  // La voile en auvent, de la crête jusqu'à deux perches.
  for (const x of [-0.46, -0.04]) drift(b, [x, -0.2, 0.36], [x, 0.56, 0.35], 0.017, { tone: 0.2 });
  sail(b, (u, v) => { const x = lerp(-0.495, -0.01, u); if (v > 0.6) return add(wave(x, 1 - (v - 0.6) * 1.1), [0, 0.095, -0.01 - (v - 0.6) * 0.16]); const f = v / 0.6; return add(along([x, 0.53, 0.38], add(wave(x, 1), [0, 0.095, -0.01]), f), [0, -0.02 * Math.sin(f * Math.PI), 0]); }, 5, 8);
  // L'enseigne : une hache de géant, la lame taillée dans une omoplate.
  b.move(0.17, 0.8, -0.1, () => b.turn(0.2, () => b.roll(-0.4, () => {
    drift(b, [0, -0.1, 0], [0, 0.46, 0], 0.024, { tone: 0.15, bend: 0.4 });
    b.use('#efd9ae', { vary: 0.02, snow: 0.4 }).move(0.02, 0.37, 0, () => b.slab([[-0.1, -0.035], [0.05, -0.05], [0.19, -0.13], [0.235, 0], [0.19, 0.13], [0.05, 0.05], [-0.1, 0.035]], 0.05));
    b.use(HEMP, { vary: 0.05 }).move(0, 0.37, 0, () => b.box(0.075, 0.12, 0.075, { bevel: 0.016, middle: true }));
  })));
  // Les harpons alignés contre la crête.
  drift(b, [0.1, 0.46, 0.23], [0.5, 0.46, 0.23], 0.013, { both: true, around: 5, bend: 0.4 });
  for (const x of [0.13, 0.47]) drift(b, [x, -0.15, 0.22], [x, 0.49, 0.22], 0.015, { around: 5 });
  for (let k = 0; k < 4; k++) harpoon(b, [0.18 + k * 0.08, 0.02, 0.33], [0.175 + k * 0.083, 0.72 + (k % 2) * 0.06, 0.2], 0.95);
  // L'établi : une vertèbre de baleine, une tête de harpon à demi taillée, des lames de coquille.
  vertebra(b, 0.08, 0.02, 0.45, 0.12, 0.19, 0.25);
  b.move(0.04, 0.215, 0.45, () => b.turn(1.1, () => b.pitch(Math.PI / 2, () => harpoon(b, [0, -0.2, 0], [0, 0.06, 0], 0.9))));
  scallop(b, 0.12, 0.215, 0.4, 0.034, 0.7, SHELL[2]);
  vertebra(b, 0.28, 0.02, 0.54, 0.06, 0.085, 1.2);
  for (let k = 0; k < 9; k++) b.use(k % 2 ? BONE : '#e2d2b2', { vary: 0.05 }).move(0.08 + Math.sin(k * 2.4) * (0.17 + b.random() * 0.06), 0.036, 0.44 + Math.cos(k * 2.4) * (0.14 + b.random() * 0.04), () => b.turn(k, () => b.box(0.036, 0.008, 0.012, { bevel: 0, taper: 0.4 })));
  // La corde qui sèche, en écheveaux.
  b.move(-0.32, 0, 0.51, () => b.turn(-0.4, () => {
    for (const s of [-1, 1]) drift(b, [s * 0.16, -0.2, 0], [s * 0.15, 0.36, 0], 0.017, { stub: 0.04 });
    drift(b, [-0.2, 0.335, 0], [0.2, 0.33, 0], 0.013, { both: true, around: 5, bend: 0.3 });
    for (let k = 0; k < 4; k++) for (const q of [0, 1]) limb(b.use(q ? HEMP : '#cfa869', { vary: 0.08, snow: 0.3, sway: 0.01 }), seq(6).map((f): Vec3 => [-0.105 + k * 0.07 + q * 0.016 + Math.sin(f * TAU) * 0.018, 0.345 - Math.sin(f * Math.PI) * (0.2 + q * 0.03 - (k % 2) * 0.04), 0.016 * Math.cos(f * Math.PI)]), 0.0095, 4, [0, 0, 1]);
  }));
  shells(b, 0.46, 0.375, 0.12, 0.085, 13, 0.02);
  keg(b, -0.42, 0.03, 0.14, 1.05);
  basket(b, -0.28, 0.2, 1.05, SHELL[1], 0.025);
  coil(b, -0.13, 0.03, 0.26, 0.065);
  // Dehors, la réserve d'os.
  for (let k = 0; k < 4; k++) rib(b, [0.5 + k * 0.016, 0.05 + (k % 2) * 0.03, -0.26 + k * 0.03], [0.55 - k * 0.01, 0.05 + (k % 2) * 0.03, 0.14 + k * 0.02], [1, 0, 0], 0.03 + k * 0.006, 0.02);
  vertebra(b, 0.55, 0.02, 0.2, 0.05, 0.06, 0.5);
  return b.build();
};

// ----------------------------------------------------------- fonderie

const KILN: ReadonlyArray<readonly [number, number]> = [[0.33, -0.3], [0.335, 0.04], [0.325, 0.16], [0.296, 0.3], [0.246, 0.42], [0.19, 0.52], [0.16, 0.6], [0.15, 0.7]];
const waist = (y: number): number => { const k = Math.max(1, KILN.findIndex((p) => p[1] >= y)); const [a, c] = [KILN[k - 1], KILN[k]]; return lerp(a[0], c[0], (y - a[1]) / (c[1] - a[1])); };
/** Les galets du four, sertis dans l'argile, rang sur rang. */
const cobbles = (b: Builder, rows: readonly number[]): void => {
  for (const [r, y] of rows.entries()) {
    const n = Math.round((waist(y) * TAU) / 0.093);
    for (let k = 0; k < n; k++) {
      const a = ((k + (r % 2) / 2) / n) * TAU;
      if (Math.min(a, TAU - a) * waist(y) < 0.2 && y < 0.3) continue;
      b.use(PEBBLE[Math.floor(b.random() * 6)], { vary: 0.05, snow: 0.4 }).turn(a, () => b.move(0, y + (b.random() - 0.5) * 0.012, waist(y) + 0.002, () => b.pitch(-0.15 - y * 0.8, () => b.ball(0.047, 0.04, 0.026, { detail: 0, under: 0.8 }))));
    }
  }
};
/** Un soufflet taillé dans une peau de phoque, la tuyère vers +z. */
const sealskin = (b: Builder, pump: number, reach: number): void => {
  for (const z of [-0.09, 0.07]) drift(b, [-0.1, 0.045, z], [0.1, 0.045, z], 0.02, { both: true, bend: 0.3 });
  const y = 0.06 + 0.075 * pump;
  b.use(SEAL, { vary: 0.02, snow: 0.2 }).move(0, y, -0.02, () => b.ball(0.088, 0.078 * pump, 0.155, { detail: 1, under: 1.16, shape: (v) => (v[2] > 0 ? 1 - v[2] * 0.18 : 1 + v[2] * 0.12) }));
  for (const [a, q] of [[-0.5, -0.4], [0.3, -0.55], [0.55, 0.05], [-0.35, 0.25], [0.1, 0.45], [-0.75, -0.1]] as const) { const w = Math.sqrt(1 - q * q); b.use('#5f5f5d', { vary: 0.04, snow: 0.2 }).move(Math.sin(a) * w * 0.082, y + Math.cos(a) * w * 0.073 * pump, -0.02 + q * 0.145, () => b.ball(0.017, 0.007, 0.022, { detail: 0 })); }
  for (const s of [-1, 1]) {
    b.use('#74736f', { vary: 0.03, snow: 0.2 }).move(s * 0.012, y - 0.01, -0.155, () => b.turn(s * 0.45, () => b.pitch(-Math.PI / 2, () => b.slab([[-0.014, 0], [0.014, 0], [0.036, 0.075], [0.012, 0.09], [-0.022, 0.08]], 0.014))));
    b.move(s * 0.08, y - 0.03, 0.05, () => b.turn(s * 1.2, () => b.pitch(Math.PI / 2 + 0.3, () => b.slab([[-0.02, 0], [0.02, 0], [0.024, 0.05], [0, 0.066], [-0.016, 0.05]], 0.012))));
  }
  b.use('#74736f', { snow: 0.2 }).tube([[0, y, 0.1], [0, 0.09, 0.17]], [0.045, 0.026], 8);
  b.use(HEMP).tube([[0, 0.096, 0.148], [0, 0.09, 0.168]], [0.034, 0.033], 8);
  b.use('#b5653c', { vary: 0.03 }).tube([[0, 0.09, 0.165], [0, 0.07, reach]], [0.027, 0.019], 7);
  b.use('#8d7860', { vary: 0.03 }).move(0, y + 0.076 * pump, -0.02, () => b.pitch(0.06, () => b.box(0.07, 0.016, 0.17, { bevel: 0.005, middle: true })));
};
const smelter = (stage: Stage): MeshData => {
  const b = new Builder(6051);
  const [cx, cz] = [0.07, -0.1];
  const KAOLIN = '#d9a686';
  shore(b, (a) => 0.655 + 0.02 * Math.sin(a * 3 + 2), { tufts: stage === 2 ? 6 : 4, color: mix(SAND, '#b79468', 0.18) });
  if (stage === 0) {
    b.move(cx, 0, cz, () => { b.use(KAOLIN, { vary: 0.02 }).lathe([[0.31, -0.2], [0.3, 0.05], [0, 0.06]], 16, { rough: 0.02 }); cobbles(b, [0.055]); });
    stakes(b, ring(cx, cz, 0.46), 8);
    wrack(b, -0.28, 0.4, 0.5, 7);
    netbag(b, 0.42, 0.11, 0.2, 0.105, PEBBLE);
    jar(b, 0.2, 0.47, 1, CLAY, 0.02);
    shells(b, 0.05, 0.52, 0.075, 0.05, 6, 0.02);
    for (const a of [0.2, 1.4]) rib(b, [cx - 0.2, 0.1, cz + a * 0.08], [cx + 0.2, 0.09, cz + 0.05 - a * 0.06], [0, 0, 1], 0.08, 0.018);
    return b.build();
  }
  if (stage === 1) {
    b.move(cx, 0, cz, () => {
      b.use(KAOLIN, { vary: 0.02 }).lathe([[0.33, -0.2], [0.335, 0.04], [0.325, 0.16], [0.3, 0.27], [0.27, 0.28], [0.26, 0.1], [0, 0.07]], 16, { rough: 0.02 });
      cobbles(b, [0.055, 0.135, 0.215]);
      // La cage du dôme : des côtes de baleine que l'on couvrira d'argile.
      for (let k = 0; k < 9; k++) b.turn(((k + 0.5) / 9) * TAU, () => limb(b.use(BONE, { vary: 0.03, snow: 0.4 }), [[0, 0.1, 0.296], [0, 0.3, 0.282], [0, 0.45, 0.21], [0, 0.6, 0.12], [0, 0.72, 0.105]], [0.017, 0.018, 0.017, 0.014, 0.008], 5, [1, 0, 0]));
      for (const [y, r] of [[0.33, 0.27], [0.47, 0.202], [0.6, 0.126]]) b.use(HEMP, { vary: 0.04 }).move(0, y, 0, () => b.lathe([[r, 0], [r + 0.018, 0.004], [r + 0.018, 0.016], [r, 0.02]], 14));
    });
    staging(b, -0.37, -0.02, 1.75, 0.34, 0.38);
    netbag(b, 0.42, 0.1, 0.3, 0.095, ORE);
    wrack(b, -0.28, -0.44, 1.2, 3, 0.26);
    for (let k = 0; k < 8; k++) pebble(b, -0.26 + Math.sin(k * 2.4) * 0.07, 0.05 + (k < 3 ? 0.05 : 0), 0.42 + Math.cos(k * 2.4) * 0.07, 0.045);
    rag(b, [-0.36, 0.5, -0.2], [-0.46, 0.49, -0.23], 0.1);
    return b.build();
  }
  // Le paravent : une voile gonflée entre des côtes de baleine, contre le vent du large.
  const screen: Spot = (u, v) => { const a = lerp(0.23, 0.5, u) * TAU; const r = 0.585 - v * v * 0.09 + 0.02 * Math.sin(u * 4 * Math.PI) ** 2; return [Math.sin(a) * r, 0.07 + v * 0.55 - 0.03 * Math.sin(u * 4 * Math.PI) ** 2 * v, Math.cos(a) * r]; };
  for (let k = 0; k < 5; k++) { const a = lerp(0.23, 0.5, k / 4) * TAU; const at = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r]; limb(b.use(BONE, { vary: 0.03, snow: 0.5 }), [at(0.585, -0.2), at(0.612, 0.1), at(0.612, 0.35), at(0.568, 0.57), at(0.49, 0.7)], [0.03, 0.032, 0.029, 0.022, 0.007], 6, [Math.cos(a), 0, -Math.sin(a)]); }
  sail(b, screen, 8, 5, (i) => (i % 2 ? cream(b, 0.004) : team(b, 0.004)));
  b.move(cx, 0, cz, () => {
    b.use(KAOLIN, { vary: 0.01, snow: 0.3 }).lathe(KILN, 20, { rough: 0.015 });
    cobbles(b, [0.05, 0.135, 0.22, 0.305, 0.385]);
    // Le col noirci, la bande peinte et ses coquilles serties.
    b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }).lathe([[waist(0.43) + 0.002, 0.43], [waist(0.44) + 0.012, 0.44], [waist(0.535) + 0.012, 0.535], [waist(0.545) + 0.002, 0.545]], 20);
    for (let k = 0; k < 10; k++) b.turn(((k + 0.5) / 10) * TAU, () => b.move(0, 0.487, waist(0.487) + 0.01, () => b.pitch(Math.PI / 2 - 0.55, () => scallop(b, 0, 0, 0, 0.04, Math.PI, k % 2 ? SHELL[1] : SHELL[3], 0, 4))));
    b.use('#8a5d4a', { snow: 0.2 }).lathe([[0.166, 0.6], [0.176, 0.615], [0.176, 0.64], [0.158, 0.655]], 18, { rough: 0.02 });
    b.use('#40302b', { snow: 0 }).lathe([[0.153, 0.69], [0.152, 0.75], [0.165, 0.79], [0.156, 0.815], [0.108, 0.805], [0.1, 0.7]], 15, { rough: 0.04 });
    for (let k = 0; k < 7; k++) b.use('#6b4a3e', { vary: 0.06, snow: 0 }).turn(k * 0.9 + 0.3, () => b.face([[-0.026, 0.71, 0.1545], [-0.006, 0.6 - b.random() * 0.03, 0.172], [0.006, 0.6 - b.random() * 0.03, 0.172], [0.026, 0.71, 0.1545]]));
    b.use('#ff7a24', { glow: 2, snow: 0, vary: 0 }).move(0, 0.735, 0, () => b.lathe([[0.108, 0], [0, 0.014]], 12));
    for (let k = 0; k < 5; k++) b.use(k % 2 ? '#2b2422' : '#ffb347', { glow: k % 2 ? 0 : 2, snow: 0 }).move(Math.cos(k * 1.26) * 0.055, 0.752, Math.sin(k * 1.26) * 0.055, () => b.ball(0.028, 0.022, 0.028, { detail: 0 }));
    // La gueule, sous un arc de gros galets.
    b.move(0, 0, 0.312, () => {
      b.use('#2b1712', { snow: 0, vary: 0 }).move(0, 0, -0.012, () => b.slab([[-0.13, 0], [0.13, 0], [0.13, 0.14], [0.075, 0.235], [-0.075, 0.235], [-0.13, 0.14]], 0.075));
      b.use('#ff5a14', { glow: 2, snow: 0, vary: 0 }).move(0, 0.012, 0.03, () => b.slab([[-0.11, 0], [0.11, 0], [0.1, 0.115], [0.035, 0.195], [-0.05, 0.175], [-0.104, 0.095]], 0.012));
      for (let k = 0; k < 13; k++) b.use(k % 4 === 2 ? '#3a2420' : k % 3 ? '#ff7a1f' : '#ffc04a', { glow: k % 4 === 2 ? 0 : 2, snow: 0 }).move(-0.09 + (k % 7) * 0.03, 0.03 + (k > 6 ? 0.032 : 0), 0.055 + (k > 6 ? -0.012 : 0.022), () => b.ball(0.024, 0.02, 0.024, { detail: 0 }));
      for (let k = 0; k < 9; k++) { const a = (k / 8) * Math.PI; pebble(b, Math.cos(a) * 0.158, 0.075 + Math.sin(a) * 0.17, 0.025, 0.046, PEBBLE[[0, 3, 2, 1, 5, 0, 3, 4, 2][k]], 1); }
      b.use('#6b4a3a', { snow: 0 }).move(0, 0.022, 0.135, () => b.box(0.075, 0.022, 0.17, { bevel: 0.006 }));
      b.use('#ff9a2e', { glow: 2, snow: 0, vary: 0 }).move(0, 0.045, 0.135, () => b.box(0.03, 0.006, 0.165, { bevel: 0 }));
      b.use('#8f877b', { vary: 0.05 }).move(0, 0.01, 0.265, () => b.box(0.17, 0.055, 0.11, { bevel: 0.014 }));
      b.use('#ffb648', { glow: 2, snow: 0, vary: 0 }).move(0, 0.063, 0.265, () => b.box(0.11, 0.007, 0.055, { bevel: 0 }));
    });
  });
  // Deux soufflets de phoque, l'un plein, l'autre vidé.
  for (const [k, x, z] of [[0, -0.43, 0.13], [1, -0.43, -0.15]] as const) b.move(x, 0.01, z, () => b.turn(Math.atan2(cx - x, cz + 0.05 - z), () => sealskin(b, k ? 1.25 : 0.7, 0.24)));
  // Le bois flotté empilé derrière, le minerai pendu dans son filet.
  b.move(-0.22, 0, -0.43, () => { for (let r = 0; r < 4; r++) for (let k = 0; k < 4 - (r >> 1); k++) { const z = -0.1 + k * 0.066 + (r % 2) * 0.03; const y = 0.05 + r * 0.056; drift(b, [-0.17 + b.random() * 0.04, y, z], [0.15 + b.random() * 0.05, y, z], 0.031, { both: true, bend: 0.5 }); } });
  b.move(0.42, 0, 0.29, () => {
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.1; drift(b, [Math.sin(a) * 0.15, -0.1, Math.cos(a) * 0.15], [Math.sin(a) * -0.025, 0.56, Math.cos(a) * -0.025], 0.017, { bend: 0.6, tone: 0.2 + k * 0.2 }); }
    lash(b, 0, 0.5, 0, 0.03, 0.05);
    rope(b, [[0, 0.49, 0], [0, 0.34, 0]], 0.008);
    netbag(b, 0, 0.235, 0, 0.105, ORE);
    for (let k = 0; k < 6; k++) pebble(b, Math.sin(k * 2.4) * 0.1, 0.035, Math.cos(k * 2.4) * 0.09, 0.028, ORE[k % 4]);
  });
  for (let k = 0; k < 5; k++) b.use('#d9824a', { vary: 0.07, snow: 0.2 }).move(-0.24 + (k % 3) * 0.062 + (k > 2 ? 0.03 : 0), k > 2 ? 0.058 : 0.028, 0.45 + (k % 3) * 0.02, () => b.turn(-0.3, () => b.box(0.05, 0.03, 0.11, { bevel: 0.008, taper: 0.75 })));
  jar(b, -0.38, 0.39, 0.85, CLAY, 0.02);
  return b.build();
};

// ------------------------------------------------- camp des harponneurs

/** L'arche : les deux moitiés d'une mâchoire de baleine, dressées et liées au sommet. */
function jaw(b: Builder, w: number, h: number, r: number): void {
  for (const s of [-1, 1]) {
    const pts: Vec3[] = [[s * w * 0.86, -0.25, 0], [s * w, h * 0.14, 0.01], [s * w * 1.06, h * 0.36, 0.015], [s * w * 0.98, h * 0.58, 0.01], [s * w * 0.76, h * 0.78, 0], [s * w * 0.42, h * 0.93, 0], [s * w * 0.02, h, s * 0.012]];
    b.use(BONE, { vary: 0.02, snow: 0.5 });
    limb(b, pts, [1.05, 1.15, 1.06, 0.95, 0.82, 0.66, 0.42].map((k) => k * r), 8, [0, 0, 1]);
    for (let k = 0; k < 3; k++) pebble(b, s * w * 0.92 + Math.sin(k * 2.1 + s) * r * 1.5, 0.035, Math.cos(k * 2.1 + s) * r * 1.5, 0.042);
    for (const y of [0.16, 0.42]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(s * w * (y < 0.2 ? 1.01 : 1.05), h * y, 0.012, () => b.lathe([[r * 1.02, 0], [r * 1.22, 0.008], [r * 1.2, 0.045], [r * 0.98, 0.053]], 8));
  }
  b.use(HEMP, { vary: 0.03, snow: 0.3 }).move(0, h * 0.985, 0, () => b.roll(Math.PI / 2, () => b.move(0, -0.035, 0, () => b.lathe([[r * 0.5, 0], [r * 0.86, 0.01], [r * 0.86, 0.06], [r * 0.5, 0.07]], 8))));
}
/** Une rame : hampe et pale. */
function oar(b: Builder, foot: Vec3, head: Vec3, r = 0.015): void {
  drift(b, foot, head, r, { tone: 0.25, bend: 0.2, tip: 'none', around: 5 });
  upright(b, head, along(foot, head, 2), () => b.use(mix(DRIFT.low, DRIFT.high, 0.55), { vary: 0.03, snow: 0.4 }).slab([[-0.014, -0.03], [0.014, -0.03], [0.04, 0.04], [0.036, 0.15], [0, 0.175], [-0.036, 0.15], [-0.04, 0.04]], 0.014));
}
/** Une peau de phoque lacée dans un cadre de bois flotté, face à +z. */
function pelt(b: Builder, w: number, h: number, color: string): void {
  for (const s of [-1, 1]) drift(b, [s * w * 0.56, -0.2, 0], [s * w * 0.5, h + 0.07, 0], 0.016, { around: 5 });
  for (const y of [0.08, h]) drift(b, [-w * 0.7, y, 0.01], [w * 0.7, y, 0.01], 0.013, { around: 5, both: true, bend: 0.3 });
  const [m, q] = [(0.08 + h) / 2, (h - 0.08) / 2];
  b.move(0, m, 0.014, () => {
    b.use(color, { vary: 0.03, snow: 0.1 }).slab(([[-0.1, -0.86], [0, -0.72], [0.1, -0.86], [0.15, -0.6], [0.33, -0.2], [0.42, -0.28], [0.36, 0.22], [0.24, 0.62], [0.08, 0.86], [-0.08, 0.86], [-0.24, 0.62], [-0.36, 0.22], [-0.42, -0.28], [-0.33, -0.2], [-0.15, -0.6]] as const).map(([x, y]) => [x * w, y * q] as const), 0.012);
    b.use(mix(color, '#3f474d', 0.45), { vary: 0.04, snow: 0.1 });
    for (const [x, y, s] of [[-0.17, 0.42, 1], [0.05, 0.52, 0.7], [0.2, 0.2, 1.15], [-0.03, 0.14, 0.8], [-0.24, -0.02, 0.9], [0.13, -0.12, 0.75], [-0.08, -0.32, 1], [0.18, -0.42, 0.8]]) b.move(x * w, y * q, 0.007, () => b.size(s, s, 1, () => b.slab([[-0.014, 0], [0, -0.012], [0.016, 0.002], [0.002, 0.013]], 0.003)));
  });
  for (const [x, y] of [[-0.36, 0.22], [0.36, 0.22], [-0.42, -0.28], [0.42, -0.28], [0.08, 0.86], [-0.08, 0.86], [-0.1, -0.86], [0.1, -0.86]]) rope(b, [[x * w, m + y * q, 0.018], Math.abs(y) > 0.7 ? [x * w * 1.6, m + Math.sign(y) * q, 0.012] : [Math.sign(x) * w * 0.53, m + y * q * 1.1, 0.01]], 0.005);
}
/** Une petite barque de peau cousue sur des côtes, l'étrave vers +z. */
function skiff(b: Builder, long: number, beam: number, deep: number): Hull {
  const h = hull({ long, beam, deep, sheer: 0.05, at: [0, deep + 0.01, 0], yaw: -Math.PI / 2, afloat: true });
  for (let i = 0; i < 8; i++) for (let k = 0; k < 6; k++) {
    const quad = (lift: number): Vec3[] => ([[0, 1], [1, 1], [1, 0], [0, 0]] as const).map(([p, q]) => off(h, (i + p) / 8, (k + q) / 3 - 1, lift));
    if (k === 0 || k === 5) b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.3 });
    else b.use(HIDE[(i >> 1) % 2 ? 2 : 0], { vary: 0.03, snow: 0.3 });
    b.face(quad(0));
    b.use('#8a6446', { vary: 0.03, snow: 0.4 }).face(quad(-0.007).reverse());
  }
  for (const s of [-1, 1]) b.use(BONE, { vary: 0.03, snow: 0.5 }).tube(seq(8).map((f) => h(f, s)), 0.0105, 5);
  for (const f of [0.22, 0.5, 0.78]) limb(b.use(BONE, { vary: 0.03, snow: 0.3 }), seq(6).map((q) => add(h(f, q * 2 - 1), [0, 0.008, 0])), 0.008, 4, [0, 0, 1]);
  for (const f of [0.34, 0.64]) b.use(mix(DRIFT.low, DRIFT.high, 0.5)).move(0, h(f, 1)[1] - 0.012, h(f, 0)[2], () => b.box(Math.abs(h(f, 1)[0]) * 2, 0.012, 0.045, { bevel: 0 }));
  return h;
}
/** Un flotteur : une vessie gonflée, nouée. */
function float(b: Builder, x: number, y: number, z: number, r: number, color = '#d9763f'): void {
  b.use(color, { vary: 0.04, snow: 0.3 }).move(x, y + r * 0.9, z, () => b.ball(r, r * 0.92, r, { detail: 1 }));
  b.use(HEMP).move(x, y + r * 1.75, z, () => b.lathe([[r * 0.24, 0], [r * 0.34, r * 0.12], [0, r * 0.3]], 6));
}

const camp = (stage: Stage): MeshData => {
  const b = new Builder(6061);
  shore(b, (a) => 0.7 + 0.02 * Math.sin(a * 2 + 1.4), { tufts: stage === 2 ? 7 : 5 });
  const [ridge, low] = [0.68, 0.6];
  const tent = (draw: () => void): void => void b.move(-0.14, 0, -0.19, () => b.turn(0.16, draw));
  /** Un pan de la tente : `u` court le long du faîte, `v` monte du sol. */
  const side = (s: number): Spot => {
    const at = pan([s * 0.35, 0.02, s * 0.31], [s * 0.35, 0.02, s * -0.31], [0, s > 0 ? low : ridge, s * -0.31], [0, s > 0 ? ridge : low, s * 0.31]);
    return (u, v) => { const p = at(u, v); const sag = Math.sin(v * Math.PI) * 0.03 + Math.sin(u * Math.PI) * v * 0.035; return [p[0] - s * sag * 0.6, p[1] - sag, p[2]]; };
  };
  /** Quatre rames croisées portent la perche du faîte. */
  const spars = (): void => {
    for (const [z, top] of [[0.33, ridge], [-0.33, low]] as const) for (const s of [-1, 1]) oar(b, [s * 0.36, -0.1, z + s * 0.012], along([s * 0.36, 0, z + s * 0.012], [0, top, z + s * 0.012], 1.22));
    drift(b, [0, low + 0.005, -0.4], [0, ridge + 0.005, 0.41], 0.017, { both: true, bend: 0.3 });
    for (const [z, y] of [[0.33, ridge], [-0.33, low]]) lash(b, 0, y, z, 0.026, 0.06);
  };
  if (stage === 0) {
    tent(() => { for (const s of [-1, 1]) for (const z of [-0.33, 0.33]) for (let k = 0; k < 3; k++) pebble(b, s * 0.33 + Math.sin(k * 2.1) * 0.04, 0.03, z * 0.84 + Math.cos(k * 2.1) * 0.04, 0.038); });
    stakes(b, ring(-0.12, -0.16, 0.45, 0.42), 9);
    // Les deux mâchoires attendent sur le sable.
    for (const s of [0, 1]) limb(b.use(BONE, { vary: 0.02, snow: 0.5 }), [[0.22 + s * 0.1, 0.06, 0.5 - s * 0.06], [0.36 + s * 0.1, 0.055, 0.32 - s * 0.05], [0.41 + s * 0.08, 0.05, 0.08], [0.38 + s * 0.08, 0.05, -0.16], [0.28 + s * 0.08, 0.05, -0.34]], [0.046, 0.05, 0.044, 0.034, 0.016], 7, [0, 1, 0]);
    for (let k = 0; k < 3; k++) oar(b, [-0.2 + k * 0.05, 0.04, 0.24 - k * 0.02], [-0.24 + k * 0.095, 0.04, 0.5 + k * 0.02], 0.014);
    for (let k = 0; k < 4; k++) b.use([SEAL, HIDE[2], '#aaa59c', HIDE[0]][k], { vary: 0.03 }).move(-0.42, 0.025 + k * 0.03, 0.3, () => b.turn(k * 0.3, () => b.box(0.24, 0.032, 0.17, { bevel: 0.012 })));
    return b.build();
  }
  if (stage === 1) {
    tent(() => {
      spars();
      cloth(b, (u, v) => side(-1)(u * 0.5, 0.42 + v * 0.58), 3, 3, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
      for (const s of [-1, 1]) drift(b, side(s)(-0.05, 0.45), side(s)(1.05, 0.45), 0.012, { around: 5, both: true });
    });
    b.move(0, 0, 0.36, () => b.turn(0.1, () => jaw(b, 0.25, 1.0, 0.046)));
    ropeLadder(b, [0.32, 0.03, 0.44], [0.17, 0.76, 0.35], 0.045);
    for (let k = 0; k < 3; k++) b.use([SEAL, HIDE[2], '#aaa59c'][k], { vary: 0.03 }).move(-0.46, 0.025 + k * 0.03, 0.26, () => b.turn(k * 0.3, () => b.box(0.22, 0.032, 0.16, { bevel: 0.012 })));
    wrack(b, 0.42, -0.1, 0.3, 6);
    coil(b, 0.42, 0.03, 0.28, 0.06);
    return b.build();
  }
  tent(() => {
    spars();
    for (const s of [-1, 1]) sail(b, side(s), 5, 4, (i) => ((s > 0 ? i : 4 - i) % 2 ? cream(b, 0.003) : team(b, 0.003)));
    // Le fond fermé, l'ombre du dedans, une peau au sol.
    b.use(HIDE[1], { vary: 0.03, snow: 0.2 }).face([[0.33, 0.02, -0.29], [-0.33, 0.02, -0.29], [0, low - 0.03, -0.29]]).face([[-0.33, 0.02, -0.28], [0.33, 0.02, -0.28], [0, low - 0.03, -0.28]], 0.5);
    b.use(HIDE[2], { vary: 0.03, snow: 0.1 }).move(0.05, 0.034, 0.12, () => b.turn(0.2, () => b.box(0.3, 0.014, 0.32, { bevel: 0.006 })));
    for (const s of [-1, 1]) for (const z of [-0.26, 0.26]) pebble(b, s * 0.36, 0.045, z, 0.04);
    rope(b, [[0, low, -0.33], [0.05, 0.03, -0.46]], 0.007);
  });
  // L'arche, ses coquilles pendues, un fanion.
  b.move(0, 0, 0.36, () => b.turn(0.1, () => {
    jaw(b, 0.25, 1.0, 0.046);
    for (const [k, x] of [-0.12, -0.04, 0.04, 0.12].entries()) {
      const [y, l] = [0.985 - Math.abs(x) * 0.6, k % 2 ? 0.1 : 0.15];
      rope(b, [[x, y, 0.02], [x, y - l, 0.02]], 0.005);
      b.move(x, y - l - 0.02, 0.025, () => b.pitch(Math.PI / 2, () => scallop(b, 0, 0, 0, 0.036, 0, k % 2 ? SHELL[2] : SHELL[0], 0, 4)));
    }
    streamer(b, [0, 0.98, -0.01], 0.26, 0.011, 0.24);
  }));
  // Les harpons au râtelier, un bouclier.
  b.move(-0.46, 0, 0.29, () => b.turn(-0.6, () => {
    for (const s of [-1, 1]) drift(b, [s * 0.17, -0.2, 0], [s * 0.16, 0.36, 0], 0.018, { stub: 0.045 });
    drift(b, [-0.22, 0.33, 0], [0.22, 0.335, 0], 0.014, { around: 5, both: true, bend: 0.4 });
    for (let k = 0; k < 5; k++) harpoon(b, [-0.13 + k * 0.065, 0.02, 0.13], [-0.14 + k * 0.07, 0.5 + (k % 2) * 0.05, -0.05], 0.95);
    b.move(0.02, 0.19, 0.095, () => b.pitch(-0.3, () => buckler(b, 0.09)));
  }));
  // La barque de peau tirée au sec, sa rame, ses flotteurs.
  b.move(0.47, 0.012, 0.14, () => b.turn(0.12, () => {
    const h = skiff(b, 0.62, 0.23, 0.12);
    oar(b, [-0.02, 0.15, -0.22], [0.05, 0.16, 0.14], 0.011);
    float(b, -0.01, 0.06, -0.09, 0.042);
    coil(b, 0, 0.07, 0.03, 0.045, 2);
    rope(b, slack(h(1, 0), [-0.06, 0.02, 0.37], 0.02, 3), 0.007);
  }));
  b.move(0.345, 0, -0.36, () => b.turn(0.62, () => pelt(b, 0.33, 0.46, '#aaa59c')));
  firepit(b, 0.24, 0.54, 0.08);
  vertebra(b, 0.06, 0.02, 0.61, 0.05, 0.065, 0.4);
  float(b, -0.27, 0.03, 0.5, 0.04);
  float(b, -0.335, 0.03, 0.455, 0.033, '#c9a24a');
  return b.build();
};

// ---------------------------------------------------------- caserne

/** Un pieu de l'enceinte : gris, tors, taillé en pointe. */
function stake(b: Builder, x: number, z: number, h: number): void {
  const [p, q] = [(b.random() - 0.5) * 0.035, (b.random() - 0.5) * 0.03];
  const r = 0.032 + b.random() * 0.016;
  const tone = mix(DRIFT.low, DRIFT.high, b.random());
  b.use(tone, { vary: 0.03, snow: 0.6 });
  limb(b, [[x, -0.3, z], [x + p, h * 0.45, z + q], [x + p * 0.3, h, z + q * 0.2]], [r * 1.05, r, r * 0.9], 5, [1, 0, 0]);
  b.use(mix(tone, '#fffaf0', 0.45), { vary: 0.04, snow: 0.6 }).move(x + p * 0.3, h - 0.001, z + q * 0.2, () => b.lathe([[r * 0.92, 0], [0, r * 2.4]], 5));
}
/** L'étrave d'un navire dressée comme une figure de proue : un serpent de mer, face à +z. */
function prow(b: Builder, head = true): void {
  const h = hull({ long: 1.06, beam: 0.44, deep: 0.36, sheer: 0.16, at: [0, 0.36, 0], yaw: -Math.PI / 2, afloat: true });
  const wood = mix(DRIFT.low, TAR, 0.3);
  strakes(b, h, { n: 4, from: 0.72, to: 1, cols: 4, light: 0.1 });
  for (const f of [0.74]) limb(b.use(wood, { vary: 0.03, snow: 0.3 }), seq(8).map((q) => off(h, f, q * 2 - 1, -0.012)), 0.013, 5, [0, 0, 1]);
  const stem: Vec3[] = [...[0.72, 0.8, 0.88, 0.94, 0.98].map((f) => off(h, f, 0, 0.014)), [0, 0.6, 0.555], [0, 0.72, 0.555], [0, 0.84, 0.53], [0, 0.94, 0.535], [0, 1.0, 0.58], [0, 1.0, 0.64]];
  const n = head ? stem.length : 7;
  b.use(wood, { vary: 0.02, snow: 0.5 });
  limb(b, stem.slice(0, n), [0.03, 0.033, 0.036, 0.038, 0.038, 0.039, 0.038, 0.036, 0.036, 0.04, 0.036].slice(0, n), 7, [1, 0, 0]);
  if (!head) return;
  // Anneaux peints, crête d'os, gueule ouverte.
  for (const [y, z] of [[0.62, 0.556], [0.76, 0.546]]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).move(0, y, z, () => b.lathe([[0.036, 0], [0.049, 0.008], [0.048, 0.05], [0.035, 0.058]], 8));
  for (const [k, [y, z]] of ([[0.7, 0.518], [0.79, 0.503], [0.87, 0.492], [0.945, 0.497], [1.01, 0.535], [1.04, 0.585]] as const).entries()) b.use(BONE, { vary: 0.03, snow: 0.4 }).move(0, y, z, () => b.pitch(-1.75 + k * 0.32, () => b.lathe([[0.017, -0.012], [0, 0.065]], 5)));
  b.use(mix(DRIFT.low, TAR, 0.18), { vary: 0.02, snow: 0.4 }).move(0, 1.012, 0.655, () => b.pitch(0.16, () => b.ball(0.05, 0.038, 0.085, { detail: 1 })));
  b.move(0, 0.962, 0.66, () => b.pitch(0.5, () => b.ball(0.038, 0.02, 0.074, { detail: 0 })));
  b.use('#8e2f26', { snow: 0 }).move(0, 0.982, 0.672, () => b.pitch(0.32, () => b.ball(0.03, 0.013, 0.068, { detail: 0 })));
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) b.use(BONE, { snow: 0 }).move(s * 0.026, 0.985 - k * 0.004, 0.685 + k * 0.018, () => b.roll(Math.PI, () => b.lathe([[0.007, 0], [0, 0.024]], 4)));
    b.use(BONE, { snow: 0 }).move(s * 0.04, 1.03, 0.665, () => b.ball(0.016, 0.017, 0.016, { detail: 0 }));
    b.use('#22180f', { snow: 0 }).move(s * 0.049, 1.032, 0.673, () => b.ball(0.009, 0.01, 0.009, { detail: 0 }));
  }
}
/** Une porte entre deux côtes de baleine, l'ombre derrière, une voile écartée. Le mur est en z = 0. */
function portal(b: Builder, w: number, h: number): void {
  b.use('#2f241d', { snow: 0, vary: 0 }).move(0, 0, 0.012, () => b.slab([[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.6], [w * 0.28, h * 0.9], [0, h], [-w * 0.28, h * 0.9], [-w / 2, h * 0.6]], 0.03));
  for (const s of [-1, 1]) rib(b, [s * w * 0.56, -0.12, 0.04], [s * -0.03, h * 1.12, 0.045], [s, 0.25, 0], w * 0.26, 0.029, 7);
  lash(b, 0, h * 1.06, 0.045, 0.032, 0.05);
  cloth(b, (u, v) => [-w / 2 + u * w * (0.4 + v * 0.2), 0.05 + v * h * 0.72 + (1 - v) * u * 0.04, 0.045 + Math.sin(u * 6) * 0.012 + (1 - v) * 0.02], 3, 3, () => team(b));
  b.use(mix(DRIFT.low, DRIFT.high, 0.6), { vary: 0.04, snow: 0.6 }).move(0, -0.04, 0.085, () => b.box(w + 0.08, 0.075, 0.11, { bevel: 0.012 }));
}
/** Le mannequin d'exercice : une toile bourrée de varech. */
function puppet(b: Builder): void {
  drift(b, [0, -0.2, 0], [0, 0.46, 0], 0.022, { tip: 'none' });
  drift(b, [-0.2, 0.32, 0], [0.2, 0.34, 0], 0.016, { both: true });
  b.use('#efe0bd', { vary: 0.03, snow: 0.3 }).move(0, 0.11, 0, () => b.lathe([[0.055, 0], [0.092, 0.06], [0.095, 0.17], [0.06, 0.26], [0, 0.27]], 8, { rough: 0.05 }));
  b.use(HEMP).move(0, 0.3, 0, () => b.lathe([[0.085, 0], [0.097, 0.008], [0.085, 0.018]], 9));
  b.use(WHITE, { tint: 1, vary: 0 }).move(0, 0.215, 0, () => b.lathe([[0.094, 0], [0.101, 0.006], [0.099, 0.045], [0.092, 0.05]], 9));
  b.use('#f4e8cf', { vary: 0.02, snow: 0.3 }).move(0, 0.45, 0, () => b.ball(0.066, 0.07, 0.064));
  for (let k = 0; k < 7; k++) { const a = k * 0.9; b.use(k % 2 ? '#5f7a45' : '#7b8f4e', { vary: 0.1, sway: 0.02, snow: 0.3 }).blade([Math.sin(a) * 0.03, 0.51, Math.cos(a) * 0.03], [Math.sin(a), 0.3, Math.cos(a)], 0.1, 0.03, [Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4], 1, 0.02, 0.05); }
  for (const s of [-1, 1]) b.use('#3a2a22', { snow: 0 }).move(s * 0.024, 0.455, 0.06, () => b.ball(0.011, 0.013, 0.007, { detail: 0 }));
  b.move(-0.18, 0.32, 0.05, () => buckler(b, 0.08, true));
}
const barracks = (stage: Stage): MeshData => {
  const b = new Builder(6071);
  const yard: Plan = (u) => { const a = u * TAU; const r = 0.83 + 0.02 * Math.sin(a * 3 + 1); return [Math.sin(a) * r, Math.cos(a) * r]; };
  shore(b, (a) => 0.875 + 0.018 * Math.sin(a * 3 + 1), { tufts: stage === 2 ? 6 : 4, bits: stage === 2 ? 11 : 8 });
  // Le navire retourné, quille au ciel : la grande salle.
  const h = hull({ long: 1.42, beam: 0.72, deep: 0.5, sheer: 0.17, at: [0, 0.31, -0.37], yaw: 0.04 });
  const fence = (u0: number, u1: number, step = 0.02): void => {
    const n = Math.round((u1 - u0) / step);
    for (let k = 0; k <= n; k++) { const u = lerp(u0, u1, k / n); const [x, z] = yard(u); stake(b, x, z, (0.24 + 0.1 * Math.min(1, Math.min(u, 1 - u) / 0.25)) * (0.85 + b.random() * 0.32)); }
  };
  /** Le mur bas, en planches d'épaves dressées sous le plat-bord. */
  const wall = (s: number, n: number, gap = 0): void => {
    for (let k = 0; k < n; k++) {
      const f = lerp(0.09, 0.91, (k + 0.5) / n);
      if (Math.abs(f - 0.5) < gap) continue;
      const [p, q] = [h(f, s), h(f + 0.02, s)];
      b.use(mix(DRIFT.low, DRIFT.high, b.random() * 0.8), { vary: 0.03, snow: 0.2 }).move(p[0], -0.25, p[2] - s * 0.022, () => b.turn(Math.atan2(-(q[2] - p[2]), q[0] - p[0]), () => b.box((1.42 * 0.82) / n + 0.012, p[1] + 0.262, 0.03, { bevel: 0 })));
    }
  };
  if (stage === 0) {
    for (const s of [-1, 1]) for (let k = 0; k < 10; k++) { const p = h(0.09 + k * 0.091, s); pebble(b, p[0], 0.03, p[2], 0.055); }
    for (const x of [-0.4, -0.05, 0.3]) drift(b, [x, 0.05, -0.56], [x + 0.03, 0.05, -0.2], 0.032, { both: true });
    limb(b.use(mix(DRIFT.low, TAR, 0.35), { vary: 0.02 }), [[-0.62, 0.24, -0.36], [-0.5, 0.13, -0.36], [0.44, 0.12, -0.39], [0.6, 0.22, -0.4], [0.66, 0.36, -0.4]], 0.034, 6, [0, 0, 1]);
    stakes(b, (u) => yard(u).map((q) => q * 0.98) as unknown as [number, number], 13, 0.07);
    wrack(b, -0.36, 0.3, 0.3, 9, 0.42, 0.03);
    wrack(b, 0.42, 0.12, 1.1, 7, 0.4, 0.028);
    netbag(b, 0.3, 0.11, 0.5, 0.105, PEBBLE);
    for (const u of [0.7, 0.72, 0.74, 0.76]) { const [x, z] = yard(u); stake(b, x, z, 0.3); }
    return b.build();
  }
  if (stage === 1) {
    keel(b, h, 0.036);
    frames(b, h, 6, 0.02);
    for (const s of [-0.45, 0.45]) b.use(mix(DRIFT.low, DRIFT.high, 0.6), { vary: 0.04 }).tube(seq(12).map((f) => off(h, f, s, 0.004)), 0.013, 4);
    strakes(b, h, { sides: [-1], first: 2, wale: false, from: 0.36, to: 1, cols: 9 });
    for (const f of [0.1, 0.3, 0.7, 0.9]) for (const s of [-1, 1]) { const p = h(f, s); drift(b, [p[0], -0.25, p[2]], p, 0.03, { tip: 'none' }); }
    fence(0.68, 0.84);
    stakes(b, (u) => yard(0.12 + u * 0.24).map((q) => q * 0.96) as unknown as [number, number], 4, 0);
    staging(b, 0.24, 0.06, 0.05, 0.44, 0.38);
    b.move(-0.27, 0, 0.13, () => prow(b, false));
    wrack(b, 0.4, 0.42, 0.5, 4, 0.38, 0.028);
    streamer(b, h(0.5, 0), 0.32, 0.012, 0.25);
    return b.build();
  }
  strakes(b, h, { n: 6, cols: 12 });
  keel(b, h, 0.042, { stem: 0.06 });
  wall(1, 14, 0.09);
  wall(-1, 13);
  // Deux voiles sanglées en travers ; les boucliers de l'équipage le long du plat-bord.
  for (const f of [0.25, 0.65]) {
    throwover(b, h, f, f + 0.11, -0.8, 0.8, 1, 0.034);
    for (const e of [f - 0.008, f + 0.118]) rope(b, seq(9).map((q) => off(h, e, lerp(-0.95, 0.95, q), 0.034)), 0.009);
  }
  for (const [k, f] of [0.17, 0.27, 0.37, 0.63, 0.73, 0.83].entries()) for (const s of [-1, 1]) {
    if (s < 0 && k % 3 === 1) continue;
    const [p, q, e] = [off(h, f, s * 0.95, 0.05), h(f + 0.02, s), h(f - 0.02, s)];
    b.move(p[0], p[1] + 0.012, p[2], () => b.turn(Math.atan2(-(q[2] - e[2]), q[0] - e[0]) + (s < 0 ? Math.PI : 0), () => b.pitch(-0.3, () => buckler(b, 0.088, k % 2 === 1))));
  }
  const door = h(0.5, 1);
  b.move(door[0], 0, door[2] + 0.005, () => b.turn(0.04, () => portal(b, 0.23, 0.36)));
  streamer(b, off(h, 0.5, 0, 0.03), 0.34, 0.014, 0.32);
  // L'enceinte de pieux, ses cordes, ses boucliers.
  fence(0.062, 0.32);
  fence(0.68, 0.93);
  for (const [u0, u1] of [[0.065, 0.315], [0.685, 0.925]]) rope(b, seq(10).map((k): Vec3 => { const [x, z] = yard(lerp(u0, u1, k)); return [x * 0.945, 0.15 + Math.sin(k * 20) * 0.012, z * 0.945]; }), 0.013);
  for (const u of [0.12, 0.2, 0.8, 0.88]) { const [x, z] = yard(u); b.move(x * 1.05, 0.155, z * 1.05, () => b.turn(u * TAU, () => buckler(b, 0.085))); }
  // L'entrée : l'étrave du navire dressée d'un côté, un mât et sa voile de l'autre.
  b.move(-0.27, 0, 0.13, () => prow(b));
  drift(b, [0.29, -0.3, 0.75], [0.27, 0.86, 0.74], 0.03, { tone: 0.2, bend: 0.5, tip: 'point' });
  drift(b, [0.13, 0.74, 0.765], [0.43, 0.75, 0.755], 0.014, { both: true, around: 5, bend: 0.3 });
  sail(b, (u, v) => [0.165 + u * 0.23, 0.4 + v * 0.34, 0.775 + Math.sin(v * Math.PI) * 0.035], 3, 3);
  // La cour.
  b.move(-0.52, 0, 0.17, () => b.turn(0.5, () => puppet(b)));
  b.move(0.5, 0, 0.17, () => b.turn(-0.85, () => {
    for (const s of [-1, 1]) drift(b, [s * 0.17, -0.2, 0], [s * 0.165, 0.33, 0], 0.018);
    drift(b, [-0.22, 0.3, 0], [0.22, 0.3, 0], 0.014, { both: true, around: 5, bend: 0.3 });
    for (let k = 0; k < 4; k++) harpoon(b, [-0.12 + k * 0.08, 0.01, 0.12], [-0.13 + k * 0.087, 0.48 + (k % 2) * 0.05, -0.04], 0.95);
  }));
  firepit(b, 0.09, 0.34, 0.095);
  vertebra(b, 0.27, 0.02, 0.42, 0.055, 0.07, 0.3);
  vertebra(b, -0.1, 0.02, 0.44, 0.055, 0.07, 1.3);
  keg(b, 0.3, 0.025, 0.04, 1);
  return b.build();
};

// ------------------------------------------------------------ marché

/** Un ballot de peaux ficelé. */
const bale = (b: Builder, x: number, y: number, z: number, yaw: number, s = 1, color: string = HIDE[0]): void => void b.move(x, y, z, () => b.turn(yaw, () => b.size(s, s, s, () => {
  b.use(color, { vary: 0.04, snow: 0.6 }).box(0.17, 0.1, 0.12, { bevel: 0.026 });
  for (const q of [-0.045, 0.045]) b.use(HEMP, { vary: 0.04 }).move(q, -0.003, 0, () => b.box(0.012, 0.107, 0.127, { bevel: 0 }));
  b.move(0, -0.002, 0, () => b.box(0.176, 0.105, 0.012, { bevel: 0 }));
})));
/** La monnaie du rivage : des coquilles enfilées, pendues en boucle entre deux points. */
function necklace(b: Builder, a: Vec3, c: Vec3, sag: number, n = 5, r = 0.018): void {
  const pts = slack(a, c, sag, n + 1);
  rope(b, pts, 0.004, '#8a6a3c');
  for (let k = 1; k <= n; k++) b.use(k % 3 === 0 ? SHELL[2] : k % 3 === 1 ? '#fff6ea' : SHELL[0], { vary: 0.04, snow: 0.2 }).move(pts[k][0], pts[k][1] - r * 0.5, pts[k][2], () => b.ball(r, r * 0.86, r * 0.7, { detail: 0 }));
}
/** Un étal : une demi-coque pleine de marchandise sur ses tréteaux, sous une voile rayée. Face à +z. */
function booth(b: Builder, stage: Stage, goods: () => void): void {
  const h = hull({ long: 0.57, beam: 0.26, deep: 0.13, sheer: 0.045, at: [0, 0.3, 0.05], afloat: true });
  for (const x of [-0.16, 0.16]) for (const s of [-1, 1]) drift(b, [x + s * 0.01, -0.1, 0.05 + s * 0.11], [x - s * 0.01, 0.24, 0.05 - s * 0.055], 0.015, { around: 5 });
  keel(b, h, 0.016, { stem: 0.03 });
  if (stage === 2) {
    strakes(b, h, { n: 3, cols: 7, light: 0.1 });
    // Un lit de gros sel.
    for (let k = 0; k < 6; k++) { const at = (f: number, s: number): Vec3 => { const p = h(f, s); return [p[0], 0.262 + (k % 2) * 0.005, p[2]]; }; const [f0, f1] = [0.12 + k * 0.127, 0.247 + k * 0.127]; const quad = [at(f0, -0.62), at(f1, -0.62), at(f1, 0.62), at(f0, 0.62)]; b.use('#fbf7ef', { vary: 0.02, snow: 0.8 }).face(quad[0][2] > quad[3][2] ? quad : quad.reverse()); }
    goods();
  } else frames(b, h, 4, 0.01);
  for (const x of [-0.265, 0.265]) { drift(b, [x, -0.2, -0.13], [x * 0.98, 0.72, -0.14], 0.017, { bend: 0.6 }); drift(b, [x * 0.94, -0.2, 0.2], [x * 0.94, 0.54, 0.2], 0.014, { around: 5, bend: 0.6 }); }
  drift(b, [-0.3, 0.7, -0.14], [0.3, 0.7, -0.14], 0.013, { both: true, around: 5, bend: 0.3 });
  if (stage === 2) sail(b, (u, v) => [lerp(-0.29, 0.29, u), lerp(0.545, 0.725, v) - 0.035 * Math.sin(v * Math.PI) - 0.012 * Math.sin(u * Math.PI), lerp(0.22, -0.16, v)], 7, 3);
}
const market = (stage: Stage): MeshData => {
  const b = new Builder(6091);
  shore(b, (a) => 0.79 + 0.018 * Math.sin(a * 3 + 0.8), { tufts: stage === 2 ? 7 : 5, bits: 11 });
  // La place, foulée par les pas et les patins des traîneaux.
  b.use(mix(SAND, '#fff6dc', 0.45), { vary: 0.01, snow: 0.8 }).move(0, 0.031, 0.2, () => b.size(1, 1, 1.25, () => b.lathe([[0.33, 0], [0.3, 0.006], [0, 0.008]], 15, { rough: 0.05 })));
  const place = (s: number, draw: () => void): void => void b.move(s * 0.5, 0, -0.03, () => b.turn(-s * 1.12, draw));
  /** La grande voile de la criée, pendue au mât. */
  const big: Spot = (u, v) => {
    const [x, z] = [lerp(-0.37, 0.37, u) * (1 + 0.05 * v), lerp(-0.12, -0.66, v)];
    const peak = Math.max(0, 1 - Math.hypot(x / 0.44, (z + 0.38) / 0.36));
    return [x * (z < -0.5 ? 0.86 : 1), 0.66 - v * 0.28 + 0.36 * peak ** 0.8 - 0.03 * Math.sin(u * Math.PI) * (1 - peak), z];
  };
  const corners: readonly Vec3[] = [big(0, 0), big(1, 0), big(0, 1), big(1, 1)];
  const mast = (): void => {
    drift(b, [0, -0.3, -0.38], [0.01, 1.22, -0.38], 0.028, { tone: 0.2, bend: 0.5, tip: 'point' });
    for (const p of corners) drift(b, [p[0] * 1.03, -0.2, p[2] + 0.01], add(p, [0, 0.03, 0]), 0.018, { bend: 0.7 });
  };
  if (stage === 0) {
    for (const [x, z] of [[0, -0.38], ...corners.map((p) => [p[0], p[2]])]) for (let k = 0; k < 3; k++) pebble(b, x + Math.sin(k * 2.1) * 0.045, 0.035, z + Math.cos(k * 2.1) * 0.045, 0.04);
    stakes(b, ring(0, 0, 0.71), 12, 0.1);
    drift(b, [-0.5, 0.06, -0.12], [0.34, 0.06, -0.3], 0.03, { both: true, bend: 0.5 });
    wrack(b, -0.44, 0.28, 0.5, 8);
    for (let k = 0; k < 3; k++) b.use(k % 2 ? CREAM : '#efe0bd', { vary: 0.02 }).move(0.42, 0.025 + k * 0.032, 0.3, () => b.turn(0.5 + k * 0.2, () => b.box(0.26, 0.034, 0.18, { bevel: 0.012 })));
    shells(b, 0.52, 0.02, 0.12, 0.09, 10, 0.02);
    coil(b, 0.18, 0.035, 0.52, 0.06);
    return b.build();
  }
  if (stage === 1) {
    mast();
    for (const s of [-1, 1]) place(s, () => booth(b, 1, () => {}));
    cloth(b, (u, v) => big(u * 0.5, v * 0.6 + 0.4), 4, 4, (i) => (i % 2 ? cream(b, 0) : team(b, 0)));
    ropeLadder(b, [0.1, 0.03, -0.12], [0.03, 0.95, -0.36], 0.05);
    wrack(b, 0.4, 0.42, 0.6, 4, 0.28);
    shells(b, -0.42, 0.46, 0.1, 0.075, 7, 0.02);
    streamer(b, [0.01, 1.16, -0.38], 0.2, 0.011, 0.22);
    return b.build();
  }
  mast();
  sail(b, big, 8, 6, (i) => (i % 2 ? cream(b, 0.003) : team(b, 0.003)));
  for (const p of corners) rope(b, [add(p, [0, 0.01, 0]), [p[0] * 1.13, 0.02, p[2] < -0.4 ? p[2] * 1.02 : p[2] + 0.05]], 0.0065);
  streamer(b, [0.01, 1.14, -0.38], 0.4, 0.014, 0.4);
  // Sous la voile, la table de la criée : une planche d'épave sur deux vertèbres.
  for (const x of [-0.17, 0.17]) vertebra(b, x, 0.02, -0.27, 0.07, 0.2, x * 4);
  b.use(mix(DRIFT.low, DRIFT.high, 0.45), { vary: 0.03, snow: 0.3 }).move(0, 0.22, -0.27, () => b.box(0.56, 0.028, 0.19, { bevel: 0.008 }));
  for (let k = 0; k < 6; k++) fish(b, -0.21 + k * 0.058, 0.262, -0.27 + (k % 2) * 0.02, 0.25, 1.15, k % 3 === 1 ? '#e39a78' : '#a9c6d3');
  jar(b, 0.2, -0.28, 0.7, '#b5602f', 0.248);
  // Les colliers de coquilles, au bord de la voile.
  drift(b, [-0.39, 0.63, -0.11], [0.39, 0.63, -0.11], 0.013, { both: true, around: 5, bend: 0.2 });
  for (const x of [-0.31, -0.14, 0.05, 0.21]) necklace(b, [x, 0.62, -0.105], [x + 0.1, 0.62, -0.105], x < -0.3 || x > 0.2 ? 0.13 : 0.17);
  scales(b, 0, 0.02, 0);
  // À gauche le poisson sur son lit de sel ; à droite le sel en pains, les perles et les colliers.
  place(-1, () => {
    booth(b, 2, () => { for (let k = 0; k < 9; k++) fish(b, -0.19 + k * 0.047, 0.28, 0.05 + (k % 2) * 0.03 - 0.01, 0.35 + (k % 3) * 0.12, 1.05, ['#a9c6d3', '#e39a78', '#8fb3c4'][k % 3]); });
    basket(b, -0.12, 0.27, 0.85, '#8a6f50', 0.025, 0);
    for (let k = 0; k < 4; k++) fish(b, -0.12 + Math.sin(k * 2) * 0.02, 0.1 + k * 0.006, 0.27 + Math.cos(k * 2) * 0.02, k * 1.9, 0.85);
    keg(b, 0.16, 0.025, 0.28, 0.85);
  });
  place(1, () => {
    booth(b, 2, () => {
      for (const [x, s] of [[-0.19, 1], [-0.1, 0.8]] as const) b.use('#ffffff', { vary: 0.01, snow: 0.8 }).move(x, 0.262, 0.05, () => b.lathe([[0.055 * s, 0], [0.03 * s, 0.05 * s], [0, 0.085 * s]], 8, { smooth: false, rough: 0.04 }));
      scallop(b, 0.04, 0.268, 0.05, 0.07, 0, SHELL[0], -0.2, 5);
      for (let k = 0; k < 7; k++) b.use('#f7f1f6', { vary: 0.03, snow: 0.2 }).move(0.04 + Math.sin(k * 2.4) * 0.028, 0.3, 0.055 + Math.cos(k * 2.4) * 0.024, () => b.ball(0.013, 0.013, 0.013, { detail: 0 }));
      starfish(b, 0.14, 0.27, 0.04, 0.042);
      scallop(b, 0.2, 0.27, 0.07, 0.036, 0.8, SHELL[2]);
    });
    rope(b, slack([-0.27, 0.53, 0.2], [0.27, 0.53, 0.2], 0.01, 2), 0.006);
    necklace(b, [-0.2, 0.52, 0.2], [0.0, 0.52, 0.2], 0.12);
    necklace(b, [0.04, 0.52, 0.2], [0.2, 0.52, 0.2], 0.14, 4);
  });
  // Les grands tas de coquillages : ici l'on ramasse la monnaie.
  shells(b, -0.51, 0.43, 0.15, 0.15, 24, 0.02);
  shells(b, -0.32, 0.6, 0.085, 0.075, 9, 0.02);
  // La barque chargée, les ballots prêts à partir.
  b.move(0.425, 0.012, 0.365, () => b.turn(0.42, () => {
    skiff(b, 0.52, 0.25, 0.12);
    bale(b, 0, 0.075, -0.06, 1.57, 0.85);
    bale(b, 0, 0.075, 0.07, 1.5, 0.75, HIDE[2]);
    bale(b, 0, 0.158, 0.0, 1.7, 0.7, SEAL);
    oar(b, [0.07, 0.15, -0.2], [0.08, 0.17, 0.08], 0.011);
  }));
  bale(b, 0.21, 0.03, 0.64, 0.3, 0.95, HIDE[2]);
  bale(b, 0.22, 0.125, 0.64, 0.7, 0.75, HIDE[1]);
  return b.build();
};
/** La balance : un mât d'os, un fléau, deux grandes coquilles pour plateaux. */
function scales(b: Builder, x: number, y: number, z: number): void {
  const wood = mix(DRIFT.low, TAR, 0.35);
  b.move(x, y, z, () => {
    vertebra(b, 0, 0, 0, 0.07, 0.07, 0.3);
    limb(b.use(BONE, { vary: 0.02, snow: 0.4 }), [[0, 0.05, 0], [0.008, 0.28, 0], [0, 0.5, 0]], [0.024, 0.019, 0.015], 7, [0, 0, 1]);
    b.move(0, 0.485, 0, () => b.roll(0.16, () => {
      limb(b.use(wood, { vary: 0.02, snow: 0.4 }), [[-0.23, -0.012, 0], [0, 0.012, 0], [0.23, -0.012, 0]], [0.01, 0.016, 0.01], 6, [0, 0, 1]);
      b.use(WHITE, { tint: 1, vary: 0 }).ball(0.028, 0.028, 0.028, { detail: 1 });
    }));
    for (const s of [-1, 1]) {
      const top = 0.475 + s * 0.036;
      const low = top - 0.2;
      for (const q of [0, 1, 2]) rope(b, [[s * 0.225, top, 0], [s * 0.225 + Math.sin(q * 2.094) * 0.072, low + 0.02, Math.cos(q * 2.094) * 0.072]], 0.004);
      b.use(SHELL[s > 0 ? 3 : 0], { vary: 0.02, snow: 0.4 }).move(s * 0.225, low, 0, () => b.lathe([[0.012, -0.022], [0.056, -0.006], [0.084, 0.026], [0.076, 0.026], [0.04, 0.004], [0, 0]], 10, { smooth: false, rough: 0.05 }));
      for (let k = 0; k < (s > 0 ? 3 : 7); k++) b.use(s > 0 ? '#f0a53a' : '#fff6ea', { vary: 0.05, snow: 0.2 }).move(s * 0.225 + Math.sin(k * 2.4) * 0.03, low + 0.018 + (k > 4 ? 0.016 : 0), Math.cos(k * 2.4) * 0.03, () => b.ball(s > 0 ? 0.023 : 0.016, s > 0 ? 0.02 : 0.014, s > 0 ? 0.023 : 0.016, { detail: 0 }));
    }
  });
}

const STAGED = { store, workshop, smelter, camp, barracks, tower, market } as const;
export const COAST: Record<string, () => MeshData> = Object.fromEntries(Object.entries(STAGED).flatMap(([name, make]) => [[`make:${name}.coast0`, () => make(2)], [`site:${name}.coast0`, () => make(0)], [`site:${name}.coast1`, () => make(1)]]));
