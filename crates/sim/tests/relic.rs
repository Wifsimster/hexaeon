//! Les vestiges : un village d'une partie se retrouve en ruines dans une autre, on le fouille, et l'on y apprend.

use std::sync::Arc;

use sim::math::length;
use sim::trade::POST_RADIUS;
use sim::{
    Biome, Bot, Command, Event, GameMap, Good, Kind, Level, Make, MapSize, Order, Relic, Rules, Save, Setup, Target, Task, World,
};

/// Une partie entre ordinateurs, et ce que laisserait le premier.
fn past(seed: &str, ticks: u32) -> (World, Option<Relic>) {
    let rules = Rules { fast: true, ..Rules::default() };
    let mut world = World::new(&Setup { rules, ..Setup::new(seed, MapSize::Small, 2) });
    world.bots = (0..2).map(|p| Bot::new(p, Level::Hard)).collect();
    (0..ticks).for_each(|_| world.step(&[]));
    let relic = world.relic(0);
    (world, relic)
}

fn heirs(seed: &str, size: MapSize, relics: Vec<Relic>) -> World {
    World::new(&Setup { relics, ..Setup::new(seed, size, 2) })
}

#[test]
fn a_village_is_remembered_by_its_hearth_and_one_of_each_kind() {
    let (young, nothing) = past("ILE1", 20);
    assert!(young.buildings.len() < 4 && nothing.is_none(), "trois huttes ne laissent rien");
    let (world, relic) = past("ILE1", 11_000);
    let relic = relic.expect("un village de neuf minutes");
    assert!(relic.valid() && relic.seed == "ILE1" && relic.home == world.map.home(0), "{relic:?}");
    assert_eq!((relic.age, relic.stones[0].make), (world.age(0), Make::Hearth));
    assert!(relic.stones.len() >= 5 && relic.stones.iter().all(|s| s.make != Make::Field), "{relic:?}");
    let mut kinds: Vec<Make> = relic.stones.iter().map(|s| s.make).collect();
    kinds.sort_unstable_by_key(|m| *m as u8);
    kinds.dedup();
    assert!(kinds.len() + 1 >= relic.stones.len(), "un de chaque sorte d'abord : {relic:?}");
    assert!(relic.known > 0 && relic.weight() > Relic::lost("X", 0).weight());
}

/// Partout, il y a de la place pour elles, à l'écart des gens et sans fermer un passage.
#[test]
fn ruins_find_their_place_on_every_island() {
    let old = past("ILE1", 11_000).1.unwrap();
    let mut close = Vec::new();
    for k in 0..36 {
        let size = MapSize::ALL[k % 3];
        let relics: Vec<Relic> =
            (0..size.max_players() as usize - 1).map(|r| Relic::lost("X", k + r)).chain([old.clone()]).collect();
        let seed = format!("ILE{k}");
        let bare = heirs(&seed, size, vec![]);
        let world = heirs(&seed, size, relics.clone());
        assert_eq!(world.map.hash(), bare.map.hash(), "l'île ne change pas");
        assert_eq!(world.ruins.len(), relics.len(), "{seed}");
        for ruin in &world.ruins {
            let relic = &relics[ruin.relic as usize];
            assert!(ruin.stones.len() >= relic.stones.len().min(4), "{seed} : {} sur {}", ruin.stones.len(), relic.stones.len());
            assert_eq!(ruin.left, relic.hoard());
            for (n, s) in ruin.stones.iter().enumerate() {
                let far = |x: i32, z: i32| length(s.x - x, s.z - z) - s.radius();
                assert!(world.posts.iter().all(|p| far(p.x, p.z) > POST_RADIUS), "{seed} : sur un comptoir");
                assert!(world.buildings.iter().all(|b| far(b.x, b.z) > 7 * sim::grid::HEX), "{seed} : chez quelqu'un");
                assert!(ruin.stones[..n].iter().all(|o| far(o.x, o.z) > o.radius()), "{seed} : l'un sur l'autre");
            }
            // Chacune est plus près de l'un, et à peu près aussi loin de lui que les autres du leur.
            let cell = world.map.terrain.grid.cell_at(ruin.x, ruin.z).unwrap();
            let far = |p: usize| world.map.terrain.flow_to(&[world.map.door(p).unwrap()])[cell];
            close.push((far(ruin.relic as usize % 2) <= far(1 - ruin.relic as usize % 2) + 10) as u32);
        }
        // On va toujours d'un foyer à l'autre.
        assert!(world.map.starts.iter().all(|&s| {
            let (x, z) = world.map.terrain.grid.center(s);
            world.land.region(x, z).is_some() && world.land.region(x, z) == world.land.region(world.posts[0].x, world.posts[0].z)
        }));
    }
    assert!(close.iter().all(|c| *c == 1), "chacune est du côté de qui l'apporte");
}

