//! La caméra : elle tourne lentement autour de l'île dans le menu, et survole le jeu ensuite. Le soleil et la brume suivent.

use bevy::anti_alias::fxaa::Fxaa;
use bevy::camera::Hdr;
use bevy::core_pipeline::tonemapping::{DebandDither, Tonemapping};
use bevy::input::mouse::{AccumulatedMouseMotion, AccumulatedMouseScroll, MouseScrollUnit};
use bevy::light::{CascadeShadowConfig, CascadeShadowConfigBuilder, DirectionalLightShadowMap};
use bevy::post_process::bloom::Bloom;
use bevy::prelude::*;
use bevy::window::PrimaryWindow;
use sim::GameMap;

use crate::game::{Isle, Session};
use crate::look::{self, Grade, Sky};
use crate::relief::place;
use crate::ui::OverUi;

const NEAR: f32 = 9.0;
const FAR: f32 = 46.0;
const FOV: f32 = 0.72;
/// Largeur de la bande, au bord de la fenêtre, qui fait défiler.
const EDGE: f32 = 5.0;

#[derive(Resource)]
pub struct Eye {
    /// Le point du sol au milieu de l'écran, et sa distance.
    pub at: Vec2,
    pub far: f32,
    /// Là où l'on va.
    pub to: Vec2,
    pub to_far: f32,
    pub playing: bool,
}

impl Eye {
    pub fn go(&mut self, to: Vec2) {
        self.to = to;
    }
}

/// Jusqu'où l'on voyait, pour savoir quand les ombres et la brume doivent changer.
#[derive(Default)]
struct Reach(f32);

fn half(map: &GameMap) -> Vec2 {
    let (w, h) = map.terrain.grid.span();
    vec2(w as f32, h as f32) / sim::grid::HEX as f32 / 2.0
}

fn open(mut commands: Commands) {
    commands.spawn((
        Camera3d::default(),
        Hdr,
        // L'image passe par notre propre étalonnage.
        Tonemapping::None,
        DebandDither::Disabled,
        Msaa::Off,
        Fxaa::default(),
        Bloom { intensity: 0.12, ..Bloom::NATURAL },
        Grade::default(),
        Projection::Perspective(PerspectiveProjection { fov: FOV, near: 0.5, far: 2000.0, ..default() }),
    ));
    commands.spawn((
        DirectionalLight {
            illuminance: 10_000.0,
            shadow_maps_enabled: true,
            shadow_depth_bias: 0.04,
            shadow_normal_bias: 1.4,
            ..default()
        },
        Transform::default().looking_to(-look::SUN, Vec3::Y),
        CascadeShadowConfig::default(),
    ));
}

/// Les gestes de la caméra en jeu.
#[allow(clippy::too_many_arguments)]
fn drive(
    time: Res<Time<Real>>,
    session: Res<Session>,
    isle: Res<Isle>,
    over: Res<OverUi>,
    window: Query<&Window, With<PrimaryWindow>>,
    keys: Res<ButtonInput<KeyCode>>,
    buttons: Res<ButtonInput<MouseButton>>,
    (motion, wheel): (Res<AccumulatedMouseMotion>, Res<AccumulatedMouseScroll>),
    mut eye: ResMut<Eye>,
) {
    let (Some(play), Some(map), Ok(window)) = (&session.play, &isle.map, window.single()) else {
        eye.playing = false;
        return;
    };
    let dt = time.delta_secs().min(0.1);
    if !eye.playing {
        // On arrive de haut, sur son foyer.
        let (x, z) = map.terrain.grid.center(map.starts[usize::from(play.me)]);
        (eye.playing, eye.to, eye.to_far) = (true, place(map, x, z), 21.0);
        (eye.at, eye.far) = (eye.to, 40.0);
    }
    let held = |k: KeyCode| f32::from(u8::from(keys.pressed(k)));
    let mut way = vec2(held(KeyCode::ArrowRight) - held(KeyCode::ArrowLeft), held(KeyCode::ArrowDown) - held(KeyCode::ArrowUp));
    if let Some(at) = window.cursor_position().filter(|_| window.focused) {
        let size = window.size();
        way.x += f32::from(u8::from(at.x > size.x - EDGE)) - f32::from(u8::from(at.x < EDGE));
        way.y += f32::from(u8::from(at.y > size.y - EDGE)) - f32::from(u8::from(at.y < EDGE));
    }
    let pace = eye.far * 0.95;
    eye.to += way.clamp_length_max(1.0) * pace * dt;
    if buttons.pressed(MouseButton::Middle) {
        // Le sol suit la main.
        let by = motion.delta / window.size().y * eye.far * 2.0 * (FOV / 2.0).tan();
        eye.to -= vec2(by.x, by.y * 1.25);
        eye.at = eye.to;
    }
    if !over.0 && wheel.delta.y != 0.0 {
        let notch = if wheel.unit == MouseScrollUnit::Line { wheel.delta.y } else { wheel.delta.y / 60.0 };
        eye.to_far = (eye.to_far * (-0.14 * notch).exp()).clamp(NEAR, FAR);
    }
    let bound = half(map);
    eye.to = eye.to.clamp(-bound, bound);
}

