use std::sync::Arc;

use serde::{Deserialize, Serialize};

use crate::ages::{Rise, padded};
use crate::bot::Bot;
use crate::dam::{Breach, Dam};
use crate::fauna::{Fauna, NOBODY};
use crate::giant::{Act, GIRTH, Giant};
use crate::grid::HEX;
use crate::hire::Hire;
use crate::land::{Land, No, Spot};
use crate::lava::Spill;
use crate::legend::{Deeds, Fame, Legend};
use crate::lore::{Creed, GIFTS, Gift, Lesson, Mind, Study};
use crate::mapgen::{GameMap, Rules, Setup, Wealth};
use crate::math::{HASH, around, hash_int, length};
use crate::ranks::Ranks;
use crate::relic::Ruin;
use crate::roads::Roads;
use crate::sea::Harbor;
use crate::season::Home;
use crate::sides::Call;
use crate::sight::Sight;
use crate::tale::Tale;
use crate::temper::Sapling;
use crate::terrain::Biome;
use crate::ties::Boon;
use crate::trade::{Post, Route};
use crate::trails::Trails;
use crate::walk::{Goal, slots};
use crate::works::{ENOUGH, ENOUGH_MAX, GOODS, Good, Kind, Make, POP_MAX, QUEUE_MAX, START, Stock};

/// Ce que l'on désigne d'un clic.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub enum Target {
    Unit(u32),
    Building(u32),
    /// Une case de forêt ou de gisement.
    Node(u32),
    Beast(u32),
    /// Un comptoir. Il n'est à personne, et l'on ne peut rien lui faire.
    Post(u32),
    /// Les ruines d'un village d'autrefois.
    Ruin(u32),
    /// Le gardien de l'île.
    Giant,
}

/// Comment on s'y rend.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Walk {
    /// Tout droit, sans se battre.
    Go,
    /// En attaquant ce que l'on croise.
    March,
    /// Aller et retour, en attaquant ce que l'on croise.
    Patrol,
}

/// Où vont ceux qui sortent d'un bâtiment, et ce qu'ils y font.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Rally {
    pub x: i32,
    pub z: i32,
    pub on: Option<Target>,
}

/// `after` : une fois fini ce que l'on fait déjà.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Command {
    /// L'ordinateur mène ce village pendant que son joueur est parti, ou le lui rend. Seule la table de l'hôte le dit.
    Lead {
        on: bool,
    },
    Move {
        units: Vec<u32>,
        x: i32,
        z: i32,
        how: Walk,
        after: bool,
    },
    /// Récolter, bâtir, travailler, déposer ou attaquer, selon la cible.
    Use {
        units: Vec<u32>,
        on: Target,
        after: bool,
    },
    Stop {
        units: Vec<u32>,
    },
    /// Se battre sans quitter sa place.
    Hold {
        units: Vec<u32>,
    },
    /// Rompre les rangs : chacun y court à son allure.
    Rush {
        units: Vec<u32>,
    },
    Build {
        units: Vec<u32>,
        make: Make,
        x: i32,
        z: i32,
        /// Son orientation, en 256e de tour.
        turn: u8,
        after: bool,
    },
    Train {
        building: u32,
        kind: Kind,
    },
    /// Fait passer ce bâtiment à l'époque du foyer ; pour le foyer, à la suivante.
    Rise {
        building: u32,
    },
    /// Que ses bâtiments suivent son foyer d'eux-mêmes, ou plus.
    Renew {
        on: bool,
    },
    /// Retire le dernier de la file, et rend ce que cela coûtait.
    Untrain {
        building: u32,
    },
    /// Arrête les travaux de ce bâtiment, et rend leur prix.
    Renounce {
        building: u32,
    },
    Rally {
        buildings: Vec<u32>,
        to: Rally,
    },
    /// Où ce marché envoie ses caravanes. `None` : nulle part.
    Route {
        market: u32,
        route: Option<Route>,
    },
    /// Jusqu'où remplir la réserve de ce que l'on fabrique.
    Enough {
        good: Good,
        most: i32,
    },
    /// Abandonne un chantier, dont le prix est rendu, ou démolit un bâtiment.
    Raze {
        building: u32,
    },
    /// Étudier cela dans cette maison du savoir.
    Study {
        building: u32,
        lesson: Lesson,
    },
    /// Renoncer à ce que l'on y étudie, et en reprendre le prix.
    Shelve {
        building: u32,
    },
    /// Garder cette tradition, parmi celles que l'on propose.
    Follow {
        creed: Creed,
    },
    /// Découvrir l'île tout seul. Pour ceux qui savent se battre.
    Scout {
        units: Vec<u32>,
        after: bool,
    },
    /// Engager les mercenaires de ce comptoir, ou prolonger le contrat de ceux que l'on en a.
    Hire {
        post: u32,
    },
    /// Ce que le navire de ce port rapporte du large. Rien de précisé : ce qui manque.
    Embark {
        port: u32,
        buy: Option<Good>,
    },
    /// Envoyer cela à un allié.
    Send {
        to: u8,
        good: Good,
        n: i32,
    },
    /// Appeler ses alliés là.
    Call {
        x: i32,
        z: i32,
    },
    GiveUp,
    /// Ouvrir les vannes de ce barrage, ou les fermer.
    Sluice {
        dam: u32,
        open: bool,
    },
}

/// Un ordre et le joueur qui l'a donné.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Order {
    pub player: u8,
    pub command: Command,
}

/// Un endroit où aller, et la case qui y mène.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Place {
    pub x: i32,
    pub z: i32,
    pub(crate) cell: u32,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
