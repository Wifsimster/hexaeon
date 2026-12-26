//! Ce qui relie les joueurs. L'un d'eux tient la table : il numérote les tours et y range les ordres, et chaque ordinateur
//! calcule ensuite la même partie de son côté. Il n'y a pas de serveur de jeu : le code suffit à trouver l'hôte.

mod code;
mod host;
mod link;
mod table;
pub mod update;
mod wire;

pub use iroh::EndpointAddr;
pub use link::{Link, News};
use serde::{Deserialize, Serialize};
use sim::{Command, MapSize, Order, Relic, Setup};

/// À augmenter dès que les messages changent.
pub const PROTOCOL: u32 = 31;
pub const NAME_MAX: usize = 16;
/// Ce que l'on dit au salon, en une fois.
pub const WORDS_MAX: usize = 120;
/// Un ordre à quatre cents unités tient largement dedans.
const MESSAGE_MAX: usize = 8 << 10;
/// Un tour où chacun donne tous ses ordres à tous ses gens, ou un morceau d'histoire.
const HISTORY_MAX: usize = 1 << 20;
/// Autant de places que sur la plus grande île.
pub const SEATS: usize = MapSize::Large.max_players() as usize;
/// Tous les combien de tours chacun envoie l'empreinte de sa partie.
pub const CHECK_EVERY: u32 = 20;
const CODE_LETTERS: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
pub const CODE_LEN: usize = 6;

/// Ce qu'il faut pour reprendre sa place après une coupure.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Ticket {
    pub code: String,
    pub secret: u64,
    /// Le premier tour qui manque.
    pub from: u32,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Entry {
    /// Ouvrir une partie, et en être l'hôte.
    Create(Setup),
    Join(String),
    Back(Ticket),
}

/// Qui l'on est, et le village d'autrefois que l'on apporte.
#[derive(Clone, PartialEq, Eq, Debug, Default)]
pub struct Who {
    pub name: String,
    pub relic: Option<Relic>,
}

/// Où l'on se cherche.
#[derive(Clone, Debug, Default)]
pub enum Reach {
    /// Par Internet et sur le réseau local.
    #[default]
    World,
    /// Sur cette machine, à cette adresse : pour les essais.
    Here(Option<Box<EndpointAddr>>),
}

/// Ce que les amis trouvent quand ils ont le code.
#[derive(Clone, PartialEq, Debug)]
pub enum Door {
    /// `world` : de partout, sinon seulement du réseau local.
    Open { world: bool, at: Box<EndpointAddr> },
    /// Pas de réseau du tout.
    Shut,
}

/// Toujours le premier message. Deux versions du jeu ne calculent pas la même partie : `version` doit être commune.
#[derive(Clone, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
struct Hello {
    protocol: u32,
    version: String,
    pass: [u8; 16],
    name: String,
    relic: Option<Relic>,
    /// Il revient : son billet, et le premier tour qui lui manque.
    back: Option<(u64, u32)>,
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum ToHost {
    Setup(Setup),
    /// Un mot à toute la tablée.
    Say(String),
    Start,
    Command(Command),
    Check {
        turn: u32,
        hash: u32,
    },
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Seat {
    pub name: String,
    pub online: bool,
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Room {
    pub code: String,
    /// La place de celui qui reçoit ce message. La première est celle de l'hôte.
    pub you: u8,
    pub secret: u64,
    pub setup: Setup,
    /// Les personnes. Les ordinateurs, que compte `setup.rules.bots`, viennent après elles.
    pub seats: Vec<Seat>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Refusal {
    Unknown,
    Full,
    Started,
    Version,
    /// L'hôte s'en va.
    HostLeft,
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum FromHost {
    Room(Room),
    Said {
        player: u8,
        words: String,
    },
    Start(Setup),
    Turn(Vec<Order>),
    /// Les tours manqués, jusqu'à `until` exclu. Ceux qui sont vides ne sont pas cités.
    History {
        until: u32,
        turns: Vec<(u32, Vec<Order>)>,
    },
    /// Deux ordinateurs ne trouvent plus la même partie.
    Desync(u32),
    Refused(Refusal),
}

fn pack<T: Serialize>(message: &T) -> Vec<u8> {
    postcard::to_stdvec(message).expect("un message se range toujours")
}

fn unpack<T: for<'a> Deserialize<'a>>(bytes: &[u8]) -> Option<T> {
    postcard::from_bytes(bytes).ok()
}

/// Rien d'invisible, rien de trop long.
fn clean(text: &str, most: usize) -> String {
    let kept: String = text.trim_start().chars().filter(|c| !c.is_control()).take(most).collect();
    kept.trim_end().to_owned()
}

fn clean_name(name: &str) -> String {
    clean(name, NAME_MAX)
}

fn clean_words(words: &str) -> String {
    clean(words, WORDS_MAX)
}

pub fn clean_code(code: &str) -> String {
    code.to_ascii_uppercase().bytes().filter(|b| CODE_LETTERS.contains(b)).take(CODE_LEN).map(char::from).collect()
}
