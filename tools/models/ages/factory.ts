import {
  agave, AMBER, AQUA, arch, ASHLAR, bar, blocks, blooms, box, BRICK, bricks, CERAMIC, ceramic, CHROME, CLAYTILE, COPPER, coping, DARK, disc, DRESSED, drum, framed, frieze, gaslight, glazed, GOLD, HONEY, honey, IRON, KILN, LAMP, LIME, loft, MINT, MUSTARD, OAK, oblong, PATINA, petal, PLASTER, plate, plaza, prow, quoins, raise, roundDoor, sash, SEA, sheer, SHELLAC, shell, shrub, SLATE, slabs, slopes, TEAK, TERRAZZO, TILE, tiles, timber, walls, type Craft, type Flat,
} from '../epochs.ts';
import { along, basket, cloth, collar, cover, CREAM, cream, crown, ground, heap, jar, knot, motif, over, pan, pennon, pole, ROPE, sheaf, TAU, team, topknot, upright, WHITE, type Spot } from '../buildings.ts';
import { WOOD, WOOD_DARK, WOOD_PALE } from '../lib/assets/homes.ts';
import { cross, dot, lerp, sub, unit, type Vec3 } from '../lib/engine/math.ts';
import { Builder, mix, type MeshData } from '../lib/engine/mesh.ts';

/**
 * La manufacture de la prairie, du bronze (2) au stellaire (6) : une époque, une matière.
 * Ce qui en sort se lit d'abord, dehors, devant : briques, étoffes, poutrelles, objets de plastique, prismes.
 * Façade vers +z, la porte et l'emprise de l'atelier du même âge. Le collier, l'auvent et les fanions portent la couleur du joueur.
 */

// -------------------------------------------------- outils communs

const BRASS = '#d9a441';
const hot = (b: Builder, color: string): void => void b.use(color, { glow: 2, snow: 0, vary: 0 });
/** Un disque plein, face à +z. */
const puck = (b: Builder, r: number, d: number, n = 14): void => void b.pitch(Math.PI / 2, () => b.lathe([[0, -d / 2], [r, -d / 2], [r, d / 2], [0, d / 2]], n));
/** Une couronne plate, face à +z, percée d'un trou. */
const annulus = (b: Builder, r0: number, r1: number, d: number, n = 18): void => void b.pitch(Math.PI / 2, () => b.lathe([[r0, -d / 2], [r1, -d / 2], [r1, d / 2], [r0, d / 2], [r0, -d / 2]], n));
/** Une roue dentée, face à +z. */
function cog(b: Builder, r: number, teeth: number, d: number, o: { rim: () => void; spoke?: () => void; spokes?: number }): void {
  const { rim, spoke = rim, spokes = 5 } = o;
  rim();
  annulus(b, r * 0.62, r * 0.86, d, Math.max(14, teeth * 2));
  for (let k = 0; k < teeth; k++) b.roll((k * TAU) / teeth, () => b.move(0, r * 0.83, 0, () => b.box(((r * TAU) / teeth) * 0.52, r * 0.2, d * 0.96, { bevel: 0, taper: 0.7, taperZ: 1 })));
  spoke();
  for (let k = 0; k < spokes; k++) b.roll(((k + 0.5) * TAU) / spokes, () => b.move(0, r * 0.1, 0, () => b.box(r * 0.13, r * 0.56, d * 0.6, { bevel: 0 })));
  puck(b, r * 0.2, d * 1.35, 10);
}
/** Un tuyau qui tourne sans se pincer : `tube` vrille quand il passe de la verticale à l'horizontale. */
function pipe(b: Builder, path: readonly Vec3[], radius: number | readonly number[], n = 8): void {
  let side: Vec3 | undefined;
  const rows = path.map((p, k) => {
    const d = unit(sub(path[Math.min(path.length - 1, k + 1)], path[Math.max(0, k - 1)]));
    const s: Vec3 = side ?? cross(Math.abs(d[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], d);
    const f = dot(s, d);
    const x = side = unit([s[0] - d[0] * f, s[1] - d[1] * f, s[2] - d[2] * f]);
    const y = cross(d, x);
    const r = typeof radius === 'number' ? radius : radius[k];
    return Array.from({ length: n + 1 }, (_, i): Vec3 => { const [u, v] = [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]; return [p[0] + x[0] * u + y[0] * v, p[1] + x[1] * u + y[1] * v, p[2] + x[2] * u + y[2] * v]; });
  });
  for (let k = 1; k < rows.length; k++) for (let i = 0; i < n; i++) b.face([rows[k - 1][i], rows[k - 1][i + 1], rows[k][i + 1], rows[k][i]]);
}
/** Le collier en dents de scie, sur des rangs de tuiles : un rang clair, `full` rangs pleins, puis trois rangs de dents. `t`, pair, est le premier rang de dents. */
const toothed = (b: Builder, base: readonly string[], t: number, full = 1) => (row: number, k: number): void => {
  const i = ((k % 4) + 4) % 4;
  const d = t - row;
  const on = d < 0 ? -d <= full : d === 0 ? i < 3 : d === 1 ? i === 1 || i === 2 : d === 2 && i === 1;
  const pale = d === -full - 1;
  b.use(on ? WHITE : pale ? CREAM : base[Math.floor(b.random() * base.length)], { tint: on ? 1 : 0, vary: on || pale ? 0.03 : 0.07, snow: 1 });
};
/** Le même disque clair, cerclé, sur la porte des derniers âges. */
const porthole = (b: Builder, r: number, ringed: () => void, light: () => void) => (): void => {
  b.use(WHITE, { tint: 1, vary: 0, snow: 0 });
  plate(b, disc(r * 0.92, 0.14), 0.008);
  ringed();
  b.move(0, r * 0.42, 0.008, () => plate(b, disc(r * 0.4, 0, 12), 0.006));
  light();
  b.move(0, r * 0.5, 0.0155, () => b.face(disc(r * 0.32, 0, 12).map(([x, y]): Vec3 => [x, y, 0])));
};

// ------------------------------------------------- briqueterie, bronze (2)

/** De la boue du moule à la brique cuite : la couleur dit l'âge de la brique. */
const WET = '#7d5231';
const DRY = '#e3bd86';
const FIRED = ['#e2703f', '#ee8a58', '#d65f34', '#f3a071'] as const;
/** Le four, lui, a brûlé cent fois : ses briques sont brunes. */
const SOOTY = ['#bf8259', '#ad7049', '#cb9268', '#a26642'] as const;
/** Des briques cuites en pile, un rang en long, un rang en travers. */
function brickStack(b: Builder, rows: readonly Flat[], s = 1): void {
  const [w, h, l] = [0.052 * s, 0.044 * s, 0.118 * s];
  rows.forEach(([nx, nz], r) => {
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const [p, q, x, z] = r % 2 ? [l, w, (i - (nx - 1) / 2) * (l + 0.012), (k - (nz - 1) / 2) * (w + 0.0145)] : [w, l, (i - (nx - 1) / 2) * (w + 0.0145), (k - (nz - 1) / 2) * (l + 0.012)];
      b.use(FIRED[Math.floor(b.random() * 4)], { vary: 0.05, snow: 0.5 }).move(x, r * (h + 0.002), z, () => b.turn((b.random() - 0.5) * 0.07, () => b.box(p, h, q, { bevel: 0 })));
    }
  });
}

