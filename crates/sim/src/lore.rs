//! Ce qu'un peuple sait et ce qu'il est : les découvertes qu'il étudie, les traditions qu'il mérite, et ce qu'elles lui
//! donnent.
//!
//! Une découverte s'étudie dans une maison du savoir. À chaque époque, cinq sont à tout le monde, et une n'est connue que
//! du terrain où l'on est né. S'y ajoutent les travaux de guerre : trois à la forge, pour les armes, les cuirasses et les
//! murs, et un à la maison du savoir. Une tradition se choisit à chaque changement d'époque, parmi les trois que l'on a le plus
//! méritées depuis le précédent. Aucune n'est obligatoire. Tous les chiffres sont ici.

use serde::{Deserialize, Serialize};

use crate::ages::AGES;
use crate::grid::HEX;
use crate::mapgen::Fog;
use crate::math::length;
use crate::terrain::Biome;
use crate::works::{GOODS, Good, Make, Stock};
use crate::world::{Building, Event, Target, World};

/// Ce que donne une découverte ou une tradition. Sauf mention contraire, en centièmes ajoutés à l'ordinaire ; ce qui vient
/// de plusieurs s'additionne.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug)]
pub enum Gift {
    /// On récolte plus vite : le bois, puis la pierre et le minerai.
    Wood,
    Rock,
    Field,
    /// Ateliers et fonderies.
    Craft,
    /// On apprend plus vite, et l'on étudie de même.
    Study,
    /// Bâtir, réparer et transformer.
    Build,
    /// Ce que l'on porte de plus à chaque voyage, en unités.
    Load,
    /// Ce qu'un chasseur rapporte, et ce qu'il fait aux bêtes.
    Hunt,
    /// Ce que frappent les chasseurs, puis les guerriers et les cavaliers.
    Bow,
    Blade,
    /// Ce que l'on retire de chaque coup reçu par un soldat, en points.
    Armor,
    /// Les coups que tiennent les bâtiments.
    Walls,
    /// Ce que frappent les tours et le foyer.
    Watch,
    /// L'allure des soldats.
    March,
    /// Ce qu'emporte une caravane, et ce qu'elle en tire.
    Caravan,
    Price,
    Drill,
    /// Combien de temps durent les vivres, puis le bois de chauffe.
    Meal,
    Fire,
    Sight,
    /// Combien d'habitants de plus par logement.
    Room,
    /// Ce qu'un blessé reprend près d'une maison, en centièmes de sa santé, à chaque fois.
    Heal,
    /// La forêt et le marais ne ralentissent plus. Oui ou non.
    Trail,
    /// Les champs poussent l'hiver. Oui ou non.
    Frost,
    /// Ce que frappe toute l'armée, puis ce que ses cuirasses arrêtent.
    Arms,
    Plate,
    /// L'allure des cavaliers, et ce que frappent les engins.
    Mount,
    Siege,
    /// L'allonge de ceux qui tirent.
    Reach,
    /// Ce qu'un soldat blessé reprend où qu'il soit, en centièmes de sa santé, tant qu'il ne se bat pas.
    Medic,
}

pub const GIFTS: usize = 30;

/// Une découverte telle qu'on la fait quelque part.
pub struct Find {
    /// Le nom de son objet parmi les modèles.
    pub key: &'static str,
    pub gift: (Gift, i32),
    /// Ce qu'elle demande en plus du savoir et des pièces.
    with: (Good, i32),
}

const fn find(key: &'static str, gift: Gift, by: i32, with: Good, n: i32) -> Find {
    Find { key, gift: (gift, by), with: (with, n) }
}

/// Par époque : combien en tout, et parmi elles celle du pays, la dernière.
pub const EACH: usize = 6;
/// Combien de travaux de guerre s'y ajoutent, à la suite : trois se font à la forge, et le dernier à la maison du savoir.
pub const WORKS: usize = 4;
const FINDS: usize = AGES * EACH;
pub const LESSONS: usize = FINDS + AGES * WORKS;

static COMMON: [[Find; EACH - 1]; AGES] = [
    [
        find("flint", Gift::Wood, 15, Good::Stone, 40),
        find("basket", Gift::Load, 2, Good::Wood, 60),
        find("embers", Gift::Fire, 30, Good::Wood, 60),
        find("thrower", Gift::Bow, 15, Good::Wood, 60),
        find("smoking", Gift::Meal, 10, Good::Food, 60),
    ],
    [
        find("plough", Gift::Field, 15, Good::Wood, 100),
        find("wedge", Gift::Rock, 15, Good::Tools, 15),
        find("shield", Gift::Armor, 1, Good::Wood, 120),
        find("wheel", Gift::Caravan, 20, Good::Wood, 120),
        find("tablet", Gift::Study, 20, Good::Food, 120),
    ],
    [
        find("collar", Gift::Field, 15, Good::Food, 180),
        find("crane", Gift::Build, 25, Good::Wood, 180),
        find("longbow", Gift::Bow, 15, Good::Wood, 180),
        find("rampart", Gift::Walls, 15, Good::Stone, 160),
        find("compass", Gift::Sight, 20, Good::Metal, 25),
    ],
    [
        find("steam", Gift::Craft, 20, Good::Metal, 45),
        find("cans", Gift::Meal, 15, Good::Metal, 40),
        find("dynamite", Gift::Rock, 20, Good::Tools, 45),
        find("bayonet", Gift::Blade, 15, Good::Metal, 45),
        find("telegraph", Gift::Drill, 20, Good::Wood, 260),
    ],
    [
        find("greenhouse", Gift::Frost, 1, Good::Metal, 70),
        find("penicillin", Gift::Heal, 2, Good::Food, 340),
        find("radar", Gift::Watch, 30, Good::Metal, 65),
        find("vest", Gift::Armor, 2, Good::Metal, 65),
        find("container", Gift::Caravan, 25, Good::Metal, 60),
    ],
    [
        find("fusion", Gift::Craft, 25, Good::Metal, 100),
        find("exosuit", Gift::Load, 4, Good::Tools, 90),
        find("aegis", Gift::Walls, 20, Good::Metal, 90),
        find("mind", Gift::Study, 30, Good::Metal, 80),
        find("plasma", Gift::Blade, 20, Good::Metal, 90),
    ],
];

