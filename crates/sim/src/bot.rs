//! L'adversaire que joue l'ordinateur. Il ne triche pas : il donne les mêmes ordres qu'une personne, avec le même
//! stock, et ne sait de l'île que ce qu'il en a vu. Il ne garde presque rien en mémoire : à chaque coup d'œil, il décide
//! d'après ce qu'il voit et ce que ses éclaireurs ont trouvé.

use serde::{Deserialize, Serialize};

use crate::ages::AGES;
use crate::grid::{HEX, STEP_X};
use crate::hire::Band;
use crate::land::LANE;
use crate::lore::{Gift, Lesson};
use crate::mapgen::{Fog, Level};
use crate::math::{HASH, around, hash_int, length};
use crate::season::{ERRAND, NEEDS};
use crate::sides::PARCEL;
use crate::tactics::{ARMY, Chief, answer, nearest, power, toward, troops};
use crate::temper::Temper;
use crate::terrain::Biome;
use crate::trade::{Post, Route};
use crate::twist::Twist;
use crate::wonder::MASONS;
use crate::works::{GOODS, Good, Kind, Make, Stock, stock};
use crate::world::{Building, Command, Target, Task, Unit, Walk, World};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Bot {
    pub player: u8,
    level: Level,
    /// Le nombre d'assauts déjà lancés : chacun est plus gros que le précédent.
    wave: usize,
    /// Le tour où il a donné le dernier.
    #[serde(default)]
    spell: u32,
    /// Le foyer que l'on est en train d'attaquer.
    raid: Option<u32>,
    /// Ceux qui sont partis l'attaquer, et combien ils étaient. Les renforts attendent l'assaut suivant : un par un, ils
    /// se feraient tuer un par un.
    squad: Vec<u32>,
    strong: usize,
    /// Quand il a envoyé son dernier éclaireur.
    #[serde(default)]
    scouted: Option<u32>,
    /// Qui mène l'armée, quand il sait se battre.
    #[serde(default)]
    chief: Chief,
    /// Il tient des marchés. Sans cela, on mesure ce que vaut le commerce.
    #[serde(default = "yes")]
    pub trades: bool,
    /// Il étudie, si son niveau le permet. Sans cela, on mesure ce que valent les découvertes.
    #[serde(default = "yes")]
    pub studies: bool,
    /// Il engage des mercenaires, s'il a de quoi.
    #[serde(default = "yes")]
    pub hires: bool,
    /// Il bâtit ses marchés au bord de la mer, s'il n'en est pas loin.
    #[serde(default = "yes")]
    pub docks: bool,
    /// Il barre une rivière, si un gué est à sa portée. Sans cela, on mesure ce que vaut un barrage.
    #[serde(default = "yes")]
    pub dams: bool,
    /// Il n'attaque jamais, et ne forme pas un soldat de plus. C'est ce que fait quelqu'un qui débute, et cela mesure ce
    /// que l'on tient face aux autres.
    #[serde(default)]
    pub meek: bool,
}

fn yes() -> bool {
    true
}

/// Ce que vaut chaque niveau.
struct Skill {
    /// Entre deux coups d'œil, en pas de simulation.
    every: u32,
    settlers: usize,
    army: usize,
    /// Combien partent au premier assaut, et de combien les suivants grossissent.
    wave: (usize, usize),
    /// Pas d'assaut avant ce pas de simulation.
    peace: u32,
    /// Ce que dure un tour. Les adversaires attaquent chacun le leur : à trois, ils ne viennent pas trois fois plus.
    rest: u32,
    /// Il retient ses coups : jamais plus fort que ceux qu'il attaque.
    gentle: bool,
    /// Combien de chantiers à la fois.
    sites: usize,
    /// Combien de découvertes il veut faire avant de quitter chaque époque, et combien de travaux à la forge.
    lessons: usize,
    works: usize,
    /// Combien d'éclaireurs cherchent les autres, au plus, et à partir de quand. Les premières minutes sont pour la viande.
    scouts: (usize, u32),
    /// Il compte les bras qu'il faut, va droit à la caserne, et mène son armée d'un bloc : voir `tactics.rs`.
    sharp: bool,
}

/// Ce qu'il bâtit, dans l'ordre : quoi, combien en tout, et à partir de combien d'habitants.
const WISHES: [(Make, usize, usize); 24] = [
    (Make::Store, 1, 8),
    (Make::Field, 1, 9),
    (Make::Camp, 1, 10),
    (Make::Field, 2, 12),
    (Make::Workshop, 1, 13),
    (Make::Tower, 1, 15),
    (Make::Smelter, 1, 16),
    (Make::Field, 3, 17),
    (Make::Barracks, 1, 18),
    (Make::Market, 1, 20),
    (Make::Store, 2, 20),
    (Make::Lore, 1, 20),
    (Make::Factory, 1, 20),
    (Make::Tower, 2, 24),
    (Make::Den, 1, 25),
    (Make::Field, 5, 26),
    (Make::Arsenal, 1, 28),
    (Make::Barracks, 2, 30),
    (Make::Smelter, 2, 32),
    (Make::Field, 7, 34),
    (Make::Camp, 2, 36),
    (Make::Market, 2, 37),
    (Make::Tower, 3, 38),
    (Make::Lore, 2, 40),
];

/// Celui qui sait jouer va droit à la caserne : un guerrier vaut plus de trois chasseurs.
const SHARP: [(Make, usize, usize); 32] = [
    (Make::Store, 1, 8),
    (Make::Field, 1, 9),
    (Make::Field, 2, 11),
    (Make::Workshop, 1, 11),
    (Make::Smelter, 1, 12),
    (Make::Barracks, 1, 14),
    (Make::Field, 3, 16),
    (Make::Field, 4, 20),
    (Make::Barracks, 2, 22),
    (Make::Market, 1, 23),
    (Make::Field, 5, 24),
    (Make::Lore, 1, 23),
    (Make::Factory, 1, 23),
    (Make::Smelter, 2, 25),
    (Make::Store, 2, 27),
    (Make::Workshop, 2, 28),
    (Make::Tower, 1, 29),
    (Make::Field, 7, 30),
    (Make::Barracks, 3, 32),
    (Make::Arsenal, 1, 33),
    (Make::Tower, 2, 33),
    (Make::Camp, 1, 34),
    (Make::Den, 1, 35),
    (Make::Field, 9, 36),
    (Make::Tower, 3, 38),
    (Make::Market, 2, 40),
    (Make::Lore, 2, 42),
    (Make::Camp, 2, 44),
    (Make::Barracks, 4, 46),
    (Make::Smelter, 3, 47),
    (Make::Arsenal, 2, 48),
    (Make::Camp, 3, 50),
];

/// Ce qu'il aime le mieux apprendre : de quoi manger et se battre, puis de quoi produire.
const LIKED: [Gift; 30] = [
    Gift::Field,
    Gift::Blade,
    Gift::Arms,
    Gift::Armor,
    Gift::Plate,
    Gift::Meal,
    Gift::Wood,
    Gift::Craft,
    Gift::Rock,
    Gift::Drill,
    Gift::Study,
    Gift::Load,
    Gift::Room,
    Gift::Walls,
    Gift::Build,
    Gift::March,
    Gift::Frost,
    Gift::Heal,
    Gift::Medic,
    Gift::Siege,
    Gift::Bow,
    Gift::Reach,
    Gift::Mount,
    Gift::Fire,
    Gift::Watch,
    Gift::Hunt,
    Gift::Trail,
    Gift::Caravan,
    Gift::Price,
    Gift::Sight,
];

/// Combien de bâtiments il met en travaux à la fois : le reste continue de tourner.
const RENEWED: usize = 2;

/// Un ennemi à cette distance d'un bâtiment fait sonner l'alarme.
const ALARM: i32 = 9 * HEX;
const REACH: i32 = 26 * HEX;
/// Plus près que cela d'un bâtiment des autres, on ne chasse pas : on finirait par se battre.
const THEIRS: i32 = 14 * HEX;
/// On ne rejoint pas un compagnon plus loin que cela du foyer.
const CLOSE: i32 = 12 * HEX;
/// Une récolte à cette distance de tout dépôt en mérite un, tant que l'on n'en a pas déjà trop.
const REMOTE: i32 = 11 * HEX;
/// Ce qui est à cette distance du foyer d'un allié est à lui : on n'y prend rien, et l'on n'y bâtit pas.
pub const CLAIM: i32 = 18 * HEX;
const STORES: usize = 6;
/// Jusqu'où il cherche la mer pour son marché, en pas de 700.
const HARBORS: i32 = 14;
/// Un barrage : à partir de combien de colons, jusqu'où du foyer, et tous les combien de pas il y songe. Et combien d'ennemis
/// dans le lit pour ouvrir ses vannes.
const SETTLED: usize = 20;
const RIVER: i32 = 12 * STEP_X;
const SURVEY: u32 = 200;
const CAUGHT: usize = 3;
/// Ce que sa manufacture fait en une minute, en fournées.
const BATCHES: i32 = 14;
/// Des colons à cette distance de plus fort qu'eux courent au foyer, s'ils en sont loin.
const RISK: i32 = 6 * HEX;
/// Ce que l'on garde pour l'hiver, là où il arrête les champs.
const LARDER: i32 = 500;
/// Jusqu'où l'on va piller une caravane, combien y vont, et une minute sur combien.
const AMBUSH: i32 = 24 * HEX;
const GANG: (usize, usize) = (3, 5);
/// Entre deux éclaireurs : celui que l'on a tué n'est pas remplacé aussitôt.
const AGAIN: u32 = 900;
/// Personne en vue après ce temps : un éclaireur de plus.
const SEEK: u32 = 2400;
/// De là, un éclaireur voit un foyer sans être à portée de ses traits.
const PEEK: i32 = 8000;
/// Assez d'ennemis au village pour appeler des mercenaires : deux guerriers. Et quand il songe à prolonger un contrat.
const DANGER: i32 = 140;
/// Il y pense trois minutes avant de pouvoir attaquer, s'il a au moins cela de chaque matière.
const SAVING: u32 = 3600;
const SPARE: i32 = 120;
const TRIAL: usize = 5;
/// Tous les combien il regarde si ses alliés manquent de quelque chose, et ce qu'il en a quand il partage.
const HELP: u32 = 600;
const AMPLE: i32 = 300;
const LATE: u32 = 200;
/// Le plus petit assaut.
const FEWEST: usize = 2;
const MOOD: u32 = 3;

