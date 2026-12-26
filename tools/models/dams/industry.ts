import * as coast from '../ages/coast.ts';
import * as forest from '../ages/forest.ts';
import * as marsh from '../ages/marsh.ts';
import * as mountain from '../ages/mountain.ts';
import * as volcano from '../ages/volcano.ts';
import { CREAM, pole, type Spot } from '../buildings.ts';
import { box, BRICK, coping, DRESSED, frieze, gaslight, glazed, IRON, KILN, loft, oblong, plate, quoins, roundDoor, sash, sheer, SLATE, slopes, walls } from '../epochs.ts';
import { lerp, type Vec3 } from '../lib/engine/math.ts';
import { mix, type Builder } from '../lib/engine/mesh.ts';
import { joint } from '../rig.ts';
import { both, seq } from '../trade.ts';
import { any, apron, banks, block, bricksOn, caps, cordeau, courses, CREST, derrick, face, few, fine, flagpole, FLAT, jet, lapped, lauzes, own, pick, planks, rails, recess, skin, sprig, staging, stones, tiles, upstream, walkway, type Dam, type Land, type Step } from './kit.ts';

/**
 * L'industrie : une écluse. Deux bajoyers, un sas sous le pont, et de grandes portes de bois ferrées qui s'arc-boutent
 * contre le lac ; sur chaque bajoyer une vantelle, sa crémaillère et son volant de fonte. L'éclusier habite à côté.
 */

/** Le sas : sa demi-largeur, où pivotent les portes, combien elles rentrent vers l'amont. */
const [BAY, HINGE, LEAN] = [0.29, 0.4, 0.332];
/** Les bajoyers : jusqu'où ils vont, vers la rive et vers l'aval. */
const [PIER, NOSE] = [0.64, 0.43];
/** La vantelle au milieu de chaque bajoyer. */
const [VX, VR] = [0.465, 0.06];
const top = (step: Step): number => (step === 1 ? 0.06 : step === 2 ? 0.3 : 0.46);
/** La maison : son milieu, sa largeur, sa profondeur, ses hauteurs. */
const HOME = { x: -0.97, z: 0.42, w: 0.42, d: 0.28, foot: 0.16, eave: 0.54, ridge: 0.82 } as const;

interface Kind {
  base: string;
  /** Le parement d'un mur, de `w` sur `h`. */
  wall: (b: Builder, s: Spot, w: number, h: number) => void;
  /** Le couronnement et les chaînes d'angle. */
  stone: readonly string[];
  deck: (b: Builder) => void;
  door: readonly string[];
  strap: string;
  iron: string;
  lake: (b: Builder, step: Step) => void;
  body: string;
  house: (b: Builder, len: number, side: number) => void;
  /** Le toit, son faîte et sa cheminée, dans le repère de la maison. */
  roof: (b: Builder) => void;
  frame: string;
  trim: (b: Builder) => void;
}
const HW = HOME.w / 2;
const HD = HOME.d / 2;

const cast = (b: Builder, color: string): void => void b.use(color, { vary: 0.03, snow: 0.35 });
const brick = (base: string, tones: readonly string[], share = 0.3) => (b: Builder, s: Spot, w: number, h: number): void => { skin(b, s, 1, 1, () => b.use(base, { vary: 0.015, snow: 0.3 })); bricksOn(b, s, Math.max(2, Math.round(h / 0.045)), Math.max(1, Math.round(w / 0.095)), tones, share); };