/// Ce que n'apprennent que ceux qui sont nés là, époque par époque.
static NATIVE: [[Find; AGES]; 5] = [
    [
        find("seeds", Gift::Field, 10, Good::Food, 60),
        find("jars", Gift::Meal, 10, Good::Stone, 60),
        find("stirrup", Gift::March, 12, Good::Metal, 20),
        find("reaper", Gift::Field, 20, Good::Metal, 40),
        find("fertilizer", Gift::Field, 20, Good::Food, 340),
        find("glowwheat", Gift::Meal, 20, Good::Food, 450),
    ],
    [
        find("trails", Gift::Trail, 1, Good::Wood, 60),
        find("adze", Gift::Build, 20, Good::Wood, 120),
        find("charcoal", Gift::Craft, 15, Good::Wood, 180),
        find("sawblade", Gift::Wood, 25, Good::Metal, 40),
        find("camouflage", Gift::Bow, 15, Good::Wood, 340),
        find("treehouse", Gift::Room, 2, Good::Wood, 450),
    ],
    [
        find("stilts", Gift::Trail, 1, Good::Wood, 60),
        find("peat", Gift::Fire, 50, Good::Wood, 100),
        find("sluice", Gift::Field, 20, Good::Wood, 180),
        find("dredge", Gift::Rock, 25, Good::Metal, 40),
        find("airboat", Gift::March, 15, Good::Metal, 60),
        find("algae", Gift::Meal, 20, Good::Food, 450),
    ],
    [
        find("antler", Gift::Rock, 20, Good::Food, 60),
        find("terrace", Gift::Field, 20, Good::Stone, 100),
        find("cheese", Gift::Meal, 15, Good::Food, 180),
        find("cablecar", Gift::Load, 3, Good::Metal, 40),
        find("bunker", Gift::Walls, 20, Good::Stone, 300),
        find("laser", Gift::Rock, 30, Good::Metal, 80),
    ],
    [
        find("obsidian", Gift::Blade, 10, Good::Stone, 60),
        find("mould", Gift::Craft, 15, Good::Stone, 100),
        find("bath", Gift::Heal, 2, Good::Stone, 160),
        find("concrete", Gift::Walls, 15, Good::Stone, 220),
        find("geothermal", Gift::Craft, 25, Good::Metal, 60),
        find("ceramic", Gift::Armor, 2, Good::Metal, 80),
    ],
];

/// Les travaux de guerre, époque par époque : l'arme, la cuirasse, les murs, puis l'étude.
static WAR: [[Find; WORKS]; AGES] = [
    [
        find("hardened", Gift::Arms, 8, Good::Wood, 50),
        find("rawhide", Gift::Plate, 8, Good::Food, 60),
        find("joinery", Gift::Walls, 10, Good::Wood, 60),
        find("whistle", Gift::Mount, 12, Good::Food, 60),
    ],
    [
        find("hammered", Gift::Arms, 8, Good::Wood, 80),
        find("scales", Gift::Plate, 8, Good::Food, 100),
        find("ballista", Gift::Watch, 20, Good::Wood, 120),
        find("axle", Gift::Siege, 20, Good::Wood, 120),
    ],
    [
        find("quench", Gift::Arms, 10, Good::Wood, 120),
        find("riveted", Gift::Plate, 10, Good::Food, 150),
        find("portcullis", Gift::Walls, 12, Good::Stone, 160),
        find("drum", Gift::March, 10, Good::Food, 180),
    ],
    [
        find("crucible", Gift::Arms, 10, Good::Wood, 180),
        find("breastplate", Gift::Plate, 10, Good::Food, 220),
        find("repeater", Gift::Watch, 20, Good::Stone, 220),
        find("rangefinder", Gift::Reach, 12, Good::Metal, 45),
    ],
    [
        find("tungsten", Gift::Arms, 12, Good::Stone, 260),
        find("composite", Gift::Plate, 12, Good::Food, 300),
        find("rebar", Gift::Walls, 15, Good::Stone, 300),
        find("fieldkit", Gift::Medic, 2, Good::Food, 340),
    ],
    [
        find("monoblade", Gift::Arms, 15, Good::Stone, 320),
        find("forcefield", Gift::Plate, 15, Good::Food, 420),
        find("railgun", Gift::Watch, 25, Good::Stone, 380),
        find("simulator", Gift::Drill, 25, Good::Metal, 80),
    ],
];

/// Par époque : le savoir et les pièces que demande une découverte, et le temps de l'étudier dans une maison de pierre.
const PRICE: [(i32, i32); AGES] = [(20, 0), (45, 20), (80, 40), (120, 70), (170, 110), (230, 160)];
/// Les outils, le métal et les pièces que demande un travail à la forge.
const FORGE: [(i32, i32, i32); AGES] = [(15, 15, 0), (20, 25, 10), (25, 40, 20), (35, 55, 40), (45, 75, 60), (60, 100, 90)];
const TIME: [u32; AGES] = [500, 700, 900, 1100, 1300, 1500];

