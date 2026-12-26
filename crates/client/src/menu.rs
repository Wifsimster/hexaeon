//! Le menu : l'île tourne derrière, les choix sont à gauche. L'écran est refait dès que ce qu'il montre change.

use bevy::clipboard::Clipboard;
use bevy::input::ButtonState;
use bevy::input::keyboard::{Key, KeyboardInput};
use bevy::picking::hover::Hovered;
use bevy::prelude::*;
use bevy::text::LetterSpacing;
use bevy::ui_widgets::Activate;
use net::update::{Update as Fresh, Updates, browse, relaunch, update};
use net::{CODE_LEN, Door, Entry, NAME_MAX, ToHost, WORDS_MAX, clean_code};
use sim::mapgen::{SEED_MAX, clean_seed};
use sim::{Biome, Cuts, Fog, Good, Homes, Kind, Level, Make, MapSize, Rules, Setup, Side, Twist, Wealth};

use crate::game::{Isle, Session, Status, new_seed};
use crate::guide::school;
use crate::hud::{Hint, Tray, WARN};
use crate::icons::Icon;
use crate::look::studio::{Order, Shot, Studio, Token};
use crate::news::{self, NOTES, Reel, installed};
use crate::noel::Noel;
use crate::options::{Listened, Options};
use crate::palette::{TEAMS, rgb};
use crate::relics;
use crate::saves::{Shelf, now};
use crate::settings::{Settings, VERSION};
use crate::talk;
use crate::temper::{Isleland, christen, story};
use crate::text::{Lang, T, clock};
use crate::twists;
use crate::ui::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Page {
    #[default]
    Home,
    /// Les parties enregistrées.
    Saves,
    /// La table de la partie que l'on prépare, seul ou à plusieurs.
    Party,
    /// Le code d'un ami.
    Friend,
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
    pub page: Page,
    field: Option<Field>,
    /// Ce qui est en train d'être tapé.
    draft: String,
    code: String,
    /// Ce que l'on vient de copier, et quand.
    copied: Option<(Act, f32)>,
    /// La partie que l'on s'apprête à supprimer.
    sure: Option<usize>,
    /// La nouveauté que l'on regarde, et la dernière que l'on connaissait.
    note: usize,
    known: Option<u16>,
    /// On entre à l'école dès que son île est prête.
    learn: bool,
    /// Les réglages avancés sont ouverts, à la place de la table.
    fine: bool,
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
    /// Le choix suivant de cette règle.
    Turn(Rule),
    /// Ouvrir ou fermer les réglages avancés, couper ou remettre l'un d'eux, ou tous.
    Fine(bool),
    Cut(Twist),
    CutAll(Cuts),
    /// Un ordinateur de plus ; en retirer un, ou changer sa force. On les compte à partir de zéro.
    Add,
    Drop(u8),
    Harder(u8),
    /// Changer cette place de camp.
    Side(u8),
    Roll,
    Edit(Field),
    CopySeed,
    CopyCode,
    Launch,
    /// Ouvre la partie aux amis.
    Invite,
    Join,
    Start,
}

/// Ce qui se règle d'un clic, chacun dans sa tuile.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Rule {
    Homes,
    Wealth,
    Fog,
    Pop,
    Fast,
}

impl Rule {
    const ALL: [Self; 5] = [Self::Homes, Self::Wealth, Self::Fog, Self::Pop, Self::Fast];
}

