//! Une partie rangée, puis reprise là où elle en était.
//!
//! L'île n'y est pas : elle se redessine d'après sa graine. Les noms des champs, ici et dans ce qu'ils contiennent, sont
//! ceux du fichier. En ajouter un demande `#[serde(default)]`, sinon les parties rangées avant ne se lisent plus.

use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::ages::padded;
use crate::bot::Bot;
use crate::dam::Breach;
use crate::fauna::Fauna;
use crate::giant::{GIRTH, Giant};
use crate::legend::{Legend, statue_id};
use crate::lore::Mind;
use crate::mapgen::{GENERATOR, GameMap, Setup};
use crate::relic::Ruin;
use crate::roads::Way;
use crate::season::Home;
use crate::sides::Call;
use crate::tale::Tale;
use crate::temper::Sapling;
use crate::works::{ENOUGH, GOODS, Good, Stock};
use crate::world::{Arrow, Building, Unit, World};

#[derive(Clone, Serialize, Deserialize)]
pub struct Save {
    generator: u32,
    /// Combien de matières le jeu connaissait. Zéro : moins qu'aujourd'hui.
    #[serde(default)]
    goods: usize,
    pub setup: Setup,
    pub tick: u32,
    next_id: u32,
    units: Vec<Unit>,
    buildings: Vec<Building>,
    arrows: Vec<Arrow>,
    #[serde(with = "padded::all")]
    stock: Vec<Stock>,
    #[serde(with = "padded::all")]
    enough: Vec<Stock>,
    #[serde(default)]
    renews: Vec<bool>,
    out: Vec<bool>,
    #[serde(default)]
    calls: Vec<Call>,
    pub bots: Vec<Bot>,
    /// Ce qu'il reste dans chaque case.
    left: Vec<u16>,
    /// Les sentiers, et les routes qui en sont nées.
    worn: Vec<u16>,
    #[serde(default)]
    ways: Vec<Way>,
    /// Ce que chacun a déjà vu, et les bâtiments dont il se souvient.
    ever: Vec<u8>,
    memory: Vec<Vec<Building>>,
    #[serde(default)]
    tales: Vec<Tale>,
    #[serde(default)]
    homes: Vec<Home>,
    #[serde(default)]
    minds: Vec<Mind>,
    /// Les prix de chaque comptoir.
    #[serde(default, with = "padded::all")]
    rates: Vec<Stock>,
    /// Ceux du large. Les parties d'avant les ports ne les connaissent pas.
    #[serde(default, with = "padded::all")]
    offing: Vec<Stock>,
    /// Quand leurs mercenaires seront de retour.
    #[serde(default)]
    rests: Vec<u32>,
    /// La plus haute époque que les comptoirs aient vue.
    #[serde(default)]
    epoch: u8,
    /// Ce qu'est devenue la terre de chaque case.
    #[serde(default)]
    soil: Vec<i8>,
    #[serde(default)]
    crowned: Option<u8>,
    #[serde(default)]
    saplings: Vec<Sapling>,
    /// Depuis quand chacun a quitté des yeux chaque case, quand la brume revient.
    #[serde(default)]
    unseen: Vec<u8>,
    /// Les parties d'avant les bêtes n'en ont pas.
    #[serde(default)]
    fauna: Option<Fauna>,
    #[serde(default)]
    ruins: Vec<Ruin>,
    /// Les parties d'avant lui n'ont pas de gardien.
    #[serde(default)]
    giant: Option<Giant>,
    #[serde(default)]
    legends: Vec<Legend>,
    /// L'eau des barrages tombés qui n'est pas encore passée.
    #[serde(default)]
    breaches: Vec<Breach>,
    /// Où une eau a arrêté chaque coulée de lave.
    #[serde(default)]
    stops: Vec<u16>,
}

impl World {
    pub fn save(&self) -> Save {
        Save {
            generator: GENERATOR,
            goods: GOODS,
            setup: Setup { rules: self.rules, ..self.map.setup.clone() },
            tick: self.tick,
            next_id: self.next_id,
            units: self.units.clone(),
            buildings: self.buildings.clone(),
            arrows: self.arrows.clone(),
            stock: self.stock.clone(),
            enough: self.enough.clone(),
            renews: self.renews.clone(),
            out: self.out.clone(),
            calls: self.calls.clone(),
            bots: self.bots.clone(),
            left: self.land.left.clone(),
            worn: self.trails.worn.clone(),
            ways: self.roads.ways.clone(),
            ever: self.sight.ever.clone(),
            memory: self.sight.memory.clone(),
            tales: self.tales.clone(),
            homes: self.homes.clone(),
            minds: self.minds.clone(),
            rates: self.posts.iter().map(|p| p.rates).collect(),
            offing: vec![self.offing.rates],
            rests: self.posts.iter().map(|p| p.rest).collect(),
            epoch: self.posts.first().map_or(0, |p| p.age),
            soil: self.soil.clone(),
            crowned: self.crowned,
            saplings: self.saplings.clone(),
            unseen: self.sight.unseen.clone(),
            fauna: Some(self.fauna.clone()),
            ruins: self.ruins.clone(),
            giant: self.giant.clone(),
            legends: self.legends.clone(),
            breaches: self.breaches.clone(),
            stops: self.spill.stops.clone(),
        }
    }

