//! Les premiers pas : une chose à faire à la fois, puis plus rien. Et l'école : une première partie, toujours la même, qui
//! part de plus loin et va jusqu'à la victoire.
//!
//! Chaque étape se lit dans le monde. Ce que l'on a déjà fait de soi-même se saute donc, et une partie reprise retombe au bon
//! endroit.

use std::f32::consts::TAU;

use bevy::prelude::*;
use bevy::ui_widgets::Activate;
use sim::season::{FAIR, NOTICE};
use sim::works::GOODS;
use sim::{
    Beast, Biome, Building, Fog, Good, Kind, Lesson, Level, Make, MapSize, Rules, Setup, Species, Stock, Task, Unit, Wealth,
};

use crate::about::{self, Sign};
use crate::eye::{Eye, Lens};
use crate::game::{Isle, Play, Session, live};
use crate::hand::{Do, Face, Hand, Mode, Picked};
use crate::hud::{UNDER, draw};
use crate::icons::Icon;
use crate::keys::{Action, Keymap};
use crate::look::studio::{Order, Shot, Studio, Token};
use crate::marks::{Ink, Marks};
use crate::mind;
use crate::relief::place;
use crate::season;
use crate::settings::Settings;
use crate::sound::{Noise, Sound};
use crate::text::T;
use crate::town::{radius, tall};
use crate::ui::*;
use crate::units::seen;
use crate::wild;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Step {
    /// Que l'on ait promené la vue, puis tourné la molette.
    Look,
    Zoom,
    /// Avoir choisi autant de colons à la fois.
    Pick(usize),
    /// Que quelqu'un en récolte.
    Gather(Good),
    /// En avoir autant, ceux que l'on forme compris.
    Train(Kind, usize),
    /// Que quelqu'un découvre l'île, ou que l'on en connaisse déjà une bonne part.
    Scout,
    /// Que quelqu'un rapporte de la viande. On n'en parle que s'il y a du gibier en vue.
    Hunt,
    Build(Make),
    /// Que quelqu'un occupe toutes ses places.
    Fill(Make),
    /// Que l'on étudie sa première découverte.
    Study,
    /// Que le foyer change d'époque.
    Rise,
    Attack,
    /// Que l'on ait de quoi passer le premier hiver. Cette étape passe devant les autres quand il approche.
    Winter,
    /// À la personne de jouer.
    Free,
    /// Que le foyer adverse tombe.
    Win,
}

