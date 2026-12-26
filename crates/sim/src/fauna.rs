//! Les bêtes sauvages : elles paissent en petites hardes, fuient ou chargent, et nourrissent qui les chasse.
//!
//! Elles n'ont pas de chemin à trouver : elles vont tout droit, et changent d'avis quand quelque chose les gêne. Tout se
//! tire au sort d'après leur numéro et l'heure, donc pareil sur chaque ordinateur.

use serde::{Deserialize, Serialize};

use crate::grid::HEX;
use crate::labor::Step;
use crate::land::Spot;
use crate::lore::Gift;
use crate::math::{HASH, Rng, around, hash_int, hash_text, length};
use crate::terrain::Biome;
use crate::works::{GATHER, GOODS, Good, Kind, LOAD};
use crate::world::{Event, Target, Task, World};

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub enum Species {
    Hare,
    Aurochs,
    Deer,
    Boar,
    Moose,
    Ibex,
    Lizard,
    Seal,
}

/// Ce qu'est une bête.
pub struct Nature {
    pub hp: i32,
    /// La nourriture que l'on en tire.
    pub meat: i32,
    pub walk: i32,
    pub run: i32,
    /// À cette distance de quelqu'un, elle détale. Zéro : elle ne craint personne, et charge qui la blesse.
    pub shy: i32,
    pub damage: i32,
    pub radius: i32,
    /// Combien elles sont quand rien ne les dérange.
    herd: usize,
}

const CALM: Nature = Nature { hp: 30, meat: 125, walk: 34, run: 140, shy: 3000, damage: 0, radius: 260, herd: 3 };

/// Là où les champs nourrissent bien, le gibier abonde aussi : ailleurs, la viande vaut déjà plus cher. Mesuré avec
/// l'exemple `duels`.
impl Species {
    pub const ALL: [Self; 8] =
        [Self::Hare, Self::Aurochs, Self::Deer, Self::Boar, Self::Moose, Self::Ibex, Self::Lizard, Self::Seal];

    pub fn nature(self) -> &'static Nature {
        match self {
            Self::Hare => &Nature { hp: 10, meat: 100, walk: 40, run: 145, shy: 2400, radius: 140, herd: 4, ..CALM },
            Self::Aurochs => &Nature { hp: 95, meat: 160, walk: 26, run: 128, shy: 0, damage: 10, radius: 420, herd: 2 },
            Self::Deer => &CALM,
            Self::Boar => &Nature { hp: 45, meat: 90, walk: 32, run: 138, shy: 0, damage: 7, radius: 280, herd: 2 },
            Self::Moose => &Nature { hp: 100, meat: 70, walk: 28, run: 140, shy: 2300, radius: 380, herd: 1, ..CALM },
            Self::Ibex => &Nature { hp: 26, meat: 40, run: 165, shy: 3800, radius: 240, herd: 2, ..CALM },
            Self::Lizard => &Nature { hp: 22, meat: 36, walk: 30, run: 128, shy: 1900, radius: 240, herd: 3, ..CALM },
            Self::Seal => &Nature { hp: 40, meat: 90, walk: 18, run: 60, shy: 2000, radius: 300, herd: 2, ..CALM },
        }
    }

    /// Elle rend les coups.
    pub fn fierce(self) -> bool {
        self.nature().damage > 0
    }

    /// Qui vit là, le plus paisible d'abord.
    pub fn of(ground: Biome) -> &'static [Self] {
        match ground {
            Biome::Meadow => &[Self::Hare, Self::Aurochs],
            Biome::Forest => &[Self::Deer, Self::Boar],
            Biome::Marsh => &[Self::Moose, Self::Hare],
            Biome::Mountain => &[Self::Ibex],
            Biome::Volcano => &[Self::Lizard],
            Biome::Coast => &[Self::Seal],
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Mood {
    Graze,
    Walk,
    Flee,
    /// Elle a couru : elle souffle, et l'on peut la rejoindre.
    Spent,
    /// Elle fonce sur cette personne.
    Charge(u32),
    Dead,
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Beast {
    pub id: u32,
    pub species: Species,
    pub x: i32,
    pub z: i32,
    pub hp: i32,
    pub mood: Mood,
    /// Ce qu'il reste à en prendre.
    pub meat: i32,
    herd: u16,
    way: (i32, i32),
    /// Quand elle changera d'idée.
    until: u32,
    cool: u16,
}

impl Beast {
    pub fn dead(&self) -> bool {
        self.mood == Mood::Dead
    }

    pub(crate) fn moves(&self) -> bool {
        matches!(self.mood, Mood::Walk | Mood::Flee | Mood::Charge(_))
    }

    /// Où elle en est entre deux coups, de 0 à 1. `None` : elle n'en a pas porté récemment.
    pub fn blow(&self) -> Option<f32> {
        (self.cool > 0).then(|| 1.0 - f32::from(self.cool) / f32::from(BLOW))
    }

    pub(crate) fn digits(&self) -> [i32; 7] {
        let mood = match self.mood {
            Mood::Graze => 0,
            Mood::Walk => 1,
            Mood::Flee => 2,
            Mood::Spent => 3,
            Mood::Dead => 4,
            Mood::Charge(id) => 5 + id as i32,
        };
        [self.id as i32, self.x, self.z, self.hp, mood, self.meat, self.until as i32]
    }
}

/// Une harde, et le coin où elle revient.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Herd {
    species: Species,
    x: i32,
    z: i32,
    /// Depuis combien de naissances manquées il n'en reste plus une seule.
    gone: u8,
}

#[derive(Clone, Default, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Fauna {
    /// Rangées par identifiant.
    pub beasts: Vec<Beast>,
    herds: Vec<Herd>,
}

