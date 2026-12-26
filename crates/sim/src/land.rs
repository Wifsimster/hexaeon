//! Le sol tel qu'il est en ce moment : l'île, moins ce que l'on y a pris, plus ce que l'on y a bâti.

use std::collections::BTreeMap;
use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::dam::Waters;
use crate::giant::{GIRTH, HILL};
use crate::grid::{Grid, HEX, STEP_X};
use crate::legend::PLINTH;
use crate::math::{around, length};
use crate::relic::{Ruin, stone_id};
use crate::terrain::{Biome, Deposit, FAR, MOUNTAIN, SHUT, Terrain, Water};
use crate::trade::{POST_RADIUS, Post, ground_id};
use crate::works::{BERRY_CELL, Good, Make, PEAT_CELL, ROCK_CELL, WOOD_CELL};
use crate::world::Building;

pub const UNIT_RADIUS: i32 = 230;
/// Entre deux bâtiments, de quoi passer à pied.
pub const LANE: i32 = 560;
/// On longe un mur d'un peu plus près que l'on ne trace son chemin : personne ne reste accroché.
const TOUCH: i32 = 200;
const SIGHT: i32 = 170;
/// Au-delà, un bâtiment ne gêne plus personne dans une case.
const AROUND: i32 = 2 * STEP_X;
/// On accepte de rendre inaccessibles quelques coins perdus.
const LOST: usize = 3;
const FLOWS_KEPT: usize = 256;
const FLOWS_A_TICK: usize = 4;
/// Un chemin qui ne sert plus depuis ce temps n'est pas refait.
const FORGOTTEN: u32 = 60;
/// Jusqu'où l'on calcule les chemins d'une poursuite.
const CHASE: i32 = 220;

/// L'emprise d'un bâtiment.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
struct Disc {
    id: u32,
    x: i32,
    z: i32,
    r: i32,
}

/// Là où mène un chemin partagé.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug, Serialize, Deserialize)]
pub enum Spot {
    Cell(u32),
    /// Au pied d'une case où l'on ne marche pas.
    Beside(u32),
    Building(u32),
    /// Une cible qui bouge : on ne cherche qu'autour d'elle.
    Prey(u32),
}

/// Pourquoi on ne peut pas bâtir ici.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum No {
    Poor,
    Needs(Make),
    /// On n'apprend à le bâtir, ou à l'extraire, qu'à cette époque.
    Later(u8),
    Water,
    Rock,
    Trees,
    Deposit,
    Crowded,
    /// Cela couperait l'île en deux.
    Path,
    /// La mer y monte.
    Tide,
    /// On n'y est jamais allé.
    Unknown,
    /// On n'en bâtit qu'une.
    Single,
    /// Un barrage ne tient qu'en travers d'un gué, un seul par gué.
    Stream,
    /// Le lac d'un barrage est là, ou y montera.
    Lake,
    /// Le lit d'une rivière à sec : elle y reviendra.
    Bed,
    /// La lave y est encore brûlante.
    Lava,
}

struct Flow {
    used: u32,
    version: u32,
    dist: Arc<Vec<i32>>,
}

pub struct Land {
    pub terrain: Terrain,
    /// Ce qu'il reste à prendre dans chaque case.
    pub left: Vec<u16>,
    regions: Vec<u32>,
    main: (u32, usize),
    /// La mer couvre en ce moment les cases basses.
    flooded: bool,
    /// De chaque case basse, la suivante vers la terre ferme.
    ashore: Vec<Option<u32>>,
    /// De chaque case de mer, la suivante vers le large.
    courses: Vec<Option<u32>>,
    /// Les rivières, et ce que les barrages en font.
    pub(crate) waters: Waters,
    /// Les cases que la lave ferme en ce moment, rangées : voir `lava`.
    hot: Vec<u32>,
    all: BTreeMap<u32, Disc>,
    discs: Vec<Vec<Disc>>,
    /// Change avec les passages.
    version: u32,
    flows: BTreeMap<Spot, Flow>,
}

