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
}

pub const GOODS: usize = 8;
pub type Stock = [i32; GOODS];

impl Good {
    pub const ALL: [Self; GOODS] =
        [Self::Food, Self::Wood, Self::Stone, Self::Ore, Self::Tools, Self::Metal, Self::Coin, Self::Lore];

    /// Sort d'un atelier, et non du sol ou d'un champ.
    pub fn crafted(self) -> bool {
        matches!(self, Self::Tools | Self::Metal)
    }

    /// Se vend et s'achète. La monnaie sert à payer, et le savoir ne se vend pas.
    pub fn sells(self) -> bool {
        !matches!(self, Self::Coin | Self::Lore)
    }

    /// Ce que donne ce gisement. Charbon, pétrole, uranium et cristaux attendent leur époque.
    pub fn of(deposit: Deposit) -> Option<Self> {
        match deposit {
            Deposit::Berries => Some(Self::Food),
            Deposit::Peat => Some(Self::Wood),
            Deposit::Stone => Some(Self::Stone),
            Deposit::Ore => Some(Self::Ore),
            _ => None,
        }
    }
}

/// Ce que contient au départ une case de forêt, de baies, de tourbe, ou de roche.
pub const WOOD_CELL: u16 = 120;
pub const BERRY_CELL: u16 = 250;
pub const PEAT_CELL: u16 = 350;
pub const ROCK_CELL: u16 = 500;
/// Ce que porte une personne, et le temps d'en remplir ses bras.
pub const LOAD: i32 = 10;
pub const GATHER: u16 = 130;

/// Au-delà de cette réserve, un atelier attend au lieu de tout transformer. Chacun la règle, de tant en tant.
pub const ENOUGH: i32 = 200;
pub const ENOUGH_STEP: i32 = 50;
pub const ENOUGH_MAX: i32 = 1000;

pub const START: Stock = [250, 200, 60, 0, 0, 0, 0, 0];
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
    pub const ALL: [Self; 4] = [Self::Settler, Self::Hunter, Self::Warrior, Self::Caravan];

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
                cost: [50, 0, 0, 0, 0, 0, 0, 0],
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
                cost: [40, 30, 0, 0, 0, 0, 0, 0],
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
                cost: [50, 0, 0, 0, 10, 15, 0, 0],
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
                cost: [30, 40, 0, 0, 0, 0, 0, 0],
                time: 260,
            },
        }
    }

    pub fn soldier(self) -> bool {
        matches!(self, Self::Hunter | Self::Warrior)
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
    Form { cost: [0, wood, stone, 0, 0, 0, 0, 0], seats: 0, recipe: None }
}

const fn food(wood: i32, stone: i32, seats: usize, time: u16) -> Form {
    Form { seats, recipe: Some(Recipe { takes: [0; GOODS], gives: (Good::Food, LOAD), time }), ..built(wood, stone) }
}

const fn tools(wood: i32, stone: i32, takes: (i32, i32), time: u16) -> Form {
    let takes = [0, takes.0, takes.1, 0, 0, 0, 0, 0];
    Form { seats: 2, recipe: Some(Recipe { takes, gives: (Good::Tools, 5), time }), ..built(wood, stone) }
}

const fn metal(wood: i32, stone: i32, fuel: i32, time: u16) -> Form {
    let takes = [0, fuel, 0, 10, 0, 0, 0, 0];
    Form { seats: 3, recipe: Some(Recipe { takes, gives: (Good::Metal, 5), time }), ..built(wood, stone) }
}

const fn walls(wood: i32, stone: i32) -> Form {
    Form { cost: [0, wood, stone, 0, 10, 0, 0, 0], ..built(0, 0) }
}

/// Un bâtiment, vu des six terrains : prairie, forêt, marais, montagne, volcan, côte.
type Forms = [Form; 6];

static HEARTH: Forms = [built(0, 0), built(0, 0), built(0, 0), built(0, 0), built(0, 0), built(0, 0)];
static HUT: Forms = [built(50, 0), built(40, 0), built(45, 0), built(15, 35), built(10, 50), built(45, 0)];
static STORE: Forms = [built(60, 0), built(50, 0), built(55, 0), built(20, 45), built(10, 55), built(50, 0)];
/// Au champ il faut plus de bras ; la pêche et les chèvres nourrissent autant avec moins de monde.
static FIELD: Forms = [
    food(50, 0, 3, 115),
    food(35, 0, 3, 131),
    food(45, 0, 2, 131),
    food(20, 35, 2, 143),
    food(10, 55, 3, 194),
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
    metal(60, 100, 5, 170),
    metal(80, 70, 4, 165),
    metal(60, 80, 5, 175),
    metal(30, 125, 3, 165),
    metal(10, 140, 0, 215),
    metal(60, 90, 5, 170),
];
static CAMP: Forms = [built(100, 0), built(85, 0), built(90, 0), built(50, 50), built(35, 65), built(85, 0)];
static BARRACKS: Forms = [walls(120, 80), walls(120, 40), walls(145, 80), walls(50, 150), walls(30, 170), walls(120, 70)];
static TOWER: Forms = [built(40, 100), built(90, 40), built(90, 45), built(15, 125), built(10, 130), built(70, 60)];
/// Sa première caravane est comprise.
static MARKET: Forms = [built(80, 20), built(95, 0), built(85, 10), built(45, 85), built(10, 60), built(85, 10)];

/// Trois personnes y étudient, et rapportent ce qu'elles ont appris. Elles mangent en travaillant.
const fn lore(wood: i32, stone: i32) -> Form {
    let takes = [8, 0, 0, 0, 0, 0, 0, 0];
    Form { seats: 3, recipe: Some(Recipe { takes, gives: (Good::Lore, 5), time: 240 }), ..built(wood, stone) }
}

static LORE: Forms = [lore(70, 50), lore(100, 15), lore(85, 30), lore(30, 100), lore(15, 115), lore(80, 40)];

impl Make {
    pub const ALL: [Self; 11] = [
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
    ];
    /// Le foyer ne se bâtit pas : on naît avec, et on perd avec lui.
    pub const BUILDABLE: [Self; 10] = [
        Self::Hut,
        Self::Store,
        Self::Field,
        Self::Workshop,
        Self::Smelter,
        Self::Market,
        Self::Lore,
        Self::Camp,
        Self::Barracks,
        Self::Tower,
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
            Self::Tower => &Plan { radius: 650, hp: 700, work: 500, ..PLAIN },
            Self::Market => {
                &Plan { radius: 1200, hp: 500, work: 450, trains: &[Kind::Caravan], needs: Some(Self::Store), ..PLAIN }
            }
            Self::Lore => &Plan { radius: 1100, hp: 500, work: 500, needs: Some(Self::Workshop), ..PLAIN },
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
        };
        &forms[ground as usize]
    }

    /// On y transforme ou l'on y récolte quelque chose.
    pub fn works(self) -> bool {
        self.form(Biome::Meadow).recipe.is_some()
    }

    /// On y dépose ce que l'on a récolté.
    pub fn depot(self) -> bool {
        matches!(self, Self::Hearth | Self::Store)
    }

    /// On ne le traverse pas ; un champ, si.
    pub fn solid(self) -> bool {
        self != Self::Field
    }

    /// Jusqu'où l'on voit depuis ses murs.
    pub fn view(self) -> i32 {
        match self {
            Self::Tower => 12_000,
            Self::Hearth => 10_500,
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
