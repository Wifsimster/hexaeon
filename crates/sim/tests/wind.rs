//! Le vent : d'où il vient, ce qu'il porte, et ce que l'on en tire.

use std::sync::Arc;

use sim::math::{around, length};
use sim::season::{FAIR, WINTER};
use sim::terrain::Water;
use sim::works::GOODS;
use sim::{Biome, Event, Fog, GameMap, Make, MapSize, Rules, Setup, Soil, Temper, Twist, World};

const YEAR: u32 = FAIR + WINTER;

/// Une île paisible, sans gardien ni neige qui n'ont rien à faire ici, et sans vent si on le demande.
fn island(seed: &str, wind: bool) -> World {
    let maps = (0..60).map(|k| GameMap::generate(&Setup::new(format!("{seed}{k}"), MapSize::Small, 2)));
    let map = maps.into_iter().find(|m| m.temper == Temper::Calm).expect("une île paisible");
    let cuts = [Twist::Guardian].into_iter().chain((!wind).then_some(Twist::Wind)).collect();
    World::on(Arc::new(map), Rules { fog: Fog::Clear, cuts, ..Rules::default() })
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

/// L'angle entre deux vents, en degrés.
fn apart(a: (i32, i32), b: (i32, i32)) -> f64 {
    let dot = f64::from(a.0 * b.0 + a.1 * b.1) / f64::from(length(a.0, a.1) * length(b.0, b.1));
    dot.clamp(-1.0, 1.0).acos().to_degrees()
}

/// Rien que ce bâtiment-là, à ce joueur dont le foyer est loin, au milieu de la plus grande plaine de l'île.
fn alone(world: &mut World, (make, age): (Make, u8)) -> (i32, i32) {
    let grid = &world.land.terrain.grid;
    let open = |c: usize| grid.within(c, 9).iter().filter(|&&j| world.land.terrain.water[j] == Water::Land).count();
    let far = |c: usize| world.map.starts.iter().all(|&s| grid.distance(s, c) > 13);
    let fits = |c: &usize| far(*c) && world.fits(0, make, grid.center(*c).0, grid.center(*c).1).is_ok();
    let cell = (0..grid.len()).filter(fits).max_by_key(|&c| (open(c), c)).expect("une plaine");
    let at = grid.center(cell);
    world.buildings.retain(|b| b.make == Make::Hearth);
    world.units.clear();
    world.erect(0, make, at, 0);
    world.buildings.iter_mut().for_each(|b| b.age = age);
    at
}

#[test]
fn it_blows_from_one_side_and_turns_with_the_seasons() {
    let mut winters = Vec::new();
    for k in 0..12 {
        let mut world = island(&format!("VENT{k}-"), true);
        let (usual, bitter) = (world.usual().unwrap(), world.bitter().unwrap());
        let mut last = world.wind().unwrap();
        for tick in (0..2 * YEAR).step_by(20) {
            world.tick = tick;
            let now = world.wind().unwrap();
            assert!((length(now.0, now.1) - 1024).abs() < 12);
            // Il tourne, sans jamais sauter.
            assert!(apart(last, now) < 12.0, "{last:?} puis {now:?} au pas {tick}");
            last = now;
            // Une fois établi, la belle saison le garde du même côté.
            if tick < 600 || tick % YEAR < FAIR && tick % YEAR % (FAIR / 3) >= 600 {
                assert!(apart(now, usual) < 22.0, "{now:?} et {usual:?}");
            }
            if tick % YEAR >= FAIR + 600 {
                assert!(apart(now, bitter) < 1.0);
            }
        }
        winters.push(apart(usual, bitter));
        assert_eq!(island(&format!("VENT{k}-"), true).usual(), Some(usual));
    }
    assert!(winters.iter().all(|a| *a > 110.0), "{winters:?}");
    assert!(island("VENT0-", false).wind().is_none());
}

/// Ce que l'usine a sali, sous le vent et contre lui.
fn sooted(wind: bool) -> (usize, usize) {
    let mut world = island("PANACHE", wind);
    let (x, z) = alone(&mut world, (Make::Factory, 3));
    let to = island("PANACHE", true).usual().unwrap();
    wait(&mut world, FAIR);
    let grid = &world.land.terrain.grid;
    let dirty = (0..grid.len()).filter(|&c| Soil::of(world.soil_in(c)) == Soil::Sooted);
    let side = |c: usize| (grid.center(c).0 - x) * (to.0 / 8) + (grid.center(c).1 - z) * (to.1 / 8);
    let (down, up): (Vec<i32>, _) = dirty.map(side).filter(|s| *s != 0).partition(|s| *s > 0);
    (down.len(), up.len())
}

#[test]
fn smoke_soils_what_lies_downwind() {
    let ((down, up), (left, right)) = (sooted(true), sooted(false));
    assert!(down > 4 * up.max(1), "{down} cases sous le vent, {up} contre lui");
    assert!(left.abs_diff(right) < left.max(right) / 3, "sans vent, tout autour : {left} et {right}");
    // On ne salit pas plus de terre : on la salit ailleurs.
    let (with, without) = (down + up, left + right);
    assert!(with * 100 < without * 135 && with * 100 > without * 75, "{with} cases, contre {without}");
}

#[test]
fn one_answers_for_the_smoke_the_wind_took_away() {
    let mut world = island("PANACHE", true);
    let (x, z) = alone(&mut world, (Make::Factory, 3));
    let (wx, wz) = world.usual().unwrap();
    let at = |far: i32| (x + wx * far, z + wz * far);
    let (down, up) = (at(7), at(-7));
    // Chez l'autre, sous le vent : on sait avant de bâtir ce que l'on y fera, et de combien.
    assert!(world.plume(0, (Make::Factory, x, z), down) < 0 && world.plume(0, (Make::Factory, x, z), up) == 0);
    wait(&mut world, FAIR);
    assert_eq!((Soil::of(world.soil(down.0, down.1)), Soil::of(world.soil(up.0, up.1))), (Soil::Sooted, Soil::Wild));
    let (soot, all) = (world.soot(), |w: &World| w.soot().iter().sum::<i32>());
    assert!(soot[0] > 10 && soot[1] == 0, "{soot:?}");
    // Le vent d'hiver souffle ailleurs : ce que l'été a sali reste à qui l'a sali.
    world.tick = FAIR + 800;
    let dirty = (0..world.land.terrain.grid.len()).filter(|&c| Soil::of(world.soil_in(c)) == Soil::Sooted).count();
    assert!(all(&world) as usize * 10 >= dirty * 8, "{} sur {dirty}", all(&world));
}

/// Deux maisons de part et d'autre d'une troisième, qui brûle. Ce qu'il leur reste, en centièmes, sous le vent puis contre lui.
fn beside_a_fire(wind: bool, (from, long): (u32, u32)) -> (i32, i32) {
    let mut world = island("FLAMME", wind);
    let (x, z) = alone(&mut world, (Make::Hut, 1));
    let (wx, wz) = island("FLAMME", true).usual().unwrap();
    for far in [3, -3] {
        world.erect(0, Make::Hut, (x + wx * far, z + wz * far), 0);
    }
    world.tick = from;
    let first = world.buildings.len() - 3;
    world.buildings[first].hp = world.buildings[first].full() / 4;
    let mut hurt = 0;
    for _ in 0..long {
        world.step(&[]);
        hurt += world.events.iter().filter(|e| matches!(e, Event::Hurt { by: None, .. })).count();
    }
    assert!(hurt < 60, "il ne brûle pas sans fin : {hurt}");
    let left = |k: usize| world.buildings[k].hp * 100 / world.buildings[k].full();
    (left(first + 1), left(first + 2))
}

#[test]
fn a_fire_reaches_the_next_roof_and_stops_there() {
    // Sous le vent, elle prend feu, mais tient à moitié ; de l'autre côté, rien.
    assert_eq!(beside_a_fire(true, (2700, 3000)), (50, 100));
    assert_eq!(beside_a_fire(false, (2700, 3000)), (100, 100));
    // La neige l'arrête.
    assert_eq!(beside_a_fire(true, (FAIR + 5, WINTER - 100)), (100, 100));
}

#[test]
fn a_mill_likes_a_height_in_the_wind() {
    let (mut windy, mut land) = (0, 0);
    for k in 0..10 {
        let world = island(&format!("MOULIN{k}-"), true);
        let t = &world.land.terrain;
        for c in (0..t.grid.len()).filter(|&c| t.walkable(c) && t.water[c] == Water::Land) {
            let (x, z) = t.grid.center(c);
            land += 1;
            windy += i32::from(world.windy(x, z));
            // Seul un moulin y gagne, et seulement s'il y a du vent.
            assert_eq!(world.brisk(Biome::Meadow, 2, (x, z)) > 0, world.windy(x, z));
            assert_eq!(world.brisk(Biome::Meadow, 1, (x, z)) + world.brisk(Biome::Forest, 2, (x, z)), 0);
        }
        let still = island(&format!("MOULIN{k}-"), false);
        assert!((0..t.grid.len()).all(|c| !still.windy(t.grid.center(c).0, t.grid.center(c).1)));
    }
    let share = windy * 100 / land;
    assert!((8..=40).contains(&share), "{share} % de l'île en plein vent");
}

#[test]
fn a_sail_runs_before_the_wind() {
    // Le même port, sur plusieurs îles : on regarde combien de temps il met à gagner le large, puis à en revenir.
    let mut told = 0;
    for k in 0..14 {
        let times = |wind: bool| {
            let mut world = island(&format!("VOILE{k}-"), wind);
            let home = (world.buildings[0].x, world.buildings[0].z);
            let spots = (0..14_000).step_by(300).flat_map(|r| (0..24).map(move |a| around(home.0, home.1, a, r)));
            let (x, z) =
                spots.into_iter().find(|&(x, z)| world.fits(0, Make::Market, x, z).is_ok() && world.lane(x, z).is_some())?;
            world.erect(0, Make::Market, (x, z), 0);
            let port = world.buildings.len() - 1;
            let mut spent = [0u32, 0];
            world.stock[0] = [900; GOODS];
            for _ in 0..4000 {
                world.step(&[]);
                match world.buildings[port].harbor.as_ref()?.leg {
                    sim::sea::Leg::Out => spent[0] += 1,
                    sim::sea::Leg::Back => spent[1] += 1,
                    sim::sea::Leg::Landing if spent[1] > 0 => return Some(spent),
                    _ => {}
                }
            }
            None
        };
        let Some((with, without)) = times(true).zip(times(false)) else { continue };
        assert!(without[0].abs_diff(without[1]) < 3, "sans vent, l'aller vaut le retour : {without:?}");
        // Ce que l'on gagne d'un côté se perd de l'autre, à peu de chose près.
        let (all, usual) = (with[0] + with[1], without[0] + without[1]);
        assert!(all * 100 < usual * 112 && all * 100 > usual * 88, "{all} pas, contre {usual}");
        told += i32::from(with[0].abs_diff(with[1]) * 5 > usual);
    }
    assert!(told >= 2, "le vent ne se sent que sur {told} îles");
}
