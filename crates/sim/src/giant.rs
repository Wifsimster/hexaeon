//! Le gardien de l'île : un géant qui dort sous sa colline, et que les fumées finissent par réveiller.
//!
//! Il n'est à personne. Sa colère monte avec la terre salie ; pleine, il se lève, va chez qui en salit le plus et n'abat que
//! ce qui fume, puis rentre. Des colons l'apaisent, des soldats le repoussent. Il ne regarde pas où il marche : il passe
//! par-dessus ce qui gêne les autres. Tous les chiffres sont ici.

use serde::{Deserialize, Serialize};

use crate::ages::arms;
use crate::grid::HEX;
use crate::labor::{ARM, SLACK, TRIES};
use crate::land::Spot;
use crate::math::{hash_int, length};
use crate::terrain::{Biome, FAR};
use crate::twist::Twist;
use crate::walk::Goal;
use crate::works::{Good, Stock, stock};
use crate::world::{Building, Event, Target, World};

/// Sa colline, puis lui.
pub const GIRTH: i32 = 1400;
/// Debout, il se voit de partout, avec ce qui l'entoure jusque-là.
pub const LOOMS: i32 = 4000;
/// Le chemin qu'il fait en un pas, et ce qu'il en reste quand il rentre à bout de forces, en centièmes.
const STRIDE: i32 = 41;
const LIMP: i32 = 70;
/// Le temps de se lever, et de se recoucher.
pub const RISE: u32 = 100;
pub const LIE: u32 = 80;
/// Un coup, le moment où il touche, et le temps jusqu'au suivant.
pub const BLOW: u16 = 36;
const HIT: u16 = 20;
const REST: u16 = 62;
/// Jusqu'où il touche un mur, compté de ses bords ; et ce que son coup balaie autour de lui.
const REACH: i32 = 1900;
const SWEEP: i32 = 2300;
/// Ce qu'un coup prend à un bâtiment, en centièmes de ce qu'il vaut neuf ; à quelqu'un, à l'âge de pierre ; et combien de
/// gens il touche à la fois.
const CRUSH: i32 = 30;
const SWIPE: i32 = 17;
const SWEPT: usize = 5;
/// Ce qu'il tient, à l'âge de pierre. Il se lève aussi fort que l'époque la plus avancée de l'île.
const HP: i32 = 3400;
/// Contre lui, un engin frappe comme contre un mur, à tant de centièmes.
const SIEGE: i32 = 35;
/// Sa colère quand il se lève, et celle où il commence à remuer.
pub const FULL: i32 = 1000;
pub const STIR: i32 = 550;
/// Il sent la terre une fois par seconde : ce qu'il en supporte, en cases salies par joueur, ce qu'il en faut de plus pour un point de
/// colère, et ce que sa colère monte au plus, ou retombe.
const BEAT: u32 = 20;
const EASE: i32 = 13;
const EACH: i32 = 9;
const QUICK: i32 = 7;
const COOL: i32 = 4;
/// Ce que lui passe un coup porté à un mur, puis le bâtiment tombé.
const VENT: i32 = 40;
const SPENT: i32 = 160;
/// Combien de colons autour de lui l'arrêtent, ce que chacun lui ôte de colère, et tous les combien de pas.
pub const CREW: usize = 4;
const CARE: i32 = 10;
const STROKE: u16 = 36;
/// Il dort d'un trait : lassé, repoussé, puis apaisé.
const SLEEP: [u32; 3] = [4800, 8400, 7200];
/// La terre guérit sous les pas de celui que l'on a apaisé : jusqu'où, et de combien à la fois.
const BALM: i32 = 7 * HEX / 2;
const HEAL: i32 = 6;
/// Ce que fait à la terre d'alentour celui qui dort : voir `soil`.
pub(crate) const DREAM: i32 = 90;
/// À cette distance d'un bâtiment, il est dans le village.
const NEAR: i32 = 7 * HEX;
/// En cases : ce qui sépare sa colline d'un foyer, d'un comptoir, et de ruines.
const APART: [i32; 3] = [10, 5, 7];
/// Combien de places essayer sur chaque terrain, et de combien la sienne peut valoir moins que la meilleure de l'île.
const TRIED: usize = 8;
const ALIKE: i32 = 70;
/// Le numéro sous lequel sa colline occupe le sol : loin des bâtiments, des comptoirs et des ruines.
pub(crate) const HILL: u32 = u32::MAX / 4;

