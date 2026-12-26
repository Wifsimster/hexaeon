import { dab, far, FLAT, type Dye, type Finish, type Form, lock, place, SIDES, type Spot, stalk, stem, TAU } from '../fauna/craft.ts';
import { clamp, compose, cross, dot, lerp, smoothstep, sub, translation, unit, type Affine, type Vec3 } from '../lib/engine/math.ts';
import { type Builder, type MeshData, mix, rgb } from '../lib/engine/mesh.ts';
import { Rig } from '../rig.ts';

/**
 * De quoi faire un géant : une bête en pièces, comme les convois, qui porte sur son dos un morceau de paysage. Il est
 * dessiné debout ; `giant.rs` le couche. Ce qui a la teinte 1 prend la couleur du sol où il dort, voir `thing.wesl`.
 */

/** Ce que `Builder` garde pour lui. */
type Inside = {
  at: Affine;
  m: number[];
  i: number[];
  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: readonly [number, number, number], sway?: number): number;
};

export const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const between = (a: Vec3, b: Vec3, f: number): Vec3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
const on = (a: Affine, p: Vec3): Vec3 => [0, 4, 8].map((r) => a[r] * p[0] + a[r + 1] * p[1] + a[r + 2] * p[2] + a[r + 3]) as unknown as Vec3;
const lin = (c: number): number => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const back = (c: number): number => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** Un grain doux et sans couture, de -1 à 1. */
export const grain = (p: Vec3, k: number, seed = 0): number =>
  (Math.sin(p[0] * k + seed * 1.7 + Math.sin(p[2] * k * 0.7 + seed)) * Math.sin(p[2] * k * 0.9 - seed * 0.6 + p[1] * k * 0.5) + Math.sin(p[1] * k * 1.1 + p[0] * k * 0.4 + seed * 2.3) * 0.5) / 1.5;

export interface Skin { sides: number; steps?: number; from?: number; to?: number; finish?: Finish }
export interface Graft { tint?: string; second?: string; sway?: number; snow?: number; keep?: (p: Vec3) => boolean; dye?: (c: Vec3, p: Vec3) => Vec3 }

export class Giant extends Rig {
  /** L'ombre propre des plantes greffées, sommet par sommet : la grille du corps est trop grosse pour elles. */
  private readonly own = new Map<number, number>();

  /** Une pièce peut être posée de travers : elle bouge alors selon les axes du corps, pas selon les siens. */
  override joint(way: string, at: Vec3, draw: () => void, much = 0, when = 0): this {
    const me = this as unknown as Inside;
    const held = me.at;
    me.at = translation(...on(held, at));
    const straight = me.at;
    super.joint(way, [0, 0, 0], () => {
      me.at = held;
      draw();
      me.at = straight;
    }, much, when);
    me.at = held;
    return this;
  }

  /** Une peau lisse, peinte point par point. */
  skin(form: Form, dye: Dye, { sides, steps = 2, from = 0, to = form.last, finish = {} }: Skin): this {
    const light = far();
    const n = light ? Math.max(5, Math.round(sides * 0.45)) : sides;
    const count = Math.max(2, Math.round((to - from) * steps * (light ? 0.45 : 1)));
    const at = Array.from({ length: count + 1 }, (_, k) => lerp(from, to, k / count));
    const rows = at.map((t) => Array.from({ length: n }, (_, s) => form.at(t, (s / n) * TAU)));
    return this.sheet(rows, (p, s, k) => (typeof dye === 'string' ? dye : dye(p, (s / n) * TAU, at[k])), finish, true);
  }

