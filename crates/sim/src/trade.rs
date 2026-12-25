//! Le commerce : les comptoirs et leurs prix, les routes, et les caravanes qui les suivent.
//!
//! Un marché a une route et deux caravanes au plus. Chacune y charge ce que l'on a de trop, va au bout de la route, l'y
//! vend, et revient avec ce qui manque et le reste en pièces. Plus le bout est loin, mieux il paie.

use serde::{Deserialize, Serialize};

use crate::ages::craft;
use crate::labor::{ARM, Step};
use crate::land::Spot;
use crate::lore::{Creed, Gift};
use crate::mapgen::MapSize;
use crate::math::{HASH, Rng, hash_int, length};
use crate::terrain::{Biome, FAR, Terrain, Water};
use crate::ties::Boon;
use crate::works::{GOODS, Good, Kind, Make, Stock, stock};
use crate::world::{Building, Event, Target, Task, Unit, World};

/// Le plus de caravanes qu'un marché fait marcher.
pub const CARAVANS: usize = 2;
/// Ce qu'une caravane vend à chaque voyage : des matières brutes, ou des objets, bien plus lourds.
const CARGO: [i32; 2] = [40, 15];
/// Le plus qu'elle rapporte. C'est là qu'est le profit : on revient avec plus que l'on n'a emporté.
const HOLD: [i32; 2] = [120, 40];
/// Ce qu'elle laisse toujours dans la réserve de ce qu'elle vend, et de ce que fait la manufacture de l'époque.
const KEEP: [i32; 2] = [150, 30];
const SPARED: i32 = 80;
/// Au-delà, on n'en manque pas : elle rapporte des pièces.
const PLENTY: [i32; 2] = [300, 60];
/// Ce que valent dix unités, en pièces, là où elles ne sont ni rares ni courantes.
const WORTH: Stock = stock([
    (Good::Food, 10),
    (Good::Wood, 10),
    (Good::Stone, 10),
    (Good::Ore, 13),
    (Good::Tools, 30),
    (Good::Metal, 40),
    (Good::Coin, 10),
    (Good::Brick, 25),
    (Good::Cloth, 28),
    (Good::Coal, 12),
    (Good::Steel, 55),
    (Good::Oil, 14),
    (Good::Plastic, 32),
    (Good::Crystal, 16),
    (Good::Prism, 40),
    (Good::Uranium, 22),
]);

/// Le disque qu'occupe un comptoir.
pub const POST_RADIUS: i32 = 1150;
/// Ce qu'un comptoir vend est un peu moins cher chez lui, ce qu'il achète un peu plus, en centièmes ; et chacun a ses
/// habitudes.
const CHEAP: i32 = 96;
const DEAR: i32 = 104;
const HABIT: i32 = 8;
/// Au large, elles vont de bien moins à bien plus : chaque île a les siennes.
const TASTE: i32 = 25;
/// De combien un chargement déplace le prix, et entre quelles bornes.
const SWAY: i32 = 6;
const RATES: (i32, i32) = (50, 160);
/// Tous les combien de pas un prix fait un pas de retour, et la part de l'écart qu'il rattrape.
const HAGGLE: u32 = 200;
const EASE: i32 = 7;
/// Un point de mieux tous les tant : c'est la distance qui fait le profit.
const MILE: i32 = 480;
/// Tant de chemin de plus vaut, pour l'ordinateur, un centième de ce qui lui manque.
const LEAGUE: i32 = 600;
/// Ce que paie un autre joueur, en centièmes.
const PACT: i32 = 100;
/// Le temps de charger ou de décharger, comme on compte le travail : deux par pas.
const HANDLE: u16 = 100;

/// Des marchands qui n'appartiennent à personne. Rien ne peut les chasser.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Post {
    pub x: i32,
    pub z: i32,
    pub ground: Biome,
    /// Ce que vaut ici chaque matière en ce moment, en centièmes de son prix ordinaire.
    pub rates: Stock,
    /// La plus haute époque que l'île ait vue : ce qui commence à y manquer arrive alors d'ailleurs.
    pub age: u8,
    /// Le pas de simulation où ses mercenaires seront de retour, ou l'ont été : voir `hire`.
    pub rest: u32,
    /// Le large : on y vend et l'on y trouve de tout.
    pub sea: bool,
}

