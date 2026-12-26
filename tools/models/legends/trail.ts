import { blade, BONE, BRONZE, CORD, CREAM, far, LEATHER, round, SHINE, STILL, TEAM, type Ring } from '../folk.ts';
import { ostrich, quill } from '../folk/medieval.ts';
import { curve, forth, piece, polar, wheel } from '../folk/riders.ts';
import { jewel, petal, piece as glazed, seam } from '../folk/stars.ts';
import { lerp, type Vec3 } from '../lib/engine/math.ts';
import type { Builder } from '../lib/engine/mesh.ts';
import { beam, clay, crown, crystal, dyed, GLAZE, honey, laurel, light, METAL, old, ribbon, ringed, SIDES, TAU, worn, type Make, type Paint } from './kit.ts';

/**
 * Qui a vu toute l'île : une très longue écharpe au vent, un grand sac et sa couverture roulée, une perche où pend une lanterne,
 * un chapeau à large bord. Le bissac de peau devient hotte, besace de pèlerin, malle d'aéronaute, sac d'expédition, conque.
 */

const STRAW = '#e2b660';
const FELT = '#7d5637';
const PAPER = '#f4e3bb';
const BRASS = '#d79f38';
const IRON = '#5a6069';
const CHROME = ['#e2ecf1', '#7b8fa0', '#b9c7d0'] as const;
const team: Paint = (b) => void dyed(b);
const shade: Paint = (b) => void dyed(b, '#d6cbc2');
const cream: Paint = (b) => void b.use(CREAM, STILL);
const hide: Paint = (b) => void b.use(LEATHER, STILL);
const gloss = (color: string): Paint => (b) => void b.use(color, { vary: 0.012, snow: 0 });
const matt = (color: string): Paint => (b) => void b.use(color, STILL);
const metal = (color: string): Paint => (b) => void b.use(color, METAL);
const glow: Paint = (b) => void b.use('#ffc861', { ...GLAZE, glow: 2 });

// ------------------------------------------------------- ce qu'il emporte partout

/** Une boussole, tournée vers +z. */
function dial(b: Builder, r = 0.04, rim: Paint = old, face: Paint = cream): void {
  forth(b, () => {
    rim(b);
    b.lathe(far() ? [[r, -0.008], [r, 0.012]] : [[r * 0.9, -0.01], [r, -0.006], [r, 0.012], [r * 0.82, 0.015]], 12);
    face(b);
    b.lathe([[r * 0.86, 0.01], [0, 0.0115]], 12);
  });
  if (far()) return;
  for (const s of SIDES) { (s > 0 ? matt('#c8372d') : matt('#33343d'))(b); b.move(0, 0, 0.014, () => b.roll(0.5 + (s > 0 ? 0 : Math.PI), () => blade(b, [[-0.002, r * 0.2, 0.002], [r * 0.7, 0, 0]]))); }
}
/** Une carte roulée, le long de y. */
function scroll(b: Builder, long: number, r: number, paper: Paint, band: Paint): void {
  paper(b);
  b.lathe(far() ? [[r, 0], [r, long], [0, long]] : [[r * 0.5, 0.004], [r, 0], [r, long], [r * 0.5, long - 0.004], [0, long - 0.012]], 8);
  if (far()) return;
  band(b);
  b.move(0, long * 0.42, 0, () => b.lathe([[r, 0], [r * 1.16, 0.003], [r * 1.16, long * 0.11], [r, long * 0.12]], 8));
}
/** Une longue-vue repliée, le long de y. */
function glass(b: Builder, body: Paint, trim: Paint, lens: Paint, big = 1): void {
  b.size(big, big, big, () => {
    trim(b);
    b.lathe(far() ? [[0.026, 0], [0.026, 0.03]] : [[0.019, 0], [0.028, 0.002], [0.028, 0.018], [0.024, 0.024]], 9);
    body(b);
    b.lathe([[0.0245, 0.02], [0.0235, 0.115]], 9);
    trim(b);
    b.lathe(far() ? [[0.019, 0.115], [0.016, 0.21]] : [[0.026, 0.112], [0.026, 0.124], [0.0185, 0.126], [0.0185, 0.17], [0.021, 0.172], [0.021, 0.18], [0.0145, 0.182], [0.0145, 0.214], [0.019, 0.218], [0.017, 0.226]], 9);
    lens(b);
    b.move(0, 0.001, 0, () => b.lathe([[0, -0.002], [0.02, 0.002]], 9));
  });
}
/** Une coquille Saint-Jacques, tournée vers +z, la charnière en bas. */
function shell(b: Builder, r: number, paint: Paint, vein: Paint): void {
  const n = far() ? 4 : 7;
  for (let k = 0; k < n; k++) {
    const a = (k / (n - 1) - 0.5) * 2.2;
    (k % 2 ? vein : paint)(b);
    b.roll(-a, () => blade(b, [[-0.01, r * 0.07, 0.004], [r * 0.8, r * (1.55 / n), 0.013], [r, r * (0.9 / n), 0.004]]));
  }
  paint(b);
  b.move(0, -0.012, 0.002, () => b.box(r * 0.5, r * 0.2, 0.014, { bevel: 0.003, middle: true }));
}
/** Des lunettes, tournées vers +z. */
function goggles(b: Builder, rim: Paint, lens: Paint, r = 0.052, gap = 0.064): void {
  for (const s of SIDES) b.move(s * gap, 0, -Math.abs(gap) * 0.12, () => b.turn(s * 0.24, () => forth(b, () => {
    rim(b);
    b.lathe(far() ? [[r, -0.01], [r * 0.92, 0.03]] : [[r * 0.86, -0.014], [r, -0.008], [r, 0.022], [r * 0.8, 0.032], [r * 0.72, 0.024]], 12);
    lens(b);
    b.lathe([[r * 0.76, 0.02], [0, 0.028]], 12);
  })));
  rim(b);
  b.move(0, 0, 0.004, () => b.box(gap * 0.6, 0.014, 0.012, { bevel: 0.003, middle: true }));
}