const STEPS: [(Step, T); 22] = [
    (Step::Gather(Good::Wood), T::StepWood),
    (Step::Train(Kind::Settler, 7), T::StepSettler),
    (Step::Scout, T::StepScout),
    (Step::Hunt, T::StepHunt),
    (Step::Build(Make::Hut), T::StepHut),
    (Step::Build(Make::Field), T::StepField),
    (Step::Fill(Make::Field), T::StepStaff),
    (Step::Build(Make::Workshop), T::StepWorkshop),
    (Step::Gather(Good::Stone), T::StepStone),
    (Step::Build(Make::Smelter), T::StepSmelter),
    (Step::Gather(Good::Ore), T::StepOre),
    (Step::Build(Make::Barracks), T::StepBarracks),
    (Step::Train(Kind::Warrior, 3), T::StepWarriors),
    (Step::Build(Make::Market), T::StepMarket),
    (Step::Build(Make::Lore), T::StepLore),
    (Step::Study, T::StepStudy),
    (Step::Rise, T::StepAge),
    (Step::Build(Make::Factory), T::StepBricks),
    (Step::Fill(Make::Factory), T::StepKiln),
    (Step::Attack, T::StepAttack),
    (Step::Winter, T::StepWinter),
    (Step::Free, T::StepFree),
];
/// Celles de l'école : les gestes d'abord, et l'attaque sans attendre l'époque suivante.
const LESSON: [(Step, T); 20] = [
    (Step::Look, T::StepLook),
    (Step::Zoom, T::StepZoom),
    (Step::Pick(1), T::StepPick),
    (Step::Pick(3), T::StepBox),
    (Step::Gather(Good::Wood), T::StepChop),
    (Step::Train(Kind::Settler, 7), T::StepSettler),
    // Ici, le gibier est en vue dès le début.
    (Step::Hunt, T::StepHunt),
    (Step::Scout, T::StepScout),
    (Step::Build(Make::Hut), T::StepHut),
    (Step::Build(Make::Field), T::StepField),
    (Step::Fill(Make::Field), T::StepStaff),
    (Step::Build(Make::Workshop), T::StepWorkshop),
    (Step::Gather(Good::Stone), T::StepStone),
    (Step::Build(Make::Smelter), T::StepSmelter),
    (Step::Gather(Good::Ore), T::StepOre),
    (Step::Build(Make::Barracks), T::StepBarracks),
    (Step::Train(Kind::Warrior, 3), T::StepWarriors),
    (Step::Attack, T::StepAttack),
    (Step::Winter, T::StepWinter),
    (Step::Win, T::StepWin),
];
/// Le temps de voir que c'est fait, et celui de lire le mot de la fin.
const CHEER: f32 = 1.5;
const FAREWELL: f32 = 12.0;
/// Le chemin de la vue, en cases, et le tour de molette qui montrent que l'on a compris.
const STROLL: f32 = 8.0;
const TURN: f32 = 0.25;
/// En centièmes de l'île : assez pour ne plus avoir à dire comment on la découvre.
const SEEN: usize = 40;

/// L'école : une île calme, un pré où tout est à portée, et derrière le bois un voisin qui ne fait rien.
pub fn school() -> Setup {
    let rules = Rules { wealth: Wealth::High, fast: true, levels: Level::Easy.into(), bots: 1, ..Rules::default() };
    Setup { rules, ..Setup::new("ECOLE47", MapSize::Small, 2) }
}

pub fn teaches(setup: &Setup) -> bool {
    // Les parties d'école d'avant ne comptaient pas les ordinateurs.
    Setup { rules: Rules { bots: 1, ..setup.rules }, ..setup.clone() } == school()
}

#[derive(Resource, Default)]
pub struct Guide {
    game: u32,
    /// On est à l'école.
    school: bool,
    /// La partie d'école où l'on a fermé la carte.
    hidden: u32,
    /// Ce que l'on a déjà fait des mains : le monde n'en garde pas trace.
    way: f32,
    zoom: f32,
    picked: usize,
    eye: Option<(Vec2, f32)>,
    at: usize,
    /// Où reprendre, une fois l'hiver préparé.
    back: usize,
    /// L'étape est faite, depuis tant de secondes.
    won: Option<f32>,
    /// L'endroit de l'île dont on parle. On le cherche de temps en temps.
    spot: Option<Spot>,
    look: f32,
    /// La place que la carte prend en haut à gauche : les nouvelles se rangent dessous.
    pub tall: f32,
}

/// Un endroit, le rayon et la hauteur de ce qui s'y trouve.
#[derive(Clone, Copy, PartialEq, Debug)]
struct Spot {
    at: Vec2,
    far: f32,
    tall: f32,
}

fn mine(play: &Play) -> impl Iterator<Item = &Unit> {
    play.world.units.iter().filter(|u| u.owner == play.me)
}

fn owned(play: &Play) -> impl Iterator<Item = &Building> {
    play.world.buildings.iter().filter(|b| b.owner == play.me)
}

fn mine_hearth(play: &Play) -> Option<&Building> {
    owned(play).find(|b| b.make == Make::Hearth)
}

/// Le foyer change d'époque.
fn rising(play: &Play) -> bool {
    mine_hearth(play).is_some_and(|b| b.rise.is_some())
}

/// Le foyer adverse que l'on a trouvé, s'il tient encore, pour ce que l'on en sait.
fn rival(play: &Play) -> Option<&Building> {
    play.buildings().find(|b| b.owner != play.me && b.make == Make::Hearth)
}

