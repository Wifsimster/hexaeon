//! Tous les textes du jeu, en anglais, en français et en espagnol. Une ligne incomplète ne compile pas.

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Lang {
    En,
    Fr,
    Es,
}

impl Lang {
    pub const ALL: [Self; 3] = [Self::En, Self::Fr, Self::Es];

    pub fn code(self) -> &'static str {
        ["EN", "FR", "ES"][self as usize]
    }

    /// La langue de Windows, ou l'anglais.
    pub fn of_system() -> Self {
        let name = sys_locale::get_locale().unwrap_or_default();
        match name.get(..2) {
            Some("fr") => Self::Fr,
            Some("es") => Self::Es,
            _ => Self::En,
        }
    }

    pub fn get(self, text: T) -> &'static str {
        text.all()[self as usize]
    }

    /// Le texte, où `{}` devient cette valeur.
    pub fn with(self, text: T, value: impl ToString) -> String {
        self.get(text).replace("{}", &value.to_string())
    }
}

macro_rules! texts {
    ($($id:ident: $en:literal, $fr:literal, $es:literal;)*) => {
        #[derive(Clone, Copy, PartialEq, Eq, Debug)]
        pub enum T { $($id),* }

        impl T {
            fn all(self) -> [&'static str; 3] {
                match self { $(Self::$id => [$en, $fr, $es]),* }
            }

            #[cfg(test)]
            const EVERY: &'static [Self] = &[$(Self::$id),*];
        }
    };
}

