//! Ce que l'on entend sans y penser : la mer près des côtes, le vent quand on prend de la hauteur, et la musique, qui
//! laisse de longs silences. Les bruits sans fin des métiers, un feu ou un soufflet, passent aussi par ici.

use bevy::prelude::*;

use super::synth::RATE;
use super::synth::{Clip, Dice, Room, Wave, breath, hz, level, ping, string, swell};
use super::{Bank, Craft, Hum, Track, Voice};
use crate::eye::Eye;
use crate::game::{Isle, Session};
use crate::look::snow::Weather;
use crate::relief::smooth;

/// Deux prises différentes, une par oreille.
fn stereo(make: impl Fn(u32) -> Clip, peak: f32) -> Vec<f32> {
    let [left, right] = [1, 2].map(|seed| make(seed).data);
    let mut all: Vec<f32> = left.into_iter().zip(right).flat_map(|(l, r)| [l, r]).collect();
    level(&mut all, peak);
    all
}

/// La même force pour tous les airs ; une note plus forte s'arrondit au lieu de saturer.
fn even(data: &mut [f32], force: f32) {
    const KNEE: f32 = 0.4;
    let now = (data.iter().map(|v| v * v).sum::<f32>() / data.len().max(1) as f32).sqrt();
    for v in data {
        let x = *v * force / now.max(1e-6);
        let over = (x.abs() - KNEE).max(0.0);
        *v = x.signum() * (x.abs().min(KNEE) + 0.3 * (over / 0.3).tanh());
    }
}

/// Des vagues qui se suivent sans se ressembler, sur un fond grave.
pub fn sea() -> Vec<f32> {
    // Début, durée, force : les mêmes des deux côtés, sinon l'oreille n'entend plus des vagues.
    const WAVES: [(f32, f32, f32); 7] = [
        (0.0, 7.5, 0.9),
        (4.6, 6.4, 0.6),
        (8.8, 8.2, 1.0),
        (14.2, 6.0, 0.55),
        (17.6, 7.6, 0.85),
        (22.4, 6.2, 0.65),
        (26.0, 7.8, 0.9),
    ];
    let one = |seed| {
        let mut c = Clip::new(34.0, seed * 17).hiss((0.0, 34.0), 0.5, |_| (170.0, 0.6), |_| 1.0);
        for (at, long, force) in WAVES {
            // Elle monte lentement, se casse, puis se retire en sifflant.
            let shape = |u: f32| if u < 0.42 { (u / 0.42).powi(2) } else { (1.0 - (u - 0.42) / 0.58).powf(1.7) };
            c = c.hiss((at, long), force, |u| (330.0 + 520.0 * swell(u), 0.6), shape).hiss(
                (at + long * 0.4, long * 0.6),
                force * 0.16,
                |u| (2600.0 - 1100.0 * u, 0.7),
                |u| swell(u.sqrt()) * (1.0 - u),
            );
        }
        c.dark(4200.0).looped(4.0)
    };
    stereo(one, 0.5)
}

pub fn wind() -> Vec<f32> {
    let one = |seed| {
        let turn = move |u: f32, k: f32| ((u * k + seed as f32 * 0.04) * std::f32::consts::TAU).sin();
        Clip::new(29.0, seed * 29)
            .hiss(
                (0.0, 29.0),
                1.0,
                move |u| (340.0 + 130.0 * turn(u, 3.0) + 70.0 * turn(u, 7.0), 1.6),
                move |u| 0.55 + 0.25 * turn(u, 4.0) + 0.2 * turn(u, 9.0),
            )
            .hiss((0.0, 29.0), 0.35, move |u| (820.0 + 200.0 * turn(u, 5.0), 2.6), move |u| (0.4 + 0.6 * turn(u, 6.0)).max(0.0))
            .looped(4.0)
    };
    stereo(one, 0.4)
}

/// Le vent d'hiver : plus sourd, il enfle et retombe lentement, avec un filet de voix dans les creux.
pub fn frost() -> Vec<f32> {
    let one = |seed| {
        let turn = move |u: f32, k: f32| ((u * k + seed as f32 * 0.07) * std::f32::consts::TAU).sin();
        Clip::new(31.0, seed * 43)
            .hiss((0.0, 31.0), 1.0, move |u| (190.0 + 60.0 * turn(u, 2.0), 1.1), move |u| 0.6 + 0.4 * turn(u, 3.0))
            .hiss((0.0, 31.0), 0.12, move |u| (430.0 + 90.0 * turn(u, 5.0), 7.0), move |u| (0.3 + 0.7 * turn(u, 3.0)).max(0.0))
            .dark(900.0)
            .looped(4.0)
    };
    stereo(one, 0.4)
}

