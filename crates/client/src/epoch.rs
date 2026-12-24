//! Les époques à l'écran : l'habit de l'interface, la frise que l'on ouvre depuis le panneau du haut, et l'annonce d'un
//! nouvel âge.

use bevy::prelude::*;
use bevy::ui_widgets::Activate;
use sim::ages::{self, AGES};
use sim::{Building, Event, Good, Make, Wait};

use crate::about;
use crate::game::{Play, Ran, Session};
use crate::hand::Do;
use crate::hud::{Live, Paused, WARN, gauge, known, price};
use crate::icons::Icon;
use crate::look::studio::{Shot, Studio};
use crate::palette::rgb;
use crate::settings::Settings;
use crate::text::{Lang, T};
use crate::ui::*;

/// Combien de temps reste l'annonce d'un nouvel âge.
const STAY: f32 = 7.0;
const CARD: f32 = 180.0;

/// Les bâtiments montrés sous chaque foyer, pour voir de quoi l'époque a l'air.
const TOWN: [Make; 8] =
    [Make::Hut, Make::Field, Make::Workshop, Make::Smelter, Make::Barracks, Make::Tower, Make::Market, Make::Lore];

/// La frise est ouverte.
#[derive(Resource, Default)]
pub struct Frieze(pub bool);

/// Le bouton qui l'ouvre ou la ferme.
#[derive(Component)]
pub struct Unroll;

#[derive(Component)]
struct Panel;

#[derive(Component)]
struct Fanfare;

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

fn unroll(on: On<Activate>, all: Query<(), With<Unroll>>, mut frieze: ResMut<Frieze>) {
    if all.contains(on.entity) {
        frieze.0 = !frieze.0;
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
    if open.0 && session.play.as_ref().is_none_or(Play::over) {
        open.0 = false;
    }
    let lang = settings.lang;
    let mine = session.play.as_ref().filter(|_| open.0 && !paused.0).and_then(|play| Some((play, hearth(play)?)));
    let state = mine.map(|(play, b)| {
        let have = play.world.stock[usize::from(play.me)];
        let short = play.world.next_age(b).map(|to| b.ascent(to)).map(|cost| [0, 1, 2, 3, 4, 5, 6, 7].map(|g| have[g] < cost[g]));
        format!(
            "{lang:?}{:?}{:?}{:?}{short:?}",
            (b.age, look.age, studio.prints),
            b.rise.map(|r| r.to),
            play.world.peers(play.me)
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
        top: px(104),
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
                p.spawn(look.button(node, look.quiet(), Unroll)).with_children(|p| {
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
        p.spawn(studio.photo(Shot::House(Make::Hearth, b.ground, age), usize::from(play.me), 128.0, light));
        p.spawn(look.title(lang.get(T::AGES[usize::from(age)]), 17.5));
        p.spawn(look.text(lang.get(about::make(Make::Hearth, b.ground, age).name), 14.5, SOFT));
        let node = Node { flex_wrap: FlexWrap::Wrap, justify_content: JustifyContent::Center, ..row(0.0) };
        p.spawn((node, Pickable::IGNORE)).with_children(|p| {
            for make in TOWN {
                p.spawn(studio.photo(Shot::House(make, b.ground, age), usize::from(play.me), 38.0, light));
            }
        });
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
    // Sans maison du savoir, c'est elle qu'il faut d'abord.
    let lost = matches!(wait, Some(Wait::Poor | Wait::Peers(..))) && !known(play, Good::Lore);
    if lost {
        let name = lang.get(about::make(Make::Lore, b.ground, b.age).name).to_lowercase();
        p.spawn(look.text(&lang.with(T::NeedsFirst, name), 14.0, WARN));
        return;
    }
    p.spawn(look.button(node, tone, Do::Ascend)).with_children(|p| {
        let text = lang.get(if wait.is_none() { T::Ascend } else { T::NotYet });
        p.spawn(look.strong(text, 14.5, if wait.is_none() { NIGHT } else { SOFT }));
    });
}

/// Son foyer vient de changer d'époque : cela se fête.
fn announce(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (session, look, studio, settings, open): (Res<Session>, Res<Look>, Res<Studio>, Res<Settings>, Res<Frieze>),
    old: Query<Entity, With<Fanfare>>,
    (mut left, mut last): (Local<(u32, f32)>, Local<Option<(Lang, usize, u32)>>),
) {
    let play = session.play.as_ref();
    if left.0 != session.games {
        *left = (session.games, 0.0);
    }
    if play.is_some_and(|play| play.events.contains(&Event::Epoch(play.me))) {
        left.1 = STAY;
    }
    left.1 -= time.delta_secs().min(0.1);
    let play = play.filter(|play| left.1 > 0.0 && !play.over() && !open.0);
    let now = play.map(|_| (settings.lang, look.age, studio.prints));
    if *last == now {
        return;
    }
    let first = last.is_none();
    *last = now;
    old.iter().for_each(|e| commands.entity(e).despawn());
    let (Some((play, b)), lang) = (play.and_then(|play| Some((play, hearth(play)?))), settings.lang) else { return };
    let across = Node {
        position_type: PositionType::Absolute,
        top: percent(14),
        width: percent(100),
        justify_content: JustifyContent::Center,
        ..default()
    };
    commands.spawn((Fanfare, across, Pickable::IGNORE)).with_children(|p| {
        let node = Node { padding: UiRect::new(px(20), px(36), px(12), px(14)), ..row(20.0) };
        let rise = Rise::from(0.0, if first { 30.0 } else { 0.0 });
        p.spawn((look.theme().panel(node), rise, Pickable::IGNORE)).with_children(|p| {
            let shot = Shot::House(Make::Hearth, b.ground, b.age);
            p.spawn((studio.photo(shot, usize::from(play.me), 132.0, 1.0), look.halo()));
            p.spawn((column(2.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn(look.strong(lang.get(T::NewAge), 18.0, look.accent()));
                p.spawn(look.title(lang.get(T::AGES[usize::from(b.age)]), 46.0));
                p.spawn(look.text(lang.get(T::NewAgeHint), 17.0, SOFT));
            });
        });
    });
}

pub struct EpochPlugin;

impl Plugin for EpochPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Frieze>()
            .add_observer(unroll)
            .add_systems(PreUpdate, dress.after(Ran))
            .add_systems(Update, (frieze, announce).before(Steered));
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
