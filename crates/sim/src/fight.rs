//! Le combat : repérer, poursuivre, frapper.

use crate::ages::AGES;
use crate::fauna::Beast;
use crate::giant::GIRTH;
use crate::grid::HEX;
use crate::land::Spot;
use crate::lore::{Creed, Gift};
use crate::math::length;
use crate::walk::Goal;
use crate::works::Kind;
use crate::world::{Arrow, Event, Target, Task, Unit, World};

/// On regarde autour de soi tous les combien de pas.
const LOOK: u32 = 8;
/// On corrige sa course vers une cible qui bouge tous les combien de pas.
const AIM: u32 = 6;
const TRIES: u8 = 5;
/// Le chemin d'un trait en un pas, par époque : du javelot au rayon.
const FLIGHT: [i32; AGES] = [700, 700, 900, 1800, 2200, 2800];

impl World {
    /// Ce qui sépare le bord de cette unité du bord de sa cible.
    fn gap(&self, k: usize, on: Target) -> Option<i32> {
        let u = &self.units[k];
        self.locate(on).map(|(_, x, z, r)| length(x - u.x, z - u.z) - r - u.kind.girth())
    }

    /// Celui que l'on attaque de soi-même : on laisse passer les caravanes de qui commerce avec nous.
    fn hostile(&self, me: u8, v: &Unit) -> bool {
        !self.allied(me, v.owner) && v.hp > 0 && !v.leaving() && !(v.kind == Kind::Caravan && self.pact(me, v.owner))
    }

    /// L'ennemi qui presse le plus : d'abord ceux qui se battent, puis les autres, puis les murs.
    fn look(&self, k: usize) -> Option<Target> {
        let u = &self.units[k];
        let sight = if u.task == Task::Hold { self.reach(u) } else { u.kind.trade().sight };
        let seen = |x: i32, z: i32, r: i32| length(x - u.x, z - u.z) - r - u.kind.girth();
        let foes = self.units.iter().filter(|v| self.hostile(u.owner, v));
        // Un engin est fait pour les murs : il ne s'en détourne pas pour qui le harcèle.
        let siege = u.kind == Kind::Engine;
        let calm = |v: &Unit| if siege { 3 } else { u8::from(!v.kind.soldier()) };
        let foes = foes.map(|v| (calm(v), seen(v.x, v.z, v.kind.girth()), Target::Unit(v.id)));
        let raids = matches!(u.task, Task::March(_) | Task::Patrol(..));
        let walls = self.buildings.iter().filter(|b| raids && !self.allied(b.owner, u.owner) && b.hp > 0);
        let walls = walls.map(|b| {
            let armed = b.open() && b.guard().is_some();
            (if armed { 1 } else { 2 }, seen(b.x, b.z, b.make.plan().radius), Target::Building(b.id))
        });
        // Le géant qui vient chez les siens : on ne le laisse pas faire.
        let giant = self.menaced(u.owner).map(|g| (0, seen(g.x, g.z, GIRTH), Target::Giant));
        foes.chain(walls).chain(giant).filter(|(_, d, _)| *d <= sight).min_by_key(|(rank, d, _)| (*rank, *d)).map(|(.., on)| on)
    }

    /// Rend `true` tant que cette unité se bat : elle ne fait alors rien d'autre.
    pub(crate) fn fight(&mut self, k: usize) -> bool {
        let u = &self.units[k];
        let (reach, sight) = (self.reach(u), u.kind.trade().sight);
        let beast = |on: &Target| matches!(on, Target::Beast(_));
        let hunting = matches!(u.task, Task::Hunt(_));
        let ordered = match u.task {
            Task::Attack(on) => Some(on),
            // Qui s'en prend au chasseur passe avant sa proie.
            Task::Hunt(id) if u.foe.as_ref().is_none_or(beast) => self.quarry(k, id).then_some(Target::Beast(id)),
            _ => None,
        };
        let beat = self.tick + u.id;
        let mut foe = ordered.or(u.foe.filter(|on| !hunting || !beast(on)));
        let mut far = foe.and_then(|on| self.gap(k, on));
        if ordered.is_some() && far.is_none() {
            self.finish(k);
            return true;
        }
        // Un chasseur, lui, suit sa proie à la trace.
        if !hunting
            && let Some(Target::Unit(_) | Target::Beast(_) | Target::Giant) = ordered
            && let Some((_, x, z, _)) = ordered.and_then(|on| self.locate(on))
            && !self.sees(self.units[k].owner, x, z)
        {
            self.lose(k, (x, z));
            return true;
        }
        if ordered.is_none() && u.kind.soldier() && far.is_none_or(|d| d > reach) {
            let watch = matches!(u.task, Task::Idle | Task::Hold | Task::March(_) | Task::Patrol(..));
            if far.is_none_or(|d| d > sight * 5 / 4) {
                foe = None;
            }
            if watch && beat.is_multiple_of(LOOK) {
                foe = self.look(k).or(foe);
            }
            far = foe.and_then(|on| self.gap(k, on));
        }
        let (Some(on), Some(far)) = (foe, far) else {
            let u = &mut self.units[k];
            if u.foe.take().is_some() {
                (u.goal, u.lost) = (None, 0);
            }
            return false;
        };
        let u = &mut self.units[k];
        if u.foe != Some(on) {
            (u.foe, u.goal, u.lost) = (Some(on), None, 0);
        }
        if far <= reach {
            (u.goal, u.busy, u.lost) = (None, true, 0);
            if u.cool == 0 {
                u.cool = u.rest();
                self.strike(k, on);
            }
            return true;
        }
        if u.task == Task::Hold {
            u.foe = None;
            return false;
        }
        self.chase(k, on, beat.is_multiple_of(AIM))
    }

