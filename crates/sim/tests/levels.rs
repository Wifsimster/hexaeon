//! Les trois niveaux des adversaires se suivent : le plus fort bat le plus faible, et vite.

use sim::{Bot, Level, MapSize, Setup, World};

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
