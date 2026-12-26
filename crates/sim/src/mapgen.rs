use serde::{Deserialize, Serialize};

use crate::grid::{Grid, STEP_X};
use crate::math::{HASH, Rng, cos, fbm, hash_int, hash_text, length};
use crate::relic::Relic;
use crate::sides::Sides;
use crate::temper::{Temper, strand};
use crate::terrain::{Biome, Deposit, FAR, MOUNTAIN, Terrain, Water};
use crate::trade::outposts;
use crate::twist::Cuts;

/// À augmenter dès que la même graine donnerait une autre île.
pub const GENERATOR: u32 = 4;
pub const SEED_MAX: usize = 16;
pub const HOME_RADIUS: i32 = 3;
const ATTEMPTS: i32 = 400;
const REACH: i32 = 130;
const LETTERS: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum MapSize {
    Small,
    Medium,
    Large,
}

impl MapSize {
    pub const ALL: [Self; 3] = [Self::Small, Self::Medium, Self::Large];

    fn name(self) -> &'static str {
        ["small", "medium", "large"][self as usize]
    }

    pub fn dims(self) -> (i32, i32) {
        [(52, 60), (70, 80), (92, 106)][self as usize]
    }

    pub const fn max_players(self) -> u8 {
        [2, 3, 4][self as usize]
    }

    /// Celle-ci si l'on y tient tous, sinon la première assez grande.
    pub fn holding(self, players: u8) -> Self {
        Self::ALL.into_iter().skip(self as usize).find(|s| s.max_players() >= players).unwrap_or(Self::Large)
    }

    fn rivers(self) -> usize {
        [2, 4, 6][self as usize]
    }

    /// Combien de bancs de sable à marée basse, au plus.
    fn spits(self) -> usize {
        [2, 3, 5][self as usize]
    }

    /// Combien de terrains en plus de ceux des départs.
    fn regions(self) -> usize {
        [4, 7, 12][self as usize]
    }
}

/// Le terrain où chacun commence.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
pub enum Homes {
    /// Chacun le sien.
    #[default]
    Varied,
    /// Le même pour tous, tiré au sort avec l'île.
    Same,
}

impl Homes {
    pub const ALL: [Self; 2] = [Self::Varied, Self::Same];
}

/// La force des adversaires que joue l'ordinateur.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
pub enum Level {
    Easy,
    #[default]
    Normal,
    Hard,
}

impl Level {
    pub const ALL: [Self; 3] = [Self::Easy, Self::Normal, Self::Hard];
}

/// Celle de chaque adversaire, dans l'ordre. Avant, il n'y en avait qu'une pour tous : on la lit encore.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize)]
#[serde(transparent)]
pub struct Levels(pub [Level; 3]);

impl Levels {
    /// La place 0 est celle de la personne qui joue seule.
    pub fn of(&self, player: u8) -> Level {
        self.0[usize::from(player.clamp(1, 3)) - 1]
    }

    pub fn set(&mut self, player: u8, level: Level) {
        self.0[usize::from(player.clamp(1, 3)) - 1] = level;
    }
}

impl From<Level> for Levels {
    fn from(level: Level) -> Self {
        Self([level; 3])
    }
}

impl<'de> Deserialize<'de> for Levels {
    fn deserialize<D: serde::Deserializer<'de>>(from: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        #[serde(untagged)]
        enum Kept {
            Each([Level; 3]),
            All(Level),
        }
        // Le format du réseau ne dit pas ce qu'il contient : on y écrit toujours les trois.
        if !from.is_human_readable() {
            return Deserialize::deserialize(from).map(Self);
        }
        Ok(match Kept::deserialize(from)? {
            Kept::Each(all) => Self(all),
            Kept::All(level) => level.into(),
        })
    }
}

/// Ce que chacun a en poche au départ.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
pub enum Wealth {
    Low,
    #[default]
    Normal,
    High,
}

impl Wealth {
    pub const ALL: [Self; 3] = [Self::Low, Self::Normal, Self::High];
}

/// Ce que l'on sait de l'île avant de l'avoir parcourue. Les adversaires, eux, ne se voient que de près.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
pub enum Fog {
    /// Rien : elle se découvre à pied.
    #[default]
    Full,
    /// Son relief et ses richesses, comme sur une carte.
    Charted,
    /// Tout, et les adversaires aussi.
    Clear,
}

impl Fog {
    pub const ALL: [Self; 3] = [Self::Full, Self::Charted, Self::Clear];
}