#[allow(clippy::too_many_arguments)]
fn pose(
    time: Res<Time<Real>>,
    isle: Res<Isle>,
    mut eye: ResMut<Eye>,
    mut camera: Query<&mut Transform, With<Camera3d>>,
    mut sun: Query<&mut CascadeShadowConfig>,
    mut sky: ResMut<Sky>,
    mut last: Local<Reach>,
) {
    let Ok(mut at) = camera.single_mut() else { return };
    let mut reach = FAR;
    if eye.playing {
        let by = 1.0 - (-14.0 * time.delta_secs()).exp();
        let (to, to_far) = (eye.to, eye.to_far);
        eye.at = eye.at.lerp(to, by);
        eye.far += (to_far - eye.far) * by * 0.6;
        // De près on voit les visages, de loin on voit la carte.
        let zoom = (eye.far - NEAR) / (FAR - NEAR);
        let pitch = 0.68f32.lerp(1.0, zoom);
        let look = vec3(eye.at.x, 0.6, eye.at.y);
        *at = Transform::from_translation(look + vec3(0.0, pitch.sin(), pitch.cos()) * eye.far).looking_at(look, Vec3::Y);
    } else if let Some(map) = &isle.map {
        let wide = half(map).max_element();
        reach = wide * 3.2;
        let turn = Quat::from_rotation_y(time.elapsed_secs() * 0.035);
        // L'île est à droite, le menu à gauche.
        let look = turn * vec3(-wide * 0.62, 0.0, wide * 0.1);
        let from = look + turn * vec3(0.0, 0.62f32.sin(), 0.62f32.cos()) * wide * 2.75;
        *at = Transform::from_translation(from).looking_at(look, Vec3::Y);
    }
    if (last.0 - reach).abs() < 0.5 {
        return;
    }
    last.0 = reach;
    sky.clear_until(reach * 1.1);
    for mut config in &mut sun {
        *config = CascadeShadowConfigBuilder {
            num_cascades: 3,
            first_cascade_far_bound: reach * 0.45,
            maximum_distance: reach * 1.6,
            ..default()
        }
        .build();
    }
}

pub struct EyePlugin;

/// Où la caméra a été posée pour cette image.
#[derive(SystemSet, Clone, PartialEq, Eq, Hash, Debug)]
pub struct Posed;

impl Plugin for EyePlugin {
    fn build(&self, app: &mut App) {
        app.insert_resource(Eye { at: Vec2::ZERO, far: 40.0, to: Vec2::ZERO, to_far: 21.0, playing: false })
            .insert_resource(ClearColor(look::haze()))
            .insert_resource(DirectionalLightShadowMap { size: 4096 })
            .add_systems(Startup, open)
            .add_systems(Update, (drive, pose).chain().in_set(Posed));
    }
}
