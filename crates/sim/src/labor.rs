//! Les métiers : récolter, porter, transformer, bâtir, et former les nouveaux venus.

use std::collections::BTreeMap;

use crate::dam::POWER;
use crate::fauna::Beast;
use crate::grid::HEX;
use crate::land::{Spot, UNIT_RADIUS};
use crate::lore::{Creed, Gift};
use crate::math::{around, length};
use crate::terrain::{Deposit, FAR};
use crate::walk::Goal;
use crate::works::{GATHER, GOODS, Good, Kind, LOAD, Make, Stock};
use crate::world::{Building, Event, Target, Task, Walk, World};

/// À cette distance du bord d'un bâtiment, on y travaille.
pub(crate) const ARM: i32 = UNIT_RADIUS + 30;
/// Bousculé d'autant, on travaille encore.
pub(crate) const SLACK: i32 = 300;
/// Du milieu d'un gisement à qui le creuse.
const FACE: i32 = 1300;
/// Au bout de tant d'essais, on renonce.
pub(crate) const TRIES: u8 = 4;
/// Combien de personnes tiennent autour d'une case de forêt, et d'un gisement.
const CREW: [u8; 2] = [3, 5];
/// En cases : jusqu'où l'on cherche seul la suite de son travail.
const SEARCH: i32 = 16;
const NEARBY: i32 = 16 * HEX;
/// Un ouvrier rend un point sur tant à un bâtiment abîmé, tous les dix pas.
const MEND: i32 = 80;
const STROKE: u16 = 20;
/// De combien la cendre fait lever les champs plus vite, en centièmes.
pub(crate) const ASHES: i32 = 50;

#[derive(PartialEq, Eq)]
pub(crate) enum Step {
    Walking,
    There,
    Lost,
}

impl World {
    /// Chacun à sa tâche, le combat d'abord.
    pub(crate) fn toil(&mut self) {
        let shy = self.shy();
        for k in 0..self.units.len() {
            let u = &mut self.units[k];
            u.busy = false;
            u.cool = u.cool.saturating_sub(1);
            if u.hp <= 0 || shy.get(k) == Some(&true) || self.fight(k) {
                continue;
            }
            match self.units[k].task {
                Task::Idle | Task::Hold | Task::Attack(_) => {}
                Task::Go(p) => {
                    if self.approach(k, p.x, p.z, Spot::Cell(p.cell), 0) != Step::Walking {
                        self.finish(k);
                    }
                }
                Task::March(p) => {
                    if self.approach(k, p.x, p.z, Spot::Cell(p.cell), 0) != Step::Walking {
                        self.finish(k);
                    }
                }
                Task::Patrol(p, from) => {
                    if self.approach(k, p.x, p.z, Spot::Cell(p.cell), 0) != Step::Walking {
                        if self.units[k].next.is_empty() {
                            self.begin(k, Task::Patrol(from, p));
                        } else {
                            self.finish(k);
                        }
                    }
                }
                Task::Scout(p) => self.scout(k, p),
                Task::Hunt(id) => self.hunt(k, id),
                Task::Build(site) => self.build(k, site),
                Task::Mend(id) => self.mend(k, id),
                Task::Gather(cell, good) => self.gather(k, cell, good),
                Task::Work(shop) => self.craft(k, shop),
                Task::Trade(market, away) => self.trade(k, market, away),
                Task::Leave(post) => self.go_home(k, post),
                Task::Dig(ruin) => self.dig(k, ruin),
                Task::Soothe => self.soothe(k),
                Task::Haul => {
                    if self.deliver(k) != Step::Walking {
                        self.finish(k);
                    }
                }
            }
        }
    }

    /// Va jusque-là, si l'on n'y est pas déjà. Tant qu'une coulée de lave ferme peut-être le chemin, on attend au lieu de renoncer.
    pub(crate) fn approach(&mut self, k: usize, x: i32, z: i32, spot: Spot, reach: i32) -> Step {
        let molten = !self.land.hot().is_empty();
        let u = &mut self.units[k];
        match u.goal {
            Some(g) if (g.x, g.z, g.spot) == (x, z, spot) => return Step::Walking,
            None if length(u.x - x, u.z - z) <= reach + SLACK => {
                u.lost = 0;
                return Step::There;
            }
            _ => {}
        }
        if u.lost >= TRIES {
            return if molten { Step::Walking } else { Step::Lost };
        }
        u.lost += 1;
        u.goal = Some(Goal::to(x, z, spot, reach));
        Step::Walking
    }

