//! Les bouffées : la poussière de ce qui se pose ou s'écroule, la fumée des machines, la neige soulevée, le souffle des bêtes.

use std::f32::consts::TAU;

use bevy::light::{NotShadowCaster, NotShadowReceiver};
use bevy::mesh::VertexAttributeValues;
use bevy::prelude::*;

use crate::eye::Lens;
use crate::relief::{dice, smooth};

/// De quoi elle est faite.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Fluff {
    /// Celle d'une chute ou d'un chantier, et celle, plus légère, que l'on soulève en passant.
    Dust,
    Trail,
    Soot,
    White,
    /// Un souffle de lumière dorée.
    Gold,
    /// La fumée noire d'une bombe ou de la lave.
    Black,
    /// Une boule de feu : jaune, puis orange, et bientôt plus que de la suie.
    Flame,
}

/// En combien de fois elle se défait.
const FADE: usize = 10;

/// Une bouffée : sa vitesse, son âge et sa durée en secondes, sa grosseur.
#[derive(Component)]
pub struct Puff {
    push: Vec3,
    age: f32,
    life: f32,
    size: f32,
    fluff: Fluff,
}

#[derive(Resource)]
pub struct Puffs {
    ball: Handle<Mesh>,
    /// Chaque matière, de la plus épaisse à la plus claire.
    stuff: [[Handle<StandardMaterial>; FADE]; 7],
}

impl Puffs {
    pub fn one(&self, commands: &mut Commands, fluff: Fluff, at: Vec3, push: Vec3, (size, life): (f32, f32)) {
        self.spawn(commands, at, Puff { push, age: 0.0, life, size, fluff });
    }

    /// Une couronne de poussière, quand quelque chose se pose ou s'écroule.
    pub fn ring(&self, commands: &mut Commands, fluff: Fluff, at: Vec3, far: f32, count: u32) {
        for k in 0..count {
            let a = (k as f32 + dice(k * 7 + 3)) / count as f32 * TAU;
            let way = vec3(a.sin(), 0.0, a.cos());
            let push = way * (0.7 + dice(k * 3) * 0.8) + Vec3::Y * (0.35 + dice(k * 5) * 0.5);
            let from = at + way * far * (0.7 + 0.3 * dice(k + 11)) + Vec3::Y * 0.12;
            self.spawn(commands, from, Puff { push, age: dice(k * 13) * 0.13, life: 0.9, size: 0.5, fluff });
        }
    }

    fn spawn(&self, commands: &mut Commands, at: Vec3, puff: Puff) {
        let look = (Mesh3d(self.ball.clone()), MeshMaterial3d(self.stuff[puff.fluff as usize][0].clone()));
        // Une ombre nette sur de la poussière y ferait une tache d'encre.
        let light = (NotShadowCaster, NotShadowReceiver);
        commands.spawn((puff, look, Transform::from_translation(at).with_scale(Vec3::ZERO), light));
    }
}

fn prepare(mut commands: Commands, mut meshes: ResMut<Assets<Mesh>>, mut materials: ResMut<Assets<StandardMaterial>>) {
    // Pleine au milieu, elle s'efface vers les bords : une boule nette aurait l'air d'une bille.
    let mut ball = Sphere::new(1.0).mesh().ico(3).expect("une petite boule");
    if let Some(VertexAttributeValues::Float32x3(points)) = ball.attribute(Mesh::ATTRIBUTE_POSITION) {
        let soft: Vec<[f32; 4]> = points.iter().map(|p| [1.0, 1.0, 1.0, smooth(1.0, 0.0, p[0].hypot(p[1]))]).collect();
        // Éclairée surtout d'en haut, de partout pareil : c'est un nuage, pas un solide.
        let lit: Vec<Vec3> = points.iter().map(|p| (Vec3::from(*p) * 0.6 + vec3(0.0, 0.7, 0.7)).normalize()).collect();
        ball.insert_attribute(Mesh::ATTRIBUTE_COLOR, soft);
        ball.insert_attribute(Mesh::ATTRIBUTE_NORMAL, lit);
    }
    let ball = meshes.add(ball);
    let mut add = |base_color: Color, unlit: bool| {
        materials.add(StandardMaterial {
            base_color,
            unlit,
            alpha_mode: AlphaMode::Blend,
            perceptual_roughness: 1.0,
            // Après la mer, dont le milieu est parfois plus près de l'œil : voir `Paint::depth_bias`.
            depth_bias: 4000.0,
            ..default()
        })
    };
    let mut soft = |(r, g, b): (u8, u8, u8), thick: f32| {
        std::array::from_fn(|k| add(Color::srgb_u8(r, g, b).with_alpha(thick * (1.0 - k as f32 / FADE as f32)), false))
    };
    let stuff = [
        soft((226, 208, 176), 0.95),
        soft((214, 194, 158), 0.45),
        soft((132, 125, 122), 0.8),
        soft((246, 250, 255), 0.7),
        soft((255, 224, 140), 0.3),
        soft((58, 51, 50), 0.72),
        std::array::from_fn(|k| {
            let (step, part) = ((k / 3).min(2), (k % 3) as f32 / 3.0);
            let heat = [vec3(2.6, 1.3, 0.14), vec3(1.7, 0.4, 0.012), vec3(0.5, 0.07, 0.014), vec3(0.05, 0.043, 0.042)];
            let hue = heat[step].lerp(heat[step + 1], if k == FADE - 1 { 1.0 } else { part });
            add(Color::linear_rgb(hue.x, hue.y, hue.z).with_alpha((1.0 - k as f32 / FADE as f32).sqrt()), true)
        }),
    ];
    commands.insert_resource(Puffs { ball, stuff });
}

type Floating<'a> = (Entity, &'a mut Puff, &'a mut Transform, &'a mut MeshMaterial3d<StandardMaterial>);

fn drift(
    mut commands: Commands,
    time: Res<Time>,
    puffs: Res<Puffs>,
    camera: Query<&Transform, With<Lens>>,
    mut all: Query<Floating, Without<Lens>>,
) {
    let facing = camera.single().map_or(Quat::IDENTITY, |camera| camera.rotation);
    let dt = time.delta_secs().min(0.05);
    for (e, mut puff, mut at, mut look) in &mut all {
        puff.age += dt;
        puff.push *= (-2.6 * dt).exp();
        at.translation += puff.push * dt;
        let t = puff.age / puff.life;
        if t >= 1.0 {
            commands.entity(e).despawn();
            continue;
        }
        // Elle gonfle vite, puis s'étale en se défaisant.
        at.rotation = facing;
        at.scale = Vec3::splat(puff.size * (t * 6.0).min(1.0) * (0.8 + 0.4 * t));
        let stuff = &puffs.stuff[puff.fluff as usize][(t * t.sqrt() * FADE as f32) as usize];
        if look.0 != *stuff {
            look.0 = stuff.clone();
        }
    }
}

pub struct PuffPlugin;

impl Plugin for PuffPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, prepare).add_systems(Update, drift);
    }
}
