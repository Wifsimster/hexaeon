//! Le vent. Il souffle toute la belle saison du même côté de l'île, à peu près, et l'hiver d'un autre. Il couche les fumées sur
//! la terre, pousse les navires à voile, porte les flammèches d'un toit au suivant et fait tourner les moulins sur les
//! hauteurs. Rien ne s'en garde : il se déduit de l'île et du temps qu'il est. Tous les chiffres sont ici.

use crate::math::{cos, length};
use crate::season::{FAIR, Season};
use crate::terrain::{Biome, Water};
use crate::twist::Twist;
use crate::works::Make;
use crate::world::{Building, Target, World};

/// Vers où il va, en 1024e.
pub type Breath = (i32, i32);

/// Un tour, plus finement que `cos`.
const FINE: i32 = 64;
const TURN: i32 = 24 * FINE;
/// Ce dont il s'écarte au printemps et en automne, et de combien il tourne l'hiver, au moins et au plus.
const SWAY: i32 = TURN / 18;
const FROST: (i32, i32) = (TURN / 3, TURN / 3);
/// Il met trente secondes à changer de côté.
const VEER: i32 = 600;
/// Ce que gagne un navire à voile vent arrière, et ce qu'il perd vent debout, en centièmes. L'aller et le retour se valent.
const ASTERN: i32 = 40;
const AHEAD: i32 = 22;
/// La dernière époque qui va à la voile.
const SAILS: u8 = 2;
/// Tous les combien de pas un bâtiment en flammes en touche un autre, jusqu'où, compté de mur à mur, et ce qu'il lui prend,
/// en centièmes.
const SPARK: u32 = 60;
const LEAP: i32 = 2600;
const SCORCH: i32 = 2;
/// Ce que rend de plus un moulin en plein vent, en centièmes.
pub const BRISK: i32 = 15;

/// Dans cette direction, à ce cran.
fn toward(turn: i32) -> Breath {
    let at = |a: i32| {
        let (step, part) = (a.div_euclid(FINE), a.rem_euclid(FINE));
        (cos(step) * (FINE - part) + cos(step + 1) * part) / FINE
    };
    (at(turn), at(turn - TURN / 4))
}

/// Jusqu'où l'on est d'une fumée, comme elle s'étend : deux fois plus loin sous le vent, deux fois moins loin contre lui, et un
/// peu moins de côté. Elle couvre autant de terre que s'il n'y avait pas de vent.
pub(crate) fn drift((dx, dz): (i32, i32), (wx, wz): Breath) -> i32 {
    let (along, across) = ((dx * wx + dz * wz) / 1024, (dx * wz - dz * wx) / 1024);
    length(if along > 0 { along / 2 } else { along * 2 }, across * 5 / 4)
}

/// À quelle allure va une voile dans cette direction, en centièmes.
pub fn haste((dx, dz): (i32, i32), (wx, wz): Breath) -> i32 {
    let with = (dx * wx + dz * wz) / length(dx, dz).max(1);
    100 + with * if with > 0 { ASTERN } else { AHEAD } / 1024
}

/// Un navire de cette époque va-t-il à la voile ?
pub fn sails(age: u8) -> bool {
    age <= SAILS
}

/// Un champ bâti sur ce sol, à cette époque, a-t-il son moulin à vent ?
pub fn mills(ground: Biome, age: u8) -> bool {
    age == 2 && matches!(ground, Biome::Meadow | Biome::Marsh)
}

impl Building {
    /// Il est en flammes : il lui reste moins du tiers de ses murs.
    pub fn blazing(&self) -> bool {
        self.done() && self.hp > 0 && self.hp < self.full() / 3
    }
}

impl World {
    /// Le cran du vent de chaque saison, du printemps à l'hiver.
    fn quarters(&self) -> [i32; 4] {
        let luck = self.map.luck();
        let pick = |shift: u32, n: i32| ((luck >> shift) % n as u32) as i32;
        let (usual, side) = (pick(3, TURN), if pick(17, 2) == 0 { 1 } else { -1 });
        [usual - side * SWAY, usual, usual + side * SWAY, usual + side * (FROST.0 + pick(19, FROST.1))]
    }

    /// Vers où il souffle à cet instant. `None` : on s'en est passé.
    pub fn wind(&self) -> Option<Breath> {
        self.wind_at(self.tick)
    }

    /// Vers où il souffle à ce pas de la partie, passé ou à venir.
    pub fn wind_at(&self, tick: u32) -> Option<Breath> {
        self.rules.plays(Twist::Wind).then(|| {
            let (year, quarters) = (self.year_at(tick), self.quarters());
            let since = (year.day - (year.season as u32) * (FAIR / 3)) as i32;
            let now = quarters[year.season as usize];
            // D'où il vient : la saison d'avant, et la partie commence avec un vent établi.
            let last = match year.season {
                _ if tick < FAIR / 3 => now,
                Season::Spring if year.cold() => quarters[3],
                Season::Spring => quarters[2],
                season => quarters[season as usize - 1],
            };
            let k = i64::from(since.min(VEER)) * 1024 / i64::from(VEER);
            let ease = ((k * k * (3072 - 2 * k)) >> 20) as i32;
            // Par le plus court.
            let gap = (now - last + TURN / 2).rem_euclid(TURN) - TURN / 2;
            toward(last + gap * ease / 1024)
        })
    }

