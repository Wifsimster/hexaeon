//! Les bâtiments à l'écran : leurs chantiers, leurs ruines, celui que l'on s'apprête à poser, et les traits qui volent.

use std::collections::HashMap;

use bevy::light::NotShadowCaster;
use bevy::mesh::MeshTag;
use bevy::prelude::*;
use sim::grid::HEX;
use sim::{Biome, Building, Event, Make, Target};

use crate::eye::{Eye, Lens, Posed};
use crate::game::{Isle, Play, Session};
use crate::hand::{Hand, Mode, Picked, facing};
use crate::land::Flame;
use crate::look::library::{Library, SIZE, piece, tag};
use crate::look::snow::coat;
use crate::look::{Paint, Paints};
use crate::marks::{Ink, Marks, health};
use crate::palette::TEAMS;
use crate::pose;
use crate::relief::{Relief, dice, place, unplace};
use crate::settings::{Bars, Settings};
use crate::units::spot;

/// Au-delà, les bâtiments sont dessinés plus simplement.
const DETAIL: f32 = 30.0;
/// Le foyer brûle à cet endroit de son modèle, en tuiles. Voir `HEARTH_FIRE` dans `tools/models/buildings.ts`.
pub const FIRE: Vec3 = Vec3::new(0.43, 0.04, 0.37);
/// Combien de temps restent des ruines.
const RUIN: f32 = 24.0;
const WHITE: u32 = 0xff_ffff;

/// Le rayon d'un bâtiment, en rayons d'hexagone.
pub fn radius(make: Make) -> f32 {
    make.plan().radius as f32 / HEX as f32
}

/// Sa hauteur, pour le désigner et pour poser sa barre de vie. Celles de la prairie, de la forêt, du marais, de la montagne,
/// du volcan et de la côte, relevées sur les modèles, fanions à part.
pub fn tall(make: Make, ground: Biome) -> f32 {
    let all = match make {
        Make::Hearth => [2.4, 3.1, 2.4, 2.7, 2.4, 2.4],
        Make::Hut => [1.7, 1.7, 1.7, 1.5, 1.5, 1.7],
        Make::Store => [1.5, 1.9, 1.7, 1.5, 1.3, 1.4],
        Make::Field => [0.7, 0.8, 0.7, 0.8, 0.8, 0.8],
        Make::Workshop => [1.5, 1.9, 1.7, 1.6, 1.7, 1.7],
        Make::Smelter => [1.9, 1.6, 1.6, 2.2, 1.6, 1.5],
        Make::Camp => [1.9, 2.5, 1.7, 1.7, 1.6, 1.7],
        Make::Barracks => [1.7, 1.6, 1.7, 1.8, 1.6, 1.7],
        Make::Tower => [3.1, 4.1, 3.5, 3.5, 3.3, 3.5],
        Make::Market => [1.6, 1.9, 1.5, 1.5, 1.5, 1.7],
    };
    all[ground as usize]
}

fn name(make: Make) -> &'static str {
    match make {
        Make::Hearth => "hearth",
        Make::Hut => "hut",
        Make::Store => "store",
        Make::Field => "field",
        Make::Workshop => "workshop",
        Make::Smelter => "smelter",
        Make::Camp => "camp",
        Make::Barracks => "barracks",
        Make::Tower => "tower",
        Make::Market => "market",
    }
}

/// Le nom d'une étape d'un bâtiment sur ce terrain. Ceux de la prairie n'ont pas de suffixe.
fn stage(what: &str, make: Make, ground: Biome, form: u32) -> String {
    let land = match ground {
        // On ne naît pas au bord de l'eau : ce foyer-là n'a pas été dessiné.
        Biome::Coast if make == Make::Hearth => "",
        Biome::Meadow => "",
        Biome::Forest => ".forest",
        Biome::Marsh => ".marsh",
        Biome::Mountain => ".mountain",
        Biome::Volcano => ".volcano",
        Biome::Coast => ".coast",
    };
    format!("{what}:{}{land}{form}", name(make))
}

