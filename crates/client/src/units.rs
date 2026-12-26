//! Les gens à l'écran : leur marche, leurs gestes, ce qu'ils portent, ce qu'il leur reste de vie.

use std::collections::HashMap;
use std::f32::consts::{FRAC_PI_2, PI, TAU};

use bevy::prelude::*;
use sim::fauna::NOBODY;
use sim::{Event, Good, Kind, Make, Target, Task, Unit};

use crate::camp::{self, Bearer, livery};
use crate::eye::{Eye, Lens, Posed};
use crate::folk::{BRANDISH, Gear, LOOKS, Role, SKINS, WALK, WORK, person};
use crate::game::{GIANT, Isle, Play, Session};
use crate::glory::{Act, Glory};
use crate::hand::{Hand, Picked};
use crate::leisure::Leisure;
use crate::look::Paints;
use crate::look::library::{Library, piece};
use crate::marks::{Ink, Marks, health};
use crate::noel::{Noel, around};
use crate::palette::TEAMS;
use crate::relics;
use crate::relief::place;
use crate::settings::{Bars, Settings};

/// Au-delà, les gens sont dessinés plus simplement.
pub const DETAIL: f32 = 17.0;
/// Un geste de travail, en secondes.
const STROKE: f32 = 0.85;

/// De quoi reconnaître un assemblage : qui, dans quelle pose, et si c'est la version légère.
type Cast = (Role, usize, bool);

#[derive(Component)]
struct Body {
    id: u32,
    owner: u8,
    cast: Cast,
    turn: f32,
    walked: f32,
}

/// Où part la bannière d'un mercenaire, dans son dos.
pub const BACK: Vec3 = Vec3::new(0.0, 0.36, -0.19);

/// Quelqu'un qui vient de tomber.
#[derive(Component)]
struct Fallen(f32);

/// Les assemblages déjà faits. Il y en a trop pour les faire tous d'avance.
#[derive(Resource, Default)]
struct Casts(HashMap<Cast, Handle<Mesh>>);

impl Casts {
    fn get(&mut self, cast: Cast, library: &Library, meshes: &mut Assets<Mesh>) -> Handle<Mesh> {
        let (role, pose, light) = cast;
        self.0.entry(cast).or_insert_with(|| meshes.add(person(library, role, pose, light).mesh())).clone()
    }
}

/// Ce qu'il reste à tourner d'un angle à l'autre, par le plus court.
pub fn to_turn(from: f32, to: f32) -> f32 {
    (to - from + PI).rem_euclid(TAU) - PI
}

/// Ce qu'il reste de vie à cette unité, si l'on veut le savoir.
pub fn health_bar(marks: &mut Marks, (camera, settings, play): (&Transform, &Settings, &Play), u: &Unit, chosen: bool, at: Vec3) {
    let part = u.hp as f32 / u.full() as f32;
    // Celui qui attend ou qui rentre ne se bat pas.
    if livery(u) == NOBODY {
        return;
    }
    let bar = match settings.bars {
        Bars::Always => true,
        Bars::Hurt => part < 1.0,
        Bars::Picked => chosen,
    };
    if bar || chosen {
        let ink = if u.owner == play.me { health(part) } else { Ink::Team(u.owner) };
        marks.bar(camera, at, (0.5, 0.06), part, ink);
    }
}

/// Là où une unité est vue, entre deux pas de simulation.
pub fn seen(play: &Play, u: &Unit) -> Vec2 {
    let at = between(play, u.id, (u.x, u.z)) + play.astray.get(&u.id).copied().unwrap_or_default();
    around(&play.posts, at)
}

pub fn between(play: &Play, id: u32, (x, z): (i32, i32)) -> Vec2 {
    let (x0, z0) = play.was(id).unwrap_or((x, z));
    let at = |x, z| place(&play.world.map, x, z);
    let here = at(x0, z0).lerp(at(x, z), play.part);
    // Le gardien ne passe pas sur un barrage : il l'enjambe.
    if id == GIANT { here } else { play.decks.iter().fold(here, |p, deck| deck.funnel(p)) }
}

/// L'endroit à l'écran de ce que l'on vise.
pub fn spot(play: &Play, on: Target) -> Option<Vec2> {
    let world = &play.world;
    match on {
        Target::Unit(id) => world.unit(id).map(|u| seen(play, u)),
        Target::Beast(id) => world.beast(id).map(|b| between(play, id, (b.x, b.z))),
        Target::Building(id) => play.building(id).or(world.building(id)).map(|b| place(&world.map, b.x, b.z)),
        Target::Node(cell) => {
            let (x, z) = world.land.grid().center(cell as usize);
            Some(place(&world.map, x, z))
        }
        Target::Post(k) => world.posts.get(k as usize).map(|p| place(&world.map, p.x, p.z)),
        Target::Ruin(k) => world.ruins.get(k as usize).map(|r| place(&world.map, r.x, r.z)),
        Target::Giant => play.giant().map(|g| between(play, GIANT, (g.x, g.z))),
    }
}

