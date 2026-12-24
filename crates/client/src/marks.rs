//! Les marques posées sur le monde : anneaux de sélection, barres de vie, tracé d'un bâtiment à poser.
//!
//! Chacun dit à chaque image ce qu'il veut voir ; les entités, elles, servent d'une image à l'autre.

use std::collections::HashMap;
use std::f32::consts::TAU;

use bevy::asset::RenderAssetUsages;
use bevy::light::NotShadowCaster;
use bevy::mesh::PrimitiveTopology;
use bevy::prelude::*;

use crate::eye::Posed;
use crate::palette::{TEAMS, rgb};
use crate::relief::Relief;

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Ink {
    White,
    Good,
    Bad,
    Warn,
    Night,
    /// Les pistes des caravanes.
    Sand,
    Team(u8),
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
enum Shape {
    Ring,
    Dash,
    Disc,
    /// Une pointe, vers +z.
    Arrow,
    /// Un rectangle debout, face à la caméra.
    Card,
}

#[derive(Resource, Default)]
pub struct Marks {
    wanted: Vec<(Shape, Ink, bool, Transform)>,
}

impl Marks {
    /// L'anneau sous une personne.
    pub fn ring(&mut self, relief: &Relief, at: Vec2, radius: f32, ink: Ink) {
        let place = Transform::from_xyz(at.x, relief.floor(at) + 0.07, at.y).with_scale(Vec3::splat(radius));
        self.wanted.push((Shape::Ring, ink, false, place));
    }

    /// Un cercle en pointillés, qui suit le relief : pour ce qui est trop grand pour un anneau plat.
    pub fn circle(&mut self, relief: &Relief, at: Vec2, radius: f32, ink: Ink) {
        let count = (radius * 20.0).round().max(12.0) as usize;
        for k in 0..count {
            let a = k as f32 / count as f32 * TAU;
            let p = at + vec2(a.sin(), a.cos()) * radius;
            let tilt = Quat::from_rotation_arc(Vec3::Y, relief.normal(p));
            let turn = tilt * Quat::from_rotation_y(a);
            let place = Transform::from_xyz(p.x, relief.floor(p) + 0.06, p.y).with_rotation(turn);
            self.wanted.push((Shape::Dash, ink, false, place.with_scale(vec3(TAU * radius / count as f32 * 0.62, 1.0, 0.075))));
        }
    }

    /// Une aire translucide.
    pub fn disc(&mut self, relief: &Relief, at: Vec2, radius: f32, ink: Ink) {
        let place = Transform::from_xyz(at.x, relief.floor(at) + 0.09, at.y);
        let tilt = Quat::from_rotation_arc(Vec3::Y, relief.normal(at));
        self.wanted.push((Shape::Disc, ink, true, place.with_rotation(tilt).with_scale(Vec3::splat(radius))));
    }

    /// Une pointe posée au sol, tournée de cet angle.
    pub fn arrow(&mut self, relief: &Relief, at: Vec2, angle: f32, size: f32, ink: Ink) {
        let tilt = Quat::from_rotation_arc(Vec3::Y, relief.normal(at));
        let place = Transform::from_xyz(at.x, relief.floor(at) + 0.1, at.y).with_rotation(tilt * Quat::from_rotation_y(angle));
        self.wanted.push((Shape::Arrow, ink, false, place.with_scale(Vec3::splat(size))));
    }

    /// Une pointe en l'air, face à la caméra, qui montre ce qui est dessous.
    pub fn pointer(&mut self, eye: &Transform, at: Vec3, size: f32, ink: Ink) {
        let turn = eye.rotation * Quat::from_rotation_x(TAU / 4.0);
        for (ink, size, near) in [(Ink::Night, size * 1.35, 0.0), (ink, size, 0.05)] {
            let place = Transform::from_translation(at + eye.rotation * vec3(0.0, 0.0, near)).with_rotation(turn);
            self.wanted.push((Shape::Arrow, ink, false, place.with_scale(Vec3::splat(size))));
        }
    }

    /// Un pointillé d'un point à un autre, au ras du sol.
    pub fn line(&mut self, relief: &Relief, from: Vec2, to: Vec2, ink: Ink) {
        let long = from.distance(to);
        let way = (to - from).normalize_or_zero();
        let count = (long / 0.55) as usize;
        for k in 1..count {
            let p = from + way * (k as f32 * 0.55);
            let turn = Quat::from_rotation_y(way.x.atan2(way.y) + TAU / 4.0);
            let place = Transform::from_xyz(p.x, relief.floor(p) + 0.08, p.y).with_rotation(turn);
            self.wanted.push((Shape::Dash, ink, false, place.with_scale(vec3(0.26, 1.0, 0.06))));
        }
    }

    /// Une barre au-dessus d'une tête : la part pleine va de 0 à 1.
    pub fn bar(&mut self, eye: &Transform, at: Vec3, (wide, tall): (f32, f32), part: f32, ink: Ink) {
        let edge = tall * 0.35;
        let place = |x: f32, w: f32, h: f32, near: f32| {
            let shift = eye.rotation * vec3(x, 0.0, near);
            Transform::from_translation(at + shift).with_rotation(eye.rotation).with_scale(vec3(w, h, 1.0))
        };
        self.wanted.push((Shape::Card, Ink::Night, false, place(0.0, wide + edge, tall + edge, 0.0)));
        let part = part.clamp(0.02, 1.0);
        self.wanted.push((Shape::Card, ink, false, place(-wide * (1.0 - part) / 2.0, wide * part, tall, 0.02)));
    }
}

/// La couleur d'une barre de vie.
pub fn health(part: f32) -> Ink {
    match part {
        p if p > 0.55 => Ink::Good,
        p if p > 0.28 => Ink::Warn,
        _ => Ink::Bad,
    }
}

#[derive(Component)]
pub struct Mark;

#[derive(Resource)]
pub struct Stamps {
    shapes: HashMap<Shape, Handle<Mesh>>,
    inks: HashMap<(Ink, bool), Handle<StandardMaterial>>,
}

fn flat(corners: Vec<[f32; 3]>, up: Vec3) -> Mesh {
    Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::default())
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, vec![up.to_array(); corners.len()])
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, corners)
}

