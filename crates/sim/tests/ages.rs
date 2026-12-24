//! Changer d'époque : au foyer d'abord, puis bâtiment par bâtiment.

use sim::ages::{arms, craft, sorted};
use sim::works::{GOODS, stock};
use sim::{AGES, Command, Event, Good, Kind, Make, MapSize, Order, Rally, Save, Setup, Target, Task, Wait, World};

fn world() -> World {
    World::new(&Setup::new("EPOQUES", MapSize::Small, 2))
}

fn order(command: Command) -> [Order; 1] {
    [Order { player: 0, command }]
}

fn run(world: &mut World, ticks: usize) -> Vec<Event> {
    (0..ticks)
        .flat_map(|_| {
            world.step(&[]);
            world.events.clone()
        })
        .collect()
}

/// Pose et finit un bâtiment près du foyer.
fn raise(world: &mut World, make: Make) -> u32 {
    let (hx, hz) = (world.buildings[0].x, world.buildings[0].z);
    let spots = (3..14).flat_map(|r| (0..24).map(move |a| sim::math::around(hx, hz, a, r * 1024)));
    let (x, z) = spots.into_iter().find(|&(x, z)| world.fits(0, make, x, z).is_ok()).expect("une place");
    let units = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    world.stock[0] = [5000; GOODS];
    world.step(&order(Command::Build { units, make, x, z, turn: 0, after: false }));
    let id = world.buildings.last().unwrap().id;
    let b = world.buildings.iter_mut().find(|b| b.id == id).unwrap();
    assert_eq!(b.make, make);
    (b.built, b.hp) = (b.whole(), b.full());
    id
}

fn hearth(world: &World) -> &sim::Building {
    world.buildings.iter().find(|b| b.owner == 0 && b.make == Make::Hearth).unwrap()
}

/// Un village assez grand pour quitter l'âge de pierre.
fn village() -> (World, Vec<u32>) {
    let mut world = world();
    let all = [Make::Store, Make::Hut, Make::Hut, Make::Workshop, Make::Camp].map(|make| raise(&mut world, make));
    (world, all.to_vec())
}

#[test]
fn the_hearth_leads_and_the_village_follows() {
    let (mut world, houses) = village();
    let (id, hp) = (hearth(&world).id, hearth(&world).full());
    let hut = houses[1];
    // Rien à transformer tant que le foyer n'a pas montré la voie.
    assert_eq!(world.may_rise(world.building(hut).unwrap()).unwrap_err(), Wait::Latest);
    world.stock[0] = [5000; GOODS];
    let cost = hearth(&world).ascent(1);
    world.step(&order(Command::Rise { building: id }));
    assert!(world.events.contains(&Event::Rising(id)));
    assert_eq!(world.stock[0][Good::Lore as usize], 5000 - cost[Good::Lore as usize]);
    // Pendant les travaux, le foyer ne forme personne, et rien d'autre ne change.
    world.step(&order(Command::Train { building: id, kind: Kind::Settler }));
    let seen = run(&mut world, 500);
    assert!(!seen.iter().any(|e| matches!(e, Event::Trained(_))));
    assert_eq!(world.age(0), 0);
    let seen = run(&mut world, 200);
    assert!(seen.contains(&Event::Epoch(0)) && seen.contains(&Event::Risen(id)));
    assert_eq!((world.age(0), world.age(1)), (1, 0));
    assert!(hearth(&world).full() > hp && hearth(&world).hp == hearth(&world).full());

    // Une hutte ne suit que si on le demande, et loge alors plus de monde.
    assert_eq!(world.building(hut).unwrap().age, 0);
    let room = world.people(0).2;
    world.step(&order(Command::Rise { building: hut }));
    assert_eq!(world.people(0).2, room);
    run(&mut world, 400);
    assert_eq!(world.building(hut).unwrap().age, 1);
    assert_eq!(world.people(0).2, room + 1);
    // Ce que l'on bâtit maintenant est déjà de l'époque, et à son prix.
    let new = raise(&mut world, Make::Hut);
    assert_eq!(world.building(new).unwrap().age, 1);
}

