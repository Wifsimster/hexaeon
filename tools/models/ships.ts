import { along, basket, BONE, CLAY, cream, CREAM, HIDE, jar, knot, pole, rock, ROPE, TAU, team, WHITE, type Spot } from './buildings.ts';
import { far, onFace } from './folk.ts';
import { STONE, WOOD, WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import { cross, lerp, sub, unit, type Vec3 } from './lib/engine/math.ts';
import { Builder, type MeshData } from './lib/engine/mesh.ts';
import { Rig } from './rig.ts';
import { bale, both, BRASS, BRONZE, CHROME, crate, IRON, keg, LAMP, lantern, rolled, sack, seq, tilt, wheel } from './trade.ts';

/**
 * Les navires des six époques et leurs pontons. Un navire regarde +z, sa ligne d'eau est à y = 0, et sa gauche est vers +x.
 * Un ponton part de la plage et va vers le large, +z ; le navire s'amarre à sa droite, du côté de -x.
 * Tout est en pièces articulées : voir `rig.ts`, et `ships.rs` pour les gestes. Teinte 1 : la couleur du joueur.
 */

// ------------------------------------------------------------- façons

/** Ce que `Builder` et `Rig` gardent pour eux. */
type Inside = {
  i: number[];
  joints: unknown[];
  shade(light?: number): readonly [number, number, number];
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: readonly [number, number, number]): number;
};
const inside = (b: Builder): Inside => b as unknown as Inside;
/** Le numéro qu'aura la prochaine pièce : une main dit ainsi ce qu'elle tient. */
const next = (b: Rig): number => inside(b).joints.length;
const steps = (n: number, from = 0, to = 1): number[] => seq(n).map((f) => lerp(from, to, f));
/** Plus on est loin, moins on coupe. */
const cut = (near: number, away = Math.max(1, Math.round(near * 0.45))): number => (far() ? away : near);

/** Une peau lisse : ses facettes se fondent. On la voit du côté où `u` puis `v` tournent à l'envers d'une montre ; `back` la retourne. */
function skin(b: Builder, at: Spot, us: readonly number[], vs: readonly number[], back = false, light = 1): void {
  const raw = inside(b);
  const c = raw.shade(light);
  const way = back ? -1 : 1;
  const out = (u: number, v: number): Vec3 => {
    const [p, q] = [u, v].map((w) => Math.min(0.985, Math.max(0.015, w)));
    const n = unit(cross(sub(at(p + 0.01, q), at(p - 0.01, q)), sub(at(p, q + 0.01), at(p, q - 0.01))));
    return [n[0] * way, n[1] * way, n[2] * way];
  };
  const rows = vs.map((v) => us.map((u) => { const [p, n] = [at(u, v), out(u, v)]; return raw.vertex(p[0], p[1], p[2], n[0], n[1], n[2], c); }));
  for (let j = 1; j < rows.length; j++) for (let i = 1; i < us.length; i++) {
    const [p, q, r, s] = [rows[j - 1][i - 1], rows[j - 1][i], rows[j][i], rows[j][i - 1]];
    if (back) raw.i.push(p, r, q, p, s, r); else raw.i.push(p, q, r, p, r, s);
  }
}
/** Une étoffe tendue ou gonflée, laize après laize le long de `u` ; on en voit les deux faces. */
function canvas(b: Builder, at: Spot, laps: number, nv: number, paint: (i: number) => void, fine = 2, thin = 0.003): void {
  const n = far() ? 1 : fine;
  const side = (s: number): Spot => (u, v) => {
    const [p, q] = [u, v].map((w) => Math.min(0.985, Math.max(0.015, w)));
    const m = unit(cross(sub(at(p + 0.01, q), at(p - 0.01, q)), sub(at(p, q + 0.01), at(p, q - 0.01))));
    const o = at(u, v);
    return [o[0] + m[0] * thin * s, o[1] + m[1] * thin * s, o[2] + m[2] * thin * s];
  };
  for (let i = 0; i < laps; i++) {
    const us = steps(n, i / laps, (i + 1) / laps);
    paint(i);
    skin(b, side(1), us, steps(cut(nv, Math.ceil(nv * 0.5))));
    paint(i);
    skin(b, side(-1), us, steps(cut(nv, Math.ceil(nv * 0.5))), true, 0.93);
  }
}

/** Un côté de coque : `f` de la poupe à la proue, `v` de la quille au plat-bord, x compté depuis l'axe. */
type Side = (f: number, v: number) => Vec3;
type Paint = () => void;
/** Une virure : jusqu'où elle monte, sa matière, de combien elle dépasse de la suivante, en combien de planches. */
type Strake = { to: number; paint: Paint; lap?: number; runs?: number };

/** La hauteur `y` sur ce côté, comptée de la quille au plat-bord. */
function level(side: Side, f: number, y: number): number {
  let [low, high] = [0, 1];
  for (let k = 0; k < 18; k++) { const m = (low + high) / 2; if (side(f, m)[1] < y) low = m; else high = m; }
  return (low + high) / 2;
}
/** Une coque bordée, virure sur virure, et son tableau si la poupe est plate. */
function shell(b: Builder, side: Side, cols: number, rows: readonly Strake[]): void {
  const n = cut(cols, Math.ceil(cols * 0.5));
  both((s) => {
    let from = 0;
    for (const { to, paint, lap = 0, runs = 1 } of rows) {
      const low = from;
      const lift = far() ? 0 : lap;
      const at: Spot = (u, v) => { const p = side(u, v); return [s * (p[0] + lift * Math.max(0, 1 - (v - low) / (to - low))), p[1], p[2]]; };
      const pieces = far() ? 1 : runs;
      let start = 0;
      for (let k = 0; k < pieces; k++) {
        const end = k === pieces - 1 ? n : Math.min(n - (pieces - 1 - k), Math.max(start + 1, Math.round(((k + 0.55 + b.random() * 0.9) / pieces) * n)));
        paint();
        skin(b, at, steps(end - start, start / n, end / n), far() ? [low, to] : [low, (low + to) / 2, to], s > 0);
        start = end;
      }
      if (lift) {
        paint();
        // Le dessous de la virure, où tient l'ombre.
        skin(b, (u, v) => { const p = side(u, low); return [s * (p[0] + lift * v), p[1], p[2]]; }, steps(n), [0, 1], s > 0, 0.7);
      }
      from = to;
    }
  });
  let low = 0;
  for (const { to, paint } of rows) {
    const [p, q] = [side(0, low), side(0, to)];
    paint();
    if (p[0] + q[0] > 0.02) b.face([p, [-p[0], p[1], p[2]], [-q[0], q[1], q[2]], q]);
    low = to;
  }
}
/** Un plancher de planches en long, entre deux bords ; `wide` et `y` donnent sa demi-largeur et sa hauteur à chaque `z`. */
function planking(b: Builder, spots: ReadonlyArray<readonly [number, number, number]>, planks: number, colors: readonly string[], snow = 0.8): void {
  const n = cut(planks, Math.ceil(planks * 0.4));
  for (let q = 0; q < n; q++) {
    b.use(colors[q % colors.length], { vary: 0.05, snow });
    const c = inside(b).shade();
    for (let k = 1; k < spots.length; k++) {
      const [[w0, y0, z0], [w1, y1, z1]] = [spots[k - 1], spots[k]];
      const x = (w: number, i: number): number => lerp(-w, w, i / n);
      b.face([[x(w1, q), y1, z1], [x(w1, q + 1), y1, z1], [x(w0, q + 1), y0, z0], [x(w0, q), y0, z0]], 1, c);
    }
  }
}
/** Le pont d'une coque à la hauteur `y`, et le dedans de ses bords. */
function deck(b: Builder, side: Side, y: (f: number) => number, [f0, f1]: readonly [number, number], cols: number, planks: number, colors: readonly string[], within: string): void {
  const fs = steps(cut(cols), f0, f1);
  planking(b, fs.map((f) => { const p = side(f, level(side, f, y(f))); return [Math.max(0.004, p[0] - 0.008), y(f), p[2]] as const; }), planks, colors);
  both((s) => {
    b.use(within, { vary: 0.03, snow: 0.3 });
    skin(b, (u, v) => { const f = lerp(f0, f1, u); const p = side(f, lerp(level(side, f, y(f)), 1, v)); return [s * Math.max(0.002, p[0] - 0.014), p[1], p[2]]; }, steps(cut(cols)), [0, 1], s < 0, 0.86);
  });
}
/** Ce qui court le long du bord, à la hauteur `v`. */
function strip(b: Builder, side: Side, v: number, r: number, n: number, [f0, f1]: readonly [number, number] = [0, 1], lift = 0, out = 0, around = 5): void {
  both((s) => void b.tube(steps(cut(n, Math.ceil(n * 0.5)), f0, f1).map((f): Vec3 => { const p = side(f, v); return [s * (p[0] + out), p[1] + lift, p[2]]; }), r, around));
}
/** Un nœud, une poignée : un grain, ou un éclat si on le voit de loin. Aucune pièce n'est vide. */
function bead(b: Builder, [x, y, z]: Vec3, r: number, color: string = ROPE, stuff: { tint?: number; glow?: number } = {}): void {
  b.use(color, { vary: 0.03, snow: 0.1, ...stuff });
  if (far()) b.face([[x - r, y - r, z + r], [x + r, y - r, z + r], [x, y + r, z - r]]);
  else b.move(x, y, z, () => b.ball(r, r * 0.9, r, { detail: 0 }));
}
/** Une corde tendue de `foot` jusqu'au bout de la pièce `on` : elle s'allonge sans s'épaissir. */
function stay(b: Rig, foot: Vec3, end: Vec3, on: number, r = 0.0045, color: string = ROPE): void {
  b.joint('sheet', foot, () => {
    bead(b, foot, r * 2.2);
    b.joint('laid', foot, () => {
      line(b, [foot, end], r, color);
      b.joint('hold', end, () => bead(b, end, r * 1.8));
    });
  }, on);
}
const line = (b: Builder, path: readonly Vec3[], r = 0.0045, color = '#8a6f4a'): void => void b.use(color, { vary: 0.02, snow: 0.2 }).tube(path, r, 3);
/** Une corde qui pend entre deux points. */
const slack = (p: Vec3, q: Vec3, sag: number, n = 5): Vec3[] => seq(cut(n, 3)).map((f) => { const a = along(p, q, f); return [a[0], a[1] - sag * Math.sin(f * Math.PI), a[2]]; });

/** Une flamme ou un pavillon : des segments qui se suivent, chacun tourne au bout du précédent. Elle flotte vers l'arrière. */
function streamer(b: Rig, [x, y, z]: Vec3, long: number, [high, tip]: readonly [number, number], n: number, when = 0, paint: (k: number) => void = () => team(b, 0)): void {
  const go = (k: number): void => {
    if (k === n) return;
    const [f, g] = [k / n, (k + 1) / n];
    const [z0, z1, h0, h1] = [z - long * f, z - long * g, lerp(high, tip, f) / 2, lerp(high, tip, g) / 2];
    b.joint('flag', [x, y, z0], () => {
      canvas(b, (u, v) => [x, y + lerp(-1, 1, v) * lerp(h0, h1, u), lerp(z0, z1, u)], 1, 1, () => paint(k), 1, 0.002);
      go(k + 1);
    }, k, when);
  };
  go(0);
}
/** Quelque chose que l'on transporte : `when` dit quand on le décharge, de 0, le premier, à 1. */
const load = (b: Rig, at: Vec3, when: number, draw: Paint): void => void b.joint('load', at, draw, 0, when);
/** Une lanterne pendue à son crochet. */
const hung = (b: Rig, at: Vec3, s: number, metal: string): void => void b.joint('swing', at, () => b.move(at[0], at[1], at[2], () => lantern(b, s, metal)));
/** Une étoffe raide, une traînée de lumière. */
const glow = (b: Builder, color: string, kind: 1 | 2 | 3 = 2): Builder => b.use(color, { glow: kind, snow: 0, vary: 0 });

// --------------------------------------------------------- équipages

type Hat = 'feather' | 'cone' | 'bonnet' | 'brim' | 'sailor' | 'captain' | 'knit' | 'dome' | 'none';
type Look = { s: number; back?: boolean; coat?: string; hair?: string; hat?: Hat; hue?: string; beard?: string; fine?: boolean; legs?: string };
/** Où est l'épaule, et la main au repos, une fois la personne posée. */
type Hold = { side: number; hand: Vec3; on?: number };

const SKIN = { tint: 2, vary: 0, snow: 0 } as const;
const COAT = { tint: 1, vary: 0, snow: 0.2 } as const;

/** La tête, posée sur son cou : crâne, cheveux, visage, coiffe. */
function head(b: Builder, o: Look): void {
  const { hair = '#5b3a26', hat = 'none', hue = '#ffffff', fine = false } = o;
  const detail = far() ? 0 : fine ? 2 : 1;
  const still = { vary: 0.02, snow: 0 } as const;
  b.use('#ffffff', SKIN).move(0, 0.205, 0.004, () => b.ball(0.225, 0.208, 0.21, { detail }));
  if (hat !== 'dome') b.use(hair, still).move(0, hat === 'captain' || hat === 'sailor' ? 0.225 : 0.243, -0.034, () => b.ball(0.236, hat === 'captain' || hat === 'sailor' ? 0.17 : 0.2, 0.206, { detail: far() ? 0 : 1 }));
  if (!far()) both((s) => {
    const [x, y, z] = onFace(s * 0.078, 0.19, 0.0);
    b.use('#2a1b17', still).move(x, y, z, () => b.ball(0.021, 0.031, 0.014, { detail: 0 }));
    if (!fine) return;
    const [p, q, r] = onFace(s * 0.128, 0.13, -0.002);
    b.use('#f08f78', still).move(p, q, r, () => b.turn(s * 0.6, () => b.ball(0.03, 0.02, 0.009, { detail: 0 })));
  });
  if (fine && !far()) b.use('#ffffff', SKIN).move(0, 0.15, 0.212, () => b.ball(0.026, 0.024, 0.026, { detail: 0 }));
  if (o.beard) b.use(o.beard, still).move(0, 0.075, 0.075, () => b.ball(0.165, 0.1, 0.15, { detail: far() ? 0 : 1 }));
  const dye = hue === WHITE ? COAT : { vary: 0.02, snow: 0.3 };
  if (hat === 'feather') {
    if (far()) return void b.use(WHITE, COAT).blade([0.05, 0.3, -0.18], [-0.1, 1, -0.45], 0.24, 0.08, [0, 0.2, -1]);
    b.use(hue, dye).move(0, 0.265, -0.012, () => b.lathe([[0.228, 0], [0.238, 0.004], [0.232, 0.045]], 12));
    b.use(CREAM, { snow: 0, vary: 0.02 }).blade([0.12, 0.3, -0.16], [0.25, 1, -0.35], 0.26, 0.085, [0.3, 0.2, -1]);
    b.use(WHITE, COAT).blade([0.05, 0.3, -0.18], [-0.1, 1, -0.45], 0.24, 0.08, [0, 0.2, -1]);
  }
  if (hat === 'cone') b.use(hue, dye).move(0, 0.285, -0.02, () => b.pitch(-0.12, () => b.lathe([[0.236, 0], [0.215, 0.07], [0.11, 0.17], [0.03, 0.21], [0, 0.215]], 10)));
  if (hat === 'bonnet' || hat === 'knit') {
    b.use(hue, dye).move(0, 0.27, -0.022, () => b.lathe([[0.24, 0], [0.222, 0.085], [0.13, 0.165], [0, 0.185]], far() ? 8 : 11));
    if (far()) return;
    b.use(CREAM, { vary: 0.02, snow: 0.3 }).move(0, 0.255, -0.02, () => b.lathe([[0.235, 0], [0.253, 0.012], [0.25, 0.05], [0.232, 0.055]], 11));
    if (hat === 'knit') b.use(CREAM, { vary: 0.02, snow: 0.3 }).move(0, 0.47, -0.022, () => b.ball(0.05, 0.046, 0.05, { detail: 0 }));
  }
  if (hat === 'brim') {
    b.use(hue, dye).move(0, 0.29, -0.02, () => b.pitch(-0.08, () => b.lathe([[0.2, -0.008], [0.35, 0.012], [0.2, 0.024], [0.175, 0.12], [0, 0.145]], 12)));
    b.use(WHITE, COAT).blade([0.16, 0.34, 0], [0.5, 0.7, -0.75], 0.27, 0.1, [1, 0.2, 0]);
  }
  if (hat === 'sailor') {
    b.use(hue, dye).move(0, 0.3, -0.03, () => b.pitch(-0.14, () => b.lathe([[0.2, 0], [0.252, 0.062], [0.24, 0.095], [0, 0.12]], 11)));
    if (far()) return;
    b.use('#2c3f63', { vary: 0, snow: 0 }).move(0, 0.275, -0.026, () => b.pitch(-0.14, () => b.lathe([[0.226, 0], [0.232, 0.005], [0.224, 0.045]], 11)));
  }
  if (hat === 'captain') {
    b.use(hue, dye).move(0, 0.3, -0.026, () => b.pitch(-0.1, () => b.lathe([[0.222, 0], [0.26, 0.075], [0.23, 0.115], [0, 0.14]], 12)));
    if (far()) return;
    b.use('#23262c', { vary: 0, snow: 0 }).move(0, 0.27, -0.022, () => b.lathe([[0.23, 0], [0.234, 0.048]], 12));
    b.move(0, 0.272, 0.2, () => b.pitch(0.3, () => b.size(1, 0.16, 0.62, () => b.ball(0.15, 0.08, 0.14, { detail: 0 }))));
    b.use(BRASS, { glow: 1, vary: 0, snow: 0 }).move(0, 0.33, 0.205, () => b.ball(0.034, 0.034, 0.016, { detail: 0 }));
  }
  if (hat === 'dome') {
    b.use('#f3f6fa', { vary: 0, snow: 0.2 }).move(0, 0.235, -0.03, () => b.ball(0.252, 0.228, 0.232, { detail: 1 }));
    b.use(WHITE, COAT).tube([-1.15, -0.4, 0.35, 1.1].map((a): Vec3 => [0, 0.235 + 0.226 * Math.cos(a), -0.03 + 0.232 * Math.sin(a)]), 0.026, 5);
  }
}
/** Un bras, de l'épaule à la main ; `on` est la pièce qu'elle tient, -1 si elle ne tient rien. */
function arm(b: Rig, o: Look, shoulder: Vec3, hand: Vec3, bend: Vec3, on: number, when = 0): void {
  const elbow: Vec3 = [(shoulder[0] + hand[0]) / 2 + bend[0], (shoulder[1] + hand[1]) / 2 + bend[1], (shoulder[2] + hand[2]) / 2 + bend[2]];
  b.joint('reach', shoulder, () => {
    const r = 0.043 * o.s;
    if (o.coat) b.use(o.coat, { vary: 0.02, snow: 0.1 }); else b.use(WHITE, COAT);
    b.tube([shoulder, along(shoulder, elbow, 0.96)], [r * 1.12, r * 1.05], 5);
    b.use(WHITE, SKIN).tube([along(shoulder, elbow, 0.8), elbow, hand], [r * 0.86, r * 0.86, r * 0.8], 5);
    b.joint('hold', hand, () => (o.fine && !far() ? b.use(WHITE, SKIN).move(...hand, () => b.ball(r * 1.12, r * 1.12, r * 1.12, { detail: 1 })) : bead(b, hand, r * 1.12, WHITE, SKIN)));
  }, on, when);
}
/** Quelqu'un, assis par les hanches en `hip`. `way` est le geste de son buste. */
function someone(b: Rig, way: string, hip: Vec3, o: Look, much = 0, when = 0, holds: readonly Hold[] = []): void {
  const { s, coat, back = false, legs } = o;
  const k = back ? -1 : 1;
  const at = (x: number, y: number, z: number): Vec3 => [hip[0] + x * s * k, hip[1] + y * s, hip[2] + z * s * k];
  const place = ([x, y, z]: Vec3, draw: Paint): void => void b.move(x, y, z, () => b.turn(back ? Math.PI : 0, () => b.size(s, s, s, draw)));
  const foot: Vec3 = legs ? at(0, -0.25, 0) : hip;
  b.joint(way, foot, () => {
    place(hip, () => {
      if (coat) b.use(coat, { vary: 0.02, snow: 0.1 }); else b.use(WHITE, COAT);
      b.lathe(far() ? [[0.135, -0.05], [0.125, 0.14], [0.05, 0.25]] : [[0.135, -0.05], [0.124, 0.065], [0.125, 0.14], [0.108, 0.2], [0.05, 0.25]], o.fine ? 12 : 9);
      if (!far()) b.use('#5d3c27', { vary: 0.03, snow: 0 }).move(0, 0.035, 0, () => b.lathe([[0.129, 0], [0.133, 0.004], [0.131, 0.032]], o.fine ? 12 : 9));
      if (legs) both((q) => {
        b.use(legs, { vary: 0.03, snow: 0 }).tube([[q * 0.062, 0.0, 0], [q * 0.066, -0.2, 0.0]], [0.062, 0.05], 6);
        b.use('#4a3527', { vary: 0.03, snow: 0 }).move(q * 0.067, -0.222, 0.018, () => b.ball(0.052, 0.034, 0.075, { detail: 0 }));
      });
    });
    const neck = at(0, 0.25, 0);
    b.joint('head', neck, () => place(neck, () => head(b, o)), 0, when);
    for (const { side, hand, on = -1 } of holds) arm(b, o, at(side * 0.122 * k, 0.2, 0), hand, [side * 0.045 * s, -0.035 * s, 0], on, when);
  }, much, when);
}
/** Les bras de quelqu'un qui rame : les deux mains sur la même poignée. */
function haul(b: Rig, o: Look, hip: Vec3, hand: Vec3, on: number): void {
  const k = o.back ? -1 : 1;
  const chest: Vec3 = [hip[0], hip[1] + 0.185 * o.s, hip[2] + 0.02 * o.s * k];
  b.joint('reach', chest, () => {
    const r = 0.04 * o.s;
    both((s) => {
      const from: Vec3 = [hip[0] + s * 0.118 * o.s, hip[1] + 0.2 * o.s, hip[2]];
      const grip: Vec3 = [hand[0] + s * 0.035 * o.s, hand[1], hand[2]];
      const elbow: Vec3 = [(from[0] + grip[0]) / 2 + s * 0.05 * o.s, (from[1] + grip[1]) / 2 - 0.03 * o.s, (from[2] + grip[2]) / 2];
      b.use(WHITE, SKIN).tube([from, elbow, grip], [r, r * 0.95, r * 0.9], 5);
    });
    b.joint('hold', hand, () => bead(b, hand, 0.055 * o.s, WHITE, SKIN));
  }, on);
}

