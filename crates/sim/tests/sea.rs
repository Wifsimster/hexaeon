//! La mer : un marché près de l'eau est un port, et son navire commerce au large.

use std::sync::Arc;

use sim::math::{around, length};
use sim::sea::Leg;
use sim::terrain::Water;
use sim::works::GOODS;
use sim::{Biome, Bot, Command, Event, Fog, GameMap, Good, Kind, Level, Make, MapSize, Order, Rules, Setup, Task, World};

fn world(seed: &str, size: MapSize, players: u8, fog: Fog) -> World {
    let mut world = World::on(Arc::new(GameMap::generate(&Setup::new(seed, size, players))), Rules { fog, ..Rules::default() });
    world.stock.iter_mut().for_each(|s| *s = [1000; GOODS]);
    world
}

/// La place la plus proche du foyer où un marché serait un port.
fn dock(world: &World, player: u8) -> Option<(i32, i32)> {
    let home = world.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth)?;
    let spots = (0..40).flat_map(|ring| (0..24).map(move |a| around(home.x, home.z, a, 3300 + ring * 500)));
    spots.into_iter().find(|&(x, z)| world.lane(x, z).is_some() && world.land.fits(Make::Market, x, z).is_ok())
}

/// Une île où le premier joueur a un port, et ce port.
fn port(fog: Fog) -> (World, u32) {
    let worlds = (0..20).map(|k| world(&format!("MER{k}"), MapSize::Small, 2, fog));
    let (mut world, at) = worlds.into_iter().find_map(|w| dock(&w, 0).map(|at| (w, at))).expect("une île où bâtir un port");
    let port = world.erect(0, Make::Market, at, 0);
    (world, port)
}

fn order(world: &mut World, player: u8, command: Command) {
    world.step(&[Order { player, command }]);
}

fn leg(world: &World, port: u32) -> Leg {
    world.building(port).unwrap().harbor.as_ref().unwrap().leg
}

/// Combien de pas jusqu'à ce que son navire en soit là.
fn until(world: &mut World, port: u32, to: Leg) -> u32 {
    (0..6000).find(|_| leg(world, port) == to || (world.step(&[]), false).1).expect("il n'y arrive pas")
}

#[test]
fn a_ship_sells_at_sea_and_brings_back_what_we_lack() {
    let (mut world, port) = port(Fog::Clear);
    world.stock[0][Good::Food as usize] = 0;
    until(&mut world, port, Leg::Out);
    let load = world.building(port).unwrap().harbor.as_ref().unwrap().load;
    let sold = Good::ALL.into_iter().filter(|g| *g != Good::Coin && load[*g as usize] > 0).count();
    assert_eq!(sold, 1, "il ne vend qu'une chose : {load:?}");
    let due = world.building(port).unwrap().harbor.as_ref().unwrap().due(world.wind()).unwrap();
    // En chemin, il est toujours sur l'eau, et quelqu'un le suit des yeux.
    let mut steps = until(&mut world, port, Leg::Away);
    assert_eq!(world.building(port).unwrap().harbor.as_ref().unwrap().at(), None);
    steps += until(&mut world, port, Leg::Landing);
    assert!(due.abs_diff(steps) < 8, "il annonçait {due} pas, et en a mis {steps}");
    let had = world.stock[0][Good::Food as usize];
    until(&mut world, port, Leg::Lading);
    let landed =
        world.events.iter().any(|e| matches!(e, Event::Landed { port: p, load } if *p == port && load[Good::Food as usize] > 0));
    assert!(landed && world.stock[0][Good::Food as usize] > had, "il rapporte de quoi manger");
    assert!(world.tales[0].traded > 0);
}

#[test]
fn every_lane_is_at_sea_and_two_ports_do_not_share_a_pier() {
    let mut ports = 0;
    for k in 0..12 {
        let mut world = world(&format!("MER{k}"), MapSize::Small, 2, Fog::Clear);
        let Some((x, z)) = dock(&world, 0) else { continue };
        ports += 1;
        let lane = world.lane(x, z).unwrap();
        let t = &world.land.terrain;
        let wet = |p: &(i32, i32)| t.water[t.grid.cell_at(p.0, p.1).unwrap()] == Water::Ocean;
        assert!(lane.len() >= 4 && lane[1..].iter().all(wet));
        assert!(t.grid.near(t.grid.cell_at(lane[lane.len() - 1].0, lane[lane.len() - 1].1).unwrap()).count() < 6);
        world.erect(0, Make::Market, (x, z), 0);
        let other = world.lane(x, z);
        assert!(other.is_none_or(|l| length(l[1].0 - lane[1].0, l[1].1 - lane[1].1) >= 4000));
    }
    assert!(ports >= 9, "{ports} îles sur 12 ont un port près du foyer");
}

#[test]
fn a_market_inland_has_no_ship() {
    let mut world = world("MER1", MapSize::Medium, 2, Fog::Clear);
    let (w, h) = world.land.grid().span();
    let spots = (0..60).flat_map(|ring| (0..24).map(move |a| around(w / 2, h / 2, a, ring * 500)));
    let at = spots.into_iter().find(|&(x, z)| world.land.fits(Make::Market, x, z).is_ok()).unwrap();
    let id = world.erect(0, Make::Market, at, 0);
    assert!(world.building(id).unwrap().harbor.is_none());
}