#[test]
fn everything_follows_when_asked() {
    let (mut world, houses) = village();
    let id = hearth(&world).id;
    world.step(&order(Command::Renew { on: true }));
    run(&mut world, 100);
    assert!(houses.iter().all(|h| world.building(*h).unwrap().rise.is_none()), "rien ne passe avant le foyer");
    world.buildings.iter_mut().find(|b| b.id == id).unwrap().age = 1;
    // Sans de quoi payer, on attend ; ensuite, jamais plus de deux à la fois.
    world.stock[0] = [0; GOODS];
    run(&mut world, 40);
    let rising = |world: &World| houses.iter().filter(|h| world.building(**h).unwrap().rise.is_some()).count();
    assert_eq!(rising(&world), 0);
    world.stock[0] = [5000; GOODS];
    let mut most = 0;
    for _ in 0..3000 {
        world.step(&[]);
        most = most.max(rising(&world));
    }
    assert_eq!(most, sim::ages::AT_ONCE);
    assert!(houses.iter().all(|h| world.building(*h).unwrap().age == 1));
    assert_eq!(hearth(&world).age, 1, "le foyer, lui, attend qu'on le lui dise");
    // Cela vaut encore une fois la partie reprise, et cesse quand on le dit.
    let kept = World::resume(world.map.clone(), world.save()).unwrap();
    assert!(kept.renews(0) && !kept.renews(1));
    world.step(&order(Command::Renew { on: false }));
    assert!(!world.renews(0));
}

#[test]
fn a_lone_hearth_waits() {
    let mut world = world();
    world.stock[0] = [5000; GOODS];
    assert_eq!(world.may_rise(hearth(&world)).unwrap_err(), Wait::Peers(0, 5));
    let id = hearth(&world).id;
    world.step(&order(Command::Rise { building: id }));
    assert!(hearth(&world).rise.is_none());
    let (mut world, _) = village();
    world.stock[0] = stock([
        (Good::Food, 5000),
        (Good::Wood, 5000),
        (Good::Stone, 5000),
        (Good::Ore, 5000),
        (Good::Tools, 5000),
        (Good::Metal, 5000),
        (Good::Coin, 5000),
    ]);
    assert_eq!(world.may_rise(hearth(&world)).unwrap_err(), Wait::Poor);
}

#[test]
fn giving_up_costs_nothing() {
    let (mut world, _) = village();
    let id = hearth(&world).id;
    world.stock[0] = [900; GOODS];
    let mut calm = World::resume(world.map.clone(), world.save()).unwrap();
    world.step(&order(Command::Rise { building: id }));
    calm.step(&[]);
    assert_ne!(world.stock[0], calm.stock[0]);
    world.step(&order(Command::Renounce { building: id }));
    calm.step(&[]);
    assert!(hearth(&world).rise.is_none());
    assert_eq!(world.stock[0], calm.stock[0]);
}

#[test]
fn what_a_newer_barracks_trains_is_stronger() {
    let (mut world, houses) = village();
    let camp = houses[4];
    let k = world.buildings.iter().position(|b| b.id == camp).unwrap();
    world.buildings[k].age = 2;
    world.stock[0] = [5000; GOODS];
    let slow = Kind::Hunter.trade().time as usize;
    world.step(&order(Command::Train { building: camp, kind: Kind::Hunter }));
    let seen = run(&mut world, slow * 100 / craft(2) as usize + 2);
    let id = seen.iter().find_map(|e| if let Event::Trained(id) = e { Some(*id) } else { None }).expect("déjà formé");
    let u = world.unit(id).unwrap();
    assert_eq!((u.age, u.hp), (2, Kind::Hunter.trade().hp * arms(2) / 100));
    assert!(u.damage() > Kind::Hunter.trade().damage);
}

