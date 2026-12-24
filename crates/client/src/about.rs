//! Comment chaque chose se présente : son image, son nom, à quoi elle sert et la lettre qui l'appelle.

use sim::{Beast, Biome, Good, Kind, Make, No, Species};

use crate::icons::Icon;
use crate::look::studio::Shot;
use crate::text::{Lang, T};

/// Ce qui la représente : sa photo si on la croise sur l'île, dans les couleurs d'un joueur s'il en a, un signe sinon.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Sign {
    Icon(Icon),
    Photo(Shot, usize),
    Good(Good),
    /// Un comptoir, selon sa forme.
    Stall(usize),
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

pub fn kind(kind: Kind) -> About {
    let (name, hint, letter) = match kind {
        Kind::Settler => (T::Settler, T::SettlerHint, 'V'),
        Kind::Hunter => (T::Hunter, T::HunterHint, 'H'),
        Kind::Warrior => (T::Warrior, T::WarriorHint, 'G'),
        Kind::Caravan => (T::Caravan, T::CaravanHint, 'C'),
    };
    About { name, hint, letter }
}

pub fn beast(species: Species) -> T {
    match species {
        Species::Hare => T::Hare,
        Species::Aurochs => T::Aurochs,
        Species::Deer => T::Deer,
        Species::Boar => T::Boar,
        Species::Moose => T::Moose,
        Species::Ibex => T::Ibex,
        Species::Lizard => T::Lizard,
        Species::Seal => T::Seal,
    }
}

/// Ce qu'il faut savoir d'elle avant de l'approcher.
pub fn manners(b: &Beast) -> T {
    match (b.dead(), b.species.fierce()) {
        (true, _) => T::BeastDown,
        (_, true) => T::BeastFierce,
        _ => T::BeastShy,
    }
}

/// La lettre d'un bâtiment est la même partout.
pub fn letter(make: Make) -> char {
    match make {
        Make::Hearth => ' ',
        Make::Hut => 'H',
        Make::Store => 'E',
        Make::Field => 'C',
        Make::Workshop => 'O',
        Make::Smelter => 'F',
        Make::Camp => 'K',
        Make::Barracks => 'B',
        Make::Tower => 'G',
        Make::Market => 'M',
    }
}

/// Le logement et de quoi manger changent de nom avec le terrain, tant ils changent d'allure. Les autres gardent le leur :
/// on doit reconnaître une tour partout.
pub fn make(make: Make, ground: Biome) -> About {
    let (name, hint) = match make {
        Make::Hearth => (T::Hearth, T::HearthHint),
        Make::Hut => {
            let names = [T::Hut, T::HutForest, T::HutMarsh, T::HutMountain, T::HutVolcano, T::HutCoast];
            (names[ground as usize], if ground.warm() { T::HutVolcanoHint } else { T::HutHint })
        }
        Make::Store => (T::Store, T::StoreHint),
        Make::Field => [
            (T::Field, T::FieldHint),
            (T::FieldForest, T::FieldForestHint),
            (T::FieldMarsh, T::FieldMarshHint),
            (T::FieldMountain, T::FieldMountainHint),
            (T::FieldVolcano, T::FieldVolcanoHint),
            (T::FieldCoast, T::FieldCoastHint),
        ][ground as usize],
        Make::Workshop if ground == Biome::Volcano => (T::Workshop, T::WorkshopVolcanoHint),
        Make::Workshop => (T::Workshop, T::WorkshopHint),
        Make::Smelter if ground == Biome::Volcano => (T::Smelter, T::SmelterVolcanoHint),
        Make::Smelter => (T::Smelter, T::SmelterHint),
        Make::Camp => (T::Camp, T::CampHint),
        Make::Barracks => (T::Barracks, T::BarracksHint),
        Make::Tower => (T::Tower, T::TowerHint),
        Make::Market => (T::Market, T::MarketHint),
    };
    About { name, hint, letter: letter(make) }
}

/// Un terrain, et ce qu'il change à la vie que l'on y mène.
pub fn ground(ground: Biome) -> (T, T) {
    match ground {
        Biome::Meadow => (T::LandMeadow, T::LandMeadowHint),
        Biome::Forest => (T::LandForest, T::LandForestHint),
        Biome::Marsh => (T::LandMarsh, T::LandMarshHint),
        Biome::Mountain => (T::LandMountain, T::LandMountainHint),
        Biome::Volcano => (T::LandVolcano, T::LandVolcanoHint),
        Biome::Coast => (T::LandCoast, T::LandCoastHint),
    }
}

pub fn good(good: Good) -> T {
    match good {
        Good::Food => T::Food,
        Good::Wood => T::Wood,
        Good::Stone => T::Rock,
        Good::Ore => T::Ore,
        Good::Tools => T::Tools,
        Good::Metal => T::Metal,
        Good::Coin => T::Coin,
    }
}

/// Pourquoi on ne peut pas bâtir là.
pub fn no(no: No, lang: Lang) -> String {
    let text = match no {
        No::Needs(need) => return lang.with(T::NeedsFirst, lang.get(make(need, Biome::Meadow).name).to_lowercase()),
        No::Poor => T::TooPoor,
        No::Water => T::OnWater,
        No::Rock => T::OnRock,
        No::Trees => T::OnTrees,
        No::Deposit => T::OnDeposit,
        No::Crowded => T::TooClose,
        No::Path => T::BlocksPath,
        No::Tide => T::OnStrand,
        No::Unknown => T::NotSeenYet,
    };
    lang.get(text).into()
}