// ------------------------------------------------------------ voiles

/** Une voile latine sur sa vergue : `tack` devant, en bas, `peak` derrière, en haut, `clew` à l'écoute. Tout tourne autour du mât, en `mast`. */
function lateen(b: Rig, [x, , z]: Vec3, tack: Vec3, peak: Vec3, clew: Vec3, laps: number, r: number, o: { belly: number; cleat: Vec3; when?: number; paint: (i: number) => void }): void {
  const f = (z - tack[2]) / (peak[2] - tack[2]);
  const heart = along(tack, peak, f);
  const lean = Math.atan2(peak[1] - tack[1], tack[2] - peak[2]);
  const at: Spot = (u, v) => {
    const p = along(along(tack, peak, u), along(tack, clew, u), v);
    // Creuse au milieu, un peu ouverte à la chute, et la bordure s'arrondit.
    const deep = Math.sin(Math.min(1, 0.02 + v * 0.8) * Math.PI) * Math.sin(u ** 0.85 * 0.9 * Math.PI) * o.belly;
    return [p[0] - deep, p[1] + Math.sin(u * Math.PI) * v ** 3 * 0.035, p[2]];
  };
  let held = -1;
  b.joint('yard', heart, () => {
    b.use(WOOD_DARK, { vary: 0.03, snow: 0.5 }).tube(steps(cut(6, 2), -0.04, 1.05).map((q) => { const p = along(tack, peak, q); return [p[0], p[1] + Math.sin(q * Math.PI) * 0.012, p[2]]; }), far() ? r : steps(6).map((q) => r * (0.6 + 0.5 * Math.sin(Math.min(1, Math.max(0, q)) * Math.PI))), 5);
    // Les rabans qui tiennent la voile à sa vergue.
    if (!far()) for (const q of steps(4, 0.14, 0.9)) knot(b, ...along(tack, peak, q), r * 1.4);
    b.joint('brail', heart, () => {
      bead(b, heart, r * 1.4);
      held = next(b);
      b.joint('cloth', heart, () => {
        canvas(b, at, laps, 6, o.paint, laps > 5 ? 1 : 2);
        if (!far()) line(b, seq(8).map((q) => at(q, 1)), 0.005, '#d8c08c');
        b.joint('hold', at(1, 1), () => bead(b, at(1, 1), 0.013));
      }, lean, o.when ?? 0);
    }, lean, o.when ?? 0);
  }, x, o.when ?? 0);
  // L'écoute : du pont jusqu'au coin de la voile, où qu'il soit.
  stay(b, o.cleat, at(1, 1), held);
}
/** Des haubans : trois câbles de chaque bord vers le même mât, et leurs enfléchures. */
function shrouds(b: Builder, headY: number, mastZ: number, feet: ReadonlyArray<Vec3>, rungs: number): void {
  both((s) => {
    const foot = feet.map(([x, y, z]): Vec3 => [s * x, y, z]);
    const top: Vec3 = [s * 0.012, headY, mastZ];
    for (const p of far() ? [foot[0], foot[foot.length - 1]] : foot) line(b, [p, top], 0.0048, '#6d5638');
    if (far()) return;
    for (let k = 1; k <= rungs; k++) { const f = (k / (rungs + 1)) * 0.86; line(b, [along(foot[0], top, f), along(foot[foot.length - 1], top, f)], 0.0036, '#a98d5c'); }
    b.use(WOOD_DARK, { vary: 0.04, snow: 0.3 });
    for (const [x, y, z] of foot) b.move(x, y, z, () => b.ball(0.014, 0.018, 0.014, { detail: 0 }));
  });
}
/** Un bloc, son pied en `at`. */
const block = (b: Builder, color: string, [x, y, z]: Vec3, [w, h, d]: Vec3, o: { snow?: number; vary?: number; bevel?: number; taper?: number; yaw?: number; pitch?: number; middle?: boolean; glow?: number; tint?: number } = {}): void => {
  const { snow = 0.5, vary = 0.03, bevel = 0, taper = 1, yaw = 0, pitch = 0, middle = false, glow: lit, tint } = o;
  b.use(color, { vary, snow, ...(lit ? { glow: lit } : {}), ...(tint ? { tint } : {}) }).move(x, y, z, () => b.turn(yaw, () => b.pitch(pitch, () => b.box(w, h, d, { bevel, taper, middle }))));
};
/** Une tache ronde peinte sur la coque, du bord `s`. */
function patch(b: Builder, side: Side, s: number, [f, v]: readonly [number, number], [rf, rv]: readonly [number, number], lift: number, n = 10, shape: (a: number) => number = () => 1): void {
  const ring = seq(n).slice(0, n).map((k): Vec3 => {
    const a = k * TAU;
    const p = side(f + Math.cos(a) * rf, v + Math.sin(a) * rv * shape(a));
    return [s * (p[0] + lift), p[1], p[2]];
  });
  b.face(s > 0 ? ring.reverse() : ring);
}
/** Une amphore ; un ballot. De loin, la forme suffit. */
const amphora = (b: Builder, x: number, z: number, size: number, color: string, y: number): void => {
  if (!far()) return jar(b, x, z, size, color, y);
  b.use(color, { vary: 0.05, snow: 0.4 }).move(x, y, z, () => b.size(size, size, size, () => b.lathe([[0.045, 0], [0.076, 0.08], [0.036, 0.145], [0.046, 0.17], [0, 0.16]], 8)));
};
const chest = (b: Builder, x: number, y: number, z: number, size: number, yaw = 0, color: string = WOOD): void => (far() ? block(b, color, [x, y, z], [size, size, size], { yaw }) : crate(b, x, y, z, size, yaw, color));
const hamper = (b: Builder, x: number, z: number, size: number, fill: string, y: number): void => {
  if (!far()) return basket(b, x, z, size, fill, y, 6);
  b.use('#c69753', { vary: 0.04, snow: 0.3 }).move(x, y, z, () => b.lathe([[0.06 * size, 0], [0.095 * size, 0.085 * size]], 8));
  b.use(fill, { vary: 0.05, snow: 0.4 }).move(x, y + 0.08 * size, z, () => b.lathe([[0.09 * size, 0], [0, 0.03 * size]], 8));
};
const pack = (b: Builder, x: number, y: number, z: number, yaw: number, size: Vec3, color: string): void => (far() ? block(b, color, [x, y, z], size, { yaw }) : bale(b, x, y, z, yaw, size, color));
/** Une rambarde le long de ces points, `h` au-dessus d'eux. */
function rail(b: Builder, path: readonly Vec3[], h: number, color: string, r = 0.005, middle = true): void {
  const up = (k: number) => ([x, y, z]: Vec3): Vec3 => [x, y + h * k, z];
  b.use(color, { vary: 0.01, snow: 0.3 }).tube(path.map(up(1)), r, 4);
  if (far()) return;
  if (middle) b.tube(path.map(up(0.52)), r * 0.7, 3);
  for (const p of path) b.tube([p, up(1)(p)], r * 0.8, 3);
}
/** Une laize sur trois est claire : la voile se lit d'abord à la couleur du joueur. */
const striped = (b: Builder, first = 0) => (i: number): void => ((i + first) % 3 === 2 ? cream(b, 0) : team(b, 0));

// ----------------------------------------------------------- navires

const SHIP_WOOD = ['#b98450', '#a8743f', '#c08c58', '#ae7c48'] as const;
const DECK = ['#d6ad74', '#caa068', '#dcb67f', '#c79b62'] as const;
/** Une planche prise au hasard dans ces teintes. */
const wood = (b: Builder, tones: readonly string[] = SHIP_WOOD, snow = 0.2): Paint => () => void b.use(tones[Math.floor(b.random() * tones.length)], { vary: 0.045, snow });
const paint = (b: Builder, color: string, snow = 0.2, vary = 0.012): Paint => () => void (color === WHITE ? b.use(WHITE, { tint: 1, vary, snow }) : b.use(color, { vary, snow }));

/** Âge de pierre : une pirogue creusée dans un tronc, son balancier, deux pagayeurs. Des peaux et des paniers sous un auvent. */
const canoe = (): Rig => {
  const b = new Rig(5201);
  const plan = (f: number): number => 0.1 * (1 - Math.abs(2 * f - 1) ** 2.8) + 0.004;
  const top = (f: number): number => 0.125 + (f > 0.5 ? 0.17 : 0.15) * Math.abs(2 * f - 1) ** 4;
  const side: Side = (f, v) => {
    const keel = -0.075 + 0.17 * Math.abs(2 * f - 1) ** 3.2;
    return [plan(f) * Math.sin(Math.min(1, 0.06 + v * 1.06) * Math.PI / 2) ** 0.62, lerp(keel, top(f), v), -0.57 + f * 1.14 + (2 * f - 1) ** 5 * 0.05 * v];
  };
  const BARK = ['#a9713f', '#b67c48', '#9f6938'] as const;
  b.joint('hull', [0, 0, 0], () => {
    shell(b, side, 16, [{ to: 0.36, paint: paint(b, '#5a3b27', 0) }, { to: 0.66, paint: wood(b, BARK), runs: 3 }, { to: 0.88, paint: paint(b, WHITE), lap: 0.004 }, { to: 1, paint: wood(b, BARK), lap: 0.005, runs: 2 }]);
    // Une frise de dents claires sur la bande peinte.
    if (!far()) both((s) => {
      b.use(CREAM, { vary: 0.02, snow: 0.1 });
      for (let k = 0; k < 13; k++) {
        const tooth = [[0.1, 0.68], [0.9, 0.68], [0.5, 0.86]].map(([u, v]): Vec3 => { const p = side(0.1 + ((k + u) / 13) * 0.8, v); return [s * (p[0] + 0.006), p[1], p[2]]; });
        b.face(s > 0 ? tooth.reverse() : tooth);
      }
    });
    b.use('#8d5f38', { vary: 0.04, snow: 0.4 });
    strip(b, side, 1, 0.011, 14);
    deck(b, side, (f) => 0.03 + 0.13 * Math.abs(2 * f - 1) ** 5, [0.03, 0.97], 10, 3, ['#b9834d', '#ad7843'], '#8f6037');
    // Les bancs.
    for (const z of [-0.33, 0.29]) block(b, WOOD_PALE, [0, 0.1, z], [0.17, 0.016, 0.055], { vary: 0.08 });
    // La proue se dresse et s'enroule, un coquillage au bout ; la poupe porte une grande perche.
    b.use('#8d5f38', { vary: 0.03, snow: 0.4 }).tube([[0, 0.2, 0.575], [0, 0.31, 0.635], [0, 0.4, 0.645], [0, 0.445, 0.6], [0, 0.415, 0.565]], [0.026, 0.024, 0.02, 0.016, 0.011], 6);
    bead(b, [0, 0.413, 0.567], 0.022, BONE);
    both((s) => { b.use(CREAM, { snow: 0.1 }); patch(b, side, s, [0.94, 0.7], [0.016, 0.15], 0.006, 8); b.use('#2a1b17', { snow: 0 }); patch(b, side, s, [0.945, 0.7], [0.008, 0.08], 0.008, 6); });
    b.use('#8d5f38', { vary: 0.03, snow: 0.4 }).tube([[0, 0.2, -0.575], [0, 0.31, -0.64], [0, 0.37, -0.655]], [0.025, 0.02, 0.014], 6);
    pole(b, [0, 0.3, -0.63], [0, 0.78, -0.665], 0.0095, WOOD_DARK, { around: 5, bend: 0.8 });
    for (const y of [0.34, 0.375]) knot(b, 0, y, -0.642, 0.018);
    streamer(b, [0, 0.72, -0.662], 0.4, [0.1, 0.03], 4, 0.2);
    if (!far()) for (const [q, c] of [[-0.6, CREAM], [0, WHITE], [0.6, '#e9b45a']] as const) b.use(c, { tint: c === WHITE ? 1 : 0, snow: 0 }).blade([0, 0.77, -0.665], [q, 1, -0.3], 0.13, 0.04, [0, 0.3, 1]);

    // Le balancier : un flotteur, ses deux bras, et un clayonnage entre les deux.
    const X = -0.34;
    b.use('#c08c58', { vary: 0.03, snow: 0.3 }).tube(steps(cut(8, 5)).map((f): Vec3 => [X, 0.008 + 0.075 * Math.abs(2 * f - 1) ** 4, lerp(-0.44, 0.47, f)]), steps(cut(8, 5)).map((f) => 0.037 * (1 - 0.8 * Math.abs(2 * f - 1) ** 4)), 7);
    if (!far()) for (const z of [-0.3, 0.33]) b.use(WHITE, { tint: 1, snow: 0.2 }).pitch(Math.PI / 2, () => b.move(X, z - 0.02, -0.024, () => b.lathe([[0.03, 0], [0.036, 0.004], [0.036, 0.036], [0.03, 0.04]], 7)));
    for (const z of [-0.14, 0.17]) {
      pole(b, [0.115, 0.135, z], [-0.2, 0.15, z + 0.004], 0.0115, WOOD_PALE, { around: 5, tip: 'none', bend: 0.6 });
      b.tube([[-0.19, 0.15, z + 0.004], [-0.29, 0.13, z + 0.004], [X, 0.04, z]], [0.0105, 0.01, 0.009], 5);
      for (const [x, y] of [[0.098, 0.136], [-0.098, 0.142], [X, 0.034]] as const) knot(b, x, y, z, x === X ? 0.04 : 0.02);
    }
    for (let k = 0; k < cut(5, 3); k++) pole(b, [-0.125 - k * (0.17 / cut(5, 3)), 0.158, -0.17], [-0.125 - k * (0.17 / cut(5, 3)), 0.156, 0.2], 0.0075, k % 2 ? WOOD : WOOD_PALE, { around: 4, tip: 'none' });

    // Un auvent de peaux aux couleurs du clan, au milieu.
    const roof = tilt(0.115, 0.3, 0.075, -0.15, 0.17, { full: 0.9 });
    for (const [x, z] of [[-0.09, -0.14], [0.09, -0.14], [-0.09, 0.16], [0.09, 0.16]]) pole(b, [x, 0.1, z], [x * 1.18, 0.31, z], 0.0075, WOOD_DARK, { around: 4, tip: 'none' });
    canvas(b, (u, v) => { const p = roof(1 - v, u); return [p[0], p[1] - 0.012 * Math.sin(u * Math.PI), p[2]]; }, 5, 6, (k) => (k % 2 ? cream(b, 0) : team(b, 0)), 1);

    const things: ReadonlyArray<readonly [Vec3, Paint]> = [
      [[-0.2, 0.166, -0.09], () => rolled(b, -0.2, 0.166, -0.09, 0.08, 0.13, 0.032, HIDE[0], HIDE[3])],
      [[-0.2, 0.166, 0.13], () => hamper(b, -0.205, 0.13, 0.62, '#d8542f', 0.166)],
      [[0, 0.04, 0.09], () => hamper(b, 0, 0.1, 0.8, '#e6b23e', 0.04)],
      [[0, 0.04, -0.06], () => { for (let k = 0; k < 3; k++) block(b, HIDE[(k * 2 + 1) % 4], [0, 0.04 + k * 0.026, -0.06], [0.13 - k * 0.01, 0.025, 0.12], { yaw: 0.12 * (k - 1), bevel: 0.008 }); }],
      [[-0.2, 0.166, 0.02], () => sack(b, -0.2, 0.166, 0.02, 0.55, HIDE[2])],
    ];
    things.forEach(([at, draw], k) => load(b, at, k / things.length, draw));

    // Chacun pagaie de son bord ; celui de derrière suit de peu celui de devant.
    const rowing = (z: number, s: number, when: number, look: Omit<Look, 's'>): void => {
      const tip: Vec3 = [s * 0.165, -0.1, z + 0.1];
      const grip: Vec3 = [s * 0.045, 0.3, z + 0.165];
      const paddle = next(b);
      b.joint('paddle', tip, () => {
        b.use(WOOD_PALE, { vary: 0.03, snow: 0.1 }).tube([along(tip, grip, 0.27), grip], 0.0075, 5);
        // Une pale en feuille.
        const p = (f: number, w: number): Vec3 => { const a = along(tip, grip, f); return [a[0], a[1], a[2] + w]; };
        const leaf: Vec3[] = [p(0, 0), p(0.06, 0.026), p(0.19, 0.031), p(0.33, 0.006), p(0.33, -0.006), p(0.19, -0.031), p(0.06, -0.026)];
        b.use('#c98a4e', { vary: 0.03, snow: 0 }).face(leaf).face([...leaf].reverse());
        b.use(WHITE, { tint: 1, snow: 0 }).tube([p(0.36, 0), p(0.42, 0)], 0.0095, 5);
        b.joint('hold', grip, () => bead(b, grip, 0.014, WOOD_DARK));
      }, s, when);
      someone(b, 'paddler', [0, 0.125, z], { s: 0.43, fine: true, hat: 'feather', ...look }, s, when, [
        { side: s, hand: along(tip, grip, 0.62), on: paddle },
        { side: -s, hand: grip, on: paddle },
      ]);
      // Les jambes, repliées sous le banc.
      b.use(WHITE, SKIN);
      both((q) => b.tube([[q * 0.03, 0.115, z + 0.02], [q * 0.042, 0.115, z + 0.1], [q * 0.042, 0.05, z + 0.12]], [0.024, 0.021, 0.018], 5));
    };
    rowing(0.29, 1, 0, { hair: '#3a2a22', hue: WHITE });
    rowing(-0.33, -1, 0.06, { hair: '#8a4b2a', hue: '#e9b45a', beard: '#8a4b2a', coat: HIDE[0] });
  });
  return b;
};

