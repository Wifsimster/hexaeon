//! Ceux d'un atelier, chacun à sa place : l'un d'un côté de la cour, l'autre en face, et le troisième qui porte de l'un à
//! l'autre. Le four rougeoie et fume tant que l'on s'en occupe.
//!
//! La partie n'en sait rien : pour elle, on travaille contre le mur où l'on est arrivé, souvent à l'arrière. À l'écran
//! seulement, on fait le tour jusqu'à la façade, là où sont l'argile, l'enclume ou les cuves.

use std::collections::{BTreeMap, HashMap};

use bevy::prelude::*;
use sim::{Biome, Building, Good, Kind, Make, Task};

use crate::folk::{Gear, HEED, TALK};
use crate::game::{Isle, Play, Session};
use crate::hand::{Hand, facing};
use crate::leisure::{frame, idle_away, toward, waits};
use crate::look::gale::crest;
use crate::look::library::Library;
use crate::puff::{Fluff, Puffs};
use crate::relief::{Relief, dice, place, unplace};
use crate::town::{radius, shape, stand};
use crate::units::between;

/// De combien on se tient à l'écart des murs, et le plus près que l'on passe en les longeant.
const OFF: f32 = 0.08;
const BRUSH: f32 = 0.05;
/// Où l'on se met, en radians depuis le milieu de la façade : les deux côtés de la cour, puis les deux bouts du porteur.
const SIDES: f32 = 0.95;
const HAUL: [f32; 2] = [-0.33, 0.29];
/// Si c'est pris, on se décale d'autant, de moins en moins près.
const SHIFTS: [f32; 13] = [0.0, 0.25, -0.25, 0.5, -0.5, 0.85, -0.85, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5];
/// Entre deux personnes, et jusqu'au mur d'à côté.
const ROOM: f32 = 0.42;
const WALL: f32 = 0.12;
/// En rayons d'hexagone par seconde : pour rejoindre sa place, pour porter, et pour rattraper le pas en repartant.
const JOIN: f32 = 1.35;
const CARRY: f32 = 0.55;
const LEAVE: f32 = 2.3;
/// Ce que le porteur reste à chaque bout, en secondes.
const PAUSE: f32 = 0.95;
/// Un four met si longtemps à rougir, puis à refroidir. Le temps d'aller chercher de quoi, il reste chaud.
const LIGHTS: f32 = 1.5;
const COOLS: f32 = 26.0;
/// D'une bouffée à la suivante, un feu bien pris.
const PUFF: f32 = 0.27;

/// La place de quelqu'un dans son atelier, et ce qu'il y fait.
#[derive(Clone, Debug)]
pub struct Bench {
    shop: u32,
    seat: usize,
    /// Il travaille ; sinon il va et vient avec ce qu'il porte, et sa place l'attend.
    on: bool,
    /// Une place, ou les deux bouts entre lesquels il porte. Rien, s'il n'y a pas où se mettre.
    ends: Option<[Vec2; 2]>,
    /// Vers quel bout, depuis quand il y est, et de quel côté il fait le tour.
    leg: usize,
    since: f32,
    side: f32,
    /// Il marche au lieu de travailler.
    pub walks: bool,
    pub gear: Gear,
    pub faces: Option<Vec2>,
    /// À l'école, on parle et l'on écoute.
    class: bool,
}

impl Bench {
    /// Le geste, quand ce n'est pas celui d'un outil.
    pub fn pose(&self, now: f32) -> Option<usize> {
        let mine = (now / 3.1) as usize % 2 == self.seat % 2;
        (self.class && !self.walks).then(|| if mine { TALK + frame(now, 1.7) } else { HEED + frame(now, 2.6) })
    }
}

