//! Mode de vérification : rejoue une suite de gestes dans le vrai jeu, et prend des photos en chemin.
//! `hexaeon --script "photo menu; clique 20,50; attend 1; touche a; clicdroit 60,40; photo marche"`
//!
//! Les gestes passent par les mêmes ressources que la souris et le clavier. Les places sont en centièmes de la fenêtre.

use std::collections::VecDeque;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use bevy::diagnostic::DiagnosticsStore;
use bevy::input::ButtonState;
use bevy::input::InputSystems;
use bevy::input::keyboard::{Key, KeyboardInput};
use bevy::input::mouse::{MouseButtonInput, MouseScrollUnit, MouseWheel};
use bevy::input::touch::TouchPhase;
use bevy::prelude::*;
use bevy::render::diagnostic::RenderDiagnosticsPlugin;
use bevy::render::render_resource::PipelineCache;
use bevy::render::view::window::screenshot::{Screenshot, save_to_disk};
use bevy::render::{Render, RenderApp, RenderSystems};
use bevy::time::TimeUpdateStrategy;
use bevy::window::{CursorMoved, PresentMode, PrimaryWindow, WindowEvent};
use bevy::winit::WinitSettings;

use crate::eye::Lens;
use crate::game::{Isle, Session};
use crate::options::Options;
use crate::relief::place;
use crate::settings::option;

#[derive(Clone, Debug, PartialEq)]
enum Step {
    Wait(f32),
    Click(MouseButton, Vec2),
    /// Un clic sur l'île, à cette distance du foyer, en rayons d'hexagone.
    Ground(MouseButton, Vec2),
    /// Pose le pointeur sur l'île, à cette distance du foyer.
    Aim(Vec2),
    /// Lance une partie seul sur cette île, dès qu'elle est prête.
    Start(String),
    /// Joue d'un coup tant de secondes.
    Skip(f32),
    Drag(Vec2, Vec2),
    Hold(KeyCode, f32),
    /// Une lettre ou un chiffre, avec ou sans Ctrl.
    Letter(char, bool),
    Write(String),
    Wheel(f32),
    Photo(String),
    /// Filme tant de secondes : une image tous les trentièmes de seconde, l'horloge du jeu au pas de l'appareil.
    Film(String, f32),
    /// Mesure les images par seconde, sans attendre l'écran.
    Pace(f32),
    /// Écrit le code du salon dans ce fichier, ou l'y attend et le tape.
    Tell(String),
    Read(String),
    /// Attend qu'il y ait tant de joueurs au salon.
    Seats(usize),
    /// Ouvre les réglages, comme le fait la pause.
    Options,
    /// Donne cette taille à la fenêtre.
    Resize(Vec2),
    /// Laisse à mes bâtiments ce centième de leurs points.
    Hurt(i32),
    /// Fait passer mon village à cette époque, de 1 à 6.
    Age(u8),
    /// Me donne autant de chaque matière.
    Give(i32),
    /// Attend ce tour, puis note l'empreinte de la partie.
    Mark(u32),
}

fn code(name: &str) -> Option<KeyCode> {
    use KeyCode::*;
    Some(match name {
        "Entree" => Enter,
        "Echap" => Escape,
        "Espace" => Space,
        "Haut" => ArrowUp,
        "Bas" => ArrowDown,
        "Gauche" => ArrowLeft,
        "Droite" => ArrowRight,
        "Retour" => Backspace,
        "Tab" => Tab,
        "Suppr" => Delete,
        "F2" => F2,
        "F3" => F3,
        "F4" => F4,
        "F5" => F5,
        "F6" => F6,
        "F11" => F11,
        // Celles qui poussent la caméra, sur un clavier QWERTY.
        "W" => KeyW,
        "A" => KeyA,
        "S" => KeyS,
        "D" => KeyD,
        _ => return None,
    })
}

