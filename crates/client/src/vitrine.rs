//! La vitrine : des modèles posés sur l'île, sous la vraie lumière, et une photo. Pour qui dessine les modèles.
//!
//! `hexaeon --vitrine "hut0 forge person:warrior:1:14:axe" [--loin 9] [--tourne 40] [--ecart 2.6] [--rang 6] [--teinte 0] [--photo nom]`
//! enregistre `captures/nom.png` puis se ferme. `person:métier:allure:pose:outil@époque` assemble quelqu'un, et
//! `beast:deer:0:walk:3` une bête : l'animal, l'allure, le mouvement, l'image. `rider:marsh:walk:3:0@4` la fait monter :
//! le terrain, le mouvement, l'image, le visage.
//!
//! `--ile BRAISE` choisit l'île, `--saute 330` avance de tant de secondes : l'hiver commence à la trois centième.
//!
//! `convoy1` à `convoy6`, et les engins `engine2` à `engine6`, sont montés et marchent sur place ;
//! `--geste route|virage|quai|arret|tir|chute|tour` dit ce qu'ils font, et
//! `--film 90` enregistre autant d'images de suite, `captures/nom-000.png` et les suivantes, à trente par seconde.

use std::sync::Arc;
use std::time::Duration;

use bevy::prelude::*;
use bevy::time::TimeUpdateStrategy;
use sim::terrain::{Deposit, Water};
use sim::{Biome, Fog, GameMap, Good, Kind};

use crate::beasts::{self, Beast, beast};
use crate::convoy::{self, Convoy, Gait, Rigs};
use crate::eye::Eye;
use crate::folk::{Gear, Role, SKINS, carried, person};
use crate::game::{Isle, Session};
use crate::look::Paints;
use crate::look::library::{Library, Model, SIZE, piece};
use crate::noel::Noel;
use crate::palette::TEAMS;
use crate::puff::Puff;
use crate::relief::place;
use crate::riders;
use crate::script::{FILM, snap};
use crate::settings::option;
use crate::units::DETAIL;

#[derive(Resource)]
pub struct Vitrine(pub String);

fn number(name: &str, usual: f32) -> f32 {
    option(name).and_then(|v| v.parse().ok()).unwrap_or(usual)
}

/// Un coin d'herbe sans arbre ni caillou, assez loin du foyer pour n'avoir personne dans le champ.
fn clearing(map: &GameMap) -> Vec2 {
    let land = &map.terrain;
    let (home, reach) = (map.starts[0], 5);
    let flat = |i: usize| land.level[i] == 2 && land.water[i] == Water::Land && land.biome[i] == Biome::Meadow;
    let bare = |i: usize| flat(i) && !land.forest[i] && land.deposit[i] == Deposit::None;
    let rough = |i: usize| land.grid.within(i, reach).into_iter().filter(|&j| !bare(j)).count();
    let around = land.grid.within(home, 40).into_iter().filter(|&i| land.grid.distance(i, home) > 8 && bare(i));
    let (x, z) = land.grid.center(around.min_by_key(|&i| rough(i)).unwrap_or(home));
    place(map, x, z)
}

fn someone(library: &Library, what: &str, (light, merry): (bool, bool)) -> Model {
    let (what, age) = what.split_once('@').map_or((what, 0), |(what, n)| (what, n.parse::<u8>().unwrap_or(1).max(1) - 1));
    let mut parts = what.split(':').skip(1);
    let kind = match parts.next() {
        Some("hunter") => Kind::Hunter,
        Some("warrior") => Kind::Warrior,
        _ => Kind::Settler,
    };
    let mut number = || parts.next().and_then(|n| n.parse().ok()).unwrap_or(0);
    let (look, pose) = (number(), number());
    let gear = match parts.next() {
        Some("axe") => Gear::Axe,
        Some("pick") => Gear::Pick,
        Some("hoe") => Gear::Hoe,
        Some("hammer") => Gear::Hammer,
        // Une matière, du nom de ce que l'on en porte.
        Some(name) => Good::ALL.into_iter().find(|g| carried(*g).ends_with(name)).map_or(Gear::Usual, Gear::Load),
        None => Gear::Usual,
    };
    person(library, Role { kind, age, look, gear, merry }, pose, light)
}

