import * as coast from '../ages/coast.ts';
import * as forest from '../ages/forest.ts';
import * as marsh from '../ages/marsh.ts';
import * as mountain from '../ages/mountain.ts';
import * as volcano from '../ages/volcano.ts';
import { BONE, pole, ROPE, TAU, type Spot } from '../buildings.ts';
import { ASHLAR, coping, framed, frieze, glazed, loft, OAK, oblong, PATINA, PLASTER, prow, roundDoor, sash, sheer, slopes, TILE, timber, walls } from '../epochs.ts';
import { lerp, type Vec3 } from '../lib/engine/math.ts';
import { mix, type Builder } from '../lib/engine/mesh.ts';
import { joint } from '../rig.ts';
import { both } from '../trade.ts';
import { afar, any, apron, banks, block, caps, cordeau, core, courses, CREST, downstream, face as front, few, fine, flagpole, FLAT, jet, lapped, lauzes, own, pick, planks, portal, recess, scales, skin, slope, spill, sprig, staging, stones, tiles, upstream, walkway, wedge, type Dam, type Land, type Step } from './kit.ts';

/**
 * Le Moyen Âge : une digue de terre et de pierre. À gauche une vanne de chêne sous sa voûte, que l'on lève au treuil ; à
 * droite un moulin sur la rive, sa roue dans le lit, nourrie par une rigole qui passe à travers la digue.
 */

/** La vanne, sa voûte, et le treuil côté lac. */
const [GX, GAP, SILL, SPRING] = [-0.3, 0.145, -0.1, 0.13];
const [GZ, REEL] = [-0.3, 0.85];
/** La roue : son axe suit z, à côté du moulin qu'elle fait tourner. */
const [WX, WY, WZ, WR, WD] = [0.3, -0.02, 0.475, 0.29, 0.12];
/** Le moulin : son milieu, sa largeur, sa profondeur, le haut du soubassement, le bas du toit, son faîte. */
const MILL = { x: 0.92, z: 0.44, w: 0.54, d: 0.285, foot: 0.27, eave: 0.62, ridge: 0.94 } as const;

const face = slope([-0.8, 0.46], [0.45, 0.25]);
const back = slope([-0.3, 0.44], [0.45, 0.25]);
const top = (step: Step): number => (step === 1 ? 0.05 : step === 2 ? 0.28 : 0.46);

interface Kind {
  core: string;
  stones: readonly string[];
  /** Le parement d'un morceau de mur : la surface, combien de rangs, la largeur d'une pierre. */
  wall: (b: Builder, s: Spot, rows: number, wide: number) => void;
  /** Ce que l'on voit de plus sur la face aval, une fois la digue montée. */
  face?: (b: Builder, step: Step) => void;
  lake: (b: Builder, step: Step) => void;
  deck: (b: Builder) => void;
  /** Une voûte de ces pierres, ou une ouverture droite sous un linteau. */
  ring: readonly string[] | null;
  wood: readonly string[];
  metal: string;
  /** Les murs du moulin au-dessus du soubassement, et ses pignons. */
  house: (b: Builder, len: number, side: number) => void;
  body: string;
  gable: (b: Builder, half: number, y0: number, y1: number) => void;
  roof: (b: Builder, s: Spot, rows: number, wide: number, team: boolean) => void;
  ridge: (b: Builder, half: number, y: number) => void;
  paddle: (b: Builder) => void;
  spoke: (b: Builder) => void;
  trim: (b: Builder) => void;
}

const beamed = (tones: readonly string[]) => (b: Builder): void => void b.use(pick(b, tones), { vary: 0.05, snow: 0.35 });
const metal = (b: Builder, color: string): void => void b.use(color, { glow: 1, vary: 0.02, snow: 0.2 });
const brace = (b: Builder, a: Vec3, c: Vec3, t: number): void => void b.tube([a, c], t * 0.7, 4);

/** La digue, en talus des deux côtés, son parement coupé là où passent la voûte et le moulin. */
function dike(b: Builder, kind: Kind, step: Step): void {
  const y1 = top(step);
  core(b.use(kind.core, { vary: 0.03, snow: 0.4 }), 1.2, y1 > SILL ? [[GX - GAP - 0.02, GX + GAP + 0.02, SILL - 0.02, SPRING + GAP + 0.01]] : [], { front: (y) => face(y) - 0.02, back: (y) => -back(y) + 0.02, top: y1 - 0.02 });
  const put = (x0: number, x1: number, y0: number, h: number): void => { if (h - y0 > 0.06) kind.wall(b, downstream(x0, x1, [y0, face(y0)], [h, face(h)]), Math.max(1, Math.round((h - y0) / 0.13)), 0.2); };
  put(-1.2, GX - 0.24, -0.5, y1);
  put(GX + 0.24, 0.66, -0.78, y1);
  if (y1 > 0.4) put(GX - 0.24, GX + 0.24, 0.36, y1);
  kind.face?.(b, step);
  kind.lake(b, step);
}
/** La tête de voûte, ou le portique de charpente, qui avance dans le lit. */
function mouth(b: Builder, kind: Kind, step: Step): void {
  const [z, high] = [0.4, step === 1 ? -0.14 : 0.36];
  const half = 0.24;
  const beam = beamed(kind.wood);
  if (step === 1) { b.use(kind.core, { vary: 0.03, snow: 0.5 }); block(b, [GX - half, GX + half], [-0.8, high], [0.2, z]); }
  else if (kind.ring) portal(b, { x: GX, half, r: GAP, sill: SILL, spring: SPRING, top: high, z, back: 0.22, ring: kind.ring, w: 0.055, paint: () => void b.use(mix(kind.ring![1], kind.core, 0.25), { vary: 0.02, snow: 0.5 }) });
  else {
    beam(b);
    for (const s of [-1, 1]) block(b, [GX + s * 0.19 - 0.045, GX + s * 0.19 + 0.045], [-0.8, high], [0.2, z], 0.012);
    block(b, [GX - 0.27, GX + 0.27], [SPRING + GAP, high], [0.2, z + 0.02], 0.012);
    b.use(kind.wood[1], { vary: 0.05, snow: 0.3 });
    block(b, [GX - 0.15, GX + 0.15], [-0.8, SILL], [0.2, z - 0.02]);
    recess(b, [GX - 0.145, GX + 0.145], [SILL, SPRING + GAP], z - 0.03, 0.16, () => b.use(kind.wood[2], { vary: 0.03, snow: 0 }));
  }
  kind.wall(b, front(GX - half + 0.01, GX + half - 0.01, -0.79, Math.min(high, SILL) - 0.02, z), 5, 0.17);
  // Le radier où l'eau tombe : une lèvre qui dépasse.
  if (step === 3) { b.use(kind.ring ? kind.ring[1] : kind.wood[1], { vary: 0.05, snow: 0.5 }); block(b, [GX - GAP - 0.03, GX + GAP + 0.03], [SILL - 0.05, SILL], [0.3, z + 0.045], 0.01); }
}