/// Ceux que l'on a, et ceux que l'on forme.
fn people(play: &Play, kind: Kind) -> usize {
    let coming = owned(play).flat_map(|b| &b.queue).filter(|k| **k == kind).count();
    mine(play).filter(|u| u.kind == kind).count() + coming
}

/// Une bête paisible que l'on voit, la plus proche d'un des siens qui chasse.
fn prey(play: &Play) -> Option<&Beast> {
    let hunters = play.world.units.iter().enumerate().filter(|(_, u)| u.owner == play.me && u.kind == Kind::Hunter);
    hunters.filter_map(|(k, _)| play.world.next_prey(k, false)).find_map(|id| play.beast(id))
}

/// De quoi manger et se chauffer tout un hiver.
fn ready(play: &Play) -> bool {
    let have = &play.world.stock[usize::from(play.me)];
    season::reserves(play).iter().zip(have).all(|(need, have)| have >= need)
}

impl Step {
    fn done(self, play: &Play) -> bool {
        match self {
            // Qui a déjà donné un ordre connaît les gestes.
            Self::Look | Self::Zoom | Self::Pick(_) => mine(play).any(|u| u.task != Task::Idle),
            Self::Gather(good) => {
                let on = |t: &Task| matches!(t, Task::Gather(_, g) if *g == good);
                mine(play).any(|u| on(&u.task) || u.habit.as_ref().is_some_and(on))
            }
            Self::Train(kind, n) => people(play, kind) >= n,
            Self::Scout => {
                let world = &play.world;
                let out = mine(play).any(|u| matches!(u.task, Task::Scout(_)));
                out || world.rules.fog != Fog::Full || world.charted(play.me) >= SEEN
            }
            Self::Hunt => mine(play).any(|u| matches!(u.task, Task::Hunt(_))),
            Self::Build(make) => owned(play).any(|b| b.make == make),
            Self::Fill(make) => owned(play).any(|b| b.make == make && play.world.staff(b.id) >= b.form().seats),
            Self::Study => {
                let mind = play.world.mind(play.me);
                owned(play).any(|b| b.study.is_some()) || Lesson::all().any(|l| mind.knows(l))
            }
            Self::Rise => play.world.age(play.me) > 0,
            Self::Attack => mine(play).any(|u| u.kind.soldier() && matches!(u.task, Task::March(_) | Task::Attack(_))),
            Self::Winter => !play.world.year().cold() || play.world.tick >= FAIR || self.due(play) && ready(play),
            Self::Free => true,
            Self::Win => play.over(),
        }
    }

    /// Le moment d'en parler est venu.
    fn due(self, play: &Play) -> bool {
        match self {
            Self::Winter => play.world.tick + NOTICE >= FAIR,
            Self::Hunt => prey(play).is_some(),
            Self::Build(make) | Self::Fill(make) => play.world.age(play.me) >= make.since(),
            _ => true,
        }
    }

    fn sign(self, play: &Play) -> Sign {
        let photo = |shot: Shot| Sign::Photo(shot, usize::from(play.me));
        match self {
            Self::Look | Self::Zoom => photo(Shot::House(Make::Hearth, play.home(), play.world.age(play.me))),
            Self::Pick(_) => photo(Shot::Folk(Kind::Settler)),
            Self::Gather(good) => Sign::Good(good),
            Self::Train(kind, _) => photo(Shot::Folk(kind)),
            Self::Build(make) | Self::Fill(make) => photo(Shot::House(make, play.home(), play.world.age(play.me))),
            Self::Scout => photo(Shot::Order(Order::Explore)),
            Self::Hunt => photo(Shot::Beast(Species::of(play.home())[0])),
            Self::Study => photo(Shot::Lesson(Lesson::new(0, 0))),
            Self::Rise => photo(Shot::House(Make::Hearth, play.home(), 1)),
            Self::Attack => photo(Shot::Order(Order::Attack)),
            Self::Winter => Token::Long.into(),
            Self::Free => Token::Eon.into(),
            Self::Win => Token::Crown.into(),
        }
    }

