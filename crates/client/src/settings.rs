//! Ce que le jeu retient d'une fois sur l'autre, dans `%APPDATA%/Hexaeon/settings.json`.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use bevy::prelude::*;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sim::{Cuts, Fog, Homes, Level, Levels, MapSize, Rules, Setup, Sides, Wealth};

use crate::text::Lang;

pub const VERSION: &str = match option_env!("HEXAEON_VERSION") {
    Some(version) => version,
    None => "dev",
};
/// Les tailles de l'interface, les parts de l'écran que la 3D calcule et les cadences proposées.
pub const SCALES: [u16; 6] = [80, 90, 100, 110, 120, 130];
pub const RENDERS: [u8; 5] = [50, 67, 75, 85, 100];
pub const LIMITS: [u16; 6] = [0, 30, 60, 120, 144, 240];

/// Quand montrer les barres de vie.
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Bars {
    Always,
    #[default]
    Hurt,
    Picked,
}

/// Quand l'île se met en fête pour Noël : voir `noel`.
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Festive {
    /// Du premier décembre au six janvier.
    #[default]
    Auto,
    Always,
    Never,
}

/// La place que le jeu prend à l'écran.
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Display {
    #[default]
    Window,
    Borderless,
    Full,
}

/// Quand la souris reste dans la fenêtre, pendant une partie.
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Confine {
    Never,
    #[default]
    Full,
    Always,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
pub enum Smooth {
    None,
    Fxaa,
    Smaa,
    Msaa,
}

/// Le détail de l'image, que les trois qualités règlent d'un coup.
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(default)]
pub struct Details {
    /// De 0, sans, à 3, tout.
    pub shadows: u8,
    pub grass: u8,
    /// Jusqu'où l'on voit les petites choses, de 0 à 2.
    pub reach: u8,
    pub bloom: bool,
    pub smooth: Smooth,
    /// La part de l'écran que la 3D calcule, en centièmes.
    pub render: u8,
}

impl Details {
    /// Légère, moyenne, haute.
    pub const PRESETS: [Self; 3] = [
        Self { shadows: 1, grass: 1, reach: 0, bloom: false, smooth: Smooth::Fxaa, render: 75 },
        Self { shadows: 2, grass: 2, reach: 1, bloom: true, smooth: Smooth::Fxaa, render: 100 },
        Self { shadows: 3, grass: 3, reach: 2, bloom: true, smooth: Smooth::Smaa, render: 100 },
    ];

    /// La qualité qui correspond, ou rien si c'est du sur mesure.
    pub fn quality(&self) -> Option<usize> {
        Self::PRESETS.iter().position(|p| p == self)
    }
}

impl Default for Details {
    fn default() -> Self {
        Self::PRESETS[2]
    }
}

#[derive(Resource, Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(default)]
pub struct Settings {
    /// La langue choisie. Aucune : celle de l'ordinateur.
    pub language: Option<Lang>,
    /// Celle que l'on parle, choisie ou non : voir `speak`.
    #[serde(skip)]
    pub lang: Lang,
    pub name: String,
    /// Le jeu va chercher ses nouvelles versions tout seul.
    pub updates: bool,
    /// Le jeu dit quoi faire, une chose à la fois. Il s'arrête de lui-même quand tout est fait.
    pub guide: bool,
    /// On a gagné la partie d'école : le menu n'y pousse plus.
    pub learned: bool,
    /// La dernière nouveauté que l'on a vue : voir `news`.
    pub news: u16,
    /// La petite carte dans sa grande taille.
    pub map_large: bool,
    pub bars: Bars,
    /// Des couleurs de joueurs que l'on distingue même daltonien. `palette::TEAMS` les suit toute seule.
    pub safe_colors: bool,