/** Bronze et fer : une nef à voile carrée, un rang de rames de chaque bord, l'œil peint à la proue. */
const galley = (): Rig => {
  const b = new Rig(5202);
  const aft = (f: number, from: number): number => Math.max(0, (from - f) / from);
  const plan = (f: number): number => 0.2 * (1 - aft(f, 0.4) ** 2.6 * 0.86) * (1 - Math.max(0, (f - 0.55) / 0.45) ** 2.6) + 0.004;
  const top = (f: number): number => 0.17 + 0.26 * aft(f, 0.3) ** 1.8 + 0.13 * Math.max(0, (f - 0.72) / 0.28) ** 2;
  const side: Side = (f, v) => {
    const keel = -0.16 + 0.34 * aft(f, 0.26) ** 1.9 + 0.05 * Math.max(0, f - 0.8);
    return [plan(f) * Math.sin(Math.min(1, 0.05 + v * 1.08) * Math.PI / 2) ** 0.66, lerp(keel, top(f), v), -0.72 + f * 1.4 - 0.05 * v * aft(f, 0.2) ** 2 + 0.03 * v * f ** 8];
  };
  const y = 0.05;
  const seats = [-0.42, -0.22, 0.13, 0.33];
  b.joint('hull', [0, 0, 0], () => {
    shell(b, side, 14, [
      { to: 0.5, paint: paint(b, '#3b3230', 0) }, { to: 0.62, paint: wood(b, ['#a8743f', '#b17d47']), lap: 0.006, runs: 2 },
      { to: 0.84, paint: paint(b, WHITE), lap: 0.007 }, { to: 1, paint: wood(b, ['#b98450', '#a8743f']), lap: 0.006, runs: 3 },
    ]);
    b.use('#6b4429', { vary: 0.03, snow: 0.4 });
    strip(b, side, 1, 0.0125, 15);
    if (!far()) strip(b, side, 0.62, 0.0065, 13, [0, 1], 0, 0.006, 4);
    deck(b, side, () => y, [0.2, 0.93], 10, 7, DECK, '#a06e42');
    // Le pont du barreur, relevé, et la plage avant.
    const flat = (f: number, h: number): readonly [number, number, number] => { const p = side(f, level(side, f, h)); return [p[0] - 0.01, h, p[2]]; };
    planking(b, steps(cut(3), 0.03, 0.24).map((f) => flat(f, 0.2)), 6, DECK);
    planking(b, steps(cut(2), 0.84, 0.97).map((f) => flat(f, 0.185)), 5, DECK);
    const wall = (f: number, h: number, s: number): void => { const [w, , z] = flat(f, h); const q: Vec3[] = [[-w, y, z], [w, y, z], [w, h, z], [-w, h, z]]; b.use('#a8743f', { vary: 0.02, snow: 0.2 }).face(s > 0 ? q : q.reverse()); };
    wall(0.24, 0.2, 1);
    wall(0.84, 0.185, -1);

    // L'œil de la proue, bordé de noir, et le rostre de bronze.
    both((s) => {
      const lid = (a: number): number => 0.55 + 0.45 * Math.abs(Math.sin(a));
      b.use('#2a1b17', { snow: 0 }); patch(b, side, s, [0.885, 0.72], [0.043, 0.2], 0.0085, 12, lid);
      b.use('#fff6e4', { snow: 0 }); patch(b, side, s, [0.886, 0.72], [0.035, 0.155], 0.0105, 12, lid);
      b.use('#2f7fa3', { snow: 0 }); patch(b, side, s, [0.89, 0.72], [0.016, 0.115], 0.0125, 9);
      b.use('#1c1512', { snow: 0 }); patch(b, side, s, [0.891, 0.72], [0.008, 0.06], 0.0145, 7);
    });
    b.use(BRONZE, { glow: 1, vary: 0.02, snow: 0 }).tube([[0, -0.05, 0.6], [0, -0.01, 0.72], [0, 0.006, 0.8], [0, 0.012, 0.88]], [0.055, 0.044, 0.034, 0.006], 7);
    if (!far()) for (const z of [0.72, 0.775]) b.move(0, z > 0.75 ? 0.001 : -0.01, z, () => b.pitch(Math.PI / 2, () => b.lathe([[0.03, -0.008], [0.056, -0.006], [0.056, 0.006], [0.03, 0.008]], 8)));
    // L'étrave monte en crosse ; à la poupe, l'aplustre s'ouvre en éventail vers l'avant.
    b.use('#6b4429', { vary: 0.03, snow: 0.4 }).tube([[0, -0.03, 0.67], [0, 0.2, 0.7], [0, 0.4, 0.755], [0, 0.49, 0.735], [0, 0.48, 0.69]], [0.02, 0.021, 0.02, 0.015, 0.009], 6);
    bead(b, [0, 0.478, 0.688], 0.021, BRASS);
    for (const [k, q] of [-1, 0, 1].entries()) {
      if (far() && k !== 1) continue;
      b.use(k === 1 ? '#6b4429' : BRASS, { vary: 0.03, snow: 0.4 }).tube([[0, 0.12, -0.7], [q * 0.016, 0.36, -0.77], [q * 0.028, 0.58, -0.785], [q * 0.04, 0.7 - 0.05 * Math.abs(q), -0.735], [q * 0.05, 0.74 - 0.09 * Math.abs(q), -0.66 + 0.02 * Math.abs(q)]], [0.022, 0.02, 0.017, 0.014, 0.007], 5);
    }

    // Des boucliers le long du plat-bord, entre les rames.
    both((s) => [-0.32, -0.045, 0.23].forEach((z, k) => {
      const f = (z + 0.72) / 1.4;
      const p = side(f, 0.98);
      b.move(s * (p[0] + 0.004), p[1] - 0.004, z, () => b.roll(-s * Math.PI / 2, () => {
        const plain = k === 1;
        b.use(plain ? BRONZE : WHITE, plain ? { glow: 1, vary: 0.02, snow: 0.1 } : { tint: 1, vary: 0.02, snow: 0.1 }).lathe([[0.066, 0], [0.066, 0.008], [0.04, 0.02], [0, 0.025]], 10);
        if (!far()) b.use(plain ? WHITE : BRASS, { tint: plain ? 1 : 0, snow: 0 }).move(0, 0.018, 0, () => b.lathe([[0.024, 0], [0.018, 0.012], [0, 0.017]], 7));
      }));
    }));

    // Le mât, ses haubans, un étai.
    const mast = 0.05;
    pole(b, [0, 0, mast], [0, 1.14, mast], 0.02, '#8a5f38', { around: 7, bend: 0 });
    b.use(BRASS, { glow: 1, snow: 0 }).move(0, 1.16, mast, () => b.ball(0.024, 0.024, 0.024, { detail: far() ? 0 : 1 }));
    for (const s of [-1, 1]) for (const z of far() ? [-0.05] : [-0.09, 0.0]) line(b, [[s * 0.195, 0.175, z], [0, 1.05, mast]], 0.0045, '#6d5638');
    line(b, [[0, 0.45, 0.745], [0, 1.09, mast], [0, 0.6, -0.785]], 0.0045, '#6d5638');

    // Les bancs, les rameurs et leurs rames : on nage d'un seul coup.
    for (const z of seats) block(b, WOOD_PALE, [0, 0.083, z + 0.085], [z > 0.3 ? 0.25 : 0.33, 0.014, 0.05], { vary: 0.08 });
    seats.forEach((z, k) => both((s) => {
      const pin: Vec3 = [s * side((z + 0.72) / 1.4, 1)[0], 0.188, z];
      const handle: Vec3 = [s * 0.082, 0.235, z];
      const oar = next(b);
      b.joint('oar', pin, () => {
        const tip: Vec3 = [pin[0] + s * 0.4, -0.045, z];
        b.use('#d9b07a', { vary: 0.03, snow: 0.1 }).tube([handle, pin, along(pin, tip, 0.74)], [0.0075, 0.009, 0.008], 5);
        const p = (f: number, w: number): Vec3 => { const a = along(pin, tip, f); return [a[0], a[1], a[2] + w]; };
        const leaf: Vec3[] = [p(0.68, 0.007), p(0.78, 0.024), p(1, 0.026), p(1.02, 0), p(1, -0.026), p(0.78, -0.024), p(0.68, -0.007)];
        b.use(WHITE, { tint: 1, vary: 0.02, snow: 0 }).face(leaf).face([...leaf].reverse());
        b.joint('hold', handle, () => bead(b, handle, 0.011, WOOD_DARK));
      }, s, 0.012 * k);
      const hip: Vec3 = [s * (z > 0.3 ? 0.083 : 0.092), 0.118, z + 0.093];
      const look: Look = { s: 0.355, back: true, hair: ['#3a2a22', '#8a4b2a', '#d9a552', '#5b3a26'][(k * 2 + (s > 0 ? 1 : 0)) % 4], hat: k % 2 ? 'none' : 'bonnet', hue: k ? '#b5533a' : CREAM, coat: (k + (s > 0 ? 1 : 0)) % 2 ? CREAM : undefined };
      b.joint('rower', hip, () => {
        b.move(...hip, () => b.turn(Math.PI, () => b.size(look.s, look.s, look.s, () => {
          if (look.coat) b.use(look.coat, { vary: 0.03, snow: 0.1 }); else b.use(WHITE, COAT);
          b.lathe(far() ? [[0.135, -0.05], [0.12, 0.16], [0.05, 0.25]] : [[0.135, -0.05], [0.124, 0.08], [0.11, 0.2], [0.05, 0.25]], 8);
          b.move(0, 0.25, 0, () => head(b, look));
        })));
      }, 0, 0.012 * k);
      haul(b, look, hip, handle, oar);
    }));

    // Le barreur, sa rame de gouverne à tribord.
    const pin: Vec3 = [-0.135, 0.3, -0.545];
    const tiller: Vec3 = [-0.06, 0.43, -0.45];
    const rudder = next(b);
    b.joint('rudder', pin, () => {
      const foot: Vec3 = [-0.215, -0.16, -0.72];
      b.use('#c89a62', { vary: 0.03, snow: 0.1 }).tube([tiller, pin, along(pin, foot, 0.62)], [0.0085, 0.0105, 0.01], 5);
      const p = (f: number, w: number): Vec3 => { const a = along(pin, foot, f); return [a[0], a[1], a[2] + w]; };
      const leaf: Vec3[] = [p(0.55, 0.008), p(0.68, 0.034), p(1, 0.036), p(1, -0.036), p(0.68, -0.034), p(0.55, -0.008)];
      b.use(WHITE, { tint: 1, vary: 0.02, snow: 0 }).face(leaf).face([...leaf].reverse());
      b.joint('hold', tiller, () => bead(b, tiller, 0.012, WOOD_DARK));
    }, 1);
    knot(b, ...pin, 0.02);
    someone(b, 'crew', [0.02, 0.3, -0.5], { s: 0.4, fine: true, coat: '#f0e2c4', hair: '#8f8a84', beard: '#a49e97', hat: 'cone', hue: WHITE, legs: '#8a6a4a' }, 0, 0.2, [
      { side: -1, hand: tiller, on: rudder },
      { side: 1, hand: [0.075, 0.31, -0.46] },
    ]);

    // La voile carrée, et ses écoutes.
    const [w, h, deep, up]: number[] = [0.4, 0.52, 0.17, 1.03];
    const heart: Vec3 = [0, up, mast + 0.03];
    const at: Spot = (u, v) => [lerp(-w, w, u) * (1 - 0.06 * Math.sin(v * Math.PI)), up - h * v + 0.05 * Math.sin(u * Math.PI) * v ** 3, heart[2] + 0.004 + Math.sin(Math.min(1, 0.03 + v * 0.86) * Math.PI) * Math.sin((0.08 + 0.84 * u) * Math.PI) * deep];
    let held = -1;
    b.joint('yard', heart, () => {
      b.use(WOOD_DARK, { vary: 0.03, snow: 0.5 }).tube([[-w - 0.05, up + 0.012, heart[2]], [0, up + 0.004, heart[2]], [w + 0.05, up + 0.012, heart[2]]], [0.008, 0.016, 0.008], 6);
      if (!far()) for (const u of steps(6, 0.06, 0.94)) knot(b, lerp(-w, w, u), up, heart[2], 0.018);
      held = next(b);
      b.joint('square', heart, () => {
        canvas(b, at, 7, 7, (k) => (k === 1 || k === 5 ? cream(b, 0) : team(b, 0)), 2);
        // Des ris clairs en travers.
        if (!far()) for (const v of [0.36, 0.7]) line(b, seq(8).map((u) => { const p = at(u, v); return [p[0], p[1], p[2] + 0.005]; }), 0.005, CREAM);
        if (!far()) line(b, seq(8).map((u) => at(u, 1)), 0.006, '#d8c08c');
        for (const u of [0, 1]) b.joint('hold', at(u, 1), () => bead(b, at(u, 1), 0.013));
      }, 0, 0);
    }, 0, 0);
    for (const u of [0, 1]) stay(b, [(u * 2 - 1) * 0.175, 0.2, -0.27], at(u, 1), held);
    streamer(b, [0, 1.13, mast], 0.34, [0.06, 0.014], 4, 0.1);

    // Des jarres dans l'allée, un ballot devant, des sacs derrière.
    const things: ReadonlyArray<readonly [Vec3, Paint]> = [
      [[0, y, 0.12], () => amphora(b, 0, 0.12, 0.66, CLAY, y)],
      [[0, y, 0.32], () => amphora(b, 0, 0.32, 0.62, '#d08a4e', y)],
      [[0, y, -0.03], () => amphora(b, 0, -0.03, 0.7, '#b8623a', y)],
      [[0, 0.185, 0.52], () => pack(b, 0, 0.185, 0.52, 0.1, [0.1, 0.07, 0.08], '#8a5fa0')],
      [[0, y, -0.22], () => amphora(b, 0, -0.22, 0.66, CLAY, y)],
      [[0.075, 0.2, -0.38], () => sack(b, 0.095, 0.2, -0.405, 0.5)],
    ];
    things.forEach(([p, draw], k) => load(b, p, k / things.length, draw));
    hung(b, [0, 0.7, -0.63], 0.8, BRONZE);
  });
  return b;
};

/** Moyen Âge : une caravelle. Château arrière, trois mâts, trois voiles latines, et tout ce qu'il faut pour aller loin. */
const caravel = (): Rig => {
  const b = new Rig(5203);
  const plan = (f: number): number => 0.27 * (1 - 0.3 * Math.max(0, (0.36 - f) / 0.36) ** 2) * (1 - Math.max(0, (f - 0.5) / 0.5) ** 2.4) + 0.003;
  const top = (f: number): number => 0.185 + 0.42 * (f - 0.42) ** 2 + 0.12 * Math.max(0, f - 0.8);
  const side: Side = (f, v) => {
    const keel = -0.2 + Math.max(0, f - 0.7) ** 2 * 3.1;
    const full = Math.sin(Math.min(1, 0.05 + v * 1.12) * Math.PI / 2) ** (0.62 + 0.5 * f * f);
    return [plan(f) * full * (1 - 0.35 * Math.max(0, v - 0.78)), lerp(keel, top(f), v), -0.93 + f * (1.62 + 0.24 * v) - 0.05 * v * (1 - f) ** 5];
  };
  /** Les murailles des châteaux, au-dessus du plat-bord. */
  const wall = (f: number, y: number): Vec3 => { const p = side(f, 1); return [p[0] * (1 - 0.32 * y), p[1] + y, p[2]]; };
  b.joint('hull', [0, 0, 0], () => {
    const pitch = paint(b, '#4f3b30', 0);
    shell(b, side, 16, [
      { to: 0.3, paint: pitch }, { to: 0.5, paint: pitch }, { to: 0.62, paint: wood(b, ['#8d5a35', '#99633b']), lap: 0.009, runs: 2 },
      { to: 0.74, paint: wood(b), lap: 0.009, runs: 3 }, { to: 0.86, paint: paint(b, WHITE), lap: 0.01 }, { to: 1, paint: wood(b), lap: 0.009, runs: 3 },
    ]);
    b.use('#6b4429', { vary: 0.03, snow: 0.4 });
    if (!far()) for (const v of [0.74, 0.86]) strip(b, side, v, 0.0085, 12, [0, 1], 0, 0.008, 4);
    strip(b, side, 1, 0.014, 13);
    // L'étrave, et le gouvernail un peu plus loin.
    b.use('#6b4429', { vary: 0.03, snow: 0.3 }).tube(steps(cut(7, 4)).map((v): Vec3 => { const p = side(1, v); return [0, p[1], p[2] + 0.005]; }).concat([[0, top(1) + 0.03, side(1, 1)[2] + 0.02]]), 0.019, 6);
    const y = 0.085;
    deck(b, side, () => y, [0.27, 0.985], 11, 9, DECK, '#a06e42');
    if (!far()) for (const f of [0.34, 0.42, 0.5, 0.58, 0.66, 0.74]) both((s) => { const p = side(f, 0.9); b.use('#8d5f38', { vary: 0.05, snow: 0.3 }).move(s * (p[0] - 0.02), y, p[2], () => b.box(0.016, p[1] - y, 0.02, { bevel: 0 })); });

    // Le château : le demi-pont, puis la dunette au-dessus.
    const castle = (f0: number, f1: number, low: number, high: number, n: number): void => {
      both((s) => {
        const at = (from: number, to: number, out = 0): Spot => (u, v) => { const p = wall(lerp(f0, f1, u), lerp(from, to, v)); return [s * (p[0] + out), p[1], p[2]]; };
        const [m, h] = [lerp(low, high, 0.45), high];
        for (let k = 0; k < cut(n, 1); k++) { wood(b)(); skin(b, at(low, m), steps(2, k / cut(n, 1), (k + 1) / cut(n, 1)), [0, 1], s > 0); }
        paint(b, WHITE, 0.3)();
        skin(b, at(m, h), steps(cut(n + 1)), [0, 1], s > 0);
        b.use('#8d5f38', { vary: 0.02, snow: 0.3 });
        skin(b, at(low, h, -0.016), steps(cut(n + 1)), [0, 1], s < 0, 0.85);
        // Une frise d'arcs clairs sur la couleur.
        if (!far()) for (let k = 0; k < n * 2; k++) {
          const arc: Vec3[] = [[0.12, 0.08], [0.88, 0.08], [0.88, 0.5], [0.5, 0.86], [0.12, 0.5]].map(([u, v]) => at(m, h, 0.003)((k + u) / (n * 2), v));
          b.use(CREAM, { vary: 0.02, snow: 0.2 }).face(s > 0 ? arc.reverse() : arc);
        }
      });
      b.use('#6b4429', { vary: 0.03, snow: 0.5 });
      both((s) => b.tube(steps(cut(5, 2), f0, f1).map((f): Vec3 => { const p = wall(f, high); return [s * p[0], p[1] + 0.004, p[2]]; }), 0.0125, 5));
      for (const f of [f0, f1]) { const p = wall(f, high); b.tube([[-p[0], p[1] + 0.004, p[2]], [p[0], p[1] + 0.004, p[2]]], 0.0125, 5); }
    };
    const front = (f: number, low: number, high: number, foot: number): Vec3[] => { const [p, q] = [wall(f, low), wall(f, high)]; return [[-p[0], foot, p[2]], [p[0], foot, p[2]], [q[0], q[1], q[2]], [-q[0], q[1], q[2]]]; };
    const [half, poop] = [0.15, 0.27];
    castle(0, 0.29, 0, half, 4);
    castle(0, 0.145, half, poop, 2);
    const floorAt = (y0: number) => (f: number): readonly [number, number, number] => { const p = wall(f, y0); return [p[0] - 0.012, p[1], p[2]]; };
    planking(b, steps(2, 0.135, 0.29).map(floorAt(half - 0.055)), 8, DECK);
    planking(b, steps(2, 0, 0.145).map(floorAt(poop - 0.055)), 7, DECK);
    // Vers l'avant : une porte et des fenêtres basses, puis le mur de la dunette et sa porte.
    b.use('#a8743f', { vary: 0.02, snow: 0.2 }).face(front(0.29, 0, half - 0.05, y));
    b.face(front(0.145, half, poop - 0.05, wall(0.145, half - 0.055)[1]));
    const [zf, zp] = [side(0.29, 1)[2], side(0.145, 1)[2]];
    b.use('#4a3022', { vary: 0, snow: 0 }).move(0.07, y, zf + 0.002, () => b.box(0.075, 0.13, 0.012, { bevel: 0 }));
    b.use('#6b4429').move(0.07, y + 0.13, zf + 0.004, () => b.box(0.095, 0.014, 0.018, { bevel: 0 }));
    for (const [x, h, z] of [[-0.02, y + 0.09, zf], [0, wall(0.145, half)[1] + 0.02, zp]] as const) {
      b.use('#6b4429').move(x, h, z, () => b.box(0.062, 0.058, 0.012, { bevel: 0, middle: true }));
      glow(b, LAMP, 1).move(x, h, z + 0.004, () => b.box(0.042, 0.038, 0.012, { bevel: 0, middle: true }));
    }
    // L'échelle du demi-pont.
    if (!far()) {
      const [foot, tip]: Vec3[] = [[-0.13, y, zf + 0.1], [-0.13, wall(0.29, half - 0.04)[1], zf + 0.012]];
      for (const s of [-1, 1]) pole(b, [foot[0] + s * 0.035, foot[1], foot[2]], [tip[0] + s * 0.035, tip[1], tip[2]], 0.008, WOOD_DARK, { around: 4, tip: 'none' });
      for (let k = 1; k < 5; k++) { const p = along(foot, tip, k / 5); b.use(WOOD_PALE, { vary: 0.08 }).move(p[0], p[1], p[2], () => b.box(0.07, 0.008, 0.026, { bevel: 0, middle: true })); }
    }
    // Le tableau : trois fenêtres allumées sous un bandeau, deux gros écussons.
    const stern = (y0: number, y1: number): Vec3[] => { const [p, q] = [wall(0, y0), wall(0, y1)]; return [p, [-p[0], p[1], p[2]], [-q[0], q[1], q[2]], q]; };
    wood(b)(); b.face(stern(0, half * 0.72));
    paint(b, WHITE, 0.3)(); b.face(stern(half * 0.72, half));
    wood(b)(); b.face(stern(half, half + 0.05));
    paint(b, WHITE, 0.3)(); b.face(stern(half + 0.05, poop));
    const zs = wall(0, 0.07)[2];
    for (const x of [-0.09, 0, 0.09]) {
      b.use('#6b4429', { vary: 0.03 }).move(x, wall(0, 0.055)[1], zs - 0.002, () => b.box(0.064, 0.078, 0.014, { bevel: 0, middle: true }));
      glow(b, LAMP, 1).move(x, wall(0, 0.055)[1], zs - 0.007, () => b.box(0.044, 0.056, 0.012, { bevel: 0, middle: true }));
    }
    if (!far()) both((s) => {
      const p = wall(0, half + 0.1);
      b.use(CREAM, { vary: 0.02, snow: 0.2 }).move(s * 0.08, p[1] - 0.012, p[2] - 0.006, () => b.pitch(-Math.PI / 2, () => b.lathe([[0.032, 0], [0.026, 0.008], [0, 0.01]], 10)));
    });
    // Le gaillard d'avant, le beaupré.
    castle(0.8, 0.955, 0, 0.075, 2);
    planking(b, steps(2, 0.8, 0.95).map(floorAt(0.022)), 6, DECK);
    b.use('#a8743f', { vary: 0.02 }).face(front(0.8, 0, 0.03, y).map(([x, h, z]): Vec3 => [-x, h, z - 0.002]));
    const spritFoot: Vec3 = [0, top(0.95) + 0.03, 0.8];
    const spritHead: Vec3 = [0, 0.56, 1.24];
    pole(b, spritFoot, spritHead, 0.016, WOOD_DARK, { around: 6, bend: 0 });
    // Trois mâts.
    pole(b, [0, 0, 0.06], [0, 1.42, 0.02], 0.024, '#8a5f38', { around: 7, bend: 0, tip: 'none' });
    pole(b, [0, 0, 0.6], [0, 1.06, 0.62], 0.019, '#8a5f38', { around: 6, bend: 0 });
    pole(b, [0, 0.2, -0.64], [0, 1.1, -0.67], 0.016, '#8a5f38', { around: 6, bend: 0 });
    b.use('#6b4429', { snow: 0.3 });
    for (const [h, z, r] of [[0.12, 0.057, 0.034], [0.12, 0.6, 0.028]] as const) b.move(0, h - 0.035, z, () => b.lathe([[r, 0], [r * 0.9, 0.03], [0.018, 0.036]], 8));
    // Le nid-de-pie.
    b.move(0, 1.13, 0.028, () => {
      b.use('#8d5f38', { vary: 0.03, snow: 0.4 }).lathe([[0.022, -0.03], [0.062, 0], [0.075, 0.062], [0.064, 0.062], [0.054, 0.008], [0, 0.007]], 10);
      b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.3 }).move(0, 0.034, 0, () => b.lathe([[0.0705, 0], [0.076, 0.004], [0.0785, 0.022], [0.073, 0.026]], 10));
    });
    // Haubans, étais.
    const chain = (f: number): Vec3 => { const p = side(f, 0.98); return [p[0] + 0.008, p[1], p[2]]; };
    shrouds(b, 1.12, 0.03, [chain(0.44), chain(0.485), chain(0.53)], 6);
    shrouds(b, 0.98, 0.618, [chain(0.75), chain(0.785)], 4);
    line(b, [[0, 1.4, 0.022], [0, 1.03, 0.618], spritHead], 0.0045, '#6d5638');
    line(b, [[0, 1.08, -0.668], [0, 1.16, 0.028]], 0.004, '#6d5638');
    // L'ancre au bossoir, un filet de rechange, un treuil.
    if (!far()) both((s) => {
      const p = side(0.86, 0.93);
      const [x, h, z] = [s * (p[0] + 0.02), p[1], p[2]];
      b.use('#3f444b', { snow: 0.2 }).tube([[x, h + 0.02, z], [x, h - 0.1, z - 0.006]], 0.008, 4);
      b.tube([[x, h - 0.055, z - 0.05], [x, h - 0.1, z - 0.02], [x, h - 0.1, z + 0.01], [x, h - 0.055, z + 0.04]], [0.003, 0.009, 0.009, 0.003], 4);
      b.use(WOOD_DARK).move(x, h + 0.015, z, () => b.box(0.014, 0.014, 0.07, { bevel: 0, middle: true }));
    });
    // Les pierriers de la lisse, la bouée de cordage.
    if (!far()) both((s) => { for (const f of [0.4, 0.62]) { const p = side(f, 1); knot(b, s * p[0], p[1] + 0.012, p[2], 0.018); } });

    // La cargaison, sur le pont, entre les mâts.
    const things: ReadonlyArray<readonly [Vec3, Paint]> = [
      [[0.14, y, 0.3], () => keg(b, 0.14, y, 0.3, 0.05, 0.12)],
      [[-0.13, y, 0.29], () => pack(b, -0.13, y, 0.29, 0.1, [0.13, 0.085, 0.11], '#e2c48c')],
      [[0.135, y, 0.42], () => keg(b, 0.135, y, 0.42, 0.048, 0.115, '#a87446')],
      [[-0.13, y, 0.42], () => chest(b, -0.13, y, 0.42, 0.11, 0.12)],
      [[-0.1, y, -0.11], () => chest(b, -0.1, y, -0.11, 0.125, -0.08)],
      [[0.11, y, -0.13], () => { pack(b, 0.11, y, -0.13, -0.08, [0.13, 0.09, 0.15], '#d9925e'); if (!far()) rolled(b, 0.11, y + 0.09, -0.13, 0.1, 0.13, 0.03, CREAM, '#a5432f'); }],
      [[0.03, y, -0.25], () => sack(b, 0.02, y, -0.25, 0.75)],
      [[-0.1, y + 0.125, -0.11], () => sack(b, -0.1, y + 0.122, -0.11, 0.62)],
    ];
    things.forEach(([at, draw], k) => load(b, at, k / things.length, draw));

    // Le gouvernail et sa barre, qui passe sous la main du timonier.
    const hinge = side(0, 0.4);
    const helm: Vec3 = [0, wall(0.02, poop)[1] + 0.005, hinge[2] + 0.02];
    const rudder = next(b);
    b.joint('rudder', [0, 0, hinge[2]], () => {
      b.use('#7a5232', { vary: 0.03, snow: 0.1 }).move(0, 0, hinge[2] - 0.06, () => b.box(0.022, 0.52, 0.1, { bevel: 0.006, middle: true }));
      b.use('#3f444b', { snow: 0 });
      for (const h of [-0.12, 0.05, 0.18]) b.move(0, h, hinge[2] - 0.035, () => b.box(0.03, 0.018, 0.11, { bevel: 0, middle: true }));
      b.use(WOOD_DARK, { snow: 0.3 }).tube([[0, 0.24, hinge[2] - 0.05], [0, helm[1] - 0.02, hinge[2] - 0.045], [0, helm[1] + 0.03, hinge[2] + 0.12]], [0.014, 0.012, 0.008], 5);
      b.joint('hold', [0, helm[1] + 0.03, hinge[2] + 0.12], () => bead(b, [0, helm[1] + 0.03, hinge[2] + 0.12], 0.011));
    }, 1);
    const crew = { s: 0.38 } as const;
    const floor = wall(0.06, poop - 0.055)[1];
    someone(b, 'crew', [0.07, floor + 0.1, -0.79], { ...crew, s: 0.4, fine: true, coat: '#3d6f8f', hair: '#6b4326', hat: 'brim', hue: '#8c3b34', beard: '#6b4326', legs: '#5a4334' }, 0, 0.1, [
      { side: -1, hand: [0.004, helm[1] + 0.036, hinge[2] + 0.12], on: rudder },
      { side: 1, hand: [0.137, floor + 0.12, -0.75] },
    ]);
    someone(b, 'crew', [-0.02, y + 0.1, 0.17], { ...crew, coat: CREAM, hair: '#d9a552', hat: 'bonnet', hue: WHITE, legs: '#7a5a3c' }, 0, 0.45, [
      { side: 1, hand: [0.035, y + 0.115, 0.215] }, { side: -1, hand: [-0.08, y + 0.112, 0.205] },
    ]);
    someone(b, 'crew', [0, 1.21, 0.052], { ...crew, s: 0.33, coat: '#c86a3c', hair: '#3a2a22', hat: 'bonnet', hue: '#4d7a4a' }, 0, 0.7, [
      { side: 1, hand: [0.056, 1.205, 0.085] }, { side: -1, hand: [-0.056, 1.205, 0.085] },
    ]);

    // Les voiles, et leur écoute.
    lateen(b, [0, 0, 0.05], [0.032, 0.42, 0.52], [0.032, 1.43, -0.46], [0.032, 0.5, -0.45], 9, 0.017, { belly: 0.2, cleat: [-0.17, wall(0.27, half)[1], -0.46], paint: striped(b), when: 0 });
    lateen(b, [0, 0, 0.61], [0.026, 0.5, 1.0], [0.026, 1.12, 0.34], [0.026, 0.53, 0.33], 6, 0.013, { belly: 0.14, cleat: [-0.17, 0.2, 0.32], paint: striped(b), when: 0.3 });
    lateen(b, [0, 0, -0.655], [0.022, 0.66, -0.36], [0.022, 1.2, -0.97], [0.022, 0.72, -0.98], 6, 0.012, { belly: 0.12, cleat: [-0.02, wall(0, poop)[1], -0.985], paint: striped(b, 1), when: 0.6 });

    // La flamme du grand mât, le pavillon et la lanterne de poupe.
    streamer(b, [0, 1.45, 0.018], 0.46, [0.075, 0.016], cut(5, 5), 0);
    glow(b, BRASS, 1).move(0, 1.42, 0.02, () => b.ball(0.026, 0.026, 0.026, { detail: 1 }));
    const pz = wall(0, poop)[2];
    const py = wall(0, poop)[1];
    pole(b, [0.09, py - 0.05, pz + 0.01], [0.09, py + 0.36, pz - 0.05], 0.009, WOOD_DARK, { around: 5, bend: 0 });
    streamer(b, [0.09, py + 0.27, pz - 0.045], 0.24, [0.14, 0.13], 3, 0.4, (k) => (k === 1 ? cream(b, 0) : team(b, 0)));
    b.use('#4b3a2c', { snow: 0.2 }).tube([[-0.05, py - 0.03, pz], [-0.05, py + 0.13, pz - 0.03], [-0.05, py + 0.16, pz - 0.08]], [0.008, 0.007, 0.005], 5);
    hung(b, [-0.05, py + 0.165, pz - 0.078], 1.0, BRASS);
  });
  return b;
};

