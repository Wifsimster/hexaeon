//! L'équilibre des terrains, mesuré : l'ordinateur contre lui-même, chaque terrain contre chaque autre.
//!
//! `cargo run --release -p sim --example duels -- [parties par paire] [niveau, par exemple Hard]
//! [caractère, par exemple Tides]`
//! `cargo run --release -p sim --example duels -- commerce [parties]` : avec des marchés contre sans marché.
//! `cargo run --release -p sim --example duels -- mercenaires [parties] [niveau]` : qui en engage contre qui n'en engage pas.
//! `cargo run --release -p sim --example duels -- ports [parties] [niveau]` : qui bâtit des ports contre qui n'en bâtit pas.
//! `cargo run --release -p sim --example duels -- savoir [parties] [niveau]` : qui étudie contre qui n'étudie pas.
//! `cargo run --release -p sim --example duels -- traditions [parties]` : ce que l'on fait d'ordinaire entre deux époques.
//! `cargo run --release -p sim --example duels -- tenir [parties] [niveau]` : ce que tient un village sans armée.
//! `cargo run --release -p sim --example duels -- équipes [parties] [niveau]` : à quatre, deux contre deux ; puis ce que
//! tient un village sans armée qu'un ordinateur défend.
//! `cargo run --release -p sim --example duels -- éclaireurs [parties] [niveau]` : quand on trouve les autres.
//! `cargo run --release -p sim --example duels -- mêlée` : à prix égal, qui l'emporte sur qui, et qui abat quoi.
//! `cargo run --release -p sim --example duels -- allure [parties]` : ce que coûte un pas de la partie, à quatre, au fil du temps.
//! `cargo run --release -p sim --example duels -- gardien [parties] [niveau] [sans-vent]` : quand le géant se lève, contre qui, et
//! comment cela finit.
//! `cargo run --release -p sim --example duels -- légendes [parties] [niveau]` : qui se fait un nom, quand, et ce qu'il devient.
//! `cargo run --release -p sim --example duels -- époques [parties] [niveau]` : quand on y entre, si personne n'attaque.
//! `cargo run --release -p sim --example duels -- barrages [parties] [niveau]` : combien d'îles ont un gué près d'un foyer, ce que
//! les barrages y font, puis qui en bâtit contre qui n'en bâtit pas.

use std::collections::BTreeMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};

use sim::grid::{HEX, STEP_X};
use sim::lore::CREEDS;
use sim::math::length;
use sim::{
    AGES, Biome, Bot, Building, Command, Creed, Event, Fog, GameMap, Good, Kind, Lesson, Level, Make, MapSize, Order, Rules,
    Setup, Side, Sides, Target, Twist, Unit, Walk, World,
};

/// Au bout de quarante minutes, personne n'a gagné.
const LONG: u32 = 48_000;

#[derive(Default)]
struct Score {
    won: u32,
    lost: u32,
    drawn: u32,
    minutes: u32,
}

/// Celui qui commerce, étudie, arme des navires ou engage des mercenaires, contre celui qui ne le fait pas, une fois de chaque côté de chaque île.
fn versus(games: u32, level: Level, without: fn(&mut Bot)) {
    let (next, all) = (AtomicU32::new(0), Mutex::new((Score::default(), BTreeMap::<Biome, [u32; 2]>::new(), [0i64; 6])));
    std::thread::scope(|s| {
        for _ in 0..threads() {
            s.spawn(|| {
                loop {
                    let k = next.fetch_add(1, Ordering::Relaxed);
                    if k >= games {
                        return;
                    }
                    let size = MapSize::ALL[k as usize / 2 % 3];
                    let mut world = World::new(&Setup::new(format!("TROC{}", k / 2), size, 2));
                    let trader = (k % 2) as usize;
                    world.bots = (0..2).map(|p| Bot::new(p, level)).collect();
                    without(&mut world.bots[1 - trader]);
                    let (mut first, mut hired) = (0, 0);
                    while world.winner().is_none() && world.tick < LONG {
                        world.step(&[]);
                        hired += world.events.iter().filter(|e| matches!(e, Event::Hired { .. })).count();
                        if first == 0 && world.units.iter().any(|u| u.kind == Kind::Caravan) {
                            first = world.tick;
                        }
                    }
                    let mut all = all.lock().unwrap();
                    let (score, homes, sums) = &mut *all;
                    let won = world.winner() == Some(trader as u8);
                    match world.winner() {
                        Some(_) if won => score.won += 1,
                        Some(_) => score.lost += 1,
                        None => score.drawn += 1,
                    }
                    let home = homes.entry(world.map.home(trader)).or_default();
                    (home[0], home[1]) = (home[0] + u32::from(won), home[1] + 1);
                    let tale = &world.tales;
                    let more = [world.tick, first].map(i64::from);
                    let more = [
                        more[0],
                        more[1],
                        tale[trader].traded.into(),
                        tale[trader].gathered.into(),
                        tale[1 - trader].gathered.into(),
                        hired as i64,
                    ];
                    sums.iter_mut().zip(more).for_each(|(a, b)| *a += b);
                }
            });
        }
    });
    let (score, homes, sums) = all.into_inner().unwrap();
    let n = i64::from(games);
    println!("{} gagnées, {} perdues, {} sans fin", score.won, score.lost, score.drawn);
    println!(
        "{} % ; première caravane à {} min, partie de {} min",
        (2 * score.won + score.drawn) * 50 / games,
        sums[1] / n / 1200,
        sums[0] / n / 1200
    );
    println!("pièces gagnées {}, récolté {} contre {}", sums[2] / n, sums[3] / n, sums[4] / n);
    println!("contrats de mercenaires : {:.1} par partie", sums[5] as f32 / n as f32);
    for (home, [won, all]) in homes {
        println!("  {home:?} : {won} sur {all}");
    }
}