/// Une découverte, de la première de l'âge de pierre à la dernière des étoiles, puis les travaux de guerre dans le même ordre.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug, Serialize, Deserialize)]
pub struct Lesson(u8);

impl Lesson {
    pub fn all() -> impl Iterator<Item = Self> {
        (0..LESSONS as u8).map(Self)
    }

    /// La énième de cette époque : les découvertes, celle du pays, puis les travaux de guerre.
    pub fn new(age: u8, k: usize) -> Self {
        let age = usize::from(age);
        Self(if k < EACH { age * EACH + k } else { FINDS + age * WORKS + k - EACH } as u8)
    }

    pub fn index(self) -> usize {
        usize::from(self.0)
    }

    pub fn age(self) -> u8 {
        (match self.index().checked_sub(FINDS) {
            Some(work) => work / WORKS,
            None => self.index() / EACH,
        }) as u8
    }

    pub fn rank(self) -> usize {
        match self.index().checked_sub(FINDS) {
            Some(work) => EACH + work % WORKS,
            None => self.index() % EACH,
        }
    }

    /// Là où cela s'étudie : les travaux d'armes à la forge, tout le reste à la maison du savoir.
    pub fn house(self) -> Make {
        if (EACH..EACH + WORKS - 1).contains(&self.rank()) { Make::Smelter } else { Make::Lore }
    }

    /// Celle du pays.
    pub fn native(self) -> bool {
        self.rank() == EACH - 1
    }

    /// Ce qu'elle est pour qui est né sur ce terrain. Personne ne naît sur la côte.
    pub fn find(self, home: Biome) -> &'static Find {
        let age = usize::from(self.age());
        match self.rank() {
            k if k >= EACH => &WAR[age][k - EACH],
            _ if self.native() => &NATIVE[home as usize % NATIVE.len()][age],
            k => &COMMON[age][k],
        }
    }

    pub fn price(self, home: Biome) -> Stock {
        let (age, (good, n)) = (usize::from(self.age()), self.find(home).with);
        let mut cost = [0; GOODS];
        if self.house() == Make::Smelter {
            let (tools, metal, coin) = FORGE[age];
            (cost[Good::Tools as usize], cost[Good::Metal as usize], cost[Good::Coin as usize]) = (tools, metal, coin);
        } else {
            (cost[Good::Lore as usize], cost[Good::Coin as usize]) = PRICE[age];
        }
        cost[good as usize] = n;
        cost
    }

    /// Le travail d'une étude : deux par pas, en centièmes de ce que vaut une maison de l'âge de pierre.
    fn whole(self) -> u32 {
        TIME[usize::from(self.age())] * 200
    }

    pub(crate) fn bit(self) -> u64 {
        1 << self.0
    }
}

/// Une étude en cours.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Study {
    pub lesson: Lesson,
    pub(crate) left: u32,
}

impl Study {
    /// Où elle en est, de zéro à mille.
    pub fn progress(&self) -> i32 {
        1000 - (u64::from(self.left) * 1000 / u64::from(self.lesson.whole())) as i32
    }

    pub(crate) fn digits(&self) -> [i32; 2] {
        [i32::from(self.lesson.0), self.left as i32]
    }
}

/// Pourquoi l'on ne peut pas étudier cela ici.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Snag {
    Known,
    /// Il faut d'abord atteindre cette époque.
    Later(u8),
    /// On l'étudie déjà.
    Underway,
    Poor,
}

/// Une tradition, et ce qui la fait mériter.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug, Serialize, Deserialize)]
pub enum Creed {
    /// Le bois rapporté.
    Wood,
    /// La pierre et le minerai rapportés.
    Stone,
    /// Ce qu'ont donné les champs.
    Field,
    /// La viande rapportée.
    Hunt,
    /// Les pièces gagnées par les caravanes.
    Trade,
    /// Les outils et le métal fabriqués.
    Forge,
    /// Les bâtiments finis.
    Build,
    /// Le savoir rapporté.
    Lore,
    /// Les ennemis abattus.
    War,
    /// Les coups reçus par nos murs.
    Wall,
    /// La part de l'île découverte, en centièmes.
    Road,
    /// Le temps passé à manquer de vivres ou de bois, en secondes.
    Thrift,
    /// Ceux que l'on a formés.
    Kin,
    /// Le temps passé loin de tout combat, en secondes.
    Calm,
}

pub const CREEDS: usize = 14;
/// Combien on en propose à chaque passage.
pub const CHOICE: usize = 3;

impl Creed {
    pub const ALL: [Self; CREEDS] = [
        Self::Wood,
        Self::Stone,
        Self::Field,
        Self::Hunt,
        Self::Trade,
        Self::Forge,
        Self::Build,
        Self::Lore,
        Self::War,
        Self::Wall,
        Self::Road,
        Self::Thrift,
        Self::Kin,
        Self::Calm,
    ];