impl Fauna {
    /// L'eau les porte ailleurs, et les hardes n'y reviennent plus.
    pub(crate) fn drift(&mut self, to: impl Fn(i32, i32) -> Option<(i32, i32)>) {
        for b in &mut self.beasts {
            if let Some(at) = to(b.x, b.z) {
                ((b.x, b.z), b.way) = (at, at);
            }
        }
        for h in &mut self.herds {
            (h.x, h.z) = to(h.x, h.z).unwrap_or((h.x, h.z));
        }
    }
}

/// Une harde pour tant de cases de terre, à tant de cases l'une de l'autre et des foyers. Peu de bêtes, et chacune nourrit
/// bien : à une pour deux habitants, l'île en grouillait.
const ROOM: usize = 170;
const APART: i32 = 10;
const HOME: i32 = 9;
/// Celle que chacun trouve près de chez soi en arrivant.
const NEAR: std::ops::RangeInclusive<i32> = 5..=7;
/// Jusqu'où elles s'éloignent en paissant, et l'espace qu'il leur faut autour.
const RANGE: i32 = 5 * HEX;
const WILD: i32 = 13 * HEX;
/// Elles lèvent la tête tous les combien de pas.
const WATCH: u32 = 5;
/// Une course, le repos qui suit, et une charge, en pas.
const RUN: u32 = 60;
const BREATH: u32 = 90;
const CHARGE: u32 = 90;
const BLOW: u16 = 30;
/// L'alarme court d'une bête à l'autre jusque-là.
const HERD: i32 = 9 * HEX;
/// Une naissance par harde au plus, tous les tant de pas. Une harde détruite met des minutes à revenir.
const BIRTH: u32 = 1900;
const RETURN: u8 = 4;
/// Ce qu'il reste d'une bête disparaît au bout de tant de pas.
const ROT: u32 = 2400;
/// Ce que l'on porte de viande, et jusqu'où l'on cherche la suite.
pub const MEAT: i32 = 2 * LOAD;
const TRAIL: i32 = 22 * HEX;
/// Un chasseur suit une bête à la trace, même hors de sa vue, tant qu'elle n'est pas plus loin.
const TRACK: i32 = 36 * HEX;
/// À cette distance d'un géant debout, elles détalent.
const QUAKE: i32 = 5 * HEX;
/// Une bête n'est à personne.
pub const NOBODY: u8 = u8::MAX;