/** Bronze : le four en ruche, bâti de ses propres briques ; on monte l'emplir par un escalier qui en fait le tour. */
export const brickyard: Craft = (() => {
  const [kx, kz, tall] = [0.235, -0.165, 0.93];
  const belly = (y: number): number => 0.365 * Math.max(0, 1 - (Math.max(0, y) / 1.06) ** 2.3) ** 0.8;
  const [hx, hz, w, d] = [-0.33, -0.2, 0.44, 0.3];
  const [low, high] = [0.43, 0.86];
  const front = pan([hx - 0.26, low, hz + 0.26], [hx + 0.26, low, hz + 0.26], [hx + 0.25, high, hz], [hx - 0.25, high, hz], 0.02);
  const back = pan([hx + 0.26, low, hz - 0.25], [hx - 0.26, low, hz - 0.25], [hx - 0.25, high, hz], [hx + 0.25, high, hz], 0.02);
  return {
    seed: 5112,
    base: (b) => {
      ground(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 0.9), 7);
      b.use('#8d8477', { vary: 0.02, snow: 0.5 }).move(kx, 0, kz, () => b.lathe([[0.395, -0.3], [0.39, 0.02], [0.365, 0.03]], 22));
      b.move(hx, 0, hz, () => {
        b.use('#8d8477', { vary: 0.02, snow: 0.6 });
        loft(b, oblong(w + 0.07, d + 0.07, 0.03), [[0, -0.3], [0, 0.04], [-0.015, 0.055]]);
      });
    },
    walls: (b) => {
      // La maison du briquetier : briques crues sous un enduit qui s'écaille.
      b.move(hx, 0, hz, () => {
        b.use(LIME, { vary: 0.015, snow: 0.2 }).turn(Math.PI / 2, () => b.slab([[-d / 2, 0.05], [d / 2, 0.05], [d / 2, low + 0.06], [0, high - 0.06], [-d / 2, low + 0.06]], w));
        walls(b, w, d, (len, side) => {
          for (const [x, y, n] of side ? [[-0.1, 0.12, 3], [0.07, 0.26, 2]] : [[0.16, 0.09, 3]]) for (let r = 0; r < n; r++) for (let k = 0; k < n - (r % 2); k++) b.use(k % 2 ? DRY : '#cf9f68', { vary: 0.07, snow: 0.2 }).move(x + (k - (n - 1 - (r % 2)) / 2) * 0.066, y + r * 0.038, 0, () => plate(b, box(0.06, 0.033), 0.007));
          b.use(PATINA, { vary: 0.02, snow: 0.1 });
          plate(b, box(len - 0.02, 0.045, 0, 0.055), 0.006);
          if (side) motif(b, (u) => [(u - 0.5) * (len - 0.05), 0.008], 0.105, 0.075, Math.round(len / 0.075), 0, 1);
          for (const x of [-len / 2, len / 2]) pole(b, [x, 0.03, 0], [x, low + 0.02, 0], 0.018, WOOD_DARK, { tip: 'none', around: 5, bend: 0.1 });
        });
      });
      // Le four, brique à brique ; le collier est cuit dans l'émail.
      b.move(kx, 0, kz, () => b.turn(Math.PI, () => {
        const rows = 11;
        b.use('#7a4d36', { vary: 0.01, snow: 0.2 }).lathe(Array.from({ length: 8 }, (_, k): Flat => { const y = (k / 7) * tall; return [belly(y) - 0.004, y]; }), 18);
        blocks(b, drum(belly, 0.02, tall), rows, 0.15, (row) => {
          // Le collier : un rang chaulé sur un rang verni.
          if (row === 7) cream(b, 0); else if (row === 6) team(b, 0); else b.use(SOOTY[Math.floor(b.random() * 4)], { vary: 0.06, snow: 0.5 });
        }, { depth: 0.017, closed: true, gap: 0.05 });
      }));
    },
    roof: (b) => {
      for (const s of [front, back]) {
        cover(b, s, { rows: 4, width: 0.12, thick: 0.04 });
        for (const u of [0, 1]) b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.05, 0.5, 1.03].map((v) => { const p = over(s, u, v, 0.03); return [p[0] + (u ? 0.012 : -0.012), p[1], p[2]] as Vec3; }), 0.021, 4);
        frieze(b, s, 0.42, 0.72, 7, 0.085, 0.13);
      }
      coping(b, (f) => [hx + (f - 0.5) * 0.52, high + 0.045, hz], 7, 0.043, (k) => b.use(CLAYTILE[k % 2], { vary: 0.05 }));
      b.move(hx - 0.25, high + 0.05, hz, () => b.turn(Math.PI, () => prow(b, 0.74)));
      // Le chapeau du four : quatre pieds peints, un cône de chaume, son collier.
      b.move(kx, 0, kz, () => {
        for (let k = 0; k < 4; k++) b.turn(((k + 0.5) * TAU) / 4, () => { b.use(PATINA, { vary: 0.02, snow: 0.2 }); bar(b, [0, tall - 0.04, 0.125], [0, 1.13, 0.15], 0.024, 0.024, [1, 0, 0]); });
        const hat = crown({ rx: 0.262, low: 1.06, high: 1.36, belly: 0.05 });
        cover(b, hat, { rows: 3, width: 0.115, thick: 0.036 });
        collar(b, hat, 0.36, 0.62, 10, 0.085, 0.1);
        topknot(b, [0, 1.37, 0], 0.85);
      });
    },
    trade: (b) => {
      b.move(-0.315, 0.05, hz + d / 2 + 0.004, () => roundDoor(b, 0.115, { frame: PATINA, sill: '#b9b0a2', step: 0.09 }));
      b.move(kx, 0, kz, () => {
        // L'escalier de briques : un tour et quart, du sol au bord du four.
        const n = 27;
        for (let k = 0; k < n; k++) {
          const y = 0.035 + (k / (n - 1)) * (tall - 0.09);
          b.turn(0.62 + (k / (n - 1)) * 6.6, () => b.move(0, y, belly(y + 0.02) + 0.03, () => {
            b.use(FIRED[(k * 3) % 4], { vary: 0.04, snow: 0.8 }).box(0.125, 0.042, 0.105, { bevel: 0 });
          }));
        }
        // Le gueulard, noir de fumée.
        b.use(SOOTY[1], { vary: 0.03, snow: 0.6 }).lathe([[belly(tall) - 0.004, tall - 0.02], [belly(tall) + 0.022, tall - 0.012], [belly(tall) + 0.022, tall + 0.03], [belly(tall) - 0.03, tall + 0.036], [belly(tall) - 0.036, tall - 0.02]], 16);
        b.use('#2b1712', { snow: 0, vary: 0 }).move(0, tall - 0.005, 0, () => b.lathe([[belly(tall) - 0.02, 0], [0, 0.003]], 12));
        // La porte du four, murée le temps de cuire : la braise passe entre les briques.
        b.move(0, 0.02, belly(0.1) - 0.035, () => {
          const [aw, ah] = [0.2, 0.29];
          b.use('#6b4330', { vary: 0, snow: 0.2 });
          plate(b, arch(aw + 0.09, ah + 0.045, 8), 0.05);
          hot(b, '#ff7a1f');
          b.face(arch(aw, ah, 8).map(([x, y]): Vec3 => [x, y, 0.053]));
          for (let r = 0; r < 6; r++) for (let k = 0; k < 4; k++) {
            const [y, x] = [0.004 + r * 0.048, (k - 1.5 + (r % 2 ? 0.5 : 0)) * 0.066];
            const wide = r < 4 ? aw / 2 : r === 4 ? 0.075 : 0.04;
            const [x0, x1] = [Math.max(-wide, x - 0.029), Math.min(wide, x + 0.029)];
            if (x1 - x0 < 0.018 || (r === 4 && k === 1)) continue;
            b.use(SOOTY[(r + k) % 4], { vary: 0.08, snow: 0 }).move(0, y, 0.053, () => plate(b, [[x0, 0], [x1, 0], [x1, 0.039], [x0, 0.039]], 0.014));
          }
          for (let k = 0; k < 9; k++) { const a = ((k + 0.5) / 9) * Math.PI; b.use(k % 2 ? FIRED[1] : FIRED[3], { vary: 0.05, snow: 0.3 }).move(Math.cos(a) * (aw / 2 + 0.024), ah - aw / 2 + Math.sin(a) * (aw / 2 + 0.024), 0.03, () => b.roll(a - Math.PI / 2, () => b.box(0.041, 0.056, 0.085, { bevel: 0, middle: true }))); }
          for (const s of [-1, 1]) for (let r = 0; r < 4; r++) b.use(FIRED[(r + 1 + s) & 3], { vary: 0.05, snow: 0.3 }).move(s * (aw / 2 + 0.024), r * 0.048, 0.03, () => b.box(0.056, 0.045, 0.085, { bevel: 0 }));
        });
      });
      // Les briques cuites, encore tièdes, prêtes à partir.
      b.move(0.468, 0.02, 0.315, () => b.turn(-0.3, () => {
        b.use(WOOD_DARK, { vary: 0.05, snow: 0.3 });
        for (const z of [-0.07, 0.07]) b.move(0, -0.01, z, () => b.box(0.3, 0.022, 0.03, { bevel: 0 }));
        b.move(0, 0.012, 0, () => brickStack(b, [[4, 2], [2, 4], [4, 2], [2, 4], [4, 2], [2, 3], [2, 1]]));
      }));
      // Les crues sèchent au soleil, sur la paille : du brun de la boue au blond.
      for (let r = 0; r < 4; r++) {
        const z = 0.315 + r * 0.083;
        const x0 = -0.17 + r * 0.012;
        b.use('#e9cb78', { vary: 0.04, snow: 0.8 }).move(x0 + 0.195, 0.026, z, () => b.box(0.44, 0.012, 0.062, { bevel: 0 }));
        for (let k = 0; k < 7; k++) b.use(mix(WET, DRY, Math.min(1, (k + (3 - r) * 0.8) / 7)), { vary: 0.05, snow: 0.5 }).move(x0 + k * 0.065, 0.037, z, () => b.turn(0.3, () => b.box(0.04, 0.05, 0.086, { bevel: 0 })));
      }
      // La fosse d'argile, la bêche, le moule encore plein.
      b.move(-0.5, 0, 0.255, () => {
        b.use('#a87446', { vary: 0.03, snow: 0.6 }).lathe([[0.175, 0.0], [0.158, 0.05], [0.13, 0.052], [0.112, 0.03]], 13, { rough: 0.05 });
        b.use(WET, { vary: 0.02, snow: 0.2 }).lathe([[0.122, 0.034], [0, 0.036]], 13);
        b.use('#96683f', { vary: 0.05, snow: 0.3 });
        for (const [x, z, r] of [[-0.03, -0.03, 0.05], [0.03, 0.01, 0.036], [-0.06, 0.035, 0.03]]) b.move(x, 0.036, z, () => b.ball(r, r * 0.6, r, { detail: 1, rough: 0.1 }));
        b.use('#a8cbd0', { glow: 1, vary: 0, snow: 0 }).move(0.045, 0.038, 0.055, () => b.size(1, 1, 0.6, () => b.lathe([[0.04, 0], [0, 0.001]], 9)));
        pole(b, [-0.02, 0.05, -0.04], [-0.1, 0.36, -0.13], 0.011, WOOD_PALE, { around: 5 });
      });
      b.move(-0.36, 0.022, 0.475, () => b.turn(0.5, () => {
        b.use(WOOD, { vary: 0.05, snow: 0.4 });
        for (const z of [-0.055, 0.055]) b.move(0, 0, z, () => b.box(0.25, 0.045, 0.014, { bevel: 0 }));
        for (let k = 0; k < 4; k++) b.move(-0.105 + k * 0.07, 0, 0, () => b.box(0.014, 0.045, 0.1, { bevel: 0 }));
        for (let k = 0; k < 3; k++) b.use(k < 2 ? WET : '#5f4a30', { vary: 0.04, snow: 0.2 }).move(-0.07 + k * 0.07, 0, 0, () => b.box(0.056, k < 2 ? 0.036 : 0.004, 0.096, { bevel: 0 }));
      }));
    },
    decor: (b) => {
      // La paille que l'on hache dans l'argile.
      sheaf(b, -0.62, 0.02, 0.05, 0.95, 0.4);
      sheaf(b, -0.55, 0.02, 0.015, 0.8, 1.4);
      slabs(b, [[-0.31, 0.13, 0.055], [-0.3, 0.25, 0.06], [-0.27, 0.37, 0.055]], ['#b9b0a2', '#a39a8c']);
      jar(b, 0.63, 0.1, 0.8);
    },
  };
})();

// -------------------------------------------------- tisserands, médiéval (3)

/** La garance, le safran, le pastel : les teintures de la prairie, jamais la couleur du joueur. */
const MADDER = '#b03a5b';
const SAFFRON = '#f2b433';
const WOAD = '#4a7fc4';
const LINEN = '#fbeccb';
/** Un point du chemin `path`, de 0 à 1 ; chaque tronçon compte autant. */
const stroll = (path: readonly Vec3[], v: number): Vec3 => { const f = Math.max(0, Math.min(path.length - 1.0001, v * (path.length - 1))); const k = Math.floor(f); return along(path[k], path[k + 1], f - k); };
/** Une étoffe longue et souple, large de `w` selon x, qui suit `path` du bas vers le haut. */
const length = (path: readonly Vec3[], w: number, dip = 0.012): Spot => (u, v) => { const p = stroll(path, v); return [p[0] + (u - 0.5) * w, p[1] - Math.sin(u * Math.PI) * dip, p[2]]; };
/** Le dessin de la tapisserie, rang par rang, du premier fil au dernier. */
const PATTERN = ['RRRRRRRR', 'YRYRRYRY', 'YYYYYYYY', 'BBBCCBBB', 'BBCRRCBB', 'BCRYYRCB', 'BBCRRCBB', 'BBBCCBBB', 'YYYYYYYY', 'RYRYYRYR', 'RRRRRRRR', 'CBBCCBBC', 'BCCBBCCB', 'YYYYYYYY'] as const;
const YARN: Record<string, string> = { R: MADDER, Y: SAFFRON, B: WOAD, C: LINEN };

/** Le grand métier, face à +z : l'ensouple derrière, les lisses pendues au portique, l'étoffe qui passe la poitrinière et coule au sol. */
function greatLoom(b: Builder): void {
  const w = 0.35;
  const beam = '#b98552';
  b.use(beam, { vary: 0.05, snow: 0.4 });
  for (const s of [-1, 1]) {
    for (const [z, h] of [[-0.17, 0.42], [0.16, 0.33]]) b.move(s * w * 0.5, -0.2, z, () => b.box(0.034, h + 0.2, 0.036, { bevel: 0.005 }));
    b.move(s * w * 0.5, -0.2, 0, () => b.box(0.036, 0.94, 0.042, { bevel: 0.005 }));
    for (const y of [0.11, 0.29]) b.move(s * w * 0.5, y, -0.005, () => b.box(0.024, 0.034, 0.33, { bevel: 0 }));
    bar(b, [s * w * 0.5, 0.42, -0.16], [s * w * 0.5, 0.7, -0.01], 0.02, 0.024, [1, 0, 0]);
  }
  // Le portique, ses deux poulies peintes.
  b.use(OAK, { vary: 0.03, snow: 0.6 }).move(0, 0.72, 0, () => b.box(w + 0.13, 0.046, 0.06, { bevel: 0.008 }));
  for (const s of [-1, 1]) {
    b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).move(s * (w * 0.5 + 0.068), 0.743, 0, () => b.box(0.018, 0.058, 0.072, { bevel: 0.004, middle: true }));
    b.use('#d9a441', { glow: 1, vary: 0, snow: 0.2 }).move(s * 0.09, 0.685, 0, () => b.turn(Math.PI / 2, () => puck(b, 0.026, 0.018, 10)));
  }
  const roll = (y: number, z: number, r: number, color: string): void => {
    b.use(OAK, { vary: 0.03, snow: 0.3 });
    upright(b, [-w * 0.5 - 0.045, y, z], [w, y, z], () => b.lathe([[0, 0], [0.018, 0], [0.018, w + 0.09], [0, w + 0.09]], 7));
    b.use(color, { vary: 0.01, snow: 0.3 });
    upright(b, [-w * 0.5 + 0.03, y, z], [w, y, z], () => b.lathe([[0, 0], [r, 0], [r, w - 0.06], [0, w - 0.06]], 10));
  };
  roll(0.39, -0.17, 0.052, LINEN);
  // La chaîne : des fils clairs, de l'ensouple aux lisses, des lisses au peigne.
  for (let k = 0; k < 15; k++) {
    const x = (k / 14 - 0.5) * (w - 0.075);
    const lift = k % 2 ? 0.014 : -0.014;
    b.use(k % 5 === 2 ? SAFFRON : LINEN, { vary: 0.02, snow: 0.1 });
    for (const [p, q] of [[[x, 0.435, -0.16], [x, 0.36 + lift, 0]], [[x, 0.36 + lift, 0], [x, 0.336, 0.085]]] as Array<[Vec3, Vec3]>) b.face([[x - 0.005, q[1], q[2]], [x + 0.005, q[1], q[2]], [x + 0.005, p[1], p[2]], [x - 0.005, p[1], p[2]]]);
  }
  for (const [k, z] of [-0.022, 0.022].entries()) {
    const y = k ? 0.012 : -0.012;
    b.use(OAK, { vary: 0.03, snow: 0.2 });
    for (const h of [0.245, 0.475]) b.move(0, h + y, z, () => b.box(w - 0.045, 0.018, 0.016, { bevel: 0 }));
    b.use(LINEN, { vary: 0.03, snow: 0 });
    for (let i = 0; i < 12; i++) b.move((i / 11 - 0.5) * (w - 0.08), 0.255 + y, z, () => b.box(0.006, 0.225, 0.004, { bevel: 0 }));
    b.use(ROPE, { vary: 0, snow: 0 });
    for (const s of [-1, 1]) b.tube([[s * 0.1, 0.49 + y, z], [s * 0.09, 0.69, z * 0.6]], 0.004, 3);
  }
  // Le peigne qui bat la trame.
  b.use('#8f6440', { vary: 0.03, snow: 0.2 });
  for (const s of [-1, 1]) bar(b, [s * (w * 0.5 - 0.03), 0.3, 0.085], [s * (w * 0.5 - 0.03), 0.715, 0.02], 0.014, 0.014);
  for (const y of [0.3, 0.375]) b.move(0, y, 0.085 - (y - 0.3) * 0.16, () => b.box(w - 0.04, 0.022, 0.022, { bevel: 0 }));
  // La tapisserie, du peigne au sol.
  const fall: Vec3[] = [[0, 0.022, 0.328], [0, 0.03, 0.288], [0, 0.028, 0.25], [0, 0.045, 0.222], [0, 0.1, 0.208], [0, 0.16, 0.2], [0, 0.22, 0.197], [0, 0.275, 0.196], [0, 0.322, 0.19], [0, 0.345, 0.172], [0, 0.342, 0.15], [0, 0.34, 0.128], [0, 0.338, 0.107], [0, 0.336, 0.09], [0, 0.336, 0.08]];
  cloth(b, length(fall, w - 0.055, 0), 8, 14, (i, j) => b.use(YARN[PATTERN[j][i]], { vary: 0.025, snow: 0.3 }), 0.006);
  b.use(beam, { vary: 0.04, snow: 0.4 });
  bar(b, [-w * 0.5 - 0.02, 0.318, 0.166], [w * 0.5 + 0.02, 0.318, 0.166], 0.03, 0.03);
  // La navette, son fil bleu.
  b.move(0.03, 0.352, 0.128, () => b.turn(0.25, () => { b.use('#8a5733', { vary: 0, snow: 0.1 }).slab([[-0.062, 0.004], [-0.035, -0.005], [0.035, -0.005], [0.062, 0.004], [0.035, 0.014], [-0.035, 0.014]], 0.026); b.use(WOAD, { vary: 0, snow: 0 }).move(0, 0.014, 0, () => b.box(0.046, 0.007, 0.014, { bevel: 0 })); }));
  // Les pédales.
  for (const x of [-0.045, 0.045]) { b.use('#8f6440', { vary: 0.05, snow: 0.2 }); bar(b, [x, 0.035, 0.13], [x, 0.075, -0.13], 0.034, 0.012); }
}
/** Une cuve de teinture cerclée ; son bain dit la couleur. */
function vat(b: Builder, x: number, z: number, r: number, color: string): void {
  b.move(x, 0, z, () => {
    b.use('#8f6440', { vary: 0.03, snow: 0.3 }).lathe([[r * 0.88, -0.06], [r, 0.115], [r * 0.86, 0.115], [r * 0.84, 0.08]], 12, { smooth: false });
    b.use('#4a4542', { vary: 0, snow: 0.2 });
    for (const y of [0.02, 0.085]) b.move(0, y, 0, () => b.lathe([[r * (0.925 + y * 0.6), 0], [r * (0.925 + y * 0.6) + 0.007, 0.002], [r * (0.93 + y * 0.6) + 0.007, 0.013], [r * (0.93 + y * 0.6), 0.015]], 12));
    b.use(color, { vary: 0, snow: 0, glow: 1 }).move(0, 0.096, 0, () => b.lathe([[r * 0.86, 0], [0, 0.002]], 12));
  });
}