/// Là où un marché envoie ses caravanes. Sans rien préciser, elles vendent ce que l'on a de trop et achètent ce qui
/// manque. Vendre des pièces, c'est ne rien vendre ; en acheter, c'est les garder.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Route {
    pub to: Target,
    pub sell: Option<Good>,
    pub buy: Option<Good>,
}

impl Route {
    /// Vers là, sans rien préciser.
    pub fn to(to: Target) -> Self {
        Self { to, sell: None, buy: None }
    }
}

/// Ce que ferait la prochaine caravane : ce qu'elle emporte, ce qu'on lui en donne, et ce qu'elle rapporte.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Deal {
    pub sell: Option<(Good, i32)>,
    pub gain: i32,
    pub buy: Option<(Good, i32)>,
    pub cost: i32,
}

/// Ce que l'on vient acheter : ceci, sinon ce qui manque, mais rien de ce que l'on vient de vendre (un bit par matière). Et la
/// place que l'on a, en caravanes.
#[derive(Clone, Copy)]
struct Aim {
    buy: Option<Good>,
    sold: u32,
    times: i32,
}

/// Le numéro sous lequel un comptoir occupe le sol : aucun bâtiment n'ira jusque-là.
pub(crate) fn ground_id(post: u32) -> u32 {
    u32::MAX - 1 - post
}

/// Ce que valent toutes ces matières, en dixièmes de pièce, là où elles ne sont ni rares ni courantes.
pub(crate) fn value(goods: &Stock) -> i32 {
    goods.iter().zip(&WORTH).map(|(n, w)| n * w).sum()
}

fn heavy(good: Good) -> usize {
    usize::from(good.crafted())
}

/// Ce qu'une caravane vend de cette matière à chaque voyage.
pub fn cargo(good: Good) -> i32 {
    CARGO[heavy(good)]
}

/// Ce que tous les comptoirs finissent par vendre, et depuis quelle époque : sans cela, qui a vidé ses gisements, ou n'en
/// a jamais eu, ne verrait pas les dernières.
const IMPORTS: [(Good, u8); 6] =
    [(Good::Stone, 2), (Good::Metal, 3), (Good::Coal, 3), (Good::Oil, 4), (Good::Crystal, 5), (Good::Uranium, 5)];

/// Ce que l'on trouve au large de toutes les îles.
const EVERY: [Good; 5] = [Good::Food, Good::Wood, Good::Stone, Good::Ore, Good::Tools];

/// Ce qu'un comptoir de ce terrain a de trop.
fn wares(ground: Biome) -> &'static [Good] {
    match ground {
        Biome::Forest => &[Good::Wood],
        Biome::Mountain => &[Good::Stone, Good::Ore],
        Biome::Meadow | Biome::Coast => &[Good::Food],
        Biome::Marsh => &[Good::Wood, Good::Food],
        Biome::Volcano => &[Good::Stone, Good::Tools],
    }
}

/// Venir de loin paie davantage, en centièmes.
fn bonus(far: i32) -> i32 {
    (100 + far / MILE).min(400)
}

impl Post {
    pub(crate) fn new((x, z): (i32, i32), ground: Biome) -> Self {
        Self { x, z, ground, rates: [100; GOODS], age: 0, rest: 0, sea: false }.priced()
    }

    /// Le large de cette île.
    pub(crate) fn offing(luck: u32) -> Self {
        Self { x: luck as i32, z: 0, ground: Biome::Coast, rates: [100; GOODS], age: 0, rest: 0, sea: true }.priced()
    }

    fn priced(self) -> Self {
        Self { rates: Good::ALL.map(|g| self.usual(g)), ..self }
    }

    /// Ce qu'il vend. Il achète tout le reste.
    pub fn wares(&self) -> impl Iterator<Item = Good> + use<> {
        let (own, age) = (if self.sea { &EVERY[..] } else { wares(self.ground) }, self.age);
        let more = IMPORTS.into_iter().filter(move |(good, from)| age >= *from && !own.contains(good));
        own.iter().copied().chain(more.map(|(good, _)| good))
    }

    pub fn sells(&self, good: Good) -> bool {
        self.wares().any(|g| g == good)
    }

    pub fn wants(&self, good: Good) -> bool {
        good.sells() && (self.sea || !self.sells(good))
    }

