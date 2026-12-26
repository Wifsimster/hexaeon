//! La marche en rang : une troupe mêlée arrive ensemble, ceux qui cognent devant ; elle se défait dès que l'on se bat.

use std::sync::Arc;

use sim::grid::HEX;
use sim::math::length;
use sim::{Biome, Bot, Command, Fog, GameMap, Kind, Level, MapSize, Order, Rules, Setup, Target, Task, Unit, Walk, World};

/// Trois minutes : assez pour traverser une petite île au pas d'un engin.
const LONG: u32 = 3600;

/// Une île sans bêtes, où l'on n'a pas encore d'armée, et les deux foyers.
fn field(seed: &str) -> (World, (i32, i32), (i32, i32)) {
    let map = GameMap::generate(&Setup::new(seed, MapSize::Medium, 2));
    let mut world = World::on(Arc::new(map), Rules { fog: Fog::Clear, ..Rules::default() });
    world.units.clear();
    world.fauna.beasts.clear();
    let at = |p: u8| world.buildings.iter().find(|b| b.owner == p).map(|b| (b.x, b.z)).unwrap();
    let (home, goal) = (at(0), at(1));
    (world, home, goal)
}

fn army(world: &mut World, owner: u8, (x, z): (i32, i32), kinds: &[(Kind, usize)]) -> Vec<u32> {
    let mut ids = Vec::new();
    for &(kind, n) in kinds {
        for _ in 0..n {
            ids.push(world.enlist(owner, (kind, Biome::Meadow, 3), (x, z)));
        }
    }
    wait(world, 60);
    ids
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

fn order(world: &mut World, command: Command) {
    world.step(&[Order { player: 0, command }]);
}

fn toward(a: (i32, i32), b: (i32, i32), far: i32) -> (i32, i32) {
    let whole = i64::from(length(b.0 - a.0, b.1 - a.1));
    let at = |a: i32, b: i32| a + (i64::from(b - a) * i64::from(far) / whole) as i32;
    (at(a.0, b.0), at(a.1, b.1))
}

fn of<'a>(world: &'a World, ids: &'a [u32]) -> impl Iterator<Item = &'a Unit> {
    ids.iter().filter_map(|id| world.unit(*id))
}

const MIXED: [(Kind, usize); 4] = [(Kind::Warrior, 6), (Kind::Hunter, 5), (Kind::Rider, 4), (Kind::Engine, 3)];

/// Quand chacun arrive, en pas, dans l'ordre de `ids`.
fn arrivals(world: &mut World, ids: &[u32]) -> Vec<u32> {
    let mut when = vec![0; ids.len()];
    for tick in 1..LONG {
        world.step(&[]);
        for (k, u) in of(world, ids).enumerate() {
            if when[k] == 0 && u.idle() {
                when[k] = tick;
            }
        }
        if when.iter().all(|t| *t > 0) {
            break;
        }
    }
    when
}

/// La même troupe part vers le village d'en face, en rang ou non.
fn crossing(seed: &str, ranked: bool) -> (World, Vec<u32>) {
    let (mut world, home, goal) = field(seed);
    let units = army(&mut world, 0, toward(home, goal, 5 * HEX), &MIXED);
    let (x, z) = toward(goal, home, 16 * HEX);
    order(&mut world, Command::Move { units: units.clone(), x, z, how: Walk::March, after: false });
    if !ranked {
        order(&mut world, Command::Rush { units: units.clone() });
    }
    (world, units)
}

#[test]
fn a_mixed_army_arrives_together() {
    let (mut apart, mut last) = ([0; 2], [0; 2]);
    for seed in ["RANG0", "RANG1", "RANG2", "RANG3", "RANG4", "RANG5"] {
        for (way, ranked) in [true, false].into_iter().enumerate() {
            let (mut world, ids) = crossing(seed, ranked);
            let when = arrivals(&mut world, &ids);
            wait(&mut world, 4);
            assert!(when.iter().all(|t| *t > 0), "{seed}: tous arrivent");
            assert!(of(&world, &ids).all(|u| u.troop == 0 && u.pace == 0), "arrivés, ils sont libres");
            let (first, end) = (when.iter().min().unwrap(), when.iter().max().unwrap());
            apart[way] += end - first;
            last[way] += end;
        }
    }
    assert!(apart[0] * 3 < apart[1], "du premier au dernier : {} contre {}", apart[0], apart[1]);
    assert!(last[0] * 100 < last[1] * 112, "s'attendre ne coûte guère : {} contre {}", last[0], last[1]);
}

/// Ce que chacun a devant lui jusqu'au village d'en face, en moyenne, pour ceux de ce métier.
fn ahead(world: &World, ids: &[u32], kind: Kind) -> i32 {
    let goal = world.buildings.iter().find(|b| b.owner == 1).map(|b| (b.x, b.z)).unwrap();
    let left: Vec<i32> = of(world, ids).filter(|u| u.kind == kind).map(|u| length(u.x - goal.0, u.z - goal.1)).collect();
    left.iter().sum::<i32>() / left.len() as i32
}

#[test]
fn those_who_strike_go_first_and_those_who_shoot_go_last() {
    let mut right = 0;
    for seed in ["RANG0", "RANG1", "RANG2", "RANG3", "RANG4", "RANG5"] {
        let (mut world, ids) = crossing(seed, true);
        let ordered = |w: &World| {
            let [front, middle, back] = [Kind::Warrior, Kind::Engine, Kind::Hunter].map(|kind| ahead(w, &ids, kind));
            front < middle && middle < back
        };
        wait(&mut world, 350);
        right += i32::from(ordered(&world));
        arrivals(&mut world, &ids);
        right += i32::from(ordered(&world));
    }
    assert!(right >= 10, "{right} fois sur 12, en chemin puis arrivés");
}

#[test]
fn ranks_break_when_the_fight_begins() {
    let (mut world, ids) = crossing("RANG0", true);
    wait(&mut world, 300);
    assert!(of(&world, &ids).all(|u| u.pace > 0 && u.troop > 0));
    let (x, z) = of(&world, &ids[..1]).map(|u| (u.x, u.z)).next().unwrap();
    let foe = world.enlist(1, (Kind::Warrior, Biome::Meadow, 3), (x + 3 * HEX, z));
    wait(&mut world, 30);
    assert!(of(&world, &ids).all(|u| u.pace == 0), "au premier ennemi, chacun court");
    while world.unit(foe).is_some() {
        wait(&mut world, 1);
        assert!(world.tick < LONG);
    }
    wait(&mut world, 40);
    let marching = of(&world, &ids).filter(|u| matches!(u.task, Task::March(_))).count();
    assert!(marching > 12 && of(&world, &ids).all(|u| u.troop > 0), "puis ils se remettent en rang");
}

#[test]
fn who_only_passes_runs_from_the_blows() {
    let (mut world, home, goal) = field("RANG1");
    let units = army(&mut world, 0, toward(home, goal, 5 * HEX), &MIXED);
    let (x, z) = toward(goal, home, 16 * HEX);
    order(&mut world, Command::Move { units: units.clone(), x, z, how: Walk::Go, after: false });
    wait(&mut world, 100);
    assert!(of(&world, &units).all(|u| u.troop > 0));
    let (x, z) = of(&world, &units).map(|u| (u.x, u.z)).last().unwrap();
    world.enlist(1, (Kind::Hunter, Biome::Meadow, 3), (x - 2 * HEX, z));
    wait(&mut world, 60);
    assert!(of(&world, &units).all(|u| u.troop == 0 && matches!(u.task, Task::Go(_))));
}

#[test]
fn only_an_army_of_many_paces_keeps_ranks() {
    let (mut world, home, goal) = field("RANG2");
    let at = toward(home, goal, 5 * HEX);
    let (alike, people) = (army(&mut world, 0, at, &[(Kind::Warrior, 5)]), army(&mut world, 0, at, &[(Kind::Settler, 4)]));
    let (x, z) = toward(goal, home, 16 * HEX);
    let go = |units: &[u32], after| Command::Move { units: units.to_vec(), x, z, how: Walk::March, after };
    order(&mut world, go(&alike, false));
    order(&mut world, go(&people, false));
    assert!(world.units.iter().all(|u| u.troop == 0), "du même pas, personne n'attend personne");
    // Ensemble, les colons marchent sous escorte.
    let all = [alike.clone(), people.clone()].concat();
    order(&mut world, go(&all, false));
    let troop = world.unit(all[0]).unwrap().troop;
    assert!(troop > 0 && of(&world, &all).all(|u| u.troop == troop));
    // Un ordre de plus pour la suite ne les sépare pas ; un nouvel ordre à l'un d'eux, si.
    order(&mut world, go(&all, true));
    assert!(of(&world, &all).all(|u| u.troop == troop));
    order(&mut world, Command::Stop { units: vec![all[0]] });
    assert_eq!(world.unit(all[0]).unwrap().troop, 0);
    assert!(of(&world, &all[1..]).all(|u| u.troop == troop));
}

#[test]
fn an_assault_walks_up_together_then_charges() {
    let (mut world, home, goal) = field("RANG3");
    let units = army(&mut world, 0, toward(goal, home, 24 * HEX), &MIXED);
    let hearth = world.buildings.iter().find(|b| b.owner == 1).map(|b| b.id).unwrap();
    order(&mut world, Command::Use { units: units.clone(), on: Target::Building(hearth), after: false });
    wait(&mut world, 60);
    assert!(of(&world, &units).all(|u| u.pace > 0), "en chemin, tous ensemble");
    let mut near = i32::MAX;
    while of(&world, &units).any(|u| u.pace > 0) {
        near = of(&world, &units).map(|u| length(u.x - goal.0, u.z - goal.1)).min().unwrap();
        wait(&mut world, 1);
        assert!(world.tick < LONG);
    }
    assert!((8 * HEX..13 * HEX).contains(&near), "ils se lancent en vue du village, à {near}");
}

#[test]
fn the_computer_marches_in_ranks_too() {
    let rules = Rules { fog: Fog::Clear, ..Rules::default() };
    let mut world = World::new(&Setup { rules, ..Setup::new("RANGS", MapSize::Small, 2) });
    world.bots = vec![Bot::new(0, Level::Hard), Bot::new(1, Level::Hard)];
    let marching = |u: &Unit| u.ranked() && matches!(u.task, Task::March(_));
    while world.units.iter().filter(|u| marching(u)).count() < 8 {
        wait(&mut world, 1);
        assert!(world.tick < 12_000 && world.winner().is_none(), "dix minutes sans une armée en marche");
    }
}
