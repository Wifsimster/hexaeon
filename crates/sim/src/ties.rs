//! Les bons voisinages : chaque bâtiment a un compagnon. Côte à côte, les deux travaillent mieux.
//!
//! Un seul compagnon suffit, et il peut servir à plusieurs. Tous les chiffres sont ici.

use crate::ages::{craft, sorted};
use crate::math::length;
use crate::works::Make;
use crate::world::{Building, World};

/// Ce qui sépare au plus les murs de deux voisins.
pub const NEAR: i32 = 1500;
/// On regarde qui est à côté de qui tous les combien de pas.
const GLANCE: u32 = 20;

/// Ce qu'un bâtiment gagne à côté de son compagnon.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Boon {
    /// On y travaille plus vite, de tant pour cent.
    Work(i32),
    /// On y forme plus vite.
    Drill(i32),
    /// Une récolte que l'on y pose compte davantage.
    Keep(i32),
    /// Ses caravanes emportent plus.
    Cargo(i32),
    /// Ses guetteurs tirent plus loin.
    Reach(i32),
    /// Il loge tant de personnes de plus.
    Room(usize),
}

impl Make {
    /// Le bâtiment qu'il aime avoir à côté de lui. C'est toujours réciproque.
    /// La Merveille se suffit, et un barrage n'a que sa rivière.
    pub fn mate(self) -> Option<Self> {
        Some(match self {
            Self::Hut => Self::Field,
            Self::Field => Self::Hut,
            Self::Store => Self::Workshop,
            Self::Workshop => Self::Store,
            Self::Smelter => Self::Factory,
            Self::Factory => Self::Smelter,
            Self::Camp => Self::Barracks,
            Self::Barracks => Self::Camp,
            Self::Lore => Self::Tower,
            Self::Tower => Self::Lore,
            Self::Market => Self::Hearth,
            Self::Hearth => Self::Market,
            Self::Den => Self::Arsenal,
            Self::Arsenal => Self::Den,
            Self::Wonder | Self::Dam => return None,
        })
    }

    /// Ce que son compagnon lui apporte, à cette époque.
    pub fn boon(self, when: u8) -> Option<Boon> {
        Some(match self {
            Self::Hut => Boon::Room(self.room(when) / 6),
            Self::Field | Self::Workshop | Self::Smelter | Self::Factory | Self::Lore => Boon::Work(10),
            Self::Store => Boon::Keep(10),
            Self::Hearth | Self::Camp | Self::Barracks | Self::Den | Self::Arsenal => Boon::Drill(15),
            Self::Market => Boon::Cargo(15),
            Self::Tower => Boon::Reach(15),
            Self::Wonder | Self::Dam => return None,
        })
    }
}

/// Deux bâtiments, l'un ici et l'autre là, sont-ils voisins ?
pub fn beside((make, x, z): (Make, i32, i32), b: &Building) -> bool {
    length(b.x - x, b.z - z) <= make.plan().radius + b.make.plan().radius + NEAR
}

impl Building {
    /// Ce qu'il gagne en ce moment.
    pub fn boon(&self) -> Option<Boon> {
        self.make.boon(self.age).filter(|_| self.paired)
    }

    /// À quelle vitesse on y travaille, ou l'on y forme quelqu'un, en centièmes de l'âge de pierre.
    pub(crate) fn brisk(&self, training: bool) -> i32 {
        let more = match self.boon() {
            Some(Boon::Work(n)) if !training => n,
            Some(Boon::Drill(n)) if training => n,
            _ => 0,
        };
        craft(self.age) * (100 + more) / 100
    }

    /// Ce que vaut une récolte que l'on y pose, en centièmes.
    pub fn keeps(&self) -> i32 {
        sorted(self.age) + if let Some(Boon::Keep(n)) = self.boon() { n } else { 0 }
    }
}

impl World {
    /// Le compagnon à côté de cet endroit, pour un bâtiment de ce joueur : le plus proche.
    pub fn mate(&self, player: u8, at: (Make, i32, i32)) -> Option<&Building> {
        self.mates(player, at.0).filter(|b| beside(at, b)).min_by_key(|b| (length(b.x - at.1, b.z - at.2), b.id))
    }

    /// Tous les compagnons possibles de ce bâtiment, où qu'ils soient.
    pub fn mates(&self, player: u8, make: Make) -> impl Iterator<Item = &Building> {
        self.buildings.iter().filter(move |b| b.owner == player && Some(b.make) == make.mate() && b.done() && b.hp > 0)
    }

    /// Qui est à côté de qui.
    pub(crate) fn pair(&mut self) {
        if !self.tick.is_multiple_of(GLANCE) {
            return;
        }
        for i in 0..self.buildings.len() {
            let b = &self.buildings[i];
            let paired = b.done() && self.mate(b.owner, (b.make, b.x, b.z)).is_some();
            self.buildings[i].paired = paired;
        }
    }
}
