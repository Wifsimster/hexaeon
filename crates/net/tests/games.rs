use std::time::{Duration, Instant};

use net::{CHECK_EVERY, Door, EndpointAddr, Entry, FromHost, Link, News, Reach, Refusal, Room, Ticket, ToHost, Who};
use sim::{Command, MapSize, Order, Relic, Setup, TICKS_PER_TURN, Walk, World};

fn setup() -> Setup {
    Setup::new("BRAISE", MapSize::Small, 2)
}

/// Un joueur sans écran : il reçoit les tours et calcule sa partie comme le vrai jeu.
struct Bot {
    link: Link,
    /// Où le trouver, si c'est l'hôte.
    at: Option<Box<EndpointAddr>>,
    room: Option<Room>,
    world: Option<World>,
    turn: u32,
    desync: bool,
    refused: Option<Refusal>,
    said: Vec<(u8, String)>,
    lost: bool,
}

impl Bot {
    fn new(at: Option<&EndpointAddr>, version: &str, entry: Entry) -> Self {
        Self::with(None, at, version, entry)
    }

    fn with(relic: Option<Relic>, at: Option<&EndpointAddr>, version: &str, entry: Entry) -> Self {
        let link = Link::open(Reach::Here(at.cloned().map(Box::new)), version, Who { name: "Bot".into(), relic }, entry);
        let (at, said) = (None, Vec::new());
        Self { link, at, room: None, world: None, turn: 0, desync: false, refused: None, said, lost: false }
    }

    fn play(&mut self, orders: &[Order]) {
        let world = self.world.as_mut().unwrap();
        for k in 0..TICKS_PER_TURN {
            world.step(if k == 0 { orders } else { &[] });
        }
        self.turn += 1;
        if self.turn.is_multiple_of(CHECK_EVERY) {
            self.link.send(ToHost::Check { turn: self.turn, hash: world.hash() });
        }
    }

    fn pump(&mut self) {
        while let Some(news) = self.link.poll() {
            match news {
                News::Lost => self.lost = true,
                News::Door(Door::Open { at, .. }) => self.at = Some(at),
                News::Door(Door::Shut) => panic!("pas de réseau"),
                News::Message(FromHost::Room(room)) => self.room = Some(room),
                News::Message(FromHost::Said { player, words }) => self.said.push((player, words)),
                News::Message(FromHost::Start(setup)) => self.world = self.world.take().or_else(|| Some(World::new(&setup))),
                News::Message(FromHost::Turn(orders)) => self.play(&orders),
                News::Message(FromHost::History { until, turns }) => {
                    let mut turns = turns.into_iter().peekable();
                    while self.turn < until {
                        let orders = turns.next_if(|(t, _)| *t == self.turn).map(|(_, o)| o).unwrap_or_default();
                        self.play(&orders);
                    }
                }
                News::Message(FromHost::Desync(_)) => self.desync = true,
                News::Message(FromHost::Refused(why)) => self.refused = Some(why),
            }
        }
    }

