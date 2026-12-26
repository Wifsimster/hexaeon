//! Le commerce à l'écran : les comptoirs, la piste de chaque route, et ce que l'on choisit d'y vendre.

use std::collections::VecDeque;

use bevy::light::NotShadowCaster;
use bevy::mesh::MeshTag;
use bevy::prelude::*;
use bevy::ui::UiTransform;
use sim::grid::HEX;
use sim::math::length;
use sim::roads::End;
use sim::trade::{CARAVANS, POST_RADIUS};
use sim::{Biome, Building, Command, Deal, Event, GameMap, Good, Kind, Make, Post, Route, Stock, Target, Unit};

use crate::about;
use crate::camp;
use crate::eye::{Eye, Posed};
use crate::game::{Isle, Play, Session};
use crate::hand::{Do, Hand, Picked};
use crate::hud::{Hint, WARN, price};
use crate::icons::Icon;
use crate::look::Paints;
use crate::look::library::{Library, SIZE, piece, tag};
use crate::look::studio::{Shot, Studio};
use crate::marks::{Ink, Marks};
use crate::palette::{CREAM, TEAMS};
use crate::port::{self, Course};
use crate::relics;
use crate::relief::{dice, place};
use crate::settings::Settings;
use crate::text::{Lang, T};
use crate::town;
use crate::ui::*;
use crate::units::seen;

/// Au-delà, les comptoirs sont dessinés plus simplement.
const DETAIL: f32 = 30.0;
/// Les formes d'un comptoir : une tente, un ponton, un abri de pierre.
pub const STALLS: usize = 3;
/// Sa hauteur, pour le désigner.
pub const TALL: f32 = 1.5;
/// Pour combien d'unités l'on donne un prix, et de combien il s'écarte de l'habitude quand on le signale.
const LOT: i32 = 10;
const DRIFT: i32 = 4;
/// Le temps qu'une poignée de pièces met à s'envoler.
const FLIGHT: f32 = 1.5;

/// La monnaie de chaque époque, de 0 à 5.
pub fn coin(age: usize) -> String {
    format!("coin{}", age + 1)
}

pub fn stall(ground: Biome) -> usize {
    match ground {
        Biome::Coast | Biome::Marsh => 1,
        Biome::Mountain | Biome::Volcano => 2,
        Biome::Meadow | Biome::Forest => 0,
    }
}

pub fn radius() -> f32 {
    POST_RADIUS as f32 / HEX as f32
}

/// Les comptoirs que l'on connaît.
pub fn posts(play: &Play) -> impl Iterator<Item = (u32, &Post)> {
    (0..).zip(&play.world.posts).filter(|(_, p)| play.knows(p.x, p.z))
}

/// Le sol qu'ils occupent, et celui des ruines, sous un numéro qu'aucun bâtiment n'aura.
pub fn grounds(play: &Play) -> impl Iterator<Item = (u32, Vec2, f32)> {
    let map = &play.world.map;
    let ruins = relics::stones(play).map(|(id, _, s)| (id, place(map, s.x, s.z), town::radius(s.make)));
    posts(play).map(|(k, p)| (u32::MAX - k, place(map, p.x, p.z), radius())).chain(ruins)
}

// ------------------------------------------------------------ ce que l'on commande

/// Le marché dont on parle : celui que l'on a choisi, ou celui des caravanes que l'on a choisies.
pub fn market<'a>(play: &'a Play, picked: &Picked) -> Option<&'a Building> {
    let world = &play.world;
    let ours = |id: u32| world.building(id).filter(|b| b.owner == play.me && b.make == Make::Market && b.done());
    if picked.units.is_empty() {
        return picked.buildings.iter().find_map(|id| ours(*id));
    }
    let folk: Vec<&Unit> = picked.units.iter().filter_map(|id| world.unit(*id)).collect();
    let all = folk.iter().all(|u| u.kind == Kind::Caravan);
    folk.first().filter(|_| all).and_then(|u| ours(u.market()?))
}

