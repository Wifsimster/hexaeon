//! L'eau que l'on détourne. Chaque règle a son témoin : la même chose sans barrage, ou loin de lui.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::time::Instant;

use sim::dam::{BLOW, DRY, FULL, HALF, PACE, RICH};
use sim::grid::STEP_X;
use sim::math::{Rng, around, length};
use sim::terrain::{Deposit, Water};
use sim::works::GOODS;
use sim::{
    Biome, Bot, Command, Dam, Event, Fog, GameMap, Good, Kind, Level, Make, MapSize, No, Order, Route, Rules, Save, Setup,
    Target, Task, Temper, Walk, World,
};

type Point = (i32, i32);

fn isle(seed: &str, size: MapSize, players: u8) -> World {
    let rules = Rules { fog: Fog::Clear, ..Rules::default() };
    World::new(&Setup { rules, ..Setup::new(seed, size, players) })
}

/// La première île dont un gué convient. On n'y laisse que les foyers : ni bêtes ni passants ne troublent ce que l'on mesure.
fn valley(good: impl Fn(&World, &Dam) -> bool) -> (World, Point) {
    for k in 0..200 {
        let mut world = isle(&format!("VALLEE{k}"), MapSize::Medium, 2);
        let found =
            world.fords().find(|(x, z)| world.fits(0, Make::Dam, *x, *z).is_ok() && good(&world, &basin(&world, (*x, *z))));
        if let Some(at) = found {
            world.fauna.beasts.clear();
            return (world, at);
        }
    }
    panic!("aucun gué ne convient")
}

/// Un lac et un lit d'une bonne taille, où l'on verra quelque chose.
fn fine(_: &World, dam: &Dam) -> bool {
    dam.lake.len() >= 10 && dam.bed.len() >= 8
}

fn basin(world: &World, (x, z): Point) -> Dam {
    world.reservoir(x, z).expect("un gué libre")
}

fn raise(world: &mut World, owner: u8, (x, z): Point) -> u32 {
    world.erect(owner, Make::Dam, (x, z), 0)
}

fn dam(world: &World, id: u32) -> &Dam {
    world.building(id).unwrap().dam.as_ref().unwrap()
}

fn fill(world: &mut World, id: u32, to: u16) {
    let b = world.buildings.iter_mut().find(|b| b.id == id).unwrap();
    b.dam.as_mut().unwrap().fill = to;
    world.step(&[]);
}

fn order(world: &mut World, player: u8, command: Command) -> Vec<Event> {
    world.step(&[Order { player, command }]);
    world.events.clone()
}

fn rest(world: &mut World, ticks: u32) -> Vec<Event> {
    let mut all = Vec::new();
    for _ in 0..ticks {
        world.step(&[]);
        all.extend(world.events.clone());
    }
    all
}

fn center(world: &World, cell: u32) -> Point {
    world.land.grid().center(cell as usize)
}

fn water(world: &World, cell: u32) -> Water {
    world.land.terrain.water[cell as usize]
}

fn again(world: &World) -> World {
    let text = serde_json::to_string(&world.save()).unwrap();
    let save: Save = serde_json::from_str(&text).unwrap();
    World::resume(world.map.clone(), save).expect("la même version la relit")
}

/// Personne n'a les pieds dans l'eau, et personne n'est coupé du reste.
fn dry_feet(world: &World) {
    let t = &world.land.terrain;
    for u in &world.units {
        let cell = world.land.cell(u.x, u.z).expect("sur la carte");
        assert!(t.walkable(cell), "au pas {}, {:?} {} est dans {:?}", world.tick, u.kind, u.id, t.water[cell]);
    }
    for b in &world.fauna.beasts {
        let cell = world.land.cell(b.x, b.z).expect("sur la carte");
        assert_ne!(t.water[cell], Water::River, "au pas {}, une bête se noie", world.tick);
    }
}

#[test]
fn a_dam_only_stands_across_a_ford() {
    let mut fords = 0;
    for k in 0..12 {
        let world = isle(&format!("GUE{k}"), MapSize::ALL[k % 3], 2);
        let t = &world.map.terrain;
        for (x, z) in world.fords() {
            let (wx, wz, turn) = world.weir(x, z).expect("un gué libre");
            assert_eq!((wx, wz), (x, z));
            // Sa face regarde vers l'aval, et ses bouts les rives.
            let cell = t.grid.cell_at(x, z).unwrap();
            let next = t.grid.center(t.down[cell].unwrap() as usize);
            let front = around(x, z, i32::from(turn) * 24 / 256, 1000);
            let back = around(x, z, i32::from(turn) * 24 / 256 + 12, 1000);
            let far = |p: Point| length(p.0 - next.0, p.1 - next.1);
            assert!(far(front) < far(back), "il tourne le dos à la mer");
            // D'un peu à côté, on retrouve le même gué ou un plus proche ; de loin, aucun.
            let aside = world.weir(x + 400, z - 300).expect("tout près");
            assert!(length(aside.0 - x - 400, aside.1 - z + 300) <= 500);
            assert_eq!(world.land.stands(Make::Dam, x, z), Err(No::Water), "la terre ne le porte pas, seul le gué");
            fords += 1;
        }
        // Ailleurs, un refus clair.
        let home = &world.buildings[0];
        assert!(world.weir(home.x, home.z).is_none() && world.fits(0, Make::Dam, home.x, home.z) == Err(No::Stream));
        for (x, z) in world.fords().take(3) {
            assert_eq!(world.fits(0, Make::Dam, x + 7, z), Err(No::Stream), "à côté du milieu, il ne tient pas");
        }
    }
    assert!(fords > 60, "{fords} gués");
}

#[test]
fn one_builds_it_from_the_bronze_age_one_a_ford() {
    let (mut world, (x, z)) = valley(fine);
    world.stock[0] = [5000; GOODS];
    assert_eq!(world.can_place(0, Make::Dam, x, z), Err(No::Later(1)));
    world.buildings[0].age = 1;
    world.can_place(0, Make::Dam, x, z).expect("à l'âge du bronze, on sait le faire");
    let units: Vec<u32> = world.units.iter().filter(|u| u.owner == 0 && u.kind == Kind::Settler).map(|u| u.id).collect();
    for &id in &units {
        let k = world.units.iter().position(|u| u.id == id).unwrap();
        (world.units[k].x, world.units[k].z) =
            world.land.landing(x, z, world.land.region(x, z).unwrap()).map(|l| (l.1, l.2)).unwrap();
    }
    let before = world.stock[0];
    order(&mut world, 0, Command::Build { units: units.clone(), make: Make::Dam, x, z, turn: 77, after: false });
    let b = world.buildings.last().unwrap().clone();
    assert_eq!((b.make, b.x, b.z, b.age), (Make::Dam, x, z, 1));
    assert_eq!(Some((x, z, b.turn)), across(&world, (x, z)), "il se met de lui-même en travers");
    let price = Make::Dam.price(b.ground, 1);
    assert_eq!(before.iter().zip(&world.stock[0]).map(|(a, b)| a - b).collect::<Vec<_>>(), price);
    // Un marché et demi, à peu près.
    let cost = |make: Make, ground: Biome| make.form(ground).cost.iter().sum::<i32>();
    for ground in Biome::ALL {
        assert!((14..=21).contains(&(cost(Make::Dam, ground) * 10 / cost(Make::Market, ground))), "{ground:?}");
    }
    // Un seul par gué, même en chantier.
    assert!(world.weir(x, z).is_none_or(|w| (w.0, w.1) != (x, z)));
    assert_eq!(world.fits(0, Make::Dam, x, z), Err(No::Stream));
    // Tant qu'il n'est pas fini, la rivière coule.
    assert!(world.waters().next().is_none() && world.land.terrain.water == world.map.terrain.water);
    let events = rest(&mut world, 1200);
    assert!(events.contains(&Event::Built(b.id)), "à six, une minute suffit");
    let d = dam(&world, b.id);
    assert!(!d.open && d.fill > 0, "fermé d'office, et l'eau monte");
    // On l'abîme, on le répare : comme les autres.
    let i = world.buildings.iter().position(|o| o.id == b.id).unwrap();
    world.buildings[i].hp /= 2;
    let was = world.buildings[i].hp;
    order(&mut world, 0, Command::Use { units, on: Target::Building(b.id), after: false });
    rest(&mut world, 900);
    assert!(world.building(b.id).unwrap().hp > was, "personne ne le répare");
    // Et il change d'époque sans lâcher son eau.
    let i = world.buildings.iter().position(|o| o.id == b.id).unwrap();
    world.buildings[0].age = 2;
    let had = world.buildings[i].dam.as_ref().unwrap().fill;
    world.stock[0] = [5000; GOODS];
    order(&mut world, 0, Command::Rise { building: b.id });
    assert!(world.building(b.id).unwrap().rise.is_some());
    rest(&mut world, 700);
    let b = world.building(b.id).unwrap();
    assert!(b.age == 2 && b.rise.is_none() && b.dam.as_ref().unwrap().fill >= had.min(FULL));
}

