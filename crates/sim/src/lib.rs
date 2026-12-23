//! La partie, sans image ni réseau. Rien que des entiers : mêmes ordres, même partie, sur tous les ordinateurs.

pub mod grid;
pub mod mapgen;
pub mod math;
pub mod terrain;
pub mod trails;
pub mod works;
pub mod world;

pub use grid::Grid;
pub use mapgen::{GameMap, Level, MapSize, Rules, Setup, Wealth};
pub use trails::Trails;
pub use works::{Good, Kind, Make};
pub use world::{Command, Order, Unit, World};

pub const TICK_MS: u64 = 50;
pub const TICKS_PER_TURN: u32 = 2;
pub const TURN_MS: u64 = TICK_MS * TICKS_PER_TURN as u64;
