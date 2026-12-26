//! Les cavaliers : une bête de chaque terrain, harnachée à la mode de son époque, et quelqu'un dessus. Deux maillages, l'un
//! sur l'autre : qui est en selle suit le dos de sa bête, et tombe de son côté quand elle s'écroule.

use std::collections::HashMap;
use std::f32::consts::TAU;

use bevy::prelude::*;
use sim::{Biome, Event, Fame, Kind, Make, Unit};

use crate::beasts::{Beast, Gait, Part, Steed};
use crate::camp::{self, Bearer, livery};
use crate::eye::{Eye, Lens, Posed};
use crate::folk::{COUCHED, EQUESTRIAN, LIFTED, LOOKS, RIDING, SEATED, SKINS, THROWN, THRUST, WORK, rein, reins, rider};
use crate::game::{Isle, Play, Session};
use crate::glory::{Act, Glory};
use crate::hand::{Hand, Picked};
use crate::look::Paints;
use crate::look::library::{Library, Model, piece};
use crate::look::snow::Weather;
use crate::marks::{Ink, Marks};
use crate::palette::TEAMS;
use crate::puff::{Fluff, Puffs};
use crate::relief::dice;
use crate::settings::Settings;
use crate::town::stand;
use crate::units::{BACK, DETAIL, health_bar, seen, spot, to_turn};
use crate::wild;

/// Au-delà de cette vitesse, en rayons d'hexagone par seconde, elle galope.
const GALLOP: f32 = 1.7;
/// Les hanches, au-dessus du siège.
const HIPS: f32 = 0.052;
/// Plus loin que cela, on ne verrait plus la poussière.
const CLOUDY: f32 = 32.0;

/// Comment on monte une bête, dans le repère de la pièce qui porte la selle et dans celui de sa tête.
struct Saddle {
    seat: Vec3,
    /// Les cuisses, puis les mollets : vers le dehors, vers l'avant.
    legs: [Vec2; 2],
    /// Là où s'attachent les rênes, d'un côté ; l'autre est en face.
    bit: Vec3,
    /// Le flanc du cou qu'elles contournent, dans le repère du cou.
    by: Vec3,
}

/// Prairie, forêt, marais, montagne, volcan, côte.
const SADDLES: [Saddle; 6] = [
    Saddle {
        seat: vec3(0.0, 0.34, 0.08),
        legs: [vec2(1.15, 0.35), vec2(0.95, -0.1)],
        bit: vec3(0.092, -0.036, 0.205),
        by: vec3(0.2, 0.2, -0.02),
    },
    Saddle {
        seat: vec3(0.0, 0.2, 0.05),
        legs: [vec2(1.0, 0.45), vec2(0.62, -0.1)],
        bit: vec3(0.05, -0.002, 0.148),
        by: vec3(0.1, 0.2, 0.0),
    },
    Saddle {
        seat: vec3(0.0, 0.325, 0.06),
        legs: [vec2(1.1, 0.4), vec2(0.8, -0.1)],
        bit: vec3(0.072, -0.03, 0.205),
        by: vec3(0.15, 0.2, -0.01),
    },
    Saddle {
        seat: vec3(0.0, 0.18, 0.045),
        legs: [vec2(1.05, 0.4), vec2(0.7, -0.1)],
        bit: vec3(0.055, -0.004, 0.132),
        by: vec3(0.09, 0.15, 0.0),
    },
    Saddle {
        seat: vec3(0.0, 0.205, 0.052),
        legs: [vec2(1.1, 0.4), vec2(0.8, -0.1)],
        bit: vec3(0.085, -0.005, 0.13),
        by: vec3(0.1, 0.05, 0.06),
    },
    Saddle {
        seat: vec3(0.0, 0.3, -0.025),
        legs: [vec2(0.95, 1.05), vec2(0.5, 0.3)],
        bit: vec3(0.06, 0.03, 0.0),
        by: vec3(0.0, 0.0, 0.0),
    },
];

/// L'image de son pas où chaque bête lève le plus haut une patte de devant.
const STRIDES: [usize; 6] = [5, 5, 4, 5, 4, 3];

