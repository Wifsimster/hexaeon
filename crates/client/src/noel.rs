//! Noël. Du premier décembre au six janvier, l'île se met en fête d'elle-même : un sapin près de chaque foyer, des guirlandes
//! d'un toit à l'autre, des bonnets sur la tête des colons, un peu de neige, et un traîneau qui passe.
//!
//! La partie n'en sait rien : tout cela n'existe qu'à l'écran, et chacun le règle chez soi. Les modèles sont ceux de
//! `tools/models/noel.ts`.

use std::collections::BTreeMap;
use std::f32::consts::TAU;
use std::time::{SystemTime, UNIX_EPOCH};

use bevy::prelude::*;
use sim::terrain::Water;
use sim::{Building, GameMap, Make};

use crate::beasts::{Beast, Gait, beast, bridle};
use crate::eye::{Eye, Posed, half};
use crate::folk::rein;
use crate::game::{Isle, Play, Session};
use crate::hand::Hand;
use crate::look::Paints;
use crate::look::lamps::Lamps;
use crate::look::library::{Library, Model, SIZE, piece};
use crate::palette::TEAMS;
use crate::relief::{Relief, dice, place, seed_at, unplace};
use crate::settings::{Festive, Settings};
use crate::sound::{Noise, Sound};
use crate::text::T;
use crate::town::{radius, tall};

const WHITE: u32 = 0xff_ffff;
/// Au-delà, tout est dessiné plus simplement.
const DETAIL: f32 = 17.0;

// ------------------------------------------------------------- le calendrier

/// Est-on en fête, et l'année nouvelle approche-t-elle ?
#[derive(Resource, Default, Clone, Copy, PartialEq, Debug)]
pub struct Noel {
    pub on: bool,
    late: bool,
}

impl Noel {
    fn at((month, day): (u32, u32), festive: Festive) -> Self {
        let on = match festive {
            Festive::Auto => month == 12 || (month, day) <= (1, 6),
            Festive::Always => true,
            Festive::Never => false,
        };
        Self { on, late: month == 1 || month == 12 && day > 26 }
    }

    /// Ce que l'on se souhaite.
    pub fn wish(self) -> Option<T> {
        self.on.then_some(if self.late { T::HappyNewYear } else { T::MerryChristmas })
    }
}

/// Le mois et le jour, tant de secondes après le début de 1970.
fn date(seconds: u64) -> (u32, u32) {
    // L'année commence en mars : le 29 février tombe à la fin, et ne gêne plus personne.
    let days = seconds / 86_400 + 719_468;
    let day = days % 146_097;
    let year = (day - day / 1460 + day / 36_524 - day / 146_096) / 365;
    let day = day - (365 * year + year / 4 - year / 100);
    let month = (5 * day + 2) / 153;
    let first = (153 * month + 2) / 5;
    ((if month < 10 { month + 3 } else { month - 9 }) as u32, (day - first + 1) as u32)
}

fn keep(settings: Res<Settings>, mut noel: ResMut<Noel>) {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |t| t.as_secs());
    noel.set_if_neq(Noel::at(date(now), settings.festive));
}

// ------------------------------------------------- le sapin et le bonhomme

/// Du milieu d'un sapin à ses cadeaux, et ce qu'il lui faut autour.
const SKIRT: f32 = 0.85;
const ROOM: f32 = 1.05;

/// Où l'on a planté le sapin de chaque foyer, et où l'on a fait son bonhomme de neige. Rien ne bouge tant que rien ne gêne.
#[derive(Resource, Default)]
struct Spots {
    game: u32,
    all: BTreeMap<u32, [Option<Vec2>; 2]>,
    /// Combien il y avait de bâtiments quand on a cherché en vain.
    tried: usize,
}

/// Ce qui est posé là, et depuis quand : il grandit en arrivant.
#[derive(Component)]
struct Decor {
    hearth: u32,
    at: Vec2,
    model: String,
    owner: u8,
    age: f32,
}

/// Le sol est-il plat, à cette distance à la ronde ?
fn flat(relief: &Relief, at: Vec2, far: f32) -> bool {
    let floors = (0..8).map(|k| relief.floor(at + Vec2::from_angle(k as f32 / 8.0 * TAU) * far));
    let (low, high) = floors.fold((f32::MAX, f32::MIN), |(a, b), y| (a.min(y), b.max(y)));
    high - low < 0.22
}

