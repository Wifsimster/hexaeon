//! La partie en cours : qui joue, et comment les pas de simulation suivent l'horloge, seul ou à plusieurs.

use std::collections::{BTreeMap, VecDeque};
use std::sync::mpsc::{Receiver, channel};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use bevy::prelude::*;
use net::{CHECK_EVERY, Door, Entry, FromHost, Link, News, Reach, Refusal, Room, Ticket, ToHost, Who};
use sim::mapgen::seed_from;
use sim::{
    Beast, Biome, Bot, Building, Command, Event, Fog, GameMap, Giant, Order, Relic, Setup, TICK_MS, TICKS_PER_TURN, Target, Unit,
    World,
};

use crate::bench::Bench;
use crate::camp::Camp;
use crate::dam::Deck;
use crate::film::Film;
use crate::guide::teaches;
use crate::record::Record;
use crate::relics;
use crate::relief::Relief;
use crate::saves::{About, Desk, Kept, Shelf, now};
use crate::settings::{Settings, VERSION};
use crate::text::{Lang, T};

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
    /// Il n'en viendra plus : on joue ceux qui restent, puis on continue sans les autres.
    cut: bool,
}

/// Le numéro du gardien parmi tout ce qui bouge : personne d'autre ne l'aura.
pub const GIANT: u32 = u32::MAX;

pub struct Play {
    pub world: World,
    pub me: u8,
    /// Où étaient les unités au pas précédent, par identifiant, pour glisser de l'un à l'autre à l'écran.
    before: Vec<(u32, i32, i32)>,
    /// Ce qui s'est passé depuis l'image précédente.
    pub events: Vec<Event>,
    /// La part du pas en cours déjà écoulée, de 0 à 1.
    pub part: f32,
    /// De combien s'écartent, à l'écran seulement, ceux qui n'ont rien à faire : voir `leisure`.
    pub astray: BTreeMap<u32, Vec2>,
    /// La place de chacun dans son atelier, et ce qu'il y a de chaleur dans chaque four, à l'écran seulement : voir `bench`.
    pub benches: BTreeMap<u32, Bench>,
    pub kilns: BTreeMap<u32, f32>,
    /// Ce que l'on contourne, à l'écran seulement, et de combien : voir `noel`.
    pub posts: Vec<(Vec2, f32)>,
    /// Les barrages que l'on passe, à l'écran seulement : voir `dam`.
    pub decks: Vec<Deck>,
    /// Les mercenaires qui attendent près des comptoirs, à l'écran seulement : voir `camp`.
    pub camps: Vec<Camp>,
    pub speed: u8,
    pub paused: bool,
    pending: Vec<Order>,
    net: Option<Net>,
    /// Commencée à plusieurs, même si l'on y est seul depuis.
    shared: bool,
    pub desync: bool,
    /// Ce qui la distingue des autres parties enregistrées : quand elle a commencé.
    pub game: u64,
    /// Ce que l'on retrouve sous la main en la commençant.
    pub desk: Desk,
    /// De quoi la revoir quand elle sera finie.
    pub record: Record,
    /// Ce n'est pas une partie que l'on joue, mais une partie finie que l'on revoit.
    pub film: Option<Box<Film>>,
}

/// `--demo` : l'ordinateur joue aussi pour la personne, qui regarde.
fn demo() -> bool {
    std::env::args().any(|a| a == "--demo")
}

/// Le premier instant d'une partie : ce que l'île porte, et qui l'ordinateur mène.
pub fn opening(map: Arc<GameMap>, me: u8, online: bool) -> World {
    let rules = map.setup.rules;
    let mut world = World::on(map.clone(), rules);
    // À plusieurs, chaque ordinateur calcule aussi ceux que personne ne mène : partout, ils pensent la même chose.
    let players = map.setup.players;
    let first = if online { map.setup.first_bot() } else { u8::from(!demo()) };
    world.bots = (first..players).map(|p| Bot::new(p, map.setup.level(p))).collect();
    if !online && teaches(&world.map.setup) {
        // Le voisin de l'école ne fait rien, et n'a pas de chasseurs : on va le voir sans risque.
        world.bots.retain(|bot| bot.player == me);
        world.units.retain(|u| u.owner == me || !u.kind.soldier());
    }
    world
}

