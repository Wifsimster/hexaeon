//! Comment chaque chose se présente : son image, son nom, à quoi elle sert et la lettre qui l'appelle.

use sim::{Good, Kind, Make, No};

use crate::hand::Face;
use crate::icons::Icon;
use crate::text::{Lang, T};

/// Ce qui la représente : sa photo dans les couleurs d'un joueur si on la croise sur l'île, un signe sinon.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Sign {
    Icon(Icon),
    Photo(Face, usize),
}

impl From<Icon> for Sign {
    fn from(icon: Icon) -> Self {
        Self::Icon(icon)
    }
}

pub struct About {
    pub name: T,
    pub hint: T,
    /// La lettre qui le forme ou le bâtit.
    pub letter: char,
}

pub fn face(face: Face) -> About {
    match face {
        Face::Folk(who) => kind(who),
        Face::House(what) => make(what),
    }
}

pub fn kind(kind: Kind) -> About {
    let (name, hint, letter) = match kind {
        Kind::Settler => (T::Settler, T::SettlerHint, 'V'),
        Kind::Hunter => (T::Hunter, T::HunterHint, 'H'),
        Kind::Warrior => (T::Warrior, T::WarriorHint, 'G'),
    };
    About { name, hint, letter }
}

pub fn make(make: Make) -> About {
    let (name, hint, letter) = match make {
        Make::Hearth => (T::Hearth, T::HearthHint, ' '),
        Make::Hut => (T::Hut, T::HutHint, 'H'),
        Make::Store => (T::Store, T::StoreHint, 'D'),
        Make::Field => (T::Field, T::FieldHint, 'C'),
        Make::Workshop => (T::Workshop, T::WorkshopHint, 'O'),
        Make::Smelter => (T::Smelter, T::SmelterHint, 'F'),
        Make::Camp => (T::Camp, T::CampHint, 'K'),
        Make::Barracks => (T::Barracks, T::BarracksHint, 'B'),
        Make::Tower => (T::Tower, T::TowerHint, 'G'),
    };
    About { name, hint, letter }
}

pub fn good(good: Good) -> (Icon, T, u32) {
    match good {
        Good::Food => (Icon::Food, T::Food, 0xff8a7a),
        Good::Wood => (Icon::Wood, T::Wood, 0xd9a066),
        Good::Stone => (Icon::Rock, T::Rock, 0xd8d3c6),
        Good::Ore => (Icon::Ore, T::Ore, 0xf0885a),
        Good::Tools => (Icon::Tools, T::Tools, 0x9fc6d8),
        Good::Metal => (Icon::Metal, T::Metal, 0xf2c14e),
    }
}

/// Pourquoi on ne peut pas bâtir là.
pub fn no(no: No, lang: Lang) -> String {
    let text = match no {
        No::Needs(need) => return lang.with(T::NeedsFirst, lang.get(make(need).name).to_lowercase()),
        No::Poor => T::TooPoor,
        No::Water => T::OnWater,
        No::Rock => T::OnRock,
        No::Trees => T::OnTrees,
        No::Deposit => T::OnDeposit,
        No::Crowded => T::TooClose,
        No::Path => T::BlocksPath,
        No::Unknown => T::NotSeenYet,
    };
    lang.get(text).into()
}
