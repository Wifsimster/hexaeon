//! L'adversaire que joue l'ordinateur. Il ne triche pas : il donne les mêmes ordres qu'une personne, avec le même
//! stock. Il ne garde presque rien en mémoire : à chaque coup d'œil, il décide d'après ce qu'il voit.

use serde::{Deserialize, Serialize};

use crate::grid::{HEX, STEP_X};
use crate::mapgen::Level;
use crate::math::{HASH, around, hash_int, length};
use crate::season::{FAIR, LOGS, MEAL};
use crate::temper::Temper;
use crate::terrain::Biome;
use crate::works::{GOODS, Good, Kind, LOAD, Make, Stock};
use crate::world::{Building, Command, Target, Task, Unit, Walk, World};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Bot {
    pub player: u8,
    level: Level,
    /// Le nombre d'assauts déjà lancés : chacun est plus gros que le précédent.
    wave: usize,
    /// Le foyer que l'on est en train d'attaquer.
    raid: Option<u32>,
    /// Ceux qui sont partis l'attaquer, et combien ils étaient. Les renforts attendent l'assaut suivant : un par un, ils
    /// se feraient tuer un par un.
    squad: Vec<u32>,
    strong: usize,
}

/// Ce que vaut chaque niveau.
struct Skill {
    /// Entre deux coups d'œil, en pas de simulation.
    every: u32,
    settlers: usize,
    army: usize,
    /// Combien partent au premier assaut, et de combien les suivants grossissent.
    wave: (usize, usize),
    /// Pas d'assaut avant ce pas de simulation.
    peace: u32,
    /// Combien de chantiers à la fois.
    sites: usize,
}

/// Ce qu'il bâtit, dans l'ordre : quoi, combien en tout, et à partir de combien d'habitants.
const WISHES: [(Make, usize, usize); 17] = [
    (Make::Store, 1, 8),
    (Make::Field, 1, 9),
    (Make::Camp, 1, 10),
    (Make::Field, 2, 12),
    (Make::Workshop, 1, 13),
    (Make::Tower, 1, 15),
    (Make::Smelter, 1, 16),
    (Make::Field, 3, 17),
    (Make::Barracks, 1, 18),
    (Make::Store, 2, 20),
    (Make::Tower, 2, 24),
    (Make::Field, 5, 26),
    (Make::Barracks, 2, 30),
    (Make::Smelter, 2, 32),
    (Make::Field, 7, 34),
    (Make::Camp, 2, 36),
    (Make::Tower, 3, 38),
];

/// Un ennemi à cette distance d'un bâtiment fait sonner l'alarme.
const ALARM: i32 = 9 * HEX;
const REACH: i32 = 26 * HEX;
/// Une récolte à cette distance de tout dépôt en mérite un, tant que l'on n'en a pas déjà trop.
const REMOTE: i32 = 11 * HEX;
const STORES: usize = 6;
/// Il remplit sa réserve d'hiver à partir de ce moment, et la veut complète un peu avant la neige.
const PUT_BY: (u32, u32) = (3000, 400);
/// Du champ au dépôt et retour, à peu près.
const ERRAND: i32 = 80;

impl Bot {
    pub fn new(player: u8, level: Level) -> Self {
        Self { player, level, wave: 0, raid: None, squad: Vec::new(), strong: 0 }
    }

    fn skill(&self) -> Skill {
        match self.level {
            Level::Easy => Skill { every: 60, settlers: 15, army: 10, wave: (5, 1), peace: 9600, sites: 1 },
            Level::Normal => Skill { every: 30, settlers: 28, army: 30, wave: (8, 4), peace: 6000, sites: 1 },
            Level::Hard => Skill { every: 14, settlers: 42, army: 70, wave: (10, 6), peace: 4200, sites: 2 },
        }
    }

