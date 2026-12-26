//! La petite carte, dans un médaillon à deux tailles : le terrain, tout le monde, et ce que la caméra voit. On y clique
//! pour s'y rendre, ou pour y envoyer les siens.

use std::f32::consts::TAU;
use std::sync::Arc;

use bevy::asset::RenderAssetUsages;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};
use bevy::ui::UiGlobalTransform;
use bevy::ui_widgets::Activate;
use bevy::window::PrimaryWindow;
use sim::grid::HEX;
use sim::terrain::Deposit;
use sim::{Fog, GameMap, Lava, Make, Temper};

use crate::camp::livery;
use crate::eye::{Eye, Lens, Posed};
use crate::game::{Isle, Session};
use crate::hand::{Hand, Mode, Picked, Tap};
use crate::herald::{Herald, PULSE};
use crate::hud::Paused;
use crate::icons::Icon;
use crate::keys::{Action, Keys};
use crate::look::veil::{self, Veil};
use crate::options::Options;
use crate::palette::*;
use crate::port;
use crate::relics;
use crate::relief::{HIGH, Relief, place};
use crate::settings::Settings;
use crate::trade::{self, Roads};
use crate::ui::{INK, Look, OverUi};

/// Son côté en pixels, petite puis grande.
const SIDES: [usize; 2] = [280, 470];
/// La brume sur l'inconnu.
const MIST: [f32; 3] = [126.0, 148.0, 166.0];

/// Le sol de chaque région. Elles se distinguent aussi par leur clarté, pour qui confond les teintes.
const MARSH: u32 = 0x66693b;
const MIRE: u32 = 0x2b4a47;
const ASH: u32 = 0x4b3f3e;
const CLIFF: u32 = 0x2f282b;
const HEATH: u32 = 0xb9b08f;
const SUMMIT: u32 = 0xe4dfd6;
const GLADE: u32 = 0x6d9a4a;
const SHORE: u32 = 0xc6c98a;
/// Le fond d'une rivière dont l'eau est partie.
const BED: u32 = 0x9c8362;
/// Un volcan : sa couronne, et le feu dedans.
const CRATER: u32 = 0x1d1719;
const LAVA: u32 = 0xff7a2a;
/// Là où sa lave va passer.
const DOOM: u32 = 0xff4a3d;
/// L'anneau autour d'une Merveille qui s'éveille.
const WONDER: u32 = 0xfff0a8;
/// Les routes de chaque époque. La première n'en a pas.
const ROADS: [u32; 6] = [0, 0xb3a183, 0xd2c6a8, 0x77707a, 0x45464f, 0xb4dfe6];

/// Tout ce que porte la petite carte.
#[derive(Component)]
struct Board;

#[derive(Component)]
struct Chart;

/// Le bouton qui change sa taille.
#[derive(Component)]
struct Resize;

#[derive(Resource)]
struct Sheet {
    image: Handle<Image>,
    base: Vec<u8>,
    /// La maille de sol que montre chaque pixel du médaillon, pour y poser le brouillard.
    cells: Vec<Option<usize>>,
    /// Les pixels que la mer couvre à marée haute.
    strand: Vec<usize>,
    /// Ceux où une rivière que l'on détourne change le fond, combien d'endroits elle touche, et où l'on en est de les relire.
    soaked: (Vec<usize>, usize, usize),
    /// L'île et la taille pour lesquelles elle est dessinée.
    map: Option<(Arc<GameMap>, usize)>,
    /// Combien de cases, en rayons, tiennent dans un pixel.
    unit: f32,
    side: usize,
    wait: f32,
}

impl Sheet {
    /// De combien un point est à l'intérieur du médaillon, en pixels.
    fn inside(&self, p: Vec2) -> f32 {
        self.side as f32 / 2.0 - 1.0 - p.length()
    }

    /// Ce point de l'île, sur l'image.
    fn spot(&self, p: Vec2) -> Vec2 {
        p / self.unit + self.side as f32 / 2.0
    }

