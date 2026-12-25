//! Les camps : voir, se battre, partager, appeler et gagner ensemble.

use std::sync::Arc;

use sim::bot::CLAIM;
use sim::math::length;
use sim::sides::CALL;
use sim::{
    Biome, Bot, Command, Event, Fog, GameMap, Good, Homes, Kind, Level, Make, MapSize, Order, Route, Rules, Setup, Side, Sides,
    Target, Task, Walk, World,
};

const fn sides(people: [Side; 4], bots: [Side; 3]) -> Sides {
    Sides { people, bots }
}

/// Le joueur 0 et le 1 contre le 2.
const PAIR: Sides = sides([Side::First, Side::First, Side::Alone, Side::Alone], [Side::Alone; 3]);

fn world(sides: Sides, fog: Fog) -> World {
    let setup = Setup { homes: Homes::Same, ..Setup::new("ALLIANCE", MapSize::Medium, 3) };
    World::on(Arc::new(GameMap::generate(&setup)), Rules { fog, sides, ..Rules::default() })
}

fn order(world: &mut World, player: u8, command: Command) {
    world.step(&[Order { player, command }]);
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

fn hearth(world: &World, player: u8) -> (u32, i32, i32) {
    world.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth).map(|b| (b.id, b.x, b.z)).unwrap()
}

/// Tant de soldats de ce joueur, tout près de cet endroit.
fn troop(world: &mut World, owner: u8, n: i32, (x, z): (i32, i32)) -> Vec<u32> {
    (0..n).map(|k| world.enlist(owner, (Kind::Warrior, Biome::Meadow, 0), (x + 700 * k, z))).collect()
}

#[test]
fn a_seat_picks_its_camp_and_nobody_is_left_without_a_foe() {
    let setup = |players: u8, bots: u8, sides: Sides| {
        let rules = Rules { bots, sides, ..Rules::default() };
        Setup { rules, ..Setup::new("CAMPS", MapSize::Large, players) }.camps()
    };
    use Side::{Alone, First, Second};
    assert_eq!(setup(4, 3, Sides::default()), [0, 1, 2, 3]);
    // Deux amis contre deux ordinateurs ligués, puis chacun de son côté.
    let friends = [First, First, Alone, Alone];
    assert_eq!(setup(4, 2, sides(friends, [Second, Second, Alone])), [0, 0, 2, 2]);
    assert_eq!(setup(4, 2, sides(friends, [Alone; 3])), [0, 0, 2, 3]);
    // Un ami de plus prend la place d'un ordinateur, qui garde le camp choisi pour lui.
    assert_eq!(setup(4, 1, sides(friends, [Second, Second, Alone])), [0, 0, 2, 3]);
    // Tous ensemble, il n'y aurait personne à battre.
    assert_eq!(setup(2, 1, sides(friends, [First; 3])), [0, 1]);
    assert_eq!(setup(3, 2, sides(friends, [First; 3])), [0, 1, 2]);
}

#[test]
fn allies_share_their_eyes_and_never_fight() {
    let mut world = world(PAIR, Fog::Full);
    let (_, x, z) = hearth(&world, 1);
    assert!(world.sees(0, x, z) && !world.sees(2, x, z));
    let ours = troop(&mut world, 0, 4, (x + 4000, z));
    let theirs = troop(&mut world, 1, 4, (x + 4000, z + 900));
    wait(&mut world, 200);
    let whole = |world: &World, id: &u32| world.unit(*id).is_some_and(|u| u.hp == u.full() && u.foe.is_none());
    assert!(ours.iter().chain(&theirs).all(|id| whole(&world, id)));
    // Même si on le leur demande.
    let (id, ..) = hearth(&world, 1);
    order(&mut world, 0, Command::Use { units: ours.clone(), on: Target::Building(id), after: false });
    order(&mut world, 0, Command::Move { units: ours.clone(), x, z, how: Walk::March, after: false });
    wait(&mut world, 400);
    let b = world.building(id).unwrap();
    assert_eq!(b.hp, b.full());
    // Un adversaire, lui, ne passe pas.
    let foe = troop(&mut world, 2, 1, (x + 4000, z + 1800))[0];
    wait(&mut world, 400);
    assert!(world.unit(foe).is_none(), "{:?}", world.unit(foe));
}

