//! Ce que le jeu retient d'une fois sur l'autre, dans `%APPDATA%/Hexaeon/settings.json`.

use std::fs;
use std::path::PathBuf;

use bevy::prelude::*;
use serde::{Deserialize, Serialize};

use crate::text::Lang;

pub const VERSION: &str = match option_env!("HEXAEON_VERSION") {
    Some(version) => version,
    None => "dev",
};
const RELAY: &str = "wss://hexaeon.battistella.ovh/ws";

/// Quand montrer les barres de vie.
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Bars {
    Always,
    #[default]
    Hurt,
    Picked,
}

#[derive(Resource, Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(default)]
pub struct Settings {
    pub lang: Lang,
    pub name: String,
    /// Le jeu va chercher ses nouvelles versions tout seul.
    pub updates: bool,
    pub fullscreen: bool,
    /// Un relais à soi. Vide : celui du jeu.
    pub relay: String,
    /// La petite carte dans sa grande taille.
    pub map_large: bool,
    pub bars: Bars,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            lang: Lang::of_system(),
            name: String::new(),
            updates: true,
            fullscreen: false,
            relay: String::new(),
            map_large: false,
            bars: Bars::default(),
        }
    }
}

/// La valeur donnée après cette option sur la ligne de commande.
pub fn option(name: &str) -> Option<String> {
    let mut args = std::env::args().skip_while(|a| a != name);
    args.next().and_then(|_| args.next())
}

fn file() -> Option<PathBuf> {
    let home = std::env::var_os("APPDATA").or_else(|| std::env::var_os("XDG_CONFIG_HOME"))?;
    Some(PathBuf::from(home).join("Hexaeon").join("settings.json"))
}

impl Settings {
    fn load() -> Self {
        let text = file().and_then(|f| fs::read_to_string(f).ok());
        text.and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
    }

    pub fn relay(&self) -> String {
        let own = (!self.relay.is_empty()).then(|| self.relay.clone());
        option("--relay").or(own).unwrap_or_else(|| RELAY.into())
    }
}

pub struct SettingsPlugin;

impl Plugin for SettingsPlugin {
    fn build(&self, app: &mut App) {
        app.insert_resource(Settings::load()).add_systems(Last, save);
    }
}

/// Écrit à côté puis remplace : une coupure de courant ne laisse jamais un fichier à moitié écrit.
fn save(settings: Res<Settings>, mut last: Local<Option<Settings>>) {
    let Some(before) = last.as_ref() else {
        *last = Some(settings.clone());
        return;
    };
    if *before == *settings {
        return;
    }
    *last = Some(settings.clone());
    let Some(file) = file() else { return };
    let write = || -> std::io::Result<()> {
        fs::create_dir_all(file.parent().unwrap_or(&file))?;
        let fresh = file.with_extension("tmp");
        fs::write(&fresh, serde_json::to_vec_pretty(&*settings)?)?;
        fs::rename(fresh, &file)
    };
    if let Err(e) = write() {
        warn!("réglages non enregistrés : {e}");
    }
}