fn clear(play: &Play, at: Vec2, room: f32) -> bool {
    let near = |b: &Building| place(&play.world.map, b.x, b.z).distance(at) < radius(b.make) + room;
    !play.buildings().any(near)
}

/// Le meilleur endroit autour d'ici : devant, et le plus près possible.
fn best(from: Vec2, rings: &[f32], fits: impl Fn(Vec2) -> bool) -> Option<Vec2> {
    let all = rings.iter().flat_map(|far| (0..16).map(move |k| (*far, (k as f32 - 7.5) / 16.0 * TAU)));
    let mut all: Vec<(f32, Vec2)> = all
        .map(|(far, a)| {
            // L'œil est au sud : un peu de côté, le sapin ne cache pas le foyer.
            let side = (a.abs() - 1.05).abs() + if a < 0.0 { 0.2 } else { 0.0 };
            (far + side * 0.55, from + vec2(a.sin(), a.cos()) * far)
        })
        .collect();
    all.sort_by(|a, b| a.0.total_cmp(&b.0));
    all.into_iter().map(|(_, p)| p).find(|p| fits(*p))
}

impl Spots {
    fn find(&mut self, play: &Play, relief: &Relief) {
        let map = &play.world.map;
        let hearths: Vec<&Building> = play.buildings().filter(|b| b.make == Make::Hearth && b.done()).collect();
        self.all.retain(|id, _| hearths.iter().any(|b| b.id == *id));
        let count = play.world.buildings.len();
        let retry = count != self.tried;
        for b in hearths {
            let new = !self.all.contains_key(&b.id);
            let spots = self.all.entry(b.id).or_default();
            // On a bâti à côté : ils vont ailleurs.
            spots[0] = spots[0].filter(|p| clear(play, *p, ROOM * 0.75));
            if spots[0].is_none() && (new || retry) {
                let stands = |p: Vec2| {
                    let (x, z) = unplace(map, p);
                    play.world.land.stands(Make::Tower, x, z).is_ok() && flat(relief, p, ROOM * 0.8)
                };
                spots[0] = best(place(map, b.x, b.z), &[2.3, 2.7, 3.2, 3.9, 4.7], stands);
                spots[1] = None;
            }
            spots[1] = spots[1].filter(|p| clear(play, *p, 0.3));
            if let (Some(tree), None, true) = (spots[0], spots[1], new || retry) {
                let stands = |p: Vec2| {
                    let (x, z) = unplace(map, p);
                    play.world.land.free(x, z) && clear(play, p, 0.45) && flat(relief, p, 0.35)
                };
                spots[1] = best(tree, &[1.35, 1.6], stands);
            }
        }
        self.tried = count;
    }
}

type Shown<'a> = (Entity, &'a mut Decor, &'a mut Mesh3d, &'a mut Transform);

