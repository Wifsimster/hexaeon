//! La fumée d'un volcan : des bouffées qui montent, s'étalent et se couchent dans le vent. Tout son mouvement est dans
//! `smoke.wesl` ; ici, on ne fait que son maillage, le même pour les cratères et les fumerolles.

use bevy::camera::primitives::Aabb;
use bevy::light::NotShadowCaster;
use bevy::mesh::VertexAttributeValues;
use bevy::prelude::*;

use crate::look::{Paint, Paints};
use crate::relief::dice;

const PUFFS: u32 = 18;

/// Des boules centrées sur leur foyer. Le shader lit dans l'UV où en est chacune ; 2 : la lueur, qui ne monte pas.
pub fn puffs() -> Mesh {
    let ball = |radius: f32, part: f32, seed: f32| {
        let mut ball = Sphere::new(radius).mesh().ico(2).expect("une petite boule");
        if let Some(VertexAttributeValues::Float32x2(uv)) = ball.attribute_mut(Mesh::ATTRIBUTE_UV_0) {
            uv.fill([part, seed]);
        }
        ball
    };
    let mut all = ball(2.5, 2.0, 0.0);
    for k in 0..PUFFS {
        let puff = ball(1.0, (k as f32 + dice(k * 3) * 0.5) / PUFFS as f32, dice(k * 7 + 1));
        all.merge(&puff).expect("les mêmes attributs");
    }
    all
}

/// Une colonne de fumée. Ses bornes sont données d'avance, où que le vent la couche : le maillage, lui, tient dans une boule.
pub fn plume(mesh: Handle<Mesh>, paints: &Paints) -> (Mesh3d, MeshMaterial3d<Paint>, Aabb, NotShadowCaster) {
    let bounds = Aabb::from_min_max(vec3(-6.5, -2.5, -6.5), vec3(6.5, 7.5, 6.5));
    (Mesh3d(mesh), MeshMaterial3d(paints.smoke.clone()), bounds, NotShadowCaster)
}
