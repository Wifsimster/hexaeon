//! Les ports à l'écran : le ponton d'un marché du bord de mer, son navire qui va au large et en revient, et ce que l'on en dit.
//!
//! La simulation ne connaît que le chemin fait le long d'une suite de cases ; ici, on en tire une belle courbe, qui part du
//! quai et se perd dans la brume. Au retour, le navire pivote en approchant et finit de lui-même la proue au large.

use bevy::light::NotShadowCaster;
use bevy::prelude::*;
use sim::sea::{AWAY, Harbor, KNOT, LADING, Leg};
use sim::{Building, Command, Event, GameMap, Good, Make, Stock};

use crate::eye::{Eye, Posed};
use crate::game::{Isle, Play, Session};
use crate::hand::{Hand, Picked};
use crate::hud::{WARN, price};
use crate::icons::Icon;
use crate::look::Paints;
use crate::look::library::{Library, SIZE, tag};
use crate::look::studio::Studio;
use crate::marks::{Ink, Marks};
use crate::palette::TEAMS;
use crate::puff::{Fluff, Puffs};
use crate::relief::{Relief, place, smooth, unplace};
use crate::ships::{self, Rigs, Sailing, Ship, Voyage, berth};
use crate::text::{Lang, T, clock};
use crate::ui::*;
use crate::units::{DETAIL, to_turn};

/// Il lui faut ce chemin pour prendre son allure, ou pour la perdre, en rayons.
const START: f32 = 2.6;
/// Il va jusque-là au-delà du bord de la carte : on le perd de vue en route, pas à l'arrêt.
const BEYOND: f32 = 20.0;
/// En rentrant, il se met à pivoter ici, et a fini là.
const SWING: (f32, f32) = (5.4, 1.0);
/// Ce que l'on dégage de part et d'autre d'un ponton, et de sa route.
const CLEAR: (f32, f32) = (0.8, 1.9);

// ------------------------------------------------------------ sa route

/// Un ponton sur le vrai trait de côte, et la courbe que suit son navire, du quai au large.
#[derive(Clone, Debug)]
pub struct Course {
    /// Le pied du ponton, et vers où il va.
    foot: Vec2,
    turn: f32,
    path: Vec<Vec2>,
    /// Le chemin fait à chacun de ces points.
    far: Vec<f32>,
    /// De quel côté le navire pivote en rentrant.
    side: f32,
}

impl Course {
    pub fn new(map: &GameMap, relief: &Relief, lane: &[(i32, i32)], age: usize) -> Self {
        let spots: Vec<Vec2> = lane.iter().map(|(x, z)| place(map, *x, *z)).collect();
        let (land, sea) = (spots[0], spots[1]);
        let way = (sea - land).normalize_or(Vec2::Y);
        // Le rivage est plus souple que ses cases : on remonte de l'eau jusqu'à la terre.
        let shore = (0..60).map(|k| sea - way * k as f32 * 0.05).find(|p| relief.coast(*p) > 0.0);
        let foot = shore.unwrap_or(land);
        let turn = way.x.atan2(way.y);
        let dock = berth(age);
        let quay = foot + Vec2::from_angle(-turn).rotate(vec2(dock.x, dock.y));
        // On quitte le quai tout droit, puis l'on rejoint le milieu des cases ; et l'on ne s'arrête pas au bord de la carte.
        let ahead = quay + way * 2.2;
        let rest = spots[2..].iter().copied().filter(|p| (p - ahead).dot(way) > 0.4 || p.distance(ahead) > 2.6);
        let mut path: Vec<Vec2> = [quay, quay + way, ahead].into_iter().chain(rest).collect();
        let n = path.len();
        let out = (path[n - 1] - path[n - 2]).normalize_or(way);
        path.push(path[n - 1] + out * BEYOND);
        for _ in 0..3 {
            path = rounded(&path);
        }
        let mut far = vec![0.0];
        for w in path.windows(2) {
            far.push(far[far.len() - 1] + w[0].distance(w[1]));
        }
        let mut course = Self { foot, turn, path, far, side: 1.0 };
        let home = course.way(SWING.0) + std::f32::consts::PI;
        course.side = if to_turn(home, turn) < 0.0 { -1.0 } else { 1.0 };
        course
    }

