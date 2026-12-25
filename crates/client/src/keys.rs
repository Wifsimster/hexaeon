//! Les raccourcis : ce que l'on peut faire au clavier, et la touche qui le fait. Tout le jeu passe par ici, jamais par
//! une touche écrite en dur.

use std::collections::BTreeMap;

use bevy::ecs::system::SystemParam;
use bevy::input::keyboard::{Key, KeyboardInput};
use bevy::input::{ButtonState, InputSystems};
use bevy::platform::collections::HashMap;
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
    Explore,
    Hunt,
    Build,
    Repair,
    Rally,
    /// Changer d'époque, ou transformer.
    Rise,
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
    /// Montrer un endroit à ses alliés.
    Call,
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

/// Ce qui est écrit sous la main gauche. Les quatre touches de la caméra et celle de l'attaque gardent leur place d'un
/// clavier à l'autre ; ce qui est écrit dessus change.
#[derive(Resource, Clone, Copy, PartialEq, Eq, Debug)]
pub enum Layout {
    Qwerty,
    Azerty,
}

impl Layout {
    /// Ce que Windows annonce au démarrage. La première lettre tapée corrige.
    #[cfg(windows)]
    pub fn of_system() -> Self {
        let first = windows_registry::CURRENT_USER.open(r"Keyboard Layout\Preload").and_then(|k| k.get_string("1"));
        first.map_or(Self::Qwerty, |code| Self::named(&code))
    }

    #[cfg(not(windows))]
    pub fn of_system() -> Self {
        Self::Qwerty
    }

    /// D'après le numéro que Windows donne à une disposition : la langue est à la fin.
    #[cfg(any(windows, test))]
    fn named(code: &str) -> Self {
        let french = ["040c", "080c", "0813"].iter().any(|language| code.to_lowercase().ends_with(language));
        if french { Self::Azerty } else { Self::Qwerty }
    }

    /// D'après la lettre que cette touche vient d'écrire. Les autres touches sont les mêmes partout.
    fn told(place: KeyCode, letter: char) -> Option<Self> {
        match (place, letter) {
            (KeyCode::KeyQ, 'a') | (KeyCode::KeyA, 'q') | (KeyCode::KeyW, 'z') | (KeyCode::KeyZ, 'w') => Some(Self::Azerty),
            (KeyCode::KeyQ, 'q') | (KeyCode::KeyA, 'a') | (KeyCode::KeyW, 'w') | (KeyCode::KeyZ, 'z') => Some(Self::Qwerty),
            _ => None,
        }
    }

    /// Les touches de la caméra, telles qu'on les nomme : haut, gauche, bas, droite.
    pub fn camera(self) -> [char; 4] {
        match self {
            Self::Qwerty => ['w', 'a', 's', 'd'],
            Self::Azerty => ['z', 'q', 's', 'd'],
        }
    }
}

impl Action {
    pub const ALL: [Self; 33] = [
        Self::Attack,
        Self::Move,
        Self::Stop,
        Self::Hold,
        Self::Patrol,
        Self::Explore,
        Self::Hunt,
        Self::Build,
        Self::Repair,
        Self::Rally,
        Self::Rise,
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
        Self::Call,
        Self::Turn,
        Self::Menu,
        Self::Save,
        Self::Pause,
        Self::Faster,
        Self::Slower,
        Self::Map,
        Self::Fullscreen,
    ];

