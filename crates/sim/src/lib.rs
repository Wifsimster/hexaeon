//! La partie, sans image ni réseau. Rien que des entiers : mêmes ordres, même partie, sur tous les ordinateurs.

pub mod ages;
pub mod bot;
pub mod fauna;
mod fight;
pub mod grid;
mod labor;
pub mod land;
pub mod lore;
pub mod mapgen;
pub mod math;
pub mod save;
mod scout;
pub mod season;
mod sight;
mod tactics;
pub mod tale;
pub mod temper;
pub mod terrain;
pub mod ties;
pub mod trade;
pub mod trails;
mod walk;
pub mod works;
pub mod world;

pub use ages::{AGES, Rise, Wait};
pub use bot::Bot;
pub use fauna::{Beast, Mood, Species};
pub use grid::Grid;
pub use land::{Land, No, UNIT_RADIUS};
pub use lore::{Creed, Gift, Lesson, Mind, Snag, Study};
pub use mapgen::{Fog, GameMap, Homes, Level, Levels, MapSize, Rules, Setup, Wealth};
pub use save::Save;
pub use season::{Season, Year};
pub use tale::{Mark, Tale};
pub use temper::Temper;
pub use terrain::Biome;
pub use ties::Boon;
pub use trade::{Deal, Post, Route};
pub use trails::Trails;
pub use works::{Good, Kind, Make, Stock};
pub use world::{Arrow, Building, Command, Event, Order, Rally, Target, Task, Unit, Walk, World};

pub const TICK_MS: u64 = 50;
pub const TICKS_PER_TURN: u32 = 2;
pub const TURN_MS: u64 = TICK_MS * TICKS_PER_TURN as u64;
