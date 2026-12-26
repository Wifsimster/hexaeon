//! Les statues : quand une légende tombe, les siens lui en dressent une près du foyer. C'est elle, avec sa parure, ses armes et
//! sa monture, en pierre, en bronze ou en lumière selon l'époque ; à ses pieds, une couronne et deux petites lampes.

use bevy::prelude::*;
use sim::{Biome, Event, Fame, Kind, Legend, Make};

use crate::eye::{Eye, Posed};
use crate::folk::{HEROIC, LOOKS, Role, deed, person};
use crate::game::{Isle, Play, Session};
use crate::glory::Glitter;
use crate::hand::Hand;
use crate::look::Paints;
use crate::look::cast::Matter;
use crate::look::library::{Library, Model, piece};
use crate::palette::TEAMS;
use crate::puff::{Fluff, Puffs};
use crate::relief::{dice, place, smooth};
use crate::riders;
use crate::units::DETAIL;

/// Le rayon de son socle, en rayons d'hexagone. Celui d'un cavalier est un peu plus long.
pub const WIDE: f32 = 0.41;
const LONGER: f32 = 1.22;
/// La hauteur du dessus de chaque socle. La même que `TOPS` dans `tools/models/legends/statue.ts`.
const TOPS: [f32; 6] = [0.27, 0.3, 0.33, 0.35, 0.33, 0.3];
/// De combien elle est plus grande que nature. À cheval, elle tient sur un socle : c'est la bête qui décide.
const LARGER: f32 = 1.24;
const RIDDEN: f32 = 0.92;
/// Ce qu'une bête occupe au plus, du poitrail à la croupe.
const SPAN: f32 = 1.3;
const WHITE: u32 = 0xff_ffff;

/// De qui est-ce la statue : son exploit, son métier, son époque, son sol.
pub type Hero = (Fame, Kind, u8, Biome);

/// La statue entière, sur son socle, tournée vers +z. `look` : son allure de son vivant.
pub fn sculpted(library: &Library, (fame, kind, age, ground): Hero, look: usize, light: bool) -> Model {
    let far = if light { "~" } else { "" };
    let mut all = Model::default();
    let mounted = kind == Kind::Rider;
    let long = if mounted { LONGER } else { 1.0 };
    let base = library.model(&format!("{}:plinth@{}{far}", deed(fame), age + 1));
    all.add(base, Transform::from_scale(vec3(1.0, 1.0, long)), None);
    let gift = library.model(&format!("statue:gift@{}{far}", age + 1));
    all.add(gift, Transform::from_xyz(0.0, 0.0, WIDE * (long - 1.0)), None);

    let mut hero = if mounted {
        riders::statue(library, (ground, age, (look, Some(fame))), light)
    } else {
        person(library, Role { fame: Some(fame), ..Role::new(kind, age, look) }, HEROIC + fame as usize, light)
    };
    hero.cast(Matter::of(age));
    let top = TOPS[usize::from(age)];
    let at = if mounted {
        // Ses pattes au milieu du socle, et la queue où elle veut.
        let feet = hero.points().filter(|p| p.y < 0.12).map(|p| p.z);
        let (low, high) = feet.fold((f32::MAX, f32::MIN), |(low, high), z| (low.min(z), high.max(z)));
        let size = RIDDEN * (SPAN / (high - low + 0.35)).min(1.0);
        Transform::from_xyz(0.0, top, -(low + high) / 2.0 * size).with_scale(Vec3::splat(size))
    } else {
        Transform::from_xyz(0.0, top, 0.0).with_scale(Vec3::splat(LARGER))
    };
    all.add(&hero, at, None);
    all
}

/// Une statue que l'on connaît : son rang parmi les légendes, sa place, et vers où elle regarde.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Standing {
    pub rank: usize,
    pub owner: u8,
    pub age: u8,
    pub at: Vec2,
    pub turn: f32,
}

impl Standing {
    /// Droit devant elle.
    pub fn front(&self) -> Vec2 {
        vec2(self.turn.sin(), self.turn.cos())
    }
}

/// Celles que l'on a déjà vues. Elles veillent : chacune tourne le dos au foyer des leurs.
pub fn all(play: &Play) -> impl Iterator<Item = Standing> {
    let world = &play.world;
    world.legends.iter().enumerate().filter_map(move |(rank, l)| {
        let s = l.statue.filter(|s| play.knows(s.x, s.z))?;
        let at = place(&world.map, s.x, s.z);
        let hearths = world.buildings.iter().filter(|b| b.owner == l.owner && b.make == Make::Hearth);
        let ways = hearths.map(|b| at - place(&world.map, b.x, b.z));
        let way = ways.min_by(|a, b| a.length_squared().total_cmp(&b.length_squared()));
        let turn = way.map_or(dice(l.id) * std::f32::consts::TAU, |way| way.x.atan2(way.y));
        Some(Standing { rank, owner: l.owner, age: l.age, at, turn })
    })
}