impl Bot {
    pub fn new(player: u8, level: Level) -> Self {
        let chief = Chief::default();
        Self {
            player,
            level,
            wave: 0,
            spell: 0,
            raid: None,
            squad: Vec::new(),
            strong: 0,
            scouted: None,
            chief,
            trades: true,
            studies: true,
            hires: true,
            docks: true,
            dams: true,
            meek: false,
        }
    }

    fn skill(&self) -> Skill {
        match self.level {
            Level::Easy => Skill {
                every: 60,
                settlers: 12,
                army: 8,
                wave: (2, 1),
                peace: 15 * 1200,
                rest: 5 * 1200,
                gentle: true,
                sites: 1,
                lessons: 0,
                works: 0,
                scouts: (1, 4 * 1200),
                sharp: false,
            },
            Level::Normal => Skill {
                every: 30,
                settlers: 28,
                army: 26,
                wave: (5, 3),
                peace: 9 * 1200,
                rest: 3 * 1200,
                gentle: false,
                sites: 1,
                lessons: 2,
                works: 1,
                scouts: (2, 2400),
                sharp: false,
            },
            // Le sien, c'est `tactics.rs` qui le mène.
            Level::Hard => Skill {
                every: 14,
                settlers: 40,
                army: 70,
                wave: (10, 6),
                peace: 6600,
                rest: 1200,
                gentle: false,
                sites: 2,
                lessons: 3,
                works: 2,
                scouts: (3, 2400),
                sharp: true,
            },
        }
    }

    pub(crate) fn think(&mut self, w: &World) -> Vec<Command> {
        let skill = self.skill();
        let beat = w.tick + u32::from(self.player) * 7;
        if !beat.is_multiple_of(skill.every) || w.out[self.player as usize] {
            return vec![];
        }
        let mut turn = Turn::new(self.player, w, skill.sharp, self.trades);
        if turn.hearth.is_none() {
            return vec![];
        }
        (turn.lessons, turn.works) = if self.studies { (skill.lessons, skill.works) } else { (0, 0) };
        (turn.humble, turn.docks, turn.dams) =
            (skill.gentle, self.docks, self.dams && !skill.gentle && w.tick % SURVEY < skill.every);
        turn.study();
        // Tant que personne n'attaque, une époque vaut mieux que quelques guerriers de plus.
        let calm = turn.calm();
        if skill.sharp {
            if calm {
                turn.ascend();
            }
            // L'armée passe avant tout le reste.
            turn.arm(&skill);
            turn.limit();
        }
        turn.grow(&skill);
        if !(skill.sharp && calm) {
            turn.ascend();
        }
        turn.build(&skill);
        turn.mend();
        if skill.sharp {
            turn.sluice();
        }
        turn.flee();
        turn.employ();
        let prey = self.raid.or(self.chief.aim()).and_then(|id| w.building(id));
        turn.saves = self.hires && !skill.gentle && w.tick + SAVING > skill.peace;
        turn.trade(prey.map(|b| b.owner));
        if self.hires && !skill.gentle {
            // Celui qui ne sait pas tout n'en envoie pas à ses premiers assauts : ils sont là pour être tenus.
            let ready = skill.sharp || self.wave > TRIAL;
            turn.hire(prey.filter(|_| ready).map(|b| (b.x, b.z)));
        }
        turn.aid(skill.every);
        if self.raid.is_none() {
            turn.hunt();
        }
        if !skill.sharp && !self.meek {
            turn.arm(&skill);
        }
        let mut orders = turn.orders;
        if skill.sharp {
            orders.extend(self.chief.lead(w, self.player, skill.peace));
        } else {
            orders.extend(self.command_army(w, &skill));
        }
        orders.extend(self.explore(w, &skill));
        orders
    }

    /// Des éclaireurs partent chercher les autres, et un comptoir où commercer. Puis ils rentrent : la viande n'attend
    /// pas. Qui les abat gagne du temps.
    fn explore(&mut self, w: &World, skill: &Skill) -> Option<Command> {
        let (me, (most, from)) = (self.player, skill.scouts);
        if w.rules.fog == Fog::Clear || w.tick < from {
            return None;
        }
        let home = w.buildings.iter().find(|b| b.owner == me && b.make == Make::Hearth)?;
        let found = |p: u8| w.rumored(me).any(|b| b.owner == p && b.make == Make::Hearth);
        let hidden = (0..w.out.len() as u8).find(|&p| !w.allied(p, me) && !w.out[usize::from(p)] && !found(p));
        let trades = w.posts.is_empty() || w.posts.iter().any(|p| w.explored(me, p.x, p.z));
        let wanted = if hidden.is_some() { most.min(1 + ((w.tick - from) / SEEK) as usize) } else { usize::from(!trades) };
        let away = |u: &&Unit| u.owner == me && matches!(u.task, Task::Scout(_));
        let out: Vec<u32> = w.units.iter().filter(away).map(|u| u.id).collect();
        if out.len() > wanted {
            let units = out[wanted..].to_vec();
            return Some(Command::Move { units, x: home.x, z: home.z, how: Walk::Go, after: false });
        }
        if self.scouted.is_some_and(|at| w.tick < at + AGAIN) {
            return None;
        }
        // Un chasseur court plus vite qu'un guerrier, et voit plus loin.
        let spare = |u: &Unit| u.owner == me && u.armed() && u.hire.is_none() && u.foe.is_none() && !self.squad.contains(&u.id);
        let ready = w.units.iter().enumerate().filter(|(_, u)| spare(u) && !matches!(u.task, Task::Scout(_)));
        let mut ready: Vec<_> = ready.map(|(k, u)| (u.kind != Kind::Hunter, u.hp < u.full(), u.id, k)).collect();
        ready.sort_unstable();
        ready.truncate(wanted - out.len());
        let &(.., k) = ready.first()?;
        self.scouted = Some(w.tick);
        let units: Vec<u32> = ready.iter().map(|r| r.2).collect();
        if w.unknown(k).is_some() {
            return Some(Command::Scout { units, after: false });
        }
        // Rien d'inconnu : il ne reste qu'à aller voir qui s'est installé là où l'on peut vivre.
        let there = w.land.grid().center(*w.map.starts.get(usize::from(hidden?))?);
        let (x, z) = toward(there, (home.x, home.z), PEEK);
        Some(Command::Move { units, x, z, how: Walk::Go, after: false })
    }

    /// Le foyer qu'il attaque et ceux qui y vont, s'il faut en prévenir : seul celui qui retient ses coups s'annonce.
    pub fn heralded(&self) -> Option<(u32, &[u32])> {
        self.raid.filter(|_| self.skill().gentle).map(|id| (id, &self.squad[..]))
    }

    /// Le tour qui court, si c'est le sien et qu'il n'a pas encore attaqué.
    fn due(&self, w: &World, skill: &Skill) -> Option<u32> {
        let spell = w.tick.checked_sub(skill.peace)? / skill.rest + 1;
        let rivals = (w.out.len() as u32 - 1).max(1);
        let mine = (spell - 1) % rivals == (u32::from(self.player.max(1)) - 1) % rivals;
        (mine && spell > self.spell).then_some(spell)
    }