/// Les règles choisies avant la partie. Elles ne changent pas l'île.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Rules {
    #[serde(alias = "level")]
    pub levels: Levels,
    pub wealth: Wealth,
    /// Le plus d'habitants que chacun peut avoir.
    pub pop: u8,
    /// Récolte, chantiers et recrutement une fois et demie plus rapides.
    pub fast: bool,
    pub fog: Fog,
    /// Combien de joueurs sont menés par l'ordinateur : les derniers. Les anciennes parties n'en disent rien.
    #[serde(default)]
    pub bots: u8,
    /// Qui joue avec qui. Avant, chacun jouait pour soi.
    #[serde(default)]
    pub sides: Sides,
    /// Ce dont on se passe, parmi ce qui durcit la partie : voir `twist`. Avant, on ne se passait de rien.
    #[serde(default)]
    pub cuts: Cuts,
}

impl Rules {
    pub const POPS: [u8; 3] = [50, 100, 150];
}

impl Default for Rules {
    fn default() -> Self {
        Self {
            levels: Levels::default(),
            wealth: Wealth::Normal,
            pop: 150,
            fast: false,
            fog: Fog::Full,
            bots: 0,
            sides: Sides::default(),
            cuts: Cuts::NONE,
        }
    }
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Setup {
    pub seed: String,
    pub size: MapSize,
    pub players: u8,
    #[serde(default)]
    pub homes: Homes,
    pub rules: Rules,
    /// Les villages d'autrefois dont on retrouvera les ruines : voir `relic`. Comme les règles, ils ne changent pas l'île.
    #[serde(default)]
    pub relics: Vec<Relic>,
}

impl Setup {
    /// Une île et ses joueurs, avec les règles ordinaires.
    pub fn new(seed: impl Into<String>, size: MapSize, players: u8) -> Self {
        Self { seed: seed.into(), size, players, homes: Homes::default(), rules: Rules::default(), relics: Vec::new() }
    }

    pub fn valid(&self) -> bool {
        !self.seed.is_empty()
            && self.seed.len() <= SEED_MAX
            && clean_seed(&self.seed) == self.seed
            && (2..=self.size.max_players()).contains(&self.players)
            && Rules::POPS.contains(&self.rules.pop)
            && self.rules.bots < self.players
            && self.rules.cuts.valid()
            && self.relics.len() <= usize::from(self.size.max_players())
            && self.relics.iter().all(Relic::valid)
    }

    /// Le premier des joueurs que mène l'ordinateur : les personnes ont les premières places.
    pub fn first_bot(&self) -> u8 {
        self.players.saturating_sub(self.rules.bots)
    }

    /// Sa force : la première difficulté est celle du premier ordinateur, combien que l'on soit de personnes.
    pub fn level(&self, player: u8) -> Level {
        self.rules.levels.of((player + 1).saturating_sub(self.first_bot()))
    }

    /// La même île, quelles que soient les règles.
    pub fn same_island(&self, other: &Self) -> bool {
        (&self.seed, self.size, self.players, self.homes) == (&other.seed, other.size, other.players, other.homes)
    }
}

pub fn clean_seed(text: &str) -> String {
    let kept = text.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-');
    kept.map(|c| c.to_ascii_uppercase()).take(SEED_MAX).collect()
}

pub fn seed_from(bits: u32) -> String {
    let mut rng = Rng::new(bits);
    (0..6).map(|_| LETTERS[rng.below(LETTERS.len())] as char).collect()
}

#[derive(Clone)]
pub struct GameMap {
    pub terrain: Terrain,
    pub setup: Setup,
    pub starts: Vec<usize>,
    /// Où se tiennent les comptoirs.
    pub posts: Vec<usize>,
    pub attempt: i32,
    pub temper: Temper,
}

/// La valeur que dépasse la part restante, en centièmes.
fn threshold(values: &[i32], share: usize) -> i32 {
    let mut sorted = values.to_vec();
    sorted.sort_unstable();
    sorted.get((sorted.len() * share / 100).min(sorted.len().max(1) - 1)).copied().unwrap_or(i32::MAX)
}

/// Autour de chaque départ, selon son terrain : quoi, combien de cases, et entre quelles distances de marche.
fn supplies(home: Biome) -> &'static [(Deposit, usize, i32, i32)] {
    use Deposit::{Berries, Ore, Peat, Stone};
    match home {
        Biome::Meadow | Biome::Coast => &[(Berries, 3, 40, 70), (Berries, 4, 50, 90), (Stone, 3, 50, 90), (Ore, 3, 80, 130)],
        Biome::Forest => &[(Berries, 4, 40, 75), (Berries, 3, 50, 90), (Stone, 3, 55, 100), (Ore, 3, 80, 130)],
        Biome::Marsh => &[(Berries, 3, 40, 75), (Berries, 3, 50, 90), (Peat, 4, 40, 80), (Stone, 3, 60, 110), (Ore, 3, 75, 125)],
        Biome::Mountain => {
            &[(Berries, 3, 40, 80), (Berries, 2, 50, 100), (Stone, 4, 35, 75), (Stone, 3, 50, 95), (Ore, 3, 65, 115)]
        }
        Biome::Volcano => {
            &[(Berries, 3, 40, 80), (Berries, 3, 50, 100), (Stone, 4, 35, 75), (Stone, 3, 50, 95), (Ore, 3, 80, 130)]
        }
    }
}