/// Une statue à l'écran, de près et de loin.
#[derive(Component)]
struct Monument {
    rank: usize,
    light: bool,
    looks: [Option<Handle<Mesh>>; 2],
    /// Depuis combien de secondes on la dresse. Au-delà de `RISING`, elle est là depuis toujours.
    age: f32,
    /// Sa hauteur, et de combien il faut la serrer pour qu'elle tienne d'abord sous sa toile.
    tall: f32,
    slim: f32,
}

/// La toile du premier jour.
#[derive(Component)]
struct Sheet(Entity);

/// Elle sort de terre dans la poussière, sous sa toile ; on attend un peu ; puis on tire la toile.
const RISING: f32 = 3.4;
const GROWN: f32 = 1.1;
const PULLED: f32 = 1.9;
/// La largeur de la toile, et ce qu'elle laisse au-dessus de la tête.
const CLOTH: f32 = 1.5;
const SLACK: f32 = 0.12;

/// Le rayon de la toile à cette part de sa hauteur, comptée d'en haut : `veil` dans `tools/models/legends/statue.ts`, au creux
/// des plis.
fn draped(down: f32) -> f32 {
    let v = down.powf(1.0 / 1.12);
    0.3 * (v * 5.0).min(1.0).powf(0.55) + 0.22 * v.powf(0.85) - 0.09 * v.powf(1.4)
}

/// Sa hauteur, et ce qu'il faut la serrer : un cimier ou une ramure demanderaient une toile grande comme une maison.
fn wrapped(model: &Model) -> (f32, f32) {
    let tall = model.points().map(|p| p.y).fold(0.5, f32::max);
    let wide = model.points().map(|p| p.xz().length() / draped(1.0 - p.y.max(0.0) / (tall + SLACK)));
    (tall, CLOTH / wide.fold(CLOTH, f32::max))
}

fn hero(l: &Legend) -> Hero {
    (l.fame, l.kind, l.age, l.ground)
}

fn made(library: &Library, l: &Legend, light: bool) -> Model {
    sculpted(library, hero(l), l.id as usize % LOOKS, light)
}