/// Ce que cette personne a en main, et ce vers quoi elle se tourne quand ses mains travaillent.
fn doing(play: &Play, u: &Unit) -> (Gear, Option<Vec2>) {
    let carried = match u.carried() {
        // Les bras à moitié pleins, on garde son outil.
        Some((good, n)) if !u.busy || n >= 10 => Gear::Load(good),
        _ => Gear::Usual,
    };
    if !u.busy {
        return (carried, None);
    }
    // On dégage les pierres, puis on retourne la terre.
    if let Task::Dig(ruin) = u.task {
        return (if u.id.is_multiple_of(2) { Gear::Pick } else { Gear::Hoe }, relics::wall(play, ruin, u.id));
    }
    let (gear, on) = match u.task {
        // L'un le flatte, l'autre panse sa terre.
        Task::Soothe if u.id.is_multiple_of(2) => (Gear::Hoe, Some(Target::Giant)),
        Task::Soothe => (Gear::Usual, Some(Target::Giant)),
        _ if u.foe.is_some() => (Gear::Usual, u.foe),
        Task::Gather(cell, Good::Wood) => (Gear::Axe, Some(Target::Node(cell))),
        Task::Gather(cell, Good::Food) => (Gear::Usual, Some(Target::Node(cell))),
        // On dépèce à la hache.
        Task::Hunt(id) => (Gear::Axe, Some(Target::Beast(id))),
        Task::Gather(cell, Good::Oil) => (Gear::Hoe, Some(Target::Node(cell))),
        Task::Gather(cell, _) => (Gear::Pick, Some(Target::Node(cell))),
        Task::Build(site) | Task::Mend(site) => (Gear::Hammer, Some(Target::Building(site))),
        Task::Work(_) if let Some(bench) = play.benches.get(&u.id) => return (bench.gear, bench.faces),
        Task::Work(shop) => {
            let field = play.world.building(shop).is_some_and(|b| b.make == Make::Field);
            (if field { Gear::Hoe } else { Gear::Hammer }, Some(Target::Building(shop)))
        }
        _ => (Gear::Usual, None),
    };
    (gear, on.and_then(|on| spot(play, on)))
}

/// Ceux qui vont sur leurs deux jambes. Les autres se montrent ailleurs : voir `convoy` et `riders`.
fn walks(kind: Kind) -> bool {
    matches!(kind, Kind::Settler | Kind::Hunter | Kind::Warrior)
}

/// Son métier, l'époque de son équipement et son allure, sans rien de particulier en main. À Noël, il change de coiffe.
fn role(u: &Unit, noel: &Noel) -> Role {
    Role { merry: noel.on, fame: u.fame, ..Role::new(u.kind, u.age, u.id as usize % LOOKS) }
}

/// Où en est le geste, de 0 à 1.
pub fn beat(u: &Unit, now: f32) -> f32 {
    if u.foe.is_some() {
        // Le coup porte quand l'attente recommence, à la sixième image du geste.
        (1.0 + 5.5 / WORK as f32 - f32::from(u.cool) / f32::from(u.rest())).fract()
    } else {
        (now / STROKE + u.id as f32 * 0.37).fract()
    }
}

