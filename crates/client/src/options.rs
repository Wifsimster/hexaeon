//! La page des réglages, ouverte depuis le menu comme depuis la pause. Tout s'applique aussitôt et s'enregistre tout seul.
//!
//! La page n'est refaite que si elle change de forme. Les boutons, les interrupteurs et les curseurs, eux, suivent les
//! réglages sur place : on peut tirer un curseur sans qu'il disparaisse sous la souris.

use std::sync::Arc;

use bevy::app::RunFixedMainLoop;
use bevy::clipboard::Clipboard;
use bevy::input::ButtonState;
use bevy::input::keyboard::{Key, KeyboardInput};
use bevy::prelude::*;
use bevy::ui_widgets::{Activate, Button, Slider, SliderRange, SliderStep, SliderThumb, SliderValue, TrackClick, ValueChange};
use bevy::window::{Monitor, OnMonitor, PrimaryWindow};
use net::NAME_MAX;

use crate::icons::Icon;
use crate::keys::{Action, Bind, Keymap};
use crate::look::studio::{Studio, Token};
use crate::palette::{TEAMS, rgb};
use crate::settings::{Bars, Confine, Details, Display, Festive, LIMITS, RELAY, RENDERS, SCALES, Settings, Smooth};
use crate::sound::{Noise, Sound};
use crate::text::{Lang, T};
use crate::ui::*;

/// Les réglages sont ouverts, par-dessus tout le reste. Échap les ferme, et ne fait rien d'autre alors.
#[derive(Resource, Default)]
pub struct Options(pub bool);

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
enum Tab {
    #[default]
    Game,
    Image,
    Sound,
    Keys,
    Interface,
}

const TABS: [(Tab, Icon, T); 5] = [
    (Tab::Game, Icon::Eon, T::TabGame),
    (Tab::Image, Icon::Screen, T::TabImage),
    (Tab::Sound, Icon::Speaker, T::TabSound),
    (Tab::Keys, Icon::Keyboard, T::Controls),
    (Tab::Interface, Icon::Sliders, T::TabInterface),
];

const GROUPS: [T; 4] = [T::KeysUnits, T::KeysPick, T::KeysCamera, T::KeysGame];

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Field {
    Name,
    Relay,
}

#[derive(Resource, Default)]
pub struct Panel {
    tab: Tab,
    field: Option<Field>,
    draft: String,
    /// L'action qui attend sa nouvelle touche.
    waits: Option<Action>,
    /// Ce que la dernière touche a changé, et si c'est un refus.
    note: Option<(String, bool)>,
    /// Le bruit qui dira le volume choisi, le curseur une fois lâché.
    noise: Option<Noise>,
}

#[derive(Component, Clone, Copy, PartialEq, Debug)]
enum Act {
    Tab(Tab),
    Close,
    Restore,
    Edit(Field),
    Bind(Action),
    Usual(Action),
}

type Change = Arc<dyn Fn(&mut Settings) + Send + Sync>;
type Slot<T> = fn(&mut Settings) -> &mut T;

/// Un choix parmi d'autres. Il est retenu quand le refaire ne changerait rien.
#[derive(Component)]
struct Pick(Change);

/// La qualité « sur mesure » : ni bouton ni réglage, elle s'allume quand aucune autre ne convient.
#[derive(Component)]
struct Own;

/// Un interrupteur.
#[derive(Component)]
struct Flag(Slot<bool>);

/// Un curseur, en centièmes : son réglage, le bruit qu'il fait, puis ce qui le montre.
#[derive(Component)]
struct Dial {
    slot: Slot<u16>,
    noise: Noise,
    fill: Entity,
    grip: Entity,
    text: Entity,
}

#[derive(Component)]
struct Page;

/// Ce qui défile, et l'onglet auquel il appartient.
#[derive(Component)]
struct Body(Tab);

fn pick(change: impl Fn(&mut Settings) + Send + Sync + 'static) -> Change {
    Arc::new(change)
}

fn change(settings: &mut ResMut<Settings>, by: impl FnOnce(&mut Settings)) {
    let mut next = Settings::clone(settings);
    by(&mut next);
    settings.set_if_neq(next);
}

