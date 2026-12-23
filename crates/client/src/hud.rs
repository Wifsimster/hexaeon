//! L'écran de jeu : l'époque et l'heure, la partie, ce qui est choisi, ce que l'on peut ordonner.

use bevy::input::keyboard::Key;
use bevy::prelude::*;
use bevy::ui_widgets::Activate;
use bevy::window::PrimaryWindow;
use sim::{Command, Kind};

use crate::game::{Isle, Session, Status};
use crate::icons::Icon;
use crate::menu::{Fresher, update_chip};
use crate::palette::{TEAMS, rgb};
use crate::settings::Settings;
use crate::text::{Lang, T};
use crate::ui::*;
use crate::units::{Picked, letter};

const SPEEDS: [u8; 3] = [1, 2, 3];

/// La pause est ouverte.
#[derive(Resource, Default)]
pub struct Paused(pub bool);

#[derive(Component, Clone, Copy, PartialEq, Debug)]
enum Act {
    Speed(u8),
    Hold,
    Open,
    Resume,
    Leave,
    Move,
    Stop,
    All,
    Keep(Kind),
}

#[derive(Component)]
struct Hud;

#[derive(Component)]
struct Clock;

#[derive(Component)]
struct Band;

fn act(
    on: On<Activate>,
    acts: Query<&Act>,
    mut session: ResMut<Session>,
    mut picked: ResMut<Picked>,
    mut paused: ResMut<Paused>,
) {
    let Ok(&act) = acts.get(on.entity) else { return };
    let Some(play) = &mut session.play else { return };
    match act {
        Act::Speed(s) => (play.speed, play.paused) = (s, false),
        Act::Hold => play.paused = !play.paused,
        Act::Open => paused.0 = true,
        Act::Resume => paused.0 = false,
        Act::Leave => {
            paused.0 = false;
            session.leave();
        }
        Act::Move => picked.aiming = !picked.aiming,
        Act::Stop => session.command(Command::Stop { units: picked.units.clone() }),
        Act::All => picked.all(play),
        Act::Keep(kind) => {
            let units = &play.world.units;
            picked.units.retain(|id| units.iter().any(|u| u.id == *id && u.kind == kind));
        }
    }
}

fn keys(
    keys: Res<ButtonInput<KeyCode>>,
    letters: Res<ButtonInput<Key>>,
    mut session: ResMut<Session>,
    mut picked: ResMut<Picked>,
    mut paused: ResMut<Paused>,
    mut was: Local<bool>,
) {
    let Some(play) = &mut session.play else {
        paused.0 = false;
        return;
    };
    if keys.just_pressed(KeyCode::Escape) {
        if picked.aiming {
            picked.aiming = false;
        } else {
            paused.0 = !paused.0;
        }
    }
    if play.online() {
        return;
    }
    // Seul, ouvrir la pause arrête le temps, et la fermer le relance.
    if paused.0 != *was {
        *was = paused.0;
        play.paused = paused.0;
    }
    if keys.just_pressed(KeyCode::Space) && !paused.0 {
        play.paused = !play.paused;
    }
    if letter(&letters, '+') || keys.just_pressed(KeyCode::NumpadAdd) {
        play.speed = (play.speed + 1).min(3);
    }
    if letter(&letters, '-') || keys.just_pressed(KeyCode::NumpadSubtract) {
        play.speed = (play.speed - 1).max(1);
    }
}

pub fn kind_look(kind: Kind) -> (Icon, T) {
    match kind {
        Kind::Settler => (Icon::Basket, T::Settlers),
        Kind::Hunter => (Icon::Spear, T::Hunters),
        Kind::Warrior => (Icon::Spear, T::Warriors),
    }
}

fn order(p: &mut ChildSpawnerCommands, look: &Look, lang: Lang, (icon, text, touch): (Icon, T, &str), tone: Tone, act: Act) {
    let node = Node { width: px(112), height: px(100), padding: px(8).all(), ..column(5.0) };
    p.spawn(look.button(node, tone, act)).with_children(|p| {
        p.spawn(look.icon(icon, 28.0, INK));
        p.spawn(look.strong(lang.get(text), 14.0, INK));
        key(p, look, touch);
    });
}

fn square(p: &mut ChildSpawnerCommands, look: &Look, icon: Icon, on: bool, act: Act) {
    p.spawn(look.button(Node { width: px(42), height: px(42), ..default() }, look.choice(on), act)).with_children(|p| {
        p.spawn(look.icon(icon, 20.0, INK));
    });
}

fn corner(left: bool, top: bool) -> Node {
    let gap = |on: bool| if on { px(20) } else { auto() };
    Node {
        position_type: PositionType::Absolute,
        left: gap(left),
        right: gap(!left),
        top: gap(top),
        bottom: gap(!top),
        ..default()
    }
}