/// Pourquoi il rentre.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum End {
    /// Il a abattu ce qui le gênait.
    Sated,
    Beaten,
    Soothed,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum Phase {
    Asleep,
    Rising,
    /// Il va chez ce joueur, ou il y est.
    Angry(u8),
    Homeward(End),
    Lying(End),
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Giant {
    /// Lequel des six : celui du sol où il dort.
    pub ground: Biome,
    pub nest: (i32, i32),
    pub x: i32,
    pub z: i32,
    /// Vers où il regarde, sans que la longueur compte.
    pub way: (i32, i32),
    pub phase: Phase,
    /// Depuis quand.
    pub since: u32,
    /// Sa colère, jusqu'à `FULL`.
    pub wrath: i32,
    pub hp: i32,
    pub full: i32,
    /// Le chemin qu'il a fait depuis toujours.
    pub walked: i32,
    /// Le bâtiment auquel il en veut.
    pub on: Option<u32>,
    /// Avant le prochain coup.
    cool: u16,
    /// Il dort d'un trait jusque-là.
    calm: u32,
    /// Il a remué, et on l'a dit.
    warned: bool,
    /// On l'a frappé de près : il balaie autour de lui jusque-là.
    roused: u32,
    /// Ce que chacun lui a fait de mal, puis de bien, depuis qu'il s'est levé.
    harm: Vec<i32>,
    care: Vec<i32>,
}

/// Ce qui lui arrive, et à cause de qui, ou grâce à qui.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Act {
    /// Il remue dans son sommeil : on a encore le temps.
    Stirs,
    Wakes,
    /// Il a fini, et rentre.
    Goes(End),
    /// On l'a rendormi avant qu'il ne se lève.
    Settles,
}

impl Giant {
    pub fn asleep(&self) -> bool {
        self.phase == Phase::Asleep
    }

    /// Chez qui il va.
    pub fn prey(&self) -> Option<u8> {
        if let Phase::Angry(player) = self.phase { Some(player) } else { None }
    }

    /// On peut se battre avec lui.
    pub fn fights(&self) -> bool {
        matches!(self.phase, Phase::Rising | Phase::Angry(_))
    }

    /// Il a besoin que l'on prenne soin de lui.
    pub fn sore(&self) -> bool {
        self.fights() || self.asleep() && self.wrath > 0
    }

    /// Où il en est entre deux coups, de 0 à 1. `None` : il n'en porte pas.
    pub fn blow(&self) -> Option<f32> {
        (self.cool > REST - BLOW).then(|| f32::from(REST - self.cool) / f32::from(BLOW))
    }

    /// Ce qu'il laisse tomber de son dos à qui le repousse : ce qui y poussait.
    pub fn spoils(&self) -> Stock {
        match self.ground {
            Biome::Meadow => stock([(Good::Food, 400), (Good::Wood, 100), (Good::Coin, 60)]),
            Biome::Forest => stock([(Good::Wood, 400), (Good::Food, 100), (Good::Coin, 60)]),
            Biome::Marsh => stock([(Good::Food, 200), (Good::Wood, 250), (Good::Coin, 60)]),
            Biome::Mountain => stock([(Good::Stone, 250), (Good::Ore, 200), (Good::Coin, 60)]),
            Biome::Volcano => stock([(Good::Ore, 250), (Good::Metal, 60), (Good::Coin, 60)]),
            Biome::Coast => stock([(Good::Food, 200), (Good::Coin, 200)]),
        }
    }

    pub(crate) fn digits(&self) -> [i32; 13] {
        let phase = match self.phase {
            Phase::Asleep => 0,
            Phase::Rising => 1,
            Phase::Homeward(end) => 2 + end as i32,
            Phase::Lying(end) => 5 + end as i32,
            Phase::Angry(player) => 8 + i32::from(player),
        };
        let on = self.on.map_or(-1, |id| id as i32);
        let (cool, since, calm) = (i32::from(self.cool), self.since as i32, self.calm as i32);
        [
            self.x,
            self.z,
            self.way.0,
            self.way.1,
            phase,
            since,
            self.wrath,
            self.hp,
            self.walked,
            on,
            cool,
            calm,
            self.roused as i32,
        ]
    }

