//! La mer. Un marché bâti près de l'eau est un port : son navire part au large avec ce que l'on a de trop, et en revient avec
//! ce qui manque. On y vend et l'on y trouve de tout, sans rien connaître de l'île, et personne ne l'attaque en route ; mais des
//! soldats adverses près du ponton l'empêchent d'accoster, et il coule avec son port.

use std::cmp::Reverse;
use std::collections::BinaryHeap;

use serde::{Deserialize, Serialize};

use crate::ages::padded;
use crate::grid::HEX;
use crate::lore::Creed;
use crate::math::length;
use crate::terrain::{Terrain, Water};
use crate::trade::Deal;
use crate::wind::{Breath, haste, sails};
use crate::works::{GOODS, Good, Make, Stock};
use crate::world::{Building, Event, Target, World};

/// Du milieu d'un marché au milieu de la première case d'eau, au plus.
const SHORE: i32 = 5800;
/// Entre deux pontons.
const BERTH: i32 = 4400;
/// Son allure, par pas de simulation, et le temps qu'il passe au large.
pub const KNOT: i32 = 66;
pub const AWAY: u16 = 700;
/// Le temps de vider sa cale, ou de la remplir, comme on compte le travail : deux par pas.
pub const LADING: u16 = 200;
/// Tous les combien il regarde s'il a de quoi partir.
const GLANCE: u32 = 10;
/// Ce qu'il porte, en caravanes.
pub(crate) const HULL: i32 = 2;
/// On le paie comme s'il venait d'aussi loin : tous les ports sont aussi près du large.
pub(crate) const FAR: i32 = 24_000;
/// Des soldats adverses à cette distance du ponton : il attend au large, à celle-ci.
const SIEGE: i32 = 6 * HEX;
const WAITS: i32 = 6 * HEX;
/// Jusqu'où l'on voit de son pont, et du quai.
const LOOKOUT: i32 = 5 * HEX;

/// Où en est un navire.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
pub enum Leg {
    /// À quai, il décharge, puis il charge dès que l'on a de quoi.
    #[default]
    Landing,
    Lading,
    Out,
    /// Au large, hors de vue.
    Away,
    Back,
}

/// Un ponton et son navire : c'est ce qui fait d'un marché un port.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Harbor {
    /// Du pied du ponton jusqu'au bord de la carte : la rive, puis le milieu de chaque case de mer.
    pub lane: Vec<(i32, i32)>,
    /// Ce qu'il rapporte. Rien de précisé : ce qui manque.
    pub buy: Option<Good>,
    pub leg: Leg,
    /// Le chemin fait depuis le ponton.
    pub gone: i32,
    pub wait: u16,
    #[serde(with = "padded")]
    pub load: Stock,
    /// Celui de quelle époque : un port que l'on transforme en change au départ suivant.
    pub age: u8,
}

impl Harbor {
    pub(crate) fn new(lane: Vec<(i32, i32)>) -> Self {
        Self { lane, buy: None, leg: Leg::Landing, gone: 0, wait: 0, load: [0; GOODS], age: 0 }
    }

    /// Ce que l'on en sait de loin : qu'il y a un ponton.
    pub(crate) fn glimpsed(&self) -> Self {
        Self::new(self.lane.clone())
    }

    /// La longueur du trajet.
    pub fn reach(&self) -> i32 {
        self.lane.windows(2).map(|w| length(w[1].0 - w[0].0, w[1].1 - w[0].1)).sum()
    }

    /// Où il est, tant qu'il est en mer et en vue.
    pub fn at(&self) -> Option<(i32, i32)> {
        if !matches!(self.leg, Leg::Out | Leg::Back) {
            return None;
        }
        let mut left = self.gone;
        for w in self.lane.windows(2) {
            let (dx, dz) = (w[1].0 - w[0].0, w[1].1 - w[0].1);
            let far = length(dx, dz).max(1);
            if left <= far {
                return Some((w[0].0 + dx * left / far, w[0].1 + dz * left / far));
            }
            left -= far;
        }
        self.lane.last().copied()
    }

