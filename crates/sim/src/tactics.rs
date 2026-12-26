//! La conduite de l'armée, pour l'adversaire qui sait se battre : rester groupé, défendre d'un bloc, n'attaquer qu'en
//! force, se retirer à temps et revenir plus nombreux.

use serde::{Deserialize, Serialize};

use crate::grid::HEX;
use crate::math::length;
use crate::works::{Kind, Make};
use crate::world::{Building, Command, Rally, Target, Task, Unit, Walk, World};

/// Un ennemi à cette distance d'un bâtiment menace le village ; un peu plus loin, on ne le poursuit plus.
const ALARM: i32 = 9 * HEX;
const LEASH: i32 = 12 * HEX;
/// La taille d'une mêlée, et celle d'une troupe au repos.
const FRAY: i32 = 11 * HEX;
const CAMP: i32 = 5 * HEX;
/// Où l'armée se tient, du foyer vers l'adversaire ; où elle se regroupe avant l'assaut, du foyer adverse.
const POST: i32 = 6 * HEX;
const STAGE: i32 = 17 * HEX;
/// Ce qu'il faut pour un assaut, et pour y envoyer des renforts : sept guerriers, puis deux.
const ASSAULT: i32 = 500;
const RELIEF: i32 = 140;
/// Quand une Merveille s'éveille ailleurs : ce qu'il faut pour y aller, et combien de retraites cela efface.
const LAST: i32 = 210;
const NERVE: i32 = 5;
/// Ce qu'il faut pour s'en prendre au gardien de l'île : trois guerriers.
const STAND: i32 = 210;
/// Là où l'on forme ceux qui se battent.
pub(crate) const ARMY: [Make; 4] = [Make::Barracks, Make::Arsenal, Make::Den, Make::Camp];
/// Les retardataires ont une minute pour rejoindre les autres ; après un échec, on souffle une demi-minute.
const PATIENCE: u32 = 1200;
const REST: u32 = 600;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub(crate) struct Chief {
    /// Le foyer que l'on attaque, et ceux qui y sont partis.
    aim: Option<u32>,
    squad: Vec<u32>,
    /// Ils sont regroupés : l'assaut est donné.
    charge: bool,
    /// Quand ils sont partis ; sinon, quand on pourra repartir.
    since: u32,
    /// Ce qui les a fait fuir la dernière fois, et combien de fois ils ont fui.
    feared: i32,
    tries: i32,
}

/// Ce que pèse un combattant : un guerrier tient tête à trois chasseurs, un engin seul est perdu, un blessé frappe encore.
pub(crate) fn power(u: &Unit) -> i32 {
    let weight = match u.kind {
        Kind::Settler | Kind::Caravan => 0,
        Kind::Hunter => 20,
        Kind::Rider => 45,
        Kind::Engine => 15,
        Kind::Warrior => 70,
    };
    let full = u.full();
    weight * (full + u.hp) / (2 * full)
}

/// Son armée. Un éclaireur n'en est plus tant qu'il court l'île.
pub(crate) fn troops(w: &World, me: u8) -> impl Iterator<Item = &Unit> {
    w.units.iter().filter(move |u| u.owner == me && u.armed() && !matches!(u.task, Task::Scout(_)))
}

/// Le foyer adverse le plus proche, parmi ceux qu'il a trouvés.
pub(crate) fn nearest(w: &World, me: u8, home: (i32, i32)) -> Option<&Building> {
    let hearths = w.rumored(me).filter(|b| b.make == Make::Hearth);
    hearths.min_by_key(|b| (length(b.x - home.0, b.z - home.1), b.id))
}

fn total<'a>(units: impl IntoIterator<Item = &'a Unit>) -> i32 {
    units.into_iter().map(power).sum()
}

/// Aux prises avec quelqu'un. Une bête ne compte pas : on la laisse dès que l'armée appelle.
fn fights(u: &Unit) -> bool {
    u.foe.is_some_and(|on| !matches!(on, Target::Beast(_)))
}

fn hunts(u: &Unit) -> bool {
    matches!(u.task, Task::Hunt(_))
}

/// Ce que pèsent, à cet endroit, les tours et le foyer d'un camp.
fn walls<'a>(all: impl Iterator<Item = &'a Building>, x: i32, z: i32) -> i32 {
    let near = all.filter(|b| b.open() && b.guard().is_some_and(|g| length(b.x - x, b.z - z) < g.range + 2 * HEX));
    near.map(|b| if b.make == Make::Tower { 60 } else { 20 }).sum()
}

