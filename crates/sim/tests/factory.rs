//! La manufacture : une époque, une matière, que chaque terrain tire de ce qu'il a.

use sim::terrain::Deposit;
use sim::works::{ENOUGH, GOODS};
use sim::{AGES, Biome, Command, Good, Kind, Make, MapSize, No, Order, Route, Rules, Save, Setup, Target, Task, World, math};

fn world() -> World {
    let rules = Rules { fog: sim::Fog::Clear, ..Rules::default() };
    let mut world = World::new(&Setup { rules, ..Setup::new("ARGILE", MapSize::Small, 2) });
    world.stock[0] = [5000; GOODS];
    world
}

fn order(world: &mut World, command: Command) {
    world.step(&[Order { player: 0, command }]);
}

fn crew(world: &World) -> Vec<u32> {
    world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect()
}

/// Pose et finit un bâtiment près du foyer.
fn raise(world: &mut World, make: Make) -> u32 {
    let (hx, hz) = (world.buildings[0].x, world.buildings[0].z);
    let spots = (3..14).flat_map(|r| (0..24).map(move |a| math::around(hx, hz, a, r * 1024)));
    let (x, z) = spots.into_iter().find(|&(x, z)| world.fits(0, make, x, z).is_ok()).expect("une place");
    let units = crew(world);
    order(world, Command::Build { units, make, x, z, turn: 0, after: false });
    let b = world.buildings.last_mut().unwrap();
    assert_eq!(b.make, make);
    (b.built, b.hp) = (b.whole(), b.full());
    b.id
}

#[test]
fn it_opens_with_the_bronze_age() {
    let mut world = world();
    raise(&mut world, Make::Workshop);
    assert_eq!(world.knows(0, Make::Factory), Err(No::Later(1)));
    world.buildings[0].age = 1;
    assert_eq!(world.knows(0, Make::Factory), Ok(()));
}

/// Chaque époque a sa matière, faite de ce que l'on trouve alors ; et chaque terrain s'y prend à sa façon.
#[test]
fn one_age_one_good() {
    assert!(Good::staple(0).is_none() && Biome::ALL.iter().all(|b| Make::Factory.recipe(*b, 0).is_none()));
    for age in 1..AGES as u8 {
        let staple = Good::staple(age).unwrap();
        let recipes = Biome::ALL.map(|ground| Make::Factory.recipe(ground, age).unwrap());
        for r in &recipes {
            assert!(r.gives.0 == staple && r.gives.1 > 0 && r.takes.iter().sum::<i32>() > r.gives.1 - 1);
            assert!(Good::ALL.into_iter().all(|g| r.takes[g as usize] == 0 || g.current(age) && g.sells() && g != staple));
        }
        let ways: std::collections::BTreeSet<_> = recipes.iter().map(|r| (r.takes, r.time)).collect();
        assert!(ways.len() >= 5, "{staple:?} : presque la même recette partout");
    }
    // Sur le volcan, on ne brûle ni bois ni charbon.
    let burns = |age| Make::Factory.recipe(Biome::Volcano, age).unwrap().takes;
    assert!((1..AGES as u8).all(|age| burns(age)[Good::Wood as usize] + burns(age)[Good::Coal as usize] == 0));
}

/// Ce que l'on bâtit à une époque demande sa matière. Ni la manufacture, qui la fait, ni le marché, qui va chercher le
/// reste ; et réparer n'en demande jamais. La Merveille veut en plus de l'uranium.
#[test]
fn nobody_is_stuck_without_it() {
    for make in Make::BUILDABLE {
        for (ground, age) in Biome::ALL.into_iter().flat_map(|b| (0..AGES as u8).map(move |age| (b, age))) {
            let special = |cost: &sim::Stock| Good::ALL.into_iter().filter(|g| g.age() > 0 && cost[*g as usize] > 0).collect();
            let asked: Vec<Good> = special(&make.price(ground, age));
            let free = matches!(make, Make::Factory | Make::Market);
            let more = (make == Make::Wonder).then_some(Good::Uranium);
            let wanted: Vec<Good> = Good::staple(age).filter(|_| !free).into_iter().chain(more).collect();
            assert_eq!(asked, wanted, "{make:?} {ground:?} {age}");
            let mending: Vec<Good> = special(&make.mending(ground, age));
            assert!(mending.is_empty(), "{make:?}");
        }
    }
}

#[test]
fn three_people_keep_it_running() {
    let mut world = world();
    raise(&mut world, Make::Workshop);
    world.buildings[0].age = 1;
    let plant = raise(&mut world, Make::Factory);
    world.stock[0][Good::Brick as usize] = 0;
    let units = crew(&world);
    order(&mut world, Command::Use { units, on: Target::Building(plant), after: false });
    assert_eq!(world.staff(plant), 3);
    (0..1200).for_each(|_| world.step(&[]));
    let made = world.stock[0][Good::Brick as usize];
    assert!((30..120).contains(&made), "{made}");
    // Transformée, elle change de métier, et rend d'abord ce que l'on tenait.
    let b = world.buildings.iter_mut().find(|b| b.id == plant).unwrap();
    b.age = 2;
    world.buildings[0].age = 2;
    world.stock[0][Good::Cloth as usize] = 0;
    (0..1200).for_each(|_| world.step(&[]));
    assert!(world.stock[0][Good::Cloth as usize] >= 30 && world.stock[0][Good::Brick as usize] < made + 20);
}

