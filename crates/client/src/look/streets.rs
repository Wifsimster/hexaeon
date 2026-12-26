//! Les routes à l'écran. La simulation dit par où elles passent ; ici, on note en chaque point du sol à quelle distance on est
//! de leur bord, leur époque, et le sens dans lequel ranger leurs pierres. Le shader du sol fait le reste.
//!
//! Elles s'ouvrent sous nos yeux, du milieu vers les bords, en partant du foyer. Ce qui change dans la brume se découvre en y
//! revenant.

use std::collections::HashMap;

use bevy::prelude::*;
use half::f16;
use sim::grid::HEX;
use sim::roads::{End, Way};
use sim::trails::{BEFORE, MESH};
use sim::{Building, Make};

use super::textures;
use crate::game::Play;
use crate::relief::place;
use crate::{town, trade};

/// Combien de points par maille de sol, et par rayon.
const FINE: usize = 2;
const UNIT: f32 = FINE as f32 * HEX as f32 / MESH as f32;
/// La moitié de sa largeur, par époque, quand elle ne sert qu'un bâtiment ; et de combien elle s'élargit chaque fois que le
/// passage double, jusqu'à trois fois.
const HALF: [f32; 6] = [0.0, 0.27, 0.32, 0.38, 0.45, 0.5];
const BUSIER: f32 = 0.13;
/// Autour d'un bâtiment, autour d'un champ, et sur la place du foyer, un peu plus vaste à chaque époque.
const APRON: f32 = 0.16;
const HEDGE: f32 = 0.09;
const SQUARE: (f32, f32) = (0.35, 0.13);
/// L'arrondi des carrefours.
const ROUND: f32 = 0.34;
/// On mesure jusque-là autour d'une route. Au-delà, rien.
const REACH: f32 = 0.75;
const NOWHERE: f32 = 4.0;
/// Une route neuve s'ouvre à cette allure, en rayons par seconde, et gagne de proche en proche ; en changer l'époque prend ces
/// secondes-là.
const OPENS: f32 = 0.45;
const AHEAD: f32 = 0.07;
const FARTHEST: f32 = 30.0;
const PAVES: f32 = 2.4;
/// On ne relit pas les routes plus souvent.
const EVERY: f32 = 0.2;

/// La moitié de la largeur d'une route de cette époque, là où tout le monde passe ou presque.
pub fn widest(age: usize) -> f32 {
    HALF[age] * (1.0 + BUSIER * 2.0)
}

/// Un point du sol : la distance au bord de la route, négative dedans ; son époque ; le chemin depuis son départ ; et de quoi
/// ranger les pierres : de combien on est à côté du milieu, le chemin, le sens, et si l'on est loin de tout carrefour.
#[derive(Clone, Copy, PartialEq, Debug)]
struct Spot {
    edge: f32,
    age: f32,
    along: f32,
    lay: [u16; 4],
}

const BARE: Spot = Spot { edge: NOWHERE, age: 0.0, along: 0.0, lay: [32768, 0, 0, 0] };

#[derive(Clone, Copy, PartialEq, Default)]
enum Work {
    #[default]
    Done,
    /// Vient de changer sous nos yeux.
    New,
    Going,
    /// A changé sans que l'on en voie rien.
    Missed,
}

#[derive(Default)]
pub struct Streets {
    version: Option<u32>,
    wait: f32,
    first: Vec2,
    w: usize,
    h: usize,
    goal: Vec<Spot>,
    now: Vec<Spot>,
    /// Ce qui manque encore à la route pour atteindre son bord.
    left: Vec<f32>,
    work: Vec<Work>,
    busy: Vec<usize>,
    kerbs: Vec<u8>,
    lays: Vec<u8>,
    /// Change chaque fois qu'une route a fini de s'ouvrir.
    pub turn: u32,
}

/// Le bout d'une route, d'un point au suivant.
struct Leg {
    ends: [Vec2; 2],
    /// Vers où l'on regarde à chaque bout : les tournants sont ronds.
    ahead: [Vec2; 2],
    half: [f32; 2],
    age: f32,
    /// Le chemin parcouru jusque-là, et sa longueur.
    from: f32,
    long: f32,
    /// Combien l'empruntent.
    busy: f32,
    /// Celles qui se prolongent ont le même numéro.
    line: usize,
    /// Il bute sur une route qui passe : rien ne dépasse de l'autre côté.
    blunt: [bool; 2],
}

impl Leg {
    fn way(&self) -> Vec2 {
        (self.ends[1] - self.ends[0]) / self.long
    }