/** Le treuil côté lac : deux montants, un petit toit, une roue à poignées, deux chaînes et la vanne de chêne. */
function hoist(b: Builder, kind: Kind, step: Step): void {
  const beam = beamed(kind.wood);
  for (const s of [-1, 1]) { beam(b); b.move(GX + s * 0.205, -0.5, GZ - 0.035, () => b.box(0.05, step === 2 ? 1.2 : 1.45, 0.055, { bevel: 0.008 })); }
  if (step === 2) return;
  beam(b);
  b.move(GX, 0.905, GZ - 0.035, () => b.box(0.54, 0.05, 0.06, { bevel: 0.008 }));
  for (const s of [-1, 1]) brace(b, [GX + s * 0.2, 0.78, GZ - 0.035], [GX + s * 0.1, 0.91, GZ - 0.035], 0.026);
  b.move(GX, 0, GZ - 0.097, () => {
    slopes(0.6, 0.27, 0.92, 1.08).forEach((s) => kind.roof(b, s, 3, 0.09, false));
    fine(b, () => kind.ridge(b, 0.3, 1.085));
    for (const s of [-1, 1]) { beam(b); b.turn((s * Math.PI) / 2, () => void b.face([[-0.11, 0.935, 0.27], [0.11, 0.935, 0.27], [0, 1.065, 0.27]])); }
  });
  joint(b, 'winch', [GX, REEL, GZ - 0.02], () => b.move(GX, REEL, GZ - 0.02, () => {
    beam(b);
    b.roll(Math.PI / 2, () => b.lathe([[0, -0.2], [0.024, -0.2], [0.026, 0], [0.024, 0.2], [0, 0.2]], 7));
    b.move(-0.265, 0, 0, () => b.roll(Math.PI / 2, () => {
      beam(b);
      b.lathe([[0.075, -0.011], [0.092, -0.011], [0.092, 0.011], [0.075, 0.011], [0.075, -0.011]], 12);
      for (let k = 0; k < 3; k++) b.turn((k * Math.PI) / 3, () => b.box(0.016, 0.016, 0.216, { bevel: 0, middle: true }));
      b.lathe([[0.02, -0.07], [0.02, 0.02], [0, 0.02]], 6);
    }));
    for (const x of [-0.085, 0.085]) { metal(b, kind.metal); b.move(x, 0, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0.026, -0.024], [0.036, -0.018], [0.036, 0.018], [0.026, 0.024]], 7))); }
  }), -1.5);
  for (const x of [-0.085, 0.085]) joint(b, 'cord', [GX + x, REEL, GZ - 0.05], () => {
    metal(b, kind.metal);
    if (afar()) b.move(GX + x, REEL - 0.43, GZ - 0.05, () => b.box(0.016, 0.42, 0.012, { bevel: 0 }));
    else for (let k = 0; k < 7; k++) b.move(GX + x, REEL - 0.034 - k * 0.062, GZ - 0.05, () => b.turn(k % 2 ? Math.PI / 2 : 0, () => b.box(0.019, 0.066, 0.007, { bevel: 0, middle: true })));
  }, 0.34 / 0.44);
  joint(b, 'gate', [GX, 0, GZ], () => {
    for (let k = 0; k < 5; k++) b.use(kind.wood[k % kind.wood.length], { vary: 0.06, snow: 0.3 }).move(GX + (k - 2) * 0.071, -0.32, GZ - 0.05, () => b.box(0.067, 0.72 + any(b, 0.006), 0.034, { bevel: 0 }));
    for (const s of [-1, 1]) {
      metal(b, kind.metal);
      for (const y of [-0.1, 0.12, 0.35]) b.move(GX, y, GZ - 0.05 + s * 0.02, () => b.box(0.34, 0.026, 0.009, { bevel: 0, middle: true }));
      // Un écu au joueur, fendu d'un pal clair.
      b.move(GX, 0.235, GZ - 0.05, () => b.turn(s > 0 ? 0 : Math.PI, () => {
        own(b);
        b.face([[-0.08, 0.075, 0.026], [-0.08, -0.03, 0.026], [0, -0.09, 0.026], [0.08, -0.03, 0.026], [0.08, 0.075, 0.026]]);
        own(b, 1);
        b.face([[-0.014, 0.075, 0.0275], [-0.014, -0.079, 0.0275], [0.014, -0.079, 0.0275], [0.014, 0.075, 0.0275]]);
      }));
    }
  }, 0.34);
}

