//! Ce que l'on entend sans y penser : la mer près des côtes, le vent quand on prend de la hauteur, les tambours quand on se
//! bat, et la musique, qui laisse de longs silences. Les bruits sans fin des métiers et des routes passent aussi par ici.

use std::collections::HashMap;

use bevy::prelude::*;
use sim::Biome;

use super::reel::{Side, Tape};
use super::synth::{Clip, Wave, level, swell};
use super::{Bank, Hum, Track, Voice, music, side};
use crate::eye::Eye;
use crate::game::{Isle, Session};
use crate::look::night::Night;
use crate::look::snow::Weather;
use crate::relief::{smooth, unplace};
use crate::ui::Look;

/// Deux prises différentes, une par oreille.
fn stereo(make: impl Fn(u32) -> Clip, peak: f32) -> Vec<f32> {
    let [left, right] = [1, 2].map(|seed| make(seed).data);
    let mut all: Vec<f32> = left.into_iter().zip(right).flat_map(|(l, r)| [l, r]).collect();
    level(&mut all, peak);
    all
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

/// Des grillons, chacun à son rythme et à sa place : trois coups d'archet, un silence.
pub fn crickets() -> Vec<f32> {
    const LONG: f32 = 19.0;
    // Sa note, le temps entre deux chants, sa force, et de quel côté il est.
    const ALL: [(f32, f32, f32, u32); 4] =
        [(4150.0, 0.61, 1.0, 1), (4420.0, 0.83, 0.7, 2), (3890.0, 1.07, 0.55, 1), (4630.0, 0.72, 0.4, 2)];
    let one = |seed| {
        let mut c = Clip::new(LONG, seed * 71);
        for (k, (note, every, force, side)) in ALL.into_iter().enumerate() {
            let near = force * if side == seed { 1.0 } else { 0.35 };
            for n in 0..((LONG - 0.4) / every) as usize {
                // Il se tait de temps en temps.
                if (n / 6 + k) % 4 == 3 {
                    continue;
                }
                let at = 0.1 + n as f32 * every + 0.02 * ((n * 7 + k * 3) % 5) as f32;
                for pulse in 0..3 {
                    let part = near * (0.6 + 0.2 * pulse as f32);
                    c = c.tone((at + pulse as f32 * 0.034, 0.024), part, Wave::Sine, |u| note * (1.0 - 0.02 * u), swell);
                }
            }
        }
        c.looped(0.4)
    };
    stereo(one, 0.3)
}

/// Un hibou, loin dans les bois : il appelle, puis se tait longtemps.
pub fn owl() -> Vec<f32> {
    let one = |seed| {
        let mut c = Clip::new(27.0, seed * 83);
        for (at, long, note) in
            [(3.0, 0.55, 392.0), (4.1, 0.2, 370.0), (4.4, 0.95, 384.0), (17.0, 0.5, 388.0), (18.0, 1.0, 376.0)]
        {
            c = c.tone((at, long), 1.0, Wave::Sine, |u| note * (0.97 + 0.04 * swell(u)), swell);
            c = c.tone((at, long), 0.16, Wave::Sine, |u| 2.0 * note * (0.97 + 0.04 * swell(u)), swell);
        }
        c.room(0.45, 1.6).looped(1.0)
    };
    stereo(one, 0.3)
}

/// Ce que l'on se bat : chaque coup échauffe, le calme refroidit.
#[derive(Resource, Default)]
pub struct Fray {
    heat: f32,
    on: bool,
    /// La force des tambours, de 0 à 1. La musique leur laisse la place.
    pub loud: f32,
}

impl Fray {
    /// Il en faut plusieurs dans les dernières secondes pour que ce soit une bataille, et presque plus pour que c'en soit la fin.
    const START: f32 = 6.0;
    const STOP: f32 = 1.5;

    pub fn blows(&mut self, count: usize) {
        self.heat = (self.heat + count as f32).min(40.0);
    }

    fn cool(&mut self, dt: f32) {
        self.heat *= (-dt / 3.2).exp();
        self.on = self.heat > if self.on { Self::STOP } else { Self::START };
        let to = if self.on { 0.6 + 0.4 * smooth(Self::START, 26.0, self.heat) } else { 0.0 };
        // Deux secondes et demie pour monter, trois fois plus pour s'éteindre.
        let step = dt / if to > self.loud { 2.5 } else { 7.5 };
        self.loud += (to - self.loud).clamp(-step, step);
    }
}

/// Une boucle, et de quel côté elle tourne.
#[derive(Component)]
pub struct Loop(Track, Side);

/// La mer s'entend près des côtes, le vent d'en haut, celui de l'hiver avec la neige. Dans le menu, on est loin de tout.
fn strength(track: Track, coast: f32, zoom: f32, snow: f32, playing: bool) -> f32 {
    match track {
        Track::Frost => snow * (0.34 + 0.16 * zoom),
        _ if !playing => 0.3,
        Track::Sea => (0.06 + 0.7 * (1.0 - smooth(-1.0, 13.0, coast))) * (1.0 - 0.35 * zoom),
        _ => (0.1 + 0.34 * zoom) * (1.0 - 0.6 * snow),
    }
}

/// La nuit, très bas : les grillons tant qu'il ne gèle pas, le hibou là où il y a des bois. Près de la mer, elle les couvre.
fn dark(night: f32, snow: f32, coast: f32, zoom: f32, woods: bool) -> [(Track, f32); 2] {
    let calm = night * (1.0 - snow).powi(2) * (0.35 + 0.65 * smooth(0.0, 6.0, coast)) * (1.0 - 0.6 * zoom);
    [(Track::Crickets, 0.09 * calm), (Track::Owl, if woods { 0.13 * calm } else { 0.0 })]
}

pub fn around(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (eye, isle, bank, hum): (Res<Eye>, Res<Isle>, Res<Bank>, Res<Hum>),
    (weather, night): (Res<Weather>, Res<Night>),
    session: Res<Session>,
    mut fray: ResMut<Fray>,
    mut tapes: ResMut<Assets<Tape>>,
    mut all: Query<(Entity, &Loop, &mut Voice)>,
) {
    if session.play.is_none() {
        fray.heat = 0.0;
    }
    fray.cool(time.delta_secs());
    let coast = isle.relief.as_ref().map_or(0.0, |r| r.coast(eye.at));
    // Ce que l'on devrait entendre en ce moment, et de quel côté.
    let mut wanted: HashMap<Track, (f32, f32)> = HashMap::from([(Track::Fray, (fray.loud, 0.0))]);
    for track in [Track::Sea, Track::Wind, Track::Frost] {
        wanted.insert(track, (strength(track, coast, eye.zoom(), weather.snow, eye.playing), 0.0));
    }
    if let Some(play) = &session.play {
        let (x, z) = unplace(&play.world.map, eye.at);
        let woods = play.world.land.cell(x, z).is_some_and(|c| play.world.map.terrain.biome[c] == Biome::Forest);
        let all = dark(night.lamps, weather.snow, coast, eye.zoom(), woods);
        wanted.extend(all.map(|(track, loud)| (track, (loud, 0.0))));
    }
    if session.film().is_none() {
        wanted.extend(hum.0.iter().map(|(craft, (loud, place))| (Track::Craft(*craft), (*loud, side(*place, &eye)))));
    }
    let ease = |pace: f32| 1.0 - (-pace * time.delta_secs()).exp();
    for (e, l, mut voice) in &mut all {
        let want = wanted.remove(&l.0);
        let (to, turn) = want.map_or((0.0, None), |(loud, side)| (loud, Some(side)));
        voice.loud += (to - voice.loud)
            * match l.0 {
                Track::Craft(_) => ease(4.0),
                Track::Fray => 1.0,
                _ => ease(1.6),
            };
        if let Some(turn) = turn {
            l.1.turn(turn);
        }
        // Ce qui s'est tu ne tourne pas pour rien.
        if to < 0.002 && voice.loud < 0.002 {
            debug!("{:?} se tait", l.0);
            commands.entity(e).despawn();
        }
    }
    for (track, (_, at)) in wanted.into_iter().filter(|(_, (loud, _))| *loud > 0.002) {
        if let Some(reel) = bank.one(track) {
            debug!("{track:?} commence, côté {at:+.2}");
            let at = Side::new(at);
            let tape = tapes.add(Tape { reel, side: at.clone(), speed: 1.0, looped: true });
            let how = PlaybackSettings::ONCE.with_volume(bevy::audio::Volume::SILENT);
            commands.spawn((Loop(track, at), Voice { track, loud: 0.0 }, AudioPlayer(tape), how));
        }
    }
}

#[derive(Component)]
pub struct Song;

/// Ce que le chef d'orchestre demande.
#[derive(Clone, Copy, PartialEq, Debug)]
enum Cue {
    Wait,
    /// L'atelier doit préparer cet air.
    Ask(Track),
    Play(Track),
    /// L'air en cours s'efface, en tant de secondes.
    Fade(f32),
}

/// Quand reprendre, quel air, et dans quel habit.
#[derive(Default)]
pub struct Stand {
    /// L'époque du joueur, ou le menu.
    habit: Option<u8>,
    next: f32,
    turns: usize,
    playing: bool,
    fade: f32,
    asked: Option<Track>,
    film: bool,
}

impl Stand {
    /// Un film a sa musique dès la première image, et le jeu retrouve son silence après.
    fn cut(&mut self, now: f32, film: bool) {
        if self.film != film {
            (self.film, self.playing, self.fade) = (film, false, 1.0);
            self.next = if film { now } else { now + 30.0 };
        }
    }

    /// Un air se prépare en moins d'une seconde ; on le demande un peu avant, pour ne pas garder deux époques en mémoire.
    const EARLY: f32 = 8.0;

    /// `playing` : on entend encore un air. `ready` : ce que l'atelier a fini.
    fn step(&mut self, now: f32, habit: Option<u8>, playing: bool, ready: impl Fn(Track) -> bool) -> Cue {
        if habit != self.habit {
            // Une autre époque : l'air en cours finit doucement, le suivant vient une fois le tambour du passage éteint.
            // On entre en jeu ou l'on en sort : le silence est plus court.
            let aged = habit.is_some() && self.habit.is_some();
            let wait = match (aged, habit) {
                (true, _) => 12.0,
                (_, Some(_)) => 14.0,
                _ => 3.0,
            };
            self.next = if aged && !self.playing { self.next.min(now + wait) } else { now + wait };
            (self.habit, self.playing, self.fade) = (habit, false, if aged { 5.0 } else { 2.5 });
            self.turns += 1;
        }
        if self.playing {
            if !playing {
                self.playing = false;
                self.next = now + if habit.is_some() { 45.0 + (self.turns * 17 % 40) as f32 } else { 14.0 };
                self.turns += 1;
            }
            return Cue::Wait;
        }
        if playing {
            return Cue::Fade(self.fade);
        }
        let track = Track::Song(habit, self.turns % music::AIRS);
        if ready(track) {
            if now < self.next {
                return Cue::Wait;
            }
            (self.playing, self.asked) = (true, None);
            return Cue::Play(track);
        }
        if now < self.next - Self::EARLY || self.asked == Some(track) {
            return Cue::Wait;
        }
        self.asked = Some(track);
        Cue::Ask(track)
    }
}

/// Un air, puis un silence : la musique accompagne, elle n'occupe pas.
pub fn conduct(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (session, look, fray): (Res<Session>, Res<Look>, Res<Fray>),
    mut bank: ResMut<Bank>,
    mut tapes: ResMut<Assets<Tape>>,
    mut songs: Query<(Entity, &mut Voice), With<Song>>,
    mut stand: Local<Stand>,
) {
    // On ne commence pas un air au milieu d'une bataille, ni juste après.
    if fray.loud > 0.0 && songs.is_empty() {
        stand.next = stand.next.max(time.elapsed_secs() + 12.0);
        return;
    }
    let film = session.film();
    stand.cut(time.elapsed_secs(), film.is_some());
    // Un film garde le même air du début à la fin : il passe les époques trop vite pour en changer.
    let habit = film.map(|film| film.tune()).or_else(|| session.play.as_ref().map(|_| look.age as u8));
    match stand.step(time.elapsed_secs(), habit, !songs.is_empty(), |track| bank.one(track).is_some()) {
        Cue::Wait => {}
        Cue::Ask(track) => bank.ask(track),
        Cue::Fade(seconds) => {
            for (e, mut voice) in &mut songs {
                voice.loud -= time.delta_secs() / seconds;
                if voice.loud <= 0.0 {
                    commands.entity(e).despawn();
                }
            }
        }
        // L'air quitte la réserve : quand il finit, sa mémoire est rendue.
        Cue::Play(track) => {
            if let Some(reel) = bank.take(track) {
                debug!("musique : {track:?}");
                let tape = tapes.add(Tape { reel, side: Side::default(), speed: 1.0, looped: false });
                let how = PlaybackSettings::DESPAWN.with_volume(bevy::audio::Volume::SILENT);
                commands.spawn((Song, Voice { track, loud: 1.0 }, AudioPlayer(tape), how));
            }
        }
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
    fn crickets_sing_on_summer_nights_only() {
        let loud = |night, snow, woods| dark(night, snow, 9.0, 0.3, woods).map(|(_, loud)| loud);
        assert_eq!(loud(0.0, 0.0, true), [0.0; 2], "le jour");
        assert_eq!(loud(1.0, 1.0, true), [0.0; 2], "sous la neige");
        let [crickets, owl] = loud(1.0, 0.0, false);
        assert!(crickets > 0.02 && crickets < strength(Track::Wind, 9.0, 0.3, 0.0, true) && owl == 0.0);
        assert!(loud(1.0, 0.0, true)[1] > 0.02);
        // Ils se taisent vraiment entre deux chants, et rien ne sature.
        let song = super::crickets();
        assert!(song.iter().all(|v| v.abs() <= 0.31) && song.iter().filter(|v| v.abs() < 0.001).count() > song.len() / 4);
    }

    /// Une bataille à tant de coups par seconde, pendant tant de secondes. Rend la force des tambours à la fin.
    fn fight(fray: &mut Fray, rate: f32, seconds: f32) -> f32 {
        let mut owed = 0.0;
        for _ in 0..(seconds * 60.0) as usize {
            owed += rate / 60.0;
            fray.blows(owed as usize);
            owed = owed.fract();
            fray.cool(1.0 / 60.0);
        }
        fray.loud
    }

    #[test]
    fn the_drums_rise_with_the_battle_and_die_slowly() {
        // Un coup de temps en temps n'est pas une bataille.
        assert_eq!(fight(&mut Fray::default(), 0.7, 30.0), 0.0);
        let mut fray = Fray::default();
        // Six coups par seconde : on les entend au bout d'une seconde, et pleinement trois secondes après.
        assert_eq!(fight(&mut fray, 6.0, 0.5), 0.0);
        assert!(fight(&mut fray, 6.0, 3.5) > 0.6);
        assert!(fight(&mut fray, 6.0, 20.0) > 0.7);
        // Le dernier coup porté, ils tiennent encore, puis s'éteignent.
        assert!(fight(&mut fray, 0.0, 4.0) > 0.5);
        let fading = fight(&mut fray, 0.0, 6.0);
        assert!(fading > 0.0 && fading < 0.75, "{fading}");
        assert_eq!(fight(&mut fray, 0.0, 9.0), 0.0);
    }

    /// Fait passer le temps par dixièmes de seconde, l'atelier rendant tout de suite ce qu'on lui demande. Un air dure
    /// une minute. Rend ce qui a été joué, et quand.
    fn listen(stand: &mut Stand, from: f32, to: f32, habit: Option<u8>, song: &mut Option<(f32, Track)>) -> Vec<(f32, Track)> {
        let (mut ready, mut played) = (None, Vec::new());
        for k in 0..((to - from) * 10.0) as usize {
            let now = from + k as f32 / 10.0;
            *song = song.filter(|s| s.0 > now);
            match stand.step(now, habit, song.is_some(), |t| ready == Some(t)) {
                Cue::Ask(track) => ready = Some(track),
                Cue::Play(track) => {
                    played.push((now, track));
                    (*song, ready) = (Some((now + 60.0, track)), None);
                }
                Cue::Fade(seconds) => *song = song.map(|s| (s.0.min(now + seconds), s.1)),
                Cue::Wait => {}
            }
        }
        played
    }

    #[test]
    fn the_music_follows_the_age() {
        let (mut stand, mut song) = (Stand::default(), None);
        let menu = listen(&mut stand, 0.0, 200.0, None, &mut song);
        assert!(menu.len() >= 2 && menu[0].0 < 1.0);
        assert!(menu.windows(2).all(|w| w[0].1 != w[1].1), "deux fois le même air de suite");
        assert!(menu.iter().all(|m| matches!(m.1, Track::Song(None, _))));
        // En jeu, le premier air attend un peu, puis de longs silences.
        let tribe = listen(&mut stand, 200.0, 420.0, Some(0), &mut song);
        assert!(tribe[0].0 > 210.0 && tribe.iter().all(|m| matches!(m.1, Track::Song(Some(0), _))));
        assert!(tribe.windows(2).all(|w| w[1].0 - w[0].0 > 100.0));
        // On passe au bronze au milieu d'un air : il s'efface, et le suivant a changé d'habit.
        let (mut stand, mut song) = (Stand::default(), None);
        listen(&mut stand, 0.0, 30.0, Some(0), &mut song);
        assert!(song.is_some_and(|s| matches!(s.1, Track::Song(Some(0), _))), "{song:?}");
        let bronze = listen(&mut stand, 30.0, 60.0, Some(1), &mut song);
        assert!(bronze.len() == 1 && (41.0..44.0).contains(&bronze[0].0), "{bronze:?}");
        assert!(matches!(bronze[0].1, Track::Song(Some(1), _)));
    }
}
