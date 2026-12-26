//! L'aide à la pose : où un bâtiment tient au plus près de la souris, de quel côté il regarde quand on ne le dit pas, et
//! ce qu'il faut savoir de l'endroit. Rien n'est imposé : pas de grille, et la main garde le dernier mot.

use std::f32::consts::TAU;

use bevy::prelude::*;
use sim::grid::HEX;
use sim::land::LANE;
use sim::math::length;
use sim::{Building, Good, Make, No, World};

use crate::game::Play;
use crate::hand::turn_to;

pub type Spot = (i32, i32);

/// Jusqu'où l'aimant cherche une place, et de combien il s'écarte à chaque tour.
const REACH: i32 = 4 * HEX;
const STEP: i32 = 170;
const WAYS: usize = 32;
/// Vérifier que l'on passe encore partout est le seul contrôle qui coûte : on ne l'essaie que quelques fois.
const TRIES: usize = 4;
/// Le sol battu qu'il faut devant une porte pour y voir un sentier.
const PATH: f32 = 300.0;
/// Au-delà, les porteurs perdent leur temps en route.
const FAR: i32 = 9 * HEX;
/// Ce qu'un dépôt a à portée de main.
const NEAR: i32 = 6 * HEX;

fn point((x, z): Spot, way: Vec2, far: i32) -> Spot {
    let by = way * far as f32;
    (x + by.x as i32, z + by.y as i32)
}

fn ways() -> impl Iterator<Item = Vec2> {
    (0..WAYS).map(|a| Vec2::from_angle(a as f32 / WAYS as f32 * TAU))
}

fn away(a: Spot, b: Spot) -> i32 {
    length(a.0 - b.0, a.1 - b.1)
}

/// La place la plus proche de la souris où ce bâtiment tient, ou ce qui en empêche. `was` est celle de l'instant
/// d'avant : entre deux places qui se valent, on ne saute pas de l'une à l'autre.
pub fn settle(play: &Play, make: Make, at: Spot, was: Option<Spot>) -> (Spot, Option<No>) {
    let (world, me) = (&play.world, play.me);
    let fits = |(x, z): Spot| world.fits(me, make, x, z);
    // Un barrage va de lui-même en travers du gué le plus proche.
    if make == Make::Dam {
        let ford = world.weir(at.0, at.1).map(|(x, z, _)| (x, z)).filter(|p| world.explored(me, p.0, p.1));
        return ford.map_or_else(|| (at, fits(at).err()), |ford| (ford, fits(ford).err()));
    }
    let stands = |(x, z): Spot| world.stands(me, make, x, z).is_ok();
    let no = match fits(at) {
        Ok(()) => return (at, None),
        // Là où l'on n'est jamais allé, on ne devine rien.
        Err(no @ (No::Unknown | No::Needs(_))) => return (at, Some(no)),
        Err(no) => no,
    };
    let slid = slide(play.buildings(), make, at).filter(|&p| away(p, at) < REACH && stands(p));
    if let Some(spot) = slid.filter(|&p| fits(p).is_ok()) {
        return (spot, None);
    }
    let mut tries = usize::from(slid.is_some());
    for ring in 1..=REACH / STEP {
        let mut spots: Vec<Spot> = ways().map(|way| point(at, way, ring * STEP)).filter(|&p| stands(p)).collect();
        spots.sort_by_key(|&p| was.map_or(0, |was| away(p, was)));
        for spot in spots.into_iter().take(2) {
            if fits(spot).is_ok() {
                let spot = closer(at, spot, stands);
                return (spot, None);
            }
            tries += 1;
            if tries >= TRIES {
                return (at, Some(no));
            }
        }
    }
    (at, Some(no))
}

/// Pousse hors de l'emprise des voisins : la souris passe sur une hutte, et le bâtiment glisse le long de son mur.
fn slide<'a>(near: impl Iterator<Item = &'a Building>, make: Make, at: Spot) -> Option<Spot> {
    let far = |b: &Building| make.plan().radius + b.make.plan().radius + LANE;
    let near: Vec<(Vec2, f32)> = near
        .filter(|b| away((b.x, b.z), at) < far(b) + REACH)
        .map(|b| (vec2(b.x as f32, b.z as f32), far(b) as f32 + 3.0))
        .collect();
    let mut p = vec2(at.0 as f32, at.1 as f32);
    for _ in 0..16 {
        let deep = near.iter().map(|(b, far)| (far - p.distance(*b), *b));
        let (deep, b) = deep.max_by(|a, b| a.0.total_cmp(&b.0)).filter(|(deep, _)| *deep > 0.0)?;
        p += (p - b).normalize_or(Vec2::Y) * (deep + 1.0);
        if near.iter().all(|(b, far)| p.distance(*b) >= *far) {
            return Some((p.x.round() as i32, p.y.round() as i32));
        }
    }
    None
}

