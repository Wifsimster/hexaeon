//! Ce que l'on coupe dans les réglages avancés n'existe plus, et le reste ne s'en aperçoit pas.

use std::sync::Arc;

use sim::math::around;
use sim::season::{FAIR, WINTER};
use sim::soil::Soil;
use sim::works::GOODS;
use sim::{
    Band, Bot, Command, Cuts, Event, Fame, Fog, GameMap, Good, Kind, Level, Make, MapSize, Order, Rules, Save, Setup, Temper,
    Twist, World,
};

/// La même partie, sans ces choses-là. Une île paisible, pour ne voir que ce que l'on coupe.
fn without(cuts: &[Twist]) -> World {
    let maps = (0..60).map(|k| GameMap::generate(&Setup::new(format!("SANS{k}"), MapSize::Small, 2)));
    let map = maps.into_iter().find(|m| m.temper == Temper::Calm).expect("une île paisible");
    World::on(Arc::new(map), rules(cuts))
}

fn rules(cuts: &[Twist]) -> Rules {
    Rules { fog: Fog::Clear, cuts: cuts.iter().copied().collect(), ..Rules::default() }
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

fn play(world: &mut World, command: Command) {
    world.step(&[Order { player: 0, command }]);
}

#[test]
fn no_guardian_sleeps_on_the_island() {
    let (with, bare) = (without(&[]), without(&[Twist::Guardian]));
    let nest = with.giant.as_ref().expect("un gardien").nest;
    assert!(bare.giant.is_none() && !with.land.free(nest.0, nest.1) && bare.land.free(nest.0, nest.1));
}

#[test]
fn every_island_is_calm() {
    let maps = (0..200).map(|k| Arc::new(GameMap::generate(&Setup::new(format!("HUMEUR{k}"), MapSize::Small, 2))));
    let mut seen = Vec::new();
    for map in maps.filter(|m| m.temper != Temper::Calm) {
        if seen.contains(&map.temper) {
            continue;
        }
        seen.push(map.temper);
        let on = |cuts: &[Twist]| World::on(map.clone(), Rules { fog: Fog::Full, ..rules(cuts) });
        assert_eq!((on(&[]).temper(), on(&[Twist::Temper]).temper()), (map.temper, Temper::Calm));
        // Un long hiver n'est plus rien sans hiver ; le reste ne change pas.
        let mild = if map.temper == Temper::Long { Temper::Calm } else { map.temper };
        assert_eq!(on(&[Twist::Winter]).temper(), mild);
        let mut world = on(&[Twist::Temper]);
        for _ in 0..9000 {
            world.step(&[]);
            assert!(world.tide().is_none() && world.eruption().is_none() && world.deep() == 0);
        }
        let tides = world.land.terrain.low.contains(&true);
        assert!(!tides || world.land.terrain.water == world.map.terrain.water, "la mer n'a pas bougé");
    }
    assert_eq!(seen.len(), 5, "{seen:?}");
}

#[test]
fn the_year_has_no_winter() {
    let snows = |cuts: &[Twist]| {
        let mut world = without(cuts);
        world.stock.iter_mut().for_each(|s| *s = [90_000; GOODS]);
        let winter = (0..FAIR + WINTER).filter(|_| {
            world.step(&[]);
            assert_eq!(world.needs(0, Good::Wood) > 0, world.winter());
            world.winter()
        });
        winter.count() as u32
    };
    assert_eq!((snows(&[]), snows(&[Twist::Winter])), (WINTER, 0));
}

#[test]
fn nobody_eats_nor_freezes() {
    for (cuts, hungry) in [(&[][..], true), (&[Twist::Hunger], false)] {
        let mut world = without(cuts);
        // Rien à manger, ni à brûler, et l'hiver est là.
        world.stock.iter_mut().for_each(|s| *s = [0; GOODS]);
        world.tick = FAIR;
        wait(&mut world, 900);
        assert_eq!((world.weary(0), world.eaters(0) > 0, world.fires(0) > 0), (hungry, hungry, hungry));
        assert_eq!(world.needs(0, Good::Food) > 0, hungry);
    }
}

#[test]
fn smoke_soils_nothing() {
    let around_a_factory = |cuts: &[Twist]| {
        let mut world = without(cuts);
        let home = (world.buildings[0].x, world.buildings[0].z);
        world.buildings.iter_mut().filter(|b| b.owner == 0).for_each(|b| b.age = 3);
        let spots = (4000..13_000).step_by(120).flat_map(|r| (0..24).map(move |a| around(home.0, home.1, a, r)));
        let at = spots.into_iter().find(|&(x, z)| world.fits(0, Make::Factory, x, z).is_ok()).expect("une place");
        let field = around(at.0, at.1, 0, 2200);
        let smoky = world.smoky(0, field.0, field.1);
        world.erect(0, Make::Factory, at, 0);
        assert!(!smoky);
        wait(&mut world, 9000);
        (Soil::of(world.soil(at.0, at.1)), world.soot().iter().sum::<i32>() > 0, world.smoky(0, field.0, field.1))
    };
    assert_eq!(around_a_factory(&[]), (Soil::Sooted, true, true));
    let (soil, soot, smoky) = around_a_factory(&[Twist::Soot]);
    assert!(soil != Soil::Sooted && !soot && !smoky);
}

#[test]
fn no_band_waits_at_the_posts() {
    for (cuts, bands) in [(&[][..], true), (&[Twist::Bands], false)] {
        let mut world = without(cuts);
        world.stock[0][Good::Coin as usize] = 5000;
        assert!(!world.posts.is_empty());
        for k in 0..world.posts.len() as u32 {
            assert_eq!((world.waiting(k).is_empty(), world.fee(0, k).is_some()), (!bands, bands));
            assert_eq!(world.band(0, k) == Band::Ready, bands);
        }
        play(&mut world, Command::Hire { post: 0 });
        assert_eq!(world.units.iter().any(|u| u.hire.is_some()), bands);
        assert_eq!(world.stock[0][Good::Coin as usize] < 5000, bands);
    }
}

#[test]
fn nobody_makes_a_name() {
    for (cuts, named) in [(&[][..], true), (&[Twist::Legends], false)] {
        let mut world = without(cuts);
        let hunter = world.units.iter().find(|u| u.owner == 0 && u.kind == Kind::Hunter).unwrap().id;
        world.units.iter_mut().find(|u| u.id == hunter).unwrap().deeds.beasts = 200;
        assert_eq!(world.promise(world.unit(hunter).unwrap()).is_some(), named);
        wait(&mut world, 40);
        assert_eq!(world.legends.iter().any(|l| l.id == hunter && l.fame == Fame::Hunt), named);
    }
}

/// Deux ordinateurs, sans rien de tout cela : la partie va son cours, se range et reprend pareille.
#[test]
fn a_bare_game_plays_on() {
    let mut world = without(&Twist::ALL);
    assert_eq!(world.rules.cuts, Cuts::ALL);
    world.bots = (0..2).map(|p| Bot::new(p, Level::Hard)).collect();
    for tick in 1..=24_000 {
        world.step(&[]);
        assert!(!world.events.iter().any(|e| matches!(e, Event::Famed(_) | Event::Hired { .. } | Event::Sooted(_))));
        assert!((0..2).all(|p| !world.weary(p)) && !world.winter());
        if tick % 8000 == 0 {
            let kept = serde_json::to_string(&world.save()).unwrap();
            let save: Save = serde_json::from_str(&kept).unwrap();
            let map = Arc::new(GameMap::generate(&save.setup));
            let mut again = World::resume(map, save).expect("la même partie");
            assert_eq!((again.rules, again.hash()), (world.rules, world.hash()));
            let mut on = World::resume(world.map.clone(), serde_json::from_str(&kept).unwrap()).unwrap();
            wait(&mut on, 200);
            wait(&mut again, 200);
            assert_eq!(on.hash(), again.hash());
        }
    }
    // L'un des deux a pu perdre : c'est aussi une partie.
    let ended = [0, 1].map(|p| (world.age(p), world.people(p).0));
    assert!(ended.iter().any(|(age, people)| *age >= 2 && *people > 60), "{ended:?}");
}

#[test]
fn an_older_game_goes_without_nothing() {
    let setup = Setup::new("AVANT", MapSize::Small, 2);
    let mut kept = serde_json::to_value(&setup).unwrap();
    assert!(kept["rules"].as_object_mut().unwrap().remove("cuts").is_some());
    let back: Setup = serde_json::from_value(kept).unwrap();
    assert_eq!(back, setup);
    // Ce que le jeu ne connaît pas ne vient pas d'ici.
    let odd: Cuts = serde_json::from_str("60000").unwrap();
    assert!(setup.valid() && !Setup { rules: Rules { cuts: odd, ..setup.rules }, ..setup }.valid());
}