/// Le visage d'un terrain, en centièmes de ses cases.
struct Nature {
    /// Au-delà de quelle part du relief viennent les collines, puis les sommets.
    hill: usize,
    peak: usize,
    /// Ce qui reste sans arbres.
    bare: usize,
    /// Les cases boisées à portée d'un départ : au moins, au plus.
    woods: (usize, usize),
}

fn nature(biome: Biome) -> Nature {
    match biome {
        Biome::Meadow => Nature { hill: 84, peak: 98, bare: 84, woods: (14, 18) },
        Biome::Forest => Nature { hill: 74, peak: 95, bare: 42, woods: (22, 28) },
        Biome::Marsh => Nature { hill: 100, peak: 100, bare: 74, woods: (11, 15) },
        Biome::Mountain => Nature { hill: 46, peak: 82, bare: 78, woods: (9, 13) },
        Biome::Volcano => Nature { hill: 62, peak: 95, bare: 88, woods: (7, 10) },
        Biome::Coast => Nature { hill: 84, peak: 98, bare: 90, woods: (14, 18) },
    }
}

/// La part des mares dans un marais.
const PONDS: usize = 15;
/// Un volcan : son sommet, puis ses pentes, en cases.
const CONE: i32 = 2;

/// Plus loin, en centièmes du chemin qui sépare les deux départs les plus proches.
const FRONTIER: [(Deposit, usize, i32); 6] = [
    (Deposit::Coal, 3, 32),
    (Deposit::Stone, 3, 36),
    (Deposit::Ore, 3, 40),
    (Deposit::Oil, 2, 44),
    (Deposit::Uranium, 2, 50),
    (Deposit::Crystal, 3, 54),
];

struct Draft {
    grid: Grid,
    level: Vec<u8>,
    water: Vec<Water>,
    biome: Vec<Biome>,
    craters: Vec<usize>,
    /// Par où s'en va l'eau de chaque case de rivière.
    down: Vec<Option<u32>>,
    /// Les cases de l'île, dans l'ordre.
    land: Vec<usize>,
}

impl Draft {
    fn dry(&self, i: usize) -> bool {
        self.water[i] == Water::Land
    }

    fn field(&self, seed: u32, i: usize, cells: i32, octaves: u32) -> i32 {
        let (x, z) = self.grid.center(i);
        fbm(seed, x, z, cells * STEP_X, octaves)
    }

    /// Le contour : un bruit qui s'enfonce vers les bords. Seule la plus grande terre reste.
    fn coast(size: MapSize, seed: u32) -> Self {
        let (w, h) = size.dims();
        let grid = Grid::new(w, h);
        let n = grid.len();
        let mut draft = Self {
            grid,
            level: vec![0; n],
            water: vec![Water::Ocean; n],
            biome: vec![Biome::Coast; n],
            craters: Vec::new(),
            down: vec![None; n],
            land: Vec::new(),
        };
        let grid = &draft.grid;
        let (mid_x, mid_z) = (grid.span().0 / 2, grid.span().1 / 2);
        let height: Vec<i32> = (0..n)
            .map(|i| {
                let (x, z) = grid.center(i);
                let part = |v: i32, half: i32| (i64::from(v - half) * 1024 / i64::from(half)) as i32;
                let (dx, dz) = (part(x, mid_x), part(z, mid_z));
                let d = (dx * dx + dz * dz).isqrt();
                let (c, r) = grid.place(i);
                if c.min(r).min(w - 1 - c).min(h - 1 - r) < 3 {
                    -1_000_000
                } else {
                    draft.field(seed, i, 14, 4) - d * d / 1024 * d / 1024 * 52
                }
            })
            .collect();
        let shore = threshold(&height, 47);
        let mut seen: Vec<bool> = height.iter().map(|h| *h <= shore).collect();
        let mut main: Vec<usize> = Vec::new();
        for s in 0..n {
            if std::mem::replace(&mut seen[s], true) {
                continue;
            }
            let mut part = vec![s];
            let mut k = 0;
            while k < part.len() {
                for j in grid.near(part[k]) {
                    if !std::mem::replace(&mut seen[j], true) {
                        part.push(j);
                    }
                }
                k += 1;
            }
            if part.len() > main.len() {
                main = part;
            }
        }
        main.sort_unstable();
        for &i in &main {
            draft.water[i] = Water::Land;
        }
        draft.land = main;
        draft
    }

