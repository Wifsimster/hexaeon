//! Le feu : celui du foyer, et celui qui ronge les bâtiments. Tout son mouvement est dans `fire.wesl` ; ici, on fait son
//! maillage, le même pour tous, et l'on choisit où il prend.

use bevy::asset::RenderAssetUsages;
use bevy::camera::primitives::Aabb;
use bevy::light::NotShadowCaster;
use bevy::mesh::{Indices, MeshTag, PrimitiveTopology};
use bevy::prelude::*;

use crate::look::library::Model;
use crate::look::{Paint, Paints};
use crate::relief::dice;

/// Un feu : sa taille, et celle qu'il veut avoir. Il naît de rien, et diminue avant de s'éteindre.
#[derive(Component)]
pub struct Fire {
    size: f32,
    pub want: f32,
}

/// De quoi il est fait, de zéro à un : sa fumée, sa lueur autour de lui, et la suie qu'il laisse.
#[derive(Clone, Copy)]
pub struct Heat {
    pub smoke: f32,
    pub glow: f32,
    pub soot: f32,
}

/// Le feu de bois du foyer.
pub const CAMP: Heat = Heat { smoke: 0.12, glow: 0.8, soot: 0.0 };
/// Ceux d'un bâtiment, du premier au dernier. Deux suffisent à fumer pour tous.
pub const BLAZE: [Heat; 6] = [
    Heat { smoke: 1.0, glow: 1.0, soot: 1.0 },
    Heat { smoke: 0.0, glow: 0.5, soot: 1.0 },
    Heat { smoke: 0.85, glow: 0.5, soot: 1.0 },
    Heat { smoke: 0.0, glow: 0.0, soot: 1.0 },
    Heat { smoke: 0.0, glow: 0.5, soot: 1.0 },
    Heat { smoke: 0.0, glow: 0.0, soot: 1.0 },
];

/// Sa taille, en tuiles.
pub const CAMPFIRE: f32 = 0.42;

#[derive(Resource)]
pub struct Tinder(Handle<Mesh>);

impl Tinder {
    /// Un feu qui prend ici, dans le repère de ce qui le porte.
    pub fn light(&self, paints: &Paints, heat: Heat, at: Vec3, want: f32) -> impl Bundle + use<> {
        let byte = |k: f32| (k.clamp(0.0, 1.0) * 255.0) as u32;
        let tag = MeshTag::new(byte(heat.smoke) | byte(heat.glow) << 8 | byte(heat.soot) << 16);
        // Ses bornes sont données d'avance : le maillage, lui, tient dans une boule.
        let bounds = Aabb::from_min_max(vec3(-1.6, -0.4, -1.6), vec3(4.2, 5.6, 3.4));
        let look = (Mesh3d(self.0.clone()), MeshMaterial3d::<Paint>(paints.fire.clone()), tag, bounds, NotShadowCaster);
        (Fire { size: 0.0, want }, look, Transform::from_translation(at).with_scale(Vec3::splat(0.001)))
    }
}

/// Le profil d'une langue de flamme, du pied à la pointe.
const TEAR: [(f32, f32); 9] =
    [(0.0, 0.5), (0.07, 0.84), (0.18, 1.0), (0.32, 0.95), (0.47, 0.77), (0.62, 0.55), (0.77, 0.32), (0.9, 0.13), (1.0, 0.0)];

#[derive(Default)]
struct Pile {
    pos: Vec<Vec3>,
    nrm: Vec<Vec3>,
    uv: Vec<[f32; 2]>,
    foot: Vec<[f32; 2]>,
    own: Vec<[f32; 4]>,
    idx: Vec<u32>,
}

