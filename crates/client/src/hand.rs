//! La main : choisir, ordonner et poser des bâtiments, à la souris comme au clavier.
//!
//! Boutons et raccourcis passent par le même message, `Ask` : ce que l'un sait faire, l'autre aussi.

use std::f32::consts::TAU;

use bevy::ecs::system::SystemParam;
use bevy::input::mouse::AccumulatedMouseScroll;
use bevy::prelude::*;
use bevy::window::{CursorIcon, PrimaryWindow, SystemCursorIcon};
use sim::fauna::NOBODY;
use sim::sides::PARCEL;
use sim::terrain::Water;
use sim::works::QUEUE_MAX;
use sim::{
    Biome, Building, Command, Creed, Event, Fog, Good, Kind, Lesson, Make, No, Rally, Target, Task, Unit, Wait, Walk,
    World as Sim,
};

use crate::about;
use crate::bustle::{matter, voice};
use crate::camp;
use crate::epoch::{self, Frieze};
use crate::eye::{Eye, Lens, Posed, notches};
use crate::game::{Isle, Play, Session, live};
use crate::guardian;
use crate::herald::Herald;
use crate::hud::Paused;
use crate::keys::{Action, DIGITS, Keys};
use crate::marks::{Ink, Marks};
use crate::mind;
use crate::options::Options;
use crate::port;
use crate::pose;
use crate::relics;
use crate::relief::{Relief, place, unplace};
use crate::renown;
use crate::settings::Settings;
use crate::sound::{Noise, Sound};
use crate::text::T;
use crate::town::{radius, tall};
use crate::trade;
use crate::ui::OverUi;
use crate::units::{between, seen, spot};
use crate::wild;

/// En dessous de ce déplacement, en pixels, c'est un clic et non un cadre.
pub const CLICK: f32 = 6.0;
/// Deux clics, ou deux appels du même groupe, à moins de ce temps.
const TWICE: f32 = 0.35;
/// Deux clics sur l'île à cette distance l'un de l'autre visent le même endroit.
const SAME_SPOT: f32 = 1.5;
/// Le temps de confirmer une démolition.
const SURE: f32 = 3.0;
const PING: f32 = 0.5;
/// Combien de colons partent réparer à chaque demande.
const MENDERS: usize = 3;
/// Un cran de molette, et une pression sur la touche, en 256e de tour.
const NOTCH: i32 = 8;
const PRESS: i32 = 16;
/// Il faut tirer d'autant, en tuiles, pour que le clic tourne au lieu de poser.
const PULL: f32 = 0.45;

#[derive(SystemSet, Clone, PartialEq, Eq, Hash, Debug)]
pub struct Hand;

/// Ce que fera le prochain clic.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Mode {
    #[default]
    None,
    Aim(Walk),
    Repair,
    Rally,
    /// On cherche où envoyer les caravanes.
    Route,
    /// On montre un endroit à ses alliés.
    Call,
    /// La liste des bâtiments est ouverte.
    Build,
    Place(Make),
}

/// Ce que l'on peut demander, d'un bouton ou d'une touche.
#[derive(Component, Clone, Copy, PartialEq, Debug)]
pub enum Do {
    Aim(Walk),
    Repair,
    Rally,
    Build,
    Place(Make),
    /// Revenir en arrière : la visée, la liste des bâtiments.
    Back,
    Stop,
    Hold,
    /// Aller voir tout seuls ce que l'on ne connaît pas.
    Explore,
    Hunt,
    Train(Kind),
    /// Étudier cela, dans la maison choisie ou dans la première qui est libre.
    Study(Lesson),
    /// Ce que notre peuple gardera de l'âge qui finit.
    Creed(Creed),
    /// Relever ou baisser la réserve à laquelle les ateliers s'arrêtent.
    Enough(Good, i32),
    /// Annuler : le dernier que l'on forme, un chantier, une étude, des travaux, ou le bâtiment lui-même.
    Cancel,
    /// Faire passer le foyer à l'époque suivante, où que l'on soit.
    Ascend,
    /// Transformer ce que l'on a choisi.
    Renew,
    /// Ouvrir les vannes des barrages choisis, ou les fermer.
    Sluice(bool),
    /// Que tout suive le foyer sans plus rien demander, ou que cela cesse.
    RenewAll,
    /// Arrêter ces travaux.
    Renounce,
    /// Envoyer quelqu'un travailler là, ou dans le moins occupé des bâtiments choisis.
    Staff(Option<u32>),
    /// Choisir ce bâtiment.
    Show(u32),
    Everyone,
    Army,
    IdleWorker,
    IdleWorkers,
    NextKind,
    Keep(Face),
    /// Rappeler ce groupe ; deux fois de suite, aller le voir.
    Recall(usize),
    Home,
    LastAlert,
    Follow,
    /// Appeler ses alliés quelque part ; envoyer de cette matière à l'un d'eux.
    Call,
    Send(u8, Good),
    /// Montrer où vont les caravanes ; en envoyer là ; choisir ce qu'elles vendent et ce qu'elles rapportent.
    Route,
    Trade(Target),
    Sell(Option<Good>),
    Buy(Option<Good>),
    /// Ce que le navire d'un port rapporte du large.
    Fetch(Option<Good>),
    /// Engager les mercenaires de ce comptoir, ou les garder un contrat de plus.
    Hire(u32),
    /// Choisir ceux que l'on en a ; une seconde fois, aller les voir.
    Band(u32),
}

#[derive(Message)]
pub struct Ask(pub Do);

/// Un clic d'ordre sur la petite carte, là où il tombe sur l'île.
#[derive(Message)]
pub struct Tap(pub Vec2);

/// Une sorte de choses choisies.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Face {
    /// Un métier, et la monture de qui en a une.
    Folk(Kind, Option<Biome>),
    House(Make),
}

impl Face {
    fn of(u: &Unit) -> Self {
        Self::Folk(u.kind, u.steed().map(|_| u.ground))
    }
}

/// Le bâtiment que l'on s'apprête à poser.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Ghost {
    pub make: Make,
    pub x: i32,
    pub z: i32,
    pub no: Option<No>,
    /// Là où l'image en est : elle rejoint sa place et son angle en glissant.
    pub at: Vec2,
    pub angle: f32,
    /// L'endroit que montre la souris.
    pub aim: Vec2,
    /// Le clic est enfoncé : on le tourne.
    pub held: bool,
}

/// Le clic qui pose est enfoncé : le bâtiment ne bouge plus, il se tourne.
#[derive(Clone, Copy)]
struct Anchor {
    spot: (i32, i32),
    from: Vec2,
    pulled: bool,
}

#[derive(Resource)]
pub struct Picked {
    /// Les siens, unités ou bâtiments, jamais les deux.
    pub units: Vec<u32>,
    pub buildings: Vec<u32>,
    /// Ce que l'on regarde seulement : un gisement, quelqu'un d'autre.
    pub look: Option<Target>,
    pub mode: Mode,
    pub ghost: Option<Ghost>,
    /// Le terrain où l'on bâtirait : sous le bâtiment que l'on pose, sinon celui que l'on regarde.
    pub ground: Biome,
    /// D'où part le cadre de sélection, en pixels.
    pub drag: Option<Vec2>,
    /// Ce qui est sous la souris.
    pub over: Option<Target>,
    /// Ou bien la statue de cette légende.
    pub stone: Option<usize>,
    /// Parmi plusieurs sortes, celle dont on montre les ordres.
    focus: usize,
    /// La façade du bâtiment que l'on pose, si la personne l'a tournée elle-même, et la fraction de cran en attente.
    turn: u8,
    turned: bool,
    spin: f32,
    anchor: Option<Anchor>,
    pub groups: [(Vec<u32>, Vec<u32>); 10],
    last: Option<(f32, Target)>,
    /// Où l'on vient d'envoyer quelqu'un, et quand.
    sent: Option<(f32, Vec2)>,
    recalled: Option<(f32, usize)>,
    idle: u32,
    sure: Option<(f32, u32)>,
    follow: Option<Vec2>,
    pings: Vec<(Vec2, f32, Ink)>,
    game: u32,
}

