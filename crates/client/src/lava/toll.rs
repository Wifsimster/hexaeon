//! Ce que la lave prend au passage, et ce qu'elle jette : arbres en feu, fumées, projections, cailloux qui tremblent, vapeur sur
//! l'eau, lueur dans la nuit, et tout ce que l'on en entend.

use std::f32::consts::TAU;

use bevy::camera::visibility::VisibilityRange;
use bevy::mesh::MeshTag;
use bevy::prelude::*;
use sim::terrain::Deposit;

use super::bed::Bed;
use super::{Fires, Flow, Ours};
use crate::eye::Eye;
use crate::fire::{Fire, Heat, Tinder};
use crate::game::{Isle, Play, Session};
use crate::land::{Burnt, Crops, Felled, Grown, Loose};
use crate::look::lamps::Lamps;
use crate::look::library::{Library, SIZE, piece};
use crate::look::veil::{Veil, cell};
use crate::look::{Paints, Sky};
use crate::puff::{Fluff, Puffs};
use crate::relief::{dice, place, smooth};
use crate::sound::{Craft, Hum, nearby};
use crate::temper::{Forge, Puff};
use crate::town::radius;
use crate::volcano;

/// Un arbre brûle debout ce temps-là avant de tomber, en secondes.
const STANDS: f32 = 2.4;
/// Combien de petits feux courent le long de ses bords.
const MARGINS: usize = 9;
/// Une forêt peut revenir quand la roche a verdi.
const REGROWS: f32 = 104.0;
/// D'une fumerolle à la suivante, et d'une lueur à la suivante, en cases.
const VENTS: f32 = 1.9;
const GLOWS: f32 = 0.8;

/// Un arbre qui flambe, l'herbe qui prend au bord, un mur que la lave touche.
const TREE: Heat = Heat { smoke: 0.9, glow: 0.35, soot: 0.0 };
const HERB: Heat = Heat { smoke: 0.35, glow: 0.4, soot: 0.5 };
const WALL: Heat = Heat { smoke: 1.0, glow: 0.9, soot: 0.0 };

/// Un feu pris à son passage, et les secondes qu'il lui reste.
#[derive(Component)]
pub struct Torch(pub f32);

/// Une fumerolle sur son trajet : où, et sa taille. Celles du bout sont la vapeur, là où elle entre dans l'eau.
#[derive(Component)]
pub struct Vent {
    along: f32,
    size: f32,
    last: bool,
}

/// Un caillou que le grondement fait trembler, et où il est le long du courant.
#[derive(Component)]
pub struct Pebble(Transform, f32);

/// Un tronc noirci que le feu laisse debout sur le bord, et sa taille.
#[derive(Component)]
pub struct Snag(Vec3);

/// Ce qu'elle jette.
#[derive(Clone, Copy, PartialEq, Debug)]
enum Spit {
    /// Des gouttes, et des bulles qui crèvent.
    Drop,
    Soot,
    /// Avant elle, le sol fume par ses fentes.
    Breath,
    Steam,
    /// Des croûtes qui roulent devant son front.
    Clod,
}

const SPITS: [Spit; 5] = [Spit::Drop, Spit::Soot, Spit::Breath, Spit::Steam, Spit::Clod];

impl Flow {
    /// Combien de cases derrière sa tête sont encore liquides. Comme dans `melt`.
    fn hot(&self) -> f32 {
        self.now.trail * (1.0 - smooth(0.0, 34.0, self.now.age))
    }

    /// À quel point elle est liquide à cet endroit du courant, et à quel point elle y rougeoie encore.
    pub fn fire(&self, along: f32) -> (f32, f32) {
        let (hot, behind, age) = (self.hot(), self.now.head - along, self.now.age);
        if self.now.head <= 0.0 {
            return (0.0, 0.0);
        }
        let on = smooth(-0.3, 0.5, behind);
        let fire = (1.0 - smooth(hot * 0.72, hot + 0.8, behind)) * (1.0 - smooth(20.0, 36.0, age));
        let ember = (1.0 - smooth(hot, hot + 6.0, behind)) * (1.0 - smooth(26.0, 74.0, age));
        (on * fire, on * ember)
    }

