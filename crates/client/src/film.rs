//! Le film d'une partie : l'île la rejoue en accéléré, de la première hutte au dernier jour, et ralentit là où il s'est
//! passé quelque chose. Rien n'est filmé pendant que l'on joue : tout se recalcule d'après les ordres donnés.
//!
//! Ici, le montage : à quel moment on en est, ce que l'on regarde et ce que l'on en dit. L'écran est dans `screen`, la
//! vidéo que l'on garde dans `video`.

mod screen;
mod video;

use bevy::prelude::*;
use sim::{GameMap, Order};

pub use self::screen::{FilmPlugin, Roll};
use crate::eye::half;
use crate::record::{Peak, Record, What};
use crate::relief::{place, smooth};

/// Combien de pas de la partie par seconde de film : au début et à la fin, puis là où l'on s'arrête. En jeu, c'est vingt.
const CALM: f32 = 45.0;
const STOP: f32 = 60.0;
/// Ce qui se passe à ce pas lent, en pas : le premier matin, un grand moment, et de quoi y entrer et en sortir.
const MORNING: f32 = 90.0;
const AROUND: f32 = 80.0;
const EDGE: f32 = 260.0;
/// Entre deux arrêts, en pas : au moins une minute de jeu.
const APART: f32 = 1200.0;
const STOPS: usize = 3;
/// Le noir du début, avec le nom de l'île ; pour une vidéo, d'abord un mot à la personne, qui n'y sera pas.
const TITLE: f32 = 2.2;
const NOTICE: f32 = 3.0;
/// Ce que dure encore le film quand tout est joué.
const CODA: f32 = 7.0;
/// Combien de temps on lit une légende, et combien elle devance ce qu'elle dit.
const READ: f32 = 3.4;
const LEAD: f32 = 0.8;
/// Une bataille où moins de gens tombent ne vaut pas l'arrêt.
const FEW: u32 = 5;

/// Où regarder, de quelle distance, et sous quel angle : autour de l'île, puis au-dessus du sol, en degrés.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Gaze {
    pub at: Vec2,
    pub far: f32,
    pub turn: f32,
    pub tilt: f32,
}

/// Un arrêt : quand, en secondes de film, et où.
struct Halt {
    when: f32,
    at: Vec2,
}

/// Une légende, à partir de cet instant.
struct Words {
    when: f32,
    what: What,
}

pub struct Plan {
    /// (seconde du film, pas de la partie), dans l'ordre. Entre deux, on va tout droit.
    beats: Vec<Vec2>,
    halts: Vec<Halt>,
    words: Vec<Words>,
    home: Vec2,
    /// Là où tout s'est fini.
    last: Vec2,
    /// La demi-largeur de l'île.
    wide: f32,
    /// Quand tout est joué, en secondes de film.
    end: f32,
}

impl Plan {
    fn new(map: &GameMap, me: u8, record: &Record) -> Self {
        let first = record.start() as f32;
        let end = record.end.map_or(first, |(tick, _)| tick as f32).max(first + 1.0);
        let spot = |(x, z): (i32, i32)| place(map, x, z);
        let home = spot(map.terrain.grid.center(map.starts[usize::from(me)]));
        let halts = halts(&record.peaks, me, (first, end));
        // Une longue partie ne fait pas un film sans fin : on y va plus vite.
        let sweep = ((end - first) / 1400.0).clamp(5.0, 15.0);
        let fast = ((end - first) / sweep).max(STOP);
        // On ralentit et repart sans à-coup.
        let slow = |tick: f32, (from, to): (f32, f32)| 1.0 - smooth(0.0, EDGE, (from - tick).max(tick - to).max(0.0));
        let speed = |tick: f32| {
            let brake = |by: f32, to: f32| (fast.ln() + (to.ln() - fast.ln()) * by).exp();
            let calm = slow(tick, (first, first + MORNING)).max(slow(tick, (end - AROUND, end)));
            let stops = halts.iter().map(|p| brake(slow(tick, (middle(p) - AROUND, middle(p) + AROUND)), STOP));
            stops.fold(brake(calm, CALM), f32::min)
        };
        const STEP: f32 = 10.0;
        let (mut tick, mut now) = (first, 0.0);
        let mut beats = vec![vec2(now, tick)];
        while tick < end {
            let next = (tick + STEP).min(end);
            now += (next - tick) / speed((tick + next) / 2.0);
            tick = next;
            beats.push(vec2(now, tick));
        }
        // La vie continue pendant les derniers mots, et tant que l'on reste devant.
        const STAY: f32 = 3600.0;
        beats.push(vec2(now + STAY, tick + STAY * CALM));
        let ending = |p: &&Peak| matches!(p.what, What::Fell(_) | What::Crowned(_)) && p.to as f32 >= end - 2.0;
        let last = record.peaks.iter().rev().find(ending).map_or(home, |p| spot(p.at));
        let when = |p: &Peak| between(&beats, middle(p), |b| (b.y, b.x));
        let stops = halts.iter().map(|p| Halt { when: when(p), at: spot(p.at) }).collect();
        // Mes époques, mes légendes, et ce sur quoi l'on s'arrête.
        let mine = |p: &&Peak| match p.what {
            What::Age(who, _) => who == me,
            What::Famed(hero) | What::Mourned(hero) => hero.owner == me && !halts.contains(p),
            _ => false,
        };
        let told = record.peaks.iter().filter(mine).chain(&halts).filter(|p| (first..end).contains(&middle(p)));
        let mut words: Vec<Words> = told.map(|p| Words { when: (when(p) - LEAD).max(0.0), what: p.what }).collect();
        words.sort_by(|a, b| a.when.total_cmp(&b.when));
        Self { beats, halts: stops, words, home, last, wide: half(map).max_element(), end: now }
    }