    /// Ceux qui partent à l'assaut de ce village, les moins forts d'abord. Personne, s'ils ne sont pas assez.
    fn muster<'a>(&self, w: &World, skill: &Skill, army: &[&'a Unit], target: &Building) -> Option<Vec<&'a Unit>> {
        let wanted = (skill.wave.0 + skill.wave.1 * self.wave).min(skill.army * 4 / 5);
        if self.meek || army.len() < wanted {
            return None;
        }
        let might = |u: &Unit| i64::from(w.might(u)) * i64::from(u.hp);
        let mut band = army.to_vec();
        band.sort_by_key(|u| (might(u), u.id));
        band.truncate(wanted);
        if skill.gentle {
            // Lui seul sait combien ils sont sans les avoir vus : c'est pour en envoyer moins.
            let theirs: i64 = w.units.iter().filter(|u| u.owner == target.owner && u.armed()).map(might).sum();
            let mut ours = 0;
            let few = band.iter().take_while(|u| {
                ours += might(u);
                ours * 4 <= theirs * 3
            });
            let few = few.count().max(FEWEST);
            band.truncate(few);
        }
        Some(band)
    }

    /// Défendre d'abord ; sinon attaquer quand on est assez nombreux, et que son tour est venu.
    fn command_army(&mut self, w: &World, skill: &Skill) -> Option<Command> {
        let me = self.player;
        let army: Vec<&Unit> = troops(w, me).collect();
        let free = |u: &&&Unit| matches!(u.task, Task::Idle | Task::Go(_));
        let march = |units: Vec<u32>, x: i32, z: i32| {
            (!units.is_empty()).then_some(Command::Move { units, x, z, how: Walk::March, after: false })
        };
        let mine: Vec<&Building> = w.buildings.iter().filter(|b| b.owner == me).collect();
        // Un colon qui coupe du bois à côté ne menace personne.
        let foes = w.units.iter().filter(|u| !w.allied(u.owner, me) && u.armed() && w.sees(me, u.x, u.z));
        let threat = foes.filter_map(|u| {
            let near = mine.iter().map(|b| length(b.x - u.x, b.z - u.z)).min()?;
            (near < ALARM).then_some((near, u.id, u.x, u.z))
        });
        if let Some((.., x, z)) = threat.min() {
            let spare = |u: &&&Unit| u.task == Task::Idle && u.foe.is_none() || matches!(u.task, Task::Hunt(_));
            let ready = army.iter().filter(spare);
            let near: Vec<u32> = ready.filter(|u| length(u.x - x, u.z - z) < REACH * 2).map(|u| u.id).collect();
            if !near.is_empty() {
                return march(near, x, z);
            }
        }
        if let Some((x, z)) = w.trampled(me).filter(|_| !skill.gentle) {
            let free: Vec<u32> = army.iter().filter(|u| u.idle() || matches!(u.task, Task::Hunt(_))).map(|u| u.id).collect();
            if !free.is_empty() {
                return march(free, x, z);
            }
        }
        let spare = army.iter().copied().filter(|u| u.task == Task::Idle && u.foe.is_none() || matches!(u.task, Task::Hunt(_)));
        if let Some(help) = answer(w, me, spare) {
            return Some(help);
        }
        let home = mine.iter().find(|b| b.make == Make::Hearth)?;
        // Une Merveille s'éveille ailleurs : tout le reste attendra. Sauf en facile, où l'on ne s'y met pas à trois.
        let omen = w.omen(me).filter(|_| !skill.gentle);
        let hearth = self.raid.and_then(|id| w.building(id)).filter(|b| omen.is_none_or(|o| o.id == b.id));
        let Some(hearth) = hearth else {
            self.raid = None;
            // Tant que ses éclaireurs n'ont trouvé personne, il n'a personne à attaquer.
            let target = omen.or_else(|| nearest(w, me, (home.x, home.z)));
            let ready = target.and_then(|target| match omen {
                // Toute l'armée, sans attendre son tour.
                Some(_) => (army.len() >= GANG.0 && !self.meek).then(|| (target, self.spell, army.clone())),
                None => self.due(w, skill).and_then(|spell| Some((target, spell, self.muster(w, skill, &army, target)?))),
            });
            let Some((target, spell, band)) = ready else {
                let gang = if skill.gentle { None } else { self.ambush(w, &army, home) };
                // Ceux qui sont allés aider un allié y restent tant qu'il en a besoin.
                return gang.or_else(|| if w.plea(me).is_some() { None } else { stray(w, &army, &mine, home) });
            };
            self.raid = Some(target.id);
            (self.spell, self.wave) = (spell, self.wave + 1);
            self.squad = band.iter().map(|u| u.id).collect();
            self.strong = band.len();
            return march(self.squad.clone(), target.x, target.z);
        };
        // L'assaut a échoué : les survivants rentrent. Des mercenaires, eux, le rejoignent en route.
        let army: Vec<&Unit> = army.into_iter().filter(|u| u.hire.is_some() || self.squad.contains(&u.id)).collect();
        if army.len() * 3 < self.strong {
            self.raid = None;
            let units = army.iter().map(|u| u.id).collect();
            return Some(Command::Move { units, x: home.x, z: home.z, how: Walk::Go, after: false });
        }
        let away = |u: &&&Unit| length(u.x - hearth.x, u.z - hearth.z) > 5 * HEX;
        let idle: Vec<u32> = army.iter().filter(free).filter(away).map(|u| u.id).collect();
        // Ceux qui sont arrivés s'en prennent au foyer.
        let there = |u: &&&Unit| u.task == Task::Idle && u.foe.is_none() && !away(u);
        let there: Vec<u32> = army.iter().filter(there).map(|u| u.id).collect();
        if there.is_empty() {
            return march(idle, hearth.x, hearth.z);
        }
        Some(Command::Use { units: there, on: Target::Building(hearth.id), after: false })
    }

    /// De temps en temps, quelques soldats sans emploi vont piller la caravane d'un autre qui passe à portée de vue.
    fn ambush(&self, w: &World, army: &[&Unit], home: &Building) -> Option<Command> {
        let mood = hash_int(hash_int(HASH, (w.tick / 1200) as i32), i32::from(self.player));
        if !self.trades || !mood.is_multiple_of(MOOD) || army.iter().any(|u| matches!(u.task, Task::Attack(_))) {
            return None;
        }
        let near = |u: &Unit| length(u.x - home.x, u.z - home.z);
        let prey = w.units.iter().filter(|u| {
            let theirs = !w.allied(u.owner, self.player) && u.kind == Kind::Caravan && u.hp > 0;
            theirs && near(u) < AMBUSH && w.sees(self.player, u.x, u.z) && !w.pact(self.player, u.owner)
        });
        let prey = prey.min_by_key(|u| (near(u), u.id))?;
        let mut gang: Vec<&&Unit> = army.iter().filter(|u| u.idle()).collect();
        gang.sort_by_key(|u| (length(u.x - prey.x, u.z - prey.z), u.id));
        let units: Vec<u32> = gang.iter().take(GANG.1).map(|u| u.id).collect();
        (units.len() >= GANG.0).then_some(Command::Use { units, on: Target::Unit(prey.id), after: false })
    }
}

/// Ceux qui se sont éloignés sans y avoir rien à faire rentrent. Et ceux qu'une bête a menés chez le voisin : tant que
/// l'on ne l'attaque pas, on n'a rien à y faire.
fn stray(w: &World, army: &[&Unit], mine: &[&Building], home: &Building) -> Option<Command> {
    let far = |u: &Unit, away: i32| mine.iter().all(|b| length(b.x - u.x, b.z - u.z) > away);
    let lost = |u: &Unit| !matches!(u.task, Task::Go(_) | Task::Attack(_)) && far(u, ALARM) && abroad(w, home.owner, (u.x, u.z));
    let units: Vec<u32> = army.iter().filter(|u| u.idle() && far(u, 2 * ALARM) || lost(u)).map(|u| u.id).collect();
    (!units.is_empty()).then_some(Command::Move { units, x: home.x, z: home.z, how: Walk::Go, after: false })
}

/// Là, on est chez quelqu'un d'autre, pour ce que l'on en sait.
fn abroad(w: &World, me: u8, (x, z): (i32, i32)) -> bool {
    w.rumored(me).any(|b| length(b.x - x, b.z - z) < THEIRS)
}

/// Un coup d'œil sur la partie, et les ordres qui en sortent.
struct Turn<'a> {
    me: u8,
    w: &'a World,
    sharp: bool,
    /// Ce que l'on peut dépenser, une fois mis de côté de quoi vivre.
    stock: Stock,
    keep: Stock,
    settlers: Vec<&'a Unit>,
    buildings: Vec<&'a Building>,
    hearth: Option<&'a Building>,
    /// Les soldats adverses que l'on voit. Seul celui qui sait jouer y prend garde.
    foes: Vec<&'a Unit>,
    orders: Vec<Command>,
    trades: bool,
    lessons: usize,
    works: usize,
    /// Il ne bâtira ni enclos, ni arsenal, ni Merveille.
    humble: bool,
    /// Il met des pièces de côté pour des mercenaires, tant qu'il ne manque de rien.
    saves: bool,
    docks: bool,
    dams: bool,
}

impl<'a> Turn<'a> {
    fn new(me: u8, w: &'a World, sharp: bool, trades: bool) -> Self {
        let buildings: Vec<&Building> = w.buildings.iter().filter(|b| b.owner == me).collect();
        let keep = w.larder(me);
        let stock = std::array::from_fn(|g| w.stock[me as usize][g] - keep[g]);
        let foe = |u: &&Unit| sharp && !w.allied(u.owner, me) && u.armed() && w.sees(me, u.x, u.z);
        Self {
            me,
            w,
            sharp,
            foes: w.units.iter().filter(foe).collect(),
            stock,
            keep,
            settlers: w.units.iter().filter(|u| u.owner == me && u.kind == Kind::Settler).collect(),
            hearth: buildings.iter().copied().find(|b| b.make == Make::Hearth),
            buildings,
            orders: Vec::new(),
            trades,
            lessons: 0,
            works: 0,
            humble: false,
            saves: false,
            docks: false,
            dams: false,
        }
    }

    /// Aucun soldat ennemi en vue du village.
    fn calm(&self) -> bool {
        let near = |u: &Unit| self.buildings.iter().any(|b| length(u.x - b.x, u.z - b.z) < ALARM);
        !self.foes.iter().any(|u| near(u))
    }

    fn age(&self) -> u8 {
        self.hearth.map_or(0, |b| b.age)
    }

    /// Ce que demande la prochaine époque ; à la dernière, sa Merveille. Rien une fois qu'il l'a.
    fn passage(&self) -> Stock {
        match self.hearth {
            Some(b) if usize::from(b.age) + 1 < AGES => b.ascent(b.age + 1),
            Some(b) if !self.humble && self.w.wonder(self.me).is_none() => Make::Wonder.price(b.ground, b.age),
            _ => [0; GOODS],
        }
    }