/** La perche du sac : elle passe derrière l'épaule gauche et s'arrondit en crosse, la lanterne pend au bout. */
const HOOK: Vec3 = [0.5, 0.665, -0.33];
function pole(b: Builder, wood: Paint, ring: Paint, lamp: () => void, thick = 0.0165): void {
  const up = curve(far() ? 2 : 5, [0.11, -0.09, -0.27], [0.2, 0.18, -0.31], [0.29, 0.42, -0.35], [0.325, 0.62, -0.36]);
  const over = curve(far() ? 2 : 6, [0.325, 0.62, -0.36], [0.36, 0.83, -0.37], [0.5, 0.83, -0.34], [HOOK[0], HOOK[1] + 0.02, HOOK[2]]);
  wood(b);
  b.tube([...up, ...over.slice(1)], [...up.map((_, k) => lerp(thick * 1.2, thick, k / (up.length - 1))), ...over.slice(1).map((_, k) => lerp(thick, thick * 0.62, k / (over.length - 2)))], 6);
  if (!far()) for (const k of [2, 4]) { ring(b); b.tube([up[k], up[k].map((v, i) => lerp(v, (up[k + 1] ?? over[1])[i], 0.18)) as unknown as Vec3], thick * 1.45, 7); }
  b.move(...HOOK, lamp);
}
interface Lamp { cap: Paint; frame: Paint; tall?: number; r?: number; pane?: Paint; ribs?: number }
/** Une lanterne pendue à l'origine, allumée. */
function lantern(b: Builder, { cap, frame, tall = 0.12, r = 0.052, pane = glow, ribs = 5 }: Lamp): void {
  frame(b);
  b.tube([[0, 0.03, 0], [0, -0.03, 0]], 0.0055, 4);
  cap(b);
  b.move(0, -0.026, 0, () => b.lathe(far() ? [[r * 1.2, -0.034], [0, 0.012]] : [[r * 0.7, -0.034], [r * 1.24, -0.038], [r * 1.16, -0.026], [r * 0.45, -0.004], [r * 0.4, 0.008], [0, 0.014]], 10));
  pane(b);
  b.move(0, -0.058 - tall * 0.5, 0, () => b.lathe([[r * 0.66, -tall * 0.5], [r * 0.88, 0], [r * 0.66, tall * 0.5]], 10));
  cap(b);
  b.move(0, -0.06 - tall, 0, () => b.lathe(far() ? [[0, -0.018], [r, -0.012], [r, 0.008]] : [[0, -0.02], [r * 0.8, -0.018], [r * 1.05, -0.008], [r * 1.02, 0.008], [r * 0.6, 0.012]], 10));
  if (!far()) round(ribs, (a) => { frame(b); b.tube([polar(a, r * 0.74, -0.06), polar(a, r * 0.97, -0.06 - tall * 0.5), polar(a, r * 0.8, -0.06 - tall)], 0.0048, 4); });
}

/** Une couverture roulée, couchée en travers du sac. */
function roll(b: Builder, y: number, z: number, wide: number, r: number, cloth: Paint, stripe: Paint, strap: Paint): void {
  b.move(0, y, z, () => b.roll(Math.PI / 2, () => {
    const w = wide / 2;
    cloth(b);
    b.lathe(far() ? [[0, -w], [r, -w + 0.004], [r, w - 0.004], [0, w]] : [[r * 0.5, -w + 0.008], [r * 0.8, -w], [r, -w + 0.012], [r, w - 0.012], [r * 0.8, w], [r * 0.5, w - 0.008]], 11);
    if (far()) return;
    // La spirale des bouts, les rayures, les sangles.
    for (const s of SIDES) { stripe(b); b.lathe([[r * 0.52, s * (w - 0.004)], [0, s * (w - 0.002)]].sort((p, q) => (s > 0 ? 0 : p[0] - q[0])) as Ring, 9); }
    for (const x of [-0.78, 0.78]) { stripe(b); b.lathe([[r * 1.012, x * w - 0.012], [r * 1.012, x * w + 0.012]], 11); }
    for (const x of [-0.42, 0.42]) { strap(b); b.lathe([[r, x * w - 0.014], [r * 1.09, x * w - 0.011], [r * 1.09, x * w + 0.011], [r, x * w + 0.014]], 11); }
  }));
}
/** Les bretelles, des épaules aux hanches. */
function straps(b: Builder, paint: Paint, buckle: Paint, r = 0.166): void {
  for (const s of SIDES) {
    paint(b);
    b.tube(curve(far() ? 3 : 6, [s * 0.1, 0.2, -0.13], [s * 0.125, 0.29, 0.02], [s * 0.115, 0.17, r * 1.02], [s * 0.15, 0.03, r * 0.55]), 0.0165, 5);
    if (!far()) { buckle(b); b.move(s * 0.116, 0.148, r * 0.9, () => b.turn(s * 0.6, () => b.box(0.036, 0.024, 0.014, { bevel: 0.003, middle: true }))); }
  }
}
/** L'écharpe autour du cou, avec un pan court sur la poitrine. */
function wrap(b: Builder, cloth: Paint, stripe: Paint, r = 0.115): void {
  const n = far() ? 9 : 16;
  const fold = (lean: number, y: number, fat: number, big: number, paint: Paint): void => {
    paint(b);
    const ring = Array.from({ length: n + 1 }, (_, k): Vec3 => polar((k / n) * TAU, big, y + Math.cos((k / n) * TAU) * lean));
    b.tube(ring, fat, 6);
  };
  fold(-0.02, 0.222, 0.04, r * 1.08, cloth);
  if (!far()) fold(0.012, 0.25, 0.03, r * 0.98, stripe);
  // Le nœud, et le pan qui pend.
  cloth(b);
  if (!far()) b.move(-0.075, 0.196, 0.128, () => b.ball(0.035, 0.03, 0.03, { detail: 1 }));
  const end = ribbon(b, [[-0.078, 0.19, 0.142], [-0.085, 0.13, 0.17], [-0.08, 0.06, 0.182]], 0.034, [1, 0, 0.35], () => cloth(b)).at(-1)!;
  if (!far()) for (let k = 0; k < 4; k++) { stripe(b); const f = (k + 0.5) / 4; b.move(lerp(end[0][0], end[1][0], f), end[0][1], lerp(end[0][2], end[1][2], f), () => b.pitch(Math.PI, () => blade(b, [[-0.004, 0.006, 0.003], [0.024, 0.003, 0.002]]))); }
}

// ------------------------------------------------------- l'écharpe au vent