/// L'orientation du barrage posé là.
fn across(world: &World, (x, z): Point) -> Option<(i32, i32, u8)> {
    let clean = World::on(world.map.clone(), world.rules);
    clean.weir(x, z)
}

#[test]
fn the_lake_spares_homes_and_never_cuts_the_island() {
    let (mut fords, mut banks, mut stopped) = (0, 0, 0);
    for k in 0..45 {
        let mut world = isle(&format!("LAC{k}"), MapSize::ALL[k % 3], 2 + (k % 3) as u8);
        let map = world.map.clone();
        let t = &map.terrain;
        let whole: Vec<u32> = t.regions();
        let main = |regions: &[u32]| {
            let count = |r: u32| regions.iter().filter(|o| **o == r).count();
            (1..=regions.iter().max().copied().unwrap()).map(|r| (count(r), r)).max().unwrap()
        };
        for (x, z) in world.fords().collect::<Vec<_>>() {
            let ford = t.grid.cell_at(x, z).unwrap();
            let d = basin(&world, (x, z));
            assert!((1..=14).contains(&d.lake.len()), "{} cases", d.lake.len());
            assert_eq!(d.lake.iter().collect::<BTreeSet<_>>().len(), d.lake.len(), "deux fois la même");
            // D'abord la rivière, puis ses bords, de proche en proche.
            let river = d.lake.iter().take_while(|c| t.water[**c as usize] == Water::River).count();
            assert!(river > 0);
            for (n, &c) in d.lake.iter().enumerate() {
                let c = c as usize;
                let (cx, cz) = t.grid.center(c);
                let touches = |o: &u32| t.grid.near(c).any(|j| j == *o as usize);
                assert!(t.grid.near(c).any(|j| j == ford) || d.lake[..n].iter().any(touches), "une mare à part");
                if n < river {
                    continue;
                }
                banks += 1;
                assert!(t.water[c] == Water::Land && t.level[c] <= 2 && t.deposit[c] == Deposit::None && !t.low[c]);
                let near = |x: i32, z: i32, r: i32| length(cx - x, cz - z) < r;
                assert!(!world.buildings.iter().any(|b| near(b.x, b.z, 4 * STEP_X)), "au pied d'un foyer");
                assert!(
                    !world.posts.iter().any(|p| near(p.x, p.z, 2200))
                        && !world.giant.iter().any(|g| near(g.nest.0, g.nest.1, 2500))
                );
                assert!(!world.ruins.iter().flat_map(|r| &r.stones).any(|s| near(s.x, s.z, s.radius() + 1100)));
            }
            // Le lit descend jusqu'à la mer, ou jusqu'à une autre rivière.
            let mut from = ford as u32;
            for &c in &d.bed {
                assert_eq!(t.down[from as usize], Some(c));
                from = c;
            }
            let next = t.down[from as usize].unwrap() as usize;
            let joins = t.grid.near(next).filter(|&j| t.down[j] == Some(next as u32)).count() > 1;
            assert!(t.down[next].is_none() || joins || d.bed.is_empty(), "il s'arrête sans raison");
            stopped += usize::from(t.down[next].is_some());
            // Le lac plein, l'île tient toujours d'un seul morceau, et l'on passe toujours le gué.
            let mut flooded = t.clone();
            d.lake.iter().for_each(|&c| flooded.water[c as usize] = Water::River);
            let lost = d.lake.iter().filter(|&&c| whole[c as usize] == main(&whole).1).count();
            let left = flooded.regions();
            assert_eq!(main(&left).0, main(&whole).0 - lost, "LAC{k} : l'île est coupée");
            let sides = |t: &sim::terrain::Terrain| {
                let mut land: Vec<usize> = t.open(ford).filter(|&j| t.water[j] == Water::Land).collect();
                land.sort_unstable();
                // Combien de rives distinctes, sans passer par le gué.
                let mut shut = t.clone();
                shut.blocked[ford] = true;
                let mut seen: Vec<Vec<usize>> = Vec::new();
                for j in land {
                    let reach: Vec<usize> = t.grid.within(j, 1).into_iter().filter(|&i| i == j || shut.linked(i, j)).collect();
                    match seen.iter_mut().find(|s| s.iter().any(|i| reach.contains(i))) {
                        Some(side) => side.extend(reach),
                        None => seen.push(reach),
                    }
                }
                seen.len()
            };
            assert!(sides(&flooded) >= sides(t).min(2), "LAC{k} : le gué ne mène plus de l'autre côté");
            fords += 1;
        }
        // Et rien de tout cela n'a touché l'île.
        world.step(&[]);
        assert!(world.land.terrain.water == t.water);
    }
    assert!(fords > 250 && banks > 1000 && stopped > 10, "{fords} gués, {banks} cases de rive, {stopped} confluents");
}

#[test]
fn the_lake_rises_and_the_bed_dries() {
    let (mut world, at) = valley(|w, d| fine(w, d) && d.lake.iter().any(|&c| w.map.terrain.forest[c as usize]));
    let mut control = again(&world);
    let id = raise(&mut world, 0, at);
    let d = dam(&world, id).clone();
    let dry = |w: &World| {
        d.bed.iter().filter(|&&c| w.map.terrain.water[c as usize] == Water::River && water(w, c) == Water::Bed).count()
    };
    let river = d.bed.iter().filter(|&&c| world.map.terrain.water[c as usize] == Water::River).count();
    let trees: Vec<u32> = d.lake.iter().copied().filter(|&c| world.map.terrain.forest[c as usize]).collect();
    assert!(river >= 6 && !trees.is_empty());
    let mut seen = Vec::new();
    for _ in 0..12 {
        seen.push((dam(&world, id).fill, dam(&world, id).drowned().len(), dry(&world)));
        for (k, &c) in d.lake.iter().enumerate() {
            let under = k < dam(&world, id).drowned().len() || world.map.terrain.water[c as usize] == Water::River;
            assert_eq!(water(&world, c) == Water::River, under);
        }
        rest(&mut world, 60);
    }
    assert!(seen.windows(2).all(|w| w[0].1 <= w[1].1 && w[0].2 <= w[1].2), "{seen:?}");
    assert!(seen.iter().any(|s| (1..river).contains(&s.2)), "tout sèche d'un coup : {seen:?}");
    assert!(dam(&world, id).half() && dry(&world) == river, "à moitié plein, le lit est à sec");
    // Une minute, pas plus.
    let left = u32::from(FULL) - world.tick + 1;
    let events = rest(&mut world, left);
    assert!(events.contains(&Event::Brimmed(id)) && dam(&world, id).fill == FULL);
    assert_eq!((dam(&world, id).drowned(), &dam(&world, id).lake), (&d.lake[..], &d.lake), "la liste ne change jamais");
    let t = &world.land.terrain;
    for &c in &d.lake {
        let (x, z) = center(&world, c);
        assert!(!t.walkable(c as usize) && !t.forest[c as usize] && world.land.left[c as usize] == 0);
        assert_eq!(world.fits(0, Make::Hut, x, z), Err(No::Water));
    }
    for &c in &d.bed {
        let (x, z) = center(&world, c);
        assert!(t.walkable(c as usize), "on traverse un lit à sec");
        if world.map.terrain.water[c as usize] == Water::River {
            assert_eq!(world.fits(0, Make::Hut, x, z), Err(No::Bed));
        }
    }
    // Plein, il y reste.
    assert!(!rest(&mut world, 100).contains(&Event::Brimmed(id)) && dam(&world, id).fill == FULL);
    // Le témoin : la même île, la même durée, sans barrage.
    let late = world.tick - control.tick;
    rest(&mut control, late);
    let c = &control.land.terrain;
    assert!(c.water == control.map.terrain.water && trees.iter().all(|&t| c.forest[t as usize]));
}

#[test]
fn nobody_builds_where_the_lake_will_rise() {
    let clearing = |w: &World, d: &Dam| {
        let free = |c: &&u32| w.map.terrain.water[**c as usize] == Water::Land;
        fine(w, d) && d.lake.iter().filter(free).any(|&c| w.fits(0, Make::Tower, center(w, c).0, center(w, c).1).is_ok())
    };
    let (mut world, at) = valley(clearing);
    let lake = basin(&world, at).lake;
    let open: Vec<Point> =
        lake.iter().map(|&c| center(&world, c)).filter(|(x, z)| world.fits(0, Make::Tower, *x, *z).is_ok()).collect();
    assert!(!open.is_empty());
    let id = raise(&mut world, 0, at);
    for (x, z) in open {
        assert_eq!(world.fits(0, Make::Tower, x, z), Err(No::Lake), "le lac y montera");
    }
    // Le barrage abattu avant d'avoir servi, la place est de nouveau libre.
    order(&mut world, 0, Command::Raze { building: id });
    assert!(world.building(id).is_none());
    rest(&mut world, 5);
    assert!(world.breaches.is_empty());
    assert!(lake.iter().any(|&c| world.fits(0, Make::Tower, center(&world, c).0, center(&world, c).1).is_ok()));
}

