//! La caméra : elle tourne lentement autour de l'île dans le menu, et survole le jeu ensuite. Le soleil et la brume suivent.

use bevy::camera::{Hdr, ShadowLodOrigin};
use bevy::core_pipeline::tonemapping::{DebandDither, Tonemapping};
use bevy::input::mouse::{AccumulatedMouseMotion, AccumulatedMouseScroll, MouseScrollUnit};
use bevy::light::{CascadeShadowConfig, CascadeShadowConfigBuilder};
use bevy::prelude::*;
use bevy::window::PrimaryWindow;
use sim::GameMap;

use crate::film::Gaze;
use crate::game::{Isle, Session};
use crate::hand::{Mode, Picked};
use crate::keys::Keys;
use crate::look::{self, Grade, Sky};
use crate::menu::{Menu, Page};
use crate::options::Options;
use crate::relief::{Relief, place};
use crate::settings::Settings;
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

    /// Du plus près, 0, au plus loin, 1.
    pub fn zoom(&self) -> f32 {
        ((self.far - NEAR) / (FAR - NEAR)).clamp(0.0, 1.0)
    }
}

/// La caméra par laquelle on joue, parmi celles qui servent à autre chose.
#[derive(Component)]
pub struct Lens;

/// Le soleil de l'île.
#[derive(Component)]
pub struct Sun;

/// Jusqu'où l'on voyait et la finesse des ombres, pour savoir quand elles doivent changer, et la brume avec.
#[derive(Default)]
struct Reach(f32, u8);

/// La moitié de l'île, en largeur et en profondeur.
pub fn half(map: &GameMap) -> Vec2 {
    let (w, h) = map.terrain.grid.span();
    vec2(w as f32, h as f32) / sim::grid::HEX as f32 / 2.0
}

fn open(mut commands: Commands) {
    commands.spawn((
        Lens,
        Camera3d::default(),
        Hdr,
        // L'image passe par notre propre étalonnage. Le lissage et le halo sont dans `look::detail`.
        Tonemapping::None,
        DebandDither::Disabled,
        Grade::default(),
        // Quand la 3D est calculée en plus petit, il y a deux caméras : les ombres des arbres suivent celle-ci.
        ShadowLodOrigin,
        Projection::Perspective(PerspectiveProjection { fov: FOV, near: 0.5, far: 2000.0, ..default() }),
    ));
    commands.spawn((Sun, look::sunlight(), CascadeShadowConfig::default()));
}

/// La caméra qui regarde cet endroit, d'aussi loin et sous ces angles.
pub fn aim(relief: &Relief, Gaze { at, far, turn, tilt }: Gaze) -> Transform {
    let (look, tilt) = (vec3(at.x, relief.floor(at) + 0.6, at.y), tilt.to_radians());
    let back = Quat::from_rotation_y(turn.to_radians()) * vec3(0.0, tilt.sin(), tilt.cos());
    Transform::from_translation(look + back * far).looking_at(look, Vec3::Y)
}

/// De combien de crans la molette a tourné. Un pavé tactile en donne des fractions.
pub fn notches(wheel: &AccumulatedMouseScroll) -> f32 {
    if wheel.unit == MouseScrollUnit::Line { wheel.delta.y } else { wheel.delta.y / 60.0 }
}