#[test]
fn goods_go_to_an_ally_and_to_nobody_else() {
    let mut world = world(PAIR, Fog::Clear);
    let wood = Good::Wood as usize;
    let had = [world.stock[0][wood], world.stock[1][wood], world.stock[2][wood]];
    order(&mut world, 0, Command::Send { to: 1, good: Good::Wood, n: 50 });
    assert!(world.events.contains(&Event::Sent { from: 0, to: 1, good: Good::Wood, n: 50 }));
    assert_eq!([world.stock[0][wood], world.stock[1][wood]], [had[0] - 50, had[1] + 50]);
    // Pas plus que ce que l'on a, rien à un adversaire, rien à soi, et rien que l'on reprendrait.
    order(&mut world, 0, Command::Send { to: 1, good: Good::Wood, n: 9999 });
    assert_eq!([world.stock[0][wood], world.stock[1][wood]], [0, had[0] + had[1]]);
    for (to, n) in [(2, 10), (1, 10), (1, -10), (7, 10)] {
        order(&mut world, 1, Command::Send { to, good: Good::Wood, n });
    }
    assert_eq!([world.stock[1][wood], world.stock[2][wood]], [had[0] + had[1], had[2]]);
    world.stock[0][Good::Lore as usize] = 100;
    order(&mut world, 0, Command::Send { to: 1, good: Good::Lore, n: 50 });
    assert_eq!(world.stock[0][Good::Lore as usize], 100);
}

#[test]
fn a_camp_wins_as_one() {
    let mut world = world(PAIR, Fog::Clear);
    // L'un d'eux tombe : son camp tient encore.
    order(&mut world, 0, Command::GiveUp);
    assert!(world.out[0] && world.survives(0) && world.winner().is_none());
    order(&mut world, 2, Command::GiveUp);
    assert_eq!([0, 1, 2].map(|p| world.won(p)), [Some(true), Some(true), Some(false)]);
}

#[test]
fn an_ally_trades_without_being_asked_twice() {
    let mut world = world(PAIR, Fog::Clear);
    let near = |world: &World, p: u8| {
        let (_, x, z) = hearth(world, p);
        let ring = (4000..12_000).step_by(300).flat_map(|r| (0..24).map(move |a| sim::math::around(x, z, a, r)));
        ring.into_iter().find(|(x, z)| world.fits(p, Make::Market, *x, *z).is_ok()).unwrap()
    };
    let markets = [0, 1, 2].map(|p| {
        let at = near(&world, p);
        world.erect(p, Make::Market, at, 0)
    });
    for to in [markets[1], markets[2]] {
        order(&mut world, 0, Command::Route { market: markets[0], route: Some(Route::to(Target::Building(to))) });
        assert_eq!(world.open(world.building(markets[0]).unwrap()), to == markets[1]);
    }
}

/// Un ordinateur allié : celui du joueur 1, à ce niveau, et des soldats chez lui.
fn helped(level: Level) -> (World, Vec<u32>) {
    let mut world = world(PAIR, Fog::Full);
    world.bots = vec![Bot::new(1, level)];
    let (_, x, z) = hearth(&world, 1);
    let troop = troop(&mut world, 1, 5, (x + 3500, z + 2500));
    (world, troop)
}

fn close(world: &World, troop: &[u32], (x, z): (i32, i32)) -> usize {
    troop.iter().filter_map(|id| world.unit(*id)).filter(|u| length(u.x - x, u.z - z) < 9000).count()
}

#[test]
fn the_computer_comes_when_called() {
    for level in Level::ALL {
        let (mut world, troop) = helped(level);
        let (_, x, z) = hearth(&world, 0);
        assert_eq!(close(&world, &troop, (x, z)), 0);
        order(&mut world, 0, Command::Call { x, z });
        assert!(world.events.contains(&Event::Called { player: 0, x, z }));
        wait(&mut world, CALL - 100);
        assert!(close(&world, &troop, (x, z)) >= 4, "{level:?}");
        // Une sauvegarde pendant l'appel, et la suite est la même.
        let mut again = World::resume(world.map.clone(), world.save()).unwrap();
        // Une fois l'appel passé, chacun rentre chez soi.
        for w in [&mut world, &mut again] {
            wait(w, 2 * CALL);
        }
        assert_eq!(world.hash(), again.hash(), "{level:?}");
        assert!(world.calls.is_empty() && close(&world, &troop, (x, z)) <= 1, "{level:?}");
    }
}