#[allow(clippy::too_many_arguments)]
fn draw(
    mut commands: Commands,
    look: Res<Look>,
    (settings, session, isle): (Res<Settings>, Res<Session>, Res<Isle>),
    (picked, paused, fresh): (Res<Picked>, Res<Paused>, Res<Fresher>),
    old: Query<Entity, With<Hud>>,
    mut last: Local<String>,
) {
    let update = fresh.0.now();
    let counts = |play: &crate::game::Play| {
        Kind::ALL.map(|kind| play.world.units.iter().filter(|u| u.kind == kind && picked.units.contains(&u.id)).count())
    };
    let now = session.play.as_ref().map_or(String::new(), |play| {
        let seats = session.room.as_ref().map(|r| &r.seats);
        let state = (settings.lang, look.age, counts(play), picked.aiming, play.speed, play.paused, paused.0, session.status);
        format!("{state:?}{seats:?}{}{}{update:?}", play.desync, play.behind() > 30)
    });
    if now == *last {
        return;
    }
    *last = now;
    for e in &old {
        commands.entity(e).despawn();
    }
    let Some(play) = &session.play else { return };
    let (look, lang) = (&*look, settings.lang);

    // L'époque, l'heure et la graine.
    let pad = UiRect::axes(px(20), px(12));
    commands
        .spawn((
            Hud,
            look.panel(Node { padding: pad, column_gap: px(16), align_items: AlignItems::Center, ..corner(true, true) }),
        ))
        .with_children(|p| {
            p.spawn(look.icon(Icon::Eon, 40.0, look.accent()));
            p.spawn(column(0.0)).with_children(|p| {
                p.spawn(look.title(lang.get(T::AGES[look.age]), 24.0));
                p.spawn(row(8.0)).with_children(|p| {
                    p.spawn(look.icon(Icon::Clock, 15.0, SOFT));
                    p.spawn((Clock, look.strong("0:00", 16.0, SOFT)));
                    p.spawn(look.text(&isle.wanted.seed, 16.0, SOFT));
                });
            });
        });

    // La vitesse, les joueurs, la pause.
    let pad = UiRect::axes(px(12), px(10));
    commands
        .spawn((
            Hud,
            look.panel(Node { padding: pad, column_gap: px(8), align_items: AlignItems::Center, ..corner(false, true) }),
        ))
        .with_children(|p| {
            if play.online() {
                for (k, seat) in session.room.iter().flat_map(|r| r.seats.iter().enumerate()) {
                    p.spawn(Node { padding: UiRect::axes(px(8), px(0)), ..row(8.0) }).with_children(|p| {
                        p.spawn(dot(if seat.online { TEAMS[k] } else { SOFT }, 12.0));
                        p.spawn(look.strong(&seat.name, 17.0, if seat.online { INK } else { SOFT }));
                    });
                }
            } else {
                square(p, look, if play.paused { Icon::Play } else { Icon::Pause }, play.paused, Act::Hold);
                for s in SPEEDS {
                    let node = Node { width: px(42), height: px(42), ..default() };
                    let on = play.speed == s && !play.paused;
                    p.spawn(look.button(node, look.choice(on), Act::Speed(s))).with_children(|p| {
                        p.spawn(look.strong(&format!("×{s}"), 17.0, INK));
                    });
                }
            }
            square(p, look, Icon::Menu, false, Act::Open);
        });

    // Ce qui est choisi.
    let counts = counts(play);
    let total: usize = counts.iter().sum();
    let bottom = Node {
        position_type: PositionType::Absolute,
        bottom: px(20),
        width: percent(100),
        justify_content: JustifyContent::Center,
        ..default()
    };
    commands.spawn((Hud, bottom, Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.panel(Node { padding: px(14).all(), min_height: px(64), ..row(12.0) })).with_children(|p| {
            if picked.aiming {
                p.spawn(look.icon(Icon::Move, 22.0, look.accent()));
                p.spawn(look.strong(lang.get(T::PickTarget), 18.0, INK));
            } else if total == 0 {
                p.spawn(look.text(lang.get(T::Nothing), 18.0, SOFT));
            }
            if picked.aiming || total == 0 {
                return;
            }
            for (kind, n) in Kind::ALL.into_iter().zip(counts).filter(|(_, n)| *n > 0) {
                let (icon, text) = kind_look(kind);
                let node = Node { padding: UiRect::axes(px(16), px(9)), column_gap: px(12), ..default() };
                p.spawn(look.button(node, look.quiet(), Act::Keep(kind))).with_children(|p| {
                    p.spawn(look.icon(icon, 26.0, look.accent()));
                    p.spawn(look.title(&n.to_string(), 24.0));
                    p.spawn(look.text(lang.get(text), 17.0, SOFT));
                });
            }
        });
    });

    // Les ordres possibles.
    commands.spawn((Hud, look.panel(Node { padding: px(12).all(), column_gap: px(8), ..corner(false, false) }))).with_children(
        |p| {
            if total > 0 {
                order(p, look, lang, (Icon::Move, T::Move, "M"), look.choice(picked.aiming), Act::Move);
                order(p, look, lang, (Icon::Stop, T::Stop, "S"), look.quiet(), Act::Stop);
            }
            order(p, look, lang, (Icon::All, T::Everyone, "A"), look.quiet(), Act::All);
        },
    );

    // Ce qui ne va pas.
    let trouble = if play.desync {
        Some((T::Desync, BAD))
    } else if session.status == Status::Reconnecting {
        Some((T::Reconnecting, BAD))
    } else if play.behind() > 30 {
        Some((T::CatchingUp, INK))
    } else {
        None
    };
    if let Some((text, color)) = trouble {
        let top = Node {
            position_type: PositionType::Absolute,
            top: px(110),
            width: percent(100),
            justify_content: JustifyContent::Center,
            ..default()
        };
        commands.spawn((Hud, top, Pickable::IGNORE)).with_children(|p| {
            p.spawn(look.panel(Node { padding: UiRect::axes(px(24), px(14)), ..default() })).with_children(|p| {
                p.spawn(look.strong(lang.get(text), 20.0, color));
            });
        });
    }
    if !paused.0 {
        return;
    }
    let veil = Node {
        position_type: PositionType::Absolute,
        width: percent(100),
        height: percent(100),
        justify_content: JustifyContent::Center,
        align_items: AlignItems::Center,
        ..default()
    };
    commands.spawn((Hud, veil, BackgroundColor(rgb(NIGHT).with_alpha(0.55)), Solid, GlobalZIndex(5))).with_children(|p| {
        p.spawn(look.panel(Node { width: px(500), padding: px(28).all(), ..column(12.0) })).with_children(|p| {
            p.spawn(look.title(lang.get(T::Pause), 34.0));
            for (text, act, tone, color) in
                [(T::Resume, Act::Resume, look.main(), NIGHT), (T::Leave, Act::Leave, look.quiet(), INK)]
            {
                p.spawn(look.button(Node { height: px(54), ..default() }, tone, act)).with_children(|p| {
                    p.spawn(look.strong(lang.get(text), 21.0, color));
                });
            }
            p.spawn(Node { height: px(4), ..default() });
            p.spawn(look.strong(lang.get(T::Controls), 16.0, SOFT));
            for text in [T::HelpSelect, T::HelpMove, T::HelpCamera, T::HelpZoom, T::HelpGroups] {
                p.spawn(look.text(lang.get(text), 18.0, INK));
            }
            update_chip(p, look, lang, &update);
        });
    });
}

