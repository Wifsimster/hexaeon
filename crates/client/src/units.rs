//! Les unités à l'écran, et la main du joueur : choisir, grouper, envoyer.

use std::collections::HashMap;
use std::f32::consts::TAU;

use bevy::asset::RenderAssetUsages;
use bevy::input::keyboard::Key;
use bevy::light::NotShadowCaster;
use bevy::mesh::PrimitiveTopology;
use bevy::prelude::*;
use bevy::window::PrimaryWindow;
use sim::{Command, Kind};

use crate::eye::{Eye, Posed};
use crate::folk::{Gear, LOOKS, POSES, SKINS, WALK, person};
use crate::game::{Isle, Play, Session};
use crate::look::Paints;
use crate::look::library::{Library, piece};
use crate::palette::{TEAMS, rgb};
use crate::relief::{place, unplace};
use crate::ui::{Look, OverUi};

/// Un geste plus court que cela est un clic, en pixels.
const CLICK: f32 = 6.0;
/// Une unité se choisit en visant à moins de tant de pixels.
const AIM: f32 = 30.0;
const TWICE: f32 = 0.32;
/// Au-delà, les gens sont dessinés plus simplement.
const DETAIL: f32 = 17.0;

#[derive(Resource, Default)]
pub struct Picked {
    pub units: Vec<u32>,
    groups: [Vec<u32>; 9],
    /// Le prochain clic gauche donne la destination.
    pub aiming: bool,
    pub drag: Option<Vec2>,
    last: Option<(f32, u32)>,
    recalled: Option<(f32, usize)>,
}

impl Picked {
    pub fn all(&mut self, play: &Play) {
        self.units = play.world.units.iter().filter(|u| u.owner == play.me).map(|u| u.id).collect();
    }
}

#[derive(Component)]
struct Body {
    id: u32,
    model: (u8, Kind),
    pose: usize,
    light: bool,
    turn: f32,
    walked: f32,
}

#[derive(Component)]
struct Halo;

#[derive(Component)]
struct Flag(f32);

#[derive(Resource)]
struct Casts {
    /// Par métier, allure, pose, puis de près ou de loin.
    bodies: HashMap<(Kind, usize, usize, bool), Handle<Mesh>>,
    halo: Handle<Mesh>,
    flag: Handle<Mesh>,
    white: Handle<StandardMaterial>,
    accent: Handle<StandardMaterial>,
}

/// L'anneau posé au sol sous une unité, ou là où on l'envoie.
fn ring(inner: f32, outer: f32) -> Mesh {
    const SIDES: usize = 32;
    let corner = |k: usize, r: f32| {
        let a = k as f32 / SIDES as f32 * TAU;
        [a.sin() * r, 0.0, a.cos() * r]
    };
    let side = |k| [(k, inner), (k, outer), (k + 1, outer), (k, inner), (k + 1, outer), (k + 1, inner)];
    let pos: Vec<[f32; 3]> = (0..SIDES).flat_map(side).map(|(k, r)| corner(k, r)).collect();
    Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::default())
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, vec![[0.0, 1.0, 0.0]; pos.len()])
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, pos)
}

fn prepare(
    mut commands: Commands,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    (look, library): (Res<Look>, Res<Library>),
) {
    let mut bodies = HashMap::new();
    for kind in Kind::ALL {
        for (which, pose, light) in (0..LOOKS).flat_map(|l| (0..POSES).flat_map(move |p| [(l, p, false), (l, p, true)])) {
            bodies.insert((kind, which, pose, light), meshes.add(person(&library, kind, which, pose, light, Gear::Usual).mesh()));
        }
    }
    // L'étalonnage de l'image assombrit un peu : ces marques doivent rester franches.
    let mut bright = |color: Color| {
        let base_color = Color::LinearRgba(color.to_linear() * 1.5);
        materials.add(StandardMaterial { base_color, unlit: true, fog_enabled: false, ..default() })
    };
    commands.insert_resource(Casts {
        bodies,
        halo: meshes.add(ring(0.33, 0.385)),
        flag: meshes.add(ring(0.42, 0.55)),
        white: bright(Color::WHITE),
        accent: bright(rgb(look.accent())),
    });
}

/// Là où une unité est vue, entre deux pas de simulation.
fn seen(play: &Play, k: usize) -> Vec2 {
    let u = &play.world.units[k];
    let (x0, z0) = play.before.get(k).copied().unwrap_or((u.x, u.z));
    let at = |x, z| place(&play.world.map, x, z);
    at(x0, z0).lerp(at(u.x, u.z), play.part)
}

