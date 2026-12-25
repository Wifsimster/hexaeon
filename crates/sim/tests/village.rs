//! La première boucle : récolter, bâtir où l'on veut, se battre.

use sim::math::length;
use sim::terrain::Deposit;
use sim::works::{ENOUGH, GOODS, stock};
use sim::{
    Biome, Bot, Command, Fog, Good, Kind, Level, Make, MapSize, No, Order, Rally, Rules, Setup, Target, Task, Unit, Walk, World,
};

/// La première île de ce nom où l'on naît dans la prairie : les prix y sont ceux des tables.
fn world(seed: &str) -> World {
    born_in(Biome::Meadow, seed)
}

fn born_in(home: Biome, seed: &str) -> World {
    let worlds = (0..200).map(|k| World::new(&Setup::new(format!("{seed}{k}"), MapSize::Small, 2)));
    worlds.into_iter().find(|w| w.map.home(0) == home).expect("un départ sur ce terrain")
}

fn order(world: &mut World, command: Command) {
    world.step(&[Order { player: 0, command }]);
}

fn wait(world: &mut World, ticks: u32) {
    for _ in 0..ticks {
        world.step(&[]);
    }
}

fn settlers(world: &World) -> Vec<u32> {
    world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect()
}

fn hearth(world: &World, player: u8) -> (u32, i32, i32) {
    let b = world.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth).unwrap();
    (b.id, b.x, b.z)
}

/// La case la plus proche du foyer où l'on trouve ceci.
fn node(world: &World, good: Good) -> u32 {
    let (_, x, z) = hearth(world, 0);
    let grid = world.land.grid();
    let cells = (0..grid.len()).filter(|&c| world.land.good(c) == Some(good));
    let away = |c: &usize| length(grid.center(*c).0 - x, grid.center(*c).1 - z);
    cells.min_by_key(away).unwrap() as u32
}

/// Un endroit où ce bâtiment tient, à peu près à cette distance du foyer.
fn room(world: &World, make: Make, from: i32) -> (i32, i32) {
    let (_, x, z) = hearth(world, 0);
    let spots = (0..12).flat_map(|ring| (0..24).map(move |a| sim::math::around(x, z, a, from + ring * 500)));
    let mut free = spots.filter(|(x, z)| world.land.fits(make, *x, *z).is_ok());
    free.next().expect("de la place près du foyer")
}

fn rich(world: &mut World) {
    world.stock[0] = [5000; GOODS];
}

fn build(world: &mut World, units: Vec<u32>, make: Make) -> u32 {
    let (x, z) = room(world, make, 3000);
    order(world, Command::Build { units, make, x, z, turn: 40, after: false });
    let site = world.buildings.last().unwrap();
    assert_eq!((site.make, site.x, site.z, site.turn), (make, x, z, 40));
    site.id
}

fn finish(world: &mut World, site: u32) {
    for _ in 0..4000 {
        world.step(&[]);
        if world.building(site).unwrap().done() {
            return;
        }
    }
    panic!("le chantier n'avance pas : {:?}", world.building(site));
}

#[test]
fn everything_can_be_gathered_and_carried_home() {
    for good in [Good::Food, Good::Wood, Good::Stone, Good::Ore] {
        let mut world = world("RECOLTE");
        let before = world.stock[0];
        let on = Target::Node(node(&world, good));
        let units = settlers(&world);
        order(&mut world, Command::Use { units, on, after: false });
        wait(&mut world, 1200);
        let won = world.stock[0][good as usize] - before[good as usize];
        assert!(won >= 60, "{good:?} : {won} en une minute à six");
        assert!(world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).all(|u| !u.idle()), "{good:?}");
    }
}