    pub(crate) fn approach_building(&mut self, k: usize, id: u32) -> Step {
        let Some(b) = self.building(id) else { return Step::Lost };
        let (x, z, r) = (b.x, b.z, b.make.plan().radius);
        self.approach(k, x, z, Spot::Building(id), r + ARM)
    }

    /// Le dépôt le plus proche à pied de cette case.
    fn depot(&mut self, owner: u8, cell: usize) -> Option<u32> {
        let mine = |b: &&Building| b.owner == owner && b.make.depot() && b.done();
        let depots: Vec<u32> = self.buildings.iter().filter(mine).map(|b| b.id).collect();
        let tick = self.tick;
        depots.into_iter().min_by_key(|&id| (self.land.cost(Spot::Building(id), cell, tick), id))
    }

    /// Porte au dépôt tout ce que l'on a dans les bras.
    pub(crate) fn deliver(&mut self, k: usize) -> Step {
        let u = &self.units[k];
        let depot = match u.goal.map(|g| g.spot) {
            Some(Spot::Building(id)) if self.building(id).is_some_and(|b| b.make.depot()) => Some(id),
            _ => self.land.cell(u.x, u.z).and_then(|cell| self.depot(self.units[k].owner, cell)),
        };
        let Some(depot) = depot else { return Step::Lost };
        let step = self.approach_building(k, depot);
        if step == Step::There {
            let u = &mut self.units[k];
            let (owner, task, load) = (u.owner, u.task, std::mem::take(&mut u.load));
            // Un dépôt mieux rangé perd moins de ce que l'on y porte. Le savoir, lui, ne se range pas.
            let kept = self.building(depot).map_or(100, Building::keeps);
            let load: Stock = std::array::from_fn(|g| if g == Good::Lore as usize { load[g] } else { load[g] * kept / 100 });
            self.earn(owner, &load);
            self.bring(owner, &load);
            self.note(owner, |tale| tale.gathered += load.iter().sum::<i32>());
            for (good, n) in Good::ALL.into_iter().zip(load).filter(|(_, n)| *n > 0) {
                let creed = match (good, task) {
                    (Good::Wood, _) => Creed::Wood,
                    (good, _) if good.crafted() => Creed::Forge,
                    (Good::Lore, _) => Creed::Lore,
                    (Good::Food, Task::Work(_)) => Creed::Field,
                    (Good::Food, Task::Hunt(_)) => Creed::Hunt,
                    (Good::Food | Good::Coin, _) => continue,
                    _ => Creed::Stone,
                };
                self.credit(owner, creed, n);
            }
        }
        step
    }

    fn gather(&mut self, k: usize, cell: u32, good: Good) {
        let u = &self.units[k];
        let held = u.load[good as usize];
        let there = self.land.good(cell as usize) == Some(good);
        // L'hiver, plus une baie : on rapporte ce que l'on tient, puis on fait autre chose.
        let bare = good == Good::Food && self.winter();
        if held >= LOAD + self.gift(u.owner, Gift::Load) || bare && held > 0 {
            if self.deliver(k) == Step::Lost {
                self.abandon(k);
            }
            return;
        }
        if bare {
            return self.rest(k);
        }
        if !there {
            match self.next_node(u.owner, good, cell as usize) {
                Some(next) => self.units[k].task = Task::Gather(next, good),
                None if held > 0 => {
                    if self.deliver(k) == Step::Lost {
                        self.abandon(k);
                    }
                }
                None => self.finish(k),
            }
            return;
        }
        // Le rocher reviendra avec la marée basse, ou quand la lave aura refroidi : on l'attend à l'abri.
        let (x, z) = self.land.grid().center(cell as usize);
        if self.awash(cell as usize) || self.molten(cell as usize) || self.exposed((x, z), FACE) {
            self.units[k].goal = None;
            return;
        }
        let step = if self.land.terrain.deposit[cell as usize] == Deposit::None {
            // Chacun son arbre.
            let (x, z) = around(x, z, u.id as i32 * 7, 420);
            self.approach(k, x, z, Spot::Cell(cell), 150)
        } else {
            self.approach(k, x, z, Spot::Beside(cell), FACE)
        };
        match step {
            Step::Walking => {}
            Step::Lost => self.abandon(k),
            Step::There => {
                let gift = match good {
                    Good::Wood => Gift::Wood,
                    Good::Food => Gift::Field,
                    _ => Gift::Rock,
                };
                let pace = self.haste(self.units[k].owner, gift);
                let u = &mut self.units[k];
                u.busy = true;
                u.wait += pace;
                let each = 2 * GATHER / LOAD as u16;
                if u.wait >= each {
                    u.wait -= each;
                    if held == 0 {
                        u.load = [0; GOODS];
                    }
                    u.load[good as usize] += 1;
                    if self.land.take(cell as usize) {
                        self.events.push(Event::Spent(cell));
                    }
                }
            }
        }
    }

