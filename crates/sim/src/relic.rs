//! Les vestiges : ce qui reste, sur une île neuve, d'un village d'une autre partie. On y fouille, on y retrouve du savoir.
//!
//! `Relic` est le souvenir que chacun apporte ; il voyage avec les règles et ne change pas l'île. `Ruin` est ce qu'il en
//! reste ici : elle n'est à personne, et qui y a des colons la fouille.

use serde::{Deserialize, Serialize};

use crate::ages::AGES;
use crate::grid::HEX;
use crate::labor::{ARM, Step};
use crate::land::Spot;
use crate::lore::{Creed, EACH, Gift, Lesson};
use crate::mapgen::{SEED_MAX, clean_seed};
use crate::math::{around, hash_int, hash_text, length};
use crate::terrain::{Biome, FAR};
use crate::works::{GOODS, Good, LOAD, Make};
use crate::world::{Building, Event, World};

/// Combien de bâtiments d'un village se retrouvent, au plus.
pub const STONES: usize = 7;
/// Un village plus petit ne laisse rien : le foyer, et tant d'autres.
const LEAST: usize = 3;
/// Le savoir que rend une fouille : tant, et tant de plus par époque.
const HOARD: (i32, i32) = (30, 10);
/// Le travail d'une unité de savoir, deux par pas : au rythme d'une maison du savoir, le chemin en moins.
const SIFT: u16 = 96;
/// Du foyer au plus loin de ses restes. Le village d'autrefois se resserre pour y tenir.
const HUDDLE: i32 = 9 * HEX / 2;
const SPRAWL: i32 = 7 * HEX;
/// En cases : ce qui sépare des ruines d'un foyer, d'un comptoir, et d'autres ruines.
const APART: [i32; 3] = [11, 7, 10];
/// Où elles sont, en centièmes du chemin entre les deux foyers les plus proches : le mieux, et entre quelles bornes.
const SHARE: (i32, i32, i32) = (40, 26, 62);
/// Combien d'endroits essayer avant de se contenter du meilleur.
const TRIES: usize = 12;
/// Plus loin, un souvenir n'est pas celui d'un village.
const FARTHEST: i32 = 200 * HEX;

/// Un bâtiment d'autrefois. Dans un souvenir, sa place se compte depuis le foyer ; sur l'île, comme tout le reste.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Stone {
    pub make: Make,
    pub ground: Biome,
    pub age: u8,
    pub x: i32,
    pub z: i32,
    pub turn: u8,
}

impl Stone {
    fn of(b: &Building, (x, z): (i32, i32)) -> Self {
        Self { make: b.make, ground: b.ground, age: b.age, x: b.x - x, z: b.z - z, turn: b.turn }
    }

    pub fn radius(&self) -> i32 {
        self.make.plan().radius
    }
}

/// Le souvenir d'un village, à son plus beau moment.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Relic {
    /// L'île où il vivait. Vide : personne ne s'en souvient.
    pub seed: String,
    pub home: Biome,
    pub age: u8,
    /// Il avait gagné ; sinon, il est tombé.
    pub won: bool,
    /// Un bit par découverte qu'il avait faite.
    pub known: u64,
    pub creeds: Vec<Creed>,
    /// Le foyer d'abord.
    pub stones: Vec<Stone>,
}

impl Relic {
    /// Celui d'un peuple dont personne ne se souvient, pour qui n'a encore rien laissé derrière lui.
    pub fn lost(seed: &str, k: usize) -> Self {
        let dice = |salt: i32| hash_int(hash_int(hash_text(seed), k as i32), salt) as usize;
        let (home, age) = (Biome::INLAND[dice(1) % Biome::INLAND.len()], (dice(2) % 2) as u8);
        let first = (dice(3) % 24) as i32;
        let stone = |(n, make): (i32, Make)| {
            let far = [0, 3 * HEX, 3 * HEX, 7 * HEX / 2, 4 * HEX][n as usize];
            let (x, z) = around(0, 0, first + n * 5, far);
            Stone { make, ground: home, age, x, z, turn: (dice(10 + n) % 256) as u8 }
        };
        let stones = (0..).zip([Make::Hearth, Make::Hut, Make::Hut, Make::Store, Make::Workshop]).map(stone).collect();
        let creeds = vec![Creed::ALL[dice(4) % Creed::ALL.len()]];
        // Ce que l'on apprend partout à l'âge de pierre.
        let known = (0..EACH - 1).fold(0, |all, rank| all | Lesson::new(0, rank).bit());
        Self { seed: String::new(), home, age, won: false, known, creeds, stones }
    }

    /// Il vient peut-être du réseau, ou d'un fichier.
    pub fn valid(&self) -> bool {
        let near = |s: &Stone| s.x.abs().max(s.z.abs()) <= FARTHEST && usize::from(s.age) < AGES;
        self.seed.len() <= SEED_MAX
            && clean_seed(&self.seed) == self.seed
            && usize::from(self.age) < AGES
            && self.creeds.len() < AGES
            && (1..=STONES).contains(&self.stones.len())
            && self.stones.iter().all(near)
    }