/// Peut-on y envoyer des caravanes ? Un comptoir que l'on connaît, ou le marché d'un autre.
pub fn trades(play: &Play, on: Target) -> bool {
    match on {
        Target::Post(k) => posts(play).any(|(post, _)| post == k),
        Target::Building(id) => play.building(id).is_some_and(|b| b.owner != play.me && b.make == Make::Market && b.done()),
        _ => false,
    }
}

/// Le marché qui servirait le mieux cet endroit : un sans route, sinon le plus proche.
pub fn closest(play: &Play, to: Target) -> Option<&Building> {
    let (x, z) = whereabouts(play, to)?;
    let mine = play.world.buildings.iter().filter(|b| b.owner == play.me && b.make == Make::Market && b.done());
    mine.min_by_key(|b| (b.route.is_some(), length(b.x - x, b.z - z), b.id))
}

pub fn send(market: &Building, to: Target) -> Command {
    Command::Route { market: market.id, route: Some(Route::to(to)) }
}

/// Changer ce que ce marché vend ou rapporte, sans changer de route.
pub fn choose(play: &Play, picked: &Picked, what: Do) -> Option<Command> {
    let market = market(play, picked)?;
    let route = market.route?;
    let route = match what {
        Do::Sell(sell) => Route { sell, ..route },
        Do::Buy(buy) => Route { buy, ..route },
        _ => return None,
    };
    Some(Command::Route { market: market.id, route: Some(route) })
}

/// La touche du ralliement, quand il s'agit de commerce.
pub fn rally(play: &Play, picked: &Picked) -> Option<Do> {
    let here = picked.look.filter(|on| trades(play, *on) && closest(play, *on).is_some());
    market(play, picked).map(|_| Do::Route).or(here.map(Do::Trade))
}

fn whereabouts(play: &Play, on: Target) -> Option<(i32, i32)> {
    match on {
        Target::Post(k) => play.world.posts.get(k as usize).map(|p| (p.x, p.z)),
        Target::Building(id) => play.building(id).or(play.world.building(id)).map(|b| (b.x, b.z)),
        _ => None,
    }
}

// ------------------------------------------------------------ sur l'île

#[derive(Component)]
struct Stall {
    post: u32,
    dye: u32,
    light: bool,
}

/// La couleur de sa bannière : celle de qui y envoie ses caravanes, la sienne d'abord.
fn banner(play: &Play, post: u32) -> u32 {
    let guests = play.buildings().filter(|b| b.route.is_some_and(|r| r.to == Target::Post(post))).map(|b| b.owner);
    guests.min_by_key(|who| (*who != play.me, *who)).map_or(CREAM, |who| TEAMS[usize::from(who)])
}

