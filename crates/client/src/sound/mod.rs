//! Les sons. Tous sont calculés en arrière-plan : l'interface d'abord, puis le menu, puis le reste, et chaque air de musique
//! au moment où l'on en a besoin.
//!
//! Pour en jouer un, depuis n'importe quel système : `mut sound: Sound`, puis `sound.play(Noise::Built)`, ou
//! `sound.play_at(Noise::Hit, place)` pour ce qui se passe quelque part sur l'île.

mod air;
mod answers;
mod crafts;
mod cries;
mod music;
mod noises;
mod reel;
mod synth;

use std::collections::{HashMap, VecDeque};
use std::sync::{Mutex, mpsc};

use bevy::audio::{AddAudioSource, Volume};
use bevy::ecs::system::SystemParam;
use bevy::prelude::*;
use bevy::ui_widgets::Activate;
use bevy::window::PrimaryWindow;

pub use air::Fray;
pub use answers::Who;
pub use crafts::Craft;
pub use cries::asked;
pub use noises::Noise;

use self::cries::CRIES;
use self::reel::{Reel, Side, Tape};
pub use self::synth::RATE;
use crate::eye::Eye;
use crate::game::Session;
use crate::settings::{Settings, option};

/// Un son demandé : où cela se passe, sa vitesse et sa force. `close` : on l'entend aussi bien de loin.
#[derive(Message, Clone, Copy)]
pub struct Play {
    track: Track,
    place: Option<Vec2>,
    speed: f32,
    loud: f32,
    close: bool,
}

/// Ce que l'on entend sans arrêt en ce moment, à quelle force et où : un feu, une ruche, une charrette.
#[derive(Resource, Default)]
pub struct Hum(pub HashMap<Craft, (f32, Vec2)>);

impl Hum {
    /// Deux feux ne font pas deux fois plus de bruit : on entend le plus proche.
    pub fn add(&mut self, craft: Craft, loud: f32, place: Vec2) {
        let most = self.0.entry(craft).or_insert((loud, place));
        if loud > most.0 {
            *most = (loud, place);
        }
    }
}

#[derive(SystemParam)]
pub struct Sound<'w>(MessageWriter<'w, Play>);

