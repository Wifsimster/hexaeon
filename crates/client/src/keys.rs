//! Les raccourcis : ce que l'on peut faire au clavier, et la touche qui le fait. Tout le jeu passe par ici, jamais par
//! une touche écrite en dur.

use std::collections::BTreeMap;

use bevy::ecs::system::SystemParam;
use bevy::input::keyboard::{Key, KeyboardInput};
use bevy::prelude::*;

use crate::settings::Settings;
use crate::text::{Lang, T};

/// Ceux des jeux de stratégie, là où la main les attend. Leur nom sert à les retrouver dans les réglages : ne pas en
/// changer un.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Action {
    // Les unités.
    Attack,
    Move,
    Stop,
    Hold,
    Patrol,
    Build,
    Repair,
    Rally,
    Cancel,
    // Choisir.
    Everyone,
    Army,
    IdleWorker,
    IdleWorkers,
    NextKind,
    // Aller voir.
    Home,
    LastAlert,
    CameraLeft,
    CameraRight,
    CameraUp,
    CameraDown,
    Follow,
    // Bâtir.
    Turn,
    // La partie.
    Menu,
    Save,
    Pause,
    Faster,
    Slower,
    Map,
    Fullscreen,
}

/// Une touche : la lettre écrite dessus, pour que les raccourcis suivent AZERTY comme QWERTY, ou sa place.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Bind {
    Letter(char),
    Place(KeyCode),
}

impl Action {
    pub const ALL: [Self; 29] = [
        Self::Attack,
        Self::Move,
        Self::Stop,
        Self::Hold,
        Self::Patrol,
        Self::Build,
        Self::Repair,
        Self::Rally,
        Self::Cancel,
        Self::Everyone,
        Self::Army,
        Self::IdleWorker,
        Self::IdleWorkers,
        Self::NextKind,
        Self::Home,
        Self::LastAlert,
        Self::CameraLeft,
        Self::CameraRight,
        Self::CameraUp,
        Self::CameraDown,
        Self::Follow,
        Self::Turn,
        Self::Menu,
        Self::Save,
        Self::Pause,
        Self::Faster,
        Self::Slower,
        Self::Map,
        Self::Fullscreen,
    ];

    pub fn usual(self) -> Bind {
        use Bind::{Letter, Place};
        match self {
            Self::Attack => Letter('a'),
            Self::Move => Letter('m'),
            Self::Stop => Letter('s'),
            Self::Hold => Letter('h'),
            Self::Patrol => Letter('p'),
            Self::Build => Letter('b'),
            Self::Repair => Letter('r'),
            Self::Rally => Letter('y'),
            Self::Cancel => Place(KeyCode::Delete),
            Self::Everyone => Place(KeyCode::F4),
            Self::Army => Place(KeyCode::F2),
            Self::IdleWorker => Place(KeyCode::F1),
            Self::IdleWorkers => Place(KeyCode::F3),
            Self::NextKind => Place(KeyCode::Tab),
            Self::Home => Place(KeyCode::Backspace),
            Self::LastAlert => Place(KeyCode::Space),
            Self::CameraLeft => Place(KeyCode::ArrowLeft),
            Self::CameraRight => Place(KeyCode::ArrowRight),
            Self::CameraUp => Place(KeyCode::ArrowUp),
            Self::CameraDown => Place(KeyCode::ArrowDown),
            Self::Follow => Letter('f'),
            Self::Turn => Letter('t'),
            Self::Menu => Place(KeyCode::F10),
            Self::Save => Place(KeyCode::F5),
            Self::Pause => Place(KeyCode::Pause),
            Self::Faster => Letter('+'),
            Self::Slower => Letter('-'),
            Self::Map => Letter('n'),
            Self::Fullscreen => Place(KeyCode::F11),
        }
    }