/// Là où un allié a besoin d'aide, avec ceux-là. Arrivés, et s'il n'y a plus personne à combattre, ils s'en prennent aux murs
/// adverses les plus proches.
pub(crate) fn answer<'a>(w: &World, me: u8, ready: impl Iterator<Item = &'a Unit>) -> Option<Command> {
    let (x, z) = w.plea(me)?;
    let far = |u: &Unit| length(u.x - x, u.z - z) > CAMP;
    let (away, there): (Vec<&Unit>, Vec<&Unit>) = ready.partition(|u| far(u));
    if !away.is_empty() {
        return go(away, (x, z), Walk::March);
    }
    let near = w.rumored(me).map(|b| (length(b.x - x, b.z - z), b.id)).filter(|(d, _)| *d < FRAY).min();
    let units: Vec<u32> = there.into_iter().filter(|u| u.idle()).map(|u| u.id).collect();
    near.filter(|_| !units.is_empty()).map(|(_, id)| Command::Use { units, on: Target::Building(id), after: false })
}

/// Le point à cette distance du premier, vers le second.
pub(crate) fn toward(a: (i32, i32), b: (i32, i32), far: i32) -> (i32, i32) {
    let whole = i64::from(length(b.0 - a.0, b.1 - a.1).max(1));
    let at = |a: i32, b: i32| a + (i64::from(b - a) * i64::from(far) / whole) as i32;
    (at(a.0, b.0), at(a.1, b.1))
}

/// L'ordre d'aller là, pour ceux qui n'y vont pas déjà.
fn go<'a>(units: impl IntoIterator<Item = &'a Unit>, (x, z): (i32, i32), how: Walk) -> Option<Command> {
    let going = |u: &Unit| match u.task {
        Task::March(p) if how == Walk::March => length(p.x - x, p.z - z) < 4 * HEX,
        Task::Go(p) if how == Walk::Go => length(p.x - x, p.z - z) < 4 * HEX,
        _ => false,
    };
    let units: Vec<u32> = units.into_iter().filter(|u| !going(u)).map(|u| u.id).collect();
    (!units.is_empty()).then_some(Command::Move { units, x, z, how, after: false })
}

impl Chief {
    /// Le foyer que l'on attaque.
    pub(crate) fn aim(&self) -> Option<u32> {
        self.aim
    }