#[test]
fn an_empty_deposit_opens_the_way_and_the_work_goes_on() {
    let mut world = world("RECOLTE");
    let cell = node(&world, Good::Food);
    world.land.left[cell as usize] = 15;
    let units = settlers(&world);
    order(&mut world, Command::Use { units, on: Target::Node(cell), after: false });
    wait(&mut world, 1500);
    assert_eq!(world.land.terrain.deposit[cell as usize], Deposit::None);
    assert!(world.land.terrain.walkable(cell as usize));
    let busy = |u: &Unit| matches!(u.task, Task::Gather(c, Good::Food) if c != cell);
    assert!(world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).all(busy));
}

#[test]
fn a_building_fits_anywhere_but_not_on_anything() {
    // L'île est connue d'avance : seul compte ici ce qu'il y a au sol.
    let rules = Rules { fog: Fog::Charted, ..Rules::default() };
    let mut world = World::new(&Setup { rules, ..Setup::new("POSE", MapSize::Small, 2) });
    rich(&mut world);
    let (x, z) = room(&world, Make::Hut, 3000);
    // Pas de grille : quelques millimètres plus loin conviennent aussi bien.
    for d in [0, 7, 13, 40] {
        assert_eq!(world.can_place(0, Make::Hut, x + d, z), Ok(()), "{d}");
    }
    let (_, hx, hz) = hearth(&world, 0);
    assert_eq!(world.can_place(0, Make::Hut, hx + 1500, hz), Err(No::Crowded));
    assert_eq!(world.can_place(0, Make::Hut, -500, -500), Err(No::Water));
    let wood = world.land.grid().center(node(&world, Good::Wood) as usize);
    assert_eq!(world.can_place(0, Make::Hut, wood.0, wood.1), Err(No::Trees));
    let ore = world.land.grid().center(node(&world, Good::Ore) as usize);
    assert_eq!(world.can_place(0, Make::Hut, ore.0, ore.1), Err(No::Deposit));
    assert_eq!(world.can_place(0, Make::Barracks, x, z), Err(No::Needs(Make::Smelter)));
    world.stock[0] = [0; GOODS];
    assert_eq!(world.can_place(0, Make::Hut, x, z), Err(No::Poor));
    let before = world.buildings.len();
    let units = settlers(&world);
    order(&mut world, Command::Build { units, make: Make::Hut, x, z, turn: 0, after: false });
    assert_eq!(world.buildings.len(), before);
}

/// On serre un village au plus près : personne n'y reste enfermé, et l'on va toujours d'un bout à l'autre.
#[test]
fn a_dense_village_never_traps_anyone() {
    for seed in ["DENSE1", "DENSE2", "DENSE3", "DENSE4"] {
        let mut world = world(seed);
        rich(&mut world);
        let (_, hx, hz) = hearth(&world, 0);
        let crew = settlers(&world);
        for a in 0..24 * 14 {
            let make = [Make::Hut, Make::Tower, Make::Camp][a as usize % 3];
            let (x, z) = sim::math::around(hx, hz, a * 5, 2700 + a * 37);
            if world.can_place(0, make, x, z).is_ok() {
                order(&mut world, Command::Build { units: vec![crew[0]], make, x, z, turn: 0, after: false });
            }
        }
        assert!(world.buildings.len() > 15, "{seed} : {} bâtiments", world.buildings.len());
        wait(&mut world, 60);
        for u in world.units.iter().filter(|u| u.owner == 0) {
            for b in world.buildings.iter().filter(|b| b.make.solid()) {
                let inside = b.make.plan().radius - length(u.x - b.x, u.z - b.z);
                assert!(inside < 0, "{seed} : {} est dans un mur de {inside}", u.id);
            }
        }
        let everyone: Vec<u32> = world.units.iter().filter(|u| u.owner == 0).map(|u| u.id).collect();
        let (_, fx, fz) = hearth(&world, 1);
        let half = ((hx + fx) / 2, (hz + fz) / 2);
        for (x, z) in [half, (hx + 1800, hz), half] {
            order(&mut world, Command::Move { units: everyone.clone(), x, z, how: Walk::Go, after: false });
            let mut ticks = 0;
            while world.units.iter().any(|u| u.goal.is_some()) {
                world.step(&[]);
                ticks += 1;
                assert!(ticks < 3000, "{seed} : ils tournent en rond");
            }
            // La place exacte peut être bâtie : on regarde s'ils sont ensemble, pas où.
            let all: Vec<&Unit> = everyone.iter().map(|id| world.unit(*id).unwrap()).collect();
            let apart = all.iter().map(|u| length(u.x - all[0].x, u.z - all[0].z)).max().unwrap();
            assert!(apart < 9000, "{seed} : un groupe s'est perdu, à {apart}");
        }
    }
}

