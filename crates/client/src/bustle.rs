//! Le bruit des métiers : de près, on entend ce que l'on voit faire. Chaque coup sonne quand l'outil touche.

use std::collections::HashMap;

use bevy::prelude::*;
use sim::terrain::Deposit;
use sim::{Biome, Building, Good, Make, Task, Unit};

use crate::eye::Eye;
use crate::folk::WORK;
use crate::game::{Play, Session};
use crate::relief::place;
use crate::sound::{Craft, Hum, Sound, nearby};
use crate::town::burning;
use crate::units::{beat, seen};

/// Au-delà de ce zoom, on est trop haut pour entendre travailler.
const HIGH: f32 = 0.6;
/// On n'écoute que les plus proches du milieu de l'écran, et les pas d'encore moins de monde.
const HEARD: usize = 10;
const FEET: usize = 3;
/// Le moment du geste où l'outil touche.
const TOUCH: f32 = 5.5 / WORK as f32;
/// Un pas, en tuiles : la moitié d'une foulée.
const PACE: f32 = 0.375;
/// Entre deux coups à l'entraînement, en secondes.
const DRILL: f32 = 1.35;

/// Ce que l'on savait de quelqu'un à l'image précédente.
#[derive(Clone, Copy, Default)]
struct Trace {
    beat: f32,
    strokes: u32,
    load: Option<Good>,
    at: Vec2,
    walked: f32,
}

/// L'oreille, d'une image à l'autre : les gens, puis les bâtiments où l'on s'entraîne.
#[derive(Default)]
struct Ear {
    folk: HashMap<u32, Trace>,
    drills: HashMap<u32, f32>,
}

/// La pioche et le ciseau passent devant, les pas derrière : sinon une foule qui marche couvre ceux qui travaillent.
fn weight(craft: Craft) -> f32 {
    match craft {
        Craft::Step | Craft::Snow => 0.45,
        Craft::Stone | Craft::Ore | Craft::Carve => 1.35,
        _ => 1.0,
    }
}

/// La maison sonne comme ce dont on la fait.
fn walls(ground: Biome) -> Craft {
    if matches!(ground, Biome::Mountain | Biome::Volcano) { Craft::Mason } else { Craft::Mallet }
}

/// Ce que l'on entend de ce geste. Certains ne sonnent pas à chaque fois.
fn stroke(play: &Play, u: &Unit, strokes: u32) -> Option<Craft> {
    let every = |n: u32, craft: Craft| strokes.is_multiple_of(n).then_some(craft);
    let ground = |id: u32| play.building(id).map(|b| (b.make, b.ground));
    let made = |id: u32| play.building(id).and_then(Building::recipe).map(|r| r.gives.0);
    match u.task {
        _ if u.foe.is_some() => None,
        Task::Hunt(_) => every(2, Craft::LoadSoft),
        // La tourbe se bêche.
        Task::Gather(cell, Good::Wood) if play.world.map.terrain.deposit[cell as usize] == Deposit::Peat => Some(Craft::Hoe),
        Task::Gather(_, Good::Wood) => every(7, Craft::Crack).or(Some(Craft::Chop)),
        Task::Gather(_, Good::Food) => every(2, Craft::Berries),
        Task::Gather(_, Good::Ore | Good::Coal) => Some(Craft::Ore),
        // Le pétrole se puise, le cristal se détache au ciseau.
        Task::Gather(_, Good::Oil) => every(2, Craft::Net),
        Task::Gather(_, Good::Crystal) => Some(Craft::Carve),
        Task::Gather(..) => Some(Craft::Stone),
        Task::Build(id) | Task::Mend(id) => ground(id).map(|(_, ground)| walls(ground)),
        Task::Work(id) => match ground(id)? {
            (Make::Workshop, _) => Some(Craft::Carve),
            (Make::Smelter, _) => Some(Craft::Forge),
            (Make::Factory, _) => match made(id)? {
                Good::Brick => Some(Craft::Mason),
                Good::Cloth => every(2, Craft::Mallet),
                Good::Steel => Some(Craft::Forge),
                Good::Plastic => every(3, Craft::Net),
                _ => Some(Craft::Carve),
            },
            (_, Biome::Forest) => every(2, Craft::Berries),
            (_, Biome::Marsh | Biome::Coast) => every(3, Craft::Net),
            (_, Biome::Mountain) => every(6, Craft::Goat),
            _ => Some(Craft::Hoe),
        },
        _ => None,
    }
}