/// Ce que montre cet onglet reprend sa valeur d'origine. La langue et le nom ne sont pas des réglages que l'on rate.
fn restore(s: &mut Settings, tab: Tab) {
    let usual = Settings::default();
    match tab {
        Tab::Game => {
            (s.bars, s.map_large, s.safe_colors) = (usual.bars, usual.map_large, usual.safe_colors);
            (s.guide, s.updates, s.relay) = (usual.guide, usual.updates, usual.relay);
        }
        Tab::Image => {
            (s.display, s.monitor, s.vsync, s.limit) = (usual.display, usual.monitor, usual.vsync, usual.limit);
            (s.show_fps, s.bright, s.details) = (usual.show_fps, usual.bright, usual.details);
        }
        Tab::Sound => {
            (s.volume, s.music, s.effects, s.clicks) = (usual.volume, usual.music, usual.effects, usual.clicks);
            s.hush = usual.hush;
        }
        Tab::Keys => {
            (s.keys, s.pan_keys, s.edges, s.pan_edges) = (usual.keys, usual.pan_keys, usual.edges, usual.pan_edges);
            (s.wheel, s.flip_zoom, s.confine) = (usual.wheel, usual.flip_zoom, usual.confine);
        }
        Tab::Interface => (s.scale, s.festive) = (usual.scale, usual.festive),
    }
}

/// Donne une touche à une action, et dit ce que cela a déplacé.
fn assign(settings: &mut ResMut<Settings>, map: &Keymap, action: Action, bind: Bind) -> Option<(String, bool)> {
    let mut map = map.clone();
    let other = map.assign(action, bind);
    change(settings, |s| map.save(&mut s.keys));
    let lang = settings.lang;
    other.map(|other| {
        let name = lang.get(other.about().1);
        match map.get(other) {
            Some(key) => (lang.with(T::KeySwapped, format!("{name} ({})", key.label(lang))), false),
            None => (lang.with(T::KeyLost, name), true),
        }
    })
}

#[allow(clippy::too_many_arguments)]
fn act(
    on: On<Activate>,
    acts: Query<&Act>,
    picks: Query<&Pick>,
    flags: Query<&Flag>,
    map: Res<Keymap>,
    mut options: ResMut<Options>,
    mut panel: ResMut<Panel>,
    mut settings: ResMut<Settings>,
) {
    if !options.0 {
        return;
    }
    // Choisir autre chose met fin à la saisie en cours.
    (panel.field, panel.waits, panel.note) = (None, None, None);
    if let Ok(pick) = picks.get(on.entity) {
        change(&mut settings, |s| (pick.0)(s));
    }
    if let Ok(flag) = flags.get(on.entity) {
        change(&mut settings, |s| *(flag.0)(s) ^= true);
    }
    let Ok(&act) = acts.get(on.entity) else { return };
    match act {
        Act::Tab(tab) => panel.tab = tab,
        Act::Close => options.0 = false,
        Act::Restore => {
            let tab = panel.tab;
            change(&mut settings, |s| restore(s, tab));
        }
        Act::Edit(field) => {
            panel.draft = match field {
                Field::Name => settings.name.clone(),
                Field::Relay => settings.relay.clone(),
            };
            panel.field = Some(field);
        }
        Act::Bind(action) => panel.waits = Some(action),
        Act::Usual(action) => panel.note = assign(&mut settings, &map, action, map.usual(action)),
    }
}

fn slide(on: On<ValueChange<f32>>, dials: Query<&Dial>, mut settings: ResMut<Settings>, mut panel: ResMut<Panel>) {
    let Ok(dial) = dials.get(on.source) else { return };
    change(&mut settings, |s| *(dial.slot)(s) = (on.value / 5.0).round() as u16 * 5);
    (panel.field, panel.waits, panel.note, panel.noise) = (None, None, None, Some(dial.noise));
}

fn hear(mouse: Res<ButtonInput<MouseButton>>, mut panel: ResMut<Panel>, mut sound: Sound) {
    if let Some(noise) = panel.noise.filter(|_| !mouse.pressed(MouseButton::Left)) {
        panel.noise = None;
        sound.play(noise);
    }
}

