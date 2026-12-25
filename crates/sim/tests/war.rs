//! L'enclos et ses montures, l'arsenal et ses engins, et les travaux de la forge.

use sim::grid::HEX;
use sim::math::length;
use sim::terrain::{Deposit, Water};
use sim::works::GOODS;
use sim::{
    Biome, Building, Command, Event, Fog, Good, Kind, Lesson, Make, MapSize, Order, Rules, Setup, Snag, Target, Unit, Walk, World,
};

fn order(command: Command) -> [Order; 1] {
    [Order { player: 0, command }]
}

fn wait(world: &mut World, ticks: usize) {
    (0..ticks).for_each(|_| world.step(&[]));
}

/// Pose et finit un bâtiment près du foyer.
fn raise(world: &mut World, make: Make) -> u32 {
    let (hx, hz) = (world.buildings[0].x, world.buildings[0].z);
    let spots = (3..14).flat_map(|r| (0..24).map(move |a| sim::math::around(hx, hz, a, r * 1024)));
    let (x, z) = spots.into_iter().find(|&(x, z)| world.fits(0, make, x, z).is_ok()).expect("une place");
    let units = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    world.stock[0] = [5000; GOODS];
    world.step(&order(Command::Build { units, make, x, z, turn: 0, after: false }));
    let b = world.buildings.last_mut().unwrap();
    assert_eq!(b.make, make);
    (b.built, b.hp) = (b.whole(), b.full());
    b.id
}

fn building(world: &mut World, id: u32) -> &mut Building {
    world.buildings.iter_mut().find(|b| b.id == id).unwrap()
}

/// Un village en armes.
fn camp() -> World {
    let mut world = World::new(&Setup::new("GUERRE", MapSize::Small, 2));
    for make in [Make::Hut, Make::Workshop, Make::Camp] {
        raise(&mut world, make);
    }
    world
}

fn train(world: &mut World, building: u32, kind: Kind) -> Unit {
    world.stock[0] = [5000; GOODS];
    let last = world.units.iter().map(|u| u.id).max().unwrap();
    world.step(&order(Command::Train { building, kind }));
    for _ in 0..3000 {
        world.step(&[]);
        if let Some(u) = world.units.iter().find(|u| u.id > last && u.owner == 0 && u.kind == kind) {
            return u.clone();
        }
    }
    panic!("personne ne sort de {:?}", world.building(building));
}

/// Le énième pré que l'on trouve : loin des foyers, sec, sans arbre ni pierre.
fn meadow(n: usize) -> (World, i32, i32) {
    let rules = Rules { fog: Fog::Clear, ..Rules::default() };
    let find = |k: u32| {
        let world = World::new(&Setup { rules, ..Setup::new(format!("PRÉ{k}"), MapSize::Medium, 2) });
        let t = &world.land.terrain;
        let home = |(x, z): (i32, i32)| world.buildings.iter().any(|b| length(b.x - x, b.z - z) < 13 * HEX);
        let dry = |c: usize| t.water[c] == Water::Land && t.biome[c] != Biome::Marsh;
        let open = |c: usize| dry(c) && !t.forest[c] && t.deposit[c] == Deposit::None;
        let fine = |c: &usize| !home(t.grid.center(*c)) && t.grid.within(*c, 7).into_iter().all(open);
        let (x, z) = t.grid.center((0..t.grid.len()).find(fine)?);
        Some((world, x, z))
    };
    (0..).filter_map(find).nth(n).unwrap()
}

/// Un pré sans personne ; `troops` : à qui, quoi, combien, et à combien de tuiles du milieu.
fn field(n: usize, age: u8, troops: &[(u8, Kind, Biome, i32, i32)]) -> World {
    let (mut world, x, z) = meadow(n);
    let someone = world.units[0].clone();
    world.units.clear();
    let mut id = 90_000;
    for &(owner, kind, ground, count, far) in troops {
        for k in 0..count {
            let at = (x + far * HEX + far.signum() * (k / 6) * 540, z + (k % 6 - (count - 1).min(5) / 2) * 540);
            let u = Unit { id, owner, kind, age, ground, x: at.0, z: at.1, ..someone.clone() };
            world.units.push(Unit { hp: u.full(), ..u });
            id += 1;
        }
    }
    world
}

fn alive(world: &World, owner: u8) -> usize {
    world.units.iter().filter(|u| u.owner == owner).count()
}

