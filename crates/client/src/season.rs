//! La saison à l'écran : la petite roue de l'année, ce qui s'annonce, et ce qui manque pour passer l'hiver.

use std::f32::consts::TAU;

use bevy::prelude::*;
use sim::season::{FAIR, LOGS, NEEDS, NOTICE, Year};
use sim::{Good, Stock, TICK_MS, Twist};

use crate::about::Sign;
use crate::game::{Play, Session};
use crate::herald::Herald;
use crate::hud::WARN;
use crate::look::studio::{Studio, Token};
use crate::palette::rgb;
use crate::settings::Settings;
use crate::sound::{Noise, Sound};
use crate::text::{Lang, T, clock};
use crate::ui::*;

/// Le vert du printemps, l'or de l'été, la rouille de l'automne, le bleu de l'hiver.
const COLORS: [u32; 4] = [0x9bd06a, 0xf2cf5e, 0xe8944a, 0xa9d3f5];
/// Ce que l'hiver arrête s'écrit dans sa couleur.
pub const COLD: u32 = COLORS[3];
const WHEEL: f32 = 34.0;

/// L'aiguille, qui avance avec l'année.
#[derive(Component)]
struct Dial;

/// Ce qui s'écrit à côté.
#[derive(Component, Clone, Copy, PartialEq)]
enum Word {
    Season,
    Left,
}

fn seconds(ticks: u32) -> u32 {
    (ticks * TICK_MS as u32).div_ceil(1000)
}

/// La roue de l'année, le nom de la saison, et le temps qu'il reste avant l'hiver ou le printemps.
pub fn wheel(p: &mut ChildSpawnerCommands, look: &Look, year: Year) {
    // Quatre arcs, chacun de la longueur de sa saison.
    let ends = [FAIR / 3, FAIR * 2 / 3, FAIR, year.long].map(|end| end as f32 / year.long as f32 * TAU);
    let mut stops = Vec::new();
    for (k, (end, color)) in ends.into_iter().zip(COLORS).enumerate() {
        let from = if k == 0 { 0.0 } else { ends[k - 1] };
        stops.extend([from, end].map(|angle| AngularColorStop::new(rgb(color), angle)));
    }
    let disc = Node { width: px(WHEEL), height: px(WHEEL), border_radius: BorderRadius::MAX, flex_shrink: 0.0, ..default() };
    let ring = BackgroundGradient::from(ConicGradient::new(UiPosition::CENTER, stops));
    p.spawn((disc, ring, Pickable::IGNORE)).with_children(|p| {
        let inside = |gap: f32| Node {
            position_type: PositionType::Absolute,
            left: px(gap),
            right: px(gap),
            top: px(gap),
            bottom: px(gap),
            border_radius: BorderRadius::MAX,
            justify_content: JustifyContent::Center,
            ..default()
        };
        p.spawn((inside(5.0), BackgroundColor(rgb(NIGHT).with_alpha(0.82)), Pickable::IGNORE));
        // L'aiguille tourne avec le carré qui la porte.
        p.spawn((Dial, inside(-1.0), UiTransform::IDENTITY, Pickable::IGNORE)).with_children(|p| {
            let hand = Node { width: px(4), height: px(16), border_radius: BorderRadius::MAX, ..default() };
            p.spawn((hand, BackgroundColor(rgb(INK)), Pickable::IGNORE));
        });
    });
    p.spawn((Node { align_items: AlignItems::Baseline, ..row(8.0) }, Pickable::IGNORE)).with_children(|p| {
        p.spawn((Word::Season, look.strong("", 17.0, INK)));
        p.spawn((Word::Left, look.text("", 15.0, SOFT)));
    });
}

fn turn(
    session: Res<Session>,
    settings: Res<Settings>,
    mut hands: Query<&mut UiTransform, With<Dial>>,
    mut words: Query<(&Word, &mut Text, &mut TextColor)>,
) {
    let Some(play) = &session.play else { return };
    let (year, lang) = (play.world.year(), settings.lang);
    let to = UiTransform::from_rotation(Rot2::turn_fraction(year.day as f32 / year.long as f32));
    hands.iter_mut().for_each(|mut at| _ = at.set_if_neq(to));
    let near = year.cold() && !year.winter() && year.left <= NOTICE;
    for (what, mut text, mut ink) in &mut words {
        let (new, color) = if *what == Word::Season {
            let name = [T::Spring, T::Summer, T::Autumn, T::Winter][year.season as usize];
            (lang.get(name).to_string(), COLORS[year.season as usize])
        } else {
            let next = if year.winter() { T::SpringIn } else { T::WinterIn };
            let text = if year.cold() { lang.with(next, clock(seconds(year.left))) } else { String::new() };
            (text, if near { WARN } else { SOFT })
        };
        if text.0 != new {
            text.0 = new;
        }
        ink.set_if_neq(TextColor(rgb(color)));
    }
}

/// Ce que l'on gagne en une minute, une fois tout le monde nourri ou chauffé. Rien pour ce que l'on ne consomme pas.
pub fn net(play: &Play, good: Good) -> Option<i32> {
    let world = &play.world;
    let used = world.rules.plays(Twist::Hunger) && (good == Good::Food || good == Good::Wood && world.winter());
    used.then(|| world.gains(play.me, good) - world.needs(play.me, good))
}

