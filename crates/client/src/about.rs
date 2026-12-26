//! Comment chaque chose se présente : son image, son nom, à quoi elle sert et la lettre qui l'appelle.

use sim::{Beast, Biome, Boon, Building, Good, Kind, Make, No, Species, Wait};

use crate::look::studio::{Shot, Token};
use crate::text::{Lang, T};

/// Ce qui la représente : sa photo si on la croise sur l'île, dans les couleurs d'un joueur s'il en a, un signe sinon.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Sign {
    Photo(Shot, usize),
    Good(Good),
    /// Un comptoir, selon sa forme.
    Stall(usize),
}

impl From<Token> for Sign {
    fn from(token: Token) -> Self {
        Self::Photo(Shot::Token(token), 0)
    }
}

pub struct About {
    pub name: T,
    pub hint: T,
    /// La lettre qui le forme ou le bâtit.
    pub letter: char,
}

/// Ceux qui se battent changent de nom avec leur tenue, comme le bâtiment qui les forme ; un cavalier, avec sa monture, qui
/// est celle du sol de son enclos.
pub fn kind(kind: Kind, age: u8, ground: Biome) -> About {
    let now = usize::from(age).min(5);
    let (name, hint, letter) = match kind {
        Kind::Settler => (T::Settler, T::SettlerHint, 'V'),
        Kind::Hunter => ([T::Hunter, T::Hunter2, T::Hunter3, T::Hunter4, T::Hunter5, T::Hunter6][now], T::HunterHint, 'H'),
        Kind::Warrior => {
            ([T::Warrior, T::Warrior2, T::Warrior3, T::Warrior4, T::Warrior5, T::Warrior6][now], T::WarriorHint, 'G')
        }
        Kind::Caravan => (T::Caravan, T::CaravanHint, 'C'),
        Kind::Rider => {
            let names = [T::RiderMeadow, T::RiderForest, T::RiderMarsh, T::RiderMountain, T::RiderVolcano, T::RiderCoast];
            (names[ground as usize], steed(ground), 'M')
        }
        Kind::Engine => {
            let names = [T::Engine2, T::Engine3, T::Engine4, T::Engine5, T::Engine6];
            let hints = [T::EngineHint2, T::EngineHint3, T::EngineHint4, T::EngineHint5, T::EngineHint6];
            (names[now.max(1) - 1], hints[now.max(1) - 1], 'E')
        }
    };
    About { name, hint, letter }
}

/// La monture de ce sol, et ce qu'elle a de plus que les autres.
pub fn steed(ground: Biome) -> T {
    [T::SteedMeadow, T::SteedForest, T::SteedMarsh, T::SteedMountain, T::SteedVolcano, T::SteedCoast][ground as usize]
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
        Make::Lore => 'L',
        Make::Factory => 'I',
        Make::Wonder => 'V',
        Make::Den => 'P',
        Make::Arsenal => 'R',
        Make::Dam => 'U',
    }
}

/// Ce que devient un bâtiment du bronze au stellaire. Il sert toujours à la même chose.
fn later(make: Make) -> [T; 5] {
    match make {
        Make::Hearth => [T::Hearth2, T::Hearth3, T::Hearth4, T::Hearth5, T::Hearth6],
        Make::Hut => [T::Hut2, T::Hut3, T::Hut4, T::Hut5, T::Hut6],
        Make::Store => [T::Store2, T::Store3, T::Store4, T::Store5, T::Store6],
        Make::Field => [T::Field2, T::Field3, T::Field4, T::Field5, T::Field6],
        Make::Workshop => [T::Workshop2, T::Workshop3, T::Workshop4, T::Workshop5, T::Workshop6],
        Make::Smelter => [T::Smelter2, T::Smelter3, T::Smelter4, T::Smelter5, T::Smelter6],
        Make::Camp => [T::Camp2, T::Camp3, T::Camp4, T::Camp5, T::Camp6],
        Make::Barracks => [T::Barracks2, T::Barracks3, T::Barracks4, T::Barracks5, T::Barracks6],
        Make::Tower => [T::Tower2, T::Tower3, T::Tower4, T::Tower5, T::Tower6],
        Make::Market => [T::Market2, T::Market3, T::Market4, T::Market5, T::Market6],
        Make::Lore => [T::Lore2, T::Lore3, T::Lore4, T::Lore5, T::Lore6],
        Make::Factory => [T::Factory2, T::Factory3, T::Factory4, T::Factory5, T::Factory6],
        Make::Wonder => [T::Wonder; 5],
        Make::Den => [T::Den2, T::Den3, T::Den4, T::Den5, T::Den6],
        Make::Arsenal => [T::Arsenal2, T::Arsenal3, T::Arsenal4, T::Arsenal5, T::Arsenal6],
        Make::Dam => [T::Dam2, T::Dam3, T::Dam4, T::Dam5, T::Dam6],
    }
}

