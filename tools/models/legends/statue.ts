import { blade, CREAM, far, round, STILL, TEAM } from '../folk.ts';
import { curve, forth, piece, polar } from '../folk/riders.ts';
import { petal, piece as glazed } from '../folk/stars.ts';
import { lerp, type Vec3 } from '../lib/engine/math.ts';
import type { Builder } from '../lib/engine/mesh.ts';
import { beam, clay, crystal, dyed, GLAZE, honey, light, METAL, ringed, SIDES, TAU, worn, type Make, type Paint } from './kit.ts';

/**
 * Ce que l'on dresse à une légende tombée : un socle par exploit et par époque, sculpté d'armes, de bêtes ou de chemins ; ce
 * que l'on dépose à ses pieds, avec deux lampes ; et la toile que l'on tire le premier jour. Un pied fait 0,41 de rayon.
 */

const R = 0.41;
/** La hauteur du dessus de chaque socle, où l'on pose la statue. La même que `TOPS` dans `statue.rs`. */
const TOPS = [0.27, 0.3, 0.33, 0.35, 0.33, 0.3] as const;

const stone = (color: string): Paint => (b) => void b.use(color, { vary: 0.035, snow: 0.8 });
const bronze: Paint = (b) => void b.use('#a9743a', METAL);
const patina: Paint = (b) => void b.use('#5fa18c', METAL);
const moss: Paint = (b) => void b.use('#7d9a3f', { vary: 0.07, snow: 1 });
const chrome: Paint = (b) => void b.use('#dfe9ee', { vary: 0.012, snow: 0 });

// ------------------------------------------------------- ce qui est sculpté dessus

/** Des touffes de mousse au pied et dans les creux. */
function mossy(b: Builder, n: number, r: number, y: number, big = 0.05): void {
  if (far()) return;
  for (let k = 0; k < n; k++) {
    const a = ((k + b.random() * 0.7) / n) * TAU;
    const s = big * (0.7 + b.random() * 0.6);
    moss(b);
    b.move(...polar(a, r, y), () => b.turn(a, () => b.ball(s, s * 0.42, s * 0.6, { detail: 1 })));
  }
}
type Relief = (b: Builder, age: number, form: Paint, edge: Paint) => void;

