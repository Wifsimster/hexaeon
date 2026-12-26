//! Les vestiges : le souvenir des villages d'autrefois, gardé d'une partie à l'autre, et ce que l'on en retrouve sur l'île.
//!
//! La simulation pose les ruines et compte ce que l'on y fouille ; ici, on les montre, et l'on se souvient.

use std::path::Path;
use std::sync::Arc;

use bevy::prelude::*;
use sim::grid::HEX;
use sim::relic::STONES;
use sim::trails::{BEFORE, MESH};
use sim::{Biome, GameMap, Good, Make, MapSize, Relic, Ruin, Stone};

use crate::eye::{Eye, Posed};
use crate::game::{Isle, Play, Session};
use crate::guide::teaches;
use crate::hand::Hand;
use crate::look::Paints;
use crate::look::library::{Library, Model, SIZE, piece};
use crate::look::ruin::{Wreck, slab, wreck};
use crate::look::studio::{Shot, Studio};
use crate::relief::{dice, place, smooth, value};
use crate::settings;
use crate::temper::christen;
use crate::text::{Lang, T};
use crate::town::{radius, shape, stand, tall};
use crate::ui::*;

/// Ce que l'on garde de ses villages, du plus récent au plus ancien, et combien.
const FILE: &str = "vestiges.json";
const KEPT: usize = 6;
/// Au-delà, les ruines sont dessinées plus simplement.
const DETAIL: f32 = 30.0;
/// La hauteur de ce qui reste, pour le désigner.
pub const TALL: f32 = 0.9;
const WHITE: u32 = 0xff_ffff;
/// Un pas le long d'une ancienne rue, et de combien elle s'écarte de la ligne droite.
const STRIDE: f32 = 0.52;
const BEND: f32 = 0.5;

// ------------------------------------------------------------ d'une partie à l'autre

fn read(file: &Path) -> Vec<Relic> {
    let text = std::fs::read(file).unwrap_or_default();
    // Un souvenir abîmé n'efface pas les autres.
    let all: Vec<serde_json::Value> = serde_json::from_slice(&text).unwrap_or_default();
    all.into_iter().filter_map(|one| serde_json::from_value(one).ok()).filter(Relic::valid).take(KEPT).collect()
}

/// Range ce village devant les autres. D'une même île, on ne se souvient que du dernier.
fn remember(file: &Path, new: Relic) {
    let mut all = read(file);
    all.retain(|old| old.seed != new.seed);
    all.insert(0, new);
    all.truncate(KEPT);
    let done = serde_json::to_vec(&all).map_err(Into::into).and_then(|text| settings::write(file, &text));
    if let Err(e) = done {
        warn!("{} : {e}", file.display());
    }
}

fn past() -> Vec<Relic> {
    settings::file(FILE).map(|file| read(&file)).unwrap_or_default()
}

/// Le village que l'on apporte chez les autres : le dernier.
pub fn last() -> Option<Relic> {
    past().into_iter().next()
}

/// La même île, avec les villages d'autrefois que l'on y retrouvera.
pub fn bring(map: Arc<GameMap>) -> Arc<GameMap> {
    laden(map, past())
}

fn laden(map: Arc<GameMap>, mut relics: Vec<Relic>) -> Arc<GameMap> {
    let setup = &map.setup;
    // L'école montre une chose à la fois.
    if teaches(setup) {
        return map;
    }
    relics.truncate(match setup.size {
        MapSize::Small => 1,
        MapSize::Medium => 2,
        MapSize::Large => 3,
    });
    if relics.is_empty() {
        relics.push(Relic::lost(&setup.seed, 0));
    }
    let setup = sim::Setup { relics, ..setup.clone() };
    Arc::new(GameMap { setup, ..GameMap::clone(&map) })
}

