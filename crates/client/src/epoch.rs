//! Les époques à l'écran : l'habit de l'interface, la frise que l'on ouvre depuis le panneau du haut, avec ce que chacune
//! apprend.

use bevy::picking::hover::Hovered;
use bevy::prelude::*;
use bevy::ui_widgets::Activate;
use sim::ages::{self, AGES};
use sim::lore::{EACH, WORKS};
use sim::{Building, Good, Lesson, Make, Wait};

use crate::about;
use crate::game::{Play, Ran, Session};
use crate::hand::Do;
use crate::hud::{Hint, Live, Paused, WARN, gauge, known, price};
use crate::icons::Icon;
use crate::look::studio::{Shot, Studio};
use crate::mind;
use crate::palette::rgb;
use crate::settings::Settings;
use crate::text::{Lang, T};
use crate::ui::*;

const CARD: f32 = 180.0;

/// Les bâtiments montrés sous chaque foyer, pour voir de quoi l'époque a l'air.
const TOWN: [Make; 8] =
    [Make::Hut, Make::Field, Make::Workshop, Make::Den, Make::Barracks, Make::Arsenal, Make::Market, Make::Lore];

/// Ce qui est déroulé.
#[derive(Resource, Default)]
pub struct Frieze {
    pub open: bool,
    /// On choisira sa tradition plus tard.
    pub later: bool,
    /// On a eu le temps de voir ce que l'on choisit.
    pub ready: bool,
}

/// Le bouton qui déroule la frise, ou les traditions à choisir. Un autre clic les replie.
#[derive(Component, Clone, Copy)]
pub enum Unroll {
    Ages,
    Creeds,
}

#[derive(Component)]
struct Panel;

pub fn hearth(play: &Play) -> Option<&Building> {
    play.world.buildings.iter().find(|b| b.owner == play.me && b.make == Make::Hearth)
}

/// L'interface prend l'habit de l'époque de son foyer. Au menu, celui de la pierre.
fn dress(session: Res<Session>, mut look: ResMut<Look>) {
    let age = match &session.play {
        Some(play) => hearth(play).map(|b| usize::from(b.age)),
        None => Some(0),
    };
    // Sans foyer, la partie est perdue : on garde l'habit que l'on avait.
    if let Some(age) = age {
        let was = look.age;
        look.bypass_change_detection().wear(age);
        if look.age != was {
            look.set_changed();
        }
    }
}

fn unroll(on: On<Activate>, all: Query<&Unroll>, mut frieze: ResMut<Frieze>) {
    match all.get(on.entity) {
        Ok(Unroll::Ages) => frieze.open = !frieze.open,
        // Depuis la frise, on y va ; sinon, on les replie ou on les rouvre.
        Ok(Unroll::Creeds) => (frieze.open, frieze.later) = (false, !frieze.open && !frieze.later),
        Err(_) => {}
    }
}

/// Des centièmes, dits comme un multiple : ×1,25.
fn times(n: i32, lang: Lang) -> String {
    let point = if lang == Lang::En { '.' } else { ',' };
    match (n / 100, n % 100) {
        (a, 0) => format!("×{a}"),
        (a, b) if b % 10 == 0 => format!("×{a}{point}{}", b / 10),
        (a, b) => format!("×{a}{point}{b:02}"),
    }
}