    fn usual(self, layout: Layout) -> Bind {
        use Bind::{Letter, Place};
        let [up, left, down, right] = layout.camera();
        match self {
            // Sur AZERTY le A est au-dessus de la caméra ; sur QWERTY il en fait partie, et c'est le Q qui est là.
            Self::Attack => Letter(if layout == Layout::Azerty { 'a' } else { 'q' }),
            Self::Move => Letter('m'),
            Self::Stop => Letter('x'),
            Self::Hold => Letter('h'),
            Self::Patrol => Letter('p'),
            Self::Explore => Letter('e'),
            Self::Hunt => Letter('c'),
            Self::Build => Letter('b'),
            Self::Repair => Letter('r'),
            Self::Rally => Letter('y'),
            Self::Rise => Letter('u'),
            Self::Cancel => Place(KeyCode::Delete),
            Self::Everyone => Place(KeyCode::F4),
            Self::Army => Place(KeyCode::F2),
            Self::IdleWorker => Place(KeyCode::F1),
            Self::IdleWorkers => Place(KeyCode::F3),
            Self::NextKind => Place(KeyCode::Tab),
            Self::Home => Place(KeyCode::Backspace),
            Self::LastAlert => Place(KeyCode::Space),
            Self::CameraLeft => Letter(left),
            Self::CameraRight => Letter(right),
            Self::CameraUp => Letter(up),
            Self::CameraDown => Letter(down),
            Self::Follow => Letter('f'),
            Self::Call => Letter('g'),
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
            Self::Explore => (T::KeysUnits, T::Explore),
            Self::Hunt => (T::KeysUnits, T::Hunt),
            Self::Build => (T::KeysUnits, T::DoBuild),
            Self::Repair => (T::KeysUnits, T::DoRepair),
            Self::Rally => (T::KeysUnits, T::DoRally),
            Self::Rise => (T::KeysUnits, T::DoRise),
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
            Self::Call => (T::KeysGame, T::DoCall),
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
pub struct Keymap {
    layout: Layout,
    all: Vec<Option<Bind>>,
}

impl Keymap {
    /// Celles d'origine, sur ce clavier.
    pub fn new(layout: Layout) -> Self {
        Self { layout, all: Action::ALL.map(|a| Some(a.usual(layout))).to_vec() }
    }

    pub fn get(&self, action: Action) -> Option<Bind> {
        self.all[action as usize]
    }

    /// Celle d'origine.
    pub fn usual(&self, action: Action) -> Bind {
        action.usual(self.layout)
    }

    /// Ce qui est écrit sur la touche de cette action.
    pub fn label(&self, action: Action, lang: Lang) -> String {
        self.get(action).map_or("—".into(), |b| b.label(lang))
    }

    /// Donne cette touche à cette action. Celle qui l'avait reçoit l'ancienne en échange : la voici.
    pub fn assign(&mut self, action: Action, bind: Bind) -> Option<Action> {
        let other = Action::ALL.into_iter().find(|a| *a != action && self.get(*a) == Some(bind));
        let old = self.all[action as usize].replace(bind);
        if let Some(other) = other {
            self.all[other as usize] = old;
        }
        other
    }

    /// Seules les touches changées sont retenues, par nom : une action ajoutée plus tard ne dérange pas les autres.
    pub fn read(saved: &BTreeMap<String, String>, layout: Layout) -> Self {
        let own = |a: Action| saved.get(&a.key()).map(|text| Bind::read(text));
        let mut all: Vec<Option<Bind>> = vec![None; Action::ALL.len()];
        // Celles que la personne a choisies d'abord ; celles d'origine prennent ce qui reste.
        for (chosen, action) in [true, false].into_iter().flat_map(|c| Action::ALL.map(|a| (c, a))) {
            let bind = match own(action) {
                Some(bind) if chosen => bind,
                None if !chosen => Some(action.usual(layout)),
                _ => continue,
            };
            if bind.is_some() && !all.contains(&bind) {
                all[action as usize] = bind;
            }
        }
        Self { layout, all }
    }

    /// Ce qui diffère des touches d'origine. Les noms inconnus, d'une version plus récente, sont gardés tels quels.
    pub fn save(&self, saved: &mut BTreeMap<String, String>) {
        for action in Action::ALL {
            match self.get(action) {
                Some(bind) if bind == self.usual(action) => saved.remove(&action.key()),
                bind => saved.insert(action.key(), bind.map_or(String::new(), Bind::write)),
            };
        }
    }
}

/// La dernière lettre que chaque touche a écrite. Une touche peut changer de lettre entre le moment où on l'enfonce et
/// celui où on la lâche, quand Maj ou la disposition changent : c'est elle que l'on suit, pas sa lettre.
#[derive(Resource, Default)]
pub struct Written(HashMap<KeyCode, char>);

/// Ce que les systèmes du jeu consultent.
#[derive(SystemParam)]
pub struct Keys<'w> {
    written: Res<'w, Written>,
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
            Some(Bind::Letter(c)) => self.places.get_pressed().any(|k| self.written.0.get(k) == Some(&c)),
            Some(Bind::Place(k)) => self.places.pressed(k),
            None => false,
        }
    }

    /// Vers où l'on pousse la caméra. Les flèches y servent toujours, sauf celle que l'on a donnée à autre chose.
    pub fn way(&self) -> Vec2 {
        let on = |action, arrow| {
            let free = !self.map.all.contains(&Some(Bind::Place(arrow)));
            f32::from(u8::from(self.held(action) || free && self.places.pressed(arrow)))
        };
        let x = on(Action::CameraRight, KeyCode::ArrowRight) - on(Action::CameraLeft, KeyCode::ArrowLeft);
        let y = on(Action::CameraDown, KeyCode::ArrowDown) - on(Action::CameraUp, KeyCode::ArrowUp);
        vec2(x, y).clamp_length_max(1.0)
    }

    pub fn shift(&self) -> bool {
        self.places.any_pressed([KeyCode::ShiftLeft, KeyCode::ShiftRight])
    }

