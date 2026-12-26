//! Ce que l'on récolte, bâtit et recrute, avec ses prix. Rien que des chiffres : c'est ici que l'on équilibre le jeu.

use serde::{Deserialize, Serialize};

use crate::terrain::{Biome, Deposit};

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug, Serialize, Deserialize)]
pub enum Good {
    Food,
    Wood,
    Stone,
    Ore,
    Tools,
    Metal,
    /// La monnaie. Elle ne se récolte pas : on la gagne en vendant.
    Coin,
    /// Le savoir. On le rapporte de la maison où l'on étudie, et il ouvre les époques.
    Lore,
    /// Ce que fait la manufacture, une matière par époque : les briques du bronze, l'étoffe du Moyen Âge…
    Brick,
    Cloth,
    /// … l'acier de l'âge industriel et le charbon qu'il brûle, le plastique et son pétrole, les prismes et leur cristal.
    Coal,
    Steel,
    Oil,
    Plastic,
    Crystal,
    Prism,
    /// L'uranium de la dernière époque, dont on n'a besoin que pour la Merveille.
    Uranium,
}

pub const GOODS: usize = 17;
pub type Stock = [i32; GOODS];

/// Une réserve, matière par matière : ce que l'on n'y dit pas vaut zéro.
pub const fn stock<const N: usize>(goods: [(Good, i32); N]) -> Stock {
    let mut all = [0; GOODS];
    let mut k = 0;
    while k < N {
        all[goods[k].0 as usize] = goods[k].1;
        k += 1;
    }
    all
}

impl Good {
    pub const ALL: [Self; GOODS] = [
        Self::Food,
        Self::Wood,
        Self::Stone,
        Self::Ore,
        Self::Tools,
        Self::Metal,
        Self::Coin,
        Self::Lore,
        Self::Brick,
        Self::Cloth,
        Self::Coal,
        Self::Steel,
        Self::Oil,
        Self::Plastic,
        Self::Crystal,
        Self::Prism,
        Self::Uranium,
    ];

    /// Sort d'un atelier, et non du sol ou d'un champ.
    pub fn crafted(self) -> bool {
        matches!(self, Self::Tools | Self::Metal | Self::Brick | Self::Cloth | Self::Steel | Self::Plastic | Self::Prism)
    }

    /// L'époque qui s'en sert. Zéro : toutes.
    pub fn age(self) -> u8 {
        match self {
            Self::Brick => 1,
            Self::Cloth => 2,
            Self::Coal | Self::Steel => 3,
            Self::Oil | Self::Plastic => 4,
            Self::Crystal | Self::Prism | Self::Uranium => 5,
            _ => 0,
        }
    }

    /// On s'en sert encore, ou déjà, à cette époque.
    pub fn current(self, age: u8) -> bool {
        self.age() == 0 || self.age() == age
    }

    /// Ce que l'on ne bâtit pas sans, à cette époque.
    pub fn staple(age: u8) -> Option<Self> {
        Self::ALL.into_iter().find(|g| age > 0 && g.age() == age && g.crafted())
    }

    /// Se vend et s'achète. La monnaie sert à payer, et le savoir ne se vend pas.
    pub fn sells(self) -> bool {
        !matches!(self, Self::Coin | Self::Lore)
    }

    /// Ce que donne ce gisement.
    pub fn of(deposit: Deposit) -> Option<Self> {
        match deposit {
            Deposit::Berries => Some(Self::Food),
            Deposit::Peat => Some(Self::Wood),
            Deposit::Stone => Some(Self::Stone),
            Deposit::Ore => Some(Self::Ore),
            Deposit::Coal => Some(Self::Coal),
            Deposit::Oil => Some(Self::Oil),
            Deposit::Crystal => Some(Self::Crystal),
            Deposit::Uranium => Some(Self::Uranium),
            Deposit::None => None,
        }
    }
}

/// Ce que contient au départ une case de forêt, de baies, de tourbe, ou de roche.
pub const WOOD_CELL: u16 = 120;
pub const BERRY_CELL: u16 = 250;
pub const PEAT_CELL: u16 = 350;
pub const ROCK_CELL: u16 = 900;
/// Ce que porte une personne, et le temps d'en remplir ses bras.
pub const LOAD: i32 = 10;
pub const GATHER: u16 = 130;

