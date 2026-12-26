//! Ce que le film montre par-dessus l'île : le titre, les légendes, le temps qui passe, et de quoi le garder ou le fermer.

use std::path::Path;

use bevy::prelude::*;
use bevy::ui_widgets::Activate;
use sim::{Biome, Make, TICK_MS};

use super::video::{self, Desk};
use super::{Film, LEAD, TITLE};
use crate::game::{Play, Session, live};
use crate::icons::Icon;
use crate::lack;
use crate::look::studio::{Order, Shot, Studio, Token};
use crate::marks::{self, Marks};
use crate::palette::{TEAMS, rgb};
use crate::record::What;
use crate::relief::smooth;
use crate::renown;
use crate::settings::Settings;
use crate::text::{Lang, T, clock};
use crate::ui::*;

/// Tout ce que le film montre lui-même.
#[derive(Component)]
struct Screen;

/// Le noir du début, le trait du temps passé, et l'heure de la partie.
#[derive(Component)]
struct Shade;
#[derive(Component)]
struct Gone;
#[derive(Component)]
struct Hour;

#[derive(Component, Clone, Copy, PartialEq, Eq, Debug)]
enum Act {
    Close,
    Again,
    Save,
    Open,
}

/// Le bouton qui lance le film, depuis le bilan.
#[derive(Component)]
pub struct Roll;

fn start(on: On<Activate>, buttons: Query<(), With<Roll>>, mut session: ResMut<Session>) {
    if buttons.contains(on.entity) {
        session.roll(false);
    }
}

fn act(on: On<Activate>, acts: Query<&Act>, mut session: ResMut<Session>, desk: Res<Desk>) {
    match acts.get(on.entity) {
        Ok(Act::Close) => session.cut_film(),
        Ok(Act::Again) => session.roll(false),
        Ok(Act::Save) => session.roll(true),
        Ok(Act::Open) => {
            if let Desk::Done(file) = &*desk {
                movie::show(file);
            }
        }
        Err(_) => {}
    }
}

fn keys(keys: Res<ButtonInput<KeyCode>>, mut session: ResMut<Session>) {
    if keys.just_pressed(KeyCode::Escape) {
        session.cut_film();
    }
}

/// Caché le temps du film, et ce que l'on en voyait avant.
#[derive(Component)]
struct Hidden(Visibility);

/// Le film prend tout l'écran : ce que le jeu affichait se cache, et se retrouve après.
fn clear(
    mut commands: Commands,
    session: Res<Session>,
    mut marks: ResMut<Marks>,
    mut shown: Query<(Entity, &mut Visibility), (With<Node>, Without<ChildOf>, Without<Screen>, Without<Hidden>)>,
    mut hidden: Query<(Entity, &mut Visibility, &Hidden), Without<Screen>>,
) {
    if session.film().is_some() {
        *marks = Marks::default();
        for (e, mut seen) in &mut shown {
            commands.entity(e).insert(Hidden(*seen));
            *seen = Visibility::Hidden;
        }
        for (_, mut seen, _) in &mut hidden {
            seen.set_if_neq(Visibility::Hidden);
        }
    } else {
        for (e, mut seen, was) in &mut hidden {
            *seen = was.0;
            commands.entity(e).remove::<Hidden>();
        }
    }
}

/// Ce que l'écran dit en ce moment.
#[derive(Clone, Copy, PartialEq, Debug)]
enum Card {
    /// Un mot avant d'enregistrer.
    Notice,
    /// Le nom de l'île, et ceux qui l'ont habitée.
    Title,
    Words(What),
    /// Comment cela a fini.
    End,
    Nothing,
}

impl Card {
    fn of(film: &Film) -> Self {
        match film.at {
            at if at < -TITLE => Self::Notice,
            at if at < 0.7 => Self::Title,
            at if at > film.plan.end + 3.4 => Self::End,
            at => film.plan.words(at).map_or(Self::Nothing, Self::Words),
        }
    }
}

