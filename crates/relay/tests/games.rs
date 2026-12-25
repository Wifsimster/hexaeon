use std::time::{Duration, Instant};

use net::link::{Link, News};
use net::{CHECK_EVERY, Entry, FromRelay, Refusal, Room, Ticket, ToRelay};
use relay::Relay;
use sim::{Command, MapSize, Order, Setup, TICKS_PER_TURN, Walk, World};
use tokio::net::TcpListener;

fn relay() -> String {
    let (tell, url) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        tokio::runtime::Runtime::new().unwrap().block_on(async {
            let door = TcpListener::bind("127.0.0.1:0").await.unwrap();
            tell.send(format!("ws://{}", door.local_addr().unwrap())).unwrap();
            Relay::default().serve(door).await.unwrap();
        });
    });
    url.recv().unwrap()
}

fn setup() -> Setup {
    Setup::new("BRAISE", MapSize::Small, 2)
}

/// Un joueur sans écran : il reçoit les tours et calcule sa partie comme le vrai jeu.
struct Bot {
    link: Link,
    room: Option<Room>,
    world: Option<World>,
    turn: u32,
    desync: bool,
    refused: Option<Refusal>,
    said: Vec<(u8, String)>,
    lost: bool,
}

impl Bot {
    fn new(url: &str, version: &str, entry: Entry) -> Self {
        let link = Link::open(url, version, "Bot", entry);
        Self { link, room: None, world: None, turn: 0, desync: false, refused: None, said: Vec::new(), lost: false }
    }

    fn play(&mut self, orders: &[Order]) {
        let world = self.world.as_mut().unwrap();
        for k in 0..TICKS_PER_TURN {
            world.step(if k == 0 { orders } else { &[] });
        }
        self.turn += 1;
        if self.turn.is_multiple_of(CHECK_EVERY) {
            self.link.send(ToRelay::Check { turn: self.turn, hash: world.hash() });
        }
    }

    fn pump(&mut self) {
        while let Some(news) = self.link.poll() {
            match news {
                News::Lost => self.lost = true,
                News::Message(FromRelay::Room(room)) => self.room = Some(room),
                News::Message(FromRelay::Said { player, words }) => self.said.push((player, words)),
                News::Message(FromRelay::Start(setup)) => self.world = self.world.take().or_else(|| Some(World::new(&setup))),
                News::Message(FromRelay::Turn(orders)) => self.play(&orders),
                News::Message(FromRelay::History { until, turns }) => {
                    let mut turns = turns.into_iter().peekable();
                    while self.turn < until {
                        let orders = turns.next_if(|(t, _)| *t == self.turn).map(|(_, o)| o).unwrap_or_default();
                        self.play(&orders);
                    }
                }
                News::Message(FromRelay::Desync(_)) => self.desync = true,
                News::Message(FromRelay::Refused(why)) => self.refused = Some(why),
            }
        }
    }

    fn march(&self, player: usize, x: i32, z: i32) {
        // Chacun naît avec un foyer et huit personnes.
        let first = player as u32 * 9 + 1;
        let units = (first..first + 8).collect();
        self.link.send(ToRelay::Command(Command::Move { units, x, z, how: Walk::Go, after: false }));
    }
}

fn until(bots: &mut [&mut Bot], what: &str, done: impl Fn(&[&mut Bot]) -> bool) {
    let start = Instant::now();
    while !done(bots) {
        assert!(start.elapsed() < Duration::from_secs(20), "jamais : {what}");
        std::thread::sleep(Duration::from_millis(5));
        bots.iter_mut().for_each(|b| b.pump());
    }
}

fn pair(url: &str) -> (Bot, Bot, String) {
    let mut a = Bot::new(url, "1", Entry::Create(setup()));
    until(&mut [&mut a], "le salon", |b| b[0].room.is_some());
    let code = a.room.as_ref().unwrap().code.clone();
    let mut b = Bot::new(url, "1", Entry::Join(code.to_lowercase()));
    until(&mut [&mut a, &mut b], "deux joueurs", |b| b.iter().all(|b| b.room.as_ref().is_some_and(|r| r.seats.len() == 2)));
    (a, b, code)
}

#[test]
fn two_players_see_the_same_game_and_one_comes_back() {
    let url = relay();
    let (mut a, mut b, code) = pair(&url);
    let secret = b.room.as_ref().unwrap().secret;
    b.link.send(ToRelay::Start);
    a.link.send(ToRelay::Start);
    until(&mut [&mut a, &mut b], "le départ", |b| b.iter().all(|b| b.turn > 3));
    a.march(0, 40_000, 40_000);
    b.march(1, 45_000, 45_000);
    // Les unités d'un autre : sans effet.
    b.march(0, 10_000, 10_000);
    until(&mut [&mut a, &mut b], "deux secondes", |b| b.iter().all(|b| b.turn > 25));

    let from = b.turn;
    let world = b.world.take();
    drop(b);
    until(&mut [&mut a], "le départ de b", |b| !b[0].room.as_ref().unwrap().seats[1].online);
    a.march(0, 30_000, 60_000);
    until(&mut [&mut a], "deux secondes sans lui", |b| b[0].turn > from + 20);

    // Il revient avec sa partie en mémoire, et un autre avec le même billet mais tout à rejouer.
    let back = |from| Entry::Back(Ticket { code: code.clone(), secret, from });
    let mut same = Bot::new(&url, "1", back(from));
    (same.world, same.turn) = (world, from);
    until(&mut [&mut a, &mut same], "son retour", |b| b[1].turn > 60);
    let mut fresh = Bot::new(&url, "1", back(0));
    until(&mut [&mut a, &mut fresh], "tout rejouer", |b| b[1].turn > 80);

    let last = a.turn.max(fresh.turn) + 5;
    until(&mut [&mut a], "a au tour final", |b| b[0].turn >= last);
    until(&mut [&mut fresh], "b au tour final", |b| b[0].turn >= a.turn);
    while a.turn < fresh.turn {
        until(&mut [&mut a], "a rattrape", |b| b[0].turn >= fresh.turn);
    }
    assert!(!a.desync && !fresh.desync);
    assert!(a.world.as_ref().unwrap().units.iter().any(|u| u.goal.is_some()));
}