/// La couleur d'une réserve : rouge quand il n'y a plus rien, orange quand elle ne tiendra pas une minute.
pub fn alarm(play: &Play, good: Good) -> u32 {
    let stock = play.world.stock[usize::from(play.me)][good as usize];
    match net(play, good) {
        _ if play.world.lacks(play.me, good) => BAD,
        Some(net) if net < 0 && stock + net < 0 => WARN,
        _ => INK,
    }
}

/// Un nombre par minute, avec son signe.
pub fn rate(n: i32, lang: Lang) -> String {
    let sign = match n {
        0 => "",
        n if n > 0 => "+",
        _ => "−",
    };
    lang.with(T::PerMinute, format!("{sign}{}", n.abs()))
}

/// Ce qu'il faut avoir de côté pour passer un hiver, au village tel qu'il est. Là où l'on récolte toute l'année, pas de
/// vivres à prévoir.
pub fn reserves(play: &Play) -> Stock {
    let world = &play.world;
    let served = |good: Good, ticks: u32| (ticks / world.meal(play.me, good)) as i32;
    let eaters = world.eaters(play.me);
    let mut all = Stock::default();
    all[Good::Food as usize] = eaters * served(Good::Food, world.sleep(play.me, play.home()));
    all[Good::Wood as usize] = world.fires(play.me) * LOGS * served(Good::Wood, world.year().long - FAIR);
    all
}

/// Ce que l'on a déjà annoncé.
#[derive(Default, Clone, PartialEq)]
struct Told {
    game: u32,
    near: bool,
    winter: bool,
    lacks: [bool; 2],
}

fn announce(session: Res<Session>, settings: Res<Settings>, mut herald: ResMut<Herald>, mut sound: Sound, mut told: Local<Told>) {
    let Some(play) = &session.play else {
        *told = default();
        return;
    };
    let (world, me, lang) = (&play.world, play.me, settings.lang);
    let year = world.year();
    let now = Told {
        game: session.games,
        near: year.cold() && !year.winter() && year.left <= NOTICE,
        winter: year.winter(),
        lacks: NEEDS.map(|good| world.lacks(me, good)),
    };
    if now == *told {
        return;
    }
    let was = std::mem::replace(&mut *told, now.clone());
    // Une partie que l'on reprend ne raconte pas ce qui est déjà passé.
    if was.game != now.game || !play.lives() {
        return;
    }
    if now.near && !was.near {
        let (text, color) =
            if play.home().warm() && world.deep() == 0 { (T::WinterNearWarm, INK) } else { (T::WinterNear, WARN) };
        herald.say(Token::Long, lang.with(text, seconds(year.left)), color, None);
        sound.play(Noise::Season);
    }
    if was.winter && !now.winter {
        herald.say(Token::Spring, lang.get(T::SpringHere).into(), GOOD, None);
        sound.play(Noise::Season);
    }
    for (k, good) in NEEDS.into_iter().enumerate().filter(|(k, _)| now.lacks[*k] != was.lacks[*k]) {
        if now.lacks[k] {
            sound.play(Noise::Refused);
        } else {
            herald.say(Sign::Good(good), lang.get([T::Fed, T::Warmed][k]).into(), GOOD, None);
        }
    }
}

/// Le bandeau qui reste tant que l'on manque.
#[derive(Component)]
struct Plea;

fn plead(
    mut commands: Commands,
    (session, settings, look, studio): (Res<Session>, Res<Settings>, Res<Look>, Res<Studio>),
    old: Query<Entity, With<Plea>>,
    mut last: Local<Option<([bool; 2], Lang, usize)>>,
) {
    let lacks = session.play.as_ref().filter(|play| play.lives()).map(|play| NEEDS.map(|good| play.world.lacks(play.me, good)));
    let state = lacks.filter(|all| all.contains(&true)).map(|all| (all, settings.lang, look.age));
    if *last == state {
        return;
    }
    *last = state;
    old.iter().for_each(|e| commands.entity(e).despawn());
    let Some((lacks, lang, _)) = state else { return };
    let text = match lacks {
        [true, true] => T::HungryCold,
        [true, false] => T::Hungry,
        _ => T::Cold,
    };
    // Sous la barre des matières, et sans gêner ce que l'on vise.
    let band = Node {
        position_type: PositionType::Absolute,
        top: px(94),
        width: percent(100),
        justify_content: JustifyContent::Center,
        ..default()
    };
    commands.spawn((Plea, band, Pickable::IGNORE)).with_children(|p| {
        let node = Node { padding: UiRect::axes(px(18), px(7)), ..row(10.0) };
        p.spawn((look.theme().panel(node), Pickable::IGNORE)).with_children(|p| {
            for (good, _) in NEEDS.into_iter().zip(lacks).filter(|(_, short)| *short) {
                p.spawn(studio.good(good, 32.0));
            }
            p.spawn(look.strong(lang.get(text), 17.0, BAD));
        });
    });
}

/// L'hiver, là où il arrête tout.
pub fn frozen(play: &Play, good: Good) -> bool {
    good == Good::Food && play.world.winter()
}

pub struct SeasonPlugin;

impl Plugin for SeasonPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, (turn, announce, plead).after(crate::hand::Hand).before(Steered));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_rate_shows_its_sign() {
        assert_eq!([12, 0, -7].map(|n| rate(n, Lang::Fr)), ["+12/min", "0/min", "−7/min"]);
        assert_eq!((seconds(900), seconds(901), seconds(0)), (45, 46, 0));
    }
}
