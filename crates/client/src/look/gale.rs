//! Le vent à l'écran. Il couche l'herbe, les feux et les fumées du côté où il va ; celle d'une usine s'étend jusqu'où elle salit
//! la terre, et l'on voit où elle ira avant même de bâtir. Voir `sim::wind`.

use std::collections::HashMap;

use bevy::camera::visibility::NoFrustumCulling;
use bevy::light::NotShadowCaster;
use bevy::mesh::MeshTag;
use bevy::prelude::*;
use sim::grid::HEX;
use sim::{Biome, Building, Event, Make, TICK_MS, Target, Twist};

use super::library::{Library, Model, SIZE};
use super::snow::squares;
use super::veil::Veil;
use super::{Paint, Paints, Sky};
use crate::eye::Posed;
use crate::game::{Isle, Session};
use crate::hand::{Mode, Picked};
use crate::relief::dice;
use crate::town::{shape, stand, tall, upright};

/// Celui du menu, et des parties sans vent.
const USUAL: Vec2 = Vec2::new(0.86, 0.5);
/// Ce que vit une bouffée, en secondes, comme dans `air.wesl` : le bout d'une fumée va encore où soufflait le vent quand elle
/// est sortie.
const LIVES: f32 = 14.0;
/// On ne relit les matières que si l'on y voit une différence.
const LEAST: f32 = 0.008;
/// `globals.time` repart de zéro au bout d'une heure.
const HOUR: f32 = 3600.0;
const PUFFS: u32 = 48;
/// Jusqu'où va une fumée que rien n'emporte.
const STILL: f32 = 2.5;
/// Combien de flammèches à chaque fois que le feu gagne, et en combien de secondes elles partent : d'une fois à l'autre.
const EMBERS: u32 = 34;
const GUST: f32 = 3.0;

impl Sky {
    /// Il change de côté. Ce qu'il a déjà emporté reste où c'est : rien ne saute.
    fn veer(&mut self, wind: Vec2, last: Vec2, now: f32) {
        let since = if now < self.drift.z { now + HOUR } else { now } - self.drift.z;
        let gone = self.drift.xy() + self.wind.xy() * since;
        self.drift = vec4(gone.x, gone.y, now, 0.0);
        self.last = last.extend(0.0).extend(0.0);
        (self.wind.x, self.wind.y) = (wind.x, wind.y);
    }
}

fn turn(time: Res<Time>, session: Res<Session>, veil: Res<Veil>, mut sky: ResMut<Sky>, mut game: Local<u32>) {
    let world = session.play.as_ref().map(|play| &play.world);
    let at = |ago: f32| {
        let past = world.and_then(|w| w.wind_at(w.tick.saturating_sub((ago * 1000.0) as u32 / TICK_MS as u32)));
        past.map_or(USUAL, |(x, z)| vec2(x as f32, z as f32) / 1024.0)
    };
    let (wind, last, now) = (at(0.0), at(LIVES), time.elapsed_secs_wrapped());
    let new = std::mem::replace(&mut *game, session.games) != session.games;
    let moved = wind.distance(sky.wind.xy()).max(last.distance(sky.last.xy())) > LEAST;
    if now < sky.drift.z || moved && (new || veil.ripe(time.delta_secs())) {
        sky.veer(wind, last, now);
    }
}

/// La fumée d'une cheminée : de quel bâtiment, ou de celui que l'on s'apprête à poser.
#[derive(Component)]
struct Stack(Option<u32>);

/// Ce que le shader doit en savoir : jusqu'où elle va, et à quel point elle est noire.
fn tag(make: Make, age: u8, wind: bool) -> MeshTag {
    let far = if wind { make.smoke() as f32 / HEX as f32 } else { STILL };
    let black = (make.marks(age) as f32 / -200.0).clamp(0.0, 1.0);
    MeshTag::new((far * 8.0).min(255.0) as u32 | ((black * 255.0) as u32) << 8)
}

