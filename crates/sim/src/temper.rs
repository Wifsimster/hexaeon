//! Le caractère d'une île : une règle de plus, tirée avec elle, la même pour tous. Et la forêt, qui repousse partout.
//!
//! Les marées et les éruptions ne se rangent nulle part : elles se déduisent de l'île et du pas où l'on en est. La lave d'une
//! éruption est dans `lava`.

use serde::{Deserialize, Serialize};

use crate::ages::arms;
use crate::giant::{GIRTH, Giant};
use crate::grid::HEX;
use crate::land::UNIT_RADIUS;
use crate::mapgen::{Fog, GameMap, HOME_RADIUS, Rules};
use crate::math::{Rng, around, hash_int, hash_text, length};
use crate::terrain::{Deposit, FAR, MOUNTAIN, Terrain, Water};
use crate::trade::{POST_RADIUS, Post};
use crate::twist::Twist;
use crate::works::Make;
use crate::world::{Building, Event, Target, World};

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug, Default, Serialize, Deserialize)]
pub enum Temper {
    /// Île paisible : rien de plus.
    #[default]
    Calm,
    /// Grandes marées : la mer couvre les plages, puis s'en va.
    Tides,
    /// Forêt envahissante.
    Wild,
    /// Ce que l'on ne regarde plus se recouvre de brume.
    Mist,
    /// Les volcans se réveillent.
    Fire,
    /// Long hiver, qui finit par tout geler : voir `season`.
    Long,
}

impl Temper {
    pub const ALL: [Self; 6] = [Self::Calm, Self::Tides, Self::Wild, Self::Mist, Self::Fire, Self::Long];

    /// Le même tirage pour toutes les ébauches d'une graine : chaque caractère garde ainsi sa part.
    pub(crate) fn draw(name: &str, volcano: bool) -> Self {
        let mut rng = Rng::new(hash_text(name));
        loop {
            let temper = Self::ALL[rng.below(Self::ALL.len())];
            if temper != Self::Fire || volcano {
                return temper;
            }
        }
    }

    /// Ce qu'il en reste avec ces règles : sans brouillard, la brume n'a rien à recouvrir ; sans hiver, il n'est pas long.
    pub fn under(self, rules: &Rules) -> Self {
        let vain = match self {
            Self::Mist => rules.fog == Fog::Clear,
            Self::Long => !rules.plays(Twist::Winter),
            _ => false,
        };
        if vain || !rules.plays(Twist::Temper) { Self::Calm } else { self }
    }
}

// ------------------------------------------------------------ les marées

/// D'une marée haute à la suivante, le temps qu'elle reste, et combien de temps avant on la voit venir.
pub const TIDE: u32 = 3600;
pub const FLOOD: u32 = 800;
pub const SWELL: u32 = 400;
/// Aux derniers instants, la vague porte à terre ceux qui traînent encore : de tant par pas, plus vite qu'ils ne courent.
const SURGE: u32 = 80;
const CARRY: i32 = 230;
/// Un banc de sable relie deux plages à cette distance au plus, si le tour à pied coûte au moins cela.
const SPIT: i32 = 5;
const DETOUR: i32 = 130;
/// D'un foyer à la plage devant son rocher, au moins.
const OFFSHORE: i32 = 100;
/// Entre deux bancs de sable, en cases.
const APART: i32 = 9;

/// La mer en ce moment.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Tide {
    /// Elle couvre les plages.
    pub high: bool,
    /// Combien de pas avant qu'elle ne change.
    pub left: u32,
}

