//! Le gardien de l'île : où il dort, ce qui le réveille, ce qu'il abat, et comment on le rendort.

use sim::giant::{FULL, GIRTH, LIE, RISE, STIR};
use sim::grid::HEX;
use sim::math::{around, length};
use sim::works::GOODS;
use sim::{
    Act, Biome, Bot, Command, End, Event, Fog, GameMap, Good, Kind, Level, Make, MapSize, Order, Phase, Rules, Save, Setup, Soil,
    Target, Task, Twist, World,
};

/// Sans vent : les fumées restent là où on les fait, et ce qu'il abat ne brûle rien d'autre.
fn world(seed: &str) -> World {
    let setup = Setup::new(seed, MapSize::Small, 2);
    World::new(&Setup { rules: Rules { fog: Fog::Clear, cuts: [Twist::Wind].into_iter().collect(), ..setup.rules }, ..setup })
}

fn step(world: &mut World, orders: &[(u8, Command)]) {
    let orders: Vec<Order> = orders.iter().map(|(player, command)| Order { player: *player, command: command.clone() }).collect();
    world.step(&orders);
}

/// Laisse passer le temps jusqu'à ce que cela arrive au gardien.
fn until(world: &mut World, most: u32, wanted: impl Fn(Act) -> bool) -> (Act, u8) {
    for _ in 0..most {
        world.step(&[]);
        let act = world.events.iter().find_map(|e| if let Event::Giant(act, p) = e { Some((*act, *p)) } else { None });
        if let Some(act) = act.filter(|(act, _)| wanted(*act)) {
            return act;
        }
    }
    panic!("rien en {most} pas : {:?}", world.giant);
}

/// Un village d'industrie : des fumées autour du foyer de ce joueur, et personne pour les servir.
fn smoke(world: &mut World, player: u8, count: usize) -> Vec<u32> {
    let home = world.buildings.iter().position(|b| b.owner == player && b.make == Make::Hearth).unwrap();
    world.buildings[home].age = 3;
    world.buildings[home].hp = world.buildings[home].full();
    let (x, z) = (world.buildings[home].x, world.buildings[home].z);
    let mut all = Vec::new();
    for k in 0..count {
        let make = [Make::Smelter, Make::Workshop][usize::from(k == 0)];
        let make = if k % 2 == 1 { Make::Factory } else { make };
        let spots = (30..160).flat_map(|r| (0..24).map(move |a| around(x, z, a, r * 120)));
        let at = spots.into_iter().find(|&(x, z)| world.fits(player, make, x, z).is_ok()).expect("une place");
        all.push(world.erect(player, make, at, 0));
    }
    all
}

/// Le gardien, debout chez ce joueur.
fn awake(seed: &str, player: u8) -> (World, Vec<u32>) {
    let mut world = world(seed);
    let fires = smoke(&mut world, player, 5);
    assert_eq!(until(&mut world, 9000, |a| a == Act::Wakes).1, player);
    (0..RISE).for_each(|_| world.step(&[]));
    assert_eq!(world.giant.as_ref().unwrap().phase, Phase::Angry(player));
    (world, fires)
}

#[test]
fn every_island_has_its_hill_away_from_everyone() {
    let (mut seen, mut grounds) = (0, [0; 6]);
    for (size, players) in [(MapSize::Small, 2), (MapSize::Medium, 2), (MapSize::Medium, 3), (MapSize::Large, 4)] {
        for k in 0..20 {
            let world = World::new(&Setup::new(format!("COLLINE{k}"), size, players));
            let Some(g) = &world.giant else { continue };
            seen += 1;
            grounds[g.ground as usize] += 1;
            assert!(g.asleep() && world.land.ground(g.x, g.z) == g.ground);
            for b in &world.buildings {
                assert!(length(b.x - g.x, b.z - g.z) > 14 * HEX, "trop près du foyer de {}", b.owner);
            }
            // On n'y bâtit pas, on n'y marche pas, et l'on passe encore partout.
            assert!(!world.land.free(g.x, g.z) && world.land.stands(Make::Hut, g.x + GIRTH, g.z).is_err());
            let region = |p: usize| world.land.region(world.buildings[p].x, world.buildings[p].z);
            assert!((1..players.into()).all(|p| region(p) == region(0)));
            let map = GameMap::generate(&Setup::new(format!("COLLINE{k}"), size, players));
            let mut ways: Vec<i32> =
                map.starts.iter().map(|&s| map.terrain.flow_to(&[s])[map.terrain.grid.cell_at(g.x, g.z).unwrap()]).collect();
            ways.sort_unstable();
            assert!(ways[1] <= ways[0] * 2, "{size:?} {players} {k} : {ways:?}");
        }
    }
    println!("{seen} gardiens sur 80, par terrain {grounds:?}");
    assert!(seen >= 78 && grounds.iter().filter(|n| **n > 0).count() >= 5, "{seen}, {grounds:?}");
}

