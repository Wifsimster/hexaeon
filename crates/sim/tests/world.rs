use sim::math::Rng;
use sim::{Command, Fog, GameMap, Good, Kind, Make, MapSize, Order, Route, Rules, Setup, Target, Walk, World};

fn setup() -> Setup {
    Setup::new("BRAISE", MapSize::Large, 4)
}

fn go(units: Vec<u32>, x: i32, z: i32) -> Command {
    Command::Move { units, x, z, how: Walk::Go, after: false }
}

fn everyone(world: &World, player: u8) -> Vec<u32> {
    world.units.iter().filter(|u| u.owner == player).map(|u| u.id).collect()
}

/// Des ordres au hasard, dont des ordres absurdes, comme en enverrait un tricheur.
fn chaos(rng: &mut Rng, world: &World) -> Vec<Order> {
    let (w, h) = world.map.terrain.grid.span();
    if rng.below(8) > 0 {
        return vec![];
    }
    let player = rng.below(5) as u8;
    let units: Vec<u32> = (0..rng.below(12)).map(|_| rng.below(50) as u32).collect();
    let after = rng.below(4) == 0;
    let (x, z) = (rng.below(w as usize) as i32, rng.below(h as usize) as i32);
    let id = rng.below(60) as u32;
    let command = match rng.below(20) {
        0 => Command::Stop { units },
        1 => go(units, i32::MAX, i32::MIN),
        2 => Command::Hold { units },
        3 => Command::Move { units, x, z, how: Walk::March, after },
        4 => Command::Move { units, x, z, how: Walk::Patrol, after },
        5 => Command::Use { units, on: Target::Unit(id), after },
        6 | 7 => Command::Use { units, on: Target::Building(id), after },
        8..=10 => Command::Use { units, on: Target::Node((x + z) as u32 % 10_000), after },
        11 | 12 => {
            // Près de quelqu'un, pour que le bâtiment ait une chance de tenir.
            let near = &world.units[rng.below(world.units.len())];
            // Le barrage, le dernier venu, a sa propre pagaille dans `dam.rs` : ces parties-ci restent celles d'avant lui.
            let make = Make::ALL[rng.below(Make::ALL.len() - 1)];
            let (x, z) = (near.x + x % 5000, near.z + z % 5000);
            Command::Build { units, make, x, z, turn: id as u8, after }
        }
        13 => Command::Train { building: id, kind: Kind::ALL[rng.below(Kind::ALL.len())] },
        14 => Command::Untrain { building: id },
        15 => Command::Scout { units, after },
        16 if !world.fauna.beasts.is_empty() => {
            let prey = &world.fauna.beasts[rng.below(world.fauna.beasts.len())];
            Command::Use { units, on: Target::Beast(prey.id), after }
        }
        17 => {
            let to = [Target::Post(id % 9), Target::Building(id / 2), Target::Unit(id)][rng.below(3)];
            let good = |k: usize| Good::ALL.get(k).copied();
            let route = Route { to, sell: good(rng.below(12)), buy: good(rng.below(12)) };
            Command::Route { market: units.first().copied().unwrap_or(id), route: (!id.is_multiple_of(7)).then_some(route) }
        }
        18 => Command::Rush { units },
        _ => Command::Raze { building: id },
    };
    vec![Order { player, command }]
}

#[test]
fn same_orders_same_game() {
    let (mut a, mut b) = (World::new(&setup()), World::new(&setup()));
    let mut rng = Rng::new(7);
    for tick in 0..4000 {
        let orders = chaos(&mut rng, &a);
        a.step(&orders);
        b.step(&orders);
        assert_eq!(a.hash(), b.hash(), "au pas {tick}");
        for u in &a.units {
            let cell = a.map.terrain.grid.cell_at(u.x, u.z).expect("sur la carte");
            assert!(a.land.terrain.walkable(cell), "l'unité {} marche où elle ne peut pas", u.id);
        }
    }
}

/// La même partie sous Windows et sous Linux, en essai comme en version publiée.
#[test]
fn the_same_game_on_every_machine() {
    let map = GameMap::generate(&setup());
    let mut got = Vec::new();
    for (fog, _) in REPLAYS {
        let mut world = World::on(map.clone().into(), Rules { fog, ..Rules::default() });
        let mut rng = Rng::new(2026);
        for _ in 0..3000 {
            let orders = chaos(&mut rng, &world);
            world.step(&orders);
        }
        got.push((fog, world.hash()));
    }
    assert_eq!(got, REPLAYS);
}

const REPLAYS: [(Fog, u32); 2] = [(Fog::Clear, 3970277518), (Fog::Full, 6539782)];

