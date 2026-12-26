//! Les mercenaires : à chaque comptoir campe une bande de son terrain, que l'on engage pour un temps avec des pièces.
//!
//! Ils ne mangent pas et ne prennent la place de personne. Le contrat fini, ils posent les armes et rentrent d'eux-mêmes :
//! on ne peut plus ni leur commander ni les frapper. Tous les chiffres sont ici.

use serde::{Deserialize, Serialize};

use crate::ages::arms;
use crate::fauna::NOBODY;
use crate::labor::{ARM, Step};
use crate::land::Spot;
use crate::math::{HASH, around, hash_int, length};
use crate::terrain::Biome;
use crate::trade::{POST_RADIUS, Post, ground_id, value};
use crate::twist::Twist;
use crate::works::{Good, Kind, stock};
use crate::world::{Event, Task, Unit, World};

/// Ce que dure un contrat, et ce qu'attend ensuite la bande, au complet, avant d'en prendre un autre.
pub const TERM: u32 = 6000;
const RESPITE: u32 = 1200;
/// Au bout de ce temps, qui n'a pas trouvé le chemin du retour se débrouille.
const HOMEWARD: u32 = 6000;
/// Ce que l'on paie pour chacun, en centièmes de ce que coûterait de le former pour de bon.
const SHARE: i32 = 25;
/// Du comptoir au feu de leur camp, et du feu à chacun d'eux : plus loin pour une monture ou un engin.
const YARD: i32 = 3100;
const CIRCLE: i32 = 500;
/// Les numéros de ceux qui attendent : aucune partie n'en donne autant.
const WAITING: u32 = 1 << 26;

/// Un contrat : le comptoir d'où l'on vient, et jusqu'à quel pas de simulation.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Hire {
    pub post: u32,
    pub until: u32,
}

/// Où en est la bande d'un comptoir, pour un joueur.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Band {
    /// Elle attend qu'on l'engage.
    Ready,
    /// Elle est à lui, pour tant de pas encore.
    Ours(u32),
    /// Elle sert un autre joueur, rentre, ou se reforme : de retour dans tant de pas.
    Away(Option<u8>, u32),
}

impl Post {
    /// Ceux qui campent ici. À l'âge de pierre, personne n'a encore d'engin.
    pub fn band(&self) -> &'static [Kind] {
        use Kind::{Engine, Hunter, Rider, Warrior};
        match self.ground {
            Biome::Meadow => &[Rider, Rider, Rider],
            Biome::Forest => &[Hunter, Hunter, Hunter, Hunter, Rider],
            Biome::Marsh => &[Rider, Rider, Hunter, Hunter],
            Biome::Mountain => &[Warrior, Warrior, Warrior, Rider],
            Biome::Volcano if self.age > 0 => &[Engine, Warrior, Warrior, Warrior],
            Biome::Volcano => &[Rider, Warrior, Warrior, Warrior],
            Biome::Coast => &[Rider, Rider, Warrior, Warrior],
        }
    }

    /// Ce qu'elle demande pour un contrat.
    pub fn fee(&self) -> i32 {
        round(self.band().iter().map(|kind| pay(*kind, self.age)).sum())
    }
}

/// La part de chacun : ce que vaut son équipement, à son époque.
fn pay(kind: Kind, age: u8) -> i32 {
    value(&kind.trade().cost) * SHARE / 100 * arms(age) / 1000
}

/// Un prix se retient mieux s'il finit par un zéro ou un cinq.
fn round(coins: i32) -> i32 {
    (coins + 2) / 5 * 5
}

impl Unit {
    /// Son contrat est fini : il rentre, et n'est plus à personne.
    pub fn leaving(&self) -> bool {
        matches!(self.task, Task::Leave(_))
    }

    /// Il se bat, et il est encore des nôtres.
    pub fn armed(&self) -> bool {
        self.kind.soldier() && !self.leaving()
    }
}