    /// Changer d'époque dès que l'on sait assez de choses, puis transformer le village, quelques bâtiments à la fois.
    fn ascend(&mut self) {
        let Some(hearth) = self.hearth else { return };
        if self.buildings.iter().filter(|b| b.rise.is_some()).count() >= RENEWED || self.w.weary(self.me) {
            return;
        }
        let (have, need) = self.w.peers(self.me);
        // Sans manufacture, mettre de côté pour la suite empêcherait d'en bâtir une.
        let plant = self.age() < Make::Factory.since() || self.count(Make::Factory) > 0;
        if self.w.next_age(hearth).is_some() && have >= need && plant {
            let cost = self.passage();
            // Une fois que l'on en sait assez, le reste se met de côté.
            if self.have(Good::Lore) >= cost[Good::Lore as usize] {
                if self.spend(&cost) {
                    self.orders.push(Command::Rise { building: hearth.id });
                } else {
                    self.stock.iter_mut().zip(&cost).for_each(|(have, need)| *have = (*have - need).max(0));
                }
                return;
            }
        }
        // Il reste de quoi vivre et s'armer.
        let spare =
            |b: &&Building| b.ascent(self.age()).iter().zip(&self.stock).all(|(need, have)| *need == 0 || need * 3 / 2 <= *have);
        if let Some(b) = self.w.stale(self.me).into_iter().find(spare) {
            self.spend(&b.ascent(self.age()));
            self.orders.push(Command::Rise { building: b.id });
            return;
        }
        // La Merveille : une fois le plus rare en main, le reste se met de côté.
        let open = !self.humble && Make::Wonder.since() <= self.age() && self.w.wonder(self.me).is_none();
        let ready = open && self.buildings.iter().any(|b| b.make == Make::Factory && b.done());
        let cost = self.passage();
        if ready && [Good::Uranium, Good::Prism].iter().all(|&g| self.have(g) >= cost[g as usize]) {
            self.raise(Make::Wonder);
        }
    }

    fn have(&self, good: Good) -> i32 {
        self.stock[good as usize]
    }

    /// Combien il veut en apprendre dans cette maison à chaque époque.
    fn thirst(&self, house: Make) -> usize {
        if house == Make::Smelter { self.works } else { self.lessons }
    }

    /// Ce qu'il apprendrait ensuite dans cette maison.
    fn lesson(&self, house: Make) -> Option<Lesson> {
        let (mind, home) = (self.w.mind(self.me), self.w.map.home(usize::from(self.me)));
        let open = |l: &Lesson| l.age() <= self.age() && !mind.knows(*l) && self.w.studied(self.me, *l).is_none();
        let rank = |l: &Lesson| (LIKED.iter().position(|g| *g == l.find(home).gift.0), *l);
        Lesson::all().filter(|l| self.thirst(house) > 0 && l.house() == house && open(l)).min_by_key(rank)
    }

    /// Ce que cela lui coûterait. Rien tant qu'il n'a pas où étudier.
    fn tuition(&self, house: Make) -> Stock {
        let lesson = self.lesson(house).filter(|_| self.count(house) > 0);
        lesson.map_or([0; GOODS], |l| l.price(self.w.map.home(usize::from(self.me))))
    }

    /// Le prochain prix à payer dans toutes ses maisons.
    fn learning(&self) -> Stock {
        let (lore, forge) = (self.tuition(Make::Lore), self.tuition(Make::Smelter));
        std::array::from_fn(|g| lore[g] + forge[g])
    }

    /// Quelques découvertes à chaque époque, puis les autres avec ce que la prochaine époque ne demande pas. Et la
    /// tradition que son peuple mérite le plus.
    fn study(&mut self) {
        let mind = self.w.mind(self.me);
        if let Some((creed, _)) = mind.offer.first() {
            self.orders.push(Command::Follow { creed: *creed });
        }
        for house in [Make::Lore, Make::Smelter] {
            let free = self.buildings.iter().find(|b| b.make == house && self.w.studious(b)).map(|b| b.id);
            let (Some(building), Some(lesson)) = (free, self.lesson(house)) else { continue };
            let known = Lesson::all().filter(|l| l.house() == house && mind.knows(*l)).count();
            let early = known < self.thirst(house) * (usize::from(self.age()) + 1);
            let aside = if early { [0; GOODS] } else { self.passage() };
            let cost = self.tuition(house);
            if (0..GOODS).all(|g| cost[g] == 0 || self.stock[g] >= cost[g] + aside[g]) {
                self.spend(&cost);
                self.orders.push(Command::Study { building, lesson });
            }
        }
    }

    /// Met ce prix de côté ; `false` si l'on n'a pas de quoi.
    fn spend(&mut self, cost: &Stock) -> bool {
        let enough = self.stock.iter().zip(cost).all(|(have, need)| have >= need);
        // Même sans avoir de quoi, on garde ce que l'on a pour cet achat.
        for (have, need) in self.stock.iter_mut().zip(cost) {
            *have -= need;
        }
        enough
    }

    fn count(&self, make: Make) -> usize {
        self.buildings.iter().filter(|b| b.make == make).count()
    }

    fn queued(&self) -> usize {
        self.buildings.iter().filter(|b| b.make != Make::Market).map(|b| b.queue.len()).sum()
    }

    /// Des bras, tant que l'on peut les loger.
    fn grow(&mut self, skill: &Skill) {
        let Some(hearth) = self.hearth else { return };
        let (here, _, room) = self.w.people(self.me);
        // Une petite île se partage aussi avec les soldats.
        let most = skill.settlers.min(usize::from(self.w.rules.pop) * 3 / 5);
        let wanted = self.settlers.len() + hearth.queue.len() < most && here + self.queued() < room;
        let cost = Kind::Settler.trade().cost;
        if wanted && hearth.queue.len() < 2 && self.have(Good::Food) >= cost[0] {
            self.spend(&cost);
            self.orders.push(Command::Train { building: hearth.id, kind: Kind::Settler });
        }
    }

    fn build(&mut self, skill: &Skill) {
        let (here, _, room) = self.w.people(self.me);
        let sites: Vec<&Building> = self.buildings.iter().copied().filter(|b| !b.done()).collect();
        let alone = sites.iter().find(|b| !self.settlers.iter().any(|u| u.task == Task::Build(b.id)));
        // Un chantier dont les bâtisseurs sont morts.
        if let Some(site) = alone {
            let units = self.hands(site.x, site.z, if site.make == Make::Wonder { MASONS } else { 2 });
            self.orders.push(Command::Use { units, on: Target::Building(site.id), after: false });
        }
        if sites.iter().filter(|b| b.make != Make::Wonder).count() >= skill.sites {
            return;
        }
        let cap = usize::from(self.w.rules.pop);
        let homes = sites.iter().any(|b| b.make == Make::Hut);
        // Sans la matière de l'époque, il ne bâtirait plus rien d'autre.
        let plant = self.missing().find(|(make, ..)| *make == Make::Factory && self.count(*make) == 0);
        if plant.is_none() && !homes && room < cap && here + self.queued() + 3 + room / 12 >= room {
            self.raise(Make::Hut);
            return;
        }
        // La récolte s'est éloignée : un dépôt la rejoint, sinon tout le temps passe en trajets.
        if plant.is_none() && self.count(Make::Store) < STORES && self.remote().is_some() && self.place(Make::Store).is_some() {
            self.raise(Make::Store);
            return;
        }
        if plant.is_none() && self.detour() {
            return;
        }
        // Quand la réserve déborde, on voit plus grand.
        let rich = [Good::Food, Good::Wood, Good::Stone].iter().all(|&g| self.have(g) > 250);
        let size = self.settlers.len() + if rich { 12 } else { 0 };
        // Beaucoup trop d'une chose et pas des autres : même un petit village a de quoi remplir une caravane.
        let heavy = [Good::Food, Good::Wood, Good::Stone, Good::Ore].iter().any(|&g| self.have(g) > 500);
        let ready = |make: Make, from: usize| size >= from || heavy && make == Make::Market && self.count(make) == 0;
        let wish = plant.or_else(|| self.missing().find(|(make, _, from)| ready(*make, *from)));
        if let Some((make, ..)) = wish {
            let need = make.plan().needs;
            // Ce qu'il faut avoir d'abord, si on l'a perdu.
            let first = need.filter(|n| !self.buildings.iter().any(|b| b.make == *n && b.done()));
            match first {
                Some(n) if self.count(n) > 0 => {}
                Some(n) => self.raise(n),
                None => self.raise(*make),
            }
        }
    }

    /// Une fois à l'aise, un barrage, sur le gué connu qui servira le plus ses champs et ses ateliers.
    fn detour(&mut self) -> bool {
        let Some(hearth) = self.hearth else { return false };
        let ready = self.dams && self.age() >= Make::Dam.since() && self.settlers.len() >= SETTLED;
        if !ready || self.count(Make::Dam) > 0 {
            return false;
        }
        let price = Make::Dam.price(hearth.ground, self.age());
        if self.stock.iter().zip(&price).any(|(have, need)| *need > 0 && *have < need * 3 / 2) {
            return false;
        }
        let far = |(x, z): (i32, i32)| length(x - hearth.x, z - hearth.z);
        let fords = self.w.fords().filter(|at| far(*at) < RIVER && self.w.fits(self.me, Make::Dam, at.0, at.1).is_ok());
        let fords = fords.filter(|(x, z)| !self.risky(*x, *z)).map(|at| (-self.w.worth(self.me, at.0, at.1), far(at), at));
        let Some((.., (x, z))) = fords.filter(|(worth, ..)| *worth < 0).min() else { return false };
        self.spend(&price);
        let units = self.hands(x, z, masons(Make::Dam));
        self.orders.push(Command::Build { units, make: Make::Dam, x, z, turn: 0, after: false });
        true
    }

