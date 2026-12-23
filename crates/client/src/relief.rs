//! Le relief : la simulation ne connaît que des hexagones à quatre niveaux ; ici ils deviennent une côte qui serpente,
//! des plages, des collines et des montagnes. Le milieu de chaque case garde toujours la nature que la règle lui donne.

use std::collections::HashMap;
use std::sync::Arc;

use bevy::prelude::*;
use sim::GameMap;
use sim::grid::HEX;
use sim::terrain::{MOUNTAIN, Water};

/// Points de mesure par rayon d'hexagone.
const FINE: f32 = 5.0;
/// La mer modelée autour de l'île.
const MARGIN: f32 = 12.0;
/// La mer est à zéro.
const LEVELS: [f32; 5] = [0.0, 0.0, 0.26, 1.15, 2.1];

/// De la simulation à l'écran : un rayon d'hexagone vaut 1, et le milieu de l'île est à l'origine.
pub fn place(map: &GameMap, x: i32, z: i32) -> Vec2 {
    let (w, h) = map.terrain.grid.span();
    vec2((x - w / 2) as f32, (z - h / 2) as f32) / HEX as f32
}

pub fn unplace(map: &GameMap, at: Vec2) -> (i32, i32) {
    let (w, h) = map.terrain.grid.span();
    ((at.x * HEX as f32) as i32 + w / 2, (at.y * HEX as f32) as i32 + h / 2)
}

/// Un nombre entre 0 et 1, toujours le même pour la même graine.
pub fn dice(seed: u32) -> f32 {
    let mut h = seed.wrapping_mul(0x9e37_79b1);
    h = (h ^ (h >> 15)).wrapping_mul(0x85eb_ca6b);
    h = (h ^ (h >> 13)).wrapping_mul(0xc2b2_ae35);
    ((h ^ (h >> 16)) >> 8) as f32 / 16_777_216.0
}

