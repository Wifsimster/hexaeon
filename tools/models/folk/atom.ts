import { SKIN, STILL, TEAM, belt, blade, far, round, strap, tunic, type Ring } from '../folk.ts';
import { clamp, type Vec3 } from '../lib/engine/math.ts';
import { Builder, type MeshData } from '../lib/engine/mesh.ts';

/**
 * Les gens de l'atome (5) : les années cinquante telles qu'on les rêvait. Plastique brillant, menthe et crème, chromes ronds.
 * Le colon a sa combinaison et ses bottes de caoutchouc, le chasseur est un éclaireur radio, le guerrier un démineur joufflu.
 */

const WHITE = '#ffffff';
/** Les teintes des bâtiments de l'époque, dans `epochs.ts`. */
const SHELLAC = '#fbf1dd';
const MINT = '#8fd3c0';
const MUSTARD = '#dba63a';
const TEAK = '#b0753f';
const SEA = '#6fc4cf';
const GLOSS = { vary: 0.012, snow: 0 } as const;
const LIT = { vary: 0, snow: 0, glow: 2 } as const;
const RUBBER = '#454c57';
const PETROL = '#2f7a86';
/** Un bleu à peine bleu : du plastique clair. */
const PALE = '#d3e9f1';
const STEEL = '#8d9ca8';
const CHROME = '#b3c1cb';
/** Ce que reflète un chrome : le ciel, l'horizon, le sol. */
const SHINY = ['#e2ecf1', '#7b8fa0', '#b9c7d0'] as const;
/** Le vert pâle de la pile. */
const RAY = '#a4ec72';
const SPARK = '#9fe8ff';

const TAU = Math.PI * 2;
const dyed = (b: Builder, color = WHITE): Builder => b.use(color, TEAM);
const gloss = (b: Builder, color: string): Builder => b.use(color, GLOSS);

// ------------------------------------------------------- les façons

/** Une calotte : son rayon, sa hauteur. */
const cap = (r: number, h: number, rows = 6, from = 0): Ring => Array.from({ length: rows + 1 }, (_, k) => {
  const e = from + (k / rows) * (Math.PI / 2 - from);
  return [k === rows ? 0 : Math.cos(e) * r, Math.sin(e) * h] as const;
});
/** Un point de cette calotte, à cet angle autour et à cet angle vers le haut. */
const upon = (r: number, h: number, a: number, e: number, lift = 0): Vec3 => [Math.sin(a) * Math.cos(e) * (r + lift), Math.sin(e) * (h + lift), Math.cos(a) * Math.cos(e) * (r + lift)];
/** L'éclat du plastique neuf : une virgule blanche sur une calotte. */
function gleam(b: Builder, r: number, h: number, a: number, e: number, wide: number, high: number, lift = 0.004): void {
  if (far()) return;
  b.use('#fffaf2', STILL);
  const row = (v: number): [Vec3, Vec3] => {
    const w = wide * Math.sqrt(1 - (v * 2 - 1) ** 2 * 0.86);
    const bow = (v - 0.5) ** 2 * wide * 2.4;
    return [upon(r, h, a - w + bow, e + v * high, lift), upon(r, h, a + w * 0.4 + bow, e + v * high, lift)];
  };
  for (let k = 0; k < 4; k++) {
    const [[p, q], [s, t]] = [row(k / 4), row((k + 1) / 4)];
    b.face([p, q, t, s]);
  }
}
/** Une nervure moulée, du front à la nuque, à cette distance du milieu. */
function ridge(b: Builder, r: number, h: number, x: number, wide: number, lift: number, from: number, to: number, n = 9): void {
  const at = (k: number, q: number, up: number): Vec3 => {
    const e = from + (k / n) * (to - from);
    const s = Math.sqrt(1 - ((x + q * wide) / r) ** 2);
    return [x + q * wide, Math.sin(e) * s * (h + up), Math.cos(e) * s * (r + up)];
  };
  if (far()) n = 5;
  for (let k = 0; k < n; k++) {
    b.face([at(k, -0.7, lift), at(k, 0.7, lift), at(k + 1, 0.7, lift), at(k + 1, -0.7, lift)]);
    b.face([at(k, 0.7, lift), at(k, 1, -0.01), at(k + 1, 1, -0.01), at(k + 1, 0.7, lift)], 0.93);
    b.face([at(k, -1, -0.01), at(k, -0.7, lift), at(k + 1, -0.7, lift), at(k + 1, -1, -0.01)], 0.93);
  }
}
/** Un tour chromé : chaque bande reflète autre chose. */
function chromed(b: Builder, line: Ring, around = 12, first = 0): void {
  if (far()) return void b.use(CHROME, GLOSS).lathe(line, around);
  for (let k = 1; k < line.length; k++) b.use(SHINY[(k - 1 + first) % 3], GLOSS).lathe([line[k - 1], line[k]], around);
}
/** Une plaque bombée posée sur z = 0, la face vers +z. */
const pad = (b: Builder, w: number, h: number, deep: number, n = 12): Builder =>
  b.pitch(Math.PI / 2, () => b.size(w, deep, h, () => b.lathe(far() ? [[1, 0], [0.78, 0.7], [0, 1]] : [[1, 0], [0.96, 0.34], [0.77, 0.7], [0.42, 0.93], [0, 1]], n)));
/** Une ampoule, une lentille : un rond qui regarde vers +z. */
const bulb = (b: Builder, r: number, deep = r * 0.5, n = 9): Builder => b.pitch(Math.PI / 2, () => b.lathe([[r, 0], [r * 0.7, deep * 0.75], [0, deep]], n));

/** Le rayon d'un tour à cette hauteur. */
const reach = (ring: Ring, y: number): number => {
  for (let k = 1; k < ring.length; k++) {
    const [[r0, y0], [r1, y1]] = [ring[k - 1], ring[k]];
    if (y <= y1) return r0 + (r1 - r0) * clamp((y - y0) / (y1 - y0 || 1), 0, 1);
  }
  return ring[ring.length - 1][0];
};
/** Un point de l'étoffe, un rien devant elle. */
const onto = (ring: Ring, a: number, y: number, lift = 0): Vec3 => {
  const r = reach(ring, y) + lift + (far() ? 0.007 : 0.004);
  return [Math.sin(a) * r, y, Math.cos(a) * r];
};
/** Une bande cousue : à chaque hauteur, d'un angle à l'autre. */
function sewn(b: Builder, ring: Ring, rows: ReadonlyArray<readonly [number, number, number]>, lift = 0): void {
  for (let k = 1; k < rows.length; k++) {
    const [[y0, a0, a1], [y1, a2, a3]] = [rows[k - 1], rows[k]];
    b.face([onto(ring, a0, y0, lift), onto(ring, a1, y0, lift), onto(ring, a3, y1, lift), onto(ring, a2, y1, lift)]);
  }
}
/** Une bande qui fait le tour du corps. */
const hoop = (b: Builder, ring: Ring, y0: number, y1: number, lift = 0.005, n = 16): Builder => {
  if (far()) return b.lathe([[reach(ring, y0) + lift + 0.003, y0], [reach(ring, y1) + lift + 0.003, y1]], n);
  return b.lathe([[reach(ring, y0) - 0.002, y0 - 0.002], [reach(ring, y0) + lift, y0], [reach(ring, y1) + lift, y1], [reach(ring, y1) - 0.002, y1 + 0.002]], n);
};
/** Une poche plaquée et son rabat. */
function pocket(b: Builder, ring: Ring, a: number, y: number, w: number, h: number, bag: () => void, flap: () => void): void {
  const [x, , z] = onto(ring, a, y, 0.004);
  const lean = Math.atan2(reach(ring, y - h / 2) - reach(ring, y + h / 2), h);
  b.move(x, y, z, () => b.turn(a, () => b.pitch(-lean, () => {
    bag();
    b.box(w, h, 0.022, { bevel: 0.006, middle: true });
    flap();
    b.move(0, h * 0.34, 0.005, () => b.box(w * 1.1, h * 0.36, 0.022, { bevel: far() ? 0 : 0.005, middle: true }));
  })));
}
const neck = (b: Builder): Builder => b.use(WHITE, SKIN).move(0, 0.225, 0, () => b.lathe([[0.055, 0], [0.05, 0.05]], 8));

/** Une botte moulée, sa semelle au sol, le bout vers +z. */
function boot(b: Builder, color: string, sole: string, w = 0.058, high = 0.072, long = 1.45): void {
  b.move(0, -0.252, 0.021, () => b.size(1, 1, long, () => {
    gloss(b, sole).lathe(far() ? [[w * 1.08, 0], [w, 0.026]] : [[w * 0.94, 0], [w * 1.09, 0.006], [w * 1.09, 0.02], [w * 0.96, 0.025]], 12);
    gloss(b, color).lathe(far() ? [[w, 0.02], [w * 0.86, high * 0.72], [0, high]] : [[w, 0.022], [w * 1.03, 0.034], [w * 0.88, high * 0.72], [w * 0.52, high * 0.96], [0, high]], 12);
  }));
}
/** Un gant fermé, le pouce devant. */
function mitt(b: Builder, color: string, r: number): void {
  gloss(b, color).move(0.012, -0.173, 0.011, () => b.lathe([[0, -r * 1.02], [r * 0.66, -r * 0.8], [r, -r * 0.1], [r * 0.86, r * 0.6], [r * 0.4, r]], far() ? 9 : 10));
  if (!far()) b.move(-0.004, -0.173 + r * 0.24, 0.011 + r * 0.86, () => b.ball(r * 0.38, r * 0.48, r * 0.38, { detail: 0 }));
}
/** Un écouteur de chaque côté : le coussin, la coque, le bouton. */
function phones(b: Builder, shell: string, y = 0.19): void {
  for (const s of [-1, 1]) {
    b.move(s * 0.226, y, -0.004, () => b.roll((-s * Math.PI) / 2, () => {
      gloss(b, RUBBER).lathe(far() ? [[0.066, 0.01], [0.05, 0.03]] : [[0.05, -0.006], [0.066, 0.002], [0.068, 0.014], [0.056, 0.024]], 12);
      gloss(b, shell).lathe(far() ? [[0.06, 0.018], [0, 0.058]] : [[0.058, 0.02], [0.061, 0.034], [0.05, 0.051], [0.028, 0.057]], 12);
      if (!far()) chromed(b, [[0.03, 0.054], [0.024, 0.064], [0, 0.067]], 8);
    }));
  }
}