/** Un bouclier, et deux armes qui se croisent derrière. Tourné vers +z. */
const arms: Relief = (b, age, form, edge) => {
  for (const s of SIDES) b.move(0, 0.0, -0.004, () => b.roll(s * 0.86, () => {
    form(b);
    if (age === 0) {
      b.tube([[0, -0.15, 0], [0, 0.12, 0]], 0.012, 5);
      edge(b);
      blade(b, [[0.1, 0.012, 0.01], [0.125, 0.03, 0.013], [0.19, 0, 0]]);
    } else {
      blade(b, [[-0.045, 0.017, 0.011], [age === 1 ? 0.06 : 0.11, age === 1 ? 0.027 : 0.015, 0.011], [0.18, 0, 0]]);
      edge(b);
      b.tube([[0, -0.13, 0], [0, -0.045, 0]], 0.012, 5);
      b.move(0, -0.05, 0, () => b.box(0.075, 0.018, 0.024, { bevel: 0.004, middle: true }));
    }
  }));
  form(b);
  if (age === 2 || age === 4) {
    // Un écu.
    const rim: Vec3[] = [[-0.085, 0.09, 0.012], [0.085, 0.09, 0.012], [0.086, 0.01, 0.012], [0.05, -0.066, 0.012], [0, -0.108, 0.012], [-0.05, -0.066, 0.012], [-0.086, 0.01, 0.012]];
    for (let k = 0; k < rim.length; k++) {
      const [p, q] = [rim[(k + 1) % rim.length], rim[k]];
      form(b);
      b.face([[0, 0.01, 0.045], q, p].reverse() as Vec3[], k % 2 ? 1 : 0.94);
      edge(b);
      b.tube([q, p], 0.0095, 4);
    }
    b.move(0, 0.01, 0.036, () => b.box(0.018, 0.13, 0.018, { bevel: 0.004, middle: true }));
    if (age === 4) b.move(0, 0.03, 0.036, () => b.box(0.11, 0.018, 0.018, { bevel: 0.004, middle: true }));
    return;
  }
  forth(b, () => {
    b.lathe(far() ? [[0.092, 0.006], [0, 0.045]] : [[0.092, 0.0], [0.096, 0.016], [0.07, 0.03], [0.032, 0.04], [0, 0.044]], 13);
    edge(b);
    b.lathe(far() ? [[0.03, 0.036], [0, 0.066]] : [[0.034, 0.034], [0.03, 0.05], [0, 0.066]], 9);
    if (!far()) { b.lathe([[0.084, 0.02], [0.098, 0.016], [0.099, 0.004]], 13); ringed(b, 6, 0.06, 0.034, () => b.ball(0.009, 0.007, 0.009, { detail: 0 })); }
  });
};
/** Une tête de cerf en médaillon, sa ramure. */
const stag: Relief = (b, age, form, edge) => {
  const bear = age === 3;
  form(b);
  b.move(0, 0.03, 0.02, () => b.pitch(0.3, () => {
    b.ball(bear ? 0.068 : 0.05, bear ? 0.056 : 0.052, 0.046, { detail: 1 });
    b.tube([[0, -0.012, 0.022], [0, -0.062, 0.046], [0, -0.092, 0.05]], [bear ? 0.046 : 0.036, bear ? 0.036 : 0.026, bear ? 0.03 : 0.021], 7);
    if (!far()) { edge(b); b.move(0, -0.102, 0.056, () => b.ball(0.018, 0.012, 0.012, { detail: 0 })); for (const s of SIDES) b.move(s * 0.034, 0.004, 0.036, () => b.ball(0.009, 0.007, 0.006, { detail: 0 })); }
    for (const s of SIDES) { form(b); b.move(s * 0.05, 0.026, 0, () => b.roll(-s * (bear ? 0.5 : 1.1), () => blade(b, bear ? [[-0.01, 0.026, 0.012], [0.026, 0.02, 0.01], [0.034, 0, 0]] : [[-0.01, 0.012, 0.01], [0.03, 0.018, 0.009], [0.065, 0, 0]]))); }
  }));
  for (const s of SIDES) {
    edge(b);
    if (bear) { for (let k = 0; k < 4; k++) b.move(s * (0.115 + k * 0.021), 0.02 - k * 0.012, 0.0, () => b.roll(s * 0.35, () => blade(b, [[-0.09, 0, 0], [-0.03, 0.009, 0.008], [0.05, 0.005, 0.005], [0.06, 0, 0]]))); continue; }
    const horn = curve(far() ? 3 : 6, [s * 0.026, 0.07, 0.016], [s * 0.06, 0.09, 0.0], [s * 0.15, 0.1, 0.0], [s * 0.13, 0.2, 0.012]);
    b.tube(horn, horn.map((_, k) => lerp(0.0125, 0.004, k / (horn.length - 1))), 5);
    for (const f of far() ? [0.6] : [0.35, 0.7]) { const p = horn[Math.round(f * (horn.length - 1))]; b.tube([p, [p[0] - s * 0.012, p[1] + 0.06, p[2] + 0.014]], [0.0085, 0.002], 4); }
  }
};
/** Une rose des vents, et le chemin qui en part. */
const rose: Relief = (b, age, form, edge) => {
  if (age === 0) {
    // Le soleil en spirale des premières pierres gravées.
    edge(b);
    b.tube(Array.from({ length: far() ? 9 : 22 }, (_, k): Vec3 => { const f = k / (far() ? 8 : 21); const a = f * TAU * 2.1; const r = 0.012 + f * 0.078; return [Math.sin(a) * r, Math.cos(a) * r, 0.014]; }), 0.0105, 4);
    round(far() ? 4 : 8, (a) => b.roll(-a, () => blade(b, [[0.106, 0.013, 0.01], [0.15, 0, 0]])));
    return;
  }
  form(b);
  forth(b, () => b.lathe(far() ? [[0.112, 0], [0, 0.02]] : [[0.112, -0.004], [0.118, 0.006], [0.11, 0.018], [0.092, 0.014], [0, 0.016]], 15));
  round(8, (a, k) => { if (far() && k % 2) return; (k % 2 ? form : edge)(b); b.move(0, 0, 0.014, () => b.roll(-a, () => blade(b, [[0.0, 0.004, 0.012], [0.024, k % 2 ? 0.014 : 0.021, 0.012], [k % 2 ? 0.08 : k === 0 ? 0.16 : 0.126, 0, 0]]))); });
  edge(b);
  b.move(0, 0, 0.022, () => b.ball(0.017, 0.017, 0.013, { detail: 1 }));
};
const RELIEFS = { battle: arms, hunt: stag, trail: rose } as const;
type Deed = keyof typeof RELIEFS;