    pub fn gifts(self) -> [(Gift, i32); 2] {
        match self {
            Self::Wood => [(Gift::Wood, 15), (Gift::Trail, 1)],
            Self::Stone => [(Gift::Rock, 15), (Gift::Walls, 10)],
            Self::Field => [(Gift::Field, 12), (Gift::Meal, 5)],
            Self::Hunt => [(Gift::Hunt, 50), (Gift::Bow, 10)],
            Self::Trade => [(Gift::Price, 10), (Gift::Caravan, 15)],
            Self::Forge => [(Gift::Craft, 15), (Gift::Blade, 5)],
            Self::Build => [(Gift::Build, 30), (Gift::Walls, 5)],
            Self::Lore => [(Gift::Study, 25), (Gift::Sight, 10)],
            Self::War => [(Gift::Blade, 10), (Gift::Bow, 10)],
            Self::Wall => [(Gift::Watch, 30), (Gift::Walls, 10)],
            Self::Road => [(Gift::March, 10), (Gift::Sight, 15)],
            Self::Thrift => [(Gift::Meal, 10), (Gift::Fire, 50)],
            Self::Kin => [(Gift::Room, 1), (Gift::Drill, 20)],
            Self::Calm => [(Gift::Heal, 2), (Gift::Study, 10)],
        }
    }

    /// Le nom de son totem parmi les modèles.
    pub fn key(self) -> &'static str {
        match self {
            Self::Wood => "wood",
            Self::Stone => "stone",
            Self::Field => "field",
            Self::Hunt => "hunt",
            Self::Trade => "trade",
            Self::Forge => "forge",
            Self::Build => "build",
            Self::Lore => "lore",
            Self::War => "war",
            Self::Wall => "wall",
            Self::Road => "road",
            Self::Thrift => "thrift",
            Self::Kin => "kin",
            Self::Calm => "calm",
        }
    }
}

/// Ce que fait d'ordinaire un village entre deux passages, pour chaque tradition, et de combien s'en écarte un sur cinq : on
/// mérite celle où l'on dépasse le plus les autres. Mesuré avec `duels -- traditions`, sauf la paix, que l'ordinateur ne
/// connaît pas ; les deux derniers passages, trop rares, sont prolongés à la main.
const USUAL: [[(i32, i32); AGES - 1]; CREEDS] = [
    [(2600, 870), (1350, 740), (1650, 760), (2900, 1000), (3600, 1200)],
    [(2550, 900), (1550, 610), (1950, 640), (2200, 750), (2600, 900)],
    [(3200, 1060), (2200, 780), (3250, 1080), (5000, 1700), (6500, 2200)],
    [(490, 250), (90, 180), (190, 210), (200, 250), (200, 250)],
    [(600, 220), (1360, 390), (1880, 640), (2600, 900), (3200, 1100)],
    [(690, 230), (790, 200), (1070, 380), (1500, 500), (1800, 600)],
    [(23, 7), (2, 2), (2, 2), (3, 2), (3, 2)],
    [(135, 45), (280, 80), (375, 110), (650, 200), (950, 300)],
    [(27, 14), (30, 16), (41, 18), (55, 25), (60, 28)],
    [(100, 300), (200, 600), (400, 1000), (1500, 2000), (2000, 2500)],
    [(37, 14), (6, 8), (6, 8), (5, 7), (4, 6)],
    [(10, 40), (10, 40), (10, 40), (10, 40), (10, 40)],
    [(52, 17), (25, 9), (34, 13), (45, 18), (50, 20)],
    [(480, 240), (240, 150), (260, 160), (300, 180), (340, 200)],
];

/// Ce que sait et ce qu'est un peuple.
#[derive(Clone, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Mind {
    /// Un bit par découverte faite.
    pub(crate) known: u64,
    pub creeds: Vec<Creed>,
    /// Les traditions entre lesquelles choisir, et ce que l'on a fait pour chacune.
    pub offer: Vec<(Creed, i32)>,
    /// Combien de choix on doit encore faire, celui-ci compris.
    due: u8,
    /// Ce que l'on a fait pour chaque tradition, en tout puis au dernier passage.
    deeds: [i32; CREEDS],
    since: [i32; CREEDS],
    /// Le dernier coup donné ou reçu.
    blow: u32,
}

impl Mind {
    pub fn knows(&self, lesson: Lesson) -> bool {
        self.known & lesson.bit() != 0
    }

    /// Ce que l'on a fait pour chaque tradition depuis le début, dans l'ordre de `Creed::ALL`.
    pub fn deeds(&self) -> &[i32; CREEDS] {
        &self.deeds
    }

    /// Combien de découvertes de cette époque sont faites.
    pub fn learned(&self, age: u8) -> usize {
        Lesson::all().filter(|l| l.age() == age && self.knows(*l)).count()
    }

    pub(crate) fn digits(&self) -> impl Iterator<Item = i32> + '_ {
        let known = [self.known as i32, (self.known >> 32) as i32, i32::from(self.due), self.blow as i32];
        let creeds = self.creeds.iter().map(|c| *c as i32);
        let offer = self.offer.iter().flat_map(|(c, n)| [*c as i32, *n]);
        known.into_iter().chain(creeds).chain(offer).chain(self.deeds).chain(self.since)
    }
}

/// Les blessés reprennent des forces tous les tant de pas, à cette distance d'une maison des leurs.
const CARE: u32 = 40;
const BEDSIDE: i32 = 5 * HEX;
const SECOND: u32 = 20;
/// Après tant de pas sans un coup, on est en paix.
const PEACE: u32 = 1200;

impl World {
    pub fn mind(&self, player: u8) -> &Mind {
        &self.minds[usize::from(player)]
    }

    /// Ce que ce joueur a de ce don. Une bête n'en a aucun.
    pub fn gift(&self, player: u8, gift: Gift) -> i32 {
        self.gifts.get(usize::from(player)).map_or(0, |all| all[gift as usize])
    }

