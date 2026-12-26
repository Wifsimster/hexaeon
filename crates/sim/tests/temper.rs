//! Le caractère des îles : chacun sa règle, la même pour tous, et jamais personne d'enfermé.

use std::sync::Arc;

use sim::season::{DEEP, FAIR, LONG, WINTER};
use sim::temper::{FLOOD, RUMBLE, SWELL, TIDE};
use sim::terrain::{Deposit, FAR, Water};
use sim::{
    Biome, Bot, Event, Fog, GameMap, Good, Kind, Level, Make, MapSize, No, Rules, Save, Setup, Target, Task, Temper, World,
};
use sim::{Command, Order, Walk};

/// La première île de ce caractère.
fn island(temper: Temper, size: MapSize, players: u8) -> GameMap {
    let maps = (0..200).map(|k| GameMap::generate(&Setup::new(format!("ILE{k}"), size, players)));
    maps.into_iter().find(|m| m.temper == temper).expect("une île de ce caractère")
}

fn world(temper: Temper, fog: Fog) -> World {
    World::on(Arc::new(island(temper, MapSize::Small, 2)), Rules { fog, ..Rules::default() })
}

fn wait(world: &mut World, until: u32) {
    while world.tick < until {
        world.step(&[]);
    }
}

fn order(world: &mut World, command: Command) {
    world.step(&[Order { player: 0, command }]);
}

/// Où l'on peut marcher.
fn open(world: &World) -> Vec<usize> {
    (0..world.land.grid().len()).filter(|&i| world.land.terrain.walkable(i)).collect()
}

/// Chaque caractère a sa part ; et pas de volcan qui gronde sans volcan.
#[test]
fn every_temper_has_its_share() {
    let mut count = [0; Temper::ALL.len()];
    for k in 0..300 {
        let map = GameMap::generate(&Setup::new(format!("HUMEUR{k}"), MapSize::Small, 2));
        count[map.temper as usize] += 1;
        assert!(map.temper != Temper::Fire || !map.terrain.craters.is_empty());
        assert_eq!(map.temper == Temper::Tides, map.terrain.low.contains(&true));
    }
    assert!(count.iter().all(|n| (30..75).contains(n)), "{count:?}");
    let mist = |fog| Temper::Mist.under(&Rules { fog, ..Rules::default() });
    assert_eq!((mist(Fog::Clear), mist(Fog::Full)), (Temper::Calm, Temper::Mist));
}

/// La mer couvre toutes les plages, et ce qui reste au sec tient d'un seul morceau, sur toutes les îles.
#[test]
fn the_tide_never_cuts_an_island() {
    let mut spits = 0;
    for k in 0..60 {
        for (size, players) in [(MapSize::Small, 2), (MapSize::Large, 4)] {
            let map = GameMap::generate(&Setup::new(format!("MAREE{k}"), size, players));
            if map.temper != Temper::Tides {
                continue;
            }
            let mut t = map.terrain.clone();
            for &s in &map.starts {
                t.blocked[s] = false;
            }
            // À marée basse, chacun a son rocher à la même distance.
            let sea = (0..t.grid.len()).filter(|&i| t.low[i] && t.water[i] == Water::Ford);
            spits += sea.clone().filter(|&i| t.deposit[i] == Deposit::None).count();
            assert_eq!(sea.filter(|&i| t.deposit[i] != Deposit::None).count(), 3 * usize::from(players));
            let whole = t.flow_to(&[map.starts[0]]);
            let dry: Vec<usize> = (0..t.grid.len()).filter(|&i| t.walkable(i) && !t.low[i] && whole[i] < FAR).collect();
            for i in 0..t.grid.len() {
                t.blocked[i] = t.low[i];
            }
            let flooded = t.flow_to(&[map.starts[0]]);
            assert!(dry.iter().all(|&i| flooded[i] < FAR), "MAREE{k} {size:?}");
        }
    }
    assert!(spits > 100);
}

