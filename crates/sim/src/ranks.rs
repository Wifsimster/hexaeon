//! La marche en rang : ceux qui partent ensemble arrivent ensemble. Une troupe avance au pas du plus lent, ceux qui cognent
//! devant, les engins au milieu, ceux qui tirent derrière. Au premier coup, chacun court.

use std::collections::BTreeMap;

use crate::grid::HEX;
use crate::math::length;
use crate::terrain::FAR;
use crate::walk::SPACING;
use crate::works::Kind;
use crate::world::{Target, Task, Unit, Walk, World};

/// On resserre les rangs tous les combien de pas.
const BEAT: u32 = 4;
/// Au départ, qui est plus loin que cela des autres ne marche pas avec eux.
const LINK: i32 = 7 * HEX;
/// En chemin, qui traîne à cette distance est laissé en arrière.
const STRAY: i32 = 14 * HEX;
/// En chemin, on va par trois.
const COLUMN: i32 = 3 * SPACING;
/// D'une case trop avancé, on ralentit ; d'autant en retard, on court.
const LOOSE: i32 = 2 * HEX;
/// Ce qui reste du pas de celui qui attend les autres, en centièmes.
const WAITING: i32 = 60;
/// Là, on rompt les rangs : à sa place, ou en vue de ce que l'on attaque.
const NEAR: i32 = 4 * HEX;
const CHARGE: i32 = 11 * HEX;
/// À l'arrivée, être au bon rang compte tant de fois plus que faire un pas de moins.
const ORDER: i32 = 16;
/// Une case de plaine, comme la compte un chemin.
const PLAIN: i32 = 10;
const CELL: i32 = HEX * 1774 / 1024;

/// Du premier rang au dernier.
fn rank(kind: Kind) -> usize {
    match kind {
        Kind::Warrior | Kind::Rider => 0,
        Kind::Engine => 1,
        Kind::Hunter => 2,
        Kind::Settler | Kind::Caravan => 3,
    }
}

/// La profondeur où commence chaque rang, et celle de toute la troupe : chacun prend tant de place, en largeur comme en
/// profondeur, et l'on tient de front sur `front`.
fn depths(sizes: impl Iterator<Item = (Kind, i32)>, front: i32) -> [i32; 5] {
    let (mut fill, mut least) = ([0; 4], [0; 4]);
    for (kind, size) in sizes {
        let size = size.max(SPACING);
        fill[rank(kind)] += size * size / 64;
        least[rank(kind)] = least[rank(kind)].max(size);
    }
    let mut deep = [0; 5];
    for k in 0..4 {
        deep[k + 1] = deep[k] + (fill[k] / (front / 64)).max(least[k]);
    }
    deep
}

/// L'ordre d'une troupe à l'arrivée, vu depuis son milieu.
pub(crate) struct Ranks {
    deep: [i32; 5],
    /// Vers l'avant, long de HEX. Nul quand tous sont du même rang.
    ahead: (i32, i32),
}

impl Ranks {
    /// Ceux-là, en route vers ce point.
    pub(crate) fn of(world: &World, group: &[usize], (x, z): (i32, i32)) -> Self {
        let kinds = || group.iter().map(|&k| world.units[k].kind);
        // Un peu plus large que profond.
        let sizes = || kinds().map(|kind| (kind, kind.room() * 2));
        let filled: i32 = sizes().map(|(_, size)| size.max(SPACING).pow(2) / 64).sum();
        let deep = depths(sizes(), (filled * 2).isqrt() * 8);
        let mixed = kinds().any(Kind::soldier) && kinds().map(rank).min() != kinds().map(rank).max();
        let n = group.len().max(1) as i32;
        let (from_x, from_z) = group.iter().fold((0, 0), |(a, b), &k| (a + world.units[k].x / n, b + world.units[k].z / n));
        let (dx, dz) = (x - from_x, z - from_z);
        let far = length(dx, dz);
        let part = |v: i32| (i64::from(v) * i64::from(HEX) / i64::from(far)) as i32;
        Self { deep, ahead: if mixed && far > 0 { (part(dx), part(dz)) } else { (0, 0) } }
    }

