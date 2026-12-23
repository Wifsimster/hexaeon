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

    /// La langue de Windows, ou l'anglais.
    pub fn of_system() -> Self {
        Self::among(sys_locale::get_locales())
    }

    /// La première de ces langues que le jeu parle : elles vont de la préférée à la moins aimée.
    fn among(names: impl Iterator<Item = String>) -> Self {
        let known = |name: String| match name.get(..2).unwrap_or_default().to_lowercase().as_str() {
            "fr" => Some(Self::Fr),
            "es" => Some(Self::Es),
            "en" => Some(Self::En),
            _ => None,
        };
        names.into_iter().find_map(known).unwrap_or(Self::En)
    }

    pub fn get(self, text: T) -> &'static str {
        text.all()[self as usize]
    }

    /// Le texte, où `{}` devient cette valeur.
    pub fn with(self, text: T, value: impl ToString) -> String {
        self.get(text).replace("{}", &value.to_string())
    }
}

/// Un temps de jeu : 7:32, ou 1:07:32.
pub fn clock(seconds: u32) -> String {
    let (h, m, s) = (seconds / 3600, seconds / 60 % 60, seconds % 60);
    if h > 0 { format!("{h}:{m:02}:{s:02}") } else { format!("{m}:{s:02}") }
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
    Continue: "Continue", "Continuer", "Continuar";
    Solo: "Single player", "Solo", "Un jugador";
    SoloHint: "Alone against up to three tribes", "Seul contre une à trois tribus", "Tú contra una, dos o tres tribus";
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
    Talk: "Around the fire", "Autour du feu", "Alrededor del fuego";
    TalkEmpty: "Nobody has said anything yet.", "Personne n'a encore rien dit.", "Nadie ha dicho nada todavía.";
    TalkHint: "A word, or a number…", "Un mot, ou un numéro…", "Una palabra, o un número…";
    Cry1: "Yes!", "Oui !", "¡Sí!";
    Cry2: "No.", "Non.", "No.";
    Cry3: "Food, please?", "À manger, s'il vous plaît ?", "¿Comida, por favor?";
    Cry4: "Wood, please?", "Du bois, s'il vous plaît ?", "¿Madera, por favor?";
    Cry5: "Metal, please?", "Du métal, s'il vous plaît ?", "¿Metal, por favor?";
    Cry6: "Stone, please?", "De la pierre, s'il vous plaît ?", "¿Piedra, por favor?";
    Cry7: "Aaaah!", "Aaaah !", "¡Aaaah!";
    Cry8: "Wa la ke FU!", "Wa la ké FOU !", "¡Wa la ke FU!";
    Cry9: "Oooh…", "Ouuuh…", "Uuuh…";
    Cry10: "Back to your cave!", "Retourne dans ta grotte !", "¡Vuelve a tu cueva!";
    Cry11: "Ha ha ha ha ha!", "Ha ha ha ha ha !", "¡Ja, ja, ja, ja, ja!";
    Cry12: "Chaaarge!", "À l'attaaaque !", "¡Al ataqueee!";
    Cry13: "My fire went out…", "Mon feu s'est éteint…", "Se me apagó el fuego…";
    Cry14: "Hello? Shall we start?", "Allô ? On commence ?", "¿Hola? ¿Empezamos?";
    Cry15: "Hey! Hands off my berries!", "Hé ! Pas touche à mes baies !", "¡Eh! ¡Deja mis bayas!";
    Cry16: "Everyone, over here!", "Tout le monde ici !", "¡Todos aquí!";
    Cry17: "Mmm… that smells good.", "Mmm… ça sent bon.", "Mmm… qué bien huele.";
    Cry18: "Build! Build, build!", "Bâtis ! Bâtis, bâtis !", "¡Construye, construye!";
    Cry19: "Nyah nyah nyah!", "Nananère !", "¡Lero, lero!";
    Cry20: "Friends… for now.", "Amis… pour l'instant.", "Amigos… por ahora.";
    Cry30: "Wololooo!", "Wololooo !", "¡Wololooo!";
    Cry42: "The answer is 42.", "La réponse est 42.", "La respuesta es 42.";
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
    Move: "Move", "Déplacer", "Mover";
    MoveHint: "Go straight there, without fighting.", "Y aller tout droit, sans se battre.", "Ir directo allí, sin luchar.";
    Stop: "Stop", "Arrêter", "Detener";
    StopHint: "Drop everything and wait here.", "Tout lâcher et attendre ici.", "Dejarlo todo y esperar aquí.";
    Everyone: "Everyone", "Tous", "Todos";
    EveryoneHint: "Select all your units.", "Choisir toutes tes unités.", "Elige todas tus unidades.";
    PickTarget: "Click a destination", "Clique sur une destination", "Haz clic en un destino";
    Food: "Food", "Nourriture", "Comida";
    Wood: "Wood", "Bois", "Madera";
    Rock: "Stone", "Pierre", "Piedra";
    Ore: "Ore", "Minerai", "Mineral";
    Tools: "Tools", "Outils", "Herramientas";
    Metal: "Metal", "Métal", "Metal";
    People: "Population", "Habitants", "Población";
    PeopleHint: "Build huts to house more people.", "Bâtis des huttes pour loger plus de monde.", "Construye chozas para alojar a más gente.";
    Idle: "Idle settlers", "Colons sans travail", "Colonos sin trabajo";
    IdleHint: "Click to see the next one.", "Clique pour voir le suivant.", "Haz clic para ver al siguiente.";
    GoodHint: "In small: how many settlers bring some in.", "En petit : combien de colons en rapportent.", "En pequeño: cuántos colonos lo traen.";
    Settler: "Settler", "Colon", "Colono";
    SettlerHint: "Gathers, builds and works in the workshops.", "Récolte, bâtit et travaille dans les ateliers.", "Recolecta, construye y trabaja en los talleres.";
    Hunter: "Hunter", "Chasseur", "Cazador";
    HunterHint: "Throws spears from afar. Weak against buildings.", "Lance ses javelots de loin. Faible contre les bâtiments.", "Lanza jabalinas desde lejos. Débil contra los edificios.";
    Warrior: "Warrior", "Guerrier", "Guerrero";
    WarriorHint: "Sturdy, armed with metal. Tears buildings down.", "Solide, armé de métal. Abat les bâtiments.", "Robusto, armado con metal. Derriba edificios.";
    Hearth: "Hearth", "Foyer", "Hogar";
    HearthHint: "The heart of your people. Lose it and you lose the game.", "Le cœur de ton peuple. Si tu le perds, tu perds la partie.", "El corazón de tu pueblo. Si lo pierdes, pierdes la partida.";
    Hut: "Hut", "Hutte", "Choza";
    HutHint: "Houses 6 people.", "Loge 6 habitants.", "Aloja a 6 habitantes.";
    Store: "Storehouse", "Dépôt", "Almacén";
    StoreHint: "Goods are dropped here. Build it next to what you gather.", "On y dépose les récoltes. À bâtir près de ce que l'on récolte.", "Aquí se deja lo recolectado. Constrúyelo cerca de los recursos.";
    Field: "Field", "Champ", "Campo";
    FieldHint: "3 settlers grow food there, for ever.", "3 colons y cultivent de la nourriture, sans fin.", "3 colonos cultivan comida, sin fin.";
    Workshop: "Workshop", "Atelier", "Taller";
    WorkshopHint: "2 settlers turn wood and stone into tools.", "2 colons y changent bois et pierre en outils.", "2 colonos convierten madera y piedra en herramientas.";
    Smelter: "Smelter", "Fonderie", "Fundición";
    SmelterHint: "3 settlers turn ore and wood into metal.", "3 colons y changent minerai et bois en métal.", "3 colonos convierten mineral y madera en metal.";
    Camp: "Hunting camp", "Camp de chasse", "Campamento";
    CampHint: "Trains hunters.", "Forme des chasseurs.", "Entrena cazadores.";
    Barracks: "Barracks", "Caserne", "Cuartel";
    BarracksHint: "Trains warriors.", "Forme des guerriers.", "Entrena guerreros.";
    Tower: "Watchtower", "Tour de guet", "Torre de vigilancia";
    TowerHint: "Shoots at enemies who come near.", "Tire sur les ennemis qui approchent.", "Dispara a los enemigos que se acercan.";
    Attack: "Attack", "Attaquer", "Atacar";
    AttackHint: "Go there, fighting everything on the way.", "Y aller en combattant tout ce que l'on croise.", "Ir allí luchando con todo lo que encuentren.";
    Hold: "Hold", "Tenir", "Resistir";
    HoldHint: "Fight without leaving the spot.", "Se battre sans quitter sa place.", "Luchar sin moverse del sitio.";
    Patrol: "Patrol", "Patrouiller", "Patrullar";
    PatrolHint: "Walk back and forth, fighting on the way.", "Aller et venir en combattant ce que l'on croise.", "Ir y venir luchando por el camino.";
    Build: "Build", "Bâtir", "Construir";
    BuildHint: "Place a building anywhere, at any angle.", "Poser un bâtiment où l'on veut, dans n'importe quel sens.", "Coloca un edificio donde quieras, en cualquier ángulo.";
    Repair: "Repair", "Réparer", "Reparar";
    RepairHint: "Click on a damaged building.", "Clique sur un bâtiment abîmé.", "Haz clic en un edificio dañado.";
    MendHint: "Sends the three nearest settlers. Press again for more.", "Y envoie les trois colons les plus proches. Encore une fois : trois de plus.", "Envía a los tres colonos más cercanos. Otra vez: tres más.";
    NotHurt: "This building is in good shape", "Ce bâtiment n'a rien", "Este edificio está intacto";
    NoHands: "No settler is free", "Aucun colon de libre", "Ningún colono está libre";
    Rally: "Rally point", "Ralliement", "Reunión";
    RallyHint: "Where newcomers go. Place it on a resource and they gather it.", "Où vont les nouveaux venus. Sur une ressource, ils la récoltent.", "Adónde van los recién llegados. Sobre un recurso, lo recolectan.";
    Raze: "Demolish", "Démolir", "Demoler";
    RazeHint: "Nothing is returned.", "Rien n'est rendu.", "No se devuelve nada.";
    GiveBack: "Cancel the site", "Annuler le chantier", "Cancelar la obra";
    GiveBackHint: "Its whole price is returned.", "Tout son prix est rendu.", "Se devuelve todo su precio.";
    Army: "Army", "Armée", "Ejército";
    ArmyHint: "Select all your fighters.", "Choisir tous tes combattants.", "Elige a todos tus combatientes.";
    KeepHint: "Click to keep only these.", "Clique pour ne garder que ceux-là.", "Haz clic para quedarte solo con estos.";
    QueueHint: "Click to cancel the last one. Its price is returned.", "Clique pour annuler le dernier. Son prix est rendu.", "Haz clic para cancelar el último. Se devuelve su precio.";
    QueueEmpty: "Nobody in training", "Personne en formation", "Nadie en formación";
    LeftHere: "Left:", "Il en reste :", "Queda:";
    Back: "Back", "Retour", "Atrás";
    BackHint: "Leave the list of buildings.", "Quitter la liste des bâtiments.", "Salir de la lista de edificios.";
    Site: "Under construction", "En chantier", "En construcción";
    Workers: "Workers: {}", "Au travail : {}", "Trabajadores: {}";
    NoWorkers: "Nobody works here. Send settlers with a right click.", "Personne n'y travaille. Envoie des colons d'un clic droit.", "Nadie trabaja aquí. Envía colonos con clic derecho.";
    Reserve: "Fill the reserve to", "Remplir la réserve jusqu'à", "Llenar la reserva hasta";
    ReserveHint: "Beyond this, the workers wait instead of using up your goods. Applies to all your workshops of this kind.", "Au-delà, les ouvriers attendent au lieu d'épuiser tes matières. Vaut pour tous tes ateliers de cette sorte.", "Más allá, los obreros esperan en vez de agotar tus materias. Vale para todos tus talleres de este tipo.";
    ReserveFull: "The reserve is full: they are waiting.", "La réserve est pleine : ils attendent.", "La reserva está llena: esperan.";
    NoRoom: "Not enough housing: build a hut", "Plus de logement : bâtis une hutte", "Falta alojamiento: construye una choza";
    TooPoor: "Not enough resources", "Pas assez de ressources", "Faltan recursos";
    NeedsFirst: "First build: {}", "Il faut d'abord : {}", "Primero construye: {}";
    OnWater: "Not on water", "Pas sur l'eau", "No sobre el agua";
    OnRock: "Not on a mountain", "Pas sur une montagne", "No en la montaña";
    OnTrees: "Trees are in the way", "Des arbres gênent", "Hay árboles en medio";
    OnDeposit: "Too close to a deposit", "Trop près d'un gisement", "Demasiado cerca de un yacimiento";
    TooClose: "Leave room to walk between buildings", "Laisse passer les gens entre les bâtiments", "Deja paso entre los edificios";
    NotSeenYet: "Explore this place first", "Explore d'abord cet endroit", "Explora antes este lugar";
    BlocksPath: "This would block the way", "Cela fermerait le passage", "Esto cerraría el paso";
    PlaceTurn: "Turn", "Tourner", "Girar";
    PlaceMore: "Several", "Plusieurs", "Varios";
    PlaceStop: "Cancel", "Annuler", "Cancelar";
    FarDepot: "Far from any storehouse: long walks", "Loin de tout dépôt : longs trajets", "Lejos de todo almacén: trayectos largos";
    PickEnemy: "Click a place or an enemy", "Clique sur un endroit ou un ennemi", "Haz clic en un lugar o un enemigo";
    Attacked: "We are under attack!", "On nous attaque !", "¡Nos atacan!";
    Finished: "{}: finished", "{} : terminé", "{}: terminado";
    Lost: "{}: destroyed", "{} : détruit", "{}: destruido";
    Defeated: "{} is out of the game", "{} est hors de la partie", "{} queda fuera de la partida";
    Rival: "Player {}", "Joueur {}", "Jugador {}";
    Victory: "Victory", "Victoire", "Victoria";
    VictoryHint: "The island is yours.", "L'île est à toi.", "La isla es tuya.";
    Defeat: "Defeat", "Défaite", "Derrota";
    DefeatHint: "Your hearth has fallen.", "Ton foyer est tombé.", "Tu hogar ha caído.";
    Tale: "Summary", "Bilan", "Resumen";
    FellAt: "fell at {}", "tombé à {}", "cayó a los {}";
    Gathered: "Gathered", "Récoltes", "Recolectado";
    Settlers: "Settlers", "Colons", "Colonos";
    Soldiers: "Soldiers", "Soldats", "Soldados";
    Losses: "Losses", "Pertes", "Bajas";
    Buildings: "Buildings", "Bâtiments", "Edificios";
    Ruins: "Ruins", "Ruines", "Ruinas";
    Watch: "Keep watching", "Regarder la suite", "Seguir mirando";
    Again: "Play again", "Rejouer", "Jugar de nuevo";
    GiveUp: "Give up", "Abandonner", "Rendirse";
    RazeSure: "Press again to demolish", "Encore une fois pour démolir", "Pulsa otra vez para demoler";
    Menu: "Menu", "Menu", "Menú";
    Pause: "Pause", "Pause", "Pausa";
    Resume: "Resume", "Reprendre", "Reanudar";
    Leave: "Leave the game", "Quitter la partie", "Salir de la partida";
    SavesItself: "The game saves itself. Find it again on the home page.", "La partie s'enregistre toute seule. Tu la retrouveras à l'accueil.", "La partida se guarda sola. La encontrarás en la página de inicio.";
    SaveGame: "Save", "Enregistrer", "Guardar";
    Saved: "Game saved", "Partie enregistrée", "Partida guardada";
    Saves: "Saved games", "Parties enregistrées", "Partidas guardadas";
    Wished: "Saved by you", "Gardée par toi", "Guardada por ti";
    EraseSure: "Press again to delete", "Encore une fois pour supprimer", "Pulsa otra vez para borrar";
    AtLevel: "Difficulty: {}", "Difficulté : {}", "Dificultad: {}";
    JustNow: "just now", "à l'instant", "ahora mismo";
    MinutesAgo: "{} min ago", "il y a {} min", "hace {} min";
    HoursAgo: "{} h ago", "il y a {} h", "hace {} h";
    DaysAgo: "{} d ago", "il y a {} j", "hace {} d";
    NoLonger: "This game can no longer be resumed", "Cette partie ne peut plus être reprise", "Esta partida ya no se puede reanudar";
    Controls: "Controls", "Commandes", "Controles";
    HelpSelect: "Left click or drag: select", "Clic gauche ou glisser : choisir", "Clic izquierdo o arrastrar: elegir";
    HelpMove: "Right click: move, gather, build or attack", "Clic droit : aller, récolter, bâtir ou attaquer", "Clic derecho: ir, recolectar, construir o atacar";
    HelpCamera: "Arrows, edges or middle button: camera", "Flèches, bords ou clic molette : caméra", "Flechas, bordes o botón central: cámara";
    HelpZoom: "Wheel: zoom, or turn the building you place", "Molette : zoom, ou tourner le bâtiment que l'on pose", "Rueda: zoom, o girar el edificio que colocas";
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
    LanguageHint: "Automatic follows your computer", "Automatique suit celle de l'ordinateur", "Automático sigue la del ordenador";
    Automatic: "Automatic", "Automatique", "Automático";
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
    FirstSteps: "First steps", "Premiers pas", "Primeros pasos";
    FirstStepsHint: "Tells you what to do, one thing at a time", "Dit quoi faire, une chose à la fois", "Te dice qué hacer, paso a paso";
    StepWood: "Drag around your settlers, then right-click a tree.", "Glisse autour de tes colons, puis fais un clic droit sur un arbre.", "Arrastra alrededor de tus colonos y haz clic derecho en un árbol.";
    StepSettler: "Click your hearth and train a settler.", "Clique sur ton foyer et forme un colon.", "Haz clic en tu hogar y entrena un colono.";
    StepHut: "Build a hut to house more people.", "Bâtis une hutte pour loger plus de monde.", "Construye una choza para alojar a más gente.";
    StepField: "Build a field. It feeds everyone, for ever.", "Bâtis un champ. Il nourrit tout le monde, sans fin.", "Construye un campo. Da de comer a todos, sin fin.";
    StepStaff: "Three settlers work in a field. Right-click it with two more.", "On travaille à trois dans un champ. Fais un clic droit dessus avec deux autres colons.", "En un campo trabajan tres. Haz clic derecho en él con dos colonos más.";
    StepWorkshop: "Build a workshop. It turns wood and stone into tools.", "Bâtis un atelier. Il change le bois et la pierre en outils.", "Construye un taller. Convierte madera y piedra en herramientas.";
    StepStone: "Send settlers to cut stone.", "Envoie des colons tailler la pierre.", "Envía colonos a extraer piedra.";
    StepSeek: "Send your hunters into the fog to find {}.", "Envoie tes chasseurs dans la brume, en quête de {}.", "Envía a tus cazadores a la niebla en busca de {}.";
    StepSmelter: "Build a smelter. It turns ore into metal.", "Bâtis une fonderie. Elle change le minerai en métal.", "Construye una fundición. Convierte el mineral en metal.";
    StepOre: "Send settlers to dig ore for the smelter.", "Envoie des colons chercher du minerai pour la fonderie.", "Envía colonos a buscar mineral para la fundición.";
    StepBarracks: "Build a barracks. Warriors come from there.", "Bâtis une caserne. Les guerriers en sortent.", "Construye un cuartel. De ahí salen los guerreros.";
    StepWarriors: "Click your barracks and train warriors.", "Clique sur ta caserne et forme des guerriers.", "Haz clic en tu cuartel y entrena guerreros.";
    StepAttack: "Select your army and send it out to attack. The rival hearth hides in the fog.", "Choisis ton armée et envoie-la attaquer. Le foyer adverse se cache dans la brume.", "Elige tu ejército y envíalo a atacar. El hogar rival se esconde en la niebla.";
    StepFree: "Your turn now. Bring down the rival hearth and the island is yours.", "À toi de jouer. Abats le foyer adverse, et l'île est à toi.", "Ahora te toca a ti. Derriba el hogar rival y la isla será tuya.";
    StepLacks: "Needs", "Il faut", "Hacen falta";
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
    DoRally: "Rally point", "Point de ralliement", "Punto de reunión";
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
    KeyClick: "Click", "Clic", "Clic";
    KeyWheel: "Wheel", "Molette", "Rueda";
    KeyShift: "Shift", "Maj", "Mayús";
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
    Fog: "Fog of war", "Brouillard de guerre", "Niebla de guerra";
    FogFull: "Unknown island", "Île inconnue", "Isla desconocida";
    FogCharted: "Known island", "Île connue", "Isla conocida";
    FogClear: "None", "Aucun", "Ninguna";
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

    #[test]
    fn the_first_language_we_speak_wins() {
        let among = |names: &[&str]| Lang::among(names.iter().map(|n| n.to_string()));
        assert_eq!(among(&["fr-CA", "en-US"]), Lang::Fr);
        // Le jeu ne parle pas catalan ; la personne, elle, lit aussi l'espagnol.
        assert_eq!(among(&["ca-ES", "es-ES", "en-GB"]), Lang::Es);
        assert_eq!((among(&["de-DE"]), among(&["C", ""]), among(&[])), (Lang::En, Lang::En, Lang::En));
    }
}