/// Des colons fouillent jusqu'au bout.
fn dug(relic: Relic) -> (World, Vec<Event>, i32, u32) {
    let mut world = heirs("ILE3", MapSize::Small, vec![relic]);
    let site = world.ruins[0].clone();
    // On y est déjà allé.
    let crew: Vec<u32> = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    let on = Target::Ruin(0);
    let dig = Order { player: 0, command: Command::Use { units: crew.clone(), on, after: false } };
    world.step(std::slice::from_ref(&dig));
    assert!(crew.iter().all(|id| !matches!(world.unit(*id).unwrap().task, Task::Dig(_))), "on ne fouille pas ce que l'on ignore");
    for _ in 0..3000 {
        world.step(&[]);
        if world.explored(0, site.x, site.z) {
            break;
        }
    }
    world.step(&[dig]);
    assert!(crew.iter().all(|id| world.unit(*id).unwrap().task == Task::Dig(0)));
    let (start, mut events) = (world.tick, Vec::new());
    while crew.iter().any(|id| !world.unit(*id).unwrap().idle()) {
        world.step(&[]);
        events.extend(world.events.iter().filter(|e| matches!(e, Event::Unearthed { .. })).cloned());
        assert!(world.tick < start + 12_000, "ils n'en finissent pas : reste {}", world.ruins[0].left);
    }
    let (lore, ticks) = (world.stock[0][Good::Lore as usize], world.tick - start);
    (world, events, lore, ticks)
}

#[test]
fn settlers_dig_it_out_and_learn_what_it_knew() {
    let relic = Relic::lost("X", 0);
    let (world, events, lore, ticks) = dug(relic.clone());
    assert_eq!((world.ruins[0].left, lore), (0, relic.hoard()), "tout ce qui y dormait est au foyer");
    println!("{} de savoir en {} s", lore, ticks / 20);
    let [Event::Unearthed { player: 0, ruin: 0, lesson: Some(lesson) }] = events[..] else { panic!("{events:?}") };
    assert!(world.mind(0).knows(lesson) && !world.mind(1).knows(lesson) && lesson.age() == 0 && !lesson.native());
    // Il n'y a plus rien : on ne fait que s'y rendre.
    let mut world = world;
    let u = world.units.iter().find(|u| u.owner == 0 && u.kind == Kind::Settler).unwrap().id;
    world.step(&[Order { player: 0, command: Command::Use { units: vec![u], on: Target::Ruin(0), after: false } }]);
    assert!(matches!(world.unit(u).unwrap().task, Task::Go(_)));

    // D'un village des étoiles, on ne comprend que ce qui est de notre époque.
    let (_, events, lore, _) = dug(Relic { age: 5, known: u64::MAX >> 4, ..relic.clone() });
    assert!(matches!(events[..], [Event::Unearthed { lesson: Some(l), .. }] if l.age() == 0));
    assert_eq!(lore, 80);
    // Et de qui ne savait rien, le seul savoir de ses murs.
    let (_, events, ..) = dug(Relic { known: 0, ..relic });
    assert!(matches!(events[..], [Event::Unearthed { lesson: None, .. }]));
}

#[test]
fn a_saved_game_keeps_its_ruins() {
    let old = past("ILE1", 11_000).1.unwrap();
    let mut world = heirs("ILE5", MapSize::Medium, vec![old, Relic::lost("X", 1)]);
    world.bots = (0..2).map(|p| Bot::new(p, Level::Normal)).collect();
    world.ruins[1].left = 7;
    (0..2000).for_each(|_| world.step(&[]));
    let text = serde_json::to_string(&world.save()).unwrap();
    let save: Save = serde_json::from_str(&text).unwrap();
    let mut back = World::resume(Arc::new(GameMap::generate(&save.setup)), save.clone()).unwrap();
    assert!(back.ruins == world.ruins && back.hash() == world.hash());
    assert!(back.land.terrain.walls == world.land.terrain.walls && back.land.terrain.forest == world.land.terrain.forest);
    let mut twin = World::resume(Arc::new(GameMap::generate(&save.setup)), save).unwrap();
    for _ in 0..600 {
        back.step(&[]);
        twin.step(&[]);
    }
    assert_eq!(back.hash(), twin.hash());
}

/// Ce qui vient du réseau ne fait pas tomber le jeu.
#[test]
fn a_false_memory_is_refused() {
    let good = Relic::lost("X", 0);
    let with = |relic: Relic| Setup { relics: vec![relic], ..Setup::new("ILE", MapSize::Small, 2) };
    assert!(with(good.clone()).valid());
    let mut far = good.clone();
    far.stones[1].x = i32::MIN + 1;
    let mut late = good.clone();
    late.stones[1].age = 9;
    let many = Relic { stones: vec![good.stones[0]; 8], ..good.clone() };
    let bad = [far, late, many, Relic { stones: vec![], ..good.clone() }, Relic { age: 6, ..good.clone() }];
    assert!(bad.into_iter().chain([Relic { seed: "é".into(), ..good.clone() }]).all(|r| !with(r).valid()));
    assert!(!Setup { relics: vec![good; 3], ..Setup::new("ILE", MapSize::Small, 2) }.valid());
    assert!((0..200).map(|k| Relic::lost("ILE", k)).all(|r| r.valid() && Biome::INLAND.contains(&r.home)));
}
