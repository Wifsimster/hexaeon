//! Les sons. Tous sont calculés au démarrage, en arrière-plan, pendant que le menu s'affiche.
//!
//! Pour en jouer un, depuis n'importe quel système : `mut sound: Sound`, puis `sound.play(Noise::Built)`, ou
//! `sound.play_at(Noise::Hit, place)` pour ce qui se passe quelque part sur l'île.

mod air;
mod crafts;
mod cries;
mod noises;
mod synth;

use std::collections::HashMap;
use std::sync::{Mutex, mpsc};

use bevy::audio::Volume;
use bevy::ecs::system::SystemParam;
use bevy::prelude::*;
use bevy::ui_widgets::Activate;
use bevy::window::PrimaryWindow;

pub use crafts::Craft;
pub use cries::asked;
pub use noises::Noise;

use self::cries::CRIES;
use crate::eye::Eye;
use crate::settings::{Settings, option};

/// Un son demandé, partout ou à un endroit du sol, sa vitesse et sa force.
#[derive(Message, Clone, Copy)]
pub struct Play(Track, Option<Vec2>, f32, f32);

/// Ce que l'on entend sans arrêt en ce moment, et à quelle force : un feu, une ruche, un soufflet.
#[derive(Resource, Default)]
pub struct Hum(pub HashMap<Craft, f32>);

#[derive(SystemParam)]
pub struct Sound<'w>(MessageWriter<'w, Play>);

impl Sound<'_> {
    pub fn play(&mut self, noise: Noise) {
        self.0.write(Play(Track::Noise(noise), None, 1.0, 1.0));
    }

    /// Une réplique du salon. Chaque place a sa voix.
    pub fn cry(&mut self, number: u8, seat: usize) {
        self.0.write(Play(Track::Cry(number), None, [1.0, 1.16, 0.86, 1.07][seat % 4], 1.0));
    }

    /// Un bruit que l'on entend moins de loin, et plus du tout hors de l'écran.
    pub fn play_at(&mut self, noise: Noise, place: Vec2) {
        self.0.write(Play(Track::Noise(noise), Some(place), 1.0, 1.0));
    }

    /// Un geste de métier, à cette force. Chaque endroit a sa hauteur : deux bûcherons ne sonnent pas pareil.
    pub fn work(&mut self, craft: Craft, place: Vec2, loud: f32) {
        let speed = 0.94 + 0.12 * (place.x * 3.7 + place.y * 5.3).sin().abs();
        self.0.write(Play(Track::Craft(craft), Some(place), speed, loud));
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Track {
    Noise(Noise),
    Craft(Craft),
    Cry(u8),
    Sea,
    Wind,
    /// Le vent d'hiver.
    Frost,
    Song(usize),
}

impl Track {
    fn bus(self) -> Bus {
        match self {
            Self::Noise(noise) => noise.bus(),
            Self::Craft(_) | Self::Cry(_) | Self::Sea | Self::Wind | Self::Frost => Bus::Effects,
            Self::Song(_) => Bus::Music,
        }
    }
}

/// Ce que chaque curseur règle.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Bus {
    Clicks,
    /// Les bruits du monde, la mer et le vent compris.
    Effects,
    Music,
}

/// Un son en cours, et sa force avant les réglages.
#[derive(Component)]
struct Voice {
    track: Track,
    loud: f32,
}

/// Au-delà, les bruits se couvrent les uns les autres. Les métiers n'en prennent qu'une part : une alarme s'entend
/// toujours. Ce qui dure ne compte pas.
const VOICES: usize = 24;
const CRAFTS: usize = 10;
/// Deux fois le même bruit en même temps ne sonne pas deux fois mieux.
const GAP: f32 = 0.055;

type Baked = (Track, Vec<Vec<u8>>);

/// Ce qui est prêt, et ce qui arrive encore de l'atelier.
#[derive(Resource)]
struct Bank {
    waits: Mutex<mpsc::Receiver<Baked>>,
    ready: HashMap<Track, Vec<Handle<AudioSource>>>,
}

impl Bank {
    fn one(&self, track: Track) -> Option<Handle<AudioSource>> {
        self.ready.get(&track)?.first().cloned()
    }
}

/// La force du tout, de 0 à 1 : elle baisse quand la fenêtre n'est plus devant.
#[derive(Resource)]
struct Hush(f32);