impl Pile {
    /// Une boule écrasée, de cette sorte.
    fn ball(&mut self, kind: u32, (phase, seed): (f32, f32), size: Vec3, detail: u32, foot: Vec2) {
        let mesh = Sphere::new(1.0).mesh().ico(detail).expect("une petite boule");
        let first = self.pos.len() as u32;
        let points = mesh.attribute(Mesh::ATTRIBUTE_POSITION).and_then(|p| p.as_float3()).expect("des points");
        for p in points.iter().map(|p| Vec3::from(*p)) {
            self.point(p * size, (p / size).normalize(), [kind as f32 + phase * 0.99, seed], foot, [0.0; 4]);
        }
        self.idx.extend(mesh.indices().expect("des faces").iter().map(|i| first + i as u32));
    }

    /// Une langue de flamme, ou une flammèche : une goutte, la pointe en haut.
    fn tear(&mut self, kind: u32, (phase, seed): (f32, f32), (wide, high): (f32, f32), sides: u32, foot: Vec2) {
        let first = self.pos.len() as u32;
        for (y, r) in TEAR {
            for k in 0..=sides {
                let a = k as f32 / sides as f32 * std::f32::consts::TAU;
                let way = vec3(a.sin(), 0.0, a.cos());
                // La normale suit le profil : creuse au pied, presque droite, puis tournée vers le haut.
                let up = (y - 0.2) * 0.9;
                let turn = [y, wide, high, k as f32 / sides as f32];
                self.point(
                    way * r * wide + Vec3::Y * y * high,
                    (way + Vec3::Y * up).normalize(),
                    [kind as f32 + phase * 0.99, seed],
                    foot,
                    turn,
                );
            }
        }
        for row in 0..TEAR.len() as u32 - 1 {
            for k in 0..sides {
                let a = first + row * (sides + 1) + k;
                let b = a + sides + 1;
                self.idx.extend([a, a + 1, b, b, a + 1, b + 1]);
            }
        }
    }

    fn point(&mut self, p: Vec3, n: Vec3, uv: [f32; 2], foot: Vec2, own: [f32; 4]) {
        self.pos.push(p);
        self.nrm.push(n);
        self.uv.push(uv);
        self.foot.push(foot.to_array());
        self.own.push(own);
    }
}

/// Un feu d'une tuile de haut. Ce qui est derrière se dessine d'abord : la suie, la fumée, la lueur, puis les flammes.
fn pyre() -> Mesh {
    let mut all = Pile::default();
    let around =
        |k: u32, n: u32, far: f32| Vec2::from_angle((k as f32 + dice(k * 5 + 2) * 0.6) / n as f32 * std::f32::consts::TAU) * far;
    all.ball(0, (0.0, 0.0), vec3(0.36, 0.09, 0.36), 2, Vec2::ZERO);
    for k in 0..15 {
        all.ball(1, ((k as f32 + dice(k * 3) * 0.6) / 15.0, dice(k * 7 + 1)), Vec3::ONE, 2, Vec2::ZERO);
    }
    all.ball(2, (0.0, 0.3), vec3(1.0, 0.85, 1.0), 2, Vec2::ZERO);
    for k in 0..8 {
        let size = (0.085 + dice(k * 3 + 1) * 0.045, 0.4 + dice(k * 3 + 2) * 0.42);
        all.tear(3, (0.0, dice(k * 11 + 4)), size, 8, around(k, 8, 0.16 + 0.08 * dice(k * 3)));
    }
    for (k, high) in [1.05, 0.88, 0.8].into_iter().enumerate() {
        let k = k as u32;
        all.tear(3, (0.0, 0.62 + 0.21 * k as f32), (0.15 - 0.015 * k as f32, high), 10, around(k, 3, 0.06));
    }
    for k in 0..5 {
        let size = (0.05 + dice(k + 60) * 0.03, 0.17 + dice(k + 70) * 0.08);
        all.tear(4, ((k as f32 + dice(k + 80) * 0.5) / 5.0, dice(k * 13 + 5)), size, 6, around(k + 9, 5, 0.12));
    }
    for k in 0..12 {
        let size = 0.017 + dice(k + 90) * 0.014;
        all.ball(5, ((k as f32 + dice(k + 95) * 0.7) / 12.0, dice(k * 17 + 6)), Vec3::splat(size), 0, around(k, 12, 0.2));
    }
    Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD)
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, all.pos)
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, all.nrm)
        .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, all.uv)
        .with_inserted_attribute(Mesh::ATTRIBUTE_UV_1, all.foot)
        .with_inserted_attribute(Mesh::ATTRIBUTE_COLOR, all.own)
        .with_inserted_indices(Indices::U32(all.idx))
}

