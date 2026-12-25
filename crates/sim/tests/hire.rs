//! Les mercenaires : on les engage avec des pièces, ils se battent, et ils rentrent chez eux quand le contrat finit.

use std::sync::Arc;

use sim::hire::TERM;
use sim::math::length;
use sim::{
    Band, Biome, Bot, Command, Event, Fog, GameMap, Good, Kind, Level, MapSize, Order, Rules, Setup, Target, Task, Temper, Unit,
    Walk, World,
};

/// Ce qu'attend une bande, au complet, après la fin d'un contrat.
const RESPITE: u32 = 1200;

fn world(fog: Fog) -> World {
    let maps = (0..60).map(|k| GameMap::generate(&Setup::new(format!("BANDE{k}"), MapSize::Small, 2)));
    let map = maps.into_iter().find(|m| m.temper == Temper::Calm).expect("une île paisible");
    let mut world = World::on(Arc::new(map), Rules { fog, ..Rules::default() });
    world.stock.iter_mut().for_each(|s| s[Good::Coin as usize] = 1000);
    world.stock.iter_mut().for_each(|s| s[Good::Food as usize] = 9000);
    world
}

fn order(world: &mut World, player: u8, command: Command) {
    world.step(&[Order { player, command }]);
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

fn hired(world: &World, player: u8) -> Vec<&Unit> {
    world.units.iter().filter(|u| u.owner == player && u.hire.is_some()).collect()
}

fn coins(world: &World, player: usize) -> i32 {
    world.stock[player][Good::Coin as usize]
}

#[test]
fn coins_hire_the_band_of_a_post() {
    let mut world = world(Fog::Clear);
    let (people, fee) = (world.people(0), world.posts[0].fee());
    assert_eq!(world.band(0, 0), Band::Ready);
    order(&mut world, 0, Command::Hire { post: 0 });
    assert_eq!(coins(&world, 0), 1000 - fee);
    assert!(world.events.contains(&Event::Hired { player: 0, post: 0, more: false }));
    let post = world.posts[0].clone();
    let band: Vec<Kind> = hired(&world, 0).iter().map(|u| u.kind).collect();
    assert_eq!(band, post.band());
    // Ils sont à côté de l'étal, entiers, et de son terrain.
    for u in hired(&world, 0) {
        assert!(length(u.x - post.x, u.z - post.z) < 6000);
        assert_eq!((u.hp, u.ground, u.age), (u.full(), post.ground, post.age));
    }
    // Ils ne prennent la place de personne.
    assert_eq!(world.people(0), people);
    assert!(matches!(world.band(0, 0), Band::Ours(left) if left < TERM));
    // Personne d'autre ne peut les avoir en même temps.
    assert!(matches!(world.band(1, 0), Band::Away(Some(0), _)));
    order(&mut world, 1, Command::Hire { post: 0 });
    assert_eq!((coins(&world, 1), hired(&world, 1).len()), (1000, 0));
}

#[test]
fn no_coin_or_no_road_means_no_band() {
    let mut world = world(Fog::Full);
    // Un comptoir que l'on n'a jamais vu.
    let far = (0..world.posts.len()).find(|&k| !world.explored(0, world.posts[k].x, world.posts[k].z)).unwrap();
    order(&mut world, 0, Command::Hire { post: far as u32 });
    order(&mut world, 0, Command::Hire { post: 99 });
    assert!(hired(&world, 0).is_empty());
    let mut world = self::world(Fog::Clear);
    world.stock[0][Good::Coin as usize] = world.posts[0].fee() - 1;
    order(&mut world, 0, Command::Hire { post: 0 });
    assert!(hired(&world, 0).is_empty());
}

#[test]
fn a_finished_contract_sends_them_home_untouched() {
    let mut world = world(Fog::Clear);
    order(&mut world, 0, Command::Hire { post: 0 });
    let units: Vec<u32> = hired(&world, 0).iter().map(|u| u.id).collect();
    let (x, z) = world.land.grid().center(world.map.starts[0]);
    order(&mut world, 0, Command::Move { units: units.clone(), x, z, how: Walk::Go, after: false });
    while !world.events.iter().any(|e| matches!(e, Event::Dismissed { player: 0, post: 0 })) {
        world.step(&[]);
        assert!(world.tick < TERM + 100, "le contrat ne finit pas");
    }
    assert!(hired(&world, 0).iter().all(|u| u.leaving()));
    // On ne leur commande plus, et personne ne les frappe.
    order(&mut world, 0, Command::Stop { units: units.clone() });
    assert!(hired(&world, 0).iter().all(|u| u.task == Task::Leave(0)));
    let (foe, prey) = (world.units.iter().find(|u| u.owner == 1 && u.kind == Kind::Hunter).unwrap().id, units[0]);
    let hp = world.unit(prey).unwrap().hp;
    order(&mut world, 1, Command::Use { units: vec![foe], on: Target::Unit(prey), after: false });
    wait(&mut world, 200);
    assert!(world.unit(prey).is_none_or(|u| u.hp == hp));
    // Ils disparaissent au comptoir, sans que cela compte pour des morts.
    let mut dead = 0;
    for _ in 0..4000 {
        world.step(&[]);
        dead += world.events.iter().filter(|e| matches!(e, Event::Died(_))).count();
    }
    assert_eq!((hired(&world, 0).len(), dead, world.tales[0].lost), (0, 0, 0));
    assert_eq!(world.band(1, 0), Band::Ready);
}

#[test]
fn a_contract_can_be_prolonged_once_at_a_time() {
    let mut world = world(Fog::Clear);
    order(&mut world, 0, Command::Hire { post: 0 });
    // Il n'en reste qu'un : on ne paie que lui.
    let last = hired(&world, 0)[0].id;
    let share = world.posts[0].fee();
    world.units.retain(|u| u.hire.is_none() || u.id == last);
    let fee = world.fee(0, 0).unwrap();
    assert!(fee > 0 && fee < share);
    let had = coins(&world, 0);
    order(&mut world, 0, Command::Hire { post: 0 });
    assert_eq!(coins(&world, 0), had - fee);
    assert!(world.events.contains(&Event::Hired { player: 0, post: 0, more: true }));
    assert!(matches!(world.band(0, 0), Band::Ours(left) if left > TERM));
    // Deux contrats d'avance suffisent.
    assert_eq!(world.fee(0, 0), None);
    wait(&mut world, 2 * TERM - 100);
    assert!(hired(&world, 0).iter().all(|u| !u.leaving()));
}

#[test]
fn a_fallen_band_forms_again() {
    let mut world = world(Fog::Clear);
    order(&mut world, 0, Command::Hire { post: 0 });
    world.units.iter_mut().filter(|u| u.hire.is_some()).for_each(|u| u.hp = 0);
    wait(&mut world, 1);
    assert!(matches!(world.band(0, 0), Band::Away(None, left) if left > TERM));
    assert_eq!(world.fee(0, 0), None);
    wait(&mut world, TERM + RESPITE);
    assert_eq!(world.band(0, 0), Band::Ready);
}

/// La partie enregistrée n'oublie ni leur contrat, ni quand la bande revient.
#[test]
fn a_saved_game_keeps_the_contract() {
    let mut world = world(Fog::Clear);
    order(&mut world, 0, Command::Hire { post: 0 });
    wait(&mut world, 500);
    let text = serde_json::to_string(&world.save()).unwrap();
    let mut again = World::resume(world.map.clone(), serde_json::from_str(&text).unwrap()).unwrap();
    assert_eq!(world.hash(), again.hash());
    (0..7000).for_each(|_| (world.step(&[]), again.step(&[])).0);
    assert_eq!(world.hash(), again.hash());
}

/// Chaque bande tient autour de son étal, et vaut un prix que l'on peut gagner.
#[test]
fn every_land_has_its_band() {
    for age in 0..6 {
        let mut fees = Vec::new();
        for ground in Biome::ALL {
            let mut world = world(Fog::Clear);
            (world.posts[0].ground, world.posts[0].age) = (ground, age);
            let camp = world.camp(&world.posts[0]);
            assert_eq!(camp.iter().map(|c| c.0).collect::<Vec<_>>(), world.posts[0].band());
            for (k, (_, x, z)) in camp.iter().enumerate() {
                assert!(world.land.free(*x, *z), "{ground:?}");
                assert!(camp[..k].iter().all(|(_, ox, oz)| length(x - ox, z - oz) > 250), "{ground:?} {camp:?}");
            }
            fees.push(world.posts[0].fee());
        }
        let (least, most) = (fees.iter().min().unwrap(), fees.iter().max().unwrap());
        assert!(*least >= 80 && *most <= 2 * least && *most < 600, "{age} : {fees:?}");
    }
}

/// Sur toutes les îles, une bande tient autour de son feu, à l'écart de l'étal.
#[test]
fn a_band_sits_around_its_fire() {
    let (mut all, mut near) = (0, 0);
    for k in 0..12 {
        let size = [MapSize::Small, MapSize::Medium, MapSize::Large][k % 3];
        let world = World::on(Arc::new(GameMap::generate(&Setup::new(format!("FEU{k}"), size, 2))), Rules::default());
        for post in &world.posts {
            let (x, z) = world.yard(post);
            let away = |x: i32, z: i32| length(x - post.x, z - post.z);
            for (_, cx, cz) in world.camp(post) {
                assert!(world.land.free(cx, cz) && away(cx, cz) > 1350, "FEU{k}");
                all += 1;
                near += i32::from(length(cx - x, cz - z) < 2200);
            }
        }
    }
    println!("{near} sur {all} autour de leur feu");
    assert!(all > 40 && near * 100 >= all * 95, "{near} sur {all}");
}

/// L'adversaire facile n'en engage jamais ; les autres, si on leur donne de quoi.
#[test]
fn only_the_better_opponents_hire() {
    for (level, wanted) in [(Level::Easy, false), (Level::Hard, true)] {
        let mut world = world(Fog::Clear);
        world.bots = vec![Bot::new(1, level)];
        let mut found = false;
        while world.tick < 24_000 && world.winner().is_none() && !found {
            world.stock[1][Good::Coin as usize] = 2000;
            world.step(&[]);
            found = world.events.iter().any(|e| matches!(e, Event::Hired { player: 1, .. }));
        }
        assert_eq!(found, wanted, "{level:?}");
    }
}