/** Une cabine : des murs blancs, des fenêtres allumées, un toit qui déborde. */
function cabin(b: Builder, [x, y, z]: Vec3, [w, h, d]: Vec3, o: { wall?: string; roof?: string; tint?: number; side?: number; front?: number; back?: number; light?: string; over?: number }): void {
  const { wall = '#f3eee2', roof = '#8c8f96', tint, side = 2, front = 2, back = 0, light = LAMP, over: lip = 0.016 } = o;
  block(b, wall, [x, y, z], [w, h, d], { snow: 0.2, vary: 0.012 });
  block(b, roof, [x, y + h, z], [w + lip * 2, 0.018, d + lip * 2], { snow: 0.7, vary: 0.01, bevel: 0.006, tint });
  if (far()) { if (side) both((s) => void glow(b, light, 1).move(x + s * w / 2, y + h * 0.58, z, () => b.box(0.006, h * 0.36, d * 0.7, { bevel: 0, middle: true }))); return; }
  const pane = (px: number, pz: number, along: boolean, wide: number): void => {
    block(b, '#7a5a3c', [px, y + h * 0.58, pz], along ? [0.008, h * 0.5, wide * 1.3] : [wide * 1.3, h * 0.5, 0.008], { middle: true });
    glow(b, light, 1).move(px, y + h * 0.58, pz, () => b.box(along ? 0.013 : wide, h * 0.38, along ? wide : 0.013, { bevel: 0, middle: true }));
  };
  for (let k = 0; k < side; k++) both((s) => pane(x + (s * w) / 2, z + d * ((k + 0.5) / side - 0.5), true, Math.min(0.055, (d / side) * 0.55)));
  for (const [n, s] of [[front, 1], [back, -1]] as const) for (let k = 0; k < n; k++) pane(x + w * ((k + 0.5) / n - 0.5), z + (s * d) / 2, false, Math.min(0.055, (w / n) * 0.55));
}
/** Une chaloupe sous sa toile, sur ses bossoirs. */
function boat(b: Builder, [x, y, z]: Vec3, long: number, hull: string, cover: string, s: number): void {
  const side: Side = (f, v) => [0.036 * (1 - Math.abs(2 * f - 1) ** 2.6) * Math.sin((0.1 + 0.9 * v) * Math.PI / 2) + 0.002, 0.05 * v + 0.012 * Math.abs(2 * f - 1) ** 2, (f - 0.5) * long];
  b.move(x, y, z, () => {
    shell(b, side, 6, [{ to: 1, paint: paint(b, hull) }]);
    b.use(cover, { vary: 0.02, snow: 0.6 });
    skin(b, (u, v) => { const p = side(v, 1); return [lerp(-p[0], p[0], u), p[1] + 0.014 * Math.sin(u * Math.PI), p[2]]; }, steps(cut(4, 2)), steps(cut(6, 3)), true);
  });
  if (!far()) for (const q of [-0.3, 0.3]) b.use('#e9e4d8', { snow: 0.2 }).tube([[x - s * 0.055, y - 0.03, z + q * long], [x - s * 0.05, y + 0.09, z + q * long], [x, y + 0.115, z + q * long], [x + s * 0.004, y + 0.055, z + q * long]], 0.0055, 4);
}
/** Une manche à air : son col, sa gueule rouge tournée vers l'avant. */
function cowl(b: Builder, [x, y, z]: Vec3, s: number, color = '#f3eee2'): void {
  b.use(color, { vary: 0.01, snow: 0.3 }).tube([[x, y, z], [x, y + 0.075 * s, z], [x, y + 0.115 * s, z + 0.022 * s], [x, y + 0.12 * s, z + 0.05 * s]], [0.02 * s, 0.021 * s, 0.028 * s, 0.038 * s], 7);
  if (!far()) b.use('#c8452f', { vary: 0, snow: 0 }).move(x, y + 0.12 * s, z + 0.046 * s, () => b.pitch(Math.PI / 2, () => b.lathe([[0.034 * s, 0], [0, 0.001]], 7)));
}

/** Industrie : un vapeur à aubes. Le balancier de la machine bat au-dessus du pont, entre les deux roues. */
const steamer = (): Rig => {
  const b = new Rig(5204);
  const plan = (f: number): number => 0.205 * (1 - Math.max(0, (0.2 - f) / 0.2) ** 2.4 * 0.5) * (1 - Math.max(0, (f - 0.66) / 0.34) ** 2.2) + 0.004;
  const top = (f: number): number => 0.2 + 0.2 * (f - 0.38) ** 2 + 0.07 * Math.max(0, f - 0.75);
  const side: Side = (f, v) => [plan(f) * Math.sin(Math.min(1, 0.08 + v * 1.1) * Math.PI / 2) ** 0.55, lerp(-0.19 + 0.1 * Math.max(0, (0.12 - f) / 0.12) ** 2, top(f), v), -1.0 + f * 1.93 + 0.12 * v * f ** 6 - 0.06 * v * (1 - f) ** 8];
  const y = 0.155;
  const at = (z: number): number => (z + 1) / 1.96;
  b.joint('hull', [0, 0, 0], () => {
    shell(b, side, 16, [
      { to: 0.52, paint: paint(b, '#a8432f', 0) }, { to: 0.57, paint: paint(b, '#f4ecd9', 0.1) }, { to: 0.86, paint: paint(b, '#33383f') }, { to: 0.96, paint: paint(b, WHITE) }, { to: 1, paint: paint(b, '#33383f') },
    ]);
    b.use('#8d5a35', { vary: 0.03, snow: 0.5 });
    strip(b, side, 1, 0.0115, 15);
    deck(b, side, () => y, [0.02, 0.985], 12, 8, DECK, '#e8e0cf');
    // L'étrave dorée, le beaupré court.
    b.use(BRASS, { glow: 1, vary: 0.02, snow: 0 });
    if (!far()) both((s) => b.tube([0.9, 0.94, 0.985].map((f): Vec3 => { const p = side(f, 0.78 + (f - 0.9) * 1.6); return [s * (p[0] + 0.004), p[1], p[2]]; }), [0.003, 0.008, 0.004], 4));
    pole(b, [0, 0.28, 0.98], [0, 0.38, 1.13], 0.0135, '#8a5f38', { around: 6, bend: 0 });
    if (!far()) both((s) => { for (const z of [-0.82, -0.7, 0.5, 0.63]) { const p = side(at(z), 0.72); b.use(BRASS, { snow: 0 }).move(s * (p[0] + 0.002), p[1], p[2], () => b.roll(-s * Math.PI / 2, () => b.lathe([[0.019, 0], [0.017, 0.006], [0, 0.0065]], 7))); } });

    // Les tambours : une arche peinte, des rayons à claire-voie, un moyeu de laiton. On voit la roue au travers.
    const [hubY, hubZ, R, X]: number[] = [0.155, -0.14, 0.262, 0.405];
    both((s) => {
      block(b, '#8d5a35', [s * 0.3, 0.135, hubZ], [0.22, 0.02, 0.72], { taper: 0.98 });
      const arc = (a: number, r: number, x: number): Vec3 => [s * x, hubY + Math.sin(a) * r, hubZ + Math.cos(a) * r];
      for (const [k, tone] of ['#e9dcc0', '#fff8ea', '#e9dcc0', '#fff8ea'].entries()) {
        b.use(tone, { vary: 0.01, snow: 0.6 });
        skin(b, (u, v) => arc(u * Math.PI, R, lerp(0.2, X, (k + v) / 4)), steps(cut(12, 7)), [0, 1], s > 0);
      }
      b.use('#c9c2b2', { vary: 0.01, snow: 0 });
      if (!far()) skin(b, (u, v) => arc(u * Math.PI, R - 0.012, lerp(0.2, X, v)), steps(9), [0, 1], s < 0, 0.7);
      // La face : un croissant à la couleur du joueur, bordé de clair.
      const flat = (r0: number, r1: number, x: number, n: number): void => { skin(b, (u, v) => arc(u * Math.PI, lerp(r0, r1, v), x), steps(n), [0, 1], s < 0); };
      b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 }); flat(0.165, R, X, cut(14, 8));
      b.use('#fff1d6', { vary: 0.01, snow: 0.2 }).tube(steps(cut(12, 7)).map((u) => arc(u * Math.PI, R, X)), 0.012, 4);
      if (!far()) for (let k = 0; k < 9; k++) {
        const a = ((k + 0.5) / 9) * Math.PI;
        const slat = [[a - 0.09, 0.05], [a + 0.09, 0.05], [a + 0.1, 0.17], [a - 0.1, 0.17]].map(([q, r]) => arc(q, r, X - 0.004));
        b.use('#f3eee2', { vary: 0.02, snow: 0.1 }).face(s > 0 ? [...slat].reverse() : slat);
        // Des étoiles de laiton sur le croissant.
        if (k % 2 === 0) b.use(BRASS, { glow: 1, snow: 0 }).move(...arc(a, 0.215, X), () => b.roll(-s * Math.PI / 2, () => b.lathe([[0.016, 0], [0.011, 0.007], [0, 0.009]], 6)));
      }
      b.use(BRASS, { glow: 1, vary: 0.02, snow: 0 }).move(...arc(0, 0, X - 0.006), () => b.roll(-s * Math.PI / 2, () => b.lathe([[0.052, 0], [0.045, 0.014], [0.018, 0.024], [0, 0.025]], 9)));
      b.joint('wheel', [s * 0.31, hubY, hubZ], () => {
        for (let k = 0; k < 10; k++) b.move(s * 0.31, hubY, hubZ, () => b.pitch((k / 10) * TAU, () => {
          b.use(k % 2 ? '#c8452f' : '#d9573c', { vary: 0.03, snow: 0 }).move(0, 0.2, 0, () => b.box(0.15, 0.075, 0.012, { bevel: 0, middle: true }));
          if (!far()) b.use('#4a4f56', { vary: 0.02, snow: 0 }).move(0, 0.1, 0, () => b.box(0.014, 0.2, 0.014, { bevel: 0, middle: true }));
        }));
        if (!far()) for (const x of [-0.05, 0.05]) b.move(s * 0.31 + x, hubY, hubZ, () => b.roll(Math.PI / 2, () => b.use('#4a4f56', { snow: 0 }).lathe([[0.158, -0.005], [0.174, -0.005], [0.174, 0.005], [0.158, 0.005], [0.158, -0.005]], 12, { smooth: false })));
      }, 0.2);
    });

    // La machine : l'arbre, sa manivelle, la bielle, le balancier sur son chevalet, le cylindre.
    const [bx, by, bz]: Vec3 = [0, 0.78, 0.03];
    block(b, '#7a4a30', [0, y, 0.02], [0.17, 0.035, 0.56]);
    b.use(CHROME, { vary: 0.02, snow: 0 }).tube([[-0.21, hubY + 0.03, hubZ], [0.21, hubY + 0.03, hubZ]], 0.013, 6);
    b.use('#3f6b58', { vary: 0.02, snow: 0.4 });
    both((s) => {
      b.tube([[s * 0.07, y + 0.03, bz - 0.13], [s * 0.034, by, bz]], [0.014, 0.011], 5);
      b.tube([[s * 0.07, y + 0.03, bz + 0.13], [s * 0.034, by, bz]], [0.014, 0.011], 5);
      if (!far()) b.tube([[s * 0.056, y + 0.24, bz - 0.09], [s * 0.056, y + 0.24, bz + 0.09]], 0.008, 4);
    });
    b.use(BRASS, { glow: 1, snow: 0 }).tube([[-0.05, by, bz], [0.05, by, bz]], 0.018, 7);
    const pin: Vec3 = [0, hubY + 0.03 + 0.07, hubZ];
    const end: Vec3 = [0, by, bz - 0.2];
    const top2: Vec3 = [0, by, bz + 0.2];
    b.joint('crank', [0, hubY + 0.03, hubZ], () => {
      b.use(CHROME, { vary: 0.02, snow: 0 });
      for (const x of far() ? [0.016] : [-0.016, 0.016]) b.move(x, hubY + 0.055, hubZ, () => b.box(0.011, 0.11, 0.034, { bevel: 0, middle: true }));
      b.tube([[-0.024, pin[1], hubZ], [0.024, pin[1], hubZ]], 0.01, 5);
    }, 0.2);
    b.joint('rod', pin, () => {
      b.use(CHROME, { vary: 0.02, snow: 0.1 }).tube([pin, along(pin, end, 0.5), end], [0.009, 0.013, 0.009], 6);
      b.joint('hold', end, () => bead(b, end, 0.018, BRASS, { glow: 1 }));
    });
    b.joint('beam', [bx, by, bz], () => {
      const rhomb: Vec3[] = [[0, by - 0.013, bz - 0.215], [0, by - 0.05, bz], [0, by - 0.013, bz + 0.215], [0, by + 0.013, bz + 0.215], [0, by + 0.05, bz], [0, by + 0.013, bz - 0.215]];
      b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.4 });
      for (const s of [-1, 1]) { const face = rhomb.map(([, h, z]): Vec3 => [s * 0.012, h, z]); b.face(s > 0 ? [...face].reverse() : face); }
      b.use(BRASS, { glow: 1, vary: 0.02, snow: 0.3 }).tube([...rhomb, rhomb[0]], 0.012, 4);
    });
    b.use('#3f6b58', { vary: 0.02, snow: 0.3 }).move(0, y + 0.03, bz + 0.2, () => b.lathe([[0.05, 0], [0.05, 0.19], [0.036, 0.2], [0, 0.204]], 9));
    if (!far()) { b.use(BRASS, { glow: 1, snow: 0 }); for (const h of [0.03, 0.1, 0.17]) b.move(0, y + 0.03 + h, bz + 0.2, () => b.lathe([[0.05, 0], [0.054, 0.004], [0.05, 0.014]], 9)); }
    b.joint('piston', top2, () => {
      b.use(CHROME, { vary: 0.02, snow: 0 }).tube([[0, by - 0.5, top2[2]], top2], 0.009, 5);
      b.use(BRASS, { snow: 0 }).tube([[-0.026, by, top2[2]], [0.026, by, top2[2]]], 0.012, 5);
    });

    // La cheminée, haute, une bande à la couleur du joueur, une couronne évasée.
    const stackZ = 0.36;
    b.use('#8d5a35', { snow: 0.3 }).move(0, y, stackZ, () => b.lathe([[0.085, 0], [0.085, 0.05], [0.062, 0.075]], 10));
    b.joint('stack', [0, y + 0.07, stackZ], () => {
      const drum = (from: number, to: number, r: number, color: string, tint = 0): void => void b.use(color, { tint, vary: 0.01, snow: 0.2 }).move(0, y + from, stackZ, () => b.lathe([[r, 0], [r, to - from]], 11));
      drum(0.07, 0.56, 0.054, '#30343a');
      drum(0.56, 0.74, 0.0555, WHITE, 1);
      drum(0.74, 0.9, 0.054, '#30343a');
      b.use('#30343a', { snow: 0.2 }).move(0, y + 0.9, stackZ, () => b.lathe([[0.054, 0], [0.064, 0.03], [0.08, 0.065], [0.07, 0.066], [0.045, 0.03], [0, 0.028]], 11));
      if (!far()) { b.use(BRASS, { glow: 1, snow: 0 }); for (const h of [0.55, 0.74]) b.move(0, y + h, stackZ, () => b.lathe([[0.055, 0], [0.06, 0.004], [0.055, 0.014]], 11)); }
      // Le sifflet et son tuyau.
      if (!far()) { b.use(BRASS, { glow: 1, snow: 0 }).tube([[0, y + 0.2, stackZ + 0.06], [0, y + 0.66, stackZ + 0.066]], 0.0065, 4); b.move(0, y + 0.66, stackZ + 0.066, () => b.lathe([[0.013, 0], [0.013, 0.036], [0, 0.044]], 6)); }
    }, 0.9);
    if (!far()) for (const [x, z] of [[-0.17, 0.2], [0.17, 0.2], [-0.15, 0.56], [0.15, 0.56]]) line(b, [[x, 0.21, z], [0, y + 0.82, stackZ]], 0.0035, '#4a4f56');

    // La timonerie, sa passerelle ouverte, et le capitaine à la roue.
    const [hz, floor]: number[] = [0.6, y + 0.155];
    cabin(b, [0, y, hz], [0.2, 0.14, 0.2], { roof: '#c79b62', side: 2, front: 2, over: 0.03 });
    rail(b, [[-0.12, floor, hz - 0.12], [-0.12, floor, hz + 0.12], [0.12, floor, hz + 0.12], [0.12, floor, hz - 0.12]], 0.085, '#f3eee2', 0.0055);
    b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.2 });
    if (!far()) { const cloth2: Vec3[] = [[-0.115, floor + 0.012, hz + 0.124], [0.115, floor + 0.012, hz + 0.124], [0.115, floor + 0.075, hz + 0.124], [-0.115, floor + 0.075, hz + 0.124]]; b.face(cloth2); }
    const helm: Vec3 = [0, floor + 0.115, hz + 0.05];
    pole(b, [0, floor, helm[2] + 0.015], [0, floor + 0.11, helm[2] + 0.015], 0.012, '#6b4429', { around: 5, bend: 0, tip: 'none' });
    b.use('#8d5a35', { vary: 0.03, snow: 0.1 }).move(...helm, () => b.pitch(Math.PI / 2 - 0.2, () => {
      b.lathe([[0.038, -0.006], [0.049, -0.006], [0.049, 0.006], [0.038, 0.006], [0.038, -0.006]], 10, { smooth: false });
      if (!far()) for (let k = 0; k < 3; k++) b.turn((k / 3) * Math.PI, () => b.box(0.118, 0.009, 0.009, { bevel: 0, middle: true }));
    }));
    someone(b, 'crew', [0, floor + 0.092, hz - 0.055], { s: 0.37, fine: true, coat: '#2f4468', hair: '#c9c3b9', beard: '#e3ddd2', hat: 'captain', hue: WHITE, legs: '#2b2f38' }, 0, 0.1, [
      { side: 1, hand: [0.047, floor + 0.125, hz + 0.035] }, { side: -1, hand: [-0.047, floor + 0.125, hz + 0.035] },
    ]);
    someone(b, 'crew', [0.075, y + 0.092, -0.89], { s: 0.36, coat: '#efe6d3', hair: '#8a4b2a', hat: 'sailor', hue: '#ffffff', legs: '#3b5a82' }, 0, 0.6, [
      { side: 1, hand: [0.128, y + 0.1, -0.86] }, { side: -1, hand: [0.02, y + 0.12, -0.85] },
    ]);

    // Le rouf arrière, ses hublots, ses bancs, une chaloupe de chaque bord.
    cabin(b, [0, y, -0.52], [0.19, 0.12, 0.26], { roof: '#8c8f96', side: 3, front: 0, back: 2 });
    both((s) => boat(b, [s * 0.075, y + 0.155, -0.52], 0.24, '#f3eee2', s > 0 ? '#c9b48a' : '#c9b48a', -s));
    for (const [x, z, k] of [[-0.13, 0.4, 1], [0.13, 0.4, 1], [0, -0.52, 0.8]] as const) cowl(b, [x, k === 1 ? y : y + 0.14, z], k);

    // La cargaison : des caisses et des barriques devant, des colis derrière.
    const things: ReadonlyArray<readonly [Vec3, Paint]> = [
      [[-0.02, y, 0.79], () => chest(b, -0.015, y, 0.79, 0.115, 0.06)],
      [[0.13, y, 0.18], () => chest(b, 0.135, y, 0.17, 0.095, -0.08, '#c08a4a')],
      [[-0.09, y, -0.76], () => chest(b, -0.09, y, -0.76, 0.12, 0.05, '#a8743f')],
      [[0.06, y, -0.73], () => keg(b, 0.07, y, -0.73, 0.047, 0.115)],
      [[-0.13, y, 0.18], () => keg(b, -0.135, y, 0.17, 0.044, 0.105, '#a8743f')],
      [[-0.01, y + 0.115, 0.79], () => pack(b, -0.012, y + 0.115, 0.79, 0.3, [0.1, 0.06, 0.08], '#e2c48c')],
      [[-0.08, y, -0.89], () => keg(b, -0.075, y, -0.89, 0.047, 0.11, '#8c4a30')],
      [[-0.09, y + 0.12, -0.76], () => pack(b, -0.09, y + 0.12, -0.76, 0.2, [0.1, 0.06, 0.1], '#cfd6c4')],
    ];
    things.forEach(([p, draw], k) => load(b, p, k / things.length, draw));

    // Un mât de misaine, ses étais ; les feux, le pavillon.
    pole(b, [0, y, 0.71], [0, 0.9, 0.7], 0.013, '#c79b62', { around: 6, bend: 0 });
    line(b, [[0, 0.37, 1.12], [0, 0.88, 0.7], [0, 0.93, stackZ + 0.05]], 0.004, '#4a4f56');
    b.joint('blink', [0, 0.93, 0.7], () => void glow(b, '#fff0c0', 3).move(0, 0.93, 0.7, () => b.ball(0.018, 0.022, 0.018, { detail: 0 })), 1);
    hung(b, [0, 0.36, 1.1], 0.85, BRASS);
    pole(b, [0, 0.24, -1.03], [0, 0.6, -1.09], 0.009, '#c79b62', { around: 5, bend: 0 });
    b.use(BRASS, { glow: 1, snow: 0 }).move(0, 0.61, -1.09, () => b.ball(0.014, 0.014, 0.014, { detail: 0 }));
    streamer(b, [0, 0.52, -1.08], 0.28, [0.16, 0.15], 3, 0.3, (k) => (k === 1 ? cream(b, 0) : team(b, 0)));
    const rudderZ = side(0, 0.4)[2];
    b.joint('rudder', [0, 0, rudderZ], () => void block(b, '#7c3a2b', [0, -0.17, rudderZ - 0.055], [0.022, 0.32, 0.1], { snow: 0 }), 1);
  });
  return b;
};