fn parse(text: &str) -> Result<VecDeque<Step>, String> {
    let one = |s: &str| {
        let (what, rest) = s.split_once(' ').unwrap_or((s, ""));
        let numbers: Vec<f32> = rest.split([',', ' ']).filter_map(|v| v.parse().ok()).collect();
        let place = || (numbers.len() == 2).then(|| vec2(numbers[0], numbers[1]));
        Some(match what {
            "attend" => Step::Wait(rest.parse().ok()?),
            "clique" => Step::Click(MouseButton::Left, place()?),
            "sol" => Step::Ground(MouseButton::Left, place()?),
            "soldroit" => Step::Ground(MouseButton::Right, place()?),
            "vise" => Step::Aim(place()?),
            "partie" => Step::Start(rest.into()),
            "saute" => Step::Skip(rest.parse().ok()?),
            "clicdroit" => Step::Click(MouseButton::Right, place()?),
            "glisse" if numbers.len() == 4 => Step::Drag(vec2(numbers[0], numbers[1]), vec2(numbers[2], numbers[3])),
            "tiens" => {
                let (key, long) = rest.split_once(' ')?;
                Step::Hold(code(key)?, long.parse().ok()?)
            }
            "tape" => Step::Hold(code(rest)?, 0.06),
            "touche" => Step::Letter(rest.chars().next()?, false),
            "ctrl" => Step::Letter(rest.chars().next()?, true),
            "ecris" => Step::Write(rest.into()),
            "molette" => Step::Wheel(rest.parse().ok()?),
            "photo" => Step::Photo(rest.into()),
            "film" => {
                let (name, long) = rest.split_once(' ')?;
                Step::Film(name.into(), long.parse().ok()?)
            }
            "cadence" => Step::Pace(rest.parse().ok()?),
            "dit-le-code" => Step::Tell(rest.into()),
            "lit-le-code" => Step::Read(rest.into()),
            "reglages" => Step::Options,
            "fenetre" => Step::Resize(place()?),
            "joueurs" => Step::Seats(rest.parse().ok()?),
            "abime" => Step::Hurt(rest.parse().ok()?),
            "epoque" => Step::Age(rest.parse().ok().filter(|n| (1..=6).contains(n))?),
            "donne" => Step::Give(rest.parse().ok()?),
            "empreinte" => Step::Mark(rest.parse().ok()?),
            _ => return None,
        })
    };
    text.split(';')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| one(s).ok_or_else(|| format!("geste inconnu : « {s} »")))
        .collect()
}

/// Les images d'un film, par seconde.
pub const FILM: f32 = 30.0;

/// Range ce que l'on voit dans `captures/`.
pub fn snap(commands: &mut Commands, name: &str) {
    std::fs::create_dir_all("captures").ok();
    commands.spawn(Screenshot::primary_window()).observe(save_to_disk(format!("captures/{name}.png")));
}

pub fn asked() -> Option<ScriptPlugin> {
    match parse(&option("--script")?) {
        Ok(steps) => Some(ScriptPlugin(steps)),
        Err(e) => {
            eprintln!("{e}");
            std::process::exit(2);
        }
    }
}

pub struct ScriptPlugin(VecDeque<Step>);

#[derive(Resource)]
struct Script {
    left: VecDeque<Step>,
    /// Secondes passées sur le geste en cours.
    spent: f32,
    begun: bool,
    frames: Vec<f32>,
}

/// Vrai quand plus aucun shader ne se compile : avant, l'image est incomplète.
#[derive(Resource, Clone, Default)]
struct Lit(Arc<AtomicBool>);

fn watch(cache: Res<PipelineCache>, lit: Res<Lit>) {
    lit.0.store(cache.waiting_pipelines().next().is_none(), Ordering::Relaxed);
}

impl Plugin for ScriptPlugin {
    fn build(&self, app: &mut App) {
        let lit = Lit::default();
        // Sans cela, une fenêtre qui n'est pas devant ralentit, et la mesure est fausse.
        app.insert_resource(lit.clone()).insert_resource(WinitSettings::continuous()).add_plugins(RenderDiagnosticsPlugin);
        if let Some(render) = app.get_sub_app_mut(RenderApp) {
            render.insert_resource(lit).add_systems(Render, watch.in_set(RenderSystems::Cleanup));
        }
        app.insert_resource(Script { left: self.0.clone(), spent: 0.0, begun: false, frames: vec![] })
            .add_systems(PreUpdate, play.after(InputSystems));
    }
}