    pub(crate) fn think(&mut self, w: &World) -> Vec<Command> {
        let skill = self.skill();
        let beat = w.tick + u32::from(self.player) * 7;
        if !beat.is_multiple_of(skill.every) || w.out[self.player as usize] {
            return vec![];
        }
        let mut turn = Turn::new(self.player, w);
        if turn.hearth.is_none() {
            return vec![];
        }
        turn.grow(&skill);
        turn.build(&skill);
        turn.mend();
        turn.flee();
        turn.employ();
        turn.arm(&skill);
        let mut orders = turn.orders;
        orders.extend(self.command_army(w, &skill));
        orders
    }

    /// Défendre d'abord ; sinon attaquer quand on est assez nombreux.
    fn command_army(&mut self, w: &World, skill: &Skill) -> Option<Command> {
        let me = self.player;
        let army: Vec<&Unit> = w.units.iter().filter(|u| u.owner == me && u.kind.soldier()).collect();
        let free = |u: &&&Unit| matches!(u.task, Task::Idle | Task::Go(_));
        let march = |units: Vec<u32>, x: i32, z: i32| {
            (!units.is_empty()).then_some(Command::Move { units, x, z, how: Walk::March, after: false })
        };
        let mine: Vec<&Building> = w.buildings.iter().filter(|b| b.owner == me).collect();
        let foes = w.units.iter().filter(|u| u.owner != me && !w.out[u.owner as usize]);
        let threat = foes.filter_map(|u| {
            let near = mine.iter().map(|b| length(b.x - u.x, b.z - u.z)).min()?;
            (near < ALARM).then_some((near, u.id, u.x, u.z))
        });
        if let Some((.., x, z)) = threat.min() {
            let ready = army.iter().filter(|u| u.task == Task::Idle && u.foe.is_none());
            let near: Vec<u32> = ready.filter(|u| length(u.x - x, u.z - z) < REACH * 2).map(|u| u.id).collect();
            if !near.is_empty() {
                return march(near, x, z);
            }
        }
        let home = mine.iter().find(|b| b.make == Make::Hearth)?;
        let hearth = self.raid.and_then(|id| w.building(id));
        let Some(hearth) = hearth else {
            self.raid = None;
            let wanted = (skill.wave.0 + skill.wave.1 * self.wave).min(skill.army * 4 / 5);
            if w.tick < skill.peace || army.len() < wanted {
                return None;
            }
            let rivals = w.buildings.iter().filter(|b| b.owner != me && b.make == Make::Hearth);
            let target = rivals.min_by_key(|b| (length(b.x - home.x, b.z - home.z), b.id))?;
            self.raid = Some(target.id);
            self.wave += 1;
            self.squad = army.iter().map(|u| u.id).collect();
            self.strong = army.len();
            return march(army.iter().map(|u| u.id).collect(), target.x, target.z);
        };
        // L'assaut a échoué : les survivants rentrent.
        let army: Vec<&Unit> = army.into_iter().filter(|u| self.squad.contains(&u.id)).collect();
        if army.len() * 3 < self.strong {
            self.raid = None;
            let units = army.iter().map(|u| u.id).collect();
            return Some(Command::Move { units, x: home.x, z: home.z, how: Walk::Go, after: false });
        }
        let away = |u: &&&Unit| length(u.x - hearth.x, u.z - hearth.z) > 5 * HEX;
        let idle: Vec<u32> = army.iter().filter(free).filter(away).map(|u| u.id).collect();
        // Ceux qui sont arrivés s'en prennent au foyer.
        let there = |u: &&&Unit| u.task == Task::Idle && u.foe.is_none() && !away(u);
        let there: Vec<u32> = army.iter().filter(there).map(|u| u.id).collect();
        if there.is_empty() {
            return march(idle, hearth.x, hearth.z);
        }
        Some(Command::Use { units: there, on: Target::Building(hearth.id), after: false })
    }
}