    pub fn of(play: &Play, relief: &Relief, b: &Building) -> Option<Self> {
        let h = b.harbor.as_ref()?;
        Some(Self::new(&play.world.map, relief, &h.lane, vessel(b, h)))
    }

    fn long(&self) -> f32 {
        self.far[self.far.len() - 1]
    }

    /// Où il est après ce chemin, et vers où va la courbe.
    fn at(&self, gone: f32) -> (Vec2, Vec2) {
        let k = self.far.partition_point(|f| *f <= gone).clamp(1, self.far.len() - 1);
        let (a, b) = (self.path[k - 1], self.path[k]);
        let part = (gone - self.far[k - 1]) / (self.far[k] - self.far[k - 1]).max(0.001);
        (a.lerp(b, part.clamp(0.0, 1.0)), b - a)
    }

    pub fn spot(&self, gone: f32) -> Vec2 {
        self.at(gone).0
    }

    /// Le cap de la courbe à cet endroit, lissé de part et d'autre.
    fn way(&self, gone: f32) -> f32 {
        let way = self.at((gone + 0.35).min(self.long())).0 - self.at((gone - 0.35).max(0.0)).0;
        way.x.atan2(way.y)
    }

    /// Le cap du navire : à l'aller, celui de la courbe ; au retour, il pivote peu à peu, et accoste la proue au large.
    fn heading(&self, gone: f32, back: bool) -> f32 {
        let way = self.way(gone);
        if !back {
            return way;
        }
        let (home, half) = (way + std::f32::consts::PI, self.side * std::f32::consts::PI);
        // Toujours du même côté : la courbe tourne un peu pendant qu'il pivote.
        let left = half + to_turn(half, to_turn(home, self.turn));
        home + left * smooth(SWING.0, SWING.1, gone)
    }

    /// Du chemin que compte la simulation à celui que l'on montre : il part et arrive en douceur, et passe le bord de la carte
    /// quand il le doit.
    fn shown(&self, gone: f32, reach: f32) -> f32 {
        let ease = |g: f32| if g < START { g * g / (2.0 * START) } else { g - START / 2.0 };
        ease(gone.max(0.0)) / ease(reach.max(START)) * (self.long() - BEYOND)
    }

    fn stand(&self) -> Transform {
        Transform::from_xyz(self.foot.x, 0.0, self.foot.y).with_rotation(Quat::from_rotation_y(self.turn))
    }
}

/// Coupe les coins, sans toucher aux deux bouts.
fn rounded(path: &[Vec2]) -> Vec<Vec2> {
    let n = path.len();
    let mut all = vec![path[0]];
    for (k, w) in path.windows(2).enumerate() {
        if k > 0 {
            all.push(w[0].lerp(w[1], 0.25));
        }
        if k + 2 < n {
            all.push(w[0].lerp(w[1], 0.75));
        }
    }
    all.push(path[n - 1]);
    all
}

/// L'époque de son navire : vide et à quai, c'est déjà celle du port.
fn vessel(b: &Building, h: &Harbor) -> usize {
    let empty = h.load.iter().all(|n| *n == 0);
    usize::from(if empty && matches!(h.leg, Leg::Landing | Leg::Lading) { b.age } else { h.age })
}

/// Ce qui gênerait là : un rocher sur sa route, un buisson au pied de son ponton.
pub fn covers(map: &GameMap, b: &Building, p: Vec2) -> bool {
    let Some(h) = &b.harbor else { return false };
    let near = |a: Vec2, b: Vec2| {
        let t = ((p - a).dot(b - a) / a.distance_squared(b).max(0.001)).clamp(0.0, 1.0);
        a.lerp(b, t).distance(p)
    };
    let spots: Vec<Vec2> = h.lane.iter().map(|(x, z)| place(map, *x, *z)).collect();
    near(spots[0], spots[1]) < CLEAR.0 || spots[1..].windows(2).any(|w| near(w[0], w[1]) < CLEAR.1)
}

/// Les ports finis dont le navire se voit : les nôtres, ceux des alliés, et les autres tant qu'on les a sous les yeux.
fn afloat(play: &Play) -> impl Iterator<Item = (&Building, &Harbor)> {
    let ports = play.world.buildings.iter().filter(|b| b.done() && b.hp > 0);
    ports.filter_map(|b| Some((b, b.harbor.as_ref()?))).filter(|(b, h)| {
        let (x, z) = h.at().unwrap_or(h.lane[if h.leg == Leg::Away { h.lane.len() - 1 } else { 1 }]);
        pace(h) < rays(h.reach()) + BEYOND && (play.ours(b.owner) || play.sees(x, z))
    })
}