#[allow(clippy::too_many_arguments)]
fn plant(
    mut commands: Commands,
    (time, noel, isle, eye, paints): (Res<Time>, Res<Noel>, Res<Isle>, Res<Eye>, Res<Paints>),
    (mut library, mut meshes): (ResMut<Library>, ResMut<Assets<Mesh>>),
    (mut session, mut spots): (ResMut<Session>, ResMut<Spots>),
    mut old: Query<Shown>,
) {
    let game = session.games;
    let mut wanted: BTreeMap<(u32, bool), (Vec2, String, u8)> = BTreeMap::new();
    let mut posts = Vec::new();
    if let (Some(play), Some(relief), true) = (&session.play, &isle.relief, noel.on) {
        if spots.game != game {
            *spots = Spots { game, ..default() };
        }
        spots.find(play, relief);
        let far = if eye.far > DETAIL { "~" } else { "" };
        for (id, [tree, man]) in &spots.all {
            let Some(b) = play.building(*id) else { continue };
            if let Some(p) = tree {
                wanted.insert((*id, false), (*p, format!("noel:tree{}{far}", b.age), b.owner));
                posts.push((*p, SKIRT));
            }
            if let Some(p) = man {
                wanted.insert((*id, true), (*p, format!("noel:snowman{far}"), b.owner));
                posts.push((*p, 0.36));
            }
        }
    }
    if let Some(play) = session.bypass_change_detection().play.as_mut() {
        play.posts = posts;
    }
    for (e, mut decor, mut mesh, mut at) in &mut old {
        let key = (decor.hearth, decor.model.starts_with("noel:snowman"));
        match wanted.remove(&key) {
            Some((p, model, owner)) if (p, owner) == (decor.at, decor.owner) => {
                if model != decor.model {
                    mesh.0 = library.mesh(&model, &mut meshes);
                    decor.model = model;
                }
                if decor.age < 1.0 {
                    decor.age += time.delta_secs();
                    // Il dépasse un peu sa taille, puis s'y tient.
                    let t = decor.age.min(1.0);
                    let grown = 1.0 - (1.0 - t).powi(3) * (1.0 + 2.2 * t).max(0.0) * (9.0 * t).cos().max(-0.35);
                    at.scale = Vec3::splat(SIZE * grown.max(0.01));
                }
            }
            _ => commands.entity(e).despawn(),
        }
    }
    let Some(relief) = &isle.relief else { return };
    for ((hearth, man), (p, model, owner)) in wanted {
        let look = piece(&paints, library.mesh(&model, &mut meshes), TEAMS[usize::from(owner)], WHITE);
        // Le bonhomme regarde l'œil, un peu de biais ; le sapin se tourne comme il veut.
        let turn = if man { dice(hearth) * 0.8 - 0.4 } else { dice(hearth ^ 5) * TAU };
        let spot = Transform::from_xyz(p.x, relief.floor(p) - 0.02, p.y).with_rotation(Quat::from_rotation_y(turn));
        commands.spawn((Decor { hearth, at: p, model, owner, age: 0.0 }, look, spot.with_scale(Vec3::splat(0.01))));
    }
}

/// On fait le tour du sapin, à l'écran seulement : tout près, on est poussé vers le bord ; un peu plus loin, plus du tout.
pub fn around(posts: &[(Vec2, f32)], mut at: Vec2) -> Vec2 {
    for (post, near) in posts {
        let (away, edge) = (at - *post, near * 2.3);
        let far = away.length();
        if far < edge {
            at = *post + away.normalize_or(Vec2::Y) * (near + far * (edge - near) / edge);
        }
    }
    at
}

// --------------------------------------------------------- les guirlandes

/// Ce qui sépare au plus deux murs que l'on relie, et la hauteur où l'on passe dessous sans se baisser.
const REACH: f32 = 3.6;
const UNDER: f32 = 1.3;

/// Un toit où l'on peut nouer une guirlande.
#[derive(Clone, PartialEq, Debug)]
struct Roof {
    id: u32,
    owner: u8,
    age: u8,
    at: Vec3,
    wide: f32,
    floor: f32,
}

#[derive(Component)]
struct Garland {
    ends: [Roof; 2],
    light: bool,
}

/// Quels toits relier : assez de guirlandes pour que tout le village se tienne, et pas une de plus.
fn links(roofs: &[Roof]) -> Vec<(usize, usize)> {
    let gap = |a: &Roof, b: &Roof| a.at.xz().distance(b.at.xz()) - a.wide - b.wide;
    let mut all = Vec::new();
    for (i, a) in roofs.iter().enumerate() {
        for (j, b) in roofs.iter().enumerate().skip(i + 1) {
            let far = gap(a, b);
            // Pas par-dessus la maison d'un autre.
            let way = Segment2d::new(a.at.xz(), b.at.xz());
            let through = |c: &Roof| way.closest_point(c.at.xz()).distance(c.at.xz()) < c.wide * 0.75;
            let free = || roofs.iter().enumerate().all(|(k, c)| k == i || k == j || !through(c));
            if a.owner == b.owner && far < REACH && free() {
                all.push((far, i, j));
            }
        }
    }
    all.sort_by(|a, b| a.0.total_cmp(&b.0));
    let mut group: Vec<usize> = (0..roofs.len()).collect();
    let linked = |&(_, i, j): &(f32, usize, usize)| {
        let (a, b) = (group[i], group[j]);
        group.iter_mut().filter(|g| **g == b).for_each(|g| *g = a);
        a != b
    };
    all.into_iter().filter(linked).map(|(_, i, j)| (i, j)).collect()
}

