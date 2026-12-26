//! Une rivière que l'on détourne, vue de près : ce qui se noie en amont, ce qui s'assèche en aval, et le chemin du courant.
//!
//! Tout se mesure une fois, sur les mêmes points que le relief ; ensuite, trois nombres disent où en est l'eau. Les shaders
//! refont le même calcul : voir `flow_at` dans `common.wesl`.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;

use bevy::prelude::*;
use sim::GameMap;
use sim::terrain::Water;

use crate::relief::{FINE, Relief, banks, bottom, dice, place, smooth, unplace, value, warped};

/// De combien, au plus, l'eau d'un lit se retire de ses rives : là, il est à sec.
pub const CUT: f32 = 2.4;
/// Le lit se vide sur autant de cases à la fois, et se remplit sur autant.
const EBB: f32 = 3.5;
const FILL: f32 = 1.5;
/// Tout cela part du pied du barrage, une case avant la première du lit.
const LEAD: f32 = 1.0;
/// L'embouchure se ferme d'un cordon de sable, un peu plus haut que la mer basse.
const SILL: f32 = 0.09;
/// Jusqu'où la vague s'étale en mer, en cases.
const FAN: f32 = 2.4;
/// Ce qui borde le lac n'est touché que jusque-là, depuis le milieu d'une case noyée.
const RIM: (f32, f32) = (1.9, 3.3);
/// Un barrage se dresse dans un chenal de cette demi-largeur ; au pied, l'eau qui tombe a creusé d'autant.
const GULLY: f32 = 0.9;
const POOL: f32 = 0.95;
const WALL: f32 = 0.2;

/// Où en est l'eau : la part du lac, puis, en cases le long du courant, jusqu'où le lit s'est vidé, jusqu'où il se remplit, et où
/// est la tête de la vague.
#[derive(Clone, Copy, PartialEq, Default, Debug)]
pub struct Phase {
    pub fill: f32,
    pub front: f32,
    pub back: f32,
    pub wave: Option<f32>,
    /// À quel point le gué est creusé au pied de son barrage.
    pub pit: f32,
}

impl Phase {
    /// Jusqu'où il faut remplir un lit de tant de cases pour que tout soit comme avant.
    pub fn whole(long: usize) -> f32 {
        long as f32 + FILL + LEAD
    }

    /// De combien l'eau s'est retirée des rives, à tant de cases le long du lit.
    pub fn cut(&self, along: f32) -> f32 {
        if self.front <= 0.0 {
            return 0.0;
        }
        let span = (self.front * EBB).min(EBB);
        let dry = (1.0 - (along - (self.front - 1.0)) / span).clamp(0.0, 1.0);
        let wet = ((along - self.back + FILL + LEAD) / FILL).clamp(0.0, 1.0);
        // La vague remplit tout d'un coup.
        let ahead = self.wave.map_or(1.0, |head| smooth(-0.12, 0.1, along - head));
        dry.min(wet) * ahead * CUT
    }

    /// Le cordon qui se forme là où le lit touche une eau qui reste, un peu avant qu'elle n'y soit plus retenue par rien.
    fn sill(&self, along: f32) -> f32 {
        let grown = smooth((along - 5.0).max(0.0), (along - 2.5).max(0.4), self.front);
        grown * (1.0 - smooth((along - 1.5).max(0.0), (along + 0.8).max(0.8), self.back.max(self.wave.unwrap_or(0.0))))
    }
}

/// Ce que l'on sait d'un point près de l'eau.
#[derive(Clone, Copy, Default)]
struct Spot {
    /// Où il est le long du courant, en cases depuis la première.
    along: f32,
    /// À quel point il est du lit, ou de l'éventail de l'embouchure.
    on: f32,
    /// À quel point il appartient à une autre eau, qui elle reste : la mer, un affluent.
    other: f32,
    /// De combien la rive avance ici quand le lac est plein, et à quelle part du lac elle a fini d'avancer.
    sink: f32,
    turn: f32,
    /// À quel point il est du lac.
    lake: f32,
    /// À quel point un cordon peut se former ici.
    wall: f32,
    /// De combien la rive recule ici au pied du barrage, et combien de fois plus profond qu'ailleurs.
    pit: f32,
    deep: f32,
}

