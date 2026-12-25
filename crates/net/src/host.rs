//! L'hôte : il tient la table, ouvre la porte et fait entrer les amis. Il joue par le même chemin qu'eux, sans le réseau.

use std::sync::Arc;
use std::time::Duration;

use anyhow::{Context, Result, bail};
use iroh::Endpoint;
use iroh::endpoint::{Connection, ConnectionError, Incoming, RecvStream, SendStream, VarInt};
use sim::{Setup, TURN_MS};
use tokio::sync::Semaphore;
use tokio::sync::mpsc::{Receiver, Sender, channel};
use tokio::time::{MissedTickBehavior, interval, sleep, timeout};

use crate::link::{BYE, Wire};
use crate::table::{BACKLOG, Frame, Table, frame};
use crate::{Door, FromHost, Hello, MESSAGE_MAX, News, PROTOCOL, Reach, Refusal, ToHost, code, unpack, wire};

/// Ceux que l'on écoute à la fois : trois amis, et de quoi en voir revenir quelques-uns.
const GUESTS: usize = 12;
const PATIENCE: Duration = Duration::from_secs(10);
/// La ligne de l'hôte. Celles des invités viennent après.
const MINE: u64 = 0;

/// Ce que les lignes racontent à la table.
enum Heard {
    Door(Door, Option<Endpoint>),
    Hello(u64, Hello, Sender<Frame>),
    Message(u64, ToHost),
    Gone(u64, bool),
}

pub(crate) async fn run(version: String, name: String, setup: Setup, reach: Reach, mut me: Wire) {
    let code = code::random();
    let (out, mut inbox) = channel(BACKLOG);
    let mut table = Table::new(&code, &version, setup, &name, (MINE, out));
    let (tell, mut heard) = channel(1024);
    tokio::spawn(listen(reach, code, tell));
    let mut door = None;
    let mut beat = interval(Duration::from_millis(TURN_MS));
    beat.set_missed_tick_behavior(MissedTickBehavior::Burst);
    loop {
        tokio::select! {
            message = me.orders.recv() => match message {
                Some(message) => table.hear(MINE, message),
                // Le jeu a lâché le lien.
                None => break,
            },
            Some(bytes) = inbox.recv() => {
                if let Some(message) = unpack(&bytes) {
                    me.tell(News::Message(message));
                }
            }
            Some(heard) = heard.recv() => match heard {
                Heard::Door(seen, endpoint) => {
                    door = endpoint;
                    me.tell(News::Door(seen));
                }
                Heard::Hello(line, hello, out) => {
                    if let Err(why) = table.enter(&hello, (line, out.clone())) {
                        let _ = out.try_send(frame(&FromHost::Refused(why)));
                    }
                }
                Heard::Message(line, message) => table.hear(line, message),
                Heard::Gone(line, bye) => table.leave(line, bye),
            },
            due = beat.tick() => {
                // Au réveil d'une machine endormie, on ne rejoue pas la nuit.
                if due.elapsed() > Duration::from_secs(3) {
                    beat.reset();
                }
                if table.started {
                    table.beat();
                }
            }
        }
    }
    table.tell(&FromHost::Refused(Refusal::HostLeft));
    drop(table);
    if let Some(endpoint) = door {
        // Le temps que l'au revoir parte.
        sleep(Duration::from_millis(400)).await;
        let _ = timeout(Duration::from_secs(1), endpoint.close()).await;
    }
}

/// Ouvre la porte, vérifie que l'on peut la trouver, puis accueille.
async fn listen(reach: Reach, code: String, tell: Sender<Heard>) {
    let keys = code::keys(&code).await;
    let endpoint = match wire::open(&reach, keys.secret, true).await {
        Ok(endpoint) => endpoint,
        Err(e) => {
            tracing::warn!("pas de réseau : {e:#}");
            let _ = tell.send(Heard::Door(Door::Shut, None)).await;
            return;
        }
    };
    tokio::spawn(greet(endpoint.clone(), keys.pass, tell.clone()));
    let world = match reach {
        Reach::Here(_) => true,
        Reach::World => timeout(Duration::from_secs(15), endpoint.online()).await.is_ok() && probe(&endpoint).await,
    };
    let _ = tell.send(Heard::Door(Door::Open { world, at: Box::new(endpoint.addr()) }, Some(endpoint))).await;
}