    /// Les touches qui font la même chose.
    fn keys(self, map: &Keymap, settings: &Settings) -> Vec<String> {
        let label = |a: Action| map.label(a, settings.lang);
        match self {
            Self::Look => [Action::CameraUp, Action::CameraLeft, Action::CameraDown, Action::CameraRight].map(label).into(),
            Self::Train(kind, _) => vec![about::kind(kind, 0, Biome::Meadow).letter.into()],
            Self::Build(make) => vec![label(Action::Build), about::letter(make).into()],
            Self::Scout => vec![label(Action::Army), label(Action::Explore)],
            Self::Hunt => vec![label(Action::Hunt)],
            Self::Attack => vec![label(Action::Army)],
            _ => vec![],
        }
    }

    /// L'endroit de l'île où cela se passe, si on le connaît.
    fn spot(self, play: &Play) -> Option<Spot> {
        let world = &play.world;
        let home = mine_hearth(play)?;
        let house = |b: &Building| Spot {
            at: place(&world.map, b.x, b.z),
            far: radius(b.make) + 0.25,
            tall: tall(b.make, b.ground, b.age),
        };
        match self {
            Self::Gather(good) => {
                let grid = world.land.grid();
                let cells = (0..world.land.left.len()).filter(|c| world.land.good(*c) == Some(good)).map(|c| grid.center(c));
                let far = |(x, z): (i32, i32)| i64::from(x - home.x).pow(2) + i64::from(z - home.z).pow(2);
                let (x, z) = cells.filter(|(x, z)| play.knows(*x, *z)).min_by_key(|at| far(*at))?;
                Some(Spot { at: place(&world.map, x, z), far: 0.85, tall: if good == Good::Wood { 2.6 } else { 1.4 } })
            }
            Self::Train(kind, _) => owned(play).find(|b| b.done() && b.make.plan().trains.contains(&kind)).map(house),
            Self::Fill(make) => owned(play).find(|b| b.make == make).map(house),
            Self::Study => owned(play).find(|b| b.make == Make::Lore && b.done()).map(house),
            Self::Rise => Some(house(home)),
            Self::Hunt => {
                let b = prey(play)?;
                Some(Spot { at: place(&world.map, b.x, b.z), far: wild::girth(b) + 0.35, tall: 1.4 })
            }
            Self::Attack | Self::Win => rival(play).map(house),
            Self::Look | Self::Zoom | Self::Pick(_) | Self::Scout | Self::Build(_) | Self::Winter | Self::Free => None,
        }
    }
}