/// Au-delà de cette réserve, un atelier attend au lieu de tout transformer. Chacun la règle, de tant en tant.
pub const ENOUGH: i32 = 200;
pub const ENOUGH_STEP: i32 = 50;
pub const ENOUGH_MAX: i32 = 1000;

pub const START: Stock = stock([(Good::Food, 250), (Good::Wood, 200), (Good::Stone, 60)]);
/// Personne ne dépasse ce nombre d'habitants, quel que soit son logement.
pub const POP_MAX: usize = 150;
pub const QUEUE_MAX: usize = 5;

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub enum Kind {
    Settler,
    Hunter,
    Warrior,
    /// Elle va et vient seule entre son marché et le bout de sa route : voir `trade`.
    Caravan,
    /// Monté sur la bête du pays, puis l'engin de l'époque, qui abat les murs : voir `war`.
    Rider,
    Engine,
}

pub struct Trade {
    /// Le chemin parcouru en un pas de simulation.
    pub speed: i32,
    pub hp: i32,
    pub damage: i32,
    /// Ce que le même coup enlève à un bâtiment.
    pub raze: i32,
    /// Retiré de chaque coup reçu.
    pub armor: i32,
    /// L'allonge, comptée de bord à bord.
    pub range: i32,
    /// Entre deux coups.
    pub rest: u16,
    /// D'où l'on se jette sur un ennemi, et d'où on le voit venir.
    pub sight: i32,
    pub view: i32,
    pub cost: Stock,
    pub time: u16,
}

impl Kind {
    pub const ALL: [Self; 6] = [Self::Settler, Self::Hunter, Self::Warrior, Self::Caravan, Self::Rider, Self::Engine];

