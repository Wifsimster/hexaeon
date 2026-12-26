//! Les parties jouées seul. Chacune s'enregistre toute seule : chaque minute, quand on la quitte et quand on ferme le jeu.
//! On peut aussi en garder un moment choisi, que rien ne remplacera.
//!
//! Un fichier par partie, dans `Hexaeon\parties` : une ligne pour la reconnaître dans la liste, une pour la reprendre, une
//! pour en faire un film.

use std::path::PathBuf;
use std::thread::JoinHandle;
use std::time::{SystemTime, UNIX_EPOCH};

use bevy::prelude::*;
use miniz_oxide::deflate::compress_to_vec_zlib;
use miniz_oxide::inflate::decompress_to_vec_zlib;
use serde::{Deserialize, Serialize};
use sim::mapgen::GENERATOR;
use sim::{Biome, Save, Setup};

use crate::eye::Eye;
use crate::game::{Play, Session};
use crate::hand::Picked;
use crate::record::Record;
use crate::settings;

/// Entre deux enregistrements, en secondes.
const EVERY: f32 = 60.0;
/// Une partie à peine commencée ne mérite pas une ligne dans la liste.
const BRIEF: u32 = 15;

/// Le temps qu'il est, en millisecondes depuis 1970.
pub fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64)
}

/// De quoi reconnaître une partie dans la liste.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct About {
    pub me: u8,
    pub setup: Setup,
    pub seconds: u32,
    /// Quand elle a été enregistrée.
    pub when: u64,
    /// Un moment que la personne a voulu garder.
    pub wished: bool,
    /// Le terrain où l'on est né.
    #[serde(default)]
    pub home: Biome,
    /// L'époque de son foyer.
    #[serde(default)]
    pub age: u8,
    /// Ce qui a dessiné son île. D'une version à l'autre, elle n'est plus la même : on ne peut plus la reprendre.
    #[serde(default)]
    pub generator: u32,
    /// Le nom de son fichier.
    #[serde(skip)]
    pub file: String,
}

/// Ce que la personne avait sous la main : ses groupes, et ce qu'elle regardait.
#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Desk {
    pub groups: [(Vec<u32>, Vec<u32>); 10],
    /// Le point du sol au milieu de l'écran, et sa distance.
    pub eye: Option<(f32, f32, f32)>,
}

pub struct Kept {
    pub about: About,
    pub world: Save,
    pub desk: Desk,
    /// De quoi en faire un film. Les parties d'avant les films n'en ont pas.
    pub record: Option<Record>,
}

fn file(name: &str) -> Option<PathBuf> {
    settings::file("parties").map(|all| all.join(name).with_extension("sav"))
}

impl Kept {
    fn pack(&self) -> serde_json::Result<Vec<u8>> {
        let mut text = serde_json::to_vec(&self.about)?;
        text.push(b'\n');
        serde_json::to_writer(&mut text, &(&self.world, &self.desk))?;
        text.push(b'\n');
        serde_json::to_writer(&mut text, &self.record)?;
        Ok(compress_to_vec_zlib(&text, 6))
    }

    fn unpack(bytes: &[u8]) -> Option<Self> {
        let (about, rest) = unroll(bytes)?;
        let (rest, record) = match rest.iter().position(|b| *b == b'\n') {
            Some(end) => (&rest[..end], serde_json::from_slice(&rest[end..]).ok().flatten()),
            None => (&rest[..], None),
        };
        let (world, desk) = serde_json::from_slice(rest).ok()?;
        Some(Self { about, world, desk, record })
    }
}

/// La première ligne, et ce qui la suit.
fn unroll(bytes: &[u8]) -> Option<(About, Vec<u8>)> {
    let mut text = decompress_to_vec_zlib(bytes).ok()?;
    let rest = text.split_off(text.iter().position(|b| *b == b'\n')? + 1);
    Some((serde_json::from_slice(&text).ok()?, rest))
}

impl About {
    pub fn fits(&self) -> bool {
        self.generator == GENERATOR
    }
}

#[derive(Resource, Default)]
pub struct Shelf {
    /// De la plus récente à la plus ancienne.
    pub all: Vec<About>,
    writing: Option<JoinHandle<()>>,
    age: f32,
}