/// Ce que l'on a en main à cette place, pour faire cela. Le porteur ne porte que dans un sens.
fn tool(good: Good, seat: usize, leg: usize) -> Gear {
    match (good, seat) {
        (good, 2..) if leg == 1 => Gear::Load(good),
        (_, 2..) => Gear::Usual,
        // On pétrit l'argile, on empile les briques.
        (Good::Brick, 0) => Gear::Hoe,
        (Good::Tools, 1) => Gear::Axe,
        (Good::Metal, 1) => Gear::Pick,
        // L'un frappe, l'autre racle le laitier.
        (Good::Steel, 1) => Gear::Hoe,
        // L'un tisse, l'autre foule.
        (Good::Tools | Good::Metal | Good::Steel | Good::Prism, 0) | (Good::Cloth, 1) => Gear::Hammer,
        _ => Gear::Usual,
    }
}

/// Ceux-là ont un four, que l'on voit éteint quand personne ne s'en occupe.
pub fn kiln(b: &Building) -> bool {
    b.make == Make::Smelter || b.recipe().is_some_and(|r| matches!(r.gives.0, Good::Brick | Good::Steel))
}

/// Ses murs, à l'écran : leur milieu et leur rayon.
fn walls(play: &Play, b: &Building) -> (Vec2, f32) {
    (place(&play.world.map, b.x, b.z), radius(b.make))
}

/// Un pas de plus vers là, en longeant ces murs s'ils sont sur le chemin.
fn along(at: Vec2, to: Vec2, (mid, wide): (Vec2, f32), side: f32, step: f32) -> Vec2 {
    let (a, b) = (at - mid, to - mid);
    let way = b - a;
    let near = a + way * (-a.dot(way) / way.length_squared().max(1e-6)).clamp(0.0, 1.0);
    let rim = wide + BRUSH;
    if near.length() >= rim {
        return toward(at, to, step);
    }
    let far = a.length();
    let far = if far < rim { far + step.min(rim - far) } else { far };
    mid + Vec2::from_angle(side * step / far.max(0.3)).rotate(a.normalize_or(b.normalize_or(Vec2::Y))) * far
}

/// Peut-on se tenir là, à côté de cet atelier ?
fn open(play: &Play, relief: &Relief, shop: u32, p: Vec2) -> bool {
    let world = &play.world;
    let (x, z) = unplace(&world.map, p);
    world.land.cell(x, z).is_some_and(|c| world.land.terrain.walkable(c))
        && relief.coast(p) > 0.25
        && play.buildings().filter(|b| b.id != shop).all(|b| {
            let (mid, wide) = walls(play, b);
            mid.distance(p) > wide + WALL
        })
}

/// De quel côté faire le tour : par le plus court, sauf si quelque chose le barre et pas l'autre.
fn side(play: &Play, relief: &Relief, (shop, mid): (u32, Vec2), at: Vec2, to: Vec2) -> f32 {
    let turn = (at - mid).angle_to(to - mid);
    let short = if turn < 0.0 { -1.0 } else { 1.0 };
    let free = |way: f32| {
        let whole = if way == short { turn.abs() } else { std::f32::consts::TAU - turn.abs() };
        (1..8).all(|k| open(play, relief, shop, mid + Vec2::from_angle(way * whole * k as f32 / 8.0).rotate(at - mid)))
    };
    if !free(short) && free(-short) { -short } else { short }
}

/// La place de celui-ci : au plus près de la façade, sans gêner personne.
fn seat(play: &Play, relief: &Relief, b: &Building, seat: usize, taken: &[Vec2]) -> Option<[Vec2; 2]> {
    let ((mid, wide), turn) = (walls(play, b), facing(b.turn));
    let front = vec2(turn.sin(), turn.cos());
    let spot = |by: f32| mid + Vec2::from_angle(by).rotate(front) * (wide + OFF);
    let ends = match seat {
        0 => [-SIDES; 2],
        1 => [SIDES; 2],
        _ => HAUL,
    };
    let fits = |p: &Vec2| open(play, relief, b.id, *p) && taken.iter().all(|o| o.distance(*p) > ROOM);
    SHIFTS.iter().map(|by| ends.map(|end| spot(end + by))).find(|ends| ends.iter().all(fits))
}

