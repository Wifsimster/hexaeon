//! Les gens, assemblés comme dans Petit Peuple : un buste, des membres, une grosse tête, des cheveux, un chapeau, un outil.

use std::f32::consts::TAU;

use bevy::prelude::*;
use sim::Kind;

use crate::look::library::{Library, Model};

/// Les images d'une foulée ; la pose zéro est celle du repos.
pub const POSES: usize = 13;
/// Combien d'allures différentes par métier.
pub const LOOKS: usize = 4;

pub const SKINS: [u32; 4] = [0xffd9b8, 0xf3c29b, 0xd9a074, 0xa8744f];
const HAIR: [u32; 6] = [0x5a3a22, 0x2e2a28, 0xc98a3a, 0xe8c66a, 0xa14a2a, 0x8d8d99];
const SIZE: f32 = 1.0;
const HIP: f32 = 0.25;
const NECK: f32 = 0.25;
const SHOULDER: Vec2 = Vec2::new(0.125, 0.2);
const HAND: Vec3 = Vec3::new(0.012, -0.172, 0.02);

fn at(x: f32, y: f32, z: f32) -> Transform {
    Transform::from_xyz(x, y, z)
}

fn pitch(a: f32) -> Transform {
    Transform::from_rotation(Quat::from_rotation_x(a))
}

/// Une personne au moment `pose` de sa marche. La tunique prend la couleur du joueur, la peau celle de l'instance.
pub fn person(library: &Library, kind: Kind, look: usize, pose: usize, light: bool) -> Model {
    let walk = if pose == 0 { 0.0 } else { 1.0 };
    let stride = (pose.max(1) - 1) as f32 / (POSES - 1) as f32 * TAU;
    let swing = stride.sin() * 0.85 * walk;
    let hip = HIP + stride.cos().abs() * 0.035 * walk;
    let hair = HAIR[(look * 5 + kind as usize * 2) % HAIR.len()];
    let mut all = Model::default();
    let mut put = |name: &str, at: Transform, dye: Option<u32>| {
        let name = if light { format!("{name}~") } else { name.to_string() };
        all.add(library.model(&name), at, dye);
    };
    let body = Transform::from_scale(Vec3::splat(SIZE)) * at(0.0, hip, 0.0);
    let trunk = body * Transform::from_rotation(Quat::from_rotation_y(swing * 0.12) * Quat::from_rotation_x(0.1 * walk));
    put(&format!("torso{}", look % 3), trunk, None);
    put("leg", body * at(0.066, 0.0, 0.0) * pitch(-swing), None);
    put("leg", body * at(-0.066, 0.0, 0.0) * pitch(swing), None);
    let armed = kind == Kind::Hunter;
    let raised = if armed { 1.15 - swing * 0.15 } else { -swing * 0.8 };
    let arm = |side: f32, angle: f32| {
        let turn = Quat::from_rotation_x(-angle) * Quat::from_rotation_z(side * 0.2);
        trunk * at(side * SHOULDER.x, SHOULDER.y, 0.0).with_rotation(turn)
    };
    let (right, left) = (arm(1.0, raised), arm(-1.0, swing * 0.8));
    put("arm", right, None);
    put("arm", left, None);
    let head = trunk * at(0.0, NECK, 0.006) * pitch(-0.06 * walk);
    put("head", head, None);
    put("eyes", head, None);
    put("mouth:smile", head, None);
    put(&format!("hair{}", (look * 3 + kind as usize) % 8), head, Some(hair));
    let hat = match (kind, look) {
        (Kind::Settler, 0 | 2) => Some("hat:straw"),
        (Kind::Settler, 1) => Some("hat:felt"),
        (Kind::Hunter, 1 | 3) => Some("hat:wreath"),
        _ => None,
    };
    if let Some(hat) = hat {
        put(hat, head * Transform::from_scale(vec3(1.1, 1.06, 1.1)), None);
    }
    match kind {
        Kind::Settler => put("tool:basket", left * at(-HAND.x, HAND.y, HAND.z), None),
        // La lance reste droite, quel que soit le bras.
        Kind::Hunter => put("spear", right * Transform::from_translation(HAND) * pitch(raised + 0.08), None),
    }
    all
}