// ------------------------------------------------------- le colon : combinaison, casque ou casquette, bottes de caoutchouc

const SUIT: Ring = [[0.062, -0.086], [0.116, -0.074], [0.144, -0.042], [0.149, 0], [0.135, 0.06], [0.132, 0.13], [0.115, 0.2], [0.072, 0.245]];
/** La combinaison, fermée entre les jambes. */
function overalls(b: Builder): void {
  dyed(b).lathe([[0, -0.088], ...SUIT, [0, 0.256]], 16);
  neck(b);
  // La fermeture, son anneau.
  if (!far()) gloss(b, STEEL);
  else b.use(CHROME, GLOSS);
  sewn(b, SUIT, [[-0.066, -0.06, 0.06], [-0.042, -0.055, 0.055], [0, -0.055, 0.055], [0.06, -0.06, 0.06], [0.13, -0.06, 0.06], [0.2, -0.07, 0.07], [0.225, -0.08, 0.08]], 0.004);
}
const collar = (b: Builder, color: string): void => {
  gloss(b, color).lathe(far() ? [[0.108, 0.218], [0.112, 0.252]] : [[0.1, 0.212], [0.116, 0.222], [0.113, 0.25], [0.096, 0.258], [0.08, 0.246]], 14);
};
/** Les bretelles et la ceinture claires, comme sur un chantier ; un mètre à la hanche. */
const settler0 = (): MeshData => {
  const b = new Builder(5801);
  overalls(b);
  gloss(b, SHELLAC);
  for (const a of [0.62, -0.62, Math.PI - 0.55, Math.PI + 0.55]) sewn(b, SUIT, [[0.052, a - 0.14, a + 0.14], [0.13, a - 0.14, a + 0.14], [0.2, a - 0.16, a + 0.16], [0.24, a - 0.22, a + 0.22]], 0.001);
  hoop(b, SUIT, 0.022, 0.056, 0.006);
  collar(b, SHELLAC);
  b.move(0, 0.186, 0.127, () => {
    chromed(b, [[0, -0.014], [0.013, -0.01], [0.013, 0.01], [0, 0.014]], 8);
  });
  // Un mètre à ruban rond, et le chiffon qui dépasse d'une poche.
  b.move(0.132, 0.004, 0.077, () => b.turn(1.04, () => {
    gloss(b, MUSTARD);
    pad(b, 0.036, 0.036, 0.028);
    if (!far()) b.move(0, 0, 0.024, () => { gloss(b, SHELLAC); bulb(b, 0.018, 0.008); });
  }));
  if (!far()) {
    gloss(b, MINT);
    const a = Math.PI + 0.62;
    sewn(b, SUIT, [[-0.062, a - 0.2, a - 0.02], [0.004, a - 0.2, a + 0.12]], 0.009);
    sewn(b, SUIT, [[-0.04, a + 0.04, a + 0.24], [0.004, a - 0.04, a + 0.2]], 0.005);
  }
  return b.build(0.4);
};
/** Un chevron clair sur la poitrine et le dos, la ceinture à outils. */
const settler1 = (): MeshData => {
  const b = new Builder(5802);
  overalls(b);
  gloss(b, SHELLAC);
  const n = far() ? 2 : 4;
  for (const back of [0, Math.PI]) for (const s of [-1, 1]) for (let k = 0; k < n; k++) {
    // Du milieu vers l'épaule, en suivant le corps.
    const [p, q] = (s > 0 ? [k, k + 1] : [k + 1, k]).map((j): [number, number] => [back + s * (0.05 + (j / n) * 1.2), 0.078 + (j / n) * 0.066]);
    b.face([onto(SUIT, p[0], p[1], 0.002), onto(SUIT, q[0], q[1], 0.002), onto(SUIT, q[0], q[1] + 0.036, 0.002), onto(SUIT, p[0], p[1] + 0.036, 0.002)]);
  }
  collar(b, MINT);
  b.move(0, 0.186, 0.127, () => chromed(b, [[0, -0.014], [0.013, -0.01], [0.013, 0.01], [0, 0.014]], 8));
  gloss(b, MUSTARD);
  hoop(b, SUIT, 0.012, 0.044, 0.008);
  b.move(0, 0.028, 0.152, () => { b.use(CHROME, GLOSS); pad(b, 0.028, 0.024, 0.014, 10); });
  for (const a of [1.0, -1.0]) pocket(b, SUIT, a, -0.012, 0.066, 0.064, () => gloss(b, MUSTARD), () => gloss(b, '#f0c766'));
  if (!far()) {
    // Une clé et un tournevis dans les poches.
    b.move(0.124, 0.02, 0.092, () => b.turn(1, () => {
      gloss(b, MINT).move(-0.014, 0, 0.004, () => b.lathe([[0.008, 0], [0.011, 0.02], [0.01, 0.046], [0, 0.052]], 6));
      b.use(CHROME, GLOSS).move(0.016, 0.026, 0.004, () => b.box(0.013, 0.06, 0.008, { bevel: 0, middle: true }));
      for (const s of [-1, 1]) b.move(0.016 + s * 0.01, 0.062, 0.004, () => b.box(0.009, 0.026, 0.008, { bevel: 0, middle: true }));
    }));
  }
  return b.build(0.4);
};

/** Le casque de chantier : la bombe et ses nervures, le bord, la lampe. */
const hardHat = (): MeshData => {
  const b = new Builder(5811);
  const [R, H] = [0.25, 0.205];
  b.move(0, 0.29, -0.014, () => b.pitch(-0.21, () => {
    dyed(b).lathe(cap(R, H), 20);
    gloss(b, SHELLAC);
    ridge(b, R, H, 0, 0.034, 0.017, 0.5, Math.PI - 0.2);
    if (!far()) for (const s of [-1, 1]) ridge(b, R, H, s * 0.088, 0.018, 0.011, 0.46, Math.PI - 0.42, 7);
    gleam(b, R, H, -0.92, 0.5, 0.13, 0.5);
    // Le bord, court devant : d'en haut, il laisse voir les yeux.
    b.move(0, 0, -0.006, () => b.size(1, 1, 0.99, () => dyed(b, '#f4ece2').lathe(far() ? [[0.24, -0.014], [0.296, -0.014], [0.24, 0.016]] : [[0.236, -0.014], [0.288, -0.022], [0.3, -0.014], [0.292, -0.002], [0.24, 0.018]], 20)));
    gloss(b, RUBBER).lathe(far() ? [[0.256, 0.012], [0.254, 0.036]] : [[0.25, 0.01], [0.257, 0.014], [0.255, 0.034], [0.246, 0.038]], 20);
    // La lampe, dans son phare chromé.
    b.move(0, 0.062, 0.226, () => b.pitch(Math.PI / 2 - 0.12, () => {
      chromed(b, [[0.03, -0.01], [0.05, 0.012], [0.058, 0.04], [0.058, 0.05], [0.046, 0.05]], 12);
      b.use('#ffd98a', LIT).lathe([[0.047, 0.046], [0.03, 0.058], [0, 0.062]], 12);
    }));
  }));
  return b.build(0.25);
};
/** La casquette à visière, le casque d'écoute par-dessus et son antenne. */
const peaked = (): MeshData => {
  const b = new Builder(5812);
  const [R, H] = [0.246, 0.192];
  b.move(0, 0.276, -0.01, () => b.pitch(-0.1, () => {
    dyed(b).lathe([[R * 0.99, -0.03], ...cap(R, H)], 18);
    // Le panneau clair du devant, et le bouton.
    gloss(b, SHELLAC);
    const [n, m] = far() ? [3, 2] : [6, 3];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const at = (p: number, q: number): Vec3 => { const e = 0.12 + (q / m) * 0.86; return upon(R, H, (p / n * 2 - 1) * (0.66 - (q / m) * 0.12), e, far() ? 0.018 : 0.006); };
      b.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    }
    b.move(0, H, 0, () => b.lathe([[0.024, -0.002], [0.018, 0.012], [0, 0.015]], 8));
    if (!far()) b.move(0, 0.085, 0.226, () => b.pitch(-0.42, () => { gloss(b, MINT); pad(b, 0.036, 0.036, 0.01); }));
    // La visière, un rien relevée pour laisser voir les yeux.
    const w = far() ? 6 : 10;
    const edge = (k: number, out: number, up: number): Vec3 => {
      const a = (k / w * 2 - 1) * 1.08;
      const long = out * 0.118 * Math.cos(a * 1.32) ** 0.7;
      return [Math.sin(a) * (R + 0.004 + long * 0.35), 0.006 + up + long * 0.2, Math.cos(a) * (R + 0.004) + long];
    };
    for (let k = 0; k < w; k++) {
      gloss(b, MINT).face([edge(k, 1, 0.007), edge(k + 1, 1, 0.007), edge(k + 1, 0, 0.02), edge(k, 0, 0.02)]);
      b.face([edge(k, 1, -0.007), edge(k + 1, 1, -0.007), edge(k + 1, 1, 0.007), edge(k, 1, 0.007)], 1.08);
      b.face([edge(k + 1, 1, -0.007), edge(k, 1, -0.007), edge(k, 0, -0.012), edge(k + 1, 0, -0.012)], 0.8);
    }
    gleam(b, R, H, -1.0, 0.42, 0.12, 0.5);
  }));
  phones(b, MUSTARD);
  const n = far() ? 6 : 10;
  b.use(CHROME, GLOSS).tube(Array.from({ length: n + 1 }, (_, k): Vec3 => { const a = 0.06 + (k / n) * (Math.PI - 0.12); return [Math.cos(a) * 0.268, 0.212 + Math.sin(a) * 0.276, -0.004 - Math.sin(a) * 0.02]; }), 0.012, 6);
  b.move(-0.268, 0.24, -0.01, () => {
    b.use(CHROME, GLOSS).tube([[0, -0.03, 0], [-0.016, 0.09, -0.012], [-0.034, 0.2, -0.03]], [0.0095, 0.0065, 0.0055], 5);
    gloss(b, MINT).move(-0.036, 0.214, -0.032, () => b.ball(0.022, 0.022, 0.022));
  });
  return b.build(0.25);
};