/** Le moulin et sa roue ; sur l'arbre de la roue, un rouet de bois mène un autre arbre, qui entre dans le moulin. */
function mill(b: Builder, land: Land, kind: Kind, step: Step): void {
  const { x, z, w, d, foot, eave, ridge } = MILL;
  const beam = beamed(kind.wood);
  // Le soubassement, les pieds dans la rive.
  const base = step === 1 ? -0.02 : foot;
  b.use(kind.core, { vary: 0.03, snow: 0.4 });
  wedge(b, [x - w / 2, x + w / 2], [-0.62, base], (y) => z + d / 2 + 0.03 * (foot - y), () => z - d / 2);
  kind.wall(b, (u, v) => { const y = lerp(-0.6, base, v); return [lerp(x - w / 2, x + w / 2, u), y, z + d / 2 + 0.03 * (foot - y)]; }, step === 1 ? 4 : 6, 0.16);
  kind.wall(b, (u, v) => [x - w / 2, lerp(-0.3, base, v), lerp(z - d / 2 + 0.06, z + d / 2, u)], step === 1 ? 2 : 4, 0.15);
  if (step === 1) return;
  if (step === 2) {
    // La charpente, sans rien dessus.
    beam(b);
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) b.move(x + sx * (w / 2 - 0.025), foot, z + sz * (d / 2 - 0.025), () => b.box(0.036, eave - foot, 0.036, { bevel: 0 }));
    for (const sz of [-1, 1]) b.move(x, eave, z + sz * (d / 2 - 0.025), () => b.box(w + 0.04, 0.034, 0.04, { bevel: 0 }));
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) brace(b, [x + sx * (w / 2 - 0.025), eave, z + sz * (d / 2 + 0.02)], [x + sx * (w / 2 - 0.025), ridge - 0.03, z], 0.032);
    brace(b, [x - w / 2 - 0.04, ridge - 0.02, z], [x + w / 2 + 0.04, ridge - 0.02, z], 0.036);
    return;
  }
  b.move(x, 0, z, () => {
    b.use(kind.body, { vary: 0.02, snow: 0.2 });
    loft(b, oblong(w, d, 0.004), [[0, foot], [0, eave + 0.02]], false);
    walls(b, w, d, (len, side) => kind.house(b, len, side), [0, 1, 3]);
    for (const s of [-1, 1]) b.turn((s * Math.PI) / 2, () => b.move(0, 0, w / 2, () => kind.gable(b, d / 2, eave, ridge - 0.02)));
    slopes(w + 0.1, d + 0.065, eave - 0.02, ridge, 0.015).forEach((s) => kind.roof(b, s, 5, 0.085, true));
    kind.ridge(b, w / 2 + 0.06, ridge + 0.008);
    // La porte ronde donne sur la rive, une fenêtre éclairée du côté de la roue.
    b.move(w / 2 - 0.13, foot - 0.03, d / 2 + 0.012, () => roundDoor(b, 0.082, { frame: kind.ring?.[2] ?? kind.wood[1], sill: kind.stones[1], metal: kind.metal, step: 0.09 }));
    b.move(-w / 2 + 0.14, 0.4, d / 2 + 0.004, () => sash(b, 0.1, 0.12, { frame: kind.wood[2], lit: true }));
  });
  // Les deux jambes qui tiennent l'arbre du côté du lit, et l'arbre qui part vers le moulin.
  for (const s of [-1, 1]) pole(b, [WX + s * 0.15, -0.72, WZ + 0.075], [WX + s * 0.008, WY + 0.045, WZ + 0.085], 0.018, kind.wood[1], { around: 5, tip: 'none' });
  beam(b);
  b.tube([[WX, WY + 0.088, WZ - 0.1], [x - w / 2 + 0.02, WY + 0.088, WZ - 0.1]], 0.015, 6);
  joint(b, 'wheel', [WX, WY, WZ], () => b.move(WX, WY, WZ, () => {
    marsh.wheel(b, WR, WD, { rim: () => beam(b), spoke: () => kind.spoke(b), slat: (k) => (k % 3 ? kind.paddle(b) : own(b)), slats: 12, spokes: 3, n: 14, deep: 0.3 });
    b.move(0, 0, -0.098, () => {
      kind.spoke(b);
      b.pitch(Math.PI / 2, () => b.lathe([[0, -0.013], [0.068, -0.013], [0.068, 0.013], [0, 0.013]], 10));
      fine(b, () => { for (let k = 0; k < 10; k++) b.roll((k * TAU) / 10, () => b.move(0, 0.066, 0, () => b.box(0.013, 0.022, 0.018, { bevel: 0 }))); });
    });
  }), 1);
  // La rigole : elle sort de la digue, tourne le long du moulin, et verse sur la roue.
  const [ty, tz, t0, t1] = [0.31, WZ, WX + 0.02, x - w / 2 + 0.01];
  b.use(kind.wood[1], { vary: 0.05, snow: 0.3 });
  block(b, [t0, t1], [ty, ty + 0.014], [tz - 0.055, tz + 0.055]);
  for (const s of [-1, 1]) block(b, [t0, s > 0 ? t1 : t1 - 0.12], [ty, ty + 0.056], [tz + s * 0.05 - 0.007, tz + s * 0.05 + 0.007]);
  block(b, [t1 - 0.12, t1], [ty, ty + 0.014], [0.24, tz - 0.05]);
  for (const s of [0, 1]) block(b, [t1 - 0.12 + s * 0.107, t1 - 0.107 + s * 0.107], [ty, ty + 0.056], [0.24, s ? tz + 0.05 : tz - 0.05]);
  brace(b, [t0 + 0.1, ty, tz], [t0 + 0.1, ty - 0.16, 0.33], 0.026);
  spill(b, land, [t0, ty + 0.03, tz], [WX - 0.29, -0.38, tz + 0.01], 0.1, undefined, () => {
    const y = ty + 0.036;
    b.face([[t0, y, tz + 0.043], [t1 - 0.013, y, tz + 0.043], [t1 - 0.013, y, tz - 0.043], [t0, y, tz - 0.043]]);
    b.face([[t1 - 0.107, y, tz - 0.043], [t1 - 0.013, y, tz - 0.043], [t1 - 0.013, y, 0.26], [t1 - 0.107, y, 0.26]]);
  });
}