    /// Celui qui souffle le plus clair de l'année.
    pub fn usual(&self) -> Option<Breath> {
        self.rules.plays(Twist::Wind).then(|| toward(self.quarters()[1]))
    }

    /// Celui de l'hiver, s'il y en a un.
    pub fn bitter(&self) -> Option<Breath> {
        (self.rules.plays(Twist::Wind) && self.year().cold()).then(|| toward(self.quarters()[3]))
    }

    /// Est-on ici en plein vent ? La terre y est plus haute que du côté d'où il vient.
    pub fn windy(&self, x: i32, z: i32) -> bool {
        let Some(((wx, wz), here)) = self.usual().zip(self.land.cell(x, z)) else { return false };
        let t = &self.land.terrain;
        let up = |far: i32| self.land.cell(x - wx * far, z - wz * far);
        // La mer est basse ; une montagne coupe le vent.
        let low = |c: usize| if t.water[c] == Water::Land { t.level[c] } else { 0 };
        let before = [3, 5, 7].map(|far| up(far).map_or(0, low));
        before.iter().all(|&h| h <= t.level[here]) && before.iter().any(|&h| h < t.level[here])
    }

    /// Ce qu'y gagne le moulin de ce champ, en centièmes.
    pub fn brisk(&self, ground: Biome, age: u8, (x, z): (i32, i32)) -> i32 {
        if mills(ground, age) && self.windy(x, z) { BRISK } else { 0 }
    }

    /// Le toit que gagneraient les flammes de celui-ci : le plus proche sous le vent, tant qu'il tient encore à moitié. On n'en
    /// brûle pas de proche en proche.
    pub fn downwind(&self, from: &Building) -> Option<&Building> {
        let wind = self.wind()?;
        let near = self.buildings.iter().filter(|b| b.id != from.id && b.done() && b.hp > b.full() / 2).filter_map(|b| {
            let (dx, dz) = (b.x - from.x, b.z - from.z);
            let far = length(dx, dz);
            let gap = far - from.make.plan().radius - b.make.plan().radius;
            let caught = gap < LEAP && b.make != Make::Wonder && dx * wind.0 + dz * wind.1 > far * 512;
            caught.then_some((gap, b.id, b))
        });
        near.min_by_key(|(gap, id, _)| (*gap, *id)).map(|(.., b)| b)
    }

    /// Les flammes gagnent d'un toit à l'autre. La neige les arrête, et rien ne brûle plus aux étoiles.
    pub(crate) fn spread(&mut self) {
        if !self.tick.is_multiple_of(SPARK) || self.winter() || self.wind().is_none() {
            return;
        }
        let fires = self.buildings.iter().filter(|b| b.blazing() && b.age < 5);
        let next = fires.filter_map(|b| self.downwind(b)).filter(|b| b.age < 5);
        let lit: Vec<(u32, i32)> = next.map(|b| (b.id, (b.full() * SCORCH / 100).min(b.hp - b.full() / 2))).collect();
        for (id, raze) in lit {
            self.hurt(Target::Building(id), None, 0, raze);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_plume_covers_as_much_land_as_still_smoke() {
        for turn in (0..TURN).step_by(97) {
            let wind = toward(turn);
            assert!((length(wind.0, wind.1) - 1024).abs() < 12, "{wind:?}");
            let cells = |far: &dyn Fn(i32, i32) -> i32| {
                (-60..60).flat_map(|x| (-60..60).map(move |z| (x * 200, z * 200))).filter(|&(x, z)| far(x, z) < 5000).count()
                    as i32
            };
            let (still, blown) = (cells(&|x, z| length(x, z)), cells(&|x, z| drift((x, z), wind)));
            assert!((still - blown).abs() * 100 < still * 4, "{still} et {blown}");
            // Deux fois plus loin sous le vent, deux fois moins loin contre lui.
            let at = |far: i32| (wind.0 * far, wind.1 * far);
            assert!((drift(at(8), wind) - 4096).abs() < 80 && (drift(at(-2), wind) - 4096).abs() < 80);
        }
    }

    #[test]
    fn a_ship_loses_nothing_on_a_round_trip() {
        let wind = toward(200);
        let (out, back) = (haste(wind, wind), haste((-wind.0, -wind.1), wind));
        assert!(out > 135 && back < 80, "{out} et {back}");
        // Le même chemin dans les deux sens prend le temps qu'il prendrait sans vent.
        let both = 10_000 / out + 10_000 / back;
        assert!((195..=205).contains(&both), "{both}");
        assert_eq!(haste((-wind.1, wind.0), wind), 100);
    }
}