    pub(crate) fn lead(&mut self, w: &World, me: u8, peace: u32) -> Vec<Command> {
        let mut orders = Vec::new();
        let mine: Vec<&Building> = w.buildings.iter().filter(|b| b.owner == me).collect();
        let Some(home) = mine.iter().find(|b| b.make == Make::Hearth).map(|b| (b.x, b.z)) else { return orders };
        // Une Merveille s'éveille ailleurs : c'est elle qu'il faut abattre, sans attendre d'être sûr de soi.
        let omen = w.omen(me);
        let rival = omen.or_else(|| nearest(w, me, home));
        if let Some(b) = omen.filter(|b| self.aim.is_some_and(|aim| aim != b.id)) {
            (self.aim, self.charge, self.since) = (Some(b.id), false, w.tick);
        }
        let army: Vec<&Unit> = troops(w, me).collect();
        let seen = |u: &&Unit| !w.allied(u.owner, me) && u.armed() && w.sees(me, u.x, u.z);
        let foes: Vec<&Unit> = w.units.iter().filter(seen).collect();
        let from = |(x, z): (i32, i32), u: &Unit| length(u.x - x, u.z - z);

        self.squad.retain(|id| w.unit(*id).is_some());
        let aim = self.aim.and_then(|id| w.building(id)).filter(|_| !self.squad.is_empty());
        let (away, mut here): (Vec<&Unit>, Vec<&Unit>) = army.iter().partition(|u| aim.is_some() && self.squad.contains(&u.id));

        // Au village : tous ensemble sur qui le menace, et pas plus qu'il n'en faut.
        let near = |u: &Unit| mine.iter().map(|b| from((b.x, b.z), u)).min().unwrap_or(i32::MAX);
        let post = toward(home, rival.map_or(w.middle(), |b| (b.x, b.z)), POST);
        let threat = foes.iter().map(|u| (near(u), u.id, (u.x, u.z))).min().filter(|(far, ..)| *far < ALARM);
        if let Some((.., at)) = threat {
            let theirs = total(foes.iter().copied().filter(|u| from(at, u) < FRAY));
            if (total(here.iter().copied()) + walls(mine.iter().copied(), at.0, at.1)) * 5 >= theirs * 6 {
                here.sort_by_key(|u| (from(at, u), u.id));
                let mut sent = 0;
                let few = here.iter().copied().take_while(|u| {
                    sent += power(u);
                    sent - power(u) < theirs * 3
                });
                orders.extend(go(few.filter(|u| !fights(u)), at, Walk::March));
            } else {
                // Trop nombreux : on les attend au pied de ses murs.
                orders.extend(go(here.iter().copied().filter(|u| from(home, u) > CAMP), home, Walk::Go));
            }
        } else if let Some((x, z)) = w.trampled(me) {
            // Contre le géant, tous ensemble ou pas du tout.
            let ready = total(here.iter().copied()) >= STAND;
            orders.extend(go(here.iter().copied().filter(|u| ready && !fights(u)), (x, z), Walk::March));
        } else if w.plea(me).is_some() {
            orders.extend(answer(w, me, here.iter().copied().filter(|u| !fights(u))));
        } else {
            // On ne court pas après les fuyards : ils mènent sous leurs tours.
            let stray = |u: &&Unit| from(post, u) > CAMP && !hunts(u) && (!fights(u) || near(u) > LEASH);
            orders.extend(go(here.iter().copied().filter(stray), post, Walk::Go));
        }
        // Les nouveaux venus rejoignent l'armée.
        let schools = mine.iter().filter(|b| b.rally.is_none() && ARMY.contains(&b.make));
        let buildings: Vec<u32> = schools.map(|b| b.id).collect();
        if !buildings.is_empty() {
            orders.push(Command::Rally { buildings, to: Rally { x: post.0, z: post.1, on: None } });
        }

        let Some(aim) = aim else {
            // Personne à attaquer tant que ses éclaireurs n'ont trouvé personne.
            let Some(rival) = rival else { return orders };
            // À force d'attendre, on y va moins sûr de soi.
            let peace = if omen.is_some() { 0 } else { peace };
            let Some(waited) = w.tick.checked_sub(peace.max(self.since)) else { return orders };
            let enough = ASSAULT.max(self.feared * 6 / 5) * 10 / (10 + (waited / 1200) as i32);
            let enough = if omen.is_some() { LAST } else { enough };
            if threat.is_none() && total(army.iter().copied()) >= enough {
                self.squad = army.iter().map(|u| u.id).collect();
                (self.aim, self.charge, self.since) = (Some(rival.id), false, w.tick);
            }
            return orders;
        };
        orders.extend(self.assault(w, me, aim, home, &away, &foes));
        if self.charge && threat.is_none() {
            let fresh: Vec<&Unit> = here.into_iter().filter(|u| !fights(u) && from(post, u) < CAMP).collect();
            if total(fresh.iter().copied()) >= RELIEF {
                self.squad.extend(fresh.iter().map(|u| u.id));
            }
        }
        orders
    }