/** Un talus de terre côté lac, semé de ce que `each` y pose. */
function bank(b: Builder, step: Step, soil: readonly string[], each: (p: Vec3, k: number) => void, n = 14): void {
  const y1 = top(step) - 0.02;
  if (step === 1) return;
  const s = upstream(-1.2, 1.2, [-0.32, 0.46], [y1, back(y1)]);
  const bump = Array.from({ length: 60 }, () => any(b, 0.014));
  skin(b, (u, v) => { const p = s(u, v); return [p[0], p[1], p[2] - 0.008 + bump[(Math.round(u * 12) * 5 + Math.round(v * 3)) % 60]]; }, 12, 3, () => b.use(pick(b, soil), { vary: 0.05, snow: 0.8 }));
  for (let k = 0; k < n; k++) { const p = s((k + 0.5) / n, 0.42 + 0.5 * ((k * 0.618) % 1)); if (Math.abs(p[0] - GX) > 0.27) fine(b, () => each(p, k), k % 4 > 0); }
}
const curb = (b: Builder, colors: readonly string[], wide = 0.07, thick = 0.05, long = 0.17): void => both((s) => caps(b, (u) => [lerp(-1.22, 1.22, u), CREST - 0.02, s * 0.255], { wide, thick, width: long, colors, wild: 0.6 }));
const cobbled = (b: Builder, colors: readonly string[], rows = 3, wide = 0.17, wild = 0.7): void => courses(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.24, -0.02), { rows, width: wide, deep: 0.02, wild, colors, snow: 1 });
const triangle = (b: Builder, half: number, y0: number, y1: number): void => void b.face([[-half, y0, 0], [half, y0, 0], [0, y1, 0]]);
const lump = (b: Builder, p: Vec3, color: string): void => void b.use(color, { vary: 0.05, snow: 0.6 }).move(...p, () => b.ball(0.06, 0.045, 0.05, { detail: 0 }));

