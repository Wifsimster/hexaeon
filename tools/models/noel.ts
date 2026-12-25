import { lofty, spruce, type Spruce } from './flora/green.ts';
import { BONE, CORD, DARK, far, onFace, round, SKIN, STILL, TEAM } from './folk.ts';
import { dice, lerp, type Vec3 } from './lib/engine/math.ts';
import { Builder, type Glow, type MeshData } from './lib/engine/mesh.ts';
import { TOKENS } from './tokens.ts';

/**
 * Noël : le grand sapin de chaque époque et ses cadeaux, les bonnets des colons, les guirlandes tendues entre les toits, le
 * bonhomme de neige et le traîneau. Ces modèles ont leur propre fichier, `noel.bin` : ils ne servent qu'en décembre.
 * Teinte 1 : la couleur du joueur ; teinte 2 : la peau.
 */

const TAU = Math.PI * 2;
/** D'une boule à la suivante, l'angle qui n'aligne rien. */
const GOLDEN = 2.39996;
const SNOW = '#f1f7ff';
const FUR = '#fffaf0';
const RED = '#d92b2b';
const GOLD = '#f4bf4a';
const HOLLY = '#2f7a45';
const FLAME = '#ff9a2e';

const polar = (a: number, r: number, y = 0): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
/** Une matière sans neige : ce qui luit ou ce que l'on doit reconnaître. */
const plain = (b: Builder, color: string, glow: Glow = 0): Builder => b.use(color, { ...STILL, glow });
const ball = (b: Builder, at: Vec3, r: number, detail = 1): Builder => b.move(...at, () => b.ball(r, r, r, { detail }));
/** Un anneau couché : `r` au milieu, `thick` de demi-épaisseur. */
const hoop = (b: Builder, r: number, thick: number, around = 20): Builder => b.lathe([[r - thick, 0], [r, -thick], [r + thick, 0], [r, thick], [r - thick, 0]], around);
/** Une étoile à plat face à +z, bombée au milieu. */
function star(b: Builder, points: number, long: number, short: number, thick: number): void {
  const ring = Array.from({ length: points * 2 }, (_, k): Vec3 => { const r = k % 2 ? short : long; const a = (k / (points * 2)) * TAU; return [Math.sin(a) * r, Math.cos(a) * r, 0]; });
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length];
    b.face([p, [0, 0, thick], q], k % 2 ? 0.94 : 1.06);
    b.face([q, [0, 0, -thick], p], k % 2 ? 1.06 : 0.94);
  });
}

// ------------------------------------------------------- ce qui se pend