/// Là où le feu prend sur ce modèle : sur les toits, bien écartés, du plus haut au plus bas. Toujours les mêmes endroits.
pub fn roofs(model: &Model, high: f32, count: usize, seed: u32) -> Vec<Vec3> {
    let faces: Vec<([Vec3; 3], f32)> = model
        .faces()
        .filter_map(|[a, b, c]| {
            let cross = (b - a).cross(c - a);
            let (area, middle) = (cross.length() / 2.0, (a.y + b.y + c.y) / 3.0);
            (area > 1e-6 && cross.y > area * 0.7 && middle > high * 0.42 && middle < high).then_some(([a, b, c], area))
        })
        .collect();
    let total: f32 = faces.iter().map(|f| f.1).sum();
    let pick = |s: u32| {
        let mut left = dice(s) * total;
        let face = faces.iter().find(|(_, area)| {
            left -= area;
            left <= 0.0
        });
        let [a, b, c] = face.or(faces.last())?.0;
        let (u, v) = (dice(s + 1), dice(s + 2));
        let (u, v) = if u + v > 1.0 { (1.0 - u, 1.0 - v) } else { (u, v) };
        Some(a + (b - a) * u + (c - a) * v)
    };
    let mut all: Vec<Vec3> = Vec::new();
    for k in 0..count as u32 {
        let near = |p: Vec3| all.iter().map(|q| q.distance(p)).fold(0.8, f32::min);
        let best = (0..12).filter_map(|t| pick(seed.wrapping_mul(131) + k * 97 + t * 7)).max_by(|a, b| {
            let worth = |p: &Vec3| near(*p) + p.y / high * 0.35;
            worth(a).total_cmp(&worth(b))
        });
        all.extend(best);
    }
    all
}

/// Le feu prend, s'étend, et retombe.
fn feed(mut commands: Commands, time: Res<Time>, mut all: Query<(Entity, &mut Fire, &mut Transform)>) {
    let ease = 1.0 - (-2.6 * time.delta_secs()).exp();
    for (e, mut fire, mut at) in &mut all {
        if fire.want == 0.0 && fire.size < 0.02 {
            commands.entity(e).despawn();
        } else if (fire.size - fire.want).abs() > 0.001 {
            let to = fire.want;
            fire.size += (to - fire.size) * ease;
            at.scale = Vec3::splat(fire.size.max(0.001));
        }
    }
}

pub struct FirePlugin;

impl Plugin for FirePlugin {
    fn build(&self, app: &mut App) {
        let mesh = app.world_mut().resource_mut::<Assets<Mesh>>().add(pyre());
        app.insert_resource(Tinder(mesh)).add_systems(Update, feed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::look::library::Library;
    use crate::town::shape;
    use sim::terrain::Biome;
    use sim::works::Make;

    #[test]
    fn fire_takes_on_every_roof_and_spreads_out() {
        let library = Library::default();
        for (make, ground) in Make::ALL.into_iter().flat_map(|m| Biome::ALL.map(|g| (m, g))) {
            for age in make.since()..6 {
                let name = shape(make, ground, age, 0);
                let model = library.model(&name);
                let high = model.faces().flatten().map(|p| p.y).fold(0.0, f32::max);
                let all = roofs(model, high, BLAZE.len(), 7);
                assert_eq!(all, roofs(model, high, BLAZE.len(), 7), "{name}");
                assert_eq!(all.len(), BLAZE.len(), "{name}");
                for (k, p) in all.iter().enumerate() {
                    assert!(p.y > high * 0.3 && p.y < high, "{name} : {p}, haut de {high}");
                    assert!(all[..k].iter().all(|q| q.distance(*p) > 0.05), "{name}");
                }
            }
        }
    }
}