    fn dot(&self, data: &mut [u8], (x, y): (i32, i32), c: u32) {
        if self.inside(vec2(x as f32 + 0.5, y as f32 + 0.5) - self.side as f32 / 2.0) > 3.0 {
            let k = (y as usize * self.side + x as usize) * 4;
            data[k..k + 3].copy_from_slice(&c.to_be_bytes()[1..]);
        }
    }

    /// Une tache ronde.
    fn dab(&self, data: &mut [u8], at: Vec2, r: f32, c: u32) {
        let (from, to) = ((at - r).floor().as_ivec2(), (at + r).ceil().as_ivec2());
        for (x, y) in (from.y..=to.y).flat_map(|y| (from.x..=to.x).map(move |x| (x, y))) {
            if vec2(x as f32 + 0.5, y as f32 + 0.5).distance(at) <= r {
                self.dot(data, (x, y), c);
            }
        }
    }

    fn ring(&self, data: &mut [u8], at: Vec2, r: f32, thick: f32, c: u32) {
        for turn in 0..90 {
            let a = turn as f32 / 90.0 * TAU;
            self.dab(data, at + vec2(a.sin(), a.cos()) * r, thick, c);
        }
    }

    fn line(&self, data: &mut [u8], a: Vec2, b: Vec2, c: u32) {
        let steps = a.distance(b).clamp(1.0, 1500.0) as usize;
        for s in 0..=steps {
            let p = a.lerp(b, s as f32 / steps as f32).floor().as_ivec2();
            self.dot(data, (p.x, p.y), c);
        }
    }
}

/// La couleur du sol, d'après ce que l'on en voit vraiment.
fn color(relief: &Relief, p: Vec2) -> u32 {
    let coast = relief.coast(p);
    let [shore, _, peak, ford] = relief.way(p);
    let [marsh, ash, rock, wood] = relief.soil(p);
    let trees = relief.wood(p) > 0.5;
    match () {
        () if coast < 0.0 && marsh > 0.5 => MIRE,
        () if coast < -1.6 => WATER_DEEP,
        () if coast < 0.0 => WATER,
        () if relief.water(p) < 0.0 && relief.height(p) < 0.0 => BED,
        () if ash > 0.5 => {
            if peak > 0.5 || trees {
                CLIFF
            } else {
                ASH
            }
        }
        () if peak > 0.5 => SUMMIT,
        () if ford > 0.5 => ROCK,
        () if relief.sandy(p) > 0.5 => SAND,
        () if trees => FOREST,
        () if marsh > 0.5 => MARSH,
        () if rock > 0.5 => HEATH,
        () if wood > 0.5 => GLADE,
        () if shore > 0.5 => SHORE,
        () if relief.height(p) > 1.2 => HILL,
        () => GRASS,
    }
}

fn mark(deposit: Deposit) -> Option<u32> {
    Some(match deposit {
        Deposit::None => return None,
        Deposit::Berries => BERRY,
        Deposit::Stone => 0xd9d3c8,
        Deposit::Ore => ORE,
        Deposit::Coal | Deposit::Oil | Deposit::Peat => OIL,
        Deposit::Uranium => URANIUM,
        Deposit::Crystal => CRYSTAL,
    })
}

fn picture(side: usize) -> Image {
    let size = Extent3d { width: side as u32, height: side as u32, depth_or_array_layers: 1 };
    let usages = RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD;
    Image::new(size, TextureDimension::D2, vec![0; side * side * 4], TextureFormat::Rgba8UnormSrgb, usages)
}

fn prepare(mut commands: Commands, mut images: ResMut<Assets<Image>>) {
    let image = images.add(picture(SIDES[0]));
    commands.insert_resource(Sheet {
        image,
        base: vec![],
        cells: vec![],
        strand: vec![],
        soaked: default(),
        map: None,
        unit: 1.0,
        side: SIDES[0],
        wait: 0.0,
    });
}

