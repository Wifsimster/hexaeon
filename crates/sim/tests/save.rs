//! Une partie rangée revient telle quelle.

use std::sync::Arc;

use sim::{Bot, GameMap, Kind, Level, Levels, MapSize, Rules, Save, Setup, World};

fn played(ticks: u32) -> World {
    let setup = Setup { rules: Rules { fast: true, ..Rules::default() }, ..Setup::new("BRAISE", MapSize::Medium, 3) };
    let mut world = World::new(&setup);
    world.bots = (0..3).map(|p| Bot::new(p, Level::Hard)).collect();
    (0..ticks).for_each(|_| world.step(&[]));
    world
}

fn again(world: &World) -> World {
    let text = serde_json::to_string(&world.save()).unwrap();
    // L'île se redessine : le fichier n'en garde que la graine.
    let save: Save = serde_json::from_str(&text).unwrap();
    World::resume(Arc::new(GameMap::generate(&save.setup)), save).expect("la même version la relit")
}

#[test]
fn a_saved_game_comes_back_as_it_was() {
    // En pleine bataille, entre deux coups d'œil.
    let mut world = played(7203);
    let fights = |w: &World| w.arrows.len() + w.units.iter().filter(|u| u.foe.is_some()).count() > 0;
    while !(fights(&world) && world.tick % 10 == 3) && world.tick < 15_000 {
        world.step(&[]);
    }
    let mut back = again(&world);
    assert_eq!((back.tick, back.hash()), (world.tick, world.hash()));
    assert!(fights(&world), "personne ne se bat");
    // Les routes, les prix et les caravanes en chemin aussi.
    assert!(back.posts == world.posts && back.buildings == world.buildings && back.units == world.units);
    assert!(world.units.iter().any(|u| u.kind == Kind::Caravan && u.goal.is_some()), "personne ne commerce");
    assert!(back.tales == world.tales && !world.tales[0].marks.is_empty());
    assert!(world.land.left.contains(&0) && world.trails.worn.iter().any(|w| *w > 0));
    let t = &back.land.terrain;
    assert!((t.forest == world.land.terrain.forest) && (t.deposit == world.land.terrain.deposit));
    assert!(t.walls == world.land.terrain.walls, "on passe là où l'on passait");
    for p in 0..3 {
        assert!(back.recalls(p) == world.recalls(p));
        let all = (0..t.grid.len()).map(|c| t.grid.center(c));
        assert!(all.clone().all(|(x, z)| back.explored(p, x, z) == world.explored(p, x, z)));
        assert!(all.clone().any(|(x, z)| back.sees(p, x, z)));
    }
    // Deux reprises du même fichier jouent la même suite, et la partie continue.
    let mut twin = again(&world);
    for _ in 0..2400 {
        back.step(&[]);
        twin.step(&[]);
    }
    assert_eq!(back.hash(), twin.hash());
}

#[test]
fn a_save_that_no_longer_fits_is_refused() {
    let world = played(40);
    let other = GameMap::generate(&Setup { seed: "AUTRE".into(), ..world.save().setup });
    assert!(World::resume(Arc::new(other), world.save()).is_none());
    let mut old = serde_json::to_value(world.save()).unwrap();
    old["generator"] = 0.into();
    let old: Save = serde_json::from_value(old).unwrap();
    assert!(World::resume(world.map.clone(), old).is_none());
}

#[test]
fn levels_of_older_versions_are_still_read() {
    let old = r#"{"level":"Hard","wealth":"Normal","pop":150,"fast":false,"fog":"Full"}"#;
    let old: Rules = serde_json::from_str(old).unwrap();
    assert_eq!(old.levels, Level::Hard.into());
    let mixed = Rules { levels: Levels([Level::Easy, Level::Hard, Level::Normal]), ..Rules::default() };
    let back: Rules = serde_json::from_str(&serde_json::to_string(&mixed).unwrap()).unwrap();
    assert_eq!(back, mixed);
    assert_eq!([0, 1, 2, 3].map(|p| back.levels.of(p)), [Level::Easy, Level::Easy, Level::Hard, Level::Normal]);
}