/// Où la mer va et vient : les plages, un rocher au large de chacun, et quelques bancs de sable qui raccourcissent la
/// côte. À marée haute, ce qui reste au sec tient d'un seul morceau. `None` : quelqu'un n'aurait pas son rocher.
pub(crate) fn strand(t: &mut Terrain, starts: &[usize], wanted: usize, rng: &mut Rng) -> Option<()> {
    let sea = |t: &Terrain, i: usize| t.grid.near(i).any(|j| t.water[j] == Water::Ocean);
    let beach: Vec<usize> =
        (0..t.grid.len()).filter(|&i| t.walkable(i) && t.water[i] == Water::Land && t.level[i] == 1 && sea(t, i)).collect();
    skerries(t, starts, &beach, rng)?;
    let mut spits: Vec<(i32, Vec<usize>)> = beach.iter().step_by(3).filter_map(|&a| spit(t, a)).collect();
    spits.sort_by_key(|(gain, path)| (-gain, path[0]));
    let mut laid: Vec<usize> = Vec::new();
    for (_, path) in spits {
        let far = |i: usize, all: &[usize], least: i32| all.iter().all(|&j| t.grid.distance(i, j) >= least);
        let open = path.iter().all(|&i| t.water[i] == Water::Ocean && !t.grid.near(i).any(|j| t.low[j]));
        if open && laid.len() < wanted && path.iter().all(|&i| far(i, &laid, APART) && far(i, starts, HOME_RADIUS + 3)) {
            laid.push(path[path.len() / 2]);
            for i in path {
                (t.water[i], t.level[i], t.low[i]) = (Water::Ford, 1, true);
            }
        }
    }
    beach.into_iter().for_each(|i| t.low[i] = true);
    reopen(t);
    Some(())
}

/// Un rocher de pierre ou de minerai par joueur, tous à la même distance de marche. La mer monte autour, et l'on n'y
/// travaille qu'à marée basse.
fn skerries(t: &mut Terrain, starts: &[usize], beach: &[usize], rng: &mut Rng) -> Option<()> {
    let ocean = |t: &Terrain, i: usize| t.water[i] == Water::Ocean;
    let fields: Vec<Vec<i32>> = starts.iter().map(|&s| t.flow_to(&[s])).collect();
    // Pour chacun : le chemin jusqu'à la plage, le milieu du rocher, et la case de sable qui y mène.
    let spots = |t: &Terrain, p: usize| {
        let mut all = Vec::new();
        for &b in beach.iter().filter(|&&b| fields[p][b] < FAR && fields.iter().all(|f| f[b] >= fields[p][b])) {
            for c in t.grid.within(b, 3).into_iter().filter(|&c| t.grid.distance(b, c) == 3) {
                let clear = t.grid.near(c).count() == 6 && t.grid.within(c, 1).into_iter().all(|j| ocean(t, j));
                let mut steps = t.grid.near(b).filter(|&j| ocean(t, j) && t.grid.distance(j, c) == 2);
                if let Some(step) = steps.next().filter(|_| clear) {
                    all.push((fields[p][b], c, step, b));
                }
            }
        }
        all
    };
    let nearest: Vec<i32> = (0..starts.len()).map(|p| spots(t, p).iter().map(|s| s.0).min()).collect::<Option<_>>()?;
    let far = nearest.into_iter().max()?.max(OFFSHORE);
    let kind = if rng.below(2) == 0 { Deposit::Stone } else { Deposit::Ore };
    for p in 0..starts.len() {
        let mut best = spots(t, p);
        best.retain(|s| (s.0 - far).abs() <= 12);
        let (_, c, step, b) = *best.get(rng.below(best.len().max(1)))?;
        let mut ring: Vec<usize> = t.grid.near(c).collect();
        for &i in ring.iter().chain([&c, &step]) {
            (t.water[i], t.level[i], t.low[i]) = (Water::Ford, 1, true);
        }
        // La roche au milieu et du côté du large, le sable vers la terre.
        ring.sort_unstable_by_key(|&j| (-t.grid.distance(j, b), j));
        for &i in ring[..2].iter().chain([&c]) {
            t.deposit[i] = kind;
        }
    }
    Some(())
}

