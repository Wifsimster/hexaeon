//! Les époques : ce que chacune change, et ce qu'il faut pour y passer.
//!
//! L'époque d'un joueur est celle de son foyer. Tout ce qu'il bâtit naît à cette époque ; ce qu'il avait déjà se transforme
//! quand il le demande, et s'arrête le temps des travaux. Tous les chiffres sont ici.

use serde::{Deserialize, Serialize};

use crate::lore::Gift;
use crate::terrain::Biome;
use crate::ties::Boon;
use crate::works::{Form, GOODS, Good, Guard, Kind, Make, Recipe, Stock, stock};
use crate::world::{Building, Event, Unit, World};

pub const AGES: usize = 6;

/// Une époque, en centièmes de ce que vaut l'âge de pierre.
struct Age {
    /// Ce que tiennent les murs.
    walls: i32,
    /// La vitesse à laquelle on y travaille, on y forme, et ce qu'emporte une caravane.
    craft: i32,
    /// La force et la santé de ceux que l'on y forme.
    arms: i32,
    /// Combien on y loge.
    room: i32,
    /// Le bois et la pierre qu'il faut.
    price: i32,
    /// Outils, métal, monnaie et matière de l'époque en plus, pour un bâtiment de soixante matières.
    extra: [i32; 4],
}

const TABLE: [Age; AGES] = [
    Age { walls: 100, craft: 100, arms: 100, room: 100, price: 100, extra: [0, 0, 0, 0] },
    Age { walls: 130, craft: 120, arms: 125, room: 120, price: 115, extra: [4, 2, 0, 5] },
    Age { walls: 170, craft: 145, arms: 155, room: 140, price: 135, extra: [6, 4, 3, 6] },
    Age { walls: 220, craft: 175, arms: 190, room: 170, price: 160, extra: [9, 7, 7, 7] },
    Age { walls: 280, craft: 210, arms: 235, room: 200, price: 190, extra: [12, 10, 12, 8] },
    Age { walls: 350, craft: 250, arms: 290, room: 250, price: 225, extra: [15, 14, 19, 9] },
];

/// Ce qu'il faut au foyer pour entrer dans une époque.
struct Passage {
    /// Nourriture, bois, pierre, outils, métal, monnaie et savoir.
    basics: [i32; 7],
    /// Ce que fait la manufacture de l'époque que l'on quitte.
    staple: i32,
    /// Combien d'autres bâtiments doivent déjà être de l'époque que l'on quitte.
    peers: usize,
    time: u16,
}

const PASSAGES: [Passage; AGES - 1] = [
    Passage { basics: [250, 150, 90, 15, 0, 0, 40], staple: 0, peers: 5, time: 600 },
    Passage { basics: [400, 200, 140, 30, 20, 30, 110], staple: 40, peers: 6, time: 800 },
    Passage { basics: [550, 280, 210, 50, 50, 90, 220], staple: 60, peers: 7, time: 1000 },
    Passage { basics: [750, 360, 270, 75, 80, 190, 370], staple: 70, peers: 8, time: 1200 },
    Passage { basics: [950, 420, 330, 100, 110, 320, 580], staple: 80, peers: 9, time: 1400 },
];

/// Ce que demande le passage vers cette époque.
fn toll(to: u8) -> Stock {
    let Passage { basics, staple, .. } = &PASSAGES[usize::from(to) - 1];
    let kinds = [Good::Food, Good::Wood, Good::Stone, Good::Tools, Good::Metal, Good::Coin, Good::Lore];
    let mut cost = stock([]);
    kinds.into_iter().zip(basics).for_each(|(good, n)| cost[good as usize] = *n);
    if let Some(good) = Good::staple(to - 1) {
        cost[good as usize] = *staple;
    }
    cost
}

/// Le temps que prend la transformation d'un autre bâtiment.
const RENEWAL: u16 = 300;
/// Combien se transforment à la fois quand on a tout demandé.
pub const AT_ONCE: usize = 2;
/// Ce que gagne une récolte posée dans un dépôt, en centièmes, par époque.
const SORTED: i32 = 10;

/// Ce qu'il vaut mieux transformer d'abord : la manufacture, dont tout le reste attend la matière, puis de quoi se battre
/// et de quoi produire.
const FIRST: [Make; 11] = [
    Make::Factory,
    Make::Barracks,
    Make::Camp,
    Make::Field,
    Make::Smelter,
    Make::Workshop,
    Make::Lore,
    Make::Market,
    Make::Tower,
    Make::Store,
    Make::Hut,
];

