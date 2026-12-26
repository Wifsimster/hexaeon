//! La vidéo du film, pour l'envoyer à ses amis. L'horloge du jeu avance alors au pas de la caméra : la machine peut être
//! lente, la vidéo ne le sera pas. Chaque image de l'écran part à ceux qui l'écrivent, sur leur propre fil.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{Receiver, SyncSender, sync_channel};
use std::thread::JoinHandle;
use std::time::Duration;

use bevy::prelude::*;
use bevy::render::view::window::screenshot::{Screenshot, ScreenshotCaptured};
use bevy::time::TimeUpdateStrategy;
use bevy::window::PrimaryWindow;
use movie::{EARS, Format, Movie, Size, shrink};

use super::TITLE;
use crate::game::Session;
use crate::settings::option;
use crate::sound;

/// Images par seconde.
const RATE: u32 = 30;
/// Échantillons de son par image, pour les deux oreilles.
const EACH: usize = (sound::RATE as u32 / RATE * EARS) as usize;
/// Combien d'octets en tout : au-delà de dix millions, Discord n'en veut pas.
const HEAVY: u64 = 9_900_000;
/// Ce que l'on essaie, de la plus belle à la plus légère : combien de lignes, et leur finesse. Mieux vaut une image plus petite
/// qu'une image en petits carrés.
const TAKES: [(u32, u32); 8] = [(720, 45), (720, 30), (630, 30), (540, 30), (480, 30), (480, 22), (432, 25), (360, 15)];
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

/// Les essais, dans le dossier temporaire : il n'en reste rien, quoi qu'il arrive.
struct Drafts(Vec<PathBuf>);

impl Drop for Drafts {
    fn drop(&mut self) {
        // Certains n'ont pas été créés.
        self.0.iter().for_each(|file| drop(std::fs::remove_file(file)));
    }
}

/// Une image de l'écran, telle quelle.
type Picture = Arc<(Vec<u8>, Size)>;

/// Écrit la vidéo à mesure que les images arrivent. Personne ne sait d'avance ce qu'elle pèsera : on en fait plusieurs à la
/// fois, et l'on garde la plus belle de celles qui se laissent envoyer.
fn write(images: &Receiver<(u32, Image)>, name: &str, age: u8, total: u32) -> anyhow::Result<PathBuf> {
    let file = free(name)?;
    let song = sound::tune(age, total as usize * EACH);
    // Des noms à elle : la vidéo que l'on vient d'arrêter efface peut-être encore les siens.
    static VIDEOS: AtomicU32 = AtomicU32::new(0);
    let mark = format!("hexaeon-{}-{}", std::process::id(), VIDEOS.fetch_add(1, Ordering::Relaxed));
    let draft = |k| std::env::temp_dir().join(format!("{mark}-{k}.mp4"));
    let drafts = Drafts((0..TAKES.len()).map(draft).collect());
    let best = std::thread::scope(|s| {
        let takes = drafts.0.iter().zip(TAKES).map(|(file, of)| {
            let (tell, images) = sync_channel::<Picture>(2);
            let song = &song;
            (tell, s.spawn(move || take(&images, file, of, song)))
        });
        let (tells, takes): (Vec<_>, Vec<_>) = takes.unzip();
        in_order(images, total, |image| tells.iter().filter(|tell| tell.send(image.clone()).is_ok()).count() > 0);
        drop(tells);
        let mut why = anyhow::anyhow!("aucune n'est assez légère");
        // Toutes finissent avant que l'on choisisse.
        let done: Vec<_> = takes.into_iter().map(|take| take.join()).collect();
        for (k, done) in done.into_iter().enumerate() {
            match done {
                Ok(Ok(true)) => return Ok(k),
                Ok(Ok(false)) => {}
                Ok(Err(e)) => why = e,
                Err(_) => why = anyhow::anyhow!("le codeur a cédé"),
            }
        }
        Err(why)
    })?;
    std::fs::copy(&drafts.0[best], &file)?;
    Ok(file)
}