/// Le fond : l'île nue.
fn trace(sheet: &mut Sheet, map: &Arc<GameMap>, relief: &Relief, side: usize) {
    let (w, h) = map.terrain.grid.span();
    sheet.side = side;
    sheet.unit = w.max(h) as f32 / HEX as f32 / (side as f32 * 0.854);
    sheet.base = (0..side * side)
        .flat_map(|k| {
            let p = vec2((k % side) as f32, (k / side) as f32) + 0.5 - side as f32 / 2.0;
            let edge = sheet.inside(p);
            let c = if edge < 3.0 { 0x1b2531 } else { color(relief, p * sheet.unit) };
            let [_, r, g, b] = c.to_be_bytes();
            [r, g, b, (edge.clamp(0.0, 1.0) * 255.0) as u8]
        })
        .collect();
    let mut base = std::mem::take(&mut sheet.base);
    let k = (side as f32 / SIDES[0] as f32).sqrt();
    for fire in &relief.fires {
        let at = sheet.spot(fire.xz());
        sheet.dab(&mut base, at, 5.2 * k, CRATER);
        sheet.dab(&mut base, at, 2.9 * k, LAVA);
    }
    sheet.base = base;
    let low = |p: Vec2| relief.coast(p) >= 0.0 && relief.height(p) < HIGH;
    let spot = |k: usize| (vec2((k % side) as f32, (k / side) as f32) + 0.5 - side as f32 / 2.0) * sheet.unit;
    let all = 0..if map.temper == Temper::Tides { side * side } else { 0 };
    sheet.strand = all.filter(|&k| low(spot(k)) && sheet.inside(spot(k) / sheet.unit) >= 3.0).collect();
    sheet.map = Some((map.clone(), side));
}

/// Un lac, un lit à sec : le fond est relu là, un peu à la fois, tant que quelque chose y change.
fn soak(sheet: &mut Sheet, relief: &Relief) {
    let (side, unit) = (sheet.side, sheet.unit);
    let spot = |k: usize| (vec2((k % side) as f32, (k / side) as f32) + 0.5 - side as f32 / 2.0) * unit;
    let streams = relief.streams.as_ref().map_or(&[][..], |s| &s.0);
    if streams.len() != sheet.soaked.1 {
        let wet = |p: Vec2| {
            let at = relief.texel(p).round().as_ivec2();
            streams.iter().any(|s| s.course.texel(at, 0).is_some_and(|t| t[3] != 0.0))
        };
        let new = (0..side * side).filter(|&k| wet(spot(k)) && sheet.inside(spot(k) / unit) >= 3.0).collect();
        // Une rivière rendue à elle-même : on relit une dernière fois ce qu'elle avait changé.
        for k in std::mem::replace(&mut sheet.soaked, (new, streams.len(), 0)).0 {
            sheet.base[k * 4..k * 4 + 3].copy_from_slice(&color(relief, spot(k)).to_be_bytes()[1..]);
        }
    }
    let many = sheet.soaked.0.len();
    for _ in 0..many.min(900) {
        sheet.soaked.2 = (sheet.soaked.2 + 1) % many;
        let k = sheet.soaked.0[sheet.soaked.2];
        sheet.base[k * 4..k * 4 + 3].copy_from_slice(&color(relief, spot(k)).to_be_bytes()[1..]);
    }
}

/// Ce que l'on ne voit pas s'éteint, ce que l'on ne connaît pas disparaît.
fn shroud(sheet: &Sheet, data: &mut [u8], veil: &Veil, sea: (f32, f32)) {
    for (pixel, cell) in data.chunks_exact_mut(4).zip(&sheet.cells) {
        let Some(cell) = cell else { continue };
        let (now, ever) = veil.at(*cell).unwrap_or(sea);
        let light = 0.55 + 0.45 * now;
        for (v, mist) in pixel.iter_mut().zip(MIST) {
            *v = (mist + (f32::from(*v) * light - mist) * ever) as u8;
        }
    }
}

