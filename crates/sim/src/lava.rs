//! La lave. À chaque éruption, les cratères débordent : une coulée descend le relief, case par case, jusqu'à la première eau.
//! Ce qu'elle prend brûle et reste fermé le temps de refroidir ; puis c'est de la roche noire, où tout repousse mieux. Tous les
//! chiffres sont ici.
//!
//! Son trajet se déduit de l'île et de l'éruption. Seul se range l'endroit où une eau l'a arrêtée : elle ne repart pas quand
//! cette eau s'en va.

use crate::labor::ARM;
use crate::land::{Spot, UNIT_RADIUS};
use crate::mapgen::GameMap;
use crate::math::{hash_int, length};
use crate::temper::{Eruption, FERTILE, RUMBLE};
use crate::terrain::{Terrain, Water};
use crate::walk::Goal;
use crate::works::Make;
use crate::world::{Building, Event, Target, Task, Unit, World};

/// Jamais plus de coulées à la fois sur l'île, ni plus longues.
const FLOWS: usize = 3;
const LONG: usize = 14;
/// Une coulée qui prend autant de cases avant la première eau convient : on n'essaie pas l'autre versant. Plus courte que cela,
/// elle ne quitterait pas le cône.
const FINE: usize = 7;
const SHORT: usize = 4;
/// Combien de pas on essaie avant de se contenter de ce que l'on a.
const TRIED: usize = 400;
/// Jamais à moins de tant de cases d'un foyer de départ.
const SHY: i32 = 5;
/// Pour que chaque coulée ait son hasard.
const SALT: i32 = 7919;
/// Dans les derniers instants du grondement, on quitte déjà tout le trajet ; en marche, on s'arrête devant la case qui va être
/// prise en autant de pas.
const HASTE: u32 = 120;
const SOON: u32 = 2 * Lava::PACE;
/// Du milieu de la case que prend la tête, jusqu'où l'on se brûle, et ce que l'on y laisse, en centièmes.
const SCALD: i32 = 1500;
const BLISTER: i32 = 35;
/// Personne ne survit dessous.
const DEADLY: i32 = 100_000;
/// Du bord d'un bâtiment au milieu d'une case brûlante : elle le touche. Il en souffre tous les tant de pas.
const LICKS: i32 = 1050;
const BITE: u32 = 10;
/// En combien de pas il y passe : sept secondes, ou trente s'il est fait pour tenir.
const HOLDS: [u32; 2] = [140, 600];
/// Rien n'arrête celle-là.
const FREE: u16 = u16::MAX;

/// Tout a refroidi bien avant que les cendres ne soient bues.
const _: () = assert!(Lava::PACE * LONG as u32 + Lava::HOT < FERTILE);

/// Une coulée, telle qu'elle est maintenant.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Lava {
    /// Les cases, du bord du cratère à son bout. Rien n'y change de toute l'éruption : elle peut donc entrer dans une rivière,
    /// que la lave ne suivra que si son lit est à sec.
    pub path: Vec<u32>,
    pub crater: u32,
    /// Le pas où elle déborde.
    pub start: u32,
    /// Combien de cases elle prendra vraiment.
    pub reach: u16,
    /// Elle finit dans l'eau : celle de `path[reach]`, sauf si une vague est venue la couper en deux.
    pub quenched: bool,
}

impl Lava {
    /// Ce que met la tête à prendre une case, en pas, et le temps que cette case reste ensuite brûlante.
    pub const PACE: u32 = 35;
    pub const HOT: u32 = 900;

    /// Depuis combien de pas elle déborde. `None` : le volcan gronde encore.
    pub fn head(&self, tick: u32) -> Option<u32> {
        tick.checked_sub(self.start)
    }

    /// Les cases qu'elle a prises, ou va prendre.
    pub fn taken(&self) -> &[u32] {
        &self.path[..usize::from(self.reach)]
    }

    /// Quand elle prend la case de ce rang.
    fn due(&self, rank: usize) -> u32 {
        self.start + rank as u32 * Self::PACE
    }

    /// Cette case brûle-t-elle encore, une fois prise ?
    fn burns(&self, rank: usize, tick: u32) -> bool {
        self.due(rank) < tick && tick <= self.due(rank) + Self::HOT
    }

