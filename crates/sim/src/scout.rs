//! L'éclaireur : il découvre l'île tout seul, en cercles de plus en plus larges autour du foyer.

use crate::labor::Step;
use crate::land::Spot;
use crate::math::length;
use crate::terrain::FAR;
use crate::works::Make;
use crate::world::{Event, Place, Task, Walk, World};

/// Deux éclaireurs se partagent l'île : à moins de tant de cases l'un de l'autre, chaque case de trop coûte.
const APART: i32 = 14;
const CROWD: i32 = 16;
/// Ce que coûte un voisin déjà connu : on préfère le grand inconnu aux miettes.
const CRUMB: i32 = 8;
/// On passe à cette distance de ce qui tire.
const WIDE: i32 = 1500;

impl World {
    pub(crate) fn scout(&mut self, k: usize, to: Place) {
        let mut to = to;
        if self.fresh(self.units[k].owner, to.cell as usize) {
            let Some(next) = self.unknown(k) else {
                self.events.push(Event::Charted(self.units[k].owner));
                return self.turn_back(k);
            };
            to = self.head(k, next);
        }
        if self.approach(k, to.x, to.z, Spot::Cell(to.cell), 0) == Step::Lost {
            // Une maison ou la mer a pu lui prendre ce coin : il en cherche un autre.
            match self.unknown(k).filter(|next| next.cell != to.cell) {
                Some(next) => _ = self.head(k, next),
                None => self.turn_back(k),
            }
        }
    }

    fn head(&mut self, k: usize, to: Place) -> Place {
        let u = &mut self.units[k];
        (u.task, u.goal, u.lost) = (Task::Scout(to), None, 0);
        to
    }

    /// Là où aller voir : pas loin d'ici, pas loin de chez soi, et pas là où va déjà un autre.
    pub(crate) fn unknown(&self, k: usize) -> Option<Place> {
        let (grid, u) = (self.land.grid(), &self.units[k]);
        let here = self.land.cell(u.x, u.z)?;
        // Contre un mur, on part de la case d'à côté.
        let from: Vec<usize> = std::iter::once(here).chain(grid.near(here)).collect();
        let road = self.land.terrain.flow_to(&from);
        let hearth = self.buildings.iter().find(|b| b.owner == u.owner && b.make == Make::Hearth);
        let home = hearth.and_then(|b| self.land.cell(b.x, b.z)).unwrap_or(here);
        let others = self.units.iter().filter(|v| v.owner == u.owner && v.id != u.id);
        let others: Vec<usize> =
            others.filter_map(|v| if let Task::Scout(p) = v.task { Some(p.cell as usize) } else { None }).collect();
        let armed = self.recalls(u.owner).iter().filter(|b| b.done());
        let armed: Vec<_> = armed.filter_map(|b| Some((b.x, b.z, b.guard()?.range + WIDE))).collect();
        let known = |cell: usize| self.fresh(u.owner, cell);
        // Là où la brume revient, rester près de chez soi, c'est redécouvrir sans fin les mêmes prés : on file droit devant.
        let near = if self.sight.unseen.is_empty() { 10 } else { 0 };
        let price = |cell: usize| {
            let (x, z) = grid.center(cell);
            if known(cell) || road[cell] >= FAR || armed.iter().any(|(ax, az, far)| length(x - ax, z - az) < *far) {
                return None;
            }
            let crumbs = grid.near(cell).filter(|&c| known(c)).count() as i32;
            let crowd: i32 = others.iter().map(|&o| (APART - grid.distance(cell, o)).max(0)).sum();
            Some((road[cell] + near * grid.distance(cell, home) + crumbs * CRUMB + crowd * CROWD, cell))
        };
        let (_, cell) = (0..grid.len()).filter_map(price).min()?;
        let (x, z) = grid.center(cell);
        Some(Place { x, z, cell: cell as u32 })
    }

    /// Plus rien à découvrir, ou trop dangereux : la suite de ses ordres, sinon le foyer.
    pub(crate) fn turn_back(&mut self, k: usize) {
        let owner = self.units[k].owner;
        self.finish(k);
        if self.units[k].task != Task::Idle {
            return;
        }
        if let Some((x, z)) = self.buildings.iter().find(|b| b.owner == owner && b.make == Make::Hearth).map(|b| (b.x, b.z)) {
            self.send(vec![k], x, z, Walk::Go, false);
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::mapgen::{GameMap, MapSize, Rules, Setup};
    use crate::temper::{FLOOD, TIDE, Temper};
    use crate::works::Kind;

    /// La plage où il allait passe sous l'eau : il va voir ailleurs, sans rentrer.
    #[test]
    fn a_drowned_beach_does_not_stop_a_scout() {
        let maps = (0..200).map(|k| GameMap::generate(&Setup::new(format!("ILE{k}"), MapSize::Small, 2)));
        let map = maps.into_iter().find(|m| m.temper == Temper::Tides).expect("une île à marées");
        let mut world = World::on(Arc::new(map), Rules::default());
        while world.tick < TIDE - FLOOD + 20 {
            world.step(&[]);
        }
        let grid = world.land.grid();
        let hidden = |&c: &usize| world.land.terrain.low[c] && !world.explored(0, grid.center(c).0, grid.center(c).1);
        let cell = (0..grid.len()).find(hidden).expect("une plage que l'on ne connaît pas");
        let (x, z) = grid.center(cell);
        let k = world.units.iter().position(|u| u.owner == 0 && u.kind == Kind::Hunter).unwrap();
        world.units[k].task = Task::Scout(Place { x, z, cell: cell as u32 });
        for _ in 0..200 {
            world.step(&[]);
        }
        let task = world.units[k].task;
        assert!(matches!(task, Task::Scout(to) if to.cell as usize != cell), "{task:?}");
    }
}
