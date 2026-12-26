//! La lave : par où elle passe, ce qui l'arrête, ce qu'elle prend et ce qu'elle rend. Chaque règle a son témoin : la même chose sans
//! elle, ou loin d'elle.

use std::sync::Arc;

use sim::dam::FULL;
use sim::grid::HEX;
use sim::math::{around, length};
use sim::temper::RUMBLE;
use sim::terrain::{Deposit, MOUNTAIN, Water};
use sim::{
    Biome, Bot, Building, Command, Event, Fog, GameMap, Good, Kind, Lava, Level, Make, MapSize, No, Order, Rules, Save, Setup,
    Target, Task, Temper, Twist, Walk, World,
};

type Point = (i32, i32);

const COLD: u32 = 14 * Lava::PACE + Lava::HOT;

fn rules(cuts: &[Twist]) -> Rules {
    Rules { fog: Fog::Clear, cuts: cuts.iter().copied().collect(), ..Rules::default() }
}

/// Les îles à volcan, dans l'ordre. Sans gardien ni bêtes, pour ne voir que ce que l'on mesure.
fn isles(size: MapSize, players: u8, many: u32) -> impl Iterator<Item = World> {
    let maps = (0..many).map(move |k| GameMap::generate(&Setup::new(format!("ILE{k}"), size, players)));
    maps.filter(|m| m.temper == Temper::Fire).map(|m| on(Arc::new(m), &[Twist::Guardian]))
}

fn on(map: Arc<GameMap>, cuts: &[Twist]) -> World {
    let mut world = World::on(map, rules(cuts));
    world.fauna.beasts.clear();
    world
}

/// Passe au début du grondement suivant.
fn wake(world: &mut World) {
    let last = world.eruption().map(|e| e.start);
    while world.eruption().map(|e| e.start) == last {
        world.tick += 1;
    }
    world.step(&[]);
    assert!(!world.lavas().is_empty() && world.lavas().iter().all(|l| l.head(world.tick).is_none()));
}

fn until(world: &mut World, tick: u32) -> Vec<Event> {
    let mut all = Vec::new();
    while world.tick < tick {
        world.step(&[]);
        all.extend(world.events.clone());
    }
    all
}

fn order(world: &mut World, command: Command) {
    world.step(&[Order { player: 0, command }]);
}

fn center(world: &World, cell: u32) -> Point {
    world.land.grid().center(cell as usize)
}

fn wet(world: &World, cell: u32) -> bool {
    matches!(world.land.terrain.water[cell as usize], Water::Ocean | Water::River | Water::Ford)
}

fn again(world: &World) -> World {
    let save: Save = serde_json::from_str(&serde_json::to_string(&world.save()).unwrap()).unwrap();
    World::resume(world.map.clone(), save).expect("la même version la relit")
}

/// Aucune bombe ne tombe à moins de tant de là : ce qui s'y passe vient de la lave.
fn quiet(world: &World, (x, z): Point, far: i32) -> bool {
    world.bombs().iter().all(|b| length(b.x - x, b.z - z) > far)
}

/// Le pas où elle prend la case de ce rang.
fn due(lava: &Lava, rank: usize) -> u32 {
    lava.start + rank as u32 * Lava::PACE
}

/// Une case en plaine du trajet, loin des bombes et de l'autre bout, qui convient.
fn stage(good: impl Fn(&World, &Lava, usize) -> bool) -> (World, Lava, usize) {
    for mut world in isles(MapSize::Small, 2, 200) {
        wake(&mut world);
        for lava in world.lavas() {
            let ranks = 4..usize::from(lava.reach);
            let found = ranks.clone().find(|&k| quiet(&world, center(&world, lava.path[k]), 4 * HEX) && good(&world, &lava, k));
            if let Some(rank) = found {
                return (world, lava, rank);
            }
        }
    }
    panic!("aucune coulée ne convient")
}