/** Deux feuilles de houx et leurs trois baies. */
function berries(b: Builder): void {
  b.use(HOLLY, { vary: 0.08, snow: 0.2 });
  for (const s of [-1, 1]) b.blade([0, -0.01, 0], [s, -0.15, 0.2], 0.1, 0.055, [0, 0.7, 0.7]);
  plain(b, RED);
  for (const [x, y, z] of [[-0.026, -0.045, 0.012], [0.028, -0.04, 0.01], [0, -0.082, 0.004]] as const) ball(b, [x, y, z], 0.031);
}
/** Deux os croisés, noués d'un lien. */
function bones(b: Builder): void {
  b.move(0, -0.075, 0, () => {
    for (const s of [-1, 1]) b.roll(s * 0.7, () => {
      plain(b, BONE).tube([[0, -0.075, 0], [0, 0, 0], [0, 0.075, 0]], [0.017, 0.012, 0.017], 5);
      for (const y of [-0.08, 0.08]) for (const x of [-0.014, 0.014]) ball(b, [x, y, 0], 0.019, 0);
    });
    plain(b, RED).box(0.04, 0.034, 0.04, { middle: true, bevel: 0.006 });
  });
}
/** Une petite coupe où brûle une mèche. */
const lamp = (bowl: string) => (b: Builder): void => {
  if (!far()) plain(b, CORD).tube([[-0.045, -0.085, 0], [0, 0, 0], [0.045, -0.085, 0]], 0.005, 3);
  plain(b, bowl).move(0, -0.125, 0, () => b.lathe([[0.012, 0], [0.045, 0.012], [0.056, 0.042], [0.04, 0.034]], 8));
  plain(b, FLAME, 2).move(0, -0.09, 0, () => b.lathe([[0, 0], [0.022, 0.018], [0.012, 0.05], [0, 0.076]], 6));
};
const disc = (b: Builder): void => {
  b.move(0, -0.07, 0, () => b.pitch(Math.PI / 2, () => {
    plain(b, '#e39a3c', 1).move(0, -0.009, 0, () => b.lathe([[0, 0], [0.058, 0], [0.062, 0.009], [0.058, 0.018], [0, 0.018]], 12));
    plain(b, '#ffd27a', 1).ball(0.024, 0.02, 0.024);
  }));
};
/** Une pelote rayée. */
const wool = (b: Builder): void => {
  plain(b, FUR);
  ball(b, [0, -0.06, 0], 0.052, 2);
  plain(b, RED).move(0, -0.06, 0, () => b.lathe([[0.05, -0.014], [0.056, 0], [0.05, 0.014]], 12));
};
const apple = (b: Builder): void => {
  plain(b, '#d5262a').move(0, -0.068, 0, () => b.ball(0.054, 0.05, 0.054, { detail: 2, shape: (n) => 1 - 0.16 * Math.max(0, Math.abs(n[1]) - 0.75) * 4 }));
  plain(b, DARK).tube([[0, -0.03, 0], [0.004, 0.0, 0]], 0.006, 4);
  plain(b, '#6fae3c').blade([0, -0.016, 0], [1, 0.3, 0.3], 0.05, 0.028, [0, 0.8, 0.6]);
};
/** Un nœud de ruban : deux boucles, deux pans. */
const bow = (color: string, k = 1) => (b: Builder): void => {
  b.size(k, k, k, () => {
    plain(b, color);
    for (const s of [-1, 1]) {
      b.move(s * 0.045, -0.03, 0, () => b.roll(s * 0.5, () => b.ball(0.046, 0.026, 0.02, { shape: (n) => 0.75 + 0.35 * s * n[0] })));
      b.blade([0, -0.035, 0.006], [s * 0.45, -1, 0.1], 0.13, 0.044, [0, 0.2, 1]);
    }
    ball(b, [0, -0.03, 0.012], 0.02);
  });
};
/** Une lanterne de fer, sa flamme derrière la corne. */
const lantern = (iron: string, light: string) => (b: Builder): void => {
  plain(b, light, 2).move(0, -0.13, 0, () => b.cylinder(0.03, 0.03, 0.07, 6));
  plain(b, iron);
  b.move(0, -0.062, 0, () => b.lathe([[0.048, 0], [0.03, 0.025], [0.008, 0.045], [0, 0.06]], 6, { smooth: false }));
  b.move(0, -0.146, 0, () => b.cylinder(0.046, 0.046, 0.017, 6, { smooth: false }));
  if (!far()) round(3, (a) => b.tube([polar(a, 0.036, -0.135), polar(a, 0.036, -0.06)], 0.006, 3));
};
/** Une boule de verre et sa bague de laiton. */
const glass = (color: string, r = 0.058) => (b: Builder): void => {
  plain(b, color, 1);
  ball(b, [0, -0.022 - r, 0], r, 2);
  plain(b, GOLD, 1).move(0, -0.028, 0, () => b.cylinder(0.018, 0.014, 0.026, 6));
};
/** Une ampoule de couleur dans sa douille. */
const bulb = (color: string, k = 1) => (b: Builder): void => {
  b.size(k, k, k, () => {
    plain(b, '#24403a').move(0, -0.034, 0, () => b.cylinder(0.021, 0.018, 0.036, 6));
    plain(b, color, 2).move(0, -0.115, 0, () => b.lathe([[0, 0], [0.022, 0.014], [0.034, 0.042], [0.026, 0.07], [0.018, 0.084]], 8));
  });
};
/** Une bille de lumière dans son anneau. */
const orb = (color: string) => (b: Builder): void => {
  plain(b, color, 2);
  ball(b, [0, -0.07, 0], 0.036, 2);
  plain(b, '#f4f7fb', 1).move(0, -0.07, 0, () => b.roll(0.4, () => hoop(b, 0.06, 0.007, 14)));
};

type Draw = (b: Builder) => void;
/** Ce que l'on pend à chaque époque, de la pierre aux étoiles. */
const HUNG: ReadonlyArray<readonly [Draw, Draw, Draw]> = [
  [berries, bones, lamp('#b5653c')],
  [disc, wool, lamp('#c98235')],
  [apple, bow(RED), lantern('#4b4f58', FLAME)],
  [glass('#d8262f'), glass('#f2b632'), lantern('#b98a3a', '#ffb84a')],
  [bulb('#e8332c'), bulb('#2fae4e'), bulb('#f2a91e')],
  [orb('#27b6e6'), orb('#d64ad0'), orb('#f0b43a')],
];

// ------------------------------------------------------------- le sapin

const FIR: Spruce = { seed: 2501, tall: 2.1, low: 0.4, reach: 0.68, tiers: 9, boughs: 12, hues: ['#143a2b', '#286f45', '#4f9c57'], tint: 0 };
/** Le bout des branches à la hauteur `f`, de 0 en bas à 1 en haut : à quel rayon, à quelle hauteur. Voir `spruce`. */
const tips = (f: number): readonly [number, number] => {
  const rad = FIR.reach * (1 - f) ** 0.86 + 0.075;
  return [rad, lerp(FIR.low, FIR.tall - 0.14, f ** 0.92) - rad * 0.36];
};
/** Un tour de sapin qui monte en s'enroulant, creux entre deux branches. */
const wound = (turns: number, from: number, to: number, n: number, out = 0.95): Vec3[] =>
  Array.from({ length: n + 1 }, (_, k) => {
    const f = lerp(from, to, k / n);
    const [r, y] = tips(f);
    return polar((k / n) * turns * TAU, r * out + 0.02, y + 0.05 + 0.02 * Math.sin((k / n) * turns * TAU * 5));
  });