fn threads() -> usize {
    std::thread::available_parallelism().map_or(4, |n| n.get() * 2 / 3)
}

/// Quatre adversaires difficiles sur une grande île : le temps que prend un pas, toutes les cinq minutes, en microsecondes.
fn pace(games: u32) {
    let mut all = BTreeMap::<u32, Vec<u32>>::new();
    let mut folk = BTreeMap::<u32, (usize, u32)>::new();
    for k in 0..games {
        let mut world = World::new(&Setup::new(format!("ALLURE{k}"), MapSize::Large, 4));
        world.bots = (0..4).map(|p| Bot::new(p, Level::Hard)).collect();
        while world.winner().is_none() && world.tick < LONG {
            let span = world.tick / 6000 * 5;
            let start = std::time::Instant::now();
            world.step(&[]);
            all.entry(span).or_default().push(start.elapsed().as_micros() as u32);
            if world.tick.is_multiple_of(1200) {
                let (sum, n) = folk.entry(span).or_default();
                (*sum, *n) = (*sum + world.units.len(), *n + 1);
            }
        }
    }
    for (span, mut costs) in all {
        costs.sort_unstable();
        let at = |part: usize| costs[(costs.len() - 1) * part / 1000];
        let (sum, n) = folk.get(&span).copied().unwrap_or((0, 1));
        println!(
            "dès {span:>2} min : {:>4} gens, moyenne {:>5}, moitié {:>5}, 990 ‰ {:>6}, 999 ‰ {:>6}, pire {:>6}",
            sum as u32 / n.max(1),
            costs.iter().map(|c| u64::from(*c)).sum::<u64>() / costs.len() as u64,
            at(500),
            at(990),
            at(999),
            at(1000)
        );
    }
}

/// Par tradition et par époque que l'on quitte : ce que dépasse un village sur deux, puis un sur cinq.
fn deeds(games: u32) {
    let next = AtomicU32::new(0);
    let all = Mutex::new(vec![vec![Vec::<i32>::new(); AGES - 1]; CREEDS]);
    // Combien de fois chacune est proposée, puis choisie par l'ordinateur ; et combien de découvertes à chaque passage.
    let (offers, finds) = (Mutex::new(BTreeMap::<Creed, [u32; 2]>::new()), Mutex::new([[0; 2]; AGES]));
    std::thread::scope(|s| {
        for _ in 0..threads() {
            s.spawn(|| {
                loop {
                    let k = next.fetch_add(1, Ordering::Relaxed);
                    if k >= games {
                        return;
                    }
                    // Plus on est nombreux, plus la partie va loin.
                    let kind = k as usize % 3;
                    let mut world = World::new(&Setup::new(format!("PEUPLE{k}"), MapSize::ALL[kind], kind as u8 + 2));
                    let level = if k.is_multiple_of(2) { Level::Normal } else { Level::Hard };
                    world.bots = (0..world.out.len() as u8).map(|p| Bot::new(p, level)).collect();
                    let mut since = vec![[0; CREEDS]; world.out.len()];
                    while world.winner().is_none() && world.tick < 2 * LONG {
                        world.step(&[]);
                        for event in &world.events {
                            if let Event::Followed(_, creed) = event {
                                offers.lock().unwrap().entry(*creed).or_default()[1] += 1;
                            }
                            let Event::Epoch(p) = event else { continue };
                            let (mind, from) = (world.mind(*p), usize::from(world.age(*p)) - 1);
                            mind.offer.iter().for_each(|(c, _)| offers.lock().unwrap().entry(*c).or_default()[0] += 1);
                            let mut known = finds.lock().unwrap();
                            known[from][0] += 1;
                            known[from][1] += Lesson::all().filter(|l| mind.knows(*l)).count();
                            for (c, (now, was)) in mind.deeds().iter().zip(&mut since[usize::from(*p)]).enumerate() {
                                all.lock().unwrap()[c][from].push(now - *was);
                                *was = *now;
                            }
                        }
                    }
                }
            });
        }
    });
    let offers = offers.into_inner().unwrap();
    for (creed, mut ages) in Creed::ALL.into_iter().zip(all.into_inner().unwrap()) {
        let usual = ages.iter_mut().map(|all| {
            all.sort_unstable();
            [5, 8].map(|part| all.get(all.len() * part / 10).copied().unwrap_or(0))
        });
        let [offered, kept] = offers.get(&creed).copied().unwrap_or_default();
        println!("{:<8}{:?} ; proposée {offered} fois, gardée {kept}", format!("{creed:?}"), usual.collect::<Vec<_>>());
    }
    for (age, [n, known]) in finds.into_inner().unwrap().into_iter().enumerate().filter(|(_, [n, _])| *n > 0) {
        println!("époque {} : {n} passages, {:.1} découvertes", age + 1, known as f32 / n as f32);
    }
}

/// L'ordinateur seul face à un voisin qui ne fait rien : à quelle minute il entre dans chaque époque, terrain par terrain.
fn epochs(games: u32, level: Level) {
    let next = AtomicU32::new(0);
    let all = Mutex::new(BTreeMap::<Biome, (u32, [Vec<u32>; AGES - 1])>::new());
    std::thread::scope(|s| {
        for _ in 0..threads() {
            s.spawn(|| {
                loop {
                    let k = next.fetch_add(1, Ordering::Relaxed);
                    if k >= games {
                        return;
                    }
                    let mut world = World::new(&Setup::new(format!("SEUL{k}"), MapSize::ALL[k as usize % 3], 2));
                    world.bots = vec![Bot::new(0, level)];
                    let mut when = Vec::new();
                    while world.tick < LONG && when.len() < AGES - 1 {
                        world.step(&[]);
                        when.extend(world.events.iter().filter(|e| **e == Event::Epoch(0)).map(|_| world.tick));
                    }
                    let mut all = all.lock().unwrap();
                    let (n, ages) = all.entry(world.map.home(0)).or_default();
                    *n += 1;
                    ages.iter_mut().zip(when).for_each(|(all, tick)| all.push(tick));
                }
            });
        }
    });
    println!("combien y arrivent, et à quelle minute en moyenne");
    for (home, (n, ages)) in all.into_inner().unwrap() {
        let minute = |all: Vec<u32>| (all.len(), all.iter().sum::<u32>() as f32 / 1200.0 / all.len().max(1) as f32);
        let ages: Vec<String> = ages.into_iter().map(minute).map(|(n, at)| format!("{n:>3} à {at:>4.1}")).collect();
        println!("{:<10}sur {n:>3} : {}", format!("{home:?}"), ages.join(" | "));
    }
}