    /// Les hauteurs de chaque terrain, taillées dans le même bruit.
    fn relief(&mut self, seed: u32) {
        let relief: Vec<i32> = self.land.iter().map(|&i| self.field(seed, i, 9, 3)).collect();
        let bounds = Biome::ALL.map(|b| (threshold(&relief, nature(b).hill), threshold(&relief, nature(b).peak)));
        for (&i, &r) in self.land.iter().zip(&relief) {
            let (hill, peak) = bounds[self.biome[i] as usize];
            self.level[i] = if self.grid.near(i).any(|j| !self.dry(j)) {
                1
            } else if r > peak {
                MOUNTAIN
            } else if r > hill {
                3
            } else {
                2
            };
        }
    }

    /// Les régions de l'île. Chaque départ a la sienne ; d'autres se partagent le reste, et chaque terrain y a sa chance.
    fn regions(&mut self, seed: u32, starts: &[usize], setup: &Setup, rng: &mut Rng) -> Vec<(usize, Biome)> {
        let mut kinds = Biome::INLAND;
        for k in (1..kinds.len()).rev() {
            kinds.swap(k, rng.below(k + 1));
        }
        let same = setup.homes == Homes::Same;
        let mut sites: Vec<(usize, Biome)> =
            starts.iter().enumerate().map(|(p, &s)| (s, kinds[if same { 0 } else { p }])).collect();
        let used = if same { 1 } else { starts.len() };
        for k in 0..setup.size.regions() {
            // Le plus à l'écart de quelques endroits tirés au sort.
            let mut best = (-1, 0);
            for _ in 0..14 {
                let i = self.land[rng.below(self.land.len())];
                let far = sites.iter().map(|&(s, _)| self.grid.distance(i, s)).min().unwrap_or(0);
                best = best.max((far, i));
            }
            sites.push((best.1, kinds[(used + k) % kinds.len()]));
        }
        // La frontière ondule, et chacun est chez soi un peu plus loin que la mi-chemin.
        let sway = |salt: u32, i: usize| (self.field(seed.wrapping_add(salt), i, 5, 2) - 0x8000) / 5;
        let owner = |&i: &usize| {
            let (x, z) = self.grid.center(i);
            let (x, z) = (x + sway(0, i), z + sway(77, i));
            let away = |k: usize, s: usize| {
                let (sx, sz) = self.grid.center(s);
                length(x - sx, z - sz) - if k < starts.len() { 3 * STEP_X } else { 0 }
            };
            let near = sites.iter().enumerate().min_by_key(|(k, (s, _))| (away(*k, *s), *k));
            (i, near.map_or(Biome::Meadow, |(_, (_, b))| *b))
        };
        for (i, b) in self.land.iter().map(owner).collect::<Vec<_>>() {
            self.biome[i] = b;
        }
        for &(s, b) in &sites[..starts.len()] {
            for j in self.grid.within(s, HOME_RADIUS + 2) {
                self.biome[j] = b;
            }
        }
        sites
    }