    /// On n'y arrive pas : on passe à la suite, sans y revenir.
    pub(crate) fn abandon(&mut self, k: usize) {
        self.units[k].habit = None;
        self.finish(k);
    }

    fn crew(&self) -> BTreeMap<u32, u8> {
        let mut crew = BTreeMap::new();
        for u in &self.units {
            if let Task::Gather(cell, _) = u.task {
                *crew.entry(cell).or_default() += 1;
            }
        }
        crew
    }

    fn crowded(&self, cell: u32, crew: &BTreeMap<u32, u8>) -> bool {
        let deposit = self.land.terrain.deposit[cell as usize] != Deposit::None;
        crew.get(&cell).is_some_and(|n| *n >= CREW[usize::from(deposit)])
    }

    /// Ce que ce joueur peut tirer de cette case : le charbon, le pétrole et le cristal attendent leur époque.
    pub fn yields(&self, player: u8, cell: usize) -> Option<Good> {
        self.land.good(cell).filter(|good| good.age() <= self.age(player))
    }

    /// Où continuer la même récolte : près d'ici, et pas trop loin d'un dépôt.
    pub(crate) fn next_node(&mut self, owner: u8, good: Good, from: usize) -> Option<u32> {
        let depot = self.depot(owner, from)?;
        let road = self.land.flow(Spot::Building(depot), self.tick);
        let crew = self.crew();
        let grid = self.land.grid();
        let scalding = self.scalding();
        let cells = (0..grid.len()).filter(|&c| self.land.good(c) == Some(good) && grid.distance(c, from) <= SEARCH);
        let cool = cells.filter(|&c| !scalding(grid.center(c).0, grid.center(c).1));
        let free = cool.filter(|&c| !self.crowded(c as u32, &crew));
        let price = |c: usize| {
            let back = grid.near(c).map(|j| road[j]).min().unwrap_or(FAR).min(road[c]);
            (back < FAR).then_some((10 * grid.distance(c, from) + back / 2, c as u32))
        };
        free.filter_map(price).min().map(|(_, c)| c)
    }

    /// Un atelier, une fonderie ou un champ : aller chercher de quoi, travailler, rapporter.
    fn craft(&mut self, k: usize, shop: u32) {
        let u = &self.units[k];
        let Some(b) = self.building(shop).filter(|b| b.owner == u.owner) else { return self.finish(k) };
        if !b.done() {
            self.units[k].task = Task::Build(shop);
            return;
        }
        let (x, z, make, plan, whole, ground, age) = (b.x, b.z, b.make, b.make.plan(), b.labor(), b.ground, b.age);
        let force = if self.driven(b) { POWER } else { 0 };
        let Some(recipe) = b.recipe() else { return self.finish(k) };
        let ready = u.load.iter().zip(&recipe.takes).all(|(have, need)| have >= need);
        if u.load[recipe.gives.0 as usize] > 0 || !ready {
            match self.deliver(k) {
                Step::Walking => {}
                Step::Lost => self.abandon(k),
                Step::There => {
                    let owner = self.units[k].owner;
                    if !self.full(owner, recipe.gives.0) && self.pay(owner, &recipe.takes) {
                        self.units[k].load = recipe.takes;
                    }
                }
            }
            return;
        }
        if self.asleep(b) {
            return self.rest(k);
        }
        if self.beset(b) || self.land.cell(x, z).is_some_and(|c| self.molten(c)) {
            self.units[k].goal = None;
            return;
        }
        let open = b.open();
        let step = if b.make.solid() {
            self.approach_building(k, shop)
        } else {
            // Chacun son sillon.
            let id = u.id as i32;
            let (px, pz) = around(x, z, id * 8 + id / 3, plan.radius * 11 / 20);
            let cell = self.land.cell(x, z).unwrap_or_default();
            self.approach(k, px, pz, Spot::Cell(cell as u32), 100)
        };
        match step {
            Step::Walking => {}
            Step::Lost => self.abandon(k),
            // On attend à la porte la fin des travaux.
            Step::There if !open => {}
            Step::There => {
                let owner = self.units[k].owner;
                let gift = match make {
                    Make::Field => Gift::Field,
                    Make::Lore => Gift::Study,
                    _ => Gift::Craft,
                };
                let earth = match make {
                    Make::Field => self.earth(x, z) + self.brisk(ground, age, (x, z)),
                    _ => force,
                };
                let pace = self.hasten(owner, self.pace(owner), self.gift(owner, gift) + earth);
                let u = &mut self.units[k];
                u.busy = true;
                u.wait += pace;
                if u.wait >= whole {
                    u.wait = 0;
                    u.load = [0; GOODS];
                    u.load[recipe.gives.0 as usize] = recipe.gives.1;
                }
            }
        }
    }