/// Une guirlande tendue de l'un à l'autre, mesurée depuis le premier.
fn garland(library: &Library, [a, b]: &[Roof; 2], light: bool) -> Model {
    let (way, far) = (b.at - a.at, a.at.xz().distance(b.at.xz()));
    let ground = a.floor.max(b.floor);
    let sag = (far * 0.17).min(a.at.y.min(b.at.y) - ground - UNDER).max(0.06);
    let at = |t: f32| way * t - Vec3::Y * sag * 4.0 * t * (1.0 - t);
    let steps = (far / 0.27).ceil().max(4.0) as u32;
    let (age, far_off) = (a.age.max(b.age), if light { "~" } else { "" });
    let strand = library.model(&format!("noel:strand{age}{far_off}"));
    let mut all = Model::default();
    for k in 0..steps {
        let (from, to) = (at(k as f32 / steps as f32), at((k + 1) as f32 / steps as f32));
        let turn = Transform::from_translation(from).looking_to(from - to, Vec3::Y).rotation;
        let size = vec3(SIZE, SIZE, from.distance(to));
        all.add(strand, Transform { translation: from, rotation: turn, scale: size }, None);
        // Rien ne pend à l'intérieur d'un toit.
        let gone = k as f32 / steps as f32 * far;
        if k % 2 == 1 && gone > a.wide * 0.5 && far - gone > b.wide * 0.5 {
            let drop = library.model(&format!("noel:drop{age}{}{far_off}", k / 2 % 3));
            let turn = Quat::from_rotation_y(dice(a.id * 31 + k) * TAU);
            all.add(drop, Transform::from_translation(from).with_rotation(turn).with_scale(Vec3::splat(SIZE * 1.3)), None);
        }
    }
    all
}

#[allow(clippy::too_many_arguments)]
fn string(
    mut commands: Commands,
    (noel, session, isle, eye): (Res<Noel>, Res<Session>, Res<Isle>, Res<Eye>),
    (library, paints, mut lamps): (Res<Library>, Res<Paints>, ResMut<Lamps>),
    mut meshes: ResMut<Assets<Mesh>>,
    mut old: Query<(Entity, &mut Garland, &mut Mesh3d)>,
    mut was: Local<Vec<Roof>>,
) {
    let light = eye.far > DETAIL;
    let mut roofs = Vec::new();
    if let (Some(play), Some(relief), true) = (&session.play, &isle.relief, noel.on) {
        let homely = |b: &&Building| b.done() && !matches!(b.make, Make::Field | Make::Wonder);
        roofs.extend(play.buildings().filter(homely).map(|b| {
            let p = place(&play.world.map, b.x, b.z);
            let floor = relief.floor(p);
            let at = vec3(p.x, floor + tall(b.make, b.ground, b.age) * 0.78, p.y);
            Roof { id: b.id, owner: b.owner, age: b.age, at, wide: radius(b.make), floor }
        }));
    }
    for (_, mut garland, mut mesh) in &mut old {
        if garland.light != light {
            garland.light = light;
            mesh.0 = meshes.add(self::garland(&library, &garland.ends, light).mesh());
        }
    }
    if roofs == *was {
        return;
    }
    let mut wanted: Vec<[Roof; 2]> = links(&roofs).into_iter().map(|(i, j)| [roofs[i].clone(), roofs[j].clone()]).collect();
    *was = roofs;
    // La nuit, ce qui y pend éclaire dessous.
    let under = |[a, b]: &[Roof; 2]| [0.3, 0.7].map(|t| a.at.xz().lerp(b.at.xz(), t));
    lamps.strung = wanted.iter().flat_map(under).collect();
    for (e, garland, _) in &old {
        match wanted.iter().position(|ends| *ends == garland.ends) {
            Some(k) => drop(wanted.swap_remove(k)),
            None => commands.entity(e).despawn(),
        }
    }
    for ends in wanted {
        let mesh = meshes.add(garland(&library, &ends, light).mesh());
        let at = Transform::from_translation(ends[0].at);
        commands.spawn((Garland { ends, light }, piece(&paints, mesh, WHITE, WHITE), at));
    }
}

// ------------------------------------------------------------- le traîneau

/// Combien de temps il met à passer, jusqu'où il va de part et d'autre, et ce que l'on attend entre deux passages.
const PASS: f32 = 8.5;
const SPAN: f32 = 34.0;
const WAIT: f32 = 95.0;
/// Un galop, en images et en secondes.
const STRIDES: usize = 12;
const GALLOP: f32 = 0.62;