    /// Ce qu'il fait en un pas à cette distance du ponton, à l'aller ou au retour : une voile va avec le vent.
    fn knots(&self, gone: i32, back: bool, wind: Option<Breath>) -> i32 {
        let Some(wind) = wind.filter(|_| sails(self.age)) else { return KNOT };
        let mut left = gone;
        let legs = self.lane.windows(2).map(|w| (w[1].0 - w[0].0, w[1].1 - w[0].1));
        let mut way = (0, 0);
        for leg in legs {
            way = leg;
            left -= length(leg.0, leg.1);
            if left < 0 {
                break;
            }
        }
        KNOT * haste(if back { (-way.0, -way.1) } else { way }, wind) / 100
    }

    /// Combien de pas il lui faut entre ces deux distances du ponton.
    fn lasts(&self, (near, far): (i32, i32), back: bool, wind: Option<Breath>) -> i32 {
        let stretch = 512;
        let parts = (near..far).step_by(stretch).map(|d| ((far - d).min(stretch as i32) * 64, self.knots(d, back, wind)));
        parts.map(|(long, pace)| long / pace).sum::<i32>() / 64
    }

    /// Dans combien de pas il sera de retour, si rien ne le retient et que le vent ne tourne pas. `None` : il est à quai.
    pub fn due(&self, wind: Option<Breath>) -> Option<u32> {
        let (home, whole) = (|from: i32| self.lasts((0, from), true, wind), self.reach());
        let left = match self.leg {
            Leg::Landing | Leg::Lading => return None,
            Leg::Out => self.lasts((self.gone, whole), false, wind) + i32::from(AWAY) + home(whole),
            Leg::Away => i32::from(AWAY - self.wait.min(AWAY)) + home(whole),
            Leg::Back => home(self.gone),
        };
        Some(left.max(0) as u32)
    }

    pub(crate) fn digits(&self) -> impl Iterator<Item = i32> {
        let buy = self.buy.map_or(-1, |g| g as i32);
        [self.leg as i32, self.gone, i32::from(self.wait), i32::from(self.age), buy].into_iter().chain(self.load)
    }

    /// D'où l'on voit, et jusqu'où : du quai, et du pont tant qu'il est en vue.
    pub fn lookouts(&self) -> impl Iterator<Item = ((i32, i32), i32)> {
        [Some(self.lane[1]), self.at()].into_iter().flatten().map(|at| (at, LOOKOUT))
    }

    fn docked(&self) -> bool {
        matches!(self.leg, Leg::Landing | Leg::Lading)
    }
}

/// De chaque case de mer d'où l'on gagne le bord de la carte, la suivante. On passe au large des côtes plutôt que contre elles.
pub(crate) fn courses(t: &Terrain) -> Vec<Option<u32>> {
    let sea = |i: usize| t.water[i] == Water::Ocean;
    let mut near = vec![2u8; t.grid.len()];
    for i in (0..t.grid.len()).filter(|&i| !sea(i)) {
        for j in t.grid.within(i, 2) {
            near[j] = near[j].min(if t.grid.distance(i, j) <= 1 { 0 } else { 1 });
        }
    }
    let cost = |i: usize| [40, 16, 10][usize::from(near[i])];
    let (mut best, mut next) = (vec![i32::MAX; t.grid.len()], vec![None; t.grid.len()]);
    let mut open = BinaryHeap::new();
    for i in (0..t.grid.len()).filter(|&i| sea(i) && t.grid.near(i).count() < 6) {
        (best[i], next[i]) = (cost(i), Some(i as u32));
        open.push(Reverse((cost(i), i)));
    }
    while let Some(Reverse((far, i))) = open.pop() {
        if far > best[i] {
            continue;
        }
        for j in t.grid.near(i).filter(|&j| sea(j)) {
            let there = far + cost(j);
            if there < best[j] {
                (best[j], next[j]) = (there, Some(i as u32));
                open.push(Reverse((there, j)));
            }
        }
    }
    next
}

