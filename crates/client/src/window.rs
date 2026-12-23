//! La fenêtre : la place qu'elle prend, la souris qu'elle retient, le rythme des images, et son icône.

use std::sync::Arc;
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{Duration, Instant};

use bevy::app::RunFixedMainLoop;
use bevy::ecs::system::NonSendMarker;
use bevy::prelude::*;
use bevy::render::render_resource::PollType;
use bevy::render::renderer::{RenderDevice, RenderQueue};
use bevy::render::{Render, RenderApp, RenderSystems};
use bevy::window::{
    CursorGrabMode, CursorOptions, Monitor, MonitorSelection, PresentMode, PrimaryWindow, VideoModeSelection, WindowMode,
};
use bevy::winit::WINIT_WINDOWS;
use winit::window::Icon;

use crate::game::Session;
use crate::hud::Paused;
use crate::keys::{Action, Keys};
use crate::options::{Guarded, Options, waiting};
use crate::palette::rgb;
use crate::settings::{Confine, Display, Settings};
use crate::text::T;
use crate::ui::{INK, Look, NIGHT};

/// Passe de la fenêtre au dernier plein écran choisi, et retour.
fn toggle(keys: Keys, mut settings: ResMut<Settings>, mut full: Local<Display>) {
    if settings.display != Display::Window {
        *full = settings.display;
    }
    if keys.just(Action::Fullscreen) {
        settings.display = match (settings.display, *full) {
            (Display::Window, Display::Window) => Display::Borderless,
            (Display::Window, full) => full,
            _ => Display::Window,
        };
    }
}

/// La fenêtre suit les réglages. Seul un réglage qui change la touche : on peut la déplacer à la main ensuite.
fn fill(
    settings: Res<Settings>,
    monitors: Query<(Entity, &Monitor)>,
    mut window: Query<&mut Window, With<PrimaryWindow>>,
    mut last: Local<Option<(Display, String, bool)>>,
    mut size: Local<UVec2>,
) {
    // Les écrans arrivent un instant après la fenêtre.
    if monitors.is_empty() || !settings.is_changed() && last.is_some() {
        return;
    }
    let Ok(mut window) = window.single_mut() else { return };
    let now = (settings.display, settings.monitor.clone(), settings.vsync);
    if last.as_ref() == Some(&now) {
        return;
    }
    let was = last.replace(now);
    let named = monitors.iter().find(|(_, m)| m.name.as_ref().is_some_and(|n| *n == settings.monitor)).map(|(e, _)| e);
    let at = named.map_or(MonitorSelection::Current, MonitorSelection::Entity);
    let mode = match settings.display {
        Display::Window => WindowMode::Windowed,
        Display::Borderless => WindowMode::BorderlessFullscreen(at),
        Display::Full => WindowMode::Fullscreen(at, VideoModeSelection::Current),
    };
    if was.as_ref().is_none_or(|w| w.0 == Display::Window) {
        *size = window.resolution.physical_size();
    }
    if window.mode != mode {
        window.mode = mode;
        // Sans cela, la fenêtre garderait en revenant la taille de l'écran entier.
        if mode == WindowMode::Windowed {
            window.resolution.set_physical_resolution(size.x, size.y);
        }
    }
    if settings.display == Display::Window && named.is_some() && was.as_ref().is_none_or(|w| w.1 != settings.monitor) {
        window.position = WindowPosition::Centered(at);
    }
    if was.is_none_or(|w| w.2 != settings.vsync) {
        window.present_mode = if settings.vsync { PresentMode::AutoVsync } else { PresentMode::AutoNoVsync };
    }
}

/// Avec deux écrans, le défilement au bord ne marche que si la souris ne s'échappe pas.
fn hold(
    settings: Res<Settings>,
    (session, paused, options): (Res<Session>, Res<Paused>, Res<Options>),
    mut window: Query<(&Window, &mut CursorOptions), With<PrimaryWindow>>,
) {
    let Ok((window, mut cursor)) = window.single_mut() else { return };
    let wanted = match settings.confine {
        Confine::Never => false,
        Confine::Full => settings.display != Display::Window,
        Confine::Always => true,
    };
    let keep = wanted && window.focused && session.play.is_some() && !paused.0 && !options.0;
    let grab = if keep { CursorGrabMode::Confined } else { CursorGrabMode::None };
    if cursor.grab_mode != grab {
        cursor.grab_mode = grab;
    }
}

/// Attend, s'il le faut, l'heure de l'image suivante. Le sommeil du système est un peu long : on finit en comptant.
fn pace(settings: Res<Settings>, mut next: Local<Option<Instant>>) {
    if settings.limit == 0 {
        *next = None;
        return;
    }
    let step = Duration::from_secs_f64(1.0 / f64::from(settings.limit));
    let now = Instant::now();
    // En retard de plus d'une image : on repart d'ici, sans courir après le temps perdu.
    let when = next.filter(|n| *n + step > now).unwrap_or(now);
    if let Some(long) = when.checked_duration_since(now) {
        std::thread::sleep(long.saturating_sub(Duration::from_micros(1500)));
        while Instant::now() < when {
            std::hint::spin_loop();
        }
    }
    *next = Some(when + step);
}

