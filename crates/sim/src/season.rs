//! L'année, la faim et le froid. L'hiver, la prairie et la forêt ne nourrissent plus, et chaque logement brûle du bois.
//! En manquer ralentit le village et l'empêche de grandir ; personne n'en meurt.

use serde::{Deserialize, Serialize};

use crate::lore::Gift;
use crate::temper::Temper;
use crate::terrain::Biome;
use crate::twist::Twist;
use crate::works::{GOODS, Good, LOAD, Make, Stock};
use crate::world::{Building, Task, Unit, World};

/// La belle saison, puis l'hiver, en pas de simulation : cinq minutes, puis deux.
pub const FAIR: u32 = 6000;
pub const WINTER: u32 = 2400;
/// Un long hiver : trois minutes, et les cinquante dernières secondes gèlent tous les champs. Ces deux durées vont
/// ensemble : sans grand froid, seules la prairie et la forêt paieraient. Les changer, c'est relancer `duels`.
pub const LONG: u32 = 3600;
pub const DEEP: u32 = 1000;
/// On voit l'hiver venir de cette distance : quarante-cinq secondes.
pub const NOTICE: u32 = 900;
/// Tous les combien de pas chacun mange, et chaque logement remet du bois.
pub const MEAL: u32 = 200;
pub const LOGS: i32 = 2;
const MINUTE: u32 = 1200;
/// La réserve d'hiver se remplit à partir de ce moment, et se veut complète un peu avant la neige.
const PUT_BY: (u32, u32) = (3000, 400);
/// Du champ au dépôt et retour, à peu près.
pub(crate) const ERRAND: i32 = 80;
/// De quoi répartir les repas au long des dix secondes, au lieu de les servir tous ensemble.
const TURNS: u32 = 37;
/// Ce que l'on gagne se mesure sur la dernière minute, par tranches.
const SLICES: usize = 6;
const SLICE: u32 = MINUTE / SLICES as u32;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Season {
    Spring,
    Summer,
    Autumn,
    Winter,
}

/// Où l'on en est de l'année.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Year {
    pub season: Season,
    /// Depuis le début de l'année, et ce qu'elle dure.
    pub day: u32,
    pub long: u32,
    /// Avant l'hiver ; pendant l'hiver, ou s'il n'y en a pas, avant le printemps.
    pub left: u32,
}

impl Year {
    fn at(tick: u32, winter: u32) -> Self {
        let long = FAIR + winter;
        let day = tick % long;
        let season = match day {
            d if d >= FAIR => Season::Winter,
            d if d >= FAIR * 2 / 3 => Season::Autumn,
            d if d >= FAIR / 3 => Season::Summer,
            _ => Season::Spring,
        };
        Self { season, day, long, left: if day < FAIR { FAIR - day } else { long - day } }
    }

    pub fn winter(&self) -> bool {
        self.season == Season::Winter
    }

    /// L'hiver vient, cette année comme les autres.
    pub fn cold(&self) -> bool {
        self.long > FAIR
    }
}

impl Biome {
    /// L'hiver, plus rien n'y pousse.
    pub fn freezes(self) -> bool {
        matches!(self, Self::Meadow | Self::Forest)
    }

    /// La terre y chauffe les maisons.
    pub fn warm(self) -> bool {
        self == Self::Volcano
    }
}

/// Ce dont chacun a besoin pour vivre : de quoi manger, puis de quoi se chauffer.
pub const NEEDS: [Good; 2] = [Good::Food, Good::Wood];

/// La table et le feu d'un joueur.
#[derive(Clone, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Home {
    /// Ce que l'on n'a pas pu servir. On le rattrape dès qu'il y a de quoi.
    owed: [i32; 2],
    short: [bool; 2],
    /// Ce que l'on a rapporté, par tranches de la dernière minute.
    won: [[i32; SLICES]; 2],
}

impl Home {
    #[cfg(test)]
    pub(crate) fn starving() -> Self {
        Self { short: [true, false], ..Self::default() }
    }

    pub(crate) fn digits(&self) -> impl Iterator<Item = i32> {
        let short = self.short.map(i32::from);
        self.owed.into_iter().chain(short).chain(self.won.into_iter().flatten())
    }
}

impl Unit {
    fn eats(&self) -> bool {
        self.hp > 0 && self.dwells()
    }
}

impl Building {
    /// On y dort, et l'on s'y chauffe l'hiver.
    pub fn heated(&self) -> bool {
        self.done() && self.make.plan().room > 0 && !self.ground.warm()
    }
}

impl World {
    /// Ce que dure l'hiver : tout le reste s'en déduit.
    fn winter_long(&self) -> u32 {
        match self.temper() {
            _ if !self.rules.plays(Twist::Winter) => 0,
            Temper::Long => LONG,
            _ => WINTER,
        }
    }

    pub fn year(&self) -> Year {
        self.year_at(self.tick)
    }

    pub(crate) fn year_at(&self, tick: u32) -> Year {
        Year::at(tick, self.winter_long())
    }

