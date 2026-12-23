//! Les raccourcis : ce que l'on peut faire au clavier, et la touche qui le fait. Tout le jeu passe par ici, jamais par
//! une touche écrite en dur.

use bevy::ecs::system::SystemParam;
use bevy::input::keyboard::Key;
use bevy::prelude::*;

/// Ceux des jeux de stratégie, là où la main les attend.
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
    pub const ALL: [Self; 27] = [
        Self::Attack,
        Self::Move,
        Self::Stop,
        Self::Hold,
        Self::Patrol,
        Self::Build,
        Self::Repair,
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
            Self::Pause => Place(KeyCode::Pause),
            Self::Faster => Letter('+'),
            Self::Slower => Letter('-'),
            Self::Map => Letter('n'),
            Self::Fullscreen => Place(KeyCode::F11),
        }
    }
}

#[derive(Resource)]
pub struct Keymap(Vec<Bind>);

impl Default for Keymap {
    fn default() -> Self {
        Self(Action::ALL.map(Action::usual).to_vec())
    }
}

impl Keymap {
    pub fn get(&self, action: Action) -> Bind {
        self.0[action as usize]
    }
}

/// Ce que les systèmes du jeu consultent.
#[derive(SystemParam)]
pub struct Keys<'w> {
    map: Res<'w, Keymap>,
    pub places: Res<'w, ButtonInput<KeyCode>>,
    pub letters: Res<'w, ButtonInput<Key>>,
}

impl Keys<'_> {
    /// Cette lettre, quelle que soit la disposition du clavier.
    pub fn letter(&self, c: char) -> bool {
        let is = |c: String| self.letters.just_pressed(Key::Character(c.into()));
        is(c.to_lowercase().to_string()) || is(c.to_uppercase().to_string())
    }

    pub fn just(&self, action: Action) -> bool {
        match self.map.get(action) {
            Bind::Letter(c) => self.letter(c),
            Bind::Place(k) => self.places.just_pressed(k),
        }
    }

    pub fn held(&self, action: Action) -> bool {
        match self.map.get(action) {
            Bind::Letter(c) => [c.to_lowercase().to_string(), c.to_uppercase().to_string()]
                .into_iter()
                .any(|c| self.letters.pressed(Key::Character(c.into()))),
            Bind::Place(k) => self.places.pressed(k),
        }
    }

    pub fn shift(&self) -> bool {
        self.places.any_pressed([KeyCode::ShiftLeft, KeyCode::ShiftRight])
    }

    pub fn ctrl(&self) -> bool {
        self.places.any_pressed([KeyCode::ControlLeft, KeyCode::ControlRight])
    }
}

pub struct KeysPlugin;

impl Plugin for KeysPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Keymap>();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn actions_are_in_order_and_do_not_share_a_key() {
        for (k, action) in Action::ALL.into_iter().enumerate() {
            assert_eq!(action as usize, k);
            assert!(Action::ALL[..k].iter().all(|other| other.usual() != action.usual()), "{action:?}");
        }
    }
}
