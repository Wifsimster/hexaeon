import { cloth, cream, CREAM, HIDE, over, pole, ROPE, TAU, team, upright, WHITE, type Spot } from './buildings.ts';
import { AQUA, bar, BRONZE, bronzeShield, CERAMIC, CHROME, GOLD, loft, MUSTARD, oblong, PATINA, prow, SHELLAC, slopes, type Flat } from './epochs.ts';
import { far } from './folk.ts';
import { STONE, WOOD, WOOD_DARK, WOOD_PALE } from './lib/assets/homes.ts';
import { lerp, type Vec3 } from './lib/engine/math.ts';
import { Builder, type MeshData } from './lib/engine/mesh.ts';
import { Rig } from './rig.ts';

/**
 * Les engins qui abattent les murs, du bronze (2) au stellaire (6), et ce qu'ils lancent.
 * Un engin regarde +z, le sens de sa marche et de son tir ; il se démonte comme un convoi (voir `rig.ts`). On le dessine prêt
 * à prendre la route : bélier au milieu de sa course, trébuchet armé, rampe couchée.
 */

const IRON = '#565a60';
const STEEL = '#8d99a3';
const BRASS = '#e3a530';
const COPPER = '#d9824a';
const GOLDEN = '#f0bd68';
const SOOT = '#3a3d42';
const LIGHT = '#6ff2ff';

const seq = (n: number): number[] => Array.from({ length: n + 1 }, (_, k) => k / n);
const both = (draw: (s: number) => void): void => { for (const s of [-1, 1]) draw(s); };
/** Le fer et l'acier prennent un reflet du ciel ; il blanchirait le bronze et le laiton, qui s'en passent. */
const metal = (b: Builder, color: string): Builder => b.use(color, { glow: 1, vary: 0.01, snow: 0.15 });
const gilt = (b: Builder, color: string): Builder => b.use(color, { vary: 0.01, snow: 0.15 });
const dyed = (b: Builder, snow = 0.3): Builder => b.use(WHITE, { tint: 1, vary: 0.01, snow });
const shine = (b: Builder, color = LIGHT): Builder => b.use(color, { glow: 2, vary: 0, snow: 0 });

// ------------------------------------------------------------ formes

/** Ce que `draw` tourne le long de y part vers l'avant, relevé de `up` radians. */
const ahead = (b: Builder, up: number, draw: () => void): void => void b.pitch(Math.PI / 2 - up, draw);
/** Une boule presque carrée : les tôles rondes. */
function pillow(b: Builder, x: number, y: number, z: number, rx: number, ry: number, rz: number, detail = 2, p = 4): void {
  b.move(x, y, z, () => b.ball(rx, ry, rz, { detail, shape: (v) => (Math.abs(v[0]) ** p + Math.abs(v[1]) ** p + Math.abs(v[2]) ** p) ** (-1 / p) }));
}
/** Une plaque découpée, dans l'épaisseur de z ; de loin, il n'en reste que les deux faces. */
function cut(b: Builder, line: readonly Flat[], depth: number): void {
  if (!far()) return void b.slab(line, depth);
  const at = (z: number): Vec3[] => line.map(([x, y]) => [x, y, z]);
  b.face(at(depth / 2)).face(at(-depth / 2).reverse());
}
const oblongOf = (w: number, h: number): Flat[] => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
type Rim = { rim: string; hub: string; spoke?: () => void; spokes?: number; sides?: number };
/** Une roue dont l'essieu suit x ; sans rais, elle est pleine. */
function wheel(b: Builder, x: number, y: number, z: number, r: number, w: number, o: Rim): void {
  const { rim, hub, spoke, spokes = 0, sides = 14 } = o;
  b.move(x, y, z, () => b.roll(Math.PI / 2, () => {
    const t = Math.max(0.016, r * 0.15);
    b.use(rim, { vary: 0.02, snow: 0.3 });
    const tyre: Flat[] = [[r - t, -w / 2], [r, -w / 2], [r, w / 2], [r - t, w / 2], [r - t, -w / 2]];
    if (spokes) b.lathe(far() ? tyre.slice(0, 4) : tyre, sides, { smooth: false });
    else b.lathe([[0, -w / 2], [r, -w / 2], [r, w / 2], [0, w / 2]], sides, { smooth: false });
    for (let k = 0; k < spokes; k++) { spoke?.(); b.turn(((k + 0.5) / spokes) * TAU, () => b.move(0, 0, r * 0.5, () => b.pitch(Math.PI / 2, () => cut(b, oblongOf(r * 0.13, r * 0.8), w * 0.55)))); }
    b.use(hub, { snow: 0.2 }).lathe([[0, -w * 0.95], [r * 0.2, -w * 0.85], [r * 0.2, w * 0.85], [0, w * 0.95]], 7, { smooth: false });
  }));
}
/** Une roue qui roule : le jeu en connaît le rayon. */
const rolling = (b: Rig, x: number, y: number, z: number, r: number, w: number, o: Rim, more?: () => void): void =>
  void b.joint('wheel', [x, y, z], () => { wheel(b, x, y, z, r, w, o); more?.(); }, r);
/** Un fanion que la marche couche vers l'arrière, sur sa hampe. */
function flag(b: Rig, [x, y, z]: Vec3, h: number, long: number, tall: number, mast: () => void): void {
  b.joint('whip', [x, y, z], () => {
    mast();
    b.tube([[x, y, z], [x, y + h, z]], [0.009, 0.006], 5);
    b.move(x, y + h, z, () => b.ball(0.012, 0.014, 0.012, { detail: 0 }));
    const sail: Spot = (u, v) => [x + Math.sin(u * 6) * 0.018 * u, y + h - 0.012 - (1 - v) * tall * (1 - u * 0.72) - u * tall * 0.2, z - u * long];
    cloth(b, sail, far() ? 2 : 4, 1, (i) => (i === 1 ? cream(b, 0.03) : team(b, 0.03)), 0.002);
  });
}

// ---------------------------------------------------- bronze : le bélier