/** Un mur et sa tablette : `x` d'un bout à l'autre, ses faces aval et amont. */
function abutment(b: Builder, kind: Kind, s: number, step: Step): void {
  const y1 = top(step);
  const [x0, x1]: [number, number] = s > 0 ? [PIER - 0.02, 1.25] : [-1.25, 0.02 - PIER];
  b.use(kind.base, { vary: 0.02, snow: 0.4 });
  block(b, [x0, x1], [-0.7, y1], [-0.25, 0.26]);
  if (step === 1) return;
  kind.wall(b, face(x0, x1, -0.3, y1, 0.262), x1 - x0, y1 + 0.3);
  if (step === 3) for (const z of [-0.255, 0.255]) for (let k = 0; k < few(4, 2); k++) { const w = (x1 - x0) / few(4, 2); b.use(kind.stone[k % kind.stone.length], { vary: 0.03, snow: 0.8 }); block(b, [x0 + k * w + 0.004, x0 + (k + 1) * w - 0.004], [0.455, 0.52], [z - 0.04, z + 0.04]); }
}
/** Un bajoyer, ses chaînes de pierre, son avant-bec côté lac. */
function pier(b: Builder, kind: Kind, s: number, step: Step): void {
  const y1 = top(step);
  const [x0, x1]: [number, number] = s > 0 ? [BAY, PIER] : [-PIER, -BAY];
  b.use(kind.base, { vary: 0.02, snow: 0.4 });
  block(b, [x0, x1], [-0.8, y1], [-0.3, NOSE]);
  const mid = (x0 + x1) / 2;
  kind.wall(b, face(x0 + 0.03, x1 - 0.03, -0.72, y1, NOSE + 0.001), 0.29, y1 + 0.72);
  // Le retour, du côté de la rive.
  const out = s * PIER;
  kind.wall(b, s > 0 ? (u, v) => [out + 0.001, lerp(-0.45, y1, v), lerp(NOSE, 0.27, u)] : (u, v) => [out - 0.001, lerp(-0.45, y1, v), lerp(0.27, NOSE, u)], 0.16, y1 + 0.45);
  const high = few(0.105, 0.3);
  const n = Math.round((y1 + 0.74) / high);
  for (let k = 0; k < n; k++) for (const e of [-1, 1]) {
    const [p, q] = (k + (e > 0 ? 1 : 0)) % 2 ? [0.095, 0.06] : [0.06, 0.095];
    const x = mid + e * (0.175 - p / 2 + 0.01);
    b.use(pick(b, kind.stone), { vary: 0.035, snow: 0.4 });
    block(b, [x - p / 2, x + p / 2], [-0.74 + k * high, -0.74 + (k + 1) * high - 0.007], [NOSE - q + 0.012, NOSE + 0.012]);
  }
  b.use(kind.stone[1], { vary: 0.03, snow: 0.6 }).move(mid, 0, -0.29, () => b.lathe([[0.17, -0.5], [0.165, y1]], 12));
  if (step < 3) return;
  b.use(kind.stone[0], { vary: 0.03, snow: 0.8 });
  b.move(mid, 0, -0.29, () => b.lathe([[0.165, 0.44], [0.19, 0.455], [0.19, 0.5], [0, 0.505]], 12));
  block(b, [x0 - 0.018, x1 + 0.018], [0.455, 0.51], [0.24, NOSE + 0.03], 0.012);
  // La bouche de la vantelle.
  mountain.vaulted(b, s * VX, -0.05, VR, 0.06, NOSE + 0.004, { n: few(7, 5), w: 0.036, deep: 0.03, colors: kind.stone, back: 0.003 });
  b.use(kind.stone[1], { vary: 0.03, snow: 0.6 });
  block(b, [s * VX - 0.1, s * VX + 0.1], [-0.095, -0.05], [NOSE - 0.02, NOSE + 0.045], 0.008);
}
/** Le pont sur le sas : deux poutres rivetées, et le noir dessous. */
function bridge(b: Builder, kind: Kind): void {
  recess(b, [-BAY, BAY], [-0.74, 0.43], 0.36, 0.42, () => b.use(mix(kind.base, '#2b2723', 0.35), { vary: 0.03, snow: 0 }), '#1f2426');
  cast(b, kind.iron);
  for (const z of [-0.262, 0.262]) {
    block(b, [-BAY - 0.02, BAY + 0.02], [0.4, 0.5], [z - 0.014, z + 0.014]);
    for (const y of [0.4, 0.488]) block(b, [-BAY - 0.02, BAY + 0.02], [y, y + 0.014], [z - 0.026, z + 0.026]);
  }
  fine(b, () => { b.use(mix(kind.iron, '#ffffff', 0.3), { vary: 0.02, snow: 0.2 }); marsh.rivets(b, [-BAY + 0.02, 0.45, 0.277], [BAY - 0.02, 0.45, 0.277], 9, [0, 0, 1], 0.009); });
  // Le fond du sas : un radier où glisse l'eau.
  b.use(kind.stone[1], { vary: 0.03, snow: 0.4 });
  block(b, [-BAY, BAY], [-0.8, -0.72], [0.0, NOSE + 0.06]);
}
/** Une porte : bordages debout, traverses, ferrures, et la poutre de flèche qui la pousse. */
function door(b: Builder, kind: Kind, s: number): void {
  const L = 0.3;
  joint(b, 'leaf', [s * (BAY - 0.012), 0, HINGE], () => b.move(s * (BAY - 0.012), 0, HINGE, () => b.turn(-s * LEAN, () => {
    const at = (f: number): number => -s * f * L;
    for (let k = 0; k < 5; k++) { b.use(kind.door[k % kind.door.length], { vary: 0.06, snow: 0.25 }).move(at((k + 0.5) / 5), -0.7, 0, () => b.box((L / 5) * 0.94, 1.17, 0.026, { bevel: 0 })); }
    b.use(mix(kind.door[0], '#2b1a10', 0.25), { vary: 0.04, snow: 0.3 });
    for (const [f, h] of [[0.04, 1.225], [0.96, 1.18]] as const) b.move(at(f), -0.72, 0.004, () => b.box(0.042, h, 0.052, { bevel: 0.007 }));
    b.move(at(0.5), 0.425, 0.004, () => b.box(L * 0.98, 0.048, 0.05, { bevel: 0.007 }));
    for (const y of [-0.64, -0.3, 0.04, 0.35]) b.move(at(0.5), y, 0.018, () => b.box(L * 0.94, 0.045, 0.022, { bevel: 0 }));
    b.use(kind.strap, { vary: 0.03, snow: 0.2 });
    for (const y of [-0.215, 0.125, 0.29]) { b.move(at(0.42), y, 0.0165, () => b.box(L * 0.82, 0.021, 0.008, { bevel: 0 })); fine(b, () => marsh.rivets(b, [at(s > 0 ? 0.75 : 0.12), y + 0.0105, 0.0205], [at(s > 0 ? 0.12 : 0.75), y + 0.0105, 0.0205], 4, [0, 0, 1], 0.009)); }
    // La marque du joueur, en travers de chaque vantail : à elles deux, un chevron.
    own(b);
    const band = (y: number, h: number, z: number): Vec3[] => { const line: Vec3[] = [[at(0.08), y + 0.055, z], [at(0.92), y - 0.075, z], [at(0.92), y - 0.075 + h, z], [at(0.08), y + 0.055 + h, z]]; return s < 0 ? line : [line[1], line[0], line[3], line[2]]; };
    b.face(band(0.185, 0.075, 0.0302));
    own(b, 1);
    b.face(band(0.264, 0.016, 0.0304)).face(band(0.165, 0.016, 0.0304));
    // La poutre de flèche, blanche au bout : tout entière du côté de la rive, elle ne passe jamais sur le chemin.
    b.use(kind.door[1], { vary: 0.04, snow: 0.6 }).move(s * 0.125, 0.505, 0, () => b.box(0.37, 0.052, 0.056, { bevel: 0.01 }));
    b.use(CREAM, { vary: 0.01, snow: 0.6 }).move(s * 0.31, 0.503, 0, () => b.box(0.07, 0.057, 0.061, { bevel: 0.008 }));
  })), -s * 1.2);
}
/** Une vantelle : sa plaque et sa crémaillère montent le long du bajoyer, un volant à la couleur du joueur les mène. */
function paddle(b: Builder, kind: Kind, s: number): void {
  const [x, z] = [s * VX, NOSE + 0.03];
  joint(b, 'gate', [x, 0, z], () => {
    cast(b, mix(kind.iron, '#10181a', 0.25));
    b.move(x, -0.055, z - 0.006, () => b.box(0.145, 0.135, 0.016, { bevel: 0 }));
    cast(b, kind.iron);
    b.move(x, 0.07, z, () => b.box(0.022, 0.66, 0.018, { bevel: 0 }));
    fine(b, () => { for (let k = 0; k < 9; k++) b.move(x + s * 0.016, 0.4 + k * 0.034, z, () => b.box(0.013, 0.015, 0.016, { bevel: 0 })); });
  }, 0.15);
  const hub = hubOf(s);
  joint(b, 'crank', hub, () => b.move(...hub, () => volcano.valve(b, 0.078)), s * 0.9);
}
const hubOf = (s: number): Vec3 => [s * (VX + 0.062), 0.655, NOSE + 0.042];
/** Ce qui porte le volant et guide la crémaillère. */
function stand(b: Builder, kind: Kind, s: number): void {
  const [hub, x, z] = [hubOf(s), s * VX, NOSE + 0.03];
  cast(b, kind.iron);
  b.move(hub[0], 0.505, z - 0.035, () => b.lathe([[0.042, 0], [0.036, 0.018], [0.018, 0.034], [0.015, 0.16], [0.026, 0.172], [0.02, 0.195], [0, 0.205]], 8));
  for (const y of [0.18, 0.34]) block(b, [x - 0.026, x + 0.026], [y, y + 0.022], [NOSE, z + 0.018]);
}
/** La maison de l'éclusier : une porte ronde, une fenêtre allumée. */
function lodge(b: Builder, kind: Kind, step: Step): void {
  const { x, z, w, d, foot, eave, ridge } = HOME;
  const base = step === 1 ? 0.02 : foot;
  b.use(kind.stone[1], { vary: 0.03, snow: 0.5 });
  block(b, [x - w / 2 - 0.02, x + w / 2 + 0.02], [-0.55, base], [z - d / 2, z + d / 2 + 0.02]);
  if (step === 1) return;
  if (step === 2) {
    kind.wall(b, face(x - w / 2, x + w / 2, foot, 0.34, z + d / 2), w, 0.18);
    const put = (p: Vec3, q: Vec3): void => pole(b, p, q, 0.014, kind.door[1], { around: 4, tip: 'none' });
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) { put([x + sx * (HW - 0.02), foot, z + sz * (HD - 0.02)], [x + sx * (HW - 0.02), eave, z + sz * (HD - 0.02)]); put([x + sx * (HW - 0.02), eave, z + sz * HD], [x + sx * (HW - 0.02), ridge, z]); }
    for (const sz of [-1, 1]) put([x - HW, eave, z + sz * (HD - 0.01)], [x + HW, eave, z + sz * (HD - 0.01)]);
    put([x - HW - 0.03, ridge, z], [x + HW + 0.03, ridge, z]);
    return;
  }
  b.move(x, 0, z, () => {
    b.use(kind.body, { vary: 0.015, snow: 0.25 });
    loft(b, oblong(w, d, 0.006), [[0, foot], [0, eave + 0.02]], false);
    walls(b, w, d, (len, side) => kind.house(b, len, side), [0, 1, 3]);
    kind.roof(b);
    shutters(b);
    b.move(0.1, foot - 0.02, HD + 0.008, () => roundDoor(b, 0.08, { frame: kind.frame, sill: kind.stone[0], metal: '#d9a441', step: 0.09 }));
    b.move(-0.1, foot + 0.14, HD + 0.006, () => sash(b, 0.092, 0.13, { frame: kind.frame, lit: true, round: true }));
    b.turn(Math.PI / 2, () => b.move(0, foot + 0.15, HW + 0.006, () => sash(b, 0.08, 0.12, { frame: kind.frame })));
  });
}
const triangle = (b: Builder, half: number, y0: number, y1: number): void => void b.face([[-half, y0, 0], [half, y0, 0], [0, y1, 0]]);
const gables = (b: Builder, paint: () => void, more?: () => void): void => { for (const s of [-1, 1]) b.turn((s * Math.PI) / 2, () => b.move(0, 0, HW, () => { paint(); triangle(b, HD, HOME.eave, HOME.ridge - 0.02); more?.(); })); };
/** Une cheminée carrée, ses mitres. */
const chimney = (b: Builder, x: number, z: number, y0: number, y1: number, paint: () => void, cap: () => void): void => void b.move(x, 0, z, () => { paint(); loft(b, oblong(0.075, 0.075, 0.006), [[0, y0], [0, y1]], false); cap(); loft(b, oblong(0.075, 0.075, 0.006), [[0, y1 - 0.02], [0.014, y1 - 0.012], [0.014, y1 + 0.014], [-0.01, y1 + 0.02]]); b.use('#5a4038', { snow: 0.3 }).move(0, y1 + 0.015, 0, () => b.lathe([[0.017, 0], [0.013, 0.04], [0, 0.04]], 6)); });
/** Des volets au joueur, de part et d'autre de la fenêtre de façade. */
const shutters = (b: Builder): void => { for (const s of [-1, 1]) { own(b); b.move(-0.1 + s * 0.082, HOME.foot + 0.13, HD, () => plate(b, box(0.042, 0.135), 0.014)); } };