/// Où il en est : depuis combien de temps il passe, ou, si c'est négatif, dans combien de temps il viendra.
#[derive(Resource)]
struct Ride {
    at: f32,
    over: Vec3,
    way: f32,
    /// L'attelage à chaque image de son galop.
    frames: Vec<Option<Handle<Mesh>>>,
    trail: f32,
    bells: f32,
    count: u32,
}

impl Default for Ride {
    fn default() -> Self {
        Self { at: -14.0, over: Vec3::ZERO, way: 0.0, frames: vec![None; STRIDES], trail: 0.0, bells: 0.0, count: 0 }
    }
}

#[derive(Component)]
struct Sleigh;

/// Une étincelle de son sillage.
#[derive(Component)]
struct Spark(f32);

/// Le traîneau et ses quatre rennes, l'avant vers +z.
fn team(library: &Library, frame: usize) -> Model {
    let mut all = Model::default();
    all.add(library.model("noel:sleigh"), Transform::from_scale(Vec3::splat(SIZE)), None);
    for k in 0..4 {
        let (side, row) = (if k % 2 == 0 { -1.0 } else { 1.0 }, (k / 2) as f32);
        let at = Transform::from_xyz(side * (0.36 - 0.04 * row), 0.05 + 0.08 * row, 1.95 + row * 1.35);
        // Pas tous du même pied.
        let frame = (frame + k * 5) % STRIDES;
        all.add(&beast(library, Beast::Deer, 0, Gait::Run, frame, false), at, None);
        let [neck, head] = bridle(Beast::Deer, 0, Gait::Run, frame).map(|part| at * part);
        all.add(library.model("noel:collar"), neck * Transform::from_xyz(0.0, 0.05, 0.0), None);
        if k == 2 {
            all.add(library.model("noel:nose"), head * Transform::from_xyz(0.0, 0.012, 0.225), None);
        }
        let hand = vec3(side * 0.1, 0.4, 0.32) * SIZE;
        let (strap, along) = rein(1, hand, neck * vec3(side * 0.1, 0.05, 0.0));
        all.add(library.model(&strap), along, None);
    }
    all
}