fn letter(c: char, window: Entity) -> KeyboardInput {
    let text = c.to_string();
    KeyboardInput {
        key_code: KeyCode::F24,
        logical_key: Key::Character(text.clone().into()),
        state: ButtonState::Pressed,
        text: Some(text.into()),
        repeat: false,
        window,
    }
}

#[allow(clippy::too_many_arguments)]
fn play(
    mut commands: Commands,
    time: Res<Time<Real>>,
    mut script: ResMut<Script>,
    (mut keys, mut letters, mut mouse): (
        ResMut<ButtonInput<KeyCode>>,
        ResMut<ButtonInput<Key>>,
        ResMut<ButtonInput<MouseButton>>,
    ),
    (mut typed, mut pointer, mut wheel): (MessageWriter<KeyboardInput>, MessageWriter<WindowEvent>, MessageWriter<MouseWheel>),
    mut window: Query<(Entity, &mut Window), With<PrimaryWindow>>,
    (lit, costs, mut isle, mut session, mut options): (
        Res<Lit>,
        Res<DiagnosticsStore>,
        ResMut<Isle>,
        ResMut<Session>,
        ResMut<Options>,
    ),
    camera: Query<(&Camera, &GlobalTransform), With<Lens>>,
    photos: Query<(), With<Screenshot>>,
    mut exit: MessageWriter<AppExit>,
) {
    let script = &mut *script;
    let Ok((screen, mut window)) = window.single_mut() else { return };
    let dt = time.delta_secs();
    // Rien ne commence avant que la première île soit là et que les shaders soient prêts.
    if !lit.0.load(Ordering::Relaxed) && !script.begun || isle.map.is_none() {
        return;
    }
    let begun = std::mem::replace(&mut script.begun, true);
    script.spent += dt;
    let spent = script.spent;
    let Some(mut step) = script.left.front().cloned() else {
        if spent > 1.0 && photos.is_empty() {
            exit.write(AppExit::Success);
        }
        return;
    };
    let size = window.size();
    // Un clic sur l'île devient un clic à l'écran, là où cet endroit se voit.
    if let Step::Ground(_, away) | Step::Aim(away) = step {
        let seen = session.play.as_ref().zip(isle.relief.as_ref()).and_then(|(play, relief)| {
            let map = &play.world.map;
            let (x, z) = map.terrain.grid.center(map.starts[usize::from(play.me)]);
            let at = place(map, x, z) + away;
            let (camera, from) = camera.single().ok()?;
            camera.world_to_viewport(from, vec3(at.x, relief.floor(at), at.y)).ok()
        });
        let at = seen.unwrap_or_default() / size * 100.0;
        step = if let Step::Ground(button, _) = step { Step::Click(button, at) } else { Step::Aim(at) };
    }
    let mut go = |at: Vec2, window: &mut Window| {
        let position = at / 100.0 * size;
        window.set_cursor_position(Some(position));
        pointer.write(WindowEvent::CursorMoved(CursorMoved { window: screen, position, delta: None }));
    };
    let held = mouse.pressed(MouseButton::Left);
    let down = held || mouse.pressed(MouseButton::Right);
    let mut push = |button: MouseButton, down: bool| {
        if down {
            mouse.press(button);
        } else {
            mouse.release(button);
        }
        let state = if down { ButtonState::Pressed } else { ButtonState::Released };
        MouseButtonInput { button, state, window: screen }
    };
    let mut press = None;
    let over = match step {
        Step::Wait(s) => spent >= s,
        Step::Ground(..) => true,
        Step::Aim(at) => {
            go(at, &mut window);
            spent > 0.2
        }
        Step::Start(seed) => {
            if isle.wanted.seed != seed {
                isle.wanted.seed = seed;
            }
            let map = isle.chosen().filter(|_| isle.relief.is_some());
            let ready = map.is_some();
            map.into_iter().for_each(|map| {
                info!("partie : {:?}, départ en {:?}", map.setup, map.home(0));
                session.solo(map);
            });
            ready
        }
        Step::Skip(seconds) => {
            if let Some(play) = session.play.as_mut() {
                play.skip(seconds);
            }
            true
        }
        Step::Click(button, at) => {
            // On se pose, on appuie un instant plus tard, on lâche. Jamais deux gestes dans la même image, même longue.
            go(at, &mut window);
            if begun && spent >= if down { 0.24 } else { 0.12 } {
                press = Some(push(button, !down));
            }
            down && spent >= 0.24
        }
        Step::Drag(from, to) => {
            go(from.lerp(to, ((spent - 0.15) / 0.5).clamp(0.0, 1.0)), &mut window);
            if begun && spent > 0.1 && spent < 0.8 {
                let down = push(MouseButton::Left, true);
                press = (!held).then_some(down);
            }
            if spent >= 0.8 {
                press = Some(push(MouseButton::Left, false));
            }
            spent >= 0.8
        }
        Step::Hold(k, s) => {
            keys.press(k);
            if !begun {
                let logical_key = match k {
                    KeyCode::Enter => Key::Enter,
                    KeyCode::Escape => Key::Escape,
                    KeyCode::Backspace => Key::Backspace,
                    KeyCode::Tab => Key::Tab,
                    KeyCode::Delete => Key::Delete,
                    KeyCode::F5 => Key::F5,
                    KeyCode::F6 => Key::F6,
                    KeyCode::F11 => Key::F11,
                    KeyCode::ArrowUp => Key::ArrowUp,
                    KeyCode::ArrowDown => Key::ArrowDown,
                    KeyCode::ArrowLeft => Key::ArrowLeft,
                    KeyCode::ArrowRight => Key::ArrowRight,
                    KeyCode::KeyW => Key::Character("w".into()),
                    KeyCode::KeyA => Key::Character("a".into()),
                    KeyCode::KeyS => Key::Character("s".into()),
                    KeyCode::KeyD => Key::Character("d".into()),
                    _ => Key::Space,
                };
                typed.write(KeyboardInput { key_code: k, logical_key, ..letter(' ', screen) });
            }
            // Jamais dans l'image où elle s'enfonce : le message écrit plus haut l'enfoncerait une seconde fois.
            let done = begun && spent >= s;
            if done {
                keys.release(k);
            }
            done
        }
        Step::Letter(c, ctrl) => {
            let digit = "123456789".find(c).map(|k| {
                use KeyCode::*;
                [Digit1, Digit2, Digit3, Digit4, Digit5, Digit6, Digit7, Digit8, Digit9][k]
            });
            let key = Key::Character(c.to_string().into());
            if ctrl {
                keys.press(KeyCode::ControlLeft);
            }
            letters.press(key.clone());
            digit.iter().for_each(|d| keys.press(*d));
            // Jamais dans l'image où l'on appuie, même longue.
            let done = begun && spent > 0.08;
            if done {
                letters.release(key);
                digit.iter().for_each(|d| keys.release(*d));
                keys.release(KeyCode::ControlLeft);
            }
            done
        }
        Step::Write(text) => {
            text.chars().for_each(|c| {
                let key = letter(c, screen);
                typed.write(key.clone());
                typed.write(KeyboardInput { state: ButtonState::Released, ..key });
            });
            true
        }
        Step::Wheel(y) => {
            let turn = MouseWheel { unit: MouseScrollUnit::Line, x: 0.0, y, window: screen, phase: TouchPhase::Moved };
            wheel.write(turn);
            pointer.write(WindowEvent::MouseWheel(turn));
            true
        }
        Step::Photo(name) => {
            if !begun {
                snap(&mut commands, &name);
            }
            spent > 0.2
        }
        Step::Film(name, long) => {
            if begun {
                snap(&mut commands, &format!("{name}-{:03}", (spent * FILM).round()));
            } else {
                commands.insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_secs_f32(1.0 / FILM)));
                script.spent = 0.0;
            }
            let over = begun && spent >= long;
            if over {
                commands.insert_resource(TimeUpdateStrategy::Automatic);
            }
            over
        }
        Step::Pace(s) => {
            window.present_mode = PresentMode::AutoNoVsync;
            if spent > 0.5 {
                script.frames.push(dt);
            }
            let over = spent >= s + 0.5;
            if over {
                window.present_mode = PresentMode::AutoVsync;
                let mut all = std::mem::take(&mut script.frames);
                all.sort_by(f32::total_cmp);
                let mean = all.iter().sum::<f32>() / all.len() as f32;
                info!(
                    "cadence : {:.0} images par seconde, {:.0} dans le pire centième",
                    1.0 / mean,
                    1.0 / all[all.len() * 99 / 100]
                );
                // Ce que coûte chaque passe, en millisecondes.
                let costs = costs.iter().filter_map(|d| Some((d.path().as_str(), d.average().filter(|ms| *ms > 0.05)?)));
                let mut costs: Vec<_> = costs.filter(|(path, _)| path.contains("elapsed")).collect();
                costs.sort_by(|a, b| b.1.total_cmp(&a.1));
                costs.iter().take(24).for_each(|(path, ms)| info!("  {ms:.2} {path}"));
            }
            over
        }
        Step::Tell(file) => {
            let code = session.room.as_ref().map(|r| r.code.clone());
            if let Some(code) = &code {
                std::fs::write(file, code).expect("le code s'écrit");
            }
            code.is_some()
        }
        Step::Read(file) => {
            let code = std::fs::read_to_string(file).unwrap_or_default();
            code.trim().chars().for_each(|c| {
                typed.write(letter(c, screen));
            });
            !code.is_empty()
        }
        Step::Options => {
            options.0 = true;
            true
        }
        Step::Resize(to) => {
            window.resolution.set(to.x, to.y);
            true
        }
        Step::Seats(n) => session.room.as_ref().is_some_and(|r| r.seats.len() >= n),
        Step::Hurt(part) => {
            if let Some(play) = session.play.as_mut() {
                let mine = play.world.buildings.iter_mut().filter(|b| b.owner == play.me && b.done());
                mine.for_each(|b| b.hp = b.full() * part / 100);
            }
            true
        }
        Step::Age(age) => {
            if let Some(play) = session.play.as_mut() {
                for b in play.world.buildings.iter_mut().filter(|b| b.owner == play.me) {
                    (b.age, b.rise) = (age - 1, None);
                    b.hp = if b.done() { b.full() } else { b.hp };
                }
                // Sans savoir, l'ordinateur qui joue pour nous en reste là.
                play.world.stock[usize::from(play.me)][sim::Good::Lore as usize] = 0;
            }
            true
        }
        Step::Give(n) => {
            if let Some(play) = session.play.as_mut() {
                play.world.stock[usize::from(play.me)].iter_mut().for_each(|have| *have += n);
            }
            true
        }
        Step::Mark(tick) => {
            let world = session.play.as_ref().map(|p| &p.world);
            if let Some(world) = world.filter(|w| w.tick >= tick) {
                info!(
                    "empreinte au pas {} : {:08x}, écart signalé : {}",
                    world.tick,
                    world.hash(),
                    session.play.as_ref().is_some_and(|p| p.desync)
                );
            }
            world.is_some_and(|w| w.tick >= tick)
        }
    };
    if let Some(input) = press {
        pointer.write(WindowEvent::MouseButtonInput(input));
    }
    if over {
        script.left.pop_front();
        (script.spent, script.begun) = (0.0, false);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scripts_read_well() {
        let s =
            parse("photo menu; clique 20,50; glisse 10,20,30,40; tiens Haut 1.5; ctrl 1; empreinte 200; film quai 2.5").unwrap();
        assert_eq!(s.len(), 7);
        assert_eq!(s[2], Step::Drag(vec2(10.0, 20.0), vec2(30.0, 40.0)));
        assert_eq!(s[3], Step::Hold(KeyCode::ArrowUp, 1.5));
        assert_eq!(s[4], Step::Letter('1', true));
        assert_eq!(s[6], Step::Film("quai".into(), 2.5));
        assert!(parse("danse").unwrap_err().contains("danse") && parse("clique 3").is_err());
    }
}