    /// Sa catégorie dans la page des réglages, puis son nom.
    pub fn about(self) -> (T, T) {
        match self {
            Self::Attack => (T::KeysUnits, T::DoAttack),
            Self::Move => (T::KeysUnits, T::Move),
            Self::Stop => (T::KeysUnits, T::Stop),
            Self::Hold => (T::KeysUnits, T::DoHold),
            Self::Patrol => (T::KeysUnits, T::DoPatrol),
            Self::Build => (T::KeysUnits, T::DoBuild),
            Self::Repair => (T::KeysUnits, T::DoRepair),
            Self::Rally => (T::KeysUnits, T::DoRally),
            Self::Cancel => (T::KeysUnits, T::DoCancel),
            Self::Turn => (T::KeysUnits, T::DoTurn),
            Self::Everyone => (T::KeysPick, T::DoEveryone),
            Self::Army => (T::KeysPick, T::DoArmy),
            Self::IdleWorker => (T::KeysPick, T::DoIdle),
            Self::IdleWorkers => (T::KeysPick, T::DoIdles),
            Self::NextKind => (T::KeysPick, T::DoNextKind),
            Self::Home => (T::KeysCamera, T::DoHome),
            Self::LastAlert => (T::KeysCamera, T::DoAlert),
            Self::CameraLeft => (T::KeysCamera, T::DoLeft),
            Self::CameraRight => (T::KeysCamera, T::DoRight),
            Self::CameraUp => (T::KeysCamera, T::DoUp),
            Self::CameraDown => (T::KeysCamera, T::DoDown),
            Self::Follow => (T::KeysCamera, T::DoFollow),
            Self::Menu => (T::KeysGame, T::DoMenu),
            Self::Save => (T::KeysGame, T::SaveGame),
            Self::Pause => (T::KeysGame, T::Pause),
            Self::Faster => (T::KeysGame, T::DoFaster),
            Self::Slower => (T::KeysGame, T::DoSlower),
            Self::Map => (T::KeysGame, T::DoMap),
            Self::Fullscreen => (T::KeysGame, T::FullScreen),
        }
    }

    fn key(self) -> String {
        format!("{self:?}")
    }
}

/// Les touches sans lettre que l'on peut choisir, et leur nom quand ce n'est pas celui d'un signe.
const PLACES: [(KeyCode, Result<&str, T>); 43] = {
    use KeyCode::*;
    [
        (F1, Ok("F1")),
        (F2, Ok("F2")),
        (F3, Ok("F3")),
        (F4, Ok("F4")),
        (F5, Ok("F5")),
        (F6, Ok("F6")),
        (F7, Ok("F7")),
        (F8, Ok("F8")),
        (F9, Ok("F9")),
        (F10, Ok("F10")),
        (F11, Ok("F11")),
        (F12, Ok("F12")),
        (ArrowLeft, Ok("←")),
        (ArrowRight, Ok("→")),
        (ArrowUp, Ok("↑")),
        (ArrowDown, Ok("↓")),
        (Numpad0, Ok("Num 0")),
        (Numpad1, Ok("Num 1")),
        (Numpad2, Ok("Num 2")),
        (Numpad3, Ok("Num 3")),
        (Numpad4, Ok("Num 4")),
        (Numpad5, Ok("Num 5")),
        (Numpad6, Ok("Num 6")),
        (Numpad7, Ok("Num 7")),
        (Numpad8, Ok("Num 8")),
        (Numpad9, Ok("Num 9")),
        (NumpadDecimal, Ok("Num .")),
        (NumpadEnter, Err(T::KeyNumEnter)),
        (Space, Err(T::KeySpace)),
        (Tab, Err(T::KeyTab)),
        (Enter, Err(T::KeyEnter)),
        (Backspace, Err(T::KeyBack)),
        (Delete, Err(T::KeyDelete)),
        (Insert, Err(T::KeyInsert)),
        (Home, Err(T::KeyHome)),
        (End, Err(T::KeyEnd)),
        (PageUp, Err(T::KeyPageUp)),
        (PageDown, Err(T::KeyPageDown)),
        (Pause, Err(T::KeyPause)),
        (ScrollLock, Err(T::KeyScroll)),
        (ContextMenu, Err(T::KeyMenu)),
        // Celles qui posent un accent n'écrivent rien toutes seules.
        (BracketLeft, Ok("^ ¨")),
        (Quote, Ok("´ ¨")),
    ]
};

