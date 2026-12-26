//! Ce que sait un peuple, et ce qu'il est : le nom de chaque découverte, ce que donne chaque don, et la tradition que l'on
//! choisit en entrant dans un nouvel âge.

use bevy::prelude::*;
use sim::lore::{EACH, WORKS};
use sim::{AGES, Biome, Building, Creed, Event, Gift, Lesson, Make, Snag};

use crate::about;
use crate::epoch::{Frieze, Unroll, hearth};
use crate::game::{Play, Session};
use crate::hand::{Do, Picked};
use crate::hud::{Hint, Paused};
use crate::look::studio::{Shot, Studio};
use crate::settings::Settings;
use crate::text::{Lang, T, clock};
use crate::ui::*;

/// Celles que tout le monde peut faire, dans l'ordre du jeu, puis celle de chaque terrain à chaque époque.
const COMMON: [[T; EACH - 1]; AGES] = [
    [T::FindFlint, T::FindBasket, T::FindEmbers, T::FindThrower, T::FindSmoking],
    [T::FindPlough, T::FindWedge, T::FindShield, T::FindWheel, T::FindTablet],
    [T::FindCollar, T::FindCrane, T::FindLongbow, T::FindRampart, T::FindCompass],
    [T::FindSteam, T::FindCans, T::FindDynamite, T::FindBayonet, T::FindTelegraph],
    [T::FindGreenhouse, T::FindPenicillin, T::FindRadar, T::FindVest, T::FindContainer],
    [T::FindFusion, T::FindExosuit, T::FindAegis, T::FindMind, T::FindPlasma],
];
const NATIVE: [[T; AGES]; Biome::INLAND.len()] = [
    [T::FindSeeds, T::FindJars, T::FindStirrup, T::FindReaper, T::FindFertilizer, T::FindGlowwheat],
    [T::FindTrails, T::FindAdze, T::FindCharcoal, T::FindSawblade, T::FindCamouflage, T::FindTreehouse],
    [T::FindStilts, T::FindPeat, T::FindSluice, T::FindDredge, T::FindAirboat, T::FindAlgae],
    [T::FindAntler, T::FindTerrace, T::FindCheese, T::FindCablecar, T::FindBunker, T::FindLaser],
    [T::FindObsidian, T::FindMould, T::FindBath, T::FindConcrete, T::FindGeothermal, T::FindCeramic],
];
/// Les travaux de guerre de chaque époque : trois à la forge, puis celui de la maison du savoir.
const WAR: [[T; WORKS]; AGES] = [
    [T::FindHardened, T::FindRawhide, T::FindJoinery, T::FindWhistle],
    [T::FindHammered, T::FindScales, T::FindBallista, T::FindAxle],
    [T::FindQuench, T::FindRiveted, T::FindPortcullis, T::FindDrum],
    [T::FindCrucible, T::FindBreastplate, T::FindRepeater, T::FindRangefinder],
    [T::FindTungsten, T::FindComposite, T::FindRebar, T::FindFieldkit],
    [T::FindMonoblade, T::FindForcefield, T::FindRailgun, T::FindSimulator],
];
/// Combien on en montre à la fois dans une maison du savoir, et dans une forge.
const SHELF: (usize, usize) = (7, 3);
/// Le choix d'une tradition arrive sans prévenir, et l'on ne revient pas dessus : on n'écoute pas un clic parti avant lui.
const GRACE: f32 = 0.8;

pub fn name(lesson: Lesson, home: Biome) -> T {
    let age = usize::from(lesson.age());
    match lesson.rank() {
        k if k >= EACH => WAR[age][k - EACH],
        _ if lesson.native() => NATIVE[home as usize % NATIVE.len()][age],
        k => COMMON[age][k],
    }
}