fn draw(
    mut commands: Commands,
    (session, look, studio, settings, desk): (Res<Session>, Res<Look>, Res<Studio>, Res<Settings>, Res<Desk>),
    old: Query<Entity, With<Screen>>,
    mut last: Local<Option<String>>,
) {
    let on = session.play.as_ref().and_then(|play| Some((play, play.film.as_deref()?)));
    let lang = settings.lang;
    let state = on
        .map(|(_, film)| format!("{}{lang:?}{:?}{:?}{}", session.games, (look.age, studio.prints), Card::of(film), desk.told()));
    if *last == state {
        return;
    }
    *last = state;
    old.iter().for_each(|e| commands.entity(e).despawn());
    let Some((play, film)) = on else { return };
    let ui = Ui { look: &look, studio: &studio, lang, name: &settings.name, session: &session, play, film };
    let card = Card::of(film);
    commands.spawn((Screen, whole(), Modal(3), GlobalZIndex(20), Pickable::IGNORE)).with_children(|p| {
        p.spawn((Shade, whole(), BackgroundColor(shade(film.at)), Pickable::IGNORE));
        match card {
            Card::Notice => ui.notice(p),
            Card::Title => ui.title(p),
            Card::Words(what) => ui.words(p, what),
            Card::End => ui.end(p),
            Card::Nothing => {}
        }
        if !matches!(card, Card::Notice | Card::Title) {
            ui.line(p);
        }
        // La vidéo n'en garde rien : on n'y montre pas de quoi la faire.
        if !desk.busy() && !(film.saving && desk.told().is_empty()) {
            ui.buttons(p, &desk);
        }
    });
}

fn whole() -> Node {
    Node { position_type: PositionType::Absolute, width: percent(100), height: percent(100), ..default() }
}

/// Le noir s'ouvre sur le premier matin.
fn shade(at: f32) -> Color {
    rgb(NIGHT).with_alpha(1.0 - smooth(-0.3, 1.1, at))
}

fn seconds(tick: f32) -> u32 {
    (tick * TICK_MS as f32 / 1000.0) as u32
}

/// Son dossier et son nom : le reste du chemin n'apprend rien.
fn near(file: &Path) -> String {
    let names: Vec<_> = file.iter().rev().take(3).map(|n| n.to_string_lossy()).collect();
    names.into_iter().rev().collect::<Vec<_>>().join("\\")
}

struct Ui<'a> {
    look: &'a Look,
    studio: &'a Studio,
    lang: Lang,
    name: &'a str,
    session: &'a Session,
    play: &'a Play,
    film: &'a Film,
}