/** Ce qui s'enroule autour du sapin. */
const WOUND: readonly Draw[] = [
  // Un collier de baies.
  (b) => {
    const path = wound(3.5, 0.02, 0.86, far() ? 40 : 84);
    plain(b, CORD).tube(path, 0.009, 3);
    plain(b, '#e0302c');
    path.forEach((p, k) => k % (far() ? 2 : 1) || ball(b, p, 0.021, 0));
  },
  // Une tresse de laine rouge et blanche.
  (b) => {
    const path = wound(3.2, 0.02, 0.86, far() ? 36 : 72);
    path.slice(1).forEach((p, k) => plain(b, k % 2 ? RED : FUR).tube([path[k], p], 0.024, 5));
  },
  // Un long ruban d'or.
  (b) => {
    const path = wound(3, 0.02, 0.88, far() ? 40 : 80);
    path.slice(1).forEach((p, k) => {
      const [a, c] = [path[k], p];
      const down = (v: Vec3, by: number): Vec3 => [v[0] * (1 + by * 0.12), v[1] - by, v[2] * (1 + by * 0.12)];
      plain(b, k % 8 < 4 ? '#f6c24d' : '#e9a92f', 1).face([down(a, 0.045), down(c, 0.045), down(c, -0.02), down(a, -0.02)]).face([down(a, -0.02), down(c, -0.02), down(c, 0.045), down(a, 0.045)]);
    });
  },
  // Une chaînette de laiton et ses perles.
  (b) => {
    const path = wound(3.6, 0.02, 0.88, far() ? 36 : 90);
    plain(b, '#d9a441', 1).tube(path, 0.01, 4);
    path.forEach((p, k) => k % 3 || ball(plain(b, GOLD, 1), p, 0.022, 0));
  },
  // Le fil électrique, et une guirlande argentée.
  (b) => {
    const path = wound(3.6, 0.0, 0.9, far() ? 36 : 72);
    plain(b, '#1f3b33').tube(path, 0.008, 3);
    const hues = ['#e8332c', '#f2a91e', '#2fae4e', '#2c86e0', '#d64a9e'];
    path.forEach((p, k) => k % (far() ? 1 : 2) || ball(plain(b, hues[(k >> (far() ? 0 : 1)) % 5], 2), p, 0.024, 0));
    const tinsel = wound(3.1, 0.06, 0.84, far() ? 36 : 110, 0.9);
    plain(b, '#dfe8ef', 1).tube(tinsel, 0.016, 4);
    if (!far()) tinsel.forEach((p, k) => b.blade(p, polar(k * GOLDEN, 1, Math.sin(k * 1.7) * 0.7), 0.045, 0.012, [0, 1, 0]));
  },
  // Trois anneaux de lumière qui flottent autour.
  (b) => {
    [[0.1, '#27b6e6', 0.13], [0.42, '#d64ad0', -0.12], [0.72, '#27b6e6', 0.1]].forEach(([f, color, tilt]) => {
      const [r, y] = tips(f as number);
      b.move(0, y + 0.04, 0, () => b.roll(tilt as number, () => {
        plain(b, color as string, 2);
        hoop(b, r + 0.075, 0.011, 40);
        plain(b, '#f4f7fb', 1);
        round(6, (a) => b.move(...polar(a, r + 0.075), () => b.turn(a, () => b.box(0.05, 0.05, 0.03, { middle: true, bevel: 0.008 }))));
      }));
    });
  },
];

/** Ce qui brille à la cime. L'origine est au bout du sapin. */
const TOPS: readonly Draw[] = [
  // Une étoile d'os.
  (b) => {
    for (let k = 0; k < 3; k++) b.roll((k * Math.PI) / 3, () => {
      plain(b, BONE).tube([[0, -0.19, 0], [0, 0, 0.01], [0, 0.19, 0]], [0.026, 0.02, 0.026], 6);
      for (const y of [-0.2, 0.2]) for (const x of [-0.022, 0.022]) ball(b, [x, y, 0], 0.032);
    });
    plain(b, RED);
    ball(b, [0, 0, 0.02], 0.055, 2);
  },
  // Un soleil de bronze.
  (b) => {
    plain(b, '#ffcf6b', 1).pitch(Math.PI / 2, () => b.move(0, -0.025, 0, () => b.lathe([[0, 0], [0.11, 0], [0.12, 0.025], [0.11, 0.05], [0, 0.07]], 18)));
    round(12, (a, k) => b.roll(a, () => b.move(0, 0.13, 0, () => plain(b, k % 2 ? '#e39a3c' : '#ffcf6b', 1).lathe([[0.026, 0], [0, k % 2 ? 0.07 : 0.11]], 4))));
  },
  // Une étoile dorée à la feuille.
  (b) => {
    plain(b, '#ffd052', 1);
    star(b, 5, 0.23, 0.095, 0.06);
  },
  // Une étoile de laiton et de verre éclairé.
  (b) => {
    plain(b, '#e0a63c', 1);
    star(b, 8, 0.23, 0.12, 0.03);
    plain(b, '#ffbe4a', 2);
    star(b, 5, 0.13, 0.055, 0.06);
  },
  // Un atome.
  (b) => {
    for (const [t, c] of [[0, '#dfe8ef'], [1.05, '#f4bf4a'], [-1.05, '#dfe8ef']] as const) b.roll(t, () => b.pitch(0.35, () => { plain(b, c, 1); hoop(b, 0.2, 0.011, 26); ball(plain(b, '#ff5a3c', 2), [0.2, 0, 0], 0.026); }));
    plain(b, '#ffc233', 2);
    ball(b, [0, 0, 0], 0.072, 2);
  },
  // Une étoile qui tient toute seule en l'air.
  (b) => {
    b.move(0, 0.06, 0, () => {
      plain(b, '#36c6f0', 2);
      star(b, 4, 0.25, 0.07, 0.05);
      b.roll(Math.PI / 4, () => { plain(b, '#f4f7fb', 2); star(b, 4, 0.14, 0.05, 0.05); });
      plain(b, '#f4f7fb', 1).pitch(0.25, () => hoop(b, 0.19, 0.008, 30));
    });
  },
];

