//! Le gardien de l'île, du côté de qui joue : son corps suit ce que disent les règles, et l'on dit ce qu'il veut et ce que
//! l'on y peut. Ses gestes sont dans `giant`.

use bevy::prelude::*;
use sim::giant::{BLOW, FULL, GIRTH, LIE, RISE, STIR};
use sim::grid::HEX;
use sim::{Biome, End, Kind, Phase, Target};

use crate::eye::{Lens, Posed};
use crate::game::{GIANT, Isle, Play, Session};
use crate::giant::{self, Giants};
use crate::hand::{Hand, Picked};
use crate::hud::{Live, WARN, gauge};
use crate::look::Sky;
use crate::marks::{Ink, Marks, health};
use crate::relief::{place, smooth};
use crate::settings::{Bars, Settings};
use crate::text::{Lang, T};
use crate::ui::*;
use crate::units::{between, to_turn};

/// Sa largeur, en rayons d'hexagone, et sa hauteur, couché puis debout.
pub const WIDE: f32 = GIRTH as f32 / HEX as f32;
const TALL: [f32; 2] = [1.0, 2.5];
/// Jusqu'où les arbres se couchent devant lui, et la hauteur de ses jauges.
const PARTS: f32 = 2.1;
const HIGH: f32 = 3.7;
/// Il se tourne à cette vitesse, en radians par seconde, et d'autant moins vite qu'il y est presque.
const TURNS: f32 = 1.5;
const EASES: f32 = 3.0;

/// Le nom que l'on donne à celui de ce terrain.
pub fn name(ground: Biome) -> T {
    match ground {
        Biome::Meadow => T::GiantMeadow,
        Biome::Forest => T::GiantForest,
        Biome::Marsh => T::GiantMarsh,
        Biome::Mountain => T::GiantMountain,
        Biome::Volcano => T::GiantVolcano,
        Biome::Coast => T::GiantCoast,
    }
}

/// Où est ce qui se vise : une colline basse, ou une montagne qui marche.
pub fn body(play: &Play) -> Option<(Target, (i32, i32), f32, f32)> {
    let g = play.giant()?;
    Some((Target::Giant, (g.x, g.z), WIDE, TALL[usize::from(!g.asleep())]))
}

/// Pourquoi ceux que l'on a choisis n'y peuvent rien.
pub fn excuse(play: &Play, picked: &Picked) -> Option<T> {
    let g = play.giant().filter(|_| picked.over == Some(Target::Giant) && !picked.units.is_empty())?;
    let settler = |id: &u32| play.unit(*id).is_some_and(|u| u.kind == Kind::Settler);
    match g.phase {
        Phase::Homeward(_) | Phase::Lying(_) => Some(T::GiantLeaves),
        Phase::Asleep if g.wrath == 0 => Some(T::GiantFine),
        Phase::Asleep if !picked.units.iter().any(settler) => Some(T::GiantOnlyHands),
        _ => None,
    }
}

/// Va-t-on se battre avec lui ?
pub fn duel(play: &Play, picked: &Picked, on: Target) -> bool {
    let soldier = |id: &u32| play.unit(*id).is_some_and(|u| u.kind.soldier());
    on == Target::Giant && picked.units.iter().any(soldier)
}

/// Son corps à cette image. Il ne se retourne pas d'un coup : `was`, vers où il regardait, et quand.
fn show(play: &Play, was: Option<(f32, f32)>) -> Option<giant::Giant> {
    let g = play.giant()?;
    let world = &play.world;
    let at = between(play, GIANT, (g.x, g.z));
    let way = (g.way.0 as f32).atan2(g.way.1 as f32);
    let turn = was.map_or(way, |(turn, then)| {
        let (dt, left) = (play.time() - then, to_turn(turn, way));
        // Une autre partie, ou un film que l'on rembobine.
        if !(0.0..1.0).contains(&dt) {
            return way;
        }
        turn + (left * (1.0 - (-EASES * dt).exp())).clamp(-TURNS * dt, TURNS * dt)
    });
    let lasted = (world.tick.saturating_sub(g.since) as f32 - 1.0 + play.part).max(0.0);
    let awake = match g.phase {
        Phase::Asleep => 0.0,
        Phase::Rising => (lasted / RISE as f32).min(1.0),
        Phase::Angry(_) | Phase::Homeward(_) => 1.0,
        Phase::Lying(_) => (1.0 - lasted / LIE as f32).max(0.0),
    };
    let stir = match g.phase {
        Phase::Asleep if g.wrath >= STIR => 0.3 + 0.7 * (g.wrath - STIR) as f32 / (FULL - STIR) as f32,
        Phase::Rising => 1.0 - awake,
        _ => 0.0,
    };
    let weary = match g.phase {
        Phase::Homeward(End::Beaten) | Phase::Lying(End::Beaten) => 1.0,
        Phase::Angry(_) => 0.8 * (1.0 - g.hp as f32 / g.full as f32),
        _ => 0.0,
    };
    // Le pas en cours n'est pas encore tout à fait franchi.
    let ahead = place(&world.map, g.x, g.z).distance(at);
    let walked = g.walked as f32 / HEX as f32 - ahead;
    let blow = g.blow().map(|b| b + (play.part - 1.0) / f32::from(BLOW)).filter(|b| (0.0..=1.0).contains(b));
    Some(giant::Giant { id: 1, ground: g.ground, at, turn, awake, stir, walked, blow, weary })
}