    /// De deux moments d'un même village, on garde le plus lourd.
    pub fn weight(&self) -> usize {
        let wonder = self.stones.iter().any(|s| s.make == Make::Wonder);
        usize::from(self.age) * 100 + usize::from(wonder) * 50 + self.stones.len() * 5 + self.creeds.len()
    }

    /// Le savoir que l'on y retrouve en tout.
    pub fn hoard(&self) -> i32 {
        HOARD.0 + HOARD.1 * i32::from(self.age)
    }
}

/// Ce qu'il reste d'un village sur cette île.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Ruin {
    /// Son rang parmi les souvenirs que l'on a apportés.
    pub relic: u32,
    pub x: i32,
    pub z: i32,
    /// Le savoir qui y dort encore.
    pub left: i32,
    pub stones: Vec<Stone>,
}

impl Ruin {
    /// Le reste que fouille cette unité : chacun son mur. On laisse le premier, le foyer et ses totems.
    pub fn wall(&self, unit: u32) -> usize {
        let last = self.stones.len() - 1;
        last.min(1 + unit as usize % last.max(1))
    }
}

/// Le numéro sous lequel un reste occupe le sol : loin des bâtiments, et loin des comptoirs.
pub(crate) fn stone_id(ruin: u32, stone: usize) -> u32 {
    u32::MAX / 2 + ruin * STONES as u32 + stone as u32
}

impl World {
    /// Ce que ce village laisserait derrière lui en ce moment. `None` : trop peu.
    pub fn relic(&self, player: u8) -> Option<Relic> {
        let mine = || self.buildings.iter().filter(|b| b.owner == player && b.done() && b.hp > 0);
        let hearth = mine().find(|b| b.make == Make::Hearth)?;
        let at = (hearth.x, hearth.z);
        // Un champ ne laisse rien. La Merveille d'abord, puis un bâtiment de chaque sorte, les plus proches.
        let mut rest: Vec<&Building> = mine().filter(|b| !matches!(b.make, Make::Hearth | Make::Field)).collect();
        rest.sort_by_key(|b| (length(b.x - at.0, b.z - at.1), b.id));
        let rank = |k: usize| rest[..k].iter().filter(|b| b.make == rest[k].make).count();
        let mut order: Vec<usize> = (0..rest.len()).collect();
        order.sort_by_key(|&k| (rest[k].make != Make::Wonder, rank(k), k));
        if order.len() < LEAST {
            return None;
        }
        let others = order.into_iter().take(STONES - 1).map(|k| Stone::of(rest[k], at));
        Some(Relic {
            seed: self.map.setup.seed.clone(),
            home: self.map.home(usize::from(player)),
            age: self.age(player),
            won: self.won(player) == Some(true),
            known: self.mind(player).known,
            creeds: self.mind(player).creeds.clone(),
            stones: std::iter::once(Stone::of(hearth, at)).chain(others).collect(),
        })
    }

    /// Pose les ruines de chaque souvenir, avant que quiconque n'arrive.
    pub(crate) fn inherit(&mut self) {
        let map = self.map.clone();
        if map.setup.relics.is_empty() {
            return;
        }
        let fields: Vec<Vec<i32>> = map.starts.iter().map(|&s| self.land.terrain.flow_to(&[s])).collect();
        let pairs = (0..fields.len()).flat_map(|a| (a + 1..fields.len()).map(move |b| (a, b)));
        let gap = pairs.map(|(a, b)| fields[a][map.starts[b]]).min().unwrap_or(FAR).max(1);
        for (k, relic) in (0..).zip(&map.setup.relics) {
            let side = k as usize % fields.len();
            let mut spots: Vec<(i32, usize)> = self.sites(relic, side, &fields, gap);
            spots.sort_unstable();
            let laid = spots.into_iter().step_by(3).take(TRIES).map(|(_, cell)| self.lay_out(k, relic, cell));
            // Le premier où presque tout tient ; sinon, celui où il en tient le plus.
            let mut best: Option<Ruin> = None;
            for ruin in laid {
                let more = best.as_ref().is_none_or(|b| ruin.stones.len() > b.stones.len());
                if more {
                    best = Some(ruin);
                }
                if best.as_ref().is_some_and(|b| b.stones.len() + 1 >= relic.stones.len()) {
                    break;
                }
            }
            if let Some(ruin) = best.filter(|ruin| ruin.stones.len() >= 2) {
                self.ruins.push(ruin);
                self.land.strew(&self.ruins, self.ruins.len() - 1);
            }
        }
    }