/// Ceux qui sont en mer et que l'on voit, pour la petite carte.
pub fn sailing(play: &Play) -> impl Iterator<Item = (u8, (i32, i32))> {
    afloat(play).filter_map(|(b, h)| Some((b.owner, h.at()?)))
}

/// Où sont les pontons que l'on connaît et les navires que l'on voit : on choisit un port en cliquant dessus.
pub fn spots(play: &Play, relief: &Relief) -> Vec<(u32, Vec2)> {
    let known = play.buildings().filter(|b| b.done());
    let piers = known.filter_map(|b| Some((b.id, Course::of(play, relief, b)?.spot(0.0))));
    let known = |b: &Building| play.building(b.id).is_some();
    let ships = afloat(play).filter(|(b, h)| known(b) && h.at().is_some()).filter_map(|(b, h)| {
        let course = Course::of(play, relief, b)?;
        Some((b.id, course.spot(course.shown(rays(h.gone), rays(h.reach())))))
    });
    piers.chain(ships).collect()
}

fn rays(far: i32) -> f32 {
    far as f32 / sim::grid::HEX as f32
}

// ------------------------------------------------------------ sur l'eau

#[derive(Component)]
struct Pier {
    port: u32,
    age: u8,
    owner: u8,
}

/// Le navire de ce port.
#[derive(Component)]
struct Vessel {
    port: u32,
    age: usize,
    owner: u8,
    course: Course,
    /// Le chemin fait aux deux derniers pas de simulation, et lequel était le dernier.
    legs: (f32, f32),
    tick: u32,
    spot: Vec2,
    turn: f32,
}

/// Le chemin fait depuis le quai, même au-delà de la carte.
fn pace(h: &Harbor) -> f32 {
    match h.leg {
        Leg::Landing | Leg::Lading => 0.0,
        Leg::Out | Leg::Back => rays(h.gone),
        Leg::Away => rays(h.reach() + i32::from(h.wait.min(AWAY - h.wait.min(AWAY))) * KNOT),
    }
}

/// Rentre-t-il ?
fn back(h: &Harbor) -> bool {
    h.leg == Leg::Back || h.leg == Leg::Away && h.wait * 2 > AWAY
}

fn full(h: &Harbor) -> bool {
    h.load.iter().any(|n| *n > 0)
}

/// À quai, travaille-t-on ? Et doit-il finir plein ?
fn toil(h: &Harbor) -> (bool, bool) {
    match h.leg {
        Leg::Landing => (full(h), false),
        Leg::Lading => (full(h) && h.wait < LADING, full(h)),
        _ => (false, full(h)),
    }
}

