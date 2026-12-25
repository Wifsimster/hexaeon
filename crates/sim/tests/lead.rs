//! Un joueur s'en va : l'ordinateur prend la suite, puis lui rend son village.

use sim::{Command, Event, MapSize, Order, Setup, World};

fn lead(on: bool) -> [Order; 1] {
    [Order { player: 0, command: Command::Lead { on } }]
}

#[test]
fn the_computer_runs_a_village_left_behind_then_gives_it_back() {
    let mut world = World::new(&Setup::new("BRAISE", MapSize::Small, 2));
    // Trois minutes à ne rien faire : c'est un village en retard que l'ordinateur reprend.
    (0..3600).for_each(|_| world.step(&[]));
    let size = |w: &World, p: u8| {
        (w.units.iter().filter(|u| u.owner == p).count(), w.buildings.iter().filter(|b| b.owner == p).count())
    };
    let before = size(&world, 0);
    world.step(&lead(true));
    assert!(world.events.contains(&Event::Led { player: 0, on: true }));
    // Le dire deux fois ne change rien.
    world.step(&lead(true));
    assert!(world.bots.len() == 1 && !world.events.iter().any(|e| matches!(e, Event::Led { .. })));
    (0..6000).for_each(|_| world.step(&[]));
    let (after, idle) = (size(&world, 0), size(&world, 1));
    assert!(after.0 > before.0 + 5 && after.1 > before.1 + 3, "{before:?}, puis {after:?}");
    assert!(idle.1 == 1, "l'autre village n'est à personne d'autre");
    world.step(&lead(false));
    assert!(world.bots.is_empty() && world.events.contains(&Event::Led { player: 0, on: false }));
}