pub struct Course {
    pub lake: Vec<usize>,
    pub bed: Vec<usize>,
    /// Le milieu de chaque case du lit, puis l'éventail au large. Le premier est au pied du barrage, une case avant.
    path: Vec<Vec2>,
    /// La marée haute reprend le lit à partir d'ici, trois cases au plus.
    pub weir: f32,
    /// Le premier point mesuré, et combien il y en a.
    low: IVec2,
    size: IVec2,
    spots: Vec<Spot>,
    /// Ce que le lac et les cordons déplacent.
    pub moved: Rect,
    /// Où sont les cordons, le long du courant.
    sills: Vec<f32>,
}

/// Les cases à deux pas de chacune, relues souvent.
struct Rings<'a>(&'a GameMap, HashMap<usize, Vec<usize>>);

impl Rings<'_> {
    fn around(&mut self, p: Vec2) -> Option<(usize, &[usize])> {
        let (x, z) = unplace(self.0, p);
        let grid = &self.0.terrain.grid;
        let own = grid.cell_at(x, z)?;
        Some((own, self.1.entry(own).or_insert_with(|| grid.within(own, 2))))
    }
}

/// La rive une fois le lac plein : ses cases comptent comme de la rivière. Un carré de points, et le premier d'entre eux.
fn risen(map: &GameMap, relief: &Relief, middles: &[Vec2], lake: &HashSet<usize>) -> (IVec2, usize, Vec<f32>) {
    let t = &map.terrain;
    let area = lake.iter().fold(Rect::EMPTY, |area, &i| area.union_point(middles[i])).inflate(RIM.1 + 5.0);
    let low = relief.texel(area.min).floor().as_ivec2();
    let n = (area.size().max_element() * FINE).ceil() as usize + 2;
    let mut rings = Rings(map, HashMap::new());
    let firm = |i: usize| matches!(t.water[i], Water::Land | Water::Ford) && !lake.contains(&i);
    let dry = (0..n * n).map(|k| {
        let p = relief.spot(low + IVec2::new((k % n) as i32, (k / n) as i32));
        let q = warped(p);
        let Some((_, near)) = rings.around(q) else { return 0.0 };
        let (mut all, mut land) = (0.0, 0.0);
        for &j in near {
            let g = (-middles[j].distance_squared(q) / 2.3).exp();
            all += g;
            land += if firm(j) { g } else { 0.0 };
        }
        let Some((own, _)) = rings.around(p) else { return 0.0 };
        let (to, wide) = if firm(own) { (0.85, 0.22) } else { (0.1, 0.75) };
        (land / all).lerp(to, (-middles[own].distance_squared(p) / wide).exp())
    });
    let dry: Vec<f32> = dry.collect();
    (low, n, banks(&dry, n))
}