/** Une empreinte à plat, vers +z : la lame, la patte, le pas. */
const PRINTS: Record<Deed, (b: Builder, k: number) => void> = {
  battle: (b) => { blade(b, [[-0.034, 0, 0], [-0.004, 0.017, 0.008], [0.036, 0, 0]]); },
  hunt: (b) => {
    b.move(0, -0.012, 0, () => b.ball(0.02, 0.016, 0.009, { detail: 0 }));
    for (const x of [-0.022, 0, 0.022]) b.move(x, 0.016 - Math.abs(x) * 0.28, 0, () => b.ball(0.0085, 0.011, 0.007, { detail: 0 }));
  },
  trail: (b, k) => b.move(0, k % 2 ? 0.014 : -0.014, 0, () => b.roll(Math.PI / 2, () => {
    b.move(k % 2 ? 0.003 : -0.003, 0.012, 0, () => b.ball(0.0135, 0.021, 0.008, { detail: 0 }));
    b.move(0, -0.021, 0, () => b.ball(0.0105, 0.0115, 0.008, { detail: 0 }));
  })),
};
/** La frise qui fait le tour. */
function frieze(b: Builder, deed: Deed, r: number, y: number, n: number, paint: Paint, lean = 0): void {
  if (far()) return;
  ringed(b, n, r, y, (k) => { paint(b); b.pitch(lean, () => PRINTS[deed](b, k)); });
}
/** Le relief devant, un plus petit de chaque côté et derrière. */
function carved(b: Builder, deed: Deed, age: number, r: number, y: number, form: Paint, edge: Paint, big = 1, lean = 0): void {
  for (const [k, s] of [1, 0.74, 0.86, 0.74].entries()) {
    if (far() && k) continue;
    b.turn((k * Math.PI) / 2, () => b.move(0, y, r, () => b.pitch(lean, () => b.size(big * s, big * s, big * s, () => RELIEFS[deed](b, age, form, edge)))));
  }
}

// ------------------------------------------------------- les socles

/** Un tas de grosses pierres levées, un peu de guingois. */
const cairn = (deed: Deed): Make => piece(9401, (b) => {
  const hues = ['#aaa396', '#978f82', '#bab3a5', '#89847c'];
  const n = far() ? 5 : 8;
  round(n, (a, k) => {
    stone(hues[k % 4])(b);
    b.move(...polar(a, R * 0.66, 0.045), () => b.turn(a + b.random() * 0.5, () => b.box(0.24 + b.random() * 0.06, 0.12 + b.random() * 0.035, 0.2, { bevel: 0.034, middle: true })));
  });
  stone('#a39c8f')(b);
  b.lathe([[0.27, 0], [0.29, 0.1], [0.26, 0.2]], 8, { smooth: false });
  // La dalle du dessus, taillée à grands coups.
  stone('#c2bbac')(b);
  b.lathe(far() ? [[0.29, 0.19], [0.31, 0.23], [0.28, TOPS[0]], [0, TOPS[0]]] : [[0.24, 0.17], [0.318, 0.195], [0.326, 0.236], [0.284, TOPS[0]], [0, TOPS[0]]], 9, { smooth: false });
  // La pierre dressée devant, et ce que l'on y a gravé à l'ocre.
  b.move(0, 0.085, 0.345, () => b.pitch(-0.24, () => {
    stone('#d0c9ba')(b);
    b.box(0.32, 0.24, 0.075, { bevel: 0.032, middle: true });
    b.move(0, -0.002, 0.036, () => b.size(0.76, 0.76, 0.76, () => RELIEFS[deed](b, 0, stone('#b06a3c'), stone('#8c3f26'))));
  }));
  frieze(b, deed, 0.318, 0.215, 11, stone('#8c3f26'), -0.1);
  if (deed === 'hunt' && !far()) for (const s of SIDES) { b.use('#f0e3c4', { vary: 0.03, snow: 0.4 }); b.tube(curve(7, [s * 0.3, 0.02, 0.2], [s * 0.44, 0.1, 0.24], [s * 0.45, 0.26, 0.22], [s * 0.35, 0.34, 0.2]), [0.032, 0.031, 0.029, 0.025, 0.021, 0.016, 0.01, 0.003], 7); }
  if (deed === 'battle' && !far()) for (const s of SIDES) b.move(s * 0.3, 0.06, 0.16, () => b.roll(-s * 0.24, () => { b.use('#8a5a34', STILL).tube([[0, -0.06, 0], [0, 0.36, 0]], 0.013, 5); stone('#8fa0ad')(b); b.move(0, 0.34, 0, () => blade(b, [[-0.01, 0.014, 0.01], [0.03, 0.036, 0.014], [0.12, 0, 0]])); }));
  if (deed === 'trail' && !far()) for (const [s, tall] of [[-1, 5], [1, 4]] as const) for (let k = 0; k < tall; k++) { stone(hues[(k + (s > 0 ? 1 : 0)) % 4])(b); b.move(s * 0.31 + (k % 2) * 0.007, 0.03 + k * 0.046, 0.2, () => b.turn(k * 1.7, () => b.ball(0.066 - k * 0.0095, 0.027, 0.056 - k * 0.0085, { detail: 1 }))); }
  mossy(b, 9, R * 0.86, 0.02, 0.062);
  mossy(b, 4, 0.29, 0.245, 0.034);
}, 0.3);

