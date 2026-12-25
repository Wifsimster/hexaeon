//! Un colon sans travail le montre : il fait signe, s'assied, flâne ou bavarde avec un autre.
//!
//! La partie n'en sait rien. Il s'écarte de quelques pas à l'écran seulement, et revient dès qu'il a quelque chose à faire.

use std::collections::BTreeMap;

use bevy::prelude::*;
use sim::{Kind, Unit};

use crate::eye::Lens;
use crate::folk::{CHEER, HEED, LEISURE, SIT, SQUAT, TALK, WAVE};
use crate::game::{Isle, Play, Session};
use crate::hand::Hand;
use crate::noel::Noel;
use crate::relief::{Relief, dice, unplace};
use crate::units::{between, seen};

#[derive(Clone, Copy, PartialEq, Debug)]
enum Pastime {
    Rest,
    /// De grands signes à qui regarde.
    Wave,
    /// À Noël, on saute de joie.
    Cheer,
    Sit,
    Stroll,
    /// Avec celui-là.
    Chat(u32),
}

/// Ce que fait quelqu'un en attendant, depuis quand, et l'écart où il va.
#[derive(Clone, Debug)]
pub struct Ease {
    what: Pastime,
    since: f32,
    until: f32,
    goal: Vec2,
    /// Combien de fois il a changé d'idée.
    turn: u32,
}

#[derive(Resource, Default)]
pub struct Leisure {
    all: BTreeMap<u32, Ease>,
    game: u32,
    merry: bool,
}

/// Il ne s'éloigne pas plus de l'endroit où on le trouvera : cliquer sur lui doit rester facile.
const LEASH: f32 = 1.3;
/// En rayons d'hexagone par seconde : il a le temps, puis il se presse.
const AMBLE: f32 = 0.62;
const HURRY: f32 = 1.8;
/// Ce qui sépare deux personnes qui se parlent, et ce que l'on laisse aux autres.
const APART: f32 = 0.58;
const ROOM: f32 = 0.45;
/// Il appelle si longtemps, une fois sur trois.
const CALL: f32 = 2.7;

/// Une chose après l'autre, dans une boucle de tant de secondes.
pub fn frame(t: f32, long: f32) -> usize {
    ((t / long).rem_euclid(1.0) * LEISURE as f32) as usize % LEISURE
}

fn toward(from: Vec2, to: Vec2, step: f32) -> Vec2 {
    let gap = to - from;
    if gap.length() <= step { to } else { from + gap.normalize() * step }
}

fn jobless(u: &Unit) -> bool {
    u.kind == Kind::Settler && u.idle() && u.carried().is_none()
}

impl Ease {
    /// Son geste, et l'endroit vers lequel il se tourne.
    pub fn pose(&self, play: &Play, (id, at): (u32, Vec2), (now, eye): (f32, Vec2)) -> (usize, Option<Vec2>) {
        let t = now - self.since;
        match self.what {
            Pastime::Rest | Pastime::Stroll => (0, None),
            Pastime::Wave => (WAVE + frame(t, 0.95), Some(eye)),
            Pastime::Cheer => (CHEER + frame(t, 0.8), Some(eye)),
            Pastime::Sit => {
                // Un peu de biais : une rangée de gens assis au carré ferait une photo de classe.
                let to = at + Vec2::from_angle(dice(id ^ 0x51) * 1.4 - 0.7).rotate(eye - at);
                let still = t > 0.22 && self.until - now > 0.22;
                (if still { SIT + frame(t, 6.4) } else { SQUAT }, Some(to))
            }
            Pastime::Chat(other) => {
                // Chacun son tour.
                let mine = (t / 2.6) as u32 % 2 == u32::from(id < other);
                let pose = if mine { TALK + frame(t, 1.7) } else { HEED + frame(t, 2.6) };
                (pose, play.unit(other).map(|u| seen(play, u)))
            }
        }
    }
}

impl Leisure {
    pub fn of(&self, id: u32) -> Option<&Ease> {
        self.all.get(&id)
    }