#[test]
fn soldiers_on_the_shore_keep_the_ship_at_sea() {
    let (mut world, port) = port(Fog::Clear);
    until(&mut world, port, Leg::Back);
    let (x, z) = world.building(port).unwrap().harbor.as_ref().unwrap().lane[0];
    world.units.retain(|u| u.owner != 0 || !u.armed());
    let foe = world.enlist(1, (Kind::Hunter, Biome::Meadow, 0), (x, z));
    order(&mut world, 1, Command::Hold { units: vec![foe] });
    assert!(world.besieged(world.building(port).unwrap()));
    (0..3000).for_each(|_| world.step(&[]));
    // Le port a pu tomber sous les flèches ; tant qu'il tient, rien n'accoste.
    if world.building(port).is_some() {
        assert_eq!(leg(&world, port), Leg::Back);
        world.units.retain(|u| u.id != foe);
        until(&mut world, port, Leg::Landing);
    }
}

#[test]
fn whoever_takes_a_port_takes_half_of_what_is_at_the_quay() {
    let (mut world, port) = port(Fog::Clear);
    let full = |w: &World| w.building(port).unwrap().harbor.as_ref().unwrap().load != [0; GOODS];
    while !full(&world) {
        world.step(&[]);
    }
    let b = world.building(port).unwrap().clone();
    let load = b.harbor.unwrap().load;
    world.units.retain(|u| u.owner != 0 || !u.armed());
    world.buildings.iter_mut().find(|b| b.id == port).unwrap().hp = 1;
    let beside = (0..24).map(|a| around(b.x, b.z, a, 1900)).find(|&(x, z)| world.land.free(x, z)).unwrap();
    let foe = world.enlist(1, (Kind::Warrior, Biome::Meadow, 5), beside);
    let had = world.stock[1];
    order(&mut world, 1, Command::Use { units: vec![foe], on: sim::Target::Building(port), after: false });
    let looted = (0..200).any(|_| {
        world.step(&[]);
        world.events.iter().any(|e| matches!(e, Event::Looted { from: 0, to: Some(1), .. }))
    });
    assert!(looted && world.building(port).is_none());
    let good = load.iter().position(|n| *n > 0).unwrap();
    assert!(world.stock[1][good] >= had[good] + load[good] / 2);
}

#[test]
fn one_chooses_what_comes_back() {
    let (mut world, port) = port(Fog::Clear);
    let wish = |w: &World| w.building(port).unwrap().harbor.as_ref().unwrap().buy;
    order(&mut world, 1, Command::Embark { port, buy: Some(Good::Stone) });
    assert_eq!(wish(&world), None, "un port ne se commande pas d'en face");
    // Ce que l'on ne trouve pas au large redevient automatique.
    order(&mut world, 0, Command::Embark { port, buy: Some(Good::Prism) });
    assert_eq!(wish(&world), None);
    order(&mut world, 0, Command::Embark { port, buy: Some(Good::Stone) });
    assert_eq!(wish(&world), Some(Good::Stone));
    world.stock[0][Good::Food as usize] = 0;
    until(&mut world, port, Leg::Back);
    let load = world.building(port).unwrap().harbor.as_ref().unwrap().load;
    assert!(load[Good::Stone as usize] > 0 && load[Good::Food as usize] == 0, "{load:?}");
}

#[test]
fn a_game_saved_at_sea_goes_on_the_same() {
    let (mut world, port) = port(Fog::Full);
    until(&mut world, port, Leg::Out);
    (0..50).for_each(|_| world.step(&[]));
    let save: sim::Save = serde_json::from_str(&serde_json::to_string(&world.save()).unwrap()).unwrap();
    let mut again = World::resume(world.map.clone(), save).expect("la partie reprend");
    assert_eq!(world.hash(), again.hash());
    for _ in 0..4000 {
        world.step(&[]);
        again.step(&[]);
    }
    assert_eq!(world.hash(), again.hash());
}

/// D'en face, on voit un ponton, pas ce que porte le navire.
#[test]
fn a_rival_only_remembers_the_pier() {
    let (mut world, port) = port(Fog::Full);
    until(&mut world, port, Leg::Out);
    let b = world.building(port).unwrap();
    world.enlist(1, (Kind::Hunter, Biome::Meadow, 0), (b.x, b.z + 2500));
    (0..30).for_each(|_| world.step(&[]));
    let known = world.recalls(1).iter().find(|b| b.id == port).expect("il l'a vu").harbor.clone().unwrap();
    assert!(known.leg == Leg::Landing && known.load == [0; GOODS] && !known.lane.is_empty());
}

#[test]
fn the_computer_builds_its_market_by_the_sea() {
    let (mut near, mut ports) = (0, 0);
    for k in 0..10 {
        let mut world = world(&format!("MER{k}"), MapSize::Small, 2, Fog::Full);
        near += usize::from(dock(&world, 0).is_some());
        world.bots = vec![Bot::new(0, Level::Normal)];
        for _ in 0..12_000 {
            world.step(&[]);
            if world.buildings.iter().any(|b| b.owner == 0 && b.make == Make::Market) {
                break;
            }
        }
        ports += usize::from(world.buildings.iter().any(|b| b.owner == 0 && b.harbor.is_some()));
    }
    assert!(near >= 8 && ports * 10 >= near * 6, "{ports} ports sur {near} possibles");
}

/// Une caravane part toujours d'un port comme d'un autre marché.
#[test]
fn a_port_keeps_its_caravans() {
    let (mut world, port) = port(Fog::Clear);
    order(&mut world, 0, Command::Train { building: port, kind: Kind::Caravan });
    (0..2000).for_each(|_| world.step(&[]));
    assert!(world.units.iter().any(|u| u.market() == Some(port) && !matches!(u.task, Task::Idle)));
}