    /// Combien de cases la tête a dépassées avant ce pas, si rien ne l'arrête.
    fn passed(&self, tick: u32) -> usize {
        self.path.len().min(tick.saturating_sub(self.start).div_ceil(Self::PACE) as usize)
    }

    /// Celles qui restent à prendre.
    fn ahead(&self, tick: u32) -> &[u32] {
        &self.taken()[self.passed(tick).min(usize::from(self.reach))..]
    }
}

/// Les coulées de la dernière éruption, et le rang où une eau a arrêté chacune.
#[derive(Clone, Default)]
pub(crate) struct Spill {
    start: u32,
    lavas: Vec<Lava>,
    pub(crate) stops: Vec<u16>,
}

impl GameMap {
    /// Les coulées d'une éruption, une par cratère, puis deux, puis trois, mais jamais plus de trois en tout.
    fn spill(&self, eruption: Eruption) -> Spill {
        let (craters, rank) = (&self.terrain.craters, eruption.rank as usize);
        let start = eruption.start + RUMBLE;
        let mut lavas: Vec<Lava> = Vec::new();
        for nth in 0..craters.len() * (rank + 1).min(FLOWS) {
            if lavas.len() == FLOWS {
                break;
            }
            let crater = craters[(nth + rank) % craters.len()];
            let others: Vec<u32> = lavas.iter().flat_map(|l| l.path.iter().copied()).collect();
            let luck = hash_int(hash_int(self.luck(), eruption.rank as i32), SALT + nth as i32);
            if let Some(path) = self.pour(crater, &others, luck) {
                let reach = path.len() as u16;
                lavas.push(Lava { path, crater: crater as u32, start, reach, quenched: false });
            }
        }
        Spill { start, stops: vec![FREE; lavas.len()], lavas }
    }

    /// Le trajet d'une coulée : par le versant que le hasard désigne, ou par un autre si elle y tournait court.
    fn pour(&self, crater: usize, others: &[u32], luck: u32) -> Option<Vec<u32>> {
        let grid = &self.terrain.grid;
        let mut lips: Vec<usize> = grid.near(crater).filter(|&c| !touches(&self.terrain, c, others)).collect();
        lips.sort_unstable_by_key(|&c| (hash_int(luck, c as i32), c));
        let dry = |path: &[u32]| path.iter().take_while(|c| self.terrain.water[**c as usize] == Water::Land).count();
        let mut best = (0, Vec::new());
        for lip in lips {
            let path = self.descend(crater, lip, others, luck);
            best = best.max((dry(&path), path));
            if best.0 >= FINE {
                break;
            }
        }
        Some(best.1).filter(|path| path.len() >= SHORT)
    }

    /// Du bord du cratère vers le bas, de proche en proche. Dans un creux sans issue, elle reprend d'un peu plus haut.
    fn descend(&self, crater: usize, lip: usize, others: &[u32], luck: u32) -> Vec<u32> {
        let t = &self.terrain;
        let mut path = vec![lip as u32];
        let mut ways = vec![self.slopes(crater, &path, others, luck)];
        let mut best = path.clone();
        for _ in 0..TRIED {
            let last = path[path.len() - 1] as usize;
            // La mer et les mares ne mènent nulle part.
            let ends = t.water[last] == Water::Ocean || t.water[last] == Water::River && t.down[last].is_none();
            if path.len() == LONG || ends {
                return path;
            }
            if let Some(next) = ways.last_mut().and_then(Vec::pop) {
                path.push(next);
                ways.push(self.slopes(crater, &path, others, luck));
                if path.len() > best.len() {
                    best.clone_from(&path);
                }
            } else if path.len() > 1 {
                path.pop();
                ways.pop();
            } else {
                break;
            }
        }
        best
    }

