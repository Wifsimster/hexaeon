//! Le commerce : une caravane part, vend, achète et revient ; on la pille ; deux joueurs s'entendent.

use std::sync::Arc;

use sim::math::length;
use sim::season::FAIR;
use sim::works::{GOODS, stock};
use sim::{
    Biome, Command, Event, Fog, GameMap, Good, Kind, Make, MapSize, Order, Post, Route, Rules, Setup, Target, Task, Temper, Unit,
    Walk, World,
};

/// Une île paisible : ni marée, ni long hiver.
fn world(fog: Fog) -> World {
    let maps = (0..60).map(|k| GameMap::generate(&Setup::new(format!("ROUTE{k}"), MapSize::Small, 2)));
    let map = maps.into_iter().find(|m| m.temper == Temper::Calm).expect("une île paisible");
    let mut world = World::on(Arc::new(map), Rules { fog, ..Rules::default() });
    world.stock = vec![
        stock([
            (Good::Food, 1000),
            (Good::Wood, 1000),
            (Good::Stone, 1000),
            (Good::Ore, 1000),
            (Good::Tools, 200),
            (Good::Metal, 200)
        ]);
        2
    ];
    world
}

fn order(world: &mut World, player: u8, command: Command) {
    world.step(&[Order { player, command }]);
}

fn wait(world: &mut World, ticks: u32) {
    (0..ticks).for_each(|_| world.step(&[]));
}

/// Un marché tout juste fini, près du foyer de ce joueur.
fn market(world: &mut World, player: u8) -> u32 {
    let home = world.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth).map(|b| (b.x, b.z)).unwrap();
    let crew: Vec<u32> = world.units.iter().filter(|u| u.owner == player && u.kind == Kind::Settler).map(|u| u.id).collect();
    for make in [Make::Store, Make::Market] {
        let spots = (0..20).flat_map(|ring| (0..24).map(move |a| sim::math::around(home.0, home.1, a, 3000 + ring * 400)));
        let (x, z) = spots.into_iter().find(|&(x, z)| world.can_place(player, make, x, z).is_ok()).expect("de la place");
        order(world, player, Command::Build { units: crew.clone(), make, x, z, turn: 0, after: false });
        let id = world.buildings.last().unwrap().id;
        for _ in 0..3000 {
            world.step(&[]);
            if world.building(id).unwrap().done() {
                break;
            }
        }
    }
    let b = world.buildings.iter().rfind(|b| b.owner == player && b.make == Make::Market).unwrap();
    assert!(b.done(), "le marché n'avance pas");
    b.id
}

fn caravan(world: &World, market: u32) -> u32 {
    world.units.iter().find(|u| u.market() == Some(market)).expect("une caravane").id
}

fn route(to: Target) -> Option<Route> {
    Some(Route { to, sell: None, buy: None })
}

/// Combien de pas jusqu'à ce que cela arrive.
fn until(world: &mut World, most: u32, mut test: impl FnMut(&World) -> bool) -> u32 {
    for tick in 0..most {
        if test(world) {
            return tick;
        }
        world.step(&[]);
    }
    panic!("rien en {most} pas");
}