    /// Ce nombre, augmenté d'un don. Au plus proche : un chasseur fait sept de dégâts, et un dixième doit s'y sentir.
    pub fn more(&self, player: u8, gift: Gift, n: i32) -> i32 {
        (n * (100 + self.gift(player, gift)) + 50) / 100
    }

    /// Ce rythme de travail, augmenté de tant de centièmes, ou réduit. Ce qui ne fait pas un point entier se répartit
    /// d'un pas à l'autre.
    pub(crate) fn hasten(&self, player: u8, pace: u16, by: i32) -> u16 {
        // Affamé, on ne travaille qu'un pas sur deux : on compte ces pas-là.
        let beat = u64::from(if self.weary(player) { self.tick / 2 } else { self.tick });
        let more = u64::from(pace) * u64::from(by.unsigned_abs());
        let step = ((beat + 1) * more / 100 - beat * more / 100) as u16;
        if by < 0 { pace.saturating_sub(step) } else { pace + step }
    }

    /// Le travail de ce joueur pour ce pas, augmenté de ce don.
    pub(crate) fn haste(&self, player: u8, gift: Gift) -> u16 {
        self.hasten(player, self.pace(player), self.gift(player, gift))
    }

    /// Le total de ce que donnent ses découvertes et ses traditions.
    pub(crate) fn grasp(&mut self, player: u8) {
        let p = usize::from(player);
        let (mind, home) = (&self.minds[p], self.map.home(p));
        let finds = Lesson::all().filter(|l| mind.knows(*l)).map(|l| l.find(home).gift);
        let creeds = mind.creeds.iter().flat_map(|c| c.gifts());
        let mut all = [0; GIFTS];
        finds.chain(creeds).map(|gift| self.rules.given(gift)).for_each(|(gift, by)| all[gift as usize] += by);
        self.gifts[p] = all;
    }

    // ------------------------------------------------------------ étudier

    /// La maison où l'on étudie cela en ce moment.
    pub fn studied(&self, player: u8, lesson: Lesson) -> Option<&Building> {
        self.buildings.iter().find(|b| b.owner == player && b.study.is_some_and(|s| s.lesson == lesson))
    }

    /// Peut-on apprendre cela, où que ce soit ?
    pub fn may_learn(&self, player: u8, lesson: Lesson) -> Result<Stock, Snag> {
        if self.mind(player).knows(lesson) {
            return Err(Snag::Known);
        }
        if self.studied(player, lesson).is_some() {
            return Err(Snag::Underway);
        }
        if lesson.age() > self.age(player) {
            return Err(Snag::Later(lesson.age()));
        }
        let cost = lesson.price(self.map.home(usize::from(player)));
        if self.affords(player, &cost) { Ok(cost) } else { Err(Snag::Poor) }
    }

    /// Une maison du savoir ou une forge prête à étudier.
    pub fn studious(&self, b: &Building) -> bool {
        matches!(b.make, Make::Lore | Make::Smelter) && b.open() && b.hp > 0 && b.study.is_none()
    }

    pub(crate) fn study(&mut self, player: u8, id: u32, lesson: Lesson) {
        // Vient du réseau : une découverte qui n'existe pas n'apprend rien.
        let fits = |b: &Building| b.owner == player && self.studious(b) && b.make == lesson.house();
        if lesson.index() >= LESSONS || !self.building(id).is_some_and(fits) {
            return;
        }
        let Ok(cost) = self.may_learn(player, lesson) else { return };
        self.pay(player, &cost);
        if let Some(b) = self.building_mut(id) {
            b.study = Some(Study { lesson, left: lesson.whole() });
        }
    }

    /// On y renonce, et l'on est remboursé.
    pub(crate) fn shelve(&mut self, player: u8, id: u32) {
        let study = self.building_mut(id).filter(|b| b.owner == player).and_then(|b| b.study.take());
        if let Some(study) = study {
            self.earn(player, &study.lesson.price(self.map.home(usize::from(player))));
        }
    }

    /// Les études avancent toutes seules, moins vite quand on a faim ou froid.
    pub(crate) fn ponder(&mut self) {
        for i in 0..self.buildings.len() {
            let b = &self.buildings[i];
            let Some(study) = b.study.filter(|_| b.open() && b.hp > 0) else { continue };
            let owner = b.owner;
            let pace = self.haste(owner, if b.make == Make::Smelter { Gift::Craft } else { Gift::Study });
            let left = study.left.saturating_sub(u32::from(pace) * b.brisk(false) as u32);
            if left > 0 {
                self.buildings[i].study = Some(Study { left, ..study });
                continue;
            }
            self.buildings[i].study = None;
            self.minds[usize::from(owner)].known |= study.lesson.bit();
            self.grasp(owner);
            self.events.push(Event::Learned { player: owner, house: self.buildings[i].id, lesson: study.lesson });
            // Au chaud, les champs reprennent sans attendre le printemps.
            if study.lesson.find(self.map.home(usize::from(owner))).gift.0 == Gift::Frost && self.winter() {
                self.thaw(Some(owner));
            }
        }
        self.live_by();
    }

    // ------------------------------------------------------------ mériter

    /// Ce joueur vient de faire tant de ce qui mérite cette tradition.
    pub(crate) fn credit(&mut self, player: u8, creed: Creed, n: i32) {
        if let Some(mind) = self.minds.get_mut(usize::from(player)) {
            let deed = &mut mind.deeds[creed as usize];
            *deed = deed.saturating_add(n);
        }
    }