#[test]
fn a_clean_island_lets_him_sleep() {
    let mut world = world("VOISINS");
    (0..12_000).for_each(|_| world.step(&[]));
    let g = world.giant.as_ref().unwrap();
    assert!(g.asleep() && g.wrath == 0);
    // Et la terre va mieux tout autour de lui.
    let (x, z) = around(g.x, g.z, 5, GIRTH + HEX);
    assert_eq!(Soil::of(world.soil(x, z)), Soil::Tended);
}

#[test]
fn smoke_wakes_him_and_he_only_breaks_what_smokes() {
    let mut world = world("VOISINS");
    let fires = smoke(&mut world, 1, 5);
    let others: Vec<u32> = world.buildings.iter().filter(|b| !fires.contains(&b.id)).map(|b| b.id).collect();
    assert_eq!(until(&mut world, 9000, |_| true), (Act::Stirs, 1));
    let warned = world.tick;
    assert!((STIR..FULL).contains(&world.giant.as_ref().unwrap().wrath));
    assert_eq!(until(&mut world, 9000, |_| true), (Act::Wakes, 1));
    assert!(world.tick - warned > 600, "une demi-minute pour y faire quelque chose");
    assert_eq!(until(&mut world, 6000, |_| true), (Act::Goes(End::Sated), 1));
    let left = fires.iter().filter(|id| world.building(**id).is_some()).count();
    assert!((1..=3).contains(&left), "il en reste {left} sur 5");
    assert!(others.iter().all(|id| world.building(*id).is_some_and(|b| !b.hurt())), "il ne touche qu'à ce qui fume");
    // Il rentre se coucher, là où il dormait, et l'on ne marche plus sur sa colline.
    for _ in 0..6000 {
        world.step(&[]);
        if world.giant.as_ref().unwrap().asleep() {
            break;
        }
    }
    let g = world.giant.as_ref().unwrap();
    assert!(g.asleep() && (g.x, g.z) == g.nest && !world.land.free(g.x, g.z));
}

#[test]
fn settlers_calm_him_and_the_land_heals_under_his_feet() {
    let (mut world, fires) = awake("VOISINS", 1);
    let crew: Vec<u32> = world.units.iter().filter(|u| u.owner == 1 && u.kind == Kind::Settler).map(|u| u.id).collect();
    step(&mut world, &[(1, Command::Use { units: crew.clone(), on: Target::Giant, after: false })]);
    assert!(crew.iter().all(|id| world.unit(*id).unwrap().task == Task::Soothe));
    assert_eq!(until(&mut world, 4000, |a| matches!(a, Act::Goes(_))), (Act::Goes(End::Soothed), 1));
    assert!(crew.iter().all(|id| world.unit(*id).is_some_and(|u| u.hp == u.full())), "il ne touche pas à qui le soigne");
    assert!(fires.iter().filter(|id| world.building(**id).is_some()).count() >= 4);
    let (x, z) = world.giant.as_ref().map(|g| (g.x, g.z)).unwrap();
    (0..200).for_each(|_| world.step(&[]));
    assert_eq!(Soil::of(world.soil(x, z)), Soil::Tended);
    assert!(crew.iter().all(|id| world.unit(*id).unwrap().task != Task::Soothe), "il n'a plus besoin de personne");
}

#[test]
fn one_may_calm_him_before_he_rises() {
    let mut world = world("VOISINS");
    smoke(&mut world, 1, 5);
    until(&mut world, 9000, |a| a == Act::Stirs);
    let crew: Vec<u32> = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    step(&mut world, &[(0, Command::Use { units: crew, on: Target::Giant, after: false })]);
    assert_eq!(until(&mut world, 3000, |_| true), (Act::Settles, 0));
    // Il dort d'un trait un bon moment, même au milieu des fumées.
    (0..6000).for_each(|_| world.step(&[]));
    assert!(world.giant.as_ref().unwrap().asleep());
}