impl Ear {
    /// Ce qui vient de sonner autour de cet endroit, et où.
    fn hear(&mut self, play: &Play, (at, far): (Vec2, f32), now: f32) -> Vec<(Craft, Vec2)> {
        let mut heard = Vec::new();
        let near = play.units().map(|u| (seen(play, u), u)).map(|(p, u)| (p.distance(at), p, u));
        let mut near: Vec<_> = near.filter(|(away, ..)| *away < far).collect();
        near.sort_by(|a, b| a.0.total_cmp(&b.0));
        let snow = play.world.winter();
        let mut folk = HashMap::with_capacity(HEARD);
        for (k, &(_, p, u)) in near.iter().take(HEARD).enumerate() {
            let mut new = Trace { beat: beat(u, now), load: u.carried().map(|c| c.0), at: p, strokes: u.id, walked: 0.0 };
            if let Some(old) = self.folk.get(&u.id) {
                (new.strokes, new.walked) = (old.strokes, old.walked + p.distance(old.at));
                if u.busy && old.beat < TOUCH && new.beat >= TOUCH {
                    new.strokes += 1;
                    heard.extend(stroke(play, u, new.strokes).map(|craft| (craft, p)));
                }
                // Les mains se vident : on vient de poser ce que l'on portait.
                if let (Some(good), None) = (old.load, new.load) {
                    let craft = match good {
                        Good::Wood => Craft::LoadWood,
                        Good::Stone | Good::Ore | Good::Metal | Good::Brick => Craft::LoadStone,
                        Good::Coal | Good::Steel | Good::Crystal | Good::Prism | Good::Uranium => Craft::LoadStone,
                        Good::Food | Good::Tools | Good::Coin | Good::Lore => Craft::LoadSoft,
                        Good::Cloth | Good::Oil | Good::Plastic => Craft::LoadSoft,
                    };
                    heard.push((craft, p));
                }
                if k < FEET && (new.walked / PACE).floor() > (old.walked / PACE).floor() {
                    let ground = play.world.land.ground(u.x, u.z);
                    heard.push((if snow && !ground.warm() { Craft::Snow } else { Craft::Step }, p));
                }
            }
            folk.insert(u.id, new);
        }
        self.folk = folk;

        let trains = |b: &&Building| b.owner == play.me && b.done() && !b.queue.is_empty();
        let mut drills = HashMap::new();
        for b in play.world.buildings.iter().filter(trains) {
            let craft = match b.make {
                Make::Barracks => Craft::Spar,
                Make::Den => Craft::Step,
                Make::Arsenal => Craft::Mallet,
                // Après les arcs, on s'exerce sans tirer.
                Make::Camp if b.age < 2 => Craft::Bow,
                _ => continue,
            };
            let (p, turn) = (place(&play.world.map, b.x, b.z), (now / DRILL + b.id as f32 * 0.37).fract());
            if p.distance(at) < far && self.drills.get(&b.id).is_some_and(|was| *was > turn) {
                heard.push((craft, p));
            }
            drills.insert(b.id, turn);
        }
        self.drills = drills;
        heard
    }
}

/// Ce que l'on entend sans arrêt de ce bâtiment.
fn murmur(play: &Play, b: &Building) -> Option<Craft> {
    if !b.done() || !play.watches(b) {
        return None;
    }
    // S'il brûle, on n'entend plus que cela.
    if burning(b) > 0 {
        return Some(Craft::Fire);
    }
    let at_work = |u: &Unit| u.busy && u.task == Task::Work(b.id);
    match (b.make, b.ground) {
        (Make::Hearth, _) => Some(Craft::Fire),
        (Make::Smelter, _) => play.world.units.iter().any(at_work).then_some(Craft::Bellows),
        (Make::Factory, _) if play.world.units.iter().any(at_work) => match b.recipe()?.gives.0 {
            Good::Brick => Some(Craft::Fire),
            Good::Steel => Some(Craft::Bellows),
            Good::Plastic => Some(Craft::Spring),
            _ => None,
        },
        (Make::Field, Biome::Forest) => (!play.world.asleep(b)).then_some(Craft::Bees),
        (Make::Field, Biome::Volcano) => Some(Craft::Spring),
        (Make::Field, Biome::Marsh | Biome::Coast) => Some(Craft::Water),
        _ => None,
    }
}