    /// Ce joueur est frappé par un autre : la paix est finie pour tous les deux. Rend cet autre.
    pub(crate) fn strife(&mut self, player: u8, by: Option<Target>) -> Option<u8> {
        let foe = match by {
            Some(Target::Unit(id)) => self.unit(id).map(|u| u.owner),
            Some(Target::Building(id)) => self.building(id).map(|b| b.owner),
            _ => None,
        };
        let foe = foe.filter(|foe| *foe != player)?;
        for p in [player, foe] {
            self.minds[usize::from(p)].blow = self.tick;
        }
        Some(foe)
    }

    /// Ce qui se compte au temps qui passe, et les soins.
    fn live_by(&mut self) {
        if self.tick.is_multiple_of(SECOND) {
            for p in 0..self.minds.len() as u8 {
                if self.weary(p) {
                    self.credit(p, Creed::Thrift, 1);
                }
                if self.tick >= self.mind(p).blow + PEACE {
                    self.credit(p, Creed::Calm, 1);
                }
            }
        }
        if !self.tick.is_multiple_of(CARE) || self.gifts.iter().all(|g| g[Gift::Heal as usize] + g[Gift::Medic as usize] == 0) {
            return;
        }
        for k in 0..self.units.len() {
            let u = &self.units[k];
            let full = u.full();
            if u.hp <= 0 || u.hp >= full || u.foe.is_some() {
                continue;
            }
            let near = |b: &Building| self.allied(b.owner, u.owner) && b.done() && length(b.x - u.x, b.z - u.z) < BEDSIDE;
            let care = self.gift(u.owner, Gift::Heal);
            let care = if care > 0 && self.buildings.iter().any(near) { care } else { 0 } + self.war(u, Gift::Medic);
            if care > 0 {
                let u = &mut self.units[k];
                u.hp = (u.hp + (full * care / 100).max(1)).min(full);
            }
        }
    }

    /// Ce joueur entre dans une époque : il choisira ce que son peuple en retient.
    pub(crate) fn remember(&mut self, player: u8) {
        let mind = &mut self.minds[usize::from(player)];
        mind.due += 1;
        if mind.offer.is_empty() {
            self.draw(player);
        }
    }

    /// Les traditions que ce peuple mérite le plus, par ce qu'il a fait depuis la dernière fois.
    fn draw(&mut self, player: u8) {
        let p = usize::from(player);
        let known = if self.rules.fog == Fog::Full { self.charted(player) as i32 } else { 0 };
        let when = usize::from(self.age(player)).clamp(1, AGES - 1) - 1;
        let mind = &mut self.minds[p];
        mind.deeds[Creed::Road as usize] = known;
        let free = Creed::ALL.into_iter().filter(|c| !mind.creeds.contains(c));
        let mut all: Vec<(Creed, i32)> = free.map(|c| (c, (mind.deeds[c as usize] - mind.since[c as usize]).max(0))).collect();
        all.sort_by_key(|(c, n)| {
            let (usual, apart) = USUAL[*c as usize][when];
            // Ce que l'on n'a pas fait du tout ne se mérite pas.
            (*n == 0, -i64::from(n - usual) * 1000 / i64::from(apart), *c)
        });
        all.truncate(CHOICE);
        (mind.offer, mind.since) = (all, mind.deeds);
        self.events.push(Event::Offered(player));
    }

    /// Le peuple garde cette tradition.
    pub(crate) fn follow(&mut self, player: u8, creed: Creed) {
        let mind = &mut self.minds[usize::from(player)];
        if !mind.offer.iter().any(|(c, _)| *c == creed) {
            return;
        }
        mind.creeds.push(creed);
        mind.offer.clear();
        mind.due -= 1;
        let more = mind.due > 0;
        self.grasp(player);
        self.events.push(Event::Followed(player, creed));
        if more {
            self.draw(player);
        }
    }

    /// Jusqu'où voient les siens, pour qui verrait d'ordinaire jusque-là.
    pub fn eyes(&self, player: u8, far: i32) -> i32 {
        self.more(player, Gift::Sight, far)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeMap, BTreeSet};

    use super::*;
    use crate::mapgen::{MapSize, Setup};
    use crate::math::around;
    use crate::season::{FAIR, Home};
    use crate::works::Kind;
    use crate::world::{Command, Order, Walk};

    #[test]
    fn every_find_is_its_own() {
        let homes = Biome::INLAND;
        let all = COMMON.iter().flatten().chain(NATIVE.iter().flatten()).chain(WAR.iter().flatten());
        let keys: Vec<&str> = all.map(|f| f.key).collect();
        assert_eq!(keys.len(), 84);
        assert_eq!(keys.iter().collect::<BTreeSet<_>>().len(), keys.len());
        assert_eq!(Creed::ALL.map(Creed::key).into_iter().collect::<BTreeSet<_>>().len(), CREEDS);
        for (k, home) in homes.into_iter().enumerate() {
            // Le rang d'un terrain est celui de sa ligne.
            assert_eq!(home as usize, k);
            assert!((0..AGES as u8).all(|age| Lesson::new(age, EACH - 1).native()));
        }
        // Ce que tout le monde apprend à la même époque donne cinq choses différentes.
        for (age, finds) in COMMON.iter().enumerate() {
            assert_eq!(finds.iter().map(|f| f.gift.0).collect::<BTreeSet<_>>().len(), EACH - 1, "époque {age}");
        }
        // Une à une, elles retombent sur leurs pieds, et chaque époque a trois travaux à la forge.
        for l in Lesson::all() {
            assert_eq!(Lesson::new(l.age(), l.rank()), l);
        }
        for age in 0..AGES as u8 {
            assert_eq!(Lesson::all().filter(|l| l.age() == age && l.house() == Make::Smelter).count(), WORKS - 1);
        }
        assert_eq!(Gift::Medic as usize + 1, GIFTS);
        assert!(Creed::ALL.into_iter().enumerate().all(|(k, c)| c as usize == k));
    }