#[test]
fn a_market_works_all_by_itself() {
    let mut world = world(Fog::Full);
    let hidden: Vec<(i32, i32)> = world.posts.iter().map(|p| (p.x, p.z)).collect();
    assert!(hidden.iter().any(|&(x, z)| !world.explored(0, x, z)), "tout est déjà connu");
    let people = world.people(0).0;
    let id = market(&mut world, 0);
    assert!(hidden.iter().all(|&(x, z)| world.explored(0, x, z)), "les marchands disent d'où ils viennent");
    let b = world.building(id).unwrap().clone();
    let Some(Route { to: Target::Post(k), sell: None, buy: None }) = b.route else { panic!("{:?}", b.route) };
    let far = |p: &Post| length(p.x - b.x, p.z - b.z);
    assert!(world.posts.iter().all(|p| far(p) >= far(&world.posts[k as usize])), "le plus proche");
    let one = caravan(&world, id);
    assert_eq!((world.caravans(id), world.people(0).0), (1, people), "elle ne compte pas parmi les habitants");
    // Elle part chargée, vend, et revient avec ce que l'on a gagné.
    until(&mut world, 200, |w| w.unit(one).unwrap().task == Task::Trade(id, true));
    let load = world.unit(one).unwrap().load;
    assert!(load.iter().sum::<i32>() > 0 && load[Good::Coin as usize] == 0, "{load:?}");
    let ticks = until(&mut world, 2400, |w| w.events.iter().any(|e| matches!(e, Event::Traded { unit, .. } if *unit == one)));
    println!("un aller : {ticks} pas, pour {} de distance", far(&world.posts[k as usize]));
    let sold = Good::ALL.into_iter().find(|&g| load[g as usize] > 0).unwrap();
    assert!(world.posts[k as usize].rate(sold) < world.posts[k as usize].usual(sold), "ce que l'on vend baisse");
    until(&mut world, 2400, |w| w.stock[0][Good::Coin as usize] > 0);
    assert_eq!(world.stock[0][Good::Coin as usize], world.tales[0].traded);
    // Et repart, tant que l'on a de trop. Les prix, laissés tranquilles, reviennent.
    until(&mut world, 200, |w| w.unit(one).unwrap().task == Task::Trade(id, true));
    order(&mut world, 0, Command::Route { market: id, route: None });
    wait(&mut world, 9000);
    let post = &world.posts[k as usize];
    assert!(Good::ALL.into_iter().all(|g| post.rate(g) == post.usual(g)), "{:?}", post.rates);
    let u = world.unit(one).unwrap();
    assert!(u.load == [0; GOODS] && u.goal.is_none(), "sans route, elle rentre et attend");
}

#[test]
fn one_chooses_what_to_sell_and_to_buy() {
    let mut world = world(Fog::Clear);
    let id = market(&mut world, 0);
    let one = caravan(&world, id);
    for (k, post) in (0..).zip(world.posts.clone()) {
        let (sell, buy) = (Good::ALL.into_iter().find(|&g| post.wants(g)).unwrap(), post.wares().next().unwrap());
        let to = Target::Post(k);
        order(&mut world, 0, Command::Route { market: id, route: Some(Route { to, sell: Some(sell), buy: Some(buy) }) });
        let deal = world.deal(world.building(id).unwrap()).unwrap();
        assert_eq!((deal.sell.unwrap().0, deal.buy.unwrap().0), (sell, buy));
        // Ce qu'il n'achète pas ne se vend pas là : on laisse faire la caravane.
        order(&mut world, 0, Command::Route { market: id, route: Some(Route { to, sell: Some(buy), buy: Some(sell) }) });
        assert_eq!(world.building(id).unwrap().route, route(to));
        // Garder les pièces.
        order(&mut world, 0, Command::Route { market: id, route: Some(Route { to, sell: None, buy: Some(Good::Coin) }) });
        let deal = world.deal(world.building(id).unwrap()).unwrap();
        assert!(deal.buy.is_none() && deal.cost == 0 && deal.gain > 0);
    }
    // Sans rien de trop, elle ne vide pas la réserve : elle attend.
    world.stock[0] =
        stock([(Good::Food, 90), (Good::Wood, 90), (Good::Stone, 90), (Good::Ore, 90), (Good::Tools, 20), (Good::Metal, 20)]);
    until(&mut world, 4800, |w| w.unit(one).unwrap().task == Task::Trade(id, false) && w.unit(one).unwrap().goal.is_none());
    assert!(world.deal(world.building(id).unwrap()).is_none());
    wait(&mut world, 400);
    let u = world.unit(one).unwrap();
    assert_eq!((u.task, u.load), (Task::Trade(id, false), [0; GOODS]));
}

/// Sans consigne, une caravane met de côté la moitié de ce qu'elle gagne jusqu'à pouvoir payer l'époque suivante.
#[test]
fn caravans_save_for_the_next_age() {
    let mut world = world(Fog::Clear);
    let id = market(&mut world, 0);
    world.buildings.iter_mut().find(|b| b.owner == 0 && b.make == Make::Hearth).unwrap().age = 4;
    let trip = |world: &World| world.deal(world.building(id).unwrap()).unwrap();
    // Beaucoup à vendre, et la réserve de tout le reste à sec. On apprend déjà.
    let post = world.posts[0].clone();
    let (sell, buy) = (Good::ALL.into_iter().find(|&g| g != Good::Food && post.wants(g)).unwrap(), post.wares().next().unwrap());
    world.stock[0] = stock([(Good::Food, 300), (Good::Lore, 1)]);
    world.stock[0][sell as usize] = 2000;
    world.stock[0][buy as usize] = 250;
    order(&mut world, 0, Command::Route { market: id, route: route(Target::Post(0)) });
    let thrifty = trip(&world);
    assert!(thrifty.cost * 2 <= thrifty.gain, "{thrifty:?}");
    // Une fois de quoi payer, il achète autant qu'il peut.
    world.stock[0][Good::Coin as usize] = 2000;
    assert!(trip(&world).cost > thrifty.cost);
    // Et une consigne passe avant l'épargne.
    world.stock[0][Good::Coin as usize] = 0;
    let told = Route { to: Target::Post(0), sell: None, buy: Some(buy) };
    order(&mut world, 0, Command::Route { market: id, route: Some(told) });
    assert!(trip(&world).cost > thrifty.cost);
}

