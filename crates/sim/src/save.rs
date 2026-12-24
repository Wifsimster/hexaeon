//! Une partie rangée, puis reprise là où elle en était.
//!
//! L'île n'y est pas : elle se redessine d'après sa graine. Les noms des champs, ici et dans ce qu'ils contiennent, sont
//! ceux du fichier. En ajouter un demande `#[serde(default)]`, sinon les parties rangées avant ne se lisent plus.

use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::bot::Bot;
use crate::fauna::Fauna;
use crate::mapgen::{GENERATOR, GameMap, Setup};
use crate::season::Home;
use crate::tale::Tale;
use crate::temper::Sapling;
use crate::works::Stock;
use crate::world::{Arrow, Building, Unit, World};

#[derive(Clone, Serialize, Deserialize)]
pub struct Save {
    generator: u32,
    pub setup: Setup,
    pub tick: u32,
    next_id: u32,
    units: Vec<Unit>,
    buildings: Vec<Building>,
    arrows: Vec<Arrow>,
    stock: Vec<Stock>,
    enough: Vec<Stock>,
    out: Vec<bool>,
    pub bots: Vec<Bot>,
    /// Ce qu'il reste dans chaque case.
    left: Vec<u16>,
    /// Les sentiers.
    worn: Vec<u16>,
    /// Ce que chacun a déjà vu, et les bâtiments dont il se souvient.
    ever: Vec<u8>,
    memory: Vec<Vec<Building>>,
    #[serde(default)]
    tales: Vec<Tale>,
    #[serde(default)]
    homes: Vec<Home>,
    /// Les prix de chaque comptoir.
    #[serde(default)]
    rates: Vec<Stock>,
    #[serde(default)]
    saplings: Vec<Sapling>,
    /// Depuis quand chacun a quitté des yeux chaque case, quand la brume revient.
    #[serde(default)]
    unseen: Vec<u8>,
    /// Les parties d'avant les bêtes n'en ont pas.
    #[serde(default)]
    fauna: Option<Fauna>,
}

impl World {
    pub fn save(&self) -> Save {
        Save {
            generator: GENERATOR,
            setup: Setup { rules: self.rules, ..self.map.setup.clone() },
            tick: self.tick,
            next_id: self.next_id,
            units: self.units.clone(),
            buildings: self.buildings.clone(),
            arrows: self.arrows.clone(),
            stock: self.stock.clone(),
            enough: self.enough.clone(),
            out: self.out.clone(),
            bots: self.bots.clone(),
            left: self.land.left.clone(),
            worn: self.trails.worn.clone(),
            ever: self.sight.ever.clone(),
            memory: self.sight.memory.clone(),
            tales: self.tales.clone(),
            homes: self.homes.clone(),
            rates: self.posts.iter().map(|p| p.rates).collect(),
            saplings: self.saplings.clone(),
            unseen: self.sight.unseen.clone(),
            fauna: Some(self.fauna.clone()),
        }
    }

    /// Reprend une partie sur son île. `None` : le jeu a changé depuis, elle n'y tient plus.
    pub fn resume(map: Arc<GameMap>, save: Save) -> Option<Self> {
        let mut world = Self::bare(map, save.setup.rules);
        let players = [save.stock.len(), save.enough.len(), save.out.len(), save.memory.len()];
        let fits = save.generator == GENERATOR
            && world.map.setup.same_island(&save.setup)
            && players == [world.out.len(); 4]
            && [save.left.len(), save.ever.len()] == [world.land.left.len(); 2]
            && save.worn.len() == world.trails.worn.len();
        if !fits {
            return None;
        }
        world.land.restore(save.left, &save.buildings);
        world.trails.worn = save.worn;
        world.saplings = save.saplings;
        (world.tick, world.next_id) = (save.tick, save.next_id);
        if world.tide().is_some_and(|tide| tide.high) {
            world.land.flood(true);
        }
        (world.units, world.buildings, world.arrows) = (save.units, save.buildings, save.arrows);
        (world.stock, world.enough, world.out, world.bots) = (save.stock, save.enough, save.out, save.bots);
        // Les parties d'avant le bilan n'en ont pas.
        if save.tales.len() == world.tales.len() {
            world.tales = save.tales;
        }
        // Ni celles d'avant la faim.
        if save.homes.len() == world.homes.len() {
            world.homes = save.homes;
        }
        for (post, rates) in world.posts.iter_mut().zip(save.rates) {
            post.rates = rates;
        }
        match save.fauna {
            Some(fauna) => world.fauna = fauna,
            None => world.populate(),
        }
        // Ce que l'on voit se retrouve d'un coup d'œil ; ce que l'on sait reste ce que l'on savait.
        world.look_around();
        (world.sight.ever, world.sight.memory) = (save.ever, save.memory);
        if save.unseen.len() == world.sight.unseen.len() {
            world.sight.unseen = save.unseen;
        }
        Some(world)
    }
}