/// Le modèle d'un bâtiment fini, tel qu'on le fait sur ce terrain.
pub fn shape(make: Make, ground: Biome, form: u32) -> String {
    stage("make", make, ground, form)
}

/// Un village n'a pas deux huttes pareilles côte à côte.
fn form(make: Make, id: u32) -> u32 {
    if make == Make::Hut { id % 3 } else { 0 }
}

fn model(b: &Building) -> String {
    let part = b.built as f32 / b.whole() as f32;
    match part {
        p if p >= 1.0 => shape(b.make, b.ground, form(b.make, b.id)),
        p => stage("site", b.make, b.ground, u32::from(p >= 0.4)),
    }
}

#[derive(Component)]
struct House {
    id: u32,
    model: String,
    light: bool,
    /// Depuis quand il a cette forme : il s'étire un peu en la prenant.
    age: f32,
    /// Combien de flammes le rongent.
    blaze: usize,
}

/// Un feu qui ronge un bâtiment, enfant de celui-ci.
#[derive(Component)]
struct Blaze;

#[derive(Component)]
struct Ruin(f32);

/// Une bouffée de poussière : sa vitesse et son âge.
#[derive(Component)]
struct Puff(Vec3, f32);

#[derive(Component)]
struct Preview(Make, Biome);

#[derive(Component)]
struct RallyFlag;

#[derive(Component)]
struct Shaft;

#[derive(Resource)]
struct Dust {
    ball: Handle<Mesh>,
    tan: Handle<StandardMaterial>,
}

fn prepare(mut commands: Commands, mut meshes: ResMut<Assets<Mesh>>, mut materials: ResMut<Assets<StandardMaterial>>) {
    let ball = meshes.add(Sphere::new(1.0).mesh().ico(2).expect("une petite boule"));
    let tan = materials.add(StandardMaterial {
        base_color: Color::srgb_u8(226, 208, 176).with_alpha(0.75),
        alpha_mode: AlphaMode::Blend,
        perceptual_roughness: 1.0,
        ..default()
    });
    commands.insert_resource(Dust { ball, tan });
}

/// Une couronne de poussière, quand quelque chose se pose ou s'écroule.
fn dust(commands: &mut Commands, stuff: &Dust, at: Vec3, far: f32, count: u32) {
    for k in 0..count {
        let a = (k as f32 + dice(k * 7 + 3)) / count as f32 * std::f32::consts::TAU;
        let way = vec3(a.sin(), 0.0, a.cos());
        let place = Transform::from_translation(at + way * far * (0.7 + 0.3 * dice(k + 11)) + Vec3::Y * 0.12);
        let push = way * (0.7 + dice(k * 3) * 0.8) + Vec3::Y * (0.35 + dice(k * 5) * 0.5);
        commands.spawn((
            Puff(push, dice(k * 13) * 0.15),
            Mesh3d(stuff.ball.clone()),
            MeshMaterial3d(stuff.tan.clone()),
            place.with_scale(Vec3::ZERO),
            NotShadowCaster,
        ));
    }
}

fn drift(mut commands: Commands, time: Res<Time<Real>>, mut all: Query<(Entity, &mut Puff, &mut Transform)>) {
    let dt = time.delta_secs().min(0.05);
    for (e, mut puff, mut at) in &mut all {
        puff.1 += dt / 0.9;
        let slow = (-2.6 * dt).exp();
        puff.0 *= slow;
        at.translation += puff.0 * dt;
        // Elle gonfle vite puis se défait.
        let t = puff.1;
        at.scale = Vec3::splat(0.34 * (t * 6.0).min(1.0) * (1.0 - t).max(0.0).sqrt());
        if t >= 1.0 {
            commands.entity(e).despawn();
        }
    }
}

fn stand(relief: &Relief, play: &Play, (x, z): (i32, i32), turn: u8) -> Transform {
    upright(relief, place(&play.world.map, x, z), facing(turn))
}