    /// Un volcan par région de cendres. Celui d'un départ se dresse à quelques pas de lui, jamais dessus.
    fn volcanoes(&mut self, sites: &[(usize, Biome)], starts: &[usize], rng: &mut Rng) -> Option<()> {
        for (k, &(s, _)) in sites.iter().enumerate().filter(|(_, (_, b))| *b == Biome::Volcano) {
            let far = if k < starts.len() { 12 } else { 6 };
            let mut spots = self.grid.within(s, far);
            spots.retain(|&c| {
                starts.iter().all(|&home| self.grid.distance(home, c) > HOME_RADIUS + CONE + 2)
                    && self.grid.within(c, CONE + 1).into_iter().all(|j| self.dry(j) && self.biome[j] == Biome::Volcano)
            });
            if spots.is_empty() {
                // Une cendre sans volcan ne trompe personne, sauf chez soi.
                if k < starts.len() {
                    return None;
                }
                continue;
            }
            let c = spots[rng.below(spots.len().min(12))];
            for j in self.grid.within(c, CONE + 1) {
                self.level[j] = if self.grid.distance(c, j) <= CONE { MOUNTAIN } else { 3 };
            }
            self.craters.push(c);
        }
        Some(())
    }

    /// Des mares où le marais est le plus creux, loin des départs et des gués.
    fn ponds(&mut self, seed: u32, starts: &[usize]) {
        let marsh: Vec<usize> = self.land.iter().copied().filter(|&i| self.biome[i] == Biome::Marsh).collect();
        let hollow: Vec<i32> = marsh.iter().map(|&i| self.field(seed, i, 3, 2)).collect();
        let deep = threshold(&hollow, 100 - PONDS);
        for (&i, _) in marsh.iter().zip(&hollow).filter(|(_, v)| **v > deep) {
            let ford = self.grid.near(i).any(|j| self.water[j] == Water::Ford);
            let home = starts.iter().any(|&s| self.grid.distance(s, i) <= HOME_RADIUS + 1);
            if self.level[i] == 2 && self.dry(i) && !ford && !home {
                (self.water[i], self.level[i]) = (Water::River, 1);
            }
        }
    }

    /// Les terres basses au bord de l'eau salée.
    fn shore(&mut self, starts: &[usize]) {
        let beach: Vec<usize> = self
            .land
            .iter()
            .copied()
            .filter(|&i| {
                let sea = || self.grid.within(i, 2).into_iter().any(|j| self.water[j] == Water::Ocean);
                self.level[i] <= 2 && sea() && starts.iter().all(|&s| self.grid.distance(s, i) > HOME_RADIUS + 1)
            })
            .collect();
        for i in beach {
            self.biome[i] = Biome::Coast;
        }
    }

    /// Les départs, répartis en cercle, chacun sur la meilleure plaine des environs.
    fn starts(&mut self, players: i32, turn: i32) -> Option<Vec<usize>> {
        let grid = &self.grid;
        let mut starts = Vec::new();
        for p in 0..players {
            let a = turn + 24 * p / players;
            let along = |c: i32, half: i32| half + (i64::from(c) * i64::from(half) * 58 / 102_400) as i32;
            let ideal = grid.cell_at(along(cos(a), grid.span().0 / 2), along(cos(a - 6), grid.span().1 / 2))?;
            let mut best = (-FAR, ideal);
            for c in grid.within(ideal, 6) {
                let value = |j: usize| match self.level[j] {
                    _ if !self.dry(j) => -30,
                    2 => 3,
                    MOUNTAIN => -6,
                    _ => 0,
                };
                let score = grid.within(c, HOME_RADIUS + 1).into_iter().map(value).sum::<i32>() - 4 * grid.distance(c, ideal);
                if score > best.0 {
                    best = (score, c);
                }
            }
            if grid.within(best.1, HOME_RADIUS).into_iter().any(|j| !self.dry(j)) {
                return None;
            }
            starts.push(best.1);
        }
        Some(starts)
    }

    /// On aplanit le sol de chacun.
    fn level_homes(&mut self, starts: &[usize]) {
        for &s in starts {
            for j in self.grid.within(s, HOME_RADIUS + 2) {
                if !self.dry(j) {
                    continue;
                }
                if self.grid.distance(s, j) <= HOME_RADIUS {
                    self.level[j] = 2;
                } else if self.level[j] == MOUNTAIN {
                    self.level[j] = 3;
                }
            }
        }
    }