/// Ce que l'on garde pour vivre : une demi-minute de repas, et de quoi passer l'hiver quand il approche.
fn store_up(me: u8, w: &World, buildings: &[&Building]) -> Stock {
    let year = w.year();
    let people = w.units.iter().filter(|u| u.owner == me).count() as i32;
    let winter = if year.winter() { year.left } else { year.long - FAIR } as i32;
    // Ce que rapportent d'ici là les champs, tant qu'ils ne gèlent pas.
    let fields = buildings.iter().filter(|b| b.done() && b.make == Make::Field);
    let grown = fields.map(|b| {
        let time = b.form().recipe.as_ref().map_or(1, |r| i32::from(r.time));
        w.staff(b.id) as i32 * LOAD * (winter - w.sleep(b.ground) as i32) / (time + ERRAND)
    });
    let (food, wood) = (people * winter / MEAL as i32 - grown.sum::<i32>(), w.fires(me) * LOGS * winter / MEAL as i32);
    // De loin, l'hiver ne presse pas ; pendant, ce qu'il reste à passer suffit.
    let (from, full) = PUT_BY;
    let near = if year.winter() { from - full } else { from.saturating_sub(year.left.max(full)) } as i32;
    let part = |n: i32| n.max(0) * near / (from - full) as i32;
    let mut keep = [0; GOODS];
    keep[Good::Food as usize] = part(food).max(people * 3);
    keep[Good::Wood as usize] = part(wood);
    keep
}

/// Un coup d'œil sur la partie, et les ordres qui en sortent.
struct Turn<'a> {
    me: u8,
    w: &'a World,
    /// Ce que l'on peut dépenser, une fois mis de côté de quoi vivre.
    stock: Stock,
    keep: Stock,
    settlers: Vec<&'a Unit>,
    buildings: Vec<&'a Building>,
    hearth: Option<&'a Building>,
    orders: Vec<Command>,
}

impl<'a> Turn<'a> {
    fn new(me: u8, w: &'a World) -> Self {
        let buildings: Vec<&Building> = w.buildings.iter().filter(|b| b.owner == me).collect();
        let keep = store_up(me, w, &buildings);
        let stock = std::array::from_fn(|g| w.stock[me as usize][g] - keep[g]);
        Self {
            me,
            w,
            stock,
            keep,
            settlers: w.units.iter().filter(|u| u.owner == me && !u.kind.soldier()).collect(),
            hearth: buildings.iter().copied().find(|b| b.make == Make::Hearth),
            buildings,
            orders: Vec::new(),
        }
    }

    fn have(&self, good: Good) -> i32 {
        self.stock[good as usize]
    }

    /// Met ce prix de côté ; `false` si l'on n'a pas de quoi.
    fn spend(&mut self, cost: &Stock) -> bool {
        let enough = self.stock.iter().zip(cost).all(|(have, need)| have >= need);
        // Même sans avoir de quoi, on garde ce que l'on a pour cet achat.
        for (have, need) in self.stock.iter_mut().zip(cost) {
            *have -= need;
        }
        enough
    }

    fn count(&self, make: Make) -> usize {
        self.buildings.iter().filter(|b| b.make == make).count()
    }

    fn queued(&self) -> usize {
        self.buildings.iter().map(|b| b.queue.len()).sum()
    }

    /// Des bras, tant que l'on peut les loger.
    fn grow(&mut self, skill: &Skill) {
        let Some(hearth) = self.hearth else { return };
        let (here, _, room) = self.w.people(self.me);
        let wanted = self.settlers.len() + hearth.queue.len() < skill.settlers && here + self.queued() < room;
        let cost = Kind::Settler.trade().cost;
        if wanted && hearth.queue.len() < 2 && self.have(Good::Food) >= cost[0] {
            self.spend(&cost);
            self.orders.push(Command::Train { building: hearth.id, kind: Kind::Settler });
        }
    }