    pub display: Display,
    /// Le nom de l'écran choisi. Vide : celui où est la fenêtre.
    pub monitor: String,
    pub vsync: bool,
    /// Images par seconde au plus ; 0 : sans limite.
    pub limit: u16,
    pub show_fps: bool,
    /// En centièmes, comme les volumes et les vitesses.
    pub bright: u16,
    /// Le soir tombe, et les lampes s'allument : voir `look::night`.
    pub night: bool,
    pub details: Details,
    /// Le jeu s'ouvre ici pour la première fois : il cherche encore la qualité qui convient, voir `look::detail`.
    #[serde(skip)]
    pub first: bool,

    pub volume: u16,
    pub music: u16,
    pub effects: u16,
    pub clicks: u16,
    /// Silence quand la fenêtre n'est plus devant.
    pub hush: bool,

    /// Les touches que l'on a changées, par nom d'action : voir `Keymap`.
    pub keys: BTreeMap<String, String>,
    pub pan_keys: u16,
    pub edges: bool,
    pub pan_edges: u16,
    pub wheel: u16,
    pub flip_zoom: bool,
    pub confine: Confine,

    /// La taille de l'interface.
    pub scale: u16,
    pub festive: Festive,

    /// La dernière partie préparée.
    pub size: MapSize,
    pub players: u8,
    pub homes: Homes,
    /// Celle de chaque adversaire. Il n'y en avait qu'une pour tous.
    #[serde(alias = "level")]
    pub levels: Levels,
    pub sides: Sides,
    pub wealth: Wealth,
    pub fog: Fog,
    pub pop: u8,
    pub fast: bool,
    /// Ce dont on se passe, dans les réglages avancés.
    pub cuts: Cuts,
}

impl Default for Settings {
    fn default() -> Self {
        let rules = Rules::default();
        Self {
            language: None,
            lang: Lang::of_system(),
            name: String::new(),
            updates: true,
            guide: true,
            learned: false,
            news: 0,
            map_large: false,
            bars: Bars::default(),
            safe_colors: false,
            display: Display::default(),
            monitor: String::new(),
            vsync: true,
            limit: 0,
            show_fps: false,
            bright: 100,
            night: true,
            details: Details::default(),
            first: false,
            volume: 80,
            music: 50,
            effects: 80,
            clicks: 60,
            hush: true,
            keys: BTreeMap::new(),
            pan_keys: 100,
            edges: true,
            pan_edges: 100,
            wheel: 100,
            flip_zoom: false,
            confine: Confine::default(),
            scale: 100,
            festive: Festive::default(),
            size: MapSize::Medium,
            players: 2,
            homes: Homes::default(),
            // On apprend en jouant la première.
            levels: Level::Easy.into(),
            sides: Sides::default(),
            wealth: rules.wealth,
            fog: rules.fog,
            pop: rules.pop,
            fast: rules.fast,
            cuts: rules.cuts,
        }
    }
}

/// La valeur donnée après cette option sur la ligne de commande.
pub fn option(name: &str) -> Option<String> {
    let mut args = std::env::args().skip_while(|a| a != name);
    args.next().and_then(|_| args.next())
}

const NAME: &str = "settings.json";

/// Un fichier du dossier de la personne.
pub fn file(name: &str) -> Option<PathBuf> {
    let home = PathBuf::from(std::env::var_os("APPDATA").or_else(|| std::env::var_os("XDG_CONFIG_HOME"))?);
    let own = std::env::var_os("USERPROFILE").map(|user| PathBuf::from(user).join("AppData").join("Roaming"));
    Some(home.join(folder(&home, own.as_deref(), VERSION == "dev")).join(name))
}

/// Un jeu de développement lancé à la main n'ouvre jamais le dossier du jeu installé : il a le sien, à côté.
fn folder(home: &Path, own: Option<&Path>, dev: bool) -> &'static str {
    if dev && own == Some(home) { "Hexaeon (dev)" } else { "Hexaeon" }
}