pub enum Task {
    #[default]
    Idle,
    Hold,
    Go(Place),
    March(Place),
    /// Le second endroit est celui d'où l'on vient.
    Patrol(Place, Place),
    Build(u32),
    /// Réparer ce bâtiment.
    Mend(u32),
    Gather(u32, Good),
    Work(u32),
    /// Porter au dépôt ce que l'on a dans les bras.
    Haul,
    Attack(Target),
    /// Aller voir là où personne n'est encore allé.
    Scout(Place),
    /// Abattre cette bête, la rapporter, et recommencer.
    Hunt(u32),
    /// Commercer pour ce marché. `true` : en route vers l'autre bout.
    Trade(u32, bool),
    /// Son contrat est fini : rentrer à ce comptoir. Plus personne ne lui commande.
    Leave(u32),
    /// Fouiller ces ruines, et rapporter ce que l'on y apprend.
    Dig(u32),
    /// Prendre soin du gardien, jusqu'à ce que sa colère passe.
    Soothe,
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Unit {
    pub id: u32,
    pub owner: u8,
    pub kind: Kind,
    pub x: i32,
    pub z: i32,
    pub hp: i32,
    /// L'époque de l'endroit où on l'a formé, dont dépend ce qu'il vaut.
    #[serde(default)]
    pub age: u8,
    /// Le sol de cet endroit, dont dépend la bête que monte un cavalier.
    #[serde(default)]
    pub ground: Biome,
    pub goal: Option<Goal>,
    pub task: Task,
    /// Ce que l'on fera ensuite.
    pub next: Vec<Task>,
    /// Le travail que l'on reprend après un chantier.
    pub habit: Option<Task>,
    #[serde(with = "padded")]
    pub load: Stock,
    /// Où en est le travail en cours.
    pub wait: u16,
    /// Avant le prochain coup.
    pub cool: u16,
    /// L'ennemi que l'on a repéré.
    pub foe: Option<Target>,
    /// Combien de fois de suite on n'a pas pu arriver.
    pub lost: u8,
    /// Vrai pendant que les mains travaillent ou frappent.
    pub busy: bool,
    /// Depuis combien de pas on court : une monture lancée charge.
    #[serde(default)]
    pub run: u8,
    /// Un mercenaire : d'où il vient, et jusqu'à quand il reste.
    #[serde(default)]
    pub hire: Option<Hire>,
    /// Ceux avec qui on marche en rang, et le pas que cela demande. Zéro : chacun pour soi, à son allure.
    #[serde(default)]
    pub troop: u32,
    #[serde(default)]
    pub pace: u16,
    /// Ce qu'il a déjà fait, et ce qui en a fait une légende : voir `legend`.
    #[serde(default)]
    pub deeds: Deeds,
    #[serde(default)]
    pub fame: Option<Fame>,
}

impl Unit {
    pub(crate) fn new((id, owner): (u32, u8), kind: Kind, (x, z): (i32, i32)) -> Self {
        Self {
            id,
            owner,
            kind,
            x,
            z,
            hp: kind.trade().hp,
            age: 0,
            ground: Biome::default(),
            goal: None,
            task: Task::Idle,
            next: Vec::new(),
            habit: None,
            load: [0; GOODS],
            wait: 0,
            cool: 0,
            foe: None,
            lost: 0,
            busy: false,
            run: 0,
            hire: None,
            troop: 0,
            pace: 0,
            deeds: Deeds::default(),
            fame: None,
        }
    }

    /// Ce que l'on porte le plus, et combien en tout.
    pub fn carried(&self) -> Option<(Good, i32)> {
        let best = Good::ALL.into_iter().rev().max_by_key(|&g| self.load[g as usize])?;
        Some((best, self.load.iter().sum())).filter(|(_, n)| *n > 0)
    }

    pub fn idle(&self) -> bool {
        self.task == Task::Idle && self.goal.is_none() && self.foe.is_none()
    }

    /// Il prend soin du gardien, qui ne lui fera rien.
    pub fn soothes(&self) -> bool {
        self.task == Task::Soothe
    }

    /// Il vit au village : il y mange et y prend une place. Une caravane et un mercenaire se débrouillent.
    pub fn dwells(&self) -> bool {
        self.kind != Kind::Caravan && self.hire.is_none()
    }
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Building {
    pub id: u32,
    pub owner: u8,
    pub make: Make,
    /// Le terrain où il est, qui décide de sa forme.
    #[serde(default)]
    pub ground: Biome,
    pub x: i32,
    pub z: i32,
    pub turn: u8,
    pub hp: i32,
    /// Le travail déjà fourni, jusqu'à `whole`.
    pub built: u32,
    pub queue: Vec<Kind>,
    pub made: u16,
    pub rally: Option<Rally>,
    pub cool: u16,
    /// Où vont ses caravanes, pour un marché.
    #[serde(default)]
    pub route: Option<Route>,
    /// Son ponton et son navire, s'il est au bord de la mer : voir `sea`.
    #[serde(default)]
    pub harbor: Option<Harbor>,
    /// Son époque, et ses travaux s'il en change.
    #[serde(default)]
    pub age: u8,
    #[serde(default)]
    pub rise: Option<Rise>,
    /// Ce que l'on y étudie, pour une maison du savoir.
    #[serde(default)]
    pub study: Option<Study>,
    /// Son compagnon est à côté : voir `ties.rs`.
    #[serde(default)]
    pub paired: bool,
    /// L'eau que retient un barrage : voir `dam`.
    #[serde(default)]
    pub dam: Option<Dam>,
}

impl Building {
    pub fn whole(&self) -> u32 {
        2 * self.make.plan().work
    }

    pub fn done(&self) -> bool {
        self.built >= self.whole()
    }

    /// Fini, mais abîmé.
    pub fn hurt(&self) -> bool {
        self.done() && self.hp < self.full()
    }

    /// Ce que coûte de le réparer d'ici à ce qu'il ait tant de points. Par petits bouts ou d'un coup, le total est le même.
    pub fn repairs(&self, to: i32) -> Stock {
        let full = self.full();
        self.make.mending(self.ground, self.age).map(|n| n * to / full - n * self.hp / full)
    }

    /// Jusqu'où l'on voit d'ici. Un chantier n'a pas encore d'étage.
    pub fn view(&self) -> i32 {
        if self.done() { self.make.view() } else { 4000 }
    }

    /// Peut-on dire où vont ceux qui en sortent ? Une caravane, elle, a déjà sa route.
    pub fn rallies(&self) -> bool {
        self.make != Make::Market && !self.make.plan().trains.is_empty()
    }