impl Play {
    pub fn new(map: Arc<GameMap>, me: u8, online: bool) -> Self {
        let net = online.then(|| Net { turns: VecDeque::new(), next: 0, cut: false });
        Self::with(opening(map, me, online), me, net, Record::new(None))
    }

    /// Reprend une partie rangée. `None` : le jeu a trop changé depuis.
    pub fn resume(map: Arc<GameMap>, kept: Kept) -> Option<Self> {
        let About { me, wished, file, .. } = kept.about;
        let mut world = World::resume(map, kept.world)?;
        let mut record = kept.record.filter(Record::holds);
        if demo() {
            world.bots.push(Bot::new(me, world.rules.levels.of(me)));
            // L'ordinateur prend la suite : ce n'est plus la même partie.
            record = None;
        }
        let record = record.unwrap_or_else(|| Record::new(Some(world.save())));
        // Un moment que l'on a voulu garder ne bouge plus : la suite est une autre partie.
        let game = file.parse().ok().filter(|_| !wished).unwrap_or_else(now);
        Some(Self { game, desk: kept.desk, ..Self::with(world, me, None, record) })
    }

    /// La même partie, revue en film. `None` : le jeu a trop changé depuis.
    pub fn film(&self, saving: bool) -> Option<Self> {
        let map = self.world.map.clone();
        let world = self.record.world(map.clone(), self.me, self.shared)?;
        let film = Film::new(&map, self.me, self.record.clone(), saving);
        let record = Record::new(None);
        Some(Self { film: Some(Box::new(film)), game: self.game, ..Self::with(world, self.me, None, record) })
    }

    fn with(world: World, me: u8, net: Option<Net>, record: Record) -> Self {
        Self {
            world,
            me,
            before: Vec::new(),
            astray: BTreeMap::new(),
            benches: BTreeMap::new(),
            kilns: BTreeMap::new(),
            posts: Vec::new(),
            decks: Vec::new(),
            camps: Vec::new(),
            events: Vec::new(),
            part: 0.0,
            speed: 1,
            paused: false,
            pending: Vec::new(),
            shared: net.is_some(),
            net,
            desync: false,
            game: now(),
            desk: Desk::default(),
            record,
            film: None,
        }
    }

    /// Où était cette unité au pas précédent.
    pub fn was(&self, id: u32) -> Option<(i32, i32)> {
        let k = self.before.binary_search_by_key(&id, |b| b.0).ok()?;
        Some((self.before[k].1, self.before[k].2))
    }

    /// Le terrain où l'on est né : c'est d'après lui que s'affichent les prix, tant que rien n'est sous la souris.
    pub fn home(&self) -> Biome {
        self.world.map.home(usize::from(self.me))
    }

    /// Du même camp que soi, ou soi.
    pub fn ours(&self, owner: u8) -> bool {
        self.world.allied(self.me, owner)
    }

    /// Ses alliés, encore en jeu ou non.
    pub fn allies(&self) -> impl Iterator<Item = u8> {
        self.world.allies(self.me)
    }

    /// Tout est joué, au moins pour son camp.
    pub fn over(&self) -> bool {
        !self.world.survives(self.me) || self.world.winner().is_some()
    }

    /// Son village est tombé, mais un allié tient encore : on voit par ses yeux.
    pub fn fallen(&self) -> bool {
        self.world.out[usize::from(self.me)] && !self.over()
    }

    /// Son village est encore de la partie.
    pub fn lives(&self) -> bool {
        !self.over() && !self.fallen()
    }

    /// Gagné ou perdu, seul ou avec les siens. `None` : rien n'est joué.
    pub fn end(&self) -> Option<bool> {
        if self.world.survives(self.me) { self.world.won(self.me) } else { Some(false) }
    }