/** La tête de bélier, le front vers +z, le cou à l'origine. */
function ramHead(b: Builder): void {
  const low = far();
  gilt(b, BRONZE).pitch(Math.PI / 2, () => b.lathe([[0.05, -0.1], [0.06, -0.09], [0.06, -0.066], [0.052, -0.055], [0.06, 0.01]], 12));
  dyed(b).pitch(Math.PI / 2, () => b.lathe([[0.054, -0.055], [0.068, -0.046], [0.068, -0.014], [0.056, -0.006]], 12));
  gilt(b, BRONZE).move(0, 0.012, 0.045, () => b.ball(0.072, 0.077, 0.075, { detail: low ? 1 : 2 }));
  // Le long museau, son chanfrein busqué, ses naseaux.
  b.tube([[0, 0.01, 0.07], [0, -0.012, 0.11], [0, -0.036, 0.138]], [0.066, 0.056, 0.049], 10);
  b.move(0, -0.039, 0.139, () => b.ball(0.0495, 0.045, 0.032, { detail: 1 }));
  gilt(b, '#dfa056').tube([[0, 0.07, 0.075], [0, 0.05, 0.11], [0, 0.012, 0.142], [0, -0.018, 0.158]], [0.022, 0.026, 0.026, 0.018], 6);
  both((s) => {
    b.use('#6b3a1a', { snow: 0 }).move(s * 0.019, -0.034, 0.166, () => b.ball(0.0095, 0.007, 0.006, { detail: 0 }));
    b.use(CREAM, { snow: 0 }).move(s * 0.052, 0.03, 0.092, () => b.ball(0.017, 0.02, 0.016, { detail: low ? 0 : 1 }));
    b.use('#2a1a14', { snow: 0 }).move(s * 0.058, 0.029, 0.102, () => b.ball(0.011, 0.014, 0.01, { detail: 0 }));
    gilt(b, BRONZE).tube([[s * 0.034, 0.045, 0.108], [s * 0.074, 0.058, 0.088]], [0.012, 0.01], 5);
    // La corne part du front, tourne derrière l'œil et revient devant.
    const n = low ? 8 : 15;
    gilt(b, GOLDEN).roll(Math.PI / 2, () => b.tube([[0.045, -s * 0.022, 0.06], ...seq(n).map((f): Vec3 => {
      const [a, r] = [1.4 + f * 7.45, lerp(0.095, 0.036, f)];
      return [Math.sin(a) * r - 0.006, -s * lerp(0.034, 0.14, f ** 0.75), 0.012 + Math.cos(a) * r];
    })], [0.026, ...seq(n).map((f) => lerp(0.037, 0.006, f ** 1.3))], 7));
  });
}
/** Des écailles arrondies, rang sur rang, sur un pan de toit. */
function scales(b: Builder, roof: Spot, rows: number, n: number, paint: (row: number, k: number) => void): void {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const quad = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([p, q]) => over(roof, p / 4, q / 3, -0.016));
    b.use('#6d4a30', { vary: 0, snow: 0 }).face(quad).face(quad.map(([x, y, z]): Vec3 => [x, y - 0.012, z]).reverse(), 0.85);
  }
  const line: Flat[] = far() ? [[0, 0.16], [0.25, 0], [0.75, 0], [1, 0.16]] : [[0, 0.42], [0.12, 0.14], [0.34, 0], [0.66, 0], [0.88, 0.14], [1, 0.42]];
  for (let row = 0; row < rows; row++) for (let k = 0; k < n + (row % 2); k++) {
    const u = (f: number): number => Math.min(1, Math.max(0, (k + 0.02 + f * 0.96 - (row % 2) / 2) / n));
    const edge = line.map(([f, v]) => over(roof, u(f), (row + v) / rows, 0.024));
    const deep = line.map(([f, v]) => over(roof, u(f), (row + v) / rows, 0.004));
    const top = Math.min(1, (row + 1.3) / rows);
    paint(row, k);
    b.face([over(roof, u(1), top, 0.004), over(roof, u(0), top, 0.004), ...edge]);
    paint(row, k);
    for (let e = 1; e < edge.length; e++) if (!far()) b.face([edge[e - 1], deep[e - 1], deep[e], edge[e]], 0.78);
  }
}
/** Le bélier couvert : un tronc suspendu sous un toit de peaux, sur quatre roues pleines. */
const ram = (): Rig => {
  const b = new Rig(5202);
  const [L, y] = [0.4, 0.29];
  const bents = [-0.4, -0.03, 0.31];
  for (const z of [0.25, -0.31]) both((s) => rolling(b, s * 0.243, 0.125, z, 0.125, 0.036, { rim: '#9a6d42', hub: BRONZE }, () => b.move(s * 0.263, 0.125, z, () => b.pitch(0.35 + z, () => {
    b.use('#6f4a2c', { snow: 0.2 });
    for (const q of [-1, 1]) b.move(0, 0, q * 0.06, () => b.box(0.005, 0.19, 0.024, { bevel: 0, middle: true }));
    gilt(b, BRONZE).move(-s * 0.001, 0, 0, () => b.box(0.005, 0.045, 0.2, { bevel: 0, middle: true }));
  }))));
  b.joint('cart', [0, 0.125, -0.03], () => {
    // Le châssis, ses essieux, la barre où l'on pousse.
    both((s) => b.use(WOOD, { vary: 0.05, snow: 0.3 }).move(s * 0.185, 0.12, -0.05, () => b.box(0.05, 0.06, 0.9, { bevel: 0.008 })));
    for (const z of [0.25, -0.31]) pole(b, [-0.27, 0.125, z], [0.27, 0.125, z], 0.018, WOOD_DARK, { around: 6, tip: 'none' });
    pole(b, [-0.3, 0.25, -0.5], [0.3, 0.25, -0.5], 0.018, WOOD_PALE, { both: true });
    both((s) => pole(b, [s * 0.185, 0.15, -0.4], [s * 0.185, 0.27, -0.53], 0.014, WOOD_DARK, { around: 5 }));
    // Trois fermes : poteaux, entrait, arbalétriers ; le faîtage dessus.
    for (const z of bents) {
      both((s) => {
        pole(b, [s * 0.185, 0.17, z], [s * 0.185, 0.53, z], 0.02, PATINA, { around: 6, tip: 'none', bend: 0.1 });
        pole(b, [s * 0.285, 0.365, z], [s * -0.02, 0.765, z], 0.017, WOOD_DARK, { around: 5, tip: 'none', bend: 0.1 });
      });
      pole(b, [-0.2, 0.5, z], [0.2, 0.5, z], 0.016, WOOD, { around: 5, both: true, bend: 0.1 });
    }
    pole(b, [0, 0.755, -0.47], [0, 0.755, 0.42], 0.022, WOOD_DARK, { around: 6, both: true, bend: 0.1 });
    // Le toit : des écailles de peau et d'osier, le collier à la couleur du joueur.
    b.move(0, 0, -0.03, () => b.turn(Math.PI / 2, () => {
      const roof = slopes(0.86, 0.66, 0.36, 0.83, 0.035, 0.02);
      for (const r of roof) {
        scales(b, r, 6, far() ? 5 : 8, (row, k) => (row === 2 || row === 3 ? team(b, 0) : row === 1 || row === 4 ? cream(b, 0) : b.use((k + row) % 3 ? HIDE[(k * 2 + row) % 4] : '#d9b271', { vary: 0.07, snow: 0.8 })));
        for (const u of [0, 1]) b.use(PATINA, { vary: 0.03, snow: 0.5 }).tube([-0.05, 0.35, 0.7, 1.02].map((v) => over(r, u, v, 0.012)), [0.02, 0.018, 0.016, 0.015], 5);
      }
      b.use(WOOD_DARK, { snow: 0.7 }).tube([[-0.45, 0.866, 0], [0, 0.836, 0], [0.45, 0.866, 0]], 0.024, 6);
      both((s) => b.move(s * 0.43, 0.855, 0, () => b.turn(s > 0 ? 0 : Math.PI, () => prow(b, 0.72))));
    }));
    // Les pignons de planches, un bouclier de bronze à chaque bout.
    both((s) => b.move(0, 0, s * 0.385 - 0.03, () => b.turn(s > 0 ? 0 : Math.PI, () => {
      b.use(PATINA, { vary: 0.03, snow: 0.3 }).slab([[-0.155, 0.585], [0.155, 0.585], [0, 0.8]], 0.018);
      b.move(0, 0.655, 0.012, () => bronzeShield(b, 0.062, far() ? 8 : 11));
    })));
    flag(b, [0, 0.85, -0.36], 0.24, 0.2, 0.12, () => b.use(WOOD_DARK, { snow: 0.3 }));
    // Le tronc et ses cordes : chacun balance à sa façon.
    b.joint('ram', [0, y, 0.02], () => {
      b.use('#8a5a38', { vary: 0.03, snow: 0.1 }).tube([[0, y, -0.5], [0, y, 0.0], [0, y, 0.34]], [0.049, 0.056, 0.055], 10);
      b.use('#e2bd8a', { snow: 0 }).move(0, y, -0.5, () => b.pitch(-Math.PI / 2, () => b.lathe([[0.047, 0], [0, 0.006]], 10)));
      gilt(b, BRONZE);
      for (const z of [-0.44, -0.06]) b.move(0, y, z, () => b.pitch(Math.PI / 2, () => b.lathe([[0.052, -0.015], [0.062, -0.012], [0.062, 0.012], [0.052, 0.015]], 10)));
      b.use(ROPE, { snow: 0.1 });
      for (const z of [0.21, -0.26]) b.move(0, y, z, () => b.pitch(Math.PI / 2, () => b.lathe([[0.054, -0.022], [0.065, 0], [0.054, 0.022]], 10)));
      b.move(0, y, 0.45, () => b.size(1.25, 1.25, 1.25, () => ramHead(b)));
    }, L);
    for (const z of [0.21, -0.26]) b.joint('rope', [0, y + L, z], () => {
      b.use(ROPE, { snow: 0.1 });
      both((s) => b.tube([[s * 0.03, y + L + 0.03, z], [s * 0.056, y, z]], 0.0085, 5));
    }, L);
  });
  return b;
};

// ----------------------------------------------- Moyen Âge : le trébuchet

