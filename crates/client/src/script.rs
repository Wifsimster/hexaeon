//! Mode de vérification : rejoue une suite de gestes dans le vrai jeu, et prend des photos en chemin.
//! `hexaeon --script "photo menu; clique 20,50; attend 1; touche a; clicdroit 60,40; photo marche"`
//!
//! Les gestes passent par les mêmes ressources que la souris et le clavier. Les places sont en centièmes de la fenêtre.

use std::collections::VecDeque;
use std::f32::consts::TAU;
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
use net::Door;
use sim::giant::FULL;
use sim::grid::HEX;
use sim::legend::{BATTLES, BEASTS};
use sim::sea::{Harbor, Leg};
use sim::wonder::AWAKEN;
use sim::{Biome, Fame, Kind, Lava, Make, Mood, Phase, Task, Temper, World, dam};

use crate::eye::{Eye, Lens, Posed, aim};
use crate::film::Gaze;
use crate::game::{GIANT, Isle, Play, Session};
use crate::hand::facing;
use crate::lack;
use crate::look::night::Hour;
use crate::marks::{self, Marks};
use crate::options::Options;
use crate::relics;
use crate::relief::{place, smooth, unplace};
use crate::settings::{Settings, option};
use crate::units::between;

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
    /// Écrit le code du salon dans ce fichier dès qu'il ouvre, ou l'y attend et le tape.
    Tell(String),
    Read(String),
    /// Attend qu'il y ait tant de joueurs au salon.
    Seats(usize),
    /// Quitte la partie en ligne pour tant de secondes, puis y revient.
    Cut(f32),
    /// Ouvre les réglages, comme le fait la pause.
    Options,
    /// Donne cette taille à la fenêtre.
    Resize(Vec2),
    /// Laisse à mes bâtiments ce centième de leurs points.
    Hurt(i32),
    /// Fait passer mon village à cette époque, de 1 à 6 ; ou tous les villages.
    Age(u8, bool),
    /// Me donne autant de chaque matière ; ou à tout le monde.
    Give(i32, bool),
    /// Amène mes chantiers à ce centième. Le dernier coup de marteau reste à donner.
    Works(u32),
    /// Amène les Merveilles finies à ce centième de leur éveil.
    Awaken(u16),
    /// Pose un bâtiment fini à cette distance du foyer, tourné de tant de 256e de tour ; et à qui.
    Raise(Make, Vec2, u8, u8),
    /// Bâtit un port fini au plus près de ce foyer, et y place le repère de la caméra.
    Quay(u8),
    /// Met des gens là : leur métier, la bête qu'ils monteraient, leur époque ; combien, où, et à qui.
    Enlist((Kind, Biome, u8), u8, Vec2, u8),
    /// Quelqu'un de plus, déjà célèbre : ce qu'il a fait, qui il est, à cette place depuis le premier foyer, et son peuple.
    Praise(Fame, (Kind, Biome, u8), Vec2, u8),
    /// Toutes les légendes tombent.
    Mourn,
    /// Attend ce tour, puis note l'empreinte de la partie.
    Mark(u32),
    /// Masque l'interface, pour filmer l'île seule.
    Bare,
    /// Abandonne la partie : on arrive au bilan.
    Yield,
    /// Attend que le film en soit à cette seconde.
    Reel(f32),
    /// Prend la caméra en main : d'un regard à l'autre en tant de secondes, pendant que la suite se joue.
    Dolly(Sight, Sight, f32),
    /// Fixe l'heure que l'on voit, ou la fait passer de l'une à l'autre en tant de secondes.
    Hour(f32, f32, f32),
    /// Un barrage de ce joueur, au gué le plus proche de son foyer, et le repère y va, tourné vers l'amont : son lac en est à ce
    /// centième. Ou bien il ouvre ses vannes.
    Dam(u8, Option<f32>),
    /// Amène à ce centième la colère du gardien.
    Wrath(i32),
    /// Avance jusqu'à ce que cela arrive, et y place le repère de la caméra.
    Seek(Scene),
    /// Avance jusqu'au prochain grondement du volcan, et place le repère au milieu de la coulée la plus proche du foyer.
    Lava,
}

/// Ce que fait le gardien.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Deed {
    Any,
    Rises,
    Walks,
    Strikes,
    Leaves,
}

