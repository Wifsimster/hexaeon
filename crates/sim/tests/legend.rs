//! Les légendes : ce qu'il faut avoir fait, ce que l'on y gagne, et la statue.

use sim::grid::HEX;
use sim::legend::{AIM, BATTLES, BEASTS, CHEER, EYES, NEAR, PLINTH, STEP};
use sim::math::{around, length};
use sim::{Biome, Command, Event, Fame, Fog, GameMap, Hire, Kind, Make, MapSize, Order, Rules, Save, Setup, Target, Task, World};

/// Le temps qu'une bataille met à finir, et un peu plus.
const HUSH: usize = 440;

fn world(seed: &str, fog: Fog) -> World {
    let setup = Setup::new(seed, MapSize::Small, 2);
    World::new(&Setup { rules: Rules { fog, ..setup.rules }, ..setup })
}

fn wait(world: &mut World, ticks: usize) {
    (0..ticks).for_each(|_| world.step(&[]));
}

/// Quelqu'un de ce joueur, près de son foyer.
fn enlist(world: &mut World, owner: u8, kind: Kind, turn: i32) -> u32 {
    let home = world.buildings.iter().find(|b| b.owner == owner && b.make == Make::Hearth).unwrap();
    let at = (4..12).map(|r| around(home.x, home.z, turn, r * HEX)).find(|&(x, z)| world.land.free(x, z)).unwrap();
    world.enlist(owner, (kind, Biome::Meadow, 0), at)
}

fn unit(world: &mut World, id: u32) -> &mut sim::Unit {
    world.units.iter_mut().find(|u| u.id == id).unwrap()
}

/// Un mur ennemi que personne n'abattra, à portée de pas du premier foyer.
fn wall(world: &mut World) -> u32 {
    let (x, z) = (world.buildings[0].x, world.buildings[0].z);
    let spots = (5..14).flat_map(|r| (0..24).map(move |a| around(x, z, a, r * HEX)));
    let at = spots.into_iter().find(|&(x, z)| world.fits(0, Make::Hut, x, z).is_ok()).expect("une place");
    let id = world.erect(1, Make::Hut, at, 0);
    world.buildings.iter_mut().find(|b| b.id == id).unwrap().hp = i32::MAX / 2;
    id
}

/// Une vraie bataille, dont il sort vivant.
fn battle(world: &mut World, id: u32, on: u32, ticks: usize) {
    unit(world, id).task = Task::Attack(Target::Building(on));
    wait(world, ticks);
    let u = unit(world, id);
    (u.task, u.foe) = (Task::Hold, None);
    wait(world, HUSH);
}

fn famed(world: &World) -> Vec<(u32, Fame)> {
    world.legends.iter().filter(|l| l.lives()).map(|l| (l.id, l.fame)).collect()
}

#[test]
fn three_real_battles_make_a_name() {
    let mut world = world("LEGENDE", Fog::Clear);
    let wall = wall(&mut world);
    let id = enlist(&mut world, 0, Kind::Warrior, 3);
    // Une escarmouche ne compte pas.
    battle(&mut world, id, wall, 200);
    let before = (unit(&mut world, id).deeds.battles, unit(&mut world, id).full());
    for n in 1..=BATTLES {
        assert!(world.legends.is_empty(), "déjà à {n}");
        battle(&mut world, id, wall, 1500);
        assert_eq!(unit(&mut world, id).deeds.battles, before.0 + n);
    }
    wait(&mut world, 20);
    assert_eq!(famed(&world), [(id, Fame::Battle)]);
    let u = unit(&mut world, id);
    assert!(u.full() == before.1 * 3 / 2 && u.hp == u.full());
    // Les siens se battent mieux autour de lui, et pas plus loin.
    let mate = enlist(&mut world, 0, Kind::Warrior, 3);
    let (x, z) = (unit(&mut world, id).x, unit(&mut world, id).z);
    let strong = |world: &mut World, far: i32| {
        (unit(world, mate).x, unit(world, mate).z) = (x + far, z);
        let u = world.unit(mate).unwrap();
        world.might(u) * 100 / u.damage()
    };
    assert!(strong(&mut world, NEAR / 2) - strong(&mut world, NEAR + 1) >= CHEER - 5);
}

#[test]
fn neither_machines_nor_hirelings_make_a_name() {
    let mut world = world("LEGENDE", Fog::Clear);
    let wall = wall(&mut world);
    let all = [Kind::Engine, Kind::Warrior].map(|kind| enlist(&mut world, 0, kind, 3));
    unit(&mut world, all[1]).hire = Some(Hire { post: 0, until: u32::MAX });
    for id in all {
        battle(&mut world, id, wall, 1500);
        assert_eq!(world.unit(id).unwrap().deeds.battles, 0);
    }
}