    fn build(&mut self, skill: &Skill) {
        let (here, _, room) = self.w.people(self.me);
        let sites: Vec<&Building> = self.buildings.iter().copied().filter(|b| !b.done()).collect();
        let alone = sites.iter().find(|b| !self.settlers.iter().any(|u| u.task == Task::Build(b.id)));
        // Un chantier dont les bâtisseurs sont morts.
        if let Some(site) = alone {
            let units = self.hands(site.x, site.z, 2);
            self.orders.push(Command::Use { units, on: Target::Building(site.id), after: false });
        }
        if sites.len() >= skill.sites {
            return;
        }
        let cap = usize::from(self.w.rules.pop);
        let homes = sites.iter().any(|b| b.make == Make::Hut);
        if !homes && room < cap && here + self.queued() + 3 + room / 12 >= room {
            self.raise(Make::Hut);
            return;
        }
        // La récolte s'est éloignée : un dépôt la rejoint, sinon tout le temps passe en trajets.
        if self.count(Make::Store) < STORES && self.remote().is_some() && self.place(Make::Store).is_some() {
            self.raise(Make::Store);
            return;
        }
        // Quand la réserve déborde, on voit plus grand.
        let rich = [Good::Food, Good::Wood, Good::Stone].iter().all(|&g| self.have(g) > 250);
        let size = self.settlers.len() + if rich { 12 } else { 0 };
        // Là où l'hiver arrête les champs, il en faut plus aux beaux jours.
        let short = self.hearth.is_some_and(|b| b.ground.freezes());
        let most = |make: Make, n: usize| if make == Make::Field && short { n + n / 2 } else { n };
        let wish = WISHES.iter().find(|(make, n, from)| size >= *from && self.count(*make) < most(*make, *n));
        if let Some((make, ..)) = wish {
            let need = make.plan().needs;
            // Ce qu'il faut avoir d'abord, si on l'a perdu.
            let first = need.filter(|n| !self.buildings.iter().any(|b| b.make == *n && b.done()));
            match first {
                Some(n) if self.count(n) > 0 => {}
                Some(n) => self.raise(n),
                None => self.raise(*make),
            }
        }
    }

    /// Les murs abîmés, une fois l'ennemi reparti.
    fn mend(&mut self) {
        let manned = |b: &Building| self.settlers.iter().any(|u| u.task == Task::Mend(b.id));
        let calm = |b: &Building| {
            let foes = self.w.units.iter().filter(|u| u.owner != self.me);
            foes.map(|u| length(u.x - b.x, u.z - b.z)).all(|far| far > ALARM)
        };
        let worst = self.buildings.iter().filter(|b| b.hurt()).min_by_key(|b| (b.hp * 100 / b.make.plan().hp, b.id));
        let afford = |b: &Building| b.repairs(b.make.plan().hp).iter().zip(&self.stock).all(|(need, have)| need <= have);
        if let Some(b) = worst.filter(|b| !manned(b) && calm(b) && afford(b)) {
            let units = self.hands(b.x, b.z, 2);
            self.orders.push(Command::Use { units, on: Target::Building(b.id), after: false });
        }
    }

    /// La mer monte, ou le volcan gronde : on ne reste pas dessous.
    fn flee(&mut self) {
        let Some(hearth) = self.hearth else { return };
        let peril = self.w.perils();
        let caught = self.w.units.iter().filter(|u| u.owner == self.me && peril(u.x, u.z));
        let units: Vec<u32> = caught.map(|u| u.id).collect();
        if !units.is_empty() {
            self.orders.push(Command::Move { units, x: hearth.x, z: hearth.z, how: Walk::Go, after: false });
        }
    }

    fn raise(&mut self, make: Make) {
        // Le prix d'ici ; ailleurs, il change un peu.
        let home = self.hearth.map_or(Biome::Meadow, |b| b.ground);
        if !self.spend(&make.form(home).cost) {
            return;
        }
        if let Some((x, z, turn)) = self.place(make) {
            let units = self.hands(x, z, if make == Make::Hut { 2 } else { 3 });
            self.orders.push(Command::Build { units, make, x, z, turn, after: false });
        }
    }

