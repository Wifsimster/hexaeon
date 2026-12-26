//! L'instant où l'on se fait un nom : il s'arrête, se tourne vers nous et brandit son arme dans un souffle d'or, et ceux des
//! siens qui n'ont rien à faire tout près l'acclament.
//!
//! La partie n'en sait rien : à l'écran seulement, il reste sur place, puis rattrape le chemin que les règles lui ont fait faire.

use bevy::light::{NotShadowCaster, NotShadowReceiver};
use bevy::prelude::*;
use sim::{Event, Unit};

use crate::camp::livery;
use crate::eye::{Eye, Lens, Posed};
use crate::folk::CHEER;
use crate::game::{Isle, Session};
use crate::hand::Hand;
use crate::leisure::{self, frame};
use crate::look::Paints;
use crate::look::library::{Library, piece};
use crate::puff::{Fluff, Puffs};
use crate::relief::{dice, smooth};
use crate::units::{between, seen};

/// Combien de secondes il reste là, et celles où il lève son arme puis la baisse.
const HELD: f32 = 2.6;
const LIFT: f32 = 0.42;
const LOWER: f32 = 0.3;
/// Le temps de se tourner vers nous.
const TURNS: f32 = 0.18;
/// Une secousse de l'arme levée, puis un bond de qui l'acclame, en secondes.
const SHAKE: f32 = 0.7;
const JUMP: f32 = 0.8;
/// Qui l'acclame : jusqu'où, et pendant combien de temps.
const CROWD: f32 = 4.5;
const CHEERS: f32 = 3.0;

/// Un instant de gloire : qui, où, et depuis quand.
struct Feat {
    id: u32,
    owner: u8,
    at: Vec2,
    since: f32,
}

#[derive(Resource, Default)]
pub struct Glory {
    feats: Vec<Feat>,
    game: u32,
}

/// Ce que l'on fait en cet instant.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Act {
    /// Il brandit son arme, à cette image du geste.
    Lift(usize),
    /// On l'acclame, tourné vers lui : l'image du bond, et celle de l'arme que lève un cavalier.
    Cheer(usize, usize, Vec2),
}

/// À quelle image du geste il en est, quand il dure tant de secondes.
fn lifted(t: f32, lasts: f32) -> Option<usize> {
    let left = lasts - t;
    if t < 0.0 || left <= 0.0 {
        return None;
    }
    Some(if t < LIFT {
        (t / LIFT * 4.0) as usize % 4
    } else if left < LOWER {
        (left / LOWER * 4.0) as usize % 4
    } else {
        4 + ((t - LIFT) / SHAKE * 4.0) as usize % 4
    })
}

impl Glory {
    /// Ce que fait cette personne, qui se trouve là, s'il se passe quelque chose.
    pub fn act(&self, u: &Unit, at: Vec2, now: f32) -> Option<Act> {
        if let Some(own) = self.feats.iter().find(|f| f.id == u.id) {
            return lifted(now - own.since - TURNS, HELD - TURNS).map(Act::Lift);
        }
        let free = u.idle() && !u.busy && u.foe.is_none() && u.carried().is_none();
        let near = self.feats.iter().find(|f| f.owner == livery(u) && f.at.distance(at) < CROWD).filter(|_| free)?;
        // Chacun à son tour, un peu après.
        let t = now - near.since - 0.35 - 0.5 * dice(u.id);
        Some(Act::Cheer(CHEER + frame(t, JUMP), lifted(t, CHEERS - 0.35)?, near.at))
    }

    /// L'instant commence-t-il ou dure-t-il pour lui ?
    pub fn holds(&self, id: u32, now: f32) -> bool {
        self.feats.iter().any(|f| f.id == id && now - f.since < HELD)
    }
}

/// Le retient à l'écran là où il s'est arrêté.
fn hold(time: Res<Time>, mut session: ResMut<Session>, mut glory: ResMut<Glory>) {
    let games = session.games;
    if glory.game != games {
        *glory = Glory { game: games, ..default() };
    }
    let now = time.elapsed_secs();
    glory.feats.retain(|f| now - f.since < CHEERS + 0.6);
    // On ne prend la main sur la partie que s'il se passe quelque chose.
    if glory.feats.is_empty() {
        return;
    }
    let Some(play) = &mut session.bypass_change_detection().play else { return };
    for f in glory.feats.iter().filter(|f| now - f.since < HELD) {
        let Some(u) = play.world.unit(f.id) else { continue };
        let off = f.at - between(play, u.id, (u.x, u.z));
        // Revenu d'ailleurs d'un coup : on ne l'attend plus.
        if off.length() < 6.0 {
            play.astray.insert(f.id, off);
        }
    }
}

fn begin(
    mut commands: Commands,
    (time, session, isle, eye): (Res<Time>, Res<Session>, Res<Isle>, Res<Eye>),
    (puffs, glitter): (Res<Puffs>, Res<Glitter>),
    mut glory: ResMut<Glory>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    for event in &play.events {
        let Event::Famed(id) = event else { continue };
        let Some(u) = play.unit(*id) else { continue };
        let at = seen(play, u);
        glory.feats.push(Feat { id: *id, owner: u.owner, at, since: time.elapsed_secs() });
        // De trop loin, on ne verrait que des points.
        if eye.far > 45.0 {
            continue;
        }
        let foot = vec3(at.x, relief.floor(at), at.y);
        puffs.ring(&mut commands, Fluff::Gold, foot, 0.26, 9);
        glitter.shower(&mut commands, foot, (0.42, 1.25), 34);
    }
}