/// Le clavier, tant que la page est ouverte.
#[allow(clippy::too_many_arguments)]
fn listen(
    mut typed: MessageReader<KeyboardInput>,
    codes: Res<ButtonInput<KeyCode>>,
    mut clipboard: ResMut<Clipboard>,
    map: Res<Keymap>,
    mut options: ResMut<Options>,
    mut panel: ResMut<Panel>,
    mut settings: ResMut<Settings>,
) {
    if !options.0 {
        typed.clear();
        return;
    }
    let ctrl = codes.any_pressed([KeyCode::ControlLeft, KeyCode::ControlRight]);
    for k in typed.read().filter(|k| k.state == ButtonState::Pressed) {
        let leaves = k.logical_key == Key::Escape;
        if let Some(action) = panel.waits {
            if leaves {
                (panel.waits, panel.note) = (None, None);
            } else if !k.repeat {
                match Bind::pressed(k) {
                    Ok(None) => {}
                    Ok(Some(bind)) => {
                        panel.note = assign(&mut settings, &map, action, bind);
                        panel.waits = None;
                    }
                    Err(why) => panel.note = Some((settings.lang.get(why).into(), true)),
                }
            }
        } else if let Some(field) = panel.field {
            if leaves || matches!(k.logical_key, Key::Enter | Key::Tab) {
                panel.field = None;
            } else if let Some(draft) = write(&panel.draft, &k.logical_key, ctrl, &mut clipboard) {
                let kept = draft.chars().filter(|c| !c.is_control());
                panel.draft = match field {
                    Field::Name => kept.take(NAME_MAX).collect(),
                    Field::Relay => kept.filter(|c| *c != ' ').take(200).collect(),
                };
                let draft = panel.draft.clone();
                change(&mut settings, |s| match field {
                    Field::Name => s.name = draft,
                    Field::Relay => s.relay = draft,
                });
            }
        } else if leaves {
            options.0 = false;
        }
    }
}

/// Une touche est attendue : elle ne doit rien faire d'autre.
pub fn waiting(panel: Res<Panel>) -> bool {
    panel.waits.is_some()
}

/// La page prend tout le clavier : ce qui est dessous n'en voit rien.
fn guard(options: Res<Options>, mut places: ResMut<ButtonInput<KeyCode>>, mut letters: ResMut<ButtonInput<Key>>) {
    if options.0 {
        places.clear();
        letters.clear();
    }
}

struct Draw<'a> {
    look: &'a Look,
    studio: &'a Studio,
    lang: Lang,
    settings: &'a Settings,
    panel: &'a Panel,
    map: &'a Keymap,
}

