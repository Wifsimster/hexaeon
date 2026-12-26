//! Les légendes, du côté de qui joue : leur nom, ce qu'elles ont fait, ce qu'elles y ont gagné, et ce que l'on en lit
//! au-dessus d'elles ou de leur statue. Les règles sont dans `sim::legend`.

use bevy::prelude::*;
use bevy::ui::UiSystems;
use sim::grid::HEX;
use sim::legend::{AIM, CHEER, EYES, NAMES, NEAR, SEEN, TOUGH};
use sim::{Fame, Kind, Legend, Statue, TICK_MS, Target, Unit};

use crate::eye::Lens;
use crate::game::{Isle, Play, Session};
use crate::hand::{Hand, Picked};
use crate::look::studio::Shot;
use crate::marks::{Ink, Marks};
use crate::palette::TEAMS;
use crate::relief::{Relief, place};
use crate::settings::Settings;
use crate::text::{Lang, T, clock};
use crate::ui::*;
use crate::units::seen;

/// Des noms courts, qui se disent dans les trois langues et vont à tout le monde.
const WORDS: [&str; NAMES] = [
    "Arkel", "Bako", "Corin", "Dagna", "Elvar", "Fenn", "Garo", "Hesta", "Idris", "Joren", "Kaya", "Lorn", "Maro", "Nessa",
    "Oryn", "Pell", "Quill", "Runa", "Soren", "Tamsin", "Ulric", "Varek", "Wynn", "Yara", "Zeph", "Aska", "Brann", "Ciro",
    "Dova", "Eskil", "Faro", "Gwen", "Halvar", "Isko", "Jarek", "Kelda", "Liva", "Milo", "Nour", "Olwen", "Perrin", "Rask",
    "Sivan", "Toren", "Ursa", "Vesna", "Yorik", "Zadig",
];
/// La hauteur de leur nom, au-dessus de qui marche, de qui monte et d'une statue.
const FOOT: f32 = 1.3;
const SADDLE: f32 = 2.1;
const STONE: f32 = 2.0;
/// À cette distance du socle, on vise la statue.
const TOUCH: f32 = 0.45;

pub fn name(word: u8) -> &'static str {
    WORDS[usize::from(word) % NAMES]
}

/// Son nom, et de qui elle est quand ce n'est pas des nôtres.
pub fn whose((session, play): (&Session, &Play), l: &Legend, lang: Lang) -> String {
    let name = name(l.name);
    if l.owner == play.me { name.into() } else { format!("{name} ({})", session.name(l.owner, lang)) }
}

/// Ce qui l'a rendue célèbre.
pub fn feat(fame: Fame) -> T {
    match fame {
        Fame::Battle => T::FeatBattle,
        Fame::Hunt => T::FeatHunt,
        Fame::Trail => T::FeatTrail,
    }
}

/// Ce qu'elle y a gagné.
pub fn gift(fame: Fame, lang: Lang) -> String {
    let own = match fame {
        Fame::Battle => lang.with(T::GiftCheer, CHEER),
        Fame::Hunt => lang.with(T::GiftAim, AIM),
        Fame::Trail => lang.with(T::GiftEyes, EYES),
    };
    format!("{} · {own}", lang.with(T::GiftTough, TOUGH - 100))
}

/// Son portrait ; tombée, c'est sa statue.
pub fn shot(l: &Legend) -> Shot {
    if l.lives() { Shot::Legend(l.fame, l.kind, l.ground) } else { Shot::Statue(l.fame) }
}

/// Par quoi ce soldat se rapproche d'un nom, et où il en est.
pub fn promise(play: &Play, u: &Unit, lang: Lang) -> Option<String> {
    let (fame, done, need) = play.world.promise(u).filter(|_| u.owner == play.me)?;
    Some(match fame {
        Fame::Battle => lang.with(T::PathBattle, format!("{done}/{need}")),
        Fame::Hunt => lang.with(T::PathHunt, format!("{done}/{need}")),
        Fame::Trail => lang.with(T::PathTrail, format!("{}/{SEEN}", done * SEEN / need.max(1))),
    })
}

