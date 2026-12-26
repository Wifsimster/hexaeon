//! La vidéo du film, pour l'envoyer à ses amis. L'horloge du jeu avance alors au pas de la caméra : la machine peut être
//! lente, la vidéo ne le sera pas. Chaque image de l'écran part à ceux qui l'écrivent, sur leur propre fil.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::thread::JoinHandle;
use std::time::Duration;

use bevy::prelude::*;
use bevy::render::view::window::screenshot::{Screenshot, ScreenshotCaptured};
use bevy::time::TimeUpdateStrategy;
use bevy::window::PrimaryWindow;
use movie::{EARS, Format, Movie, SOUND, Size, shrink};

use super::TITLE;
use crate::game::Session;
use crate::settings::option;
use crate::sound;

/// Images par seconde.
const RATE: u32 = 30;
/// Combien d'octets en tout : au-delà de dix millions, Discord n'en veut pas.
const HEAVY: f32 = 9_000_000.0;
/// Combien de lignes, au plus et au moins, et combien de bits il faut à chaque point. Un long film en a moins : mieux vaut
/// une image plus petite qu'une image en petits carrés.
const HIGH: u32 = 720;
const LOW: u32 = 432;
const FINE: f32 = 0.09;
/// Combien d'images on garde de côté quand il en manque une.
const LATE: usize = 4;

/// Où en est la vidéo.
#[derive(Resource, Default)]
pub enum Desk {
    #[default]
    Empty,
    /// On tourne.
    On(Crew),
    Done(PathBuf),
    Failed,
}

impl Desk {
    pub fn busy(&self) -> bool {
        matches!(self, Self::On(_))
    }

    /// Ce que l'écran en dit.
    pub fn told(&self) -> String {
        match self {
            Self::Empty | Self::On(_) => String::new(),
            Self::Done(file) => file.display().to_string(),
            Self::Failed => "ratée".into(),
        }
    }
}

/// Ceux qui l'écrivent, et combien d'images on leur a promises.
pub struct Crew {
    tell: SyncSender<(u32, Image)>,
    writer: Option<JoinHandle<anyhow::Result<PathBuf>>>,
    asked: u32,
}

impl Crew {
    fn new(name: &str, age: u8, long: f32) -> Self {
        // Peu d'images d'avance : une seule pèse jusqu'à trente mégaoctets. Quand ils sont débordés, le film attend.
        let (tell, images) = sync_channel(4);
        let (total, name) = ((long * RATE as f32) as u32, name.to_string());
        let writer = std::thread::spawn(move || write(&images, &name, age, total));
        Self { tell, writer: Some(writer), asked: 0 }
    }
}

/// Un nom de fichier libre dans le dossier des vidéos. `--videos` en choisit un autre, pour les essais.
fn free(name: &str) -> anyhow::Result<PathBuf> {
    let folder = match option("--videos") {
        Some(folder) => PathBuf::from(folder),
        None => movie::videos().ok_or_else(|| anyhow::anyhow!("pas de dossier Vidéos"))?.join("Hexaeon"),
    };
    std::fs::create_dir_all(&folder)?;
    let name: String = name.chars().filter(|c| c.is_alphanumeric()).collect();
    let file = |k: u32| folder.join(if k < 2 { format!("Hexaeon {name}.mp4") } else { format!("Hexaeon {name} {k}.mp4") });
    (1..1000).map(file).find(|f| !f.exists()).ok_or_else(|| anyhow::anyhow!("mille vidéos de cette île"))
}

/// Écrit la vidéo à mesure que les images arrivent. Si elles s'arrêtent avant la fin, il n'en reste rien.
fn write(images: &Receiver<(u32, Image)>, name: &str, age: u8, total: u32) -> anyhow::Result<PathBuf> {
    let file = free(name)?;
    let done = fill(images, &file, age, total);
    if done.is_err() {
        // Elle n'a peut-être pas été créée.
        let _ = std::fs::remove_file(&file);
    }
    done.map(|()| file)
}

