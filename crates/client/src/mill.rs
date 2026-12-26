//! Les ailes des moulins. Elles sont dans le modèle de leur champ : on les en détache, et elles tournent, plus vite en plein
//! vent.

use std::f32::consts::{FRAC_PI_2, TAU};

use bevy::ecs::hierarchy::ChildSpawnerCommands;
use bevy::mesh::MeshTag;
use bevy::prelude::*;

use crate::game::Session;
use crate::look::Paints;
use crate::look::library::{Library, Model, piece};

/// À quelle allure elles tournent, en tours par seconde, à l'abri puis en plein vent.
const PACE: (f32, f32) = (0.11, 0.24);
/// On les écarte un peu du toit, qui déborde.
const CLEAR: f32 = 0.028;
/// Ce qu'une aile a d'épaisseur, de part et d'autre de son bras.
const THICK: (f32, f32) = (-0.012, 0.05);

/// Où sont les ailes dans leur modèle, comme dans `tools/models/ages/` (`sails`).
#[derive(Clone, Copy)]
struct Rig {
    hub: Vec3,
    /// Vers où regarde l'arbre.
    face: Quat,
    long: f32,
    /// De combien la toile s'écarte du bras, de chaque côté.
    cloth: (f32, f32),
    /// Le cran de la première aile.
    first: f32,
}

fn rig(model: &str) -> Option<Rig> {
    match model {
        "make:field@3" => {
            let face = Quat::from_rotation_y(-0.24);
            let hub = vec3(0.147, 0.0, -0.603) + face * vec3(0.0, 0.62, 0.14);
            Some(Rig { hub, face, long: 0.34, cloth: (-0.105, 0.012), first: 0.55 })
        }
        "make:field.marsh@3" => {
            let (hub, face) = (vec3(0.0, 0.575, 0.2), Quat::from_rotation_x(-0.06));
            Some(Rig { hub, face, long: 0.3, cloth: (-0.012, 0.092), first: 0.5 })
        }
        _ => None,
    }
}

impl Rig {
    /// Ce triangle est-il d'une aile, et de laquelle ?
    fn blade(&self, face: [Vec3; 3]) -> Option<usize> {
        let local = face.map(|p| self.face.inverse() * (p - self.hub));
        (0..4).find(|&k| {
            let back = Quat::from_rotation_z(-self.first - k as f32 * FRAC_PI_2);
            local.iter().map(|&p| back * p).all(|p| {
                (self.cloth.0..self.cloth.1).contains(&p.x)
                    && (-0.03..self.long + 0.01).contains(&p.y)
                    && (THICK.0..THICK.1).contains(&p.z)
            })
        })
    }

    /// Les ailes seules, autour de leur moyeu.
    fn sails(&self, model: &Model) -> Model {
        let home = Transform::from_translation(self.face.inverse() * -self.hub).with_rotation(self.face.inverse());
        let mut own = Model::default();
        own.add(&model.only(|face| self.blade(face).is_some()), home, None);
        own
    }

    fn at(&self, turn: f32) -> Transform {
        let clear = self.face * Vec3::Z * CLEAR;
        Transform::from_translation(self.hub + clear).with_rotation(self.face * Quat::from_rotation_z(turn))
    }
}

/// Le modèle d'un bâtiment, sans ses ailes s'il en a : `hoist` les lui met.
pub fn body(library: &mut Library, meshes: &mut Assets<Mesh>, model: &str, name: &str) -> Handle<Mesh> {
    let Some(rig) = rig(model) else { return library.mesh(name, meshes) };
    library.built(&format!("{name}/corps"), meshes, |l| l.copy(name).only(|face| rig.blade(face).is_none()))
}

/// Les ailes d'un moulin, enfants de leur champ.
#[derive(Component)]
pub struct Sails {
    /// De quel bâtiment.
    id: u32,
    rig: Rig,
    turn: f32,
}

/// Met ses ailes à ce bâtiment, s'il en a.
pub fn hoist(
    p: &mut ChildSpawnerCommands,
    library: &mut Library,
    meshes: &mut Assets<Mesh>,
    paints: &Paints,
    model: &str,
    id: u32,
) {
    let Some(rig) = rig(model) else { return };
    let mesh = library.built(&format!("{model}/ailes"), meshes, |l| rig.sails(&l.copy(model)));
    // Deux moulins côte à côte ne tournent pas d'un même mouvement.
    let turn = id as f32 * 0.7;
    p.spawn((Sails { id, rig, turn }, piece(paints, mesh, 0, 0xff_ffff), rig.at(turn)));
}

fn spin(
    time: Res<Time>,
    session: Res<Session>,
    mut all: Query<(&mut Sails, &ChildOf, &mut Transform, &mut MeshTag)>,
    fields: Query<&MeshTag, Without<Sails>>,
) {
    let Some(play) = &session.play else { return };
    for (mut sails, on, mut at, mut dye) in &mut all {
        if let Ok(own) = fields.get(on.parent()) {
            dye.set_if_neq(own.clone());
        }
        let Some(b) = play.building(sails.id).filter(|b| b.done()) else { continue };
        let pace = if play.world.brisk(b.ground, b.age, (b.x, b.z)) > 0 { PACE.1 } else { PACE.0 };
        // Le bras passe devant, sa toile suit.
        let way = if sails.rig.cloth.0 < -0.05 { -1.0 } else { 1.0 };
        sails.turn = (sails.turn + time.delta_secs() * pace * TAU * way) % TAU;
        *at = sails.rig.at(sails.turn);
    }
}

pub struct MillPlugin;

impl Plugin for MillPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, spin);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sails_come_off_whole() {
        let library = Library::default();
        for name in ["make:field@3", "make:field.marsh@3"] {
            let rig = rig(name).unwrap();
            for name in [name.to_string(), format!("{name}~")] {
                let model = library.model(&name);
                let mut blades = [0; 4];
                // Le bout de l'arbre tourne avec elles : on ne le compte pas.
                let long = |face: &[Vec3; 3]| face.iter().any(|p| p.distance(rig.hub) > 0.05);
                model.faces().filter(long).filter_map(|face| rig.blade(face)).for_each(|k| blades[k] += 1);
                // Une latte est à la croisée de deux ailes.
                let (few, many) = (blades.iter().min().unwrap(), blades.iter().max().unwrap());
                assert!(*few > 10 && many - few <= 4 && blades.iter().sum::<i32>() % 4 == 0, "{name} : {blades:?}");
                let sails = rig.sails(model);
                let far = sails.points().map(|p| p.xy().length()).fold(0.0, f32::max);
                assert!((0.95..1.1).contains(&(far / rig.long)), "{name} : {far}");
                let body = model.only(|face| rig.blade(face).is_none());
                assert_eq!(body.faces().count() + sails.faces().count(), model.faces().count());
            }
        }
    }
}
