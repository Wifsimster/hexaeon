//! Le relais : des salons, et une horloge par partie. Il ne calcule pas le jeu ; il range les ordres dans des tours et
//! les envoie à tous dans le même ordre.

use std::collections::{BTreeMap, HashMap};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant};

use anyhow::{Context, Result, bail};
use futures_util::{SinkExt, StreamExt};
use net::{CODE_LEN, CODE_LETTERS, Entry, FromRelay, MESSAGE_MAX, PROTOCOL, Refusal, Room, Seat, ToRelay};
use net::{clean_code, clean_name, clean_words, pack, unpack};
use rand::Rng;
use sim::{MapSize, Order, Setup, TURN_MS};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc::{Receiver, Sender, channel};
use tokio::time::{MissedTickBehavior, interval, timeout};
use tokio_tungstenite::accept_async_with_config;
use tokio_tungstenite::tungstenite::Message;
use tokio_tungstenite::tungstenite::protocol::WebSocketConfig;

const ROOMS_MAX: usize = 200;
const GUESTS_MAX: usize = 1000;
/// Autant de places que sur la plus grande île.
const SEATS: usize = MapSize::Large.max_players() as usize;
const ORDERS_PER_TURN: usize = 12;
/// On ne coupe pas la parole aux autres : un mot à la fois.
const WORDS_EVERY: Duration = Duration::from_millis(350);
const PING_EVERY: Duration = Duration::from_secs(8);
const SILENCE: Duration = Duration::from_secs(30);
/// Une partie que tout le monde a quittée attend un retour, puis s'efface.
const EMPTY_FOR: Duration = Duration::from_secs(180);
const LONGEST: Duration = Duration::from_secs(5 * 3600);
/// Assez pour une minute de tours : au-delà, ce joueur ne suit plus.
const BACKLOG: usize = 700;

struct Player {
    name: String,
    secret: u64,
    out: Option<Sender<Arc<Vec<u8>>>>,
    /// Combien d'ordres dans le tour en cours.
    given: usize,
    spoke: Option<Instant>,
}

struct Table {
    version: String,
    setup: Setup,
    players: Vec<Player>,
    started: bool,
    turn: u32,
    pending: Vec<Order>,
    history: Vec<(u32, Vec<Order>)>,
    checks: BTreeMap<u32, u32>,
    broken: bool,
}

#[derive(Default)]
struct Hub {
    tables: HashMap<String, Table>,
    guests: usize,
}

#[derive(Clone, Default)]
pub struct Relay(Arc<Mutex<Hub>>);

impl Table {
    fn tell(&self, message: &FromRelay) {
        let bytes = Arc::new(pack(message));
        for out in self.players.iter().filter_map(|p| p.out.as_ref()) {
            // Une file pleine : la fermeture de sa ligne le fera revenir avec son billet.
            let _ = out.try_send(bytes.clone());
        }
    }

    fn room(&self, code: &str, you: usize) -> FromRelay {
        let seats = self.players.iter().map(|p| Seat { name: p.name.clone(), online: p.out.is_some() }).collect();
        let secret = self.players[you].secret;
        FromRelay::Room(Room { code: code.into(), you: you as u8, secret, setup: self.setup.clone(), seats })
    }

    /// Combien l'on sera, ordinateurs compris.
    fn heads(&self) -> usize {
        self.players.len() + usize::from(self.setup.rules.bots)
    }

    /// Les ordinateurs gardent leur place tant qu'il en reste, et l'île s'agrandit s'il le faut.
    fn fit(&mut self) {
        let free = SEATS.saturating_sub(self.players.len()) as u8;
        self.setup.rules.bots = self.setup.rules.bots.min(free);
        self.setup.players = self.heads().max(2) as u8;
        self.setup.size = self.setup.size.holding(self.setup.players);
    }

    fn tell_room(&mut self, code: &str) {
        if !self.started {
            self.fit();
        }
        for (k, p) in self.players.iter().enumerate() {
            if let Some(out) = &p.out {
                let _ = out.try_send(Arc::new(pack(&self.room(code, k))));
            }
        }
    }
}

