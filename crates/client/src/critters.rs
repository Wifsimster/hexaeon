//! La petite vie : oiseaux, papillons, grenouilles, crabes et dauphins. Elle n'est là que pour les yeux.
//!
//! Rien ne s'en souvient : où en est chacun se lit dans l'heure et dans sa graine. On n'anime que ceux que l'on voit.

use std::f32::consts::{PI, TAU};

use bevy::prelude::*;
use sim::Biome;
use sim::terrain::Water;

use crate::beasts::{Beast, Gait};
use crate::eye::{Eye, Lens, Posed};
use crate::game::{Isle, Play, Session};
use crate::look::Paints;
use crate::look::library::{Library, piece};
use crate::relief::{Relief, dice, place, seed_at, unplace};
use crate::settings::Settings;
use crate::units::DETAIL;
use crate::wild::{Casts, frame};

/// Une petite bête, le coin où elle vit et ce qui la distingue de ses voisines.
#[derive(Component, Clone, Copy)]
struct Critter {
    who: Beast,
    home: Vec2,
    seed: u32,
    turn: f32,
    cast: (Gait, usize, bool),
}

/// Où elle est, vers où elle regarde, et son geste. La hauteur part du sol, ou de l'eau pour qui nage.
struct Act {
    at: Vec2,
    up: f32,
    way: Option<Vec2>,
    gait: Gait,
    part: f32,
}

/// Le bout de l'île que l'on regarde, un peu plus large que l'écran.
const AROUND: f32 = 1.15;
/// Au-delà, on ne voit plus une aile de papillon.
const TINY: f32 = 26.0;
/// Jusqu'où l'on vole, en part de la distance d'où l'on regarde.
const LOW: f32 = 0.2;
/// La mer porte un dauphin à cette distance du bord.
const DEEP: f32 = -3.2;

/// Combien de cases de terre pour une seule, et qui vit là. On en croise une ou deux à la fois, pas une nuée.
fn dwellers(ground: Biome) -> &'static [(Beast, u32)] {
    match ground {
        Biome::Meadow => &[(Beast::Butterfly, 38), (Beast::Songbird, 80), (Beast::Crow, 300)],
        Biome::Forest => &[(Beast::Songbird, 55), (Beast::Butterfly, 130), (Beast::Crow, 260)],
        Biome::Marsh => &[(Beast::Dragonfly, 36), (Beast::Frog, 48), (Beast::Heron, 110)],
        Biome::Mountain => &[(Beast::Eagle, 240), (Beast::Crow, 180)],
        Biome::Volcano => &[(Beast::Crow, 190), (Beast::Butterfly, 220)],
        Biome::Coast => &[(Beast::Crab, 34), (Beast::Gull, 80)],
    }
}

/// Qui dort l'hiver.
fn sleeps(who: Beast) -> bool {
    matches!(who, Beast::Butterfly | Beast::Dragonfly | Beast::Frog)
}

fn tiny(who: Beast) -> bool {
    sleeps(who) || matches!(who, Beast::Songbird | Beast::Crab)
}

/// Un endroit autour de chez elle, le même à chaque fois qu'on le demande.
fn nook(c: &Critter, k: u32, far: f32) -> Vec2 {
    let seed = c.seed.wrapping_add(k.wrapping_mul(7919));
    c.home + Vec2::from_angle(dice(seed) * TAU) * far * dice(seed ^ 0x5a5a).sqrt()
}

/// Le tour où l'on en est, et sa part écoulée.
fn turns(t: f32, long: f32) -> (u32, f32) {
    let k = (t / long).floor();
    (k as u32, t - k * long)
}