    /// Le prix vers lequel il revient toujours.
    pub fn usual(&self, good: Good) -> i32 {
        let whim = hash_int(hash_int(hash_int(HASH, self.x), self.z), good as i32) as i32;
        let most = if self.sea { TASTE } else { HABIT };
        let whim = whim.rem_euclid(2 * most + 1) - most;
        match good {
            Good::Coin | Good::Lore => 100,
            _ if self.sea => 100 + whim,
            _ if self.sells(good) => CHEAP + whim,
            _ => DEAR + whim,
        }
    }

    pub fn rate(&self, good: Good) -> i32 {
        self.rates[good as usize]
    }

    /// Ce qu'il donne de tant d'unités, venues de si loin.
    pub fn pays(&self, good: Good, n: i32, far: i32) -> i32 {
        n * WORTH[good as usize] * self.rate(good) / 100 * bonus(far) / 1000
    }

    /// Ce qu'il en demande.
    pub fn asks(&self, good: Good, n: i32) -> i32 {
        (n * WORTH[good as usize] * self.rate(good) + 999) / 1000
    }

    fn sway(&mut self, good: Good, by: i32) {
        let rate = &mut self.rates[good as usize];
        *rate = (*rate + by).clamp(RATES.0, RATES.1);
    }
}

impl Unit {
    /// Le marché pour lequel marche cette caravane, même arrêtée en route.
    pub fn market(&self) -> Option<u32> {
        [Some(self.task), self.habit].into_iter().flatten().find_map(|t| if let Task::Trade(id, _) = t { Some(id) } else { None })
    }
}

impl World {
    /// Ce que ce marché met dans une caravane, au lieu de tant à l'âge de pierre.
    fn lift(&self, market: &Building, n: i32) -> i32 {
        let more = if let Some(Boon::Cargo(more)) = market.boon() { more } else { 0 };
        self.more(market.owner, Gift::Caravan, n * craft(market.age) * (100 + more) / 10_000)
    }

    /// Les caravanes de ce marché.
    pub fn caravans(&self, market: u32) -> usize {
        self.units.iter().filter(|u| u.kind == Kind::Caravan && u.hp > 0 && u.market() == Some(market)).count()
    }

    /// Ce marché peut-il en former une de plus ?
    pub fn hires(&self, market: &Building) -> bool {
        market.queue.len() + self.caravans(market.id) < CARAVANS
    }

    /// La route de ce marché mène-t-elle quelque part en ce moment ? Chez un autre joueur, il faut qu'il le veuille aussi,
    /// sauf entre alliés.
    pub fn open(&self, market: &Building) -> bool {
        match market.route.map(|r| r.to) {
            Some(Target::Post(_)) => true,
            Some(Target::Building(id)) => {
                let back = |b: &Building| b.route.is_some_and(|r| r.to == Target::Building(market.id));
                let agrees = |b: &Building| back(b) || self.allied(b.owner, market.owner);
                self.building(id).is_some_and(|b| b.owner != market.owner && b.done() && b.hp > 0 && agrees(b))
            }
            _ => false,
        }
    }

    /// Ces deux joueurs commercent : leurs soldats laissent passer les caravanes de l'autre.
    pub fn pact(&self, a: u8, b: u8) -> bool {
        let leads = |m: &Building| match m.route.map(|r| r.to) {
            Some(Target::Building(id)) => self.building(id).is_some_and(|to| to.owner == b),
            _ => false,
        };
        self.buildings.iter().any(|m| m.owner == a && leads(m) && self.open(m))
    }

    /// Les marchés des autres qui proposent une route à celui-ci.
    pub fn offers(&self, market: &Building) -> impl Iterator<Item = &Building> {
        let me = (market.id, market.owner);
        self.buildings.iter().filter(move |b| b.owner != me.1 && b.route.is_some_and(|r| r.to == Target::Building(me.0)))
    }

    /// Ce que ferait la prochaine caravane de ce marché. Rien : elle attend d'avoir de quoi.
    pub fn deal(&self, market: &Building) -> Option<Deal> {
        let route = market.route?;
        let to = match route.to {
            Target::Post(k) => {
                let post = self.posts.get(k as usize)?;
                (Some(post), length(post.x - market.x, post.z - market.z), 1)
            }
            Target::Building(id) => (None, self.building(id).map(|b| length(b.x - market.x, b.z - market.z))?, 1),
            _ => return None,
        };
        self.bargain(market, (route.sell, route.buy), to)
    }