/// Annoncée, la mer monte, porte à terre ceux qui traînent sans leur faire de mal, puis se retire.
#[test]
fn the_sea_carries_everyone_ashore() {
    let mut world = world(Temper::Tides, Fog::Clear);
    let before = open(&world).len();
    let low: Vec<usize> = (0..world.land.grid().len()).filter(|&i| world.land.terrain.low[i]).collect();
    let tide = world.tide().unwrap();
    assert!(!tide.high && tide.left == TIDE - FLOOD);
    let hp = world.units.iter().map(|u| u.hp).sum::<i32>();
    // Chacun sur sa plage, ou au bout d'un banc de sable.
    let spots: Vec<usize> = low.iter().copied().filter(|&i| world.land.terrain.walkable(i)).collect();
    for (k, u) in world.units.iter_mut().enumerate() {
        let (x, z) = world.map.terrain.grid.center(spots[k * spots.len() / 16]);
        // Tous du même peuple : seule la mer pourrait les blesser.
        (u.x, u.z, u.owner) = (x, z, 0);
    }
    wait(&mut world, TIDE - FLOOD - SWELL);
    assert!(world.units.iter().all(|u| world.land.terrain.low[world.land.cell(u.x, u.z).unwrap()]), "personne n'a bougé");
    // Ils arrivent à pied sec avant la mer, sans saut.
    while world.tick < TIDE - FLOOD {
        let was: Vec<_> = world.units.iter().map(|u| (u.x, u.z)).collect();
        world.step(&[]);
        for (u, (x, z)) in world.units.iter().zip(was) {
            assert!((u.x - x).abs().max((u.z - z).abs()) < 400, "{} fait un bond", u.id);
        }
    }
    world.step(&[]);
    assert!(world.tide().unwrap().high && world.units.len() == 16);
    assert_eq!(world.units.iter().map(|u| u.hp).sum::<i32>(), hp);
    assert!(world.units.iter().all(|u| world.land.free(u.x, u.z)), "au sec, et libres");
    assert!(low.iter().all(|&i| !world.land.terrain.walkable(i)) && open(&world).len() < before);
    // Une plage n'est plus un but, et l'on n'y bâtit jamais.
    let beach = low.iter().copied().find(|&i| world.land.terrain.water[i] == Water::Land).unwrap();
    let (x, z) = world.land.grid().center(beach);
    let units: Vec<u32> = world.units.iter().filter(|u| u.owner == 0).map(|u| u.id).collect();
    order(&mut world, Command::Move { units, x, z, how: Walk::Go, after: false });
    wait(&mut world, TIDE);
    assert!(world.units.iter().all(|u| !world.land.terrain.low[world.land.cell(u.x, u.z).unwrap()]));
    world.step(&[]);
    assert!(!world.tide().unwrap().high && open(&world).len() == before);
    let refused = |i: &usize| world.land.stands(Make::Hut, world.land.grid().center(*i).0, world.land.grid().center(*i).1);
    assert!(low.iter().all(|i| refused(i).is_err()) && low.iter().any(|i| refused(i) == Err(No::Tide)));
}

/// On travaille sur le rocher à marée basse, on attend au sec, et l'on y retourne.
#[test]
fn the_rock_waits_for_the_ebb() {
    let mut world = world(Temper::Tides, Fog::Clear);
    let t = &world.land.terrain;
    let me = t.flow_to(&[world.map.door(0).unwrap()]);
    let near = |i: usize| t.grid.near(i).map(|j| me[j]).min().unwrap();
    let rock = (0..t.grid.len()).filter(|&i| t.low[i] && t.deposit[i] != Deposit::None).min_by_key(|&i| near(i)).unwrap();
    let good = world.land.good(rock).unwrap();
    assert!(matches!(good, Good::Stone | Good::Ore));
    let units: Vec<u32> = world.units.iter().filter(|u| u.owner == 0 && !u.kind.soldier()).map(|u| u.id).collect();
    order(&mut world, Command::Use { units, on: Target::Node(rock as u32), after: false });
    let left = |world: &World| -> i32 {
        let t = &world.map.terrain;
        (0..t.grid.len()).filter(|&i| t.low[i]).map(|i| i32::from(world.land.left[i])).sum()
    };
    let full = left(&world);
    wait(&mut world, TIDE - FLOOD + 20);
    let first = left(&world);
    assert!(first < full, "on y a travaillé");
    let busy = |world: &World| world.units.iter().filter(|u| matches!(u.task, Task::Gather(..))).count();
    assert_eq!(busy(&world), 6, "personne n'a abandonné");
    wait(&mut world, TIDE - 1);
    assert_eq!((left(&world), busy(&world)), (first, 6));
    wait(&mut world, TIDE + 1200);
    assert!(left(&world) < first, "et l'on y est retourné");
}