    pub fn ctrl(&self) -> bool {
        self.places.any_pressed([KeyCode::ControlLeft, KeyCode::ControlRight])
    }
}

/// Ce que l'on tape dit sur quel clavier on joue, et il peut changer en cours de partie.
fn learn(mut typed: MessageReader<KeyboardInput>, mut written: ResMut<Written>, mut layout: ResMut<Layout>) {
    for input in typed.read().filter(|k| k.state == ButtonState::Pressed) {
        let Key::Character(text) = &input.logical_key else { continue };
        let Some(letter) = text.chars().flat_map(char::to_lowercase).next() else { continue };
        written.0.insert(input.key_code, letter);
        if let Some(told) = Layout::told(input.key_code, letter) {
            layout.set_if_neq(told);
        }
    }
}

/// Les réglages ou le clavier ont changé : les touches aussi, peut-être.
fn follow(settings: Res<Settings>, layout: Res<Layout>, mut map: ResMut<Keymap>) {
    if settings.is_changed() || layout.is_changed() {
        map.set_if_neq(Keymap::read(&settings.keys, *layout));
    }
}

pub struct KeysPlugin;

impl Plugin for KeysPlugin {
    fn build(&self, app: &mut App) {
        let layout = Layout::of_system();
        app.insert_resource(Keymap::new(layout))
            .insert_resource(layout)
            .init_resource::<Written>()
            .add_systems(PreUpdate, (learn, follow).chain().after(InputSystems));
    }
}

#[cfg(test)]
mod tests {
    use bevy::input::keyboard::KeyboardFocusLost;

    use super::*;

    const BOTH: [Layout; 2] = [Layout::Qwerty, Layout::Azerty];

    fn input(key_code: KeyCode, logical_key: Key) -> KeyboardInput {
        let state = ButtonState::Pressed;
        KeyboardInput { key_code, logical_key, state, text: None, repeat: false, window: Entity::PLACEHOLDER }
    }

    fn unique(map: &Keymap) -> bool {
        let all: Vec<Bind> = map.all.iter().flatten().copied().collect();
        all.iter().enumerate().all(|(k, b)| !all[..k].contains(b))
    }

    #[test]
    fn actions_are_in_order_and_do_not_share_a_key() {
        for (k, action) in Action::ALL.into_iter().enumerate() {
            assert_eq!(action as usize, k);
        }
        assert!(BOTH.iter().all(|l| unique(&Keymap::new(*l))));
    }

    #[test]
    fn the_camera_stays_under_the_left_hand() {
        let camera = [Action::CameraUp, Action::CameraLeft, Action::CameraDown, Action::CameraRight, Action::Attack];
        let read = |l| camera.map(|a| Keymap::new(l).label(a, Lang::Fr)).concat();
        assert_eq!(BOTH.map(read), ["WASDQ", "ZQSDA"]);
        // Windows annonce la disposition, puis la première touche la confirme ou la corrige.
        assert_eq!(
            ["00000409", "0000040C", "0001080c", "", "0000040a"].map(Layout::named).map(|l| l == Layout::Azerty),
            [false, true, true, false, false]
        );
        assert_eq!(Layout::told(KeyCode::KeyQ, 'a'), Some(Layout::Azerty));
        assert_eq!(Layout::told(KeyCode::KeyA, 'a'), Some(Layout::Qwerty));
        assert_eq!(Layout::told(KeyCode::KeyD, 'd'), None);
        // La lettre d'un bâtiment ne pousse jamais la caméra.
        let letters: Vec<char> = sim::Make::ALL.iter().map(|m| crate::about::letter(*m).to_ascii_lowercase()).collect();
        assert!(BOTH.iter().flat_map(|l| l.camera()).all(|c| !letters.contains(&c)), "{letters:?}");
    }

    fn keyboard() -> App {
        let mut app = App::new();
        app.insert_resource(Settings::default()).add_message::<KeyboardInput>().add_message::<KeyboardFocusLost>();
        app.init_resource::<ButtonInput<KeyCode>>().init_resource::<ButtonInput<Key>>().init_resource::<Written>();
        app.insert_resource(Layout::Qwerty).insert_resource(Keymap::new(Layout::Qwerty));
        app.add_systems(PreUpdate, (bevy::input::keyboard::keyboard_input_system, learn, follow).chain());
        app
    }

    /// Enfonce ou lâche une touche, et dit vers où part la caméra.
    fn way(app: &mut App, key_code: KeyCode, logical_key: Key, state: ButtonState) -> Vec2 {
        app.world_mut().write_message(KeyboardInput { state, ..input(key_code, logical_key) });
        app.update();
        app.world_mut().run_system_cached(|keys: Keys| keys.way()).unwrap()
    }

