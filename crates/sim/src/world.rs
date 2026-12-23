use std::collections::BTreeMap;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::grid::HEX;
use crate::mapgen::{GameMap, Setup};
use crate::math::{HASH, hash_int};
use crate::terrain::{FAR, Water};
use crate::trails::{FULL, Trails};

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub enum Kind {
    Settler,
    Hunter,
}

impl Kind {
    pub const ALL: [Self; 2] = [Self::Settler, Self::Hunter];

    /// Le chemin parcouru en un pas de simulation.
    pub fn speed(self) -> i32 {
        match self {
            Self::Settler => 105,
            Self::Hunter => 135,
        }
    }
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Command {
    Move { units: Vec<u32>, x: i32, z: i32 },
    Stop { units: Vec<u32> },
}

/// Un ordre et le joueur qui l'a donné.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Order {
    pub player: u8,
    pub command: Command,
}

/// Après avoir buté contre un coin, on passe par le centre de la case, d'où la suivante est toujours accessible.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Detour {
    None,
    ToCenter,
    ToNext,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Goal {
    pub x: i32,
    pub z: i32,
    /// La case visée, commune à tout le groupe.
    cell: usize,
    way: (i32, i32),
    /// La case d'où `way` a été choisi.
    seen: Option<usize>,
    detour: Detour,
    closest: i32,
    stuck: u8,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Unit {
    pub id: u32,
    pub owner: u8,
    pub kind: Kind,
    pub x: i32,
    pub z: i32,
    pub goal: Option<Goal>,
}

pub const UNIT_RADIUS: i32 = 230;
/// L'écart entre deux places d'un groupe à l'arrêt.
const SPACING: i32 = 540;
const PUSH: i32 = 45;
const PATIENCE: u8 = 30;
const GROUP_MAX: usize = 400;
const FLOWS_KEPT: usize = 48;
const LOOK_AHEAD: usize = 7;

/// La partie entière, avancée d'un pas à la fois.
pub struct World {
    pub map: Arc<GameMap>,
    pub tick: u32,
    pub units: Vec<Unit>,
    pub trails: Trails,
    regions: Vec<u32>,
    /// Les chemins déjà calculés. Déduits de la carte, donc absents de l'empreinte.
    flows: BTreeMap<usize, (u32, Arc<Vec<i32>>)>,
}

fn length(dx: i32, dz: i32) -> i32 {
    (i64::from(dx) * i64::from(dx) + i64::from(dz) * i64::from(dz)).isqrt() as i32
}

impl World {
    pub fn new(setup: &Setup) -> Self {
        Self::on(Arc::new(GameMap::generate(setup)))
    }

    pub fn on(map: Arc<GameMap>) -> Self {
        let mut units = Vec::new();
        for (p, &s) in map.starts.iter().enumerate() {
            for (k, cell) in map.terrain.grid.within(s, 2).into_iter().skip(1).take(10).enumerate() {
                let (x, z) = map.terrain.grid.center(cell);
                let kind = if k < 6 { Kind::Settler } else { Kind::Hunter };
                units.push(Unit { id: units.len() as u32, owner: p as u8, kind, x, z, goal: None });
            }
        }
        let regions = map.terrain.regions();
        let trails = Trails::new(&map.terrain.grid);
        Self { map, tick: 0, units, trails, regions, flows: BTreeMap::new() }
    }

    pub fn step(&mut self, orders: &[Order]) {
        for order in orders {
            self.obey(order);
        }
        self.walk();
        self.spread_out();
        self.trails.regrow(self.tick);
        self.tick += 1;
    }

    /// Deux ordinateurs qui jouent la même partie trouvent le même nombre.
    pub fn hash(&self) -> u32 {
        let mut h = hash_int(HASH, self.tick as i32);
        for u in &self.units {
            for v in [u.id as i32, i32::from(u.owner), u.kind as i32, u.x, u.z] {
                h = hash_int(h, v);
            }
            if let Some(g) = &u.goal {
                for v in [g.x, g.z, g.cell as i32, g.way.0, g.way.1, g.detour as i32, g.closest, i32::from(g.stuck)] {
                    h = hash_int(h, v);
                }
            }
        }
        self.trails.hash(h)
    }

    /// Les unités de ce joueur parmi celles demandées, sans doublon. `units` reste trié par identifiant.
    fn owned(&self, player: u8, ids: &[u32]) -> Vec<usize> {
        let known = ids.iter().take(GROUP_MAX).filter_map(|id| self.units.binary_search_by_key(id, |u| u.id).ok());
        let mut found: Vec<usize> = known.filter(|&k| self.units[k].owner == player).collect();
        found.sort_unstable();
        found.dedup();
        found
    }

    /// Les ordres viennent du réseau : un ordre impossible ne fait rien, partout de la même façon.
    fn obey(&mut self, order: &Order) {
        match &order.command {
            Command::Stop { units } => {
                for k in self.owned(order.player, units) {
                    self.units[k].goal = None;
                }
            }
            Command::Move { units, x, z } => {
                let (w, h) = self.map.terrain.grid.span();
                if (-HEX..=w + HEX).contains(x) && (-HEX..=h + HEX).contains(z) {
                    self.send(self.owned(order.player, units), *x, *z);
                }
            }
        }
    }

    fn cell(&self, x: i32, z: i32) -> Option<usize> {
        self.map.terrain.grid.cell_at(x, z)
    }

    /// Le point accessible le plus proche de celui que l'on vise.
    fn landing(&self, x: i32, z: i32, region: u32) -> Option<(usize, i32, i32)> {
        let grid = &self.map.terrain.grid;
        let aimed = self.cell(x, z)?;
        if self.regions[aimed] == region {
            return Some((aimed, x, z));
        }
        let near = grid.within(aimed, 14).into_iter().filter(|&i| self.regions[i] == region);
        let best = near.min_by_key(|&i| {
            let (cx, cz) = grid.center(i);
            (length(cx - x, cz - z), i)
        })?;
        let (cx, cz) = grid.center(best);
        Some((best, cx, cz))
    }

    /// Donne à chacun sa place autour du point visé, la plus proche de lui parmi celles qui restent.
    fn send(&mut self, mut group: Vec<usize>, x: i32, z: i32) {
        let Some(&first) = group.first() else { return };
        let Some(region) = self.cell(self.units[first].x, self.units[first].z).map(|c| self.regions[c]) else { return };
        let Some((cell, x, z)) = self.landing(x, z, region) else { return };
        let flow = self.flow(cell);
        for ring in 0..24 {
            for (sx, sz) in slots(ring) {
                let (px, pz) = (x + sx, z + sz);
                let Some(at) = self.cell(px, pz) else { continue };
                if flow[at] > 30 + ring * 14 {
                    continue;
                }
                let away = |k: usize| (length(self.units[k].x - px, self.units[k].z - pz), k);
                let Some(best) = (0..group.len()).min_by_key(|&g| away(group[g])) else { return };
                let goal =
                    Goal { x: px, z: pz, cell, way: (px, pz), seen: None, detour: Detour::None, closest: i32::MAX, stuck: 0 };
                self.units[group.swap_remove(best)].goal = Some(goal);
            }
        }
    }

    fn flow(&mut self, cell: usize) -> Arc<Vec<i32>> {
        if let Some((used, flow)) = self.flows.get_mut(&cell) {
            *used = self.tick;
            return flow.clone();
        }
        if self.flows.len() >= FLOWS_KEPT
            && let Some(oldest) = self.flows.iter().min_by_key(|(c, (used, _))| (*used, **c)).map(|(c, _)| *c)
        {
            self.flows.remove(&oldest);
        }
        let flow = Arc::new(self.map.terrain.flow_to(cell));
        self.flows.insert(cell, (self.tick, flow.clone()));
        flow
    }

    /// Peut-on aller tout droit de l'un à l'autre ?
    fn clear(&self, x: i32, z: i32, tx: i32, tz: i32) -> bool {
        let t = &self.map.terrain;
        let steps = length(tx - x, tz - z) / 300 + 1;
        let Some(mut from) = self.cell(x, z) else { return false };
        for s in 1..=steps {
            let at = |a: i32, b: i32| a + (i64::from(b - a) * i64::from(s) / i64::from(steps)) as i32;
            let Some(to) = self.cell(at(x, tx), at(z, tz)) else { return false };
            if to != from && !(t.grid.near(from).any(|j| j == to) && t.linked(from, to)) {
                return false;
            }
            from = to;
        }
        true
    }

    /// Le point le plus lointain du chemin que l'on voit d'ici.
    fn waypoint(&mut self, x: i32, z: i32, at: usize, goal: &Goal) -> Option<(i32, i32)> {
        let free = goal.detour == Detour::None;
        let visible = length(goal.x - x, goal.z - z) < 12 * HEX && self.clear(x, z, goal.x, goal.z);
        if visible && (free || self.cell(goal.x, goal.z) == Some(at)) {
            return Some((goal.x, goal.z));
        }
        let flow = self.flow(goal.cell);
        let t = &self.map.terrain;
        let mut path = Vec::with_capacity(LOOK_AHEAD);
        let mut c = at;
        while path.len() < LOOK_AHEAD
            && let Some(j) = t.grid.near(c).filter(|&j| t.linked(c, j)).min_by_key(|&j| (flow[j], j))
            && flow[j] < flow[c]
            && flow[j] < FAR
        {
            path.push(t.grid.center(j));
            c = j;
        }
        let farthest = path.iter().rev().find(|(px, pz)| free && self.clear(x, z, *px, *pz));
        farthest.or(path.first()).copied()
    }

    fn walk(&mut self) {
        let map = self.map.clone();
        let t = &map.terrain;
        for k in 0..self.units.len() {
            let Unit { x, z, kind, goal: Some(mut goal), .. } = self.units[k] else { continue };
            let Some(at) = self.cell(x, z) else { continue };
            let (cx, cz) = t.grid.center(at);
            if goal.seen != Some(at) {
                goal.detour = Detour::None;
            }
            let centered = goal.detour == Detour::ToCenter && length(cx - x, cz - z) <= UNIT_RADIUS;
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
            let speed = match (t.water[at], t.forest[at]) {
                (Water::Ford, _) => kind.speed() * 5 / 9,
                (_, true) => kind.speed() * 5 / 8,
                _ => kind.speed(),
            };
            // Sur un sentier bien tassé, on va un quart plus vite.
            let speed = speed + speed * self.trails.at(x, z) / (4 * i32::from(FULL));
            let (dx, dz) = (goal.way.0 - x, goal.way.1 - z);
            let d = length(dx, dz);
            let (nx, nz) = if d <= speed {
                goal.way
            } else {
                let mut by = (dx * speed / d, dz * speed / d);
                // Près du but, ou coincé contre un angle, on ne se laisse plus détourner.
                if d > 2 * HEX && goal.detour == Detour::None && goal.stuck == 0 {
                    by = self.trails.lean(x, z, by, speed);
                }
                (x + by.0, z + by.1)
            };
            let left = length(goal.x - x, goal.z - z);
            let near = left < 4 * HEX;
            let progress = if near { left } else { 4 * HEX + self.flow(goal.cell)[at] };
            if progress < goal.closest {
                goal.closest = progress;
                goal.stuck = 0;
            } else {
                goal.stuck += 1;
            }
            let u = &mut self.units[k];
            if t.grid.cell_at(nx, nz).is_some_and(|to| to == at || t.linked(at, to)) {
                (u.x, u.z) = (nx, nz);
            } else {
                goal.detour = Detour::ToCenter;
                goal.way = (cx, cz);
            }
            let (x, z) = (u.x, u.z);
            let there = (x, z) == (goal.x, goal.z);
            let gave_up = goal.stuck > if near { PATIENCE } else { 6 * PATIENCE };
            u.goal = (!there && !gave_up).then_some(goal);
            self.trails.tread(x, z);
        }
    }

    /// Deux unités ne tiennent pas au même endroit : elles se poussent doucement.
    fn spread_out(&mut self) {
        let map = self.map.clone();
        let t = &map.terrain;
        let cells: Vec<Option<usize>> = self.units.iter().map(|u| self.cell(u.x, u.z)).collect();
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
                    if d >= 2 * UNIT_RADIUS {
                        continue;
                    }
                    if d == 0 {
                        (dx, dz, d) = (if k < o { 1 } else { -1 }, 0, 1);
                    }
                    let force = ((2 * UNIT_RADIUS - d) / 4).clamp(1, PUSH);
                    push[k].0 += dx * force / d;
                    push[k].1 += dz * force / d;
                }
            }
        }
        for (k, (px, pz)) in push.into_iter().enumerate() {
            let Some(at) = cells[k] else { continue };
            let u = &mut self.units[k];
            let (nx, nz) = (u.x + px.clamp(-PUSH, PUSH), u.z + pz.clamp(-PUSH, PUSH));
            if t.grid.cell_at(nx, nz).is_some_and(|to| to == at || t.linked(at, to)) {
                (u.x, u.z) = (nx, nz);
            }
        }
    }
}

/// Les places d'un groupe à l'arrêt, anneau par anneau autour du point visé.
fn slots(ring: i32) -> impl Iterator<Item = (i32, i32)> {
    (-ring..=ring)
        .flat_map(move |q| (-ring..=ring).map(move |r| (q, r)))
        .filter(move |(q, r)| q.abs().max(r.abs()).max((q + r).abs()) == ring)
        .map(|(q, r)| {
            // Un peu à côté de sa place : une foule, pas un damier.
            let aside = |salt: i32| hash_int(hash_int(HASH, q * 31 + salt), r) as i32 % 90;
            (SPACING * q + SPACING * r / 2 + aside(1), SPACING * 887 / 1024 * r + aside(2))
        })
}