/// Écrit à côté puis remplace : une coupure de courant ne laisse jamais un fichier à moitié écrit.
pub fn write(file: &Path, bytes: &[u8]) -> std::io::Result<()> {
    fs::create_dir_all(file.parent().unwrap_or(file))?;
    let fresh = file.with_extension("tmp");
    fs::write(&fresh, bytes)?;
    fs::rename(fresh, file)
}

/// Une seule valeur de travers ne doit pas coûter tout le reste : elle seule revient au départ.
fn read(text: &str) -> Option<Settings> {
    let Ok(Value::Object(mut all)) = serde_json::from_str(text) else { return None };
    // La première version n'avait qu'un plein écran, oui ou non.
    if all.remove("fullscreen") == Some(Value::Bool(true)) && !all.contains_key("display") {
        all.insert("display".into(), Value::String("Borderless".into()));
    }
    // Elle rangeait la langue même quand personne ne l'avait choisie.
    if let Some(was) = all.remove("lang").filter(|was| *was != json!(Lang::of_system())) {
        all.entry("language").or_insert(was);
    }
    let alone = |k: &String, v: &Value| Value::Object([(k.clone(), v.clone())].into_iter().collect());
    let good = all.into_iter().filter(|(k, v)| serde_json::from_value::<Settings>(alone(k, v)).is_ok()).collect();
    let mut settings: Settings = serde_json::from_value(Value::Object(good)).ok()?;
    settings.tidy();
    Some(settings)
}

impl Settings {
    fn load(file: Option<&Path>) -> Self {
        let Some((file, text)) = file.and_then(|f| Some((f, fs::read_to_string(f).ok()?))) else {
            return Self { first: true, ..Self::default() };
        };
        read(&text).unwrap_or_else(|| {
            // Illisible : on en garde une copie avant d'écrire par-dessus.
            let kept = file.with_extension("abime.json");
            warn!("réglages illisibles, copiés dans {} : {:?}", kept.display(), fs::copy(file, &kept).err());
            Self::default()
        })
    }

    /// Ramène chaque valeur là où elle a un sens.
    fn tidy(&mut self) {
        let usual = Self::default();
        self.speak(self.language);
        for v in [&mut self.volume, &mut self.music, &mut self.effects, &mut self.clicks] {
            *v = (*v).min(100);
        }
        for v in [&mut self.pan_keys, &mut self.pan_edges, &mut self.wheel] {
            *v = (*v).clamp(25, 300);
        }
        self.bright = self.bright.clamp(60, 150);
        if !SCALES.contains(&self.scale) {
            self.scale = usual.scale;
        }
        if !LIMITS.contains(&self.limit) {
            self.limit = usual.limit;
        }
        let d = &mut self.details;
        (d.shadows, d.grass, d.reach) = (d.shadows.min(3), d.grass.min(3), d.reach.min(2));
        if !RENDERS.contains(&d.render) {
            d.render = 100;
        }
        self.players = self.players.clamp(2, MapSize::Large.max_players());
        if !Rules::POPS.contains(&self.pop) {
            self.pop = usual.pop;
        }
        self.cuts = self.cuts.tidy();
    }

    /// Change de langue, ou suit celle de l'ordinateur.
    pub fn speak(&mut self, language: Option<Lang>) {
        (self.language, self.lang) = (language, language.unwrap_or_else(Lang::of_system));
    }

    /// La dernière partie préparée, sur cette île.
    pub fn setup(&self, seed: String) -> Setup {
        let players = self.players.clamp(2, self.size.max_players());
        let Self { levels, sides, wealth, pop, fast, fog, cuts, .. } = *self;
        let bots = self.players.saturating_sub(1).min(players - 1);
        let rules = Rules { levels, sides, wealth, pop, fast, fog, cuts, bots };
        Setup { rules, homes: self.homes, ..Setup::new(seed, self.size, players) }
    }
}

pub struct SettingsPlugin;

impl Plugin for SettingsPlugin {
    fn build(&self, app: &mut App) {
        keep(app, file(NAME));
    }
}