impl Shelf {
    fn load() -> Self {
        let files = settings::file("parties").and_then(|all| std::fs::read_dir(all).ok());
        let files = files.into_iter().flatten().flatten().map(|f| f.path()).filter(|f| f.extension().is_some_and(|e| e == "sav"));
        let read = |f: PathBuf| {
            let about = std::fs::read(&f).ok().and_then(|bytes| unroll(&bytes));
            if about.is_none() {
                warn!("partie illisible : {}", f.display());
            }
            Some(About { file: f.file_stem()?.to_string_lossy().into(), ..about?.0 })
        };
        let mut all: Vec<About> = files.filter_map(read).collect();
        all.sort_by_key(|a| std::cmp::Reverse(a.when));
        Self { all, ..default() }
    }

    /// Le fichier de ce moment-là, si la personne veut le garder ; sinon celui de la partie, qui suit son cours.
    fn name(play: &Play, wished: bool) -> String {
        if wished { format!("{}-{}", play.game, play.world.tick) } else { play.game.to_string() }
    }

    /// Celle que l'on reprendrait depuis l'accueil, et son rang.
    pub fn last(&self) -> Option<(usize, &About)> {
        self.all.iter().enumerate().find(|(_, a)| a.fits())
    }

    /// A-t-on déjà gardé ce moment ?
    pub fn holds(&self, play: &Play) -> bool {
        let name = Self::name(play, true);
        self.all.iter().any(|a| a.file == name)
    }

    /// Enregistre cette partie, si elle se joue seul et n'est pas finie.
    pub fn put(&mut self, play: &Play, eye: &Eye, picked: &Picked, wished: bool) {
        if play.film.is_some() || play.online() || play.over() || !wished && play.seconds() < BRIEF {
            return;
        }
        // Gardée à l'instant même : une ligne suffit dans la liste.
        if !wished && self.holds(play) {
            self.remove(&Self::name(play, false));
            return;
        }
        let mut world = play.world.save();
        // Avec `--demo`, l'ordinateur jouait aussi pour la personne : c'est elle qui reprend.
        world.bots.retain(|b| b.player != play.me);
        let (setup, seconds, file) = (world.setup.clone(), play.seconds(), Self::name(play, wished));
        let (home, age, generator) = (play.home(), play.world.age(play.me), GENERATOR);
        let about = About { me: play.me, setup, seconds, when: now(), wished, home, age, generator, file };
        let desk = Desk { groups: picked.groups.clone(), eye: Some((eye.to.x, eye.to.y, eye.to_far)) };
        self.all.retain(|a| a.file != about.file);
        self.all.insert(0, about.clone());
        let record = Some(play.record.clone());
        self.write(about.file.clone(), Some(Kept { about, world, desk, record }));
    }

    pub fn remove(&mut self, name: &str) {
        let before = self.all.len();
        self.all.retain(|a| a.file != name);
        if self.all.len() < before {
            self.write(name.into(), None);
        }
    }

    pub fn open(&mut self, k: usize) -> Option<Kept> {
        self.settle();
        let name = &self.all.get(k).filter(|a| a.fits())?.file;
        let kept = file(name).and_then(|f| std::fs::read(f).ok()).and_then(|bytes| Kept::unpack(&bytes))?;
        Some(Kept { about: About { file: name.clone(), ..kept.about }, ..kept })
    }

    /// Sur le disque, sans faire attendre l'image. `None` : on n'en veut plus.
    fn write(&mut self, name: String, kept: Option<Kept>) {
        let before = self.writing.take();
        self.writing = Some(std::thread::spawn(move || {
            // Chacun son tour : le plus ancien ne doit pas s'écrire en dernier.
            before.map(JoinHandle::join);
            let Some(file) = file(&name) else { return };
            let done = match kept {
                Some(kept) => kept.pack().map_err(Into::into).and_then(|bytes| settings::write(&file, &bytes)),
                None => std::fs::remove_file(&file),
            };
            if let Err(e) = done {
                warn!("partie {name} : {e}");
            }
        }));
    }

    /// Attend que tout soit sur le disque.
    fn settle(&mut self) {
        self.writing.take().map(JoinHandle::join);
    }
}