/// Un village dont l'histoire est finie laissera des ruines ailleurs.
fn keep(mut session: ResMut<Session>, mut told: Local<u64>) {
    let session = session.bypass_change_detection();
    let mut all: Vec<Relic> = session.left.take().into_iter().collect();
    if let Some(play) = session.play.as_ref().filter(|p| p.film.is_none() && p.over() && p.game != *told) {
        *told = play.game;
        all.extend(play.legacy());
    }
    if let Some(file) = settings::file(FILE) {
        all.into_iter().for_each(|new| remember(&file, new));
    }
}

// ------------------------------------------------------------ sur l'île

/// Les ruines que l'on connaît.
pub fn ruins(play: &Play) -> impl Iterator<Item = (u32, &Ruin)> {
    (0..).zip(&play.world.ruins).filter(|(_, r)| play.knows(r.x, r.z))
}

/// Ce que l'on en connaît, mur par mur : le numéro de chacun, qu'aucun bâtiment n'aura.
pub fn stones(play: &Play) -> impl Iterator<Item = (u32, u32, &Stone)> {
    let all = (0..).zip(&play.world.ruins).flat_map(|(k, r)| (0..).zip(&r.stones).map(move |(n, s)| (k, n, s)));
    all.filter(|(.., s)| play.knows(s.x, s.z)).map(|(k, n, s)| (u32::MAX / 2 + k * STONES as u32 + n, k, s))
}

/// Le souvenir dont viennent ces ruines.
fn relic(play: &Play, ruin: u32) -> Option<&Relic> {
    play.world.map.setup.relics.get(play.world.ruins.get(ruin as usize)?.relic as usize)
}

/// Le mur que fouille cette unité.
pub fn wall(play: &Play, ruin: u32, unit: u32) -> Option<Vec2> {
    let site = play.world.ruins.get(ruin as usize)?;
    let s = &site.stones[site.wall(unit)];
    Some(place(&play.world.map, s.x, s.z))
}

/// Un mur, tel qu'on le voit de près et de loin.
#[derive(Component)]
struct Wall {
    id: u32,
    light: bool,
    looks: [Option<Handle<Mesh>>; 2],
}

/// Ce que l'on a sorti de terre, au pied d'un mur.
#[derive(Component)]
struct Heap(u32);

/// Ce mur, en ruines. Le foyer garde les totems de son peuple.
fn crumbled(library: &Library, s: &Stone, relic: &Relic, id: u32, light: bool) -> Model {
    let name = shape(s.make, s.ground, s.age, id % 3 * u32::from(s.make == Make::Hut));
    let far = if light { "~" } else { "" };
    let left = match s.make {
        Make::Wonder => (0.34, 0.86),
        Make::Tower => (0.3, 0.72),
        _ => (0.2, 0.68),
    };
    let totems = if s.make == Make::Hearth { &relic.creeds[..relic.creeds.len().min(4)] } else { &[] };
    let (high, wide) = (tall(s.make, s.ground, s.age) / SIZE, radius(s.make) / SIZE);
    let seed = (dice(id ^ s.x.unsigned_abs().wrapping_mul(31) ^ s.z.unsigned_abs()) * 1e6) as u32;
    wreck(library, &Wreck { shape: &format!("{name}{far}"), ground: s.ground, high, wide, left, seed, light, totems })
}

/// Celles d'un peuple oublié, pour le studio.
pub fn sample(library: &Library) -> Model {
    let (shape, high, wide) =
        (shape(Make::Hearth, Biome::Meadow, 1, 0), tall(Make::Hearth, Biome::Meadow, 1), radius(Make::Hearth));
    let one = Wreck {
        shape: &shape,
        ground: Biome::Meadow,
        high: high / SIZE,
        wide: wide / SIZE,
        left: (0.24, 0.8),
        seed: 5,
        light: false,
        totems: &[],
    };
    wreck(library, &one)
}