/// La région la plus vaste, et son nombre de cases.
pub(crate) fn largest(regions: &[u32]) -> (u32, usize) {
    let mut count = vec![0; regions.iter().max().map_or(0, |m| *m as usize) + 1];
    for &r in regions.iter().filter(|r| **r != 0) {
        count[r as usize] += 1;
    }
    (0..count.len()).map(|r| (r as u32, count[r])).max_by_key(|(r, n)| (*n, u32::MAX - r)).unwrap_or((0, 0))
}

impl Land {
    pub fn new(terrain: &Terrain, starts: &[usize]) -> Self {
        let mut terrain = terrain.clone();
        for &s in starts {
            terrain.blocked[s] = false;
        }
        let left = (0..terrain.grid.len()).map(|i| match terrain.deposit[i] {
            Deposit::None if terrain.forest[i] => WOOD_CELL,
            Deposit::None => 0,
            Deposit::Berries => BERRY_CELL,
            Deposit::Peat => PEAT_CELL,
            _ => ROCK_CELL,
        });
        let (left, n) = (left.collect(), terrain.grid.len());
        let courses = crate::sea::courses(&terrain);
        let waters = Waters::new(&terrain);
        let mut land = Self {
            terrain,
            courses,
            waters,
            hot: Vec::new(),
            left,
            regions: vec![],
            main: (0, 0),
            flooded: false,
            ashore: vec![None; n],
            all: BTreeMap::new(),
            discs: vec![Vec::new(); n],
            version: 0,
            flows: BTreeMap::new(),
        };
        land.find_ashore();
        land.changed();
        land
    }

    /// De proche en proche, depuis la terre ferme.
    fn find_ashore(&mut self) {
        let t = &self.terrain;
        let mut front: Vec<usize> = (0..t.grid.len()).filter(|&i| !t.low[i] && t.walkable(i)).collect();
        while !front.is_empty() {
            let mut next = Vec::new();
            for i in front {
                for j in t.grid.near(i).filter(|&j| t.low[j] && t.linked(j, i)) {
                    if self.ashore[j].is_none() {
                        self.ashore[j] = Some(i as u32);
                        next.push(j);
                    }
                }
            }
            front = next;
        }
    }

    /// La case suivante vers le large : elle-même, au bord de la carte. `None` : on n'y navigue pas.
    pub(crate) fn course(&self, cell: usize) -> Option<usize> {
        self.courses[cell].map(|c| c as usize)
    }

    pub(crate) fn flooded(&self) -> bool {
        self.flooded
    }

    /// La mer prend les cases basses, ou les rend.
    pub(crate) fn flood(&mut self, high: bool) {
        self.flooded = high;
        for i in (0..self.terrain.low.len()).filter(|&i| self.terrain.low[i]) {
            self.terrain.blocked[i] = high;
        }
        self.changed();
    }

    /// Le milieu de la case suivante vers la terre ferme. `None` : on y est déjà.
    pub(crate) fn ashore(&self, x: i32, z: i32) -> Option<(i32, i32)> {
        self.ashore[self.cell(x, z)?].map(|c| self.grid().center(c as usize))
    }

    /// L'endroit au sec le plus proche de qui l'eau vient de rattraper. `None` : on y est déjà.
    pub(crate) fn refuge(&self, x: i32, z: i32) -> Option<(i32, i32)> {
        let cell = self.cell(x, z).filter(|&c| self.flooded && self.terrain.low[c])?;
        let last = std::iter::successors(Some(cell), |&c| self.ashore[c].map(|c| c as usize)).last()?;
        let (x, z) = self.grid().center(last);
        self.landing(x, z, self.main.0).map(|(_, x, z)| (x, z))
    }

    /// L'eau a changé de place. Ce qu'elle noie perd ses arbres, et elle rend la terre nue. `false` : rien n'a bougé.
    pub(crate) fn soak(&mut self, water: Vec<Water>) -> bool {
        if water == self.terrain.water {
            return false;
        }
        for cell in (0..water.len()).filter(|&c| water[c] == Water::River && self.terrain.water[c] == Water::Land) {
            (self.terrain.forest[cell], self.left[cell]) = (false, 0);
        }
        self.terrain.water = water;
        self.changed();
        // Une vague ferme un passage à chaque instant : personne ne suit un chemin d'avant elle.
        self.flows.clear();
        true
    }