/** Médiéval : la maison des tisserands ; trois lés sortent de la cuve et montent sécher jusqu'à la haute perche. */
export const weavers: Craft = (() => {
  const [cx, cz, w, d] = [0.13, -0.245, 0.45, 0.42];
  const [low, eave, peak] = [0.37, 0.7, 1.24];
  const face = cz + d / 2;
  const dyes = [WOAD, SAFFRON, MADDER] as const;
  const lanes = [-0.55, -0.405, -0.26];
  const [top, far] = [1.3, -0.33];
  return {
    seed: 5113,
    base: (b) => {
      ground(b, (a) => 0.7 + 0.02 * Math.sin(a * 3 + 0.4), 6, '#b59a70');
      slabs(b, [[0.0, 0.17, 0.062], [0.02, 0.3, 0.06], [-0.02, 0.43, 0.062], [0.0, 0.56, 0.05]], ASHLAR);
    },
    walls: (b) => b.move(cx, 0, cz, () => {
      b.use('#a2967f', { vary: 0.02, snow: 0.3 });
      loft(b, oblong(w, d, 0.02), [[0.025, -0.3], [0.025, 0.05], [0, 0.07], [0, low]], false);
      walls(b, w, d, (len, side) => {
        blocks(b, sheer(len - 0.02, 0.07, low), 3, 0.125, (_, k) => b.use(ASHLAR[(k + side) % 3], { vary: 0.07, snow: 0.3 }), { depth: 0.011, share: 0.72 });
        if (side) b.move(0, 0.14, 0.008, () => sash(b, 0.1, 0.14, { frame: '#d9cdb5', round: true, lit: side !== 1 }));
      });
      const [w2, d2] = [w + 0.07, d + 0.06];
      b.use(PLASTER, { vary: 0.015, snow: 0.2 });
      loft(b, oblong(w2, d2, 0.015), [[-0.04, low - 0.012], [0, low], [0, eave + 0.02]], false);
      walls(b, w2, d2, (len, side) => {
        b.use(OAK, { vary: 0.07, snow: 0.2 });
        for (let k = 0; k < 5; k++) b.move(((k + 0.5) / 5 - 0.5) * len, low - 0.055, -0.04, () => plate(b, box(0.03, 0.05), 0.05));
        framed(b, len, low, eave, 4, { brace: side % 2 ? 'cross' : 'ends' });
        if (side % 2) return;
        // Une rangée de fenêtres : il faut du jour pour tisser.
        for (const x of [-0.128, 0, 0.128]) b.move(x, low + 0.09, 0.004, () => sash(b, 0.085, 0.16, { frame: OAK, lit: x > 0 === !side, bars: [1, 2] }));
        b.use(PLASTER, { vary: 0.015, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, [[-len / 2, eave], [len / 2, eave], [0, peak - 0.05]], 0.03));
        b.use(OAK, { vary: 0.07, snow: 0.2 });
        for (const s of [-1, 1]) { timber(b, s * 0.095, eave, s * 0.095, eave + 0.25, 0.026, 0.016); timber(b, s * len * 0.42, eave + 0.01, s * 0.11, eave + 0.19, 0.022, 0.012); }
        timber(b, -0.13, eave + 0.235, 0.13, eave + 0.235, 0.028, 0.018);
        timber(b, 0, eave + 0.25, 0, peak - 0.07, 0.026, 0.014);
        if (side) return void b.move(0, eave + 0.05, 0.004, () => sash(b, 0.09, 0.12, { frame: OAK, round: true, lit: true, bars: [1, 0] }));
        // Le grenier aux étoffes : les rouleaux montrent leur bout.
        b.use(DARK, { snow: 0, vary: 0 }).face(box(0.164, 0.2, 0, eave + 0.024).map(([x, y]): Vec3 => [x, y, 0.004]));
        for (const [k, [x, y]] of ([[-0.05, 0.05], [0.002, 0.05], [0.053, 0.05], [-0.024, 0.095], [0.028, 0.095], [0.002, 0.139]] as const).entries()) b.move(x, eave + y, 0.014, () => {
          b.use([MADDER, SAFFRON, WOAD, WOAD, MADDER, '#8fae4c'][k], { vary: 0.02, snow: 0 });
          puck(b, 0.0245, 0.03 + (k % 3) * 0.01, 9);
          b.use(LINEN, { vary: 0, snow: 0 });
          puck(b, 0.009, 0.033 + (k % 3) * 0.01, 6);
        });
      });
    }),
    roof: (b) => {
      b.move(cx, 0, cz, () => b.turn(Math.PI / 2, () => {
        const roof = slopes(d + 0.24, w + 0.23, eave - 0.05, peak, 0.035, 0.03);
        for (const s of roof) {
          tiles(b, s, { rows: 8, wide: 0.07, tip: 0.24, paint: glazed(b, TILE, 4) });
          for (const u of [0, 1]) b.use(OAK, { vary: 0.03, snow: 0.6 }).tube([0, 0.35, 0.7, 1].map((v) => { const p = s(u, v); return [p[0] * 1.012, p[1] + 0.002, p[2]] as Vec3; }), 0.019, 4);
        }
        coping(b, (f) => { const p = roof[0](f, 1); return [p[0], p[1] + 0.012, p[2]]; }, 9, 0.032, () => b.use(TILE[2], { vary: 0.07 }));
      }));
      // La potence du grenier et la bannière, seule étoffe à la couleur du joueur.
      b.use(OAK, { vary: 0.03, snow: 0.4 });
      bar(b, [cx, 1.02, face], [cx, 1.02, face + 0.17], 0.028, 0.032);
      bar(b, [cx, 0.965, face + 0.03], [cx, 1.01, face + 0.12], 0.018, 0.02);
    },
    trade: (b) => {
      b.move(0.02, 0.05, face + 0.012, () => roundDoor(b, 0.112, { frame: OAK, sill: '#b6a98f', metal: '#4a4542', step: 0.12 }));
      b.move(0.465, 0.012, 0.165, () => b.turn(-0.2, () => greatLoom(b)));
      // Les perches : deux mâts, la haute traverse, la basse devant les cuves.
      const [x0, x1] = [lanes[0] - 0.09, lanes[2] + 0.085];
      for (const x of [x0, x1]) {
        pole(b, [x, -0.3, far - 0.02], [x, top + 0.07, far], 0.024, OAK, { around: 7, tip: 'point', bend: 0.2 });
        pole(b, [x, -0.2, 0.3], [x, 0.36, 0.27], 0.018, OAK, { around: 6, bend: 0.2 });
        pole(b, [x, 0.02, -0.02], [x, 0.78, far + 0.005], 0.014, OAK, { around: 5, tip: 'none', bend: 0.2 });
      }
      pole(b, [x0 - 0.045, top, far], [x1 + 0.03, top, far], 0.018, WOOD, { around: 6, both: true, bend: 0.1 });
      pole(b, [x0 - 0.045, 0.325, 0.272], [x1 + 0.045, 0.325, 0.272], 0.016, WOOD, { around: 6, both: true, bend: 0.1 });
      for (const x of [x0, x1]) for (const [y, z] of [[top, far], [0.325, 0.272]]) knot(b, x, y, z, 0.03);
      lanes.forEach((x, k) => {
        const z = [0.365, 0.415, 0.45][k];
        vat(b, x + (k - 1) * 0.004, z + 0.01, 0.078, dyes[k]);
        // Du bain à la traverse basse, puis la longue pente, puis le revers derrière.
        const path: Vec3[] = [[x, 0.09, z + 0.005], [x, 0.2, z - 0.045], [x, 0.345, 0.272]];
        for (let i = 1; i <= 8; i++) { const f = i / 8; path.push([x, lerp(0.345, top + 0.021, f) - Math.sin(f * Math.PI) * (0.1 + (k % 2) * 0.025), lerp(0.272, far, f)]); }
        path.push([x, top - 0.03, far - 0.03], [x, top - 0.2, far - 0.034], [x, top - 0.38 - k * 0.07, far - 0.03]);
        const n = path.length - 1;
        const dye = (j: number): void => void ( b.use(j < 2 ? mix(dyes[k], '#241a2c', 0.3) : j === n - 1 || j === n - 4 ? LINEN : dyes[k], { vary: 0.022, snow: 0.2, sway: 0.004 }));
        shell(b, length(path, 0.126, 0.014), 2, n, 0.008, (_, j) => dye(j), (_, j) => dye(j), () => dye(4));
      });
      // Le palan descend une pièce d'étoffe, la seule à la couleur du joueur.
      b.use(ROPE, { vary: 0, snow: 0.1 }).tube([[cx, 1.01, face + 0.145], [cx, 0.72, face + 0.145]], 0.005, 3);
      for (const s of [-1, 1]) b.tube([[cx, 0.735, face + 0.145], [cx + s * 0.05, 0.665, face + 0.145]], 0.004, 3);
      team(b, 0);
      upright(b, [cx - 0.082, 0.64, face + 0.145], [cx + 1, 0.64, face + 0.145], () => { b.lathe([[0, 0], [0.034, 0], [0.034, 0.164], [0, 0.164]], 10); cream(b, 0); for (const y of [0.032, 0.122]) b.move(0, y, 0, () => b.lathe([[0.034, 0], [0.0365, 0.001], [0.0365, 0.013], [0.034, 0.014]], 10)); });
      pennon(b, [x0, top + 0.04, far], 0.24, 0.012, 0.22);
    },
    decor: (b) => {
      // Un carré de lin en fleur, bleu comme le ciel.
      for (let k = 0; k < 16; k++) {
        const [x, z] = [0.53 + ((k * 0.618) % 1) * 0.12, -0.36 + (k / 16) * 0.26];
        for (let q = 0; q < 3; q++) b.use(q % 2 ? '#8fb85a' : '#a9c86a', { vary: 0.08, sway: 0.04, snow: 0.7 }).blade([x, 0.0, z], [Math.cos(q * 2.1 + k) * 0.22, 1, Math.sin(q * 2.1 + k) * 0.22], 0.14, 0.018, [Math.cos(q * 2.1 + k) * 0.6, 1, Math.sin(q * 2.1 + k) * 0.6], 1, 0.04);
        b.use(k % 4 ? '#6f9fe8' : '#a9c6f5', { vary: 0.05, sway: 0.04, snow: 0.6 }).move(x, 0.145 + (k % 3) * 0.012, z, () => b.ball(0.019, 0.013, 0.019, { detail: 0 }));
      }
      // Les pelotes, dans leur panier.
      basket(b, 0.13, 0.46, 0.85, LINEN, 0.012, 3);
      for (const [k, [x, y, z]] of ([[-0.035, 0.09, 0.02], [0.035, 0.09, 0.015], [0, 0.09, -0.04], [0.002, 0.125, 0.002]] as const).entries()) b.use([MADDER, WOAD, SAFFRON, '#8fae4c'][k], { vary: 0.02, snow: 0.3 }).move(0.13 + x, y, 0.46 + z, () => b.ball(0.036, 0.034, 0.036, { detail: 1 }));
    },
  };
})();