/** La manche de la combinaison, sa bande claire ; la main est nue. */
const sleeve = (): MeshData => {
  const b = new Builder(5821);
  dyed(b).tube([[0, 0.014, 0], [0.01, -0.07, 0.001], [0.012, -0.128, 0.007]], [0.047, 0.045, 0.046], 9);
  b.move(0, 0.014, 0, () => b.ball(0.047));
  gloss(b, SHELLAC).tube([[0.009, -0.062, 0.001], [0.011, -0.09, 0.003]], [0.05, 0.05], 9);
  gloss(b, MINT).tube([[0.012, -0.122, 0.007], [0.012, -0.144, 0.009]], [0.053, 0.05], 9);
  b.use(WHITE, SKIN).move(0.012, -0.172, 0.011, () => b.ball(0.038, 0.041, 0.04, { detail: 2 }));
  if (!far()) b.move(0, -0.163, 0.045, () => b.ball(0.014, 0.018, 0.014));
  return b.build(0.2);
};
/** La jambe de la combinaison dans une botte de caoutchouc. */
const wader = (): MeshData => {
  const b = new Builder(5822);
  dyed(b).tube([[0, 0.03, 0], [0, -0.07, 0], [0, -0.14, 0]], [0.064, 0.06, 0.056], 10);
  if (!far()) gloss(b, SHELLAC).tube([[0, -0.064, 0], [0, -0.088, 0]], [0.063, 0.0615], 10);
  gloss(b, MINT).lathe(far() ? [[0.056, -0.21], [0.066, -0.118], [0.05, -0.108]] : [[0.057, -0.215], [0.055, -0.165], [0.06, -0.13], [0.07, -0.126], [0.071, -0.112], [0.058, -0.108]], 11);
  boot(b, MINT, SHELLAC);
  return b.build(0.2);
};

/** Un bac de plastique moulé, sa poignée, la récolte. */
const crate = (): MeshData => {
  const b = new Builder(5831);
  const plan = (w: number, d: number, y: number): Vec3[] => {
    const c = Math.min(w, d) * 0.24;
    return [[w - c, y, d], [w, y, d - c], [w, y, -d + c], [w - c, y, -d], [-w + c, y, -d], [-w, y, -d + c], [-w, y, d - c], [-w + c, y, d]] as Vec3[];
  };
  const wall = (low: Vec3[], high: Vec3[], light = 1): void => low.forEach((_, k) => { const j = (k + 1) % low.length; b.face([low[k], low[j], high[j], high[k]], light * (k % 2 ? 1 : 1.03)); });
  const [foot, lip] = [plan(0.066, 0.046, -0.138), plan(0.092, 0.066, -0.052)];
  gloss(b, SEA);
  wall(foot, lip);
  b.face([...foot].reverse(), 0.8);
  gloss(b, SHELLAC);
  const [r0, r1, r2] = [plan(0.1, 0.074, -0.06), plan(0.1, 0.074, -0.042), plan(0.086, 0.06, -0.042)];
  wall(r0, r1);
  wall(r1, r2, 1.06);
  if (!far()) {
    wall(plan(0.09, 0.064, -0.06), r0, 0.85);
    // Les nervures du moule.
    gloss(b, '#8fd6de');
    for (const s of [-1, 1]) for (const x of [-0.044, 0, 0.044]) b.move(x, -0.098, s * 0.058, () => b.pitch(s * 0.23, () => b.box(0.016, 0.07, 0.008, { bevel: 0, middle: true })));
  }
  b.use('#6d4a38', STILL).face([...plan(0.086, 0.06, -0.058)]);
  for (let k = 0; k < (far() ? 4 : 7); k++) {
    const a = k * 2.4;
    const f = k ? 0.03 + (k % 3) * 0.012 : 0;
    b.use(['#e23b4e', '#f39a35', '#8fc94a'][k % 3], { vary: 0.05, snow: 0 }).move(Math.sin(a) * f * 1.3, -0.042 + (k ? 0 : 0.016), Math.cos(a) * f * 0.8, () => b.lathe([[0, -0.024], [0.023, -0.014], [0.026, 0.006], [0.014, 0.022], [0, 0.025]], 7));
  }
  // La poignée tourne sur deux boutons.
  gloss(b, SHELLAC).tube([[-0.107, -0.046, 0], [-0.084, 0.006, 0], [-0.045, 0.028, 0], [0.045, 0.028, 0], [0.084, 0.006, 0], [0.107, -0.046, 0]], 0.0095, 6);
  gloss(b, MUSTARD).tube([[-0.038, 0.028, 0], [0.038, 0.028, 0]], 0.0155, 7);
  return b.build(0.2);
};

/** Le manche : une poignée à la couleur du joueur, bourrelets compris, puis du plastique clair. */
function shaft(b: Builder, low: number, high: number, r = 0.0165): void {
  gloss(b, SHELLAC).tube([[0, 0.07, 0], [0, high, 0]], [r, r * 0.92], 7);
  if (far()) return void dyed(b).lathe([[r * 1.3, low], [r * 1.25, 0.075]], 7);
  dyed(b).lathe([[0, low - 0.006], [r * 1.45, low], [r * 1.5, low + 0.018], [r * 1.15, low + 0.03], [r * 1.24, 0.066], [r * 1.05, 0.078]], 8);
  gloss(b, MUSTARD).lathe([[r * 1.35, 0.074], [r * 1.35, 0.09]], 8);
}
/** Une hache au fer chromé, tout en courbe. */
const axe = (): MeshData => {
  const b = new Builder(5841);
  shaft(b, -0.15, 0.36);
  b.move(0, 0.3, 0, () => {
    b.use(CHROME, GLOSS);
    b.turn(-Math.PI / 2, () => {
      const [top, low]: Array<Array<readonly [number, number]>> = [[[-0.06, 0.03], [0.02, 0.036], [0.09, 0.058], [0.138, 0.086]], [[-0.06, -0.03], [0.02, -0.036], [0.09, -0.062], [0.138, -0.092]]];
      for (const s of [-1, 1]) for (let k = 1; k < 4; k++) {
        const t = [0.024, 0.025, 0.018, 0.012];
        const quad: Vec3[] = [[low[k - 1][0], low[k - 1][1], s * t[k - 1]], [low[k][0], low[k][1], s * t[k]], [top[k][0], top[k][1], s * t[k]], [top[k - 1][0], top[k - 1][1], s * t[k - 1]]];
        b.use(k === 2 ? SHINY[1] : SHINY[2], GLOSS).face(s > 0 ? quad : quad.reverse());
        const [p, q] = [top, low].map((line): Vec3[] => [[line[k - 1][0], line[k - 1][1], t[k - 1]], [line[k][0], line[k][1], t[k]], [line[k][0], line[k][1], -t[k]], [line[k - 1][0], line[k - 1][1], -t[k - 1]]]);
        if (s > 0) { b.use(CHROME, GLOSS).face(p); b.face([...q].reverse()); }
      }
      // Le tranchant, poli.
      b.use(SHINY[0], GLOSS);
      for (const s of [-1, 1]) {
        const quad: Vec3[] = [[0.138, -0.092, s * 0.012], [0.168, -0.076, 0], [0.18, 0, 0], [0.168, 0.07, 0], [0.138, 0.086, s * 0.012]];
        b.face(s > 0 ? quad : quad.reverse());
      }
      b.use(CHROME, GLOSS).face([[-0.06, -0.03, -0.024], [-0.06, -0.03, 0.024], [-0.06, 0.03, 0.024], [-0.06, 0.03, -0.024]]);
    });
    gloss(b, MUSTARD).lathe([[0.027, 0.034], [0.027, 0.056], [0, 0.06]], 8);
  });
  return b.build(0);
};
/** Un pic chromé, courbé comme une aile de voiture. */
const pick = (): MeshData => {
  const b = new Builder(5842);
  shaft(b, -0.15, 0.37);
  b.use(CHROME, GLOSS).tube([[0, 0.29, 0.225], [0, 0.345, 0.14], [0, 0.365, 0.05], [0, 0.365, -0.04], [0, 0.35, -0.11], [0, 0.325, -0.165]], [0.003, 0.02, 0.031, 0.031, 0.023, 0.012], 7);
  if (!far()) b.use(SHINY[0], GLOSS).tube([[0, 0.31, 0.2], [0, 0.366, 0.13], [0, 0.39, 0.05], [0, 0.39, -0.04]], [0.002, 0.007, 0.01, 0.008], 4);
  gloss(b, MUSTARD).move(0, 0.332, 0, () => b.lathe([[0.03, 0], [0.04, 0.008], [0.04, 0.06], [0.028, 0.07], [0, 0.072]], 9));
  return b.build(0);
};
const hoe = (): MeshData => {
  const b = new Builder(5843);
  shaft(b, -0.17, 0.44, 0.016);
  b.use(CHROME, GLOSS).tube([[0, 0.425, 0], [0, 0.462, 0.026], [0, 0.45, 0.066]], [0.018, 0.016, 0.014], 6);
  b.move(0, 0.455, 0.05, () => b.pitch(1.95, () => {
    blade(b, [[0, 0.022, 0.014], [0.03, 0.062, 0.015], [0.1, 0.084, 0.01]]);
    b.use(SHINY[0], GLOSS);
    blade(b, [[0.1, 0.084, 0.01], [0.14, 0.08, 0.002], [0.152, 0.05, 0]]);
  }));
  gloss(b, MUSTARD).move(0, 0.392, 0, () => b.lathe([[0.018, 0], [0.026, 0.006], [0.026, 0.034], [0.018, 0.04]], 8));
  return b.build(0);
};
/** Un maillet : la tête chromée, une face de caoutchouc. */
const hammer = (): MeshData => {
  const b = new Builder(5844);
  shaft(b, -0.12, 0.25);
  b.move(0, 0.27, 0, () => {
    b.pitch(Math.PI / 2, () => {
      chromed(b, [[0.034, -0.05], [0.05, -0.034], [0.052, 0.03], [0.044, 0.05], [0.058, 0.064], [0.06, 0.1], [0.044, 0.108], [0, 0.11]], 10);
      gloss(b, RUBBER).lathe([[0, -0.108], [0.044, -0.104], [0.054, -0.09], [0.05, -0.058], [0.034, -0.048]], 10);
    });
    gloss(b, MUSTARD).lathe([[0.028, 0.046], [0.024, 0.06], [0, 0.066]], 8);
  });
  return b.build(0);
};