/// Remet les images dans l'ordre, jusqu'à la dernière, jusqu'à ce qu'elles s'arrêtent ou que plus personne n'en veuille.
fn in_order(images: &Receiver<(u32, Image)>, total: u32, mut give: impl FnMut(Picture) -> bool) {
    let (mut early, mut next) = (BTreeMap::new(), 0);
    while next < total {
        let Ok((k, image)) = images.recv() else { return };
        let Ok(image) = image.try_into_dynamic() else { return };
        let image = image.into_rgba8();
        let size = image.dimensions();
        early.insert(k, Arc::new((image.into_raw(), size)));
        // Une image peut se perdre : la suivante prend aussi sa place.
        if early.len() > LATE
            && let Some((_, image)) = early.first_key_value()
        {
            let image = image.clone();
            early.insert(next, image);
        }
        while let Some(image) = early.remove(&next) {
            next += 1;
            if next > total || !give(image) {
                return;
            }
        }
    }
}

/// Une de ces vidéos. Faux : elle est trop lourde.
fn take(images: &Receiver<Picture>, file: &Path, (high, fine): (u32, u32), song: &[i16]) -> anyhow::Result<bool> {
    let mut movie: Option<(Movie, Size)> = None;
    let mut notes = song.chunks_exact(EACH);
    while let Ok(image) = images.recv() {
        let (data, from) = &*image;
        if movie.is_none() {
            let size = fit(*from, high);
            movie = Some((Movie::create(file, Format { size, rate: RATE, fine })?, size));
        }
        if let Some((movie, size)) = &mut movie {
            movie.picture(&shrink(data, *from, *size))?;
            movie.sound(notes.next().unwrap_or_default())?;
            if movie.weight()? > HEAVY {
                return Ok(false);
            }
        }
    }
    anyhow::ensure!(notes.next().is_none(), "arrêtée en route");
    let Some((movie, _)) = movie else { anyhow::bail!("rien à montrer") };
    movie.finish()?;
    Ok(std::fs::metadata(file)?.len() <= HEAVY)
}

/// La taille de la vidéo pour cette fenêtre : la même forme, des nombres pairs.
fn fit((w, h): Size, high: u32) -> Size {
    let high = (h.min(high) / 2 * 2).max(2);
    ((w as f32 * high as f32 / h as f32 / 2.0).round() as u32 * 2, high)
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_video_keeps_the_shape_of_the_window() {
        assert_eq!([(1920, 1080), (3840, 2160), (1600, 900), (1280, 720)].map(|w| fit(w, 720)), [(1280, 720); 4]);
        assert_eq!([(3440, 1440), (1024, 768), (801, 601)].map(|w| fit(w, 720)), [(1720, 720), (960, 720), (800, 600)]);
        assert_eq!(fit((1920, 1080), 432), (768, 432));
    }

    #[test]
    fn pictures_go_out_in_order_and_a_lost_one_is_replaced() {
        let picture = |k: u32| {
            Image::new_fill(
                bevy::render::render_resource::Extent3d { width: 1, height: 1, depth_or_array_layers: 1 },
                bevy::render::render_resource::TextureDimension::D2,
                &[k as u8, 0, 0, 255],
                bevy::render::render_resource::TextureFormat::Rgba8UnormSrgb,
                bevy::asset::RenderAssetUsages::default(),
            )
        };
        let (tell, images) = sync_channel(40);
        // La 3 et la 2 se croisent, la 5 se perd.
        for k in [0, 1, 3, 2, 4, 6, 7, 8, 9, 10, 11, 12, 13] {
            tell.send((k, picture(k))).unwrap();
        }
        let mut seen = Vec::new();
        in_order(&images, 10, |image| {
            seen.push(image.0[0]);
            true
        });
        assert_eq!(seen, [0, 1, 2, 3, 4, 6, 6, 7, 8, 9]);
    }
}