const KINDS: Record<Land, Kind> = {
  // Pierre blonde, colombages et tuiles.
  meadow: {
    core: '#a58d68', stones: ['#c9bda6', '#b6a98f', '#a3967c'], ring: ['#efe2c8', '#dccfb4', '#e6d8bc'], wood: [OAK, '#7a533a', '#5c3c2a'], metal: '#5a5652', body: PLASTER,
    wall: (b, s, rows, wide) => courses(b, s, { rows, width: wide, deep: 0.022, wild: 0.55, colors: [...ASHLAR, '#c2ae8c', '#a99c82'], snow: 0.5 }),
    lake: (b, step) => bank(b, step, ['#8fae50', '#a08a5c', '#9dba5c'], (p, k) => (k % 3 ? sprig(b, 'meadow', [p[0], p[1] - 0.01, p[2]], k, 0.8) : lump(b, p, ASHLAR[k % 2]))),
    deck: (b) => { cobbled(b, ['#d9cdb4', '#cbbd9f', '#e2d7c0', '#bfb092']); curb(b, ASHLAR); },
    house: (b, len, side) => framed(b, len, MILL.foot, MILL.eave, side ? 2 : 4, { brace: side ? 'cross' : 'ends', t: 0.03 }),
    gable: (b, half, y0, y1) => { b.use(PLASTER, { vary: 0.02, snow: 0.2 }); triangle(b, half, y0, y1); b.use(OAK, { vary: 0.06, snow: 0.2 }); timber(b, 0, y0, 0, y1 - 0.03, 0.026); timber(b, -half * 0.5, lerp(y0, y1, 0.42), half * 0.5, lerp(y0, y1, 0.42), 0.026); },
    roof: (b, s, rows, wide, team) => tiles(b, s, { rows, wide, paint: team ? glazed(b, TILE, 2) : () => void b.use(pick(b, TILE), { vary: 0.07, snow: 1 }) }),
    ridge: (b, half, y) => coping(b, (f) => [lerp(-half, half, f), y, 0], 6, 0.024, () => b.use(TILE[2], { vary: 0.06, snow: 1 })),
    paddle: (b) => void b.use('#a87a48', { vary: 0.07, snow: 0.3 }), spoke: (b) => void b.use('#8d6238', { vary: 0.05, snow: 0.3 }),
    trim: (b) => {
      flagpole(b, [MILL.x + 0.29, 0.9, MILL.z], 0.4, 0.012, 0.27);
      for (const s of [-1, 1]) b.move(GX + s * 0.29, 0.93, GZ - 0.035, () => b.turn(s > 0 ? 0 : Math.PI, () => fine(b, () => prow(b, 0.55))));
      sprig(b, 'meadow', [-0.86, 0.06, 0.43], 0, 1);
      sprig(b, 'meadow', [-1.05, 0.2, 0.4], 3, 1.1);
    },
  },
  // Un mur gaulois : la pierre moussue, et des poutres dont on voit les bouts.
  forest: {
    core: '#5d5038', stones: ['#8b8b72', '#77795f', '#9a987f'], ring: null, wood: [forest.TRUNK.mid, forest.TRUNK.high, forest.TRUNK.low], metal: '#4f4a44', body: '#7a4f30',
    wall: (b, s, rows, wide) => courses(b, s, { rows, width: wide, deep: 0.03, wild: 0.9, colors: ['#8b8b72', '#77795f', '#9a987f', '#6f7a4c', '#858a68'], snow: 0.6 }),
    face: (b, step) => {
      for (const [y, off] of [[-0.42, 0.06], [-0.02, 0], [0.32, 0.08]] as const) if (y < top(step) - 0.05) for (let x = -1.05 + off; x < 0.1; x += 0.24) {
        if (Math.abs(x - GX) < 0.28 || (y < -0.2 && x < -0.72)) continue;
        const z = face(y) + 0.0165;
        b.use(forest.TRUNK.mid, { vary: 0.06, snow: 0.3 }).move(x, y, face(y) - 0.04, () => b.box(0.075, 0.075, 0.11, { bevel: 0, middle: true }));
        b.use(forest.CUT, { vary: 0.05, snow: 0.2 }).face([[x - 0.031, y - 0.031, z], [x + 0.031, y - 0.031, z], [x + 0.031, y + 0.031, z], [x - 0.031, y + 0.031, z]]);
      }
      if (step === 3) fine(b, () => { for (const [x, y] of [[-0.8, 0.12], [-0.66, 0.36], [-0.98, 0.3], [0.04, 0.2], [0.12, -0.3]] as const) b.move(x, y, face(y) + 0.02, () => b.pitch(1.1, () => forest.pad(b, 0.06, 0.028))); });
    },
    lake: (b, step) => bank(b, step, ['#5f8238', '#6b5234', '#6d9040'], (p, k) => (k % 2 ? forest.fern(b, p[0], p[2] - 0.01, 0.8, p[1] - 0.02) : lump(b, p, '#8b8b72'))),
    deck: (b) => { planks(b, -FLAT - 0.12, FLAT + 0.12, 0.125, ['#8d6240', '#7b5236', '#9f7049'], { half: 0.235 }); curb(b, ['#8b8b72', '#77795f', '#9a987f', '#6f7a4c'], 0.085, 0.05, 0.2); },
    house: (b, len) => {
      forest.staves(b, len, MILL.foot, () => MILL.eave, Math.round(len / 0.078));
      b.use(forest.TRUNK.low, { vary: 0.05, snow: 0.3 });
      for (const s of [-1, 1]) timber(b, s * (len / 2 - 0.02), MILL.foot, s * (len / 2 - 0.02), MILL.eave, 0.044, 0.024);
      timber(b, -len / 2, MILL.foot + 0.018, len / 2, MILL.foot + 0.018, 0.04, 0.022);
    },
    gable: (b, half, y0, y1) => forest.staves(b, half * 2, y0, (x) => y0 + (y1 - y0) * (1 - Math.abs(x) / half), 4),
    roof: (b, s, rows, wide, team) => scales(b, s, { rows, wide: wide * 1.05, paint: forest.shingled(b, forest.TAR, { rows, collar: team ? 2 : -9, moss: 0.35, seed: rows * 0.7 }) }),
    ridge: (b, half, y) => {
      forest.mossRidge(b, [-half, y + 0.006, 0], [half, y + 0.006, 0], 0.024, 4);
      if (half > 0.31) both((s) => b.move(s * half, y + 0.01, 0, () => b.turn(s > 0 ? 0 : Math.PI, () => forest.dragon(b, 0.7, '#8c5f38', '#d9954a'))));
    },
    paddle: (b) => void b.use('#a06f43', { vary: 0.07, snow: 0.3 }), spoke: (b) => void b.use(forest.TRUNK.low, { vary: 0.05, snow: 0.3 }),
    trim: (b) => {
      flagpole(b, [MILL.x - 0.02, 0.92, MILL.z], 0.42, 0.013, 0.27);
      forest.cap(b, -0.72, -0.02, 0.43, 1.1);
      forest.cap(b, -0.8, 0.03, 0.44, 0.75);
      forest.fern(b, -1.02, 0.42, 1, 0.12);
      forest.fern(b, -0.62, 0.46, 0.9, -0.24);
    },
  },
  // Une digue de polder : l'argile tenue par des planches et des pieux, l'herbe sur les bords, le chaume au-dessus de tout.
  marsh: {
    core: '#5c4a33', stones: ['#8d8468', '#7a7358', '#a19878'], ring: null, wood: [marsh.OAKEN[1], '#7d674c', marsh.OAKEN[2]], metal: '#5d6a5c', body: '#d8c79c',
    wall: (b, s, rows) => lapped(b, s, rows, ['#8a7350', '#7b6545', '#9a835c'], '#4d3f2c'),
    face: (b, step) => {
      for (const x of [-1.1, -0.84, -0.6, 0.02]) {
        const y1 = step === 1 ? 0 : step === 2 ? 0.4 : 0.6 + any(b, 0.02);
        const z = face(Math.min(y1, 0.45)) + 0.05;
        b.use(marsh.OAKEN[0], { vary: 0.06, snow: 0.3 }).tube([[x, -0.84, face(-0.8) + 0.055], [x, y1, z]], [0.042, 0.038], 7);
        b.use('#cba272', { vary: 0.05, snow: 0.6 }).move(x, y1, z, () => b.lathe([[0.038, -0.001], [0, 0.014]], 7));
        if (step === 3) fine(b, () => void b.use(ROPE, { vary: 0.04, snow: 0.3 }).move(x, y1 - 0.07, z, () => b.lathe([[0.036, -0.02], [0.046, -0.012], [0.046, 0.012], [0.036, 0.02]], 8)));
      }
      if (step > 1) { b.use('#7d674c', { vary: 0.05, snow: 0.4 }); block(b, [-1.2, GX - 0.26], [0.2, 0.25], [face(0.22) - 0.02, face(0.22) + 0.03]); }
    },
    lake: (b, step) => bank(b, step, ['#7c8a45', '#6d7a3c', '#6b5638'], (p, k) => b.move(0, p[1] - 0.04, 0, () => marsh.rush(b, p[0], p[2] - 0.02, 0.9, k % 2)), 9),
    deck: (b) => {
      planks(b, -FLAT - 0.12, FLAT + 0.12, 0.1, ['#a08560', '#8b7150', '#b2966e'], { half: 0.235, rag: 0.03 });
      both((s) => { for (let k = 0; k < 8; k++) { const [x0, x1] = [lerp(-1.2, 1.2, k / 8), lerp(-1.2, 1.2, (k + 1) / 8)]; if (s > 0 && x1 > 0.7) continue; b.use('#7c8a45', { vary: 0.05, snow: 0.9 }).move((x0 + x1) / 2, CREST - 0.035, s * 0.258, () => b.box(x1 - x0, 0.045 + b.random() * 0.012, 0.06, { bevel: 0 })); } });
    },
    house: (b, len, side) => { framed(b, len, MILL.foot, MILL.eave, side ? 2 : 4, { brace: 'cross', t: 0.028 }); if (side) fine(b, () => marsh.weave(b, sheer(len - 0.05, MILL.foot + 0.03, MILL.foot + 0.17), 5, 4, ['#b39a55', '#d9c67e'], 0.01)); },
    gable: (b, half, y0, y1) => { b.use('#d8c79c', { vary: 0.02, snow: 0.2 }); triangle(b, half, y0, y1); b.use(marsh.OAKEN[1], { vary: 0.05 }); timber(b, 0, y0, 0, y1 - 0.03, 0.026); },
    roof: (b, s, rows, wide, team) => { marsh.combed(b, s, { n: Math.round(few(1.15, 0.75) / wide), rows: Math.max(3, rows - 1), thick: 0.05 }); if (team) frieze(b, s, 0.5, 0.78, 9, 0.066, 0.1); },
    ridge: (b, half, y) => {
      marsh.bundle(b, [[-half, y + 0.03, 0], [0, y + 0.036, 0], [half, y + 0.03, 0]], half > 0.31 ? 0.04 : 0.03, [0, 0, 1], 7, '#e6d594');
      if (half > 0.31) both((s) => b.move(s * (half - 0.02), y + 0.05, 0, () => b.turn(s > 0 ? 0 : Math.PI, () => marsh.beak(b, 0.72))));
    },
    paddle: (b) => void b.use('#a8794c', { vary: 0.07, snow: 0.3 }), spoke: (b) => void b.use(marsh.OAKEN[0], { vary: 0.05, snow: 0.3 }),
    trim: (b) => {
      flagpole(b, [-0.84, 0.58, face(0.45) + 0.05], 0.44, 0.012, 0.27);
      for (const [x, y, z, k] of [[-0.7, -0.26, 0.47, 2], [-1.0, 0.02, 0.44, 1], [0.0, -0.62, 0.54, 1], [0.62, -0.32, 0.55, 2]] as const) b.move(0, y, 0, () => marsh.rush(b, x, z, 1.15, k));
    },
  },
  // Pierre sèche et lauzes, comme la grange d'à côté.
  mountain: {
    core: '#7b746b', stones: ['#a7a198', '#b6b0a6', '#979188'], ring: ['#d6cfc2', '#beb7ad', '#cfc2b0'], wood: [mountain.LARCH[1], mountain.LARCH[0], mountain.LARCH_DARK], metal: '#54565c', body: '#a39c92',
    wall: (b, s, rows, wide) => courses(b, s, { rows, width: wide * 0.92, deep: 0.03, wild: 1, snow: 0.8 }),
    face: (b, step) => {
      if (step < 3) return;
      for (const [x, y] of [[-0.74, 0.06], [-1.0, 0.24], [0.04, 0.3]] as const) mountain.drift(b, x, y, face(y) + 0.035, 0.05);
      fine(b, () => { for (const [x, y] of [[-0.62, 0.2], [-0.9, 0.0], [0.02, -0.12], [-0.84, 0.36]] as const) mountain.grass(b, [x, y, face(y) + 0.03], 1.2); });
    },
    lake: (b, step) => { if (step > 1) courses(b, upstream(-1.2, 1.2, [-0.3, 0.42], [top(step) - 0.01, 0.25]), { rows: step === 2 ? 3 : 4, width: 0.24, deep: 0.05, wild: 0.9, snow: 0.8 }); },
    deck: (b) => { cobbled(b, mountain.STONES, 3, 0.21, 0.9); curb(b, mountain.STONES, 0.08, 0.075, 0.2); },
    house: (b, len, side) => courses(b, sheer(len, MILL.foot, MILL.eave), { rows: 4, width: 0.13, deep: 0.024, wild: 0.9, snow: 0.5, colors: side ? mountain.STONES : ['#d6cfc2', '#c6bfb2', '#cfc2b0'] }),
    gable: (b, half, y0, y1) => { b.use('#c6bfb2', { vary: 0.03, snow: 0.3 }); triangle(b, half, y0, y1); b.use(mountain.LARCH_DARK, { vary: 0.05 }).face([[-0.03, y0 + 0.05, 0.002], [0.03, y0 + 0.05, 0.002], [0.03, y0 + 0.13, 0.002], [-0.03, y0 + 0.13, 0.002]]); },
    roof: (b, s, rows, wide, team) => lauzes(b, s, { rows: Math.max(2, rows - 1), width: wide * 1.5, dye: team ? (row) => (row === 1 ? 1 : 0) : undefined }),
    ridge: (b, half, y) => {
      caps(b, (u) => [lerp(-half, half, u), y + 0.012, 0], { wide: 0.1, thick: 0.026, width: 0.12, colors: mountain.LAUZE });
      if (half > 0.31) mountain.drift(b, -0.12, y + 0.035, 0, 0.07, 0.03);
    },
    paddle: (b) => void b.use(mountain.LARCH[2], { vary: 0.07, snow: 0.3 }), spoke: (b) => void b.use(mountain.LARCH_DARK, { vary: 0.05, snow: 0.3 }),
    trim: (b) => {
      flagpole(b, [MILL.x + 0.29, 0.94, MILL.z], 0.42, 0.013, 0.26);
      b.move(GX, 1.09, GZ - 0.097, () => fine(b, () => mountain.horns(b, 0.7)));
      mountain.crag(b, -0.72, 0.5, 0.11, -0.2, { foot: -0.75, steps: 2 });
      mountain.crag(b, -0.95, 0.46, 0.09, 0.08, { foot: -0.5, steps: 2 });
    },
  },
  // Basalte aux joints clairs, tuiles vernissées, et toute la ferraille en cuivre.
  volcano: {
    core: '#8a5a48', stones: ['#655c63', '#82777c', '#a4553d'], ring: volcano.SCORIA, wood: ['#5b4038', '#6d4c40', '#493430'], metal: volcano.REDCOPPER, body: volcano.JOINT,
    wall: (b, s, rows, wide) => stones(b, s, rows, wide * 1.05, { depth: 0.024, gap: 0.009, accent: 0.09 }),
    face: (b, step) => { if (step > 1) for (const x of [-1.05, -0.68]) volcano.column(b, x, face(-0.3) + 0.045, step === 2 ? 0.2 : 0.44, 0.06, { from: -0.8, lean: 0 }); },
    lake: (b, step) => bank(b, step, ['#6a4a42', '#7a5046', '#5d4a48'], (p, k) => lump(b, p, k % 3 ? volcano.BASALT[k % 4] : volcano.SCORIA[k % 2])),
    deck: (b) => {
      stones(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.24, -0.02), 3, 0.18, { depth: 0.022, lit: 0.42, accent: 0.08, gap: 0.008 });
      b.use('#8a6a5a', { vary: 0.02, snow: 0.6 });
      skin(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.24, -0.02), 12, 1, () => {});
      curb(b, volcano.BASALT, 0.075, 0.055, 0.22);
    },
    house: (b, len) => stones(b, sheer(len, MILL.foot, MILL.eave), 4, 0.13, { depth: 0.018, accent: 0.1 }),
    gable: (b, half, y0, y1) => { b.use(volcano.BASALT[1], { vary: 0.04, snow: 0.3 }); triangle(b, half, y0, y1); b.use('#ff9a3c', { glow: 2, snow: 0, vary: 0 }).face([[-0.022, y0 + 0.07, 0.003], [0.022, y0 + 0.07, 0.003], [0.022, y0 + 0.12, 0.003], [0, y0 + 0.145, 0.003], [-0.022, y0 + 0.12, 0.003]]); },
    roof: (b, s, rows, wide, team) => tiles(b, s, { rows, wide, tip: 0.55, under: '#3a2a33', paint: team ? glazed(b, volcano.GLAZE, 2) : () => void b.use(pick(b, volcano.GLAZE), { vary: 0.06, snow: 1 }) }),
    ridge: (b, half, y) => {
      coping(b, (f) => [lerp(-half, half, f), y, 0], 5, 0.025, () => b.use(volcano.SCORIA[1], { vary: 0.05, snow: 1 }));
      if (half > 0.31) both((s) => volcano.shard(b, [s * (half - 0.01), y, 0], [s * (half + 0.03), y + 0.15, 0], 0.028));
    },
    paddle: (b) => void b.use(volcano.COPPERY[2], { glow: 1, vary: 0.05, snow: 0.2 }), spoke: (b) => void b.use(volcano.COPPERY[1], { glow: 1, vary: 0.04, snow: 0.2 }),
    trim: (b) => {
      flagpole(b, [MILL.x, 0.94, MILL.z], 0.42, 0.013, 0.26);
      for (const x of [-1.05, -0.68]) b.move(x, 0.5, face(-0.3) + 0.045, () => volcano.firebasket(b, -0.04, 0.8));
    },
  },
  // Une cale de galets, des bardeaux blanchis, une voûte de brique et des os de baleine au faîte.
  coast: {
    core: '#cdb88c', stones: ['#a3a5a2', '#c9c5bd', '#8f918f', '#e6e0d5'], ring: ['#c07d5c', '#ab694a', '#cb8a67'], wood: [coast.salted(0.3), coast.salted(0.6), coast.salted(0.05)], metal: '#6a7476', body: '#d8d0c0',
    wall: (b, s, rows, wide) => courses(b, s, { rows, width: wide * 0.72, deep: 0.034, wild: 1, colors: ['#a3a5a2', '#c9c5bd', '#8f918f', '#e6e0d5', '#b6aea0', '#7f8788'], snow: 0.5 }),
    face: (b, step) => {
      for (const x of [-1.08, -0.62, 0.02]) coast.spar(b, [x, -0.84, face(-0.8) + 0.05], [x, step === 1 ? 0.05 : step === 2 ? 0.4 : 0.64, face(0.45) + 0.045], 0.036, 0.3, 7);
      if (step === 3) fine(b, () => coast.net(b, (u, v) => { const x = lerp(-1.06, -0.64, u); const y = lerp(0.06, 0.5 - 0.11 * Math.sin(u * Math.PI), v); return [x, y, face(y) + 0.06]; }, 6, 5, 4));
    },
    lake: (b, step) => bank(b, step, [coast.SAND, '#d9c08a', '#ecd8a6'], (p, k) => (k % 3 ? coast.pebble(b, p[0], p[1], p[2], 0.055) : coast.oyat(b, [p[0], p[1] - 0.02, p[2]], 1)), 16),
    deck: (b) => { planks(b, -FLAT - 0.12, FLAT + 0.12, 0.112, [coast.salted(0.7), coast.salted(0.4), coast.salted(0.9)], { half: 0.225, rag: 0.02 }); curb(b, ['#c9c5bd', '#a3a5a2', '#e6e0d5', '#b6aea0'], 0.075, 0.05, 0.13); },
    house: (b, len) => coast.siding(b, () => len / 2, MILL.foot, MILL.eave, 5, () => void b.use(coast.salted(0.35 + b.random() * 0.55), { vary: 0.02, snow: 0.4 })),
    gable: (b, half, y0, y1) => { b.use(coast.salted(0.7), { vary: 0.03, snow: 0.4 }); triangle(b, half, y0, y1); b.move(0, y0 + 0.09, 0.004, () => coast.porthole(b, 0.036, true)); },
    roof: (b, s, rows, wide, team) => tiles(b, s, { rows, wide, tip: 0.08, under: '#8f8371', paint: team ? glazed(b, coast.SHAKES, 2) : () => void b.use(pick(b, coast.SHAKES), { vary: 0.05, snow: 1 }) }),
    ridge: (b, half, y) => {
      b.use(PATINA, { vary: 0.03, snow: 0.6 }).tube([[-half, y + 0.004, 0], [half, y + 0.004, 0]], 0.022, 6);
      if (half > 0.31) both((s) => coast.limb(b.use(BONE, { vary: 0.03, snow: 0.4 }), [[s * (half - 0.03), y, 0], [s * (half + 0.03), y + 0.07, 0], [s * (half + 0.02), y + 0.16, 0]], [0.024, 0.02, 0.008], 6, [0, 0, 1]));
    },
    paddle: (b) => void b.use('#6fae9f', { vary: 0.06, snow: 0.3 }), spoke: (b) => void b.use(coast.salted(0.2), { vary: 0.03, snow: 0.3 }),
    trim: (b) => {
      flagpole(b, [-0.62, 0.62, face(0.45) + 0.045], 0.46, 0.012, 0.26);
      coast.gull(b, [-1.08, 0.66, face(0.45) + 0.055], 0.6, 0.95);
      for (const [x, z, k] of [[-0.72, 0.5, 0], [0.08, 0.56, 1]] as const) coast.scallop(b, x, x > 0 ? -0.64 : -0.4, z, 0.05, k * 2, coast.SHELLS[k]);
    },
  },
};