/// Deux rives d'un gué, d'où l'on se voit.
fn shores(world: &World, (x, z): Point) -> (Point, Point) {
    let t = &world.land.terrain;
    let ford = t.grid.cell_at(x, z).unwrap();
    // De l'une à l'autre, autour du gué, il y a de l'eau des deux côtés.
    let ring = t.grid.sides(ford);
    let land = |k: usize| ring[k % 6].filter(|&j| t.water[j] == Water::Land && t.linked(j, ford));
    let wet = |a: usize, b: usize| (a + 1..b).any(|k| ring[k % 6].is_none_or(|j| world.map.terrain.water[j] == Water::River));
    let pairs = (0..6).flat_map(|a| (a + 2..a + 5).map(move |b| (a, b)));
    let (a, b) =
        pairs.filter(|(a, b)| wet(*a, *b) && wet(*b, a + 6)).find_map(|(a, b)| land(a).zip(land(b))).expect("deux rives");
    (t.grid.center(a), t.grid.center(b))
}

#[test]
fn one_walks_over_the_crest() {
    let (mut world, at) = valley(fine);
    let mut control = again(&world);
    let id = raise(&mut world, 0, at);
    fill(&mut world, id, FULL);
    let (from, to) = shores(&world, at);
    let mut times = Vec::new();
    for world in [&mut world, &mut control] {
        let unit = world.enlist(1, (Kind::Hunter, Biome::Meadow, 0), from);
        // Il s'arrête au milieu, puis repart : avec un lit à sec, il irait tout droit.
        order(world, 1, Command::Move { units: vec![unit], x: at.0, z: at.1, how: Walk::Go, after: false });
        order(world, 1, Command::Move { units: vec![unit], x: to.0, z: to.1, how: Walk::Go, after: true });
        let mut crossed = false;
        let mut ticks = 0;
        while world.unit(unit).unwrap().task != Task::Idle {
            world.step(&[]);
            let u = world.unit(unit).unwrap();
            crossed |= world.land.cell(u.x, u.z) == world.land.cell(at.0, at.1);
            ticks += 1;
            assert!(ticks < 400, "il n'arrive pas");
        }
        let u = world.unit(unit).unwrap();
        assert!(crossed && length(u.x - to.0, u.z - to.1) < 300, "il n'est pas passé dessus");
        times.push(ticks);
    }
    assert_eq!(times[0], times[1], "un barrage ne gêne personne");
}

/// Un barrage plein, et du monde dans son lit : aux trois quarts du parcours, et au milieu.
struct Trap {
    world: World,
    id: u32,
    at: Point,
    bed: Vec<u32>,
}

fn trap() -> Trap {
    let (mut world, at) =
        valley(|w, d| fine(w, d) && d.bed.iter().take(6).any(|&c| w.map.terrain.water[c as usize] == Water::Ford));
    let id = raise(&mut world, 0, at);
    fill(&mut world, id, FULL);
    let bed = dam(&world, id).bed.clone();
    Trap { world, id, at, bed }
}

const WARRIOR: (Kind, Biome, u8) = (Kind::Warrior, Biome::Meadow, 0);

#[test]
fn opening_the_sluices_sends_a_wave_down_the_bed() {
    let Trap { mut world, id, at, bed } = trap();
    let ford = bed.iter().position(|&c| water(&world, c) == Water::Ford).unwrap();
    // Un ami, un ennemi, un engin et un colon ; le gué compte autant que le reste du lit.
    let who =
        [(0, WARRIOR, 0), (1, WARRIOR, 1), (1, (Kind::Engine, Biome::Meadow, 1), 2), (0, (Kind::Settler, Biome::Meadow, 0), 3)];
    let mut caught: Vec<(u32, usize)> =
        who.map(|(owner, kind, k)| (world.enlist(owner, kind, center(&world, bed[k])), k)).to_vec();
    if !caught.iter().any(|(_, k)| *k == ford) {
        caught.push((world.enlist(1, WARRIOR, center(&world, bed[ford])), ford));
    }
    world.fauna.beasts = isle("VALLEE0", MapSize::Medium, 2).fauna.beasts;
    world.fauna.beasts.truncate(1);
    (world.fauna.beasts[0].x, world.fauna.beasts[0].z) = center(&world, bed[4]);
    let beast = world.fauna.beasts[0].id;
    let full: Vec<i32> = caught.iter().map(|(id, _)| world.unit(*id).unwrap().hp).collect();
    // Les vannes n'obéissent qu'à leur maître.
    order(&mut world, 1, Command::Sluice { dam: id, open: true });
    assert!(!dam(&world, id).open);
    let mut events = order(&mut world, 0, Command::Sluice { dam: id, open: true });
    assert!(events.contains(&Event::Burst { dam: id, owner: 0, x: at.0, z: at.1, broke: false }));
    // La tête descend d'une case tous les cinq pas, et l'eau revient derrière elle, pas devant.
    let mut lost = vec![None; caught.len()];
    for step in 0..(bed.len() as u32 * u32::from(PACE)).min(150) {
        let head = (step / u32::from(PACE)) as usize;
        assert_eq!(dam(&world, id).head(), Some(head).filter(|h| *h < bed.len()));
        for (k, &c) in bed.iter().enumerate().filter(|(_, c)| world.map.terrain.water[**c as usize] == Water::River) {
            assert_eq!(water(&world, c), if k <= head { Water::River } else { Water::Bed }, "au pas {step}, case {k}");
        }
        dry_feet(&world);
        for (n, (id, k)) in caught.iter().enumerate() {
            let hp = world.unit(*id).map_or(0, |u| u.hp);
            if lost[n].is_none() && hp < full[n] {
                assert_eq!(*k, head, "touché avant ou après la vague");
                lost[n] = Some(full[n] - hp);
            }
            if lost[n].is_none() {
                // Ils attendent sans bouger : ils n'ont rien vu venir.
                let k = world.units.iter().position(|u| u.id == *id).unwrap();
                (world.units[k].x, world.units[k].z) = center(&world, bed[caught[n].1]);
            }
        }
        events.extend(rest(&mut world, 1));
    }
    let mut stood = 0;
    for (n, (unit, k)) in caught.iter().enumerate() {
        let lost = lost[n].unwrap_or_else(|| panic!("la vague l'a manqué, case {k}"));
        assert!(lost <= BLOW && (lost > BLOW * 3 / 4 || lost == full[n]), "{lost} points, case {k}");
        assert!(
            events
                .iter()
                .any(|e| matches!(e, Event::Swept { on: Target::Unit(id), dam, .. } if id == unit && *dam == held(&world, at)))
        );
        // Un colon n'y survit pas.
        let Some(u) = world.unit(*unit) else { continue };
        assert_eq!(water(&world, world.land.cell(u.x, u.z).unwrap() as u32), Water::Land, "porté sur la rive");
        stood += 1;
    }
    assert!(stood >= 3);
    assert!(events.iter().any(|e| matches!(e, Event::Swept { on: Target::Beast(id), .. } if *id == beast)), "les bêtes aussi");
}

#[test]
fn whoever_is_swept_away_goes_back_to_what_they_did() {
    let Trap { mut world, id, bed, .. } = trap();
    world.stock[0] = [5000; GOODS];
    let home = (world.buildings[0].x, world.buildings[0].z);
    let spots = (0..12).flat_map(|k| (0..24).map(move |a| around(home.0, home.1, a, 3000 + k * 300)));
    let spot = spots.into_iter().find(|(x, z)| world.fits(0, Make::Market, *x, *z).is_ok()).expect("une place");
    let market = world.erect(0, Make::Market, spot, 0);
    order(&mut world, 0, Command::Route { market, route: Some(Route::to(Target::Post(0))) });
    order(&mut world, 0, Command::Train { building: market, kind: Kind::Caravan });
    rest(&mut world, 1200);
    let caravan = world.units.iter().find(|u| u.kind == Kind::Caravan).expect("une caravane").id;
    let logger = world.units.iter().find(|u| u.owner == 0 && u.kind == Kind::Settler).unwrap().id;
    let near = |c: &u32| length(center(&world, *c).0 - home.0, center(&world, *c).1 - home.1);
    let tree = (0..world.land.grid().len() as u32).filter(|c| world.land.terrain.forest[*c as usize]).min_by_key(near).unwrap();
    let soldier = world.enlist(0, WARRIOR, center(&world, bed[2]));
    order(&mut world, 0, Command::Use { units: vec![logger], on: Target::Node(tree), after: false });
    order(&mut world, 0, Command::Move { units: vec![soldier], x: home.0, z: home.1 + 2500, how: Walk::March, after: false });
    // Tous trois traversent quand l'eau arrive. Le colon a de quoi y survivre, cette fois.
    order(&mut world, 0, Command::Sluice { dam: id, open: true });
    let mut swept = BTreeSet::new();
    for _ in 0..60 {
        for (k, who) in [caravan, logger, soldier].into_iter().enumerate().filter(|(_, who)| !swept.contains(who)) {
            let at = center(&world, bed[k + 1]);
            let u = world.units.iter_mut().find(|u| u.id == who).unwrap();
            (u.x, u.z, u.hp) = (at.0, at.1, u.full().max(60));
        }
        world.step(&[]);
        swept.extend(
            world.events.iter().filter_map(|e| if let Event::Swept { on: Target::Unit(id), .. } = e { Some(*id) } else { None }),
        );
    }
    assert!([caravan, logger, soldier].iter().all(|id| swept.contains(id)), "{swept:?}");
    let wood = world.stock[0][Good::Wood as usize];
    let events = rest(&mut world, 6000);
    let u = world.unit(soldier).unwrap();
    assert!(u.task == Task::Idle && length(u.x - home.0, u.z - home.1 - 2500) < 900, "le soldat n'est pas arrivé");
    assert!(world.stock[0][Good::Wood as usize] > wood, "le bûcheron n'a rien rapporté");
    assert!(events.iter().any(|e| matches!(e, Event::Traded { .. })), "la caravane n'a rien vendu");
}