impl World {
    /// La route qu'aurait le navire d'un marché bâti ici : du pied de son ponton au bord de la carte. `None` : la mer est trop
    /// loin, ou un autre port a pris la place.
    pub fn lane(&self, x: i32, z: i32) -> Option<Vec<(i32, i32)>> {
        let grid = self.land.grid();
        let here = grid.cell_at(x, z)?;
        let taken = |x: i32, z: i32| {
            let mut ports = self.buildings.iter().filter_map(|b| b.harbor.as_ref());
            ports.any(|h| length(h.lane[1].0 - x, h.lane[1].1 - z) < BERTH)
        };
        let next = |i: usize| self.land.course(i).filter(|&j| j != i);
        let mut best: Option<((i32, usize), (i32, i32), usize)> = None;
        for sea in grid.within(here, 4).into_iter().filter(|&i| self.land.course(i).is_some()) {
            let (sx, sz) = grid.center(sea);
            let far = length(sx - x, sz - z);
            if far > SHORE || best.is_some_and(|(least, ..)| least <= (far, sea)) || taken(sx, sz) {
                continue;
            }
            let sides = grid.sides(sea);
            // Le ponton va droit vers le large : de l'eau devant, sur la longueur d'un cargo, et à droite, là où il s'amarre.
            let piers = (0..6).filter_map(|k| {
                let shore = sides[k].filter(|&j| self.land.terrain.water[j] == Water::Land)?;
                let deep = |turn: usize| sides[(k + turn) % 6].filter(|&j| self.land.course(j).is_some());
                let ahead = deep(3).filter(|&j| next(j).is_none_or(|n| n != sea))?;
                let beyond = grid.sides(ahead);
                let clear = |turn: usize| beyond[(k + turn) % 6].is_none_or(|j| self.land.course(j).is_some());
                (deep(2).is_some() && clear(3) && clear(2)).then_some(())?;
                let (lx, lz) = grid.center(shore);
                Some((length(lx - x, lz - z), ((lx + sx) / 2, (lz + sz) / 2), ahead))
            });
            if let Some((_, root, ahead)) = piers.min() {
                best = Some(((far, sea), root, ahead));
            }
        }
        let ((_, sea), root, ahead) = best?;
        let rest = std::iter::successors(Some(ahead), |&i| next(i));
        Some([root, grid.center(sea)].into_iter().chain(rest.map(|i| grid.center(i))).collect())
    }

    /// L'affaire que ferait le navire de ce port. Rien : il attend d'avoir de quoi.
    pub fn voyage(&self, port: &Building) -> Option<Deal> {
        self.bargain(port, (None, port.harbor.as_ref()?.buy), (Some(&self.offing), FAR, HULL))
    }

    /// Des soldats adverses tiennent le rivage : aucun navire n'accoste, ni ne s'en va.
    pub fn besieged(&self, port: &Building) -> bool {
        let Some((x, z)) = port.harbor.as_ref().map(|h| h.lane[0]) else { return false };
        let near = |x: i32, z: i32, ux: i32, uz: i32| length(ux - x, uz - z) < SIEGE;
        self.units
            .iter()
            .any(|u| u.armed() && u.hp > 0 && !u.leaving() && near(x, z, u.x, u.z) && !self.allied(u.owner, port.owner))
    }

    /// Ce que ce port doit rapporter du large.
    pub(crate) fn embark(&mut self, player: u8, port: u32, buy: Option<Good>) {
        let buy = buy.filter(|g| *g == Good::Coin || self.offing.sells(*g));
        let port = self.building_mut(port).filter(|b| b.owner == player && b.done());
        if let Some(h) = port.and_then(|b| b.harbor.as_mut()) {
            h.buy = buy;
        }
    }

    /// Les navires vont et viennent.
    pub(crate) fn sail(&mut self) {
        for i in 0..self.buildings.len() {
            let b = &self.buildings[i];
            if b.harbor.is_some() && b.done() && b.hp > 0 {
                let kept = self.besieged(b);
                self.cast(i, kept);
            }
        }
    }