#[allow(clippy::too_many_arguments)]
fn moor(
    mut commands: Commands,
    time: Res<Time>,
    (session, isle, eye): (Res<Session>, Res<Isle>, Res<Eye>),
    (paints, library, puffs): (Res<Paints>, Res<Library>, Res<Puffs>),
    (mut rigs, mut meshes): (ResMut<Rigs>, ResMut<Assets<Mesh>>),
    mut piers: Query<(Entity, &Pier, &mut Ship), Without<Vessel>>,
    mut vessels: Query<(Entity, &mut Vessel, &mut Ship, &mut Transform)>,
    mut game: Local<u32>,
) {
    let play = session.play.as_ref().filter(|_| *game == session.games);
    *game = session.games;
    let (Some(play), Some(relief)) = (play, &isle.relief) else {
        piers.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        vessels.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    let (world, light, dt) = (&play.world, eye.far > DETAIL, time.delta_secs().min(0.1));
    let fell = |id: u32| play.events.iter().any(|e| matches!(e, Event::Fell(b) if b.id == id));

    let mut built = Vec::new();
    for (e, pier, mut ship) in &mut piers {
        let Some(b) = play.building(pier.port).filter(|b| b.done() && (b.age, b.owner) == (pier.age, pier.owner)) else {
            commands.entity(e).despawn();
            continue;
        };
        built.push(pier.port);
        // Le quai d'un autre, on n'en sait que ce que l'on en voit.
        let (busy, laden) = b.harbor.as_ref().filter(|_| play.watches(b)).map_or((false, false), toil);
        ship.voyage.go(dt, 0.0, 0.0, busy, laden);
    }
    for b in play.buildings().filter(|b| b.done() && !built.contains(&b.id)) {
        let Some(h) = &b.harbor else { continue };
        let course = Course::new(&world.map, relief, &h.lane, vessel(b, h));
        let fresh = play.events.iter().any(|e| matches!(e, Event::Built(id) | Event::Risen(id) if *id == b.id));
        if fresh {
            let way = course.stand().rotation * Vec3::Z;
            for k in 0..3 {
                puffs.ring(&mut commands, Fluff::White, course.stand().translation + way * (0.4 + k as f32 * 0.8), 0.35, 6);
            }
        }
        let kit = (&*library, &mut *meshes, &*paints);
        let voyage = (Voyage::quay(usize::from(b.age), b.id), light);
        let e = ships::spawn(&mut commands, kit, &mut rigs, voyage, TEAMS[usize::from(b.owner)], course.stand());
        commands.entity(e).insert(Pier { port: b.id, age: b.age, owner: b.owner });
    }

    let mut there = Vec::new();
    for (e, mut v, mut ship, mut at) in &mut vessels {
        let same = |(b, h): &(&Building, &Harbor)| b.id == v.port && (vessel(b, h), b.owner) == (v.age, v.owner);
        let Some((_, h)) = afloat(play).find(same) else {
            if fell(v.port) {
                ship.voyage.founder();
                commands.entity(e).remove::<Vessel>();
            } else {
                commands.entity(e).despawn();
            }
            continue;
        };
        there.push(v.port);
        if v.tick != world.tick {
            let now = pace(h);
            // Plusieurs pas entre deux images : on ne montre que le dernier.
            let steps = world.tick.abs_diff(v.tick).max(1) as f32;
            v.legs = (now - (now - v.legs.1) / steps, now);
            v.tick = world.tick;
        }
        let gone = v.course.shown(v.legs.0 + (v.legs.1 - v.legs.0) * play.part, rays(h.reach()));
        let to = v.course.spot(gone);
        let far = to.distance(v.spot);
        let jumped = far > 2.0;
        let docked = matches!(h.leg, Leg::Landing | Leg::Lading);
        let want = if docked { v.course.turn } else { v.course.heading(gone, back(h)) };
        let gap = to_turn(v.turn, want);
        v.turn = if jumped { want } else { v.turn + gap * (1.0 - (-4.0 * dt).exp()) };
        v.spot = to;
        let (busy, laden) = toil(h);
        ship.voyage.go(dt, if jumped { 0.0 } else { far }, gap, busy, laden);
        (at.translation.x, at.translation.z) = (to.x, to.y);
        at.rotation = Quat::from_rotation_y(v.turn);
    }
    for (b, h) in afloat(play).filter(|(b, _)| !there.contains(&b.id)) {
        let (age, legs) = (vessel(b, h), (pace(h), pace(h)));
        let course = Course::new(&world.map, relief, &h.lane, age);
        let gone = course.shown(legs.0, rays(h.reach()));
        let docked = matches!(h.leg, Leg::Landing | Leg::Lading);
        let turn = if docked { course.turn } else { course.heading(gone, back(h)) };
        let spot = course.spot(gone);
        let at = Transform::from_xyz(spot.x, 0.0, spot.y).with_rotation(Quat::from_rotation_y(turn));
        let kit = (&*library, &mut *meshes, &*paints);
        let voyage = (Voyage::new(age, b.id).with_load(full(h) && h.leg != Leg::Lading), light);
        let e = ships::spawn(&mut commands, kit, &mut rigs, voyage, TEAMS[usize::from(b.owner)], at);
        commands.entity(e).insert(Vessel { port: b.id, age, owner: b.owner, course, legs, tick: world.tick, spot, turn });
    }
}

/// Le ponton qu'aurait le marché que l'on tient au bout de la souris.
#[derive(Component)]
struct Promise(usize);

/// On voit avant de bâtir où ira le navire.
#[allow(clippy::too_many_arguments)]
fn promise(
    mut commands: Commands,
    (session, isle, picked, paints): (Res<Session>, Res<Isle>, Res<Picked>, Res<Paints>),
    (mut library, mut meshes, mut marks): (ResMut<Library>, ResMut<Assets<Mesh>>, ResMut<Marks>),
    mut shown: Query<(Entity, &Promise, &mut Transform)>,
) {
    let wanted = session.play.as_ref().zip(isle.relief.as_ref()).and_then(|(play, relief)| {
        let ghost = picked.ghost.filter(|g| g.make == Make::Market && g.no.is_none())?;
        let age = usize::from(play.world.age(play.me));
        let course = Course::new(&play.world.map, relief, &play.world.lane(ghost.x, ghost.z)?, age);
        let mut last = course.spot(0.0);
        for k in 1..=(course.long() / 0.8) as usize {
            let next = course.spot(k as f32 * 0.8);
            let (x, z) = unplace(&play.world.map, next);
            if k % 2 == 0 && play.knows(x, z) {
                marks.line(relief, last, next, Ink::Good);
            }
            last = if k % 2 == 0 { next } else { last };
        }
        marks.line(relief, ghost.at, course.foot, Ink::Good);
        Some((age, course.stand().with_scale(Vec3::splat(SIZE))))
    });
    let mut there = false;
    for (e, old, mut at) in &mut shown {
        match wanted {
            Some((age, stand)) if age == old.0 => {
                there = true;
                at.set_if_neq(stand);
            }
            _ => commands.entity(e).despawn(),
        }
    }
    if let Some((age, stand)) = wanted.filter(|_| !there) {
        let shape = library.built(&format!("pier{age}"), &mut meshes, |library| ships::quay(library, age));
        let team = session.play.as_ref().map_or(0, |play| usize::from(play.me));
        let look = (Mesh3d(shape), MeshMaterial3d(paints.ghost[0].clone()), tag(TEAMS[team], 0xff_ffff));
        commands.spawn((Promise(age), look, stand, NotShadowCaster));
    }
}

// ------------------------------------------------------------ ce que l'on en dit

/// Ce que ce port rapportera du large : pour celui que l'on a choisi.
pub fn fetch(play: &Play, picked: &Picked, buy: Option<Good>) -> Option<Command> {
    let ours = |id: &u32| play.world.building(*id).filter(|b| b.owner == play.me && b.done() && b.harbor.is_some());
    picked.buildings.iter().find_map(ours).map(|b| Command::Embark { port: b.id, buy })
}

/// Tout ce que l'on trouve au large et qui sert à cette époque.
pub fn wares(play: &Play) -> Vec<Good> {
    let age = play.world.age(play.me);
    play.world.offing.wares().filter(|g| g.current(age)).chain([Good::Coin]).collect()
}

/// Ce que fait son navire, à dire en une ligne.
#[derive(Clone, PartialEq, Debug)]
pub enum Doing {
    /// Des soldats adverses l'empêchent d'accoster ou de partir.
    Kept,
    /// Rien de trop à vendre.
    Idle,
    /// Il décharge, ou charge, ceci.
    Landing(Stock),
    Lading(Stock),
    /// En mer, de retour dans tant de secondes, avec cela s'il l'a déjà.
    Sailing(u32, Option<Stock>),
}

pub fn doing(play: &Play, port: &Building) -> Option<Doing> {
    let h = port.harbor.as_ref()?;
    let kept = play.world.besieged(port);
    Some(match h.leg {
        Leg::Landing if full(h) => Doing::Landing(h.load),
        Leg::Landing | Leg::Lading if kept => Doing::Kept,
        Leg::Lading if full(h) => Doing::Lading(h.load),
        Leg::Landing | Leg::Lading => Doing::Idle,
        Leg::Back if kept => Doing::Kept,
        leg => {
            let left = h.due(play.world.wind()).unwrap_or(0) * sim::TICK_MS as u32 / 1000;
            Doing::Sailing(left, (leg == Leg::Back).then_some(h.load))
        }
    })
}

pub fn tell(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, doing: &Doing) {
    let (text, load, ink) = match doing {
        Doing::Kept => (lang.get(T::ShipKept).into(), None, WARN),
        Doing::Idle => (lang.get(T::ShipIdle).into(), None, SOFT),
        Doing::Landing(load) => (lang.get(T::ShipLands).into(), Some(load), SOFT),
        Doing::Lading(load) => (lang.get(T::ShipLoads).into(), Some(load), SOFT),
        Doing::Sailing(left, load) => (lang.with(T::ShipBack, clock(*left)), load.as_ref(), INK),
    };
    p.spawn(look.text(&text, 15.0, ink));
    if let Some(load) = load {
        p.spawn(look.icon(Icon::Next, 15.0, SOFT));
        price(p, (look, studio), load, None, 15.0);
    }
}

pub struct PortPlugin;

impl Plugin for PortPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, (moor, promise).after(Hand).after(Posed).before(Sailing));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sim::grid::HEX;
    use sim::{MapSize, Setup, World};

    /// Les ports que l'on peut bâtir sur cette île, pas plus d'un par bout de rivage.
    fn lanes(world: &World) -> Vec<Vec<(i32, i32)>> {
        let grid = world.land.grid();
        let mut all: Vec<Vec<(i32, i32)>> = Vec::new();
        for (x, z) in (0..grid.len()).step_by(3).map(|i| grid.center(i)) {
            let lane = world.land.fits(Make::Market, x, z).ok().and_then(|()| world.lane(x, z));
            if let Some(lane) = lane.filter(|lane| all.iter().all(|other| other[1] != lane[1])) {
                all.push(lane);
            }
        }
        all
    }

    #[test]
    fn a_ship_never_runs_aground_and_never_spins() {
        for seed in ["BRAISE", "PORT28", "PORT12"] {
            let world = World::new(&Setup::new(seed, MapSize::Small, 2));
            let relief = Relief::new(&world.map);
            let lanes = lanes(&world);
            assert!(lanes.len() > 4, "{seed} : {} ports", lanes.len());
            for (k, lane) in lanes.iter().enumerate() {
                let course = Course::new(&world.map, &relief, lane, k % 6);
                let edge = course.long() - BEYOND;
                let steps = (edge / 0.1) as usize;
                for step in 0..steps {
                    let gone = step as f32 * 0.1;
                    let p = course.spot(gone);
                    assert!(relief.coast(p) < 0.0, "{seed} : à terre en {p}, à {gone} du quai");
                    let turned = to_turn(course.heading(gone, true), course.heading(gone + 0.1, true)).abs();
                    assert!(turned < 0.35, "{seed} : {turned} d'un coup, à {gone} du quai");
                }
                assert!(to_turn(course.heading(0.0, true), course.turn).abs() < 0.01, "la proue au large");
                assert!(to_turn(course.heading(0.0, false), course.turn).abs() < 0.01);
            }
        }
    }

    #[test]
    fn it_leaves_and_comes_back_gently() {
        let world = World::new(&Setup::new("BRAISE", MapSize::Small, 2));
        let relief = Relief::new(&world.map);
        let lane = lanes(&world).swap_remove(0);
        let course = Course::new(&world.map, &relief, &lane, 0);
        let reach = Harbor { lane, ..harbor() }.reach() as f32 / HEX as f32;
        let at = |gone: f32| course.shown(gone, reach);
        assert_eq!(at(0.0), 0.0);
        assert!(at(0.2) < 0.02 && at(5.2) - at(5.0) > 0.15);
        assert!((at(reach) - (course.long() - BEYOND)).abs() < 0.01, "au bord de la carte quand la simulation l'y met");
        assert!(at(reach + BEYOND) <= course.long() * 1.3);
    }

    fn harbor() -> Harbor {
        Harbor { lane: vec![], buy: None, leg: Leg::Out, gone: 0, wait: 0, load: Stock::default(), age: 0 }
    }

    /// Au large, il s'éloigne encore, puis revient : on ne le voit ni surgir ni disparaître.
    #[test]
    fn beyond_the_map_it_goes_on_then_turns_back() {
        let away = |wait| Harbor { lane: vec![(0, 0), (0, 10 * HEX)], leg: Leg::Away, wait, ..harbor() };
        assert_eq!((pace(&away(0)), pace(&away(AWAY))), (10.0, 10.0));
        assert!(pace(&away(AWAY / 2)) > 10.0 + BEYOND);
        assert!(!back(&away(10)) && back(&away(AWAY - 10)));
    }
}
