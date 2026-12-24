//! La Merveille : une par joueur, à la dernière époque, et la partie à qui la voit s'éveiller.

use sim::wonder::AWAKEN;
use sim::works::GOODS;
use sim::{Biome, Bot, Command, Event, Good, Kind, Level, Make, MapSize, No, Order, Setup, World};

fn world(seed: &str) -> World {
    World::new(&Setup::new(seed, MapSize::Small, 2))
}

fn grow(world: &mut World, age: u8) {
    world.buildings.iter_mut().for_each(|b| b.age = age);
}

/// Où cela tiendrait, au plus près du foyer.
fn spot(world: &World, make: Make) -> Result<(i32, i32), No> {
    let (x, z) = (world.buildings[0].x, world.buildings[0].z);
    let mut why = Err(No::Unknown);
    for (x, z) in (3000..16_000).step_by(200).flat_map(|r| (0..24).map(move |a| sim::math::around(x, z, a, r))) {
        match world.fits(0, make, x, z) {
            Ok(()) => return Ok((x, z)),
            Err(no) => why = Err(no),
        }
    }
    why
}

/// La commande, et le chantier s'il s'ouvre.
fn site(world: &mut World, make: Make) -> Option<u32> {
    world.stock[0] = [9000; GOODS];
    let units = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    let (x, z) = spot(world, make).ok()?;
    world.step(&[Order { player: 0, command: Command::Build { units, make, x, z, turn: 0, after: false } }]);
    world.buildings.last().filter(|b| b.make == make).map(|b| b.id)
}

fn finish(world: &mut World, id: u32) {
    let b = world.buildings.iter_mut().find(|b| b.id == id).unwrap();
    (b.age, b.built, b.hp) = (5, b.whole(), b.full());
}

/// Un village des étoiles, et sa Merveille tout juste finie.
fn crowned() -> (World, u32) {
    let mut world = world("MERVEILLE");
    grow(&mut world, 5);
    for make in [Make::Workshop, Make::Factory] {
        let id = site(&mut world, make).unwrap();
        finish(&mut world, id);
    }
    let id = site(&mut world, Make::Wonder).expect("un chantier");
    finish(&mut world, id);
    (world, id)
}

#[test]
fn only_the_last_age_builds_one_and_only_one() {
    let mut early = world("MERVEILLE");
    grow(&mut early, 4);
    for make in [Make::Workshop, Make::Factory] {
        let id = site(&mut early, make).unwrap();
        finish(&mut early, id);
    }
    grow(&mut early, 4);
    assert_eq!(site(&mut early, Make::Wonder), None, "pas avant les étoiles");
    let (mut world, _) = crowned();
    assert_eq!(world.knows(0, Make::Wonder), Err(No::Single));
    let before = world.buildings.len();
    site(&mut world, Make::Wonder);
    assert_eq!(world.buildings.len(), before, "une seule par joueur");
}

#[test]
fn it_costs_the_same_everywhere_and_a_lot() {
    let bulk = |cost: sim::Stock| cost[Good::Wood as usize] + cost[Good::Stone as usize];
    let all = Biome::ALL.map(|b| Make::Wonder.price(b, 5));
    for (cost, land) in all.iter().zip(Biome::ALL) {
        assert!(bulk(*cost).abs_diff(bulk(all[0])) < 3, "{land:?}");
        assert_eq!(cost[Good::Uranium as usize], 200);
        assert!(cost[Good::Prism as usize] > 0 && bulk(*cost) > 2 * bulk(Make::Factory.price(land, 5)), "{cost:?}");
    }
}

#[test]
fn it_wakes_in_sight_of_all_and_wins() {
    let (mut world, id) = crowned();
    let (x, z) = world.building(id).map(|b| (b.x, b.z)).unwrap();
    for _ in 0..40 {
        world.step(&[]);
    }
    assert!(world.sees(1, x, z), "tout le monde la voit");
    assert_eq!(world.building(id).unwrap().slumber(), Some(AWAKEN - 40));
    assert_eq!(world.winner(), None);
    // Une sauvegarde au milieu du compte, et la suite est la même.
    let mut again = World::resume(world.map.clone(), world.save()).expect("une sauvegarde");
    for w in [&mut world, &mut again] {
        while w.winner().is_none() {
            w.step(&[]);
        }
        assert!(w.events.contains(&Event::Crowned(0)));
        assert_eq!(w.winner(), Some(0));
        assert_eq!(w.building(id).unwrap().slumber(), Some(0));
    }
    assert_eq!(world.hash(), again.hash());
}

#[test]
fn a_fallen_one_wins_nothing_and_may_be_built_again() {
    let (mut world, id) = crowned();
    world.buildings.iter_mut().find(|b| b.id == id).unwrap().hp = 0;
    for _ in 0..u32::from(AWAKEN) + 10 {
        world.step(&[]);
    }
    assert_eq!(world.winner(), None);
    assert!(spot(&world, Make::Wonder).is_ok());
}

#[test]
fn the_computer_builds_its_own() {
    for level in [Level::Normal, Level::Hard] {
        let mut world = world("MERVEILLE");
        // Seul sur l'île, un village des étoiles déjà debout.
        world.buildings.retain(|b| b.owner == 0);
        world.units.retain(|u| u.owner == 0);
        grow(&mut world, 5);
        for make in [Make::Workshop, Make::Factory, Make::Hut, Make::Hut, Make::Store] {
            let id = site(&mut world, make).unwrap();
            finish(&mut world, id);
        }
        world.stock[0] = [3000; GOODS];
        world.bots = vec![Bot::new(0, level)];
        let mut tries = 0;
        while world.wonder(0).is_none_or(|b| !b.done()) {
            world.step(&[]);
            tries += 1;
            assert!(tries < 16_000, "{level:?} n'y arrive pas : {:?}", world.wonder(0).map(|b| b.built));
        }
    }
}