    /// Chaque rivière suit la pente la plus douce jusqu'à la mer, sans traverser ni départ ni volcan. Un gué toutes les
    /// cinq cases.
    fn rivers(&mut self, wanted: usize, seed: u32, starts: &[usize], rng: &mut Rng) {
        let n = self.grid.len();
        let mut home = vec![false; n];
        for &s in starts {
            for j in self.grid.within(s, HOME_RADIUS + 2) {
                home[j] = true;
            }
        }
        for &c in &self.craters {
            for j in self.grid.within(c, CONE + 1) {
                home[j] = true;
            }
        }
        let mut drain = vec![FAR; n];
        let mut down: Vec<Option<usize>> = vec![None; n];
        let mut queue: Vec<Vec<usize>> = vec![(0..n).filter(|&i| !self.dry(i)).collect()];
        for &i in &queue[0] {
            drain[i] = 0;
        }
        let mut d = 0;
        while d < queue.len() {
            for i in std::mem::take(&mut queue[d]) {
                if drain[i] != d as i32 {
                    continue;
                }
                for j in self.grid.near(i) {
                    if !self.dry(j) || home[j] {
                        continue;
                    }
                    let next = d as i32 + 4 + i32::from(self.level[j]) * 3 + (self.field(seed, j, 4, 2) >> 12);
                    if next < drain[j] {
                        drain[j] = next;
                        down[j] = Some(i);
                        if queue.len() <= next as usize {
                            queue.resize(next as usize + 1, Vec::new());
                        }
                        queue[next as usize].push(j);
                    }
                }
            }
            d += 1;
        }
        let mut done = 0;
        for _ in 0..60 {
            if done == wanted {
                break;
            }
            let s = self.land[rng.below(self.land.len())];
            if self.level[s] < 3 || drain[s] == FAR || !self.dry(s) {
                continue;
            }
            let path: Vec<usize> = std::iter::successors(Some(s), |&i| down[i]).take_while(|&i| self.dry(i)).collect();
            if path.len() < 7 {
                continue;
            }
            for (at, &i) in path.iter().enumerate() {
                self.water[i] = if at % 5 == 3 { Water::Ford } else { Water::River };
                self.level[i] = 1;
                self.down[i] = down[i].map(|j| j as u32);
            }
            for &i in path.iter().skip(3).step_by(5) {
                for j in self.grid.near(i) {
                    if self.water[j] == Water::Land && self.level[j] > 2 {
                        self.level[j] = 2;
                    }
                }
            }
            done += 1;
        }
    }

    /// Chaque terrain a sa part d'arbres, et chaque départ de quoi commencer.
    fn forests(&self, seed: u32, starts: &[usize], clearing: &[bool], rng: &mut Rng) -> Option<Vec<bool>> {
        let mut forest = vec![false; self.grid.len()];
        let woody = |i: usize| self.dry(i) && matches!(self.level[i], 2 | 3);
        let woods: Vec<usize> = self.land.iter().copied().filter(|&i| woody(i)).collect();
        let leafy: Vec<i32> = woods.iter().map(|&i| self.field(seed, i, 6, 3)).collect();
        let dense = Biome::ALL.map(|b| threshold(&leafy, nature(b).bare));
        for (&i, &v) in woods.iter().zip(&leafy) {
            forest[i] = v > dense[self.biome[i] as usize] && !clearing[i];
        }
        for &s in starts {
            let mut ring = self.grid.within(s, HOME_RADIUS + 3);
            ring.retain(|&j| !clearing[j] && woody(j));
            let (least, most) = nature(self.biome[s]).woods;
            if ring.len() < least {
                return None;
            }
            let mut count = ring.iter().filter(|&&j| forest[j]).count();
            let from = ring[rng.below(ring.len())];
            ring.sort_unstable_by_key(|&j| (self.grid.distance(j, from), j));
            for &j in &ring {
                if count < least && !forest[j] {
                    forest[j] = true;
                    count += 1;
                }
            }
            for &j in ring.iter().rev() {
                if count > most && forest[j] {
                    forest[j] = false;
                    count -= 1;
                }
            }
        }
        Some(forest)
    }
}

/// Pose les gisements un à un, chacun du côté du joueur à qui il revient.
struct Prospector<'a> {
    terrain: Terrain,
    land: Vec<usize>,
    fields: Vec<Vec<i32>>,
    clearing: Vec<bool>,
    taken: Vec<bool>,
    rng: &'a mut Rng,
}