/// Entre la souris et la place trouvée, le point le plus près de la souris qui convient encore.
fn closer(at: Spot, found: Spot, stands: impl Fn(Spot) -> bool) -> Spot {
    let (mut bad, mut good) = (at, found);
    while away(bad, good) > 12 {
        let middle = ((bad.0 + good.0) / 2, (bad.1 + good.1) / 2);
        *(if stands(middle) { &mut good } else { &mut bad }) = middle;
    }
    good
}

/// De quel côté mettre la façade : un dépôt regarde ce que l'on récolte, une tour regarde au loin, et les autres le
/// sentier qui passe devant, sinon le foyer. Sans rien de tout cela, la personne qui joue.
pub fn outlook(play: &Play, make: Make, at: Spot) -> u8 {
    let world = &play.world;
    if make == Make::Dam {
        return world.weir(at.0, at.1).map_or(0, |(.., turn)| turn);
    }
    let hearth = nearest(play, at, |b| b.make == Make::Hearth);
    let home = hearth.map(|b| vec2((b.x - at.0) as f32, (b.z - at.1) as f32));
    let way = match make {
        Make::Store => harvest(play, at).or(home),
        Make::Tower => home.map(|way| -way),
        _ => path(world, make, at).or(home),
    };
    turn_to(way.filter(|way| way.length() > 0.01).unwrap_or(Vec2::Y))
}

fn nearest(play: &Play, at: Spot, test: impl Fn(&Building) -> bool) -> Option<&Building> {
    let mine = play.world.buildings.iter().filter(|b| b.owner == play.me && test(b));
    mine.min_by_key(|b| (away((b.x, b.z), at), b.id))
}

/// Vers le sol le plus battu devant ses murs.
fn path(world: &World, make: Make, at: Spot) -> Option<Vec2> {
    let r = make.plan().radius;
    let worn = |way: Vec2| [250, 750, 1250].map(|far| point(at, way, r + far)).map(|(x, z)| world.trails.at(x, z) as f32);
    let all: Vec<(Vec2, f32)> = ways().map(|way| (way, worn(way).iter().sum())).collect();
    // Tout un quart de tour pèse ensemble : la façade regarde le sentier bien en face, et tourne sans à-coups quand on le longe.
    let beside = |k: usize| all.iter().cycle().skip(k + WAYS - WAYS / 8).take(WAYS / 4 + 1);
    let best = (0..WAYS).max_by(|&a, &b| {
        let sum = |k: usize| beside(k).map(|(_, n)| n).sum::<f32>();
        sum(a).total_cmp(&sum(b))
    })?;
    (all[best].1 > PATH).then(|| beside(best).map(|(way, n)| *way * *n).sum())
}

/// Les cases où l'on trouve de quoi récolter autour d'ici, parmi celles que l'on connaît.
fn around(play: &Play, at: Spot) -> impl Iterator<Item = (usize, Good, Spot)> {
    let (world, land, age) = (&play.world, &play.world.land, play.world.age(play.me));
    let cells = land.cell(at.0, at.1).map_or(vec![], |cell| land.grid().within(cell, 5));
    // Ce qui attend son époque, ou l'a passée, n'attire personne.
    let good = move |c: usize| world.yields(play.me, c).filter(|g| g.current(age));
    let known = cells.into_iter().filter_map(move |c| Some((c, good(c)?, land.grid().center(c))));
    known.filter(move |(.., p)| away(*p, at) < NEAR && play.knows(p.0, p.1))
}

/// Vers le gros de la récolte, le plus proche comptant le plus.
fn harvest(play: &Play, at: Spot) -> Option<Vec2> {
    let pull = |(_, _, p): (usize, Good, Spot)| {
        let way = vec2((p.0 - at.0) as f32, (p.1 - at.1) as f32) / HEX as f32;
        way / way.length_squared().max(1.0)
    };
    let sum: Vec2 = around(play, at).map(pull).sum();
    (sum.length() > 0.3).then_some(sum)
}

/// Ce qu'un dépôt aurait à portée ici, arrondi, dans l'ordre des matières.
pub fn within_reach(play: &Play, at: Spot) -> Vec<(Good, i32)> {
    let mut all = [0; Good::ALL.len()];
    around(play, at).for_each(|(c, good, _)| all[good as usize] += i32::from(play.world.land.left[c]));
    Good::ALL.into_iter().map(|g| (g, all[g as usize] / 50 * 50)).filter(|(_, n)| *n > 0).collect()
}