fn moves(name: Option<&str>) -> beasts::Gait {
    match name {
        Some("graze") => beasts::Gait::Graze,
        Some("walk") => beasts::Gait::Walk,
        Some("run") => beasts::Gait::Run,
        Some("strike") => beasts::Gait::Strike,
        Some("fall") => beasts::Gait::Fall,
        Some("fly") => beasts::Gait::Fly,
        Some("glide") => beasts::Gait::Glide,
        _ => beasts::Gait::Rest,
    }
}

fn mounted(library: &Library, what: &str, light: bool) -> Option<Model> {
    let (what, age) = what.strip_prefix("rider:")?.split_once('@')?;
    let mut parts = what.split(':');
    let land = parts.next()?;
    let ground = Biome::ALL.into_iter().find(|b| format!("{b:?}").eq_ignore_ascii_case(land))?;
    let gait = moves(parts.next());
    let mut number = || parts.next().and_then(|n| n.parse().ok()).unwrap_or(0);
    let (frame, look) = (number(), number());
    Some(riders::posed(library, (ground, age.parse::<u8>().ok()?.clamp(1, 6) - 1, look), gait, frame, light))
}

/// `None` si ce n'est pas une bête entière : ses pièces se montrent aussi, sous leur propre nom.
fn creature(library: &Library, what: &str, light: bool) -> Option<Model> {
    let mut parts = what.strip_prefix("beast:")?.split(':');
    let animal = parts.next()?;
    let who = Beast::ALL.into_iter().find(|b| format!("{b:?}").eq_ignore_ascii_case(animal))?;
    let look = parts.next().map_or(Some(0), |n| n.parse().ok())?;
    let gait = moves(parts.next());
    Some(beast(library, who, look, gait, parts.next().and_then(|n| n.parse().ok()).unwrap_or(0), light))
}

