//! La petite carte, dans un médaillon : le terrain, tout le monde, et ce que la caméra voit. On y clique pour s'y rendre.

use std::sync::Arc;

use bevy::asset::RenderAssetUsages;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};
use bevy::ui::UiGlobalTransform;
use bevy::window::PrimaryWindow;
use sim::GameMap;
use sim::grid::HEX;
use sim::terrain::Deposit;

use crate::eye::{Eye, Posed};
use crate::game::{Isle, Session};
use crate::palette::*;
use crate::relief::{Relief, place};
use crate::ui::OverUi;
use crate::units::{Picked, send};

const W: usize = 280;
const H: usize = 280;
/// Du centre au bord, en pixels de l'image ; le trait compris.
const RADIUS: f32 = 139.0;

#[derive(Component)]
struct Chart;

#[derive(Resource)]
struct Sheet {
    image: Handle<Image>,
    base: Vec<u8>,
    map: Option<Arc<GameMap>>,
    /// Combien de cases, en rayons, tiennent dans un pixel.
    unit: f32,
    wait: f32,
}

/// De combien un point est à l'intérieur du médaillon, en pixels.
fn inside(p: Vec2) -> f32 {
    RADIUS - p.length()
}

/// La couleur du sol, d'après ce que l'on en voit vraiment.
fn color(relief: &Relief, p: Vec2) -> u32 {
    let coast = relief.coast(p);
    let [_, _, peak, ford] = relief.way(p);
    match () {
        () if coast < -1.6 => WATER_DEEP,
        () if coast < 0.0 => WATER,
        () if ford > 0.5 || peak > 0.5 => ROCK,
        () if relief.sandy(p) > 0.5 => SAND,
        () if relief.wood(p) > 0.5 => FOREST,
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
        Deposit::Coal | Deposit::Oil => OIL,
        Deposit::Uranium => URANIUM,
        Deposit::Crystal => CRYSTAL,
    })
}

fn prepare(mut commands: Commands, mut images: ResMut<Assets<Image>>) {
    let size = Extent3d { width: W as u32, height: H as u32, depth_or_array_layers: 1 };
    let usages = RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD;
    let image = Image::new(size, TextureDimension::D2, vec![0; W * H * 4], TextureFormat::Rgba8UnormSrgb, usages);
    commands.insert_resource(Sheet { image: images.add(image), base: vec![], map: None, unit: 1.0, wait: 0.0 });
}

fn trace(sheet: &mut Sheet, map: &Arc<GameMap>, relief: &Relief) {
    let (w, h) = map.terrain.grid.span();
    sheet.unit = w.max(h) as f32 / HEX as f32 / (RADIUS * 1.72);
    sheet.base = (0..W * H)
        .flat_map(|k| {
            let p = vec2((k % W) as f32, (k / W) as f32) + 0.5 - vec2(W as f32, H as f32) / 2.0;
            let edge = inside(p);
            let c = if edge < 3.0 { 0x1b2531 } else { color(relief, p * sheet.unit) };
            let [_, r, g, b] = c.to_be_bytes();
            [r, g, b, (edge.clamp(0.0, 1.0) * 255.0) as u8]
        })
        .collect();
    let t = &map.terrain;
    for (i, c) in (0..t.grid.len()).filter_map(|i| Some((i, mark(t.deposit[i])?))) {
        let (x, z) = t.grid.center(i);
        let at = place(map, x, z) / sheet.unit + vec2(W as f32, H as f32) / 2.0;
        dab(&mut sheet.base, at, 1, c);
    }
    sheet.map = Some(map.clone());
}