impl Prospector<'_> {
    fn free(&self, i: usize) -> bool {
        let t = &self.terrain;
        t.walkable(i) && !self.taken[i] && !self.clearing[i] && t.water[i] == Water::Land && t.level[i] >= 2
    }

    fn place(&mut self, p: usize, kind: Deposit, cells: usize, lo: i32, hi: i32) -> Option<()> {
        let mine = |i: usize| self.fields.iter().all(|f| f[i] >= self.fields[p][i]);
        let mut spots: Vec<usize> =
            self.land.iter().copied().filter(|&i| (lo..=hi).contains(&self.fields[p][i]) && self.free(i) && mine(i)).collect();
        while !spots.is_empty() {
            let s = spots.remove(self.rng.below(spots.len()));
            let mut body = self.terrain.grid.within(s, 1);
            body.retain(|&j| self.free(j) && self.terrain.level[j] == self.terrain.level[s]);
            if body.len() < cells {
                continue;
            }
            for &j in &body[..cells] {
                self.terrain.deposit[j] = kind;
                self.terrain.forest[j] = false;
            }
            for j in self.terrain.grid.within(s, 2) {
                self.taken[j] = true;
            }
            return Some(());
        }
        None
    }
}

fn try_map(setup: &Setup, attempt: i32) -> Option<GameMap> {
    let homes = if setup.homes == Homes::Same { "=" } else { "" };
    let name = format!("{GENERATOR}:{}:{}{homes}:{}", setup.size.name(), setup.players, setup.seed);
    let mut rng = Rng::new(hash_int(hash_text(&name), attempt));
    let seeds: [u32; 6] = std::array::from_fn(|_| rng.draw());
    let mut draft = Draft::coast(setup.size, seeds[0]);
    draft.relief(seeds[1]);
    let starts = draft.starts(i32::from(setup.players), rng.below(24) as i32)?;
    let sites = draft.regions(seeds[4], &starts, setup, &mut rng);
    draft.relief(seeds[1]);
    draft.volcanoes(&sites, &starts, &mut rng)?;
    draft.level_homes(&starts);
    draft.rivers(setup.size.rivers(), seeds[3], &starts, &mut rng);
    draft.ponds(seeds[5], &starts);
    draft.shore(&starts);
    let n = draft.grid.len();
    let mut clearing = vec![false; n];
    for &s in &starts {
        for j in draft.grid.within(s, HOME_RADIUS) {
            clearing[j] = true;
        }
    }
    let forest = draft.forests(seeds[2], &starts, &clearing, &mut rng)?;
    let Draft { grid, level, water, biome, craters, down, land } = draft;
    let terrain = Terrain {
        grid,
        level,
        water,
        forest,
        deposit: vec![Deposit::None; n],
        biome,
        craters,
        down,
        low: vec![false; n],
        blocked: vec![false; n],
        walls: vec![0; n],
    };
    let fields: Vec<Vec<i32>> = starts.iter().map(|&s| terrain.flow_to(&[s])).collect();
    let gap = pairs(starts.len()).map(|(a, b)| fields[a][starts[b]]).min().filter(|gap| *gap < FAR)?;

    let mut work = Prospector { terrain, land, fields, clearing, taken: vec![false; n], rng: &mut rng };
    for k in 0..5 {
        for p in 0..starts.len() {
            if let Some(&(kind, cells, lo, hi)) = supplies(work.terrain.biome[starts[p]]).get(k) {
                work.place(p, kind, cells, lo, hi)?;
            }
        }
    }
    for (kind, cells, reach) in FRONTIER {
        let mid = gap * reach / 100;
        for p in 0..starts.len() {
            work.place(p, kind, cells, mid * 88 / 100, mid * 114 / 100)?;
        }
    }
    let mut terrain = work.terrain;
    let temper = Temper::draw(&format!("{name}:temper"), !terrain.craters.is_empty());
    if temper == Temper::Tides {
        strand(&mut terrain, &starts, setup.size.spits(), work.rng)?;
    }
    let posts = outposts(&mut terrain, &starts, &work.fields, gap, setup.size, work.rng)?;
    for &s in &starts {
        terrain.blocked[s] = true;
    }
    Some(GameMap { terrain, setup: setup.clone(), starts, posts, attempt, temper })
}

fn pairs(n: usize) -> impl Iterator<Item = (usize, usize)> {
    (0..n).flat_map(move |a| (a + 1..n).map(move |b| (a, b)))
}

/// Ce qui sépare le mieux loti du moins bien loti, en centièmes : 100, c'est l'égalité.
#[derive(Clone, Copy, Debug)]
pub struct Balance {
    pub lost_land: i32,
    pub rival: i32,
    pub room: i32,
    pub deposit: i32,
}

impl Balance {
    pub fn fair(&self) -> bool {
        self.lost_land <= 12 && self.rival <= 135 && self.room <= 135 && self.deposit <= 150
    }
}