/** Un cadeau : une boîte et son ruban croisé, un nœud dessus. Le papier `null` prend la couleur du joueur. */
function gift(b: Builder, [w, h, d]: Vec3, paper: string | null, ribbon: string, glow: Glow = 0): void {
  if (paper) b.use(paper, { vary: 0.02, snow: 0.35 });
  else b.use('#ffffff', { ...TEAM, snow: 0.35 });
  b.box(w, h, d, { bevel: 0.012 });
  plain(b, ribbon, glow);
  b.move(0, -0.002, 0, () => b.box(w + 0.012, h + 0.008, w * 0.17, { bevel: 0.004 }).box(w * 0.17, h + 0.008, d + 0.012, { bevel: 0.004 }));
  b.move(0, h + 0.035, 0, () => bow(ribbon, 0.8)(b));
}
/** Avant les boîtes : un ballot de peau ou de toile, le col noué. */
function bundle(b: Builder, r: number, cloth: string | null, tie: string): void {
  if (cloth) b.use(cloth, { vary: 0.03, snow: 0.35 });
  else b.use('#ffffff', { ...TEAM, snow: 0.35 });
  b.move(0, r * 0.82, 0, () => b.ball(r, r * 0.86, r, { detail: 2, shape: (n) => 1 + Math.sin(Math.atan2(n[0], n[2]) * 7) * 0.035 * Math.max(0, n[1]) }));
  b.move(0, r * 1.5, 0, () => b.lathe([[r * 0.42, 0], [r * 0.22, r * 0.25], [r * 0.5, r * 0.66], [0, r * 0.5]], 9));
  plain(b, tie).move(0, r * 1.73, 0, () => hoop(b, r * 0.25, r * 0.075, 10));
}

/** Le papier et le ruban de chaque époque ; les deux premières n'ont que des ballots. */
const PAPERS: ReadonlyArray<ReadonlyArray<readonly [string | null, string]>> = [
  [['#b98456', RED], [null, CORD], ['#e8d3a4', RED], ['#8d6243', CORD]],
  [['#e9dcc0', '#c0552f'], [null, GOLD], ['#c0552f', FUR], ['#d9b98a', RED]],
  [['#a63a2c', GOLD], [null, FUR], ['#3f7a4a', GOLD], ['#e6d3a8', RED]],
  [['#b92b33', GOLD], [null, GOLD], ['#23644a', RED], ['#efe3c8', '#23644a']],
  [['#e4473b', FUR], [null, FUR], ['#34a7a0', '#ffd24a'], ['#ffd24a', '#e4473b']],
  [['#eef3f8', '#27b6e6'], [null, '#f4f7fb'], ['#3a3f58', '#d64ad0'], ['#eef3f8', '#f0b43a']],
];

