//! L'eau que l'on détourne. Un barrage se pose en travers d'un gué, et l'on passe dessus. Vannes fermées, un lac monte
//! derrière lui et le lit s'assèche devant ; vannes ouvertes, ou le barrage abattu, toute cette eau repart d'un coup, et
//! emporte qui se trouve dans le lit, ses propres gens compris. Tous les chiffres sont ici.
//!
//! Où est l'eau se déduit de l'île et de l'état des barrages, à chaque pas : rien d'autre ne se range.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::fauna::NOBODY;
use crate::grid::STEP_X;
use crate::land::No;
use crate::math::{around, hash_int, length};
use crate::terrain::{Deposit, Terrain, Water};
use crate::twist::Twist;
use crate::works::Make;
use crate::world::{Building, Event, Target, World};

/// Un lac plein : il lui faut autant de pas, une minute.
pub const FULL: u16 = 1200;
/// À partir de là, le lit est à sec d'un bout à l'autre, les champs d'à côté boivent, et ce qui s'en va est une vague.
pub const HALF: u16 = FULL / 2;
/// Ce qu'un lac perd par pas quand on le vide.
const DRAIN: u16 = 5;
/// Ce que met la vague à descendre d'une case, en pas : quatre cases par seconde.
pub const PACE: u16 = 5;
/// Le lit s'assèche en tant de fois.
const SIPS: u16 = 60;
/// Combien de cases prend un lac, au plus, et jusqu'où il s'étend de part et d'autre de la rivière.
const LAKE: usize = 14;
const BANKS: usize = 2;
/// Il se tient à cette distance des murs, et à celle-ci d'un foyer.
const CLEAR: i32 = 1500;
const HOMES: i32 = 4 * STEP_X;
/// D'aussi loin, le barrage que l'on pose trouve son gué.
const SNAP: i32 = 2 * STEP_X;
/// Ce qu'une vague ôte à qui s'y trouve, au plus.
pub const BLOW: i32 = 45;
/// Quand le barrage a cédé, elle abîme aussi les murs à cette distance du lit : d'une part sur tant, au plus.
const UNDERMINED: i32 = 3 * STEP_X / 2;
const WRECK: i32 = 4;
/// Un champ à cette distance d'un lac donne plus ; à celle-ci d'un lit à sec, moins. En centièmes.
const DRINKS: i32 = 3 * STEP_X;
const THIRSTS: i32 = 2 * STEP_X;
pub const RICH: i32 = 15;
pub const DRY: i32 = -15;
/// Jusqu'où un barrage plein fait tourner les ateliers, à partir de quelle époque, et ce qu'ils y gagnent en centièmes.
const WHEEL: i32 = 6 * STEP_X;
pub const WHEELS: u8 = 2;
pub const POWER: i32 = 10;
/// À partir de celle-ci, leurs fumées salissent aussi la terre deux fois moins.
const TURBINES: u8 = 3;

/// L'eau que retient un barrage.
#[derive(Clone, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
pub struct Dam {
    /// Les cases qu'il noie, de la rivière vers les bords : les premières le sont d'abord. Elles ne changent jamais.
    pub lake: Vec<u32>,
    /// Les cases de rivière qu'il prive d'eau, gués compris, de l'amont vers l'aval : jusqu'à la mer, au barrage suivant, ou là
    /// où une autre rivière arrive.
    pub bed: Vec<u32>,
    pub open: bool,
    /// Jusqu'où le lac est monté, sur `FULL`.
    pub fill: u16,
    /// Depuis combien de pas la vague est partie. Sa tête est dans la case `wave / PACE` de `bed` ; au-delà du bout, elle est
    /// passée, et le lac finit de se vider. `None` : pas de vague.
    pub wave: Option<u16>,
}

/// Un barrage tombé, le temps que son eau s'en aille.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Breach {
    pub id: u32,
    pub owner: u8,
    pub x: i32,
    pub z: i32,
    pub dam: Dam,
}