    /// Où en est celui que l'on forme, en millièmes.
    pub fn progress(&self) -> i32 {
        self.queue.first().map_or(0, |k| i32::from(self.made) * 1000 / i32::from(self.drill(*k)))
    }
}

/// Un trait en vol. Il touche toujours sa cible.
#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Arrow {
    pub from: (i32, i32),
    pub on: Target,
    /// Qui l'a tiré : d'une tour, il part de plus haut.
    pub by: Target,
    pub damage: i32,
    pub raze: i32,
    pub start: u32,
    pub land: u32,
    /// L'époque de l'arme : un javelot, une flèche, une balle, un rayon.
    #[serde(default)]
    pub age: u8,
    /// Ce que lance un engin : un rocher, un boulet, une fusée.
    #[serde(default)]
    pub heavy: bool,
}

/// Ce qui vient de se passer, pour les images et les sons. Ne compte pas dans l'empreinte.
#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Event {
    Died(Unit),
    Fell(Building),
    Placed(u32),
    Built(u32),
    /// Ce bâtiment change d'époque : les travaux commencent, puis finissent.
    Rising(u32),
    Risen(u32),
    /// Ce joueur entre dans une nouvelle époque.
    Epoch(u8),
    /// L'ordinateur mène maintenant ce village, ou le rend.
    Led {
        player: u8,
        on: bool,
    },
    /// On a fini d'étudier cela dans cette maison.
    Learned {
        player: u8,
        house: u32,
        lesson: Lesson,
    },
    /// Ce joueur a une tradition à choisir, puis il l'a choisie.
    Offered(u8),
    Followed(u8, Creed),
    /// Ce joueur a fini de fouiller ces ruines, et y a retrouvé cela.
    Unearthed {
        player: u8,
        ruin: u32,
        lesson: Option<Lesson>,
    },
    /// Ce qui arrive au gardien, et à cause de quel joueur, ou grâce à lui.
    Giant(Act, u8),
    /// Celui-là est devenu une légende ; celle-ci, dans la liste, est tombée.
    Famed(u32),
    Mourned(usize),
    /// Tous les comptoirs vendent désormais cette matière.
    Wares(Good),
    Trained(u32),
    /// Les travaux de ce bâtiment sont finis, et tant de gens y ont pris la tenue de l'époque.
    Outfitted {
        house: u32,
        kind: Kind,
        count: u32,
    },
    /// Quelqu'un tire, d'ici, avec une arme de cette époque.
    Loosed {
        age: u8,
        heavy: bool,
        x: i32,
        z: i32,
    },
    /// Il ne reste rien dans cette case.
    Spent(u32),
    /// Un coup porté, et à qui.
    Hurt {
        owner: u8,
        on: Target,
        by: Option<Target>,
        x: i32,
        z: i32,
    },
    Out(u8),
    /// La Merveille de ce joueur s'est éveillée : la partie est finie.
    Crowned(u8),
    /// Une caravane vient de vendre.
    Traded {
        unit: u32,
        coin: i32,
    },
    /// Un marché propose une route à celui d'un autre, ou accepte la sienne.
    Offer {
        from: u32,
        to: u32,
    },
    /// Une caravane est tombée, et ce que son pilleur en a pris.
    Looted {
        from: u8,
        to: Option<u8>,
        x: i32,
        z: i32,
        load: Stock,
    },
    /// Un bois a repoussé dans cette case.
    Grown(u32),
    /// Les fumées d'alentour ont fini par salir la terre de ce champ.
    Sooted(u32),
    /// Une bombe du volcan touche le sol.
    Blast {
        x: i32,
        z: i32,
    },
    /// La lave atteint ce bâtiment, qui commence à brûler.
    Scorched {
        building: u32,
    },
    /// Un éclaireur de ce joueur n'a plus rien à découvrir.
    Charted(u8),
    /// Ce joueur engage les mercenaires de ce comptoir, ou les garde un contrat de plus.
    Hired {
        player: u8,
        post: u32,
        more: bool,
    },
    /// Leur contrat est fini.
    Dismissed {
        player: u8,
        post: u32,
    },
    /// Le navire de ce port vient de décharger cela.
    Landed {
        port: u32,
        load: Stock,
    },
    /// Un allié en envoie à un autre.
    Sent {
        from: u8,
        to: u8,
        good: Good,
        n: i32,
    },
    /// Ce joueur appelle les siens à cet endroit.
    Called {
        player: u8,
        x: i32,
        z: i32,
    },
    /// Cette bête est touchée, ou à terre.
    Struck(u32),
    Downed(u32),
    /// Le lac de ce barrage est plein.
    Brimmed(u32),
    /// Il se vide d'un coup, et la vague part de là. `broke` : on ne l'a pas ouvert, il a cédé.
    Burst {
        dam: u32,
        owner: u8,
        x: i32,
        z: i32,
        broke: bool,
    },
    /// La vague emporte celui-là, d'ici jusqu'à la rive. S'il en meurt, on l'apprend comme d'habitude.
    Swept {
        dam: u32,
        on: Target,
        owner: u8,
        x: i32,
        z: i32,
    },
}

const GROUP_MAX: usize = 400;
const NEXT_MAX: usize = 12;
/// La part de ses points qu'a un chantier avant le premier coup de marteau.
const GROUNDWORK: i32 = 10;

/// La partie entière, avancée d'un pas à la fois.
pub struct World {
    pub map: Arc<GameMap>,
    pub tick: u32,
    pub land: Land,
    /// Rangés par identifiant, comme les bâtiments.
    pub units: Vec<Unit>,
    pub buildings: Vec<Building>,
    /// L'eau des barrages tombés, tant qu'elle n'est pas passée.
    pub breaches: Vec<Breach>,
    /// La lave de la dernière éruption.
    pub(crate) spill: Spill,
    pub arrows: Vec<Arrow>,
    pub posts: Vec<Post>,
    /// Ce qu'il reste des villages d'autrefois.
    pub ruins: Vec<Ruin>,
    /// Le géant qui dort sur l'île, s'il y avait la place : voir `giant`.
    pub giant: Option<Giant>,
    /// Ceux qui se sont fait un nom, vivants ou non.
    pub legends: Vec<Legend>,
    /// Ce que valent les choses au large, pour tous les ports.
    pub offing: Post,
    pub stock: Vec<Stock>,
    /// La réserve à partir de laquelle les ateliers de chacun s'arrêtent.
    pub enough: Vec<Stock>,
    /// Qui a demandé de tout transformer : voir `ages`.
    pub(crate) renews: Vec<bool>,
    /// Ce que chacun mange et brûle, et ce qui lui en manque.
    pub(crate) homes: Vec<Home>,
    /// Ce que chacun sait, et ce que cela lui donne : le second se déduit du premier.
    pub(crate) minds: Vec<Mind>,
    pub(crate) gifts: Vec<[i32; GIFTS]>,
    pub out: Vec<bool>,
    /// Le premier joueur du camp de chacun : voir `sides`.
    pub(crate) camps: Vec<u8>,
    pub calls: Vec<Call>,
    pub trails: Trails,
    pub roads: Roads,
    /// Ce qu'est devenue la terre de chaque case, de salie à soignée.
    pub(crate) soil: Vec<i8>,
    /// Les jeunes pousses, rangées par case.
    pub saplings: Vec<Sapling>,
    pub fauna: Fauna,
    pub(crate) sight: Sight,
    /// Les joueurs que tient l'ordinateur. Ils jouent pareil partout.
    pub bots: Vec<Bot>,
    pub events: Vec<Event>,
    pub tales: Vec<Tale>,
    pub rules: Rules,
    /// La vitesse du travail : deux d'ordinaire, trois en partie rapide.
    pub(crate) pace: u16,
    pub(crate) next_id: u32,
    /// Celui dont la Merveille s'est éveillée la première : il a gagné.
    pub(crate) crowned: Option<u8>,
}

