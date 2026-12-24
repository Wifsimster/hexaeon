//! Les découvertes s'étudient, les traditions se méritent.

use sim::ages::{AGES, craft};
use sim::lore::{CHOICE, EACH};
use sim::works::GOODS;
use sim::{
    Bot, Command, Creed, Event, Gift, Good, Kind, Lesson, Level, Make, MapSize, Mind, Order, Save, Setup, Snag, Target, Task,
    World,
};

fn world() -> World {
    World::new(&Setup::new("SAVOIR", MapSize::Small, 2))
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
    let b = world.buildings.last_mut().unwrap();
    assert_eq!(b.make, make);
    (b.built, b.hp) = (b.whole(), b.full());
    b.id
}

/// Une maison du savoir, et de quoi étudier.
fn school() -> (World, u32) {
    let mut world = world();
    raise(&mut world, Make::Workshop);
    let house = raise(&mut world, Make::Lore);
    world.stock[0] = [5000; GOODS];
    (world, house)
}

/// Le foyer passe tout de suite à l'époque suivante.
fn ascend(world: &mut World) -> Vec<Event> {
    let age = world.age(0);
    while world.peers(0).0 < world.peers(0).1 {
        let id = raise(world, Make::Hut);
        assert_eq!(world.building(id).unwrap().age, age);
    }
    world.stock[0] = [5000; GOODS];
    let hearth = world.buildings[0].id;
    world.step(&order(Command::Rise { building: hearth }));
    let seen = run(world, 1500);
    assert_eq!(world.age(0), age + 1);
    seen
}

fn time(world: &World, house: u32) -> usize {
    let mut twin = World::resume(world.map.clone(), world.save()).unwrap();
    let mut ticks = 0;
    while twin.building(house).unwrap().study.is_some() {
        twin.step(&[]);
        ticks += 1;
    }
    ticks
}

#[test]
fn one_thing_at_a_time_and_it_stays() {
    let (mut world, house) = school();
    let home = world.map.home(0);
    let (one, two) = (Lesson::new(0, 0), Lesson::new(0, 1));
    let (gift, by) = one.find(home).gift;
    let cost = world.may_learn(0, one).unwrap();
    assert!(cost[Good::Lore as usize] > 0 && world.gift(0, gift) == 0);
    world.step(&order(Command::Study { building: house, lesson: one }));
    assert_eq!(world.stock[0][Good::Lore as usize], 5000 - cost[Good::Lore as usize]);
    assert_eq!(world.may_learn(0, one).unwrap_err(), Snag::Underway);
    // La maison est prise : la seconde attend une autre maison, et ne coûte rien.
    world.step(&order(Command::Study { building: house, lesson: two }));
    assert_eq!(world.stock[0][Good::Lore as usize], 5000 - cost[Good::Lore as usize]);
    assert_eq!(world.building(house).unwrap().study.unwrap().lesson, one);
    let ticks = time(&world, house);
    assert!((450..=500).contains(&ticks), "{ticks}");
    let seen = run(&mut world, ticks);
    assert!(seen.contains(&Event::Learned { player: 0, house, lesson: one }));
    assert_eq!((world.gift(0, gift), world.gift(1, gift)), (by, 0));
    assert!(world.mind(0).knows(one) && !world.mind(1).knows(one));
    assert_eq!(world.may_learn(0, one).unwrap_err(), Snag::Known);
    // Une maison plus récente va plus vite.
    world.buildings.iter_mut().find(|b| b.id == house).unwrap().age = 3;
    world.step(&order(Command::Study { building: house, lesson: two }));
    let fast = time(&world, house);
    assert!(fast.abs_diff(500 * 100 / craft(3) as usize) <= 2, "{fast}");
}

#[test]
fn giving_it_up_costs_nothing() {
    let (mut world, house) = school();
    let mut calm = World::resume(world.map.clone(), world.save()).unwrap();
    world.step(&order(Command::Study { building: house, lesson: Lesson::new(0, 3) }));
    run(&mut world, 100);
    world.step(&order(Command::Shelve { building: house }));
    run(&mut calm, 102);
    assert_eq!(world.stock[0], calm.stock[0]);
    assert!(world.building(house).unwrap().study.is_none() && world.may_learn(0, Lesson::new(0, 3)).is_ok());
}