    /// Une île sans personne en face, et ce que l'on y possède à volonté.
    fn alone() -> World {
        let mut world = World::new(&Setup::new("DONS", MapSize::Small, 2));
        world.stock[0] = [5000; GOODS];
        world.units.retain(|u| u.owner == 0);
        world
    }

    fn act(world: &mut World, command: Command) {
        world.step(&[Order { player: 0, command }]);
    }

    fn folk(world: &World) -> Vec<u32> {
        world.units.iter().filter(|u| u.kind == Kind::Settler).map(|u| u.id).collect()
    }

    fn site(world: &mut World, make: Make) -> u32 {
        let (hx, hz) = (world.buildings[0].x, world.buildings[0].z);
        let spots = (4..14).flat_map(|r| (0..24).map(move |a| around(hx, hz, a, r * HEX)));
        let (x, z) = spots.into_iter().find(|&(x, z)| world.fits(0, make, x, z).is_ok()).expect("une place");
        let units = folk(world);
        act(world, Command::Build { units, make, x, z, turn: 0, after: false });
        world.buildings.last().filter(|b| b.make == make).expect("un chantier").id
    }

    fn raise(world: &mut World, make: Make) -> u32 {
        let id = site(world, make);
        let b = world.building_mut(id).unwrap();
        (b.built, b.hp) = (b.whole(), b.full());
        world.stock[0] = [5000; GOODS];
        id
    }

    /// Ce que l'on gagne en un moment à travailler là.
    fn yields(world: &mut World, on: Target, good: Good) -> i32 {
        let units = folk(world);
        act(world, Command::Use { units, on, after: false });
        let before = world.stock[0][good as usize];
        (0..4500).for_each(|_| world.step(&[]));
        world.stock[0][good as usize] - before
    }

    fn shop(world: &mut World, make: Make, good: Good) -> i32 {
        [Make::Workshop, make].into_iter().skip(usize::from(make == Make::Workshop)).for_each(|m| _ = raise(world, m));
        let id = world.buildings.last().unwrap().id;
        world.enough[0] = [i32::MAX; GOODS];
        yields(world, Target::Building(id), good)
    }

    fn node(world: &World, good: Good) -> Target {
        let (x, z) = (world.buildings[0].x, world.buildings[0].z);
        let all = (0..world.land.grid().len()).filter(|&c| world.land.good(c) == Some(good));
        let far = |c: &usize| {
            let (cx, cz) = world.land.grid().center(*c);
            (length(cx - x, cz - z), *c)
        };
        Target::Node(all.min_by_key(far).unwrap() as u32)
    }

    /// Une unité de plus, là.
    fn put(world: &mut World, owner: u8, kind: Kind, (x, z): (i32, i32)) -> u32 {
        let k = world.born(owner, kind, x, z);
        world.units[k].id
    }

    /// Le chemin que fait un soldat en deux secondes, parti d'ici vers le foyer.
    fn stride(world: &mut World, kind: Kind, (x, z): (i32, i32)) -> i32 {
        let id = put(world, 0, kind, (x, z));
        let (hx, hz) = (world.buildings[0].x, world.buildings[0].z);
        act(world, Command::Move { units: vec![id], x: hx, z: hz, how: Walk::Go, after: false });
        (0..40).for_each(|_| world.step(&[]));
        let u = world.unit(id).unwrap();
        length(u.x - x, u.z - z)
    }

