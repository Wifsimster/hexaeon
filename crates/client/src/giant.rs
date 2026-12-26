//! Les gardiens de l'île : six géants endormis que l'on prend pour des collines. Ici, on montre ce que dit `Giants`, que
//! les règles remplissent ; on n'y décide rien. `pose` dit les gestes, `feet` où ils posent les pieds.
//!
//! Endormi, un géant est à demi enfoui dans son nid, huit plaques de terre de la couleur du sol. Quand il se lève, elles se
//! renversent autour de lui ; il reste une cuvette de terre nue, puis les traces de ses pas, que le temps efface.

mod feet;
mod pose;

use std::collections::HashMap;
use std::f32::consts::{PI, TAU};

use bevy::light::NotShadowCaster;
use bevy::mesh::MeshTag;
use bevy::prelude::*;
use sim::Biome;

use crate::convoy::{CLOUDY, Joint, Rig, meshed, parts, passed, rest};
use crate::eye::{Eye, Lens, Posed};
use crate::folk::SKINS;
use crate::game::{Isle, Session};
use crate::look::library::{Library, Model, SIZE, giant, piece};
use crate::look::snow::Weather;
use crate::look::{Paint, Paints};
use crate::puff::{Fluff, Puffs};
use crate::relief::{Relief, dice, smooth};
use crate::sound::{Noise, Sound};
use crate::units::DETAIL;
use feet::{Feet, turned};
use pose::{Frame, Goal, Leg, Mood, TOE, WAYS, Way, legs, slab};

/// La part de son coup où il touche.
pub const HITS: f32 = 0.55;

/// Un géant tel qu'on doit le montrer à cette image.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Giant {
    pub id: u32,
    /// Lequel des six.
    pub ground: Biome,
    /// Sa place, dans le plan du monde, et vers où il regarde, comme les bâtiments.
    pub at: Vec2,
    pub turn: f32,
    /// 0 : une colline ; 1 : debout. Entre les deux, il se lève ou se recouche.
    pub awake: f32,
    /// De 0 à 1 : il s'agite dans son sommeil, la terre tremble un peu, des cailloux roulent.
    pub stir: f32,
    /// Le chemin parcouru, en rayons d'hexagone. Un géant qui tourne sur place n'avance pas : ses pieds suivent seuls.
    pub walked: f32,
    /// La part d'un coup, de 0 à 1 ; il touche à `HITS`.
    pub blow: Option<f32>,
    /// De 0 à 1 : à bout de forces, tête basse, il boite.
    pub weary: f32,
}

/// Ceux que l'on voit. Celui qui n'y est plus disparaît ; son nid et ses traces s'effacent d'eux-mêmes.
#[derive(Resource, Default)]
pub struct Giants(pub Vec<Giant>);

/// La terre nue sous un géant et sous ses pas, relue par le voile : où, jusqu'où, et à quel point plus rien n'y pousse.
#[derive(Resource, Default)]
pub struct Scars(pub Vec<(Vec2, f32, f32)>);

/// Ce qui reste de la secousse d'un pas, de 0 à 1.
#[derive(Resource, Default)]
pub struct Tremor(pub f32);