    /// Vers où l'on part de ce bout.
    fn leaving(&self, end: usize) -> Vec2 {
        if end == 0 { self.way() } else { -self.way() }
    }
}

/// Toutes les routes, chaque bout une seule fois, et ceux qui se prolongent.
fn legs(ways: &[Way]) -> Vec<Leg> {
    let mut points: HashMap<(i32, i32), usize> = HashMap::new();
    let mut joins: Vec<Vec<(usize, usize)>> = vec![];
    let mut known: HashMap<(usize, usize), usize> = HashMap::new();
    let mut all: Vec<Leg> = vec![];
    for trade in [false, true] {
        for w in ways.iter().filter(|w| (w.end != End::Street) == trade) {
            let mut from = 0.0;
            for pair in w.path.windows(2) {
                let [a, b] = [pair[0], pair[1]].map(|p| {
                    let next = points.len();
                    *points.entry(p).or_insert(next)
                });
                joins.resize(points.len(), vec![]);
                let ends = [pair[0], pair[1]].map(|(x, z)| vec2((x + BEFORE) as f32, (z + BEFORE) as f32) / HEX as f32);
                let (long, busy, age) = (ends[0].distance(ends[1]), if trade { 2.0 } else { 1.0 }, f32::from(w.age));
                if a == b {
                    continue;
                }
                if let Some(k) = known.get(&(a.min(b), a.max(b))) {
                    all[*k].busy += busy;
                    all[*k].age = age.max(all[*k].age);
                } else {
                    known.insert((a.min(b), a.max(b)), all.len());
                    joins[a].push((all.len(), 0));
                    joins[b].push((all.len(), 1));
                    let ahead = [(ends[1] - ends[0]) / long; 2];
                    all.push(Leg { ends, ahead, half: [0.0; 2], age, from, long, busy, line: all.len(), blunt: [false; 2] });
                }
                from += long;
            }
        }
    }
    for leg in &mut all {
        leg.half = [HALF[leg.age as usize] * (1.0 + BUSIER * leg.busy.log2().min(3.0)); 2];
    }
    // À chaque carrefour, les deux bouts qui se font face ne font qu'une route.
    let mut links = vec![];
    for join in joins {
        let (many, mut free, mut through) = (join.len(), join, false);
        while free.len() > 1 {
            let pairs = (0..free.len()).flat_map(|i| (i + 1..free.len()).map(move |j| (i, j)));
            let facing = |(i, j): &(usize, usize)| {
                let [a, b] = [free[*i], free[*j]].map(|(leg, end)| all[leg].leaving(end));
                a.dot(b)
            };
            let Some(best) = pairs.min_by(|a, b| facing(a).total_cmp(&facing(b))) else { break };
            if many > 2 && facing(&best) > -0.6 {
                break;
            }
            let ((b, eb), (a, ea)) = (free.remove(best.1), free.remove(best.0));
            let ahead = (all[a].leaving(ea) - all[b].leaving(eb)).normalize_or(all[a].leaving(ea));
            all[a].ahead[ea] = if ea == 0 { ahead } else { -ahead };
            all[b].ahead[eb] = if eb == 0 { -ahead } else { ahead };
            links.push([(a, ea), (b, eb)]);
            through = true;
        }
        free.iter().for_each(|&(leg, end)| all[leg].blunt[end] = through);
    }
    for _ in 0..6 {
        for [(a, ea), (b, eb)] in &links {
            let mean = (all[*a].half[*ea] + all[*b].half[*eb]) / 2.0;
            (all[*a].half[*ea], all[*b].half[*eb]) = (mean, mean);
        }
        for leg in &mut all {
            let [a, b] = leg.half;
            leg.half = [a * 0.75 + b * 0.25, a * 0.25 + b * 0.75];
        }
    }
    // Un numéro par route, de proche en proche.
    let mut lines: Vec<usize> = (0..all.len()).collect();
    fn root(lines: &mut [usize], mut k: usize) -> usize {
        while lines[k] != k {
            lines[k] = lines[lines[k]];
            k = lines[k];
        }
        k
    }
    for [(a, _), (b, _)] in &links {
        let (a, b) = (root(&mut lines, *a), root(&mut lines, *b));
        lines[a.max(b)] = a.min(b);
    }
    for k in 0..all.len() {
        all[k].line = root(&mut lines, k);
    }
    all.sort_by_key(|leg| leg.line);
    all
}

