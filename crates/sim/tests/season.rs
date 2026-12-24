//! La faim et l'hiver : manquer ralentit, sans tuer personne.

use std::sync::Arc;

use sim::season::{FAIR, LOGS, MEAL, WINTER};
use sim::terrain::Deposit;
use sim::works::stock;
use sim::{
    Biome, Bot, Command, GameMap, Good, Kind, Level, Make, MapSize, Order, Save, Season, Setup, Target, Task, Temper, World,
};

/// Une île paisible : l'hiver y est celui de tout le monde.
fn born_in(home: Biome, seed: &str) -> World {
    let worlds = (0..400).map(|k| World::new(&Setup::new(format!("{seed}{k}"), MapSize::Small, 2)));
    worlds.into_iter().find(|w| w.map.home(0) == home && w.map.temper == Temper::Calm).expect("un départ sur ce terrain")
}

fn order(world: &mut World, command: Command) {
    world.step(&[Order { player: 0, command }]);
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

fn until(world: &mut World, tick: u32) {
    wait(world, tick - world.tick);
}

fn settlers(world: &World) -> Vec<u32> {
    world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect()
}

fn have(world: &World, good: Good) -> i32 {
    world.stock[0][good as usize]
}

/// Bâtit un champ près du foyer, et y met les trois premiers colons.
fn farm(world: &mut World) -> u32 {
    let b = &world.buildings[0];
    let spots = (0..12).flat_map(|ring| (0..24).map(move |a| (a, 3000 + ring * 500)));
    let mut spots = spots.map(|(a, far)| sim::math::around(b.x, b.z, a, far));
    let on = |world: &World, x, z| world.land.ground(x, z) == b.ground && world.can_place(0, Make::Field, x, z).is_ok();
    let (x, z) = spots.find(|(x, z)| on(world, *x, *z)).expect("de la place");
    let units = settlers(world)[..3].to_vec();
    order(world, Command::Build { units, make: Make::Field, x, z, turn: 0, after: false });
    world.buildings.last().unwrap().id
}

/// Combien de bois à six, en tant de temps.
fn chopped(world: &mut World, ticks: u32) -> i32 {
    let grid = world.land.grid();
    let home = world.map.starts[0];
    let trees = (0..grid.len()).filter(|&c| world.land.good(c) == Some(Good::Wood));
    let on = Target::Node(trees.min_by_key(|&c| grid.distance(c, home)).unwrap() as u32);
    order(world, Command::Use { units: settlers(world), on, after: false });
    let before = world.tales[0].gathered;
    wait(world, ticks);
    world.tales[0].gathered - before
}

#[test]
fn everyone_eats_and_nobody_starves_to_death() {
    let mut world = born_in(Biome::Meadow, "FAIM");
    let before = have(&world, Good::Food);
    wait(&mut world, 3 * MEAL);
    assert_eq!(before - have(&world, Good::Food), 3 * 8, "huit personnes, trois repas");
    assert_eq!((world.needs(0, Good::Food), world.needs(0, Good::Wood)), (48, 0));

    let mut fed = born_in(Biome::Meadow, "FAIM");
    fed.stock[0][0] = 5000;
    let mut starved = born_in(Biome::Meadow, "FAIM");
    starved.stock[0][0] = 0;
    wait(&mut starved, 20);
    assert!(!starved.weary(0), "un repas en retard n'est pas la faim");
    wait(&mut starved, MEAL);
    assert!(starved.lacks(0, Good::Food) && !starved.lacks(0, Good::Wood) && !starved.weary(1));
    wait(&mut fed, MEAL + 20);
    let (much, less) = (chopped(&mut fed, 1200), chopped(&mut starved, 1200));
    assert!((40..75).contains(&(less * 100 / much)), "{less} contre {much}");
    assert!(starved.units.iter().filter(|u| u.owner == 0).all(|u| u.hp == u.kind.trade().hp));

    // Personne ne se forme tant que l'on a faim ; tout repart avec la récolte.
    let hearth = starved.buildings[0].id;
    starved.stock[0][0] = 50;
    order(&mut starved, Command::Train { building: hearth, kind: Kind::Settler });
    wait(&mut starved, 600);
    assert_eq!((settlers(&starved).len(), starved.building(hearth).unwrap().queue.len()), (6, 1));
    starved.stock[0][0] = 100;
    wait(&mut starved, 300);
    assert!(!starved.weary(0) && settlers(&starved).len() == 7);
}

#[test]
fn winter_stops_the_fields_and_spring_brings_everyone_back() {
    let mut world = born_in(Biome::Meadow, "NEIGE");
    world.stock[0] = stock([(Good::Food, 5000), (Good::Wood, 5000), (Good::Stone, 5000)]);
    let field = farm(&mut world);
    let crew = settlers(&world);
    // Les trois autres cueillent des baies.
    let grid = world.land.grid();
    let berries = (0..grid.len()).filter(|&c| world.land.terrain.deposit[c] == Deposit::Berries);
    let bush = berries.min_by_key(|&c| grid.distance(c, world.map.starts[0])).unwrap() as u32;
    order(&mut world, Command::Use { units: crew[3..].to_vec(), on: Target::Node(bush), after: false });
    until(&mut world, FAIR - 1);
    assert_eq!((world.season(), world.staff(field)), (Season::Autumn, 3));
    assert!(
        world.gains(0, Good::Food) > world.needs(0, Good::Food),
        "trois au champ et trois aux baies nourrissent huit bouches"
    );
    wait(&mut world, 1600);
    assert!(world.winter() && world.asleep(world.building(field).unwrap()));
    let busy = |w: &World, id: u32| matches!(w.unit(id).unwrap().task, Task::Gather(_, Good::Wood | Good::Stone));
    assert!(crew.iter().all(|id| busy(&world, *id)), "chacun a trouvé autre chose à faire");
    assert_eq!((world.staff(field), world.gains(0, Good::Food)), (3, 0), "les places restent prises, et rien ne pousse");
    until(&mut world, FAIR + WINTER + 100);
    assert_eq!(world.season(), Season::Spring);
    assert!(crew[..3].iter().all(|id| world.unit(*id).unwrap().task == Task::Work(field)));
    assert!(crew[3..].iter().all(|id| matches!(world.unit(*id).unwrap().task, Task::Gather(_, Good::Food))));
}

#[test]
fn some_grounds_feed_all_year_long() {
    for home in [Biome::Marsh, Biome::Mountain, Biome::Volcano] {
        let mut world = born_in(home, "HIVER");
        world.stock[0] = stock([(Good::Food, 5000), (Good::Wood, 5000), (Good::Stone, 5000)]);
        let field = farm(&mut world);
        until(&mut world, FAIR + 1300);
        assert!(!world.asleep(world.building(field).unwrap()) && world.gains(0, Good::Food) > 0, "{home:?}");
    }
}

#[test]
fn houses_burn_wood_in_winter_except_on_the_volcano() {
    for (home, fires) in [(Biome::Marsh, 1), (Biome::Volcano, 0)] {
        let mut world = born_in(home, "FEU");
        world.stock[0] = stock([(Good::Food, 5000), (Good::Wood, 100)]);
        until(&mut world, FAIR);
        assert_eq!(have(&world, Good::Wood), 100, "{home:?} : rien ne brûle aux beaux jours");
        wait(&mut world, 5 * MEAL);
        assert_eq!((world.fires(0), have(&world, Good::Wood)), (fires, 100 - 5 * LOGS * fires), "{home:?}");
        world.stock[0][1] = 0;
        wait(&mut world, 2 * MEAL);
        assert_eq!(world.lacks(0, Good::Wood), fires > 0, "{home:?}");
        // Le printemps suffit.
        until(&mut world, FAIR + WINTER + 1);
        assert!(!world.weary(0));
    }
}

#[test]
fn hunger_survives_a_save() {
    let mut world = born_in(Biome::Forest, "REPRISE");
    world.stock[0][0] = 0;
    until(&mut world, FAIR + 500);
    assert!(world.weary(0));
    let text = serde_json::to_string(&world.save()).unwrap();
    let save: Save = serde_json::from_str(&text).unwrap();
    let mut back = World::resume(Arc::new(GameMap::generate(&save.setup)), save).unwrap();
    assert_eq!(back.hash(), world.hash());
    wait(&mut back, 700);
    wait(&mut world, 700);
    assert_eq!(back.hash(), world.hash());
}

/// L'ordinateur prévoit l'hiver, là où il est le plus dur. Sur trois îles : sur une seule, une guerre perdue vide un village.
#[test]
fn bots_are_almost_never_hungry() {
    for home in [Biome::Meadow, Biome::Forest] {
        let (mut hungry, mut steps, mut folk) = (0, 0, 0);
        for seed in ["PROVISION", "GRENIER", "CELLIER"] {
            let mut world = born_in(home, seed);
            world.bots = (0..2).map(|p| Bot::new(p, Level::Normal)).collect();
            while world.tick < FAIR + WINTER && world.winner().is_none() {
                world.step(&[]);
                hungry += u32::from(world.weary(0));
            }
            steps += world.tick;
            folk += world.units.iter().filter(|u| u.owner == 0).count();
        }
        assert!(hungry * 20 < steps, "{home:?} : {hungry} pas sur {steps}");
        assert!(folk > 45, "{home:?} : {folk}");
    }
}
