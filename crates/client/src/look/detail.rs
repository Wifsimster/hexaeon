//! Le détail de l'image, selon les réglages : les ombres, le lissage, le halo, la finesse de la 3D, la clarté, et les
//! couleurs des joueurs.

use bevy::anti_alias::fxaa::Fxaa;
use bevy::anti_alias::smaa::{Smaa, SmaaPreset};
use bevy::camera::visibility::RenderLayers;
use bevy::camera::{ImageRenderTarget, RenderTarget};
use bevy::light::DirectionalLightShadowMap;
use bevy::mesh::MeshTag;
use bevy::post_process::bloom::Bloom;
use bevy::prelude::*;
use bevy::render::render_resource::TextureFormat;
use bevy::render::renderer::RenderAdapterInfo;
use bevy::window::PrimaryWindow;
use wgpu_types::DeviceType;

use super::Grade;
use super::library::tag;
use crate::eye::{Lens, Sun};
use crate::palette::{TEAMS, rgb};
use crate::settings::{Details, Settings, Smooth};

fn tune(
    mut commands: Commands,
    settings: Res<Settings>,
    mut eye: Query<(Entity, &mut Grade), With<Lens>>,
    mut suns: Query<&mut DirectionalLight, With<Sun>>,
    mut map: ResMut<DirectionalLightShadowMap>,
    mut done: Local<bool>,
) {
    if *done && !settings.is_changed() {
        return;
    }
    let Ok((eye, mut grade)) = eye.single_mut() else { return };
    *done = true;
    let d = settings.details;
    grade.brighten(f32::from(settings.bright) / 100.0);
    let size = [1024, 1024, 2048, 4096][usize::from(d.shadows)];
    if map.size != size {
        map.size = size;
    }
    for mut sun in &mut suns {
        if sun.shadow_maps_enabled != (d.shadows > 0) {
            sun.shadow_maps_enabled = d.shadows > 0;
        }
    }
    let mut eye = commands.entity(eye);
    if d.bloom {
        eye.insert(Bloom { intensity: 0.12, ..Bloom::NATURAL });
    } else {
        eye.remove::<Bloom>();
    }
    eye.insert(if d.smooth == Smooth::Msaa { Msaa::Sample4 } else { Msaa::Off });
    match d.smooth {
        Smooth::Fxaa => eye.remove::<Smaa>().insert(Fxaa::default()),
        Smooth::Smaa => eye.remove::<Fxaa>().insert(Smaa { preset: SmaaPreset::High }),
        Smooth::None | Smooth::Msaa => eye.remove::<(Fxaa, Smaa)>(),
    };
}

/// Ce qui montre à l'écran la 3D calculée en plus petit.
#[derive(Component)]
struct Screen;

/// Presque tout le prix de la 3D tient au nombre de points. Les textes et les boutons, eux, restent nets : ils sont
/// dessinés par-dessus, à la taille de l'écran.
fn shrink(
    mut commands: Commands,
    settings: Res<Settings>,
    window: Query<&Window, With<PrimaryWindow>>,
    mut eye: Query<(Entity, &mut Projection), With<Lens>>,
    screens: Query<Entity, With<Screen>>,
    mut images: ResMut<Assets<Image>>,
    mut last: Local<Option<(UVec2, f32)>>,
) {
    let (Ok(window), Ok((eye, mut lens))) = (window.single(), eye.single_mut()) else { return };
    let whole = window.physical_size();
    let part = f32::from(settings.details.render) / 100.0;
    let small = (part < 1.0).then(|| {
        let size = (whole.as_vec2() * part).round().as_uvec2();
        (size, size.y as f32 / window.height())
    });
    // Fenêtre réduite dans la barre : rien à dessiner.
    if whole.min_element() < 2 || small == *last {
        return;
    }
    *last = small;
    for e in &screens {
        commands.entity(e).despawn();
    }
    // La caméra ne relit sa cible que si son optique a bougé.
    lens.set_changed();
    let Some((size, scale_factor)) = small else {
        commands.entity(eye).insert(RenderTarget::default());
        return;
    };
    let handle = images.add(Image::new_target_texture(size.x, size.y, TextureFormat::Rgba8UnormSrgb, None));
    commands.entity(eye).insert(RenderTarget::Image(ImageRenderTarget { handle: handle.clone(), scale_factor }));
    // Elle ne voit rien du monde : l'interface, elle, ne connaît pas les calques.
    commands.spawn((Screen, Camera2d, Camera { order: 1, ..default() }, Msaa::Off, RenderLayers::none()));
    commands.spawn((
        Screen,
        ImageNode::new(handle),
        Node { position_type: PositionType::Absolute, width: percent(100), height: percent(100), ..default() },
        GlobalZIndex(-20),
        Pickable::IGNORE,
    ));
}

/// Les joueurs changent de couleurs : ce qui porte déjà les anciennes les échange, sans rien refaire.
fn dye(settings: Res<Settings>, mut tags: Query<&mut MeshTag>, mut faces: Query<&mut BackgroundColor>) {
    if !settings.is_changed() {
        return;
    }
    let Some([old, new]) = TEAMS.suit(settings.safe_colors) else { return };
    let short = |c: u32| tag(c, 0).value;
    for mut tag in &mut tags {
        if let Some(k) = old.iter().position(|c| short(*c) == tag.value & 0xffff) {
            tag.value = tag.value & 0xffff_0000 | short(new[k]);
        }
    }
    for mut face in &mut faces {
        if let Some(k) = old.iter().position(|c| rgb(*c) == face.0) {
            face.0 = rgb(new[k]);
        }
    }
}

/// Une image plus lente que cela est lente, et l'on en juge sur tant de secondes.
const SLOW: f32 = 1.0 / 45.0;
const TRIAL: f32 = 4.0;

/// À la première ouverture, la qualité baisse toute seule tant que l'image traîne. Dès que la personne choisit
/// elle-même, ou aux ouvertures suivantes, le jeu n'y touche plus.
fn suit(
    time: Res<Time<Real>>,
    card: Res<RenderAdapterInfo>,
    window: Query<&Window, With<PrimaryWindow>>,
    mut settings: ResMut<Settings>,
    mut given: Local<Option<Details>>,
    mut slow: Local<f32>,
    mut seen: Local<f32>,
) {
    if !settings.first {
        return;
    }
    let Some(was) = *given else {
        // La carte d'un portable léger commence en bas.
        if card.device_type != DeviceType::DiscreteGpu {
            settings.details = Details::PRESETS[0];
        }
        *given = Some(settings.details);
        return;
    };
    if was != settings.details || settings.limit != 0 {
        settings.first = false;
        return;
    }
    // Derrière une autre fenêtre, le jeu ralentit exprès.
    if !window.single().is_ok_and(|w| w.focused) {
        (*slow, *seen) = (0.0, 0.0);
        return;
    }
    let dt = time.delta_secs();
    *seen += dt;
    *slow += if dt > SLOW { dt } else { 0.0 };
    if *seen < TRIAL {
        return;
    }
    if *slow > *seen * 0.6
        && let Some(k) = settings.details.quality().filter(|k| *k > 0)
    {
        settings.details = Details::PRESETS[k - 1];
        *given = Some(settings.details);
    }
    (*slow, *seen) = (0.0, 0.0);
}

pub struct DetailPlugin;

impl Plugin for DetailPlugin {
    fn build(&self, app: &mut App) {
        // Les couleurs d'abord : tout ce qui se dessine ensuite prend déjà les bonnes.
        app.add_systems(PreUpdate, dye).add_systems(Update, (suit, tune, shrink).chain());
    }
}