/** Un tambour de colonne sur deux marches rondes, une frise de bronze. */
const drum = (deed: Deed): Make => piece(9402, (b) => {
  stone('#cdbf9f')(b);
  b.lathe(far() ? [[R, 0], [R, 0.055], [0.34, 0.06], [0.34, 0.11], [0.29, 0.112]] : [[R - 0.006, 0], [R, 0.008], [R, 0.05], [R - 0.008, 0.058], [0.352, 0.06], [0.358, 0.066], [0.358, 0.108], [0.35, 0.115], [0.29, 0.117]], 20);
  stone('#dccfb2')(b);
  // Le fût, à cannelures.
  const n = far() ? 10 : 22;
  for (let k = 0; k < n; k++) {
    const [p, q] = [(k / n) * TAU, ((k + 1) / n) * TAU];
    const mid = (p + q) / 2;
    b.face([polar(p, 0.298, 0.115), polar(mid, 0.283, 0.115), polar(mid, 0.283, 0.246), polar(p, 0.298, 0.246)], 0.93).face([polar(mid, 0.283, 0.115), polar(q, 0.298, 0.115), polar(q, 0.298, 0.246), polar(mid, 0.283, 0.246)], 1);
  }
  stone('#e6dabf')(b);
  b.lathe(far() ? [[0.3, 0.24], [0.34, 0.26], [0.34, TOPS[1]], [0, TOPS[1]]] : [[0.298, 0.24], [0.318, 0.247], [0.342, 0.262], [0.345, 0.292], [0.336, TOPS[1]], [0, TOPS[1]]], 20);
  // Le méandre, tout autour de la première marche.
  if (!far()) ringed(b, 22, R - 0.0, 0.03, () => { bronze(b); b.box(0.052, 0.008, 0.01, { bevel: 0, middle: true }); b.move(-0.022, -0.012, 0, () => b.box(0.008, 0.026, 0.01, { bevel: 0, middle: true })); });
  frieze(b, deed, 0.345, 0.277, 16, bronze);
  carved(b, deed, 1, 0.3, 0.182, bronze, patina, 0.68);
  mossy(b, 6, R * 0.9, 0.06, 0.036);
  mossy(b, 6, R, 0.006, 0.05);
}, 0.25);