    /// Les plus proches d'un chantier, en laissant les ateliers tourner.
    fn hands(&self, x: i32, z: i32, n: usize) -> Vec<u32> {
        let busy = |u: &Unit| matches!(u.task, Task::Work(_) | Task::Build(_) | Task::Mend(_));
        let mut near: Vec<_> = self.settlers.iter().map(|u| (busy(u), length(u.x - x, u.z - z), u.id)).collect();
        near.sort_unstable();
        near.into_iter().take(n).map(|(.., id)| id).collect()
    }

    /// Un endroit où bâtir, en tournant autour d'un point.
    fn place(&self, make: Make) -> Option<(i32, i32, u8)> {
        let hearth = self.hearth?;
        let luck = hash_int(hash_int(HASH, self.w.tick as i32), i32::from(self.me));
        let (cx, cz, from) = match make {
            Make::Store => {
                let usual = if self.count(Make::Store) == 0 { Good::Wood } else { Good::Stone };
                let good = self.remote().unwrap_or(usual);
                let (x, z) = self.node(good, (hearth.x, hearth.z), 6 * STEP_X)?;
                (x, z, 1500)
            }
            Make::Tower => {
                let rivals = self.w.buildings.iter().filter(|b| b.owner != self.me && b.make == Make::Hearth);
                let foe = rivals.min_by_key(|b| (length(b.x - hearth.x, b.z - hearth.z), b.id))?;
                let far = length(foe.x - hearth.x, foe.z - hearth.z).max(1);
                let at = |a: i32, b: i32| a + (i64::from(b - a) * 7000 / i64::from(far)) as i32;
                (at(hearth.x, foe.x), at(hearth.z, foe.z), 0)
            }
            _ => (hearth.x, hearth.z, 3300),
        };
        let ring = |(cx, cz): (i32, i32), far: i32| (0..24).map(move |k| around(cx, cz, luck as i32 % 24 + k * 7, far));
        // Rien au pied d'un volcan qui se réveille.
        let fire = self.w.temper() == Temper::Fire;
        let fits = |(x, z): &(i32, i32)| !(fire && self.w.map.foothill(*x, *z)) && self.w.fits(self.me, make, *x, *z).is_ok();
        // Là où l'on gèle, un champ se pose d'abord sur un sol qui nourrit toute l'année, s'il y en a près d'un dépôt.
        let picky = make == Make::Field && hearth.ground.freezes();
        let depots = self.buildings.iter().filter(|b| picky && b.make.depot());
        let hardy = depots.flat_map(|b| (0..7).flat_map(|k| ring((b.x, b.z), 2000 + k * 700)));
        let hardy = hardy.filter(|(x, z)| !self.w.land.ground(*x, *z).freezes()).find(fits);
        let (x, z) = hardy.or_else(|| (0..14).flat_map(|k| ring((cx, cz), from + k * 700)).find(fits))?;
        // Face au foyer, à peu près.
        let face = (0..24).min_by_key(|&a| {
            let (px, pz) = around(x, z, a, HEX);
            (length(hearth.x - px, hearth.z - pz), a)
        });
        let turn = face.unwrap_or(0) * 256 / 24 + (luck >> 8) as i32 % 21 - 10;
        Some((x, z, turn.rem_euclid(256) as u8))
    }

    /// Le milieu de la case la plus proche où l'on trouve ceci, hors de portée des dépôts existants.
    fn node(&self, good: Good, (x, z): (i32, i32), beyond: i32) -> Option<(i32, i32)> {
        let grid = self.w.land.grid();
        let depots: Vec<&&Building> = self.buildings.iter().filter(|b| b.make.depot()).collect();
        let cells =
            (0..grid.len()).filter(|&c| self.w.land.good(c) == Some(good) && !self.w.awash(c)).map(|c| (grid.center(c), c));
        let far = cells.filter(|((cx, cz), _)| depots.iter().all(|d| length(d.x - cx, d.z - cz) > beyond));
        far.min_by_key(|((cx, cz), c)| (length(cx - x, cz - z), *c)).map(|(center, _)| center)
    }