/// Les deux troupes marchent l'une sur l'autre, sur trois prés, jusqu'à ce qu'il n'en reste qu'une : ce qu'il en reste.
fn clash(age: u8, mine: (Kind, i32), theirs: (Kind, i32)) -> (usize, usize) {
    let sides = [(0, mine.0, Biome::Meadow, mine.1, -5), (1, theirs.0, Biome::Meadow, theirs.1, 5)];
    let mut left = (0, 0);
    for n in 0..3 {
        let mut world = field(n, age, &sides);
        for _ in 0..60 {
            let orders: Vec<Order> = (0..2)
                .map(|p| {
                    let units = world.units.iter().filter(|u| u.owner == p && u.foe.is_none()).map(|u| u.id).collect();
                    let foes: Vec<&Unit> = world.units.iter().filter(|u| u.owner != p).collect();
                    let n = foes.len() as i32;
                    let (x, z) = (foes.iter().map(|u| u.x).sum::<i32>() / n, foes.iter().map(|u| u.z).sum::<i32>() / n);
                    Order { player: p, command: Command::Move { units, x, z, how: Walk::March, after: false } }
                })
                .collect();
            world.step(&orders);
            wait(&mut world, 39);
            if alive(&world, 0) == 0 || alive(&world, 1) == 0 {
                break;
            }
        }
        left = (left.0 + alive(&world, 0), left.1 + alive(&world, 1));
    }
    left
}

#[test]
fn a_den_raises_the_beast_of_its_ground() {
    let mut world = camp();
    let den = raise(&mut world, Make::Den);
    for ground in Biome::ALL {
        building(&mut world, den).ground = ground;
        let u = train(&mut world, den, Kind::Rider);
        assert_eq!((u.ground, u.hp), (ground, u.full()));
        assert!(u.speed() > Kind::Hunter.trade().speed || ground == Biome::Coast, "{ground:?}");
        world.units.retain(|o| o.id != u.id);
    }
    // Chacune a son fort : la plus rapide, la plus solide, celle qui voit loin, celle qui abat les murs.
    let best = |of: fn(&sim::war::Steed) -> i32| Biome::ALL.into_iter().max_by_key(|b| of(b.steed())).unwrap();
    assert_eq!(best(|s| s.speed), Biome::Forest);
    assert_eq!(best(|s| s.hp), Biome::Marsh);
    assert_eq!(best(|s| s.view), Biome::Mountain);
    assert_eq!(best(|s| s.armor), Biome::Volcano);
    assert_eq!(best(|s| s.raze), Biome::Coast);
}

#[test]
fn an_arsenal_waits_for_bronze_and_refits_its_engines() {
    let mut world = camp();
    raise(&mut world, Make::Smelter);
    raise(&mut world, Make::Barracks);
    assert!(world.knows(0, Make::Arsenal).is_err());
    world.buildings[0].age = 1;
    assert!(world.knows(0, Make::Arsenal).is_ok());
    let arsenal = raise(&mut world, Make::Arsenal);
    building(&mut world, arsenal).age = 1;
    let ram = train(&mut world, arsenal, Kind::Engine);
    assert!(!ram.shoots() && ram.age == 1);
    // À l'époque suivante, le bélier devient un trébuchet, où qu'il soit.
    world.buildings[0].age = 2;
    world.stock[0] = [5000; GOODS];
    world.step(&order(Command::Rise { building: arsenal }));
    for _ in 0..3000 {
        world.step(&[]);
        if world.events.iter().any(|e| matches!(e, Event::Outfitted { kind: Kind::Engine, count: 1, .. })) {
            let now = world.unit(ram.id).unwrap();
            assert!(now.shoots() && now.age == 2 && now.hp == now.full());
            return;
        }
    }
    panic!("l'arsenal ne se transforme pas : {:?}", world.building(arsenal));
}

#[test]
fn every_soldier_has_someone_to_fear() {
    // Le même prix de chaque côté, ou à peu près.
    let (hunters, riders) = clash(1, (Kind::Hunter, 21), (Kind::Rider, 12));
    assert!(hunters < 6 && riders > 15, "{hunters} chasseurs, {riders} cavaliers");
    let (warriors, riders) = clash(1, (Kind::Warrior, 11), (Kind::Rider, 12));
    assert!(warriors > 15 && riders == 0, "{warriors} guerriers, {riders} cavaliers");
    let (engines, riders) = clash(2, (Kind::Engine, 5), (Kind::Rider, 12));
    assert!(engines == 0 && riders > 25, "{engines} engins, {riders} cavaliers");
    for kind in Kind::ALL.into_iter().filter(|k| k.soldier()) {
        assert!(kind.fears().count() > 0 || kind == Kind::Hunter, "{kind:?}");
        assert!(kind.beats().all(|k| k.fears().any(|f| f == kind)));
    }
}

