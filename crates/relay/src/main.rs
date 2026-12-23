use anyhow::Result;
use relay::Relay;
use tokio::net::TcpListener;
use tracing_subscriber::fmt;

#[tokio::main]
async fn main() -> Result<()> {
    fmt().init();
    let address = std::env::var("HEXAEON_RELAY_LISTEN").unwrap_or_else(|_| "127.0.0.1:8787".into());
    let door = TcpListener::bind(&address).await?;
    tracing::info!("le relais écoute sur {}", door.local_addr()?);
    tokio::select! {
        done = Relay::default().serve(door) => done,
        _ = tokio::signal::ctrl_c() => Ok(()),
    }
}