    /// Ce que l'on ne trouve plus qu'à bonne distance de tous ses dépôts.
    fn remote(&self) -> Option<Good> {
        let hearth = self.hearth?;
        let near = |g: Good| self.node(g, (hearth.x, hearth.z), 0);
        let far = |(x, z): (i32, i32)| {
            let depots = self.buildings.iter().filter(|b| b.make.depot());
            depots.map(|b| length(b.x - x, b.z - z)).min().is_some_and(|d| d > REMOTE)
        };
        [Good::Wood, Good::Stone, Good::Ore].into_iter().find(|&g| near(g).is_some_and(far))
    }

    /// Chaque oisif trouve à faire, là où l'on en manque le plus.
    fn employ(&mut self) {
        let mut idle: Vec<&Unit> = self.settlers.iter().copied().filter(|u| u.idle()).collect();
        let mut hands = [0i32; GOODS];
        let farms = |shop: u32| self.w.building(shop).is_some_and(|b| b.make == Make::Field);
        let wins = |u: &Unit| match u.task {
            Task::Gather(_, good) => Some(good as usize),
            Task::Work(shop) if farms(shop) => Some(Good::Food as usize),
            _ => None,
        };
        for g in self.settlers.iter().filter_map(|u| wins(u)) {
            hands[g] += 1;
        }
        // Les ateliers d'abord : sans outils ni métal, pas de guerriers.
        let shops: Vec<&Building> = self.buildings.iter().copied().filter(|b| b.done() && b.make.works()).collect();
        for shop in shops {
            let Some(recipe) = shop.form().recipe.as_ref().filter(|_| !self.w.asleep(shop)) else { continue };
            if self.w.full(self.me, recipe.gives.0) {
                // La réserve est pleine : ses ouvriers ont mieux à faire.
                let staff = self.settlers.iter().filter(|u| u.task == Task::Work(shop.id) && u.carried().is_none());
                idle.extend(staff);
                continue;
            }
            let vacant = shop.form().seats.saturating_sub(self.w.staff(shop.id));
            let gives = recipe.gives.0 as usize;
            let plenty = self.w.stock[self.me as usize][gives] > 150 + self.keep[gives];
            if vacant == 0 || plenty {
                continue;
            }
            let pull = |u: &&&Unit| matches!(u.task, Task::Gather(..)) && u.carried().is_none();
            let from = idle.pop().or_else(|| {
                let spare = (0..GOODS).max_by_key(|&g| hands[g]).filter(|&g| hands[g] > 4)?;
                let from = |u: &&&Unit| matches!(u.task, Task::Gather(_, g) if g as usize == spare);
                self.settlers.iter().filter(pull).find(from).copied()
            });
            if let Some(u) = from {
                self.orders.push(Command::Use { units: vec![u.id], on: Target::Building(shop.id), after: false });
            }
        }
        let forge = self.count(Make::Workshop) > 0;
        // Là où l'on bâtit en pierre, elle prend la place du bois.
        let (wood, stone) = if self.hearth.is_some_and(|b| b.ground.stony()) { (22, 25) } else { (36, 11) };
        let shares: [i32; GOODS] = if forge { [38, wood, stone + 2, 13, 0, 0] } else { [38, wood, stone - 2, 0, 0, 0] };
        let stock: Stock = std::array::from_fn(|g| self.w.stock[self.me as usize][g] - self.keep[g]);
        // Trop de l'un et plus rien de l'autre : quelqu'un change de métier.
        // L'hiver, les baies ne donnent rien.
        let used: Vec<usize> = (0..4).filter(|&g| shares[g] > 0 && !(g == 0 && self.w.winter())).collect();
        let rich = used.iter().copied().filter(|&g| hands[g] > 2).max_by_key(|&g| stock[g]);
        let poor = used.iter().map(|&g| stock[g]).min().unwrap_or(0);
        if let Some(rich) = rich.filter(|&g| stock[g] > 300 && (poor < 100 || stock[g] > 3 * poor))
            && let Some(u) = self.settlers.iter().find(|u| wins(u) == Some(rich) && u.carried().is_none())
            && idle.is_empty()
        {
            idle.push(u);
        }
        for u in idle {
            // Le partage idéal, corrigé par ce que l'on a déjà en réserve.
            let lack = |g: usize| (shares[g] * 1000 / (hands[g] + 1)) * 100 / (100 + stock[g].max(0));
            let mut goods = used.clone();
            goods.sort_by_key(|&g| (-lack(g), g));
            let found = goods.into_iter().find_map(|g| {
                let good = Good::ALL[g];
                let depot = self.buildings.iter().filter(|b| b.make.depot() && b.done());
                let home = depot.min_by_key(|b| (length(b.x - u.x, b.z - u.z), b.id))?;
                let (x, z) = self.node(good, (home.x, home.z), 0)?;
                (length(x - home.x, z - home.z) < REACH).then_some((g, self.w.land.cell(x, z)?))
            });
            if let Some((g, cell)) = found {
                hands[g] += 1;
                self.orders.push(Command::Use { units: vec![u.id], on: Target::Node(cell as u32), after: false });
            }
        }
    }

