import type { Affine, Vec3 } from './lib/engine/math.ts';
import { Builder, sketch, type MeshData } from './lib/engine/mesh.ts';

/** Ce que `Builder` garde pour lui : sa place en ce moment, et ce qu'il a déjà dessiné. */
type Inside = { at: Affine; p: number[]; i: number[] };
/** Une pièce : son geste, celle qui la porte (-1 : le convoi), son pivot, et deux nombres propres à ce geste. */
type Joint = { way: string; on: number; at: Vec3; much: number; when: number };

/**
 * Un modèle qui se démonte. On le dessine d'un bloc, comme les autres, pour que l'ombre tombe d'une pièce sur l'autre ;
 * `joint` dit seulement où une pièce commence, et autour de quoi elle bouge. Le jeu lit tout cela dans le nom de la pièce :
 * `convoy1/03:shin:2:0.046,0.071,0.315:0:0.5`, voir `convoy.rs`.
 */
export class Rig extends Builder {
  private readonly joints: Joint[] = [];
  /** À partir de quel sommet, et de quel indice, l'on dessine quelle pièce. */
  private readonly runs: Array<[number, number, number]> = [];
  private on = -1;
  private readonly ao: number;
  /** De combien on le dessine plus haut que sa place : l'ombre prend tout ce qui est sous zéro pour enterré. */
  private readonly up: number;

  constructor(seed: number, ao = 0.5, up = 0) {
    super(seed);
    this.ao = ao;
    this.up = up;
  }

  private begin(k: number): void {
    const { p, i } = this as unknown as Inside;
    this.runs.push([p.length / 3, i.length, k]);
    this.on = k;
  }

  joint(way: string, at: Vec3, draw: () => void, much = 0, when = 0): this {
    const a = (this as unknown as Inside).at;
    if (Math.hypot(a[0] - 1, a[5] - 1, a[10] - 1) > 1e-6) throw new Error(`${way} : une pièce ne se pose pas de travers`);
    const on = this.on;
    this.joints.push({ way, on, at: [at[0] + a[3], at[1] + a[7], at[2] + a[11]], much, when });
    this.begin(this.joints.length - 1);
    draw();
    this.begin(on);
    return this;
  }

  /** Chaque pièce, son pivot à l'origine. */
  pieces(): Array<[string, MeshData]> {
    const whole = this.build(this.ao);
    const ends = [...this.runs.slice(1), [whole.pos.length / 3, whole.idx.length, -1]];
    const runs = this.runs.map(([v, i, k], n) => ({ k, v, i, w: ends[n][0], j: ends[n][1] })).filter((r) => r.j > r.i || r.w > r.v);
    if (runs.some((r) => r.k < 0) || (runs[0]?.v ?? 1) > 0) throw new Error('un morceau ne tient à aucune pièce');
    return this.joints.map(({ way, on, at, much, when }, k): [string, MeshData] => {
      const mine = runs.filter((r) => r.k === k);
      const near = new Map<number, number>();
      for (const r of mine) for (let v = r.v; v < r.w; v++) near.set(v, near.size);
      const old = [...near.keys()];
      const four = <T extends Int8Array | Uint8Array>(from: T, to: T): T => { old.forEach((v, n) => { for (let q = 0; q < 4; q++) to[n * 4 + q] = from[v * 4 + q]; }); return to; };
      const pos = new Float32Array(old.flatMap((v) => [0, 1, 2].map((q) => whole.pos[v * 3 + q] - at[q])));
      const idx = new Uint32Array(mine.flatMap((r) => [...whole.idx.slice(r.i, r.j)].map((v) => near.get(v)!)));
      if (idx.length === 0) throw new Error(`${way} : une pièce vide`);
      const mesh = { ...whole, pos, idx, nrm: four(whole.nrm, new Int8Array(old.length * 4)), col: four(whole.col, new Uint8Array(old.length * 4)), mat: four(whole.mat, new Uint8Array(old.length * 4)) };
      const short = (v: number): string => String(Math.round(v * 1e4) / 1e4);
      return [[String(k).padStart(2, '0'), way, on, at.map((v, q) => short(q === 1 ? v - this.up : v)).join(','), short(much), short(when)].join(':'), mesh];
    });
  }
}

/** Une pièce, si ce que l'on dessine se démonte ; sinon, la même chose d'un bloc. */
export function joint(b: Builder, way: string, at: Vec3, draw: () => void, much = 0, when = 0): void {
  if (b instanceof Rig) b.joint(way, at, draw, much, when);
  else draw();
}

/** Le même, allégé pour être vu de loin : les mêmes pièces, dans le même ordre. */
export function sketched(make: () => Rig): Rig {
  const all: Rig[] = [];
  sketch(() => {
    all.push(make());
    return all[0].build(0);
  });
  return all[0];
}