fn dab(data: &mut [u8], at: Vec2, reach: i32, c: u32) {
    let (x, y) = (at.x.round() as i32, at.y.round() as i32);
    for (px, py) in (-reach..=reach).flat_map(|dy| (-reach..=reach).map(move |dx| (x + dx, y + dy))) {
        let p = vec2(px as f32 + 0.5, py as f32 + 0.5) - vec2(W as f32, H as f32) / 2.0;
        if inside(p) > 3.0 {
            let k = (py as usize * W + px as usize) * 4;
            data[k..k + 3].copy_from_slice(&c.to_be_bytes()[1..]);
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn draw(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (session, isle): (Res<Session>, Res<Isle>),
    mut sheet: ResMut<Sheet>,
    mut images: ResMut<Assets<Image>>,
    window: Query<&Window, With<PrimaryWindow>>,
    camera: Query<(&Camera, &GlobalTransform), With<Camera3d>>,
    charts: Query<Entity, With<Chart>>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        for e in &charts {
            commands.entity(e).despawn();
        }
        return;
    };
    if charts.is_empty() {
        let node = Node {
            position_type: PositionType::Absolute,
            left: px(20),
            bottom: px(16),
            width: px(W as f32),
            height: px(H as f32),
            ..default()
        };
        commands.spawn((Chart, node, ImageNode::new(sheet.image.clone())));
    }
    sheet.wait -= time.delta_secs();
    let map = &play.world.map;
    let same = sheet.map.as_ref().is_some_and(|m| Arc::ptr_eq(m, map));
    if same && sheet.wait > 0.0 {
        return;
    }
    sheet.wait = 0.06;
    if !same {
        trace(&mut sheet, map, relief);
    }
    let mut data = sheet.base.clone();
    let spot = |p: Vec2| p / sheet.unit + vec2(W as f32, H as f32) / 2.0;
    for (p, &s) in map.starts.iter().enumerate() {
        let (x, z) = map.terrain.grid.center(s);
        dab(&mut data, spot(place(map, x, z)), 4, 0xffffff);
        dab(&mut data, spot(place(map, x, z)), 3, TEAMS[p]);
    }
    for u in &play.world.units {
        dab(&mut data, spot(place(map, u.x, u.z)), 1, TEAMS[usize::from(u.owner)]);
    }
    if let (Ok(window), Ok((camera, from))) = (window.single(), camera.single()) {
        let size = window.size();
        let corners = [Vec2::ZERO, vec2(size.x, 0.0), size, vec2(0.0, size.y)];
        let seen: Vec<Vec2> = corners
            .iter()
            .filter_map(|c| {
                let ray = camera.viewport_to_world(from, *c).ok()?;
                let far = (0.4 - ray.origin.y) / ray.direction.y;
                Some(spot((ray.origin + *ray.direction * far).xz()))
            })
            .collect();
        for k in 0..seen.len() {
            let (a, b) = (seen[k], seen[(k + 1) % seen.len()]);
            let steps = a.distance(b).clamp(1.0, 900.0) as usize;
            for s in 0..=steps {
                dab(&mut data, a.lerp(b, s as f32 / steps as f32), 0, 0xffffff);
            }
        }
    }
    if let Some(mut image) = images.get_mut(&sheet.image) {
        image.data = Some(data);
    }
}

/// Un clic gauche y mène la caméra, un clic droit les unités.
#[allow(clippy::too_many_arguments)]
fn point(
    mut commands: Commands,
    buttons: Res<ButtonInput<MouseButton>>,
    window: Query<&Window, With<PrimaryWindow>>,
    charts: Query<(&ComputedNode, &UiGlobalTransform), With<Chart>>,
    sheet: Res<Sheet>,
    (mut session, mut picked): (ResMut<Session>, ResMut<Picked>),
    (mut eye, mut over): (ResMut<Eye>, ResMut<OverUi>),
    mut held: Local<bool>,
) {
    let (Ok(window), Ok((node, at))) = (window.single(), charts.single()) else { return };
    let Some(cursor) = window.physical_cursor_position() else { return };
    let p = (cursor - at.translation) / node.size() * vec2(W as f32, H as f32);
    let on = inside(p) > 0.0;
    over.0 |= on;
    let to = p * sheet.unit;
    if buttons.just_pressed(MouseButton::Left) && on {
        if std::mem::take(&mut picked.aiming) {
            send(&mut session, &picked, to, &mut commands);
        } else {
            *held = true;
        }
    }
    *held &= buttons.pressed(MouseButton::Left);
    if *held {
        eye.go(to);
    }
    if buttons.just_pressed(MouseButton::Right) && on {
        send(&mut session, &picked, to, &mut commands);
    }
}

pub struct MinimapPlugin;

impl Plugin for MinimapPlugin {
    fn build(&self, app: &mut App) {
        // Avant la main : un clic ici ne doit pas aussi choisir ce qui est derrière.
        app.add_systems(Startup, prepare).add_systems(Update, (point.before(Posed), draw.after(Posed)));
    }
}
