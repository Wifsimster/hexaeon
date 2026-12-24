import { BIG } from './fauna/big.ts';
import { type Pieces } from './fauna/craft.ts';
import { SMALL } from './fauna/small.ts';

/** Toutes les bêtes, en pièces : voir `fauna/craft.ts`. */
export const FAUNA: Pieces = { ...BIG, ...SMALL };
