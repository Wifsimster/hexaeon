import type { MeshData } from '../lib/engine/mesh.ts';
import { BATTLE } from './battle.ts';
import { HUNT } from './hunt.ts';
import { STATUE } from './statue.ts';
import { TRAIL } from './trail.ts';

/** Les légendes : leurs parures aux six époques, leurs armes, et ce dont on fait leurs statues. */
export const LEGENDS: Record<string, () => MeshData> = { ...BATTLE, ...HUNT, ...TRAIL, ...STATUE };