impl World {
    /// Ceux de ce comptoir qui servent encore quelqu'un.
    fn serving(&self, post: u32) -> impl Iterator<Item = &Unit> {
        self.units.iter().filter(move |u| u.hire.is_some_and(|h| h.post == post) && u.hp > 0 && !u.leaving())
    }

    pub fn band(&self, player: u8, post: u32) -> Band {
        // Dans cette partie, aucun comptoir n'en a.
        if !self.rules.plays(Twist::Bands) {
            return Band::Away(None, u32::MAX);
        }
        let left = |until: u32| until.saturating_sub(self.tick);
        if let Some(u) = self.serving(post).next() {
            let until = u.hire.map_or(0, |h| h.until);
            return if u.owner == player { Band::Ours(left(until)) } else { Band::Away(Some(u.owner), left(until + RESPITE)) };
        }
        let home = self.units.iter().all(|u| u.hire.is_none_or(|h| h.post != post));
        match self.posts.get(post as usize).map_or(u32::MAX, |p| p.rest) {
            rest if rest <= self.tick && home => Band::Ready,
            rest => Band::Away(None, left(rest)),
        }
    }

    /// Ce que coûterait à ce joueur d'engager cette bande, ou de garder plus longtemps ceux qu'il en a encore. `None` : elle
    /// n'est pas libre, ou il l'a déjà prolongée.
    pub fn fee(&self, player: u8, post: u32) -> Option<i32> {
        match self.band(player, post) {
            Band::Ready => self.posts.get(post as usize).map(Post::fee),
            Band::Ours(left) if left <= TERM => Some(round(self.serving(post).map(|u| pay(u.kind, u.age)).sum())),
            _ => None,
        }
    }

    /// Le feu de leur camp : devant l'étal, d'un côté ou de l'autre. On les voit, et les caravanes passent.
    pub fn yard(&self, post: &Post) -> (i32, i32) {
        let odd = hash_int(hash_int(HASH, post.x), post.z).is_multiple_of(2);
        let sides = if odd { [1, 11, 3, 9, 6] } else { [11, 1, 9, 3, 6] };
        let spots = sides.map(|a| around(post.x, post.z, a, YARD));
        let open = |&(x, z): &(i32, i32)| (0..8).filter(|k| self.pitch(post, around(x, z, k * 3, CIRCLE + 2 * ARM))).count();
        let most = spots.iter().filter(|(x, z)| self.pitch(post, (*x, *z))).map(open).max();
        let best = spots.iter().find(|p| self.pitch(post, **p) && Some(open(p)) == most);
        *best.unwrap_or(&spots[0])
    }

    /// Peut-on camper là, sans rien qui sépare de l'étal ?
    fn pitch(&self, post: &Post, (x, z): (i32, i32)) -> bool {
        self.land.free(x, z) && self.land.region(x, z) == self.land.region(post.x, post.z)
    }

    /// Où se tient chacun d'eux quand personne ne les emploie : en rond autour du feu, sauf derrière, où sont leurs armes.
    pub fn camp(&self, post: &Post) -> Vec<(Kind, i32, i32)> {
        let ((x, z), band) = (self.yard(post), post.band());
        let mut all: Vec<(Kind, i32, i32)> = Vec::new();
        for (k, &kind) in band.iter().enumerate() {
            let place = 16 * k as i32 / (band.len() as i32 - 1) - 2;
            let turns = (0..24).map(|t| place + if t % 2 == 0 { t / 2 } else { -t / 2 - 1 });
            let mut spots = turns.flat_map(|a| [0, 600].map(|more| around(x, z, a, CIRCLE + 2 * kind.girth() + more)));
            let apart = |x: i32, z: i32| all.iter().all(|(k, ox, oz)| length(x - ox, z - oz) >= k.girth() + kind.girth());
            let clear = |x: i32, z: i32| length(x - post.x, z - post.z) > POST_RADIUS + kind.girth();
            let spot = spots.find(|&(x, z)| self.pitch(post, (x, z)) && clear(x, z) && apart(x, z));
            let (x, z) = spot.unwrap_or(around(post.x, post.z, 6, POST_RADIUS + ARM));
            all.push((kind, x, z));
        }
        all
    }