/** Un boulet de pierre taillée, centré. */
function boulder(b: Builder, r: number, detail = 1): void {
  b.use('#b6ada0', { vary: 0.03, snow: 0.4 }).ball(r, r * 0.96, r, { detail, flat: true, rough: 0.035 });
}
/** Le trébuchet, armé : le bras couché vers l'arrière, la huche en l'air devant. */
const trebuchet = (): Rig => {
  const b = new Rig(5203);
  const axle: Vec3 = [0, 0.79, 0.05];
  // Le bras long descend vers l'arrière, le court monte vers l'avant, dans le même alignement.
  const [long, short, down] = [0.78, 0.22, 0.84];
  const on = (d: number): Vec3 => [0, axle[1] - Math.sin(down) * d, axle[2] - Math.cos(down) * d];
  const [tip, pin] = [on(long), on(-short)];
  const iron: Rim = { rim: '#6d4a30', hub: IRON, spoke: () => b.use('#c79a66', { vary: 0.05, snow: 0.2 }), spokes: 6, sides: 12 };
  for (const z of [0.34, -0.38]) both((s) => rolling(b, s * 0.25, 0.105, z, 0.105, 0.03, iron));
  b.joint('cart', [0, 0.105, -0.02], () => {
    const oak = (): Builder => b.use('#8d5f38', { vary: 0.06, snow: 0.4 });
    both((s) => { oak().move(s * 0.195, 0.12, -0.03, () => b.box(0.052, 0.062, 1.0, { bevel: 0.008 })); });
    for (const z of [0.34, -0.38]) pole(b, [-0.265, 0.105, z], [0.265, 0.105, z], 0.016, IRON, { around: 5, tip: 'none', bend: 0 });
    for (const z of [0.43, -0.13, -0.48]) { oak().move(0, 0.13, z, () => b.box(0.4, 0.05, 0.05, { bevel: 0.006 })); }
    // Le couloir où glisse la fronde.
    for (const x of [-0.052, 0, 0.052]) b.use(x ? '#b98b5c' : '#a5784c', { vary: 0.06, snow: 0.6 }).move(x, 0.176, -0.29, () => b.box(0.049, 0.014, 0.46, { bevel: 0 }));
    // Les deux chevalets et leurs contrefiches.
    oak().move(0, 0.135, axle[2], () => b.box(0.72, 0.048, 0.056, { bevel: 0.006 }));
    both((s) => {
      const top: Vec3 = [s * 0.152, axle[1] - 0.01, axle[2]];
      for (const z of [0.37, -0.25]) { oak(); bar(b, [s * 0.195, 0.17, z], top, 0.048, 0.048, [1, 0, 0], 0.006); }
      const mid = (f: number, z: number): Vec3 => [lerp(s * 0.195, top[0], f), lerp(0.17, top[1], f), lerp(z, top[2], f)];
      b.use(WOOD, { vary: 0.05, snow: 0.4 });
      bar(b, mid(0.42, 0.37), mid(0.42, -0.25), 0.036, 0.036, [1, 0, 0]);
      bar(b, [s * 0.34, 0.17, axle[2]], [s * 0.178, 0.6, axle[2]], 0.036, 0.036, [0, 0, 1]);
      bar(b, [s * 0.195, 0.17, axle[2]], [s * 0.16, 0.7, axle[2]], 0.03, 0.03, [0, 0, 1]);
      metal(b, IRON);
      b.move(s * 0.155, axle[1], axle[2], () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.036], [0.042, -0.034], [0.042, 0.034], [0, 0.036]], 9, { smooth: false })));
      flag(b, [s * 0.155, axle[1] + 0.03, axle[2]], 0.21, 0.19, 0.11, () => b.use(WOOD_DARK, { snow: 0.3 }));
    });
    metal(b, IRON).tube([[-0.2, axle[1], axle[2]], [0.2, axle[1], axle[2]]], 0.016, 6);
    // Le mantelet de devant, une planche sur deux à la couleur du joueur.
    b.move(0, 0.13, 0.47, () => b.pitch(-0.2, () => {
      for (let k = 0; k < 7; k++) {
        const [x, h] = [(k - 3) * 0.066, 0.235 - Math.abs(k - 3) * 0.018];
        if (k % 2) cream(b, 0); else team(b, 0);
        b.move(x, 0, 0, () => cut(b, [[-0.031, 0], [0.031, 0], [0.031, h], [0, h + 0.035], [-0.031, h]], 0.018));
      }
      metal(b, IRON);
      for (const y of [0.05, 0.15]) b.move(0, y, 0.002, () => b.box(0.46, 0.018, 0.024, { bevel: 0 }));
    }));
    // Les roues d'écureuil : on y marche pour ramener le bras.
    both((s) => {
      const [x, y, z, r, w] = [s * 0.295, 0.42, -0.3, 0.175, 0.085];
      for (const q of [-0.09, 0.09]) { oak(); bar(b, [s * 0.205, 0.17, z + q], [s * 0.205, y + 0.02, z], 0.032, 0.032, [1, 0, 0]); }
      b.joint('winch', [x, y, z], () => {
        metal(b, IRON).tube([[x - s * 0.095, y, z], [x + s * 0.06, y, z]], 0.014, 5);
        b.move(x, y, z, () => b.roll(Math.PI / 2, () => {
          for (const q of [-1, 1]) {
            const [low, top] = [(q * w) / 2 - 0.007, (q * w) / 2 + 0.007];
            const hoop: Flat[] = [[r - 0.022, low], [r, low], [r, top], [r - 0.022, top], [r - 0.022, low]];
            b.use('#a5703f', { vary: 0.03, snow: 0.4 }).lathe(far() ? hoop.slice(q > 0 ? 1 : 0, q > 0 ? 4 : 3) : hoop, 16, { smooth: false });
          }
          for (let k = 0; k < 16; k++) b.turn((k / 16) * TAU, () => b.use(k % 2 ? '#d8b07a' : '#c79a66', { vary: 0.05, snow: 0.4 }).move(0, 0, r - 0.012, () => cut(b, oblongOf(0.034, w), 0.01)));
          for (let k = 0; k < 6; k++) b.turn(((k + 0.5) / 6) * TAU, () => dyed(b).move(0, -s * w * 0.5, r * 0.46, () => b.pitch(Math.PI / 2, () => cut(b, oblongOf(0.024, r * 0.9), 0.016))));
          metal(b, IRON).move(0, -s * w * 0.5, 0, () => b.lathe([[0, -0.018], [0.036, -0.014], [0.036, 0.014], [0, 0.018]], 8));
        }));
      }, 3);
    });
    // Le bras, d'un seul fût ligaturé, et ses ferrures.
    b.joint('arm', axle, () => {
      b.use('#cf9a5e', { vary: 0.03, snow: 0.4 }).tube([-short - 0.03, -0.08, 0.1, 0.42, long].map(on), [0.037, 0.045, 0.043, 0.032, 0.02], 7);
      for (const d of far() ? [-0.12, 0.14, 0.42] : [-0.12, 0.14, 0.3, 0.46, 0.62]) upright(b, on(d), on(d + 0.1), () => b.use(d < 0.1 ? IRON : ROPE, { snow: 0.2 }).lathe([[0.03, -0.018], [0.05 - d * 0.026, -0.012], [0.05 - d * 0.026, 0.012], [0.03, 0.018]], 7));
      both((s) => metal(b, IRON).move(s * 0.045, axle[1], axle[2], () => b.roll(Math.PI / 2, () => b.lathe([[0.022, -0.014], [0.05, -0.012], [0.05, 0.012], [0.022, 0.014]], 9))));
      metal(b, IRON).tube([on(long - 0.03), tip, [0, tip[1] + 0.03, tip[2] - 0.035]], [0.02, 0.012, 0.005], 5);
      metal(b, IRON).tube([[-0.075, pin[1], pin[2]], [0.075, pin[1], pin[2]]], 0.013, 5);
      // La huche, pleine de pierres ; elle pend de sa cheville.
      b.joint('weight', pin, () => b.move(0, pin[1], pin[2], () => {
        metal(b, IRON);
        both((s) => { bar(b, [s * 0.062, 0.02, 0], [s * 0.062, -0.12, 0], 0.03, 0.012, [0, 0, 1]); });
        b.move(0, -0.285, 0, () => {
          dyed(b);
          loft(b, oblong(0.2, 0.17, 0.012), [[-0.02, 0], [0, 0.02], [0.02, 0.185], [0.008, 0.19], [0.0, 0.165]], false);
          b.use('#6b5a48', { snow: 0.3 }).move(0, 0.165, 0, () => b.box(0.2, 0.004, 0.17, { bevel: 0 }));
          b.use('#6d4a30', { snow: 0.1 }).pitch(Math.PI, () => b.box(0.16, 0.006, 0.13, { bevel: 0 }));
          for (const [q, z] of [[0, 1], [Math.PI, -1]]) b.turn(q, () => b.move(0, 0.02, 0.088, () => b.pitch(0.12, () => { b.use(CREAM, { vary: 0.01, snow: 0.2 }).slab([[-0.09, 0.055], [0, 0.02], [0.09, 0.055], [0.09, 0.1], [0, 0.065], [-0.09, 0.1]], 0.012); })));
          metal(b, IRON);
          both((s) => { for (const q of [-1, 1]) bar(b, [s * 0.083, 0, q * 0.068], [s * 0.122, 0.19, q * 0.105], 0.022, 0.022, [1, 0, 0]); });
          const rocks: Flat[] = far() ? [[-0.05, 0], [0.05, 0.01]] : [[-0.065, 0.045], [0.0, 0.05], [0.065, 0.035], [-0.05, -0.045], [0.02, -0.04], [0.075, -0.05]];
          for (const [k, [x, z]] of rocks.entries()) b.use(k % 2 ? STONE : '#a19a8e', { vary: 0.07, snow: 0.6 }).move(x, 0.185, z, () => b.ball(far() ? 0.056 : 0.04, 0.034, far() ? 0.06 : 0.04, { detail: 0, flat: true }));
        });
      }));
      // La fronde, étendue vers l'avant sous la machine, et sa pierre.
      b.joint('sling', tip, () => {
        const pouch: Vec3 = [0, 0.205, tip[2] + 0.3];
        both((s) => b.use(ROPE, { snow: 0.2 }).tube([tip, [s * 0.02, 0.2, lerp(tip[2], pouch[2], 0.5)], [s * 0.036, 0.215, pouch[2]]], 0.006, 4));
        b.use('#8a5a38', { vary: 0.03, snow: 0.2 }).move(...pouch, () => b.lathe([[0, -0.012], [0.04, -0.008], [0.05, 0.016], [0.044, 0.018], [0.03, 0.002], [0, -0.004]], 9));
        b.joint('stone', [0, pouch[1] + 0.04, pouch[2]], () => b.move(0, pouch[1] + 0.04, pouch[2], () => boulder(b, 0.05, far() ? 0 : 1)));
      });
    });
  });
  return b;
};