    /// Plus rien ne se cache à qui a perdu, ni quand tout est joué.
    pub fn open(&self) -> bool {
        self.world.rules.fog == Fog::Clear || self.over() || self.film.is_some()
    }

    /// Voit-on cet endroit en ce moment ?
    pub fn sees(&self, x: i32, z: i32) -> bool {
        self.open() || self.world.sees(self.me, x, z)
    }

    /// Y est-on déjà allé ?
    pub fn knows(&self, x: i32, z: i32) -> bool {
        self.open() || self.world.explored(self.me, x, z)
    }

    pub fn watches(&self, b: &Building) -> bool {
        self.open() || self.world.watches(self.me, b)
    }

    fn meets(&self, u: &Unit) -> bool {
        u.owner == self.me || self.sees(u.x, u.z)
    }

    /// Les siens, et ceux des autres que l'on voit.
    pub fn units(&self) -> impl Iterator<Item = &Unit> {
        self.world.units.iter().filter(|u| self.meets(u))
    }

    pub fn unit(&self, id: u32) -> Option<&Unit> {
        self.world.unit(id).filter(|u| self.meets(u))
    }

    /// Tous ceux que l'on montre : avec eux, ceux qui attendent qu'on les engage.
    pub fn crowd(&self) -> impl Iterator<Item = &Unit> {
        self.units().chain(self.camps.iter().flat_map(|c| &c.band))
    }

    pub fn someone(&self, id: u32) -> Option<&Unit> {
        self.unit(id).or_else(|| self.camps.iter().flat_map(|c| &c.band).find(|u| u.id == id))
    }

    /// Lui commande-t-on ? Plus à celui dont le contrat est fini.
    pub fn leads(&self, u: &Unit) -> bool {
        u.owner == self.me && !u.leaving()
    }

    /// Les bâtiments que l'on voit, puis ceux que l'on a vus, tels qu'on les a quittés.
    pub fn buildings(&self) -> impl Iterator<Item = &Building> {
        let here = self.world.buildings.iter().filter(|b| self.watches(b));
        here.chain(self.world.recalls(self.me).iter().filter(|b| !self.watches(b)))
    }

    pub fn building(&self, id: u32) -> Option<&Building> {
        let here = self.world.building(id).filter(|b| self.watches(b));
        here.or_else(|| self.world.recall(self.me, id).filter(|b| !self.watches(b)))
    }

    /// À qui est ce que l'on vise, pour ce que l'on en sait.
    pub fn owner(&self, on: Target) -> Option<u8> {
        match on {
            Target::Unit(id) => self.unit(id).filter(|u| !u.leaving()).map(|u| u.owner),
            Target::Building(id) => self.building(id).map(|b| b.owner),
            Target::Node(_) | Target::Beast(_) | Target::Post(_) | Target::Ruin(_) | Target::Giant => None,
        }
    }

    /// Les bêtes que l'on voit, mortes ou vives.
    pub fn beasts(&self) -> impl Iterator<Item = &Beast> {
        self.world.fauna.beasts.iter().filter(|b| self.sees(b.x, b.z))
    }

    pub fn beast(&self, id: u32) -> Option<&Beast> {
        self.world.beast(id).filter(|b| self.sees(b.x, b.z))
    }

    /// Le gardien de l'île, si l'on sait où il est : sa colline, une fois trouvée ; lui, dès qu'il est debout.
    pub fn giant(&self) -> Option<&Giant> {
        let near = |g: &&Giant| if g.asleep() { self.knows(g.x, g.z) } else { self.sees(g.x, g.z) };
        self.world.giant.as_ref().filter(near)
    }

    pub fn online(&self) -> bool {
        self.net.is_some()
    }

    /// A-t-elle commencé à plusieurs ?
    pub fn shared(&self) -> bool {
        self.shared
    }

    /// Ce que son village laissera derrière lui : son plus beau moment, et s'il a gagné.
    pub fn legacy(&self) -> Option<Relic> {
        Some(Relic { won: self.end() == Some(true), ..self.record.prime.clone()? })
    }