fn show(
    mut commands: Commands,
    time: Res<Time<Real>>,
    session: Res<Session>,
    (isle, eye): (Res<Isle>, Res<Eye>),
    (picked, casts, paints): (Res<Picked>, Res<Casts>, Res<Paints>),
    mut bodies: Query<(Entity, &mut Body, &mut Mesh3d, &mut Transform, &Children)>,
    mut halos: Query<&mut Visibility, With<Halo>>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        for (e, ..) in &bodies {
            commands.entity(e).despawn();
        }
        return;
    };
    let dt = time.delta_secs().min(0.1);
    let light = eye.far > DETAIL;
    let units = &play.world.units;
    let index: HashMap<u32, usize> = units.iter().enumerate().map(|(k, u)| (u.id, k)).collect();
    let mut known = Vec::with_capacity(units.len());
    for (e, mut body, mut mesh, mut at, children) in &mut bodies {
        // Une autre partie a pu commencer avec les mêmes numéros.
        let same = index.get(&body.id).filter(|&&k| (units[k].owner, units[k].kind) == body.model);
        let Some(&k) = same else {
            commands.entity(e).despawn();
            continue;
        };
        known.push(body.id);
        let u = &units[k];
        let to = seen(play, k);
        let step = to - at.translation.xz();
        let gone = step.length();
        let moving = u.goal.is_some() && gone > 0.0005 && gone < 2.0;
        if moving {
            let want = step.x.atan2(step.y);
            let gap = (want - body.turn + std::f32::consts::PI).rem_euclid(std::f32::consts::TAU) - std::f32::consts::PI;
            body.turn += gap * (1.0 - (-14.0 * dt).exp());
            body.walked += gone;
        } else if u.goal.is_none() {
            body.walked = 0.0;
        }
        // Une foulée complète tous les 0,75 rayon d'hexagone.
        let pose = ((body.walked / 0.75).fract() * WALK as f32) as usize % WALK + 1;
        let pose = if body.walked == 0.0 { 0 } else { pose };
        if (pose, light) != (body.pose, body.light) {
            (body.pose, body.light) = (pose, light);
            mesh.0 = casts.bodies[&(body.model.1, body.id as usize % LOOKS, pose, light)].clone();
        }
        let height = relief.floor(to);
        let y = if gone > 2.0 { height } else { at.translation.y + (height - at.translation.y) * (1.0 - (-16.0 * dt).exp()) };
        *at = Transform::from_xyz(to.x, y, to.y).with_rotation(Quat::from_rotation_y(body.turn));
        let chosen = picked.units.contains(&u.id);
        for child in children {
            if let Ok(mut halo) = halos.get_mut(*child) {
                halo.set_if_neq(if chosen { Visibility::Inherited } else { Visibility::Hidden });
            }
        }
    }
    for (k, u) in units.iter().enumerate().filter(|(_, u)| !known.contains(&u.id)) {
        let to = seen(play, k);
        let model = (u.owner, u.kind);
        let mesh = casts.bodies[&(u.kind, u.id as usize % LOOKS, 0, light)].clone();
        let skin = SKINS[(u.id as usize * 7 + 1) % SKINS.len()];
        let turn = u.id as f32 * 2.4;
        commands
            .spawn((
                Body { id: u.id, model, pose: 0, light, turn, walked: 0.0 },
                piece(&paints, mesh, TEAMS[usize::from(u.owner)], skin),
                Transform::from_xyz(to.x, relief.floor(to), to.y).with_rotation(Quat::from_rotation_y(turn)),
            ))
            .with_children(|c| {
                let lift = Transform::from_xyz(0.0, 0.07, 0.0);
                c.spawn((
                    Halo,
                    Mesh3d(casts.halo.clone()),
                    MeshMaterial3d(casts.white.clone()),
                    lift,
                    Visibility::Hidden,
                    NotShadowCaster,
                ));
            });
    }
}

/// Envoie les unités choisies, et marque l'endroit.
pub fn send(session: &mut Session, picked: &Picked, to: Vec2, commands: &mut Commands) {
    let Some(play) = &session.play else { return };
    if picked.units.is_empty() || play.desync {
        return;
    }
    let map = play.world.map.clone();
    let (x, z) = unplace(&map, to);
    session.command(Command::Move { units: picked.units.clone(), x, z });
    commands.queue(move |world: &mut World| {
        let casts = world.resource::<Casts>();
        let (mesh, paint) = (casts.flag.clone(), casts.accent.clone());
        let y = world.resource::<Isle>().relief.as_ref().map_or(0.0, |r| r.floor(to));
        let at = Transform::from_xyz(to.x, y + 0.08, to.y);
        world.spawn((Flag(0.0), Mesh3d(mesh), MeshMaterial3d(paint), at, NotShadowCaster));
    });
}

fn fade(mut commands: Commands, time: Res<Time<Real>>, mut flags: Query<(Entity, &mut Flag, &mut Transform)>) {
    for (e, mut flag, mut at) in &mut flags {
        flag.0 += time.delta_secs() / 0.5;
        at.scale = Vec3::splat((1.0 - flag.0).max(0.0));
        if flag.0 >= 1.0 {
            commands.entity(e).despawn();
        }
    }
}

/// Une touche, quelle que soit la disposition du clavier.
pub fn letter(keys: &ButtonInput<Key>, c: char) -> bool {
    let is = |c: String| keys.just_pressed(Key::Character(c.into()));
    is(c.to_lowercase().to_string()) || is(c.to_uppercase().to_string())
}

const DIGITS: [KeyCode; 9] = [
    KeyCode::Digit1,
    KeyCode::Digit2,
    KeyCode::Digit3,
    KeyCode::Digit4,
    KeyCode::Digit5,
    KeyCode::Digit6,
    KeyCode::Digit7,
    KeyCode::Digit8,
    KeyCode::Digit9,
];