    fn enter(&mut self, phase: Phase, tick: u32) {
        (self.phase, self.since, self.on) = (phase, tick, None);
    }

    /// Un pas dans cette direction.
    fn stride(&mut self, to: (i32, i32), speed: i32) {
        let (dx, dz) = (to.0 - self.x, to.1 - self.z);
        let far = length(dx, dz);
        if far == 0 {
            return;
        }
        let step = speed.min(far);
        self.way = (dx, dz);
        (self.x, self.z) = (self.x + dx * step / far, self.z + dz * step / far);
        self.walked += step;
    }
}

/// Celui qui en a le plus, s'il en a.
fn first(all: &[i32]) -> Option<u8> {
    (0..).zip(all).filter(|(_, n)| **n > 0).max_by_key(|(p, n)| (**n, u8::MAX - *p)).map(|(p, _)| p)
}

impl World {
    /// Il était là avant tout le monde : loin de chacun, et aussi loin de l'un que de l'autre.
    pub(crate) fn nestle(&mut self) {
        if !self.rules.plays(Twist::Guardian) {
            return;
        }
        let (map, t) = (self.map.clone(), &self.land.terrain);
        let grid = self.land.grid();
        let fields: Vec<Vec<i32>> = map.starts.iter().map(|&s| t.flow_to(&[s])).collect();
        let ruins: Vec<usize> = self.ruins.iter().flat_map(|r| &r.stones).filter_map(|s| grid.cell_at(s.x, s.z)).collect();
        let far = |c: usize, all: &[usize], least: i32| all.iter().all(|&o| grid.distance(o, c) >= least);
        let fits = |c: &usize| {
            fields.iter().all(|f| f[*c] < FAR)
                && far(*c, &map.starts, APART[0])
                && far(*c, &map.posts, APART[1])
                && far(*c, &ruins, APART[2])
                && self.land.rests(GIRTH, grid.center(*c), false)
        };
        let miss = |c: usize| {
            let mut ways: Vec<i32> = fields.iter().map(|f| f[c]).collect();
            ways.sort_unstable();
            let tight = grid.within(c, 3).into_iter().filter(|&j| !t.walkable(j)).count() as i32;
            (ways[1] - ways[0]) / 2 + (ways[1] + ways[0]) / 12 + tight * 3
        };
        let mut spots: Vec<(i32, usize)> = (0..grid.len()).filter(fits).map(|c| (miss(c), c)).collect();
        spots.sort_unstable();
        let Some(&(best, _)) = spots.first() else { return };
        spots.retain(|(miss, _)| *miss <= best + ALIKE);
        // Le terrain se tire au sort : d'une île à l'autre, ce n'est pas le même géant.
        let mut grounds = Biome::ALL;
        grounds.sort_by_key(|b| hash_int(hash_int(map.luck(), *b as i32), 71));
        let open = |c: usize| self.land.rests(GIRTH, grid.center(c), true);
        let on = |ground: Biome| spots.iter().map(|(_, c)| *c).filter(move |c| t.biome[*c] == ground);
        let Some(cell) = grounds.into_iter().find_map(|b| on(b).take(TRIED).find(|c| open(*c))) else { return };
        let (x, z) = grid.center(cell);
        let (w, h) = grid.span();
        self.giant = Some(Giant {
            ground: t.biome[cell],
            nest: (x, z),
            x,
            z,
            way: (w / 2 - x, h - z),
            phase: Phase::Asleep,
            since: 0,
            wrath: 0,
            hp: HP,
            full: HP,
            walked: 0,
            on: None,
            cool: 0,
            calm: 0,
            warned: false,
            roused: 0,
            harm: vec![0; map.starts.len()],
            care: vec![0; map.starts.len()],
        });
        self.land.dig_in((x, z), GIRTH);
        self.land.nest((x, z), true);
    }