fn upright(relief: &Relief, p: Vec2, angle: f32) -> Transform {
    Transform::from_xyz(p.x, relief.floor(p) - 0.02, p.y)
        .with_rotation(Quat::from_rotation_y(angle))
        .with_scale(Vec3::splat(SIZE))
}

#[allow(clippy::too_many_arguments)]
fn raise(
    mut commands: Commands,
    time: Res<Time<Real>>,
    session: Res<Session>,
    (isle, eye, stuff, paints): (Res<Isle>, Res<Eye>, Res<Dust>, Res<Paints>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut houses: Query<(Entity, &mut House, &mut Mesh3d, &mut Transform, &mut MeshTag)>,
    blazes: Query<(Entity, &ChildOf), With<Blaze>>,
    remains: Query<Entity, Or<(With<Ruin>, With<Puff>)>>,
    mut game: Local<u32>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        houses.iter().map(|h| h.0).chain(&remains).for_each(|e| commands.entity(e).despawn());
        return;
    };
    let world = &play.world;
    let light = eye.far > DETAIL;
    if *game != session.games {
        *game = session.games;
        houses.iter().map(|h| h.0).chain(&remains).for_each(|e| commands.entity(e).despawn());
        return;
    }
    let mut mesh = |model: &str, light: bool| library.mesh(&format!("{model}{}", if light { "~" } else { "" }), &mut meshes);
    let mut known = Vec::with_capacity(world.buildings.len());
    for (e, mut house, mut shape, mut at, mut dye) in &mut houses {
        let Some(b) = play.building(house.id) else {
            commands.entity(e).despawn();
            continue;
        };
        known.push(b.id);
        dye.set_if_neq(tag(TEAMS[usize::from(b.owner)], coat(world, b)));
        let now = model(b);
        if now != house.model {
            dust(&mut commands, &stuff, at.translation, radius(b.make), 9);
            (house.model, house.age) = (now, 0.0);
            shape.0 = mesh(&house.model, light);
            house.light = light;
        }
        if light != house.light {
            house.light = light;
            shape.0 = mesh(&house.model, light);
        }
        if house.age < 1.0 {
            house.age = (house.age + time.delta_secs() / 0.5).min(1.0);
            let left = 1.0 - house.age;
            let bounce = left * left * (house.age * 11.0).cos();
            at.scale = vec3(1.0 + bounce * 0.1, 1.0 - bounce * 0.28, 1.0 + bounce * 0.1) * SIZE;
        }
        // Un bâtiment touché à moitié prend feu.
        let part = b.hp as f32 / b.make.plan().hp as f32;
        let blaze = if !b.done() || part > 0.5 { 0 } else { 1 + ((0.5 - part) * 6.0) as usize };
        if blaze != house.blaze {
            house.blaze = blaze;
            blazes.iter().filter(|(_, on)| on.parent() == e).for_each(|(f, _)| commands.entity(f).despawn());
            let flame = mesh("flame", false);
            let high = tall(b.make, b.ground) / SIZE;
            commands.entity(e).with_children(|p| {
                for k in 0..blaze as u32 {
                    let s = b.id * 31 + k * 7;
                    let a = dice(s) * std::f32::consts::TAU;
                    let far = 0.2 + dice(s + 1) * 0.28;
                    let spot = Transform::from_xyz(a.sin() * far, high * (0.45 + dice(s + 2) * 0.3), a.cos() * far);
                    p.spawn((
                        Blaze,
                        Flame::new(s as f32, 1.0),
                        piece(&paints, flame.clone(), WHITE, WHITE),
                        spot,
                        NotShadowCaster,
                    ));
                }
            });
        }
    }
    for b in play.buildings().filter(|b| !known.contains(&b.id)) {
        let (at, model) = (stand(relief, play, (b.x, b.z), b.turn), model(b));
        let shape = mesh(&model, light);
        // Celui que l'on découvre était déjà là.
        let fresh = play.events.contains(&Event::Placed(b.id));
        if fresh {
            dust(&mut commands, &stuff, at.translation, radius(b.make), 12);
        }
        let house = House { id: b.id, model, light, age: if fresh { 0.0 } else { 1.0 }, blaze: 0 };
        let look = piece(&paints, shape, TEAMS[usize::from(b.owner)], coat(world, b));
        let mut house = commands.spawn((house, look, at));
        if b.make == Make::Hearth {
            let flame = mesh("flame", false);
            house.with_children(|p| {
                let look = piece(&paints, flame, WHITE, WHITE);
                p.spawn((Flame::new(b.id as f32, 0.8), look, Transform::from_translation(FIRE), NotShadowCaster));
            });
        }
    }
    for event in &play.events {
        let Event::Fell(b) = event else { continue };
        if !play.watches(b) {
            continue;
        }
        let at = stand(relief, play, (b.x, b.z), b.turn);
        dust(&mut commands, &stuff, at.translation, radius(b.make) * 0.6, 16);
        if b.done() {
            let size = SIZE * radius(b.make) / 0.95;
            let shape = mesh(&format!("ruin{}", b.id % 2), false);
            commands.spawn((
                Ruin(0.0),
                piece(&paints, shape, TEAMS[usize::from(b.owner)], WHITE),
                at.with_scale(Vec3::splat(size)),
            ));
        }
    }
}