/// Un instant de la vie des ateliers.
fn work(play: &mut Play, relief: &Relief, (now, dt): (f32, f32)) {
    let busy = |u: &sim::Unit| {
        let Task::Work(shop) = u.task else { return None };
        let b = play.building(shop).filter(|b| b.make.solid() && b.done())?;
        let here = u.kind == Kind::Settler && u.hp > 0 && u.foe.is_none() && !waits(&play.world, u);
        here.then(|| (u.id, (b.clone(), between(play, u.id, (u.x, u.z)), u.busy)))
    };
    let crew: BTreeMap<u32, (Building, Vec2, bool)> = play.units().filter_map(busy).collect();
    let mut benches = std::mem::take(&mut play.benches);
    benches.retain(|id, bench| crew.get(id).is_some_and(|(b, ..)| b.id == bench.shop));
    for (id, (b, base, busy)) in &crew {
        if !benches.contains_key(id) {
            if !busy {
                continue;
            }
            let free = |k: &usize| !benches.values().any(|o| (o.shop, o.seat) == (b.id, *k));
            let bench = Bench {
                shop: b.id,
                seat: (0..).find(free).unwrap_or_default(),
                on: false,
                ends: None,
                leg: 0,
                since: 0.0,
                side: 1.0,
                walks: false,
                gear: Gear::Usual,
                faces: None,
                class: false,
            };
            benches.insert(*id, bench);
        }
        let mates = benches.iter().filter(|(o, m)| *o != id && m.shop == b.id && m.on);
        let taken: Vec<Vec2> = mates.filter_map(|(_, m)| m.ends).flatten().collect();
        let Some(bench) = benches.get_mut(id) else { continue };
        let (mid, wide) = walls(play, b);
        let at = base + play.astray.get(id).copied().unwrap_or_default();
        if bench.on != *busy {
            (bench.on, bench.leg, bench.since) = (*busy, 0, now);
            if *busy {
                bench.ends = seat(play, relief, b, bench.seat, &taken);
            }
            let to = bench.ends.filter(|_| *busy).map_or(*base, |ends| ends[0]);
            bench.side = side(play, relief, (b.id, mid), at, to);
        }
        let carries = bench.ends.is_some_and(|[a, b]| a != b);
        let to = bench.ends.filter(|_| *busy).map_or(*base, |ends| ends[bench.leg]);
        let pace = if !busy { LEAVE } else { [JOIN, CARRY][bench.leg] };
        let next = along(at, to, (mid, wide), bench.side, pace * dt);
        bench.walks = next.distance(to) > 1e-3;
        if bench.walks {
            bench.since = now;
        } else if carries && *busy && now - bench.since > PAUSE {
            bench.leg = 1 - bench.leg;
            bench.since = now;
            let ends = bench.ends.unwrap_or_default();
            bench.side = if (ends[1 - bench.leg] - mid).angle_to(ends[bench.leg] - mid) < 0.0 { -1.0 } else { 1.0 };
        }
        let makes = b.recipe().map_or(Good::Tools, |r| r.gives.0);
        bench.gear = tool(makes, bench.seat, bench.leg);
        bench.class = b.make == Make::Lore && !carries;
        // Il regarde la cour devant lui, pas le mur du fond.
        let turn = facing(b.turn);
        let yard = mid + vec2(turn.sin(), turn.cos()) * wide * 0.36;
        bench.faces = (!bench.walks).then_some(yard);
        let off = next - base;
        if off.length() < 1e-3 || off.length() > 6.0 {
            play.astray.remove(id);
        } else {
            play.astray.insert(*id, off);
        }
    }
    play.benches = benches;
    // Les fours se rallument, ou refroidissent.
    let lit: Vec<u32> = crew.values().filter(|c| c.2).map(|c| c.0.id).collect();
    let all: Vec<u32> = play.buildings().filter(|b| b.done() && b.hp > 0 && kiln(b)).map(|b| b.id).collect();
    play.kilns.retain(|id, _| all.contains(id));
    for id in all {
        let heat = play.kilns.entry(id).or_default();
        *heat = (*heat + if lit.contains(&id) { dt / LIGHTS } else { -dt / COOLS }).clamp(0.0, 1.0);
    }
}