const tree = (age: number) => (): MeshData => {
  const b = new Builder(2510 + age);
  const lite = far();
  // La neige tassée au pied, et le tronc.
  b.use(SNOW, { vary: 0.01 }).move(0, 0.0, 0, () => b.ball(0.74, 0.085, 0.7, { detail: 3, shape: (n) => 1 + 0.07 * Math.sin(Math.atan2(n[0], n[2]) * 3 + 0.6) + 0.04 * Math.sin(Math.atan2(n[0], n[2]) * 7) }));
  b.use('#6d4a33', { vary: 0.06, snow: 0.2 }).cylinder(0.1, 0.07, FIR.low + 0.35, 8);
  spruce(b, FIR);
  // De la neige est restée sur les branches.
  const r = dice(2520 + age);
  b.use(SNOW, { vary: 0.01, sway: 0.03 });
  const heaps = lite ? 30 : 70;
  for (let k = 0; k < heaps; k++) {
    const f = 0.02 + 0.9 * (1 - Math.sqrt(1 - (k + 0.5) / heaps));
    const [rad, y] = tips(f);
    const s = 0.03 + r() * 0.035;
    b.move(...polar(k * GOLDEN + r() * 1.2, rad * (0.7 + r() * 0.26), y + 0.09 + rad * 0.07), () => b.ball(s * 1.4, s * 0.55, s * 1.2, { detail: 1, rough: 0.08 }));
  }
  WOUND[age](b);
  // Ce qui pend au bout des branches, plus gros en bas.
  const n = lite ? 22 : 40;
  for (let k = 0; k < n; k++) {
    const f = 0.02 + 0.84 * (1 - Math.sqrt(1 - (k + 0.5) / n));
    const [rad, y] = tips(f);
    const s = lerp(1.35, 0.95, f);
    b.move(...polar(k * GOLDEN, rad * 1.03, y + 0.01), () => b.turn(k * GOLDEN, () => b.size(s, s, s, () => HUNG[age][k % 3](b))));
  }
  b.move(0, FIR.tall + 0.1, 0, () => TOPS[age](b));
  // Les cadeaux, tout autour.
  const [kinds, spots] = [PAPERS[age], [0.35, 1.2, 1.85, 2.75, 3.7, 4.45, 5.4]];
  spots.forEach((a, k) => {
    const [paper, ribbon] = kinds[(k * 3 + 1) % kinds.length];
    const big = 0.82 + r() * 0.42;
    b.move(...polar(a, 0.52 + (k % 3) * 0.06, 0.05), () => b.turn(a + (r() - 0.5) * 0.9, () => {
      if (age < 2) bundle(b, 0.1 * big, paper, ribbon);
      else gift(b, [0.19 * big, (k % 2 ? 0.13 : 0.19) * big, 0.17 * big], paper, ribbon, age === 5 ? 2 : 0);
    }));
  });
  return lofty(b.build(0.5));
};

// ------------------------------------------------------- les coiffes

/** Le bonnet bordé de fourrure ; la pointe tombe d'un côté ou de l'autre. Sans étoffe, il est à la couleur du joueur. */
function stocking(b: Builder, side: 1 | -1, cloth: string | null): void {
  const dyed = (color: string): Builder => (cloth ? b.use(cloth, STILL) : b.use(color, TEAM));
  b.move(0, 0.262, -0.012, () => b.pitch(-0.12, () => {
    dyed('#ffffff').tube([[0, 0.0, 0], [0, 0.075, -0.004], [side * 0.02, 0.155, -0.018], [side * 0.075, 0.225, -0.04], [side * 0.165, 0.245, -0.066], [side * 0.25, 0.195, -0.085], [side * 0.29, 0.11, -0.09]], [0.244, 0.236, 0.196, 0.14, 0.088, 0.05, 0.026], 14);
    b.use(FUR, { vary: 0.02, snow: 0.2 }).lathe([[0.226, -0.03], [0.262, -0.026], [0.282, 0.008], [0.272, 0.05], [0.236, 0.062]], 18, { rough: 0.035 });
    b.move(side * 0.295, 0.075, -0.092, () => b.ball(0.062, 0.06, 0.062, { detail: 2, rough: 0.06 }));
  }));
}
const santa = (side: 1 | -1) => (): MeshData => {
  const b = new Builder(2540 + side);
  stocking(b, side, null);
  return b.build(0.22);
};
/** L'emblème du menu, coiffé. */
const eon = (): MeshData => {
  const globe = TOKENS['token:eon']();
  const b = new Builder(2542);
  b.move(0.05, 0.71, 0, () => b.roll(-0.24, () => b.size(0.8, 0.8, 0.8, () => stocking(b, 1, RED))));
  const hat = b.build(0.2);
  const first = globe.pos.length / 3;
  const pos = Float32Array.from([...globe.pos, ...hat.pos], (v) => v * 0.82);
  return {
    pos,
    nrm: Int8Array.from([...globe.nrm, ...hat.nrm]),
    col: Uint8Array.from([...globe.col, ...hat.col]),
    mat: Uint8Array.from([...globe.mat, ...hat.mat]),
    idx: Uint32Array.from([...globe.idx, ...Array.from(hat.idx, (i) => i + first)]),
    radius: Math.max(globe.radius, hat.radius) * 0.82,
    top: hat.top * 0.82,
  };
};
/** Le bonnet pointu du lutin : un col en dents, un grelot, de grandes oreilles. */
const elf = (): MeshData => {
  const b = new Builder(2545);
  b.move(0, 0.262, -0.012, () => b.pitch(-0.12, () => {
    b.use('#ffffff', TEAM).tube([[0, -0.01, 0], [0, 0.08, -0.004], [0, 0.18, -0.02], [0, 0.29, -0.055], [0, 0.37, -0.12], [0, 0.4, -0.2]], [0.246, 0.226, 0.158, 0.086, 0.042, 0.014], 14);
    b.use('#f3e3bd', { vary: 0.02, snow: 0.2 }).lathe([[0.238, -0.022], [0.266, -0.018], [0.268, 0.028], [0.242, 0.036]], 18);
    round(9, (a) => {
      const at = (x: number, r: number, y: number): Vec3 => polar(a + x, r, y);
      b.face([at(-0.33, 0.262, 0.022), at(0.33, 0.262, 0.022), at(0, 0.236, 0.115)]);
    });
    plain(b, GOLD, 1);
    ball(b, [0, 0.395, -0.225], 0.042, 2);
    if (!far()) round(4, (a) => ball(b, [Math.sin(a + 0.4) * 0.268, 0.004, Math.cos(a + 0.4) * 0.268], 0.022));
  }));
  for (const s of [-1, 1]) {
    b.use('#ffffff', SKIN);
    b.move(s * 0.212, 0.19, 0.0, () => b.roll(-s * 1.05, () => b.lathe([[0, -0.03], [0.05, 0.02], [0.045, 0.075], [0, 0.185]], 7)));
  }
  return b.build(0.22);
};
/** Un serre-tête à bois de renne, et le nez rouge. */
const antlers = (): MeshData => {
  const b = new Builder(2546);
  const over = (a: number, r: number): Vec3 => [Math.sin(a) * r, 0.2 + Math.cos(a) * r, -0.01];
  b.use('#ffffff', TEAM).tube(Array.from({ length: 11 }, (_, k) => over(lerp(-1.5, 1.5, k / 10), 0.243)), 0.022, 6);
  for (const s of [-1, 1]) {
    b.move(...over(s * 0.5, 0.245), () => b.roll(-s * 0.32, () => {
      b.use('#a9744a', { vary: 0.03, snow: 0.3 });
      b.tube([[0, -0.01, 0], [s * 0.02, 0.09, -0.01], [s * 0.075, 0.17, -0.02], [s * 0.08, 0.275, 0.0]], [0.032, 0.028, 0.023, 0.012], 6);
      b.tube([[s * 0.018, 0.085, 0], [-s * 0.045, 0.145, 0.03], [-s * 0.05, 0.205, 0.04]], [0.022, 0.018, 0.01], 5);
      b.tube([[s * 0.07, 0.165, -0.02], [s * 0.15, 0.2, -0.01], [s * 0.18, 0.26, 0.0]], [0.02, 0.016, 0.009], 5);
    }));
    // Les oreilles, qui tombent un peu.
    b.move(...over(s * 0.98, 0.25), () => b.roll(-s * 1.35, () => {
      b.use('#b98256', { vary: 0.03, snow: 0.2 }).size(1, 1, 0.5, () => b.lathe([[0.012, 0], [0.05, 0.05], [0.036, 0.12], [0, 0.16]], 8));
    }));
  }
  plain(b, GOLD, 1);
  for (const s of [-1, 1]) ball(b, over(s * 0.2, 0.262), 0.026);
  plain(b, '#ff2a20', 3);
  ball(b, onFace(0, 0.162, 0.022), 0.043, 2);
  return b.build(0.2);
};

