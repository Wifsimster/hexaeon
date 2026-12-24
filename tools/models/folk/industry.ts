import { CREAM, DARK, LEATHER, SKIN, STILL, TEAM, ahead, belt, blade, far, round, strap, tunic, type Ring } from '../folk.ts';
import type { Vec3 } from '../lib/engine/math.ts';
import { Builder, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Les gens du siècle de la vapeur : fonte, laiton et drap. Le colon en salopette, le tirailleur en longue veste, le
 * cuirassier sa chaudière au dos. Mêmes repères que l'âge de pierre : chaque pièce a son articulation à l'origine.
 */

const STEEL = '#8b98a2';
const BRIGHT = '#c3ced4';
const PLATE = '#6b7882';
const IRON = '#41484f';
const SOOT = '#2d2a2c';
const BRASS = '#d79f38';
const GILT = '#f4cb66';
const COPPER = '#c96f3d';
const WALNUT = '#7c4a2b';
const HIDE = '#7a4b2d';
const SHIRT = '#f6ead0';
const LENS = '#2f6f74';
const GLASS = '#a9dcea';
const EMBER = '#ff9a3c';
/** Un ton plus sourd de la couleur du joueur, pour qu'un pli ou une bande se détache. */
const SHADE = '#cfc3b8';
const MATT = { vary: 0, snow: 0 } as const;

// ------------------------------------------------------- les façons

/** Tourne ce qui est dressé le long de y vers l'avant, le long de z. */
const forth = (b: Builder, draw: () => void): Builder => b.pitch(Math.PI / 2, draw);
/** Une tête de rivet, posée face à y : cinq petites faces. */
const rivet = (b: Builder, r = 0.009): void => round(5, (a) => b.face([[Math.sin(a) * r, 0, Math.cos(a) * r], [Math.sin(a + 1.2566) * r, 0, Math.cos(a + 1.2566) * r], [0, r * 0.8, 0]]));
/** Une boule tournée : une main, un pied, un pompon. */
const globe = (b: Builder, rx: number, ry: number, rz: number, sides = 9): Builder =>
  far() ? b.ball(rx * 1.08, ry * 1.08, rz * 1.08, { detail: 0 }) : b.size(rx, ry, rz, () => b.lathe([[0, -1], [0.62, -0.78], [0.98, -0.2], [0.89, 0.45], [0.5, 0.87], [0, 1]], sides));
/** L'arrondi d'une épaule, au bout d'une manche. */
const shoulder = (b: Builder, r: number): Builder => b.move(0, 0.012, 0, () => b.lathe(far() ? [[r, 0], [0, r]] : [[r, 0], [r * 0.72, r * 0.7], [0, r]], 9));
/** Une ceinture à boucle de laiton. */
function girdle(b: Builder, y: number, r: number, color: string, high = 0.034): void {
  b.use(color, STILL).move(0, y, 0, () => b.lathe([[r + 0.004, 0], [r + 0.006, high * 0.9], [r - 0.004, high]].slice(0, far() ? 2 : 3) as unknown as Ring, 14));
  b.use(BRASS, STILL).move(0, y + high / 2, r + 0.004, () => b.box(high * 1.7, high * 1.3, 0.018, { bevel: 0, middle: true }));
}
/** Des rivets en rond autour de y, tournés vers le dehors ; de loin, il n'y en a pas. */
function rivets(b: Builder, n: number, y: number, r: number, size = 0.009, from = 0, to = Math.PI * 2): void {
  if (!far()) round(n, (a) => b.turn(a, () => b.move(0, y, r, () => forth(b, () => rivet(b, size)))), from, to);
}
/** Une pièce posée sur le buste, de bas en haut : hauteur, rayon, demi-ouverture. */
function panel(b: Builder, mid: number, rows: ReadonlyArray<readonly [number, number, number]>, n = 4): void {
  const cols = far() ? Math.ceil(n / 2) : n;
  const at = ([y, r, half]: readonly [number, number, number], k: number): Vec3 => {
    const a = mid + ((k / cols) * 2 - 1) * half;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  for (let j = 1; j < rows.length; j++) for (let k = 0; k < cols; k++) b.face([at(rows[j - 1], k), at(rows[j - 1], k + 1), at(rows[j], k + 1), at(rows[j], k)]);
}
/** Une visière en croissant, qui part du bord d'une coiffe : rayon du bord, avancée, demi-ouverture, chute. */
function peak(b: Builder, r: number, reach: number, half: number, drop: number, thick = 0.012): void {
  const n = far() ? 4 : 8;
  const at = (k: number, out: number, y: number): Vec3 => {
    const u = (k / n) * 2 - 1;
    const long = r + out * reach * Math.sqrt(Math.max(0, 1 - u * u));
    return [Math.sin(u * half) * long, y - drop * out * (1 - u * u), Math.cos(u * half) * long];
  };
  for (let k = 0; k < n; k++) {
    b.face([at(k, 0, thick), at(k, 1, thick), at(k + 1, 1, thick), at(k + 1, 0, thick)], 1.05);
    b.face([at(k, 0, 0), at(k + 1, 0, 0), at(k + 1, 1, 0), at(k, 1, 0)], 0.75);
    b.face([at(k, 1, 0), at(k + 1, 1, 0), at(k + 1, 1, thick), at(k, 1, thick)], 1.12);
  }
}
/** Un cadran de laiton à fond clair, son aiguille, face à y. */
function gauge(b: Builder, r: number): void {
  b.use(BRASS, STILL).lathe(far() ? [[r, -0.012], [r, 0.012]] : [[r, -0.012], [r, 0.01], [r * 0.84, 0.015], [r * 0.8, 0.008]], 11);
  b.use('#fff8e6', MATT).lathe([[r * (far() ? 1 : 0.82), 0.009], [0, 0.01]], 11);
  if (far()) return;
  b.use('#d8452e', MATT).face([[-r * 0.1, 0.0125, r * 0.12], [r * 0.14, 0.0125, r * 0.1], [r * 0.5, 0.0125, -r * 0.52]]);
  b.use(SOOT, MATT);
  for (const a of [-2.2, -1.1, 0, 1.1, 2.2]) b.turn(a, () => b.face([[-r * 0.06, 0.0122, -r * 0.55], [r * 0.06, 0.0122, -r * 0.55], [r * 0.06, 0.0122, -r * 0.74], [-r * 0.06, 0.0122, -r * 0.74]]));
}
/** Un volant de vanne à cinq rayons, face à y. */
function valve(b: Builder, r: number, color = BRASS): void {
  const n = far() ? 7 : r > 0.05 ? 12 : 9;
  b.use(color, STILL).tube(Array.from({ length: n + 1 }, (_, k): Vec3 => [Math.sin((k / n) * Math.PI * 2) * r, 0.02, Math.cos((k / n) * Math.PI * 2) * r]), r * 0.15, 4);
  round(far() ? 3 : 5, (a) => b.tube([[0, 0.018, 0], [Math.sin(a) * r, 0.02, Math.cos(a) * r]], r * 0.11, 3));
  if (!far()) b.lathe([[r * 0.24, 0.0], [r * 0.24, 0.026], [0, 0.036]], 7);
}
/** Des lunettes rondes relevées sur le front, et leur sangle : hauteur et rayon de la coiffe à cet endroit. */
function goggles(b: Builder, y: number, r: number, frame: string, glass: string, lean = 0.3): void {
  b.use(DARK, STILL).move(0, y - 0.016, 0, () => b.lathe(far() ? [[r + 0.01, 0], [r + 0.006, 0.032]] : [[r + 0.01, 0], [r + 0.007, 0.029], [r - 0.008, 0.033]], 18));
  for (const s of [-1, 1]) {
    b.turn(s * 0.27, () => b.move(0, y, r + 0.002, () => b.pitch(-lean, () => forth(b, () => {
      b.use(frame, STILL).lathe(far() ? [[0.056, -0.02], [0.055, 0.028]] : [[0.054, -0.024], [0.054, 0.008], [0.061, 0.012], [0.06, 0.027], [0.046, 0.03], [0.044, 0.022]], 11);
      b.use(glass, MATT).lathe([[far() ? 0.055 : 0.046, 0.023], [0, 0.03]], 11);
      if (!far()) b.use('#ffffff', MATT).move(-0.014, 0.0285, -0.016, () => b.ball(0.011, 0.003, 0.007, { detail: 0 }));
    }))));
  }
  b.use(frame, STILL).move(0, y, r + 0.02, () => b.box(0.034, 0.014, 0.016, { bevel: 0, middle: true }));
}
/** La jugulaire, d'une tempe à l'autre en passant sous le menton : jamais devant la figure. */
function chinstrap(b: Builder, color: string, scales: boolean): void {
  const at = (a: number, k = 1.05): Vec3 => [Math.cos(a) * 0.225 * 0.95 * k, 0.205 - Math.sin(a) * 0.208 * 0.95 * k, 0.004 + 0.21 * 0.31 * k];
  const n = far() ? 4 : 9;
  b.use(color, STILL).tube(Array.from({ length: n + 1 }, (_, k) => at(-0.3 + (k / n) * (Math.PI + 0.6))), scales ? 0.011 : 0.009, 4);
  if (scales && !far()) for (const s of [0, 1]) for (let k = 0; k < 4; k++) {
    const p = at(s ? Math.PI + 0.2 - k * 0.2 : -0.2 + k * 0.2, 1.07);
    b.use(k % 2 ? BRASS : GILT, STILL).move(...p, () => b.ball(0.013, 0.021, 0.022, { detail: 0 }));
  }
}

// ------------------------------------------------------- le colon

/** Une salopette ronde sur une chemise claire : bavette, bretelles croisées dans le dos, foulard au cou. */
const dungarees = (v: number): MeshData => {
  const b = new Builder(1401 + v);
  b.use(SHIRT, STILL).lathe([[0.136, 0.06], [0.131, 0.14], [0.117, 0.2], [0.07, 0.245], [0, 0.255]], 16);
  // Le fond de la culotte est rond ; la seconde s'évase en jupe.
  const seat: Ring = v ? [[0, -0.06], [0.176, -0.088], [0.17, -0.03], [0.146, 0.045], [0.138, 0.08]] : [[0, -0.1], [0.08, -0.097], [0.138, -0.072], [0.164, -0.025], [0.156, 0.035], [0.14, 0.08]];
  b.use('#ffffff', TEAM).lathe(seat, 16);
  if (v) b.use(CREAM, STILL).move(0, -0.09, 0, () => b.lathe([[0.172, 0], [0.182, 0.003], [0.179, 0.018], [0.17, 0.02]], 16));
  b.use('#ffffff', TEAM);
  panel(b, 0, [[0.074, 0.143, 0.72], [0.12, 0.143, 0.6], [0.178, 0.134, 0.5]], 6);
  panel(b, Math.PI, [[0.074, 0.142, 0.78], [0.115, 0.14, 0.42]], 4);
  // Un surpiquage clair au bord de la bavette.
  b.use(v ? CREAM : SHADE, v ? STILL : TEAM);
  panel(b, 0, [[0.166, 0.139, 0.52], [0.181, 0.136, 0.51]], 6);
  for (const s of [-1, 1]) {
    b.use('#ffffff', TEAM).tube([[s * 0.068, 0.17, 0.122], [s * 0.08, 0.215, 0.08], [s * 0.08, 0.243, 0.01], [s * 0.056, 0.212, -0.09], [0, 0.145, -0.137], [s * -0.06, 0.078, -0.136]], 0.0145, 5);
    b.use(GILT, STILL).move(s * 0.064, 0.166, 0.128, () => forth(b, () => b.lathe([[0.018, 0], [0.015, 0.009], [0, 0.012]], 8)));
    if (!far()) b.turn(s * 1.2, () => { for (const y of [0.032, 0.062]) b.move(0, y, 0.15, () => forth(b, () => { b.use(GILT, STILL); rivet(b, 0.012); })); });
  }
  if (v === 0) {
    // La poche de la bavette, un mètre pliant et une clé qui en dépassent.
    b.use(SHADE, TEAM);
    panel(b, 0, [[0.088, 0.149, 0.3], [0.142, 0.146, 0.3]], 2);
    if (!far()) {
      b.use(CREAM, STILL).move(-0.02, 0.152, 0.143, () => b.roll(0.12, () => b.box(0.014, 0.05, 0.007, { bevel: 0, middle: true })));
      b.use(STEEL, STILL).move(0.016, 0.142, 0.143, () => b.roll(-0.16, () => {
        b.box(0.01, 0.04, 0.007, { bevel: 0, middle: true });
        for (const s of [-1, 1]) b.move(s * 0.009, 0.027, 0, () => b.box(0.008, 0.02, 0.008, { bevel: 0, middle: true }));
      }));
    }
    // Une grosse poche sur chaque hanche.
    b.use(SHADE, TEAM);
    for (const s of [-1, 1]) panel(b, s * 1.05, [[-0.045, 0.165, 0.26], [0.0, 0.168, 0.28], [0.03, 0.162, 0.28]], 2);
  } else {
    // Une ceinture d'outils, sa sacoche, une clé et un tournevis.
    girdle(b, 0.05, 0.146, HIDE, 0.032);
    b.turn(-0.95, () => b.move(0, 0.02, 0.168, () => b.pitch(-0.12, () => {
      b.use(LEATHER, STILL).box(0.085, 0.08, 0.036, { bevel: 0.012, middle: true });
      b.use(HIDE, STILL).move(0, 0.022, 0.008, () => b.box(0.09, 0.034, 0.034, { bevel: 0.008, middle: true }));
      if (!far()) b.use(GILT, STILL).move(0, 0.008, 0.026, () => forth(b, () => rivet(b, 0.011)));
    })));
    b.turn(0.95, () => b.move(0, 0.02, 0.16, () => b.pitch(-0.12, () => {
      b.use(LEATHER, STILL).box(0.06, 0.036, 0.024, { bevel: 0, middle: true });
      if (far()) return;
      b.use(STEEL, STILL).move(-0.012, 0, 0.004, () => b.box(0.014, 0.1, 0.01, { bevel: 0, middle: true }));
      for (const s of [-1, 1]) b.move(-0.012 + s * 0.012, 0.056, 0.004, () => b.box(0.01, 0.026, 0.012, { bevel: 0, middle: true }));
      b.use('#e0503a', STILL).move(0.016, 0.02, 0.004, () => b.lathe([[0, 0], [0.01, 0.003], [0.011, 0.036], [0, 0.042]], 6));
    })));
  }
  // Le foulard, noué devant.
  b.use(v ? '#ffffff' : '#f0c34e', v ? TEAM : STILL).move(0, 0.2, 0, () => b.lathe(far() ? [[0.118, 0], [0.1, 0.05]] : [[0.112, -0.002], [0.124, 0.014], [0.108, 0.042], [0.07, 0.05]], 14));
  b.move(0, 0.205, 0.126, () => {
    b.ball(0.022, 0.019, 0.017, { detail: 0 });
    if (!far()) for (const s of [-1, 1]) b.roll(s * 0.5, () => b.move(0, -0.055, 0.006, () => blade(b, [[-0.012, 0.022, 0.004], [0.024, 0.02, 0.006], [0.055, 0.006, 0.008]])));
  });
  b.use('#ffffff', SKIN).move(0, 0.225, 0, () => b.lathe([[0.055, 0], [0.05, 0.06], [0, 0.065]], 9));
  return b.build(0.4);
};
/** La manche de chemise retroussée au coude, l'avant-bras nu. */
const rolled = (): MeshData => {
  const b = new Builder(1405);
  b.use(SHIRT, STILL).tube([[0, 0.012, 0], [0.008, -0.045, 0], [0.01, -0.075, 0.002]], [0.045, 0.05, 0.052], 9);
  shoulder(b, 0.045);
  b.use('#fff8e6', STILL).move(0.0105, -0.098, 0.003, () => b.lathe(far() ? [[0.056, 0], [0.054, 0.032]] : [[0.036, -0.002], [0.056, 0.002], [0.056, 0.03], [0.046, 0.034]], 10));
  b.use('#ffffff', SKIN).tube([[0.01, -0.07, 0.002], [0.012, -0.15, 0.008]], [0.039, 0.036], 9);
  b.move(0.012, -0.172, 0.011, () => globe(b, 0.038, 0.041, 0.04));
  if (!far()) b.move(0, -0.163, 0.045, () => b.ball(0.014, 0.018, 0.014, { detail: 0 }));
  return b.build(0.2);
};
/** Le pantalon au revers clair, et de grosses chaussures à bout ferré. */
const clogs = (): MeshData => {
  const b = new Builder(1407);
  b.use('#ffffff', TEAM).tube([[0, 0.03, 0], [0, -0.08, 0], [0, -0.165, 0]], [0.064, 0.061, 0.06], 9);
  b.use(CREAM, STILL).move(0, -0.182, 0, () => b.lathe(far() ? [[0.067, 0], [0.065, 0.03]] : [[0.052, -0.002], [0.068, 0.002], [0.067, 0.028]], 10));
  b.use(HIDE, STILL).tube([[0, -0.17, 0], [0, -0.22, 0]], [0.054, 0.054], 8);
  b.move(0, -0.216, 0.018, () => globe(b, 0.06, 0.038, 0.084));
  b.use(STEEL, STILL).move(0, -0.217, 0.06, () => globe(b, 0.052, 0.039, 0.053));
  b.use(SOOT, STILL).move(0, -0.252, 0.022, () => b.size(1, 1, 1.42, () => b.lathe(far() ? [[0.061, 0], [0.05, 0.022]] : [[0.06, 0], [0.061, 0.013], [0.03, 0.034]], 10)));
  return b.build(0.2);
};

/** Une grosse casquette ronde à carreaux, un bouton dessus, la visière courte. */
const cap = (): MeshData => {
  const b = new Builder(1411);
  b.move(0, 0.284, -0.012, () => b.pitch(-0.2, () => {
    b.use(SHADE, TEAM).lathe([[0.24, -0.026], [0.25, -0.02], [0.25, 0.018], [0.24, 0.024]], 16);
    const rows: Ring = far() ? [[0.246, 0.012], [0.3, 0.056], [0.262, 0.122], [0.15, 0.168], [0, 0.182]] : [[0.244, 0.01], [0.288, 0.034], [0.301, 0.07], [0.274, 0.114], [0.216, 0.148], [0.135, 0.17], [0.05, 0.18]];
    const n = far() ? 12 : 24;
    // Le drap en trop s'affaisse vers l'arrière et sur le côté.
    const at = (j: number, k: number): Vec3 => {
      const a = (k / n) * Math.PI * 2;
      const [r, y] = rows[j];
      return [Math.sin(a) * r + y * 0.1, y - Math.sin(a) * r * 0.06, Math.cos(a) * r - y * 0.22];
    };
    for (let j = 1; j < rows.length; j++) {
      for (let k = 0; k < n; k++) {
        const [u, w] = far() ? [k % 2, j % 2] : [(k >> 1) % 2, j % 2];
        if (u && w && (j > 1 || far())) b.use(CREAM, STILL);
        else b.use(u || w ? '#ffffff' : '#b5a99d', TEAM);
        const quad = [at(j - 1, k), at(j - 1, k + 1), at(j, k + 1), at(j, k)];
        b.face(rows[j][0] ? quad : quad.slice(0, 3));
      }
    }
    b.use('#ffffff', TEAM).move(0.018, 0.176, -0.039, () => b.lathe([[0.056, -0.002], [0.034, 0.012], [0.024, 0.026], [0, 0.032]], 10));
    b.use(HIDE, STILL).move(0, 0.002, 0, () => peak(b, 0.24, 0.1, 1.0, -0.004, 0.016));
  }));
  return b.build(0.25);
};
/** Un fichu noué sur le dessus de la tête, des lunettes de soudeur relevées sur le front. */
const scarf = (): MeshData => {
  const b = new Builder(1412);
  b.move(0, 0.272, -0.012, () => b.pitch(-0.2, () => {
    b.use('#ffffff', TEAM).lathe(far() ? [[0.24, -0.02], [0.236, 0.06], [0.16, 0.14], [0, 0.178]] : [[0.243, -0.014], [0.246, 0.02], [0.234, 0.068], [0.2, 0.116], [0.12, 0.16], [0, 0.178]], 18);
    // L'ourlet plié.
    b.use(CREAM, STILL).move(0, -0.03, 0, () => b.lathe(far() ? [[0.247, 0], [0.249, 0.022]] : [[0.238, -0.002], [0.25, 0.006], [0.25, 0.022], [0.242, 0.027]], 16));
    goggles(b, 0.055, 0.236, BRASS, LENS, 0.42);
    // Le nœud et ses deux oreilles.
    b.use('#ffffff', TEAM).move(0, 0.172, 0.075, () => {
      globe(b, 0.045, 0.037, 0.04, 8);
      for (const s of [-1, 1]) b.roll(-s * 1.02, () => b.pitch(0.12, () => {
        b.use('#ffffff', TEAM);
        blade(b, [[0.015, 0.018, 0.014], [0.075, 0.05, 0.02], [0.125, 0.044, 0.014], [0.165, 0, 0]]);
      }));
    });
    // La pointe du fichu sur la nuque.
    b.use('#ffffff', TEAM);
    for (const s of [-1, 1]) {
      const wing: Vec3[] = [[0, -0.008, -0.256], [s * 0.15, -0.016, -0.212], [s * 0.07, -0.085, -0.25], [0, -0.15, -0.266]];
      b.face(s > 0 ? wing : [...wing].reverse(), s > 0 ? 1 : 0.94);
      if (!far()) b.face(s > 0 ? [...wing].reverse() : wing, 0.7);
    }
  }));
  return b.build(0.2);
};

/** Un seau de tôle cerclé, plein de fruits, son anse à poignée de bois. */
const pail = (): MeshData => {
  const b = new Builder(1421);
  b.move(0, -0.17, 0, () => {
    b.use(STEEL, STILL).lathe(far() ? [[0, 0], [0.066, 0], [0.095, 0.118]] : [[0, 0], [0.067, 0], [0.094, 0.112], [0.102, 0.115], [0.099, 0.124], [0.086, 0.1], [0, 0.09]], 13);
    b.use('#ffffff', TEAM).lathe([[0.079, 0.034], [0.0905, 0.08]], 13);
    round(far() ? 4 : 6, (a, k) => b.use(['#d8344a', '#f0a53a', '#d8344a', '#8fb94a'][k % 4], { vary: 0.06, snow: 0 }).move(Math.sin(a) * 0.052, 0.112 + (k % 2) * 0.012, Math.cos(a) * 0.052, () => far() ? b.ball(0.036, 0.034, 0.036, { detail: 0 }) : b.lathe([[0.03, -0.018], [0.034, 0.004], [0.02, 0.028], [0, 0.03]], 8)));
    b.use('#d8344a', { vary: 0, snow: 0 }).move(0, 0.132, 0, () => b.lathe([[0.032, -0.018], [0.036, 0.004], [0.021, 0.028], [0, 0.03]], 8));
  });
  b.use(IRON, STILL);
  if (!far()) for (const s of [-1, 1]) b.move(s * 0.098, -0.066, 0, () => b.box(0.014, 0.034, 0.026, { bevel: 0, middle: true }));
  b.tube(far() ? [[-0.1, -0.06, 0], [0, 0.02, 0], [0.1, -0.06, 0]] : [[-0.102, -0.066, 0], [-0.085, -0.015, 0], [-0.045, 0.02, 0], [0.045, 0.02, 0], [0.085, -0.015, 0], [0.102, -0.066, 0]], 0.0065, 5);
  b.use(WALNUT, STILL).tube([[-0.036, 0.02, 0], [0.036, 0.02, 0]], 0.014, 6);
  return b.build(0.2);
};

// ------------------------------------------------------- les outils

/** Un manche peint à la couleur du joueur, le bout laissé en bois. */
function painted(b: Builder, low: number, high: number, r = 0.017): void {
  b.use('#d9ab6c', STILL).tube([[0, low, 0.004], [0, low + 0.07, 0.001]], [r * 1.25, r], 7);
  b.use(CREAM, STILL).tube([[0, low + 0.066, 0.001], [0, low + 0.082, 0.001]], r * 1.12, 7);
  b.use('#ffffff', TEAM).tube([[0, low + 0.08, 0.001], [0, low + (high - low) * 0.55, -0.004], [0, high, 0]], [r, r * 0.94, r * 1.05], 7);
  if (far()) return;
  b.move(0, high, 0, () => b.lathe([[r * 1.05, 0], [0, r * 0.5]], 7));
  b.use('#d9ab6c', STILL).move(0, low, 0.004, () => b.lathe([[0, -r * 0.4], [r * 1.25, 0]], 7));
}
/** Le collier de fonte qui tient la tête, et ses deux boulons. */
function collar(b: Builder, y: number, high: number, wide = 0.05, deep = 0.056): void {
  b.use(IRON, STILL).move(0, y, 0, () => b.box(wide, high, deep, { bevel: 0.008, middle: true }));
  if (!far()) b.use(GILT, STILL);
  if (!far()) for (const s of [-1, 1]) for (const k of [-1, 1]) b.move(s * wide * 0.5, y + k * high * 0.24, 0, () => b.roll(-s * Math.PI / 2, () => rivet(b, 0.011)));
}
const axe = (): MeshData => {
  const b = new Builder(1431);
  painted(b, -0.15, 0.385);
  b.move(0, 0.315, 0, () => ahead(b, () => {
    b.use(STEEL, STILL);
    blade(b, [[-0.075, 0.036, 0.024], [-0.045, 0.036, 0.024], [0.03, 0.04, 0.022], [0.085, 0.066, 0.015]]);
    b.use(BRIGHT, STILL);
    blade(b, [[0.085, 0.066, 0.015], [0.135, 0.096, 0.006], [0.158, 0.082, 0.001], [0.17, 0.03, 0], [0.171, 0, 0]]);
    b.use(STEEL, STILL).face([[-0.036, -0.075, 0], [0, -0.075, -0.024], [0.036, -0.075, 0], [0, -0.075, 0.024]]);
  }));
  collar(b, 0.315, 0.096);
  return b.build(0);
};
const pick = (): MeshData => {
  const b = new Builder(1432);
  painted(b, -0.15, 0.395);
  const n = far() ? 4 : 8;
  // Le fer se courbe : une pointe devant, une panne derrière.
  const path = Array.from({ length: n + 1 }, (_, k): Vec3 => { const u = (k / n) * 2 - 1; return [0, 0.365 - u * u * 0.075, u * (u > 0 ? 0.235 : 0.175)]; });
  b.use(STEEL, STILL).tube(path, path.map((_, k) => 0.034 * (1 - Math.abs((k / n) * 2 - 1) ** 1.6) + 0.003), 6);
  b.use(BRIGHT, STILL).move(0, 0.297, 0.208, () => b.pitch(Math.PI / 2 + 0.6, () => b.lathe([[0.017, -0.035], [0, 0.045]], 5, { smooth: false })));
  b.move(0, 0.302, -0.165, () => b.pitch(0.86, () => b.box(0.07, 0.06, 0.014, { bevel: 0.004, middle: true })));
  collar(b, 0.362, 0.076, 0.056, 0.072);
  return b.build(0);
};
const hoe = (): MeshData => {
  const b = new Builder(1433);
  painted(b, -0.17, 0.46);
  // La lame de tôle, rivetée à un col coudé.
  b.use(IRON, STILL).tube([[0, 0.43, 0], [0, 0.458, 0.028], [0, 0.44, 0.066]], [0.024, 0.02, 0.013], 6);
  b.move(0, 0.442, 0.052, () => b.pitch(2.0, () => {
    b.use(STEEL, STILL).slab([[-0.034, -0.012], [0.034, -0.012], [0.082, 0.045], [0.086, 0.108], [-0.086, 0.108], [-0.082, 0.045]], 0.014);
    b.use(BRIGHT, STILL).slab([[-0.087, 0.106], [0.087, 0.106], [0.084, 0.138], [-0.084, 0.138]], 0.009);
    b.use(GILT, STILL);
    if (!far()) for (const s of [-1, 1]) for (const f of [-1, 1]) b.move(s * 0.024, 0.02, f * 0.007, () => b.pitch(f * Math.PI / 2, () => rivet(b, 0.01)));
  }));
  collar(b, 0.418, 0.05, 0.046, 0.05);
  return b.build(0);
};
const hammer = (): MeshData => {
  const b = new Builder(1434);
  painted(b, -0.12, 0.345);
  b.move(0, 0.275, 0, () => forth(b, () => {
    b.use(STEEL, STILL).lathe([[0, -0.112], [0.05, -0.11], [0.058, -0.1], [0.058, -0.064], [0.046, -0.054], [0.046, 0.054], [0.058, 0.064], [0.058, 0.1], [0.05, 0.11], [0, 0.112]].filter((_, k) => !far() || ![1, 8].includes(k)) as unknown as Ring, 10, { smooth: false });
    if (!far()) b.use(BRASS, STILL).lathe([[0.046, 0.046], [0.052, 0.048], [0.052, 0.056], [0.046, 0.058]], 10);
    if (!far()) b.lathe([[0.046, -0.058], [0.052, -0.056], [0.052, -0.048], [0.046, -0.046]], 10);
  }));
  collar(b, 0.275, 0.104, 0.088, 0.066);
  return b.build(0);
};

// ------------------------------------------------------- le tirailleur

/** Deux rangs de boutons de laiton. */
function buttons(b: Builder, rows: ReadonlyArray<readonly [number, number, number]>): void {
  b.use(GILT, STILL);
  for (const [y, r, a] of rows) for (const s of [-1, 1]) b.turn(s * a, () => b.move(0, y, r, () => far() ? b.face([[-0.012, -0.012, 0.004], [0.012, -0.012, 0.004], [0.012, 0.012, 0.004], [-0.012, 0.012, 0.004]]) : forth(b, () => b.lathe([[0.0125, 0], [0, 0.011]], 8))));
}
/** La longue veste croisée : baudriers et épaulettes, ou pèlerine et ceinture de cartouches. */
const coat = (v: number): MeshData => {
  const b = new Builder(1441 + v);
  tunic(b, [[0.165, -0.112], [0.14, -0.03], [0.116, 0.06], [0.122, 0.14], [0.111, 0.2], [0.07, 0.245]]);
  // Les pans se retroussent devant sur leur doublure claire.
  b.use(CREAM, STILL);
  for (const s of [-1, 1]) {
    const at = (a: number, y: number, r: number): Vec3 => [Math.sin(s * a) * r, y, Math.cos(a) * r];
    const [foot, side, fold] = [at(0.05, -0.112, 0.172), at(0.42, -0.112, 0.172), at(0.4, -0.046, 0.154)];
    for (const flap of [[foot, side, fold, at(0.05, 0.03, 0.131)], [side, at(0.78, -0.112, 0.172), fold]]) b.face(s > 0 ? flap : flap.reverse());
  }
  b.use(DARK, STILL);
  panel(b, 0, [[-0.113, 0.1725, 0.07], [0.03, 0.1315, 0.02]], 1);
  // Le plastron, passepoilé de clair.
  if (!far()) b.use(CREAM, STILL);
  if (!far()) panel(b, 0, [[0.06, 0.1225, 0.5], [0.14, 0.1285, 0.62], [0.205, 0.114, 0.7]], 6);
  b.use(SHADE, TEAM);
  panel(b, 0, [[0.06, 0.1255, 0.42], [0.14, 0.1315, 0.54], [0.204, 0.117, 0.62]], 6);
  b.use(SHADE, TEAM).move(0, 0.208, 0, () => b.lathe(far() ? [[0.1, 0], [0.084, 0.046]] : [[0.102, 0], [0.092, 0.045], [0.07, 0.046]], 12));
  if (!far()) b.use(CREAM, STILL).move(0, 0.206, 0, () => b.lathe([[0.108, 0.002], [0.1, 0.012]], 12));
  if (v === 0) {
    buttons(b, far() ? [[0.09, 0.13, 0.4], [0.16, 0.13, 0.46]] : [[0.078, 0.1275, 0.34], [0.112, 0.13, 0.38], [0.146, 0.131, 0.43], [0.18, 0.1245, 0.47]]);
    belt(b, 0.04, 0.123, CREAM, 0.026);
    strap(b, 0.136, '#fff6e0', 1);
    strap(b, 0.136, '#fff6e0', -1);
    b.use(BRASS, STILL).move(0, 0.115, 0.136, () => forth(b, () => b.lathe(far() ? [[0.03, 0.006], [0, 0.016]] : [[0.032, 0], [0.031, 0.01], [0.02, 0.011], [0, 0.018]], 11)));
    // Les épaulettes, à franges de laiton.
    for (const s of [-1, 1]) b.move(s * 0.132, 0.236, 0, () => b.roll(-s * 0.42, () => {
      b.use('#ffffff', TEAM).lathe([[0.05, 0.002], [0.044, 0.02], [0, 0.028]], 12);
      b.use(GILT, STILL).lathe(far() ? [[0.057, -0.022], [0.05, 0.006]] : [[0.058, -0.002], [0.057, 0.008], [0.046, 0.012]], 12);
      if (!far()) b.use(BRASS, STILL).lathe([[0.057, -0.026], [0.054, 0]], 12, { smooth: false });
    }));
  } else {
    // La pèlerine, bordée de clair et boutonnée.
    b.use('#ffffff', TEAM).lathe([[0.15, 0.088], [0.171, 0.09], [0.165, 0.14], [0.14, 0.195], [0.1, 0.234], [0.07, 0.25]], 16);
    b.use(CREAM, STILL).move(0, 0.084, 0, () => b.lathe(far() ? [[0.174, 0], [0.173, 0.018]] : [[0.166, -0.001], [0.176, 0.004], [0.173, 0.02]], 16));
    buttons(b, far() ? [[0.13, 0.167, 0.26]] : [[0.122, 0.168, 0.24], [0.156, 0.159, 0.26], [0.188, 0.144, 0.29]]);
    if (!far()) b.use(CREAM, STILL).tube([[0, 0.1, 0.171], [0, 0.145, 0.164], [0, 0.198, 0.139]], 0.005, 4);
    girdle(b, 0.03, 0.126, HIDE, 0.036);
    // Des cartouches tout autour de la ceinture.
    if (!far()) round(12, (a, k) => b.use(k % 2 ? GILT : BRASS, STILL).turn(a, () => b.move(0, 0.022, 0.133, () => b.lathe([[0.0115, 0], [0.0115, 0.036], [0, 0.056]], 5))), 0.35, Math.PI * 2 - 0.12);
  }
  return b.build(0.35);
};
/** La manche de drap et son parement clair, boutonné. */
const cuffed = (): MeshData => {
  const b = new Builder(1445);
  b.use('#ffffff', TEAM).tube([[0, 0.012, 0], [0.01, -0.07, 0], [0.012, -0.115, 0.005]], [0.044, 0.043, 0.045], 9);
  shoulder(b, 0.044);
  b.use(CREAM, STILL).move(0.012, -0.15, 0.007, () => b.lathe(far() ? [[0.05, 0], [0.053, 0.042]] : [[0.036, 0], [0.049, 0.002], [0.055, 0.04], [0.042, 0.044]], 10));
  if (!far()) b.use(GILT, STILL).move(0.064, -0.128, 0.008, () => b.ball(0.007, 0.011, 0.011, { detail: 0 }));
  b.use('#ffffff', SKIN).move(0.012, -0.172, 0.011, () => globe(b, 0.038, 0.041, 0.04));
  if (!far()) b.move(0, -0.163, 0.045, () => b.ball(0.014, 0.018, 0.014, { detail: 0 }));
  return b.build(0.2);
};
/** Un pantalon clair dans de hautes guêtres sombres à boutons. */
const gaiters = (): MeshData => {
  const b = new Builder(1447);
  b.use('#eadcbb', STILL).tube([[0, 0.03, 0], [0, -0.09, 0], [0, -0.13, 0]], [0.058, 0.051, 0.049], 9);
  b.use(IRON, STILL).lathe([[0.064, -0.228], [0.05, -0.17], [0.054, -0.108], [0.046, -0.102]], 10);
  b.use(GILT, STILL);
  if (!far()) for (const y of [-0.128, -0.154, -0.18]) b.turn(0.4, () => b.move(0, y, 0.052, () => forth(b, () => rivet(b, 0.01))));
  if (!far()) b.use(CREAM, STILL).lathe([[0.056, -0.114], [0.058, -0.101], [0.05, -0.099]], 10);
  b.use('#3b2a22', STILL).move(0, -0.217, 0.022, () => globe(b, 0.055, 0.036, 0.086));
  return b.build(0.2);
};

/** Un haut shako tronconique : pompon, plaque et tresse de laiton, jugulaire d'écailles. */
const shako = (): MeshData => {
  const b = new Builder(1451);
  b.move(0, 0.274, -0.014, () => b.pitch(-0.17, () => {
    b.use('#ffffff', TEAM).lathe([[0.25, 0.02], [0.2, 0.235]], 18);
    b.use(SOOT, STILL).lathe(far() ? [[0.257, -0.012], [0.252, 0.034]] : [[0.256, -0.012], [0.254, 0.032], [0.244, 0.036]], 18);
    b.use(GILT, STILL).move(0, 0.222, 0, () => b.lathe(far() ? [[0.21, 0], [0.216, 0.034]] : [[0.203, -0.003], [0.213, 0.002], [0.217, 0.03], [0.202, 0.034]], 18));
    b.use(SHADE, TEAM).lathe([[0.206, 0.25], [0, 0.262]], 18);
    // La tresse qui pend d'un côté à l'autre.
    const sag = (a: number, low: number): Vec3 => { const y = 0.205 - low * Math.cos((a / 1.25) * Math.PI / 2); const r = 0.257 - y * 0.232; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
    const n = far() ? 4 : 9;
    b.use(CREAM, STILL);
    for (const low of far() ? [0.13] : [0.11, 0.14]) b.tube(Array.from({ length: n + 1 }, (_, k) => sag(((k / n) * 2 - 1) * 1.25, low)), 0.009, 4);
    if (!far()) for (const s of [-1, 1]) b.move(...sag(s * 1.25, 0), () => b.lathe([[0.017, -0.066], [0.009, -0.014], [0.02, 0.0], [0, 0.018]], 5));
    // Une plaque ronde et rayonnante, sans emblème.
    b.move(0, 0.115, 0.232, () => b.pitch(-0.23, () => forth(b, () => {
      if (!far()) round(12, (a) => b.use(BRASS, STILL).turn(a, () => b.face([[-0.019, 0.004, 0.034], [0, 0.004, 0.07], [0.019, 0.004, 0.034]])));
      b.use(GILT, STILL).lathe(far() ? [[0.05, 0], [0, 0.016]] : [[0.045, -0.002], [0.042, 0.011], [0.028, 0.009], [0, 0.02]], 11);
    })));
    b.use(SOOT, STILL).move(0, -0.008, 0, () => peak(b, 0.246, 0.06, 0.95, 0.004));
    // Le pompon, sur sa petite tige.
    b.use(GILT, STILL).move(0, 0.24, 0.186, () => b.lathe([[0.022, 0], [0.026, 0.026]], 7));
    b.use('#fff6e0', { vary: 0.02, snow: 0.1 }).move(0, 0.305, 0.186, () => globe(b, 0.054, 0.054, 0.054, 11));
  }));
  chinstrap(b, HIDE, true);
  return b.build(0.25);
};
/** Un képi mou, son couvre-nuque au vent, des lunettes de cuivre relevées. */
const kepi = (): MeshData => {
  const b = new Builder(1452);
  b.move(0, 0.274, -0.014, () => b.pitch(-0.18, () => {
    // Le dessus penche vers l'avant ; un fond droit ferme le jour qu'il laisse derrière.
    b.use('#ffffff', TEAM).within([1, 0, 0, 0, 0, 1, -0.16, 0.012, 0, 0.12, 1, 0], () => {
      b.lathe(far() ? [[0.248, 0], [0.19, 0.142]] : [[0.248, 0], [0.238, 0.07], [0.19, 0.138]], 18);
      b.use(CREAM, STILL).move(0, 0.132, 0, () => b.lathe(far() ? [[0.199, 0], [0.19, 0.014]] : [[0.19, -0.003], [0.201, 0.003], [0.198, 0.013], [0.182, 0.016]], 18));
      b.use(SHADE, TEAM).lathe([[0.188, 0.142], [0, 0.15]], 18);
      if (!far()) b.use(GILT, STILL).move(0, 0.149, 0, () => b.lathe([[0.024, -0.002], [0.017, 0.011], [0, 0.015]], 9));
      if (!far()) for (const s of [-1, 1]) for (const a of [1.25, 2.5]) b.use(CREAM, STILL).tube([[Math.sin(s * a) * 0.25, 0.01 - Math.cos(a) * 0.03, Math.cos(a) * 0.25], [Math.sin(s * a) * 0.24, 0.07, Math.cos(a) * 0.24], [Math.sin(s * a) * 0.194, 0.135, Math.cos(a) * 0.194]], 0.0065, 3);
    });
    b.use('#ffffff', TEAM).lathe([[0.2455, -0.012], [0.2455, 0.058]], 18);
    b.use(HIDE, STILL).lathe(far() ? [[0.257, -0.014], [0.254, 0.02]] : [[0.257, -0.014], [0.256, 0.016], [0.246, 0.02]], 18);
    goggles(b, 0.064, 0.244, COPPER, '#f3b65a', 0.32);
    b.use(SOOT, STILL).move(0, -0.008, 0, () => peak(b, 0.246, 0.062, 0.95, 0.002));
  }));
  // Le couvre-nuque descend derrière les oreilles, en plis.
  const cols = far() ? 6 : 14;
  const rows = far() ? 1 : 3;
  const at = (i: number, j: number, lift: number): Vec3 => {
    const a = 1.72 + (i / cols) * (Math.PI * 2 - 3.44);
    const v = j / rows;
    const r = 0.25 + lift + 0.038 * v + (i % 2 ? 0.011 : -0.009) * v;
    return [Math.sin(a) * r, 0.274 + Math.cos(a) * 0.05 - v * (0.2 - 0.03 * Math.cos(a * 2)), -0.018 + Math.cos(a) * r];
  };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const quad = (lift: number): Vec3[] => [at(i, j + 1, lift), at(i + 1, j + 1, lift), at(i + 1, j, lift), at(i, j, lift)];
    const hem = j === rows - 1 && !far();
    b.use(hem ? '#ffffff' : '#fff6e0', hem ? TEAM : STILL).face(quad(0.004), i % 2 ? 1 : 0.94);
    b.face(quad(-0.003).reverse(), 0.72);
  }
  chinstrap(b, HIDE, false);
  return b.build(0.25);
};

/** Le fusil : crosse de noyer, bagues et culasse de laiton, une lunette de cuivre, une courte baïonnette. */
const rifle = (): MeshData => {
  const b = new Builder(1461);
  const along = (x: number, y: number, z: number, profile: Ring, sides: number): Builder => b.move(x, y, z, () => forth(b, () => b.lathe(profile, sides)));
  b.turn(-Math.PI / 2, () => {
    b.use(WALNUT, STILL).slab([[-0.15, -0.088], [-0.035, -0.032], [-0.03, 0.018], [-0.148, 0.006]], 0.042);
    b.use(BRASS, STILL).slab([[-0.16, -0.092], [-0.148, -0.09], [-0.146, 0.01], [-0.16, 0.009]], 0.046);
  });
  b.use(WALNUT, STILL).tube([[0, -0.008, -0.06], [0, 0.004, 0.0], [0, 0.006, 0.12], [0, 0.012, 0.235]], [0.024, 0.023, 0.03, 0.021], 7);
  // La culasse, sa plaque et le pontet.
  b.use(BRASS, STILL).move(0, 0.024, 0.045, () => b.box(0.05, 0.05, 0.085, { bevel: 0.009, middle: true }));
  if (!far()) {
    b.tube([[0, -0.012, 0.075], [0, -0.042, 0.06], [0, -0.044, 0.025], [0, -0.012, 0.01]], 0.005, 4);
    for (const s of [-1, 1]) b.use(GILT, STILL).move(s * 0.025, 0.026, 0.045, () => b.roll(-s * Math.PI / 2, () => b.lathe([[0.018, 0], [0, 0.01]], 8)));
    b.use(STEEL, STILL).tube([[0, 0.03, 0.002], [0, 0.058, -0.014], [0, 0.064, -0.03]], [0.009, 0.008, 0.005], 5);
  }
  b.use(PLATE, STILL);
  along(0, 0.032, 0, [[0.02, 0.06], [0.016, 0.33]], 8);
  b.use(SOOT, STILL);
  if (!far()) along(0, 0.032, 0, [[0.014, 0.334], [0, 0.335]], 8);
  b.use(GILT, STILL);
  along(0, 0.032, 0, far() ? [[0.022, 0.31], [0.022, 0.335]] : [[0.021, 0.306], [0.023, 0.332], [0.012, 0.335]], 8);
  for (const z of far() ? [0.2] : [0.13, 0.215]) along(0, 0.017, z, far() ? [[0.036, 0], [0.034, 0.016]] : [[0.036, 0], [0.034, 0.016], [0.014, 0.018]], 8);
  // La lunette, sur ses deux pattes.
  b.use(COPPER, STILL);
  along(0, 0.082, 0, far() ? [[0.018, 0], [0.02, 0.14], [0, 0.141]] : [[0, 0], [0.019, 0], [0.013, 0.028], [0.013, 0.1], [0.022, 0.118], [0.022, 0.142]], 8);
  if (!far()) {
    b.use(GLASS, MATT);
    along(0, 0.082, 0, [[0.018, 0.137], [0, 0.14]], 8);
    b.use(IRON, STILL);
    for (const z of [0.045, 0.09]) b.move(0, 0.06, z, () => b.box(0.01, 0.028, 0.012, { bevel: 0, middle: true }));
    // La bretelle, à la couleur du joueur.
    b.use('#ffffff', TEAM).tube([[0, -0.05, -0.125], [0, -0.085, -0.04], [0, -0.085, 0.07], [0, -0.05, 0.16], [0, 0.0, 0.215]], 0.0075, 4);
  }
  b.use(BRIGHT, STILL).move(0, 0.004, 0, () => ahead(b, () => blade(b, [[0.225, 0.011, 0.009], [0.29, 0.013, 0.007], [0.35, 0.014, 0.005], [0.385, 0, 0]])));
  return b.build(0);
};
/** Le sac carré, la couverture roulée dessus, la gourde au côté. */
const knapsack = (): MeshData => {
  const b = new Builder(1462);
  b.move(0, -0.045, -0.045, () => {
    b.use('#a8733f', STILL).box(0.2, 0.165, 0.085, { bevel: 0.012, middle: true });
    // Le rabat, à la couleur du joueur, et ses deux courroies.
    b.use('#ffffff', TEAM).move(0, 0.03, -0.012, () => b.box(0.21, 0.115, 0.085, { bevel: 0.012, middle: true }));
    for (const s of [-1, 1]) {
      b.use(DARK, STILL).move(s * 0.058, 0.005, -0.014, () => b.box(0.02, 0.172, 0.09, { bevel: 0, middle: true }));
      if (!far()) b.use(GILT, STILL).move(s * 0.058, -0.04, -0.06, () => b.box(0.028, 0.022, 0.01, { bevel: 0, middle: true }));
    }
  });
  // La couverture : un rouleau clair, rayé.
  b.move(0, 0.078, -0.052, () => b.roll(Math.PI / 2, () => {
    b.use('#efdfbd', STILL).lathe([[0, -0.128], [0.044, -0.126], [0.044, 0.126], [0, 0.128]], 11);
    for (const s of [-1, 1]) {
      b.use('#ffffff', TEAM).lathe(s > 0 ? [[0.045, 0.092], [0.0455, 0.112]] : [[0.0455, -0.112], [0.045, -0.092]], 11);
      b.use(DARK, STILL).move(0, s * 0.058, 0, () => b.lathe(far() ? [[0.048, -0.009], [0.048, 0.009]] : [[0.0485, -0.009], [0.0485, 0.009], [0.043, 0.01]], 11));
      if (!far()) b.use('#b99d6c', STILL).move(0, s * 0.1285, 0, () => b.lathe(s > 0 ? [[0.028, 0], [0.02, 0.002]] : [[0.02, -0.002], [0.028, 0]], 9));
    }
  }));
  // La gourde de fer-blanc pend de travers.
  b.move(0.122, -0.09, -0.05, () => b.turn(Math.PI - 0.7, () => b.roll(0.18, () => {
    b.use(STEEL, STILL).move(0, 0, 0, () => forth(b, () => b.lathe([[0.04, -0.02], [0.054, 0], [0.042, 0.02], [0, 0.027]], 11)));
    if (!far()) b.use(BRASS, STILL).move(0, 0, 0.024, () => forth(b, () => b.lathe([[0.022, -0.002], [0, 0.007]], 9)));
    b.use(WALNUT, STILL).move(0, 0.05, 0, () => b.lathe([[0.014, 0], [0.013, 0.02], [0, 0.024]], 7));
  })));
  return b.build(0.2);
};
/** Une balle de cuivre et sa fine traînée claire, en trois filets. */
const bullet = (): MeshData => {
  const b = new Builder(1463);
  b.move(0, 0.26, 0, () => {
    b.use(COPPER, STILL).lathe([[0, 0], [0.045, 0], [0.045, 0.07], [0.033, 0.125], [0, 0.2]], 10);
    b.use(GILT, STILL).lathe([[0.048, 0.012], [0.048, 0.03]], 10);
  });
  b.use('#fff3cf', { ...MATT, glow: 2 }).lathe([[0, -0.44], [0.009, -0.16], [0.02, 0.255]], 5);
  round(far() ? 2 : 3, (a, k) => b.tube([[Math.sin(a) * 0.036, 0.235, Math.cos(a) * 0.036], [Math.sin(a) * 0.044, 0.08 - k * 0.05, Math.cos(a) * 0.044], [Math.sin(a) * 0.03, -0.12 - k * 0.08, Math.cos(a) * 0.03]], [0.004, 0.0085, 0.001], 3), 0.4, Math.PI * 2 + 0.4);
  return b.build(0);
};

// ------------------------------------------------------- le cuirassier

/** Une large épaulière de tôle : une lame qui dépasse, un bord de laiton, un dôme teint et riveté. */
function pauldron(b: Builder, s: number, v: number): void {
  b.move(s * 0.172, 0.194, 0, () => b.roll(-s * 0.5, () => {
    if (!far()) b.use(PLATE, STILL).lathe([[0.097, -0.062], [0.09, -0.026]], 12);
    b.use(BRASS, STILL).lathe(far() ? [[0.1, -0.03], [0.095, -0.006]] : [[0.1, -0.033], [0.099, -0.014], [0.09, -0.01]], 12);
    if (v === 0) {
      b.use('#ffffff', TEAM).lathe(far() ? [[0.093, -0.014], [0.07, 0.04], [0, 0.066]] : [[0.092, -0.014], [0.088, 0.016], [0.06, 0.05], [0, 0.066]], 12);
      b.use(STEEL, STILL);
      rivets(b, 7, 0.0, 0.091, 0.012);
    } else {
      // Deux tôles qui se recouvrent, celle du dessus teinte.
      b.use(STEEL, STILL).lathe([[0.093, -0.014], [0.084, 0.022]], 12);
      b.use('#ffffff', TEAM).lathe(far() ? [[0.082, 0.014], [0.056, 0.052], [0, 0.068]] : [[0.085, 0.014], [0.078, 0.038], [0.05, 0.058], [0, 0.068]], 12);
      b.use(GILT, STILL);
      rivets(b, 7, 0.002, 0.09, 0.011);
    }
    if (!far()) b.use(GILT, STILL).move(0, 0.06, 0, () => b.lathe([[0.024, 0], [0.018, 0.016], [0, 0.02]], 7));
  }));
}
/** Le cuirassier : plastron bombé et riveté sur une jupe teinte, tassettes de tôle ; ou caisse cerclée et tuyaux. */
const cuirass = (v: number): MeshData => {
  const b = new Builder(1471 + v);
  b.size(1.1, 1, 0.98, () => {
    b.use('#ffffff', TEAM).lathe([[0, -0.05], [0.184, -0.075], [0.146, 0.05]], 16);
    b.use(CREAM, STILL).move(0, -0.077, 0, () => b.lathe(far() ? [[0.191, 0], [0.187, 0.02]] : [[0.18, 0], [0.191, 0.003], [0.187, 0.02]], 16));
    // Les tassettes laissent voir la jupe entre elles.
    round(far() ? 5 : 7, (a) => b.turn(a, () => b.move(0, 0.045, 0.149, () => b.pitch(-0.335, () => {
      b.use(v ? PLATE : STEEL, STILL);
      if (far()) return void b.face([[-0.042, -0.08, 0.012], [0.042, -0.08, 0.012], [0.036, 0, 0.012], [-0.036, 0, 0.012]]);
      b.move(0, 0, 0.007, () => b.slab([[-0.037, 0.005], [-0.043, -0.066], [0, -0.09], [0.043, -0.066], [0.037, 0.005]], 0.013));
      b.use(GILT, STILL).move(0, -0.056, 0.0135, () => forth(b, () => rivet(b, 0.012)));
    }))), Math.PI / 7, Math.PI * (2 + 1 / 7));
    if (v === 0) {
      b.use(STEEL, STILL).lathe(far() ? [[0.152, 0.052], [0.173, 0.13], [0.112, 0.228]] : [[0.152, 0.052], [0.167, 0.085], [0.173, 0.135], [0.158, 0.188], [0.1, 0.234]], 16);
      // L'arête du plastron, et ses rivets.
      if (!far()) b.use(BRIGHT, STILL).tube([[0, 0.07, 0.157], [0, 0.1, 0.168], [0, 0.145, 0.17], [0, 0.222, 0.117]], 0.0075, 5);
      b.use(GILT, STILL);
      for (const y of [0.086, 0.17]) rivets(b, 6, y, 0.166, 0.013, -0.95, 1.33);
      // Les bretelles de la chaudière.
      b.use(HIDE, STILL);
      if (!far()) for (const s of [-1, 1]) b.tube([[s * 0.1, 0.06, 0.13], [s * 0.1, 0.13, 0.146], [s * 0.098, 0.195, 0.115], [s * 0.095, 0.232, 0.03], [s * 0.095, 0.2, -0.105]], 0.0145, 4);
    } else {
      // Une vraie caisse de machine, cerclée comme un tonneau.
      b.use(PLATE, STILL).lathe(far() ? [[0.152, 0.052], [0.172, 0.12], [0.1, 0.23]] : [[0.152, 0.052], [0.171, 0.09], [0.168, 0.17], [0.1, 0.23]], 16);
      if (!far()) for (const y of [0.068, 0.164]) b.use(BRASS, STILL).move(0, y, 0, () => b.lathe([[0.176, 0], [0.177, 0.017], [0.166, 0.02]], 16));
      // Un volant sur la poitrine, et deux tuyaux qui filent vers la chaudière.
      if (!far()) b.move(0, 0.127, 0.168, () => forth(b, () => valve(b, 0.037, GILT)));
      b.use(COPPER, STILL);
      for (const s of [-1, 1]) b.tube(far() ? [[s * 0.09, 0.13, 0.146], [s * 0.09, 0.25, 0.03], [s * 0.07, 0.17, -0.165]] : [[s * 0.085, 0.105, 0.155], [s * 0.093, 0.185, 0.142], [s * 0.095, 0.25, 0.035], [s * 0.085, 0.225, -0.09], [s * 0.07, 0.165, -0.165]], 0.0165, 5);
    }
    girdle(b, 0.03, 0.151, HIDE, 0.036);
  });
  // Le gorgerin.
  b.use(v ? BRASS : STEEL, STILL).move(0, 0.212, 0, () => b.lathe(far() ? [[0.128, 0], [0.108, 0.036]] : [[0.13, 0], [0.114, 0.035], [0.098, 0.034]], 14));
  for (const s of [-1, 1]) pauldron(b, s, v);
  return b.build(0.35);
};
/** Une manche teinte, une cubitière, et le gant de cuir à large manchette. */
const gauntlet = (): MeshData => {
  const b = new Builder(1475);
  b.use('#ffffff', TEAM).tube([[0, 0.012, 0], [0.008, -0.05, 0], [0.011, -0.1, 0.004]], [0.045, 0.047, 0.043], 9);
  b.use(STEEL, STILL).move(0.0095, -0.082, 0.002, () => b.lathe(far() ? [[0.05, 0], [0.05, 0.022]] : [[0.052, -0.001], [0.053, 0.02], [0.045, 0.024]], 9));
  b.use(HIDE, STILL).move(0.0115, 0, 0.005, () => b.lathe([[0.04, -0.152], [0.057, -0.102], [0.045, -0.097]], 10));
  if (!far()) b.use(GILT, STILL).move(0.0115, -0.116, 0.005, () => b.lathe([[0.055, 0], [0.0585, 0.01]], 10));
  b.use('#8f5a37', STILL).move(0.012, -0.172, 0.011, () => globe(b, 0.042, 0.044, 0.044));
  if (!far()) b.move(-0.002, -0.163, 0.048, () => b.ball(0.016, 0.02, 0.016, { detail: 0 }));
  return b.build(0.2);
};
/** Un pantalon sombre, la genouillère de laiton, la grève et le soulier de tôle. */
const greaves = (): MeshData => {
  const b = new Builder(1477);
  b.use('#5b4a41', STILL).tube([[0, 0.03, 0], [0, -0.09, 0], [0, -0.13, 0]], [0.06, 0.054, 0.052], 9);
  b.use(STEEL, STILL).lathe([[0.06, -0.226], [0.054, -0.18], [0.062, -0.112], [0.05, -0.104]], 10);
  b.use(BRASS, STILL).move(0, -0.108, 0.05, () => forth(b, () => b.lathe(far() ? [[0.036, -0.012], [0, 0.02]] : [[0.036, -0.014], [0.03, 0.01], [0, 0.02]], 9)));
  b.use(HIDE, STILL).tube([[0, -0.18, 0], [0, -0.194, 0]], [0.061, 0.063], 9);
  b.use(PLATE, STILL).move(0, -0.216, 0.02, () => globe(b, 0.062, 0.039, 0.088));
  return b.build(0.2);
};

/** Le casque d'acier : un haut cimier de laiton, la crinière teinte qui retombe dans le dos. */
const plumed = (): MeshData => {
  const b = new Builder(1481);
  b.move(0, 0.272, -0.014, () => b.pitch(-0.18, () => {
    b.use(STEEL, { vary: 0.02, snow: 0.1 }).lathe(far() ? [[0.243, 0], [0.236, 0.07], [0.126, 0.182], [0, 0.202]] : [[0.243, 0.01], [0.234, 0.074], [0.197, 0.138], [0.12, 0.184], [0, 0.202]], 18);
    // Un turban teint au-dessus d'un filet de laiton.
    b.use('#ffffff', TEAM).lathe(far() ? [[0.262, 0.008], [0.238, 0.066]] : [[0.25, -0.002], [0.267, 0.018], [0.262, 0.05], [0.236, 0.068]], 18);
    b.use(BRASS, STILL).lathe(far() ? [[0.256, -0.018], [0.264, 0.008]] : [[0.25, -0.02], [0.266, -0.012], [0.266, 0.004]], 18);
    b.use(BRASS, STILL).move(0, -0.012, 0, () => peak(b, 0.252, 0.055, 0.9, 0.0, 0.014));
    b.move(0, 0.052, 0.258, () => b.pitch(-0.35, () => forth(b, () => {
      if (!far()) round(10, (a) => b.use(BRASS, STILL).turn(a, () => b.face([[-0.018, 0.008, 0.032], [0, 0.008, 0.064], [0.018, 0.008, 0.032]])));
      b.use(GILT, STILL).lathe(far() ? [[0.045, 0], [0, 0.014]] : [[0.042, -0.004], [0.038, 0.012], [0, 0.017]], 11);
    })));
    // Le cimier : une crête de laiton qui part du front et monte vers l'arrière.
    const arc = (a: number, r: number): Vec3 => [0, Math.sin(a) * r * 0.83, Math.cos(a) * r];
    const n = far() ? 4 : 8;
    const tall = (u: number): number => 0.284 + Math.sin(Math.min(1, u * 1.3) * 1.7) * 0.056;
    const from = 0.56;
    for (let k = 0; k < n; k++) {
      const [u0, u1] = [k / n, (k + 1) / n];
      const [a0, a1] = [from + u0 * 1.85, from + u1 * 1.85];
      for (const s of [-1, 1]) {
        const w = (p: Vec3, x: number): Vec3 => [s * x, p[1], p[2]];
        const quad = [w(arc(a0, 0.232), 0.042), w(arc(a0, tall(u0)), 0.024), w(arc(a1, tall(u1)), 0.024), w(arc(a1, 0.232), 0.042)];
        b.use(k % 2 ? BRASS : GILT, STILL).face(s > 0 ? quad.reverse() : quad);
      }
    }
    const [foot, brow] = [arc(from, 0.232), arc(from, tall(0))];
    b.use(GILT, STILL).face([[-0.042, foot[1], foot[2]], [0.042, foot[1], foot[2]], [0.024, brow[1], brow[2]], [-0.024, brow[1], brow[2]]]);
    // La crinière : des touffes qui se couchent vers l'arrière, puis de longues mèches dans le dos.
    const m = far() ? 4 : 9;
    const ridge = Array.from({ length: m }, (_, k): Vec3 => arc(from + 0.12 + (k / (m - 1)) * 1.66, tall(0.06 + (k / (m - 1)) * 0.9) - 0.012));
    ridge.forEach(([, y, z], k) => {
      const [a, side, long] = [from + 0.12 + (k / (m - 1)) * 1.66, far() ? 0 : ((k % 3) - 1) * 0.013, far() ? 1.5 : 1];
      const out = (up: number, back: number): Vec3 => [side * (1 + up * 12), y + Math.sin(a) * up + Math.cos(a) * back, z + Math.cos(a) * up - Math.sin(a) * back];
      b.use(k % 2 ? '#e2d8cd' : '#ffffff', TEAM).tube([out(0, -0.012), out(0.048, 0.016 * long), out(0.074, 0.062 * long), out(0.066, 0.112 * long)], [0.036, 0.046, 0.034, 0.004], 6);
    });
    const [, hy, hz] = ridge[ridge.length - 1];
    const lock = (x: number, long: number, r: number, light: string): void => void b.use(light, TEAM).tube([[x * 0.3, hy + 0.012, hz + 0.02], [x * 0.75, hy - 0.055, hz - 0.075], [x, hy - 0.17, hz - 0.105], [x * 1.2, hy - 0.17 - 0.12 * long, hz - 0.075], [x * 0.9, hy - 0.17 - 0.23 * long, hz - 0.02]], [r * 0.95, r * 1.15, r * 1.15, r, 0.006], 7);
    if (far()) lock(0, 1, 0.064, '#ffffff');
    else for (const [x, long, r, light] of [[-0.046, 0.8, 0.038, SHADE], [0.046, 0.88, 0.038, '#e2d8cd'], [0, 1.1, 0.046, '#ffffff']] as const) lock(x, long, r, light);
  }));
  // Des couvre-joues à écailles.
  for (const s of [-1, 1]) b.move(s * 0.222, 0.182, 0.045, () => b.turn(s * -0.3, () => b.roll(s * -0.28, () => {
    b.use(STEEL, STILL).box(0.022, 0.14, 0.095, { bevel: 0.008, middle: true, taperZ: 1.25 });
    if (!far()) for (const y of [-0.04, -0.004, 0.032]) b.use(BRASS, STILL).move(s * 0.011, y, 0, () => b.box(0.012, 0.022, 0.082, { bevel: 0, middle: true }));
  })));
  return b.build(0.25);
};
/** Un casque de scaphandrier : cloche de cuivre à calotte teinte, ouverte devant, le hublot relevé sur le front. */
const diver = (): MeshData => {
  const b = new Builder(1482);
  // Le bas de la cloche, ouvert sur la figure.
  b.move(0, 0.205, -0.014, () => b.size(1.03, 0.9, 1, () => forth(b, () => b.use(COPPER, STILL).lathe(far() ? [[0, -0.272], [0.19, -0.195], [0.27, -0.02], [0.24, 0.12]] : [[0, -0.272], [0.13, -0.24], [0.232, -0.145], [0.272, -0.01], [0.24, 0.124]], 16))));
  b.move(0, 0.276, -0.014, () => b.pitch(-0.17, () => {
    // Le cuivre monte jusqu'au tiers, la calotte est peinte.
    b.use(COPPER, STILL).lathe(far() ? [[0.284, 0.01], [0.246, 0.122]] : [[0.284, 0.01], [0.275, 0.066], [0.243, 0.124]], 16);
    b.use('#ffffff', TEAM).lathe(far() ? [[0.25, 0.116], [0.14, 0.2], [0, 0.222]] : [[0.25, 0.118], [0.203, 0.165], [0.125, 0.203], [0, 0.222]], 16);
    if (!far()) b.use(BRASS, STILL).lathe([[0.257, 0.106], [0.254, 0.124], [0.244, 0.128]], 16);
    b.use(BRASS, STILL).lathe(far() ? [[0.294, -0.018], [0.292, 0.018]] : [[0.28, -0.024], [0.297, -0.012], [0.296, 0.014], [0.28, 0.022]], 16);
    b.use(GILT, STILL);
    rivets(b, 12, 0.001, 0.296, 0.0145, 0.24);
    b.use(BRASS, STILL).move(0, 0.212, -0.01, () => b.lathe(far() ? [[0.05, 0], [0.03, 0.045], [0, 0.05]] : [[0.054, 0], [0.03, 0.018], [0.03, 0.036], [0.042, 0.044], [0, 0.062]], 10));
    // Le hublot, relevé sur sa charnière.
    b.move(0, 0.108, 0.278, () => b.pitch(-0.72, () => forth(b, () => {
      b.use(GILT, STILL).lathe(far() ? [[0.112, -0.016], [0.102, 0.026]] : [[0.112, -0.022], [0.114, 0.014], [0.102, 0.028], [0.084, 0.024], [0.082, 0.012]], 15);
      b.use(GLASS, MATT).lathe([[far() ? 0.102 : 0.084, 0.014], [0, 0.03]], 15);
      if (far()) return;
      b.use('#ffffff', MATT).move(-0.036, 0.0265, -0.034, () => b.turn(0.75, () => b.ball(0.022, 0.006, 0.011, { detail: 0 })));
      b.use(BRASS, STILL);
      for (const x of [-0.032, 0.032]) b.tube([[x, 0.028, -0.078], [x, 0.036, 0], [x, 0.028, 0.078]], 0.0075, 3);
    })));
    b.use(IRON, STILL).move(0, 0.196, 0.198, () => b.box(0.08, 0.03, 0.036, { bevel: 0, middle: true }));
  }));
  // Le cadre de la grande ouverture : le bas et les côtés, sans rien devant la figure.
  const n = far() ? 6 : 13;
  b.use(BRASS, STILL).tube(Array.from({ length: n + 1 }, (_, k): Vec3 => { const a = Math.PI - 0.42 + (k / n) * (Math.PI + 0.84); return [Math.cos(a) * 0.25, 0.205 + Math.sin(a) * 0.222, 0.108]; }), 0.024, 5);
  // Un petit hublot sur chaque oreille.
  for (const s of [-1, 1]) b.move(s * 0.272, 0.19, -0.03, () => b.turn(s * (Math.PI / 2 + 0.1), () => forth(b, () => {
    b.use(BRASS, STILL).lathe(far() ? [[0.07, -0.02], [0.06, 0.03]] : [[0.072, -0.024], [0.07, 0.014], [0.054, 0.028], [0.048, 0.012]], 11);
    b.use(LENS, MATT).lathe([[far() ? 0.06 : 0.05, 0.014], [0, 0.022]], 11);
  })));
  return b.build(0.25);
};

/** Le sabre lourd : une lame large et courbe, la garde en coquille de laiton. */
const sabre = (): MeshData => {
  const b = new Builder(1491);
  const rows: ReadonlyArray<readonly [number, number, number, number]> = [[0.05, -0.028, 0.03, 0.012], [0.16, -0.024, 0.036, 0.012], [0.27, -0.03, 0.036, 0.011], [0.37, -0.05, 0.026, 0.01], [0.45, -0.082, 0.0, 0.007], [0.51, -0.112, -0.112, 0]];
  for (let k = 1; k < rows.length; k++) {
    const [[y0, d0, e0, t0], [y1, d1, e1, t1]] = [rows[k - 1], rows[k]];
    // Le dos, le plat, puis le fil, plus clair.
    const [m0, m1] = [e0 - (e0 - d0) * 0.34, e1 - (e1 - d1) * 0.34];
    for (const s of [-1, 1]) {
      const put = (color: string, pts: Vec3[]): void => {
        const kept = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) > 1e-5);
        if (kept.length > 2) b.use(color, STILL).face(s > 0 ? kept : kept.reverse());
      };
      put(STEEL, [[s * t0, y0, m0], [s * t0, y0, d0], [s * t1, y1, d1], [s * t1, y1, m1]]);
      put(BRIGHT, [[0, y0, e0], [s * t0, y0, m0], [s * t1, y1, m1], [0, y1, e1]]);
    }
    b.use(PLATE, STILL).face(t1 ? [[t0, y0, d0], [-t0, y0, d0], [-t1, y1, d1], [t1, y1, d1]] : [[t0, y0, d0], [-t0, y0, d0], [0, y1, d1]]);
  }
  b.use(HIDE, STILL).tube([[0, -0.06, -0.006], [0, 0.0, 0.004], [0, 0.045, 0]], [0.02, 0.0185, 0.019], 7);
  if (!far()) for (const y of [-0.035, 0.005]) b.use(GILT, STILL).tube([[0, y, 0], [0, y + 0.007, 0]], 0.022, 7);
  b.use(BRASS, STILL).move(0, 0.05, 0.006, () => b.size(0.62, 1, 1, () => b.lathe(far() ? [[0, -0.006], [0.074, 0], [0, 0.014]] : [[0.022, -0.014], [0.062, -0.012], [0.074, 0.002], [0.062, 0.012], [0, 0.014]], 12)));
  // L'arc de la garde revient au pommeau, devant les doigts.
  b.use(GILT, STILL).tube(far() ? [[0, 0.05, 0.07], [0, -0.01, 0.082], [0, -0.07, 0.0]] : [[0, 0.05, 0.066], [0, 0.025, 0.082], [0, -0.02, 0.08], [0, -0.055, 0.05], [0, -0.07, 0.0]], 0.0105, 5);
  b.move(0, -0.072, -0.008, () => b.ball(0.026, 0.021, 0.027, { detail: far() ? 0 : 1 }));
  return b.build(0);
};
/** Le marteau-pilon : une masse d'acier poussée par un piston de laiton, son tuyau le long du manche. */
const piledriver = (): MeshData => {
  const b = new Builder(1492);
  b.use(WALNUT, STILL).tube([[0, -0.14, 0], [0, 0.3, 0]], [0.021, 0.019], 7);
  b.use(IRON, STILL).lathe([[0, -0.162], [0.027, -0.157], [0.027, -0.13]], 8);
  b.use(HIDE, STILL).tube([[0, -0.055, 0], [0, 0.055, 0]], 0.0245, 7);
  b.move(0, 0.33, 0, () => forth(b, () => {
    // Le cylindre teint, entre ses deux brides, et son fond de fonte.
    b.use('#ffffff', TEAM).lathe([[0.062, -0.115], [0.062, 0.02]], 12);
    b.use(IRON, STILL).lathe(far() ? [[0, -0.15], [0.07, -0.14], [0.07, -0.1]] : [[0, -0.158], [0.042, -0.142], [0.072, -0.134], [0.072, -0.108], [0.06, -0.104]], 12);
    b.lathe(far() ? [[0.072, 0.012], [0.072, 0.034], [0, 0.036]] : [[0.06, 0.008], [0.072, 0.011], [0.072, 0.034], [0, 0.036]], 12);
    // La tige du piston, puis la masse.
    b.use(GILT, STILL).lathe([[0.034, 0.034], [0.034, 0.096]], 10);
    if (!far()) b.use(BRASS, STILL).lathe([[0.041, 0.058], [0.041, 0.07], [0.034, 0.072]], 10);
    b.use(STEEL, STILL).lathe((far() ? [[0.03, 0.09], [0.08, 0.1], [0.08, 0.166], [0, 0.168]] : [[0.03, 0.09], [0.07, 0.094], [0.081, 0.108], [0.081, 0.152], [0.07, 0.166], [0, 0.168]]) as Ring, 12);
  }));
  if (!far()) {
    b.use(GILT, STILL);
    for (const z of [-0.121, 0.021]) for (const s of [-1, 1]) b.move(s * 0.071, 0.33, z, () => b.roll(-s * Math.PI / 2, () => rivet(b, 0.01)));
    b.move(0, 0.401, -0.045, () => b.lathe([[0.016, -0.012], [0.016, 0.014], [0.025, 0.02], [0, 0.036]], 7));
  }
  b.use(COPPER, STILL).tube(far() ? [[0, 0.09, -0.03], [0, 0.22, -0.045], [0, 0.29, -0.1]] : [[0, 0.075, -0.018], [0, 0.1, -0.036], [0, 0.2, -0.04], [0, 0.255, -0.06], [0, 0.285, -0.085]], 0.0105, 5);
  return b.build(0);
};