/// Le barrage qui est là.
fn held(world: &World, (x, z): Point) -> u32 {
    world.buildings.iter().find(|b| (b.x, b.z) == (x, z)).unwrap().id
}

#[test]
fn beside_the_bed_or_before_half_nobody_is_hurt() {
    let Trap { mut world, id, bed, .. } = trap();
    // Sur la rive, on regarde passer.
    let beside = |c: &u32| world.land.grid().near(*c as usize).find(|&j| water(&world, j as u32) == Water::Land);
    let (x, z) = center(&world, bed.iter().find_map(beside).expect("une rive") as u32);
    let dry = world.enlist(0, WARRIOR, (x, z));
    let hp = world.unit(dry).unwrap().hp;
    order(&mut world, 0, Command::Sluice { dam: id, open: true });
    rest(&mut world, 200);
    assert_eq!(world.unit(dry).unwrap().hp, hp);
    // Moins qu'à moitié plein : l'eau s'en va doucement, sans vague, mais personne ne reste dedans.
    let Trap { mut world, id, bed, .. } = trap();
    fill(&mut world, id, HALF - 2);
    let wet = (0..bed.len()).find(|&k| water(&world, bed[k]) == Water::Bed).unwrap();
    let unit = world.enlist(1, WARRIOR, center(&world, bed[wet]));
    let mut events = order(&mut world, 0, Command::Sluice { dam: id, open: true });
    events.extend(rest(&mut world, 200));
    assert!(!events.iter().any(|e| matches!(e, Event::Burst { .. } | Event::Swept { .. })));
    assert_eq!(world.unit(unit).unwrap().hp, hp);
    dry_feet(&world);
    assert!(world.land.terrain.water == world.map.terrain.water && dam(&world, id).fill == 0);
}

#[test]
fn the_river_comes_back_and_the_lake_gives_its_land() {
    let Trap { mut world, id, .. } = trap();
    let lake = dam(&world, id).lake.clone();
    order(&mut world, 0, Command::Sluice { dam: id, open: true });
    // On referme aussitôt : la vague part quand même, et il faut du temps avant d'en refaire une.
    order(&mut world, 0, Command::Sluice { dam: id, open: false });
    let mut spent = None;
    let mut ticks = 0;
    while dam(&world, id).wave.is_some() {
        world.step(&[]);
        ticks += 1;
        if dam(&world, id).fill == 0 {
            spent.get_or_insert(ticks);
        }
        assert!(ticks < 1000);
    }
    assert!(spent.unwrap() <= u32::from(FULL) / 5 + 1);
    assert!(world.land.terrain.water == world.map.terrain.water, "tout est revenu comme avant");
    let t = &world.land.terrain;
    for &c in lake.iter().filter(|c| world.map.terrain.water[**c as usize] == Water::Land) {
        assert!(t.walkable(c as usize) && !t.forest[c as usize], "la terre revient, sans ses arbres");
    }
    // Fermé, il se remplit de nouveau ; rouvert trop tôt, rien ne part.
    let since = world.tick;
    let mut wait = 0;
    loop {
        let events = order(&mut world, 0, Command::Sluice { dam: id, open: true });
        if events.iter().any(|e| matches!(e, Event::Burst { .. })) {
            break;
        }
        wait += 1;
        assert!(wait < 2000);
        let k = world.buildings.iter().position(|b| b.id == id).unwrap();
        world.buildings[k].dam.as_mut().unwrap().open = false;
        rest(&mut world, 20);
    }
    assert!(world.tick - since >= u32::from(HALF), "une autre vague au bout de {} pas", world.tick - since);
}

#[test]
fn a_dam_that_gives_way_shakes_the_banks() {
    // Une hutte au bord du lit, une autre loin de lui.
    let beside = |w: &World, d: &Dam| {
        let near = |r: i32| {
            let spots = d.bed.iter().take(12).flat_map(|&c| (0..24).map(move |a| (c, a)));
            spots.map(|(c, a)| around(center(w, c).0, center(w, c).1, a, r)).find(|(x, z)| w.fits(0, Make::Hut, *x, *z).is_ok())
        };
        near(2700)
    };
    let (mut world, at) = valley(|w, d| fine(w, d) && beside(w, d).is_some());
    let hut = beside(&world, &basin(&world, at)).unwrap();
    let id = raise(&mut world, 0, at);
    let near = world.erect(1, Make::Hut, hut, 0);
    let home = (world.buildings[0].x, world.buildings[0].z);
    let spots = (0..40).flat_map(|k| (0..24).map(move |a| around(home.0, home.1, a, 3000 + 300 * k)));
    let bed = dam(&world, id).bed.clone();
    let clear = |(x, z): &Point| bed.iter().all(|&c| length(center(&world, c).0 - x, center(&world, c).1 - z) > 6000);
    let away = spots.into_iter().filter(clear).find(|(x, z)| world.fits(0, Make::Hut, *x, *z).is_ok()).expect("une place");
    let away = world.erect(0, Make::Hut, away, 0);
    fill(&mut world, id, FULL);
    let saved = world.save();
    let hp = |w: &World, id: u32| w.building(id).unwrap().hp;
    let (was, full) = (hp(&world, near), world.building(near).unwrap().full());
    let victim = world.enlist(1, WARRIOR, center(&world, bed[1]));
    let mut events = order(&mut world, 0, Command::Raze { building: id });
    assert!(
        world.building(id).is_none()
            && world.breaches.len() == 1
            && events.iter().any(|e| matches!(e, Event::Fell(b) if b.id == id))
    );
    assert!(world.waters().all(|h| h.broke && h.id == id));
    // Tant que l'eau n'est pas passée, le gué n'est pas libre.
    assert_eq!(world.fits(0, Make::Dam, at.0, at.1), Err(No::Stream));
    events.extend(rest(&mut world, 700));
    assert!(events.contains(&Event::Burst { dam: id, owner: 0, x: at.0, z: at.1, broke: true }));
    assert!(events.iter().any(|e| matches!(e, Event::Swept { on: Target::Unit(id), .. } if *id == victim)));
    let lost = was - hp(&world, near);
    assert!(lost > 0 && lost <= full / 4, "{lost} points sur {full}");
    assert_eq!(hp(&world, away), was, "l'autre est trop loin");
    assert!(world.breaches.is_empty() && world.land.terrain.water == world.map.terrain.water);
    world.fits(0, Make::Dam, at.0, at.1).expect("on peut en rebâtir un");
    // Presque en ruine, elle tient encore. Et une vague que l'on lâche n'abîme rien.
    for raze in [true, false] {
        let mut world = World::resume(world.map.clone(), saved.clone()).unwrap();
        let k = world.buildings.iter().position(|b| b.id == near).unwrap();
        world.buildings[k].hp = 5;
        let command = if raze { Command::Raze { building: id } } else { Command::Sluice { dam: id, open: true } };
        order(&mut world, 0, command);
        rest(&mut world, 400);
        assert_eq!(hp(&world, near), if raze { 1 } else { 5 });
    }
}

#[test]
fn a_dam_knocked_down_while_filling_lets_go_gently() {
    let (mut world, at) = valley(fine);
    let id = raise(&mut world, 0, at);
    fill(&mut world, id, 400);
    let bed = dam(&world, id).bed.clone();
    let dry = bed.iter().copied().find(|&c| water(&world, c) == Water::Bed).expect("le lit commence à sécher");
    let unit = world.enlist(1, WARRIOR, center(&world, dry));
    let hp = world.unit(unit).unwrap().hp;
    let mut events = order(&mut world, 0, Command::Raze { building: id });
    dry_feet(&world);
    events.extend(rest(&mut world, 120));
    assert!(!events.iter().any(|e| matches!(e, Event::Burst { .. })));
    assert!(world.unit(unit).unwrap().hp == hp && world.breaches.is_empty());
    assert!(world.land.terrain.water == world.map.terrain.water);
}