    fn build(&mut self, k: usize, site: u32) {
        let owner = self.units[k].owner;
        let Some(b) = self.building(site).filter(|b| b.owner == owner && b.hp > 0) else { return self.finish(k) };
        if b.done() {
            let make = b.make;
            return self.settle_in(k, site, make);
        }
        if self.beset(b) {
            self.units[k].goal = None;
            return;
        }
        match self.approach_building(k, site) {
            Step::Walking => {}
            Step::Lost => self.abandon(k),
            Step::There => {
                self.units[k].busy = true;
                self.raise(site);
            }
        }
    }

    /// Chaque coup de marteau rend quelques points et coûte sa part. Sans de quoi le payer, on attend sur place. On ne
    /// répare que ce qui est demandé : aller aussi chez les voisins viderait la réserve sans prévenir. Qui remet debout un
    /// atelier désert y reste travailler.
    fn mend(&mut self, k: usize, id: u32) {
        let owner = self.units[k].owner;
        let Some(b) = self.building(id).filter(|b| b.owner == owner && b.hp > 0) else { return self.finish(k) };
        if !b.hurt() {
            // La lave le brûle encore : on ne le quitte pas.
            if self.licked(b) {
                return;
            }
            let (works, u) = (b.recipe().is_some(), &self.units[k]);
            let free = u.next.is_empty() && !matches!(u.habit, Some(Task::Work(_)));
            if works && free && self.staff(id) == 0 {
                self.units[k].habit = None;
                return self.begin(k, Task::Work(id));
            }
            return self.finish(k);
        }
        if self.beset(b) {
            self.units[k].goal = None;
            return;
        }
        match self.approach_building(k, id) {
            Step::Walking => {}
            Step::Lost => self.abandon(k),
            Step::There => {
                let pace = self.haste(owner, Gift::Build);
                let u = &mut self.units[k];
                u.wait = (u.wait + pace).min(STROKE);
                u.busy = true;
                if u.wait < STROKE {
                    return;
                }
                let Some(b) = self.building(id) else { return };
                let full = b.full();
                let to = (b.hp + full / MEND).min(full);
                let cost = b.repairs(to);
                let paid = self.pay(owner, &cost);
                let u = &mut self.units[k];
                (u.busy, u.wait) = (paid, if paid { 0 } else { STROKE });
                if paid && let Some(b) = self.building_mut(id) {
                    b.hp = to;
                }
            }
        }
    }