    /// Celui dont les fumées le gênent le plus.
    pub fn culprit(&self) -> Option<u8> {
        first(&self.soot())
    }

    /// Un pas dans la vie du gardien.
    pub(crate) fn guard(&mut self) {
        let Some(mut g) = self.giant.take() else { return };
        let (tick, lasted) = (self.tick, self.tick - g.since);
        g.cool = g.cool.saturating_sub(1);
        let mut blows = Vec::new();
        match g.phase {
            Phase::Asleep => self.slumber(&mut g),
            Phase::Rising if lasted >= RISE => match self.culprit() {
                Some(player) => g.enter(Phase::Angry(player), tick),
                None => self.turn_home(&mut g, End::Sated),
            },
            Phase::Angry(player) => blows = self.rage(&mut g, player),
            Phase::Homeward(end) => self.amble(&mut g, end),
            Phase::Lying(end) if lasted >= LIE => {
                g.enter(Phase::Asleep, tick);
                (g.wrath, g.warned, g.calm) = (0, false, tick + SLEEP[end as usize]);
                self.land.nest(g.nest, true);
            }
            Phase::Rising | Phase::Lying(_) => {}
        }
        let (at, asleep) = ((g.x, g.z), g.asleep());
        self.giant = Some(g);
        for (on, damage, raze) in blows {
            self.hurt(on, Some(Target::Giant), damage, raze);
        }
        if !asleep {
            self.jostle(at);
        }
    }

    /// Il sent ce que l'on fait de la terre, et finit par se lever.
    fn slumber(&mut self, g: &mut Giant) {
        if !self.tick.is_multiple_of(BEAT) || self.tick < g.calm {
            return;
        }
        let soot = self.soot();
        let more = soot.iter().sum::<i32>() - EASE * soot.len() as i32;
        g.wrath += if more > 0 { (more / EACH).clamp(1, QUICK) } else { -COOL };
        g.wrath = g.wrath.clamp(0, FULL);
        if g.wrath < STIR / 2 {
            g.warned = false;
        }
        let Some(player) = first(&soot) else { return };
        if g.wrath >= STIR && !g.warned {
            g.warned = true;
            self.events.push(Event::Giant(Act::Stirs, player));
        }
        if g.wrath == FULL {
            let age = (0..self.out.len()).map(|p| self.age(p as u8)).max().unwrap_or(0);
            g.full = HP * arms(age) / 100;
            g.hp = g.full;
            [&mut g.harm, &mut g.care].into_iter().for_each(|all| all.fill(0));
            g.enter(Phase::Rising, self.tick);
            self.land.nest(g.nest, false);
            self.events.push(Event::Giant(Act::Wakes, player));
        }
    }

    /// Chez celui dont les fumées le gênent. Rend les coups qui portent à cet instant.
    fn rage(&mut self, g: &mut Giant, player: u8) -> Vec<(Target, i32, i32)> {
        let smokes = |b: &&Building| b.owner == player && b.done() && b.hp > 0 && b.make.marks(b.age) < 0;
        let away = |b: &Building| length(b.x - g.x, b.z - g.z) - b.make.plan().radius;
        let prey = g.on.and_then(|id| self.building(id)).filter(smokes);
        let prey = prey.or_else(|| self.buildings.iter().filter(smokes).min_by_key(|b| (away(b), b.id)));
        let Some(prey) = prey.filter(|_| g.wrath > 0) else {
            self.turn_home(g, End::Sated);
            return Vec::new();
        };
        let (id, at, r, there) = (prey.id, (prey.x, prey.z), prey.make.plan().radius, away(prey) <= REACH);
        let (whole, left) = (prey.full(), prey.hp);
        g.on = Some(id);
        // Assez de monde autour de lui pour qu'il s'arrête et se laisse faire.
        let nursed = self.units.iter().filter(|u| u.soothes() && u.busy).count() >= CREW;
        if g.cool == 0 && !nursed && (there || self.tick < g.roused) {
            g.cool = REST;
        }
        if there {
            g.way = (at.0 - g.x, at.1 - g.z);
        }
        let mut blows = Vec::new();
        if g.cool == REST - HIT {
            if there {
                let raze = whole * CRUSH / 100;
                g.wrath -= VENT + if left <= raze { SPENT } else { 0 };
                blows.push((Target::Building(id), 0, raze));
            }
            let folk = self.units.iter().filter(|u| u.hp > 0 && !u.soothes());
            let near = folk.map(|u| (length(u.x - g.x, u.z - g.z), u.id)).filter(|(d, _)| *d < SWEEP);
            let mut near: Vec<(i32, u32)> = near.collect();
            near.sort_unstable();
            let damage = SWIPE * g.full / HP;
            blows.extend(near.into_iter().take(SWEPT).map(|(_, id)| (Target::Unit(id), damage, 0)));
        }
        // Un coup se donne de pied ferme.
        if !there && !nursed && g.cool <= REST - BLOW {
            self.lumber(g, at, Spot::Building(id), r + REACH, STRIDE);
        }
        blows
    }