fn settle((time, isle): (Res<Time>, Res<Isle>), mut session: ResMut<Session>) {
    let Some(relief) = &isle.relief else { return };
    let Some(play) = &mut session.bypass_change_detection().play else { return };
    if !play.paused {
        work(play, relief, (time.elapsed_secs(), time.delta_secs().min(0.1)));
    }
}

/// La fumée d'un four que l'on nourrit. Ceux qui salissent la terre ont déjà la leur : voir `gale`.
fn fume(
    mut commands: Commands,
    (time, session, isle): (Res<Time>, Res<Session>, Res<Isle>),
    (puffs, library): (Res<Puffs>, Res<Library>),
    mut crests: Local<HashMap<(Make, Biome, u8), Vec3>>,
    mut next: Local<HashMap<u32, (f32, u32)>>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return next.clear() };
    if play.paused {
        return;
    }
    let now = time.elapsed_secs();
    for (id, heat) in play.kilns.iter().filter(|k| *k.1 > 0.3) {
        let Some(b) = play.building(*id).filter(|b| b.make.marks(b.age) >= 0 && play.watches(b)) else { continue };
        let (when, k) = next.entry(*id).or_insert((now, *id * 97));
        if now < *when {
            continue;
        }
        *k = k.wrapping_add(1);
        *when = now + PUFF / heat * (0.7 + 0.6 * dice(*k));
        let look = (b.make, b.ground, b.age);
        let top = crests.entry(look).or_insert_with(|| crest(library.model(&shape(b.make, b.ground, b.age, 0))));
        let from = stand(relief, play, (b.x, b.z), b.turn).transform_point(*top);
        let push = vec3(0.5 * dice(*k * 3) - 0.1, 1.5 + 0.4 * dice(*k * 5), 0.3 * dice(*k * 7) - 0.15);
        puffs.one(&mut commands, Fluff::Trail, from, push, (0.3 + 0.2 * dice(*k * 11), 2.3));
    }
}

pub struct BenchPlugin;