#[test]
fn the_epoch_opens_what_can_be_learned() {
    let (mut world, house) = school();
    let later = Lesson::new(1, 0);
    assert_eq!(world.may_learn(0, later).unwrap_err(), Snag::Later(1));
    world.step(&order(Command::Study { building: house, lesson: later }));
    assert!(world.building(house).unwrap().study.is_none());
    ascend(&mut world);
    world.stock[0] = [5000; GOODS];
    // Ce que l'on n'a pas appris à temps reste à portée.
    assert!(world.may_learn(0, later).is_ok() && world.may_learn(0, Lesson::new(0, 4)).is_ok());
    world.stock[0][Good::Lore as usize] = 0;
    assert_eq!(world.may_learn(0, later).unwrap_err(), Snag::Poor);
}

/// Ce qui arrive du réseau n'est pas toujours vrai.
#[test]
fn nonsense_does_nothing() {
    let (mut world, house) = school();
    let mut calm = World::resume(world.map.clone(), world.save()).unwrap();
    let theirs = world.buildings.iter().find(|b| b.owner == 1).unwrap().id;
    let beyond: Lesson = serde_json::from_str("200").unwrap();
    for (building, lesson) in [(house, beyond), (theirs, Lesson::new(0, 0)), (0, Lesson::new(0, 0)), (9999, Lesson::new(0, 0))] {
        world.step(&order(Command::Study { building, lesson }));
        world.step(&order(Command::Shelve { building }));
        run(&mut calm, 2);
    }
    // Aucune tradition n'a été proposée.
    world.step(&order(Command::Follow { creed: Creed::Wood }));
    calm.step(&[]);
    assert_eq!(world.hash(), calm.hash());
}

/// Ce que l'on a le plus fait se propose ; on en garde une, et l'on n'est pas pressé.
#[test]
fn a_people_remembers_how_it_lived() {
    let (mut world, _) = school();
    let tree = (0..world.land.grid().len()).filter(|&c| world.land.good(c) == Some(Good::Wood));
    let (x, z) = (world.buildings[0].x, world.buildings[0].z);
    let away = |c: &usize| {
        let (cx, cz) = world.land.grid().center(*c);
        (sim::math::length(cx - x, cz - z), *c)
    };
    let tree = tree.min_by_key(away).unwrap();
    for _ in 0..14 {
        world.step(&order(Command::Train { building: 0, kind: Kind::Settler }));
        run(&mut world, 240);
    }
    let units = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    world.step(&order(Command::Use { units, on: Target::Node(tree as u32), after: false }));
    run(&mut world, 9000);
    let seen = ascend(&mut world);
    assert_eq!(seen.iter().filter(|e| **e == Event::Offered(0)).count(), 1);
    let offer = world.mind(0).offer.clone();
    assert_eq!(offer.len(), CHOICE);
    assert!(offer.iter().any(|(c, n)| *c == Creed::Wood && *n > 2000), "{offer:?}");
    // Ce que l'on n'a jamais fait ne se propose pas.
    assert!(offer.iter().all(|(c, n)| *n > 0 && *c != Creed::War && *c != Creed::Trade), "{offer:?}");
    // Rien ne change tant que l'on n'a pas choisi, et l'on ne choisit que parmi les trois.
    world.step(&order(Command::Follow { creed: Creed::Trade }));
    assert!(world.mind(0).creeds.is_empty() && world.gift(0, Gift::Wood) == 0);
    // Une seconde époque sans avoir choisi : on doit alors deux choix, l'un après l'autre.
    ascend(&mut world);
    assert_eq!(world.mind(0).offer, offer);
    world.step(&order(Command::Follow { creed: Creed::Wood }));
    assert!(world.events.contains(&Event::Followed(0, Creed::Wood)) && world.events.contains(&Event::Offered(0)));
    assert_eq!((world.gift(0, Gift::Wood), world.gift(0, Gift::Trail)), (15, 1));
    let next = world.mind(0).offer.clone();
    assert!(next.len() == CHOICE && next.iter().all(|(c, _)| *c != Creed::Wood));
    world.step(&order(Command::Follow { creed: next[1].0 }));
    assert_eq!(world.mind(0).creeds, [Creed::Wood, next[1].0]);
    assert!(world.mind(0).offer.is_empty());
}