#[test]
fn it_runs_downhill_from_the_crater_and_spares_homes() {
    let (mut all, mut long, mut stopped, mut rocky, mut closest) = (0, 0, 0, 0, i32::MAX);
    let sizes = [(MapSize::Small, 2, 120), (MapSize::Medium, 3, 60), (MapSize::Large, 4, 60)];
    for mut world in sizes.into_iter().flat_map(|(size, players, many)| isles(size, players, many)) {
        for rank in 0..4 {
            wake(&mut world);
            let (lavas, t, grid) = (world.lavas(), &world.map.terrain, world.land.grid());
            // Une par cratère d'abord, puis deux, puis trois, et jamais plus de trois.
            let most = (t.craters.len() * (rank + 1)).min(3);
            assert!((1..=most).contains(&lavas.len()), "{} coulées de {} cratères", lavas.len(), t.craters.len());
            assert!(rank > 0 || lavas.len() == most);
            let mut seen = Vec::new();
            for lava in &lavas {
                assert_eq!(lava.start, world.eruption().unwrap().start + RUMBLE);
                assert!(t.craters.contains(&(lava.crater as usize)) && (4..=14).contains(&lava.path.len()));
                assert_eq!(grid.distance(lava.crater as usize, lava.path[0] as usize), 1, "elle part du bord");
                for leg in lava.path.windows(2) {
                    let [a, b] = [leg[0] as usize, leg[1] as usize];
                    assert!(
                        grid.near(a).any(|j| j == b) && (t.level[b] <= t.level[a] || t.water[a] != Water::Land),
                        "elle remonte"
                    );
                }
                for &c in &lava.path {
                    assert!(!seen.contains(&c) && !t.craters.contains(&(c as usize)), "deux fois la même case");
                    seen.push(c);
                    closest = closest.min(world.map.starts.iter().map(|&s| grid.distance(s, c as usize)).min().unwrap());
                }
                let reach = usize::from(lava.reach);
                assert!(lava.taken().iter().all(|&c| !wet(&world, c)));
                assert_eq!(lava.quenched, reach < lava.path.len());
                assert!(!lava.quenched || wet(&world, lava.path[reach]));
                let beyond =
                    |c: &&u32| t.level[**c as usize] >= MOUNTAIN && grid.distance(lava.crater as usize, **c as usize) > 2;
                rocky += lava.taken().iter().filter(beyond).count();
                (all, long, stopped) = (all + 1, long + usize::from(reach == 14), stopped + usize::from(lava.quenched));
            }
        }
    }
    assert!(closest == 5, "jamais à moins de cinq cases d'un foyer, mais aussi près : {closest}");
    assert!(all > 250 && long > all / 4 && stopped > all / 5, "{all} coulées, {long} entières, {stopped} dans l'eau");
    assert!(rocky * 50 < all, "{rocky} cases de montagne hors des cônes");
}

/// Tout se déduit de l'île et du pas : ni les gens ni le moment où l'on regarde n'y changent rien.
#[test]
fn the_same_island_burns_the_same_way() {
    let mut paths = Vec::new();
    for map in isles(MapSize::Small, 2, 200).map(|w| w.map.clone()) {
        let (mut one, mut two) = (on(map.clone(), &[]), on(map, &[Twist::Guardian]));
        two.bots = (0..2).map(|p| Bot::new(p, Level::Normal)).collect();
        for _ in 0..3 {
            wake(&mut one);
            two.tick = one.tick - 1;
            two.step(&[]);
            assert_eq!(one.lavas(), two.lavas());
            let told: Vec<Vec<u32>> = one.lavas().into_iter().map(|l| l.path).collect();
            // Le trajet annoncé est celui qu'elle suit.
            let flowing = one.lavas()[0].start + 300;
            until(&mut one, flowing);
            assert_eq!(one.lavas().into_iter().map(|l| l.path).collect::<Vec<_>>(), told);
            assert!(!paths.contains(&told), "chaque éruption a son trajet");
            paths.push(told);
        }
    }
    assert!(paths.len() > 60);
}