    /// Le moment de la partie que l'on voit à cette seconde du film.
    pub fn tick(&self, at: f32) -> f32 {
        between(&self.beats, at.max(0.0), |b| (b.x, b.y))
    }

    /// Et l'inverse.
    pub fn when(&self, tick: f32) -> f32 {
        between(&self.beats, tick, |b| (b.y, b.x))
    }

    fn long(&self) -> f32 {
        self.end + CODA
    }

    /// D'abord tout près du premier foyer ; puis on tourne en prenant du recul, à mesure que le village grandit ; on va voir
    /// de près chaque grand moment ; à la fin, l'île entière.
    pub fn gaze(&self, at: f32) -> Gaze {
        let at = at.max(0.0);
        let grown = (at / self.end).min(1.0);
        let up = smooth(0.02, 0.4, grown);
        let far = 12.0 + 18.0 * up + 12.0 * smooth(0.4, 1.0, grown);
        let mut gaze = Gaze { at: self.home, far, turn: -28.0 + 2.3 * at, tilt: 30.0 + 16.0 * up };
        let visit = |h: &Halt| (h.at, smooth(h.when - 2.3, h.when - 0.7, at) - smooth(h.when + 1.0, h.when + 2.6, at));
        let end = (self.last, smooth(self.end - 2.4, self.end - 0.6, at));
        for (place, by) in self.halts.iter().map(visit).chain([end]) {
            // En chemin, on s'élève : de haut, le sol défile moins vite.
            let hop = 1.8 * gaze.at.distance(place) * by * (1.0 - by);
            gaze.at = gaze.at.lerp(place, by);
            gaze.far = gaze.far.lerp(17.0, by) + hop;
            gaze.tilt = gaze.tilt.lerp(35.0, by);
        }
        let whole = smooth(self.end + 1.4, self.end + 6.4, at);
        gaze.at = gaze.at.lerp(Vec2::ZERO, whole);
        gaze.far = gaze.far.lerp(self.wide * 2.1, whole);
        gaze.tilt = gaze.tilt.lerp(43.0, whole);
        gaze
    }

    /// Ce que dit l'écran à cet instant. La dernière légende chasse les autres.
    fn words(&self, at: f32) -> Option<What> {
        let told = self.words.iter().rev().find(|w| w.when <= at)?;
        (at < told.when + READ && at < self.end - 0.4).then_some(told.what)
    }
}

fn middle(peak: &Peak) -> f32 {
    peak.from.midpoint(peak.to) as f32
}

/// Où s'arrêter : là où il s'est passé le plus de choses, sans que deux arrêts se touchent.
fn halts(peaks: &[Peak], me: u8, (first, end): (f32, f32)) -> Vec<Peak> {
    let weight = |p: &Peak| match p.what {
        What::Fell(_) => 60,
        What::Giant(_) => 50,
        What::Wonder(_) => 40,
        What::Mourned(hero) if hero.owner == me => 30,
        What::Famed(hero) if hero.owner == me => 20,
        What::Battle(n) if n >= FEW => n,
        _ => 0,
    };
    let mut all: Vec<&Peak> = peaks.iter().filter(|p| weight(p) > 0).collect();
    all.sort_by_key(|p| std::cmp::Reverse(weight(p)));
    let mut kept: Vec<Peak> = Vec::new();
    for peak in all {
        let now = middle(peak);
        let free = now > first + APART && now < end - APART && kept.iter().all(|k| (middle(k) - now).abs() > APART);
        if free && kept.len() < STOPS {
            kept.push(*peak);
        }
    }
    kept.sort_by(|a, b| middle(a).total_cmp(&middle(b)));
    kept
}

/// Lit une suite de points à cet endroit.
fn between(all: &[Vec2], at: f32, of: impl Fn(&Vec2) -> (f32, f32)) -> f32 {
    let k = all.partition_point(|p| of(p).0 <= at).clamp(1, all.len() - 1);
    let ((a, from), (b, to)) = (of(&all[k - 1]), of(&all[k]));
    from + (to - from) * ((at - a) / (b - a).max(1e-6)).clamp(0.0, 1.0)
}