#[test]
fn a_renewed_camp_outfits_every_hunter() {
    let (mut world, houses) = village();
    let camp = houses[4];
    world.stock[0] = [5000; GOODS];
    world.step(&order(Command::Train { building: camp, kind: Kind::Hunter }));
    let seen = run(&mut world, usize::from(Kind::Hunter.trade().time) + 2);
    let id = seen.iter().find_map(|e| if let Event::Trained(id) = e { Some(*id) } else { None }).expect("déjà formé");
    let k = world.units.iter().position(|u| u.id == id).unwrap();
    // Blessé de moitié, il le reste.
    world.units[k].hp /= 2;
    let was = world.units[k].hp;
    world.buildings[0].age = 1;
    world.step(&order(Command::Rise { building: camp }));
    let seen = run(&mut world, 400);
    let hunters = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Hunter).count() as u32;
    assert!(seen.contains(&Event::Outfitted { house: camp, kind: Kind::Hunter, count: hunters }), "{hunters}");
    let u = world.unit(id).unwrap();
    assert_eq!((u.age, u.hp), (1, was * arms(1) / 100));
    // Ceux que l'on forme ailleurs gardent leur tenue.
    assert!(world.units.iter().filter(|u| u.kind == Kind::Settler).all(|u| u.age == 0));
}

#[test]
fn elders_study_and_bring_it_home() {
    let (mut world, _) = village();
    let lore = raise(&mut world, Make::Lore);
    world.stock[0] = stock([(Good::Food, 2000), (Good::Wood, 2000), (Good::Stone, 2000)]);
    let units: Vec<u32> = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    world.step(&order(Command::Use { units, on: Target::Building(lore), after: false }));
    assert_eq!(world.staff(lore), Make::Lore.form(world.building(lore).unwrap().ground).seats);
    run(&mut world, 1200);
    let known = world.stock[0][Good::Lore as usize];
    assert!((25..90).contains(&known), "{known}");
    // Transformée, elle va plus vite ; en travaux, elle s'arrête.
    let b = world.buildings.iter_mut().find(|b| b.id == lore).unwrap();
    let slow = b.labor();
    b.age = 3;
    assert!(b.labor() < slow);
}

#[test]
fn a_better_store_loses_less() {
    let gathered = |age: u8| {
        let mut world = world();
        world.buildings[0].age = age;
        let tree = (0..world.land.grid().len()).filter(|&c| world.land.good(c) == Some(Good::Wood));
        let (x, z) = (world.buildings[0].x, world.buildings[0].z);
        let away = |c: &usize| {
            let (cx, cz) = world.land.grid().center(*c);
            (sim::math::length(cx - x, cz - z), *c)
        };
        let tree = tree.min_by_key(away).unwrap();
        let units = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
        world.step(&order(Command::Use { units, on: Target::Node(tree as u32), after: false }));
        let before = world.stock[0][Good::Wood as usize];
        run(&mut world, 1200);
        world.stock[0][Good::Wood as usize] - before
    };
    let (stone, medieval) = (gathered(0), gathered(2));
    assert_eq!(medieval, stone * sorted(2) / 100);
}

#[test]
fn every_age_costs_more_and_gives_more() {
    let grounds = sim::Biome::ALL;
    for make in Make::BUILDABLE {
        for ground in grounds {
            for age in 1..AGES as u8 {
                let (was, now) = (make.price(ground, age - 1), make.price(ground, age));
                // La matière d'une époque laisse la place à celle de la suivante ; tout le reste monte.
                let common = Good::ALL.into_iter().filter(|g| g.age() == 0);
                assert!(common.map(|g| g as usize).all(|g| now[g] >= was[g]), "{make:?} {ground:?} {age}");
                assert!(now.iter().sum::<i32>() > was.iter().sum::<i32>());
            }
        }
        assert!((1..AGES as u8).all(|age| make.walls(age) > make.walls(age - 1)));
    }
}

