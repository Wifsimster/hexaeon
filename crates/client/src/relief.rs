//! Le relief : la simulation ne connaît que des hexagones à quatre niveaux ; ici ils deviennent une côte qui serpente,
//! des plages, des collines et des montagnes. Le milieu de chaque case garde toujours la nature que la règle lui donne.

use std::collections::HashMap;
use std::sync::Arc;

use bevy::prelude::*;
use sim::grid::HEX;
use sim::terrain::{Biome, Deposit, MOUNTAIN, Water};
use sim::{GameMap, Temper};

use crate::course::{Stream, Streams};
use crate::dam::Deck;

/// Points de mesure par rayon d'hexagone.
pub const FINE: f32 = 5.0;
/// La mer modelée autour de l'île.
const MARGIN: f32 = 12.0;
/// La mer est à zéro.
const LEVELS: [f32; 5] = [0.0, 0.0, 0.26, 1.15, 2.1];
/// Un volcan : la taille de sa couronne de roches, le pied de cette couronne, la hauteur où elle se pose, et la
/// profondeur du lac de feu.
pub const CROWN: f32 = 1.5;
const LIP: f32 = 1.34 * CROWN;
const SUMMIT: f32 = 5.6;
const DEEP: f32 = 0.5;
/// Ses pentes meurent à cette distance de son milieu.
pub const FOOT: f32 = 6.4;
/// Le point le plus haut de l'île, roches comprises.
const CEILING: f32 = 7.5;
/// Là où il y a des marées, la mer haute vient jusque-là. Ce qu'elle couvre reste bien en dessous, le reste au-dessus.
pub const HIGH: f32 = 0.34;
const SUNK: f32 = HIGH - 0.16;
const DRY: f32 = HIGH + 0.12;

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