    /// Où son foyer pourrait être, et ce qui manque à chaque endroit pour être le bon.
    fn sites(&self, relic: &Relic, side: usize, fields: &[Vec<i32>], gap: i32) -> Vec<(i32, usize)> {
        let (grid, t) = (self.land.grid(), &self.land.terrain);
        let far = |c: usize, all: &[usize], least: i32| all.iter().all(|&o| grid.distance(o, c) >= least);
        let ruins: Vec<usize> = self.ruins.iter().filter_map(|r| grid.cell_at(r.x, r.z)).collect();
        let fits = |c: &usize| {
            let share = fields[side][*c].min(FAR / 100) * 100 / gap;
            let closest = fields.iter().all(|f| f[*c] >= fields[side][*c]);
            closest
                && (SHARE.1..=SHARE.2).contains(&share)
                && far(*c, &self.map.starts, APART[0])
                && far(*c, &self.map.posts, APART[1])
                && far(*c, &ruins, APART[2])
                && self.land.rests(Make::Hearth.plan().radius, grid.center(*c), false)
        };
        let miss = |c: usize| {
            let share = fields[side][c] * 100 / gap;
            // L'eau, les sommets et les gisements d'alentour laissent moins de place aux autres.
            let tight = grid.within(c, 4).into_iter().filter(|&j| !t.walkable(j)).count() as i32;
            (share - SHARE.0).abs() * 2 + tight * 2 + if t.biome[c] == relic.home { 0 } else { 60 }
        };
        (0..grid.len()).filter(fits).map(|c| (miss(c), c)).collect()
    }

    /// Le village d'autrefois autour de cette case, chacun de ses restes là où il tient, le plus près possible de sa place.
    fn lay_out(&self, k: u32, relic: &Relic, cell: usize) -> Ruin {
        let (x, z) = self.land.grid().center(cell);
        let wide = relic.stones.iter().map(|s| length(s.x, s.z)).max().unwrap_or(0).max(HUDDLE);
        let mut stones: Vec<Stone> = Vec::new();
        for s in &relic.stones {
            let near = |v: i32| (i64::from(v) * i64::from(HUDDLE) / i64::from(wide)) as i32;
            let wish = (x + near(s.x), z + near(s.z));
            let rings = (0..14).flat_map(|ring| (0..if ring == 0 { 1 } else { 24 }).map(move |a| (ring, a)));
            let mut free = rings.map(|(ring, a)| around(wish.0, wish.1, a * 7, ring * HEX * 2 / 5)).filter(|&(sx, sz)| {
                let r = s.radius();
                length(sx - x, sz - z) + r < SPRAWL
                    && stones.iter().all(|o| length(sx - o.x, sz - o.z) >= r + o.radius() + HEX / 2)
                    && self.land.rests(r, (sx, sz), true)
            });
            // Le foyer est au milieu, ou il n'est pas.
            let first = if stones.is_empty() { free.next().filter(|at| *at == (x, z)) } else { free.next() };
            match first {
                Some((x, z)) => stones.push(Stone { x, z, ..*s }),
                None if stones.is_empty() => break,
                None => {}
            }
        }
        Ruin { relic: k, x, z, left: relic.hoard(), stones }
    }

    /// Creuser, rapporter le savoir au foyer, et revenir tant qu'il en reste.
    pub(crate) fn dig(&mut self, k: usize, ruin: u32) {
        let u = &self.units[k];
        let (owner, held) = (u.owner, u.load[Good::Lore as usize]);
        let Some(site) = self.ruins.get(ruin as usize) else { return self.finish(k) };
        if held >= LOAD + self.gift(owner, Gift::Load) || site.left == 0 && held > 0 {
            if self.deliver(k) == Step::Lost {
                self.abandon(k);
            }
            return;
        }
        if site.left == 0 {
            return self.finish(k);
        }
        let n = site.wall(u.id);
        let (x, z, r) = (site.stones[n].x, site.stones[n].z, site.stones[n].radius());
        match self.approach(k, x, z, Spot::Building(stone_id(ruin, n)), r + ARM) {
            Step::Walking => {}
            Step::Lost => self.abandon(k),
            Step::There => {
                let pace = self.haste(owner, Gift::Study);
                let u = &mut self.units[k];
                u.busy = true;
                u.wait += pace;
                if u.wait < SIFT {
                    return;
                }
                u.wait -= SIFT;
                if held == 0 {
                    u.load = [0; GOODS];
                }
                u.load[Good::Lore as usize] += 1;
                self.ruins[ruin as usize].left -= 1;
                if self.ruins[ruin as usize].left == 0 {
                    self.unearth(owner, ruin);
                }
            }
        }
    }

    /// Tout au fond, ce que ce village savait et que l'on ignore encore : le plus avancé de ce que l'on peut comprendre.
    fn unearth(&mut self, player: u8, ruin: u32) {
        let relic = self.ruins[ruin as usize].relic as usize;
        let known = self.map.setup.relics.get(relic).map_or(0, |r| r.known);
        let new = |l: &Lesson| {
            known & l.bit() != 0
                && !l.native()
                && l.age() <= self.age(player)
                && !self.mind(player).knows(*l)
                && self.studied(player, *l).is_none()
        };
        let lesson = Lesson::all().filter(new).max_by_key(|l| (l.age(), std::cmp::Reverse(l.rank())));
        if let Some(lesson) = lesson {
            self.minds[usize::from(player)].known |= lesson.bit();
            self.grasp(player);
        }
        self.events.push(Event::Unearthed { player, ruin, lesson });
    }
}
