//! Les gens, assemblés comme dans Petit Peuple : un buste, des membres, une grosse tête, des cheveux, un chapeau, un outil.

use std::f32::consts::TAU;

use bevy::prelude::*;
use sim::{Good, Kind};

use crate::look::library::{Library, Model};

/// La pose zéro est celle du repos ; viennent ensuite les images d'une foulée, puis celles d'un geste : on lève l'outil
/// ou l'arme, on frappe, on revient.
pub const WALK: usize = 12;
pub const WORK: usize = 8;
pub const POSES: usize = 1 + WALK + WORK;
/// Combien d'allures différentes par métier.
pub const LOOKS: usize = 4;

pub const SKINS: [u32; 4] = [0xffd9b8, 0xf3c29b, 0xd9a074, 0xa8744f];
const HAIR: [u32; 6] = [0x5a3a22, 0x2e2a28, 0xc98a3a, 0xe8c66a, 0xa14a2a, 0x8d8d99];
const SIZE: f32 = 1.0;
const HIP: f32 = 0.25;
const NECK: f32 = 0.25;
const SHOULDER: Vec2 = Vec2::new(0.125, 0.2);
const HAND: Vec3 = Vec3::new(0.012, -0.172, 0.02);

/// Ce que la personne a en main, ou sur le dos.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Gear {
    /// Ce que son métier porte d'habitude.
    Usual,
    Axe,
    Pick,
    Hoe,
    Hammer,
    Load(Good),
}

fn at(x: f32, y: f32, z: f32) -> Transform {
    Transform::from_xyz(x, y, z)
}

fn pitch(a: f32) -> Transform {
    Transform::from_rotation(Quat::from_rotation_x(a))
}

/// Une personne au moment `pose` de sa marche. La tunique prend la couleur du joueur, la peau celle de l'instance.
pub fn person(library: &Library, kind: Kind, look: usize, pose: usize, light: bool, gear: Gear) -> Model {
    let walk = if (1..=WALK).contains(&pose) { 1.0 } else { 0.0 };
    let stride = (pose.max(1) - 1) as f32 / WALK as f32 * TAU;
    // De 0, l'outil en bas, à 1, l'outil levé.
    let lift = pose.checked_sub(1 + WALK).map(|k| (k as f32 / WORK as f32 * std::f32::consts::PI).sin());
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
    let armed = kind != Kind::Settler;
    let raised = match lift {
        Some(lift) => 0.5 + lift * 2.0,
        None if armed => 1.15 - swing * 0.15,
        None => -swing * 0.8,
    };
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
        (Kind::Warrior, _) => Some("hat:helmet"),
        (Kind::Hunter, 1 | 3) => Some("hat:wreath"),
        _ => None,
    };
    if let Some(hat) = hat {
        put(hat, head * Transform::from_scale(vec3(1.1, 1.06, 1.1)), None);
    }
    let hand = right * Transform::from_translation(HAND);
    let back = trunk * at(0.0, 0.17, -0.13);
    match (gear, kind) {
        (Gear::Axe, _) => put("tool:axe", hand, None),
        (Gear::Pick, _) => put("tool:pick", hand, None),
        (Gear::Hoe, _) => put("tool:hoe", hand, None),
        (Gear::Hammer, _) => put("tool:hammer", hand, None),
        (Gear::Load(Good::Food), _) => put("carried:food", back, None),
        (Gear::Load(Good::Wood), _) => put("carried:wood", back, None),
        (Gear::Load(_), _) => put("carried:stone", back, None),
        (Gear::Usual, Kind::Settler) => put("tool:basket", left * at(-HAND.x, HAND.y, HAND.z), None),
        // La lance reste droite, quel que soit le bras.
        (Gear::Usual, _) => put("spear", hand * pitch(raised + 0.08), None),
    }
    all
}