#[test]
fn the_table_hears_what_is_said() {
    let (mut a, mut b, _) = pair(&relay());
    let all = |b: &[&mut Bot], n: usize| b.iter().all(|b| b.said.len() == n);
    b.link.send(ToRelay::Say(" 11\n".into()));
    until(&mut [&mut a, &mut b], "un mot", |b| all(b, 1));
    assert_eq!(a.said[0], (1, "11".to_owned()));
    // Rien, puis trop long, puis trop vite.
    std::thread::sleep(Duration::from_millis(400));
    for words in ["  ", &"é".repeat(500), "encore"] {
        b.link.send(ToRelay::Say(words.into()));
    }
    a.link.send(ToRelay::Say("fini".into()));
    until(&mut [&mut a, &mut b], "la suite", |b| all(b, 3));
    std::thread::sleep(Duration::from_millis(200));
    a.pump();
    let long: Vec<usize> = a.said.iter().filter(|s| s.0 == 1).map(|s| s.1.chars().count()).collect();
    assert_eq!(long, [2, net::WORDS_MAX]);
}

#[test]
fn a_disagreement_is_noticed() {
    let (mut a, mut b, _) = pair(&relay());
    a.link.send(ToRelay::Start);
    until(&mut [&mut a, &mut b], "le départ", |b| b.iter().all(|b| b.turn > 1));
    b.world.as_mut().unwrap().units[3].x += 1;
    until(&mut [&mut a, &mut b], "l'alerte", |b| b.iter().all(|b| b.desync));
}

/// Avec tant d'ordinateurs. Le relais corrige le nombre de joueurs et la taille de l'île.
fn with_bots(bots: u8) -> Setup {
    let mut setup = setup();
    setup.rules.bots = bots;
    setup
}

#[test]
fn computers_fill_the_table() {
    let url = relay();
    let (mut a, mut b, code) = pair(&url);
    let seen = |b: &[&mut Bot], players: u8, bots: u8, size| {
        b.iter().all(|b| {
            let setup = &b.room.as_ref().unwrap().setup;
            (setup.players, setup.rules.bots, setup.size) == (players, bots, size)
        })
    };
    // Trois ne tiennent pas sur la petite île : elle s'agrandit. Un seul des deux règle la partie.
    b.link.send(ToRelay::Setup(with_bots(2)));
    a.link.send(ToRelay::Setup(with_bots(1)));
    until(&mut [&mut a, &mut b], "un ordinateur", |b| seen(b, 3, 1, MapSize::Medium));
    // Un ami arrive : l'ordinateur se pousse. Trop demander n'en donne que ce qui tient.
    let mut c = Bot::new(&url, "1", Entry::Join(code));
    until(&mut [&mut a, &mut b, &mut c], "un ami de plus", |b| b[2].room.is_some() && seen(b, 4, 1, MapSize::Large));
    a.link.send(ToRelay::Setup(Setup { seed: "TISON".into(), ..with_bots(200) }));
    until(&mut [&mut a, &mut b, &mut c], "une autre île", |b| {
        b[2].room.as_ref().unwrap().setup.seed == "TISON" && seen(b, 4, 1, MapSize::Large)
    });
    drop(c);
    until(&mut [&mut a, &mut b], "son départ", |b| seen(b, 3, 1, MapSize::Large));
    a.link.send(ToRelay::Start);
    until(&mut [&mut a, &mut b], "le départ", |b| b.iter().all(|b| b.turn > 3));
    let map = &a.world.as_ref().unwrap().map;
    assert_eq!((map.starts.len(), map.setup.first_bot()), (3, 2));
}

#[test]
fn doors_stay_closed_when_they_should() {
    let url = relay();
    let refused = |version: &str, entry| {
        let mut bot = Bot::new(&url, version, entry);
        until(&mut [&mut bot], "un refus", |b| b[0].refused.is_some());
        bot.refused.unwrap()
    };
    assert_eq!(refused("1", Entry::Join("ZZZZZ".into())), Refusal::Unknown);
    let (mut a, mut b, code) = pair(&url);
    a.link.send(ToRelay::Setup(with_bots(2)));
    until(&mut [&mut a, &mut b], "la table pleine", |b| b[1].room.as_ref().unwrap().setup.players == 4);
    assert_eq!(refused("1", Entry::Join(code.clone())), Refusal::Full);
    let forged = Ticket { code: code.clone(), secret: 1, from: 0 };
    assert_eq!(refused("1", Entry::Back(forged)), Refusal::Unknown);
    a.link.send(ToRelay::Setup(Setup { size: MapSize::Large, ..setup() }));
    until(&mut [&mut a, &mut b], "la grande île", |b| b[1].room.as_ref().unwrap().setup.size == MapSize::Large);
    assert_eq!(refused("2", Entry::Join(code.clone())), Refusal::Version);
    a.link.send(ToRelay::Start);
    until(&mut [&mut a, &mut b], "le départ", |b| b[0].world.is_some());
    assert_eq!(refused("1", Entry::Join(code)), Refusal::Started);
}