/// Celui qui suit, en revenant au premier après le dernier.
fn next<V: Copy + PartialEq>(all: &[V], now: V) -> V {
    let k = all.iter().position(|v| *v == now).map_or(0, |k| k + 1);
    all[k % all.len()]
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

/// Autant de places que sur la plus grande île.
const SEATS: u8 = MapSize::Large.max_players();

/// Chaque difficulté, et ce qu'elle change chez l'adversaire.
const LEVELS: [(T, T); 3] =
    [(T::LevelEasy, T::LevelEasyHint), (T::LevelNormal, T::LevelNormalHint), (T::LevelHard, T::LevelHardHint)];

pub fn size_name(size: MapSize) -> T {
    [T::Small, T::Medium, T::Large][size as usize]
}

/// Combien de personnes sont à la table, et combien d'ordinateurs.
fn heads(session: &Session, settings: &Settings) -> (u8, u8) {
    match &session.room {
        Some(room) => (room.seats.len() as u8, room.setup.rules.bots),
        None => (1, settings.players.saturating_sub(1)),
    }
}

/// Prépare la partie d'après les réglages, sur cette île, avec tant d'ordinateurs. Dans un salon, c'est la table qui la
/// donne à tous, soi compris. L'île s'agrandit s'il le faut.
fn reshape(session: &Session, isle: &mut Isle, settings: &mut Settings, bots: u8, seed: String) {
    let players = (heads(session, settings).0 + bots).max(2);
    settings.size = settings.size.holding(players);
    let mut setup = settings.setup(seed);
    (setup.players, setup.rules.bots) = (players, bots);
    if session.room.is_some() {
        session.tell(ToHost::Setup(setup));
    } else {
        settings.players = bots + 1;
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
        (self.learn, self.fine) = (false, false);
        let last = shelf.last().map(|(_, a)| &a.setup);
        let known = last.is_some_and(|last| last.seed == isle.wanted.seed) || school().same_island(&isle.wanted);
        let setup = settings.setup(if known { new_seed() } else { isle.wanted.seed.clone() });
        isle.wanted = match (page, last) {
            (Page::Home | Page::Saves | Page::News, Some(last)) => last.clone(),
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
        Ok(()) => menu.copied = Some((act, time.elapsed_secs())),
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
            // On vient taper un code : le champ attend déjà.
            menu.edit((page == Page::Friend).then_some(Field::Code), &settings, &isle);
        }
        Act::Learn => (menu.learn, isle.wanted) = (true, school()),
        Act::Note(k) => menu.note = k,
        Act::Options => options.0 = true,
        Act::Quit => {
            exit.write(AppExit::Success);
        }
        Act::Fine(open) => menu.fine = open,
        Act::Size(_)
        | Act::Turn(_)
        | Act::Cut(_)
        | Act::CutAll(_)
        | Act::Add
        | Act::Drop(_)
        | Act::Harder(_)
        | Act::Side(_)
        | Act::Roll => {
            let (people, mut bots) = heads(&session, &settings);
            let settings = &mut *settings;
            let (levels, sides) = (&mut settings.levels.0, &mut settings.sides);
            match act {
                Act::Size(size) if size.max_players() < people + bots => return,
                Act::Size(size) => settings.size = size,
                Act::Turn(rule) => match rule {
                    Rule::Homes => settings.homes = next(&Homes::ALL, settings.homes),
                    Rule::Wealth => settings.wealth = next(&Wealth::ALL, settings.wealth),
                    Rule::Fog => settings.fog = next(&Fog::ALL, settings.fog),
                    Rule::Pop => settings.pop = next(&Rules::POPS, settings.pop),
                    Rule::Fast => settings.fast ^= true,
                },
                Act::Cut(twist) => settings.cuts.flip(twist),
                Act::CutAll(cuts) => settings.cuts = cuts,
                Act::Add if people + bots < SEATS => {
                    // Aussi fort que celui d'avant : c'est ce que l'on vient de choisir.
                    if bots > 0 {
                        levels[usize::from(bots)] = levels[usize::from(bots) - 1];
                    }
                    sides.bots[usize::from(bots)] = Side::Alone;
                    bots += 1;
                }
                Act::Drop(k) if k < bots => {
                    levels[usize::from(k)..].rotate_left(1);
                    sides.bots[usize::from(k)..].rotate_left(1);
                    bots -= 1;
                }
                Act::Harder(k) if k < bots => {
                    let level = &mut levels[usize::from(k)];
                    *level = next(&Level::ALL, *level);
                }
                Act::Side(k) if k > 0 && k < people + bots => {
                    let mut setup = isle.wanted.clone();
                    // Tous du même camp, il n'y aurait personne à battre : ce choix-là se saute.
                    loop {
                        let side = match k.checked_sub(people) {
                            Some(bot) => &mut sides.bots[usize::from(bot)],
                            None => &mut sides.people[usize::from(k)],
                        };
                        *side = next(&Side::ALL, *side);
                        setup.rules.sides = *sides;
                        if !setup.united() {
                            break;
                        }
                    }
                }
                _ => {}
            }
            let seed = if act == Act::Roll { new_seed() } else { isle.wanted.seed.clone() };
            reshape(&session, &mut isle, settings, bots, seed);
        }
        Act::Edit(field) => menu.edit(Some(field), &settings, &isle),
        Act::CopySeed => copy(&isle.wanted.seed),
        Act::CopyCode => {
            if let Some(room) = &session.room {
                copy(&room.code);
            }
        }
        Act::Launch => {
            if let Some(map) = isle.chosen().filter(|_| settings.players > 1) {
                (menu.page, menu.fine) = (Page::Home, false);
                session.solo(relics::bring(map));
            }
        }
        Act::Invite => session.enter(&player_name(&settings), Entry::Create(isle.wanted.clone())),
        Act::Join => {
            if menu.code.len() == CODE_LEN {
                session.enter(&player_name(&settings), Entry::Join(menu.code.clone()));
            }
        }
        Act::Start => session.tell(ToHost::Start),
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
            Key::Escape if menu.fine => menu.fine = false,
            Key::Escape if menu.page != Page::Home => {
                let back = if session.room.is_some() { menu.page } else { Page::Home };
                menu.go(back, (&mut session, &shelf), &mut isle, &settings);
            }
            // On reste au champ : la conversation continue.
            Key::Enter if menu.field == Some(Field::Talk) && !menu.draft.is_empty() => {
                session.tell(ToHost::Say(std::mem::take(&mut menu.draft)));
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
                        let bots = heads(&session, &settings).1;
                        reshape(&session, &mut isle, &mut settings, bots, draft.clone());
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
    copied: Option<Act>,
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
        if act == if self.novice() { Act::Learn } else { Act::Go(Page::Party) } && self.shelf.all.is_empty() {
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

    /// Un bouton à image, avec ce qu'il fait en un mot ; la bulle dit le reste.
    fn tool(&self, p: &mut ChildSpawnerCommands, shot: Shot, (text, hint): (T, T), act: Act) {
        let node = Node { width: px(172), height: px(52), column_gap: px(8), flex_shrink: 0.0, ..default() };
        p.spawn((self.look.button(node, self.look.quiet(), act), Hint::new(text, hint))).with_children(|p| {
            p.spawn(self.look.icon(Icon::Plus, 13.0, SOFT));
            p.spawn(self.studio.photo(shot, 0, 34.0, 1.0));
            p.spawn(self.look.strong(self.t(text), 16.0, INK)).insert(TextLayout::new(Justify::Left, LineBreak::NoWrap));
        });
    }

    /// Un petit bouton sans texte : sa bulle le dit.
    fn small_told(&self, p: &mut ChildSpawnerCommands, icon: (Icon, u32), (text, hint): (T, T), act: Act) {
        let node = Node { width: px(50), height: px(50), flex_shrink: 0.0, ..default() };
        p.spawn((self.look.button(node, self.look.quiet(), act), Hint::new(text, hint))).with_children(|p| {
            p.spawn(self.look.icon(icon.0, 21.0, icon.1));
        });
    }

    /// Copier, puis un instant la preuve que c'est fait.
    fn copy(&self, p: &mut ChildSpawnerCommands, texts: (T, T), act: Act) {
        let icon = if self.copied == Some(act) { (Icon::Check, GOOD) } else { (Icon::Copy, INK) };
        self.small_told(p, icon, texts, act);
    }

    /// Une place à la table. Il y en a toujours quatre, et rien ne bouge quand l'une se remplit.
    fn place(&self, p: &mut ChildSpawnerCommands, taken: bool, fill: impl FnOnce(&mut ChildSpawnerCommands)) {
        let node = Node {
            height: px(76),
            padding: UiRect::axes(px(12), px(6)),
            border: px(1).all(),
            border_radius: self.look.theme().corners(0.6),
            flex_shrink: 0.0,
            ..row(12.0)
        };
        let (face, edge) = if taken { (0.62, 0.0) } else { (0.3, 0.13) };
        let colors = (BackgroundColor(rgb(NIGHT).with_alpha(face)), BorderColor::all(Color::WHITE.with_alpha(edge)));
        p.spawn((node, colors)).with_children(fill);
    }

    /// Le foyer d'où part ce joueur, à sa couleur. Sa place est gardée pendant que l'île se dessine.
    fn hearth(&self, p: &mut ChildSpawnerCommands, k: u8) {
        let map = self.isle.ready().filter(|map| usize::from(k) < map.starts.len());
        p.spawn(Node { width: px(62), height: px(62), flex_shrink: 0.0, ..default() }).with_children(|p| {
            if let Some(map) = map {
                let home = Shot::House(Make::Hearth, map.home(usize::from(k)), 0);
                p.spawn(self.studio.photo(home, usize::from(k), 62.0, 1.0));
            }
        });
    }

    fn who(&self, p: &mut ChildSpawnerCommands, k: u8, name: &str, about: Option<(&str, u32)>) {
        p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), overflow: Overflow::clip(), ..column(1.0) }).with_children(|p| {
            p.spawn(row(9.0)).with_children(|p| {
                p.spawn(dot(TEAMS[usize::from(k)], 13.0));
                p.spawn(self.look.strong(name, 19.0, INK)).insert(TextLayout::new(Justify::Left, LineBreak::NoWrap));
            });
            if let Some((about, color)) = about {
                p.spawn(self.look.text(about, 15.0, color));
            }
        });
    }

    /// Sa place à la table.
    fn me(&self) -> u8 {
        self.session.room.as_ref().map_or(0, |room| room.you)
    }

    /// Le camp de cette place : le drapeau de celui qui le mène, et d'un clic le suivant. À deux, il n'y a pas à choisir.
    fn side(&self, p: &mut ChildSpawnerCommands, k: u8, open: bool) {
        let (setup, camps, me) = (&self.isle.wanted, self.isle.wanted.camps(), self.me());
        if camps.len() < 3 || usize::from(k) >= camps.len() {
            return;
        }
        let lead = camps[usize::from(k)];
        let word = match setup.side(k) {
            _ if k == me => None,
            _ if lead == camps[usize::from(me)] => Some(T::Ally),
            Side::Alone => Some(T::Lone),
            _ if setup.united() => Some(T::Lone),
            _ => Some(T::League),
        };
        let flag = |size: f32| self.studio.photo(Shot::Order(Order::Rally), usize::from(lead), size, 1.0);
        let node = Node { width: px(62), height: px(62), flex_shrink: 0.0, ..column(0.0) };
        let hint = Hint::new(T::Side, T::SideHint);
        let Some(word) = word else {
            let node = Node { justify_content: JustifyContent::Center, align_items: AlignItems::Center, ..node };
            p.spawn((node, Hovered::default(), hint)).with_child(flag(48.0));
            return;
        };
        let open = open && k > 0;
        let tone = if open { self.look.quiet() } else { self.look.quiet().still() };
        let mut chip = p.spawn((self.look.button(node, tone, Act::Side(k)), hint));
        if !open {
            chip.remove::<(Act, bevy::ui_widgets::Button)>();
        }
        chip.with_children(|p| {
            p.spawn(flag(38.0));
            let ink = if word == T::Ally { INK } else { SOFT };
            p.spawn(self.look.strong(self.t(word), 13.0, ink)).insert(TextLayout::new(Justify::Center, LineBreak::NoWrap));
        });
    }

    /// Qui joue : soi, ses amis, les ordinateurs, et ce que l'on peut faire de chaque place libre.
    fn table(&self, p: &mut ChildSpawnerCommands, open: bool) {
        let (people, bots) = heads(self.session, self.settings);
        let room = self.session.room.as_ref();
        for k in 0..SEATS {
            if k < people {
                self.place(p, true, |p| {
                    self.hearth(p, k);
                    let Some(room) = room else {
                        p.spawn(dot(TEAMS[0], 13.0));
                        self.field(p, Field::Name, &self.settings.name, self.t(T::DefaultName));
                        self.side(p, k, open);
                        return;
                    };
                    let about = match k {
                        _ if k == room.you => Some((self.t(T::You), self.look.accent())),
                        0 => Some((self.t(T::Host), SOFT)),
                        _ => None,
                    };
                    self.who(p, k, &room.seats[usize::from(k)].name, about);
                    self.side(p, k, open);
                });
            } else if k < people + bots {
                self.place(p, true, |p| self.rival(p, (k, k - people), open));
            } else {
                self.place(p, false, |p| self.vacant(p, k == people + bots, open));
            }
        }
    }

    /// Un ordinateur : sa force se lit au nombre d'épées, et change d'un clic.
    fn rival(&self, p: &mut ChildSpawnerCommands, (k, bot): (u8, u8), open: bool) {
        let level = self.isle.wanted.rules.levels.0[usize::from(bot)];
        let (name, hint) = LEVELS[level as usize];
        self.hearth(p, k);
        let camps = self.isle.wanted.camps();
        let ally = camps.get(usize::from(k)) == camps.get(usize::from(self.me()));
        self.who(p, k, &self.lang.with(T::Rival, k + 1), Some((self.t(if ally { T::AllyBotHint } else { hint }), SOFT)));
        self.side(p, k, open);
        let node = Node { width: px(188), height: px(52), column_gap: px(1), flex_shrink: 0.0, ..default() };
        let tone = if open { self.look.quiet() } else { self.look.quiet().still() };
        let mut chip = p.spawn((self.look.button(node, tone, Act::Harder(bot)), Hint::new(T::Level, hint)));
        if !open {
            chip.remove::<(Act, bevy::ui_widgets::Button)>();
        }
        chip.with_children(|p| {
            for l in Level::ALL {
                let light = if l as u8 <= level as u8 { 1.0 } else { 0.24 };
                p.spawn(self.studio.photo(Shot::Token(Token::Blade), usize::from(k), 28.0, light));
            }
            // Toujours la même largeur : les épées ne bougent pas quand le mot change.
            p.spawn(Node { width: px(74), margin: UiRect::left(px(6)), ..default() }).with_children(|p| {
                p.spawn(self.look.strong(self.t(name), 17.0, INK)).insert(TextLayout::new(Justify::Left, LineBreak::NoWrap));
            });
        });
        if open {
            self.small_told(p, (Icon::Close, SOFT), (T::Remove, T::RemoveHint), Act::Drop(bot));
        }
    }

    /// Une place libre. Au salon, la première montre le code à donner.
    fn vacant(&self, p: &mut ChildSpawnerCommands, first: bool, open: bool) {
        let bot = |p: &mut ChildSpawnerCommands| {
            self.tool(p, Shot::Token(Token::Solo), (T::AddBot, T::AddBotHint), Act::Add);
            // Là où va paraître de quoi le retirer, il n'y a rien : deux clics de suite n'ôtent pas ce que l'on ajoute.
            if self.session.room.is_some() {
                p.spawn(Node { width: px(50), flex_shrink: 0.0, ..default() });
            }
        };
        let blank = |p: &mut ChildSpawnerCommands, text: T| {
            p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), padding: UiRect::left(px(10)), ..row(12.0) }).with_children(|p| {
                p.spawn(self.look.text(self.t(text), 18.0, SOFT));
            });
        };
        // Un code ne se donne que s'il ouvre : l'hôte attend de le savoir.
        let (works, about) = match &self.session.door {
            _ if !self.session.host() => (true, T::CodeHint),
            None => (false, T::Opening),
            Some(Door::Shut) => (false, T::NoNetwork),
            Some(Door::Open { world, .. }) => (true, if *world { T::CodeHint } else { T::CodeNear }),
        };
        match &self.session.room {
            Some(room) if first => {
                if works {
                    let node = Node { flex_grow: 1.0, flex_basis: px(0), padding: UiRect::left(px(10)), ..row(14.0) };
                    p.spawn(node).with_children(|p| {
                        p.spawn(self.look.title(&room.code, 32.0));
                        self.copy(p, (T::Code, about), Act::CopyCode);
                        p.spawn(self.look.text(self.t(about), 15.0, SOFT));
                    });
                } else {
                    blank(p, about);
                }
                if open {
                    bot(p);
                }
            }
            Some(_) => {
                blank(p, T::Free);
                if open {
                    bot(p);
                }
            }
            None if self.session.status == Status::Connecting => blank(p, if first { T::Connecting } else { T::Free }),
            None => {
                blank(p, T::Free);
                bot(p);
                self.tool(p, Shot::Token(Token::Multi), (T::Invite, T::InviteHint), Act::Invite);
            }
        }
    }

    /// Cinq règles, une tuile chacune : une image, ce qui est retenu, et combien de choix il y a.
    fn rules(&self, p: &mut ChildSpawnerCommands, open: bool) {
        let rules = &self.isle.wanted.rules;
        let pop = rules.pop.to_string();
        p.spawn(Node { align_items: AlignItems::Stretch, flex_shrink: 0.0, ..row(8.0) }).with_children(|p| {
            for rule in Rule::ALL {
                let (shot, name, hint, value, at, count) = match rule {
                    Rule::Homes => {
                        let homes = self.isle.wanted.homes;
                        let value = self.t([T::HomesVaried, T::HomesSame][homes as usize]);
                        (Shot::House(Make::Hearth, Biome::Meadow, 0), T::Homes, T::HomesHint, value, homes as usize, 2)
                    }
                    Rule::Wealth => {
                        let value = self.t([T::WealthLow, T::WealthNormal, T::WealthHigh][rules.wealth as usize]);
                        (Shot::Good(Good::Food), T::Wealth, T::WealthHint, value, rules.wealth as usize, 3)
                    }
                    Rule::Fog => {
                        let value = self.t([T::FogFull, T::FogCharted, T::FogClear][rules.fog as usize]);
                        (Shot::Token(Token::Mist), T::Fog, T::FogHint, value, rules.fog as usize, 3)
                    }
                    Rule::Pop => {
                        let at = Rules::POPS.iter().position(|n| *n == rules.pop).unwrap_or(0);
                        (Shot::Folk(Kind::Settler), T::Pop, T::PopHint, pop.as_str(), at, 3)
                    }
                    Rule::Fast => {
                        let value = self.t(if rules.fast { T::FastOn } else { T::FastOff });
                        (Shot::Token(Token::Clock), T::Fast, T::FastHint, value, usize::from(rules.fast), 2)
                    }
                };
                let node = Node { flex_grow: 1.0, flex_basis: px(0), padding: UiRect::axes(px(4), px(9)), ..column(2.0) };
                let tone = if open { self.look.quiet() } else { self.look.quiet().still() };
                let mut tile = p.spawn((self.look.button(node, tone, Act::Turn(rule)), Hint::new(name, hint)));
                if !open {
                    tile.remove::<(Act, bevy::ui_widgets::Button)>();
                }
                tile.with_children(|p| {
                    p.spawn(self.look.text(self.t(name), 13.0, SOFT));
                    p.spawn(self.studio.photo(shot, 0, 46.0, 1.0));
                    p.spawn(self.look.strong(value, 15.0, INK)).insert(TextLayout::new(Justify::Center, LineBreak::NoWrap));
                    p.spawn(Node { height: px(9), ..row(5.0) }).with_children(|p| {
                        for k in (0..count).filter(|_| open) {
                            p.spawn(dot(if k == at { self.look.accent() } else { 0x6b6560 }, 6.0));
                        }
                    });
                });
            }
        });
    }

    fn portrait(&self, twist: Twist) -> Shot {
        twists::shot(twist, self.isle.ready().map(|map| map.temper))
    }

    /// La porte des réglages avancés : ce que l'on a coupé s'y voit déjà, éteint.
    fn more(&self, p: &mut ChildSpawnerCommands) {
        let node = Node {
            height: px(54),
            flex_shrink: 0.0,
            justify_content: JustifyContent::FlexStart,
            column_gap: px(6),
            padding: UiRect::axes(px(16), px(0)),
            ..default()
        };
        p.spawn(self.look.button(node, self.look.quiet(), Act::Fine(true))).with_children(|p| {
            p.spawn(self.look.strong(self.t(T::Twists), 16.0, INK)).insert(TextLayout::new(Justify::Left, LineBreak::NoWrap));
            p.spawn(Node { flex_grow: 1.0, ..default() });
            for twist in Twist::ALL {
                let light = if self.isle.wanted.rules.plays(twist) { 1.0 } else { 0.22 };
                p.spawn(self.studio.photo(self.portrait(twist), 0, 36.0, light));
            }
            p.spawn(Node { width: px(4), ..default() });
            p.spawn(self.look.icon(Icon::Next, 18.0, SOFT));
        });
    }

    /// Les réglages avancés : une ligne chacun, et toute la ligne se presse. Un invité les regarde sans y toucher.
    fn fine(&self, p: &mut ChildSpawnerCommands) {
        let (open, cuts) = (self.leads(), self.isle.wanted.rules.cuts);
        p.spawn(row(16.0)).with_children(|p| {
            self.small(p, Icon::Back, Act::Fine(false));
            p.spawn(self.look.title(self.t(T::Twists), 34.0));
            p.spawn(Node { flex_grow: 1.0, ..default() });
            if open {
                let (text, all) = if cuts.any() { (T::TwistsBack, Cuts::NONE) } else { (T::TwistsNone, Cuts::ALL) };
                let node = Node { width: px(150), height: px(44), flex_shrink: 0.0, ..default() };
                p.spawn(self.look.button(node, self.look.quiet(), Act::CutAll(all))).with_children(|p| {
                    p.spawn(self.look.strong(self.t(text), 16.0, INK))
                        .insert(TextLayout::new(Justify::Center, LineBreak::NoWrap));
                });
            }
        });
        p.spawn(self.look.text(self.t(T::TwistsHint), 16.0, SOFT));
        self.look.scroll(p, (6.0, self.at), Body, |p| {
            for twist in Twist::ALL {
                let ((name, hint), on) = (twists::words(twist), !cuts.has(twist));
                let node = Node {
                    min_height: px(58),
                    flex_shrink: 0.0,
                    justify_content: JustifyContent::FlexStart,
                    column_gap: px(14),
                    padding: UiRect::axes(px(12), px(3)),
                    ..default()
                };
                let tone = if open { self.look.quiet() } else { self.look.quiet().still() };
                let mut line = p.spawn(self.look.button(node, tone, Act::Cut(twist)));
                if !open {
                    line.remove::<(Act, bevy::ui_widgets::Button)>();
                }
                line.with_children(|p| {
                    let light = if on { 1.0 } else { 0.3 };
                    p.spawn(self.studio.photo(self.portrait(twist), 0, 50.0, light));
                    p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..column(1.0) }).with_children(|p| {
                        p.spawn(self.look.strong(self.t(name), 18.0, if on { INK } else { SOFT }));
                        p.spawn(self.look.text(self.t(hint), 14.0, SOFT));
                    });
                    self.look.lever(p, on);
                });
            }
        });
        self.start(p, open);
    }

    /// Tout ce qui touche à l'île, à côté d'elle : son nom, sa taille, ce que l'on y trouve, et de quoi en changer.
    fn island(&self, p: &mut ChildSpawnerCommands, turned: bool) {
        let open = self.leads();
        let wanted = &self.isle.wanted;
        let (people, bots) = heads(self.session, self.settings);
        let node = Node {
            position_type: PositionType::Absolute,
            top: px(48),
            right: px(88),
            width: px(430),
            padding: px(16).all(),
            border_radius: self.look.theme().corners(1.0),
            ..column(12.0)
        };
        let slide = Rise::from(if turned { 34.0 } else { 0.0 }, 0.0);
        p.spawn((node, BackgroundColor(rgb(NIGHT).with_alpha(0.8)), slide, Solid, Tray)).with_children(|p| {
            p.spawn(Node { justify_content: JustifyContent::SpaceBetween, min_height: px(50), ..row(10.0) }).with_children(|p| {
                p.spawn(self.look.title(&christen(&wanted.seed), 30.0));
                if open {
                    self.small_told(p, (Icon::Dice, INK), (T::Reroll, T::RerollHint), Act::Roll);
                }
            });
            p.spawn(Node { align_items: AlignItems::Stretch, ..row(8.0) }).with_children(|p| {
                for size in MapSize::ALL.into_iter().filter(|s| open || *s == wanted.size) {
                    let on = size == wanted.size;
                    let fits = size.max_players() >= people + bots;
                    let node = Node { flex_grow: 1.0, flex_basis: px(0), padding: px(8).all(), ..column(2.0) };
                    let tone = if open && fits { self.look.choice(on) } else { self.look.choice(on).still() };
                    let mut card =
                        p.spawn((self.look.button(node, tone, Act::Size(size)), Hint::new(size_name(size), T::SizeHint)));
                    if !open || !fits {
                        card.remove::<(Act, bevy::ui_widgets::Button)>();
                    }
                    card.with_children(|p| {
                        // La même île, de plus en plus grande.
                        let light = if on {
                            1.0
                        } else if fits {
                            0.7
                        } else {
                            0.3
                        };
                        p.spawn(Node { height: px(50), align_items: AlignItems::Center, ..default() }).with_children(|p| {
                            p.spawn(self.studio.photo(Shot::Token(Token::Calm), 0, 28.0 + 11.0 * size as u8 as f32, light));
                        });
                        p.spawn(self.look.strong(self.t(size_name(size)), 15.0, if fits { INK } else { SOFT }));
                    });
                }
            });
            let me = self.session.room.as_ref().map_or(0, |r| usize::from(r.you));
            let map = self.isle.ready().filter(|map| me < map.starts.len());
            story(p, self.look, self.studio, self.lang, map.map(|map| Isleland { map, rules: &wanted.rules, me }));
            p.spawn(row(8.0)).with_children(|p| {
                p.spawn(self.look.text(self.t(T::Seed), 15.0, SOFT));
                if open {
                    self.field(p, Field::Seed, &wanted.seed, "");
                } else {
                    p.spawn(Node { flex_grow: 1.0, ..default() }).with_children(|p| {
                        p.spawn(self.look.strong(&wanted.seed, 19.0, INK));
                    });
                }
                self.copy(p, (T::Seed, T::SeedHint), Act::CopySeed);
            });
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
        // On ne garde que des parties jouées seul : tous les autres sont des ordinateurs.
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
        self.wide(p, Shot::Token(Token::Solo), (T::Party, T::PartyHint), Act::Go(Page::Party));
        self.wide(p, Shot::Token(Token::Multi), (T::Friend, T::FriendHint), Act::Go(Page::Friend));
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
        let line = if self.menu.known.is_some() { T::NewsSince } else { T::NewsHere };
        p.spawn(self.look.text(&self.lang.with(line, installed(self.lang)), 18.0, SOFT));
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
                        p.spawn(row(10.0)).with_children(|p| {
                            p.spawn(self.look.text(self.t(kind), 15.0, color));
                            if let Some(release) = note.release(self.lang) {
                                p.spawn(self.look.text(&release, 15.0, SOFT));
                            }
                        });
                    });
                    if self.menu.known.is_some_and(|known| note.id > known) {
                        p.spawn(dot(self.look.accent(), 10.0));
                    }
                });
            }
        });
        self.main(p, T::NewsGo, Act::Go(Page::Home), true);
    }

    /// C'est soi qui prépare la partie : seul, ou chez soi au salon.
    fn leads(&self) -> bool {
        (self.session.room.is_none() || self.session.host()) && self.session.status != Status::Connecting
    }

    /// La partie que l'on prépare : la table, les règles, et l'on part. Seul ou à plusieurs, c'est la même page.
    fn party(&self, p: &mut ChildSpawnerCommands) {
        let open = self.leads();
        self.head(p, T::Party, if self.session.room.is_some() { self.menu.page } else { Page::Home });
        self.look.scroll(p, (8.0, self.at), Body, |p| {
            self.table(p, open);
            p.spawn(Node { height: px(4), flex_shrink: 0.0, ..default() });
            self.rules(p, open);
            self.more(p);
        });
        self.start(p, open);
    }

    /// Commencer, ou ce que l'on attend pour cela.
    fn start(&self, p: &mut ChildSpawnerCommands, open: bool) {
        let (people, bots) = heads(self.session, self.settings);
        if self.session.room.is_some() && !open {
            p.spawn(self.look.text(self.t(T::WaitingHost), 19.0, INK));
        } else if people + bots < 2 {
            self.main(p, T::NeedRival, Act::Add, false);
        } else if self.session.room.is_some() {
            self.main(p, T::Launch, Act::Start, true);
        } else {
            self.main(p, T::Launch, Act::Launch, open && self.isle.ready().is_some());
        }
    }

    fn friend(&self, p: &mut ChildSpawnerCommands) {
        self.head(p, T::Friend, Page::Home);
        if self.session.status == Status::Connecting {
            p.spawn(self.look.text(self.t(T::Connecting), 20.0, SOFT));
            return;
        }
        self.label(p, T::Code);
        p.spawn(row(10.0)).with_children(|p| self.field(p, Field::Code, &self.menu.code, "A2B3C4"));
        self.label(p, T::Name);
        p.spawn(row(0.0)).with_children(|p| self.field(p, Field::Name, &self.settings.name, self.t(T::DefaultName)));
        p.spawn(Node { height: px(4), ..default() });
        self.main(p, T::Join, Act::Join, self.menu.code.len() == CODE_LEN);
    }
}

