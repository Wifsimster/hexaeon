//! La partie en cours : qui joue, et comment les pas de simulation suivent l'horloge, seul ou à plusieurs.

use std::collections::VecDeque;
use std::sync::mpsc::{Receiver, channel};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use bevy::prelude::*;
use net::link::{Link, News};
use net::{CHECK_EVERY, Entry, FromRelay, Refusal, Room, Ticket, ToRelay};
use sim::mapgen::seed_from;
use sim::{Command, GameMap, Order, Setup, TICK_MS, TICKS_PER_TURN, World};

use crate::relief::Relief;
use crate::settings::{Settings, VERSION};
use crate::text::T;

/// L'île que l'on voudrait voir, et celle que l'on voit. La seconde rejoint la première en arrière-plan.
#[derive(Resource)]
pub struct Isle {
    pub wanted: Setup,
    pub map: Option<Arc<GameMap>>,
    /// Son sol, tel qu'on le voit.
    pub relief: Option<Arc<Relief>>,
    coming: Option<(Setup, Mutex<Receiver<(GameMap, Relief)>>)>,
}

impl Isle {
    pub fn ready(&self) -> Option<&Arc<GameMap>> {
        self.map.as_ref().filter(|m| m.setup.same_island(&self.wanted))
    }

    /// Cette île, avec les règles que l'on vient de choisir : elles ne la font pas redessiner.
    pub fn chosen(&self) -> Option<Arc<GameMap>> {
        let map = self.ready()?;
        if map.setup == self.wanted {
            return Some(map.clone());
        }
        Some(Arc::new(GameMap { setup: self.wanted.clone(), ..GameMap::clone(map) }))
    }
}

pub fn new_seed() -> String {
    seed_from(rand::random())
}

fn shape(mut isle: ResMut<Isle>) {
    let done = isle.coming.as_ref().and_then(|(_, r)| r.lock().ok()?.try_recv().ok());
    if let Some((map, relief)) = done {
        isle.coming = None;
        isle.map = Some(Arc::new(map));
        isle.relief = Some(Arc::new(relief));
    }
    let wanted = isle.wanted.clone();
    if isle.coming.is_none() && isle.map.as_ref().is_none_or(|m| !m.setup.same_island(&wanted)) {
        let (tell, map) = channel();
        let setup = wanted.clone();
        std::thread::spawn(move || {
            let map = GameMap::generate(&setup);
            let relief = Relief::new(&map);
            // Personne n'écoute plus si l'on a déjà demandé une autre île.
            let _ = tell.send((map, relief));
        });
        isle.bypass_change_detection().coming = Some((wanted, Mutex::new(map)));
    }
}

/// Les tours reçus et pas encore joués.
struct Net {
    turns: VecDeque<Vec<Order>>,
    /// Le numéro du prochain tour attendu.
    next: u32,
}

pub struct Play {
    pub world: World,
    pub me: u8,
    /// Où étaient les unités au pas précédent, pour glisser de l'un à l'autre à l'écran.
    pub before: Vec<(i32, i32)>,
    /// La part du pas en cours déjà écoulée, de 0 à 1.
    pub part: f32,
    pub speed: u8,
    pub paused: bool,
    pending: Vec<Order>,
    net: Option<Net>,
    pub desync: bool,
}

impl Play {
    fn new(map: Arc<GameMap>, me: u8, online: bool) -> Self {
        let world = World::on(map);
        let before = world.units.iter().map(|u| (u.x, u.z)).collect();
        let net = online.then(|| Net { turns: VecDeque::new(), next: 0 });
        Self { world, me, before, part: 0.0, speed: 1, paused: false, pending: Vec::new(), net, desync: false }
    }

    pub fn online(&self) -> bool {
        self.net.is_some()
    }

    /// Combien de tours il reste à rattraper.
    pub fn behind(&self) -> usize {
        self.net.as_ref().map_or(0, |n| n.turns.len())
    }

    pub fn seconds(&self) -> u32 {
        (u64::from(self.world.tick) * TICK_MS / 1000) as u32
    }