/// L'hiver venant, on garde de quoi le passer, et l'on rapporte d'abord à manger.
#[test]
fn caravans_mind_the_winter() {
    let mut world = world(Fog::Clear);
    let id = market(&mut world, 0);
    let someone = world.units.iter().find(|u| u.owner == 0 && u.kind == Kind::Settler).unwrap().clone();
    world.units.extend((0..40).map(|k| Unit { id: 90_000 + k, ..someone.clone() }));
    world.stock[0][Good::Food as usize] = 100_000;
    let (tick, need) = (world.tick, 48 * 12);
    wait(&mut world, FAIR - 400 - tick);
    assert_eq!(world.needs(0, Good::Food), 48 * 6, "une caravane ne mange pas au village");
    let post =
        |sells: bool| (0..).zip(&world.posts).find(|(_, p)| p.sells(Good::Food) == sells).map(|(k, _)| Target::Post(k)).unwrap();
    let (away, near) = (post(false), post(true));
    let mut offer = |to, sell, buy, food| {
        world.stock[0] = stock([
            (Good::Food, food),
            (Good::Wood, 300),
            (Good::Stone, 300),
            (Good::Ore, 300),
            (Good::Tools, 60),
            (Good::Metal, 60),
            (Good::Coin, 500),
        ]);
        order(&mut world, 0, Command::Route { market: id, route: Some(Route { to, sell, buy }) });
        world.deal(world.building(id).unwrap())
    };
    let food = Some(Good::Food);
    assert!(offer(away, food, Some(Good::Coin), need).is_none(), "de quoi passer l'hiver, pas plus");
    assert!(offer(away, food, Some(Good::Coin), need + 100).is_some_and(|d| d.sell.is_some()));
    assert!(offer(near, None, None, need + 100).is_some_and(|d| d.buy.is_some_and(|(g, _)| g == Good::Food)));
}

/// Plus c'est loin, plus la même marchandise rapporte.
#[test]
fn a_long_road_pays_more() {
    let world = world(Fog::Clear);
    let post = &world.posts[0];
    let gains = [10_000, 30_000, 60_000, 90_000].map(|far| post.pays(Good::Tools, 20, far));
    assert!(gains.is_sorted() && gains[3] > gains[0] * 3 / 2, "{gains:?}");
}

#[test]
fn two_caravans_a_market_and_no_more() {
    let mut world = world(Fog::Clear);
    let id = market(&mut world, 0);
    for _ in 0..4 {
        order(&mut world, 0, Command::Train { building: id, kind: Kind::Caravan });
    }
    assert_eq!(world.building(id).unwrap().queue.len(), 1);
    wait(&mut world, 400);
    assert_eq!(world.caravans(id), 2);
    // On l'arrête, on la détourne : elle n'oublie pas sa route.
    let one = caravan(&world, id);
    order(&mut world, 0, Command::Stop { units: vec![one] });
    wait(&mut world, 60);
    assert_eq!((world.unit(one).unwrap().task, world.caravans(id)), (Task::Idle, 2));
    let (x, z) = world.unit(one).map(|u| (u.x + 2000, u.z)).unwrap();
    order(&mut world, 0, Command::Move { units: vec![one], x, z, how: Walk::Go, after: false });
    until(&mut world, 400, |w| matches!(w.unit(one).unwrap().task, Task::Trade(..)));
    // Le marché détruit, elle attend le suivant.
    order(&mut world, 0, Command::Raze { building: id });
    wait(&mut world, 300);
    assert!(world.unit(one).unwrap().goal.is_none());
    let next = market(&mut world, 0);
    wait(&mut world, 10);
    assert_eq!(world.caravans(next), 2, "l'une vient avec le marché, l'autre cherchait une place");
}