/// Ce que change un don, en une ligne.
pub fn gift((gift, by): (Gift, i32), lang: Lang) -> String {
    let text = match gift {
        Gift::Wood => T::GiftWood,
        Gift::Rock => T::GiftRock,
        Gift::Field => T::GiftField,
        Gift::Craft => T::GiftCraft,
        Gift::Study => T::GiftStudy,
        Gift::Build => T::GiftBuild,
        Gift::Load => T::GiftLoad,
        Gift::Hunt => T::GiftHunt,
        Gift::Bow => T::GiftBow,
        Gift::Blade => T::GiftBlade,
        Gift::Armor => T::GiftArmor,
        Gift::Walls => T::GiftWalls,
        Gift::Watch => T::GiftWatch,
        Gift::March => T::GiftMarch,
        Gift::Caravan => T::GiftCaravan,
        Gift::Price => T::GiftPrice,
        Gift::Drill => T::GiftDrill,
        Gift::Meal => T::GiftMeal,
        Gift::Fire => T::GiftFire,
        Gift::Sight => T::GiftSight,
        Gift::Room => T::GiftRoom,
        Gift::Heal => T::GiftHeal,
        Gift::Trail => T::GiftTrail,
        Gift::Frost => T::GiftFrost,
        Gift::Arms => T::GiftArms,
        Gift::Plate => T::GiftPlate,
        Gift::Mount => T::GiftMount,
        Gift::Siege => T::GiftSiege,
        Gift::Reach => T::GiftReach,
        Gift::Medic => T::GiftMedic,
    };
    lang.with(text, by)
}

/// Ce que donnent vraiment ces dons dans cette partie : ceux qui y font la même chose n'en font qu'un.
pub fn gives(play: &Play, gifts: &[(Gift, i32)]) -> Vec<(Gift, i32)> {
    let mut all: Vec<(Gift, i32)> = Vec::new();
    for (gift, by) in gifts.iter().map(|gift| play.world.rules.given(*gift)) {
        match all.iter_mut().find(|(known, _)| *known == gift) {
            Some((_, sum)) => *sum += by,
            None => all.push((gift, by)),
        }
    }
    all
}

/// Une tradition : son nom, et ce qui la mérite.
fn told(creed: Creed) -> (T, T) {
    match creed {
        Creed::Wood => (T::CreedWood, T::DeedWood),
        Creed::Stone => (T::CreedStone, T::DeedStone),
        Creed::Field => (T::CreedField, T::DeedField),
        Creed::Hunt => (T::CreedHunt, T::DeedHunt),
        Creed::Trade => (T::CreedTrade, T::DeedTrade),
        Creed::Forge => (T::CreedForge, T::DeedForge),
        Creed::Build => (T::CreedBuild, T::DeedBuild),
        Creed::Lore => (T::CreedLore, T::DeedLore),
        Creed::War => (T::CreedWar, T::DeedWar),
        Creed::Wall => (T::CreedWall, T::DeedWall),
        Creed::Road => (T::CreedRoad, T::DeedRoad),
        Creed::Thrift => (T::CreedThrift, T::DeedThrift),
        Creed::Kin => (T::CreedKin, T::DeedKin),
        Creed::Calm => (T::CreedCalm, T::DeedCalm),
    }
}

pub fn creed(creed: Creed) -> T {
    told(creed).0
}

/// Ce que l'on a fait pour la mériter.
fn deed(creed: Creed, n: i32, lang: Lang) -> String {
    let timed = matches!(creed, Creed::Thrift | Creed::Calm);
    lang.with(told(creed).1, if timed { clock(n.max(0) as u32) } else { n.to_string() })
}

/// Où l'étudier : une des maisons que l'on a choisies si elle convient, sinon n'importe laquelle.
pub fn desk<'a>(play: &'a Play, lesson: Lesson, picked: &[u32]) -> Option<&'a Building> {
    let fits = move |b: &&Building| b.owner == play.me && b.make == lesson.house() && play.world.studious(b);
    let free = || play.world.buildings.iter().filter(fits);
    free().find(|b| picked.contains(&b.id)).or_else(|| free().next())
}