#[allow(clippy::too_many_arguments)]
fn ride(
    mut commands: Commands,
    (time, noel, session, isle, eye): (Res<Time>, Res<Noel>, Res<Session>, Res<Isle>, Res<Eye>),
    (mut library, paints, mut meshes): (ResMut<Library>, Res<Paints>, ResMut<Assets<Mesh>>),
    (mut ride, mut sound): (ResMut<Ride>, Sound),
    mut sleigh: Query<(Entity, &mut Transform, &mut Mesh3d), With<Sleigh>>,
    mut sparks: Query<(Entity, &mut Spark, &mut Transform), Without<Sleigh>>,
) {
    let paused = session.play.as_ref().is_some_and(|play| play.paused);
    let dt = if paused { 0.0 } else { time.delta_secs().min(0.1) };
    for (e, mut spark, mut at) in &mut sparks {
        spark.0 += dt;
        let t = spark.0 / 1.5;
        at.translation.y -= (0.25 + t) * dt;
        at.rotate_y(5.0 * dt);
        at.scale = Vec3::splat(at.scale.max_element() * if t > 0.5 { (-4.0 * dt).exp() } else { 1.0 });
        if t >= 1.0 {
            commands.entity(e).despawn();
        }
    }
    let hide = |commands: &mut Commands| sleigh.iter().for_each(|(e, ..)| commands.entity(e).despawn());
    let (Some(map), Some(relief), true) = (&isle.map, &isle.relief, noel.on) else { return hide(&mut commands) };
    let spot = if session.play.is_none() {
        // Sous le menu, il fait le tour de l'île.
        ride.at = Ride::default().at;
        let wide = half(map).max_element();
        let a = time.elapsed_secs() * 0.16;
        let height = wide * (0.42 + 0.03 * (a * 5.0).sin());
        let bank =
            Quat::from_rotation_y(a + TAU / 4.0) * Quat::from_rotation_z(-0.22) * Quat::from_rotation_x(-0.1 * (a * 5.0).cos());
        let at = vec3(a.sin(), 0.0, a.cos()) * wide * 0.74 + Vec3::Y * height;
        Transform::from_translation(at).with_rotation(bank).with_scale(Vec3::splat(wide * 0.055))
    } else {
        let was = ride.at;
        ride.at += dt;
        if was < 0.0 && ride.at >= 0.0 {
            // Il passe au-dessus de ce que l'on regarde, d'un côté ou de l'autre de l'écran.
            ride.count += 1;
            let k = seed_at(eye.at) ^ ride.count;
            ride.way = (if k & 1 == 0 { 1.0 } else { -1.0 }) * (TAU / 4.0 + dice(k) * 0.7 - 0.35);
            ride.over = vec3(eye.at.x, relief.floor(eye.at) + 3.4 + 0.11 * eye.far, eye.at.y);
        }
        if ride.at > PASS {
            ride.at = -WAIT;
        }
        if ride.at < 0.0 {
            return hide(&mut commands);
        }
        let u = ride.at / PASS * 2.0 - 1.0;
        let turn = Quat::from_rotation_y(ride.way);
        // Il descend pour voir, puis remonte.
        let (rise, slope) = (4.5 * u * u, 9.0 * u / SPAN);
        let at = ride.over + turn * Vec3::Z * u * SPAN + Vec3::Y * (rise + 0.12 * (ride.at * 3.1).sin());
        if ride.at - ride.bells > 1.1 || ride.at < ride.bells {
            ride.bells = ride.at;
            sound.play_at(Noise::Bells, at.xz());
        }
        Transform::from_translation(at).with_rotation(turn * Quat::from_rotation_x(-slope))
    };
    let frame = (time.elapsed_secs() / GALLOP * STRIDES as f32) as usize % STRIDES;
    let mesh = match &ride.frames[frame] {
        Some(mesh) => mesh.clone(),
        None => ride.frames[frame].insert(meshes.add(team(&library, frame).mesh())).clone(),
    };
    match sleigh.single_mut() {
        Ok((_, mut at, mut shown)) => {
            at.set_if_neq(spot);
            if shown.0 != mesh && !paused {
                shown.0 = mesh;
            }
        }
        Err(_) => {
            commands.spawn((Sleigh, piece(&paints, mesh, WHITE, WHITE), spot));
        }
    }
    // Le sillage.
    ride.trail += dt;
    if ride.trail > 0.045 {
        ride.trail = 0.0;
        let seed = (time.elapsed_secs() * 1000.0) as u32;
        let off = |k: u32| dice(seed ^ k) - 0.5;
        let back = vec3(off(1) * 0.9, 0.15 + off(2) * 0.5, -0.75 + off(3) * 0.4);
        let at = Transform::from_translation(spot * back).with_scale(spot.scale * (1.1 + off(4)));
        commands.spawn((Spark(dice(seed ^ 9) * 0.4), piece(&paints, library.mesh("noel:spark", &mut meshes), WHITE, WHITE), at));
    }
}

// --------------------------------------------------------------- sous le menu

/// Le grand sapin de l'île que l'on voit derrière le menu, et le nom de cette île.
#[derive(Component)]
struct Crown(String);

/// La terre ferme la plus proche du milieu de l'île.
fn middle(map: &GameMap) -> Vec2 {
    let land = &map.terrain;
    let dry = |i: &usize| land.water[*i] == Water::Land && land.level[*i] < sim::terrain::MOUNTAIN && !land.low[*i];
    let at = |i: usize| {
        let (x, z) = land.grid.center(i);
        place(map, x, z)
    };
    (0..land.water.len()).filter(dry).map(at).min_by(|a, b| a.length().total_cmp(&b.length())).unwrap_or_default()
}

fn crown(
    mut commands: Commands,
    (noel, session, isle, paints): (Res<Noel>, Res<Session>, Res<Isle>, Res<Paints>),
    (mut library, mut meshes): (ResMut<Library>, ResMut<Assets<Mesh>>),
    old: Query<(Entity, &Crown)>,
) {
    let there = isle.map.as_ref().zip(isle.relief.as_ref()).filter(|_| noel.on && session.play.is_none());
    let mut wanted = there.map(|(map, relief)| (map, relief, map.setup.seed.clone()));
    for (e, Crown(seed)) in &old {
        if wanted.as_ref().is_some_and(|w| w.2 == *seed) {
            wanted = None;
        } else {
            commands.entity(e).despawn();
        }
    }
    let Some((map, relief, seed)) = wanted else { return };
    // Chaque île a le sien, d'une époque ou d'une autre.
    let age = seed.bytes().fold(7u32, |all, b| all.wrapping_mul(31) ^ u32::from(b)) as usize % sim::AGES;
    let (at, wide) = (middle(map), half(map).max_element());
    let look = piece(&paints, library.mesh(&format!("noel:tree{age}"), &mut meshes), TEAMS[0], WHITE);
    let spot = Transform::from_xyz(at.x, relief.floor(at) - 0.05, at.y).with_scale(Vec3::splat(wide * 0.21));
    commands.spawn((Crown(seed), look, spot));
}