type Weave = (k: number, f: number, sway: number) => void;
const wind = (color: string, sway: number, own = true): Paint => (b) => void b.use(color, own ? { ...TEAM, sway } : { ...STILL, sway });
/** Deux longs pans qui partent vers la droite et l'arrière. `weave` peint le tissu, `end` finit chaque bout. */
function scarf(b: Builder, weave: Weave, end: (s: number, edge: readonly Vec3[]) => void, wide = 0.078): void {
  const n = far() ? 6 : 16;
  const tails: ReadonlyArray<readonly [number, readonly [Vec3, Vec3, Vec3, Vec3], number]> = [
    [0, [[-0.03, 0.055, 0.03], [-0.3, 0.13, -0.05], [-0.52, -0.02, -0.3], [-0.9, 0.09, -0.46]], 1],
    [1, [[-0.02, 0.05, 0.012], [-0.16, 0.08, -0.16], [-0.34, -0.1, -0.34], [-0.55, -0.05, -0.62]], 0.86],
  ];
  for (const [which, [p, q, r, s], big] of tails) {
    const path = curve(n, p, q, r, s).map(([x, y, z], k): Vec3 => { const f = k / n; return [x, y + Math.sin(f * 7.5 + which * 2) * 0.032 * f, z + Math.cos(f * 7.5 + which * 2) * 0.03 * f]; });
    const edge = ribbon(b, path, (f) => wide * big * lerp(0.55, 1.08, f ** 0.6), (f) => { const t = lerp(0.7, 1.3, f ** 0.5) + Math.sin(f * 6 + which) * 0.26; return [Math.sin(t) * 0.55, Math.cos(t), -Math.sin(t) * 0.83]; }, (k, f) => weave(k, f, 0.03 + 0.15 * f));
    end(which, edge[edge.length - 1]);
  }
}
/** Des franges au bout de l'écharpe. */
function fringe(b: Builder, edge: readonly Vec3[], n: number, long: number, paint: (k: number) => void, way: Vec3 = [-0.75, -0.25, -0.45]): void {
  const m = far() ? Math.ceil(n / 2) : n;
  for (let k = 0; k < m; k++) {
    const f = (k + 0.5) / m;
    paint(k);
    b.blade(edge[0].map((v, i) => lerp(v, edge[1][i], f)) as unknown as Vec3, way, long * (0.85 + b.random() * 0.3), 0.115 / m, [0.2, 0.9, 0.3]);
  }
}
const bands = (b: Builder, base: string, mark: Paint | undefined, at: (f: number) => boolean): Weave => (_, f, sway) => {
  if (mark && at(f)) { mark(b); return; }
  wind(base, sway)(b);
};
const flow1 = piece(9311, (b) => {
  // Des bandes de laine et d'écorce tressées, des os au bout.
  scarf(b, (k, f, sway) => (f > 0.3 && k % 5 === 3 ? wind('#e8c48a', sway, false) : f > 0.3 && k % 5 === 4 ? wind('#6b4630', sway, false) : wind(k % 2 ? '#ffffff' : '#efe6dc', sway))(b), (_, edge) => {
    fringe(b, edge, 6, 0.12, (k) => (k % 2 ? wind('#e8c48a', 0.18, false) : wind('#ffffff', 0.18))(b));
    if (!far()) for (const f of [0.15, 0.85]) b.use(BONE, { ...STILL, sway: 0.18 }).move(...(edge[0].map((v, i) => lerp(v, edge[1][i], f)) as unknown as Vec3), () => b.ball(0.016, 0.016, 0.016, { detail: 0 }));
  });
});
const flow2 = piece(9312, (b) => {
  scarf(b, bands(b, '#ffffff', (c) => void c.use('#fbf0d8', { ...STILL, sway: 0.12 }), (f) => (f > 0.5 && f < 0.57) || (f > 0.68 && f < 0.75) || (f > 0.86 && f < 0.93)), (_, edge) => {
    fringe(b, edge, 7, 0.1, (k) => (k % 2 ? wind('#fbf0d8', 0.18, false) : wind('#ffffff', 0.18))(b));
    if (!far()) for (const e of edge) b.use(SHINE, { ...METAL, sway: 0.18 }).move(...e, () => b.ball(0.018, 0.018, 0.018, { detail: 0 }));
  }, 0.082);
});
const flow3 = piece(9313, (b) => {
  scarf(b, (k, f, sway) => (f > 0.2 && k % 4 === 2 ? wind('#e7b445', sway, false) : wind(k % 2 ? '#ffffff' : '#ece2d8', sway))(b), (_, edge) =>
    fringe(b, edge, 8, 0.115, (k) => (k % 2 ? wind('#e7b445', 0.18, false) : wind('#ffffff', 0.18))(b)), 0.082);
});
const flow4 = piece(9314, (b) => {
  // De la soie, longue et bordée de blanc.
  scarf(b, (_, f, sway) => (f > 0.8 && f < 0.9 ? wind('#fff6e2', sway, false) : f > 0.66 && f < 0.72 ? wind('#2c3a63', sway, false) : wind('#ffffff', sway))(b), (_, edge) =>
    fringe(b, edge, 9, 0.08, (k) => (k % 2 ? wind('#fff6e2', 0.18, false) : wind('#ffffff', 0.18))(b)), 0.088);
});
const flow5 = piece(9315, (b) => {
  // De grosses rayures de tricot.
  scarf(b, (k, f, sway) => (f > 0.12 && Math.floor(k / 2) % 3 === 2 ? wind('#fbf1dd', sway, false) : f > 0.12 && Math.floor(k / 2) % 6 === 4 ? wind('#2f7a86', sway, false) : wind('#ffffff', sway))(b), (_, edge) => {
    if (far()) return;
    for (const f of [0.05, 0.5, 0.95]) b.use('#e8b13c', { ...STILL, sway: 0.18 }).move(...(edge[0].map((v, i) => lerp(v, edge[1][i], f)) as unknown as Vec3), () => b.ball(0.026, 0.026, 0.026, { detail: 1 }));
  }, 0.09);
});
const flow6 = glazed(9316, (b) => {
  // Un voile bordé de lumière, qui finit en pointe.
  scarf(b, (_, f, sway) => (f > 0.86 ? (c: Builder) => void c.use('#8ff0e2', { ...GLAZE, glow: 3, sway }) : wind(f > 0.5 ? '#fff4ec' : '#ffffff', sway))(b), (_, edge) => {
    b.use('#cffff6', { ...GLAZE, glow: 2, sway: 0.18 });
    fringe(b, edge, 3, 0.14, () => undefined);
    if (!far()) for (const e of edge) b.move(...e, () => b.ball(0.014, 0.014, 0.014, { detail: 0 }));
  }, 0.086);
});

// ------------------------------------------------------- les chapeaux de route