    #[test]
    fn letters_and_arrows_push_the_camera() {
        use ButtonState::{Pressed, Released};
        let (mut app, letter) = (keyboard(), |c: &str| Key::Character(c.into()));
        assert_eq!(way(&mut app, KeyCode::KeyA, letter("a"), Pressed), Vec2::NEG_X);
        // Maj change la lettre entre les deux : la touche est bien relâchée.
        assert_eq!(way(&mut app, KeyCode::KeyA, letter("A"), Released), Vec2::ZERO);
        assert_eq!(way(&mut app, KeyCode::ArrowUp, Key::ArrowUp, Pressed), Vec2::NEG_Y);
        assert_eq!(way(&mut app, KeyCode::ArrowUp, Key::ArrowUp, Released), Vec2::ZERO);
        // Sur un clavier français, la même touche écrit Q et pousse du même côté, dès la première fois.
        assert_eq!(way(&mut app, KeyCode::KeyA, letter("q"), Pressed), Vec2::NEG_X);
        assert_eq!(way(&mut app, KeyCode::KeyA, letter("q"), Released), Vec2::ZERO);
        // Une flèche donnée à autre chose ne sert plus à la caméra.
        app.world_mut().resource_mut::<Settings>().keys.insert("Stop".into(), "ArrowUp".into());
        assert_eq!(way(&mut app, KeyCode::ArrowUp, Key::ArrowUp, Pressed), Vec2::ZERO);
        assert_eq!(way(&mut app, KeyCode::ArrowDown, Key::ArrowDown, Pressed), Vec2::Y);
    }

    #[test]
    fn every_key_can_be_written_and_read_back() {
        let places = PLACES.map(|(k, _)| Bind::Place(k));
        for bind in places.into_iter().chain("aé+-²*".chars().map(Bind::Letter)) {
            assert_eq!(Bind::read(&bind.write()), Some(bind));
            assert!(Lang::ALL.iter().all(|l| !bind.label(*l).is_empty()));
        }
        for bind in BOTH.into_iter().flat_map(|l| Keymap::new(l).all).flatten() {
            assert_eq!(Bind::read(&bind.write()), Some(bind));
        }
        assert_eq!(Bind::read("Danse"), None);
    }

    #[test]
    fn a_taken_key_is_swapped() {
        let mut map = Keymap::new(Layout::Azerty);
        assert_eq!(map.assign(Action::Build, Bind::Letter('w')), None);
        assert_eq!(map.assign(Action::Build, Bind::Letter('p')), Some(Action::Patrol));
        assert_eq!((map.get(Action::Build), map.get(Action::Patrol)), (Some(Bind::Letter('p')), Some(Bind::Letter('w'))));
        assert!(unique(&map));
        // La sienne, encore : rien ne bouge.
        assert_eq!(map.assign(Action::Build, Bind::Letter('p')), None);

        let mut saved = BTreeMap::new();
        map.save(&mut saved);
        assert_eq!((saved.len(), Keymap::read(&saved, Layout::Azerty)), (2, map));
        Keymap::new(Layout::Qwerty).save(&mut saved);
        assert!(saved.is_empty());
    }

    #[test]
    fn own_keys_survive_a_new_action() {
        // Réparer n'existait pas quand cette personne a mis Bâtir sur R ; Voler n'existe pas encore pour nous.
        let saved = [("Build", "r"), ("Fly", "v"), ("Stop", "")].map(|(a, b)| (a.to_string(), b.to_string()));
        let mut saved = BTreeMap::from(saved);
        let mut map = Keymap::read(&saved, Layout::Azerty);
        assert_eq!((map.get(Action::Build), map.get(Action::Repair)), (Some(Bind::Letter('r')), None));
        assert_eq!((map.get(Action::Stop), map.get(Action::Attack)), (None, Some(Bind::Letter('a'))));
        assert!(unique(&map));
        map.assign(Action::Repair, Bind::Letter('b'));
        map.save(&mut saved);
        assert_eq!((saved["Fly"].as_str(), saved["Repair"].as_str(), saved.len()), ("v", "b", 4));
        // Deux fois la même touche, écrite à la main : une seule la garde.
        let twice = [("Move", "x"), ("Hold", "x")].map(|(a, b)| (a.to_string(), b.to_string()));
        assert!(unique(&Keymap::read(&BTreeMap::from(twice), Layout::Qwerty)));
        // Qui avait mis quelque chose sur une touche de la caméra la garde : les flèches restent.
        let own = BTreeMap::from([("Everyone".to_string(), "s".to_string())]);
        let map = Keymap::read(&own, Layout::Qwerty);
        assert_eq!((map.get(Action::Everyone), map.get(Action::CameraDown)), (Some(Bind::Letter('s')), None));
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