/// La tête avance d'une case à la fois, chaque case brûle son temps, et tout se rouvre. L'eau l'arrête, et rien ne brûle au-delà.
#[test]
fn it_advances_burns_and_cools() {
    let (mut stopped, mut beyond) = (0, 0);
    for mut world in isles(MapSize::Small, 2, 120) {
        let before = world.land.terrain.blocked.clone();
        wake(&mut world);
        let lavas = world.lavas();
        stopped += lavas.iter().filter(|l| l.quenched).count();
        while world.tick <= lavas[0].start + COLD + 40 {
            let tick = world.tick;
            for lava in &lavas {
                for (k, &c) in lava.path.iter().enumerate() {
                    let since = tick.saturating_sub(due(lava, k));
                    let hot = k < usize::from(lava.reach) && (1..=Lava::HOT).contains(&since);
                    assert_eq!(world.molten(c as usize), hot, "case {k} au pas {tick}");
                    assert!(!hot || !world.land.terrain.walkable(c as usize));
                }
            }
            world.step(&[]);
        }
        assert_eq!(world.lavas(), lavas, "elle reste là, froide, tout le temps des cendres");
        assert_eq!(world.land.terrain.blocked, before);
        // Sa roche nourrit la terre, même loin du volcan.
        let near = |(x, z): Point| {
            let from = |&c: &usize| length(center(&world, c as u32).0 - x, center(&world, c as u32).1 - z);
            world.map.terrain.craters.iter().any(|c| from(c) < sim::temper::ASHES)
        };
        for cell in 0..world.land.grid().len() as u32 {
            let (at, taken) = (center(&world, cell), lavas.iter().any(|l| l.taken().contains(&cell)));
            assert_eq!(world.ashes(at.0, at.1), near(at) || taken);
            beyond += usize::from(taken && !near(at));
        }
        let end = world.eruption().unwrap().end() + sim::temper::FERTILE;
        world.tick = end;
        world.step(&[]);
        assert!(world.lavas().is_empty());
    }
    assert!(stopped > 5 && beyond > 5, "{stopped} arrêtées par l'eau, {beyond} cases nourries hors du rayon des cendres");
}

/// Un gué de l'île dont le lac couvrirait la coulée, ou dont le lit se trouve devant elle.
fn damsite(good: impl Fn(&World, &sim::Dam, &Lava) -> bool) -> (World, Point, usize) {
    for size in [(MapSize::Medium, 3), (MapSize::Large, 4), (MapSize::Small, 2)] {
        for mut world in isles(size.0, size.1, 200) {
            for _ in 0..4 {
                wake(&mut world);
                for at in world.fords().collect::<Vec<Point>>() {
                    let Some(dam) = world.reservoir(at.0, at.1) else { continue };
                    if world.fits(0, Make::Dam, at.0, at.1).is_err() || !quiet(&world, at, 4 * HEX) {
                        continue;
                    }
                    if let Some(k) = world.lavas().iter().position(|l| good(&world, &dam, l)) {
                        return (world, at, k);
                    }
                }
            }
        }
    }
    panic!("aucun gué ne convient")
}

fn fill(world: &mut World, dam: u32, to: u16) {
    let b = world.buildings.iter_mut().find(|b| b.id == dam).unwrap();
    b.dam.as_mut().unwrap().fill = to;
}

/// Retenir un lac sur son chemin l'arrête ; et le lac parti, elle ne repart pas, même dans une partie que l'on reprend.
#[test]
fn a_lake_stops_it_for_good() {
    let across = |w: &World, d: &sim::Dam, l: &Lava| {
        let taken = l.taken();
        d.lake.iter().any(|&c| w.map.terrain.water[c as usize] == Water::Land && taken.iter().position(|t| *t == c) > Some(2))
    };
    let (mut world, at, k) = damsite(across);
    let mut control = again(&world);
    let free = world.lavas()[k].clone();
    let dam = world.erect(0, Make::Dam, at, 0);
    fill(&mut world, dam, FULL);
    world.step(&[]);
    let held = world.lavas()[k].clone();
    let lake = world.building(dam).unwrap().dam.as_ref().unwrap().lake.clone();
    assert!(held.quenched && held.reach < free.reach && lake.contains(&held.path[usize::from(held.reach)]));
    assert_eq!(held.path, free.path);
    let stop = due(&held, usize::from(held.reach));
    until(&mut world, stop + 5);
    // Le barrage tombe, le lac s'en va.
    world.buildings.retain(|b| b.id != dam);
    world.land.remove(dam);
    let mut back = again(&world);
    let beyond = free.taken()[usize::from(held.reach)..].to_vec();
    for w in [&mut world, &mut back] {
        until(w, stop + 1);
        while w.tick < stop + COLD {
            w.step(&[]);
            assert_eq!(w.lavas()[k], held, "arrêtée, elle le reste");
            assert!(beyond.iter().all(|&c| !w.molten(c as usize)));
        }
    }
    // Le témoin, sans barrage, y passe.
    until(&mut control, stop + 40);
    assert!(control.molten(beyond[0] as usize));
}