/** Une étoffe tournée dont le profil change avec l'angle : les bords relevés d'un côté. */
function swept(b: Builder, n: number, line: (a: number) => Ring, paint: (j: number) => void): void {
  const m = far() ? Math.ceil(n * 0.6) : n;
  for (let k = 0; k < m; k++) {
    const [p, q] = [(k / m) * TAU, ((k + 1) / m) * TAU];
    const [u, v] = [line(p), line(q)];
    for (let j = 0; j + 1 < u.length; j++) {
      paint(j);
      b.face([polar(p, ...u[j]), polar(q, ...v[j]), polar(q, ...v[j + 1]), polar(p, ...u[j + 1])], k % 2 ? 1 : 0.97);
    }
  }
}
const hat1 = piece(9301, (b) => {
  crown(b, () => {
    // Un cône de paille en trois rangs, le dessous plus sombre.
    b.use('#9c7434', STILL).lathe([[0.21, 0.0], [0.36, -0.036]], 16);
    const tiers: ReadonlyArray<readonly [number, number, number, number, string]> = [[0.37, -0.038, 0.25, 0.066, STRAW], [0.276, 0.042, 0.155, 0.146, '#d6a64e'], [0.175, 0.122, 0.0, 0.262, '#eec679']];
    for (const [r0, y0, r1, y1, color] of tiers) {
      b.use(color, { vary: 0.05, snow: 0.2 }).lathe(far() ? [[r0, y0], [r1, y1]] : [[r0 - 0.012, y0 - 0.008], [r0, y0], [r1, y1]], far() ? 12 : 18);
      if (!far() && r0 > 0.3) round(20, (a) => { b.use(color, { vary: 0.09, snow: 0.2 }); b.blade(polar(a + 0.1, r0 - 0.02, y0 + 0.012), [Math.sin(a), -0.5, Math.cos(a)], 0.045, r0 * 0.2, [Math.sin(a) * 0.4, 1, Math.cos(a) * 0.4]); });
    }
    dyed(b).lathe([[0.292, 0.044], [0.25, 0.084]], 18);
    laurel(b, 0.294, 0.026);
    // Les lunettes de neige en os, relevées sur le devant.
    b.move(0, 0.1, 0.244, () => b.pitch(-0.74, () => {
      b.use(BONE, STILL).box(0.23, 0.062, 0.026, { bevel: 0.014, middle: true });
      for (const s of SIDES) b.use('#33241c', STILL).move(s * 0.056, 0.002, 0.014, () => b.box(0.075, 0.012, 0.006, { bevel: 0, middle: true }));
    }));
    if (!far()) b.move(0, 0.256, 0, () => { b.use(CORD, STILL).ball(0.026, 0.02, 0.026, { detail: 1 }); });
    const barred = (k: number): void => void b.use(k % 2 ? '#4b3a30' : '#f4e6ca', STILL);
    quill(b, curve(far() ? 5 : 9, [-0.2, 0.12, -0.06], [-0.32, 0.28, -0.1], [-0.38, 0.42, -0.24], [-0.36, 0.42, -0.44]), 0.034, [-0.6, 0.5, 0.75], barred);
  }, -0.3);
}, 0.25);

/** Le pétase du messager, ses deux ailes blanches. */
const hat2 = piece(9302, (b) => {
  crown(b, () => {
    b.use('#a9793f', STILL).lathe([[0.2, 0.0], [0.348, 0.006]], 18);
    b.use('#caa05c', { vary: 0.02, snow: 0.2 });
    b.lathe(far() ? [[0.36, 0.006], [0.27, 0.022]] : [[0.346, 0.002], [0.361, 0.008], [0.352, 0.022], [0.27, 0.022]], 20);
    dyed(b).lathe(far() ? [[0.27, 0.02], [0.24, 0.12], [0.13, 0.19], [0, 0.206]] : [[0.27, 0.02], [0.262, 0.08], [0.226, 0.14], [0.13, 0.19], [0.03, 0.206], [0, 0.206]], 18);
    if (!far()) { b.use(SHINE, METAL).lathe([[0.364, 0.004], [0.369, 0.011], [0.359, 0.02]], 20); b.move(0, 0.2, 0, () => b.lathe([[0.03, 0], [0.022, 0.018], [0, 0.03]], 8)); }
    laurel(b, 0.276, 0.034);
    // Les ailes.
    for (const s of SIDES) b.move(s * 0.262, 0.075, 0.03, () => b.turn(s * 0.5, () => {
      old(b);
      b.ball(0.026, 0.036, 0.04, { detail: 1 });
      const n = far() ? 3 : 6;
      for (let k = 0; k < n; k++) {
        const f = k / (n - 1);
        b.roll(-s * lerp(0.12, 1.15, f), () => b.pitch(lerp(-0.2, -0.75, f), () => {
          (k % 3 === 2 ? team : (c: Builder) => void c.use('#fffaf0', STILL))(b);
          blade(b, [[0.0, 0.018, 0.009], [0.1 + 0.05 * (1 - f), far() ? 0.05 : 0.036, 0.011], [lerp(0.31, 0.16, f), 0, 0]]);
        }));
      }
    }));
  }, -0.28);
}, 0.25);

/** Le chapeau du pèlerin, relevé devant, et sa coquille. */
const hat3 = piece(9303, (b) => {
  crown(b, () => {
    const up = (a: number): number => Math.max(0, Math.cos(a)) ** 2;
    const edge = (a: number): readonly [number, number] => [lerp(0.415, 0.322, up(a)), lerp(-0.03, 0.15, up(a))];
    swept(b, 22, (a) => [[0.24, -0.012], [lerp(0.34, 0.302, up(a)), lerp(-0.022, 0.05, up(a))], [edge(a)[0], edge(a)[1] - 0.006], edge(a), [lerp(0.34, 0.286, up(a)), lerp(-0.004, 0.066, up(a))], [0.26, 0.016]], (j) => b.use(j < 2 ? '#5d3d27' : FELT, { vary: 0.02, snow: j < 2 ? 0 : 0.2 }));
    dyed(b).lathe(far() ? [[0.262, 0.012], [0.24, 0.13], [0.14, 0.196], [0, 0.206]] : [[0.262, 0.01], [0.258, 0.08], [0.23, 0.146], [0.14, 0.196], [0.04, 0.208], [0, 0.206]], 18);
    laurel(b, 0.272, 0.04);
    b.move(0, 0.085, 0.318, () => b.pitch(-0.1, () => shell(b, 0.092, (c) => void c.use('#fff3dc', STILL), (c) => void c.use('#f2cfa4', STILL))));
    // Les enseignes de plomb des lieux qu'il a vus, et une plume.
    if (!far()) for (const [a, paint] of [[0.82, old], [1.14, metal('#9aa6b2')], [-0.82, metal('#9aa6b2')], [-1.16, old]] as const) b.move(...polar(a, 0.268, 0.105), () => b.turn(a, () => b.pitch(-0.14, () => { paint(b); forth(b, () => b.lathe([[0.022, 0], [0.018, 0.008], [0, 0.01]], a > 1 || a < -1 ? 4 : 7, { smooth: false })); })));
    quill(b, curve(far() ? 5 : 9, [-0.25, 0.07, -0.03], [-0.36, 0.2, -0.06], [-0.42, 0.3, -0.24], [-0.38, 0.26, -0.45]), 0.036, [-0.6, 0.5, 0.75], (k) => (k % 3 === 1 ? matt('#5d7f8c') : cream)(b));
  }, -0.16);
}, 0.25);