/// Du minerai à l'arme : fonderie, atelier, caserne, guerrier.
#[test]
fn ore_becomes_a_warrior() {
    let mut world = world("FORGE");
    rich(&mut world);
    let crew = settlers(&world);
    let smelter_first = room(&world, Make::Smelter, 3000);
    assert_eq!(world.can_place(0, Make::Smelter, smelter_first.0, smelter_first.1), Err(No::Needs(Make::Workshop)));
    let workshop = build(&mut world, crew.clone(), Make::Workshop);
    finish(&mut world, workshop);
    let smelter = build(&mut world, crew.clone(), Make::Smelter);
    finish(&mut world, smelter);
    wait(&mut world, 5);
    // Ceux qui ont bâti s'y mettent d'eux-mêmes, autant qu'il y a de places.
    assert_eq!(world.staff(smelter), Make::Smelter.form(Biome::Meadow).seats);
    let on = Target::Building(workshop);
    order(&mut world, Command::Use { units: vec![crew[4], crew[5]], on, after: false });
    world.stock[0] = stock([(Good::Food, 500), (Good::Wood, 400), (Good::Stone, 200), (Good::Ore, 200), (Good::Tools, 10)]);
    wait(&mut world, 1500);
    let [_, wood, stone, ore, tools, metal, ..] = world.stock[0];
    assert!(metal >= 15 && tools >= 20 && ore < 200 && stone < 200 && wood < 400, "{:?}", world.stock[0]);
    let barracks = build(&mut world, crew.clone(), Make::Barracks);
    finish(&mut world, barracks);
    // De quoi manger le temps de le former : un village affamé ne forme personne.
    world.stock[0] = stock([(Good::Food, 150), (Good::Tools, 10), (Good::Metal, 15)]);
    order(&mut world, Command::Train { building: barracks, kind: Kind::Warrior });
    assert_eq!(world.stock[0], stock([(Good::Food, 100)]));
    wait(&mut world, 400);
    assert_eq!(world.units.iter().filter(|u| u.kind == Kind::Warrior).count(), 1);
}

#[test]
fn builders_go_back_to_what_they_did() {
    let mut world = world("RETOUR");
    rich(&mut world);
    let crew = settlers(&world);
    let on = Target::Node(node(&world, Good::Wood));
    order(&mut world, Command::Use { units: crew.clone(), on, after: false });
    wait(&mut world, 100);
    let hut = build(&mut world, vec![crew[0], crew[1]], Make::Hut);
    finish(&mut world, hut);
    wait(&mut world, 3);
    assert!(crew.iter().all(|id| matches!(world.unit(*id).unwrap().task, Task::Gather(_, Good::Wood))));
}