/// Pourquoi on ne peut pas l'étudier maintenant. Vide si on le peut.
pub fn hold(play: &Play, lesson: Lesson, lang: Lang) -> String {
    let snag = play.world.may_learn(play.me, lesson).err();
    let text = match snag {
        Some(Snag::Known) => T::Known,
        Some(Snag::Later(age)) => return lang.with(T::AgeFirst, lang.get(T::AGES[usize::from(age)])),
        Some(Snag::Underway) => T::Underway,
        _ if !play.world.buildings.iter().any(|b| b.owner == play.me && b.make == lesson.house() && b.done()) => {
            let house = about::make(lesson.house(), play.home(), play.world.age(play.me)).name;
            return lang.with(T::NeedsFirst, lang.get(house).to_lowercase());
        }
        _ if desk(play, lesson, &[]).is_none() => T::StudyBusy,
        Some(Snag::Poor) => T::TooPoor,
        None => return String::new(),
    };
    lang.get(text).into()
}

/// Ce que dit la bulle d'une découverte. Celle que l'on a faite, ou que l'on étudie, n'a plus de prix.
pub fn hint(play: &Play, lesson: Lesson, lang: Lang) -> Hint {
    let home = play.home();
    let paid = play.world.mind(play.me).knows(lesson) || play.world.studied(play.me, lesson).is_some();
    let (cost, warn) = if paid { default() } else { (lesson.price(home), hold(play, lesson, lang)) };
    let text = match lesson.house() {
        Make::Smelter => T::ForgeHint,
        _ if lesson.native() => T::NativeHint,
        _ => T::FindHint,
    };
    Hint { gives: gives(play, &[lesson.find(home).gift]), cost, warn, ..Hint::new(name(lesson, home), text) }
}

/// Ce que propose une maison du savoir ou une forge : ce que l'on ignore encore, l'époque du moment d'abord.
pub fn shelf(play: &Play, house: Make) -> Vec<Lesson> {
    let (mind, age) = (play.world.mind(play.me), play.world.age(play.me));
    let mut all: Vec<Lesson> = Lesson::all().filter(|l| l.house() == house && l.age() <= age && !mind.knows(*l)).collect();
    all.sort_by_key(|l| (age - l.age(), *l));
    all.truncate(if house == Make::Smelter { SHELF.1 } else { SHELF.0 });
    all
}

/// Celle que l'on montrerait à quelqu'un qui n'a encore rien étudié.
pub fn first(play: &Play, picked: &Picked) -> Option<Do> {
    let mut here = picked.buildings.iter().filter_map(|id| play.world.building(*id));
    let desk = here.find(|b| b.make == Make::Lore && play.world.studious(b))?;
    shelf(play, desk.make).into_iter().find(|l| play.world.may_learn(play.me, *l).is_ok()).map(Do::Study)
}

#[derive(Component)]
struct Crossroads;

