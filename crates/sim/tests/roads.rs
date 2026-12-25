//! Les routes : elles se tracent seules, relient chaque bâtiment au foyer, changent d'époque avec lui, et les caravanes les
//! suivent.

use std::sync::Arc;

use sim::math::{around, length};
use sim::roads::End;
use sim::trails::MESH;
use sim::works::stock;
use sim::{
    Building, Command, Fog, GameMap, Good, Kind, Make, MapSize, Order, Rules, Save, Setup, Target, Task, Temper, Way, World,
};

/// Une île paisible, et un village fini autour du premier foyer.
fn village(age: u8, makes: &[Make]) -> World {
    let maps = (0..60).map(|k| GameMap::generate(&Setup::new(format!("ROUTE{k}"), MapSize::Small, 2)));
    let map = maps.into_iter().find(|m| m.temper == Temper::Calm).expect("une île paisible");
    let mut world = World::on(Arc::new(map), Rules { fog: Fog::Clear, ..Rules::default() });
    world.stock[0] = stock([(Good::Food, 2000), (Good::Wood, 2000), (Good::Stone, 2000), (Good::Tools, 500)]);
    rise(&mut world, age);
    for make in makes {
        raise(&mut world, *make, 3000);
    }
    world
}

fn rise(world: &mut World, age: u8) {
    world.buildings.iter_mut().filter(|b| b.owner == 0).for_each(|b| b.age = age);
}

fn hearth(world: &World) -> &Building {
    world.buildings.iter().find(|b| b.owner == 0 && b.make == Make::Hearth).unwrap()
}