/// Le dépôt où les gens de cet atelier porteraient leur travail, et s'il est trop loin.
pub fn haul(play: &Play, make: Make, at: Spot) -> Option<(&Building, bool)> {
    let depot = nearest(play, at, |b| b.make.depot() && b.done()).filter(|_| make.works())?;
    Some((depot, away((depot.x, depot.z), at) > FAR))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hand::facing;
    use sim::{Command, GameMap, MapSize, Order, Setup};
    use std::sync::Arc;

    fn play() -> Play {
        let setup = Setup::new("POSE", MapSize::Small, 2);
        let mut play = Play::new(Arc::new(GameMap::generate(&setup)), 0, false);
        play.world.stock[0] = [5000; Good::ALL.len()];
        play
    }

    fn hearth(play: &Play) -> Spot {
        nearest(play, (0, 0), |b| b.make == Make::Hearth).map(|b| (b.x, b.z)).unwrap()
    }

    fn front(play: &Play, make: Make, at: Spot) -> Vec2 {
        let angle = facing(outlook(play, make, at));
        vec2(angle.sin(), angle.cos())
    }

    #[test]
    fn a_free_spot_is_left_alone() {
        let play = play();
        let (x, z) = hearth(&play);
        let free = (0..24).map(|a| sim::math::around(x, z, a, 3000)).filter(|p| play.world.fits(0, Make::Hut, p.0, p.1).is_ok());
        let free: Vec<Spot> = free.collect();
        assert!(!free.is_empty());
        assert!(free.into_iter().all(|p| settle(&play, Make::Hut, p, None) == (p, None)));
    }

    #[test]
    fn over_a_neighbour_it_slides_along_the_wall() {
        let play = play();
        let (x, z) = hearth(&play);
        let gap = Make::Hut.plan().radius + Make::Hearth.plan().radius + LANE;
        let mut last: Option<Spot> = None;
        let mut slid = 0;
        for a in 0..240 {
            let way = Vec2::from_angle(a as f32 / 240.0 * TAU);
            let aim = point((x, z), way, 900);
            let (spot, no) = settle(&play, Make::Hut, aim, last);
            assert_eq!(no, None, "{a}");
            assert!(away(spot, aim) < REACH);
            if (away(spot, (x, z)) - gap).abs() < 10 {
                slid += 1;
                // Un pas de souris, un pas de bâtiment.
                assert!(last.is_none_or(|l| away(l, spot) < 200 || away(l, (x, z)) > gap + 10), "{a}");
            }
            last = Some(spot);
        }
        assert!(slid > 160, "{slid} sur 240 au pied du mur");
    }

    #[test]
    fn the_front_finds_its_side_alone() {
        let mut play = play();
        let (x, z) = hearth(&play);
        let at = (x + 4000, z);
        assert!(front(&play, Make::Hut, at).distance(vec2(-1.0, 0.0)) < 0.05, "vers le foyer");
        assert!(front(&play, Make::Tower, at).distance(vec2(1.0, 0.0)) < 0.05, "vers le large");
        // Un sentier passe devant : c'est lui que regarde la porte.
        for _ in 0..200 {
            for k in -30..30 {
                play.world.trails.tread(at.0 + k * 100, at.1 + 1700);
            }
        }
        assert!(front(&play, Make::Hut, at).distance(vec2(0.0, 1.0)) < 0.3, "{}", front(&play, Make::Hut, at));
    }

    #[test]
    fn a_store_looks_at_the_harvest_and_a_field_at_the_way_home() {
        let mut play = play();
        let (x, z) = hearth(&play);
        let grid = play.world.land.grid();
        let wood = (0..grid.len()).filter(|&c| play.world.land.good(c) == Some(Good::Wood)).map(|c| grid.center(c));
        let wood = wood.filter(|p| play.knows(p.0, p.1)).min_by_key(|&p| away(p, (x, z))).expect("un bois en vue");
        assert!(within_reach(&play, wood).iter().any(|(g, n)| *g == Good::Wood && *n >= 50));
        let make = Make::Store;
        let ((sx, sz), no) = settle(&play, make, wood, None);
        assert_eq!(no, None);
        order(&mut play, Command::Build { units: vec![1], make, x: sx, z: sz, turn: 0, after: false });
        // Le dépôt n'est qu'un chantier : on porte encore au foyer.
        let (depot, far) = haul(&play, Make::Field, (x + 3000, z)).unwrap();
        assert_eq!((depot.make, far), (Make::Hearth, false));
        assert!(haul(&play, Make::Field, (x + 12 * HEX, z)).unwrap().1);
        assert!(haul(&play, Make::Hut, (x, z)).is_none());
    }

    fn order(play: &mut Play, command: Command) {
        play.world.step(&[Order { player: 0, command }]);
    }
}