/// La légende encore en vie qu'est cette unité.
pub fn living(play: &Play, id: u32) -> Option<&Legend> {
    play.world.legend(id).filter(|l| l.lives())
}

/// Les statues que l'on connaît.
pub fn statues(play: &Play) -> impl Iterator<Item = (usize, &Legend, Statue)> {
    let all = play.world.legends.iter().enumerate().filter_map(|(k, l)| Some((k, l, l.statue?)));
    all.filter(|(.., s)| play.knows(s.x, s.z))
}

/// La statue que vise ce rayon.
pub fn under(play: &Play, relief: &Relief, ray: Ray3d) -> Option<usize> {
    let gap = |at: Vec2| {
        let foot = relief.floor(at);
        let far = |k: i32| (vec3(at.x, foot + 0.3 * k as f32, at.y) - ray.origin).cross(*ray.direction).length();
        (1..6).map(far).fold(f32::MAX, f32::min)
    };
    let near = statues(play).map(|(k, _, s)| (gap(place(&play.world.map, s.x, s.z)), k));
    near.filter(|(gap, _)| *gap < TOUCH).min_by(|a, b| a.0.total_cmp(&b.0)).map(|(_, k)| k)
}

/// De quand à quand on a parlé d'elle de son vivant.
fn years(l: &Legend) -> String {
    let at = |tick: u32| clock((u64::from(tick) * TICK_MS / 1000) as u32);
    format!("{} – {}", at(l.since), at(l.fell.unwrap_or(l.since)))
}

/// Un nom au-dessus de quelqu'un, ou d'une statue : son rang parmi les légendes.
#[derive(Component)]
struct Plate(usize);

/// Où se lit le nom de cette légende, si la souris ou le choix le demande.
fn over(play: &Play, relief: &Relief, picked: &Picked, k: usize) -> Option<Vec3> {
    let l = &play.world.legends[k];
    if picked.stone == Some(k) {
        let at = l.statue.map(|s| place(&play.world.map, s.x, s.z))?;
        return Some(vec3(at.x, relief.floor(at) + STONE, at.y));
    }
    let on = Some(Target::Unit(l.id));
    let u = play.unit(l.id).filter(|_| l.lives() && (picked.over == on || picked.look == on || picked.units.contains(&l.id)))?;
    let at = seen(play, u);
    Some(vec3(at.x, relief.floor(at) + if u.kind == Kind::Rider { SADDLE } else { FOOT }, at.y))
}

fn plates(
    mut commands: Commands,
    (session, isle, picked): (Res<Session>, Res<Isle>, Res<Picked>),
    (look, ui): (Res<Look>, Res<UiScale>),
    settings: Res<Settings>,
    lens: Query<(&Camera, &Transform), With<Lens>>,
    mut old: Query<(Entity, &Plate, &mut UiTransform)>,
    mut worn: Local<Option<(usize, u32, Lang)>>,
) {
    let habit = Some((look.age, session.games, settings.lang));
    let stale = std::mem::replace(&mut *worn, habit) != habit;
    let sight = session.play.as_ref().zip(isle.relief.as_ref()).zip(lens.single().ok());
    let spot = |k: usize| {
        let ((play, relief), (camera, from)) = sight.filter(|((play, _), _)| k < play.world.legends.len())?;
        let at = camera.world_to_viewport(&GlobalTransform::from(*from), over(play, relief, &picked, k)?).ok()?;
        Some(at / ui.0)
    };
    let mut shown = Vec::new();
    for (e, &Plate(k), mut at) in &mut old {
        let Some(spot) = spot(k).filter(|_| !stale) else {
            commands.entity(e).despawn();
            continue;
        };
        shown.push(k);
        at.set_if_neq(UiTransform::from_translation(Val2::px(spot.x, spot.y)));
    }
    let Some(play) = &session.play else { return };
    for (k, l) in play.world.legends.iter().enumerate().filter(|(k, _)| !shown.contains(k)) {
        if let Some(spot) = spot(k) {
            plate(&mut commands, &look, settings.lang, (k, l), spot);
        }
    }
}