    /// Avance d'un pas. `false` : le tour suivant n'est pas encore arrivé.
    fn tick(&mut self, link: Option<&Link>) -> bool {
        let opens = self.world.tick.is_multiple_of(TICKS_PER_TURN);
        let orders = match &mut self.net {
            _ if !opens => Vec::new(),
            Some(net) => match net.turns.pop_front() {
                Some(orders) => orders,
                None => return false,
            },
            None => std::mem::take(&mut self.pending),
        };
        self.before.clear();
        self.before.extend(self.world.units.iter().map(|u| (u.x, u.z)));
        self.world.step(&orders);
        let turn = self.world.tick / TICKS_PER_TURN;
        if let Some(link) = link
            && self.world.tick.is_multiple_of(TICKS_PER_TURN * CHECK_EVERY)
        {
            link.send(ToRelay::Check { turn, hash: self.world.hash() });
        }
        true
    }

    fn advance(&mut self, dt: f32, link: Option<&Link>) {
        if self.paused {
            return;
        }
        let behind = self.behind();
        // Loin derrière : on rejoue aussi vite que possible, sans figer l'image.
        if behind > 30 {
            let start = Instant::now();
            while self.behind() > 4 && start.elapsed() < Duration::from_millis(12) {
                self.tick(link);
            }
            self.part = 1.0;
            return;
        }
        // Un tour d'avance absorbe les retards du réseau ; au-delà, on presse un peu le pas.
        let hurry = 1.0 + 0.12 * behind.saturating_sub(2) as f32;
        let pace = f32::from(self.speed) * hurry * 1000.0 / TICK_MS as f32;
        self.part += dt.min(0.25) * pace;
        while self.part >= 1.0 {
            if !self.tick(link) {
                self.part = 1.0;
                return;
            }
            self.part -= 1.0;
        }
    }
}

/// Ce que dit le menu, tant que l'on n'est pas en jeu.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Status {
    Idle,
    Connecting,
    Seated,
    Reconnecting,
}

#[derive(Resource)]
pub struct Session {
    pub play: Option<Play>,
    pub room: Option<Room>,
    pub status: Status,
    pub error: Option<T>,
    /// Derrière un verrou : Bevy veut pouvoir partager la ressource entre fils d'exécution.
    link: Option<Mutex<Link>>,
    /// La partie en ligne commence dès que son île est prête.
    starting: bool,
    lost: Option<Instant>,
    retry: Instant,
}

impl Default for Session {
    fn default() -> Self {
        Self {
            play: None,
            room: None,
            status: Status::Idle,
            error: None,
            link: None,
            starting: false,
            lost: None,
            retry: Instant::now(),
        }
    }
}

const GIVE_UP: Duration = Duration::from_secs(60);

impl Session {
    pub fn solo(&mut self, map: Arc<GameMap>) {
        self.leave();
        self.play = Some(Play::new(map, 0, false));
    }

    pub fn enter(&mut self, settings: &Settings, name: &str, entry: Entry) {
        self.leave();
        self.status = Status::Connecting;
        self.link = Some(Mutex::new(Link::open(&settings.relay(), VERSION, name, entry)));
    }

    pub fn leave(&mut self) {
        *self = Self::default();
    }

    pub fn host(&self) -> bool {
        self.room.as_ref().is_some_and(|r| r.you == 0)
    }

    pub fn tell(&self, message: ToRelay) {
        if let Some(Ok(link)) = self.link.as_ref().map(Mutex::lock) {
            link.send(message);
        }
    }

    pub fn command(&mut self, command: Command) {
        let Some(play) = &mut self.play else { return };
        if play.online() {
            self.tell(ToRelay::Command(command));
        } else {
            play.pending.push(Order { player: play.me, command });
        }
    }

    fn fail(&mut self, error: T) {
        self.leave();
        self.error = Some(error);
    }