const BEAT: f32 = 60.0 / 66.0;
const BARS: usize = 16;

/// Les accords, un par mesure : la basse, puis ce que l'on égrène.
const CHORDS: [[f32; 5]; 6] = [
    [45.0, 57.0, 60.0, 64.0, 71.0],
    [41.0, 57.0, 60.0, 64.0, 69.0],
    [48.0, 55.0, 62.0, 64.0, 67.0],
    [43.0, 55.0, 59.0, 62.0, 69.0],
    [38.0, 57.0, 60.0, 65.0, 69.0],
    [40.0, 55.0, 59.0, 64.0, 66.0],
];
/// Deux airs sur les mêmes accords : la suite des mesures, puis la mélodie en (temps, durée, note).
const PATHS: [[usize; BARS]; 2] =
    [[0, 1, 2, 3, 0, 1, 4, 3, 1, 2, 0, 5, 1, 3, 0, 0], [2, 3, 0, 1, 2, 3, 4, 1, 0, 5, 1, 2, 4, 3, 2, 2]];
const LINES: [&[(f32, f32, f32)]; 2] = [
    &[
        (8.0, 1.5, 76.0),
        (9.5, 0.5, 74.0),
        (10.0, 2.0, 72.0),
        (12.0, 1.0, 71.0),
        (13.0, 1.0, 74.0),
        (14.0, 2.0, 67.0),
        (16.0, 3.0, 69.0),
        (20.0, 1.0, 72.0),
        (21.0, 1.0, 76.0),
        (22.0, 2.0, 81.0),
        (24.0, 1.5, 77.0),
        (25.5, 0.5, 76.0),
        (26.0, 2.0, 74.0),
        (28.0, 3.0, 71.0),
        (36.0, 1.0, 76.0),
        (37.0, 1.0, 79.0),
        (38.0, 2.0, 76.0),
        (40.0, 1.5, 81.0),
        (41.5, 0.5, 79.0),
        (42.0, 2.0, 76.0),
        (44.0, 3.0, 71.0),
        (48.0, 1.0, 69.0),
        (49.0, 1.0, 72.0),
        (50.0, 2.0, 77.0),
        (52.0, 1.0, 74.0),
        (53.0, 1.0, 71.0),
        (54.0, 2.0, 67.0),
        (56.0, 4.0, 69.0),
    ],
    &[
        (9.0, 1.0, 72.0),
        (10.0, 1.0, 76.0),
        (11.0, 1.0, 74.0),
        (12.0, 3.0, 72.0),
        (18.0, 1.0, 67.0),
        (19.0, 1.0, 72.0),
        (20.0, 2.0, 74.0),
        (22.0, 2.0, 71.0),
        (24.0, 1.0, 77.0),
        (25.0, 1.0, 76.0),
        (26.0, 2.0, 74.0),
        (28.0, 3.0, 76.0),
        (33.0, 1.0, 76.0),
        (34.0, 2.0, 79.0),
        (36.0, 2.0, 78.0),
        (38.0, 2.0, 74.0),
        (40.0, 1.5, 76.0),
        (41.5, 0.5, 74.0),
        (42.0, 2.0, 72.0),
        (44.0, 3.0, 74.0),
        (48.0, 1.0, 72.0),
        (49.0, 1.0, 74.0),
        (50.0, 2.0, 69.0),
        (52.0, 1.0, 71.0),
        (53.0, 1.0, 74.0),
        (54.0, 2.0, 71.0),
        (56.0, 4.0, 72.0),
    ],
];