impl World {
    pub fn beast(&self, id: u32) -> Option<&Beast> {
        let all = &self.fauna.beasts;
        all.binary_search_by_key(&id, |b| b.id).ok().map(|k| &all[k])
    }

    fn beast_mut(&mut self, id: u32) -> Option<&mut Beast> {
        let all = &mut self.fauna.beasts;
        all.binary_search_by_key(&id, |b| b.id).ok().map(|k| &mut all[k])
    }

    /// Un nombre au hasard, le même partout.
    fn luck(&self, id: u32, salt: i32) -> usize {
        hash_int(hash_int(hash_int(HASH, self.tick as i32), id as i32), salt) as usize >> 3
    }

    /// Peuple l'île : une harde paisible près de chaque foyer, puis d'autres un peu partout.
    pub(crate) fn populate(&mut self) {
        let grid = self.land.grid().clone();
        let mut rng = Rng::new(hash_text(&self.map.setup.seed) ^ 0x5bd1_e995);
        let starts = self.map.starts.clone();
        let walks: Vec<usize> = (0..grid.len()).filter(|&c| self.land.terrain.walkable(c)).collect();
        let mut taken: Vec<usize> = Vec::new();
        for &start in &starts {
            let region = self.region_at(start);
            let ground = self.land.terrain.biome[start];
            let fits = |c: &usize| NEAR.contains(&grid.distance(*c, start)) && self.region_at(*c) == region;
            let ring: Vec<usize> = walks.iter().copied().filter(fits).collect();
            let native = |c: &usize| self.land.terrain.biome[*c] == ground;
            // Sur le sol du pays et à découvert, sinon au moins l'un des deux.
            let best = ring.iter().map(|c| usize::from(native(c)) + 2 * usize::from(self.glade(*c))).max();
            let fits = |c: &usize| Some(usize::from(native(c)) + 2 * usize::from(self.glade(*c))) == best;
            let choice: Vec<usize> = ring.iter().copied().filter(fits).collect();
            if !choice.is_empty() {
                let cell = choice[rng.below(choice.len())];
                taken.push(cell);
                self.herd(Species::of(self.land.terrain.biome[cell])[0], cell);
            }
        }
        let wanted = walks.len() / ROOM;
        for _ in 0..wanted * 12 {
            if taken.len() >= wanted.max(starts.len()) {
                break;
            }
            let cell = walks[rng.below(walks.len())];
            let close = |all: &[usize], far: i32| all.iter().any(|&c| grid.distance(c, cell) < far);
            if close(&taken, APART) || close(&starts, HOME) || !self.glade(cell) {
                continue;
            }
            let kinds = Species::of(self.land.terrain.biome[cell]);
            taken.push(cell);
            self.herd(kinds[rng.below(kinds.len())], cell);
        }
    }

    /// Une clairière : sous les arbres, on ne les verrait pas.
    fn glade(&self, cell: usize) -> bool {
        let forest = &self.land.terrain.forest;
        !forest[cell] && self.land.grid().near(cell).filter(|&c| forest[c]).count() < 2
    }

    fn region_at(&self, cell: usize) -> Option<u32> {
        let (x, z) = self.land.grid().center(cell);
        self.land.region(x, z)
    }

    fn herd(&mut self, species: Species, cell: usize) {
        let (x, z) = self.land.grid().center(cell);
        self.fauna.herds.push(Herd { species, x, z, gone: 0 });
        for k in 0..species.nature().herd {
            self.calve(self.fauna.herds.len() - 1, (x, z), k as i32 * 5);
        }
    }