    /// À quel point le sol s'est fendu là.
    fn split(&self, along: f32) -> f32 {
        smooth(0.0, 2.2, self.now.warn * (self.reach + 2.0) - along).max(0.36) * self.now.warn
    }

    /// Avec quelle force l'eau bout à son bout.
    pub fn boils(&self) -> f32 {
        if !self.quenched {
            return 0.0;
        }
        smooth(-1.3, -0.4, self.now.head - self.reach) * (1.0 - smooth(4.0, 46.0, self.now.age))
    }
}

/// Voit-on cet endroit en ce moment ?
fn seen(play: &Play, veil: &Veil, p: Vec2) -> bool {
    veil.at(cell(play, p)).is_some_and(|(now, _)| now > 0.5)
}

/// Le long d'une coulée : les fumerolles et les cailloux. Posés une fois, ils ne se montrent qu'à leur heure.
pub fn strew(
    mut commands: Commands,
    (mut fires, isle, paints, forge): (ResMut<Fires>, Res<Isle>, Res<Paints>, Res<Forge>),
    (mut library, mut meshes): (ResMut<Library>, ResMut<Assets<Mesh>>),
) {
    let Some(relief) = &isle.relief else { return };
    if fires.flows.iter().all(|f| f.strewn) {
        return;
    }
    for flow in fires.flows.iter_mut().filter(|f| !f.strewn) {
        let Some(bed) = flow.bed.clone() else { continue };
        flow.strewn = true;
        let (long, seed) = (flow.path.len() as f32, flow.path[0] as u32 * 61);
        let mut vent = |along: f32, side: f32, size: f32, last: bool| {
            let p = bed.stream(along, side).0;
            let at = Transform::from_xyz(p.x, relief.ground(p) + 0.05, p.y).with_scale(Vec3::splat(0.001));
            let look = volcano::plume(forge.plume.clone(), &paints);
            commands.spawn((Ours(flow.id), Vent { along, size, last }, look, MeshTag::new(1), at, Visibility::Hidden));
        };
        for k in 0..(long / VENTS) as u32 {
            let (s, along) = (seed + k * 7, 0.5 + k as f32 * VENTS);
            vent(along + dice(s) * 0.8, (dice(s + 1) - 0.5) * 1.1, 0.8 + 0.5 * dice(s + 2), false);
        }
        if flow.quenched {
            vent(long - 0.35, 0.0, 1.0, true);
            vent(long - 0.8, 0.8, 0.62, true);
        }
        for k in 0..flow.path.len() as u32 * 3 {
            let s = seed + 500 + k * 9;
            let (along, side) = (dice(s) * long, (dice(s + 1) - 0.5) * 2.5);
            let p = bed.stream(along, side).0;
            if relief.coast(p) < 0.1 || relief.on_cone(p, 1.8) {
                continue;
            }
            let ash = relief.soil(p)[1] > 0.5;
            let name = if ash { ["cinder0", "cinder1"][k as usize % 2] } else { ["rock0", "rock1", "rock2"][k as usize % 3] };
            let size = SIZE * (0.1 + 0.16 * dice(s + 2).powi(2)) * if ash { 1.6 } else { 1.0 };
            let at = Transform::from_xyz(p.x, relief.height(p) - 0.01, p.y)
                .with_rotation(Quat::from_rotation_y(dice(s + 3) * TAU))
                .with_scale(Vec3::splat(size));
            let look = piece(&paints, library.mesh(name, &mut meshes), 0xff_ffff, 0xff_ffff);
            let near = VisibilityRange::abrupt(0.0, 45.0);
            commands.spawn((Ours(flow.id), Pebble(at, along), look, at.with_scale(Vec3::ZERO), near));
        }
    }
}