impl Draw<'_> {
    fn t(&self, text: T) -> &'static str {
        self.lang.get(text)
    }

    /// Une ligne : ce que l'on règle à gauche, de quoi le régler à droite.
    fn line(&self, p: &mut ChildSpawnerCommands, name: T, hint: Option<T>, fill: impl FnOnce(&mut ChildSpawnerCommands)) {
        let node = Node {
            min_height: px(60),
            padding: UiRect::axes(px(2), px(7)),
            border: UiRect::bottom(px(1)),
            flex_shrink: 0.0,
            ..row(20.0)
        };
        p.spawn((node, BorderColor::all(self.look.theme().edge().with_alpha(0.28)))).with_children(|p| {
            p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..column(1.0) }).with_children(|p| {
                p.spawn(self.look.strong(self.t(name), 19.0, INK));
                if let Some(hint) = hint {
                    p.spawn(self.look.text(self.t(hint), 15.0, SOFT));
                }
            });
            let node = Node { width: px(480), justify_content: JustifyContent::FlexEnd, flex_shrink: 0.0, ..row(6.0) };
            p.spawn(node).with_children(fill);
        });
    }

    fn head(&self, p: &mut ChildSpawnerCommands, text: T) {
        let node = Node { margin: UiRect::new(px(2), px(0), px(12), px(2)), flex_shrink: 0.0, ..default() };
        p.spawn(node).with_children(|p| {
            p.spawn(self.look.strong(self.t(text), 17.0, self.look.accent()));
        });
    }

    fn choices(&self, p: &mut ChildSpawnerCommands, all: impl IntoIterator<Item = (String, Change)>) {
        for (text, change) in all {
            let mut same = self.settings.clone();
            change(&mut same);
            self.look.segment(p, &text, same == *self.settings, Pick(change));
        }
    }

    fn named(&self, p: &mut ChildSpawnerCommands, all: impl IntoIterator<Item = (T, Change)>) {
        self.choices(p, all.into_iter().map(|(name, change)| (self.t(name).to_string(), change)));
    }

    fn switch(&self, p: &mut ChildSpawnerCommands, slot: Slot<bool>) {
        self.look.switch(p, *slot(&mut self.settings.clone()), Flag(slot));
    }

    fn dial(&self, p: &mut ChildSpawnerCommands, slot: Slot<u16>, range: (u16, u16)) {
        self.loud(p, slot, range, Noise::Tick);
    }

    fn loud(&self, p: &mut ChildSpawnerCommands, slot: Slot<u16>, (from, to): (u16, u16), noise: Noise) {
        const GRIP: f32 = 22.0;
        let theme = self.look.theme();
        let value = f32::from(*slot(&mut self.settings.clone()));
        let range = SliderRange::new(f32::from(from), f32::from(to));
        let part = percent(range.thumb_position(value) * 100.0);
        let mut parts = [Entity::PLACEHOLDER; 3];
        let node = Node { height: px(42), flex_grow: 1.0, align_items: AlignItems::Center, ..default() };
        let slider = p
            .spawn((
                Slider { track_click: TrackClick::Snap, ..default() },
                (SliderValue(value), range, SliderStep(5.0)),
                bevy::picking::hover::Hovered::default(),
                node,
                RING,
            ))
            .with_children(|p| {
                let bar = Node {
                    position_type: PositionType::Absolute,
                    left: px(0),
                    right: px(0),
                    height: px(8),
                    border: px(1).all(),
                    border_radius: BorderRadius::all(px(4)),
                    ..default()
                };
                let edge = BorderColor::all(theme.edge().with_alpha(0.55));
                p.spawn((bar, BackgroundColor(rgb(theme.button)), edge, Pickable::IGNORE));
                // Le bouton parcourt la barre, sans en sortir.
                let track =
                    Node { position_type: PositionType::Absolute, left: px(0), right: px(GRIP), height: px(GRIP), ..row(0.0) };
                p.spawn((track, Pickable::IGNORE)).with_children(|p| {
                    let node = Node { width: part, height: px(8), border_radius: BorderRadius::all(px(4)), ..default() };
                    parts[0] = p.spawn((node, BackgroundColor(rgb(self.look.accent())), Pickable::IGNORE)).id();
                    let node = Node {
                        position_type: PositionType::Absolute,
                        left: part,
                        width: px(GRIP),
                        height: px(GRIP),
                        border: px(3).all(),
                        border_radius: theme.corners(0.4),
                        ..default()
                    };
                    let edge = BorderColor::all(rgb(self.look.accent()));
                    parts[1] = p.spawn((SliderThumb, node, BackgroundColor(rgb(INK)), edge)).id();
                });
            })
            .id();
        let node = Node { width: px(74), justify_content: JustifyContent::FlexEnd, flex_shrink: 0.0, ..default() };
        p.spawn(node).with_children(|p| {
            parts[2] = p.spawn(self.look.strong(&format!("{value} %"), 18.0, INK)).id();
        });
        let [fill, grip, text] = parts;
        p.commands().entity(slider).insert(Dial { slot, noise, fill, grip, text });
    }

    fn field(&self, p: &mut ChildSpawnerCommands, field: Field, value: &str, empty: &str) {
        let draft = (self.panel.field == Some(field)).then_some(self.panel.draft.as_str());
        self.look.field(p, Act::Edit(field), draft, value, empty);
    }

    fn game(&self, p: &mut ChildSpawnerCommands) {
        self.line(p, T::Language, Some(T::LanguageHint), |p| {
            let all = [None].into_iter().chain(Lang::ALL.map(Some));
            // Chaque langue se nomme dans la sienne : on la retrouve même perdu.
            let name = |l: Option<Lang>| l.map_or(self.t(T::Automatic), |l| l.get(T::LangName)).to_string();
            self.choices(p, all.map(|l| (name(l), pick(move |s| s.speak(l)))));
        });
        self.line(p, T::Name, None, |p| self.field(p, Field::Name, &self.settings.name, self.t(T::DefaultName)));
        self.line(p, T::FirstSteps, Some(T::FirstStepsHint), |p| self.switch(p, |s| &mut s.guide));
        self.line(p, T::Bars, None, |p| {
            let all = [(T::BarsHurt, Bars::Hurt), (T::BarsPicked, Bars::Picked), (T::Always, Bars::Always)];
            self.named(p, all.map(|(name, bars)| (name, pick(move |s| s.bars = bars))));
        });
        self.line(p, T::Minimap, None, |p| {
            let all = [(T::MinimapUsual, false), (T::Large, true)];
            self.named(p, all.map(|(name, large)| (name, pick(move |s| s.map_large = large))));
        });
        self.line(p, T::SafeColors, Some(T::SafeColorsHint), |p| {
            for k in 0..TEAMS.len() {
                p.spawn(dot(TEAMS[k], 20.0));
            }
            p.spawn(Node { width: px(12), ..default() });
            self.switch(p, |s| &mut s.safe_colors);
        });
        self.line(p, T::AutoUpdate, None, |p| self.switch(p, |s| &mut s.updates));
        self.line(p, T::OwnRelay, Some(T::OwnRelayHint), |p| self.field(p, Field::Relay, &self.settings.relay, RELAY));
    }

    fn interface(&self, p: &mut ChildSpawnerCommands) {
        self.line(p, T::InterfaceSize, None, |p| {
            self.choices(p, SCALES.map(|n| (format!("{n} %"), pick(move |s| s.scale = n))));
        });
        self.line(p, T::FestiveTheme, Some(T::FestiveThemeHint), |p| {
            let all = [(T::Automatic, Festive::Auto), (T::Always, Festive::Always), (T::Never, Festive::Never)];
            self.named(p, all.map(|(name, festive)| (name, pick(move |s| s.festive = festive))));
        });
    }

    fn image(&self, p: &mut ChildSpawnerCommands, screens: &[(String, String)]) {
        self.line(p, T::Display, None, |p| {
            let all = [(T::Windowed, Display::Window), (T::Borderless, Display::Borderless), (T::FullScreen, Display::Full)];
            self.named(p, all.map(|(name, display)| (name, pick(move |s| s.display = display))));
        });
        if screens.len() > 1 {
            self.line(p, T::Monitor, None, |p| {
                let all = screens.iter().cloned();
                self.choices(p, all.map(|(text, name)| (text, pick(move |s| s.monitor.clone_from(&name)))));
            });
        }
        self.line(p, T::Vsync, Some(T::VsyncHint), |p| self.switch(p, |s| &mut s.vsync));
        self.line(p, T::FrameLimit, None, |p| {
            let name = |n: u16| if n == 0 { self.t(T::NoLimit).into() } else { n.to_string() };
            self.choices(p, LIMITS.map(|n| (name(n), pick(move |s| s.limit = n))));
        });
        self.line(p, T::ShowFps, None, |p| self.switch(p, |s| &mut s.show_fps));
        self.line(p, T::Bright, None, |p| self.dial(p, |s| &mut s.bright, (60, 150)));

        self.line(p, T::Quality, None, |p| {
            let names = [T::QualityLow, T::QualityMedium, T::QualityHigh].into_iter().zip(Details::PRESETS);
            self.named(p, names.map(|(name, preset)| (name, pick(move |s| s.details = preset))));
            let own = self.settings.details.quality().is_none();
            let id = self.look.segment(p, self.t(T::QualityOwn), own, Own);
            p.commands().entity(id).remove::<Button>().insert(self.look.choice(own).still());
        });
        let steps = |p: &mut ChildSpawnerCommands, names: &[T], slot: Slot<u8>| {
            self.named(p, (0..).zip(names).map(|(k, name)| (*name, pick(move |s| *slot(s) = k))));
        };
        self.line(p, T::Shadows, None, |p| {
            steps(p, &[T::Off, T::ShadowsLow, T::ShadowsMedium, T::ShadowsHigh], |s| &mut s.details.shadows);
        });
        self.line(p, T::Meadow, None, |p| {
            steps(p, &[T::Off, T::MeadowLow, T::MeadowMedium, T::MeadowHigh], |s| &mut s.details.grass);
        });
        self.line(p, T::Reach, None, |p| {
            steps(p, &[T::ReachLow, T::ReachMedium, T::ReachHigh], |s| &mut s.details.reach);
        });
        self.line(p, T::Bloom, None, |p| self.switch(p, |s| &mut s.details.bloom));
        self.line(p, T::Smoothing, None, |p| {
            let off = self.t(T::Off);
            let all = [(off, Smooth::None), ("FXAA", Smooth::Fxaa), ("SMAA", Smooth::Smaa), ("MSAA ×4", Smooth::Msaa)];
            self.choices(p, all.map(|(name, smooth)| (name.into(), pick(move |s| s.details.smooth = smooth))));
        });
        self.line(p, T::Render, None, |p| {
            self.choices(p, RENDERS.map(|n| (format!("{n} %"), pick(move |s| s.details.render = n))));
        });
    }

    fn sound(&self, p: &mut ChildSpawnerCommands) {
        let all: [(T, Slot<u16>, Noise); 4] = [
            (T::Volume, |s| &mut s.volume, Noise::Order),
            (T::Music, |s| &mut s.music, Noise::Tick),
            (T::Effects, |s| &mut s.effects, Noise::Order),
            (T::TabInterface, |s| &mut s.clicks, Noise::Click),
        ];
        for (name, slot, noise) in all {
            self.line(p, name, None, |p| self.loud(p, slot, (0, 100), noise));
        }
        self.line(p, T::Hush, Some(T::HushHint), |p| self.switch(p, |s| &mut s.hush));
    }

    /// Une action et sa touche. Un petit bouton rend celle d'origine quand on l'a changée.
    fn shortcut(&self, p: &mut ChildSpawnerCommands, action: Action) {
        let (look, waits) = (self.look, self.panel.waits == Some(action));
        let node = Node { width: percent(50), min_height: px(48), padding: UiRect::axes(px(2), px(3)), ..row(6.0) };
        p.spawn(Node { flex_shrink: 0.0, ..node }).with_children(|p| {
            p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..default() }).with_children(|p| {
                p.spawn(look.text(self.t(action.about().1), 18.0, INK));
            });
            if self.map.get(action) != Some(self.map.usual(action)) {
                p.spawn(look.button(Node { width: px(36), height: px(40), ..default() }, look.quiet(), Act::Usual(action)))
                    .with_children(|p| {
                        p.spawn(look.icon(Icon::Undo, 17.0, SOFT));
                    });
            }
            let node = Node { width: px(126), height: px(40), margin: UiRect::right(px(16)), ..default() };
            p.spawn(look.button(node, look.choice(waits), Act::Bind(action))).with_children(|p| {
                if waits {
                    p.spawn(look.strong(self.t(T::PressKey), 17.0, INK));
                    let bar = Node { width: px(2), height: px(20), margin: UiRect::left(px(4)), ..default() };
                    p.spawn((Caret, bar, BackgroundColor(rgb(look.accent()))));
                } else {
                    let none = self.map.get(action).is_none();
                    p.spawn(look.strong(&self.map.label(action, self.lang), 17.0, if none { BAD } else { INK }));
                }
            });
        });
    }

    fn keys(&self, p: &mut ChildSpawnerCommands) {
        p.spawn(Node { margin: UiRect::left(px(2)), flex_shrink: 0.0, ..default() }).with_children(|p| {
            p.spawn(self.look.text(self.t(T::Shortcuts), 17.0, SOFT));
        });
        for group in GROUPS {
            self.head(p, group);
            p.spawn(Node { flex_wrap: FlexWrap::Wrap, flex_shrink: 0.0, ..default() }).with_children(|p| {
                for action in Action::ALL.into_iter().filter(|a| a.about().0 == group) {
                    self.shortcut(p, action);
                }
            });
        }
        p.spawn(Node { height: px(14), flex_shrink: 0.0, ..default() });
        self.line(p, T::PanKeys, None, |p| self.dial(p, |s| &mut s.pan_keys, (25, 300)));
        self.line(p, T::Edges, None, |p| self.switch(p, |s| &mut s.edges));
        self.line(p, T::PanEdges, None, |p| self.dial(p, |s| &mut s.pan_edges, (25, 300)));
        self.line(p, T::Wheel, None, |p| self.dial(p, |s| &mut s.wheel, (25, 300)));
        self.line(p, T::FlipZoom, None, |p| self.switch(p, |s| &mut s.flip_zoom));
        self.line(p, T::Confine, Some(T::ConfineHint), |p| {
            let all = [(T::Never, Confine::Never), (T::ConfineFull, Confine::Full), (T::Always, Confine::Always)];
            self.named(p, all.map(|(name, confine)| (name, pick(move |s| s.confine = confine))));
        });
    }

    fn page(&self, p: &mut ChildSpawnerCommands, screens: &[(String, String)], at: f32) {
        let look = self.look;
        p.spawn(row(14.0)).with_children(|p| {
            p.spawn(self.studio.token(Token::Gear, 58.0));
            p.spawn(look.title(self.t(T::Settings), 34.0));
        });
        // Un cadre de hauteur fixe : la page ne bouge pas d'un onglet à l'autre.
        p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), min_height: px(0), column_gap: px(28), ..default() }).with_children(
            |p| {
                p.spawn(Node { width: px(232), flex_shrink: 0.0, ..column(8.0) }).with_children(|p| {
                    for (tab, icon, name) in TABS {
                        let on = tab == self.panel.tab;
                        let node = Node {
                            height: px(54),
                            justify_content: JustifyContent::FlexStart,
                            padding: UiRect::axes(px(16), px(0)),
                            column_gap: px(14),
                            ..default()
                        };
                        let mut button = p.spawn(look.button(node, look.choice(on), Act::Tab(tab)));
                        if on {
                            button.insert(Lead);
                        }
                        button.with_children(|p| {
                            p.spawn(look.icon(icon, 23.0, if on { look.accent() } else { SOFT }));
                            p.spawn(look.strong(self.t(name), 20.0, INK));
                        });
                    }
                });
                p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), min_width: px(0), ..column(0.0) }).with_children(|p| {
                    look.scroll(p, (0.0, at), Body(self.panel.tab), |p| match self.panel.tab {
                        Tab::Game => self.game(p),
                        Tab::Image => self.image(p, screens),
                        Tab::Sound => self.sound(p),
                        Tab::Keys => self.keys(p),
                        Tab::Interface => self.interface(p),
                    });
                });
            },
        );
        p.spawn(row(18.0)).with_children(|p| {
            let node = Node { height: px(50), padding: UiRect::axes(px(20), px(0)), column_gap: px(10), ..default() };
            p.spawn(look.button(node.clone(), look.quiet(), Act::Restore)).with_children(|p| {
                p.spawn(look.icon(Icon::Undo, 19.0, SOFT));
                p.spawn(look.strong(self.t(T::Restore), 18.0, INK));
            });
            p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..default() }).with_children(|p| {
                if let Some((note, bad)) = &self.panel.note {
                    p.spawn(look.strong(note, 17.0, if *bad { BAD } else { GOOD }));
                }
            });
            key(p, look, self.t(T::KeyEscape));
            p.spawn(look.button(node, look.main(), Act::Close)).with_children(|p| {
                p.spawn(look.strong(self.t(T::Close), 19.0, NIGHT));
            });
        });
    }
}