pub fn smooth(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Un bruit doux, de 0 à 1.
pub fn value(p: Vec2, seed: u32) -> f32 {
    let i = p.floor();
    let f = p - i;
    let f = f * f * (3.0 - 2.0 * f);
    let at = |dx: i32, dy: i32| {
        let (x, y) = ((i.x as i32 + dx) as u32, (i.y as i32 + dy) as u32);
        dice(x.wrapping_mul(7919) ^ y.wrapping_mul(104_729) ^ seed.wrapping_mul(0x51ab_3d17))
    };
    at(0, 0).lerp(at(1, 0), f.x).lerp(at(0, 1).lerp(at(1, 1), f.x), f.y)
}

/// La largeur du talus autour d'un replat, et la marge que l'on laisse aux voisins.
const BANK: f32 = 1.3;
const SPARE: f32 = 0.4;
/// Les replats sont rangés par carrés de ce côté.
const DRAWER: f32 = 8.0;

/// Ce que l'on taille dans la pente pour bâtir.
pub struct Pad {
    at: Vec2,
    radius: f32,
    y: f32,
    /// Les bâtiments déjà là : leur sol à eux ne bouge pas.
    spared: Vec<(Vec2, f32)>,
}

impl Pad {
    /// Jusqu'où il déforme le sol.
    pub fn touches(&self, area: Rect) -> bool {
        self.at.distance(self.at.clamp(area.min, area.max)) < self.radius + BANK
    }

    /// Sa part dans la hauteur du sol : tout sous le bâtiment, plus rien au bout du talus.
    fn grip(&self, p: Vec2) -> f32 {
        let own = 1.0 - smooth(self.radius, self.radius + BANK, self.at.distance(p));
        self.spared.iter().fold(own, |grip, (at, r)| grip * smooth(*r, r + SPARE, at.distance(p)))
    }
}

#[derive(Clone)]
pub struct Relief {
    /// Demi-côté du carré mesuré, et nombre de points par côté.
    pub half: f32,
    pub n: usize,
    /// Distance à la côte (négative en mer), part de sable, hauteur, part de forêt.
    pub shape: Arc<Vec<[f32; 4]>>,
    /// Route, terre battue, montagne, gué.
    pub ways: Arc<Vec<[f32; 4]>>,
    /// Tous les replats, dans l'ordre où ils ont été taillés, puis les mêmes rangés par endroits.
    pads: Vec<Arc<Pad>>,
    drawers: HashMap<IVec2, Vec<Arc<Pad>>>,
}

/// Le carré de la distance de chaque point au plus proche point de l'autre sorte (Felzenszwalb et Huttenlocher).
fn distances(inside: impl Fn(usize) -> bool, n: usize) -> Vec<f32> {
    let mut f: Vec<f32> = (0..n * n).map(|k| if inside(k) { 1e8 } else { 0.0 }).collect();
    let (mut line, mut v, mut z) = (vec![0.0_f32; n], vec![0_usize; n], vec![0.0_f32; n + 1]);
    let mut pass = |from: usize, step: usize| {
        for q in 0..n {
            line[q] = f[from + q * step];
        }
        let mut k = 0;
        (v[0], z[0], z[1]) = (0, f32::NEG_INFINITY, f32::INFINITY);
        for q in 1..n {
            let s = loop {
                let p = v[k];
                let s = (line[q] + (q * q) as f32 - (line[p] + (p * p) as f32)) / (2 * (q - p)) as f32;
                if s > z[k] || k == 0 {
                    break s;
                }
                k -= 1;
            };
            k += 1;
            (v[k], z[k], z[k + 1]) = (q, s, f32::INFINITY);
        }
        k = 0;
        for q in 0..n {
            while z[k + 1] < q as f32 {
                k += 1;
            }
            f[from + q * step] = (q as f32 - v[k] as f32).powi(2) + line[v[k]];
        }
    };
    for x in 0..n {
        pass(x, n);
    }
    for y in 0..n {
        pass(y * n, 1);
    }
    f
}

fn blur(f: &mut [f32], n: usize, rounds: usize) {
    let mut row = vec![0.0; n];
    let mut pass = |from: usize, step: usize| {
        for q in 0..n {
            row[q] = f[from + q * step];
        }
        for q in 0..n {
            f[from + q * step] = (row[q.saturating_sub(1)] + row[q] * 2.0 + row[(q + 1).min(n - 1)]) / 4.0;
        }
    };
    for _ in 0..rounds {
        for k in 0..n {
            pass(k * n, 1);
        }
        for k in 0..n {
            pass(k, n);
        }
    }
}

impl Relief {
    pub fn new(map: &GameMap) -> Self {
        let t = &map.terrain;
        let (w, h) = t.grid.span();
        let half = w.max(h) as f32 / HEX as f32 / 2.0 + MARGIN;
        let n = (half * 2.0 * FINE).ceil() as usize;
        let half = n as f32 / FINE / 2.0;
        let spot = |i: usize| {
            let (x, z) = t.grid.center(i);
            place(map, x, z)
        };
        let spots: Vec<Vec2> = (0..t.grid.len()).map(spot).collect();
        let rings: Vec<Vec<usize>> = (0..t.grid.len()).map(|i| t.grid.within(i, 2)).collect();
        let homes: Vec<Vec2> = map.starts.iter().map(|&s| spots[s]).collect();
        let at = |k: usize| vec2((k % n) as f32 + 0.5, (k / n) as f32 + 0.5) / FINE - half;
        let mut dry = vec![0.0_f32; n * n];
        let mut mix = vec![[0.0_f32; 5]; n * n];
        for k in 0..n * n {
            let p = at(k);
            // Les bords ondulent : rien ne laisse deviner un hexagone.
            let bend =
                vec2(value(p * 0.62, 11), value(p * 0.62, 12)) - 0.5 + (vec2(value(p * 1.7, 13), value(p * 1.7, 14)) - 0.5) * 0.4;
            let q = p + bend * 1.5;
            let (x, z) = unplace(map, q);
            let Some(own) = t.grid.cell_at(x, z) else { continue };
            let (mut all, mut land) = (0.0, 0.0);
            // Verdure, forêt, hauteur, montagne, gué.
            let mut sum = [0.0_f32; 5];
            for &j in &rings[own] {
                let g = (-spots[j].distance_squared(q) / 2.3).exp();
                all += g;
                if !matches!(t.water[j], Water::Land | Water::Ford) {
                    continue;
                }
                land += g;
                let level = t.level[j];
                sum[0] += if level >= 2 { g } else { 0.0 };
                sum[1] += if t.forest[j] { g } else { 0.0 };
                sum[2] +=
                    g * (LEVELS[usize::from(level.min(MOUNTAIN))] + if level == MOUNTAIN { dice(j as u32) * 1.7 } else { 0.0 });
                sum[3] += if level == MOUNTAIN { g } else { 0.0 };
                sum[4] += if t.water[j] == Water::Ford { g } else { 0.0 };
            }
            let (x, z) = unplace(map, p);
            if let Some(own) = t.grid.cell_at(x, z) {
                let near = (-spots[own].distance_squared(p) / 0.22).exp();
                let sure = if matches!(t.water[own], Water::Land | Water::Ford) { 0.85 } else { 0.12 };
                dry[k] = (land / all).lerp(sure, near);
            }
            // La hauteur se partage entre les terres seulement : une rive ne s'affaisse pas à cause de l'eau voisine.
            mix[k] = [sum[0] / all, sum[1] / all, sum[2] / land.max(0.001), sum[3] / all, sum[4] / all];
        }
        let inland = distances(|k| dry[k] > 0.46, n);
        let offshore = distances(|k| dry[k] <= 0.46, n);
        let mut shore: Vec<f32> = inland.iter().zip(&offshore).map(|(a, b)| (a.sqrt() - b.sqrt()) / FINE).collect();
        blur(&mut shore, n, 4);
        // Les niveaux aussi se fondent l'un dans l'autre, sans marches ni angles.
        let mut shape = vec![[0.0; 4]; n * n];
        let mut ways = vec![[0.0; 4]; n * n];
        for k in 0..n * n {
            let (p, s, [green, wood, level, peak, ford]) = (at(k), shore[k], mix[k]);
            let sandy = if s < 0.0 { 1.0 } else { 1.0 - smooth(0.3, 0.62, green) };
            let y = if s < 0.0 {
                -1.7 * (1.0 - (s * 0.42).exp())
            } else {
                let calm = homes.iter().map(|h| smooth(3.0, 8.0, h.distance(p))).fold(1.0, f32::min);
                let hills = (value(p / 8.0, 21) - 0.4) * 0.5 + (value(p / 3.4, 22) - 0.5) * 0.12;
                let rough = (value(p * 1.15, 23) - 0.45) * 1.1 + (value(p * 2.6, 24) - 0.5) * 0.45;
                0.34 * (smooth(-0.35, 2.0, s) - smooth(-0.35, 2.0, 0.0))
                    + s.min(3.0) * 0.02
                    + (1.0 - sandy) * 0.14 * smooth(0.0, 0.5, s)
                    + level * smooth(0.0, 1.1, s)
                    + hills * (0.2 + 0.8 * calm) * smooth(0.8, 4.0, s) * (1.0 - peak)
                    + rough * smooth(0.45, 0.95, peak)
            };
            shape[k] = [s, sandy, y, (wood * 1.15).min(1.0)];
            let worn = homes.iter().map(|h| 1.0 - smooth(0.6, 2.9, h.distance(p))).fold(0.0, f32::max);
            ways[k] = [0.0, worn, smooth(0.35, 0.7, peak), ford];
        }
        Self { half, n, shape: Arc::new(shape), ways: Arc::new(ways), pads: Vec::new(), drawers: HashMap::new() }
    }

    /// Le même sol, avant que l'on y bâtisse.
    pub fn bare(&self) -> Self {
        Self { pads: Vec::new(), drawers: HashMap::new(), ..self.clone() }
    }

    /// Aplanit le sol à cet endroit, à la hauteur de son milieu.
    pub fn level(&mut self, at: Vec2, radius: f32, neighbors: impl Iterator<Item = (Vec2, f32)>) {
        let spared = neighbors.filter(|(p, r)| p.distance(at) < radius + BANK + r + SPARE).collect();
        let pad = Arc::new(Pad { at, radius, y: self.height(at), spared });
        let (lo, hi) = [-1.0, 1.0].map(|s| ((at + s * (radius + BANK)) / DRAWER).floor().as_ivec2()).into();
        for c in (lo.y..=hi.y).flat_map(|j| (lo.x..=hi.x).map(move |i| IVec2::new(i, j))) {
            self.drawers.entry(c).or_default().push(pad.clone());
        }
        self.pads.push(pad);
    }

    /// Les replats taillés depuis cet état du même sol. Rien si ce n'est pas le même, ou s'il a été remis à nu.
    pub fn since(&self, old: &Self) -> Option<&[Arc<Pad>]> {
        self.pads.get(old.pads.len()..).filter(|_| Arc::ptr_eq(&self.shape, &old.shape))
    }

    fn read(&self, p: Vec2, layer: usize) -> f32 {
        let q = ((p + self.half) * FINE - 0.5).clamp(Vec2::ZERO, Vec2::splat(self.n as f32 - 1.001));
        let (i, f) = (q.as_uvec2(), q.fract());
        let at = |a: u32, b: u32| self.shape[(i.y + b) as usize * self.n + (i.x + a) as usize][layer];
        at(0, 0).lerp(at(1, 0), f.x).lerp(at(0, 1).lerp(at(1, 1), f.x), f.y)
    }

    pub fn coast(&self, p: Vec2) -> f32 {
        self.read(p, 0)
    }
    pub fn sandy(&self, p: Vec2) -> f32 {
        self.read(p, 1)
    }
    pub fn wood(&self, p: Vec2) -> f32 {
        self.read(p, 3)
    }
    /// La hauteur du sol, sous l'eau comprise.
    pub fn height(&self, p: Vec2) -> f32 {
        let wild = self.read(p, 2);
        let Some(pads) = self.drawers.get(&(p / DRAWER).floor().as_ivec2()) else { return wild };
        // La mer reste où elle est.
        let shore = smooth(0.0, 0.35, self.coast(p));
        pads.iter().fold(wild, |y, pad| y.lerp(pad.y, pad.grip(p) * shore))
    }
    pub fn way(&self, p: Vec2) -> [f32; 4] {
        let q = ((p + self.half) * FINE).clamp(Vec2::ZERO, Vec2::splat(self.n as f32 - 1.0)).as_uvec2();
        self.ways[q.y as usize * self.n + q.x as usize]
    }

    pub fn normal(&self, p: Vec2) -> Vec3 {
        let e = 0.16;
        let slope = |d: Vec2| self.height(p - d) - self.height(p + d);
        vec3(slope(vec2(e, 0.0)), 2.0 * e, slope(vec2(0.0, e))).normalize()
    }

    /// Là où l'on marche : jamais sous l'eau.
    pub fn floor(&self, p: Vec2) -> f32 {
        self.height(p).max(0.0)
    }

    /// Là où ce rayon touche le sol ou la mer.
    pub fn hit(&self, ray: Ray3d) -> Option<Vec2> {
        let (from, way) = (ray.origin, *ray.direction);
        if way.y >= -0.01 {
            return None;
        }
        let at = |d: f32| from + way * d;
        // Rien ne dépasse six rayons d'hexagone.
        let mut d = ((6.0 - from.y) / way.y).max(0.0);
        let end = -from.y / way.y;
        while d < end {
            let p = at(d);
            if p.y <= self.floor(p.xz()) {
                let (mut lo, mut hi) = (d - 0.15, d);
                for _ in 0..8 {
                    let mid = (lo + hi) / 2.0;
                    let p = at(mid);
                    if p.y <= self.floor(p.xz()) { hi = mid } else { lo = mid }
                }
                return Some(at(hi).xz());
            }
            d += 0.15;
        }
        Some(at(end).xz())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sim::{MapSize, Rules, Setup};

    #[test]
    fn a_building_stands_on_flat_ground_and_leaves_its_neighbors_alone() {
        let map = GameMap::generate(&Setup { size: MapSize::Small, seed: "BOUCLE".into(), players: 2, rules: Rules::default() });
        let wild = Relief::new(&map);
        // Une vraie pente, loin de la mer.
        let spots = (-30..30).flat_map(|j| (-30..30).map(move |i| vec2(i as f32, j as f32)));
        let slope = |p: &Vec2| if wild.coast(*p) > 3.0 && wild.height(*p) < 1.2 { 1.0 - wild.normal(*p).y } else { 0.0 };
        let at = spots.max_by(|a, b| slope(a).total_cmp(&slope(b))).unwrap();
        let around = |p: Vec2, r: f32| (0..24).map(move |k| p + Vec2::from_angle(k as f32 * 0.262) * r);
        let gap = |relief: &Relief, p: Vec2, r: f32| {
            around(p, r).map(|q| (relief.height(q) - relief.height(p)).abs()).fold(0.0, f32::max)
        };
        assert!(gap(&wild, at, 1.0) > 0.2);
        let mut one = wild.clone();
        one.level(at, 1.0, std::iter::empty());
        assert!(gap(&one, at, 1.0) < 1e-3 && one.height(at) == wild.height(at));
        assert!(around(at, 2.35).all(|q| one.height(q) == wild.height(q)));
        // Le suivant s'installe juste à côté.
        let next = at + vec2(1.1 + 1.0 + 0.55, 0.0);
        let mut two = one.clone();
        two.level(next, 1.1, [(at, 1.0)].into_iter());
        assert!(gap(&two, at, 1.0) < 1e-3 && gap(&two, next, 1.1) < 1e-3);
        assert_eq!(two.since(&one).map(<[_]>::len), Some(1));
        assert!(wild.since(&two).is_none() && two.bare().height(next) == wild.height(next));
    }

    #[test]
    fn nobody_ever_walks_on_water() {
        for size in [MapSize::Small, MapSize::Medium] {
            let map = GameMap::generate(&Setup { size, seed: "HEXAEO".into(), players: 2, rules: Rules::default() });
            let relief = Relief::new(&map);
            for i in 0..map.terrain.grid.len() {
                let (x, z) = map.terrain.grid.center(i);
                let p = place(&map, x, z);
                let dry = matches!(map.terrain.water[i], Water::Land | Water::Ford);
                assert_eq!(relief.coast(p) > 0.0, dry, "case {i}, {:?}", map.terrain.water[i]);
                assert!(relief.height(p).is_finite());
            }
        }
    }
}