// -------------------------------------------------- aciérie, industriel (4)

const RAW = '#a9bcc7';
const SHEET = '#5a6972';
/** Du blanc de la coulée au rouge qui s'éteint. */
const HEAT = ['#fff4cf', '#ffd46a', '#ff9a2e', '#f0601c'] as const;
/** Une poutrelle en I, couchée le long de z, centrée ; `ends` peint ses deux bouts. */
function girder(b: Builder, long: number, s: number, paint: () => void, ends?: () => void): void {
  const cut = (l: number, z: number, g: number): void => {
    for (const y of [0, 0.066]) b.move(0, y * s - (g - 1) * 0.008 * s, z, () => b.box(0.07 * s * g, 0.017 * s * g, l, { bevel: 0 }));
    b.move(0, 0.015 * s, z, () => b.box(0.02 * s * g, 0.054 * s, l, { bevel: 0 }));
  };
  paint();
  cut(long, 0, 1);
  if (ends) for (const q of [-1, 1]) { ends(); cut(0.03, q * (long / 2 - 0.012), 1.09); }
}
/** Un chariot plat et sa lingotière ; `open` : l'acier est démoulé et rougeoie. */
function ingotCar(b: Builder, heat: string, open = false): void {
  b.use(IRON, { vary: 0, snow: 0.2 }).move(0, 0.05, 0, () => b.box(0.14, 0.022, 0.13, { bevel: 0 }));
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.move(x * 0.05, 0.042, z * 0.04, () => b.turn(Math.PI / 2, () => puck(b, 0.024, 0.014, 8)));
  b.move(0, 0.07, 0, () => {
    if (open) { hot(b, heat); b.box(0.074, 0.15, 0.074, { bevel: 0.008, taper: 0.86 }); return; }
    b.use('#7a7672', { vary: 0.03, snow: 0.2 }).box(0.108, 0.155, 0.108, { bevel: 0.008, taper: 0.9 });
    b.use('#5d5a57', { vary: 0.02, snow: 0.2 });
    for (const y of [0.03, 0.105]) b.move(0, y, 0, () => b.box(0.114 - y * 0.06, 0.016, 0.114 - y * 0.06, { bevel: 0 }));
    hot(b, heat);
    b.move(0, 0.153, 0, () => b.box(0.066, 0.006, 0.066, { bevel: 0 }));
  });
}

/** Industriel : la poire bascule et verse l'acier blanc ; le laminoir pousse dehors une poutrelle encore rouge. */
export const steelworks: Craft = (() => {
  const [cx, cz, w, d] = [-0.225, -0.19, 0.64, 0.46];
  const [eave, rise] = [0.47, 0.27];
  const face = cz + d / 2;
  const pear: Vec3 = [0.272, 0.72, 0.1];
  const tilt = -1.82;
  const yaw = -0.3;
  const bend = (s: number): Spot => (u, v) => { const a = (v * Math.PI) / 2; return [cx + s * (u - 0.5) * (w + 0.07), eave - 0.012 + rise * Math.sin(a), cz + s * (d / 2 + 0.045) * Math.cos(a)]; };
  const track: Vec3[] = [[0.6, 0.03, -0.16], [0.635, 0.03, 0.0], [0.645, 0.03, 0.14], [0.61, 0.03, 0.27], [0.53, 0.03, 0.39], [0.415, 0.03, 0.49], [0.29, 0.03, 0.56]];
  const vent: Vec3 = [0.225, 0, -0.33];
  return {
    seed: 5114,
    base: (b) => {
      ground(b, (a) => 0.705 + 0.015 * Math.sin(a * 4 + 1), 4, '#b9a68c');
      b.use(DRESSED, { vary: 0.02, snow: 0.5 }).move(cx, 0, cz, () => loft(b, oblong(w, d, 0.015), [[0.026, -0.3], [0.026, 0.055], [0.008, 0.075]], false));
      // La voie des lingotières.
      b.use('#7d5a3c', { vary: 0.06, snow: 0.4 });
      for (let k = 0; k < 11; k++) { const [p, q] = [stroll(track, k / 10.5), stroll(track, Math.min(1, k / 10.5 + 0.03))]; b.move(p[0], 0.018, p[2], () => b.turn(Math.atan2(q[0] - p[0], q[2] - p[2]), () => b.box(0.15, 0.016, 0.03, { bevel: 0 }))); }
      b.use(RAW, { vary: 0.02, snow: 0.2, glow: 1 });
      for (const s of [-1, 1]) for (let k = 1; k < track.length; k++) {
        const side = (i: number): Vec3 => { const [p, q] = [track[Math.max(0, i - 1)], track[Math.min(track.length - 1, i + 1)]]; const l = Math.hypot(q[0] - p[0], q[2] - p[2]); return [track[i][0] + (s * 0.042 * (q[2] - p[2])) / l, 0.041, track[i][2] - (s * 0.042 * (q[0] - p[0])) / l]; };
        bar(b, side(k - 1), side(k), 0.011, 0.016);
      }
    },
    walls: (b) => {
      b.move(cx, 0, cz, () => {
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(w, d, 0.015), [[0, 0.065], [0, eave]], false);
        quoins(b, w, d, 0.075, eave - 0.03, 0.066, 0.045);
        walls(b, w, d, (len, side) => {
          bricks(b, len - 0.13, 0.085, eave - 0.12, KILN, 0.24, 0.064, 0.031);
          b.use(DRESSED, { vary: 0.02, snow: 0.6 });
          plate(b, box(len + 0.02, 0.026, 0, eave - 0.026), 0.016);
          if (side === 2) for (const x of [-0.19, 0, 0.19]) b.move(x, 0.14, 0.004, () => sash(b, 0.12, 0.23, { frame: DRESSED, round: true, lit: x === 0, bars: [1, 2], edge: 0.02 }));
          if (side === 3) for (const x of [-0.1, 0.1]) b.move(x, 0.14, 0.004, () => sash(b, 0.1, 0.23, { frame: DRESSED, round: true, lit: x > 0, bars: [1, 2], edge: 0.02 }));
          if (side % 2) {
            // Le pignon en arc, son œil où luit la halle.
            const bow = Array.from({ length: 13 }, (_, k): Flat => { const a = (k / 12) * Math.PI; return [Math.cos(a) * (len / 2 + 0.012), eave - 0.005 + Math.sin(a) * (rise - 0.012)]; });
            b.use(BRICK, { vary: 0.012, snow: 0.2 }).move(0, 0, -0.03, () => plate(b, bow, 0.032));
            b.move(0, eave + 0.06, 0.004, () => { b.use(DRESSED, { vary: 0, snow: 0.3 }); plate(b, disc(0.078, 0, 14), 0.012); b.use(LAMP, { glow: 2, snow: 0, vary: 0 }).move(0, 0.02, 0.0135, () => b.face(disc(0.058, 0, 14).map(([p, q]): Vec3 => [p, q, 0]))); b.use(IRON, { snow: 0 }); for (const a of [0, 1.05, -1.05]) b.move(0, 0.078, 0.016, () => b.roll(a, () => b.box(0.008, 0.116, 0.003, { bevel: 0, middle: true }))); });
          }
        });
      });
      // La cheminée de brique, ses bandes peintes.
      b.move(...vent, () => {
        const s = 0.135;
        b.use(DRESSED, { vary: 0.02, snow: 0.5 });
        loft(b, oblong(s, s, 0.01), [[0.035, -0.3], [0.035, 0.1], [0.008, 0.125]], false);
        b.use(BRICK, { vary: 0.012, snow: 0.2 });
        loft(b, oblong(s, s, 0.01), [[0, 0.11], [0, 1.12]], false);
        walls(b, s, s, (len) => bricks(b, len - 0.004, 0.14, 0.78, KILN, 0.45, 0.045, 0.034));
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 });
        loft(b, oblong(s, s, 0.01), [[-0.002, 0.93], [0.009, 0.932], [0.009, 1.05], [-0.002, 1.052]], false);
        b.use(CREAM, { vary: 0, snow: 0.3 });
        loft(b, oblong(s, s, 0.01), [[-0.002, 1.05], [0.011, 1.052], [0.011, 1.078], [-0.002, 1.08]], false);
        b.use(DRESSED, { vary: 0.02, snow: 0.6 });
        loft(b, oblong(s, s, 0.01), [[-0.008, 1.1], [0.018, 1.125], [0.018, 1.165], [-0.02, 1.17], [-0.026, 1.1]], false);
        b.use('#2b2422', { snow: 0, vary: 0 }).move(0, 1.13, 0, () => b.box(0.1, 0.006, 0.1, { bevel: 0 }));
        for (const x of [-1, 1]) b.use('#b8694a', { vary: 0.05, snow: 0.4 }).move(x * 0.026, 1.13, 0, () => b.lathe([[0.024, 0], [0.02, 0.1], [0.026, 0.106], [0.015, 0.106], [0.013, 0.05]], 8));
      });
    },
    roof: (b) => {
      for (const s of [1, -1]) {
        const skin = bend(s);
        tiles(b, skin, { rows: 6, wide: 0.08, thick: 0.013, under: '#35424f', paint: toothed(b, SLATE, 2) });
        b.use(DRESSED, { vary: 0.02, snow: 0.7 });
        for (const u of [0, 1]) b.tube(Array.from({ length: 6 }, (_, k) => over(skin, u, k / 5, 0.006)), 0.018, 5);
      }
      // Le lanterneau : la halle rougeoie par le haut.
      b.move(cx, eave + rise - 0.02, cz, () => {
        const [l, t, h] = [w - 0.12, 0.15, 0.1];
        b.use(IRON, { vary: 0.02, snow: 0.3 }).box(l, h, t, { bevel: 0 });
        walls(b, l, t, (len, side) => { const n = side % 2 ? 2 : 7; for (let k = 0; k < n; k++) b.use((k + side) % 3 ? LAMP : '#ffb860', { glow: 2, vary: 0.03, snow: 0 }).face(box(len / n - 0.014, h - 0.03, ((k + 0.5) / n - 0.5) * len, 0.016).map(([x, y]): Vec3 => [x, y, 0.003])); });
        for (const s of slopes(l + 0.06, t + 0.08, h - 0.008, h + 0.06)) { b.use(COPPER, { vary: 0.02, snow: 0.8 }); shell(b, s, 1, 1, 0.012, () => undefined, () => undefined); }
        b.use(BRASS, { glow: 1, vary: 0, snow: 0.4 }).tube([[-l / 2 - 0.035, h + 0.062, 0], [l / 2 + 0.035, h + 0.062, 0]], 0.01, 5);
      });
    },
    trade: (b) => {
      b.move(-0.055, 0.06, face + 0.006, () => roundDoor(b, 0.112, { frame: DRESSED, sill: DRESSED, metal: BRASS, step: 0.1 }));
      // Le convertisseur, couché pour verser ; il regarde un peu la rue, que l'on voie dans sa gueule.
      b.move(...pear, () => b.turn(yaw, () => {
        b.roll(tilt, () => {
          b.use(IRON, { vary: 0.02, snow: 0.2 }).lathe([[0, -0.33], [0.075, -0.33], [0.088, -0.318], [0.088, -0.26]], 12);
          b.use(SHEET, { vary: 0.01, snow: 0.4 }).lathe([[0.06, -0.29], [0.135, -0.277], [0.196, -0.225], [0.228, -0.135], [0.23, -0.04], [0.206, 0.055], [0.163, 0.145]], 20);
          b.use('#7c6660', { vary: 0, snow: 0.1 }).lathe([[0.163, 0.143], [0.124, 0.225]], 20);
          b.use('#a8573a', { vary: 0, snow: 0 }).lathe([[0.124, 0.223], [0.1, 0.3]], 20);
          hot(b, '#f0702a');
          b.lathe([[0.1, 0.298], [0.096, 0.33], [0.113, 0.347], [0.107, 0.362], [0.086, 0.362], [0.078, 0.31]], 20);
          hot(b, HEAT[0]);
          b.lathe([[0.084, 0.325], [0, 0.335]], 16);
          // Les cercles rivetés, l'anneau peint du joueur.
          b.use(IRON, { vary: 0.02, snow: 0.3 });
          for (const [y, r] of [[-0.21, 0.208], [0.128, 0.171]]) b.move(0, y, 0, () => b.lathe([[r - 0.012, 0], [r + 0.012, 0.004], [r + 0.01, 0.026], [r - 0.014, 0.03]], 20));
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).lathe([[0.215, -0.105], [0.246, -0.102], [0.246, 0.012], [0.21, 0.015]], 20);
          b.use(BRASS, { glow: 1, vary: 0, snow: 0.3 });
          for (const y of [-0.115, 0.007]) b.move(0, y, 0, () => b.lathe([[0.21, 0], [0.252, 0.002], [0.252, 0.016], [0.21, 0.018]], 20));
          for (let k = 0; k < 11; k++) b.use(CREAM, { vary: 0, snow: 0.3 }).turn(((k + 0.5) * TAU) / 11, () => b.face([[-0.038, -0.094, 0.2465], [0.038, -0.094, 0.2465], [0, -0.004, 0.2475]]));
        });
        // Les tourillons, la grande roue qui bascule la poire.
        b.use('#4a4542', { vary: 0, snow: 0.2 }).tube([[0, 0, -0.32], [0, 0, 0.32]], 0.034, 8);
        b.move(0, 0, 0.3, () => { cog(b, 0.115, 12, 0.03, { rim: () => b.use(BRASS, { glow: 1, vary: 0.02, snow: 0.3 }), spokes: 5 }); b.use(IRON, { snow: 0.2 }); puck(b, 0.03, 0.062, 10); });
      }));
      // Les deux chevalets de fonte.
      const [px, py, pz] = pear;
      b.move(px, 0, pz, () => b.turn(yaw, () => {
        for (const s of [-1, 1]) {
          const z = s * 0.264;
          b.use(IRON, { vary: 0.02, snow: 0.3 });
          for (const q of [-1, 1]) bar(b, [q * 0.13, -0.2, z + s * 0.015], [q * 0.022, py, z], 0.034, 0.03, [1, 0, 0]);
          for (const [y, g] of [[0.16, 0.1], [0.4, 0.06]]) bar(b, [-g, y, z + s * 0.006], [g, y, z + s * 0.006], 0.022, 0.02);
          for (const q of [-1, 1]) b.use(DRESSED, { vary: 0.03, snow: 0.4 }).move(q * 0.118, -0.1, z + s * 0.012, () => b.box(0.08, 0.15, 0.08, { bevel: 0.008, taper: 0.9 }));
          b.use(IRON, { vary: 0.02, snow: 0.3 }).move(0, py, z, () => puck(b, 0.056, 0.036, 12));
        }
      }));
      // Le vent forcé, du ventre de la halle au tourillon.
      b.use(COPPER, { vary: 0.02, snow: 0.5 });
      pipe(b, [[0.06, 0.24, -0.16], [0.16, 0.24, -0.18], [0.24, 0.26, -0.205], [px + 0.06, 0.34, -0.225], [px + 0.085, 0.58, -0.225], [px + 0.088, 0.68, -0.215], [px + 0.08, py, -0.17]], 0.032, 9);
      // La coulée blanche et ses étincelles.
      b.move(px, 0, pz, () => b.turn(yaw, () => {
        const [mx, my]: Flat = [-Math.sin(tilt) * 0.352 - 0.02, py + Math.cos(tilt) * 0.352 - 0.075];
        hot(b, HEAT[0]);
        pipe(b, [[mx - 0.03, my + 0.045, 0], [mx + 0.012, my + 0.012, 0], [mx + 0.036, my - 0.06, 0], [mx + 0.045, my - 0.17, 0], [mx + 0.047, 0.225, 0]], [0.036, 0.034, 0.029, 0.026, 0.029], 8);
        hot(b, HEAT[1]);
        for (let k = 0; k < 14; k++) {
          const [a, up] = [k * 2.4, 0.35 + ((k * 0.618) % 1) * 0.9];
          const l = 0.07 + ((k * 0.382) % 1) * 0.075;
          const [ox, oy] = k % 2 ? [mx + 0.03, my - 0.01] : [mx + 0.047, 0.235];
          const go = (f: number): Vec3 => [ox + Math.cos(a) * l * f, oy + up * l * f - 0.05 * f * f, Math.sin(a) * l * f];
          b.tube([go(0.15), go(0.6), go(1)], [0.008, 0.006, 0.001], 3);
        }
      }));
      // Le train de lingotières : pleine, puis qui fige, puis démoulée.
      for (const [f, heat, open] of [[0.42, HEAT[0], false], [0.62, HEAT[1], false], [0.81, HEAT[2], true]] as const) { const [p, q] = [stroll(track, f), stroll(track, f + 0.04)]; b.move(p[0], 0.012, p[2], () => b.turn(Math.atan2(q[0] - p[0], q[2] - p[2]), () => ingotCar(b, heat, open))); }
      // Le laminoir : une poutrelle sort par la façade, du blanc au gris, sur ses rouleaux.
      const lx = -0.355;
      b.move(lx, 0.1, face, () => { b.use(DRESSED, { vary: 0, snow: 0.4 }); plate(b, box(0.2, 0.2), 0.02); b.use(DARK, { snow: 0, vary: 0 }).face(box(0.15, 0.15, 0, 0.025).map(([x, y]): Vec3 => [x, y, 0.0215])); });
      for (const y of [0.128, 0.252]) { b.use(RAW, { vary: 0.02, snow: 0.1, glow: 1 }); upright(b, [lx - 0.085, y, face + 0.045], [lx + 1, y, face + 0.045], () => b.lathe([[0, 0], [0.024, 0], [0.024, 0.17], [0, 0.17]], 9)); }
      for (const q of [-1, 1]) b.use(WHITE, { tint: 1, vary: 0, snow: 0.4 }).move(lx + q * 0.096, 0, face + 0.045, () => b.box(0.036, 0.3, 0.07, { bevel: 0.006 }));
      b.use(IRON, { vary: 0.02, snow: 0.4 }).move(lx, 0.29, face + 0.045, () => b.box(0.24, 0.034, 0.08, { bevel: 0.006 }));
      const run = 0.42;
      for (let k = 0; k < 6; k++) b.move(lx, 0.152, face + 0.03 + ((k + 0.5) * run) / 6, () => girder(b, run / 6 + 0.001, 0.95, () => (k < 4 ? hot(b, HEAT[k]) : b.use(k < 5 ? '#a8705a' : RAW, { vary: 0, snow: 0.1 }))));
      for (const s of [-1, 1]) b.use(IRON, { vary: 0.02, snow: 0.3 }).move(lx + s * 0.055, 0.085, face + 0.27, () => b.box(0.016, 0.03, 0.34, { bevel: 0 }));
      for (let k = 0; k < 4; k++) {
        const z = face + 0.13 + k * 0.093;
        b.use(RAW, { vary: 0.02, snow: 0.2, glow: 1 });
        upright(b, [lx - 0.062, 0.132, z], [lx + 1, 0.132, z], () => b.lathe([[0, 0], [0.016, 0], [0.016, 0.124], [0, 0.124]], 7));
        if (k % 3 === 0) for (const s of [-1, 1]) b.use(IRON, { vary: 0.02, snow: 0.2 }).move(lx + s * 0.055, -0.06, z, () => b.box(0.018, 0.16, 0.018, { bevel: 0 }));
      }
      // Ce qui part : des poutrelles aux bouts peints, des rails.
      b.move(-0.575, 0.03, 0.235, () => b.turn(0.16, () => {
        b.use('#7d5a3c', { vary: 0.05, snow: 0.3 });
        for (const z of [-0.1, 0.1]) b.move(0, -0.016, z, () => b.box(0.18, 0.02, 0.03, { bevel: 0 }));
        for (const [x, y] of [[-0.044, 0.006], [0.044, 0.006], [0, 0.09]]) b.move(x, y, 0, () => girder(b, 0.34, 1, () => b.use(RAW, { vary: 0.04, snow: 0.5, glow: 1 }), () => b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 })));
      }));
    },
    decor: (b) => {
      // Le charbon, derrière la poire.
      heap(b, 0.47, -0.36, 0.13, 15, 0.042, ['#33313a', '#25242b', '#45434d']);
      slabs(b, [[-0.045, 0.22, 0.06], [-0.02, 0.34, 0.065], [-0.05, 0.47, 0.055]], ['#d8cab0', '#cbbca2']);
      gaslight(b, -0.19, 0.5, 0.3);
      for (const [x, z, r] of [[-0.62, -0.02, 0.05], [0.02, -0.52, 0.055]]) shrub(b, x, 0.05, z, r, 9);
    },
  };
})();