/// Le charbon ne se ramasse pas avant que l'on sache s'en servir.
#[test]
fn coal_waits_for_its_age() {
    let mut world = world();
    let home = world.map.starts[0];
    let grid = world.land.grid();
    let coal = (0..grid.len()).filter(|&c| world.land.terrain.deposit[c] == Deposit::Coal);
    let coal = coal.min_by_key(|&c| (grid.distance(c, home), c)).expect("du charbon");
    let on = Target::Node(coal as u32);
    let units = crew(&world);
    order(&mut world, Command::Use { units: units.clone(), on, after: false });
    assert!(units.iter().all(|id| matches!(world.unit(*id).unwrap().task, Task::Go(_))));
    assert_eq!((world.yields(0, coal), world.land.good(coal)), (None, Some(Good::Coal)));
    world.buildings[0].age = 3;
    order(&mut world, Command::Use { units: units.clone(), on, after: false });
    assert!(units.iter().any(|id| matches!(world.unit(*id).unwrap().task, Task::Gather(_, Good::Coal))));
}

/// Sans consigne, une caravane emporte ce dont l'époque ne se sert plus, jusqu'au dernier, et ne rapporte de charbon qu'à
/// qui en brûle.
#[test]
fn leftovers_are_sold_and_fuel_is_bought() {
    let mut world = world();
    for make in [Make::Workshop, Make::Store] {
        raise(&mut world, make);
    }
    let market = raise(&mut world, Make::Market);
    let set = |world: &mut World, age: u8, stock: &[(Good, i32)]| {
        world.buildings[0].age = age;
        world.posts.iter_mut().for_each(|p| p.age = age);
        world.stock[0] = [0; GOODS];
        stock.iter().for_each(|(g, n)| world.stock[0][*g as usize] = *n);
        let b = world.buildings.iter_mut().find(|b| b.id == market).unwrap();
        b.route = Some(Route::to(Target::Post(0)));
    };
    let deal = |world: &World| world.deal(world.building(market).unwrap());
    // Au bronze, on garde de quoi bâtir ; au Moyen Âge, tout s'en va.
    set(&mut world, 1, &[(Good::Brick, 20)]);
    assert!(deal(&world).is_none());
    set(&mut world, 2, &[(Good::Brick, 20)]);
    assert!(deal(&world).is_some_and(|d| d.sell.is_some_and(|(g, n)| g == Good::Brick && n > 0)));
    // Du charbon : seulement avec une manufacture qui en brûle.
    let full = [(Good::Food, 9000), (Good::Wood, 9000), (Good::Stone, 9000), (Good::Metal, 9000), (Good::Tools, 9000)];
    let full: Vec<(Good, i32)> = full.into_iter().chain([(Good::Ore, 9000), (Good::Coin, 900), (Good::Steel, 90)]).collect();
    set(&mut world, 3, &full);
    let bought = |world: &World| deal(world).and_then(|d| d.buy).map(|(g, _)| g);
    assert!(!world.useful(0, Good::Coal) && bought(&world).is_none());
    let plant = raise(&mut world, Make::Factory);
    set(&mut world, 3, &full);
    for (ground, burns) in [(Biome::Meadow, true), (Biome::Forest, false), (Biome::Volcano, false)] {
        world.buildings.iter_mut().find(|b| b.id == plant).unwrap().ground = ground;
        assert_eq!(world.useful(0, Good::Coal), burns);
        assert_eq!(bought(&world), burns.then_some(Good::Coal), "{ground:?}");
    }
}

/// Une partie rangée quand le jeu ne connaissait que huit matières se reprend, et ses manufactures y tournent.
#[test]
fn an_older_save_knows_nothing_of_it() {
    let world = world();
    let mut old = serde_json::to_value(world.save()).unwrap();
    old.as_object_mut().unwrap().remove("goods");
    for all in ["stock", "enough", "rates"] {
        old[all].as_array_mut().unwrap().iter_mut().for_each(|few| few.as_array_mut().unwrap().truncate(8));
    }
    old["units"].as_array_mut().unwrap().iter_mut().for_each(|u| u["load"].as_array_mut().unwrap().truncate(8));
    let old: Save = serde_json::from_value(old).unwrap();
    let back = World::resume(world.map.clone(), old).unwrap();
    assert_eq!(back.stock[0][Good::Brick as usize], 0);
    assert_eq!(back.enough[0][Good::Brick as usize], ENOUGH);
    assert_eq!(back.enough[0][Good::Coal as usize], i32::MAX);
    assert!(back.posts == world.posts, "des prix à zéro");
}
