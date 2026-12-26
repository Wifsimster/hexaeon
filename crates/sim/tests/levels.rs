//! Les trois niveaux des adversaires se suivent : le plus fort bat le plus faible, et vite.

use sim::grid::HEX;
use sim::math::length;
use sim::{Bot, Kind, Level, Make, MapSize, Setup, Task, Unit, World};

const STEPS: [(Level, Level); 2] = [(Level::Normal, Level::Easy), (Level::Hard, Level::Normal)];

/// Qui gagne, de `0` ou `1`, et après combien de minutes.
fn duel(seed: &str, levels: [Level; 2]) -> (Option<u8>, u32) {
    let mut world = World::new(&Setup::new(seed, MapSize::Small, 2));
    world.bots = (0..2).map(|p| Bot::new(p, levels[usize::from(p)])).collect();
    while world.winner().is_none() && world.tick < 60 * 1200 {
        world.step(&[]);
    }
    (world.winner(), world.tick / 1200)
}

/// Chaque île se joue des deux côtés. Combien de parties le plus fort gagne, et ce qu'elles durent, en minutes.
fn duels(seeds: &str, islands: usize, (strong, weak): (Level, Level)) -> (usize, Vec<u32>) {
    let next = std::sync::atomic::AtomicUsize::new(0);
    let play = || {
        let mut games = Vec::new();
        loop {
            let k = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
            if k >= 2 * islands {
                return games;
            }
            let side = k % 2;
            let levels = if side == 0 { [strong, weak] } else { [weak, strong] };
            let (winner, minutes) = duel(&format!("{seeds}{}", k / 2), levels);
            games.push((winner == Some(side as u8), minutes));
        }
    };
    let hands = std::thread::available_parallelism().map_or(4, |n| n.get());
    let games: Vec<(bool, u32)> = std::thread::scope(|s| {
        let all: Vec<_> = (0..hands).map(|_| s.spawn(play)).collect();
        all.into_iter().flat_map(|one| one.join().unwrap()).collect()
    });
    let won = games.iter().filter(|g| g.0).count();
    let mut minutes: Vec<u32> = games.iter().map(|g| g.1).collect();
    minutes.sort_unstable();
    println!("{strong:?} contre {weak:?} : {won} sur {}, durées {minutes:?}", games.len());
    (won, minutes)
}

#[test]
fn the_stronger_level_wins() {
    for step in STEPS {
        let (won, _) = duels("NIVEAU", 5, step);
        assert!(won >= 7, "{step:?} : {won} sur 10");
    }
}

/// L'ordinateur dresse des bêtes et mène des engins devant les murs, pourvu que la partie dure.
#[test]
fn the_computer_rides_and_lays_siege() {
    let army = |k: usize| {
        let mut world = World::new(&Setup::new(format!("SELLE{k}"), MapSize::Small, 2));
        world.bots = (0..2).map(|p| Bot::new(p, Level::Normal)).collect();
        let mut most = [0; 2];
        while world.winner().is_none() && world.tick < 30 * 1200 {
            world.step(&[]);
            for (most, kind) in most.iter_mut().zip([Kind::Rider, Kind::Engine]) {
                *most = world.units.iter().filter(|u| u.kind == kind).count().max(*most);
            }
        }
        most
    };
    let all: Vec<[usize; 2]> = std::thread::scope(|s| {
        let games: Vec<_> = (0..6).map(|k| s.spawn(move || army(k))).collect();
        games.into_iter().map(|one| one.join().unwrap()).collect()
    });
    println!("cavaliers et engins au plus fort de chaque partie : {all:?}");
    assert!(all.iter().filter(|most| most[0] >= 2).count() >= 4, "{all:?}");
    assert!(all.iter().filter(|most| most[1] >= 1).count() >= 4, "{all:?}");
}

/// En facile, un village qui ne forme pas un soldat de plus tient une demi-heure, quel que soit leur nombre. En duel, le
/// facile perdait contre tous les autres, et pourtant une personne qui débute ne lui résistait pas.
#[test]
fn a_beginner_holds_against_the_easy_ones() {
    // Deux sur cent tombent quand même : un seul malchanceux passe, pas deux.
    let mut fallen = Vec::new();
    for (k, size) in MapSize::ALL.into_iter().cycle().take(6).enumerate() {
        let rivals = k as u8 % 3 + 1;
        let mut world = World::new(&Setup::new(format!("DEBUT{k}"), size, rivals + 1));
        world.bots = (0..=rivals).map(|p| Bot::new(p, Level::Easy)).collect();
        world.bots[0].meek = true;
        let home = world.buildings.iter().find(|b| b.owner == 0).map(|b| (b.x, b.z)).unwrap();
        while world.tick < 30 * 1200 {
            world.step(&[]);
            if world.out[0] {
                fallen.push(format!("DEBUT{k} : tombé à {} min face à {rivals}", world.tick / 1200));
                break;
            }
            // Deux éclaireurs, chacun d'un camp, se croisent parfois chez nous : ce n'est pas un assaut.
            let raids = |u: &Unit| u.owner != 0 && u.kind.soldier() && !matches!(u.task, Task::Scout(_));
            let near = |u: &&Unit| raids(u) && length(u.x - home.0, u.z - home.1) < 8 * HEX;
            let come = world.units.iter().filter(near).count();
            assert!(come < 2 || world.tick > 15 * 1200, "DEBUT{k} : {come} soldats dès {} s", world.tick / 20);
        }
    }
    assert!(fallen.len() < 2, "{fallen:?}");
}

/// Chacun trouve son voisin en l'ayant cherché, et le plus facile bien après les autres. Entre le normal et le difficile,
/// trente îles ne font pas dix secondes d'écart : seul le hasard dit lequel des deux y est le premier.
#[test]
fn every_level_finds_its_neighbour() {
    let found = |level: Level, seed: String| {
        let mut world = World::new(&Setup::new(seed, MapSize::Small, 2));
        world.bots = vec![Bot::new(0, level)];
        while world.recalls(0).iter().all(|b| b.make != Make::Hearth) && world.tick < 20 * 1200 {
            world.step(&[]);
        }
        world.tick / 20
    };
    let mean = |level: Level| (0..6).map(|k| found(level, format!("VOISIN{k}"))).sum::<u32>() / 6;
    let [easy, normal, hard] = [Level::Easy, Level::Normal, Level::Hard].map(mean);
    println!("en facile {easy} s, en normal {normal} s, en difficile {hard} s");
    assert!(hard.min(normal) > 15 && hard.max(normal) < easy && easy < 15 * 60, "{hard}, {normal}, {easy}");
}

/// Pour mesurer après un réglage, sur des îles qui n'y ont pas servi :
/// `GRAINES=NEUVES ILES=50 cargo test --release -p sim --test levels -- --ignored --nocapture`
#[test]
#[ignore = "long : des dizaines de parties"]
fn many_duels() {
    let seeds = std::env::var("GRAINES").unwrap_or("DUEL".into());
    let islands = std::env::var("ILES").ok().and_then(|n| n.parse().ok()).unwrap_or(20);
    for (step, least) in STEPS.into_iter().zip([85, 80]) {
        let (won, minutes) = duels(&seeds, islands, step);
        println!("  {} %, la moitié en moins de {} min", won * 100 / minutes.len(), minutes[minutes.len() / 2]);
        assert!(won * 100 >= least * minutes.len(), "{step:?} : {won} sur {}", minutes.len());
    }
}