/// Un lit à sec ne l'arrête pas : elle le suit.
#[test]
fn it_follows_a_dry_bed() {
    let before = |w: &World, d: &sim::Dam, l: &Lava| {
        let stop = l.path.get(usize::from(l.reach));
        stop.is_some_and(|c| d.bed.contains(c) && w.map.terrain.water[*c as usize] == Water::River)
            && l.path.len() > usize::from(l.reach) + 1
            && !d.lake.iter().any(|c| l.path.contains(c))
    };
    let (mut world, at, k) = damsite(before);
    let free = world.lavas()[k].clone();
    let dam = world.erect(0, Make::Dam, at, 0);
    fill(&mut world, dam, FULL);
    world.step(&[]);
    let down = world.lavas()[k].clone();
    assert!(down.reach > free.reach && down.path == free.path, "{} puis {}", free.reach, down.reach);
    let bed = down.path[usize::from(free.reach)];
    until(&mut world, due(&down, usize::from(free.reach)) + 2);
    assert!(world.molten(bed as usize) && world.land.terrain.water[bed as usize] == Water::Bed);
    // Si la rivière revient, elle éteint ce qui y brûle.
    fill(&mut world, dam, 0);
    world.step(&[]);
    world.step(&[]);
    assert!(wet(&world, bed) && !world.molten(bed as usize) && world.lavas()[k].quenched);
}

/// Les bois qu'elle prend brûlent, les gisements restent, et la forêt repousse comme ailleurs.
#[test]
fn woods_burn_and_grow_back() {
    let deep = |w: &World, l: &Lava, k: usize| {
        let (t, c) = (&w.land.terrain, l.path[k] as usize);
        let clear =
            w.map.starts.iter().all(|&s| t.grid.distance(s, c) > 8) && w.map.posts.iter().all(|&s| t.grid.distance(s, c) > 4);
        t.forest[c] && clear && t.grid.within(c, 3).into_iter().filter(|&j| t.forest[j]).count() >= 12
    };
    let (mut world, lava, rank) = stage(deep);
    let cell = lava.path[rank] as usize;
    world.units.clear();
    let beside: Vec<usize> = {
        let near = world.land.grid().near(cell);
        near.filter(|&j| world.land.good(j) == Some(Good::Wood) && !world.lavas().iter().any(|l| l.path.contains(&(j as u32))))
            .collect()
    };
    assert!(!beside.is_empty());
    until(&mut world, due(&lava, rank));
    assert_eq!(world.land.good(cell), Some(Good::Wood));
    let burnt = until(&mut world, due(&lava, rank) + 1);
    assert!(burnt.contains(&Event::Spent(cell as u32)));
    assert!(world.land.good(cell).is_none() && !world.land.terrain.forest[cell]);
    assert!(beside.iter().all(|&j| world.land.good(j) == Some(Good::Wood)), "la case d'à côté reste");
    // Rien ne pousse tant que c'est chaud.
    let cold = due(&lava, rank) + Lava::HOT;
    while world.tick < cold {
        world.step(&[]);
        assert!(world.saplings.iter().all(|s| s.cell != cell as u32));
    }
    let all = until(&mut world, cold + 9000);
    assert!(all.contains(&Event::Grown(cell as u32)) && world.land.good(cell) == Some(Good::Wood), "la forêt est revenue");
}

#[test]
fn a_deposit_outlasts_it() {
    let rock = |w: &World, l: &Lava, k: usize| w.land.terrain.deposit[l.path[k] as usize] != Deposit::None;
    let (mut world, lava, rank) = stage(rock);
    let cell = lava.path[rank] as usize;
    let (good, left) = (world.land.good(cell).unwrap(), world.land.left[cell]);
    // On y travaillait : on attend à côté, puis l'on y retourne.
    let face = world.land.grid().near(cell).find(|&j| world.land.terrain.walkable(j)).expect("on y accède");
    let at = world.land.grid().center(face);
    world.units.clear();
    world.buildings.iter_mut().filter(|b| b.owner == 0).for_each(|b| b.age = 1);
    let miner = world.enlist(0, (Kind::Settler, Biome::Meadow, 0), at);
    order(&mut world, Command::Use { units: vec![miner], on: Target::Node(cell as u32), after: false });
    let hot = due(&lava, rank) + 1;
    while world.tick < hot + Lava::HOT {
        let before = world.land.left[cell];
        world.step(&[]);
        assert!(world.tick <= hot || world.land.left[cell] == before, "on n'y accède pas tant que c'est brûlant");
    }
    let kept = world.land.left[cell];
    assert!(kept <= left && kept > 0 && world.land.good(cell) == Some(good));
    let u = world.unit(miner).expect("il s'est écarté");
    assert!(u.hp == u.full() && matches!(u.task, Task::Gather(..)), "{:?}", u.task);
    until(&mut world, hot + Lava::HOT + 2400);
    assert!(world.land.left[cell] < kept, "il s'y est remis");
}