/** Une rondelle de tôle de chaudière bombée, ses rivets, et un hublot au milieu. */
const porthole = (): MeshData => {
  const b = new Builder(1495);
  const dome = (r: number): number => 0.06 * (1 - (r / 0.215) ** 2);
  b.move(0, 0, 0.03, () => {
    forth(b, () => {
      b.use('#ffffff', { ...TEAM, snow: 0 }).lathe((far() ? [[0.215, dome(0.215)], [0.125, dome(0.125)]] : [[0.215, dome(0.215)], [0.175, dome(0.175)], [0.13, dome(0.13)]]) as Ring, 20);
      // Une couronne de tôle nue, comme une seconde plaque rivetée sur la première.
      b.use(STEEL, STILL).lathe(far() ? [[0.137, dome(0.137)], [0.124, 0.05], [0.09, 0.062]] : [[0.139, dome(0.139)], [0.135, dome(0.135) + 0.009], [0.085, dome(0.085) + 0.009]], 20);
      b.use(IRON, STILL).lathe(far() ? [[0.214, -0.02], [0.234, 0.0], [0.202, 0.018]] : [[0.21, -0.022], [0.233, -0.01], [0.23, 0.012], [0.202, 0.019]], 20);
      b.use(SOOT, STILL).lathe([[0, -0.012], [0.212, -0.016]], 14);
      b.use(BRASS, STILL).lathe(far() ? [[0.088, 0.046], [0.082, 0.082], [0.058, 0.086]] : [[0.09, 0.046], [0.087, 0.076], [0.066, 0.084], [0.062, 0.072]], 15);
      b.use(GLASS, MATT).lathe([[0.064, 0.074], [0.036, 0.087], [0, 0.091]], 12);
    });
    if (far()) return;
    b.use('#ffffff', MATT).move(-0.024, 0.026, 0.084, () => b.roll(0.75, () => b.ball(0.02, 0.008, 0.004, { detail: 0 })));
    b.use(GILT, STILL);
    round(10, (a) => b.move(Math.sin(a) * 0.113, Math.cos(a) * 0.113, dome(0.113) + 0.009, () => forth(b, () => rivet(b, 0.012))));
    b.use(STEEL, STILL);
    round(12, (a) => b.move(Math.sin(a) * 0.186, Math.cos(a) * 0.186, dome(0.186), () => forth(b, () => rivet(b, 0.0125))), 0.13, Math.PI * 2 + 0.13);
    // La charnière et le loquet du hublot.
    b.use(IRON, STILL);
    for (const s of [-1, 1]) b.move(s * 0.09, 0, 0.066, () => b.box(0.034, s > 0 ? 0.05 : 0.024, 0.026, { bevel: 0, middle: true }));
  });
  if (!far()) b.use(HIDE, STILL).tube([[-0.07, 0, 0.018], [-0.035, 0, -0.012], [0.035, 0, -0.012], [0.07, 0, 0.018]], 0.013, 5);
  return b.build(0.15);
};
/** Un haut bouclier cintré, comme une porte de chaudière : un volant, un manomètre, le tuyau qui les relie. */
const hatch = (): MeshData => {
  const b = new Builder(1496);
  // Le contour : droit au pied, arrondi en haut ; `out` est la largeur, `z` suit le cintre de la tôle.
  const [low, high, half] = [-0.25, 0.235, 0.165];
  const cols = far() ? 4 : 7;
  const bend = (x: number): number => 0.052 - (x / half) ** 2 * 0.05;
  const topAt = (x: number, inset: number): number => high - inset - 0.085 * (x / half) ** 2;
  const lowAt = (x: number, inset: number): number => low + inset + 0.03 * (x / half) ** 4;
  const plate = (inset: number, lift: number, back = false): void => {
    const w = half - inset;
    for (let k = 0; k < cols; k++) {
      const [x0, x1] = [((k / cols) * 2 - 1) * w, (((k + 1) / cols) * 2 - 1) * w];
      const quad: Vec3[] = [[x0, lowAt(x0, inset), bend(x0) + lift], [x1, lowAt(x1, inset), bend(x1) + lift], [x1, topAt(x1, inset), bend(x1) + lift], [x0, topAt(x0, inset), bend(x0) + lift]];
      b.face(back ? quad.reverse() : quad, back ? 0.7 : 1);
    }
  };
  b.move(0, 0, 0.012, () => {
    b.use(IRON, STILL);
    plate(0, -0.006, true);
    b.use('#ffffff', { ...TEAM, snow: 0 });
    plate(0.012, 0.008);
    // Le jonc de fonte tout autour.
    const rim: Vec3[] = [];
    for (let k = 0; k <= cols; k++) { const x = ((k / cols) * 2 - 1) * half; rim.push([x, lowAt(x, 0), bend(x)]); }
    for (let k = cols; k >= 0; k--) { const x = ((k / cols) * 2 - 1) * half; rim.push([x, topAt(x, 0), bend(x)]); }
    b.use(IRON, STILL).tube([...rim, rim[0]], 0.0175, 5);
    // Deux traverses de tôle claire, rivetées.
    for (const y of [-0.165, 0.075]) {
      const at = (x: number, dy: number, z: number): Vec3 => [x, y + dy, bend(x) + z];
      for (let k = 0; k < cols; k++) {
        const [x0, x1] = [((k / cols) * 2 - 1) * 0.152, (((k + 1) / cols) * 2 - 1) * 0.152];
        b.use(STEEL, STILL).face([at(x0, -0.019, 0.017), at(x1, -0.019, 0.017), at(x1, 0.019, 0.017), at(x0, 0.019, 0.017)]);
        if (!far()) b.face([at(x0, 0.019, 0.017), at(x1, 0.019, 0.017), at(x1, 0.019, 0.006), at(x0, 0.019, 0.006)], 1.1);
        if (!far()) b.face([at(x0, -0.019, 0.006), at(x1, -0.019, 0.006), at(x1, -0.019, 0.017), at(x0, -0.019, 0.017)], 0.8);
      }
      b.use(GILT, STILL);
      if (!far()) for (const x of [-0.128, -0.078, 0.078, 0.128]) b.move(x, y, bend(x) + 0.017, () => forth(b, () => rivet(b, 0.0125)));
    }
    b.use(COPPER, STILL).tube(far() ? [[0, -0.045, 0.075], [0, 0.13, 0.075]] : [[0, -0.045, 0.076], [0, 0.05, 0.079], [0, 0.15, 0.07]], 0.015, 6);
    b.move(0, -0.05, 0.075, () => forth(b, () => {
      b.use(IRON, STILL).lathe([[0.042, -0.02], [0, 0.014]], 9);
      b.move(0, 0.012, 0, () => valve(b, 0.075, GILT));
    }));
    b.move(0, 0.142, 0.08, () => forth(b, () => gauge(b, 0.05)));
  });
  if (!far()) b.use(HIDE, STILL).tube([[-0.07, 0, 0.03], [-0.035, 0, -0.012], [0.035, 0, -0.012], [0.07, 0, 0.03]], 0.013, 5);
  return b.build(0.15);
};
/** La petite chaudière sanglée au dos : tôle teinte, cercles de laiton, foyer qui rougeoie, manomètre et cheminée. */
const boiler = (): MeshData => {
  const b = new Builder(1497);
  b.move(0, -0.135, -0.078, () => {
    b.use(IRON, STILL).lathe(far() ? [[0, -0.006], [0.094, 0], [0.094, 0.052]] : [[0, -0.008], [0.08, -0.008], [0.094, 0.002], [0.094, 0.052]], 13);
    b.use('#ffffff', TEAM).lathe(far() ? [[0.087, 0.05], [0.087, 0.17], [0.05, 0.212], [0, 0.222]] : [[0.087, 0.05], [0.087, 0.168], [0.074, 0.196], [0.042, 0.214], [0, 0.222]], 13);
    for (const y of far() ? [0.15] : [0.058, 0.15]) b.use(BRASS, STILL).move(0, y, 0, () => b.lathe(far() ? [[0.093, 0], [0.093, 0.016]] : [[0.094, 0], [0.094, 0.015], [0.086, 0.018]], 13));
    // La porte du foyer : la braise derrière sa grille.
    b.use(EMBER, { ...MATT, glow: 2 });
    panel(b, Math.PI, [[0.004, 0.0965, 0.44], [0.044, 0.0965, 0.44]], 2);
    if (!far()) {
      b.use(SOOT, STILL);
      for (const a of [-0.2, 0.2]) b.turn(Math.PI + a, () => b.move(0, 0.024, 0.098, () => b.box(0.01, 0.042, 0.008, { bevel: 0, middle: true })));
      for (const y of [0.0, 0.049]) b.turn(Math.PI, () => b.move(0, y, 0.094, () => b.box(0.092, 0.01, 0.016, { bevel: 0, middle: true })));
    }
    // Le manomètre, tourné vers l'arrière et un peu vers le ciel.
    b.move(-0.014, 0.111, -0.088, () => b.turn(Math.PI, () => b.pitch(-0.28, () => forth(b, () => gauge(b, 0.038)))));
    b.use(GILT, STILL).move(-0.034, 0.207, 0, () => b.lathe(far() ? [[0.022, 0], [0, 0.04]] : [[0.018, 0], [0.018, 0.02], [0.028, 0.025], [0, 0.044]], 7));
    // La cheminée passe à côté de la tête, et s'évase.
    b.use(IRON, STILL).tube(far() ? [[0.06, 0.15, -0.03], [0.125, 0.24, -0.08], [0.135, 0.5, -0.115]] : [[0.05, 0.16, -0.025], [0.105, 0.2, -0.058], [0.128, 0.265, -0.08], [0.135, 0.5, -0.115]], 0.029, 8);
    b.move(0.135, 0.495, -0.115, () => b.pitch(-0.15, () => {
      b.use(BRASS, STILL).lathe(far() ? [[0.032, -0.01], [0.05, 0.045]] : [[0.037, -0.03], [0.036, -0.01], [0.031, -0.006], [0.05, 0.044], [0.038, 0.046]], 10);
      b.use(EMBER, { ...MATT, glow: 2 }).lathe([[0.04, 0.04], [0, 0.036]], 7);
    }));
  });
  return b.build(0.2);
};