// ------------------------------------------- industrie : le canon à vapeur

/** Un obus, la pointe vers +z, centré. */
function shell(b: Builder, r: number, long: number): void {
  b.pitch(Math.PI / 2, () => b.move(0, -long / 2, 0, () => {
    gilt(b, BRASS).lathe([[0, 0], [r * 0.92, 0.0], [r, long * 0.04], [r, long * 0.5]], 11);
    gilt(b, COPPER).lathe([[r, long * 0.48], [r * 1.09, long * 0.5], [r * 1.09, long * 0.56], [r, long * 0.58]], 11);
    metal(b, STEEL).lathe([[r, long * 0.56], [r * 0.96, long * 0.68], [r * 0.7, long * 0.86], [r * 0.3, long * 0.97], [0, long]], 11);
  }));
}
/** Le canon à vapeur : un gros tube de laiton sur ses roues ferrées, sa petite chaudière derrière. */
const steamGun = (): Rig => {
  const b = new Rig(5204);
  const GREEN = '#2f6350';
  const spoked = (spokes: number, sides: number): Rim => ({ rim: '#4a4d52', hub: BRASS, spoke: () => dyed(b), spokes, sides });
  const [gun, up]: [Vec3, number] = [[0, 0.385, 0.1], 0.15];
  both((s) => rolling(b, s * 0.235, 0.19, 0.12, 0.19, 0.048, spoked(8, 18)));
  both((s) => rolling(b, s * 0.185, 0.1, -0.41, 0.1, 0.036, spoked(6, 12)));
  b.joint('engine', [0, 0.16, -0.08], () => {
    // L'affût : deux flasques rivés, leurs essieux, la plate-forme.
    both((s) => {
      b.use(GREEN, { vary: 0.01, snow: 0.4 }).move(s * 0.13, 0, 0, () => b.turn(-Math.PI / 2, () => b.slab([[-0.5, 0.1], [0.2, 0.1], [0.25, 0.17], [0.2, 0.36], [0.13, 0.41], [0.05, 0.41], [-0.03, 0.31], [-0.14, 0.18], [-0.5, 0.17]], 0.026)));
      gilt(b, BRASS);
      if (!far()) for (const [z, y] of [[0.2, 0.15], [0.17, 0.33], [0.0, 0.32], [-0.1, 0.17]]) b.move(s * 0.143, y, z, () => b.ball(0.011, 0.011, 0.011, { detail: 0 }));
      b.move(s * 0.146, gun[1], gun[2] - 0.01, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.016], [0.04, -0.014], [0.04, 0.014], [0, 0.016]], 10, { smooth: false })));
    });
    for (const [z, y, w] of [[0.12, 0.19, 0.25], [-0.41, 0.1, 0.2]]) b.use(SOOT, { snow: 0.1 }).tube([[-w, y, z], [w, y, z]], 0.02, 6);
    b.use(IRON, { vary: 0.02, snow: 0.5 }).move(0, 0.155, -0.36, () => b.box(0.34, 0.022, 0.32, { bevel: 0.005 }));
    // Le bouclier, percé pour le tube, bordé de clair.
    b.move(0, 0.24, 0.27, () => b.pitch(-0.24, () => {
      const pane = (line: Flat[]): void => {
        dyed(b).slab(line, 0.014);
        const [cx, cy] = line.reduce(([p, q], [x, y]) => [p + x / line.length, q + y / line.length], [0, 0]);
        b.use(CREAM, { vary: 0, snow: 0.3 });
        cut(b, line.map(([x, y]): Flat => [cx + (x - cx) * 1.09, cy + (y - cy) * 1.09]), 0.008);
      };
      both((s) => {
        const line: Flat[] = [[s * 0.092, 0], [s * 0.195, 0], [s * 0.2, 0.22], [s * 0.092, 0.22]];
        pane(s > 0 ? line : line.reverse());
        gilt(b, BRASS);
        if (!far()) for (const [x, y] of [[0.11, 0.02], [0.18, 0.02], [0.18, 0.2]]) b.move(s * x, y, 0.009, () => b.ball(0.009, 0.009, 0.006, { detail: 0 }));
      });
      pane([[-0.2, 0.235], [0.2, 0.235], [0.185, 0.29], [0.12, 0.335], [-0.12, 0.335], [-0.185, 0.29]]);
    }));
    // Le berceau et ses deux freins de recul.
    both((s) => b.move(s * 0.092, gun[1] - 0.045, gun[2], () => ahead(b, up, () => {
      metal(b, STEEL).lathe([[0, -0.12], [0.022, -0.118], [0.022, 0.08], [0, 0.082]], 8);
      if (!far()) metal(b, CHROME).lathe([[0.011, 0.08], [0.011, 0.2], [0, 0.202]], 6);
    })));
    // Le tube : culasse d'acier, volée de laiton, bouche évasée.
    b.joint('barrel', gun, () => b.move(...gun, () => ahead(b, up, () => {
      metal(b, IRON).lathe([[0, -0.2], [0.024, -0.192], [0.026, -0.175], [0.018, -0.165], [0.06, -0.155], [0.094, -0.13], [0.1, -0.1], [0.1, 0.02]], 16);
      gilt(b, BRASS).lathe([[0.1, 0.015], [0.109, 0.022], [0.109, 0.05], [0.09, 0.058], [0.084, 0.18]], 16);
      metal(b, IRON).lathe([[0.084, 0.175], [0.094, 0.18], [0.094, 0.21], [0.076, 0.216]], 16);
      gilt(b, BRASS).lathe([[0.076, 0.21], [0.066, 0.4], [0.071, 0.43], [0.094, 0.468], [0.096, 0.495], [0.086, 0.505], [0.064, 0.5]], 16);
      b.use('#1d1c20', { snow: 0, vary: 0 }).lathe([[0.064, 0.5], [0.058, 0.4], [0, 0.39]], 12);
      metal(b, IRON).lathe([[0.097, -0.09], [0.106, -0.085], [0.106, -0.06], [0.097, -0.055]], 16);
      if (far()) return;
      // La hausse et la poignée de culasse.
      gilt(b, BRASS).move(0, -0.02, -0.108, () => b.box(0.018, 0.05, 0.03, { bevel: 0, middle: true }));
      metal(b, CHROME).tube([[0.05, -0.165, 0], [0.085, -0.19, -0.02], [0.105, -0.185, -0.05]], 0.008, 5);
    })), 0.09, up);
    // La chaudière debout, à la couleur du joueur, cerclée de laiton.
    const [cx, cz] = [0, -0.355];
    b.move(cx, 0.175, cz, () => {
      b.use(SOOT, { snow: 0.2 }).lathe([[0.125, 0], [0.132, 0.01], [0.128, 0.09], [0.118, 0.1]], 16);
      dyed(b).lathe([[0.118, 0.095], [0.118, 0.31]], 16);
      gilt(b, BRASS);
      for (const y of [0.09, 0.2, 0.3]) b.move(0, y, 0, () => b.lathe([[0.116, 0], [0.127, 0.006], [0.127, 0.018], [0.116, 0.024]], 16));
      b.lathe([[0.118, 0.318], [0.106, 0.35], [0.07, 0.378], [0.042, 0.386]], 16);
      // Soupape et sifflet.
      if (!far()) {
        b.move(0.072, 0.36, 0.03, () => b.lathe([[0.014, 0], [0.014, 0.035], [0.022, 0.04], [0.02, 0.052], [0, 0.058]], 8));
        b.move(-0.07, 0.36, 0.035, () => b.lathe([[0.008, 0], [0.008, 0.03], [0.016, 0.034], [0.016, 0.07], [0, 0.076]], 8));
      }
      // La porte du foyer et le manomètre, face au mécanicien.
      b.turn(Math.PI, () => {
        metal(b, IRON).move(0, 0.055, 0.128, () => b.pitch(Math.PI / 2, () => b.lathe([[0.05, -0.01], [0.05, 0.008], [0.036, 0.012]], 10)));
        shine(b, '#ff9a3c').move(0, 0.055, 0.138, () => b.pitch(Math.PI / 2, () => b.lathe([[0.036, 0], [0, 0.002]], 10)));
        metal(b, IRON);
        for (const x of far() ? [] : [-0.018, 0, 0.018]) b.move(x, 0.055, 0.143, () => b.box(0.006, 0.064, 0.005, { bevel: 0, middle: true }));
        gilt(b, BRASS).move(0, 0.25, 0.115, () => b.pitch(Math.PI / 2, () => b.lathe([[0.046, -0.02], [0.05, 0.014], [0.044, 0.02], [0.04, 0.014]], 14)));
        b.use('#fff8e6', { snow: 0, vary: 0 }).move(0, 0.25, 0.129, () => b.pitch(Math.PI / 2, () => b.lathe([[0.041, 0], [0, 0.0005]], 14)));
        if (!far()) b.use('#e4574a', { snow: 0, vary: 0 }).move(0, 0.25, 0.1303, () => b.face([0.5, 0.75, 1, 1.25].map((a): Vec3 => [Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0]).concat([1.25, 1, 0.75, 0.5].map((a): Vec3 => [Math.cos(a) * 0.026, Math.sin(a) * 0.026, 0]))));
      });
    });
    b.joint('needle', [cx, 0.425, cz - 0.132], () => b.use('#2a2320', { snow: 0, vary: 0 }).move(cx, 0.425, cz - 0.132, () => b.turn(Math.PI, () => b.face([[-0.004, -0.01, 0], [0.004, -0.01, 0], [0.0015, 0.034, 0], [-0.0015, 0.034, 0]]))), 1.9);
    b.joint('stack', [cx, 0.55, cz], () => b.move(cx, 0.55, cz, () => {
      b.use(SOOT, { snow: 0.3 }).lathe([[0.05, 0], [0.036, 0.03], [0.036, 0.23]], 12);
      gilt(b, BRASS).move(0, 0.225, 0, () => b.lathe([[0.036, 0], [0.064, 0.032], [0.066, 0.05], [0.042, 0.054]], 12));
      gilt(b, BRASS).move(0, 0.1, 0, () => b.lathe([[0.036, 0], [0.043, 0.005], [0.036, 0.012]], 12));
      b.use('#1d1c20', { snow: 0 }).move(0, 0.272, 0, () => b.lathe([[0.046, 0], [0, 0.001]], 10));
    }), 0.28);
    // La vapeur va de la chaudière à la culasse.
    both((s) => gilt(b, COPPER).tube([[s * 0.075, 0.51, cz + 0.06], [s * 0.085, 0.555, cz + 0.12], [s * 0.1, 0.5, cz + 0.21], [s * 0.1, 0.37, cz + 0.3]], 0.0125, 6));
    // Le volant, la bielle et la tige qui entre dans son cylindre.
    const [x, y, z, arm, long] = [0.176, 0.345, -0.3, 0.022, 0.08];
    b.joint('crank', [0, y, z], () => {
      wheel(b, x - 0.028, y, z, 0.088, 0.02, { rim: IRON, hub: BRASS, spoke: () => gilt(b, BRASS), spokes: 5, sides: 14 });
      metal(b, CHROME).tube([[0.1, y, z], [x - 0.006, y, z]], 0.009, 5);
      b.move(x - 0.008, y, z + arm / 2, () => b.box(0.009, 0.02, arm + 0.018, { bevel: 0, middle: true }));
      b.tube([[x - 0.008, y, z + arm], [x + 0.01, y, z + arm]], 0.006, 5);
    });
    b.joint('rod', [x, y, z + arm], () => {
      gilt(b, BRASS).move(x, y, z + arm + long / 2, () => b.box(0.009, 0.012, long, { bevel: 0, middle: true }));
      b.move(x, y, z + arm, () => b.ball(0.013, 0.013, 0.013, { detail: 0 }));
    }, arm, long);
    b.joint('slide', [x, y, z + arm + long], () => {
      b.use(IRON, { snow: 0 }).move(x, y, z + arm + long, () => b.box(0.018, 0.024, 0.02, { bevel: 0, middle: true }));
      metal(b, CHROME).tube([[x, y, z + arm + long], [x, y, z + arm + long + 0.056]], 0.0055, 5);
    }, arm, long);
    b.move(x, y, z + arm + long + 0.028, () => b.pitch(Math.PI / 2, () => {
      b.use(GREEN, { vary: 0, snow: 0.4 }).lathe([[0, 0], [0.024, 0.001], [0.024, 0.08], [0, 0.081]], 8);
      gilt(b, BRASS);
      for (const q of far() ? [] : [0, 0.07]) b.move(0, q, 0, () => b.lathe([[0.023, 0], [0.028, 0.002], [0.028, 0.01], [0.023, 0.012]], 8));
    }));
    // Le frein : un levier à pommeau, à gauche.
    b.joint('lever', [-0.165, 0.18, -0.16], () => {
      metal(b, IRON).tube([[-0.165, 0.18, -0.16], [-0.165, 0.3, -0.185], [-0.165, 0.42, -0.215]], [0.012, 0.009, 0.008], 5);
      b.use('#e4574a', { snow: 0.1 }).move(-0.165, 0.432, -0.218, () => b.ball(0.019));
    }, 0.35);
    // Le charbon, et deux obus qui attendent.
    b.use(GREEN, { vary: 0.02, snow: 0.3 }).move(-0.15, 0.177, -0.46, () => b.box(0.07, 0.07, 0.1, { bevel: 0.006 }));
    for (let k = 0; k < (far() ? 2 : 5); k++) b.use(k % 2 ? '#33313a' : '#25242b', { vary: 0.08, snow: 0.4 }).move(-0.15 + ((k % 2) - 0.5) * 0.03, 0.25, -0.495 + k * 0.018, () => b.ball(0.022, 0.018, 0.02, { detail: 0, flat: true }));
    for (const q of far() ? [] : [0, 1]) b.move(0.15, 0.24, -0.5 + q * 0.055, () => b.pitch(-Math.PI / 2, () => shell(b, 0.023, 0.13)));
  });
  return b;
};