/// Les travaux d'un bâtiment qui change d'époque.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Rise {
    pub to: u8,
    /// Ce qu'il reste à faire, deux par pas d'ordinaire.
    pub left: u16,
}

/// Ce qui manque à un bâtiment pour changer d'époque.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Wait {
    /// Il est déjà de la dernière époque que l'on connaisse, ou en travaux.
    Latest,
    /// Tant de bâtiments transformés, sur tant.
    Peers(usize, usize),
    Poor,
}

fn age(age: u8) -> &'static Age {
    &TABLE[usize::from(age).min(AGES - 1)]
}

impl Make {
    /// Ce que coûte ce bâtiment, bâti tout neuf à cette époque.
    pub fn price(self, ground: Biome, when: u8) -> Stock {
        let (mut cost, age) = (self.form(ground).cost, age(when));
        let bulk = cost[Good::Wood as usize] + cost[Good::Stone as usize];
        for good in [Good::Wood, Good::Stone] {
            cost[good as usize] = cost[good as usize] * age.price / 100;
        }
        let staple = Good::staple(when).filter(|_| !self.plain());
        for (good, n) in [Some(Good::Tools), Some(Good::Metal), Some(Good::Coin), staple].into_iter().zip(age.extra) {
            if let Some(good) = good {
                cost[good as usize] += n * bulk / 60;
            }
        }
        cost
    }

    /// Le prix d'une remise à neuf complète : la moitié de celui du bâtiment, sans la matière de l'époque.
    pub fn mending(self, ground: Biome, when: u8) -> Stock {
        let worn = |n: i32| n * age(when).price / 100;
        match self {
            Self::Hearth if ground.stony() => stock([(Good::Wood, worn(30)), (Good::Stone, worn(90))]),
            Self::Hearth => stock([(Good::Wood, worn(120))]),
            _ => {
                let price = self.price(ground, when);
                std::array::from_fn(|g| if Good::ALL[g].age() > 0 { 0 } else { price[g] / 2 })
            }
        }
    }

    /// Ce qu'il tient à cette époque, tout neuf.
    pub fn walls(self, when: u8) -> i32 {
        self.plan().hp * age(when).walls / 100
    }

    pub fn room(self, when: u8) -> usize {
        self.plan().room * age(when).room as usize / 100
    }

    /// Les traits que tirent ses guetteurs à cette époque.
    pub fn guard(self, when: u8) -> Option<Guard> {
        self.watch().map(|g| Guard { damage: g.damage * age(when).arms / 100, ..*g })
    }
}

/// De combien on travaille plus vite à cette époque qu'à l'âge de pierre, en centièmes.
pub fn craft(when: u8) -> i32 {
    age(when).craft
}

/// Combien valent ceux que l'on forme à cette époque, en centièmes de ceux de l'âge de pierre.
pub fn arms(when: u8) -> i32 {
    age(when).arms
}

/// Ce que vaut une époque : ses murs, son travail, ses armes et ses logements, en centièmes de l'âge de pierre.
pub fn merits(when: u8) -> [i32; 4] {
    let Age { walls, craft, arms, room, .. } = *age(when);
    [walls, craft, arms, room]
}

/// Ce que gagne une récolte posée dans un dépôt de cette époque, en centièmes.
pub fn sorted(when: u8) -> i32 {
    100 + SORTED * i32::from(when)
}