    /// La lave ferme ces cases, et rend toutes les autres.
    pub(crate) fn scorch(&mut self, hot: Vec<u32>) {
        self.hot.iter().for_each(|&c| self.terrain.blocked[c as usize] = false);
        hot.iter().for_each(|&c| self.terrain.blocked[c as usize] = true);
        if hot.iter().any(|c| !self.hot.contains(c)) {
            self.flows.clear();
        }
        self.hot = hot;
        self.changed();
    }

    pub(crate) fn hot(&self) -> &[u32] {
        &self.hot
    }

    pub(crate) fn molten(&self, cell: usize) -> bool {
        self.hot.binary_search(&(cell as u32)).is_ok()
    }

    /// Les arbres de cette case brûlent. `false` : il n'y en avait pas.
    pub(crate) fn burn(&mut self, cell: usize) -> bool {
        let wood = self.good(cell) == Some(Good::Wood) && self.terrain.deposit[cell] == Deposit::None;
        if wood {
            (self.terrain.forest[cell], self.left[cell]) = (false, 0);
        }
        wood
    }

    /// Le milieu de la case la plus proche où l'on peut aller, et où l'on est à l'abri.
    pub(crate) fn lee(&self, x: i32, z: i32, safe: impl Fn(i32, i32) -> bool) -> Option<(usize, i32, i32)> {
        let (cell, region) = (self.cell(x, z)?, self.region(x, z)?);
        let near = self.grid().within(cell, 5).into_iter().filter(|&c| self.regions[c] == region);
        let near = near.map(|c| (c, self.grid().center(c))).filter(|(_, (cx, cz))| safe(*cx, *cz));
        near.min_by_key(|(c, (cx, cz))| (length(cx - x, cz - z), *c)).map(|(c, (cx, cz))| (c, cx, cz))
    }

    /// La rive la plus proche, là où l'eau ne montera pas.
    pub(crate) fn bank(&self, x: i32, z: i32) -> Option<(i32, i32)> {
        let cell = self.cell(x, z)?;
        let firm = |c: &usize| self.regions[*c] == self.main.0 && self.terrain.water[*c] == Water::Land && !self.waters.pools[*c];
        let nearest = |far: i32| {
            let cells = self.grid().within(cell, far).into_iter().filter(firm).map(|c| self.grid().center(c));
            cells.min_by_key(|(cx, cz)| (length(cx - x, cz - z), *cx, *cz))
        };
        nearest(4).or_else(|| nearest(14))
    }

    /// Celles-ci déjà fermées, cette case en moins en couperait-elle d'autres du reste de l'île, à marée basse ou à marée haute ?
    pub(crate) fn severs(&self, cell: usize, shut: &[bool]) -> bool {
        let t = &self.terrain;
        [false, true].into_iter().filter(|high| !high || t.low.contains(&true)).any(|high| {
            let closed = |i: usize| shut[i] || high && t.low[i];
            // Ses voisines se tiennent toutes l'une l'autre : on passera par elles. Le reste du temps, il faut faire le tour de l'île.
            let sides = t.grid.sides(cell);
            let joined = |a: usize, b: usize| t.open(a).any(|j| j == b);
            let open = |k: usize| sides[k % 6].filter(|&j| !closed(j) && joined(cell, j));
            let gaps = (0..6).filter(|&k| open(k).is_some_and(|a| open(k + 1).is_none_or(|b| !joined(a, b)))).count();
            let lost = |also: usize| self.lost(&t.walls, |i| closed(i) || i == also);
            gaps > 1 && lost(cell) > lost(usize::MAX)
        })
    }