/// Lit les réglages dans ce fichier, puis y range ce qui change. Ce qui est sur le disque se retient dès la lecture : ce que le
/// jeu change en s'ouvrant, comme la dernière nouveauté vue, est à écrire aussi.
fn keep(app: &mut App, file: Option<PathBuf>) {
    let settings = Settings::load(file.as_deref());
    app.insert_resource(Saved { file, disk: settings.clone(), next: settings.clone(), calm: 0.0 });
    app.insert_resource(settings).add_systems(Last, save);
}

/// Ce qui est sur le disque, ce que l'on s'apprête à y mettre, et depuis quand cela n'a plus bougé.
#[derive(Resource)]
struct Saved {
    file: Option<PathBuf>,
    disk: Settings,
    next: Settings,
    calm: f32,
}

/// Un curseur que l'on tire n'écrit qu'une fois, quand il s'arrête.
fn save(settings: Res<Settings>, time: Res<Time<Real>>, quit: MessageReader<AppExit>, mut saved: ResMut<Saved>) {
    if saved.disk == *settings {
        return;
    }
    if saved.next != *settings {
        (saved.next, saved.calm) = (settings.clone(), 0.0);
    }
    saved.calm += time.delta_secs();
    if saved.calm < 0.4 && quit.is_empty() {
        return;
    }
    saved.disk = settings.clone();
    let Some(file) = &saved.file else { return };
    let text = serde_json::to_vec_pretty(&*settings);
    if let Err(e) = text.map_err(Into::into).and_then(|text| write(file, &text)) {
        warn!("réglages non enregistrés : {e}");
    }
}

#[cfg(test)]
mod tests {
    use sim::{Side, Twist};

    use super::*;

    #[test]
    fn a_game_in_the_making_leaves_the_player_alone() {
        let (own, tried) = (Path::new("C:/Users/ada/AppData/Roaming"), Path::new("C:/essai"));
        assert_eq!(folder(own, Some(own), false), "Hexaeon");
        assert_eq!(folder(tried, Some(own), true), "Hexaeon", "un profil d'essai");
        assert_ne!(folder(own, Some(own), true), "Hexaeon");
    }

    /// Ouvre le jeu sur ce fichier, regarde les nouveautés et quitte. Rend ce qu'il y avait de neuf.
    fn open(file: &Path) -> Option<u16> {
        #[derive(Resource)]
        struct Known(Option<u16>);
        let mut app = App::new();
        app.init_resource::<Time<Real>>().add_message::<AppExit>();
        keep(&mut app, Some(file.into()));
        app.add_systems(Startup, |mut settings: ResMut<Settings>, mut commands: Commands| {
            commands.insert_resource(Known(crate::news::due(&mut settings)));
        });
        app.update();
        app.world_mut().write_message(AppExit::Success);
        app.update();
        app.world().resource::<Known>().0
    }