/// D'un perchoir au suivant : elle picore, puis s'envole en cloche. `stand` : est-ce un endroit où se poser ?
fn perch(c: &Critter, t: f32, (long, far, high): (f32, f32, f32), stand: &dyn Fn(Vec2) -> bool) -> Act {
    let speed = c.who.stride(Gait::Fly) / c.who.lasts(Gait::Fly);
    let (k, since) = turns(t, long);
    let spot = |k: u32| Some(nook(c, k, far)).filter(|p| stand(*p)).unwrap_or(c.home);
    let (from, to) = (spot(k), spot(k.wrapping_add(1)));
    let flight = (from.distance(to) / speed).max(0.6);
    let fly = since - (long - flight);
    if fly < 0.0 || from.distance(to) < 0.3 {
        let gait = if (since / 3.1 + dice(c.seed)).fract() < 0.55 { Gait::Graze } else { Gait::Rest };
        return Act { at: from, up: 0.0, way: None, gait, part: t / c.who.lasts(gait) };
    }
    let s = fly / flight;
    // Un petit trajet se fait au ras du sol.
    let up = high * (from.distance(to) / far).clamp(0.3, 1.0) * (PI * s).sin();
    Act { at: from.lerp(to, s), up, way: Some(to - from), gait: Gait::Fly, part: t / c.who.lasts(Gait::Fly) }
}

/// Elle tourne très haut, portée par le vent, et bat des ailes de temps en temps.
fn soar(c: &Critter, t: f32, (far, high): (f32, f32)) -> Act {
    let speed = c.who.stride(Gait::Glide) / c.who.lasts(Gait::Glide);
    let side = if dice(c.seed) < 0.5 { 1.0 } else { -1.0 };
    let a = side * t * speed / far;
    // Le cercle dérive un peu : elle ne repasse pas au même endroit.
    let drift = vec2((t * 0.031).sin(), (t * 0.023).cos()) * far * 0.6;
    let out = Vec2::from_angle(a);
    let gait = if (t / 6.5 + dice(c.seed ^ 9)).fract() < 0.72 { Gait::Glide } else { Gait::Fly };
    let up = high + 0.35 * (t * 0.4).sin();
    Act { at: c.home + drift + out * far, up, way: Some(out.perp() * side), gait, part: t / c.who.lasts(gait) }
}

fn act(c: &Critter, t: f32, stand: &dyn Fn(Vec2) -> bool) -> Option<Act> {
    let who = c.who;
    let t = t + dice(c.seed ^ 3) * 60.0;
    Some(match who {
        Beast::Butterfly => {
            let path =
                |t: f32| c.home + vec2((t * 0.62).sin() + 0.4 * (t * 1.7).sin(), (t * 0.47).cos() + 0.4 * (t * 2.1).cos()) * 0.9;
            let at = path(t);
            let up = 0.42 + 0.2 * (t * 1.3).sin() + 0.06 * (t * 7.0).sin();
            Act { at, up, way: Some(path(t + 0.1) - at), gait: Gait::Fly, part: t / who.lasts(Gait::Fly) }
        }
        // Immobile dans l'air, puis ailleurs d'un trait.
        Beast::Dragonfly => {
            let (k, since) = turns(t, 1.9);
            let (from, to) = (nook(c, k, 1.6), nook(c, k + 1, 1.6));
            let s = ((since - 1.45) / 0.45).clamp(0.0, 1.0);
            let s = s * s * (3.0 - 2.0 * s);
            let way = Some(to - from);
            let up = 0.38 + 0.03 * (t * 5.0).sin();
            Act { at: from.lerp(to, s), up, way, gait: Gait::Fly, part: t / who.lasts(Gait::Fly) }
        }
        Beast::Songbird => perch(c, t, (13.0, 3.0, 1.5), stand),
        Beast::Crow => perch(c, t, (21.0, 5.5, 2.4), stand),
        Beast::Heron => perch(c, t, (46.0, 7.0, 2.6), stand),
        Beast::Eagle => soar(c, t, (5.5, 4.6)),
        Beast::Gull => soar(c, t, (3.6, 2.7)),
        // Un bond dans un sens, un bond dans l'autre.
        Beast::Frog => {
            let (k, since) = turns(t, 4.7);
            let way = Vec2::from_angle(dice(c.seed ^ 5) * TAU) * who.stride(Gait::Run);
            let (from, way) = if k.is_multiple_of(2) { (c.home, way) } else { (c.home + way, -way) };
            // Elle se tourne d'abord.
            let s = (since - 1.2) / who.lasts(Gait::Run);
            let hops = (0.0..1.0).contains(&s);
            let (gait, part) = if hops { (Gait::Run, s) } else { (Gait::Rest, t / who.lasts(Gait::Rest)) };
            Act { at: from + way * s.clamp(0.0, 1.0), up: 0.0, way: Some(way), gait, part }
        }
        Beast::Crab => {
            let (k, since) = turns(t, 7.0);
            let way = Vec2::from_angle(dice(c.seed ^ 5) * TAU);
            let way = if k.is_multiple_of(2) { way } else { -way };
            let speed = who.stride(Gait::Walk) / who.lasts(Gait::Walk);
            let walk = 3.4;
            let half = speed * walk / 2.0;
            let gone = (since.min(walk) * speed) - half;
            let gait = if since < walk { Gait::Walk } else { Gait::Rest };
            Act { at: c.home + way * gone, up: 0.0, way: Some(way), gait, part: since / who.lasts(gait) }
        }
        // Deux ou trois sauts, puis on ne la voit plus pendant un moment.
        Beast::Dolphin => {
            let (k, since) = turns(t, 13.0);
            let leaps = 2.0 + (dice(c.seed ^ k) * 2.0).floor();
            let part = since / who.lasts(Gait::Run);
            if part >= leaps {
                return None;
            }
            let way = Vec2::from_angle(dice(c.seed ^ 5) * TAU + k as f32 * 2.4);
            let at = c.home + way * who.stride(Gait::Run) * (part - leaps / 2.0);
            Act { at, up: 0.0, way: Some(way), gait: Gait::Run, part }
        }
        _ => return None,
    })
}