    /// Avec ces murs, et sans ces cases-là, combien des autres ne tiennent plus au plus grand morceau.
    fn lost(&self, walls: &[u8], shut: impl Fn(usize) -> bool) -> usize {
        let walls: Vec<u8> = (0..walls.len()).map(|i| if shut(i) { SHUT } else { walls[i] }).collect();
        let left = (0..walls.len()).filter(|&i| walls[i] != SHUT && self.regions[i] == self.main.0).count();
        left - self.terrain.spread(self.main.0, &self.regions, &walls)
    }

    /// Un bois a repoussé là.
    pub(crate) fn wood(&mut self, cell: usize) {
        (self.terrain.forest[cell], self.left[cell]) = (true, WOOD_CELL);
    }

    /// Remet le sol tel qu'une partie l'avait laissé.
    pub(crate) fn restore(&mut self, left: Vec<u16>, buildings: &[Building]) {
        for (cell, n) in left.iter().enumerate() {
            if *n == 0 {
                self.terrain.deposit[cell] = Deposit::None;
            }
            self.terrain.forest[cell] = *n > 0 && self.terrain.deposit[cell] == Deposit::None;
        }
        self.left = left;
        self.changed();
        for b in buildings {
            self.add(b.id, b.make, b.x, b.z);
        }
    }

    pub fn grid(&self) -> &Grid {
        &self.terrain.grid
    }

    pub fn cell(&self, x: i32, z: i32) -> Option<usize> {
        self.terrain.grid.cell_at(x, z)
    }

    /// Le terrain sous ce point : il décide de la forme de ce que l'on y bâtit.
    pub fn ground(&self, x: i32, z: i32) -> Biome {
        self.cell(x, z).map_or(Biome::Meadow, |c| self.terrain.biome[c])
    }

    fn changed(&mut self) {
        self.regions = self.terrain.regions();
        self.main = largest(&self.regions);
        self.version += 1;
    }

    /// Ce que l'on trouve dans cette case.
    pub fn good(&self, cell: usize) -> Option<Good> {
        let t = &self.terrain;
        match t.deposit.get(cell)? {
            _ if self.left[cell] == 0 => None,
            Deposit::None => t.forest[cell].then_some(Good::Wood),
            deposit => Good::of(*deposit),
        }
    }

    /// Prend une unité dans la case. Rend `true` si c'était la dernière.
    pub fn take(&mut self, cell: usize) -> bool {
        self.left[cell] = self.left[cell].saturating_sub(1);
        if self.left[cell] > 0 {
            return false;
        }
        self.terrain.forest[cell] = false;
        if std::mem::replace(&mut self.terrain.deposit[cell], Deposit::None) != Deposit::None {
            self.changed();
        }
        true
    }

    pub fn add(&mut self, id: u32, make: Make, x: i32, z: i32) {
        self.lay(Disc { id, x, z, r: make.plan().radius }, make.solid());
    }