    #[test]
    fn what_changes_while_opening_is_saved_too() {
        let home = std::env::temp_dir().join(format!("hexaeon-settings-{}", std::process::id()));
        let file = home.join(NAME);
        write(&file, br#"{ "name": "Lila", "news": 8 }"#).unwrap();
        // Après une mise à jour, les nouveautés s'ouvrent une fois, et une seule.
        assert_eq!((open(&file), open(&file)), (Some(8), None));
        assert_eq!(read(&fs::read_to_string(&file).unwrap()).unwrap().name, "Lila");
        // Qui installe le jeu n'a rien manqué, mais verra la mise à jour d'après.
        fs::remove_file(&file).unwrap();
        assert_eq!(open(&file), None);
        assert!(read(&fs::read_to_string(&file).unwrap()).unwrap().news > 8);
        fs::remove_dir_all(home).unwrap();
    }

    #[test]
    fn an_older_file_still_reads() {
        // Tel que l'écrivait la première version.
        let old = r#"{ "lang": "Fr", "name": "Lila", "updates": false, "fullscreen": true, "relay": "ws://ici" }"#;
        let s = read(old).unwrap();
        assert_eq!((s.lang, s.name.as_str(), s.updates), (Lang::Fr, "Lila", false));
        assert_eq!((s.display, s.volume, s.details.quality()), (Display::Borderless, 80, Some(2)));
        // Une seule difficulté pour tous les adversaires : elle vaut pour chacun.
        assert_eq!(read(r#"{ "level": "Hard" }"#).unwrap().levels, Level::Hard.into());
        // Une fois rangé, l'ancien plein écran ne revient plus écraser le nouveau.
        let text = serde_json::to_string(&Settings { display: Display::Window, ..s }).unwrap();
        assert_eq!(read(&text).unwrap().display, Display::Window);
    }

    #[test]
    fn the_computer_picks_the_language_until_someone_does() {
        let usual = Lang::of_system();
        for text in ["{}", r#"{ "language": null }"#, r#"{ "language": "Klingon" }"#] {
            assert_eq!((read(text).unwrap().language, read(text).unwrap().lang), (None, usual), "{text}");
        }
        let mut s = read(r#"{ "language": "Es" }"#).unwrap();
        assert_eq!((s.language, s.lang), (Some(Lang::Es), Lang::Es));
        s.speak(None);
        assert_eq!(read(&serde_json::to_string(&s).unwrap()).unwrap(), Settings::default());
    }

    #[test]
    fn one_bad_value_costs_only_itself() {
        for bad in [r#""volume": 70000"#, r#""bars": "Jamais""#, r#""keys": { "Attack": 3 }"#, r#""details": 7"#] {
            let s = read(&format!(r#"{{ "name": "Lila", {bad}, "music": 30, "inconnu": 1 }}"#)).unwrap();
            assert_eq!((s.name.as_str(), s.music, s.volume, s.bars), ("Lila", 30, 80, Bars::Hurt), "{bad}");
        }
        let s = read(r#"{ "music": 900, "scale": 93, "size": "Small", "players": 4, "pop": 7, "details": { "render": 3 } }"#);
        let s = s.unwrap();
        assert_eq!((s.music, s.scale, s.pop, s.details.render), (100, 100, 150, 100));
        assert!(read("{ \"name\": \"Li").is_none() && read("").is_none());
    }

    #[test]
    fn a_changed_detail_is_no_longer_a_preset() {
        for (k, preset) in Details::PRESETS.into_iter().enumerate() {
            assert_eq!(preset.quality(), Some(k));
            assert!(RENDERS.contains(&preset.render));
            assert_eq!(Details { bloom: !preset.bloom, ..preset }.quality(), None);
        }
    }

    #[test]
    fn the_last_game_comes_back() {
        let rules = Rules {
            levels: Levels([Level::Hard, Level::Easy, Level::Normal]),
            wealth: Wealth::Low,
            pop: 50,
            fast: true,
            fog: Fog::Charted,
            bots: 3,
            sides: Sides { bots: [Side::First, Side::Second, Side::Second], ..default() },
            cuts: [Twist::Winter, Twist::Guardian].into_iter().collect(),
        };
        let Rules { levels, sides, wealth, pop, fast, fog, cuts, .. } = rules;
        let (size, homes) = (MapSize::Large, Homes::Same);
        let s = Settings { size, players: 4, homes, levels, sides, wealth, pop, fast, fog, cuts, ..default() };
        let again = read(&serde_json::to_string(&s).unwrap()).unwrap();
        let setup = again.setup("ILE".into());
        assert_eq!((setup.size, setup.players, setup.homes, setup.rules), (MapSize::Large, 4, Homes::Same, rules));
        assert!(setup.valid());
        // Une petite île n'a que deux places, mais on n'oublie pas que l'on en voulait quatre.
        assert_eq!(Settings { size: MapSize::Small, ..again }.setup("ILE".into()).players, 2);
    }
}