/// On ne la traverse pas, on n'y bâtit pas ; puis l'on y passe et l'on y bâtit.
#[test]
fn nobody_crosses_until_it_cools() {
    let plain = |w: &World, l: &Lava, k: usize| {
        let (x, z) = center(w, l.path[k]);
        w.fits(0, Make::Hut, x, z).is_ok()
    };
    let (mut world, lava, rank) = stage(plain);
    let (cell, at) = (lava.path[rank] as usize, center(&world, lava.path[rank]));
    let mut cold = on(world.map.clone(), &[Twist::Guardian, Twist::Temper]);
    cold.tick = world.tick;
    // De part et d'autre de la coulée.
    let grid = world.land.grid().clone();
    let spot = |far: i32| {
        let clear = |j: &usize| world.lavas().iter().flat_map(|l| &l.path).all(|&c| grid.distance(c as usize, *j) >= 2);
        let open = |j: &usize| world.land.terrain.walkable(*j) && clear(j) && quiet(&world, grid.center(*j), 2 * HEX);
        let all = grid.within(cell, 4).into_iter().filter(open);
        all.max_by_key(|&j| (far * (grid.center(j).0 - at.0) + far * (grid.center(j).1 - at.1), j)).unwrap()
    };
    let (here, there) = (spot(1), spot(-1));
    let go = |world: &mut World, start: u32| -> (u32, Vec<usize>) {
        world.units.clear();
        until(world, start);
        let id = world.enlist(0, (Kind::Hunter, Biome::Meadow, 0), grid.center(here));
        let (x, z) = grid.center(there);
        order(world, Command::Move { units: vec![id], x, z, how: Walk::Go, after: false });
        let mut trod = Vec::new();
        while world.tick < start + 2000 {
            world.step(&[]);
            let u = world.unit(id).expect("il n'y marche pas");
            let cell = world.land.cell(u.x, u.z).unwrap();
            assert!(!world.molten(cell) && u.hp == u.full(), "il marche dans la lave");
            trod.push(cell);
            if u.goal.is_none() {
                break;
            }
        }
        (world.tick - start, trod)
    };
    let all: Vec<u32> = world.lavas().iter().flat_map(|l| l.taken().to_vec()).collect();
    let start = due(&lava, usize::from(lava.reach)) + 5;
    let (round, _) = go(&mut world, start);
    assert!(world.molten(cell) || world.tick > due(&lava, rank) + Lava::HOT);
    let (straight, trod) = go(&mut cold, start);
    assert!(trod.iter().any(|c| all.contains(&(*c as u32))), "le témoin coupe tout droit");
    assert!(round > straight, "{round} pas pour faire le tour, {straight} tout droit");
    // Bâtir là : non, puis oui.
    let mut site = on(world.map.clone(), &[Twist::Guardian]);
    site.tick = lava.start - RUMBLE;
    until(&mut site, due(&lava, rank) + 10);
    assert_eq!(site.fits(0, Make::Hut, at.0, at.1), Err(No::Lava));
    until(&mut site, lava.start + COLD);
    assert_eq!(site.fits(0, Make::Hut, at.0, at.1), Ok(()));
}