/// Quelqu'un qui débute, avec ses deux premiers chasseurs et pas un de plus, face à un, deux ou trois adversaires :
/// quand vient le premier assaut, combien ils sont, et combien de villages tiennent encore.
fn hold(games: u32, level: Level) {
    const MINUTES: [u32; 5] = [10, 15, 20, 30, 40];
    for rivals in 1..=3u8 {
        let next = AtomicU32::new(0);
        let all = Mutex::new((Vec::<u32>::new(), Vec::<(u32, usize)>::new(), 0u32));
        std::thread::scope(|s| {
            for _ in 0..threads() {
                s.spawn(|| {
                    loop {
                        let k = next.fetch_add(1, Ordering::Relaxed);
                        if k >= games {
                            return;
                        }
                        let size = MapSize::ALL[usize::from(rivals) - 1];
                        let mut world = World::new(&Setup::new(format!("TENIR{k}"), size, rivals + 1));
                        world.bots = (0..=rivals).map(|p| Bot::new(p, level)).collect();
                        world.bots[0] = Bot::new(0, Level::Easy);
                        world.bots[0].meek = true;
                        let home = world.buildings.iter().find(|b| b.owner == 0).map(|b| (b.x, b.z)).unwrap();
                        let (mut first, mut raids, mut last) = (None::<(u32, usize)>, 0, 0);
                        while world.tick < LONG && !world.out[0] {
                            world.step(&[]);
                            if !world.tick.is_multiple_of(100) {
                                continue;
                            }
                            let near =
                                |u: &&Unit| u.owner != 0 && u.kind.soldier() && length(u.x - home.0, u.z - home.1) < 12 * HEX;
                            let n = world.units.iter().filter(near).count();
                            if n < 2 {
                                continue;
                            }
                            raids += u32::from(last == 0 || world.tick - last > 1200);
                            last = world.tick;
                            let (since, most) = first.get_or_insert((world.tick, 0));
                            if world.tick < *since + 600 {
                                *most = n.max(*most);
                            }
                        }
                        let mut all = all.lock().unwrap();
                        all.0.push(if world.out[0] { world.tick / 1200 } else { u32::MAX });
                        all.1.extend(first);
                        all.2 += raids;
                    }
                });
            }
        });
        let (fell, mut first, raids) = all.into_inner().unwrap();
        first.sort_unstable();
        let mut most: Vec<usize> = first.iter().map(|f| f.1).collect();
        most.sort_unstable();
        let half = first.get(first.len() / 2).map_or(0.0, |f| f.0 as f32 / 1200.0);
        let least = first.first().map_or(0.0, |f| f.0 as f32 / 1200.0);
        let held = MINUTES.map(|m| format!("{m} min {} %", fell.iter().filter(|f| **f >= m).count() * 100 / fell.len()));
        println!(
            "{level:?}, {rivals} en face : premier assaut à {half:.1} min (au plus tôt {least:.1}), {} soldats (au pire {}), {:.1} assauts par partie ; tiennent encore : {}",
            most.get(most.len() / 2).unwrap_or(&0),
            most.last().unwrap_or(&0),
            raids as f32 / games as f32,
            held.join(", ")
        );
    }
}

/// Chaque façon de faire deux camps de deux, sur les mêmes îles : qui gagne, en combien de temps, et à quelle distance on est
/// de son allié. Puis quelqu'un qui débute, contre deux ordinateurs, avec et sans un troisième à ses côtés.
fn teams(games: u32, level: Level) {
    let sides = |friends: &[usize]| {
        let mut people = [Side::Second; 4];
        friends.iter().for_each(|k| people[*k] = Side::First);
        Sides { people, ..Sides::default() }
    };
    for friend in 1..4 {
        let (next, all) = (AtomicU32::new(0), Mutex::new([0u64; 5]));
        std::thread::scope(|s| {
            for _ in 0..threads() {
                s.spawn(|| {
                    loop {
                        let k = next.fetch_add(1, Ordering::Relaxed);
                        if k >= games {
                            return;
                        }
                        let setup = Setup::new(format!("CAMPS{k}"), MapSize::Large, 4);
                        let rules = Rules { sides: sides(&[0, friend]), ..setup.rules };
                        let mut world = World::on(Arc::new(GameMap::generate(&setup)), rules);
                        world.bots = (0..4).map(|p| Bot::new(p, level)).collect();
                        let at = |p: usize| world.land.grid().center(world.map.starts[p]);
                        let far = length(at(0).0 - at(friend).0, at(0).1 - at(friend).1) / HEX;
                        while world.winner().is_none() && world.tick < 2 * LONG {
                            world.step(&[]);
                        }
                        let mut all = all.lock().unwrap();
                        let k = world.won(0).map_or(2, |won| usize::from(!won));
                        all[k] += 1;
                        all[3] += u64::from(world.tick / 1200);
                        all[4] += far as u64;
                    }
                });
            }
        });
        let [won, lost, drawn, minutes, far] = all.into_inner().unwrap();
        let n = u64::from(games);
        println!(
            "0 et {friend} : {won} gagnées, {lost} perdues, {drawn} sans fin ; {} min, alliés à {} rayons",
            minutes / n,
            far / n
        );
    }
    for helped in [false, true] {
        let (next, fell) = (AtomicU32::new(0), Mutex::new(Vec::new()));
        std::thread::scope(|s| {
            for _ in 0..threads() {
                s.spawn(|| {
                    loop {
                        let k = next.fetch_add(1, Ordering::Relaxed);
                        if k >= games {
                            return;
                        }
                        let players = if helped { 4 } else { 3 };
                        let setup = Setup::new(format!("AIDE{k}"), MapSize::Large, players);
                        // Les deux autres ne sont pas alliés entre eux.
                        let mut people = [Side::Alone; 4];
                        (people[0], people[3]) = (Side::First, Side::First);
                        let rules = Rules { sides: Sides { people, ..Sides::default() }, ..setup.rules };
                        let mut world = World::on(Arc::new(GameMap::generate(&setup)), rules);
                        world.bots = (0..players).map(|p| Bot::new(p, level)).collect();
                        world.bots[0] = Bot::new(0, Level::Easy);
                        world.bots[0].meek = true;
                        while world.tick < LONG && !world.out[0] && world.winner().is_none() {
                            world.step(&[]);
                        }
                        fell.lock().unwrap().push(if world.out[0] { world.tick / 1200 } else { u32::MAX });
                    }
                });
            }
        });
        let fell = fell.into_inner().unwrap();
        let held = [15, 20, 30, 40].map(|m| format!("{m} min {} %", fell.iter().filter(|f| **f >= m).count() * 100 / fell.len()));
        println!("{} : tiennent encore {}", if helped { "aidé" } else { "seul" }, held.join(", "));
    }
}

