use sim::mapgen::{clean_seed, seed_from};
use sim::terrain::{Deposit, Water};
use sim::{Biome, GameMap, Homes, MapSize, Setup};

fn setup(seed: &str, size: MapSize, players: u8) -> Setup {
    Setup::new(seed, size, players)
}

/// Ces empreintes ne changent qu'avec `GENERATOR` : sinon, une graine notée par un joueur donnerait une autre île.
#[test]
fn a_seed_always_gives_the_same_island() {
    for (size, players, seed, attempt, hash) in GOLDEN {
        let map = GameMap::generate(&setup(seed, size, players));
        assert_eq!((map.attempt, map.hash()), (attempt, hash), "{seed} {size:?} {players}");
    }
}

const GOLDEN: [(MapSize, u8, &str, i32, u32); 18] = [
    (MapSize::Small, 2, "BRAISE", 1, 1755685357),
    (MapSize::Small, 2, "ATLAS7", 0, 582542029),
    (MapSize::Small, 2, "K7QF2M", 2, 2443003829),
    (MapSize::Medium, 2, "BRAISE", 3, 3917177877),
    (MapSize::Medium, 2, "ATLAS7", 0, 1221895390),
    (MapSize::Medium, 2, "K7QF2M", 0, 2076204925),
    (MapSize::Medium, 3, "BRAISE", 2, 4233849086),
    (MapSize::Medium, 3, "ATLAS7", 13, 1430127147),
    (MapSize::Medium, 3, "K7QF2M", 0, 3638853087),
    (MapSize::Large, 2, "BRAISE", 4, 259867818),
    (MapSize::Large, 2, "ATLAS7", 0, 1980703801),
    (MapSize::Large, 2, "K7QF2M", 0, 1862532273),
    (MapSize::Large, 3, "BRAISE", 0, 1447023620),
    (MapSize::Large, 3, "ATLAS7", 0, 2849771398),
    (MapSize::Large, 3, "K7QF2M", 12, 2363388629),
    (MapSize::Large, 4, "BRAISE", 1, 153548081),
    (MapSize::Large, 4, "ATLAS7", 13, 1173601233),
    (MapSize::Large, 4, "K7QF2M", 21, 2081546207),
];

#[test]
fn every_island_is_fair() {
    for size in MapSize::ALL {
        for players in 2..=size.max_players() {
            for k in 0..60 {
                let map = GameMap::generate(&setup(&format!("EQUITE{k}"), size, players));
                let b = map.balance().expect("des départs reliés");
                assert!(b.fair(), "{k} {size:?} {players} : {b:?}");
                for kind in Deposit::ALL.into_iter().filter(|kind| *kind != Deposit::Peat) {
                    let cells = map.terrain.deposit.iter().filter(|d| **d == kind).count();
                    assert!(cells >= 2 * players as usize, "{kind:?}");
                }
            }
        }
    }
}

#[test]
fn seeds_are_cleaned_and_checked() {
    assert_eq!(clean_seed("  braise é 7! "), "BRAISE7");
    assert!(setup(&seed_from(42), MapSize::Small, 2).valid());
    let bad = [("", 2), ("abc", 2), ("A", 3), ("A", 1), ("AAAAAAAAAAAAAAAAA", 2)];
    for (seed, players) in bad {
        assert!(!setup(seed, MapSize::Small, players).valid(), "{seed} {players}");
    }
}

/// Chacun naît sur un autre terrain, ou tous sur le même, au choix ; et l'on reconnaît ce terrain dès le départ.
#[test]
fn everyone_is_born_somewhere() {
    let mut seen = Vec::new();
    for k in 0..40 {
        for homes in Homes::ALL {
            let setup = Setup { homes, ..setup(&format!("NAITRE{k}"), MapSize::Large, 4) };
            let map = GameMap::generate(&setup);
            let mut lands: Vec<Biome> = (0..4).map(|p| map.home(p)).collect();
            lands.sort_unstable();
            lands.dedup();
            assert_eq!(lands.len(), if homes == Homes::Same { 1 } else { 4 }, "{k} {homes:?}");
            assert!(!lands.contains(&Biome::Coast));
            let (t, grid) = (&map.terrain, &map.terrain.grid);
            for (p, &s) in map.starts.iter().enumerate() {
                let near = grid.within(s, 13);
                match map.home(p) {
                    Biome::Volcano => assert!(near.iter().any(|c| t.craters.contains(c)), "{k} : un volcan en vue"),
                    Biome::Marsh => assert!(near.iter().any(|&c| t.deposit[c] == Deposit::Peat), "{k} : de la tourbe"),
                    _ => {}
                }
                assert!(grid.within(s, 3).into_iter().all(|c| t.water[c] == Water::Land && t.level[c] == 2));
            }
            seen.extend(lands);
        }
    }
    assert!(Biome::INLAND.iter().all(|b| seen.contains(b)));
}

/// Hors de l'eau, chaque case a son terrain, et la mer est toujours bordée de rivage ou de falaise.
#[test]
fn the_shore_goes_all_around() {
    let map = GameMap::generate(&setup("RIVAGE", MapSize::Medium, 3));
    let t = &map.terrain;
    let land: Vec<usize> = (0..t.grid.len()).filter(|&i| t.water[i] != Water::Ocean).collect();
    let coast = |i: usize| t.biome[i] == Biome::Coast;
    assert!(land.iter().filter(|&&i| t.grid.near(i).any(|j| t.water[j] == Water::Ocean)).all(|&i| coast(i) || t.level[i] > 2));
    let share = land.iter().filter(|&&i| coast(i)).count() * 100 / land.len();
    assert!((8..40).contains(&share), "{share} % de rivage");
}