/// Le banc de sable le plus utile qui parte de cette plage : ce qu'il fait gagner, et ses cases.
fn spit(t: &Terrain, a: usize) -> Option<(i32, Vec<usize>)> {
    let ocean = |i: usize| t.water[i] == Water::Ocean;
    let mut from: Vec<(usize, usize)> = vec![(a, a)];
    let mut across = Vec::new();
    let mut k = 0;
    while k < from.len() {
        let i = from[k].0;
        k += 1;
        for j in t.grid.near(i).filter(|&j| t.grid.distance(a, j) < SPIT) {
            if from.iter().any(|(seen, _)| *seen == j) {
                continue;
            }
            if ocean(j) {
                from.push((j, i));
            } else if i != a && t.walkable(j) && t.level[j] == 1 && t.water[j] == Water::Land {
                across.push((j, i));
            }
        }
    }
    if across.is_empty() {
        return None;
    }
    let walk = t.flow_to(&[a]);
    let (gain, end) = across.into_iter().filter(|(b, _)| walk[*b] < FAR).map(|(b, i)| (walk[b], i)).max()?;
    let back = |i: usize| from.iter().find(|(j, _)| *j == i).map(|(_, i)| *i).filter(|&i| i != a);
    (gain >= DETOUR).then(|| (gain, std::iter::successors(Some(end), |&i| back(i)).collect()))
}

/// Rend au sec les plages par où il faut passer pour que personne ne se retrouve seul sur un bout de terre.
fn reopen(t: &mut Terrain) {
    loop {
        let mut dry = t.clone();
        (0..t.grid.len()).filter(|&i| t.low[i]).for_each(|i| dry.blocked[i] = true);
        let parts = dry.regions();
        let main = crate::land::largest(&parts).0;
        // D'un morceau perdu, le plus court chemin de plages jusqu'au reste de l'île.
        let lost: Vec<usize> = (0..t.grid.len()).filter(|&i| parts[i] != 0 && parts[i] != main).collect();
        let home = t.flow_to(&(0..t.grid.len()).filter(|&i| parts[i] == main).collect::<Vec<_>>());
        let Some(&first) = lost.iter().min_by_key(|&&i| (home[i], i)).filter(|&&i| home[i] < FAR) else { return };
        let mut i = first;
        while parts[i] != main {
            t.low[i] = false;
            let Some(j) = t.open(i).min_by_key(|&j| (home[j], j)).filter(|&j| home[j] < home[i]) else { return };
            i = j;
        }
    }
}

// ------------------------------------------------------------ les éruptions

/// D'une éruption à la suivante, à peu près, et ce que le hasard y change.
const ERUPTION: u32 = 5400;
const WHIM: u32 = 600;
/// Le volcan gronde, puis les bombes tombent l'une après l'autre.
pub const RUMBLE: u32 = 500;
pub const SALVO: u32 = 600;
/// Combien, par volcan : à la première éruption, puis de plus à chaque fois, tant de fois.
const BOMBS: u32 = 20;
const MORE: (u32, u32) = (4, 3);
/// Où elles tombent, compté du milieu du volcan ; et jamais aussi près d'un foyer.
const NEAR: i32 = 5 * HEX;
const FURTHEST: i32 = 10 * HEX;
const SPARED: i32 = 6 * HEX;
/// Ce qu'une bombe brûle autour d'elle. En plein dessus, un colon n'en réchappe pas ; plus loin, il y laisse la moitié.
pub const BLAST: i32 = 1500;
const HEART: i32 = 900;
const BURN: i32 = 48;
/// Ce qu'elle ôte à un bâtiment de l'âge de pierre, et autant de plus que valent les murs des époques suivantes : deux abattent
/// une maison.
const CRUSH: i32 = 210;
/// Les cendres nourrissent les champs là où tombent les bombes, et pas plus loin : né sur le volcan ou non, il faut aller
/// cultiver à son pied, à ses risques. Et combien de temps.
pub const ASHES: i32 = FURTHEST;
pub const FERTILE: u32 = 3600;

/// Une bombe, l'endroit où elle tombe et à quel pas.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Bomb {
    pub x: i32,
    pub z: i32,
    pub land: u32,
}

/// La dernière éruption, finie ou non.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Eruption {
    /// Quand le volcan s'est mis à gronder.
    pub start: u32,
    pub(crate) rank: u32,
}

impl Eruption {
    /// Les bombes sont toutes tombées à ce pas-là.
    pub fn end(&self) -> u32 {
        self.start + RUMBLE + SALVO
    }