    /// Reprend une partie sur son île. `None` : le jeu a changé depuis, elle n'y tient plus.
    pub fn resume(map: Arc<GameMap>, save: Save) -> Option<Self> {
        let mut world = Self::bare(map, save.setup.rules);
        let players = [save.stock.len(), save.enough.len(), save.out.len(), save.memory.len()];
        let fits = save.generator == GENERATOR
            && world.map.setup.same_island(&save.setup)
            && world.map.setup.relics == save.setup.relics
            && players == [world.out.len(); 4]
            && [save.left.len(), save.ever.len()] == [world.land.left.len(); 2]
            && save.worn.len() == world.trails.worn.len();
        if !fits {
            return None;
        }
        world.ruins = save.ruins;
        (0..world.ruins.len()).for_each(|k| world.land.strew(&world.ruins, k));
        world.giant = save.giant;
        if let Some(g) = &world.giant {
            world.land.dig_in(g.nest, GIRTH);
            world.land.nest(g.nest, g.asleep());
        }
        world.legends = save.legends;
        for (k, l) in world.legends.iter().enumerate() {
            if let Some(s) = l.statue {
                world.land.raise(statue_id(k), (s.x, s.z));
            }
        }
        world.land.restore(save.left, &save.buildings);
        world.trails.worn = save.worn;
        world.trails.pave(&save.ways);
        world.roads.ways = save.ways;
        (world.saplings, world.crowned) = (save.saplings, save.crowned);
        // Les parties d'avant n'en disent rien : la terre y est encore sauvage.
        if save.soil.len() == world.soil.len() {
            world.soil = save.soil;
        }
        (world.tick, world.next_id) = (save.tick, save.next_id);
        if world.tide().is_some_and(|tide| tide.high) {
            world.land.flood(true);
        }
        (world.units, world.buildings, world.arrows) = (save.units, save.buildings, save.arrows);
        world.breaches = save.breaches;
        world.calls = save.calls;
        (world.stock, world.enough, world.out, world.bots) = (save.stock, save.enough, save.out, save.bots);
        // Avant le savoir, personne ne disait qu'il en faut toujours plus.
        for most in &mut world.enough {
            Good::ALL.into_iter().filter(|g| !g.crafted()).for_each(|g| most[g as usize] = i32::MAX);
            // Ni, avant les manufactures, combien en garder de ce qu'elles font.
            let new = Good::ALL.into_iter().filter(|g| g.crafted() && g.age() > 0 && save.goods == 0);
            new.for_each(|g| most[g as usize] = ENOUGH);
        }
        // Les parties d'avant cet ordre ne le connaissent pas.
        if save.renews.len() == world.renews.len() {
            world.renews = save.renews;
        }
        // Ni celles d'avant le bilan.
        if save.tales.len() == world.tales.len() {
            world.tales = save.tales;
        }
        // Ni celles d'avant la faim.
        if save.homes.len() == world.homes.len() {
            world.homes = save.homes;
        }
        // Ni celles d'avant les découvertes.
        if save.minds.len() == world.minds.len() {
            world.minds = save.minds;
            (0..world.minds.len()).for_each(|p| world.grasp(p as u8));
        }
        let World { posts, offing, .. } = &mut world;
        posts.iter_mut().chain([&mut *offing]).for_each(|p| p.age = save.epoch);
        let all = posts.iter_mut().zip(save.rates).chain([offing].into_iter().zip(save.offing));
        for (post, rates) in all {
            // Une matière qu'il ne connaissait pas encore garde son prix d'usage.
            post.rates.iter_mut().zip(rates).filter(|(_, rate)| *rate > 0).for_each(|(now, rate)| *now = rate);
        }
        world.posts.iter_mut().zip(save.rests).for_each(|(post, rest)| post.rest = rest);
        match save.fauna {
            Some(fauna) => world.fauna = fauna,
            None => world.populate(),
        }
        // Où était l'eau se déduit des barrages, et la lave, presque toute, de l'éruption.
        world.reflow();
        world.rekindle(save.stops);
        // Ce que l'on voit se retrouve d'un coup d'œil ; ce que l'on sait reste ce que l'on savait.
        world.look_around();
        (world.sight.ever, world.sight.memory) = (save.ever, save.memory);
        if save.unseen.len() == world.sight.unseen.len() {
            world.sight.unseen = save.unseen;
        }
        Some(world)
    }
}
