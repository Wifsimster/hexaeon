//! La marche : chacun va vers son but en contournant ce qui le gêne, et tasse l'herbe en passant.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::grid::HEX;
use crate::land::{Spot, UNIT_RADIUS};
use crate::lava::scalds;
use crate::lore::Gift;
use crate::math::{HASH, hash_int, length};
use crate::soil::TENDED;
use crate::terrain::{Biome, FAR, Water};
use crate::trails::FULL;
use crate::world::World;

/// Après avoir buté contre un coin, on passe par le centre de la case, d'où la suivante est toujours accessible.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
enum Detour {
    None,
    ToCenter,
    ToNext,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Goal {
    pub x: i32,
    pub z: i32,
    /// Le chemin qui y mène, commun à tout le groupe.
    pub(crate) spot: Spot,
    /// D'où l'on est assez près.
    reach: i32,
    way: (i32, i32),
    /// La case d'où `way` a été choisi.
    seen: Option<usize>,
    detour: Detour,
    closest: i32,
    stuck: u8,
}

/// L'écart entre deux places d'un groupe à l'arrêt.
pub(crate) const SPACING: i32 = 540;
const PUSH: i32 = 45;
const PATIENCE: u8 = 30;
const LOOK_AHEAD: usize = 7;
/// Ce que l'on gagne à marcher sur une route, en centièmes, ce qu'y ajoute chaque époque, et les planches du marais.
const ROAD: i32 = 25;
const FASTER: i32 = 5;
const BOARDS: i32 = 25;

impl Goal {
    pub(crate) fn to(x: i32, z: i32, spot: Spot, reach: i32) -> Self {
        Self { x, z, spot, reach, way: (x, z), seen: None, detour: Detour::None, closest: i32::MAX, stuck: 0 }
    }

    pub(crate) fn reach(&self) -> i32 {
        self.reach
    }

    pub(crate) fn digits(&self) -> [i32; 7] {
        [self.x, self.z, self.way.0, self.way.1, self.detour as i32, self.closest, i32::from(self.stuck)]
    }

    /// Le point où l'on s'arrêterait en y allant tout droit.
    pub(crate) fn end(&self, x: i32, z: i32) -> (i32, i32) {
        let far = length(self.x - x, self.z - z);
        if self.reach == 0 || far <= self.reach {
            return (self.x, self.z);
        }
        let at = |c: i32, v: i32| c + (i64::from(v - c) * i64::from(self.reach) / i64::from(far)) as i32;
        (at(self.x, x), at(self.z, z))
    }

    fn done(&self, x: i32, z: i32) -> bool {
        (x, z) == (self.x, self.z) || length(self.x - x, self.z - z) <= self.reach
    }
}

impl World {
    /// Le point le plus lointain du chemin que l'on voit d'ici, et si c'est le but lui-même.
    pub(crate) fn waypoint(&mut self, x: i32, z: i32, at: usize, goal: &Goal) -> Option<(i32, i32)> {
        let free = goal.detour == Detour::None;
        let end = goal.end(x, z);
        let visible = length(end.0 - x, end.1 - z) < 12 * HEX && self.land.clear((x, z), end);
        if visible && (free || self.land.cell(end.0, end.1) == Some(at)) {
            return Some(end);
        }
        let flow = self.land.flow(goal.spot, self.tick);
        if flow[at] == FAR {
            return self.land.way_out(&flow, at, x, z);
        }
        let path = self.land.path(&flow, at, LOOK_AHEAD);
        let farthest = path.iter().rev().find(|p| free && self.land.clear((x, z), **p));
        farthest.or(path.first()).copied().or(visible.then_some(end))
    }