// ------------------------------------------------------- le chasseur : l'éclaireur radio

/** Un grand col ouvert, posé sur les épaules. */
function lapels(b: Builder, color: string): void {
  gloss(b, color).lathe(far() ? [[0.116, 0.212], [0.09, 0.256]] : [[0.12, 0.205], [0.122, 0.213], [0.1, 0.252], [0.082, 0.252]], 14);
  for (const s of [-1, 1]) {
    const flap: Vec3[] = [[s * 0.012, 0.226, 0.1], [s * 0.036, 0.142, 0.128], [s * 0.084, 0.176, 0.108], [s * 0.088, 0.226, 0.074]];
    b.face(s > 0 ? flap : flap.reverse(), 1.04);
  }
}
const JACKET: Ring = [[0.152, -0.05], [0.118, 0.055], [0.121, 0.14], [0.112, 0.2], [0.07, 0.245]];
/** La veste de toile : quatre poches, un col, la sangle du poste. */
const scout0 = (): MeshData => {
  const b = new Builder(5851);
  tunic(b, JACKET, SHELLAC);
  lapels(b, PETROL);
  for (const s of [-1, 1]) {
    pocket(b, JACKET, s * 0.62, -0.008, 0.066, 0.056, () => dyed(b, '#efe4d8'), () => gloss(b, SHELLAC));
    if (!far()) pocket(b, JACKET, s * 0.66, 0.112, 0.05, 0.046, () => dyed(b, '#efe4d8'), () => gloss(b, SHELLAC));
  }
  belt(b, 0.042, 0.124, TEAK, 0.03);
  b.move(0, 0.057, 0.126, () => { b.use(CHROME, GLOSS); pad(b, 0.024, 0.02, 0.014, 9); });
  strap(b, 0.133, '#7d5232', -1);
  if (!far()) for (const y of [0.1, 0.012, -0.022]) b.use(SHINY[0], GLOSS).move(...onto(JACKET, 0, y, 0.002), () => b.ball(0.0085, 0.0085, 0.006, { detail: 0 }));
  return b.build(0.35);
};
/** Le gilet rembourré, trois boudins l'un sur l'autre, un col qui tient chaud. */
const scout1 = (): MeshData => {
  const b = new Builder(5852);
  tunic(b, [[0.146, -0.05], [0.114, 0.05], [0.112, 0.14], [0.108, 0.2], [0.07, 0.245]], SHELLAC);
  const puffs: ReadonlyArray<readonly [number, number, number, number]> = [[0.002, 0.056, 0.136, 0.13], [0.058, 0.112, 0.13, 0.131], [0.114, 0.168, 0.131, 0.128], [0.17, 0.222, 0.128, 0.1]];
  puffs.forEach(([y0, y1, r0, r1], k) => {
    const m = (y0 + y1) / 2;
    dyed(b, k % 2 ? WHITE : '#f3ebe2').lathe(far() ? [[r0, y0], [Math.max(r0, r1) + 0.014, m], [r1, y1]] : [[r0 - 0.008, y0], [r0 + 0.012, y0 + 0.013], [r1 + 0.012, y1 - 0.013], [r1 - 0.012, y1]], 16);
  });
  dyed(b).lathe(far() ? [[0.12, 0.214], [0.116, 0.262]] : [[0.1, 0.214], [0.122, 0.222], [0.126, 0.24], [0.114, 0.258], [0.092, 0.256]], 14);
  // La fermeture, ouverte au col sur un foulard.
  gloss(b, SHELLAC);
  b.face([[-0.013, 0.004, 0.152], [0.013, 0.004, 0.152], [0.013, 0.15, 0.148], [-0.013, 0.15, 0.148]]);
  b.face([[-0.013, 0.15, 0.148], [0.013, 0.15, 0.148], [0.03, 0.242, 0.126], [-0.03, 0.242, 0.126]]);
  if (!far()) b.move(0, 0.152, 0.156, () => chromed(b, [[0, -0.013], [0.012, -0.009], [0.012, 0.009], [0, 0.013]], 7));
  for (const s of [-1, 1]) b.move(s * 0.088, 0.03, 0.118, () => b.turn(s * 0.64, () => { gloss(b, PETROL).box(0.058, 0.05, 0.03, { bevel: 0.01, middle: true }); if (!far()) gloss(b, SHELLAC).move(0, 0.012, 0.007, () => b.box(0.062, 0.02, 0.026, { bevel: 0.005, middle: true })); }));
  // Une bande claire d'une épaule à l'autre.
  strap(b, 0.143, '#7d5232', -1);
  return b.build(0.35);
};

/** Le casque rond, ses lunettes relevées, et l'aileron qui file vers l'arrière. */
const goggled = (): MeshData => {
  const b = new Builder(5861);
  const [R, H] = [0.252, 0.212];
  b.move(0, 0.272, -0.014, () => b.pitch(-0.12, () => {
    dyed(b).lathe([[R * 0.985, -0.04], ...cap(R, H)], 20);
    // L'aileron d'une voiture de rêve.
    b.turn(Math.PI / 2, () => {
      gloss(b, SHELLAC).slab([[-0.17, 0.145], [-0.06, 0.196], [0.08, 0.186], [0.19, 0.12], [0.25, 0.02], [0.37, 0.12], [0.27, 0.21], [0.08, 0.256], [-0.07, 0.232]], 0.026);
    });
    gleam(b, R, H, -1.0, 0.52, 0.13, 0.5);
    gloss(b, PETROL).lathe(far() ? [[0.262, 0.004], [0.258, 0.046]] : [[0.25, -0.002], [0.263, 0.004], [0.26, 0.044], [0.246, 0.05]], 18);
    // Les lunettes, remontées sur le front.
    for (const s of [-1, 1]) {
      b.turn(s * 0.31, () => b.move(0, 0.05, 0.252, () => b.pitch(-0.2, () => b.pitch(Math.PI / 2, () => {
        chromed(b, far() ? [[0.066, -0.012], [0.052, 0.034]] : [[0.066, -0.012], [0.068, 0.012], [0.06, 0.032], [0.05, 0.034], [0.05, 0.02]], 14);
        gloss(b, SEA).lathe([[0.053, 0.022], [0.03, 0.03], [0, 0.033]], 12);
      }))));
      if (!far()) b.use('#f2fdff', STILL).turn(s * 0.31, () => b.move(0, 0.05, 0.252, () => b.pitch(-0.2, () => b.roll(0.7, () => b.face([[-0.026, 0.004, 0.035], [0.022, 0.004, 0.035], [0.017, 0.016, 0.035], [-0.02, 0.016, 0.035]])))));
    }
  }));
  // Les oreillettes.
  for (const s of [-1, 1]) b.move(s * 0.222, 0.196, -0.002, () => b.roll(-s * (Math.PI / 2 + 0.12), () => {
    gloss(b, PETROL).lathe(far() ? [[0.07, 0], [0.05, 0.032]] : [[0.066, -0.01], [0.074, 0.008], [0.066, 0.026], [0.04, 0.034]], 12);
    b.use(CHROME, GLOSS).lathe([[0.034, 0.03], [0.026, 0.046], [0, 0.049]], 9);
  }));
  return b.build(0.25);
};
/** Le béret qui retombe d'un côté, les écouteurs par-dessus. */
const beret = (): MeshData => {
  const b = new Builder(5862);
  b.move(0, 0.276, -0.012, () => b.pitch(-0.1, () => {
    gloss(b, PETROL).lathe(far() ? [[0.24, -0.02], [0.246, 0.04]] : [[0.232, -0.02], [0.247, -0.014], [0.25, 0.02], [0.238, 0.04]], 18);
    dyed(b).lathe(far() ? [[0.232, 0.02], [0.18, 0.1], [0, 0.14]] : [[0.24, 0.03], [0.2, 0.11], [0, 0.16]], 14);
    // La galette penche sur l'oreille.
    b.move(0.022, 0.03, -0.02, () => b.roll(-0.26, () => {
      dyed(b).lathe(far() ? [[0.225, 0], [0.266, 0.052], [0.2, 0.13], [0, 0.172]] : [[0.21, -0.012], [0.246, 0.012], [0.268, 0.048], [0.26, 0.078], [0.22, 0.114], [0.15, 0.148], [0.07, 0.168], [0, 0.172]], 18);
      dyed(b).tube([[0, 0.16, 0], [-0.004, 0.186, -0.004], [0.012, 0.208, -0.014]], [0.018, 0.0115, 0.009], 6);
    }));
    // Une pastille au-dessus de l'œil.
    b.turn(-0.55, () => b.move(0, 0.03, 0.247, () => b.pitch(-0.1, () => { gloss(b, SHELLAC); pad(b, 0.036, 0.036, 0.012, 10); if (!far()) b.move(0, 0, 0.007, () => { gloss(b, MUSTARD); bulb(b, 0.02, 0.011, 8); }); })));
  }));
  phones(b, SHELLAC, 0.18);
  // L'arceau passe derrière la nuque.
  const n = far() ? 5 : 9;
  b.use(CHROME, GLOSS).tube(Array.from({ length: n + 1 }, (_, k): Vec3 => { const a = 1.72 + (k / n) * (TAU - 3.44); return [Math.sin(a) * 0.262, 0.18 - Math.sin((k / n) * Math.PI) * 0.03, Math.cos(a) * 0.262 - 0.012]; }), 0.011, 5);
  return b.build(0.25);
};