    /// On tient les rangs, tant que cela ne disperse pas la troupe.
    pub(crate) fn strict(&self, ring: i32) -> bool {
        self.ahead != (0, 0) && ring < 6
    }

    /// Ce qu'il manque à cette place pour être au bon rang.
    pub(crate) fn misplaced(&self, kind: Kind, (sx, sz): (i32, i32)) -> i32 {
        if self.ahead == (0, 0) {
            return 0;
        }
        let (from, to) = (self.deep[rank(kind)], self.deep[rank(kind) + 1]);
        let at = self.deep[4] / 2 - (sx * self.ahead.0 + sz * self.ahead.1) / HEX;
        (from - at).max(at - to).max(0) * ORDER
    }
}

impl Unit {
    /// Où il va avec les autres.
    fn aim(&self) -> Option<(i32, i32)> {
        match self.task {
            Task::Go(p) | Task::March(p) | Task::Patrol(p, _) => Some((-1, p.cell as i32)),
            Task::Attack(Target::Building(id)) => Some((0, id as i32)),
            _ => None,
        }
    }

    /// Il se bat, ou il est assez près pour cela.
    fn engaged(&self) -> bool {
        match self.task {
            Task::Attack(_) => self.busy,
            _ => matches!(self.foe, Some(Target::Unit(_) | Target::Building(_))),
        }
    }

    /// Il marche en rang en ce moment.
    pub fn ranked(&self) -> bool {
        self.pace > 0 && self.goal.is_some()
    }
}

impl World {
    /// Ceux qui sont côte à côte et ne vont pas du même pas partiront ensemble. Rend chacune de ces troupes. Qui a déjà à faire
    /// garde la sienne, et l'on se retire d'une bataille sans attendre personne.
    pub(crate) fn muster(&self, group: &[usize], how: Walk, after: bool) -> Vec<Vec<usize>> {
        let ready = |k: &usize| {
            let u = &self.units[*k];
            u.kind != Kind::Caravan && !(after && u.task != Task::Idle) && !(how == Walk::Go && u.engaged())
        };
        let mut left: Vec<usize> = group.iter().copied().filter(ready).collect();
        let mut troops = Vec::new();
        while let Some(first) = left.pop() {
            let mut troop = vec![first];
            let mut done = 0;
            while let Some(&k) = troop.get(done) {
                let u = &self.units[k];
                let close = |o: &usize| length(self.units[*o].x - u.x, self.units[*o].z - u.z) <= LINK;
                let (near, far) = left.into_iter().partition(close);
                left = far;
                troop.extend::<Vec<usize>>(near);
                done += 1;
            }
            let strides = || troop.iter().map(|&k| self.stride(&self.units[k]));
            let armed = troop.iter().any(|&k| self.units[k].kind.soldier());
            if armed && strides().min() != strides().max() {
                troop.sort_unstable();
                troops.push(troop);
            }
        }
        troops
    }

    /// Ils ne se quittent plus jusqu'au bout.
    pub(crate) fn enroll(&mut self, troop: &[usize]) {
        let id = self.new_id();
        let slowest = troop.iter().map(|&k| self.stride(&self.units[k])).min().unwrap_or(0);
        for &k in troop {
            (self.units[k].troop, self.units[k].pace) = (id, slowest as u16);
        }
    }

    /// Chacun pour soi : à son allure, sans attendre personne.
    pub(crate) fn scatter(&mut self, troop: u32) {
        for u in self.units.iter_mut().filter(|u| troop > 0 && u.troop == troop) {
            (u.troop, u.pace) = (0, 0);
        }
    }

