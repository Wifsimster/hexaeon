import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { BUILDINGS } from './buildings.ts';
import { EXTRA } from './extra.ts';
import { FOLK } from './folk.ts';
import { MODELS } from './lib/assets/index.ts';
import { sketch, type MeshData } from './lib/engine/mesh.ts';
import { RESOURCES } from './resources.ts';
import { WILDS } from './wilds.ts';

/**
 * Range tous les modèles dans le fichier que le jeu embarque : `node tools/models/export.ts [--list] [--out fichier]`.
 * `lib/` vient de Petit Peuple (commit 9bfc2e9), sans autre changement que les `.ts` des imports.
 * Chaque modèle y est deux fois : tel quel, puis allégé pour être vu de loin (`nom~`).
 */

const parts: Buffer[] = [];
const put = (name: string, m: MeshData): void => {
  const count = m.pos.length / 3;
  const head = Buffer.alloc(1 + Buffer.byteLength(name) + 8);
  head.writeUInt8(Buffer.byteLength(name), 0);
  head.write(name, 1);
  head.writeUInt32LE(count, head.length - 8);
  head.writeUInt32LE(m.idx.length, head.length - 4);
  parts.push(head);
  for (const a of [m.pos, m.nrm, m.col, m.mat, m.idx]) parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
  if (process.argv.includes('--list')) console.log(name.padEnd(18), String(m.idx.length / 3).padStart(6), 'triangles');
};

// Un nom repris plus bas remplace le précédent.
const all = Object.entries({
  ...MODELS,
  ...EXTRA,
  ...FOLK,
  ...RESOURCES,
  ...BUILDINGS,
  ...WILDS,
});
for (const [name, make] of all) {
  put(name, make());
  if (!name.startsWith('speck')) put(`${name}~`, sketch(make));
}
const raw = Buffer.concat(parts);
const packed = deflateSync(raw, { level: 9 });
const out = process.argv.indexOf('--out');
writeFileSync(out > 0 ? process.argv[out + 1] : new URL('../../crates/client/models.bin', import.meta.url), packed);
console.log(`${all.length} modèles, ${(raw.length / 1e6).toFixed(1)} Mo bruts, ${(packed.length / 1e6).toFixed(1)} Mo compressés`);
