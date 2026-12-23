//! Ce qui relie les joueurs. Le relais numérote les tours et y range les ordres : chaque ordinateur calcule ensuite la
//! même partie de son côté.

pub mod link;
pub mod update;

use serde::{Deserialize, Serialize};
use sim::{Command, Order, Setup};

/// À augmenter dès que les messages changent.
pub const PROTOCOL: u32 = 1;
pub const NAME_MAX: usize = 16;
/// Un ordre à quatre cents unités tient largement dedans.
pub const MESSAGE_MAX: usize = 8 << 10;
/// Tous les combien de tours chacun envoie l'empreinte de sa partie.
pub const CHECK_EVERY: u32 = 20;
pub const CODE_LETTERS: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
pub const CODE_LEN: usize = 5;

/// Ce qu'il faut pour reprendre sa place après une coupure.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Ticket {
    pub code: String,
    pub secret: u64,
    /// Le premier tour qui manque.
    pub from: u32,
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Entry {
    Create(Setup),
    Join(String),
    Back(Ticket),
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum ToRelay {
    /// Toujours le premier message. Deux versions du jeu ne calculent pas la même partie : `version` doit être commune.
    Hello {
        protocol: u32,
        version: String,
        name: String,
        entry: Entry,
    },
    Setup(Setup),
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
    pub seats: Vec<Seat>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Refusal {
    Unknown,
    Full,
    Started,
    Version,
    Busy,
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum FromRelay {
    Room(Room),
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

pub fn pack<T: Serialize>(message: &T) -> Vec<u8> {
    postcard::to_stdvec(message).expect("un message se range toujours")
}

pub fn unpack<T: for<'a> Deserialize<'a>>(bytes: &[u8]) -> Option<T> {
    postcard::from_bytes(bytes).ok()
}

pub fn clean_name(name: &str) -> String {
    let kept: String = name.chars().filter(|c| !c.is_control()).take(NAME_MAX).collect();
    kept.trim().to_owned()
}

pub fn clean_code(code: &str) -> String {
    code.to_ascii_uppercase().bytes().filter(|b| CODE_LETTERS.contains(b)).take(CODE_LEN).map(char::from).collect()
}