/// Les bois et les buissons qu'elle atteint s'enflamment et tombent, ce qui traîne disparaît, les murs prennent feu.
#[allow(clippy::too_many_arguments)]
pub fn burn(
    mut commands: Commands,
    time: Res<Time>,
    (session, isle, veil): (Res<Session>, Res<Isle>, Res<Veil>),
    (paints, tinder): (Res<Paints>, Res<Tinder>),
    (mut fires, mut crops, mut burnt, mut lamps): (ResMut<Fires>, ResMut<Crops>, ResMut<Burnt>, ResMut<Lamps>),
    (mut library, mut meshes): (ResMut<Library>, ResMut<Assets<Mesh>>),
    grown: Query<&Transform, With<Grown>>,
    loose: Query<(Entity, &Transform), With<Loose>>,
    mut torches: Query<(&mut Torch, &mut Fire)>,
    mut snags: Query<(&Snag, &Ours, &mut Transform), (Without<Grown>, Without<Loose>)>,
    mut wait: Local<f32>,
) {
    let dt = time.delta_secs().min(0.1);
    for (mut torch, mut fire) in torches.iter_mut().filter(|(t, _)| t.0 > 0.0) {
        torch.0 -= dt;
        if torch.0 <= 0.0 {
            fire.want = 0.0;
        }
    }
    if fires.flows.is_empty() {
        if !burnt.0.is_empty() || !lamps.molten.is_empty() {
            burnt.0.clear();
            lamps.molten.clear();
        }
        return;
    }
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let fires = &mut *fires;
    let map = &play.world.map;
    let t = &map.terrain;
    let mut lit = torches.iter().filter(|(t, _)| t.0 > 0.0).count();
    *wait -= dt;
    let look = *wait <= 0.0;
    if look {
        *wait = 0.2;
    }
    for flow in fires.flows.iter_mut().filter(|f| fires.laid.contains(&f.id) && f.seen) {
        let Some(bed) = flow.bed.clone() else { continue };
        let now = flow.now;
        while flow.taken < flow.path.len() && now.head > flow.taken as f32 + 0.05 {
            let k = flow.taken as f32;
            let cell = flow.path[flow.taken];
            flow.taken += 1;
            // Ce qu'elle a pris avant qu'on ne la voie n'est plus là, sans qu'il se passe rien.
            let fresh = now.head - k < 1.8 && now.age <= 0.0;
            if !matches!(t.deposit[cell], Deposit::None | Deposit::Berries) {
                continue;
            }
            let (s, wood) = (cell as u32 * 17, t.deposit[cell] == Deposit::None);
            let Some((all, _)) = crops.0.remove(&(cell as u32)) else { continue };
            let way = bed.stream(k + 0.5, 0.0).1;
            for e in all {
                if fresh {
                    let was = grown.get(e).map_or(Quat::IDENTITY, |at| at.rotation);
                    commands.entity(e).insert(Felled(was, vec3(way.y, 0.0, -way.x), -(STANDS + dice(s)) / 0.9));
                } else {
                    commands.entity(e).despawn();
                }
            }
            let (x, z) = t.grid.center(cell);
            let middle = place(map, x, z);
            for j in (0..3).filter(|_| fresh) {
                let p = middle + Vec2::from_angle((j as f32 + dice(s + j)) / 3.0 * TAU) * 0.5;
                // Le feu court d'abord dans les cimes : là, on le voit.
                let high = if wood { [1.15, 0.75, 0.2][j as usize] + 0.3 * dice(s + j + 5) } else { 0.12 };
                let at = vec3(p.x, relief.height(p) + high, p.y);
                let want = if wood { 1.0 + 0.45 * dice(s + j + 9) } else { 0.5 };
                let torch = Torch(STANDS + 1.0 * j as f32 + 1.2 * dice(s + j + 3));
                let heat = if j == 0 { TREE } else { Heat { smoke: 0.0, ..TREE } };
                commands.spawn((torch, Ours(flow.id), tinder.light(&paints, heat, at, want)));
            }
            // Un ou deux troncs noircis restent debout, juste au bord.
            for (j, side) in [(0, -1.0), (1, 1.0)].into_iter().filter(|(j, _)| wood && dice(s + 40 + j) < 0.6) {
                let p = bed.stream(k + 0.2 + 0.6 * dice(s + 50 + j), side * 1.12).0;
                let built = play.buildings().any(|b| place(map, b.x, b.z).distance(p) < radius(b.make) + 0.2);
                if relief.coast(p) < 0.2 || built {
                    continue;
                }
                let mesh = library.mesh(["snag0", "snag1", "snag2"][(s + j) as usize % 3], &mut meshes);
                let size = Vec3::splat(SIZE * (0.6 + 0.35 * dice(s + 60 + j)));
                let lean = Quat::from_rotation_z((dice(s + 70 + j) - 0.5) * 0.4) * Quat::from_rotation_y(dice(s + 80 + j) * TAU);
                let at = Transform::from_xyz(p.x, relief.height(p) - 0.03, p.y).with_rotation(lean).with_scale(size);
                commands.spawn((Ours(flow.id), Snag(size), piece(&paints, mesh, 0xff_ffff, 0xff_ffff), at));
            }
        }
        // De petits feux courent dans l'herbe, le long de ses bords.
        flow.catches += dt * 3.0 * smooth(0.02, 0.2, flow.speed);
        while flow.catches >= 1.0 {
            flow.catches -= 1.0;
            flow.count = flow.count.wrapping_add(1);
            let s = flow.count.wrapping_mul(23);
            let side = if flow.count.is_multiple_of(2) { 1.0 } else { -1.0 };
            let p = bed.stream(now.head - 0.1 - 2.2 * dice(s), side * (1.0 + 0.16 * dice(s + 1))).0;
            if lit < MARGINS && relief.coast(p) > 0.2 && now.head > 0.8 && seen(play, &veil, p) {
                lit += 1;
                let at = vec3(p.x, relief.height(p) + 0.02, p.y);
                let fire = tinder.light(&paints, HERB, at, 0.24 + 0.2 * dice(s + 2));
                commands.spawn((Torch(1.6 + 2.0 * dice(s + 3)), Ours(flow.id), fire));
            }
        }
        if !look {
            continue;
        }
        let taken = |p: Vec2| bed.near(p).filter(|n| now.head > n.along + 0.1).map(|n| n.edge);
        for (e, at) in loose.iter().filter(|(_, at)| bed.area.contains(at.translation.xz())) {
            if taken(at.translation.xz()).is_some_and(|edge| edge > 0.05) {
                commands.entity(e).despawn();
            }
        }
        for b in play.buildings() {
            let (at, r) = (place(map, b.x, b.z), radius(b.make));
            if now.age > 0.0 || flow.homes.contains(&b.id) || !taken(at).is_some_and(|edge| edge > -0.6 * r) {
                continue;
            }
            flow.homes.insert(b.id);
            for j in 0..4 {
                let p = at + Vec2::from_angle((j as f32 + dice(b.id + j)) / 4.0 * TAU) * r * 0.62;
                let from = vec3(p.x, relief.height(p) + 0.3, p.y);
                let fire = tinder.light(&paints, WALL, from, 0.6 + 0.3 * dice(b.id * 3 + j));
                commands.spawn((Torch(14.0 + 5.0 * dice(b.id * 5 + j)), Ours(flow.id), fire));
            }
        }
    }
    // Les troncs noircis tombent en poussière avant la fin.
    for (snag, ours, mut at) in &mut snags {
        let age = fires.flows.iter().find(|f| f.id == ours.0).map_or(0.0, |f| f.now.age);
        if age > 110.0 {
            at.scale = snag.0 * smooth(165.0, 112.0, age).max(0.001);
        }
    }
    if !look {
        return;
    }
    let laid = || fires.flows.iter().filter(|f| fires.laid.contains(&f.id));
    let now = laid().filter(|f| f.now.head > 0.0 && f.now.age < REGROWS).flat_map(|f| {
        let near = f.path.iter().enumerate().filter(|(k, _)| f.now.head > *k as f32 - 2.0);
        near.map(|(k, &cell)| (cell as u32, k < f.taken))
    });
    let now = now.collect();
    if burnt.0 != now {
        burnt.0 = now;
    }
    // Ses lueurs, par crans : la carte des lampes n'est refaite que si l'une d'elles change.
    let glow = laid().filter_map(|f| Some((f, f.bed.as_ref()?))).flat_map(|(f, bed)| {
        let one = |k: usize| {
            let along = (k as f32 + 0.35) * GLOWS;
            let (fire, ember) = f.fire(along);
            let force = (1.2 * fire).max(0.4 * ember).max(0.35 * f.split(along) * (1.0 - fire));
            (bed.stream(along, 0.0).0, 6.5, force)
        };
        (0..(f.path.len() as f32 / GLOWS) as usize).map(one).chain([(bed.crater, 7.0, 1.2 * f.now.rise)])
    });
    let glow = glow.map(|(p, reach, force)| (p, reach, (force * 10.0).round() / 10.0));
    let glow: Vec<_> = glow.filter(|(p, _, force)| *force > 0.0 && seen(play, &veil, *p)).collect();
    if lamps.molten != glow {
        lamps.molten = glow;
    }
}