    pub fn trade(self) -> &'static Trade {
        match self {
            Self::Settler => &Trade {
                speed: 105,
                hp: 40,
                damage: 3,
                raze: 2,
                armor: 0,
                range: 350,
                rest: 24,
                sight: 0,
                view: 6400,
                cost: const { stock([(Good::Food, 50)]) },
                time: 220,
            },
            Self::Hunter => &Trade {
                speed: 135,
                hp: 55,
                damage: 7,
                raze: 2,
                armor: 0,
                range: 4400,
                rest: 32,
                sight: 7600,
                view: 9400,
                cost: const { stock([(Good::Food, 40), (Good::Wood, 30)]) },
                time: 280,
            },
            Self::Warrior => &Trade {
                speed: 115,
                hp: 130,
                damage: 14,
                raze: 8,
                armor: 3,
                range: 380,
                rest: 22,
                sight: 7000,
                view: 8200,
                cost: const { stock([(Good::Food, 50), (Good::Tools, 10), (Good::Metal, 15)]) },
                time: 340,
            },
            Self::Caravan => &Trade {
                speed: 88,
                hp: 90,
                damage: 0,
                raze: 0,
                armor: 0,
                range: 0,
                rest: 0,
                sight: 0,
                view: 6000,
                cost: const { stock([(Good::Food, 30), (Good::Wood, 40)]) },
                time: 260,
            },
            // Ce que vaut un cavalier dépend aussi de sa monture, et un engin de son époque.
            Self::Rider => &Trade {
                speed: 165,
                hp: 95,
                damage: 11,
                raze: 4,
                armor: 1,
                range: 420,
                rest: 24,
                sight: 7400,
                view: 9400,
                cost: const { stock([(Good::Food, 85), (Good::Wood, 25), (Good::Tools, 5)]) },
                time: 320,
            },
            Self::Engine => &Trade {
                speed: 72,
                hp: 230,
                damage: 26,
                raze: 100,
                armor: 4,
                range: 420,
                rest: 60,
                sight: 8000,
                view: 7600,
                cost: const { stock([(Good::Wood, 130), (Good::Tools, 20), (Good::Metal, 25)]) },
                time: 600,
            },
        }
    }

    /// Il se bat. Tous les autres travaillent.
    pub fn soldier(self) -> bool {
        matches!(self, Self::Hunter | Self::Warrior | Self::Rider | Self::Engine)
    }

    /// Il rapporte la viande de ce qu'il abat.
    pub fn hunts(self) -> bool {
        matches!(self, Self::Settler | Self::Hunter)
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub enum Make {
    Hearth,
    Hut,
    Store,
    Field,
    Workshop,
    Smelter,
    Camp,
    Barracks,
    Tower,
    Market,
    /// La maison du savoir : le cercle des anciens, puis les scribes, l'université…
    Lore,
    /// La manufacture, qui change de métier à chaque époque : briqueterie, tisserands, aciérie, raffinerie, cristallerie.
    Factory,
    /// La Merveille de la dernière époque, une par joueur : voir `wonder`.
    Wonder,
    /// L'enclos : on y dresse la bête du terrain où il est, et l'on en sort à cheval, ou presque.
    Den,
    /// L'arsenal : des béliers, puis des trébuchets, des canons… Il change d'engin à chaque époque.
    Arsenal,
    /// Le barrage : il ne tient qu'en travers d'un gué, et l'on passe dessus. Voir `dam`.
    Dam,
}

/// Des matières deviennent autre chose, en tant de pas de simulation.
pub struct Recipe {
    pub takes: Stock,
    pub gives: (Good, i32),
    pub time: u16,
}

/// Ce qu'est un bâtiment, où qu'il soit.
pub struct Plan {
    /// Le disque qu'il occupe au sol.
    pub radius: i32,
    pub hp: i32,
    /// Combien de pas de travail d'une personne.
    pub work: u32,
    /// Combien d'habitants il loge.
    pub room: usize,
    pub trains: &'static [Kind],
    /// Il faut d'abord en avoir un de cette sorte.
    pub needs: Option<Make>,
}

const PLAIN: Plan = Plan { radius: 950, hp: 400, work: 300, room: 0, trains: &[], needs: None };

/// Ce que le terrain où on le pose change à ce bâtiment.
pub struct Form {
    pub cost: Stock,
    /// Combien de personnes y travaillent.
    pub seats: usize,
    pub recipe: Option<Recipe>,
}

/// Du bois et de la pierre, rien d'autre.
const fn built(wood: i32, stone: i32) -> Form {
    Form { cost: stock([(Good::Wood, wood), (Good::Stone, stone)]), seats: 0, recipe: None }
}

const fn food(wood: i32, stone: i32, seats: usize, time: u16) -> Form {
    Form { seats, recipe: Some(Recipe { takes: [0; GOODS], gives: (Good::Food, LOAD), time }), ..built(wood, stone) }
}

const fn tools(wood: i32, stone: i32, takes: (i32, i32), time: u16) -> Form {
    let takes = stock([(Good::Wood, takes.0), (Good::Stone, takes.1)]);
    Form { seats: 2, recipe: Some(Recipe { takes, gives: (Good::Tools, 5), time }), ..built(wood, stone) }
}

const fn metal(wood: i32, stone: i32, fuel: i32, time: u16) -> Form {
    let takes = stock([(Good::Wood, fuel), (Good::Ore, 10)]);
    Form { seats: 3, recipe: Some(Recipe { takes, gives: (Good::Metal, 5), time }), ..built(wood, stone) }
}

const fn walls(wood: i32, stone: i32) -> Form {
    Form { cost: stock([(Good::Wood, wood), (Good::Stone, stone), (Good::Tools, 10)]), ..built(0, 0) }
}

/// Un bâtiment, vu des six terrains : prairie, forêt, marais, montagne, volcan, côte.
type Forms = [Form; 6];

static HEARTH: Forms = [built(0, 0), built(0, 0), built(0, 0), built(0, 0), built(0, 0), built(0, 0)];
static HUT: Forms = [built(50, 0), built(40, 0), built(45, 0), built(15, 35), built(10, 50), built(45, 0)];
static STORE: Forms = [built(60, 0), built(50, 0), built(55, 0), built(20, 45), built(10, 55), built(50, 0)];
/// Au champ il faut plus de bras ; la pêche et les chèvres nourrissent autant avec moins de monde.
static FIELD: Forms = [
    food(50, 0, 3, 97),
    food(35, 0, 3, 122),
    food(45, 0, 2, 146),
    food(20, 35, 2, 142),
    food(10, 55, 3, 190),
    food(45, 0, 2, 137),
];
static WORKSHOP: Forms = [
    tools(80, 30, (5, 5), 150),
    tools(95, 10, (7, 3), 150),
    tools(80, 25, (5, 4), 160),
    tools(30, 85, (3, 6), 150),
    tools(10, 100, (0, 10), 150),
    tools(70, 30, (5, 4), 160),
];
/// Au volcan, la terre chauffe le four.
static SMELTER: Forms = [
    metal(60, 100, 5, 160),
    metal(80, 70, 4, 175),
    metal(60, 80, 5, 180),
    metal(30, 125, 3, 160),
    metal(10, 140, 0, 240),
    metal(60, 90, 5, 170),
];
static CAMP: Forms = [built(90, 0), built(80, 0), built(90, 0), built(50, 50), built(35, 65), built(85, 0)];
static BARRACKS: Forms = [walls(110, 75), walls(110, 40), walls(145, 80), walls(50, 150), walls(30, 180), walls(120, 70)];
static DEN: Forms = [built(110, 20), built(120, 0), built(115, 10), built(50, 80), built(35, 100), built(105, 25)];
static ARSENAL: Forms = [walls(140, 60), walls(155, 25), walls(155, 45), walls(65, 135), walls(45, 160), walls(135, 65)];
static TOWER: Forms = [built(40, 100), built(90, 40), built(90, 45), built(15, 125), built(10, 130), built(70, 60)];
/// Sa première caravane est comprise.
static MARKET: Forms = [built(80, 20), built(95, 0), built(85, 10), built(45, 85), built(10, 60), built(85, 10)];
/// Un marché et demi : des pieux et des fascines, ou des blocs, selon la rive.
static DAM: Forms = [built(100, 50), built(135, 15), built(120, 30), built(65, 130), built(15, 95), built(110, 40)];

/// Trois personnes y étudient, et rapportent ce qu'elles ont appris. Elles mangent en travaillant.
const fn lore(wood: i32, stone: i32) -> Form {
    let takes = stock([(Good::Food, 8)]);
    Form { seats: 3, recipe: Some(Recipe { takes, gives: (Good::Lore, 5), time: 240 }), ..built(wood, stone) }
}

static LORE: Forms = [lore(70, 50), lore(100, 15), lore(85, 30), lore(30, 100), lore(15, 115), lore(80, 40)];

/// Trois personnes y travaillent. Ce qu'elles font dépend de l'époque : voir `BRICK` et les suivantes.
const fn plant(wood: i32, stone: i32) -> Form {
    Form { seats: 3, ..built(wood, stone) }
}

static FACTORY: Forms = [plant(70, 50), plant(95, 15), plant(80, 30), plant(30, 95), plant(15, 110), plant(75, 40)];

/// Bien plus que tout le reste, et de quoi l'éveiller. Outils, métal et prismes viennent de `price`.
const fn monument(wood: i32, stone: i32) -> Form {
    Form { cost: stock([(Good::Wood, wood), (Good::Stone, stone), (Good::Uranium, 200)]), ..built(0, 0) }
}

static WONDER: Forms =
    [monument(240, 200), monument(340, 100), monument(290, 150), monument(130, 310), monument(80, 360), monument(260, 180)];

/// Les recettes de la manufacture, vues des six terrains comme les bâtiments. Chacun la tire de ce qu'il a.
type Recipes = [Recipe; 6];

const fn five<const N: usize>(gives: Good, takes: [(Good, i32); N], time: u16) -> Recipe {
    Recipe { takes: stock(takes), gives: (gives, 5), time }
}

/// De l'argile, et de quoi la cuire : du bois en forêt, presque rien en montagne, et sur le volcan, rien.
static BRICK: Recipes = [
    five(Good::Brick, [(Good::Stone, 5), (Good::Wood, 5)], 170),
    five(Good::Brick, [(Good::Stone, 2), (Good::Wood, 9)], 170),
    five(Good::Brick, [(Good::Stone, 3), (Good::Wood, 7)], 170),
    five(Good::Brick, [(Good::Stone, 9), (Good::Wood, 1)], 155),
    five(Good::Brick, [(Good::Stone, 10)], 200),
    five(Good::Brick, [(Good::Stone, 5), (Good::Wood, 5)], 170),
];
/// Du lin, de l'écorce de tilleul, de l'ortie, de la laine, de la roche filée, de la toile à voile.
static CLOTH: Recipes = [
    five(Good::Cloth, [(Good::Food, 12)], 170),
    five(Good::Cloth, [(Good::Food, 4), (Good::Wood, 8)], 170),
    five(Good::Cloth, [(Good::Food, 5), (Good::Wood, 7)], 170),
    five(Good::Cloth, [(Good::Food, 12)], 150),
    five(Good::Cloth, [(Good::Food, 3), (Good::Stone, 8)], 170),
    five(Good::Cloth, [(Good::Food, 9), (Good::Wood, 3)], 170),
];
/// Du métal, et ce qui brûle le plus fort ici : la houille, le charbon de bois, la tourbe, ou la terre elle-même.
static STEEL: Recipes = [
    five(Good::Steel, [(Good::Metal, 4), (Good::Coal, 6)], 170),
    five(Good::Steel, [(Good::Metal, 4), (Good::Wood, 12)], 170),
    five(Good::Steel, [(Good::Metal, 4), (Good::Wood, 11)], 170),
    five(Good::Steel, [(Good::Metal, 4), (Good::Coal, 4)], 170),
    five(Good::Steel, [(Good::Metal, 5)], 205),
    five(Good::Steel, [(Good::Metal, 4), (Good::Coal, 6)], 170),
];
/// Du pétrole, et ce qui l'étire : le maïs, la résine, les algues, le schiste. Le volcan le craque à la vapeur.
static PLASTIC: Recipes = [
    five(Good::Plastic, [(Good::Oil, 4), (Good::Food, 8)], 170),
    five(Good::Plastic, [(Good::Oil, 3), (Good::Wood, 9)], 170),
    five(Good::Plastic, [(Good::Oil, 2), (Good::Wood, 11)], 170),
    five(Good::Plastic, [(Good::Oil, 4), (Good::Stone, 8)], 170),
    five(Good::Plastic, [(Good::Oil, 8)], 150),
    five(Good::Plastic, [(Good::Oil, 7)], 170),
];
/// Un cristal brut, et de quoi le faire croître.
static PRISM: Recipes = [
    five(Good::Prism, [(Good::Crystal, 5), (Good::Metal, 2)], 170),
    five(Good::Prism, [(Good::Crystal, 5), (Good::Wood, 8)], 170),
    five(Good::Prism, [(Good::Crystal, 5), (Good::Food, 8)], 170),
    five(Good::Prism, [(Good::Crystal, 4), (Good::Stone, 8)], 170),
    five(Good::Prism, [(Good::Crystal, 4), (Good::Stone, 9)], 170),
    five(Good::Prism, [(Good::Crystal, 5), (Good::Stone, 6)], 170),
];

impl Make {
    pub const ALL: [Self; 16] = [
        Self::Hearth,
        Self::Hut,
        Self::Store,
        Self::Field,
        Self::Workshop,
        Self::Smelter,
        Self::Camp,
        Self::Barracks,
        Self::Tower,
        Self::Market,
        Self::Lore,
        Self::Factory,
        Self::Wonder,
        Self::Den,
        Self::Arsenal,
        Self::Dam,
    ];
    /// Le foyer ne se bâtit pas : on naît avec, et on perd avec lui.
    pub const BUILDABLE: [Self; 15] = [
        Self::Hut,
        Self::Store,
        Self::Field,
        Self::Workshop,
        Self::Smelter,
        Self::Factory,
        Self::Market,
        Self::Lore,
        Self::Camp,
        Self::Den,
        Self::Barracks,
        Self::Arsenal,
        Self::Tower,
        Self::Dam,
        Self::Wonder,
    ];

    pub fn plan(self) -> &'static Plan {
        match self {
            Self::Hearth => &Plan { radius: 1050, hp: 1600, work: 2000, room: 15, trains: &[Kind::Settler], ..PLAIN },
            Self::Hut => &Plan { room: 6, ..PLAIN },
            Self::Store => &Plan { radius: 900, ..PLAIN },
            Self::Field => &Plan { radius: 1150, hp: 200, work: 220, ..PLAIN },
            Self::Workshop => &Plan { radius: 1050, work: 450, ..PLAIN },
            Self::Smelter => &Plan { radius: 1000, work: 550, needs: Some(Self::Workshop), ..PLAIN },
            Self::Camp => &Plan { radius: 1050, hp: 600, work: 450, trains: &[Kind::Hunter], ..PLAIN },
            Self::Barracks => {
                &Plan { radius: 1300, hp: 900, work: 650, trains: &[Kind::Warrior], needs: Some(Self::Smelter), ..PLAIN }
            }
            Self::Den => &Plan { radius: 1300, hp: 700, work: 550, trains: &[Kind::Rider], needs: Some(Self::Camp), ..PLAIN },
            Self::Arsenal => {
                &Plan { radius: 1300, hp: 900, work: 700, trains: &[Kind::Engine], needs: Some(Self::Barracks), ..PLAIN }
            }
            Self::Tower => &Plan { radius: 650, hp: 700, work: 500, ..PLAIN },
            Self::Market => {
                &Plan { radius: 1200, hp: 500, work: 450, trains: &[Kind::Caravan], needs: Some(Self::Store), ..PLAIN }
            }
            Self::Lore => &Plan { radius: 1100, hp: 500, work: 500, needs: Some(Self::Workshop), ..PLAIN },
            Self::Factory => &Plan { radius: 1100, hp: 500, work: 500, needs: Some(Self::Workshop), ..PLAIN },
            Self::Wonder => &Plan { radius: 1900, hp: 1500, work: 18_000, needs: Some(Self::Factory), ..PLAIN },
            Self::Dam => &Plan { radius: 900, hp: 700, work: 600, ..PLAIN },
        }
    }

    /// Le même bâtiment n'est pas fait pareil partout : son prix, ses places et sa recette dépendent du sol.
    pub fn form(self, ground: Biome) -> &'static Form {
        let forms = match self {
            Self::Hearth => &HEARTH,
            Self::Hut => &HUT,
            Self::Store => &STORE,
            Self::Field => &FIELD,
            Self::Workshop => &WORKSHOP,
            Self::Smelter => &SMELTER,
            Self::Camp => &CAMP,
            Self::Barracks => &BARRACKS,
            Self::Tower => &TOWER,
            Self::Market => &MARKET,
            Self::Lore => &LORE,
            Self::Factory => &FACTORY,
            Self::Wonder => &WONDER,
            Self::Den => &DEN,
            Self::Arsenal => &ARSENAL,
            Self::Dam => &DAM,
        };
        &forms[ground as usize]
    }

    /// Ce que l'on y fait à cette époque. Seule la manufacture en change ; les autres vont de plus en plus vite.
    pub fn recipe(self, ground: Biome, when: u8) -> Option<&'static Recipe> {
        let all = match (self, when) {
            (Self::Factory, 0) => return None,
            (Self::Factory, 1) => &BRICK,
            (Self::Factory, 2) => &CLOTH,
            (Self::Factory, 3) => &STEEL,
            (Self::Factory, 4) => &PLASTIC,
            (Self::Factory, _) => &PRISM,
            _ => return self.form(ground).recipe.as_ref(),
        };
        Some(&all[ground as usize])
    }

    /// L'époque où l'on apprend à le bâtir.
    pub fn since(self) -> u8 {
        match self {
            Self::Factory | Self::Arsenal | Self::Dam => 1,
            Self::Wonder => 5,
            _ => 0,
        }
    }

    /// On y transforme ou l'on y récolte quelque chose.
    pub fn works(self) -> bool {
        self.recipe(Biome::Meadow, self.since()).is_some()
    }

    /// Il se bâtit sans la matière de l'époque : l'une la fabrique, l'autre va chercher ce qui manque.
    pub(crate) fn plain(self) -> bool {
        matches!(self, Self::Factory | Self::Market)
    }

    /// On y dépose ce que l'on a récolté.
    pub fn depot(self) -> bool {
        matches!(self, Self::Hearth | Self::Store)
    }

    /// On ne le traverse pas ; un champ, si, et la crête d'un barrage aussi.
    pub fn solid(self) -> bool {
        !matches!(self, Self::Field | Self::Dam)
    }

    /// Jusqu'où l'on voit depuis ses murs.
    pub fn view(self) -> i32 {
        match self {
            Self::Tower => 12_000,
            Self::Hearth | Self::Wonder => 10_500,
            _ => 6000,
        }
    }

    /// Les traits que tirent ses guetteurs, à l'âge de pierre.
    pub(crate) fn watch(self) -> Option<&'static Guard> {
        match self {
            Self::Tower => Some(&Guard { damage: 9, range: 6200, rest: 26 }),
            Self::Hearth => Some(&Guard { damage: 5, range: 5200, rest: 34 }),
            _ => None,
        }
    }
}

pub struct Guard {
    pub damage: i32,
    pub range: i32,
    pub rest: u16,
}