#[allow(clippy::too_many_arguments)]
fn show(
    mut commands: Commands,
    names: Res<Vitrine>,
    mut isle: ResMut<Isle>,
    mut session: ResMut<Session>,
    (library, paints, noel): (Res<Library>, Res<Paints>, Res<Noel>),
    (mut meshes, mut rigs): (ResMut<Assets<Mesh>>, ResMut<Rigs>),
    mut eye: ResMut<Eye>,
    mut quit: MessageWriter<AppExit>,
    (mut frames, mut middle): (Local<u32>, Local<Option<Vec2>>),
    mut panels: Query<&mut Visibility, (With<Node>, Without<ChildOf>)>,
) {
    if let Some(seed) = option("--ile").filter(|seed| isle.wanted.seed != *seed) {
        isle.wanted.seed = seed;
    }
    let (Some(map), Some(relief)) = (isle.ready(), &isle.relief) else { return };
    *frames += 1;
    let middle = *middle.get_or_insert_with(|| clearing(map));
    let light = number("--loin", 9.0) > DETAIL;
    let film = number("--film", 0.0) as u32;
    // Les panneaux arrivent quand leurs portraits sont prêts : on les cache jusqu'au bout.
    panels.iter_mut().for_each(|mut v| *v = Visibility::Hidden);
    match *frames {
        1 => {
            let mut map = GameMap::clone(map);
            map.setup.rules.fog = Fog::Clear;
            session.solo(Arc::new(map));
        }
        2 => session.play.iter_mut().for_each(|play| play.skip(number("--saute", 0.0))),
        3 => {
            let names: Vec<&str> = names.0.split_whitespace().collect();
            let gap = number("--ecart", 2.6);
            let across = number("--rang", (names.len() as f32).sqrt().ceil().max(1.0)) as usize;
            let team = TEAMS[number("--teinte", 0.0) as usize % TEAMS.len()];
            let turn = number("--tourne", 0.0).to_radians();
            for (k, name) in names.iter().enumerate() {
                let (i, j) = ((k % across) as f32, (k / across) as f32);
                let at = middle + (vec2(i, j) - vec2(across as f32 - 1.0, 0.0) / 2.0) * gap;
                let spot = Transform::from_xyz(at.x, relief.height(at), at.y).with_rotation(Quat::from_rotation_y(turn));
                let rig = [("convoy", false), ("engine", true)].into_iter().find_map(|(what, war)| {
                    let age = name.strip_prefix(what)?.parse::<usize>().ok()?;
                    Some((war, age - 1))
                });
                if let Some(of) = rig {
                    let (kit, gait) = ((&*library, &mut *meshes, &*paints), Gait::new(of, k as u32));
                    convoy::spawn(&mut commands, kit, &mut rigs, (gait, light), team, spot);
                    continue;
                }
                let (model, size) = if name.starts_with("person") {
                    (someone(&library, name, (light, noel.on)), 1.0)
                } else if let Some(model) = creature(&library, name, light).or_else(|| mounted(&library, name, light)) {
                    (model, 1.0)
                } else {
                    (library.copy(name), SIZE)
                };
                let mesh = model.mesh();
                info!("{name} : {} triangles", mesh.indices().map_or(0, |i| i.len() / 3));
                let look = piece(&paints, meshes.add(mesh), team, SKINS[k % SKINS.len()]);
                commands.spawn((look, spot.with_scale(Vec3::splat(size))));
            }
        }
        4..60 => {
            let far = number("--loin", 9.0);
            (eye.at, eye.to, eye.far, eye.to_far) = (middle, middle, far, far);
        }
        89 => commands.insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_secs_f32(1.0 / FILM))),
        n if n >= 90 && n < 90 + film.max(1) => {
            let name = option("--photo").unwrap_or("vitrine".into());
            snap(&mut commands, &if film > 0 { format!("{name}-{:03}", n - 90) } else { name });
        }
        n if n == 150 + film => {
            quit.write(AppExit::Success);
        }
        _ => {}
    }
}

/// Les convois marchent sur place : arrêtés, lancés, dans un virage, à quai, ou tout cela à la suite en huit secondes.
fn tread(
    (time, beat): (Res<Time<Real>>, Res<TimeUpdateStrategy>),
    mut all: Query<&mut Convoy>,
    mut puffs: Query<&mut Transform, With<Puff>>,
    mut spent: Local<f32>,
) {
    let dt = time.delta_secs().min(0.1);
    // Le compte part avec la première image du film.
    if matches!(*beat, TimeUpdateStrategy::ManualDuration(_)) {
        *spent += dt;
    }
    let what = option("--geste").unwrap_or("route".into());
    let now = match what.as_str() {
        "tour" => ["arret", "route", "route", "virage", "route", "arret", "quai", "quai"][*spent as usize % 8],
        other => other,
    };
    let (speed, gap) = match now {
        "route" => (1.72, 0.0),
        "virage" => (1.72, 0.6),
        _ => (0.0, 0.0),
    };
    for mut convoy in &mut all {
        if now != "chute" || *spent < 0.5 {
            convoy.gait.go(dt, if now == "chute" { 1.72 * dt } else { speed * dt }, gap, now == "quai");
            // Un coup toutes les trois secondes, et le premier au bout d'une.
            let left = (4.0 - *spent % 3.0) % 3.0;
            convoy.gait.shoot(dt, (now == "tir").then_some(gap), (left, 3.0));
        } else if convoy.gait.wreck == 0.0 {
            convoy.gait.wreck = 0.001;
        }
    }
    // C'est le sol qui défile : il emporte ce que l'on a soulevé.
    let back = Quat::from_rotation_y(number("--tourne", 0.0).to_radians()) * Vec3::NEG_Z;
    puffs.iter_mut().for_each(|mut at| at.translation += back * speed * dt);
}

impl Plugin for Vitrine {
    fn build(&self, app: &mut App) {
        app.insert_resource(Self(self.0.clone())).add_systems(Update, (show, tread));
    }
}