fn fill(images: &Receiver<(u32, Image)>, file: &std::path::Path, age: u8, total: u32) -> anyhow::Result<()> {
    let long = total as f32 / RATE as f32;
    let each = (sound::RATE as u32 / RATE * 2) as usize;
    let song = sound::tune(age, total as usize * each);
    let mut notes = song.chunks_exact(each);
    let mut movie: Option<(Movie, Size)> = None;
    // Elles arrivent presque toujours dans l'ordre.
    let (mut early, mut next) = (BTreeMap::new(), 0);
    while next < total {
        let (k, image) = images.recv()?;
        early.insert(k, image);
        // Une image peut se perdre : la suivante prend aussi sa place.
        if early.len() > LATE
            && let Some((_, image)) = early.first_key_value()
        {
            let image = image.clone();
            early.insert(next, image);
        }
        while let Some(image) = early.remove(&next) {
            let image = image.try_into_dynamic()?.into_rgba8();
            let from = image.dimensions();
            if movie.is_none() {
                let bits = ((HEAVY * 8.0 / long) as u32).saturating_sub(SOUND * 8).min(6_000_000);
                let size = fit(from, bits);
                movie = Some((Movie::create(file, Format { size, rate: RATE, bits })?, size));
            }
            if let Some((movie, size)) = &mut movie {
                movie.picture(&shrink(image.as_raw(), from, *size))?;
                movie.sound(notes.next().unwrap_or_default())?;
            }
            next += 1;
        }
    }
    movie.map_or(Ok(()), |(movie, _)| movie.finish())
}

/// La taille de la vidéo pour cette fenêtre et ces bits à la seconde : la même forme, des nombres pairs.
fn fit((w, h): Size, bits: u32) -> Size {
    let shape = w as f32 / h as f32;
    let fine = (bits as f32 / (RATE as f32 * FINE * shape)).sqrt() as u32;
    let high = (fine.clamp(LOW, HIGH).min(h) / 2 * 2).max(2);
    ((shape * high as f32 / 2.0).round() as u32 * 2, high)
}

/// Tourne : une image de la vidéo à chaque image du jeu, dont l'horloge avance d'autant.
pub fn shoot(
    mut commands: Commands,
    session: Res<Session>,
    window: Query<&Window, With<PrimaryWindow>>,
    mut desk: ResMut<Desk>,
    mut last: Local<u32>,
) {
    let film = session.film().filter(|film| film.saving);
    // On a arrêté le film, ou on l'a relancé : cette vidéo-là n'est plus la bonne.
    let same = film.is_some() && *last == session.games;
    let done = if let Desk::On(crew) = &mut *desk {
        let over = crew.writer.take_if(|writer| !same || writer.is_finished());
        over.map(|writer| if same { writer.join().ok() } else { None })
    } else {
        None
    };
    if let Some(done) = done {
        commands.insert_resource(TimeUpdateStrategy::Automatic);
        *desk = match done {
            None if !same => Desk::Empty,
            Some(Ok(file)) => {
                info!("vidéo : {}", file.display());
                if option("--videos").is_none() {
                    movie::show(&file);
                }
                Desk::Done(file)
            }
            Some(Err(e)) => {
                warn!("vidéo : {e:#}");
                Desk::Failed
            }
            None => Desk::Failed,
        };
    }
    // Le film fermé, on oublie sa vidéo : le prochain sera peut-être celui d'une autre partie.
    if session.film().is_none() && !matches!(*desk, Desk::Empty) {
        *desk = Desk::Empty;
    }
    let (Some(film), Some(play)) = (film, &session.play) else { return };
    if !desk.busy() {
        // Le mot du début n'est pas dans la vidéo.
        if same || film.at < -TITLE {
            return;
        }
        *last = session.games;
        *desk = Desk::On(Crew::new(&play.world.map.setup.seed, film.tune(), film.plan.long() + TITLE));
    }
    let Desk::On(crew) = &mut *desk else { return };
    // Une fenêtre réduite dans la barre des tâches ne montre rien : le film l'attend.
    let shut = window.single().is_ok_and(|w| w.physical_size().min_element() == 0);
    let step = if shut { Duration::ZERO } else { Duration::from_secs_f64(1.0 / f64::from(RATE)) };
    commands.insert_resource(TimeUpdateStrategy::ManualDuration(step));
    if shut {
        return;
    }
    let (k, tell) = (crew.asked, crew.tell.clone());
    crew.asked += 1;
    commands.spawn(Screenshot::primary_window()).observe(move |shot: On<ScreenshotCaptured>| {
        // Quand plus personne n'écrit, l'image ne sert plus à rien.
        let _ = tell.send((k, shot.image.clone()));
    });
}

const _: () = assert!(EARS == 2);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_video_keeps_the_shape_of_the_window() {
        let short = |size| fit(size, 6_000_000);
        assert_eq!([(1920, 1080), (3840, 2160), (1600, 900), (1280, 720)].map(short), [(1280, 720); 4]);
        assert_eq!([(3440, 1440), (1024, 768), (801, 601)].map(short), [(1720, 720), (960, 720), (800, 600)]);
    }

    #[test]
    fn a_long_video_is_smaller_rather_than_blurred() {
        assert_eq!(fit((1920, 1080), 1_400_000), (960, 540));
        assert_eq!(fit((1920, 1080), 100_000), (768, 432));
        assert_eq!(fit((640, 360), 100_000), (640, 360));
    }
}
