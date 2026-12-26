//! Le temps qu'il fait : l'automne dore l'île, la neige la couvre peu à peu, puis fond. La lumière suit, les flocons
//! passent devant l'œil, et les toits des maisons chauffées fument.

use std::collections::HashMap;

use bevy::asset::RenderAssetUsages;
use bevy::camera::visibility::NoFrustumCulling;
use bevy::light::NotShadowCaster;
use bevy::mesh::{Indices, PrimitiveTopology};
use bevy::prelude::*;
use sim::season::{FAIR, Year};
use sim::{Building, Good, Make};

use super::lamps::Lamps;
use super::night::Night;
use super::{FULL, Paint, Paints, SUN, Sky, tone};
use crate::eye::{Lens, Posed, Sun};
use crate::game::{Isle, Play, Session};
use crate::noel::Noel;
use crate::relief::{dice, place, smooth};
use crate::settings::Settings;
use crate::town::tall;

/// Le soleil d'hiver, plus bas.
const LOW: Vec3 = Vec3::new(-0.62, 0.47, 0.38);
/// Le temps que la neige met à tout couvrir, puis à fondre, en pas : quarante-cinq secondes.
const TURN: f32 = 900.0;
/// Ce qu'il y a de neige à Noël quand ce n'est pas l'hiver.
const DUSTING: f32 = 0.4;
/// Combien de flocons, selon la qualité de l'herbe.
const FLAKES: [u32; 4] = [90, 160, 280, 420];
/// Les bouffées d'une même fumée.
const PUFFS: u32 = 10;
/// La seconde teinte d'un champ qui dort, et celle d'un champ que l'hiver n'arrête pas. Presque blanches : seul le shader
/// des choses les reconnaît.
const ASLEEP: u32 = 0xff_fff7;
const AWAKE: u32 = 0xff_ffef;

/// Ce que l'on voit de la saison, de 0 à 1.
#[derive(Resource, Clone, Copy, PartialEq, Debug, Default)]
pub struct Weather {
    pub snow: f32,
    autumn: f32,
    flakes: f32,
}

impl Weather {
    /// Tout vient du pas où l'on en est : une partie que l'on reprend retrouve sa neige.
    fn of(year: Year, tick: u32) -> Self {
        let (day, left) = (year.day as f32, year.left as f32);
        let into = day - FAIR as f32;
        // La première année commence sans neige à fondre.
        let melt = if tick > year.day { 1.0 - smooth(0.0, TURN, day) } else { 0.0 };
        // Sans hiver, les feuilles roussissent, et rien d'autre.
        let cold = f32::from(u8::from(year.cold()));
        let snow = cold * smooth(-160.0, TURN, into).max(melt);
        let ending = if year.winter() { smooth(60.0, 360.0, left) } else { 1.0 };
        // Tout n'est refait que lorsque cela se voit.
        let step = |v: f32| (v * 200.0).round() / 200.0;
        Self {
            snow: step(snow),
            // Les feuilles rousses restent sous la neige, et partent avec elle.
            autumn: step(smooth(FAIR as f32 * 0.62, FAIR as f32 * 0.8, day).max(melt)),
            flakes: step(cold * smooth(-300.0, 300.0, into) * (1.0 - 0.45 * smooth(TURN, 1.6 * TURN, into)) * ending),
        }
    }

    /// À Noël, il neige toujours un peu, sans que le sol blanchisse pour de bon : on doit encore voir venir l'hiver. Sous le
    /// menu, l'île est toute blanche.
    fn merry(now: Option<Self>) -> Self {
        let Some(now) = now else { return Self { snow: 1.0, autumn: 0.0, flakes: 0.8 } };
        Self { snow: now.snow.max(DUSTING), flakes: now.flakes.max(0.3), ..now }
    }
}

fn pass((session, noel): (Res<Session>, Res<Noel>), mut weather: ResMut<Weather>) {
    let now = session.play.as_ref().map(|play| Weather::of(play.world.year(), play.world.tick));
    weather.set_if_neq(if noel.on { Weather::merry(now) } else { now.unwrap_or_default() });
}