// -------------------------------------------- atome : le lance-missiles

/** Une fusée ventrue, le nez vers +z, le milieu à l'origine. `long` 0,42. */
function missile(b: Builder, s = 1): void {
  b.size(s, s, s, () => b.pitch(Math.PI / 2, () => b.move(0, -0.21, 0, () => {
    const n = 8;
    b.use(SOOT, { snow: 0 }).lathe(far() ? [[0, -0.004], [0.032, -0.004], [0.028, 0.03]] : [[0, 0.012], [0.024, 0.01], [0.032, -0.004], [0.028, 0.03]], n);
    dyed(b).lathe(far() ? [[0.028, 0.02], [0.0505, 0.14]] : [[0.028, 0.028], [0.044, 0.09], [0.0505, 0.14]], n);
    b.use(SHELLAC, { vary: 0, snow: 0.3 }).lathe([[0.0505, 0.14], [0.052, 0.185]], n);
    dyed(b).lathe([[0.052, 0.185], [0.0505, 0.235]], n);
    b.use(SHELLAC, { vary: 0, snow: 0.3 }).lathe([[0.0505, 0.235], [0.045, 0.285]], n);
    gilt(b, MUSTARD).lathe([[0.045, 0.285], [0.034, 0.335], ...(far() ? [] : [[0.013, 0.385] as const]), [0, 0.424]], n);
    for (let k = 0; k < 4; k++) b.turn(((k + 0.5) / 4) * TAU, () => b.use(MUSTARD, { vary: 0, snow: 0.3 }).turn(-Math.PI / 2, () => cut(b, [[0.026, 0.03], [0.07, -0.02], [0.082, -0.018], [0.082, 0.04], [0.046, 0.105]], 0.009)));
  })));
}
/** Le lance-missiles : un chenillé trapu, trois fusées couchées sur leur rampe, un radar qui tourne. */
const launcher = (): Rig => {
  const b = new Rig(5205);
  const PAINT = '#8fd0c0';
  const chrome = (): Builder => metal(b, CHROME);
  // La chenille : trois patins par demi-tour, neuf par brin droit, d'un pas égal ; elle défile sans fin.
  const [r, n, half] = [0.09, 8, 3];
  const step = (Math.PI * r) / half;
  const end = (n * step) / 2;
  const pad = (x: number): void => { b.use('#565860', { vary: 0.03, snow: 0.2 }).move(x, r - 0.007, 0, () => b.pitch(-Math.PI / 2, () => (far() ? b.face([[-0.054, -step / 4, 0.007], [0.054, -step / 4, 0.007], [0.054, step / 4, 0.007], [-0.054, step / 4, 0.007]]) : b.slab(oblongOf(0.108, step / 2), 0.014)))); };
  const TRACK = 0.215;
  b.joint('belt', [0, r, 0], () => both((s) => {
    const line = (k: number): Vec3 => { const a = ((k % 8) / 7) * Math.PI; const front = k < 8; const c = front ? a : a + Math.PI; return [0, r + Math.cos(c) * (r - 0.012), (front ? end : -end) + Math.sin(c) * (r - 0.012)]; };
    for (let k = 0; k < 16; k++) {
      const [p, q] = [line(k), line((k + 1) % 16)];
      const at = (v: Vec3, x: number, f = 1): Vec3 => [s * TRACK + x, r + (v[1] - r) * f, v[2] + (Math.abs(v[2]) > end ? (Math.sign(v[2]) * end - v[2]) * (1 - f) : 0)];
      b.use('#33343a', { vary: 0, snow: 0.2 });
      b.face([at(p, 0.05), at(q, 0.05), at(q, -0.05), at(p, -0.05)].reverse());
      if (!far()) b.face([at(p, 0.05, 0.8), at(q, 0.05, 0.8), at(q, -0.05, 0.8), at(p, -0.05, 0.8)]);
      both((e) => { const rim = [at(p, e * 0.05), at(q, e * 0.05), at(q, e * 0.05, 0.8), at(p, e * 0.05, 0.8)]; b.face(e > 0 ? rim : rim.reverse()); });
    }
  }));
  for (const way of [1, -1]) {
    // Le brin du haut avance, celui du bas recule.
    b.joint('tread', [0, r + way * r, 0], () => both((s) => { for (let k = 0; k < n; k++) b.move(0, r, way * (-end + k * step), () => b.roll(way > 0 ? 0 : Math.PI, () => pad(s * TRACK * way))); }), step, way);
    b.joint('cog', [0, r, way * end], () => both((s) => { for (let k = 0; k < half; k++) b.move(0, r, way * end, () => b.pitch((k / half) * Math.PI + (way > 0 ? 0 : Math.PI), () => pad(s * TRACK))); }), r, Math.PI / half);
  }
  const plated = (x: number, y: number, z: number, q: number, nuts: number): void => void b.joint('wheel', [x, y, z], () => b.move(x, y, z, () => b.roll(-Math.sign(x) * Math.PI / 2, () => {
    b.use(SHELLAC, { vary: 0, snow: 0.2 }).lathe(far() ? [[q, -0.04], [q, 0.036], [q * 0.62, 0.036]] : [[q * 0.96, -0.045], [q, -0.04], [q, 0.034], [q * 0.8, 0.044], [q * 0.62, 0.03]], 12);
    if (far()) return void dyed(b).lathe([[q * 0.64, 0.034], [0, 0.05]], 12);
    dyed(b).lathe([[q * 0.64, 0.03], [q * 0.4, 0.04]], 12);
    chrome().lathe([[q * 0.42, 0.036], [q * 0.3, 0.052], [0, 0.056]], 9);
    for (let k = 0; k < nuts; k++) b.turn((k / nuts) * TAU, () => b.use('#4a4d55', { snow: 0 }).move(0, 0.037, q * 0.72, () => b.box(0.012, 0.008, 0.012, { bevel: 0, middle: true })));
  })), q);
  both((s) => {
    for (const z of [-end, end]) plated(s * TRACK, r, z, 0.062, 6);
    for (const z of [-0.18, 0, 0.18]) plated(s * TRACK, 0.068, z, 0.046, 0);
  });
  b.joint('truck', [0, 0.12, 0], () => {
    // La caisse ronde, le nez, les ailes qui couvrent les chenilles.
    b.use('#4a4d55', { snow: 0.1 }).move(0, 0.07, 0, () => b.box(0.3, 0.1, 0.72, { bevel: 0.02 }));
    b.use(PAINT, { vary: 0, snow: 0.5 });
    pillow(b, 0, 0.225, 0, 0.18, 0.115, 0.455, far() ? 1 : 2, 3.4);
    // L'aile suit la chenille d'un bout à l'autre ; son bord porte la couleur du joueur.
    const R = r + 0.026;
    const path = [...[0.05, 0.5, 1].map((f): Flat => { const q = (f * Math.PI) / 2; return [r + Math.sin(q) * R, end + Math.cos(q) * R]; }), ...[1, 0.5, 0.05].map((f): Flat => { const q = (f * Math.PI) / 2; return [r + Math.sin(q) * R, -end - Math.cos(q) * R]; })];
    both((s) => {
      const across: Flat[] = [[0.145, 0.004], [0.262, 0.004], [0.281, -0.008], [0.285, -0.03]];
      const wing: Spot = (u, v) => { const [[y, z], [x, drop]] = [path[Math.round(u * 5)], across[Math.round(v * 3)]]; const f = 1 + drop / R; return [s * x, r + (y - r) * f, Math.sign(z) * (end + (Math.abs(z) - end) * f)]; };
      cloth(b, (u, v) => wing(u, s > 0 ? 1 - v : v), 5, 3, (_, j) => ((s > 0 ? 2 - j : j) === 2 ? dyed(b, 0.2) : b.use(PAINT, { vary: 0, snow: 0.5 })), 0.012);
      chrome().tube(path.map(([y, z]): Vec3 => [s * 0.27, r + (y - r) * 1.045, Math.sign(z) * (end + (Math.abs(z) - end) * 1.045)]), 0.007, 5);
    });
    // Le visage : deux phares, une calandre, un pare-chocs.
    both((s) => {
      chrome().move(s * 0.11, 0.245, 0.415, () => b.pitch(Math.PI / 2, () => b.lathe([[0.024, -0.04], [0.046, 0], [0.046, 0.016], [0.037, 0.02]], 12)));
      shine(b, '#fff2c0').move(s * 0.11, 0.245, 0.433, () => b.pitch(Math.PI / 2, () => b.lathe([[0.037, 0], [0.022, 0.012], [0, 0.016]], 10)));
    });
    chrome();
    for (let k = 0; k < 4; k++) b.move(0, 0.16 + k * 0.023, 0.452 - k * k * 0.001, () => b.box(0.115 - k * 0.012, 0.011, 0.02, { bevel: 0, middle: true }));
    b.tube([[-0.17, 0.125, 0.43], [-0.12, 0.12, 0.47], [0, 0.117, 0.482], [0.12, 0.12, 0.47], [0.17, 0.125, 0.43]], [0.012, 0.018, 0.019, 0.018, 0.012], 7);
    // La bulle du pilote.
    chrome().move(0, 0.31, 0.24, () => b.lathe([[0.112, -0.012], [0.118, 0.008], [0.103, 0.02]], 16));
    b.use('#4d8fae', { glow: 1, snow: 0.1, vary: 0 }).move(0, 0.318, 0.24, () => b.ball(0.103, 0.1, 0.103, { detail: 2 }));
    for (const a of [0, Math.PI / 2]) chrome().move(0, 0.318, 0.24, () => b.turn(a, () => b.tube(seq(8).map((f): Vec3 => [Math.cos(f * Math.PI) * 0.103, Math.sin(f * Math.PI) * 0.1, 0]), 0.006, 4)));
    // La tourelle, à la couleur du joueur.
    b.joint('turret', [0, 0.32, -0.13], () => {
      const tz = -0.13;
      chrome().move(0, 0.318, tz, () => b.lathe([[0.17, 0], [0.176, 0.008], [0.17, 0.02]], 18));
      dyed(b).move(0, 0.334, tz, () => b.lathe([[0.168, 0], [0.162, 0.035], [0.135, 0.062], [0, 0.068]], 18));
      both((s) => {
        b.use(SHELLAC, { vary: 0, snow: 0.4 }).move(s * 0.182, 0, 0, () => b.turn(-Math.PI / 2, () => b.slab([[-0.29, 0.34], [-0.01, 0.34], [-0.06, 0.41], [-0.17, 0.495], [-0.245, 0.495], [-0.29, 0.44]], 0.026)));
        chrome().move(s * 0.187, 0.46, -0.21, () => b.roll(Math.PI / 2, () => b.lathe([[0, -0.018], [0.026, -0.016], [0.026, 0.016], [0, 0.018]], 10, { smooth: false })));
      });
      // La rampe : trois rails, trois fusées.
      b.joint('rack', [0, 0.46, -0.21], () => {
        chrome().tube([[-0.19, 0.46, -0.21], [0.19, 0.46, -0.21]], 0.013, 6);
        for (const z of [-0.18, 0.1]) b.use('#4a4d55', { snow: 0.2 }).move(0, 0.455, z, () => b.box(0.34, 0.022, 0.034, { bevel: 0 }));
        const lanes = [-0.125, 0, 0.125];
        for (const x of lanes) b.use(SHELLAC, { vary: 0, snow: 0.2 }).move(x, 0.476, -0.03, () => b.box(0.04, 0.018, 0.42, { bevel: 0 }));
        // Celle du milieu part la première.
        lanes.forEach((x, k) => b.joint('rocket', [x, 0.554, -0.02], () => b.move(x, 0.554, -0.02, () => missile(b, 1.16)), 0, [1, 0, 2][k]));
      }, 0.8);
    });
    // Le radar sur son mât, derrière ; de l'autre côté, l'antenne et son fanion.
    const [rx, ry, rz] = [0.135, 0.66, -0.4];
    b.use(SHELLAC, { vary: 0, snow: 0.3 }).move(rx, 0.27, rz, () => b.lathe([[0.05, 0], [0.034, 0.04], [0.018, 0.06], [0.015, ry - 0.29]], 9));
    b.joint('radar', [rx, ry, rz], () => {
      b.move(rx, ry, rz, () => {
        chrome().lathe([[0.024, -0.022], [0.026, 0.01], [0, 0.02]], 9);
        b.move(0, 0.055, -0.02, () => b.pitch(Math.PI / 2 - 0.2, () => {
          b.use(SHELLAC, { vary: 0, snow: 0.4 }).lathe([[0, 0], [0.05, 0.014], [0.1, 0.05], [0.106, 0.052]], 14);
          dyed(b).lathe([[0.106, 0.052], [0.098, 0.058], [0.05, 0.024], [0, 0.01]], 14);
          chrome().tube([[0, 0.01, 0], [0, 0.085, 0]], 0.006, 5);
          b.use('#ff6a4a', { snow: 0, vary: 0 }).move(0, 0.09, 0, () => b.ball(0.015, 0.015, 0.015, { detail: 0 }));
        }));
      });
    });
    b.joint('blink', [0, 0.325, -0.4], () => shine(b, '#ff6a4a').move(0, 0.325, -0.4, () => b.ball(0.019, 0.019, 0.019, { detail: 1 })));
    b.use('#4a4d55', { snow: 0.2 }).move(0, 0.3, -0.4, () => b.lathe([[0.022, 0], [0.018, 0.016], [0, 0.017]], 8));
    flag(b, [-0.13, 0.29, -0.38], 0.44, 0.18, 0.1, () => b.use('#4a4d55', { snow: 0 }));
    b.joint('pipe', [-0.08, 0.19, -0.43], () => {
      chrome().tube([[-0.08, 0.19, -0.42], [-0.08, 0.19, -0.48], [-0.08, 0.27, -0.5]], [0.017, 0.018, 0.016], 7);
    }, 0.075);
  });
  return b;
};

