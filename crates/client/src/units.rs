//! Les gens à l'écran : leur marche, leurs gestes, ce qu'ils portent, ce qu'il leur reste de vie.

use std::collections::HashMap;
use std::f32::consts::{FRAC_PI_2, PI, TAU};

use bevy::prelude::*;
use sim::{Event, Good, Kind, Make, Target, Task, Unit};

use crate::eye::{Eye, Lens, Posed};
use crate::folk::{Gear, LOOKS, SKINS, WALK, WORK, person};
use crate::game::{Isle, Play, Session};
use crate::hand::{Hand, Picked};
use crate::look::Paints;
use crate::look::library::{Library, SIZE, piece};
use crate::marks::{Ink, Marks, health};
use crate::palette::TEAMS;
use crate::relief::{Relief, place};
use crate::settings::{Bars, Settings};
use crate::trade;
use crate::ui::Look;

/// Au-delà, les gens sont dessinés plus simplement.
pub const DETAIL: f32 = 17.0;
/// Un geste de travail, en secondes.
const STROKE: f32 = 0.85;

/// De quoi reconnaître un assemblage : métier, allure, pose, version légère, outil.
type Cast = (Kind, usize, usize, bool, Gear);

#[derive(Component)]
struct Body {
    id: u32,
    owner: u8,
    cast: Cast,
    turn: f32,
    walked: f32,
}

/// Quelqu'un qui vient de tomber.
#[derive(Component)]
struct Fallen(f32);

/// Les assemblages déjà faits. Il y en a trop pour les faire tous d'avance.
#[derive(Resource, Default)]
struct Casts(HashMap<Cast, Handle<Mesh>>);

impl Casts {
    fn get(&mut self, cast: Cast, library: &Library, meshes: &mut Assets<Mesh>) -> Handle<Mesh> {
        let (kind, look, pose, light, gear) = cast;
        let model = || match kind {
            Kind::Caravan => library.model(&format!("{}{}", trade::convoy(look), if light { "~" } else { "" })).mesh(),
            _ => person(library, kind, look, pose, light, gear).mesh(),
        };
        self.0.entry(cast).or_insert_with(|| meshes.add(model())).clone()
    }
}

/// Son allure : celle de l'époque pour un convoi, la sienne pour quelqu'un.
fn style(u: &Unit, age: usize) -> usize {
    if u.kind == Kind::Caravan { age } else { u.id as usize % LOOKS }
}

fn large(u: &Unit) -> Vec3 {
    Vec3::splat(if u.kind == Kind::Caravan { SIZE } else { 1.0 })
}

/// Un convoi suit la pente et tangue un peu en marchant : il ne glisse pas.
fn sway(relief: &Relief, at: Vec2, turn: f32, walked: f32) -> Quat {
    let step = walked / 0.42 * TAU;
    let slope = Quat::from_rotation_arc(Vec3::Y, relief.normal(at));
    slope * Quat::from_rotation_y(turn) * Quat::from_euler(EulerRot::XYZ, step.sin() * 0.035, 0.0, (step * 0.5).sin() * 0.05)
}

/// Là où une unité est vue, entre deux pas de simulation.
pub fn seen(play: &Play, u: &Unit) -> Vec2 {
    let (x0, z0) = play.was(u.id).unwrap_or((u.x, u.z));
    let at = |x, z| place(&play.world.map, x, z);
    at(x0, z0).lerp(at(u.x, u.z), play.part)
}

/// L'endroit à l'écran de ce que l'on vise.
pub fn spot(play: &Play, on: Target) -> Option<Vec2> {
    let world = &play.world;
    match on {
        Target::Unit(id) => world.unit(id).map(|u| seen(play, u)),
        Target::Building(id) => play.building(id).or(world.building(id)).map(|b| place(&world.map, b.x, b.z)),
        Target::Node(cell) => {
            let (x, z) = world.land.grid().center(cell as usize);
            Some(place(&world.map, x, z))
        }
        Target::Post(k) => world.posts.get(k as usize).map(|p| place(&world.map, p.x, p.z)),
    }
}