    /// Une bête de plus dans cette harde, à deux pas d'ici.
    fn calve(&mut self, herd: usize, (x, z): (i32, i32), a: i32) {
        let species = self.fauna.herds[herd].species;
        let spots = (0..24).map(|k| around(x, z, a + k, 900));
        let (x, z) = spots.into_iter().find(|&(x, z)| self.land.free(x, z)).unwrap_or((x, z));
        let id = self.new_id();
        let until = self.tick + 20 + self.luck(id, 1) as u32 % 160;
        let nature = species.nature();
        self.fauna.beasts.push(Beast {
            id,
            species,
            x,
            z,
            hp: nature.hp,
            mood: Mood::Graze,
            meat: nature.meat,
            herd: herd as u16,
            way: (x, z),
            until,
            cool: 0,
        });
    }

    /// Un pas dans la vie des bêtes.
    pub(crate) fn roam(&mut self) {
        let tick = self.tick;
        let mut beasts = std::mem::take(&mut self.fauna.beasts);
        beasts.retain(|b| !b.dead() || b.meat > 0 && tick < b.until);
        let mut blows = Vec::new();
        let peril = self.perils();
        // Même les plus grosses s'écartent d'un géant en marche.
        let giant = self.giant.as_ref().filter(|g| !g.asleep()).map(|g| (g.x, g.z));
        let quakes = |x: i32, z: i32| giant.is_some_and(|(gx, gz)| length(gx - x, gz - z) < QUAKE);
        for b in beasts.iter_mut().filter(|b| !b.dead()) {
            b.cool = b.cool.saturating_sub(1);
            // La mer l'a rattrapée.
            if let Some((x, z)) = self.land.refuge(b.x, b.z) {
                (b.x, b.z, b.way) = (x, z, (x, z));
            }
            // Elles sentent venir la marée et le feu avant tout le monde.
            if (tick + b.id).is_multiple_of(WATCH) && b.mood != Mood::Flee && peril(b.x, b.z) {
                self.bolt(b, (b.x, b.z));
                b.way = self.land.ashore(b.x, b.z).unwrap_or(b.way);
            } else if let Some(from) = giant.filter(|_| b.mood != Mood::Flee && quakes(b.x, b.z)) {
                self.bolt(b, from);
            }
            blows.extend(self.wander(b));
        }
        drop(peril);
        self.fauna.beasts = beasts;
        for (id, by, damage) in blows {
            self.hurt(Target::Unit(id), Some(Target::Beast(by)), damage, 0);
        }
        if tick.is_multiple_of(BIRTH) && tick > 0 {
            (0..self.fauna.herds.len()).for_each(|k| self.renew(k));
        }
    }