#[test]
fn whoever_stands_where_the_lake_rises_is_carried_ashore() {
    let (mut world, at) = valley(|w, d| fine(w, d) && d.lake.iter().any(|&c| w.map.terrain.forest[c as usize]));
    let id = raise(&mut world, 0, at);
    let lake: Vec<u32> = dam(&world, id).lake.iter().copied().filter(|&c| water(&world, c) == Water::Land).collect();
    let tree = lake.iter().copied().find(|&c| world.map.terrain.forest[c as usize]).unwrap();
    // L'un dort là, l'autre y coupe du bois, un troisième doit y aller.
    let settler = (Kind::Settler, Biome::Meadow, 0);
    let sleeper = world.enlist(0, WARRIOR, center(&world, lake[0]));
    let logger = world.enlist(0, settler, center(&world, tree));
    order(&mut world, 0, Command::Use { units: vec![logger], on: Target::Node(tree), after: false });
    let home = world.units.iter().find(|u| u.owner == 0 && u.kind.soldier()).unwrap().id;
    let last = center(&world, *lake.last().unwrap());
    for _ in 0..FULL + 10 {
        world.step(&[]);
        dry_feet(&world);
    }
    assert_eq!(dam(&world, id).fill, FULL);
    let u = world.unit(sleeper).unwrap();
    assert!(u.hp == u.full() && length(u.x - center(&world, lake[0]).0, u.z - center(&world, lake[0]).1) > 900);
    // On envoie quelqu'un au milieu du lac : il va au plus près, ou renonce, mais ne reste pas planté là.
    order(&mut world, 0, Command::Move { units: vec![home], x: last.0, z: last.1, how: Walk::Go, after: false });
    order(&mut world, 0, Command::Use { units: vec![logger], on: Target::Node(tree), after: false });
    rest(&mut world, 3600);
    assert_eq!(world.unit(home).unwrap().task, Task::Idle);
    assert!(!matches!(world.unit(logger).unwrap().task, Task::Gather(c, _) if c == tree));
}

#[test]
fn fields_drink_from_a_lake_and_thirst_by_a_dry_bed() {
    let (mut world, at) = valley(fine);
    let control = again(&world);
    let d = basin(&world, at);
    let id = raise(&mut world, 1, at);
    let far = |cells: &[u32], (x, z): Point| {
        cells.iter().map(|&c| length(center(&control, c).0 - x, center(&control, c).1 - z)).min().unwrap()
    };
    let grid = world.land.grid().clone();
    let all: Vec<Point> = (0..grid.len()).map(|c| grid.center(c)).collect();
    fill(&mut world, id, HALF - 2);
    assert!(all.iter().all(|(x, z)| world.watered(*x, *z) <= 0), "pas encore à moitié plein");
    fill(&mut world, id, FULL);
    let mut count = [0; 3];
    for &(x, z) in &all {
        let want = if far(&d.lake, (x, z)) < 3 * STEP_X {
            RICH
        } else if far(&d.bed, (x, z)) < 2 * STEP_X {
            DRY
        } else {
            0
        };
        assert_eq!(world.watered(x, z), want);
        // L'eau s'ajoute à la terre, à qui que soit le lac.
        assert_eq!(world.earth(x, z), control.earth(x, z) + want);
        assert_eq!(control.watered(x, z), 0);
        count[(want.signum() + 1) as usize] += 1;
    }
    assert!(count.iter().all(|n| *n > 10), "{count:?}");
}

/// Ce que rapportent trois personnes à ce champ, sur une terre que rien d'autre ne change.
fn harvest(world: &World, field: Point, dam: Option<(Point, u16)>, ticks: u32) -> i32 {
    let mut world = again(world);
    if let Some((at, to)) = dam {
        let id = raise(&mut world, 0, at);
        fill(&mut world, id, to);
    }
    let shop = world.erect(0, Make::Field, field, 0);
    let spots = (0..6).flat_map(|k| (0..24).map(move |a| around(field.0, field.1, a, 2500 + k * 200)));
    let store = spots.into_iter().find(|(x, z)| world.fits(0, Make::Store, *x, *z).is_ok()).expect("un dépôt à côté");
    world.erect(0, Make::Store, store, 0);
    let units: Vec<u32> = (0..3).map(|_| world.enlist(0, (Kind::Settler, Biome::Meadow, 0), field)).collect();
    order(&mut world, 0, Command::Use { units, on: Target::Building(shop), after: false });
    rest(&mut world, 200);
    let was = world.tales[0].gathered;
    rest(&mut world, ticks);
    world.tales[0].gathered - was
}

#[test]
fn a_field_by_the_lake_feeds_more_and_one_by_the_bed_less() {
    // Une place pour un champ au bord du lac, une au bord du lit, qui ne gèlent pas.
    let spot = |w: &World, d: &Dam, lake: bool| {
        let near =
            |cells: &[u32], (x, z): Point| cells.iter().map(|&c| length(center(w, c).0 - x, center(w, c).1 - z)).min().unwrap();
        let from = if lake { &d.lake } else { &d.bed };
        let all =
            from.iter().flat_map(|&c| (0..24).map(move |a| (c, a))).map(|(c, a)| around(center(w, c).0, center(w, c).1, a, 3000));
        let fits = |p: &Point| {
            let wet = near(&d.lake, *p);
            let right = if lake { wet > 2700 && wet < 5000 } else { wet > 7000 && near(&d.bed, *p) < 3400 };
            let room = |a: i32| w.fits(0, Make::Store, around(p.0, p.1, a, 2900).0, around(p.0, p.1, a, 2900).1).is_ok();
            right && w.land.ground(p.0, p.1) == Biome::Meadow && w.fits(0, Make::Field, p.0, p.1).is_ok() && (0..24).any(room)
        };
        all.into_iter().find(fits)
    };
    let mut measured = 0;
    for (lake, by) in [(true, RICH), (false, DRY)] {
        let (world, at) = valley(|w, d| fine(w, d) && spot(w, d, lake).is_some());
        let field = spot(&world, &basin(&world, at), lake).unwrap();
        let (with, without) = (harvest(&world, field, Some((at, FULL)), 3600), harvest(&world, field, None, 3600));
        assert!(without > 300, "personne n'y travaille : {without}");
        // Le trajet jusqu'au dépôt, lui, ne change pas : on n'en voit qu'une partie.
        let gain = (with - without) * 100 / without;
        assert!(gain * by > 0 && gain.abs() >= by.abs() / 2 && gain.abs() <= by.abs() + 4, "{gain} % au lieu de {by}");
        // Un lac au tiers ne change rien au champ du bord, ni aux autres.
        if lake {
            let third = harvest(&world, field, Some((at, 100)), 400);
            assert_eq!(third, harvest(&world, field, None, 400));
        }
        measured += 1;
    }
    assert_eq!(measured, 2);
}

#[test]
fn a_full_dam_drives_the_shops_around() {
    let room = |w: &World, d: &Dam, at: Point| {
        let spots = (0..30).flat_map(|k| (0..24).map(move |a| around(at.0, at.1, a, 3000 + k * 220)));
        let clear = |p: &Point| d.lake.iter().all(|&c| length(center(w, c).0 - p.0, center(w, c).1 - p.1) > 2700);
        spots
            .filter(clear)
            .find(|(x, z)| length(x - at.0, z - at.1) < 6 * STEP_X - 200 && w.fits(0, Make::Smelter, *x, *z).is_ok())
    };
    let (mut world, at) = valley(|w, d| {
        let ford = w.fords().find(|f| basin(w, *f).lake == d.lake).unwrap();
        fine(w, d) && room(w, d, ford).is_some()
    });
    let spot = room(&world, &basin(&world, at), at).unwrap();
    let id = raise(&mut world, 0, at);
    let shop = world.erect(0, Make::Smelter, spot, 0);
    let set = |w: &mut World, age: u8, owner: u8| {
        let b = w.buildings.iter_mut().find(|b| b.id == shop).unwrap();
        (b.age, b.owner) = (age, owner);
    };
    let driven = |w: &World| w.driven(w.building(shop).unwrap());
    fill(&mut world, id, FULL);
    let mut seen = Vec::new();
    for (age, owner) in [(1, 0), (2, 0), (3, 0), (2, 1)] {
        set(&mut world, age, owner);
        seen.push(driven(&world));
    }
    assert_eq!(seen, [false, true, true, false], "au Moyen Âge, et chez les siens");
    set(&mut world, 3, 0);
    let b = world.building(shop).unwrap().clone();
    for (make, by) in [(Make::Workshop, true), (Make::Factory, true), (Make::Field, false), (Make::Lore, false)] {
        assert_eq!(world.driven(&sim::Building { make, ..b.clone() }), by, "{make:?}");
    }
    let mut far = b.clone();
    far.x += 9 * STEP_X;
    assert!(!world.driven(&far), "trop loin");
    // Ses fumées salissent deux fois moins.
    let soot = |mut w: World| {
        rest(&mut w, 6000);
        w.soot()[0]
    };
    let clean = soot(again(&world));
    fill(&mut world, id, FULL - 400);
    assert!(!driven(&world), "il faut qu'il soit plein");
    let mut open = again(&world);
    let k = open.buildings.iter().position(|b| b.id == id).unwrap();
    open.buildings[k].dam = None;
    let dirty = soot(open);
    assert!(dirty > 8 && clean * 4 < dirty * 3, "{clean} cases salies au lieu de {dirty}");
}