    /// Par où elle peut continuer, le mieux en dernier : au plus bas, puis en s'éloignant du cratère, puis au hasard.
    fn slopes(&self, crater: usize, path: &[u32], others: &[u32], luck: u32) -> Vec<u32> {
        let t = &self.terrain;
        let here = path[path.len() - 1] as usize;
        let new = |c: usize| !path.contains(&(c as u32)) && !others.contains(&(c as u32)) && !t.craters.contains(&c);
        let spared = |c: usize| self.starts.iter().all(|&s| t.grid.distance(s, c) >= SHY);
        // Dans une rivière, elle suit le lit.
        if t.water[here] != Water::Land {
            return t.down[here].filter(|&c| new(c as usize) && spared(c as usize)).into_iter().collect();
        }
        let far = |c: usize| t.grid.distance(c, crater);
        // Elle ne se frôle pas elle-même, et laisse les comptoirs où ils sont.
        let behind = &path[..path.len() - 1];
        let stall = |c: usize| self.posts.iter().any(|&p| t.grid.distance(p, c) <= 1);
        let open = |c: usize| {
            new(c) && t.level[c] <= t.level[here] && spared(c) && !stall(c) && !touches(t, c, behind) && !touches(t, c, others)
        };
        let mut ways: Vec<usize> = t.grid.near(here).filter(|&c| open(c)).collect();
        ways.sort_unstable_by_key(|&c| std::cmp::Reverse((t.level[c], far(c) <= far(here), hash_int(luck, c as i32), c)));
        ways.into_iter().map(|c| c as u32).collect()
    }
}

/// Cette case est-elle l'une de celles-là, ou contre l'une d'elles ?
fn touches(t: &Terrain, cell: usize, all: &[u32]) -> bool {
    all.contains(&(cell as u32)) || t.grid.near(cell).any(|j| all.contains(&(j as u32)))
}

impl Building {
    /// Bâti pour tenir : une Merveille, un foyer, une caserne ou le château qu'elle devient.
    fn staunch(&self) -> bool {
        matches!(self.make, Make::Hearth | Make::Barracks | Make::Wonder)
    }
}

impl World {
    /// Les coulées de l'île, du début du grondement jusqu'à la fin du temps des cendres. Vide sinon.
    pub fn lavas(&self) -> Vec<Lava> {
        self.spill.lavas.clone()
    }

    /// Cette case est-elle brûlante ? On n'y passe pas, et l'on n'y bâtit pas.
    pub fn molten(&self, cell: usize) -> bool {
        self.land.molten(cell)
    }

    /// La lave touche ce bâtiment, ou va le toucher.
    pub fn doomed(&self, b: &Building) -> bool {
        self.engulfs(b.make, b.x, b.z)
    }

    /// Et s'il était là ?
    pub(crate) fn engulfs(&self, make: Make, x: i32, z: i32) -> bool {
        let ahead = self.spill.lavas.iter().flat_map(|l| l.ahead(self.tick));
        ahead.chain(self.land.hot()).any(|&c| self.licks(make, (x, z), c))
    }

    fn licks(&self, make: Make, (x, z): (i32, i32), cell: u32) -> bool {
        let (cx, cz) = self.land.grid().center(cell as usize);
        length(cx - x, cz - z) < make.plan().radius + LICKS
    }

    /// Le brûle-t-elle en ce moment ?
    pub(crate) fn licked(&self, b: &Building) -> bool {
        self.land.hot().iter().any(|&c| self.licks(b.make, (b.x, b.z), c))
    }

    /// A-t-elle coulé là, chaude ou froide ?
    pub(crate) fn poured(&self, x: i32, z: i32) -> bool {
        let taken = |c: usize| self.spill.lavas.iter().any(|l| l.taken().contains(&(c as u32)));
        !self.spill.lavas.is_empty() && self.land.cell(x, z).is_some_and(taken)
    }