/// Tout ce qui bouge autour d'elle, et ce que l'on en entend.
pub fn spit(
    mut commands: Commands,
    (time, eye, sky): (Res<Time>, Res<Eye>, Res<Sky>),
    (session, isle, veil): (Res<Session>, Res<Isle>, Res<Veil>),
    (mut fires, forge, puffs): (ResMut<Fires>, Res<Forge>, Res<Puffs>),
    mut vents: Query<(&Vent, &Ours, &mut Transform, &mut MeshTag, &mut Visibility), Without<Pebble>>,
    mut pebbles: Query<(&Pebble, &Ours, &mut Transform), Without<Vent>>,
    mut hum: ResMut<Hum>,
) {
    if fires.flows.is_empty() {
        return;
    }
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let (dt, t) = (time.delta_secs().min(0.1), time.elapsed_secs());
    let fires = &mut *fires;
    for (vent, ours, mut at, mut tag, mut shown) in &mut vents {
        let Some(flow) = fires.flows.iter().find(|f| f.id == ours.0) else { continue };
        let ((fire, ember), age) = (flow.fire(vent.along), flow.now.age);
        // Blanche avant et après elle, noire et chaude tant qu'elle coule là.
        let cools = smooth(2.0, 20.0, age) * (1.0 - smooth(40.0, 85.0, age)) * smooth(-0.3, 0.5, flow.now.head - vent.along);
        let mist = (0.5 * (ember - fire).max(0.0) + 0.45 * cools).max(0.7 * flow.split(vent.along));
        let (thick, size, white) = if vent.last {
            let boils = flow.boils();
            (boils, 1.05 * vent.size * (0.35 + 0.65 * boils), 1.0)
        } else if fire > 0.3 {
            (0.5 * fire, 0.34 * vent.size, 0.0)
        } else {
            (mist, 0.2 * vent.size * (0.6 + 0.4 * mist), 0.85)
        };
        let ease = 1.0 - (-1.6 * dt).exp();
        at.scale = Vec3::splat((at.scale.x + (size - at.scale.x) * ease).max(0.001));
        // Par petits pas : elle passe d'une fumée à l'autre sans que l'on voie quand.
        let level = |now: u32, to: f32| {
            let to = ((to * 24.0).round() / 24.0 * 255.0) as u32;
            if now < to { (now + 11).min(to) } else { now.saturating_sub(11).max(to) }
        };
        let new = level(tag.value & 255, thick).max(1) | level(tag.value >> 8 & 255, white) << 8;
        if dt > 0.0 && new != tag.value {
            *tag = MeshTag::new(new);
        }
        shown.set_if_neq(if new & 255 > 8 { Visibility::Inherited } else { Visibility::Hidden });
    }
    for (Pebble(from, along), ours, mut at) in &mut pebbles {
        let Some(flow) = fires.flows.iter().find(|f| f.id == ours.0) else { continue };
        let taken = flow.now.head > along - 0.1 || flow.now.age > 0.0;
        let split = if taken { 0.0 } else { flow.split(*along) };
        let size = from.scale.x * smooth(0.0, 0.3, split);
        if size <= 0.0 && at.scale.x <= 0.0 {
            continue;
        }
        // Ils sautillent chacun à son rythme, par à-coups.
        let beat = t * 19.0 + along * 47.0;
        let burst = smooth(0.1, 0.8, (t * 2.3 + along * 9.0).sin()) * split;
        at.scale = Vec3::splat(size);
        at.translation = from.translation + vec3(0.012 * (beat * 0.7).sin(), 0.055 * beat.sin().abs(), 0.0) * burst;
        let tilt = Quat::from_euler(EulerRot::XYZ, 0.16 * beat.cos() * burst, 0.0, 0.14 * (beat * 1.3).sin() * burst);
        at.rotation = tilt * from.rotation;
    }

    let wind = sky.blows() * 1.3;
    for flow in fires.flows.iter_mut().filter(|f| fires.laid.contains(&f.id)) {
        let Some(bed) = flow.bed.clone() else { continue };
        let (now, long) = (flow.now, flow.path.len() as f32);
        if !play.paused {
            listen(flow, &bed, &eye, &mut hum, |p| seen(play, &veil, p));
        }
        // De loin, on ne verrait rien de tout cela.
        let near = smooth(62.0, 34.0, eye.far);
        let pours = smooth(0.0, 0.3, now.head) * (1.0 - smooth(8.0, 26.0, now.age));
        for (k, spit) in SPITS.into_iter().enumerate() {
            let rate = match spit {
                Spit::Drop => 13.0 * pours * near,
                Spit::Soot => 5.0 * pours,
                Spit::Breath => 7.0 * now.warn * near * smooth(0.5, 0.0, now.head),
                Spit::Steam => 13.0 * flow.boils(),
                Spit::Clod => 9.0 * smooth(0.03, 0.3, flow.speed) * near,
            };
            flow.due[k] += rate * dt;
            while flow.due[k] >= 1.0 {
                flow.due[k] -= 1.0;
                flow.count = flow.count.wrapping_add(1);
                let s = flow.count.wrapping_mul(13);
                let (along, side) = match spit {
                    Spit::Drop | Spit::Soot => {
                        (now.head - 0.3 - dice(s) * flow.hot().min(now.head).max(0.4), (dice(s + 1) - 0.5) * 1.3)
                    }
                    Spit::Breath => (dice(s) * long * now.warn, (dice(s + 1) - 0.5) * 1.4),
                    Spit::Steam => (long - 0.2 - 0.9 * dice(s), (dice(s + 1) - 0.5) * 2.2),
                    Spit::Clod => (now.head - 0.35 - 0.5 * dice(s), (dice(s + 1) - 0.5) * 1.5),
                };
                let p = bed.stream(along, side).0;
                if seen(play, &veil, p) {
                    let high = if spit == Spit::Breath { 0.02 } else { 0.24 };
                    throw(&mut commands, (&forge, &puffs), (spit, s), vec3(p.x, relief.ground(p) + high, p.y), wind);
                }
            }
        }
    }
}