texts! {
    Tagline: "Six ages. One island. From flint to the stars.", "Six époques. Une île. Du silex aux étoiles.", "Seis eras. Una isla. Del sílex a las estrellas.";
    Solo: "Single player", "Solo", "Un jugador";
    SoloHint: "Explore an island at your own pace", "Explorer une île à son rythme", "Explora una isla a tu ritmo";
    Multi: "Multiplayer", "Multijoueur", "Multijugador";
    MultiHint: "2 to 4 players, with a code", "De 2 à 4 joueurs, avec un code", "De 2 a 4 jugadores, con un código";
    Quit: "Quit", "Quitter", "Salir";
    Size: "Size", "Taille", "Tamaño";
    Small: "Small", "Petite", "Pequeña";
    Medium: "Medium", "Moyenne", "Mediana";
    Large: "Large", "Grande", "Grande";
    Players: "Players", "Joueurs", "Jugadores";
    Seed: "Seed", "Graine", "Semilla";
    SeedHint: "The same seed gives the same island", "La même graine redonne la même île", "La misma semilla da la misma isla";
    Launch: "Start", "Commencer", "Comenzar";
    Name: "Your name", "Ton nom", "Tu nombre";
    DefaultName: "Chief", "Chef", "Jefe";
    Create: "Create a game", "Créer une partie", "Crear partida";
    Join: "Join", "Rejoindre", "Unirse";
    Code: "Game code", "Code de la partie", "Código de la partida";
    CodeHint: "Share it with your friends", "À donner à tes amis", "Compártelo con tus amigos";
    Copied: "Copied", "Copié", "Copiado";
    Connecting: "Connecting…", "Connexion…", "Conectando…";
    WaitingPlayers: "Waiting for a second player", "En attente d'un deuxième joueur", "Esperando a un segundo jugador";
    WaitingHost: "The host will start the game", "L'hôte va lancer la partie", "El anfitrión iniciará la partida";
    Host: "Host", "Hôte", "Anfitrión";
    You: "You", "Toi", "Tú";
    Free: "Open seat", "Place libre", "Plaza libre";
    NoRelay: "The game server is not answering.", "Le serveur de jeu ne répond pas.", "El servidor de juego no responde.";
    Unknown: "No game has this code.", "Aucune partie n'a ce code.", "Ninguna partida tiene este código.";
    Full: "This game is full.", "Cette partie est complète.", "Esta partida está completa.";
    Started: "This game has already started.", "Cette partie a déjà commencé.", "Esta partida ya ha empezado.";
    OtherVersion: "Your versions differ. Restart the game to update it.", "Vos versions diffèrent. Relance le jeu pour le mettre à jour.", "Vuestras versiones difieren. Reinicia el juego para actualizarlo.";
    Busy: "The server is full. Try again later.", "Le serveur est plein. Réessaie plus tard.", "El servidor está lleno. Inténtalo más tarde.";
    Reconnecting: "Connection lost. Reconnecting…", "Connexion perdue. Nouvelle tentative…", "Conexión perdida. Reconectando…";
    CatchingUp: "Catching up…", "Rattrapage…", "Recuperando…";
    ConnectionLost: "The connection could not be restored.", "La connexion n'a pas pu être rétablie.", "No se pudo restablecer la conexión.";
    Desync: "The players no longer see the same game. Please start a new one.", "Les joueurs ne voient plus la même partie. Il faut en relancer une.", "Los jugadores ya no ven la misma partida. Hay que empezar otra.";
    Stone: "Stone Age", "Âge de pierre", "Edad de Piedra";
    Bronze: "Bronze and Iron", "Bronze et fer", "Bronce y hierro";
    Medieval: "Medieval Age", "Âge médiéval", "Edad Media";
    Industrial: "Industrial Age", "Âge industriel", "Era industrial";
    Atomic: "Atomic Age", "Âge atomique", "Era atómica";
    Stellar: "Stellar Age", "Âge stellaire", "Era estelar";
    Settlers: "Settlers", "Colons", "Colonos";
    Hunters: "Hunters", "Chasseurs", "Cazadores";
    Warriors: "Warriors", "Guerriers", "Guerreros";
    Nothing: "Drag to select units", "Glisse pour sélectionner des unités", "Arrastra para seleccionar unidades";
    Move: "Move", "Déplacer", "Mover";
    Stop: "Stop", "Arrêter", "Detener";
    Everyone: "Everyone", "Tous", "Todos";
    PickTarget: "Click a destination", "Clique sur une destination", "Haz clic en un destino";
    Pause: "Pause", "Pause", "Pausa";
    Resume: "Resume", "Reprendre", "Reanudar";
    Leave: "Leave the game", "Quitter la partie", "Abandonar la partida";
    Controls: "Controls", "Commandes", "Controles";
    HelpSelect: "Left click or drag: select", "Clic gauche ou glisser : sélectionner", "Clic izquierdo o arrastrar: seleccionar";
    HelpMove: "Right click: move", "Clic droit : déplacer", "Clic derecho: mover";
    HelpCamera: "Arrows, edges or middle button: camera", "Flèches, bords ou clic molette : caméra", "Flechas, bordes o botón central: cámara";
    HelpZoom: "Wheel: zoom", "Molette : zoom", "Rueda: zoom";
    HelpGroups: "Ctrl + 1 to 9: create a group", "Ctrl + 1 à 9 : créer un groupe", "Ctrl + 1 a 9: crear un grupo";
    Updating: "Update: {}%", "Mise à jour : {} %", "Actualización: {} %";
    UpdateReady: "Version {} is ready. Restart", "La version {} est prête. Relancer", "La versión {} está lista. Reiniciar";
    UpdateManual: "Version {} is available. Download", "La version {} est disponible. Télécharger", "La versión {} está disponible. Descargar";
}

impl T {
    pub const AGES: [Self; 6] = [Self::Stone, Self::Bronze, Self::Medieval, Self::Industrial, Self::Atomic, Self::Stellar];
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_language_keeps_the_blanks() {
        for text in T::EVERY {
            let blanks = text.all().map(|t| t.matches("{}").count());
            assert!(blanks.iter().all(|b| *b == blanks[0]), "{text:?}");
            assert!(text.all().iter().all(|t| !t.is_empty()), "{text:?}");
        }
    }
}