#[test]
fn soldiers_drive_him_back_and_take_what_he_drops() {
    let (mut world, _) = awake("VOISINS", 1);
    let g = world.giant.clone().unwrap();
    let army: Vec<u32> = (0..16)
        .map(|k| {
            let kind = [Kind::Warrior, Kind::Hunter][k % 2];
            world.enlist(0, (kind, Biome::Meadow, 3), around(g.x, g.z, k as i32 * 3, 5000))
        })
        .collect();
    step(&mut world, &[(0, Command::Use { units: army.clone(), on: Target::Giant, after: false })]);
    assert!(army.iter().all(|id| world.unit(*id).unwrap().task == Task::Attack(Target::Giant)));
    let before = world.stock[0];
    assert_eq!(until(&mut world, 4000, |a| matches!(a, Act::Goes(_))), (Act::Goes(End::Beaten), 0));
    let won = std::array::from_fn::<i32, GOODS, _>(|k| world.stock[0][k] - before[k]);
    let spoils = g.spoils();
    assert!(won[Good::Coin as usize] == spoils[Good::Coin as usize] && won[Good::Ore as usize] == spoils[Good::Ore as usize]);
    let alive = army.iter().filter(|id| world.unit(**id).is_some()).count();
    assert!((6..=15).contains(&alive), "il en reste {alive} sur 16");
    // Il rentre, et l'on ne peut plus rien lui faire.
    assert!(world.locate(Target::Giant).is_none());
    (0..3).for_each(|_| world.step(&[]));
    assert!(army.iter().filter_map(|id| world.unit(*id)).all(|u| u.foe != Some(Target::Giant)));
}

/// Sans qu'on le leur dise, ceux du village se défendent ; et les tours aussi.
#[test]
fn the_village_defends_itself() {
    let (mut world, _) = awake("VOISINS", 1);
    let home = world.buildings.iter().find(|b| b.owner == 1).map(|b| (b.x, b.z)).unwrap();
    for k in 0..4 {
        world.enlist(1, (Kind::Warrior, Biome::Meadow, 3), around(home.0, home.1, k * 6, 3000));
    }
    world.enlist(0, (Kind::Warrior, Biome::Meadow, 3), around(home.0, home.1, 3, 9000));
    let mut fought = false;
    for _ in 0..3000 {
        world.step(&[]);
        fought |= world.units.iter().any(|u| u.owner == 1 && u.kind == Kind::Warrior && u.foe == Some(Target::Giant));
        assert!(world.units.iter().all(|u| u.owner == 1 || u.foe != Some(Target::Giant)), "ce n'est pas l'affaire des autres");
        if fought {
            return;
        }
    }
    panic!("personne ne s'est battu");
}

/// Rangée pendant qu'il marche, la partie reprend au même pas.
#[test]
fn a_saved_giant_goes_on_walking() {
    let (mut world, _) = awake("VOISINS", 1);
    world.bots = vec![Bot::new(1, Level::Normal)];
    (0..150).for_each(|_| world.step(&[]));
    let map = world.map.clone();
    let bytes = serde_json::to_vec(&world.save()).unwrap();
    let mut again = World::resume(map, serde_json::from_slice::<Save>(&bytes).unwrap()).expect("la même île");
    assert_eq!(again.giant, world.giant);
    for _ in 0..600 {
        world.step(&[]);
        again.step(&[]);
    }
    assert_eq!((again.hash(), &again.giant), (world.hash(), &world.giant));
}

#[test]
fn he_lies_down_in_his_own_time() {
    let (mut world, fires) = awake("VOISINS", 1);
    (0..200).for_each(|_| world.step(&[]));
    // Plus rien ne fume : il s'en retourne aussitôt.
    let raze: Vec<(u8, Command)> = fires.into_iter().map(|id| (1, Command::Raze { building: id })).collect();
    step(&mut world, &raze);
    assert!(world.events.contains(&Event::Giant(Act::Goes(End::Sated), 1)));
    for _ in 0..4000 {
        world.step(&[]);
        if let Phase::Lying(_) = world.giant.as_ref().unwrap().phase {
            break;
        }
    }
    let since = world.tick;
    while !world.giant.as_ref().unwrap().asleep() {
        world.step(&[]);
    }
    assert!((LIE - 2..=LIE + 2).contains(&(world.tick - since)));
}