    /// Le chantier est fini : ce que ferait à sa place quelqu'un de sensé.
    fn settle_in(&mut self, k: usize, site: u32, make: Make) {
        let u = &self.units[k];
        let (owner, x, z) = (u.owner, u.x, u.z);
        if !u.next.is_empty() {
            return self.finish(k);
        }
        let away = |b: &Building| length(b.x - x, b.z - z);
        let sites = self.buildings.iter().filter(|b| b.owner == owner && !b.done() && away(b) < NEARBY);
        if let Some(b) = sites.min_by_key(|b| (away(b), b.id)) {
            let task = Task::Build(b.id);
            return self.begin(k, task);
        }
        if make.works() && self.vacant(k, site) {
            self.units[k].habit = None;
            return self.begin(k, Task::Work(site));
        }
        if make == Make::Store
            && let Some(from) = self.land.cell(x, z)
        {
            let near = self.land.grid().within(from, 7);
            if let Some((c, good)) = near.into_iter().find_map(|c| Some((c, self.yields(owner, c)?))) {
                let node = self.next_node(owner, good, c).unwrap_or(c as u32);
                self.units[k].habit = None;
                return self.begin(k, Task::Gather(node, good));
            }
        }
        self.finish(k);
    }

    /// Reste-t-il une place pour cette personne, si ce n'est pas déjà la sienne ?
    fn vacant(&self, k: usize, shop: u32) -> bool {
        let (u, job) = (&self.units[k], Some(Task::Work(shop)));
        let seated = usize::from(Some(u.task) == job || u.habit == job);
        self.building(shop).is_some_and(|b| self.staff(shop) - seated < b.form().seats)
    }

    /// Ce que cette personne ferait de cette cible. `None` : seulement s'en approcher.
    fn job(&mut self, k: usize, on: Target) -> Option<Task> {
        let u = &self.units[k];
        let (owner, soldier) = (u.owner, u.kind.soldier());
        if u.kind == Kind::Caravan {
            // Elle ne sait que commercer, pour son marché ou pour un autre où il reste une place.
            let Target::Building(id) = on else { return None };
            let b = self.building(id).filter(|b| b.owner == owner && b.make == Make::Market && b.done())?;
            return (u.market() == Some(id) || self.hires(b)).then_some(Task::Trade(id, false));
        }
        if let Target::Beast(id) = on {
            let known = |b: &&Beast| self.sees(owner, b.x, b.z) || self.haunt(k, id).is_some();
            let b = self.beast(id).filter(|b| b.meat > 0).filter(known)?;
            // Un guerrier ou un cavalier l'abat, mais ne la rapporte pas.
            return if u.kind.hunts() { Some(Task::Hunt(id)) } else { (!b.dead()).then_some(Task::Attack(on)) };
        }
        if on == Target::Giant {
            // On se bat avec lui, ou on le soigne.
            let g = self.meets_giant(owner)?;
            let fit = if soldier { g.fights() } else { g.sore() };
            return fit.then_some(if soldier { Task::Attack(on) } else { Task::Soothe });
        }
        if let Some((whose, ..)) = self.locate(on).filter(|(whose, ..)| *whose != owner) {
            // Chez un allié, on ne fait que venir.
            return (!self.allied(whose, owner)).then_some(Task::Attack(on));
        }
        if soldier {
            return None;
        }
        match on {
            Target::Unit(_) | Target::Beast(_) | Target::Post(_) | Target::Giant => None,
            Target::Ruin(k) => {
                let site = self.ruins.get(k as usize).filter(|site| site.left > 0)?;
                self.explored(owner, site.x, site.z).then_some(Task::Dig(k))
            }
            Target::Node(cell) => {
                let good = self.yields(owner, cell as usize)?;
                let full = self.crowded(cell, &self.crew());
                let node = if full { self.next_node(owner, good, cell as usize) } else { None };
                Some(Task::Gather(node.unwrap_or(cell), good))
            }
            Target::Building(id) => {
                let b = self.building(id)?;
                if !b.done() {
                    Some(Task::Build(id))
                } else if b.hurt() {
                    Some(Task::Mend(id))
                } else if b.make.works() && self.vacant(k, id) {
                    Some(Task::Work(id))
                } else {
                    (b.make.depot() && u.carried().is_some()).then_some(Task::Haul)
                }
            }
        }
    }