/// Un lac, que son barrage tienne encore ou non.
#[derive(Clone, Copy, Debug)]
pub struct Held<'a> {
    pub id: u32,
    pub owner: u8,
    pub x: i32,
    pub z: i32,
    /// Il a cédé.
    pub broke: bool,
    pub dam: &'a Dam,
}

/// Ce qui vient d'arriver à un lac.
#[derive(PartialEq, Eq)]
enum Turn {
    Brimmed,
    Burst,
}

impl Dam {
    /// Les cases de son lac qui sont sous l'eau.
    pub fn drowned(&self) -> &[u32] {
        &self.lake[..self.lake.len() * usize::from(self.fill.min(FULL)) / usize::from(FULL)]
    }

    /// Où en est la tête de la vague, dans `bed`. `None` : il n'y en a pas, ou elle est arrivée au bout.
    pub fn head(&self) -> Option<usize> {
        self.wave.map(|w| usize::from(w / PACE)).filter(|&k| k < self.bed.len())
    }

    /// Son lac est au moins à moitié plein.
    pub fn half(&self) -> bool {
        self.fill >= HALF
    }

    /// Ce que l'on en sait de loin : où serait son lac. Ni s'il est plein, ni ce que l'on fait de ses vannes.
    pub(crate) fn glimpsed(&self) -> Self {
        Self { lake: self.lake.clone(), ..Self::default() }
    }

    pub(crate) fn digits(&self) -> [i32; 4] {
        let cells = self.lake.iter().chain(&self.bed).fold(0, |h, c| hash_int(h, *c as i32));
        [i32::from(self.fill), i32::from(self.open), self.wave.map_or(-1, i32::from), cells as i32]
    }

    /// Un pas de plus. `fed` : la rivière lui en apporte encore.
    fn turn(&mut self, fed: bool) -> Option<Turn> {
        if let Some(w) = self.wave {
            self.fill = self.fill.saturating_sub(DRAIN);
            self.wave = Some(w + 1).filter(|w| self.fill > 0 || usize::from(w / PACE) < self.bed.len());
        } else if self.open && self.half() {
            self.wave = Some(0);
            return Some(Turn::Burst);
        } else if self.open {
            self.fill = self.fill.saturating_sub(DRAIN);
        } else if !fed {
            self.fill = self.fill.saturating_sub(1);
        } else if self.fill < FULL {
            self.fill += 1;
            return (self.fill == FULL).then_some(Turn::Brimmed);
        }
        None
    }

    /// Laisse-t-il passer de quoi mouiller le gué où il est ?
    fn leaks(&self, fed: bool) -> bool {
        match (self.wave, self.open) {
            (Some(_), _) => true,
            // La vague part au pas suivant.
            (None, true) => !self.half() && (fed || self.fill > 0),
            (None, false) => fed && self.fill == 0,
        }
    }

    /// Prive-t-il d'eau la case de ce rang, sur tant en aval ? Le lit s'assèche peu à peu, puis se remplit derrière la vague.
    fn parches(&self, rank: usize, all: usize, fed: bool) -> bool {
        match (self.wave, self.open) {
            (Some(w), _) => rank > usize::from(w / PACE),
            (None, true) => self.half() || !fed && self.fill == 0,
            (None, false) => !fed || rank < all * usize::from(self.sips()) / usize::from(SIPS),
        }
    }

    fn sips(&self) -> u16 {
        self.fill.min(HALF) / (HALF / SIPS)
    }

    /// Tout ce qui, de lui, change l'eau de place : tant que cela ne bouge pas, elle non plus.
    fn stage(&self, id: u32) -> [u32; 4] {
        let head = self.wave.map_or(u32::MAX, |w| u32::from(w / PACE));
        let flow = if self.fill == 0 { 0 } else { u32::from(self.sips()) + 1 };
        [id, self.drowned().len() as u32, head, flow * 2 + u32::from(self.open)]
    }
}

