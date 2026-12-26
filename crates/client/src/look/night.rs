//! La nuit, pour l'œil seulement. L'heure se déduit du pas où en est la partie : la même pour tous en ligne, arrêtée par la
//! pause, juste après une sauvegarde. Aucune règle n'en dépend.
//!
//! Le soleil descend et se dore, le ciel bleuit, puis la lune prend sa place quand il n'éclaire plus rien : les ombres ne
//! sautent pas. La nuit est bleue et claire, on y joue comme en plein jour.

use bevy::prelude::*;

use super::veil::Veil;
use super::{Sky, haze, tone};
use crate::game::Session;
use crate::guide::teaches;
use crate::settings::Settings;

/// Une journée, en pas : six minutes.
const DAY: u32 = 7200;
/// Le pas de la journée, et l'heure qu'il est. On naît le matin, le premier soir tombe après quatre minutes et demie, et tout ce
/// qui n'est pas le plein jour tient en un quart de la journée. Après minuit, on continue de compter : 31 h, c'est 7 h.
const CLOCK: [(f32, f32); 5] = [(0.0, 7.0), (5400.0, 18.5), (6000.0, 21.0), (6750.0, 29.0), (7200.0, 31.0)];
/// Où est le soleil quand il s'éteint, et où est la lune : haute, et de son côté. En face, elle ferait porter leur ombre à des
/// forêts que l'on ne voit pas, pour un sixième des images par seconde.
const GLOAM: Vec3 = Vec3::new(-0.68, 0.46, 0.44);
const MOON: Vec3 = Vec3::new(-0.22, 0.88, 0.42);

/// L'heure à ce pas, de 7 à 31.
fn hour(tick: u32, part: f32) -> f32 {
    let now = (tick % DAY) as f32 + part;
    let pair = CLOCK.windows(2).find(|w| now < w[1].0).unwrap_or(&CLOCK[CLOCK.len() - 2..]);
    let ((a, from), (b, to)) = (pair[0], pair[1]);
    from + (to - from) * (now - a) / (b - a)
}

/// Ce que l'on voit de l'heure, de 0 à 1.
#[derive(Resource, Clone, Copy, PartialEq, Debug)]
pub struct Night {
    /// Ce qu'il reste du soleil, puis ce que donne la lune. Jamais les deux.
    sun: f32,
    moon: f32,
    /// De combien il est descendu, et à quel point il est doré.
    low: f32,
    gold: f32,
    /// Combien le ciel est celui de la nuit.
    dark: f32,
    /// Lampes et fenêtres s'allument les unes après les autres, puis s'éteignent de même.
    pub lamps: f32,
}

impl Default for Night {
    /// Le plein jour.
    fn default() -> Self {
        Self { sun: 1.0, moon: 0.0, low: 0.0, gold: 0.0, dark: 0.0, lamps: 0.0 }
    }
}

fn smooth(a: f32, b: f32, x: f32) -> f32 {
    crate::relief::smooth(a, b, x)
}

impl Night {
    fn at(hour: f32) -> Self {
        let h = if hour < 7.0 { hour + 24.0 } else { hour };
        // Ce qui vient le soir entre deux heures, et repart le matin entre deux autres.
        let between = |a: f32, b: f32, c: f32, d: f32| smooth(a, b, h) * (1.0 - smooth(c, d, h));
        // Tout n'est refait que lorsque cela se voit.
        let step = |v: f32| (v * 250.0).round() / 250.0;
        Self {
            sun: step(1.0 - between(18.7, 19.95, 29.15, 30.6)),
            moon: step(between(19.95, 21.2, 28.0, 29.15)),
            low: step(between(18.5, 19.95, 29.15, 31.0)),
            gold: step(between(18.5, 19.4, 30.1, 31.0) * (1.0 - between(19.6, 20.7, 29.0, 29.7))),
            dark: step(between(18.9, 20.8, 29.0, 30.7)),
            lamps: step(between(19.0, 20.6, 29.2, 30.3)),
        }
    }

    pub fn day(&self) -> bool {
        *self == Self::default()
    }

    /// Ce qui reste au soleil de Bevy, qui n'éclaire que la poussière et la fumée.
    pub(super) fn shine(&self) -> (Color, f32) {
        let k = (1.0 - self.sun).max(self.dark);
        (Color::linear_rgb(1.0 - 0.42 * k, 1.0 - 0.28 * k, 1.0), 1.0 - 0.68 * k)
    }
}

/// L'heure que l'on impose, pour une photo ou un film : d'une heure à l'autre en tant de secondes. Voir `script.rs`.
#[derive(Resource, Default)]
pub struct Hour {
    pub way: Option<(f32, f32, f32)>,
    pub spent: f32,
}

fn pass(
    time: Res<Time<Real>>,
    (session, settings, veil): (Res<Session>, Res<Settings>, Res<Veil>),
    mut hour: ResMut<Hour>,
    mut night: ResMut<Night>,
) {
    // Le menu, et la partie d'école, restent de jour. Le film d'une partie aussi : une nuit y passerait toutes les cinq secondes.
    let live = session.play.as_ref().filter(|_| session.film().is_none());
    let playing = live.filter(|play| play.online() || !teaches(&play.world.map.setup));
    let now = playing.filter(|_| settings.night).map(|play| match hour.way {
        Some((from, to, long)) => Night::at(from.lerp(to, (hour.spent / long).min(1.0))),
        None => Night::at(self::hour(play.world.tick, play.part)),
    });
    hour.spent += time.delta_secs();
    if now.is_none() || veil.ripe(time.delta_secs()) {
        night.set_if_neq(now.unwrap_or_default());
    }
}