/// De quoi reconnaître une bête : son terrain, son époque, son mouvement, l'image, la version légère.
type Mount = (Biome, u8, Gait, usize, bool);
/// Et qui la monte : l'époque, le terrain de sa bête, son visage et son exploit, sa pose, la version légère.
type Seat = (u8, Biome, Face, usize, bool);
/// Un visage, et ce qui l'a rendu célèbre.
type Face = (usize, Option<Fame>);

/// Les assemblages déjà faits.
#[derive(Resource, Default)]
struct Casts {
    mounts: HashMap<Mount, Handle<Mesh>>,
    seats: HashMap<Seat, Handle<Mesh>>,
}

impl Casts {
    fn mount(&mut self, of: Mount, library: &Library, meshes: &mut Assets<Mesh>) -> Handle<Mesh> {
        self.mounts.entry(of).or_insert_with(|| meshes.add(mount(library, of).mesh())).clone()
    }

    fn seat(&mut self, of: Seat, library: &Library, meshes: &mut Assets<Mesh>) -> Handle<Mesh> {
        let (age, ground, (look, fame), pose, light) = of;
        let make = || meshes.add(rider(library, (age, look, fame), SADDLES[ground as usize].legs, pose, light).mesh());
        self.seats.entry(of).or_insert_with(make).clone()
    }
}

/// La pose du cavalier, d'après ce que fait sa bête. Leurs deux coups portent au même instant.
fn astride(gait: Gait, frame: usize) -> usize {
    match gait {
        Gait::Run => RIDING,
        // Celui de la bête porte à la moitié du geste, celui de la lance un peu plus loin.
        Gait::Strike => THRUST + (frame * WORK / 10 + 1) % WORK,
        Gait::Fall => THROWN,
        _ => SEATED,
    }
}

/// Là où l'on est assis, à cette image. Le corps ne suit qu'à moitié le dos qui ondule. Quand la bête tombe, on est jeté de
/// l'autre côté, et l'on reste sur le dos.
fn perch(steed: Steed, parts: &[Part], gait: Gait, frame: usize) -> Transform {
    let back = parts[0].1;
    let hips = back.transform_point(SADDLES[steed.0 as usize].seat) + back.rotation * Vec3::Y * HIPS;
    let sat = Transform::from_translation(hips).with_rotation(Quat::IDENTITY.slerp(back.rotation, 0.5));
    if gait != Gait::Fall {
        return sat;
    }
    let f = frame as f32 / (steed.pace(gait).0 - 1) as f32;
    let t = (f / 0.75).min(1.0);
    let rest = rested(steed);
    let laid = Quat::from_mat3(&Mat3::from_cols(Vec3::Z, Vec3::X, Vec3::Y));
    let from = Vec3::Y * rest;
    // Assez loin pour qu'elle ne le cache pas.
    let far = if matches!(steed.0, Biome::Meadow | Biome::Marsh) { 0.88 } else { 0.64 };
    let to = vec3(far, 0.1, 0.12);
    let arc = Vec3::Y * (0.9 * t * (1.0 - t));
    Transform::from_translation(from.lerp(to, t) + arc).with_rotation(Quat::IDENTITY.slerp(laid, t * t * (3.0 - 2.0 * t)))
}

/// La hauteur des hanches quand la bête ne bouge pas.
fn rested(steed: Steed) -> f32 {
    [1.23, 0.79, 1.27, 0.86, 0.86, 0.6][steed.0 as usize]
}

/// Le sommet du crâne de qui la monte.
pub fn crown(ground: Biome) -> f32 {
    rested(Steed(ground)) + 0.86
}

/// La bête et son harnais.
fn tacked(library: &Library, parts: &[Part], (ground, age, light): (Biome, u8, bool)) -> Model {
    let steed = Steed(ground);
    let far = if light { "~" } else { "" };
    let mut all = Model::default();
    for (piece, at) in parts {
        all.add(library.model(&format!("beast:{}:{piece}0{far}", steed.name())), *at, None);
        let tack = format!("tack:{}:{piece}@{}{far}", steed.name(), age + 1);
        if library.has(&tack) {
            all.add(library.model(&tack), *at, None);
        }
    }
    all
}