  /** Une nappe de points : ses normales sont douces, chaque point a sa teinte. `round` : le dernier de chaque rang rejoint le premier. */
  sheet(rows: ReadonlyArray<readonly Vec3[]>, dye: (p: Vec3, s: number, k: number) => string, finish: Finish = {}, ring = false, out?: Vec3): this {
    const me = this as unknown as Inside;
    const n = rows[0].length;
    const middle = rows.map((r) => r.reduce((s, p) => add(s, p, 1 / n), [0, 0, 0] as Vec3));
    const past = (s: number): number => (ring ? (s + n) % n : clamp(s, 0, n - 1));
    const ids = rows.map((row, k) => row.map((p, s) => {
      const [above, below] = [Math.min(rows.length - 1, k + 1), Math.max(0, k - 1)];
      const across = sub(row[past(s + 1)], row[past(s - 1)]);
      let normal = cross(across, sub(rows[above][s], rows[below][s]));
      // Une pointe regarde droit devant elle.
      if (Math.hypot(...across) < 1e-5) normal = sub(p, k === 0 ? middle[1] : middle[rows.length - 2]);
      const away = out ?? sub(p, between(middle[below], middle[above], 0.5));
      if (dot(normal, away) < 0) normal = [-normal[0], -normal[1], -normal[2]];
      const u = unit(normal);
      this.use('#ffffff', { vary: 0.03, snow: 0.12, ...finish });
      const vary = finish.vary ?? 0.03;
      const k2 = 1 + (this.random() - 0.5) * 2 * vary;
      const c = rgb(dye(p, s, k)).map((v) => Math.min(255, v * k2)) as unknown as Vec3;
      return [me.vertex(p[0], p[1], p[2], u[0], u[1], u[2], c), u] as const;
    }));
    for (let k = 1; k < rows.length; k++) for (let s = ring ? 0 : 1; s < n; s++) {
      const j = past(s - 1);
      const quad = [[k - 1, j], [k - 1, s], [k, s], [k, j]] as const;
      for (const t of [[0, 1, 2], [0, 2, 3]]) {
        const [a, b, c] = t.map((q) => quad[q]);
        const [p, q, r] = [a, b, c].map(([y, x]) => rows[y][x]);
        const face = cross(sub(q, p), sub(r, p));
        if (Math.hypot(...face) < 1e-9) continue;
        const front = dot(face, add(add(ids[a[0]][a[1]][1], ids[b[0]][b[1]][1]), ids[c[0]][c[1]][1])) > 0;
        const tri = [a, b, c].map(([y, x]) => ids[y][x][0]);
        me.i.push(...(front ? tri : tri.reverse()));
      }
    }
    return this;
  }

  /** Un point et sa normale, choisie : elle peut mentir. Puis un triangle entre trois points. */
  point(p: Vec3, n: Vec3, color: string): number {
    return (this as unknown as Inside).vertex(p[0], p[1], p[2], n[0], n[1], n[2], rgb(color));
  }
  weave(a: number, b: number, c: number): void {
    (this as unknown as Inside).i.push(a, b, c);
  }

  /** Plante ici un modèle tout fait. `tint` remplace la teinte que le terrain lui aurait donnée ; `second`, l'autre. */
  graft(m: MeshData, { tint = '#ffffff', second = '#ffffff', sway = 1, snow = 1, keep, dye }: Graft = {}): this {
    const me = this as unknown as Inside;
    const ids: number[] = [];
    for (let v = 0; v < m.pos.length / 3; v++) {
      const p: Vec3 = [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]];
      if (keep && !keep(p)) {
        ids.push(-1);
        continue;
      }
      const which = m.mat[v * 4 + 3];
      const by = rgb(which > 100 && which < 200 ? tint : which >= 200 ? second : '#ffffff');
      let c = [0, 1, 2].map((i) => back(lin(m.col[v * 4 + i]) * lin(by[i]))) as unknown as Vec3;
      if (dye) c = dye(c, p);
      const id = me.vertex(p[0], p[1], p[2], m.nrm[v * 4] / 127, m.nrm[v * 4 + 1] / 127, m.nrm[v * 4 + 2] / 127, c);
      me.m.splice(-4, 4, (m.mat[v * 4] / 255) * sway, (m.mat[v * 4 + 1] / 255) * snow, Math.round(m.mat[v * 4 + 2] / 85), 0);
      this.own.set(id, m.col[v * 4 + 3] / 255);
      ids.push(id);
    }
    for (let t = 0; t < m.idx.length; t += 3) {
      const tri = [0, 1, 2].map((q) => ids[m.idx[t + q]]);
      if (tri.every((id) => id >= 0)) me.i.push(...tri);
    }
    return this;
  }

  override build(ao = 0.75): MeshData {
    const m = super.build(ao);
    for (const [v, own] of this.own) m.col[v * 4 + 3] = Math.round(own * lerp(255, m.col[v * 4 + 3], 0.45));
    return m;
  }
}