impl Guide {
    fn steps(&self) -> &'static [(Step, T)] {
        if self.school { &LESSON } else { &STEPS }
    }

    /// La place de l'étape de l'hiver, l'avant-dernière.
    fn winter(&self) -> usize {
        self.steps().len() - 2
    }

    fn step(&self) -> (Step, T) {
        self.steps()[self.at]
    }

    /// Ce que l'on demande est encore dans la brume : il faut d'abord explorer.
    fn lost(&self) -> bool {
        let far = matches!(self.step().0, Step::Gather(_) | Step::Hunt | Step::Attack | Step::Win);
        far && self.spot.is_none() && self.won.is_none()
    }

    /// Fait de ses mains, ou lu dans le monde.
    fn done(&self, step: Step, play: &Play) -> bool {
        let hands = match step {
            Step::Look => self.way >= STROLL,
            Step::Zoom => self.zoom >= TURN,
            Step::Pick(n) => self.picked >= n,
            _ => false,
        };
        hands || step.done(play)
    }

    /// Regarde les mains. La vue qui arrive sur l'île ne compte pas.
    fn watch(&mut self, play: &Play, eye: &Eye, picked: &Picked) {
        let now = eye.playing.then_some((eye.to, eye.to_far));
        if let (Some((at, far)), Some((to, to_far))) = (self.eye, now) {
            self.way += at.distance(to);
            self.zoom += (to_far / far).ln().abs();
        }
        self.eye = now;
        let settlers = mine(play).filter(|u| u.kind == Kind::Settler && picked.units.contains(&u.id)).count();
        self.picked = self.picked.max(settlers);
    }

    /// Montre-t-on déjà quelque chose à cet endroit ?
    pub fn shows(&self, at: Vec2) -> bool {
        self.spot.is_some_and(|spot| spot.at.distance(at) < 0.1)
    }

    /// Le bouton qu'il faudrait presser maintenant.
    pub fn lure(&self, play: &Play, picked: &Picked) -> Option<Do> {
        if self.game == 0 || self.won.is_some() {
            return None;
        }
        let face = picked.face(play);
        // Choisir ses soldats d'abord, leur dire quoi faire ensuite.
        let army = |what: Do| Some(if face.is_none() { Do::Army } else { what });
        match (self.step().0, picked.mode) {
            (Step::Scout, Mode::None) => army(Do::Explore),
            (_, Mode::None) if self.lost() => {
                let out = mine(play).any(|u| matches!(u.task, Task::Scout(_)));
                army(Do::Explore).filter(|_| !out)
            }
            (Step::Hunt, Mode::None) if face == Some(Face::Folk(Kind::Hunter, None)) => Some(Do::Hunt),
            (Step::Build(_), Mode::None) => Some(Do::Build),
            (Step::Build(make), Mode::Build) => Some(Do::Place(make)),
            (Step::Train(kind, _), Mode::None) => Some(Do::Train(kind)),
            (Step::Fill(make), Mode::None) if face == Some(Face::House(make)) => Some(Do::Staff(None)),
            (Step::Study, Mode::None) => mind::first(play, picked),
            (Step::Rise, Mode::None) => Some(Do::Ascend),
            // Le reste se fait d'un clic droit, là où la flèche le montre.
            (Step::Attack, Mode::None) if face.is_none() => Some(Do::Army),
            _ => None,
        }
    }
}

fn follow(
    time: Res<Time<Real>>,
    session: Res<Session>,
    (eye, picked): (Res<Eye>, Res<Picked>),
    mut settings: ResMut<Settings>,
    mut guide: ResMut<Guide>,
    mut sound: Sound,
) {
    let school = |play: &Play| !play.online() && teaches(&play.world.map.setup);
    if !settings.learned && session.play.as_ref().is_some_and(|play| school(play) && play.end() == Some(true)) {
        settings.learned = true;
    }
    let (fresh, hidden) = (guide.game != session.games, guide.hidden == session.games);
    let shown = |play: &&Play| play.lives() && if school(play) { !hidden } else { settings.guide };
    let Some(play) = session.play.as_ref().filter(shown) else {
        if guide.game != 0 {
            *guide = Guide { hidden: guide.hidden, ..default() };
        }
        return;
    };
    let guide = &mut *guide;
    if fresh {
        *guide = Guide { game: session.games, school: school(play), ..default() };
    }
    guide.watch(play, &eye, &picked);
    // Ce que l'on a déjà fait de soi-même ne s'explique plus.
    let (last, winter) = (guide.steps().len() - 1, guide.winter());
    let wanted = |guide: &Guide, k: usize| guide.steps()[k].0.due(play) && !guide.done(guide.steps()[k].0, play);
    let ahead = |guide: &Guide, at: usize| (at..last).find(|k| wanted(guide, *k)).unwrap_or(last);
    if fresh {
        // Une partie reprise reprend après le dernier bâtiment demandé : inutile de reparler de ce qui l'a précédé.
        let built = |(step, _): &(Step, T)| matches!(step, Step::Build(_)) && step.done(play);
        guide.at = ahead(guide, guide.steps().iter().rposition(built).map_or(0, |k| k + 1));
    }
    if guide.at < winter && guide.won.is_none() && wanted(guide, winter) {
        *guide = Guide { at: winter, back: guide.at, look: 0.0, spot: None, ..*guide };
    }
    let (step, _) = guide.step();
    let done = guide.done(step, play);
    let dt = time.delta_secs();
    match &mut guide.won {
        // L'hiver est là avant que l'on soit prêt : on passe à la suite, sans fêter.
        None if step == Step::Winter && done && !ready(play) => guide.won = Some(CHEER),
        None if done => {
            guide.won = Some(0.0);
            if step != Step::Free {
                sound.play(Noise::Ready);
            }
        }
        None => {}
        Some(age) => {
            *age += dt;
            if step == Step::Free && *age > FAREWELL {
                settings.guide = false;
            } else if step != Step::Free && *age > CHEER {
                let from = if step == Step::Winter { guide.back } else { guide.at };
                *guide = Guide { at: ahead(guide, from), look: 0.0, won: None, spot: None, ..*guide };
            }
        }
    }
    guide.look -= dt;
    if guide.look <= 0.0 {
        guide.look = 0.5;
        guide.spot = guide.step().0.spot(play);
    }
}