impl Default for Picked {
    fn default() -> Self {
        Self {
            units: Vec::new(),
            buildings: Vec::new(),
            look: None,
            mode: Mode::None,
            ghost: None,
            ground: Biome::Meadow,
            drag: None,
            over: None,
            stone: None,
            focus: 0,
            // La façade vers la personne qui joue.
            turn: 64,
            turned: false,
            spin: 0.0,
            anchor: None,
            groups: Default::default(),
            last: None,
            sent: None,
            recalled: None,
            idle: 0,
            sure: None,
            follow: None,
            pings: Vec::new(),
            game: 0,
        }
    }
}

impl Picked {
    /// Les sortes choisies, avec leur nombre.
    pub fn faces(&self, play: &Play) -> Vec<(Face, usize)> {
        let world = &play.world;
        let folk = |face: Face| self.units.iter().filter_map(|id| world.unit(*id)).filter(|u| Face::of(u) == face).count();
        let house = |m: Make| self.buildings.iter().filter_map(|id| world.building(*id)).filter(|b| b.make == m).count();
        let mounts = |k| Biome::ALL.into_iter().filter(move |_| k == Kind::Rider).map(move |g| Face::Folk(k, Some(g)));
        let folks = Kind::ALL.into_iter().flat_map(|k| std::iter::once(Face::Folk(k, None)).chain(mounts(k)));
        let folks = folks.map(|face| (face, folk(face)));
        let all = folks.chain(Make::ALL.into_iter().map(|m| (Face::House(m), house(m))));
        all.filter(|(_, n)| *n > 0).collect()
    }

    /// Celle dont on montre les ordres.
    pub fn face(&self, play: &Play) -> Option<Face> {
        let faces = self.faces(play);
        faces.get(self.focus % faces.len().max(1)).map(|f| f.0)
    }

    /// Le terrain et l'époque du premier bâtiment choisi de cette sorte.
    pub fn kind_of(&self, play: &Play, make: Make) -> (Biome, u8) {
        let mut all = self.buildings.iter().filter_map(|id| play.world.building(*id));
        all.find(|b| b.make == make).map_or((play.home(), 0), |b| (b.ground, b.age))
    }

    /// Le sol où l'on a formé le premier choisi de ce métier, et l'époque de ses armes.
    pub fn born(&self, play: &Play, kind: Kind) -> (Biome, u8) {
        let mut all = self.units.iter().filter_map(|id| play.world.unit(*id));
        all.find(|u| u.kind == kind).map_or((play.home(), 0), |u| (u.ground, u.age))
    }

    /// Ceux de ce groupe qui sont encore là : des unités, ou des bâtiments s'il n'y a qu'eux.
    fn alive(&self, play: &Play, g: usize) -> (Vec<u32>, Vec<u32>) {
        let (units, buildings) = &self.groups[g];
        let units: Vec<u32> = units.iter().filter(|id| play.world.unit(**id).is_some_and(|u| play.leads(u))).copied().collect();
        let standing = buildings.iter().filter(|id| play.world.building(**id).is_some()).copied();
        let buildings = if units.is_empty() { standing.collect() } else { vec![] };
        (units, buildings)
    }

    pub fn group(&self, play: &Play, g: usize) -> usize {
        let (units, buildings) = self.alive(play, g);
        units.len() + buildings.len()
    }

    fn choose(&mut self, units: Vec<u32>, buildings: Vec<u32>) {
        (self.units, self.buildings, self.look) = (units, buildings, None);
        (self.mode, self.focus, self.follow, self.sure) = (Mode::None, 0, None, None);
    }

    fn settlers<'a>(&'a self, world: &'a Sim) -> impl Iterator<Item = &'a Unit> {
        self.units.iter().filter_map(|id| world.unit(*id)).filter(|u| u.kind == Kind::Settler)
    }

    pub fn soldiers<'a>(&'a self, world: &'a Sim) -> impl Iterator<Item = &'a Unit> {
        self.units.iter().filter_map(|id| world.unit(*id)).filter(|u| u.kind.soldier())
    }

    /// Ceux qui iront bâtir ou réparer là : les colons choisis, sinon les plus proches.
    fn crew(&self, play: &Play, at: (i32, i32), n: usize) -> Vec<u32> {
        let chosen: Vec<u32> = self.settlers(&play.world).map(|u| u.id).collect();
        if chosen.is_empty() { helpers(play, at, n) } else { chosen }
    }

    /// Les bâtiments choisis qui forment ce métier, du moins au plus occupé.
    fn schools<'a>(&self, world: &'a Sim, kind: Kind) -> Vec<&'a Building> {
        let all = self.buildings.iter().filter_map(|id| world.building(*id));
        let mut all: Vec<_> = all.filter(|b| b.done() && b.make.plan().trains.contains(&kind)).collect();
        all.sort_by_key(|b| b.queue.len());
        all
    }

    fn ping(&mut self, at: Vec2, ink: Ink) {
        self.pings.push((at, 0.0, ink));
    }

    fn tidy(&mut self, play: &Play) {
        let world = &play.world;
        self.units.retain(|id| world.unit(*id).is_some_and(|u| play.leads(u)));
        self.buildings.retain(|id| world.building(*id).is_some());
        let there = |on| match on {
            Target::Node(cell) => world.land.left[cell as usize] > 0,
            Target::Beast(id) => play.beast(id).is_some(),
            Target::Unit(id) => play.unit(id).is_some(),
            Target::Post(_) | Target::Ruin(_) => true,
            Target::Giant => play.giant().is_some(),
            Target::Building(_) => play.owner(on).is_some(),
        };
        self.look = self.look.filter(|on| there(*on));
        let folk = |kind: fn(Kind) -> bool| self.units.iter().any(|id| world.unit(*id).is_some_and(|u| kind(u.kind)));
        let keep = match self.mode {
            Mode::Aim(_) => folk(|_| true),
            Mode::Rally => !self.buildings.is_empty(),
            Mode::Route => trade::market(play, self).is_some(),
            _ => true,
        };
        if !keep {
            self.mode = Mode::None;
        }
    }
}

/// Les colons les plus proches, de préférence sans travail. Ceux qui ont déjà un marteau en main y restent.
fn helpers(play: &Play, (x, z): (i32, i32), n: usize) -> Vec<u32> {
    let far = |u: &Unit| {
        let away = sim::math::length(u.x - x, u.z - z);
        (if u.idle() { away } else { away * 3 + 8 * sim::grid::HEX }, u.id)
    };
    let free = play.world.units.iter().filter(|u| u.owner == play.me && u.kind == Kind::Settler);
    let mut free: Vec<_> = free.filter(|u| !matches!(u.task, Task::Build(_) | Task::Mend(_))).map(far).collect();
    free.sort_unstable();
    free.into_iter().take(n).map(|(_, id)| id).collect()
}

/// Reste-t-il là une place où il serait utile de travailler maintenant ?
pub fn vacant(play: &Play, b: &Building) -> bool {
    let world = &play.world;
    let useful = b.recipe().is_some_and(|r| r.gives.0.current(world.age(play.me)));
    b.owner == play.me && b.open() && useful && !world.asleep(b) && world.staff(b.id) < b.form().seats
}

/// Une orientation de la simulation, telle que la tourne un modèle dont la façade regarde vers +z.
pub fn facing(turn: u8) -> f32 {
    TAU / 4.0 - f32::from(turn) / 256.0 * TAU
}

pub fn turn_to(way: Vec2) -> u8 {
    (way.y.atan2(way.x) / TAU * 256.0).round().rem_euclid(256.0) as u8
}