/** Dresse un dessin sur la peau : son pied en `p`, son haut entre la peau et le ciel (`up` : 1, tout droit). */
export function rooted(b: Builder, { p, n }: Spot, turn: number, draw: () => void, { up = 0.5, sink = 0.02, size = 1 }: { up?: number; sink?: number; size?: number } = {}): void {
  const y = unit(between(n, [0, 1, 0], up));
  const x = unit(cross(y, [Math.sin(turn), 0.001, Math.cos(turn)]));
  const z = cross(x, y);
  const o = add(p, n, -sink);
  b.within([x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]], () => b.size(size, size, size, draw));
}

export interface Sod {
  from: number;
  to: number;
  /** Jusqu'à quel angle elle descend sur les flancs, à cette place de l'axe (de 0 à 1). */
  reach: (u: number, side: number) => number;
  thick: number;
  /** La tranche : une motte arrachée. */
  soil?: readonly [string, string];
  /** La teinte du dessus : blanc, celle du sol. */
  top?: string | ((p: Vec3) => string);
  tint?: 0 | 1;
  /** Combien elle bosselle. */
  lumps?: number;
  cols?: number;
  rows?: number;
  seed?: number;
  snow?: number;
  /** Où elle s'amincit, de 0 à 1 : au fond d'une mare. */
  dip?: (p: Vec3) => number;
}
/** Une couche de terre et d'herbe jetée sur un corps, aux bords déchirés. */
export function sod(b: Giant, form: Form, { from, to, reach, thick, soil = ['#6d4a2c', '#4b321f'], top = '#ffffff', tint = 1, lumps = 0.5, cols = 13, rows = 18, seed = 1, snow = 1, dip = () => 1 }: Sod): void {
  const [n, m] = far() ? [Math.max(5, Math.round(cols * 0.45)), Math.max(5, Math.round(rows * 0.45))] : [cols, rows];
  const spot = (u: number, v: number): { p: Vec3; n: Vec3; edge: number } => {
    const side = v * 2 - 1;
    // Les coins s'arrondissent, les bouts et les bords ondulent.
    const end = Math.abs(u * 2 - 1);
    const round = (1 - end ** 5 * 0.55) * (Math.abs(side) > 0.55 ? 1 + ((Math.abs(side) - 0.55) / 0.45) * (0.1 * Math.sin(u * 17 + seed * 3 + Math.sign(side) * 2) + 0.06 * Math.sin(u * 39 + seed + Math.sign(side))) : 1);
    const tip = end > 0.6 ? ((end - 0.6) / 0.4) * (0.05 * Math.sin(side * 5 + seed * 2 + u) + 0.03 * Math.sin(side * 13 + seed)) : 0;
    const t = clamp(u + tip, 0, 1);
    const s = place(form, form.at(lerp(from, to, t), 0)[form.axis], side * reach(u, side) * round);
    return { ...s, edge: Math.min(1 - Math.abs(side), Math.min(u, 1 - u) * 2.4) };
  };
  const grid = Array.from({ length: m + 1 }, (_, k) => Array.from({ length: n + 1 }, (_, i) => spot(k / m, i / n)));
  const up = grid.map((r) => r.map(({ p, n: q, edge }) => add(p, q, thick * (0.62 + 0.38 * smoothstep(0, 0.3, edge)) * (1 + lumps * grain(p, 6.5, seed)) * dip(p))));
  const skirt = grid.map((r) => r.map(({ p, n: q }) => add(add(p, q, -0.015), [0, -1, 0], thick * 0.55)));
  const hue = typeof top === 'string' ? (p: Vec3): string => mix(top, '#c9c9b0', 0.18 + 0.18 * grain(p, 9, seed)) : top;
  b.sheet(up, (p) => hue(p), { tint, snow, vary: 0.035 }, false, [0, 1, 0]);
  // La tranche de terre, tout autour.
  const rim: Array<readonly [number, number]> = [
    ...Array.from({ length: n }, (_, i) => [0, i] as const), ...Array.from({ length: m }, (_, k) => [k, n] as const),
    ...Array.from({ length: n }, (_, i) => [m, n - i] as const), ...Array.from({ length: m }, (_, k) => [m - k, 0] as const),
  ];
  const heart = grid[Math.round(m / 2)][Math.round(n / 2)].p;
  rim.forEach(([k, i], j) => {
    const [l, h] = rim[(j + 1) % rim.length];
    const quad = [up[k][i], up[l][h], skirt[l][h], skirt[k][i]];
    const face = cross(sub(quad[1], quad[0]), sub(quad[2], quad[0]));
    const out = add(grid[k][i].n, sub(up[k][i], heart), 0.8);
    b.use(soil[j % 3 ? 0 : 1], { vary: 0.1, snow: 0.1 }).face(dot(face, out) < 0 ? quad.reverse() : quad);
  });
}
/** Un point du dessus d'une motte ou d'un corps, pour y planter quelque chose. */
export const upon = (form: Form, at: number, a: number, thick = 0): Spot => {
  const s = place(form, at, a);
  return { p: add(s.p, s.n, thick), n: s.n };
};

