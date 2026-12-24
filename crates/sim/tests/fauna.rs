//! Les bêtes : où elles vivent, comment elles fuient, ce que l'on en tire.

use sim::math::length;
use sim::{Beast, Command, Event, Fog, Good, Kind, MapSize, Mood, Order, Rules, Save, Setup, Species, Target, Task, World};

const HEX: i32 = 1024;

fn on(seed: &str, size: MapSize, players: u8, fog: Fog) -> World {
    let setup = Setup { rules: Rules { fog, ..Rules::default() }, ..Setup::new(seed, size, players) };
    World::new(&setup)
}

fn order(world: &mut World, command: Command) {
    world.step(&[Order { player: 0, command }]);
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

fn people(world: &World, kind: Kind) -> Vec<u32> {
    world.units.iter().filter(|u| u.owner == 0 && u.kind == kind).map(|u| u.id).collect()
}

fn hearth(world: &World) -> (i32, i32) {
    world.buildings.iter().find(|b| b.owner == 0).map(|b| (b.x, b.z)).unwrap()
}

/// La bête la plus proche du foyer, parmi celles-là.
fn nearest(world: &World, wanted: impl Fn(&Beast) -> bool) -> Option<u32> {
    let (x, z) = hearth(world);
    let all = world.fauna.beasts.iter().filter(|b| wanted(b));
    all.min_by_key(|b| length(b.x - x, b.z - z)).map(|b| b.id)
}

/// Pose quelqu'un à côté d'une bête.
fn beside(world: &mut World, unit: u32, beast: u32, far: i32) {
    let (x, z) = world.beast(beast).map(|b| (b.x, b.z)).unwrap();
    let spots = (0..24).map(|a| sim::math::around(x, z, a, far));
    let (x, z) = spots.into_iter().find(|&(x, z)| world.land.free(x, z)).expect("une place libre");
    let u = world.units.iter_mut().find(|u| u.id == unit).unwrap();
    (u.x, u.z, u.goal) = (x, z, None);
}

#[test]
fn every_island_is_alive() {
    let mut kinds = std::collections::BTreeMap::new();
    for k in 0..40 {
        for (size, players) in [(MapSize::Small, 2), (MapSize::Large, 4)] {
            let world = on(&format!("BETES{k}"), size, players, Fog::Clear);
            let beasts = &world.fauna.beasts;
            // Ni désert, ni ménagerie : à 44 bêtes sur une petite île, on ne voyait plus qu'elles.
            let most = if size == MapSize::Small { 32 } else { 85 };
            assert!((8..=most).contains(&beasts.len()), "BETES{k} : {} bêtes", beasts.len());
            for b in beasts {
                *kinds.entry(format!("{:?}", b.species)).or_insert(0) += 1;
                assert!(world.land.cell(b.x, b.z).is_some_and(|c| world.land.terrain.walkable(c)), "{b:?}");
            }
            // Chacun trouve une harde paisible à deux pas de chez soi.
            for h in &world.buildings {
                let calm = |b: &&Beast| !b.species.fierce() && length(b.x - h.x, b.z - h.z) < 18 * HEX;
                let meat: i32 = beasts.iter().filter(calm).map(|b| b.meat).sum();
                assert!(meat >= 40, "BETES{k}, joueur {} ({:?}) : {meat} de viande", h.owner, h.ground);
            }
        }
    }
    println!("{kinds:?}");
    assert_eq!(kinds.len(), Species::ALL.len(), "{kinds:?}");
}

#[test]
fn the_shy_run_and_the_fierce_charge() {
    let mut world = on("BETES1", MapSize::Large, 4, Fog::Clear);
    let hunter = people(&world, Kind::Hunter)[0];
    let hare = nearest(&world, |b| !b.species.fierce()).unwrap();
    beside(&mut world, hunter, hare, 1500);
    let was = world.beast(hare).map(|b| (b.x, b.z)).unwrap();
    wait(&mut world, 30);
    let b = world.beast(hare).unwrap();
    assert!(matches!(b.mood, Mood::Flee) && length(b.x - was.0, b.z - was.1) > 1500, "{b:?}");
    // Celle-là ne craint personne ; blessée, elle fonce, et elle fait mal.
    let boar = nearest(&world, |b| b.species.fierce()).expect("une bête dangereuse");
    beside(&mut world, hunter, boar, 2500);
    wait(&mut world, 20);
    assert!(matches!(world.beast(boar).unwrap().mood, Mood::Graze | Mood::Walk));
    order(&mut world, Command::Use { units: vec![hunter], on: Target::Beast(boar), after: false });
    let hp = world.unit(hunter).unwrap().hp;
    let mut charged = false;
    for _ in 0..400 {
        world.step(&[]);
        charged |= world.beast(boar).is_some_and(|b| b.mood == Mood::Charge(hunter));
    }
    assert!(charged && world.unit(hunter).is_none_or(|u| u.hp < hp));
}

/// Un chasseur abat une bête, la dépèce, la rapporte, et repart pour une autre.
#[test]
fn hunters_bring_meat_home() {
    let mut world = on("BETES2", MapSize::Small, 2, Fog::Full);
    let hunters = people(&world, Kind::Hunter);
    let prey = nearest(&world, |b| !b.species.fierce()).unwrap();
    beside(&mut world, hunters[0], prey, 4000);
    wait(&mut world, 5);
    let (food, start) = (world.stock[0][Good::Food as usize], world.tick);
    order(&mut world, Command::Use { units: hunters.clone(), on: Target::Beast(prey), after: false });
    assert!(hunters.iter().any(|&id| world.unit(id).unwrap().task == Task::Hunt(prey)));
    let (mut downed, mut gained, mut last) = (0, 0, food);
    while world.tick < start + 2400 {
        world.step(&[]);
        downed += world.events.iter().filter(|e| matches!(e, Event::Downed(_))).count();
        let now = world.stock[0][Good::Food as usize];
        gained += (now - last).max(0);
        last = now;
    }
    println!("{downed} bêtes, {gained} de nourriture en deux minutes à {}", hunters.len());
    assert!(downed >= 2 && gained >= 50, "{downed} bêtes, {gained} de nourriture");
}

/// La proie a beau courir ou sortir de leur vue, ils la suivent à la trace jusqu'au bout.
#[test]
fn hunters_do_not_give_up() {
    let mut late = Vec::new();
    for k in 0..12 {
        let mut world = on(&format!("BETES{k}"), MapSize::Large, 2, Fog::Full);
        world.step(&[]);
        let all = world.units.iter().enumerate().filter(|(_, u)| u.owner == 0 && u.kind == Kind::Hunter);
        let (at, hunters): (Vec<usize>, Vec<u32>) = all.map(|(k, u)| (k, u.id)).unzip();
        let Some(prey) = world.next_prey(at[0], false) else { continue };
        order(&mut world, Command::Use { units: hunters, on: Target::Beast(prey), after: false });
        while world.beast(prey).is_some_and(|b| !b.dead()) && world.tick < 900 {
            world.step(&[]);
        }
        late.extend(world.beast(prey).filter(|b| !b.dead()).map(|b| format!("BETES{k} : {b:?}")));
    }
    assert!(late.is_empty(), "{late:#?}");
}

/// Un colon ne court pas après, mais il sait dépecer ce qui est à terre.
#[test]
fn settlers_carry_what_hunters_fell() {
    let mut world = on("BETES2", MapSize::Small, 2, Fog::Clear);
    let (hunter, settler) = (people(&world, Kind::Hunter)[0], people(&world, Kind::Settler)[0]);
    let prey = nearest(&world, |b| !b.species.fierce()).unwrap();
    beside(&mut world, hunter, prey, 3500);
    order(&mut world, Command::Use { units: vec![hunter], on: Target::Beast(prey), after: false });
    while !world.beast(prey).unwrap().dead() {
        world.step(&[]);
        assert!(world.tick < 1200, "il ne l'attrape pas : {:?}", world.beast(prey));
    }
    order(&mut world, Command::Stop { units: vec![hunter] });
    order(&mut world, Command::Use { units: vec![settler], on: Target::Beast(prey), after: false });
    let gathered = |world: &World| world.tales[0].gathered;
    let before = gathered(&world);
    wait(&mut world, 1600);
    assert!(gathered(&world) > before, "{:?}", world.unit(settler).unwrap().task);
}

#[test]
fn herds_grow_back_but_not_at_once() {
    let mut world = on("BETES3", MapSize::Small, 2, Fog::Clear);
    let start = world.fauna.beasts.len();
    let kept: Vec<u32> = world.fauna.beasts.iter().step_by(2).map(|b| b.id).collect();
    world.fauna.beasts.retain(|b| kept.contains(&b.id));
    wait(&mut world, 1100);
    assert!(world.fauna.beasts.len() <= start / 2 + 1);
    wait(&mut world, 4000);
    let now = world.fauna.beasts.len();
    assert!(now > start * 3 / 4 && now <= start, "{start}, puis {now}");
}

#[test]
fn beasts_are_saved() {
    let mut world = on("BETES4", MapSize::Small, 2, Fog::Full);
    wait(&mut world, 700);
    let text = serde_json::to_string(&world.save()).unwrap();
    let mut again = World::resume(world.map.clone(), serde_json::from_str::<Save>(&text).unwrap()).unwrap();
    for _ in 0..600 {
        world.step(&[]);
        again.step(&[]);
    }
    assert_eq!(world.hash(), again.hash());
    // Une partie d'avant les bêtes en reçoit.
    let mut old: serde_json::Value = serde_json::from_str(&text).unwrap();
    old.as_object_mut().unwrap().remove("fauna");
    let old = World::resume(world.map.clone(), serde_json::from_value(old).unwrap()).unwrap();
    assert!(!old.fauna.beasts.is_empty());
}