/** Un socle à huit pans, une arcade sur chacun. */
const niche = (deed: Deed): Make => piece(9403, (b) => {
  const eight = (rows: ReadonlyArray<readonly [number, number]>, paint: Paint): void => { paint(b); b.turn(Math.PI / 8, () => b.lathe(rows.map(([r, y]) => [r, y] as [number, number]), 8, { smooth: false })); };
  eight([[R, 0], [R, 0.045], [0.37, 0.07], [0.37, 0.085], [0.32, 0.088]], stone('#9a978d'));
  eight([[0.312, 0.085], [0.312, 0.255]], stone('#aeab9f'));
  eight(far() ? [[0.312, 0.25], [0.36, 0.28], [0.36, TOPS[2]], [0, TOPS[2]]] : [[0.312, 0.25], [0.335, 0.258], [0.364, 0.283], [0.366, 0.315], [0.35, TOPS[2]], [0, TOPS[2]]], stone('#bdbaae'));
  const half = 0.312 * Math.cos(Math.PI / 8);
  for (let k = 0; k < 8; k++) b.turn((k * Math.PI) / 4, () => b.move(0, 0.085, half, () => {
    if (far()) return;
    // Un arc brisé, entre deux colonnettes.
    stone('#c9c6ba')(b);
    b.tube([[-0.092, 0.0, 0.004], [-0.092, 0.09, 0.004], [-0.066, 0.132, 0.006], [0, 0.166, 0.008], [0.066, 0.132, 0.006], [0.092, 0.09, 0.004], [0.092, 0, 0.004]], 0.0125, 5);
    if (k % 2) { b.move(0, 0.075, 0.004, () => { patina(b); b.size(1.5, 1.5, 1.5, () => PRINTS[deed](b, k)); }); }
  }));
  for (const [k, s] of [0.72, 0.56, 0.64, 0.56].entries()) if (!far() || !k) b.turn((k * Math.PI) / 2, () => b.move(0, k ? 0.158 : 0.166, half + 0.008, () => b.size(s, s, s, () => RELIEFS[deed](b, 2, bronze, patina))));
  frieze(b, deed, 0.35, 0.3, 16, bronze);
  mossy(b, 8, R * 0.93, 0.03, 0.055);
  mossy(b, 5, 0.345, 0.318, 0.032);
}, 0.3);

/** Un piédestal de place publique : corniche, panneaux, guirlandes de laurier. */
const pedestal = (deed: Deed): Make => piece(9404, (b) => {
  const square = (w: number, y: number, h: number, bevel: number, paint: Paint): void => { paint(b); b.move(0, y, 0, () => b.box(w, h, w, { bevel, middle: false })); };
  square(0.68, 0, 0.055, 0.012, stone('#b9ad9c'));
  square(0.6, 0.055, 0.04, 0.014, stone('#cfc4b2'));
  square(0.5, 0.09, 0.19, 0.01, stone('#d9cfbe'));
  square(0.58, 0.272, 0.032, 0.013, stone('#cfc4b2'));
  square(0.64, 0.3, 0.05, 0.012, stone('#e2d9c9'));
  for (let k = 0; k < 4; k++) b.turn((k * Math.PI) / 2, () => {
    if (far() && k) return;
    b.move(0, 0.182, 0.25, () => {
      bronze(b);
      b.box(0.4, 0.15, 0.012, { bevel: 0.004, middle: true });
      if (!far()) { patina(b); for (const [x, y, w, h] of [[0, 0.077, 0.42, 0.012], [0, -0.077, 0.42, 0.012], [-0.206, 0, 0.012, 0.162], [0.206, 0, 0.012, 0.162]] as const) b.move(x, y, 0.008, () => b.box(w, h, 0.012, { bevel: 0.003, middle: true })); }
      b.move(0, -0.004, 0.012, () => b.size(0.64, 0.64, 0.7, () => RELIEFS[deed](b, 3, bronze, patina)));
      if (!far()) for (const s of SIDES) for (const y of [-0.03, 0.03]) b.move(s * 0.155, y, 0.012, () => { patina(b); PRINTS[deed](b, y > 0 ? 1 : 0); });
    });
    // Une guirlande sous la corniche.
    if (!far()) for (const s of SIDES) {
      const swag = curve(5, [s * 0.02, 0.276, 0.29], [s * 0.08, 0.25, 0.3], [s * 0.18, 0.25, 0.3], [s * 0.25, 0.278, 0.288]);
      patina(b);
      b.tube(swag, 0.0105, 5);
    }
  });
  mossy(b, 6, 0.36, 0.01, 0.045);
}, 0.25);