/// À quelle minute les éclaireurs trouvent le premier foyer, puis tous, selon la taille de l'île et le nombre de joueurs.
fn find(games: u32, level: Level) {
    for (size, players) in MapSize::ALL.into_iter().flat_map(|size| [2, 4].map(|n| (size, n))) {
        let next = AtomicU32::new(0);
        let all = Mutex::new([Vec::<u32>::new(), Vec::new()]);
        std::thread::scope(|s| {
            for _ in 0..threads() {
                s.spawn(|| {
                    loop {
                        let k = next.fetch_add(1, Ordering::Relaxed);
                        if k >= games {
                            return;
                        }
                        let mut world = World::new(&Setup::new(format!("VOIR{k}"), size, players));
                        world.bots = (0..players).map(|p| Bot::new(p, level)).collect();
                        let mut when = vec![[u32::MAX; 2]; usize::from(players)];
                        while world.tick < LONG && world.winner().is_none() && when.iter().any(|w| w[1] == u32::MAX) {
                            world.step(&[]);
                            for (p, when) in when.iter_mut().enumerate() {
                                let known = world.recalls(p as u8).iter().filter(|b| b.make == Make::Hearth).count();
                                let lost = (0..usize::from(players)).filter(|&o| o != p && world.out[o]).count();
                                for (when, wanted) in when.iter_mut().zip([1, usize::from(players) - 1 - lost]) {
                                    if *when == u32::MAX && known >= wanted {
                                        *when = world.tick;
                                    }
                                }
                            }
                        }
                        let mut all = all.lock().unwrap();
                        when.iter().for_each(|w| all.iter_mut().zip(w).for_each(|(all, w)| all.push(*w)));
                    }
                });
            }
        });
        let [first, last] = all.into_inner().unwrap().map(|mut all| {
            all.sort_unstable();
            let part = |k: usize| match all[(all.len() - 1) * k / 10] {
                u32::MAX => "jamais".into(),
                tick => format!("{:.1}", tick as f32 / 1200.0),
            };
            [1, 5, 9, 10].map(part).join(" / ")
        });
        println!("{size:?}, {players} joueurs : le premier à {first} min ; tous à {last} min");
    }
}

/// Quand le gardien se lève, contre qui, ce qu'il abat et comment il rentre. Et combien de cases sont salies au fil du temps.
fn giants(games: u32, level: Level, wind: bool) {
    let cuts = (!wind).then_some(Twist::Wind).into_iter().collect();
    let rules = Rules { cuts, ..Rules::default() };
    for (size, players) in [(MapSize::Small, 2), (MapSize::Medium, 2), (MapSize::Large, 4)] {
        let next = AtomicU32::new(0);
        let all = Mutex::new(Vec::<(u32, String)>::new());
        let soils = Mutex::new(BTreeMap::<u32, Vec<i32>>::new());
        std::thread::scope(|s| {
            for _ in 0..threads() {
                s.spawn(|| {
                    loop {
                        let k = next.fetch_add(1, Ordering::Relaxed);
                        if k >= games {
                            return;
                        }
                        let mut world = World::new(&Setup { rules, ..Setup::new(format!("GARDIEN{k}"), size, players) });
                        world.bots = (0..players).map(|p| Bot::new(p, level)).collect();
                        let mut line = world.giant.as_ref().map_or("personne".into(), |g| format!("{:?}", g.ground));
                        let (mut ruined, mut fallen) = (0, 0);
                        while world.tick < LONG && world.winner().is_none() {
                            world.step(&[]);
                            if world.tick.is_multiple_of(1200) {
                                let soot = world.soot().iter().sum();
                                soils.lock().unwrap().entry(world.tick / 1200).or_default().push(soot);
                            }
                            for e in &world.events {
                                match e {
                                    Event::Giant(act, player) => {
                                        let after = format!("{ruined} murs, {fallen} gens");
                                        let left = world.giant.as_ref().map_or(0, |g| g.hp * 100 / g.full);
                                        line +=
                                            &format!("; {:.1} {act:?} {player} ({after}, {left} %)", world.tick as f32 / 1200.0);
                                        (ruined, fallen) = (0, 0);
                                    }
                                    Event::Hurt { on, by: Some(Target::Giant), .. } => match on {
                                        Target::Building(id) => ruined += u32::from(world.building(*id).is_none()),
                                        Target::Unit(id) => fallen += u32::from(world.unit(*id).is_none()),
                                        _ => {}
                                    },
                                    _ => {}
                                }
                            }
                        }
                        line += &format!("; fin {:.1} {:?}", world.tick as f32 / 1200.0, world.winner());
                        all.lock().unwrap().push((k, line));
                    }
                });
            }
        });
        println!("{size:?}, {players} joueurs");
        let mut all = all.into_inner().unwrap();
        all.sort();
        all.iter().for_each(|(k, line)| println!("  {k} : {line}"));
        for (minute, mut soot) in soils.into_inner().unwrap() {
            soot.sort_unstable();
            let at = |part: usize| soot[(soot.len() - 1) * part / 10];
            println!("  {minute} min : {} parties, cases salies {} / {} / {}", soot.len(), at(1), at(5), at(9));
        }
    }
}

