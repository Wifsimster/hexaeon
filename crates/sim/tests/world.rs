use sim::math::Rng;
use sim::{Command, GameMap, MapSize, Order, Rules, Setup, World};

fn setup() -> Setup {
    Setup { seed: "BRAISE".into(), size: MapSize::Large, players: 4, rules: Rules::default() }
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
    let units = (0..rng.below(12)).map(|_| rng.below(50) as u32).collect();
    let command = match rng.below(6) {
        0 => Command::Stop { units },
        1 => Command::Move { units, x: i32::MAX, z: i32::MIN },
        _ => Command::Move { units, x: rng.below(w as usize) as i32, z: rng.below(h as usize) as i32 },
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
            assert!(a.map.terrain.walkable(cell), "l'unité {} marche où elle ne peut pas", u.id);
        }
    }
}

/// La même partie sous Windows et sous Linux, en essai comme en version publiée.
#[test]
fn the_same_game_on_every_machine() {
    let mut world = World::new(&setup());
    let mut rng = Rng::new(2026);
    for _ in 0..3000 {
        let orders = chaos(&mut rng, &world);
        world.step(&orders);
    }
    assert_eq!(world.hash(), REPLAY);
}

const REPLAY: u32 = 1226751530;

#[test]
fn a_different_order_changes_the_hash() {
    let (mut a, mut b) = (World::new(&setup()), World::new(&setup()));
    let (x, z) = a.map.terrain.grid.center(a.map.starts[1]);
    a.step(&[Order { player: 0, command: Command::Move { units: vec![0], x, z } }]);
    b.step(&[]);
    assert_ne!(a.hash(), b.hash());
}

#[test]
fn a_group_crosses_the_island_and_stands_apart() {
    for (size, players) in [(MapSize::Small, 2), (MapSize::Medium, 3), (MapSize::Large, 4)] {
        for k in 0..25 {
            let seed = format!("MARCHE{k}");
            let map = GameMap::generate(&Setup { seed: seed.clone(), size, players, rules: Rules::default() });
            let mut world = World::on(map.into());
            let units = everyone(&world, 0);
            let (x, z) = world.map.terrain.grid.center(world.map.door(1).unwrap());
            world.step(&[Order { player: 0, command: Command::Move { units: units.clone(), x, z } }]);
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
                let u = &world.units[id as usize];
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
    world.step(&[Order { player: 0, command: Command::Move { units, x: 50_000, z: 50_000 } }]);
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
        let mut world = World::on(world.map.clone());
        let (x, z) = world.map.terrain.grid.center(cell);
        world.step(&[Order { player: 0, command: Command::Move { units: vec![0], x, z } }]);
        assert!(world.units[0].goal.is_some(), "case {cell}");
    }
}

fn walk_to(world: &mut World, units: &[u32], (x, z): (i32, i32)) {
    world.step(&[Order { player: 0, command: Command::Move { units: units.to_vec(), x, z } }]);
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
    let deepest = |w: &World| w.trails.worn.iter().copied().max().unwrap();
    walk_to(&mut world, &[0, 1, 2], mid);
    let first = deepest(&world);
    assert!(first > 0 && first < 300, "un seul passage ne fait pas un chemin ({first})");
    for _ in 0..12 {
        walk_to(&mut world, &[0, 1, 2], camp);
        walk_to(&mut world, &[0, 1, 2], mid);
    }
    let much = deepest(&world);
    assert!(much > 500, "un chemin aurait dû se creuser ({much})");
    for _ in 0..30_000 {
        world.step(&[]);
    }
    assert_eq!(deepest(&world), 0, "l'herbe aurait dû tout reprendre");
}