/// Les chiffres de la rangée du haut appellent les groupes.
pub const DIGITS: [KeyCode; 10] = [
    KeyCode::Digit0,
    KeyCode::Digit1,
    KeyCode::Digit2,
    KeyCode::Digit3,
    KeyCode::Digit4,
    KeyCode::Digit5,
    KeyCode::Digit6,
    KeyCode::Digit7,
    KeyCode::Digit8,
    KeyCode::Digit9,
];

impl Bind {
    /// La touche que l'on vient d'enfoncer. `Ok(None)` : une touche qui ne fait que modifier les autres, on attend la
    /// suite. `Err` : elle est réservée.
    pub fn pressed(input: &KeyboardInput) -> Result<Option<Self>, T> {
        let place = PLACES.iter().any(|(k, _)| *k == input.key_code).then_some(Self::Place(input.key_code));
        match &input.logical_key {
            _ if DIGITS.contains(&input.key_code) => Err(T::KeyIsGroup),
            Key::Shift | Key::Control | Key::Alt | Key::AltGraph | Key::Super => Ok(None),
            Key::Character(c) => {
                let mut all = c.chars().flat_map(char::to_lowercase);
                match (all.next(), all.next()) {
                    // Le pavé numérique écrit des chiffres : c'est sa place qui compte.
                    (Some(c), None) if !c.is_ascii_digit() && !c.is_control() && c != ' ' => Ok(Some(Self::Letter(c))),
                    _ => place.map(Some).ok_or(T::KeyIsTaken),
                }
            }
            _ => place.map(Some).ok_or(T::KeyIsTaken),
        }
    }

    pub fn label(self, lang: Lang) -> String {
        match self {
            Self::Letter(c) => c.to_uppercase().to_string(),
            Self::Place(k) => match PLACES.iter().find(|(p, _)| *p == k) {
                Some((_, Ok(sign))) => (*sign).into(),
                Some((_, Err(name))) => lang.get(*name).into(),
                None => format!("{k:?}"),
            },
        }
    }

    fn write(self) -> String {
        match self {
            Self::Letter(c) => c.into(),
            Self::Place(k) => format!("{k:?}"),
        }
    }

    fn read(text: &str) -> Option<Self> {
        let mut all = text.chars();
        match (all.next(), all.next()) {
            (Some(c), None) => Some(Self::Letter(c)),
            _ => PLACES.iter().find(|(k, _)| format!("{k:?}") == text).map(|(k, _)| Self::Place(*k)),
        }
    }
}

/// La touche de chaque action ; aucune quand une autre l'a prise.
#[derive(Resource, Clone, PartialEq, Debug)]
pub struct Keymap(Vec<Option<Bind>>);

impl Default for Keymap {
    fn default() -> Self {
        Self(Action::ALL.map(|a| Some(a.usual())).to_vec())
    }
}

impl Keymap {
    pub fn get(&self, action: Action) -> Option<Bind> {
        self.0[action as usize]
    }

    /// Ce qui est écrit sur la touche de cette action.
    pub fn label(&self, action: Action, lang: Lang) -> String {
        self.get(action).map_or("—".into(), |b| b.label(lang))
    }

    /// Donne cette touche à cette action. Celle qui l'avait reçoit l'ancienne en échange : la voici.
    pub fn assign(&mut self, action: Action, bind: Bind) -> Option<Action> {
        let other = Action::ALL.into_iter().find(|a| *a != action && self.get(*a) == Some(bind));
        let old = self.0[action as usize].replace(bind);
        if let Some(other) = other {
            self.0[other as usize] = old;
        }
        other
    }