    /// Combien de tours il reste à rattraper.
    pub fn behind(&self) -> usize {
        self.net.as_ref().map_or(0, |n| n.turns.len())
    }

    /// Le temps de l'île en secondes, entre deux pas aussi : en pause, il s'arrête.
    pub fn time(&self) -> f32 {
        (self.world.tick as f32 + self.part) * TICK_MS as f32 / 1000.0
    }

    pub fn seconds(&self) -> u32 {
        (u64::from(self.world.tick) * TICK_MS / 1000) as u32
    }

    /// Les autres ne sont plus là : l'ordinateur mène leurs villages, et la partie n'est plus qu'à soi.
    fn alone(&mut self) {
        self.net = None;
        let people = 0..self.world.map.setup.first_bot();
        self.pending = people.map(|player| Order { player, command: Command::Lead { on: player != self.me } }).collect();
    }

    /// Avance d'un pas. `false` : le tour suivant n'est pas encore arrivé.
    fn tick(&mut self, link: Option<&Link>) -> bool {
        let opens = self.world.tick.is_multiple_of(TICKS_PER_TURN);
        let orders = match &mut self.net {
            _ if self.film.is_some() => self.film.iter().flat_map(|film| film.orders(self.world.tick)).cloned().collect(),
            _ if !opens => Vec::new(),
            Some(net) => match net.turns.pop_front() {
                Some(orders) => orders,
                None if net.cut => {
                    self.alone();
                    std::mem::take(&mut self.pending)
                }
                None => return false,
            },
            None => std::mem::take(&mut self.pending),
        };
        self.before.clear();
        self.before.extend(self.world.units.iter().map(|u| (u.id, u.x, u.z)));
        self.before.extend(self.world.fauna.beasts.iter().map(|b| (b.id, b.x, b.z)));
        self.before.extend(self.world.giant.iter().map(|g| (GIANT, g.x, g.z)));
        self.before.sort_unstable();
        self.record.send(self.world.tick, &orders);
        self.world.step(&orders);
        self.record.note(&self.world);
        self.record.admire(&self.world, self.me);
        if self.record.end.is_none() && self.over() {
            self.record.end = Some((self.world.tick, self.world.hash()));
        }
        self.events.append(&mut self.world.events);
        let turn = self.world.tick / TICKS_PER_TURN;
        if let Some(link) = link
            && self.world.tick.is_multiple_of(TICKS_PER_TURN * CHECK_EVERY)
        {
            link.send(ToHost::Check { turn, hash: self.world.hash() });
        }
        true
    }

    /// Saute en avant, seul : pour vérifier la suite d'une partie sans l'attendre.
    pub fn skip(&mut self, seconds: f32) {
        for _ in 0..(seconds * 1000.0 / TICK_MS as f32) as u32 {
            if !self.online() {
                self.tick(None);
            }
        }
    }

    /// Le temps de l'île est arrêté. La pause ne se règle que seul.
    pub fn still(&self) -> bool {
        self.paused && !self.online()
    }

    /// Le film avance : on rejoue d'un trait tout ce qui sépare deux images.
    fn roll(&mut self, dt: f32) {
        let Some(film) = &mut self.film else { return };
        film.at += dt;
        let (at, saving, goal) = (film.at, film.saving, film.plan.tick(film.at));
        let start = Instant::now();
        while self.world.tick <= goal as u32 {
            // Quand on enregistre, rien ne presse ; sinon, le film attend la partie plutôt que de figer l'image.
            if !saving && start.elapsed() > Duration::from_millis(10) {
                self.part = 1.0;
                let late = self.world.tick as f32;
                if let Some(film) = &mut self.film {
                    film.at = film.plan.when(late).clamp(at - dt, at);
                }
                return;
            }
            // De si vite, on ne voit que les derniers coups.
            self.events.retain(|e| !matches!(e, Event::Hurt { .. } | Event::Loosed { .. }));
            self.tick(None);
        }
        self.part = goal.fract();
    }