/** Une touffe d'herbe, de la couleur du sol. */
export function tuft(b: Builder, { p, n }: Spot, count: number, high: number, { tint = 1, hues = ['#ffffff', '#fff6cf', '#eef2d0'], wide = 0.2, snow = 0.7 }: { tint?: 0 | 1; hues?: readonly string[]; wide?: number; snow?: number } = {}): void {
  const light = far();
  for (let k = 0; k < count; k++) {
    const [a, r, l] = [k * 2.39996 + p[0] * 9, 0.25 + b.random() * 0.5, high * (0.7 + b.random() * 0.6)];
    if (light && k % 3) continue;
    const d = unit([n[0] * 0.5 + Math.sin(a) * r, 1, n[2] * 0.5 + Math.cos(a) * r]);
    b.use(hues[k % hues.length], { tint, vary: 0.08, sway: 0.1, snow }).blade(add(p, [Math.sin(a) * high * 0.18, -0.012, Math.cos(a) * high * 0.18]), d, l, l * wide * (light ? 2 : 1), unit([d[0], 0.6, d[2]]), 1, 0.1, l * 0.12);
  }
}

export interface Eye {
  /** Vers où il regarde : de côté, puis un peu vers le haut. */
  yaw: number;
  up?: number;
  iris: string;
  lid: string;
  ring: string;
  /** La pupille : couchée (un ruminant), ronde ou fendue. */
  pupil?: 'bar' | 'round' | 'slit';
  dark?: string;
}
/** Un œil, dans son orbite, et la paupière qui se ferme dessus : une pièce, `lid`, qui tourne autour de l'œil. */
export function eye(b: Giant, s: number, at: Vec3, r: number, { yaw, up = 0.08, iris, lid, ring, pupil = 'round', dark = '#1d1310' }: Eye): void {
  const still: Finish = { vary: 0, snow: 0 };
  const cap = (R: number, f0: number, f1: number, n: number, m: number): Vec3[][] => Array.from({ length: m + 1 }, (_, k) => Array.from({ length: n + 1 }, (_, j): Vec3 => {
    const [f, a] = [lerp(f0, f1, k / m), lerp(-1.5, 1.5, j / n)];
    return [R * Math.sin(a), R * Math.cos(a) * Math.sin(f), R * Math.cos(a) * Math.cos(f)];
  }));
  const frame = (draw: () => void): void => void b.move(s * at[0], at[1], at[2], () => b.turn(s * yaw, () => b.pitch(-up, draw)));
  frame(() => {
    const disc = (ro: number, z0: number, z1: number, hue: string, finish: Finish, n: number, wide = 1, tall = 1): void => {
      const rim = Array.from({ length: n }, (_, k): Vec3 => [Math.sin((k / n) * TAU) * ro * wide, Math.cos((k / n) * TAU) * ro * tall, z0]);
      b.use(hue, finish);
      for (let k = 0; k < n; k++) b.face([[0, 0, z1], rim[(k + 1) % n], rim[k]]);
    };
    const n = far() ? 7 : 14;
    // L'orbite, puis le globe, l'iris et la pupille.
    b.sheet([[r * 1.75, -r * 0.62], [r * 1.42, r * 0.02], [r * 1.06, r * 0.1], [r * 0.9, -r * 0.2]].map(([w, z]) => Array.from({ length: n }, (_, k): Vec3 => [Math.sin((k / n) * TAU) * w, Math.cos((k / n) * TAU) * w * 0.94, z])), (_, __, k) => (k > 1 ? mix(ring, dark, 0.75) : ring), FLAT, true, [0, 0, 1]);
    b.sheet([100, 74, 48].map((d) => (d * Math.PI) / 180).map((d) => Array.from({ length: n }, (_, k): Vec3 => [Math.sin((k / n) * TAU) * Math.sin(d) * r, Math.cos((k / n) * TAU) * Math.sin(d) * r, Math.cos(d) * r])), () => dark, still, true);
    disc(r * 0.78, r * 0.64, r * 0.99, iris, { ...still, glow: 3 }, n);
    const [w, h] = pupil === 'bar' ? [0.52, 0.27] : pupil === 'slit' ? [0.16, 0.62] : [0.36, 0.36];
    disc(r, r * 0.985, r * 1.03, '#0e0908', still, far() ? 5 : 10, w, h);
    if (!far()) dab(b.use('#fffaf0', still), { p: [-s * r * 0.33, r * 0.38, r * 0.9], n: unit([-s * 0.3, 0.35, 1]) }, r * 0.15, 1, 6);
  });
  b.joint('lid', [s * at[0], at[1], at[2]], () => frame(() => {
    const [n, m] = far() ? [4, 2] : [8, 5];
    b.sheet(cap(r * 1.12, -0.62, 1.9, n, m), (_, __, k) => (k === 0 ? mix(lid, dark, 0.6) : lid), { ...FLAT, vary: 0.02 }, false);
    b.sheet(cap(r * 1.0, -0.62, 1.2, n, 1), () => mix(lid, dark, 0.55), FLAT, false);
  }), s * yaw, up);
}

