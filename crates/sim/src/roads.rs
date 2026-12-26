//! Les routes. Personne ne les construit : dès l'âge du bronze, un village relie ses portes à son foyer, et ses marchés au bout
//! de leurs routes commerciales. Les premières suivent les sentiers que l'on a le plus battus. À chaque époque on les retrace, du
//! foyer vers les bords, plus droites et plus larges, et les caravanes ne les quittent plus.

use std::cmp::Reverse;
use std::collections::{BTreeMap, BinaryHeap};

use serde::{Deserialize, Serialize};

use crate::grid::HEX;
use crate::land::{Land, Spot};
use crate::math::{around, length};
use crate::terrain::{Biome, Deposit, MOUNTAIN, Water};
use crate::trade::POST_RADIUS;
use crate::trails::{FULL, MESH};
use crate::walk::Goal;
use crate::works::Make;
use crate::world::{Building, Target, World};

type Point = (i32, i32);

/// Tous les combien de pas un joueur trace une route, chacun son tour.
const TURN: u32 = 3;
/// On ne bâtit pas sa route plus près d'un mur.
const MARGIN: i32 = 180;
/// Un mur l'a coupée quand il la mord d'autant : jamais le cas d'une route que l'on vient de tracer.
const BITES: i32 = 200;
/// Du mur au pas de la porte.
const PORCH: i32 = 380;
/// Une maille de bon terrain, à traverser tout droit.
const PLAIN: i32 = 10;
const ACROSS: [i32; 2] = [5, 7];
/// Ce que pèse le chemin déjà tracé, en centièmes de ce que coûterait le même à neuf : on rejoint la rue la plus proche.
const TRODDEN: i32 = 50;
/// Au-delà, c'est trop loin pour y mener une route.
const ENOUGH: i32 = 100 * 2 * 110;
/// Par époque : ce que valent encore les vieux sentiers, en centièmes ; jusqu'où l'on tire droit, en mailles ; et ce que l'on
/// accepte de payer pour cela, en centièmes. La ligne de la pierre ne sert pas.
const HABIT: [i32; 6] = [0, 50, 38, 24, 10, 0];
const STRAIGHT: [usize; 6] = [0, 5, 10, 18, 30, 44];
const TOLL: [i32; 6] = [0, 3, 8, 15, 22, 28];
/// Les tournants s'arrondissent.
const ROUNDS: usize = 6;
/// D'aussi loin une caravane rejoint sa route, et le bout qu'elle en voit.
const NEARBY: i32 = 4 * HEX;
const AHEAD: i32 = 3 * MESH / 2;
const SEEN: usize = 8;
const CLOSE: i32 = 150;
const TIGHT: i32 = 40;
/// Ce qu'elle accepte de détour pour revenir sur sa route.
const AROUND: i32 = 120;
/// De combien l'on s'y tient à droite, et par époque.
const LANE: (i32, i32) = (70, 28);

/// Où mène une route.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug, Serialize, Deserialize)]
pub enum End {
    /// Une rue, du foyer à ce bâtiment.
    Street,
    /// Du marché à son ponton.
    Pier,
    /// Du marché au bout de sa route commerciale.
    Post(u32),
    Market(u32),
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Way {
    /// Le bâtiment qu'elle sert.
    pub from: u32,
    pub end: End,
    pub owner: u8,
    /// L'époque où on l'a tracée.
    pub age: u8,
    /// Point par point, une maille à la fois. Deux routes qui se rejoignent ont ensuite les mêmes. Aucun : on n'y arrive pas.
    pub path: Vec<Point>,
}

#[derive(Clone, Default)]
pub struct Roads {
    pub ways: Vec<Way>,
    /// Change avec elles.
    pub version: u32,
    /// Ce qu'était le sol la dernière fois que chacun a relu ses routes.
    seen: Vec<u32>,
}

/// Le pas de la porte de ce bâtiment.
fn porch(b: &Building) -> Point {
    around(b.x, b.z, (i32::from(b.turn) * 3 + 16) / 32, b.make.plan().radius + PORCH)
}

/// Le sol où l'on trace, maille par maille : ce qu'il en coûte d'y passer, zéro si l'on ne passe pas.
struct Ground<'a> {
    world: &'a World,
    age: usize,
    walls: Vec<Wall>,
    cost: Vec<i32>,
    /// Une route de caravane : on doit pouvoir la suivre au pas près. Une rue peut serrer les murs qu'elle dessert.
    strict: bool,
    root: Point,
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Wall {
    Far,
    Near,
    /// Le pied du bâtiment desservi.
    Own,
    Shut,
}

impl<'a> Ground<'a> {
    fn new(world: &'a World, age: usize, strict: bool, own: [u32; 2], root: Point) -> Self {
        let trails = &world.trails;
        let mut walls = vec![Wall::Far; trails.w * trails.h];
        for (id, x, z, r) in world.obstacles() {
            for k in trails.around(x, z, r + MARGIN + MESH) {
                let (px, pz) = trails.middle(k);
                let wall = match length(px - x, pz - z) - r - MARGIN {
                    MESH.. => Wall::Far,
                    0.. => Wall::Near,
                    _ if !strict && own.contains(&id) => Wall::Own,
                    _ => Wall::Shut,
                };
                walls[k] = walls[k].max(wall);
            }
        }
        Self { world, age, walls, cost: vec![-1; trails.w * trails.h], strict, root }
    }