/// Un cercle qui respire, là où il faut cliquer.
fn point(
    time: Res<Time<Real>>,
    session: Res<Session>,
    (isle, picked, guide): (Res<Isle>, Res<Picked>, Res<Guide>),
    mut marks: ResMut<Marks>,
    camera: Query<&Transform, With<Lens>>,
) {
    let (Some(play), Some(relief), Ok(camera)) = (&session.play, &isle.relief, camera.single()) else { return };
    if guide.game == 0 || guide.won.is_some() || play.paused {
        return;
    }
    let wave = (time.elapsed_secs() / 1.1 * TAU).sin();
    let breath = 1.0 + 0.09 * wave;
    let mut ring = |who: &dyn Fn(Kind) -> bool| {
        if !picked.units.iter().filter_map(|id| play.unit(*id)).any(|u| who(u.kind)) {
            for u in mine(play).filter(|u| who(u.kind)) {
                marks.ring(relief, seen(play, u), 0.4 * breath, Ink::Warn);
            }
            return true;
        }
        false
    };
    match guide.step().0 {
        // D'abord des gens, ensuite ce qu'ils récoltent.
        step if step == Step::Scout || guide.lost() => _ = ring(&Kind::soldier),
        Step::Pick(_) => {
            for u in mine(play).filter(|u| u.kind == Kind::Settler && !picked.units.contains(&u.id)) {
                marks.ring(relief, seen(play, u), 0.4 * breath, Ink::Warn);
            }
        }
        Step::Gather(_) | Step::Fill(_) if ring(&|k| k == Kind::Settler) => {}
        Step::Hunt if ring(&|k| k == Kind::Hunter) => {}
        Step::Train(kind, _) if matches!(picked.face(play), Some(Face::House(m)) if m.plan().trains.contains(&kind)) => {}
        _ => {
            if let Some(Spot { at, far, tall }) = guide.spot {
                marks.circle(relief, at, far * breath, Ink::Warn);
                let up = relief.floor(at) + tall + 0.7 + 0.14 * wave;
                marks.pointer(camera, vec3(at.x, up, at.y), 0.5, Ink::Warn);
            }
        }
    }
}

#[derive(Component)]
struct Card;

#[derive(Component, Clone, Copy, Debug)]
enum Act {
    Visit(Vec2),
    Hide,
}

fn act(on: On<Activate>, acts: Query<&Act>, mut eye: ResMut<Eye>, mut settings: ResMut<Settings>, mut guide: ResMut<Guide>) {
    match acts.get(on.entity) {
        Ok(Act::Visit(at)) => eye.go(*at),
        Ok(Act::Hide) if guide.school => guide.hidden = guide.game,
        Ok(Act::Hide) => settings.guide = false,
        Err(_) => {}
    }
}