#[test]
fn a_different_order_changes_the_hash() {
    let (mut a, mut b) = (World::new(&setup()), World::new(&setup()));
    let (x, z) = a.map.terrain.grid.center(a.map.starts[1]);
    let first = everyone(&a, 0)[0];
    a.step(&[Order { player: 0, command: go(vec![first], x, z) }]);
    b.step(&[]);
    assert_ne!(a.hash(), b.hash());
}

#[test]
fn a_group_crosses_the_island_and_stands_apart() {
    for (size, players) in [(MapSize::Small, 2), (MapSize::Medium, 3), (MapSize::Large, 4)] {
        for k in 0..25 {
            let seed = format!("MARCHE{k}");
            let map = GameMap::generate(&Setup::new(seed.clone(), size, players));
            let mut world = World::on(map.into(), Rules::default());
            // Personne en face : on ne regarde que la marche.
            let gone: Vec<Order> = (1..players).map(|player| Order { player, command: Command::GiveUp }).collect();
            world.step(&gone);
            let units = everyone(&world, 0);
            let (x, z) = world.map.terrain.grid.center(world.map.door(1).unwrap());
            world.step(&[Order { player: 0, command: go(units.clone(), x, z) }]);
            let mut ticks = 0;
            while world.units.iter().any(|u| u.goal.is_some()) {
                world.step(&[]);
                ticks += 1;
                assert!(ticks < 3600, "{seed} {size:?} : ils n'arrivent pas en trois minutes");
            }
            for _ in 0..40 {
                world.step(&[]);
            }
            for &id in &units {
                let u = world.unit(id).unwrap();
                let d = f64::from(u.x - x).hypot(f64::from(u.z - z));
                assert!(d < 4200.0, "{seed} {size:?} : l'unité {id} s'est arrêtée à {d}");
            }
            for (k, u) in world.units.iter().enumerate() {
                for v in &world.units[k + 1..] {
                    let d = f64::from(u.x - v.x).hypot(f64::from(u.z - v.z));
                    assert!(d > 300.0, "{seed} {size:?} : {} et {} se chevauchent ({d})", u.id, v.id);
                }
            }
        }
    }
}

#[test]
fn nobody_moves_the_units_of_another() {
    let mut world = World::new(&setup());
    let before = world.units.clone();
    let units = everyone(&world, 1);
    world.step(&[Order { player: 0, command: go(units, 50_000, 50_000) }]);
    assert_eq!(world.units, before);
}

/// Un clic sur un sommet, dans un gisement ou au bord de l'eau mène au plus près.
#[test]
fn an_impossible_target_leads_nearby() {
    let world = World::new(&setup());
    let t = &world.map.terrain;
    let blocked: Vec<usize> =
        (0..t.grid.len()).filter(|&i| !t.walkable(i) && t.grid.within(i, 6).iter().any(|&j| t.walkable(j))).step_by(37).collect();
    for cell in blocked {
        let mut world = World::on(world.map.clone(), Rules::default());
        let (x, z) = world.map.terrain.grid.center(cell);
        let first = everyone(&world, 0)[0];
        world.step(&[Order { player: 0, command: go(vec![first], x, z) }]);
        assert!(world.unit(first).unwrap().goal.is_some(), "case {cell}");
    }
}

fn walk_to(world: &mut World, units: &[u32], (x, z): (i32, i32)) {
    world.step(&[Order { player: 0, command: go(units.to_vec(), x, z) }]);
    while world.units.iter().any(|u| u.goal.is_some()) {
        world.step(&[]);
    }
}

/// À force d'aller et venir entre deux endroits, un chemin se creuse ; laissé à lui-même, il s'efface.
#[test]
fn a_path_is_born_from_footsteps_and_fades() {
    let mut world = World::new(&setup());
    let grid = &world.map.terrain.grid;
    let camp = grid.center(world.map.starts[0]);
    let door = grid.center(world.map.door(1).unwrap());
    // Un rendez-vous à mi-chemin, accessible à coup sûr.
    let mid = ((camp.0 * 2 + door.0) / 3, (camp.1 * 2 + door.1) / 3);
    let walkers = everyone(&world, 0)[..3].to_vec();
    let deepest = |w: &World| w.trails.worn.iter().copied().max().unwrap();
    walk_to(&mut world, &walkers, mid);
    let first = deepest(&world);
    assert!(first > 0 && first < 300, "un seul passage ne fait pas un chemin ({first})");
    for _ in 0..12 {
        walk_to(&mut world, &walkers, camp);
        walk_to(&mut world, &walkers, mid);
    }
    let much = deepest(&world);
    assert!(much > 500, "un chemin aurait dû se creuser ({much})");
    for _ in 0..30_000 {
        world.step(&[]);
    }
    assert_eq!(deepest(&world), 0, "l'herbe aurait dû tout reprendre");
}