    /// Seules les touches changées sont retenues, par nom : une action ajoutée plus tard ne dérange pas les autres.
    pub fn read(saved: &BTreeMap<String, String>) -> Self {
        let own = |a: Action| saved.get(&a.key()).map(|text| Bind::read(text));
        let mut all: Vec<Option<Bind>> = vec![None; Action::ALL.len()];
        // Celles que la personne a choisies d'abord ; celles d'origine prennent ce qui reste.
        for (chosen, action) in [true, false].into_iter().flat_map(|c| Action::ALL.map(|a| (c, a))) {
            let bind = match own(action) {
                Some(bind) if chosen => bind,
                None if !chosen => Some(action.usual()),
                _ => continue,
            };
            if bind.is_some() && !all.contains(&bind) {
                all[action as usize] = bind;
            }
        }
        Self(all)
    }

    /// Ce qui diffère des touches d'origine. Les noms inconnus, d'une version plus récente, sont gardés tels quels.
    pub fn save(&self, saved: &mut BTreeMap<String, String>) {
        for action in Action::ALL {
            match self.get(action) {
                Some(bind) if bind == action.usual() => saved.remove(&action.key()),
                bind => saved.insert(action.key(), bind.map_or(String::new(), Bind::write)),
            };
        }
    }
}

/// Ce que les systèmes du jeu consultent.
#[derive(SystemParam)]
pub struct Keys<'w> {
    pub map: Res<'w, Keymap>,
    pub places: Res<'w, ButtonInput<KeyCode>>,
    pub letters: Res<'w, ButtonInput<Key>>,
}

impl Keys<'_> {
    /// Cette lettre, quelle que soit la disposition du clavier.
    pub fn letter(&self, c: char) -> bool {
        // Sur un clavier AZERTY, la touche du groupe 6 écrit aussi un tiret : elle reste au groupe.
        if !c.is_alphanumeric() && self.places.any_just_pressed(DIGITS) {
            return false;
        }
        let is = |c: String| self.letters.just_pressed(Key::Character(c.into()));
        is(c.to_lowercase().to_string()) || is(c.to_uppercase().to_string())
    }

    pub fn just(&self, action: Action) -> bool {
        match self.map.get(action) {
            Some(Bind::Letter(c)) => self.letter(c),
            Some(Bind::Place(k)) => self.places.just_pressed(k),
            None => false,
        }
    }

    pub fn held(&self, action: Action) -> bool {
        match self.map.get(action) {
            Some(Bind::Letter(c)) => [c.to_lowercase().to_string(), c.to_uppercase().to_string()]
                .into_iter()
                .any(|c| self.letters.pressed(Key::Character(c.into()))),
            Some(Bind::Place(k)) => self.places.pressed(k),
            None => false,
        }
    }

    // La sélection et les ordres s'en serviront.
    #[allow(dead_code)]
    pub fn shift(&self) -> bool {
        self.places.any_pressed([KeyCode::ShiftLeft, KeyCode::ShiftRight])
    }

    pub fn ctrl(&self) -> bool {
        self.places.any_pressed([KeyCode::ControlLeft, KeyCode::ControlRight])
    }
}

/// Les réglages ont changé : les touches aussi, peut-être.
fn follow(settings: Res<Settings>, mut map: ResMut<Keymap>) {
    if settings.is_changed() {
        map.set_if_neq(Keymap::read(&settings.keys));
    }
}

pub struct KeysPlugin;