impl Course {
    /// `dam` : le gué où se dresse le barrage.
    pub fn new(map: &GameMap, relief: &Relief, dam: usize, lake: &[usize], bed: &[usize]) -> Self {
        let t = &map.terrain;
        let middle = |i: usize| {
            let (x, z) = t.grid.center(i);
            place(map, x, z)
        };
        let middles: Vec<Vec2> = (0..t.grid.len()).map(middle).collect();
        let (lake_set, bed_set): (HashSet<usize>, HashSet<usize>) =
            (lake.iter().copied().collect(), bed.iter().copied().collect());

        // Le courant : du gué, une case avant le lit, jusqu'au large, tout droit une fois sorti.
        let mut path: Vec<Vec2> = bed.iter().map(|&i| middles[i]).collect();
        if let (Some(&first), Some(&last)) = (path.first(), path.last()) {
            let ahead = path.get(1).map_or(Vec2::Y, |b| (*b - first).normalize_or(Vec2::Y));
            let came = path.len().checked_sub(2).map_or(ahead, |k| (last - path[k]).normalize_or(ahead));
            let sea = t.grid.near(bed[bed.len() - 1]).filter(|&j| t.water[j] == Water::Ocean).map(|j| middles[j] - last);
            let out = sea.fold(Vec2::ZERO, |sum, way| sum + way.normalize_or_zero()).normalize_or(came);
            let out = (out + came * 0.4).normalize_or(out);
            path.insert(0, middles[dam]);
            path.extend((1..=3).map(|k| last + out * 1.73 * k as f32));
        }
        let long = bed.len() as f32;
        // Le courant ne fait pas de zigzags d'une case à l'autre.
        let ends = path.len().saturating_sub(1);
        let eased = |k: usize| if k == 0 || k == ends { path[k] } else { (path[k - 1] + path[k] * 2.0 + path[k + 1]) / 4.0 };
        let path: Vec<Vec2> = (0..path.len()).map(eased).collect();
        let mouth = bed.last().map_or(Vec2::ZERO, |&i| middles[i]);
        let foot = Foot::new(map, &middles, dam, lake);

        let all = lake.iter().chain([&dam]).map(|&i| middles[i]).chain(path.iter().copied());
        let area = all.fold(Rect::EMPTY, |area, p| area.union_point(p)).inflate(RIM.1 + 0.5);
        let most = IVec2::splat(relief.n as i32);
        let low = relief.texel(area.min).floor().as_ivec2().clamp(IVec2::ZERO, most);
        let size = relief.texel(area.max).ceil().as_ivec2().clamp(IVec2::ZERO, most) - low;

        let full = (!lake.is_empty()).then(|| risen(map, relief, &middles, &lake_set));
        let ranks: Vec<(Vec2, f32)> = (1..).zip(lake).map(|(k, &i)| (middles[i], k as f32 / lake.len() as f32)).collect();
        let mut rings = Rings(map, HashMap::new());
        let (mut moved, mut sills) = (Rect::EMPTY, Vec::new());
        let mut spots = Vec::with_capacity((size.x * size.y).max(0) as usize);
        for (i, j) in (0..size.y).flat_map(|j| (0..size.x).map(move |i| (i, j))) {
            let texel = low + IVec2::new(i, j);
            let p = relief.spot(texel);
            let shore = relief.untouched(texel)[0];
            let mut spot = Spot::default();
            // Le long de chaque tronçon ; près d'un coude, les deux disent la même chose.
            let (mut sum, mut weight, mut off) = (0.0, 1e-20, f32::MAX);
            for (k, leg) in path.windows(2).enumerate() {
                let way = leg[1] - leg[0];
                let part = ((p - leg[0]).dot(way) / way.length_squared()).clamp(0.0, 1.0);
                let gap = p.distance(leg[0] + way * part);
                let w = (-gap * gap / 0.4).exp() + 1e-16 / (1.0 + gap);
                (sum, weight, off) = (sum + (k as f32 - 1.0 + part) * w, weight + w, off.min(gap));
            }
            // Au large, la vague s'étale en rond.
            let ring = long - 1.0 + p.distance(mouth) / 1.73;
            spot.along = (sum / weight).lerp(ring, smooth(long - 1.0, long, sum / weight));
            let (mut mine, mut held, mut else_, mut salt) = (0.0, 0.0, 0.0, 0.0);
            if off < 4.0 || lake.iter().any(|&i| middles[i].distance(p) < RIM.1) {
                let q = warped(p);
                for &j in rings.around(q).map_or(&[][..], |(_, near)| near) {
                    let g = (-middles[j].distance_squared(q) / 1.1).exp();
                    match t.water[j] {
                        _ if bed_set.contains(&j) => mine += g,
                        _ if lake_set.contains(&j) => held += g,
                        Water::Ocean | Water::River => else_ += g,
                        _ => {}
                    }
                    salt += if t.water[j] == Water::Ocean { g } else { 0.0 };
                }
            }
            let others = held + else_;
            spot.other = if mine + others > 0.02 { others / (mine + others) } else { 0.0 };
            // Au milieu de chaque case, pas de doute.
            if let Some((own, _)) = rings.around(p) {
                let sure = if bed_set.contains(&own) { 0.0 } else { 1.0 };
                if t.water[own] != Water::Land || bed_set.contains(&own) {
                    spot.other = spot.other.lerp(sure, (-middles[own].distance_squared(p) / 0.35).exp());
                }
            }
            // Le barrage tranche net, dans l'épaisseur de son mur : d'un côté l'eau qu'il retient, de l'autre le lit.
            let ahead = (p - foot.at).dot(foot.way);
            let sure = if ahead > -WALL { 0.0 } else { 1.0 };
            spot.other = spot.other.lerp(sure, smooth(1.5, 1.1, foot.at.distance(p)));
            // La moitié à deux pas et quart du courant : c'est là que finit la nappe, et la vague s'arrondit jusque-là.
            let bed_side = (1.0 - off * 0.1 - (off - 1.0).max(0.0) * 0.22).min((2.6 - off).max(0.0) * 1.43)
                * smooth(0.6, 0.52, spot.other)
                * smooth(-WALL - 0.05, -WALL + 0.05, ahead).max(smooth(-0.7, -0.5, spot.along));
            // Au large, la vague s'ouvre en éventail.
            let wide = 1.1 + (spot.along - long + 1.0).max(0.0) * 0.85;
            let salty = smooth(0.35, 0.6, salt / (else_ + mine).max(0.01));
            let fan = smooth(wide + 0.7, wide, off) * smooth(long + FAN - 0.45, long + FAN - 1.1, spot.along) * salty;
            spot.on = if bed.is_empty() { 0.0 } else { bed_side.max(fan * smooth(long - 1.2, long - 0.8, spot.along)) };
            let ridge = smooth(0.2, 0.36, spot.other) * smooth(0.95, 0.72, spot.other);
            spot.wall = if bed.is_empty() { 0.0 } else { ridge * smooth(2.7, 2.2, off) * smooth(-1.0, -0.7, spot.along) };
            spot.wall *= smooth(0.5, 0.2, shore);
            // C'est le barrage qui retient l'eau, pas un cordon.
            spot.wall *= smooth(1.5, 2.1, foot.at.distance(p));
            (spot.pit, spot.deep) = foot.digs(p, shore);

            if let Some((low, n, coast)) = &full {
                let at = texel - low;
                if (0..*n as i32).contains(&at.x) && (0..*n as i32).contains(&at.y) {
                    let mut near = f32::MAX;
                    let (mut sum, mut weight, mut own) = (0.0, 1e-9, (1.0, 0.0));
                    for (m, rank) in &ranks {
                        let gap = m.distance(p);
                        let w = (-gap * gap / 1.4).exp();
                        (sum, weight, near) = (sum + rank * w, weight + w, near.min(gap));
                        if gap < 0.9 {
                            own = (*rank, (-gap * gap / 0.3).exp());
                        }
                    }
                    // Un barrage ne laisse rien passer : le lac s'arrête avant le lit.
                    let kept = smooth(RIM.1, RIM.0, near) * smooth(0.75, 0.45, mine / (mine + held + 0.05));
                    let below = smooth(-WALL - 0.1, -WALL + 0.1, ahead) * smooth(2.1, 1.5, foot.at.distance(p));
                    let kept = kept.max(own.1) * (1.0 - below);
                    let to = coast[at.y as usize * n + at.x as usize];
                    spot.sink = (to - shore).min(0.0) * kept;
                    let wavy = sum / weight + (value(p * 0.75, 131) - 0.5) * 0.16;
                    spot.turn = wavy.lerp(own.0, own.1).clamp(0.04, 1.0);
                    spot.lake = smooth(0.02, 0.25, -spot.sink).max(smooth(0.1, -0.2, shore) * kept * smooth(1.6, 1.2, near));
                }
            }
            if spot.sink < -0.005 || spot.wall > 0.0 || spot.pit < 0.0 {
                moved = moved.union_point(p);
            }
            if spot.wall > 0.5 {
                sills.push((spot.along * 2.0).round() / 2.0);
            }
            spots.push(spot);
        }
        sills.sort_by(f32::total_cmp);
        sills.dedup();
        let salty = bed.iter().rev().take(3).take_while(|&&i| t.water[i] == Water::River || t.low[i]).count();
        let weir = long - salty as f32 - 0.8;
        let (lake, bed) = (lake.to_vec(), bed.to_vec());
        Self { lake, bed, path, weir, low, size, spots, moved, sills }
    }

