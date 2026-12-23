//! Les couleurs : celles de la petite carte, des joueurs et des époques. Celles du monde sont dans `look`.

use bevy::prelude::*;

pub fn rgb(c: u32) -> Color {
    let [_, r, g, b] = c.to_be_bytes();
    Color::srgb_u8(r, g, b)
}

pub const SAND: u32 = 0xecd49c;
pub const GRASS: u32 = 0x9cb95a;
pub const HILL: u32 = 0x86a350;
pub const FOREST: u32 = 0x4f8f56;
pub const ROCK: u32 = 0xa49c8e;
pub const BERRY: u32 = 0xe23d5b;
pub const ORE: u32 = 0xd8763a;
pub const OIL: u32 = 0x1c1a22;
pub const URANIUM: u32 = 0x9df23c;
pub const CRYSTAL: u32 = 0x6fe3ff;
pub const WATER: u32 = 0x4db4c4;
pub const WATER_DEEP: u32 = 0x2d84ad;

/// Une couleur par joueur, lisible sur l'herbe comme sur le sable.
pub const TEAMS: [u32; 4] = [0xff5a36, 0x2f7dff, 0xffc928, 0xa94dff];

/// L'accent de l'interface change avec l'époque : braise, bronze, pourpre, laiton, néon, plasma.
pub const AGES: [u32; 6] = [0xff7a3d, 0xd79a4a, 0xdc7fb6, 0xe3bd5b, 0x3ee6a0, 0x59c8ff];