export const medieval: Dam = (b, land, step) => {
  const kind = KINDS[land];
  joint(b, 'still', [0, 0, 0], () => {
    dike(b, kind, step);
    mouth(b, kind, step);
    apron(b, kind.stones, step === 3 ? 12 : 7, { clear: (x) => step === 3 && (Math.abs(x - GX) < 0.2 || Math.abs(x - WX) < 0.3) });
    banks(b, land, { from: 1.08, skip: (x, z) => x > 0 && z > 0 && x < 1.3 });
    mill(b, land, kind, step);
    if (step > 1) hoist(b, kind, step);
    if (step === 3) { kind.deck(b); kind.trim(b); return; }
    const put = (p: Vec3, q: Vec3, r: number): void => pole(b, p, q, r, kind.wood[1], { around: 5 });
    const board = (): void => void b.use(kind.wood[0], { vary: 0.08, snow: 0.8 });
    staging(b, -1.02, -0.6, 0.5, -0.5, step === 1 ? [0.11] : [-0.1, 0.24], put, board);
    if (step === 1) cordeau(b, top(step) - 0.01, [[-0.78, GX - 0.24], [GX + 0.22, 0.78]], kind.stones);
    if (step === 2) staging(b, 0.02, 0.56, 0.5, -0.62, [-0.16, 0.16], put, board);
    // Les pierres qui attendent sur la rive.
    for (let k = 0; k < 7; k++) b.use(pick(b, kind.ring ?? kind.stones), { vary: 0.06, snow: 0.8 }).move(-1.36 + (k % 4) * 0.12 + (k > 3 ? 0.06 : 0), CREST - 0.03 + (k > 3 ? 0.075 : 0), any(b, 0.08), () => b.turn(any(b, 0.2), () => b.box(0.1, 0.075, 0.16, { bevel: 0.012 })));
  });
  if (step === 3) jet(b, land, [GX, SILL + 0.07, 0.42], GAP * 1.85, { thick: 0.13, reach: 0.17, back: 0.16 });
};