/** Le haut-de-forme de l'aéronaute, un peu cabossé, ses lunettes de laiton et la carte glissée au ruban. */
const hat4 = piece(9304, (b) => {
  crown(b, () => {
    b.use('#3a2a23', STILL).lathe([[0.22, -0.004], [0.355, 0.0]], 18);
    const roll = (a: number): number => Math.sin(a) ** 2 * 0.05;
    swept(b, 22, (a) => [[0.35, roll(a) - 0.004], [0.366, roll(a) + 0.006], [0.352, roll(a) + 0.016], [0.25, 0.016]], () => b.use('#5a3f33', { vary: 0.02, snow: 0.2 }));
    b.use('#6a4a3b', { vary: 0.02, snow: 0.2 });
    b.move(0, 0.01, 0, () => b.lathe(far() ? [[0.252, 0], [0.24, 0.16], [0.262, 0.33], [0, 0.34]] : [[0.254, 0], [0.24, 0.07], [0.236, 0.17], [0.25, 0.28], [0.266, 0.325], [0.25, 0.338], [0.12, 0.33], [0, 0.326]], 18));
    dyed(b).lathe([[0.256, 0.018], [0.25, 0.05], [0.246, 0.108], [0.24, 0.112]], 18);
    laurel(b, 0.262, 0.022);
    // Les lunettes, au-dessus du ruban.
    b.move(0, 0.158, 0.236, () => b.pitch(0.02, () => goggles(b, metal(BRASS), (c) => void c.use('#7fd0d8', { ...METAL, glow: 1 }), 0.056, 0.066)));
    if (!far()) { hide(b); b.move(0, 0.158, 0, () => b.lathe([[0.24, -0.014], [0.246, -0.012], [0.246, 0.012], [0.24, 0.014]], 16)); }
    // La carte, et deux plumes.
    b.move(-0.225, 0.05, 0.1, () => b.turn(-1.1, () => b.roll(0.26, () => { b.use(PAPER, STILL).box(0.085, 0.13, 0.01, { bevel: 0, middle: true }); if (!far()) { b.use('#c8372d', STILL).move(0.01, 0.034, 0.007, () => b.box(0.05, 0.007, 0.003, { bevel: 0, middle: true })); b.use('#4a7f8c', STILL).move(-0.008, 0.012, 0.007, () => b.box(0.045, 0.007, 0.003, { bevel: 0, middle: true })); } })));
    ostrich(b, curve(far() ? 4 : 8, [0.235, 0.06, -0.03], [0.34, 0.22, -0.06], [0.36, 0.42, -0.2], [0.27, 0.42, -0.42]), 0.075, 0.5, () => team(b));
    if (!far()) ostrich(b, curve(7, [0.225, 0.06, -0.07], [0.3, 0.18, -0.14], [0.3, 0.3, -0.28], [0.22, 0.26, -0.46]), 0.06, 0.8, () => cream(b));
  }, -0.15);
}, 0.25);

/** Le casque d'expédition : la grosse lampe, l'antenne et son fanion. */
const hat5 = piece(9305, (b) => {
  crown(b, () => {
    gloss('#d9cdb2')(b);
    b.lathe([[0.22, -0.01], [0.33, -0.034]], 18);
    swept(b, 22, (a) => { const long = 0.34 + Math.max(0, -Math.cos(a)) * 0.07; return [[long - 0.014, -0.042], [long, -0.032], [0.27, 0.012]]; }, () => gloss('#fbf1dd')(b));
    gloss('#fbf1dd')(b);
    b.lathe(far() ? [[0.272, 0.01], [0.25, 0.12], [0.15, 0.2], [0, 0.222]] : [[0.272, 0.01], [0.27, 0.07], [0.244, 0.13], [0.19, 0.178], [0.11, 0.21], [0, 0.222]], 18);
    dyed(b).lathe([[0.277, 0.034], [0.276, 0.072], [0.268, 0.082]], 18);
    // Une crête teinte d'avant en arrière.
    const ridge = curve(far() ? 4 : 9, [0, 0.07, 0.274], [0, 0.29, 0.19], [0, 0.29, -0.19], [0, 0.07, -0.274]);
    dyed(b).tube(ridge, 0.024, 6);
    laurel(b, 0.281, 0.018);
    b.move(0, 0.112, 0.266, () => b.pitch(-0.3, () => forth(b, () => {
      gloss(CHROME[2])(b);
      b.lathe(far() ? [[0.066, -0.02], [0.062, 0.04]] : [[0.04, -0.03], [0.066, -0.006], [0.07, 0.032], [0.06, 0.044], [0.05, 0.034]], 13);
      b.use('#ffe1a0', { ...GLAZE, glow: 2 }).lathe([[0.056, 0.03], [0.03, 0.044], [0, 0.048]], 13);
    })));
    // L'antenne et le fanion.
    gloss(CHROME[1])(b);
    b.tube([[-0.235, 0.05, -0.08], [-0.275, 0.24, -0.11], [-0.3, 0.5, -0.17]], [0.013, 0.008, 0.005], 5);
    b.use('#e8b13c', GLAZE).move(-0.3, 0.5, -0.17, () => b.lathe(far() ? [[0, -0.022], [0.022, 0], [0, 0.022]] : [[0, -0.022], [0.019, -0.01], [0.021, 0.004], [0, 0.023]], 7));
    ribbon(b, [[-0.292, 0.425, -0.15], [-0.34, 0.42, -0.25], [-0.36, 0.42, -0.36]], (f) => 0.05 * (1 - f * 0.9), [0, 1, -0.1], () => wind('#ffffff', 0.12)(b));
    if (!far()) for (const s of SIDES) { gloss(CHROME[2])(b); b.move(s * 0.278, 0.052, 0, () => b.turn(s * Math.PI / 2, () => forth(b, () => b.lathe([[0.03, 0], [0.026, 0.012], [0, 0.018]], 9)))); }
  }, -0.27);
}, 0.25);

/** Un large chapeau de pétales, une rose des vents de cristal au sommet. */
const hat6 = glazed(9306, (b) => {
  crown(b, () => {
    dyed(b);
    wheel(b, [[0.25, -0.02], [0.262, 0.03], [0.24, 0.1], [0.18, 0.156], [0.09, 0.186], [0, 0.194]], 20);
    const n = far() ? 6 : 9;
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * TAU;
      petal(b, a, [[0.236, 0.05, 0.1], [0.31, 0.044, 0.118], [0.385, 0.012, 0.075], [0.425, 0.004, 0]], k % 2 ? clay : team, k % 2 ? (c) => void c.use('#e6ded2', GLAZE) : shade, { nv: 4, nu: 2, thick: 0.01, tip: light, from: 0.74 });
    }
    laurel(b, 0.27, 0.05);
    // La rose des vents.
    b.move(0, 0.2, 0, () => {
      honey(b);
      b.lathe([[0.075, -0.018], [0.07, 0.004], [0.03, 0.012]], 12);
      ringed(b, far() ? 4 : 8, 0.03, 0.012, (k) => { (k % 2 ? crystal : beam)(b); b.pitch(Math.PI / 2 - 0.22, () => blade(b, [[-0.02, 0.018, 0.012], [k % 2 ? 0.075 : 0.13, 0, 0]])); });
      jewel(b, 0.026, beam, 8);
    });
    b.move(0, 0.05, 0.262, () => b.pitch(-0.2, () => forth(b, () => jewel(b, 0.022, light, 11))));
  }, -0.28);
}, 0.25);