pub struct NoelPlugin;

impl Plugin for NoelPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Noel>()
            .init_resource::<Spots>()
            .init_resource::<Ride>()
            .add_systems(PreUpdate, keep)
            .add_systems(Update, (plant.before(Hand), (string, ride, crown).after(Posed)));
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::{MapSize, Setup};

    use super::*;

    #[test]
    fn the_feast_comes_every_year_and_leaves() {
        let day = |n: u64| date(n * 86_400 + 43_200);
        // Le 25 décembre 2026, le 29 février 2028, le premier janvier 1970.
        assert_eq!([day(20_812), day(21_243), day(0)], [(12, 25), (2, 29), (1, 1)]);
        let on = |month, day, festive| Noel::at((month, day), festive).on;
        assert!([(12, 1), (12, 25), (12, 31), (1, 1), (1, 6)].iter().all(|&(m, d)| on(m, d, Festive::Auto)));
        assert!([(11, 30), (1, 7), (7, 14)].iter().all(|&(m, d)| !on(m, d, Festive::Auto) && on(m, d, Festive::Always)));
        assert!(!on(12, 25, Festive::Never));
        let wish = |month, day| Noel::at((month, day), Festive::Always).wish();
        assert_eq!([wish(12, 25), wish(12, 31), wish(1, 2)].map(|t| t == Some(T::MerryChristmas)), [true, false, false]);
    }

    #[test]
    fn nobody_walks_through_the_tree() {
        let posts = [(vec2(3.0, 1.0), SKIRT)];
        let mut last = around(&posts, vec2(0.0, 1.2));
        for k in 0..=600 {
            let p = vec2(k as f32 / 100.0, 1.2);
            let seen = around(&posts, p);
            assert!(seen.distance(posts[0].0) >= SKIRT);
            // On ne saute pas : au pire, on presse le pas.
            assert!(seen.distance(last) < 0.09, "{last} puis {seen}");
            last = seen;
        }
        assert_eq!(around(&posts, vec2(6.0, 1.0)), vec2(6.0, 1.0));
    }

    /// Partout où l'on commence, il y a une place pour le sapin, et tout tient debout à chaque époque.
    #[test]
    fn every_hearth_has_its_tree() {
        let library = Library::default();
        for k in 0..6 {
            let map = Arc::new(GameMap::generate(&Setup::new(format!("NOEL{k}"), MapSize::Small, 2)));
            let relief = Relief::new(&map);
            let play = Play::new(map, 0, false);
            let mut spots = Spots::default();
            spots.find(&play, &relief);
            let mine = spots.all.values().next().expect("un foyer");
            assert!(mine.iter().all(Option::is_some), "NOEL{k} : {mine:?}");
        }
        for age in 0..sim::AGES {
            assert!(library.has(&format!("noel:tree{age}~")) && library.has(&format!("noel:strand{age}~")));
            assert!((0..3).all(|k| library.has(&format!("noel:drop{age}{k}~"))));
        }
    }

    #[test]
    fn garlands_hold_the_village_together() {
        let roof = |id: u32, x: f32, owner: u8| Roof { id, owner, age: 0, at: vec3(x, 1.6, 0.0), wide: 1.0, floor: 0.0 };
        // Trois en ligne, un voisin d'un autre village, un dernier trop loin.
        let roofs = [roof(1, 0.0, 0), roof(2, 3.0, 0), roof(3, 6.0, 0), roof(4, 8.5, 1), roof(5, 14.0, 0)];
        assert_eq!(links(&roofs), [(0, 1), (1, 2)]);
        let library = Library::default();
        let model = garland(&library, &[roofs[0].clone(), roofs[1].clone()], false);
        // On passe dessous sans se cogner aux feuilles.
        assert!(1.6 + model.low() > 1.0, "{}", model.low());
    }
}