/** Un corps courbe : on suit un fil dans le plan de la bête. À chaque place : hauteur, avancée, demi-largeur, demi-épaisseur. L'angle se compte depuis l'avant (ou le dessus, si `axis` vaut 2). */
export function pipe(rows: ReadonlyArray<readonly [y: number, z: number, wide: number, deep: number]>, axis: 1 | 2 = 1, swell: (p: Vec3, a: number) => number = () => 0): Form {
  const wire = stalk(rows.map(([y, z, w, d]) => [y, z, w, d] as const));
  const thread = (t: number): readonly [number, number, number, number] => {
    // Les deux côtés d'un anneau disent son milieu et ses rayons.
    const [front, side] = [wire.at(t, 0), wire.at(t, Math.PI / 2)];
    return [side[1], side[2], side[0], front[2] - side[2]];
  };
  return { last: rows.length - 1, axis, at: (t, a) => {
    const [y, z, w, d] = thread(t);
    const [y0, z0] = thread(Math.max(0, t - 0.05));
    const [y1, z1] = thread(Math.min(rows.length - 1, t + 0.05));
    const l = Math.hypot(y1 - y0, z1 - z0) || 1;
    // Le dessus, d'équerre avec le fil : l'avant quand il monte, le haut quand il s'allonge.
    const s = axis === 1 ? Math.sign(y1 - y0 || 1) : -Math.sign(z1 - z0 || 1);
    const [uy, uz] = [(-(z1 - z0) / l) * s, ((y1 - y0) / l) * s];
    const p: Vec3 = [Math.sin(a) * w, y + Math.cos(a) * d * uy, z + Math.cos(a) * d * uz];
    const g = Math.max(0, w) > 0.001 ? swell(p, a) : 0;
    return [p[0] + Math.sin(a) * g, p[1] + Math.cos(a) * g * uy, p[2] + Math.cos(a) * g * uz];
  } };
}

/** Une jambe : la hanche, le genou, la cheville ; chacune sa pièce. `when` : sa place dans la foulée. */
export function leg(b: Giant, s: number, when: number, [hip, knee, ankle]: readonly [Vec3, Vec3, Vec3], draw: { thigh: () => void; shin: () => void; foot: () => void }): void {
  const side = ([x, y, z]: Vec3): Vec3 => [s * x, y, z];
  b.joint('thigh', side(hip), () => {
    draw.thigh();
    b.joint('shin', side(knee), () => {
      draw.shin();
      b.joint('foot', side(ankle), draw.foot, s, when);
    }, s, when);
  }, s, when);
}

