//! Le fil tendu jusqu'à la table, que l'on soit l'hôte ou l'invité. Il vit sur ses propres fils d'exécution : le jeu ne
//! l'attend jamais.

use std::sync::mpsc::{Receiver, Sender, TryRecvError, channel};
use std::time::{Duration, Instant};

use anyhow::{Context, Result};
use iroh::endpoint::VarInt;
use iroh::{Endpoint, EndpointAddr};
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};
use tokio::time::timeout;

use crate::{Door, Entry, FromHost, HISTORY_MAX, Hello, PROTOCOL, Reach, Refusal, ToHost, Who, code, host, pack, unpack, wire};

/// Ce que l'on dit en raccrochant pour de bon.
pub(crate) const BYE: u32 = 1;
/// Trouver un hôte à l'autre bout du monde prend quelques secondes.
const PATIENCE: Duration = Duration::from_secs(20);

pub enum News {
    Message(FromHost),
    /// Chez l'hôte seulement : où ses amis peuvent le trouver.
    Door(Door),
    /// Plus rien ne viendra de ce lien.
    Lost,
}

/// Le bout du fil qui n'est pas dans le jeu.
pub(crate) struct Wire {
    pub orders: UnboundedReceiver<ToHost>,
    news: Sender<News>,
}

impl Wire {
    pub fn tell(&self, news: News) {
        let _ = self.news.send(news);
    }
}

pub struct Link {
    out: UnboundedSender<ToHost>,
    news: Receiver<News>,
    lost: bool,
}

impl Link {
    pub fn open(reach: Reach, version: &str, who: Who, entry: Entry) -> Self {
        let (out, orders) = unbounded_channel();
        let (tell, news) = channel();
        let version = version.to_owned();
        let wire = Wire { orders, news: tell };
        let body = move || {
            let rt = match tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build() {
                Ok(rt) => rt,
                Err(e) => return tracing::warn!("réseau : {e}"),
            };
            rt.block_on(async {
                match entry {
                    Entry::Create(setup) => host::run(version, who, setup, reach, wire).await,
                    Entry::Join(code) => join(version, who, (code, None), reach, wire).await,
                    Entry::Back(t) => join(version, who, (t.code, Some((t.secret, t.from))), reach, wire).await,
                }
            });
            rt.shutdown_timeout(Duration::from_millis(500));
        };
        if let Err(e) = std::thread::Builder::new().name("réseau".into()).spawn(body) {
            tracing::warn!("réseau : {e}");
        }
        Self { out, news, lost: false }
    }

    pub fn send(&self, message: ToHost) {
        let _ = self.out.send(message);
    }

    /// Raccroche, et laisse partir l'au revoir : après cela, le jeu se ferme.
    pub fn hang_up(self) {
        let Self { out, news, .. } = self;
        drop(out);
        let late = Instant::now() + Duration::from_millis(1500);
        while news.recv_timeout(late.saturating_duration_since(Instant::now())).is_ok() {}
    }

    /// La prochaine nouvelle, s'il y en a une. `Lost` ne vient qu'une fois.
    pub fn poll(&mut self) -> Option<News> {
        match self.news.try_recv() {
            Ok(news) => Some(news),
            Err(TryRecvError::Empty) => None,
            Err(TryRecvError::Disconnected) if self.lost => None,
            Err(TryRecvError::Disconnected) => {
                self.lost = true;
                Some(News::Lost)
            }
        }
    }
}

/// L'invité : il trouve l'hôte, se présente, puis fait passer les messages. À la coupure, c'est au jeu de revenir.
async fn join(
    version: String,
    Who { name, relic }: Who,
    (code, back): (String, Option<(u64, u32)>),
    reach: Reach,
    mut wire: Wire,
) {
    let keys = code::keys(&code).await;
    let host = match &reach {
        Reach::Here(Some(at)) => (**at).clone(),
        _ => keys.secret.public().into(),
    };
    let hello = Hello { protocol: PROTOCOL, version, pass: keys.pass, name, relic, back };
    let endpoint = match wire::open(&reach, wire::throwaway(), true).await {
        Ok(endpoint) => endpoint,
        Err(e) => return tracing::warn!("pas de réseau : {e:#}"),
    };
    match meet(&endpoint, host, &hello, &mut wire).await {
        Ok(Some(call)) => {
            if let Err(e) = talk(call, &mut wire).await {
                tracing::warn!("la ligne est coupée : {e:#}");
            }
        }
        // Le jeu a renoncé.
        Ok(None) => {}
        // Personne au bout du fil : le code est faux, ou la partie est fermée.
        Err(e) => {
            tracing::warn!("pas d'hôte : {e:#}");
            if hello.back.is_none() {
                wire.tell(News::Message(FromHost::Refused(Refusal::Unknown)));
            }
        }
    }
    let _ = timeout(Duration::from_secs(1), endpoint.close()).await;
}

type Call = (iroh::endpoint::Connection, iroh::endpoint::SendStream, iroh::endpoint::RecvStream);

async fn meet(endpoint: &Endpoint, host: EndpointAddr, hello: &Hello, wire: &mut Wire) -> Result<Option<Call>> {
    let call = async {
        let call = endpoint.connect(host, wire::ALPN).await?;
        let (mut out, input) = call.open_bi().await?;
        wire::write(&mut out, &pack(hello)).await?;
        anyhow::Ok((call, out, input))
    };
    tokio::select! {
        met = timeout(PATIENCE, call) => met.context("trop long")?.map(Some),
        // Ce que l'on dit avant d'être assis ne compte pas.
        () = async { while wire.orders.recv().await.is_some() {} } => Ok(None),
    }
}

async fn talk((call, mut out, mut input): Call, wire: &mut Wire) -> Result<()> {
    // Lire une trame ne supporte pas d'être interrompu : une autre tâche s'en charge.
    let news = wire.news.clone();
    let mut reader = tokio::spawn(async move {
        loop {
            let bytes = wire::read(&mut input, HISTORY_MAX).await?;
            let _ = news.send(News::Message(unpack(&bytes).context("message illisible")?));
        }
    });
    loop {
        tokio::select! {
            message = wire.orders.recv() => match message {
                Some(message) => wire::write(&mut out, &pack(&message)).await?,
                None => {
                    reader.abort();
                    call.close(VarInt::from_u32(BYE), b"au revoir");
                    return Ok(());
                }
            },
            done = &mut reader => return done?,
        }
    }
}