#[allow(clippy::too_many_arguments)]
fn draw(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (look, studio, shelf): (Res<Look>, Res<Studio>, Res<Shelf>),
    mut menu: ResMut<Menu>,
    (settings, noel): (Res<Settings>, Res<Noel>),
    session: Res<Session>,
    isle: Res<Isle>,
    (fresh, reel): (Res<Fresher>, Res<Reel>),
    mut focus: ResMut<Focus>,
    (old, bodies): (Query<Entity, With<Screen>>, Query<&ScrollPosition, With<Body>>),
    (mut last, mut was): (Local<String>, Local<Option<(Page, bool, usize, bool)>>),
) {
    let copied = menu.copied.filter(|(_, t)| time.elapsed_secs() - t < 1.6).map(|(what, _)| what);
    if copied.is_none() && menu.copied.is_some() {
        menu.copied = None;
    }
    // Une erreur de connexion ramène là d'où l'on venait.
    let update = fresh.0.now();
    let now = if session.play.is_some() {
        String::new()
    } else {
        let shown = (menu.page, menu.field, &menu.draft, &menu.code, copied, settings.lang, &settings.name, noel.wish());
        format!(
            "{shown:?}{:?}{}{:?}{:?}{:?}{}{update:?}{:?}",
            session.room,
            session.said.len(),
            (session.status, &session.door),
            session.error,
            isle.wanted,
            isle.ready().is_some(),
            (&shelf.all, menu.sure, menu.note, menu.fine)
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
    let here = (!last.is_empty()).then_some((menu.page, session.room.is_some(), menu.note, menu.fine));
    let before = std::mem::replace(&mut *was, here);
    let aside = before.map(|b| (b.0, b.1)) == here.map(|h| (h.0, h.1));
    let turned = !aside || before.map(|b| b.3) != here.map(|h| h.3);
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
                p.spawn(studio.token(if noel.on { Token::Merry } else { Token::Eon }, 104.0));
                p.spawn((look.title("HEXAEON", 82.0), LetterSpacing::Px(5.0)));
            });
            if menu.page == Page::Home {
                p.spawn(row(10.0)).with_children(|p| {
                    if let Some(wish) = noel.wish() {
                        p.spawn(look.strong(lang.get(wish), 24.0, WARN));
                    }
                    p.spawn(look.text(lang.get(T::Tagline), 23.0, SOFT));
                });
            }
        });
        let mut page = p.spawn((Node { width: px(620), min_height: px(0), ..column(12.0) }, Tray));
        if turned {
            page.insert(Rise::from(-34.0, 0.0));
        }
        page.with_children(|p| {
            if let Some(error) = session.error {
                // Au-dessus de la page, qui ne descend pas pour autant.
                let node = Node {
                    position_type: PositionType::Absolute,
                    bottom: percent(100),
                    width: percent(100),
                    margin: UiRect::bottom(px(12)),
                    padding: UiRect::axes(px(16), px(10)),
                    border_radius: BorderRadius::all(px(10)),
                    ..default()
                };
                p.spawn((node, BackgroundColor(rgb(BAD).with_alpha(0.16)))).with_children(|p| {
                    p.spawn(look.strong(lang.get(error), 18.0, BAD));
                });
            }
            match menu.page {
                Page::Home => d.home(p),
                Page::Saves => d.saves(p),
                Page::Friend if session.room.is_none() => d.friend(p),
                Page::Party | Page::Friend if menu.fine => d.fine(p),
                Page::Party | Page::Friend => d.party(p),
                Page::News => d.news(p),
            }
        });
        if menu.page == Page::Party || session.room.is_some() {
            d.island(p, !aside);
        }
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