export const INDUSTRY_FOLK: Record<string, () => MeshData> = {
  'garb:settler0@4': () => dungarees(0),
  'garb:settler1@4': () => dungarees(1),
  'garb:hunter0@4': () => coat(0),
  'garb:hunter1@4': () => coat(1),
  'garb:warrior0@4': () => cuirass(0),
  'garb:warrior1@4': () => cuirass(1),
  'hat:settler0@4': cap,
  'hat:settler1@4': scarf,
  'hat:hunter0@4': shako,
  'hat:hunter1@4': kepi,
  'hat:warrior0@4': plumed,
  'hat:warrior1@4': diver,
  'arm:settler@4': rolled,
  'arm:hunter@4': cuffed,
  'arm:warrior@4': gauntlet,
  'leg:settler@4': clogs,
  'leg:hunter@4': gaiters,
  'leg:warrior@4': greaves,
  'basket@4': pail,
  'axe@4': axe,
  'pick@4': pick,
  'hoe@4': hoe,
  'hammer@4': hammer,
  'shot@4': rifle,
  'back:hunter@4': knapsack,
  'dart@4': bullet,
  'blade0@4': sabre,
  'blade1@4': piledriver,
  'shield0@4': porthole,
  'shield1@4': hatch,
  'back:warrior@4': boiler,
};