#[allow(clippy::too_many_arguments)]
fn raise(
    mut commands: Commands,
    session: Res<Session>,
    (isle, eye, paints): (Res<Isle>, Res<Eye>, Res<Paints>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut stalls: Query<(Entity, &mut Stall, &mut Mesh3d, &mut MeshTag)>,
    mut game: Local<u32>,
) {
    let play = session.play.as_ref().filter(|_| *game == session.games);
    *game = session.games;
    let (Some(play), Some(relief)) = (play, &isle.relief) else {
        stalls.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    let light = eye.far > DETAIL;
    let name = |ground: Biome| format!("outpost{}{}", stall(ground), if light { "~" } else { "" });
    let mut known = Vec::new();
    for (_, mut old, mut mesh, mut dyes) in &mut stalls {
        known.push(old.post);
        if old.light != light {
            old.light = light;
            mesh.0 = library.mesh(&name(play.world.posts[old.post as usize].ground), &mut meshes);
        }
        let dye = banner(play, old.post);
        if old.dye != dye {
            old.dye = dye;
            *dyes = tag(dye, 0xff_ffff);
        }
    }
    for (k, post) in posts(play).filter(|(k, _)| !known.contains(k)) {
        let (p, dye) = (place(&play.world.map, post.x, post.z), banner(play, k));
        // La façade vers la personne qui joue, ou presque.
        let turn = Quat::from_rotation_y((dice(k * 7 + 3) - 0.5) * 0.9);
        let at = Transform::from_xyz(p.x, relief.floor(p) - 0.02, p.y).with_rotation(turn).with_scale(Vec3::splat(SIZE));
        let look = piece(&paints, library.mesh(&name(post.ground), &mut meshes), dye, 0xff_ffff);
        commands.spawn((Stall { post: k, dye, light }, look, at));
    }
}

/// Le chemin d'une route, tel que ses caravanes le suivent.
pub struct Road {
    market: u32,
    to: Target,
    open: bool,
    /// Ce qu'étaient les routes quand on l'a lu, si ses caravanes en ont une.
    paved: Option<u32>,
    pub path: Vec<Vec2>,
}

/// Les siennes. On ne cherche leur chemin que lorsqu'elles changent.
#[derive(Resource, Default)]
pub struct Roads {
    game: u32,
    pub all: Vec<Road>,
}

/// Le plus court chemin d'un point à un autre, sans les détours d'une case à la suivante.
fn path(map: &GameMap, from: (i32, i32), to: (i32, i32)) -> Vec<Vec2> {
    let t = &map.terrain;
    let (Some(first), Some(last)) = (t.grid.cell_at(from.0, from.1), t.grid.cell_at(to.0, to.1)) else { return vec![] };
    let flow = t.flow_to(&[last]);
    let mut cells = vec![first];
    while let Some(next) = t.open(cells[cells.len() - 1]).min_by_key(|j| flow[*j])
        && flow[next] < flow[cells[cells.len() - 1]]
    {
        cells.push(next);
    }
    if cells.last() != Some(&last) {
        return vec![];
    }
    let mut left: VecDeque<(i32, i32)> = cells[1..].iter().map(|c| t.grid.center(*c)).collect();
    left.pop_back();
    left.push_back(to);
    // Droit devant tant que rien ne gêne.
    let clear = |a: (i32, i32), b: (i32, i32)| {
        let steps = length(b.0 - a.0, b.1 - a.1) / 300 + 1;
        let mut was = t.grid.cell_at(a.0, a.1);
        (1..=steps).all(|k| {
            let now = t.grid.cell_at(a.0 + (b.0 - a.0) * k / steps, a.1 + (b.1 - a.1) * k / steps);
            let same = now == was || was.zip(now).is_some_and(|(a, b)| t.walkable(b) && t.linked(a, b));
            was = now;
            same
        })
    };
    let mut points = vec![from];
    while let Some(mut next) = left.pop_front() {
        let here = points[points.len() - 1];
        while let Some(after) = left.front().copied().filter(|p| clear(here, *p)) {
            next = after;
            left.pop_front();
        }
        points.push(next);
    }
    points.into_iter().map(|(x, z)| place(map, x, z)).collect()
}

/// Raccourcit les deux bouts d'un chemin : il va d'un mur à l'autre.
fn trimmed(mut path: Vec<Vec2>, first: f32, last: f32) -> Vec<Vec2> {
    let n = path.len();
    if n >= 2 {
        let (a, b) = (path[1] - path[0], path[n - 2] - path[n - 1]);
        path[0] += a.clamp_length_max(first);
        path[n - 1] += b.clamp_length_max(last);
    }
    path
}

/// La route que ses caravanes empruntent, une fois tracée.
fn paved(play: &Play, market: u32, to: Target) -> Option<Vec<Vec2>> {
    let leads = |end: End| match to {
        Target::Post(k) => end == End::Post(k),
        Target::Building(id) => end == End::Market(id),
        _ => false,
    };
    let way = play.world.roads.ways.iter().find(|w| w.from == market && leads(w.end) && !w.path.is_empty())?;
    Some(way.path.iter().map(|(x, z)| place(&play.world.map, *x, *z)).collect())
}

fn survey(session: Res<Session>, mut roads: ResMut<Roads>) {
    let Some(play) = &session.play else {
        roads.bypass_change_detection().all.clear();
        return;
    };
    let roads = roads.bypass_change_detection();
    if roads.game != session.games {
        *roads = Roads { game: session.games, all: vec![] };
    }
    let world = &play.world;
    let mine: Vec<(&Building, Target)> =
        world.buildings.iter().filter(|b| b.owner == play.me).filter_map(|b| Some((b, b.route?.to))).collect();
    let version = world.roads.version;
    roads.all.retain(|r| mine.iter().any(|(b, to)| (b.id, *to) == (r.market, r.to)) && r.paved.is_none_or(|was| was == version));
    for (b, to) in mine {
        if let Some(road) = roads.all.iter_mut().find(|r| r.market == b.id) {
            road.open = world.open(b);
            if road.paved.is_none()
                && let Some(path) = paved(play, b.id, to)
            {
                (road.path, road.paved) = (path, Some(version));
            }
        } else if let Some(path) = paved(play, b.id, to) {
            roads.all.push(Road { market: b.id, to, open: world.open(b), paved: Some(version), path });
        } else if let Some(there) = whereabouts(play, to) {
            let far = if let Target::Post(_) = to { radius() } else { town::radius(Make::Market) };
            let path = trimmed(path(&world.map, (b.x, b.z), there), town::radius(Make::Market), far);
            roads.all.push(Road { market: b.id, to, open: world.open(b), paved: None, path });
        }
    }
}

/// La piste au sol : claire pour le marché dont on parle, discrète pour les autres, et inutile quand la route se voit.
fn trace(session: Res<Session>, (isle, picked, roads): (Res<Isle>, Res<Picked>, Res<Roads>), mut marks: ResMut<Marks>) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let chosen = market(play, &picked).map(|b| b.id);
    for road in &roads.all {
        let ink = match () {
            () if !road.open => Ink::Warn,
            () if chosen == Some(road.market) || picked.look == Some(road.to) => Ink::White,
            () if road.paved.is_some() => continue,
            () => Ink::Sand,
        };
        road.path.windows(2).for_each(|leg| marks.line(relief, leg[0], leg[1], ink));
    }
}

/// Une poignée de pièces qui s'envole : on vient de vendre, ou de payer.
#[derive(Component)]
struct Won(f32, Vec3);

#[allow(clippy::too_many_arguments)]
fn cheer(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    (isle, look, paints): (Res<Isle>, Res<Look>, Res<Paints>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut all: Query<(Entity, &mut Won, &mut Transform)>,
) {
    for (e, mut won, mut at) in &mut all {
        won.0 += time.delta_secs() / FLIGHT;
        let t = won.0;
        at.translation = won.1 + Vec3::Y * (1.0 - (1.0 - t).powi(3)) * 1.3;
        at.rotation = Quat::from_rotation_y(t * 5.0) * Quat::from_rotation_x(0.5);
        at.scale = Vec3::splat(SIZE * 1.5 * (t * 7.0).min(1.0) * ((1.0 - t) * 5.0).clamp(0.0, 1.0));
        if t >= 1.0 {
            commands.entity(e).despawn();
        }
    }
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    for event in &play.events {
        let p = match event {
            Event::Traded { unit, coin: 1.. } => play.unit(*unit).map(|u| seen(play, u)),
            // Un navire que l'on finit de décharger.
            Event::Landed { port, .. } => {
                let port = play.building(*port).filter(|b| play.watches(b));
                port.and_then(|b| Course::of(play, relief, b)).map(|course| course.spot(0.0))
            }
            // Une bande que l'on engage est payée devant l'étal.
            Event::Hired { player, post, .. } => {
                let post = play.world.posts.get(*post as usize).filter(|p| *player == play.me || play.sees(p.x, p.z));
                post.map(|p| place(&play.world.map, p.x, p.z) + Vec2::Y * radius())
            }
            _ => None,
        };
        let Some(p) = p else { continue };
        let from = vec3(p.x, relief.floor(p) + 0.8, p.y);
        let look = piece(&paints, library.mesh(&coin(look.age), &mut meshes), 0xff_ffff, 0xff_ffff);
        commands.spawn((Won(0.0, from), look, Transform::from_translation(from).with_scale(Vec3::ZERO), NotShadowCaster));
    }
}

// ------------------------------------------------------------ ce que l'on en dit

type Tools<'a> = (&'a Look, &'a Studio);

/// Ce que montre la carte de cette chose, pour savoir quand la refaire.
pub fn state(play: &Play, on: Target) -> String {
    let world = &play.world;
    match on {
        Target::Post(k) => {
            let band = std::mem::discriminant(&world.band(play.me, k));
            format!("{:?}{}{band:?}{:?}", quotes(play, k), closest(play, on).is_some(), world.fee(play.me, k))
        }
        Target::Building(id) => match world.building(id).filter(|b| b.make == Make::Market && b.owner == play.me) {
            Some(b) => {
                let sea = b.harbor.as_ref().map(|h| (h.buy, port::wares(play)));
                format!("{:?}{}{}{sea:?}{:?}", b.route, world.open(b), world.caravans(id), traded(play).collect::<Vec<_>>())
            }
            None => String::new(),
        },
        Target::Unit(id) => match world.unit(id).filter(|u| u.kind == Kind::Caravan) {
            Some(u) => format!("{:?}", u.load),
            None => String::new(),
        },
        Target::Node(_) | Target::Beast(_) | Target::Ruin(_) | Target::Giant => String::new(),
    }
}

/// Ce dont il vaut la peine de parler : ce qui sert à cette époque, et ce qu'il nous reste des autres.
fn traded(play: &Play) -> impl Iterator<Item = Good> + use<> {
    let (age, have) = (play.world.age(play.me), play.world.stock[usize::from(play.me)]);
    Good::ALL.into_iter().filter(move |g| g.sells() && (g.current(age) || have[*g as usize] > 0))
}

/// Pour chaque matière : ce comptoir la vend-il, à quel prix, et où en est ce prix par rapport à l'habitude.
fn quotes(play: &Play, k: u32) -> Vec<(Good, bool, i32, i32)> {
    let Some(post) = play.world.posts.get(k as usize) else { return vec![] };
    // Ce que l'on touche dépend du chemin : on compte depuis le marché qui viendrait.
    let served = play.world.buildings.iter().find(|b| b.owner == play.me && b.route.is_some_and(|r| r.to == Target::Post(k)));
    let far = served.or(closest(play, Target::Post(k))).map_or(0, |b| length(b.x - post.x, b.z - post.z));
    let quote = |g: Good| {
        let sells = post.sells(g);
        let drift = post.rate(g) - post.usual(g);
        let drift = if drift.abs() < DRIFT { 0 } else { drift.signum() };
        (g, sells, if sells { post.asks(g, LOT) } else { post.pays(g, LOT, far) }, drift)
    };
    traded(play).map(quote).collect()
}

/// Sous le nom d'un comptoir : ce qu'il vend, ce qu'il achète, et à quel prix.
pub fn board(p: &mut ChildSpawnerCommands, (look, studio): Tools, lang: Lang, play: &Play, k: u32) {
    let all = quotes(play, k);
    for (title, sells) in [(T::PostSells, true), (T::PostBuys, false)] {
        p.spawn((row(12.0), Pickable::IGNORE)).with_children(|p| {
            p.spawn((look.text(lang.get(title), 15.0, SOFT), Node { min_width: px(62), ..default() }));
            for (good, _, coins, drift) in all.iter().filter(|q| q.1 == sells) {
                p.spawn((row(4.0), Pickable::IGNORE)).with_children(|p| {
                    p.spawn(studio.good(*good, 30.0));
                    p.spawn(look.strong(&coins.to_string(), 17.0, INK));
                    // Un prix qui monte arrange quand on vend, pas quand on achète.
                    let (tip, ink) = (if *drift > 0 { -90.0 } else { 90.0 }, if (*drift > 0) == sells { BAD } else { GOOD });
                    if *drift != 0 {
                        p.spawn(look.icon(Icon::Next, 14.0, ink)).insert(UiTransform::from_rotation(Rot2::degrees(tip)));
                    }
                });
            }
        });
    }
    p.spawn((row(5.0), Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.text(&lang.with(T::PerLot, LOT), 14.0, SOFT));
        p.spawn(studio.good(Good::Coin, 20.0));
        let text = if closest(play, Target::Post(k)).is_some() { T::FartherPays } else { T::NeedsMarket };
        p.spawn(look.text(lang.get(text), 14.0, SOFT));
    });
    camp::board(p, (look, studio), lang, play, k);
}

/// L'affaire que ferait la prochaine caravane de ce marché, ou ce que fait son navire. Cela change avec la réserve et le
/// temps qui passe : cela vit sur place.
#[derive(Component)]
pub struct Bargain {
    market: u32,
    sea: bool,
    last: String,
}

impl Bargain {
    fn new(market: u32, sea: bool) -> Self {
        Self { market, sea, last: String::new() }
    }
}

fn bargain(
    mut commands: Commands,
    (look, studio, settings, session): (Res<Look>, Res<Studio>, Res<Settings>, Res<Session>),
    mut all: Query<(Entity, &mut Bargain)>,
) {
    let Some(play) = &session.play else { return };
    for (e, mut line) in &mut all {
        let Some(b) = play.world.building(line.market) else { continue };
        let (doing, deal) = if line.sea { (port::doing(play, b), None) } else { (None, play.world.deal(b)) };
        let state = format!("{deal:?}{doing:?}{:?}", settings.lang);
        if line.last == state {
            continue;
        }
        line.last = state;
        commands.entity(e).despawn_children().with_children(|p| match (doing, deal) {
            (Some(doing), _) => port::tell(p, (&look, &studio), settings.lang, &doing),
            (_, Some(deal)) => swap(p, (&look, &studio), &deal),
            _ => _ = p.spawn(look.text(settings.lang.get(T::NothingToSell), 15.0, SOFT)),
        });
    }
}

/// Ce que l'on vend, ce que l'on en tire, et ce que l'on rapporte.
fn swap(p: &mut ChildSpawnerCommands, (look, studio): Tools, deal: &Deal) {
    let steps = deal.sell.into_iter().chain((deal.gain > 0).then_some((Good::Coin, deal.gain))).chain(deal.buy);
    for (k, (good, n)) in steps.enumerate() {
        if k > 0 {
            p.spawn(look.icon(Icon::Next, 15.0, SOFT));
        }
        let mut one = Stock::default();
        one[good as usize] = n;
        price(p, (look, studio), &one, None, 15.0);
    }
}

/// Une rangée de matières dont on en choisit une, ou aucune : le marché choisit alors tout seul.
fn choice(
    p: &mut ChildSpawnerCommands,
    (look, studio): Tools,
    lang: Lang,
    (title, hint): (T, T),
    now: Option<Good>,
    all: &[(Good, Do)],
    auto: Do,
) {
    p.spawn((row(6.0), Pickable::IGNORE)).with_children(|p| {
        p.spawn((look.text(lang.get(title), 15.0, SOFT), Node { min_width: px(76), ..default() }));
        let node = |wide: f32| Node { width: px(wide), height: px(36), ..default() };
        p.spawn((look.button(node(58.0), look.choice(now.is_none()), auto), Hint::new(title, hint))).with_children(|p| {
            p.spawn(look.strong(lang.get(T::Auto), 14.0, INK));
        });
        for (good, act) in all {
            let hint = Hint::new(about::good(*good), hint);
            p.spawn((look.button(node(40.0), look.choice(now == Some(*good)), *act), hint)).with_children(|p| {
                p.spawn(studio.good(*good, 30.0));
            });
        }
    });
}

/// Sous le nom d'un port : ce que fait son navire, et ce qu'il rapportera.
fn harbor(p: &mut ChildSpawnerCommands, tools: Tools, lang: Lang, play: &Play, b: &Building, buy: Option<Good>) {
    p.spawn((Node { min_height: px(34), ..row(9.0) }, Pickable::IGNORE)).with_children(|p| {
        p.spawn(tools.1.photo(Shot::Ship, usize::from(b.owner), 46.0, 1.0));
        p.spawn((Bargain::new(b.id, true), Node { min_width: px(300), ..row(8.0) }, Pickable::IGNORE));
    });
    let buys: Vec<_> = port::wares(play).into_iter().map(|g| (g, Do::Fetch(Some(g)))).collect();
    choice(p, tools, lang, (T::FromSea, T::FromSeaHint), buy, &buys, Do::Fetch(None));
}

/// Sous le nom d'un marché : son navire s'il est au bord de l'eau, ses caravanes, sa route, et les deux choix que l'on y a.
pub fn ledger(p: &mut ChildSpawnerCommands, tools: Tools, lang: Lang, play: &Play, b: &Building) {
    let (look, studio) = tools;
    let world = &play.world;
    if let Some(h) = &b.harbor {
        harbor(p, tools, lang, play, b, h.buy);
    }
    let Some(route) = b.route else {
        // Un port a déjà de quoi faire.
        p.spawn(look.text(lang.get(T::NoRoute), 15.0, if b.harbor.is_some() { SOFT } else { WARN }));
        return;
    };
    p.spawn((Node { min_height: px(34), ..row(9.0) }, Pickable::IGNORE)).with_children(|p| {
        let count = format!("{} / {CARAVANS}", world.caravans(b.id));
        p.spawn(studio.photo(Shot::Folk(Kind::Caravan), usize::from(b.owner), 34.0, 1.0));
        p.spawn(look.strong(&count, 16.0, INK));
        p.spawn(look.icon(Icon::Next, 17.0, SOFT));
        match route.to {
            Target::Post(k) => {
                if let Some(post) = world.posts.get(k as usize) {
                    p.spawn(studio.stall(stall(post.ground), 34.0));
                }
            }
            to => {
                let team = play.owner(to).map_or(0, usize::from);
                let there = if let Target::Building(id) = to { world.building(id) } else { None }.unwrap_or(b);
                p.spawn(studio.photo(Shot::House(Make::Market, there.ground, there.age), team, 34.0, 1.0));
                if !world.open(b) {
                    p.spawn(look.text(&lang.with(T::RouteWaits, team + 1), 15.0, WARN));
                }
            }
        }
        if world.open(b) {
            let node = Node { margin: UiRect::left(px(6)), min_width: px(210), ..row(8.0) };
            p.spawn((Bargain::new(b.id, false), node, Pickable::IGNORE));
        }
    });
    let post = if let Target::Post(k) = route.to { world.posts.get(k as usize) } else { None };
    let sold = |g: &Good| post.is_none_or(|p| !p.sells(*g));
    let sells: Vec<_> = traded(play).filter(sold).map(|g| (g, Do::Sell(Some(g)))).collect();
    choice(p, tools, lang, (T::ToSell, T::ToSellHint), route.sell, &sells, Do::Sell(None));
    // Chez un autre joueur, on ne rapporte que des pièces.
    if let Some(post) = post {
        let wares = post.wares().filter(|g| g.current(world.age(play.me)));
        let buys: Vec<_> = wares.chain([Good::Coin]).map(|g| (g, Do::Buy(Some(g)))).collect();
        choice(p, tools, lang, (T::ToBuy, T::ToBuyHint), route.buy, &buys, Do::Buy(None));
    }
}

/// Ce qu'une caravane transporte.
pub fn load(p: &mut ChildSpawnerCommands, tools: Tools, u: &Unit) {
    price(p, tools, &u.load, None, 15.0);
}

pub struct TradePlugin;

impl Plugin for TradePlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Roads>()
            .add_systems(Update, ((raise, survey, trace, cheer).chain().after(Hand).after(Posed), bargain));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::look::library::Library;
    use sim::{MapSize, Setup};

    #[test]
    fn every_age_has_its_coin_and_every_ground_its_stall() {
        let library = Library::default();
        for age in 0..6 {
            assert!(library.has(&coin(age)), "{age}");
        }
        assert!(Biome::ALL.into_iter().all(|b| stall(b) < STALLS && library.has(&format!("outpost{}", stall(b)))));
    }

    #[test]
    fn a_road_leads_from_door_to_door() {
        let map = GameMap::generate(&Setup::new("BRAISE", MapSize::Small, 2));
        let grid = &map.terrain.grid;
        for &c in &map.posts {
            let (from, to) = (grid.center(map.door(0).unwrap()), grid.center(c));
            let road = path(&map, from, to);
            assert_eq!((road.first(), road.last()), (Some(&place(&map, from.0, from.1)), Some(&place(&map, to.0, to.1))));
            assert!(road.len() < 24, "un chemin sans zigzag : {}", road.len());
        }
    }
}
