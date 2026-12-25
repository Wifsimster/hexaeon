//! Les camps : qui joue avec qui. Des alliés voient par les mêmes yeux, ne se battent pas entre eux, s'envoient des
//! matières, s'appellent, et gagnent ensemble.

use serde::{Deserialize, Serialize};

use crate::grid::HEX;
use crate::mapgen::Setup;
use crate::math::length;
use crate::works::Good;
use crate::world::{Event, World};

/// Combien de temps un appel tient : une minute.
pub const CALL: u32 = 1200;
/// Ce que l'on envoie d'un clic.
pub const PARCEL: i32 = 50;
/// Des soldats à cette distance d'un bâtiment menacent le village.
const ALARM: i32 = 9 * HEX;

/// Le camp d'une place. Il n'en faut que deux : à quatre, une troisième alliance n'aurait personne.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
pub enum Side {
    /// Contre tous les autres.
    #[default]
    Alone,
    /// Avec l'hôte.
    First,
    /// Avec ceux qui se liguent contre lui.
    Second,
}

impl Side {
    pub const ALL: [Self; 3] = [Self::Alone, Self::First, Self::Second];
}

/// Celui de chaque personne, puis de chaque ordinateur, dans l'ordre : un ami qui s'assoit ne décale personne.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Sides {
    pub people: [Side; 4],
    pub bots: [Side; 3],
}

impl Default for Sides {
    fn default() -> Self {
        Self { people: [Side::First, Side::Alone, Side::Alone, Side::Alone], bots: [Side::Alone; 3] }
    }
}

/// « Venez là » : d'un joueur à ses alliés, jusqu'à ce pas de simulation.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Call {
    pub player: u8,
    pub x: i32,
    pub z: i32,
    pub until: u32,
}

impl Setup {
    /// Le camp choisi pour cette place.
    pub fn side(&self, player: u8) -> Side {
        let (sides, first) = (&self.rules.sides, self.first_bot());
        let (all, k) = if player < first { (&sides.people[..], player) } else { (&sides.bots[..], player - first) };
        all.get(usize::from(k)).copied().unwrap_or_default()
    }

    /// Tous du même camp : il n'y aurait personne à battre.
    pub fn united(&self) -> bool {
        self.side(0) != Side::Alone && (1..self.players).all(|p| self.side(p) == self.side(0))
    }

    /// À chacun le premier joueur de son camp. Tous ensemble, chacun joue pour soi.
    pub fn camps(&self) -> Vec<u8> {
        let camp = |p: u8| match self.side(p) {
            side if side == Side::Alone || self.united() => p,
            side => (0..p).find(|q| self.side(*q) == side).unwrap_or(p),
        };
        (0..self.players).map(camp).collect()
    }
}

impl World {
    /// Le premier joueur de son camp ; soi-même, si l'on n'est à aucun.
    pub fn lead(&self, player: u8) -> u8 {
        self.camps.get(usize::from(player)).copied().unwrap_or(player)
    }

    /// Du même camp, ou le même joueur.
    pub fn allied(&self, a: u8, b: u8) -> bool {
        self.lead(a) == self.lead(b)
    }

    /// Les autres de son camp, encore en jeu ou non.
    pub fn allies(&self, player: u8) -> impl Iterator<Item = u8> {
        (0..self.camps.len() as u8).filter(move |p| *p != player && self.allied(*p, player))
    }

    /// Quelqu'un de son camp tient encore.
    pub fn survives(&self, player: u8) -> bool {
        (0..self.out.len() as u8).any(|p| !self.out[usize::from(p)] && self.allied(p, player))
    }

    /// A-t-il gagné, seul ou avec les siens ? `None` : rien n'est joué.
    pub fn won(&self, player: u8) -> Option<bool> {
        self.winner().map(|w| self.allied(w, player))
    }

    /// Envoie tant de cette matière à un allié, ou ce que l'on en a. Le savoir, lui, ne se donne pas.
    pub(crate) fn send_goods(&mut self, from: u8, to: u8, good: Good, n: i32) {
        let n = n.min(self.stock[usize::from(from)][good as usize]);
        let there = self.out.get(usize::from(to)) == Some(&false);
        if from == to || !there || !self.allied(from, to) || good == Good::Lore || n <= 0 {
            return;
        }
        self.stock[usize::from(from)][good as usize] -= n;
        self.stock[usize::from(to)][good as usize] += n;
        self.events.push(Event::Sent { from, to, good, n });
    }

    /// Un seul appel à la fois par joueur : le nouveau remplace l'ancien.
    pub(crate) fn call(&mut self, player: u8, x: i32, z: i32) {
        self.calls.retain(|c| c.player != player);
        self.calls.push(Call { player, x, z, until: self.tick + CALL });
        self.events.push(Event::Called { player, x, z });
    }

    /// Là où ses alliés ont besoin de ce joueur : où on l'a appelé en dernier, sinon où l'on attaque l'un d'eux.
    pub(crate) fn plea(&self, player: u8) -> Option<(i32, i32)> {
        let friend = |p: u8| p != player && self.allied(p, player);
        let called = self.calls.iter().filter(|c| friend(c.player) && c.until > self.tick);
        let called = called.max_by_key(|c| (c.until, c.player)).map(|c| (c.x, c.z));
        called.or_else(|| {
            let homes: Vec<(i32, i32)> = self.buildings.iter().filter(|b| friend(b.owner)).map(|b| (b.x, b.z)).collect();
            if homes.is_empty() {
                return None;
            }
            let foes = self.units.iter().filter(|u| !self.allied(player, u.owner) && u.armed() && self.sees(player, u.x, u.z));
            let near = foes.filter_map(|u| {
                let far = homes.iter().map(|(x, z)| length(x - u.x, z - u.z)).min()?;
                (far < ALARM).then_some((far, u.id, (u.x, u.z)))
            });
            near.min().map(|(.., at)| at)
        })
    }
}