/// Peuple l'île que l'on vient d'ouvrir.
fn settle(play: &Play, relief: &Relief) -> Vec<Critter> {
    let terrain = &play.world.map.terrain;
    let mut all = Vec::new();
    let mut add = |who: Beast, home: Vec2, seed: u32| {
        all.push(Critter { who, home, seed, turn: dice(seed ^ 1) * TAU, cast: (Gait::Rest, 0, false) });
    };
    for cell in 0..terrain.grid.len() {
        let (x, z) = terrain.grid.center(cell);
        let home = place(&play.world.map, x, z);
        let seed = seed_at(home);
        if terrain.water[cell] == Water::Ocean {
            // Tout son bond doit tenir dans l'eau profonde.
            let open = |a: u32| relief.coast(home + Vec2::from_angle(a as f32 / 8.0 * TAU) * 4.0) < DEEP;
            if dice(seed) * 90.0 < 1.0 && (0..8).all(open) {
                add(Beast::Dolphin, home, seed);
            }
            continue;
        }
        if !terrain.walkable(cell) {
            continue;
        }
        for (k, (who, rare)) in dwellers(terrain.biome[cell]).iter().enumerate() {
            let seed = seed.wrapping_add(k as u32 * 104_729);
            if dice(seed) * (*rare as f32) < 1.0 {
                add(*who, home, seed);
            }
        }
    }
    all
}

