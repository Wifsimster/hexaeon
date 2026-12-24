//! Les bêtes à l'écran : leur allure, ce qu'elles font, et ce qu'il en reste une fois à terre.

use std::collections::HashMap;
use std::f32::consts::{PI, TAU};

use bevy::prelude::*;
use sim::{Event, Mood, Species, Target};

use crate::beasts::{Beast, Gait, beast};
use crate::eye::{Eye, Lens, Posed};
use crate::game::{Isle, Play, Session};
use crate::hand::{Hand, Picked};
use crate::look::Paints;
use crate::look::library::{Library, piece};
use crate::marks::{Marks, health};
use crate::settings::{Bars, Settings};
use crate::units::{DETAIL, between, spot};

/// De quoi reconnaître un assemblage : la bête, son allure, son mouvement, l'image, la version légère.
type Cast = (Beast, usize, Gait, usize, bool);

/// Les assemblages déjà faits. Il y en a des milliers : on ne fait que ceux que l'on voit.
#[derive(Resource, Default)]
pub struct Casts(HashMap<Cast, Handle<Mesh>>);

impl Casts {
    pub fn get(&mut self, cast: Cast, library: &Library, meshes: &mut Assets<Mesh>) -> Handle<Mesh> {
        let (who, look, gait, frame, light) = cast;
        self.0.entry(cast).or_insert_with(|| meshes.add(beast(library, who, look, gait, frame, light).mesh())).clone()
    }
}

/// L'image d'un mouvement, à cette part de son cycle.
pub fn frame(who: Beast, gait: Gait, part: f32) -> usize {
    let n = who.frames(gait);
    ((part.rem_euclid(1.0) * n as f32) as usize).min(n.saturating_sub(1))
}

pub fn who(species: Species) -> Beast {
    match species {
        Species::Hare => Beast::Hare,
        Species::Aurochs => Beast::Aurochs,
        Species::Deer => Beast::Deer,
        Species::Boar => Beast::Boar,
        Species::Moose => Beast::Moose,
        Species::Ibex => Beast::Ibex,
        Species::Lizard => Beast::Lizard,
        Species::Seal => Beast::Seal,
    }
}

/// Un mâle, des femelles, un petit de temps en temps : chacun garde son allure toute sa vie.
fn look(b: &sim::Beast) -> usize {
    [0, 1, 1, 2, 1][b.id as usize % 5]
}

pub fn girth(b: &sim::Beast) -> f32 {
    who(b.species).girth(look(b))
}

#[derive(Component)]
struct Body {
    id: u32,
    cast: Cast,
    turn: f32,
    walked: f32,
    /// Depuis combien de temps elle ne bouge plus, et depuis quand elle est à terre.
    still: f32,
    down: f32,
}

/// Ce qu'elle fait, et où en est son geste.
fn doing(b: &sim::Beast, body: &Body, now: f32) -> (Gait, f32) {
    let who = body.cast.0;
    let idle = |gait: Gait| (gait, now / who.lasts(gait) + b.id as f32 * 0.37);
    match b.mood {
        Mood::Dead => (Gait::Fall, (body.down / who.lasts(Gait::Fall)).min(0.999)),
        // Le coup porte au milieu du geste.
        Mood::Charge(_) if let Some(since) = b.blow() => (Gait::Strike, 0.5 + since),
        mood if body.still < 0.12 => {
            let gait = if matches!(mood, Mood::Flee | Mood::Charge(_)) { Gait::Run } else { Gait::Walk };
            (gait, body.walked / who.stride(gait))
        }
        // Elle broute, puis lève la tête un moment.
        Mood::Graze if (now / 5.0 + b.id as f32 * 0.61).sin() > -0.3 => idle(Gait::Graze),
        _ => idle(Gait::Rest),
    }
}

/// Vers quoi elle se tourne quand elle ne marche pas.
fn toward(play: &Play, b: &sim::Beast) -> Option<Vec2> {
    if let Mood::Charge(id) = b.mood { spot(play, Target::Unit(id)) } else { None }
}