#[test]
fn the_computer_defends_its_ally() {
    for level in Level::ALL {
        let (mut world, troop) = helped(level);
        let (_, x, z) = hearth(&world, 0);
        let foes = self::troop(&mut world, 2, 2, (x + 5000, z + 3000));
        // Ils se tiennent là sans attaquer. Seul, et sans ses chasseurs, le village ne les chasserait pas.
        world.units.retain(|u| u.owner != 0 || !u.armed());
        order(&mut world, 2, Command::Hold { units: foes.clone() });
        let mut alone = World::resume(world.map.clone(), world.save()).unwrap();
        alone.bots.clear();
        wait(&mut alone, 1400);
        assert!(foes.iter().all(|id| alone.unit(*id).is_some()));
        wait(&mut world, 1400);
        assert!(foes.iter().all(|id| world.unit(*id).is_none()), "{level:?} : {}", close(&world, &troop, (x, z)));
    }
}

#[test]
fn the_computer_shares_when_its_ally_is_hungry() {
    let (mut world, _) = helped(Level::Normal);
    let food = Good::Food as usize;
    (world.stock[0][food], world.stock[1][food]) = (0, 4000);
    let mut sent = 0;
    for _ in 0..1600 {
        world.step(&[]);
        world.stock[0][food] = world.stock[0][food].min(0);
        let to_us = |e: &&Event| matches!(e, Event::Sent { from: 1, to: 0, good: Good::Food, .. });
        sent += world.events.iter().filter(to_us).count();
    }
    assert!((1..=4).contains(&sent), "{sent}");
}

#[test]
fn the_computer_leaves_its_ally_its_land() {
    // Voir par les yeux d'un allié ne donne pas ce qui pousse devant chez lui.
    let setup = Setup::new("GEHVTJ", MapSize::Large, 4);
    let mut world = World::on(Arc::new(GameMap::generate(&setup)), Rules { sides: PAIR, ..Rules::default() });
    world.bots = vec![Bot::new(1, Level::Normal)];
    let (_, x, z) = hearth(&world, 0);
    for _ in 0..11 {
        wait(&mut world, 1200);
        let near = world.buildings.iter().find(|b| b.owner == 1 && length(b.x - x, b.z - z) < CLAIM);
        assert!(near.is_none(), "{:?}", near.map(|b| b.make));
    }
}

#[test]
fn a_whole_game_of_two_against_one() {
    // Trois ordinateurs, dont deux alliés : jamais un coup entre eux, et le même camp qui gagne partout.
    let setup = Setup { homes: Homes::Same, ..Setup::new("ALLIANCE", MapSize::Medium, 3) };
    let map = Arc::new(GameMap::generate(&setup));
    let play = || {
        let mut world = World::on(map.clone(), Rules { sides: PAIR, ..Rules::default() });
        world.bots = (0..3).map(|p| Bot::new(p, Level::Hard)).collect();
        while world.winner().is_none() && world.tick < 40 * 1200 {
            world.step(&[]);
            for e in &world.events {
                if let Event::Hurt { owner, by: Some(Target::Unit(by)), .. } = e
                    && let Some(by) = world.unit(*by)
                {
                    assert!(!world.allied(*owner, by.owner), "{e:?}");
                }
            }
            for u in &world.units {
                if let Task::Attack(on) = u.task
                    && let Some((whose, ..)) = world.locate(on)
                {
                    assert!(!world.allied(whose, u.owner));
                }
            }
        }
        (world.tick, world.hash(), world.won(0), world.won(2))
    };
    let once = play();
    assert_eq!(once, play());
    assert_eq!((once.2, once.3), (Some(true), Some(false)), "au pas {}", once.0);
}