    /// L'affaire à faire avec ce comptoir, ou un autre joueur : venu de si loin, avec tant de caravanes à la fois.
    pub(crate) fn bargain(
        &self,
        market: &Building,
        (sell, buy): (Option<Good>, Option<Good>),
        (post, far, times): (Option<&Post>, i32, i32),
    ) -> Option<Deal> {
        let (stock, keep, dues) = (&self.stock[usize::from(market.owner)], self.larder(market.owner), self.dues(market.owner));
        let least = |g: Good| match g.age() {
            0 => KEEP[heavy(g)],
            // Ce dont l'époque ne se sert plus s'en va tout entier.
            _ if !self.useful(market.owner, g) => 0,
            _ => SPARED,
        };
        let spare = |g: Good| stock[g as usize] - least(g).max(keep[g as usize]).max(dues[g as usize]);
        // Un marché plus récent charge davantage.
        let cargo = |g: Good| self.lift(market, cargo(g) * times);
        let sold = |g: &Good| g.sells() && Some(*g) != buy && post.is_none_or(|p| p.wants(*g)) && spare(*g) >= cargo(*g) / 2;
        let sell = match sell {
            Some(good) => Some(good).filter(sold),
            // Ce que l'on a le plus de trop, compté en chargements.
            None => Good::ALL.into_iter().filter(sold).max_by_key(|&g| (spare(g) * 100 / cargo(g), -(g as i32))),
        };
        let sell = sell.map(|g| (g, spare(g).min(cargo(g))));
        let gain = sell.map_or(0, |(g, n)| match post {
            Some(post) => post.pays(g, n, far),
            None => n * WORTH[g as usize] * PACT / 100 * bonus(far) / 1000,
        });
        let gain = self.more(market.owner, Gift::Price, gain);
        let aim = Aim { buy, times, sold: 1 << sell.map_or(Good::Coin as u32, |(g, _)| g as u32) };
        let purse = gain + stock[Good::Coin as usize];
        let buy = post.and_then(|post| self.shop(market, post, aim, (purse, gain, dues[Good::Coin as usize])));
        let cost = post.zip(buy).map_or(0, |(post, (g, n))| post.asks(g, n));
        (sell.is_some() || buy.is_some()).then_some(Deal { sell, gain, buy, cost })
    }

    /// Ce que l'on achèterait à ce comptoir avec tant de pièces, dont celles que l'on vient de gagner et celles à garder.
    fn shop(&self, market: &Building, post: &Post, aim: Aim, (purse, won, aside): (i32, i32, i32)) -> Option<(Good, i32)> {
        let keep = self.larder(market.owner);
        let full = |g: Good| self.filled(market.owner, g, &keep);
        let good = match aim.buy {
            Some(good) => Some(good).filter(|g| post.sells(*g)),
            None => {
                let useful = post.wares().filter(|g| self.useful(market.owner, *g) && aim.sold >> *g as u32 & 1 == 0);
                useful.min_by_key(|&g| (full(g), g)).filter(|&g| full(g) < 100)
            }
        }?;
        // Sans consigne, la moitié du gain va de côté tant que l'on n'a pas de quoi payer la prochaine époque ; mais on
        // mange d'abord.
        let free = aim.buy.is_some() || full(good) < 0;
        let purse = if free { purse } else { purse.min((purse - aside).max(won / 2)) };
        let most = purse * 1000 / (WORTH[good as usize] * post.rate(good));
        Some((good, most.min(self.lift(market, HOLD[heavy(good)] * aim.times)))).filter(|(_, n)| *n > 0)
    }

    /// Ce joueur a de quoi s'en servir : toujours, sauf d'une matière d'une autre époque, ou qu'aucune de ses manufactures
    /// ne prend. L'uranium ne sert qu'à qui n'a pas encore sa Merveille.
    pub fn useful(&self, player: u8, good: Good) -> bool {
        let age = self.age(player);
        if good == Good::Uranium {
            return good.current(age) && self.wonder(player).is_none();
        }
        let takes = |b: &Building| b.make.recipe(b.ground, age).is_some_and(|r| r.takes[good as usize] > 0);
        let mut plants = self.buildings.iter().filter(|b| b.owner == player && b.make == Make::Factory);
        good.current(age) && (good.age() == 0 || good.crafted() || plants.any(takes))
    }