    /// Ce que fait cette bête. Rend le coup qu'elle porte, s'il y en a un.
    fn wander(&self, b: &mut Beast) -> Option<(u32, u32, i32)> {
        let (tick, nature) = (self.tick, b.species.nature());
        let over = tick >= b.until;
        // Un œil sur les gens, sauf pour souffler.
        if nature.shy > 0 && (tick + b.id).is_multiple_of(WATCH) && matches!(b.mood, Mood::Graze | Mood::Walk) {
            let away = |x: i32, z: i32| length(x - b.x, z - b.z);
            let near = self.units.iter().map(|u| (away(u.x, u.z), u.x, u.z)).min();
            if let Some((_, x, z)) = near.filter(|n| n.0 < nature.shy) {
                self.bolt(b, (x, z));
            }
        }
        match b.mood {
            Mood::Dead => {}
            Mood::Charge(id) => {
                let foe = self.unit(id).filter(|u| u.hp > 0 && !over);
                let Some(u) = foe else {
                    // Elle s'est défoulée : elle s'en va.
                    let from = self.unit(id).map_or(b.way, |u| (u.x, u.z));
                    self.bolt(b, from);
                    return None;
                };
                b.way = (u.x, u.z);
                if length(u.x - b.x, u.z - b.z) < nature.radius + u.kind.girth() + 200 {
                    if b.cool == 0 {
                        b.cool = BLOW;
                        return Some((id, b.id, nature.damage));
                    }
                } else if !self.pace_on(b, nature.run) {
                    b.until = tick;
                }
            }
            Mood::Flee => {
                if over {
                    (b.mood, b.until) = (Mood::Spent, tick + BREATH);
                } else if !self.pace_on(b, nature.run) {
                    self.veer(b, b.way);
                }
            }
            Mood::Spent | Mood::Graze if !over => {
                if let Some(cell) = self.land.cell(b.x, b.z) {
                    // On a bâti sur elle : elle s'écarte.
                    let (ox, oz) = self.land.repel(cell, b.x, b.z);
                    (b.x, b.z) = (b.x + ox, b.z + oz);
                }
            }
            Mood::Walk if !over => {
                if !self.pace_on(b, nature.walk) {
                    b.until = tick;
                }
            }
            // Brouter encore, ou aller un peu plus loin.
            _ => {
                let luck = self.luck(b.id, 2);
                let home = &self.fauna.herds[usize::from(b.herd)];
                let strayed = length(b.x - home.x, b.z - home.z) > RANGE;
                if luck.is_multiple_of(5) || b.mood == Mood::Walk && !strayed {
                    (b.mood, b.until) = (Mood::Graze, tick + 90 + luck as u32 / 7 % 200);
                } else {
                    let to = around(home.x, home.z, luck as i32 % 24, 600 + (luck / 24) as i32 % (RANGE - 600));
                    let shade = self.land.cell(to.0, to.1).is_none_or(|c| self.land.terrain.forest[c]);
                    (b.mood, b.way, b.until) = (Mood::Walk, if shade { (home.x, home.z) } else { to }, tick + 160);
                }
            }
        }
        None
    }

    /// Un pas vers là où elle va. `false` : arrivée, ou bloquée.
    fn pace_on(&self, b: &mut Beast, speed: i32) -> bool {
        let (dx, dz) = (b.way.0 - b.x, b.way.1 - b.z);
        let far = length(dx, dz);
        if far <= speed {
            return false;
        }
        let next = (b.x + dx * speed / far, b.z + dz * speed / far);
        let step = self.land.slide((b.x, b.z), next, b.way).filter(|to| *to != (b.x, b.z));
        if let Some(to) = step {
            (b.x, b.z) = to;
        }
        step.is_some()
    }

    /// Elle détale loin de cet endroit.
    fn bolt(&self, b: &mut Beast, from: (i32, i32)) {
        (b.mood, b.until) = (Mood::Flee, self.tick + RUN);
        self.veer(b, from);
    }

    /// Le côté le plus dégagé, à l'opposé de ce qu'elle fuit.
    fn veer(&self, b: &mut Beast, from: (i32, i32)) {
        let turn = self.luck(b.id, 3) as i32 % 24;
        let ways = (0..24).map(|a| around(b.x, b.z, a + turn, 7 * HEX));
        let open = ways.filter(|to| self.land.clear((b.x, b.z), *to));
        let far = |to: &(i32, i32)| length(to.0 - from.0, to.1 - from.1);
        let tight = || (0..24).map(|a| around(b.x, b.z, a + turn, 2 * HEX)).filter(|to| self.land.clear((b.x, b.z), *to));
        if let Some(to) = open.max_by_key(far).or_else(|| tight().max_by_key(far)) {
            b.way = to;
        }
    }