/// Ce que fait un atelier en tant de pas.
fn output(world: &World, shop: u32) -> i32 {
    let mut world = again(world);
    let b = world.building(shop).unwrap().clone();
    let units: Vec<u32> = (0..2).map(|_| world.enlist(0, (Kind::Settler, Biome::Meadow, 0), (b.x, b.z + 1500))).collect();
    world.enough[0] = [i32::MAX; GOODS];
    order(&mut world, 0, Command::Use { units, on: Target::Building(shop), after: false });
    let (mut made, mut was) = (0, world.stock[0]);
    for _ in 0..6000 {
        world.step(&[]);
        let now = world.stock[0];
        made += (now[Good::Tools as usize] - was[Good::Tools as usize]).max(0);
        world.stock[0] = [5000; GOODS];
        world.stock[0][Good::Tools as usize] = 0;
        was = world.stock[0];
    }
    made
}

#[test]
fn the_wheel_makes_more_tools() {
    let mut rows = Vec::new();
    for k in 0..200 {
        let mut world = isle(&format!("ROUE{k}"), MapSize::Medium, 2);
        let home = (world.buildings[0].x, world.buildings[0].z);
        let Some(at) = world.fords().find(|f| length(f.0 - home.0, f.1 - home.1) < 9 * STEP_X) else { continue };
        if world.fits(0, Make::Dam, at.0, at.1).is_err() {
            continue;
        }
        // Un atelier au pied du foyer, où l'on porte ce que l'on y fait.
        let spots = (0..12).flat_map(|k| (0..24).map(move |a| around(home.0, home.1, a, 2800 + k * 100)));
        let near = |p: &Point| length(p.0 - at.0, p.1 - at.1) < 6 * STEP_X - 100;
        let Some(spot) = spots.filter(near).find(|(x, z)| world.fits(0, Make::Workshop, *x, *z).is_ok()) else { continue };
        let shop = world.erect(0, Make::Workshop, spot, 0);
        let b = world.buildings.last_mut().unwrap();
        b.age = 2;
        (b.built, b.hp) = (b.whole(), b.full());
        let without = output(&world, shop);
        let id = raise(&mut world, 0, at);
        fill(&mut world, id, FULL);
        assert!(world.driven(world.building(shop).unwrap()));
        rows.push((without, output(&world, shop)));
        if rows.len() == 3 {
            break;
        }
    }
    assert_eq!(rows.len(), 3);
    for (without, with) in rows {
        assert!(without > 50 && with > without && with * 100 <= without * 112, "{with} au lieu de {without}");
    }
}

#[test]
fn two_dams_share_one_river() {
    // Deux gués de la même rivière, l'un au-dessus de l'autre.
    let mut done = 0;
    for k in 0..60 {
        let mut world = isle(&format!("DEUX{k}"), MapSize::Large, 2);
        world.fauna.beasts.clear();
        let t = world.map.terrain.clone();
        let fords: Vec<Point> = world.fords().filter(|(x, z)| world.fits(0, Make::Dam, *x, *z).is_ok()).collect();
        let cell = |p: Point| t.grid.cell_at(p.0, p.1).unwrap() as u32;
        let pair = fords
            .iter()
            .flat_map(|a| fords.iter().map(move |b| (*a, *b)))
            .find(|(a, b)| basin(&world, *a).bed.contains(&cell(*b)));
        let Some((above, below)) = pair else { continue };
        let long = basin(&world, above).bed;
        let low = raise(&mut world, 0, below);
        fill(&mut world, low, FULL);
        let high = raise(&mut world, 1, above);
        // Celui d'en bas ne reçoit plus rien une fois l'autre à moitié plein : son lac baisse.
        world.step(&[]);
        assert!(
            !dam(&world, high).bed.contains(&cell(below)) && dam(&world, high).bed.len() < long.len(),
            "il s'arrête au suivant"
        );
        rest(&mut world, u32::from(HALF) + 100);
        let then = dam(&world, low).fill;
        assert!(then < FULL && then > FULL - 200, "{then}");
        rest(&mut world, u32::from(FULL) + 100);
        assert_eq!((dam(&world, low).fill, dam(&world, high).fill), (0, FULL));
        for &c in dam(&world, low).bed.iter().chain(&dam(&world, high).bed) {
            assert_ne!(water(&world, c), Water::River, "plus rien ne coule en bas");
        }
        // L'autre ouvre : la vague va jusqu'au barrage d'en bas, puis la rivière le nourrit de nouveau.
        let events = order(&mut world, 1, Command::Sluice { dam: high, open: true });
        assert!(events.iter().any(|e| matches!(e, Event::Burst { broke: false, .. })));
        rest(&mut world, 600);
        assert!(dam(&world, low).fill > 0 && dam(&world, high).fill == 0);
        dry_feet(&world);
        // Celui d'en bas s'efface : celui d'en haut retrouve toute la rivière.
        order(&mut world, 1, Command::Sluice { dam: high, open: false });
        rest(&mut world, u32::from(FULL));
        order(&mut world, 0, Command::Raze { building: low });
        rest(&mut world, 900);
        assert_eq!(dam(&world, high).bed, long);
        done += 1;
        if done == 4 {
            break;
        }
    }
    assert_eq!(done, 4, "pas assez de rivières à deux gués");
}

#[test]
fn from_afar_one_does_not_know_what_a_dam_holds() {
    let (clear, at) = valley(fine);
    let mut world = World::on(clear.map.clone(), Rules { fog: Fog::Full, ..Rules::default() });
    world.fauna.beasts.clear();
    assert_eq!(world.fits(0, Make::Dam, at.0, at.1), Err(No::Unknown), "on n'y est jamais allé");
    let id = raise(&mut world, 1, at);
    let k = world.buildings.iter().position(|b| b.id == id).unwrap();
    world.buildings[k].dam.as_mut().unwrap().fill = FULL;
    let (from, _) = shores(&clear, at);
    world.enlist(0, WARRIOR, from);
    rest(&mut world, 10);
    let seen = world.recall(0, id).expect("on le voit").dam.clone().unwrap();
    assert!(!seen.lake.is_empty() && (seen.fill, seen.open, seen.wave, seen.bed.len()) == (0, false, None, 0));
    assert!(dam(&world, id).fill == FULL);
}

#[test]
fn streets_come_back_after_a_lake_covers_them() {
    // Une route traverse là où le lac montera.
    let mut cut = 0;
    for k in 0..40 {
        let mut world = isle(&format!("RUE{k}"), MapSize::Small, 2);
        let home = (world.buildings[0].x, world.buildings[0].z);
        let near = |f: &Point| length(f.0 - home.0, f.1 - home.1) < 14 * STEP_X;
        let Some(at) = world.fords().filter(near).find(|(x, z)| world.fits(0, Make::Dam, *x, *z).is_ok()) else { continue };
        // Une hutte de l'autre côté du lac, à une époque où l'on trace des routes.
        world.buildings[0].age = 1;
        let lake = basin(&world, at).lake;
        let spots = lake
            .iter()
            .flat_map(|&c| (0..24).map(move |a| (c, a)))
            .map(|(c, a)| around(center(&world, c).0, center(&world, c).1, a, 4200));
        let clear = |p: &Point| lake.iter().all(|&c| length(center(&world, c).0 - p.0, center(&world, c).1 - p.1) > 2800);
        let mut spots: Vec<Point> = spots.filter(clear).filter(|(x, z)| world.fits(0, Make::Hut, *x, *z).is_ok()).collect();
        spots.sort_by_key(|p| -length(p.0 - home.0, p.1 - home.1));
        let Some(&spot) = spots.first() else { continue };
        let hut = world.erect(0, Make::Hut, spot, 0);
        rest(&mut world, 100);
        let way = |w: &World| w.roads.ways.iter().find(|w| w.from == hut).map(|w| w.path.clone()).unwrap_or_default();
        let wet = |w: &World, path: &[Point]| {
            let inner = path.get(1..path.len().max(2) - 1).unwrap_or_default();
            inner.iter().any(|p| water(w, w.land.cell(p.0, p.1).unwrap() as u32) == Water::River)
        };
        let before = way(&world);
        let id = raise(&mut world, 0, at);
        fill(&mut world, id, FULL);
        rest(&mut world, 100);
        assert!(!wet(&world, &way(&world)), "RUE{k} : une route sous l'eau");
        assert!(!world.roads.ways.iter().any(|w| w.from == id), "aucune rue ne mène au barrage");
        // Ni aucune dans un lit à sec : les gués, si.
        for w in &world.roads.ways {
            assert!(w.path.iter().all(|p| water(&world, world.land.cell(p.0, p.1).unwrap() as u32) != Water::Bed));
        }
        if wet(&world, &before) {
            cut += 1;
            assert!(!way(&world).is_empty(), "RUE{k} : on ne la retrace pas");
        }
    }
    assert!(cut >= 3, "seulement {cut} routes noyées");
}