#[allow(clippy::too_many_arguments)]
fn hand(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (mut session, mut picked, mut eye): (ResMut<Session>, ResMut<Picked>, ResMut<Eye>),
    (over, isle): (Res<OverUi>, Res<Isle>),
    (buttons, keys, letters): (Res<ButtonInput<MouseButton>>, Res<ButtonInput<KeyCode>>, Res<ButtonInput<Key>>),
    window: Query<&Window, With<PrimaryWindow>>,
    camera: Query<(&Camera, &GlobalTransform), With<Camera3d>>,
) {
    let (Ok(window), Ok((camera, from))) = (window.single(), camera.single()) else { return };
    let now = time.elapsed_secs();
    let Some(play) = &session.play else {
        *picked = Picked::default();
        return;
    };
    let shift = keys.any_pressed([KeyCode::ShiftLeft, KeyCode::ShiftRight]);
    let ctrl = keys.any_pressed([KeyCode::ControlLeft, KeyCode::ControlRight]);

    if letter(&letters, 'a') {
        picked.all(play);
    }
    if letter(&letters, 'm') && !picked.units.is_empty() {
        picked.aiming = !picked.aiming;
    }
    for (g, _) in DIGITS.into_iter().enumerate().filter(|(_, k)| keys.just_pressed(*k)) {
        if ctrl {
            picked.groups[g] = picked.units.clone();
        } else if !picked.groups[g].is_empty() {
            picked.units = picked.groups[g].clone();
            // Deux fois de suite : on va les voir.
            if picked.recalled.is_some_and(|(t, k)| k == g && now - t < TWICE) {
                let spots: Vec<Vec2> = (0..play.world.units.len())
                    .filter(|&k| picked.units.contains(&play.world.units[k].id))
                    .map(|k| seen(play, k))
                    .collect();
                eye.go(spots.iter().sum::<Vec2>() / spots.len().max(1) as f32);
            }
            picked.recalled = Some((now, g));
        }
    }

    let cursor = window.cursor_position();
    let world_at = |at: Vec2| isle.relief.as_ref()?.hit(camera.viewport_to_world(from, at).ok()?);
    // Les miennes, là où on les voit à l'écran.
    let mine = || {
        play.world.units.iter().enumerate().filter(|(_, u)| u.owner == play.me).filter_map(|(k, u)| {
            let at = seen(play, k);
            let chest = vec3(at.x, isle.relief.as_ref()?.floor(at) + 0.45, at.y);
            Some((u.id, u.kind, camera.world_to_viewport(from, chest).ok()?))
        })
    };

    let mut order = None;
    if letter(&letters, 's') && !picked.units.is_empty() {
        order = Some(Command::Stop { units: picked.units.clone() });
    }
    let mut to = None;
    if buttons.just_pressed(MouseButton::Left)
        && !over.0
        && let Some(at) = cursor
    {
        if picked.aiming {
            picked.aiming = false;
            to = world_at(at);
        } else {
            picked.drag = Some(at);
        }
    }
    if buttons.just_released(MouseButton::Left)
        && let Some(start) = picked.drag.take()
    {
        let end = cursor.unwrap_or(start);
        let mut chosen: Vec<u32> = if start.distance(end) > CLICK {
            let area = Rect::from_corners(start, end);
            mine().filter(|(.., at)| area.contains(*at)).map(|(id, ..)| id).collect()
        } else {
            let near = mine().map(|(id, kind, at)| (at.distance(end), id, kind)).filter(|n| n.0 < AIM);
            let best = near.min_by(|a, b| a.0.total_cmp(&b.0));
            let twice = best.zip(picked.last).is_some_and(|((_, id, _), (t, last))| id == last && now - t < TWICE);
            picked.last = best.map(|(_, id, _)| (now, id));
            match best {
                Some((_, _, kind)) if twice => {
                    let screen = Rect::from_corners(Vec2::ZERO, window.size());
                    mine().filter(|(_, k, at)| *k == kind && screen.contains(*at)).map(|(id, ..)| id).collect()
                }
                Some((_, id, _)) if shift && picked.units.contains(&id) => {
                    picked.units.retain(|u| *u != id);
                    Vec::new()
                }
                Some((_, id, _)) => vec![id],
                None => Vec::new(),
            }
        };
        if shift {
            chosen.retain(|id| !picked.units.contains(id));
            picked.units.extend(chosen);
        } else {
            picked.units = chosen;
        }
    }
    if buttons.just_pressed(MouseButton::Right) && !over.0 {
        picked.aiming = false;
        to = cursor.and_then(world_at);
    }
    if picked.units.is_empty() {
        picked.aiming = false;
    }
    if let Some(order) = order {
        session.command(order);
    }
    if let Some(to) = to {
        send(&mut session, &picked, to, &mut commands);
    }
}

pub struct UnitsPlugin;

impl Plugin for UnitsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Picked>()
            .add_systems(Startup, prepare)
            .add_systems(Update, ((hand, show).chain().after(Posed), fade));
    }
}
