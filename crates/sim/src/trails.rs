//! Les chemins : personne ne les construit. Ils se creusent là où l'on passe souvent, et l'herbe les reprend ensuite.

use crate::grid::{Grid, HEX};
use crate::math::{hash_int, length};
use crate::roads::Way;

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
/// À côté d'une route, elle regagne tant de fois plus vite : on n'y passe plus. Et jusqu'où, en mailles.
const CALM: u16 = 6;
const VERGE: i32 = 3;
/// Ce que couvre une route, de part et d'autre de son milieu.
const BESIDE: i32 = MESH;
/// Un sentier attire à partir de cet écart.
const PULL: i32 = 60;

#[derive(Clone)]
pub struct Trails {
    pub w: usize,
    pub h: usize,
    pub worn: Vec<u16>,
    /// L'époque de la route qui passe là ; zéro s'il n'y en a pas. Se déduit des routes.
    paved: Vec<u8>,
    /// Ce qui borde une route.
    verge: Vec<bool>,
}

impl Trails {
    pub fn new(grid: &Grid) -> Self {
        let (sx, sz) = grid.span();
        let [w, h] = [sx, sz].map(|s| ((s + 2 * BEFORE) / MESH + 1) as usize);
        Self { w, h, worn: vec![0; w * h], paved: vec![0; w * h], verge: vec![false; w * h] }
    }

    pub(crate) fn index(&self, x: i32, z: i32) -> Option<usize> {
        let (i, j) = ((x + BEFORE).div_euclid(MESH), (z + BEFORE).div_euclid(MESH));
        (i >= 0 && j >= 0 && (i as usize) < self.w && (j as usize) < self.h).then(|| j as usize * self.w + i as usize)
    }

    /// Le milieu de cette maille.
    pub(crate) fn middle(&self, k: usize) -> (i32, i32) {
        let middle = |k: usize| k as i32 * MESH + MESH / 2 - BEFORE;
        (middle(k % self.w), middle(k / self.w))
    }

    /// Les mailles d'un carré autour de ce point.
    pub(crate) fn around(&self, x: i32, z: i32, r: i32) -> impl Iterator<Item = usize> + use<> {
        let span = |c: i32, most: usize| {
            let at = |c: i32| (c + BEFORE).div_euclid(MESH);
            at(c - r).max(0)..(at(c + r) + 1).min(most as i32)
        };
        let (w, across) = (self.w, span(x, self.w));
        span(z, self.h).flat_map(move |j| across.clone().map(move |i| j as usize * w + i as usize))
    }

    /// Les huit voisines, et si l'on y va de biais.
    pub(crate) fn beside(&self, k: usize) -> impl Iterator<Item = (usize, bool)> + use<> {
        let (w, h, i, j) = (self.w as i32, self.h as i32, (k % self.w) as i32, (k / self.w) as i32);
        let all = [(1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, 1), (-1, -1), (1, -1)];
        let inside = all.into_iter().filter(move |(di, dj)| (0..w).contains(&(i + di)) && (0..h).contains(&(j + dj)));
        inside.map(move |(di, dj)| (((j + dj) * w + i + di) as usize, di != 0 && dj != 0))
    }

    /// À quel point le sol est ferme : une route l'est tout à fait.
    pub fn at(&self, x: i32, z: i32) -> i32 {
        self.index(x, z).map_or(0, |i| i32::from(if self.paved[i] > 0 { FULL } else { self.worn[i] }))
    }

    /// L'époque de la route qui passe là.
    pub fn road(&self, x: i32, z: i32) -> Option<u8> {
        self.index(x, z).map(|i| self.paved[i]).filter(|age| *age > 0)
    }

    /// Note où passent les routes.
    pub(crate) fn pave(&mut self, ways: &[Way]) {
        self.paved.fill(0);
        self.verge.fill(false);
        for w in ways {
            for &(x, z) in &w.path {
                for k in self.around(x, z, BESIDE) {
                    let (px, pz) = self.middle(k);
                    if length(px - x, pz - z) < BESIDE {
                        self.paved[k] = self.paved[k].max(w.age);
                    }
                }
                self.around(x, z, VERGE * MESH).for_each(|k| self.verge[k] = true);
            }
        }
    }

    /// Un pas tasse le sol sous les quatre mailles les plus proches, à proportion.
    pub fn tread(&mut self, x: i32, z: i32) {
        let (x, z) = (x - MESH / 2, z - MESH / 2);
        let (fx, fz) = ((x + BEFORE).rem_euclid(MESH), (z + BEFORE).rem_euclid(MESH));
        for (dx, dz, part) in
            [(0, 0, (MESH - fx) * (MESH - fz)), (MESH, 0, fx * (MESH - fz)), (0, MESH, (MESH - fx) * fz), (MESH, MESH, fx * fz)]
        {
            if let Some(i) = self.index(x + dx, z + dz).filter(|i| self.paved[*i] == 0) {
                let add = (TREAD * part + MESH * MESH / 2) / (MESH * MESH);
                self.worn[i] = (self.worn[i] + add as u16).min(FULL);
            }
        }
    }

    /// L'herbe repousse, une partie des mailles à chaque pas de simulation.
    pub fn regrow(&mut self, tick: u32) {
        let all = self.worn.iter_mut().zip(&self.verge);
        for (v, verge) in all.skip(tick as usize % REGROW).step_by(REGROW) {
            *v = v.saturating_sub(if *verge { CALM } else { 1 });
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
