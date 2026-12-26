//! Le bruit des métiers et des routes : de près, on entend ce que l'on voit faire. Chaque coup sonne quand l'outil touche,
//! chaque sabot quand il se pose.

use std::collections::HashMap;

use bevy::prelude::*;
use sim::terrain::Deposit;
use sim::{Biome, Building, Good, Kind, Make, Task, Unit};

use crate::beasts::{Gait, Steed};
use crate::eye::Eye;
use crate::folk::WORK;
use crate::game::{Play, Session};
use crate::relief::place;
use crate::sound::{Craft, Hum, Sound, Who, nearby};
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
/// Au-delà de cette vitesse, en tuiles par seconde, une monture galope : voir `riders`.
const GALLOP: f32 = 1.7;
/// Les bêtes d'attelage vont au pas, un appui tous les trois dixièmes de tuile ; un colosse, tous les demi-pas.
const HITCHED: f32 = 0.3;
const COLOSSUS: f32 = 0.575;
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

/// L'oreille, d'une image à l'autre : les gens, les bâtiments où l'on s'entraîne, ce qui roule, et quand on a écouté.
#[derive(Default)]
pub struct Ear {
    folk: HashMap<u32, Trace>,
    drills: HashMap<u32, f32>,
    wheels: HashMap<u32, Vec2>,
    when: f32,
}

/// La pioche et le ciseau passent devant, les pas derrière : sinon une foule qui marche couvre ceux qui travaillent.
fn weight(craft: Craft) -> f32 {
    match craft {
        Craft::Step | Craft::Snow => 0.45,
        Craft::Hoof | Craft::Paw | Craft::Claw => 0.8,
        Craft::Stone | Craft::Ore | Craft::Carve => 1.35,
        _ => 1.0,
    }
}

/// La maison sonne comme ce dont on la fait.
fn walls(ground: Biome) -> Craft {
    if matches!(ground, Biome::Mountain | Biome::Volcano) { Craft::Mason } else { Craft::Mallet }
}

/// Qui répond pour quelqu'un de ce métier. Une caravane, c'est un colon qui la mène.
pub fn voice(kind: Kind) -> Who {
    match kind {
        Kind::Settler | Kind::Caravan => Who::Settler,
        Kind::Hunter => Who::Hunter,
        Kind::Warrior => Who::Warrior,
        Kind::Rider => Who::Rider,
        Kind::Engine => Who::Engine,
    }
}

/// Ce dont un bâtiment est fait : du bois ou la pierre du pays, puis la brique, la tôle et le verre.
pub fn matter(b: &Building) -> Who {
    match b.age {
        5.. => Who::Glass,
        4 => Who::Metal,
        3 => Who::Stone,
        _ if matches!(b.ground, Biome::Mountain | Biome::Volcano) => Who::Stone,
        _ => Who::Wood,
    }
}

/// Ce qui touche le sol quand cela avance, et le chemin entre deux appuis.
fn tread(u: &Unit, speed: f32) -> Option<(Craft, f32)> {
    match u.kind {
        Kind::Rider => {
            let craft = match u.ground {
                Biome::Volcano => Craft::Paw,
                Biome::Coast => Craft::Claw,
                _ => Craft::Hoof,
            };
            // Au pas, les pieds se posent deux par deux ; au galop, en trois temps.
            let (gait, beats) = if speed > GALLOP { (Gait::Run, 3.0) } else { (Gait::Walk, 2.0) };
            Some((craft, Steed(u.ground).pace(gait).2 / beats))
        }
        Kind::Caravan if u.age < 3 => Some((Craft::Hoof, HITCHED)),
        Kind::Engine if u.age >= 5 => Some((Craft::Stomp, COLOSSUS)),
        Kind::Caravan | Kind::Engine => None,
        _ => Some((Craft::Step, PACE)),
    }
}

/// Ce qui dure tant que cela roule, et ce qu'il en reste à l'arrêt : une machine tourne encore, un porteur vole toujours.
fn rolling(u: &Unit) -> &'static [(Craft, f32)] {
    match (u.kind, u.age) {
        (Kind::Engine, 0..=2) | (Kind::Caravan, 1 | 2) => &[(Craft::Cart, 0.0)],
        (Kind::Engine | Kind::Caravan, 3) => &[(Craft::Steam, 0.25)],
        (Kind::Engine, 4) => &[(Craft::Motor, 0.5), (Craft::Tracks, 0.0)],
        (Kind::Caravan, 4) => &[(Craft::Motor, 0.5)],
        (Kind::Caravan, 5..) => &[(Craft::Rotor, 0.6)],
        _ => &[],
    }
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
        Task::Dig(_) if u.id.is_multiple_of(2) => Some(Craft::Stone),
        Task::Dig(_) => Some(Craft::Hoe),
        Task::Soothe if u.id.is_multiple_of(2) => Some(Craft::Hoe),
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
            // On y étudie à voix basse.
            (Make::Lore, _) => None,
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
        let dt = (now - std::mem::replace(&mut self.when, now)).max(1e-3);
        let mut folk = HashMap::with_capacity(HEARD);
        for (k, &(_, p, u)) in near.iter().take(HEARD).enumerate() {
            let mut new = Trace { beat: beat(u, now), load: u.carried().map(|c| c.0), at: p, strokes: u.id, walked: 0.0 };
            if let Some(old) = self.folk.get(&u.id) {
                (new.strokes, new.walked) = (old.strokes, old.walked + p.distance(old.at));
                let walks = play.benches.get(&u.id).is_some_and(|b| b.walks);
                if u.busy && !walks && old.beat < TOUCH && new.beat >= TOUCH {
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
                if k < FEET
                    && let Some((craft, pace)) = tread(u, p.distance(old.at) / dt)
                    && (new.walked / pace).floor() > (old.walked / pace).floor()
                {
                    let white = snow && !play.world.land.ground(u.x, u.z).warm();
                    heard.push((if white && craft == Craft::Step { Craft::Snow } else { craft }, p));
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

    /// Ce qui roule autour de cet endroit : le bruit, sa force, et où.
    fn roll(&mut self, play: &Play, (at, far): (Vec2, f32)) -> Vec<(Craft, f32, Vec2)> {
        let (mut heard, mut wheels) = (Vec::new(), HashMap::new());
        for u in play.units().filter(|u| !rolling(u).is_empty()) {
            let p = seen(play, u);
            if p.distance(at) > far {
                continue;
            }
            let moves = u.goal.is_some() && self.wheels.get(&u.id).is_some_and(|was| was.distance(p) > 0.0005);
            wheels.insert(u.id, p);
            heard.extend(rolling(u).iter().map(|(craft, idle)| (*craft, if moves { 1.0 } else { *idle }, p)));
        }
        self.wheels = wheels;
        heard.retain(|h| h.1 > 0.0);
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

pub fn bustle(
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
        let at = place(&play.world.map, b.x, b.z);
        hum.add(craft, nearby(at, eye.at, eye.far) * close, at);
    }
    for (craft, loud, at) in ear.roll(play, (eye.at, eye.far)) {
        hum.add(craft, loud * nearby(at, eye.at, eye.far) * close, at);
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