// -------------------------------------------------- raffinerie, atomique (5)

const ROSE = '#f4a3b1';
/** Les couleurs du plastique : franches, comme des bonbons. */
const CANDY = ['#ff6f91', '#ffd23e', '#38b8c8', '#8fd14f', '#ff9a3c'] as const;
/** Un canard de bain, le bec vers +z ; petit, il perd ses yeux. */
function duck(b: Builder, s: number): void {
  const fine = s > 1;
  b.size(s, s, s, () => {
    b.use(CANDY[1], { vary: 0, snow: 0.2 }).move(0, 0.04, 0, () => b.ball(0.046, 0.036, 0.06, { detail: 1 }));
    b.move(0, 0.056, -0.05, () => b.pitch(-0.7, () => b.lathe([[0.024, 0], [0.012, 0.022], [0, 0.034]], 6)));
    b.move(0, 0.098, 0.03, () => b.ball(0.033, 0.032, 0.033, { detail: fine ? 1 : 0 }));
    b.use(CANDY[4], { vary: 0, snow: 0 }).move(0, 0.092, 0.066, () => b.ball(0.018, 0.007, 0.018, { detail: 0 }));
    if (fine) for (const q of [-1, 1]) b.use('#3a2a20', { vary: 0, snow: 0 }).move(q * 0.018, 0.108, 0.053, () => b.ball(0.006, 0.007, 0.005, { detail: 0 }));
  });
}
/** Un ballon de plage, un quartier sur deux blanc. */
function beachBall(b: Builder, r: number, color: string): void {
  const [n, m] = [8, r > 0.05 ? 6 : 4];
  const at = (i: number, j: number): Vec3 => { const [a, o] = [(i / n) * TAU, (j / m) * Math.PI]; return [Math.sin(a) * Math.sin(o) * r, r + Math.cos(o) * r, Math.cos(a) * Math.sin(o) * r]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    b.use(i % 2 ? SHELLAC : color, { vary: 0, snow: 0.2 });
    b.face(j === 0 ? [at(i, 0), at(i, 1), at(i + 1, 1)] : j === m - 1 ? [at(i, j), at(i, m), at(i + 1, j)] : [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]);
  }
}
/** Un seau et son anse. */
function pail(b: Builder, s: number, color: string): void {
  b.size(s, s, s, () => {
    b.use(color, { vary: 0, snow: 0.2 }).lathe([[0.034, 0], [0.05, 0.07], [0.054, 0.072], [0.054, 0.08], [0.045, 0.08], [0.036, 0.03], [0, 0.03]], 10);
    b.use(SHELLAC, { vary: 0, snow: 0.2 }).tube(Array.from({ length: 6 }, (_, k): Vec3 => { const a = (k / 5) * Math.PI; return [Math.cos(a) * 0.052, 0.076 + Math.sin(a) * 0.045, 0.012]; }), 0.005, 4);
  });
}
/** Une chaise tulipe, l'assise vers +z. */
function tulip(b: Builder, s: number, color: string): void {
  b.size(s, s, s, () => {
    b.use(SHELLAC, { vary: 0, snow: 0.3 }).lathe([[0.046, 0], [0.04, 0.008], [0.012, 0.022], [0.01, 0.06], [0.026, 0.074]], 12);
    const seat: Spot = (u, v) => { const a = (u - 0.5) * 4.9 + Math.PI; const r = lerp(0.012, 0.058, v); return [Math.sin(a) * r, 0.074 + v * v * lerp(0.035, 0.1, Math.cos((u - 0.5) * Math.PI)), Math.cos(a) * r * 0.95]; };
    shell(b, seat, 8, 3, -0.007, () => b.use(color, { vary: 0, snow: 0.2 }), () => b.use(color, { vary: 0, snow: 0.2 }));
    b.use(SHELLAC, { vary: 0, snow: 0.2 }).move(0, 0.082, 0.002, () => b.lathe([[0.032, 0], [0.03, 0.009], [0, 0.011]], 10));
  });
}
/** Un bac rond, plein de granulés d'une couleur. */
function beads(b: Builder, x: number, z: number, r: number, color: string, n = 10): void {
  b.move(x, 0, z, () => {
    b.use(SHELLAC, { vary: 0, snow: 0.4 }).lathe([[r * 0.76, 0.02], [r, 0.095], [r * 1.09, 0.1], [r * 1.09, 0.118], [r * 0.88, 0.118]], 12);
    b.use(mix(color, '#7a4a50', 0.25), { vary: 0, snow: 0.2 }).lathe([[r * 0.9, 0.1], [0, 0.152]], 9);
    for (let k = 0; k < n; k++) { const f = Math.sqrt((k + 0.4) / n); b.use(k % 4 === 3 ? mix(color, '#ffffff', 0.4) : color, { vary: 0.05, snow: 0.2 }).move(Math.sin(k * 2.4) * f * r * 0.8, 0.112 + (1 - f) * 0.062, Math.cos(k * 2.4) * f * r * 0.8, () => b.ball(0.021, 0.0175, 0.021, { detail: 0 })); }
  });
}
/** Une colonne de distillation : fût, cercles, passerelles, dôme. */
function still(b: Builder, x: number, z: number, r: number, h: number, color: string, band: string, decks: readonly number[]): void {
  b.move(x, 0, z, () => {
    b.use(SHELLAC, { vary: 0, snow: 0.5 }).lathe([[r + 0.045, -0.2], [r + 0.045, 0.045], [r + 0.02, 0.06], [r + 0.01, 0.1]], 16);
    b.use(color, { vary: 0, snow: 0.3 }).lathe([[r, 0.09], [r, h], [r * 0.86, h + r * 0.5], [r * 0.5, h + r * 0.8], [r * 0.2, h + r * 0.88]], 14);
    b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).lathe([[r * 0.26, h + r * 0.8], [r * 0.26, h + r * 1.25], [0, h + r * 1.4]], 8);
    b.use(band, { vary: 0, snow: 0.3 });
    for (const f of [0.3, 0.52, 0.95]) b.move(0, h * f, 0, () => b.lathe([[r + 0.009, 0], [r + 0.009, 0.034], [r, 0.04]], 14));
    for (const y of decks) {
      b.use(SHELLAC, { vary: 0, snow: 0.6 }).move(0, y, 0, () => b.lathe([[r, -0.018], [r + 0.062, -0.006], [r + 0.062, 0.006], [r, 0.008]], 12));
      b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube(Array.from({ length: 13 }, (_, k): Vec3 => [Math.sin((k / 12) * TAU) * (r + 0.056), y + 0.072, Math.cos((k / 12) * TAU) * (r + 0.056)]), 0.005, 3);
      for (let k = 0; k < 6; k++) { const a = ((k + 0.5) / 6) * TAU; b.tube([[Math.sin(a) * (r + 0.056), y, Math.cos(a) * (r + 0.056)], [Math.sin(a) * (r + 0.056), y + 0.072, Math.cos(a) * (r + 0.056)]], 0.004, 3); }
    }
  });
}
/** Un volant de vanne, face à +z. */
const valve = (b: Builder, r: number): void => {
  b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 });
  annulus(b, r * 0.72, r, 0.014, 12);
  for (const a of [0.4, 0.4 + Math.PI / 2]) b.roll(a, () => b.box(r * 1.6, 0.01, 0.009, { bevel: 0, middle: true }));
  b.use(CHROME, { glow: 1, vary: 0, snow: 0 });
  puck(b, r * 0.24, 0.03, 8);
};