    fn at(&mut self, k: usize) -> i32 {
        if self.cost[k] < 0 {
            self.cost[k] = self.price(k);
        }
        self.cost[k]
    }

    fn price(&self, k: usize) -> i32 {
        let (x, z) = self.world.trails.middle(k);
        let t = &self.world.land.terrain;
        let Some(cell) = self.world.land.cell(x, z) else { return 0 };
        let dry = matches!(t.water[cell], Water::Land | Water::Ford) && t.level[cell] < MOUNTAIN && !t.low[cell];
        if self.walls[k] == Wall::Shut || !dry || t.deposit[cell] != Deposit::None {
            return 0;
        }
        let base = match (t.water[cell], t.forest[cell]) {
            (Water::Ford, _) => 3 * PLAIN,
            (_, true) => 4 * PLAIN,
            _ if t.biome[cell] == Biome::Marsh => PLAIN * 5 / 4,
            _ => PLAIN,
        };
        let base = if self.walls[k] == Wall::Own { base * 5 } else { base };
        let worn = i32::from(self.world.trails.worn[k].min(FULL));
        (base * 10 - base * worn * HABIT[self.age] / (10 * i32::from(FULL))).max(1)
    }

    /// Va-t-on tout droit d'un point à l'autre ? Une caravane doit y passer à l'aller comme au retour, si ce n'est pour quitter la
    /// porte d'où elle part.
    fn joined(&self, a: Point, b: Point) -> bool {
        split(a, b).windows(2).all(|w| self.passes(w[0], w[1]))
    }

    /// Le même, d'une maille à sa voisine.
    fn passes(&self, a: Point, b: Point) -> bool {
        let land = &self.world.land;
        let same = land.cell(a.0, a.1).zip(land.cell(b.0, b.1));
        // L'eau reviendra dans un lit à sec.
        if same.is_some_and(|(a, b)| [a, b].iter().any(|c| land.terrain.water[*c] == Water::Bed)) {
            return false;
        }
        let same = same.is_some_and(|(a, b)| a == b || !self.strict && land.terrain.linked(a, b));
        let far = |p: Point| self.world.trails.index(p.0, p.1).is_some_and(|k| self.walls[k] == Wall::Far);
        if !self.strict || same && far(a) && far(b) { same } else { a == self.root || both(land, a, b) }
    }