    fn last(luck: u32, tick: u32) -> Option<Self> {
        let start = |n: u32| ERUPTION * (n + 1) + hash_int(luck, n as i32) % WHIM - WHIM / 2;
        let n = tick / ERUPTION;
        (n.saturating_sub(2)..=n).rev().map(|n| Self { start: start(n), rank: n }).find(|e| e.start <= tick)
    }
}

// ------------------------------------------------------------ la forêt

/// Une jeune pousse : on la voit, mais elle ne compte pas encore comme un arbre.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Sapling {
    pub cell: u32,
    pub born: u32,
    pub ripe: u32,
}

impl Sapling {
    /// Où elle en est, en millièmes.
    pub fn grown(&self, tick: u32) -> u32 {
        (tick.saturating_sub(self.born) * 1000 / (self.ripe - self.born).max(1)).min(1000)
    }
}

/// On fait le tour des cases en autant de pas.
const ROUND: u32 = 200;
/// Une souche redevient un bois en ce temps, et ce que le hasard y ajoute : quatre à six minutes.
const REGROW: (u32, u32) = (4800, 2400 - ROUND);
/// La forêt envahissante est bien plus pressée. À chaque tour, une case en lisière sur tant se laisse gagner.
const INVADE: (u32, u32) = (900, 600);
const EDGE: u32 = 14;
/// Du mur d'un bâtiment au milieu d'un bois : d'ordinaire, et quand la forêt envahit tout. Autour d'un foyer, chacun
/// débroussaille aussi loin : la place y est la même pour tous.
const YARD: [i32; 2] = [2600, 1150];
const HOME_YARD: i32 = 10 * HEX;
/// Un sol aussi battu ne laisse rien pousser.
const TRODDEN: i32 = 150;

// ------------------------------------------------------------ la brume

/// Combien de secondes ce que l'on ne regarde plus reste sur la carte.
pub const FADE: u8 = 90;

impl GameMap {
    /// Le hasard de cette île, pour tout ce qui lui arrive.
    pub(crate) fn luck(&self) -> u32 {
        hash_int(hash_text(&self.setup.seed), self.attempt)
    }

    /// La même île à marée haute.
    pub(crate) fn flooded(&self) -> Self {
        let mut map = self.clone();
        for i in 0..map.terrain.low.len() {
            map.terrain.blocked[i] |= map.terrain.low[i];
        }
        map
    }

    /// Les bombes d'une éruption, dans l'ordre de leur chute.
    fn bombs(&self, eruption: Eruption) -> Vec<Bomb> {
        let grid = &self.terrain.grid;
        let mut bombs = Vec::new();
        for (c, &crater) in self.terrain.craters.iter().enumerate() {
            let mut rng = Rng::new(hash_int(hash_int(self.luck(), eruption.rank as i32), c as i32));
            let many = BOMBS + MORE.0 * eruption.rank.min(MORE.1);
            for k in 0..many {
                let (x, z) = grid.center(crater);
                let (x, z) = around(x, z, rng.below(24) as i32, NEAR + rng.below((FURTHEST - NEAR) as usize) as i32);
                let mut aside = || rng.below(900) as i32 - 450;
                let (x, z) = (x + aside(), z + aside());
                let land = eruption.start + RUMBLE + k * SALVO / many + rng.draw() % (SALVO / many);
                let home = |&s: &usize| {
                    let (hx, hz) = grid.center(s);
                    length(hx - x, hz - z) < SPARED
                };
                let ground = grid.cell_at(x, z).is_some_and(|i| self.terrain.walkable(i));
                if ground && !self.starts.iter().any(home) {
                    bombs.push(Bomb { x, z, land });
                }
            }
        }
        bombs.sort_by_key(|b| b.land);
        bombs
    }

    /// Au pied d'un volcan, là où tout tombe ; mais jamais près d'un foyer.
    pub(crate) fn foothill(&self, x: i32, z: i32) -> bool {
        let near = |&c: &usize, r: i32| {
            let (cx, cz) = self.terrain.grid.center(c);
            length(cx - x, cz - z) < r
        };
        self.terrain.craters.iter().any(|c| near(c, FURTHEST)) && !self.starts.iter().any(|s| near(s, SPARED))
    }
}

