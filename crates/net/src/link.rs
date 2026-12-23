//! Le fil tendu jusqu'au relais. Il vit sur son propre fil d'exécution : le jeu ne l'attend jamais.

use std::sync::mpsc::{Receiver, Sender, TryRecvError, channel};
use std::time::Duration;

use anyhow::{Context, Result, ensure};
use futures_util::{SinkExt, StreamExt};
use tokio::sync::mpsc::{UnboundedReceiver, UnboundedSender, unbounded_channel};
use tokio::time::timeout;
use tokio_tungstenite::connect_async;
use tokio_tungstenite::tungstenite::Message;

use crate::{Entry, FromRelay, PROTOCOL, ToRelay, clean_name, pack, unpack};

/// Le relais écrit au moins toutes les dix secondes : passé ce délai, la ligne est coupée.
const SILENCE: Duration = Duration::from_secs(25);
const PATIENCE: Duration = Duration::from_secs(8);

pub enum News {
    Message(FromRelay),
    /// Plus rien ne viendra de ce lien.
    Lost,
}

pub struct Link {
    out: UnboundedSender<ToRelay>,
    news: Receiver<FromRelay>,
    lost: bool,
}

impl Link {
    pub fn open(url: &str, version: &str, name: &str, entry: Entry) -> Self {
        let (out, orders) = unbounded_channel();
        let (tell, news) = channel();
        let hello = ToRelay::Hello { protocol: PROTOCOL, version: version.into(), name: clean_name(name), entry };
        let url = url.to_owned();
        let body = move || {
            let rt = tokio::runtime::Builder::new_current_thread().enable_all().build();
            let done = rt.map_err(Into::into).and_then(|rt| rt.block_on(run(&url, hello, orders, &tell)));
            if let Err(e) = done {
                tracing::warn!("relais : {e:#}");
            }
        };
        if let Err(e) = std::thread::Builder::new().name("relais".into()).spawn(body) {
            tracing::warn!("relais : {e}");
        }
        Self { out, news, lost: false }
    }

    pub fn send(&self, message: ToRelay) {
        let _ = self.out.send(message);
    }

    /// La prochaine nouvelle, s'il y en a une. `Lost` ne vient qu'une fois.
    pub fn poll(&mut self) -> Option<News> {
        match self.news.try_recv() {
            Ok(message) => Some(News::Message(message)),
            Err(TryRecvError::Empty) => None,
            Err(TryRecvError::Disconnected) if self.lost => None,
            Err(TryRecvError::Disconnected) => {
                self.lost = true;
                Some(News::Lost)
            }
        }
    }
}

async fn run(url: &str, hello: ToRelay, mut orders: UnboundedReceiver<ToRelay>, tell: &Sender<FromRelay>) -> Result<()> {
    ensure!(url.starts_with("wss://") || local(url), "le relais doit être chiffré");
    #[expect(deprecated, reason = "aws-lc demande un compilateur C de plus, pour un simple jeu")]
    let _ = rustls::crypto::ring::default_provider().install_default();
    let (mut socket, _) = timeout(PATIENCE, connect_async(url)).await.context("le relais ne répond pas")??;
    socket.send(Message::binary(pack(&hello))).await?;
    loop {
        tokio::select! {
            order = orders.recv() => match order {
                Some(order) => socket.send(Message::binary(pack(&order))).await?,
                // Le jeu a lâché le lien.
                None => return Ok(socket.close(None).await?),
            },
            message = timeout(SILENCE, socket.next()) => match message.context("plus de nouvelles")? {
                Some(Ok(Message::Binary(bytes))) => {
                    let message = unpack(&bytes).context("message illisible")?;
                    if tell.send(message).is_err() {
                        return Ok(socket.close(None).await?);
                    }
                }
                Some(Ok(Message::Close(_))) | None => return Ok(()),
                Some(Ok(_)) => {}
                Some(Err(e)) => return Err(e.into()),
            },
        }
    }
}

fn local(url: &str) -> bool {
    ["ws://127.0.0.1:", "ws://localhost:"].iter().any(|home| url.starts_with(home))
}