    /// Ce que coûterait la ligne droite. `None` : elle bute quelque part.
    fn line(&mut self, a: Point, b: Point) -> Option<i32> {
        let far = length(b.0 - a.0, b.1 - a.1);
        let steps = (far * 2 / MESH).max(1);
        let mut all = 0;
        for s in 1..=steps {
            let at = |a: i32, b: i32| a + (i64::from(b - a) * i64::from(s) / i64::from(steps)) as i32;
            let k = self.world.trails.index(at(a.0, b.0), at(a.1, b.1))?;
            let cost = self.at(k);
            if cost == 0 {
                return None;
            }
            all += cost;
        }
        let clear = self.joined(a, b);
        clear.then_some((i64::from(all) * i64::from(far) / i64::from(steps) / i64::from(MESH)) as i32)
    }
}

impl World {
    /// Chacun son tour, un joueur relit ses routes, et en trace une.
    pub(crate) fn pave(&mut self) {
        if !self.tick.is_multiple_of(TURN) {
            return;
        }
        let players = self.out.len();
        let player = (self.tick / TURN) as usize % players;
        self.roads.seen.resize(players, u32::MAX);
        let before = self.roads.ways.len();
        self.forsake(player as u8);
        let mut changed = self.roads.ways.len() != before;
        let age = self.age(player as u8);
        if age > 0
            && let Some((from, end)) = self.wanted(player as u8, age)
        {
            let path = self.trace(player as u8, from, end, age).unwrap_or_default();
            let way = Way { from, end, owner: player as u8, age, path };
            match self.roads.ways.iter().position(|w| (w.from, w.end) == (from, end)) {
                Some(k) => self.roads.ways[k] = way,
                None => self.roads.ways.push(way),
            }
            changed = true;
        }
        if changed {
            self.roads.version += 1;
            self.trails.pave(&self.roads.ways);
        }
    }

    /// Les routes que ce bâtiment appelle.
    fn calls_for(b: &Building) -> impl Iterator<Item = End> + use<> {
        let trade = b.route.and_then(|r| match r.to {
            Target::Post(k) => Some(End::Post(k)),
            Target::Building(id) => Some(End::Market(id)),
            _ => None,
        });
        let street = !matches!(b.make, Make::Hearth | Make::Dam);
        [street.then_some(End::Street), b.harbor.as_ref().map(|_| End::Pier), trade].into_iter().flatten()
    }

    /// Une route qui ne mène plus à rien s'efface, comme celle sur laquelle on vient de bâtir.
    fn forsake(&mut self, player: u8) {
        let mut ways = std::mem::take(&mut self.roads.ways);
        let fresh = std::mem::replace(&mut self.roads.seen[usize::from(player)], self.land.version()) != self.land.version();
        ways.retain(|w| {
            if w.owner != player {
                return true;
            }
            let Some(b) = self.building(w.from).filter(|b| b.owner == player && b.hp > 0) else { return false };
            if !Self::calls_for(b).any(|end| end == w.end) {
                return false;
            }
            !fresh || self.sound(w.from, w.end, &w.path)
        });
        self.roads.ways = ways;
    }

    /// Rien ne la coupe, et les caravanes peuvent la suivre dans les deux sens. Ses deux bouts, au pas d'une porte, ne comptent
    /// pas. C'est toujours vrai d'une route que l'on vient de tracer.
    fn sound(&self, from: u32, end: End, path: &[Point]) -> bool {
        let inner = path.get(1..path.len().max(2) - 1).unwrap_or_default();
        let hearth = |id: u32| self.building(id).is_some_and(|b| b.make == Make::Hearth);
        let bitten = |(id, x, z, r)| {
            let own = id == from || end == End::Market(id) || hearth(id);
            !own && inner.iter().any(|p| length(p.0 - x, p.1 - z) < r - BITES)
        };
        let strict = matches!(end, End::Post(_) | End::Market(_));
        // Un lac est monté dessus.
        let (was, now) = (&self.map.terrain.water, &self.land.terrain.water);
        let sunk = |p: &Point| self.land.cell(p.0, p.1).is_some_and(|c| was[c] == Water::Land && now[c] != Water::Land);
        !inner.iter().any(sunk)
            && !self.obstacles().any(bitten)
            && (!strict || inner.windows(2).all(|p| both(&self.land, p[0], p[1])))
    }

    /// Celle qu'il faut tracer maintenant : les rues d'abord, en partant du foyer.
    fn wanted(&self, player: u8, age: u8) -> Option<(u32, End)> {
        let home = self.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth && b.done())?;
        let mine = self.buildings.iter().filter(|b| b.owner == player && b.done() && b.hp > 0);
        let all = mine.flat_map(|b| Self::calls_for(b).map(move |end| (end, length(b.x - home.x, b.z - home.z), b.id)));
        let laid = |end: End, id: u32| self.roads.ways.iter().any(|w| (w.from, w.end, w.age) == (id, end, age));
        all.filter(|(end, _, id)| !laid(*end, *id)).min().map(|(end, _, id)| (id, end))
    }

