//! La partie, sans image ni réseau. Rien que des entiers : mêmes ordres, même partie, sur tous les ordinateurs.

pub mod grid;
pub mod mapgen;
pub mod math;
pub mod terrain;
pub mod trails;
pub mod world;

pub use grid::Grid;
pub use mapgen::{GameMap, MapSize, Setup};
pub use trails::Trails;
pub use world::{Command, Kind, Order, Unit, World};

pub const TICK_MS: u64 = 50;
pub const TICKS_PER_TURN: u32 = 2;
pub const TURN_MS: u64 = TICK_MS * TICKS_PER_TURN as u64;