/// Réparer coûte la moitié du prix, s'arrête quand on n'a plus de quoi, passe au voisin abîmé, puis rend chacun à son travail.
#[test]
fn a_workshop_stops_when_the_reserve_is_full() {
    let mut world = world("RESERVE");
    rich(&mut world);
    let crew = settlers(&world);
    let shop = build(&mut world, crew.clone(), Make::Workshop);
    finish(&mut world, shop);
    let tools = |world: &World| world.stock[0][Good::Tools as usize];
    world.stock[0][Good::Tools as usize] = 0;
    order(&mut world, Command::Enough { good: Good::Tools, most: 20 });
    wait(&mut world, 6000);
    let full = tools(&world);
    assert!((20..=30).contains(&full), "{full}");
    let stone = world.stock[0][Good::Stone as usize];
    wait(&mut world, 1000);
    assert_eq!((tools(&world), world.stock[0][Good::Stone as usize]), (full, stone));
    // On en dépense : le travail reprend tout seul.
    world.stock[0][Good::Tools as usize] = 0;
    wait(&mut world, 1500);
    assert!(tools(&world) >= 10);
    // On ne plafonne pas ce qui sort du sol, et un nombre absurde ne casse rien.
    order(&mut world, Command::Enough { good: Good::Wood, most: 0 });
    order(&mut world, Command::Enough { good: Good::Tools, most: i32::MIN });
    let most = |g: Good| if g == Good::Tools { 0 } else { [i32::MAX, ENOUGH][usize::from(g.crafted())] };
    assert_eq!(world.enough[0], Good::ALL.map(most));
}

#[test]
fn a_damaged_building_is_mended_for_half_its_price() {
    let mut world = world("SOIN");
    rich(&mut world);
    let crew = settlers(&world);
    let huts = [0, 1].map(|_| {
        let hut = build(&mut world, crew.clone(), Make::Hut);
        finish(&mut world, hut);
        hut
    });
    let on = Target::Node(node(&world, Good::Stone));
    order(&mut world, Command::Use { units: crew.clone(), on, after: false });
    wait(&mut world, 20);
    let wound = |world: &mut World, id: u32, hp: i32| world.buildings.iter_mut().find(|b| b.id == id).unwrap().hp = hp;
    let hp = |world: &World, id: u32| world.building(id).unwrap().hp;
    let full = Make::Hut.plan().hp;
    wound(&mut world, huts[0], 1);
    assert_eq!(world.building(huts[0]).unwrap().repairs(full), Make::Hut.mending(Biome::Meadow, 0));
    assert_eq!(Make::Hut.mending(Biome::Meadow, 0), stock([(Good::Wood, 25)]));
    world.stock[0] = stock([(Good::Wood, 10)]);
    order(&mut world, Command::Use { units: crew[..2].to_vec(), on: Target::Building(huts[0]), after: false });
    wait(&mut world, 1500);
    let stopped = hp(&world, huts[0]);
    assert!((full / 3..full / 2).contains(&stopped), "{stopped}");
    assert_eq!(world.stock[0][Good::Wood as usize], 0);
    // Le bois arrive : on reprend tout seul. Personne n'a parlé de l'autre hutte.
    wound(&mut world, huts[1], full - 40);
    world.stock[0][Good::Wood as usize] = 100;
    wait(&mut world, 1500);
    assert_eq!(huts.map(|id| hp(&world, id)), [full, full - 40]);
    assert!((80..90).contains(&world.stock[0][Good::Wood as usize]), "{:?}", world.stock[0]);
    assert!(crew.iter().all(|id| matches!(world.unit(*id).unwrap().task, Task::Gather(_, Good::Stone))));
}

#[test]
fn no_room_no_newcomer_and_the_rally_point_gives_work() {
    let mut world = world("FOYER");
    let (id, ..) = hearth(&world, 0);
    let cell = node(&world, Good::Wood);
    let (x, z) = world.land.grid().center(cell as usize);
    order(&mut world, Command::Rally { buildings: vec![id], to: Rally { x, z, on: Some(Target::Node(cell)) } });
    order(&mut world, Command::Train { building: id, kind: Kind::Settler });
    wait(&mut world, 250);
    let newest = world.units.iter().filter(|u| u.owner == 0).max_by_key(|u| u.id).unwrap();
    assert!(matches!(newest.task, Task::Gather(_, Good::Wood)), "{newest:?}");
    rich(&mut world);
    for _ in 0..4 {
        wait(&mut world, 1200);
        for _ in 0..5 {
            order(&mut world, Command::Train { building: id, kind: Kind::Settler });
        }
    }
    let (here, _, room) = world.people(0);
    assert_eq!((here, room), (15, 15));
}