impl World {
    /// Le caractère de l'île, avec les règles de cette partie.
    pub fn temper(&self) -> Temper {
        self.map.temper.under(&self.rules)
    }

    /// `None` : ici, la mer ne bouge pas.
    pub fn tide(&self) -> Option<Tide> {
        (self.temper() == Temper::Tides).then(|| {
            let at = self.tick % TIDE;
            let high = at >= TIDE - FLOOD;
            Tide { high, left: if high { TIDE - at } else { TIDE - FLOOD - at } }
        })
    }

    /// La dernière éruption. `None` : il n'y en a pas encore eu, ou il n'y en aura pas.
    pub fn eruption(&self) -> Option<Eruption> {
        (self.temper() == Temper::Fire).then(|| Eruption::last(self.map.luck(), self.tick)).flatten()
    }

    /// Les bombes qui vont tomber.
    pub fn bombs(&self) -> Vec<Bomb> {
        let Some(eruption) = self.eruption().filter(|e| self.tick <= e.end()) else { return vec![] };
        let mut bombs = self.map.bombs(eruption);
        bombs.retain(|b| b.land >= self.tick);
        bombs
    }

    /// Les cendres d'une éruption récente nourrissent-elles le sol ici ? Sa lave aussi, là où elle a passé.
    pub fn ashes(&self, x: i32, z: i32) -> bool {
        let near = |&c: &usize| {
            let (cx, cz) = self.map.terrain.grid.center(c);
            length(cx - x, cz - z) < ASHES
        };
        self.eruption().is_some_and(|e| (e.end()..e.end() + FERTILE).contains(&self.tick))
            && (self.map.terrain.craters.iter().any(near) || self.poured(x, z))
    }

    /// La mer est sur cette case, ou va la prendre d'un instant à l'autre.
    pub(crate) fn awash(&self, cell: usize) -> bool {
        self.land.terrain.low[cell] && self.tide().is_some_and(|t| t.high || t.left <= SURGE)
    }