    fn advance(&mut self, dt: f32, link: Option<&Link>) {
        if self.film.is_some() {
            return self.roll(dt.min(0.25));
        }
        if self.still() {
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
        // La vitesse et la pause ne se règlent que seul : en ligne, c'est l'hôte qui donne le rythme.
        let speed = if self.online() { 1.0 } else { f32::from(self.speed) };
        let pace = speed * hurry * 1000.0 / TICK_MS as f32;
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

/// Un mot dit au salon. Le nom y reste, même si son auteur est parti.
pub struct Said {
    pub seat: usize,
    pub name: String,
    pub words: String,
}

#[derive(Resource)]
pub struct Session {
    pub play: Option<Play>,
    /// La partie finie, pendant que l'on en revoit le film.
    aside: Option<Play>,
    /// Combien de parties ont commencé : l'île est refaite à neuf à chacune.
    pub games: u32,
    pub room: Option<Room>,
    /// Chez l'hôte : ce que ses amis trouvent quand ils ont le code. `None` : on ouvre encore.
    pub door: Option<Door>,
    /// Tout ce qui s'est dit au salon.
    pub said: Vec<Said>,
    pub status: Status,
    pub error: Option<T>,
    /// Derrière un verrou : Bevy veut pouvoir partager la ressource entre fils d'exécution.
    link: Option<Mutex<Link>>,
    /// La partie en ligne commence dès que son île est prête.
    starting: bool,
    /// Celle que l'on reprend aussi.
    resuming: Option<Kept>,
    lost: Option<Instant>,
    retry: Instant,
    /// Le village que l'on vient de laisser aux autres : voir `relics`.
    pub left: Option<Relic>,
}

impl Default for Session {
    fn default() -> Self {
        Self {
            play: None,
            aside: None,
            games: 0,
            room: None,
            door: None,
            said: Vec::new(),
            status: Status::Idle,
            error: None,
            link: None,
            starting: false,
            resuming: None,
            lost: None,
            retry: Instant::now(),
            left: None,
        }
    }
}

/// Au-delà, on ne reviendra pas : on continue seul.
const GIVE_UP: Duration = Duration::from_secs(45);
/// Entre deux essais pour revenir.
const RETRY: Duration = Duration::from_secs(2);

impl Session {
    pub fn solo(&mut self, map: Arc<GameMap>) {
        self.leave();
        self.begin(Play::new(map, 0, false));
    }

    pub fn resume(&mut self, kept: Kept, isle: &mut Isle) {
        self.leave();
        isle.wanted = kept.about.setup.clone();
        self.resuming = Some(kept);
    }

    fn begin(&mut self, play: Play) {
        self.play = Some(play);
        self.games += 1;
    }

    /// Vrai sans partie, et une fois à chaque nouvelle : ce qui tombait encore dans la précédente s'en va.
    pub fn turned(&self, game: &mut u32) -> bool {
        std::mem::replace(game, self.games) != self.games || self.play.is_none()
    }

    /// Repasse la partie en film, depuis le début. `saving` : on l'enregistre.
    pub fn roll(&mut self, saving: bool) {
        let Some(play) = self.aside.take().or_else(|| self.play.take()) else { return };
        match play.film(saving) {
            Some(film) => {
                self.aside = Some(play);
                self.begin(film);
            }
            None => self.play = Some(play),
        }
    }

    /// Le film s'arrête : on retrouve la partie où on l'avait laissée.
    pub fn cut_film(&mut self) {
        if let Some(play) = self.aside.take() {
            self.begin(play);
        }
    }

    pub fn film(&self) -> Option<&Film> {
        self.play.as_ref()?.film.as_deref()
    }

    /// La partie que l'on joue, même pendant son film : ses tours continuent d'arriver.
    fn live(&mut self) -> Option<&mut Play> {
        self.aside.as_mut().or(self.play.as_mut())
    }

    pub fn enter(&mut self, name: &str, entry: Entry) {
        self.leave();
        self.status = Status::Connecting;
        let who = Who { name: name.into(), relic: relics::last() };
        self.link = Some(Mutex::new(Link::open(Reach::World, VERSION, who, entry)));
    }

    pub fn leave(&mut self) {
        // Seul, la partie attend dans la liste ; à plusieurs, on n'y reviendra pas.
        let left = self.live().filter(|play| play.shared && !play.over()).and_then(|play| play.legacy());
        *self = Self { games: self.games, left: left.or(self.left.take()), ..Self::default() };
    }

    pub fn host(&self) -> bool {
        self.room.as_ref().is_some_and(|r| r.you == 0)
    }

    /// Son nom au salon ; seul, un numéro suffit.
    pub fn name(&self, player: u8, lang: Lang) -> String {
        let seat = self.room.as_ref().and_then(|r| r.seats.get(usize::from(player)));
        seat.map_or_else(|| lang.with(T::Rival, player + 1), |s| s.name.clone())
    }

    pub fn tell(&self, message: ToHost) {
        if let Some(Ok(link)) = self.link.as_ref().map(Mutex::lock) {
            link.send(message);
        }
    }

    pub fn command(&mut self, command: Command) {
        let Some(play) = self.play.as_mut().filter(|play| play.film.is_none()) else { return };
        if play.online() {
            self.tell(ToHost::Command(command));
        } else {
            play.pending.push(Order { player: play.me, command });
        }
    }

    fn fail(&mut self, error: T) {
        self.leave();
        self.error = Some(error);
    }

    /// Les autres ne sont plus là. En jeu, on continue sans eux ; sinon, on dit pourquoi.
    fn part(&mut self, why: T) {
        let Some(net) = self.live().and_then(|p| p.net.as_mut()) else { return self.fail(why) };
        net.cut = true;
        (self.link, self.status, self.lost) = (None, Status::Idle, None);
    }

    /// Coupe la ligne pour tant de secondes, comme si l'on était parti : pour vérifier que l'on revient.
    pub fn cut(&mut self, seconds: f32) {
        (self.link, self.status) = (None, Status::Reconnecting);
        self.retry = Instant::now() + Duration::from_secs_f32(seconds);
    }

    fn hear(&mut self, message: FromHost, isle: &mut Isle) {
        match message {
            FromHost::Room(room) => {
                if self.play.is_none() && isle.wanted != room.setup {
                    isle.wanted = room.setup.clone();
                }
                self.room = Some(room);
                self.status = Status::Seated;
                self.lost = None;
            }
            FromHost::Said { player, words } => {
                let seat = usize::from(player);
                if let Some(who) = self.room.as_ref().and_then(|r| r.seats.get(seat)) {
                    self.said.push(Said { seat, name: who.name.clone(), words });
                }
            }
            FromHost::Start(setup) => {
                if self.play.is_none() {
                    isle.wanted = setup;
                    self.starting = true;
                }
            }
            FromHost::Turn(orders) => self.receive([orders]),
            FromHost::History { until, turns } => {
                let from = self.live().and_then(|p| p.net.as_ref()).map_or(0, |n| n.next);
                let mut turns = turns.into_iter().peekable();
                self.receive((from..until).map(|t| {
                    while turns.next_if(|(k, _)| *k < t).is_some() {}
                    turns.next_if(|(k, _)| *k == t).map(|(_, o)| o).unwrap_or_default()
                }));
            }
            FromHost::Desync(turn) => {
                error!("les parties ne concordent plus, au tour {turn}");
                if let Some(play) = self.live() {
                    play.desync = true;
                }
            }
            FromHost::Refused(why) => self.part(match why {
                Refusal::Unknown => T::Unknown,
                Refusal::Full => T::Full,
                Refusal::Started => T::Started,
                Refusal::Version => T::OtherVersion,
                Refusal::HostLeft => T::HostLeft,
            }),
        }
    }

    fn receive(&mut self, turns: impl IntoIterator<Item = Vec<Order>>) {
        if let Some(net) = self.live().and_then(|p| p.net.as_mut()) {
            for orders in turns {
                net.turns.push_back(orders);
                net.next += 1;
            }
        }
    }

    /// La ligne est coupée : on revient au même tour, avec son billet, tant que cela vaut la peine.
    fn come_back(&mut self) {
        let next = self.live().and_then(|p| p.net.as_ref()).map(|n| n.next);
        let (Some(room), Some(next)) = (&self.room, next) else {
            self.fail(T::ConnectionLost);
            return;
        };
        let since = *self.lost.get_or_insert_with(Instant::now);
        if since.elapsed() > GIVE_UP {
            self.part(T::ConnectionLost);
            return;
        }
        if Instant::now() < self.retry {
            return;
        }
        let ticket = Ticket { code: room.code.clone(), secret: room.secret, from: next };
        self.link = Some(Mutex::new(Link::open(Reach::World, VERSION, Who::default(), Entry::Back(ticket))));
        self.retry = Instant::now() + RETRY;
    }
}

fn run(time: Res<Time<Real>>, mut clock: ResMut<Time<Virtual>>, mut session: ResMut<Session>, mut isle: ResMut<Isle>) {
    // L'île doit être prête avant les tours : tant qu'elle se dessine, les messages attendent dans le lien.
    if session.starting
        && let Some(map) = isle.chosen()
    {
        let me = session.room.as_ref().map_or(0, |r| r.you);
        session.begin(Play::new(map, me, true));
        session.starting = false;
    }
    if session.resuming.is_some()
        && let Some(map) = isle.chosen()
        && let Some(kept) = session.resuming.take()
    {
        match Play::resume(map, kept) {
            Some(play) => session.begin(play),
            None => session.fail(T::NoLonger),
        }
    }
    while !session.starting {
        let news = session.link.as_mut().and_then(|l| l.get_mut().ok()?.poll());
        match news {
            Some(News::Message(message)) => session.hear(message, &mut isle),
            Some(News::Door(door)) => session.door = Some(door),
            Some(News::Lost) => {
                session.link = None;
                session.status = Status::Reconnecting;
            }
            None => break,
        }
    }
    if session.status == Status::Reconnecting && session.link.is_none() {
        session.come_back();
    }
    let Session { play, link, .. } = &mut *session;
    if let Some(play) = play {
        play.events.clear();
        let link = link.as_mut().and_then(|l| l.get_mut().ok());
        play.advance(time.delta_secs(), link.as_deref());
    }
    // Tout ce qui bouge sur l'île suit `Time`, y compris l'herbe, l'eau et la fumée des shaders : en pause, rien ne bouge.
    // L'écran et la caméra suivent `Time<Real>`.
    if play.as_ref().is_some_and(Play::still) {
        clock.pause();
    } else {
        clock.unpause();
    }
}

/// Le jeu se ferme : ses amis doivent l'apprendre tout de suite, et non au bout d'un long silence.
fn quit(mut quit: MessageReader<AppExit>, mut session: ResMut<Session>) {
    if quit.read().last().is_some()
        && let Some(Ok(link)) = session.link.take().map(Mutex::into_inner)
    {
        link.hang_up();
    }
}

/// On joue, ou l'on est au menu : ce n'est pas un film que l'on regarde.
pub fn live(session: Res<Session>) -> bool {
    session.film().is_none()
}

/// La partie a avancé pour cette image, et l'on sait ce qui s'y est passé.
#[derive(SystemSet, Clone, PartialEq, Eq, Hash, Debug)]
pub struct Ran;

pub struct GamePlugin;

impl Plugin for GamePlugin {
    fn build(&self, app: &mut App) {
        // À l'accueil, on voit l'île où l'on s'est arrêté : la reprendre ne fait pas attendre.
        let kept = app.world().resource::<Shelf>().all.first().map(|a| a.setup.clone());
        let wanted = kept.unwrap_or_else(|| app.world().resource::<Settings>().setup(new_seed()));
        app.insert_resource(Isle { wanted, map: None, relief: None, coming: None })
            .init_resource::<Session>()
            .add_systems(PreUpdate, (shape, run).chain().in_set(Ran))
            .add_systems(Last, quit);
    }
}