    pub fn season(&self) -> Season {
        self.year().season
    }

    pub fn winter(&self) -> bool {
        self.year().winter()
    }

    /// Le grand froid, à la fin d'un long hiver : plus rien ne pousse, sur aucun terrain.
    pub fn deep(&self) -> u32 {
        if self.temper() == Temper::Long { DEEP } else { 0 }
    }

    /// Combien de temps les champs que ce joueur a sur ce terrain dormiront, de l'hiver qui vient ou de ce qu'il en reste.
    pub fn sleep(&self, player: u8, ground: Biome) -> u32 {
        if self.gift(player, Gift::Frost) > 0 {
            return 0;
        }
        let year = self.year();
        let winter = if year.winter() { year.left } else { year.long - FAIR };
        if ground.freezes() { winter } else { winter.min(self.deep()) }
    }

    /// Ce champ dort jusqu'au printemps.
    pub fn asleep(&self, b: &Building) -> bool {
        let cold = b.ground.freezes() || self.year().left <= self.deep();
        b.make == Make::Field && self.winter() && cold && self.gift(b.owner, Gift::Frost) == 0
    }

    /// Entre deux repas de chacun, ou deux bûches dans chaque logement. Ce qui dure plus longtemps se sert moins souvent.
    pub fn meal(&self, player: u8, good: Good) -> u32 {
        let gift = if good == Good::Wood { Gift::Fire } else { Gift::Meal };
        self.more(player, gift, MEAL as i32) as u32
    }

    /// Il manque de cela depuis un moment.
    pub fn lacks(&self, player: u8, good: Good) -> bool {
        let home = &self.homes[usize::from(player)];
        NEEDS.iter().zip(home.short).any(|(need, short)| *need == good && short)
    }

    /// Affamé ou gelé : on travaille deux fois moins vite, et le village ne grandit plus.
    pub fn weary(&self, player: u8) -> bool {
        self.homes[usize::from(player)].short.contains(&true)
    }

    /// Ce que le village consomme en une minute.
    pub fn needs(&self, player: u8, good: Good) -> i32 {
        let each = match good {
            Good::Food => self.eaters(player),
            Good::Wood if self.winter() => LOGS * self.fires(player),
            _ => return 0,
        };
        each * MINUTE as i32 / self.meal(player, good) as i32
    }

    /// Combien de personnes mangent au village.
    pub fn eaters(&self, player: u8) -> i32 {
        let hungry = self.rules.plays(Twist::Hunger);
        self.units.iter().filter(|u| hungry && u.owner == player && u.eats()).count() as i32
    }

    /// Ce qu'il faut garder pour vivre : une demi-minute de repas, et de quoi passer l'hiver quand il approche.
    /// L'ordinateur ne dépense pas cela, et aucune caravane ne le vend.
    pub(crate) fn larder(&self, player: u8) -> Stock {
        let year = self.year();
        let people = self.eaters(player);
        let winter = if year.winter() { year.left } else { year.long - FAIR } as i32;
        // Ce que rapportent d'ici là les champs, tant qu'ils ne gèlent pas.
        let mine = self.buildings.iter().filter(|b| b.owner == player);
        let fields = mine.filter(|b| b.done() && b.make == Make::Field);
        let grown = fields.map(|b| {
            let time = i32::from(b.labor()) / 2;
            self.staff(b.id) as i32 * LOAD * (winter - self.sleep(player, b.ground) as i32) / (time + ERRAND)
        });
        let served = |good: Good| winter / self.meal(player, good) as i32;
        let food = people * served(Good::Food) - grown.sum::<i32>();
        let wood = self.fires(player) * LOGS * served(Good::Wood);
        // De loin, l'hiver ne presse pas ; pendant, ce qu'il reste à passer suffit.
        let (from, full) = PUT_BY;
        let near = if year.winter() { from - full } else { from.saturating_sub(year.left.max(full)) } as i32;
        let part = |n: i32| n.max(0) * near / (from - full) as i32;
        let mut keep = [0; GOODS];
        keep[Good::Food as usize] = part(food).max(people * 3);
        keep[Good::Wood as usize] = part(wood);
        keep
    }

    /// Combien de logements se chauffent l'hiver.
    pub fn fires(&self, player: u8) -> i32 {
        let hungry = self.rules.plays(Twist::Hunger);
        self.buildings.iter().filter(|b| hungry && b.owner == player && b.heated()).count() as i32
    }

    /// Ce que l'on en a rapporté pendant la dernière minute.
    pub fn gains(&self, player: u8, good: Good) -> i32 {
        let k = NEEDS.iter().position(|g| *g == good);
        k.map_or(0, |k| self.homes[usize::from(player)].won[k].iter().sum())
    }

    /// Compte ce qui vient d'arriver au village.
    pub(crate) fn bring(&mut self, player: u8, load: &Stock) {
        let slice = (self.tick / SLICE) as usize % SLICES;
        let won = &mut self.homes[usize::from(player)].won;
        won.iter_mut().zip(NEEDS).for_each(|(won, need)| won[slice] += load[need as usize]);
    }