/** La manche étroite, un galon, un gant de cuir. */
const scoutArm = (): MeshData => {
  const b = new Builder(5871);
  dyed(b).tube([[0, 0.014, 0], [0.009, -0.07, 0.001], [0.012, -0.13, 0.007]], [0.045, 0.041, 0.041], 9);
  b.move(0, 0.014, 0, () => b.ball(0.045));
  if (!far()) gloss(b, SHELLAC).tube([[0.006, -0.036, 0], [0.008, -0.048, 0.001]], [0.0465, 0.046], 9);
  gloss(b, SHELLAC).tube([[0.012, -0.112, 0.005], [0.012, -0.13, 0.007]], [0.0475, 0.0475], 9);
  gloss(b, TEAK).tube([[0.012, -0.128, 0.007], [0.012, -0.15, 0.009]], [0.044, 0.038], 9);
  mitt(b, TEAK, 0.041);
  return b.build(0.2);
};
/** Un pantalon étroit dans de hautes bottes lacées. */
const scoutLeg = (): MeshData => {
  const b = new Builder(5872);
  gloss(b, PETROL).tube([[0, 0.03, 0], [0, -0.08, 0], [0, -0.13, 0]], [0.059, 0.052, 0.05], 9);
  gloss(b, SHELLAC).lathe(far() ? [[0.052, -0.21], [0.058, -0.105]] : [[0.053, -0.215], [0.05, -0.17], [0.054, -0.118], [0.061, -0.114], [0.06, -0.098], [0.05, -0.096]], 10);
  if (!far()) {
    gloss(b, TEAK);
    for (const y of [-0.132, -0.153, -0.174]) b.move(0, y, 0.052, () => b.box(0.036, 0.007, 0.007, { bevel: 0, middle: true }));
  }
  boot(b, SHELLAC, TEAK, 0.054, 0.066, 1.5);
  return b.build(0.2);
};

/** La carabine de plastique et d'acier : le canon vers +z, la main droite à l'origine, la gauche vers z = 0,17. */
const carbine = (): MeshData => {
  const b = new Builder(5881);
  const along = (y: number, draw: () => void): Builder => b.move(0, y, 0, () => b.pitch(Math.PI / 2, draw));
  // Le corps, et sa plaque à la couleur du joueur.
  gloss(b, SHELLAC).move(0, 0.052, 0.045, () => b.box(0.05, 0.062, 0.19, { bevel: 0.013, middle: true }));
  dyed(b).move(0, 0.05, 0.05, () => b.box(0.058, 0.03, 0.13, { bevel: 0, middle: true }));
  gloss(b, RUBBER).move(0, -0.006, -0.006, () => b.pitch(0.24, () => b.box(0.034, 0.088, 0.044, { bevel: 0.01, middle: true })));
  // La crosse, évidée d'un trait, et sa plaque de couche.
  b.turn(-Math.PI / 2, () => {
    gloss(b, TEAK).slab([[-0.045, 0.076], [-0.15, 0.07], [-0.152, -0.028], [-0.112, -0.022], [-0.045, 0.028]], 0.038);
    b.use(CHROME, GLOSS).slab([[-0.15, 0.074], [-0.164, 0.068], [-0.166, -0.026], [-0.152, -0.032]], 0.042);
  });
  // Le garde-main cannelé, le canon, sa bouche en trompette.
  along(0.052, () => {
    dyed(b).lathe(far() ? [[0.03, 0.135], [0.028, 0.245]] : [[0.026, 0.135], [0.034, 0.144], [0.031, 0.244]], 9);
    if (!far()) for (const z of [0.158, 0.184, 0.21]) gloss(b, SHELLAC).lathe([[0.0325, z], [0.037, z + 0.005], [0.0315, z + 0.014]], 9);
    chromed(b, far() ? [[0.017, 0.24], [0.017, 0.35]] : [[0.017, 0.24], [0.017, 0.345]], 8, 1);
    gloss(b, MINT).lathe(far() ? [[0.017, 0.335], [0.033, 0.38], [0, 0.375]] : [[0.022, 0.336], [0.02, 0.35], [0.034, 0.378], [0.022, 0.38], [0.012, 0.36]], 9);
    if (!far()) for (const z of [0.272, 0.296]) b.use(SHINY[0], GLOSS).lathe([[0.016, z], [0.028, z + 0.0055], [0.016, z + 0.011]], 8);
  });
  // La lunette de visée, sur ses deux colliers.
  along(0.117, () => {
    gloss(b, PETROL).lathe(far() ? [[0.024, -0.04], [0.021, 0.08], [0.031, 0.13]] : [[0.026, -0.044], [0.027, -0.014], [0.019, 0], [0.019, 0.075], [0.031, 0.1], [0.031, 0.134]], 9);
    b.use('#c8f3f6', GLOSS).lathe([[0.027, 0.128], [0, 0.134]], 9);
    gloss(b, RUBBER).pitch(Math.PI, () => b.lathe([[0.022, 0.036], [0, 0.04]], 8));
  });
  for (const z of [0.008, 0.066]) b.use(CHROME, GLOSS).move(0, 0.09, z, () => b.box(0.018, 0.028, 0.02, { bevel: 0, middle: true }));
  // Le chargeur, courbé vers l'avant.
  gloss(b, MUSTARD).move(0, 0.005, 0.088, () => b.pitch(-0.12, () => b.box(0.034, 0.056, 0.046, { bevel: 0, middle: true })));
  b.move(0, -0.038, 0.1, () => b.pitch(-0.42, () => b.box(0.034, 0.05, 0.046, { bevel: 0, middle: true })));
  if (!far()) b.use(CHROME, GLOSS).tube([[0, 0.018, 0.024], [0, -0.012, 0.03], [0, -0.012, 0.056], [0, 0.018, 0.062]], 0.005, 4);
  return b.build(0);
};
/** Le poste de radio dans le dos : haut-parleur, cadran, chargeurs de rechange, et la longue antenne qui plie. */
const radio = (): MeshData => {
  const b = new Builder(5882);
  gloss(b, MINT).move(0, 0.002, -0.006, () => b.box(0.19, 0.196, 0.086, { bevel: 0.024, middle: true }));
  // Le couvercle à la couleur du joueur, que l'on voit d'en haut.
  dyed(b).move(0, 0.082, -0.008, () => b.box(0.2, 0.06, 0.098, { bevel: 0.022, middle: true }));
  b.turn(Math.PI, () => b.move(0, 0, 0.049, () => {
    b.move(-0.036, -0.014, 0, () => {
      gloss(b, SHELLAC);
      pad(b, 0.05, 0.05, 0.012, 14);
      if (!far()) for (const y of [-0.024, -0.008, 0.008, 0.024]) gloss(b, PETROL).move(0, y, 0.0115, () => b.box(0.066 - Math.abs(y) * 0.9, 0.0065, 0.006, { bevel: 0, middle: true }));
    });
    b.use('#ffcf7a', LIT).move(0.05, 0.02, 0.0005, () => b.face([[-0.026, -0.014, 0], [0.026, -0.014, 0], [0.026, 0.014, 0], [-0.026, 0.014, 0]]));
    if (!far()) for (const x of [0.035, 0.066]) b.move(x, -0.034, 0, () => b.pitch(Math.PI / 2, () => chromed(b, [[0.013, 0], [0.012, 0.014], [0, 0.016]], 8)));
  }));
  // L'antenne sort du coin et se courbe sous son poids.
  b.move(0.078, 0.1, -0.012, () => {
    gloss(b, RUBBER).lathe([[0.02, 0], [0.016, 0.026], [0.009, 0.05]], 8);
    b.use(CHROME, GLOSS).tube([[0, 0.04, 0], [0.04, 0.2, -0.085], [0.075, 0.36, -0.13], [0.1, 0.5, -0.17], [0.115, 0.6, -0.25]], [0.0085, 0.0075, 0.0065, 0.0055, 0.0045], 5);
    dyed(b).move(0.116, 0.606, -0.258, () => b.ball(0.02, 0.02, 0.02, { detail: 0 }));
    // Un long fanion pointu : de haut, c'est lui qui dit l'éclaireur.
    const flag: Vec3[] = [[0.098, 0.49, -0.168], [0.115, 0.592, -0.243], [0.06, 0.5, -0.36], [0.02, 0.44, -0.47]];
    const back = flag.map(([x, y, z]): Vec3 => [x + 0.006, y, z]);
    b.use(WHITE, TEAM).face([flag[0], flag[1], flag[2]]);
    b.face([flag[0], flag[2], flag[3]], 0.94);
    b.face([back[2], back[1], back[0]], 0.9);
    b.face([back[3], back[2], back[0]], 0.85);
  });
  return b.build(0.1);
};
/** Une balle traçante : une goutte de lumière et sa longue traîne. */
const tracer = (): MeshData => {
  const b = new Builder(5883);
  b.use('#fff3c4', LIT).lathe([[0.011, 0.3], [0.02, 0.4], [0.018, 0.45], [0, 0.5]], 8);
  b.use('#ffc23d', LIT).lathe([[0.0125, 0.06], [0.0155, 0.24], [0.011, 0.3]], 7);
  b.use('#ff8a2a', LIT).lathe([[0, -0.5], [0.007, -0.24], [0.0125, 0.06]], 6);
  return b.build(0);
};