fn keep(
    time: Res<Time<Real>>,
    session: Res<Session>,
    (eye, picked): (Res<Eye>, Res<Picked>),
    quit: MessageReader<AppExit>,
    mut shelf: ResMut<Shelf>,
) {
    let quit = !quit.is_empty();
    if let Some(play) = session.play.as_ref().filter(|p| !p.online() && p.film.is_none()) {
        shelf.age += if play.paused { 0.0 } else { time.delta_secs() };
        if play.over() {
            shelf.remove(&play.game.to_string());
        } else if quit || shelf.age > EVERY {
            shelf.age = 0.0;
            shelf.put(play, &eye, &picked, false);
        }
    }
    if quit {
        shelf.settle();
    }
}

pub struct SavesPlugin;

impl Plugin for SavesPlugin {
    fn build(&self, app: &mut App) {
        app.insert_resource(Shelf::load()).add_systems(Last, keep);
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::GameMap;

    use super::*;

    /// Un fichier d'avant les films : deux lignes, et rien après.
    fn bytes_without_record(play: &Play) -> Vec<u8> {
        let setup = play.world.map.setup.clone();
        let (home, generator) = (play.home(), GENERATOR);
        let about = About { me: 0, setup, seconds: 90, when: 0, wished: false, home, age: 0, generator, file: String::new() };
        let mut text = serde_json::to_vec(&about).unwrap();
        text.push(b'\n');
        serde_json::to_writer(&mut text, &(play.world.save(), Desk::default())).unwrap();
        compress_to_vec_zlib(&text, 6)
    }

    #[test]
    fn a_game_survives_the_file() {
        let setup = Setup::new("BOUCLE", sim::MapSize::Small, 2);
        let map = Arc::new(GameMap::generate(&setup));
        let mut play = Play::new(map.clone(), 0, false);
        play.skip(90.0);
        let desk = Desk { groups: std::array::from_fn(|g| (vec![g as u32], vec![])), eye: Some((3.0, -4.5, 21.0)) };
        let (home, generator, file) = (play.home(), GENERATOR, String::new());
        let about = About { me: 0, setup, seconds: 90, when: 1_766_500_000_000, wished: false, home, age: 0, generator, file };
        let bytes =
            Kept { about: about.clone(), world: play.world.save(), desk, record: Some(play.record.clone()) }.pack().unwrap();
        assert_eq!(unroll(&bytes).unwrap().0, about);
        let kept = Kept::unpack(&bytes).unwrap();
        assert!(kept.desk.groups[4].0 == [4] && kept.desk.eye == Some((3.0, -4.5, 21.0)));
        let back = Play::resume(map, kept).unwrap();
        assert_eq!((back.world.hash(), back.world.bots.len()), (play.world.hash(), 1));
        // Reprise, elle garde de quoi se revoir depuis le début ; et sans cela, depuis là où on la reprend.
        assert_eq!(back.record.start(), 0);
        let old = bytes_without_record(&play);
        let back = Play::resume(play.world.map.clone(), Kept::unpack(&old).unwrap()).unwrap();
        assert_eq!((back.world.hash(), back.record.start()), (play.world.hash(), play.world.tick));
        // Un fichier coupé en deux ne se lit pas, et ne fait rien tomber.
        assert!(Kept::unpack(&bytes[..bytes.len() / 2]).is_none() && Kept::unpack(b"").is_none());
    }

    #[test]
    fn a_wished_moment_is_a_game_of_its_own() {
        let setup = Setup::new("BOUCLE", sim::MapSize::Small, 2);
        let map = Arc::new(GameMap::generate(&setup));
        let play = Play::new(map.clone(), 0, false);
        let again = |wished: bool| {
            let file = Shelf::name(&play, wished);
            let (home, generator) = (play.home(), GENERATOR);
            let about = About { me: 0, setup: setup.clone(), seconds: 0, when: 0, wished, home, age: 0, generator, file };
            Play::resume(map.clone(), Kept { about, world: play.world.save(), desk: Desk::default(), record: None }).unwrap()
        };
        // Celle qui suivait son cours le reprend ; le moment gardé n'est jamais remplacé.
        assert_eq!(Shelf::name(&again(false), false), Shelf::name(&play, false));
        assert_ne!(Shelf::name(&again(true), false), Shelf::name(&play, true));
        assert_ne!(Shelf::name(&play, true), Shelf::name(&play, false));
    }
}
