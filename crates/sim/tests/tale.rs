//! Le bilan dit ce qui s'est vraiment passé.

use sim::{Bot, Kind, Level, MapSize, Rules, Save, Setup, World};

/// Ceux avec qui chacun commence.
const FIRST: i32 = 8;

#[test]
fn the_tale_matches_the_world() {
    let rules = Rules { fast: true, ..Rules::default() };
    let mut world = World::new(&Setup { rules, ..Setup::new("BRAISE", MapSize::Small, 2) });
    world.bots = vec![Bot::new(0, Level::Hard), Bot::new(1, Level::Easy)];
    while world.winner().is_none() {
        world.step(&[]);
        assert!(world.tick < 60_000, "personne ne gagne");
        if !world.tick.is_multiple_of(97) {
            continue;
        }
        for (p, tale) in world.tales.iter().enumerate().filter(|(p, _)| !world.out[*p]) {
            let people = world.units.iter().filter(|u| usize::from(u.owner) == p && u.kind != Kind::Caravan).count() as i32;
            assert_eq!(FIRST + tale.settlers + tale.soldiers - tale.lost, people, "au pas {}", world.tick);
            // Le foyer, on naît avec.
            let up = world.buildings.iter().filter(|b| usize::from(b.owner) == p && b.done()).count() as i32;
            assert_eq!(1 + tale.built - tale.ruined, up, "au pas {}", world.tick);
        }
    }
    let end = world.tick - 1;
    let (won, lost) = (&world.tales[0], &world.tales[1]);
    assert_eq!((won.fell, lost.fell), (None, Some(end)));
    assert!(won.traded > 0, "personne n'a rien vendu");
    assert!(won.gathered > 0 && lost.lost > 0 && lost.ruined > 0);
    // La courbe va du premier au dernier instant, et ne bouge plus ensuite.
    for tale in &world.tales {
        assert_eq!((tale.marks[0].tick, tale.marks.last().unwrap().tick), (0, end));
        assert!(tale.marks.is_sorted_by_key(|m| m.tick));
    }
    assert_eq!(lost.marks.last().unwrap().people, 0);
    let told = world.tales.clone();
    (0..900).for_each(|_| world.step(&[]));
    assert!(world.tales == told);
}

#[test]
fn a_save_without_a_tale_still_opens() {
    let world = World::new(&Setup::new("BRAISE", MapSize::Small, 2));
    let mut old = serde_json::to_value(world.save()).unwrap();
    old.as_object_mut().unwrap().remove("tales");
    let old: Save = serde_json::from_value(old).unwrap();
    assert_eq!(World::resume(world.map.clone(), old).unwrap().tales.len(), 2);
}