/// Ce que l'on veut filmer et qui ne se commande pas.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Scene {
    /// Autant de guerriers l'un contre l'autre.
    Melee(usize),
    /// Un chasseur aux trousses d'une bête.
    Hunt,
    /// Une caravane en route.
    Caravan,
    /// Les bombes d'un volcan, sur le point de tomber.
    Bombs,
    /// Le comptoir le plus proche.
    Post,
    /// Les ruines les plus proches.
    Ruins,
    /// La statue la plus proche.
    Statue,
    /// Un de nos navires, à quelques encablures du quai : il part, ou il rentre.
    Ship(bool),
    /// Le gardien, que la caméra suit : là où il en est, ou quand il en sera là.
    Giant(Deed),
}

/// Un regard : le point visé, à cette distance du repère (le foyer), puis le recul, et l'angle autour et au-dessus, en degrés.
type Sight = [f32; 5];

/// Le mouvement de caméra en cours.
#[derive(Resource, Default)]
struct Shot {
    way: Option<(Sight, Sight, f32)>,
    spent: f32,
    /// Le repère, quand ce n'est pas le foyer.
    around: Option<Vec2>,
    /// La personne ou la bête que le repère suit.
    after: Option<u32>,
    bare: bool,
    /// Ce dont le repère est tourné, en degrés.
    turned: f32,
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

/// Celui qui porte ce nom dans le code, majuscule ou pas.
fn called<T: std::fmt::Debug>(all: impl IntoIterator<Item = T>, name: &str) -> Option<T> {
    all.into_iter().find(|one| format!("{one:?}").eq_ignore_ascii_case(name))
}

fn parse(text: &str) -> Result<VecDeque<Step>, String> {
    let one = |s: &str| {
        let (what, rest) = s.split_once(' ').unwrap_or((s, ""));
        let numbers: Vec<f32> = rest.split([',', ' ']).filter_map(|v| v.parse().ok()).collect();
        let place = || (numbers.len() == 2).then(|| vec2(numbers[0], numbers[1]));
        // « epoque 6 tous »
        let (few, all) = rest.strip_suffix(" tous").map_or((rest, false), |few| (few, true));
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
            "coupe" => Step::Cut(rest.parse().ok()?),
            "abime" => Step::Hurt(rest.parse().ok()?),
            "epoque" => Step::Age(few.parse().ok().filter(|n| (1..=6).contains(n))?, all),
            "donne" => Step::Give(few.parse().ok()?, all),
            "chantier" => Step::Works(rest.parse().ok().filter(|n| (0..=100).contains(n))?),
            // « leve tower 6,3 40 1 » : une tour chez l'autre joueur, tournée de 40 256e
            "leve" => {
                let make = called(Make::ALL, rest.split(' ').next()?)?;
                let &[x, z, ref more @ ..] = numbers.as_slice() else { return None };
                let more = |k: usize| more.get(k).copied().unwrap_or(0.0) as u8;
                Step::Raise(make, vec2(x, z), more(0), more(1))
            }
            // « troupe rider marsh 3 6 5,2 1 » : six cavaliers d'élan du Moyen Âge, chez l'autre joueur
            "troupe" => {
                let mut names = rest.split(' ');
                let (kind, ground) = (called(Kind::ALL, names.next()?)?, called(Biome::ALL, names.next()?)?);
                let &[age, many, x, z, ref owner @ ..] = numbers.as_slice() else { return None };
                let owner = owner.first().copied().unwrap_or(0.0) as u8;
                Step::Enlist((kind, ground, (age as u8).clamp(1, 6) - 1), many as u8, vec2(x, z), owner)
            }
            "legende" if rest == "tombe" => Step::Mourn,
            "legende" => {
                let mut names = rest.split(' ');
                let fame = called(Fame::ALL, names.next()?)?;
                let (kind, ground) = (called(Kind::ALL, names.next()?)?, called(Biome::ALL, names.next()?)?);
                let &[age, x, z, ref owner @ ..] = numbers.as_slice() else { return None };
                let owner = owner.first().copied().unwrap_or(0.0) as u8;
                Step::Praise(fame, (kind, ground, (age as u8).clamp(1, 6) - 1), vec2(x, z), owner)
            }
            "port" => Step::Quay(rest.parse().ok()?),
            "eveil" => Step::Awaken(rest.parse().ok().filter(|n| *n <= 100)?),
            // « barrage 0 60 », puis « barrage 0 ouvre »
            "barrage" => {
                let (owner, what) = rest.split_once(' ')?;
                let part = if what == "ouvre" { None } else { Some(what.parse().ok().filter(|n| (0.0..=100.0).contains(n))?) };
                Step::Dam(owner.parse().ok()?, part)
            }
            "geant" => Step::Wrath(rest.parse().ok().filter(|n| (0..=100).contains(n))?),
            "empreinte" => Step::Mark(rest.parse().ok()?),
            "cache" => Step::Bare,
            "abandonne" => Step::Yield,
            "pellicule" => Step::Reel(rest.parse().ok()?),
            "camera" => {
                let from = Sight::try_from(numbers.get(..5)?).ok()?;
                let to = numbers.get(5..10).and_then(|to| Sight::try_from(to).ok()).unwrap_or(from);
                Step::Dolly(from, to, numbers.get(10).copied().unwrap_or(1.0))
            }
            // « heure 21 », ou « heure 18.5,22,12 » : du soir à la nuit en douze secondes
            "heure" if numbers.iter().take(2).all(|h| (0.0..=24.0).contains(h)) => {
                let from = *numbers.first()?;
                let to = numbers.get(1).copied().unwrap_or(from);
                // De 23 h à 6 h, on passe par minuit.
                Step::Hour(from, if to < from { to + 24.0 } else { to }, numbers.get(2).copied().unwrap_or(1.0))
            }
            "cherche" => Step::Seek(match rest.split_once(' ').unwrap_or((rest, "")) {
                ("bataille", n) => Scene::Melee(n.parse().ok()?),
                ("chasse", _) => Scene::Hunt,
                ("caravane", _) => Scene::Caravan,
                ("bombes", _) => Scene::Bombs,
                ("comptoir", _) => Scene::Post,
                ("ruines", _) => Scene::Ruins,
                ("statue", _) => Scene::Statue,
                ("geant", deed) => Scene::Giant(match deed {
                    "" => Deed::Any,
                    "leve" => Deed::Rises,
                    "marche" => Deed::Walks,
                    "frappe" => Deed::Strikes,
                    "rentre" => Deed::Leaves,
                    _ => return None,
                }),
                ("navire", _) => Scene::Ship(false),
                ("retour", _) => Scene::Ship(true),
                _ => return None,
            }),
            "lave" => Step::Lava,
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
            .init_resource::<Shot>()
            .add_systems(PreUpdate, play.after(InputSystems))
            .add_systems(Update, dolly.after(Posed))
            .add_systems(PostUpdate, bare.after(lack::float).before(marks::stamp));
    }
}

/// Le foyer du joueur, sur le sol de l'île.
fn hearth(play: &Play) -> Vec2 {
    let map = &play.world.map;
    let (x, z) = map.terrain.grid.center(map.starts[usize::from(play.me)]);
    place(map, x, z)
}

/// La caméra de film passe après celle du jeu, qui la suit pour que le détail reste là où l'on regarde.
fn dolly(
    time: Res<Time<Real>>,
    (session, isle): (Res<Session>, Res<Isle>),
    (mut shot, mut eye): (ResMut<Shot>, ResMut<Eye>),
    mut camera: Query<&mut Transform, With<Lens>>,
) {
    let (Some((from, to, long)), Some(play), Some(relief)) = (shot.way, &session.play, &isle.relief) else { return };
    let Ok(mut at) = camera.single_mut() else { return };
    if let Some(now) = shot.after.and_then(|id| whereabouts(play, id)) {
        shot.around = Some(now);
    }
    // Un départ et une arrivée à peine adoucis : les plans se coupent en plein mouvement.
    let part = smooth(0.0, 1.0, shot.spent / long) * 0.35 + (shot.spent / long).min(1.0) * 0.65;
    shot.spent += time.delta_secs();
    let [x, z, far, turn, tilt]: Sight = std::array::from_fn(|k| from[k].lerp(to[k], part));
    let on = shot.around.unwrap_or_else(|| hearth(play)) + vec2(x, z);
    (eye.at, eye.to, eye.far, eye.to_far) = (on, on, far, far);
    *at = aim(relief, Gaze { at: on, far, turn: turn + shot.turned, tilt });
}

fn bare(shot: Res<Shot>, mut marks: ResMut<Marks>, mut panels: Query<&mut Visibility, (With<Node>, Without<ChildOf>)>) {
    if shot.bare {
        *marks = Marks::default();
        panels.iter_mut().for_each(|mut v| *v = Visibility::Hidden);
    }
}

/// Où est cette personne ou cette bête, entre deux pas de la simulation.
fn whereabouts(play: &Play, id: u32) -> Option<Vec2> {
    let world = &play.world;
    let giant = || world.giant.as_ref().filter(|_| id == GIANT).map(|g| (g.x, g.z));
    let now = world.unit(id).map(|u| (u.x, u.z)).or_else(|| world.beast(id).map(|b| (b.x, b.z))).or_else(giant)?;
    Some(between(play, id, now))
}

/// Où se passe cette scène, et qui suivre.
fn find(play: &Play, scene: Scene) -> Option<(Vec2, Option<u32>)> {
    let world = &play.world;
    match scene {
        Scene::Melee(many) => fray(play, many).map(|at| (at, None)),
        Scene::Hunt => world.units.iter().find_map(|u| {
            let Task::Hunt(id) = u.task else { return None };
            let prey = world.beast(id).filter(|b| matches!(b.mood, Mood::Flee | Mood::Charge(_)))?;
            let (at, by) = (place(&world.map, prey.x, prey.z), place(&world.map, u.x, u.z));
            // Entre les deux, pour les avoir tous deux dans le champ.
            (at.distance(by) < 5.0).then_some((at.midpoint(by), None))
        }),
        Scene::Caravan => {
            let away = |u: &&sim::Unit| place(&world.map, u.x, u.z).distance(hearth(play)) > 9.0;
            let one = world.units.iter().filter(|u| u.kind == Kind::Caravan && u.owner == play.me).find(away)?;
            Some((whereabouts(play, one.id)?, Some(one.id)))
        }
        Scene::Bombs => {
            let soon = world.bombs().into_iter().filter(|b| b.land < world.tick + 20).min_by_key(|b| b.land)?;
            Some((place(&world.map, soon.x, soon.z), None))
        }
        Scene::Post | Scene::Ruins | Scene::Statue => {
            let all: Vec<_> = match scene {
                Scene::Post => world.posts.iter().map(|p| (p.x, p.z)).collect(),
                Scene::Ruins => world.ruins.iter().map(|r| (r.x, r.z)).collect(),
                _ => world.legends.iter().filter_map(|l| l.statue).map(|s| (s.x, s.z)).collect(),
            };
            let gap = |p: &Vec2| p.distance(hearth(play));
            let all = all.into_iter().map(|(x, z)| place(&world.map, x, z));
            all.min_by(|a, b| gap(a).total_cmp(&gap(b))).map(|at| (at, None))
        }
        Scene::Giant(deed) => {
            let g = world.giant.as_ref()?;
            let there = match deed {
                Deed::Any => true,
                Deed::Rises => g.phase == Phase::Rising,
                Deed::Walks => g.prey().is_some(),
                Deed::Strikes => g.blow().is_some(),
                Deed::Leaves => matches!(g.phase, Phase::Homeward(_)),
            };
            there.then(|| (between(play, GIANT, (g.x, g.z)), Some(GIANT)))
        }
        Scene::Ship(back) => {
            let mine = world.buildings.iter().filter(|b| b.owner == play.me).filter_map(|b| b.harbor.as_ref());
            let leg = if back { Leg::Back } else { Leg::Out };
            let near = |h: &&Harbor| h.leg == leg && (5 * HEX..8 * HEX).contains(&h.gone);
            mine.filter(near).find_map(|h| h.at()).map(|(x, z)| (place(&world.map, x, z), None))
        }
    }
}

/// Le milieu de la plus grosse mêlée, si au moins tant de guerriers y sont, des deux camps.
fn fray(play: &Play, many: usize) -> Option<Vec2> {
    let world = &play.world;
    let all: Vec<_> = world.units.iter().filter(|u| u.kind.soldier()).map(|u| (u.owner, place(&world.map, u.x, u.z))).collect();
    let near = |at: Vec2| all.iter().filter(move |(_, p)| p.distance(at) < 4.0);
    let crowd = |owner: u8, at: Vec2| {
        let foes = near(at).filter(|(o, _)| *o != owner).count();
        Some(near(at).count()).filter(|n| *n >= many && foes >= many / 3)
    };
    let (_, at) = all.iter().filter_map(|&(owner, at)| Some((crowd(owner, at)?, at))).max_by_key(|(n, _)| *n)?;
    let (sum, n) = near(at).fold((Vec2::ZERO, 0.0), |(sum, n), (_, p)| (sum + *p, n + 1.0));
    Some(sum / n)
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
    (lit, costs, settings, mut isle, mut session, mut options, mut shot, mut hour): (
        Res<Lit>,
        Res<DiagnosticsStore>,
        Res<Settings>,
        ResMut<Isle>,
        ResMut<Session>,
        ResMut<Options>,
        ResMut<Shot>,
        ResMut<Hour>,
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
            // Comme par le menu, d'après les réglages : l'accueil, lui, garde ceux de la dernière partie.
            let setup = settings.setup(seed);
            if isle.wanted != setup {
                isle.wanted = setup;
            }
            let map = isle.chosen().filter(|_| isle.relief.is_some());
            let ready = map.is_some();
            map.into_iter().for_each(|map| {
                info!("partie : {:?}, départ en {:?}", map.setup, map.home(0));
                session.solo(relics::bring(map));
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
            // On se pose, on appuie un instant plus tard, on lâche. Jamais deux gestes dans la même image, même longue. Deux clics
            // de suite au même endroit en font un double.
            go(at, &mut window);
            if begun && spent >= if down { 0.16 } else { 0.12 } {
                press = Some(push(button, !down));
            }
            down && spent >= 0.16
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
            let open = matches!(session.door, Some(Door::Open { .. }));
            let code = session.room.as_ref().filter(|_| open).map(|r| r.code.clone());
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
        Step::Cut(seconds) => {
            session.cut(seconds);
            true
        }
        Step::Hurt(part) => {
            if let Some(play) = session.play.as_mut() {
                let mine = play.world.buildings.iter_mut().filter(|b| b.owner == play.me && b.done());
                mine.for_each(|b| b.hp = b.full() * part / 100);
            }
            true
        }
        Step::Age(age, all) => {
            if let Some(play) = session.play.as_mut() {
                let who = |owner: u8| all || owner == play.me;
                for b in play.world.buildings.iter_mut().filter(|b| who(b.owner)) {
                    (b.age, b.rise) = (age - 1, None);
                    b.hp = if b.done() { b.full() } else { b.hp };
                }
                for u in play.world.units.iter_mut().filter(|u| who(u.owner) && u.hp > 0) {
                    u.age = age - 1;
                    u.hp = u.full();
                }
                play.world.posts.iter_mut().for_each(|p| p.age = p.age.max(age - 1));
                // Sans savoir, l'ordinateur qui joue pour nous en reste là.
                play.world.stock[usize::from(play.me)][sim::Good::Lore as usize] = 0;
            }
            true
        }
        Step::Give(n, all) => {
            if let Some(play) = session.play.as_mut() {
                let mine = play.world.stock.iter_mut().enumerate().filter(|(k, _)| all || *k == usize::from(play.me));
                mine.for_each(|(_, stock)| stock.iter_mut().for_each(|have| *have += n));
            }
            true
        }
        Step::Works(part) => {
            if let Some(play) = session.play.as_mut() {
                for b in play.world.buildings.iter_mut().filter(|b| b.owner == play.me && !b.done()) {
                    b.built = (b.whole() * part / 100).min(b.whole() - 1);
                    b.hp = (b.full() * part as i32 / 100 - 1).max(1);
                }
            }
            true
        }
        Step::Wrath(part) => {
            if let Some(g) = session.play.as_mut().and_then(|play| play.world.giant.as_mut()) {
                g.wrath = FULL * part / 100;
            }
            true
        }
        Step::Raise(make, at, turn, owner) => {
            if let Some(play) = session.play.as_mut() {
                let at = unplace(&play.world.map, hearth(play) + at);
                play.world.erect(owner, make, at, turn);
            }
            true
        }
        Step::Praise(fame, who, at, owner) => {
            if let Some(play) = session.play.as_mut() {
                let spot = unplace(&play.world.map, hearth(play) + at);
                let id = play.world.enlist(owner, who, spot);
                // Il a tout fait pour : les règles le remarquent d'elles-mêmes, et tout s'annonce comme en jouant. Si la
                // place est déjà prise, on la lui donne quand même.
                let world = &mut play.world;
                if world.legends.iter().any(|l| (l.owner, l.fame) == (owner, fame)) {
                    world.crown(id, fame);
                } else if let Some(u) = world.units.iter_mut().find(|u| u.id == id) {
                    match fame {
                        Fame::Battle => u.deeds.battles = BATTLES,
                        Fame::Hunt => u.deeds.beasts = BEASTS,
                        Fame::Trail => u.deeds.seen = u16::MAX,
                    }
                }
            }
            true
        }
        Step::Mourn => {
            if let Some(play) = session.play.as_mut() {
                play.world.units.iter_mut().filter(|u| u.fame.is_some()).for_each(|u| u.hp = 0);
            }
            true
        }
        Step::Quay(owner) => {
            if let Some(play) = session.play.as_mut() {
                let world = &play.world;
                let home = world.buildings.iter().find(|b| b.owner == owner && b.make == Make::Hearth);
                let home = home.map_or(hearth(play), |b| place(&world.map, b.x, b.z));
                let around = (4..60).flat_map(|r| (0..48).map(move |k| Vec2::from_angle(k as f32 * TAU / 48.0) * r as f32));
                let mut free = around.map(|p| unplace(&world.map, home + p));
                let fits = |&(x, z): &(i32, i32)| world.land.fits(Make::Market, x, z).is_ok() && world.lane(x, z).is_some();
                if let Some((x, z)) = free.find(fits) {
                    let at = place(&world.map, x, z);
                    info!("Un port à {:?} du foyer", at - hearth(play));
                    (shot.around, shot.after) = (Some(at), None);
                    play.world.erect(owner, Make::Market, (x, z), 0);
                }
            }
            true
        }
        Step::Dam(owner, part) => {
            if let Some(play) = session.play.as_mut() {
                let world = &mut play.world;
                let home = world.buildings.iter().find(|b| b.owner == owner && b.make == Make::Hearth).map(|b| (b.x, b.z));
                let (hx, hz) = home.unwrap_or_default();
                let near = |&(x, z): &(i32, i32)| (i64::from(x - hx).pow(2) + i64::from(z - hz).pow(2), x, z);
                let up = world.buildings.iter().find(|b| b.owner == owner && b.make == Make::Dam).map(|b| b.id);
                let id = up.or_else(|| {
                    let ford = world.fords().min_by_key(near)?;
                    Some(world.erect(owner, Make::Dam, ford, 0))
                });
                if let Some(b) = world.buildings.iter_mut().find(|b| Some(b.id) == id)
                    && let Some(held) = &mut b.dam
                {
                    held.open = part.is_none();
                    held.fill = part.map_or(held.fill, |part| (f32::from(dam::FULL) * part / 100.0) as u16);
                    let at = place(&world.map, b.x, b.z);
                    (shot.around, shot.after, shot.turned) = (Some(at), None, facing(b.turn).to_degrees());
                    let far = at - place(&world.map, hx, hz);
                    info!("Un barrage à {far:.1} du foyer : {} cases noyées, {} à sec", held.lake.len(), held.bed.len());
                }
            }
            true
        }
        Step::Enlist(who, many, at, owner) => {
            if let Some(play) = session.play.as_mut() {
                let middle = hearth(play) + at;
                for k in 0..many {
                    let spot = middle + (vec2(f32::from(k % 5), f32::from(k / 5)) - vec2(2.0, 0.0)) * 0.95;
                    let spot = unplace(&play.world.map, spot);
                    play.world.enlist(owner, who, spot);
                }
            }
            true
        }
        Step::Awaken(part) => {
            if let Some(play) = session.play.as_mut() {
                play.world.buildings.iter_mut().filter(|b| b.slumber().is_some()).for_each(|b| {
                    b.made = (u32::from(AWAKEN) * u32::from(part) / 100).min(u32::from(AWAKEN) - 1) as u16;
                });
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
        Step::Reel(at) => session.film().is_some_and(|film| film.at >= at),
        Step::Yield => {
            session.command(sim::Command::GiveUp);
            true
        }
        Step::Bare => {
            shot.bare = true;
            true
        }
        Step::Hour(from, to, long) => {
            *hour = Hour { way: Some((from, to, long)), spent: 0.0 };
            true
        }
        Step::Dolly(from, to, long) => {
            (shot.way, shot.spent) = (Some((from, to, long)), 0.0);
            true
        }
        Step::Seek(scene) => session.play.as_mut().is_none_or(|play| {
            play.skip(1.0);
            let found = find(play, scene);
            if let Some((at, who)) = found {
                info!("{scene:?} à {} s, à {:?} du foyer", play.seconds(), at - hearth(play));
                (shot.around, shot.after) = (Some(at), who);
            }
            found.is_some() || play.over()
        }),
        Step::Lava => session.play.as_mut().is_none_or(|play| {
            if play.world.temper() != Temper::Fire {
                warn!("lave : le volcan de cette île ne se réveille pas ({:?})", play.world.temper());
                return true;
            }
            let rumbles = |world: &World| world.lavas().iter().any(|l| l.head(world.tick).is_none());
            if !rumbles(&play.world) {
                play.skip(1.0);
            }
            let (world, home) = (&play.world, hearth(play));
            let middle = |l: Lava| {
                let (x, z) = world.map.terrain.grid.center(l.taken()[l.taken().len() / 2] as usize);
                place(&world.map, x, z)
            };
            let gap = |p: &Vec2| p.distance(home);
            let all = world.lavas().into_iter().filter(|_| rumbles(world)).map(middle);
            let near = all.min_by(|a, b| gap(a).total_cmp(&gap(b)));
            if let Some(at) = near {
                info!("lave à {} s, à {:?} du foyer", play.seconds(), at - home);
                (shot.around, shot.after) = (Some(at), None);
            }
            near.is_some() || play.over()
        }),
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
        let s = parse("cache; camera 0,0,12,0,40; camera 0,0,12,0,40,2,1,9,30,35,4").unwrap();
        assert_eq!(s[1], Step::Dolly([0.0, 0.0, 12.0, 0.0, 40.0], [0.0, 0.0, 12.0, 0.0, 40.0], 1.0));
        assert_eq!(s[2], Step::Dolly([0.0, 0.0, 12.0, 0.0, 40.0], [2.0, 1.0, 9.0, 30.0, 35.0], 4.0));
        assert!(parse("camera 1,2").is_err() && parse("cherche or").is_err());
        // De 23 h à 6 h, la nuit passe par minuit.
        let s = parse("heure 21; heure 23,6,12").unwrap();
        assert_eq!(s, [Step::Hour(21.0, 21.0, 1.0), Step::Hour(23.0, 30.0, 12.0)]);
        assert!(parse("heure").is_err() && parse("heure 25").is_err());
        assert_eq!(parse("cherche bataille 20; cherche chasse").unwrap()[0], Step::Seek(Scene::Melee(20)));
        assert_eq!(parse("geant 95; cherche geant frappe").unwrap(), [Step::Wrath(95), Step::Seek(Scene::Giant(Deed::Strikes))]);
        let known = Step::Praise(Fame::Hunt, (Kind::Hunter, Biome::Marsh, 3), vec2(3.0, -2.0), 0);
        assert_eq!(parse("legende hunt hunter marsh 4,3,-2; legende tombe").unwrap(), [known, Step::Mourn]);
        assert_eq!(parse("barrage 1 60; barrage 0 ouvre").unwrap(), [Step::Dam(1, Some(60.0)), Step::Dam(0, None)]);
        assert_eq!(parse("lave; attend 2").unwrap(), [Step::Lava, Step::Wait(2.0)]);
        assert!(parse("barrage 0").is_err() && parse("barrage 0 101").is_err());
        assert!(parse("geant 200").is_err() && parse("cherche geant danse").is_err());
        assert!(parse("danse").unwrap_err().contains("danse") && parse("clique 3").is_err());
    }
}