impl Ui<'_> {
    /// Un ami qui regarde la vidéo doit savoir qui est qui : on dit son nom, pas « toi ».
    fn who(&self, player: u8) -> String {
        if player == self.play.me && self.session.room.is_none() && !self.name.is_empty() {
            self.name.into()
        } else {
            self.session.name(player, self.lang)
        }
    }

    /// Au milieu de l'écran.
    fn middle(p: &mut ChildSpawnerCommands, fill: impl FnOnce(&mut ChildSpawnerCommands)) {
        let node = Node {
            justify_content: JustifyContent::Center,
            align_items: AlignItems::Center,
            flex_direction: FlexDirection::Column,
            row_gap: px(14),
            ..whole()
        };
        p.spawn((node, Pickable::IGNORE)).with_children(fill);
    }

    fn notice(&self, p: &mut ChildSpawnerCommands) {
        Self::middle(p, |p| {
            p.spawn(self.look.title(self.lang.get(T::FilmSaving), 34.0));
            p.spawn(self.look.text(self.lang.get(T::FilmSavingHint), 20.0, SOFT));
        });
    }

    fn title(&self, p: &mut ChildSpawnerCommands) {
        let setup = &self.play.world.map.setup;
        Self::middle(p, |p| {
            p.spawn(self.look.title(&setup.seed, 76.0));
            p.spawn((row(26.0), Pickable::IGNORE)).with_children(|p| {
                for player in 0..setup.players {
                    p.spawn((row(9.0), Pickable::IGNORE)).with_children(|p| {
                        p.spawn(dot(TEAMS[usize::from(player)], 13.0));
                        p.spawn(self.look.strong(&self.who(player), 22.0, INK));
                    });
                }
            });
        });
    }

    /// Une légende, avec le vrai modèle de ce dont elle parle.
    fn words(&self, p: &mut ChildSpawnerCommands, what: What) {
        let map = &self.play.world.map;
        let home = |p: u8| map.home(usize::from(p));
        let ((shot, team), title) = match what {
            What::Age(who, age) => {
                let shot = Shot::House(Make::Hearth, home(who), age);
                ((shot, usize::from(who)), self.lang.get(T::AGES[usize::from(age)]).to_string())
            }
            What::Battle(n) => ((Shot::Order(Order::Attack), usize::from(self.play.me)), self.lang.with(T::FilmBattle, n)),
            What::Fell(who) => ((Shot::Token(Token::Fallen), 0), self.lang.with(T::FilmFell, self.who(who))),
            What::Giant(_) => {
                let ground = self.play.world.giant.as_ref().map_or(Biome::Meadow, |g| g.ground);
                ((Shot::Giant(ground), 0), self.lang.get(T::FilmGiant).into())
            }
            What::Famed(hero) | What::Mourned(hero) => {
                let (text, shot) = match what {
                    What::Famed(_) => (T::LegendBorn, Shot::Legend(hero.fame, hero.kind, hero.ground)),
                    _ => (T::LegendGone, Shot::Statue(hero.fame)),
                };
                ((shot, usize::from(hero.owner)), self.lang.with(text, renown::name(hero.name)))
            }
            What::Wonder(who) | What::Crowned(who) => {
                let shot = Shot::House(Make::Wonder, home(who), Make::Wonder.since());
                ((shot, usize::from(who)), self.lang.with(T::FilmWonder, self.who(who)))
            }
        };
        let node = Node {
            position_type: PositionType::Absolute,
            left: px(48),
            bottom: px(78),
            padding: UiRect::new(px(14), px(26), px(6), px(6)),
            ..row(14.0)
        };
        p.spawn((self.look.panel(node), Rise::from(0.0, 18.0), Pickable::IGNORE)).with_children(|p| {
            p.spawn(self.studio.photo(shot, team, 76.0, 1.0));
            p.spawn(self.look.title(&title, 28.0));
        });
    }

    fn end(&self, p: &mut ChildSpawnerCommands) {
        let won = self.play.world.won(self.play.me) == Some(true);
        let node = Node {
            position_type: PositionType::Absolute,
            width: percent(100),
            bottom: px(96),
            align_items: AlignItems::Center,
            ..column(0.0)
        };
        p.spawn((node, Rise::from(0.0, 18.0), Pickable::IGNORE)).with_children(|p| {
            let node = Node { padding: UiRect::axes(px(44), px(14)), align_items: AlignItems::Center, ..column(2.0) };
            p.spawn((self.look.panel(node), Pickable::IGNORE)).with_children(|p| {
                p.spawn(self.look.title(self.lang.get(if won { T::Victory } else { T::Defeat }), 46.0));
                let long = clock(self.film.end().map_or(0, |(tick, _)| seconds(tick as f32)));
                let line = format!("{}  ·  {long}  ·  Hexaeon", self.play.world.map.setup.seed);
                p.spawn(self.look.strong(&line, 19.0, SOFT));
            });
        });
    }

    /// Le temps qui passe, avec un point pour chaque grand moment.
    fn line(&self, p: &mut ChildSpawnerCommands) {
        let node = Node { position_type: PositionType::Absolute, left: px(48), right: px(48), bottom: px(30), ..row(18.0) };
        let (plan, accent) = (&self.film.plan, rgb(self.look.accent()));
        p.spawn((node, Pickable::IGNORE)).with_children(|p| {
            let bar = Node { height: px(5), flex_grow: 1.0, border_radius: BorderRadius::MAX, ..default() };
            p.spawn((bar, BackgroundColor(rgb(NIGHT).with_alpha(0.6)), Pickable::IGNORE)).with_children(|p| {
                let full = Node { width: percent(0), height: percent(100), border_radius: BorderRadius::MAX, ..default() };
                p.spawn((Gone, full, BackgroundColor(accent), Pickable::IGNORE));
                for words in &plan.words {
                    let size = if matches!(words.what, What::Age(..)) { 9.0 } else { 13.0 };
                    let node = Node {
                        position_type: PositionType::Absolute,
                        left: percent((words.when + LEAD) / plan.end * 100.0),
                        top: px(2.5 - size / 2.0),
                        width: px(size),
                        height: px(size),
                        margin: UiRect::left(px(-size / 2.0)),
                        border_radius: BorderRadius::MAX,
                        ..default()
                    };
                    p.spawn((node, BackgroundColor(accent.mix(&Color::WHITE, 0.45)), Pickable::IGNORE));
                }
            });
            // Une largeur fixe : le trait ne bouge pas quand l'heure s'allonge.
            p.spawn((Node { width: px(64), ..default() }, Pickable::IGNORE)).with_children(|p| {
                p.spawn((Hour, self.look.strong("", 19.0, INK), TextShadow::default()));
            });
        });
    }

    fn buttons(&self, p: &mut ChildSpawnerCommands, desk: &Desk) {
        let node = Node {
            position_type: PositionType::Absolute,
            top: px(24),
            right: px(24),
            align_items: AlignItems::FlexEnd,
            ..column(8.0)
        };
        p.spawn((node, Pickable::IGNORE)).with_children(|p| {
            p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
                let mut button = |icon: Icon, text: T, act: Act, first: bool| {
                    let node = Node { height: px(44), padding: UiRect::axes(px(16), px(0)), column_gap: px(9), ..default() };
                    let (tone, ink) = if first { (self.look.main(), NIGHT) } else { (self.look.quiet(), INK) };
                    p.spawn(self.look.button(node, tone, act)).with_children(|p| {
                        p.spawn(self.look.icon(icon, 17.0, ink));
                        p.spawn(self.look.strong(self.lang.get(text), 17.0, ink));
                    });
                };
                if cfg!(windows) {
                    match desk {
                        Desk::Done(_) => button(Icon::Check, T::FilmOpen, Act::Open, true),
                        _ => button(Icon::Download, T::FilmSave, Act::Save, true),
                    }
                }
                button(Icon::Undo, T::FilmAgain, Act::Again, false);
                button(Icon::Close, T::FilmClose, Act::Close, false);
            });
            let (text, color) = match desk {
                Desk::Done(file) => (self.lang.with(T::FilmSaved, near(file)), GOOD),
                Desk::Failed => (self.lang.get(T::FilmFailed).into(), BAD),
                _ => return,
            };
            let node = Node { padding: UiRect::axes(px(14), px(6)), ..default() };
            p.spawn((self.look.panel(node), Pickable::IGNORE)).with_children(|p| {
                p.spawn(self.look.strong(&text, 16.0, color));
            });
        });
    }
}

/// Ce qui change à chaque image.
fn tell(
    session: Res<Session>,
    mut shades: Query<&mut BackgroundColor, With<Shade>>,
    mut gone: Query<&mut Node, With<Gone>>,
    mut hours: Query<&mut Text, With<Hour>>,
) {
    let Some(film) = session.film() else { return };
    for mut color in &mut shades {
        color.set_if_neq(BackgroundColor(shade(film.at)));
    }
    let part = percent((film.at / film.plan.end).clamp(0.0, 1.0) * 100.0);
    gone.iter_mut().for_each(|mut node| node.width = part);
    let last = film.end().map_or(f32::MAX, |(tick, _)| tick as f32);
    let now = clock(seconds(film.plan.tick(film.at).min(last)));
    hours.iter_mut().filter(|text| text.0 != now).for_each(|mut text| text.0.clone_from(&now));
}

pub struct FilmPlugin;

impl Plugin for FilmPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Desk>()
            .add_observer(start)
            .add_observer(act)
            .add_systems(Update, (keys.run_if(not(live)), video::shoot, draw, tell).chain().before(Steered))
            .add_systems(PostUpdate, clear.after(lack::float).before(marks::stamp));
    }
}