/** Atomique : les épis entrent par la trémie, les colonnes les distillent, le toboggan rend des canards et des seaux. */
export const refinery: Craft = (() => {
  const [tx, tz, tr, tall] = [0.31, -0.2, 0.095, 1.12];
  const [kx, kz] = [-0.075, -0.235];
  const [sx, sy, sz, sr] = [-0.475, 0.37, 0.05, 0.178];
  // Le toboggan : presque deux tours autour de la colonne, puis tout droit vers le bac.
  const turns = 1.82;
  const slide = (v: number): readonly [c: Vec3, out: Vec3] => {
    const f = Math.min(1, v / 0.88);
    const a = Math.PI / 2 + (1 - f) * turns * TAU;
    const far = Math.max(0, v - 0.88) / 0.12;
    const y = lerp(1.0, 0.24, f) - far * 0.085;
    const out: Vec3 = [Math.sin(a), 0, Math.cos(a)];
    return [[tx + out[0] * 0.165, y, tz + out[2] * 0.165 + far * 0.24], out];
  };
  const steps = 30;
  const chute: Spot = (u, v) => { const [c, o] = slide(v); const s = (0.5 - u) * 0.1; return [c[0] + o[0] * s, c[1], c[2] + o[2] * s]; };
  return {
    seed: 5115,
    base: (b) => {
      plaza(b, (a) => 0.705 + 0.01 * Math.sin(a * 3), TERRAZZO, '#93b24d', 7);
      b.use(SHELLAC, { vary: 0.01, snow: 0.6 }).move(kx, 0, kz, () => b.lathe([[0.25, -0.2], [0.25, 0.04], [0.235, 0.052], [0, 0.054]], 24));
    },
    walls: (b) => {
      // Le poste de conduite, rond, tout en vitres.
      b.move(kx, 0, kz, () => {
        const r = 0.19;
        b.use(SEA, { glow: 1, vary: 0, snow: 0 }).lathe([[r, 0.05], [r, 0.47]], 20);
        for (let k = 0; k < 10; k++) {
          const kind = [0, 1, 3, 0, 2, 1, 0, 3, 2, 0][k];
          if (kind) b.turn((k / 10) * TAU, () => b.use([SEA, ROSE, TEAK, LAMP][kind], { glow: kind === 3 ? 2 : 0, vary: 0, snow: 0 }).face([[-0.055, 0.06, 0.1865], [0.055, 0.06, 0.1865], [0.055, 0.46, 0.1865], [-0.055, 0.46, 0.1865]]));
          b.use(SHELLAC, { vary: 0, snow: 0.2 }).turn(((k + 0.5) / 10) * TAU, () => b.move(0, 0.05, r - 0.002, () => b.box(0.014, 0.42, 0.02, { bevel: 0 })));
        }
      });
      still(b, -0.355, -0.36, 0.08, 1.1, SHELLAC, ROSE, [0.66, 1.0]);
      still(b, 0.035, -0.53, 0.062, 0.86, ROSE, SHELLAC, [0.72]);
      // La grande colonne, celle du toboggan.
      b.move(tx, 0, tz, () => {
        b.use(SHELLAC, { vary: 0, snow: 0.5 }).lathe([[tr + 0.06, -0.2], [tr + 0.06, 0.045], [tr + 0.03, 0.06], [tr + 0.012, 0.11]], 18);
        b.use(MINT, { vary: 0, snow: 0.3 }).lathe([[tr, 0.1], [tr, tall], [tr * 0.86, tall + 0.05], [tr * 0.5, tall + 0.08], [0, tall + 0.088]], 16);
        b.use(MUSTARD, { vary: 0, snow: 0.3 });
        for (const y of [0.2, 0.5, 0.8]) b.move(0, y, 0, () => b.lathe([[tr + 0.008, 0], [tr + 0.008, 0.038], [tr, 0.045]], 16));
        b.use(SHELLAC, { vary: 0, snow: 0.6 }).move(0, 1.05, 0, () => b.lathe([[tr, -0.02], [tr + 0.05, -0.006], [tr + 0.05, 0.008], [tr, 0.01]], 18));
      });
      // La sphère de gaz sur ses jambes, sa ceinture à la couleur du joueur.
      b.move(sx, 0, sz, () => {
        for (let k = 0; k < 7; k++) { const a = ((k + 0.5) / 7) * TAU; b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[Math.sin(a) * sr * 1.02, -0.05, Math.cos(a) * sr * 1.02], [Math.sin(a) * sr * 0.95, sy - 0.02, Math.cos(a) * sr * 0.95]], 0.013, 5); }
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }).tube(Array.from({ length: 15 }, (_, k): Vec3 => [Math.sin((k / 14) * TAU) * sr, 0.13, Math.cos((k / 14) * TAU) * sr]), 0.007, 4);
        b.move(0, sy, 0, () => {
          b.use('#a9dbe6', { vary: 0, snow: 0.5 }).ball(sr, sr, sr, { detail: 2 });
          b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).lathe([[sr * 0.97, -0.034], [sr * 1.035, -0.03], [sr * 1.035, 0.03], [sr * 0.97, 0.034]], 24);
          b.use(CREAM, { vary: 0, snow: 0.4 }).lathe([[sr * 0.945, 0.062], [sr * 0.915, 0.088], [sr * 0.86, 0.088]], 24);
          b.use(SHELLAC, { vary: 0, snow: 0.6 }).lathe([[0.055, sr * 0.945], [0.055, sr + 0.02], [0.03, sr + 0.03], [0, sr + 0.032]], 12);
        });
      });
      // La torchère, sa petite flamme.
      b.move(0.215, 0, -0.53, () => {
        b.use(CHROME, { glow: 1, vary: 0, snow: 0.3 }).tube([[0, -0.1, 0], [0, 1.27, 0]], [0.02, 0.012], 7);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.2 });
        for (const y of [0.9, 1.06]) b.move(0, y, 0, () => b.lathe([[0.014, 0], [0.0175, 0.002], [0.0175, 0.076], [0.013, 0.078]], 8));
        b.use(SHELLAC, { vary: 0, snow: 0.3 }).move(0, 1.26, 0, () => b.lathe([[0.012, 0], [0.028, 0.03], [0.02, 0.034]], 9));
        b.use('#ff8a2e', { glow: 2, vary: 0, snow: 0, sway: 0.03 }).move(0, 1.28, 0, () => b.lathe([[0.012, 0], [0.036, 0.04], [0.026, 0.085], [0.004, 0.15], [0, 0.155]], 8));
      });
    },
    roof: (b) => b.move(kx, 0, kz, () => {
      // L'auvent rayé fait le tour du poste, comme un parasol.
      const n = 16;
      const at = (k: number, r: number, y: number): Vec3 => [Math.sin((k / n) * TAU) * r, y, Math.cos((k / n) * TAU) * r];
      for (let k = 0; k < n; k++) {
        const paint = (): void => (k % 2 ? cream(b, 0) : team(b, 0));
        paint();
        b.face([at(k, 0.29, 0.485), at(k + 1, 0.29, 0.485), at(k + 1, 0.13, 0.56), at(k, 0.13, 0.56)]);
        paint();
        b.face([at(k, 0.13, 0.56), at(k + 1, 0.13, 0.56), at(k + 1, 0.05, 0.585), at(k, 0.05, 0.585)]);
        paint();
        b.face([at(k, 0.29, 0.485), at(k + 0.5, 0.293, 0.44), at(k + 1, 0.29, 0.485)]);
        b.use(TEAK, { vary: 0.03, snow: 0 }).face([at(k + 1, 0.288, 0.48), at(k, 0.288, 0.48), at(k, 0.05, 0.53), at(k + 1, 0.05, 0.53)]);
      }
      b.use(MUSTARD, { vary: 0, snow: 0.4 }).move(0, 0.575, 0, () => b.lathe([[0.06, 0], [0.052, 0.03], [0.02, 0.05], [0, 0.052]], 12));
    }),
    trade: (b) => {
      b.move(kx, 0.052, kz + 0.185, () => roundDoor(b, 0.112, { frame: SHELLAC, sill: SHELLAC, step: 0.09, leaf: porthole(b, 0.112, () => b.use(SHELLAC, { vary: 0, snow: 0 }), () => b.use(LAMP, { glow: 2, snow: 0, vary: 0 })) }));
      // Le toboggan : une gouttière crème, ses bords à la couleur du joueur.
      shell(b, chute, 1, steps, 0.01, () => b.use(SHELLAC, { vary: 0, snow: 0.5 }), () => b.use(MUSTARD, { vary: 0, snow: 0 }));
      for (const u of [0, 1]) for (let k = 0; k < steps; k++) {
        const edge = u ? 1.03 : -0.03;
        const [p, q] = [chute(edge, k / steps), chute(edge, (k + 1) / steps)];
        const up = u ? 0.026 : 0.048;
        const quad: Vec3[] = [[p[0], p[1] - 0.013, p[2]], [q[0], q[1] - 0.013, q[2]], [q[0], q[1] + up, q[2]], [p[0], p[1] + up, p[2]]];
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).face(quad);
        b.use(WHITE, { tint: 1, vary: 0, snow: 0.3 }).face([...quad].reverse(), 0.9);
      }
      for (let k = 1; k < 9; k++) { const [c, o] = slide(k / 10.4); b.use(CHROME, { glow: 1, vary: 0, snow: 0.2 }); bar(b, [tx + o[0] * tr, c[1] - 0.07, tz + o[2] * tr], [c[0] + o[0] * 0.03, c[1] - 0.012, c[2] + o[2] * 0.03], 0.012, 0.012); }
      // La moulerie, en haut : c'est là que les objets naissent.
      b.move(tx, 1.055, tz, () => b.turn(Math.PI / 2 + turns * TAU, () => {
        b.use(ROSE, { vary: 0, snow: 0.5 }).move(0, 0, 0.125, () => loft(b, oblong(0.12, 0.11, 0.03, 3), [[0, -0.01], [0, 0.085], [-0.01, 0.105], [-0.024, 0.11]]));
        b.use(SHELLAC, { vary: 0, snow: 0.3 }).move(0, 0.03, 0.182, () => puck(b, 0.03, 0.012, 12));
      }));
      // Sur la pente : un canard, un ballon, un gobelet.
      const ride = (v: number, draw: () => void): void => { const [c] = slide(v); const [q] = slide(v + 0.01); b.move(c[0], c[1] + 0.004, c[2], () => b.turn(Math.atan2(q[0] - c[0], q[2] - c[2]), () => b.pitch(0.13, draw))); };
      ride(0.32, () => duck(b, 0.72));
      ride(0.52, () => beachBall(b, 0.04, CANDY[2]));
      ride(0.86, () => duck(b, 0.8));
      // Le bac d'arrivée : tout ce que l'on sait faire en plastique.
      b.move(0.475, 0, 0.235, () => {
        b.use(MINT, { vary: 0.01, snow: 0.5 }).lathe([[0.16, -0.1], [0.172, 0.045], [0.18, 0.05], [0.18, 0.074], [0.155, 0.076], [0.152, 0.05]], 20);
        b.use('#a9dbe6', { vary: 0, snow: 0.3 }).lathe([[0.155, 0.052], [0, 0.054]], 18);
        b.move(0.05, 0.055, 0.07, () => b.turn(-0.45, () => duck(b, 1.5)));
        b.move(-0.085, 0.055, 0.068, () => pail(b, 1.15, CANDY[0]));
        b.move(0.08, 0.055, -0.075, () => beachBall(b, 0.063, CANDY[4]));
        b.move(-0.075, 0.055, -0.07, () => b.turn(0.4, () => tulip(b, 1.2, CANDY[2])));
      });
      // Les granulés, un bac par couleur.
      beads(b, 0.165, 0.27, 0.072, CANDY[0]);
      beads(b, 0.145, 0.445, 0.072, CANDY[1]);
      beads(b, 0.275, 0.555, 0.072, CANDY[2]);
      // La trémie, pleine d'épis de la prairie.
      b.move(-0.36, 0, 0.4, () => {
        for (let k = 0; k < 4; k++) { const a = ((k + 0.5) / 4) * TAU; b.use(SHELLAC, { vary: 0, snow: 0.3 }).tube([[Math.sin(a) * 0.105, -0.05, Math.cos(a) * 0.105], [Math.sin(a) * 0.078, 0.2, Math.cos(a) * 0.078]], 0.01, 5); }
        b.use(MUSTARD, { vary: 0.01, snow: 0.4 }).lathe([[0.03, 0.07], [0.034, 0.12], [0.122, 0.235], [0.13, 0.237], [0.13, 0.262], [0.112, 0.262], [0.09, 0.225]], 16);
        b.use('#d9a441', { vary: 0.02, snow: 0.3 }).lathe([[0.112, 0.245], [0, 0.262]], 12);
        for (let k = 0; k < 9; k++) {
          const [a, f] = [k * 2.4, Math.sqrt((k + 0.5) / 9)];
          const [p, q]: Vec3[] = [[Math.sin(a) * f * 0.075, 0.24, Math.cos(a) * f * 0.075], [Math.sin(a) * f * 0.145, 0.325 + (1 - f) * 0.06, Math.cos(a) * f * 0.145]];
          b.use('#c9a04a', { vary: 0.05, snow: 0.2 }).tube([p, q], 0.006, 3);
          // L'épi : des grains en écailles, des barbes.
          upright(b, q, along(p, q, 2), () => {
            b.use(k % 3 ? '#f7cf60' : '#eebb48', { vary: 0.04, snow: 0.3 }).lathe([[0.006, -0.016], [0.023, 0.002], [0.015, 0.016], [0.024, 0.027], [0.014, 0.043], [0.019, 0.053], [0, 0.082]], 5, { smooth: false, spin: k });
            b.use('#f3d98a', { vary: 0.05, snow: 0.3 });
            for (let i = 0; i < 4; i++) b.blade([0, 0.03, 0], [Math.cos(i * 1.57) * 0.35, 1, Math.sin(i * 1.57) * 0.35], 0.09, 0.008, [Math.cos(i * 1.57), 0.4, Math.sin(i * 1.57)]);
          });
        }
      });
      // Les tuyaux.
      b.use(MUSTARD, { vary: 0, snow: 0.4 });
      pipe(b, [[-0.36, 0.09, 0.38], [-0.36, 0.045, 0.34], [-0.4, 0.045, 0.27], [-0.47, 0.05, 0.2], [sx, 0.09, 0.12], [sx, 0.2, sz]], 0.02, 6);
      b.use(ROSE, { vary: 0, snow: 0.4 });
      pipe(b, [[sx, sy + sr, sz], [sx, sy + sr + 0.09, sz - 0.01], [sx + 0.02, sy + sr + 0.14, sz - 0.06], [sx + 0.06, sy + sr + 0.15, sz - 0.18], [-0.385, sy + sr + 0.15, -0.3]], 0.022, 7);
      b.use(MINT, { vary: 0, snow: 0.4 });
      pipe(b, [[-0.355, 1.2, -0.36], [-0.345, 1.265, -0.37], [-0.28, 1.29, -0.4], [-0.1, 1.27, -0.47], [0, 1.2, -0.51], [0.033, 1.08, -0.53], [0.035, 0.94, -0.53]], 0.022, 7);
      b.use(SEA, { vary: 0, snow: 0.4 });
      pipe(b, [[0.06, 0.62, -0.5], [0.14, 0.62, -0.47], [0.2, 0.66, -0.43], [0.23, 0.76, -0.36], [0.27, 0.8, -0.28], [tx, 0.8, tz]], 0.02, 6);
      b.move(sx + 0.005, sy + sr + 0.075, sz + 0.028, () => valve(b, 0.042));
    },
    decor: (b) => {
      for (const [x, z, s] of [[-0.215, 0.09, 0.09], [0.6, 0.0, 0.085], [-0.6, -0.2, 0.1]]) agave(b, x, 0.03, z, s, 9);
      slabs(b, [[-0.075, 0.13, 0.055], [-0.09, 0.27, 0.055], [-0.07, 0.41, 0.055], [-0.09, 0.55, 0.05]], [SHELLAC], 0.03);
      for (const [x, z, s] of [[-0.2, 0.57, 0.045], [0.5, 0.45, 0.045]]) shrub(b, x, 0.05, z, s, 8, '#6b9f49', '#c6de84');
    },
  };
})();