    /// Vaut-il mieux ne pas rester là ? La mer arrive, ou une bombe, ou la lave.
    pub(crate) fn perils(&self) -> impl Fn(i32, i32) -> bool + '_ {
        let sea = self.tide().is_some_and(|t| !t.high && t.left < SWELL);
        let (bombs, scalding) = (self.bombs(), self.scalding());
        move |x, z| {
            sea && self.land.cell(x, z).is_some_and(|c| self.land.terrain.low[c])
                || bombs.iter().any(|b| length(b.x - x, b.z - z) < BLAST + UNIT_RADIUS)
                || scalding(x, z)
        }
    }

    /// Ce que l'île fait d'elle-même en un pas.
    pub(crate) fn stir(&mut self) {
        match self.temper() {
            Temper::Tides => self.ebb(),
            Temper::Fire => {
                self.bombard();
                self.sear();
            }
            _ => {}
        }
        self.sprout();
    }

    /// La mer pousse vers la terre ceux qui traînent sur la plage, puis la couvre ; plus tard, elle la rend.
    fn ebb(&mut self) {
        let Some(tide) = self.tide() else { return };
        if !tide.high && tide.left <= SURGE {
            for u in &mut self.units {
                let Some((x, z)) = self.land.ashore(u.x, u.z) else { continue };
                let far = length(x - u.x, z - u.z).max(1);
                let step = CARRY.min(far);
                let to = (u.x + (x - u.x) * step / far, u.z + (z - u.z) * step / far);
                if let Some(step) = self.land.slide((u.x, u.z), to, to) {
                    (u.x, u.z) = step;
                }
            }
        }
        if tide.high != self.land.flooded() {
            self.land.flood(tide.high);
            // Plus personne sur une case que la mer vient de prendre.
            for u in &mut self.units {
                if let Some((x, z)) = self.land.refuge(u.x, u.z) {
                    (u.x, u.z, u.goal) = (x, z, None);
                }
            }
        }
    }

    fn bombard(&mut self) {
        let tick = self.tick;
        for bomb in self.bombs().into_iter().filter(|b| b.land == tick) {
            let near = |x: i32, z: i32, r: i32| length(x - bomb.x, z - bomb.z) < BLAST + r;
            // Autant de moins loin du milieu, et autant de plus que valent les armes de son époque.
            let burn = |x: i32, z: i32| if near(x, z, HEART - BLAST) { BURN } else { BURN / 2 };
            let folk = self.units.iter().filter(|u| u.hp > 0 && near(u.x, u.z, 0));
            let folk = folk.map(|u| (Target::Unit(u.id), burn(u.x, u.z) * arms(u.age) / 100));
            let walls = self.buildings.iter().filter(|b| b.hp > 0 && near(b.x, b.z, b.make.plan().radius - HEX / 2));
            let walls = walls.map(|b| (Target::Building(b.id), CRUSH * b.full() / b.make.plan().hp));
            let beasts = self.fauna.beasts.iter().filter(|b| !b.dead() && near(b.x, b.z, 0));
            let beasts = beasts.map(|b| (Target::Beast(b.id), burn(b.x, b.z)));
            let hit: Vec<(Target, i32)> = folk.chain(walls).chain(beasts).collect();
            for (on, harm) in hit {
                self.hurt(on, None, harm, harm);
            }
            self.events.push(Event::Blast { x: bomb.x, z: bomb.z });
        }
    }

    /// Une part des cases à chaque pas : une pousse sort, grandit, ou se fait écraser.
    fn sprout(&mut self) {
        let wild = self.temper() == Temper::Wild;
        let luck = self.map.luck();
        let first = (self.tick % ROUND) as usize;
        for cell in (first..self.land.grid().len()).step_by(ROUND as usize) {
            let known = self.saplings.binary_search_by_key(&(cell as u32), |s| s.cell);
            match known {
                Ok(k) if !self.lets_grow(cell, wild) => {
                    self.saplings.remove(k);
                }
                Ok(k) if self.saplings[k].ripe <= self.tick => {
                    self.saplings.remove(k);
                    self.land.wood(cell);
                    self.events.push(Event::Grown(cell as u32));
                }
                Ok(_) => {}
                Err(k) => {
                    let chance = hash_int(hash_int(luck, cell as i32), self.tick as i32);
                    // Une souche repart toujours ; ailleurs, la forêt gagne de proche en proche.
                    let stump = self.map.terrain.forest[cell];
                    let edge = || self.land.grid().near(cell).any(|j| self.land.terrain.forest[j]);
                    if (stump || wild && chance.is_multiple_of(EDGE)) && edge() && self.lets_grow(cell, wild) {
                        let (least, more) = if wild { INVADE } else { REGROW };
                        let ripe = self.tick + least + (chance >> 8) % more;
                        self.saplings.insert(k, Sapling { cell: cell as u32, born: self.tick, ripe });
                    }
                }
            }
        }
    }

    /// Personne n'y bâtit, ni n'y passe souvent, et la terre n'y est pas salie.
    fn lets_grow(&self, cell: usize, wild: bool) -> bool {
        let t = &self.land.terrain;
        let (x, z) = t.grid.center(cell);
        let bare = t.water[cell] == Water::Land
            && (2..MOUNTAIN).contains(&t.level[cell])
            && t.deposit[cell] == Deposit::None
            && !t.forest[cell]
            && !t.blocked[cell];
        let quiet = |(x, z): (i32, i32)| self.trails.at(x, z) < TRODDEN;
        let clean = !self.sooted(cell);
        let yard = |b: &Building| if wild && b.make == Make::Hearth { HOME_YARD } else { YARD[usize::from(wild)] };
        let apart = |b: &Building| length(x - b.x, z - b.z) - b.make.plan().radius > yard(b);
        let stall = |p: &Post| length(x - p.x, z - p.z) - POST_RADIUS > YARD[usize::from(wild)];
        let hill = |g: &Giant| length(x - g.nest.0, z - g.nest.1) > GIRTH + HEX;
        bare && clean
            && self.giant.iter().all(hill)
            && self.buildings.iter().all(apart)
            && self.posts.iter().all(stall)
            && quiet((x, z))
            && (0..6).all(|k| quiet(around(x, z, k * 4, HEX * 6 / 10)))
    }
}