/// Quand l'île n'a plus de minerai, les dernières époques restent à portée : les comptoirs vendent du métal.
#[test]
fn metal_can_be_bought_once_industry_is_here() {
    let mut world = world();
    let hearth = world.buildings[0].id;
    let sells = |w: &World| w.posts.iter().filter(|p| p.sells(Good::Metal)).count();
    // On passe tout de suite à l'âge médiéval.
    world.buildings[0].age = 2;
    (0..7).for_each(|_| {
        let id = raise(&mut world, Make::Hut);
        assert_eq!(world.building(id).unwrap().age, 2);
    });
    world.stock[0] = [5000; GOODS];
    assert_eq!(sells(&world), 0);
    world.step(&order(Command::Rise { building: hearth }));
    let seen = run(&mut world, 1300);
    assert!(seen.contains(&Event::Epoch(0)) && seen.contains(&Event::Wares(Good::Metal)));
    assert_eq!(sells(&world), world.posts.len());
    // Et cela se retient.
    let back = World::resume(world.map.clone(), world.save()).unwrap();
    assert!(back.posts == world.posts);
}

/// Deux machines qui reçoivent les mêmes ordres changent d'époque au même pas, et une partie reprise en pleins travaux aussi.
#[test]
fn everyone_agrees_on_the_new_age() {
    let (mut one, houses) = village();
    let mut two = World::resume(one.map.clone(), one.save()).unwrap();
    one.stock[0] = [5000; GOODS];
    two.stock[0] = [5000; GOODS];
    let orders = [Command::Rise { building: hearth(&one).id }, Command::Rise { building: houses[0] }];
    for command in orders {
        one.step(&order(command.clone()));
        two.step(&order(command));
    }
    run(&mut one, 100);
    run(&mut two, 100);
    let text = serde_json::to_string(&two.save()).unwrap();
    let mut two = World::resume(one.map.clone(), serde_json::from_str(&text).unwrap()).unwrap();
    assert!(hearth(&two).rise.is_some());
    for tick in 0..900 {
        one.step(&[]);
        two.step(&[]);
        assert_eq!((one.hash(), one.age(0)), (two.hash(), two.age(0)), "au pas {tick}");
    }
    assert_eq!(two.age(0), 1);
}

/// Une partie rangée avant le savoir n'a que sept matières.
#[test]
fn games_from_before_still_open() {
    let mut world = world();
    let settler = world.units.iter().find(|u| u.kind == Kind::Settler).unwrap().id;
    world.step(&order(Command::Rally { buildings: vec![0], to: Rally { x: 0, z: 0, on: None } }));
    let mut old = serde_json::to_value(world.save()).unwrap();
    old.as_object_mut().unwrap().remove("goods");
    let cut = |v: &mut serde_json::Value| v.as_array_mut().unwrap().truncate(7);
    for list in ["stock", "enough", "rates"] {
        old[list].as_array_mut().unwrap().iter_mut().for_each(cut);
    }
    for u in old["units"].as_array_mut().unwrap() {
        cut(&mut u["load"]);
        u.as_object_mut().unwrap().remove("age");
    }
    for b in old["buildings"].as_array_mut().unwrap() {
        b.as_object_mut().unwrap().retain(|k, _| k != "age" && k != "rise");
    }
    let save: Save = serde_json::from_value(old).unwrap();
    let mut back = World::resume(world.map.clone(), save).unwrap();
    assert_eq!(back.stock, world.stock);
    assert!(!back.full(0, Good::Lore));
    assert_eq!(back.unit(settler).unwrap().task, Task::Idle);
    for _ in 0..50 {
        back.step(&[]);
        world.step(&[]);
    }
    assert_eq!(back.hash(), world.hash());
}