    fn march(&self, player: usize, x: i32, z: i32) {
        // Chacun naît avec un foyer et huit personnes.
        let first = player as u32 * 9 + 1;
        let units = (first..first + 8).collect();
        self.link.send(ToHost::Command(Command::Move { units, x, z, how: Walk::Go, after: false }));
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

/// Un hôte et son invité, l'adresse et le code pour en faire entrer d'autres.
fn pair() -> (Bot, Bot, EndpointAddr, String) {
    let mut a = Bot::new(None, "1", Entry::Create(setup()));
    until(&mut [&mut a], "le salon", |b| b[0].room.is_some() && b[0].at.is_some());
    let (at, code) = (*a.at.clone().unwrap(), a.room.as_ref().unwrap().code.clone());
    let mut b = Bot::new(Some(&at), "1", Entry::Join(code.clone()));
    until(&mut [&mut a, &mut b], "deux joueurs", |b| b.iter().all(|b| b.room.as_ref().is_some_and(|r| r.seats.len() == 2)));
    (a, b, at, code)
}

/// L'ordinateur mène-t-il le village de l'invité ?
fn led(bot: &Bot) -> bool {
    bot.world.as_ref().unwrap().bots.iter().any(|b| b.player == 1)
}

#[test]
fn two_players_see_the_same_game_and_one_comes_back() {
    let (mut a, mut b, at, code) = pair();
    let secret = b.room.as_ref().unwrap().secret;
    b.link.send(ToHost::Start);
    a.link.send(ToHost::Start);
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
    assert!(led(&a));

    // Il revient avec sa partie en mémoire, et un autre avec le même billet mais tout à rejouer.
    let back = |from| Entry::Back(Ticket { code: code.clone(), secret, from });
    let mut same = Bot::new(Some(&at), "1", back(from));
    (same.world, same.turn) = (world, from);
    until(&mut [&mut a, &mut same], "son retour", |b| b[1].turn > 60 && !led(b[0]) && !led(b[1]));
    let mut fresh = Bot::new(Some(&at), "1", back(0));
    until(&mut [&mut a, &mut fresh], "tout rejouer", |b| b[1].turn > 80);

    let last = a.turn.max(fresh.turn) + 5;
    until(&mut [&mut a], "a au tour final", |b| b[0].turn >= last);
    until(&mut [&mut fresh], "b au tour final", |b| b[0].turn >= a.turn);
    while a.turn < fresh.turn {
        until(&mut [&mut a], "a rattrape", |b| b[0].turn >= fresh.turn);
    }
    assert!(!a.desync && !fresh.desync && !led(&a) && !led(&fresh));
    assert!(a.world.as_ref().unwrap().units.iter().any(|u| u.goal.is_some()));
}

#[test]
fn the_table_hears_what_is_said() {
    let (mut a, mut b, ..) = pair();
    let all = |b: &[&mut Bot], n: usize| b.iter().all(|b| b.said.len() == n);
    b.link.send(ToHost::Say(" 11\n".into()));
    until(&mut [&mut a, &mut b], "un mot", |b| all(b, 1));
    assert_eq!(a.said[0], (1, "11".to_owned()));
    // Rien, puis trop long, puis trop vite.
    std::thread::sleep(Duration::from_millis(400));
    for words in ["  ", &"é".repeat(500), "encore"] {
        b.link.send(ToHost::Say(words.into()));
    }
    a.link.send(ToHost::Say("fini".into()));
    until(&mut [&mut a, &mut b], "la suite", |b| all(b, 3));
    std::thread::sleep(Duration::from_millis(200));
    a.pump();
    let long: Vec<usize> = a.said.iter().filter(|s| s.0 == 1).map(|s| s.1.chars().count()).collect();
    assert_eq!(long, [2, net::WORDS_MAX]);
}

#[test]
fn a_disagreement_is_noticed() {
    let (mut a, mut b, ..) = pair();
    a.link.send(ToHost::Start);
    until(&mut [&mut a, &mut b], "le départ", |b| b.iter().all(|b| b.turn > 1));
    b.world.as_mut().unwrap().units[3].x += 1;
    until(&mut [&mut a, &mut b], "l'alerte", |b| b.iter().all(|b| b.desync));
}

/// Avec tant d'ordinateurs. La table corrige le nombre de joueurs et la taille de l'île.
fn with_bots(bots: u8) -> Setup {
    let mut setup = setup();
    setup.rules.bots = bots;
    setup
}

#[test]
fn computers_fill_the_table() {
    let (mut a, mut b, at, code) = pair();
    let seen = |b: &[&mut Bot], players: u8, bots: u8, size| {
        b.iter().all(|b| {
            let setup = &b.room.as_ref().unwrap().setup;
            (setup.players, setup.rules.bots, setup.size) == (players, bots, size)
        })
    };
    // Trois ne tiennent pas sur la petite île : elle s'agrandit. Un seul des deux règle la partie.
    b.link.send(ToHost::Setup(with_bots(2)));
    a.link.send(ToHost::Setup(with_bots(1)));
    until(&mut [&mut a, &mut b], "un ordinateur", |b| seen(b, 3, 1, MapSize::Medium));
    // Un ami arrive : l'ordinateur se pousse. Trop demander n'en donne que ce qui tient.
    let mut c = Bot::new(Some(&at), "1", Entry::Join(code));
    until(&mut [&mut a, &mut b, &mut c], "un ami de plus", |b| b[2].room.is_some() && seen(b, 4, 1, MapSize::Large));
    a.link.send(ToHost::Setup(Setup { seed: "TISON".into(), ..with_bots(200) }));
    until(&mut [&mut a, &mut b, &mut c], "une autre île", |b| {
        b[2].room.as_ref().unwrap().setup.seed == "TISON" && seen(b, 4, 1, MapSize::Large)
    });
    drop(c);
    until(&mut [&mut a, &mut b], "son départ", |b| seen(b, 3, 1, MapSize::Large));
    a.link.send(ToHost::Start);
    until(&mut [&mut a, &mut b], "le départ", |b| b.iter().all(|b| b.turn > 3));
    let map = &a.world.as_ref().unwrap().map;
    assert_eq!((map.starts.len(), map.setup.first_bot()), (3, 2));
}

/// Ce que l'on répond à qui frappe.
fn refused(at: &EndpointAddr, version: &str, entry: Entry) -> Refusal {
    let mut bot = Bot::new(Some(at), version, entry);
    until(&mut [&mut bot], "un refus", |b| b[0].refused.is_some());
    bot.refused.unwrap()
}

#[test]
fn doors_stay_closed_when_they_should() {
    let (mut a, mut b, at, code) = pair();
    assert_eq!(refused(&at, "1", Entry::Join("ZZZZZZ".into())), Refusal::Unknown);
    a.link.send(ToHost::Setup(with_bots(2)));
    until(&mut [&mut a, &mut b], "la table pleine", |b| b[1].room.as_ref().unwrap().setup.players == 4);
    assert_eq!(refused(&at, "1", Entry::Join(code.clone())), Refusal::Full);
    let forged = Ticket { code: code.clone(), secret: 1, from: 0 };
    assert_eq!(refused(&at, "1", Entry::Back(forged)), Refusal::Unknown);
    a.link.send(ToHost::Setup(Setup { size: MapSize::Large, ..setup() }));
    until(&mut [&mut a, &mut b], "la grande île", |b| b[1].room.as_ref().unwrap().setup.size == MapSize::Large);
    assert_eq!(refused(&at, "2", Entry::Join(code.clone())), Refusal::Version);
    a.link.send(ToHost::Start);
    until(&mut [&mut a, &mut b], "le départ", |b| b[0].world.is_some());
    assert_eq!(refused(&at, "1", Entry::Join(code)), Refusal::Started);
}

#[test]
fn a_friend_takes_over_a_village_left_behind() {
    let (mut a, mut b, at, code) = pair();
    a.link.send(ToHost::Start);
    until(&mut [&mut a, &mut b], "le départ", |b| b.iter().all(|b| b.turn > 3));
    // Personne ne peut confier le village d'un autre à l'ordinateur, ni le sien.
    b.link.send(ToHost::Command(Command::Lead { on: true }));
    let then = a.turn;
    until(&mut [&mut a, &mut b], "une seconde", |b| b[0].turn > then + 10);
    assert!(!led(&a));
    drop(b);
    until(&mut [&mut a], "la relève", |b| led(b[0]));
    let mut c = Bot::new(Some(&at), "1", Entry::Join(code));
    until(&mut [&mut a, &mut c], "un autre joueur", |b| b[1].world.is_some() && b.iter().all(|b| !led(b)));
    assert_eq!(c.room.as_ref().unwrap().you, 1);
    let last = a.turn + 2 * CHECK_EVERY;
    until(&mut [&mut a, &mut c], "la même partie", |b| b.iter().all(|b| b.turn > last));
    assert!(!a.desync && !c.desync);
}

#[test]
fn the_host_says_goodbye() {
    let (mut a, mut b, ..) = pair();
    a.link.send(ToHost::Start);
    until(&mut [&mut a, &mut b], "le départ", |b| b.iter().all(|b| b.turn > 3));
    drop(a);
    until(&mut [&mut b], "l'au revoir", |b| b[0].lost);
    assert_eq!(b.refused, Some(Refusal::HostLeft));
}

/// Chacun apporte un village d'autrefois, et tous retrouvent les mêmes ruines. Un faux souvenir vaut un oubli.
#[test]
fn everyone_brings_a_village_of_old() {
    let mine = Relic { seed: "ANCIEN".into(), age: 3, won: true, ..Relic::lost("ANCIEN", 7) };
    let mut a = Bot::with(Some(mine.clone()), None, "1", Entry::Create(setup()));
    until(&mut [&mut a], "le salon", |b| b[0].room.is_some() && b[0].at.is_some());
    let (at, code) = (*a.at.clone().unwrap(), a.room.as_ref().unwrap().code.clone());
    let mut b = Bot::with(Some(Relic { age: 99, ..mine.clone() }), Some(&at), "1", Entry::Join(code));
    until(&mut [&mut a, &mut b], "deux joueurs", |b| b.iter().all(|b| b.room.as_ref().is_some_and(|r| r.seats.len() == 2)));
    // L'hôte change d'île : les souvenirs suivent.
    a.link.send(ToHost::Setup(Setup { seed: "TISON".into(), ..setup() }));
    let moved = |b: &&mut Bot| b.room.as_ref().is_some_and(|r| r.setup.seed == "TISON");
    until(&mut [&mut a, &mut b], "l'autre île", |b| b.iter().all(moved));
    a.link.send(ToHost::Start);
    until(&mut [&mut a, &mut b], "un premier contrôle", |b| b.iter().all(|b| b.turn > CHECK_EVERY + 5));
    for bot in [&a, &b] {
        let world = bot.world.as_ref().unwrap();
        assert!(!bot.desync && world.ruins.len() == 2);
        assert_eq!(world.map.setup.relics, [mine.clone(), Relic::lost("TISON", 1)]);
    }
}