// ------------------------------------------- cristallerie, stellaire (6)

/** Les clartés d'un cristal, du creux à l'arête. */
const ICE = ['#66cbe8', '#97e4f5', '#c0f2fb', '#f3feff'] as const;
const LILAC = ['#a08aee', '#c0aefb', '#ddd1ff', '#faf6ff'] as const;
const ROSY = ['#f085b6', '#fbb0d2', '#ffd3e6', '#fff5fa'] as const;
const RAINBOW = ['#ff8f86', '#ffbd74', '#fff08e', '#9fe9a6', '#8bd0ff', '#c0a2ff'] as const;
const gilt = (b: Builder): void => void b.use(GOLD, { glow: 1, vary: 0, snow: 0.3 });
const copper = (b: Builder): void => void b.use('#d07c4c', { glow: 1, vary: 0.02, snow: 0.2 });
/** Un prisme taillé, debout : quatre, cinq ou huit pans, la pointe en biseau. `lit` : la part du fût qui luit, depuis le pied. */
function prism(b: Builder, r: number, h: number, n: 4 | 5 | 8, tones: readonly string[], lit = 0, spin = 0): void {
  // À huit pans, quatre larges et quatre fins : un carré dont on a taillé les arêtes.
  const angle = (k: number): number => (n === 8 ? Math.floor(k / 2) * (TAU / 4) + (k % 2 ? 0.62 : -0.62) : (k * TAU) / n) + spin;
  const at = (k: number, f: number, y: number): Vec3 => [Math.sin(angle(k)) * r * f, y, Math.cos(angle(k)) * r * f];
  const neck = (k: number): Vec3 => at(k, 1, h * (0.8 - (r / h) * 0.55 * Math.cos(angle(k) - 2.6)));
  const tip: Vec3 = [Math.sin(2.6) * -r * 0.3, h, Math.cos(2.6) * -r * 0.3];
  const paint = (tone: number, glow: 0 | 1 | 2 | 3 = 1): void => void b.use(tones[tone], { glow, vary: 0.015, snow: glow > 1 ? 0 : 0.12 });
  for (let k = 0; k < n; k++) {
    const thin = n === 8 && k % 2 === 1;
    const side = n === 8 ? k / 2 : k;
    const [a, c, p, q] = [at(k, 0.78, 0), at(k + 1, 0.78, 0), neck(k), neck(k + 1)];
    const [e, f] = [along(a, p, lit), along(c, q, lit)];
    if (lit) { paint(thin ? 2 : 1, 3); b.face([a, c, f, e]); }
    // Chaque pan se coupe en biais : c'est ce qui le fait paraître clair.
    if (thin) { paint(3); b.face([e, f, q, p]); } else {
      paint([1, 2, 1, 1, 2][side], lit ? 3 : 1);
      b.face([e, f, q]);
      paint([2, 1, 2, 2, 1][side]);
      b.face([e, q, p]);
    }
    paint(thin ? 2 : [3, 2, 3, 1, 2][side]);
    b.face([p, q, tip]);
  }
}
/** Une coupelle où l'on sème : cinq petits prismes sur un lit de lumière. */
function seedbed(b: Builder, x: number, z: number, r: number, tones: readonly string[]): void {
  b.move(x, 0, z, () => {
    ceramic(b);
    b.lathe([[r * 0.7, -0.1], [r * 0.72, 0.03], [r, 0.085], [r * 0.9, 0.09], [r * 0.8, 0.065]], 18);
    gilt(b);
    b.lathe([[r * 0.98, 0.08], [r * 1.05, 0.086], [r * 0.94, 0.094]], 18);
    b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[r * 0.84, 0.072], [0, 0.076]], 14);
    prism(b, r * 0.26, r * 1.9, 8, tones, 0.3, 0.4);
    for (let k = 0; k < 4; k++) b.turn(k * 1.57 + 0.5, () => b.move(0, 0.065, r * 0.45, () => b.pitch(0.28, () => prism(b, r * 0.17, r * (0.75 + (k % 3) * 0.25), k % 2 ? 4 : 5, tones, 0.3))));
  });
}