    /// La vitesse du travail de ce joueur, pour ce pas.
    pub(crate) fn pace(&self, player: u8) -> u16 {
        if self.weary(player) && self.tick.is_multiple_of(2) { 0 } else { self.pace }
    }

    /// On mange, on se chauffe, et l'on revient aux champs quand l'hiver finit.
    pub(crate) fn live(&mut self) {
        let (tick, winter) = (self.tick, self.winter());
        if tick.is_multiple_of(SLICE) {
            let now = (tick / SLICE) as usize % SLICES;
            self.homes.iter_mut().flat_map(|h| &mut h.won).for_each(|won| won[now] = 0);
        }
        let every: Vec<_> = (0..self.homes.len() as u8).map(|p| NEEDS.map(|need| self.meal(p, need))).collect();
        let hour = |player: u8, k: usize, id: u32| (tick + id * TURNS).is_multiple_of(every[usize::from(player)][k]);
        // Ce qu'il faut servir maintenant, et ce qu'il en faudrait pour tout le monde.
        let hungry = self.rules.plays(Twist::Hunger);
        let mut due = vec![[(0, 0); 2]; self.homes.len()];
        for u in self.units.iter().filter(|u| hungry && u.eats()) {
            let (now, all) = &mut due[usize::from(u.owner)][0];
            (*now, *all) = (*now + i32::from(hour(u.owner, 0, u.id)), *all + 1);
        }
        for b in self.buildings.iter().filter(|b| hungry && winter && b.heated()) {
            let (now, all) = &mut due[usize::from(b.owner)][1];
            (*now, *all) = (*now + LOGS * i32::from(hour(b.owner, 1, b.id)), *all + LOGS);
        }
        for ((home, stock), due) in self.homes.iter_mut().zip(&mut self.stock).zip(due) {
            for (k, (now, all)) in due.into_iter().enumerate() {
                let have = &mut stock[NEEDS[k] as usize];
                let wanted = home.owed[k] + now;
                let served = wanted.min((*have).max(0));
                *have -= served;
                home.owed[k] = (wanted - served).min(all);
                // Un repas sauté par chacun, et c'est la faim ; une fois tous servis, c'est fini.
                home.short[k] = home.owed[k] > 0 && (home.short[k] || home.owed[k] == all);
            }
        }
        if tick > 0 && !winter && Year::at(tick - 1, self.winter_long()).winter() {
            self.thaw(None);
        }
    }

    /// Plus rien ne pousse : on trouve autre chose à faire d'ici au printemps.
    pub(crate) fn rest(&mut self, k: usize) {
        let u = &mut self.units[k];
        let owner = u.owner;
        u.habit = Some(u.task);
        if !u.next.is_empty() {
            return self.finish(k);
        }
        let from = self.land.cell(u.x, u.z);
        let stock = self.stock[usize::from(owner)];
        let mut goods = [Good::Wood, Good::Stone];
        goods.sort_by_key(|g| stock[*g as usize]);
        let node = from.and_then(|from| goods.into_iter().find_map(|g| Some(Task::Gather(self.next_node(owner, g, from)?, g))));
        self.begin(k, node.unwrap_or_default());
    }

    /// C'est le printemps : chacun retourne à ce que la neige avait arrêté. En plein hiver, un seul joueur, dont les champs
    /// ne craignent plus le froid.
    pub(crate) fn thaw(&mut self, sheltered: Option<u8>) {
        for k in 0..self.units.len() {
            let u = &self.units[k];
            let free =
                sheltered.is_none_or(|p| p == u.owner) && u.next.is_empty() && matches!(u.task, Task::Idle | Task::Gather(..));
            let back = match u.habit {
                Some(Task::Work(shop)) => {
                    self.building(shop).is_some_and(|b| b.make == Make::Field && (b.ground.freezes() || self.deep() > 0))
                }
                Some(Task::Gather(_, good)) => good == Good::Food && sheltered.is_none(),
                _ => false,
            };
            if free && back {
                self.finish(k);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_year_turns() {
        let at = |tick: u32| (Year::at(tick, WINTER).season, Year::at(tick, WINTER).left);
        assert_eq!(at(0), (Season::Spring, FAIR));
        assert_eq!(at(FAIR - NOTICE), (Season::Autumn, NOTICE));
        assert_eq!(at(FAIR), (Season::Winter, WINTER));
        assert_eq!(at(FAIR + WINTER), at(0));
        // Un long hiver ne raccourcit pas la belle saison ; sans hiver, l'année s'arrête avec elle.
        assert_eq!(Year::at(FAIR + WINTER, LONG).left, LONG - WINTER);
        assert_eq!((Year::at(FAIR - 1, 0).season, Year::at(FAIR, 0).season), (Season::Autumn, Season::Spring));
        assert!(!Year::at(FAIR, 0).cold() && Year::at(0, WINTER).cold());
    }
}