    fn spot(&self, at: IVec2) -> Option<&Spot> {
        let at = at - self.low;
        (at.cmpge(IVec2::ZERO).all() && at.cmplt(self.size).all()).then(|| &self.spots[(at.y * self.size.x + at.x) as usize])
    }

    /// Un endroit du courant, à tant de cases de la première, et de quel côté il coule.
    pub fn stream(&self, along: f32) -> (Vec2, Vec2) {
        let at = (along + 1.0).clamp(0.0, self.path.len() as f32 - 1.001);
        let (k, part) = (at as usize, at.fract());
        let leg = |k: usize| (self.path[(k + 1).min(self.path.len() - 1)] - self.path[k]).normalize_or_zero();
        // Le sens tourne en douceur d'un tronçon à l'autre.
        let way = leg(k).lerp(leg((k + 1).min(self.path.len() - 2)), smooth(0.3, 1.0, part)).normalize_or(Vec2::Y);
        (self.path[k].lerp(self.path[k + 1], part), way)
    }

    /// Tout ce que ce cours d'eau peut changer.
    pub fn area(&self, relief: &Relief) -> Rect {
        Rect::from_corners(relief.spot(self.low), relief.spot(self.low + self.size))
    }

    /// Ce qu'en lisent les shaders : où l'on est le long du courant, de quel cours d'eau il s'agit, la part d'une autre eau, et
    /// à quel point on est dans le lit, ou, en négatif, dans le lac.
    pub fn texel(&self, at: IVec2, rank: usize) -> Option<[f32; 4]> {
        let spot = self.spot(at)?;
        let on = if spot.lake > spot.on { -spot.lake } else { spot.on };
        Some([spot.along, rank as f32, spot.other, on])
    }