// ------------------------------------------------------- les sacs

const worn1 = piece(9321, (b) => {
  straps(b, hide, matt(BONE), 0.15);
  // Une armature de branches, une peau roulée dessus, une outre et une coloquinte.
  for (const s of SIDES) { matt('#7a5132')(b); b.tube([[s * 0.13, -0.1, -0.2], [s * 0.085, 0.34, -0.3]], [0.017, 0.013], 6); }
  if (!far()) for (const y of [-0.06, 0.29]) { matt('#8d6340')(b); b.tube([[-0.14, y, -0.21 - y * 0.24], [0.14, y, -0.21 - y * 0.24]], 0.012, 5); }
  b.use('#a9743f', { vary: 0.03, snow: 0.2 });
  b.move(0, 0.085, -0.26, () => b.ball(0.128, 0.128, 0.092, { detail: far() ? 1 : 2, shape: (n) => (Math.abs(n[1]) > 0.7 ? 0.94 : 1.04) }));
  dyed(b).move(0, 0.12, -0.27, () => b.ball(0.132, 0.095, 0.094, { detail: far() ? 1 : 2 }));
  if (!far()) for (const s of SIDES) { b.use(CORD, STILL).tube([[s * 0.055, 0.21, -0.29], [s * 0.06, 0.1, -0.37], [s * 0.05, -0.03, -0.32]], 0.0085, 4); }
  b.move(0, 0.055, -0.36, () => b.turn(Math.PI, () => fangsAcross(b)));
  roll(b, 0.27, -0.29, 0.36, 0.062, (c) => void c.use('#c9a273', { vary: 0.03, snow: 0.2 }), team, matt(CORD));
  // La coloquinte.
  b.move(-0.155, 0.02, -0.21, () => { matt('#d98f3a')(b); b.lathe(far() ? [[0, -0.07], [0.05, -0.03], [0.03, 0.05], [0, 0.07]] : [[0, -0.072], [0.042, -0.056], [0.052, -0.022], [0.026, 0.016], [0.034, 0.038], [0.014, 0.064], [0.014, 0.082]], 9); });
  // Des cartes d'écorce.
  for (const [x, lean] of far() ? [[-0.05, 0.2]] : [[-0.07, 0.25], [-0.03, 0.05]]) b.move(x, 0.1, -0.345, () => b.roll(lean, () => b.pitch(0.18, () => scroll(b, 0.3, 0.022, matt('#efdcb9'), team))));
  pole(b, matt('#7a5132'), matt(CORD), () => lantern(b, { cap: matt('#8a5a34'), frame: matt('#5a3b26'), pane: glow, r: 0.056, tall: 0.1 }), 0.018);
  wrap(b, team, matt('#e8c48a'));
});
/** Une rangée de crocs en travers du sac. */
function fangsAcross(b: Builder): void {
  if (far()) return;
  for (let k = 0; k < 5; k++) b.use(BONE, STILL).move((k - 2) * 0.036, 0.0, 0.006 - Math.abs(k - 2) * 0.006, () => b.pitch(Math.PI, () => blade(b, [[-0.006, 0.01, 0.008], [0.042, 0, 0]])));
}

const worn2 = piece(9322, (b) => {
  straps(b, hide, metal(SHINE), 0.15);
  // Une hotte d'osier, une étoffe par-dessus, une petite amphore de voyage.
  b.move(0, 0, -0.245, () => b.size(1.16, 1, 0.84, () => {
    const tiers = far() ? 1 : 4;
    for (let k = 0; k < tiers; k++) {
      const [f, g] = [k / tiers, (k + 1) / tiers];
      b.use(k % 2 ? '#c8944c' : '#dba85e', { vary: 0.05, snow: 0 });
      const r = (t: number): number => lerp(0.088, 0.128, t);
      const y = (t: number): number => lerp(-0.08, 0.2, t);
      b.lathe(far() ? [[r(0), y(0)], [r(1), y(1)]] : [[r(f), y(f)], [r((f + g) / 2) + 0.012, y((f + g) / 2)], [r(g), y(g)]], 12);
    }
    b.use('#8a5a30', STILL).lathe([[0, -0.084], [0.088, -0.08]], 12);
    dyed(b).lathe(far() ? [[0.14, 0.17], [0.11, 0.24], [0, 0.26]] : [[0.13, 0.15], [0.142, 0.17], [0.138, 0.21], [0.1, 0.244], [0, 0.258]], 12);
    if (!far()) { cream(b); b.lathe([[0.1425, 0.172], [0.1425, 0.188]], 12); }
  }));
  roll(b, 0.292, -0.29, 0.37, 0.058, team, cream, hide);
  b.move(-0.172, 0.05, -0.215, () => b.roll(0.12, () => { matt('#c4622f')(b); b.lathe(far() ? [[0, -0.12], [0.052, 0.0], [0.02, 0.07]] : [[0.004, -0.13], [0.02, -0.1], [0.052, -0.02], [0.05, 0.02], [0.022, 0.05], [0.02, 0.082], [0.03, 0.092]], 10); if (!far()) { matt('#33241c')(b); b.lathe([[0.054, -0.018], [0.053, 0.008]], 10); for (const s of SIDES) b.tube([[s * 0.044, 0.026, 0], [s * 0.062, 0.062, 0], [s * 0.02, 0.078, 0]], 0.006, 4); } }));
  for (const [x, lean] of far() ? [[0.02, -0.1]] : [[-0.01, 0.16], [0.045, -0.14]]) b.move(x, 0.17, -0.3, () => b.roll(lean, () => b.pitch(0.12, () => scroll(b, 0.24, 0.022, matt(PAPER), metal(SHINE)))));
  pole(b, matt('#8a5a34'), metal(BRONZE), () => lantern(b, { cap: metal(BRONZE), frame: metal(SHINE), r: 0.054 }));
  wrap(b, team, cream);
});