fn frame(
    mut commands: Commands,
    look: Res<Look>,
    session: Res<Session>,
    settings: Res<Settings>,
    sheet: Res<Sheet>,
    old: Query<Entity, With<Board>>,
    mut last: Local<Option<(bool, usize)>>,
) {
    let now = session.play.is_some().then_some((settings.map_large, look.age));
    if *last == now {
        return;
    }
    *last = now;
    old.iter().for_each(|e| commands.entity(e).despawn());
    let Some((large, _)) = now else { return };
    let side = SIDES[usize::from(large)] as f32;
    let at = |left: Val, bottom: Val, size: f32| Node {
        position_type: PositionType::Absolute,
        left,
        bottom,
        width: px(size),
        height: px(size),
        ..default()
    };
    commands.spawn((Board, at(px(20), px(16), side), Pickable::IGNORE)).with_children(|p| {
        p.spawn((Chart, at(px(0), px(0), side), ImageNode::new(sheet.image.clone()), Pickable::IGNORE));
        // Au bord du médaillon, en haut à droite.
        let corner = side / 2.0 + side / 2.0 * 0.707 - 21.0;
        p.spawn(look.button(at(px(corner), px(corner), 42.0), look.quiet(), Resize)).with_children(|p| {
            p.spawn(look.icon(if large { Icon::Shrink } else { Icon::Grow }, 22.0, INK));
        });
    });
}

fn resize(on: On<Activate>, buttons: Query<(), With<Resize>>, mut settings: ResMut<Settings>) {
    if buttons.contains(on.entity) {
        settings.map_large = !settings.map_large;
    }
}