/// Du jour au soir, puis du soir à la nuit.
fn blend(day: Vec4, gold: (u32, f32), blue: (u32, f32), n: Night) -> Vec4 {
    let at = |(hex, k): (u32, f32)| tone(hex, k, day.w);
    day.lerp(at(gold), n.gold).lerp(at(blue), n.dark)
}

fn far(day: Vec4, n: Night) -> Vec4 {
    blend(day, (0xf0cdb0, 0.86), (0x8a9cc0, 0.66), n)
}

impl Sky {
    /// L'heure, par-dessus la saison. En plein jour, rien ne change. Rend d'où vient la lumière.
    pub(super) fn dusk(&mut self, n: Night, sun: Vec3) -> Vec3 {
        self.lamps = vec4((n.lamps * 1.6).min(1.0), n.lamps, 0.0, 0.0);
        if n.day() {
            return sun;
        }
        let from = if n.moon > 0.0 { MOON.normalize() } else { sun.lerp(GLOAM.normalize(), n.low).normalize() };
        self.sun = from.extend(self.sun.w);
        let gold = self.sun_col.lerp(tone(0xffa45c, 2.9, self.sun_col.w), n.gold) * n.sun;
        let moon = tone(0xb2caff, 1.3, 0.0) * n.moon;
        self.sun_col = (gold + moon).truncate().extend(self.sun_col.w.lerp(0.8, n.moon));
        self.top = blend(self.top, (0xc4bfee, 1.12), (0x86a4f6, 1.32), n);
        self.gnd = blend(self.gnd, (0xb89c84, 0.6), (0x6c7cb0, 0.62), n);
        // Entre chien et loup, ni soleil ni lune : c'est le ciel entier qui éclaire.
        let sky = 1.0 + 1.3 * (1.0 - n.sun - n.moon) * n.low;
        (self.top, self.gnd) = (self.top * vec4(sky, sky, sky, 1.0), self.gnd * vec4(sky, sky, sky, 1.0));
        self.haze = far(self.haze, n);
        self.zenith = blend(self.zenith, (0x5c7cc8, 1.0), (0x24408c, 0.9), n);
        from
    }
}

/// Le fond, là où il n'y a plus de mer, a la couleur de la brume.
fn clear(night: Res<Night>, mut fond: ResMut<ClearColor>) {
    if night.is_changed() {
        let day = LinearRgba::from(haze()).to_vec4();
        let c = if night.day() { day } else { far(day, *night) };
        fond.0 = Color::linear_rgb(c.x, c.y, c.z);
    }
}

pub struct NightPlugin;

impl Plugin for NightPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Night>()
            .init_resource::<Hour>()
            .add_systems(Update, (pass.before(super::snow::dress).before(super::veil::lift), clear.after(pass)));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::look::SUN;

    #[test]
    fn the_hour_never_jumps_and_night_is_short() {
        let mut dusk = None;
        let mut dim = 0;
        for tick in 0..3 * DAY {
            let (was, now) = (hour(tick, 0.0), hour(tick, 1.0));
            assert!((7.0..=31.0).contains(&was) && now > was && now - was < 0.02, "au pas {tick} : {was} puis {now}");
            let next = hour(tick + 1, 0.0);
            assert!((next - now).abs() < 0.001 || (now, next) == (31.0, 7.0), "au pas {tick} : {now} puis {next}");
            let (a, b) = (Night::at(was), Night::at(next));
            for (a, b) in
                [(a.sun, b.sun), (a.moon, b.moon), (a.low, b.low), (a.gold, b.gold), (a.dark, b.dark), (a.lamps, b.lamps)]
            {
                assert!((a - b).abs() < 0.02, "au pas {tick} : {a} puis {b}");
            }
            // La lumière ne change de côté que lorsqu'il n'y en a plus.
            assert!(a.sun == 0.0 || a.moon == 0.0, "au pas {tick}");
            if !a.day() {
                dim += 1;
                dusk = dusk.or(Some(tick));
            }
        }
        assert!(Night::at(hour(0, 0.0)).day(), "on naît le matin");
        assert!(dusk.is_some_and(|tick| tick >= 4800), "le premier soir : {dusk:?}");
        assert!((1..=3 * DAY / 4).contains(&dim), "{dim} pas de nuit");
    }

    /// Ce que reçoit un sol plat, comme dans `lit`.
    fn light(sky: &Sky) -> f32 {
        let lum = |c: Vec4| c.truncate().dot(vec3(0.2126, 0.7152, 0.0722));
        lum(sky.sun_col) * ((sky.sun.y + 0.16) / 1.16) + lum(sky.top)
    }

    #[test]
    fn we_see_at_night_as_by_day() {
        let mut darkest = (1.0, 0.0);
        for k in 0..=2400 {
            let hour = k as f32 / 100.0;
            let (day, mut sky) = (Sky::default(), Sky::default());
            sky.dusk(Night::at(hour), SUN.normalize());
            let part = light(&sky) / light(&day);
            if part < darkest.0 {
                darkest = (part, hour);
            }
            // À l'écran, la courbe des tons assombrit encore : 0,57 ici y fait la moitié du jour, et 0,42 un cinquième.
            assert!(part > 0.55, "à {hour} h, il ne reste que {part} de la lumière du jour");
        }
        assert!(darkest.0 < 0.7, "et la nuit se voit : {darkest:?}");
    }
}
