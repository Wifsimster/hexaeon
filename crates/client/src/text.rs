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
    // Les réglages.
    Settings: "Settings", "Réglages", "Ajustes";
    Close: "Close", "Fermer", "Cerrar";
    Restore: "Restore defaults", "Rétablir", "Restablecer";
    TabGame: "Game", "Jeu", "Juego";
    TabImage: "Graphics", "Image", "Imagen";
    TabSound: "Sound", "Son", "Sonido";
    TabInterface: "Interface", "Interface", "Interfaz";
    Language: "Language", "Langue", "Idioma";
    LangName: "English", "Français", "Español";
    Bars: "Health bars", "Barres de vie", "Barras de vida";
    BarsHurt: "When hurt", "Si blessé", "Si hay daño";
    BarsPicked: "When selected", "Si choisi", "Si se elige";
    Always: "Always", "Toujours", "Siempre";
    Never: "Never", "Jamais", "Nunca";
    Minimap: "Minimap", "Petite carte", "Minimapa";
    MinimapUsual: "Normal", "Normale", "Normal";
    SafeColors: "Colour-blind friendly colours", "Couleurs pour daltoniens", "Colores para daltónicos";
    SafeColorsHint: "Player colours everyone can tell apart", "Des couleurs que tout le monde distingue", "Colores que todos distinguen";
    AutoUpdate: "Automatic updates", "Mises à jour automatiques", "Actualizaciones automáticas";
    OwnRelay: "Your own game server", "Serveur de jeu personnel", "Servidor de juego propio";
    OwnRelayHint: "Leave empty to use the usual one", "Laisse vide pour garder celui du jeu", "Déjalo vacío para usar el habitual";
    Display: "Display", "Affichage", "Pantalla";
    Windowed: "Window", "Fenêtre", "Ventana";
    Borderless: "Borderless", "Sans bordure", "Sin bordes";
    FullScreen: "Fullscreen", "Plein écran", "Pantalla completa";
    Monitor: "Monitor", "Écran", "Monitor";
    Vsync: "Vertical sync", "Synchronisation verticale", "Sincronización vertical";
    VsyncHint: "Prevents torn images", "Évite les images coupées en deux", "Evita las imágenes cortadas";
    FrameLimit: "Frame rate limit", "Limite d'images par seconde", "Límite de imágenes por segundo";
    NoLimit: "None", "Aucune", "Ninguno";
    ShowFps: "Show the frame rate", "Afficher les images par seconde", "Mostrar las imágenes por segundo";
    Fps: "{} fps", "{} i/s", "{} fps";
    Bright: "Brightness", "Luminosité", "Brillo";
    Quality: "Quality", "Qualité", "Calidad";
    QualityLow: "Light", "Légère", "Ligera";
    QualityMedium: "Medium", "Moyenne", "Media";
    QualityHigh: "High", "Haute", "Alta";
    QualityOwn: "Custom", "Sur mesure", "A medida";
    Off: "Off", "Sans", "Sin";
    Shadows: "Shadows", "Ombres", "Sombras";
    ShadowsLow: "Soft", "Douces", "Suaves";
    ShadowsMedium: "Medium", "Moyennes", "Medias";
    ShadowsHigh: "Sharp", "Nettes", "Nítidas";
    Meadow: "Grass and flowers", "Herbe et fleurs", "Hierba y flores";
    MeadowLow: "Sparse", "Rares", "Escasas";
    MeadowMedium: "Medium", "Moyennes", "Medias";
    MeadowHigh: "Dense", "Denses", "Densas";
    Reach: "Detail distance", "Distance des détails", "Distancia de los detalles";
    ReachLow: "Near", "Proche", "Corta";
    ReachMedium: "Medium", "Moyenne", "Media";
    ReachHigh: "Far", "Lointaine", "Larga";
    Bloom: "Glow", "Halo lumineux", "Resplandor";
    Smoothing: "Edge smoothing", "Lissage des bords", "Suavizado de bordes";
    Render: "3D resolution", "Finesse de la 3D", "Resolución de la 3D";
    Volume: "Master volume", "Volume général", "Volumen general";
    Music: "Music", "Musique", "Música";
    Effects: "Effects", "Effets", "Efectos";
    Hush: "Mute in the background", "Silence en arrière-plan", "Silencio en segundo plano";
    HushHint: "When another window is in front", "Quand une autre fenêtre est devant", "Cuando otra ventana está delante";
    PanKeys: "Speed with the keyboard", "Vitesse au clavier", "Velocidad con el teclado";
    Edges: "Scroll at the screen edges", "Défiler au bord de l'écran", "Desplazar en los bordes";
    PanEdges: "Speed at the edges", "Vitesse au bord", "Velocidad en los bordes";
    Wheel: "Wheel sensitivity", "Sensibilité de la molette", "Sensibilidad de la rueda";
    FlipZoom: "Reverse the zoom", "Inverser le zoom", "Invertir el zoom";
    Confine: "Keep the mouse in the window", "Retenir la souris dans la fenêtre", "Retener el ratón en la ventana";
    ConfineHint: "During a game", "Pendant une partie", "Durante la partida";
    ConfineFull: "Fullscreen only", "En plein écran", "A pantalla completa";
    Shortcuts: "Click a key, then press the new one", "Clique sur une touche, puis appuie sur la nouvelle", "Haz clic en una tecla y pulsa la nueva";
    PressKey: "Press…", "Appuie…", "Pulsa…";
    KeySwapped: "This key was taken. Swapped with: {}", "Cette touche était prise. Échangée avec : {}", "Esta tecla estaba ocupada. Cambiada con: {}";
    KeyLost: "This key was taken. Now without a key: {}", "Cette touche était prise. Reste sans touche : {}", "Esta tecla estaba ocupada. Queda sin tecla: {}";
    KeyIsGroup: "The digits call the groups. Choose another key.", "Les chiffres appellent les groupes. Choisis une autre touche.", "Las cifras llaman a los grupos. Elige otra tecla.";
    KeyIsTaken: "This key cannot be used. Choose another one.", "Cette touche ne peut pas servir. Choisis-en une autre.", "Esta tecla no se puede usar. Elige otra.";
    KeysUnits: "Units", "Unités", "Unidades";
    KeysPick: "Selection", "Sélection", "Selección";
    KeysCamera: "Camera", "Caméra", "Cámara";
    KeysGame: "Game", "Partie", "Partida";
    DoAttack: "Attack", "Attaquer", "Atacar";
    DoHold: "Hold position", "Tenir la position", "Mantener posición";
    DoPatrol: "Patrol", "Patrouiller", "Patrullar";
    DoBuild: "Build", "Bâtir", "Construir";
    DoRepair: "Repair", "Réparer", "Reparar";
    DoCancel: "Cancel, demolish", "Annuler, démolir", "Cancelar, demoler";
    DoTurn: "Turn the building", "Tourner le bâtiment", "Girar el edificio";
    DoEveryone: "All units", "Toutes les unités", "Todas las unidades";
    DoArmy: "Whole army", "Toute l'armée", "Todo el ejército";
    DoIdle: "Next idle worker", "Ouvrier inactif suivant", "Siguiente inactivo";
    DoIdles: "All idle workers", "Ouvriers inactifs", "Obreros inactivos";
    DoNextKind: "Next kind in the group", "Type suivant du groupe", "Siguiente tipo";
    DoHome: "Back home", "Retour au foyer", "Volver al hogar";
    DoAlert: "Last alert", "Dernière alerte", "Última alerta";
    DoLeft: "Move left", "Aller à gauche", "Ir a la izquierda";
    DoRight: "Move right", "Aller à droite", "Ir a la derecha";
    DoUp: "Move up", "Monter", "Subir";
    DoDown: "Move down", "Descendre", "Bajar";
    DoFollow: "Follow the unit", "Suivre l'unité", "Seguir a la unidad";
    DoMenu: "Game menu", "Menu de la partie", "Menú de la partida";
    DoFaster: "Faster", "Accélérer", "Acelerar";
    DoSlower: "Slower", "Ralentir", "Ralentizar";
    DoMap: "Resize the minimap", "Agrandir la carte", "Ampliar el minimapa";
    KeySpace: "Space", "Espace", "Espacio";
    KeyTab: "Tab", "Tab", "Tab";
    KeyEnter: "Enter", "Entrée", "Intro";
    KeyNumEnter: "Num Enter", "Num Entrée", "Num Intro";
    KeyBack: "Backspace", "Retour arr.", "Retroceso";
    KeyDelete: "Delete", "Suppr", "Supr";
    KeyInsert: "Insert", "Inser", "Insert";
    KeyHome: "Home", "Début", "Inicio";
    KeyEnd: "End", "Fin", "Fin";
    KeyPageUp: "Page up", "Page haut", "Re Pág";
    KeyPageDown: "Page down", "Page bas", "Av Pág";
    KeyPause: "Pause", "Pause", "Pausa";
    KeyScroll: "Scroll lock", "Arrêt défil", "Bloq Despl";
    KeyMenu: "Menu key", "Menu", "Menú";
    KeyEscape: "Esc", "Échap", "Esc";
    InterfaceSize: "Interface size", "Taille de l'interface", "Tamaño de la interfaz";
    // La préparation d'une partie.
    Opponents: "Opponents", "Adversaires", "Adversarios";
    Level: "Difficulty", "Difficulté", "Dificultad";
    LevelEasy: "Easy", "Facile", "Fácil";
    LevelNormal: "Normal", "Normale", "Normal";
    LevelHard: "Hard", "Difficile", "Difícil";
    Wealth: "Starting resources", "Ressources de départ", "Recursos iniciales";
    WealthLow: "Low", "Peu", "Pocos";
    WealthNormal: "Normal", "Normales", "Normales";
    WealthHigh: "High", "Beaucoup", "Muchos";
    Pop: "Population limit", "Population maximale", "Población máxima";
    Fast: "Fast game", "Partie rapide", "Partida rápida";
    FastHint: "Gathering, building and training, 1.5 times faster", "Récolte, chantiers et recrutement, 1,5 fois plus vite", "Recolección, obras y reclutamiento, 1,5 veces más rápido";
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