/// Qui se fait un nom, quand, et ce qu'il devient, dans le brouillard.
fn legends(games: u32, level: Level) {
    for (size, players) in [(MapSize::Small, 2), (MapSize::Medium, 2), (MapSize::Large, 4)] {
        let next = AtomicU32::new(0);
        let all = Mutex::new(Vec::<(u32, String)>::new());
        std::thread::scope(|s| {
            for _ in 0..threads() {
                s.spawn(|| {
                    loop {
                        let k = next.fetch_add(1, Ordering::Relaxed);
                        if k >= games {
                            return;
                        }
                        let setup = Setup::new(format!("LEGENDE{k}"), size, players);
                        let rules = Rules { fog: Fog::Full, ..setup.rules };
                        let mut world = World::new(&Setup { rules, ..setup });
                        world.bots = (0..players).map(|p| Bot::new(p, level)).collect();
                        while world.tick < LONG && world.winner().is_none() {
                            world.step(&[]);
                        }
                        let at = |t: u32| t as f32 / 1200.0;
                        let mut line = format!("fin {:.1} {:?}", at(world.tick), world.winner());
                        for l in &world.legends {
                            let end = l.fell.map_or("vit".into(), |t| {
                                format!("{:.1}{}", at(t), if l.statue.is_some() { "" } else { " sans statue" })
                            });
                            line += &format!("; {} {:?} {:?} {:.1}-{end}", l.owner, l.fame, l.kind, at(l.since));
                        }
                        all.lock().unwrap().push((k, line));
                    }
                });
            }
        });
        println!("{size:?}, {players} joueurs");
        let mut all = all.into_inner().unwrap();
        all.sort();
        all.iter().for_each(|(k, line)| println!("  {k} : {line}"));
    }
}

/// Une sorte de soldats, et la monture des cavaliers.
type Troop = (Kind, Biome);

/// Sur cent îles de chaque taille : combien ont un gué où bâtir un barrage à moins de douze hexagones d'un foyer, ce que l'eau y
/// prendrait, et ce que prend de le savoir.
fn rivers() {
    for (size, players) in MapSize::ALL.into_iter().zip(2u8..) {
        let (mut some, mut every, mut fords, mut lakes, mut beds, mut worst) = (0, 0, 0, 0, 0, 0);
        for k in 0..100 {
            let world = World::new(&Setup::new(format!("GUE{k}"), size, players));
            let homes: Vec<(i32, i32)> = world.map.starts.iter().map(|&s| world.land.grid().center(s)).collect();
            let near = |home: &(i32, i32)| world.fords().filter(|f| length(f.0 - home.0, f.1 - home.1) < 12 * STEP_X).count();
            let served = homes.iter().filter(|home| near(home) > 0).count();
            some += u32::from(served > 0);
            every += u32::from(served == homes.len());
            for (x, z) in world.fords() {
                let start = std::time::Instant::now();
                let dam = world.reservoir(x, z).expect("un gué libre");
                worst = worst.max(start.elapsed().as_micros());
                (fords, lakes, beds) = (fords + 1, lakes + dam.lake.len(), beds + dam.bed.len());
            }
        }
        println!(
            "{size:?} : {some} îles sur 100 ont un gué près d'un foyer, {every} près de chacun ; {:.1} gués par île, un lac de {:.1} cases, un lit de {:.1} ; au pire {worst} µs",
            fords as f32 / 100.0,
            lakes as f32 / fords.max(1) as f32,
            beds as f32 / fords.max(1) as f32
        );
    }
}