    /// Où est ce point le long du courant, à quel point il est du lit, et d'une autre eau.
    pub fn at(&self, relief: &Relief, p: Vec2) -> Option<[f32; 3]> {
        self.spot(relief.texel(p).round().as_ivec2()).map(|s| [s.along, s.on, s.other])
    }

    /// Le premier point mesuré, et combien il y en a.
    pub fn span(&self) -> (IVec2, IVec2) {
        (self.low, self.size)
    }
}

/// Le pied d'un barrage : où il est, ce qui y mène et ce qui en part, et vers où il regarde.
struct Foot {
    at: Vec2,
    up: Vec2,
    down: Vec2,
    way: Vec2,
}

impl Foot {
    fn new(map: &GameMap, middles: &[Vec2], dam: usize, lake: &[usize]) -> Self {
        let t = &map.terrain;
        let at = middles[dam];
        let up = lake.first().filter(|&&i| t.water[i] == Water::River).map(|&i| middles[i]);
        let down = t.down[dam].map(|i| middles[i as usize]);
        let way = (down.unwrap_or(at) - up.unwrap_or(at)).normalize_or(Vec2::Y);
        Self { at, up: up.unwrap_or(at - way), down: down.unwrap_or(at + way), way }
    }

    /// De combien la rive recule ici, et combien de fois plus bas est le fond.
    fn digs(&self, p: Vec2, shore: f32) -> (f32, f32) {
        let q = p - self.at;
        let near = smooth(2.3, 1.35, q.length());
        if near == 0.0 {
            return (0.0, 1.0);
        }
        let leg = |to: Vec2| {
            let way = to - self.at;
            q.distance(way * (q.dot(way) / way.length_squared()).clamp(0.0, 1.0))
        };
        let (side, ahead) = (q.dot(self.way.perp()).abs(), q.dot(self.way));
        let straight = if ahead.abs() < 0.7 { side } else { f32::MAX };
        let away = leg(self.up).min(leg(self.down)).min(straight + smooth(0.4, 0.7, ahead.abs()) * 0.6);
        let shoal = away - GULLY + (value(p * 1.3, 41) - 0.5) * 0.16;
        let pool = smooth(-0.3, 0.25, ahead) * smooth(1.9, 0.9, ahead);
        ((shore.lerp(shoal, near) - shore).min(0.0), 1.0 + POOL * pool)
    }
}

/// Un cours d'eau, et où il en est.
#[derive(Clone)]
pub struct Stream {
    pub course: Arc<Course>,
    pub phase: Phase,
}

impl Stream {
    /// Le sol n'est plus celui d'avant.
    pub fn molds(&self) -> bool {
        self.phase.fill > 0.0 || self.phase.pit > 0.0 || self.course.sills.iter().any(|&s| self.phase.sill(s) > 0.0)
    }

    /// Entre ces deux moments, le sol a-t-il bougé assez pour qu'on le voie ?
    pub fn shifts(&self, was: &Phase) -> bool {
        let sill = |phase: &Phase, s: f32| phase.sill(s);
        (self.phase.fill - was.fill).abs() > 0.004
            || (self.phase.fill == 0.0) != (was.fill == 0.0)
            || (self.phase.pit - was.pit).abs() > 0.04
            || (self.phase.pit % 1.0 == 0.0) && self.phase.pit != was.pit
            || self.course.sills.iter().any(|&s| (sill(&self.phase, s) - sill(was, s)).abs() > 0.04)
    }

