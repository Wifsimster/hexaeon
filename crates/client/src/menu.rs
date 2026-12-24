//! Le menu : l'île tourne derrière, les choix sont à gauche. L'écran est refait dès que ce qu'il montre change.

use bevy::clipboard::Clipboard;
use bevy::input::ButtonState;
use bevy::input::keyboard::{Key, KeyboardInput};
use bevy::prelude::*;
use bevy::text::LetterSpacing;
use bevy::ui_widgets::Activate;
use net::update::{Update as Fresh, Updates, browse, relaunch, update};
use net::{CODE_LEN, Entry, NAME_MAX, ToRelay, WORDS_MAX, clean_code};
use sim::mapgen::{SEED_MAX, clean_seed};
use sim::{Biome, Fog, Homes, Kind, Level, Make, MapSize, Rules, Setup, Wealth};

use crate::game::{Isle, Session, Status, new_seed};
use crate::guide::school;
use crate::icons::Icon;
use crate::look::studio::{Shot, Studio, Token};
use crate::news::{self, NOTES, Reel};
use crate::options::{Listened, Options};
use crate::palette::{TEAMS, rgb};
use crate::saves::{Shelf, now};
use crate::settings::{Settings, VERSION};
use crate::talk;
use crate::temper::{Isleland, plate};
use crate::text::{Lang, T, clock};
use crate::ui::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Page {
    #[default]
    Home,
    /// Les parties enregistrées.
    Saves,
    Solo,
    Multi,
    /// Ce qui a changé depuis la dernière fois.
    News,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Field {
    Seed,
    Name,
    Code,
    /// La discussion du salon.
    Talk,
}

#[derive(Resource, Default)]
pub struct Menu {
    page: Page,
    field: Option<Field>,
    /// Ce qui est en train d'être tapé.
    draft: String,
    code: String,
    copied: Option<f32>,
    /// La partie que l'on s'apprête à supprimer.
    sure: Option<usize>,
    /// La nouveauté que l'on regarde, et la dernière que l'on connaissait.
    note: usize,
    known: Option<u16>,
    /// On entre à l'école dès que son île est prête.
    learn: bool,
}

#[derive(Component, Clone, Copy, PartialEq, Debug)]
enum Act {
    /// Reprendre une partie enregistrée, ou la supprimer.
    Resume(usize),
    Erase(usize),
    Go(Page),
    /// Apprendre à jouer.
    Learn,
    /// Regarder cette nouveauté.
    Note(usize),
    Options,
    Quit,
    Size(MapSize),
    /// Autant de joueurs, soi compris.
    Count(u8),
    Homes(Homes),
    /// La difficulté de cet adversaire.
    Level(u8, Level),
    Wealth(Wealth),
    Fog(Fog),
    Pop(u8),
    Fast,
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

/// Ce qui défile dans la page, pour la refaire sans perdre sa place.
#[derive(Component)]
struct Body;

/// Chaque difficulté, et ce qu'elle change chez l'adversaire.
const LEVELS: [(T, T); 3] =
    [(T::LevelEasy, T::LevelEasyHint), (T::LevelNormal, T::LevelNormalHint), (T::LevelHard, T::LevelHardHint)];

pub fn size_name(size: MapSize) -> T {
    [T::Small, T::Medium, T::Large][size as usize]
}

/// Prépare la partie d'après les réglages, sur cette île. Dans un salon, c'est le relais qui la donne à tous, soi
/// compris, et qui compte les joueurs.
fn reshape(session: &Session, isle: &mut Isle, settings: &Settings, seed: String) {
    let setup = settings.setup(seed);
    if let Some(room) = &session.room {
        session.tell(ToRelay::Setup(Setup { players: room.setup.players, ..setup }));
    } else {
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
            Some(Field::Talk) | None => String::new(),
        };
        self.field = field;
    }

    /// Change de page. À l'accueil, on voit l'île de la partie que l'on continuerait. Une nouvelle partie se prépare sur une
    /// autre.
    pub fn go(&mut self, page: Page, (session, shelf): (&mut Session, &Shelf), isle: &mut Isle, settings: &Settings) {
        session.leave();
        self.page = page;
        self.sure = None;
        self.learn = false;
        let last = shelf.last().map(|(_, a)| &a.setup);
        let known = last.is_some_and(|last| last.seed == isle.wanted.seed) || school().same_island(&isle.wanted);
        let setup = settings.setup(if known { new_seed() } else { isle.wanted.seed.clone() });
        isle.wanted = match (page, last) {
            (Page::Home | Page::Saves | Page::News, Some(last)) => last.clone(),
            (Page::Multi, _) => Setup { players: 2, ..setup },
            _ => setup,
        };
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
    (mut options, mut shelf): (ResMut<Options>, ResMut<Shelf>),
    mut clipboard: ResMut<Clipboard>,
    mut exit: MessageWriter<AppExit>,
) {
    let Ok(&act) = acts.get(on.entity) else { return };
    if !matches!(act, Act::Edit(_)) {
        menu.edit(None, &settings, &isle);
    }
    let sure = menu.sure.take();
    let mut copy = |text: &str| match clipboard.set_text(text.to_owned()) {
        Ok(()) => menu.copied = Some(time.elapsed_secs()),
        Err(e) => warn!("presse-papiers : {e:?}"),
    };
    match act {
        Act::Resume(k) => match shelf.open(k) {
            Some(kept) => {
                menu.page = Page::Home;
                session.resume(kept, &mut isle);
            }
            None => session.error = Some(T::NoLonger),
        },
        Act::Erase(k) if sure == Some(k) => {
            if let Some(name) = shelf.all.get(k).map(|a| a.file.clone()) {
                shelf.remove(&name);
            }
            if shelf.all.is_empty() {
                menu.go(Page::Home, (&mut session, &shelf), &mut isle, &settings);
            }
        }
        Act::Erase(k) => menu.sure = Some(k),
        Act::Go(page) => {
            (menu.note, menu.known) = (0, None);
            menu.go(page, (&mut session, &shelf), &mut isle, &settings);
        }
        Act::Learn => (menu.learn, isle.wanted) = (true, school()),
        Act::Note(k) => menu.note = k,
        Act::Options => options.0 = true,
        Act::Quit => {
            exit.write(AppExit::Success);
        }
        Act::Size(_)
        | Act::Count(_)
        | Act::Homes(_)
        | Act::Level(..)
        | Act::Wealth(_)
        | Act::Fog(_)
        | Act::Pop(_)
        | Act::Fast => {
            match act {
                Act::Size(size) => settings.size = size,
                Act::Count(players) => settings.players = players,
                Act::Homes(homes) => settings.homes = homes,
                Act::Level(player, level) => settings.levels.set(player, level),
                Act::Wealth(wealth) => settings.wealth = wealth,
                Act::Fog(fog) => settings.fog = fog,
                Act::Pop(pop) => settings.pop = pop,
                _ => settings.fast ^= true,
            }
            let seed = isle.wanted.seed.clone();
            reshape(&session, &mut isle, &settings, seed);
        }
        Act::Roll => reshape(&session, &mut isle, &settings, new_seed()),
        Act::Edit(field) => menu.edit(Some(field), &settings, &isle),
        Act::CopySeed => copy(&isle.wanted.seed),
        Act::CopyCode => {
            if let Some(room) = &session.room {
                copy(&room.code);
            }
        }
        Act::Launch => {
            if let Some(map) = isle.chosen() {
                menu.page = Page::Home;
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

/// La rentrée : l'île de l'école se dessine le temps d'y aller.
fn enrol(mut menu: ResMut<Menu>, mut session: ResMut<Session>, isle: Res<Isle>) {
    if !menu.learn {
        return;
    }
    if let Some(map) = isle.chosen() {
        menu.learn = false;
        session.solo(map);
    }
}

/// Remises en route dans les réglages, les mises à jour se cherchent aussitôt, une fois par lancement.
fn renew(settings: Res<Settings>, mut fresh: ResMut<Fresher>, mut sought: Local<Option<bool>>) {
    let sought = sought.get_or_insert(settings.updates);
    if settings.updates && !*sought {
        *sought = true;
        debug!("une mise à jour se cherche");
        fresh.0 = update(VERSION, true);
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
    (options, focus, shelf): (Res<Options>, Res<Focus>, Res<Shelf>),
    acts: Query<(Entity, &Act)>,
) {
    if session.play.is_some() || options.0 {
        keys.clear();
        return;
    }
    if menu.field == Some(Field::Talk) && session.room.is_none() {
        menu.edit(None, &settings, &isle);
    }
    let ctrl = codes.any_pressed([KeyCode::ControlLeft, KeyCode::ControlRight]);
    for k in keys.read().filter(|k| k.state == ButtonState::Pressed) {
        match &k.logical_key {
            Key::Escape if menu.field.is_some() => menu.edit(None, &settings, &isle),
            Key::Escape if menu.page != Page::Home => {
                let back = if session.room.is_some() { menu.page } else { Page::Home };
                menu.go(back, (&mut session, &shelf), &mut isle, &settings);
            }
            // On reste au champ : la conversation continue.
            Key::Enter if menu.field == Some(Field::Talk) && !menu.draft.is_empty() => {
                session.tell(ToRelay::Say(std::mem::take(&mut menu.draft)));
            }
            Key::Enter => {
                let full = menu.code.len() == CODE_LEN;
                let was = menu.field;
                let last = shelf.last().map_or(0, |(k, _)| k);
                menu.edit(None, &settings, &isle);
                // Entrée finit d'abord ce que l'on écrit. Le choix visé au clavier s'appuie tout seul, voir `Steered`.
                let main: &[Act] = match was {
                    Some(Field::Code) if full => &[Act::Join],
                    None if !focus.shown && menu.page == Page::News => &[Act::Go(Page::Home)],
                    None if !focus.shown => &[Act::Resume(last), Act::Launch, Act::Start],
                    _ => &[],
                };
                if let Some((e, _)) = acts.iter().find(|(_, a)| main.contains(a)) {
                    commands.trigger(Activate { entity: e });
                }
            }
            key => {
                // Au salon, ce que l'on tape sans rien viser est pour les autres.
                let speaks = session.room.is_some() && *key != Key::Space;
                let Some(field) = menu.field.or(speaks.then_some(Field::Talk)) else { continue };
                let Some(draft) = write(&menu.draft, key, ctrl, &mut clipboard) else { continue };
                let draft = match field {
                    Field::Seed => clean_seed(&draft).chars().take(SEED_MAX).collect(),
                    Field::Code => clean_code(&draft),
                    Field::Name => draft.chars().filter(|c| !c.is_control()).take(NAME_MAX).collect(),
                    Field::Talk => draft.chars().filter(|c| !c.is_control()).take(WORDS_MAX).collect(),
                };
                match field {
                    Field::Seed if !draft.is_empty() && draft != isle.wanted.seed => {
                        reshape(&session, &mut isle, &settings, draft.clone());
                    }
                    Field::Seed => {}
                    Field::Name => settings.name.clone_from(&draft),
                    Field::Code => menu.code.clone_from(&draft),
                    Field::Talk => menu.field = Some(field),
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
    studio: &'a Studio,
    shelf: &'a Shelf,
    lang: Lang,
    menu: &'a Menu,
    session: &'a Session,
    isle: &'a Isle,
    settings: &'a Settings,
    copied: bool,
    /// Où en était ce qui défile.
    at: f32,
}

impl Draw<'_> {
    fn t(&self, text: T) -> &'static str {
        self.lang.get(text)
    }

    /// Une carte du menu principal.
    fn wide(&self, p: &mut ChildSpawnerCommands, shot: Shot, (text, hint): (T, T), act: Act) {
        let node = Node {
            justify_content: JustifyContent::FlexStart,
            column_gap: px(20),
            padding: UiRect::axes(px(24), px(18)),
            ..default()
        };
        let mut card = p.spawn(self.look.button(node, self.look.quiet(), act));
        if act == if self.novice() { Act::Learn } else { Act::Go(Page::Solo) } && self.shelf.all.is_empty() {
            card.insert(Lead);
        }
        card.with_children(|p| {
            p.spawn(self.studio.photo(shot, 0, 66.0, 1.0));
            p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..column(1.0) }).with_children(|p| {
                p.spawn(self.look.strong(self.t(text), 27.0, INK));
                p.spawn(self.look.text(self.t(hint), 17.0, SOFT));
            });
            p.spawn(self.look.icon(Icon::Next, 20.0, SOFT));
        });
    }

    /// Les choix secondaires se partagent une ligne.
    fn aside(&self, p: &mut ChildSpawnerCommands, shot: Shot, text: T, act: Act) {
        let node = Node {
            height: px(56),
            flex_grow: 1.0,
            flex_basis: px(0),
            justify_content: JustifyContent::FlexStart,
            column_gap: px(12),
            padding: UiRect::axes(px(18), px(0)),
            ..default()
        };
        p.spawn(self.look.button(node, self.look.quiet(), act)).with_children(|p| {
            p.spawn(self.studio.photo(shot, 0, 44.0, 1.0));
            p.spawn(self.look.strong(self.t(text), 21.0, INK));
        });
    }

    fn main(&self, p: &mut ChildSpawnerCommands, text: T, act: Act, open: bool) {
        let node = Node { height: px(58), flex_shrink: 0.0, padding: UiRect::axes(px(26), px(0)), ..default() };
        let tone = if open { self.look.main() } else { self.look.quiet().still() };
        p.spawn((self.look.button(node, tone, act), Lead)).with_children(|p| {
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
        let draft = (self.menu.field == Some(field)).then_some(self.menu.draft.as_str());
        self.look.field(p, Act::Edit(field), draft, value, empty);
    }

    /// Le choix de l'île : trois tailles et une graine. Les invités d'un salon ne font que regarder.
    fn island(&self, p: &mut ChildSpawnerCommands, open: bool) {
        let seats = self.session.room.as_ref().map_or(2, |r| r.seats.len());
        let wanted = &self.isle.wanted;
        self.label(p, T::Size);
        p.spawn(Node { align_items: AlignItems::Stretch, flex_shrink: 0.0, ..row(10.0) }).with_children(|p| {
            for size in MapSize::ALL {
                let on = size == wanted.size;
                let max = size.max_players();
                if !open && !on || usize::from(max) < seats {
                    continue;
                }
                let node = Node { flex_grow: 1.0, flex_basis: px(0), padding: px(11).all(), ..column(3.0) };
                let tone = if open { self.look.choice(on) } else { self.look.choice(on).still() };
                let mut card = p.spawn(self.look.button(node, tone, Act::Size(size)));
                if !open {
                    card.remove::<(Act, bevy::ui_widgets::Button)>();
                }
                card.with_children(|p| {
                    // La même île, de plus en plus grande.
                    let island = Shot::Token(Token::Calm);
                    let light = if on { 1.0 } else { 0.6 };
                    p.spawn(Node { height: px(66), align_items: AlignItems::Center, ..default() }).with_children(|p| {
                        p.spawn(self.studio.photo(island, 0, 38.0 + 14.0 * size as u8 as f32, light));
                    });
                    p.spawn(self.look.strong(self.t(size_name(size)), 19.0, INK));
                    let count = if max == 2 { "2".into() } else { format!("2 – {max}") };
                    p.spawn(row(6.0)).with_children(|p| {
                        p.spawn(self.studio.photo(Shot::Folk(Kind::Settler), 0, 24.0, 1.0));
                        p.spawn(self.look.text(&count, 15.0, SOFT));
                    });
                });
            }
        });
        self.label(p, T::Seed);
        p.spawn(Node { flex_shrink: 0.0, ..row(10.0) }).with_children(|p| {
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
        p.spawn(self.look.text(self.t(hint.0), 15.0, hint.1));
        let me = self.session.room.as_ref().map_or(0, |r| usize::from(r.you));
        let map = self.isle.ready().filter(|map| me < map.starts.len());
        plate(p, self.look, self.studio, self.lang, map.map(|map| Isleland { map, fog: self.isle.wanted.rules.fog, me }));
    }

    /// Une règle de la partie : son nom, puis ses choix. Qui ne choisit pas lit seulement ce qui est retenu.
    fn rule(&self, p: &mut ChildSpawnerCommands, open: bool, name: T, all: &[(&str, bool, Act)]) {
        let node = Node { min_height: px(if open { 44 } else { 30 }), flex_shrink: 0.0, ..row(14.0) };
        p.spawn(node).with_children(|p| {
            p.spawn(Node { width: px(214), flex_shrink: 0.0, ..default() }).with_children(|p| {
                p.spawn(self.look.strong(self.t(name), 17.0, SOFT));
            });
            p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..row(6.0) }).with_children(|p| {
                for (text, on, act) in all {
                    if open {
                        self.look.segment(p, text, *on, *act);
                    } else if *on {
                        p.spawn(self.look.strong(text, 18.0, INK));
                    }
                }
            });
        });
    }

    /// Combien d'adversaires, et chacun : le foyer d'où il part, à sa couleur, et à quel point il est fort.
    fn opponents(&self, p: &mut ChildSpawnerCommands) {
        let Setup { players, size, rules, .. } = self.isle.wanted;
        let all: Vec<_> = (2..=size.max_players()).map(|n| ((n - 1).to_string(), n == players, Act::Count(n))).collect();
        self.rule(p, true, T::Opponents, &borrow(&all));
        for k in 1..players {
            let level = rules.levels.of(k);
            let node = Node {
                min_height: px(74),
                padding: UiRect::axes(px(14), px(6)),
                border_radius: BorderRadius::all(px(10)),
                flex_shrink: 0.0,
                ..row(14.0)
            };
            p.spawn((node, BackgroundColor(rgb(NIGHT).with_alpha(0.55)))).with_children(|p| {
                let map = self.isle.ready().filter(|map| usize::from(k) < map.starts.len());
                p.spawn(Node { width: px(62), height: px(62), flex_shrink: 0.0, ..default() }).with_children(|p| {
                    if let Some(map) = map {
                        let home = Shot::House(Make::Hearth, map.home(usize::from(k)), 0);
                        p.spawn(self.studio.photo(home, usize::from(k), 62.0, 1.0));
                    }
                });
                p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..column(1.0) }).with_children(|p| {
                    p.spawn(row(9.0)).with_children(|p| {
                        p.spawn(dot(TEAMS[usize::from(k)], 13.0));
                        p.spawn(self.look.strong(&self.lang.with(T::Rival, k + 1), 19.0, INK));
                    });
                    p.spawn(self.look.text(self.t(LEVELS[level as usize].1), 15.0, SOFT));
                });
                p.spawn(Node { width: px(292), flex_shrink: 0.0, ..row(6.0) }).with_children(|p| {
                    for l in Level::ALL {
                        self.look.segment(p, self.t(LEVELS[l as usize].0), l == level, Act::Level(k, l));
                    }
                });
            });
        }
    }

    fn rules(&self, p: &mut ChildSpawnerCommands, open: bool) {
        let rules = &self.isle.wanted.rules;
        let one = |n: u8, on, act| (n.to_string(), on, act);
        let names = [T::HomesVaried, T::HomesSame].map(|t| self.t(t));
        let homes = self.isle.wanted.homes;
        self.rule(p, open, T::Homes, &Homes::ALL.map(|h| (names[h as usize], h == homes, Act::Homes(h))));
        let names = [T::WealthLow, T::WealthNormal, T::WealthHigh].map(|t| self.t(t));
        self.rule(p, open, T::Wealth, &Wealth::ALL.map(|w| (names[w as usize], w == rules.wealth, Act::Wealth(w))));
        let names = [T::FogFull, T::FogCharted, T::FogClear].map(|t| self.t(t));
        self.rule(p, open, T::Fog, &Fog::ALL.map(|f| (names[f as usize], f == rules.fog, Act::Fog(f))));
        self.rule(p, open, T::Pop, &borrow(&Rules::POPS.map(|n| one(n, n == rules.pop, Act::Pop(n)))));
        if !open {
            if rules.fast {
                p.spawn(self.look.strong(self.t(T::Fast), 18.0, INK));
            }
            return;
        }
        p.spawn(Node { min_height: px(48), flex_shrink: 0.0, ..row(14.0) }).with_children(|p| {
            p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..column(0.0) }).with_children(|p| {
                p.spawn(self.look.strong(self.t(T::Fast), 17.0, SOFT));
                p.spawn(self.look.text(self.t(T::FastHint), 15.0, SOFT));
            });
            self.look.switch(p, rules.fast, Act::Fast);
        });
    }

    fn head(&self, p: &mut ChildSpawnerCommands, text: T, back: Page) {
        p.spawn(Node { margin: UiRect::bottom(px(8)), ..row(16.0) }).with_children(|p| {
            self.small(p, Icon::Back, Act::Go(back));
            p.spawn(self.look.title(self.t(text), 34.0));
        });
    }

    /// La partie rangée, avant tout le reste : c'est elle que l'on vient reprendre.
    fn kept(&self, p: &mut ChildSpawnerCommands) {
        let Some((k, kept)) = self.shelf.last() else { return };
        let node = Node {
            justify_content: JustifyContent::FlexStart,
            column_gap: px(16),
            padding: UiRect::axes(px(18), px(10)),
            ..default()
        };
        p.spawn((self.look.button(node, self.look.choice(true), Act::Resume(k)), Lead)).with_children(|p| {
            p.spawn(self.studio.photo(Shot::House(Make::Hearth, kept.home, kept.age), usize::from(kept.me), 84.0, 1.0));
            p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..column(1.0) }).with_children(|p| {
                p.spawn(self.look.strong(self.t(T::Continue), 27.0, INK));
                let about =
                    format!("{} · {} · {}", self.t(T::AGES[usize::from(kept.age).min(5)]), clock(kept.seconds), kept.setup.seed);
                p.spawn(self.look.text(&about, 17.0, SOFT));
            });
            p.spawn(self.look.icon(Icon::Next, 20.0, SOFT));
        });
    }

    /// Il y a combien de temps.
    fn ago(&self, when: u64) -> String {
        let minutes = now().saturating_sub(when) / 60_000;
        match minutes {
            0 => self.t(T::JustNow).into(),
            1..60 => self.lang.with(T::MinutesAgo, minutes),
            60..1440 => self.lang.with(T::HoursAgo, minutes / 60),
            _ => self.lang.with(T::DaysAgo, minutes / 1440),
        }
    }

    /// La difficulté de cette partie : une seule quand tous les adversaires ont la même.
    fn levels(&self, setup: &Setup) -> String {
        let mut all: Vec<&str> = (1..setup.players).map(|k| self.t(LEVELS[setup.rules.levels.of(k) as usize].0)).collect();
        if all.iter().all(|name| *name == all[0]) {
            all.truncate(1);
        }
        all.join(", ")
    }

    fn saves(&self, p: &mut ChildSpawnerCommands) {
        self.head(p, T::Saves, Page::Home);
        self.look.scroll(p, (9.0, self.at), Body, |p| {
            for (k, kept) in self.shelf.all.iter().enumerate() {
                p.spawn(Node { flex_shrink: 0.0, ..row(10.0) }).with_children(|p| {
                    let node = Node {
                        flex_grow: 1.0,
                        flex_basis: px(0),
                        justify_content: JustifyContent::FlexStart,
                        column_gap: px(14),
                        padding: UiRect::axes(px(14), px(8)),
                        ..default()
                    };
                    // Son île n'existe plus : la ligne s'éteint, et ne sert plus qu'à l'effacer.
                    let (tone, light, ink) =
                        if kept.fits() { (self.look.quiet(), 1.0, INK) } else { (self.look.quiet().still(), 0.4, SOFT) };
                    let mut card = p.spawn(self.look.button(node, tone, Act::Resume(k)));
                    if self.shelf.last().is_some_and(|(first, _)| first == k) {
                        card.insert(Lead);
                    }
                    card.with_children(|p| {
                        p.spawn(self.studio.photo(
                            Shot::House(Make::Hearth, kept.home, kept.age),
                            usize::from(kept.me),
                            60.0,
                            light,
                        ));
                        p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..column(1.0) }).with_children(|p| {
                            p.spawn(row(12.0)).with_children(|p| {
                                p.spawn(self.look.strong(&format!("{} · {}", kept.setup.seed, clock(kept.seconds)), 21.0, ink));
                                if kept.wished {
                                    p.spawn(self.look.text(self.t(T::Wished), 15.0, self.look.accent()));
                                }
                            });
                            let level = self.lang.with(T::AtLevel, self.levels(&kept.setup));
                            let more = format!("{level} · {}", self.ago(kept.when));
                            let sure = self.menu.sure == Some(k);
                            let (text, color) = match (sure, kept.fits()) {
                                (true, _) => (self.t(T::EraseSure), BAD),
                                (_, false) => (self.t(T::OldSave), SOFT),
                                _ => (more.as_str(), SOFT),
                            };
                            p.spawn(self.look.text(text, 16.0, color));
                        });
                    });
                    self.small(p, Icon::Trash, Act::Erase(k));
                });
            }
        });
    }

    /// Personne n'a encore joué ici.
    fn novice(&self) -> bool {
        !self.settings.learned && self.shelf.all.is_empty()
    }

    fn home(&self, p: &mut ChildSpawnerCommands) {
        let elders = Shot::House(Make::Lore, Biome::Meadow, 0);
        self.kept(p);
        if self.novice() {
            self.wide(p, elders, (T::School, T::SchoolHint), Act::Learn);
        }
        self.wide(p, Shot::Token(Token::Solo), (T::Solo, T::SoloHint), Act::Go(Page::Solo));
        self.wide(p, Shot::Token(Token::Multi), (T::Multi, T::MultiHint), Act::Go(Page::Multi));
        if !self.novice() {
            p.spawn(row(12.0)).with_children(|p| {
                if !self.shelf.all.is_empty() {
                    self.aside(p, Shot::Token(Token::Save), T::Saves, Act::Go(Page::Saves));
                }
                self.aside(p, elders, T::School, Act::Learn);
            });
        }
        p.spawn(row(12.0)).with_children(|p| {
            self.aside(p, Shot::Token(Token::Gear), T::Settings, Act::Options);
            self.aside(p, Shot::Token(Token::Door), T::Quit, Act::Quit);
        });
    }

    /// Les nouveautés, la plus récente d'abord. Celle que l'on regarde joue son film à droite.
    fn news(&self, p: &mut ChildSpawnerCommands) {
        self.head(p, T::News, Page::Home);
        if self.menu.known.is_some() {
            p.spawn(self.look.text(&self.lang.with(T::NewsSince, VERSION), 18.0, SOFT));
        }
        self.look.scroll(p, (9.0, self.at), Body, |p| {
            for (k, note) in NOTES.iter().enumerate() {
                let node = Node {
                    justify_content: JustifyContent::FlexStart,
                    column_gap: px(14),
                    padding: UiRect::axes(px(14), px(7)),
                    flex_shrink: 0.0,
                    ..default()
                };
                let on = k == self.menu.note;
                p.spawn(self.look.button(node, self.look.choice(on), Act::Note(k))).with_children(|p| {
                    p.spawn(self.studio.photo(note.shot, 0, 56.0, 1.0));
                    p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..column(0.0) }).with_children(|p| {
                        p.spawn(self.look.strong(self.t(note.title), 20.0, INK));
                        let (kind, color) = if note.fix { (T::NewsFix, GOOD) } else { (T::NewsNew, self.look.accent()) };
                        p.spawn(self.look.text(self.t(kind), 15.0, color));
                    });
                    if self.menu.known.is_some_and(|known| note.id > known) {
                        p.spawn(dot(self.look.accent(), 10.0));
                    }
                });
            }
        });
        self.main(p, T::NewsGo, Act::Go(Page::Home), true);
    }

    fn solo(&self, p: &mut ChildSpawnerCommands) {
        self.head(p, T::Solo, Page::Home);
        self.look.scroll(p, (9.0, self.at), Body, |p| {
            self.island(p, true);
            self.opponents(p);
            self.rules(p, true);
        });
        self.main(p, T::Launch, Act::Launch, self.isle.ready().is_some());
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
        self.main(p, T::Create, Act::Create, true);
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
        self.look.scroll(p, (9.0, self.at), Body, |p| {
            self.label(p, T::Code);
            p.spawn(Node { flex_shrink: 0.0, ..row(14.0) }).with_children(|p| {
                p.spawn(self.look.title(&room.code, 44.0));
                self.small(p, Icon::Copy, Act::CopyCode);
                p.spawn(self.look.text(self.t(T::CodeHint), 16.0, SOFT));
            });
            self.label(p, T::Players);
            // Deux par ligne.
            p.spawn(Node { flex_wrap: FlexWrap::Wrap, row_gap: px(8), flex_shrink: 0.0, ..row(8.0) }).with_children(|p| {
                for k in 0..usize::from(room.setup.size.max_players()) {
                    self.seat(p, k);
                }
            });
            self.island(p, self.session.host());
            self.rules(p, self.session.host());
        });
        if !self.session.host() {
            p.spawn(self.look.text(self.t(T::WaitingHost), 19.0, INK));
        } else if room.seats.len() < 2 {
            p.spawn(self.look.text(self.t(T::WaitingPlayers), 19.0, INK));
        } else {
            self.main(p, T::Launch, Act::Start, true);
        }
    }

    /// Une place du salon, prise ou libre.
    fn seat(&self, p: &mut ChildSpawnerCommands, k: usize) {
        let Some(room) = &self.session.room else { return };
        let seat = room.seats.get(k);
        let node = Node {
            width: percent(48.5),
            height: px(44),
            padding: UiRect::axes(px(14), px(0)),
            border_radius: BorderRadius::all(px(10)),
            overflow: Overflow::clip(),
            ..row(11.0)
        };
        let face = BackgroundColor(Color::WHITE.with_alpha(if seat.is_some() { 0.08 } else { 0.03 }));
        p.spawn((node, face)).with_children(|p| match seat {
            Some(seat) => {
                p.spawn(dot(TEAMS[k], 14.0));
                p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), overflow: Overflow::clip(), ..default() }).with_children(|p| {
                    p.spawn(self.look.strong(&seat.name, 19.0, INK)).insert(TextLayout::new(Justify::Left, LineBreak::NoWrap));
                });
                if k == usize::from(room.you) {
                    p.spawn(self.look.text(self.t(T::You), 15.0, self.look.accent()));
                } else if k == 0 {
                    p.spawn(self.look.text(self.t(T::Host), 15.0, SOFT));
                }
            }
            None => {
                p.spawn(self.look.icon(Icon::Plus, 14.0, SOFT));
                p.spawn(self.look.text(self.t(T::Free), 17.0, SOFT));
            }
        });
    }
}