#[test]
fn a_game_with_dams_comes_back_as_it_was() {
    // À chaque moment de la vie d'un barrage : en chantier, à demi plein, plein, la vague en route, après, et abattu.
    let (mut world, at) = valley(fine);
    world.bots = (0..2).map(|p| Bot::new(p, Level::Normal)).collect();
    let id = raise(&mut world, 0, at);
    let mut moments = 0;
    let mut check = |world: &World, what: &str| {
        let mut back = again(world);
        assert_eq!(back.hash(), world.hash(), "{what}");
        assert!(
            back.land.terrain.water == world.land.terrain.water && back.land.terrain.forest == world.land.terrain.forest,
            "{what}"
        );
        assert!(back.buildings == world.buildings && back.breaches == world.breaches, "{what}");
        let mut on = again(world);
        for _ in 0..400 {
            back.step(&[]);
            on.step(&[]);
        }
        assert_eq!(back.hash(), on.hash(), "{what}, plus loin");
        moments += 1;
    };
    for fill in [0, 100, 500, 1100] {
        let left = fill - world.tick.min(fill);
        rest(&mut world, left);
        check(&world, &format!("à {fill}"));
    }
    rest(&mut world, 200);
    assert_eq!(dam(&world, id).fill, FULL);
    check(&world, "plein");
    let k = world.buildings.iter().position(|b| b.id == id).unwrap();
    world.buildings[k].dam.as_mut().unwrap().open = true;
    for wait in [1, 3, 5, 20, 100, 400] {
        rest(&mut world, wait);
        check(&world, &format!("la vague, {wait} pas de plus"));
    }
    world.buildings.iter_mut().find(|b| b.id == id).unwrap().dam.as_mut().unwrap().open = false;
    rest(&mut world, 800);
    order(&mut world, 0, Command::Raze { building: id });
    check(&world, "abattu");
    for wait in [1, 4, 50, 300] {
        rest(&mut world, wait);
        check(&world, "l'eau du barrage abattu");
    }
    assert_eq!(moments, 16);
}

#[test]
fn saves_from_before_dams_are_still_read() {
    let (mut world, _) = valley(fine);
    rest(&mut world, 200);
    let mut old = serde_json::to_value(world.save()).unwrap();
    old.as_object_mut().unwrap().remove("breaches").unwrap();
    for b in old["buildings"].as_array_mut().unwrap() {
        b.as_object_mut().unwrap().remove("dam").unwrap();
    }
    for b in old["bots"].as_array_mut().unwrap() {
        b.as_object_mut().unwrap().remove("dams");
    }
    let back = World::resume(world.map.clone(), serde_json::from_value(old).unwrap()).expect("elle se relit");
    assert_eq!(back.hash(), world.hash());
}

#[test]
fn tides_and_dams_live_together() {
    let mut seen = 0;
    for k in 0..400 {
        let map = GameMap::generate(&Setup::new(format!("MAREE{k}"), MapSize::Small, 2));
        if map.temper != Temper::Tides {
            continue;
        }
        let mut world = World::on(Arc::new(map), Rules { fog: Fog::Clear, ..Rules::default() });
        let fords: Vec<Point> = world.fords().filter(|(x, z)| world.fits(0, Make::Dam, *x, *z).is_ok()).collect();
        if fords.is_empty() {
            continue;
        }
        let ids: Vec<u32> = fords.iter().map(|at| raise(&mut world, 0, *at)).collect();
        let (mut high, mut waves) = (0, 0);
        for step in 0..9000u32 {
            let orders: Vec<Order> = ids
                .iter()
                .filter(|_| step % 1900 == 1899 || step % 1900 == 40)
                .map(|&dam| Order { player: 0, command: Command::Sluice { dam, open: step % 1900 == 1899 } })
                .collect();
            world.step(&orders);
            waves += world.events.iter().filter(|e| matches!(e, Event::Burst { .. })).count();
            let flood = world.tide().is_some_and(|t| t.high);
            high += usize::from(flood);
            for b in world.waters() {
                let t = &world.land.terrain;
                assert!(b.dam.lake.iter().all(|&c| !t.low[c as usize]), "un lac sur une plage");
            }
        }
        assert!(high > 500 && waves > 3, "{high} pas de marée haute, {waves} vagues");
        let hash = world.hash();
        assert_eq!(again(&world).hash(), hash);
        seen += 1;
        if seen == 4 {
            break;
        }
    }
    assert_eq!(seen, 4);
}

/// Des ordres au hasard, dont beaucoup de barrages et de vannes.
fn chaos(rng: &mut Rng, world: &World) -> Vec<Order> {
    if rng.below(3) > 0 {
        return vec![];
    }
    let (w, h) = world.map.terrain.grid.span();
    let player = rng.below(4) as u8;
    let (x, z) = (rng.below(w as usize) as i32, rng.below(h as usize) as i32);
    let mine: Vec<u32> = world.units.iter().filter(|u| u.owner == player).map(|u| u.id).collect();
    let units: Vec<u32> = mine.iter().copied().filter(|_| rng.below(6) == 0).collect();
    let dams: Vec<u32> = world.buildings.iter().filter(|b| b.dam.is_some()).map(|b| b.id).collect();
    let bed: Vec<Point> = world.waters().flat_map(|h| h.dam.bed.iter().chain(&h.dam.lake)).map(|&c| center(world, c)).collect();
    let id = if dams.is_empty() { rng.below(90) as u32 } else { dams[rng.below(dams.len())] };
    let master = world.building(id).map_or(player, |b| b.owner);
    let (player, command) = match rng.below(12) {
        0..=2 => {
            // L'un des gués les plus proches de chez soi, s'il en reste.
            let home = world.buildings.iter().find(|b| b.owner == player).map_or((x, z), |b| (b.x, b.z));
            let mut fords: Vec<Point> = world.fords().collect();
            fords.sort_by_key(|f| length(f.0 - home.0, f.1 - home.1));
            fords.truncate(3);
            let (x, z) = if fords.is_empty() { (x, z) } else { fords[rng.below(fords.len())] };
            (player, Command::Build { units: mine, make: Make::Dam, x, z, turn: 9, after: false })
        }
        // Le plus souvent fermées, pour que l'eau ait le temps de monter ; et une fois sur dix, ce n'est pas à lui de le dire.
        3..=5 => (if rng.below(10) == 0 { player } else { master }, Command::Sluice { dam: id, open: rng.below(25) == 0 }),
        6..=8 if !bed.is_empty() => {
            let (x, z) = bed[rng.below(bed.len())];
            (player, Command::Move { units, x, z, how: [Walk::Go, Walk::March, Walk::Patrol][rng.below(3)], after: false })
        }
        9 if rng.below(50) == 0 => (master, Command::Raze { building: id }),
        10 => (player, Command::Use { units, on: Target::Building(id), after: false }),
        _ => (player, Command::Move { units, x, z, how: Walk::Go, after: false }),
    };
    vec![Order { player, command }]
}

#[test]
fn whatever_one_orders_nobody_drowns_and_all_agree() {
    let (mut dams, mut bursts, mut swept, mut drowned) = (0, 0, 0, 0);
    for game in 0..4 {
        let setup = Setup::new(format!("PAGAILLE{game}"), MapSize::Medium, 3);
        let map = Arc::new(GameMap::generate(&setup));
        let start = || {
            let mut world = World::on(map.clone(), Rules { fog: Fog::Clear, ..Rules::default() });
            for p in 0..3 {
                world.buildings[p].age = 1;
                world.stock[p] = [50_000; GOODS];
                let home = (world.buildings[p].x, world.buildings[p].z + 2200);
                (0..10).for_each(|_| _ = world.enlist(p as u8, (Kind::Settler, Biome::Meadow, 0), home));
            }
            world
        };
        let (mut a, mut b) = (start(), start());
        let mut rng = Rng::new(31 + game);
        for tick in 0..9000 {
            let orders = chaos(&mut rng, &a);
            a.step(&orders);
            b.step(&orders);
            assert_eq!(a.hash(), b.hash(), "au pas {tick}");
            dry_feet(&a);
            for e in &a.events {
                match e {
                    Event::Built(id) => dams += usize::from(a.building(*id).is_some_and(|b| b.dam.is_some())),
                    Event::Burst { .. } => bursts += 1,
                    Event::Swept { .. } => swept += 1,
                    Event::Died(_) => drowned += 1,
                    _ => {}
                }
            }
            if tick % 1500 == 1499 {
                assert_eq!(again(&a).hash(), a.hash());
            }
        }
    }
    assert!(dams > 8 && bursts > 8 && swept > 15, "{dams} barrages, {bursts} vagues, {swept} emportés, {drowned} morts");
}