/// Une graine propre à cet endroit, assez petite pour que l'on y ajoute sans déborder.
pub fn seed_at(p: Vec2) -> u32 {
    let (x, y) = ((p.x * 64.0) as i32 as u32, (p.y * 64.0) as i32 as u32);
    (dice(x.wrapping_mul(7919) ^ y.wrapping_mul(104_729)) * 1e6) as u32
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

/// Cet endroit, à peine déplacé : les bords de ce que l'on y dessine ondulent, rien ne laisse deviner un hexagone.
pub fn warped(p: Vec2) -> Vec2 {
    let bend = vec2(value(p * 0.62, 11), value(p * 0.62, 12)) - 0.5 + (vec2(value(p * 1.7, 13), value(p * 1.7, 14)) - 0.5) * 0.4;
    p + bend * 1.5
}

/// Le fond de l'eau, à cette distance négative de la rive.
pub fn bottom(s: f32) -> f32 {
    -1.7 * (1.0 - (s * 0.42).exp())
}

/// Un écart doux, de -0,5 à 0,5 dans chaque sens, pour plier une frontière.
fn sway(p: Vec2, seed: u32) -> Vec2 {
    vec2(value(p, seed), value(p, seed + 1)) - 0.5
}

/// Le cône d'un volcan à cette distance de son milieu : sa hauteur, et combien une crête affleure entre deux ravines.
fn cone(from: Vec2, seed: u32) -> (f32, f32) {
    let r = from.length();
    let way = from.normalize_or(Vec2::Y);
    // Les ravines descendent en serpentant un peu, et le pied n'est pas rond.
    let turn = Vec2::from_angle((value(from * 0.7, seed) - 0.5) * 0.5).rotate(way);
    let ridge = value(turn * 3.1 + 40.0, seed + 1);
    let far = r * (1.0 + (value(way * 1.2 + 9.0, seed + 2) - 0.5) * 0.34 * smooth(LIP, 4.0, r));
    let slope = 0.95 + (SUMMIT - 0.95) * (-(far - LIP).max(0.0) / 1.75).exp();
    let gully = (ridge - 0.5) * 0.85 * smooth(LIP, 3.2, r) * (1.0 - smooth(4.6, FOOT, r));
    let bowl = (DEEP + 0.7) * (1.0 - smooth(0.83 * CROWN, 1.27 * CROWN, r));
    (slope + gully - bowl, smooth(0.5, 0.72, ridge) * smooth(LIP - 0.3, 2.6, r) * (1.0 - smooth(4.0, 5.6, r)))
}

/// De combien, au plus, la frontière dessinée entre deux régions s'écarte de la vraie.
const STRAY: f32 = 0.45;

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
    /// La même, avant que l'on y retienne une rivière, et les rivières que l'on retient.
    native: Arc<Vec<[f32; 4]>>,
    pub streams: Option<Arc<Streams>>,
    /// Bord de mer (sous l'eau : la part de mer, contre celle des rivières), terre battue, montagne, gué.
    pub ways: Arc<Vec<[f32; 4]>>,
    /// La part de chaque région : marais, cendre, roche, sous-bois ; ce qui reste est un pré. Au-delà de 1, la cendre est
    /// brûlante : on approche de la lave.
    pub soil: Arc<Vec<[f32; 4]>>,
    /// Le lac de lave de chaque volcan.
    pub fires: Vec<Vec3>,
    /// Tous les replats, dans l'ordre où ils ont été taillés, puis les mêmes rangés par endroits.
    pads: Vec<Arc<Pad>>,
    /// Les barrages, où l'on marche au-dessus de l'eau.
    pub decks: Vec<Deck>,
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

/// La distance à la rive, d'après la part de terre de chaque point.
pub fn banks(dry: &[f32], n: usize) -> Vec<f32> {
    let inland = distances(|k| dry[k] > 0.46, n);
    let offshore = distances(|k| dry[k] <= 0.46, n);
    let mut shore: Vec<f32> = inland.iter().zip(&offshore).map(|(a, b)| (a.sqrt() - b.sqrt()) / FINE).collect();
    blur(&mut shore, n, 4);
    shore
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
        let mut mix = vec![[0.0, 0.0, 0.0, 0.0, 0.0, 1.0_f32]; n * n];
        let craters: Vec<Vec2> = t.craters.iter().map(|&c| spots[c]).collect();
        let mut strand = vec![[0.0_f32; 2]; n * n];
        let tides = map.temper == Temper::Tides;
        for k in 0..n * n {
            let p = at(k);
            let q = warped(p);
            let (x, z) = unplace(map, q);
            let Some(own) = t.grid.cell_at(x, z) else { continue };
            let (mut all, mut land, mut sea) = (0.0, 0.0, 0.0);
            // Verdure, forêt, hauteur, montagne, gué.
            let mut sum = [0.0_f32; 5];
            for &j in &rings[own] {
                let g = (-spots[j].distance_squared(q) / 2.3).exp();
                all += g;
                sea += if t.water[j] == Water::Ocean { g } else { 0.0 };
                // Une mare n'a pas de plage.
                sum[0] += if t.water[j] == Water::River && t.biome[j] == Biome::Marsh { g } else { 0.0 };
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
                strand[k][usize::from(!t.low[j])] += if tides { g } else { 0.0 };
            }
            let shore = strand[k][0] + strand[k][1];
            strand[k] = strand[k].map(|g| g / shore.max(0.001));
            let (x, z) = unplace(map, p);
            if let Some(own) = t.grid.cell_at(x, z) {
                let near = (-spots[own].distance_squared(p) / 0.22).exp();
                let sure = if matches!(t.water[own], Water::Land | Water::Ford) { 0.85 } else { 0.12 };
                dry[k] = (land / all).lerp(sure, near);
                // De même pour ce que la mer couvre : la règle l'emporte au milieu de chaque case.
                if sure > 0.5 && tides {
                    let near = (-spots[own].distance_squared(p) / 0.35).exp();
                    let own = if t.low[own] { [1.0, 0.0] } else { [0.0, 1.0] };
                    strand[k] = [0, 1].map(|n| strand[k][n].lerp(own[n], near));
                }
            }
            // La hauteur se partage entre les terres seulement : une rive ne s'affaisse pas à cause de l'eau voisine.
            let salt = sea / (all - land).max(0.001);
            mix[k] = [sum[0] / all, sum[1] / all, sum[2] / land.max(0.001), sum[3] / all, sum[4] / all, salt];
        }
        let shore = banks(&dry, n);
        // Les niveaux aussi se fondent l'un dans l'autre, sans marches ni angles.
        let mut shape = vec![[0.0; 4]; n * n];
        let mut ways = vec![[0.0; 4]; n * n];
        let mut soil = vec![[0.0; 4]; n * n];
        let peat: Vec<Vec2> = (0..t.grid.len()).filter(|&i| t.deposit[i] == Deposit::Peat).map(|i| spots[i]).collect();
        // Bord de mer, puis les régions dans l'ordre de `soil`. La frontière ondule de moins d'une demi-case, et pas du tout
        // au milieu des cases : un bâtiment a l'air chez lui là où on le pose.
        let land = |p: Vec2| {
            let (x, z) = unplace(map, p);
            let Some(own) = t.grid.cell_at(x, z) else { return [0.0; 6] };
            let stray = sway(p * 0.4, 41) * 0.8 + sway(p * 1.05, 43) * 0.8 + sway(p * 2.3, 45) * 0.5;
            let q = p + stray.clamp_length_max(STRAY) * smooth(0.1, 0.8, spots[own].distance(p));
            let (x, z) = unplace(map, q);
            let (mut all, mut kinds) = (0.001, [0.0_f32; 6]);
            for j in t.grid.cell_at(x, z).into_iter().flat_map(|own| t.grid.near(own).chain([own])) {
                if t.water[j] == Water::Ocean {
                    continue;
                }
                let g = (-spots[j].distance_squared(q) / 1.15).exp();
                all += g;
                let kind = match t.biome[j] {
                    Biome::Coast => 0,
                    Biome::Marsh => 1,
                    Biome::Volcano => 2,
                    Biome::Mountain => 3,
                    Biome::Forest => 4,
                    Biome::Meadow => 5,
                };
                kinds[kind] += g;
            }
            // Là où trois régions se touchent aussi, elles se partagent tout le sol.
            let kinds = kinds.map(|v| smooth(0.15, 0.85, v / all));
            let all = kinds.iter().sum::<f32>().max(0.001);
            kinds.map(|v| v / all)
        };
        for k in 0..n * n {
            let (p, s, [green, wood, level, peak, ford, salt]) = (at(k), shore[k], mix[k]);
            let [coast, marsh, ash, rock, under, _] = land(p);
            // Sous l'eau, ce canal dit où est la mer : une rivière n'en est pas, même tout près de son embouchure.
            let coast = salt.min(1.0).lerp(coast, smooth(-0.15, 0.1, s));
            let sandy = if s < 0.0 { 1.0 } else { 1.0 - smooth(0.3, 0.62, green) };
            let y = if s < 0.0 {
                bottom(s)
            } else {
                // Le marais est plat, la montagne tourmentée.
                let wild = 1.0 - 0.75 * marsh + 0.7 * rock;
                let calm = homes.iter().map(|h| smooth(3.0, 8.0, h.distance(p))).fold(1.0, f32::min);
                let hills = (value(p / 8.0, 21) - 0.4) * 0.5 + (value(p / 3.4, 22) - 0.5) * 0.12;
                let rough = (value(p * 1.15, 23) - 0.45) * 1.1 + (value(p * 2.6, 24) - 0.5) * 0.45;
                (0.34 * (smooth(-0.35, 2.0, s) - smooth(-0.35, 2.0, 0.0))
                    + s.min(3.0) * 0.02
                    + (1.0 - sandy) * 0.14 * smooth(0.0, 0.5, s)
                    + level * smooth(0.0, 1.1, s))
                    * (1.0 - 0.45 * marsh)
                    + hills * wild * (0.2 + 0.8 * calm) * smooth(0.8, 4.0, s) * (1.0 - peak)
                    + rough * smooth(0.45, 0.95, peak)
            };
            let (mut y, mut bare, mut ash, mut heat) = (y, smooth(0.35, 0.7, peak), ash, 0.0_f32);
            for (c, r) in craters.iter().map(|c| (c, c.distance(p))).filter(|(_, r)| *r < FOOT) {
                let grip = (1.0 - smooth(4.2, FOOT, r)) * smooth(0.0, 1.2, s);
                let (high, ridge) = cone(p - *c, seed_at(*c));
                // Tout le cône est de cendre, même quand il descend dans une région voisine.
                (y, bare, ash) = (y.lerp(high, grip), bare.lerp(ridge, grip), ash.max(smooth(0.08, 0.4, grip)));
                heat = heat.max(1.0 - smooth(1.2, 3.6, r));
            }
            let [low, firm] = strand[k];
            let y = if s < 0.0 || !tides {
                y
            } else {
                let y = y.lerp(y.min(SUNK + ((y - SUNK) * 0.25).min(0.08)), smooth(0.3, 0.44, low));
                y + (DRY - y).max(0.0) * smooth(0.5, 0.64, firm) * smooth(0.0, 0.3, s)
            };
            shape[k] = [s, sandy, y, (wood * 1.15).min(1.0)];
            let worn = homes.iter().map(|h| 1.0 - smooth(0.6, 2.9, h.distance(p)));
            // Autour d'une tourbière, le sol est retourné : aucune herbe ne pousse à travers.
            let worn = worn.chain(peat.iter().map(|c| 1.0 - smooth(0.75, 1.35, c.distance(p)))).fold(0.0, f32::max);
            ways[k] = [coast, worn, bare, ford];
            soil[k] = [marsh, if heat > 0.0 { 1.0 + heat } else { ash }, rock, under];
        }
        let shape = Arc::new(shape);
        Self {
            half,
            n,
            native: shape.clone(),
            shape,
            streams: None,
            ways: Arc::new(ways),
            soil: Arc::new(soil),
            fires: craters.iter().map(|c| vec3(c.x, SUMMIT - DEEP, c.y)).collect(),
            pads: Vec::new(),
            decks: Vec::new(),
            drawers: HashMap::new(),
        }
    }

    /// Le même sol, avant que l'on y bâtisse et que l'on y retienne l'eau.
    pub fn bare(&self) -> Self {
        Self { pads: Vec::new(), drawers: HashMap::new(), ..self.undammed() }
    }

    /// Le même, toutes ses rivières dans leur lit.
    pub fn undammed(&self) -> Self {
        Self { shape: self.native.clone(), streams: None, ..self.clone() }
    }

    /// Le même, ses rivières détournées ainsi. Sans lac ni lit fermé, c'est exactement celui d'avant.
    pub fn dammed(&self, streams: Vec<Stream>) -> Self {
        let mut shape = self.native.clone();
        for stream in streams.iter().filter(|s| s.molds()) {
            let shape: &mut Vec<_> = Arc::make_mut(&mut shape);
            stream.mold(&self.native, shape, self.n);
        }
        Self { shape, ..self.running(streams) }
    }

    /// Le même : seule la hauteur de l'eau a changé dans les lits.
    pub fn running(&self, streams: Vec<Stream>) -> Self {
        Self { streams: (!streams.is_empty()).then(|| Arc::new(Streams(streams))), ..self.clone() }
    }

    /// Un point de la carte, avant tout barrage.
    pub fn untouched(&self, at: IVec2) -> [f32; 4] {
        let at = at.clamp(IVec2::ZERO, IVec2::splat(self.n as i32 - 1));
        self.native[at.y as usize * self.n + at.x as usize]
    }

    /// Le point de la carte où l'on est, avec sa part au-delà, et l'inverse.
    pub fn texel(&self, p: Vec2) -> Vec2 {
        (p + self.half) * FINE - 0.5
    }
    pub fn spot(&self, texel: IVec2) -> Vec2 {
        (texel.as_vec2() + 0.5) / FINE - self.half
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
        self.pads.get(old.pads.len()..).filter(|_| Arc::ptr_eq(&self.native, &old.native))
    }

    fn read(&self, p: Vec2, layer: usize) -> f32 {
        let q = ((p + self.half) * FINE - 0.5).clamp(Vec2::ZERO, Vec2::splat(self.n as f32 - 1.001));
        let (i, f) = (q.as_uvec2(), q.fract());
        let at = |a: u32, b: u32| self.shape[(i.y + b) as usize * self.n + (i.x + a) as usize][layer];
        at(0, 0).lerp(at(1, 0), f.x).lerp(at(0, 1).lerp(at(1, 1), f.x), f.y)
    }

    /// La distance au bord de l'eau, négative dessous. Un lit à sec, c'est de la terre.
    pub fn coast(&self, p: Vec2) -> f32 {
        self.shore(p) + self.streams.as_ref().map_or(0.0, |s| s.cut(self.texel(p)))
    }
    /// La même, que ce lit soit à sec ou non.
    pub fn shore(&self, p: Vec2) -> f32 {
        self.read(p, 0)
    }
    /// Le niveau de l'eau, s'il y en a : celui de la mer, sauf dans un lit qui se vide.
    pub fn water(&self, p: Vec2) -> f32 {
        self.streams.as_ref().map_or(0.0, |s| bottom(-s.cut(self.texel(p))))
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
        let shore = smooth(0.0, 0.35, self.read(p, 0));
        pads.iter().fold(wild, |y, pad| y.lerp(pad.y, pad.grip(p) * shore))
    }
    fn near(&self, p: Vec2) -> usize {
        let q = ((p + self.half) * FINE).clamp(Vec2::ZERO, Vec2::splat(self.n as f32 - 1.0)).as_uvec2();
        q.y as usize * self.n + q.x as usize
    }
    pub fn way(&self, p: Vec2) -> [f32; 4] {
        self.ways[self.near(p)]
    }
    pub fn soil(&self, p: Vec2) -> [f32; 4] {
        self.soil[self.near(p)]
    }

    /// La hauteur où se pose la couronne d'un volcan.
    pub fn lip(&self) -> f32 {
        SUMMIT
    }

    /// Est-on sur un volcan, à cette distance ou moins de son milieu ?
    pub fn on_cone(&self, p: Vec2, reach: f32) -> bool {
        self.fires.iter().any(|f| f.xz().distance(p) < reach)
    }

    pub fn normal(&self, p: Vec2) -> Vec3 {
        let e = 0.16;
        let slope = |d: Vec2| self.height(p - d) - self.height(p + d);
        vec3(slope(vec2(e, 0.0)), 2.0 * e, slope(vec2(0.0, e))).normalize()
    }

    /// Le sol, ou l'eau qui le couvre.
    pub fn ground(&self, p: Vec2) -> f32 {
        self.height(p).max(self.water(p))
    }

    /// Là où l'on marche : jamais sous l'eau, et sur les barrages.
    pub fn floor(&self, p: Vec2) -> f32 {
        self.decks.iter().fold(self.ground(p), |y, deck| deck.floor(p, y))
    }

    /// Là où ce rayon touche le sol ou la mer.
    pub fn hit(&self, ray: Ray3d) -> Option<Vec2> {
        let (from, way) = (ray.origin, *ray.direction);
        if way.y >= -0.01 {
            return None;
        }
        let at = |d: f32| from + way * d;
        let mut d = ((CEILING - from.y) / way.y).max(0.0);
        // Un lit à sec est plus bas que la mer.
        let end = -(from.y + if self.streams.is_some() { 1.7 } else { 0.0 }) / way.y;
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
    use sim::{MapSize, Setup};

    #[test]
    fn a_building_stands_on_flat_ground_and_leaves_its_neighbors_alone() {
        let map = GameMap::generate(&Setup::new("BOUCLE", MapSize::Small, 2));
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
    fn a_volcano_towers_over_its_island_and_holds_its_lava() {
        // GEYSER et ROSEAU ont un volcan du côté négatif de la carte.
        for seed in ["GEYSER", "ROSEAU", "POSE"] {
            let relief = Relief::new(&GameMap::generate(&Setup::new(seed, MapSize::Small, 2)));
            assert!(!relief.fires.is_empty());
            let spots = (-35..35).flat_map(|j| (-35..35).map(move |i| vec2(i as f32, j as f32)));
            let other = spots.filter(|p| !relief.on_cone(*p, FOOT)).map(|p| relief.height(p)).fold(0.0, f32::max);
            for fire in &relief.fires {
                assert!(relief.height(fire.xz()) < fire.y && fire.y < relief.lip());
                let rim = (0..24).map(|k| relief.height(fire.xz() + Vec2::from_angle(k as f32 * 0.262) * CROWN * 1.3));
                let low = rim.fold(f32::MAX, f32::min);
                assert!(low > fire.y && low > other + 1.0, "{seed} : couronne à {low}, autre sommet à {other}");
            }
        }
    }

    #[test]
    fn the_ground_says_the_same_as_the_rule() {
        for seed in ["MOUSSE", "GEYSER", "BRAISE", "CENDRE"] {
            let map = GameMap::generate(&Setup::new(seed, MapSize::Small, 2));
            let (relief, t) = (Relief::new(&map), &map.terrain);
            let spot = |i: usize| {
                let (x, z) = t.grid.center(i);
                place(&map, x, z)
            };
            // La région que l'on voit ici, et sa part.
            let shown = |p: Vec2| {
                let ([marsh, ash, rock, wood], coast) = (relief.soil(p), relief.way(p)[0]);
                let meadow = 1.0 - coast - marsh - ash - rock - wood;
                let all = [
                    (Biome::Meadow, meadow),
                    (Biome::Coast, coast),
                    (Biome::Marsh, marsh),
                    (Biome::Volcano, ash),
                    (Biome::Mountain, rock),
                    (Biome::Forest, wood),
                ];
                all.into_iter().max_by(|a, b| a.1.total_cmp(&b.1)).unwrap()
            };
            for i in (0..t.grid.len()).filter(|&i| matches!(t.water[i], Water::Land | Water::Ford)) {
                for (k, far) in (0..12).flat_map(|k| [0.0, 0.3, 0.8].map(|far| (k, far))) {
                    let p = spot(i) + Vec2::from_angle(k as f32 * 0.524) * far;
                    if relief.coast(p) < 0.2 || relief.on_cone(p, FOOT) {
                        continue;
                    }
                    let (land, part) = shown(p);
                    // Au milieu d'une case, sa région ; au bord, tout au plus une demi-case de la voisine.
                    let sure = far > 0.5 || (land == t.biome[i] && part > 0.5);
                    let near = t.grid.near(i).chain([i]).any(|j| t.biome[j] == land && spot(j).distance(p) < 1.7);
                    assert!(sure && near, "{seed}, case {i} à {far} : {part} de {land:?} au lieu de {:?}", t.biome[i]);
                }
            }
        }
    }

    #[test]
    fn the_high_sea_covers_the_beaches_and_nothing_else() {
        let maps = (0..60).map(|k| GameMap::generate(&Setup::new(format!("ILE{k}"), MapSize::Small, 2)));
        for map in maps.filter(|map| map.temper == Temper::Tides) {
            let seed = &map.setup.seed;
            let (relief, t) = (Relief::new(&map), &map.terrain);
            let mut worst = [0.0_f32, 9.0];
            for i in (0..t.grid.len()).filter(|&i| t.walkable(i)) {
                let (x, z) = t.grid.center(i);
                let y = relief.height(place(&map, x, z));
                worst = if t.low[i] { [worst[0].max(y), worst[1]] } else { [worst[0], worst[1].min(y)] };
            }
            assert!(worst[0] < HIGH - 0.04 && worst[1] > HIGH + 0.02, "{seed} : {worst:?}");
        }
    }

    #[test]
    fn nobody_ever_walks_on_water() {
        for size in [MapSize::Small, MapSize::Medium] {
            let map = GameMap::generate(&Setup::new("HEXAEO", size, 2));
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