// ------------------------------------------------------- le guerrier : le démineur

/** Le corps joufflu : la toile rembourrée, une épaule ronde de chaque côté, un gros col ouvert devant. */
function padded(b: Builder, cloth: string, plates: (s: number) => void): void {
  b.size(1.1, 1, 0.98, () => {
    gloss(b, cloth).lathe(far() ? [[0, -0.08], [0.16, -0.07], [0.166, 0.02], [0.152, 0.13], [0.142, 0.195], [0.08, 0.25]] : [[0, -0.084], [0.12, -0.08], [0.17, -0.045], [0.17, -0.012], [0.155, 0.016], [0.166, 0.036], [0.15, 0.075], [0.142, 0.195], [0.08, 0.25]], 15);
  });
  for (const s of [-1, 1]) b.move(s * 0.172, 0.2, 0, () => b.roll(-s * 0.55, () => plates(s)));
}
/** Le col : un boudin qui monte derrière la nuque et s'abaisse sous le menton. */
function gorget(b: Builder, r: number, thick: number, draw: () => void): void {
  const n = far() ? 8 : 13;
  draw();
  // La couture est derrière, et se recouvre : un tuyau ne se referme pas tout seul.
  b.tube(Array.from({ length: n + 2 }, (_, k): Vec3 => { const a = Math.PI + (k / n) * TAU; return [Math.sin(a) * r, 0.25 - Math.cos(a) * 0.022, Math.cos(a) * r * 0.94]; }), far() ? thick + 0.007 : thick, 6);
}
/** Une grande plaque d'émail sur la poitrine, un cadran, un tuyau. */
const bomb0 = (): MeshData => {
  const b = new Builder(5901);
  padded(b, SHELLAC, () => {
    dyed(b).size(1, 1, 1.12, () => b.lathe(far() ? [[0.09, -0.04], [0.074, 0.03], [0, 0.062]] : [[0.086, -0.044], [0.092, -0.03], [0.074, 0.028], [0.042, 0.055], [0, 0.063]], 12));
    if (!far()) b.move(0, 0.058, 0, () => chromed(b, [[0.02, 0], [0.016, 0.012], [0, 0.016]], 8));
    gloss(b, MINT).move(0, -0.052, 0, () => b.size(1, 1, 1.12, () => b.lathe(far() ? [[0.09, 0], [0.09, 0.022]] : [[0.086, -0.002], [0.095, 0.008], [0.088, 0.024]], 12)));
  });
  // Le plastron, son liseré, le cadran.
  b.move(0, 0.118, 0.106, () => b.pitch(-0.1, () => {
    gloss(b, MINT);
    b.pitch(Math.PI / 2, () => b.size(0.13, 0.03, 0.093, () => b.lathe([[1, 0], [0.98, 0.9], [0.84, 1]], 15)));
    b.move(0, 0.002, 0.012, () => { dyed(b); pad(b, 0.117, 0.081, 0.056, 15); });
    b.move(0.046, 0.012, 0.055, () => b.turn(0.34, () => {
      b.pitch(Math.PI / 2, () => chromed(b, [[0.036, -0.012], [0.036, 0.01], [0.028, 0.014], [0.026, 0.008]], 11));
      b.use('#ffe9b8', LIT).move(0, 0, 0.0085, () => b.face(Array.from({ length: 9 }, (_, k): Vec3 => [Math.sin((k / 9) * -TAU) * 0.027, Math.cos((k / 9) * TAU) * 0.027, 0])));
      if (!far()) b.use('#c8442c', STILL).move(0, 0, 0.011, () => b.roll(-0.7, () => b.face([[-0.0035, -0.008, 0], [0.0035, -0.008, 0], [0.0015, 0.022, 0], [-0.0015, 0.022, 0]])));
    }));
  }));
  // Le tuyau fait le tour du flanc jusqu'à la pile.
  gloss(b, STEEL).tube([[0.076, 0.088, 0.166], [0.13, 0.05, 0.158], [0.19, 0.045, 0.07], [0.19, 0.05, -0.06], [0.13, 0.065, -0.155], [0.06, 0.07, -0.162]], 0.0165, 6);
  // Les cuissards : des plaques rondes autour des hanches.
  dyed(b, '#f4ece2');
  round(far() ? 4 : 6, (a) => b.turn(a, () => b.move(0, -0.032, 0.158, () => b.pitch(Math.PI / 2 - 0.12, () => b.size(far() ? 0.09 : 0.07, 0.036, 0.056, () => b.lathe([[1, 0], [0.8, 0.68], [0, 1]], 9))))), far() ? 0 : Math.PI / 6, TAU + (far() ? 0 : Math.PI / 6));
  gorget(b, 0.142, 0.036, () => gloss(b, MINT));
  return b.build(0.35);
};
/** Trois lames rondes qui se recouvrent, comme un tatou ; deux gros boutons de chrome. */
const bomb1 = (): MeshData => {
  const b = new Builder(5902);
  padded(b, SHELLAC, () => {
    for (const [y, r, tint] of [[-0.05, 0.098, 0], [-0.014, 0.084, 1]] as const) {
      if (tint) gloss(b, SHELLAC);
      else dyed(b);
      b.move(0, y, 0, () => b.size(1, 1, 1.1, () => b.lathe(far() ? [[r, 0], [r * 0.8, 0.046], [0, 0.07]] : [[r * 0.94, -0.004], [r, 0.006], [r * 0.76, 0.05], [0, 0.072]], 12)));
    }
    b.move(0, 0.052, 0, () => (far() ? b.use(CHROME, GLOSS).lathe([[0.026, 0], [0, 0.02]], 7) : chromed(b, [[0.026, 0], [0.022, 0.014], [0, 0.02]], 9)));
  });
  b.size(1.1, 1, 0.98, () => {
    const row = (y: number, r: number, h: number, draw: () => void): void => {
      draw();
      b.lathe(far() ? [[r, y], [r - 0.012, y + h]] : [[r - 0.012, y - 0.004], [r + 0.002, y + 0.006], [r - 0.016, y + h]], 15);
    };
    row(0.142, 0.168, 0.07, () => dyed(b));
    row(0.092, 0.176, 0.066, () => gloss(b, MINT));
    row(0.042, 0.182, 0.066, () => dyed(b));
    if (!far()) row(-0.05, 0.19, 0.046, () => gloss(b, STEEL));
  });
  // La fermeture centrale et ses deux boutons.
  for (const y of [0.158, 0.075]) b.move(0, y, y > 0.1 ? 0.158 : 0.174, () => b.pitch(Math.PI / 2 - 0.1, () => chromed(b, far() ? [[0.034, 0], [0, 0.026]] : [[0.036, -0.006], [0.036, 0.01], [0.026, 0.022], [0, 0.026]], 11)));
  gorget(b, 0.142, 0.034, () => dyed(b));
  return b.build(0.35);
};

