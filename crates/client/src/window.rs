//! La fenêtre : F11 pour le plein écran, la souris retenue au bord en jeu, et l'icône.

use bevy::ecs::system::NonSendMarker;
use bevy::prelude::*;
use bevy::window::{CursorGrabMode, CursorOptions, MonitorSelection, PrimaryWindow, WindowMode};
use bevy::winit::WINIT_WINDOWS;
use winit::window::Icon;

use crate::game::Session;
use crate::hud::Paused;
use crate::settings::Settings;

fn fill(
    keys: Res<ButtonInput<KeyCode>>,
    mut settings: ResMut<Settings>,
    (session, paused): (Res<Session>, Res<Paused>),
    mut window: Query<(&mut Window, &mut CursorOptions), With<PrimaryWindow>>,
) {
    if keys.just_pressed(KeyCode::F11) {
        settings.fullscreen = !settings.fullscreen;
    }
    let Ok((mut window, mut cursor)) = window.single_mut() else { return };
    let mode =
        if settings.fullscreen { WindowMode::BorderlessFullscreen(MonitorSelection::Current) } else { WindowMode::Windowed };
    if window.mode != mode {
        window.mode = mode;
    }
    // Avec deux écrans, le défilement au bord ne marche que si la souris ne s'échappe pas.
    let keep = settings.fullscreen && window.focused && session.play.is_some() && !paused.0;
    let grab = if keep { CursorGrabMode::Confined } else { CursorGrabMode::None };
    if cursor.grab_mode != grab {
        cursor.grab_mode = grab;
    }
}

/// L'icône de la fenêtre et de la barre des tâches. Les fenêtres n'existent que sur le fil principal, d'où `NonSendMarker`.
fn badge(window: Query<Entity, With<PrimaryWindow>>, mut done: Local<bool>, _: NonSendMarker) {
    const SIDE: u32 = 64;
    let Ok(e) = window.single() else { return };
    if *done {
        return;
    }
    let pixels = include_bytes!("../icon-64.rgba").to_vec();
    let Ok(icon) = Icon::from_rgba(pixels, SIDE, SIDE) else { return };
    WINIT_WINDOWS.with_borrow(|all| {
        if let Some(window) = all.get_window(e) {
            #[cfg(windows)]
            winit::platform::windows::WindowExtWindows::set_taskbar_icon(&**window, Some(icon.clone()));
            window.set_window_icon(Some(icon));
            *done = true;
        }
    });
}

pub struct WindowPlugin;

impl Plugin for WindowPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, (fill, badge));
    }
}