/// Coupé, un bois repousse en quatre à six minutes, sauf là où l'on bâtit ou passe.
#[test]
fn a_forest_grows_back() {
    let mut world = world(Temper::Calm, Fog::Clear);
    let t = &world.land.terrain;
    let deep = |i: usize| t.forest[i] && t.grid.within(i, 3).into_iter().filter(|&j| t.forest[j]).count() >= 12;
    let clear = |all: &[usize], i: usize, least: i32| all.iter().all(|&s| t.grid.distance(s, i) > least);
    let far = |i: usize| clear(&world.map.starts, i, 8) && clear(&world.map.posts, i, 4);
    let mut cells: Vec<usize> = Vec::new();
    for i in (0..t.grid.len()).filter(|&i| deep(i) && far(i)) {
        if cells.iter().all(|&c| t.grid.distance(c, i) > 5) {
            cells.push(i);
        }
    }
    assert!(cells.len() >= 4);
    let hut = cells[0];
    for &c in &cells {
        while !world.land.take(c) {}
    }
    let (x, z) = world.land.grid().center(hut);
    let house = sim::Building { id: 9000, make: Make::Hut, x, z, ..world.buildings[0].clone() };
    world.land.add(house.id, house.make, x, z);
    world.buildings.push(house);
    wait(&mut world, 400);
    let sprouts: Vec<u32> = world.saplings.iter().map(|s| s.cell).collect();
    assert_eq!(sprouts, cells[1..].iter().map(|c| *c as u32).collect::<Vec<_>>());
    // Une pousse n'est pas encore un arbre.
    assert!(world.land.good(cells[1]).is_none() && !world.land.terrain.forest[cells[1]]);
    let mut grown = Vec::new();
    while world.tick < 7800 {
        // On passe et repasse sur l'une d'elles.
        if world.tick.is_multiple_of(4) {
            let (x, z) = world.land.grid().center(cells[2]);
            world.trails.tread(x, z);
        }
        world.step(&[]);
        let tick = world.tick;
        grown.extend(world.events.iter().filter_map(|e| if let Event::Grown(c) = e { Some((*c as usize, tick)) } else { None }));
    }
    assert!(grown.iter().all(|(_, tick)| (4800..=7500).contains(tick)), "{grown:?}");
    let cells: Vec<usize> = cells.into_iter().enumerate().filter(|(k, _)| ![0, 2].contains(k)).map(|(_, c)| c).collect();
    assert!(cells.iter().all(|c| world.land.good(*c) == Some(Good::Wood) && world.land.left[*c] == 120));
    assert_eq!(grown.len(), cells.len());
}

/// La forêt envahissante gagne partout, mais ne prend jamais une maison et n'enferme personne.
#[test]
fn a_wild_forest_spreads() {
    let mut world = world(Temper::Wild, Fog::Clear);
    let count = |world: &World| world.land.terrain.forest.iter().filter(|f| **f).count();
    let (before, room) = (count(&world), open(&world).len());
    world.bots = (0..2).map(|p| Bot::new(p, Level::Normal)).collect();
    wait(&mut world, 6000);
    let after = count(&world);
    assert!(after > before * 14 / 10, "{before} puis {after}");
    assert!(open(&world).len() >= room, "on traverse un bois");
    for b in &world.buildings {
        let cell = world.land.cell(b.x, b.z).unwrap();
        assert!(!world.land.terrain.forest[cell], "{:?}", b.make);
    }
}

/// Ce que l'on ne regarde plus depuis une minute et demie se recouvre, et l'on oublie ce qui s'y trouvait.
#[test]
fn the_mist_comes_back() {
    let mut world = world(Temper::Mist, Fog::Full);
    let foe = world.buildings.iter().find(|b| b.owner == 1).unwrap().clone();
    let scout = world.units.iter().position(|u| u.owner == 0 && u.kind == Kind::Hunter).unwrap();
    let home = (world.units[scout].x, world.units[scout].z);
    (world.units[scout].x, world.units[scout].z) = (foe.x + 6000, foe.z);
    wait(&mut world, 6);
    assert!(world.explored(0, foe.x, foe.z) && world.recall(0, foe.id).is_some());
    let k = world.units.iter().position(|u| u.owner == 0 && u.kind == Kind::Hunter).unwrap();
    (world.units[k].x, world.units[k].z, world.units[k].foe, world.units[k].goal) = (home.0, home.1, None, None);
    let left = world.tick;
    wait(&mut world, left + 1500);
    assert!(world.explored(0, foe.x, foe.z) && world.recall(0, foe.id).is_some(), "pas encore");
    // Une partie rangée se souvient du temps passé.
    let save: Save = serde_json::from_str(&serde_json::to_string(&world.save()).unwrap()).unwrap();
    let mut back = World::resume(world.map.clone(), save).unwrap();
    for world in [&mut world, &mut back] {
        wait(world, left + 1860);
        assert!(!world.explored(0, foe.x, foe.z) && world.recall(0, foe.id).is_none());
        assert!(world.explored(0, home.0, home.1), "chez soi, on voit toujours");
    }
}