    /// Ce qu'il reste à bâtir de sa liste, dans l'ordre.
    fn missing(&self) -> impl Iterator<Item = &'static (Make, usize, usize)> {
        // Là où l'hiver arrête les champs, il en faut plus aux beaux jours.
        let short = self.hearth.is_some_and(|b| b.ground.freezes()) && self.w.year().cold();
        let most = move |make: Make, n: usize| match make {
            Make::Field if short => n + n / 2,
            Make::Market if !self.trades => 0,
            Make::Den | Make::Arsenal if self.humble => 0,
            _ => n,
        };
        let list: &'static [_] = if self.sharp { &SHARP } else { &WISHES };
        list.iter().filter(move |(make, n, _)| make.since() <= self.age() && self.count(*make) < most(*make, *n))
    }

    /// Les murs abîmés, une fois l'ennemi reparti.
    fn mend(&mut self) {
        let manned = |b: &Building| self.settlers.iter().any(|u| u.task == Task::Mend(b.id));
        let calm = |b: &Building| {
            let foes = self.w.units.iter().filter(|u| !self.w.allied(u.owner, self.me) && self.w.sees(self.me, u.x, u.z));
            foes.map(|u| length(u.x - b.x, u.z - b.z)).all(|far| far > ALARM)
        };
        let worst = self.buildings.iter().filter(|b| b.hurt()).min_by_key(|b| (b.hp * 100 / b.full(), b.id));
        let afford = |b: &Building| b.repairs(b.full()).iter().zip(&self.stock).all(|(need, have)| need <= have);
        if let Some(b) = worst.filter(|b| !manned(b) && calm(b) && afford(b)) {
            let units = self.hands(b.x, b.z, 2);
            self.orders.push(Command::Use { units, on: Target::Building(b.id), after: false });
        }
    }

    /// La mer monte, ou le volcan gronde : on ne reste pas dessous. Les caravanes, elles, tentent leur chance.
    fn flee(&mut self) {
        let Some(hearth) = self.hearth else { return };
        let peril = self.w.perils();
        let caught = self.w.units.iter().filter(|u| u.owner == self.me && u.kind != Kind::Caravan && peril(u.x, u.z));
        let units: Vec<u32> = caught.map(|u| u.id).collect();
        if !units.is_empty() {
            self.orders.push(Command::Move { units, x: hearth.x, z: hearth.z, how: Walk::Go, after: false });
        }
    }

    fn raise(&mut self, make: Make) {
        // Le prix d'ici ; ailleurs, il change un peu.
        let home = self.hearth.map_or(Biome::Meadow, |b| b.ground);
        if !self.spend(&make.price(home, self.age())) {
            return;
        }
        if let Some((x, z, turn)) = self.place(make) {
            let units = self.hands(x, z, masons(make));
            self.orders.push(Command::Build { units, make, x, z, turn, after: false });
        }
    }

    /// Les plus proches d'un chantier, en laissant les ateliers tourner.
    fn hands(&self, x: i32, z: i32, n: usize) -> Vec<u32> {
        let busy = |u: &Unit| matches!(u.task, Task::Work(_) | Task::Build(_) | Task::Mend(_));
        let mut near: Vec<_> = self.settlers.iter().map(|u| (busy(u), length(u.x - x, u.z - z), u.id)).collect();
        near.sort_unstable();
        near.into_iter().take(n).map(|(.., id)| id).collect()
    }

    /// Un endroit où bâtir, en tournant autour d'un point.
    fn place(&self, make: Make) -> Option<(i32, i32, u8)> {
        let hearth = self.hearth?;
        let luck = hash_int(hash_int(HASH, self.w.tick as i32), i32::from(self.me));
        let (cx, cz, from) = match make {
            Make::Store => {
                let usual = if self.count(Make::Store) == 0 { Good::Wood } else { Good::Stone };
                let good = self.remote().unwrap_or(usual);
                let (x, z) = self.node(good, (hearth.x, hearth.z), 6 * STEP_X)?;
                (x, z, 1500)
            }
            Make::Tower => {
                // Du côté d'où l'on viendra ; à défaut de le savoir, vers le milieu de l'île.
                let foe = nearest(self.w, self.me, (hearth.x, hearth.z)).map(|b| (b.x, b.z));
                let (x, z) = toward((hearth.x, hearth.z), foe.unwrap_or(self.w.middle()), 7000);
                (x, z, 0)
            }
            _ => (hearth.x, hearth.z, 3300),
        };
        let ring = |(cx, cz): (i32, i32), far: i32| (0..24).map(move |k| around(cx, cz, luck as i32 % 24 + k * 7, far));
        // Rien au pied d'un volcan qui se réveille, ni là où sa lave va passer.
        let fire = self.w.temper() == Temper::Fire;
        // Et pas de champ sur une terre salie, ni là où elle va l'être.
        let smoke = |x: i32, z: i32| make == Make::Field && self.w.smoky(self.me, x, z);
        let fits = |&(x, z): &(i32, i32)| {
            !(fire && (self.w.map.foothill(x, z) || self.w.engulfs(make, x, z)))
                && !smoke(x, z)
                && self.w.fits(self.me, make, x, z).is_ok()
        };
        // Là où l'on gèle, un champ se pose d'abord sur un sol qui nourrit toute l'année, s'il y en a près d'un dépôt.
        let picky = make == Make::Field && hearth.ground.freezes() && self.w.year().cold();
        let depots = self.buildings.iter().filter(|b| picky && b.make.depot());
        let hardy = depots.flat_map(|b| (0..7).flat_map(|k| ring((b.x, b.z), 2000 + k * 700)));
        let hardy = hardy.filter(|(x, z)| !self.w.land.ground(*x, *z).freezes()).find(fits);
        // Au bord de la mer, un marché est un port : cela vaut un peu de chemin, mais pas de s'éloigner du village.
        let harbor = |&(x, z): &(i32, i32)| self.w.explored(self.me, x, z) && self.w.lane(x, z).is_some() && !self.risky(x, z);
        let quays =
            (0..HARBORS).filter(|_| self.docks && make == Make::Market).flat_map(|k| ring((hearth.x, hearth.z), 3300 + k * 700));
        let hardy = hardy.or_else(|| quays.filter(harbor).find(fits));
        let usual = || (0..14).flat_map(|k| ring((cx, cz), from + k * 700)).find(fits);
        let (x, z) = hardy.or_else(|| self.beside(make).find(fits)).or_else(usual)?;
        // Face au foyer, à peu près.
        let face = (0..24).min_by_key(|&a| {
            let (px, pz) = around(x, z, a, HEX);
            (length(hearth.x - px, hearth.z - pz), a)
        });
        let turn = face.unwrap_or(0) * 256 / 24 + (luck >> 8) as i32 % 21 - 10;
        Some((x, z, turn.rem_euclid(256) as u8))
    }

    /// À côté de son compagnon, s'il en a un près du foyer. Un champ, un dépôt ou une tour ont une meilleure raison
    /// d'être là où ils sont : c'est à l'autre de les rejoindre.
    fn beside(&self, make: Make) -> impl Iterator<Item = (i32, i32)> {
        let seeks = !matches!(make, Make::Field | Make::Store | Make::Tower);
        let home = self.hearth.map_or((0, 0), |b| (b.x, b.z));
        let far = |b: &Building| length(b.x - home.0, b.z - home.1);
        let mut mates: Vec<&Building> = self.w.mates(self.me, make).filter(|b| seeks && far(b) < CLOSE).collect();
        mates.sort_by_key(|b| (far(b), b.id));
        mates.into_iter().take(3).flat_map(move |b| {
            let near = make.plan().radius + b.make.plan().radius + LANE + 60;
            (0..3).flat_map(move |k| (0..24).map(move |a| around(b.x, b.z, a * 7, near + k * 400)))
        })
    }

    /// De ce qu'il connaît de l'île, le milieu de la case la plus proche où l'on trouve ceci, hors de portée des dépôts existants.
    fn node(&self, good: Good, (x, z): (i32, i32), beyond: i32) -> Option<(i32, i32)> {
        let grid = self.w.land.grid();
        let depots: Vec<&&Building> = self.buildings.iter().filter(|b| b.make.depot()).collect();
        let scalding = self.w.scalding();
        let cells = (0..grid.len()).filter(|&c| self.w.land.good(c) == Some(good) && !self.w.awash(c));
        let cells = cells.map(|c| (grid.center(c), c)).filter(|((x, z), _)| !scalding(*x, *z));
        let friends = |b: &&Building| b.make == Make::Hearth && b.owner != self.me && self.w.allied(b.owner, self.me);
        let friends: Vec<&Building> = self.w.buildings.iter().filter(friends).collect();
        let theirs = |x: i32, z: i32| friends.iter().any(|b| length(b.x - x, b.z - z) < CLAIM);
        let cells = cells.filter(|((x, z), _)| self.w.explored(self.me, *x, *z) && !theirs(*x, *z) && !self.risky(*x, *z));
        let far = cells.filter(|((cx, cz), _)| depots.iter().all(|d| length(d.x - cx, d.z - cz) > beyond));
        far.min_by_key(|((cx, cz), c)| (length(cx - x, cz - z), *c)).map(|(center, _)| center)
    }

    /// Ce que brûle ou raffine sa manufacture, le charbon, le pétrole ou le cristal de son époque ; et ce qui éveille sa
    /// Merveille, tant qu'il n'en a pas assez.
    fn fuels(&self) -> impl Iterator<Item = Good> {
        let enough = self.have(Good::Uranium) >= self.passage()[Good::Uranium as usize];
        let raw = move |g: &Good| g.age() > 0 && !g.crafted() && !(enough && *g == Good::Uranium);
        Good::ALL.into_iter().filter(raw).filter(|g| self.w.useful(self.me, *g))
    }

    /// Ce que l'on ne trouve plus qu'à bonne distance de tous ses dépôts.
    fn remote(&self) -> Option<Good> {
        let hearth = self.hearth?;
        let near = |g: Good| self.node(g, (hearth.x, hearth.z), 0);
        let far = |(x, z): (i32, i32)| {
            let depots = self.buildings.iter().filter(|b| b.make.depot());
            depots.map(|b| length(b.x - x, b.z - z)).min().is_some_and(|d| d > REMOTE)
        };
        // Trop loin, le reste s'achète.
        let close = |(x, z): &(i32, i32)| length(x - hearth.x, z - hearth.z) < REACH;
        let fuel = self.fuels().find(|&g| near(g).filter(close).is_some_and(far));
        [Good::Wood, Good::Stone, Good::Ore].into_iter().find(|&g| near(g).is_some_and(far)).or(fuel)
    }

    /// Il y en a à portée d'un dépôt.
    fn handy(&self, good: Good) -> bool {
        let mut depots = self.buildings.iter().filter(|b| b.make.depot() && b.done());
        let near = |b: &Building| self.node(good, (b.x, b.z), 0).is_some_and(|(x, z)| length(x - b.x, z - b.z) < REACH);
        depots.any(|b| near(b))
    }

    /// Chaque oisif trouve à faire, là où l'on en manque le plus.
    fn employ(&mut self) {
        let safe = self.shelter();
        let mut idle: Vec<&Unit> = self.settlers.iter().copied().filter(|u| u.idle() && !safe.contains(&u.id)).collect();
        let mut hands = [0i32; GOODS];
        let farms = |shop: u32| self.w.building(shop).is_some_and(|b| b.make == Make::Field);
        let wins = |u: &Unit| match u.task {
            Task::Gather(_, good) => Some(good as usize),
            Task::Work(shop) if farms(shop) => Some(Good::Food as usize),
            _ => None,
        };
        for g in self.settlers.iter().filter_map(|u| wins(u)) {
            hands[g] += 1;
        }
        let wants = self.wants();
        // Ceux qui peuvent changer de métier sans rien perdre.
        let mut pool: Vec<&Unit> = self.settlers.iter().copied().filter(|u| u.carried().is_none()).collect();
        // Les ateliers d'abord : sans outils ni métal, pas de guerriers.
        let shops: Vec<&Building> = self.buildings.iter().copied().filter(|b| b.done() && b.make.works()).collect();
        // Qui vient de recevoir un ordre n'en reçoit pas un autre, sinon le second défait le premier.
        let mut sent: Vec<u32> = Vec::new();
        for shop in shops {
            let Some(recipe) = shop.recipe().filter(|_| !self.w.asleep(shop)) else { continue };
            if self.w.full(self.me, recipe.gives.0) || !recipe.gives.0.current(self.age()) {
                // La réserve est pleine, ou plus personne n'en veut : ses ouvriers ont mieux à faire.
                let staff = self.settlers.iter().filter(|u| u.task == Task::Work(shop.id) && u.carried().is_none());
                idle.extend(staff);
                continue;
            }
            let vacant = shop.form().seats.saturating_sub(self.w.staff(shop.id));
            let gives = recipe.gives.0 as usize;
            let plenty = self.w.stock[self.me as usize][gives] > 150 + self.keep[gives];
            let plenty = match recipe.gives.0 {
                Good::Lore => self.w.stock[self.me as usize][gives] >= self.passage()[gives] + self.tuition(Make::Lore)[gives],
                Good::Food if self.sharp => hands[0] >= wants[0],
                _ => plenty,
            };
            if vacant == 0 || plenty || self.risky(shop.x, shop.z) {
                continue;
            }
            let pull = |u: &&&Unit| matches!(u.task, Task::Gather(..)) && u.carried().is_none() && !sent.contains(&u.id);
            let from = idle.pop().or_else(|| {
                if self.sharp {
                    return draft(&mut pool, &mut hands, &wants, farms, |g, _| g != gives);
                }
                let spare = (0..GOODS).max_by_key(|&g| hands[g]).filter(|&g| hands[g] > 4)?;
                let from = |u: &&&Unit| matches!(u.task, Task::Gather(_, g) if g as usize == spare);
                self.settlers.iter().filter(pull).find(from).copied()
            });
            if let Some(u) = from {
                sent.push(u.id);
                self.orders.push(Command::Use { units: vec![u.id], on: Target::Building(shop.id), after: false });
                hands[0] += i32::from(self.sharp && gives == 0);
            }
        }
        let forge = self.count(Make::Workshop) > 0;
        // Là où l'on bâtit en pierre, elle prend la place du bois.
        let (wood, stone) = if self.hearth.is_some_and(|b| b.ground.stony()) { (22, 25) } else { (36, 11) };
        let (stone, ore) = if forge { (stone + 2, 13) } else { (stone - 2, 0) };
        let mut shares = stock([(Good::Food, 38), (Good::Wood, wood), (Good::Stone, stone), (Good::Ore, ore)]);
        for fuel in self.fuels().filter(|g| self.handy(*g)) {
            shares[fuel as usize] = 13;
        }
        let stock: Stock = std::array::from_fn(|g| self.w.stock[self.me as usize][g] - self.keep[g]);
        // Trop de l'un et plus rien de l'autre : quelqu'un change de métier.
        // L'hiver, les baies ne donnent rien.
        let used: Vec<usize> = (0..GOODS).filter(|&g| shares[g] > 0 && !(g == 0 && self.w.winter())).collect();
        let short = used.iter().any(|&g| hands[g] < wants[g]);
        if self.sharp && short && idle.is_empty() {
            idle.extend(draft(&mut pool, &mut hands, &wants, farms, |_, over| over > 0));
        }
        let rich = used.iter().copied().filter(|&g| !self.sharp && hands[g] > 2).max_by_key(|&g| stock[g]);
        let poor = used.iter().map(|&g| stock[g]).min().unwrap_or(0);
        if let Some(rich) = rich.filter(|&g| stock[g] > 300 && (poor < 100 || stock[g] > 3 * poor))
            && let Some(u) =
                self.settlers.iter().find(|u| wins(u) == Some(rich) && u.carried().is_none() && !sent.contains(&u.id))
            && idle.is_empty()
        {
            idle.push(u);
        }
        for u in idle {
            // Le partage idéal, corrigé par ce que l'on a déjà en réserve.
            let lack = |g: usize| (shares[g] * 1000 / (hands[g] + 1)) * 100 / (100 + stock[g].max(0));
            let mut goods = used.clone();
            goods.sort_by_key(|&g| (if self.sharp { (hands[g] - wants[g]) * 100 / wants[g].max(1) } else { -lack(g) }, g));
            let found = goods.into_iter().find_map(|g| {
                let good = Good::ALL[g];
                let depot = self.buildings.iter().filter(|b| b.make.depot() && b.done());
                let home = depot.min_by_key(|b| (length(b.x - u.x, b.z - u.z), b.id))?;
                let (x, z) = self.node(good, (home.x, home.z), 0)?;
                (length(x - home.x, z - home.z) < REACH).then_some((g, self.w.land.cell(x, z)?))
            });
            if let Some((g, cell)) = found {
                hands[g] += 1;
                self.orders.push(Command::Use { units: vec![u.id], on: Target::Node(cell as u32), after: false });
            }
        }
    }

    /// Un chasseur qui n'a rien à faire rapporte de la viande, sans trop s'éloigner ni s'en prendre aux bêtes dangereuses.
    fn hunt(&mut self) {
        let Some(hearth) = self.hearth else { return };
        let near = |x: i32, z: i32| length(x - hearth.x, z - hearth.z) < REACH;
        let free = |u: &Unit| u.owner == self.me && u.kind == Kind::Hunter && u.hire.is_none() && u.idle() && near(u.x, u.z);
        let hunters = self.w.units.iter().enumerate().filter(|(_, u)| free(u));
        let prey = hunters.filter_map(|(k, u)| {
            let id = self.w.next_prey(k, false)?;
            let close = self.w.beast(id).is_some_and(|b| near(b.x, b.z) && !abroad(self.w, self.me, (b.x, b.z)));
            close.then(|| Command::Use { units: vec![u.id], on: Target::Beast(id), after: false })
        });
        self.orders.extend(prey.collect::<Vec<_>>());
    }

    /// Deux caravanes par marché. À qui propose une route, on dit oui, sauf à celui que l'on attaque.
    fn trade(&mut self, prey: Option<u8>) {
        let markets: Vec<&Building> =
            self.buildings.iter().copied().filter(|b| b.make == Make::Market && b.done() && b.hp > 0).collect();
        for market in markets {
            let offer = self.w.offers(market).find(|b| Some(b.owner) != prey).map(|b| Route::to(Target::Building(b.id)));
            let route = offer.or_else(|| self.w.best(market)).map(|r| Route { buy: self.savings(), ..r });
            if route.map(|r| (r.to, r.buy)) != market.route.map(|r| (r.to, r.buy)) {
                self.orders.push(Command::Route { market: market.id, route });
            }
            let cost = Kind::Caravan.trade().cost;
            if self.w.hires(market) && self.stock.iter().zip(&cost).all(|(have, need)| have >= need) {
                self.spend(&cost);
                self.orders.push(Command::Train { building: market.id, kind: Kind::Caravan });
            }
        }
    }

    /// Un allié a faim ou froid : on lui en envoie, si l'on en a de reste.
    fn aid(&mut self, every: u32) {
        if self.w.tick % HELP >= every {
            return;
        }
        for to in self.w.allies(self.me).filter(|p| !self.w.out[usize::from(*p)]) {
            for good in NEEDS.into_iter().filter(|g| self.w.lacks(to, *g)) {
                if self.have(good) >= AMPLE {
                    self.stock[good as usize] -= 2 * PARCEL;
                    self.orders.push(Command::Send { to, good, n: 2 * PARCEL });
                }
            }
        }
    }

    /// Ses caravanes rapportent des pièces plutôt que des vivres, le temps d'avoir de quoi engager.
    fn savings(&self) -> Option<Good> {
        let fed = [Good::Food, Good::Wood, Good::Stone].iter().all(|g| self.have(*g) >= if self.sharp { 0 } else { SPARE });
        let fee = self.w.posts.iter().map(Post::fee).max().unwrap_or(0) + self.passage()[Good::Coin as usize];
        (self.saves && fed && self.have(Good::Coin) < fee).then_some(Good::Coin)
    }

    /// Des mercenaires pour l'assaut qui court, ou pour sauver le village : du comptoir le plus proche de là où l'on se bat,
    /// et avec les seules pièces que la prochaine époque ne demande pas.
    fn hire(&mut self, goal: Option<(i32, i32)>) {
        let w = self.w;
        let near = |u: &&Unit| self.buildings.iter().any(|b| length(u.x - b.x, u.z - b.z) < ALARM);
        let foes = w.units.iter().filter(|u| !w.allied(u.owner, self.me) && u.armed() && w.sees(self.me, u.x, u.z)).filter(near);
        let (sum, first) = foes.fold((0, None), |(sum, first), u| (sum + power(u), first.or(Some((u.x, u.z)))));
        let Some((x, z)) = first.filter(|_| sum >= DANGER).or(goal) else { return };
        let offers = (0..).zip(&w.posts).filter(|(_, p)| w.explored(self.me, p.x, p.z)).filter_map(|(k, p)| {
            // Ceux que l'on a déjà, on ne les reprend qu'au dernier moment.
            let early = matches!(w.band(self.me, k), Band::Ours(left) if left > LATE);
            w.fee(self.me, k).filter(|_| !early).map(|fee| (length(p.x - x, p.z - z), k, fee))
        });
        let Some((_, post, fee)) = offers.min() else { return };
        if self.have(Good::Coin) >= fee + self.passage()[Good::Coin as usize] {
            self.stock[Good::Coin as usize] -= fee;
            self.orders.push(Command::Hire { post });
        }
    }

    /// Combien il veut de cette sorte de soldats, quand il en a déjà tant en tout : une troupe a besoin de quelques engins,
    /// et de cavaliers surtout si ceux d'en face les craignent.
    fn share(&self, kind: Kind, soldiers: usize) -> usize {
        let prey = self.foes.iter().filter(|u| Kind::Rider.edge(u.kind) > 100).count();
        match kind {
            Kind::Engine => (soldiers / 6).clamp(1, 4),
            Kind::Rider if prey * 2 > self.foes.len() => soldiers / 2,
            Kind::Rider => soldiers / 5,
            _ => usize::MAX,
        }
    }

    /// Des soldats avec ce qui reste.
    fn arm(&mut self, skill: &Skill) {
        let army = self.w.units.iter().filter(|u| u.owner == self.me && u.kind.soldier() && u.hire.is_none());
        let mut ranks: Vec<Kind> = army.map(|u| u.kind).collect();
        let soldiers = ranks.len();
        ranks.extend(self.buildings.iter().flat_map(|b| &b.queue));
        let (here, _, room) = self.w.people(self.me);
        let mut space = room.saturating_sub(here + self.queued()).min(skill.army.saturating_sub(soldiers));
        for make in ARMY {
            let ready: Vec<u32> =
                self.buildings.iter().filter(|b| b.make == make && b.done() && b.queue.len() < 2).map(|b| b.id).collect();
            for building in ready {
                let kind = make.plan().trains[0];
                let cost = kind.trade().cost;
                let wanted = ranks.iter().filter(|k| **k == kind).count() < self.share(kind, soldiers);
                if wanted && space > 0 && self.stock.iter().zip(&cost).all(|(have, need)| have >= need) {
                    self.spend(&cost);
                    space -= 1;
                    ranks.push(kind);
                    self.orders.push(Command::Train { building, kind });
                }
            }
        }
    }
}