impl World {
    pub fn new(setup: &Setup) -> Self {
        Self::on(Arc::new(GameMap::generate(setup)), setup.rules)
    }

    pub fn on(map: Arc<GameMap>, rules: Rules) -> Self {
        let mut world = Self::bare(map, rules);
        world.inherit();
        world.nestle();
        for p in 0..world.out.len() {
            world.settle(p as u8);
        }
        world.populate();
        world.watch();
        world.events.clear();
        world
    }

    /// L'île, avant que quiconque n'y arrive.
    pub(crate) fn bare(map: Arc<GameMap>, rules: Rules) -> Self {
        let players = map.starts.len();
        let camps = Setup { rules, ..map.setup.clone() }.camps();
        let stock = START.map(|v| match rules.wealth {
            Wealth::Low => v * 2 / 3,
            Wealth::Normal => v,
            Wealth::High => v * 5 / 2,
        });
        let post = |c: &usize| Post::new(map.terrain.grid.center(*c), map.terrain.biome[*c]);
        let posts: Vec<Post> = map.posts.iter().map(post).collect();
        let mut land = Land::new(&map.terrain, &map.starts);
        land.settle(&posts);
        Self {
            land,
            offing: Post::offing(map.luck()),
            posts,
            ruins: Vec::new(),
            giant: None,
            legends: Vec::new(),
            trails: Trails::new(&map.terrain.grid),
            roads: Roads::default(),
            soil: vec![0; map.terrain.grid.len()],
            saplings: Vec::new(),
            fauna: Fauna::default(),
            sight: Sight::new(map.terrain.grid.len(), players, &rules, map.temper),
            map,
            tick: 0,
            units: Vec::new(),
            buildings: Vec::new(),
            breaches: Vec::new(),
            spill: Spill::default(),
            arrows: Vec::new(),
            stock: vec![stock; players],
            enough: vec![Good::ALL.map(|g| if g.crafted() { ENOUGH } else { i32::MAX }); players],
            renews: vec![false; players],
            homes: vec![Home::default(); players],
            minds: vec![Mind::default(); players],
            gifts: vec![[0; GIFTS]; players],
            out: vec![false; players],
            camps,
            calls: Vec::new(),
            bots: Vec::new(),
            events: Vec::new(),
            tales: vec![Tale::default(); players],
            rules,
            pace: if rules.fast { 3 } else { 2 },
            next_id: 0,
            crowned: None,
        }
    }

    /// Un foyer déjà bâti, tourné vers le milieu de l'île, et les premiers habitants autour.
    fn settle(&mut self, player: u8) {
        let start = self.map.starts[player as usize];
        let (x, z) = self.land.grid().center(start);
        let (w, h) = self.land.grid().span();
        let away = |a: i32| {
            let (ax, az) = around(x, z, a, 4 * HEX);
            (length(w / 2 - ax, h / 2 - az), a)
        };
        let turn = (0..24).min_by_key(|&a| away(a)).unwrap_or(0) * 32 / 3;
        self.found(player, Make::Hearth, x, z, turn as u8);
        let hearth = self.buildings.last_mut().expect("le foyer que l'on vient de poser");
        hearth.built = hearth.whole();
        hearth.hp = hearth.full();
        let cells: Vec<usize> = self.land.grid().within(start, 2).into_iter().skip(1).take(8).collect();
        for (k, cell) in cells.into_iter().enumerate() {
            let (x, z) = self.land.grid().center(cell);
            self.born(player, if k < 6 { Kind::Settler } else { Kind::Hunter }, x, z);
        }
    }

    pub fn step(&mut self, orders: &[Order]) {
        self.events.clear();
        for order in orders {
            self.obey(order);
        }
        self.calls.retain(|c| c.until > self.tick);
        let mut bots = std::mem::take(&mut self.bots);
        for bot in &mut bots {
            for command in bot.think(self) {
                self.obey(&Order { player: bot.player, command });
            }
        }
        self.bots = bots;
        self.land.refresh(self.tick);
        self.pair();
        self.live();
        self.dismiss();
        self.toil();
        self.produce();
        self.follow_up();
        self.refit();
        self.kindle();
        self.ponder();
        self.shoot();
        self.sail();
        self.pave();
        self.align();
        self.walk();
        self.spread_out();
        self.guard();
        self.roam();
        self.weather();
        self.spread();
        self.stir();
        self.exalt();
        self.brim();
        self.bury();
        self.tell();
        self.trails.regrow(self.tick);
        self.haggle();
        self.tick += 1;
        self.overflow();
        self.watch();
    }

