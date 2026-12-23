//! Le brouillard de guerre : ce que l'on voit, ce que l'on a vu, et ce que l'on croit encore debout.

use sim::math::length;
use sim::{Command, Fog, Kind, Make, MapSize, No, Order, Rules, Setup, Target, Task, Walk, World};

fn world(fog: Fog) -> World {
    let rules = Rules { fog, ..Rules::default() };
    let mut world = World::new(&Setup { seed: "BRUME".into(), size: MapSize::Small, players: 2, rules });
    world.stock = vec![[5000; 6]; 2];
    world
}

fn order(world: &mut World, player: u8, command: Command) {
    world.step(&[Order { player, command }]);
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

fn hearth(world: &World, player: u8) -> (i32, i32) {
    let b = world.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth).unwrap();
    (b.x, b.z)
}

fn one(world: &World, player: u8, kind: Kind) -> u32 {
    world.units.iter().find(|u| u.owner == player && u.kind == kind).unwrap().id
}

/// Un endroit où se tenir, au moins à cette distance de ce point.
fn stand(world: &World, (x, z): (i32, i32), from: i32) -> (i32, i32) {
    let around = (0..6).flat_map(|ring| (0..24).map(move |a| sim::math::around(x, z, a, from + ring * 200)));
    around.into_iter().find(|&(x, z)| world.land.free(x, z)).expect("un endroit libre")
}

/// Pose quelqu'un là, sans l'y faire marcher.
fn drop_at(world: &mut World, id: u32, (x, z): (i32, i32)) {
    let u = world.units.iter_mut().find(|u| u.id == id).unwrap();
    (u.x, u.z, u.goal, u.task) = (x, z, None, Task::Idle);
    wait(world, 5);
}

/// Une hutte de l'autre joueur, un peu à l'écart de son foyer.
fn hut(world: &mut World) -> (u32, i32, i32) {
    let at = hearth(world, 1);
    let spots = (0..12).flat_map(|ring| (0..24).map(move |a| sim::math::around(at.0, at.1, a, 6000 + ring * 400)));
    let (x, z) = spots.into_iter().find(|&(x, z)| world.can_place(1, Make::Hut, x, z).is_ok()).expect("de la place");
    let units = vec![one(world, 1, Kind::Settler)];
    order(world, 1, Command::Build { units, make: Make::Hut, x, z, turn: 0, after: false });
    let id = world.buildings.last().unwrap().id;
    (id, x, z)
}

#[test]
fn an_island_is_discovered_on_foot() {
    let mut world = world(Fog::Full);
    let (home, away) = (hearth(&world, 0), hearth(&world, 1));
    assert!(world.sees(0, home.0, home.1) && !world.sees(1, home.0, home.1));
    assert!(!world.sees(0, away.0, away.1) && !world.explored(0, away.0, away.1));
    let scout = one(&world, 0, Kind::Hunter);
    let was = world.unit(scout).map(|u| (u.x, u.z)).unwrap();
    let there = stand(&world, away, 8000);
    drop_at(&mut world, scout, there);
    assert!(world.sees(0, away.0, away.1), "un chasseur voit plus loin que ne tire un foyer");
    drop_at(&mut world, scout, was);
    assert!(!world.sees(0, away.0, away.1) && world.explored(0, away.0, away.1), "parti, on se rappelle le terrain");
}

#[test]
fn nobody_builds_on_the_unknown() {
    let mut world = world(Fog::Full);
    let away = hearth(&world, 1);
    let near = |world: &World, no: Result<(), No>| {
        let spots = (0..16).flat_map(|ring| (0..24).map(move |a| sim::math::around(away.0, away.1, a, 3000 + ring * 300)));
        spots.into_iter().find(|&(x, z)| world.land.fits(Make::Hut, x, z).is_ok() && world.can_place(0, Make::Hut, x, z) == no)
    };
    let (x, z) = near(&world, Err(No::Unknown)).expect("une place que l'on ne connaît pas");
    let (units, before) = (vec![one(&world, 0, Kind::Settler)], world.buildings.len());
    let build = Command::Build { units, make: Make::Hut, x, z, turn: 0, after: false };
    order(&mut world, 0, build.clone());
    assert_eq!(world.buildings.len(), before);
    let there = stand(&world, (x, z), 1500);
    let scout = one(&world, 0, Kind::Hunter);
    drop_at(&mut world, scout, there);
    order(&mut world, 0, build);
    assert_eq!(world.buildings.len(), before + 1);
}

#[test]
fn what_was_seen_is_remembered_until_seen_gone() {
    let mut world = world(Fog::Full);
    let (id, x, z) = hut(&mut world);
    wait(&mut world, 5);
    assert_eq!(world.recall(0, id), None);
    let scout = one(&world, 0, Kind::Hunter);
    let was = world.unit(scout).map(|u| (u.x, u.z)).unwrap();
    let there = stand(&world, (x, z), 7500);
    drop_at(&mut world, scout, there);
    let seen = world.recall(0, id).expect("il est sous nos yeux").built;
    drop_at(&mut world, scout, was);
    wait(&mut world, 200);
    assert_eq!(world.recall(0, id).map(|b| b.built), Some(seen), "de loin, on ne voit pas le chantier avancer");
    assert!(world.building(id).unwrap().built > seen);
    // Il disparaît sans que l'on n'en sache rien.
    order(&mut world, 1, Command::Raze { building: id });
    wait(&mut world, 5);
    assert!(world.building(id).is_none() && world.recall(0, id).is_some());
    // L'attaquer, c'est aller voir, et comprendre.
    let shot = Command::Use { units: vec![scout], on: Target::Building(id), after: false };
    order(&mut world, 0, shot);
    assert!(matches!(world.unit(scout).unwrap().task, Task::March(p) if length(p.x - x, p.z - z) < 3000));
    drop_at(&mut world, scout, there);
    assert_eq!(world.recall(0, id), None);
}

#[test]
fn prey_out_of_sight_is_sought_where_it_was() {
    let mut world = world(Fog::Full);
    let (scout, prey) = (one(&world, 0, Kind::Hunter), one(&world, 1, Kind::Settler));
    let home = hearth(&world, 0);
    let there = stand(&world, home, 7000);
    drop_at(&mut world, prey, there);
    order(&mut world, 0, Command::Use { units: vec![scout], on: Target::Unit(prey), after: false });
    assert_eq!(world.unit(scout).unwrap().task, Task::Attack(Target::Unit(prey)));
    let far = stand(&world, hearth(&world, 1), 2500);
    drop_at(&mut world, prey, far);
    let task = world.unit(scout).unwrap().task;
    assert!(!matches!(task, Task::Attack(_)), "{task:?}");
}

#[test]
fn the_fog_can_be_thinned() {
    let charted = world(Fog::Charted);
    let away = hearth(&charted, 1);
    assert!(charted.explored(0, away.0, away.1) && !charted.sees(0, away.0, away.1));
    assert!(charted.recalls(0).is_empty(), "le relief est connu, pas les adversaires");
    let clear = world(Fog::Clear);
    assert!(clear.sees(0, away.0, away.1));
}

/// Marcher vers l'inconnu reste permis : c'est ainsi qu'on le découvre.
#[test]
fn one_can_walk_into_the_unknown() {
    let mut world = world(Fog::Full);
    let (x, z) = hearth(&world, 1);
    let units = vec![one(&world, 0, Kind::Hunter)];
    order(&mut world, 0, Command::Move { units: units.clone(), x, z, how: Walk::Go, after: false });
    assert!(world.unit(units[0]).unwrap().goal.is_some());
}