#[allow(clippy::too_many_arguments)]
fn raise(
    mut commands: Commands,
    session: Res<Session>,
    (isle, eye, paints): (Res<Isle>, Res<Eye>, Res<Paints>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut walls: Query<(Entity, &mut Wall, &mut Mesh3d)>,
    heaps: Query<(Entity, &Heap)>,
    mut game: Local<u32>,
) {
    if session.turned(&mut game) {
        walls.iter().map(|w| w.0).chain(heaps.iter().map(|h| h.0)).for_each(|e| commands.entity(e).despawn());
        return;
    }
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let light = eye.far > DETAIL;
    let mut known = Vec::new();
    // Un mur demande quelques millisecondes : un seul par image, et l'on ne sent rien.
    let mut busy = false;
    for (_, mut wall, mut shown) in &mut walls {
        known.push(wall.id);
        if wall.light == light {
            continue;
        }
        let side = usize::from(light);
        if wall.looks[side].is_none() && !busy {
            busy = true;
            let one = stones(play).find(|(id, ..)| *id == wall.id).and_then(|(id, k, s)| Some((id, s, relic(play, k)?)));
            wall.looks[side] = one.map(|(id, s, relic)| meshes.add(crumbled(&library, s, relic, id, light).mesh()));
        }
        if let Some(look) = wall.looks[side].clone() {
            (shown.0, wall.light) = (look, light);
        }
    }
    let new = stones(play).filter(|(id, ..)| !known.contains(id) && !busy).find_map(|(id, k, s)| Some((id, s, relic(play, k)?)));
    if let Some((id, s, relic)) = new {
        let look = meshes.add(crumbled(&library, s, relic, id, light).mesh());
        let mut looks = [None, None];
        looks[usize::from(light)] = Some(look.clone());
        // La terre a bougé dessous.
        let lean = |k: u32| (dice(id ^ (k * 977)) - 0.5) * 0.09;
        let mut at = stand(relief, play, (s.x, s.z), s.turn);
        at.rotation = Quat::from_rotation_z(lean(1)) * Quat::from_rotation_x(lean(2)) * at.rotation;
        at.translation.y -= 0.06;
        commands.spawn((Wall { id, light, looks }, piece(&paints, look, WHITE, WHITE), at));
    }
    // Plus on fouille, plus les tas montent : un par mur, l'un après l'autre.
    for (k, ruin) in ruins(play) {
        let Some(whole) = relic(play, k).map(Relic::hoard) else { continue };
        let done = (whole - ruin.left) * ruin.stones.len() as i32 / whole.max(1);
        for (n, s) in (0..).zip(&ruin.stones).take(done as usize) {
            let id = k * STONES as u32 + n;
            if heaps.iter().any(|(_, h)| h.0 == id) {
                continue;
            }
            let a = dice(id * 3 + 1) * std::f32::consts::TAU;
            let p = place(&play.world.map, s.x, s.z) + Vec2::from_angle(a) * (radius(s.make) + 0.28);
            let at = Transform::from_xyz(p.x, relief.floor(p) - 0.03, p.y)
                .with_rotation(Quat::from_rotation_y(a * 3.0))
                .with_scale(Vec3::splat(SIZE * 0.95));
            let mesh = library.mesh(&format!("stonepile{}", id % 3), &mut meshes);
            commands.spawn((Heap(id), piece(&paints, mesh, WHITE, WHITE), at));
        }
    }
}

/// Les anciennes rues : du foyer à chacun des autres murs, et l'époque où elles servaient.
fn streets(play: &Play) -> Vec<(Vec<Vec2>, u8)> {
    let map = &play.world.map;
    let mut all = Vec::new();
    for (k, ruin) in (0..).zip(&play.world.ruins) {
        let age = relic(play, k).map_or(0, |r| r.age);
        let from = place(map, ruin.x, ruin.z);
        for (n, s) in (0..).zip(&ruin.stones).skip(1) {
            let to = place(map, s.x, s.z);
            let (way, long) = ((to - from).normalize_or_zero(), to.distance(from));
            let bend = way.perp() * (dice(k * 50 + n) - 0.5) * 2.0 * BEND;
            let steps = (long / STRIDE) as u32;
            let point = |i: u32| {
                let t = i as f32 / steps as f32;
                from.lerp(to, t) + bend * (t * std::f32::consts::PI).sin()
            };
            let clear = |p: &Vec2| ruin.stones.iter().all(|s| place(map, s.x, s.z).distance(*p) > radius(s.make) - 0.1);
            all.push(((1..steps).map(point).filter(clear).collect(), age));
        }
    }
    all
}

/// Les pavés que l'herbe n'a pas encore recouverts. L'âge de pierre n'en avait pas.
pub fn slabs(play: &Play) -> impl Iterator<Item = (Vec2, bool, u32)> {
    let paved = streets(play).into_iter().filter(|(_, age)| *age > 0);
    paved.enumerate().flat_map(|(k, (path, age))| {
        path.into_iter().enumerate().filter_map(move |(i, p)| {
            let seed = (k * 64 + i) as u32;
            let aside = vec2(dice(seed * 3) - 0.5, dice(seed * 3 + 1) - 0.5) * 0.24;
            (dice(seed * 3 + 2) < 0.62).then_some((p + aside, age > 3, seed))
        })
    })
}

/// Une dalle, gardée sous son nom : il n'y en a que quelques formes.
pub fn paving(library: &mut Library, meshes: &mut Assets<Mesh>, seed: u32, paved: bool) -> Handle<Mesh> {
    let form = seed % 4;
    library.built(&format!("slab{form}{paved}"), meshes, |_| slab(form, paved))
}

/// Ce qui reste des pas d'autrefois, par maille de sol : autour des murs, et le long des rues.
pub fn worn(play: &Play) -> Vec<u8> {
    let (world, w) = (&play.world, play.world.trails.w);
    let mut all = vec![0u8; w * world.trails.h];
    let unit = MESH as f32 / HEX as f32;
    let first = place(&world.map, -BEFORE, -BEFORE);
    let mut press = |p: Vec2, r: f32, much: f32| {
        let at = (p - first) / unit - 0.5;
        let reach = (r / unit).ceil();
        let (low, high) = ((at - reach).max(Vec2::ZERO).as_ivec2(), (at + reach + 1.0).as_ivec2());
        for (i, j) in (low.y..=high.y).flat_map(|j| (low.x..=high.x).map(move |i| (i, j))) {
            if i as usize >= w || j as usize >= world.trails.h {
                continue;
            }
            let away = vec2(i as f32, j as f32).distance(at) * unit;
            let rough = 0.45 + 0.75 * value(vec2(i as f32, j as f32) * unit * 1.7, 77);
            let v = (smooth(r, r * 0.35, away) * much * rough * 255.0).min(255.0) as u8;
            let old = &mut all[j as usize * w + i as usize];
            *old = (*old).max(v);
        }
    };
    for (path, _) in streets(play) {
        path.iter().for_each(|p| press(*p, 0.62, 0.42));
    }
    for s in world.ruins.iter().flat_map(|r| &r.stones) {
        press(place(&world.map, s.x, s.z), radius(s.make) + 0.35, 0.7);
    }
    all
}

/// Le foyer d'autrefois est-il à portée de pas ? Pour ne pas y faire tomber d'arbre : ils n'y étaient déjà plus.
pub fn covers(play: &Play, p: Vec2) -> bool {
    let under = |s: &Stone| place(&play.world.map, s.x, s.z).distance(p) < radius(s.make) + 0.45;
    play.world.ruins.iter().flat_map(|r| &r.stones).any(under)
}

// ------------------------------------------------------------ ce que l'on en dit

/// Le nom de ces ruines : celui de l'île où l'on vivait, si quelqu'un s'en souvient.
pub fn title(play: &Play, ruin: u32, lang: Lang) -> String {
    match relic(play, ruin).filter(|r| !r.seed.is_empty()) {
        Some(relic) => lang.with(T::RuinsOf, christen(&relic.seed)),
        None => lang.get(T::Relics).into(),
    }
}

/// Qui vivait là, et ce qu'il en est advenu.
fn whose((session, play): (&Session, &Play), ruin: u32, lang: Lang) -> String {
    let Some(relic) = relic(play, ruin).filter(|r| !r.seed.is_empty()) else { return lang.get(T::RuinsLost).into() };
    let who = play.world.ruins[ruin as usize].relic as u8;
    if play.shared() && who != play.me {
        return lang.with(T::RuinsTheirs, session.name(who, lang));
    }
    lang.get(if relic.won { T::RuinsWon } else { T::RuinsFell }).into()
}

/// Sous leur nom : qui vivait là, à quelle époque, ses traditions, et le savoir qui y dort encore.
pub fn board(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, at: (&Session, &Play), ruin: u32) {
    let (_, play) = at;
    let Some((site, relic)) = play.world.ruins.get(ruin as usize).zip(relic(play, ruin)) else { return };
    p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.text(&whose(at, ruin, lang), 16.0, INK));
        p.spawn(look.text(lang.get(T::AGES[usize::from(relic.age)]), 15.0, SOFT));
    });
    if site.left == 0 {
        p.spawn(look.text(lang.get(T::RuinsDone), 15.0, SOFT));
        return;
    }
    p.spawn((row(6.0), Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.text(lang.get(T::LeftHere), 16.0, SOFT));
        p.spawn(studio.good(Good::Lore, 26.0));
        p.spawn((crate::hud::Live::Left, look.strong("", 16.0, INK)));
        for creed in relic.creeds.iter().take(4) {
            p.spawn(studio.photo(Shot::Creed(*creed), 0, 30.0, 1.0));
        }
    });
    p.spawn(look.text(lang.get(T::RuinsHint), 15.0, SOFT));
}