/// Avec ses rênes, en un seul modèle.
fn mount(library: &Library, (ground, age, gait, frame, light): Mount) -> Model {
    let steed = Steed(ground);
    let parts = steed.parts(library, gait, frame);
    let far = if light { "~" } else { "" };
    let mut all = tacked(library, &parts, (ground, age, light));
    if gait != Gait::Fall {
        let saddle = &SADDLES[ground as usize];
        let hand = perch(steed, &parts, gait, frame) * reins(astride(gait, frame));
        let find = |name: &str| parts.iter().find(|(piece, _)| *piece == name).map(|p| p.1);
        // Le crabe n'a pas de cou : elles vont droit au pied de ses yeux.
        let head = find("head").or(find("eyes")).unwrap_or_default();
        for side in [-1.0, 1.0] {
            let bit = head * (saddle.bit * vec3(side, 1.0, 1.0));
            let by = find("neck").map(|neck| neck * (saddle.by * vec3(side, 1.0, 1.0)));
            for (from, to) in by.map_or(vec![(hand, bit)], |by| vec![(hand, by), (by, bit)]) {
                let (name, at) = rein(age, from, to);
                all.add(library.model(&format!("{name}{far}")), at, None);
            }
        }
    }
    all
}

/// Un cavalier entier, à une image de son mouvement.
pub fn posed(library: &Library, (ground, age, (look, fame)): (Biome, u8, Face), gait: Gait, frame: usize, light: bool) -> Model {
    let steed = Steed(ground);
    let mut all = mount(library, (ground, age, gait, frame, light));
    let on = perch(steed, &steed.parts(library, gait, frame), gait, frame);
    all.add(&rider(library, (age, look, fame), SADDLES[ground as usize].legs, astride(gait, frame), light), on, None);
    all
}

/// Un cavalier et sa bête comme on les sculpte : elle avance une patte, il lève la main de son exploit, sans rênes.
pub fn statue(library: &Library, (ground, age, (look, fame)): (Biome, u8, Face), light: bool) -> Model {
    let steed = Steed(ground);
    let (gait, frame) = (Gait::Walk, STRIDES[ground as usize]);
    let parts = steed.parts(library, gait, frame);
    let mut all = tacked(library, &parts, (ground, age, light));
    let pose = EQUESTRIAN + fame.map_or(0, |fame| fame as usize);
    let man = rider(library, (age, look, fame), SADDLES[ground as usize].legs, pose, light);
    all.add(&man, perch(steed, &parts, gait, frame), None);
    all
}

/// Un cavalier entier, à l'arrêt.
pub fn whole(library: &Library, ground: Biome, age: usize) -> Model {
    posed(library, (ground, age as u8, (0, None)), Gait::Rest, 0, false)
}

/// Un cavalier que l'on montre.
#[derive(Component)]
struct Mounted {
    id: u32,
    owner: u8,
    look: usize,
    turn: f32,
    /// Sa vitesse, lissée, et où en est son mouvement, en cycles.
    pace: f32,
    beat: f32,
    of: Mount,
    seat: Seat,
    rider: Entity,
}

/// Qui est dessus.
#[derive(Component)]
struct Seated;

/// Une bête et son cavalier qui viennent de tomber : depuis combien de secondes.
#[derive(Component)]
struct Fallen(f32);

/// Elle souffle, sans bouger de là.
fn still(u: &Unit, body: &mut Mounted, dt: f32) -> (Gait, usize) {
    let (frames, lasts, _) = Steed(u.ground).pace(Gait::Rest);
    body.beat += dt / lasts;
    (Gait::Rest, (body.beat.fract() * frames as f32) as usize % frames)
}