/// Une étude, une découverte et un choix en attente se rangent et se reprennent.
#[test]
fn it_all_comes_back_from_a_save() {
    let (mut world, house) = school();
    world.step(&order(Command::Study { building: house, lesson: Lesson::new(0, 0) }));
    run(&mut world, 600);
    ascend(&mut world);
    world.stock[0] = [5000; GOODS];
    world.step(&order(Command::Study { building: house, lesson: Lesson::new(1, EACH - 1) }));
    run(&mut world, 77);
    let text = serde_json::to_string(&world.save()).unwrap();
    let mut back = World::resume(world.map.clone(), serde_json::from_str(&text).unwrap()).unwrap();
    assert!(back.mind(0) == world.mind(0) && !back.mind(0).offer.is_empty());
    assert_eq!(back.building(house).unwrap().study, world.building(house).unwrap().study);
    let (gift, by) = Lesson::new(0, 0).find(world.map.home(0)).gift;
    assert_eq!(back.gift(0, gift), by);
    for tick in 0..900 {
        world.step(&[]);
        back.step(&[]);
        assert_eq!(world.hash(), back.hash(), "au pas {tick}");
    }
    assert!(back.mind(0).knows(Lesson::new(1, EACH - 1)));
}

/// Une partie rangée avant les découvertes s'ouvre, et l'on peut s'y mettre.
#[test]
fn games_from_before_still_open() {
    let (world, house) = school();
    let mut old = serde_json::to_value(world.save()).unwrap();
    old.as_object_mut().unwrap().remove("minds");
    old["buildings"].as_array_mut().unwrap().iter_mut().for_each(|b| _ = b.as_object_mut().unwrap().remove("study"));
    let save: Save = serde_json::from_value(old).unwrap();
    let mut back = World::resume(world.map.clone(), save).unwrap();
    back.step(&order(Command::Study { building: house, lesson: Lesson::new(0, 2) }));
    assert!(back.building(house).unwrap().study.is_some());
}

/// Personne ne voit ce qui s'étudie chez les autres.
#[test]
fn studies_are_secret() {
    let (mut world, house) = school();
    world.step(&order(Command::Study { building: house, lesson: Lesson::new(0, 0) }));
    let (x, z) = (world.building(house).unwrap().x, world.building(house).unwrap().z);
    let spy = world.units.iter_mut().find(|u| u.owner == 1).unwrap();
    (spy.x, spy.z) = (x + 1500, z);
    run(&mut world, 6);
    let seen = world.recall(1, house).expect("il la voit");
    assert!(seen.study.is_none() && world.building(house).unwrap().study.is_some());
}

/// L'ordinateur apprend et choisit, sauf le plus facile, qui n'étudie pas.
#[test]
fn the_computer_learns_too() {
    // Trois îles : sur l'une d'elles, la partie peut finir avant que l'on ait eu le temps d'apprendre.
    let played = |level: Level| {
        ["ECOLIER", "ECOLE1", "ECOLE2"].map(|seed| {
            let mut world = World::new(&Setup::new(seed, MapSize::Medium, 2));
            world.bots = (0..2).map(|p| Bot::new(p, level)).collect();
            while world.winner().is_none() && world.tick < 24_000 {
                world.step(&[]);
            }
            let minds = [0, 1].map(|p| world.mind(p));
            let known = |mind: &Mind| (0..AGES as u8).map(|age| mind.learned(age)).sum::<usize>();
            (minds.map(known), minds.map(|m| m.creeds.len()), minds.map(|m| m.offer.len()))
        })
    };
    let all = played(Level::Normal);
    let sum = |of: fn(&([usize; 2], [usize; 2], [usize; 2])) -> [usize; 2]| all.iter().flat_map(of).sum::<usize>();
    let (known, creeds, waits) = (sum(|g| g.0), sum(|g| g.1), sum(|g| g.2));
    assert!(known >= 9 && creeds >= 3 && waits == 0, "{known} découvertes, {creeds} traditions, {waits} en attente");
    assert!(played(Level::Easy).iter().all(|g| g.0 == [0, 0]));
}

/// Un colon parti étudier ne quitte pas la maison parce qu'une étude commence.
#[test]
fn scholars_keep_working_meanwhile() {
    let (mut world, house) = school();
    let units = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    world.step(&order(Command::Use { units, on: Target::Building(house), after: false }));
    world.step(&order(Command::Study { building: house, lesson: Lesson::new(0, 0) }));
    let before = world.stock[0][Good::Lore as usize];
    run(&mut world, 700);
    assert!(world.stock[0][Good::Lore as usize] > before);
    assert!(world.units.iter().any(|u| u.task == Task::Work(house)));
}