/** Un conteneur nervuré, posé en long. */
function container(b: Builder, [x, y, z]: Vec3, [w, h, d]: Vec3, color: string, tint = 0): void {
  const stuff = { vary: 0.015, snow: 0.6, tint };
  b.use(color, stuff).move(x, y, z, () => b.box(w * 0.96, h * 0.97, d * 0.98, { bevel: 0 }));
  if (far()) return;
  both((s) => { for (let k = 0; k < 5; k++) b.use(color, stuff).move(x + s * w * 0.48, y + h * 0.5, z + d * ((k + 0.5) / 5 - 0.5), () => b.box(0.01, h * 0.8, d * 0.09, { bevel: 0, middle: true })); });
  const frame = { vary: 0.01, snow: 0.6, tint };
  for (const h0 of [0, 0.93]) b.use(color, frame).move(x, y + h * h0, z, () => b.box(w, h * 0.07, d, { bevel: 0 }));
  // Les portes, côté poupe.
  b.use('#e9edf0', { vary: 0, snow: 0 });
  for (const q of [-0.12, 0.12]) b.move(x + q * w, y + h * 0.5, z - d * 0.5, () => b.box(0.005, h * 0.8, 0.008, { bevel: 0, middle: true }));
}

/** Atome : un petit cargo côtier. Coque rouge et noire, passerelle blanche à l'arrière, mât de charge au milieu. */
const coaster = (): Rig => {
  const b = new Rig(5205);
  const plan = (f: number): number => 0.235 * (1 - Math.max(0, (0.22 - f) / 0.22) ** 2.6 * 0.5) * (1 - Math.max(0, (f - 0.68) / 0.32) ** 2.2) + 0.004;
  const ease = (a: number, c: number, f: number): number => { const t = Math.min(1, Math.max(0, (f - a) / (c - a))); return t * t * (3 - 2 * t); };
  const top = (f: number): number => 0.175 + 0.105 * ease(0.8, 0.85, f) + 0.05 * Math.max(0, f - 0.85) + 0.06 * (1 - ease(0.26, 0.31, f));
  const side: Side = (f, v) => [plan(f) * Math.sin(Math.min(1, 0.12 + v * 1.12) * Math.PI / 2) ** 0.45, lerp(-0.23 + 0.17 * Math.max(0, (0.14 - f) / 0.14) ** 1.5, top(f), v), -1.17 + f * 2.24 + 0.13 * v * f ** 7 - 0.03 * v * (1 - f) ** 9];
  const fs = [0, 0.04, 0.1, 0.18, 0.26, 0.31, 0.42, 0.55, 0.68, 0.76, 0.8, 0.825, 0.85, 0.9, 0.95, 1];
  const line2 = (y: number) => (f: number): number => level(side, f, y);
  /** Une bande de coque entre deux hauteurs. */
  const belt = (lo: (f: number) => number, hi: (f: number) => number, dress: Paint, lift = 0): void => both((s) => {
    dress();
    skin(b, (u, v) => { const p = side(u, lerp(lo(u), hi(u), v)); return [s * (p[0] + lift), p[1], p[2]]; }, far() ? fs.filter((_, k) => k % 2 === 1 || k === 0 || k === fs.length - 1) : fs, far() ? [0, 1] : [0, 0.5, 1], s > 0);
  });
  b.joint('hull', [0, 0, 0], () => {
    belt(() => 0, line2(0.035), paint(b, '#b5362b', 0));
    belt(line2(0.035), line2(0.052), paint(b, '#f6f1e6', 0));
    belt(line2(0.052), (f) => level(side, f, top(f) - 0.045), paint(b, '#2b2f36'));
    belt((f) => level(side, f, top(f) - 0.045), () => 1, paint(b, WHITE));
    { // Le tableau arrondi, de la quille au pont.
      const dress: ReadonlyArray<readonly [number, number, Paint]> = [[0, line2(0.035)(0), paint(b, '#b5362b', 0)], [line2(0.035)(0), line2(0.052)(0), paint(b, '#f6f1e6', 0)], [line2(0.052)(0), level(side, 0, top(0) - 0.045), paint(b, '#2b2f36')], [level(side, 0, top(0) - 0.045), 1, paint(b, WHITE)]];
      for (const [lo, hi, use] of dress) { const [p, q] = [side(0, lo), side(0, hi)]; use(); b.face([p, [-p[0], p[1], p[2]], [-q[0], q[1], q[2]], q]); }
    }
    b.use('#e9edf0', { vary: 0.01, snow: 0.4 });
    both((s) => b.tube((far() ? fs.filter((_, k) => k % 2 === 1) : fs).map((f): Vec3 => { const p = side(f, 1); return [s * p[0], p[1], p[2]]; }), 0.009, 4));
    const [yMid, yAft, yFore] = [0.135, 0.2, 0.25];
    const flat = (f: number, h: number): readonly [number, number, number] => { const p = side(f, Math.min(1, level(side, f, h))); return [p[0] - 0.006, h, p[2]]; };
    const metal = ['#7f9a8c', '#87a293'] as const;
    planking(b, steps(cut(4, 2), 0.294, 0.816).map((f) => flat(f, yMid)), 4, metal);
    planking(b, [0, 0.04, 0.1, 0.18, 0.295].map((f) => flat(f, yAft)), 4, metal);
    planking(b, [0.815, 0.86, 0.9, 0.95, 0.99].map((f) => flat(f, yFore)), 4, metal);
    both((s) => { b.use('#cfd8d2', { vary: 0.01, snow: 0.1 }); skin(b, (u, v) => { const f = lerp(0.305, 0.81, u); const p = side(f, lerp(level(side, f, yMid), 1, v)); return [s * (p[0] - 0.012), p[1], p[2]]; }, steps(cut(5, 2)), [0, 1], s < 0, 0.86); });
    const step = (f: number, low: number, high: number, s: number): void => { const [w, , z] = flat(f, high); const q: Vec3[] = [[-w, low, z], [w, low, z], [w, high, z], [-w, high, z]]; b.use('#f3f2ec', { vary: 0.01, snow: 0.1 }).face(s > 0 ? q : q.reverse()); };
    step(0.295, yMid, yAft, 1);
    step(0.815, yMid, yFore, -1);
    // Hublots, écubiers et ancres.
    if (!far()) both((s) => {
      for (const z of [-0.98, -0.86, -0.74, -0.62, 0.83, 0.93]) { const f = (z + 1.17) / 2.27; const p = side(f, level(side, f, z > 0 ? 0.17 : 0.13)); b.use('#c9d3da', { vary: 0, snow: 0 }).move(s * (p[0] + 0.001), p[1], p[2], () => b.roll(-s * Math.PI / 2, () => { b.lathe([[0.018, 0], [0.018, 0.005], [0.012, 0.006]], 7); glow(b, LAMP, 1).lathe([[0.012, 0.005], [0, 0.0055]], 6); })); }
      const p = side(0.915, 0.72);
      b.use('#565a60', { vary: 0.02, snow: 0 }).tube([[s * (p[0] + 0.012), p[1] + 0.03, p[2]], [s * (p[0] + 0.012), p[1] - 0.045, p[2]]], 0.0085, 4);
      b.tube([[s * (p[0] + 0.014), p[1] - 0.012, p[2] - 0.034], [s * (p[0] + 0.012), p[1] - 0.05, p[2]], [s * (p[0] + 0.014), p[1] - 0.012, p[2] + 0.034]], [0.004, 0.01, 0.004], 4);
    });

    // Le château : trois étages blancs, la passerelle vitrée, les ailerons.
    const zB = -0.72;
    cabin(b, [0, yAft, zB], [0.33, 0.12, 0.42], { wall: '#f7f5ee', roof: '#dfe3df', side: 4, front: 3, back: 2, over: 0.012 });
    cabin(b, [0, yAft + 0.138, zB + 0.03], [0.27, 0.1, 0.3], { wall: '#f7f5ee', roof: '#dfe3df', side: 3, front: 0, back: 0, over: 0.02 });
    const [yW, zW]: number[] = [yAft + 0.256, zB + 0.1];
    block(b, '#f7f5ee', [0, yW, zW], [0.25, 0.045, 0.15], { snow: 0.1, vary: 0.01 });
    glow(b, '#ffdf9a', 1).move(0, yW + 0.045, zW, () => b.box(0.238, 0.052, 0.138, { bevel: 0 }));
    if (!far()) { b.use('#f7f5ee', { vary: 0, snow: 0 }); for (const x of [-0.12, -0.06, 0, 0.06, 0.12]) b.move(x, yW + 0.045, zW + 0.07, () => b.box(0.011, 0.052, 0.012, { bevel: 0 })); both((s) => { for (const z of [-0.066, 0]) b.move(s * 0.12, yW + 0.045, zW + z, () => b.box(0.012, 0.052, 0.011, { bevel: 0 })); }); }
    block(b, WHITE, [0, yW + 0.097, zW + 0.004], [0.29, 0.02, 0.19], { tint: 1, snow: 0.7, vary: 0.01, bevel: 0.006 });
    both((s) => {
      block(b, '#dfe3df', [s * 0.18, yW - 0.008, zW], [0.12, 0.012, 0.11], { snow: 0.4 });
      rail(b, [[s * 0.125, yW, zW + 0.052], [s * 0.235, yW, zW + 0.052], [s * 0.235, yW, zW - 0.052], [s * 0.125, yW, zW - 0.052]], 0.052, '#f7f5ee', 0.005);
      rail(b, steps(cut(4, 1), 0.02, 0.27).map((f): Vec3 => { const p = side(f, 1); return [s * (p[0] - 0.006), p[1], p[2]]; }), 0.055, '#e9edf0', 0.0045);
      rail(b, steps(cut(3, 1), 0.86, 0.985).map((f): Vec3 => { const p = side(f, 1); return [s * (p[0] - 0.004), p[1], p[2]]; }), 0.05, '#e9edf0', 0.0045);
      boat(b, [s * 0.175, yAft + 0.17, zB - 0.06], 0.22, '#f08a3c', '#f6f1e6', s);
    });
    // La cheminée, sa bande claire, sa coiffe noire : elle penche un peu, comme on aimait alors.
    const [yF, zF]: number[] = [yAft + 0.25, zB - 0.09];
    b.joint('stack', [0, yF, zF], () => {
      const oval = (from: number, to: number, color: string, tint = 0, r = 1): void => void b.use(color, { tint, vary: 0.01, snow: 0.3 }).move(0, yF, zF, () => b.size(0.8, 1, 1.15, () => b.move(0, 0, -from * 0.12, () => b.lathe([[0.076 * r, from], [0.073 * r, to]], 11))));
      oval(0, 0.06, WHITE, 1); oval(0.06, 0.1, '#fdf6e6', 0, 1.02); oval(0.1, 0.18, WHITE, 1); oval(0.18, 0.225, '#2b2f36', 0, 1.06);
      b.use('#15171a', { snow: 0, vary: 0 }).move(0, yF + 0.224, zF - 0.026, () => b.size(0.8, 1, 1.15, () => b.lathe([[0.078, 0], [0, 0.001]], 11)));
    }, 0.225);
    // Le mât de la passerelle : radar qui tourne, feu à éclats, antennes.
    const mast: Vec3 = [0, yW + 0.115, zW - 0.01];
    pole(b, mast, [0, yW + 0.33, zW - 0.02], 0.0095, '#f7f5ee', { around: 6, bend: 0, tip: 'none' });
    block(b, '#f7f5ee', [0, yW + 0.205, zW + 0.018], [0.05, 0.01, 0.07], { snow: 0.3 });
    b.joint('radar', [0, yW + 0.222, zW + 0.03], () => {
      block(b, '#c9d3da', [0, yW + 0.215, zW + 0.03], [0.022, 0.02, 0.022], { snow: 0 });
      block(b, '#fdf6e6', [0, yW + 0.244, zW + 0.03], [0.17, 0.026, 0.016], { middle: true, snow: 0.2, vary: 0 });
      block(b, WHITE, [0, yW + 0.244, zW + 0.019], [0.12, 0.018, 0.012], { middle: true, snow: 0.2, tint: 1 });
    }, 0.85);
    b.joint('blink', [0, yW + 0.345, zW - 0.02], () => void glow(b, '#ff5a3c', 3).move(0, yW + 0.345, zW - 0.02, () => b.ball(0.017, 0.02, 0.017, { detail: 0 })), 0, 0);
    if (!far()) for (const [x, h] of [[-0.1, 0.17], [0.1, 0.13]]) b.use('#e9edf0', { snow: 0 }).tube([[x, yW + 0.11, zW - 0.05], [x * 1.1, yW + 0.11 + h, zW - 0.08]], [0.0035, 0.002], 3);
    // Feux de route : rouge à bâbord, vert à tribord.
    b.joint('blink', [0.236, yW + 0.03, zW + 0.056], () => void glow(b, '#ff4a3a', 3).move(0.236, yW + 0.03, zW + 0.056, () => b.ball(0.013, 0.013, 0.013, { detail: 0 })), 1, 0);
    b.joint('blink', [-0.236, yW + 0.03, zW + 0.056], () => void glow(b, '#4ae07a', 3).move(-0.236, yW + 0.03, zW + 0.056, () => b.ball(0.013, 0.013, 0.013, { detail: 0 })), 1, 0.5);

    // La cale : son hiloire, et des conteneurs sur deux rangs, deux étages.
    const [h0, h1, yH]: number[] = [-0.4, 0.5, 0.165];
    block(b, '#c9a23c', [0, yMid, (h0 + h1) / 2], [0.33, 0.03, h1 - h0], { snow: 0.2 });
    block(b, '#5b6a63', [0, yMid + 0.028, (h0 + h1) / 2], [0.31, 0.006, h1 - h0 - 0.02], { snow: 0.5 });
    const [w, h, d]: Vec3 = [0.148, 0.118, 0.205];
    const hues: ReadonlyArray<readonly [string, number]> = [[WHITE, 1], ['#3f8f8a', 0], ['#e0a03c', 0], [WHITE, 1], ['#f2ead6', 0], [WHITE, 1], ['#4a6fa5', 0], ['#c95f3a', 0]];
    const slots: Vec3[] = [];
    for (const z of [0.375, 0.155, -0.065, -0.285]) for (const s of [1, -1]) slots.push([s * 0.078, yH, z]);
    const upper: Vec3[] = [[0.078, yH + h, 0.155], [-0.078, yH + h, 0.155], [-0.078, yH + h, -0.065], [0.078, yH + h, -0.285]];
    const uhues: ReadonlyArray<readonly [string, number]> = [['#f2ead6', 0], ['#e0a03c', 0], [WHITE, 1], ['#3f8f8a', 0]];
    const all = [...slots.map((p, k) => [p, hues[k]] as const), ...upper.map((p, k) => [p, uhues[k]] as const)];
    all.forEach(([p, [c, t]], k) => load(b, p, (k / all.length) * 0.98, () => container(b, p, [w, h, d], c, t)));

    // Le mât de charge, entre la cale et le gaillard : sa flèche dort au-dessus de la cale.
    const zM = 0.585;
    both((s) => pole(b, [s * 0.055, yMid, zM], [s * 0.02, 0.86, zM], 0.0125, '#e0a03c', { around: 6, bend: 0, tip: 'none' }));
    block(b, '#e0a03c', [0, 0.84, zM], [0.085, 0.03, 0.03], { middle: true });
    if (!far()) for (const h2 of [0.36, 0.6]) block(b, '#e0a03c', [0, h2, zM], [0.09, 0.014, 0.014], { middle: true });
    b.joint('blink', [0, 0.885, zM], () => void glow(b, '#fff0c0', 3).move(0, 0.885, zM, () => b.ball(0.016, 0.02, 0.016, { detail: 0 })), 1, 0.3);
    line(b, [[0, 0.84, zM], [0, 0.35, 1.13]], 0.0038, '#565a60');
    const [root, tip]: Vec3[] = [[0, 0.42, zM - 0.02], [0, 0.7, 0.05]];
    b.joint('jib', [0, 0.42, zM], () => {
      b.use('#f2ead6', { vary: 0.01, snow: 0.5 }).tube([root, along(root, tip, 0.5), tip], [0.011, 0.0135, 0.009], 6);
      line(b, [[0, 0.83, zM - 0.012], tip], 0.0035, '#565a60');
      bead(b, tip, 0.017, '#c95f3a');
      b.joint('cord', tip, () => {
        const low: Vec3 = [tip[0], tip[1] - 0.12, tip[2]];
        line(b, [tip, low], 0.0035, '#565a60');
      }, 0.12, 0.26);
      const low: Vec3 = [tip[0], tip[1] - 0.12, tip[2]];
      b.joint('hook', low, () => {
        bead(b, [low[0], low[1] - 0.008, low[2]], 0.016, '#c95f3a');
        b.joint('parcel', low, () => chest(b, low[0], low[1] - 0.125, low[2], 0.11, 0.2));
      }, 0.26);
    }, 0.16, -0.24);

    // Le gaillard : guindeau, manches à air, et un marin. Le capitaine est sur l'aileron.
    if (!far()) b.use('#565a60', { vary: 0.02, snow: 0.3 }).move(0, yFore + 0.03, 0.8, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.07], [0.032, -0.068], [0.032, -0.03], [0.018, -0.028], [0.018, 0.028], [0.032, 0.03], [0.032, 0.068], [0, 0.07]], 8)));
    both((s) => cowl(b, [s * 0.11, yMid, 0.6], 1.05, '#f2ead6'));
    someone(b, 'crew', [0.195, yW + 0.088, zW - 0.012], { s: 0.33, fine: true, coat: '#28344f', hair: '#6b4326', beard: '#6b4326', hat: 'captain', hue: '#ffffff', legs: '#28344f' }, 0, 0.15, [
      { side: 1, hand: [0.236, yW + 0.075, zW + 0.036] }, { side: -1, hand: [0.156, yW + 0.075, zW + 0.03] },
    ]);
    someone(b, 'crew', [-0.045, yFore + 0.088, 0.885], { s: 0.34, coat: '#f0a03c', hair: '#3a2a22', hat: 'knit', hue: WHITE, legs: '#3b4f6b' }, 0, 0.55, [
      { side: 1, hand: [0.0, yFore + 0.115, 0.925] }, { side: -1, hand: [-0.088, yFore + 0.1, 0.92] },
    ]);

    // Les pavillons, l'hélice, le safran.
    const zS = side(0, 1)[2];
    pole(b, [0, yAft + 0.03, zS + 0.02], [0, yAft + 0.33, zS - 0.04], 0.0075, '#f7f5ee', { around: 5, bend: 0 });
    streamer(b, [0, yAft + 0.255, zS - 0.028], 0.26, [0.14, 0.135], 3, 0.35, (k) => (k === 1 ? cream(b, 0) : team(b, 0)));
    b.joint('screw', [0, -0.13, -1.085], () => {
      b.use(BRASS, { vary: 0.02, snow: 0 });
      for (let k = 0; k < 4; k++) b.move(0, -0.13, -1.085, () => b.roll((k / 4) * TAU, () => b.move(0, 0.045, 0, () => b.turn(0.6, () => b.box(0.045, 0.075, 0.008, { bevel: 0, middle: true })))));
      b.move(0, -0.13, -1.085, () => b.pitch(-Math.PI / 2, () => b.lathe([[0.018, -0.02], [0.018, 0.015], [0, 0.035]], 6)));
    });
    b.joint('rudder', [0, 0, -1.13], () => void block(b, '#b5362b', [0, -0.21, -1.175], [0.02, 0.2, 0.09], { snow: 0 }), 1);
  });
  return b;
};