fn plate(commands: &mut Commands, look: &Look, lang: Lang, (k, l): (usize, &Legend), spot: Vec2) {
    let foot = Node { position_type: PositionType::Absolute, width: px(0), height: px(0), ..default() };
    let at = UiTransform::from_translation(Val2::px(spot.x, spot.y));
    commands.spawn((Plate(k), foot, at, GlobalZIndex(-1), Pickable::IGNORE)).with_children(|p| {
        // Sa pointe est au-dessus de sa tête, et le texte s'étale de part et d'autre.
        let wide = Node {
            position_type: PositionType::Absolute,
            left: px(-200),
            bottom: px(0),
            width: px(400),
            justify_content: JustifyContent::Center,
            ..default()
        };
        p.spawn((wide, Pickable::IGNORE)).with_children(|p| {
            let node = Node { padding: UiRect::axes(px(12), px(4)), align_items: AlignItems::Center, ..column(0.0) };
            p.spawn((look.theme().panel(node), Pickable::IGNORE)).with_children(|p| {
                p.spawn((row(7.0), Pickable::IGNORE)).with_children(|p| {
                    p.spawn(dot(TEAMS[usize::from(l.owner)], 9.0));
                    p.spawn(look.strong(name(l.name), 17.0, INK));
                });
                if !l.lives() {
                    p.spawn(look.text(&format!("{} · {}", lang.get(feat(l.fame)), years(l)), 14.0, SOFT));
                }
            });
        });
    });
}

/// Autour d'une légende de guerre que l'on a choisie : jusqu'où elle donne du courage.
fn reach((session, isle, picked): (Res<Session>, Res<Isle>, Res<Picked>), mut marks: ResMut<Marks>) {
    let Some((play, relief)) = session.play.as_ref().zip(isle.relief.as_ref()) else { return };
    for id in &picked.units {
        if let Some(u) = living(play, *id).filter(|l| l.fame == Fame::Battle).and_then(|l| play.unit(l.id)) {
            marks.circle(relief, seen(play, u), NEAR as f32 / HEX as f32, Ink::Team(u.owner));
        }
    }
}

pub struct RenownPlugin;

impl Plugin for RenownPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, reach.after(Hand))
            // La caméra ne bougera plus d'ici l'image.
            .add_systems(PostUpdate, plates.before(UiSystems::Prepare));
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;

    use sim::legend::PLINTH;
    use sim::{GameMap, MapSize, Setup};

    use super::*;

    #[test]
    fn every_name_is_its_own() {
        let all: BTreeSet<&str> = WORDS.into_iter().collect();
        assert_eq!(all.len(), NAMES);
        // Au-dessus d'une tête comme dans une nouvelle, un nom tient en un mot court.
        assert!(all.iter().all(|w| (3..=8).contains(&w.chars().count()) && !w.contains(' ')));
    }

    #[test]
    fn a_statue_is_found_by_the_mouse() {
        let map = GameMap::generate(&Setup::new("PRAIRIE", MapSize::Small, 2));
        let relief = Relief::new(&map);
        let mut play = Play::new(map.into(), 0, false);
        play.skip(1.0);
        let id = play.world.units.iter().find(|u| u.owner == 0 && u.kind.soldier()).unwrap().id;
        play.world.crown(id, Fame::Hunt);
        play.world.units.iter_mut().find(|u| u.id == id).unwrap().hp = 0;
        play.skip(0.2);
        let s = play.world.legends[0].statue.expect("sa statue");
        let at = place(&play.world.map, s.x, s.z);
        let down = |x: f32| {
            let foot = vec3(at.x + x, relief.floor(at) + 0.8, at.y);
            let from = foot + vec3(4.0, 9.0, 7.0);
            Ray3d::new(from, Dir3::new(foot - from).unwrap())
        };
        assert_eq!((under(&play, &relief, down(0.0)), under(&play, &relief, down(3.0))), (Some(0), None));
        assert!(PLINTH as f32 / HEX as f32 <= TOUCH);
    }
}