/// Les six époques côte à côte : ce que chacune apporte, où l'on en est, et ce qu'il faut pour la suivante.
#[allow(clippy::too_many_arguments)]
fn frieze(
    mut commands: Commands,
    (session, look, studio, settings, paused): (Res<Session>, Res<Look>, Res<Studio>, Res<Settings>, Res<Paused>),
    mut open: ResMut<Frieze>,
    old: Query<Entity, With<Panel>>,
    mut last: Local<Option<String>>,
) {
    if open.open && session.play.as_ref().is_none_or(Play::over) {
        open.open = false;
    }
    let lang = settings.lang;
    let mine = session.play.as_ref().filter(|_| open.open && !paused.0).and_then(|play| Some((play, hearth(play)?)));
    let state = mine.map(|(play, b)| {
        let have = play.world.stock[usize::from(play.me)];
        let short =
            play.world.next_age(b).map(|to| b.ascent(to)).map(|cost| Good::ALL.map(|g| have[g as usize] < cost[g as usize]));
        let mind = play.world.mind(play.me);
        let finds: Vec<String> = Lesson::all().map(|l| mind::hold(play, l, lang)).collect();
        format!(
            "{lang:?}{:?}{:?}{:?}{short:?}{finds:?}{:?}",
            (b.age, look.age, studio.prints),
            b.rise.map(|r| r.to),
            play.world.peers(play.me),
            (&mind.creeds, mind.offer.is_empty(), first(play, b))
        )
    });
    if *last == state {
        return;
    }
    let first = last.is_none();
    *last = state;
    old.iter().for_each(|e| commands.entity(e).despawn());
    let Some((play, b)) = mine else { return };
    let across = Node {
        position_type: PositionType::Absolute,
        top: px(96),
        width: percent(100),
        justify_content: JustifyContent::Center,
        ..default()
    };
    commands.spawn((Panel, across, GlobalZIndex(2), Pickable::IGNORE)).with_children(|p| {
        let node = Node { padding: UiRect::new(px(22), px(22), px(16), px(20)), ..column(12.0) };
        // On lit la frise, pas ce qui passe derrière.
        let back = look.theme().back();
        p.spawn((look.panel(node), back, Rise::from(0.0, if first { -18.0 } else { 0.0 }))).with_children(|p| {
            p.spawn((row(12.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn((Node { flex_grow: 1.0, flex_basis: px(0), ..column(1.0) }, Pickable::IGNORE)).with_children(|p| {
                    p.spawn(look.title(lang.get(T::Ages), 26.0));
                    p.spawn(look.text(lang.get(T::AgesHint), 15.5, SOFT));
                });
                let node = Node { width: px(40), height: px(40), ..default() };
                p.spawn(look.button(node, look.quiet(), Unroll::Ages)).with_children(|p| {
                    p.spawn(look.icon(Icon::Close, 17.0, INK));
                });
            });
            let line = Node { align_items: AlignItems::Stretch, ..row(10.0) };
            p.spawn((line, Pickable::IGNORE)).with_children(|p| {
                for age in 0..AGES as u8 {
                    card(p, (&look, &studio), lang, (play, b), age);
                }
            });
        });
    });
}

fn card(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, (play, b): (&Play, &Building), age: u8) {
    let (here, next) = (age == b.age, age == b.age + 1);
    let node = Node {
        width: px(CARD),
        padding: px(12).all(),
        border: px(if here { 2 } else { 1 }).all(),
        border_radius: look.theme().corners(0.6),
        align_items: AlignItems::Center,
        ..column(6.0)
    };
    let face = Color::WHITE.with_alpha(if here { 0.11 } else { 0.045 });
    let edge =
        if here || next { rgb(look.accent()).with_alpha(if here { 1.0 } else { 0.55 }) } else { Color::WHITE.with_alpha(0.08) };
    p.spawn((node, BackgroundColor(face), BorderColor::all(edge), Pickable::IGNORE)).with_children(|p| {
        let light = if age > b.age + 1 { 0.5 } else { 1.0 };
        p.spawn(studio.photo(Shot::House(Make::Hearth, b.ground, age), usize::from(play.me), 112.0, light));
        p.spawn(look.title(lang.get(T::AGES[usize::from(age)]), 17.5));
        p.spawn(look.text(lang.get(about::make(Make::Hearth, b.ground, age).name), 14.5, SOFT));
        let node = Node { flex_wrap: FlexWrap::Wrap, justify_content: JustifyContent::Center, ..row(0.0) };
        p.spawn((node, Pickable::IGNORE)).with_children(|p| {
            for make in TOWN.into_iter().filter(|make| make.since() <= age) {
                p.spawn(studio.photo(Shot::House(make, b.ground, age), usize::from(play.me), 38.0, light));
            }
        });
        staple(p, (look, studio), lang, (play, b), age);
        if age == Make::Wonder.since() {
            wonder(p, (look, studio), lang, (play, b), light);
        }
        finds(p, (look, studio), lang, play, age);
        // Ce qu'elle vaut, face à l'âge de pierre.
        let words = [T::Walls, T::Labor, T::Arms, T::Lodging];
        for (word, n) in words.into_iter().zip(ages::merits(age)).filter(|_| age > 0) {
            let line = Node { width: percent(100), justify_content: JustifyContent::SpaceBetween, ..row(4.0) };
            p.spawn((line, Pickable::IGNORE)).with_children(|p| {
                p.spawn(look.text(lang.get(word), 14.0, SOFT));
                p.spawn(look.strong(&times(n, lang), 14.5, INK));
            });
        }
        p.spawn((Node { flex_grow: 1.0, ..default() }, Pickable::IGNORE));
        tradition(p, (look, studio), lang, play, age);
        if here {
            p.spawn(look.strong(lang.get(T::AgeNow), 15.0, look.accent()));
        } else if age < b.age {
            p.spawn((row(6.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn(look.icon(Icon::Check, 15.0, GOOD));
                p.spawn(look.text(lang.get(T::AgeDone), 14.5, SOFT));
            });
        } else if next && b.rise.is_some() {
            p.spawn(look.text(lang.get(T::AgeRising), 14.5, SOFT));
            gauge(p, px(CARD - 40.0), 9.0, look.accent(), Live::Works);
        } else if next {
            passage(p, (look, studio), lang, (play, b), age);
        }
    });
}

/// La matière de cette époque, et d'où elle sort.
fn staple(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, (play, b): (&Play, &Building), age: u8) {
    let Some(good) = Good::staple(age) else { return };
    let light = if age > b.age + 1 { 0.5 } else { 1.0 };
    let plant = about::make(Make::Factory, b.ground, age);
    let hint = Hint { makes: Make::Factory.recipe(b.ground, age), ..Hint::new(plant.name, plant.hint) };
    p.spawn((row(5.0), Hovered::default(), hint)).with_children(|p| {
        p.spawn(studio.photo(Shot::House(Make::Factory, b.ground, age), usize::from(play.me), 40.0, light));
        p.spawn(look.icon(Icon::Next, 12.0, SOFT));
        p.spawn(studio.photo(Shot::Good(good), 0, 28.0, light));
        p.spawn(look.strong(lang.get(about::good(good)), 14.0, if light < 1.0 { SOFT } else { INK }));
    });
}

/// La Merveille que l'on pourra bâtir, et ce qu'elle promet.
fn wonder(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, (play, b): (&Play, &Building), light: f32) {
    let about = about::make(Make::Wonder, b.ground, Make::Wonder.since());
    let shot = Shot::House(Make::Wonder, b.ground, Make::Wonder.since());
    p.spawn((row(7.0), Hovered::default(), Hint::new(about.name, about.hint))).with_children(|p| {
        p.spawn(studio.photo(shot, usize::from(play.me), 60.0, light));
        p.spawn((Node { align_items: AlignItems::FlexStart, ..column(0.0) }, Pickable::IGNORE)).with_children(|p| {
            p.spawn(look.text(lang.get(T::Wonder), 13.0, SOFT));
            p.spawn(look.strong(lang.get(about.name), 14.0, if light < 1.0 { SOFT } else { look.accent() }));
        });
    });
}

/// Ce que l'on peut découvrir à cette époque : ce que l'on sait, ce que l'on étudie, ce que l'on pourrait étudier.
fn finds(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, play: &Play, age: u8) {
    let world = &play.world;
    let node = Node { flex_wrap: FlexWrap::Wrap, justify_content: JustifyContent::Center, row_gap: px(4), ..row(4.0) };
    p.spawn((node, Pickable::IGNORE)).with_children(|p| {
        for lesson in (0..EACH + WORKS).map(|k| Lesson::new(age, k)) {
            let known = world.mind(play.me).knows(lesson);
            let (under, hint) = (world.studied(play.me, lesson).is_some(), mind::hint(play, lesson, lang));
            let tone = look.choice(known || under);
            let tone = if hint.warn.is_empty() { tone } else { tone.still() };
            let light = match () {
                () if hint.warn.is_empty() => 1.0,
                () if age <= world.age(play.me) => 0.65,
                () => 0.5,
            };
            let node = Node { width: px(36), height: px(36), ..default() };
            p.spawn((look.button(node, tone, Do::Study(lesson)), hint)).with_children(|p| {
                p.spawn(studio.photo(Shot::Lesson(lesson), 0, 33.0, light));
                let corner = Node { position_type: PositionType::Absolute, right: px(2), bottom: px(2), ..default() };
                if known {
                    p.spawn((corner, Pickable::IGNORE)).with_children(|p| {
                        p.spawn(look.icon(Icon::Check, 14.0, GOOD));
                    });
                } else if under {
                    p.spawn((Node { left: px(4), right: px(4), ..corner }, Pickable::IGNORE)).with_children(|p| {
                        gauge(p, percent(100), 6.0, look.accent(), Live::Study(lesson));
                    });
                }
            });
        }
    });
}

/// Ce que notre peuple a gardé en entrant dans cette époque.
fn tradition(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, play: &Play, age: u8) {
    let mind = play.world.mind(play.me);
    let Some(passage) = usize::from(age).checked_sub(1) else { return };
    let node =
        Node { width: percent(100), padding: UiRect::axes(px(6), px(3)), justify_content: JustifyContent::Center, ..row(7.0) };
    if let Some(&creed) = mind.creeds.get(passage) {
        let name = mind::creed(creed);
        let hint = Hint { gives: mind::gives(play, &creed.gifts()), ..Hint::new(name, T::CreedOnce) };
        p.spawn((node, Hovered::default(), hint)).with_children(|p| {
            p.spawn(studio.photo(Shot::Creed(creed), 0, 42.0, 1.0));
            p.spawn(look.strong(lang.get(name), 14.5, look.accent()));
        });
    } else if passage == mind.creeds.len() && !mind.offer.is_empty() {
        p.spawn(look.button(node, look.choice(true), Unroll::Creeds)).with_children(|p| {
            p.spawn(studio.photo(Shot::Creed(mind.offer[0].0), 0, 34.0, 1.0));
            p.spawn(look.strong(lang.get(T::CreedWaits), 13.5, INK));
        });
    }
}

/// Le bâtiment qui manque pour réunir ce que demande l'époque suivante : la maison du savoir, puis la manufacture.
fn first(play: &Play, b: &Building) -> Option<Make> {
    let world = &play.world;
    let short = matches!(world.may_rise(b), Err(Wait::Poor | Wait::Peers(..)));
    let has = |make: Make| world.buildings.iter().any(|b| b.owner == play.me && b.make == make);
    let none = |good: Good| world.stock[usize::from(play.me)][good as usize] == 0;
    match () {
        () if !short => None,
        () if !known(play, Good::Lore) => Some(Make::Lore),
        () if !has(Make::Factory) && Good::staple(b.age).is_some_and(none) => Some(Make::Factory),
        () => None,
    }
}

/// Ce qu'il faut pour entrer dans l'époque suivante, et le bouton pour le faire.
fn passage(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, (play, b): (&Play, &Building), age: u8) {
    let world = &play.world;
    let (have, need) = world.peers(play.me);
    p.spawn(look.strong(lang.get(T::AgeNext), 14.5, look.accent()));
    price(p, (look, studio), &b.ascent(age), Some(&world.stock[usize::from(play.me)]), 14.0);
    let ink = if have >= need { GOOD } else { BAD };
    let line = Node { width: percent(100), justify_content: JustifyContent::SpaceBetween, ..row(4.0) };
    p.spawn((line, Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.text(lang.get(T::Buildings), 14.0, SOFT));
        p.spawn(look.strong(&format!("{}/{need}", have.min(need)), 14.5, ink));
    });
    let wait = world.may_rise(b).err();
    let tone = if wait.is_none() { look.main() } else { look.quiet().still() };
    let node = Node { width: percent(100), min_height: px(36), padding: UiRect::axes(px(6), px(5)), ..default() };
    if let Some(make) = first(play, b) {
        let name = lang.get(about::make(make, b.ground, b.age).name).to_lowercase();
        p.spawn(look.text(&lang.with(T::NeedsFirst, name), 14.0, WARN));
        return;
    }
    p.spawn(look.button(node, tone, Do::Ascend)).with_children(|p| {
        let text = lang.get(if wait.is_none() { T::Ascend } else { T::NotYet });
        p.spawn(look.strong(text, 14.5, if wait.is_none() { NIGHT } else { SOFT }));
    });
}

pub struct EpochPlugin;

impl Plugin for EpochPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Frieze>()
            .add_observer(unroll)
            .add_systems(PreUpdate, dress.after(Ran))
            .add_systems(Update, frieze.before(Steered));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_multiple_reads_well() {
        assert_eq!(
            [100, 125, 120, 350, 205].map(|n| times(n, Lang::Fr)),
            ["×1", "×1,25", "×1,2", "×3,5", "×2,05"].map(String::from)
        );
        assert_eq!(times(155, Lang::En), "×1.55");
    }
}