    /// Il rentre se coucher, et la terre guérit sous ses pas si on l'a apaisé.
    fn amble(&mut self, g: &mut Giant, end: End) {
        let far = length(g.nest.0 - g.x, g.nest.1 - g.z);
        if far == 0 {
            return g.enter(Phase::Lying(end), self.tick);
        }
        let speed = if end == End::Beaten { STRIDE * LIMP / 100 } else { STRIDE };
        match self.land.cell(g.nest.0, g.nest.1) {
            Some(cell) if far > 2 * HEX => self.lumber(g, g.nest, Spot::Cell(cell as u32), 0, speed),
            _ => self.tread(g, g.nest, speed),
        }
        if end == End::Soothed && self.tick.is_multiple_of(4) {
            self.mend_soil((g.x, g.z), BALM, HEAL);
        }
    }

    /// Un pas vers là. S'il n'y a pas de chemin, il va tout droit.
    fn lumber(&mut self, g: &mut Giant, to: (i32, i32), spot: Spot, reach: i32, speed: i32) {
        let goal = Goal::to(to.0, to.1, spot, reach);
        let way = self.land.cell(g.x, g.z).and_then(|at| self.waypoint(g.x, g.z, at, &goal));
        self.tread(g, way.filter(|way| *way != (g.x, g.z)).unwrap_or(to), speed);
    }

    /// Rien n'arrête un géant, sauf la lave : devant elle, il attend.
    fn tread(&self, g: &mut Giant, to: (i32, i32), speed: i32) {
        let was = (g.x, g.z, g.walked);
        g.stride(to, speed);
        let hot = |x: i32, z: i32| self.land.cell(x, z).is_some_and(|c| self.molten(c));
        if hot(g.x, g.z) && !hot(was.0, was.1) {
            (g.x, g.z, g.walked) = was;
        }
    }

    fn turn_home(&mut self, g: &mut Giant, end: End) {
        let by = match end {
            End::Sated => g.prey(),
            End::Beaten => first(&g.harm),
            End::Soothed => first(&g.care),
        };
        g.enter(Phase::Homeward(end), self.tick);
        (g.wrath, g.cool) = (0, 0);
        if let Some(player) = by {
            self.events.push(Event::Giant(Act::Goes(end), player));
        }
    }

    /// On ne reste pas sous ses pieds.
    fn jostle(&mut self, (x, z): (i32, i32)) {
        for u in &mut self.units {
            let (dx, dz) = (u.x - x, u.z - z);
            let far = length(dx, dz);
            let room = GIRTH * 3 / 4 + u.kind.girth();
            if far >= room {
                continue;
            }
            let push = (room - far).clamp(20, 110);
            let to = if far == 0 { (u.x + push, u.z) } else { (u.x + dx * push / far, u.z + dz * push / far) };
            if let Some(step) = self.land.slide((u.x, u.z), to, to) {
                (u.x, u.z) = step;
            }
        }
    }

