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
    Coin: "Coins", "Monnaie", "Monedas";
    Knowledge: "Knowledge", "Savoir", "Saber";
    KnowledgeHint: "Your scholars bring it in. It pays for discoveries, and the hearth needs it to change age.", "Tes savants en rapportent. Il paie les découvertes, et le foyer en a besoin pour changer d'âge.", "Lo traen tus sabios. Paga los descubrimientos, y el hogar lo necesita para cambiar de edad.";
    CoinHint: "Your caravans earn it by selling, and spend it on what you lack. In small: how many there are.", "Tes caravanes en gagnent en vendant, et la dépensent pour ce qui te manque. En petit : combien elles sont.", "Tus caravanas la ganan vendiendo y la gastan en lo que te falta. En pequeño: cuántas hay.";
    People: "Population", "Habitants", "Población";
    PeopleHint: "Build homes to house more people.", "Bâtis des logements pour accueillir plus de monde.", "Construye viviendas para alojar a más gente.";
    Idle: "Idle settlers", "Colons sans travail", "Colonos sin trabajo";
    IdleHint: "Click to see the next one.", "Clique pour voir le suivant.", "Haz clic para ver al siguiente.";
    FoodHint: "In small: what comes in minus what is eaten, per minute. In orange, there is less than a minute left.", "En petit : ce qui rentre moins ce que l'on mange, en une minute. En orange, il en reste pour moins d'une minute.", "En pequeño: lo que entra menos lo que se come, por minuto. En naranja, queda para menos de un minuto.";
    WoodHint: "In small: how many settlers bring some in. In winter: what comes in minus what homes burn, per minute.", "En petit : combien de colons en rapportent. L'hiver : ce qui rentre moins ce que brûlent les logements, en une minute.", "En pequeño: cuántos colonos lo traen. En invierno: lo que entra menos lo que queman las viviendas, por minuto.";
    PerMinute: "{}/min", "{}/min", "{}/min";
    Seasons: "The seasons", "Les saisons", "Las estaciones";
    SeasonsHint: "In winter, the fields of meadows and forests sleep, bushes are bare, and every home burns wood. Marsh, mountain, volcano and shore still feed you, and nobody is cold on a volcano.", "L'hiver, les champs des prairies et des forêts dorment, les buissons sont nus, et chaque logement brûle du bois. Marais, montagne, volcan et rivage nourrissent encore, et personne n'a froid sur un volcan.", "En invierno, los campos de praderas y bosques duermen, los arbustos están vacíos y cada vivienda quema madera. Pantano, montaña, volcán y costa siguen dando comida, y nadie pasa frío en un volcán.";
    Spring: "Spring", "Printemps", "Primavera";
    Summer: "Summer", "Été", "Verano";
    Autumn: "Autumn", "Automne", "Otoño";
    Winter: "Winter", "Hiver", "Invierno";
    WinterIn: "winter in {}", "hiver dans {}", "invierno en {}";
    SpringIn: "spring in {}", "printemps dans {}", "primavera en {}";
    WinterNear: "Winter in {} seconds: put food and wood aside", "L'hiver dans {} secondes : mets de côté nourriture et bois", "El invierno llega en {} segundos: guarda comida y madera";
    WinterNearWarm: "Winter in {} seconds: here, the ground stays warm", "L'hiver dans {} secondes : ici, le sol reste chaud", "El invierno llega en {} segundos: aquí el suelo sigue caliente";
    SpringHere: "Spring is back: everything grows again", "Le printemps est là : tout repousse", "Ha vuelto la primavera: todo crece de nuevo";
    Asleep: "Winter: nothing grows", "L'hiver : rien ne pousse", "Invierno: no crece nada";
    BackInSpring: "Back in spring: {}", "De retour au printemps : {}", "Vuelven en primavera: {}";
    Hungry: "No food left: everyone works half as fast, and nobody is trained", "Plus rien à manger : on travaille deux fois moins vite, et personne n'est formé", "No queda comida: se trabaja a la mitad de velocidad y nadie se entrena";
    Cold: "No wood for the fires: everyone works half as fast, and nobody is trained", "Plus de bois pour se chauffer : on travaille deux fois moins vite, et personne n'est formé", "No queda leña: se trabaja a la mitad de velocidad y nadie se entrena";
    HungryCold: "No food and no firewood: everyone works half as fast, and nobody is trained", "Plus rien à manger ni à brûler : on travaille deux fois moins vite, et personne n'est formé", "Ni comida ni leña: se trabaja a la mitad de velocidad y nadie se entrena";
    Fed: "Everyone eats their fill again", "Tout le monde mange de nouveau à sa faim", "Todos vuelven a comer bien";
    Warmed: "Everyone is warm again", "Plus personne n'a froid", "Ya nadie pasa frío";
    NoTraining: "Hunger or cold: training is on hold", "On a faim ou froid : la formation attend", "Hambre o frío: el entrenamiento espera";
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
    HutForest: "Log cabin", "Cabane de rondins", "Cabaña de troncos";
    HutMarsh: "Stilt house", "Maison sur pilotis", "Palafito";
    HutMountain: "Stone house", "Maison de pierre", "Casa de piedra";
    HutVolcano: "Basalt dome", "Dôme de basalte", "Cúpula de basalto";
    HutCoast: "Driftwood cabin", "Cabane de pêche", "Cabaña de pesca";
    // Les mêmes bâtiments, d'âge en âge.
    Hearth2: "Great hall", "Grande halle", "Gran salón";
    Hearth3: "Belfry hall", "Halle au beffroi", "Casa del campanario";
    Hearth4: "Town hall", "Hôtel de ville", "Ayuntamiento";
    Hearth5: "Civic centre", "Centre communal", "Centro cívico";
    Hearth6: "Winter garden", "Jardin d'hiver", "Jardín de invierno";
    Hut2: "Longhouse", "Maison longue", "Casa larga";
    Hut3: "Timbered house", "Maison à colombages", "Casa de entramado";
    Hut4: "Brick house", "Maison de brique", "Casa de ladrillo";
    Hut5: "Pavilion", "Pavillon", "Chalé";
    Hut6: "Shell house", "Maison-coquille", "Casa concha";
    Store2: "Granary", "Grenier", "Granero";
    Store3: "Barn", "Grange", "Pajar";
    Store4: "Warehouse", "Entrepôt", "Depósito";
    Store5: "Hangar", "Hangar", "Hangar";
    Store6: "Storage shells", "Coques de réserve", "Cápsulas de reserva";
    Field2: "Watered garden", "Jardin irrigué", "Huerto de regadío";
    Field3: "Windmill fields", "Champs du moulin", "Campos del molino";
    Field4: "Glasshouse", "Grande serre", "Invernadero";
    Field5: "Pivot field", "Champ à pivot", "Campo de pivote";
    Field6: "Spiral garden", "Jardin en spirale", "Jardín en espiral";
    Workshop2: "Turner's workshop", "Atelier du tourneur", "Taller del tornero";
    Workshop3: "Guild house", "Maison de la guilde", "Casa del gremio";
    Workshop4: "Manufactory", "Manufacture", "Manufactura";
    Workshop5: "Assembly plant", "Usine d'assemblage", "Planta de montaje";
    Workshop6: "Loom of light", "Métier de lumière", "Telar de luz";
    Smelter2: "Bloomery", "Bas fourneau", "Horno bajo";
    Smelter3: "Hammer forge", "Forge au marteau-pilon", "Forja de martinete";
    Smelter4: "Blast furnace", "Haut fourneau", "Alto horno";
    Smelter5: "Arc furnace", "Four électrique", "Horno de arco";
    Smelter6: "Sun forge", "Forge solaire", "Forja solar";
    Camp2: "Chariot camp", "Camp des chars", "Campamento de carros";
    Camp3: "Falconers' camp", "Camp des fauconniers", "Campamento de halconeros";
    Camp4: "Balloon camp", "Camp de l'aérostat", "Campamento del globo";
    Camp5: "Rangers' camp", "Camp des éclaireurs", "Campamento de exploradores";
    Camp6: "Drone camp", "Camp des drones", "Campamento de drones";
    Barracks2: "Round fort", "Fort rond", "Fuerte redondo";
    Barracks3: "Castle", "Château", "Castillo";
    Barracks4: "Citadel", "Citadelle", "Ciudadela";
    Barracks5: "Military base", "Base militaire", "Base militar";
    Barracks6: "Dome of arms", "Dôme d'armes", "Cúpula de armas";
    Tower2: "Ballista tower", "Tour à baliste", "Torre de balista";
    Tower3: "Battlement tower", "Tour à créneaux", "Torre almenada";
    Tower4: "Searchlight tower", "Tour à projecteur", "Torre de reflector";
    Tower5: "Radar station", "Station radar", "Estación de radar";
    Tower6: "Guardian spire", "Flèche gardienne", "Aguja guardiana";
    Market2: "Colonnade", "Portique marchand", "Pórtico mercantil";
    Market3: "Market hall", "Halle", "Lonja";
    Market4: "Shopping arcade", "Galerie marchande", "Galería comercial";
    Market5: "Supermarket", "Supermarché", "Supermercado";
    Market6: "Star exchange", "Comptoir des étoiles", "Lonja estelar";
    Lore: "Circle of elders", "Cercle des anciens", "Círculo de ancianos";
    Lore2: "House of scribes", "Maison des scribes", "Casa de los escribas";
    Lore3: "University", "Université", "Universidad";
    Lore4: "Academy of sciences", "Académie des sciences", "Academia de ciencias";
    Lore5: "Laboratory", "Laboratoire", "Laboratorio";
    Lore6: "Observatory", "Observatoire", "Observatorio";
    LoreHint: "3 settlers study there. Knowledge pays for discoveries and opens the next age.", "3 colons y étudient. Le savoir paie les découvertes et ouvre l'âge suivant.", "3 colonos estudian allí. El saber paga los descubrimientos y abre la siguiente edad.";
    HutHint: "Houses 6 people. Burns wood in winter.", "Loge 6 habitants. L'hiver, on s'y chauffe au bois.", "Aloja a 6 habitantes. En invierno quema madera.";
    HutVolcanoHint: "Houses 6 people. The ground keeps it warm all winter.", "Loge 6 habitants. Le sol y tient chaud tout l'hiver.", "Aloja a 6 habitantes. El suelo la calienta todo el invierno.";
    Store: "Storehouse", "Dépôt", "Almacén";
    StoreHint: "Goods are dropped here. Build it next to what you gather.", "On y dépose les récoltes. À bâtir près de ce que l'on récolte.", "Aquí se deja lo recolectado. Constrúyelo cerca de los recursos.";
    Field: "Field", "Champ", "Campo";
    FieldHint: "3 settlers grow food there. It sleeps in winter.", "3 colons y cultivent de la nourriture. Il dort l'hiver.", "3 colonos cultivan comida. Duerme en invierno.";
    FieldForest: "Beehives", "Ruches", "Colmenas";
    FieldForestHint: "3 settlers gather honey, mushrooms and berries. They sleep in winter.", "3 colons y prennent miel, champignons et baies. Elles dorment l'hiver.", "3 colonos sacan miel, setas y bayas. Duermen en invierno.";
    FieldMarsh: "Fish traps", "Nasses", "Nasas";
    FieldMarshHint: "2 settlers catch fish there, even in winter.", "2 colons y pêchent, même l'hiver.", "2 colonos pescan allí, incluso en invierno.";
    FieldMountain: "Goat pen", "Enclos à chèvres", "Corral de cabras";
    FieldMountainHint: "2 settlers make milk and cheese there, even in winter.", "2 colons y font lait et fromage, même l'hiver.", "2 colonos hacen leche y queso, incluso en invierno.";
    FieldVolcano: "Ash garden", "Jardin de cendre", "Huerto de ceniza";
    FieldVolcanoHint: "3 settlers grow food around a hot spring, even in winter.", "3 colons y cultivent autour d'une source chaude, même l'hiver.", "3 colonos cultivan junto a una fuente termal, incluso en invierno.";
    FieldCoast: "Fishery", "Pêcherie", "Pesquería";
    FieldCoastHint: "2 settlers live off the sea there, even in winter.", "2 colons y vivent de la mer, même l'hiver.", "2 colonos viven del mar, incluso en invierno.";
    Workshop: "Workshop", "Atelier", "Taller";
    WorkshopHint: "2 settlers turn wood and stone into tools.", "2 colons y changent bois et pierre en outils.", "2 colonos convierten madera y piedra en herramientas.";
    WorkshopVolcanoHint: "2 settlers carve obsidian and stone into tools. No wood needed.", "2 colons y taillent la pierre et l'obsidienne en outils. Sans bois.", "2 colonos tallan piedra y obsidiana en herramientas. Sin madera.";
    Smelter: "Smelter", "Fonderie", "Fundición";
    SmelterHint: "3 settlers turn ore and wood into metal.", "3 colons y changent minerai et bois en métal.", "3 colonos convierten mineral y madera en metal.";
    SmelterVolcanoHint: "3 settlers turn ore into metal. The lava heats the furnace: no wood needed.", "3 colons y changent le minerai en métal. La lave chauffe le four : sans bois.", "3 colonos convierten mineral en metal. La lava calienta el horno: sin madera.";
    Camp: "Hunting camp", "Camp de chasse", "Campamento";
    CampHint: "Trains hunters.", "Forme des chasseurs.", "Entrena cazadores.";
    Barracks: "Barracks", "Caserne", "Cuartel";
    BarracksHint: "Trains warriors.", "Forme des guerriers.", "Entrena guerreros.";
    Tower: "Watchtower", "Tour de guet", "Torre de vigilancia";
    TowerHint: "Shoots at enemies who come near.", "Tire sur les ennemis qui approchent.", "Dispara a los enemigos que se acercan.";
    LandMeadow: "Meadow", "Prairie", "Pradera";
    LandMeadowHint: "Soft soil and thatch: a bit of everything.", "Terre douce et chaume : un peu de tout.", "Tierra blanda y paja: un poco de todo.";
    LandForest: "Forest", "Forêt", "Bosque";
    LandForestHint: "Everything is made of logs: plenty of wood, little stone.", "Tout s'y fait en rondins : beaucoup de bois, peu de pierre.", "Todo se hace con troncos: mucha madera, poca piedra.";
    LandMarsh: "Marsh", "Marais", "Pantano";
    LandMarshHint: "Built on stilts, out of the water. Peat replaces wood, and walking is slow.", "On bâtit sur pilotis, hors de l'eau. La tourbe remplace le bois, et la marche est lente.", "Se construye sobre pilotes. La turba reemplaza la madera, y se camina despacio.";
    LandMountain: "Mountain", "Montagne", "Montaña";
    LandMountainHint: "Built of stone against the wind: little wood, plenty of rock.", "On bâtit en pierre contre le vent : peu de bois, beaucoup de roche.", "Se construye con piedra contra el viento: poca madera, mucha roca.";
    LandVolcano: "Volcano", "Volcan", "Volcán";
    LandVolcanoHint: "Black stone domes, and fire from the ground: almost no wood needed.", "Des dômes de pierre noire, et le feu vient du sol : presque pas besoin de bois.", "Cúpulas de piedra negra y fuego del suelo: casi no hace falta madera.";
    LandCoast: "Shore", "Rivage", "Costa";
    LandCoastHint: "Driftwood, hulls and nets: the sea feeds you.", "Bois flotté, coques et filets : la mer nourrit.", "Madera varada, cascos y redes: el mar alimenta.";
    // Le commerce.
    Market: "Market", "Marché", "Mercado";
    MarketHint: "Its caravans sell what you have too much of and bring back what you lack.", "Ses caravanes vendent ce que tu as de trop et rapportent ce qui te manque.", "Sus caravanas venden lo que te sobra y traen lo que te falta.";
    Caravan: "Caravan", "Caravane", "Caravana";
    CaravanHint: "Comes and goes by itself along its route. Needs no housing, cannot fight.", "Va et vient toute seule le long de sa route. Ne loge pas au village et ne se bat pas.", "Va y viene sola por su ruta. No necesita alojamiento y no lucha.";
    EnoughCaravans: "Two caravans per market at most", "Deux caravanes au plus par marché", "Dos caravanas por mercado como máximo";
    Outpost: "Trading post", "Comptoir", "Puesto comercial";
    PostSells: "Sells", "Vend", "Vende";
    PostBuys: "Buys", "Achète", "Compra";
    PerLot: "Prices for {}, in", "Prix pour {}, en", "Precios por {}, en";
    FartherPays: "· The farther it is, the better it pays.", "· Plus c'est loin, mieux il paie.", "· Cuanto más lejos, mejor paga.";
    NeedsMarket: "· Build a market to trade here.", "· Bâtis un marché pour y commercer.", "· Construye un mercado para comerciar aquí.";
    TradeHere: "Trade here", "Commercer ici", "Comerciar aquí";
    TradeHereHint: "Your nearest market sends its caravans here.", "Ton marché le plus proche y envoie ses caravanes.", "Tu mercado más cercano envía aquí sus caravanas.";
    Route: "Route", "Route", "Ruta";
    RouteHint: "Choose where the caravans go: a trading post, or another player's market.", "Choisir où vont les caravanes : un comptoir, ou le marché d'un autre joueur.", "Elige adónde van las caravanas: un puesto comercial o el mercado de otro jugador.";
    PickPost: "Click a trading post, or another player's market", "Clique sur un comptoir, ou sur le marché d'un autre joueur", "Haz clic en un puesto comercial o en el mercado de otro jugador";
    NoRoute: "No route yet: right-click a trading post.", "Pas encore de route : fais un clic droit sur un comptoir.", "Aún sin ruta: haz clic derecho en un puesto comercial.";
    RouteWaits: "Player {} has not agreed yet", "Le joueur {} n'a pas encore dit oui", "El jugador {} aún no ha aceptado";
    OfferRoute: "Offer a route", "Proposer une route", "Ofrecer una ruta";
    AcceptRoute: "Accept the route", "Accepter la route", "Aceptar la ruta";
    PactHint: "One gets the goods, the other the coins, and soldiers let the caravans pass.", "L'un reçoit les marchandises, l'autre la monnaie, et les soldats laissent passer les caravanes.", "Uno recibe las mercancías, el otro las monedas, y los soldados dejan pasar las caravanas.";
    Offered: "{} offers you a trade route", "{} te propose une route commerciale", "{} te ofrece una ruta comercial";
    Agreed: "Trade route open with {}", "Route commerciale ouverte avec {}", "Ruta comercial abierta con {}";
    Robbed: "One of our caravans was robbed", "Une de nos caravanes a été pillée", "Han saqueado una de nuestras caravanas";
    Loot: "Loot: {}", "Butin : {}", "Botín: {}";
    ToSell: "To sell", "Vendre", "Vender";
    ToSellHint: "What the caravans take away. Auto: what you have the most of.", "Ce que les caravanes emportent. Auto : ce que tu as le plus de trop.", "Lo que se llevan las caravanas. Auto: lo que más te sobra.";
    ToBuy: "Bring back", "Rapporter", "Traer";
    ToBuyHint: "What they come back with. Auto: what you lack the most, or coins.", "Ce avec quoi elles reviennent. Auto : ce qui te manque le plus, ou de la monnaie.", "Con qué vuelven. Auto: lo que más te falta, o monedas.";
    Auto: "Auto", "Auto", "Auto";
    NothingToSell: "Nothing to spare: they are waiting.", "Rien de trop à vendre : elles attendent.", "Nada que sobre: están esperando.";
    Attack: "Attack", "Attaquer", "Atacar";
    AttackHint: "Go there, fighting everything on the way.", "Y aller en combattant tout ce que l'on croise.", "Ir allí luchando con todo lo que encuentren.";
    Hold: "Hold", "Tenir", "Resistir";
    HoldHint: "Fight without leaving the spot.", "Se battre sans quitter sa place.", "Luchar sin moverse del sitio.";
    Patrol: "Patrol", "Patrouiller", "Patrullar";
    PatrolHint: "Walk back and forth, fighting on the way.", "Aller et venir en combattant ce que l'on croise.", "Ir y venir luchando por el camino.";
    Explore: "Explore", "Explorer", "Explorar";
    ExploreHint: "They discover the island on their own, run from danger, and come home when they have seen it all.", "Ils découvrent l'île tout seuls, fuient le danger, et rentrent quand ils ont tout vu.", "Descubren la isla solos, huyen del peligro y vuelven cuando lo han visto todo.";
    Charted: "Your scouts are coming home: they have seen all they could", "Tes éclaireurs rentrent : ils ont vu tout ce qu'ils pouvaient", "Tus exploradores vuelven: han visto todo lo que podían";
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
    Hare: "Hare", "Lièvre", "Liebre";
    Aurochs: "Aurochs", "Aurochs", "Uro";
    Deer: "Deer", "Cerf", "Ciervo";
    Boar: "Boar", "Sanglier", "Jabalí";
    Moose: "Moose", "Élan", "Alce";
    Ibex: "Ibex", "Bouquetin", "Íbice";
    Lizard: "Lava lizard", "Lézard de lave", "Lagarto de lava";
    Seal: "Seal", "Phoque", "Foca";
    BeastShy: "Runs when you come close, then tires.", "Fuit quand on approche, puis s'essouffle.", "Huye si te acercas, luego se cansa.";
    BeastFierce: "Dangerous: once hurt, it charges.", "Dangereuse : blessée, elle charge.", "Peligrosa: si la hieres, embiste.";
    BeastDown: "Settlers can carry the meat too.", "Les colons aussi peuvent rapporter la viande.", "Los colonos también pueden llevar la carne.";
    Meat: "Meat:", "Viande :", "Carne:";
    Hunt: "Hunt", "Chasser", "Cazar";
    HuntHint: "They bring back meat from the nearest gentle beasts, and move on to the next.", "Ils rapportent la viande des bêtes paisibles les plus proches, l'une après l'autre.", "Traen la carne de los animales mansos más cercanos, uno tras otro.";
    NoPrey: "No game in sight: explore first", "Aucun gibier en vue : explore d'abord", "No hay caza a la vista: explora antes";
    LeftHere: "Left:", "Il en reste :", "Queda:";
    Back: "Back", "Retour", "Atrás";
    BackHint: "Leave the list of buildings.", "Quitter la liste des bâtiments.", "Salir de la lista de edificios.";
    Site: "Under construction", "En chantier", "En construcción";
    Workers: "Workers: {}", "Au travail : {}", "Trabajadores: {}";
    NoWorkers: "Nobody works here. Send settlers with a right click.", "Personne n'y travaille. Envoie des colons d'un clic droit.", "Nadie trabaja aquí. Envía colonos con clic derecho.";
    Reserve: "Fill the reserve to", "Remplir la réserve jusqu'à", "Llenar la reserva hasta";
    ReserveHint: "Beyond this, the workers wait instead of using up your goods. Applies to all your workshops of this kind.", "Au-delà, les ouvriers attendent au lieu d'épuiser tes matières. Vaut pour tous tes ateliers de cette sorte.", "Más allá, los obreros esperan en vez de agotar tus materias. Vale para todos tus talleres de este tipo.";
    ReserveFull: "The reserve is full: they are waiting.", "La réserve est pleine : ils attendent.", "La reserva está llena: esperan.";
    NoRoom: "Not enough housing: build more homes", "Plus de place : bâtis des logements", "Falta alojamiento: construye viviendas";
    TooPoor: "Not enough resources", "Pas assez de ressources", "Faltan recursos";
    NeedsFirst: "First build: {}", "Il faut d'abord : {}", "Primero construye: {}";
    OnWater: "Not on water", "Pas sur l'eau", "No sobre el agua";
    OnRock: "Not on a mountain", "Pas sur une montagne", "No en la montaña";
    OnTrees: "Trees are in the way", "Des arbres gênent", "Hay árboles en medio";
    OnDeposit: "Too close to a deposit", "Trop près d'un gisement", "Demasiado cerca de un yacimiento";
    TooClose: "Leave room to walk between buildings", "Laisse passer les gens entre les bâtiments", "Deja paso entre los edificios";
    OnStrand: "The tide covers this place", "La marée recouvre cet endroit", "La marea cubre este lugar";
    NotSeenYet: "Explore this place first", "Explore d'abord cet endroit", "Explora antes este lugar";
    BlocksPath: "This would block the way", "Cela fermerait le passage", "Esto cerraría el paso";
    PlaceTurn: "Turn", "Tourner", "Girar";
    PlaceMore: "Several", "Plusieurs", "Varios";
    PlaceStop: "Cancel", "Annuler", "Cancelar";
    FarDepot: "Far from any storehouse: long walks", "Loin de tout dépôt : longs trajets", "Lejos de todo almacén: trayectos largos";
    PickEnemy: "Click a place or an enemy", "Clique sur un endroit ou un ennemi", "Haz clic en un lugar o un enemigo";
    Mauled: "A wild beast is attacking!", "Une bête sauvage attaque !", "¡Ataca un animal salvaje!";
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
    Traded: "Trade", "Commerce", "Comercio";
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
    HelpTrade: "Right click a trading post, market selected: open a route", "Clic droit sur un comptoir, marché choisi : ouvrir une route", "Clic derecho en un puesto comercial, con el mercado elegido: abrir una ruta";
    HelpCamera: "{}, arrows, edges or middle button: camera", "{}, flèches, bords ou clic molette : caméra", "{}, flechas, bordes o botón central: cámara";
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
    StepScout: "Select your hunters and let them explore. They discover the island on their own.", "Choisis tes chasseurs et fais-les explorer. Ils découvrent l'île tout seuls.", "Elige a tus cazadores y mándalos a explorar. Descubren la isla solos.";
    StepHunt: "Meat feeds everyone. Select a hunter and send them hunting.", "La viande nourrit tout le monde. Choisis un chasseur et envoie-le chasser.", "La carne alimenta a todos. Elige un cazador y mándalo a cazar.";
    StepHut: "House more people. Build this: {}.", "Loge plus de monde. À bâtir : {}.", "Aloja a más gente. Construye: {}.";
    StepField: "Everyone eats, all the time. Build this: {}.", "Tout le monde mange, tout le temps. À bâtir : {}.", "Todos comen, todo el tiempo. Construye: {}.";
    StepStaff: "Some places are still empty there. Right-click it with your settlers.", "Il y reste des places. Fais un clic droit dessus avec d'autres colons.", "Aún quedan puestos libres. Haz clic derecho ahí con más colonos.";
    StepWorkshop: "Build a workshop. It turns wood and stone into tools.", "Bâtis un atelier. Il change le bois et la pierre en outils.", "Construye un taller. Convierte madera y piedra en herramientas.";
    StepStone: "Send settlers to cut stone.", "Envoie des colons tailler la pierre.", "Envía colonos a extraer piedra.";
    StepSeek: "Send your hunters exploring to find {}.", "Fais explorer tes chasseurs, en quête de {}.", "Manda a tus cazadores a explorar en busca de {}.";
    StepSmelter: "Build a smelter. It turns ore into metal.", "Bâtis une fonderie. Elle change le minerai en métal.", "Construye una fundición. Convierte el mineral en metal.";
    StepOre: "Send settlers to dig ore for the smelter.", "Envoie des colons chercher du minerai pour la fonderie.", "Envía colonos a buscar mineral para la fundición.";
    StepBarracks: "Build a barracks. Warriors come from there.", "Bâtis une caserne. Les guerriers en sortent.", "Construye un cuartel. De ahí salen los guerreros.";
    StepWarriors: "Click your barracks and train warriors.", "Clique sur ta caserne et forme des guerriers.", "Haz clic en tu cuartel y entrena guerreros.";
    StepMarket: "Build a market. It opens a route by itself: follow its caravan.", "Bâtis un marché. Il ouvre une route tout seul : suis sa caravane.", "Construye un mercado. Abre una ruta solo: sigue a su caravana.";
    StepLore: "Build a circle of elders. Its scholars gather the knowledge that opens the next age.", "Bâtis un cercle des anciens. On y rassemble le savoir qui ouvre l'âge suivant.", "Construye un círculo de ancianos. Allí se reúne el saber que abre la siguiente edad.";
    StepAge: "Click on your hearth and enter the age of bronze. It takes knowledge, and five other buildings.", "Clique sur ton foyer et entre dans l'âge du bronze. Il faut du savoir, et cinq autres bâtiments.", "Haz clic en tu hogar y entra en la edad del bronce. Hace falta saber y otros cinco edificios.";
    StepAttack: "Select your army and send it out to attack. The rival hearth hides in the fog.", "Choisis ton armée et envoie-la attaquer. Le foyer adverse se cache dans la brume.", "Elige tu ejército y envíalo a atacar. El hogar rival se esconde en la niebla.";
    StepWinter: "Winter is near. Meadows and forests will stop feeding you, and every home will burn wood. Stock up now.", "L'hiver approche. Prairies et forêts ne nourriront plus, et chaque logement brûlera du bois. Fais des réserves.", "Se acerca el invierno. Praderas y bosques dejarán de dar comida y cada vivienda quemará madera. Guarda reservas.";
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
    DoRise: "Change age, convert", "Changer d'âge, transformer", "Cambiar de edad, transformar";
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
    LevelEasy: "Easy", "Facile", "Fácil";
    LevelEasyHint: "Takes its time, attacks late and rarely", "Prend son temps, attaque tard et rarement", "Se toma su tiempo, ataca tarde y poco";
    LevelNormal: "Normal", "Normale", "Normal";
    LevelNormalHint: "Grows steadily, attacks in groups", "Grandit régulièrement, attaque en groupe", "Crece con regularidad, ataca en grupo";
    LevelHard: "Hard", "Difficile", "Difícil";
    LevelHardHint: "Arms early, strikes as one, comes back stronger", "S'arme vite, frappe d'un bloc, revient plus fort", "Se arma pronto, golpea en bloque, vuelve más fuerte";
    Wealth: "Starting resources", "Ressources de départ", "Recursos iniciales";
    WealthLow: "Low", "Peu", "Pocos";
    WealthNormal: "Normal", "Normales", "Normales";
    WealthHigh: "High", "Beaucoup", "Muchos";
    Fog: "Fog of war", "Brouillard de guerre", "Niebla de guerra";
    FogFull: "Unknown island", "Île inconnue", "Isla desconocida";
    FogCharted: "Known island", "Île connue", "Isla conocida";
    FogClear: "None", "Aucun", "Ninguna";
    Homes: "Starting terrains", "Terrains de départ", "Terrenos iniciales";
    HomesVaried: "All different", "Tous différents", "Todos distintos";
    HomesSame: "The same for all", "Le même pour tous", "El mismo para todos";
    BornIn: "You are born here: {}", "Tu nais ici : {}", "Naces aquí: {}";
    OldSave: "From an older version", "D'une version d'avant", "De una versión anterior";
    Pop: "Population limit", "Population maximale", "Población máxima";
    Fast: "Fast game", "Partie rapide", "Partida rápida";
    FastHint: "Gathering, building and training, 1.5 times faster", "Récolte, chantiers et recrutement, 1,5 fois plus vite", "Recolección, obras y reclutamiento, 1,5 veces más rápido";
    // Changer d'époque.
    Ages: "The six ages", "Les six époques", "Las seis edades";
    AgesHint: "The hearth leads the way. Everything you build then belongs to its age, and what you already have can be converted.", "Le foyer ouvre la voie. Tout ce que tu bâtis ensuite est de son âge, et ce que tu as déjà se transforme.", "El hogar abre el camino. Todo lo que construyas después será de su edad, y lo que ya tienes se puede transformar.";
    AgesOpen: "Click to see the six ages, their discoveries and your traditions.", "Clique pour voir les six époques, leurs découvertes et tes traditions.", "Haz clic para ver las seis edades, sus descubrimientos y tus tradiciones.";
    Ascend: "Enter this age", "Entrer dans cet âge", "Entrar en esta edad";
    AscendHint: "Your hearth takes on the next age. Nobody is trained there during the works.", "Ton foyer passe à l'âge suivant. Il ne forme personne pendant les travaux.", "Tu hogar pasa a la siguiente edad. No entrena a nadie durante las obras.";
    Renew: "Convert", "Transformer", "Transformar";
    RenewHint: "Brings it to the age of your hearth: sturdier and faster. It stops during the works, which need no settlers.", "Il passe à l'âge de ton foyer : plus solide, plus rapide. Il s'arrête pendant les travaux, qui se font sans colons.", "Pasa a la edad de tu hogar: más sólido y más rápido. Se detiene durante las obras, que no necesitan colonos.";
    RenewNext: "Converts the most useful of your old buildings. It stops during the works, which need no settlers.", "Transforme le plus utile de tes vieux bâtiments. Il s'arrête pendant les travaux, qui se font sans colons.", "Transforma el más útil de tus edificios viejos. Se detiene durante las obras, que no necesitan colonos.";
    Renounce: "Stop the works", "Arrêter les travaux", "Detener las obras";
    RenounceHint: "It stays as it was, and the whole price is returned.", "Il reste comme avant, et tout le prix est rendu.", "Se queda como estaba y se devuelve todo el precio.";
    PeersFirst: "Buildings of this age: {}", "Bâtiments de cet âge : {}", "Edificios de esta edad: {}";
    AgeDone: "Behind you", "Derrière toi", "Superada";
    AgeNow: "You are here", "Tu es ici", "Estás aquí";
    AgeNext: "What it takes", "Ce qu'il faut", "Lo que hace falta";
    NotYet: "Not yet", "Pas encore", "Todavía no";
    AgeRising: "The works are under way", "Les travaux avancent", "Las obras avanzan";
    Walls: "Walls", "Murs", "Muros";
    Labor: "Work", "Travail", "Trabajo";
    Arms: "Arms", "Armes", "Armas";
    Lodging: "Homes", "Logements", "Viviendas";
    NewAge: "A new age begins", "Un nouvel âge commence", "Comienza una nueva edad";
    NewWares: "Every outpost now sells: {}", "Tous les comptoirs vendent maintenant : {}", "Todos los puestos ya venden: {}";
    TheyRise: "{} enters a new age", "{} entre dans un nouvel âge", "{} entra en una nueva edad";
    Renewed: "{}: converted", "{} : transformé", "{}: transformado";
    // Les découvertes, les traditions, et ce qu'elles donnent.
    FindHint: "Studied where knowledge is kept. Once learned, it is yours for good.", "S'étudie là où l'on garde le savoir. Une fois apprise, elle est à toi pour toujours.", "Se estudia donde se guarda el saber. Una vez aprendido, es tuyo para siempre.";
    NativeHint: "Found only on land like yours. Once learned, it is yours for good.", "Ne se trouve que sur un terrain comme le tien. Une fois apprise, elle est à toi pour toujours.", "Solo se encuentra en una tierra como la tuya. Una vez aprendido, es tuyo para siempre.";
    StudyNone: "Nothing under study: pick a discovery.", "Rien à l'étude : choisis une découverte.", "Nada en estudio: elige un descubrimiento.";
    StudyAll: "You know everything your ages can teach.", "Tu sais tout ce que tes époques peuvent apprendre.", "Ya sabes todo lo que tus edades enseñan.";
    ShelveHint: "Click to give it up. The whole price is returned.", "Clique pour y renoncer. Tout le prix est rendu.", "Haz clic para renunciar. Se devuelve todo el precio.";
    Known: "Already learned", "Déjà apprise", "Ya aprendido";
    AgeFirst: "First reach: {}", "Atteins d'abord : {}", "Alcanza antes: {}";
    Underway: "Already under study", "Déjà à l'étude", "Ya en estudio";
    StudyBusy: "Another study is under way there. Wait, or build a second one.", "Une autre étude y est en cours. Attends, ou bâtis-en un second.", "Allí ya hay otro estudio en curso. Espera o construye otro.";
    Learned: "Discovery: {}", "Découverte : {}", "Descubrimiento: {}";
    CreedAsk: "What will your people hold on to?", "Que gardera ton peuple ?", "¿Qué conservará tu pueblo?";
    CreedHint: "What you did most opens these three ways. Choose one, for the rest of the game.", "Ce que tu as le plus fait t'ouvre ces trois voies. Choisis-en une, pour toute la partie.", "Lo que más has hecho te abre estos tres caminos. Elige uno, para toda la partida.";
    CreedWaits: "A tradition to choose", "Une tradition à choisir", "Una tradición por elegir";
    CreedLater: "Later", "Plus tard", "Más tarde";
    CreedKept: "Your tradition: {}", "Ta tradition : {}", "Tu tradición: {}";
    CreedOnce: "Earned by what you did, kept for the rest of the game.", "Méritée par ce que tu as fait, gardée pour toute la partie.", "Ganada con lo que hiciste, para toda la partida.";
    StepStudy: "Select it and pick a first discovery. Hover over each one to see what it changes.", "Choisis-le, puis une première découverte. Passe la souris dessus pour voir ce qu'elle change.", "Selecciónalo y elige un primer descubrimiento. Pasa el ratón por encima para ver qué cambia.";
    GiftWood: "+{}% wood gathered", "+{} % de bois récolté", "+{} % de madera recolectada";
    GiftRock: "+{}% stone and ore mined", "+{} % de pierre et de minerai extraits", "+{} % de piedra y mineral extraídos";
    GiftField: "+{}% food from the fields", "+{} % de nourriture dans les champs", "+{} % de comida en los campos";
    GiftCraft: "+{}% tools and metal made", "+{} % d'outils et de métal fabriqués", "+{} % de herramientas y metal fabricados";
    GiftStudy: "+{}% knowledge, and quicker studies", "+{} % de savoir, et des études plus rapides", "+{} % de saber y estudios más rápidos";
    GiftBuild: "Building goes {}% faster", "Les chantiers vont {} % plus vite", "Las obras van un {} % más rápido";
    GiftLoad: "Everyone carries {} more per trip", "Chacun porte {} de plus à chaque voyage", "Cada uno lleva {} más en cada viaje";
    GiftHunt: "+{}% meat, and harder blows on beasts", "+{} % de viande, et des coups plus forts sur les bêtes", "+{} % de carne y golpes más fuertes a las bestias";
    GiftBow: "Hunters strike {}% harder", "Les chasseurs frappent {} % plus fort", "Los cazadores golpean un {} % más fuerte";
    GiftBlade: "Warriors strike {}% harder", "Les guerriers frappent {} % plus fort", "Los guerreros golpean un {} % más fuerte";
    GiftArmor: "Soldiers take {} less from every blow", "Les soldats perdent {} de moins à chaque coup", "Los soldados pierden {} menos con cada golpe";
    GiftWalls: "Buildings are {}% sturdier", "Les bâtiments sont {} % plus solides", "Los edificios son un {} % más sólidos";
    GiftWatch: "Towers and the hearth strike {}% harder", "Les tours et le foyer frappent {} % plus fort", "Las torres y el hogar golpean un {} % más fuerte";
    GiftMarch: "Soldiers walk {}% faster", "Les soldats marchent {} % plus vite", "Los soldados caminan un {} % más rápido";
    GiftCaravan: "Caravans carry {}% more", "Les caravanes portent {} % de plus", "Las caravanas llevan un {} % más";
    GiftPrice: "+{}% coins from trade", "+{} % de pièces au commerce", "+{} % de monedas con el comercio";
    GiftDrill: "Training goes {}% faster", "On forme les gens {} % plus vite", "La formación va un {} % más rápido";
    GiftMeal: "Meals last {}% longer", "Les repas durent {} % de plus", "Las comidas duran un {} % más";
    GiftFire: "Firewood lasts {}% longer in winter", "L'hiver, les bûches durent {} % de plus", "En invierno, la leña dura un {} % más";
    GiftSight: "Your people see {}% farther", "Les tiens voient {} % plus loin", "Los tuyos ven un {} % más lejos";
    GiftRoom: "Every home houses {} more", "Chaque logement accueille {} de plus", "Cada vivienda aloja {} más";
    GiftHeal: "The wounded recover near your buildings", "Les blessés guérissent près de tes bâtiments", "Los heridos se curan cerca de tus edificios";
    GiftTrail: "Woods and marshes no longer slow you down", "Les bois et les marais ne te ralentissent plus", "Los bosques y pantanos ya no te frenan";
    GiftFrost: "Fields grow all winter long", "Les champs poussent même l'hiver", "Los campos crecen incluso en invierno";
    FindFlint: "Knapped flint", "Silex taillé", "Sílex tallado";
    FindBasket: "Woven baskets", "Paniers tressés", "Cestas trenzadas";
    FindEmbers: "Kept embers", "Braises gardées", "Brasas guardadas";
    FindThrower: "Spear thrower", "Propulseur", "Propulsor";
    FindSmoking: "Smoked meat", "Viande fumée", "Carne ahumada";
    FindPlough: "Ard plough", "Araire", "Arado";
    FindWedge: "Bronze wedges", "Coins de bronze", "Cuñas de bronce";
    FindShield: "Round shield", "Bouclier rond", "Escudo redondo";
    FindWheel: "Solid wheel", "Roue pleine", "Rueda maciza";
    FindTablet: "Writing", "Écriture", "Escritura";
    FindCollar: "Horse collar", "Collier d'épaule", "Collera";
    FindCrane: "Treadwheel crane", "Grue à roue", "Grúa de rueda";
    FindLongbow: "Longbow", "Arc long", "Arco largo";
    FindRampart: "Machicolations", "Mâchicoulis", "Matacanes";
    FindCompass: "Compass", "Boussole", "Brújula";
    FindSteam: "Steam engine", "Machine à vapeur", "Máquina de vapor";
    FindCans: "Canned food", "Conserves", "Conservas";
    FindDynamite: "Dynamite", "Dynamite", "Dinamita";
    FindBayonet: "Bayonet", "Baïonnette", "Bayoneta";
    FindTelegraph: "Telegraph", "Télégraphe", "Telégrafo";
    FindGreenhouse: "Heated greenhouse", "Serre chauffée", "Invernadero";
    FindPenicillin: "Penicillin", "Pénicilline", "Penicilina";
    FindRadar: "Radar", "Radar", "Radar";
    FindVest: "Armoured vest", "Gilet renforcé", "Chaleco reforzado";
    FindContainer: "Shipping containers", "Conteneurs", "Contenedores";
    FindFusion: "Fusion core", "Cœur de fusion", "Núcleo de fusión";
    FindExosuit: "Exoskeleton", "Exosquelette", "Exoesqueleto";
    FindAegis: "Energy shield", "Bouclier d'énergie", "Escudo de energía";
    FindMind: "Synthetic mind", "Esprit de synthèse", "Mente sintética";
    FindPlasma: "Plasma blades", "Lames de plasma", "Hojas de plasma";
    FindSeeds: "Sorted seeds", "Semences triées", "Semillas escogidas";
    FindJars: "Sealed jars", "Jarres scellées", "Tinajas selladas";
    FindStirrup: "Stirrups", "Étriers", "Estribos";
    FindReaper: "Reaper", "Moissonneuse", "Segadora";
    FindFertilizer: "Fertilizer", "Engrais", "Abono";
    FindGlowwheat: "Star wheat", "Blé d'étoiles", "Trigo de estrellas";
    FindTrails: "Marked trails", "Pistes marquées", "Sendas marcadas";
    FindAdze: "Adze", "Herminette", "Azuela";
    FindCharcoal: "Charcoal kiln", "Meule à charbon", "Carbonera";
    FindSawblade: "Circular saw", "Scie circulaire", "Sierra circular";
    FindCamouflage: "Camouflage net", "Filet de camouflage", "Red de camuflaje";
    FindTreehouse: "Tree houses", "Arbres-maisons", "Casas árbol";
    FindStilts: "Stilts", "Échasses", "Zancos";
    FindPeat: "Dried peat", "Tourbe séchée", "Turba seca";
    FindSluice: "Sluice gates", "Vannes", "Compuertas";
    FindDredge: "Dredge", "Drague", "Draga";
    FindAirboat: "Airboat", "Hydroglisseur", "Hidrodeslizador";
    FindAlgae: "Nourishing algae", "Algues nourricières", "Algas nutritivas";
    FindAntler: "Antler pick", "Pic en bois de cerf", "Pico de asta";
    FindTerrace: "Terraces", "Terrasses", "Terrazas";
    FindCheese: "Mountain cheese", "Fromage d'alpage", "Queso de montaña";
    FindCablecar: "Cable car", "Téléphérique", "Teleférico";
    FindBunker: "Rock shelter", "Abri dans la roche", "Refugio en la roca";
    FindLaser: "Plasma drill", "Foreuse à plasma", "Perforadora de plasma";
    FindObsidian: "Obsidian blades", "Lames d'obsidienne", "Hojas de obsidiana";
    FindMould: "Lava moulds", "Moules de lave", "Moldes de lava";
    FindBath: "Hot springs", "Bains chauds", "Baños calientes";
    FindConcrete: "Ash cement", "Ciment de cendre", "Cemento de ceniza";
    FindGeothermal: "Geothermal power", "Géothermie", "Geotermia";
    FindCeramic: "Ceramic armour", "Armure de céramique", "Armadura de cerámica";
    CreedWood: "People of the woods", "Peuple des bois", "Pueblo de los bosques";
    DeedWood: "{} wood brought home", "{} bois rapportés", "{} de madera traída";
    CreedStone: "People of the stone", "Peuple de la pierre", "Pueblo de la piedra";
    DeedStone: "{} stone and ore brought home", "{} pierre et minerai rapportés", "{} de piedra y mineral traídos";
    CreedField: "People of the fields", "Peuple des champs", "Pueblo de los campos";
    DeedField: "{} food from the fields", "{} vivres tirés des champs", "{} de comida de los campos";
    CreedHunt: "People of the hunt", "Peuple de la chasse", "Pueblo de la caza";
    DeedHunt: "{} meat from the hunt", "{} vivres tirés de la chasse", "{} de comida de la caza";
    CreedTrade: "People of the trade roads", "Peuple des routes", "Pueblo de las rutas";
    DeedTrade: "{} coins earned by trade", "{} pièces gagnées au commerce", "{} monedas ganadas con el comercio";
    CreedForge: "People of the fire", "Peuple du feu", "Pueblo del fuego";
    DeedForge: "{} tools and metal made", "{} outils et métal fabriqués", "{} herramientas y metal fabricados";
    CreedBuild: "The builders", "Peuple bâtisseur", "Pueblo constructor";
    DeedBuild: "Buildings finished: {}", "Bâtiments finis : {}", "Edificios terminados: {}";
    CreedLore: "The scholars", "Peuple savant", "Pueblo sabio";
    DeedLore: "{} knowledge gathered", "{} savoir rassemblé", "{} de saber reunido";
    CreedWar: "The warriors", "Peuple guerrier", "Pueblo guerrero";
    DeedWar: "Enemies struck down: {}", "Ennemis abattus : {}", "Enemigos abatidos: {}";
    CreedWall: "People of the ramparts", "Peuple des remparts", "Pueblo de las murallas";
    DeedWall: "Damage taken by your walls: {}", "Dégâts reçus par tes murs : {}", "Daño recibido por tus muros: {}";
    CreedRoad: "The wayfarers", "Peuple voyageur", "Pueblo viajero";
    DeedRoad: "{}% of the island explored", "{} % de l'île explorée", "{} % de la isla explorada";
    CreedThrift: "The enduring", "Peuple endurant", "Pueblo resistente";
    DeedThrift: "Hunger or cold endured: {}", "Faim ou froid endurés : {}", "Hambre o frío soportados: {}";
    CreedKin: "The great family", "Grande famille", "Gran familia";
    DeedKin: "People raised: {}", "Personnes formées : {}", "Personas formadas: {}";
    CreedCalm: "The peaceful", "Peuple paisible", "Pueblo pacífico";
    DeedCalm: "Time spent in peace: {}", "Temps passé en paix : {}", "Tiempo pasado en paz: {}";
    // L'île, son caractère, et ce qui l'annonce.
    CalmName: "Quiet island", "Île paisible", "Isla apacible";
    CalmHint: "Nothing stirs here but you and your rivals. Build in peace.", "Ici, rien ne bouge que toi et tes rivaux. Bâtis en paix.", "Aquí solo os movéis tú y tus rivales. Construye en paz.";
    TidesName: "Great tides", "Grandes marées", "Grandes mareas";
    TidesHint: "Every three minutes, the sea covers the beaches for a while. At low tide, go and cut the rock out at sea.", "Toutes les trois minutes, la mer recouvre les plages un moment. À marée basse, va tailler le rocher du large.", "Cada tres minutos, el mar cubre las playas un rato. Con la marea baja, ve a picar la roca de mar adentro.";
    WildName: "Rampant forest", "Forêt envahissante", "Bosque invasor";
    WildHint: "The forest gains ground everywhere and grows back fast. Walk, build and fell, or it will close in on you.", "La forêt gagne partout et repousse vite. Marche, bâtis, coupe, ou elle se refermera sur toi.", "El bosque avanza por todas partes y rebrota deprisa. Camina, construye y tala, o se cerrará sobre ti.";
    MistName: "Returning mist", "Brume qui revient", "Niebla que vuelve";
    MistHint: "What you stop watching goes back into the mist after a minute and a half. Keep an eye on what matters.", "Ce que tu ne regardes plus retourne à la brume en une minute et demie. Garde un œil sur ce qui compte.", "Lo que dejas de mirar vuelve a la niebla en un minuto y medio. No pierdas de vista lo importante.";
    FireName: "Waking volcano", "Volcan qui se réveille", "Volcán que despierta";
    FireHint: "Every four to five minutes, the volcano spits fire. Flee the red circles, then farm its ash: fields give half as much again.", "Toutes les quatre à cinq minutes, le volcan crache le feu. Fuis les cercles rouges, puis cultive ses cendres : les champs y donnent moitié plus.", "Cada cuatro o cinco minutos, el volcán escupe fuego. Huye de los círculos rojos y luego cultiva su ceniza: los campos dan la mitad más.";
    LongName: "Long winter", "Long hiver", "Largo invierno";
    LongHint: "Winter lasts three minutes instead of two, and in the end every field freezes. Lay in food and wood.", "L'hiver dure trois minutes au lieu de deux, et finit par geler tous les champs. Garde à manger et du bois.", "El invierno dura tres minutos en vez de dos y acaba helando todos los campos. Guarda comida y leña.";
    DeepComes: "Deep cold is coming: every field will freeze", "Le grand froid arrive : tous les champs vont geler", "Llega el gran frío: todos los campos se helarán";
    TideComes: "The sea is rising: leave the beaches!", "La mer monte : quitte les plages !", "El mar sube: ¡deja las playas!";
    TideHigh: "High tide: the beaches are under water", "Marée haute : les plages sont sous l'eau", "Marea alta: las playas están bajo el agua";
    TideGone: "The sea pulls back: the beaches are clear", "La mer se retire : les plages sont libres", "El mar se retira: las playas quedan libres";
    FireWakes: "The volcano is rumbling: flee the red circles!", "Le volcan gronde : fuis les cercles rouges !", "El volcán ruge: ¡huye de los círculos rojos!";
    FireFalls: "It is raining fire!", "Il pleut du feu !", "¡Llueve fuego!";
    Burned: "The volcano has hit us!", "Le volcan nous a touchés !", "¡El volcán nos ha alcanzado!";
    AshLies: "The ash feeds the fields at the foot of the volcano", "Les cendres nourrissent les champs au pied du volcan", "La ceniza alimenta los campos al pie del volcán";
    AshHere: "Ash: half as much food again", "Cendres : moitié plus de nourriture", "Ceniza: la mitad más de comida";
    MistComes: "The mist is closing in behind you", "La brume se referme derrière toi", "La niebla se cierra a tu espalda";
    WildGains: "The forest is gaining ground", "La forêt gagne du terrain", "El bosque gana terreno";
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