#[allow(clippy::too_many_arguments)]
fn draw(
    time: Res<Time<Real>>,
    (session, isle, herald, settings, veil, roads): (Res<Session>, Res<Isle>, Res<Herald>, Res<Settings>, Res<Veil>, Res<Roads>),
    mut sheet: ResMut<Sheet>,
    mut images: ResMut<Assets<Image>>,
    window: Query<&Window, With<PrimaryWindow>>,
    camera: Query<(&Camera, &GlobalTransform), With<Lens>>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let (world, map) = (&play.world, &play.world.map);
    let side = SIDES[usize::from(settings.map_large)];
    sheet.wait -= time.delta_secs();
    let same = sheet.map.as_ref().is_some_and(|(m, s)| Arc::ptr_eq(m, map) && *s == side);
    if same && sheet.wait > 0.0 {
        return;
    }
    sheet.wait = 0.06;
    if !same {
        trace(&mut sheet, map, relief, side);
        let points = (0..side * side).map(|k| vec2((k % side) as f32, (k / side) as f32) + 0.5 - side as f32 / 2.0);
        let cell = |p: Vec2| (sheet.inside(p) >= 3.0).then(|| veil::cell(play, p * sheet.unit));
        sheet.cells = points.map(cell).collect();
        sheet.soaked = default();
    }
    soak(&mut sheet, relief);
    let (sheet, mut data) = (&*sheet, sheet.base.clone());
    let data = &mut data;
    if world.tide().is_some_and(|t| t.high) {
        let [_, sea @ ..] = WATER.to_be_bytes();
        sheet.strand.iter().for_each(|k| data[k * 4..k * 4 + 3].copy_from_slice(&sea));
    }
    // Tout grandit un peu avec la carte.
    let k = (side as f32 / SIDES[0] as f32).sqrt();
    let spot = |x: i32, z: i32| sheet.spot(place(map, x, z));
    let t = &map.terrain;
    for (i, c) in (0..t.grid.len()).filter(|i| world.land.left[*i] > 0).filter_map(|i| Some((i, mark(t.deposit[i])?))) {
        let (x, z) = t.grid.center(i);
        sheet.dab(data, spot(x, z), 1.4 * k, c);
    }
    // Les routes, telles qu'on les a vues.
    for leg in world.roads.ways.iter().flat_map(|w| w.path.windows(2)) {
        let [a, b] = [leg[0], leg[1]].map(|(x, z)| place(map, x, z));
        if let Some(age) = veil.streets.road(a) {
            sheet.line(data, sheet.spot(a), sheet.spot(b), ROADS[age]);
        }
    }
    // Le large, hors de l'île, suit ce que l'on sait du reste.
    let sea = [play.open(), world.rules.fog != Fog::Full || play.open()].map(|yes| f32::from(u8::from(yes)));
    shroud(sheet, data, &veil, sea.into());
    for leg in roads.all.iter().flat_map(|r| r.path.windows(2)) {
        sheet.line(data, sheet.spot(leg[0]), sheet.spot(leg[1]), 0xfff1c9);
    }
    // La lave : là où elle va passer, en points qui battent, puis le feu, puis sa roche noire.
    for lava in world.lavas() {
        let taken = lava.taken().iter().enumerate().map(|(rank, &c)| (rank as u32, c as usize, t.grid.center(c as usize)));
        for (rank, cell, (x, z)) in taken.filter(|(_, _, (x, z))| play.knows(*x, *z)) {
            let beat = (time.elapsed_secs() * 5.0 - rank as f32 * 0.7).sin();
            let (r, c) = match lava.head(world.tick) {
                _ if world.molten(cell) => (2.9, LAVA),
                Some(since) if since > rank * Lava::PACE => (2.4, CRATER),
                _ => (2.1 + 0.6 * beat, DOOM),
            };
            sheet.dab(data, spot(x, z), r * k, c);
        }
    }
    for (_, post) in trade::posts(play) {
        sheet.dab(data, spot(post.x, post.z), 4.2 * k, 0x1b2531);
        sheet.dab(data, spot(post.x, post.z), 3.2 * k, 0xffd98a);
    }
    for (_, ruin) in relics::ruins(play) {
        for s in &ruin.stones {
            sheet.dab(data, spot(s.x, s.z), 2.4 * k, 0x1b2531);
            sheet.dab(data, spot(s.x, s.z), 1.6 * k, if ruin.left > 0 { 0xb9d08a } else { 0x8d8a7e });
        }
    }
    // Sa colline ; debout, un anneau respire autour de lui.
    if let Some(g) = play.giant() {
        let at = spot(g.x, g.z);
        sheet.dab(data, at, 5.2 * k, 0x1b2531);
        sheet.dab(data, at, 4.0 * k, if g.fights() { 0xff7a3d } else { 0x9fae6a });
        if g.fights() {
            sheet.ring(data, at, (9.0 + 1.6 * (time.elapsed_secs() * 3.0).sin()) * k, 1.3, 0xff7a3d);
        }
    }
    for b in play.buildings() {
        let r = (2.0 + b.make.plan().radius as f32 / 800.0) * k * if b.make == Make::Hearth { 1.35 } else { 1.0 };
        sheet.dab(data, spot(b.x, b.z), r + 1.0, 0x1b2531);
        sheet.dab(data, spot(b.x, b.z), r, TEAMS[usize::from(b.owner)]);
    }
    // Personne n'ignore une Merveille qui s'éveille : un anneau respire autour d'elle.
    for b in world.wonders() {
        let r = (9.0 + 1.6 * (time.elapsed_secs() * 3.0).sin()) * k;
        sheet.ring(data, spot(b.x, b.z), r, 1.3, WONDER);
    }
    for u in play.units() {
        sheet.dab(data, spot(u.x, u.z), 1.5 * k, TEAMS[usize::from(livery(u))]);
    }
    for (owner, (x, z)) in port::sailing(play) {
        sheet.dab(data, spot(x, z), 2.6 * k, 0x1b2531);
        sheet.dab(data, spot(x, z), 1.8 * k, TEAMS[usize::from(owner)]);
    }
    // Là où un allié nous appelle, un anneau à ses couleurs se resserre tant que l'appel tient.
    for call in world.calls.iter().filter(|c| play.ours(c.player)) {
        let r = (1.0 - (play.time() * 0.8).fract()) * 13.0 * k + 3.0;
        sheet.ring(data, spot(call.x, call.z), r, 1.4, TEAMS[usize::from(call.player)]);
    }
    for (at, age) in &herald.pulses {
        // Deux ondes qui se resserrent sur l'endroit.
        let r = (1.0 - (age * 1.6).fract()) * 16.0 * k + 3.0;
        let ink = if *age < PULSE { 0xff4a3d } else { continue };
        sheet.ring(data, sheet.spot(*at), r, 1.0, ink);
    }
    if let (Ok(window), Ok((camera, from))) = (window.single(), camera.single()) {
        let size = window.size();
        let corners = [Vec2::ZERO, vec2(size.x, 0.0), size, vec2(0.0, size.y)];
        let seen = corners.iter().filter_map(|c| {
            let ray = camera.viewport_to_world(from, *c).ok()?;
            let far = (0.4 - ray.origin.y) / ray.direction.y;
            Some(sheet.spot((ray.origin + *ray.direction * far).xz()))
        });
        let seen: Vec<Vec2> = seen.collect();
        for k in 0..seen.len() {
            sheet.line(data, seen[k], seen[(k + 1) % seen.len()], 0xffffff);
        }
    }
    if let Some(mut image) = images.get_mut(&sheet.image) {
        if image.width() != side as u32 {
            *image = picture(side);
        }
        image.data = Some(std::mem::take(data));
    }
}