/// Réunit deux formes en arrondissant leur angle.
fn round(a: f32, b: f32) -> f32 {
    let near = (ROUND - (a - b).abs()).max(0.0) / ROUND;
    a.min(b) - near * near * ROUND / 4.0
}

/// Ce que l'on retient pendant le tracé : la route la plus proche, et à quelle distance est la suivante.
struct Chart {
    w: usize,
    h: usize,
    all: Vec<Spot>,
    key: Vec<f32>,
    other: Vec<f32>,
    mine: Vec<f32>,
    drawn: Vec<(usize, Spot)>,
}

impl Chart {
    /// Les points d'un rectangle, et où ils sont.
    fn within(&self, low: Vec2, high: Vec2) -> impl Iterator<Item = (usize, Vec2)> + use<> {
        let span = |a: f32, b: f32, most: usize| {
            (a * UNIT - 0.5).ceil().max(0.0) as usize..((b * UNIT + 0.5).floor().max(0.0) as usize).min(most)
        };
        let (w, across) = (self.w, span(low.x, high.x, self.w));
        let down = span(low.y, high.y, self.h);
        down.flat_map(move |j| across.clone().map(move |i| (j * w + i, (vec2(i as f32, j as f32) + 0.5) / UNIT)))
    }

    fn note(&mut self, k: usize, spot: Spot) {
        if spot.edge < REACH && spot.edge < self.mine[k] {
            self.mine[k] = spot.edge;
            self.drawn.push((k, spot));
        }
    }

    /// Une route entière est tracée : on la réunit aux autres.
    fn merge(&mut self) {
        for (k, spot) in std::mem::take(&mut self.drawn) {
            // Un même point a pu être noté plusieurs fois : seul le plus proche compte.
            if self.mine[k] != spot.edge {
                continue;
            }
            self.mine[k] = f32::MAX;
            // Par-dessus une vieille route, la neuve.
            let key = if spot.edge < 0.0 { spot.edge - spot.age * 2.0 } else { spot.edge };
            let edge = round(self.all[k].edge, spot.edge);
            if key < self.key[k] {
                self.other[k] = self.other[k].min(self.all[k].edge);
                (self.key[k], self.all[k]) = (key, spot);
            } else {
                self.other[k] = self.other[k].min(spot.edge);
            }
            self.all[k].edge = edge;
        }
    }
}

/// Le sol, une fois toutes les routes en place. Les places : où, leur rayon, leur époque.
fn chart(ways: &[Way], squares: &[(Vec2, f32, f32)], (w, h): (usize, usize)) -> Vec<Spot> {
    let n = w * h;
    let mut chart = Chart {
        w,
        h,
        all: vec![BARE; n],
        key: vec![f32::MAX; n],
        other: vec![f32::MAX; n],
        mine: vec![f32::MAX; n],
        drawn: vec![],
    };
    let legs = legs(ways);
    for line in legs.chunk_by(|a, b| a.line == b.line) {
        for leg in line {
            let ([a, b], way) = (leg.ends, leg.way());
            let reach = leg.half[0].max(leg.half[1]) + REACH;
            for (k, p) in chart.within(a.min(b) - reach, a.max(b) + reach) {
                let raw = (p - a).dot(way) / leg.long;
                if raw < 0.0 && leg.blunt[0] || raw > 1.0 && leg.blunt[1] {
                    continue;
                }
                let t = raw.clamp(0.0, 1.0);
                let off = p - a.lerp(b, t);
                let far = off.length();
                let across = far.copysign(way.perp_dot(off));
                let ahead = leg.ahead[0].lerp(leg.ahead[1], t).to_angle() / std::f32::consts::TAU;
                let along = leg.from + leg.long * t;
                let lay = [
                    (across * 1024.0 + 32768.0) as u16,
                    ((along * 256.0) as u32 & 0xffff) as u16,
                    ((ahead.rem_euclid(1.0) * 65536.0) as u32 & 0xffff) as u16,
                    1,
                ];
                chart.note(k, Spot { edge: far - leg.half[0].lerp(leg.half[1], t), age: leg.age, along, lay });
            }
        }
        chart.merge();
    }
    for (at, r, age) in squares {
        for (k, p) in chart.within(at - (r + REACH), at + (r + REACH)) {
            chart.note(k, Spot { edge: p.distance(*at) - r, age: *age, ..BARE });
        }
        chart.merge();
    }
    for (spot, other) in chart.all.iter_mut().zip(&chart.other) {
        // Aux carrefours, plus rien ne s'aligne.
        let clear = (other / 0.25).clamp(0.0, 1.0);
        spot.lay[3] = if spot.lay[3] > 0 { (clear * 65535.0) as u16 } else { 0 };
        spot.edge = if spot.edge < REACH { spot.edge } else { NOWHERE };
    }
    chart.all
}