    /// Quelqu'un le frappe. `raze` : ce que le même coup ferait à un mur.
    pub(crate) fn provoke(&mut self, by: Option<Target>, damage: i32, raze: i32) {
        let from = by.and_then(|by| self.locate(by));
        let tick = self.tick;
        let Some(g) = self.giant.as_mut().filter(|g| g.fights()) else { return };
        let damage = damage.max(raze * SIEGE / 100);
        g.hp -= damage;
        if let Some((owner, x, z, _)) = from {
            if let Some(harm) = g.harm.get_mut(usize::from(owner)) {
                *harm += damage;
            }
            if length(x - g.x, z - g.z) < SWEEP {
                g.roused = tick + u32::from(REST);
            }
        }
        let (x, z, beaten) = (g.x, g.z, g.hp <= 0);
        self.events.push(Event::Hurt { owner: crate::fauna::NOBODY, on: Target::Giant, by, x, z });
        self.clash(by, damage);
        if beaten && let Some(mut g) = self.giant.take() {
            g.hp = 0;
            if let Some(player) = first(&g.harm) {
                self.earn(player, &g.spoils());
            }
            self.turn_home(&mut g, End::Beaten);
            self.giant = Some(g);
        }
    }

    /// Un colon le rejoint, le flatte et panse sa terre, jusqu'à ce que sa colère passe.
    pub(crate) fn soothe(&mut self, k: usize) {
        let Some(g) = self.giant.as_ref().filter(|g| g.sore()) else { return self.finish(k) };
        let (x, z, asleep) = (g.x, g.z, g.asleep());
        let u = &mut self.units[k];
        let reach = GIRTH + ARM;
        if length(u.x - x, u.z - z) <= reach + SLACK {
            (u.goal, u.lost, u.busy) = (None, 0, true);
            u.wait += 1;
            if u.wait >= STROKE {
                u.wait = 0;
                let owner = u.owner;
                self.comfort(owner);
            }
            return;
        }
        let strayed = u.goal.is_none_or(|goal| self.tick.is_multiple_of(10) && length(goal.x - x, goal.z - z) > HEX / 3);
        if !strayed {
            return;
        }
        u.lost += u8::from(u.goal.is_none());
        if u.lost > TRIES {
            return self.abandon(k);
        }
        let (at, spot) = ((u.x, u.z), Spot::Building(HILL));
        let spot = if asleep {
            Some(spot)
        } else {
            let region = self.land.region(at.0, at.1);
            region.and_then(|region| self.land.landing(x, z, region)).map(|(cell, ..)| Spot::Cell(cell as u32))
        };
        match spot {
            Some(spot) => self.units[k].goal = Some(Goal::to(x, z, spot, reach)),
            None => self.abandon(k),
        }
    }

    fn comfort(&mut self, player: u8) {
        let Some(mut g) = self.giant.take() else { return };
        g.wrath = (g.wrath - CARE).max(0);
        g.care[usize::from(player)] += CARE;
        self.mend_soil((g.x, g.z), BALM, 1);
        match g.wrath {
            0 if g.asleep() => {
                (g.calm, g.warned) = (self.tick + SLEEP[End::Soothed as usize], false);
                self.events.push(Event::Giant(Act::Settles, player));
            }
            0 => self.turn_home(&mut g, End::Soothed),
            _ => {}
        }
        self.giant = Some(g);
    }

    /// Ce que cette personne lui ferait. `None` : on ne le voit pas, ou il n'a besoin de rien.
    pub(crate) fn meets_giant(&self, player: u8) -> Option<&Giant> {
        let g = self.giant.as_ref()?;
        let known = if g.asleep() { self.explored(player, g.x, g.z) } else { self.sees(player, g.x, g.z) };
        known.then_some(g)
    }

    /// Là où il s'en prend au village de ce joueur, une fois arrivé.
    pub(crate) fn trampled(&self, player: u8) -> Option<(i32, i32)> {
        let g = self.giant.as_ref().filter(|g| g.prey() == Some(player))?;
        let mut mine = self.buildings.iter().filter(|b| b.owner == player);
        mine.any(|b| length(b.x - g.x, b.z - g.z) < NEAR).then_some((g.x, g.z))
    }

    /// Il est là pour ce joueur ou l'un des siens : on lui court sus sans attendre d'ordre.
    pub(crate) fn menaced(&self, player: u8) -> Option<&Giant> {
        self.giant.as_ref().filter(|g| g.prey().is_some_and(|prey| self.allied(prey, player)))
    }
}