/// Un nouvel âge commence. Ce que notre peuple gardera de l'ancien : trois voies, tirées de ce qu'il a le plus fait.
fn choose(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (session, look, studio, settings, paused): (Res<Session>, Res<Look>, Res<Studio>, Res<Settings>, Res<Paused>),
    mut frieze: ResMut<Frieze>,
    old: Query<Entity, With<Crossroads>>,
    (mut last, mut since): (Local<Option<String>>, Local<f32>),
) {
    let play = session.play.as_ref().filter(|play| play.lives());
    if play.is_none_or(|play| play.events.contains(&Event::Offered(play.me))) && frieze.later {
        frieze.later = false;
    }
    let play = play.filter(|play| !paused.0 && !frieze.open && !play.world.mind(play.me).offer.is_empty());
    let offer = play.map(|play| &play.world.mind(play.me).offer);
    let lang = settings.lang;
    let state = offer.map(|o| format!("{o:?}{:?}", (lang, look.age, studio.prints, frieze.later)));
    *since = if last.is_some() { *since + time.delta_secs() } else { 0.0 };
    let ready = *since > GRACE && !frieze.later;
    if frieze.ready != ready {
        frieze.ready = ready;
    }
    if *last == state {
        return;
    }
    let first = last.is_none();
    *last = state;
    old.iter().for_each(|e| commands.entity(e).despawn());
    let (Some(play), Some(offer)) = (play, offer) else { return };
    let across = Node {
        position_type: PositionType::Absolute,
        top: px(if frieze.later { 94 } else { 104 }),
        width: percent(100),
        justify_content: JustifyContent::Center,
        ..default()
    };
    let rise = Rise::from(0.0, if first { 30.0 } else { 0.0 });
    commands.spawn((Crossroads, across, GlobalZIndex(1), Pickable::IGNORE)).with_children(|p| {
        if frieze.later {
            let node = Node { padding: UiRect::new(px(8), px(16), px(3), px(3)), ..row(8.0) };
            p.spawn(look.button(node, look.choice(true), Unroll::Creeds)).with_children(|p| {
                p.spawn(studio.photo(Shot::Creed(offer[0].0), 0, 36.0, 1.0));
                p.spawn(look.strong(lang.get(T::CreedWaits), 16.0, INK));
            });
            return;
        }
        let node = Node { padding: UiRect::new(px(20), px(20), px(12), px(18)), ..column(12.0) };
        p.spawn((look.panel(node), rise)).with_children(|p| {
            p.spawn((row(16.0), Pickable::IGNORE)).with_children(|p| {
                if let Some(b) = hearth(play) {
                    let shot = Shot::House(Make::Hearth, b.ground, b.age);
                    p.spawn((studio.photo(shot, usize::from(play.me), 92.0, 1.0), look.halo()));
                }
                let text = Node { flex_grow: 1.0, flex_basis: px(0), ..column(1.0) };
                p.spawn((text, Pickable::IGNORE)).with_children(|p| {
                    let age = lang.get(T::AGES[usize::from(play.world.age(play.me))]);
                    p.spawn((row(12.0), Pickable::IGNORE)).with_children(|p| {
                        p.spawn(look.title(age, 30.0));
                        p.spawn(look.strong(lang.get(T::NewAge), 15.5, look.accent()));
                    });
                    p.spawn(look.strong(lang.get(T::CreedAsk), 18.0, INK));
                    p.spawn(look.text(lang.get(T::CreedHint), 14.5, SOFT));
                });
                let node = Node { padding: UiRect::axes(px(14), px(8)), ..default() };
                p.spawn(look.button(node, look.quiet(), Unroll::Creeds)).with_children(|p| {
                    p.spawn(look.strong(lang.get(T::CreedLater), 15.0, INK));
                });
            });
            let line = Node { align_items: AlignItems::Stretch, ..row(12.0) };
            p.spawn((line, Pickable::IGNORE)).with_children(|p| {
                for &(one, n) in offer {
                    let node = Node {
                        width: px(236),
                        flex_grow: 1.0,
                        padding: px(12).all(),
                        justify_content: JustifyContent::FlexStart,
                        ..column(4.0)
                    };
                    p.spawn(look.button(node, look.quiet(), Do::Creed(one))).with_children(|p| {
                        p.spawn((studio.photo(Shot::Creed(one), 0, 124.0, 1.0), look.halo()));
                        p.spawn(look.title(lang.get(creed(one)), 18.0));
                        p.spawn(look.strong(&deed(one, n, lang), 14.0, look.accent()));
                        p.spawn(Node { height: px(4), ..default() });
                        for by in gives(play, &one.gifts()) {
                            p.spawn(look.text(&gift(by, lang), 14.5, INK))
                                .insert(TextLayout::new(Justify::Center, LineBreak::WordBoundary));
                        }
                    });
                }
            });
        });
    });
}

pub struct MindPlugin;

impl Plugin for MindPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, choose.before(Steered));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_find_has_its_own_name() {
        for home in Biome::INLAND {
            for lesson in Lesson::all() {
                let text = format!("{:?}", name(lesson, home)).to_lowercase();
                assert_eq!(text, format!("find{}", lesson.find(home).key));
            }
        }
        for one in Creed::ALL {
            let (name, deed) = told(one);
            assert_eq!(format!("{name:?}{deed:?}").to_lowercase(), format!("creed{0}deed{0}", one.key()));
        }
    }

    #[test]
    fn a_deed_reads_well() {
        assert_eq!(deed(Creed::Wood, 640, Lang::Fr), "640 bois rapportés");
        assert_eq!(deed(Creed::Calm, 545, Lang::Fr), "Temps passé en paix : 9:05");
        assert_eq!(gift((Gift::Trail, 1), Lang::En), "Woods and marshes no longer slow you down");
    }
}
