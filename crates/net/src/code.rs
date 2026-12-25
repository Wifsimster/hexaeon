//! Le code d'une partie : six caractères qui suffisent à retrouver l'hôte, sans serveur ni annuaire à nous.
//!
//! La clé réseau de l'hôte vient du code, par un calcul volontairement lent : essayer tous les codes coûterait des années.
//! Qui connaît le code peut donc se faire passer pour l'hôte ; il se donne entre amis et ne sert que le temps d'une partie.
//! L'inverse ne suffit pas : l'identité de l'hôte se voit sur le réseau local, et l'on n'entre qu'avec un mot de passe, tiré
//! lui aussi du code.

use argon2::{Algorithm, Argon2, Params, Version};
use iroh::SecretKey;

use crate::{CODE_LEN, CODE_LETTERS};

const SALT: &[u8] = b"hexaeon/code/1";

pub(crate) struct Keys {
    pub secret: SecretKey,
    /// Prouve que l'on connaît le code, et pas seulement l'adresse.
    pub pass: [u8; 16],
}

pub(crate) fn random() -> String {
    let bytes: [u8; CODE_LEN] = rand::random();
    bytes.iter().map(|b| CODE_LETTERS[usize::from(*b) % CODE_LETTERS.len()] as char).collect()
}

/// Prend une fraction de seconde, et c'est voulu.
pub(crate) async fn keys(code: &str) -> Keys {
    let code = code.to_owned();
    tokio::task::spawn_blocking(move || derive(&code)).await.expect("le calcul de la clé")
}

fn derive(code: &str) -> Keys {
    let params = Params::new(64 * 1024, 3, 1, Some(48)).expect("des paramètres valides");
    let mut all = [0; 48];
    let slow = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    slow.hash_password_into(code.as_bytes(), SALT, &mut all).expect("assez de mémoire");
    let (key, pass) = (all.first_chunk::<32>(), all.last_chunk::<16>());
    Keys { secret: SecretKey::from_bytes(key.expect("48 octets")), pass: *pass.expect("48 octets") }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::clean_code;

    #[test]
    fn a_code_reads_back_however_it_is_typed() {
        let code = random();
        assert_eq!(clean_code(&code), code);
        assert_eq!(clean_code(&format!(" {}-{} ", code[..3].to_lowercase(), &code[3..])), code);
    }

    #[test]
    fn the_key_depends_only_on_the_code() {
        let (a, same, other) = (derive("ABC234"), derive("ABC234"), derive("ABC235"));
        assert_eq!((a.secret.public(), a.pass), (same.secret.public(), same.pass));
        assert!(a.secret.public() != other.secret.public() && a.pass != other.pass);
    }
}