#[allow(clippy::too_many_arguments)]
fn raise(
    mut commands: Commands,
    session: Res<Session>,
    (isle, eye, paints): (Res<Isle>, Res<Eye>, Res<Paints>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut all_shown: Query<(Entity, &mut Monument, &mut Mesh3d)>,
    mut fresh: Local<Vec<usize>>,
    mut game: Local<u32>,
) {
    if session.turned(&mut game) {
        fresh.clear();
        all_shown.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    }
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    fresh.extend(play.events.iter().filter_map(|e| if let Event::Mourned(rank) = e { Some(*rank) } else { None }));
    let light = eye.far > DETAIL;
    let side = usize::from(light);
    // Une statue demande quelques millisecondes : une seule par image, et l'on ne sent rien.
    let mut busy = false;
    let mut known = Vec::new();
    for (e, mut one, mut shown) in &mut all_shown {
        // Un village n'en garde que quelques-unes : la plus ancienne s'en va.
        let Some(l) = play.world.legends.get(one.rank).filter(|l| l.statue.is_some()) else {
            commands.entity(e).despawn();
            continue;
        };
        known.push(one.rank);
        if one.light == light {
            continue;
        }
        if one.looks[side].is_none() && !busy {
            busy = true;
            one.looks[side] = Some(meshes.add(made(&library, l, light).mesh()));
        }
        if let Some(look) = one.looks[side].clone() {
            (shown.0, one.light) = (look, light);
        }
    }
    let new = all(play).find(|s| !busy && !known.contains(&s.rank));
    let Some(s) = new else { return };
    let model = made(&library, &play.world.legends[s.rank], light);
    let (tall, slim) = wrapped(&model);
    let mesh = meshes.add(model.mesh());
    let mut looks = [None, None];
    looks[side] = Some(mesh.clone());
    let rises = fresh.contains(&s.rank);
    fresh.retain(|rank| *rank != s.rank);
    let at = Transform::from_xyz(s.at.x, relief.floor(s.at) - 0.02, s.at.y).with_rotation(Quat::from_rotation_y(s.turn));
    let age = if rises { 0.0 } else { RISING };
    let team = TEAMS[usize::from(s.owner)];
    let body =
        commands.spawn((Monument { rank: s.rank, light, looks, age, tall, slim }, piece(&paints, mesh, team, WHITE), at)).id();
    if rises {
        let cloth = piece(&paints, library.mesh("statue:veil", &mut meshes), team, WHITE);
        commands.spawn((Sheet(body), cloth, at.with_scale(Vec3::splat(0.001))));
        commands.entity(body).insert(at.with_scale(vec3(1.0, 0.001, 1.0)));
    }
}

/// Les trois premières secondes.
fn unveil(
    mut commands: Commands,
    (time, puffs, glitter): (Res<Time>, Res<Puffs>, Res<Glitter>),
    mut all: Query<(Entity, &mut Monument, &mut Transform), Without<Sheet>>,
    mut sheets: Query<(Entity, &Sheet, &mut Transform)>,
) {
    let dt = time.delta_secs().min(0.1);
    for (e, mut one, mut at) in &mut all {
        if one.age >= RISING {
            continue;
        }
        let was = one.age;
        one.age += dt;
        let t = one.age;
        let passed = |s: f32| was < s && t >= s || was == 0.0 && s == 0.0;
        // Elle monte par à-coups, comme ce que l'on hisse à la corde.
        let up = (t / GROWN).min(1.0);
        let high = smooth(0.0, 1.0, up) + 0.03 * (up * 19.0).sin() * (1.0 - up);
        // Serrée sous la toile, elle se déploie dès qu'on la tire.
        let slim = one.slim + (1.0 - one.slim) * smooth(PULLED + 0.12, PULLED + 0.42, t);
        at.scale = vec3(slim, high.clamp(0.001, 1.1), slim);
        let foot = at.translation;
        for (k, s) in [0.0, 0.22, 0.45, 0.7, 0.95].into_iter().enumerate() {
            if passed(s) {
                puffs.ring(&mut commands, Fluff::Dust, foot, 0.3 + 0.05 * k as f32, 11);
                let rough = |n: u32| dice(k as u32 * 17 + n) - 0.5;
                let from = foot + vec3(rough(1) * 0.5, 0.15 + 0.2 * k as f32, rough(2) * 0.5);
                puffs.one(&mut commands, Fluff::Dust, from, vec3(rough(3), 0.7, rough(4)), (0.62, 1.2));
            }
        }
        let wide = vec3(CLOTH, one.tall + SLACK, CLOTH);
        for (cloth, sheet, mut lies) in &mut sheets {
            if sheet.0 != e {
                continue;
            }
            // Tirée par un coin, elle glisse, s'affaisse et disparaît.
            let off = ((t - PULLED) / (RISING - PULLED)).clamp(0.0, 1.0);
            let (slide, sink) = (off * off * (3.0 - 2.0 * off), smooth(0.1, 0.75, off));
            let breath = 1.0 + 0.015 * (t * 9.0).sin();
            let way = at.rotation * vec3(-0.75, 0.0, -0.66);
            *lies = Transform {
                translation: foot + way * slide * 1.1 + Vec3::Y * (0.02 + 0.8 * (slide * std::f32::consts::PI).sin()),
                rotation: at.rotation * Quat::from_rotation_z(0.75 * slide) * Quat::from_rotation_x(-0.6 * slide),
                scale: wide * vec3(breath + 0.12 * sink, (high * (1.0 - 0.86 * sink)).max(0.001), breath + 0.12 * sink),
            };
            lies.scale *= 1.0 - smooth(0.82, 1.0, off);
            if t >= RISING {
                commands.entity(cloth).despawn();
            }
        }
        if passed(PULLED + 0.35) {
            glitter.shower(&mut commands, foot, (0.4, one.tall), 22);
        }
        if t >= RISING {
            at.scale = Vec3::ONE;
        }
    }
    // Sa statue n'est plus là : la partie a changé.
    for (cloth, sheet, _) in &sheets {
        if !all.contains(sheet.0) {
            commands.entity(cloth).despawn();
        }
    }
}

pub struct StatuePlugin;

impl Plugin for StatuePlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, (raise, unveil).chain().after(Hand).after(Posed));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Une statue par exploit, par métier, par époque et par monture : toutes tiennent sur leur socle, de près comme de loin.
    #[test]
    fn every_legend_can_have_a_statue() {
        let library = Library::default();
        let mut count = 0;
        for fame in Fame::ALL {
            for age in 0..6 {
                let afoot = [Kind::Hunter, Kind::Warrior].map(|kind| (kind, Biome::Meadow));
                for (kind, ground) in afoot.into_iter().chain(Biome::ALL.map(|b| (Kind::Rider, b))) {
                    for (light, most) in [(false, 34_000), (true, 9_000)] {
                        let what = format!("{fame:?} {kind:?} {ground:?} {age} {light}");
                        let one = sculpted(&library, (fame, kind, age, ground), 1, light);
                        let count_of = one.faces().count();
                        assert!((800..most).contains(&count_of), "{what} : {count_of} triangles");
                        let high = one.points().map(|p| p.y).fold(0.0, f32::max);
                        assert!((1.3..3.1).contains(&high), "{what} : {high} de haut");
                        assert!(one.low() > -0.06, "{what} s'enfonce de {}", one.low());
                        count += 1;
                    }
                }
            }
        }
        assert_eq!(count, 3 * 6 * 8 * 2);
    }
}
