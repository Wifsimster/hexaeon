import { HOMES, raise, type Craft } from '../epochs.ts';
import type { MeshData } from '../lib/engine/mesh.ts';
import { SCHEMES as FORTS, type Scheme } from './arms.ts';
import { TRADES } from './crafts.ts';
import { FACTORIES } from './factory.ts';
import { SCHOOLS } from './lore.ts';
import { SCHEMES as HALLS } from './markets.ts';
import { STOCKED } from './stores.ts';

/** Les douze bâtiments aux époques 2 à 6, tels que la prairie les bâtit, chacun en cinq pièces. */

const seeded = (first: number, all: Record<string, Scheme>): Record<string, Craft> =>
  Object.fromEntries(Object.entries(all).map(([name, plan], k) => [name, { seed: first + k, ...plan }]));

export const PLANS: Record<string, Craft> = {
  ...HOMES,
  ...TRADES,
  ...FACTORIES,
  ...STOCKED,
  ...seeded(3032, FORTS),
  ...seeded(5012, HALLS),
  ...seeded(3312, SCHOOLS),
};

/** Ce qu'un terrain change à un bâtiment. Les pièces dont on ne dit rien restent celles de la prairie. */
export type Change = Partial<Craft> | ((plain: Craft) => Partial<Craft>);

/** `landed('marsh', { 'make:hut@2': { base: stilts } })` donne `make:hut.marsh@2`. */
export const landed = (land: string, changes: Record<string, Change>): Record<string, () => MeshData> =>
  Object.fromEntries(Object.entries(changes).map(([name, change]) => {
    const plain = PLANS[name];
    if (!plain) throw new Error(`${name} : bâtiment inconnu`);
    const [make, age] = name.split('@');
    return [`${make}.${land}@${age}`, raise({ ...plain, ...(typeof change === 'function' ? change(plain) : change) })];
  }));