/// Combien il en faut sur ce chantier.
fn masons(make: Make) -> usize {
    match make {
        Make::Hut => 2,
        Make::Wonder => MASONS,
        _ => 3,
    }
}

/// Ce que fait en plus celui qui sait jouer.
impl Turn<'_> {
    /// Pas plus d'outils ni de métal que l'on n'en dépensera bientôt : ce qu'ils coûtent manquerait ailleurs.
    fn limit(&mut self) {
        let (schools, yards) = (self.count(Make::Barracks) as i32, self.count(Make::Arsenal) as i32);
        // Le savoir est là, ou presque : on met de côté pour la suite.
        let (next, learn) = (self.passage(), self.learning());
        let soon = self.have(Good::Lore) * 2 > next[Good::Lore as usize];
        let aside = i32::from(soon || self.age() > 0);
        // Ce que la manufacture en refond.
        let melted = self.buildings.iter().filter(|b| b.make == Make::Factory).filter_map(|b| b.recipe());
        let melted = melted.map(|r| r.takes[Good::Metal as usize]).sum::<i32>() * BATCHES;
        let mut goods =
            vec![(Good::Tools, 15 + 35 * schools + 20 * yards), (Good::Metal, 45 + 45 * schools + 25 * yards + melted)];
        // De quoi transformer tout le village, et bâtir un peu.
        if let Some(good) = Good::staple(self.age()) {
            goods.push((good, 60 + self.w.stale(self.me).iter().map(|b| b.ascent(self.age())[good as usize]).sum::<i32>()));
        }
        for (good, most) in goods {
            let most = most + aside * next[good as usize] + learn[good as usize];
            if self.w.enough[self.me as usize][good as usize] != most {
                self.orders.push(Command::Enough { good, most });
            }
        }
    }

    /// Combien de bras à chaque récolte : de quoi vivre, grandir, bâtir la suite et s'armer sans s'arrêter.
    fn wants(&self) -> [i32; GOODS] {
        let n = |make: Make| self.count(make) as i32;
        let (shops, ovens, schools) = (n(Make::Workshop), n(Make::Smelter), n(Make::Barracks));
        let home = self.hearth.map_or(Biome::Meadow, |b| b.ground);
        let coming = |good: Good| {
            let price = |make: Make| make.price(home, self.age())[good as usize];
            self.missing().take(2).map(|(make, ..)| price(*make)).sum::<i32>() + price(Make::Hut) * 3 / 2
        };
        // Ce qui part en une minute : des repas, des colons, des guerriers, des murs, et ce que brûlent les ateliers.
        let people = if self.w.rules.plays(Twist::Hunger) { self.w.people(self.me).0 as i32 } else { 0 };
        // Là où les champs gèlent, on engrange aux beaux jours.
        let year = self.w.year();
        let larder = if home.freezes() && year.cold() && !year.winter() { LARDER } else { 0 };
        let learn = self.learning();
        let mut need = stock([
            (Good::Food, 6 * people + 250 + 175 * schools + 85 * n(Make::Den) + larder + learn[Good::Food as usize]),
            (Good::Wood, coming(Good::Wood) + 50 * ovens + 25 * shops + 65 * n(Make::Arsenal) + learn[Good::Wood as usize]),
            (Good::Stone, coming(Good::Stone) + 25 * shops + learn[Good::Stone as usize]),
            (Good::Ore, 140 * ovens),
        ]);
        let plants = self.buildings.iter().filter(|b| b.make == Make::Factory && b.done());
        let busy = |b: &&&Building| b.recipe().is_some_and(|r| r.gives.0.current(self.age()) && !self.w.full(self.me, r.gives.0));
        for recipe in plants.filter(busy).filter_map(|b| b.recipe()) {
            let raw = |g: &Good| !g.crafted() && (g.age() == 0 || self.handy(*g));
            Good::ALL.into_iter().filter(raw).for_each(|g| need[g as usize] += BATCHES * recipe.takes[g as usize]);
        }
        if self.handy(Good::Uranium) {
            need[Good::Uranium as usize] = self.passage()[Good::Uranium as usize];
        }
        let mut lack: Stock = std::array::from_fn(|g| (need[g] - self.stock[g]).max(0));
        // Des champs lents veulent plus de monde.
        let time = Make::Field.form(home).recipe.as_ref().map_or(120, |r| i32::from(r.time));
        lack[0] = lack[0] * (time + ERRAND) / 200;
        // Chacun sa part des bras qu'il y a.
        let all = lack.iter().sum::<i32>().max(1);
        let hands = (self.settlers.len() as i32 - 2 * shops - 3 * (ovens + n(Make::Factory))).max(4);
        lack.map(|n| (n * hands + all / 2) / all)
    }

    /// Une troupe ennemie passe dans le lit à sec, et aucun des siens : l'eau s'en charge. Puis on referme.
    fn sluice(&mut self) {
        for (id, dam) in self.buildings.iter().filter(|b| b.done()).filter_map(|b| Some((b.id, b.dam.as_ref()?))) {
            let within = |u: &Unit| self.w.land.cell(u.x, u.z).is_some_and(|c| dam.bed.contains(&(c as u32)));
            let ours = || self.w.units.iter().any(|u| self.w.allied(u.owner, self.me) && within(u));
            let caught = dam.half() && dam.wave.is_none() && self.foes.iter().filter(|u| within(u)).count() >= CAUGHT;
            let open = if dam.open { dam.wave.is_none() && dam.half() } else { caught && !ours() };
            if open != dam.open {
                self.orders.push(Command::Sluice { dam: id, open });
            }
        }
    }

    /// Y a-t-il là plus de soldats adverses que des nôtres ?
    fn risky(&self, x: i32, z: i32) -> bool {
        let near = |u: &&Unit| length(u.x - x, u.z - z) < RISK;
        let theirs: i32 = self.foes.iter().copied().filter(near).map(power).sum();
        theirs > 0 && theirs > self.w.units.iter().filter(|u| self.w.allied(u.owner, self.me)).filter(near).map(power).sum()
    }

    /// Ceux que l'on menace loin du foyer courent s'y mettre à l'abri ; ils y trouveront à faire.
    fn shelter(&mut self) -> Vec<u32> {
        let Some(home) = self.hearth else { return vec![] };
        let out = self.settlers.iter().filter(|u| length(u.x - home.x, u.z - home.z) > RISK && self.risky(u.x, u.z));
        let units: Vec<u32> = out.filter(|u| !matches!(u.task, Task::Go(_))).map(|u| u.id).collect();
        if !units.is_empty() {
            self.orders.push(Command::Move { units: units.clone(), x: home.x, z: home.z, how: Walk::Go, after: false });
        }
        units
    }
}