/// Le haut de sa cheminée : son point le plus haut, sans ce qui flotte au vent.
pub fn crest(model: &Model) -> Vec3 {
    let still = model.points().zip(&model.mat).filter(|(_, m)| m[0] == 0).map(|(p, _)| p);
    still.max_by(|a, b| a.y.total_cmp(&b.y)).unwrap_or(Vec3::Y)
}

#[allow(clippy::too_many_arguments)]
fn smoke(
    mut commands: Commands,
    (session, isle, picked, paints): (Res<Session>, Res<Isle>, Res<Picked>, Res<Paints>),
    library: Res<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut old: Query<(Entity, &Stack, &mut Transform, &mut MeshTag)>,
    mut puffs: Local<Option<Handle<Mesh>>>,
    mut crests: Local<HashMap<(Make, Biome, u8), Vec3>>,
) {
    let mut wanted = HashMap::new();
    if let (Some(play), Some(relief)) = (&session.play, &isle.relief) {
        let wind = play.world.rules.plays(Twist::Wind);
        let mut add = |key: Option<u32>, (make, ground, age): (Make, Biome, u8), stands: Transform| {
            let top = crests.entry((make, ground, age)).or_insert_with(|| crest(library.model(&shape(make, ground, age, 0))));
            let at = Transform::from_translation(stands.with_scale(Vec3::splat(SIZE)).transform_point(*top));
            wanted.insert(key, (at, tag(make, age, wind)));
        };
        let smokes = |b: &&Building| b.done() && b.hp > 0 && b.make.marks(b.age) < 0;
        for b in play.buildings().filter(smokes) {
            add(Some(b.id), (b.make, b.ground, b.age), stand(relief, play, (b.x, b.z), b.turn));
        }
        // On voit où ira la fumée avant de bâtir.
        let (ground, age) = (picked.ground, play.world.age(play.me));
        let ghost = picked.ghost.filter(|g| matches!(picked.mode, Mode::Place(_)) && g.no.is_none() && g.make.marks(age) < 0);
        if let Some(g) = ghost {
            add(None, (g.make, ground, age), upright(relief, g.at, g.angle));
        }
    }
    for (e, Stack(key), mut at, mut dye) in &mut old {
        match wanted.remove(key) {
            Some((to, new)) => {
                at.set_if_neq(to);
                dye.set_if_neq(new);
            }
            None => commands.entity(e).despawn(),
        }
    }
    for (key, (at, dye)) in wanted {
        let new = || {
            let all = (0..PUFFS).map(|k| (vec3(k as f32 / PUFFS as f32, dice(k * 3 + 5), 0.0), dice(k + 170)));
            meshes.add(squares(all, 2))
        };
        let look = (Mesh3d(puffs.get_or_insert_with(new).clone()), MeshMaterial3d::<Paint>(paints.air.clone()), dye);
        commands.spawn((Stack(key), look, at, NoFrustumCulling, NotShadowCaster));
    }
}

/// Une flammèche, d'un toit à l'autre.
#[derive(Component)]
struct Ember {
    from: Vec3,
    to: Vec3,
    /// Depuis quand elle vole : moins que rien si elle attend son tour.
    age: f32,
    life: f32,
    seed: u32,
}

impl Ember {
    /// Elle monte dans la chaleur, puis le vent la couche.
    fn at(&self, k: f32) -> Vec3 {
        let far = self.from.distance(self.to);
        let wave = (k * 9.0 + self.seed as f32).sin() * 0.12 * far.min(2.0);
        let side = (self.to - self.from).cross(Vec3::Y).normalize_or_zero() * wave * (1.0 - k);
        self.from.lerp(self.to, k.powf(1.25)) + Vec3::Y * (0.35 * far + 0.4) * (k * (1.0 - k) * 4.0).powf(0.8) + side
    }
}