    /// Tout ce qui occupe le sol : son numéro, sa place, son rayon.
    pub(crate) fn footprints(&self) -> impl Iterator<Item = (u32, i32, i32, i32)> + '_ {
        self.all.values().map(|d| (d.id, d.x, d.z, d.r))
    }

    /// Change quand on bâtit, quand on abat, et quand un gisement s'épuise.
    pub(crate) fn version(&self) -> u32 {
        self.version
    }

    /// Les comptoirs sont là depuis toujours.
    pub(crate) fn settle(&mut self, posts: &[Post]) {
        for (k, post) in (0..).zip(posts) {
            self.lay(Disc { id: ground_id(k), x: post.x, z: post.z, r: POST_RADIUS }, true);
        }
    }

    /// Des ruines aussi. Les arbres de l'île leur font place : les leurs ont poussé dedans.
    pub(crate) fn strew(&mut self, ruins: &[Ruin], k: usize) {
        for (n, s) in ruins[k].stones.iter().enumerate() {
            self.dig_in((s.x, s.z), s.radius());
            self.lay(Disc { id: stone_id(k as u32, n), x: s.x, z: s.z, r: s.radius() }, true);
        }
    }

    /// Une statue de plus : on en fait le tour.
    pub(crate) fn raise(&mut self, id: u32, (x, z): (i32, i32)) {
        self.dig_in((x, z), PLINTH);
        self.lay(Disc { id, x, z, r: PLINTH }, true);
    }

    /// Les arbres d'ici font place.
    pub(crate) fn dig_in(&mut self, (x, z): (i32, i32), r: i32) {
        let under = [0, r / 2, r].into_iter().flat_map(|far| (0..24).map(move |a| around(x, z, a, far)));
        let cells: Vec<usize> = under.filter_map(|(x, z)| self.cell(x, z)).collect();
        for cell in cells.into_iter().filter(|&c| self.terrain.deposit[c] == Deposit::None) {
            (self.terrain.forest[cell], self.left[cell]) = (false, 0);
        }
    }

    /// La colline du gardien, ou le creux qu'il a laissé en se levant : on y passe alors, mais on n'y bâtit pas.
    pub(crate) fn nest(&mut self, (x, z): (i32, i32), asleep: bool) {
        self.remove(HILL);
        self.lay(Disc { id: HILL, x, z, r: GIRTH }, asleep);
    }

    fn lay(&mut self, disc: Disc, solid: bool) {
        self.all.insert(disc.id, disc);
        if solid {
            for cell in self.touched(disc) {
                self.discs[cell].push(disc);
            }
            self.rewall(disc);
        }
    }

    pub fn remove(&mut self, id: u32) {
        let Some(disc) = self.all.remove(&id) else { return };
        self.flows.remove(&Spot::Building(id));
        let cells = self.touched(disc);
        if cells.iter().any(|&c| self.discs[c].contains(&disc)) {
            for cell in cells {
                self.discs[cell].retain(|d| d.id != id);
            }
            self.rewall(disc);
        }
    }

    /// Les cases dont un bâtiment ferme peut-être un passage.
    fn touched(&self, disc: Disc) -> Vec<usize> {
        let grid = self.grid();
        let Some(cell) = self.cell(disc.x, disc.z) else { return vec![] };
        let mut cells = grid.within(cell, 4);
        cells.retain(|&i| {
            let (x, z) = grid.center(i);
            length(x - disc.x, z - disc.z) < disc.r + AROUND
        });
        cells
    }

    fn rewall(&mut self, disc: Disc) {
        for cell in self.touched(disc) {
            self.terrain.walls[cell] = self.walls(cell, &self.discs[cell]);
        }
        self.changed();
    }

    /// Les côtés d'une case que ferment ces bâtiments.
    fn walls(&self, cell: usize, discs: &[Disc]) -> u8 {
        let grid = self.grid();
        let (x, z) = grid.center(cell);
        let mut walls = 0;
        for d in discs {
            let r = d.r + UNIT_RADIUS;
            if length(x - d.x, z - d.z) < r {
                return SHUT;
            }
            for (k, side) in grid.sides(cell).into_iter().enumerate() {
                let Some((sx, sz)) = side.map(|j| grid.center(j)) else { continue };
                let along = i64::from(d.x - x) * i64::from(sx - x) + i64::from(d.z - z) * i64::from(sz - z);
                let whole = i64::from(sx - x).pow(2) + i64::from(sz - z).pow(2);
                let at = |a: i32, b: i32| a + (i64::from(b - a) * along.clamp(0, whole) / whole) as i32;
                if length(at(x, sx) - d.x, at(z, sz) - d.z) < r {
                    walls |= 1 << k;
                }
            }
        }
        walls
    }

    /// Le bâtiment où l'on se cognerait en se tenant là.
    fn against(&self, cell: usize, x: i32, z: i32, margin: i32) -> Option<Disc> {
        self.discs[cell].iter().find(|d| length(x - d.x, z - d.z) < d.r + margin).copied()
    }

    /// Peut-on se tenir là ?
    pub fn free(&self, x: i32, z: i32) -> bool {
        self.cell(x, z).is_some_and(|c| self.terrain.walkable(c) && self.against(c, x, z, UNIT_RADIUS).is_none())
    }

    /// Peut-on aller tout droit de l'un à l'autre ?
    pub fn clear(&self, (x, z): (i32, i32), (tx, tz): (i32, i32)) -> bool {
        let t = &self.terrain;
        let steps = length(tx - x, tz - z) / 300 + 1;
        let Some(mut from) = self.cell(x, z) else { return false };
        for s in 1..=steps {
            let at = |a: i32, b: i32| a + (i64::from(b - a) * i64::from(s) / i64::from(steps)) as i32;
            let (px, pz) = (at(x, tx), at(z, tz));
            let Some(to) = self.cell(px, pz) else { return false };
            if to != from && !(t.grid.near(from).any(|j| j == to) && t.linked(from, to)) {
                return false;
            }
            if self.against(to, px, pz, SIGHT).is_some() {
                return false;
            }
            from = to;
        }
        true
    }

    /// Le pas que l'on fait vraiment, de `at` vers `to` : on longe les bâtiments. `None` : c'est bouché.
    pub fn slide(&self, at: (i32, i32), to: (i32, i32), way: (i32, i32)) -> Option<(i32, i32)> {
        let t = &self.terrain;
        let from = self.cell(at.0, at.1)?;
        let mut to = to;
        for _ in 0..3 {
            let cell = self.cell(to.0, to.1)?;
            if cell != from && !t.linked(from, cell) {
                return None;
            }
            let Some(d) = self.against(cell, to.0, to.1, TOUCH) else { return Some(to) };
            let (ox, oz) = (at.0 - d.x, at.1 - d.z);
            let out = length(ox, oz).max(1);
            let step = length(to.0 - at.0, to.1 - at.1).max(40);
            // Déjà trop près : on commence par s'écarter.
            if out < d.r + TOUCH - 40 {
                return Some((at.0 + ox * step / out, at.1 + oz * step / out));
            }
            // Le long du mur, du côté qui rapproche du but.
            let side = i64::from(-oz) * i64::from(way.0 - at.0) + i64::from(ox) * i64::from(way.1 - at.1);
            let side = if side < 0 { -1 } else { 1 };
            let (nx, nz) = (ox - side * oz * step / out, oz + side * ox * step / out);
            let far = length(nx, nz).max(1);
            let r = d.r + TOUCH + 2;
            to = (
                d.x + (i64::from(nx) * i64::from(r) / i64::from(far)) as i32,
                d.z + (i64::from(nz) * i64::from(r) / i64::from(far)) as i32,
            );
        }
        None
    }

    /// Qui se trouve sur un chantier s'en écarte : de combien, et vers où.
    pub fn repel(&self, cell: usize, x: i32, z: i32) -> (i32, i32) {
        let Some(d) = self.against(cell, x, z, TOUCH) else { return (0, 0) };
        let (ox, oz) = (x - d.x, z - d.z);
        let out = length(ox, oz);
        if out == 0 {
            return (120, 0);
        }
        let push = (d.r + TOUCH - out).clamp(8, 120);
        (ox * push / out, oz * push / out)
    }

    /// La région où l'on se trouve, même dans l'angle d'un mur.
    pub fn region(&self, x: i32, z: i32) -> Option<u32> {
        let cell = self.cell(x, z)?;
        self.grid().within(cell, 3).into_iter().map(|c| self.regions[c]).find(|r| *r != 0)
    }

    /// Le point accessible le plus proche de celui que l'on vise.
    pub fn landing(&self, x: i32, z: i32, region: u32) -> Option<(usize, i32, i32)> {
        let grid = self.grid();
        let aimed = self.cell(x, z)?;
        if self.regions[aimed] == region && self.against(aimed, x, z, UNIT_RADIUS).is_none() {
            return Some((aimed, x, z));
        }
        let near = grid.within(aimed, 14).into_iter().filter(|&i| self.regions[i] == region);
        let best = near.min_by_key(|&i| {
            let (cx, cz) = grid.center(i);
            (length(cx - x, cz - z), i)
        })?;
        let (cx, cz) = grid.center(best);
        Some((best, cx, cz))
    }

    fn targets(&self, spot: Spot) -> Vec<usize> {
        let t = &self.terrain;
        match spot {
            Spot::Cell(c) | Spot::Prey(c) => vec![c as usize],
            Spot::Beside(c) => t.grid.near(c as usize).filter(|&j| t.walkable(j) && t.walls[j] != SHUT).collect(),
            Spot::Building(id) => {
                let Some(&d) = self.all.get(&id) else { return vec![] };
                let Some(cell) = self.cell(d.x, d.z) else { return vec![] };
                let mut doors = t.grid.within(cell, 3);
                doors.retain(|&i| {
                    let (x, z) = t.grid.center(i);
                    let far = length(x - d.x, z - d.z);
                    let r = d.r + UNIT_RADIUS + 20;
                    if !t.walkable(i) || t.walls[i] == SHUT || !(r..r + STEP_X).contains(&far) {
                        return false;
                    }
                    self.clear((x, z), (d.x + (x - d.x) * r / far, d.z + (z - d.z) * r / far))
                });
                doors
            }
        }
    }

    /// Ce qu'il en coûte d'aller là de chaque case. Un chemin déjà calculé reste bon quelques instants après un
    /// changement : `refresh` les refait peu à peu.
    pub fn flow(&mut self, spot: Spot, tick: u32) -> Arc<Vec<i32>> {
        if let Some(flow) = self.flows.get_mut(&spot) {
            flow.used = tick;
            return flow.dist.clone();
        }
        if self.flows.len() >= FLOWS_KEPT
            && let Some(oldest) = self.flows.iter().min_by_key(|(s, f)| (f.used, **s)).map(|(s, _)| *s)
        {
            self.flows.remove(&oldest);
        }
        self.trace(spot, tick)
    }

    fn trace(&mut self, spot: Spot, used: u32) -> Arc<Vec<i32>> {
        let limit = if matches!(spot, Spot::Prey(_)) { CHASE } else { FAR };
        let dist = Arc::new(self.terrain.flow_within(&self.targets(spot), limit));
        self.flows.insert(spot, Flow { used, version: self.version, dist: dist.clone() });
        dist
    }

    pub fn refresh(&mut self, tick: u32) {
        let version = self.version;
        self.flows.retain(|s, f| f.version == version || (!matches!(s, Spot::Prey(_)) && f.used + FORGOTTEN > tick));
        let stale: Vec<(Spot, u32)> =
            self.flows.iter().filter(|(_, f)| f.version != version).map(|(s, f)| (*s, f.used)).take(FLOWS_A_TICK).collect();
        for (spot, used) in stale {
            self.trace(spot, used);
        }
    }

    /// Ce qu'il en coûte d'aller d'ici jusque-là, même de l'angle d'un mur.
    pub fn cost(&mut self, spot: Spot, cell: usize, tick: u32) -> i32 {
        let flow = self.flow(spot, tick);
        if flow[cell] < FAR { flow[cell] } else { self.grid().near(cell).map(|j| flow[j]).min().unwrap_or(FAR) }
    }

    /// Le terrain se prête-t-il à ce bâtiment, à cet endroit ? Rien n'impose d'alignement, et la pente n'empêche rien :
    /// on y taille un replat.
    pub fn fits(&self, make: Make, x: i32, z: i32) -> Result<(), No> {
        self.stands(make, x, z)?;
        if make.solid() { self.passable(Disc { id: u32::MAX, x, z, r: make.plan().radius }) } else { Ok(()) }
    }

    /// Comme `fits`, sans vérifier que l'on passe encore partout : c'est cela seul qui prend du temps.
    pub fn stands(&self, make: Make, x: i32, z: i32) -> Result<(), No> {
        self.settles(make.plan().radius, (x, z), true)
    }

    /// Des ruines y tiendraient-elles, ou une colline ? Au milieu des arbres, oui. `sure` : et sans fermer un passage.
    pub(crate) fn rests(&self, r: i32, (x, z): (i32, i32), sure: bool) -> bool {
        self.settles(r, (x, z), false).is_ok() && (!sure || self.passable(Disc { id: u32::MAX, x, z, r }).is_ok())
    }

    fn settles(&self, r: i32, (x, z): (i32, i32), cleared: bool) -> Result<(), No> {
        let t = &self.terrain;
        let check = |px: i32, pz: i32, under: bool| {
            let i = self.cell(px, pz).ok_or(No::Water)?;
            match () {
                () if self.molten(i) => Err(No::Lava),
                () if t.water[i] == Water::Bed => Err(No::Bed),
                () if t.water[i] != Water::Land => Err(No::Water),
                () if self.waters.pools[i] => Err(No::Lake),
                () if t.level[i] >= MOUNTAIN => Err(No::Rock),
                () if t.deposit[i] != Deposit::None => Err(No::Deposit),
                () if under && cleared && t.forest[i] => Err(No::Trees),
                () if under && t.low[i] => Err(No::Tide),
                () => Ok(()),
            }
        };
        check(x, z, true)?;
        for (far, under) in [(r / 2, true), (r, true), (r + UNIT_RADIUS * 2, false)] {
            for a in 0..24 {
                let (px, pz) = around(x, z, a, far);
                check(px, pz, under)?;
            }
        }
        for d in self.all.values() {
            if length(x - d.x, z - d.z) < r + d.r + LANE {
                return Err(No::Crowded);
            }
        }
        Ok(())
    }

    /// Peut-on encore aller partout une fois ce bâtiment posé ?
    fn passable(&self, disc: Disc) -> Result<(), No> {
        let mut after = self.terrain.walls.clone();
        let mut filled = 0;
        for cell in self.touched(disc) {
            after[cell] |= self.walls(cell, &[disc]);
            filled += usize::from(after[cell] == SHUT && self.regions[cell] == self.main.0);
        }
        let reached = self.terrain.spread(self.main.0, &self.regions, &after);
        if reached + filled + LOST < self.main.1 || !self.brimful(&after) || !self.dry_shod(after) {
            Err(No::Path)
        } else {
            Ok(())
        }
    }

    /// Avec ces murs-là, passera-t-on encore partout quand les lacs seront pleins, et que l'eau sera revenue dans les lits ?
    fn brimful(&self, walls: &[u8]) -> bool {
        let (t, pools) = (&self.terrain, &self.waters.pools);
        let wet = |i: usize| pools[i] || t.water[i] == Water::Bed || t.low[i];
        !self.waters.any || self.lost(walls, wet) <= self.lost(&t.walls, wet).max(LOST)
    }

    /// Avec ces murs-là, la terre ferme tient-elle encore d'un seul morceau quand la mer monte ?
    fn dry_shod(&self, mut walls: Vec<u8>) -> bool {
        let low = &self.terrain.low;
        if self.flooded || !low.contains(&true) {
            return true;
        }
        (0..walls.len()).filter(|&i| low[i]).for_each(|i| walls[i] = SHUT);
        let dry = (0..walls.len()).filter(|&i| walls[i] != SHUT && self.regions[i] == self.main.0).count();
        self.terrain.spread(self.main.0, &self.regions, &walls) + LOST >= dry
    }

    /// Le chemin jusqu'à cette case, vu de `at` : les prochaines cases à traverser.
    pub fn path(&self, flow: &[i32], at: usize, ahead: usize) -> Vec<(i32, i32)> {
        let mut path = Vec::with_capacity(ahead);
        let mut c = at;
        while path.len() < ahead
            && let Some(j) = self.terrain.open(c).min_by_key(|&j| (flow[j], j))
            && flow[j] < flow[c]
        {
            path.push(self.grid().center(j));
            c = j;
        }
        path
    }

    /// Pris dans l'angle d'un mur : la case par où retrouver son chemin.
    pub fn way_out(&self, flow: &[i32], at: usize, x: i32, z: i32) -> Option<(i32, i32)> {
        let grid = self.grid();
        let out = grid.within(at, 3).into_iter().filter(|&j| flow[j] < FAR).min_by_key(|&j| {
            let c = grid.center(j);
            (!self.clear((x, z), c), flow[j] + length(c.0 - x, c.1 - z) * 10 / HEX, j)
        });
        out.map(|j| grid.center(j))
    }
}