// ------------------------------------------------- étoiles : le colosse

/** Une coque d'ellipsoïde : `u` fait le tour depuis l'avant, `v` va de l'équateur au sommet. */
const dome = ([x, y, z]: Vec3, [rx, ry, rz]: Vec3): Spot => (u, v) => {
  const [a, h] = [u * TAU, (v * Math.PI) / 2];
  return [x + Math.sin(a) * Math.cos(h) * rx, y + Math.sin(h) * ry, z + Math.cos(a) * Math.cos(h) * rz];
};
/** Le colosse : un corps rond sur quatre pattes, un œil, un long canon à prisme. */
const colossus = (): Rig => {
  const b = new Rig(5206);
  const shell = (): Builder => b.use(CERAMIC, { vary: 0.006, snow: 0.7 });
  const gold = (): Builder => gilt(b, GOLD);
  const body: Vec3 = [0, 0.67, -0.03];
  const [rx, ry, rz] = [0.262, 0.22, 0.285];
  // Il marche comme un éléphant : une patte après l'autre.
  [[-1, 1, 0.25], [1, 1, 0.75], [-1, -1, 0], [1, -1, 0.5]].forEach(([sx, sz, when]) => {
    const hip: Vec3 = [sx * 0.205, 0.57, sz * 0.18 - 0.03];
    const knee: Vec3 = [sx * 0.275, 0.34, sz * 0.215 - 0.015];
    const heel: Vec3 = [sx * 0.275, 0.085, sz * 0.215 - 0.03];
    b.joint('thigh', hip, () => {
      gold().move(...hip, () => b.ball(0.076, 0.076, 0.076, { detail: far() ? 0 : 1 }));
      upright(b, knee, hip, () => { shell().lathe([[0.036, 0.0], [0.066, 0.05], [0.092, 0.15], [0.086, 0.22], [0.04, 0.275]], 14); });
      dyed(b).move(knee[0] + sx * 0.012, knee[1] + 0.014, knee[2] + 0.03, () => b.ball(0.05, 0.062, 0.036, { detail: far() ? 0 : 1 }));
      b.joint('shin', knee, () => {
        gold().move(...knee, () => b.ball(0.046, 0.046, 0.052, { detail: 1 }));
        b.move(knee[0], 0, heel[2], () => {
          shell().lathe(far() ? [[0.05, 0.1], [0.086, 0.128], [0.052, 0.28], [0.032, 0.325]] : [[0.05, 0.1], [0.086, 0.128], [0.078, 0.19], [0.052, 0.28], [0.032, 0.325]], 14);
          shine(b).lathe(far() ? [[0.09, 0.136], [0.088, 0.156]] : [[0.0855, 0.138], [0.089, 0.146], [0.084, 0.154]], 14);
        });
        b.joint('foot', heel, () => b.move(heel[0], 0, heel[2], () => {
          if (!far()) gold().move(0, 0.085, 0, () => b.ball(0.042, 0.035, 0.042, { detail: 0 }));
          shell().lathe(far() ? [[0.096, 0], [0.11, 0.025], [0.066, 0.082], [0, 0.095]] : [[0, 0.001], [0.096, 0], [0.11, 0.02], [0.1, 0.05], [0.066, 0.082], [0.038, 0.09]], 15);
          // Trois orteils.
          for (const a of [-0.6, 0, 0.6]) dyed(b).move(Math.sin(a) * 0.094, 0.024, Math.cos(a) * 0.094, () => b.ball(0.033, 0.029, 0.031, { detail: 0 }));
        }), 0, when);
      }, 0, when);
    }, 0, when);
  });
  b.joint('trunk', [0, 0.57, -0.03], () => {
    // Le ventre de céramique, sa ceinture de laiton, la carapace en écailles.
    b.move(...body, () => {
      shell().ball(rx - 0.016, ry - 0.02, rz - 0.018, { detail: 2, under: 0.9 });
      // La ceinture s'arrête de part et d'autre de l'œil.
      const belt = (out: number): Vec3[] => seq(far() ? 12 : 20).map((f): Vec3 => { const a = lerp(0.09, 0.91, f) * TAU; return [Math.sin(a) * (rx + out), 0, Math.cos(a) * (rz + out)]; });
      gold().tube(belt(-0.012), 0.02, 5);
      shine(b).tube(belt(0.006), 0.0075, 4);
    });
    const hull = dome(body, [rx, ry, rz]);
    const lobes = 5;
    for (let k = 0; k < lobes; k++) {
      // Devant, l'écaille est plus courte : l'œil est dessous.
      const front = k === 0;
      const [m, w] = [k / lobes, 0.93 / lobes];
      const scale: Spot = (u, v) => hull(m + (u - 0.5) * w * (1 - v ** 5 * 0.2), lerp(front ? 0.56 : 0.13, 0.93, v ** 0.9));
      const nv = far() ? 2 : 4;
      cloth(b, scale, far() ? 3 : 5, nv, (_, j) => (j === 0 && !front ? shell() : dyed(b, 0.5)), 0.014);
    }
    gold().move(0, body[1] + ry - 0.02, body[2], () => b.lathe([[0.056, 0], [0.07, 0.012], [0.07, 0.03], [0.044, 0.04]], 14));
    // L'œil au fond de son orbite, un peu levé, et sa paupière.
    const eye: Vec3 = [0, 0.69, 0.185];
    const lens = (d: number, draw: () => void): void => void b.move(...eye, () => b.pitch(Math.PI / 2 - 0.12, () => b.move(0, d, 0, draw)));
    lens(0.02, () => shell().lathe([[0.125, -0.06], [0.146, 0], [0.139, 0.035], [0.116, 0.042]], 20));
    lens(0.05, () => b.use('#26343f', { glow: 1, snow: 0, vary: 0 }).lathe([[0.118, 0.01], [0.09, -0.004], [0, -0.006]], 18));
    b.joint('eye', eye, () => {
      lens(0.035, () => gold().lathe([[0.07, 0.01], [0.082, 0.02], [0.08, 0.034], [0.066, 0.04]], 16));
      lens(0.052, () => shine(b).lathe([[0.069, 0.012], [0.058, 0.036], [0.034, 0.052], [0, 0.057]], 14));
      lens(0.106, () => shine(b, '#ffffff').move(0.026, -0.008, -0.026, () => b.ball(0.018, 0.012, 0.018, { detail: 1 })));
    });
    const brow: Vec3 = [0, eye[1] + 0.004, eye[2] + 0.036];
    b.joint('lid', brow, () => {
      const cap = dome(brow, [0.112, 0.112, 0.084]);
      cloth(b, (u, v) => cap((u - 0.5) * 0.5, lerp(0.4, 0.97, v)), far() ? 4 : 8, far() ? 2 : 3, () => shell(), 0.01);
    }, 0.95);
    // Deux petites oreilles, qui remuent.
    both((s) => b.joint('ear', [s * 0.2, 0.8, 0.05], () => {
      gold().move(s * 0.2, 0.8, 0.05, () => b.ball(0.028, 0.028, 0.028, { detail: 0 }));
      shell().tube([[s * 0.2, 0.8, 0.05], [s * 0.255, 0.855, 0.02], [s * 0.29, 0.925, -0.015]], [0.02, 0.029, 0.007], 7);
      shine(b).move(s * 0.292, 0.93, -0.018, () => b.ball(0.015, 0.015, 0.015, { detail: 0 }));
    }, s, 0.3 + s * 0.17));
    // Le canon, sur le dos : la pile derrière, les anneaux, le prisme tenu par trois griffes.
    const [gun, up]: [Vec3, number] = [[0, 0.985, -0.06], 0.06];
    gold();
    both((s) => bar(b, [s * 0.06, 0.89, gun[2]], [s * 0.06, 1.005, gun[2]], 0.056, 0.018, [0, 0, 1]));
    b.joint('barrel', gun, () => b.move(...gun, () => {
      ahead(b, up, () => {
        shell().lathe([[0, -0.25], [0.044, -0.245], [0.064, -0.21], [0.066, -0.155]], 14);
        shine(b).lathe([[0.054, -0.157], [0.054, -0.098]], 14);
        gold();
        for (const y of far() ? [-0.132] : [-0.158, -0.132, -0.106]) b.move(0, y, 0, () => b.lathe([[0.054, 0], [0.068, 0.003], [0.068, 0.01], [0.054, 0.013]], 14));
        shell().lathe([[0.064, -0.098], [0.066, -0.02], [0.056, 0.09]], 14);
        dyed(b).lathe([[0.056, 0.088], [0.06, 0.092], [0.052, 0.16], [0.044, 0.162]], 14);
        shell().lathe([[0.045, 0.16], [0.034, 0.24], [0.03, 0.41], [0.036, 0.45], [0.048, 0.475], [0.04, 0.488], [0, 0.488]], 12);
        gold();
        for (const y of far() ? [0.3] : [0.22, 0.3, 0.38]) b.move(0, y, 0, () => b.lathe([[0.03, 0], [0.047, 0.004], [0.047, 0.013], [0.028, 0.017]], 12));
        for (let k = 0; k < 3; k++) b.turn((k / 3) * TAU + Math.PI, () => gold().tube([[0, 0.47, 0.04], [0, 0.52, 0.074], [0, 0.6, 0.074], [0, 0.655, 0.046]], [0.012, 0.012, 0.01, 0.004], 5));
      });
      const heart: Vec3 = [0, Math.sin(up) * 0.575, Math.cos(up) * 0.575];
      b.joint('prism', heart, () => b.move(...heart, () => ahead(b, up, () => {
        b.use('#8ff4ff', { glow: 2, snow: 0, vary: 0.11 }).lathe([[0, -0.082], [0.052, -0.016], [0.052, 0.018], [0, 0.11]], 5, { smooth: false });
      })));
    }), 0.07, up);
  });
  return b;
};