    fn chase(&mut self, k: usize, on: Target, aim: bool) -> bool {
        let Some((_, x, z, r)) = self.locate(on) else { return false };
        let u = &self.units[k];
        let moved = match u.goal {
            None => true,
            Some(g) => aim && length(g.x - x, g.z - z) > 300,
        };
        if !moved {
            return true;
        }
        let region = self.land.region(u.x, u.z);
        let spot = match on {
            Target::Building(id) => Some(Spot::Building(id)),
            _ => region.and_then(|region| self.land.landing(x, z, region)).map(|(cell, ..)| {
                let near = length(u.x - x, u.z - z) < 12 * HEX;
                if near { Spot::Prey(cell as u32) } else { Spot::Cell(cell as u32) }
            }),
        };
        let reach = self.reach(u) * 9 / 10 + r + u.kind.girth();
        // Arriver là où elle n'est plus, ce n'est pas être bloqué : une cible qui court se poursuit.
        let runs = match on {
            Target::Unit(id) => self.unit(id).is_some_and(|u| u.goal.is_some()),
            Target::Beast(id) => self.beast(id).is_some_and(Beast::moves),
            Target::Giant => true,
            _ => false,
        };
        let u = &mut self.units[k];
        u.lost += u8::from(u.goal.is_none() && !runs);
        match spot {
            Some(spot) if u.lost <= TRIES => u.goal = Some(Goal::to(x, z, spot, reach)),
            // Hors d'atteinte : on laisse tomber.
            _ if matches!(u.task, Task::Attack(_) | Task::Hunt(_)) => self.finish(k),
            _ => (u.foe, u.goal, u.lost) = (None, None, 0),
        }
        true
    }

    fn strike(&mut self, k: usize, on: Target) {
        let u = &self.units[k];
        let (by, from) = (Target::Unit(u.id), (u.x, u.z));
        let (mut damage, mut raze) = (self.might(u), self.wreck(u));
        match on {
            Target::Beast(_) => damage += u.damage() * self.gift(u.owner, Gift::Hunt) / 100,
            Target::Unit(id) => damage = damage * self.unit(id).map_or(100, |v| u.kind.edge(v.kind)) / 100,
            _ => {}
        }
        if u.charges() {
            (damage, raze) = (2 * damage, 2 * raze);
        }
        let (age, heavy, shoots) = (u.age, u.kind == Kind::Engine, u.shoots());
        self.units[k].run = 0;
        if shoots {
            self.loose((from, age, heavy), on, by, damage, raze);
        } else {
            self.hurt(on, Some(by), damage, raze);
        }
    }

    fn loose(&mut self, (from, age, heavy): ((i32, i32), u8, bool), on: Target, by: Target, damage: i32, raze: i32) {
        let Some((_, x, z, _)) = self.locate(on) else { return };
        // Un boulet monte, et retombe : il lui faut trois fois plus de temps.
        let flight = FLIGHT[usize::from(age)] / if heavy { 3 } else { 1 };
        let land = self.tick + 1 + (length(x - from.0, z - from.1) / flight) as u32;
        self.arrows.push(Arrow { from, on, by, damage, raze, start: self.tick, land, age, heavy });
        self.events.push(Event::Loosed { age, heavy, x: from.0, z: from.1 });
    }