#[allow(clippy::too_many_arguments)]
fn card(
    mut commands: Commands,
    (look, studio, settings, map): (Res<Look>, Res<Studio>, Res<Settings>, Res<Keymap>),
    session: Res<Session>,
    (guide, eye): (Res<Guide>, Res<Eye>),
    old: Query<Entity, With<Card>>,
    mut last: Local<Option<String>>,
) {
    let play = session.play.as_ref().filter(|_| guide.game != 0);
    let ((step, text), lang) = (guide.step(), settings.lang);
    let lost = guide.lost();
    let text = match (step, play) {
        (Step::Gather(good), _) if lost => lang.with(T::StepSeek, lang.get(about::good(good)).to_lowercase()),
        (Step::Hunt, _) if lost => lang.with(T::StepSeek, lang.get(about::good(Good::Food)).to_lowercase()),
        _ if lost => lang.get(T::StepFind).into(),
        // Le même bâtiment n'a pas le même nom partout.
        (Step::Build(make), Some(play)) => {
            lang.with(text, lang.get(about::make(make, play.home(), play.world.age(play.me)).name).to_lowercase())
        }
        (Step::Rise, Some(play)) if rising(play) => lang.get(T::StepRising).into(),
        _ => lang.get(text).into(),
    };
    // Ce qu'il manque pour le payer, et combien on en a déjà formé.
    let lacks = play.map_or(vec![], |play| {
        let cost: Stock = match step {
            Step::Build(make) => make.price(play.home(), play.world.age(play.me)),
            Step::Rise if rising(play) => Make::Factory.price(play.home(), 1),
            Step::Rise => mine_hearth(play).map_or([0; GOODS], |b| b.ascent(1)),
            Step::Train(kind, _) => kind.trade().cost,
            Step::Winter => season::reserves(play),
            _ => return vec![],
        };
        let have = &play.world.stock[usize::from(play.me)];
        Good::ALL.into_iter().filter(|g| have[*g as usize] < cost[*g as usize]).map(|g| (g, cost[g as usize])).collect()
    });
    let count = play.and_then(|play| match step {
        Step::Train(kind, n) if kind.soldier() => Some(format!("{} / {n}", people(play, kind).min(n))),
        _ => None,
    });
    // Ce que l'on montre, et par quelles touches : explorer d'abord, s'il le faut.
    let how = if lost { Step::Scout } else { step };
    let keys = how.keys(&map, &settings);
    let won = guide.won.is_some() && step != Step::Free;
    // Hors de l'écran : le bouton qui y mène s'allume.
    let far = guide.spot.is_some_and(|spot| spot.at.distance(eye.to) > eye.to_far * 0.6);
    let state = play.map(|_| {
        format!("{}{won}{text}{:?}{:?}{lacks:?}{count:?}{keys:?}{far}", guide.at, (look.age, studio.prints), guide.spot)
    });
    if *last == state {
        return;
    }
    *last = state;
    old.iter().for_each(|e| commands.entity(e).despawn());
    let Some(play) = play else { return };
    let node = Node {
        position_type: PositionType::Absolute,
        left: px(20),
        top: px(UNDER),
        width: px(372),
        padding: UiRect::new(px(14), px(10), px(10), px(12)),
        align_items: AlignItems::FlexStart,
        ..row(13.0)
    };
    commands.spawn((Card, look.panel(node))).with_children(|p| {
        let frame = Node { width: px(58), height: px(58), justify_content: JustifyContent::Center, flex_shrink: 0.0, ..row(0.0) };
        p.spawn((frame, Pickable::IGNORE)).with_children(|p| match how.sign(play) {
            _ if won => {
                p.spawn(look.icon(Icon::Check, 40.0, GOOD));
            }
            sign => draw(p, &studio, sign, 58.0),
        });
        let body = Node { flex_grow: 1.0, flex_basis: px(0), ..column(5.0) };
        p.spawn((body, Pickable::IGNORE)).with_children(|p| {
            p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn(look.strong(lang.get(if guide.school { T::School } else { T::FirstSteps }), 14.0, look.accent()));
                if guide.at < guide.winter() {
                    p.spawn(look.text(&format!("{} / {}", guide.at + 1, guide.winter()), 14.0, SOFT));
                }
                p.spawn((Node { flex_grow: 1.0, ..default() }, Pickable::IGNORE));
                let small = Node { width: px(28), height: px(26), ..default() };
                if let Some(Spot { at, .. }) = guide.spot.filter(|_| !won) {
                    p.spawn(look.button(small.clone(), look.choice(far), Act::Visit(at))).with_children(|p| {
                        p.spawn(look.icon(Icon::All, 15.0, INK));
                    });
                }
                p.spawn(look.button(small, look.quiet(), Act::Hide)).with_children(|p| {
                    p.spawn(look.icon(Icon::Close, 14.0, INK));
                });
            });
            p.spawn(look.strong(&text, 17.0, if won { SOFT } else { INK }));
            if won || keys.is_empty() && lacks.is_empty() && count.is_none() {
                return;
            }
            p.spawn((row(6.0), Pickable::IGNORE)).with_children(|p| {
                keys.iter().for_each(|k| key(p, &look, k));
                p.spawn((Node { width: px(4), ..default() }, Pickable::IGNORE));
                if let Some(count) = &count {
                    p.spawn(look.strong(count, 15.0, INK));
                }
                for (k, (good, n)) in lacks.iter().enumerate() {
                    if k == 0 {
                        p.spawn(look.text(lang.get(T::StepLacks), 15.0, SOFT));
                    }
                    p.spawn(studio.good(*good, 24.0));
                    p.spawn(look.strong(&n.to_string(), 15.0, BAD));
                }
            });
        });
    });
}

