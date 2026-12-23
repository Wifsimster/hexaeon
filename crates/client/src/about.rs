//! Comment chaque chose se présente : son icône, son nom, à quoi elle sert et la lettre qui l'appelle.

use sim::{Good, Kind, Make, No};

use crate::icons::Icon;
use crate::text::{Lang, T};

pub struct About {
    pub icon: Icon,
    pub name: T,
    pub hint: T,
    /// La lettre qui le forme ou le bâtit.
    pub letter: char,
}

pub fn kind(kind: Kind) -> About {
    let (icon, name, hint, letter) = match kind {
        Kind::Settler => (Icon::Basket, T::Settler, T::SettlerHint, 'V'),
        Kind::Hunter => (Icon::Spear, T::Hunter, T::HunterHint, 'H'),
        Kind::Warrior => (Icon::Sword, T::Warrior, T::WarriorHint, 'G'),
    };
    About { icon, name, hint, letter }
}

pub fn make(make: Make) -> About {
    let (icon, name, hint, letter) = match make {
        Make::Hearth => (Icon::Hearth, T::Hearth, T::HearthHint, ' '),
        Make::Hut => (Icon::Home, T::Hut, T::HutHint, 'H'),
        Make::Store => (Icon::Store, T::Store, T::StoreHint, 'D'),
        Make::Field => (Icon::Field, T::Field, T::FieldHint, 'C'),
        Make::Workshop => (Icon::Workshop, T::Workshop, T::WorkshopHint, 'O'),
        Make::Smelter => (Icon::Smelter, T::Smelter, T::SmelterHint, 'F'),
        Make::Camp => (Icon::Camp, T::Camp, T::CampHint, 'K'),
        Make::Barracks => (Icon::Barracks, T::Barracks, T::BarracksHint, 'B'),
        Make::Tower => (Icon::Tower, T::Tower, T::TowerHint, 'G'),
    };
    About { icon, name, hint, letter }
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