    /// Ceux qui sont partis : se regrouper en vue du foyer adverse, puis charger ensemble, ou rentrer.
    fn assault(
        &mut self,
        w: &World,
        me: u8,
        aim: &Building,
        home: (i32, i32),
        squad: &[&Unit],
        foes: &[&Unit],
    ) -> Option<Command> {
        let goal = (aim.x, aim.z);
        // Au front : là où l'on se bat, sinon le plus avancé.
        let front = squad.iter().min_by_key(|u| (!fights(u), length(u.x - goal.0, u.z - goal.1), u.id))?;
        let near = |u: &&Unit| length(u.x - front.x, u.z - front.z) < FRAY;
        let ours = total(squad.iter().copied().filter(near));
        let theirs = total(foes.iter().copied().filter(near));
        let theirs = if theirs > 0 { theirs + walls(w.rumored(me), front.x, front.z) } else { 0 };
        // Chaque retraite rend plus hardi : sans cela, deux armées égales se craindraient sans fin.
        let nerve = self.tries + if aim.make == Make::Wonder { NERVE } else { 0 };
        if theirs * 10 > ours * (11 + 3 * nerve) {
            self.tries += 1;
            (self.aim, self.since, self.feared) = (None, w.tick + REST, theirs);
            return go(squad.iter().copied(), home, Walk::Go);
        }
        let stage = toward(goal, home, STAGE);
        let there = squad.iter().filter(|u| length(u.x - stage.0, u.z - stage.1) < CAMP).count();
        self.charge |= there * 5 >= squad.len() * 4 || w.tick - self.since > PATIENCE;
        let ready = squad.iter().copied().filter(|u| !fights(u));
        go(ready, if self.charge { goal } else { stage }, Walk::March)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mapgen::{Fog, MapSize, Rules, Setup};

    /// L'heure où l'on a le droit d'attaquer.
    const NOON: u32 = 10_000;

    /// Deux foyers, sans brouillard.
    fn field() -> (World, (i32, i32), (i32, i32)) {
        let rules = Rules { fog: Fog::Clear, ..Rules::default() };
        let mut world = World::new(&Setup { rules, ..Setup::new("ASSAUT", MapSize::Small, 2) });
        world.units.retain(|u| !u.kind.soldier());
        world.tick = NOON;
        let at = |w: &World, p: u8| w.buildings.iter().find(|b| b.owner == p).map(|b| (b.x, b.z)).unwrap();
        let (home, goal) = (at(&world, 0), at(&world, 1));
        (world, home, goal)
    }

    fn warriors(w: &mut World, owner: u8, n: usize, at: (i32, i32)) {
        for _ in 0..n {
            let k = w.born(owner, Kind::Warrior, at.0, at.1);
            (w.units[k].x, w.units[k].z) = at;
        }
    }

    /// Où l'armée est envoyée, combien, et comment.
    fn sent(chief: &mut Chief, w: &World) -> Option<(usize, (i32, i32), Walk)> {
        chief.lead(w, 0, NOON).into_iter().find_map(|order| match order {
            Command::Move { units, x, z, how, .. } => Some((units.len(), (x, z), how)),
            _ => None,
        })
    }

    #[test]
    fn they_gather_charge_and_only_come_back_stronger() {
        let (mut w, home, goal) = field();
        let (post, stage) = (toward(home, goal, POST), toward(goal, home, STAGE));
        let mut chief = Chief::default();
        warriors(&mut w, 0, 6, post);
        assert_eq!(sent(&mut chief, &w), None, "six, c'est trop peu");
        warriors(&mut w, 0, 2, post);
        sent(&mut chief, &w);
        assert_eq!(sent(&mut chief, &w), Some((8, stage, Walk::March)), "ils se regroupent d'abord");
        w.units.iter_mut().filter(|u| u.kind.soldier()).for_each(|u| (u.x, u.z) = stage);
        assert_eq!(sent(&mut chief, &w), Some((8, goal, Walk::March)), "puis chargent ensemble");
        // Plus fort qu'eux : ils rentrent, et la même armée ne repart pas de sitôt.
        warriors(&mut w, 1, 12, stage);
        assert_eq!(sent(&mut chief, &w), Some((8, home, Walk::Go)));
        w.units.retain(|u| u.owner == 0);
        w.units.iter_mut().filter(|u| u.kind.soldier()).for_each(|u| (u.x, u.z) = post);
        w.tick += REST + 1;
        sent(&mut chief, &w);
        assert_eq!(sent(&mut chief, &w), None, "ils se souviennent de ce qu'ils ont vu");
        warriors(&mut w, 0, 8, post);
        sent(&mut chief, &w);
        assert_eq!(sent(&mut chief, &w), Some((16, stage, Walk::March)), "deux fois plus nombreux, ils y retournent");
    }

    #[test]
    fn they_defend_together_or_wait_under_their_walls() {
        let (mut w, home, goal) = field();
        let (post, near) = (toward(home, goal, POST), toward(home, goal, 8 * HEX));
        warriors(&mut w, 0, 4, post);
        warriors(&mut w, 1, 1, near);
        assert_eq!(sent(&mut Chief::default(), &w), Some((3, near, Walk::March)), "trois pour un, pas plus");
        warriors(&mut w, 1, 7, near);
        assert_eq!(sent(&mut Chief::default(), &w), Some((4, home, Walk::Go)), "huit, c'est trop : au foyer");
        warriors(&mut w, 0, 8, post);
        assert_eq!(sent(&mut Chief::default(), &w), Some((12, near, Walk::March)), "à douze, tous ensemble");
    }
}
