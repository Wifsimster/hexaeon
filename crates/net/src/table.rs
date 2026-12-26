//! La table de l'hôte : qui est là, et le métronome de la partie. Elle ne calcule pas le jeu ; elle range les ordres dans des
//! tours et les envoie à tous dans le même ordre. Elle ne connaît pas non plus le réseau : rien que des files d'envoi.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

use sim::{Command, Order, Relic, Setup};
use tokio::sync::mpsc::Sender;

use crate::{FromHost, Hello, PROTOCOL, Refusal, Room, SEATS, Seat, ToHost, Who, clean_name, clean_words, pack};

const ORDERS_PER_TURN: usize = 12;
/// On ne coupe pas la parole aux autres : un mot à la fois.
const WORDS_EVERY: Duration = Duration::from_millis(350);
/// Une coupure plus longue que cela, et l'ordinateur prend la relève. Il faut déjà huit secondes pour la remarquer.
const GRACE: Duration = Duration::from_secs(5);
/// Assez pour une minute de tours : au-delà, ce joueur ne suit plus.
pub(crate) const BACKLOG: usize = 700;
/// Ce que l'on rejoue à qui revient part en morceaux de cette taille.
const CHUNK: usize = 64 << 10;

pub(crate) type Frame = Arc<Vec<u8>>;
/// Un numéro, et la file de ce que l'on y envoie.
pub(crate) type Line = (u64, Sender<Frame>);

struct Player {
    name: String,
    relic: Option<Relic>,
    secret: u64,
    /// `None` : il est parti.
    line: Option<Line>,
    /// Quand l'ordinateur prendra sa place, s'il n'est pas revenu.
    until: Instant,
    /// L'ordinateur mène son village.
    led: bool,
    /// Combien d'ordres dans le tour en cours.
    given: usize,
    spoke: Option<Instant>,
}

pub(crate) struct Table {
    code: String,
    version: String,
    setup: Setup,
    players: Vec<Player>,
    pub started: bool,
    turn: u32,
    pending: Vec<Order>,
    history: Vec<(u32, Vec<Order>)>,
    checks: BTreeMap<u32, u32>,
    broken: bool,
}

pub(crate) fn frame(message: &FromHost) -> Frame {
    Arc::new(pack(message))
}

impl Player {
    fn new(who: Who, line: Line) -> Self {
        let (name, relic, secret) = (clean_name(&who.name), who.relic.filter(Relic::valid), rand::random());
        Self { name, relic, secret, line: Some(line), until: Instant::now(), led: false, given: 0, spoke: None }
    }

    /// Une file pleine : le prochain tour coupera sa ligne, et il reviendra avec son billet.
    fn tell(&self, frame: &Frame) {
        if let Some((_, out)) = &self.line {
            let _ = out.try_send(frame.clone());
        }
    }
}

impl Table {
    /// La première place est celle de l'hôte.
    pub fn new(code: &str, version: &str, setup: Setup, host: Who, line: Line) -> Self {
        let mut table = Self {
            code: code.into(),
            version: version.into(),
            setup,
            players: vec![Player::new(host, line)],
            started: false,
            turn: 0,
            pending: Vec::new(),
            history: Vec::new(),
            checks: BTreeMap::new(),
            broken: false,
        };
        table.tell_room();
        table
    }

    pub fn tell(&self, message: &FromHost) {
        let frame = frame(message);
        self.players.iter().for_each(|p| p.tell(&frame));
    }

    /// Combien l'on sera, ordinateurs compris.
    fn heads(&self) -> usize {
        self.players.len() + usize::from(self.setup.rules.bots)
    }

    /// Les ordinateurs gardent leur place tant qu'il en reste, et l'île s'agrandit s'il le faut. Chacun y apporte un village
    /// d'autrefois ; qui n'en a pas, celui d'un peuple oublié : personne ne part avec moins que les autres.
    fn fit(&mut self) {
        let free = SEATS.saturating_sub(self.players.len()) as u8;
        self.setup.rules.bots = self.setup.rules.bots.min(free);
        self.setup.players = self.heads().max(2) as u8;
        self.setup.size = self.setup.size.holding(self.setup.players);
        let relics = self.players.iter().enumerate();
        self.setup.relics = relics.map(|(k, p)| p.relic.clone().unwrap_or_else(|| Relic::lost(&self.setup.seed, k))).collect();
    }

    /// À chacun la même tablée, et sa place à lui.
    fn tell_room(&mut self) {
        if !self.started {
            self.fit();
        }
        let seats: Vec<Seat> = self.players.iter().map(|p| Seat { name: p.name.clone(), online: p.line.is_some() }).collect();
        for (k, p) in self.players.iter().enumerate() {
            let (code, setup, seats) = (self.code.clone(), self.setup.clone(), seats.clone());
            p.tell(&frame(&FromHost::Room(Room { code, you: k as u8, secret: p.secret, setup, seats })));
        }
    }