/** Une aile, un aileron : `span` donne à chaque `u` son milieu, sa corde (le long de z), son épaisseur, et vers où est le dessus. */
type Section = { at: Vec3; chord: number; thick: number; up: Vec3 };
function vane(b: Builder, span: (u: number) => Section, n: number, back = false, m = 8): void {
  const at: Spot = (u, v) => {
    const { at: p, chord, thick, up } = span(u);
    const a = v * TAU;
    // Le bord d'attaque est rond, le bord de fuite s'effile.
    const [z, y] = [Math.cos(a) * chord * 0.5, Math.sin(a) * thick * 0.5 * (0.75 + 0.25 * Math.cos(a))];
    return [p[0] + up[0] * y, p[1] + up[1] * y, p[2] + z + up[2] * y];
  };
  skin(b, at, steps(cut(n, Math.ceil(n * 0.5))), steps(cut(m, 5)), back);
}
const CERAMIC = '#f5f7fb';
const PEARL = '#cfd9e6';
const LIGHT = '#7fe9ff';

/** Étoiles : un voilier de céramique et de lumière. Il se lève sur ses foils quand il file, et se repose sur l'eau à l'arrêt. */
const glider = (): Rig => {
  const b = new Rig(5206);
  const plan = (f: number): number => 0.15 * (1 - Math.max(0, (0.3 - f) / 0.3) ** 2.4 * 0.42) * (1 - Math.max(0, (f - 0.42) / 0.58) ** 2.1) + 0.004;
  const top = (f: number): number => 0.15 + 0.05 * (1 - f) ** 3 - 0.03 * Math.max(0, f - 0.6);
  // L'étrave est renversée : elle perce la vague au lieu de la gravir.
  const side: Side = (f, v) => [plan(f) * Math.sin((0.04 + 0.86 * v) * Math.PI) ** 0.6 * (1 - 0.18 * Math.max(0, v - 0.6)), lerp(-0.115 + 0.05 * Math.max(0, 0.2 - f) * 5 * (0.2 - f), top(f), v), -0.98 + f * 2.06 - 0.13 * v * f ** 7 - 0.05 * v * (1 - f) ** 7];
  const roof = (f: number): number => top(f) + 0.035 * Math.sin(Math.min(1, f * 1.02 + 0.02) * Math.PI) ** 0.6;
  b.joint('hull', [0, 0, 0], () => {
    shell(b, side, 18, [
      { to: 0.36, paint: paint(b, PEARL, 0) }, { to: 0.62, paint: paint(b, CERAMIC, 0) }, { to: 0.7, paint: () => void glow(b, LIGHT, 2) }, { to: 0.9, paint: paint(b, WHITE) }, { to: 1, paint: paint(b, CERAMIC) },
    ]);
    // Le pont bombé, d'un bord à l'autre, sans une couture.
    b.use(CERAMIC, { vary: 0.004, snow: 0.8 });
    skin(b, (u, v) => { const f = lerp(0, 1, v); const p = side(f, 1); const x = lerp(-1, 1, u); return [x * p[0], lerp(p[1], roof(f), 1 - x * x), p[2]]; }, steps(cut(6, 3)), steps(cut(14, 8)), true);
    glow(b, LIGHT, 2);
    both((s) => b.tube(steps(cut(9, 5), 0.06, 0.9).map((f): Vec3 => { const p = side(f, 1); return [s * p[0] * 0.8, lerp(p[1], roof(f), 0.36) + 0.002, p[2]]; }), 0.0045, 4));

    // Des hublots ronds dans la bande, deux dérives à la poupe.
    both((s) => {
      if (!far()) for (const f of [0.2, 0.29, 0.38, 0.47, 0.62, 0.7]) { glow(b, '#fff0c0', 2); patch(b, side, s, [f, 0.8], [0.009, 0.055], 0.0015, 8); }
      const fin = (u: number): Section => ({ at: [s * (0.082 + 0.035 * u), 0.15 + 0.17 * u, -0.86 - 0.1 * u], chord: lerp(0.17, 0.07, u), thick: 0.018, up: [1, -0.2 * s, 0] });
      b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
      vane(b, fin, 3, false, 6);
      glow(b, LIGHT, 2).tube(steps(cut(3, 1)).map((u): Vec3 => { const q = fin(u); return [q.at[0], q.at[1], q.at[2] + q.chord * 0.5]; }), 0.005, 3);
    });

    // Deux bras en aile de raie portent les foils, un feu au bout.
    const root = 0.2;
    both((s) => {
      const bend = (u: number): Section => ({ at: [s * (0.1 + 0.27 * u), 0.135 + 0.06 * Math.sin(u * Math.PI * 0.8) - 0.1 * u ** 2.2, root - 0.1 * u], chord: lerp(0.3, 0.12, u ** 0.7), thick: lerp(0.05, 0.03, u), up: [s * 0.3 * u, 1, 0] });
      b.use(CERAMIC, { vary: 0.004, snow: 0.7 });
      vane(b, bend, 8, s > 0);
      b.use(WHITE, { tint: 1, vary: 0.004, snow: 0.6 });
      vane(b, (u) => { const q = bend(lerp(0.62, 0.82, u)); return { ...q, chord: q.chord * 1.03, thick: q.thick * 1.12 }; }, 2, s > 0);
      glow(b, LIGHT, 2).tube(steps(cut(6, 3), 0.06, 0.96).map((u): Vec3 => { const q = bend(u); return [q.at[0], q.at[1] + 0.004, q.at[2] + q.chord * 0.5]; }), 0.005, 4);
      const tip = bend(1).at;
      b.use(CERAMIC, { vary: 0, snow: 0.4 }).move(tip[0], tip[1], tip[2], () => b.pitch(Math.PI / 2, () => b.lathe([[0, -0.11], [0.026, -0.05], [0.03, 0.02], [0.018, 0.075], [0, 0.09]], 8)));
      b.joint('blink', [tip[0], tip[1] + 0.034, tip[2]], () => void glow(b, s > 0 ? '#ff6a5a' : '#66f0a0', 3).move(tip[0], tip[1] + 0.034, tip[2], () => b.ball(0.013, 0.011, 0.018, { detail: 0 })), 0, s > 0 ? 0 : 0.5);
      // Le foil : une jambe qui descend, une aile qui revient sous la coque.
      b.joint('foil', tip, () => {
        const leg = (u: number): Section => {
          const a = Math.min(1, u / 0.6);
          const c = Math.max(0, (u - 0.6) / 0.4);
          const curve = Math.sin(c * Math.PI / 2);
          return { at: [tip[0] + s * (0.012 * a) - s * 0.23 * c, tip[1] - 0.33 * a - 0.035 * curve, tip[2] - 0.02 * u], chord: lerp(0.085, 0.06, u), thick: 0.017, up: [s * (1 - curve), curve, 0] };
        };
        b.use('#dfe8f2', { vary: 0.004, snow: 0 });
        vane(b, leg, 9, s < 0, 6);
        glow(b, LIGHT, 2).tube(steps(cut(8, 4), 0.02, 0.98).map((u): Vec3 => { const q = leg(u); return [q.at[0], q.at[1], q.at[2] + q.chord * 0.5]; }), 0.005, 3);
      }, s);
    });
    // Le foil arrière, en T renversé.
    b.joint('foil', [0, -0.09, -0.78], () => {
      b.use('#dfe8f2', { vary: 0.004, snow: 0 });
      vane(b, (u) => ({ at: [0, lerp(-0.06, -0.36, u), -0.78 - 0.02 * u], chord: 0.085, thick: 0.016, up: [1, 0, 0] }), 2, false, 6);
      vane(b, (u) => ({ at: [lerp(-0.2, 0.2, u), -0.36 - 0.03 * (2 * u - 1) ** 2, -0.8 - 0.03 * Math.abs(2 * u - 1)], chord: 0.085 * (1 - 0.55 * Math.abs(2 * u - 1)), thick: 0.016, up: [0, 1, 0] }), 6, true, 6);
      glow(b, LIGHT, 2).tube(steps(cut(6, 3)).map((u): Vec3 => [lerp(-0.2, 0.2, u), -0.36 - 0.03 * (2 * u - 1) ** 2, -0.8 - 0.03 * Math.abs(2 * u - 1) + 0.0425 * (1 - 0.55 * Math.abs(2 * u - 1))]), 0.005, 3);
    }, 0);

    // Deux ailes en croissant, à la couleur du joueur, bordées de lumière.
    const crescent = (z: number, high: number, wide: number, when: number): void => {
      const foot: Vec3 = [0, roof((z + 0.98) / 2.06) - 0.004, z];
      b.use(PEARL, { vary: 0, snow: 0.3 }).move(...foot, () => b.lathe([[0.05, 0], [0.036, 0.022], [0.02, 0.05]], 10));
      b.joint('wing', foot, () => {
        const mid = (v: number): number => wide * (-0.04 + 0.34 * Math.sin(v * Math.PI * 0.66) - 1.05 * v ** 2.3);
        const half = (v: number): number => wide * 0.47 * (1 - 0.24 * Math.sin(v * Math.PI * 0.6)) * (1 - v ** 3.4) ** 0.62;
        const lead = (v: number): number => mid(v) + half(v);
        const trail = (v: number): number => mid(v) - half(v);
        const at = (from: number, to: number) => (u: number): Section => {
          const v = lerp(from, to, u);
          const [p, q] = [lead(v), trail(v)];
          return { at: [0, foot[1] + 0.035 + high * v, z + (p + q) / 2], chord: Math.max(0.006, p - q), thick: 0.034 * (1 - 0.7 * v), up: [1, 0, 0] };
        };
        const bands: ReadonlyArray<readonly [number, number, string]> = [[0, 0.16, WHITE], [0.16, 0.24, CERAMIC], [0.24, 0.62, WHITE], [0.62, 0.69, CERAMIC], [0.69, 0.995, WHITE]];
        for (const [from, to, color] of bands) {
          b.use(color, { tint: color === WHITE ? 1 : 0, vary: 0.004, snow: 0.2 });
          vane(b, at(from, to), Math.max(1, Math.round((to - from) * 14)), false, 8);
        }
        glow(b, LIGHT, 2).tube(steps(cut(11, 6), 0, 0.99).map((v): Vec3 => [0, foot[1] + 0.035 + high * v, z + lead(v) + 0.002]), steps(cut(11, 6)).map((v) => 0.0085 * (1 - 0.6 * v)), 4);
        b.use(PEARL, { vary: 0, snow: 0 }).tube([foot, [0, foot[1] + 0.06, z]], 0.014, 6);
      }, 0, when);
    };
    crescent(0.13, 0.98, 0.36, 0);
    crescent(-0.45, 0.74, 0.3, 0.4);

    // Le pilote, derrière sa bulle ; un second, à la poupe.
    const zP = 0.5;
    const seat = roof((zP + 0.98) / 2.06);
    b.use('#38465e', { vary: 0, snow: 0 }).move(0, seat - 0.012, zP, () => b.size(1, 1, 1.35, () => b.lathe([[0.075, 0.004], [0.07, 0.014], [0, 0.0145]], 12)));
    b.use(CERAMIC, { vary: 0, snow: 0.4 }).tube(steps(cut(10, 6)).map((u): Vec3 => { const a = u * TAU; return [Math.sin(a) * 0.077, seat - 0.002, zP + Math.cos(a) * 0.104]; }), 0.01, 5);
    const glass: Spot = (u, v) => { const a = lerp(-1.15, 1.15, u); const r = lerp(0.082, 0.05, v ** 1.5); return [Math.sin(a) * r, seat + 0.115 * v, zP + 0.02 + Math.cos(a) * r * 1.15]; };
    glow(b, '#9fe6f5', 1); skin(b, glass, steps(cut(7, 4)), steps(cut(3, 2)), true);
    glow(b, '#9fe6f5', 1); skin(b, glass, steps(cut(7, 4)), steps(cut(3, 2)), false, 0.8);
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 }).tube(steps(cut(7, 4)).map((u) => glass(u, 1)), 0.006, 4);
    someone(b, 'crew', [0, seat + 0.05, zP - 0.045], { s: 0.38, fine: true, coat: '#eaf0f7', hair: '#e8c66a', hat: 'dome' }, 0, 0.1, [
      { side: 1, hand: [0.03, seat + 0.085, zP + 0.035] }, { side: -1, hand: [-0.03, seat + 0.085, zP + 0.035] },
    ]);
    const back = roof(0.13);
    someone(b, 'crew', [0, back + 0.088, -0.74], { s: 0.35, coat: undefined, hair: '#3a2a22', hat: 'dome', legs: '#46536b' }, 0, 0.6, [
      { side: 1, hand: [0.055, back + 0.1, -0.7] }, { side: -1, hand: [-0.055, back + 0.1, -0.7] },
    ]);

    // Un anneau qui tourne au-dessus de la bulle : ses yeux et ses oreilles.
    const eye: Vec3 = [0, roof(0.86) + 0.05, 0.79];
    b.use(PEARL, { vary: 0, snow: 0.2 }).tube([[0, eye[1] - 0.06, eye[2] - 0.01], eye], [0.012, 0.007], 5);
    b.joint('radar', eye, () => {
      glow(b, LIGHT, 2).move(...eye, () => b.ball(0.017, 0.017, 0.017, { detail: far() ? 0 : 1 }));
      b.move(...eye, () => b.roll(0.35, () => b.use(CERAMIC, { vary: 0, snow: 0.2 }).lathe([[0.036, -0.004], [0.044, -0.004], [0.044, 0.004], [0.036, 0.004], [0.036, -0.004]], 14, { smooth: false })));
    }, 0.6);

    // La cargaison : des capsules, chacune sa lueur.
    const hues = ['#ffb347', LIGHT, '#ff8fb8', '#b7f06a', LIGHT, '#ffb347'];
    [[1, -0.03], [-1, -0.03], [1, -0.18], [-1, -0.18], [1, -0.33], [-1, -0.33]].forEach(([s, z], k) => {
      const f = (z + 0.98) / 2.06;
      const at: Vec3 = [s * 0.082, top(f) + 0.04, z];
      load(b, at, k / 6, () => b.move(...at, () => b.pitch(Math.PI / 2, () => {
        const r = 0.042;
        b.use(CERAMIC, { vary: 0, snow: 0.4 }).lathe([[0, -0.07], [r * 0.7, -0.06], [r, -0.035], [r, -0.014]], 9);
        glow(b, hues[k], 2).lathe([[r * 0.94, -0.014], [r * 0.94, 0.014]], 9);
        b.use(CERAMIC, { vary: 0, snow: 0.4 }).lathe([[r, 0.014], [r, 0.035], [r * 0.7, 0.06], [0, 0.07]], 9);
      })));
    });

    // Les tuyères et leur souffle, le safran, un pavillon de lumière.
    both((s) => {
      const at: Vec3 = [s * 0.06, 0.06, -0.985];
      b.use(PEARL, { vary: 0, snow: 0 }).move(...at, () => b.pitch(-Math.PI / 2, () => b.lathe([[0.03, -0.04], [0.036, 0.012], [0.026, 0.014], [0.022, -0.01], [0, -0.012]], 10)));
      b.joint('jet', [at[0], at[1], at[2] - 0.008], () => {
        glow(b, '#d9fbff', 3).move(at[0], at[1], at[2] - 0.008, () => b.pitch(-Math.PI / 2, () => b.lathe([[0.018, 0], [0.013, 0.09], [0, 0.22]], 7)));
        glow(b, LIGHT, 2).move(at[0], at[1], at[2] - 0.008, () => b.pitch(-Math.PI / 2, () => b.lathe([[0.025, 0], [0.021, 0.07], [0, 0.32]], 7)));
      }, 0, s > 0 ? 0 : 0.4);
    });
    pole(b, [0, 0.17, -0.95], [0, 0.5, -1.02], 0.007, PEARL, { around: 5, bend: 0, tip: 'none' });
    streamer(b, [0, 0.485, -1.017], 0.36, [0.09, 0.02], 4, 0.3);
  });
  return b;
};

// ----------------------------------------------------------- pontons

/** Ce que tous les pontons ont en commun : jusqu'où ils vont, leur demi-largeur, la hauteur du tablier. */
const [PIER, WIDE, DECK_Y] = [1.5, 0.25, 0.27];

/** Une grue : une flèche sur son pivot, une corde, un crochet, et ce qu'elle porte. Au repos, elle dort dans l'axe, vers `way`. */
function crane(b: Rig, pivot: Vec3, tip: Vec3, o: { way: number; jib: Paint; hook: string; rope?: string; low?: number; parcel: (at: Vec3) => void }): void {
  const { way, hook, rope = ROPE, low = DECK_Y + 0.13 } = o;
  const end: Vec3 = [tip[0], tip[1] - 0.1, tip[2]];
  const drop = end[1] - low;
  b.joint('jib', pivot, () => {
    o.jib();
    b.joint('cord', tip, () => line(b, [tip, end], 0.0045, rope), 0.1, drop);
    b.joint('hook', end, () => {
      bead(b, [end[0], end[1] - 0.006, end[2]], 0.017, hook);
      if (!far()) b.use(hook, { snow: 0, vary: 0 }).tube([[end[0], end[1] - 0.01, end[2]], [end[0] + 0.012, end[1] - 0.032, end[2]], [end[0], end[1] - 0.046, end[2]], [end[0] - 0.012, end[1] - 0.034, end[2]]], 0.0045, 4);
      b.joint('parcel', end, () => o.parcel(end));
    }, drop);
  }, -1.5 * way, 0.42 * way);
}
/** Une corde lovée au pied d'une bitte. */
const coil = (b: Builder, x: number, y: number, z: number, r = 0.045): void => {
  if (far()) return;
  b.use(ROPE, { vary: 0.03, snow: 0.4 }).move(x, y, z, () => b.lathe([[r, 0], [r + 0.004, 0.007], [r - 0.004, 0.014], [r * 0.78, 0.011], [r * 0.72, 0.017], [r * 0.5, 0.012]], 9));
};
/** Des planches en travers, de `z0` à `z1`. */
function boards(b: Builder, z0: number, z1: number, n: number, y: number, w: number, thick: number, colors: readonly string[], ragged = 0.012): void {
  const m = far() ? Math.ceil(n * 0.3) : n;
  const d = (z1 - z0) / m;
  for (let k = 0; k < m; k++) block(b, colors[Math.floor(b.random() * colors.length)], [(b.random() - 0.5) * ragged, y - thick + (b.random() - 0.5) * 0.004, z0 + d * (k + 0.5)], [w * 2 + (b.random() - 0.5) * ragged * 2, thick, d * (far() ? 1 : 0.9)], { snow: 0.8, vary: 0.05 });
}
/** Le bout qui descend sur la plage. */
function ramp(b: Builder, color: string, cleat = '', w = WIDE): void {
  const [p, q, foot, t]: number[] = [-0.44, -0.1, 0.04, 0.13];
  b.use(color, { vary: 0.03, snow: 0.8 }).face([[-w, DECK_Y, q], [w, DECK_Y, q], [w, foot, p], [-w, foot, p]]);
  both((s) => { const f: Vec3[] = [[s * w, DECK_Y, q], [s * w, DECK_Y - t, q], [s * w, foot - t, p], [s * w, foot, p]]; b.face(s > 0 ? f : f.reverse(), 0.8); });
  // Des tasseaux, pour ne pas glisser.
  if (cleat && !far()) for (const f of [0.12, 0.36, 0.6, 0.84]) block(b, cleat, [0, lerp(DECK_Y, foot, f), lerp(q, p, f)], [w * 1.86, 0.018, 0.034], { pitch: -Math.atan2(DECK_Y - foot, q - p), middle: true, snow: 0.6 });
}