    /// Ce que ce don change, mesuré dans une vraie partie.
    fn worth(world: &mut World, gift: Gift) -> i32 {
        let home = (world.buildings[0].x, world.buildings[0].z);
        let near = (home.0 + 3 * HEX, home.1);
        match gift {
            Gift::Wood => yields(world, node(world, Good::Wood), Good::Wood),
            Gift::Rock => yields(world, node(world, Good::Stone), Good::Stone),
            Gift::Field => shop(world, Make::Field, Good::Food),
            Gift::Craft => shop(world, Make::Workshop, Good::Tools),
            Gift::Study => shop(world, Make::Lore, Good::Lore),
            Gift::Build => {
                let id = site(world, Make::Hut);
                (0..30).for_each(|_| world.step(&[]));
                world.building(id).unwrap().built as i32
            }
            Gift::Load => {
                let (units, on) = (folk(world), node(world, Good::Wood));
                act(world, Command::Use { units, on, after: false });
                let held = |w: &World| w.units.iter().map(|u| u.load[Good::Wood as usize]).max().unwrap();
                (0..600).map(|_| (world.step(&[]), held(world)).1).max().unwrap()
            }
            Gift::Hunt => world.game(0),
            Gift::Bow | Gift::Blade | Gift::Arms => {
                let kind = if gift == Gift::Bow { Kind::Hunter } else { Kind::Warrior };
                let (me, foe) = (put(world, 0, kind, near), put(world, 1, Kind::Warrior, (near.0 + 900, near.1)));
                act(world, Command::Use { units: vec![me], on: Target::Unit(foe), after: false });
                (0..12).for_each(|_| world.step(&[]));
                Kind::Warrior.trade().hp - world.unit(foe).unwrap().hp
            }
            Gift::Armor => {
                let me = put(world, 0, Kind::Warrior, near);
                world.hurt(Target::Unit(me), None, 20, 0);
                world.unit(me).unwrap().hp
            }
            Gift::Walls => {
                world.hurt(Target::Building(world.buildings[0].id), None, 0, 500);
                world.buildings[0].hp
            }
            Gift::Watch => {
                put(world, 1, Kind::Settler, near);
                world.step(&[]);
                let ours = world.arrows.iter().filter(|a| matches!(a.by, Target::Building(_)));
                ours.map(|a| a.damage).max().unwrap()
            }
            Gift::Plate => {
                let me = put(world, 0, Kind::Warrior, near);
                world.hurt(Target::Unit(me), None, 50, 0);
                world.unit(me).unwrap().hp
            }
            Gift::Siege => {
                let b = world.buildings.iter().find(|b| b.owner == 1).unwrap();
                let (foe, full, at) = (b.id, b.hp, (b.x + b.make.plan().radius + 400, b.z));
                let ram = put(world, 0, Kind::Engine, at);
                act(world, Command::Use { units: vec![ram], on: Target::Building(foe), after: false });
                (0..12).for_each(|_| world.step(&[]));
                full - world.building(foe).unwrap().hp
            }
            Gift::Reach => {
                let me = put(world, 0, Kind::Hunter, near);
                world.reach(world.unit(me).unwrap())
            }
            Gift::March | Gift::Mount => {
                stride(world, if gift == Gift::Mount { Kind::Rider } else { Kind::Warrior }, (home.0 + 9 * HEX, home.1))
            }
            Gift::Trail => {
                let t = &world.land.terrain;
                let wood = |&c: &usize| t.forest[c] && t.grid.within(c, 2).iter().all(|j| t.forest[*j]);
                let deep = (0..t.grid.len()).filter(wood).map(|c| t.grid.center(c));
                let at = deep.min_by_key(|(x, z)| (length(x - home.0, z - home.1), *x)).unwrap();
                stride(world, Kind::Warrior, at)
            }
            Gift::Caravan | Gift::Price => {
                raise(world, Make::Store);
                let id = raise(world, Make::Market);
                world.inaugurate(world.buildings.iter().position(|b| b.id == id).unwrap());
                let deal = world.deal(world.building(id).unwrap()).unwrap();
                if gift == Gift::Price { deal.gain } else { deal.sell.unwrap().1 }
            }
            Gift::Drill => {
                act(world, Command::Train { building: 0, kind: Kind::Settler });
                (0..60).for_each(|_| world.step(&[]));
                world.buildings[0].progress()
            }
            // Ce qui dure plus longtemps se dépense moins.
            Gift::Meal => -world.needs(0, Good::Food),
            Gift::Fire => {
                world.buildings[0].ground = Biome::Meadow;
                world.tick = FAIR;
                -world.needs(0, Good::Wood)
            }
            Gift::Sight => {
                world.look_around();
                world.charted(0) as i32
            }
            Gift::Room => world.people(0).2 as i32,
            Gift::Heal | Gift::Medic => {
                // Près d'une maison, ou loin de tout.
                let me = put(world, 0, Kind::Warrior, if gift == Gift::Heal { near } else { (home.0 + 9 * HEX, home.1) });
                world.hurt(Target::Unit(me), None, 60, 0);
                (0..200).for_each(|_| world.step(&[]));
                world.unit(me).unwrap().hp
            }
            Gift::Frost => {
                raise(world, Make::Field);
                world.tick = FAIR + 10;
                let field = world.buildings.last_mut().unwrap();
                field.ground = Biome::Meadow;
                -i32::from(world.asleep(world.buildings.last().unwrap()))
            }
        }
    }

    #[test]
    fn every_gift_does_what_it_says() {
        let all = Creed::ALL.iter().flat_map(|c| c.gifts());
        let finds = COMMON.iter().flatten().chain(NATIVE.iter().flatten()).chain(WAR.iter().flatten());
        let all = all.chain(finds.map(|f| f.gift));
        // Le plus petit de chaque : s'il ne se sent pas, il ne sert à rien.
        let mut least = BTreeMap::new();
        for (gift, by) in all {
            least.entry(gift).and_modify(|n: &mut i32| *n = by.min(*n)).or_insert(by);
        }
        assert_eq!(least.len(), GIFTS);
        let vain = least.into_iter().filter_map(|(gift, by)| {
            let (mut without, mut with) = (alone(), alone());
            with.gifts[0][gift as usize] = by;
            let got = [worth(&mut without, gift), worth(&mut with, gift)];
            (got[1] <= got[0]).then_some((gift, by, got))
        });
        assert_eq!(vain.collect::<Vec<_>>(), []);
    }

    /// Un petit don ne se perd pas dans les arrondis : quinze centièmes de deux par pas, c'est trente de plus en cent pas.
    #[test]
    fn small_gifts_add_up() {
        let mut world = alone();
        for (short, pace) in [(false, 2), (true, 1)] {
            world.homes = vec![if short { Home::starving() } else { Home::default() }; 2];
            let mut sum = 0;
            for tick in 0..200 {
                world.tick = tick;
                sum += i32::from(world.hasten(0, world.pace(0), 15));
            }
            assert_eq!(sum, 200 * pace * 115 / 100);
        }
    }
}