fn measure(cards: Query<&ComputedNode, With<Card>>, mut guide: ResMut<Guide>) {
    let tall = cards.iter().map(|n| (n.size().y * n.inverse_scale_factor()).round() + 10.0).fold(0.0, f32::max);
    if guide.tall != tall {
        guide.tall = tall;
    }
}

pub struct GuidePlugin;

impl Plugin for GuidePlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Guide>()
            .add_observer(act)
            .add_systems(Update, ((follow, card, point).chain().after(Hand).before(Steered).run_if(live), measure));
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::bot::Bot;
    use sim::{Biome, GameMap, Temper};

    use super::*;

    /// L'ordinateur joue pour nous : aucune étape n'est déjà faite au départ, et toutes finissent par l'être. Rend le temps
    /// qu'il a fallu, en secondes.
    fn all_done(setup: &Setup, steps: &[(Step, T)]) -> u32 {
        let mut play = Play::new(Arc::new(GameMap::generate(setup)), 0, false);
        play.world.bots = vec![Bot::new(0, Level::Normal)];
        assert!(steps.iter().all(|(step, _)| !step.done(&play)));
        let mut left: Vec<Step> = steps.iter().map(|(step, _)| *step).collect();
        for _ in 0..1000 {
            play.skip(1.5);
            left.retain(|step| !step.done(&play));
            if left.is_empty() {
                break;
            }
        }
        assert_eq!(left, []);
        play.seconds()
    }

    #[test]
    fn every_step_gets_done() {
        all_done(&Setup::new("MARMOTTE", MapSize::Small, 2), &STEPS[..STEPS.len() - 1]);
    }

    #[test]
    fn the_lesson_ends_with_a_victory() {
        let setup = school();
        let map = GameMap::generate(&setup);
        assert!(setup.valid() && teaches(&setup));
        assert_eq!((map.home(0), map.temper), (Biome::Meadow, Temper::Calm));
        // Le voisin ne fait rien : c'est à nous d'aller le voir.
        assert!(Play::new(Arc::new(map), 0, false).world.bots.is_empty());
        let time = all_done(&setup, &LESSON);
        assert!(time < 20 * 60, "{time} s");
    }
}