/// Se cherche soi-même comme le ferait un ami : on ne montre le code que s'il marche.
async fn probe(endpoint: &Endpoint) -> bool {
    for _ in 0..5 {
        let attempt = async {
            let friend = wire::open(&Reach::World, wire::throwaway(), false).await?;
            let found = friend.connect(endpoint.id(), wire::ALPN).await;
            if let Ok(line) = &found {
                line.close(VarInt::from_u32(0), b"essai");
            }
            friend.close().await;
            anyhow::Ok(found.map(drop)?)
        };
        match timeout(Duration::from_secs(8), attempt).await {
            Ok(Ok(())) => return true,
            Ok(Err(e)) => tracing::debug!("pas encore joignable : {e:#}"),
            Err(_) => tracing::debug!("pas encore joignable"),
        }
        sleep(Duration::from_secs(1)).await;
    }
    false
}

async fn greet(endpoint: Endpoint, pass: [u8; 16], tell: Sender<Heard>) {
    let places = Arc::new(Semaphore::new(GUESTS));
    let mut line = MINE;
    while let Some(guest) = endpoint.accept().await {
        line += 1;
        let Ok(place) = places.clone().try_acquire_owned() else {
            guest.refuse();
            continue;
        };
        let tell = tell.clone();
        tokio::spawn(async move {
            if let Err(e) = serve(line, guest, pass, &tell).await {
                tracing::debug!("ligne {line} : {e:#}");
            }
            drop(place);
        });
    }
}

async fn serve(line: u64, guest: Incoming, pass: [u8; 16], tell: &Sender<Heard>) -> Result<()> {
    let hello = async {
        let call = guest.await?;
        let (out, mut input) = call.accept_bi().await?;
        let first = wire::read(&mut input, MESSAGE_MAX).await?;
        anyhow::Ok((call, out, input, first))
    };
    let (call, out, input, first) = timeout(PATIENCE, hello).await.context("parti sans un mot")??;
    // Une autre version ne se présente peut-être pas comme nous : on le lui dit, au lieu de lui raccrocher au nez.
    let hello = unpack(&first).unwrap_or(Hello { protocol: PROTOCOL + 1, pass, ..Hello::default() });
    let (send, inbox) = channel(BACKLOG);
    if hello.pass != pass {
        let _ = send.try_send(frame(&FromHost::Refused(Refusal::Unknown)));
        drop(send);
        write(out, inbox, call).await;
        bail!("il ne connaît pas le code");
    }
    tell.send(Heard::Hello(line, hello, send)).await?;
    let writer = tokio::spawn(write(out, inbox, call.clone()));
    let done = read(line, input, tell).await;
    let bye = matches!(call.closed().await, ConnectionError::ApplicationClosed(why) if why.error_code == VarInt::from_u32(BYE));
    writer.abort();
    let _ = tell.send(Heard::Gone(line, bye)).await;
    done
}

async fn read(line: u64, mut input: RecvStream, tell: &Sender<Heard>) -> Result<()> {
    loop {
        let bytes = wire::read(&mut input, MESSAGE_MAX).await?;
        tell.send(Heard::Message(line, unpack(&bytes).context("message illisible")?)).await?;
    }
}

/// Tant que la table garde cette ligne. Quand elle la lâche, on laisse partir ce qui reste, puis on raccroche.
async fn write(mut out: SendStream, mut inbox: Receiver<Frame>, call: Connection) {
    while let Some(bytes) = inbox.recv().await {
        if !matches!(timeout(PATIENCE, wire::write(&mut out, &bytes)).await, Ok(Ok(()))) {
            break;
        }
    }
    let _ = out.finish();
    let _ = timeout(Duration::from_secs(2), out.stopped()).await;
    call.close(VarInt::from_u32(0), b"");
}