/// Un ordinateur seul, chez qui un barrage servirait. Le voici à cette minute, ou à son premier barrage.
fn alone(k: usize, level: Level, dams: bool) -> World {
    let mut world = isle(&format!("VANNES{k}"), MapSize::Medium, 2);
    world.bots = vec![Bot::new(0, level)];
    world.bots[0].dams = dams;
    while world.tick < 25 * 1200 && !world.buildings.iter().any(|b| b.make == Make::Dam) {
        world.step(&[]);
    }
    world
}

#[test]
fn the_computer_builds_one_where_it_helps_but_never_when_easy() {
    let built = |level: Level, dams: bool| -> usize {
        std::thread::scope(|s| {
            let all: Vec<_> = (0..6).map(|k| s.spawn(move || alone(k, level, dams))).collect();
            let all: Vec<World> = all.into_iter().map(|one| one.join().unwrap()).collect();
            for world in &all {
                for b in world.buildings.iter().filter(|b| b.make == Make::Dam) {
                    // Il sert à quelque chose : un champ y boira, ou un atelier y tournera.
                    let lake = &b.dam.as_ref().unwrap().lake;
                    let near = |o: &sim::Building| match o.make {
                        Make::Field => {
                            lake.iter().any(|&c| length(center(world, c).0 - o.x, center(world, c).1 - o.z) < 3 * STEP_X)
                        }
                        Make::Workshop | Make::Smelter | Make::Factory => length(b.x - o.x, b.z - o.z) < 6 * STEP_X,
                        _ => false,
                    };
                    assert!(world.buildings.iter().any(near), "un barrage pour rien");
                }
            }
            all.iter().filter(|w| w.buildings.iter().any(|b| b.make == Make::Dam)).count()
        })
    };
    let (easy, normal, hard) = (built(Level::Easy, true), built(Level::Normal, true), built(Level::Hard, true));
    println!("sur six îles, en facile {easy}, en normal {normal}, en difficile {hard}");
    assert!(easy == 0 && normal >= 2 && hard >= 2, "{easy}, {normal}, {hard}");
    assert_eq!(built(Level::Hard, false), 0, "on peut s'en passer");
}

#[test]
fn only_the_hard_one_drowns_a_troop() {
    // Combien d'ennemis dans son lit, combien des siens, et ouvre-t-il ?
    let opens = |level: Level, foes: usize, ours: usize| {
        let Trap { mut world, id, bed, .. } = trap();
        world.bots = vec![Bot::new(0, level)];
        let spots: Vec<Point> = bed[1..].iter().map(|&c| center(&world, c)).collect();
        let who: Vec<(u32, Point)> =
            (0..foes + ours).map(|k| (world.enlist(u8::from(k < foes), WARRIOR, spots[k % 4]), spots[k % 4])).collect();
        let mut burst = false;
        for _ in 0..200 {
            for (id, at) in &who {
                if let Some(u) = world.units.iter_mut().find(|u| u.id == *id).filter(|_| !burst) {
                    ((u.x, u.z), u.goal) = (*at, None);
                }
            }
            world.step(&[]);
            burst |= world.events.iter().any(|e| matches!(e, Event::Burst { dam, broke: false, .. } if *dam == id));
        }
        if burst {
            assert!(!dam(&world, id).open, "il referme derrière elle");
        }
        burst
    };
    assert!(opens(Level::Hard, 3, 0), "une troupe passe, et il n'en fait rien");
    assert!(!opens(Level::Hard, 2, 0), "deux éclaireurs ne valent pas un lac");
    assert!(!opens(Level::Hard, 4, 1), "l'un des siens est dedans");
    assert!(!opens(Level::Normal, 4, 0), "le normal n'y pense pas");
}

/// Ce qu'une partie de la sonde a montré.
struct Tale {
    log: Vec<u32>,
    waves: usize,
    stuck: usize,
    text: String,
}

/// Une partie entre deux ordinateurs. Les cinq premières se jouent pour de bon ; dans les autres personne n'attaque, chacun part
/// avec un barrage, et l'on ouvre puis ferme toutes les vannes toutes les trois minutes. `probe` : on l'enregistre dix fois.
fn long_game(k: usize, dams: bool, probe: bool) -> Tale {
    const MOMENT: u32 = 4800;
    let mut world = isle(&format!("SONDE{k}"), MapSize::ALL[k % 3], 2);
    // Entre deux difficiles, tout est fini en dix minutes.
    let level = if k < 5 && k % 2 == 1 { Level::Hard } else { Level::Normal };
    world.bots = (0..2).map(|p| Bot::new(p, level)).collect();
    world.bots.iter_mut().for_each(|b| (b.dams, b.meek) = (dams, k >= 5));
    for p in (0..2).filter(|_| dams && k >= 5) {
        let home = (world.buildings[p].x, world.buildings[p].z);
        let near = world.fords().filter(|(x, z)| world.fits(p as u8, Make::Dam, *x, *z).is_ok());
        if let Some(at) = near.min_by_key(|f| length(f.0 - home.0, f.1 - home.1)) {
            raise(&mut world, p as u8, at);
        }
    }
    let (mut log, mut worst, mut spent, mut stuck, mut waves, mut swept) = (Vec::new(), 0, 0, 0, 0, 0);
    let (mut still, mut copies): (BTreeMap<u32, (Point, u32)>, Vec<World>) = (BTreeMap::new(), Vec::new());
    let (mut saves, mut strays, mut most) = (0, 0, 0);
    while world.winner().is_none() && world.tick < 10 * MOMENT {
        let orders: Vec<Order> = match world.tick % 3600 {
            turn @ (0 | 60) if k >= 5 => {
                let up = world.waters().filter(|h| !h.broke);
                up.map(|h| Order { player: h.owner, command: Command::Sluice { dam: h.id, open: turn == 0 } }).collect()
            }
            _ => vec![],
        };
        let begun = Instant::now();
        world.step(&orders);
        let took = begun.elapsed().as_micros();
        (worst, spent) = (worst.max(took), spent + took);
        waves += world.events.iter().filter(|e| matches!(e, Event::Burst { .. })).count();
        swept += world.events.iter().filter(|e| matches!(e, Event::Swept { .. })).count();
        most = most.max(world.waters().count());
        dry_feet(&world);
        for u in &world.units {
            let was = still.entry(u.id).or_insert(((u.x, u.z), world.tick));
            if u.goal.is_none() || length(u.x - was.0.0, u.z - was.0.1) > 60 {
                *was = ((u.x, u.z), world.tick);
            } else if world.tick - was.1 == 1200 {
                stuck += 1;
            }
        }
        if world.tick.is_multiple_of(600) {
            log.push(world.hash());
        }
        copies.iter_mut().for_each(|copy| copy.step(&orders));
        if copies.windows(2).any(|two| two[0].hash() != two[1].hash()) {
            panic!("partie {k}, au pas {} : deux reprises de la même s'écartent", world.tick);
        }
        if probe && world.tick.is_multiple_of(MOMENT) {
            strays += usize::from(copies.first().is_some_and(|copy| copy.hash() != world.hash()));
            copies = vec![again(&world), again(&world)];
            saves += 1;
            assert_eq!(copies[0].hash(), world.hash(), "partie {k}, au pas {}", world.tick);
        }
    }
    let mean = spent / u128::from(world.tick);
    let text = format!(
        "partie {k}, {}, {level:?} : {} min, {most} barrages au plus, {waves} vagues, {swept} emportés, {stuck} plantés une minute, \
         pas de {mean} µs, au pire {} ms, {saves} reprises dont {strays} ne suivent plus la partie",
        if dams { "avec barrages" } else { "sans" },
        world.tick / 1200,
        worst / 1000
    );
    Tale { log, waves, stuck, text }
}

/// La sonde longue : `cargo test --release -p sim --test dam -- --ignored --nocapture`
#[test]
#[ignore = "long : dix parties, jouées deux fois avec des barrages et une fois sans"]
fn ten_long_games() {
    let next = std::sync::atomic::AtomicUsize::new(0);
    let play = || {
        let mut tales = Vec::new();
        loop {
            let k = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
            if k >= 10 {
                return tales;
            }
            let (first, twice, without) = (long_game(k, true, true), long_game(k, true, false), long_game(k, false, true));
            println!("{}\n{}", first.text, without.text);
            assert_eq!(first.log, twice.log, "partie {k} : rejouée, elle n'est plus la même");
            tales.push((first.waves, first.stuck, without.stuck));
        }
    };
    let all: Vec<(usize, usize, usize)> = std::thread::scope(|s| {
        let hands: Vec<_> = (0..4).map(|_| s.spawn(play)).collect();
        hands.into_iter().flat_map(|one| one.join().unwrap()).collect()
    });
    let sum = |of: fn(&(usize, usize, usize)) -> usize| all.iter().map(of).sum::<usize>();
    let (waves, stuck, control) = (sum(|t| t.0), sum(|t| t.1), sum(|t| t.2));
    println!("{waves} vagues, {stuck} plantés avec des barrages, {control} sans");
    assert!(waves > 20 && stuck <= control + 5, "{waves}, {stuck}, {control}");
}
