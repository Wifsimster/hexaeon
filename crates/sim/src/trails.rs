//! Les chemins : personne ne les construit. Ils se creusent là où l'on passe souvent, et l'herbe les reprend ensuite.

use crate::grid::{Grid, HEX};
use crate::math::hash_int;

/// Le côté d'une maille de sol.
pub const MESH: i32 = HEX / 2;
/// La mesure commence un peu avant la première case.
pub const BEFORE: i32 = HEX;
/// Un sentier bien tassé. Une soixantaine de passages y suffisent.
pub const FULL: u16 = 1200;
/// Ce que laisse un pas de simulation.
const TREAD: i32 = 5;
/// L'herbe regagne un point par maille en autant de pas de simulation.
const REGROW: usize = 20;
/// Un sentier attire à partir de cet écart.
const PULL: i32 = 60;

#[derive(Clone)]
pub struct Trails {
    pub w: usize,
    pub h: usize,
    pub worn: Vec<u16>,
}

impl Trails {
    pub fn new(grid: &Grid) -> Self {
        let (sx, sz) = grid.span();
        let [w, h] = [sx, sz].map(|s| ((s + 2 * BEFORE) / MESH + 1) as usize);
        Self { w, h, worn: vec![0; w * h] }
    }

    fn index(&self, x: i32, z: i32) -> Option<usize> {
        let (i, j) = ((x + BEFORE).div_euclid(MESH), (z + BEFORE).div_euclid(MESH));
        (i >= 0 && j >= 0 && (i as usize) < self.w && (j as usize) < self.h).then(|| j as usize * self.w + i as usize)
    }

    pub fn at(&self, x: i32, z: i32) -> i32 {
        self.index(x, z).map_or(0, |i| i32::from(self.worn[i]))
    }

    /// Un pas tasse le sol sous les quatre mailles les plus proches, à proportion.
    pub fn tread(&mut self, x: i32, z: i32) {
        let (x, z) = (x - MESH / 2, z - MESH / 2);
        let (fx, fz) = ((x + BEFORE).rem_euclid(MESH), (z + BEFORE).rem_euclid(MESH));
        for (dx, dz, part) in
            [(0, 0, (MESH - fx) * (MESH - fz)), (MESH, 0, fx * (MESH - fz)), (0, MESH, (MESH - fx) * fz), (MESH, MESH, fx * fz)]
        {
            if let Some(i) = self.index(x + dx, z + dz) {
                let add = (TREAD * part + MESH * MESH / 2) / (MESH * MESH);
                self.worn[i] = (self.worn[i] + add as u16).min(FULL);
            }
        }
    }

    /// L'herbe repousse, une partie des mailles à chaque pas de simulation.
    pub fn regrow(&mut self, tick: u32) {
        for v in self.worn.iter_mut().skip(tick as usize % REGROW).step_by(REGROW) {
            *v = v.saturating_sub(1);
        }
    }

    /// De quel côté le sol est-il plus battu, un peu plus loin ? On y marche sans y penser : c'est ainsi que les pas
    /// des uns et des autres finissent par ne faire qu'un chemin. Rend le pas `(dx, dz)` infléchi.
    pub fn lean(&self, x: i32, z: i32, (dx, dz): (i32, i32), step: i32) -> (i32, i32) {
        if step == 0 {
            return (dx, dz);
        }
        // Devant, à une maille et demie, et d'une maille sur chaque côté.
        let (ax, az) = (dx * MESH * 3 / 2 / step, dz * MESH * 3 / 2 / step);
        let (sx, sz) = (-dz * MESH / step, dx * MESH / step);
        let [left, middle, right] = [-1, 0, 1].map(|s| self.at(x + ax + sx * s, z + az + sz * s));
        let side = if left.max(right) < middle + PULL {
            return (dx, dz);
        } else if left > right {
            -1
        } else {
            1
        };
        (dx - dz * side / 3, dz + dx * side / 3)
    }

    pub fn hash(&self, h: u32) -> u32 {
        self.worn.chunks(2).fold(h, |h, v| hash_int(h, v.iter().fold(0, |all, w| all << 16 | i32::from(*w))))
    }
}