/// Deux ordinateurs, sur une île de chaque taille à tour de rôle : ce que deviennent leurs barrages, et qui l'eau emporte.
fn floods(games: u32, level: Level) {
    let (next, all) = (AtomicU32::new(0), Mutex::new([0u64; 10]));
    std::thread::scope(|s| {
        for _ in 0..threads() {
            s.spawn(|| {
                loop {
                    let k = next.fetch_add(1, Ordering::Relaxed);
                    if k >= games {
                        return;
                    }
                    let mut world = World::new(&Setup::new(format!("BARRAGE{k}"), MapSize::ALL[k as usize % 3], 2));
                    world.bots = (0..2).map(|p| Bot::new(p, level)).collect();
                    let mut sum = [0u64; 10];
                    while world.winner().is_none() && world.tick < LONG {
                        world.step(&[]);
                        let mut swept = Vec::new();
                        for event in &world.events {
                            match event {
                                Event::Built(id) if world.building(*id).is_some_and(|b| b.make == Make::Dam) => {
                                    sum[1] += u64::from(sum[0] == 0);
                                    sum[2] += if sum[0] == 0 { u64::from(world.tick) } else { 0 };
                                    sum[0] += 1;
                                }
                                Event::Brimmed(_) => sum[3] += 1,
                                Event::Burst { broke, .. } => sum[if *broke { 5 } else { 4 }] += 1,
                                Event::Swept { on: Target::Unit(id), .. } => {
                                    sum[6] += 1;
                                    swept.push(*id);
                                }
                                Event::Swept { .. } => sum[7] += 1,
                                Event::Died(u) if swept.contains(&u.id) => sum[8] += 1,
                                _ => {}
                            }
                        }
                        let field = |b: &&Building| b.make == Make::Field && b.done() && world.watered(b.x, b.z) > 0;
                        if world.tick.is_multiple_of(1200) && world.buildings.iter().any(|b| field(&b)) {
                            sum[9] += 1;
                        }
                    }
                    all.lock().unwrap().iter_mut().zip(sum).for_each(|(all, n)| *all += n);
                }
            });
        }
    });
    let all = all.into_inner().unwrap();
    let each = |k: usize| all[k] as f32 / games as f32;
    println!(
        "{level:?} : {:.2} barrages par partie, dans {} sur {games}, le premier à {:.1} min ; {:.2} lacs pleins",
        each(0),
        all[1],
        all[2] as f32 / 1200.0 / all[1].max(1) as f32,
        each(3)
    );
    println!(
        "vagues par partie : {:.2} lâchées, {:.2} d'un barrage abattu ; emportés {:.2}, dont {:.2} noyés, et {:.2} bêtes ; {:.1} minutes avec un champ qui boit",
        each(4),
        each(5),
        each(6),
        each(8),
        each(7),
        each(9)
    );
}

/// Ce que coûte ce soldat, un outil comptant pour trois et le métal pour quatre.
fn worth(kind: Kind) -> i32 {
    let weigh = [(Good::Food, 1), (Good::Wood, 1), (Good::Tools, 3), (Good::Metal, 4)];
    weigh.iter().map(|(g, n)| kind.trade().cost[*g as usize] * n).sum()
}

/// Une île et, loin des foyers, le milieu d'un pré assez grand pour s'y battre.
struct Pitch(Arc<GameMap>, i32, i32);

fn pitch(seed: String) -> Pitch {
    let map = Arc::new(GameMap::generate(&Setup::new(seed, MapSize::Medium, 2)));
    let world = World::on(map.clone(), Rules::default());
    let t = &world.land.terrain;
    let region = |c: usize| {
        world.land.region(t.grid.center(c).0, t.grid.center(c).1).filter(|_| !t.forest[c] && t.biome[c] != Biome::Marsh)
    };
    // D'un seul tenant, et sans rien qui ralentisse.
    let whole = |c: usize| t.grid.within(c, 11).iter().filter(|o| region(c).is_some() && region(**o) == region(c)).count();
    let homes: Vec<(i32, i32)> = world.buildings.iter().map(|b| (b.x, b.z)).collect();
    let away = |(x, z): (i32, i32)| homes.iter().map(|h| length(h.0 - x, h.1 - z)).min().unwrap() > 14 * HEX;
    let fields = (0..t.grid.len()).filter(|&c| away(t.grid.center(c)));
    let (x, z) = t.grid.center(fields.max_by_key(|&c| whole(c)).unwrap());
    Pitch(map, x, z)
}

/// Des troupes de même prix, de chaque côté de ce pré.
fn ring(Pitch(map, x, z): &Pitch, age: u8, troops: &[(u8, Troop, i32)], price: i32) -> World {
    let mut world = World::on(map.clone(), Rules { fog: Fog::Clear, ..Rules::default() });
    let someone = world.units[0].clone();
    world.units.clear();
    let mut id = 90_000;
    for (owner, (kind, ground), side) in troops {
        for k in 0..(price + worth(*kind) / 2) / worth(*kind) {
            let at = (x + side * 5 * HEX + side * (k / 6) * 540, z + (k % 6 - 3) * 540);
            let u = Unit { id, owner: *owner, kind: *kind, age, ground: *ground, x: at.0, z: at.1, ..someone.clone() };
            world.units.push(Unit { hp: u.full(), ..u });
            id += 1;
        }
    }
    world
}

/// Ce qu'il reste de la troupe de ce joueur, en centièmes.
fn left(world: &World, owner: u8, whole: i32) -> i32 {
    world.units.iter().filter(|u| u.owner == owner).map(|u| u.hp).sum::<i32>() * 100 / whole
}

/// Ces deux troupes marchent l'une sur l'autre : ce qu'il reste à la première, moins ce qu'il reste à la seconde.
fn clash(on: &Pitch, age: u8, mine: Troop, theirs: Troop) -> i32 {
    let mut world = ring(on, age, &[(0, mine, -1), (1, theirs, 1)], 1500);
    let whole = [0, 1].map(|p| world.units.iter().filter(|u| u.owner == p).map(|u| u.hp).sum::<i32>());
    let middle = |w: &World, p: u8| {
        let all: Vec<&Unit> = w.units.iter().filter(|u| u.owner == p).collect();
        let n = all.len().max(1) as i32;
        (all.iter().map(|u| u.x).sum::<i32>() / n, all.iter().map(|u| u.z).sum::<i32>() / n)
    };
    for beat in 0..60 {
        let orders: Vec<Order> = (0..2)
            .map(|p| {
                let units = world.units.iter().filter(|u| u.owner == p && u.foe.is_none()).map(|u| u.id).collect();
                let (x, z) = middle(&world, 1 - p);
                Order { player: p, command: Command::Move { units, x, z, how: Walk::March, after: false } }
            })
            .collect();
        world.step(&orders);
        (0..39).for_each(|_| world.step(&[]));
        if beat > 0 && (0..2).any(|p| world.units.iter().all(|u| u.owner != p)) {
            break;
        }
    }
    left(&world, 0, whole[0]) - left(&world, 1, whole[1])
}