impl Sound<'_> {
    fn ask(&mut self, track: Track, place: Option<Vec2>, speed: f32, loud: f32) {
        self.0.write(Play { track, place, speed, loud, close: false });
    }

    pub fn play(&mut self, noise: Noise) {
        self.ask(Track::Noise(noise), None, 1.0, 1.0);
    }

    /// Une réplique du salon. Chaque place a sa voix.
    pub fn cry(&mut self, number: u8, seat: usize) {
        self.ask(Track::Cry(number), None, [1.0, 1.16, 0.86, 1.07][seat % 4], 1.0);
    }

    /// Un bruit que l'on entend moins de loin, et plus du tout hors de l'écran.
    pub fn play_at(&mut self, noise: Noise, place: Vec2) {
        self.ask(Track::Noise(noise), Some(place), 1.0, 1.0);
    }

    /// Le souffle d'un géant qui dort, à cette force. Chacun a sa hauteur.
    pub fn breathe(&mut self, place: Vec2, id: u32, loud: f32) {
        self.ask(Track::Noise(Noise::Slumber), Some(place), 0.94 + 0.03 * (id % 5) as f32, loud);
    }

    /// Un geste de métier, à cette force. Chaque endroit a sa hauteur : deux bûcherons ne sonnent pas pareil.
    pub fn work(&mut self, craft: Craft, place: Vec2, loud: f32) {
        let speed = 0.94 + 0.12 * (place.x * 3.7 + place.y * 5.3).sin().abs();
        self.ask(Track::Craft(craft), Some(place), speed, loud);
    }

    /// Quelque chose s'écroule là, en bois ou en dur : plus c'est haut, plus c'est lent et grave.
    pub fn crumble(&mut self, hard: bool, place: Vec2, high: f32) {
        let noise = if hard { Noise::Rubble } else { Noise::Collapse };
        let speed = (1.45 - 0.17 * high).clamp(0.8, 1.35);
        self.ask(Track::Noise(noise), Some(place), speed, if high < 1.0 { 0.6 } else { 1.0 });
    }

    /// Quelqu'un que l'on choisit, ou à qui l'on donne un ordre, répond. Chacun a sa voix : `id` en fixe la hauteur.
    pub fn answer(&mut self, who: Who, order: bool, id: u32, place: Vec2) {
        let speed = 0.95 + 0.11 * (id as f32 * 0.618_034).fract();
        self.0.write(Play { track: Track::Answer(who, order), place: Some(place), speed, loud: 1.0, close: true });
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Track {
    Noise(Noise),
    Craft(Craft),
    Cry(u8),
    /// Qui répond, et si c'est à un ordre.
    Answer(Who, bool),
    Sea,
    Wind,
    /// Le vent d'hiver.
    Frost,
    /// La nuit : les grillons, et le hibou des forêts.
    Crickets,
    Owl,
    /// Les tambours de la bataille.
    Fray,
    /// Un air d'une époque, ou du menu.
    Song(Option<u8>, usize),
}

impl Track {
    fn bus(self) -> Bus {
        match self {
            Self::Noise(noise) => noise.bus(),
            Self::Craft(_) | Self::Cry(_) | Self::Answer(..) => Bus::Effects,
            Self::Sea | Self::Wind | Self::Frost | Self::Crickets | Self::Owl => Bus::Effects,
            Self::Song(..) | Self::Fray => Bus::Music,
        }
    }

    /// Le fond, qui baisse quand quelque chose d'important se dit.
    fn yields(self) -> bool {
        match self {
            Self::Noise(noise) => noise.fights(),
            Self::Cry(_) | Self::Answer(..) => false,
            _ => true,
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

/// Les voix encore libres. Au-delà d'un certain nombre, les bruits se couvrent les uns les autres : les coups d'une
/// bataille et les gestes des métiers ont chacun leur part. Le reste, une alarme, un ordre, un bâtiment qui tombe, passe
/// toujours. Ce qui dure ne compte pas.
struct Door {
    fights: usize,
    crafts: usize,
}

impl Door {
    const FIGHTS: usize = 14;
    const CRAFTS: usize = 10;

    fn new(playing: impl Iterator<Item = Track>) -> Self {
        let mut door = Self { fights: Self::FIGHTS, crafts: Self::CRAFTS };
        for track in playing {
            door.opens(track);
        }
        door
    }

    fn opens(&mut self, track: Track) -> bool {
        let free = match track {
            Track::Noise(noise) if noise.fights() => &mut self.fights,
            Track::Craft(_) => &mut self.crafts,
            _ => return true,
        };
        let open = *free > 0;
        *free = free.saturating_sub(1);
        open
    }
}

/// Deux fois le même bruit en même temps ne sonne pas deux fois mieux.
const GAP: f32 = 0.055;

/// La politesse : une seule voix répond à la fois, et pas plus souvent qu'à son tour. Une maison, qui ne dit presque rien,
/// peut répondre plus tôt.
struct Manners(f32);

impl Default for Manners {
    fn default() -> Self {
        Self(f32::MIN)
    }
}

impl Manners {
    fn allow(&mut self, now: f32, who: Who) -> bool {
        let fine = now - self.0 >= if who.listens() { 1.5 } else { 0.35 };
        if fine {
            self.0 = now;
        }
        fine
    }
}

/// Un son sorti de l'atelier : ses prises.
type Baked = (Track, Vec<Reel>);

/// Ce qui est prêt, ce qui arrive encore de l'atelier, et ce que l'on peut lui demander.
#[derive(Resource)]
struct Bank {
    waits: Mutex<mpsc::Receiver<Baked>>,
    asks: Mutex<mpsc::Sender<Track>>,
    ready: HashMap<Track, Vec<Reel>>,
}

impl Bank {
    fn one(&self, track: Track) -> Option<Reel> {
        self.ready.get(&track)?.first().cloned()
    }

    fn take(&mut self, track: Track) -> Option<Reel> {
        self.ready.remove(&track)?.pop()
    }

    /// Un air à préparer. Celui qui attendait et que l'on ne jouera plus s'en va.
    fn ask(&mut self, track: Track) {
        self.ready.retain(|t, _| !matches!(t, Track::Song(..)));
        if let Ok(asks) = self.asks.lock() {
            // Sans atelier, pas d'oreilles : rien à dire.
            let _ = asks.send(track);
        }
    }
}

/// Ce qui baisse tout, et ce qui baisse le fond : la fenêtre n'est plus devant, quelque chose d'important se dit.
#[derive(Resource)]
struct Hush {
    all: f32,
    back: f32,
}

fn make(track: Track) -> Vec<Reel> {
    let (takes, wide) = match track {
        Track::Noise(noise) => (noise.takes(), false),
        Track::Craft(craft) => (craft.takes(), false),
        Track::Answer(who, order) => (who.takes(order), false),
        Track::Cry(n) => (CRIES.iter().filter(|c| c.number == n).map(|c| c.clip().data).collect(), false),
        Track::Sea => (vec![air::sea()], true),
        Track::Wind => (vec![air::wind()], true),
        Track::Frost => (vec![air::frost()], true),
        Track::Crickets => (vec![air::crickets()], true),
        Track::Owl => (vec![air::owl()], true),
        Track::Fray => (vec![music::fray()], true),
        Track::Song(age, k) => (vec![music::song(age.map(usize::from), k)], true),
    };
    takes.iter().map(|data| Reel::new(data, wide)).collect()
}

/// L'air de cette époque, pour une vidéo : tant d'échantillons, les deux oreilles comprises. Il reprend s'il est trop court
/// et s'efface à la fin. Plus fort que dans le jeu : rien d'autre ne s'entend.
pub fn tune(age: u8, long: usize) -> Vec<i16> {
    let song = music::song(Some(usize::from(age)), 0);
    let fade = RATE * 2.0 * 3.0;
    let loud = |k: usize| 2.2 * ((long - k) as f32 / fade).min(1.0);
    song.iter().cycle().take(long).enumerate().map(|(k, v)| ((v * loud(k)).tanh() * 32_000.0) as i16).collect()
}

/// Tout ce que l'atelier prépare sans qu'on le lui demande : l'interface, ce que l'on entend dans le menu, puis le reste.
fn stores() -> impl Iterator<Item = Track> {
    let answers = Who::ALL.into_iter().flat_map(|who| {
        let order = who.listens().then_some(Track::Answer(who, true));
        [Some(Track::Answer(who, false)), order].into_iter().flatten()
    });
    let cries = CRIES.iter().map(|c| Track::Cry(c.number));
    (Noise::ALL.into_iter().map(Track::Noise))
        .chain([Track::Sea, Track::Wind])
        .chain(answers)
        .chain(Craft::ALL.map(Track::Craft))
        .chain([Track::Fray, Track::Frost, Track::Crickets, Track::Owl])
        .chain(cries)
}

/// Les premiers bruits : ceux de l'interface.
const FIRST: usize = 7;

/// L'atelier, sur son propre fil. Un air demandé passe devant tout, sauf l'interface.
fn work(asks: mpsc::Receiver<Track>, send: mpsc::Sender<Baked>) {
    let started = std::time::Instant::now();
    let mut left: VecDeque<Track> = stores().collect();
    // Ce qu'il reste une fois l'interface prête.
    let rest = left.len() - FIRST;
    let mut bytes = 0;
    loop {
        let track = match if left.len() > rest { Err(mpsc::TryRecvError::Empty) } else { asks.try_recv() } {
            Ok(track) => track,
            Err(mpsc::TryRecvError::Disconnected) => return,
            Err(mpsc::TryRecvError::Empty) => match left.pop_front() {
                Some(track) => track,
                None => match asks.recv() {
                    Ok(track) => track,
                    Err(_) => return,
                },
            },
        };
        let was = std::time::Instant::now();
        let takes = make(track);
        bytes += takes.iter().map(Reel::bytes).sum::<usize>();
        debug!("son prêt : {track:?} en {} ms", was.elapsed().as_millis());
        // Plus personne n'écoute : le jeu se ferme.
        if send.send((track, takes)).is_err() {
            return;
        }
        if left.is_empty() && !matches!(track, Track::Song(..)) {
            debug!("atelier : {} Mo en {} ms", bytes / 1_000_000, started.elapsed().as_millis());
        }
    }
}

fn bake() -> Bank {
    let ((send, waits), (asks, asked)) = (mpsc::channel(), mpsc::channel());
    // Un script n'a pas d'oreilles, sauf s'il le demande.
    if option("--script").is_none() || std::env::args().any(|a| a == "--son") {
        std::thread::spawn(move || work(asked, send));
    }
    Bank { waits: Mutex::new(waits), asks: Mutex::new(asks), ready: HashMap::new() }
}

fn stock(mut bank: ResMut<Bank>) {
    let done: Vec<Baked> = bank.waits.lock().map(|w| w.try_iter().collect()).unwrap_or_default();
    bank.ready.extend(done);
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

/// Ce qui sort des haut-parleurs : les curseurs, puis ce qui s'efface devant plus important que soi.
fn heard(track: Track, loud: f32, settings: &Settings, hush: &Hush, fray: &Fray) -> f32 {
    let back = if track.yields() { hush.back } else { 1.0 };
    let song = if matches!(track, Track::Song(..)) { 1.0 - 0.65 * fray.loud } else { 1.0 };
    loud.max(0.0) * gain(settings, track.bus()) * hush.all * back * song
}

/// Ce qu'il reste d'un bruit à cet endroit, pour cet œil.
pub fn nearby(place: Vec2, at: Vec2, far: f32) -> f32 {
    let edge = far * 0.75;
    let close = 1.0 - (place.distance(at) / edge - 0.5).clamp(0.0, 1.0);
    // De haut, on entend tout, mais de plus loin.
    close * (1.15 - far * 0.014)
}

/// De quel côté de l'écran cela se passe. Au bord, on l'entend encore des deux oreilles.
fn side(place: Vec2, eye: &Eye) -> f32 {
    const MOST: f32 = 0.6;
    // Du milieu au bord, un écran large montre à peu près les deux tiers de sa distance.
    MOST * ((place.x - eye.at.x) / (eye.far * 0.67)).clamp(-1.0, 1.0)
}

fn emit(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (bank, eye, settings, hush, fray): (Res<Bank>, Res<Eye>, Res<Settings>, Res<Hush>, Res<Fray>),
    mut tapes: ResMut<Assets<Tape>>,
    mut asked: MessageReader<Play>,
    voices: Query<&Voice, Without<air::Loop>>,
    session: Res<Session>,
    (mut last, mut manners): (Local<HashMap<Track, (f32, usize)>>, Local<Manners>),
) {
    // Un film va si vite que les bruits du jeu feraient un vacarme : il n'a que sa musique.
    if session.film().is_some() {
        asked.clear();
        return;
    }
    let now = time.elapsed_secs();
    let mut door = Door::new(voices.iter().map(|v| v.track));
    let near = |p: &Play| p.loud * p.place.filter(|_| !p.close).map_or(1.0, |at| nearby(at, eye.at, eye.far));
    // Quand tout ne passe pas, ce sont les plus forts qui passent.
    let mut asked: Vec<(f32, &Play)> = asked.read().map(|p| (near(p), p)).collect();
    asked.sort_by(|a, b| b.0.total_cmp(&a.0));
    for (loud, &Play { track, place, speed, .. }) in asked {
        let full = heard(track, loud, &settings, &hush, &fray);
        let (when, take) = last.get(&track).copied().unwrap_or((f32::MIN, 0));
        let Some(all) = bank.ready.get(&track) else { continue };
        if full < 0.004 || now - when < GAP || !door.opens(track) {
            continue;
        }
        if let Track::Answer(who, _) = track
            && !manners.allow(now, who)
        {
            continue;
        }
        // Jamais deux fois de suite la même prise.
        let take = (take + 1) % all.len();
        last.insert(track, (now, take));
        let turn = place.map_or(0.0, |p| side(p, &eye));
        debug!("{track:?} à {full:.3}, côté {turn:+.2}");
        let tape = tapes.add(Tape { reel: all[take].clone(), side: Side::new(turn), speed, looped: false });
        let how = PlaybackSettings::DESPAWN.with_volume(Volume::Linear(full));
        commands.spawn((Voice { track, loud }, AudioPlayer(tape), how));
    }
}

/// Tout ce qui sonne suit les curseurs, même en cours de route.
fn mix(
    time: Res<Time<Real>>,
    (settings, fray): (Res<Settings>, Res<Fray>),
    window: Query<&Window, With<PrimaryWindow>>,
    mut hush: ResMut<Hush>,
    mut voices: Query<(&Voice, &mut AudioSink)>,
) {
    let away = settings.hush && window.single().is_ok_and(|w| !w.focused);
    let dt = time.delta_secs();
    hush.all = (hush.all + if away { -dt } else { dt } / 0.35).clamp(0.0, 1.0);
    let urgent = voices.iter().any(|(v, _)| matches!(v.track, Track::Noise(noise) if noise.urgent()));
    // Le fond s'écarte vite, et revient sans se presser.
    hush.back = (hush.back + if urgent { -dt / 0.25 } else { dt / 1.5 }).clamp(0.5, 1.0);
    for (voice, mut sink) in &mut voices {
        sink.set_volume(Volume::Linear(heard(voice.track, voice.loud, &settings, &hush, &fray)));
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
            .add_audio_source::<Tape>()
            .insert_resource(bake())
            .insert_resource(Hush { all: 1.0, back: 1.0 })
            .init_resource::<Hum>()
            .init_resource::<Fray>()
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

    #[test]
    fn the_screen_has_a_left_and_a_right() {
        let eye = Eye { at: vec2(5.0, 3.0), far: 20.0, to: Vec2::ZERO, to_far: 20.0, playing: true };
        let at = |x: f32| side(vec2(5.0 + x, 9.0), &eye);
        assert_eq!(at(0.0), 0.0);
        assert!(at(-6.0) < -0.2 && at(-6.0) == -at(6.0));
        // Au bord et au-delà, jamais tout d'un côté.
        assert!((at(20.0 * 0.67) - 0.6).abs() < 1e-3 && at(90.0) == 0.6 && at(-90.0) == -0.6);
    }

    #[test]
    fn a_battle_never_hides_an_alarm() {
        let mut door = Door::new(std::iter::repeat_n(Track::Noise(Noise::Hit), 30));
        assert!(!door.opens(Track::Noise(Noise::Clash)), "une bataille pleine n'a plus de place pour un coup");
        // Les métiers gardent la leur, et ce qui compte n'en demande pas.
        assert!(door.opens(Track::Craft(Craft::Chop)));
        let first = [Noise::Alert, Noise::Order, Noise::Collapse, Noise::Rubble, Noise::Refused, Noise::Epoch, Noise::Soon];
        assert!(first.into_iter().all(|noise| door.opens(Track::Noise(noise)) && !noise.fights()));
        assert!(door.opens(Track::Answer(Who::Warrior, true)));
        // Des métiers sans fin ne prennent pas la place d'une bataille.
        let mut door = Door::new(std::iter::repeat_n(Track::Craft(Craft::Step), 40));
        assert!(!door.opens(Track::Craft(Craft::Step)) && door.opens(Track::Noise(Noise::Hit)));
    }

    #[test]
    fn nobody_answers_twice_in_a_row() {
        let mut manners = Manners::default();
        assert!(manners.allow(10.0, Who::Settler));
        assert!(!manners.allow(10.4, Who::Settler) && !manners.allow(11.4, Who::Warrior));
        assert!(manners.allow(11.6, Who::Hunter));
        // Une maison se choisit plus vite, et ne fait pas taire deux fois.
        assert!(manners.allow(12.0, Who::Wood) && !manners.allow(12.2, Who::Stone) && manners.allow(12.4, Who::Stone));
    }

    #[test]
    fn what_matters_is_heard_over_the_rest() {
        let settings = Settings { volume: 100, effects: 100, music: 100, clicks: 100, ..default() };
        let (calm, busy) = (Hush { all: 1.0, back: 1.0 }, Hush { all: 1.0, back: 0.5 });
        let mut fray = Fray::default();
        let song = Track::Song(Some(2), 0);
        let at = |track, hush: &Hush, fray: &Fray| heard(track, 1.0, &settings, hush, fray);
        assert!(at(Track::Noise(Noise::Hit), &busy, &fray) < at(Track::Noise(Noise::Hit), &calm, &fray));
        assert_eq!(at(Track::Noise(Noise::Alert), &busy, &fray), 1.0);
        // Pendant la bataille, la musique laisse la place aux tambours.
        fray.loud = 1.0;
        assert!(at(song, &calm, &fray) < 0.4 && at(Track::Fray, &calm, &fray) == 1.0);
    }

    #[test]
    fn noises_are_clean_and_measured() {
        for noise in Noise::ALL {
            for all in noise.takes() {
                let top = all.iter().fold(0.0_f32, |a, v| a.max(v.abs()));
                assert!((0.1..0.61).contains(&top), "{noise:?} : crête {top}");
                let ends = all[0].abs().max(all[all.len() - 1].abs());
                assert!(ends < 0.02, "{noise:?} claque : {ends}");
                let force = synth::heard(&all, 1, false);
                assert!((force - noise.force()).abs() < 1.6, "{noise:?} : {force} au lieu de {}", noise.force());
            }
        }
    }

    /// `cargo test --release -p hexaeon sons -- --ignored --nocapture` : écrit tous les sons, pour les écouter.
    #[test]
    #[ignore = "écrit des fichiers"]
    fn sons() {
        let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../target/atelier/sons");
        std::fs::create_dir_all(&folder).unwrap();
        let habits = std::iter::once(None).chain((0..6).map(Some));
        let songs = habits.flat_map(|age| (0..music::AIRS).map(move |k| Track::Song(age, k)));
        let (mut spent, mut held) = (0, 0);
        for track in stores().chain(songs) {
            let was = std::time::Instant::now();
            let takes = make(track);
            let took = was.elapsed().as_millis();
            let bytes: usize = takes.iter().map(Reel::bytes).sum();
            if !matches!(track, Track::Song(..)) {
                (spent, held) = (spent + took, held + bytes);
            }
            println!("{track:?} : {} prises, {took} ms, {} Ko", takes.len(), bytes / 1000);
            for (k, reel) in takes.iter().enumerate() {
                let name = format!("{track:?}-{k}").replace(['(', ')', ',', ' '], "-");
                std::fs::write(folder.join(format!("{name}.wav")), reel.wav()).unwrap();
            }
        }
        println!("sans la musique : {spent} ms, {} Mo", held / 1_000_000);
    }
}