    /// Deux ordinateurs qui jouent la même partie trouvent le même nombre.
    pub fn hash(&self) -> u32 {
        let mut h = hash_int(hash_int(HASH, self.tick as i32), self.next_id as i32);
        h = hash_int(h, self.crowned.map_or(-1, i32::from));
        h = hash_int(h, self.renews.iter().fold(0, |all, on| all << 1 | i32::from(*on)));
        let mut add = |values: &[i32]| h = values.iter().fold(h, |h, v| hash_int(h, *v));
        for u in &self.units {
            add(&[u.id as i32, i32::from(u.owner), u.kind as i32, u.x, u.z, u.hp, i32::from(u.wait), i32::from(u.cool)]);
            add(&u.load);
            add(&[i32::from(u.age), u.ground as i32, i32::from(u.run)]);
            add(&[i32::from(u.lost), i32::from(u.busy), u.next.len() as i32]);
            add(&[u.troop as i32, i32::from(u.pace)]);
            add(&u.deeds.digits());
            if let Some(hire) = u.hire {
                add(&[hire.post as i32, hire.until as i32]);
            }
            add(&u.task.digits());
            add(&u.habit.map_or([0; 4], Task::digits));
            add(&u.foe.map_or([0; 2], Target::digits));
            if let Some(g) = &u.goal {
                add(&g.digits());
            }
        }
        for b in &self.buildings {
            add(&[b.id as i32, i32::from(b.owner), b.make as i32, b.x, b.z, i32::from(b.turn), b.hp, b.built as i32]);
            add(&[i32::from(b.made), i32::from(b.cool), b.queue.len() as i32, i32::from(b.age), i32::from(b.paired)]);
            if let Some(r) = b.rise {
                add(&[i32::from(r.to), i32::from(r.left)]);
            }
            if let Some(s) = b.study {
                add(&s.digits());
            }
            if let Some(r) = b.rally {
                add(&[r.x, r.z]);
            }
            if let Some(r) = b.route {
                add(&r.to.digits());
                add(&[r.sell, r.buy].map(|g| g.map_or(-1, |g| g as i32)));
            }
            if let Some(h) = &b.harbor {
                h.digits().for_each(|v| add(&[v]));
                add(&self.offing.rates);
            }
            if let Some(dam) = &b.dam {
                add(&dam.digits());
            }
        }
        for b in &self.breaches {
            add(&[b.id as i32]);
            add(&b.dam.digits());
        }
        self.spill.stops.iter().for_each(|s| add(&[i32::from(*s)]));
        for post in &self.posts {
            add(&post.rates);
            if post.rest > 0 {
                add(&[post.rest as i32]);
            }
        }
        for r in &self.ruins {
            add(&[r.left, r.x, r.z]);
            r.stones.iter().for_each(|s| add(&[s.x, s.z]));
        }
        if let Some(g) = &self.giant {
            add(&g.digits());
        }
        for l in &self.legends {
            add(&l.digits());
        }
        for c in &self.calls {
            add(&[i32::from(c.player), c.x, c.z, c.until as i32]);
        }
        for a in &self.arrows {
            add(&a.on.digits());
            add(&[a.damage, a.land as i32]);
        }
        for s in self.stock.iter().chain(&self.enough) {
            add(s);
        }
        for home in &self.homes {
            home.digits().for_each(|v| add(&[v]));
        }
        for mind in &self.minds {
            mind.digits().for_each(|v| add(&[v]));
        }
        for four in self.soil.chunks(4) {
            add(&[four.iter().fold(0, |all, v| all << 8 | i32::from(*v as u8))]);
        }
        for s in &self.saplings {
            add(&[s.cell as i32, s.ripe as i32]);
        }
        for b in &self.fauna.beasts {
            add(&b.digits());
        }
        for w in &self.roads.ways {
            add(&[w.from as i32, i32::from(w.age), w.path.len() as i32]);
            w.path.iter().for_each(|p| add(&[p.0, p.1]));
        }
        for pair in self.land.left.chunks(2) {
            add(&[pair.iter().fold(0, |all, w| all << 16 | i32::from(*w))]);
        }
        self.trails.hash(h)
    }

    pub fn unit(&self, id: u32) -> Option<&Unit> {
        self.units.binary_search_by_key(&id, |u| u.id).ok().map(|k| &self.units[k])
    }

    pub fn building(&self, id: u32) -> Option<&Building> {
        self.buildings.binary_search_by_key(&id, |b| b.id).ok().map(|k| &self.buildings[k])
    }

    pub(crate) fn building_mut(&mut self, id: u32) -> Option<&mut Building> {
        self.buildings.binary_search_by_key(&id, |b| b.id).ok().map(|k| &mut self.buildings[k])
    }

    /// Le propriétaire, la place et la taille de ce que l'on vise. On ne vise pas un mercenaire qui rentre chez lui.
    pub fn locate(&self, target: Target) -> Option<(u8, i32, i32, i32)> {
        match target {
            Target::Unit(id) => self.unit(id).filter(|u| u.hp > 0 && !u.leaving()).map(|u| (u.owner, u.x, u.z, u.kind.girth())),
            Target::Building(id) => self.building(id).filter(|b| b.hp > 0).map(|b| (b.owner, b.x, b.z, b.make.plan().radius)),
            Target::Node(_) | Target::Post(_) | Target::Ruin(_) => None,
            Target::Beast(id) => self.beast(id).filter(|b| !b.dead()).map(|b| (NOBODY, b.x, b.z, b.species.nature().radius)),
            Target::Giant => self.giant.as_ref().filter(|g| g.fights()).map(|g| (NOBODY, g.x, g.z, GIRTH)),
        }
    }

    /// Les habitants, ceux que l'on forme, et la place pour les loger. Un mercenaire dort dehors.
    pub fn people(&self, player: u8) -> (usize, usize, usize) {
        let (mut coming, mut room) = (0, 0);
        for b in self.buildings.iter().filter(|b| b.owner == player && b.done()) {
            coming += usize::from(b.made > 0 && b.make != Make::Market);
            room += self.room(b);
        }
        let here = self.units.iter().filter(|u| u.owner == player && u.dwells()).count();
        (here, coming, room.min(POP_MAX).min(usize::from(self.rules.pop)))
    }

    /// Combien d'habitants loge ce bâtiment.
    pub fn room(&self, b: &Building) -> usize {
        match b.make.room(b.age) {
            0 => 0,
            n => {
                let more = if let Some(Boon::Room(more)) = b.boon() { more } else { 0 };
                n + more + self.gift(b.owner, Gift::Room) as usize
            }
        }
    }

    /// Combien de personnes travaillent dans ce bâtiment, même parties un moment sur un chantier.
    pub fn staff(&self, shop: u32) -> usize {
        let job = Task::Work(shop);
        self.units.iter().filter(|u| u.task == job || u.habit == Some(job)).count()
    }

    /// Celui dont la Merveille s'est éveillée ; sinon, le premier de ceux qui restent, quand ils sont tous du même camp.
    pub fn winner(&self) -> Option<u8> {
        if self.crowned.is_some() {
            return self.crowned;
        }
        let mut left = (0..self.out.len()).filter(|&p| !self.out[p]);
        let first = left.next()?;
        (self.out.len() > 1 && left.all(|p| self.allied(first as u8, p as u8))).then_some(first as u8)
    }

    pub fn affords(&self, player: u8, cost: &Stock) -> bool {
        self.stock.get(player as usize).is_some_and(|s| s.iter().zip(cost).all(|(have, need)| have >= need))
    }

    /// La réserve est pleine : inutile d'en fabriquer davantage.
    pub fn full(&self, player: u8, good: Good) -> bool {
        self.stock[player as usize][good as usize] >= self.enough[player as usize][good as usize]
    }