impl Plugin for KeysPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Keymap>().add_systems(First, follow);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use bevy::input::ButtonState;

    fn input(key_code: KeyCode, logical_key: Key) -> KeyboardInput {
        let state = ButtonState::Pressed;
        KeyboardInput { key_code, logical_key, state, text: None, repeat: false, window: Entity::PLACEHOLDER }
    }

    fn unique(map: &Keymap) -> bool {
        let all: Vec<Bind> = map.0.iter().flatten().copied().collect();
        all.iter().enumerate().all(|(k, b)| !all[..k].contains(b))
    }

    #[test]
    fn actions_are_in_order_and_do_not_share_a_key() {
        for (k, action) in Action::ALL.into_iter().enumerate() {
            assert_eq!(action as usize, k);
        }
        assert!(unique(&Keymap::default()));
    }

    #[test]
    fn every_key_can_be_written_and_read_back() {
        let places = PLACES.map(|(k, _)| Bind::Place(k));
        for bind in places.into_iter().chain("aé+-²*".chars().map(Bind::Letter)) {
            assert_eq!(Bind::read(&bind.write()), Some(bind));
            assert!(Lang::ALL.iter().all(|l| !bind.label(*l).is_empty()));
        }
        assert!(Action::ALL.iter().all(|a| Bind::read(&a.usual().write()) == Some(a.usual())), "{:?}", Action::ALL);
        assert_eq!(Bind::read("Danse"), None);
    }

    #[test]
    fn a_taken_key_is_swapped() {
        let mut map = Keymap::default();
        assert_eq!(map.assign(Action::Build, Bind::Letter('w')), None);
        assert_eq!(map.assign(Action::Build, Bind::Letter('p')), Some(Action::Patrol));
        assert_eq!((map.get(Action::Build), map.get(Action::Patrol)), (Some(Bind::Letter('p')), Some(Bind::Letter('w'))));
        assert!(unique(&map));
        // La sienne, encore : rien ne bouge.
        assert_eq!(map.assign(Action::Build, Bind::Letter('p')), None);

        let mut saved = BTreeMap::new();
        map.save(&mut saved);
        assert_eq!((saved.len(), Keymap::read(&saved)), (2, map));
        Keymap::default().save(&mut saved);
        assert!(saved.is_empty());
    }

    #[test]
    fn own_keys_survive_a_new_action() {
        // Réparer n'existait pas quand cette personne a mis Bâtir sur R ; Voler n'existe pas encore pour nous.
        let saved = [("Build", "r"), ("Fly", "v"), ("Stop", "")].map(|(a, b)| (a.to_string(), b.to_string()));
        let mut saved = BTreeMap::from(saved);
        let mut map = Keymap::read(&saved);
        assert_eq!((map.get(Action::Build), map.get(Action::Repair)), (Some(Bind::Letter('r')), None));
        assert_eq!((map.get(Action::Stop), map.get(Action::Attack)), (None, Some(Bind::Letter('a'))));
        assert!(unique(&map));
        map.assign(Action::Repair, Bind::Letter('b'));
        map.save(&mut saved);
        assert_eq!((saved["Fly"].as_str(), saved["Repair"].as_str(), saved.len()), ("v", "b", 4));
        // Deux fois la même touche, écrite à la main : une seule la garde.
        let twice = [("Move", "x"), ("Hold", "x")].map(|(a, b)| (a.to_string(), b.to_string()));
        assert!(unique(&Keymap::read(&BTreeMap::from(twice))));
    }

    #[test]
    fn some_keys_are_kept_aside() {
        let letter = |k, c: &str| Bind::pressed(&input(k, Key::Character(c.into())));
        assert_eq!(letter(KeyCode::KeyQ, "A"), Ok(Some(Bind::Letter('a'))));
        assert_eq!(letter(KeyCode::Digit6, "-"), Err(T::KeyIsGroup));
        assert_eq!(letter(KeyCode::NumpadSubtract, "-"), Ok(Some(Bind::Letter('-'))));
        assert_eq!(letter(KeyCode::Numpad7, "7"), Ok(Some(Bind::Place(KeyCode::Numpad7))));
        assert_eq!(Bind::pressed(&input(KeyCode::ShiftLeft, Key::Shift)), Ok(None));
        assert_eq!(Bind::pressed(&input(KeyCode::Space, Key::Space)), Ok(Some(Bind::Place(KeyCode::Space))));
        assert_eq!(Bind::pressed(&input(KeyCode::MediaStop, Key::MediaStop)), Err(T::KeyIsTaken));
    }
}