/** Des mèches semées au hasard sur une forme, dans une fenêtre : l'axe, l'angle. */
export function shag(b: Giant, form: Form, [z0, z1]: readonly [number, number], [a0, a1]: readonly [number, number], count: number, way: (s: Spot, side: number) => Vec3, long: number, wide: number, hues: readonly string[], lift = 0.3): void {
  for (let k = 0; k < count; k++) for (const s of SIDES) {
    const u = (k + 0.5) / count;
    const v = (k * 0.618034 + (s > 0 ? 0.31 : 0)) % 1;
    const at = place(form, lerp(z0, z1, u) + (b.random() - 0.5) * 0.04, s * lerp(a0, a1, v));
    const l = long * (0.75 + b.random() * 0.5);
    const hue = hues[Math.floor(b.random() * hues.length)];
    if (!far() || k % 4 === 0) lock(b, at, way(at, s), l * (far() ? 1.35 : 1), wide * (far() ? 2 : 1), hue, lift);
  }
}

/** Une écaille : une pyramide émoussée à cernes, posée sur une forme. Son milieu, sa demi-longueur, sa demi-largeur en angle. */
export function scute(b: Giant, form: Form, [at, a]: readonly [number, number], long: number, turn: number, high: number, hues: readonly string[], plain = false): void {
  const n = far() ? 6 : plain ? 10 : 14;
  const steps = far() || plain ? [[1, -0.01], [0.86, 0.6], [0.3, 1]] : [[1, -0.02], [0.93, 0.3], [0.72, 0.42], [0.68, 0.62], [0.44, 0.72], [0.4, 0.9], [0.14, 1]];
  const ring = ([f, up]: readonly number[]): Vec3[] => Array.from({ length: n }, (_, k) => {
    const w = (k / n) * TAU;
    // Entre le rond et le carré, un peu de travers.
    const q = 1 / (Math.abs(Math.cos(w)) ** 3 + Math.abs(Math.sin(w)) ** 3) ** (1 / 3);
    const f2 = f * q * (1 + 0.05 * Math.sin(w * 3 + at * 31 + a * 7));
    const s = place(form, at + Math.cos(w) * long * f2, a + Math.sin(w) * turn * f2);
    return add(s.p, s.n, high * up);
  });
  const rows = steps.map(ring);
  const { p, n: out } = place(form, at, a);
  const tip = add(p, out, high * 1.04);
  rows.push(rows[0].map(() => tip));
  b.sheet(rows, (q, _, k) => mix(hues[Math.min(hues.length - 1, (k % 2) + (k === 0 ? 2 : 0))], hues[2], Math.max(0, k / rows.length - 0.3) + 0.15 * grain(q, 20)), { snow: 0.7, vary: 0.05 }, true, out);
}