/// Du trébuchet au lance-missiles, un engin abat une tour sans qu'elle le touche.
#[test]
fn engines_outrange_the_towers() {
    for age in 2..5 {
        let mut world = field(0, age, &[(0, Kind::Engine, Biome::Meadow, 3, -10)]);
        let (x, z) = (world.units[1].x + 10 * HEX, world.units[1].z);
        let hearth = world.buildings.iter().find(|b| b.owner == 1).unwrap().clone();
        let tower = Building { id: 80_000, age, make: Make::Tower, x, z, ..hearth };
        world.land.add(tower.id, Make::Tower, x, z);
        world.buildings.push(Building { hp: tower.full(), built: tower.whole(), ..tower });
        let units = world.units.iter().map(|u| u.id).collect();
        world.step(&order(Command::Use { units, on: Target::Building(80_000), after: false }));
        for _ in 0..4000 {
            world.step(&[]);
            if world.building(80_000).is_none() {
                break;
            }
        }
        assert!(world.building(80_000).is_none(), "époque {age} : la tour tient");
        assert!(world.units.iter().all(|u| u.hp == u.full()), "époque {age} : la tour les touche");
    }
}

/// Un aurochs lancé frappe plus fort en arrivant ; un cerf, non.
#[test]
fn only_a_running_aurochs_charges() {
    let blow = |ground: Biome, far: i32| {
        let mut world = field(0, 1, &[(0, Kind::Rider, ground, 1, -far), (1, Kind::Engine, ground, 1, 1)]);
        let (rider, foe) = (world.units[0].id, world.units[1].id);
        world.step(&order(Command::Use { units: vec![rider], on: Target::Unit(foe), after: false }));
        for _ in 0..1000 {
            let was = world.unit(foe).unwrap().hp;
            world.step(&[]);
            let now = world.unit(foe).unwrap().hp;
            if now < was {
                return was - now;
            }
        }
        panic!("{ground:?} n'arrive jamais");
    };
    assert!(blow(Biome::Meadow, 9) * 10 > blow(Biome::Meadow, 1) * 15);
    assert_eq!(blow(Biome::Forest, 9), blow(Biome::Forest, 1));
}

/// Un travail d'armes se fait à la forge, pas à la maison du savoir ; et il sert à toute l'armée.
#[test]
fn the_forge_arms_the_whole_army() {
    let mut world = camp();
    let lore = raise(&mut world, Make::Lore);
    let forge = raise(&mut world, Make::Smelter);
    let barracks = raise(&mut world, Make::Barracks);
    let warrior = train(&mut world, barracks, Kind::Warrior);
    let home = world.map.home(0);
    let work = Lesson::new(0, sim::lore::EACH);
    assert_eq!(work.house(), Make::Smelter);
    let was = (world.might(&warrior), world.armor(&warrior));
    world.stock[0] = [5000; GOODS];
    let price = world.may_learn(0, work).unwrap();
    assert!(price[Good::Metal as usize] > 0 && price[Good::Lore as usize] == 0);
    world.step(&order(Command::Study { building: lore, lesson: work }));
    assert!(world.building(lore).unwrap().study.is_none());
    world.step(&order(Command::Study { building: forge, lesson: work }));
    assert!(world.building(forge).unwrap().study.is_some());
    assert_eq!(world.may_learn(0, work).unwrap_err(), Snag::Underway);
    wait(&mut world, 1500);
    assert!(world.mind(0).knows(work) && world.gift(0, work.find(home).gift.0) > 0);
    assert_ne!((world.might(&warrior), world.armor(&warrior)), was);
}

#[test]
fn big_ones_keep_their_distance() {
    for (kind, least) in [(Kind::Rider, 1300), (Kind::Engine, 1700)] {
        let mut world = field(0, 1, &[(0, kind, Biome::Meadow, 6, -4)]);
        let (x, z) = (world.units[2].x + 6 * HEX, world.units[2].z);
        let units = world.units.iter().map(|u| u.id).collect();
        world.step(&order(Command::Move { units, x, z, how: Walk::Go, after: false }));
        wait(&mut world, 900);
        for (k, a) in world.units.iter().enumerate() {
            for b in &world.units[k + 1..] {
                let gap = length(a.x - b.x, a.z - b.z);
                assert!(gap >= least, "{kind:?} : {gap}");
            }
        }
    }
}