impl Building {
    pub fn form(&self) -> &'static Form {
        self.make.form(self.ground)
    }

    /// Ce que l'on y fait en ce moment.
    pub fn recipe(&self) -> Option<&'static Recipe> {
        self.make.recipe(self.ground, self.age)
    }

    /// Ses points quand il est neuf.
    pub fn full(&self) -> i32 {
        self.make.walls(self.age)
    }

    /// Fini, et pas en travaux : on peut s'en servir.
    pub fn open(&self) -> bool {
        self.done() && self.rise.is_none()
    }

    /// Le temps d'y transformer quelque chose, compté comme le travail : deux par pas.
    pub fn labor(&self) -> u16 {
        self.recipe().map_or(1, |r| (i32::from(r.time) * 200 / self.brisk(false)) as u16)
    }

    /// Le temps d'y former quelqu'un, compté de même.
    pub fn drill(&self, kind: Kind) -> u16 {
        (i32::from(kind.trade().time) * 200 / self.brisk(true)) as u16
    }

    pub fn guard(&self) -> Option<Guard> {
        let far = if let Some(Boon::Reach(n)) = self.boon() { n } else { 0 };
        self.make.guard(self.age).map(|g| Guard { range: g.range * (100 + far) / 100, ..g })
    }

    /// Le temps que prennent ses travaux jusqu'à cette époque, compté comme le travail.
    fn works(&self, to: u8) -> u16 {
        2 * if self.make == Make::Hearth { PASSAGES[usize::from(to) - 1].time } else { RENEWAL }
    }

    /// Où en sont ses travaux, de zéro à mille.
    pub fn renewed(&self) -> Option<i32> {
        self.rise.map(|r| 1000 - i32::from(r.left) * 1000 / i32::from(self.works(r.to)))
    }

    /// Ce que coûte de passer à cette époque : pour le foyer, le passage ; pour un autre, ce qui le sépare du neuf.
    pub fn ascent(&self, to: u8) -> Stock {
        if self.make == Make::Hearth {
            return toll(to);
        }
        let (now, then) = (self.make.price(self.ground, self.age), self.make.price(self.ground, to));
        std::array::from_fn(|g| (then[g] - now[g]).max(0))
    }
}

impl Unit {
    /// Ses points quand il va bien.
    pub fn full(&self) -> i32 {
        self.kind.trade().hp * arms(self.age) / 100
    }

    pub fn damage(&self) -> i32 {
        self.kind.trade().damage * arms(self.age) / 100
    }
}