    /// Depuis ce point, tout ce que l'on atteint par les rues de cette époque : à quelle distance, et par où.
    fn streets(&self, player: u8, age: u8, root: Point, strict: bool) -> BTreeMap<Point, (i32, Point)> {
        let mut near: BTreeMap<Point, Vec<Point>> = BTreeMap::new();
        for w in self.roads.ways.iter().filter(|w| (w.owner, w.age, w.end) == (player, age, End::Street)) {
            // Le pas d'une porte ne mène qu'à elle, sauf celui d'où l'on part.
            for pair in w.path.windows(2).filter(|p| !strict || p.contains(&root) || both(&self.land, p[0], p[1])) {
                near.entry(pair[0]).or_default().push(pair[1]);
                near.entry(pair[1]).or_default().push(pair[0]);
            }
        }
        let mut all = BTreeMap::from([(root, (0, root))]);
        let mut open = BinaryHeap::from([Reverse((0, root))]);
        while let Some(Reverse((far, at))) = open.pop() {
            if all[&at].0 < far {
                continue;
            }
            for &to in near.get(&at).into_iter().flatten() {
                let far = far + length(to.0 - at.0, to.1 - at.1);
                if all.get(&to).is_none_or(|known| far < known.0) {
                    all.insert(to, (far, at));
                    open.push(Reverse((far, to)));
                }
            }
        }
        all
    }