    /// Des soldats avec ce qui reste.
    fn arm(&mut self, skill: &Skill) {
        let soldiers = self.w.units.iter().filter(|u| u.owner == self.me && u.kind.soldier()).count();
        let (here, _, room) = self.w.people(self.me);
        let mut space = room.saturating_sub(here + self.queued()).min(skill.army.saturating_sub(soldiers));
        for make in [Make::Barracks, Make::Camp] {
            let ready: Vec<u32> =
                self.buildings.iter().filter(|b| b.make == make && b.done() && b.queue.len() < 2).map(|b| b.id).collect();
            for building in ready {
                let kind = make.plan().trains[0];
                let cost = kind.trade().cost;
                if space > 0 && self.stock.iter().zip(&cost).all(|(have, need)| have >= need) {
                    self.spend(&cost);
                    space -= 1;
                    self.orders.push(Command::Train { building, kind });
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mapgen::{MapSize, Setup};

    #[test]
    fn newcomers_wait_for_the_next_assault() {
        let setup = Setup::new("RENFORT", MapSize::Small, 2);
        let mut world = World::new(&setup);
        let home = world.buildings[0].clone();
        for _ in 0..12 {
            world.born(0, Kind::Hunter, home.x, home.z);
        }
        world.tick = 6000;
        let mut bot = Bot::new(0, Level::Normal);
        let skill = bot.skill();
        let Some(Command::Move { units, how: Walk::March, .. }) = bot.command_army(&world, &skill) else {
            panic!("assez nombreux, ils partent")
        };
        assert_eq!(units.len(), 14);
        let late = world.born(0, Kind::Hunter, home.x, home.z);
        let late = world.units[late].id;
        match bot.command_army(&world, &skill) {
            Some(Command::Move { units, .. } | Command::Use { units, .. }) => assert!(!units.contains(&late)),
            other => panic!("{other:?}"),
        }
        // Presque tous sont tombés : ceux qui restent rentrent, et l'on repart plus nombreux.
        world.units.retain(|u| !units[..12].contains(&u.id));
        assert!(matches!(bot.command_army(&world, &skill), Some(Command::Move { how: Walk::Go, .. })));
        assert!(bot.command_army(&world, &skill).is_none());
    }
}