#[allow(clippy::too_many_arguments)]
fn show(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    (isle, eye, settings, noel): (Res<Isle>, Res<Eye>, Res<Settings>, Res<Noel>),
    (picked, leisure, glory, paints, library): (Res<Picked>, Res<Leisure>, Res<Glory>, Res<Paints>, Res<Library>),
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
    let mut turns = Vec::new();
    for (e, mut body, mut mesh, mut at) in &mut bodies {
        // Une autre partie a pu commencer avec les mêmes numéros, et un mercenaire change de couleur.
        let Some(u) = play.someone(body.id).filter(|u| (livery(u), u.kind) == (body.owner, body.cast.0.kind)) else {
            turns.push((body.id, body.turn));
            commands.entity(e).despawn();
            continue;
        };
        known.push(body.id);
        let to = seen(play, u);
        let step = to - at.translation.xz();
        let gone = step.length();
        let (gear, toward) = doing(play, u);
        let at_work = play.benches.get(&u.id).filter(|_| u.busy);
        let strays = play.astray.contains_key(&u.id);
        let moving = (u.goal.is_some() || strays) && gone > 0.0005 && gone < 2.0;
        // Sans travail, il fait autre chose.
        let ease = leisure.of(u.id).filter(|_| !moving).map(|e| e.pose(play, (u.id, to), (now, camera.translation.xz())));
        let ease = ease.or_else(|| camp::pose(play, u, now));
        // Un instant de gloire passe avant tout le reste : il nous regarde, et les siens le regardent.
        let held = glory.holds(u.id, now);
        let (feat, toward) = match glory.act(u, to, now) {
            Some(Act::Cheer(pose, _, hero)) if !moving => (Some(pose), Some(hero)),
            Some(Act::Lift(frame)) => (Some(BRANDISH + frame), Some(camera.translation.xz())),
            _ if held => (Some(0), Some(camera.translation.xz())),
            _ => (None, toward.or(ease.and_then(|e| e.1))),
        };
        let want = match toward {
            Some(p) if p.distance_squared(to) > 1e-4 => Some((p.x - to.x).atan2(p.y - to.y)),
            _ if moving => Some(step.x.atan2(step.y)),
            _ => None,
        };
        if let Some(want) = want {
            body.turn += to_turn(body.turn, want) * (1.0 - (-14.0 * dt).exp());
        }
        if moving {
            body.walked += gone;
        } else if u.goal.is_none() {
            body.walked = 0.0;
        }
        let pose = if let Some(feat) = feat {
            feat
        } else if let Some(pose) = at_work.and_then(|b| b.pose(now)) {
            pose
        } else if u.busy && at_work.is_none_or(|b| !b.walks) {
            1 + WALK + (beat(u, now) * WORK as f32) as usize % WORK
        } else if body.walked > 0.0 {
            // Une foulée complète tous les 0,75 rayon d'hexagone.
            1 + ((body.walked / 0.75).fract() * WALK as f32) as usize % WALK
        } else {
            ease.map_or(0, |e| e.0)
        };
        let cast = (Role { gear, ..role(u, &noel) }, pose, light);
        if cast != body.cast {
            body.cast = cast;
            mesh.0 = casts.get(cast, &library, &mut meshes);
        }
        let height = relief.floor(to);
        let y = if gone > 2.0 { height } else { at.translation.y + (height - at.translation.y) * (1.0 - (-16.0 * dt).exp()) };
        *at = Transform::from_xyz(to.x, y, to.y).with_rotation(Quat::from_rotation_y(body.turn));

        let chosen = picked.units.contains(&u.id);
        if chosen {
            marks.ring(relief, to, 0.385, Ink::White);
        }
        health_bar(&mut marks, (camera, &settings, play), u, chosen, vec3(to.x, y + 1.02, to.y));
    }
    for u in play.crowd().filter(|u| walks(u.kind) && !known.contains(&u.id)) {
        let (to, owner) = (seen(play, u), livery(u));
        let cast = (role(u, &noel), 0, light);
        let skin = SKINS[(u.id as usize * 7 + 1) % SKINS.len()];
        let turn = turns.iter().find(|t| t.0 == u.id).map_or_else(|| camp::stance(play, u), |t| t.1);
        let mut body = commands.spawn((
            Body { id: u.id, owner, cast, turn, walked: 0.0 },
            piece(&paints, casts.get(cast, &library, &mut meshes), TEAMS[usize::from(owner)], skin),
            Transform::from_xyz(to.x, relief.floor(to), to.y).with_rotation(Quat::from_rotation_y(turn)),
        ));
        if let Some(bearer) = Bearer::of(u, BACK, 1.0) {
            body.insert(bearer);
        }
    }
    for event in &play.events {
        let Event::Died(u) = event else { continue };
        if !walks(u.kind) || u.owner != play.me && !play.sees(u.x, u.z) {
            continue;
        }
        let to = place(&play.world.map, u.x, u.z);
        let cast = (role(u, &noel), 0, light);
        let skin = SKINS[(u.id as usize * 7 + 1) % SKINS.len()];
        let mut body = commands.spawn((
            Fallen(0.0),
            piece(&paints, casts.get(cast, &library, &mut meshes), TEAMS[usize::from(livery(u))], skin),
            Transform::from_xyz(to.x, relief.floor(to), to.y).with_rotation(Quat::from_rotation_y(u.id as f32 * 2.4)),
        ));
        if let Some(bearer) = Bearer::of(u, BACK, 1.0) {
            body.insert(bearer);
        }
    }
}

/// On tombe à la renverse, puis la terre reprend tout.
fn fall(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    mut all: Query<(Entity, &mut Fallen, &mut Transform)>,
    mut game: Local<u32>,
) {
    let turned = session.turned(&mut game);
    for (e, mut fallen, mut at) in &mut all {
        let was = fallen.0;
        fallen.0 += time.delta_secs();
        let lean = |t: f32| (t / 0.45).min(1.0).powi(2) * FRAC_PI_2;
        at.rotate_local_x(lean(was) - lean(fallen.0));
        if fallen.0 > 4.0 {
            at.translation.y -= time.delta_secs() * 0.2;
        }
        if fallen.0 > 6.0 || turned {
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