/// Un film en train de passer.
pub struct Film {
    pub plan: Plan,
    /// Où l'on en est, en secondes. Avant zéro, l'écran est noir.
    pub at: f32,
    /// On en garde une vidéo : il passe image par image.
    pub saving: bool,
    tune: u8,
    record: Record,
}

impl Film {
    pub fn new(map: &GameMap, me: u8, record: Record, saving: bool) -> Self {
        let at = if saving { -TITLE - NOTICE } else { -TITLE };
        let age = |p: &Peak| if let What::Age(who, age) = p.what { (who == me).then_some(age) } else { None };
        let tune = record.peaks.iter().filter_map(age).max().unwrap_or(0);
        Self { plan: Plan::new(map, me, &record), at, saving, tune, record }
    }

    /// Les ordres donnés à ce pas-là.
    pub fn orders(&self, tick: u32) -> &[Order] {
        self.record.orders(tick)
    }

    /// Le dernier pas de la partie, et ce qu'elle valait alors.
    pub fn end(&self) -> Option<(u32, u32)> {
        self.record.end
    }

    /// L'époque dont le film prend la musique : la dernière que ce joueur ait connue.
    pub fn tune(&self) -> u8 {
        self.tune
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::{Command, MapSize, Setup, TICK_MS};

    use super::*;
    use crate::game::Session;

    fn peak(what: What, from: u32, to: u32) -> Peak {
        Peak { what, from, to, at: (0, 0) }
    }

    #[test]
    fn the_film_stops_where_the_most_happened() {
        let all = [
            peak(What::Battle(3), 4000, 4100),
            peak(What::Battle(9), 9000, 9400),
            peak(What::Battle(20), 9900, 10_100),
            peak(What::Age(0, 1), 12_000, 12_000),
            peak(What::Fell(2), 20_000, 20_000),
            peak(What::Battle(30), 29_500, 29_900),
        ];
        let kept: Vec<What> = halts(&all, 0, (0.0, 30_000.0)).iter().map(|p| p.what).collect();
        // Ni l'escarmouche, ni la bataille voisine d'une plus grande, ni la fin, qui a sa propre scène.
        assert_eq!(kept, [What::Battle(20), What::Fell(2)]);
    }

    #[test]
    fn the_film_shows_the_whole_game_and_never_goes_back() {
        let map = GameMap::generate(&Setup::new("BOUCLE", MapSize::Small, 2));
        for end in [900, 12_000, 54_000, 120_000] {
            let mut record = Record::new(None);
            record.end = Some((end, 0));
            record.peaks = vec![peak(What::Battle(12), end / 2, end / 2 + 40), peak(What::Fell(1), end, end)];
            let plan = Plan::new(&map, 0, &record);
            assert!((10.0..60.0).contains(&plan.long()), "{end} : {} s", plan.long());
            assert!((plan.tick(plan.end) - end as f32).abs() < 1.0 && plan.tick(-2.0) == 0.0);
            let mut was = -1.0;
            for k in 0..(plan.long() * 30.0) as u32 {
                let at = k as f32 / 30.0;
                let (tick, gaze) = (plan.tick(at), plan.gaze(at));
                assert!(tick > was && (plan.when(tick) - at).abs() < 0.02, "{end} à {at}");
                assert!(gaze.far > 5.0 && gaze.at.is_finite());
                was = tick;
            }
        }
    }

    #[test]
    fn a_game_seen_again_ends_as_it_did() {
        let map = Arc::new(GameMap::generate(&Setup::new("BOUCLE", MapSize::Small, 2)));
        let mut session = Session::default();
        session.solo(map);
        let folk = |session: &Session| {
            let world = &session.play.as_ref().unwrap().world;
            world.units.iter().filter(|u| u.owner == 0).map(|u| u.id).collect::<Vec<_>>()
        };
        let skip = |session: &mut Session, seconds| session.play.as_mut().unwrap().skip(seconds);
        skip(&mut session, 20.0);
        let all = folk(&session);
        session.command(Command::Scout { units: all.clone(), after: false });
        skip(&mut session, 40.0);
        session.command(Command::Stop { units: all[..2].to_vec() });
        skip(&mut session, 60.0);
        session.command(Command::GiveUp);
        skip(&mut session, 1.0);
        let end = session.play.as_ref().unwrap().record.end.expect("la partie est finie");
        session.roll(true);
        assert!(session.film().is_some());
        // Les pas que le film fait lui-même, d'un trait.
        skip(&mut session, end.0 as f32 * TICK_MS as f32 / 1000.0);
        let play = session.play.as_ref().unwrap();
        assert_eq!((play.world.tick, play.world.hash()), end);
        session.cut_film();
        assert!(session.film().is_none() && session.play.as_ref().unwrap().over());
    }
}