/// Un anneau, ou un disque si l'intérieur est nul.
fn round(inner: f32) -> Mesh {
    const SIDES: usize = 40;
    let corner = |k: usize, r: f32| {
        let a = k as f32 / SIDES as f32 * TAU;
        [a.sin() * r, 0.0, a.cos() * r]
    };
    let side = |k| [(k, inner), (k, 1.0), (k + 1, 1.0), (k, inner), (k + 1, 1.0), (k + 1, inner)];
    flat((0..SIDES).flat_map(side).map(|(k, r)| corner(k, r)).collect(), Vec3::Y)
}

fn prepare(mut commands: Commands, mut meshes: ResMut<Assets<Mesh>>, mut materials: ResMut<Assets<StandardMaterial>>) {
    let square = [(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)];
    // Un chevron : deux ailes, creusées à l'arrière.
    let point = [(0.0, 0.6), (0.7, -0.4), (0.0, -0.1), (0.0, 0.6), (0.0, -0.1), (-0.7, -0.4)];
    let shapes = HashMap::from([
        (Shape::Ring, meshes.add(round(0.86))),
        (Shape::Disc, meshes.add(round(0.0))),
        (Shape::Dash, meshes.add(flat(square.map(|(x, y): (f32, f32)| [x, 0.0, -y]).to_vec(), Vec3::Y))),
        (Shape::Arrow, meshes.add(flat(point.map(|(x, z): (f32, f32)| [x, 0.0, z]).to_vec(), Vec3::Y))),
        (Shape::Card, meshes.add(flat(square.map(|(x, y): (f32, f32)| [x, y, 0.0]).to_vec(), Vec3::Z))),
    ]);
    let teams = (0..TEAMS.len()).map(|k| (Ink::Team(k as u8), TEAMS[k]));
    let plain = [
        (Ink::White, 0xffffff),
        (Ink::Good, 0x5fe06a),
        (Ink::Bad, 0xff4a3d),
        (Ink::Warn, 0xffb52e),
        (Ink::Night, 0x141a20),
        (Ink::Sand, 0xffe2a0),
    ];
    let mut inks = HashMap::new();
    for (ink, color) in plain.into_iter().chain(teams) {
        for light in [false, true] {
            // L'étalonnage de l'image assombrit un peu : ces marques doivent rester franches.
            let bright = Color::LinearRgba(rgb(color).to_linear() * if ink == Ink::Night { 1.0 } else { 1.5 });
            let material = StandardMaterial {
                base_color: bright.with_alpha(if light { 0.3 } else { 1.0 }),
                alpha_mode: if light { AlphaMode::Blend } else { AlphaMode::Opaque },
                unlit: true,
                fog_enabled: false,
                cull_mode: None,
                ..default()
            };
            inks.insert((ink, light), materials.add(material));
        }
    }
    commands.insert_resource(Stamps { shapes, inks });
}

type Drawn<'a> = (&'a mut Mesh3d, &'a mut MeshMaterial3d<StandardMaterial>, &'a mut Transform, &'a mut Visibility);

pub fn stamp(mut commands: Commands, mut marks: ResMut<Marks>, stamps: Res<Stamps>, mut old: Query<Drawn, With<Mark>>) {
    let mut wanted = std::mem::take(&mut marks.wanted).into_iter();
    for (mut mesh, mut material, mut at, mut seen) in &mut old {
        let Some((shape, ink, light, place)) = wanted.next() else {
            seen.set_if_neq(Visibility::Hidden);
            continue;
        };
        let (shape, ink) = (&stamps.shapes[&shape], &stamps.inks[&(ink, light)]);
        if mesh.0 != *shape {
            mesh.0 = shape.clone();
        }
        if material.0 != *ink {
            material.0 = ink.clone();
        }
        *at = place;
        seen.set_if_neq(Visibility::Inherited);
    }
    for (shape, ink, light, place) in wanted {
        let (mesh, material) = (stamps.shapes[&shape].clone(), stamps.inks[&(ink, light)].clone());
        commands.spawn((Mark, Mesh3d(mesh), MeshMaterial3d(material), place, NotShadowCaster));
    }
}

pub struct MarksPlugin;

impl Plugin for MarksPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Marks>().add_systems(Startup, prepare).add_systems(PostUpdate, stamp.after(Posed));
    }
}