#[test]
fn a_looted_caravan_leaves_half_its_load() {
    let mut world = world(Fog::Clear);
    let id = market(&mut world, 0);
    let one = caravan(&world, id);
    until(&mut world, 200, |w| w.unit(one).unwrap().task == Task::Trade(id, true));
    wait(&mut world, 100);
    let (x, z, load) = world.unit(one).map(|u| (u.x, u.z, u.load)).unwrap();
    let thieves: Vec<u32> = world.units.iter().filter(|u| u.owner == 1 && u.kind == Kind::Hunter).map(|u| u.id).collect();
    for u in world.units.iter_mut().filter(|u| thieves.contains(&u.id)) {
        (u.x, u.z, u.goal) = (x, z + 600, None);
    }
    let before = world.stock[1];
    until(&mut world, 800, |w| w.unit(one).is_none());
    let won: Vec<i32> = world.stock[1].iter().zip(&before).map(|(a, b)| a - b).collect();
    // Pendant ce temps, les voleurs ont mangé.
    assert_eq!(won[1..], load.map(|n| n / 2)[1..]);
    assert_eq!((world.caravans(id), world.tales[0].lost), (0, 0));
}

#[test]
fn a_road_between_rivals_needs_both() {
    let mut world = world(Fog::Clear);
    let [a, b] = [0, 1].map(|p| market(&mut world, p));
    order(&mut world, 0, Command::Route { market: a, route: route(Target::Building(b)) });
    assert!(world.events.contains(&Event::Offer { from: a, to: b }));
    let open = |w: &World| w.open(w.building(a).unwrap());
    assert!(!open(&world) && !world.pact(0, 1) && world.offers(world.building(b).unwrap()).count() == 1);
    order(&mut world, 1, Command::Route { market: b, route: route(Target::Building(a)) });
    assert!(open(&world) && world.pact(0, 1) && world.pact(1, 0));
    // Chacun y gagne : des pièces pour l'un, des marchandises pour l'autre.
    let before = world.stock.clone();
    wait(&mut world, 3600);
    for p in 0..2 {
        assert!(world.stock[p][Good::Coin as usize] > before[p][Good::Coin as usize], "{:?}", world.stock);
    }
    // Sans compter ce que l'on a mangé ou brûlé.
    let all = |stock: &[[i32; GOODS]]| stock.iter().flat_map(|s| &s[2..6]).sum::<i32>();
    let carried: i32 = world.units.iter().map(|u| u.load[2..6].iter().sum::<i32>()).sum();
    assert!(all(&world.stock) + carried >= all(&before), "rien ne se perd en route");
    // L'un change d'avis : la route est fermée, et ses caravanes ne sont plus à l'abri.
    order(&mut world, 1, Command::Route { market: b, route: None });
    assert!(!open(&world) && !world.pact(0, 1));
}

/// Chaque joueur a son comptoir, aussi loin que ceux des autres ; aucun ne gêne personne.
#[test]
fn outposts_are_shared_fairly() {
    let mut grounds = Vec::new();
    for size in MapSize::ALL {
        for players in 2..=size.max_players() {
            let count = [3, 5, 8][size as usize];
            for k in 0..30 {
                let map = GameMap::generate(&Setup::new(format!("COMPTOIR{k}"), size, players));
                let t = &map.terrain;
                assert!((count - 1..=count).contains(&map.posts.len()), "{size:?} {players} : {}", map.posts.len());
                let fields: Vec<Vec<i32>> = (0..players).map(|p| t.flow_to(&[map.door(p.into()).unwrap()])).collect();
                let near: Vec<i32> = fields.iter().map(|f| map.posts.iter().map(|&c| f[c]).min().unwrap()).collect();
                let (lo, hi) = (near.iter().min().unwrap(), near.iter().max().unwrap());
                assert!(hi * 100 / lo <= 160, "{size:?} {players} {k} : {near:?}");
                for &c in &map.posts {
                    assert!(map.starts.iter().all(|&s| t.grid.distance(s, c) > 8));
                    assert!(t.grid.within(c, 1).into_iter().all(|j| t.walkable(j) && !t.forest[j]));
                    grounds.push(t.biome[c]);
                }
            }
        }
    }
    for b in Biome::ALL {
        let share = grounds.iter().filter(|g| **g == b).count() * 100 / grounds.len();
        println!("{b:?} : {share} %");
        assert!(share >= 4, "{b:?} : {share} %");
    }
}
