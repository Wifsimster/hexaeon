use sim::mapgen::{clean_seed, seed_from};
use sim::terrain::Deposit;
use sim::{GameMap, MapSize, Rules, Setup};

fn setup(seed: &str, size: MapSize, players: u8) -> Setup {
    Setup { seed: seed.into(), size, players, rules: Rules::default() }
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
    (MapSize::Small, 2, "BRAISE", 0, 1321476228),
    (MapSize::Small, 2, "ATLAS7", 0, 3852526898),
    (MapSize::Small, 2, "K7QF2M", 0, 237305958),
    (MapSize::Medium, 2, "BRAISE", 3, 3866539078),
    (MapSize::Medium, 2, "ATLAS7", 0, 35159246),
    (MapSize::Medium, 2, "K7QF2M", 0, 2200206692),
    (MapSize::Medium, 3, "BRAISE", 0, 2713984563),
    (MapSize::Medium, 3, "ATLAS7", 0, 4282416559),
    (MapSize::Medium, 3, "K7QF2M", 0, 3670129146),
    (MapSize::Large, 2, "BRAISE", 0, 629689376),
    (MapSize::Large, 2, "ATLAS7", 0, 87060693),
    (MapSize::Large, 2, "K7QF2M", 0, 4045826729),
    (MapSize::Large, 3, "BRAISE", 0, 3217487618),
    (MapSize::Large, 3, "ATLAS7", 2, 3058778402),
    (MapSize::Large, 3, "K7QF2M", 1, 2278452771),
    (MapSize::Large, 4, "BRAISE", 0, 3590291227),
    (MapSize::Large, 4, "ATLAS7", 1, 2839282156),
    (MapSize::Large, 4, "K7QF2M", 14, 1331010535),
];

#[test]
fn every_island_is_fair() {
    for size in MapSize::ALL {
        for players in 2..=size.max_players() {
            for k in 0..60 {
                let map = GameMap::generate(&setup(&format!("EQUITE{k}"), size, players));
                let b = map.balance().expect("des départs reliés");
                assert!(b.fair(), "{k} {size:?} {players} : {b:?}");
                for kind in Deposit::ALL {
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