// ------------------------------------------------------- les paillettes

/// De quoi faire tomber une pluie d'or.
#[derive(Resource)]
pub struct Glitter {
    look: (Mesh3d, MeshMaterial3d<crate::look::Paint>, bevy::mesh::MeshTag),
}

/// Une paillette : elle monte en tournant autour de lui, scintille, et s'éteint.
#[derive(Component)]
struct Spark {
    root: Vec3,
    turn: f32,
    wide: f32,
    high: f32,
    /// Son retard, puis sa durée.
    age: f32,
    life: f32,
    size: f32,
    seed: f32,
}

impl Glitter {
    /// Tant de paillettes autour de ce pied, sur ce rayon et cette hauteur.
    pub fn shower(&self, commands: &mut Commands, foot: Vec3, (wide, high): (f32, f32), count: u32) {
        for k in 0..count {
            let luck = |n: u32| dice(k * 11 + n);
            let spark = Spark {
                root: foot,
                turn: (k as f32 + luck(1)) / count as f32 * std::f32::consts::TAU * 3.0,
                wide: wide * (0.75 + 0.6 * luck(2)),
                high: high * (0.35 + 0.95 * luck(3)),
                age: -0.7 * luck(4),
                life: 1.3 + 1.1 * luck(5),
                size: 0.06 + 0.07 * luck(6) * luck(6),
                seed: luck(7),
            };
            let light = (NotShadowCaster, NotShadowReceiver);
            commands.spawn((spark, self.look.clone(), light, Transform::from_translation(foot).with_scale(Vec3::ZERO)));
        }
    }
}

fn prepare(mut commands: Commands, mut library: ResMut<Library>, mut meshes: ResMut<Assets<Mesh>>, paints: Res<Paints>) {
    let look = piece(&paints, library.mesh("legend:spark", &mut meshes), 0xff_ffff, 0xff_ffff);
    commands.insert_resource(Glitter { look });
}

fn twinkle(
    mut commands: Commands,
    time: Res<Time>,
    camera: Query<&Transform, (With<Lens>, Without<Spark>)>,
    mut all: Query<(Entity, &mut Spark, &mut Transform)>,
) {
    let facing = camera.single().map_or(Quat::IDENTITY, |c| c.rotation);
    let dt = time.delta_secs().min(0.05);
    for (e, mut s, mut at) in &mut all {
        s.age += dt;
        let t = s.age / s.life;
        if t >= 1.0 {
            commands.entity(e).despawn();
            continue;
        }
        if t <= 0.0 {
            continue;
        }
        let a = s.turn + 1.9 * t;
        let rise = 1.0 - (1.0 - t).powi(2);
        at.translation = s.root + vec3(a.sin() * s.wide, 0.08 + s.high * rise, a.cos() * s.wide);
        // Elle s'allume vite, scintille, et s'éteint sans disparaître d'un coup.
        let blink = 0.62 + 0.38 * (s.age * 17.0 + s.seed * 9.0).sin();
        at.scale = Vec3::splat(s.size * smooth(0.0, 0.12, t) * smooth(1.0, 0.55, t) * blink);
        at.rotation = facing * Quat::from_rotation_z(s.age * 1.6 + s.seed * 6.0);
    }
}

pub struct GloryPlugin;

impl Plugin for GloryPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Glory>()
            .add_systems(Startup, prepare)
            .add_systems(Update, hold.after(leisure::idle_away).before(Hand))
            .add_systems(Update, (begin, twinkle).chain().after(Hand).after(Posed));
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::{GameMap, Kind, MapSize, Setup};

    use super::*;
    use crate::game::Play;

    #[test]
    fn the_idle_cheer_a_new_legend() {
        let map = Arc::new(GameMap::generate(&Setup::new("GLOIRE", MapSize::Small, 2)));
        let mut play = Play::new(map, 0, false);
        let spot = play.world.units.iter().find(|u| u.owner == 0).map(|u| (u.x, u.z)).unwrap();
        let hero = play.world.enlist(0, (Kind::Warrior, sim::Biome::Meadow, 0), spot);
        let feat = Feat { id: hero, owner: 0, at: seen(&play, play.world.unit(hero).unwrap()), since: 0.0 };
        let glory = Glory { feats: vec![feat], game: 0 };
        let act = |id: u32, t: f32| {
            let u = play.world.unit(id).unwrap();
            glory.act(u, seen(&play, u), t)
        };
        // Il lève son arme, la tient, la baisse, et l'on n'en parle plus.
        let frames: Vec<usize> = (0..260)
            .filter_map(|k| match act(hero, k as f32 / 100.0) {
                Some(Act::Lift(frame)) => Some(frame),
                _ => None,
            })
            .collect();
        assert!((0..8).all(|k| frames.contains(&k)) && (frames[0], *frames.last().unwrap()) == (0, 0), "{frames:?}");
        assert_eq!(act(hero, HELD + 0.1), None);
        // Les siens tout près l'acclament, les autres n'en savent rien.
        let cheers = |owner: u8| {
            let crowd = play.world.units.iter().filter(|u| u.owner == owner && u.id != hero);
            crowd.filter(|u| matches!(act(u.id, 1.5), Some(Act::Cheer(pose, ..)) if pose >= CHEER)).count()
        };
        assert!(cheers(0) > 2 && cheers(1) == 0, "{} et {}", cheers(0), cheers(1));
    }
}