/** Trois disques de pierre polie, des filets chromés, des ailerons aux quatre coins. */
const stepped = (deed: Deed): Make => piece(9405, (b) => {
  const slate = (c: string): Paint => (p) => void p.use(c, { vary: 0.015, snow: 0.7 });
  slate('#4f5b68')(b);
  b.lathe([[R - 0.006, 0], [R, 0.006], [R, 0.06], [R - 0.012, 0.07], [0.35, 0.071]], 24);
  slate('#66737f')(b);
  b.lathe([[0.35, 0.068], [0.35, 0.13], [0.338, 0.14], [0.29, 0.141]], 24);
  slate('#7b8894')(b);
  b.lathe([[0.292, 0.138], [0.292, 0.29], [0.32, 0.3], [0.32, 0.322], [0.31, TOPS[4]], [0, TOPS[4]]], 24);
  if (!far()) for (const [r, y] of [[R, 0.052], [0.35, 0.122], [0.292, 0.158], [0.292, 0.274]] as const) { chrome(b); b.lathe([[r, y - 0.006], [r + 0.006, y - 0.004], [r + 0.006, y + 0.004], [r, y + 0.006]], 24); }
  // Les ailerons.
  for (let k = 0; k < 4; k++) b.turn(Math.PI / 4 + (k * Math.PI) / 2, () => {
    chrome(b);
    b.turn(-Math.PI / 2, () => b.slab([[0.27, 0.07], [0.4, 0.07], [0.375, 0.16], [0.32, 0.262], [0.27, 0.29]], 0.022));
  });
  carved(b, deed, 4, 0.294, 0.214, bronze, patina, 0.68);
  frieze(b, deed, R + 0.002, 0.026, 18, patina);
}, 0.2);

/** Une corolle de céramique, et la lumière qui en monte. */
const corolla = (deed: Deed): Make => glazed(9406, (b) => {
  clay(b);
  b.lathe(far() ? [[R * 0.94, 0], [0.33, 0.1], [0.27, 0.2]] : [[R * 0.92, 0], [R * 0.94, 0.02], [0.35, 0.09], [0.285, 0.15], [0.262, 0.22]], 24);
  honey(b);
  b.lathe(far() ? [[0.262, 0.2], [0.33, 0.26], [0.32, TOPS[5]], [0.26, TOPS[5]]] : [[0.262, 0.215], [0.29, 0.232], [0.33, 0.262], [0.334, 0.288], [0.322, TOPS[5]], [0.262, TOPS[5]]], 24);
  light(b);
  b.lathe([[0.265, TOPS[5] - 0.002], [0.24, TOPS[5] - 0.004]], 24);
  clay(b);
  b.lathe([[0.242, TOPS[5] - 0.002], [0, TOPS[5]]], 24);
  const n = far() ? 5 : 8;
  round(n, (a, k) => petal(b, a, [[0.3, 0.26, 0.05], [0.36, 0.19, 0.085], [0.4, 0.08, 0.075], [0.42, 0.012, 0]], k % 2 ? clay : (c) => void c.use('#efe6da', GLAZE), clay, { nv: 4, nu: 2, thick: 0.01, vein: light }), Math.PI / n, Math.PI / n + TAU);
  b.move(0, 0.155, 0.37, () => b.pitch(-0.42, () => b.size(0.74, 0.74, 0.74, () => RELIEFS[deed](b, 5, honey, crystal))));
  frieze(b, deed, 0.334, 0.275, 14, light);
}, 0.15);
const PLINTHS = [cairn, drum, niche, pedestal, stepped, corolla];

// ------------------------------------------------------- ce que l'on dépose à ses pieds