impl Plugin for BenchPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, (settle.before(idle_away).before(Hand), fume));
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::works::GOODS;
    use sim::{Command, GameMap, MapSize, Order, Setup, Target};

    use super::*;
    use crate::units::seen;

    /// Un pas de la partie par image.
    const DT: f32 = 0.05;

    /// Un village au bronze, son atelier, et trois personnes que l'on y envoie.
    fn village(seed: &str, make: Make) -> (Play, Relief, u32, Vec<u32>) {
        let map = Arc::new(GameMap::generate(&Setup::new(seed, MapSize::Small, 2)));
        let relief = Relief::new(&map);
        let mut play = Play::new(map, 0, false);
        play.world.bots.clear();
        play.world.buildings.iter_mut().for_each(|b| b.age = 1);
        let hearth = play.world.buildings.iter().find(|b| b.owner == 0).unwrap().clone();
        // Autour du foyer, la première place où bâtir.
        let spots = (0..64).map(|k| {
            let way = Vec2::from_angle(k as f32 * 0.7) * (3.4 + (k / 9) as f32 * 0.6) * 1024.0;
            (hearth.x + way.x as i32, hearth.z + way.y as i32)
        });
        let shop = spots
            .into_iter()
            .find_map(|(x, z)| play.world.fits(0, make, x, z).is_ok().then(|| play.world.erect(0, make, (x, z), 90)));
        let crew: Vec<u32> =
            play.world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).take(3).collect();
        play.world.stock[0] = [300; GOODS];
        play.world.stock[0][Good::Brick as usize] = 0;
        (play, relief, shop.expect("pas de place pour l'atelier"), crew)
    }

    /// Chacun rejoint sa place devant l'atelier, sans traverser les murs ni sauter d'un endroit à l'autre, et l'on y
    /// voit trois gestes différents. Le four s'allume, puis s'éteint quand ils s'en vont.
    #[test]
    fn a_crew_spreads_before_its_shop() {
        for seed in ["ATELIER", "EAU2", "MARMOTTE"] {
            let (mut play, relief, shop, crew) = village(seed, Make::Factory);
            play.world.step(&[Order {
                player: 0,
                command: Command::Use { units: crew.clone(), on: Target::Building(shop), after: false },
            }]);
            let (mut last, mut gears, mut ahead, mut at_work) = (BTreeMap::new(), BTreeMap::new(), 0, 0);
            for n in 0..20 * 90 {
                play.skip(DT);
                work(&mut play, &relief, (n as f32 * DT, DT));
                let b = play.world.building(shop).unwrap().clone();
                let ((mid, wide), turn) = (walls(&play, &b), facing(b.turn));
                for id in &crew {
                    let u = play.world.unit(*id).unwrap();
                    let at = seen(&play, u);
                    let was = last.insert(*id, at).unwrap_or(at);
                    assert!(was.distance(at) < 0.25, "{seed} : il saute de {was} à {at}");
                    assert!(at.distance(mid) > wide - 0.02, "{seed} : dans le mur");
                    let Some(bench) = play.benches.get(id).filter(|b| b.on && !b.walks) else { continue };
                    at_work += 1;
                    ahead += u32::from((at - mid).dot(vec2(turn.sin(), turn.cos())) > 0.0);
                    gears.entry(bench.seat).or_insert(bench.gear);
                    // Un autre peut passer tout près, mais pas s'arrêter là.
                    let stays = |o: &&u32| *o != id && play.benches.get(o).is_some_and(|b| b.on && !b.walks);
                    let near = crew.iter().filter(stays).filter_map(|o| last.get(o)).any(|o| o.distance(at) < 0.3);
                    assert!(!near, "{seed} : deux personnes à la même place");
                }
            }
            assert!(at_work > 600, "{seed} : {at_work} images de travail");
            assert!(ahead * 10 > at_work * 9, "{seed} : {ahead} devant la façade, sur {at_work}");
            assert_eq!(gears.len(), 3, "{seed} : {gears:?}");
            assert!(gears[&0] != gears[&1]);
            assert!(play.kilns[&shop] > 0.5, "{seed} : four froid");
            play.world.step(&[Order { player: 0, command: Command::Stop { units: crew.clone() } }]);
            (0..20 * 30).for_each(|n| work(&mut play, &relief, (100.0 + n as f32 * DT, DT)));
            assert!(play.benches.is_empty() && play.kilns[&shop] == 0.0);
        }
    }

    /// Réserve pleine : personne ne fait semblant de travailler, et l'on passe le temps comme les autres.
    #[test]
    fn a_full_reserve_sends_them_to_rest() {
        let (mut play, relief, shop, crew) = village("ATELIER", Make::Factory);
        play.world.stock[0][Good::Brick as usize] = play.world.enough[0][Good::Brick as usize];
        play.world.step(&[Order {
            player: 0,
            command: Command::Use { units: crew.clone(), on: Target::Building(shop), after: false },
        }]);
        for n in 0..20 * 40 {
            play.skip(DT);
            work(&mut play, &relief, (n as f32 * DT, DT));
        }
        for id in &crew {
            let u = play.world.unit(*id).unwrap();
            assert!(waits(&play.world, u) && !play.benches.contains_key(id), "{:?}", u.task);
        }
        assert_eq!(play.kilns[&shop], 0.0);
    }
}