    /// Ce que demandera la prochaine époque de ce joueur, ou sa Merveille. Rien tant qu'il n'apprend pas.
    fn dues(&self, player: u8) -> Stock {
        if self.stock[usize::from(player)][Good::Lore as usize] == 0 {
            return Stock::default();
        }
        let hearth = self.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth);
        hearth.and_then(|b| self.quest(b)).unwrap_or_default()
    }

    /// Un joueur entre dans cette époque : les comptoirs suivent.
    pub(crate) fn modernize(&mut self, age: u8) {
        let was = self.posts.first().map_or(age, |p| p.age);
        self.posts.iter_mut().chain([&mut self.offing]).for_each(|p| p.age = p.age.max(age));
        let new = IMPORTS.into_iter().filter(|(_, from)| was < *from && *from <= age);
        self.events.extend(new.map(|(good, _)| Event::Wares(good)));
    }

    /// Une route de ce marché vers là. Un choix que ce comptoir ne permet pas redevient automatique.
    pub(crate) fn route(&mut self, player: u8, market: u32, route: Option<Route>) {
        let Some(b) = self.building(market).filter(|b| b.owner == player && b.make == Make::Market && b.done()) else { return };
        let (was, mut now) = (b.route.map(|r| r.to), route);
        match route.map(|r| r.to) {
            None => {}
            Some(Target::Post(k)) => {
                let Some(post) = self.posts.get(k as usize).filter(|p| self.explored(player, p.x, p.z)) else { return };
                let route = now.as_mut().expect("une route vers ce comptoir");
                route.sell = route.sell.filter(|g| *g == Good::Coin || post.wants(*g));
                route.buy = route.buy.filter(|g| *g == Good::Coin || post.sells(*g));
            }
            Some(Target::Building(id)) => {
                let there = |b: &&Building| b.owner != player && b.make == Make::Market && b.done() && b.hp > 0;
                let Some(to) = self.building(id).filter(there) else { return };
                if !self.explored(player, to.x, to.z) {
                    return;
                }
                let route = now.as_mut().expect("une route vers ce marché");
                (route.sell, route.buy) = (route.sell.filter(|g| g.sells()), None);
            }
            Some(_) => return,
        }
        if let Some(b) = self.building_mut(market) {
            b.route = now;
        }
        if let Some(Target::Building(to)) = now.map(|r| r.to).filter(|to| Some(*to) != was) {
            self.events.push(Event::Offer { from: market, to });
        }
        // Celles que l'on avait arrêtées repartent.
        for k in 0..self.units.len() {
            let u = &self.units[k];
            if let (Task::Idle, Some(task @ Task::Trade(id, _))) = (u.task, u.habit)
                && id == market
            {
                self.give(k, task, false);
            }
        }
    }

    /// Le marché ouvre : on apprend où sont les comptoirs, une route mène au plus proche que l'on ne sert pas encore, et
    /// la première caravane est prête.
    pub(crate) fn inaugurate(&mut self, i: usize) {
        let owner = self.buildings[i].owner;
        for k in 0..self.posts.len() {
            self.reveal(owner, (self.posts[k].x, self.posts[k].z));
        }
        self.buildings[i].route = self.nearest(&self.buildings[i]);
        self.release(i, Kind::Caravan);
    }

    /// Une route vers le comptoir le plus proche, de préférence un que ce joueur ne sert pas encore.
    fn nearest(&self, market: &Building) -> Option<Route> {
        let far = |p: &Post| length(p.x - market.x, p.z - market.z);
        let all = (0..).zip(&self.posts).map(|(k, p)| (self.served(market, k), far(p), k));
        all.min().map(|(.., k)| Route::to(Target::Post(k)))
    }

    /// Un autre marché du même joueur va déjà à ce comptoir.
    fn served(&self, market: &Building, post: u32) -> bool {
        let mut others = self.buildings.iter().filter(|b| b.owner == market.owner && b.id != market.id);
        others.any(|b| b.route.is_some_and(|r| r.to == Target::Post(post)))
    }

    /// De ceux qu'il connaît, le comptoir qui vend ce qui manque le plus à ce joueur, sans être trop loin. On ne change pas pour si peu.
    pub(crate) fn best(&self, market: &Building) -> Option<Route> {
        let keep = self.larder(market.owner);
        let cost = |(k, post): (u32, &Post)| {
            let useful = post.wares().filter(|g| self.useful(market.owner, *g));
            let lack = useful.map(|g| self.filled(market.owner, g, &keep).min(100)).min().unwrap_or(100);
            let far = length(post.x - market.x, post.z - market.z) / LEAGUE;
            let here = market.route.is_some_and(|r| r.to == Target::Post(k));
            (lack + far + if self.served(market, k) { 50 } else { 0 } - if here { 30 } else { 0 }, k)
        };
        let known = |(_, post): &(u32, &Post)| self.explored(market.owner, post.x, post.z);
        (0..).zip(&self.posts).filter(known).map(cost).min().map(|(_, k)| Route::to(Target::Post(k)))
    }

    /// Ce que ce joueur a de cette matière, en centièmes de ce qu'il lui faut pour être tranquille et changer d'époque,
    /// une fois de quoi vivre mis de côté.
    fn filled(&self, player: u8, good: Good, keep: &Stock) -> i32 {
        let g = good as usize;
        (self.stock[usize::from(player)][g] - keep[g]) * 100 / (PLENTY[heavy(good)] + self.dues(player)[g])
    }

    /// Aller et venir : au marché on décharge puis on charge, au bout de la route on échange.
    pub(crate) fn trade(&mut self, k: usize, market: u32, away: bool) {
        let owner = self.units[k].owner;
        let Some(b) = self.building(market).filter(|b| b.owner == owner && b.done() && b.hp > 0) else {
            return self.orphan(k);
        };
        let to = b.route.map(|r| r.to).filter(|_| self.open(b));
        if (!away || to.is_some()) && self.keep_to_road(k, market, away) {
            return;
        }
        if !away {
            return match self.approach_building(k, market) {
                Step::Walking => {}
                Step::Lost => self.units[k].lost = 0,
                Step::There => self.pack(k, market, to.is_some()),
            };
        }
        let step = match to {
            Some(Target::Post(n)) => {
                let post = &self.posts[n as usize];
                self.approach(k, post.x, post.z, Spot::Building(ground_id(n)), POST_RADIUS + ARM)
            }
            Some(Target::Building(id)) => self.approach_building(k, id),
            _ => Step::Lost,
        };
        match step {
            Step::Walking => {}
            Step::Lost => self.begin(k, Task::Trade(market, false)),
            Step::There if self.handle(k) => {
                match to {
                    Some(Target::Post(n)) => self.barter(k, market, n as usize),
                    Some(Target::Building(id)) => self.exchange(k, id),
                    _ => {}
                }
                self.begin(k, Task::Trade(market, false));
            }
            Step::There => {}
        }
    }

    /// Un moment à charger ou à décharger.
    fn handle(&mut self, k: usize) -> bool {
        let pace = self.pace;
        let u = &mut self.units[k];
        u.busy = u.wait < HANDLE;
        u.wait = (u.wait + pace).min(HANDLE);
        !u.busy
    }

    fn pack(&mut self, k: usize, market: u32, open: bool) {
        let u = &mut self.units[k];
        let (owner, load) = (u.owner, std::mem::take(&mut u.load));
        self.earn(owner, &load);
        self.bring(owner, &load);
        // Rien où aller : elle attend devant son marché.
        if !open || !self.handle(k) {
            return;
        }
        let Some(deal) = self.building(market).and_then(|b| self.deal(b)) else { return };
        let mut load = [0; GOODS];
        if let Some((good, n)) = deal.sell {
            load[good as usize] = n;
        }
        // De quoi payer ce que la vente ne paierait pas.
        load[Good::Coin as usize] = (deal.cost - deal.gain).max(0);
        if self.pay(owner, &load) {
            self.units[k].load = load;
            self.begin(k, Task::Trade(market, true));
        }
    }

    /// Vend tout ce que ce comptoir achète, puis achète ce qu'il a.
    fn barter(&mut self, k: usize, market: u32, n: usize) {
        let Some(b) = self.building(market) else { return };
        let (owner, mut load, mut post) = (b.owner, self.units[k].load, self.posts[n].clone());
        let far = length(post.x - b.x, post.z - b.z);
        let won = self.swap(b, b.route.and_then(|r| r.buy), (&mut post, far, 1), &mut load);
        (self.units[k].load, self.posts[n]) = (load, post);
        self.sold(k, owner, won);
    }

    /// Le marché se fait : ce chargement change, et les prix aussi. Rend les pièces gagnées.
    pub(crate) fn swap(
        &self,
        b: &Building,
        buy: Option<Good>,
        (post, far, times): (&mut Post, i32, i32),
        load: &mut Stock,
    ) -> i32 {
        let (owner, coin) = (b.owner, Good::Coin as usize);
        let (mut won, mut sold) = (0, 0);
        for good in Good::ALL {
            let n = if post.wants(good) { std::mem::take(&mut load[good as usize]) } else { 0 };
            if n > 0 {
                won += post.pays(good, n, far);
                sold |= 1 << good as u32;
                post.sway(good, -(SWAY * n / cargo(good)).max(1));
            }
        }
        let won = self.more(owner, Gift::Price, won);
        load[coin] += won;
        let aside = (self.dues(owner)[coin] - self.stock[usize::from(owner)][coin]).max(0);
        if let Some((good, n)) = self.shop(b, post, Aim { buy, times, sold }, (load[coin], won, aside)) {
            load[coin] -= post.asks(good, n);
            load[good as usize] += n;
            post.sway(good, (SWAY * n / cargo(good)).max(1));
        }
        won
    }

    /// Chez un autre joueur : il garde les marchandises, et l'on repart avec des pièces.
    fn exchange(&mut self, k: usize, there: u32) {
        let (Some(home), Some(b)) = (self.units[k].market().and_then(|id| self.building(id)), self.building(there)) else {
            return;
        };
        let (host, owner, far) = (b.owner, home.owner, length(b.x - home.x, b.z - home.z));
        let mut load = self.units[k].load;
        let purse = std::mem::take(&mut load[Good::Coin as usize]);
        let won = self.more(owner, Gift::Price, value(&load) * PACT / 100 * bonus(far) / 1000);
        self.earn(host, &load);
        self.bring(host, &load);
        self.units[k].load = [0; GOODS];
        self.units[k].load[Good::Coin as usize] = purse + won;
        self.sold(k, owner, won);
    }

    fn sold(&mut self, k: usize, owner: u8, coin: i32) {
        self.note(owner, |tale| tale.traded += coin);
        self.credit(owner, Creed::Trade, coin);
        self.events.push(Event::Traded { unit: self.units[k].id, coin });
    }

    /// Son marché n'est plus là : elle en cherche un autre des siens, sinon elle attend sur place.
    fn orphan(&mut self, k: usize) {
        let u = &self.units[k];
        let (owner, x, z) = (u.owner, u.x, u.z);
        let mine = self.buildings.iter().filter(|b| b.owner == owner && b.make == Make::Market && b.done() && self.hires(b));
        match mine.min_by_key(|b| (length(b.x - x, b.z - z), b.id)).map(|b| b.id) {
            Some(id) => self.begin(k, Task::Trade(id, false)),
            None => self.units[k].goal = None,
        }
    }

    /// Une caravane tombe : la moitié de ce qu'elle portait est à qui l'a tuée. S'ils commerçaient, c'est fini.
    pub(crate) fn loot(&mut self, k: usize, by: Option<Target>) {
        let u = &self.units[k];
        let (from, x, z, load) = (u.owner, u.x, u.z, u.load.map(|n| n / 2));
        let to = match by {
            Some(Target::Unit(id)) => self.unit(id).map(|u| u.owner),
            Some(Target::Building(id)) => self.building(id).map(|b| b.owner),
            _ => None,
        };
        if let Some(to) = to {
            self.earn(to, &load);
            let owners: Vec<(u32, u8)> = self.buildings.iter().map(|b| (b.id, b.owner)).collect();
            let whose = |id: u32| owners.iter().find(|o| o.0 == id).map(|o| o.1);
            for b in self.buildings.iter_mut().filter(|b| b.owner == from || b.owner == to) {
                let other = if b.owner == from { to } else { from };
                if matches!(b.route, Some(Route { to: Target::Building(id), .. }) if whose(id) == Some(other)) {
                    b.route = None;
                }
            }
        }
        self.events.push(Event::Looted { from, to, x, z, load });
    }

    /// Chaque prix revient peu à peu à ce qu'il est d'habitude.
    pub(crate) fn haggle(&mut self) {
        if !self.tick.is_multiple_of(HAGGLE) {
            return;
        }
        for post in self.posts.iter_mut().chain([&mut self.offing]) {
            for good in Good::ALL {
                let gap = post.usual(good) - post.rate(good);
                post.sway(good, gap.signum() * (gap.abs() + EASE - 1) / EASE);
            }
        }
    }
}