impl Streets {
    pub fn new(play: &Play) -> Self {
        let (w, h) = (play.world.trails.w * FINE, play.world.trails.h * FINE);
        let n = w * h;
        let mut all = Self {
            first: place(&play.world.map, -BEFORE, -BEFORE),
            w,
            h,
            goal: vec![BARE; n],
            now: vec![BARE; n],
            left: vec![0.0; n],
            work: vec![Work::Done; n],
            kerbs: vec![0; n * 4],
            lays: vec![0; n * 8],
            ..default()
        };
        (0..n).for_each(|k| all.write(k));
        all
    }

    fn at(&self, p: Vec2) -> Spot {
        let at = ((p - self.first) * UNIT).floor().as_ivec2();
        let inside = at.cmpge(IVec2::ZERO).all() && at.cmplt(ivec2(self.w as i32, self.h as i32)).all();
        if inside { self.now[at.y as usize * self.w + at.x as usize] } else { BARE }
    }

    /// À quelle distance du bord d'une route : négative, on est dessus.
    pub fn edge(&self, p: Vec2) -> f32 {
        self.at(p).edge
    }

    /// L'époque de la route qui passe là, si on l'a vue.
    pub fn road(&self, p: Vec2) -> Option<usize> {
        Some(self.at(p)).filter(|spot| spot.edge < 0.0).map(|spot| spot.age.round() as usize)
    }

    /// Ce qui est pavé autour d'un mur, à cette époque.
    pub fn apron(make: Make, age: u8) -> f32 {
        match make {
            Make::Hearth => SQUARE.0 + SQUARE.1 * f32::from(age),
            Make::Field => HEDGE,
            _ => APRON,
        }
    }

    /// Les bâtiments qu'une rue dessert ont du pavé tout autour ; le foyer, une place.
    fn squares(play: &Play) -> Vec<(Vec2, f32, f32)> {
        let (world, first) = (&play.world, place(&play.world.map, -BEFORE, -BEFORE));
        let streets = || world.roads.ways.iter().filter(|w| w.end == End::Street && !w.path.is_empty());
        let paved = |b: &Building| {
            let hearth = b.make == Make::Hearth;
            let age = streets().filter(|w| if hearth { w.owner == b.owner } else { w.from == b.id }).map(|w| w.age).max()?;
            Some((place(&world.map, b.x, b.z) - first, town::radius(b.make) + Self::apron(b.make, age), f32::from(age)))
        };
        // Les comptoirs aussi, pour les routes qui y mènent.
        let posts = (0..).zip(&world.posts).filter_map(|(k, post)| {
            let ways = world.roads.ways.iter().filter(|w| w.end == End::Post(k) && !w.path.is_empty());
            Some((place(&world.map, post.x, post.z) - first, trade::radius() + APRON, f32::from(ways.map(|w| w.age).max()?)))
        });
        let mine = world.buildings.iter().filter(|b| b.done()).filter_map(paved);
        mine.chain(posts).collect()
    }

    fn write(&mut self, k: usize) {
        let Spot { edge, age, lay, .. } = self.now[k];
        for (at, v) in [edge.min(REACH), age].into_iter().enumerate() {
            self.kerbs[k * 4 + at * 2..][..2].copy_from_slice(&f16::from_f32(v).to_le_bytes());
        }
        for (at, v) in lay.into_iter().enumerate() {
            self.lays[k * 8 + at * 2..][..2].copy_from_slice(&v.to_le_bytes());
        }
    }

