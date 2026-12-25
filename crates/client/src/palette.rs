//! Les couleurs : celles de la petite carte, des joueurs et des époques. Celles du monde sont dans `look`.

use std::ops::Index;
use std::sync::atomic::{AtomicBool, Ordering};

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

/// Ce qui n'est à personne : la bannière d'un comptoir, un mercenaire que l'on n'a pas payé.
pub const CREAM: u32 = 0xf4e8cc;

/// Une couleur par joueur, lisible sur l'herbe comme sur le sable.
const USUAL: [u32; 4] = [0xff5a36, 0x2f7dff, 0xffc928, 0xa94dff];
/// Les mêmes places, pour qui confond les teintes : elles diffèrent aussi par leur clarté.
const SAFE: [u32; 4] = [0xe0570a, 0x1c3f9e, 0xffe04a, 0x74c8ff];
static SAFER: AtomicBool = AtomicBool::new(false);

/// `TEAMS[k]` : la couleur du joueur `k`, selon le réglage. Au-delà, c'est celle de personne.
pub struct Teams;
pub static TEAMS: Teams = Teams;

impl Teams {
    pub const fn len(&self) -> usize {
        USUAL.len()
    }

    /// Prend l'autre jeu de couleurs. Rend l'ancien et le nouveau quand il a changé.
    pub fn suit(&self, safe: bool) -> Option<[[u32; 4]; 2]> {
        let was = SAFER.swap(safe, Ordering::Relaxed);
        (was != safe).then_some(if safe { [USUAL, SAFE] } else { [SAFE, USUAL] })
    }
}

impl Index<usize> for Teams {
    type Output = u32;
    fn index(&self, k: usize) -> &u32 {
        if SAFER.load(Ordering::Relaxed) { &SAFE } else { &USUAL }.get(k).unwrap_or(&CREAM)
    }
}

/// L'accent de l'interface change avec l'époque : braise, bronze, pourpre, laiton, néon, plasma.
pub const AGES: [u32; 6] = [0xff7a3d, 0xd79a4a, 0xdc7fb6, 0xe3bd5b, 0x3ee6a0, 0x59c8ff];

#[cfg(test)]
mod tests {
    use super::*;

    /// Comment on voit une couleur sans les cônes rouges, verts ou bleus (Machado, Oliveira et Fernandes, 2009).
    const BLIND: [[[f32; 3]; 3]; 3] = [
        [[0.152, 1.053, -0.205], [0.115, 0.786, 0.099], [-0.004, -0.048, 1.052]],
        [[0.367, 0.861, -0.228], [0.280, 0.673, 0.047], [-0.012, 0.043, 0.969]],
        [[1.256, -0.077, -0.179], [-0.078, 0.931, 0.148], [0.005, 0.691, 0.304]],
    ];

    fn seen(c: u32, eye: Option<usize>) -> Vec3 {
        let c = LinearRgba::from(rgb(c)).to_vec3();
        let c = eye.map_or(c, |k| Vec3::from(BLIND[k].map(|row| Vec3::from(row).dot(c).clamp(0.0, 1.0))));
        let lab = Laba::from(LinearRgba::rgb(c.x, c.y, c.z));
        vec3(lab.lightness, lab.a, lab.b) * 100.0
    }

    /// L'écart entre les deux couleurs les plus proches, pour cet œil.
    fn apart(all: &[u32], eye: Option<usize>) -> f32 {
        let pairs = (0..all.len()).flat_map(|a| (0..a).map(move |b| (a, b)));
        pairs.map(|(a, b)| seen(all[a], eye).distance(seen(all[b], eye))).fold(f32::MAX, f32::min)
    }

    #[test]
    fn everyone_tells_the_players_apart() {
        for eye in [None, Some(0), Some(1), Some(2)] {
            let (usual, safe) = (apart(&USUAL, eye), apart(&SAFE, eye));
            println!("{eye:?} : {usual:.0} puis {safe:.0}");
            assert!(safe > 32.0, "{eye:?} : {safe}");
        }
    }
}