    /// La distance à la rive du moment, quand le lac gagne : chaque point s'y rend à son tour, et sa berge avec lui, sans falaise.
    fn shores(&self, was: impl Fn(usize) -> f32) -> Vec<f32> {
        let Course { spots, size, .. } = &*self.course;
        let row = size.x as usize;
        let gone = |spot: &Spot| smooth((spot.turn - 0.3).max(0.0), spot.turn, self.phase.fill);
        let mut all: Vec<f32> = spots.iter().enumerate().map(|(k, spot)| was(k) + spot.sink * gone(spot)).collect();
        // Une rive avance d'un pas par pas, au plus : dans un sens, puis dans l'autre.
        let (many, step, most) = (spots.len(), 1.1 / FINE, (self.phase.fill * 8.0).min(1.0));
        let mut lower = |k: usize, back: bool| {
            let (first, last) = (k.is_multiple_of(row), (k + 1).is_multiple_of(row));
            let (side, other) = if back { (!first, !last) } else { (!last, !first) };
            let next = |by: usize| if back { k.checked_sub(by) } else { Some(k + by) };
            let near = [(next(1), side, 1.0), (next(row), true, 1.0), (next(row + 1), side, 1.41), (next(row - 1), other, 1.41)];
            let near = near.into_iter().filter(|(j, yes, _)| *yes && j.is_some_and(|j| j < many));
            let s = near.fold(all[k], |s, (j, _, far)| s.min(all[j.unwrap_or(k)] + step * far));
            all[k] = s.max(was(k) + spots[k].sink * most);
        };
        (0..many).for_each(|k| lower(k, true));
        (0..many).rev().for_each(|k| lower(k, false));
        all
    }

    /// Façonne le sol : le lac le creuse jusqu'à sa nouvelle rive, un cordon ferme le lit.
    pub fn mold(&self, native: &[[f32; 4]], shape: &mut [[f32; 4]], n: usize) {
        let course = &self.course;
        let place = |k: usize| {
            let at = course.low + IVec2::new(k as i32 % course.size.x, k as i32 / course.size.x);
            at.y as usize * n + at.x as usize
        };
        let shores = if self.phase.fill > 0.0 { self.shores(|k| native[place(k)][0]) } else { Vec::new() };
        for (k, spot) in course.spots.iter().enumerate() {
            let i = place(k);
            let [was, sandy, high, wood] = native[i];
            if let Some(&s) = shores.get(k).filter(|s| spot.sink < 0.0 && **s < was) {
                let changed = smooth(0.0, 0.3, was - s);
                // La berge descend en pente douce jusqu'à l'eau.
                let y = if s < 0.0 {
                    bottom(s)
                } else {
                    let t = (s / was.clamp(0.05, 1.7)).min(1.0);
                    high * (t * 0.45 + smooth(0.0, 1.0, t) * 0.55)
                };
                let strand = 1.0 - smooth(0.08, 0.36, s);
                shape[i] = [s, sandy.max(strand * changed), y, wood * 1.0_f32.lerp(smooth(0.1, 0.9, s), changed)];
            }
            if spot.wall > 0.0 {
                let grown = spot.wall * self.phase.sill(spot.along);
                let s = was.max(was.lerp(0.32, grown));
                if s > was {
                    let bumps = 0.75 + 0.5 * dice(i as u32);
                    let y = if s < 0.0 { bottom(s) } else { high.max(SILL * smooth(0.0, 0.32, s) * bumps) };
                    shape[i] = [s, 1.0, y, wood];
                }
            }
            if spot.pit < 0.0 && self.phase.pit > 0.0 {
                let [now, sandy, high, wood] = shape[i];
                let s = now.min(was + spot.pit * self.phase.pit);
                let deep = 1.0.lerp(spot.deep, self.phase.pit);
                let y = if s < 0.0 { bottom(s) * deep } else { high * smooth(0.0, 0.45, s) };
                let changed = smooth(0.0, 0.3, was - s);
                let strand = 1.0 - smooth(0.12, 0.4, s);
                shape[i] = [s, sandy.max(strand * changed), y.min(high), wood * (1.0 - changed)];
            }
        }
    }
}

/// Toutes les rivières que l'on détourne.
pub struct Streams(pub Vec<Stream>);