/// Ce que cette personne a en main, et ce vers quoi elle se tourne quand ses mains travaillent.
fn doing(play: &Play, u: &Unit) -> (Gear, Option<Vec2>) {
    if u.kind == Kind::Caravan {
        return (Gear::Usual, None);
    }
    let carried = match u.carried() {
        // Les bras à moitié pleins, on garde son outil.
        Some((good, n)) if !u.busy || n >= 10 => Gear::Load(good),
        _ => Gear::Usual,
    };
    if !u.busy {
        return (carried, None);
    }
    let (gear, on) = match u.task {
        _ if u.foe.is_some() => (Gear::Usual, u.foe),
        Task::Gather(cell, Good::Wood) => (Gear::Axe, Some(Target::Node(cell))),
        Task::Gather(cell, Good::Food) => (Gear::Usual, Some(Target::Node(cell))),
        Task::Gather(cell, _) => (Gear::Pick, Some(Target::Node(cell))),
        Task::Build(site) | Task::Mend(site) => (Gear::Hammer, Some(Target::Building(site))),
        Task::Work(shop) => {
            let field = play.world.building(shop).is_some_and(|b| b.make == Make::Field);
            (if field { Gear::Hoe } else { Gear::Hammer }, Some(Target::Building(shop)))
        }
        _ => (Gear::Usual, None),
    };
    (gear, on.and_then(|on| spot(play, on)))
}

/// Où en est le geste, de 0 à 1.
fn beat(u: &Unit, now: f32) -> f32 {
    if u.foe.is_some() {
        // Le coup porte quand l'attente recommence, à la sixième image du geste.
        (1.0 + 5.5 / WORK as f32 - f32::from(u.cool) / f32::from(u.kind.trade().rest)).fract()
    } else {
        (now / STROKE + u.id as f32 * 0.37).fract()
    }
}