fn bustle(
    time: Res<Time>,
    (session, eye): (Res<Session>, Res<Eye>),
    mut hum: ResMut<Hum>,
    mut ear: Local<Ear>,
    mut sound: Sound,
) {
    // Plus on descend, mieux on entend.
    let close = (1.0 - eye.zoom() / HIGH).max(0.0).powf(0.7);
    let play = session.play.as_ref().filter(|play| !play.paused && close > 0.0);
    hum.0.clear();
    let Some(play) = play else {
        *ear = Ear::default();
        return;
    };
    for (craft, place) in ear.hear(play, (eye.at, eye.far), time.elapsed_secs()) {
        sound.work(craft, place, close * weight(craft));
    }
    for b in play.buildings() {
        let Some(craft) = murmur(play, b) else { continue };
        let loud = nearby(place(&play.world.map, b.x, b.z), eye.at, eye.far) * close;
        // Deux feux ne font pas deux fois plus de bruit : on entend le plus proche.
        let most = hum.0.entry(craft).or_default();
        *most = most.max(loud);
    }
}

pub struct BustlePlugin;

impl Plugin for BustlePlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, bustle);
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;
    use std::sync::Arc;

    use sim::bot::Bot;
    use sim::{GameMap, Level, MapSize, Setup};

    use super::*;

    /// Un village entier, joué par l'ordinateur : chaque métier finit par s'entendre, et jamais dans un vacarme.
    #[test]
    fn a_village_at_work_is_heard() {
        let setup = Setup::new("MARMOTTE", MapSize::Small, 2);
        let mut play = crate::game::Play::new(Arc::new(GameMap::generate(&setup)), 0, false);
        play.world.bots = vec![Bot::new(0, Level::Normal)];
        let (mut ear, mut heard, mut hums, mut count) = (Ear::default(), HashSet::new(), HashSet::new(), 0);
        const STEP: f32 = 0.05;
        for k in 0..12_000 {
            play.skip(STEP);
            // L'œil passe d'une personne à l'autre, toutes les dix secondes.
            let folk: Vec<_> = play.units().filter(|u| u.owner == 0).collect();
            let at = seen(&play, folk[k / 200 % folk.len()]);
            let all = ear.hear(&play, (at, 14.0), k as f32 * STEP);
            count += all.len();
            heard.extend(all.into_iter().map(|h| h.0));
            if k % 100 == 0 {
                hums.extend(play.buildings().filter_map(|b| murmur(&play, b)));
            }
        }
        let wanted = [
            Craft::Chop,
            Craft::Crack,
            Craft::Stone,
            Craft::Ore,
            Craft::Berries,
            Craft::Carve,
            Craft::Forge,
            Craft::LoadWood,
            Craft::LoadStone,
            Craft::LoadSoft,
            Craft::Step,
            Craft::Snow,
            Craft::Spar,
        ];
        let missing: Vec<_> = wanted.into_iter().filter(|craft| !heard.contains(craft)).collect();
        assert!(missing.is_empty(), "jamais entendus : {missing:?}, sur {heard:?}");
        assert!(heard.contains(&Craft::Mallet) || heard.contains(&Craft::Mason));
        assert!(hums.contains(&Craft::Fire) && hums.contains(&Craft::Bellows), "{hums:?}");
        assert!(heard.iter().all(|craft| !craft.lasts()));
        let rate = count as f32 / (12_000.0 * STEP);
        assert!((2.0..25.0).contains(&rate), "{rate} bruits par seconde");
    }
}
