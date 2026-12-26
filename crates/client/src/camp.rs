//! Les mercenaires à l'écran : la bande qui attend autour de son feu, près de chaque comptoir, et la bannière que chacun porte
//! dans le dos. Crème, il n'est à personne ; une fois payé, il prend la couleur de qui l'emploie.
//!
//! La partie ne connaît pas ceux qui attendent : on les montre là où ils seront quand on les engagera. Les modèles sont ceux
//! de `tools/models/hire.ts`.

use bevy::prelude::*;
use sim::fauna::NOBODY;
use sim::{Band, Event, Good, Kind, Post, Stock, Twist, Unit};

use crate::fire::{CAMP, CAMPFIRE, Fire, Tinder};
use crate::folk::{HEED, TALK};
use crate::game::{Isle, Play, Session};
use crate::hand::{Hand, Picked};
use crate::hud::{Live, price};
use crate::leisure::frame;
use crate::look::Paints;
use crate::look::library::{Library, SIZE, piece};
use crate::look::studio::{Shot, Studio};
use crate::palette::{CREAM, TEAMS};
use crate::puff::{Fluff, Puffs};
use crate::relief::{dice, place, unplace};
use crate::text::{Lang, T, clock};
use crate::trade::posts;
use crate::ui::{INK, Look, SOFT, row};

/// Du feu à leurs armes, et ce qu'il leur faut de chaque côté.
const BEHIND: f32 = 1.5;
const WIDE: f32 = 0.6;
/// Chacun parle si longtemps, à tour de rôle.
const SPEECH: f32 = 2.6;
/// Il est temps de dire que le contrat finit, en pas de simulation.
pub const SOON: u32 = 900;

/// Le camp d'un comptoir que l'on connaît.
#[derive(Clone, PartialEq)]
pub struct Camp {
    pub post: u32,
    fire: Vec2,
    rack: Option<Vec2>,
    /// Ceux qui attendent. Personne, quand la bande est partie.
    pub band: Vec<Unit>,
}

/// La place de son joueur parmi les couleurs. Celui dont le contrat est fini n'est plus à personne.
pub fn livery(u: &Unit) -> u8 {
    if u.leaving() { NOBODY } else { u.owner }
}

fn home<'a>(play: &'a Play, u: &Unit) -> Option<&'a Camp> {
    let post = u.hire.filter(|_| u.owner == NOBODY)?.post;
    play.camps.iter().find(|c| c.post == post)
}

/// De quel côté il regarde en paraissant : vers le feu, pour qui attend.
pub fn stance(play: &Play, u: &Unit) -> f32 {
    let to = home(play, u).map(|c| c.fire - place(&play.world.map, u.x, u.z));
    to.map_or(u.id as f32 * 2.4, |to| to.x.atan2(to.y))
}

/// Ce que fait celui qui attend, et vers quoi il se tourne : l'un parle, les autres écoutent.
pub fn pose(play: &Play, u: &Unit, now: f32) -> Option<(usize, Option<Vec2>)> {
    let camp = home(play, u)?;
    let speaker = &camp.band[(now / SPEECH) as usize % camp.band.len()];
    let what = if speaker.id == u.id { TALK + frame(now, 1.7) } else { HEED + frame(now + dice(u.id) * 2.6, 2.6) };
    Some((what, Some(camp.fire)))
}

impl Camp {
    fn at(play: &Play, k: u32, post: &Post) -> Option<Self> {
        let (world, map) = (&play.world, &play.world.map);
        let yard = world.yard(post);
        let folk: Vec<Vec2> = world.camp(post).into_iter().map(|(_, x, z)| place(map, x, z)).collect();
        let free = |p: Vec2| {
            let (x, z) = unplace(map, p);
            world.land.free(x, z)
        };
        let fire = place(map, yard.0, yard.1);
        let mut spots = [0.0, 0.45, -0.45, 0.9, -0.9].map(|a: f32| fire + vec2(a.sin(), -a.cos()) * BEHIND).into_iter();
        let fits = |p: &Vec2| [-WIDE, 0.0, WIDE].iter().all(|x| free(*p + Vec2::X * *x));
        let rack = spots.find(|p| fits(p) && folk.iter().all(|f| f.distance(*p) > 0.85));
        // On a pu bâtir là.
        free(fire).then(|| Self { post: k, fire, rack, band: world.waiting(k) })
    }
}

/// Qui attend, et où. Une fois par seconde suffit, et dès qu'une bande s'en va.
fn muster(mut session: ResMut<Session>, mut last: Local<(u32, u32)>) {
    let games = session.games;
    let Some(play) = &mut session.play else { return };
    let now = (games, play.world.tick / 20);
    if *last != now || play.events.iter().any(|e| matches!(e, Event::Hired { .. })) {
        *last = now;
        let bands = play.world.rules.plays(Twist::Bands);
        play.camps = posts(play).filter(|_| bands).filter_map(|(k, post)| Camp::at(play, k, post)).collect();
    }
}