impl Relay {
    fn hub(&self) -> MutexGuard<'_, Hub> {
        self.0.lock().unwrap_or_else(|broken| broken.into_inner())
    }

    pub fn tables(&self) -> usize {
        self.hub().tables.len()
    }

    pub async fn serve(self, door: TcpListener) -> Result<()> {
        loop {
            let (stream, _) = match door.accept().await {
                Ok(guest) => guest,
                Err(e) => {
                    tracing::warn!("accueil : {e}");
                    tokio::time::sleep(Duration::from_millis(100)).await;
                    continue;
                }
            };
            let relay = self.clone();
            {
                let mut hub = self.hub();
                if hub.guests >= GUESTS_MAX {
                    continue;
                }
                hub.guests += 1;
            }
            tokio::spawn(async move {
                if let Err(e) = relay.greet(stream).await {
                    tracing::debug!("ligne coupée : {e:#}");
                }
                relay.hub().guests -= 1;
            });
        }
    }

    async fn greet(&self, stream: TcpStream) -> Result<()> {
        stream.set_nodelay(true)?;
        let limits = WebSocketConfig::default().max_message_size(Some(MESSAGE_MAX)).max_frame_size(Some(MESSAGE_MAX));
        let mut socket = timeout(SILENCE, accept_async_with_config(stream, Some(limits))).await??;
        let first = timeout(SILENCE, socket.next()).await?.context("parti sans un mot")??;
        let Some(ToRelay::Hello { protocol, version, name, entry }) = unpack(&first.into_data()) else { bail!("impoli") };
        let (out, mut inbox) = channel(BACKLOG);
        let seated =
            if protocol == PROTOCOL { self.enter(&version, &clean_name(&name), entry, &out) } else { Err(Refusal::Version) };
        let (code, secret) = match seated {
            Ok(seat) => seat,
            Err(why) => {
                socket.send(Message::binary(pack(&FromRelay::Refused(why)))).await?;
                return Ok(socket.close(None).await?);
            }
        };
        let done = self.listen(&mut socket, &mut inbox, &code, secret).await;
        self.leave(&code, secret, &out);
        done
    }

    async fn listen(
        &self,
        socket: &mut tokio_tungstenite::WebSocketStream<TcpStream>,
        inbox: &mut Receiver<Arc<Vec<u8>>>,
        code: &str,
        secret: u64,
    ) -> Result<()> {
        let mut ping = interval(PING_EVERY);
        let mut heard = Instant::now();
        loop {
            tokio::select! {
                bytes = inbox.recv() => {
                    // Un autre a pris cette place avec le même billet.
                    let Some(bytes) = bytes else { return Ok(socket.close(None).await?) };
                    timeout(SILENCE, socket.send(Message::binary(bytes.to_vec()))).await??;
                }
                message = socket.next() => {
                    heard = Instant::now();
                    match message.transpose()? {
                        Some(Message::Binary(bytes)) => {
                            let message = unpack(&bytes).context("message illisible")?;
                            self.hear(code, secret, message);
                        }
                        Some(Message::Close(_)) | None => return Ok(()),
                        Some(_) => {}
                    }
                }
                _ = ping.tick() => {
                    if heard.elapsed() > SILENCE {
                        bail!("silence");
                    }
                    socket.send(Message::Ping(Vec::new().into())).await?;
                }
            }
        }
    }

    fn enter(&self, version: &str, name: &str, entry: Entry, out: &Sender<Arc<Vec<u8>>>) -> Result<(String, u64), Refusal> {
        let mut hub = self.hub();
        let mut rng = rand::rng();
        let secret: u64 = rng.random();
        let player = Player { name: name.into(), secret, out: Some(out.clone()), given: 0, spoke: None };
        match entry {
            Entry::Create(setup) => {
                if hub.tables.len() >= ROOMS_MAX || !setup.valid() {
                    return Err(Refusal::Busy);
                }
                let code = loop {
                    let code: String =
                        (0..CODE_LEN).map(|_| CODE_LETTERS[rng.random_range(0..CODE_LETTERS.len())] as char).collect();
                    if !hub.tables.contains_key(&code) {
                        break code;
                    }
                };
                let mut table = Table {
                    version: version.into(),
                    setup,
                    players: vec![player],
                    started: false,
                    turn: 0,
                    pending: Vec::new(),
                    history: Vec::new(),
                    checks: BTreeMap::new(),
                    broken: false,
                };
                table.tell_room(&code);
                hub.tables.insert(code.clone(), table);
                Ok((code, secret))
            }
            Entry::Join(code) => {
                let code = clean_code(&code);
                let table = hub.tables.get_mut(&code).ok_or(Refusal::Unknown)?;
                if table.started {
                    return Err(Refusal::Started);
                }
                if table.version != version {
                    return Err(Refusal::Version);
                }
                if table.heads() >= SEATS {
                    return Err(Refusal::Full);
                }
                table.players.push(player);
                table.tell_room(&code);
                Ok((code, secret))
            }
            Entry::Back(ticket) => {
                let table = hub.tables.get_mut(&ticket.code).ok_or(Refusal::Unknown)?;
                let k = table.players.iter().position(|p| p.secret == ticket.secret).ok_or(Refusal::Unknown)?;
                if table.version != version {
                    return Err(Refusal::Version);
                }
                table.players[k].out = Some(out.clone());
                table.tell_room(&ticket.code);
                if table.started {
                    let turns = table.history.iter().filter(|(t, _)| *t >= ticket.from).cloned().collect();
                    let _ = out.try_send(Arc::new(pack(&FromRelay::Start(table.setup.clone()))));
                    let _ = out.try_send(Arc::new(pack(&FromRelay::History { until: table.turn, turns })));
                }
                Ok((ticket.code, ticket.secret))
            }
        }
    }

    fn leave(&self, code: &str, secret: u64, out: &Sender<Arc<Vec<u8>>>) {
        let mut hub = self.hub();
        let Some(table) = hub.tables.get_mut(code) else { return };
        let Some(k) = table.players.iter().position(|p| p.secret == secret) else { return };
        // Déjà revenu par une autre ligne.
        if !table.players[k].out.as_ref().is_some_and(|o| o.same_channel(out)) {
            return;
        }
        if table.started {
            table.players[k].out = None;
        } else {
            table.players.remove(k);
        }
        if table.players.is_empty() {
            hub.tables.remove(code);
        } else {
            table.tell_room(code);
        }
    }

    fn hear(&self, code: &str, secret: u64, message: ToRelay) {
        let mut hub = self.hub();
        let Some(table) = hub.tables.get_mut(code) else { return };
        let Some(k) = table.players.iter().position(|p| p.secret == secret) else { return };
        match message {
            ToRelay::Hello { .. } => {}
            ToRelay::Setup(setup) => {
                if k == 0 && !table.started {
                    let was = std::mem::replace(&mut table.setup, setup);
                    table.fit();
                    if !table.setup.valid() {
                        table.setup = was;
                    }
                    table.tell_room(code);
                }
            }
            ToRelay::Say(words) => {
                let words = clean_words(&words);
                let player = &mut table.players[k];
                if !words.is_empty() && player.spoke.is_none_or(|t| t.elapsed() > WORDS_EVERY) {
                    player.spoke = Some(Instant::now());
                    table.tell(&FromRelay::Said { player: k as u8, words });
                }
            }
            ToRelay::Start => {
                if k == 0 && !table.started && table.heads() >= 2 {
                    table.started = true;
                    table.tell(&FromRelay::Start(table.setup.clone()));
                    tokio::spawn(self.clone().clock(code.to_owned()));
                }
            }
            ToRelay::Command(command) => {
                let player = &mut table.players[k];
                if table.started && player.given < ORDERS_PER_TURN {
                    player.given += 1;
                    table.pending.push(Order { player: k as u8, command });
                }
            }
            ToRelay::Check { turn, hash } => {
                if turn > table.turn || table.broken {
                    return;
                }
                if *table.checks.entry(turn).or_insert(hash) != hash {
                    table.broken = true;
                    tracing::warn!("partie {code} : désaccord au tour {turn}");
                    table.tell(&FromRelay::Desync(turn));
                }
                while table.checks.len() > 64 {
                    table.checks.pop_first();
                }
            }
        }
    }

    /// Le métronome d'une partie. Personne ne l'arrête : celui qui prend du retard le rattrape.
    async fn clock(self, code: String) {
        let mut beat = interval(Duration::from_millis(TURN_MS));
        beat.set_missed_tick_behavior(MissedTickBehavior::Burst);
        let born = Instant::now();
        let mut seen = Instant::now();
        loop {
            beat.tick().await;
            let mut hub = self.hub();
            let Some(table) = hub.tables.get_mut(&code) else { return };
            if table.players.iter().any(|p| p.out.is_some()) {
                seen = Instant::now();
            }
            if seen.elapsed() > EMPTY_FOR || born.elapsed() > LONGEST {
                hub.tables.remove(&code);
                return;
            }
            // Sans personne, le temps s'arrête : inutile de remplir l'histoire de tours vides.
            if seen.elapsed() > Duration::ZERO && table.players.iter().all(|p| p.out.is_none()) {
                continue;
            }
            let orders = std::mem::take(&mut table.pending);
            for p in &mut table.players {
                p.given = 0;
            }
            if !orders.is_empty() {
                table.history.push((table.turn, orders.clone()));
            }
            table.turn += 1;
            let full = |p: &Player| p.out.as_ref().is_some_and(|o| o.capacity() == 0);
            for p in table.players.iter_mut().filter(|p| full(p)) {
                p.out = None;
            }
            table.tell(&FromRelay::Turn(orders));
        }
    }
}