/** Âge de pierre : des rondins liés, un balancier de bois et sa pierre. */
const quayLogs = (): Rig => {
  const b = new Rig(5301);
  const y = DECK_Y;
  b.joint('quay', [0, 0, 0], () => {
    for (const z of [0.08, 0.52, 0.96, 1.4]) {
      both((s) => pole(b, [s * 0.215, -0.75, z], [s * 0.205, y + (z > 1.3 ? 0.16 : 0.07), z], 0.034, '#9a6a3e', { around: 6, tip: 'cut', bend: 0.3 }));
      pole(b, [-0.27, y - 0.062, z + 0.045], [0.27, y - 0.062, z + 0.045], 0.024, WOOD_DARK, { around: 6, both: true, bend: 0.3 });
      if (!far()) both((s) => knot(b, s * 0.21, y - 0.06, z + 0.02, 0.042));
    }
    both((s) => pole(b, [s * 0.15, y - 0.05, -0.1], [s * 0.15, y - 0.05, PIER], 0.02, WOOD_DARK, { around: 5, both: true, bend: 0.3 }));
    if (far()) boards(b, -0.1, PIER, 24, y + 0.008, WIDE, 0.05, ['#c08c58', '#b17d47', '#cc9a63']);
    else for (let k = 0; k < 19; k++) {
      const [z, w]: number[] = [lerp(-0.1, PIER - 0.02, (k + 0.5) / 19), WIDE + (b.random() - 0.5) * 0.03];
      b.use(['#c08c58', '#b17d47', '#cc9a63', '#a8743f'][k % 4], { vary: 0.05, snow: 0.7 }).tube([[-w, y - 0.027, z], [w, y - 0.027, z]], 0.041, 6);
      both((q) => b.use('#e2bd8a', { vary: 0.05, snow: 0.2 }).move(q * w, y - 0.027, z, () => b.roll(-q * Math.PI / 2, () => b.lathe([[0.04, 0], [0, 0.004]], 6))));
    }
    ramp(b, '#a8743f', '#cc9a63');
    // Deux pieux d'amarrage sculptés, leur corde lovée.
    for (const z of [0.3, 1.18]) { pole(b, [-0.2, y - 0.02, z], [-0.2, y + 0.12, z], 0.034, '#8d5f38', { around: 7, bend: 0 }); b.use(WHITE, { tint: 1, snow: 0.2 }).move(-0.2, y + 0.085, z, () => b.lathe([[0.034, 0], [0.038, 0.004], [0.034, 0.02]], 7)); coil(b, -0.2, y, z, 0.062); }
    // Le balancier : un poteau fourchu, une perche, une pierre au bout court.
    const [px, pz]: number[] = [-0.12, 0.72];
    pole(b, [px, y - 0.02, pz], [px, 0.86, pz], 0.026, '#8d5f38', { around: 7, tip: 'none', bend: 0.3 });
    both((s) => pole(b, [px, 0.84, pz], [px + s * 0.036, 0.93, pz], 0.014, '#8d5f38', { around: 5, bend: 0 }));
    for (const [x, z] of [[-0.07, -0.16], [0.14, 0.02]]) pole(b, [px + x, y - 0.01, pz + z], [px, 0.62, pz], 0.014, WOOD, { around: 5, tip: 'none' });
    knot(b, px, 0.62, pz, 0.034);
    const [heel, tip]: Vec3[] = [[px, 0.8, pz - 0.27], [px, 1.04, pz + 0.47]];
    crane(b, [px, 0.9, pz], tip, {
      way: 1, hook: WOOD_DARK,
      jib: () => {
        pole(b, heel, tip, 0.019, '#c08c58', { around: 6, both: true, bend: 0.4 });
        knot(b, px, 0.89, pz, 0.036);
        rock(b, px, 0.75, pz - 0.265, 0.075, STONE, 0);
        if (!far()) for (const s of [-1, 1]) line(b, [[px + s * 0.03, 0.82, pz - 0.26], [px + s * 0.066, 0.75, pz - 0.265], [px, 0.69, pz - 0.265]], 0.007, ROPE);
      },
      parcel: ([x, h, z]) => { line(b, [[x - 0.05, h - 0.09, z], [x, h - 0.03, z], [x + 0.05, h - 0.09, z]], 0.004, ROPE); hamper(b, x, z, 0.72, '#e6b23e', h - 0.15); },
    });
    // Un fanion, une lampe, des peaux et des paniers.
    pole(b, [0.2, y, 1.4], [0.21, 0.98, 1.4], 0.013, WOOD_DARK, { around: 5 });
    streamer(b, [0.21, 0.88, 1.392], 0.34, [0.15, 0.05], 3, 0.4);
    hung(b, [-0.205, y + 0.15, 1.432], 0.9, CLAY);
    hamper(b, 0.13, 0.3, 0.85, '#d8542f', y);
    for (let k = 0; k < 3; k++) block(b, HIDE[k], [0.12, y + k * 0.028, 0.98], [0.16 - k * 0.012, 0.027, 0.13], { yaw: 0.12 * (k - 1), bevel: 0.008 });
    someone(b, 'crew', [0.07, y + 0.105, 0.56], { s: 0.42, hair: '#8a4b2a', hat: 'feather', hue: WHITE, legs: HIDE[3], back: true }, 0, 0.2, [
      { side: 1, hand: [0.0, y + 0.13, 0.52] }, { side: -1, hand: [0.13, y + 0.125, 0.51] },
    ]);
  });
  return b;
};

/** Bronze et fer : des pieux équarris, un tablier de planches, un mât de charge et son treuil. */
const quayPlanks = (): Rig => {
  const b = new Rig(5302);
  const y = DECK_Y;
  b.joint('quay', [0, 0, 0], () => {
    for (const z of [0.06, 0.54, 1.02, 1.44]) {
      both((s) => { block(b, '#8d5f38', [s * 0.215, -0.75, z], [0.058, 0.75 + y + (z > 1.3 || z < 0.1 ? 0.16 : -0.02), 0.058], { snow: 0.3, bevel: 0.008 }); if (z > 1.3 || z < 0.1) { block(b, WHITE, [s * 0.215, y + 0.11, z], [0.064, 0.026, 0.064], { tint: 1, snow: 0.1 }); b.use(BRONZE, { glow: 1, snow: 0.2 }).move(s * 0.215, y + 0.16, z, () => b.lathe([[0.034, 0], [0.026, 0.02], [0, 0.036]], 6)); } });
      block(b, WOOD_DARK, [0, y - 0.085, z + 0.05], [0.5, 0.05, 0.045], { snow: 0.2 });
      if (!far()) for (const s of [-1, 1]) b.use(WOOD_DARK, { snow: 0.1 }).tube([[s * 0.2, -0.12, z], [-s * 0.18, y - 0.09, z]], 0.012, 4);
    }
    both((s) => block(b, WOOD_DARK, [s * 0.16, y - 0.07, (PIER - 0.1) / 2], [0.045, 0.045, PIER + 0.1], { snow: 0.2 }));
    boards(b, -0.1, PIER, 22, y, WIDE, 0.026, DECK);
    ramp(b, '#b98a52', '#dcb67f');
    for (const z of [0.3, 1.2]) { pole(b, [-0.2, y - 0.02, z], [-0.2, y + 0.095, z], 0.03, '#6b4429', { around: 7, bend: 0, tip: 'none' }); b.use(BRONZE, { glow: 1, snow: 0.2 }).move(-0.2, y + 0.09, z, () => b.lathe([[0.032, 0], [0.04, 0.012], [0.03, 0.026], [0, 0.03]], 7)); coil(b, -0.2, y, z, 0.058); }
    // Le mât de charge sur son chevalet, le treuil à son pied.
    const [px, pz]: number[] = [-0.13, 0.88];
    pole(b, [px, y, pz], [px, 1.08, pz], 0.024, '#8a5f38', { around: 7, bend: 0 });
    for (const [x, z] of [[0.2, -0.1], [0.2, 0.1], [0.02, -0.24]]) pole(b, [px + x, y, pz + z], [px + 0.01, 0.8, pz], 0.013, WOOD, { around: 5, tip: 'none', bend: 0 });
    const tip: Vec3 = [px, 1.02, pz + 0.46];
    crane(b, [px, 0.44, pz], tip, {
      way: 1, hook: BRONZE,
      jib: () => {
        pole(b, [px, 0.44, pz + 0.02], tip, 0.017, '#c08c58', { around: 6, bend: 0 });
        b.use(BRONZE, { glow: 1, snow: 0.1 }).move(px, 0.42, pz, () => b.lathe([[0.034, 0], [0.036, 0.04], [0.027, 0.045]], 8));
        line(b, [[px, 1.06, pz + 0.01], tip], 0.0045);
        if (!far()) line(b, [[px, 1.04, pz + 0.024], [px, 0.45, pz + 0.045]], 0.004);
      },
      parcel: ([x, h, z]) => { line(b, [[x, h - 0.03, z], [x, h - 0.05, z]], 0.02, ROPE); amphora(b, x, z, 0.72, CLAY, h - 0.165); },
    });
    const drum: Vec3 = [0.03, y + 0.09, pz - 0.3];
    both((s) => block(b, WOOD, [drum[0] + s * 0.1, y, drum[2]], [0.022, 0.13, 0.08], { taper: 0.6 }));
    b.joint('tread', drum, () => {
      b.use(ROPE, { vary: 0.03, snow: 0.2 }).move(...drum, () => b.roll(Math.PI / 2, () => b.lathe([[0.034, -0.05], [0.036, 0], [0.034, 0.05]], 8)));
      b.use(WOOD_DARK, { snow: 0.2 }).tube([[drum[0] - 0.13, drum[1], drum[2]], [drum[0] + 0.13, drum[1], drum[2]]], 0.014, 5);
      for (const k of [0, 1]) b.use(WOOD_PALE, { snow: 0.2 }).move(drum[0] + 0.13, drum[1], drum[2], () => b.pitch(k * Math.PI / 2 + 0.4, () => b.box(0.012, 0.17, 0.014, { bevel: 0, middle: true })));
    }, 1);
    // Un râtelier de jarres, des sacs, un étendard, une lampe de bronze.
    for (const [x, z, c, k] of [[0.17, 0.32, CLAY, 0.8], [0.06, 0.24, '#d08a4e', 0.72], [0.17, 0.2, '#b8623a', 0.76]] as const) amphora(b, x, z, k, c, y);
    pack(b, 0.12, y, 1.24, 0.08, [0.15, 0.09, 0.12], '#8a5fa0');
    if (!far()) sack(b, 0.13, y + 0.09, 1.24, 0.6);
    pole(b, [0.215, y + 0.15, 1.44], [0.215, 1.12, 1.44], 0.011, WOOD_DARK, { around: 5 });
    streamer(b, [0.215, 1.0, 1.43], 0.3, [0.2, 0.17], 3, 0.4, (k) => (k === 1 ? cream(b, 0) : team(b, 0)));
    b.use(BRONZE, { snow: 0 }).tube([[-0.215, y + 0.1, 1.47], [-0.215, y + 0.22, 1.5], [-0.215, y + 0.23, 1.53]], 0.006, 4);
    hung(b, [-0.215, y + 0.228, 1.53], 1, BRONZE);
    someone(b, 'crew', [0.115, y + 0.1, 0.72], { s: 0.4, coat: '#f0e2c4', hair: '#3a2a22', beard: '#3a2a22', hat: 'cone', hue: WHITE, legs: '#8a6a4a', back: true }, 0, 0.2, [
      { side: 1, hand: [0.05, y + 0.12, 0.67] }, { side: -1, hand: [0.17, y + 0.13, 0.68] },
    ]);
  });
  return b;
};

/** Moyen Âge : des piles de pierre, un tablier de chêne, et une grue à roue d'écureuil sous son petit toit. */
const quayStone = (): Rig => {
  const b = new Rig(5303);
  const y = DECK_Y;
  b.joint('quay', [0, 0, 0], () => {
    for (const z of [0.1, 0.72, 1.36]) {
      block(b, '#a9a396', [0, -0.75, z], [0.45, 0.93, 0.2], { taper: 0.94, bevel: 0.03, snow: 0.2 });
      // Un bec de chaque côté fend la vague ; quelques pierres se voient.
      if (!far()) for (const [k, [x, h, dz]] of ([[-0.216, 0.02, 0.05], [-0.214, 0.09, -0.04], [0.216, 0.03, -0.05], [0.213, 0.1, 0.03], [-0.217, -0.06, -0.03], [0.217, -0.05, 0.05]] as Vec3[]).entries()) block(b, k % 2 ? '#c2bcae' : '#948d80', [x, h, z + dz], [0.02, 0.055, 0.085], { middle: true, snow: 0.2 });
      block(b, '#bdb6a6', [0, 0.17, z], [0.48, 0.03, 0.24], { bevel: 0.008, snow: 0.3 });
    }
    both((s) => block(b, WOOD_DARK, [s * 0.17, y - 0.075, (PIER - 0.1) / 2], [0.055, 0.052, PIER + 0.1], { snow: 0.2 }));
    boards(b, -0.1, PIER, 21, y, WIDE, 0.028, ['#a97a4a', '#b98450', '#9f6f42', '#c08f5a']);
    ramp(b, '#a9a396', '#c2bcae');
    both((s) => { if (s > 0) block(b, WOOD_DARK, [s * (WIDE - 0.012), y, PIER / 2 + 0.05], [0.026, 0.024, PIER - 0.15], { snow: 0.6 }); });
    for (const z of [0.36, 1.3]) { b.use('#8d877b', { vary: 0.03, snow: 0.5 }).move(-0.195, y - 0.01, z, () => b.lathe([[0.044, 0], [0.036, 0.05], [0.042, 0.095], [0.03, 0.115], [0, 0.12]], 8)); coil(b, -0.195, y, z, 0.066); }
    if (!far()) for (const z of [0.6, 1.0]) line(b, [...slack([-WIDE - 0.004, y - 0.02, z - 0.09], [-WIDE - 0.004, y - 0.02, z + 0.09], 0.09, 5)], 0.014, '#b79a63');

    // La grue : un fût, sa flèche en col de cygne, le toit de bois, la roue où l'on marche.
    const [px, pz]: number[] = [-0.11, 0.96];
    block(b, '#6b4429', [px, y, pz], [0.075, 0.6, 0.075], { bevel: 0.012, snow: 0.2 });
    for (const [x, z] of [[0.17, 0], [0, 0.16]]) b.use(WOOD_DARK, { snow: 0.2 }).tube([[px + x, y, pz + z], [px, y + 0.24, pz]], 0.017, 5);
    const tip: Vec3 = [px, 1.16, pz + 0.48];
    crane(b, [px, y + 0.6, pz], tip, {
      way: 1, hook: IRON,
      jib: () => {
        const h = y + 0.6;
        block(b, '#8d5f38', [px, h, pz - 0.02], [0.1, 0.05, 0.3], { snow: 0.3, bevel: 0.01 });
        b.use('#a8743f', { vary: 0.03, snow: 0.4 }).tube([[px, h + 0.03, pz + 0.05], [px, h + 0.16, pz + 0.26], tip], [0.022, 0.02, 0.014], 6);
        b.tube([[px, h + 0.03, pz - 0.12], [px, h + 0.22, pz - 0.03], [px, h + 0.17, pz + 0.27]], [0.014, 0.014, 0.01], 5);
        // Le toit, en bardeaux à la couleur du joueur.
        const [e, r]: number[] = [h + 0.13, h + 0.24];
        for (const s of [-1, 1]) { b.use(WHITE, { tint: 1, vary: 0.02, snow: 0.8 }); const f: Vec3[] = [[px + s * 0.1, e, pz - 0.2], [px + s * 0.1, e, pz + 0.09], [px, r, pz + 0.07], [px, r, pz - 0.18]]; b.face(s > 0 ? [...f].reverse() : f).face(s > 0 ? f : [...f].reverse(), 0.7); }
        b.use('#6b4429', { snow: 0.6 }).tube([[px, r + 0.004, pz - 0.19], [px, r + 0.004, pz + 0.08]], 0.011, 5);
        both((s) => { for (const z of [-0.15, 0.05]) b.use('#6b4429', { snow: 0 }).tube([[px + s * 0.045, h + 0.04, pz + z], [px + s * 0.08, e + 0.01, pz + z]], 0.009, 4); });
        b.use(IRON, { snow: 0 }).move(tip[0], tip[1] + 0.004, tip[2], () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.012], [0.026, -0.012], [0.026, 0.012], [0, 0.012]], 8, { smooth: false })));
        if (!far()) line(b, [[px, tip[1] + 0.026, tip[2] - 0.01], [px, h + 0.09, pz - 0.12]], 0.0045);
      },
      parcel: ([x, h, z]) => { line(b, [[x - 0.04, h - 0.07, z], [x, h - 0.03, z], [x + 0.04, h - 0.07, z]], 0.0045, ROPE); keg(b, x, h - 0.17, z, 0.047, 0.11); },
    });
    const hub: Vec3 = [0.09, y + 0.19, pz - 0.34];
    both((s) => { for (const z of [-0.1, 0.1]) b.use(WOOD_DARK, { snow: 0.2 }).tube([[hub[0] + s * 0.085, y, hub[2] + z], [hub[0] + s * 0.085, hub[1], hub[2]]], 0.012, 5); });
    b.joint('tread', hub, () => {
      const [r, w]: number[] = [0.172, 0.055];
      b.move(...hub, () => b.roll(Math.PI / 2, () => {
        for (const s of far() ? [0] : [-1, 1]) b.use('#a8743f', { vary: 0.03, snow: 0.3 }).move(0, s * w, 0, () => b.lathe([[r - 0.022, -0.009], [r, -0.009], [r, 0.009], [r - 0.022, 0.009], [r - 0.022, -0.009]], 12, { smooth: false }));
        for (let k = 0; k < cut(12, 6); k++) b.use(WOOD_PALE, { vary: 0.05, snow: 0.3 }).turn((k / cut(12, 6)) * TAU, () => b.move(0, 0, r - 0.006, () => b.box(0.03, w * 2, 0.01, { bevel: 0, middle: true })));
        for (let k = 0; k < 3; k++) for (const s of far() ? [0] : [-1, 1]) b.use(WOOD_DARK, { snow: 0.2 }).move(0, s * w, 0, () => b.turn((k / 3) * Math.PI, () => b.box(0.014, 0.012, r * 1.9, { bevel: 0, middle: true })));
        b.use(WOOD_DARK, { snow: 0 }).lathe([[0.018, -0.1], [0.018, 0.1]], 6);
      }));
    }, -1);
    // Tonneaux, ballots, lanterne et pavillon.
    keg(b, 0.17, y, 0.36, 0.052, 0.125);
    if (!far()) keg(b, 0.07, y, 0.3, 0.048, 0.115, '#a87446');
    pack(b, 0.14, y, 1.2, 0.1, [0.15, 0.09, 0.12], '#d9925e');
    pole(b, [0.2, y - 0.02, 1.42], [0.2, 1.16, 1.42], 0.013, WOOD_DARK, { around: 6, bend: 0 });
    bead(b, [0.2, 1.17, 1.42], 0.022, BRASS, { glow: 1 });
    streamer(b, [0.2, 1.05, 1.408], 0.34, [0.18, 0.12], 4, 0.4, (k) => (k === 1 ? cream(b, 0) : team(b, 0)));
    pole(b, [-0.2, y - 0.02, 1.44], [-0.2, 0.62, 1.44], 0.012, WOOD_DARK, { around: 5, bend: 0 });
    b.use(IRON, { snow: 0 }).tube([[-0.2, 0.58, 1.44], [-0.2, 0.6, 1.5]], 0.006, 4);
    hung(b, [-0.2, 0.6, 1.5], 1.05, IRON);
    someone(b, 'crew', [0.06, y + 0.1, 0.9], { s: 0.4, coat: '#4d7a4a', hair: '#8a4b2a', hat: 'bonnet', hue: WHITE, legs: '#5a4334', back: true }, 0, 0.2, [
      { side: 1, hand: [-0.002, y + 0.12, 0.86] }, { side: -1, hand: [0.115, y + 0.125, 0.86] },
    ]);
  });
  return b;
};