fn tell(session: Res<Session>, mut clocks: Query<&mut Text, With<Clock>>) {
    let Some(play) = &session.play else { return };
    let s = play.seconds();
    let (h, m, s) = (s / 3600, s / 60 % 60, s % 60);
    let text = if h > 0 { format!("{h}:{m:02}:{s:02}") } else { format!("{m}:{s:02}") };
    for mut clock in &mut clocks {
        if clock.0 != text {
            clock.0.clone_from(&text);
        }
    }
}

/// Le cadre de sélection, tant que la souris le tire.
fn band(
    mut commands: Commands,
    (picked, look): (Res<Picked>, Res<Look>),
    window: Query<&Window, With<PrimaryWindow>>,
    ui: Res<UiScale>,
    mut bands: Query<(Entity, &mut Node), With<Band>>,
) {
    let end = window.single().ok().and_then(Window::cursor_position);
    let area = picked.drag.zip(end).filter(|(a, b)| a.distance(*b) > 6.0).map(|(a, b)| Rect::from_corners(a / ui.0, b / ui.0));
    let Some(area) = area else {
        for (e, _) in &bands {
            commands.entity(e).despawn();
        }
        return;
    };
    let node = Node {
        position_type: PositionType::Absolute,
        left: px(area.min.x),
        top: px(area.min.y),
        width: px(area.width()),
        height: px(area.height()),
        border: px(2).all(),
        border_radius: BorderRadius::all(px(4)),
        ..default()
    };
    if let Ok((_, mut old)) = bands.single_mut() {
        *old = node;
    } else {
        let face = BackgroundColor(rgb(look.accent()).with_alpha(0.12));
        commands.spawn((Band, node, face, BorderColor::all(rgb(look.accent())), Pickable::IGNORE));
    }
}

pub struct HudPlugin;

impl Plugin for HudPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Paused>().add_observer(act).add_systems(Update, ((keys, draw, tell).chain(), band));
    }
}