    /// Une minute de la vie de ceux qui n'ont rien à faire, image par image.
    fn pass(&mut self, play: &mut Play, (relief, eye): (&Relief, Vec2), (now, dt): (f32, f32)) {
        let idle: BTreeMap<u32, (Vec2, u8)> =
            play.units().filter(|u| jobless(u)).map(|u| (u.id, (between(play, u.id, (u.x, u.z)), u.owner))).collect();
        self.all.retain(|id, _| idle.contains_key(id));
        play.astray.retain(|id, off| {
            if !idle.contains_key(id) {
                *off = toward(*off, Vec2::ZERO, HURRY * dt);
            }
            *off != Vec2::ZERO
        });
        for id in idle.keys() {
            // Entre deux tâches, on n'appelle pas tout de suite.
            let wait = now + 1.4 + dice(*id) * 1.8;
            let new = || Ease { what: Pastime::Rest, since: now, until: wait, goal: Vec2::ZERO, turn: 0 };
            self.all.entry(*id).or_insert_with(new);
        }
        let left = |all: &BTreeMap<u32, Ease>, id: u32, e: &Ease| match e.what {
            Pastime::Chat(other) => all.get(&other).is_none_or(|o| o.what != Pastime::Chat(id)),
            _ => false,
        };
        let done: Vec<u32> =
            self.all.iter().filter(|(id, e)| e.until <= now || left(&self.all, **id, e)).map(|(id, _)| *id).collect();
        for id in done {
            // Un autre a pu l'aborder entre-temps.
            if self.all[&id].until <= now || left(&self.all, id, &self.all[&id]) {
                for (id, what, goal, lasts) in self.choose(id, play, (relief, eye), &idle) {
                    let turn = self.all[&id].turn + 1;
                    self.all.insert(id, Ease { what, since: now, until: now + lasts, goal, turn });
                }
            }
        }
        for (id, e) in &self.all {
            let off = play.astray.get(id).copied().unwrap_or_default();
            if off != e.goal {
                play.astray.insert(*id, toward(off, e.goal, AMBLE * dt));
            }
        }
    }

    /// Ce qu'il fait ensuite : appeler d'abord, puis passer le temps, parfois à deux. Avec, où il va et pour combien de temps.
    fn choose(
        &self,
        id: u32,
        play: &Play,
        (relief, eye): (&Relief, Vec2),
        idle: &BTreeMap<u32, (Vec2, u8)>,
    ) -> Vec<(u32, Pastime, Vec2, f32)> {
        let off = |id: u32| play.astray.get(&id).copied().unwrap_or_default();
        let (base, owner) = idle[&id];
        let at = base + off(id);
        let turn = self.all[&id].turn + 1;
        let luck = |k: u32| dice(id.wrapping_mul(7919) ^ turn.wrapping_mul(104_729) ^ k);
        if turn % 3 == 1 {
            return vec![(id, Pastime::Wave, off(id), CALL)];
        }
        if self.merry && turn % 3 == 2 && luck(6) < 0.6 {
            return vec![(id, Pastime::Cheer, off(id), 0.8 * (4.0 + (luck(7) * 4.0).floor()))];
        }
        let crowd: Vec<(u32, Vec2)> = play.units().map(|u| (u.id, seen(play, u))).collect();
        let open = |from: Vec2, to: Vec2, but: [u32; 2]| {
            let steps = (from.distance(to) / 0.15).ceil().max(1.0);
            let dry = |k: u32| {
                let p = from.lerp(to, k as f32 / steps);
                let (x, z) = unplace(&play.world.map, p);
                relief.coast(p) > 0.3 && play.world.land.free(x, z)
            };
            (1..=steps as u32).all(dry) && crowd.iter().all(|(id, p)| but.contains(id) || p.distance(to) > ROOM)
        };
        if luck(1) < 0.5 {
            // Le plus proche de ceux qui attendent aussi, si l'on peut se retrouver à mi-chemin.
            let free = |o: u32, e: &Ease| {
                o != id && idle[&o].1 == owner && !matches!(e.what, Pastime::Wave | Pastime::Cheer | Pastime::Chat(_))
            };
            let meet = self.all.iter().filter(|(o, e)| free(**o, e)).filter_map(|(&o, _)| {
                let there = idle[&o].0 + off(o);
                let mid = at.midpoint(there);
                // De profil pour qui regarde : l'un devant l'autre, on n'en verrait qu'un.
                let side = (eye - mid).normalize_or(Vec2::Y).perp() * APART / 2.0;
                let half = if side.dot(at - there) < 0.0 { -side } else { side };
                let (mine, theirs) = (mid + half, mid - half);
                let near = mine.distance(base) < LEASH && theirs.distance(idle[&o].0) < LEASH;
                let fits = near && open(at, mine, [id, o]) && open(there, theirs, [id, o]);
                fits.then_some((at.distance(there), o, mine - base, theirs - idle[&o].0))
            });
            if let Some((far, o, mine, theirs)) = meet.min_by(|a, b| a.0.total_cmp(&b.0)) {
                let lasts = far / 2.0 / AMBLE + 6.0 + luck(2) * 5.0;
                return vec![(id, Pastime::Chat(o), mine, lasts), (o, Pastime::Chat(id), theirs, lasts)];
            }
        }
        if luck(3) < 0.6 {
            return vec![(id, Pastime::Sit, off(id), 6.0 + luck(4) * 5.0)];
        }
        let spots = (0..8).map(|k| Vec2::from_angle(luck(10 + k) * std::f32::consts::TAU) * LEASH * (0.4 + 0.6 * luck(30 + k)));
        let goal = spots.into_iter().find(|to| to.distance(off(id)) > 0.5 && open(at, base + *to, [id, id])).unwrap_or(off(id));
        vec![(id, Pastime::Stroll, goal, goal.distance(off(id)) / AMBLE + 1.0 + luck(5) * 2.0)]
    }
}