/// Ce que fait la bête.
fn doing(u: &Unit, body: &mut Mounted, (gone, dt, now): (f32, f32, f32)) -> (Gait, usize) {
    let steed = Steed(u.ground);
    let gait = if u.busy && u.foe.is_some() {
        Gait::Strike
    } else if gone > 0.0 {
        // Un peu de marge entre les deux, pour ne pas hésiter.
        let quick = if body.of.2 == Gait::Run { GALLOP - 0.3 } else { GALLOP };
        if body.pace > quick { Gait::Run } else { Gait::Walk }
    } else if u.foe.is_none() && steed.pace(Gait::Graze).0 > 0 && (now / 6.0 + u.id as f32 * 0.61).sin() > 0.45 {
        Gait::Graze
    } else {
        Gait::Rest
    };
    let (frames, lasts, stride) = steed.pace(gait);
    match gait {
        // Le coup porte au milieu du geste, quand l'attente recommence.
        Gait::Strike => body.beat = 1.5 - f32::from(u.cool) / f32::from(u.rest()),
        Gait::Walk | Gait::Run => body.beat += gone / stride,
        _ => body.beat += dt / lasts,
    }
    (gait, (body.beat.fract() * frames as f32) as usize % frames)
}

#[allow(clippy::too_many_arguments, clippy::type_complexity)]
fn show(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    (isle, eye, settings, weather): (Res<Isle>, Res<Eye>, Res<Settings>, Res<Weather>),
    (picked, glory, paints, library, puffs): (Res<Picked>, Res<Glory>, Res<Paints>, Res<Library>, Res<Puffs>),
    (mut casts, mut meshes, mut marks): (ResMut<Casts>, ResMut<Assets<Mesh>>, ResMut<Marks>),
    mut bodies: Query<(Entity, &mut Mounted, &mut Mesh3d, &mut Transform), (Without<Lens>, Without<Seated>)>,
    mut seats: Query<(&mut Mesh3d, &mut Transform), (With<Seated>, Without<Lens>)>,
    camera: Query<&Transform, With<Lens>>,
) {
    let (Some(play), Some(relief), Ok(camera)) = (&session.play, &isle.relief, camera.single()) else {
        bodies.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    let (dt, now) = (time.delta_secs().min(0.1), time.elapsed_secs());
    let light = eye.far > DETAIL;
    let ease = |rate: f32| 1.0 - (-rate * dt).exp();
    let (mut known, mut turns) = (Vec::new(), Vec::new());
    for (e, mut body, mut mesh, mut at) in &mut bodies {
        // Une autre partie a pu commencer avec les mêmes numéros.
        let same = |u: &&Unit| (livery(u), u.kind, u.ground) == (body.owner, Kind::Rider, body.of.0);
        let Some(u) = play.someone(body.id).filter(same) else {
            turns.push((body.id, body.turn));
            if play.events.iter().any(|event| matches!(event, Event::Died(u) if u.id == body.id)) {
                puffs.ring(&mut commands, Fluff::Dust, at.translation, 0.3, 8);
                commands.entity(e).remove::<Mounted>().insert(Tumble(body.of, body.seat, body.rider)).insert(Fallen(0.0));
            } else {
                commands.entity(e).despawn();
            }
            continue;
        };
        known.push(body.id);
        let to = seen(play, u);
        let step = to - at.translation.xz();
        let gone = step.length();
        let strays = play.astray.contains_key(&u.id);
        let jumped = gone > 2.0;
        let moving = (u.goal.is_some() || strays) && gone > 0.0005 && !jumped;
        let gone = if moving { gone } else { 0.0 };
        if dt > 0.0 {
            body.pace += (gone / dt - body.pace) * ease(8.0);
        }
        // Un instant de gloire passe avant tout le reste : voir `glory`.
        let held = glory.holds(u.id, now);
        let (feat, toward) = match glory.act(u, to, now) {
            Some(Act::Cheer(_, frame, hero)) if !moving => (Some(LIFTED + frame), Some(hero)),
            Some(Act::Lift(frame)) => (Some(LIFTED + frame), Some(camera.translation.xz())),
            _ if held => (Some(SEATED), Some(camera.translation.xz())),
            _ => (None, u.foe.filter(|_| u.busy).and_then(|on| spot(play, on))),
        };
        let toward = toward.map(|p| p - to);
        let want = toward.filter(|way| way.length_squared() > 1e-4).or(moving.then_some(step)).map(|way| way.x.atan2(way.y));
        if let Some(want) = want {
            body.turn += to_turn(body.turn, want) * ease(10.0);
        }
        let was = body.beat;
        let (gait, frame) = if feat.is_some() { still(u, &mut body, dt) } else { doing(u, &mut body, (gone, dt, now)) };
        let of = (u.ground, u.age, gait, frame, light);
        // Lancé sur quelqu'un, on baisse la lance.
        let couched = gait == Gait::Run && u.foe.is_some();
        let pose = feat.unwrap_or(if couched { COUCHED } else { astride(gait, frame) });
        let seat = (u.age, u.ground, (body.look, u.fame), pose, light);
        if (of, seat) != (body.of, body.seat) {
            let steed = Steed(u.ground);
            if let Ok((mut on, mut sat)) = seats.get_mut(body.rider) {
                *sat = perch(steed, &steed.parts(&library, gait, frame), gait, frame);
                if seat != body.seat {
                    on.0 = casts.seat(seat, &library, &mut meshes);
                }
            }
            if of != body.of {
                mesh.0 = casts.mount(of, &library, &mut meshes);
            }
            (body.of, body.seat) = (of, seat);
        }
        let floor = relief.floor(to);
        let y = if jumped { floor } else { at.translation.y + (floor - at.translation.y) * ease(16.0) };
        *at = Transform::from_xyz(to.x, y, to.y).with_rotation(Quat::from_rotation_y(body.turn));
        // Au galop, chaque foulée soulève un peu de terre, ou de neige.
        if gait == Gait::Run && eye.far < CLOUDY && was.floor() != body.beat.floor() && relief.height(to) > 0.05 {
            let odd = |k: u32| dice(u.id * 31 + body.beat as u32 * 7 + k) - 0.5;
            let back = at.rotation * Vec3::NEG_Z;
            let fluff = if weather.snow > 0.4 { Fluff::White } else { Fluff::Trail };
            let from = at.translation + back * 0.4 + vec3(odd(1) * 0.3, 0.06, odd(2) * 0.3);
            puffs.one(&mut commands, fluff, from, back * 0.4 + Vec3::Y * 0.35, (0.16 + 0.1 * odd(3), 0.7));
        }

        let chosen = picked.units.contains(&u.id);
        if chosen {
            marks.ring(relief, to, 0.56, Ink::White);
        }
        health_bar(&mut marks, (camera, &settings, play), u, chosen, vec3(to.x, y + crown(u.ground), to.y));
    }
    for u in play.crowd().filter(|u| u.kind == Kind::Rider && !known.contains(&u.id)) {
        let (to, steed, look) = (seen(play, u), Steed(u.ground), u.id as usize % LOOKS);
        let (of, seat) = ((u.ground, u.age, Gait::Rest, 0, light), (u.age, u.ground, (look, u.fame), SEATED, light));
        let (team, skin) = (TEAMS[usize::from(livery(u))], SKINS[(u.id as usize * 7 + 1) % SKINS.len()]);
        let turn = turns.iter().find(|t| t.0 == u.id).map_or_else(|| camp::stance(play, u), |t| t.1);
        let on = perch(steed, &steed.parts(&library, Gait::Rest, 0), Gait::Rest, 0);
        let rider = commands.spawn((Seated, piece(&paints, casts.seat(seat, &library, &mut meshes), team, skin), on)).id();
        if let Some(bearer) = Bearer::of(u, BACK, 1.0) {
            commands.entity(rider).insert(bearer);
        }
        let body = Mounted { id: u.id, owner: livery(u), look, turn, pace: 0.0, beat: dice(u.id), of, seat, rider };
        let root = (
            body,
            piece(&paints, casts.mount(of, &library, &mut meshes), team, SKINS[0]),
            Transform::from_xyz(to.x, relief.floor(to), to.y).with_rotation(Quat::from_rotation_y(turn)),
        );
        commands.spawn(root).add_child(rider);
    }
}

/// Ce qu'il faut pour les montrer en train de tomber.
#[derive(Component)]
struct Tumble(Mount, Seat, Entity);

/// La bête se couche, son cavalier roule plus loin, puis la terre les reprend.
#[allow(clippy::type_complexity)]
fn fall(
    mut commands: Commands,
    (time, session, library): (Res<Time>, Res<Session>, Res<Library>),
    (mut casts, mut meshes): (ResMut<Casts>, ResMut<Assets<Mesh>>),
    mut all: Query<(Entity, &mut Fallen, &mut Tumble, &mut Mesh3d, &mut Transform), Without<Seated>>,
    mut seats: Query<(&mut Mesh3d, &mut Transform), With<Seated>>,
    mut game: Local<u32>,
) {
    let turned = session.turned(&mut game);
    for (e, mut fallen, mut tumble, mut mesh, mut at) in &mut all {
        fallen.0 += time.delta_secs();
        let Tumble((ground, age, ..), seat, rider) = *tumble;
        let steed = Steed(ground);
        let (frames, lasts, _) = steed.pace(Gait::Fall);
        let frame = ((fallen.0 / lasts * frames as f32) as usize).min(frames - 1);
        let of = (ground, age, Gait::Fall, frame, tumble.0.4);
        if of != tumble.0 {
            mesh.0 = casts.mount(of, &library, &mut meshes);
            if let Ok((mut on, mut sat)) = seats.get_mut(rider) {
                *sat = perch(steed, &steed.parts(&library, Gait::Fall, frame), Gait::Fall, frame);
                on.0 = casts.seat((seat.0, seat.1, seat.2, THROWN, seat.4), &library, &mut meshes);
            }
            tumble.0 = of;
        }
        if fallen.0 > 4.0 {
            at.translation.y -= time.delta_secs() * 0.25;
        }
        if fallen.0 > 6.5 || turned {
            commands.entity(e).despawn();
        }
    }
}

// ------------------------------------------------------- l'enclos

/// Le milieu de la piste d'un enclos, et la hauteur de son sol, en rayons d'hexagone.
const TRACK: f32 = 0.196;
/// Le rayon du rond qu'y fait la bête.
const LAP: f32 = 0.27;

fn deck(ground: Biome, age: u8) -> f32 {
    match (ground, age) {
        (Biome::Marsh, _) => [0.09, 0.06, 0.069, 0.073, 0.066, 0.056][usize::from(age).min(5)],
        (_, 5) => 0.05,
        _ => 0.044,
    }
}

/// La jeune bête d'un enclos : on l'y dresse.
#[derive(Component)]
struct Colt {
    den: u32,
    cast: (Beast, usize, Gait, usize, bool),
}

/// Celle de ce terrain, son allure, et de combien on l'agrandit.
fn colt(ground: Biome) -> (Beast, usize, f32) {
    match ground {
        Biome::Meadow => (Beast::Aurochs, 2, 1.0),
        Biome::Forest => (Beast::Deer, 2, 1.0),
        Biome::Marsh => (Beast::Moose, 2, 1.0),
        Biome::Mountain => (Beast::Ibex, 2, 1.15),
        Biome::Volcano => (Beast::Lizard, 0, 1.3),
        Biome::Coast => (Beast::Crab, 0, 2.2),
    }
}

/// Elle se repose, broute un peu, puis fait un bout de tour : ce qu'elle fait, l'image, et où elle en est du rond.
fn stroll(who: Beast, size: f32, id: u32, now: f32) -> (Gait, usize, f32) {
    let stride = who.stride(Gait::Walk) * size;
    let pace = stride / who.lasts(Gait::Walk);
    // Chaque ronde dure tant de temps d'arrêt, puis tant de marche.
    let (still, walk) = (7.0, 5.0);
    let now = now + dice(id) * 60.0;
    let (lap, t) = ((now / (still + walk)).floor(), now % (still + walk));
    let gone = (lap * walk + (t - still).max(0.0)) * pace;
    let (gait, part) = if t > still {
        (Gait::Walk, gone / stride)
    } else {
        let gait = if t > 2.5 && who.frames(Gait::Graze) > 0 { Gait::Graze } else { Gait::Rest };
        (gait, t / who.lasts(gait))
    };
    (gait, wild::frame(who, gait, part), (gone / LAP) % TAU)
}

#[allow(clippy::too_many_arguments)]
fn tame(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    (isle, eye, paints, library): (Res<Isle>, Res<Eye>, Res<Paints>, Res<Library>),
    (mut casts, mut meshes): (ResMut<wild::Casts>, ResMut<Assets<Mesh>>),
    mut colts: Query<(Entity, &mut Colt, &mut Mesh3d, &mut Transform)>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        colts.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    let light = eye.far > DETAIL;
    let settled = |play: &Play, id: u32| play.building(id).filter(|b| b.make == Make::Den && b.done()).is_some();
    let place = |b: &sim::Building| {
        let (who, look, size) = colt(b.ground);
        let (gait, frame, turn) = stroll(who, size, b.id, time.elapsed_secs());
        let mut home = stand(relief, play, (b.x, b.z), b.turn);
        home.scale = Vec3::ONE;
        let round = Quat::from_rotation_y(turn);
        let on = vec3(0.0, deck(b.ground, b.age), TRACK) + round * Vec3::NEG_X * LAP;
        let at = home * Transform::from_translation(on).with_rotation(round).with_scale(Vec3::splat(size));
        ((who, look, gait, frame, light), at)
    };
    let mut known = Vec::new();
    for (e, mut c, mut mesh, mut at) in &mut colts {
        let Some(b) = play.building(c.den).filter(|b| settled(play, b.id) && colt(b.ground).0 == c.cast.0) else {
            commands.entity(e).despawn();
            continue;
        };
        known.push(b.id);
        let (cast, to) = place(b);
        *at = to;
        if cast != c.cast {
            (c.cast, mesh.0) = (cast, casts.get(cast, &library, &mut meshes));
        }
    }
    for b in play.buildings().filter(|b| settled(play, b.id) && !known.contains(&b.id)) {
        let (cast, at) = place(b);
        let look = piece(&paints, casts.get(cast, &library, &mut meshes), 0xff_ffff, 0xff_ffff);
        commands.spawn((Colt { den: b.id, cast }, look, at));
    }
}

pub struct RidersPlugin;

impl Plugin for RidersPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Casts>().add_systems(Update, (show.after(Hand).after(Posed), fall, tame));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const GAITS: [Gait; 6] = [Gait::Rest, Gait::Graze, Gait::Walk, Gait::Run, Gait::Strike, Gait::Fall];

    /// Le siège ne saute pas d'une image à l'autre, et la main reste assez près du mors.
    #[test]
    fn riders_stay_in_the_saddle() {
        let library = Library::default();
        for ground in Biome::ALL {
            let steed = Steed(ground);
            for gait in GAITS {
                let frames = steed.pace(gait).0;
                let sat: Vec<Transform> = (0..frames).map(|k| perch(steed, &steed.parts(&library, gait, k), gait, k)).collect();
                for pair in sat.windows(2) {
                    let jump = pair[0].translation.distance(pair[1].translation);
                    assert!(jump < 0.3, "{ground:?} {gait:?} : {jump}");
                }
                if gait != Gait::Fall {
                    let high = sat.iter().map(|t| t.translation.y).sum::<f32>() / frames as f32;
                    assert!((high - rested(steed)).abs() < 0.2, "{ground:?} {gait:?} : {high}");
                }
            }
        }
    }

    /// Chaque époque et chaque terrain ont leur harnais, et tout s'assemble, de près et de loin.
    #[test]
    fn every_rider_is_dressed_for_its_land_and_epoch() {
        let library = Library::default();
        for ground in Biome::ALL {
            for age in 0..6 {
                assert!(whole(&library, ground, age).points().count() > 3000, "{ground:?} {age}");
                let far = posed(&library, (ground, age as u8, (1, None)), Gait::Strike, 5, true);
                assert!(far.points().count() > 500, "{ground:?} {age}");
            }
        }
    }

    /// La bête d'un enclos ne quitte pas la piste et ne saute pas d'une ronde à l'autre.
    #[test]
    fn a_colt_walks_its_lap_without_a_jump() {
        for ground in Biome::ALL {
            let (who, _, size) = colt(ground);
            let mut was = stroll(who, size, 3, 0.0).2;
            for k in 1..4000 {
                let now = stroll(who, size, 3, k as f32 / 30.0).2;
                assert!(to_turn(was, now).abs() < 0.2, "{ground:?} {k}");
                was = now;
            }
        }
    }
}