    pub(crate) fn pay(&mut self, player: u8, cost: &Stock) -> bool {
        let enough = self.affords(player, cost);
        if enough {
            self.earn(player, &cost.map(|v| -v));
        }
        enough
    }

    pub(crate) fn earn(&mut self, player: u8, goods: &Stock) {
        for (have, more) in self.stock[player as usize].iter_mut().zip(goods) {
            *have += more;
        }
    }

    /// A-t-il ce qu'il faut avoir bâti avant, et pas déjà sa Merveille ?
    pub fn knows(&self, player: u8, make: Make) -> Result<(), No> {
        if self.age(player) < make.since() {
            return Err(No::Later(make.since()));
        }
        let has = |need| self.buildings.iter().any(|b| b.owner == player && b.make == need && b.done());
        match make.plan().needs {
            Some(need) if !has(need) => Err(No::Needs(need)),
            _ if make == Make::Wonder && self.wonder(player).is_some() => Err(No::Single),
            _ => Ok(()),
        }
    }

    pub fn can_place(&self, player: u8, make: Make, x: i32, z: i32) -> Result<(), No> {
        self.knows(player, make)?;
        self.fits(player, make, x, z)?;
        if self.affords(player, &make.price(self.land.ground(x, z), self.age(player))) { Ok(()) } else { Err(No::Poor) }
    }

    pub(crate) fn new_id(&mut self) -> u32 {
        self.next_id += 1;
        self.next_id - 1
    }

    fn found(&mut self, owner: u8, make: Make, x: i32, z: i32, turn: u8) -> u32 {
        let (id, age) = (self.new_id(), self.age(owner));
        let hp = make.walls(age) / GROUNDWORK;
        let harbor = self.moor(make, x, z);
        // Un barrage se met de lui-même en travers du courant.
        let dam = if make == Make::Dam { self.reservoir(x, z) } else { None };
        let turn = self.weir(x, z).filter(|_| dam.is_some()).map_or(turn, |(.., turn)| turn);
        let held = dam.is_some();
        self.buildings.push(Building {
            id,
            owner,
            make,
            ground: self.land.ground(x, z),
            x,
            z,
            turn,
            hp,
            built: 0,
            queue: Vec::new(),
            made: 0,
            rally: None,
            cool: 0,
            route: None,
            harbor,
            age,
            rise: None,
            study: None,
            paired: false,
            dam,
        });
        self.land.add(id, make, x, z);
        if held {
            self.reflow();
        }
        self.events.push(Event::Placed(id));
        id
    }

    /// Le chantier avance, et ses murs se renforcent d'autant.
    pub(crate) fn raise(&mut self, id: u32) {
        let pace = self.building(id).map_or(0, |b| u32::from(self.haste(b.owner, Gift::Build)));
        let Some(b) = self.building_mut(id).filter(|b| b.hp > 0 && pace > 0) else { return };
        let (whole, full) = (b.whole(), i64::from(b.full()));
        let first = full / i64::from(GROUNDWORK);
        let standing = |built: u32| first + (full - first) * i64::from(built) / i64::from(whole);
        let after = (b.built + pace).min(whole);
        b.hp += (standing(after) - standing(b.built)) as i32;
        b.built = after;
        let (owner, make) = (b.owner, b.make);
        if after == whole {
            self.note(owner, |tale| tale.built += 1);
            self.credit(owner, Creed::Build, 1);
            self.events.push(Event::Built(id));
            if make == Make::Market
                && let Ok(i) = self.buildings.binary_search_by_key(&id, |b| b.id)
            {
                self.inaugurate(i);
            }
        }
    }

    /// Met quelqu'un sur l'île sans l'avoir formé : pour les essais et les films.
    pub fn enlist(&mut self, owner: u8, (kind, ground, age): (Kind, Biome, u8), (x, z): (i32, i32)) -> u32 {
        let k = self.born(owner, kind, x, z);
        let u = &mut self.units[k];
        (u.age, u.ground) = (age, ground);
        u.hp = u.full();
        u.id
    }

    /// De même, un bâtiment fini, à l'époque de ce foyer.
    pub fn erect(&mut self, owner: u8, make: Make, (x, z): (i32, i32), turn: u8) -> u32 {
        let id = self.found(owner, make, x, z, turn);
        if let Some(b) = self.buildings.last_mut() {
            (b.built, b.hp) = (b.whole(), b.full());
        }
        id
    }

    pub(crate) fn born(&mut self, owner: u8, kind: Kind, x: i32, z: i32) -> usize {
        let id = self.new_id();
        self.units.push(Unit::new((id, owner), kind, (x, z)));
        self.units.len() - 1
    }

    /// Les unités de ce joueur parmi celles demandées, sans doublon, ni ceux dont le contrat est fini.
    fn owned(&self, player: u8, ids: &[u32]) -> Vec<usize> {
        let known = ids.iter().take(GROUP_MAX).filter_map(|id| self.units.binary_search_by_key(id, |u| u.id).ok());
        let mut found: Vec<usize> = known.filter(|&k| self.units[k].owner == player && !self.units[k].leaving()).collect();
        found.sort_unstable();
        found.dedup();
        found
    }

    fn mine(&mut self, player: u8, id: u32) -> Option<&mut Building> {
        self.building_mut(id).filter(|b| b.owner == player)
    }

    /// Le milieu de l'île.
    pub(crate) fn middle(&self) -> (i32, i32) {
        let (w, h) = self.land.grid().span();
        (w / 2, h / 2)
    }

    fn on_map(&self, x: i32, z: i32) -> bool {
        let (w, h) = self.land.grid().span();
        (-HEX..=w + HEX).contains(&x) && (-HEX..=h + HEX).contains(&z)
    }

