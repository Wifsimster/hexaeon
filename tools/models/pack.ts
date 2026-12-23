import { deflateSync } from 'node:zlib';
import type { MeshData } from './lib/engine/mesh.ts';

/** Les positions sont rangées au 4096e de tuile : l'œil n'y voit rien. */
const FINE = 4096;

/**
 * Un modèle tel que le jeu le lit : voir `Packed` dans `look/library.rs`. Chaque nombre est l'écart avec celui du sommet
 * d'avant, et ce qui se ressemble est rangé ensemble : le fichier tient alors deux fois moins de place.
 */
export function pack(name: string, m: MeshData): Buffer {
  const count = m.pos.length / 3;
  const size = m.idx.length;
  const body = Buffer.alloc(count * 17 + size * 2);
  let at = 0;
  const words = (n: number, get: (i: number) => number): void => {
    for (let i = 0, was = 0; i < n; i++) {
      const v = get(i);
      const gap = ((v - was) << 16) >> 16;
      const flat = ((gap << 1) ^ (gap >> 15)) & 0xffff;
      body[at + i] = flat & 255;
      body[at + n + i] = flat >> 8;
      was = v;
    }
    at += n * 2;
  };
  const bytes = (from: Int8Array | Uint8Array, k: number): void => {
    for (let i = 0, was = 0; i < count; i++) {
      const v = from[i * 4 + k];
      body[at++] = (v - was) & 255;
      was = v;
    }
  };
  if (count > 0xffff || m.pos.some((v) => !(Math.abs(v) < 0x7fff / FINE))) throw new Error(`${name} : trop grand`);
  for (const k of [0, 1, 2]) words(count, (i) => Math.round(m.pos[i * 3 + k] * FINE));
  for (const k of [0, 1, 2]) bytes(m.nrm, k);
  for (const k of [0, 1, 2, 3]) bytes(m.col, k);
  for (const k of [0, 1, 2, 3]) bytes(m.mat, k);
  words(size, (i) => m.idx[i]);
  const packed = deflateSync(body, { level: 9 });
  const long = Buffer.byteLength(name);
  const head = Buffer.alloc(1 + long + 12);
  head.writeUInt8(long, 0);
  head.write(name, 1);
  [count, size, packed.length].forEach((n, k) => head.writeUInt32LE(n, 1 + long + k * 4));
  return Buffer.concat([head, packed]);
}