    /// Le pas de chacun, d'après ce qu'il lui reste à faire et ce qu'il reste aux autres.
    pub(crate) fn align(&mut self) {
        if !self.tick.is_multiple_of(BEAT) {
            return;
        }
        let mut troops: BTreeMap<u32, Vec<usize>> = BTreeMap::new();
        for (k, u) in self.units.iter_mut().enumerate().filter(|(_, u)| u.troop > 0) {
            if u.aim().is_none() {
                (u.troop, u.pace) = (0, 0);
                continue;
            }
            troops.entry(u.troop).or_default().push(k);
        }
        for troop in troops.into_values() {
            let fray = troop.iter().any(|&k| self.units[k].engaged());
            if fray || troop.len() < 2 {
                troop.iter().for_each(|&k| self.units[k].pace = 0);
                continue;
            }
            let slowest = troop.iter().map(|&k| self.stride(&self.units[k])).min().unwrap_or(0);
            // Au point de passage, les premiers repartent sans attendre d'être tous là, mais au même pas.
            let mut legs: BTreeMap<(i32, i32), Vec<usize>> = BTreeMap::new();
            for &k in &troop {
                legs.entry(self.units[k].aim().unwrap_or_default()).or_default().push(k);
            }
            for leg in legs.into_values() {
                self.dress(&leg, slowest);
            }
        }
    }

    /// Resserre les rangs de ceux qui vont au même endroit.
    fn dress(&mut self, leg: &[usize], slowest: i32) {
        let deep = depths(leg.iter().map(|&k| self.units[k].kind).map(|kind| (kind, kind.girth() * 2)), COLUMN);
        let Some(spot) = leg.iter().find_map(|&k| self.units[k].goal).map(|g| g.spot) else { return };
        let flow = self.land.flow(spot, self.tick);
        // Où serait la tête de la troupe si chacun était à son rang.
        let mut heads: Vec<(i32, usize)> = Vec::new();
        let mut front = i32::MAX;
        for &k in leg {
            let u = &self.units[k];
            if let Some(left) = self.left(&flow, u.x, u.z) {
                front = front.min(left);
                heads.push((left - deep[rank(u.kind)], k));
            }
        }
        let charges = matches!(self.units[leg[0]].task, Task::Attack(_));
        heads.sort_unstable();
        let Some(&(middle, _)) = heads.get(heads.len() / 2) else { return };
        heads.retain(|&(head, k)| {
            let stray = head - middle > STRAY;
            if stray {
                (self.units[k].troop, self.units[k].pace) = (0, 0);
            }
            !stray
        });
        // Les plus lents vont leur train ; les autres se règlent sur eux.
        let slow = |k: usize| self.stride(&self.units[k]) == slowest;
        let (sum, n) = heads.iter().filter(|(_, k)| slow(*k)).fold((0, 0), |(sum, n), (head, _)| (sum + i64::from(*head), n + 1));
        let mean = if n > 0 { (sum / n) as i32 } else { middle };
        for (head, k) in heads {
            let late = (head - mean).clamp(-LOOSE, LOOSE);
            let full = self.stride(&self.units[k]);
            let pace = match front {
                _ if charges && front < CHARGE => 0,
                _ if front < NEAR || full == slowest => slowest,
                _ if late > 0 => slowest + (full - slowest) * late / LOOSE,
                _ => slowest + slowest * (100 - WAITING) / 100 * late / LOOSE,
            };
            self.units[k].pace = pace as u16;
        }
    }

    /// Le chemin qui reste d'ici, sans saut d'une case à l'autre.
    fn left(&self, flow: &[i32], x: i32, z: i32) -> Option<i32> {
        let grid = self.land.grid();
        let at = grid.cell_at(x, z)?;
        let through = |c: usize| {
            let (cx, cz) = grid.center(c);
            flow[c] / PLAIN * CELL + flow[c] % PLAIN * CELL / PLAIN + length(cx - x, cz - z)
        };
        std::iter::once(at).chain(grid.near(at)).filter(|&c| flow[c] < FAR).map(through).min()
    }
}