fn lead(
    session: Res<Session>,
    (mut giants, mut sky): (ResMut<Giants>, ResMut<Sky>),
    mut was: Local<Option<(f32, f32)>>,
    mut game: Local<u32>,
) {
    if session.turned(&mut game) {
        *was = None;
    }
    let one = session.play.as_ref().and_then(|play| Some((show(play, *was)?, play.time())));
    *was = one.map(|(g, now)| (g.turn, now));
    giants.0.clear();
    giants.0.extend(one.map(|(g, _)| g));
    let parts = one.map_or(Vec4::ZERO, |(g, _)| g.at.extend(PARTS).extend(smooth(0.2, 0.8, g.awake)));
    let parts = if parts.w > 0.0 { parts } else { Vec4::ZERO };
    if sky.giant != parts {
        sky.giant = parts;
    }
}

/// Au-dessus de lui quand il est en colère : ce qu'il tient encore, et ce qu'il lui reste à passer.
fn bars(
    (session, isle, settings, picked): (Res<Session>, Res<Isle>, Res<Settings>, Res<Picked>),
    giants: Res<Giants>,
    camera: Query<&Transform, With<Lens>>,
    mut marks: ResMut<Marks>,
) {
    let (Some(play), Some(relief), Ok(camera)) = (&session.play, &isle.relief, camera.single()) else { return };
    let Some((g, body)) = play.giant().filter(|g| g.prey().is_some()).zip(giants.0.first()) else { return };
    if settings.bars == Bars::Picked && picked.look != Some(Target::Giant) {
        return;
    }
    let top = vec3(body.at.x, relief.floor(body.at) + HIGH, body.at.y);
    let hp = g.hp as f32 / g.full as f32;
    marks.bar(camera, top, (1.5, 0.09), hp, health(hp));
    marks.bar(camera, top - Vec3::Y * 0.19, (1.5, 0.09), g.wrath as f32 / FULL as f32, Ink::Warn);
}

/// Où il en est, et la couleur que cela mérite.
fn mood((session, play): (&Session, &Play), g: &sim::Giant, lang: Lang) -> (String, u32) {
    let plain = |text: T| lang.get(text).to_string();
    match g.phase {
        Phase::Asleep if g.wrath >= STIR => (plain(T::GiantStirs), WARN),
        Phase::Asleep if g.wrath > 0 => (plain(T::GiantUneasy), INK),
        Phase::Asleep => (plain(T::GiantCalm), SOFT),
        Phase::Rising => (plain(T::GiantRises), BAD),
        Phase::Angry(who) if who == play.me => (plain(T::GiantToYou), BAD),
        Phase::Angry(who) => (lang.with(T::GiantToThem, session.name(who, lang)), WARN),
        Phase::Homeward(end) | Phase::Lying(end) => match end {
            End::Sated => (plain(T::GiantSated), SOFT),
            End::Beaten => (plain(T::GiantBeaten), SOFT),
            End::Soothed => (plain(T::GiantSoothed), GOOD),
        },
    }
}

/// Ce qui change dans ce que l'on en dit.
pub fn state(play: &Play) -> String {
    let Some(g) = play.giant() else { return String::new() };
    let depth = (g.wrath > 0, g.wrath >= STIR);
    format!("{:?}{depth:?}{:?}", g.phase, play.world.culprit())
}