/** Le casque en œuf, sa visière bleutée relevée au-dessus du front. */
const eggHelm = (): MeshData => {
  const b = new Builder(5911);
  const [R, H, open] = [0.262, 0.268, 1.14];
  b.move(0, 0.23, -0.02, () => b.pitch(-0.1, () => {
    // La coque : une calotte à partir du front ; dessous, un couvre-nuque matelassé qui descend sur les joues.
    dyed(b).lathe(cap(R, H, 6, 0.24), 20);
    const n = far() ? 7 : 12;
    const side: Ring = far() ? [[0.246, -0.13], [0.25, 0.066]] : [[0.246, -0.135], [0.261, -0.035], [0.243, 0.072]];
    const at = (k: number, [r, y]: readonly [number, number]): Vec3 => { const a = open + (k / n) * (TAU - 2 * open); return [Math.sin(a) * r, y, Math.cos(a) * r]; };
    for (let k = 0; k < n; k++) for (let j = 1; j < side.length; j++) {
      gloss(b, PETROL).face([at(k, side[j - 1]), at(k + 1, side[j - 1]), at(k + 1, side[j]), at(k, side[j])]);
      if (k === 0 || k === n - 1) b.face([at(k + 1, side[j - 1]), at(k, side[j - 1]), at(k, side[j]), at(k + 1, side[j])], 0.7);
    }
    gloss(b, SHELLAC);
    ridge(b, R, H, 0, 0.055, 0.012, 1.3, Math.PI - 0.24, 7);
    // Un joint clair borde l'ouverture : le front, les joues, la nuque. D'un seul tenant, le tuyau se vrillerait aux coins.
    const around = (rows: ReadonlyArray<readonly [number, number, number]>): Vec3[] => rows.map(([a, y, r]) => [Math.sin(a) * r, y, Math.cos(a) * r]);
    const brow = ([[open, 0.004, 0.263], [1.05, 0.05, 0.262], [0.84, 0.068, 0.258], [0.4, 0.07, 0.257]] as const).filter((_, k) => !far() || k !== 2);
    gloss(b, SHELLAC).tube(around([...brow.map(([a, y, r]) => [-a, y, r] as const), ...[...brow].reverse()]), 0.02, 6);
    const n2 = far() ? 6 : 10;
    b.tube(around(Array.from({ length: n2 + 1 }, (_, k) => [open + (k / n2) * (TAU - 2 * open), -0.134, 0.248] as const)), 0.018, 5);
    for (const s of [-1, 1]) {
      b.tube(around([[s * open, 0.012, 0.263], [s * open, -0.06, 0.26], [s * open, -0.134, 0.25]]), 0.0195, 6);
      if (!far()) b.move(...around([[s * open, -0.136, 0.25]])[0], () => b.ball(0.0215, 0.0215, 0.0215, { detail: 1 }));
    }
    // La visière, relevée, tourne sur deux boutons à hauteur d'oreille.
    b.pitch(-0.98, () => {
      const [n1, m] = far() ? [5, 1] : [9, 2];
      const pane = (i: number, j: number, lift = 0): Vec3 => { const u = (i / n1) * 2 - 1; const v = (j / m) * 2 - 1; return upon(0.29, 0.29, u * 1.42, v * 0.3 * (1 - Math.abs(u) ** 2.2 * 0.72), lift); };
      for (let i = 0; i < n1; i++) for (let j = 0; j < m; j++) {
        const quad = [pane(i, j), pane(i + 1, j), pane(i + 1, j + 1), pane(i, j + 1)];
        gloss(b, i === 2 && !far() ? '#eefaff' : '#9ed6e6').face(quad);
        gloss(b, '#6fa9bc').face(quad.map(([x, y, z]): Vec3 => [x * 0.985, y * 0.985, z * 0.985]).reverse());
      }
      if (!far()) for (const j of [0, m]) b.use(CHROME, GLOSS).tube(Array.from({ length: n1 + 1 }, (_, i) => pane(i, j, 0.001)), 0.0075, 4);
    });
    for (const s of [-1, 1]) b.move(s * 0.25, 0.01, 0, () => b.roll((-s * Math.PI) / 2, () => chromed(b, far() ? [[0.052, 0], [0, 0.05]] : [[0.054, -0.01], [0.054, 0.022], [0.034, 0.036], [0.022, 0.05], [0, 0.053]], 11)));
  }));
  return b.build(0.25);
};
/** Le casque rond à crête chromée, deux petites lampes au front. */
const crested = (): MeshData => {
  const b = new Builder(5912);
  const [R, H] = [0.256, 0.206];
  b.move(0, 0.274, -0.014, () => b.pitch(-0.16, () => {
    dyed(b).lathe(cap(R, H), 20);
    gleam(b, R, H, -1.05, 0.42, 0.12, 0.46);
    // Le bourrelet du bord.
    gloss(b, SHELLAC).lathe(far() ? [[0.252, -0.024], [0.284, 0.002], [0.25, 0.032]] : [[0.248, -0.026], [0.274, -0.024], [0.286, -0.002], [0.276, 0.024], [0.25, 0.034]], 18);
    // La crête : une aile de voiture, du front à la nuque.
    const n = far() ? 6 : 11;
    const at = (k: number, up: number, x: number): Vec3 => { const u = k / n; const e = 0.6 + u * 2.42; const h = up * (0.006 + 0.119 * Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.62) * (u > 0.85 ? 1.0 - (u - 0.85) * 2.2 : 1)); return [x, Math.sin(e) * (H - 0.004 + h), Math.cos(e) * (R - 0.004 + h)]; };
    for (let k = 0; k < n; k++) {
      for (const s of [-1, 1]) for (const [u0, u1, w0, w1, c] of [[0, 0.55, 0.036, 0.026, 1], [0.55, 1, 0.026, 0.013, 0]] as const) {
        const quad = [at(k, u0, s * w0), at(k + 1, u0, s * w0), at(k + 1, u1, s * w1), at(k, u1, s * w1)];
        b.use(SHINY[c ? 2 : 0], GLOSS).face(s > 0 ? quad : quad.reverse(), c ? 0.9 : 1);
      }
      b.use(SHINY[0], GLOSS).face([at(k, 1, -0.013), at(k, 1, 0.013), at(k + 1, 1, 0.013), at(k + 1, 1, -0.013)], 1.05);
    }
    for (const [k, turned] of [[0, false], [n, true]] as const) {
      const end = [at(k, 0, -0.036), at(k, 0, 0.036), at(k, 0.55, 0.026), at(k, 1, 0.013), at(k, 1, -0.013), at(k, 0.55, -0.026)];
      b.use(SHINY[1], GLOSS).face(turned ? end.reverse() : end);
    }
    // Deux phares.
    for (const s of [-1, 1]) b.move(s * 0.118, 0.088, 0.196, () => b.turn(s * 0.24, () => b.pitch(Math.PI / 2 - 0.12, () => {
      chromed(b, far() ? [[0.03, -0.03], [0.046, 0.03], [0.03, 0.037]] : [[0.024, -0.036], [0.045, 0.004], [0.045, 0.036], [0.034, 0.036]], 10);
      b.use('#ffd98a', LIT).lathe([[0.036, 0.032], [0, 0.045]], 10);
    })));
  }));
  for (const s of [-1, 1]) b.move(s * 0.216, 0.17, -0.004, () => b.roll(-s * (Math.PI / 2 + 0.16), () => {
    gloss(b, SHELLAC).size(1.25, 1, 1, () => b.lathe(far() ? [[0.066, 0], [0.046, 0.034]] : [[0.06, -0.01], [0.07, 0.006], [0.064, 0.026], [0.036, 0.036]], 12));
    b.use(CHROME, GLOSS).lathe([[0.028, 0.032], [0.022, 0.044], [0, 0.047]], 8);
  }));
  return b.build(0.25);
};

/** La manche rembourrée, la coudière, un gant énorme. */
const bombArm = (): MeshData => {
  const b = new Builder(5921);
  b.move(0.008, 0, 0.002, () => {
    gloss(b, SHELLAC).lathe(far() ? [[0.05, -0.11], [0.056, -0.05], [0.05, 0.02], [0, 0.05]] : [[0.05, -0.112], [0.059, -0.088], [0.05, -0.068], [0.06, -0.044], [0.053, 0.014], [0, 0.048]], 10);
  });
  // Le poignet s'évase.
  b.move(0.012, 0, 0.008, () => dyed(b).lathe(far() ? [[0.052, -0.142], [0.066, -0.1]] : [[0.054, -0.146], [0.068, -0.102], [0.05, -0.094]], 10));
  mitt(b, PETROL, 0.057);
  return b.build(0.2);
};
/** La jambe rembourrée, la genouillère, une botte à bout chromé. */
const bombLeg = (): MeshData => {
  const b = new Builder(5922);
  gloss(b, SHELLAC).lathe(far() ? [[0.056, -0.2], [0.064, -0.08], [0.06, 0.03]] : [[0.062, -0.18], [0.054, -0.132], [0.066, -0.108], [0.06, 0.03]], 10);
  b.move(0, -0.098, 0.046, () => { dyed(b); pad(b, 0.046, 0.046, 0.034, 9); });
  gloss(b, PETROL).lathe(far() ? [[0.06, -0.22], [0.064, -0.176]] : [[0.058, -0.222], [0.068, -0.18], [0.056, -0.172]], 10);
  boot(b, PETROL, RUBBER, 0.061, 0.072, 1.42);
  b.use(CHROME, GLOSS).move(0, -0.252, 0.067, () => b.lathe(far() ? [[0.055, 0.024], [0, 0.078]] : [[0.054, 0.024], [0.053, 0.042], [0.036, 0.068], [0, 0.077]], 10));
  return b.build(0.2);
};

/** Le bâton électrique : deux pointes, et l'étincelle qui saute de l'une à l'autre. */
const prod = (): MeshData => {
  const b = new Builder(5931);
  dyed(b).lathe(far() ? [[0.03, -0.1], [0.024, 0.055]] : [[0, -0.108], [0.032, -0.098], [0.026, -0.07], [0.028, 0.05]], 9);
  gloss(b, MUSTARD).lathe(far() ? [[0.056, 0.05], [0.03, 0.078]] : [[0.026, 0.046], [0.06, 0.054], [0.052, 0.072], [0.024, 0.08]], 11);
  gloss(b, SHELLAC).tube([[0, 0.07, 0], [0, 0.29, 0]], [0.026, 0.024], 9);
  if (!far()) for (const y of [0.11, 0.16, 0.21]) dyed(b).move(0, y, 0, () => b.lathe([[0.025, 0], [0.0285, 0.003], [0.0275, 0.023]], 8));
  // Les isolateurs de porcelaine.
  gloss(b, MINT);
  for (const [y, r] of far() ? [[0.28, 0.046]] : [[0.262, 0.05], [0.286, 0.043], [0.308, 0.036]]) b.move(0, y, 0, () => b.lathe([[r * 0.6, 0], [r, 0.009], [r * 0.5, 0.023]], 10));
  for (const s of [-1, 1]) {
    b.use(CHROME, GLOSS).tube([[0, 0.318, s * 0.008], [0, 0.35, s * 0.05], [0, 0.4, s * 0.062], [0, 0.44, s * 0.052]], [0.016, 0.015, 0.012, 0.009], 6);
    b.use(SPARK, LIT).move(0, 0.452, s * 0.05, () => b.lathe([[0, -0.024], [0.019, -0.012], [0.019, 0.012], [0, 0.024]], 7));
  }
  b.use('#e6fbff', LIT).tube([[0, 0.452, -0.042], [0.008, 0.474, -0.02], [-0.008, 0.44, 0.002], [0.008, 0.472, 0.02], [0, 0.452, 0.042]], [0.004, 0.007, 0.007, 0.007, 0.004], 4);
  return b.build(0);
};
/** Le gros marteau pneumatique : un piston chromé, son soufflet, le pot d'échappement. */
const ram = (): MeshData => {
  const b = new Builder(5932);
  shaft(b, -0.13, 0.3, 0.02);
  b.move(0, 0.325, 0, () => b.pitch(Math.PI / 2, () => {
    // Le corps, de l'arrière (vers -y ici) à la face qui frappe.
    chromed(b, far() ? [[0, -0.13], [0.056, -0.09]] : [[0, -0.128], [0.036, -0.122], [0.06, -0.084]], 12);
    dyed(b).lathe(far() ? [[0.066, -0.094], [0.072, 0.03]] : [[0.058, -0.088], [0.069, -0.078], [0.073, 0.02], [0.058, 0.034]], 13);
    gloss(b, SHELLAC).lathe(far() ? [[0.078, -0.04], [0.078, -0.012]] : [[0.071, -0.044], [0.079, -0.038], [0.079, -0.014], [0.072, -0.01]], 13);
    gloss(b, RUBBER).lathe(far() ? [[0.054, 0.03], [0.054, 0.09]] : [[0.046, 0.03], [0.062, 0.04], [0.046, 0.05], [0.062, 0.06], [0.046, 0.07], [0.062, 0.08], [0.046, 0.09]], 9);
    chromed(b, far() ? [[0.05, 0.085], [0.078, 0.1], [0.076, 0.15], [0, 0.154]] : [[0.05, 0.086], [0.079, 0.1], [0.079, 0.14], [0.066, 0.152], [0, 0.154]], 13, 1);
  }));
  // Le tuyau d'air remonte du manche, le pot crache vers le ciel.
  gloss(b, STEEL).tube([[0.022, 0.1, -0.006], [0.05, 0.17, -0.03], [0.04, 0.26, -0.075], [0.012, 0.31, -0.108]], 0.0115, 6);
  b.use(CHROME, GLOSS).move(0, 0.382, -0.05, () => b.pitch(-0.3, () => b.lathe(far() ? [[0.015, 0], [0.022, 0.06]] : [[0.015, 0], [0.024, 0.056], [0.014, 0.044]], 8)));
  return b.build(0);
};