    pub(crate) fn walk(&mut self) {
        let brink = self.brink();
        for k in 0..self.units.len() {
            let u = &self.units[k];
            let (Some(mut goal), x, z) = (u.goal, u.x, u.z) else {
                self.units[k].run = 0;
                continue;
            };
            // En rang, on va au pas des autres.
            let ranked = u.pace > 0;
            let full = if ranked { self.stride(u).min(i32::from(u.pace)) } else { self.stride(u) };
            let slow = self.gift(u.owner, Gift::Trail) == 0;
            let Some(at) = self.land.cell(x, z) else { continue };
            if goal.done(x, z) {
                self.units[k].goal = None;
                continue;
            }
            let center = self.land.grid().center(at);
            if goal.seen != Some(at) {
                goal.detour = Detour::None;
            }
            let centered = goal.detour == Detour::ToCenter && length(center.0 - x, center.1 - z) <= UNIT_RADIUS;
            if centered {
                goal.detour = Detour::ToNext;
            }
            if centered || goal.seen != Some(at) || (x, z) == goal.way {
                let Some(way) = self.waypoint(x, z, at, &goal) else {
                    self.units[k].goal = None;
                    continue;
                };
                goal.way = way;
                goal.seen = Some(at);
            }
            let t = &self.land.terrain;
            // Sur une terre soignée, on a défriché et drainé ; sur une route aussi.
            let road = self.trails.road(x, z);
            let slow = slow && road.is_none() && self.soil(x, z) < TENDED;
            let speed = match (t.water[at], t.forest[at]) {
                (water, forest) if self.units[k].at_ease(water, forest) => full,
                (Water::Ford | Water::Bed, _) => full * 5 / 9,
                (_, true) if slow => full * 5 / 8,
                // La vase colle aux pieds.
                _ if slow && t.biome[at] == Biome::Marsh => full * 5 / 6,
                _ => full,
            };
            // Sur un sentier bien tassé, on va un quart plus vite. Dans la vase il tient lieu de passerelle, et une route y est
            // faite de planches.
            let marsh = t.water[at] == Water::Land && t.biome[at] == Biome::Marsh;
            let speed = speed
                + match road {
                    Some(age) => speed * (ROAD + FASTER * i32::from(age) + if marsh { BOARDS } else { 0 }) / 100,
                    None => speed * self.trails.at(x, z) / (if marsh { 2 } else { 4 } * i32::from(FULL)),
                };
            let (dx, dz) = (goal.way.0 - x, goal.way.1 - z);
            let d = length(dx, dz);
            let next = if d <= speed {
                goal.way
            } else {
                let mut by = (dx * speed / d, dz * speed / d);
                // Près du but, ou coincé contre un angle, on ne se laisse plus détourner.
                if d > 2 * HEX && goal.detour == Detour::None && goal.stuck == 0 {
                    by = self.trails.lean(x, z, by, speed);
                }
                (x + by.0, z + by.1)
            };
            // Le but en vue, la distance qui reste ; sinon, la longueur du chemin.
            let end = goal.end(x, z);
            let direct = length(goal.way.0 - end.0, goal.way.1 - end.1) < HEX;
            let left = length(goal.x - x, goal.z - z);
            let progress = if direct { left } else { 14 * HEX + self.land.flow(goal.spot, self.tick)[at] };
            if progress < goal.closest {
                goal.closest = progress;
                goal.stuck = 0;
            } else {
                goal.stuck += 1;
            }
            let step = self.land.slide((x, z), next, goal.way);
            // La lave va prendre la case d'à côté : on la laisse passer.
            if step.is_some_and(|(sx, sz)| scalds(&brink, sx, sz)) && !scalds(&brink, x, z) {
                self.units[k].run = 0;
                continue;
            }
            let u = &mut self.units[k];
            if let Some(step) = step {
                (u.x, u.z) = step;
                if ranked { u.run = 0 } else { u.dash() }
            } else {
                goal.detour = Detour::ToCenter;
                goal.way = center;
            }
            let (x, z) = (u.x, u.z);
            let gave_up = goal.stuck > if direct { PATIENCE } else { 6 * PATIENCE };
            u.goal = (!goal.done(x, z) && !gave_up).then_some(goal);
            self.trails.tread(x, z);
        }
    }

    /// Deux unités ne tiennent pas au même endroit : elles se poussent doucement, et sortent des chantiers.
    pub(crate) fn spread_out(&mut self) {
        let t = &self.land.terrain;
        let cells: Vec<Option<usize>> = self.units.iter().map(|u| self.land.cell(u.x, u.z)).collect();
        let mut crowd: BTreeMap<usize, Vec<usize>> = BTreeMap::new();
        for (k, c) in cells.iter().enumerate() {
            if let Some(c) = c {
                crowd.entry(*c).or_default().push(k);
            }
        }
        let mut push = vec![(0i32, 0i32); self.units.len()];
        for (k, c) in cells.iter().enumerate() {
            let Some(c) = *c else { continue };
            let u = &self.units[k];
            for cell in std::iter::once(c).chain(t.grid.near(c)) {
                for &o in crowd.get(&cell).into_iter().flatten().filter(|&&o| o != k) {
                    let v = &self.units[o];
                    let (mut dx, mut dz) = (u.x - v.x, u.z - v.z);
                    let mut d = length(dx, dz);
                    let room = u.kind.girth() + v.kind.girth();
                    if d >= room {
                        continue;
                    }
                    if d == 0 {
                        (dx, dz, d) = (if k < o { 1 } else { -1 }, 0, 1);
                    }
                    // Un homme ne fait pas reculer un engin : c'est lui qui s'écarte.
                    let force = (((room - d) / 4).clamp(1, PUSH) * 2 * v.kind.girth() / room).max(1);
                    push[k].0 += dx * force / d;
                    push[k].1 += dz * force / d;
                }
            }
        }
        for (k, (px, pz)) in push.into_iter().enumerate() {
            let Some(at) = cells[k] else { continue };
            let u = &mut self.units[k];
            let (ox, oz) = self.land.repel(at, u.x, u.z);
            if (px, pz, ox, oz) == (0, 0, 0, 0) {
                continue;
            }
            let to = (u.x + px.clamp(-PUSH, PUSH) + ox, u.z + pz.clamp(-PUSH, PUSH) + oz);
            if let Some(step) = self.land.slide((u.x, u.z), to, to) {
                (u.x, u.z) = step;
            }
        }
    }
}

/// Les places d'un groupe à l'arrêt, anneau par anneau autour du point visé.
pub(crate) fn slots(ring: i32) -> impl Iterator<Item = (i32, i32)> {
    (-ring..=ring)
        .flat_map(move |q| (-ring..=ring).map(move |r| (q, r)))
        .filter(move |(q, r)| q.abs().max(r.abs()).max((q + r).abs()) == ring)
        .map(|(q, r)| {
            // Un peu à côté de sa place : une foule, pas un damier.
            let aside = |salt: i32| hash_int(hash_int(HASH, q * 31 + salt), r) as i32 % 90;
            (SPACING * q + SPACING * r / 2 + aside(1), SPACING * 887 / 1024 * r + aside(2))
        })
}