/// Pose ce bâtiment au bord du trajet, et dit combien de pas il tient une fois touché.
fn holds(make: Make, age: u8, menders: usize) -> Option<u32> {
    let beside = |w: &World, l: &Lava, k: usize| w.fits(0, make, center(w, l.path[k]).0, center(w, l.path[k]).1).is_ok();
    let (mut world, lava, rank) = stage(beside);
    let at = center(&world, lava.path[rank]);
    world.units.clear();
    let id = world.erect(0, make, at, 0);
    let twin = {
        // Le même, hors d'atteinte.
        let grid = world.land.grid();
        let far = |c: &usize| {
            let (x, z) = grid.center(*c);
            let clear = world.lavas().iter().flat_map(|l| &l.path).all(|&p| grid.distance(p as usize, *c) >= 4);
            clear && quiet(&world, (x, z), 4 * HEX) && world.fits(1, make, x, z).is_ok()
        };
        let c = (0..grid.len()).find(far).expect("une place à l'écart");
        let at = grid.center(c);
        world.erect(1, make, at, 0)
    };
    for b in world.buildings.iter_mut().filter(|b| b.make == Make::Hearth || b.id == id || b.id == twin) {
        b.age = age;
        b.hp = b.full();
    }
    world.stock.iter_mut().for_each(|s| *s = Good::ALL.map(|_| 5000));
    assert!(world.doomed(world.building(id).unwrap()) && !world.doomed(world.building(twin).unwrap()), "on le sait d'avance");
    let mut lit = None;
    while world.tick < lava.start + COLD {
        world.step(&[]);
        if world.events.contains(&Event::Scorched { building: id }) {
            assert!(lit.is_none(), "on ne l'annonce qu'une fois");
            lit = Some(world.tick);
        }
        // Le temps de voir qu'il brûle.
        if lit.is_some_and(|lit| world.tick == lit + 20) {
            let around = (0..24).map(|k| around(at.0, at.1, k, make.plan().radius + 500));
            let clear = |(x, z): &Point| {
                world.land.free(*x, *z) && world.land.cell(*x, *z).is_some_and(|c| !lava.path.contains(&(c as u32)))
            };
            let spots: Vec<Point> = around.filter(clear).take(menders).collect();
            let units = spots.into_iter().map(|at| world.enlist(0, (Kind::Settler, Biome::Meadow, age), at)).collect();
            order(&mut world, Command::Use { units, on: Target::Building(id), after: false });
        }
        assert!(world.building(twin).is_some_and(|b| b.hp == b.full()));
        if world.building(id).is_none() {
            return Some(world.tick - lit.expect("annoncé avant de tomber"));
        }
    }
    None
}

/// Une maison y passe en sept secondes, à toutes les époques ; un château tient, si l'on s'en occupe.
#[test]
fn what_it_touches_burns_down() {
    for make in [Make::Hut, Make::Field, Make::Tower] {
        for age in [0, 3] {
            let held = holds(make, age, 0).expect("il brûle");
            assert!((120..=160).contains(&held), "{make:?} à l'époque {age} : {held} pas");
        }
    }
    let held = holds(Make::Barracks, 2, 0).expect("abandonné, il y passe aussi");
    assert!((560..=660).contains(&held), "un château : {held} pas");
    assert_eq!(holds(Make::Barracks, 2, 12), None, "on l'a sauvé");
}

/// Qui reste sur son chemin meurt, qui est à côté se brûle, qui est plus loin n'a rien.
#[test]
fn who_stays_dies_and_who_is_beside_burns() {
    let open = |w: &World, l: &Lava, k: usize| {
        let near = w.land.grid().near(l.path[k] as usize).filter(|j| !l.path.contains(&(*j as u32)));
        w.land.terrain.walkable(l.path[k] as usize) && near.filter(|&j| w.land.terrain.walkable(j)).count() >= 2
    };
    let (mut world, lava, rank) = stage(open);
    world.units.clear();
    let (cell, at) = (lava.path[rank] as usize, center(&world, lava.path[rank]));
    let beside =
        world.land.grid().near(cell).find(|&j| world.land.terrain.walkable(j) && !lava.path.contains(&(j as u32))).unwrap();
    let side = world.land.grid().center(beside);
    // À une demi-case du bord.
    let lip = (at.0 + (side.0 - at.0) * 6 / 10, at.1 + (side.1 - at.1) * 6 / 10);
    let far = world.land.grid().within(cell, 5).into_iter().find(|j| {
        let near = world.lavas().iter().flat_map(|l| &l.path).map(|&c| world.land.grid().distance(c as usize, *j)).min();
        near == Some(3) && world.land.terrain.walkable(*j) && quiet(&world, world.land.grid().center(*j), 3 * HEX)
    });
    let far = world.land.grid().center(far.expect("un coin tranquille"));
    let who = |world: &mut World, at: Point| world.enlist(0, (Kind::Warrior, Biome::Meadow, 0), at);
    let (stays, near, away) = (who(&mut world, at), who(&mut world, lip), who(&mut world, far));
    let hold = Command::Hold { units: vec![stays, near, away] };
    order(&mut world, hold);
    until(&mut world, due(&lava, rank).min(due(&lava, rank - 1)));
    let all = until(&mut world, due(&lava, rank) + 2);
    assert!(all.iter().any(|e| matches!(e, Event::Died(u) if u.id == stays)) && world.unit(stays).is_none());
    let hp = |id: u32| world.unit(id).map(|u| (u.hp, u.full())).expect("il vit");
    let ((hurt, full), (whole, _)) = (hp(near), hp(away));
    assert!(hurt < full * 3 / 4 && hurt > 0, "{hurt} sur {full}");
    assert_eq!(whole, full);
    // Ceux du bord sont repoussés hors de la case brûlante.
    assert!(world.units.iter().all(|u| !world.molten(world.land.cell(u.x, u.z).unwrap())));
}