#[allow(clippy::too_many_arguments)]
fn show(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    (isle, eye, settings): (Res<Isle>, Res<Eye>, Res<Settings>),
    (picked, paints, library): (Res<Picked>, Res<Paints>, Res<Library>),
    (mut casts, mut meshes, mut marks): (ResMut<Casts>, ResMut<Assets<Mesh>>, ResMut<Marks>),
    mut bodies: Query<(Entity, &mut Body, &mut Mesh3d, &mut Transform), Without<Lens>>,
    camera: Query<&Transform, With<Lens>>,
) {
    let (Some(play), Some(relief), Ok(camera)) = (&session.play, &isle.relief, camera.single()) else {
        bodies.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    let (dt, now) = (time.delta_secs().min(0.1), time.elapsed_secs());
    let light = eye.far > DETAIL;
    let mut known = Vec::new();
    for (e, mut body, mut mesh, mut at) in &mut bodies {
        // Une autre partie a pu commencer avec les mêmes numéros.
        let Some(b) = play.beast(body.id).filter(|b| who(b.species) == body.cast.0) else {
            commands.entity(e).despawn();
            continue;
        };
        known.push(body.id);
        let to = between(play, b.id, (b.x, b.z));
        let step = to - at.translation.xz();
        let gone = step.length();
        if play.paused {
            continue;
        }
        let moving = !b.dead() && gone > 0.0005 && gone < 2.0;
        body.still = if moving { 0.0 } else { body.still + dt };
        body.down = if b.dead() { body.down + dt } else { 0.0 };
        if moving {
            body.walked += gone;
        }
        let want = match toward(play, b) {
            Some(p) if !moving => Some((p.x - to.x).atan2(p.y - to.y)),
            _ if moving => Some(step.x.atan2(step.y)),
            _ => None,
        };
        if let Some(want) = want {
            let gap = (want - body.turn + PI).rem_euclid(TAU) - PI;
            body.turn += gap * (1.0 - (-9.0 * dt).exp());
        }
        let (gait, part) = doing(b, &body, now);
        let cast = (body.cast.0, body.cast.1, gait, frame(body.cast.0, gait, part), light);
        if cast != body.cast {
            body.cast = cast;
            mesh.0 = casts.get(cast, &library, &mut meshes);
        }
        // Ce que l'on emporte ne se voit plus.
        let nature = b.species.nature();
        let left = b.meat as f32 / nature.meat as f32;
        let high = cast.0.tall(cast.1);
        let height = relief.floor(to) - (1.0 - left) * 0.3 * high;
        let y = if gone > 2.0 { height } else { at.translation.y + (height - at.translation.y) * (1.0 - (-14.0 * dt).exp()) };
        *at = Transform::from_xyz(to.x, y, to.y).with_rotation(Quat::from_rotation_y(body.turn));

        let part = b.hp as f32 / nature.hp as f32;
        let hurt = part < 1.0 && settings.bars != Bars::Picked;
        if !b.dead() && (hurt || picked.look == Some(Target::Beast(b.id))) {
            marks.bar(camera, vec3(to.x, y + high + 0.2, to.y), (0.5, 0.06), part, health(part));
        }
    }
    let falls = |id: u32| play.events.contains(&Event::Downed(id));
    for b in play.beasts().filter(|b| !known.contains(&b.id)) {
        let to = between(play, b.id, (b.x, b.z));
        let gait = if b.dead() { Gait::Fall } else { Gait::Rest };
        let who = who(b.species);
        let cast = (who, look(b), gait, if b.dead() { who.frames(gait) - 1 } else { 0 }, light);
        let turn = b.id as f32 * 2.4;
        commands.spawn((
            Body { id: b.id, cast, turn, walked: 0.0, still: 1.0, down: if falls(b.id) { 0.0 } else { 60.0 } },
            piece(&paints, casts.get(cast, &library, &mut meshes), 0xff_ffff, 0xff_ffff),
            Transform::from_xyz(to.x, relief.floor(to), to.y).with_rotation(Quat::from_rotation_y(turn)),
        ));
    }
}

pub struct WildPlugin;

impl Plugin for WildPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Casts>().add_systems(Update, show.after(Hand).after(Posed));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_beast_knows_what_its_life_asks() {
        for species in Species::ALL {
            let who = who(species);
            for gait in [Gait::Rest, Gait::Graze, Gait::Walk, Gait::Run, Gait::Fall] {
                assert!(who.frames(gait) > 0 && who.lasts(gait) > 0.0, "{species:?} {gait:?}");
            }
            assert_eq!(who.frames(Gait::Strike) > 0, species.fierce(), "{species:?}");
            assert_eq!(frame(who, Gait::Walk, 0.999), who.frames(Gait::Walk) - 1);
        }
    }
}
