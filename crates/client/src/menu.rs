//! Le menu : l'île tourne derrière, les choix sont à gauche. L'écran est refait dès que ce qu'il montre change.

use bevy::clipboard::Clipboard;
use bevy::input::ButtonState;
use bevy::input::keyboard::{Key, KeyboardInput};
use bevy::prelude::*;
use bevy::text::LetterSpacing;
use bevy::ui_widgets::Activate;
use net::update::{Update as Fresh, Updates, browse, relaunch};
use net::{CODE_LEN, Entry, NAME_MAX, ToRelay, clean_code};
use sim::mapgen::{SEED_MAX, clean_seed};
use sim::{MapSize, Setup};

use crate::game::{Isle, Session, Status, new_seed};
use crate::icons::Icon;
use crate::palette::{TEAMS, rgb};
use crate::settings::{Settings, VERSION};
use crate::text::{Lang, T};
use crate::ui::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Page {
    #[default]
    Home,
    Solo,
    Multi,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Field {
    Seed,
    Name,
    Code,
}

#[derive(Resource, Default)]
pub struct Menu {
    page: Page,
    field: Option<Field>,
    /// Ce qui est en train d'être tapé.
    draft: String,
    code: String,
    copied: Option<f32>,
}

#[derive(Component, Clone, Copy, PartialEq, Debug)]
enum Act {
    Go(Page),
    Quit,
    Speak(Lang),
    Size(MapSize),
    Roll,
    Edit(Field),
    CopySeed,
    CopyCode,
    Launch,
    Create,
    Join,
    Start,
}

/// Le bouton de mise à jour, commun au menu et à la pause.
#[derive(Component)]
pub struct Refresh;

#[derive(Resource)]
pub struct Fresher(pub Updates);

#[derive(Component)]
struct Screen;

#[derive(Component)]
struct Caret;

pub fn size_name(size: MapSize) -> T {
    [T::Small, T::Medium, T::Large][size as usize]
}

/// Change l'île. Dans un salon, c'est le relais qui la donne à tous, soi compris.
fn reshape(session: &Session, isle: &mut Isle, mut setup: Setup) {
    if session.room.is_some() {
        session.tell(ToRelay::Setup(setup));
    } else {
        setup.players = 2;
        isle.wanted = setup;
    }
}

pub fn player_name(settings: &Settings) -> String {
    if settings.name.trim().is_empty() { settings.lang.get(T::DefaultName).into() } else { settings.name.trim().into() }
}

impl Menu {
    fn edit(&mut self, field: Option<Field>, settings: &Settings, isle: &Isle) {
        self.draft = match field {
            Some(Field::Seed) => isle.wanted.seed.clone(),
            Some(Field::Name) => settings.name.clone(),
            Some(Field::Code) => self.code.clone(),
            None => String::new(),
        };
        self.field = field;
    }
}

#[allow(clippy::too_many_arguments)]
fn act(
    on: On<Activate>,
    acts: Query<&Act>,
    time: Res<Time<Real>>,
    mut menu: ResMut<Menu>,
    mut settings: ResMut<Settings>,
    mut session: ResMut<Session>,
    mut isle: ResMut<Isle>,
    mut clipboard: ResMut<Clipboard>,
    mut exit: MessageWriter<AppExit>,
) {
    let Ok(&act) = acts.get(on.entity) else { return };
    if !matches!(act, Act::Edit(_)) {
        menu.edit(None, &settings, &isle);
    }
    let mut copy = |text: &str| match clipboard.set_text(text.to_owned()) {
        Ok(()) => menu.copied = Some(time.elapsed_secs()),
        Err(e) => warn!("presse-papiers : {e:?}"),
    };
    match act {
        Act::Go(page) => {
            session.leave();
            menu.page = page;
        }
        Act::Quit => {
            exit.write(AppExit::Success);
        }
        Act::Speak(lang) => settings.lang = lang,
        Act::Size(size) => {
            let setup = Setup { size, ..isle.wanted.clone() };
            reshape(&session, &mut isle, setup);
        }
        Act::Roll => {
            let setup = Setup { seed: new_seed(), ..isle.wanted.clone() };
            reshape(&session, &mut isle, setup);
        }
        Act::Edit(field) => menu.edit(Some(field), &settings, &isle),
        Act::CopySeed => copy(&isle.wanted.seed),
        Act::CopyCode => {
            if let Some(room) = &session.room {
                copy(&room.code);
            }
        }
        Act::Launch => {
            if let Some(map) = isle.ready().cloned() {
                session.solo(map);
            }
        }
        Act::Create => {
            let setup = Setup { players: 2, ..isle.wanted.clone() };
            session.enter(&settings, &player_name(&settings), Entry::Create(setup));
        }
        Act::Join => {
            if menu.code.len() == CODE_LEN {
                session.enter(&settings, &player_name(&settings), Entry::Join(menu.code.clone()));
            }
        }
        Act::Start => session.tell(ToRelay::Start),
    }
}

fn refresh(on: On<Activate>, buttons: Query<(), With<Refresh>>, fresh: Res<Fresher>, mut exit: MessageWriter<AppExit>) {
    if !buttons.contains(on.entity) {
        return;
    }
    let done = match fresh.0.now() {
        Fresh::Ready { .. } => relaunch().map(|()| {
            exit.write(AppExit::Success);
        }),
        _ => browse(),
    };
    if let Err(e) = done {
        error!("mise à jour : {e}");
    }
}

#[allow(clippy::too_many_arguments)]
fn typing(
    mut commands: Commands,
    mut keys: MessageReader<KeyboardInput>,
    codes: Res<ButtonInput<KeyCode>>,
    mut clipboard: ResMut<Clipboard>,
    mut menu: ResMut<Menu>,
    mut settings: ResMut<Settings>,
    mut session: ResMut<Session>,
    mut isle: ResMut<Isle>,
    acts: Query<(Entity, &Act)>,
) {
    if session.play.is_some() {
        keys.clear();
        return;
    }
    let ctrl = codes.any_pressed([KeyCode::ControlLeft, KeyCode::ControlRight]);
    for k in keys.read().filter(|k| k.state == ButtonState::Pressed) {
        match &k.logical_key {
            Key::Escape if menu.field.is_some() => menu.edit(None, &settings, &isle),
            Key::Escape if menu.page != Page::Home => {
                if session.room.is_none() {
                    menu.page = Page::Home;
                }
                session.leave();
            }
            Key::Enter => {
                menu.edit(None, &settings, &isle);
                // Entrée appuie sur le choix principal de l'écran.
                let main = [Act::Launch, Act::Start, Act::Join, Act::Create];
                let button = main.iter().filter(|a| **a != Act::Join || menu.code.len() == CODE_LEN);
                if let Some((e, _)) = button.filter_map(|a| acts.iter().find(|(_, b)| *b == a)).next() {
                    commands.trigger(Activate { entity: e });
                }
            }
            key => {
                let Some(field) = menu.field else { continue };
                let mut draft = menu.draft.clone();
                match key {
                    Key::Backspace => {
                        draft.pop();
                    }
                    Key::Character(c) if ctrl => {
                        if c.eq_ignore_ascii_case("v")
                            && let Some(Ok(text)) = clipboard.fetch_text().poll_result()
                        {
                            draft.push_str(text.trim());
                        }
                    }
                    Key::Character(c) => draft.push_str(c),
                    Key::Space => draft.push(' '),
                    _ => continue,
                }
                draft = match field {
                    Field::Seed => clean_seed(&draft).chars().take(SEED_MAX).collect(),
                    Field::Code => clean_code(&draft),
                    Field::Name => draft.chars().filter(|c| !c.is_control()).take(NAME_MAX).collect(),
                };
                match field {
                    Field::Seed if !draft.is_empty() && draft != isle.wanted.seed => {
                        let setup = Setup { seed: draft.clone(), ..isle.wanted.clone() };
                        reshape(&session, &mut isle, setup);
                    }
                    Field::Seed => {}
                    Field::Name => settings.name.clone_from(&draft),
                    Field::Code => menu.code.clone_from(&draft),
                }
                menu.draft = draft;
            }
        }
    }
}

/// Le bouton qui annonce une nouvelle version, s'il y en a une.
pub fn update_chip(p: &mut ChildSpawnerCommands, look: &Look, lang: Lang, fresh: &Fresh) {
    let (text, open) = match fresh {
        Fresh::None => return,
        Fresh::Coming { part, .. } => (lang.with(T::Updating, part), false),
        Fresh::Ready { version } => (lang.with(T::UpdateReady, version), true),
        Fresh::Manual { version } => (lang.with(T::UpdateManual, version), true),
    };
    let node = Node { padding: UiRect::axes(px(16), px(9)), column_gap: px(10), align_items: AlignItems::Center, ..default() };
    if open {
        p.spawn(look.button(node, look.choice(true), Refresh)).with_children(|p| {
            p.spawn(look.icon(Icon::Download, 18.0, INK));
            p.spawn(look.strong(&text, 17.0, INK));
        });
    } else {
        p.spawn(node).with_children(|p| {
            p.spawn(look.icon(Icon::Download, 18.0, SOFT));
            p.spawn(look.text(&text, 17.0, SOFT));
        });
    }
}

struct Draw<'a> {
    look: &'a Look,
    lang: Lang,
    menu: &'a Menu,
    session: &'a Session,
    isle: &'a Isle,
    settings: &'a Settings,
    copied: bool,
}

