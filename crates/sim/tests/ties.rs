//! Les bons voisinages : à deux, on travaille mieux.

use sim::ties::{NEAR, beside};
use sim::works::GOODS;
use sim::{AGES, Boon, Bot, Command, Good, Kind, Level, Make, MapSize, Order, Setup, Target, World};

fn world() -> World {
    World::new(&Setup::new("VOISINS", MapSize::Small, 2))
}

/// Pose et finit un bâtiment à cette distance d'un autre, au plus près.
fn raise(world: &mut World, make: Make, (x, z): (i32, i32), far: std::ops::Range<i32>) -> u32 {
    let spots = far.step_by(120).flat_map(|r| (0..24).map(move |a| sim::math::around(x, z, a, r)));
    let (x, z) = spots.into_iter().find(|&(x, z)| world.fits(0, make, x, z).is_ok()).expect("une place");
    let units = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    world.stock[0] = [5000; GOODS];
    world.step(&[Order { player: 0, command: Command::Build { units, make, x, z, turn: 0, after: false } }]);
    let b = world.buildings.last_mut().unwrap();
    assert_eq!(b.make, make);
    (b.built, b.hp) = (b.whole(), b.full());
    b.id
}

fn rest(world: &mut World, ticks: usize) {
    (0..ticks).for_each(|_| world.step(&[]));
}

#[test]
fn everyone_has_one_mate() {
    // Seuls la Merveille et le barrage se suffisent.
    for make in Make::ALL.into_iter().filter(|m| !matches!(m, Make::Wonder | Make::Dam)) {
        let mate = make.mate().unwrap();
        assert_eq!(mate.mate(), Some(make));
        assert_ne!(mate, make);
        // Ce que l'on promet se voit dès l'âge de pierre, malgré les entiers.
        for age in 0..AGES as u8 {
            match make.boon(age).unwrap() {
                Boon::Room(n) => assert!(n > 0 && make.room(age) > 0),
                Boon::Reach(n) => assert!(n > 0 && make.guard(age).is_some()),
                Boon::Drill(n) => assert!(n > 0 && !make.plan().trains.is_empty()),
                Boon::Work(n) => assert!(n > 0 && make.works()),
                Boon::Keep(n) => assert!(n > 0 && make.depot()),
                Boon::Cargo(n) => assert!(n > 0 && make == Make::Market),
            }
        }
    }
}

#[test]
fn side_by_side_both_do_better() {
    let mut world = world();
    let home = (world.buildings[0].x, world.buildings[0].z);
    let field = raise(&mut world, Make::Field, home, 5000..12_000);
    rest(&mut world, 21);
    let (alone, room) = (world.building(field).unwrap().labor(), world.people(0).2);
    assert!(!world.building(field).unwrap().paired);
    let at = world.building(field).map(|b| (b.x, b.z)).unwrap();
    let hut = raise(&mut world, Make::Hut, at, 2000..3600);
    rest(&mut world, 21);
    let (b, h) = (world.building(field).unwrap(), world.building(hut).unwrap());
    assert!(b.paired && h.paired && beside((Make::Hut, h.x, h.z), b));
    assert_eq!(b.labor(), (i32::from(alone) * 100 / 110) as u16);
    assert_eq!(world.people(0).2, room + Make::Hut.room(0) + 1);
    // L'un tombe, l'autre redevient comme avant.
    let i = world.buildings.iter().position(|b| b.id == hut).unwrap();
    world.buildings[i].hp = 0;
    rest(&mut world, 25);
    assert_eq!(world.building(field).unwrap().labor(), alone);
}

#[test]
fn too_far_is_not_next_door() {
    let mut world = world();
    let home = (world.buildings[0].x, world.buildings[0].z);
    let edge = Make::Hearth.plan().radius + Make::Market.plan().radius + NEAR;
    let hearth = &world.buildings[0];
    assert!(beside((Make::Market, home.0 + edge, home.1), hearth) && !beside((Make::Market, home.0 + edge + 1, home.1), hearth));
    // Celui d'un autre ne compte pas, ni un chantier.
    assert!(world.mate(1, (Make::Market, home.0, home.1)).is_none());
    world.buildings[0].built = 0;
    assert!(world.mate(0, (Make::Market, home.0, home.1)).is_none());
}

/// Un dépôt voisin d'un atelier garde un peu plus de chaque charge.
#[test]
fn a_paired_store_keeps_more() {
    let mut world = world();
    let home = (world.buildings[0].x, world.buildings[0].z);
    let store = raise(&mut world, Make::Store, home, 4000..12_000);
    let at = world.building(store).map(|b| (b.x, b.z)).unwrap();
    raise(&mut world, Make::Workshop, at, 2000..3500);
    rest(&mut world, 21);
    let b = world.building(store).unwrap();
    assert!(b.paired);
    assert_eq!(b.keeps(), 110);
    let k = world.units.iter().position(|u| u.owner == 0 && u.kind == Kind::Settler).unwrap();
    let (id, cell) = (world.units[k].id, b.id);
    (world.units[k].x, world.units[k].z) = sim::math::around(b.x, b.z, 0, 1300);
    world.units[k].load[Good::Stone as usize] = 10;
    let was = world.stock[0][Good::Stone as usize];
    world.step(&[Order { player: 0, command: Command::Use { units: vec![id], on: Target::Building(cell), after: false } }]);
    rest(&mut world, 60);
    assert_eq!(world.stock[0][Good::Stone as usize], was + 11);
}

/// L'ordinateur aussi pense à ses voisins.
#[test]
fn bots_build_side_by_side() {
    let (mut paired, mut all) = (0, 0);
    for k in 0..4 {
        let mut world = World::new(&Setup::new(format!("VILLAGE{k}"), MapSize::Small, 2));
        world.bots = (0..2).map(|p| Bot::new(p, Level::Normal)).collect();
        rest(&mut world, 14_000);
        paired += world.buildings.iter().filter(|b| b.paired).count();
        all += world.buildings.iter().filter(|b| b.done()).count();
    }
    assert!(paired * 2 > all, "{paired} sur {all}");
}