/// Sous son nom : son humeur, sa colère, à cause de qui, et ce que l'on peut faire.
pub fn board(p: &mut ChildSpawnerCommands, look: &Look, lang: Lang, at: (&Session, &Play)) {
    let (session, play) = at;
    let Some(g) = play.giant() else { return };
    let (text, ink) = mood(at, g, lang);
    p.spawn(look.text(&text, 16.0, ink));
    if matches!(g.phase, Phase::Homeward(_) | Phase::Lying(_)) {
        return;
    }
    p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.text(lang.get(T::Wrath), 15.0, SOFT));
        gauge(p, px(150), 10.0, WARN, Live::Wrath);
        if g.fights() {
            p.spawn(look.text(lang.get(T::Vigor), 15.0, SOFT));
            gauge(p, px(110), 10.0, GOOD, Live::Hp);
        }
    });
    if let Some(who) = play.world.culprit().filter(|_| g.asleep() && g.wrath > 0) {
        let text = if who == play.me { lang.get(T::SootYours).into() } else { lang.with(T::SootTheirs, session.name(who, lang)) };
        p.spawn(look.text(&text, 15.0, if who == play.me { WARN } else { SOFT }));
    }
    let hint = match g.phase {
        Phase::Asleep if g.wrath == 0 => T::GiantHintCalm,
        Phase::Asleep => T::GiantHintAsleep,
        _ => T::GiantHintAwake,
    };
    p.spawn(look.text(lang.get(hint), 15.0, SOFT));
}

pub struct GuardianPlugin;

impl Plugin for GuardianPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, (lead.before(Posed), bars.after(Hand).after(Posed)));
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::{Fog, GameMap, Make, MapSize, Rules, Setup};

    use super::*;
    use crate::giant::HITS;

    /// De son réveil à son retour, son corps ne saute jamais : ni sa place, ni ses pas, ni son regard.
    #[test]
    fn it_never_jolts() {
        let setup = Setup::new("GARDIEN1", MapSize::Small, 2);
        let map = GameMap::generate(&Setup { rules: Rules { fog: Fog::Clear, ..setup.rules }, ..setup });
        let mut session = Session::default();
        session.solo(Arc::new(map));
        let play = session.play.as_mut().unwrap();
        play.skip(1.0);
        let world = &mut play.world;
        world.bots.clear();
        let home = world.buildings.iter_mut().find(|b| b.owner == 0 && b.make == Make::Hearth).unwrap();
        home.age = 3;
        let (x, z) = (home.x, home.z);
        let around = (4..30).flat_map(|r| (0..24).map(move |k| sim::math::around(x, z, k * 10, r * 700)));
        let at = around.into_iter().find(|&(x, z)| world.fits(0, Make::Smelter, x, z).is_ok()).expect("une place");
        let smoke = world.erect(0, Make::Smelter, at, 0);
        let tick = world.tick;
        let g = world.giant.as_mut().expect("un gardien");
        (g.phase, g.since, g.wrath, g.hp, g.full) = (Phase::Rising, tick, FULL, 9000, 9000);
        // Sans terre salie, il se recoucherait : il sait déjà chez qui aller.
        let (mut was, mut hits, mut awake): (Option<giant::Giant>, _, _) = (None, 0, 0.0_f32);
        for step in 0..4000 {
            if step == RISE - 2 {
                play.world.giant.as_mut().unwrap().phase = Phase::Angry(0);
            }
            let whole = play.world.building(smoke).map(|b| b.hp);
            play.skip(0.05);
            let struck = whole.is_some() && play.world.building(smoke).map(|b| b.hp) != whole;
            for part in [0.25, 0.5, 0.75, 1.0] {
                play.part = part;
                let now = show(play, was.map(|w| (w.turn, play.time() - 0.0125))).unwrap();
                awake = awake.max(now.awake);
                if let Some(w) = was {
                    let gone = now.at.distance(w.at);
                    assert!(
                        gone < 0.02 && (now.walked - w.walked - gone).abs() < 0.01,
                        "{step} : {gone}, {}",
                        now.walked - w.walked
                    );
                    assert!(to_turn(w.turn, now.turn).abs() < 0.03, "{step} : il se retourne d'un coup");
                    assert!((now.awake - w.awake).abs() < 0.05, "{step} : {} puis {}", w.awake, now.awake);
                    let lands = w.blow.is_some_and(|b| b < HITS) && now.blow.is_some_and(|b| b >= HITS);
                    hits += u32::from(lands);
                }
                was = Some(now);
            }
            // Le mur s'abîme à l'instant où son coup porte, à un pas près.
            let near = was.and_then(|w| w.blow).is_some_and(|b| (b - HITS).abs() < 0.08);
            assert!(!struck || near, "{step} : {:?}", was.and_then(|w| w.blow));
        }
        let g = play.world.giant.as_ref().unwrap();
        assert!(hits >= 4 && awake == 1.0 && g.asleep(), "{hits} coups, {:?}", g.phase);
        assert_eq!(was.unwrap().awake, 0.0);
    }

    #[test]
    fn each_has_its_name() {
        let names = Biome::ALL.map(|b| Lang::Fr.get(name(b)));
        assert!((1..names.len()).all(|k| !names[..k].contains(&names[k])));
    }
}
