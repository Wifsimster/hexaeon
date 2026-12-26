import type { MeshData } from '../lib/engine/mesh.ts';
import type { Rig } from '../rig.ts';
import { hermit } from './coast.ts';
import { stag } from './forest.ts';
import { turtle } from './marsh.ts';
import { bison } from './meadow.ts';
import { bear } from './mountain.ts';
import { NESTS } from './nest.ts';
import { SCARS } from './scars.ts';
import { salamander } from './volcano.ts';

/** Les six gardiens et leurs nids, en pièces : `giant-marsh`, `nest-marsh`. Ce qu'ils laissent au sol est d'un bloc. */
const BODIES = { meadow: bison, forest: stag, marsh: turtle, mountain: bear, volcano: salamander, coast: hermit };
export const GIANTS: Record<string, () => Rig> = Object.fromEntries(
  Object.entries(BODIES).flatMap(([land, make]) => [[`giant-${land}`, make], [`nest-${land}`, NESTS[land]]]),
);
export const RELICS: Record<string, () => MeshData> = SCARS;