/// Un air : une harpe qui égrène les accords, une flûte ou un bois pour la mélodie, une nappe, un tambour lointain.
pub fn song(which: usize) -> Vec<f32> {
    let long = (BARS as f32 * 4.0 + 7.0) * BEAT;
    let mut dice = Dice::new(which as u32 + 41);
    // Ce qui est à gauche, au milieu, à droite, et ce qui part dans la salle.
    let mut left = Clip::new(long, 1);
    let mut mid = Clip::new(long, 2);
    let mut right = Clip::new(long, 3);
    for (bar, chord) in PATHS[which].iter().map(|c| CHORDS[*c]).enumerate() {
        let start = bar as f32 * 4.0;
        // L'air naît et s'éteint peu à peu.
        let full = smooth(-1.0, 3.0, bar as f32) * (1.0 - 0.45 * smooth(13.0, 15.5, bar as f32));
        let mut harp = |beat: f32, note: f32, amp: f32| {
            let at = (start + beat) * BEAT + dice.range(0.0, 0.018);
            let side = if note > 62.0 { &mut right.data } else { &mut left.data };
            let from = (at * RATE) as usize;
            let amp = amp * full * dice.range(0.82, 1.0);
            let n = ((3.2 * RATE) as usize).min(side.len().saturating_sub(from));
            string(&mut dice, note, 0.28, n, |k, v| side[from + k] += v * amp);
        };
        harp(0.0, chord[0], 1.7);
        harp(2.0, chord[0] + 12.0, 0.9);
        let last = bar + 2 > BARS;
        let steps: &[(f32, usize)] = match bar % 4 {
            _ if last => &[(0.0, 1), (0.5, 2), (1.0, 3), (1.5, 4)],
            1 => &[(0.5, 1), (1.0, 2), (1.5, 3), (2.5, 4), (3.0, 3)],
            3 => &[(0.5, 2), (1.0, 3), (2.0, 4), (3.0, 2), (3.5, 3)],
            _ => &[(0.5, 1), (1.0, 2), (1.5, 3), (2.0, 4), (2.5, 3), (3.0, 2)],
        };
        for (beat, k) in steps {
            harp(*beat, chord[*k], 1.15);
        }
        // La nappe déborde un peu sur la mesure suivante.
        for (k, note) in chord.iter().enumerate() {
            let f = hz(*note);
            let side = if k % 2 == 0 { &mut left } else { &mut right };
            let old = std::mem::replace(side, Clip::new(0.0, 0));
            let place = (start * BEAT, 5.0 * BEAT);
            *side = old.tone(place, 0.035 * full, Wave::Tri, move |u| f * (1.0 + 0.002 * (u * 21.0).sin()), swell);
        }
        if bar % 2 == 0 && bar > 1 && !last {
            mid = mid.tone((start * BEAT, 0.7), 0.16, Wave::Sine, |u| 74.0 * 0.62_f32.powf(u), ping);
        }
    }
    for &(beat, beats, note) in LINES[which] {
        let (at, long, f) = (beat * BEAT, (beats * 1.08) * BEAT, hz(note));
        mid = if which == 0 {
            // Le vibrato ne vient qu'une fois la note posée.
            let pitch = move |u: f32| f * (1.0 + 0.0045 * smooth(0.25, 0.7, u) * (u * long * 31.0).sin());
            mid.tone((at, long), 0.105, Wave::Sine, pitch, breath)
                .tone((at, long), 0.018, Wave::Sine, move |u| pitch(u) * 2.0, breath)
                .hiss((at, long), 0.026, move |_| (f * 2.0, 3.0), breath)
        } else {
            mid.wood(at, 0.1, note - 12.0).pluck((at, 2.6), 0.95, note, 0.3)
        };
    }
    let mut room = Room::new(2.8);
    let mut all = Vec::with_capacity(mid.data.len() * 2);
    for ((l, m), r) in left.data.iter().zip(&mid.data).zip(&right.data) {
        let (a, b) = room.pass(m * 0.8 + (l + r) * 0.4);
        all.extend([l + r * 0.35 + m + a * 0.34, r + l * 0.35 + m + b * 0.34]);
    }
    even(&mut all, 0.09);
    all
}

/// Une boucle, et sa force du moment.
#[derive(Component)]
pub struct Loop(Track);

/// La mer s'entend près des côtes, le vent d'en haut, celui de l'hiver avec la neige. Dans le menu, on est loin de tout.
fn strength(track: Track, coast: f32, zoom: f32, snow: f32, playing: bool) -> f32 {
    match track {
        Track::Frost => snow * (0.34 + 0.16 * zoom),
        _ if !playing => 0.3,
        Track::Sea => (0.06 + 0.7 * (1.0 - smooth(-1.0, 13.0, coast))) * (1.0 - 0.35 * zoom),
        _ => (0.1 + 0.34 * zoom) * (1.0 - 0.6 * snow),
    }
}