fn idle_away(
    (time, isle, noel): (Res<Time>, Res<Isle>, Res<Noel>),
    (mut session, mut leisure): (ResMut<Session>, ResMut<Leisure>),
    camera: Query<&Transform, With<Lens>>,
) {
    let games = session.games;
    if leisure.game != games {
        *leisure = Leisure { game: games, ..default() };
    }
    leisure.merry = noel.on;
    let (Some(play), Some(relief)) = (&mut session.play, &isle.relief) else { return leisure.all.clear() };
    let eye = camera.single().map_or(Vec2::ZERO, |c| c.translation.xz());
    leisure.pass(play, (relief, eye), (time.elapsed_secs(), time.delta_secs().min(0.1)));
}

pub struct LeisurePlugin;

impl Plugin for LeisurePlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Leisure>().add_systems(Update, idle_away.before(Hand));
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::{Command, GameMap, MapSize, Order, Setup};

    use super::*;

    /// Au début d'une partie, tout le monde attend : on les voit appeler, puis tout le reste, sans jamais aller loin.
    #[test]
    fn the_jobless_call_and_pass_the_time() {
        for k in 0..4 {
            let map = Arc::new(GameMap::generate(&Setup::new(format!("OISIF{k}"), MapSize::Small, 2)));
            let relief = Relief::new(&map);
            let mut play = Play::new(map, 0, false);
            let mut leisure = Leisure::default();
            let mine: Vec<u32> = play.world.units.iter().filter(|u| u.owner == 0 && jobless(u)).map(|u| u.id).collect();
            assert!(mine.len() > 3);
            let (dt, mut seen_doing, mut last) = (1.0 / 60.0, [0u32; 5], BTreeMap::new());
            for n in 0..60 * 90 {
                leisure.pass(&mut play, (&relief, Vec2::new(0.0, 40.0)), (n as f32 * dt, dt));
                for id in &mine {
                    let e = leisure.of(*id).unwrap();
                    seen_doing[match e.what {
                        Pastime::Rest => 0,
                        Pastime::Wave | Pastime::Cheer => 1,
                        Pastime::Sit => 2,
                        Pastime::Stroll => 3,
                        Pastime::Chat(o) => {
                            assert!(
                                leisure.of(o).is_some_and(|o| o.what == Pastime::Chat(*id)) || e.until <= n as f32 * dt + 0.1
                            );
                            4
                        }
                    }] += 1;
                    let at = seen(&play, play.world.unit(*id).unwrap());
                    let off = play.astray.get(id).copied().unwrap_or_default();
                    assert!(off.length() <= LEASH, "{off}");
                    let was = last.insert(*id, at).unwrap_or(at);
                    assert!(was.distance(at) < 0.02, "il saute de {was} à {at}");
                    let (x, z) = unplace(&play.world.map, at);
                    assert!(play.world.land.free(x, z), "les pieds dans un mur");
                }
            }
            assert!(seen_doing[1..].iter().all(|n| *n > 60), "OISIF{k} : {seen_doing:?}");
            // Un ordre, et chacun revient à sa place.
            play.world.step(&[Order { player: 0, command: Command::Stop { units: mine.clone() } }]);
            play.world.units.iter_mut().for_each(|u| u.kind = Kind::Hunter);
            (0..120).for_each(|n| leisure.pass(&mut play, (&relief, Vec2::ZERO), (100.0 + n as f32 * dt, dt)));
            assert!(play.astray.is_empty() && leisure.all.is_empty());
        }
    }
}