/// Ce que ce rayon touche : quelqu'un, puis un bâtiment, puis ce qui se récolte.
fn under(play: &Play, relief: &Relief, ray: Ray3d) -> Option<Target> {
    let (world, from, way) = (&play.world, ray.origin, *ray.direction);
    let far = |p: Vec3| (p - from).cross(way).length();
    let near = play.crowd().filter_map(|u| {
        let p = seen(play, u);
        let foot = relief.floor(p);
        let (wide, high) = match u.kind {
            Kind::Caravan | Kind::Engine => (0.6, 1.0),
            Kind::Rider => (0.45, 1.8),
            _ => (0.34, 1.0),
        };
        let gap = (1..5).map(|k| far(vec3(p.x, foot + k as f32 * 0.2 * high, p.y))).fold(f32::MAX, f32::min);
        // Qui attend devant son feu mène à son comptoir : c'est là qu'on l'engage.
        let camp = u.hire.filter(|_| u.owner == NOBODY).map(|h| Target::Post(h.post));
        (gap < wide).then_some((gap / wide, camp.unwrap_or(Target::Unit(u.id))))
    });
    if let Some((_, on)) = near.min_by(|a, b| a.0.total_cmp(&b.0)) {
        return Some(on);
    }
    // Une bête est une boule, un peu plus large qu'elle : elle bouge.
    let near = play.beasts().filter_map(|b| {
        let (p, r) = (between(play, b.id, (b.x, b.z)), wild::girth(b));
        let gap = far(vec3(p.x, relief.floor(p) + r * 0.8, p.y)) - r;
        (gap < 0.12).then_some((gap, b.id))
    });
    if let Some((_, id)) = near.min_by(|a, b| a.0.total_cmp(&b.0)) {
        return Some(Target::Beast(id));
    }
    // Un bâtiment est un cylindre ; on garde le premier que le rayon traverse.
    let houses = play.buildings().map(|b| (Target::Building(b.id), (b.x, b.z), radius(b.make), tall(b.make, b.ground, b.age)));
    let posts = trade::posts(play).map(|(k, p)| (Target::Post(k), (p.x, p.z), trade::radius(), trade::TALL));
    // Tous les murs d'un village mènent au même.
    let ruins = relics::ruins(play)
        .flat_map(|(k, r)| r.stones.iter().map(move |s| (Target::Ruin(k), (s.x, s.z), radius(s.make), relics::TALL)));
    let hit = houses.chain(posts).chain(ruins).chain(guardian::body(play)).filter_map(|(on, (x, z), wide, high)| {
        let (p, r) = (place(&world.map, x, z), wide * 0.92);
        let foot = relief.ground(p);
        let (o, d) = (from.xz() - p, way.xz());
        let (a, half, c) = (d.length_squared(), o.dot(d), o.length_squared() - r * r);
        let root = half * half - a * c;
        if root < 0.0 {
            return None;
        }
        let sides = [(-half - root.sqrt()) / a, (-half + root.sqrt()) / a];
        let heights = [(foot + high - from.y) / way.y, (foot - from.y) / way.y];
        let (first, last) = (sides[0].max(heights[0]), sides[1].min(heights[1]));
        (first < last).then_some((first, on))
    });
    if let Some((_, on)) = hit.min_by(|a, b| a.0.total_cmp(&b.0)) {
        return Some(on);
    }
    // Un navire, ou son quai, mène à son port.
    let near = port::spots(play, relief).into_iter().map(|(id, p)| (far(vec3(p.x, 0.5, p.y)), id));
    if let Some((_, id)) = near.filter(|(gap, _)| *gap < 1.0).min_by(|a, b| a.0.total_cmp(&b.0)) {
        return Some(Target::Building(id));
    }
    // Un arbre se touche par son feuillage : on descend le long du rayon jusqu'au sol.
    let ground = relief.hit(ray)?;
    let end = vec3(ground.x, relief.floor(ground), ground.y).distance(from);
    (0..=12).rev().find_map(|k| {
        let p = from + way * (end - k as f32 * 0.16);
        let (x, z) = unplace(&world.map, p.xz());
        let cell = world.land.cell(x, z)?;
        let top = if world.land.good(cell)? == Good::Wood { 1.35 } else { 0.8 };
        let (cx, cz) = world.land.grid().center(cell);
        let near = place(&world.map, cx, cz).distance(p.xz()) < 0.85 && play.knows(cx, cz);
        (near && p.y - relief.floor(p.xz()) < top).then_some(Target::Node(cell as u32))
    })
}

/// Un seul répond pour tous ceux-là : quelqu'un du métier le plus nombreux.
fn reply<'a>(play: &Play, ids: impl Iterator<Item = &'a u32>, order: bool, sound: &mut Sound) {
    let all: Vec<&Unit> = ids.filter_map(|id| play.world.unit(*id)).collect();
    let many = |u: &Unit| all.iter().filter(|o| o.kind == u.kind).count();
    if let Some(u) = all.iter().max_by_key(|u| (many(u), u.id)) {
        sound.answer(voice(u.kind), order, u.id, seen(play, u));
    }
}

/// Ceux à qui l'on vient de donner ces ordres le disent.
fn agree(play: &Play, orders: &[Command], sound: &mut Sound) {
    let units = orders.iter().filter_map(|order| match order {
        Command::Move { units, .. } | Command::Use { units, .. } | Command::Build { units, .. } => Some(units),
        Command::Stop { units } | Command::Hold { units } | Command::Scout { units, .. } => Some(units),
        _ => None,
    });
    reply(play, units.flatten(), true, sound);
}

/// Ceux que l'on vient de choisir le disent aussi, une maison à sa façon.
fn greet(session: Res<Session>, picked: Res<Picked>, mut was: Local<(Vec<u32>, Vec<u32>)>, mut sound: Sound) {
    if (&was.0, &was.1) == (&picked.units, &picked.buildings) {
        return;
    }
    if let Some(play) = &session.play {
        let new = |id: &&u32| !was.0.contains(id);
        reply(play, picked.units.iter().filter(new), false, &mut sound);
        let house = picked.buildings.iter().find(|id| !was.1.contains(id)).and_then(|id| play.world.building(*id));
        if let Some(b) = house {
            sound.answer(matter(b), false, b.id, place(&play.world.map, b.x, b.z));
        }
    }
    *was = (picked.units.clone(), picked.buildings.clone());
}

/// La fenêtre et la caméra, pour passer de l'écran à l'île et retour.
#[derive(SystemParam)]
struct View<'w, 's> {
    isle: Res<'w, Isle>,
    window: Query<'w, 's, (Entity, &'static Window), With<PrimaryWindow>>,
    camera: Query<'w, 's, (&'static Camera, &'static GlobalTransform), With<Lens>>,
}

impl View<'_, '_> {
    fn cursor(&self) -> Option<Vec2> {
        self.window.single().ok()?.1.cursor_position()
    }

    fn ray(&self, at: Vec2) -> Option<Ray3d> {
        let (camera, from) = self.camera.single().ok()?;
        camera.viewport_to_world(from, at).ok()
    }

    /// Où ce point de l'île est vu, à cette hauteur au-dessus du sol.
    fn screen(&self, at: Vec2, up: f32) -> Option<Vec2> {
        let (camera, from) = self.camera.single().ok()?;
        let y = self.isle.relief.as_ref()?.floor(at) + up;
        camera.world_to_viewport(from, vec3(at.x, y, at.y)).ok()
    }

