import type { MeshData } from '../lib/engine/mesh.ts';
import type { Rig } from '../rig.ts';
import { bronze } from './bronze.ts';
import { atom } from './atom.ts';
import { industry } from './industry.ts';
import { LANDS, site, works, type Dam } from './kit.ts';
import { medieval } from './medieval.ts';
import { stars } from './stars.ts';

/** Une idée par époque, du bronze (2) aux étoiles (6), et les six terrains de chacune. */
const AGES: ReadonlyArray<readonly [age: number, draw: Dam]> = [[2, bronze], [3, medieval], [4, industry], [5, atom], [6, stars]];
const all = AGES.flatMap(([age, draw]) => LANDS.map((land, k) => ({ name: `dam:${land}@${age}`, seed: 9000 + age * 40 + k * 3, land, draw })));

/** Les barrages, qui se démontent : leurs vannes, leurs roues et leur eau bougent à part. Voir `dam.rs`. */
export const DAMS: Record<string, () => Rig> = Object.fromEntries(all.map(({ name, seed, land, draw }) => [name, works(seed, land, draw)]));
/** Leurs chantiers, d'un bloc : le pied, puis presque la crête. */
export const SITES: Record<string, () => MeshData> = Object.fromEntries(all.flatMap(({ name, seed, land, draw }) => ([1, 2] as const).map((step) => [`site${step}:${name}`, site(seed, land, draw, step)])));