#[test]
fn ten_beasts_make_a_name() {
    let mut world = world("CHASSE", Fog::Clear);
    let id = enlist(&mut world, 0, Kind::Hunter, 3);
    let far = {
        let u = world.unit(id).unwrap();
        world.reach(u)
    };
    let mut downed = 0;
    for _ in 0..60_000 {
        if world.unit(id).unwrap().task == Task::Idle {
            let prey = world.fauna.beasts.iter().find(|b| !b.dead()).expect("une bête").id;
            unit(&mut world, id).task = Task::Hunt(prey);
        }
        // Les bêtes de cet essai tombent du premier coup, et ne mordent pas.
        world.fauna.beasts.iter_mut().filter(|b| !b.dead()).for_each(|b| b.hp = 1);
        let u = unit(&mut world, id);
        u.hp = u.full();
        world.step(&[]);
        downed += world.events.iter().filter(|e| matches!(e, Event::Downed(_))).count();
        if !world.legends.is_empty() {
            break;
        }
    }
    assert_eq!((famed(&world), downed), (vec![(id, Fame::Hunt)], usize::from(BEASTS)));
    let u = world.unit(id).unwrap();
    assert_eq!(world.reach(u), far * (100 + AIM) / 100);
}

#[test]
fn seeing_half_the_island_makes_a_name() {
    let mut world = world("BROUILLARD", Fog::Full);
    let id = enlist(&mut world, 0, Kind::Hunter, 3);
    let (view, pace) = {
        let u = world.unit(id).unwrap();
        (u.view(), world.stride(u))
    };
    world.step(&[Order { player: 0, command: Command::Scout { units: vec![id], after: false } }]);
    let mut told = None;
    for _ in 0..30_000 {
        world.step(&[]);
        if let Some(e) = world.events.iter().find(|e| matches!(e, Event::Famed(_))) {
            told = Some(e.clone());
            break;
        }
    }
    assert_eq!(told, Some(Event::Famed(id)));
    assert_eq!(famed(&world), [(id, Fame::Trail)]);
    let u = world.unit(id).unwrap();
    assert_eq!((u.view(), world.stride(u)), (view * (100 + EYES) / 100, (pace * (100 + STEP) + 50) / 100));
}

#[test]
fn one_of_each_kind_and_not_again_too_soon() {
    let mut world = world("LEGENDE", Fog::Clear);
    let all = [3, 5, 7].map(|turn| enlist(&mut world, 0, Kind::Warrior, turn));
    all.into_iter().for_each(|id| unit(&mut world, id).deeds.battles = BATTLES);
    unit(&mut world, all[1]).deeds.battles += 1;
    wait(&mut world, 20);
    // Celui qui en a vu le plus, et lui seul.
    assert_eq!(famed(&world), [(all[1], Fame::Battle)]);
    unit(&mut world, all[1]).hp = 0;
    wait(&mut world, 5000);
    assert!(famed(&world).is_empty());
    wait(&mut world, 1100);
    assert_eq!(famed(&world), [(all[0], Fame::Battle)]);
    assert_ne!(world.legends[0].name, world.legends[1].name);
}

#[test]
fn a_statue_stands_where_everyone_passes_by() {
    for k in 0..20 {
        let mut world = world(&format!("STATUE{k}"), Fog::Clear);
        let id = enlist(&mut world, 1, Kind::Hunter, 3);
        unit(&mut world, id).deeds.beasts = BEASTS;
        wait(&mut world, 20);
        unit(&mut world, id).hp = 0;
        world.step(&[]);
        assert!(world.events.contains(&Event::Mourned(0)));
        let s = world.legends[0].statue.expect("une statue");
        let home = world.buildings.iter().find(|b| b.owner == 1).unwrap();
        assert!(length(home.x - s.x, home.z - s.z) < 10 * HEX);
        // On en fait le tour, on ne bâtit pas dessus, et l'on passe encore partout.
        assert!(!world.land.free(s.x, s.z) && world.land.stands(Make::Hut, s.x + PLINTH, s.z).is_err());
        let region = |p: usize| world.land.region(world.buildings[p].x, world.buildings[p].z);
        assert_eq!(region(0), region(1));
    }
}

#[test]
fn a_saved_game_keeps_its_legends() {
    let map = std::sync::Arc::new(GameMap::generate(&Setup::new("LEGENDE", MapSize::Small, 2)));
    let mut world = World::on(map.clone(), Rules::default());
    let all = [enlist(&mut world, 0, Kind::Warrior, 3), enlist(&mut world, 0, Kind::Hunter, 5)];
    unit(&mut world, all[0]).deeds.battles = BATTLES;
    unit(&mut world, all[1]).deeds.beasts = BEASTS;
    wait(&mut world, 20);
    unit(&mut world, all[0]).hp = 0;
    wait(&mut world, 30);
    let text = serde_json::to_string(&world.save()).unwrap();
    let mut again = World::resume(map, serde_json::from_str::<Save>(&text).unwrap()).expect("la même île");
    assert_eq!((again.hash(), &again.legends), (world.hash(), &world.legends));
    let s = world.legends[0].statue.unwrap();
    assert!(!again.land.free(s.x, s.z));
    for _ in 0..400 {
        world.step(&[]);
        again.step(&[]);
    }
    assert_eq!(again.hash(), world.hash());
}