    fn screen_area(&self) -> Rect {
        Rect::from_corners(Vec2::ZERO, self.window.single().map_or(Vec2::ZERO, |w| w.1.size()))
    }
}

/// L'ordre que donne un clic droit à cet endroit, et la couleur dont on le marque.
fn order(play: &Play, picked: &Picked, at: Vec2, on: Option<Target>, after: bool) -> Option<(Command, Ink)> {
    let (x, z) = unplace(&play.world.map, at);
    if let Some((market, to)) = trade::market(play, picked).zip(on.filter(|on| trade::trades(play, *on))) {
        return Some((trade::send(market, to), Ink::Good));
    }
    if picked.units.is_empty() {
        let trains = |id: &&u32| play.world.building(**id).is_some_and(Building::rallies);
        let buildings: Vec<u32> = picked.buildings.iter().filter(trains).copied().collect();
        let on = on.filter(|on| !matches!(on, Target::Unit(_) | Target::Beast(_) | Target::Giant));
        return (!buildings.is_empty()).then_some((Command::Rally { buildings, to: Rally { x, z, on } }, Ink::White));
    }
    let units = picked.units.clone();
    // Là où tout est fouillé, il ne reste qu'à venir.
    let spent = |k: u32| play.world.ruins.get(k as usize).is_none_or(|r| r.left == 0);
    let on = on.filter(|on| !matches!(on, Target::Ruin(k) if spent(*k)));
    let foe = on.and_then(|on| play.owner(on)).is_some_and(|owner| !play.ours(owner));
    Some(match on.filter(|on| foe || !matches!(on, Target::Unit(_))) {
        Some(on) => {
            (Command::Use { units, on, after }, if foe || guardian::duel(play, picked, on) { Ink::Bad } else { Ink::Good })
        }
        None => (Command::Move { units, x, z, how: Walk::Go, after }, Ink::Good),
    })
}

/// Ce que l'on demande de récolter à ses colons, et qui attend son époque.
fn early(play: &Play, picked: &Picked) -> Option<Good> {
    let Some(Target::Node(cell)) = picked.over else { return None };
    let good = play.world.land.good(cell as usize)?;
    let settler = |id: &u32| play.unit(*id).is_some_and(|u| u.kind == Kind::Settler);
    (good.age() > play.world.age(play.me) && picked.units.iter().any(settler)).then_some(good)
}

/// Les touches deviennent des demandes.
fn listen(
    keys: Keys,
    session: Res<Session>,
    (paused, options): (Res<Paused>, Res<Options>),
    picked: Res<Picked>,
    mut asks: MessageWriter<Ask>,
) {
    if session.play.is_none() || paused.0 || options.0 {
        return;
    }
    // Les lettres des listes passent avant les autres : elles n'y valent que là.
    if matches!(picked.mode, Mode::Build | Mode::Place(_)) && !keys.just(Action::Turn) {
        if let Some(make) = Make::BUILDABLE.into_iter().find(|m| keys.letter(about::letter(*m))) {
            asks.write(Ask(Do::Place(make)));
            return;
        }
    } else if let Some(play) = &session.play
        && let Some(kind) = Kind::ALL.into_iter().find(|k| {
            // Une lettre ne vaut que là où l'on forme ceux qu'elle appelle.
            !picked.schools(&play.world, *k).is_empty() && keys.letter(about::kind(*k, 0, play.home()).letter)
        })
    {
        asks.write(Ask(Do::Train(kind)));
        return;
    }
    let world = session.play.as_ref().map(|play| &play.world);
    let hearth = |id: &u32| world.and_then(|w| w.building(*id)).is_some_and(|b| b.make == Make::Hearth);
    // Sans bâtiment choisi, le foyer d'abord, s'il est prêt.
    let ready = |play: &Play| epoch::hearth(play).is_some_and(|b| play.world.may_rise(b).is_ok());
    let first = picked.buildings.is_empty() && session.play.as_ref().is_some_and(ready);
    let rise = match () {
        () if first || picked.buildings.iter().any(hearth) => Do::Ascend,
        () if picked.buildings.is_empty() => Do::RenewAll,
        () => Do::Renew,
    };
    // Un barrage choisi : la même touche ouvre et ferme ses vannes.
    let dams = || picked.buildings.iter().filter_map(|id| world?.building(*id)?.dam.as_ref());
    let hold = if dams().next().is_some() { Do::Sluice(!dams().any(|d| d.open)) } else { Do::Hold };
    for (action, what) in [
        (Action::Rise, rise),
        (Action::Attack, Do::Aim(Walk::March)),
        (Action::Move, Do::Aim(Walk::Go)),
        (Action::Patrol, Do::Aim(Walk::Patrol)),
        (Action::Stop, Do::Stop),
        (Action::Hold, hold),
        (Action::Explore, Do::Explore),
        (Action::Hunt, Do::Hunt),
        (Action::Build, Do::Build),
        (Action::Repair, Do::Repair),
        (Action::Rally, Do::Rally),
        (Action::Cancel, Do::Cancel),
        (Action::Everyone, Do::Everyone),
        (Action::Army, Do::Army),
        (Action::IdleWorker, Do::IdleWorker),
        (Action::IdleWorkers, Do::IdleWorkers),
        (Action::NextKind, Do::NextKind),
        (Action::Home, Do::Home),
        (Action::LastAlert, Do::LastAlert),
        (Action::Follow, Do::Follow),
        (Action::Call, Do::Call),
    ] {
        if keys.just(action) {
            asks.write(Ask(what));
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn obey(
    time: Res<Time<Real>>,
    keys: Keys,
    settings: Res<Settings>,
    mut asks: MessageReader<Ask>,
    (mut session, mut picked): (ResMut<Session>, ResMut<Picked>),
    (mut eye, mut herald, frieze): (ResMut<Eye>, ResMut<Herald>, Res<Frieze>),
    mut sound: Sound,
) {
    let (now, lang) = (time.elapsed_secs(), settings.lang);
    for Ask(what) in asks.read() {
        let Some(play) = &session.play else { continue };
        let (world, me) = (&play.world, play.me);
        let units = picked.units.clone();
        let mine = |test: &dyn Fn(&Unit) -> bool| -> Vec<u32> {
            world.units.iter().filter(|u| play.leads(u) && test(u)).map(|u| u.id).collect()
        };
        let idle = |u: &Unit| u.kind == Kind::Settler && u.idle();
        let mut orders = Vec::new();
        // Redemander la même visée l'annule.
        let toggle = |mode: Mode| if picked.mode == mode { Mode::None } else { mode };
        let what = if *what == Do::Rally { trade::rally(play, &picked).unwrap_or(*what) } else { *what };
        match what {
            Do::Aim(how) if !units.is_empty() => picked.mode = toggle(Mode::Aim(how)),
            Do::Repair => {
                let hurt = picked.buildings.iter().filter_map(|id| world.building(*id)).filter(|b| b.hurt());
                let hurt: Vec<_> = hurt.map(|b| (b.id, b.x, b.z)).collect();
                if hurt.is_empty() {
                    picked.mode = toggle(Mode::Repair);
                }
                let mut sent = Vec::new();
                for (id, x, z) in hurt {
                    let near = helpers(play, (x, z), MENDERS + sent.len()).into_iter().filter(|u| !sent.contains(u));
                    let units: Vec<u32> = near.take(MENDERS).collect();
                    if units.is_empty() {
                        herald.refuse(lang.get(T::NoHands).into());
                        break;
                    }
                    sent.extend(&units);
                    orders.push(Command::Use { units, on: Target::Building(id), after: false });
                    picked.ping(place(&world.map, x, z), Ink::Good);
                }
            }
            Do::Rally if picked.buildings.iter().filter_map(|id| world.building(*id)).any(Building::rallies) => {
                picked.mode = toggle(Mode::Rally);
            }
            Do::Build => picked.mode = toggle(Mode::Build),
            Do::Place(make) => match world.knows(me, make) {
                Err(no) => herald.refuse(about::no(no, lang, world.age(me))),
                // Ce qui est trop cher ici ne l'est peut-être pas un peu plus loin.
                Ok(()) if !Biome::ALL.iter().any(|g| world.affords(me, &make.price(*g, world.age(me)))) => {
                    herald.refuse(lang.get(T::TooPoor).into());
                }
                Ok(()) => (picked.mode, picked.anchor, picked.turned) = (Mode::Place(make), None, false),
            },
            Do::Back => picked.mode = if matches!(picked.mode, Mode::Place(_)) { Mode::Build } else { Mode::None },
            Do::Stop if !units.is_empty() => orders.push(Command::Stop { units }),
            Do::Hold if !units.is_empty() => orders.push(Command::Hold { units }),
            // Une île que l'on connaît déjà n'a rien à découvrir. Les colons, eux, restent à leur travail.
            Do::Explore if world.rules.fog == Fog::Full => {
                let units: Vec<u32> = picked.soldiers(world).map(|u| u.id).collect();
                if !units.is_empty() {
                    orders.push(Command::Scout { units, after: keys.shift() });
                }
            }
            // Chacun la sienne : la plus proche de lui.
            Do::Hunt => {
                let hunters = world.units.iter().enumerate().filter(|(_, u)| u.kind == Kind::Hunter && units.contains(&u.id));
                let prey: Vec<_> = hunters.map(|(k, u)| (u.id, world.next_prey(k, false))).collect();
                if !prey.is_empty() && prey.iter().all(|p| p.1.is_none()) {
                    herald.refuse(lang.get(T::NoPrey).into());
                }
                orders.extend(prey.into_iter().filter_map(|(id, prey)| {
                    Some(Command::Use { units: vec![id], on: Target::Beast(prey?), after: keys.shift() })
                }));
            }
            Do::Train(kind) => {
                let schools = picked.schools(world, kind);
                let Some(school) = schools.iter().find(|b| b.queue.len() < QUEUE_MAX) else { continue };
                let caravan = kind == Kind::Caravan;
                if caravan && !world.hires(school) {
                    herald.refuse(lang.get(T::EnoughCaravans).into());
                    continue;
                }
                let (here, _, room) = world.people(me);
                let schools = world.buildings.iter().filter(|b| b.owner == me && b.make != Make::Market);
                let waiting: usize = schools.map(|b| b.queue.len()).sum();
                let cost = &kind.trade().cost;
                if !world.affords(me, cost) {
                    herald.refuse(lang.get(T::TooPoor).into());
                    continue;
                }
                if !caravan && here + waiting >= room {
                    herald.refuse(lang.get(T::NoRoom).into());
                }
                // Avec Maj, toute la file d'un coup.
                let left = if keys.shift() && !caravan { QUEUE_MAX - school.queue.len() } else { 1 };
                orders.extend((0..left).map(|_| Command::Train { building: school.id, kind }));
            }
            Do::Study(lesson) => match (mind::hold(play, lesson, lang), mind::desk(play, lesson, &picked.buildings)) {
                (no, Some(house)) if no.is_empty() => orders.push(Command::Study { building: house.id, lesson }),
                (no, _) => herald.refuse(no),
            },
            Do::Creed(creed) if frieze.ready => orders.push(Command::Follow { creed }),
            Do::Enough(good, by) => {
                orders.push(Command::Enough { good, most: world.enough[usize::from(me)][good as usize] + by });
            }
            Do::Sluice(open) => {
                let dams = picked.buildings.iter().filter_map(|id| world.building(*id)).filter(|b| b.dam.is_some() && b.done());
                orders.extend(dams.map(|b| Command::Sluice { dam: b.id, open }));
            }
            Do::Cancel => {
                if picked.mode != Mode::None {
                    picked.mode = Mode::None;
                    continue;
                }
                let all = || picked.buildings.iter().filter_map(|id| world.building(*id));
                if let Some(busy) = all().filter(|b| !b.queue.is_empty()).max_by_key(|b| b.queue.len()) {
                    orders.push(Command::Untrain { building: busy.id });
                } else if let Some(site) = all().find(|b| !b.done()) {
                    orders.push(Command::Raze { building: site.id });
                } else if let Some(b) = all().find(|b| b.study.is_some()) {
                    orders.push(Command::Shelve { building: b.id });
                } else if let Some(b) = all().find(|b| b.rise.is_some()) {
                    orders.push(Command::Renounce { building: b.id });
                } else if let Some(b) = all().find(|b| b.make != Make::Hearth) {
                    // Un bâtiment fini ne tombe pas sur une touche de trop.
                    if picked.sure.is_some_and(|(t, id)| id == b.id && now - t < SURE) {
                        orders.push(Command::Raze { building: b.id });
                    } else {
                        let id = b.id;
                        herald.refuse(lang.get(T::RazeSure).into());
                        picked.sure = Some((now, id));
                    }
                }
            }
            Do::Ascend => {
                let hearth = world.buildings.iter().find(|b| b.owner == me && b.make == Make::Hearth);
                match hearth.map(|b| (b.id, world.may_rise(b))) {
                    Some((building, Ok(_))) => orders.push(Command::Rise { building }),
                    Some((_, Err(wait))) if wait != Wait::Latest => herald.refuse(about::wait(wait, lang)),
                    _ => {}
                }
            }
            Do::Renounce => {
                let works = picked.buildings.iter().filter(|id| world.building(**id).is_some_and(|b| b.rise.is_some()));
                orders.extend(works.map(|id| Command::Renounce { building: *id }));
            }
            // Dans l'ordre où l'on peut les payer.
            Do::Renew => {
                let chosen = picked.buildings.iter().filter_map(|id| world.building(*id)).filter(|b| world.next_age(b).is_some());
                let all: Vec<&Building> = chosen.filter(|b| b.make != Make::Hearth).collect();
                let mut left = world.stock[usize::from(me)];
                for b in &all {
                    let cost = b.ascent(world.age(me));
                    if left.iter().zip(&cost).all(|(have, need)| have >= need) {
                        left.iter_mut().zip(&cost).for_each(|(have, need)| *have -= need);
                        orders.push(Command::Rise { building: b.id });
                        picked.ping(place(&world.map, b.x, b.z), Ink::Good);
                    }
                }
                if orders.is_empty() && !all.is_empty() {
                    herald.refuse(lang.get(T::TooPoor).into());
                }
            }
            Do::RenewAll => orders.push(Command::Renew { on: !world.renews(me) }),
            Do::Staff(at) => {
                let all = at.map_or_else(|| picked.buildings.clone(), |id| vec![id]);
                let open = all.iter().filter_map(|id| world.building(*id)).filter(|b| vacant(play, b));
                let Some(b) = open.min_by_key(|b| world.staff(b.id)) else { continue };
                // On ne vide pas un atelier pour en remplir un autre.
                let employed = |u: &Unit| [Some(u.task), u.habit].into_iter().flatten().any(|t| matches!(t, Task::Work(_)));
                let near = helpers(play, (b.x, b.z), usize::MAX).into_iter();
                let Some(id) = near.into_iter().find(|id| world.unit(*id).is_some_and(|u| !employed(u))) else {
                    herald.refuse(lang.get(T::NoHands).into());
                    continue;
                };
                orders.push(Command::Use { units: vec![id], on: Target::Building(b.id), after: false });
                picked.ping(place(&world.map, b.x, b.z), Ink::Good);
            }
            Do::Show(id) => picked.choose(vec![], vec![id]),
            Do::Everyone => picked.choose(mine(&|u| u.kind != Kind::Caravan), vec![]),
            Do::Army => picked.choose(mine(&|u| u.kind.soldier()), vec![]),
            Do::IdleWorkers => {
                let all = mine(&idle);
                if !all.is_empty() {
                    picked.choose(all, vec![]);
                }
            }
            Do::IdleWorker => {
                let all = mine(&idle);
                if let Some(&id) = all.iter().find(|id| **id > picked.idle).or(all.first()) {
                    picked.choose(vec![id], vec![]);
                    picked.idle = id;
                    if let Some(u) = world.unit(id) {
                        eye.go(seen(play, u));
                    }
                }
            }
            Do::NextKind => picked.focus = (picked.focus + 1) % picked.faces(play).len().max(1),
            Do::Keep(face) => {
                let folk = |id: &u32| world.unit(*id).is_some_and(|u| face == Face::of(u));
                let house = |id: &u32| world.building(*id).is_some_and(|b| face == Face::House(b.make));
                let units = picked.units.iter().filter(|id| folk(id)).copied().collect();
                let buildings = picked.buildings.iter().filter(|id| house(id)).copied().collect();
                picked.choose(units, buildings);
            }
            Do::Recall(g) => {
                let (units, buildings) = picked.alive(play, g);
                if units.is_empty() && buildings.is_empty() {
                    continue;
                }
                picked.choose(units, buildings);
                if picked.recalled.is_some_and(|(t, k)| k == g && now - t < TWICE)
                    && let Some(middle) = middle(play, &picked)
                {
                    eye.go(middle);
                }
                picked.recalled = Some((now, g));
            }
            Do::Home => {
                if let Some(b) = world.buildings.iter().find(|b| b.owner == me && b.make == Make::Hearth) {
                    eye.go(place(&world.map, b.x, b.z));
                }
            }
            Do::LastAlert => {
                if let Some(at) = herald.last {
                    eye.go(at);
                }
            }
            Do::Route if trade::market(play, &picked).is_some() => picked.mode = toggle(Mode::Route),
            Do::Trade(to) => {
                if let Some(market) = trade::market(play, &picked).or(trade::closest(play, to)) {
                    orders.push(trade::send(market, to));
                    if let Some(at) = spot(play, to) {
                        picked.ping(at, Ink::Good);
                    }
                }
            }
            Do::Sell(_) | Do::Buy(_) => orders.extend(trade::choose(play, &picked, what)),
            Do::Fetch(buy) => orders.extend(port::fetch(play, &picked, buy)),
            Do::Hire(post) => match camp::refusal(play, post, lang) {
                no if no.is_empty() => orders.push(Command::Hire { post }),
                no => herald.refuse(no),
            },
            Do::Band(post) => {
                let band = mine(&|u| u.hire.is_some_and(|h| h.post == post));
                if band == picked.units
                    && let Some(middle) = middle(play, &picked)
                {
                    eye.go(middle);
                }
                picked.choose(band, vec![]);
            }
            Do::Call if play.allies().any(|p| !world.out[usize::from(p)]) => picked.mode = toggle(Mode::Call),
            Do::Call => herald.refuse(lang.get(T::NoAlly).into()),
            Do::Send(_, good) if world.stock[usize::from(me)][good as usize] <= 0 => {
                herald.refuse(lang.get(T::NoneLeft).into());
            }
            Do::Send(to, good) => {
                let n = PARCEL * if keys.shift() { 5 } else { 1 };
                orders.push(Command::Send { to, good, n });
            }
            Do::Follow => picked.follow = if picked.follow.is_some() || units.is_empty() { None } else { Some(eye.to) },
            _ => {}
        }
        agree(play, &orders, &mut sound);
        if !play.desync {
            orders.into_iter().for_each(|order| session.command(order));
        }
    }
}

/// Les groupes : Ctrl et un chiffre les forme, Maj les agrandit, le chiffre seul les rappelle.
fn gather(
    keys: Keys,
    session: Res<Session>,
    (paused, options): (Res<Paused>, Res<Options>),
    mut picked: ResMut<Picked>,
    mut asks: MessageWriter<Ask>,
) {
    if session.play.is_none() || paused.0 || options.0 {
        return;
    }
    for (g, _) in DIGITS.into_iter().enumerate().filter(|(_, k)| keys.places.just_pressed(*k)) {
        let chosen = (picked.units.clone(), picked.buildings.clone());
        if keys.ctrl() {
            picked.groups[g] = chosen;
        } else if keys.shift() {
            let group = &mut picked.groups[g];
            group.0.extend(chosen.0);
            group.1.extend(chosen.1);
            for all in [&mut group.0, &mut group.1] {
                all.sort_unstable();
                all.dedup();
            }
        } else {
            asks.write(Ask(Do::Recall(g)));
        }
    }
}

/// Le milieu de ce qui est choisi.
fn middle(play: &Play, picked: &Picked) -> Option<Vec2> {
    let units = picked.units.iter().map(|id| Target::Unit(*id));
    let all: Vec<Vec2> =
        units.chain(picked.buildings.iter().map(|id| Target::Building(*id))).filter_map(|on| spot(play, on)).collect();
    (!all.is_empty()).then(|| all.iter().sum::<Vec2>() / all.len() as f32)
}

/// Garde les choisis au milieu de l'écran, jusqu'à ce que la personne reprenne la caméra.
fn follow(session: Res<Session>, mut picked: ResMut<Picked>, mut eye: ResMut<Eye>) {
    let (Some(play), Some(was)) = (&session.play, picked.follow) else { return };
    let to = middle(play, &picked).filter(|_| eye.to.distance(was) < 0.01);
    if let Some(to) = to {
        eye.go(to);
    }
    picked.follow = to;
}

/// La souris sur l'île.
#[allow(clippy::too_many_arguments)]
fn touch(
    time: Res<Time<Real>>,
    view: View,
    keys: Keys,
    settings: Res<Settings>,
    (buttons, wheel): (Res<ButtonInput<MouseButton>>, Res<AccumulatedMouseScroll>),
    (over, paused, options, eye): (Res<OverUi>, Res<Paused>, Res<Options>, Res<Eye>),
    (mut taps, mut sound): (MessageReader<Tap>, Sound),
    (mut session, mut picked, mut herald): (ResMut<Session>, ResMut<Picked>, ResMut<Herald>),
) {
    let Session { play: Some(play), games, .. } = &*session else {
        *picked = Picked::default();
        return;
    };
    if picked.game != *games {
        *picked = Picked { game: *games, groups: play.desk.groups.clone(), ..default() };
    }
    let Some(relief) = &view.isle.relief else { return };
    let picked = &mut *picked;
    picked.tidy(play);
    // Ceux que l'on vient d'engager attendent des ordres, si l'on regarde encore leur comptoir.
    for event in &play.events {
        if let Event::Hired { player, post, more: false } = event
            && *player == play.me
            && picked.look == Some(Target::Post(*post))
        {
            let band = play.world.units.iter().filter(|u| play.leads(u) && u.hire.is_some_and(|h| h.post == *post));
            picked.choose(band.map(|u| u.id).collect(), vec![]);
        }
    }
    let (world, me, now) = (&play.world, play.me, time.elapsed_secs());
    let (shift, ctrl) = (keys.shift(), keys.ctrl());
    let cursor = view.cursor().filter(|_| !paused.0 && !options.0);
    if cursor.is_none() {
        picked.drag = None;
    }
    let ray = cursor.filter(|_| !over.0).and_then(|at| view.ray(at));
    let ground = ray.and_then(|ray| relief.hit(ray));
    picked.over = ray.filter(|_| picked.drag.is_none()).and_then(|ray| under(play, relief, ray));
    picked.stone =
        ray.filter(|_| picked.drag.is_none() && picked.over.is_none()).and_then(|ray| renown::under(play, relief, ray));
    let left = buttons.just_pressed(MouseButton::Left) && ray.is_some();
    let right = buttons.just_pressed(MouseButton::Right) && ray.is_some();
    let mut orders: Vec<Command> = Vec::new();

    // Poser un bâtiment : un clic le pose, tirer avant de lâcher le tourne, la molette aussi.
    let was = picked.ghost.take();
    if let Mode::Place(make) = picked.mode {
        picked.spin += if ctrl || ray.is_none() { 0.0 } else { notches(&wheel) };
        let whole = picked.spin.trunc();
        picked.spin -= whole;
        let press = if keys.just(Action::Turn) { if shift { -PRESS } else { PRESS } } else { 0 };
        let by = whole as i32 * NOTCH + press;
        if by != 0 {
            (picked.turn, picked.turned) = ((i32::from(picked.turn) + by).rem_euclid(256) as u8, true);
        }
        let was = was.filter(|g| g.make == make);
        let mut show = |(x, z): (i32, i32), turn: u8, no: Option<No>, held: bool| {
            let (to, angle) = (place(&world.map, x, z), facing(turn));
            let aim = ground.unwrap_or(to);
            let (at, angle) = was.map_or((to, angle), |g| {
                let ease = |rate: f32| 1.0 - (-rate * time.delta_secs()).exp();
                let gap = (angle - g.angle + TAU / 2.0).rem_euclid(TAU) - TAU / 2.0;
                (g.at.lerp(to, ease(26.0)), g.angle + gap * ease(16.0))
            });
            picked.ghost = Some(Ghost { make, x, z, no, at, angle, aim, held });
        };
        if let Some(mut anchor) = picked.anchor {
            let (x, z) = anchor.spot;
            if let Some(at) = ground {
                anchor.pulled |= at.distance(anchor.from) > PULL;
                // Un barrage suit sa rivière.
                if anchor.pulled && make != Make::Dam {
                    (picked.turn, picked.turned) = (turn_to(at - place(&world.map, x, z)), true);
                }
            }
            let found = world.can_place(me, make, x, z);
            show((x, z), picked.turn, found.err(), true);
            picked.anchor = Some(anchor);
            if !buttons.pressed(MouseButton::Left) {
                picked.anchor = None;
                let units = picked.crew(play, (x, z), 1);
                match found {
                    Err(no) => herald.refuse(about::no(no, settings.lang, world.age(me))),
                    Ok(()) if units.is_empty() => herald.refuse(settings.lang.get(T::NoHands).into()),
                    Ok(()) => {
                        orders.push(Command::Build { units, make, x, z, turn: picked.turn, after: shift });
                        // Une seule Merveille : il n'y en a pas d'autre à poser.
                        if !shift || make == Make::Wonder {
                            (picked.mode, picked.ghost) = (Mode::None, None);
                        }
                    }
                }
            }
        } else if let Some(aim) = ground {
            let (spot, no) = pose::settle(play, make, unplace(&world.map, aim), was.map(|g| (g.x, g.z)));
            let no =
                no.or((!world.affords(me, &make.price(world.land.ground(spot.0, spot.1), world.age(me)))).then_some(No::Poor));
            if !picked.turned || make == Make::Dam {
                picked.turn = pose::outlook(play, make, spot);
            }
            show(spot, picked.turn, no, false);
            match no.filter(|_| left) {
                Some(no) => herald.refuse(about::no(no, settings.lang, world.age(me))),
                None if left => picked.anchor = Some(Anchor { spot, from: aim, pulled: false }),
                None => {}
            }
        }
        if right {
            (picked.mode, picked.ghost, picked.anchor) = (Mode::None, None, None);
        }
    } else if left {
        let at = ground.unwrap_or_default();
        let mut stay = shift;
        match picked.mode {
            Mode::Aim(how) => {
                let hostile = |on: &Target| play.owner(*on).is_some_and(|owner| !play.ours(owner)) || *on == Target::Giant;
                let foe = picked.over.filter(hostile);
                let units = picked.units.clone();
                let (x, z) = unplace(&world.map, at);
                orders.push(match foe {
                    Some(on) if how == Walk::March => Command::Use { units, on, after: shift },
                    _ => Command::Move { units, x, z, how, after: shift },
                });
                picked.ping(at, if how == Walk::Go { Ink::Good } else { Ink::Bad });
            }
            Mode::Repair => {
                let house = picked.over.and_then(|on| if let Target::Building(id) = on { world.building(id) } else { None });
                if let Some(b) = house.filter(|b| b.owner == me) {
                    let units = picked.crew(play, (b.x, b.z), MENDERS);
                    if b.done() && !b.hurt() {
                        herald.refuse(settings.lang.get(T::NotHurt).into());
                        stay = true;
                    } else if units.is_empty() {
                        herald.refuse(settings.lang.get(T::NoHands).into());
                    } else {
                        orders.push(Command::Use { units, on: Target::Building(b.id), after: shift });
                        picked.ping(at, Ink::Good);
                    }
                }
            }
            Mode::Rally => {
                orders.extend(order(play, picked, at, picked.over, false).map(|o| o.0));
                picked.ping(at, Ink::White);
            }
            Mode::Call => {
                let (x, z) = unplace(&world.map, at);
                orders.push(Command::Call { x, z });
                stay = false;
            }
            Mode::Route => {
                let to = picked.over.filter(|on| trade::trades(play, *on));
                if let Some((market, to)) = trade::market(play, picked).zip(to) {
                    orders.push(trade::send(market, to));
                    picked.ping(spot(play, to).unwrap_or(at), Ink::Good);
                } else {
                    herald.refuse(settings.lang.get(T::PickPost).into());
                    stay = true;
                }
            }
            _ => picked.drag = cursor,
        }
        if picked.drag.is_none() && !stay {
            picked.mode = Mode::None;
        }
    } else if right {
        if matches!(picked.mode, Mode::Aim(_) | Mode::Repair | Mode::Rally | Mode::Route | Mode::Call) {
            picked.mode = Mode::None;
        } else if let Some(good) = early(play, picked) {
            herald.refuse(about::no(No::Later(good.age()), settings.lang, world.age(me)));
        } else if let Some(why) = guardian::excuse(play, picked) {
            herald.refuse(settings.lang.get(why).into());
        } else if let Some(at) = ground
            && let Some((command, ink)) = order(play, picked, at, picked.over, shift)
        {
            // Deux clics au même endroit : chacun y court, sans attendre les autres.
            let twice = picked.sent.is_some_and(|(t, was)| now - t < TWICE && was.distance(at) < SAME_SPOT);
            picked.sent = Some((now, at));
            orders.push(command);
            if twice && !shift && !picked.units.is_empty() {
                orders.push(Command::Rush { units: picked.units.clone() });
            }
            picked.mode = Mode::None;
            // Au pied de ce que l'on vise, pas derrière.
            let at = picked.over.and_then(|on| spot(play, on)).unwrap_or(at);
            picked.ping(at, ink);
        }
    }
    for Tap(at) in taps.read() {
        let (x, z) = unplace(&world.map, *at);
        match std::mem::take(&mut picked.mode) {
            Mode::Aim(how) => orders.push(Command::Move { units: picked.units.clone(), x, z, how, after: shift }),
            Mode::Call => orders.push(Command::Call { x, z }),
            _ => orders.extend(order(play, picked, *at, None, shift).map(|o| o.0)),
        }
    }

    let here = picked.ghost.map_or_else(|| unplace(&world.map, eye.to), |g| (g.x, g.z));
    // Au-dessus de la mer, on garde le dernier.
    if let Some(cell) = world.land.cell(here.0, here.1).filter(|&c| world.map.terrain.water[c] != Water::Ocean) {
        picked.ground = world.map.terrain.biome[cell];
    }

    // Choisir : un clic, deux clics, ou un cadre.
    if buttons.just_released(MouseButton::Left)
        && let Some(start) = picked.drag.take()
    {
        let end = cursor.unwrap_or(start);
        let screen = view.screen_area();
        let folk = |area: Rect, kind: Option<Kind>| -> Vec<u32> {
            let mine = world.units.iter().filter(|u| play.leads(u) && kind.is_none_or(|k| u.kind == k));
            let inside = |u: &&Unit| view.screen(seen(play, u), 0.45).is_some_and(|p| area.contains(p));
            mine.filter(inside).map(|u| u.id).collect()
        };
        let houses = |area: Rect, make: Option<Make>| -> Vec<u32> {
            let mine = world.buildings.iter().filter(|b| b.owner == me && make.is_none_or(|m| b.make == m));
            let inside = |b: &&Building| view.screen(place(&world.map, b.x, b.z), 0.4).is_some_and(|p| area.contains(p));
            mine.filter(inside).map(|b| b.id).collect()
        };
        let (mut units, mut buildings, mut look) = (vec![], vec![], None);
        if start.distance(end) > CLICK {
            let area = Rect::from_corners(start, end);
            units = folk(area, None);
            // Les caravanes ont leur route : un cadre ne les prend que si elles sont seules.
            let walks = |id: &u32| world.unit(*id).is_some_and(|u| u.kind != Kind::Caravan);
            if units.iter().any(walks) {
                units.retain(walks);
            }
            if units.is_empty() {
                buildings = houses(area, None);
            }
        } else {
            let on = ray.and_then(|ray| under(play, relief, ray));
            let twice = on.zip(picked.last).is_some_and(|(on, (t, last))| on == last && now - t < TWICE) || ctrl;
            picked.last = on.map(|on| (now, on));
            match on {
                Some(Target::Unit(id)) => match world.unit(id) {
                    Some(u) if play.leads(u) && twice => units = folk(screen, Some(u.kind)),
                    Some(u) if play.leads(u) => units = vec![id],
                    _ => look = on,
                },
                Some(Target::Building(id)) => match world.building(id) {
                    Some(b) if b.owner == me && twice => buildings = houses(screen, Some(b.make)),
                    Some(b) if b.owner == me => buildings = vec![id],
                    _ => look = on,
                },
                _ => look = on,
            }
        }
        let found = !units.is_empty() || !buildings.is_empty();
        if shift {
            // Un clic sur quelqu'un de déjà choisi l'enlève ; un cadre ne fait qu'ajouter.
            let one = units.len() + buildings.len() == 1 && start.distance(end) <= CLICK;
            let add = |old: &mut Vec<u32>, new: Vec<u32>| {
                for id in new {
                    match old.iter().position(|o| *o == id) {
                        Some(k) if one => drop(old.remove(k)),
                        Some(_) => {}
                        None => old.push(id),
                    }
                }
            };
            if !units.is_empty() {
                picked.buildings.clear();
                add(&mut picked.units, units);
            } else if picked.units.is_empty() {
                add(&mut picked.buildings, buildings);
            }
        } else {
            picked.choose(units, buildings);
        }
        if !found && !shift {
            picked.look = look;
        }
    }
    if orders.iter().any(|o| !matches!(o, Command::Build { .. })) {
        sound.play(Noise::Order);
    }
    agree(play, &orders, &mut sound);
    if !play.desync {
        orders.into_iter().for_each(|order| session.command(order));
    }
}

/// Un cercle autour de chaque mur de ces ruines.
fn surround(play: &Play, relief: &Relief, marks: &mut Marks, ruin: u32, more: f32) {
    for s in play.world.ruins.get(ruin as usize).iter().flat_map(|r| &r.stones).filter(|s| play.knows(s.x, s.z)) {
        marks.circle(relief, place(&play.world.map, s.x, s.z), radius(s.make) + more, Ink::White);
    }
}

/// Ce que l'on vise, l'endroit d'un ordre, et la suite de ce que feront ceux que l'on a choisis.
fn trace(
    mut commands: Commands,
    time: Res<Time<Real>>,
    keys: Keys,
    view: View,
    session: Res<Session>,
    (mut picked, mut marks): (ResMut<Picked>, ResMut<Marks>),
    mut cursor: Local<Option<SystemCursorIcon>>,
) {
    let (Some(play), Some(relief)) = (&session.play, &view.isle.relief) else { return };
    let dt = time.delta_secs();
    picked.pings.retain_mut(|(_, age, _)| {
        *age += dt / PING;
        *age < 1.0
    });
    for (at, age, ink) in &picked.pings {
        marks.ring(relief, *at, 0.75 * (1.0 - age), *ink);
    }
    let world = &play.world;
    // Là où l'on nous appelle, tant que l'appel tient : deux anneaux qui se resserrent, aux couleurs de qui appelle.
    for call in world.calls.iter().filter(|c| play.ours(c.player)) {
        let (at, ink) = (place(&world.map, call.x, call.z), Ink::Team(call.player));
        let beat = (play.time() * 0.8).fract();
        marks.circle(relief, at, 2.4 - 1.5 * beat, ink);
        marks.circle(relief, at, 0.5, ink);
    }
    let aims = matches!(picked.mode, Mode::Aim(_) | Mode::Repair | Mode::Rally | Mode::Route | Mode::Call);
    if let Some(on) = picked.over.filter(|_| aims || !picked.units.is_empty())
        && let Some(at) = spot(play, on)
    {
        let foe = play.owner(on).is_some_and(|owner| !play.ours(owner));
        let ink = if foe { Ink::Bad } else { Ink::White };
        match on {
            Target::Unit(_) if foe => marks.ring(relief, at, 0.42, ink),
            Target::Unit(_) => {}
            Target::Building(id) => {
                let make = play.building(id).map_or(Make::Hut, |b| b.make);
                marks.circle(relief, at, radius(make) + 0.16, ink);
            }
            Target::Node(_) => marks.circle(relief, at, 0.85, ink),
            Target::Beast(id) => marks.ring(relief, at, play.beast(id).map_or(0.4, wild::girth) + 0.1, Ink::Warn),
            Target::Post(_) => marks.circle(relief, at, trade::radius() + 0.16, ink),
            Target::Ruin(k) => surround(play, relief, &mut marks, k, 0.16),
            Target::Giant => marks.circle(relief, at, guardian::WIDE + 0.16, Ink::Warn),
        }
    }
    if let Some(on) = picked.look
        && let Some(at) = spot(play, on)
    {
        let foe = play.owner(on).is_some_and(|owner| !play.ours(owner));
        let far = match on {
            Target::Building(id) => play.building(id).map_or(1.0, |b| radius(b.make) + 0.12),
            Target::Unit(_) => 0.4,
            Target::Node(_) => 0.85,
            Target::Beast(id) => play.beast(id).map_or(0.4, wild::girth) + 0.1,
            Target::Post(_) => trade::radius() + 0.12,
            Target::Ruin(_) => 0.0,
            Target::Giant => guardian::WIDE + 0.12,
        };
        if let Target::Ruin(k) = on {
            surround(play, relief, &mut marks, k, 0.12);
        } else {
            marks.circle(relief, at, far, if foe { Ink::Bad } else { Ink::White });
        }
    }
    // Ceux qui ont besoin d'un marteau.
    if picked.mode == Mode::Repair {
        for b in world.buildings.iter().filter(|b| b.owner == play.me && b.hurt()) {
            marks.circle(relief, place(&world.map, b.x, b.z), radius(b.make) + 0.3, Ink::Warn);
        }
    }
    // Où peuvent aller les caravanes.
    if picked.mode == Mode::Route {
        for (_, post) in trade::posts(play) {
            marks.circle(relief, place(&world.map, post.x, post.z), trade::radius() + 0.3, Ink::Warn);
        }
    }
    // Maj enfoncée : le chemin que l'on a déjà tracé.
    if keys.shift() {
        for u in picked.units.iter().take(24).filter_map(|id| world.unit(*id)) {
            let mut from = seen(play, u);
            for task in std::iter::once(&u.task).chain(&u.next) {
                let (to, ink) = match task {
                    Task::Go(p) | Task::Scout(p) => (Some(place(&world.map, p.x, p.z)), Ink::Good),
                    Task::March(p) | Task::Patrol(p, _) => (Some(place(&world.map, p.x, p.z)), Ink::Bad),
                    Task::Build(id) | Task::Mend(id) | Task::Work(id) => (spot(play, Target::Building(*id)), Ink::White),
                    Task::Gather(cell, _) => (spot(play, Target::Node(*cell)), Ink::White),
                    Task::Dig(ruin) => (spot(play, Target::Ruin(*ruin)), Ink::White),
                    Task::Soothe => (spot(play, Target::Giant), Ink::White),
                    Task::Attack(on) => (spot(play, *on), Ink::Bad),
                    Task::Hunt(id) => (play.beast(*id).and_then(|_| spot(play, Target::Beast(*id))), Ink::Warn),
                    _ => (None, Ink::White),
                };
                if let Some(to) = to {
                    marks.line(relief, from, to, ink);
                    marks.ring(relief, to, 0.16, ink);
                    from = to;
                }
            }
        }
    }
    let want = if aims { SystemCursorIcon::Crosshair } else { SystemCursorIcon::Default };
    if *cursor != Some(want)
        && let Ok((window, _)) = view.window.single()
    {
        *cursor = Some(want);
        commands.entity(window).insert(CursorIcon::System(want));
    }
}

pub struct HandPlugin;

impl Plugin for HandPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Picked>()
            .add_message::<Ask>()
            .add_message::<Tap>()
            .configure_sets(Update, Hand.run_if(live))
            .add_systems(Update, (gather, listen, obey, touch, greet, follow, trace).chain().in_set(Hand).before(Posed));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_building_faces_where_it_is_dragged() {
        // La façade d'un modèle regarde vers +z ; tournée de θ autour de y, elle regarde vers (sin θ, cos θ).
        for way in [vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(-0.6, 0.8), vec2(0.3, -0.95)] {
            let angle = facing(turn_to(way));
            assert!(vec2(angle.sin(), angle.cos()).distance(way.normalize()) < 0.02, "{way}");
        }
        assert!((facing(Picked::default().turn) % TAU).abs() < 1e-5);
    }
}