/** Un sac à rabat, ses poches, ses boucles. */
function pack(b: Builder, body: Paint, flap: Paint, strap: Paint, buckle: Paint, [w, h, d]: Vec3 = [0.27, 0.25, 0.13]): void {
  b.move(0, 0.075, -0.17 - d / 2, () => {
    body(b);
    b.box(w, h, d, { bevel: 0.026, middle: true });
    flap(b);
    b.move(0, h * 0.24, -0.006, () => b.box(w * 1.05, h * 0.56, d * 1.1, { bevel: 0.024, middle: true }));
    if (far()) return;
    body(b);
    b.move(0, -h * 0.27, -d * 0.5, () => b.box(w * 0.5, h * 0.36, 0.045, { bevel: 0.012, middle: true }));
    for (const s of SIDES) {
      strap(b);
      b.move(s * w * 0.3, h * 0.02, -d * 0.55 - 0.008, () => b.box(0.024, h * 0.62, 0.01, { bevel: 0.002, middle: true }));
      buckle(b);
      b.move(s * w * 0.3, -h * 0.12, -d * 0.55 - 0.016, () => b.box(0.036, 0.03, 0.01, { bevel: 0.003, middle: true }));
    }
  });
}
const worn3 = piece(9323, (b) => {
  straps(b, hide, old, 0.16);
  pack(b, matt('#9a6a3f'), team, hide, old);
  roll(b, 0.262, -0.25, 0.38, 0.062, (c) => void c.use('#d9cdb2', { vary: 0.03, snow: 0.2 }), team, hide);
  b.move(-0.165, 0.02, -0.215, () => { matt('#c98f3f')(b); b.lathe(far() ? [[0, -0.07], [0.05, -0.03], [0.03, 0.05], [0, 0.07]] : [[0, -0.074], [0.042, -0.058], [0.052, -0.022], [0.024, 0.016], [0.034, 0.04], [0.013, 0.066], [0.013, 0.086]], 9); });
  // Un étui à cartes, une coquille sur le rabat.
  b.move(-0.1, 0.1, -0.31, () => b.roll(0.3, () => b.pitch(0.1, () => scroll(b, 0.32, 0.025, matt('#7a4b2d'), old))));
  if (!far()) b.move(0, 0.112, -0.314, () => b.turn(Math.PI, () => shell(b, 0.056, (c) => void c.use('#fff3dc', STILL), (c) => void c.use('#f2cfa4', STILL))));
  pole(b, matt('#7a5132'), old, () => lantern(b, { cap: metal(IRON), frame: metal(IRON), pane: (c) => void c.use('#ffd07a', { ...GLAZE, glow: 2 }), tall: 0.13 }));
  wrap(b, team, matt('#e7b445'));
});
/** Une sangle en travers de la poitrine, et ce qui y pend. */
function sling(b: Builder, paint: Paint, r: number, hang: () => void): void {
  paint(b);
  b.tube(Array.from({ length: far() ? 5 : 9 }, (_, k): Vec3 => { const f = k / (far() ? 4 : 8); const a = lerp(0.95, -1.0, f); return [Math.sin(a) * r, lerp(0.2, 0.03, f), Math.cos(a) * r + 0.004]; }), 0.0125, 5);
  b.move(...polar(-1.12, r * 1.08, 0.0), () => b.turn(-1.12, hang));
}
const worn4 = piece(9324, (b) => {
  straps(b, matt('#7a4b2d'), metal(BRASS), 0.166);
  pack(b, matt('#b98a52'), team, matt('#7a4b2d'), metal(BRASS), [0.28, 0.25, 0.135]);
  roll(b, 0.265, -0.25, 0.4, 0.06, matt('#2c3a63'), team, matt('#7a4b2d'));
  // La longue-vue, le sextant, les cartes.
  b.move(-0.172, -0.06, -0.24, () => b.roll(0.06, () => glass(b, matt('#6b3a22'), metal(BRASS), (c) => void c.use('#8ecbe0', METAL), 1.35)));
  for (const [x, lean] of far() ? [[0.02, -0.1]] : [[-0.05, 0.12], [0.0, -0.06]]) b.move(x, 0.2, -0.32, () => b.roll(lean, () => scroll(b, 0.2, 0.021, matt(PAPER), matt('#c8372d'))));
  if (!far()) b.move(0.02, -0.005, -0.33, () => b.turn(Math.PI, () => dial(b, 0.042, metal(BRASS))));
  pole(b, matt('#6b3a22'), metal(BRASS), () => lantern(b, { cap: metal(BRASS), frame: metal('#8a5a20'), r: 0.056, tall: 0.12 }));
  wrap(b, team, cream);
  sling(b, matt('#7a4b2d'), 0.176, () => b.pitch(0, () => { matt('#7a4b2d')(b); b.move(0, -0.02, 0.01, () => b.box(0.1, 0.08, 0.034, { bevel: 0.01, middle: true })); metal(BRASS)(b); b.move(0, -0.01, 0.03, () => b.box(0.02, 0.022, 0.01, { bevel: 0.002, middle: true })); }));
});
const worn5 = piece(9325, (b) => {
  straps(b, gloss('#454c57'), gloss('#e8b13c'), 0.166);
  // Un cadre de tubes chromés, un sac de nylon, le duvet dessous, un poste de radio.
  for (const s of SIDES) { gloss(CHROME[2])(b); b.tube([[s * 0.135, -0.09, -0.17], [s * 0.14, 0.2, -0.19], [s * 0.125, 0.31, -0.215], [s * 0.05, 0.335, -0.22]], 0.012, 6); }
  b.tube([[-0.05, 0.335, -0.22], [0.05, 0.335, -0.22]], 0.012, 6);
  pack(b, gloss('#e8b13c'), team, gloss('#454c57'), gloss(CHROME[0]), [0.255, 0.25, 0.13]);
  roll(b, -0.075, -0.255, 0.38, 0.062, gloss('#2f7a86'), gloss('#fbf1dd'), gloss('#454c57'));
  roll(b, 0.27, -0.27, 0.32, 0.045, gloss('#fbf1dd'), team, gloss('#c8483c'));
  b.move(-0.165, 0.06, -0.235, () => { gloss('#c8483c')(b); b.lathe(far() ? [[0.038, -0.08], [0.038, 0.06], [0, 0.08]] : [[0.034, -0.08], [0.038, -0.074], [0.038, 0.034], [0.032, 0.04]], 10); gloss(CHROME[0])(b); b.lathe([[0.032, 0.04], [0.03, 0.074], [0, 0.08]], 10); });
  if (!far()) b.move(0.0, 0.0, -0.334, () => { gloss('#8fd3c0')(b); b.box(0.115, 0.075, 0.035, { bevel: 0.012, middle: true }); for (const [x, c] of [[-0.03, '#454c57'], [0.03, '#fbf1dd']] as const) { gloss(c)(b); b.move(x, 0, -0.018, () => b.turn(Math.PI, () => forth(b, () => b.lathe([[0.02, 0], [0.016, 0.006], [0, 0.007]], 9)))); } });
  pole(b, gloss(CHROME[2]), gloss('#c8483c'), () => lantern(b, { cap: gloss('#c8483c'), frame: gloss(CHROME[2]), pane: (c) => void c.use('#ffe1a0', { ...GLAZE, glow: 2 }), r: 0.058, tall: 0.11, ribs: 3 }), 0.013);
  wrap(b, team, gloss('#fbf1dd'), 0.12);
  // Un appareil photo sur la poitrine.
  sling(b, gloss('#454c57'), 0.17, () => b.move(0, -0.01, 0.014, () => { gloss('#454c57')(b); b.box(0.1, 0.062, 0.04, { bevel: 0.008, middle: true }); gloss(CHROME[0])(b); b.move(0, 0.028, 0, () => b.box(0.08, 0.016, 0.034, { bevel: 0.004, middle: true })); b.move(0, -0.004, 0.02, () => forth(b, () => { b.lathe([[0.025, 0], [0.023, 0.022]], 9); gloss('#8ecbe0')(b); b.lathe([[0.02, 0.02], [0, 0.024]], 9); })); }));
});
const worn6 = glazed(9326, (b) => {
  // Une conque de céramique à trois lames, une carte de lumière qui s'en déroule.
  straps(b, honey, light, 0.166);
  b.move(0, 0.085, -0.235, () => {
    clay(b);
    b.ball(0.136, 0.15, 0.098, { detail: far() ? 1 : 2 });
    if (!far()) for (const s of SIDES) seam(b, Array.from({ length: 7 }, (_, k): Vec3 => { const a = lerp(-1.3, 1.3, k / 6); return [s * 0.062 * Math.cos(a) + s * 0.012, Math.sin(a) * 0.146, -Math.cos(a) * 0.09 - 0.006]; }), light, 0.006);
  });
  b.move(0, 0, -0.1, () => {
    for (const [a, w, paint] of far() ? [[Math.PI, 0.13, team]] as const : [[Math.PI - 0.62, 0.075, clay], [Math.PI + 0.62, 0.075, clay], [Math.PI, 0.085, team]] as const) petal(b, a, [[0.13, 0.27, w * 0.7], [0.225, 0.2, w], [0.268, 0.07, w], [0.225, -0.07, w * 0.6], [0.18, -0.12, 0]], paint, shade, { nv: 5, nu: 2, thick: 0.012, vein: paint === team ? light : undefined });
  });
  roll(b, 0.284, -0.275, 0.36, 0.05, team, light, honey);
  // La carte : trois feuilles de lumière dressées.
  for (const [x, lean, tall] of far() ? [[-0.03, 0.12, 0.22]] as const : [[-0.09, 0.3, 0.17], [-0.03, 0.08, 0.23], [0.035, -0.12, 0.19]] as const) b.move(x, 0.24, -0.33, () => b.roll(lean, () => b.pitch(-0.1, () => { crystal(b); blade(b, [[-0.02, 0.018, 0.004], [tall * 0.7, 0.03, 0.005], [tall, 0, 0]]); })));
  pole(b, clay, worn, () => {
    honey(b);
    b.move(0, -0.012, 0, () => b.lathe([[0.03, -0.012], [0.02, 0.006], [0, 0.03]], 9));
    beam(b);
    b.move(0, -0.09, 0, () => b.lathe([[0, -0.075], [0.05, -0.012], [0.05, 0.016], [0, 0.058]], 6, { smooth: false }));
    if (!far()) ringed(b, 3, 0.052, -0.13, () => { clay(b); b.pitch(0.24, () => blade(b, [[-0.05, 0.0, 0.0], [0, 0.02, 0.006], [0.09, 0, 0]])); });
  }, 0.0145);
  wrap(b, team, light);
});