// ------------------------------------------- le bonhomme et le traîneau

const snowman = (): MeshData => {
  const b = new Builder(2550);
  const snow = (): Builder => b.use(SNOW, { vary: 0.005 });
  snow().ball(0.33, 0.05, 0.31, { detail: 2 });
  b.move(0, 0.17, 0, () => b.ball(0.225, 0.2, 0.215, { detail: 3, rough: 0.015 }));
  b.move(0, 0.44, 0, () => b.ball(0.165, 0.15, 0.16, { detail: 3, rough: 0.015 }));
  b.move(0, 0.655, 0.005, () => b.ball(0.13, 0.12, 0.125, { detail: 3 }));
  // L'écharpe est à la couleur du village.
  b.use('#ffffff', TEAM).move(0, 0.56, 0, () => b.lathe([[0.09, -0.03], [0.142, -0.018], [0.142, 0.022], [0.09, 0.034]], 14));
  b.move(-0.075, 0.555, 0.115, () => b.roll(-0.14, () => b.pitch(-0.12, () => b.move(0, -0.19, 0, () => b.box(0.075, 0.19, 0.024, { bevel: 0.008 })))));
  plain(b, FUR);
  if (!far()) b.move(-0.102, 0.375, 0.147, () => b.roll(-0.14, () => b.box(0.075, 0.02, 0.026, { bevel: 0.004 })));
  plain(b, '#ff7d1e').move(0, 0.65, 0.12, () => b.pitch(Math.PI / 2 - 0.08, () => b.lathe([[0.027, 0], [0.018, 0.07], [0, 0.16]], 7)));
  plain(b, '#262024');
  for (const s of [-1, 1]) ball(b, [s * 0.05, 0.69, 0.112], 0.019);
  for (const [x, y] of [[-0.052, 0.612], [-0.02, 0.598], [0.02, 0.598], [0.052, 0.612]]) if (!far()) ball(b, [x, y, 0.114], 0.011, 0);
  for (const y of [0.4, 0.475]) ball(b, [0.01, y, 0.158], 0.02);
  // Un vieux chapeau cabossé, et une branche de houx au ruban.
  b.move(0, 0.755, -0.005, () => b.roll(-0.13, () => {
    b.use('#3b3440', { vary: 0.03, snow: 0.5 }).lathe([[0, -0.006], [0.165, -0.006], [0.165, 0.012], [0.105, 0.014], [0.1, 0.15], [0.09, 0.16], [0, 0.152]], 14);
    b.use('#ffffff', TEAM).lathe([[0.103, 0.016], [0.112, 0.02], [0.109, 0.055], [0.1, 0.06]], 14);
    b.move(0.05, 0.075, 0.1, () => b.size(0.8, 0.8, 0.8, () => berries(b)));
  }));
  b.use('#6f4a31', { vary: 0.05, snow: 0.3 });
  for (const s of [-1, 1]) {
    b.tube([[s * 0.13, 0.46, 0.02], [s * 0.25, 0.53, 0.05], [s * 0.34, 0.65, 0.06]], [0.019, 0.016, 0.009], 5);
    b.tube([[s * 0.275, 0.56, 0.053], [s * 0.36, 0.565, 0.075]], [0.012, 0.007], 4);
  }
  return b.build(0.35);
};