    /// La route la plus commode : elle quitte les rues là où il le faut, puis va au plus court. `None` : on n'y arrive pas.
    fn trace(&self, player: u8, from: u32, end: End, age: u8) -> Option<Vec<Point>> {
        let b = self.building(from)?;
        let home = self.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth)?;
        // D'où l'on part, où l'on va, et de combien on peut s'en tenir loin.
        let (root, (x, z), near) = match end {
            End::Street => (porch(home), porch(b), MESH),
            End::Pier => (porch(b), *b.harbor.as_ref()?.lane.first()?, 2 * MESH),
            End::Post(k) => self.posts.get(k as usize).map(|p| (porch(b), (p.x, p.z), POST_RADIUS + PORCH + MESH))?,
            End::Market(id) => (porch(b), porch(self.building(id)?), MESH),
        };
        let whose = if let End::Market(id) = end { id } else { b.id };
        let strict = matches!(end, End::Post(_) | End::Market(_));
        let mut ground =
            Ground::new(self, usize::from(age), strict, [whose, if end == End::Street { home.id } else { b.id }], root);
        let trails = &self.trails;
        let streets = self.streets(player, age, root, strict);
        let (mut cost, mut back) = (vec![i32::MAX; trails.w * trails.h], vec![u32::MAX; trails.w * trails.h]);
        let mut start: BTreeMap<usize, Point> = BTreeMap::new();
        let mut open = BinaryHeap::new();
        // Ce qu'il reste à payer, au mieux, vu d'ici : on ne cherche que de ce côté-là.
        let left = |p: Point| (length(p.0 - x, p.1 - z) - near).max(0) / MESH * (98 - HABIT[usize::from(age)]);
        for (p, (far, _)) in &streets {
            let Some(k) = trails.index(p.0, p.1) else { continue };
            let c = (i64::from(*far) * i64::from(PLAIN * 10 * TRODDEN) / i64::from(MESH) / 100) as i32;
            if c < cost[k] {
                cost[k] = c;
                start.insert(k, *p);
                open.push(Reverse((c + left(*p), c, k as u32)));
            }
        }
        // Le dernier point : au pas de la porte, ou au bord du comptoir.
        let tip = |(px, pz): Point| match end {
            End::Post(_) => {
                let far = length(px - x, pz - z).max(1);
                (x + (px - x) * POST_RADIUS / far, z + (pz - z) * POST_RADIUS / far)
            }
            End::Street | End::Pier | End::Market(_) => (x, z),
        };
        let there = |ground: &Ground, k: usize| {
            let at = trails.middle(k);
            let steps = split(at, tip(at));
            length(at.0 - x, at.1 - z) <= near && steps[..steps.len() - 1].windows(2).all(|w| ground.passes(w[0], w[1]))
        };
        // Aucune maille où s'arrêter : inutile de chercher par toute l'île.
        if !trails.around(x, z, near).into_iter().any(|k| ground.at(k) > 0 && there(&ground, k)) {
            return None;
        }
        let goal = loop {
            let Reverse((_, c, k)) = open.pop()?;
            let k = k as usize;
            if c > cost[k] {
                continue;
            }
            if there(&ground, k) {
                break k;
            }
            if c > ENOUGH {
                return None;
            }
            let here = ground.at(k).max(1);
            let (at, middle) = (start.get(&k).copied(), trails.middle(k));
            for (to, slant) in trails.beside(k) {
                let there = ground.at(to);
                // Des rues, on sort toujours, même si un mur s'est approché.
                let next = c + (here + there) * ACROSS[usize::from(slant)] / PLAIN;
                let side = trails.middle(to);
                if there > 0 && next < cost[to] && at.map_or_else(|| ground.passes(middle, side), |at| ground.joined(at, side)) {
                    (cost[to], back[to]) = (next, k as u32);
                    start.remove(&to);
                    open.push(Reverse((next + left(side), next, to as u32)));
                }
            }
        };
        let mut nodes = vec![goal];
        while !start.contains_key(nodes.last()?) {
            nodes.push(back[*nodes.last()?] as usize);
        }
        nodes.reverse();
        let join = start[&nodes[0]];
        let mut new = self.straighten(&mut ground, &nodes, &cost, usize::from(age), join);
        new.push(tip(*new.last()?));
        let mut path: Vec<Point> = std::iter::successors(Some(join), |p| (*p != root).then(|| streets[p].1)).skip(1).collect();
        path.reverse();
        path.extend(bend(&mut ground, new));
        self.sound(from, end, &path).then_some(path)
    }

    /// On tire droit partout où cela ne coûte guère plus.
    fn straighten(&self, ground: &mut Ground, nodes: &[usize], cost: &[i32], age: usize, join: Point) -> Vec<Point> {
        let at = |k: usize| if k == 0 { join } else { self.trails.middle(nodes[k]) };
        let (mut out, mut k) = (vec![at(0)], 0);
        while k + 1 < nodes.len() {
            let far = (k + STRAIGHT[age]).min(nodes.len() - 1);
            let fair = |j: usize| (cost[nodes[j]] - cost[nodes[k]]) * (100 + TOLL[age]) / 100;
            let next = (k + 2..=far).rev().find(|&j| ground.line(at(k), at(j)).is_some_and(|c| c <= fair(j)));
            k = next.unwrap_or(k + 1);
            out.push(at(k));
        }
        out
    }

    /// Une caravane suit sa route, dans un sens ou dans l'autre. `false` : elle n'en a pas, en est trop loin, ou arrive.
    pub(crate) fn keep_to_road(&mut self, k: usize, market: u32, away: bool) -> bool {
        let u = &self.units[k];
        let trade = |w: &&Way| w.from == market && matches!(w.end, End::Post(_) | End::Market(_));
        let Some(way) = self.roads.ways.iter().find(trade) else { return false };
        let (from, goal) = ((u.x, u.z), u.goal);
        let far = |p: &Point| length(p.0 - from.0, p.1 - from.1);
        // Ce qu'elle vise sur sa route, elle s'y tient, et ne regarde plus loin qu'en s'en approchant.
        if goal.is_some_and(|g| matches!(g.spot, Spot::Prey(_)) && (g.reach() < MESH || far(&(g.x, g.z)) > AHEAD)) {
            return true;
        }
        let Some((at, off)) = way.path.iter().map(far).enumerate().min_by_key(|(_, far)| *far) else { return false };
        let (last, side) = (way.path.len() - 1, LANE.0 + LANE.1 * i32::from(way.age));
        // On marche vers un point jusqu'à en être à cette distance : rien ne doit cacher ni l'un ni l'autre.
        let open = |p: &Point, reach: i32| {
            let end = Goal::to(p.0, p.1, Spot::Prey(0), reach).end(from.0, from.1);
            self.land.clear(from, *p) && self.land.clear(from, end)
        };
        let toward = |p: Point| (p, if far(&p) > AHEAD { MESH } else { CLOSE });
        // Le premier point de la route qui ne soit pas déjà sous ses roues et que rien ne cache, ou au moins le plus loin en vue.
        let (mut seen, mut beyond) = (None, None);
        for n in (1..=SEEN).take_while(|_| off <= NEARBY) {
            let (to, prior) = if away { (at + n, at + n - 1) } else { (at.wrapping_sub(n), at + 1 - n) };
            if to == 0 || to >= last {
                break;
            }
            let ((x, z), (px, pz)) = (way.path[to], way.path[prior]);
            // Chacun tient sa droite, d'autant mieux que la route est large.
            let (dx, dz, step) = (x - px, z - pz, length(x - px, z - pz).max(1));
            let right = (x - dz * side / step, z + dx * side / step);
            let right = Some(right).filter(|p| self.trails.road(p.0, p.1).is_some() && self.land.free(p.0, p.1));
            let found =
                [right, Some((x, z))].into_iter().flatten().map(toward).find(|(p, reach)| far(p) > *reach && open(p, *reach));
            seen = found.or(seen);
            if found.is_some_and(|(_, reach)| reach == MESH) {
                beyond = None;
                break;
            }
            beyond = Some((x, z)).filter(|p| far(p) > AHEAD).or(beyond);
        }
        // Un coin de falaise ou de mur le lui cache : elle revient au milieu, ou le contourne si ce n'est pas trop loin.
        let beside = Some((way.path[at], TIGHT)).filter(|(p, reach)| beyond.is_some() && far(p) > *reach && open(p, *reach));
        let mut next = seen.or(beside);
        if let (None, Some(p)) = (next, beyond)
            && let (Some(here), Some(cell)) = (self.land.cell(from.0, from.1), self.land.cell(p.0, p.1))
            && cell != here
            && self.land.cost(Spot::Prey(cell as u32), here, self.tick) < AROUND
        {
            next = Some((p, MESH));
        }
        if let Some(((x, z), reach)) = next
            && let Some(cell) = self.land.cell(x, z)
        {
            self.units[k].goal = Some(Goal::to(x, z, Spot::Prey(cell as u32), reach));
            return true;
        }
        // L'arrivée se fait comme partout ailleurs.
        if goal.is_some_and(|g| matches!(g.spot, Spot::Prey(_))) {
            self.units[k].goal = None;
        }
        false
    }
}