/// La terre reprend les ruines.
fn crumble(mut commands: Commands, time: Res<Time<Real>>, mut all: Query<(Entity, &mut Ruin, &mut Transform)>) {
    for (e, mut ruin, mut at) in &mut all {
        ruin.0 += time.delta_secs();
        if ruin.0 > RUIN - 4.0 {
            at.translation.y -= time.delta_secs() * 0.16;
        }
        if ruin.0 > RUIN {
            commands.entity(e).despawn();
        }
    }
}

/// Ce que l'on marque autour des bâtiments : choisis, abîmés, en chantier, ou sur le point d'être posés.
fn mark(
    session: Res<Session>,
    isle: Res<Isle>,
    settings: Res<Settings>,
    picked: Res<Picked>,
    mut marks: ResMut<Marks>,
    camera: Query<&Transform, With<Lens>>,
) {
    let (Some(play), Some(relief), Ok(camera)) = (&session.play, &isle.relief, camera.single()) else { return };
    let world = &play.world;
    for b in play.buildings() {
        let at = place(&world.map, b.x, b.z);
        let chosen = picked.buildings.contains(&b.id);
        if chosen {
            marks.circle(relief, at, radius(b.make) + 0.12, Ink::White);
            if let Some(guard) = b.make.guard().filter(|_| b.make == Make::Tower) {
                marks.circle(relief, at, guard.range as f32 / HEX as f32, Ink::Team(b.owner));
            }
        }
        let part = b.hp as f32 / b.make.plan().hp as f32;
        let bar = match settings.bars {
            Bars::Always => true,
            Bars::Hurt => part < 1.0,
            Bars::Picked => false,
        };
        let over = vec3(at.x, relief.floor(at) + tall(b.make, b.ground) + 0.25, at.y);
        let wide = radius(b.make) * 1.1;
        if !b.done() && b.owner == play.me {
            marks.bar(camera, over, (wide, 0.1), b.built as f32 / b.whole() as f32, Ink::White);
        } else if chosen || bar || picked.look == Some(Target::Building(b.id)) {
            let ink = if b.owner == play.me { health(part) } else { Ink::Team(b.owner) };
            marks.bar(camera, over, (wide, 0.1), part, ink);
        }
    }
    let Some(ghost) = picked.ghost else { return };
    let at = ghost.at;
    let (r, ink) = (radius(ghost.make), if ghost.no.is_some() { Ink::Bad } else { Ink::Good });
    marks.disc(relief, at, r, ink);
    marks.circle(relief, at, r, ink);
    let front = vec2(ghost.angle.sin(), ghost.angle.cos());
    marks.arrow(relief, at + front * (r + 0.42), ghost.angle, 0.42, if ghost.no.is_some() { ink } else { Ink::White });
    if ghost.held {
        marks.line(relief, at + front * (r + 0.7), at + front * (r + 0.7).max(ghost.aim.distance(at)), Ink::White);
    } else if ghost.aim.distance(at) > r {
        // L'aimant l'a emmené plus loin : un fil le relie à la souris.
        marks.ring(relief, ghost.aim, 0.16, Ink::White);
        marks.line(relief, ghost.aim, at + (ghost.aim - at).normalize_or_zero() * r, Ink::White);
    }
    if let Some((depot, far)) = pose::haul(play, ghost.make, (ghost.x, ghost.z)).filter(|_| ghost.no.is_none()) {
        let to = place(&world.map, depot.x, depot.z);
        let way = (to - at).normalize_or_zero();
        let ink = if far { Ink::Warn } else { Ink::Good };
        marks.line(relief, at + way * r, to - way * radius(depot.make), ink);
        marks.circle(relief, to, radius(depot.make) + 0.12, ink);
    }
    if let Some(guard) = ghost.make.guard() {
        marks.circle(relief, at, guard.range as f32 / HEX as f32, ink);
    }
    // Les voisins : on voit d'où vient la gêne.
    for b in play.buildings() {
        let p = place(&world.map, b.x, b.z);
        if p.distance(at) < r + radius(b.make) + 1.4 {
            marks.circle(relief, p, radius(b.make), Ink::White);
        }
    }
}