export interface Crust {
  sides: number;
  rows: number;
  from?: number;
  to?: number;
  /** Ce qui sépare deux plaques, leur épaisseur, et de combien elles se bousculent. */
  gap: number;
  thick: number;
  wild?: number;
  hues: readonly string[];
  keep?: (p: Vec3, a: number) => boolean;
  finish?: Finish;
}
/** Une croûte de pierre : des plaques taillées, toutes différentes, séparées par des fentes. */
export function crust(b: Giant, form: Form, { sides, rows, from = 0.12, to = form.last - 0.12, gap, thick, wild = 0.32, hues, keep = () => true, finish = {} }: Crust): void {
  const [n, m] = far() ? [Math.max(5, Math.round(sides * 0.5)), Math.max(2, Math.round(rows * 0.42))] : [sides, rows];
  const luck = Array.from({ length: (m + 1) * n * 2 }, () => b.random() * 2 - 1);
  const at = (k: number, s: number): readonly [number, number] => {
    const j = (k * n + ((s + n) % n)) * 2;
    const rim = k === 0 || k === m ? 0 : 1;
    return [lerp(from, to, (k + luck[j] * wild * rim) / m), ((s + luck[j + 1] * wild + (k % 2) * 0.35) / n) * TAU];
  };
  const spot = (t: number, a: number): Spot => {
    const p = form.at(t, a);
    const e = 0.05;
    const q = cross(sub(form.at(t, a + e), form.at(t, a - e)), sub(form.at(Math.min(form.last, t + e), a), form.at(Math.max(0, t - e), a)));
    const away = sub(p, form.at(t, a + Math.PI));
    return { p, n: unit(dot(q, away) < 0 ? [-q[0], -q[1], -q[2]] : q) };
  };
  for (let k = 0; k < m; k++) for (let s = 0; s < n; s++) {
    const corners = [at(k, s), at(k, s + 1), at(k + 1, s + 1), at(k + 1, s)];
    // Une plaque sur trois a cassé en deux.
    const parts = !far() && b.random() < 0.3 ? [[corners[0], corners[1], corners[2]], [corners[0], corners[2], corners[3]]] : [corners];
    for (const part of parts) {
      const all = part.map(([t, a]) => spot(t, a));
      const heart = all.reduce((q, c) => add(q, c.p, 1 / all.length), [0, 0, 0] as Vec3);
      const out = unit(all.reduce((q, c) => add(q, c.n), [0, 0, 0] as Vec3));
      const hue = hues[Math.floor(b.random() * hues.length)];
      // De loin, elles sont plus grandes : il faut les lever pour que le corps bombé ne les perce pas.
      const high = thick * (0.7 + b.random() * 0.6) * (far() ? 1.9 : 1);
      if (!keep(heart, part[0][1])) continue;
      const pull = (c: Spot, by: number, up: number): Vec3 => {
        const d = sub(heart, c.p);
        const l = Math.hypot(...d) || 1;
        return add(add(c.p, d, Math.min(0.45, by / l)), c.n, up);
      };
      const low = all.map((c) => pull(c, gap * 0.5, -0.02));
      const mid = all.map((c) => pull(c, gap * 0.5, high * 0.55));
      const top = all.map((c) => pull(c, gap * 0.5 + thick * 0.55, high));
      const lay = (ring: readonly Vec3[], to: Vec3, light: number): void => {
        const pts = ring.filter((p, i) => Math.hypot(...sub(p, ring[(i + 1) % ring.length])) > 1e-4);
        if (pts.length < 3) return;
        b.face(dot(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])), to) < 0 ? [...pts].reverse() : pts, light);
      };
      b.use(hue, { vary: 0.05, snow: 0.5, ...finish });
      const peak = add(top.reduce((q, c) => add(q, c, 1 / top.length), [0, 0, 0] as Vec3), out, high * 0.12);
      top.forEach((c, i) => lay([c, top[(i + 1) % top.length], peak], out, 1.02 + (b.random() - 0.5) * 0.08));
      all.forEach((_, i) => {
        const j = (i + 1) % all.length;
        const away = add(sub(between(mid[i], mid[j], 0.5), heart), out, 0.2);
        if (!far()) lay([mid[i], mid[j], top[j], top[i]], add(away, out, 1), 1.16);
        lay([low[i], low[j], far() ? top[j] : mid[j], far() ? top[i] : mid[i]], away, 0.8);
      });
    }
  }
}

/** Un cristal, dressé sur la peau. */
export function gem(b: Builder, s: Spot, r: number, high: number, turn: number, hue: string, lean = 0.3): void {
  rooted(b, s, turn, () => b.pitch(lean, () => b.use(hue, { glow: 3, snow: 0.15, vary: 0.06 }).lathe([[r * 0.75, -0.03], [r, high * 0.68], [r * 0.25, high * 0.96], [0, high]], 5, { smooth: false, spin: turn })), { up: 0.35, sink: 0.01 });
}

/** Des griffes, en éventail au bout d'une patte. */
export function claws(b: Giant, at: Vec3, turn: number, count: number, spread: number, reach: number, r: number, [root, tip]: readonly [string, string], finish: Finish = { snow: 0 }): void {
  for (let k = 0; k < count; k++) {
    const a = turn + (k - (count - 1) / 2) * spread;
    const d: Vec3 = [Math.sin(a), 0, Math.cos(a)];
    const p = add(at, d, reach);
    b.use(root, finish);
    const line = [p, add(add(p, d, r * 2.6), [0, r * 0.5, 0]), add(add(p, d, r * 5), [0, -r * 0.6, 0]), [p[0] + d[0] * r * 6.2, 0.006, p[2] + d[2] * r * 6.2]] as Vec3[];
    stem(b, line, (u) => r * (1 - u) ** 0.55, (u) => mix(root, tip, u), { around: 6, steps: 2, finish });
  }
}