#[test]
fn an_army_takes_a_hearth_and_wins() {
    let mut world = world("ASSAUT");
    rich(&mut world);
    let crew = settlers(&world);
    for _ in 0..4 {
        build(&mut world, crew.clone(), Make::Hut);
    }
    let camp = build(&mut world, crew.clone(), Make::Camp);
    finish(&mut world, camp);
    let (_, x, z) = hearth(&world, 1);
    for _ in 0..5 {
        for _ in 0..5 {
            order(&mut world, Command::Train { building: camp, kind: Kind::Hunter });
        }
        wait(&mut world, 1500);
    }
    let army: Vec<u32> = world.units.iter().filter(|u| u.owner == 0 && u.kind.soldier()).map(|u| u.id).collect();
    assert!(army.len() >= 20, "{}", army.len());
    order(&mut world, Command::Move { units: army, x, z, how: Walk::March, after: false });
    let mut ticks = 0;
    while world.winner().is_none() {
        world.step(&[]);
        ticks += 1;
        assert!(ticks < 6000, "l'assaut s'enlise");
    }
    assert_eq!((world.winner(), world.out.clone()), (Some(0), vec![false, true]));
    assert!(world.units.iter().all(|u| u.owner == 0) && world.buildings.iter().all(|b| b.owner == 0));
}

#[test]
fn a_site_can_be_given_back() {
    let mut world = world("RENDU");
    let before = world.stock[0];
    let crew = settlers(&world);
    let hut = build(&mut world, crew, Make::Hut);
    assert_ne!(world.stock[0], before);
    let b = world.building(hut).unwrap();
    let (x, z) = (b.x, b.z);
    order(&mut world, Command::Raze { building: hut });
    assert_eq!((world.stock[0], world.building(hut)), (before, None));
    assert_eq!(world.can_place(0, Make::Hut, x, z), Ok(()));
    let (id, ..) = hearth(&world, 0);
    order(&mut world, Command::Raze { building: id });
    assert!(world.building(id).is_some(), "on ne démolit pas son foyer");
}

/// Des ordinateurs seuls : personne ne bute sur rien, les ordres s'enchaînent, et quelqu'un finit par gagner.
#[test]
fn bots_play_whole_games() {
    let mut told = String::new();
    for (seed, size, players, level) in [
        ("ROBOT1", MapSize::Small, 2, Level::Normal),
        ("ROBOT2", MapSize::Small, 2, Level::Hard),
        ("ROBOT3", MapSize::Medium, 3, Level::Hard),
        ("ROBOT4", MapSize::Large, 4, Level::Hard),
    ] {
        let setup = Setup { rules: Rules { levels: level.into(), ..Rules::default() }, ..Setup::new(seed, size, players) };
        let mut world = World::new(&setup);
        world.bots = (0..players).map(|p| Bot::new(p, level)).collect();
        let (mut slowest, mut all_of_it) = (0, 0);
        while world.winner().is_none() && world.tick < 20 * 60 * 60 {
            let start = std::time::Instant::now();
            world.step(&[]);
            let took = start.elapsed().as_micros();
            (slowest, all_of_it) = (slowest.max(took), all_of_it + took);
            if world.tick.is_multiple_of(2400) {
                let line = |p: u8| {
                    let mine = |k: Kind| world.units.iter().filter(|u| u.owner == p && u.kind == k).count();
                    let homes = world.buildings.iter().filter(|b| b.owner == p).count();
                    let idle = world.units.iter().filter(|u| u.owner == p && u.kind == Kind::Settler && u.idle()).count();
                    let [s, h, w, c, r, e] = Kind::ALL.map(mine);
                    format!("{s}+{h}+{w}+{r}+{e}+{c}/{homes}({idle}) {:?}", world.stock[p as usize])
                };
                let all: Vec<String> = (0..players).map(line).collect();
                told += &format!("{seed} {} min : {}\n", world.tick / 1200, all.join(" | "));
            }
        }
        told += &format!(
            "{seed} : gagnant {:?} après {} min, un pas : {} µs, au pire {slowest}\n",
            world.winner(),
            world.tick / 1200,
            all_of_it / u128::from(world.tick)
        );
        println!("{told}");
        told.clear();
        assert!(world.winner().is_some(), "{seed} : personne ne gagne en une heure");
    }
}