/// Le bâtiment que l'on tient au bout de la souris.
#[allow(clippy::too_many_arguments)]
fn haunt(
    mut commands: Commands,
    session: Res<Session>,
    (isle, picked, paints): (Res<Isle>, Res<Picked>, Res<Paints>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut shown: Query<(Entity, &Preview, &mut Transform, &mut MeshMaterial3d<Paint>)>,
) {
    let ghost = picked.ghost.filter(|_| matches!(picked.mode, Mode::Place(_)));
    let (Some(play), Some(relief), Some(ghost)) = (&session.play, &isle.relief, ghost) else {
        shown.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    let mut at = upright(relief, ghost.at, ghost.angle);
    at.translation.y += 0.06;
    let paint = &paints.ghost[usize::from(ghost.no.is_some())];
    // Il prend la forme du terrain que l'on survole.
    let ground = picked.ground;
    let mut there = false;
    for (e, preview, mut old, mut worn) in &mut shown {
        if (preview.0, preview.1) == (ghost.make, ground) {
            there = true;
            old.set_if_neq(at);
            if worn.0 != *paint {
                worn.0 = paint.clone();
            }
        } else {
            commands.entity(e).despawn();
        }
    }
    if !there {
        let shape = library.mesh(&shape(ghost.make, ground, 0), &mut meshes);
        let look = (Mesh3d(shape), MeshMaterial3d(paint.clone()), tag(TEAMS[usize::from(play.me)], WHITE));
        commands.spawn((Preview(ghost.make, ground), look, at, NotShadowCaster));
    }
}

/// Le fanion de ralliement des bâtiments choisis.
#[allow(clippy::too_many_arguments)]
fn rally(
    mut commands: Commands,
    session: Res<Session>,
    (isle, picked, paints): (Res<Isle>, Res<Picked>, Res<Paints>),
    mut marks: ResMut<Marks>,
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut flags: Query<(Entity, &mut Transform), With<RallyFlag>>,
) {
    let mut wanted: Vec<Vec2> = Vec::new();
    if let (Some(play), Some(relief)) = (&session.play, &isle.relief) {
        for b in picked.buildings.iter().filter_map(|id| play.world.building(*id)) {
            let Some(to) = b.rally else { continue };
            let from = place(&play.world.map, b.x, b.z);
            let to = to.on.and_then(|on| spot(play, on)).unwrap_or(place(&play.world.map, to.x, to.z));
            let way = (to - from).normalize_or_zero();
            marks.line(relief, from + way * radius(b.make), to, Ink::White);
            if !wanted.contains(&to) {
                wanted.push(to);
            }
        }
        let mut left = wanted.iter();
        let stand = |p: Vec2| Transform::from_xyz(p.x, relief.floor(p), p.y).with_scale(Vec3::splat(SIZE * 0.8));
        for (e, mut at) in &mut flags {
            match left.next() {
                Some(p) => *at = stand(*p),
                None => commands.entity(e).despawn(),
            }
        }
        for p in left {
            let look = piece(&paints, library.mesh("banner", &mut meshes), TEAMS[usize::from(play.me)], WHITE);
            commands.spawn((RallyFlag, look, stand(*p)));
        }
    } else {
        flags.iter().for_each(|(e, _)| commands.entity(e).despawn());
    }
}

/// Les traits en vol, du bras ou de la tour jusqu'à leur cible.
#[allow(clippy::too_many_arguments)]
fn fly(
    mut commands: Commands,
    session: Res<Session>,
    (isle, paints): (Res<Isle>, Res<Paints>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut shafts: Query<(&mut Transform, &mut Visibility), With<Shaft>>,
    mut ends: Local<HashMap<Target, Vec2>>,
) {
    let mut flying: Vec<Transform> = Vec::new();
    if let (Some(play), Some(relief)) = (&session.play, &isle.relief) {
        let world = &play.world;
        for a in &world.arrows {
            // La cible peut tomber avant que le trait n'arrive : il finit là où elle était.
            if let Some(at) = spot(play, a.on) {
                ends.insert(a.on, at);
            }
            let Some(&to) = ends.get(&a.on) else { continue };
            let from = place(&world.map, a.from.0, a.from.1);
            let high = match a.by {
                Target::Building(id) => world.building(id).map_or(1.5, |b| tall(b.make, b.ground) * 0.75),
                _ => 0.6,
            };
            let deep = if matches!(a.on, Target::Building(_)) { 0.7 } else { 0.4 };
            let point = |t: f32| {
                let p = from.lerp(to, t);
                let y = (relief.floor(from) + high).lerp(relief.floor(to) + deep, t);
                vec3(p.x, y + from.distance(to) * 0.5 * t * (1.0 - t), p.y)
            };
            let long = (a.land - a.start).max(1) as f32;
            let t = ((world.tick.saturating_sub(a.start) as f32 - 1.0 + play.part) / long).clamp(0.0, 1.0);
            let (x, z) = unplace(&world.map, point(t).xz());
            if !play.sees(x, z) {
                continue;
            }
            let way = point(t + 0.02) - point(t - 0.02);
            let turn = Quat::from_rotation_arc(Vec3::Y, way.normalize_or(Vec3::Y));
            flying.push(Transform::from_translation(point(t)).with_rotation(turn).with_scale(Vec3::splat(SIZE * 0.8)));
        }
        if world.arrows.is_empty() {
            ends.clear();
        }
    }
    let mut left = flying.into_iter();
    for (mut at, mut seen) in &mut shafts {
        if let Some(place) = left.next() {
            *at = place;
            seen.set_if_neq(Visibility::Inherited);
        } else {
            seen.set_if_neq(Visibility::Hidden);
        }
    }
    for place in left {
        let name = if library.has("javelin") { "javelin" } else { "spear" };
        let look = piece(&paints, library.mesh(name, &mut meshes), WHITE, WHITE);
        commands.spawn((Shaft, look, place, NotShadowCaster));
    }
}

pub struct TownPlugin;

impl Plugin for TownPlugin {
    fn build(&self, app: &mut App) {
        let after = (raise, crumble, drift, mark, haunt, rally, fly).after(Hand).after(Posed);
        app.add_systems(Startup, prepare).add_systems(Update, after);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_building_is_drawn_on_every_ground() {
        let library = Library::default();
        for (make, ground) in Make::ALL.into_iter().flat_map(|m| Biome::ALL.map(|g| (m, g))) {
            let forms = (0..6).map(|id| shape(make, ground, form(make, id)));
            for model in forms.chain([0, 1].map(|step| stage("site", make, ground, step))) {
                assert!(library.has(&model) && library.has(&format!("{model}~")), "{model}");
            }
        }
    }
}