/// Au moins aussi loin du foyer.
fn raise(world: &mut World, make: Make, away: i32) -> u32 {
    let (x, z) = (hearth(world).x, hearth(world).z);
    let mut spots = (0..20).flat_map(|ring| (0..24).map(move |a| around(x, z, (a * 7) % 24, away + ring * 500)));
    let at = spots.find(|&(x, z)| world.land.fits(make, x, z).is_ok()).expect("de la place");
    world.erect(0, make, at, 0)
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

fn street(world: &World, id: u32) -> Option<&Way> {
    world.roads.ways.iter().find(|w| w.from == id && w.end == End::Street)
}

const TOWN: [Make; 7] = [Make::Hut, Make::Store, Make::Hut, Make::Workshop, Make::Barracks, Make::Tower, Make::Market];

#[test]
fn the_stone_age_only_has_its_trails() {
    let mut world = village(0, &TOWN);
    wait(&mut world, 600);
    assert!(world.roads.ways.is_empty() && world.roads.version == 0);
}

#[test]
fn a_street_leads_to_every_door() {
    let mut world = village(1, &TOWN);
    wait(&mut world, 200);
    let mine: Vec<Building> = world.buildings.iter().filter(|b| b.owner == 0 && b.make != Make::Hearth).cloned().collect();
    let root = street(&world, mine[0].id).unwrap().path[0];
    for b in &mine {
        let way = street(&world, b.id).expect("sa rue");
        let last = *way.path.last().unwrap();
        assert!(way.path[0] == root && length(last.0 - b.x, last.1 - b.z) < b.make.plan().radius + 500, "du foyer à la porte");
        assert!(way.path.windows(2).all(|p| length(p[1].0 - p[0].0, p[1].1 - p[0].1) < 2 * MESH), "d'un seul tenant");
        let clear = |w: &Building, p: &(i32, i32)| length(p.0 - w.x, p.1 - w.z) > w.make.plan().radius;
        assert!(way.path.iter().all(|p| world.buildings.iter().all(|w| clear(w, p))), "elle ne traverse aucun mur");
        assert_eq!(world.trails.road(last.0, last.1), Some(1));
    }
    // Elles se rejoignent : la ville entière en a moins que si chacune partait seule.
    let all: Vec<_> = mine.iter().map(|b| street(&world, b.id).unwrap().path.clone()).collect();
    let mut legs: Vec<_> = all.iter().flat_map(|path| path.windows(2).map(|p| (p[0], p[1]))).collect();
    let alone = legs.len();
    legs.sort_unstable();
    legs.dedup();
    assert!(legs.len() < alone, "{} bouts pour {alone}", legs.len());
    // L'autre joueur en est encore à la pierre.
    assert!(world.roads.ways.iter().all(|w| w.owner == 0));
}

#[test]
fn each_age_lays_them_anew_and_straighter() {
    let mut world = village(1, &TOWN);
    let market = world.buildings.iter().find(|b| b.make == Make::Market).unwrap().id;
    let route = Some(sim::Route::to(Target::Post(0)));
    world.step(&[Order { player: 0, command: Command::Route { market, route } }]);
    wait(&mut world, 200);
    // Ce que la route commerciale a de tout droit, pour mille.
    let straight = |w: &World| {
        let path = &w.roads.ways.iter().find(|w| w.end == End::Post(0)).expect("sa route").path;
        let bend = |p: &[(i32, i32)]| length(p[0].0 + p[2].0 - 2 * p[1].0, p[0].1 + p[2].1 - 2 * p[1].1);
        path.windows(3).filter(|p| bend(p) < 16).count() * 1000 / path.len()
    };
    let first = straight(&world);
    rise(&mut world, 2);
    wait(&mut world, 12);
    // Le chantier part du foyer : la plus proche d'abord.
    let ages: Vec<u8> = world.roads.ways.iter().map(|w| w.age).collect();
    assert!(ages.contains(&1) && ages.contains(&2), "{ages:?}");
    rise(&mut world, 5);
    wait(&mut world, 200);
    assert!(world.roads.ways.iter().all(|w| w.age == 5) && world.roads.ways.len() == TOWN.len() + 1);
    assert!(straight(&world) > first + 100, "{first} puis {}", straight(&world));
}

#[test]
fn a_road_gives_way_to_a_wall_and_goes_with_its_building() {
    let mut world = village(2, &TOWN);
    let far = raise(&mut world, Make::Tower, 11_000);
    wait(&mut world, 200);
    let version = world.roads.version;
    wait(&mut world, 200);
    assert_eq!(world.roads.version, version, "rien ne change, rien ne bouge");
    // Un mur au milieu du chemin : la rue fait le tour.
    let path = street(&world, far).unwrap().path.clone();
    let hut = Make::Hut.plan().radius;
    let at =
        *path[2..path.len() - 2].iter().find(|p| world.land.fits(Make::Hut, p.0, p.1).is_ok()).expect("de quoi bâtir sur la rue");
    let id = world.erect(0, Make::Hut, at, 0);
    wait(&mut world, 200);
    let path = &street(&world, far).expect("on la retrace").path;
    assert!(!path.is_empty() && path.iter().all(|p| length(p.0 - at.0, p.1 - at.1) > hut), "elle contourne");
    assert!(street(&world, id).is_some());
    // Le bâtiment tombé, sa rue s'efface.
    world.buildings.iter_mut().find(|b| b.id == id).unwrap().hp = 0;
    wait(&mut world, 60);
    assert!(street(&world, id).is_none() && street(&world, far).is_some());
}

#[test]
fn caravans_keep_to_their_road_and_go_faster_on_it() {
    let mut world = village(3, &[Make::Store, Make::Market]);
    let market = world.buildings.last().unwrap().id;
    let to = Target::Post(0);
    world.step(&[Order { player: 0, command: Command::Route { market, route: Some(sim::Route::to(to)) } }]);
    if !world.units.iter().any(|u| u.kind == Kind::Caravan) {
        world.step(&[Order { player: 0, command: Command::Train { building: market, kind: Kind::Caravan } }]);
    }
    let (mut on, mut off, mut fast, mut slow) = (0, 0, 0, 0);
    for _ in 0..9000 {
        let before = world.units.iter().find(|u| u.market() == Some(market)).map(|u| (u.id, u.x, u.z));
        world.step(&[]);
        let Some((id, x, z)) = before else { continue };
        let Some(u) = world.unit(id).filter(|u| matches!(u.task, Task::Trade(..))) else { continue };
        let step = length(u.x - x, u.z - z);
        if step == 0 {
            continue;
        }
        if world.trails.road(x, z).is_some() && world.trails.road(u.x, u.z).is_some() {
            (on, fast) = (on + 1, fast.max(step));
        } else {
            (off, slow) = (off + 1, slow.max(step));
        }
    }
    let way = world.roads.ways.iter().find(|w| w.end == End::Post(0)).expect("sa route");
    let (last, post) = (way.path.last().unwrap(), &world.posts[0]);
    assert!(length(last.0 - post.x, last.1 - post.z) < 2 * MESH + sim::trade::POST_RADIUS, "jusqu'au comptoir");
    assert!(on > 8 * off && on > 1000, "{on} pas dessus, {off} à côté");
    assert!(off == 0 || fast > slow, "{fast} dessus, {slow} à côté");
}

#[test]
fn a_saved_game_keeps_its_roads() {
    let mut world = village(1, &TOWN);
    wait(&mut world, 200);
    rise(&mut world, 2);
    // En plein chantier.
    wait(&mut world, 10);
    let save: Save = serde_json::from_str(&serde_json::to_string(&world.save()).unwrap()).unwrap();
    let mut back = World::resume(world.map.clone(), save).expect("la même version la relit");
    assert!(back.roads.ways == world.roads.ways && back.hash() == world.hash());
    wait(&mut world, 300);
    wait(&mut back, 300);
    assert!(back.roads.ways == world.roads.ways && world.roads.ways.iter().all(|w| w.age == 2));
}
