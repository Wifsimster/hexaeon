import { writeFileSync } from 'node:fs';
import { ARMS } from './ages/arms.ts';
import { ARSENALS } from './ages/arsenal.ts';
import { COAST_AGES } from './ages/coast.ts';
import { CRAFTS } from './ages/crafts.ts';
import { DENS } from './ages/den.ts';
import { MANUFACTURE } from './ages/factory.ts';
import { FOREST_AGES } from './ages/forest.ts';
import { LORE } from './ages/lore.ts';
import { MARKETS } from './ages/markets.ts';
import { MARSH_AGES } from './ages/marsh.ts';
import { MOUNTAIN_AGES } from './ages/mountain.ts';
import { STORES } from './ages/stores.ts';
import { VOLCANO_AGES } from './ages/volcano.ts';
import { GREEN_WONDERS } from './ages/wonders-green.ts';
import { SHORE_WONDERS } from './ages/wonders-shore.ts';
import { STONE_WONDERS } from './ages/wonders-stone.ts';
import { BUILDINGS } from './buildings.ts';
import { CREEDS } from './creeds.ts';
import { DWELLINGS } from './dwellings.ts';
import { ENGINES, SHOTS } from './engines.ts';
import { EPOCHS } from './epochs.ts';
import { EXTRA } from './extra.ts';
import { FAUNA } from './fauna.ts';
import { GREEN_FLORA } from './flora/green.ts';
import { HIGH_FLORA } from './flora/high.ts';
import { SHORE_FLORA } from './flora/shore.ts';
import { FIRST_FINDS } from './finds/first.ts';
import { FORGE_WORKS } from './finds/forge.ts';
import { GREEN_FINDS } from './finds/green.ts';
import { HIGH_FINDS } from './finds/high.ts';
import { LAST_FINDS } from './finds/last.ts';
import { FOLK } from './folk.ts';
import { ATOM_FOLK } from './folk/atom.ts';
import { BRONZE_FOLK } from './folk/bronze.ts';
import { INDUSTRY_FOLK } from './folk/industry.ts';
import { MEDIEVAL_FOLK } from './folk/medieval.ts';
import { RIDER_FOLK } from './folk/riders.ts';
import { STARS_FOLK } from './folk/stars.ts';
import { FOODS } from './foods.ts';
import { GIANTS, RELICS } from './giants/index.ts';
import { GOODS } from './goods.ts';
import { HIRE } from './hire.ts';
import { LAMPS } from './lamps.ts';
import { DAMS, SITES } from './dams/index.ts';
import { LEGENDS } from './legends/index.ts';
import { COAST } from './lands/coast.ts';
import { FOREST } from './lands/forest.ts';
import { MARSH } from './lands/marsh.ts';
import { MOUNTAIN } from './lands/mountain.ts';
import { VOLCANO } from './lands/volcano.ts';
import { MODELS } from './lib/assets/index.ts';
import { sketch, type MeshData } from './lib/engine/mesh.ts';
import { CRAG_TACK } from './mounts/crag.ts';
import { HERD_TACK } from './mounts/herd.ts';
import { NOEL } from './noel.ts';
import { ORDERS } from './orders.ts';
import { pack } from './pack.ts';
import { RESOURCES } from './resources.ts';
import { sketched } from './rig.ts';
import { FLOTSAM, SHIPS } from './ships.ts';
import { SOIL } from './soil.ts';
import { TOKENS } from './tokens.ts';
import { CONVOYS, TRADE } from './trade.ts';
import { WILDS } from './wilds.ts';

/**
 * Range tous les modèles dans le fichier que le jeu embarque : `node tools/models/export.ts [--list] [--out fichier]`.
 * `lib/` vient de Petit Peuple (commit 9bfc2e9), sans autre changement que les `.ts` des imports.
 * Chaque modèle y est deux fois : tel quel, puis allégé pour être vu de loin (`nom~`). Les découvertes, les
 * traditions et les signes ne se voient que dans le studio, toujours de près : ils n'y sont qu'une fois.
 */

const parts: Buffer[] = [];
/** `--noel`, `--hire`, `--sea`, `--lamps`, `--giants`, `--legends` et `--dams` ne refont que Noël, les mercenaires, les navires, les lampes, les gardiens, les légendes ou les barrages, dans leur propre fichier. */
const apart = Object.entries({ noel: NOEL, hire: HIRE, sea: FLOTSAM, lamps: LAMPS, giants: RELICS, legends: LEGENDS, dams: SITES }).find(([name]) => process.argv.includes(`--${name}`));
const put = (name: string, m: MeshData): void => {
  parts.push(pack(name, m));
  if (process.argv.includes('--list')) console.log(name.padEnd(24), String(m.idx.length / 3).padStart(6), 'triangles');
};

// Un nom repris plus bas remplace le précédent.
const all = Object.entries(apart ? apart[1] : {
  ...MODELS,
  ...EXTRA,
  ...FOLK,
  ...BRONZE_FOLK,
  ...MEDIEVAL_FOLK,
  ...INDUSTRY_FOLK,
  ...ATOM_FOLK,
  ...STARS_FOLK,
  ...RIDER_FOLK,
  ...RESOURCES,
  ...SOIL,
  ...GOODS,
  ...BUILDINGS,
  ...TRADE,
  ...WILDS,
  ...DWELLINGS,
  ...FOODS,
  ...FOREST,
  ...MARSH,
  ...MOUNTAIN,
  ...VOLCANO,
  ...COAST,
  ...ORDERS,
  ...FAUNA,
  ...GREEN_FLORA,
  ...HIGH_FLORA,
  ...SHORE_FLORA,
  ...EPOCHS,
  ...ARMS,
  ...CRAFTS,
  ...MANUFACTURE,
  ...STORES,
  ...MARKETS,
  ...LORE,
  ...GREEN_WONDERS,
  ...STONE_WONDERS,
  ...SHORE_WONDERS,
  ...FOREST_AGES,
  ...MARSH_AGES,
  ...MOUNTAIN_AGES,
  ...VOLCANO_AGES,
  ...COAST_AGES,
  ...DENS,
  ...ARSENALS,
  ...HERD_TACK,
  ...CRAG_TACK,
  ...SHOTS,
});
for (const [name, make] of all) {
  put(name, make());
  if (!name.startsWith('speck')) put(`${name}~`, sketch(make));
}
const shown = Object.entries(apart ? {} : { ...FIRST_FINDS, ...LAST_FINDS, ...GREEN_FINDS, ...HIGH_FINDS, ...FORGE_WORKS, ...CREEDS, ...TOKENS });
for (const [name, make] of shown) put(name, make());
const rigs = { sea: SHIPS, giants: GIANTS, dams: DAMS }[apart?.[0] ?? ''] ?? (apart ? {} : { ...CONVOYS, ...ENGINES });
for (const [name, make] of Object.entries(rigs)) {
  for (const [piece, mesh] of make().pieces()) put(`${name}/${piece}`, mesh);
  for (const [piece, mesh] of sketched(make).pieces()) put(`${name}~/${piece}`, mesh);
}
const file = Buffer.concat(parts);
const out = process.argv.indexOf('--out');
writeFileSync(out > 0 ? process.argv[out + 1] : new URL(`../../crates/client/${apart?.[0] ?? 'models'}.bin`, import.meta.url), file);
console.log(`${all.length + shown.length} modèles, ${(file.length / 1e6).toFixed(1)} Mo`);