/// Ceux qui travaillent là s'en vont d'eux-mêmes, et y reviennent.
#[test]
fn workers_flee_and_come_back() {
    let grove = |w: &World, l: &Lava, k: usize| {
        let t = &w.land.terrain;
        let near = |j: usize| t.forest[j] && !w.lavas().iter().any(|l| l.path.contains(&(j as u32)));
        w.land.grid().near(l.path[k] as usize).filter(|&j| near(j)).count() >= 2
    };
    let (mut world, lava, rank) = stage(grove);
    let cell = lava.path[rank] as usize;
    let tree = {
        let grid = world.land.grid();
        let near = grid.near(cell).filter(|&j| world.land.terrain.forest[j]);
        near.into_iter().find(|&j| !world.lavas().iter().any(|l| l.path.contains(&(j as u32)))).unwrap()
    };
    world.units.clear();
    let at = world.land.grid().center(tree);
    let units: Vec<u32> =
        (0..3).map(|k| world.enlist(0, (Kind::Settler, Biome::Meadow, 0), (at.0 + k * 300 - 300, at.1))).collect();
    order(&mut world, Command::Use { units: units.clone(), on: Target::Node(tree as u32), after: false });
    until(&mut world, lava.start);
    let (cx, cz) = center(&world, cell as u32);
    let mut nearest = i32::MAX;
    while world.tick < due(&lava, rank) + 2 {
        if world.tick + 3 >= due(&lava, rank) {
            nearest = nearest.min(world.units.iter().map(|u| length(u.x - cx, u.z - cz)).min().unwrap());
        }
        world.step(&[]);
    }
    assert_eq!(world.units.len(), 3);
    assert!(nearest > 1500 && world.units.iter().all(|u| u.hp == u.full()), "à {nearest} quand la tête passe");
    assert!(world.units.iter().all(|u| matches!(u.task, Task::Gather(..) | Task::Haul)));
    let wood = |w: &World| -> i32 { w.land.grid().within(cell, 6).into_iter().map(|c| i32::from(w.land.left[c])).sum() };
    let left = wood(&world);
    until(&mut world, due(&lava, rank) + 1500);
    assert!(wood(&world) < left && world.units.len() == 3, "ils s'y sont remis");
}

/// Ceux qui n'ont rien à faire aussi, soldats compris, et ils restent où ils se sont mis à l'abri. Qui tient bon reste, et meurt.
#[test]
fn the_idle_flee_too() {
    let open = |w: &World, l: &Lava, k: usize| {
        let near = w.land.grid().near(l.path[k] as usize);
        w.land.terrain.walkable(l.path[k] as usize) && near.filter(|&j| w.land.terrain.walkable(j)).count() >= 5
    };
    let (mut world, lava, rank) = stage(open);
    world.units.clear();
    let at = center(&world, lava.path[rank]);
    let who = |world: &mut World, kind: Kind, dx: i32| world.enlist(0, (kind, Biome::Meadow, 0), (at.0 + dx, at.1));
    let idle = [who(&mut world, Kind::Settler, -300), who(&mut world, Kind::Warrior, 0)];
    let holds = who(&mut world, Kind::Warrior, 300);
    order(&mut world, Command::Hold { units: vec![holds] });
    until(&mut world, due(&lava, rank) + 400);
    assert!(world.unit(holds).is_none());
    for id in idle {
        let u = world.unit(id).expect("il s'est écarté");
        assert!(u.hp == u.full() && u.idle() && !world.molten(world.land.cell(u.x, u.z).unwrap()));
    }
}