/** La silhouette donnée en (z, y), poussée en travers. */
const across = (b: Builder, x: number, outline: ReadonlyArray<readonly [number, number]>, wide: number): Builder => b.move(x, 0, 0, () => b.turn(-Math.PI / 2, () => b.slab(outline, wide)));

/** Le traîneau, qui file vers +z : ses patins d'or, sa hotte pleine, et qui le mène. */
const sleigh = (): MeshData => {
  const b = new Builder(2560);
  const lite = far();
  const side: ReadonlyArray<readonly [number, number]> = [[-0.36, 0.13], [0.36, 0.13], [0.46, 0.24], [0.14, 0.27], [-0.06, 0.36], [-0.32, 0.6], [-0.44, 0.58], [-0.43, 0.34]];
  b.use('#c4232b', { vary: 0.02, snow: 0.2 });
  for (const s of [-1, 1]) across(b, s * 0.2, side, 0.035);
  b.use('#8d1820', { vary: 0.02, snow: 0.1 });
  across(b, 0, [[-0.37, 0.13], [0.37, 0.13], [0.42, 0.2], [-0.4, 0.22]], 0.37);
  across(b, 0, [[-0.43, 0.2], [-0.37, 0.2], [-0.34, 0.56], [-0.43, 0.58]], 0.37);
  across(b, 0, [[0.38, 0.17], [0.46, 0.22], [0.52, 0.4], [0.47, 0.41]], 0.42);
  // Les bords dorés, et un point d'or au milieu du flanc.
  plain(b, GOLD, 1);
  for (const s of [-1, 1]) {
    const x = s * 0.2;
    b.tube([[x, 0.6, -0.43], [x, 0.61, -0.33], [x, 0.36, -0.06], [x, 0.275, 0.14], [x, 0.25, 0.42], [x, 0.33, 0.54], [x, 0.43, 0.52], [x, 0.43, 0.46]], 0.017, 5);
    b.tube([[x, 0.02, -0.56], [x, 0.0, -0.4], [x, 0.0, 0.42], [x, 0.05, 0.6], [x, 0.17, 0.68], [x, 0.24, 0.61], [x, 0.19, 0.56]], 0.018, 5);
    for (const z of [-0.28, 0.02, 0.3]) b.tube([[x, 0.0, z], [x, 0.14, z]], 0.013, 4);
    if (!lite) b.move(x + s * 0.02, 0.24, -0.2, () => b.turn(s * Math.PI / 2, () => star(b, 5, 0.075, 0.032, 0.014)));
  }
  // La hotte, et ce qui en dépasse.
  b.use('#9a6a42', { vary: 0.03, snow: 0.2 }).move(0, 0.41, -0.28, () => b.ball(0.19, 0.23, 0.15, { detail: 2, shape: (n) => 1 + Math.sin(Math.atan2(n[0], n[2]) * 8) * 0.03 }));
  plain(b, CORD).move(0, 0.59, -0.28, () => hoop(b, 0.12, 0.022, 12));
  for (const [x, z, a, paper, ribbon] of [[-0.06, -0.3, 0.4, '#2d7a4c', GOLD], [0.07, -0.25, -0.5, '#2c6fc0', FUR], [0.0, -0.36, 0.1, '#f2b632', RED]] as const) b.move(x, 0.59, z, () => b.turn(a, () => b.roll(x * 3, () => gift(b, [0.11, 0.12, 0.1], paper, ribbon))));
  // Qui le mène : tout rond, tout rouge, tout blanc.
  b.move(0, 0.24, 0.06, () => {
    b.use('#cf252c', { vary: 0.02, snow: 0.1 }).move(0, 0.15, 0, () => b.ball(0.155, 0.17, 0.14, { detail: 2 }));
    plain(b, '#2b2326').move(0, 0.1, 0, () => b.lathe([[0.14, -0.018], [0.158, -0.012], [0.158, 0.014], [0.14, 0.02]], 14));
    plain(b, GOLD, 1).move(0, 0.1, 0.146, () => b.box(0.05, 0.045, 0.014, { middle: true, bevel: 0.006 }));
    plain(b, FUR).tube([[0, 0.04, 0.142], [0, 0.17, 0.148], [0, 0.27, 0.1]], 0.02, 5);
    for (const s of [-1, 1]) {
      b.use('#cf252c', { vary: 0.02, snow: 0.1 }).tube([[s * 0.12, 0.24, 0], [s * 0.175, 0.17, 0.08], [s * 0.11, 0.15, 0.2]], [0.05, 0.048, 0.042], 7);
      plain(b, FUR);
      ball(b, [s * 0.107, 0.15, 0.208], 0.047);
      plain(b, '#2b2326');
      ball(b, [s * 0.1, 0.15, 0.252], 0.037);
    }
    b.move(0, 0.3, 0.005, () => {
      plain(b, '#f6c6a0').move(0, 0.1, 0, () => b.ball(0.125, 0.115, 0.118, { detail: 2 }));
      plain(b, FUR);
      b.move(0, 0.045, 0.062, () => b.ball(0.125, 0.105, 0.078, { detail: 2, rough: 0.03 }));
      for (const s of [-1, 1]) b.move(s * 0.038, 0.078, 0.124, () => b.roll(-s * 0.35, () => b.ball(0.046, 0.021, 0.024)));
      plain(b, '#ef8f7a');
      ball(b, [0, 0.108, 0.128], 0.024);
      plain(b, '#2c1d18');
      for (const s of [-1, 1]) ball(b, [s * 0.046, 0.122, 0.106], 0.0165);
      b.use('#cf252c', { vary: 0.02, snow: 0.1 }).tube([[0, 0.14, 0], [0, 0.2, -0.01], [0.02, 0.26, -0.035], [0.06, 0.29, -0.09], [0.1, 0.25, -0.15]], [0.125, 0.112, 0.074, 0.04, 0.014], 10);
      plain(b, FUR).move(0, 0.166, 0, () => b.lathe([[0.112, -0.018], [0.14, -0.012], [0.142, 0.014], [0.118, 0.024]], 14));
      ball(b, [0.108, 0.225, -0.165], 0.036);
    });
  });
  return b.build(0.35);
};