    /// La vie reprend : une naissance, un retour, ou un départ vers un coin plus tranquille.
    fn renew(&mut self, k: usize) {
        let Herd { species, x, z, gone } = self.fauna.herds[k].clone();
        let clean = |x: i32, z: i32| self.land.cell(x, z).is_none_or(|c| !self.sooted(c));
        let quiet = |x: i32, z: i32| clean(x, z) && self.buildings.iter().all(|b| length(b.x - x, b.z - z) > WILD * 2 / 3);
        if !quiet(x, z) {
            // Trop près des maisons, ou de leurs fumées : la harde cherche ailleurs, sur le même sol.
            let ground = self.land.ground(x, z);
            let region = self.land.region(x, z);
            let places = (0..48).map(|n| around(x, z, n + self.luck(k as u32, 4) as i32, WILD * (2 + n / 24) / 2));
            let good = |&(x, z): &(i32, i32)| {
                self.land.cell(x, z).is_some_and(|c| self.glade(c))
                    && self.land.free(x, z)
                    && self.land.ground(x, z) == ground
                    && self.land.region(x, z) == region
                    && quiet(x, z)
            };
            if let Some((x, z)) = places.into_iter().find(good) {
                (self.fauna.herds[k].x, self.fauna.herds[k].z) = (x, z);
            }
        }
        let mine = self.fauna.beasts.iter().filter(|b| usize::from(b.herd) == k && !b.dead());
        let mine: Vec<(i32, i32)> = mine.map(|b| (b.x, b.z)).collect();
        let Herd { x, z, .. } = self.fauna.herds[k];
        if self.winter() {
            return;
        }
        match mine.first() {
            Some(&at) if mine.len() < species.nature().herd => self.calve(k, at, self.luck(k as u32, 5) as i32 % 24),
            Some(_) => self.fauna.herds[k].gone = 0,
            None if gone < RETURN => self.fauna.herds[k].gone += 1,
            // D'autres arrivent d'ailleurs, si l'endroit est resté sauvage et que personne ne regarde.
            None => {
                let watched = (0..self.out.len()).any(|p| !self.out[p] && self.sees(p as u8, x, z));
                if !watched && self.land.free(x, z) {
                    self.fauna.herds[k].gone = 0;
                    (0..2).for_each(|n| self.calve(k, (x, z), n * 12));
                }
            }
        }
    }

    /// Une bête prend un coup : elle meurt, charge, ou toute la harde détale.
    pub(crate) fn wound(&mut self, id: u32, by: Option<Target>, damage: i32) {
        let tick = self.tick;
        let from = by.and_then(|by| self.locate(by)).map(|(_, x, z, _)| (x, z));
        let Some(b) = self.beast_mut(id).filter(|b| !b.dead()) else { return };
        b.hp -= damage;
        let (herd, x, z, fierce) = (b.herd, b.x, b.z, b.species.fierce());
        let killed = b.hp <= 0;
        if killed {
            (b.mood, b.until, b.way) = (Mood::Dead, tick + ROT, (x, z));
        }
        self.events.push(if killed { Event::Downed(id) } else { Event::Struck(id) });
        if killed {
            self.felled(by);
        }
        let from = from.unwrap_or((x, z));
        let mut beasts = std::mem::take(&mut self.fauna.beasts);
        for b in beasts.iter_mut().filter(|b| b.herd == herd && !b.dead() && length(b.x - x, b.z - z) < HERD) {
            match (b.mood, by) {
                // Celle que l'on blesse fonce ; les autres s'écartent.
                (Mood::Graze | Mood::Walk | Mood::Spent, Some(Target::Unit(foe))) if fierce && b.id == id => {
                    (b.mood, b.until) = (Mood::Charge(foe), tick + CHARGE);
                }
                (Mood::Graze | Mood::Walk, _) => self.bolt(b, from),
                _ => {}
            }
        }
        self.fauna.beasts = beasts;
    }