/// Les gestes de la caméra en jeu.
#[allow(clippy::too_many_arguments)]
fn drive(
    time: Res<Time<Real>>,
    session: Res<Session>,
    isle: Res<Isle>,
    over: Res<OverUi>,
    window: Query<&Window, With<PrimaryWindow>>,
    (settings, options, keys): (Res<Settings>, Res<Options>, Keys),
    buttons: Res<ButtonInput<MouseButton>>,
    (motion, wheel, picked): (Res<AccumulatedMouseMotion>, Res<AccumulatedMouseScroll>, Res<Picked>),
    mut eye: ResMut<Eye>,
) {
    let (Some(play), Some(map), Ok(window)) = (&session.play, &isle.map, window.single()) else {
        eye.playing = false;
        return;
    };
    let dt = time.delta_secs().min(0.1);
    if !eye.playing {
        // On arrive de haut, sur son foyer, ou là où l'on en était.
        let (x, z) = map.terrain.grid.center(map.starts[usize::from(play.me)]);
        let home = (place(map, x, z), 21.0);
        (eye.to, eye.to_far) = play.desk.eye.map_or(home, |(x, y, far)| (vec2(x, y), far.clamp(NEAR, FAR)));
        eye.playing = true;
        (eye.at, eye.far) = (eye.to, 40.0);
    }
    // Les réglages sont ouverts, ou un film passe : la main n'est plus au jeu.
    if options.0 || play.film.is_some() {
        return;
    }
    let pace = |percent: u16| eye.far * 0.95 * f32::from(percent) / 100.0 * dt;
    let mut by = keys.way() * pace(settings.pan_keys);
    if let Some(at) = window.cursor_position().filter(|_| settings.edges && window.focused) {
        let is = |on: bool| f32::from(u8::from(on));
        let size = window.size();
        let way = vec2(is(at.x > size.x - EDGE) - is(at.x < EDGE), is(at.y > size.y - EDGE) - is(at.y < EDGE));
        by += way.clamp_length_max(1.0) * pace(settings.pan_edges);
    }
    eye.to += by;
    if buttons.pressed(MouseButton::Middle) {
        // Le sol suit la main.
        let by = motion.delta / window.size().y * eye.far * 2.0 * (FOV / 2.0).tan();
        eye.to -= vec2(by.x, by.y * 1.25);
        eye.at = eye.to;
    }
    // La molette tourne le bâtiment que l'on pose ; avec Ctrl, elle rapproche et éloigne comme d'habitude.
    let turning = matches!(picked.mode, Mode::Place(_)) && !keys.ctrl();
    if !over.0 && !turning && wheel.delta.y != 0.0 {
        let notch = notches(&wheel) * f32::from(settings.wheel) / 100.0 * if settings.flip_zoom { -1.0 } else { 1.0 };
        eye.to_far = (eye.to_far * (-0.14 * notch).exp()).clamp(NEAR, FAR);
    }
    let bound = half(map);
    eye.to = eye.to.clamp(-bound, bound);
}

#[allow(clippy::too_many_arguments)]
fn pose(
    time: Res<Time<Real>>,
    (isle, settings, session, menu): (Res<Isle>, Res<Settings>, Res<Session>, Res<Menu>),
    mut eye: ResMut<Eye>,
    mut camera: Query<&mut Transform, With<Lens>>,
    mut sun: Query<&mut CascadeShadowConfig, With<Sun>>,
    mut sky: ResMut<Sky>,
    (mut last, mut frame): (Local<Reach>, Local<Vec3>),
) {
    let Ok(mut at) = camera.single_mut() else { return };
    let mut reach = FAR;
    if let (Some(film), Some(relief)) = (session.film(), &isle.relief) {
        // Le jeu suit la caméra du film : c'est là qu'il met le détail.
        let gaze = film.plan.gaze(film.at);
        (eye.at, eye.to, eye.far, eye.to_far) = (gaze.at, gaze.at, gaze.far, gaze.far);
        reach = FAR.max(gaze.far * 1.3);
        *at = aim(relief, gaze);
    } else if eye.playing {
        let by = 1.0 - (-14.0 * time.delta_secs()).exp();
        let (to, to_far) = (eye.to, eye.to_far);
        eye.at = eye.at.lerp(to, by);
        eye.far += (to_far - eye.far) * by * 0.6;
        // De près on voit les visages, de loin on voit la carte.
        let zoom = eye.zoom();
        let pitch = 0.68f32.lerp(1.0, zoom);
        let look = vec3(eye.at.x, 0.6, eye.at.y);
        *at = Transform::from_translation(look + vec3(0.0, pitch.sin(), pitch.cos()) * eye.far).looking_at(look, Vec3::Y);
    } else if let Some(map) = &isle.map {
        let wide = half(map).max_element();
        let turn = Quat::from_rotation_y(time.elapsed_secs() * 0.035);
        // L'île reste là où aucun panneau ne la cache : on vise d'autant à côté d'elle, en travers et en profondeur, de plus
        // ou moins loin.
        let to = match menu.page {
            _ if session.room.is_some() => vec3(-0.24, -0.08, 3.6),
            Page::Party => vec3(-0.55, -0.2, 2.8),
            _ => vec3(-0.62, 0.1, 2.75),
        };
        reach = wide * (to.z + 0.45);
        *frame = if *frame == Vec3::ZERO { to } else { frame.lerp(to, 1.0 - (-4.0 * time.delta_secs()).exp()) };
        let look = turn * vec3(frame.x, 0.0, frame.y) * wide;
        let from = look + turn * vec3(0.0, 0.62f32.sin(), 0.62f32.cos()) * wide * frame.z;
        *at = Transform::from_translation(from).looking_at(look, Vec3::Y);
    }
    let fine = settings.details.shadows;
    if (last.0 - reach).abs() < 0.5 && last.1 == fine {
        return;
    }
    *last = Reach(reach, fine);
    sky.clear_until(reach * 1.1);
    for mut config in &mut sun {
        *config = CascadeShadowConfigBuilder {
            num_cascades: if fine < 2 { 2 } else { 3 },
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
            .add_systems(Startup, open)
            .add_systems(Update, (drive, pose).chain().in_set(Posed));
    }
}