fn make(track: Track) -> Vec<Vec<u8>> {
    match track {
        Track::Noise(noise) => noise.takes(),
        Track::Craft(craft) => craft.takes(),
        Track::Cry(n) => CRIES.iter().filter(|c| c.number == n).map(|c| synth::wav(&c.clip().data, 1)).collect(),
        Track::Sea => vec![synth::wav(&air::sea(), 2)],
        Track::Wind => vec![synth::wav(&air::wind(), 2)],
        Track::Frost => vec![synth::wav(&air::frost(), 2)],
        Track::Song(k) => vec![synth::wav(&air::song(k), 2)],
    }
}

/// Lance l'atelier : l'interface d'abord, puis ce que l'on entend dans le menu, puis le reste.
fn bake() -> Bank {
    let (send, waits) = mpsc::channel();
    // Un script n'a pas d'oreilles, sauf s'il le demande.
    if option("--script").is_none() || std::env::args().any(|a| a == "--son") {
        std::thread::spawn(move || {
            let noises = Noise::ALL.map(Track::Noise);
            let cries = CRIES.iter().map(|c| Track::Cry(c.number));
            let air = [Track::Song(0), Track::Sea, Track::Wind, Track::Song(1), Track::Frost];
            let crafts = Craft::ALL.map(Track::Craft);
            for track in noises.into_iter().chain(air).chain(crafts).chain(cries) {
                // Plus personne n'écoute : le jeu se ferme.
                if send.send((track, make(track))).is_err() {
                    return;
                }
            }
        });
    }
    Bank { waits: Mutex::new(waits), ready: HashMap::new() }
}

fn stock(mut bank: ResMut<Bank>, mut sources: ResMut<Assets<AudioSource>>) {
    let done: Vec<Baked> = bank.waits.lock().map(|w| w.try_iter().collect()).unwrap_or_default();
    for (track, takes) in done {
        debug!("son prêt : {track:?}");
        let takes = takes.into_iter().map(|bytes| sources.add(AudioSource { bytes: bytes.into() })).collect();
        bank.ready.insert(track, takes);
    }
}

/// D'un réglage en centièmes à l'amplitude : l'oreille compte en rapports, pas en différences.
fn gain(settings: &Settings, bus: Bus) -> f32 {
    let one = |percent: u16| (f32::from(percent) / 100.0).powf(1.7);
    let own = match bus {
        Bus::Clicks => settings.clicks,
        Bus::Effects => settings.effects,
        Bus::Music => settings.music,
    };
    one(settings.volume) * one(own)
}

/// Ce qu'il reste d'un bruit à cet endroit, pour cet œil.
pub fn nearby(place: Vec2, at: Vec2, far: f32) -> f32 {
    let edge = far * 0.75;
    let close = 1.0 - (place.distance(at) / edge - 0.5).clamp(0.0, 1.0);
    // De haut, on entend tout, mais de plus loin.
    close * (1.15 - far * 0.014)
}

fn emit(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (bank, eye, settings, hush): (Res<Bank>, Res<Eye>, Res<Settings>, Res<Hush>),
    mut asked: MessageReader<Play>,
    voices: Query<&Voice, Without<air::Loop>>,
    mut last: Local<HashMap<Track, (f32, usize)>>,
) {
    let now = time.elapsed_secs();
    let craft = |track: Track| matches!(track, Track::Craft(_));
    let mut free = VOICES.saturating_sub(voices.iter().count());
    let mut crafts = CRAFTS.saturating_sub(voices.iter().filter(|v| craft(v.track)).count());
    for &Play(track, place, speed, force) in asked.read() {
        if craft(track) && crafts == 0 {
            continue;
        }
        let loud = force * place.map_or(1.0, |p| nearby(p, eye.at, eye.far));
        let full = loud * gain(&settings, track.bus()) * hush.0;
        let (when, take) = last.get(&track).copied().unwrap_or((f32::MIN, 0));
        if full < 0.004 || free == 0 || now - when < GAP {
            continue;
        }
        let Some(all) = bank.ready.get(&track) else { continue };
        // Jamais deux fois de suite la même prise.
        let take = (take + 1) % all.len();
        last.insert(track, (now, take));
        free -= 1;
        crafts -= usize::from(craft(track));
        debug!("{track:?} à {full:.3}");
        let how = PlaybackSettings::DESPAWN.with_volume(Volume::Linear(full)).with_speed(speed);
        commands.spawn((Voice { track, loud }, AudioPlayer(all[take].clone()), how));
    }
}