    /// Le milieu des cases qu'elle va prendre en autant de pas.
    fn coming(&self, soon: u32) -> impl Iterator<Item = (i32, i32)> + '_ {
        let tick = self.tick;
        let lavas = self.spill.lavas.iter().filter(move |l| l.start <= tick + soon);
        lavas.flat_map(move |l| l.ahead(tick)).map(|&c| self.land.grid().center(c as usize))
    }

    /// Celles devant lesquelles on s'arrête.
    pub(crate) fn brink(&self) -> Vec<(i32, i32)> {
        let tick = self.tick;
        let due = move |l: &Lava, k: usize| l.due(l.passed(tick) + k) <= tick + SOON;
        let cells = self.spill.lavas.iter().flat_map(|l| l.ahead(tick).iter().enumerate().filter(move |(k, _)| due(l, *k)));
        cells.map(|(_, &c)| self.land.grid().center(c as usize)).collect()
    }

    /// Vaut-il mieux ne pas rester là ? Sur la case brûlante, sur la suivante, et dès les derniers instants du grondement sur
    /// tout ce qu'il lui reste à prendre.
    pub(crate) fn scalding(&self) -> impl Fn(i32, i32) -> bool + '_ {
        let coming: Vec<(i32, i32)> = self.coming(HASTE).collect();
        move |x, z| scalds(&coming, x, z) || self.land.cell(x, z).is_some_and(|c| self.molten(c))
    }

    /// Se brûlerait-on bientôt à cette distance de là ? On n'y travaille pas, on attend à côté.
    pub(crate) fn exposed(&self, (x, z): (i32, i32), r: i32) -> bool {
        self.coming(HASTE).any(|(cx, cz)| length(cx - x, cz - z) < r + SCALD + UNIT_RADIUS)
    }

    /// De même, pour qui se tient au pied de ce bâtiment.
    pub(crate) fn beset(&self, b: &Building) -> bool {
        self.exposed((b.x, b.z), b.make.plan().radius + ARM)
    }

    /// Qui travaille là où elle va passer s'en écarte de lui-même, et reprendra ensuite ; qui n'a rien à faire aussi. Seul reste
    /// celui qui se bat, ou à qui l'on a dit de tenir.
    pub(crate) fn shy(&mut self) -> Vec<bool> {
        let coming: Vec<(i32, i32)> = self.coming(HASTE).collect();
        if coming.is_empty() {
            return vec![];
        }
        let minds = |u: &Unit| match u.task {
            Task::Gather(..) | Task::Work(_) | Task::Build(_) | Task::Mend(_) | Task::Dig(_) | Task::Haul => true,
            Task::Idle => u.foe.is_none(),
            _ => false,
        };
        let mut away = vec![false; self.units.len()];
        for (k, away) in away.iter_mut().enumerate() {
            let u = &self.units[k];
            if u.hp <= 0 || !minds(u) || !scalds(&coming, u.x, u.z) {
                continue;
            }
            *away = true;
            // Il y va déjà.
            if u.goal.is_some_and(|g| g.reach() == 0 && !scalds(&coming, g.x, g.z)) {
                continue;
            }
            let lee = self.land.lee(u.x, u.z, |x, z| !scalds(&coming, x, z));
            let u = &mut self.units[k];
            (u.goal, u.lost) = (lee.map(|(cell, x, z)| Goal::to(x, z, Spot::Cell(cell as u32), 0)), 0);
        }
        away
    }

    /// La tête avance, et ce qu'elle touche brûle.
    pub(crate) fn sear(&mut self) {
        let tick = self.tick;
        let head = |l: &Lava| {
            let since = l.head(tick).filter(|since| since.is_multiple_of(Lava::PACE))?;
            l.taken().get((since / Lava::PACE) as usize).copied()
        };
        let heads: Vec<u32> = self.spill.lavas.iter().filter_map(head).collect();
        for cell in heads {
            self.engulf(cell);
        }
        if tick.is_multiple_of(BITE) && !self.land.hot().is_empty() {
            let burns = |b: &&Building| b.hp > 0 && self.licked(b);
            let part = |b: &Building| b.full() * BITE as i32 / HOLDS[usize::from(b.staunch())] as i32 + 1;
            let hit: Vec<(u32, i32)> = self.buildings.iter().filter(burns).map(|b| (b.id, part(b))).collect();
            for (id, raze) in hit {
                self.hurt(Target::Building(id), None, 0, raze);
            }
        }
    }

    /// Elle prend cette case : qui y est meurt, qui est à côté se brûle, et les arbres partent en fumée.
    fn engulf(&mut self, cell: u32) {
        let (cx, cz) = self.land.grid().center(cell as usize);
        let under = |x: i32, z: i32| self.land.cell(x, z) == Some(cell as usize);
        let near = |x: i32, z: i32| length(cx - x, cz - z) < SCALD;
        let folk = self.units.iter().filter(|u| u.hp > 0 && (under(u.x, u.z) || near(u.x, u.z)));
        let folk = folk.map(|u| {
            // Elle se moque des armures.
            let burn = u.full() * BLISTER / 100 + self.armor(u);
            (Target::Unit(u.id), if under(u.x, u.z) { DEADLY } else { burn })
        });
        let beasts = self.fauna.beasts.iter().filter(|b| !b.dead() && under(b.x, b.z)).map(|b| (Target::Beast(b.id), DEADLY));
        let hit: Vec<(Target, i32)> = folk.chain(beasts).collect();
        for (on, damage) in hit {
            self.hurt(on, None, damage, 0);
        }
        if self.land.burn(cell as usize) {
            self.events.push(Event::Spent(cell));
        }
        self.saplings.retain(|s| s.cell != cell);
        let new = |b: &&Building| b.hp > 0 && self.licks(b.make, (b.x, b.z), cell) && !self.licked(b);
        let lit: Vec<Event> = self.buildings.iter().filter(new).map(|b| Event::Scorched { building: b.id }).collect();
        self.events.extend(lit);
    }

    /// Où elle en est, à la fin de chaque pas : ce qui l'arrête, et les cases qu'elle ferme ou qu'elle rend.
    pub(crate) fn overflow(&mut self) {
        let tick = self.tick;
        let Some(eruption) = self.eruption().filter(|e| tick < e.end() + FERTILE) else {
            if !self.spill.lavas.is_empty() {
                self.spill = Spill::default();
            }
            return;
        };
        if self.spill.start != eruption.start + RUMBLE {
            self.spill = self.map.spill(eruption);
        }
        let (t, dry) = (&self.land.terrain, &self.land.waters.dry);
        let wet = |c: &u32| match t.water[*c as usize] {
            Water::Ocean | Water::River => true,
            Water::Ford => !dry[*c as usize],
            Water::Land | Water::Bed => false,
        };
        let Spill { lavas, stops, .. } = &mut self.spill;
        for (lava, stop) in lavas.iter_mut().zip(stops) {
            let passed = lava.passed(tick);
            let ahead = lava.path[passed..].iter().position(wet).map(|k| passed + k);
            let cut = passed < lava.path.len() && lava.path[..passed].iter().any(wet);
            if *stop == FREE && (cut || ahead == Some(passed) && lava.due(passed) == tick) {
                *stop = passed as u16;
            }
            lava.reach = if *stop == FREE { ahead.unwrap_or(lava.path.len()) as u16 } else { *stop };
            lava.quenched = usize::from(lava.reach) < lava.path.len();
        }
        let burning = |l: &Lava| {
            let cells = l.taken().iter().enumerate().filter(|(rank, c)| l.burns(*rank, tick) && !wet(c));
            cells.map(|(_, c)| *c).collect::<Vec<u32>>()
        };
        let mut hot: Vec<u32> = self.spill.lavas.iter().flat_map(burning).collect();
        hot.sort_unstable();
        if hot != self.land.hot() {
            // Une case rendue rouvre peut-être le chemin de ceux qui attendaient.
            if self.land.hot().iter().any(|c| !hot.contains(c)) {
                self.units.iter_mut().for_each(|u| u.lost = 0);
            }
            self.land.scorch(hot.clone());
            self.haul_out(|c| hot.binary_search(&(c as u32)).is_ok());
        }
    }

    /// Reprend les coulées d'une partie rangée.
    pub(crate) fn rekindle(&mut self, stops: Vec<u16>) {
        let Some(eruption) = self.eruption() else { return };
        let spill = self.map.spill(eruption);
        self.spill = Spill { stops: if stops.len() == spill.lavas.len() { stops } else { spill.stops }, ..spill };
        self.overflow();
    }
}

/// Se brûlerait-on là, si elle prenait l'une de ces cases ?
pub(crate) fn scalds(coming: &[(i32, i32)], x: i32, z: i32) -> bool {
    coming.iter().any(|(cx, cz)| length(cx - x, cz - z) < SCALD + UNIT_RADIUS)
}
