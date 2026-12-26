//! Ce qui distingue les armées : la monture de chaque terrain, l'engin de chaque époque, et qui craint qui.
//!
//! La bête d'un cavalier est celle du sol où est son enclos, et non celle du pays où l'on est né : on peut en élever de deux
//! sortes. Tous les chiffres sont ici, sauf ce que valent un cavalier et un engin d'ordinaire : voir `works`.

use crate::ages::{AGES, arms};
use crate::land::UNIT_RADIUS;
use crate::legend::{AIM, EYES, Fame, STEP};
use crate::lore::Gift;
use crate::terrain::{Biome, Water};
use crate::works::Kind;
use crate::world::{Unit, World};

/// Une monture, en centièmes de ce que vaut un cavalier d'ordinaire.
pub struct Steed {
    pub speed: i32,
    pub hp: i32,
    pub damage: i32,
    pub raze: i32,
    pub view: i32,
    /// En points, en plus de la sienne.
    pub armor: i32,
    pub knack: Knack,
}

/// Ce que cette monture fait que les autres ne font pas.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Knack {
    /// Lancée, elle frappe deux fois plus fort en arrivant.
    Charge,
    /// La forêt ne la ralentit pas.
    Woods,
    /// Ni la vase, ni les gués.
    Mire,
    /// Elle voit de loin, et passe les gués d'un bond.
    Lookout,
    /// Ses écailles arrêtent les coups.
    Scales,
    /// Ses pinces abattent les murs.
    Claws,
}

/// Prairie, forêt, marais, montagne, volcan, côte : l'aurochs, le cerf, l'élan, le bouquetin, le grand lézard, le crabe géant.
static STEEDS: [Steed; 6] = [
    Steed { speed: 96, hp: 110, damage: 100, raze: 125, view: 100, armor: 0, knack: Knack::Charge },
    Steed { speed: 112, hp: 94, damage: 105, raze: 100, view: 105, armor: 0, knack: Knack::Woods },
    Steed { speed: 92, hp: 130, damage: 100, raze: 125, view: 100, armor: 0, knack: Knack::Mire },
    Steed { speed: 104, hp: 96, damage: 105, raze: 75, view: 135, armor: 0, knack: Knack::Lookout },
    Steed { speed: 94, hp: 100, damage: 105, raze: 100, view: 95, armor: 3, knack: Knack::Scales },
    Steed { speed: 80, hp: 115, damage: 95, raze: 350, view: 90, armor: 2, knack: Knack::Claws },
];

impl Biome {
    /// La monture que l'on dresse sur ce sol.
    pub fn steed(self) -> &'static Steed {
        &STEEDS[self as usize]
    }
}

/// Un engin, à son époque. Sa portée se compte de bord à bord ; le reste est en centièmes d'un engin d'ordinaire.
struct Machine {
    range: i32,
    rest: u16,
    speed: i32,
    hp: i32,
    damage: i32,
    raze: i32,
}

const RAM: Machine = Machine { range: 300, rest: 44, speed: 100, hp: 125, damage: 60, raze: 85 };

/// Celui de l'âge de pierre n'existe pas. Puis le bélier, le trébuchet, le canon à vapeur, le lance-missiles, le colosse. Du
/// trébuchet au lance-missiles, ils tirent de plus loin que les tours.
static MACHINES: [Machine; AGES] = [
    RAM,
    RAM,
    Machine { range: 6400, rest: 90, speed: 85, hp: 80, damage: 100, raze: 150 },
    Machine { range: 6600, rest: 76, speed: 95, hp: 85, damage: 110, raze: 135 },
    Machine { range: 7100, rest: 80, speed: 115, hp: 85, damage: 120, raze: 145 },
    Machine { range: 3700, rest: 40, speed: 105, hp: 170, damage: 100, raze: 85 },
];

/// Au bout de tant de pas de course, une monture est lancée.
const DASH: u8 = 24;

impl Kind {
    /// Ce que valent ses coups contre cette sorte de gens, en centièmes. Le chasseur use le guerrier de loin, le guerrier
    /// arrête le cavalier, le cavalier rattrape le chasseur et l'engin ; et l'engin est fait pour les murs.
    pub fn edge(self, on: Self) -> i32 {
        match (self, on) {
            (Self::Hunter, Self::Warrior) | (Self::Warrior, Self::Rider) | (Self::Rider, Self::Hunter | Self::Engine) => 150,
            (Self::Engine, _) => 45,
            // On touche mal qui arrive au galop.
            (Self::Hunter, Self::Rider) => 75,
            _ => 100,
        }
    }

    /// Son rayon : on ne le serre pas de plus près, et les coups se comptent de son bord. Une monture et un engin en ont un grand.
    pub(crate) fn girth(self) -> i32 {
        match self {
            Self::Rider => 480,
            Self::Engine => 760,
            _ => UNIT_RADIUS,
        }
    }

    /// Celle qu'on lui laisse dans un groupe à l'arrêt.
    pub(crate) fn room(self) -> i32 {
        match self {
            Self::Rider => 700,
            Self::Engine => 900,
            _ => 150,
        }
    }

    /// Le don qui rend ses coups plus forts.
    pub(crate) fn arm(self) -> Gift {
        match self {
            Self::Hunter => Gift::Bow,
            Self::Engine => Gift::Siege,
            _ => Gift::Blade,
        }
    }