fn borrow(all: &[(String, bool, Act)]) -> Vec<(&str, bool, Act)> {
    all.iter().map(|(text, on, act)| (text.as_str(), *on, *act)).collect()
}

#[allow(clippy::too_many_arguments)]
fn draw(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (look, studio, shelf): (Res<Look>, Res<Studio>, Res<Shelf>),
    mut menu: ResMut<Menu>,
    settings: Res<Settings>,
    session: Res<Session>,
    isle: Res<Isle>,
    (fresh, reel): (Res<Fresher>, Res<Reel>),
    mut focus: ResMut<Focus>,
    (old, bodies): (Query<Entity, With<Screen>>, Query<&ScrollPosition, With<Body>>),
    (mut last, mut was): (Local<String>, Local<Option<(Page, bool, usize)>>),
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
            "{shown:?}{:?}{}{:?}{:?}{:?}{}{update:?}{:?}",
            session.room,
            session.said.len(),
            session.status,
            session.error,
            isle.wanted,
            isle.ready().is_some(),
            (&shelf.all, menu.sure, menu.note)
        )
    };
    if now == *last {
        return;
    }
    *last = now;
    for e in &old {
        commands.entity(e).despawn();
    }
    // Une autre page arrive en glissant ; la même, refaite, ne bouge pas.
    let here = (!last.is_empty()).then_some((menu.page, session.room.is_some(), menu.note));
    let before = std::mem::replace(&mut *was, here);
    let turned = before.map(|b| (b.0, b.1)) != here.map(|h| (h.0, h.1));
    if turned {
        focus.forget(0);
    }
    if session.play.is_some() {
        return;
    }
    let (look, lang) = (&*look, settings.lang);
    let at = bodies.iter().next().filter(|_| !turned).map_or(0.0, |at| at.y);
    let d = Draw {
        look,
        studio: &studio,
        shelf: &shelf,
        lang,
        menu: &menu,
        session: &session,
        isle: &isle,
        settings: &settings,
        copied,
        at,
    };
    let night = |a: f32| rgb(NIGHT).with_alpha(a);
    let screen = Node {
        width: percent(100),
        // Et non cent pour cent : une page trop haute agrandirait l'écran au lieu de défiler.
        height: vh(100),
        padding: UiRect::axes(px(88), px(48)),
        justify_content: JustifyContent::SpaceBetween,
        ..column(22.0)
    };
    let shade = LinearGradient::to_right(vec![
        ColorStop::new(night(0.86), percent(0)),
        ColorStop::new(night(0.6), percent(32)),
        ColorStop::new(night(0.0), percent(62)),
    ]);
    commands.spawn((Screen, Modal(0), screen, BackgroundGradient(vec![shade.into()]), Pickable::IGNORE)).with_children(|p| {
        p.spawn(column(0.0)).with_children(|p| {
            p.spawn(row(20.0)).with_children(|p| {
                p.spawn(studio.token(Token::Eon, 104.0));
                p.spawn((look.title("HEXAEON", 82.0), LetterSpacing::Px(5.0)));
            });
            if menu.page == Page::Home {
                p.spawn(look.text(lang.get(T::Tagline), 23.0, SOFT));
            }
        });
        let mut page = p.spawn(Node { width: px(620), min_height: px(0), ..column(12.0) });
        if turned {
            page.insert(Rise::from(-34.0, 0.0));
        }
        page.with_children(|p| {
            if let Some(error) = session.error {
                let node = Node { padding: UiRect::axes(px(16), px(10)), border_radius: BorderRadius::all(px(10)), ..default() };
                p.spawn((node, BackgroundColor(rgb(BAD).with_alpha(0.16)))).with_children(|p| {
                    p.spawn(look.strong(lang.get(error), 18.0, BAD));
                });
            }
            match menu.page {
                Page::Home => d.home(p),
                Page::Saves => d.saves(p),
                Page::Solo => d.solo(p),
                Page::Multi if session.room.is_some() => d.lobby(p),
                Page::Multi => d.multi(p),
                Page::News => d.news(p),
            }
        });
        if menu.page == Page::News {
            news::screen(p, (look, &studio, lang), (&NOTES[menu.note], &reel), before != here);
        }
        if session.room.is_some() {
            let draft = (menu.field == Some(Field::Talk)).then_some(menu.draft.as_str());
            talk::panel(p, (look, lang), &session.said, Act::Edit(Field::Talk), draft);
        }
        p.spawn(Node { min_height: px(40), ..row(18.0) }).with_children(|p| {
            p.spawn(look.text(VERSION, 15.0, SOFT));
            if menu.page == Page::Home {
                let node = Node { padding: UiRect::axes(px(16), px(9)), column_gap: px(10), ..default() };
                p.spawn(look.button(node, look.quiet(), Act::Go(Page::News))).with_children(|p| {
                    p.spawn(look.strong(lang.get(T::News), 17.0, INK));
                });
            }
            update_chip(p, look, lang, &update);
        });
    });
}

/// Après une mise à jour, le jeu s'ouvre sur ce qu'elle apporte.
fn welcome(mut menu: ResMut<Menu>, mut settings: ResMut<Settings>) {
    menu.known = news::due(&mut settings);
    if menu.known.is_some() {
        menu.page = Page::News;
    }
}

/// Derrière les réglages, on ne garde que l'île.
fn hide(options: Res<Options>, mut screens: Query<&mut Visibility, With<Screen>>) {
    for mut seen in &mut screens {
        seen.set_if_neq(if options.0 { Visibility::Hidden } else { Visibility::Inherited });
    }
}

pub struct MenuPlugin;

impl Plugin for MenuPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Menu>().add_observer(act).add_observer(refresh).add_systems(Startup, welcome).add_systems(
            Update,
            // Échap qui ferme les réglages ne doit pas aussi faire changer de page.
            (typing.before(Listened), renew, enrol, draw, hide).chain().before(Steered),
        );
    }
}