#[allow(clippy::too_many_arguments)]
fn show(
    mut commands: Commands,
    time: Res<Time<Real>>,
    session: Res<Session>,
    (isle, eye, settings): (Res<Isle>, Res<Eye>, Res<Settings>),
    (picked, paints, library, age): (Res<Picked>, Res<Paints>, Res<Library>, Res<Look>),
    (mut casts, mut meshes, mut marks): (ResMut<Casts>, ResMut<Assets<Mesh>>, ResMut<Marks>),
    mut bodies: Query<(Entity, &mut Body, &mut Mesh3d, &mut Transform), Without<Lens>>,
    camera: Query<&Transform, With<Lens>>,
) {
    let (Some(play), Some(relief), Ok(camera)) = (&session.play, &isle.relief, camera.single()) else {
        for (e, ..) in &bodies {
            commands.entity(e).despawn();
        }
        return;
    };
    let (dt, now) = (time.delta_secs().min(0.1), time.elapsed_secs());
    let light = eye.far > DETAIL;
    let mut known = Vec::with_capacity(play.world.units.len());
    for (e, mut body, mut mesh, mut at) in &mut bodies {
        // Une autre partie a pu commencer avec les mêmes numéros.
        let Some(u) = play.unit(body.id).filter(|u| (u.owner, u.kind) == (body.owner, body.cast.0)) else {
            commands.entity(e).despawn();
            continue;
        };
        known.push(body.id);
        let convoy = u.kind == Kind::Caravan;
        let to = seen(play, u);
        let step = to - at.translation.xz();
        let gone = step.length();
        let (gear, toward) = doing(play, u);
        let moving = u.goal.is_some() && gone > 0.0005 && gone < 2.0;
        let want = match toward {
            Some(p) if p.distance_squared(to) > 1e-4 => Some((p.x - to.x).atan2(p.y - to.y)),
            _ if moving => Some(step.x.atan2(step.y)),
            _ => None,
        };
        if let Some(want) = want {
            let gap = (want - body.turn + PI).rem_euclid(TAU) - PI;
            body.turn += gap * (1.0 - (if convoy { -5.0 } else { -14.0 } * dt).exp());
        }
        if moving {
            body.walked += gone;
        } else if u.goal.is_none() {
            body.walked = 0.0;
        }
        let pose = if convoy {
            0
        } else if u.busy {
            1 + WALK + (beat(u, now) * WORK as f32) as usize % WORK
        } else if body.walked > 0.0 {
            // Une foulée complète tous les 0,75 rayon d'hexagone.
            1 + ((body.walked / 0.75).fract() * WALK as f32) as usize % WALK
        } else {
            0
        };
        let cast = (u.kind, body.cast.1, pose, light, gear);
        if cast != body.cast {
            body.cast = cast;
            mesh.0 = casts.get(cast, &library, &mut meshes);
        }
        let height = relief.floor(to);
        let y = if gone > 2.0 { height } else { at.translation.y + (height - at.translation.y) * (1.0 - (-16.0 * dt).exp()) };
        *at = Transform::from_xyz(to.x, y, to.y).with_rotation(Quat::from_rotation_y(body.turn));
        if convoy {
            (at.rotation, at.scale) = (sway(relief, to, body.turn, body.walked), Vec3::splat(SIZE));
        }

        let chosen = picked.units.contains(&u.id);
        if chosen {
            marks.ring(relief, to, if convoy { 0.72 } else { 0.385 }, Ink::White);
        }
        let part = u.hp as f32 / u.kind.trade().hp as f32;
        let bar = match settings.bars {
            Bars::Always => true,
            Bars::Hurt => part < 1.0,
            Bars::Picked => chosen,
        };
        if bar || chosen {
            let ink = if u.owner == play.me { health(part) } else { Ink::Team(u.owner) };
            marks.bar(camera, vec3(to.x, y + 1.02, to.y), (0.5, 0.06), part, ink);
        }
    }
    for u in play.units().filter(|u| !known.contains(&u.id)) {
        let to = seen(play, u);
        let cast = (u.kind, style(u, age.age), 0, light, Gear::Usual);
        let skin = SKINS[(u.id as usize * 7 + 1) % SKINS.len()];
        let turn = u.id as f32 * 2.4;
        commands.spawn((
            Body { id: u.id, owner: u.owner, cast, turn, walked: 0.0 },
            piece(&paints, casts.get(cast, &library, &mut meshes), TEAMS[usize::from(u.owner)], skin),
            Transform::from_xyz(to.x, relief.floor(to), to.y).with_rotation(Quat::from_rotation_y(turn)).with_scale(large(u)),
        ));
    }
    for event in &play.events {
        let Event::Died(u) = event else { continue };
        if u.owner != play.me && !play.sees(u.x, u.z) {
            continue;
        }
        let to = place(&play.world.map, u.x, u.z);
        let cast = (u.kind, style(u, age.age), 0, light, Gear::Usual);
        let skin = SKINS[(u.id as usize * 7 + 1) % SKINS.len()];
        commands.spawn((
            Fallen(0.0),
            piece(&paints, casts.get(cast, &library, &mut meshes), TEAMS[usize::from(u.owner)], skin),
            Transform::from_xyz(to.x, relief.floor(to), to.y)
                .with_rotation(Quat::from_rotation_y(u.id as f32 * 2.4))
                .with_scale(large(u)),
        ));
    }
}

/// On tombe à la renverse, puis la terre reprend tout.
fn fall(
    mut commands: Commands,
    time: Res<Time<Real>>,
    session: Res<Session>,
    mut all: Query<(Entity, &mut Fallen, &mut Transform)>,
) {
    for (e, mut fallen, mut at) in &mut all {
        let was = fallen.0;
        fallen.0 += time.delta_secs();
        let lean = |t: f32| (t / 0.45).min(1.0).powi(2) * FRAC_PI_2;
        at.rotate_local_x(lean(was) - lean(fallen.0));
        if fallen.0 > 4.0 {
            at.translation.y -= time.delta_secs() * 0.2;
        }
        if fallen.0 > 6.0 || session.play.is_none() {
            commands.entity(e).despawn();
        }
    }
}

pub struct UnitsPlugin;

impl Plugin for UnitsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Casts>().add_systems(Update, (show.after(Hand).after(Posed), fall));
    }
}