/// Un clic gauche y mène la caméra, un clic droit les unités.
#[allow(clippy::too_many_arguments)]
fn point(
    buttons: Res<ButtonInput<MouseButton>>,
    keys: Keys,
    window: Query<&Window, With<PrimaryWindow>>,
    charts: Query<(&ComputedNode, &UiGlobalTransform), With<Chart>>,
    sheet: Res<Sheet>,
    picked: Res<Picked>,
    (paused, options): (Res<Paused>, Res<Options>),
    (mut eye, mut over, mut settings): (ResMut<Eye>, ResMut<OverUi>, ResMut<Settings>),
    mut taps: MessageWriter<Tap>,
    mut held: Local<bool>,
) {
    let (Ok(window), Ok((node, at))) = (window.single(), charts.single()) else { return };
    if paused.0 || options.0 {
        return;
    }
    if keys.just(Action::Map) {
        settings.map_large = !settings.map_large;
    }
    let Some(cursor) = window.physical_cursor_position() else { return };
    let p = (cursor - at.translation) / node.size() * sheet.side as f32;
    // Le bouton de taille déborde du médaillon : il garde ses clics.
    let on = sheet.inside(p) > 0.0 && !over.0;
    let to = p * sheet.unit;
    if buttons.just_pressed(MouseButton::Left) && on {
        if matches!(picked.mode, Mode::Aim(_) | Mode::Rally | Mode::Call) {
            taps.write(Tap(to));
        } else {
            *held = true;
        }
    }
    *held &= buttons.pressed(MouseButton::Left);
    if *held {
        eye.go(to);
    }
    if buttons.just_pressed(MouseButton::Right) && on {
        taps.write(Tap(to));
    }
    over.0 |= on || *held;
}

pub struct MinimapPlugin;

impl Plugin for MinimapPlugin {
    fn build(&self, app: &mut App) {
        // Avant la main : un clic ici ne doit pas aussi choisir ce qui est derrière.
        app.add_observer(resize)
            .add_systems(Startup, prepare)
            .add_systems(Update, (frame, point.before(Hand), draw.after(Posed)));
    }
}