    fn cast(&mut self, i: usize, kept: bool) {
        let (pace, wind) = (self.pace, self.wind());
        let idle = |h: &Harbor| h.leg == Leg::Lading && h.load == [0; GOODS] && !kept && self.tick.is_multiple_of(GLANCE);
        let deal = self.buildings[i].harbor.as_ref().filter(|h| idle(h)).and_then(|_| self.voyage(&self.buildings[i]));
        let b = &mut self.buildings[i];
        let (id, owner, age) = (b.id, b.owner, b.age);
        let Some(h) = &mut b.harbor else { return };
        match h.leg {
            // Rien à bord : c'est fait.
            Leg::Landing if h.load == [0; GOODS] => (h.leg, h.wait) = (Leg::Lading, 0),
            Leg::Landing if h.wait < LADING => h.wait += pace,
            Leg::Landing => {
                let load = std::mem::replace(&mut h.load, [0; GOODS]);
                (h.leg, h.wait) = (Leg::Lading, 0);
                self.earn(owner, &load);
                self.bring(owner, &load);
                self.events.push(Event::Landed { port: id, load });
            }
            Leg::Lading if kept => {}
            Leg::Lading if h.load == [0; GOODS] => {
                let Some(deal) = deal else { return };
                h.age = age;
                let mut load = [0; GOODS];
                if let Some((good, n)) = deal.sell {
                    load[good as usize] = n;
                }
                // De quoi payer ce que la vente ne paierait pas.
                load[Good::Coin as usize] = (deal.cost - deal.gain).max(0);
                if self.pay(owner, &load)
                    && let Some(h) = &mut self.buildings[i].harbor
                {
                    h.load = load;
                }
            }
            Leg::Lading if h.wait < LADING => h.wait += pace,
            Leg::Lading => (h.leg, h.gone) = (Leg::Out, 0),
            Leg::Out => {
                h.gone += h.knots(h.gone, false, wind);
                if h.gone >= h.reach() {
                    (h.leg, h.gone, h.wait) = (Leg::Away, h.reach(), 0);
                }
            }
            Leg::Away if h.wait < AWAY => h.wait += 1,
            Leg::Away => {
                h.leg = Leg::Back;
                self.fetch(i);
            }
            Leg::Back if kept && h.gone < WAITS => {}
            Leg::Back => {
                h.gone -= h.knots(h.gone, true, wind);
                if h.gone <= 0 {
                    (h.leg, h.gone, h.wait) = (Leg::Landing, 0, 0);
                }
            }
        }
    }

    /// Au large, il vend tout, puis achète.
    fn fetch(&mut self, i: usize) {
        let mut offing = self.offing.clone();
        let b = &self.buildings[i];
        let Some(h) = &b.harbor else { return };
        let (owner, mut load) = (b.owner, h.load);
        let won = self.swap(b, h.buy, (&mut offing, FAR, HULL), &mut load);
        self.offing = offing;
        if let Some(h) = &mut self.buildings[i].harbor {
            h.load = load;
        }
        self.note(owner, |tale| tale.traded += won);
        self.credit(owner, Creed::Trade, won);
    }

    /// Un port tombe, et son navire avec lui. À quai, la moitié de ce qu'il portait est à qui l'a pris.
    pub(crate) fn founder(&mut self, port: u32, by: Option<Target>) {
        let Some(b) = self.building(port) else { return };
        let Some(h) = b.harbor.as_ref().filter(|h| h.docked() && h.load != [0; GOODS]) else { return };
        let (from, (x, z), load) = (b.owner, h.lane[0], h.load.map(|n| n / 2));
        let to = match by {
            Some(Target::Unit(id)) => self.unit(id).map(|u| u.owner),
            Some(Target::Building(id)) => self.building(id).map(|b| b.owner),
            _ => None,
        };
        if let Some(to) = to.filter(|to| *to != from) {
            self.earn(to, &load);
            self.events.push(Event::Looted { from, to: Some(to), x, z, load });
        }
    }

    /// Un marché que l'on pose ici est-il un port ?
    pub(crate) fn moor(&self, make: Make, x: i32, z: i32) -> Option<Harbor> {
        (make == Make::Market).then(|| self.lane(x, z)).flatten().map(Harbor::new)
    }
}
