//! Écrit un film en MP4 avec ce que Windows sait déjà faire : H.264 pour l'image, AAC pour le son. Le jeu n'embarque ainsi
//! aucun codeur.
//!
//! C'est la seule partie du projet qui contient du code `unsafe`.

mod picture;
#[cfg(windows)]
mod windows;

use std::path::{Path, PathBuf};

use anyhow::Result;

pub use picture::{Size, shrink};

/// Ce que l'on veut écrire.
#[derive(Clone, Copy, Debug)]
pub struct Format {
    /// Des nombres pairs : la couleur est gardée une fois sur deux.
    pub size: Size,
    /// Images par seconde.
    pub rate: u32,
    /// La finesse de l'image, de 1 à 100. Le poids en dépend, et de ce qu'elle montre.
    pub fine: u32,
}

/// Combien d'oreilles a le son, et ce qu'il pèse, en octets par seconde.
pub const EARS: u32 = 2;
pub const SOUND: u32 = 16_000;

/// Un film en cours d'écriture. Il se crée et s'écrit sur un seul fil d'exécution.
pub struct Movie {
    #[cfg(windows)]
    writer: windows::Writer,
}

#[cfg(windows)]
impl Movie {
    pub fn create(file: &Path, format: Format) -> Result<Self> {
        Ok(Self { writer: windows::Writer::create(file, format)? })
    }

    /// L'image suivante, telle que `shrink` la rend.
    pub fn picture(&mut self, data: &[u8]) -> Result<()> {
        self.writer.picture(data)
    }

    /// La suite du son : gauche et droite alternées, 44 100 fois par seconde.
    pub fn sound(&mut self, data: &[i16]) -> Result<()> {
        self.writer.sound(data)
    }

    /// Combien d'octets jusqu'ici, à peu près.
    pub fn weight(&self) -> Result<u64> {
        self.writer.weight()
    }

    pub fn finish(self) -> Result<()> {
        self.writer.finish()
    }
}

#[cfg(not(windows))]
impl Movie {
    pub fn create(_: &Path, _: Format) -> Result<Self> {
        anyhow::bail!("un film ne s'écrit que sous Windows")
    }

    pub fn picture(&mut self, _: &[u8]) -> Result<()> {
        Ok(())
    }

    pub fn sound(&mut self, _: &[i16]) -> Result<()> {
        Ok(())
    }

    pub fn weight(&self) -> Result<u64> {
        Ok(0)
    }

    pub fn finish(self) -> Result<()> {
        Ok(())
    }
}

/// Le dossier « Vidéos » de la personne, où qu'elle l'ait mis.
pub fn videos() -> Option<PathBuf> {
    #[cfg(windows)]
    return windows::videos();
    #[cfg(not(windows))]
    None
}

/// Ouvre le dossier de ce fichier, qui y est choisi : il n'y a plus qu'à le glisser dans une conversation.
pub fn show(file: &Path) {
    #[cfg(windows)]
    windows::show(file);
    #[cfg(not(windows))]
    let _ = file;
}