/// Prend quelqu'un à la récolte la mieux servie, parmi celles qui conviennent : laquelle, et ce qu'elle a de bras en trop.
fn draft<'a>(
    pool: &mut Vec<&'a Unit>,
    hands: &mut [i32; GOODS],
    wants: &[i32; GOODS],
    farms: impl Fn(u32) -> bool,
    fits: impl Fn(usize, i32) -> bool,
) -> Option<&'a Unit> {
    let over = |g: usize| hands[g] - wants[g];
    let good = |u: &Unit| match u.task {
        Task::Gather(_, good) => Some(good as usize),
        // On ne laisse son champ que si les repas sont bien assurés.
        Task::Work(shop) if farms(shop) && over(0) > 3 => Some(0),
        _ => None,
    };
    let free = pool.iter().enumerate().filter_map(|(k, u)| Some((good(u)?, k)));
    let (_, k, g) = free.filter(|(g, _)| fits(*g, over(*g))).map(|(g, k)| (-over(g), k, g)).min()?;
    hands[g] -= 1;
    Some(pool.remove(k))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mapgen::{MapSize, Rules, Setup};

    /// Une île où tout le monde se voit.
    fn open(seed: &str, size: MapSize, players: u8) -> World {
        let rules = Rules { fog: Fog::Clear, ..Rules::default() };
        World::new(&Setup { rules, ..Setup::new(seed, size, players) })
    }

    fn hearth(world: &World, player: u8) -> (i32, i32) {
        let home = world.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth).unwrap();
        (home.x, home.z)
    }

    #[test]
    fn newcomers_wait_for_the_next_assault() {
        let mut world = open("RENFORT", MapSize::Small, 2);
        let home = world.buildings[0].clone();
        for _ in 0..12 {
            world.born(0, Kind::Hunter, home.x, home.z);
        }
        world.tick = 9 * 1200;
        let mut bot = Bot::new(0, Level::Normal);
        let skill = bot.skill();
        let Some(Command::Move { units, how: Walk::March, .. }) = bot.command_army(&world, &skill) else {
            panic!("assez nombreux, cinq partent")
        };
        // Les autres gardent le village.
        assert_eq!(units.len(), 5);
        let late = world.born(0, Kind::Hunter, home.x, home.z);
        let late = world.units[late].id;
        match bot.command_army(&world, &skill) {
            Some(Command::Move { units, .. } | Command::Use { units, .. }) => assert!(!units.contains(&late)),
            other => panic!("{other:?}"),
        }
        // Presque tous sont tombés : ceux qui restent rentrent, et l'on repart plus nombreux.
        world.units.retain(|u| !units[1..].contains(&u.id));
        assert!(matches!(bot.command_army(&world, &skill), Some(Command::Move { how: Walk::Go, .. })));
        assert!(bot.command_army(&world, &skill).is_none());
    }

    #[test]
    fn the_gentle_one_waits_its_turn_and_holds_back() {
        let mut world = open("DOUCEUR", MapSize::Large, 4);
        let homes: Vec<(i32, i32)> = (0..4).map(|p| hearth(&world, p)).collect();
        for p in 1..4 {
            (0..8).for_each(|_| _ = world.born(p, Kind::Hunter, homes[usize::from(p)].0, homes[usize::from(p)].1));
        }
        let mut bots: Vec<Bot> = (1..4).map(|p| Bot::new(p, Level::Easy)).collect();
        let (skill, mut sent) = (bots[0].skill(), Vec::new());
        for minute in 0..30 {
            world.tick = minute * 1200;
            for bot in &mut bots {
                bot.raid = None;
                bot.command_army(&world, &skill);
                sent.extend(bot.heralded().map(|(_, squad)| (minute, bot.player, squad.len())));
            }
        }
        // Rien avant un quart d'heure, puis un seul à la fois. Deux chasseurs en face : deux au plus.
        assert_eq!(sent, [(15, 1, 2), (20, 2, 2), (25, 3, 2)]);
        // Mieux défendu, on en voit venir davantage, mais jamais plus fort que soi.
        for p in 0..4 {
            (0..6).for_each(|_| _ = world.born(p, Kind::Hunter, homes[usize::from(p)].0, homes[usize::from(p)].1));
        }
        world.tick = 30 * 1200;
        (bots[0].raid, bots[0].wave) = (None, 9);
        bots[0].command_army(&world, &skill);
        assert_eq!(bots[0].squad.len(), 6);
    }

    #[test]
    fn nobody_is_attacked_before_being_found() {
        let mut world = World::new(&Setup::new("RENFORT", MapSize::Small, 2));
        let (home, away) = (hearth(&world, 0), hearth(&world, 1));
        for _ in 0..12 {
            world.born(0, Kind::Hunter, home.0, home.1);
        }
        world.tick = 9 * 1200;
        let mut bot = Bot::new(0, Level::Normal);
        let skill = bot.skill();
        assert!(bot.command_army(&world, &skill).is_none(), "il ne sait pas où aller");
        // On cherche depuis longtemps : deux partent, et ne sont pas des égarés que l'on rappelle.
        let Some(Command::Scout { units, .. }) = bot.explore(&world, &skill) else { panic!("il envoie quelqu'un voir") };
        assert_eq!(units.len(), 2);
        assert!(bot.explore(&world, &skill).is_none(), "le suivant attendra");
        let k = world.units.iter().position(|u| u.id == units[0]).unwrap();
        let (x, z) = toward(away, home, PEEK);
        let cell = world.land.cell(x, z).unwrap_or(0) as u32;
        (world.units[k].x, world.units[k].z, world.units[k].task) = (x, z, Task::Scout(crate::world::Place { x, z, cell }));
        world.look_around();
        let Some(Command::Move { units: band, x, z, how: Walk::March, .. }) = bot.command_army(&world, &skill) else {
            panic!("trouvé, on l'attaque")
        };
        assert!((x, z) == away && !band.contains(&units[0]));
    }

    #[test]
    fn hunters_come_back_from_next_door() {
        let mut world = open("VOISIN", MapSize::Small, 2);
        let (home, next) = (hearth(&world, 1), hearth(&world, 0));
        let lost = world.born(1, Kind::Hunter, next.0, next.1);
        world.units[lost].task = Task::Hunt(1);
        let id = world.units[lost].id;
        let mut bot = Bot::new(1, Level::Easy);
        let skill = bot.skill();
        match bot.command_army(&world, &skill) {
            Some(Command::Move { units, x, z, how: Walk::Go, .. }) => assert_eq!((units, x, z), (vec![id], home.0, home.1)),
            other => panic!("{other:?}"),
        }
        // Un colon d'en face qui travaille à notre porte ne fait venir personne.
        world.units.retain(|u| u.id != id);
        let near = world.units.iter().position(|u| u.owner == 0 && u.kind == Kind::Settler).unwrap();
        (world.units[near].x, world.units[near].z) = (home.0 + 5 * HEX, home.1);
        assert!(bot.command_army(&world, &skill).is_none());
    }

    #[test]
    fn threatened_settlers_run_home() {
        let mut world = World::new(&Setup::new("ALERTE", MapSize::Small, 2));
        let home = (world.buildings[0].x, world.buildings[0].z);
        let away = world.units.iter().position(|u| u.owner == 0 && !u.kind.soldier()).unwrap();
        world.units[away].x += 9 * HEX;
        let (id, x, z) = (world.units[away].id, world.units[away].x, world.units[away].z);
        let foe = world.born(1, Kind::Hunter, x, z);
        (world.units[foe].x, world.units[foe].z) = (x + 3 * HEX, z);
        world.look_around();
        let mut turn = Turn::new(0, &world, true, true);
        assert_eq!(turn.shelter(), [id]);
        assert!(matches!(turn.orders[..], [Command::Move { x, z, how: Walk::Go, .. }] if (x, z) == home));
        // Bien gardé, on reste à l'ouvrage.
        for _ in 0..2 {
            let k = world.born(0, Kind::Hunter, x, z);
            (world.units[k].x, world.units[k].z) = (x, z);
        }
        assert!(Turn::new(0, &world, true, true).shelter().is_empty());
    }
}