/** Une fleur à sa couleur, tournée vers +y. */
function flower(b: Builder, r: number, paint: Paint, heart: Paint): void {
  const n = far() ? 4 : 5;
  for (let k = 0; k < n; k++) b.turn((k / n) * TAU, () => b.pitch(1.12, () => { paint(b); blade(b, [[r * 0.12, r * 0.16, 0.004], [r * 0.62, r * 0.4, 0.007], [r, 0, 0]]); }));
  heart(b);
  b.move(0, r * 0.2, 0, () => b.lathe([[r * 0.26, -0.004], [0, r * 0.18]], 6));
}
/** Une couronne de feuilles et de fleurs, appuyée au socle, et son ruban. */
function wreath(b: Builder, leaf: readonly string[], gold: Paint): void {
  b.move(0, 0.105, 0.475, () => b.pitch(-0.42, () => {
    const r = 0.1;
    b.use(leaf[0], { vary: 0.05, snow: 0.6 });
    forth(b, () => b.tube(Array.from({ length: (far() ? 8 : 14) + 1 }, (_, k): Vec3 => polar((k / (far() ? 8 : 14)) * TAU, r, 0)), 0.021, 5));
    const n = far() ? 7 : 20;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      b.use(leaf[k % leaf.length], { vary: 0.07, snow: 0.6 });
      b.blade([Math.sin(a) * r, Math.cos(a) * r, 0.01], [Math.sin(a) * 0.55 + Math.cos(a) * 0.9, Math.cos(a) * 0.55 - Math.sin(a) * 0.9, 0.35], 0.065, far() ? 0.06 : 0.034, [Math.sin(a), Math.cos(a), 0.9]);
    }
    const m = far() ? 4 : 7;
    for (let k = 0; k < m; k++) {
      const a = ((k + 0.5) / m) * TAU;
      b.move(Math.sin(a) * r, Math.cos(a) * r, 0.022, () => forth(b, () => flower(b, k % 2 ? 0.032 : 0.04, (c) => void dyed(c, k % 2 ? '#fff2ea' : '#ffffff'), gold)));
    }
    // Le ruban noué en bas.
    for (const s of SIDES) {
      dyed(b);
      b.move(0, -r, 0.03, () => { b.roll(s * 1.25, () => b.pitch(0.2, () => blade(b, [[0, 0.007, 0.005], [0.034, 0.021, 0.012], [0.066, 0, 0]]))); b.roll(Math.PI - s * 0.36, () => b.pitch(-0.3, () => blade(b, [[0, 0.007, 0.004], [0.07, 0.018, 0.005], [0.085, 0.004, 0.004]]))); });
    }
  }));
}
const flame = (b: Builder, big = 1): void => { b.use('#ffd267', { ...GLAZE, glow: 2 }); blade(b, [[-0.004, 0.0085 * big, 0.0085 * big], [0.017 * big, 0.0125 * big, 0.0125 * big], [0.052 * big, 0, 0]]); };
const candle = (b: Builder, tall: number, r = 0.02): void => { b.use('#fbf0d6', { vary: 0.02, snow: 0 }); b.lathe(far() ? [[r, 0], [r, tall], [0, tall]] : [[r, 0], [r * 0.96, tall - 0.006], [r * 0.6, tall], [0, tall - 0.003]], 7); b.move(0, tall + 0.008, 0, () => flame(b)); };
const LAMPS: readonly Paint[] = [
  // Des godets de pierre pleins de graisse.
  (b) => { stone('#8f887c')(b); b.lathe(far() ? [[0.036, 0], [0.056, 0.04], [0, 0.03]] : [[0.036, 0], [0.056, 0.022], [0.058, 0.042], [0.046, 0.04], [0, 0.028]], 9); b.move(0, 0.036, 0, () => flame(b, 1.25)); },
  // Des lampes à huile.
  (b) => { bronze(b); b.lathe(far() ? [[0.03, 0], [0.03, 0.07], [0.055, 0.1], [0, 0.11]] : [[0.036, 0], [0.034, 0.01], [0.013, 0.02], [0.013, 0.062], [0.05, 0.078], [0.055, 0.096], [0.034, 0.112], [0, 0.114]], 10); b.tube([[0, 0.092, 0.03], [0, 0.102, 0.075]], [0.02, 0.013], 6); b.move(0, 0.11, 0.075, () => flame(b, 1.1)); },
  // Trois cierges de hauteurs inégales.
  (b) => { b.use('#4c5058', METAL).lathe([[0.058, 0], [0.06, 0.01], [0, 0.012]], 9); for (const [x, z, tall] of far() ? [[0, 0, 0.12]] as const : [[-0.022, -0.01, 0.12], [0.024, -0.004, 0.085], [0.0, 0.026, 0.055]] as const) b.move(x, 0.01, z, () => candle(b, tall)); },
  // Des lanternes à quatre vitres.
  (b) => { b.use('#3d444d', METAL).box(0.082, 0.014, 0.082, { bevel: 0.003 }); b.use('#ffcf73', { ...GLAZE, glow: 2 }).move(0, 0.014, 0, () => b.box(0.052, 0.085, 0.052, { bevel: 0.004 })); if (!far()) for (const x of SIDES) for (const z of SIDES) { b.use('#3d444d', METAL).move(x * 0.03, 0.014, z * 0.03, () => b.box(0.009, 0.088, 0.009, { bevel: 0 })); } b.use('#3d444d', METAL).move(0, 0.1, 0, () => b.turn(Math.PI / 4, () => b.lathe([[0.062, 0], [0.018, 0.034], [0.016, 0.044], [0, 0.05]], 4, { smooth: false }))); },
  // De petits projecteurs tournés vers elle.
  (b) => { chrome(b); b.lathe([[0.04, 0], [0.036, 0.012], [0.012, 0.016], [0.012, 0.04]], 9); b.move(0, 0.052, 0, () => b.pitch(-0.75, () => { chrome(b); b.lathe(far() ? [[0.02, -0.03], [0.042, 0.03]] : [[0, -0.034], [0.022, -0.03], [0.042, 0.024], [0.044, 0.032], [0.036, 0.03]], 10); b.use('#ffe9b8', { ...GLAZE, glow: 2 }).lathe([[0.037, 0.028], [0, 0.034]], 10); })); },
  // Deux gouttes de cristal posées sur un pétale.
  (b) => { clay(b); b.lathe([[0.05, 0], [0.052, 0.01], [0.022, 0.026], [0, 0.026]], 10); beam(b); b.move(0, 0.03, 0, () => b.lathe([[0, 0], [0.028, 0.034], [0.026, 0.05], [0, 0.1]], 6, { smooth: false })); },
];
/** Là où sont les deux lampes. Les mêmes que `LAMPS` dans `statue.rs`. */
const SPOTS: readonly Vec3[] = [[-0.27, 0, 0.44], [0.27, 0, 0.44]];
const gift = (age: number): Make => (age === 5 ? glazed : piece)(9420 + age, (b: Builder) => {
  wreath(b, age === 5 ? ['#6fbf94', '#93d8b4', '#4fa583'] : ['#4f8a3a', '#6aa548', '#3c7132'], age === 5 ? beam : worn);
  for (const at of SPOTS) b.move(...at, () => LAMPS[age](b));
  // Quelques fleurs coupées.
  if (!far()) for (const [x, z, a] of [[-0.14, 0.53, 0.5], [0.13, 0.55, -0.7], [0.19, 0.51, 0.3]] as const) b.move(x, 0.014, z, () => b.turn(a, () => { b.use('#5c9440', STILL).tube([[0, 0, -0.06], [0, 0.004, 0.03]], 0.0055, 4); b.move(0, 0.008, 0.045, () => b.pitch(1.1, () => flower(b, 0.034, x < 0 ? (c) => void c.use(CREAM, STILL) : (c) => void dyed(c), worn))); }));
}, 0.2);