    /// Les ordres viennent du réseau : un ordre impossible ne fait rien, partout de la même façon.
    fn obey(&mut self, order: &Order) {
        let p = order.player;
        if self.out.get(p as usize) != Some(&false) {
            return;
        }
        match &order.command {
            Command::Lead { on } => {
                let led = self.bots.iter().any(|b| b.player == p);
                if *on && !led {
                    // De la force du premier ordinateur que l'on avait choisi.
                    self.bots.push(Bot::new(p, self.rules.levels.of(1)));
                } else if !on {
                    self.bots.retain(|b| b.player != p);
                }
                if *on != led {
                    self.events.push(Event::Led { player: p, on: *on });
                }
            }
            Command::Stop { units } => {
                for k in self.owned(p, units) {
                    self.give(k, Task::Idle, false);
                }
            }
            Command::Hold { units } => {
                for k in self.owned(p, units) {
                    let hold = if self.units[k].kind.soldier() { Task::Hold } else { Task::Idle };
                    self.give(k, hold, false);
                }
            }
            Command::Rush { units } => {
                for k in self.owned(p, units) {
                    self.scatter(self.units[k].troop);
                }
            }
            Command::Move { units, x, z, how, after } => {
                if self.on_map(*x, *z) {
                    self.send(self.owned(p, units), *x, *z, *how, *after);
                }
            }
            Command::Use { units, on, after } => self.employ(self.owned(p, units), *on, *after),
            Command::Build { units, make, x, z, turn, after } => {
                let mut units = self.owned(p, units);
                units.retain(|&k| self.units[k].kind == Kind::Settler);
                let can = Make::BUILDABLE.contains(make) && self.on_map(*x, *z) && self.can_place(p, *make, *x, *z).is_ok();
                if units.is_empty() || !can || !self.pay(p, &make.price(self.land.ground(*x, *z), self.age(p))) {
                    return;
                }
                let site = self.found(p, *make, *x, *z, *turn);
                for k in units {
                    self.give(k, Task::Build(site), *after);
                }
            }
            Command::Train { building, kind } => {
                let cost = kind.trade().cost;
                let rich = self.affords(p, &cost);
                // Un marché ne fait marcher que deux caravanes.
                let free = *kind != Kind::Caravan || self.building(*building).is_some_and(|b| self.hires(b));
                let Some(b) = self.mine(p, *building) else { return };
                if rich && free && b.done() && b.make.plan().trains.contains(kind) && b.queue.len() < QUEUE_MAX {
                    b.queue.push(*kind);
                    self.pay(p, &cost);
                }
            }
            Command::Rise { building } => self.ascend(p, *building),
            Command::Renew { on } => self.renews[p as usize] = *on,
            Command::Renounce { building } => self.renounce(p, *building),
            Command::Study { building, lesson } => self.study(p, *building, *lesson),
            Command::Shelve { building } => self.shelve(p, *building),
            Command::Follow { creed } => self.follow(p, *creed),
            Command::Untrain { building } => {
                let Some(b) = self.mine(p, *building) else { return };
                if let Some(kind) = b.queue.pop() {
                    if b.queue.is_empty() {
                        b.made = 0;
                    }
                    self.earn(p, &kind.trade().cost);
                }
            }
            Command::Rally { buildings, to } => {
                if !self.on_map(to.x, to.z) {
                    return;
                }
                for id in buildings.iter().take(GROUP_MAX) {
                    if let Some(b) = self.mine(p, *id).filter(|b| b.rallies()) {
                        b.rally = Some(*to);
                    }
                }
            }
            Command::Route { market, route } => self.route(p, *market, *route),
            Command::Enough { good, most } => {
                if good.crafted() {
                    self.enough[p as usize][*good as usize] = (*most).clamp(0, ENOUGH_MAX);
                }
            }
            Command::Raze { building } => {
                // Personne ne perd la partie sur un clic de trop.
                let Some(b) = self.mine(p, *building).filter(|b| b.make != Make::Hearth && b.hp > 0) else { return };
                let refund = if b.done() { [0; GOODS] } else { b.make.price(b.ground, b.age) };
                b.hp = 0;
                self.earn(p, &refund);
            }
            Command::Scout { units, after } => {
                for k in self.owned(p, units) {
                    let u = &self.units[k];
                    let Some(cell) = self.land.cell(u.x, u.z).filter(|_| u.kind.soldier()) else { continue };
                    let here = Place { x: u.x, z: u.z, cell: cell as u32 };
                    self.give(k, Task::Scout(here), *after);
                }
            }
            Command::Hire { post } => self.hire(p, *post),
            Command::Embark { port, buy } => self.embark(p, *port, *buy),
            Command::Send { to, good, n } => self.send_goods(p, *to, *good, *n),
            Command::Call { x, z } => {
                if self.on_map(*x, *z) {
                    self.call(p, *x, *z);
                }
            }
            Command::GiveUp => self.leave(p),
            Command::Sluice { dam, open } => self.sluice(p, *dam, *open),
        }
    }

    /// Ce joueur n'est plus de la partie, ni rien de ce qu'il avait.
    fn leave(&mut self, player: u8) {
        self.out[player as usize] = true;
        self.events.push(Event::Out(player));
        self.units.iter_mut().filter(|u| u.owner == player).for_each(|u| u.hp = 0);
        self.buildings.iter_mut().filter(|b| b.owner == player).for_each(|b| b.hp = 0);
    }

    /// Confie une tâche à quelqu'un, tout de suite ou après ce qu'il a déjà à faire.
    pub(crate) fn give(&mut self, k: usize, task: Task, after: bool) {
        let u = &mut self.units[k];
        // Une route n'a pas de fin : ce qui viendrait après elle se fait tout de suite.
        if after && !matches!(u.task, Task::Idle | Task::Trade(..)) {
            if u.next.len() < NEXT_MAX {
                u.next.push(task);
            }
            return;
        }
        (u.troop, u.pace) = (0, 0);
        u.next.clear();
        u.habit = match (task, u.task) {
            // L'hiver, on reste attendu à son champ, quoi que l'on fasse d'ici là.
            (Task::Build(_) | Task::Mend(_) | Task::Haul, Task::Gather(..)) if matches!(u.habit, Some(Task::Work(_))) => u.habit,
            // Une caravane reprend toujours sa route, sauf si on l'arrête.
            (Task::Trade(..), _) => None,
            (_, was @ Task::Trade(..)) => Some(was),
            _ if u.kind == Kind::Caravan => u.habit,
            // On quitte sa récolte pour un chantier ou le dépôt : on y reviendra.
            (
                Task::Build(_) | Task::Mend(_) | Task::Haul,
                was @ (Task::Gather(..) | Task::Work(_) | Task::Hunt(_) | Task::Dig(_)),
            ) => Some(was),
            (Task::Build(_) | Task::Mend(_) | Task::Haul, _) => u.habit,
            _ => None,
        };
        self.begin(k, task);
    }

    pub(crate) fn begin(&mut self, k: usize, task: Task) {
        let u = &mut self.units[k];
        (u.task, u.goal, u.foe, u.wait, u.lost) = (task, None, None, 0, 0);
    }