// ------------------------------------------------------ ce qu'ils lancent

const shot = (seed: number, draw: (b: Builder) => void) => (): MeshData => {
  const b = new Builder(seed);
  draw(b);
  return b.build(0);
};

/** Les projectiles, l'avant vers +z, leur milieu à l'origine. */
export const SHOTS: Record<string, () => MeshData> = {
  'shot:engine@3': shot(5213, (b) => boulder(b, 0.062)),
  'shot:engine@4': shot(5214, (b) => shell(b, 0.036, 0.17)),
  'shot:engine@5': shot(5215, (b) => {
    missile(b);
    b.move(0, 0, -0.205, () => b.pitch(-Math.PI / 2, () => {
      shine(b, '#ffe08a').lathe([[0.03, 0], [0.047, 0.035]], 8);
      shine(b, '#ff7a2c').lathe([[0.047, 0.035], [0.03, 0.12], [0, 0.23]], 8);
    }));
  }),
  'shot:engine@6': shot(5216, (b) => {
    shine(b, '#e8feff').ball(0.05, 0.05, 0.05, { detail: 1 });
    // Des prismes en couronne autour de la lumière.
    for (const [n, lean, r] of [[7, 0, 0.066], [4, 0.95, 0.06], [4, -0.95, 0.06]]) for (let k = 0; k < n; k++) b.roll(((k + (lean ? 0.5 : 0)) / n) * TAU, () => b.pitch(-lean, () => b.move(0, r, 0, () =>
      b.use(k % 2 ? LIGHT : AQUA, { glow: 2, snow: 0, vary: 0.05 }).lathe([[0, -0.012], [0.024, 0.004], [0, 0.034]], 4, { smooth: false }))));
  }),
};

/** Les engins : le jeu les remonte, et fait bouger chaque pièce. */
export const ENGINES: Record<string, () => Rig> = {
  engine2: ram,
  engine3: trebuchet,
  engine4: steamGun,
  engine5: launcher,
  engine6: colossus,
};