/** Industrie : colonnes de fonte, croisillons, tablier de madriers, et une grue à volant. */
const quayIron = (): Rig => {
  const b = new Rig(5304);
  const y = DECK_Y;
  const [cast, dark] = ['#3f6b58', '#30343a'];
  b.joint('quay', [0, 0, 0], () => {
    const rows = [0.06, 0.54, 1.02, 1.44];
    for (const [k, z] of rows.entries()) {
      both((s) => {
        b.use(cast, { vary: 0.02, snow: 0.2 }).move(s * 0.2, -0.75, z, () => b.lathe(far() ? [[0.032, 0], [0.034, 0.75 + y - 0.05]] : [[0.032, 0], [0.03, 0.72 + y - 0.1], [0.05, 0.72 + y - 0.05], [0.05, 0.75 + y - 0.05]], 8));
        if (!far()) b.use(BRASS, { snow: 0 }).move(s * 0.2, 0.05, z, () => b.lathe([[0.036, 0], [0.036, 0.022]], 8));
        // Des arcs de fonte ajourée d'une colonne à l'autre.
        if (!far() && k < rows.length - 1) b.use(cast, { vary: 0.02, snow: 0.2 }).tube([0, 0.25, 0.5, 0.75, 1].map((u): Vec3 => [s * 0.2, 0.09 + 0.105 * Math.sin(u * Math.PI) ** 0.7, lerp(z + 0.03, rows[k + 1] - 0.03, u)]), 0.011, 3);
      });
      b.use(dark, { snow: 0.1 });
      for (const s of far() ? [1] : [-1, 1]) b.tube([[-s * 0.2, -0.25, z], [s * 0.2, 0.12, z]], 0.009, 4);
      block(b, cast, [0, y - 0.08, z], [0.48, 0.05, 0.04], { snow: 0.2 });
    }
    both((s) => block(b, cast, [s * 0.225, y - 0.055, (PIER - 0.1) / 2], [0.035, 0.05, PIER + 0.1], { snow: 0.3 }));
    boards(b, -0.1, PIER, 16, y, WIDE, 0.03, ['#a8875f', '#b5936a', '#9c7b55', '#ae8c62'], 0.004);
    ramp(b, '#a39d92', '#8a8478');
    rail(b, steps(cut(5, 1), 0.02, PIER - 0.04).map((z): Vec3 => [WIDE - 0.012, y, z]), 0.12, cast, 0.0075);
    if (!far()) both((s) => { if (s > 0) for (const z of steps(5, 0.02, PIER - 0.04)) b.use(BRASS, { glow: 1, snow: 0 }).move(WIDE - 0.012, y + 0.13, z, () => b.ball(0.013, 0.013, 0.013, { detail: 0 })); });
    for (const z of [0.72, 1.32]) { b.use(dark, { vary: 0.02, snow: 0.3 }).move(-0.2, y, z, () => b.lathe([[0.046, 0], [0.028, 0.018], [0.026, 0.065], [0.044, 0.08], [0.038, 0.1], [0, 0.104]], 9)); coil(b, -0.2, y, z, 0.068); }

    // La grue : un fût boulonné, un volant, une flèche en treillis.
    const [px, pz]: number[] = [-0.1, 0.34];
    b.use(cast, { vary: 0.02, snow: 0.3 }).move(px, y, pz, () => b.lathe([[0.095, 0], [0.095, 0.022], [0.052, 0.04], [0.042, 0.3], [0.056, 0.32], [0.056, 0.34]], 10));
    const tip: Vec3 = [px, 1.13, pz + 0.66];
    crane(b, [px, y + 0.34, pz], tip, {
      way: 1, hook: BRASS, rope: '#30343a',
      jib: () => {
        const h = y + 0.34;
        block(b, WHITE, [px, h, pz - 0.05], [0.13, 0.16, 0.24], { tint: 1, bevel: 0.014, snow: 0.6, vary: 0.01 });
        b.use(dark, { vary: 0.02, snow: 0.5 }).move(px, h + 0.16, pz - 0.05, () => b.box(0.15, 0.02, 0.27, { bevel: 0.006 }));
        const feet: Vec3[] = [[px - 0.045, h + 0.03, pz + 0.07], [px + 0.045, h + 0.03, pz + 0.07]];
        const heads: Vec3[] = [[px - 0.045, h + 0.15, pz + 0.06], [px + 0.045, h + 0.15, pz + 0.06]];
        b.use(cast, { vary: 0.02, snow: 0.4 });
        for (const p of [...feet, ...heads]) b.tube([p, tip], 0.0105, 4);
        if (!far()) for (let k = 0; k < 6; k++) for (const s of [0, 1]) b.tube([along(k % 2 ? feet[s] : heads[s], tip, k / 6.4), along(k % 2 ? heads[s] : feet[s], tip, (k + 1) / 6.4)], 0.0055, 3);
        b.use(BRASS, { glow: 1, snow: 0 }).move(...tip, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.014], [0.032, -0.014], [0.026, 0], [0.032, 0.014], [0, 0.014]], 9, { smooth: false })));
        // Le contrepoids, la petite chaudière et sa cheminée.
        block(b, dark, [px, h + 0.01, pz - 0.2], [0.12, 0.1, 0.07], { bevel: 0.01, snow: 0.3 });
        b.use(dark, { snow: 0.2 }).move(px, h + 0.17, pz - 0.11, () => b.lathe([[0.024, 0], [0.022, 0.13], [0.034, 0.15], [0.02, 0.152]], 8));
        const crank: Vec3 = [px + 0.09, h + 0.08, pz - 0.04];
        b.joint('tread', crank, () => wheel(b, ...crank, 0.075, 0.018, { rim: BRASS, hub: dark, spoke: dark, spokes: cut(4, 2), sides: cut(11, 6) }), 1.4);
      },
      parcel: ([x, h, z]) => { line(b, [[x - 0.05, h - 0.06, z], [x, h - 0.03, z], [x + 0.05, h - 0.06, z]], 0.0045, '#30343a'); chest(b, x, h - 0.175, z, 0.12, 0.15); },
    });
    // Les réverbères, les caisses, le pavillon.
    for (const z of [0.98, 1.44]) {
      const x = 0.19;
      b.use(cast, { vary: 0.02, snow: 0.3 }).move(x, y, z, () => b.lathe([[0.03, 0], [0.016, 0.03], [0.0105, 0.05], [0.0095, 0.36], [0.02, 0.378]], 6));
      glow(b, LAMP, 2).move(x, y + 0.385, z, () => b.lathe([[0.018, 0], [0.032, 0.05], [0.026, 0.062]], 6));
      b.use(cast, { snow: 0.6 }).move(x, y + 0.445, z, () => b.lathe([[0.038, 0], [0.014, 0.024], [0, 0.034]], 6));
    }
    chest(b, 0.13, y, 0.62, 0.13, 0.1);
    chest(b, 0.14, y, 0.77, 0.115, -0.1, '#c08a4a');
    if (!far()) { chest(b, 0.13, y + 0.128, 0.65, 0.095, 0.3, '#a8743f'); }
    pole(b, [0.0, y, 1.45], [0.0, 1.1, 1.45], 0.011, '#c79b62', { around: 6, bend: 0 });
    bead(b, [0, 1.11, 1.45], 0.018, BRASS, { glow: 1 });
    streamer(b, [0, 1.0, 1.44], 0.32, [0.18, 0.17], 3, 0.4, (k) => (k === 1 ? cream(b, 0) : team(b, 0)));
    someone(b, 'crew', [0.04, y + 0.1, 1.08], { s: 0.4, coat: '#b5713f', hair: '#3a2a22', beard: '#3a2a22', hat: 'knit', hue: WHITE, legs: '#3b4a63', back: true }, 0, 0.2, [
      { side: 1, hand: [-0.02, y + 0.12, 1.04] }, { side: -1, hand: [0.095, y + 0.125, 1.04] },
    ]);
  });
  return b;
};

/** Atome : une dalle de béton sur ses pieux ronds, des défenses de caoutchouc, une grue jaune et son feu. */
const quayConcrete = (): Rig => {
  const b = new Rig(5305);
  const y = DECK_Y;
  const [YELLOW, DARK] = ['#f0b429', '#3a3f46'];
  b.joint('quay', [0, 0, 0], () => {
    for (const z of [0.12, 0.56, 1.0, 1.42]) both((s) => { b.use('#a7a9a6', { vary: 0.02, snow: 0.1 }).move(s * 0.17, -0.75, z, () => b.lathe([[0.05, 0], [0.05, 0.75 + y - 0.07]], 9)); if (!far()) b.use('#5f7a68', { vary: 0.03, snow: 0 }).move(s * 0.17, -0.1, z, () => b.lathe([[0.051, 0], [0.0535, 0.01], [0.051, 0.12]], 9)); });
    block(b, '#c4c5c0', [0, y - 0.075, (PIER - 0.1) / 2], [WIDE * 2, 0.075, PIER + 0.1], { bevel: 0.012, snow: 0.8 });
    // Les joints de la dalle, le liseré jaune, une bande à la couleur du joueur.
    if (!far()) for (const z of [0.3, 0.7, 1.1]) block(b, '#a5a7a3', [0, y - 0.004, z], [WIDE * 1.96, 0.006, 0.01], { snow: 0 });
    both((s) => block(b, YELLOW, [s * (WIDE - 0.022), y - 0.002, (PIER - 0.1) / 2], [0.026, 0.006, PIER + 0.04], { snow: 0.7, vary: 0 }));
    block(b, WHITE, [0.02, y - 0.002, PIER - 0.05], [0.4, 0.006, 0.05], { tint: 1, snow: 0.6, vary: 0 });
    ramp(b, '#bcbdb8', '#a5a7a3');
    // Des pneus pendus le long du bord.
    for (const z of far() ? [0.5, 1.1] : [0.28, 0.68, 1.02, 1.36]) b.move(-WIDE - 0.012, y - 0.085, z, () => b.roll(Math.PI / 2, () => b.use('#24272b', { vary: 0.02, snow: 0.2 }).lathe([[0.03, -0.014], [0.054, -0.018], [0.064, 0], [0.054, 0.018], [0.03, 0.014]], 10)));
    for (const z of [0.44, 1.38]) { block(b, DARK, [-0.19, y, z], [0.06, 0.012, 0.09], { snow: 0.2 }); for (const q of [-0.022, 0.022]) b.use(DARK, { vary: 0.02, snow: 0.3 }).move(-0.19, y + 0.01, z + q, () => b.lathe([[0.017, 0], [0.015, 0.045], [0.024, 0.052], [0.02, 0.066], [0, 0.068]], 7)); coil(b, -0.13, y, z + 0.075, 0.05); }

    // La grue : un fût, une cabine vitrée, une flèche, un feu à éclats à son bout.
    const [px, pz]: number[] = [-0.1, 1.14];
    b.use(YELLOW, { vary: 0.01, snow: 0.3 }).move(px, y, pz, () => b.lathe([[0.075, 0], [0.075, 0.02], [0.044, 0.03], [0.044, 0.36], [0.062, 0.37], [0.062, 0.39]], 9));
    if (!far()) block(b, DARK, [px, y + 0.14, pz], [0.092, 0.05, 0.092], { snow: 0.1 });
    const tip: Vec3 = [px, 1.12, pz - 0.5];
    crane(b, [px, y + 0.39, pz], tip, {
      way: -1, hook: YELLOW, rope: DARK, low: DECK_Y + 0.14,
      jib: () => {
        const h = y + 0.39;
        block(b, YELLOW, [px, h, pz + 0.05], [0.14, 0.09, 0.26], { bevel: 0.012, snow: 0.5, vary: 0.01 });
        block(b, DARK, [px, h + 0.01, pz + 0.21], [0.13, 0.1, 0.07], { bevel: 0.01, snow: 0.4 });
        // La cabine, à côté de la flèche.
        block(b, YELLOW, [px + 0.055, h + 0.09, pz - 0.03], [0.085, 0.036, 0.11], { snow: 0.1, vary: 0.01 });
        glow(b, '#bfe6ea', 1).move(px + 0.055, h + 0.126, pz - 0.03, () => b.box(0.078, 0.062, 0.102, { bevel: 0 }));
        block(b, WHITE, [px + 0.055, h + 0.188, pz - 0.03], [0.096, 0.018, 0.122], { tint: 1, snow: 0.7, bevel: 0.005, vary: 0.01 });
        const [p, q]: Vec3[] = [[px - 0.035, h + 0.06, pz - 0.07], [px - 0.035, h + 0.17, pz + 0.02]];
        const end: Vec3 = [px, tip[1], tip[2]];
        b.use(YELLOW, { vary: 0.01, snow: 0.4 });
        for (const x of [-0.022, 0.022]) { b.tube([[p[0] + x, p[1], p[2]], end], 0.009, 4); b.tube([[p[0] + x, p[1] + 0.05, p[2]], end], 0.007, 4); }
        if (!far()) for (let k = 0; k < 7; k++) { const [a, c]: Vec3[] = [along(p, end, k / 7.4), along([p[0], p[1] + 0.05, p[2]], end, (k + 1) / 7.4)]; b.tube([a, c], 0.0055, 3); }
        b.use(YELLOW, { snow: 0.2 }).tube([[px - 0.035, h + 0.08, pz + 0.05], q], 0.012, 4);
        line(b, [q, end], 0.0042, DARK);
        line(b, [q, [px - 0.035, h + 0.09, pz + 0.17]], 0.0042, DARK);
        b.joint('blink', [tip[0], tip[1] + 0.024, tip[2]], () => void glow(b, '#ff5a3c', 3).move(tip[0], tip[1] + 0.024, tip[2], () => b.ball(0.015, 0.018, 0.015, { detail: 0 })), 0, 0.3);
      },
      parcel: ([x, h, z]) => { line(b, [[x - 0.06, h - 0.045, z], [x, h - 0.03, z], [x + 0.06, h - 0.045, z]], 0.004, DARK); container(b, [x, h - 0.165, z], [0.13, 0.115, 0.18], WHITE, 1); },
    });
    // Un réverbère à col de cygne, des conteneurs, une palette, un pavillon.
    b.use('#c9d1d4', { vary: 0.01, snow: 0.2 }).tube([[0.2, y, 0.42], [0.2, 0.86, 0.42], [0.17, 0.93, 0.42], [0.08, 0.945, 0.42]], [0.0135, 0.0095, 0.0085, 0.008], 6);
    block(b, '#c9d1d4', [0.06, 0.935, 0.42], [0.09, 0.016, 0.034], { snow: 0.5 });
    glow(b, '#fff0c0', 3).move(0.056, 0.93, 0.42, () => b.box(0.07, 0.008, 0.026, { bevel: 0, middle: true }));
    container(b, [0.13, y, 0.68], [0.15, 0.125, 0.23], '#3f8f8a');
    container(b, [0.13, y, 0.94], [0.15, 0.125, 0.23], WHITE, 1);
    container(b, [0.13, y + 0.125, 0.8], [0.15, 0.125, 0.23], '#e0a03c');
    if (!far()) { boards(b, 0.14, 0.27, 3, y + 0.03, 0.07, 0.012, [WOOD_PALE]); pack(b, 0, y + 0.03, 0.205, 0.05, [0.12, 0.08, 0.11], '#e2c48c'); }
    pole(b, [0.2, y, 1.44], [0.2, 1.0, 1.44], 0.0085, '#e9edf0', { around: 6, bend: 0 });
    streamer(b, [0.2, 0.9, 1.432], 0.3, [0.17, 0.165], 3, 0.4, (k) => (k === 1 ? cream(b, 0) : team(b, 0)));
    hung(b, [-0.2, y - 0.08, 1.5], 0.9, DARK);
    someone(b, 'crew', [0.1, y + 0.1, 1.2], { s: 0.39, coat: '#f07a2c', hair: '#5b3a26', hat: 'dome', legs: '#3b4f6b' }, 0, 0.2, [
      { side: 1, hand: [0.155, y + 0.12, 1.25] }, { side: -1, hand: [0.045, y + 0.125, 1.25] },
    ]);
  });
  return b;
};

/** Étoiles : une lame de céramique posée sur des piliers de lumière ; un bras blanc y cueille les capsules. */
const quayGlow = (): Rig => {
  const b = new Rig(5306);
  const y = DECK_Y;
  b.joint('quay', [0, 0, 0], () => {
    for (const z of [0.18, 0.78, 1.34]) both((s) => {
      b.use(PEARL, { vary: 0, snow: 0 }).move(s * 0.15, -0.75, z, () => b.size(1, 1, 1.5, () => b.lathe(far() ? [[0.033, 0], [0.036, 0.72], [0.08, 0.99]] : [[0.03, 0], [0.034, 0.5], [0.036, 0.72], [0.07, 0.96], [0.08, 0.99]], 9)));
      if (!far()) glow(b, LIGHT, 2).move(s * 0.15, 0.04, z, () => b.size(1, 1, 1.5, () => b.lathe([[0.037, 0], [0.043, 0.005], [0.043, 0.02], [0.039, 0.025]], 9)));
    });
    // Le tablier : une lame aux bouts ronds, une rainure de lumière tout autour.
    const edge = (k: number, w: number, z0: number, z1: number): Vec3 => { const a = k * TAU; const c = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.42; const q = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.42; return [w * c, 0, lerp(z0, z1, (q + 1) / 2)]; };
    const slab = (w: number, z0: number, z1: number, low: number, high: number): void => {
      const n = far() ? 10 : 26;
      const ring = (h: number): Vec3[] => Array.from({ length: n }, (_, k) => { const p = edge(k / n, w, z0, z1); return [p[0], h, p[2]]; });
      const [p, q] = [ring(low), ring(high)];
      b.face([...q].reverse());
      for (let k = 0; k < n; k++) b.face([p[k], q[k], q[(k + 1) % n], p[(k + 1) % n]], 0.94);
    };
    b.use(CERAMIC, { vary: 0, snow: 0 }); slab(WIDE - 0.02, -0.14, PIER - 0.02, y - 0.07, y - 0.045);
    glow(b, LIGHT, 2); slab(WIDE - 0.012, -0.15, PIER - 0.01, y - 0.045, y - 0.026);
    b.use(CERAMIC, { vary: 0, snow: 0.8 }); slab(WIDE, -0.16, PIER, y - 0.026, y);
    ramp(b, CERAMIC, PEARL, WIDE - 0.03);
    // Un tapis à la couleur du joueur, bordé de lumière.
    block(b, WHITE, [0.05, y - 0.003, 0.7], [0.22, 0.007, 1.3], { tint: 1, vary: 0, snow: 0.6 });
    glow(b, LIGHT, 2); for (const x of [-0.068, 0.168]) b.move(x, y - 0.003, 0.7, () => b.box(0.008, 0.009, 1.3, { bevel: 0 }));
    // Des bornes d'amarrage : un galet blanc, un anneau qui luit.
    for (const z of [0.4, 1.34]) { b.use(CERAMIC, { vary: 0, snow: 0.5 }).move(-0.19, y, z, () => b.lathe(far() ? [[0.038, 0], [0.034, 0.08], [0, 0.1]] : [[0.038, 0], [0.03, 0.045], [0.04, 0.075], [0.026, 0.096], [0, 0.1]], 9)); if (!far()) glow(b, LIGHT, 2).move(-0.19, y + 0.04, z, () => b.lathe([[0.029, 0], [0.036, 0.004], [0.036, 0.012], [0.03, 0.016]], 9)); coil(b, -0.19, y, z, 0.06); }

    // Le bras : une tige, un genou lumineux, une pince d'où pend un fil de lumière.
    const [px, pz]: number[] = [-0.1, 0.98];
    b.use(PEARL, { vary: 0, snow: 0.2 }).move(px, y, pz, () => b.lathe([[0.075, 0], [0.06, 0.02], [0.034, 0.05], [0.03, 0.42], [0.042, 0.44]], 10));
    const tip: Vec3 = [px, 1.05, pz + 0.44];
    crane(b, [px, y + 0.44, pz], tip, {
      way: 1, hook: PEARL, rope: LIGHT,
      jib: () => {
        const h = y + 0.44;
        b.use(CERAMIC, { vary: 0, snow: 0.4 }).tube([[px, h, pz], [px, h + 0.16, pz - 0.05], [px, h + 0.31, pz + 0.05], [px, h + 0.37, pz + 0.24], [px, tip[1] + 0.02, tip[2]]], [0.042, 0.04, 0.034, 0.026, 0.02], 8);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).tube([[px, h + 0.05, pz - 0.016], [px, h + 0.12, pz - 0.038]], [0.044, 0.0435], 8);
        glow(b, LIGHT, 2);
        for (const [q, r] of [[[px, h + 0.001, pz], 0.05], [[px, h + 0.31, pz + 0.05], 0.041]] as ReadonlyArray<readonly [Vec3, number]>) b.move(...q, () => b.lathe([[r * 0.85, -0.009], [r, -0.006], [r, 0.006], [r * 0.85, 0.009]], 10));
        b.move(tip[0], tip[1] + 0.004, tip[2], () => b.lathe([[0.012, -0.01], [0.034, -0.004], [0.034, 0.006], [0.012, 0.01]], 10));
      },
      parcel: ([x, h, z]) => b.move(x, h - 0.09, z, () => b.pitch(Math.PI / 2, () => {
        b.use(CERAMIC, { vary: 0, snow: 0.4 }).lathe([[0, -0.08], [0.036, -0.066], [0.05, -0.036], [0.05, -0.015]], 9);
        glow(b, '#ffb347', 2).lathe([[0.047, -0.015], [0.047, 0.015]], 9);
        b.use(CERAMIC, { vary: 0, snow: 0.4 }).lathe([[0.05, 0.015], [0.05, 0.036], [0.036, 0.066], [0, 0.08]], 9);
      })),
    });
    // Des capsules sur leur berceau, deux mâts de lumière, un anneau qui veille, une flamme.
    for (const [k, [x, z]] of [[0.1, 0.3], [0.1, 0.44], [0.1, 0.58]].entries()) b.move(x, y + 0.05, z, () => b.roll(Math.PI / 2, () => {
      b.use(CERAMIC, { vary: 0, snow: 0.5 }).lathe(far() ? [[0, -0.08], [0.05, -0.04], [0.05, 0.04], [0, 0.08]] : [[0, -0.08], [0.036, -0.066], [0.05, -0.036], [0.05, 0.036], [0.036, 0.066], [0, 0.08]], far() ? 7 : 9);
      glow(b, ['#ff8fb8', LIGHT, '#b7f06a'][k], 2).lathe(far() ? [[0.0525, -0.012], [0.0525, 0.012]] : [[0.05, -0.014], [0.0525, -0.012], [0.0525, 0.012], [0.05, 0.014]], far() ? 7 : 9);
    }));
    for (const z of [0.06, 1.42]) { b.use(PEARL, { vary: 0, snow: 0.2 }).tube([[0.2, y, z], [0.215, y + 0.3, z], [0.17, y + 0.46, z]], [0.014, 0.01, 0.007], 6); glow(b, '#fff0c0', 3).move(0.16, y + 0.455, z, () => b.ball(0.026, 0.026, 0.026, { detail: far() ? 0 : 1 })); }
    b.joint('swing', [0.16, y + 0.42, 1.42], () => { b.use(PEARL, { vary: 0, snow: 0 }).tube([[0.16, y + 0.43, 1.42], [0.16, y + 0.37, 1.42]], 0.004, 3); glow(b, LIGHT, 3).move(0.16, y + 0.34, 1.42, () => b.ball(0.017, 0.032, 0.017, { detail: 0 })); });
    b.use(PEARL, { vary: 0, snow: 0.2 }).tube([[0.2, y, 1.16], [0.2, 1.06, 1.16]], [0.012, 0.007], 6);
    streamer(b, [0.2, 1.04, 1.153], 0.36, [0.16, 0.05], 4, 0.4);
    b.joint('blink', [0.2, 1.085, 1.16], () => void glow(b, LIGHT, 3).move(0.2, 1.085, 1.16, () => b.ball(0.016, 0.02, 0.016, { detail: 0 })), 1, 0.2);
    someone(b, 'crew', [0.06, y + 0.1, 0.8], { s: 0.39, coat: '#eaf0f7', hair: '#3a2a22', hat: 'dome', legs: '#46536b', back: true }, 0, 0.2, [
      { side: 1, hand: [0.0, y + 0.12, 0.75] }, { side: -1, hand: [0.115, y + 0.125, 0.75] },
    ]);
  });
  return b;
};

/** Ce que la mer garde un moment après un naufrage : une caisse et un tonneau, le milieu à fleur d'eau. */
const floatingCrate = (): MeshData => { const b = new Builder(5401); chest(b, 0, -0.075, 0, 0.13, 0); return b.build(0.2); };
const floatingKeg = (): MeshData => { const b = new Builder(5402); b.roll(Math.PI / 2, () => keg(b, 0, -0.065, 0, 0.055, 0.13)); return b.build(0.2); };

export const FLOTSAM: Record<string, () => MeshData> = { flotsam1: floatingCrate, flotsam2: floatingKeg };
export const SHIPS: Record<string, () => Rig> = {
  ship1: canoe, ship2: galley, ship3: caravel, ship4: steamer, ship5: coaster, ship6: glider,
  quay1: quayLogs, quay2: quayPlanks, quay3: quayStone, quay4: quayIron, quay5: quayConcrete, quay6: quayGlow,
};