/// La mer prend des plages, la brume reprend ce que l'on a vu : un éclaireur ne s'arrête pas pour autant.
#[test]
fn scouts_cope_with_the_sea_and_the_mist() {
    let explore = |temper: Temper, ticks: u32| {
        let mut world = world(temper, Fog::Full);
        world.units.retain(|u| u.owner == 0);
        let units: Vec<u32> = world.units.iter().filter(|u| u.kind == Kind::Hunter).map(|u| u.id).collect();
        order(&mut world, Command::Scout { units: units.clone(), after: false });
        let mut charted = false;
        while world.tick < ticks && !charted {
            world.buildings.iter_mut().filter(|b| b.owner == 1).for_each(|b| b.cool = u16::MAX);
            world.step(&[]);
            charted = world.events.contains(&Event::Charted(0));
            let busy = units.iter().all(|&id| matches!(world.unit(id).unwrap().task, Task::Scout(_)));
            assert!(busy || charted, "{temper:?}, pas {} : quelqu'un s'est arrêté", world.tick);
        }
        (charted, world.charted(0))
    };
    let (charted, known) = explore(Temper::Tides, 16_000);
    assert!(charted && known > 85, "marées : {charted}, {known} %");
    let (charted, known) = explore(Temper::Mist, 9000);
    assert!(!charted && known > 60, "brume : {charted}, {known} %");
}

/// Ni la mer ni la forêt ne prennent un comptoir, et la brume n'efface pas ceux que l'on connaît.
#[test]
fn outposts_outlast_everything() {
    let mut world = world(Temper::Tides, Fog::Clear);
    let around = |map: &GameMap| map.posts.iter().flat_map(|&c| map.terrain.grid.within(c, 1)).collect::<Vec<usize>>();
    assert!(around(&world.map).into_iter().all(|c| !world.map.terrain.low[c]));
    wait(&mut world, TIDE - 1);
    assert!(world.tide().unwrap().high);
    let from = (0..2).map(|p| world.land.terrain.flow_to(&[world.map.door(p).unwrap()]));
    let near = |flow: &[i32], c: usize| world.land.grid().near(c).any(|j| flow[j] < FAR);
    assert!(from.into_iter().all(|flow| world.map.posts.iter().all(|&c| near(&flow, c))), "à marée haute, la route tient");

    let mut world = self::world(Temper::Wild, Fog::Clear);
    wait(&mut world, 6000);
    assert!(around(&world.map).into_iter().all(|c| !world.land.terrain.forest[c]));

    let mut world = self::world(Temper::Mist, Fog::Full);
    let spy = world.units.iter().position(|u| u.owner == 0 && u.kind == Kind::Hunter).unwrap();
    let (home, post) = ((world.units[spy].x, world.units[spy].z), (world.posts[1].x, world.posts[1].z));
    (world.units[spy].x, world.units[spy].z) = (post.0 + 3000, post.1);
    wait(&mut world, 6);
    (world.units[spy].x, world.units[spy].z, world.units[spy].goal) = (home.0, home.1, None);
    wait(&mut world, 2400);
    assert!(world.explored(0, post.0, post.1) && !world.explored(0, post.0 + 5000, post.1));
}