/// Les écrans, de gauche à droite : ce que l'on en dit, et le nom à retenir. Celui où l'on est déjà, tant que l'on n'a
/// rien choisi, n'en a pas.
fn screens(settings: &Settings, all: &Query<(Entity, &Monitor)>, here: Option<Entity>) -> Vec<(String, String)> {
    let mut all: Vec<_> = all.iter().collect();
    all.sort_by_key(|(_, m)| (m.physical_position.x, m.physical_position.y));
    let known = all.iter().any(|(_, m)| m.name.as_ref() == Some(&settings.monitor));
    let one = |(k, (e, m)): (usize, (Entity, &Monitor))| {
        let name = if !known && here == Some(e) { settings.monitor.clone() } else { m.name.clone()? };
        Some((format!("{} · {} × {}", k + 1, m.physical_width, m.physical_height), name))
    };
    all.into_iter().enumerate().filter_map(one).collect()
}

#[allow(clippy::too_many_arguments)]
fn draw(
    mut commands: Commands,
    (options, mut panel): (Res<Options>, ResMut<Panel>),
    (look, studio, settings, map): (Res<Look>, Res<Studio>, Res<Settings>, Res<Keymap>),
    monitors: Query<(Entity, &Monitor)>,
    window: Query<&OnMonitor, With<PrimaryWindow>>,
    old: Query<Entity, With<Page>>,
    bodies: Query<(&Body, &ScrollPosition)>,
    mut last: Local<String>,
) {
    if !options.0 && (panel.field.is_some() || panel.waits.is_some() || panel.note.is_some()) {
        (panel.field, panel.waits, panel.note) = (None, None, None);
    }
    let screens = screens(&settings, &monitors, window.single().ok().map(|m| m.0));
    let now = if options.0 {
        let Panel { tab, field, draft, waits, note, .. } = &*panel;
        let s = &*settings;
        format!("{:?}{:?}", (tab, field, draft, waits, note, look.age, s.lang), (&s.name, &s.relay, &map, &screens))
    } else {
        String::new()
    };
    if now == *last {
        return;
    }
    let opens = last.is_empty();
    *last = now;
    for e in &old {
        commands.entity(e).despawn();
    }
    if !options.0 {
        return;
    }
    let at = bodies.iter().find(|(b, _)| b.0 == panel.tab).map_or(0.0, |(_, at)| at.y);
    let d = Draw { look: &look, studio: &studio, lang: settings.lang, settings: &settings, panel: &panel, map: &map };
    let veil = Node {
        position_type: PositionType::Absolute,
        width: percent(100),
        height: percent(100),
        justify_content: JustifyContent::Center,
        align_items: AlignItems::Center,
        ..default()
    };
    let face = BackgroundColor(rgb(NIGHT).with_alpha(0.34));
    commands.spawn((Page, Modal(3), veil, face, Solid, GlobalZIndex(20))).with_children(|p| {
        let node = Node {
            width: px(1180),
            max_width: percent(96),
            height: px(850),
            max_height: percent(95),
            padding: UiRect::axes(px(32), px(28)),
            ..column(20.0)
        };
        let mut page = p.spawn(look.panel(node));
        if opens {
            page.insert(Rise::from(0.0, 26.0));
        }
        page.with_children(|p| d.page(p, &screens, at));
    });
}