    /// Fait avancer les travaux là où l'on regarde : `sight` dit, par maille, à quel point on la voit. `leapt` : la partie a
    /// sauté en avant, tout est déjà fait. Rend les deux cartes si elles ont changé.
    pub fn update(&mut self, play: &Play, sight: &[f32], leapt: bool, dt: f32) -> Option<[Image; 2]> {
        let (w, anew) = (self.w, self.version.is_none());
        let seen = |k: usize| sight[k / w / FINE * (w / FINE) + k % w / FINE] > 0.5;
        self.wait -= dt;
        if self.version != Some(play.world.roads.version) && (self.wait <= 0.0 || leapt) {
            (self.version, self.wait) = (Some(play.world.roads.version), EVERY);
            let goal = chart(&play.world.roads.ways, &Self::squares(play), (self.w, self.h));
            for k in (0..goal.len()).filter(|k| goal[*k] != self.goal[*k]) {
                if self.work[k] == Work::Done {
                    self.busy.push(k);
                }
                self.work[k] = if seen(k) && self.work[k] != Work::Missed { Work::New } else { Work::Missed };
            }
            self.goal = goal;
        }
        if self.busy.is_empty() {
            return anew.then(|| self.images());
        }
        let fresh = |k: usize| self.work[k] == Work::New && self.now[k].edge > 0.1 && self.goal[k].edge < 0.0;
        let start = self.busy.iter().filter(|k| fresh(**k)).map(|k| self.goal[*k].along).fold(f32::MAX, f32::min);
        let mut busy = std::mem::take(&mut self.busy);
        let mut changed = anew;
        busy.retain(|&k| {
            if !seen(k) {
                self.work[k] = Work::Missed;
                return true;
            }
            changed = true;
            let goal = self.goal[k];
            if leapt || self.work[k] == Work::Missed {
                (self.work[k], self.now[k]) = (Work::Done, goal);
                self.write(k);
                return false;
            }
            let now = &mut self.now[k];
            if self.work[k] == Work::New {
                self.work[k] = Work::Going;
                // Assez pour que rien ne se voie d'abord, puis d'autant plus que c'est loin.
                let delay = if goal.lay[3] > 0 { (goal.along - start).clamp(0.0, FARTHEST) * AHEAD } else { 0.0 };
                self.left[k] = (now.edge - goal.edge).min(0.66 + delay);
                if now.edge > 0.1 {
                    now.age = goal.age;
                }
                if goal.edge < 0.35 {
                    (now.lay, now.along) = (goal.lay, goal.along);
                }
            }
            let left = &mut self.left[k];
            *left -= left.clamp(-dt * OPENS, dt * OPENS);
            now.edge = goal.edge + *left;
            if goal.edge < REACH {
                now.age += (goal.age - now.age).clamp(-dt / PAVES, dt / PAVES);
            }
            let done = *left == 0.0 && (now.age == goal.age || goal.edge >= REACH);
            if done {
                (self.work[k], *now) = (Work::Done, goal);
            }
            self.write(k);
            !done
        });
        self.busy = busy;
        self.turn += u32::from(changed);
        changed.then(|| self.images())
    }

    fn images(&self) -> [Image; 2] {
        [textures::kerbs((self.w, self.h), self.kerbs.clone()), textures::lays((self.w, self.h), self.lays.clone())]
    }

    /// L'île du menu n'a pas de route.
    pub fn none() -> [Image; 2] {
        let edge = f16::from_f32(NOWHERE).to_le_bytes();
        [textures::kerbs((1, 1), vec![edge[0], edge[1], 0, 0]), textures::lays((1, 1), vec![0; 8])]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn way(from: u32, age: u8, path: &[(i32, i32)]) -> Way {
        Way { from, end: End::Street, owner: 0, age, path: path.iter().map(|(x, z)| (x * MESH, z * MESH)).collect() }
    }

    #[test]
    fn a_road_is_widest_where_all_pass_and_joins_round() {
        let main: Vec<(i32, i32)> = (4..24).map(|x| (x, 14)).collect();
        let mut side = main[..10].to_vec();
        side.extend((15..24).map(|z| (13, z)));
        let all = [way(1, 3, &main), way(2, 3, &side)];
        let (w, h) = (60, 60);
        let map = chart(&all, &[], (w, h));
        // Un point du sol, en rayons depuis la première case.
        let at = |x: f32, z: f32| map[((z + 1.0) * UNIT) as usize * w + ((x + 1.0) * UNIT) as usize];
        assert!(at(4.0, 7.0).edge < at(10.5, 7.0).edge, "deux y passent, puis un seul");
        assert!((at(10.5, 7.0).edge + HALF[3]).abs() < 0.13 && (at(10.5, 7.0).age, at(4.0, 11.0).age) == (3.0, 0.0));
        assert_eq!(at(4.0, 11.0).edge, NOWHERE);
        // Loin du carrefour, les pierres s'alignent sur la route ; dedans, non.
        assert!(at(10.5, 7.0).lay[3] == 65535 && at(6.6, 7.2).lay[3] == 0);
        let turn = |leg: &Leg| (leg.ahead[0].to_angle() * 100.0) as i32;
        assert_eq!(legs(&all).iter().filter(|l| l.line == 0).map(turn).max(), Some(0), "tout droit au carrefour");
        assert_eq!(legs(&all).len(), main.len() - 1 + 9);
    }
}