    /// La suite : ce qui était prévu, sinon le travail d'avant, sinon rien.
    pub(crate) fn finish(&mut self, k: usize) {
        let u = &mut self.units[k];
        let task = if u.next.is_empty() { u.habit.take().unwrap_or_default() } else { u.next.remove(0) };
        self.begin(k, task);
    }

    /// Donne à chacun sa place autour du point visé, la plus proche de lui parmi celles qui restent.
    pub(crate) fn send(&mut self, mut group: Vec<usize>, x: i32, z: i32, how: Walk, after: bool) {
        let Some(&first) = group.first() else { return };
        let Some(region) = self.land.region(self.units[first].x, self.units[first].z) else { return };
        let Some((cell, x, z)) = self.land.landing(x, z, region) else { return };
        let flow = self.land.flow(Spot::Cell(cell as u32), self.tick);
        let troops = self.muster(&group, how, after);
        let ranks = Ranks::of(self, &group, (x, z));
        // Les places déjà prises par ceux qui ne bougent pas.
        let near = |u: &Unit| u.goal.is_none() && length(u.x - x, u.z - z) < 12 * HEX;
        let still = self.units.iter().enumerate().filter(|(k, u)| near(u) && !group.contains(k));
        let mut taken: Vec<(i32, i32, i32)> = still.map(|(_, u)| (u.x, u.z, u.kind.room())).collect();
        for ring in 0..24 {
            for (sx, sz) in slots(ring) {
                let (px, pz) = (x + sx, z + sz);
                let Some(at) = self.land.cell(px, pz) else { continue };
                if flow[at] > 30 + ring * 14 || !self.land.free(px, pz) {
                    continue;
                }
                if group.is_empty() {
                    troops.iter().for_each(|troop| self.enroll(troop));
                    return;
                }
                // Ce qu'il reste de place ici, jusqu'au plus proche de ceux qui y sont.
                let room = taken.iter().map(|(tx, tz, r)| length(px - tx, pz - tz) - r).min().unwrap_or(i32::MAX);
                let away = |k: usize| {
                    let u = &self.units[k];
                    (ranks.misplaced(u.kind, (sx, sz)) + length(u.x - px, u.z - pz), k)
                };
                let fits = |g: &usize| self.units[group[*g]].kind.room() <= room;
                // La place de quelqu'un d'autre reste vide : un engin en trouvera une derrière, plus large.
                let fit = (0..group.len()).filter(|g| ranks.strict(ring) || fits(g));
                let Some(best) = fit.min_by_key(|&g| away(group[g])).filter(fits) else { continue };
                let k = group.swap_remove(best);
                taken.push((px, pz, self.units[k].kind.room()));
                let place = Place { x: px, z: pz, cell: cell as u32 };
                let u = &self.units[k];
                let task = match how {
                    Walk::March => Task::march(u.kind, px, pz, cell),
                    Walk::Patrol if u.kind.soldier() => {
                        let here = self.land.landing(u.x, u.z, region).map_or(place.cell, |(c, ..)| c as u32);
                        Task::Patrol(place, Place { x: u.x, z: u.z, cell: here })
                    }
                    _ => Task::Go(place),
                };
                self.give(k, task, after);
            }
        }
        troops.iter().for_each(|troop| self.enroll(troop));
    }

    /// Enlève les morts et les ruines, et sans bruit les mercenaires rentrés chez eux.
    fn bury(&mut self) {
        for p in 0..self.out.len() {
            let stands = |b: &Building| b.owner == p as u8 && b.make == Make::Hearth && b.hp > 0;
            if !self.out[p] && !self.buildings.iter().any(stands) {
                self.leave(p as u8);
            }
        }
        if self.units.iter().any(|u| u.hp <= 0) {
            let (alive, dead): (_, Vec<Unit>) = std::mem::take(&mut self.units).into_iter().partition(|u| u.hp > 0);
            self.units = alive;
            dead.iter().filter(|u| u.fame.is_some()).for_each(|u| self.mourn(u));
            self.events.extend(Vec::into_iter(dead).filter(|u| !u.leaving()).map(Event::Died));
        }
        if self.buildings.iter().any(|b| b.hp <= 0) {
            let (up, down) = std::mem::take(&mut self.buildings).into_iter().partition(|b| b.hp > 0);
            self.buildings = up;
            let held = down.iter().any(|b: &Building| b.dam.is_some());
            for b in Vec::into_iter(down) {
                self.land.remove(b.id);
                self.give_way(&b);
                self.events.push(Event::Fell(b));
            }
            if held {
                self.reflow();
            }
        }
    }
}

impl Target {
    pub(crate) fn digits(self) -> [i32; 2] {
        match self {
            Self::Unit(id) => [1, id as i32],
            Self::Building(id) => [2, id as i32],
            Self::Node(cell) => [3, cell as i32],
            Self::Beast(id) => [4, id as i32],
            Self::Post(k) => [5, k as i32],
            Self::Ruin(k) => [6, k as i32],
            Self::Giant => [7, 0],
        }
    }
}

impl Task {
    /// Y aller prêt à se battre, pour qui sait se battre.
    pub(crate) fn march(kind: Kind, x: i32, z: i32, cell: usize) -> Self {
        let place = Place { x, z, cell: cell as u32 };
        if kind.soldier() { Self::March(place) } else { Self::Go(place) }
    }

    fn digits(self) -> [i32; 4] {
        match self {
            Self::Idle => [0; 4],
            Self::Hold => [1, 0, 0, 0],
            Self::Go(p) => [2, p.x, p.z, p.cell as i32],
            Self::March(p) => [3, p.x, p.z, p.cell as i32],
            Self::Patrol(p, _) => [4, p.x, p.z, p.cell as i32],
            Self::Build(site) => [5, site as i32, 0, 0],
            Self::Gather(cell, good) => [6, cell as i32, good as i32, 0],
            Self::Work(shop) => [7, shop as i32, 0, 0],
            Self::Haul => [8, 0, 0, 0],
            Self::Attack(on) => [9, on.digits()[0], on.digits()[1], 0],
            Self::Mend(id) => [10, id as i32, 0, 0],
            Self::Scout(p) => [11, p.x, p.z, p.cell as i32],
            Self::Hunt(id) => [12, id as i32, 0, 0],
            Self::Trade(market, away) => [13, market as i32, i32::from(away), 0],
            Self::Leave(post) => [14, post as i32, 0, 0],
            Self::Dig(ruin) => [15, ruin as i32, 0, 0],
            Self::Soothe => [16, 0, 0, 0],
        }
    }
}