// ------------------------------------------------------- le bâton, et la boussole nouée aux armes

/** Son bâton de marche : la crosse, un ruban, des encoches, une par contrée. */
const staff = piece(9331, (b) => {
  const bend = curve(far() ? 3 : 7, [0, 0.62, 0], [0.0, 0.8, 0], [0.15, 0.82, 0], [0.135, 0.66, 0]);
  b.use('#8a5a34', STILL).tube([[0, -0.46, 0], [0, 0.1, 0.004], ...bend], [0.017, 0.02, ...bend.map((_, k) => lerp(0.019, 0.011, k / (bend.length - 1)))], 7);
  dyed(b).tube([[0, -0.055, 0.002], [0, 0.055, 0.004]], 0.0245, 7);
  b.use(IRON, METAL).move(0, -0.47, 0, () => b.pitch(Math.PI, () => b.lathe([[0.02, -0.05], [0.02, 0], [0, 0.05]], 7)));
  if (!far()) for (let k = 0; k < 5; k++) { worn(b); b.move(0, 0.2 + k * 0.055, 0.001, () => b.lathe([[0.0205, -0.004], [0.0235, 0], [0.0205, 0.004]], 7)); }
  old(b);
  b.move(0, 0.55, 0.0, () => b.lathe(far() ? [[0.026, -0.016], [0.026, 0.016]] : [[0.019, -0.02], [0.028, -0.014], [0.028, 0.014], [0.019, 0.02]], 9));
  b.move(0, 0.55, 0.03, () => dial(b, 0.032));
  for (const [s, long] of [[0.4, 0.2], [0.75, 0.15]] as const) ribbon(b, [[0.02, 0.53, -0.016], [0.02 + s * 0.09, 0.46, -0.05], [0.02 + s * 0.12, 0.42 - long * 0.5, -0.07], [0.02 + s * 0.2, 0.4 - long, -0.1]], 0.021, [0.8, 0, 0.5], () => wind('#ffffff', 0.1)(b));
}, 0);
const charm = piece(9341, (b) => {
  old(b);
  b.lathe(far() ? [[0.03, -0.012], [0.03, 0.012]] : [[0.022, -0.014], [0.032, -0.01], [0.032, 0.01], [0.022, 0.014]], 9);
  b.move(0.032, -0.012, 0, () => b.turn(Math.PI / 2, () => dial(b, 0.026)));
  for (const [s, long] of [[-0.05, 0.17], [0.05, 0.13]] as const) ribbon(b, [[s * 0.4, -0.004, -0.028], [s, -0.06, -0.06], [s * 1.4, -long, -0.07]], 0.016, [1, 0, 0.3], () => wind('#ffffff', 0.08)(b));
}, 0);

const every = (what: string, all: readonly Make[]): Record<string, Make> => Object.fromEntries(all.map((make, k) => [`trail:${what}@${k + 1}`, make]));
export const TRAIL: Record<string, Make> = {
  ...every('hat', [hat1, hat2, hat3, hat4, hat5, hat6]),
  ...every('flow', [flow1, flow2, flow3, flow4, flow5, flow6]),
  ...every('worn', [worn1, worn2, worn3, worn4, worn5, worn6]),
  'trail:staff': staff,
  'trail:charm': charm,
};
