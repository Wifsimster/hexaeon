//! La terre garde la trace de ce que l'on y fait : les champs et les maisons la soignent, les fumées de l'industrie la
//! salissent, et la dernière époque la répare. Personne n'y touche, elle change d'elle-même. Tous les chiffres sont ici.

use crate::giant::{DREAM, GIRTH};
use crate::grid::HEX;
use crate::labor::ASHES;
use crate::math::length;
use crate::terrain::Water;
use crate::twist::Twist;
use crate::wind::{Breath, drift};
use crate::works::Make;
use crate::world::{Building, Event, World};

/// De la terre la plus sale à la mieux soignée ; zéro, personne n'y a encore touché.
pub const DEEPEST: i32 = 100;
/// À partir de là, elle est soignée ; sous son opposé, elle est salie.
pub const TENDED: i32 = 30;
/// Jusqu'où porte un bâtiment, compté de ses murs.
const REACH: i32 = 9 * HEX / 2;
/// On fait le tour des cases en autant de pas : la terre change en trois ou quatre minutes, et la nature la reprend
/// deux fois plus lentement.
const ROUND: u32 = 80;
const TURN: i32 = 2;
/// Ce que rend un champ de plus sur une terre soignée, et de moins sur une terre salie, en centièmes.
pub const RICH: i32 = 10;
pub const POOR: i32 = 30;

/// Ce que l'on voit d'une terre au premier coup d'œil.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Soil {
    Sooted,
    Wild,
    Tended,
}

impl Soil {
    pub fn of(value: i32) -> Self {
        match value {
            v if v >= TENDED => Self::Tended,
            v if v <= -TENDED => Self::Sooted,
            _ => Self::Wild,
        }
    }

    /// Ce qu'un champ y gagne, en centièmes.
    pub fn yields(self) -> i32 {
        match self {
            Self::Sooted => -POOR,
            Self::Wild => 0,
            Self::Tended => RICH,
        }
    }
}

impl Make {
    /// Ce qu'il fait à la terre autour de lui, au pied de ses murs, à cette époque. Négatif : il la salit.
    pub fn marks(self, when: u8) -> i32 {
        match (self, when) {
            // Aux étoiles, plus rien ne fume, et tout répare.
            (Self::Field | Self::Hearth, 5) => 120,
            (_, 5) => 80,
            (Self::Smelter | Self::Factory, 3) => -200,
            (Self::Workshop, 3) => -90,
            // L'atome fume moins.
            (Self::Smelter | Self::Factory, 4) => -120,
            (Self::Workshop, 4) => -50,
            (Self::Field, _) => 60,
            (Self::Hearth, _) => 80,
            (Self::Hut, _) => 40,
            _ => 0,
        }
    }

    /// Jusqu'où le vent en emporte la fumée.
    pub fn smoke(self) -> i32 {
        2 * (self.plan().radius + REACH)
    }
}

/// Ce qu'un bâtiment fait à la terre d'alentour.
struct Mark {
    x: i32,
    z: i32,
    radius: i32,
    by: i32,
}

impl Mark {
    /// De moins en moins, à mesure que l'on s'éloigne de ses murs. Ce qui salit est une fumée : ce vent la couche.
    fn at(&self, x: i32, z: i32, wind: Option<Breath>) -> i32 {
        let far = self.radius + REACH;
        let (dx, dz) = (x - self.x, z - self.z);
        let wind = wind.filter(|_| self.by < 0);
        let most = if wind.is_some() { 2 * far } else { far };
        if dx.abs() >= most || dz.abs() >= most {
            return 0;
        }
        let away = wind.map_or_else(|| length(dx, dz), |wind| drift((dx, dz), wind));
        self.by * (far - away.clamp(self.radius, far)) / REACH
    }
}

impl World {
    /// Ce qu'est devenue la terre à cet endroit, de -100 à 100.
    pub fn soil(&self, x: i32, z: i32) -> i32 {
        self.land.cell(x, z).map_or(0, |c| i32::from(self.soil[c]))
    }

    /// La même chose, pour une case.
    pub fn soil_in(&self, cell: usize) -> i32 {
        self.soil[cell].into()
    }