/// Le feu d'un camp, et le râtelier derrière.
#[derive(Component)]
struct Ground {
    camp: (u32, Vec2, Option<Vec2>),
    flame: Option<Entity>,
}

#[allow(clippy::too_many_arguments)]
fn pitch(
    mut commands: Commands,
    session: Res<Session>,
    (isle, paints, tinder): (Res<Isle>, Res<Paints>, Res<Tinder>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut grounds: Query<(Entity, &mut Ground)>,
    mut fires: Query<&mut Fire>,
    mut game: Local<u32>,
) {
    let play = session.play.as_ref().filter(|_| *game == session.games);
    *game = session.games;
    let (Some(play), Some(relief)) = (play, &isle.relief) else {
        grounds.iter().for_each(|(e, _)| commands.entity(e).despawn());
        return;
    };
    let same = |g: &Ground, c: &Camp| g.camp == (c.post, c.fire, c.rack);
    for (e, mut ground) in &mut grounds {
        let Some(camp) = play.camps.iter().find(|c| same(&ground, c)) else {
            commands.entity(e).despawn();
            continue;
        };
        // On ne laisse pas brûler un feu que personne ne garde.
        match (camp.band.is_empty(), ground.flame) {
            (true, Some(flame)) => {
                if let Ok(mut fire) = fires.get_mut(flame) {
                    fire.want = 0.0;
                }
                ground.flame = None;
            }
            (false, None) => {
                let flame = tinder.light(&paints, CAMP, Vec3::Y * 0.05, CAMPFIRE * 0.8);
                ground.flame = Some(commands.spawn((flame, ChildOf(e))).id());
            }
            _ => {}
        }
    }
    for camp in play.camps.iter().filter(|c| !grounds.iter().any(|(_, g)| same(g, c))) {
        let floor = |p: Vec2| relief.floor(p) - 0.02;
        let mut put = |name: &str| piece(&paints, library.mesh(name, &mut meshes), CREAM, 0xff_ffff);
        let at = Transform::from_xyz(camp.fire.x, floor(camp.fire), camp.fire.y).with_scale(Vec3::splat(SIZE));
        let ground = Ground { camp: (camp.post, camp.fire, camp.rack), flame: None };
        let e = commands.spawn((ground, put("campfire"), at)).id();
        if let Some(p) = camp.rack {
            let off = vec3(p.x - camp.fire.x, floor(p) - floor(camp.fire), p.y - camp.fire.y) / SIZE;
            let turn = Quat::from_rotation_y((camp.fire.x - p.x) * 0.5);
            commands.spawn((put("hire:rack"), Transform::from_translation(off).with_rotation(turn), ChildOf(e)));
        }
    }
}

/// Un peu de poussière quand ils lèvent le camp, et quand ils s'en retournent.
fn dust(
    mut commands: Commands,
    session: Res<Session>,
    (isle, puffs): (Res<Isle>, Res<Puffs>),
    mut last: Local<(u32, Vec<(u32, i32, i32)>)>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let hired = play.world.units.iter().filter(|u| u.hire.is_some());
    let now: Vec<(u32, i32, i32)> = hired.map(|u| (u.id, u.x, u.z)).collect();
    let (game, was) = std::mem::replace(&mut *last, (session.games, now));
    if game != session.games {
        return;
    }
    let now = &last.1;
    let fell = |id: u32| play.events.iter().any(|e| matches!(e, Event::Died(u) if u.id == id));
    let come = now.iter().filter(|n| !was.iter().any(|w| w.0 == n.0));
    let gone = was.iter().filter(|w| !now.iter().any(|n| n.0 == w.0) && !fell(w.0));
    for (_, x, z) in come.chain(gone).filter(|(_, x, z)| play.sees(*x, *z)) {
        let p = place(&play.world.map, *x, *z);
        puffs.ring(&mut commands, Fluff::Dust, vec3(p.x, relief.floor(p), p.y), 0.2, 4);
    }
}

/// Un mercenaire que l'on montre : sa bannière part de ce point de son dos.
#[derive(Component)]
pub struct Bearer {
    age: u8,
    team: u8,
    at: Transform,
}

impl Bearer {
    pub fn of(u: &Unit, at: Vec3, size: f32) -> Option<Self> {
        let lean = Quat::from_rotation_x(-0.07);
        let at = Transform::from_translation(at).with_rotation(lean).with_scale(Vec3::splat(size));
        u.hire.map(|_| Self { age: u.age, team: livery(u), at })
    }
}

fn hoist(
    mut commands: Commands,
    paints: Res<Paints>,
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    new: Query<(Entity, &Bearer), Added<Bearer>>,
) {
    for (e, bearer) in &new {
        let mesh = library.mesh(&format!("hire:flag@{}", bearer.age + 1), &mut meshes);
        let flag = piece(&paints, mesh, TEAMS[usize::from(bearer.team)], 0xff_ffff);
        commands.spawn((flag, bearer.at, ChildOf(e)));
    }
}

// ------------------------------------------------------------ ce que l'on en dit

/// Le contrat qui finit le premier, parmi ceux que l'on a choisis.
pub fn contract(play: &Play, picked: &Picked) -> Option<u32> {
    let hired = picked.units.iter().filter_map(|id| play.world.unit(*id)?.hire);
    hired.min_by_key(|h| (h.until, h.post)).map(|h| h.post)
}

/// Est-elle à notre service ?
pub fn ours(play: &Play, post: u32) -> bool {
    matches!(play.world.band(play.me, post), Band::Ours(_))
}

/// Ce que demande cette bande pour venir, ou pour rester.
pub fn fee(play: &Play, post: u32) -> Stock {
    let mut cost = Stock::default();
    // Elle n'est pas libre : on dit ce qu'elle demande d'habitude.
    cost[Good::Coin as usize] = play.world.fee(play.me, post).unwrap_or_else(|| play.world.posts[post as usize].fee());
    cost
}

/// Pourquoi l'on ne peut pas l'engager ou la garder plus longtemps. Rien : on peut.
pub fn refusal(play: &Play, post: u32, lang: Lang) -> String {
    let (world, me) = (&play.world, play.me);
    let no = match (world.fee(me, post), world.band(me, post)) {
        (Some(_), _) if world.affords(me, &fee(play, post)) => return String::new(),
        (Some(_), _) => T::NoCoins,
        (None, Band::Ours(_)) => T::BandLonger,
        (None, Band::Away(Some(_), _)) => T::BandTaken,
        _ => T::BandResting,
    };
    lang.get(no).into()
}

/// Le temps qu'il reste à cette bande, à notre service ou avant son retour.
pub fn left(play: &Play, post: u32) -> (String, u32) {
    let (Band::Ours(left) | Band::Away(_, left)) = play.world.band(play.me, post) else { return (String::new(), 0) };
    (clock(left.div_ceil(20)), left)
}

/// Sous ce que vend un comptoir : la bande qui y campe, puis son prix, ou le temps qu'il lui reste.
pub fn board(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, play: &Play, k: u32) {
    let Some(post) = play.world.posts.get(k as usize).filter(|_| play.world.rules.plays(Twist::Bands)) else { return };
    let state = play.world.band(play.me, k);
    p.spawn((row(9.0), Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.text(lang.get(T::Mercenaries), 15.0, SOFT));
        for kind in Kind::ALL {
            let n = post.band().iter().filter(|k| **k == kind).count();
            if n > 0 {
                p.spawn((row(0.0), Pickable::IGNORE)).with_children(|p| {
                    let light = if matches!(state, Band::Away(..)) { 0.5 } else { 1.0 };
                    p.spawn(studio.photo(Shot::of(kind, post.ground), usize::from(play.me), 36.0, light));
                    p.spawn(look.strong(&format!("×{n}"), 15.0, INK));
                });
            }
        }
        let text = match state {
            Band::Ready => return price(p, (look, studio), &fee(play, k), None, 17.0),
            Band::Ours(_) => T::BandStays,
            Band::Away(..) => T::BandBack,
        };
        p.spawn(look.text(lang.get(text), 15.0, SOFT));
        p.spawn((Live::Contract(k), look.strong("", 16.0, INK)));
    });
}