/// Le volcan prévient, ses bombes tombent où il l'a dit, jamais sur un foyer, et ses cendres nourrissent les champs.
#[test]
fn a_volcano_warns_then_strikes() {
    let mut world = world(Temper::Fire, Fog::Clear);
    let calm = world.hash();
    assert!(world.bombs().is_empty() && world.hash() == calm);
    while world.bombs().is_empty() {
        world.step(&[]);
    }
    assert!((4800..6000).contains(&world.tick));
    let told = world.bombs();
    let first = told[0].land;
    assert!(first >= world.tick + RUMBLE - 1, "on a le temps de partir");
    let crater = world.map.terrain.craters[0];
    let at = world.land.grid().center(crater);
    assert!(!world.ashes(at.0, at.1));
    for b in &told {
        let far = |s: &usize| {
            let (x, z) = world.land.grid().center(*s);
            f64::from(x - b.x).hypot(f64::from(z - b.z))
        };
        assert!(world.map.starts.iter().all(|s| far(s) > 6000.0));
        assert!(world.map.terrain.craters.iter().any(|c| far(c) < 14_000.0));
    }
    // Quelqu'un reste dessous, un autre s'écarte.
    let (stays, leaves) = (world.units[0].id, world.units[1].id);
    (world.units[0].x, world.units[0].z) = (told[0].x, told[0].z);
    let mut fallen = Vec::new();
    let end = world.eruption().unwrap().end();
    while world.tick <= end {
        world.step(&[]);
        fallen.extend(world.events.iter().filter_map(|e| if let Event::Blast { x, z } = e { Some((*x, *z)) } else { None }));
    }
    assert_eq!(fallen, told.iter().map(|b| (b.x, b.z)).collect::<Vec<_>>());
    let hp = |id: u32| world.unit(id).map_or(0, |u| u.hp);
    assert!(hp(stays) < 40 && hp(leaves) == 40);
    assert!(world.ashes(at.0, at.1));
}

/// La belle saison ne change pas, l'hiver dure plus longtemps, et sa fin gèle tous les champs.
#[test]
fn a_long_winter_ends_in_deep_cold() {
    let (mut long, calm) = (world(Temper::Long, Fog::Clear), world(Temper::Calm, Fog::Clear));
    assert_eq!((long.year().long, calm.year().long), (FAIR + LONG, FAIR + WINTER));
    assert_eq!((long.year().left, long.deep(), calm.deep()), (calm.year().left, DEEP, 0));
    let slept = Biome::INLAND.map(|ground| (long.sleep(0, ground), calm.sleep(0, ground)));
    assert_eq!(slept.map(|s| s.0), Biome::INLAND.map(|g| if g.freezes() { LONG } else { DEEP }));
    assert_eq!(slept.map(|s| s.1), Biome::INLAND.map(|g| if g.freezes() { WINTER } else { 0 }));
    long.bots = (0..2).map(|p| Bot::new(p, Level::Normal)).collect();
    let mut weary = 0;
    let (mut early, mut late) = (0, 0);
    while long.tick < FAIR + LONG && long.winner().is_none() {
        long.step(&[]);
        weary += u32::from(long.weary(0)) + u32::from(long.weary(1));
        let asleep = |hardy: bool| long.buildings.iter().filter(|b| b.ground.freezes() != hardy && long.asleep(b)).count();
        let (day, cold) = (long.year().day, FAIR + LONG - DEEP);
        assert!(long.winter() || asleep(true) + asleep(false) == 0);
        if day < cold { early += asleep(true) } else { late += asleep(true) }
    }
    assert!(early == 0 && late > 0, "{early} puis {late}");
    assert!(weary * 10 < long.tick, "{weary} pas sur {}", long.tick);
}

/// Rangée n'importe quand, une partie revient telle quelle : marée haute, pousses, éruption.
#[test]
fn every_temper_is_saved() {
    for temper in [Temper::Tides, Temper::Wild, Temper::Mist, Temper::Fire, Temper::Long] {
        let mut world = world(temper, Fog::Full);
        world.bots = (0..2).map(|p| Bot::new(p, Level::Hard)).collect();
        wait(&mut world, TIDE - FLOOD + 300);
        for more in [0, 3000] {
            let until = world.tick + more;
            wait(&mut world, until);
            let text = serde_json::to_string(&world.save()).unwrap();
            let again = || World::resume(world.map.clone(), serde_json::from_str::<Save>(&text).unwrap()).unwrap();
            let (mut back, mut twin) = (again(), again());
            assert_eq!(back.hash(), world.hash(), "{temper:?}");
            let (a, b) = (&back.land.terrain, &world.land.terrain);
            assert!(a.forest == b.forest && a.deposit == b.deposit && a.blocked == b.blocked, "{temper:?}");
            for _ in 0..600 {
                back.step(&[]);
                twin.step(&[]);
            }
            assert_eq!(back.hash(), twin.hash(), "{temper:?}");
        }
    }
}