impl Streams {
    /// De combien l'eau s'est retirée ici.
    pub fn cut(&self, texel: Vec2) -> f32 {
        let at = texel.round().as_ivec2();
        let one = |s: &Stream| {
            let spot = s.course.spot(at).filter(|spot| spot.on > 0.5)?;
            Some(s.phase.cut(spot.along) * (1.0 - smooth(0.42, 0.5, spot.other)))
        };
        self.0.iter().filter(|s| s.phase.front > 0.0).filter_map(one).fold(0.0, f32::max)
    }

    /// Les cases que les lacs couvrent déjà.
    pub fn drowned(&self) -> impl Iterator<Item = usize> {
        let one = |s: &Stream| (s.course.clone(), (s.phase.fill * s.course.lake.len() as f32 + 1e-3) as usize);
        self.0.iter().map(one).flat_map(|(course, many)| (0..many.min(course.lake.len())).map(move |k| course.lake[k]))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sim::{MapSize, Setup, World};

    /// Quelques îles, de toutes les tailles, avec le gué le plus proche du premier foyer, son lac et son lit.
    fn dams() -> Vec<(Arc<GameMap>, usize, Vec<usize>, Vec<usize>)> {
        let sizes = [MapSize::Small, MapSize::Medium, MapSize::Large];
        let worlds = (0..24).map(|k| World::new(&Setup::new(format!("ILE{k}"), sizes[k % 3], 2)));
        let dam = |world: World| {
            let map = world.map.clone();
            let grid = &map.terrain.grid;
            let far = |&(x, z): &(i32, i32)| grid.cell_at(x, z).map(|c| (grid.distance(c, map.starts[0]), c));
            let (x, z) = world.fords().min_by_key(far)?;
            let dam = world.reservoir(x, z)?;
            let cells = |of: &[u32]| of.iter().map(|&c| c as usize).collect();
            Some((map.clone(), grid.cell_at(x, z)?, cells(&dam.lake), cells(&dam.bed)))
        };
        worlds.filter_map(dam).collect()
    }

    fn middle(map: &GameMap, i: usize) -> Vec2 {
        let (x, z) = map.terrain.grid.center(i);
        place(map, x, z)
    }

    /// Une souris posée là, depuis une caméra penchée : on touche ce que l'on voit, le fond d'un lit comme l'eau d'un lac.
    fn points_at(relief: &Relief, p: Vec2) -> bool {
        let way = vec3(0.0, -0.94, -0.34).normalize();
        let on = vec3(p.x, relief.floor(p), p.y);
        relief.hit(Ray3d::new(on - way * 9.0, Dir3::new(way).unwrap())).is_some_and(|at| at.distance(p) < 0.06)
    }

    #[test]
    fn a_lake_drowns_its_cells_and_leaves_no_trace() {
        let (mut drowned, mut dried, mut spots) = (0, 0, 0);
        for (map, dam, lake, bed) in dams() {
            let seed = &map.setup.seed;
            let wild = Relief::new(&map);
            let course = Arc::new(Course::new(&map, &wild, dam, &lake, &bed));
            let at = |phase| wild.dammed(vec![Stream { course: course.clone(), phase }]);
            for step in 0..=4 {
                let fill = step as f32 / 4.0;
                let now = at(Phase { fill, front: fill * bed.len() as f32, ..default() });
                for (k, &i) in lake.iter().enumerate().filter(|(k, _)| (*k + 1) as f32 <= fill * lake.len() as f32 + 1e-3) {
                    let p = middle(&map, i);
                    assert!(now.coast(p) < 0.0 && now.height(p) < -0.05, "{seed}, case {k} du lac à {fill} : {}", now.coast(p));
                    assert_eq!(now.floor(p), 0.0);
                    assert!(points_at(&now, p), "{seed}, case {k} du lac à {fill} : la souris est ailleurs");
                    drowned += 1;
                }
                for (k, &i) in bed.iter().enumerate().filter(|(k, _)| (*k + 1) as f32 <= fill * bed.len() as f32 + 1e-3) {
                    let p = middle(&map, i);
                    let (y, water) = (now.height(p), now.water(p));
                    assert!(y > water && now.coast(p) > 0.0, "{seed}, case {k} du lit à {fill} : {y} sous {water}");
                    assert_eq!(now.floor(p), y);
                    assert!(points_at(&now, p), "{seed}, case {k} du lit à {fill} : la souris est ailleurs");
                    dried += 1;
                }
                // Le barrage et la rive d'en face restent au sec.
                assert!(now.coast(middle(&map, dam)) > 0.0, "{seed} : le gué du barrage est noyé");
            }
            // Le lac parti, plus rien n'en reste, au bit près.
            let after = at(Phase::default());
            for j in 0..wild.n as i32 {
                for i in 0..wild.n as i32 {
                    let p = wild.spot(IVec2::new(i, j));
                    assert!(
                        after.height(p) == wild.height(p) && after.coast(p) == wild.coast(p) && after.wood(p) == wild.wood(p)
                    );
                    spots += 1;
                }
            }
        }
        assert!(drowned > 200 && dried > 100 && spots > 100_000, "{drowned} cases noyées, {dried} à sec, {spots} points");
    }

    /// Au pied d'un barrage, le sol se creuse des deux côtés : l'eau d'un côté, et de l'autre un lit à sec jusqu'à son mur.
    #[test]
    fn a_dam_stands_in_a_gully() {
        let mut seen = 0;
        for (map, dam, lake, bed) in dams() {
            let seed = &map.setup.seed;
            let wild = Relief::new(&map);
            let course = Arc::new(Course::new(&map, &wild, dam, &lake, &bed));
            let foot = Foot::new(&map, &(0..map.terrain.grid.len()).map(|i| middle(&map, i)).collect::<Vec<_>>(), dam, &lake);
            let at = |phase| wild.dammed(vec![Stream { course: course.clone(), phase }]);
            let full = at(Phase { fill: 1.0, front: bed.len() as f32, pit: 1.0, ..default() });
            let open = at(Phase { pit: 1.0, ..default() });
            for k in 0..8 {
                let far = 0.4 + k as f32 * 0.1;
                let (low, high) = (foot.at + foot.way * far, foot.at - foot.way * far);
                assert!(full.height(low) < -0.35 && full.coast(low) > 0.0, "{seed}, à {far} en aval : {}", full.height(low));
                assert!(full.height(high) < -0.2 && full.coast(high) < 0.0, "{seed}, à {far} en amont : {}", full.height(high));
                // Vannes ouvertes, la rivière passe dessous.
                assert!(open.coast(low) < 0.0 && open.coast(high) < 0.0, "{seed} : la rivière s'arrête au barrage");
            }
            // On y descend toujours des deux rives.
            for bank in [foot.at + foot.way.perp() * 1.5, foot.at - foot.way.perp() * 1.5] {
                assert!(open.coast(bank) > 0.0 || wild.coast(bank) <= 0.0, "{seed} : plus de rive");
            }
            seen += 1;
        }
        assert!(seen > 10, "{seen} barrages seulement");
    }

    /// La mer ne rentre pas dans un lit à sec : du fond à l'eau qui reste, on passe toujours par-dessus un cordon ou un gué.
    #[test]
    fn a_dry_bed_is_closed_from_the_water_around() {
        let mut beds = 0;
        for (map, dam, lake, bed) in dams() {
            let seed = &map.setup.seed;
            let wild = Relief::new(&map);
            let course = Arc::new(Course::new(&map, &wild, dam, &lake, &bed));
            let phase = Phase { fill: 1.0, front: bed.len() as f32, ..default() };
            let now = wild.dammed(vec![Stream { course: course.clone(), phase }]);
            let deep = bed.iter().filter(|&&i| map.terrain.water[i] == Water::River);
            let mut queue: Vec<IVec2> = deep.map(|&i| wild.texel(middle(&map, i)).round().as_ivec2()).collect();
            let mut seen: HashSet<IVec2> = queue.iter().copied().collect();
            while let Some(at) = queue.pop() {
                for by in [IVec2::X, IVec2::NEG_X, IVec2::Y, IVec2::NEG_Y] {
                    let next = at + by;
                    let p = now.spot(next);
                    // On ne passe que là où le sol est plus bas que la mer.
                    if now.height(p) >= 0.0 || !seen.insert(next) {
                        continue;
                    }
                    assert!(now.coast(p) > 0.0, "{seed} : la mer entre dans le lit en {p}");
                    queue.push(next);
                }
            }
            beds += usize::from(seen.len() > 20);
        }
        assert!(beds > 10, "{beds} lits seulement");
    }
}