pub struct CampPlugin;

impl Plugin for CampPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, (muster.before(Hand), (pitch, dust, hoist).after(Hand)));
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use sim::{Command, Fog, GameMap, MapSize, Order, Setup};

    use super::*;

    /// Ceux que l'on voit attendre sont ceux que l'on aura, à la même place.
    #[test]
    fn those_who_wait_are_those_who_come() {
        let mut map = GameMap::generate(&Setup::new("BANDE1", MapSize::Small, 2));
        map.setup.rules.fog = Fog::Clear;
        let mut play = Play::new(Arc::new(map), 0, false);
        let camp = Camp::at(&play, 0, &play.world.posts[0]).expect("un camp");
        assert!(camp.rack.is_some() && camp.band.iter().all(|u| livery(u) == NOBODY));
        play.world.stock[0][Good::Coin as usize] = 900;
        assert!(refusal(&play, 0, Lang::Fr).is_empty());
        play.world.step(&[Order { player: 0, command: Command::Hire { post: 0 } }]);
        let who = |u: &Unit| (u.kind, u.x, u.z, u.age, u.ground);
        let ours: Vec<_> = play.world.units.iter().filter(|u| u.hire.is_some()).map(who).collect();
        assert_eq!(camp.band.iter().map(who).collect::<Vec<_>>(), ours);
        let camp = Camp::at(&play, 0, &play.world.posts[0]).expect("un camp vide");
        assert!(camp.band.is_empty());
    }

    #[test]
    fn every_age_has_its_banner() {
        let library = Library::default();
        assert!((1..=6).all(|age| library.has(&format!("hire:flag@{age}"))) && library.has("hire:rack"));
    }
}