    /// Ce qu'un champ gagne ou perd à cet endroit, en centièmes : la terre, les cendres d'un volcan, et l'eau d'un barrage.
    pub fn earth(&self, x: i32, z: i32) -> i32 {
        Soil::of(self.soil(x, z)).yields() + if self.ashes(x, z) { ASHES } else { 0 } + self.watered(x, z)
    }

    pub(crate) fn sooted(&self, cell: usize) -> bool {
        Soil::of(self.soil[cell].into()) == Soil::Sooted
    }

    /// Un champ posé ici par ce joueur donnerait-il peu ? La terre y est salie, ou ses propres fumées vont la salir.
    pub fn smoky(&self, player: u8, x: i32, z: i32) -> bool {
        let fate = self.fate(player, x, z) + Make::Field.marks(self.age(player));
        self.land.cell(x, z).is_some_and(|c| self.sooted(c)) || Soil::of(fate) == Soil::Sooted
    }

    /// Ce que ce bâtiment fait à la terre, ou ferait. Les fumées peuvent ne rien salir, si l'on s'en est passé.
    fn mark(&self, make: Make, age: u8, (x, z): (i32, i32)) -> Mark {
        let by = make.marks(age);
        Mark { x, z, radius: make.plan().radius, by: if self.rules.plays(Twist::Soot) { by } else { by.max(0) } }
    }

    /// Un barrage plein fait tourner les ateliers d'à côté, et leurs feux en font deux fois moins.
    fn mark_of(&self, b: &Building) -> Mark {
        let mark = self.mark(b.make, b.age, (b.x, b.z));
        Mark { by: if self.cleaner(b) { mark.by / 2 } else { mark.by }, ..mark }
    }

    /// Ce que les bâtiments de ce joueur finiront par faire de la terre à cet endroit, sous le vent le plus fréquent.
    fn fate(&self, player: u8, x: i32, z: i32) -> i32 {
        let wind = self.usual();
        self.buildings.iter().filter(|b| b.owner == player).map(|b| self.mark_of(b).at(x, z, wind)).sum()
    }

    /// Ce que cette fumée ferait ici, sur la terre, sous le vent le plus fréquent : rien, ou moins que rien.
    pub fn plume(&self, player: u8, (make, x, z): (Make, i32, i32), (px, pz): (i32, i32)) -> i32 {
        self.mark(make, self.age(player), (x, z)).at(px, pz, self.usual()).min(0)
    }

    /// Combien de ses champs ce bâtiment-là finirait par salir, posé ici.
    pub fn smothers(&self, player: u8, (make, x, z): (Make, i32, i32)) -> usize {
        let (new, wind) = (self.mark(make, self.age(player), (x, z)), self.usual());
        let spoilt = |b: &&Building| {
            let fate = self.fate(player, b.x, b.z);
            Soil::of(fate) != Soil::Sooted && Soil::of(fate + new.at(b.x, b.z, wind)) == Soil::Sooted
        };
        let fields = self.buildings.iter().filter(|b| b.owner == player && b.make == Make::Field);
        if new.by < 0 { fields.filter(spoilt).count() } else { 0 }
    }

    /// Combien de cases les fumées de chacun ont salies, quel que soit le vent qui les y a portées.
    pub fn soot(&self) -> Vec<i32> {
        let mut all = vec![0; self.out.len()];
        let fires = self.buildings.iter().filter(|b| b.done() && b.hp > 0).map(|b| (b.owner, self.mark_of(b)));
        let fires: Vec<(u8, Mark)> = fires.filter(|(_, m)| m.by < 0).collect();
        let winds = [self.wind(), self.usual(), self.bitter().or(self.usual())];
        for cell in (0..self.soil.len()).filter(|&c| self.sooted(c)) {
            let (x, z) = self.land.grid().center(cell);
            let all_year = |m: &Mark| winds.iter().map(|wind| m.at(x, z, *wind)).min().unwrap_or(0);
            let worst = fires.iter().map(|(owner, m)| (all_year(m), *owner)).min().filter(|(by, _)| *by < 0);
            if let Some((_, owner)) = worst {
                all[usize::from(owner)] += 1;
            }
        }
        all
    }