/// Les réglages ont changé : ce qui les montre aussi, sur place.
#[allow(clippy::too_many_arguments)]
fn mirror(
    mut commands: Commands,
    (settings, look): (Res<Settings>, Res<Look>),
    mut picks: Query<(&Pick, &mut Tone), (Without<Flag>, Without<Own>)>,
    mut flags: Query<(&Flag, &Children, &mut Tone), Without<Own>>,
    mut own: Query<&mut Tone, With<Own>>,
    dials: Query<(Entity, &Dial, &SliderRange)>,
    mut nodes: Query<&mut Node>,
    (mut faces, mut texts): (Query<&mut BackgroundColor>, Query<&mut Text>),
) {
    if !settings.is_changed() {
        return;
    }
    let mut probe = settings.clone();
    for (pick, mut tone) in &mut picks {
        (pick.0)(&mut probe);
        let on = probe == *settings;
        tone.turn(look.choice(on));
        if !on {
            probe.clone_from(&settings);
        }
    }
    for mut tone in &mut own {
        tone.turn(look.choice(settings.details.quality().is_none()).still());
    }
    for (Flag(slot), knob, mut tone) in &mut flags {
        let on = *slot(&mut probe);
        tone.turn(look.choice(on));
        if let (Ok(mut node), Ok(mut face)) = (nodes.get_mut(knob[0]), faces.get_mut(knob[0])) {
            (node.left, face.0) = look.knob(on);
        }
    }
    for (e, dial, range) in &dials {
        let value = f32::from(*(dial.slot)(&mut probe));
        commands.entity(e).try_insert(SliderValue(value));
        let part = percent(range.thumb_position(value) * 100.0);
        if let Ok(mut node) = nodes.get_mut(dial.fill) {
            node.width = part;
        }
        if let Ok(mut node) = nodes.get_mut(dial.grip) {
            node.left = part;
        }
        if let Ok(mut text) = texts.get_mut(dial.text) {
            text.0 = format!("{value}\u{a0}%");
        }
    }
}