impl Sky {
    /// Les couleurs de la saison. Le reste, brume et cartes comprises, ne bouge pas.
    fn dress(&mut self, w: Weather) -> Vec3 {
        let fair = Self::default();
        let sun = SUN.normalize().lerp(LOW.normalize(), w.snow).normalize();
        let by = |summer: Vec4, gold: Vec4, cold: Vec4| summer.lerp(gold, w.autumn).lerp(cold, w.snow);
        self.sun = sun.extend(self.sun.w);
        self.sun_col = by(fair.sun_col, tone(0xffdca4, 2.6, 0.96), tone(0xffecd8, 2.0, 0.94));
        self.top = by(fair.top, fair.top, tone(0xa6c8fa, 0.8, 0.17));
        self.gnd = by(fair.gnd, tone(0xbdac7c, 0.45, 0.3), tone(0xb4c4dc, 0.5, 0.34));
        let far = |hex: u32, was: Vec4| tone(hex, 0.95, was.w);
        self.haze = by(fair.haze, far(0xd8e4e6, fair.haze), far(0xd3e0ee, fair.haze));
        self.zenith = by(fair.zenith, fair.zenith, tone(0x6a9fdc, 1.05, 0.0)).truncate().extend(self.zenith.w);
        self.grass_a = by(fair.grass_a, tone(0xc0a84e, 0.5, 0.0), tone(0xb6a871, 0.5, 0.0));
        self.grass_b = by(fair.grass_b, tone(0x97994a, 0.5, 0.0), tone(0x8f9468, 0.5, 0.0));
        self.grass_c = by(fair.grass_c, tone(0xd8a658, 0.5, 0.0), tone(0xc9b887, 0.5, 0.0));
        self.shallow = by(fair.shallow, fair.shallow, tone(0x86c3cc, 0.8, 0.0));
        self.deep = by(fair.deep, fair.deep, tone(0x2f7199, 0.8, 0.0)).truncate().extend(self.deep.w);
        self.frost = vec4(w.snow, w.autumn, w.flakes, 0.0);
        sun
    }
}

/// La saison, puis l'heure.
pub(super) fn dress(
    (weather, night): (Res<Weather>, Res<Night>),
    mut sky: ResMut<Sky>,
    mut suns: Query<(&mut Transform, &mut DirectionalLight), With<Sun>>,
) {
    if weather.is_changed() || night.is_changed() {
        let sun = sky.dress(*weather);
        let sun = sky.dusk(*night, sun);
        let (color, part) = night.shine();
        for (mut at, mut light) in &mut suns {
            *at = Transform::default().looking_to(-sun, Vec3::Y);
            (light.color, light.illuminance) = (color, FULL * part);
        }
    }
}

/// La seconde teinte d'un bâtiment : l'hiver recouvre le champ qui dort, et laisse voir celui qui donne encore ; la nuit
/// éclaire les fenêtres de ce qui est habité.
pub fn coat(play: &Play, lamps: &Lamps, b: &Building) -> u32 {
    match b.make {
        Make::Field if play.world.asleep(b) => ASLEEP,
        Make::Field if !b.ground.freezes() => AWAKE,
        _ => lamps.coat(play, b),
    }
}

/// Des carrés que le shader tourne vers l'œil : pour chacun, trois nombres et un dé, et ce que c'est : 0, un flocon ; 1, la
/// fumée d'un toit ; 2, celle d'une cheminée d'usine.
pub(super) fn squares(all: impl Iterator<Item = (Vec3, f32)>, kind: u8) -> Mesh {
    let (mut pos, mut nrm, mut uv, mut idx) = (vec![], vec![], vec![], vec![]);
    for (first, own) in all {
        let k = pos.len() as u32;
        for (x, y) in [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)] {
            pos.push(first.to_array());
            nrm.push([x, y, own]);
            uv.push([f32::from(kind), 0.0]);
        }
        idx.extend([k, k + 1, k + 2, k, k + 2, k + 3]);
    }
    Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD)
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, pos)
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, nrm)
        .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, uv)
        .with_inserted_indices(Indices::U32(idx))
}

/// Les flocons, et combien il y en a.
#[derive(Component)]
struct Flakes(u32);