    /// La bande qui attend là, telle qu'on la voit. Elle n'est à personne, et la partie ne la connaît pas.
    pub fn waiting(&self, post: u32) -> Vec<Unit> {
        let Some(at) = self.posts.get(post as usize).filter(|_| self.band(NOBODY, post) == Band::Ready) else { return vec![] };
        let folk = (0..).zip(self.camp(at)).map(|(k, (kind, x, z))| {
            let mut u = Unit::new((WAITING + 16 * post + k, NOBODY), kind, (x, z));
            (u.age, u.ground, u.hire) = (at.age, at.ground, Some(Hire { post, until: 0 }));
            u.hp = u.full();
            u
        });
        folk.collect()
    }

    /// Engage la bande de ce comptoir, ou garde un contrat de plus ceux que l'on en a.
    pub(crate) fn hire(&mut self, player: u8, post: u32) {
        let known = self.posts.get(post as usize).is_some_and(|p| self.explored(player, p.x, p.z));
        let Some(fee) = self.fee(player, post).filter(|_| known) else { return };
        let more = matches!(self.band(player, post), Band::Ours(_));
        if !self.pay(player, &stock([(Good::Coin, fee)])) {
            return;
        }
        if more {
            let mut rest = 0;
            for hire in self.units.iter_mut().filter(|u| !u.leaving()).filter_map(|u| u.hire.as_mut()).filter(|h| h.post == post)
            {
                hire.until += TERM;
                rest = hire.until + RESPITE;
            }
            self.posts[post as usize].rest = rest;
        } else {
            let at = &mut self.posts[post as usize];
            let (until, troop) = (self.tick + TERM, (at.ground, at.age));
            at.rest = until + RESPITE;
            for (kind, x, z) in self.camp(&self.posts[post as usize]) {
                self.enlist(player, (kind, troop.0, troop.1), (x, z));
                if let Some(u) = self.units.last_mut() {
                    u.hire = Some(Hire { post, until });
                }
            }
        }
        self.events.push(Event::Hired { player, post, more });
    }

    /// Les contrats finis : chacun laisse ce qu'il faisait et prend le chemin du retour.
    pub(crate) fn dismiss(&mut self) {
        let mut over: Vec<(u8, u32)> = Vec::new();
        for k in 0..self.units.len() {
            let u = &self.units[k];
            let Some(hire) = u.hire.filter(|h| h.until <= self.tick && u.hp > 0 && !u.leaving()) else { continue };
            over.push((u.owner, hire.post));
            self.units[k].next.clear();
            self.units[k].habit = None;
            self.begin(k, Task::Leave(hire.post));
        }
        over.dedup();
        self.events.extend(over.into_iter().map(|(player, post)| Event::Dismissed { player, post }));
    }

    /// Un pas de plus vers son comptoir. Arrivé, il disparaît parmi les siens.
    pub(crate) fn go_home(&mut self, k: usize, post: u32) {
        let late = self.units[k].hire.is_none_or(|h| self.tick > h.until + HOMEWARD);
        let Some(at) = self.posts.get(post as usize).map(|p| (p.x, p.z)).filter(|_| !late) else {
            self.units[k].hp = 0;
            return;
        };
        let reach = YARD - self.units[k].kind.girth();
        match self.approach(k, at.0, at.1, Spot::Building(ground_id(post)), reach) {
            Step::Walking => {}
            Step::There => self.units[k].hp = 0,
            // La marée ou un mur : on attend que cela passe.
            Step::Lost => self.units[k].lost = 0,
        }
    }
}