/// Le nom de ce bâtiment : un marché du bord de mer est un port.
pub fn name(b: &Building) -> T {
    if b.harbor.is_some() { T::Port } else { make(b.make, b.ground, b.age).name }
}

/// À l'âge de pierre, le logement et de quoi manger changent de nom avec le terrain, tant ils changent d'allure. Les autres
/// gardent le leur : on doit reconnaître une tour partout. Ensuite, c'est l'époque qui les nomme.
pub fn make(make: Make, ground: Biome, age: u8) -> About {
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
        Make::Lore => (T::Lore, T::LoreHint),
        // Elle change de métier, et pas seulement de nom.
        Make::Factory => {
            let hints = [T::FactoryHint2, T::FactoryHint3, T::FactoryHint4, T::FactoryHint5, T::FactoryHint6];
            (T::Factory2, hints[usize::from(age).clamp(1, 5) - 1])
        }
        // Une par terrain : c'est son nom que l'on retient.
        Make::Wonder => {
            let names = [T::WonderMeadow, T::WonderForest, T::WonderMarsh, T::WonderMountain, T::WonderVolcano, T::WonderCoast];
            (names[ground as usize], T::WonderHint)
        }
        Make::Den => (T::Den, steed(ground)),
        Make::Arsenal => (T::Arsenal2, kind(Kind::Engine, age, ground).hint),
        Make::Dam => (T::Dam2, T::DamHint),
    };
    let name = if age == 0 || make == Make::Wonder { name } else { later(make)[usize::from(age).min(5) - 1] };
    About { name, hint, letter: letter(make) }
}

/// Le compagnon d'un bâtiment, en photo, et ce qu'il lui apporte. `None` tant qu'il n'existe pas à cette époque.
pub fn tie(make: Make, ground: Biome, age: u8, lang: Lang) -> Option<(Shot, String)> {
    let mate = make.mate().filter(|mate| mate.since() <= age)?;
    let (text, n) = match make.boon(age)? {
        Boon::Work(n) => (T::BoonWork, n),
        Boon::Drill(n) => (T::BoonDrill, n),
        Boon::Keep(n) => (T::BoonKeep, n),
        Boon::Cargo(n) => (T::BoonCargo, n),
        Boon::Reach(n) => (T::BoonReach, n),
        Boon::Room(n) => (T::BoonRoom, n as i32),
    };
    let name = lang.get(self::make(mate, ground, age).name);
    Some((Shot::House(mate, ground, age), lang.with(T::NextTo, name) + &lang.with(text, n)))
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
        Good::Lore => T::Knowledge,
        Good::Brick => T::Bricks,
        Good::Cloth => T::Cloth,
        Good::Coal => T::Coal,
        Good::Steel => T::Steel,
        Good::Oil => T::Oil,
        Good::Plastic => T::Plastic,
        Good::Crystal => T::Crystal,
        Good::Prism => T::Prisms,
        Good::Uranium => T::Uranium,
    }
}

/// Pourquoi on ne peut pas encore changer d'époque.
pub fn wait(wait: Wait, lang: Lang) -> String {
    match wait {
        Wait::Latest => String::new(),
        Wait::Peers(have, need) => lang.with(T::PeersFirst, format!("{have}/{need}")),
        Wait::Poor => lang.get(T::TooPoor).into(),
    }
}

/// Pourquoi on ne peut pas bâtir là, à cette époque.
pub fn no(no: No, lang: Lang, age: u8) -> String {
    let text = match no {
        No::Later(age) => return lang.with(T::AgeFirst, lang.get(T::AGES[usize::from(age)])),
        No::Needs(need) => return lang.with(T::NeedsFirst, lang.get(make(need, Biome::Meadow, age).name).to_lowercase()),
        No::Poor => T::TooPoor,
        No::Water => T::OnWater,
        No::Stream => T::OnStream,
        No::Lake => T::OnLake,
        No::Bed => T::OnBed,
        No::Rock => T::OnRock,
        No::Trees => T::OnTrees,
        No::Deposit => T::OnDeposit,
        No::Crowded => T::TooClose,
        No::Path => T::BlocksPath,
        No::Tide => T::OnStrand,
        No::Lava => T::OnLava,
        No::Unknown => T::NotSeenYet,
        No::Single => T::OneWonder,
    };
    lang.get(text).into()
}