    pub(crate) fn employ(&mut self, units: Vec<usize>, on: Target, after: bool) {
        let place = match on {
            Target::Node(cell) if (cell as usize) < self.land.grid().len() => Some(self.land.grid().center(cell as usize)),
            Target::Beast(id) => self.beast(id).map(|b| (b.x, b.z)),
            Target::Post(n) => self.posts.get(n as usize).map(|p| (p.x, p.z)),
            Target::Ruin(k) => self.ruins.get(k as usize).map(|r| (r.x, r.z)),
            Target::Giant => self.giant.as_ref().map(|g| (g.x, g.z)),
            _ => self.locate(on).map(|(_, x, z, _)| (x, z)),
        };
        let Some((x, z)) = place else {
            // Un bâtiment que l'on croyait encore debout : on ira voir, et l'on verra bien.
            let Some(player) = units.first().map(|&k| self.units[k].owner) else { return };
            if let Target::Building(id) = on
                && let Some((x, z)) = self.recall(player, id).map(|b| (b.x, b.z))
            {
                self.send(units, x, z, Walk::March, after);
            }
            return;
        };
        let (mut walkers, mut raiders) = (Vec::new(), Vec::new());
        for k in units {
            match self.job(k, on) {
                // On court après quelqu'un, mais l'on marche sur un village tous ensemble.
                Some(Task::Attack(Target::Building(_))) => raiders.push(k),
                Some(task) => self.give(k, task, after),
                None => walkers.push(k),
            }
        }
        let troops = self.muster(&raiders, Walk::March, after);
        raiders.into_iter().for_each(|k| self.give(k, Task::Attack(on), after));
        troops.iter().for_each(|troop| self.enroll(troop));
        self.send(walkers, x, z, Walk::Go, after);
    }

    /// Les nouveaux venus. Sans logement libre, on attend pour commencer ; affamé ou gelé, on s'arrête.
    pub(crate) fn produce(&mut self) {
        for i in 0..self.buildings.len() {
            let b = &self.buildings[i];
            // Même affamé, on équipe une caravane : c'est elle qui rapporte à manger. Et elle ne loge pas au village.
            let ready = |kind: &&Kind| b.open() && b.hp > 0 && (**kind == Kind::Caravan || !self.weary(b.owner));
            let Some(&kind) = b.queue.first().filter(ready) else { continue };
            if b.made == 0 && kind != Kind::Caravan {
                let (here, coming, room) = self.people(b.owner);
                if here + coming >= room {
                    continue;
                }
            }
            let pace = self.hasten(b.owner, self.pace, self.gift(b.owner, Gift::Drill));
            let b = &mut self.buildings[i];
            b.made += pace;
            if b.made >= b.drill(kind) {
                b.made = 0;
                b.queue.remove(0);
                self.release(i, kind);
            }
        }
    }

    /// Sort du bâtiment, du côté où l'on doit aller.
    pub(crate) fn release(&mut self, i: usize, kind: Kind) {
        let b = &self.buildings[i];
        let (market, owner, rally, r) = (b.id, b.owner, b.rally, b.make.plan().radius + ARM + 10);
        let exit = |a: i32| around(b.x, b.z, a, r);
        let front = i32::from(b.turn) * 24 / 256;
        let ahead = rally.and_then(|to| {
            (0..24).min_by_key(|&a| {
                let (x, z) = exit(a);
                (length(to.x - x, to.z - z), a)
            })
        });
        let ahead = ahead.unwrap_or(front);
        let sides = (0..24).map(|k| ahead + if k % 2 == 0 { k / 2 } else { -(k + 1) / 2 });
        let (x, z) = sides.map(exit).find(|&(x, z)| self.land.free(x, z)).unwrap_or((b.x, b.z));
        let (age, ground) = (b.age, b.ground);
        let k = self.born(owner, kind, x, z);
        let u = &mut self.units[k];
        (u.age, u.ground) = (age, ground);
        u.hp = u.full();
        self.events.push(Event::Trained(self.units[k].id));
        if kind == Kind::Caravan {
            return self.begin(k, Task::Trade(market, false));
        }
        self.credit(owner, Creed::Kin, 1);
        self.note(owner, |tale| *(if kind.soldier() { &mut tale.soldiers } else { &mut tale.settlers }) += 1);
        let Some(to) = rally else { return };
        let on = to.on.filter(|on| match on {
            Target::Node(cell) => self.yields(owner, *cell as usize).is_some(),
            Target::Ruin(k) => self.ruins.get(*k as usize).is_some_and(|site| site.left > 0),
            _ => self.locate(*on).is_some(),
        });
        match on {
            Some(on) => self.employ(vec![k], on, false),
            None => self.send(vec![k], to.x, to.z, Walk::Go, false),
        }
    }
}