/// Combien d'images la carte graphique peut avoir en retard. L'écran en retient déjà deux ou trois d'ordinaire.
const AHEAD: u32 = 4;
/// Une carte qui ne répond plus ne doit pas figer le jeu.
const STUCK: Duration = Duration::from_secs(5);

/// Attend la carte graphique quand elle prend du retard. Sans carte, tout se dessine lentement et l'écran ne retient
/// personne : les images commandées s'empileraient jusqu'à remplir la mémoire.
fn wait(device: Res<RenderDevice>, queue: Res<RenderQueue>, late: Local<Arc<AtomicU32>>) {
    late.fetch_add(1, Ordering::Relaxed);
    let done = Arc::clone(&late);
    queue.on_submitted_work_done(move || {
        done.fetch_sub(1, Ordering::Relaxed);
    });
    let start = Instant::now();
    while late.load(Ordering::Relaxed) > AHEAD && start.elapsed() < STUCK {
        if device.poll(PollType::Poll).is_err() {
            break;
        }
        std::thread::sleep(Duration::from_millis(1));
    }
}

/// Ce que l'on laisse à la carte graphique pour finir, quand on quitte.
const LEAVE: Duration = Duration::from_secs(2);

/// Quitter ne fait attendre personne. Avant de se fermer, le jeu laisse la carte finir les images déjà demandées : une
/// machine lente y passerait des secondes, fenêtre figée. Passé ce délai, on part quand même.
fn leave(mut quit: MessageReader<AppExit>) {
    if let Some(exit) = quit.read().last() {
        let code = if exit.is_success() { 0 } else { 1 };
        std::thread::spawn(move || {
            std::thread::sleep(LEAVE);
            std::process::exit(code);
        });
    }
}

/// Les images par seconde, en haut de l'écran.
#[derive(Component)]
struct Counter;

#[derive(Component)]
struct Rate;

fn sign(mut commands: Commands, look: Res<Look>) {
    let place = Node { position_type: PositionType::Absolute, width: percent(100), top: px(3), ..default() };
    let place = Node { justify_content: JustifyContent::Center, ..place };
    commands.spawn((Counter, place, GlobalZIndex(30), Visibility::Hidden, Pickable::IGNORE)).with_children(|p| {
        let node = Node { padding: UiRect::axes(px(9), px(1)), border_radius: BorderRadius::all(px(6)), ..default() };
        p.spawn((node, BackgroundColor(rgb(NIGHT).with_alpha(0.62)), Pickable::IGNORE)).with_children(|p| {
            p.spawn((look.strong("…", 15.0, INK), Rate));
        });
    });
}

fn count(
    time: Res<Time<Real>>,
    settings: Res<Settings>,
    mut counter: Query<&mut Visibility, With<Counter>>,
    mut text: Query<&mut Text, With<Rate>>,
    mut seen: Local<(u32, f32)>,
) {
    let (Ok(mut counter), Ok(mut text)) = (counter.single_mut(), text.single_mut()) else { return };
    counter.set_if_neq(if settings.show_fps { Visibility::Inherited } else { Visibility::Hidden });
    seen.0 += 1;
    seen.1 += time.delta_secs();
    if seen.1 >= 0.5 {
        if settings.show_fps {
            text.0 = settings.lang.with(T::Fps, (seen.0 as f32 / seen.1).round());
        }
        *seen = (0, 0.0);
    }
}

/// L'icône de la fenêtre et de la barre des tâches, et si elle est vraiment devant : Bevy le croit d'office. Les fenêtres n'existent que sur le fil principal, d'où `NonSendMarker`.
fn badge(mut window: Query<(Entity, &mut Window), With<PrimaryWindow>>, mut done: Local<bool>, _: NonSendMarker) {
    const SIDE: u32 = 64;
    if *done {
        return;
    }
    let Ok((e, mut state)) = window.single_mut() else { return };
    let pixels = include_bytes!("../icon-64.rgba").to_vec();
    let Ok(icon) = Icon::from_rgba(pixels, SIDE, SIDE) else { return };
    WINIT_WINDOWS.with_borrow(|all| {
        if let Some(window) = all.get_window(e) {
            #[cfg(windows)]
            winit::platform::windows::WindowExtWindows::set_taskbar_icon(&**window, Some(icon.clone()));
            window.set_window_icon(Some(icon));
            state.focused = window.has_focus();
            *done = true;
        }
    });
}

pub struct WindowPlugin;

impl Plugin for WindowPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(RunFixedMainLoop, toggle.before(Guarded).run_if(not(waiting)))
            .add_systems(Startup, sign)
            .add_systems(Update, (fill, hold, count, badge))
            .add_systems(Last, (pace, leave));
        if let Some(render) = app.get_sub_app_mut(RenderApp) {
            render.add_systems(Render, wait.in_set(RenderSystems::Cleanup));
        }
    }
}