    /// Quelqu'un frappe à la porte.
    pub fn enter(&mut self, hello: &Hello, line: Line) -> Result<(), Refusal> {
        if hello.protocol != PROTOCOL || hello.version != self.version {
            return Err(Refusal::Version);
        }
        let (k, from) = if let Some((secret, from)) = hello.back {
            (self.players.iter().position(|p| p.secret == secret).ok_or(Refusal::Unknown)?, from)
        } else if !self.started {
            if self.heads() >= SEATS {
                return Err(Refusal::Full);
            }
            let who = Who { name: hello.name.clone(), relic: hello.relic.clone() };
            self.players.push(Player::new(who, line));
            self.tell_room();
            return Ok(());
        } else {
            // La partie est lancée : on ne peut que reprendre un village que quelqu'un a quitté, le sien si possible.
            let name = clean_name(&hello.name);
            let mut free: Vec<usize> = (0..self.players.len()).filter(|&k| self.players[k].line.is_none()).collect();
            free.sort_by_key(|&k| self.players[k].name != name);
            let k = *free.first().ok_or(Refusal::Started)?;
            (self.players[k].name, self.players[k].secret) = (name, rand::random());
            (k, 0)
        };
        self.players[k].line = Some(line);
        if std::mem::take(&mut self.players[k].led) {
            self.pending.push(Order { player: k as u8, command: Command::Lead { on: false } });
        }
        self.tell_room();
        if self.started {
            self.replay(k, from);
        }
        Ok(())
    }

    /// Tout ce qu'il a manqué.
    fn replay(&self, k: usize, from: u32) {
        let player = &self.players[k];
        if from == 0 {
            player.tell(&frame(&FromHost::Start(self.setup.clone())));
        }
        let (mut turns, mut size) = (Vec::new(), 0);
        for turn in self.history.iter().filter(|(t, _)| *t >= from) {
            size += pack(turn).len();
            turns.push(turn.clone());
            if size > CHUNK {
                player.tell(&frame(&FromHost::History { until: turn.0 + 1, turns: std::mem::take(&mut turns) }));
                size = 0;
            }
        }
        player.tell(&frame(&FromHost::History { until: self.turn, turns }));
    }

    /// Cette ligne est coupée. `bye` : il s'en va, et ne reviendra pas de lui-même.
    pub fn leave(&mut self, line: u64, bye: bool) {
        let Some(k) = self.seat(line) else { return };
        if self.started {
            self.players[k].line = None;
            self.players[k].until = Instant::now() + if bye { Duration::ZERO } else { GRACE };
        } else {
            self.players.remove(k);
        }
        self.tell_room();
    }

    /// Qui parle sur cette ligne. Personne, si une autre l'a remplacée.
    fn seat(&self, line: u64) -> Option<usize> {
        self.players.iter().position(|p| p.line.as_ref().is_some_and(|(n, _)| *n == line))
    }

    pub fn hear(&mut self, line: u64, message: ToHost) {
        let Some(k) = self.seat(line) else { return };
        match message {
            ToHost::Setup(setup) if k == 0 && !self.started => {
                let was = std::mem::replace(&mut self.setup, setup);
                self.fit();
                if !self.setup.valid() {
                    self.setup = was;
                }
                self.tell_room();
            }
            ToHost::Start if k == 0 && !self.started && self.heads() >= 2 => {
                self.started = true;
                self.tell(&FromHost::Start(self.setup.clone()));
            }
            ToHost::Setup(_) | ToHost::Start => {}
            ToHost::Say(words) => {
                let words = clean_words(&words);
                let player = &mut self.players[k];
                if !words.is_empty() && player.spoke.is_none_or(|t| t.elapsed() > WORDS_EVERY) {
                    player.spoke = Some(Instant::now());
                    self.tell(&FromHost::Said { player: k as u8, words });
                }
            }
            // Qui mène un village, c'est la table qui le dit.
            ToHost::Command(Command::Lead { .. }) => {}
            ToHost::Command(command) => {
                let player = &mut self.players[k];
                if self.started && player.given < ORDERS_PER_TURN {
                    player.given += 1;
                    self.pending.push(Order { player: k as u8, command });
                }
            }
            ToHost::Check { turn, hash } => {
                if turn > self.turn || self.broken {
                    return;
                }
                if *self.checks.entry(turn).or_insert(hash) != hash {
                    self.broken = true;
                    tracing::warn!("désaccord au tour {turn}");
                    self.tell(&FromHost::Desync(turn));
                }
                while self.checks.len() > 64 {
                    self.checks.pop_first();
                }
            }
        }
    }

    /// Un tour de plus. Personne ne l'arrête : celui qui prend du retard le rattrape.
    pub fn beat(&mut self) {
        // Il ne lit plus rien : sa ligne se ferme, à lui d'en rouvrir une.
        let full = |p: &Player| p.line.as_ref().filter(|(_, out)| out.capacity() == 0).map(|(n, _)| *n);
        let late: Vec<u64> = self.players.iter().filter_map(full).collect();
        late.into_iter().for_each(|line| self.leave(line, false));
        for (k, p) in self.players.iter_mut().enumerate() {
            p.given = 0;
            if p.line.is_none() && !p.led && Instant::now() >= p.until {
                p.led = true;
                self.pending.push(Order { player: k as u8, command: Command::Lead { on: true } });
            }
        }
        let orders = std::mem::take(&mut self.pending);
        if !orders.is_empty() {
            self.history.push((self.turn, orders.clone()));
        }
        self.turn += 1;
        self.tell(&FromHost::Turn(orders));
    }
}