    /// Ceux qu'il craint le plus, et ceux contre qui il vaut le plus.
    pub fn fears(self) -> impl Iterator<Item = Self> {
        Self::ALL.into_iter().filter(move |k| k.edge(self) > 100)
    }

    pub fn beats(self) -> impl Iterator<Item = Self> {
        Self::ALL.into_iter().filter(move |k| self.edge(*k) > 100)
    }
}

/// Tant de centièmes de ce nombre.
const fn part(n: i32, by: i32) -> i32 {
    n * by / 100
}

impl Unit {
    /// Sa monture, s'il en a une.
    pub fn steed(&self) -> Option<&'static Steed> {
        (self.kind == Kind::Rider).then(|| self.ground.steed())
    }

    fn machine(&self) -> Option<&'static Machine> {
        (self.kind == Kind::Engine).then(|| &MACHINES[usize::from(self.age).min(AGES - 1)])
    }

    /// Ce que vaut sa monture ou son engin, sinon l'ordinaire.
    fn worth(&self, steed: fn(&Steed) -> i32, machine: fn(&Machine) -> i32) -> i32 {
        self.steed().map(steed).or(self.machine().map(machine)).unwrap_or(100)
    }

    /// Ses points quand il va bien.
    pub fn full(&self) -> i32 {
        part(part(part(self.kind.trade().hp, self.worth(|s| s.hp, |m| m.hp)), arms(self.age)), self.tough())
    }

    pub fn damage(&self) -> i32 {
        part(part(self.kind.trade().damage, self.worth(|s| s.damage, |m| m.damage)), arms(self.age))
    }

    /// Ce que le même coup enlève à un bâtiment.
    pub fn raze(&self) -> i32 {
        part(part(self.kind.trade().raze, self.worth(|s| s.raze, |m| m.raze)), arms(self.age))
    }

    pub fn speed(&self) -> i32 {
        part(self.kind.trade().speed, self.worth(|s| s.speed, |m| m.speed))
    }

    pub fn view(&self) -> i32 {
        part(self.kind.trade().view, self.steed().map_or(100, |s| s.view) + self.famed(Fame::Trail, EYES))
    }

    /// Entre deux coups.
    pub fn rest(&self) -> u16 {
        self.machine().map_or(self.kind.trade().rest, |m| m.rest)
    }

    /// Il tire au lieu de frapper.
    pub fn shoots(&self) -> bool {
        self.machine().map_or(self.kind.trade().range, |m| m.range) > 1000
    }

    /// Là, sa monture n'est pas gênée.
    pub(crate) fn at_ease(&self, water: Water, forest: bool) -> bool {
        match self.steed().map(|s| s.knack) {
            Some(Knack::Woods) => forest && water == Water::Land,
            Some(Knack::Mire) => !forest,
            Some(Knack::Lookout | Knack::Claws) => matches!(water, Water::Ford | Water::Bed),
            _ => false,
        }
    }

    /// Lancé, il frappe plus fort en arrivant.
    pub(crate) fn charges(&self) -> bool {
        self.run >= DASH && self.steed().is_some_and(|s| s.knack == Knack::Charge)
    }

    /// Un pas de course de plus, jusqu'à être lancé.
    pub(crate) fn dash(&mut self) {
        self.run = (self.run + 1).min(DASH);
    }
}

impl World {
    /// Ce que frappe cette personne.
    pub fn might(&self, u: &Unit) -> i32 {
        (u.damage() * (100 + self.spur(u)) + 50) / 100
    }

    /// Ce que ses coups enlèvent à un bâtiment.
    pub fn wreck(&self, u: &Unit) -> i32 {
        (u.raze() * (100 + self.spur(u)) + 50) / 100
    }

    /// Ce que son savoir, et une légende, ajoutent à ses coups.
    fn spur(&self, u: &Unit) -> i32 {
        self.gift(u.owner, u.kind.arm()) + self.war(u, Gift::Arms) + self.cheer(u) + u.famed(Fame::Hunt, AIM)
    }

    /// Ce qu'elle retire de chaque coup, en points.
    pub fn armor(&self, u: &Unit) -> i32 {
        u.kind.trade().armor + u.steed().map_or(0, |s| s.armor) + self.war(u, Gift::Armor)
    }

    /// Son allonge, comptée de bord à bord.
    pub fn reach(&self, u: &Unit) -> i32 {
        let far = u.machine().map_or(u.kind.trade().range, |m| m.range);
        if u.shoots() { self.more(u.owner, Gift::Reach, part(far, 100 + u.famed(Fame::Hunt, AIM))) } else { far }
    }

    /// Le chemin qu'elle fait en un pas, sur un sol qui ne la gêne pas.
    pub fn stride(&self, u: &Unit) -> i32 {
        let mount = if u.steed().is_some() { self.gift(u.owner, Gift::Mount) } else { 0 };
        (u.speed() * (100 + mount + self.war(u, Gift::March) + u.famed(Fame::Trail, STEP)) + 50) / 100
    }

    /// Ce don, pour qui se bat.
    pub(crate) fn war(&self, u: &Unit, gift: Gift) -> i32 {
        if u.kind.soldier() { self.gift(u.owner, gift) } else { 0 }
    }
}