/** La toile du premier jour : elle tombe en plis d'une pointe arrondie jusqu'au sol. Haute de 1, large de 1. */
const veil = piece(9430, (b) => {
  const [n, m] = far() ? [10, 4] : [22, 9];
  const at = (k: number, j: number): Vec3 => {
    const [a, v] = [(k / n) * TAU, j / m];
    const fold = (Math.cos(a * 9) * 0.05 + Math.cos(a * 4 + 1) * 0.045) * v ** 1.4;
    const r = 0.3 * Math.min(1, v * 5) ** 0.55 + 0.22 * v ** 0.85 + fold;
    return [Math.sin(a) * r, 1 - v ** 1.12, Math.cos(a) * r];
  };
  for (let k = 0; k < n; k++) for (let j = 0; j < m; j++) {
    b.use(j === m - 1 ? '#fff2dd' : k % 2 ? '#ffffff' : '#ece1d8', j === m - 1 ? STILL : { ...TEAM, sway: 0.04 });
    const quad = [at(k, j + 1), at(k + 1, j + 1), at(k + 1, j), at(k, j)];
    b.face(j ? quad : quad.slice(0, 3), 1).face((j ? quad : quad.slice(0, 3)).reverse(), 0.8);
  }
}, 0);
/** Une paillette d'or. */
const spark = piece(9431, (b) => {
  b.use('#ffe08a', { ...GLAZE, glow: 2 });
  for (let k = 0; k < 4; k++) b.roll((k * Math.PI) / 2, () => blade(b, [[0, 0.16, 0.12], [1, 0, 0]]));
}, 0);

export const STATUE: Record<string, Make> = {
  ...Object.fromEntries((['battle', 'hunt', 'trail'] as const).flatMap((deed) => PLINTHS.map((make, k) => [`${deed}:plinth@${k + 1}`, make(deed)]))),
  ...Object.fromEntries(LAMPS.map((_, k) => [`statue:gift@${k + 1}`, gift(k)])),
  'statue:veil': veil,
  'legend:spark': spark,
};