#[allow(clippy::too_many_arguments)]
fn live(
    mut commands: Commands,
    mut clock: Local<f32>,
    mut game: Local<u32>,
    (time, session, isle, eye, settings): (Res<Time>, Res<Session>, Res<Isle>, Res<Eye>, Res<Settings>),
    (paints, library): (Res<Paints>, Res<Library>),
    (mut casts, mut meshes): (ResMut<Casts>, ResMut<Assets<Mesh>>),
    mut all: Query<(Entity, &mut Critter, &mut Mesh3d, &mut Transform, &mut Visibility), Without<Lens>>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        all.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        *game = 0;
        return;
    };
    // En qualité légère, on s'en passe.
    if *game != session.games || settings.details.grass < 2 {
        all.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        *game = 0;
        if settings.details.grass < 2 {
            return;
        }
        *game = session.games;
        for c in settle(play, relief) {
            let mesh = casts.get((c.who, c.seed as usize % Beast::LOOKS, Gait::Rest, 0, true), &library, &mut meshes);
            commands.spawn((c, piece(&paints, mesh, 0xff_ffff, 0xff_ffff), Transform::default(), Visibility::Hidden));
        }
        return;
    }
    *clock += time.delta_secs();
    let dt = time.delta_secs().min(0.1);
    let (light, winter) = (eye.far > DETAIL, play.world.winter());
    let stand = |p: Vec2| {
        let (x, z) = unplace(&play.world.map, p);
        relief.coast(p) > 0.3 && play.world.land.free(x, z)
    };
    for (_, mut c, mut mesh, mut at, mut seen) in &mut all {
        let near = c.home.distance(eye.at) < eye.far * AROUND && !(winter && sleeps(c.who)) && !(eye.far > TINY && tiny(c.who));
        let shown = near.then(|| act(&c, *clock, &stand)).flatten().filter(|act| {
            let (x, z) = unplace(&play.world.map, act.at);
            play.knows(x, z)
        });
        let Some(act) = shown else {
            seen.set_if_neq(Visibility::Hidden);
            continue;
        };
        let was = *seen == Visibility::Hidden;
        seen.set_if_neq(Visibility::Inherited);
        if let Some(way) = act.way.filter(|w| w.length_squared() > 1e-6) {
            let gap = (way.x.atan2(way.y) - c.turn + PI).rem_euclid(TAU) - PI;
            c.turn += if was { gap } else { gap * (1.0 - (-7.0 * dt).exp()) };
        }
        let cast = (act.gait, frame(c.who, act.gait, act.part), light);
        if cast != c.cast || was {
            c.cast = cast;
            mesh.0 = casts.get((c.who, c.seed as usize % Beast::LOOKS, cast.0, cast.1, light), &library, &mut meshes);
        }
        let ground = if c.who == Beast::Dolphin { 0.0 } else { relief.floor(act.at) };
        // Quand on regarde de près, les rapaces descendent : ils passeraient devant l'œil.
        let up = act.up.min(eye.far * LOW);
        *at = Transform::from_xyz(act.at.x, ground + up, act.at.y).with_rotation(Quat::from_rotation_y(c.turn));
    }
}

pub struct CrittersPlugin;

impl Plugin for CrittersPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, live.after(Posed));
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::{GameMap, MapSize, Setup};

    use super::*;

    #[test]
    fn small_life_is_everywhere_and_never_jumps() {
        let mut kinds = std::collections::HashSet::new();
        for k in 0..6 {
            let map = Arc::new(GameMap::generate(&Setup::new(format!("OISEAU{k}"), MapSize::Small, 2)));
            let relief = Relief::new(&map);
            let play = Play::new(map, 0, false);
            let all = settle(&play, &relief);
            assert!((15..100).contains(&all.len()), "{}", all.len());
            for c in &all {
                if !kinds.insert(c.who) {
                    continue;
                }
                const STEP: f32 = 1.0 / 60.0;
                let mut last: Option<Vec3> = None;
                for n in 0..60 * 100 {
                    let act = act(c, n as f32 * STEP, &|_| true);
                    let now = act.as_ref().map(|a| {
                        assert!(c.who.frames(a.gait) > 0, "{:?} ne connaît pas {:?}", c.who, a.gait);
                        vec3(a.at.x, a.up, a.at.y)
                    });
                    if let (Some(last), Some(now)) = (last, now) {
                        assert!(last.distance(now) < 0.16, "{:?} saute de {last} à {now}", c.who);
                    }
                    last = now;
                }
            }
        }
        assert!(kinds.len() >= 9, "{kinds:?}");
    }
}