fn spread(values: &[i32]) -> i32 {
    let (lo, hi) = (values.iter().min().copied().unwrap_or(0), values.iter().max().copied().unwrap_or(0));
    if lo <= 0 || hi >= FAR { FAR } else { hi * 100 / lo }
}

impl GameMap {
    /// La première île équitable de cette graine. Le réglage doit être `valid`.
    pub fn generate(setup: &Setup) -> Self {
        (0..ATTEMPTS)
            .filter_map(|attempt| try_map(setup, attempt))
            .find(Self::fair)
            .unwrap_or_else(|| panic!("aucune île équitable pour {setup:?}"))
    }

    /// À marée haute aussi, là où la mer monte.
    fn fair(&self) -> bool {
        let fair = |map: &Self| map.balance().is_some_and(|b| b.fair());
        fair(self) && (self.temper != Temper::Tides || fair(&self.flooded()))
    }

    /// Le terrain où ce joueur commence.
    pub fn home(&self, p: usize) -> Biome {
        self.terrain.biome[self.starts[p]]
    }

    /// La première case libre au pied d'un foyer.
    pub fn door(&self, p: usize) -> Option<usize> {
        self.terrain.grid.near(self.starts[p]).find(|&j| self.terrain.walkable(j))
    }

    /// `None` : deux départs ne communiquent pas.
    pub fn balance(&self) -> Option<Balance> {
        let t = &self.terrain;
        let doors: Vec<usize> = (0..self.starts.len()).map(|p| self.door(p)).collect::<Option<_>>()?;
        let fields: Vec<Vec<i32>> = doors.iter().map(|&d| t.flow_to(&[d])).collect();
        if pairs(doors.len()).any(|(a, b)| fields[a][doors[b]] == FAR) {
            return None;
        }
        let land: Vec<usize> = (0..t.grid.len()).filter(|&i| t.walkable(i)).collect();
        let lost = land.iter().filter(|&&i| fields[0][i] == FAR).count();
        let room: Vec<i32> = fields.iter().map(|f| land.iter().filter(|&&i| f[i] <= REACH).count() as i32).collect();
        let nearest = |p: usize| (0..doors.len()).filter(|&q| q != p).map(|q| fields[p][doors[q]]).min().unwrap_or(FAR);
        let rival: Vec<i32> = (0..doors.len()).map(nearest).collect();
        // Chaque terrain a ses propres réserves près du départ : on ne compare que ce qui est le même pour tous.
        let mut kinds = vec![Deposit::Coal, Deposit::Oil, Deposit::Uranium, Deposit::Crystal];
        if self.starts.iter().all(|&s| t.biome[s] == t.biome[self.starts[0]]) {
            kinds.extend([Deposit::Berries, Deposit::Stone, Deposit::Ore]);
        }
        let deposit = kinds.into_iter().map(|kind| {
            let around: Vec<usize> = (0..t.grid.len()).filter(|&i| t.deposit[i] == kind).flat_map(|i| t.grid.near(i)).collect();
            let best: Vec<i32> = fields.iter().map(|f| around.iter().map(|&j| f[j]).min().unwrap_or(FAR) + 40).collect();
            spread(&best)
        });
        Some(Balance {
            lost_land: (lost * 100 / land.len()) as i32,
            rival: spread(&rival),
            room: spread(&room),
            deposit: deposit.max().unwrap_or(FAR),
        })
    }

    pub fn hash(&self) -> u32 {
        let t = &self.terrain;
        let mut h = self.starts.iter().chain(&self.posts).fold(HASH, |h, &s| hash_int(h, s as i32));
        h = t.level.iter().fold(h, |h, &l| hash_int(h, i32::from(l)));
        h = t.water.iter().fold(h, |h, &w| hash_int(h, w as i32));
        h = t.forest.iter().fold(h, |h, &f| hash_int(h, i32::from(f)));
        h = t.deposit.iter().fold(h, |h, &d| hash_int(h, d as i32));
        h = t.biome.iter().fold(h, |h, &b| hash_int(h, b as i32));
        h = t.craters.iter().fold(h, |h, &c| hash_int(h, c as i32));
        h = t.low.iter().fold(hash_int(h, self.temper as i32), |h, &l| hash_int(h, i32::from(l)));
        t.blocked.iter().fold(h, |h, &b| hash_int(h, i32::from(b)))
    }
}