/// Tout ce qui sonne suit les curseurs, même en cours de route.
fn mix(
    time: Res<Time<Real>>,
    settings: Res<Settings>,
    window: Query<&Window, With<PrimaryWindow>>,
    mut hush: ResMut<Hush>,
    mut voices: Query<(&Voice, &mut AudioSink)>,
) {
    let away = settings.hush && window.single().is_ok_and(|w| !w.focused);
    let step = time.delta_secs() / 0.35;
    hush.0 = (hush.0 + if away { -step } else { step }).clamp(0.0, 1.0);
    for (voice, mut sink) in &mut voices {
        let loud = voice.loud.max(0.0) * gain(&settings, voice.track.bus()) * hush.0;
        sink.set_volume(Volume::Linear(loud));
    }
}

/// Tous les boutons du jeu font le même petit bruit.
fn click(_: On<Activate>, mut sound: Sound) {
    sound.play(Noise::Click);
}

pub struct SoundPlugin;

impl Plugin for SoundPlugin {
    fn build(&self, app: &mut App) {
        app.add_message::<Play>()
            .insert_resource(bake())
            .insert_resource(Hush(1.0))
            .init_resource::<Hum>()
            .add_observer(click)
            .add_systems(PostUpdate, (stock, air::around, air::conduct, emit, mix).chain());
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn volumes_multiply() {
        let settings = |volume, effects| Settings { volume, effects, ..default() };
        assert_eq!(gain(&settings(100, 100), Bus::Effects), 1.0);
        assert_eq!(gain(&settings(0, 100), Bus::Effects) + gain(&settings(100, 0), Bus::Effects), 0.0);
        assert!(gain(&settings(80, 80), Bus::Effects) < gain(&settings(100, 80), Bus::Effects));
    }

    #[test]
    fn far_noises_fade_away() {
        let at = |x: f32| nearby(vec2(x, 0.0), Vec2::ZERO, 20.0);
        assert!(at(2.0) > 0.8 && at(2.0) > at(14.0) && at(14.0) > at(18.0) && at(40.0) == 0.0);
    }

    fn samples(wav: &[u8]) -> Vec<f32> {
        wav[44..].chunks_exact(2).map(|b| f32::from(i16::from_le_bytes([b[0], b[1]])) / 32_768.0).collect()
    }

    #[test]
    fn noises_are_clean_and_measured() {
        for noise in Noise::ALL {
            for take in noise.takes() {
                let all = samples(&take);
                let top = all.iter().fold(0.0_f32, |a, v| a.max(v.abs()));
                assert!((0.15..0.6).contains(&top), "{noise:?} : crête {top}");
                let ends = all[0].abs().max(all[all.len() - 1].abs());
                assert!(ends < 0.02, "{noise:?} claque : {ends}");
            }
        }
    }

    /// `cargo test --release -p hexaeon sons -- --ignored --nocapture` : écrit tous les sons, pour les écouter.
    #[test]
    #[ignore = "écrit des fichiers"]
    fn sons() {
        let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/atelier/sons");
        std::fs::create_dir_all(&folder).unwrap();
        let all = Noise::ALL.map(Track::Noise);
        let all = all.into_iter().chain(Craft::ALL.map(Track::Craft));
        let cries = CRIES.iter().map(|c| Track::Cry(c.number));
        for track in all.chain([Track::Sea, Track::Wind, Track::Frost, Track::Song(0), Track::Song(1)]).chain(cries) {
            for (k, bytes) in make(track).into_iter().enumerate() {
                let name = format!("{track:?}-{k}").replace(['(', ')'], "-");
                let data = samples(&bytes);
                let top = data.iter().fold(0.0_f32, |a, v| a.max(v.abs()));
                let force = (data.iter().map(|v| v * v).sum::<f32>() / data.len() as f32).sqrt();
                println!("{name:18} crête {top:.2}  force {force:.3}  octets {}", bytes.len());
                std::fs::write(folder.join(format!("{name}.wav")), bytes).unwrap();
            }
        }
    }
}
