//! La vitrine : des modèles posés sur l'île, sous la vraie lumière, et une photo. Pour qui dessine les modèles.
//!
//! `hexaeon --vitrine "hut0 forge person:warrior:1:14:axe" [--loin 9] [--tourne 40] [--ecart 2.6] [--teinte 0] [--photo nom]`
//! enregistre `captures/nom.png` puis se ferme. `person:métier:allure:pose:outil` assemble quelqu'un.

use bevy::prelude::*;
use bevy::render::view::screenshot::{Screenshot, save_to_disk};
use sim::{Good, Kind};

use crate::eye::Eye;
use crate::folk::{Gear, SKINS, person};
use crate::game::{Isle, Session};
use crate::look::Paints;
use crate::look::library::{Library, Model, SIZE, piece};
use crate::palette::TEAMS;
use crate::relief::place;
use crate::settings::option;

#[derive(Resource)]
pub struct Vitrine(pub String);

fn number(name: &str, usual: f32) -> f32 {
    option(name).and_then(|v| v.parse().ok()).unwrap_or(usual)
}

fn someone(library: &Library, what: &str) -> Model {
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
        Some("food") => Gear::Load(Good::Food),
        Some("wood") => Gear::Load(Good::Wood),
        Some("stone") => Gear::Load(Good::Stone),
        Some("ore") => Gear::Load(Good::Ore),
        Some("tools") => Gear::Load(Good::Tools),
        Some("metal") => Gear::Load(Good::Metal),
        _ => Gear::Usual,
    };
    person(library, kind, look, pose, false, gear)
}

#[allow(clippy::too_many_arguments)]
fn show(
    mut commands: Commands,
    names: Res<Vitrine>,
    isle: Res<Isle>,
    mut session: ResMut<Session>,
    (library, paints): (Res<Library>, Res<Paints>),
    mut meshes: ResMut<Assets<Mesh>>,
    mut eye: ResMut<Eye>,
    mut quit: MessageWriter<AppExit>,
    mut frames: Local<u32>,
) {
    let (Some(map), Some(relief)) = (isle.ready(), &isle.relief) else { return };
    *frames += 1;
    let (x, z) = map.terrain.grid.center(map.starts[0]);
    // À côté du foyer, dans la clairière.
    let middle = place(map, x, z) + vec2(0.0, 3.4);
    match *frames {
        1 => session.solo(map.clone()),
        3 => {
            let names: Vec<&str> = names.0.split_whitespace().collect();
            let gap = number("--ecart", 2.6);
            let across = (names.len() as f32).sqrt().ceil().max(1.0) as usize;
            let team = TEAMS[number("--teinte", 0.0) as usize % TEAMS.len()];
            let turn = number("--tourne", 0.0).to_radians();
            for (k, name) in names.iter().enumerate() {
                let (i, j) = ((k % across) as f32, (k / across) as f32);
                let at = middle + (vec2(i, j) - vec2(across as f32 - 1.0, 0.0) / 2.0) * gap;
                let (model, size) =
                    if name.starts_with("person") { (someone(&library, name), 1.0) } else { (library.model(name).clone(), SIZE) };
                let look = piece(&paints, meshes.add(model.mesh()), team, SKINS[k % SKINS.len()]);
                let spot = Transform::from_xyz(at.x, relief.height(at), at.y);
                commands.spawn((look, spot.with_rotation(Quat::from_rotation_y(turn)).with_scale(Vec3::splat(size))));
            }
        }
        4..60 => {
            let far = number("--loin", 9.0);
            (eye.at, eye.to, eye.far, eye.to_far) = (middle, middle, far, far);
        }
        90 => {
            std::fs::create_dir_all("captures").ok();
            let name = option("--photo").unwrap_or("vitrine".into());
            commands.spawn(Screenshot::primary_window()).observe(save_to_disk(format!("captures/{name}.png")));
        }
        150 => {
            quit.write(AppExit::Success);
        }
        _ => {}
    }
}

impl Plugin for Vitrine {
    fn build(&self, app: &mut App) {
        app.insert_resource(Self(self.0.clone())).add_systems(Update, show);
    }
}