/// À prix égal, ce qu'il reste au vainqueur ; puis en combien de secondes on abat une tour, et ce que l'on y laisse.
fn fray() {
    let fields = [1, 2, 3, 4, 5, 6].map(|k| pitch(format!("MÊLÉE{k}")));
    let plain = [Kind::Hunter, Kind::Warrior, Kind::Rider, Kind::Engine].map(|k| (k, Biome::Meadow));
    let mounts = Biome::ALL.map(|b| (Kind::Rider, b));
    let name = |(kind, ground): Troop| if kind == Kind::Rider { format!("{ground:?}") } else { format!("{kind:?}") };
    for age in 0..AGES as u8 {
        println!(
            "époque {} : la ligne contre la colonne, ce qu'il en reste, en centièmes (moins : ce qui reste en face)",
            age + 1
        );
        print!("{:10}", "");
        plain.iter().for_each(|t| print!("{:>9}", name(*t)));
        println!("{:>14}", "tour (s)");
        for mine in [plain[0], plain[1], plain[3]].into_iter().chain(mounts) {
            if age == 0 && mine.0 == Kind::Engine {
                continue;
            }
            print!("{:<10}", name(mine));
            for theirs in plain {
                let all: i32 = std::thread::scope(|s| {
                    let runs: Vec<_> = fields.iter().map(|on| s.spawn(move || clash(on, age, mine, theirs))).collect();
                    runs.into_iter().map(|r| r.join().unwrap()).sum()
                });
                print!("{:>9}", all / fields.len() as i32);
            }
            // La tour de l'adversaire, et ce qu'elle nous coûte.
            let mut world = ring(&fields[0], age, &[(0, mine, -1)], 1500);
            let whole: i32 = world.units.iter().map(|u| u.hp).sum();
            let (x, z) = (world.units[0].x + 8 * HEX, world.units[0].z);
            let hearth = world.buildings.iter().find(|b| b.owner == 1).unwrap().clone();
            let id = 80_000;
            let tower = Building { id, age, make: Make::Tower, x, z, ..hearth };
            world.land.add(id, Make::Tower, x, z);
            world.buildings.push(Building { hp: tower.full(), built: tower.whole(), ..tower });
            let units = world.units.iter().map(|u| u.id).collect();
            world.step(&[Order { player: 0, command: Command::Use { units, on: Target::Building(id), after: false } }]);
            let mut steps = 1;
            while world.building(id).is_some() && !world.units.is_empty() && steps < 6000 {
                world.step(&[]);
                steps += 1;
            }
            println!("{:>7} ({:>3})", steps / 20, left(&world, 0, whole));
        }
    }
}