pub fn around(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (eye, isle, bank, weather, hum): (Res<Eye>, Res<Isle>, Res<Bank>, Res<Weather>, Res<Hum>),
    mut all: Query<(&Loop, &mut Voice)>,
) {
    let hum = |craft: Craft| hum.0.get(&craft).copied().unwrap_or(0.0);
    // Un métier ne tourne en boucle qu'une fois entendu.
    let crafts = Craft::ALL.into_iter().filter(|c| c.lasts() && hum(*c) > 0.0).map(Track::Craft);
    for track in [Track::Sea, Track::Wind, Track::Frost].into_iter().chain(crafts) {
        if let Some(source) = bank.one(track)
            && !all.iter().any(|(l, _)| l.0 == track)
        {
            let how = PlaybackSettings::LOOP.with_volume(bevy::audio::Volume::SILENT);
            commands.spawn((Loop(track), Voice { track, loud: 0.0 }, AudioPlayer(source), how));
        }
    }
    let ease = |pace: f32| 1.0 - (-pace * time.delta_secs()).exp();
    let coast = isle.relief.as_ref().map_or(0.0, |r| r.coast(eye.at));
    for (l, mut voice) in &mut all {
        let (to, pace) = match l.0 {
            Track::Craft(craft) => (hum(craft), 4.0),
            track => (strength(track, coast, eye.zoom(), weather.snow, eye.playing), 1.6),
        };
        voice.loud += (to - voice.loud) * ease(pace);
    }
}

#[derive(Component)]
pub struct Song;

/// Quand reprendre, et quel air.
#[derive(Default)]
pub struct Stand {
    next: f32,
    turns: usize,
    playing: bool,
    was: bool,
}

/// Un air, puis un silence : la musique accompagne, elle n'occupe pas.
pub fn conduct(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (session, bank): (Res<Session>, Res<Bank>),
    mut songs: Query<(Entity, &mut Voice), With<Song>>,
    mut stand: Local<Stand>,
) {
    let (now, on) = (time.elapsed_secs(), session.play.is_some());
    if on != stand.was {
        // On entre en jeu ou l'on en sort : l'air en cours s'efface, le suivant attend un peu.
        (stand.was, stand.playing, stand.next) = (on, false, now + if on { 14.0 } else { 3.0 });
        stand.turns += 1;
    }
    let playing = !songs.is_empty();
    if stand.playing {
        if !playing {
            stand.playing = false;
            stand.next = now + if on { 45.0 + (stand.turns * 17 % 40) as f32 } else { 14.0 };
            stand.turns += 1;
        }
        return;
    }
    for (e, mut voice) in &mut songs {
        voice.loud -= time.delta_secs() / 2.5;
        if voice.loud <= 0.0 {
            commands.entity(e).despawn();
        }
    }
    if !playing
        && now >= stand.next
        && let track = Track::Song(stand.turns % LINES.len())
        && let Some(source) = bank.one(track)
    {
        let how = PlaybackSettings::DESPAWN.with_volume(bevy::audio::Volume::SILENT);
        debug!("musique : {track:?}");
        commands.spawn((Song, Voice { track, loud: 1.0 }, AudioPlayer(source), how));
        stand.playing = true;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_sea_is_for_the_shore_and_the_wind_for_the_sky() {
        let at = |track, coast, zoom| strength(track, coast, zoom, 0.0, true);
        assert!(at(Track::Sea, 0.0, 0.3) > 4.0 * at(Track::Sea, 20.0, 0.3));
        assert!(at(Track::Wind, 9.0, 1.0) > 2.0 * at(Track::Wind, 9.0, 0.0));
        assert_eq!(at(Track::Frost, 9.0, 1.0), 0.0);
    }

    #[test]
    fn songs_stay_in_their_bars() {
        for line in LINES {
            assert!(line.windows(2).all(|w| w[0].0 + w[0].1 <= w[1].0 + 1e-3));
            assert!(line.last().is_some_and(|l| l.0 + l.1 <= BARS as f32 * 4.0));
        }
    }
}