/// Le même bouton ne bâtit pas la même chose partout, et l'on n'y dépense pas les mêmes matières.
#[test]
fn a_building_takes_the_shape_of_its_ground() {
    for home in Biome::INLAND {
        let mut world = born_in(home, "SOL");
        rich(&mut world);
        let crew = settlers(&world);
        for make in [Make::Workshop, Make::Smelter, Make::Tower] {
            let before = world.stock[0];
            let site = build(&mut world, crew.clone(), make);
            let b = world.building(site).unwrap().clone();
            assert_eq!(b.ground, world.land.ground(b.x, b.z));
            let paid: Vec<i32> = before.iter().zip(&world.stock[0]).map(|(a, b)| a - b).collect();
            assert_eq!(paid, b.form().cost, "{make:?} {home:?}");
            finish(&mut world, site);
            world.stock[0] = before;
        }
    }
    // Au volcan, la terre chauffe le four et le basalte fait les outils.
    let wood = |make: Make, ground: Biome| make.form(ground).recipe.as_ref().unwrap().takes[Good::Wood as usize];
    assert!([Make::Workshop, Make::Smelter].iter().all(|m| wood(*m, Biome::Volcano) == 0 && wood(*m, Biome::Meadow) > 0));
}

/// La tourbe se ramasse comme du bois.
#[test]
fn peat_is_wood() {
    let mut world = born_in(Biome::Marsh, "TOURBE");
    let grid = world.land.grid();
    let home = world.map.starts[0];
    let peat =
        (0..grid.len()).filter(|&c| world.land.terrain.deposit[c] == Deposit::Peat).min_by_key(|&c| grid.distance(c, home));
    let (crew, on) = (settlers(&world), Target::Node(peat.unwrap() as u32));
    let before = world.stock[0];
    order(&mut world, Command::Use { units: crew, on, after: false });
    wait(&mut world, 1500);
    assert!(
        world.stock[0][Good::Wood as usize] > before[Good::Wood as usize] && world.stock[0][Good::Food as usize] <= before[0]
    );
}

#[test]
fn whoever_mends_an_empty_workshop_stays_to_work_there() {
    let mut world = world("ATELIER");
    rich(&mut world);
    let all = settlers(&world);
    let shop = build(&mut world, all[..2].to_vec(), Make::Workshop);
    finish(&mut world, shop);
    // Tout le monde ailleurs, et l'atelier abîmé.
    let wood = node(&world, Good::Wood);
    order(&mut world, Command::Use { units: all.clone(), on: Target::Node(wood), after: false });
    let hurt = world.buildings.iter_mut().find(|b| b.id == shop).unwrap();
    hurt.hp -= 40;
    assert_eq!(world.staff(shop), 0);
    order(&mut world, Command::Use { units: all[..3].to_vec(), on: Target::Building(shop), after: false });
    wait(&mut world, 1200);
    assert!(!world.building(shop).unwrap().hurt());
    // Un seul y reste : les autres retournent à leur bois.
    assert_eq!(world.staff(shop), 1);
    let cut = |id: &&u32| matches!(world.unit(**id).unwrap().task, Task::Gather(_, Good::Wood));
    assert_eq!(all[..3].iter().filter(cut).count(), 2);
}