/// À quelle part du chemin qui sépare les foyers se trouvent les comptoirs de chacun, du plus proche au plus lointain.
const SHARES: [i32; 3] = [44, 72, 92];
/// En cases : ce qui sépare un comptoir d'un foyer ou d'un autre comptoir.
const APART: i32 = 9;

/// Pose les comptoirs : à chacun les siens, aussi loin de chez lui que ceux des autres, et s'il en reste un, au milieu de
/// tous. On préfère les terrains où il n'y en a pas encore.
pub(crate) fn outposts(
    t: &mut Terrain,
    starts: &[usize],
    fields: &[Vec<i32>],
    gap: i32,
    size: MapSize,
    rng: &mut Rng,
) -> Option<Vec<usize>> {
    let wanted = [3, 5, 8][size as usize];
    // De quoi en faire le tour, à marée haute aussi. Au bord de la mer, la plage descend toujours un peu.
    let flat = |c: usize| {
        let near = t.grid.within(c, 2);
        let shore = t.biome[c] == Biome::Coast;
        let calm = |&j: &usize| t.water[j] == Water::Land && !t.low[j] && t.walkable(j) && t.level[j].abs_diff(t.level[c]) <= 1;
        let round = near[..7].iter().all(|j| calm(j) && (shore || t.level[*j] == t.level[c]));
        near.len() == 19 && round && near[7..].iter().all(|j| calm(j) || shore && t.water[*j] == Water::Ocean)
    };
    let away = |c: usize| starts.iter().all(|&s| t.grid.distance(s, c) > APART);
    let mut spots: Vec<usize> = (0..t.grid.len()).filter(|&c| away(c) && flat(c)).collect();
    let each = (wanted / starts.len()).min(SHARES.len());
    let rounds = SHARES[..each].iter().flat_map(|&share| (0..starts.len()).map(move |p| Some((p, share))));
    let middle = (wanted > each * starts.len()).then_some(None);
    let mut posts: Vec<usize> = Vec::new();
    for wish in rounds.chain(middle).collect::<Vec<_>>() {
        // De combien cette case s'écarte de ce que l'on cherche, en centièmes du chemin entre deux foyers.
        let miss = |c: usize| {
            let mut all: Vec<i32> = fields.iter().map(|f| f[c]).collect();
            match wish {
                Some((p, _)) if all.iter().any(|f| *f < all[p]) => 100,
                Some((p, share)) => (all[p].min(FAR / 100) * 100 / gap - share).abs(),
                None => {
                    all.sort_unstable();
                    (all[all.len() - 1] - all[0]).min(FAR / 100) * 100 / gap
                }
            }
        };
        let ranked: Vec<(i32, usize)> = spots.iter().map(|&c| (miss(c), c)).collect();
        // Le premier de chacun compte le plus : à défaut d'un bon endroit pour tous, on tire une autre île.
        let slacks: &[i32] = if posts.len() < starts.len() { &[4, 8] } else { &[4, 8, 14, 22, 35] };
        let near = slacks.iter().find_map(|slack| {
            let near: Vec<usize> = ranked.iter().filter(|(m, _)| m <= slack).map(|(_, c)| *c).collect();
            (!near.is_empty()).then_some(near)
        })?;
        let known = |c: &usize| posts.iter().chain(starts).any(|&s| t.biome[s] == t.biome[*c]);
        let fresh: Vec<usize> = near.iter().copied().filter(|c| !known(c)).collect();
        let near = if fresh.is_empty() { near } else { fresh };
        let post = near[rng.below(near.len())];
        posts.push(post);
        spots.retain(|&c| t.grid.distance(c, post) > APART);
    }
    for &c in &posts {
        for j in t.grid.within(c, 1) {
            t.forest[j] = false;
        }
    }
    Some(posts)
}