    /// Chasser : le combat fait le reste tant que la bête vit. Une fois à terre, on la rapporte, puis on passe à la suivante.
    pub(crate) fn hunt(&mut self, k: usize, id: u32) {
        let u = &self.units[k];
        let held = u.load[Good::Food as usize];
        let kind = u.kind;
        let prey = self.beast(id).filter(|b| b.dead() && b.meat > 0 && kind.hunts()).map(|b| (b.x, b.z));
        if held >= self.game(u.owner) || prey.is_none() && held > 0 {
            if self.deliver(k) == Step::Lost {
                self.abandon(k);
            }
            return;
        }
        let Some((x, z)) = prey else {
            let fierce = self.beast(id).is_some_and(|b| b.species.fierce());
            return match self.next_prey(k, fierce) {
                Some(next) => self.begin(k, Task::Hunt(next)),
                None => self.finish(k),
            };
        };
        let Some(cell) = self.land.cell(x, z) else { return self.finish(k) };
        match self.approach(k, x, z, Spot::Cell(cell as u32), 700) {
            Step::Walking => {}
            Step::Lost => self.abandon(k),
            Step::There => {
                let pace = self.pace(self.units[k].owner);
                let u = &mut self.units[k];
                u.busy = true;
                u.wait += pace;
                // Deux fois plus vite que de cueillir.
                let each = GATHER / LOAD as u16;
                if u.wait >= each {
                    u.wait -= each;
                    if held == 0 {
                        u.load = [0; GOODS];
                    }
                    u.load[Good::Food as usize] += 1;
                    if let Some(b) = self.beast_mut(id) {
                        b.meat -= 1;
                    }
                }
            }
        }
    }

    /// Cette bête vit, on la voit ou l'on en suit la trace, et l'on a encore les mains libres : on la poursuit.
    pub(crate) fn quarry(&self, k: usize, id: u32) -> bool {
        let u = &self.units[k];
        let tracks = |b: &Beast| u.kind == Kind::Hunter && length(b.x - u.x, b.z - u.z) < TRACK;
        let found = |b: &Beast| !b.dead() && (tracks(b) || self.sees(u.owner, b.x, b.z));
        u.load[Good::Food as usize] < self.game(u.owner) && self.beast(id).is_some_and(found)
    }

    /// Ce qu'un chasseur de ce joueur rapporte à chaque fois.
    pub fn game(&self, player: u8) -> i32 {
        self.more(player, Gift::Hunt, MEAT) + self.gift(player, Gift::Load)
    }

    /// Là où revient cette bête, si elle vit et qu'on l'a perdue de vue. Il faut connaître l'endroit.
    pub(crate) fn haunt(&self, k: usize, id: u32) -> Option<(i32, i32)> {
        let (u, b) = (&self.units[k], self.beast(id)?);
        let Herd { x, z, .. } = self.fauna.herds[usize::from(b.herd)];
        let lost = !b.dead() && u.kind == Kind::Hunter && !self.sees(u.owner, b.x, b.z);
        (lost && self.explored(u.owner, x, z)).then_some((x, z))
    }

    /// La suite de la chasse : d'abord ce qui est déjà à terre, puis, pour un chasseur, la bête la plus proche qu'il voit, et
    /// à défaut une harde dont il connaît le coin. Il ne s'en prend aux dangereuses que si on lui en a montré une.
    pub fn next_prey(&self, k: usize, fierce: bool) -> Option<u32> {
        let u = &self.units[k];
        let hunts = u.kind == Kind::Hunter;
        let fair = |b: &&Beast| b.dead() && b.meat > 0 || hunts && !b.dead() && (fierce || !b.species.fierce());
        let region = self.land.region(u.x, u.z);
        let near = self.fauna.beasts.iter().filter(fair).filter_map(|b| {
            let seen = self.sees(u.owner, b.x, b.z);
            let (x, z) = if seen { (b.x, b.z) } else { self.haunt(k, b.id)? };
            let far = length(x - u.x, z - u.z);
            (far < TRAIL && self.land.region(x, z) == region).then_some((!b.dead(), !seen, far, b.id))
        });
        near.min().map(|n| n.3)
    }
}