pub struct RelicsPlugin;

impl Plugin for RelicsPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, raise.after(Hand).after(Posed)).add_systems(Last, keep);
    }
}

#[cfg(test)]
mod tests {
    use sim::Setup;

    use super::*;

    fn village(seed: &str, age: u8) -> Relic {
        Relic { seed: seed.into(), age, ..Relic::lost("ILE1", 0) }
    }

    #[test]
    fn the_last_villages_are_remembered() {
        let file = std::env::temp_dir().join(format!("hexaeon-vestiges-{}.json", std::process::id()));
        assert!(read(&file).is_empty());
        for k in 0..KEPT + 2 {
            remember(&file, village(&format!("ILE{k}"), 1));
        }
        // La même île, plus tard : on ne garde que ce qu'elle est devenue.
        remember(&file, village("ILE5", 4));
        let all = read(&file);
        let seeds: Vec<&str> = all.iter().map(|r| r.seed.as_str()).collect();
        assert_eq!((seeds, all[0].age), (vec!["ILE5", "ILE7", "ILE6", "ILE4", "ILE3", "ILE2"], 4));

        // Un souvenir de travers ne coûte que lui.
        let mut raw: Vec<serde_json::Value> = serde_json::from_slice(&std::fs::read(&file).unwrap()).unwrap();
        raw[1]["age"] = 99.into();
        raw[2]["stones"] = "rien".into();
        std::fs::write(&file, serde_json::to_vec(&raw).unwrap()).unwrap();
        assert_eq!(read(&file).len(), KEPT - 2);
        std::fs::remove_file(&file).unwrap();
    }

    #[test]
    fn a_bigger_island_holds_more_of_the_past() {
        let past: Vec<Relic> = (0..5).map(|k| village(&format!("ILE{k}"), 2)).collect();
        for (size, count) in [(MapSize::Small, 1), (MapSize::Medium, 2), (MapSize::Large, 3)] {
            let map = Arc::new(GameMap::generate(&Setup::new("NEUVE", size, 2)));
            assert_eq!(laden(map.clone(), past.clone()).setup.relics, past[..count]);
            // Qui n'a encore rien vécu trouve un peuple oublié.
            let first = laden(map, Vec::new()).setup.relics.clone();
            assert!(first.len() == 1 && first[0].seed.is_empty() && first[0].valid());
        }
        let school = Arc::new(GameMap::generate(&crate::guide::school()));
        assert!(laden(school, past).setup.relics.is_empty());
    }
}
