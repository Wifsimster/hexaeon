//! La terre que l'on soigne, que l'on salit, et que l'on répare.

use sim::soil::{Soil, TENDED};
use sim::works::GOODS;
use sim::{Command, Kind, Make, MapSize, Order, Setup, World};

fn world(seed: &str) -> World {
    World::new(&Setup::new(seed, MapSize::Small, 2))
}

fn rest(world: &mut World, ticks: usize) {
    (0..ticks).for_each(|_| world.step(&[]));
}

/// Pose et finit un bâtiment de cette époque, au plus près de cette distance d'un point.
fn raise(world: &mut World, (make, age): (Make, u8), (x, z): (i32, i32), far: i32) -> (u32, i32, i32) {
    let spots = (far..far + 9000).step_by(120).flat_map(|r| (0..24).map(move |a| sim::math::around(x, z, a, r)));
    world.stock[0] = [9000; GOODS];
    let units: Vec<u32> = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    let (x, z) = spots.into_iter().find(|&(x, z)| world.fits(0, make, x, z).is_ok()).expect("une place");
    world.step(&[Order { player: 0, command: Command::Build { units, make, x, z, turn: 0, after: false } }]);
    let b = world.buildings.last_mut().unwrap();
    assert_eq!(b.make, make);
    b.age = age;
    (b.built, b.hp) = (b.whole(), b.full());
    (b.id, x, z)
}

/// Le village entier passe à cette époque.
fn grow(world: &mut World, age: u8) {
    world.buildings.iter_mut().filter(|b| b.owner == 0).for_each(|b| b.age = age);
}

#[test]
fn a_village_tends_soots_then_heals_its_land() {
    let mut world = world("VOISINS");
    let (x, z) = (world.buildings[0].x, world.buildings[0].z);
    let away = sim::math::around(x, z, 3, 2500);
    assert_eq!(world.soil(away.0, away.1), 0);
    rest(&mut world, 6000);
    assert_eq!(Soil::of(world.soil(away.0, away.1)), Soil::Tended);
    // L'industrie arrive, et ses fumées avec elle.
    grow(&mut world, 3);
    raise(&mut world, (Make::Workshop, 3), away, 0);
    let (_, fx, fz) = raise(&mut world, (Make::Factory, 3), away, 0);
    raise(&mut world, (Make::Smelter, 3), (fx, fz), 2500);
    rest(&mut world, 9000);
    assert_eq!(Soil::of(world.soil(fx, fz)), Soil::Sooted);
    assert!(world.smoky(0, fx, fz) && !world.smoky(1, fx + 30_000, fz));
    assert_eq!(world.earth(fx, fz), -30);
    // Les étoiles réparent.
    grow(&mut world, 5);
    rest(&mut world, 9000);
    assert_eq!(Soil::of(world.soil(fx, fz)), Soil::Tended);
    assert_eq!(world.earth(fx, fz), 10);
}

#[test]
fn nature_takes_back_what_is_left_alone() {
    let mut world = world("VOISINS");
    let (x, z) = (world.buildings[0].x, world.buildings[0].z);
    rest(&mut world, 5000);
    let tended = world.soil(x, z);
    assert!(tended >= TENDED, "{tended}");
    // Le foyer et ses maisons tombent.
    world.buildings.retain(|b| b.owner != 0);
    rest(&mut world, 1600);
    let less = world.soil(x, z);
    assert!(less < tended && less > 0, "{tended} puis {less}");
}

#[test]
fn a_sooted_field_gives_less_and_a_tended_one_more() {
    // Le même champ, la même personne, trois terres : seul le temps qu'elle y met change.
    let given = |age: u8, smoke: bool| {
        let mut world = world("VOISINS");
        let home = (world.buildings[0].x, world.buildings[0].z);
        grow(&mut world, age);
        let (field, x, z) = raise(&mut world, (Make::Field, age), home, 4000);
        if smoke {
            raise(&mut world, (Make::Workshop, age), (x, z), 2300);
            raise(&mut world, (Make::Factory, age), (x, z), 2300);
            raise(&mut world, (Make::Smelter, age), (x, z), 2300);
        }
        rest(&mut world, 6000);
        (world.earth(x, z), world.building(field).unwrap().done())
    };
    assert_eq!(given(0, false), (10, true));
    assert_eq!(given(3, true), (-30, true));
}