/// Les corps et les nids déjà montés, de près et de loin.
#[derive(Resource, Default)]
struct Rigs(HashMap<(&'static str, Biome, bool), Rig<Way>>);

const BODY: &str = "giant";
const NEST: &str = "nest";

fn joints(library: &Library, (what, ground): (&str, Biome), light: bool) -> Vec<(String, Joint<Way>)> {
    parts(library, &format!("{what}-{}", format!("{ground:?}").to_lowercase()), light, &WAYS)
}

/// Où est chaque pièce sous lui, d'après sa place sur celle qui la porte.
fn linked(joints: &[&Joint<Way>], poses: &[Transform]) -> Vec<Transform> {
    let mut all: Vec<Transform> = Vec::with_capacity(poses.len());
    for (joint, at) in joints.iter().zip(poses) {
        all.push(joint.on.map_or(*at, |k| all[k] * *at));
    }
    all
}

impl Rigs {
    fn get(&mut self, (what, ground): (&'static str, Biome), light: bool, stuff: &mut Stuff) -> Rig<Way> {
        let make = || meshed(joints(&stuff.library, (what, ground), light), &stuff.library, &mut stuff.meshes);
        self.0.entry((what, ground, light)).or_insert_with(make).clone()
    }
}

/// De quoi fabriquer des choses.
#[derive(bevy::ecs::system::SystemParam)]
struct Stuff<'w> {
    library: ResMut<'w, Library>,
    meshes: ResMut<'w, Assets<Mesh>>,
    paints: Res<'w, Paints>,
    puffs: Res<'w, Puffs>,
}

/// Un géant monté.
#[derive(Component)]
struct Guardian {
    now: Giant,
    /// Se lève-t-il ? Cela reste vrai une fois debout, jusqu'à ce qu'il se recouche.
    rising: bool,
    light: bool,
    rig: Rig<Way>,
    pieces: Vec<Entity>,
    legs: Vec<Leg>,
    frame: Frame,
    feet: Feet,
    tag: MeshTag,
    /// Ses pattes sont sous la terre : rien ne sert de les dessiner.
    sunk: bool,
    /// Ce qu'il a déjà secoué de lui, depuis qu'il se lève ou remue.
    shed: f32,
}

/// Le nid où il dort, puis la cuvette qu'il a laissée.
#[derive(Component)]
struct Den {
    /// Celui qui y dort encore.
    of: Option<u32>,
    ground: Biome,
    at: Vec2,
    open: f32,
    /// La terre se referme sur lui.
    shut: bool,
    stir: f32,
    /// Depuis combien de secondes il est parti.
    age: f32,
    light: bool,
    rig: Rig<Way>,
    pieces: Vec<Entity>,
    bed: Entity,
}

/// L'empreinte d'un pas, et son âge.
#[derive(Component)]
struct Print(f32);

/// Une motte qui tombe et roule.
#[derive(Component)]
struct Clod {
    push: Vec3,
    spin: Vec3,
    age: f32,
    size: f32,
}

/// Le temps que mettent à s'effacer une empreinte, puis une cuvette.
const FADES: f32 = 16.0;
const HEALS: f32 = 75.0;

/// La terre de chaque pays, sous l'herbe.
fn soil(ground: Biome) -> u32 {
    match ground {
        Biome::Meadow => 0x8a6646,
        Biome::Forest => 0x6b4e34,
        Biome::Marsh => 0x5c4a34,
        Biome::Mountain => 0x857a69,
        Biome::Volcano => 0x4a3c37,
        Biome::Coast => 0xcfb27c,
    }
}

/// Ce qui pousse dessus, pour un portrait : sur l'île, c'est le shader qui le dit.
fn turf(ground: Biome) -> u32 {
    match ground {
        Biome::Meadow => 0x8fae4c,
        Biome::Forest => 0x4d7a33,
        Biome::Marsh => 0x66743a,
        Biome::Mountain => 0x9a9a52,
        Biome::Volcano => 0x574a42,
        Biome::Coast => 0xe8d19c,
    }
}

/// Lequel de ces pieds il a : fendu, à griffes, rond, ou en pointe.
fn print(ground: Biome) -> &'static str {
    match ground {
        Biome::Meadow | Biome::Forest => "giant-print0",
        Biome::Mountain => "giant-print1",
        Biome::Marsh | Biome::Volcano => "giant-print2",
        Biome::Coast => "giant-print3",
    }
}

/// La place de chaque pied sous lui, en rayons d'hexagone, et son moment dans la foulée.
fn homes(legs: &[Leg]) -> Vec<(Vec2, f32)> {
    legs.iter().map(|leg| (leg.ankle.xz() * SIZE, leg.when)).collect()
}

/// Où vont ses chevilles, dans l'espace du modèle. `floor` : la hauteur du sol à un endroit du monde.
fn goals(g: &Giant, feet: &Feet, legs: &[Leg], floor: impl Fn(Vec2) -> f32, tilt: impl Fn(Vec2) -> Quat) -> Vec<Goal> {
    let low = floor(g.at);
    let goal = |(foot, leg): (&feet::Foot, &Leg)| {
        let p = turned(foot.at - g.at, -g.turn) / SIZE;
        let high = (floor(foot.at) - low + foot.high) / SIZE;
        // En se cassant, la cheville monte un peu.
        let ankle = vec3(p.x, leg.ankle.y + high + 0.05 * foot.pitch.abs(), p.y);
        Goal { ankle, tilt: tilt(foot.at) * Quat::from_euler(EulerRot::YXZ, foot.turn - g.turn, foot.pitch, 0.0) }
    };
    feet.all.iter().zip(legs).map(goal).collect()
}

/// La pente du sol ici, vue par quelqu'un tourné de cet angle.
fn slope(relief: &Relief, at: Vec2, turn: f32) -> Quat {
    let up = Quat::from_rotation_y(-turn) * relief.normal(at);
    Quat::from_rotation_arc(Vec3::Y, up)
}

/// La même, sur la largeur d'un géant : une bosse ne le fait pas pencher.
fn lay(relief: &Relief, at: Vec2, turn: f32) -> Quat {
    const WIDE: f32 = 1.1;
    let high = |x: f32, z: f32| relief.floor(at + turned(vec2(x, z), turn));
    let (x, z) = (high(-WIDE, 0.0) - high(WIDE, 0.0), high(0.0, -WIDE) - high(0.0, WIDE));
    Quat::from_rotation_arc(Vec3::Y, vec3(x, 2.0 * WIDE, z).normalize())
}

/// La tête et les épaules d'un géant éveillé, d'un bloc : pour sa photo, prise dans cette direction.
pub fn bust(library: &Library, ground: Biome, way: Vec3) -> Model {
    let all = joints(library, (BODY, ground), false);
    let refs: Vec<_> = all.iter().map(|(_, j)| j).collect();
    let (frame, legs) = (Frame::of(ground), legs(refs.iter().copied()));
    let now = Giant { id: 1, ground, at: Vec2::ZERO, turn: 0.0, awake: 1.0, stir: 0.0, walked: 0.0, blow: None, weary: 0.0 };
    let mut feet = Feet::default();
    feet.go((now.at, now.turn, now.walked), &homes(&legs), &frame.stride, 0.0);
    // Un instant où il a les yeux ouverts et regarde devant lui.
    let mood = Mood { giant: now, time: 1.2, pace: 0.0, rising: 0.0, slope: Quat::IDENTITY };
    let mut poses = mood.stand(&frame, &refs, &legs, &goals(&now, &feet, &legs, |_| 0.0, |_| Quat::IDENTITY));
    // Il lève un peu la tête vers l'appareil.
    poses[0] = Transform::from_rotation(Quat::from_rotation_x(-0.24)) * poses[0];
    let world = linked(&refs, &poses);
    // Le crabe n'a pas de tête : ses yeux sont sur le devant de sa carapace.
    let head = refs.iter().position(|j| j.way == Way::Head);
    let face = head.map_or(vec3(0.0, 1.0, 0.5), |k| world[k].transform_point(vec3(0.0, 0.0, 0.2)));
    let wide = if head.is_some() { 0.72 } else { 0.95 };
    let mut model = Model::default();
    for (k, (name, _)) in all.iter().enumerate() {
        let mut part = Model::default();
        part.add(&library.copy(name), world[k], Some(turf(ground)));
        let mut line = std::iter::successors(Some(k), |k| refs[*k].on);
        if !line.any(|k| matches!(refs[k].way, Way::Head | Way::Arm | Way::Stalk)) {
            // Le corps s'arrête à un cercle, comme sur une médaille.
            let off = |p: Vec3| (p - face).reject_from_normalized(way);
            if part.points().all(|p| off(p).length() > wide) {
                continue;
            }
            part.bend(|p| p - off(p) * (1.0 - wide / off(p).length().max(wide)));
        }
        model.add(&part, Transform::IDENTITY, None);
    }
    model
}

/// Monte les pièces d'un géant ou d'un nid les unes sur les autres.
fn mount(commands: &mut Commands, paints: &Paints, rig: &Rig<Way>, tag: MeshTag, root: Entity) -> Vec<Entity> {
    let mut pieces: Vec<Entity> = Vec::with_capacity(rig.len());
    for (joint, mesh) in rig.iter() {
        let on = joint.on.map_or(root, |k| pieces[k]);
        let look = (Mesh3d(mesh.clone()), MeshMaterial3d(paints.thing.clone()), tag.clone());
        pieces.push(commands.spawn((look, rest(rig, joint), ChildOf(on))).id());
    }
    pieces
}

/// Creuse son nid. La cuvette, au fond, épouse le relief.
fn dig(commands: &mut Commands, rigs: &mut Rigs, stuff: &mut Stuff, relief: &Relief, g: &Giant, (light, shut): (bool, bool)) {
    let rig = rigs.get((NEST, g.ground), light, stuff);
    let place = vec3(g.at.x, relief.floor(g.at), g.at.y);
    let spin = Quat::from_rotation_y(g.turn);
    let mut hollow = stuff.library.copy("giant-bed");
    hollow.bend(|p| p + Vec3::Y * ((relief.floor(g.at + turned(p.xz() * SIZE, g.turn)) - place.y) / SIZE));
    let look = piece(&stuff.paints, stuff.meshes.add(hollow.mesh()), soil(g.ground), SKINS[0]);
    let flat = Transform::from_translation(place).with_rotation(spin).with_scale(Vec3::splat(SIZE));
    let bed = commands.spawn((look, flat.with_translation(place - Vec3::Y * 0.4), NotShadowCaster)).id();
    let at = flat.with_rotation(spin * lay(relief, g.at, g.turn));
    let root = commands.spawn((at, Visibility::default())).id();
    let pieces = mount(commands, &stuff.paints, &rig, giant(g.ground, 1.0, 1.0), root);
    let den =
        Den { of: Some(g.id), ground: g.ground, at: g.at, open: g.awake, shut, stir: 0.0, age: 0.0, light, rig, pieces, bed };
    commands.entity(root).insert(den);
}

/// Change les maillages d'un géant ou d'un nid que l'on voit de plus près, ou de plus loin.
fn swap(commands: &mut Commands, pieces: &[Entity], rig: &Rig<Way>) {
    for (piece, (_, mesh)) in pieces.iter().zip(rig.iter()) {
        commands.entity(*piece).insert(Mesh3d(mesh.clone()));
    }
}

/// Fait suivre à chaque géant ce que disent les règles : il se monte, se démonte, creuse son nid, pose les pieds.
#[allow(clippy::too_many_arguments, clippy::type_complexity)]
fn follow(
    mut commands: Commands,
    (time, session, giants): (Res<Time>, Res<Session>, Res<Giants>),
    (isle, eye, weather): (Res<Isle>, Res<Eye>, Res<Weather>),
    (mut rigs, mut stuff, mut tremor): (ResMut<Rigs>, Stuff, ResMut<Tremor>),
    (mut sound, mut game): (Sound, Local<u32>),
    mut all: Query<(Entity, &mut Guardian, &mut Transform), Without<Den>>,
    mut dens: Query<(Entity, &mut Den), Without<Guardian>>,
    leavings: Query<Entity, Or<(With<Print>, With<Clod>)>>,
) {
    let anew = session.turned(&mut game);
    let relief = isle.relief.as_ref().filter(|_| !anew);
    let Some(relief) = relief else {
        for e in all.iter().map(|a| a.0).chain(&leavings) {
            commands.entity(e).despawn();
        }
        for (e, den) in &dens {
            commands.entity(den.bed).despawn();
            commands.entity(e).despawn();
        }
        return;
    };
    let dt = time.delta_secs().min(0.1);
    let light = eye.far > DETAIL;
    let mut known = Vec::new();
    for (e, mut one, mut at) in &mut all {
        let Some(g) = giants.0.iter().find(|g| g.id == one.now.id && g.ground == one.now.ground) else {
            commands.entity(e).despawn();
            continue;
        };
        known.push(g.id);
        let was = std::mem::replace(&mut one.now, *g);
        if g.awake != was.awake {
            one.rising = g.awake > was.awake;
        }
        if one.light != light {
            one.rig = rigs.get((BODY, g.ground), light, &mut stuff);
            one.light = light;
            swap(&mut commands, &one.pieces, &one.rig);
        }
        at.translation = vec3(g.at.x, relief.floor(g.at), g.at.y);
        at.rotation = Quat::from_rotation_y(g.turn);
        // Son nid s'ouvre avec lui ; debout, il ne lui appartient plus. S'il se recouche, la terre le recouvre.
        let mut nest = dens.iter_mut().find(|(_, den)| den.of == Some(g.id)).map(|(_, den)| den);
        if let Some(den) = &mut nest {
            (den.open, den.stir) = (g.awake, g.stir);
            den.shut &= g.awake > 0.0;
            if g.awake >= 1.0 || den.at.distance(g.at) > 0.6 {
                den.of = None;
            }
        } else if g.awake < 1.0 {
            dig(&mut commands, &mut rigs, &mut stuff, relief, g, (light, was.awake >= 1.0));
        }
        let (homes, stride) = (homes(&one.legs), one.frame.stride);
        let landed = one.feet.go((g.at, g.turn, g.walked), &homes, &stride, dt);
        let near = eye.far < CLOUDY;
        let shakes = |far: f32| (1.0 - eye.at.distance(g.at) / far).max(0.0);
        if g.awake >= 1.0 {
            for k in landed {
                // La pointe du pied, devant la cheville.
                let (foot, turn) = (one.feet.all[k].at, one.feet.all[k].turn);
                let foot = foot + turned(vec2(0.0, 0.3 * TOE * SIZE), turn);
                let up = vec3(foot.x, relief.floor(foot), foot.y);
                if up.y > 0.04 {
                    let look = small(&mut stuff, print(g.ground), g.ground);
                    let lies = Quat::from_rotation_y(turn) * slope(relief, foot, turn);
                    let flat = Transform::from_translation(up).with_rotation(lies).with_scale(Vec3::splat(SIZE));
                    commands.spawn((Print(0.0), look, flat));
                }
                if near {
                    kick(&mut commands, &stuff.puffs, relief, foot, (0.2, 0.24, 6), weather.snow > 0.4);
                }
                tremor.0 = tremor.0.max(0.45 * shakes(14.0));
                sound.play_at(Noise::Tread, g.at);
            }
        }
        // Le coup porte devant lui.
        if was.blow.is_some_and(|b| b < HITS) && g.blow.is_some_and(|b| b >= HITS) {
            let hit = g.at + turned(vec2(0.0, 1.35 * SIZE), g.turn);
            if near {
                kick(&mut commands, &stuff.puffs, relief, hit, (0.55, 0.4, 16), weather.snow > 0.4);
                for k in 0..9 {
                    let a = k as f32 / 9.0 * TAU;
                    let push = vec3(a.sin() * 1.3, 2.2 + dice(k * 7 + g.id) * 1.6, a.cos() * 1.3);
                    let from = vec3(hit.x, relief.floor(hit) + 0.1, hit.y);
                    toss(&mut commands, &mut stuff, g.ground, from, push, k + (g.walked * 10.0) as u32);
                }
            }
            tremor.0 = tremor.0.max(shakes(18.0));
            sound.play_at(Noise::Slam, hit);
        }
        if one.rising && was.awake < 0.5 && g.awake >= 0.5 {
            sound.play_at(Noise::roar(g.ground), g.at);
        }
        // Il remue : on entend la terre gronder.
        let moans = (g.awake < 1.0).then_some(g.stir.max(if one.rising && g.awake > 0.0 { 0.8 } else { 0.0 }));
        let (now, every) = (time.elapsed_secs(), 2.8);
        if moans.is_some_and(|stir| stir > 0.1) && passed((now - time.delta_secs()) / every, now / every) {
            sound.play_at(Noise::Stir, g.at);
            tremor.0 = tremor.0.max(0.5 * shakes(14.0));
        }
    }
    for g in giants.0.iter().filter(|g| !known.contains(&g.id)) {
        let rig = rigs.get((BODY, g.ground), light, &mut stuff);
        let legs = legs(rig.iter().map(|(j, _)| j));
        let at = Transform::from_xyz(g.at.x, relief.floor(g.at), g.at.y).with_rotation(Quat::from_rotation_y(g.turn));
        let tag = giant(g.ground, 1.0, 0.0);
        let root = commands.spawn((at.with_scale(Vec3::splat(SIZE)), Visibility::default())).id();
        let pieces = mount(&mut commands, &stuff.paints, &rig, tag.clone(), root);
        let (frame, feet) = (Frame::of(g.ground), Feet::default());
        let one = Guardian { now: *g, rising: true, light, rig, pieces, legs, frame, feet, tag, sunk: false, shed: 0.0 };
        commands.entity(root).insert(one);
        if g.awake < 1.0 && !dens.iter().any(|(_, den)| den.of == Some(g.id)) {
            dig(&mut commands, &mut rigs, &mut stuff, relief, g, (light, false));
        }
    }
}

/// Une empreinte ou une motte, de la terre d'ici ; son modèle est gardé d'une fois sur l'autre.
fn small(stuff: &mut Stuff, name: &str, ground: Biome) -> (Mesh3d, MeshMaterial3d<Paint>, MeshTag) {
    let mesh = stuff.library.mesh(name, &mut stuff.meshes);
    piece(&stuff.paints, mesh, soil(ground), SKINS[0])
}

/// Lance une motte, ou un caillou.
fn toss(commands: &mut Commands, stuff: &mut Stuff, ground: Biome, from: Vec3, push: Vec3, seed: u32) {
    let odd = |k: u32| dice(seed.wrapping_mul(31).wrapping_add(k * 977));
    let name = ["giant-clod0", "giant-clod1", "giant-clod2"][(odd(1) * 2.99) as usize];
    let look = small(stuff, name, ground);
    let size = SIZE * (0.55 + 0.9 * odd(2));
    let spin = vec3(odd(3) - 0.5, odd(4) - 0.5, odd(5) - 0.5) * 14.0;
    let at = Transform::from_translation(from).with_scale(Vec3::splat(size));
    commands.spawn((Clod { push, spin, age: 0.0, size }, look, at));
}

/// Un nuage bas, tout autour d'un point, à cette distance : poussière de l'été, neige de l'hiver.
fn kick(commands: &mut Commands, puffs: &Puffs, relief: &Relief, at: Vec2, (far, size, count): (f32, f32, u32), snowy: bool) {
    let floor = relief.height(at);
    // Rien ne poudroie dans l'eau.
    if floor < 0.04 {
        return;
    }
    let (fluff, count) = match relief.soil(at) {
        _ if snowy => (Fluff::White, count),
        // La boue ne vole guère ; sur un volcan, c'est de la cendre.
        [mud, ..] if mud > 0.5 => (Fluff::Trail, count / 3),
        [_, ash, ..] if ash > 0.5 => (Fluff::Soot, count),
        _ => (Fluff::Trail, count),
    };
    let seed = (at.x * 977.0 + at.y * 1409.0) as i32 as u32;
    for k in 0..count {
        let odd = |n: u32| dice(seed ^ (k * 131 + n * 17));
        let a = (k as f32 + odd(1)) / count as f32 * TAU;
        let way = vec3(a.sin(), 0.0, a.cos());
        let from = vec3(at.x, floor + size * 0.5, at.y) + way * far * (0.8 + 0.5 * odd(2));
        let push = way * (0.3 + far * (1.0 + 1.6 * odd(3))) + Vec3::Y * (0.2 + 0.35 * odd(4));
        puffs.one(commands, fluff, from, push, (size * (1.1 + odd(5)), 0.8 + 0.6 * odd(6)));
    }
}

/// Met chaque pièce à sa place ; ce qui tient mal sur lui tombe, et l'on voit son souffle.
#[allow(clippy::too_many_arguments)]
fn live(
    mut commands: Commands,
    (time, isle, eye, weather): (Res<Time>, Res<Isle>, Res<Eye>, Res<Weather>),
    (mut stuff, mut sound): (Stuff, Sound),
    mut all: Query<(&mut Guardian, &Transform)>,
    mut pieces: Query<(&mut Transform, &mut MeshTag), (Without<Guardian>, Without<Den>)>,
) {
    let Some(relief) = &isle.relief else { return };
    let (now, dt) = (time.elapsed_secs(), time.delta_secs());
    let near = eye.far < CLOUDY;
    for (mut one, root) in &mut all {
        let g = one.now;
        let mood = Mood {
            giant: g,
            time: now,
            pace: one.feet.pace,
            rising: f32::from(u8::from(one.rising)),
            slope: lay(relief, g.at, g.turn),
        };
        let goals = goals(&g, &one.feet, &one.legs, |p| relief.floor(p), |p| slope(relief, p, g.turn));
        let rig = one.rig.clone();
        let joints: Vec<_> = rig.iter().map(|(j, _)| j).collect();
        let poses = mood.stand(&one.frame, &joints, &one.legs, &goals);
        // Endormi, il a la couleur du sol ; debout, la sienne.
        let tag = giant(g.ground, 1.0 - smooth(0.05, 0.6, g.awake), mood.ember());
        let dyed = tag != one.tag;
        one.tag = tag.clone();
        for (e, to) in one.pieces.iter().zip(&poses) {
            if let Ok((mut at, mut was)) = pieces.get_mut(*e) {
                *at = *to;
                if dyed {
                    *was = tag.clone();
                }
            }
        }
        // La salamandre et le crabe gardent les leurs dehors.
        let sunk = g.awake <= 0.0 && !matches!(g.ground, Biome::Volcano | Biome::Coast);
        if sunk != std::mem::replace(&mut one.sunk, sunk) {
            let seen = if sunk { Visibility::Hidden } else { Visibility::Inherited };
            for (e, _) in one.pieces.iter().zip(&joints).filter(|(_, j)| j.way == Way::Thigh) {
                commands.entity(*e).insert(seen);
            }
        }
        let was = Mood { time: now - dt, ..mood }.breath();
        // Le souffle de celui qui dort : on ne l'entend qu'en se penchant sur lui.
        let close = smooth(24.0, 12.0, eye.far) * smooth(9.0, 2.0, eye.at.distance(g.at)) * (1.0 - smooth(0.0, 0.2, g.awake));
        if close > 0.02 && was <= 0.0 && mood.breath() > 0.0 {
            sound.breathe(g.at, g.id, close);
        }
        if !near {
            continue;
        }
        let trunk = *root * poses[0];
        let odd = |k: u32| dice((now * 60.0) as u32 ^ (g.id.wrapping_mul(977) + k * 131));
        // En se levant et en s'ébrouant, il perd de la terre et des cailloux ; en remuant, un caillou de temps en temps.
        let rises = one.rising && g.awake > 0.04 && g.awake < 1.0;
        one.shed += dt * if rises { 9.0 + 18.0 * smooth(0.8, 0.88, g.awake) } else { 2.6 * g.stir * (1.0 - g.awake) };
        for k in 0..one.shed as u32 {
            let side = if odd(k * 9 + 1) < 0.5 { -1.0 } else { 1.0 };
            let from =
                trunk * vec3(side * (0.3 + 0.35 * odd(k * 9 + 2)), 0.42 - 0.3 * odd(k * 9 + 3), 1.8 * odd(k * 9 + 4) - 0.95);
            let push = trunk.rotation * vec3(side * (0.5 + odd(k * 9 + 5)), 0.6 * odd(k * 9 + 6), odd(k * 9 + 7) - 0.5);
            // Celui qui dort est sous sa butte : c'est d'elle que le caillou dévale.
            let way = Quat::from_rotation_y(odd(k * 9 + 8) * TAU) * Vec3::Z;
            let (from, push) = if rises {
                (from, push)
            } else {
                let from = root.translation + (way * 0.78 + Vec3::Y * 0.52) * SIZE;
                (from, way * (1.2 + 0.6 * odd(k * 9 + 5)) + Vec3::Y * (0.6 + 0.6 * odd(k * 9 + 6)))
            };
            toss(&mut commands, &mut stuff, g.ground, from, push, (now * 977.0) as u32 + k);
            if k == 0 && odd(77) < 0.42 - 0.24 * smooth(0.75, 0.88, g.awake) {
                // La poussière monte du bord du nid, jamais de son ventre.
                let way = Quat::from_rotation_y(odd(79) * TAU) * Vec3::Z;
                let from = root.translation.xz() + way.xz() * 1.2 * SIZE;
                kick(&mut commands, &stuff.puffs, relief, from, (0.25, 0.3, 4), weather.snow > 0.4);
            }
        }
        one.shed = one.shed.fract();
        // Son souffle : la buée de l'hiver, et les fumées de la salamandre.
        let hot = g.ground == Biome::Volcano;
        let out = was > 0.0 && mood.breath() <= 0.0;
        if let Some(head) = joints.iter().position(|j| j.way == Way::Head).filter(|_| out && (hot || weather.snow > 0.4)) {
            let at = *root * linked(&joints, &poses)[head];
            let fluff = if hot { Fluff::Soot } else { Fluff::White };
            for k in 0..3 {
                let from = at * vec3(0.12 * (k as f32 - 1.0), -0.02, 0.62);
                let push = at.rotation * vec3(0.2 * (k as f32 - 1.0), 0.0, 0.5) + Vec3::Y * 0.5;
                stuff.puffs.one(&mut commands, fluff, from, push, (0.16 + 0.1 * odd(k), 1.5));
            }
        }
    }
}

/// Le nid s'ouvre ou se referme, puis la terre reprend tout.
#[allow(clippy::type_complexity)]
fn settle(
    mut commands: Commands,
    (time, isle, eye): (Res<Time>, Res<Isle>, Res<Eye>),
    (mut rigs, mut stuff, mut scars): (ResMut<Rigs>, Stuff, ResMut<Scars>),
    mut dens: Query<(Entity, &mut Den, &Transform)>,
    mut parts: Query<(&mut Transform, &mut Visibility), (Without<Den>, Without<Print>, Without<Clod>)>,
    mut prints: Query<(Entity, &mut Print, &mut Transform), (Without<Clod>, Without<Den>)>,
    mut clods: Query<(Entity, &mut Clod, &mut Transform), (Without<Print>, Without<Den>)>,
) {
    let Some(relief) = &isle.relief else { return };
    let dt = time.delta_secs().min(0.05);
    let light = eye.far > DETAIL;
    scars.0.clear();
    for (e, mut den, root) in &mut dens {
        if den.of.is_none() {
            den.age += dt;
            den.open = (den.open + dt * 0.4).min(1.0);
        }
        if den.age > HEALS {
            commands.entity(den.bed).despawn();
            commands.entity(e).despawn();
            continue;
        }
        if den.light != light {
            den.rig = rigs.get((NEST, den.ground), light, &mut stuff);
            den.light = light;
            swap(&mut commands, &den.pieces, &den.rig);
        }
        // Les mottes s'affaissent d'abord, la cuvette se comble ensuite.
        let sunk = 0.75 * smooth(5.0, HEALS * 0.6, den.age);
        for (piece, (joint, _)) in den.pieces.iter().zip(den.rig.iter()) {
            if let Ok((mut at, _)) = parts.get_mut(*piece) {
                *at = slab(joint, den.open, den.shut, den.stir, time.elapsed_secs());
                // Tout son bord touche le sol, même là où il est bosselé.
                let rim = [-0.35, 0.0, 0.35].map(|a| root.transform_point(Quat::from_rotation_y(a) * joint.at));
                let gap = rim.map(|p| (relief.floor(p.xz()) - p.y) / SIZE).into_iter().fold(0.3, f32::min);
                at.translation.y += gap.max(-0.3) - sunk;
            }
        }
        let bare = if den.shut { 0.0 } else { smooth(0.05, 0.45, den.open) };
        let heals = smooth(HEALS * 0.45, HEALS, den.age);
        if let Ok((mut at, mut seen)) = parts.get_mut(den.bed) {
            seen.set_if_neq(if bare > 0.0 { Visibility::Inherited } else { Visibility::Hidden });
            at.translation.y = relief.floor(den.at) - 0.35 * (1.0 - bare) - 0.14 * heals;
        }
        scars.0.push((den.at, 1.5 * SIZE, bare * (1.0 - heals)));
    }
    for (e, mut print, mut at) in &mut prints {
        print.0 += dt;
        let gone = smooth(FADES * 0.4, FADES, print.0);
        let foot = at.translation.xz();
        at.translation.y = relief.floor(foot) - 0.07 * gone;
        scars.0.push((foot, 0.42, 0.28 * (1.0 - gone)));
        if print.0 > FADES {
            commands.entity(e).despawn();
        }
    }
    for (e, mut clod, mut at) in &mut clods {
        const LASTS: f32 = 7.0;
        clod.age += dt;
        let floor = relief.floor(at.translation.xz()) + 0.03 * clod.size;
        if at.translation.y > floor || clod.push.y > 0.0 {
            clod.push.y -= 9.0 * dt;
            at.translation += clod.push * dt;
            let spin = clod.spin * dt;
            at.rotate(Quat::from_euler(EulerRot::XYZ, spin.x, spin.y, spin.z));
            if at.translation.y <= floor {
                // Elle rebondit un peu, puis roule et s'arrête.
                at.translation.y = floor;
                clod.push = vec3(clod.push.x * 0.45, -clod.push.y * 0.22, clod.push.z * 0.45);
                clod.spin *= 0.4;
                if clod.push.y < 0.35 {
                    (clod.push, clod.spin) = (Vec3::ZERO, Vec3::ZERO);
                }
            }
        } else {
            at.translation.y = floor - 0.2 * smooth(LASTS - 2.0, LASTS, clod.age);
        }
        at.scale = Vec3::splat(clod.size * smooth(LASTS, LASTS - 1.0, clod.age));
        if clod.age > LASTS {
            commands.entity(e).despawn();
        }
    }
}

/// À chaque pas, l'image tressaille à peine : moins d'un centième de ce que l'on voit, et jamais de loin.
fn tremble(time: Res<Time<Real>>, eye: Res<Eye>, mut tremor: ResMut<Tremor>, mut camera: Query<&mut Transform, With<Lens>>) {
    if tremor.0 < 0.01 {
        return;
    }
    let near = smooth(26.0, 14.0, eye.far);
    if let Ok(mut at) = camera.single_mut() {
        at.translation.y += 0.035 * near * tremor.0 * (time.elapsed_secs() * 11.0 * PI).sin();
    }
    tremor.0 *= (-5.0 * time.delta_secs()).exp();
}

pub struct GiantPlugin;

impl Plugin for GiantPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Giants>()
            .init_resource::<Scars>()
            .init_resource::<Tremor>()
            .init_resource::<Rigs>()
            .add_systems(Update, (follow, live, settle, tremble).chain().after(Posed));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DT: f32 = 1.0 / 60.0;

    /// Un géant hors de l'île, sur un sol plat.
    struct Actor {
        all: Vec<(String, Joint<Way>)>,
        legs: Vec<Leg>,
        frame: Frame,
        feet: Feet,
        g: Giant,
        rising: bool,
        time: f32,
    }

    impl Actor {
        fn new(library: &Library, ground: Biome, awake: f32) -> Self {
            let all = joints(library, (BODY, ground), false);
            let legs = legs(all.iter().map(|(_, j)| j));
            let g = Giant { id: 3, ground, at: vec2(5.0, 7.0), turn: 0.4, awake, stir: 0.0, walked: 0.0, blow: None, weary: 0.0 };
            Self { all, legs, frame: Frame::of(ground), feet: Feet::default(), g, rising: true, time: 0.0 }
        }

        /// Une image passe. Où est chaque pièce dans le monde, en rayons d'hexagone.
        fn next(&mut self) -> Vec<Transform> {
            let g = &self.g;
            self.time += DT;
            self.feet.go((g.at, g.turn, g.walked), &homes(&self.legs), &self.frame.stride, DT);
            let refs: Vec<_> = self.all.iter().map(|(_, j)| j).collect();
            let rising = f32::from(u8::from(self.rising));
            let mood = Mood { giant: *g, time: self.time, pace: self.feet.pace, rising, slope: Quat::IDENTITY };
            let goals = goals(g, &self.feet, &self.legs, |_| 0.0, |_| Quat::IDENTITY);
            let root = Transform::from_xyz(g.at.x, 0.0, g.at.y).with_rotation(Quat::from_rotation_y(g.turn));
            let local = mood.stand(&self.frame, &refs, &self.legs, &goals);
            linked(&refs, &local).into_iter().map(|at| root.with_scale(Vec3::splat(SIZE)) * at).collect()
        }

        fn walk(&mut self, turning: f32) {
            self.g.turn += turning * DT;
            self.g.at += Vec2::from_angle(PI / 2.0 - self.g.turn) * 0.8 * DT;
            self.g.walked += 0.8 * DT;
        }
    }

    #[test]
    fn every_giant_comes_apart_and_back_together() {
        let library = Library::default();
        let faces = |all: &[(String, Joint<Way>)]| all.iter().map(|(name, _)| library.model(name).faces().count()).sum::<usize>();
        let mut used = Vec::new();
        for ground in Biome::ALL {
            let [body, nest] = [BODY, NEST].map(|what| [false, true].map(|light| joints(&library, (what, ground), light)));
            for [near, far] in [&body, &nest] {
                // De près et de loin, ce sont les mêmes pièces dans le même ordre.
                assert!(!near.is_empty() && near.iter().map(|(_, j)| j).eq(far.iter().map(|(_, j)| j)), "{ground:?}");
                for (k, (name, j)) in near.iter().enumerate() {
                    assert!(j.on.is_none_or(|on| on < k), "{name} : ce qui la porte vient après elle");
                    assert!(library.model(name).faces().count() > 0, "{name} est vide");
                }
                used.extend(near.iter().map(|(_, j)| j.way));
            }
            assert_eq!(nest[0].len(), 8, "{ground:?}");
            assert!(faces(&body[0]) + faces(&nest[0]) < 40_000 && faces(&body[1]) + faces(&nest[1]) < 10_000, "{ground:?}");
            assert!(faces(&body[0]) > 15_000 && faces(&body[1]) < 8_000, "{ground:?}");
            let count = |way: Way| body[0].iter().filter(|(_, j)| j.way == way).count();
            assert_eq!((count(Way::Trunk), count(Way::Foot)), (1, if ground == Biome::Coast { 6 } else { 4 }), "{ground:?}");
            assert!(count(Way::Lid) >= 2 && count(Way::Jaw) >= 1, "{ground:?} : de vrais yeux, une vraie gueule");
            assert!(library.has(print(ground)));
        }
        assert!(WAYS.iter().all(|(name, way)| used.contains(way) || panic!("aucune pièce ne fait « {name} »")));
        assert!(["giant-bed", "giant-clod0", "giant-clod1", "giant-clod2"].iter().all(|name| library.has(name)));
    }

    #[test]
    fn planted_feet_never_slide_nor_dig() {
        let library = Library::default();
        for ground in Biome::ALL {
            for weary in [0.0, 1.0] {
                let mut one = Actor::new(&library, ground, 1.0);
                one.g.weary = weary;
                let mut last: Vec<Option<Vec3>> = vec![None; one.legs.len()];
                let (mut held, mut steps, mut worst) = (0, 0, 0.0_f32);
                for k in 0..1500 {
                    // Il va tout droit, tourne en marchant, s'arrête, tourne sur place.
                    match k {
                        0..500 => one.walk(0.0),
                        500..900 => one.walk(0.25),
                        1100..1400 => one.g.turn -= 0.6 * DT,
                        _ => {}
                    }
                    let all = one.next();
                    for (n, leg) in one.legs.iter().enumerate() {
                        let (foot, ankle) = (one.feet.all[n], all[leg.on[2]]);
                        let down = foot.high == 0.0 && foot.pitch == 0.0;
                        // Sa pointe ; le talon, lui, se lève au bout de la foulée.
                        let at = ankle * leg.toe();
                        assert!(at.y > -0.03, "{ground:?} : un pied sous terre, {} à l'image {k}", at.y);
                        if down {
                            let due = foot.at + turned(Vec2::Y * TOE * SIZE, foot.turn);
                            worst = worst.max(at.distance(vec3(due.x, 0.0, due.y)));
                            if let Some(was) = last[n] {
                                assert!(was.distance(at) < 0.006, "{ground:?} : il glisse de {} à l'image {k}", was.distance(at));
                                held += 1;
                            }
                        } else if last[n].is_some() {
                            steps += 1;
                        }
                        last[n] = down.then_some(at);
                    }
                }
                assert!(worst < 0.02, "{ground:?} : une jambe trop courte, il manque {worst}");
                assert!(held > 2000 && steps > 20, "{ground:?} : {held} images posées, {steps} pas");
            }
        }
    }

    #[test]
    fn nothing_jumps_from_one_image_to_the_next() {
        let library = Library::default();
        for ground in Biome::ALL {
            let mut one = Actor::new(&library, ground, 0.0);
            let mut last = one.next();
            for k in 0..1560 {
                // Il dort, remue, se lève, marche, frappe, s'épuise, se recouche.
                match k {
                    60..120 => one.g.stir = (k - 60) as f32 / 60.0,
                    120..420 => {
                        one.g.awake = (one.g.awake + DT / 5.0).min(1.0);
                        one.g.stir = (one.g.stir - DT).max(0.0);
                    }
                    420..720 => one.walk(0.2),
                    780..888 => one.g.blow = Some((k - 780) as f32 / 108.0),
                    888 => one.g.blow = None,
                    900..1020 => one.g.weary = (k - 900) as f32 / 120.0,
                    1020..1240 => one.walk(-0.1),
                    1300..1545 => {
                        one.rising = false;
                        one.g.awake = (one.g.awake - DT / 4.0).max(0.0);
                    }
                    _ => {}
                }
                let now = one.next();
                for ((name, _), (a, b)) in one.all.iter().zip(last.iter().zip(&now)) {
                    assert!(b.translation.is_finite() && b.rotation.is_finite(), "{name}");
                    // Une pince s'abat vite ; tout le reste est lent.
                    let (far, most) = (a.translation.distance(b.translation), if one.g.blow.is_some() { 0.46 } else { 0.16 });
                    assert!(far < most, "{name} saute de {far} à l'image {k}");
                }
                last = now;
            }
        }
    }
}