/** Le collier de grelots d'un renne, à la base du cou ; son nez, s'il mène les autres. */
const collar = (): MeshData => {
  const b = new Builder(2570);
  plain(b, '#c4232b');
  hoop(b, 0.115, 0.022, 14);
  plain(b, GOLD, 1);
  round(7, (a) => ball(b, polar(a, 0.135, -0.012), 0.024));
  return b.build(0.1);
};
const nose = (): MeshData => {
  const b = new Builder(2571);
  plain(b, '#ff2a20', 2);
  ball(b, [0, 0, 0], 0.04, 2);
  return b.build(0);
};
/** Une étincelle dans leur sillage. */
const spark = (): MeshData => {
  const b = new Builder(2572);
  plain(b, '#ffc94a', 2);
  star(b, 4, 0.07, 0.02, 0.02);
  b.turn(Math.PI / 2, () => star(b, 4, 0.07, 0.02, 0.02));
  return b.build(0);
};

// --------------------------------------------------------- les guirlandes

/** Un bout de guirlande d'une longueur de un, de z = 0 à z = 1 : du sapin tressé, un câble, puis un trait de lumière. */
const strand = (age: number) => (): MeshData => {
  const b = new Builder(2580 + age);
  if (age === 5) {
    plain(b, '#27b6e6', 2).tube([[0, 0, 0], [0, 0, 1]], 0.012, 4);
    return b.build(0);
  }
  b.use(age === 4 ? '#25332f' : '#24502f', STILL).tube([[0, 0, 0], [0, 0, 1]], age === 4 ? 0.012 : 0.026, 5);
  if (age < 4) {
    // Des rameaux couchés dans tous les sens : trop réguliers, on dirait une arête.
    const [r, n] = [dice(2586 + age), far() ? 12 : 34];
    for (let k = 0; k < n; k++) {
      const a = k * GOLDEN + r();
      const out: Vec3 = [Math.sin(a), Math.cos(a), 0];
      b.use(['#2c6e40', '#3b8548', '#57a052'][k % 3], { vary: 0.1, snow: 0.5 });
      b.blade([out[0] * 0.014, out[1] * 0.014, (k + r() * 0.8) / n], [out[0], out[1] - 0.25, (k % 2 ? 1 : -1) * (0.35 + r() * 0.9)], 0.07 + r() * 0.05, far() ? 0.085 : 0.055, [out[0] * 0.4, 0.9, out[2]], 0.9 + r() * 0.2);
    }
  }
  return b.build(0);
};
const drop = (age: number, k: number) => (): MeshData => {
  const b = new Builder(2590 + age * 3 + k);
  HUNG[age][k](b);
  return b.build(0);
};

const AGES = [0, 1, 2, 3, 4, 5];
export const NOEL: Record<string, () => MeshData> = {
  ...Object.fromEntries(AGES.flatMap((age) => [
    [`noel:tree${age}`, tree(age)],
    [`noel:strand${age}`, strand(age)],
    ...[0, 1, 2].map((k) => [`noel:drop${age}${k}`, drop(age, k)]),
  ])),
  'noel:hat0': santa(1),
  'noel:hat1': elf,
  'noel:hat2': santa(-1),
  'noel:hat3': antlers,
  'noel:eon': eon,
  'noel:snowman': snowman,
  'noel:sleigh': sleigh,
  'noel:collar': collar,
  'noel:nose': nose,
  'noel:spark': spark,
};