impl World {
    /// L'époque de ce joueur : celle de son foyer.
    pub fn age(&self, player: u8) -> u8 {
        self.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth).map_or(0, |b| b.age)
    }

    /// L'époque que prendrait ce bâtiment. Le foyer ouvre la voie, les autres le suivent.
    pub fn next_age(&self, b: &Building) -> Option<u8> {
        let to = if b.make == Make::Hearth { b.age + 1 } else { self.age(b.owner) };
        (b.open() && b.hp > 0 && to > b.age && usize::from(to) < AGES).then_some(to)
    }

    /// Combien de bâtiments sont déjà de l'époque du foyer, et combien il en faut pour la suivante.
    pub fn peers(&self, player: u8) -> (usize, usize) {
        let now = self.age(player);
        let ready = |b: &&Building| b.owner == player && b.make != Make::Hearth && b.done() && b.age >= now;
        let need = PASSAGES.get(usize::from(now)).map_or(0, |p| p.peers);
        (self.buildings.iter().filter(ready).count(), need)
    }

    /// Ses bâtiments d'une époque passée, les plus utiles à transformer d'abord.
    pub fn stale(&self, player: u8) -> Vec<&Building> {
        let old = |b: &&Building| b.owner == player && b.make != Make::Hearth && self.next_age(b).is_some();
        let mut all: Vec<&Building> = self.buildings.iter().filter(old).collect();
        all.sort_by_key(|b| (FIRST.iter().position(|m| *m == b.make), b.id));
        all
    }

    /// Ce bâtiment peut-il changer d'époque tout de suite ?
    pub fn may_rise(&self, b: &Building) -> Result<(u8, Stock), Wait> {
        let to = self.next_age(b).ok_or(Wait::Latest)?;
        if b.make == Make::Hearth {
            let (have, need) = self.peers(b.owner);
            if have < need {
                return Err(Wait::Peers(have, need));
            }
        }
        let cost = b.ascent(to);
        if self.affords(b.owner, &cost) { Ok((to, cost)) } else { Err(Wait::Poor) }
    }

    /// Les travaux commencent, une fois payés.
    pub(crate) fn ascend(&mut self, player: u8, id: u32) {
        let Some((to, cost)) = self.building(id).filter(|b| b.owner == player).and_then(|b| self.may_rise(b).ok()) else {
            return;
        };
        self.pay(player, &cost);
        if let Some(b) = self.building_mut(id) {
            b.rise = Some(Rise { to, left: b.works(to) });
        }
        self.events.push(Event::Rising(id));
    }

    /// Il a demandé que tout suive son foyer.
    pub fn renews(&self, player: u8) -> bool {
        self.renews[usize::from(player)]
    }

    /// Chez qui l'a demandé, les bâtiments suivent le foyer, les plus utiles d'abord, dès que l'on peut payer. Ils s'arrêtent
    /// pendant leurs travaux : le reste du village continue.
    pub(crate) fn follow_up(&mut self) {
        if !self.tick.is_multiple_of(10) {
            return;
        }
        for player in (0..self.renews.len() as u8).filter(|p| self.renews(*p) && !self.out[usize::from(*p)]).collect::<Vec<_>>() {
            let busy = self.buildings.iter().filter(|b| b.owner == player && b.make != Make::Hearth && b.rise.is_some());
            let next = self.stale(player).into_iter().find(|b| self.may_rise(b).is_ok()).map(|b| b.id);
            if let Some(id) = next.filter(|_| busy.count() < AT_ONCE) {
                self.ascend(player, id);
            }
        }
    }

    /// On y renonce, et l'on est remboursé.
    pub(crate) fn renounce(&mut self, player: u8, id: u32) {
        let Some(b) = self.building_mut(id).filter(|b| b.owner == player) else { return };
        let Some(rise) = b.rise.take() else { return };
        let cost = b.ascent(rise.to);
        self.earn(player, &cost);
    }

    /// Les travaux avancent tout seuls, moins vite quand on a faim ou froid.
    pub(crate) fn refit(&mut self) {
        for i in 0..self.buildings.len() {
            let Some(rise) = self.buildings[i].rise.filter(|_| self.buildings[i].hp > 0) else { continue };
            let left = rise.left.saturating_sub(self.haste(self.buildings[i].owner, Gift::Build));
            let b = &mut self.buildings[i];
            if left > 0 {
                b.rise = Some(Rise { left, ..rise });
                continue;
            }
            // Ce qui était abîmé le reste d'autant.
            let was = b.full();
            (b.age, b.rise) = (rise.to, None);
            b.hp = (i64::from(b.hp) * i64::from(b.full()) / i64::from(was)).max(1) as i32;
            let (id, owner, make) = (b.id, b.owner, b.make);
            self.events.push(Event::Risen(id));
            self.outfit(id, owner, make, rise.to);
            if make == Make::Hearth {
                self.events.push(Event::Epoch(owner));
                self.modernize(rise.to);
                self.remember(owner);
            }
        }
    }

    /// Tous ceux que l'on forme dans un tel bâtiment prennent la tenue et les armes de son époque, où qu'ils soient.
    fn outfit(&mut self, house: u32, owner: u8, make: Make, age: u8) {
        for &kind in make.plan().trains {
            let mut count = 0;
            for u in self.units.iter_mut().filter(|u| u.owner == owner && u.kind == kind && u.age < age && u.hp > 0) {
                // Un blessé le reste d'autant.
                let was = u.full();
                u.age = age;
                u.hp = (u.hp * u.full() / was).max(1);
                count += 1;
            }
            if count > 0 {
                self.events.push(Event::Outfitted { house, kind, count });
            }
        }
    }
}

/// Une partie rangée avant le savoir ou les manufactures compte moins de matières : ce qui manque vaut zéro.
pub(crate) mod padded {
    use serde::{Deserialize, Deserializer, Serialize, Serializer};

    use super::{GOODS, Stock};

    fn pad(few: &[i32]) -> Stock {
        std::array::from_fn(|g| few.get(g).copied().unwrap_or(0))
    }

    pub fn serialize<S: Serializer>(stock: &Stock, to: S) -> Result<S::Ok, S::Error> {
        stock.as_slice().serialize(to)
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(from: D) -> Result<Stock, D::Error> {
        Vec::deserialize(from).map(|few: Vec<i32>| pad(&few))
    }

    /// De même pour ce que chacun possède.
    pub mod all {
        use super::*;

        pub fn serialize<S: Serializer>(all: &[Stock], to: S) -> Result<S::Ok, S::Error> {
            to.collect_seq(all.iter().map(|s| s.as_slice()))
        }

        pub fn deserialize<'de, D: Deserializer<'de>>(from: D) -> Result<Vec<Stock>, D::Error> {
            Vec::deserialize(from).map(|all: Vec<Vec<i32>>| all.iter().map(|few| pad(few)).collect())
        }
    }

    const _: () = assert!(GOODS == 17, "une matière de plus : elle vaut zéro dans les parties d'avant, est-ce juste ?");
}