/// Ce que les barrages font de l'eau de l'île. Se déduit d'eux.
#[derive(Clone, Default)]
pub(crate) struct Waters {
    /// Les cases de rivière, chacune après toutes celles qui s'y jettent.
    streams: Vec<u32>,
    /// Ce qu'un lac prendra, ou a pris : on n'y bâtit pas.
    pub(crate) pools: Vec<bool>,
    /// Les cases de rivière, gués compris, où l'eau ne passe plus.
    pub(crate) dry: Vec<bool>,
    /// Les barrages où la rivière n'arrive plus.
    starved: Vec<u32>,
    /// Où en était chacun la dernière fois.
    stages: Vec<[u32; 4]>,
    /// Il y a au moins un barrage, même en chantier.
    pub(crate) any: bool,
}

impl Waters {
    pub(crate) fn new(t: &Terrain) -> Self {
        let far = |c: u32| std::iter::successors(Some(c), |&c| t.down[c as usize]).count();
        let mut streams: Vec<u32> = (0..t.down.len() as u32).filter(|&c| t.down[c as usize].is_some()).collect();
        streams.sort_by_cached_key(|&c| (std::cmp::Reverse(far(c)), c));
        Self { streams, pools: vec![false; t.down.len()], dry: vec![false; t.down.len()], ..Self::default() }
    }
}

/// Les cases de rivière qui se jettent dans celle-ci.
fn feeds(t: &Terrain, cell: usize) -> impl Iterator<Item = usize> {
    t.grid.near(cell).filter(move |&u| t.down[u] == Some(cell as u32))
}

/// La rivière en aval de cette case, jusqu'à la mer ou jusqu'à l'un de ces gués.
fn course(t: &Terrain, cell: usize, stops: &BTreeMap<usize, usize>) -> Vec<u32> {
    let next = |c: &u32| t.down[*c as usize];
    let river = |c: &u32| t.down[*c as usize].is_some() && !stops.contains_key(&(*c as usize));
    std::iter::successors(next(&(cell as u32)), next).take_while(river).collect()
}

/// Combien de ces cases ne tiennent leur eau que de ce gué : au-delà, une autre rivière arrive, qui coule encore.
fn alone(t: &Terrain, ford: usize, course: &[u32], dry: &[bool]) -> usize {
    let before = |rank: usize| if rank == 0 { ford } else { course[rank - 1] as usize };
    let only = |rank: usize, c: usize| feeds(t, c).all(|u| u == before(rank) || dry[u]);
    course.iter().enumerate().take_while(|(rank, c)| only(*rank, **c as usize)).count()
}

impl World {
    /// Peut-on détourner l'eau dans cette partie ? Tout ce qui permet un barrage passe par ici.
    pub fn dams(&self) -> bool {
        self.rules.plays(Twist::Dams)
    }