    /// Guérit d'un coup la terre d'alentour, sans rien ôter à celle qui va mieux.
    pub(crate) fn mend_soil(&mut self, (x, z): (i32, i32), far: i32, by: i32) {
        let Some(middle) = self.land.cell(x, z) else { return };
        for cell in self.land.grid().within(middle, far / HEX + 1) {
            let (cx, cz) = self.land.grid().center(cell);
            if self.land.terrain.water[cell] == Water::Land && length(cx - x, cz - z) < far {
                self.soil[cell] = (i32::from(self.soil[cell]) + by).min(DEEPEST) as i8;
            }
        }
    }

    /// Une part des cases à chaque pas : chacune va vers ce qu'en font les bâtiments d'alentour.
    pub(crate) fn weather(&mut self) {
        let marks = self.buildings.iter().filter(|b| b.done() && b.hp > 0).map(|b| self.mark_of(b));
        // Autour d'un gardien qui dort, la terre se soigne d'elle-même.
        let hill = self.giant.iter().filter(|g| g.asleep()).map(|g| Mark { x: g.x, z: g.z, radius: GIRTH, by: DREAM });
        let marks: Vec<Mark> = marks.filter(|m| m.by != 0).chain(hill).collect();
        let wind = self.wind();
        for cell in ((self.tick % ROUND) as usize..self.soil.len()).step_by(ROUND as usize) {
            if self.land.terrain.water[cell] != Water::Land {
                continue;
            }
            let (x, z) = self.land.grid().center(cell);
            let aim = marks.iter().map(|m| m.at(x, z, wind)).sum::<i32>().clamp(-DEEPEST, DEEPEST);
            let now = i32::from(self.soil[cell]);
            let turn = if aim == 0 { TURN / 2 } else { TURN };
            let then = now + (aim - now).clamp(-turn, turn);
            self.soil[cell] = then as i8;
            if Soil::of(then) == Soil::Sooted && Soil::of(now) != Soil::Sooted {
                let fields = self.buildings.iter().filter(|b| b.make == Make::Field && b.done());
                let here = fields.filter(|b| self.land.cell(b.x, b.z) == Some(cell)).map(|b| Event::Sooted(b.id));
                self.events.extend(here);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Biome, Command, MapSize, Order, Setup, Walk};

    /// Ce que l'on parcourt en deux pas à travers cette case, sur une terre pareille partout.
    fn stride(soil: i8, wet: bool) -> i32 {
        let mut world = World::new(&Setup::new("PLUS2", MapSize::Medium, 2));
        world.soil.fill(soil);
        let t = &world.land.terrain;
        let dry = |c: usize| t.walkable(c) && t.water[c] == Water::Land && !t.forest[c];
        let open = |c: usize| if wet { dry(c) && t.biome[c] == Biome::Marsh } else { t.walkable(c) && t.forest[c] };
        let far = |c: usize| world.buildings.iter().all(|b| length(t.grid.center(c).0 - b.x, t.grid.center(c).1 - b.z) > 8 * HEX);
        let all = |c: usize| open(c) && far(c) && t.grid.near(c).all(open);
        let c = (0..t.grid.len()).find(|&c| all(c)).expect("un marais et une forêt");
        let ((x, z), to) = (t.grid.center(c), t.grid.center(t.grid.near(c).next().unwrap()));
        (world.units[0].x, world.units[0].z) = (x, z);
        let (units, player) = (vec![world.units[0].id], world.units[0].owner);
        let command = Command::Move { units, x: to.0, z: to.1, how: Walk::Go, after: false };
        world.step(&[Order { player, command }]);
        world.step(&[]);
        length(world.units[0].x - x, world.units[0].z - z)
    }

    #[test]
    fn one_walks_freely_on_tended_ground() {
        for wet in [false, true] {
            let (sooted, wild, tended) = (stride(-90, wet), stride(0, wet), stride(90, wet));
            assert!(sooted == wild && wild > 0 && tended > wild, "{sooted}, {wild}, {tended}");
        }
    }
}