/** Stellaire : une fleur de porcelaine et de verre sur sa tige de cuivre ; les prismes y poussent, un rai de lumière les taille. */
export const crystalworks: Craft = (() => {
  const [cy, cz] = [0.52, -0.17];
  // Le profil des pétales : une coupe large, le bord qui verse un peu.
  const line = (v: number): Flat => [0.07 + 0.47 * v ** 0.86, cy + 0.36 * v ** 1.7 - 0.05 * v ** 6];
  const bench = (r0: number, r1: number, y: number): Spot => (u, v) => { const [a, r] = [lerp(0.72, 1.62, u), lerp(r1, r0, v)]; return [Math.sin(a) * r, y, -0.12 + Math.cos(a) * r]; };
  return {
    seed: 5116,
    base: (b) => {
      plaza(b, (a) => 0.705 + 0.012 * Math.sin(a * 4 + 1), '#ede3d3', '#8fb552', 8, 0.86);
      b.move(0, 0, -0.2, () => {
        ceramic(b);
        b.lathe([[0.44, -0.2], [0.44, 0.04], [0.426, 0.056], [0.38, 0.058]], 30);
        b.use('#d8a76c', { vary: 0.02, snow: 0.3 }).lathe([[0.39, 0.0575], [0, 0.06]], 26);
        // Une rosace d'émail : les dents du collier, posées au sol.
        for (let k = 0; k < 22; k++) { const a = ((k + 0.5) / 22) * TAU; if (Math.cos(a) < 0.92) b.use(WHITE, { tint: 1, vary: 0.01, snow: 0.5 }).turn(a, () => b.face([[0.056, 0.037, 0.443], [-0.056, 0.037, 0.443], [0, 0.037, 0.515]])); }
      });
    },
    walls: (b) => {
      // Le bulbe, où l'on entre, et ses deux caïeux.
      b.move(0, 0, -0.32, () => {
        ceramic(b);
        b.lathe([[0.2, 0.04], [0.205, 0.12], [0.185, 0.22], [0.135, 0.32], [0.085, 0.385], [0.06, 0.41]], 24);
        gilt(b);
        b.lathe([[0.066, 0.395], [0.076, 0.405], [0.07, 0.42], [0.04, 0.425]], 16);
      });
      for (const s of [-1, 1]) b.move(s * 0.245, 0, -0.37, () => {
        ceramic(b);
        b.lathe([[0.125, 0.04], [0.14, 0.09], [0.128, 0.16], [0.1, 0.2]], 20);
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.104, 0.195], [0, 0.2]], 14);
        for (let q = 0; q < 5; q++) shell(b, petal((q + 0.5) / 5, 0.2, (v) => [0.126 - 0.05 * v + 0.05 * v ** 3, 0.165 + 0.15 * v], (v) => 1 - 0.85 * v ** 2.4), 3, 3, 0.012, () => ceramic(b), () => honey(b), () => gilt(b));
        b.move(0, 0.17, 0, () => b.turn(s, () => b.pitch(0.12, () => prism(b, 0.05, 0.31, 8, s > 0 ? ROSY : LILAC, 0.35))));
        for (const a of [s * 0.9, s * 2.5]) b.turn(a, () => b.move(0, 0.065, 0.128, () => {
          gilt(b);
          plate(b, disc(0.04, 0, 14), 0.014);
          b.use(AMBER, { glow: 3, vary: 0, snow: 0 }).move(0, 0.008, 0.0155, () => b.face(disc(0.032, 0, 14).map(([x, y]): Vec3 => [x, y, 0])));
        }));
      });
      // Une lucarne au dos.
      b.move(0, 0.11, -0.515, () => b.turn(Math.PI, () => {
        gilt(b);
        plate(b, disc(0.062, 0, 16), 0.02);
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).move(0, 0.01, 0.0215, () => b.face(disc(0.052, 0, 16).map(([x, y]): Vec3 => [x, y, 0])));
        gilt(b);
        for (const a of [0, Math.PI / 2]) b.move(0, 0.062, 0.0225, () => b.roll(a, () => b.face(box(0.007, 0.104, 0, -0.052).map(([x, y]): Vec3 => [x, y, 0]))));
      }));
      // La tige : trois brins de cuivre tordus.
      const stem = (f: number): Vec3 => [0, lerp(0.38, cy + 0.03, f), lerp(-0.32, cz, f * f * (3 - 2 * f))];
      for (let q = 0; q < 3; q++) {
        copper(b);
        pipe(b, Array.from({ length: 9 }, (_, k): Vec3 => { const [f, a] = [k / 8, (q / 3) * TAU + k * 0.55]; const p = stem(f); return [p[0] + Math.sin(a) * 0.032, p[1], p[2] + Math.cos(a) * 0.032]; }), 0.03, 6);
      }
    },
    roof: (b) => b.move(0, 0, cz, () => {
      // Cinq pétales de porcelaine doublés de bois ; la pointe porte les dents du collier.
      for (let q = 0; q < 5; q++) {
        const leaf = petal((q + 0.5) / 5, 0.165, line, (v) => 1 - 0.1 * v - 0.84 * v ** 4);
        const badge = (i: number, j: number): boolean => j > 6 || (j === 6 && i > 0 && i < 5) || (j === 5 && i > 1 && i < 4);
        shell(b, leaf, 6, 9, 0.022, (i, j) => (badge(i, j) ? team(b, 0) : ceramic(b)), (i, j) => (badge(i, j) ? team(b, 0) : honey(b)), () => b.use(GOLD, { glow: 1, vary: 0, snow: 0.4 }));
        // Une nervure de cuivre, du cœur à la pointe.
        copper(b);
        b.tube([0.12, 0.3, 0.45, 0.6].map((v) => over(leaf, 0.5, v, -0.026)), [0.012, 0.01, 0.008, 0.003], 4);
      }
      // Entre eux, un pétale de verre ; devant, le passage reste ouvert.
      for (let q = 1; q < 5; q++) {
        const pane = petal(q / 5, 0.15, (v) => { const [r, y] = line(v * 0.86); return [r, y - 0.03]; }, (v) => 1 - 0.75 * v ** 3);
        shell(b, pane, 4, 5, 0.012, (i, j) => b.use(ICE[(i + j) % 2 + 1], { glow: 1, vary: 0.02, snow: 0.2 }), (i, j) => b.use(ICE[(i + j) % 2], { glow: 1, vary: 0.02, snow: 0 }), () => gilt(b));
      }
      ceramic(b);
      b.lathe([[0.04, cy - 0.05], [0.09, cy - 0.02], [0.13, cy + 0.02]], 18);
    }),
    trade: (b) => {
      b.move(0, cy, cz, () => {
        // Le cœur, d'où la lumière monte.
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0.19, 0.035], [0.15, 0.075], [0.06, 0.1], [0, 0.105]], 18);
        prism(b, 0.105, 0.86, 8, ICE, 0.3, 0.35);
        const ring: ReadonlyArray<readonly [turn: number, lean: number, out: number, r: number, h: number, n: 4 | 5 | 8, tones: readonly string[]]> = [
          [0.45, 0.42, 0.1, 0.07, 0.56, 8, LILAC], [1.7, 0.36, 0.1, 0.08, 0.66, 8, ICE], [2.95, 0.3, 0.1, 0.075, 0.68, 5, LILAC], [4.1, 0.36, 0.1, 0.08, 0.6, 8, ROSY], [5.4, 0.44, 0.1, 0.075, 0.6, 5, ICE],
          [1.05, 0.7, 0.14, 0.046, 0.36, 5, ROSY], [2.3, 0.66, 0.14, 0.05, 0.4, 4, ICE], [3.5, 0.68, 0.14, 0.05, 0.38, 5, ICE], [4.75, 0.72, 0.14, 0.048, 0.38, 4, LILAC], [6.05, 0.74, 0.14, 0.044, 0.32, 5, ICE],
        ];
        for (const [turn, lean, out, r, h, n, tones] of ring) b.turn(turn, () => b.move(0, 0.03, out, () => b.pitch(lean, () => prism(b, r, h, n, tones, 0.32))));
        // La tige continue entre eux, en vrille, et bourgeonne.
        const vine = (f: number): Vec3 => { const [a, r] = [0.6 + f * 9.5, lerp(0.2, 0.112, f ** 0.6)]; return [Math.sin(a) * r, 0.06 + f * 0.42, Math.cos(a) * r]; };
        copper(b);
        pipe(b, Array.from({ length: 30 }, (_, k) => vine(k / 29)), Array.from({ length: 30 }, (_, k) => 0.015 - k * 0.0003), 5);
      });
      // Le banc aux prismes taillés, du plus petit au plus grand.
      for (const [r0, r1, y] of [[0.5, 0.6, 0.095], [0.39, 0.5, 0.17]] as const) {
        shell(b, bench(r0, r1, y), 8, 1, 0.026, (i) => b.use(i % 2 ? HONEY : '#d8a76c', { vary: 0.03, snow: 0.3 }), () => honey(b), () => b.use('#b9824a', { vary: 0.02, snow: 0.3 }));
        for (const a of [0.82, 1.17, 1.52]) b.move(Math.sin(a) * (r0 + r1) / 2, 0, -0.12 + Math.cos(a) * (r0 + r1) / 2, () => { ceramic(b); b.lathe([[0.034, 0], [0.022, 0.03], [0.022, y - 0.05], [0.036, y - 0.025]], 10); });
      }
      const show = (a: number, r: number, y: number, size: number, h: number, tones: readonly string[]): void => void b.move(Math.sin(a) * r, y, -0.12 + Math.cos(a) * r, () => {
        gilt(b);
        b.lathe([[size * 1.25, 0], [size * 1.25, 0.012], [size * 0.8, 0.016]], 12);
        prism(b, size, h, 8, tones, 0, a);
      });
      [[ICE, 0.09], [ROSY, 0.11], [LILAC, 0.125], [ICE, 0.14]].forEach(([tones, h], k) => show(0.83 + k * 0.225, 0.55, 0.095, 0.022 + k * 0.002, h as number, tones as readonly string[]));
      [[LILAC, 0.18], [ICE, 0.22], [ROSY, 0.26]].forEach(([tones, h], k) => show(0.88 + k * 0.29, 0.445, 0.17, 0.033 + k * 0.004, h as number, tones as readonly string[]));
      // Le tour : un prisme sur son plateau, un bras d'or, le rai qui le taille.
      const [tx, tz] = [-0.4, 0.17];
      b.move(tx, 0, tz, () => {
        ceramic(b);
        b.lathe([[0.1, -0.1], [0.1, 0.03], [0.06, 0.05], [0.055, 0.09], [0.09, 0.115], [0.09, 0.13]], 18);
        gilt(b);
        b.lathe([[0.096, 0.125], [0.096, 0.14], [0.05, 0.145]], 18);
        b.move(0, 0.14, 0, () => prism(b, 0.056, 0.27, 8, ICE, 0, 0.5));
      });
      gilt(b);
      const arm: Vec3[] = [[-0.585, 0.0, 0.06], [-0.6, 0.2, 0.05], [-0.6, 0.38, 0.05], [-0.57, 0.52, 0.07], [-0.53, 0.59, 0.09]];
      pipe(b, arm, [0.02, 0.016, 0.014, 0.013, 0.012], 6);
      const [eye, spot]: Vec3[] = [[-0.49, 0.58, 0.11], [tx - 0.012, 0.31, tz - 0.01]];
      upright(b, eye, along(eye, spot, 1), () => {
        gilt(b);
        b.lathe([[0.036, -0.012], [0.05, -0.012], [0.05, 0.012], [0.036, 0.012], [0.036, -0.012]], 16);
        b.use(AQUA, { glow: 3, vary: 0, snow: 0 }).lathe([[0, -0.018], [0.038, 0], [0, 0.018]], 14);
      });
      b.use('#f4ffff', { glow: 3, vary: 0, snow: 0 }).tube([eye, spot], [0.009, 0.004], 4);
      // La lumière ressort en arc-en-ciel sur la dalle.
      const fan = (a: number, r: number): Vec3 => [tx + 0.03 + Math.sin(a) * r, 0.0375, tz + 0.04 + Math.cos(a) * r];
      RAINBOW.forEach((color, k) => {
        const [a0, a1] = [0.28 + k * 0.135, 0.28 + (k + 1) * 0.135];
        b.use(color, { glow: 2, vary: 0, snow: 0 }).face([fan(a0, 0.07), fan(a0, 0.42), fan((a0 + a1) / 2, 0.424), fan(a1, 0.42), fan(a1, 0.07)]);
      });
      seedbed(b, 0.52, -0.33, 0.095, ROSY);
      seedbed(b, -0.55, -0.2, 0.1, LILAC);
      b.move(0, 0.06, -0.17, () => roundDoor(b, 0.12, { frame: CERAMIC, sill: HONEY, step: 0.08, deep: 0.05, leaf: porthole(b, 0.12, () => gilt(b), () => void b.use(AQUA, { glow: 3, vary: 0, snow: 0 })) }));
    },
    decor: (b) => {
      for (const [a, s] of [[2.5, 0.06], [2.9, 0.05], [-2.5, 0.06], [-2.85, 0.05]]) shrub(b, Math.sin(a) * 0.61, 0.05, Math.cos(a) * 0.61, s, 9, '#6b9f49', '#c6de84');
      for (const [x, z, s] of [[-0.58, 0.28, 0.045], [0.27, 0.52, 0.045]]) { shrub(b, x, 0.05, z, s, 9, '#6b9f49', '#c6de84'); blooms(b, 4, (k) => [x + Math.cos(k * 2.4) * s * 0.7, 0.085 + (k % 2) * 0.01, z + Math.sin(k * 2.4) * s * 0.7], 0.013, ['#ffffff', '#ffb6c9', '#ffe3a0']); }
      for (let k = 0; k < 2; k++) b.use(k % 2 ? HONEY : '#d8a76c', { vary: 0.04, snow: 0.6 }).move(0, 0.03, 0.265 + k * 0.05, () => b.box(0.3 - k * 0.04, 0.018, 0.043, { bevel: 0 }));
    },
  };
})();

/** `make:factory@<époque>` : briqueterie, tisserands, aciérie, raffinerie, cristallerie, telles que la prairie les bâtit. */
export const FACTORIES: Record<string, Craft> = {
  'make:factory@2': brickyard,
  'make:factory@3': weavers,
  'make:factory@4': steelworks,
  'make:factory@5': refinery,
  'make:factory@6': crystalworks,
};
export const MANUFACTURE: Record<string, () => MeshData> = Object.fromEntries(Object.entries(FACTORIES).map(([name, craft]) => [name, raise(craft)]));