/// Ils n'existent que lorsqu'il neige.
#[allow(clippy::too_many_arguments)]
fn fall(
    mut commands: Commands,
    (weather, settings, paints): (Res<Weather>, Res<Settings>, Res<Paints>),
    mut meshes: ResMut<Assets<Mesh>>,
    eye: Query<&Transform, (With<Lens>, Without<Flakes>)>,
    mut old: Query<(Entity, &Flakes, &mut Transform)>,
) {
    let wanted = if weather.flakes > 0.0 { FLAKES[usize::from(settings.details.grass)] } else { 0 };
    let Ok(eye) = eye.single() else { return };
    // Tout près de l'œil : ils se dessinent après le reste.
    let at = Transform::from_translation(eye.translation + eye.forward() * 0.6);
    if let Ok((e, flakes, mut place)) = old.single_mut() {
        if flakes.0 == wanted {
            place.set_if_neq(at);
            return;
        }
        commands.entity(e).despawn();
    }
    if wanted > 0 {
        let all = (0..wanted).map(|k| (vec3(dice(k * 5), dice(k * 5 + 1), dice(k * 5 + 2)), dice(k * 5 + 3)));
        let look = (Mesh3d(meshes.add(squares(all, 0))), MeshMaterial3d(paints.air.clone()));
        commands.spawn((Flakes(wanted), look, at, NoFrustumCulling, NotShadowCaster));
    }
}

/// La fumée d'un toit.
#[derive(Component)]
struct Smoke(u32);

/// Un toit fume tant que l'on s'y chauffe : plus de bois, plus de fumée.
fn smoke(
    mut commands: Commands,
    (session, isle, paints): (Res<Session>, Res<Isle>, Res<Paints>),
    mut meshes: ResMut<Assets<Mesh>>,
    old: Query<(Entity, &Smoke)>,
    mut shape: Local<Option<Handle<Mesh>>>,
) {
    let mut wanted = HashMap::new();
    // La neige de Noël ne fait allumer aucun feu.
    let cold = |play: &Play| Weather::of(play.world.year(), play.world.tick).snow > 0.1;
    if let (Some(play), Some(relief)) = (session.play.as_ref().filter(|play| cold(play)), &isle.relief) {
        let warm = |b: &&Building| b.heated() && b.make != Make::Hearth && !play.world.lacks(b.owner, Good::Wood);
        for b in play.buildings().filter(warm) {
            let p = place(&play.world.map, b.x, b.z);
            wanted.insert(b.id, Transform::from_xyz(p.x, relief.ground(p) + tall(b.make, b.ground, b.age) + 0.15, p.y));
        }
    }
    for (e, Smoke(id)) in &old {
        if wanted.remove(id).is_none() {
            commands.entity(e).despawn();
        }
    }
    for (id, at) in wanted {
        let new = || {
            let all = (0..PUFFS).map(|k| (vec3(k as f32 / PUFFS as f32, 0.0, 0.0), dice(k + 70)));
            meshes.add(squares(all, 1))
        };
        let look = (Mesh3d(shape.get_or_insert_with(new).clone()), MeshMaterial3d::<Paint>(paints.air.clone()));
        commands.spawn((Smoke(id), look, at, NoFrustumCulling, NotShadowCaster));
    }
}

pub struct SnowPlugin;

impl Plugin for SnowPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Weather>().add_systems(Update, ((pass, dress).chain(), (fall, smoke).after(pass).after(Posed)));
    }
}

#[cfg(test)]
mod tests {
    use sim::season::WINTER;

    use super::*;

    #[test]
    fn the_snow_comes_and_goes_without_a_jump() {
        let long = FAIR + WINTER;
        // L'année n'est connue que par le monde : on la refait ici.
        let at = |tick: u32| {
            let day = tick % long;
            let season = if day >= FAIR { sim::Season::Winter } else { sim::Season::Summer };
            Weather::of(Year { season, day, long, left: if day < FAIR { FAIR - day } else { long - day } }, tick)
        };
        assert_eq!(at(0), Weather::default());
        assert_eq!((at(FAIR + WINTER / 2).snow, at(long + FAIR / 2).snow), (1.0, 0.0));
        for tick in 1..2 * long {
            let (a, b) = (at(tick - 1), at(tick));
            for (a, b) in [(a.snow, b.snow), (a.autumn, b.autumn), (a.flakes, b.flakes)] {
                assert!((a - b).abs() < 0.011, "au pas {tick} : {a} puis {b}");
            }
        }
    }
}