/// Rangée au milieu d'une coulée, une partie revient telle quelle.
#[test]
fn a_game_saved_mid_flow_comes_back() {
    let mut hot = 0;
    for mut world in isles(MapSize::Small, 2, 60) {
        world.bots = (0..2).map(|p| Bot::new(p, Level::Normal)).collect();
        wake(&mut world);
        let start = world.lavas()[0].start;
        for more in [0, 200, 700, 1200] {
            until(&mut world, start + more);
            hot += usize::from(world.lavas().iter().any(|l| l.path.iter().any(|&c| world.molten(c as usize))));
            let (mut back, mut twin) = (again(&world), again(&world));
            assert_eq!((back.hash(), back.lavas()), (world.hash(), world.lavas()));
            assert_eq!(back.land.terrain.blocked, world.land.terrain.blocked);
            until(&mut back, start + more + 150);
            until(&mut twin, start + more + 150);
            assert_eq!(back.hash(), twin.hash());
        }
    }
    assert!(hot > 10);
}

#[test]
fn without_a_temper_nothing_flows() {
    let map = isles(MapSize::Small, 2, 200).next().unwrap().map.clone();
    let (mut with, mut bare) = (on(map.clone(), &[]), on(map, &[Twist::Temper]));
    let (mut poured, calm) = (false, bare.land.terrain.blocked.clone());
    for _ in 0..7500 {
        with.step(&[]);
        bare.step(&[]);
        poured |= !with.lavas().is_empty();
        assert!(bare.lavas().is_empty() && bare.bombs().is_empty());
    }
    assert!(poured && bare.land.terrain.blocked == calm);
}

/// Un village au pied du volcan : douze bâtiments posés là où il y a de la place, au plus près.
fn foothill(world: &mut World) -> Vec<u32> {
    let grid = world.land.grid().clone();
    let crater = world.map.terrain.craters[0];
    let mut cells: Vec<usize> = (0..grid.len()).filter(|&c| (4..=10).contains(&grid.distance(crater, c))).collect();
    cells.sort_by_key(|&c| (grid.distance(crater, c), c));
    let mut ids = Vec::new();
    for c in cells {
        let (x, z) = grid.center(c);
        let make = if ids.len() % 3 == 2 { Make::Field } else { Make::Hut };
        if ids.len() < 12 && world.fits(0, make, x, z).is_ok() {
            ids.push(world.erect(0, make, (x, z), 0));
        }
    }
    ids
}

fn hearths(world: &World) -> Vec<i32> {
    world.buildings.iter().filter(|b| b.make == Make::Hearth).map(|b| b.hp).collect()
}

/// Ce qu'une éruption coûte à un village bâti au pied du volcan. La suivante coûte plus, et personne n'y perd son foyer.
#[test]
fn an_eruption_costs_a_foothill_village_dearly() {
    let mut toll = [[0; 3]; 4];
    let mut villages = 0;
    for map in isles(MapSize::Small, 2, 200).map(|w| w.map.clone()) {
        for (rank, toll) in toll.iter_mut().enumerate() {
            // Un village tout neuf à chaque fois, et tout le monde reste chez soi.
            let mut world = on(map.clone(), &[Twist::Guardian]);
            (0..rank).for_each(|_| wake(&mut world));
            let built = foothill(&mut world);
            let (folk, homes) = (world.units.len(), hearths(&world));
            wake(&mut world);
            let full: i32 = built.iter().filter_map(|id| world.building(*id)).map(Building::full).sum();
            let end = world.lavas()[0].start + COLD;
            until(&mut world, end);
            let left: i32 = built.iter().filter_map(|id| world.building(*id)).map(|b| b.hp).sum();
            let lost = built.iter().filter(|id| world.building(**id).is_none()).count() as i32;
            *toll = [toll[0] + built.len() as i32, toll[1] + lost, toll[2] + (full - left) * 100 / full.max(1)];
            assert_eq!((hearths(&world), world.units.len()), (homes, folk), "chez soi, on ne risque rien, même né sur le volcan");
        }
        villages += 1;
    }
    let part = toll.map(|[built, lost, _]| lost * 100 / built);
    println!("{villages} villages : bâtiments perdus {part:?} %, murs perdus {:?} %", toll.map(|t| t[2] / villages));
    assert!(villages > 20 && part[0] >= 15, "{part:?} % des bâtiments");
    assert!(part[1] > part[0] && part[2] > part[0] && part[3] > part[0], "les suivantes sont plus fortes : {part:?}");
    assert!(part.iter().all(|p| *p < 80), "et l'on peut s'en relever : {part:?}");
}