    /// `by` : `None` quand le coup ne vient de personne.
    pub(crate) fn hurt(&mut self, on: Target, by: Option<Target>, damage: i32, raze: i32) {
        if let Target::Beast(id) = on {
            return self.wound(id, by, damage);
        }
        if on == Target::Giant {
            return self.provoke(by, damage, raze);
        }
        let Some((owner, x, z, _)) = self.locate(on) else { return };
        let foe = self.strife(owner, by);
        if foe.is_some() {
            self.clash(by, if matches!(on, Target::Building(_)) { raze } else { damage });
            self.clash(Some(on), 0);
        }
        match on {
            Target::Unit(id) => {
                let Ok(k) = self.units.binary_search_by_key(&id, |u| u.id) else { return };
                let u = &self.units[k];
                let (armor, damage) = (self.armor(u), damage * 100 / (100 + self.war(u, Gift::Plate)));
                let u = &mut self.units[k];
                let stood = u.hp > 0;
                u.hp -= (damage - armor).max(1);
                let gone = stood && u.hp <= 0;
                // On rend les coups, sauf en chemin vers ailleurs.
                let hunted = matches!(u.task, Task::Hunt(_)) && !matches!(by, Some(Target::Beast(_)));
                let ready = matches!(u.task, Task::Idle | Task::March(_) | Task::Patrol(..));
                let free = u.foe.is_none() || hunted && matches!(u.foe, Some(Target::Beast(_)));
                if free && (ready || hunted) && u.kind.soldier() {
                    u.foe = by;
                }
                let scout = matches!(u.task, Task::Scout(_)) && u.hp > 0;
                // Sous les coups, qui ne fait que passer n'attend plus personne.
                let troop = if matches!(u.task, Task::Go(_)) { u.troop } else { 0 };
                self.scatter(troop);
                if let (true, Some(foe)) = (gone, foe) {
                    self.credit(foe, Creed::War, 1);
                }
                let u = &self.units[k];
                match u.kind {
                    Kind::Caravan if gone => self.loot(k, by),
                    _ if gone && u.dwells() => self.note(owner, |tale| tale.lost += 1),
                    _ => {}
                }
                // Un éclaireur que l'on touche rentre : il en a assez vu.
                if scout {
                    self.units[k].next.clear();
                    self.turn_back(k);
                }
            }
            Target::Building(id) => {
                let raze = raze * 100 / (100 + self.gift(owner, Gift::Walls));
                if foe.is_some() {
                    self.credit(owner, Creed::Wall, raze);
                }
                if let Some(b) = self.building_mut(id) {
                    let stood = b.hp > 0 && b.done();
                    b.hp -= raze;
                    let gone = stood && b.hp <= 0;
                    self.note(owner, |tale| tale.ruined += i32::from(gone));
                    if gone {
                        self.founder(id, by);
                    }
                }
            }
            Target::Node(_) | Target::Beast(_) | Target::Post(_) | Target::Ruin(_) | Target::Giant => {}
        }
        self.events.push(Event::Hurt { owner, on, by, x, z });
    }

    /// Les traits arrivent, et les guetteurs en tirent d'autres.
    pub(crate) fn shoot(&mut self) {
        let tick = self.tick;
        let (landing, flying) = std::mem::take(&mut self.arrows).into_iter().partition(|a| a.land <= tick);
        self.arrows = flying;
        for a in Vec::into_iter(landing) {
            self.hurt(a.on, Some(a.by), a.damage, a.raze);
        }
        for i in 0..self.buildings.len() {
            let b = &mut self.buildings[i];
            b.cool = b.cool.saturating_sub(1);
            let Some(guard) = b.guard().filter(|_| b.cool == 0 && b.open() && b.hp > 0) else { continue };
            let b = &self.buildings[i];
            let foes = self.units.iter().filter(|u| self.hostile(b.owner, u));
            let near = foes.map(|u| (!u.kind.soldier(), length(u.x - b.x, u.z - b.z), Target::Unit(u.id)));
            let giant = self.menaced(b.owner).map(|g| (true, length(g.x - b.x, g.z - b.z) - GIRTH, Target::Giant));
            let near = near.chain(giant).filter(|(_, d, _)| *d <= guard.range);
            let Some((.., on)) = near.min_by_key(|(calm, d, on)| (*calm, *d, on.digits())) else { continue };
            let (from, by) = (((b.x, b.z), b.age, false), Target::Building(b.id));
            self.buildings[i].cool = guard.rest;
            self.loose(from, on, by, self.more(self.buildings[i].owner, Gift::Watch, guard.damage), 0);
        }
    }
}
