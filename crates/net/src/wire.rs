//! Une trame : sa longueur sur quatre octets, puis le message. Et de quoi ouvrir la ligne.

use std::time::Duration;

use anyhow::{Result, ensure};
use iroh::endpoint::{IdleTimeout, QuicTransportConfig, RecvStream, SendStream, VarInt, presets};
use iroh::{Endpoint, RelayMode, SecretKey};
use iroh_mdns_address_lookup::MdnsAddressLookup;

use crate::Reach;

/// Ne change jamais : c'est le premier message qui compare les versions, pour pouvoir l'expliquer.
pub(crate) const ALPN: &[u8] = b"hexaeon";
/// Assez long pour un trou de Wi-Fi, assez court pour ne pas laisser un village à l'abandon.
const SILENCE: Duration = Duration::from_secs(8);

pub(crate) async fn write(out: &mut SendStream, bytes: &[u8]) -> Result<()> {
    out.write_all(&(bytes.len() as u32).to_le_bytes()).await?;
    out.write_all(bytes).await?;
    Ok(())
}

/// La taille annoncée est vérifiée avant de réserver la moindre place. Ne pas l'interrompre : on perdrait le fil.
pub(crate) async fn read(input: &mut RecvStream, most: usize) -> Result<Vec<u8>> {
    let mut len = [0; 4];
    input.read_exact(&mut len).await?;
    let len = u32::from_le_bytes(len) as usize;
    ensure!(len <= most, "un message de {len} octets");
    let mut bytes = vec![0; len];
    input.read_exact(&mut bytes).await?;
    Ok(bytes)
}

/// Une ligne à nous. `known` : on se signale sur le réseau local, où l'on se trouve même sans Internet.
pub(crate) async fn open(reach: &Reach, secret: SecretKey, known: bool) -> Result<Endpoint> {
    let builder = match reach {
        Reach::World => Endpoint::builder(presets::N0),
        Reach::Here(_) => Endpoint::builder(presets::Minimal).relay_mode(RelayMode::Disabled),
    };
    let transport = QuicTransportConfig::builder()
        .max_idle_timeout(Some(IdleTimeout::try_from(SILENCE)?))
        .keep_alive_interval(SILENCE / 4)
        .max_concurrent_bidi_streams(VarInt::from_u32(1))
        .max_concurrent_uni_streams(VarInt::from_u32(0))
        .build();
    let endpoint = builder.transport_config(transport).alpns(vec![ALPN.to_vec()]).secret_key(secret).bind().await?;
    if known && matches!(reach, Reach::World) {
        // Facultatif : certains pare-feu l'interdisent.
        match MdnsAddressLookup::builder().build(endpoint.id()) {
            Ok(mdns) => endpoint.address_lookup()?.add(mdns),
            Err(e) => tracing::warn!("réseau local : {e:#}"),
        }
    }
    Ok(endpoint)
}

/// Une clé jetable, pour qui n'a pas besoin d'être retrouvé.
pub(crate) fn throwaway() -> SecretKey {
    SecretKey::from_bytes(&rand::random())
}