fn throw(commands: &mut Commands, (forge, puffs): (&Forge, &Puffs), (spit, s): (Spit, u32), at: Vec3, wind: Vec2) {
    let a = dice(s + 2) * TAU;
    let away = vec3(a.sin(), 0.0, a.cos());
    let still = Puff { push: Vec3::Y * 0.12, fall: 0.0, age: 0.0, life: 0.9, size: (0.02, 0.04 + 0.06 * dice(s + 4)) };
    match spit {
        Spit::Drop if dice(s + 3) < 0.4 => forge.puff(commands, &forge.ember, at - Vec3::Y * 0.04, still),
        Spit::Drop => {
            let push = away * (0.35 + 0.9 * dice(s + 4)) + Vec3::Y * (1.5 + 2.2 * dice(s + 5));
            let size = (0.028 + 0.045 * dice(s + 7).powi(2), 0.02);
            let ink = if dice(s + 8) < 0.45 { &forge.blaze } else { &forge.ember };
            forge.puff(commands, ink, at, Puff { push, fall: 8.0, life: 0.5 + 0.35 * dice(s + 6), size, ..still });
        }
        Spit::Soot => {
            let push = vec3(wind.x, 1.1 + 0.8 * dice(s + 4), wind.y) + away * 0.2;
            let size = (0.32 + 0.4 * dice(s + 5), 1.3 + 0.9 * dice(s + 6));
            puffs.one(commands, Fluff::Black, at + Vec3::Y * 0.15, push, size);
        }
        Spit::Breath => {
            let push = vec3(wind.x * 0.4, 0.9 + 0.6 * dice(s + 4), wind.y * 0.4);
            puffs.one(commands, Fluff::White, at, push, (0.12 + 0.16 * dice(s + 5), 0.8 + 0.6 * dice(s + 6)));
        }
        Spit::Steam => {
            let push = vec3(wind.x, 1.7 + 2.0 * dice(s + 4), wind.y) + away * (0.5 + 0.7 * dice(s + 7));
            let puff = (0.35 + 0.55 * dice(s + 5), 0.9 + 0.9 * dice(s + 6));
            puffs.one(commands, Fluff::White, at - Vec3::Y * 0.12, push, if s.is_multiple_of(4) { (0.05, 0.6) } else { puff });
        }
        Spit::Clod => {
            let push = away * 0.5 + Vec3::Y * 0.7;
            let size = (0.07 + 0.05 * dice(s + 5), 0.05);
            forge.puff(commands, &forge.clod, at + Vec3::Y * 0.1, Puff { push, fall: 6.0, life: 0.55, size, ..still });
        }
    }
}

/// Elle gronde et crépite là où elle est liquide, au plus près de l'œil ; et siffle dans l'eau.
fn listen(flow: &Flow, bed: &Bed, eye: &Eye, hum: &mut Hum, seen: impl Fn(Vec2) -> bool) {
    let loud = |p: Vec2| nearby(p, eye.at, eye.far);
    let spots = (0..flow.path.len()).map(|k| k as f32 + 0.5).map(|along| {
        let (fire, ember) = flow.fire(along);
        (bed.stream(along, 0.0).0, fire.max(0.35 * ember).max(0.5 * flow.split(along)))
    });
    let best = spots.filter(|(p, force)| *force > 0.02 && seen(*p)).map(|(p, force)| (p, force * loud(p)));
    if let Some((p, force)) = best.max_by(|a, b| a.1.total_cmp(&b.1)) {
        hum.add(Craft::Lava, force, p);
    }
    let (end, boils) = (bed.stream(flow.path.len() as f32 - 0.4, 0.0).0, flow.boils());
    if boils > 0.0 && seen(end) {
        hum.add(Craft::Hiss, boils * loud(end), end);
    }
}