    fn hear(&mut self, message: FromRelay, isle: &mut Isle) {
        match message {
            FromRelay::Room(room) => {
                if self.play.is_none() && isle.wanted != room.setup {
                    isle.wanted = room.setup.clone();
                }
                self.room = Some(room);
                self.status = Status::Seated;
                self.lost = None;
            }
            FromRelay::Start(setup) => {
                if self.play.is_none() {
                    isle.wanted = setup;
                    self.starting = true;
                }
            }
            FromRelay::Turn(orders) => self.receive([orders]),
            FromRelay::History { until, turns } => {
                let from = self.play.as_ref().and_then(|p| p.net.as_ref()).map_or(0, |n| n.next);
                let mut turns = turns.into_iter().peekable();
                self.receive((from..until).map(|t| {
                    while turns.next_if(|(k, _)| *k < t).is_some() {}
                    turns.next_if(|(k, _)| *k == t).map(|(_, o)| o).unwrap_or_default()
                }));
            }
            FromRelay::Desync(turn) => {
                error!("les parties ne concordent plus, au tour {turn}");
                if let Some(play) = &mut self.play {
                    play.desync = true;
                }
            }
            FromRelay::Refused(why) => self.fail(match why {
                Refusal::Unknown => T::Unknown,
                Refusal::Full => T::Full,
                Refusal::Started => T::Started,
                Refusal::Version => T::OtherVersion,
                Refusal::Busy => T::Busy,
            }),
        }
    }

    fn receive(&mut self, turns: impl IntoIterator<Item = Vec<Order>>) {
        if let Some(net) = self.play.as_mut().and_then(|p| p.net.as_mut()) {
            for orders in turns {
                net.turns.push_back(orders);
                net.next += 1;
            }
        }
    }

    /// La ligne est coupée : on revient au même tour, avec son billet, tant que cela vaut la peine.
    fn come_back(&mut self, settings: &Settings) {
        let net = self.play.as_ref().and_then(|p| p.net.as_ref());
        let (Some(room), Some(net)) = (&self.room, net) else {
            self.fail(T::NoRelay);
            return;
        };
        let since = *self.lost.get_or_insert_with(Instant::now);
        if since.elapsed() > GIVE_UP {
            self.fail(T::ConnectionLost);
            return;
        }
        if self.retry.elapsed() < Duration::from_secs(2) {
            return;
        }
        let ticket = Ticket { code: room.code.clone(), secret: room.secret, from: net.next };
        self.link = Some(Mutex::new(Link::open(&settings.relay(), VERSION, "", Entry::Back(ticket))));
        self.retry = Instant::now();
    }
}

fn run(time: Res<Time<Real>>, mut session: ResMut<Session>, mut isle: ResMut<Isle>, settings: Res<Settings>) {
    // L'île doit être prête avant les tours : tant qu'elle se dessine, les messages attendent dans le lien.
    if session.starting
        && let Some(map) = isle.chosen()
    {
        let me = session.room.as_ref().map_or(0, |r| r.you);
        session.play = Some(Play::new(map, me, true));
        session.starting = false;
    }
    while !session.starting {
        let news = session.link.as_mut().and_then(|l| l.get_mut().ok()?.poll());
        match news {
            Some(News::Message(message)) => session.hear(message, &mut isle),
            Some(News::Lost) => {
                session.link = None;
                session.status = Status::Reconnecting;
            }
            None => break,
        }
    }
    if session.status == Status::Reconnecting && session.link.is_none() {
        session.come_back(&settings);
    }
    let Session { play, link, .. } = &mut *session;
    if let Some(play) = play {
        let link = link.as_mut().and_then(|l| l.get_mut().ok());
        play.advance(time.delta_secs(), link.as_deref());
    }
}

pub struct GamePlugin;

impl Plugin for GamePlugin {
    fn build(&self, app: &mut App) {
        let wanted = app.world().resource::<Settings>().setup(new_seed());
        app.insert_resource(Isle { wanted, map: None, relief: None, coming: None })
            .init_resource::<Session>()
            .add_systems(PreUpdate, (shape, run).chain());
    }
}