/// Ce que `sim::wind` fait au feu, on le voit passer.
fn embers(
    mut commands: Commands,
    time: Res<Time>,
    (session, isle): (Res<Session>, Res<Isle>),
    (mut meshes, mut materials): (ResMut<Assets<Mesh>>, ResMut<Assets<StandardMaterial>>),
    mut all: Query<(Entity, &mut Ember, &mut Transform)>,
    mut stuff: Local<Option<(Handle<Mesh>, Handle<StandardMaterial>)>>,
    mut count: Local<u32>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        all.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    for (e, mut ember, mut at) in &mut all {
        ember.age += time.delta_secs();
        let k = ember.age / ember.life;
        if k >= 1.0 {
            commands.entity(e).despawn();
        } else if k >= 0.0 {
            let (here, next) = (ember.at(k), ember.at(k + 0.03));
            let size = (0.02 + 0.022 * dice(ember.seed + 7)) * (k * 8.0).min(1.0) * (1.0 - k * k * 0.75);
            *at = Transform::from_translation(here).with_scale(vec3(size, size, size * 2.4)).looking_at(next, Vec3::Y);
        }
    }
    let roof = |b: &Building| {
        let stands = stand(relief, play, (b.x, b.z), b.turn);
        stands.translation + Vec3::Y * tall(b.make, b.ground, b.age) * 0.72
    };
    let caught = play.events.iter().filter_map(|e| match e {
        Event::Hurt { on: Target::Building(id), by: None, .. } => play.building(*id),
        _ => None,
    });
    for b in caught.filter(|b| play.watches(b)) {
        let lights = |f: &&Building| f.blazing() && play.world.downwind(f).is_some_and(|to| to.id == b.id);
        for from in play.world.buildings.iter().filter(lights) {
            for k in 0..EMBERS {
                *count = count.wrapping_add(1);
                let s = *count * 11;
                let around = |s: u32| (vec3(dice(s), dice(s + 1) * 0.5, dice(s + 2)) - vec3(0.5, 0.25, 0.5)) * 0.9;
                let (from, to) = (roof(from) + around(s), roof(b) + around(s + 3));
                let age = -(k as f32 + dice(s + 6)) / EMBERS as f32 * GUST;
                let look = stuff.get_or_insert_with(|| {
                    let glow = Color::linear_rgb(1.7, 0.36, 0.02);
                    let ball = Sphere::new(1.0).mesh().ico(1).expect("une petite boule");
                    (meshes.add(ball), materials.add(StandardMaterial { base_color: glow, unlit: true, ..default() }))
                });
                let ember = Ember { from, to, age, life: 1.0 + 0.6 * dice(s + 7), seed: s };
                let look = (Mesh3d(look.0.clone()), MeshMaterial3d(look.1.clone()), NotShadowCaster);
                commands.spawn((ember, look, Transform::from_translation(from).with_scale(Vec3::ZERO)));
            }
        }
    }
}

pub struct GalePlugin;

impl Plugin for GalePlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, (turn.before(super::veil::lift), smoke.after(Posed), embers));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_the_wind_carries_never_jumps() {
        let mut sky = Sky::default();
        let gone = |sky: &Sky, now: f32| sky.drift.xy() + sky.wind.xy() * (now - sky.drift.z);
        let (mut now, mut was) = (0.0, Vec2::ZERO);
        for k in 0..400 {
            now += 0.1;
            let here = gone(&sky, now);
            assert!(here.distance(was) < 0.11, "{was} puis {here}");
            let wind = Vec2::from_angle(k as f32 * 0.02);
            sky.veer(wind, wind, now);
            assert!(gone(&sky, now).distance(here) < 1e-3);
            was = here;
        }
        // Et quand l'horloge repart de zéro.
        sky.veer(Vec2::X, Vec2::X, HOUR - 0.1);
        let here = gone(&sky, HOUR - 0.1);
        sky.veer(Vec2::X, Vec2::X, 0.1);
        assert!(gone(&sky, 0.1).distance(here) < 0.21);
    }
}