fn main() {
    let said = |k: usize| std::env::args().nth(k);
    let level = |k: usize| [Level::Easy, Level::Hard].into_iter().find(|l| said(k).is_some_and(|s| s == format!("{l:?}")));
    let games = said(2).and_then(|n| n.parse().ok()).unwrap_or(240);
    match said(1).as_deref() {
        Some("commerce") => return versus(games, Level::Normal, |bot| bot.trades = false),
        Some("mercenaires") => return versus(games, level(3).unwrap_or(Level::Normal), |bot| bot.hires = false),
        Some("ports") => return versus(games, level(3).unwrap_or(Level::Normal), |bot| bot.docks = false),
        Some("savoir") => return versus(games, level(3).unwrap_or(Level::Normal), |bot| bot.studies = false),
        Some("traditions") => return deeds(games),
        Some("tenir") => return hold(games, level(3).unwrap_or(Level::Normal)),
        Some("équipes") => return teams(games, level(3).unwrap_or(Level::Normal)),
        Some("éclaireurs") => return find(games, level(3).unwrap_or(Level::Normal)),
        Some("mêlée") => return fray(),
        Some("gardien") => return giants(games, level(3).unwrap_or(Level::Normal), said(4).is_none()),
        Some("légendes") => return legends(games, level(3).unwrap_or(Level::Normal)),
        Some("allure") => return pace(said(2).and_then(|n| n.parse().ok()).unwrap_or(4)),
        Some("époques") => return epochs(games, level(3).unwrap_or(Level::Normal)),
        Some("barrages") => {
            rivers();
            floods(games, level(3).unwrap_or(Level::Normal));
            return versus(games, level(3).unwrap_or(Level::Normal), |bot| bot.dams = false);
        }
        _ => {}
    }
    let wanted: u32 = std::env::args().nth(1).and_then(|n| n.parse().ok()).unwrap_or(6);
    let level = level(2).unwrap_or(Level::Normal);
    let only = std::env::args().nth(3);
    let (next, scores) = (AtomicU32::new(0), Mutex::new(BTreeMap::<(Biome, Biome), Score>::new()));
    let folks = Mutex::new(BTreeMap::<Biome, (i32, [i32; 6])>::new());
    // Par terrain : les pas joués, et ceux où l'on a manqué de nourriture, puis de bois.
    let wants = Mutex::new(BTreeMap::<Biome, [u64; 3]>::new());
    let (tries, islands) = (AtomicU32::new(0), AtomicU32::new(0));
    // Par moment et par terrain : ce que l'on a, dans les parties qui durent encore ; et comment elles finissent.
    let paths = Mutex::new(BTreeMap::<(u32, Biome), (i32, [i32; 10])>::new());
    let ends = Mutex::new(BTreeMap::<Biome, [u32; 2]>::new());
    std::thread::scope(|s| {
        for _ in 0..threads() {
            s.spawn(|| {
                loop {
                    let k = next.fetch_add(1, Ordering::Relaxed);
                    if k > 20_000 || scores.lock().unwrap().values().map(|s| s.won + s.drawn).sum::<u32>() >= wanted * 20 {
                        return;
                    }
                    let mut world = World::new(&Setup::new(format!("DUEL{k}"), MapSize::Small, 2));
                    tries.fetch_add(world.map.attempt as u32 + 1, Ordering::Relaxed);
                    islands.fetch_add(1, Ordering::Relaxed);
                    if only.as_ref().is_some_and(|t| *t != format!("{:?}", world.map.temper)) {
                        continue;
                    }
                    let (a, b) = (world.map.home(0), world.map.home(1));
                    if scores.lock().unwrap().get(&(a, b)).is_some_and(|s| s.won + s.lost + s.drawn >= wanted) {
                        continue;
                    }
                    world.bots = vec![Bot::new(0, level), Bot::new(1, level)];
                    let mut short = [[0; 3]; 2];
                    while world.winner().is_none() && world.tick < LONG {
                        world.step(&[]);
                        for (p, short) in short.iter_mut().enumerate() {
                            let lacks = |good| u64::from(world.lacks(p as u8, good));
                            let now = [1, lacks(Good::Food), lacks(Good::Wood)];
                            short.iter_mut().zip(now).for_each(|(sum, n)| *sum += n);
                        }
                        if world.tick.is_multiple_of(4800) {
                            for (p, home) in [a, b].into_iter().enumerate() {
                                let mine = || world.units.iter().filter(|u| usize::from(u.owner) == p);
                                let stock = |good: Good| world.stock[p][good as usize];
                                let staple = Good::staple(world.age(p as u8)).map_or(0, stock);
                                let now = [
                                    i32::from(world.age(p as u8)) * 100,
                                    mine().count() as i32,
                                    mine().filter(|u| u.kind.soldier()).count() as i32,
                                    world.tales[p].gathered,
                                    stock(Good::Food),
                                    stock(Good::Wood),
                                    stock(Good::Stone),
                                    stock(Good::Metal),
                                    stock(Good::Lore),
                                    staple,
                                ];
                                let mut all = paths.lock().unwrap();
                                let (n, sum) = all.entry((world.tick / 1200, home)).or_default();
                                *n += 1;
                                sum.iter_mut().zip(now).for_each(|(sum, v)| *sum += v);
                            }
                        }
                        if world.tick == 9600 {
                            for (p, home) in [a, b].into_iter().enumerate() {
                                let people = world.units.iter().filter(|u| u.owner == p as u8).count() as i32;
                                let mut all = folks.lock().unwrap();
                                let (n, sum) = all.entry(home).or_default();
                                *n += 1;
                                sum[0] += people;
                                sum[1] += world.tales[p].gathered;
                                for (at, good) in [(2, Good::Food), (3, Good::Wood), (4, Good::Stone), (5, Good::Metal)] {
                                    sum[at] += world.stock[p][good as usize];
                                }
                            }
                        }
                    }
                    for (home, short) in [a, b].into_iter().zip(short) {
                        let mut all = wants.lock().unwrap();
                        all.entry(home).or_default().iter_mut().zip(short).for_each(|(sum, n)| *sum += n);
                    }
                    if let Some(w) = world.winner() {
                        let crowned = world.buildings.iter().any(|b| b.owner == w && b.make == Make::Wonder && b.done());
                        ends.lock().unwrap().entry([a, b][usize::from(w)]).or_default()[usize::from(crowned)] += 1;
                    }
                    let minutes = world.tick / 1200;
                    let mut all = scores.lock().unwrap();
                    for (me, other, p) in [(a, b, 0), (b, a, 1)] {
                        let score = all.entry((me, other)).or_default();
                        score.minutes += minutes;
                        match world.winner() {
                            Some(w) if w == p => score.won += 1,
                            Some(_) => score.lost += 1,
                            None => score.drawn += 1,
                        }
                    }
                }
            });
        }
    });
    println!("tirages par île : {:.1}", tries.into_inner() as f32 / islands.into_inner() as f32);
    let scores = scores.into_inner().unwrap();
    println!("victoires de la ligne contre la colonne, en centièmes (parties, minutes)");
    print!("{:10}", "");
    Biome::INLAND.iter().for_each(|b| print!("{:>16}", format!("{b:?}")));
    println!("{:>8}", "total");
    for a in Biome::INLAND {
        print!("{:<10}", format!("{a:?}"));
        let (mut won, mut all) = (0, 0);
        for b in Biome::INLAND {
            match scores.get(&(a, b)) {
                Some(s) if a != b => {
                    let n = s.won + s.lost + s.drawn;
                    (won, all) = (won + 2 * s.won + s.drawn, all + 2 * n);
                    print!("{:>5} ({n:>2}, {:>2} min)", (2 * s.won + s.drawn) * 50 / n, s.minutes / n);
                }
                _ => print!("{:>16}", "-"),
            }
        }
        println!("{:>8}", won * 100 / all.max(1));
    }
    println!("à huit minutes : habitants, récolté, puis en réserve nourriture, bois, pierre, métal");
    for (b, (n, sum)) in folks.into_inner().unwrap() {
        println!("{:<10}{:?}", format!("{b:?}"), sum.map(|v| v / n));
    }
    println!(
        "au fil du temps : époque, gens, soldats, récolté, puis nourriture, bois, pierre, métal, savoir, matière de l'époque"
    );
    for ((minute, home), (n, sum)) in paths.into_inner().unwrap() {
        println!("{minute:>3} min {:<10}{n:>4} {:?}", format!("{home:?}"), sum.map(|v| v / n));
    }
    println!("gagnées par les armes, puis avec une Merveille debout : {:?}", ends.into_inner().unwrap());
    println!("part du temps à manquer de nourriture, de bois, en millièmes");
    for (b, [all, food, wood]) in wants.into_inner().unwrap() {
        println!("{:<10}{:>4}{:>5}", format!("{b:?}"), food * 1000 / all, wood * 1000 / all);
    }
}