/// Un point par maille, et des tournants ronds.
fn bend(ground: &mut Ground, corners: Vec<Point>) -> Vec<Point> {
    let mut path = vec![corners[0]];
    corners.windows(2).for_each(|w| path.extend(&split(w[0], w[1])[1..]));
    let last = path.len() - 1;
    for _ in 0..ROUNDS {
        let was = path.clone();
        for k in 1..last {
            let mean = |a: i32, b: i32, c: i32| (a + 2 * b + c) / 4;
            let p = (mean(was[k - 1].0, was[k].0, was[k + 1].0), mean(was[k - 1].1, was[k].1, was[k + 1].1));
            let clear = ground.joined(path[k - 1], p) && (k + 1 == last || ground.joined(p, path[k + 1]));
            if clear && ground.world.trails.index(p.0, p.1).is_some_and(|node| ground.at(node) > 0) {
                path[k] = p;
            }
        }
    }
    path.dedup();
    path
}

/// La ligne droite, une maille à la fois.
fn split(a: Point, b: Point) -> Vec<Point> {
    let far = length(b.0 - a.0, b.1 - a.1);
    let steps = ((far + MESH / 2) / MESH).max(1);
    (0..=steps).map(|s| (a.0 + (b.0 - a.0) * s / steps, a.1 + (b.1 - a.1) * s / steps)).collect()
}

/// Passe-t-on de l'un à l'autre, à l'aller comme au retour ?
fn both(land: &Land, a: Point, b: Point) -> bool {
    land.clear(a, b) && land.clear(b, a)
}