/// Avant la page des réglages : ce qui lit aussi le clavier et ne doit pas voir la touche qui la ferme.
#[derive(SystemSet, Clone, PartialEq, Eq, Hash, Debug)]
pub struct Listened;

pub struct OptionsPlugin;

impl Plugin for OptionsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Options>()
            .init_resource::<Panel>()
            .add_observer(act)
            .add_observer(slide)
            .add_systems(RunFixedMainLoop, guard.in_set(Guarded))
            .add_systems(Update, (listen.in_set(Listened), hear, draw, mirror).chain().before(Steered));
    }
}

/// Le moment où la page prend le clavier au reste du jeu.
#[derive(SystemSet, Clone, PartialEq, Eq, Hash, Debug)]
pub struct Guarded;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_action_has_its_place() {
        assert!(Action::ALL.iter().all(|a| GROUPS.contains(&a.about().0)));
        let names: Vec<T> = Action::ALL.iter().map(|a| a.about().1).collect();
        assert!(names.iter().enumerate().all(|(k, n)| !names[..k].contains(n)));
    }

    #[test]
    fn each_tab_restores_its_own_settings() {
        let mut odd = Settings { name: "Lila".into(), relay: "ws://ici".into(), bars: Bars::Always, volume: 5, ..default() };
        odd.keys.insert("Build".into(), "w".into());
        (odd.scale, odd.details, odd.limit) = (130, Details::PRESETS[0], 30);
        let all = [Tab::Game, Tab::Image, Tab::Sound, Tab::Keys, Tab::Interface];
        for tab in all {
            let mut one = odd.clone();
            restore(&mut one, tab);
            assert_ne!(one, odd, "{tab:?}");
        }
        all.into_iter().for_each(|tab| restore(&mut odd, tab));
        assert_eq!(odd, Settings { name: "Lila".into(), ..default() });
    }
}