    /// Les lacs de l'île, ceux des barrages finis puis ceux des barrages tombés.
    pub fn waters(&self) -> impl Iterator<Item = Held<'_>> {
        let up = self.buildings.iter().filter(|b| b.done()).filter_map(|b| {
            let dam = b.dam.as_ref()?;
            Some(Held { id: b.id, owner: b.owner, x: b.x, z: b.z, broke: false, dam })
        });
        let down = self.breaches.iter().map(|b| Held { id: b.id, owner: b.owner, x: b.x, z: b.z, broke: true, dam: &b.dam });
        up.chain(down)
    }

    /// Le gué libre le plus proche de ce point, à moins de deux hexagones : son milieu, et l'orientation d'un barrage que l'on y
    /// poserait. Sa face regarde vers l'aval, et ses deux bouts les rives.
    pub fn weir(&self, x: i32, z: i32) -> Option<(i32, i32, u8)> {
        let t = &self.map.terrain;
        let near = t.grid.within(self.land.cell(x, z)?, 3);
        let away = |c: usize| length(t.grid.center(c).0 - x, t.grid.center(c).1 - z);
        let ford = near.into_iter().filter(|&c| away(c) < SNAP && self.fordable(c)).min_by_key(|&c| (away(c), c))?;
        let at = t.grid.center(ford);
        let from = feeds(t, ford).next().map_or(at, |c| t.grid.center(c));
        let to = t.down[ford].map_or(at, |c| t.grid.center(c as usize));
        let along = |a: i32| {
            let (dx, dz) = around(0, 0, a, 1024);
            i64::from(dx) * i64::from(to.0 - from.0) + i64::from(dz) * i64::from(to.1 - from.1)
        };
        let a = (0..24).max_by_key(|&a| (along(a), -a))?;
        Some((at.0, at.1, (a * 32 / 3) as u8))
    }

    /// Les gués de l'île où il n'y a pas encore de barrage.
    pub fn fords(&self) -> impl Iterator<Item = (i32, i32)> {
        let all = self.land.waters.streams.iter().map(|&c| c as usize).filter(|&c| self.fordable(c));
        all.map(|c| self.land.grid().center(c))
    }

    /// Un gué de rivière, où il n'y a pas déjà un barrage, ni les restes d'un autre.
    fn fordable(&self, cell: usize) -> bool {
        let t = &self.map.terrain;
        let here = |x: i32, z: i32| (x, z) == t.grid.center(cell);
        self.dams()
            && t.water[cell] == Water::Ford
            && t.down[cell].is_some()
            && !t.low[cell]
            && !self.buildings.iter().any(|b| b.make == Make::Dam && here(b.x, b.z))
            && !self.breaches.iter().any(|b| here(b.x, b.z))
    }

    /// Un barrage tient-il là ? Seulement au milieu d'un gué, et sans mur contre lui.
    pub(crate) fn spans(&self, x: i32, z: i32) -> Result<(), No> {
        if self.weir(x, z).is_none_or(|(fx, fz, _)| (fx, fz) != (x, z)) {
            return Err(No::Stream);
        }
        let r = Make::Dam.plan().radius;
        if self.land.footprints().any(|(_, dx, dz, dr)| length(dx - x, dz - z) < r + dr) { Err(No::Crowded) } else { Ok(()) }
    }

    /// L'eau qu'un barrage posé au milieu de ce gué retiendrait, et celle qu'il prendrait à l'aval.
    pub fn reservoir(&self, x: i32, z: i32) -> Option<Dam> {
        let t = &self.map.terrain;
        let ford = self.land.cell(x, z).filter(|&c| self.fordable(c) && t.grid.center(c) == (x, z))?;
        let stops = self.waters().filter_map(|h| self.land.cell(h.x, h.z)).map(|c| (c, 0)).collect();
        let mut bed = course(t, ford, &stops);
        bed.truncate(alone(t, ford, &bed, &self.land.waters.dry));
        Some(Dam { lake: self.basin(ford), bed, ..Dam::default() })
    }

    /// Les cases que prendrait le lac de ce gué, de la rivière vers les bords. L'eau n'y chasse personne de chez lui, ne prend
    /// aucun gisement, et ne coupe jamais l'île ni un gué.
    fn basin(&self, ford: usize) -> Vec<u32> {
        let (t, land) = (&self.map.terrain, &self.land);
        let mut lake = vec![ford];
        let mut k = 0;
        while k < lake.len() {
            lake.extend(feeds(t, lake[k]).filter(|&u| t.water[u] == Water::River));
            k += 1;
        }
        lake.remove(0);
        lake.truncate(LAKE);
        let roots: Vec<(i32, i32)> = self.buildings.iter().filter_map(|b| b.harbor.as_ref()?.lane.first().copied()).collect();
        let hearths: Vec<(i32, i32)> = self.buildings.iter().filter(|b| b.make == Make::Hearth).map(|b| (b.x, b.z)).collect();
        // Le barrage tient d'une rive à l'autre : l'eau ne le contourne pas pour retomber dans le lit.
        let below = course(t, ford, &BTreeMap::new());
        let head = lake.first().copied();
        let around = |c: usize| {
            t.grid.near(c).any(|j| below.contains(&(j as u32)))
                || t.grid.near(c).any(|j| j == ford) && !t.grid.near(c).any(|j| Some(j) == head)
        };
        let low = |c: usize| {
            let far = |(x, z): (i32, i32)| length(t.grid.center(c).0 - x, t.grid.center(c).1 - z);
            t.water[c] == Water::Land
                && land.terrain.deposit[c] == Deposit::None
                && t.level[c] <= 2
                && !t.low[c]
                && !land.waters.pools[c]
                && !around(c)
                && land.footprints().all(|(_, x, z, r)| far((x, z)) > r + CLEAR)
                && roots.iter().all(|p| far(*p) > CLEAR)
                && hearths.iter().all(|p| far(*p) > HOMES)
        };
        // Une fois l'eau passée partout où elle passera, ce qui reste de l'île doit tenir comme avant.
        let bed = |c: usize| land.terrain.water[c] == Water::Bed;
        let mut shut: Vec<bool> = (0..t.grid.len()).map(|c| land.waters.pools[c] || bed(c)).collect();
        // Même si l'on n'y passait plus par l'un des gués d'à côté : sinon il ne mènerait plus nulle part.
        let mut fords: Vec<usize> = lake.iter().flat_map(|&c| t.grid.near(c)).filter(|&f| t.water[f] == Water::Ford).collect();
        fords.sort_unstable();
        fords.dedup();
        let severs = |c: usize, shut: &mut Vec<bool>| {
            let without = |f: usize| {
                let was = std::mem::replace(&mut shut[f], true);
                let severs = land.severs(c, shut);
                shut[f] = was;
                severs
            };
            fords.iter().copied().any(without) || land.severs(c, shut)
        };
        // De chaque côté d'un gué, il reste par où y descendre.
        let reached = |c: usize, shut: &[bool]| {
            let firm =
                |j: usize, f: usize| t.grid.near(f).any(|i| i == j) && !shut[j] && t.water[j] == Water::Land && t.linked(j, f);
            t.grid.near(c).filter(|&f| t.water[f] == Water::Ford).all(|f| t.grid.near(c).any(|j| firm(j, f)))
        };
        let mut from = 0;
        for _ in 0..BANKS {
            let to = lake.len();
            let mut banks: Vec<usize> = lake[from..to].iter().flat_map(|&c| t.grid.near(c)).filter(|&c| low(c)).collect();
            banks.sort_unstable_by_key(|&c| (t.grid.distance(c, ford), c));
            banks.dedup();
            for c in banks {
                if lake.len() == LAKE {
                    break;
                }
                if !lake.contains(&c) && reached(c, &shut) && !severs(c, &mut shut) {
                    shut[c] = true;
                    lake.push(c);
                }
            }
            from = to;
        }
        lake.into_iter().map(|c| c as u32).collect()
    }

    /// La rivière apporte-t-elle encore de l'eau à ce barrage ?
    pub fn fed(&self, id: u32) -> bool {
        !self.land.waters.starved.contains(&id)
    }

    /// Ce que cette eau, retenue à cet endroit, ferait de ce bâtiment : 1 pour un champ qui boira ou un atelier à portée de la
    /// roue, -1 pour un champ qui aura soif.
    pub fn stirs(&self, dam: &Dam, (x, z): (i32, i32), b: &Building) -> i32 {
        let grid = self.land.grid();
        let near = |cells: &[u32], far: i32| {
            let away = |c: u32| length(grid.center(c as usize).0 - b.x, grid.center(c as usize).1 - b.z);
            cells.iter().any(|&c| away(c) < far)
        };
        match b.make {
            Make::Field if near(&dam.lake, DRINKS) => 1,
            Make::Field if near(&dam.bed, THIRSTS) => -1,
            Make::Workshop | Make::Smelter | Make::Factory if length(b.x - x, b.z - z) < WHEEL => 1,
            _ => 0,
        }
    }

    /// Ce que ce joueur et les siens gagneraient à un barrage sur ce gué : un point par champ qui boira et par atelier à portée de
    /// la roue, un de moins par champ qui aura soif. Ce que les autres y perdraient ne compte pas.
    pub(crate) fn worth(&self, player: u8, x: i32, z: i32) -> i32 {
        let Some(dam) = self.reservoir(x, z) else { return 0 };
        self.buildings.iter().filter(|b| self.allied(b.owner, player)).map(|b| self.stirs(&dam, (x, z), b)).sum()
    }

    /// Ouvre ou ferme les vannes.
    pub(crate) fn sluice(&mut self, player: u8, dam: u32, open: bool) {
        let b = self.building_mut(dam).filter(|b| b.owner == player && b.done() && b.hp > 0);
        if let Some(dam) = b.and_then(|b| b.dam.as_mut()) {
            dam.open = open;
        }
    }

    /// Les lacs montent ou se vident, et les vagues descendent.
    pub(crate) fn brim(&mut self) {
        if self.waters().next().is_none() {
            return;
        }
        let starved = &self.land.waters.starved;
        let up = self.buildings.iter_mut().filter(|b| b.done());
        let up = up.filter_map(|b| Some(((b.id, b.owner, b.x, b.z, false), b.dam.as_mut()?)));
        let down = self.breaches.iter_mut().map(|b| ((b.id, b.owner, b.x, b.z, true), &mut b.dam));
        let mut hits = Vec::new();
        for ((id, owner, x, z, broke), dam) in up.chain(down) {
            self.events.extend(dam.turn(!starved.contains(&id)).map(|turn| match turn {
                Turn::Brimmed => Event::Brimmed(id),
                Turn::Burst => Event::Burst { dam: id, owner, x, z, broke },
            }));
            if let Some(k) = dam.head().filter(|_| dam.wave.is_some_and(|w| w.is_multiple_of(PACE))) {
                hits.push((
                    id,
                    dam.bed[k] as usize,
                    i32::from(dam.fill),
                    if broke { dam.bed[..k].to_vec() } else { vec![] },
                    broke,
                ));
            }
        }
        self.breaches.retain(|b| b.dam.fill > 0 || b.dam.wave.is_some());
        // Qui la vague attrape, avant que l'eau ne le porte à terre.
        let caught: Vec<Vec<(Target, u8, i32, i32)>> = hits.iter().map(|(_, cell, ..)| self.wading(*cell)).collect();
        if !self.waters().map(|h| h.dam.stage(h.id)).eq(self.land.waters.stages.iter().copied()) {
            self.reflow();
        }
        for ((id, cell, fill, passed, broke), caught) in hits.into_iter().zip(caught) {
            self.sweep((id, cell, fill), caught);
            if broke {
                self.undermine(cell, fill, &passed);
            }
        }
    }

    /// Les gens et les bêtes qui se trouvent dans cette case.
    fn wading(&self, cell: usize) -> Vec<(Target, u8, i32, i32)> {
        let folk = self.units.iter().filter(|u| u.hp > 0).map(|u| (Target::Unit(u.id), u.owner, u.x, u.z));
        let beasts = self.fauna.beasts.iter().filter(|b| !b.dead()).map(|b| (Target::Beast(b.id), NOBODY, b.x, b.z));
        folk.chain(beasts).filter(|(_, _, x, z)| self.land.cell(*x, *z) == Some(cell)).collect()
    }

    /// La vague passe dans cette case : elle roule tout le monde jusqu'à la rive.
    fn sweep(&mut self, (dam, cell, fill): (u32, usize, i32), caught: Vec<(Target, u8, i32, i32)>) {
        let blow = BLOW * fill / i32::from(FULL);
        for (on, owner, x, z) in caught {
            self.events.push(Event::Swept { dam, on, owner, x, z });
            // L'eau se moque des armures.
            let armor = if let Target::Unit(id) = on { self.unit(id).map_or(0, |u| self.armor(u)) } else { 0 };
            if blow > 0 {
                self.hurt(on, None, blow + armor, 0);
            }
        }
        self.haul_out(|c| c == cell);
    }

    /// Le barrage a cédé : tout ce qui est bâti au bord du lit en souffre, une seule fois, sans tomber.
    fn undermine(&mut self, cell: usize, fill: i32, passed: &[u32]) {
        let grid = self.land.grid();
        let near = |b: &Building, c: usize| {
            let (x, z) = grid.center(c);
            length(b.x - x, b.z - z) - b.make.plan().radius < UNDERMINED
        };
        let hit = |b: &&Building| b.hp > 1 && near(b, cell) && !passed.iter().any(|c| near(b, *c as usize));
        let raze = |b: &Building| (b.full() / WRECK * fill / i32::from(FULL)).min(b.hp - 1);
        let hits: Vec<(u32, i32)> = self.buildings.iter().filter(hit).map(|b| (b.id, raze(b))).collect();
        for (id, raze) in hits.into_iter().filter(|(_, raze)| *raze > 0) {
            self.hurt(Target::Building(id), None, 0, raze);
        }
    }

    /// Qui a les pieds dans une telle case se retrouve sur la rive, bêtes et hardes comprises.
    pub(crate) fn haul_out(&mut self, wet: impl Fn(usize) -> bool) {
        let ashore = |x: i32, z: i32| self.land.cell(x, z).filter(|&c| wet(c)).and_then(|_| self.land.bank(x, z));
        for u in &mut self.units {
            if let Some(at) = ashore(u.x, u.z) {
                ((u.x, u.z), u.goal) = (at, None);
            }
        }
        self.fauna.drift(ashore);
    }

    /// Un barrage tombe : son eau s'en va sans lui.
    pub(crate) fn give_way(&mut self, b: &Building) {
        let dam = b.dam.as_ref().filter(|dam| b.done() && dam.fill > 0);
        if let Some(dam) = dam.map(|dam| Dam { open: true, ..dam.clone() }) {
            self.breaches.push(Breach { id: b.id, owner: b.owner, x: b.x, z: b.z, dam });
        }
    }

    /// Où est l'eau, d'après l'île et l'état de chaque barrage : une rivière, un lac, ou un lit à sec. Qui s'y noierait est
    /// porté à terre.
    pub(crate) fn reflow(&mut self) {
        let t = &self.map.terrain;
        let all: Vec<Held> = self.waters().collect();
        let fords: BTreeMap<usize, usize> =
            all.iter().enumerate().filter_map(|(k, h)| Some((self.land.cell(h.x, h.z)?, k))).collect();
        let mut courses: Vec<Vec<u32>> = vec![Vec::new(); all.len()];
        let mut claims: BTreeMap<usize, Vec<(usize, usize)>> = BTreeMap::new();
        for (&ford, &k) in &fords {
            courses[k] = course(t, ford, &fords);
            courses[k].iter().enumerate().for_each(|(rank, c)| claims.entry(*c as usize).or_default().push((k, rank)));
        }
        // De l'amont vers l'aval : chaque case sait déjà si l'eau lui arrive.
        let mut dry = vec![false; t.grid.len()];
        let mut fed = vec![true; all.len()];
        for &c in &self.land.waters.streams {
            let c = c as usize;
            if let Some(&k) = fords.get(&c) {
                fed[k] = feeds(t, c).any(|u| !dry[u]);
                dry[c] = !all[k].dam.leaks(fed[k]);
                continue;
            }
            let parched = |&(k, rank): &(usize, usize)| {
                let dam = all[k].dam;
                // Juste devant la vague, la case d'avant est déjà mouillée.
                let ahead = dam.wave.is_some_and(|w| rank == usize::from(w / PACE) + 1);
                let before = |u: usize| ahead && courses[k][rank - 1] == u as u32;
                dam.parches(rank, courses[k].len(), fed[k]) && feeds(t, c).all(|u| dry[u] || before(u))
            };
            dry[c] = claims.get(&c).is_some_and(|claims| claims.iter().any(parched));
        }
        // Le lit s'arrête là où une autre rivière arrive.
        for (&ford, &k) in &fords {
            let len = alone(t, ford, &courses[k], &dry);
            courses[k].truncate(len);
        }
        fords.keys().for_each(|&ford| dry[ford] = false);
        let stages = all.iter().map(|h| h.dam.stage(h.id)).collect();
        let starved: Vec<u32> = all.iter().zip(&fed).filter(|(_, fed)| !**fed).map(|(h, _)| h.id).collect();
        let mut water = t.water.clone();
        for c in (0..water.len()).filter(|&c| dry[c] && t.water[c] == Water::River) {
            water[c] = Water::Bed;
        }
        let mut pools = vec![false; t.grid.len()];
        for c in all.iter().flat_map(|h| h.dam.drowned()) {
            (water[*c as usize], dry[*c as usize]) = (Water::River, false);
        }
        let sites = self.buildings.iter().filter(|b| !b.done()).filter_map(|b| b.dam.as_ref());
        for c in all.iter().map(|h| h.dam).chain(sites).flat_map(|dam| &dam.lake) {
            pools[*c as usize] = true;
        }
        let ids: Vec<u32> = all.iter().map(|h| h.id).collect();
        for (id, bed) in ids.into_iter().zip(courses) {
            let up = self.buildings.iter_mut().filter_map(|b| Some((b.id, b.dam.as_mut()?)));
            let down = self.breaches.iter_mut().map(|b| (b.id, &mut b.dam));
            if let Some((_, dam)) = up.chain(down).find(|(of, _)| *of == id) {
                dam.bed = bed;
            }
        }
        let waters = &mut self.land.waters;
        (waters.any, waters.pools, waters.dry) = (pools.contains(&true), pools, dry);
        (waters.starved, waters.stages) = (starved, stages);
        if self.land.soak(water) {
            let water = &self.land.terrain.water;
            self.saplings.retain(|s| water[s.cell as usize] == Water::Land);
            let wet: Vec<bool> = water.iter().map(|w| *w == Water::River).collect();
            self.haul_out(|c| wet[c]);
        }
    }

    /// Ce que l'eau change à un champ posé là, en centièmes : un lac l'abreuve, à qui qu'il soit, un lit à sec l'assoiffe.
    pub fn watered(&self, x: i32, z: i32) -> i32 {
        let Some(cell) = self.land.cell(x, z).filter(|_| self.land.waters.any) else { return 0 };
        let grid = self.land.grid();
        let far = |c: usize| length(grid.center(c).0 - x, grid.center(c).1 - z);
        let lakes = self.waters().filter(|h| h.dam.half());
        if lakes.flat_map(|h| h.dam.drowned()).any(|c| far(*c as usize) < DRINKS) {
            RICH
        } else if grid.within(cell, 3).into_iter().any(|c| self.land.waters.dry[c] && far(c) < THIRSTS) {
            DRY
        } else {
            0
        }
    }

    /// La force de l'eau fait-elle tourner cet atelier, cette fonderie ou cette manufacture ?
    pub fn driven(&self, b: &Building) -> bool {
        let mill = matches!(b.make, Make::Workshop | Make::Smelter | Make::Factory) && b.age >= WHEELS && self.land.waters.any;
        let drives =
            |h: Held| !h.broke && h.dam.fill == FULL && self.allied(h.owner, b.owner) && length(h.x - b.x, h.z - b.z) < WHEEL;
        mill && self.waters().any(drives)
    }

    /// Et ses fumées, salissent-elles moins ?
    pub(crate) fn cleaner(&self, b: &Building) -> bool {
        b.age >= TURBINES && self.driven(b)
    }

    /// Ce qui occupe le sol et que l'on contourne : tout, sauf les barrages, puisque l'on passe dessus.
    pub(crate) fn obstacles(&self) -> impl Iterator<Item = (u32, i32, i32, i32)> + '_ {
        let crest = |id: u32| self.building(id).is_some_and(|b| b.make == Make::Dam);
        self.land.footprints().filter(move |(id, ..)| !crest(*id))
    }
}