/** Ce que l'on voit de la crête : le chemin, entre deux tablettes. */
const paved = (b: Builder, colors: readonly string[], joints: string, rows = 4, wide = 0.12, lift = -0.012): void => { skin(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.235, lift), 12, 1, () => b.use(joints, { vary: 0.02, snow: 0.8 })); courses(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.225, lift), { rows, width: wide, deep: 0.012, wild: 0.15, colors, snow: 1 }); };

const KINDS: Record<Land, Kind> = {
  // Brique rouge, chaînes de calcaire, ardoise : la petite sœur de l'hôtel de ville.
  meadow: {
    base: BRICK, wall: brick(BRICK, KILN), stone: [DRESSED, '#dccdae', '#e8dabc'], door: ['#7a4c30', '#8d5b3a', '#6b4028'], strap: '#33403f', iron: IRON, body: BRICK, frame: DRESSED,
    deck: (b) => paved(b, ['#cbb898', '#bda888', '#d6c6a8'], '#a08f74'),
    lake: (b, step) => { if (step > 1) brick(BRICK, KILN)(b, upstream(-1.24, 1.24, [-0.4, 0.252], [top(step), 0.252]), 2.4, 0.8); },
    house: (b, len) => bricksOn(b, sheer(len, HOME.foot, HOME.eave), 10, Math.round(len / 0.07), KILN, 0.32),
    roof: (b) => {
      quoins(b, HOME.w, HOME.d, HOME.foot, HOME.eave, 0.062, 0.042);
      gables(b, () => b.use(BRICK, { vary: 0.02, snow: 0.2 }), () => { b.use(DRESSED, { vary: 0.02, snow: 0.4 }); b.move(0, HOME.eave + 0.09, 0, () => plate(b, box(0.05, 0.05), 0.008)); });
      slopes(HOME.w + 0.07, HOME.d + 0.08, HOME.eave - 0.015, HOME.ridge).forEach((s) => tiles(b, s, { rows: 5, wide: 0.075, under: '#39454f', thick: 0.014, paint: glazed(b, SLATE, 3) }));
      coping(b, (f) => [lerp(-HW - 0.04, HW + 0.04, f), HOME.ridge + 0.005, 0], 4, 0.018, () => b.use('#69b09a', { vary: 0.04, snow: 0.8 }));
      chimney(b, -0.12, 0, 0.7, 0.97, () => b.use(BRICK, { vary: 0.03, snow: 0.3 }), () => b.use(DRESSED, { vary: 0.02, snow: 0.8 }));
    },
    trim: (b) => {
      b.move(0, 0.42, 0, () => gaslight(b, 0.78, 0.34, 0.42));
      flagpole(b, [HOME.x + HW + 0.02, HOME.ridge - 0.02, HOME.z], 0.38, 0.011, 0.26);
      sprig(b, 'meadow', [0.95, 0.24, 0.42], 0, 1.1); sprig(b, 'meadow', [1.12, 0.3, 0.36], 3, 1.1);
    },
  },
  // Tout en bois d'œuvre, comme la scierie : des bajoyers de pièces empilées, une maison à clins et sa dentelle.
  forest: {
    base: '#6a4a33', wall: (b, s, w, h) => lapped(b, s, Math.max(2, Math.round(h / 0.105)), ['#96683f', '#85593a', '#a6764a'], '#4a3322', 0.02), stone: ['#7b573b', '#8d6846', '#6b4a32'], door: [forest.REDWOOD[0], forest.REDWOOD[2], forest.REDWOOD[1]], strap: '#34423a', iron: '#2f4a3c', body: '#d3a05c', frame: '#f8edd4',
    deck: (b) => planks(b, -FLAT - 0.12, FLAT + 0.12, 0.098, ['#a87c50', '#96683f', '#b98d5e'], { half: 0.232, rag: 0.012 }),
    lake: (b, step) => { if (step > 1) lapped(b, upstream(-1.24, 1.24, [-0.4, 0.252], [top(step), 0.252]), 6, ['#96683f', '#85593a', '#a6764a'], '#4a3322'); },
    house: (b, len) => coast.siding(b, () => len / 2, HOME.foot, HOME.eave, 8, () => void b.use(pick(b, ['#d3a05c', '#dbaa68', '#c99450']), { vary: 0.03, snow: 0.2 }), 0.01),
    roof: (b) => {
      gables(b, () => b.use('#d3a05c', { vary: 0.03, snow: 0.2 }), () => b.move(0, HOME.eave + 0.1, 0.003, () => coast.porthole(b, 0.03, true, '#f8edd4')));
      slopes(HOME.w + 0.09, HOME.d + 0.09, HOME.eave - 0.02, HOME.ridge + 0.03).forEach((s, k) => {
        tiles(b, s, { rows: 6, wide: 0.066, thick: 0.013, under: '#2f4234', paint: forest.shingled(b, forest.GREEN, { rows: 6, collar: 3, moss: 0.2, seed: k * 1.9 + 0.5 }) });
        if (!k) forest.lace(b, [-HW - 0.045, HOME.eave - 0.02, HD + 0.047], [HW + 0.045, HOME.eave - 0.02, HD + 0.047], 6, 0.055);
      });
      b.use('#f8edd4', { vary: 0.02, snow: 0.8 }).tube([[-HW - 0.05, HOME.ridge + 0.034, 0], [HW + 0.05, HOME.ridge + 0.034, 0]], 0.014, 5);
      b.move(-0.11, 0.66, 0, () => marsh.funnel(b, 0.42, 0.03, { color: '#3a4540' }));
    },
    trim: (b) => {
      flagpole(b, [HOME.x + HW + 0.03, HOME.ridge, HOME.z], 0.38, 0.011, 0.26);
      for (const [x, y] of [[0.8, 0], [0.9, 0], [1.0, 0], [0.85, 0.085], [0.95, 0.085]] as const) forest.log(b, [x, 0.27 + y + (x - 0.8) * 0.1, 0.32], [x + any(b, 0.02), 0.27 + y + (x - 0.8) * 0.1, 0.58], 0.046, pick(b, [forest.TRUNK.mid, forest.TRUNK.high]), 7);
      forest.fern(b, 1.14, 0.4, 1, 0.26); forest.fern(b, 0.7, 0.5, 1, 0.06); forest.cap(b, 1.08, 0.24, 0.5, 0.9);
    },
  },
  // Des caissons de tôle rivetée, une ligne de rouille, un berceau de zinc.
  marsh: {
    base: marsh.PLATE, wall: (b, s, w, h) => {
      const [nu, nv] = [Math.max(1, Math.round(w / 0.24)), Math.max(1, Math.round(h / 0.3))];
      skin(b, s, nu, nv, (i, j) => b.use(mix(marsh.PLATE, (i + j) % 2 ? '#5d7a7a' : '#2f4446', 0.28), { vary: 0.03, snow: 0.3 }));
      fine(b, () => { b.use('#7f9a97', { glow: 1, vary: 0.03, snow: 0.2 }); for (let j = 0; j <= nv; j++) { const v = Math.min(0.97, j / nv + 0.03); marsh.rivets(b, s(0.03, v), s(0.97, v), Math.max(2, Math.round(w / 0.07)), [0, 0, 1], 0.0085); } });
    }, stone: ['#5d7a7a', '#4c6668', '#6d8a88'], door: ['#8d5b3a', '#7a4c30', '#9a6a48'], strap: '#c9b98c', iron: '#33484a', body: '#7d9a96', frame: DRESSED,
    deck: (b) => { planks(b, -FLAT - 0.12, FLAT + 0.12, 0.086, ['#8d857a', '#7b746b', '#9a9286'], { half: 0.232, rag: 0 }); },
    lake: (b, step) => { if (step > 1) { skin(b, upstream(-1.24, 1.24, [-0.4, 0.252], [top(step), 0.252]), 8, 2, (i, j) => b.use(mix(marsh.PLATE, (i + j) % 2 ? '#5d7a7a' : '#2f4446', 0.28), { vary: 0.03, snow: 0.3 })); for (const x of [-1.1, -0.85, 0.85, 1.1]) b.use('#33484a', { vary: 0.03, snow: 0.3 }).tube([[x, -0.45, -0.29], [x, 0.5, -0.29]], 0.03, 6); } },
    house: (b, len) => { skin(b, sheer(len, HOME.foot, HOME.eave), Math.round(len / 0.14), 1, (i) => b.use(i % 2 ? '#7d9a96' : '#8aa6a1', { vary: 0.02, snow: 0.2 })); b.use(DRESSED, { vary: 0.02, snow: 0.3 }); for (const y of [HOME.foot, HOME.eave - 0.025]) plate(b, box(len, 0.025, 0, y), 0.012); fine(b, () => { b.use('#c9d6d0', { glow: 1, vary: 0, snow: 0.2 }); marsh.rivets(b, [-len / 2 + 0.03, HOME.eave - 0.045, 0.002], [len / 2 - 0.03, HOME.eave - 0.045, 0.002], Math.round(len / 0.06), [0, 0, 1], 0.008); }); },
    roof: (b) => {
      const roof = marsh.tunnel(HOME.w + 0.08, HOME.d + 0.08, HOME.eave - 0.01, HOME.ridge - 0.03, 0.8);
      marsh.seamed(b, roof, 6, 6, { paint: marsh.banded(b, 1, 1) });
      for (const s of [-1, 1]) b.turn((s * Math.PI) / 2, () => b.move(0, 0, HW, () => { b.use('#8aa6a1', { vary: 0.02, snow: 0.2 }).face(seq(8).map((v): Vec3 => { const p = roof(0.5, v); return [p[2] * 0.93, p[1] - 0.012, 0]; })); b.move(0, HOME.eave + 0.07, 0.003, () => coast.porthole(b, 0.036, true, '#d9a441')); }));
      b.move(-0.12, HOME.ridge - 0.1, 0, () => marsh.funnel(b, 0.4, 0.034));
    },
    trim: (b) => {
      flagpole(b, [HOME.x + HW + 0.02, HOME.ridge - 0.1, HOME.z], 0.44, 0.011, 0.26);
      // Une pompe à vapeur, sa conduite qui plonge dans le lac.
      b.move(0.94, 0.24, 0.4, () => { b.use('#4c6668', { vary: 0.03, snow: 0.4 }); block(b, [-0.13, 0.13], [-0.3, 0.05], [-0.09, 0.09], 0.01); b.use('#9a5a3a', { glow: 1, vary: 0.03, snow: 0.3 }).move(0, 0.15, 0, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.13], [0.06, -0.12], [0.075, -0.08], [0.075, 0.08], [0.06, 0.12], [0, 0.13]], 10))); b.move(0.07, 0.2, 0, () => marsh.funnel(b, 0.3, 0.03)); });
      for (const [x, y, z, k] of [[0.7, -0.05, 0.5, 2], [1.16, 0.2, 0.48, 1], [-0.7, -0.12, 0.52, 1]] as const) b.move(0, y, 0, () => marsh.rush(b, x, z, 1.1, k));
    },
  },
  // Du granit taillé au millimètre, de l'ardoise, et la neige qui reste sur les tablettes.
  mountain: {
    base: '#a4a9ad', wall: (b, s, w, h) => courses(b, s, { rows: Math.max(2, Math.round(h / 0.12)), width: 0.19, deep: 0.018, wild: 0.12, colors: mountain.GRANITE, snow: 0.5 }), stone: [mountain.PALE, '#d8dad9', '#e2e0d8'], door: [mountain.LARCH[1], mountain.LARCH[0], mountain.LARCH_DARK], strap: '#3a4046', iron: '#3f4a52', body: '#b6bbbf', frame: mountain.PALE,
    deck: (b) => paved(b, mountain.GRANITE, '#8f959a', 3, 0.16, -0.018),
    lake: (b, step) => { if (step > 1) courses(b, upstream(-1.24, 1.24, [-0.4, 0.252], [top(step), 0.252]), { rows: 5, width: 0.24, deep: 0.02, wild: 0.15, colors: mountain.GRANITE, snow: 0.6 }); },
    house: (b, len) => courses(b, sheer(len, HOME.foot, HOME.eave), { rows: 4, width: 0.12, deep: 0.016, wild: 0.15, colors: mountain.GRANITE, snow: 0.4 }),
    roof: (b) => {
      gables(b, () => b.use('#c8cbcd', { vary: 0.02, snow: 0.3 }), () => { b.use('#8d5b3a', { vary: 0.03 }); b.move(0, HOME.eave + 0.06, 0, () => plate(b, box(0.055, 0.075), 0.01)); });
      slopes(HOME.w + 0.09, HOME.d + 0.065, HOME.eave - 0.03, HOME.ridge + 0.07).forEach((s) => { lauzes(b, s, { rows: 5, width: 0.1, thick: 0.02, colors: mountain.SLATES, dye: (row) => (row === 2 ? 1 : 0) }); });
      caps(b, (u) => [lerp(-HW - 0.05, HW + 0.05, u), HOME.ridge + 0.075, 0], { wide: 0.07, thick: 0.02, width: 0.11, colors: [mountain.PALE] });
      mountain.snowlay(b, slopes(HOME.w + 0.09, HOME.d + 0.065, HOME.eave - 0.03, HOME.ridge + 0.07)[0], 0.55, 1, 0.62, 1, 0.045, 5);
      chimney(b, -0.11, -0.02, 0.72, 1.0, () => b.use('#b6bbbf', { vary: 0.03, snow: 0.3 }), () => b.use(mountain.PALE, { vary: 0.02, snow: 0.8 }));
    },
    trim: (b) => {
      flagpole(b, [HOME.x + HW + 0.02, HOME.ridge + 0.02, HOME.z], 0.38, 0.011, 0.26);
      mountain.crag(b, 0.84, 0.4, 0.13, 0.3, { foot: -0.4, steps: 2 }); mountain.crag(b, 1.08, 0.38, 0.12, 0.42, { foot: -0.3, steps: 3 });
      b.move(0, 0.44, 0, () => gaslight(b, 0.72, 0.31, 0.4)); mountain.drift(b, -0.55, 0.505, 0.33, 0.055);
    },
  },
  // Brique de lave et cuivre rouge : la vapeur de la terre manœuvre les vantelles.
  volcano: {
    base: volcano.LAVABRICK, wall: brick(volcano.LAVABRICK, volcano.BAKED, 0.3), stone: ['#82777c', '#746a70', '#8f858a'], door: ['#5b4038', '#6d4c40', '#493430'], strap: volcano.BRASS, iron: '#4a3a3a', body: volcano.LAVABRICK, frame: '#a5968f',
    deck: (b) => { stones(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.225, -0.012), 3, 0.15, { depth: 0.014, lit: 0.4, accent: 0.06 }); skin(b, walkway(-FLAT - 0.1, FLAT + 0.1, 0.235, -0.012), 12, 1, () => b.use('#4a4045', { vary: 0.02, snow: 0.7 })); },
    lake: (b, step) => { if (step > 1) brick(volcano.LAVABRICK, volcano.BAKED)(b, upstream(-1.24, 1.24, [-0.4, 0.252], [top(step), 0.252]), 2.4, 0.8); },
    house: (b, len) => bricksOn(b, sheer(len, HOME.foot, HOME.eave), 10, Math.round(len / 0.07), volcano.BAKED, 0.34),
    roof: (b) => {
      const roof = volcano.barrelroof(HOME.w + 0.08, HOME.d + 0.08, HOME.eave, 0.24);
      volcano.copperroof(b, roof, 5, 6);
      frieze(b, (u, v) => roof(u, v / 2), 0.32, 0.72, 6, 0.018, 0.06);
      b.move(-0.13, 0.7, 0, () => { b.use('#5d5051', { vary: 0.03, snow: 0.3 }).lathe([[0.034, 0], [0.028, 0.24], [0.042, 0.26], [0.042, 0.29], [0.024, 0.29]], 9); b.use(volcano.MOLTEN, { glow: 2, vary: 0, snow: 0 }).lathe([[0.024, 0.286], [0, 0.287]], 7); });
    },
    trim: (b) => {
      flagpole(b, [HOME.x + HW + 0.02, HOME.ridge - 0.12, HOME.z], 0.46, 0.011, 0.26);
      // La conduite de vapeur court au pied du mur, un manomètre au bout.
      volcano.pipe(b, [[0.68, 0.02, 0.31], [0.68, 0.36, 0.31], [1.0, 0.36, 0.31], [1.0, 0.36, 0.42], [1.0, 0.05, 0.42]], 0.026, {});
      b.move(0.84, 0.4, 0.345, () => volcano.gauge(b, 0.05));
      volcano.column(b, 1.14, 0.42, 0.42, 0.055); volcano.column(b, 1.05, 0.5, 0.3, 0.05); volcano.column(b, 0.78, 0.46, 0.14, 0.05);
    },
  },
  // L'écluse du port : brique pâle, bois peint, et un feu qui se voit du large.
  coast: {
    base: '#cf8f6c', wall: brick('#cf8f6c', ['#dba07e', '#bf7d5b', '#e2b08f'], 0.3), stone: ['#f4eddd', '#e6dcc6', '#ece3d0'], door: ['#3f7c86', '#4f8f98', '#35707a'], strap: '#f4eddd', iron: '#2f4d66', body: coast.WASHED, frame: '#4f8f98',
    deck: (b) => planks(b, -FLAT - 0.12, FLAT + 0.12, 0.092, [coast.salted(0.75), coast.salted(0.5), coast.salted(0.95)], { half: 0.232, rag: 0 }),
    lake: (b, step) => { if (step > 1) brick('#cf8f6c', ['#dba07e', '#bf7d5b', '#e2b08f'])(b, upstream(-1.24, 1.24, [-0.4, 0.252], [top(step), 0.252]), 2.4, 0.8); },
    house: (b, len) => coast.siding(b, () => len / 2, HOME.foot, HOME.eave, 7, () => void b.use(coast.WASHED, { vary: 0.02, snow: 0.3 }), 0.009),
    roof: (b) => {
      gables(b, () => b.use(coast.WASHED, { vary: 0.02, snow: 0.3 }));
      slopes(HOME.w + 0.07, HOME.d + 0.08, HOME.eave - 0.015, HOME.ridge - 0.04).forEach((s) => tiles(b, s, { rows: 5, wide: 0.068, tip: 0.08, thick: 0.012, under: '#7d8c92', paint: glazed(b, ['#a9bcc2', '#b9cacd', '#9db0b8'], 3) }));
      // Le feu du port, à cheval sur le toit.
      b.move(-0.1, 0, -0.01, () => {
        b.use(coast.WASHED, { vary: 0.01, snow: 0.3 }).lathe([[0.082, 0.5], [0.07, 0.98]], 12);
        own(b);
        b.lathe([[0.0785, 0.74], [0.0745, 0.86]], 12);
        b.use('#2f4d66', { vary: 0.02, snow: 0.5 }).lathe([[0.07, 0.97], [0.1, 0.99], [0.1, 1.005], [0.045, 1.01]], 12);
        b.use('#fff0c0', { glow: 2, vary: 0, snow: 0 }).lathe([[0.045, 1.005], [0.045, 1.085]], 8, { smooth: false });
        b.use('#2f4d66', { vary: 0.02, snow: 0.6 }).lathe([[0.062, 1.08], [0.034, 1.125], [0.008, 1.14], [0, 1.17]], 10);
      });
    },
    trim: (b) => {
      flagpole(b, [HOME.x + HW + 0.02, HOME.ridge - 0.07, HOME.z], 0.38, 0.011, 0.26);
      coast.buoy(b, 0.82, 0.18, 0.4, 0.95, 0.16); coast.buoy(b, 1.0, 0.25, 0.44, 0.8, -0.22); coast.coil(b, 1.12, 0.3, 0.36, 0.07);
      coast.gull(b, [0.6, 0.51, 0.36], 0.7, 0.9); coast.oyat(b, [0.7, 0.1, 0.46], 1);
    },
  },
};