impl Draw<'_> {
    fn t(&self, text: T) -> &'static str {
        self.lang.get(text)
    }

    fn wide(&self, p: &mut ChildSpawnerCommands, icon: Icon, text: T, hint: Option<T>, act: Act) {
        let node = Node {
            justify_content: JustifyContent::FlexStart,
            column_gap: px(18),
            padding: UiRect::axes(px(20), px(if hint.is_some() { 14 } else { 10 })),
            ..default()
        };
        p.spawn(self.look.button(node, self.look.quiet(), act)).with_children(|p| {
            p.spawn(self.look.icon(icon, 28.0, if hint.is_some() { self.look.accent() } else { SOFT }));
            p.spawn(Node { flex_grow: 1.0, ..column(1.0) }).with_children(|p| {
                p.spawn(self.look.strong(self.t(text), 24.0, INK));
                if let Some(hint) = hint {
                    p.spawn(self.look.text(self.t(hint), 17.0, SOFT));
                }
            });
            if hint.is_some() {
                p.spawn(self.look.icon(Icon::Next, 20.0, SOFT));
            }
        });
    }

    fn main(&self, p: &mut ChildSpawnerCommands, text: T, act: Act, open: bool) {
        let node = Node { height: px(58), padding: UiRect::axes(px(26), px(0)), flex_grow: 1.0, ..default() };
        let mut spawned = p.spawn(self.look.button(node, if open { self.look.main() } else { self.look.quiet() }, act));
        spawned.with_children(|p| {
            p.spawn(self.look.strong(self.t(text), 23.0, if open { NIGHT } else { SOFT }));
        });
    }

    fn small(&self, p: &mut ChildSpawnerCommands, icon: Icon, act: Act) {
        p.spawn(self.look.button(Node { width: px(50), height: px(50), ..default() }, self.look.quiet(), act)).with_children(
            |p| {
                p.spawn(self.look.icon(icon, 22.0, INK));
            },
        );
    }

    fn label(&self, p: &mut ChildSpawnerCommands, text: T) {
        p.spawn(self.look.strong(self.t(text), 16.0, SOFT));
    }

    fn field(&self, p: &mut ChildSpawnerCommands, field: Field, value: &str, empty: &str) {
        let on = self.menu.field == Some(field);
        let node = Node {
            height: px(50),
            flex_grow: 1.0,
            justify_content: JustifyContent::FlexStart,
            padding: UiRect::axes(px(16), px(0)),
            ..default()
        };
        p.spawn(self.look.button(node, self.look.choice(on), Act::Edit(field))).with_children(|p| {
            let shown = if on { &self.menu.draft } else { value };
            if shown.is_empty() && !on {
                p.spawn(self.look.text(empty, 22.0, SOFT));
            } else {
                p.spawn(self.look.strong(shown, 22.0, INK));
            }
            if on {
                let bar = Node { width: px(2), height: px(24), margin: UiRect::left(px(3)), ..default() };
                p.spawn((Caret, bar, BackgroundColor(rgb(self.look.accent()))));
            }
        });
    }

    /// Le choix de l'île : trois tailles et une graine. Les invités d'un salon ne font que regarder.
    fn island(&self, p: &mut ChildSpawnerCommands, open: bool) {
        let seats = self.session.room.as_ref().map_or(2, |r| r.seats.len());
        let wanted = &self.isle.wanted;
        self.label(p, T::Size);
        p.spawn(Node { align_items: AlignItems::Stretch, ..row(10.0) }).with_children(|p| {
            for size in MapSize::ALL {
                let on = size == wanted.size;
                let max = size.max_players();
                if !open && !on || usize::from(max) < seats {
                    continue;
                }
                let node = Node { flex_grow: 1.0, flex_basis: px(0), padding: px(12).all(), ..column(4.0) };
                let mut card = p.spawn(self.look.button(node, self.look.choice(on), Act::Size(size)));
                if !open {
                    card.remove::<Act>();
                }
                card.with_children(|p| {
                    p.spawn(self.look.icon(
                        Icon::Eon,
                        22.0 + 9.0 * size as u8 as f32,
                        if on { self.look.accent() } else { SOFT },
                    ));
                    p.spawn(self.look.strong(self.t(size_name(size)), 20.0, INK));
                    let count = if max == 2 { "2".into() } else { format!("2 – {max}") };
                    p.spawn(row(6.0)).with_children(|p| {
                        p.spawn(self.look.icon(Icon::Users, 16.0, SOFT));
                        p.spawn(self.look.text(&count, 16.0, SOFT));
                    });
                });
            }
        });
        p.spawn(Node { height: px(6), ..default() });
        self.label(p, T::Seed);
        p.spawn(row(10.0)).with_children(|p| {
            if open {
                self.field(p, Field::Seed, &wanted.seed, "");
                self.small(p, Icon::Dice, Act::Roll);
            } else {
                p.spawn(Node { flex_grow: 1.0, ..default() }).with_children(|p| {
                    p.spawn(self.look.strong(&wanted.seed, 22.0, INK));
                });
            }
            self.small(p, Icon::Copy, Act::CopySeed);
        });
        let hint = if self.copied { (T::Copied, GOOD) } else { (T::SeedHint, SOFT) };
        p.spawn(self.look.text(self.t(hint.0), 16.0, hint.1));
    }

    fn head(&self, p: &mut ChildSpawnerCommands, text: T, back: Page) {
        p.spawn(Node { margin: UiRect::bottom(px(8)), ..row(16.0) }).with_children(|p| {
            self.small(p, Icon::Back, Act::Go(back));
            p.spawn(self.look.title(self.t(text), 34.0));
        });
    }

    fn home(&self, p: &mut ChildSpawnerCommands) {
        self.wide(p, Icon::User, T::Solo, Some(T::SoloHint), Act::Go(Page::Solo));
        self.wide(p, Icon::Users, T::Multi, Some(T::MultiHint), Act::Go(Page::Multi));
        self.wide(p, Icon::Power, T::Quit, None, Act::Quit);
    }

    fn solo(&self, p: &mut ChildSpawnerCommands) {
        self.head(p, T::Solo, Page::Home);
        self.island(p, true);
        p.spawn(Node { height: px(6), ..default() });
        p.spawn(row(0.0)).with_children(|p| self.main(p, T::Launch, Act::Launch, self.isle.ready().is_some()));
    }

    fn multi(&self, p: &mut ChildSpawnerCommands) {
        self.head(p, T::Multi, Page::Home);
        if self.session.status == Status::Connecting {
            p.spawn(self.look.text(self.t(T::Connecting), 20.0, SOFT));
            return;
        }
        self.label(p, T::Name);
        p.spawn(row(0.0)).with_children(|p| self.field(p, Field::Name, &self.settings.name, self.t(T::DefaultName)));
        p.spawn(Node { height: px(4), ..default() });
        p.spawn(row(0.0)).with_children(|p| self.main(p, T::Create, Act::Create, true));
        p.spawn(Node { height: px(4), ..default() });
        self.label(p, T::Code);
        p.spawn(row(10.0)).with_children(|p| {
            self.field(p, Field::Code, &self.menu.code, "A2B3C");
            let ready = self.menu.code.len() == CODE_LEN;
            let node = Node { height: px(50), padding: UiRect::axes(px(22), px(0)), ..default() };
            p.spawn(self.look.button(node, if ready { self.look.main() } else { self.look.quiet() }, Act::Join)).with_children(
                |p| {
                    p.spawn(self.look.strong(self.t(T::Join), 20.0, if ready { NIGHT } else { SOFT }));
                },
            );
        });
    }

    fn lobby(&self, p: &mut ChildSpawnerCommands) {
        let Some(room) = &self.session.room else { return };
        self.head(p, T::Multi, Page::Multi);
        self.label(p, T::Code);
        p.spawn(row(14.0)).with_children(|p| {
            p.spawn(self.look.title(&room.code, 46.0));
            self.small(p, Icon::Copy, Act::CopyCode);
            p.spawn(self.look.text(self.t(T::CodeHint), 16.0, SOFT));
        });
        self.label(p, T::Players);
        for k in 0..usize::from(room.setup.size.max_players()) {
            let seat = room.seats.get(k);
            let node = Node { padding: UiRect::axes(px(14), px(8)), border_radius: BorderRadius::all(px(10)), ..row(12.0) };
            p.spawn((node, BackgroundColor(Color::WHITE.with_alpha(if seat.is_some() { 0.06 } else { 0.02 })))).with_children(
                |p| match seat {
                    Some(seat) => {
                        p.spawn(dot(TEAMS[k], 14.0));
                        p.spawn(Node { flex_grow: 1.0, ..default() }).with_children(|p| {
                            p.spawn(self.look.strong(&seat.name, 20.0, INK));
                        });
                        if k == usize::from(room.you) {
                            p.spawn(self.look.text(self.t(T::You), 16.0, self.look.accent()));
                        } else if k == 0 {
                            p.spawn(self.look.text(self.t(T::Host), 16.0, SOFT));
                        }
                    }
                    None => {
                        p.spawn(self.look.icon(Icon::Plus, 14.0, SOFT));
                        p.spawn(self.look.text(self.t(T::Free), 18.0, SOFT));
                    }
                },
            );
        }
        p.spawn(Node { height: px(4), ..default() });
        self.island(p, self.session.host());
        p.spawn(Node { height: px(4), ..default() });
        if !self.session.host() {
            p.spawn(self.look.text(self.t(T::WaitingHost), 19.0, INK));
        } else if room.seats.len() < 2 {
            p.spawn(self.look.text(self.t(T::WaitingPlayers), 19.0, INK));
        } else {
            p.spawn(row(0.0)).with_children(|p| self.main(p, T::Launch, Act::Start, true));
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn draw(
    mut commands: Commands,
    time: Res<Time<Real>>,
    look: Res<Look>,
    mut menu: ResMut<Menu>,
    settings: Res<Settings>,
    session: Res<Session>,
    isle: Res<Isle>,
    fresh: Res<Fresher>,
    old: Query<Entity, With<Screen>>,
    mut last: Local<String>,
) {
    let copied = menu.copied.is_some_and(|t| time.elapsed_secs() - t < 1.6);
    if !copied && menu.copied.is_some() {
        menu.copied = None;
    }
    // Une erreur de connexion ramène là d'où l'on venait.
    let update = fresh.0.now();
    let now = if session.play.is_some() {
        String::new()
    } else {
        let shown = (menu.page, menu.field, &menu.draft, &menu.code, copied, settings.lang, &settings.name);
        format!(
            "{shown:?}{:?}{:?}{:?}{:?}{}{update:?}",
            session.room,
            session.status,
            session.error,
            isle.wanted,
            isle.ready().is_some()
        )
    };
    if now == *last {
        return;
    }
    *last = now;
    for e in &old {
        commands.entity(e).despawn();
    }
    if session.play.is_some() {
        return;
    }
    let (look, lang) = (&*look, settings.lang);
    let d = Draw { look, lang, menu: &menu, session: &session, isle: &isle, settings: &settings, copied };
    let night = |a: f32| rgb(NIGHT).with_alpha(a);
    let screen = Node {
        width: percent(100),
        height: percent(100),
        padding: UiRect::axes(px(88), px(56)),
        justify_content: JustifyContent::SpaceBetween,
        ..column(0.0)
    };
    let shade = LinearGradient::to_right(vec![
        ColorStop::new(night(0.86), percent(0)),
        ColorStop::new(night(0.6), percent(32)),
        ColorStop::new(night(0.0), percent(62)),
    ]);
    commands.spawn((Screen, screen, BackgroundGradient(vec![shade.into()]), Pickable::IGNORE)).with_children(|p| {
        p.spawn(Node { justify_content: JustifyContent::SpaceBetween, align_items: AlignItems::FlexStart, ..default() })
            .with_children(|p| {
                p.spawn(column(0.0)).with_children(|p| {
                    p.spawn(row(20.0)).with_children(|p| {
                        p.spawn(look.icon(Icon::Eon, 66.0, look.accent()));
                        p.spawn((look.title("HEXAEON", 82.0), LetterSpacing::Px(5.0)));
                    });
                    if menu.page == Page::Home {
                        p.spawn(look.text(lang.get(T::Tagline), 23.0, SOFT));
                    }
                });
                p.spawn(row(8.0)).with_children(|p| {
                    for l in Lang::ALL {
                        let node = Node { padding: UiRect::axes(px(13), px(7)), ..default() };
                        p.spawn(look.button(node, look.choice(l == lang), Act::Speak(l))).with_children(|p| {
                            p.spawn(look.strong(l.code(), 17.0, if l == lang { INK } else { SOFT }));
                        });
                    }
                });
            });
        p.spawn(Node { width: px(540), ..column(12.0) }).with_children(|p| {
            if let Some(error) = session.error {
                let node = Node { padding: UiRect::axes(px(16), px(10)), border_radius: BorderRadius::all(px(10)), ..default() };
                p.spawn((node, BackgroundColor(rgb(BAD).with_alpha(0.16)))).with_children(|p| {
                    p.spawn(look.strong(lang.get(error), 18.0, BAD));
                });
            }
            match menu.page {
                Page::Home => d.home(p),
                Page::Solo => d.solo(p),
                Page::Multi if session.room.is_some() => d.lobby(p),
                Page::Multi => d.multi(p),
            }
        });
        p.spawn(Node { min_height: px(40), ..row(18.0) }).with_children(|p| {
            p.spawn(look.text(VERSION, 15.0, SOFT));
            update_chip(p, look, lang, &update);
        });
    });
}

fn blink(time: Res<Time<Real>>, look: Res<Look>, mut carets: Query<&mut BackgroundColor, With<Caret>>) {
    for mut c in &mut carets {
        c.0 = rgb(look.accent()).with_alpha(if time.elapsed_secs().fract() < 0.55 { 1.0 } else { 0.0 });
    }
}

pub struct MenuPlugin;

impl Plugin for MenuPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Menu>().add_observer(act).add_observer(refresh).add_systems(Update, (typing, draw, blink).chain());
    }
}