/** Le grand bouclier de plastique clair, bombé, sa bande à la couleur du joueur. */
const screen = (): MeshData => {
  const b = new Builder(5941);
  const [w, h, deep] = [0.186, 0.262, 0.085];
  const [n, m] = far() ? [4, 5] : [7, 8];
  /** Un point de la face : le contour est un œuf carré, le milieu avance. */
  const at = (i: number, j: number, lift = 0): Vec3 => {
    const v = (j / m) * 2 - 1;
    const u = (i / n) * 2 - 1;
    const wide = w * (1 - Math.abs(v) ** 3.4 * 0.42);
    return [u * wide, v * h * (1 - u * u * Math.abs(v) ** 3 * 0.1), deep * (1 - u * u) * (1 - v * v * 0.35) - v * v * 0.02 + lift];
  };
  b.move(0, -0.03, 0.02, () => {
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const mark = far() ? j === 3 : j === 5;
      if (mark) dyed(b);
      else gloss(b, !far() && i === 2 && j > 0 && j < 7 ? '#f4fcff' : PALE);
      b.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
      b.use('#9fc6d4', GLOSS).face([at(i + 1, j, -0.01), at(i, j, -0.01), at(i, j + 1, -0.01), at(i + 1, j + 1, -0.01)]);
    }
    // Le bourrelet de chrome du tour.
    const rim: Vec3[] = [];
    for (let i = 0; i < n; i++) rim.push(at(i, 0));
    for (let j = 0; j < m; j++) rim.push(at(n, j));
    for (let i = n; i > 0; i--) rim.push(at(i, m));
    for (let j = m; j > 0; j--) rim.push(at(0, j));
    rim.push(rim[0]);
    b.use(CHROME, GLOSS).tube(rim, 0.0125, far() ? 4 : 5);
    // Deux boulons au bout de la bande.
    if (!far()) for (const i of [1, n - 1]) b.move(...at(i, 5.5, 0.004), () => { b.use(SHINY[0], GLOSS); bulb(b, 0.015, 0.012, 8); });
  });
  if (!far()) gloss(b, RUBBER).tube([[-0.07, 0, 0.06], [-0.04, 0, -0.006], [0.04, 0, -0.006], [0.07, 0, 0.06]], 0.013, 5);
  return b.build(0.15);
};
/** Le bouclier-tampon : un disque chromé, un ressort qui s'évase, un champignon de flipper. */
const bumper = (): MeshData => {
  const b = new Builder(5942);
  b.move(0, 0, 0.034, () => b.pitch(Math.PI / 2, () => {
    gloss(b, STEEL).lathe([[0, -0.014], [0.2, -0.014]], 12);
    chromed(b, far() ? [[0.212, -0.018], [0.234, 0], [0.206, 0.018]] : [[0.204, -0.018], [0.232, -0.01], [0.234, 0.008], [0.206, 0.018]], 20, 1);
    dyed(b).lathe([[0.209, 0.012], [0.15, 0.036]], 20);
    gloss(b, SHELLAC).lathe([[0.152, 0.035], [0.12, 0.043]], 20);
    b.use(SHINY[1], GLOSS).lathe(far() ? [[0.12, 0.043], [0, 0.052]] : [[0.121, 0.042], [0.112, 0.036], [0, 0.036]], 16);
    // Le ressort, puis le champignon.
    if (far()) b.use(SHINY[0], GLOSS).lathe([[0.09, 0.044], [0.05, 0.11]], 8);
    else {
      const n = 28;
      b.use(SHINY[0], GLOSS).tube(Array.from({ length: n + 1 }, (_, k): Vec3 => { const u = k / n; const [a, f] = [u * 2.6 * TAU, 0.1 - u * 0.052]; return [Math.sin(a) * f, 0.046 + u * 0.064, Math.cos(a) * f]; }), 0.0105, 4);
    }
    dyed(b).lathe(far() ? [[0.064, 0.106], [0.046, 0.136], [0, 0.148]] : [[0.04, 0.1], [0.064, 0.106], [0.063, 0.118], [0.04, 0.14], [0, 0.148]], 13);
    gloss(b, SHELLAC).lathe([[0.027, 0.139], [0.02, 0.15], [0, 0.154]], 9);
    if (!far()) round(6, (a) => b.use(SHINY[0], GLOSS).move(Math.sin(a) * 0.18, 0.024, Math.cos(a) * 0.18, () => b.lathe([[0.015, 0], [0, 0.015]], 8)));
  }));
  if (!far()) gloss(b, RUBBER).tube([[-0.07, 0, 0.02], [-0.035, 0, -0.012], [0.035, 0, -0.012], [0.07, 0, 0.02]], 0.013, 5);
  return b.build(0.15);
};
/** La pile atomique de dessin animé : une boule, ses deux orbites de chrome, deux tubes qui luisent. */
const pile = (): MeshData => {
  const b = new Builder(5951);
  // Le socle contre le dos.
  gloss(b, SHELLAC).move(0, -0.012, -0.012, () => b.box(0.2, 0.2, 0.045, { bevel: 0.018, middle: true }));
  b.move(0, -0.01, -0.092, () => {
    b.pitch(-Math.PI / 2, () => {
      dyed(b).lathe(far() ? [[0.09, -0.05], [0.09, 0.02], [0.05, 0.07], [0, 0.08]] : [[0.078, -0.06], [0.095, -0.015], [0.084, 0.04], [0.036, 0.078]], 13);
      chromed(b, [[0.04, 0.072], [0.034, 0.09], [0.022, 0.09]], 10);
      b.use(RAY, LIT).lathe([[0.026, 0.086], [0, 0.098]], 8);
    });
    // Deux orbites se croisent devant la boule.
    const n = far() ? 4 : 8;
    for (const s of [-1, 1]) b.use(CHROME, GLOSS).roll(s * 0.5, () => b.tube(Array.from({ length: n + 1 }, (_, k): Vec3 => {
      const a = (k / n - 0.5) * Math.PI;
      return [Math.sin(a) * 0.108, Math.cos(a) * 0.035, -0.112 * Math.cos(a)];
    }), 0.009, 5));
  });
  for (const s of [-1, 1]) b.move(s * 0.118, -0.012, -0.045, () => {
    b.use(RAY, LIT).lathe([[0.027, -0.074], [0.027, 0.074]], 8);
    for (const e of [-1, 1]) b.move(0, e * 0.074, 0, () => b.pitch(e > 0 ? 0 : Math.PI, () => (far() ? b.use(CHROME, GLOSS).lathe([[0.034, -0.004], [0, 0.034]], 7) : chromed(b, [[0.034, -0.008], [0.032, 0.02], [0, 0.034]], 9))));
  });
  return b.build(0.1);
};

export const ATOM_FOLK: Record<string, () => MeshData> = {
  'garb:settler0@5': settler0,
  'garb:settler1@5': settler1,
  'garb:hunter0@5': scout0,
  'garb:hunter1@5': scout1,
  'garb:warrior0@5': bomb0,
  'garb:warrior1@5': bomb1,
  'hat:settler0@5': hardHat,
  'hat:settler1@5': peaked,
  'hat:hunter0@5': goggled,
  'hat:hunter1@5': beret,
  'hat:warrior0@5': eggHelm,
  'hat:warrior1@5': crested,
  'arm:settler@5': sleeve,
  'arm:hunter@5': scoutArm,
  'arm:warrior@5': bombArm,
  'leg:settler@5': wader,
  'leg:hunter@5': scoutLeg,
  'leg:warrior@5': bombLeg,
  'basket@5': crate,
  'axe@5': axe,
  'pick@5': pick,
  'hoe@5': hoe,
  'hammer@5': hammer,
  'shot@5': carbine,
  'back:hunter@5': radio,
  'dart@5': tracer,
  'blade0@5': prod,
  'blade1@5': ram,
  'shield0@5': screen,
  'shield1@5': bumper,
  'back:warrior@5': pile,
};