export const industry: Dam = (b, land, step) => {
  const kind = KINDS[land];
  joint(b, 'still', [0, 0, 0], () => {
    both((s) => { pier(b, kind, s, step); abutment(b, kind, s, step); });
    b.use(kind.base, { vary: 0.02, snow: 0.3 });
    block(b, [-BAY, BAY], [-0.8, -0.72], [-0.3, 0.1]);
    if (step < 3) block(b, [-BAY, BAY], [-0.74, step === 1 ? -0.5 : -0.05], [-0.28, -0.1]);
    kind.lake(b, step);
    lodge(b, kind, step);
    apron(b, kind.stone, step === 3 ? 10 : 6, { z: [0.5, 0.64], clear: (x) => step === 3 && Math.abs(x) < 0.3 });
    banks(b, land, { from: 1.1, skip: (x, z) => x < 0 && z > 0 });
    if (step === 3) {
      bridge(b, kind);
      both((s) => stand(b, kind, s));
      kind.deck(b);
      kind.trim(b);
      const lisse = mix(kind.iron, '#ffffff', 0.06);
      rails(b, { h: 0.115, z: 0.262, every: few(0.27, 0.6), from: -1.2, to: 1.2, heights: few([1, 0.5], [1]), gaps: [[1, -1.2, -0.62], [1, -0.56, -0.38], [1, 0.38, 0.56]], post: (x, z, y) => void b.use(lisse, { vary: 0.02, snow: 0.4 }).tube([[x, y, z], [x, y + 0.13, z]], 0.0085, 4), rail: (path) => void b.use(lisse, { vary: 0.02, snow: 0.5 }).tube(path, 0.007, 4) });
      return;
    }
    const put = (p: Vec3, q: Vec3, r: number): void => pole(b, p, q, r, '#9c7648', { around: 5 });
    const board = (): void => void b.use('#c9a26a', { vary: 0.08, snow: 0.8 });
    both((s) => staging(b, s > 0 ? 0.32 : -0.62, s > 0 ? 0.62 : -0.32, 0.5, -0.72, step === 1 ? [0.1] : [-0.24, 0.14], put, board));
    if (step === 1) both((s) => cordeau(b, top(step), [s > 0 ? [BAY + 0.05, 0.78] : [-0.78, -BAY - 0.05]], kind.stone));
    // La grue attend sur la rive droite ; au second temps, elle amène un bordage des portes.
    derrick(b, [0.94, 0.34, 0.36], step === 1 ? 0.6 : 0.86, step === 1 ? -0.3 : -0.52, put, () => b.use('#cfb27c', { vary: 0.03, snow: 0.2 }), () => {
      if (step === 1) b.use(kind.stone[0], { vary: 0.04, snow: 0.6 }).move(0, -0.1, 0, () => b.box(0.13, 0.09, 0.1, { bevel: 0.01 }));
      else for (let k = 0; k < 4; k++) b.use(kind.door[k % 3], { vary: 0.05, snow: 0.4 }).move((k - 1.5) * 0.064, -0.42, 0, () => b.box(0.06, 0.42, 0.03, { bevel: 0 }));
    });
    for (let k = 0; k < 9; k++) b.use(pick(b, kind.stone), { vary: 0.05, snow: 0.8 }).move(1.24 + (k % 3) * 0.085, CREST - 0.03 + Math.floor(k / 3) * 0.05, any(b, 0.02) - 0.02, () => b.box(0.08, 0.048, 0.2, { bevel: 0 }));
  });
  if (step < 3) return;
  both((s) => { door(b, kind, s); paddle(b, kind, s); });
  both((s) => jet(b, land, [s * BAY * 0.47, -0.05, 0.36], BAY * 0.92, { thick: 0.16, reach: s > 0 ? 0.22 : 0.2, back: 0.3, drops: 2, strands: 4, when: s > 0 ? 0 : 0.5 }));
  both((s) => jet(b, land, [s * VX, -0.005, NOSE + 0.04], VR * 1.8, { thick: 0.075, reach: 0.12, back: 0.02, drops: 1, strands: 3, when: s > 0 ? 0.35 : 0.65 }));
};
