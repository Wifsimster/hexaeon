//! Ce qui se pose sur une terre soignée, salie ou réparée : haies et ruches, scories et bidons, mousses et cloches.
//!
//! La simulation dit ce qu'est la terre (`sim::soil`) ; ici, on n'en montre que ce que l'on a vu.

use std::collections::HashMap;
use std::f32::consts::TAU;

use bevy::light::NotShadowCaster;
use bevy::prelude::*;
use sim::Building;

use crate::game::{Isle, Play, Session};
use crate::look::library::{Library, SIZE, piece};
use crate::look::{Paints, veil, veil::Veil};
use crate::relief::{Relief, dice, place};
use crate::town::radius;

/// À partir d'où la terre se couvre, et la part des cases qui le sont une fois au bout.
const FROM: f32 = 0.24;
const TENDED: f32 = 0.42;
const SOOTED: f32 = 0.55;
/// La place à laisser au pied d'un mur.
const ROOM: f32 = 0.3;
/// Les secondes que met un objet à sortir de terre ou à disparaître.
const GROWS: f32 = 0.8;

/// Ce qui ne traîne que depuis l'âge atomique, et ce qui ne pousse qu'aux étoiles.
const LATE: [u32; 2] = [3, 6];
const ATOM: u8 = 4;
const STARS: u8 = 5;

struct Plot {
    name: String,
    entity: Entity,
    full: f32,
    size: f32,
}

#[derive(Default)]
struct Plots {
    game: u32,
    wait: f32,
    all: HashMap<u32, Plot>,
}

/// Ce que cette case devrait porter. `None` : rien.
fn wanted(play: &Play, veil: &Veil, relief: &Relief, cell: u32, p: Vec2) -> Option<String> {
    let world = &play.world;
    let earth = *veil.earth.get(veil::cell(play, p))?;
    let luck = dice(cell * 31 + 7);
    let share = ((earth.abs() - FROM) / (1.0 - FROM)).max(0.0) * if earth > 0.0 { TENDED } else { SOOTED };
    let (i, t) = (cell as usize, &world.land.terrain);
    let taken = !t.walkable(i) || t.forest[i] || world.land.good(i).is_some() || relief.way(p)[1] > 0.3;
    if luck >= share || taken {
        return None;
    }
    let far = |b: &Building| place(&world.map, b.x, b.z).distance(p) - radius(b.make);
    let near = world.buildings.iter().min_by(|a, b| far(a).total_cmp(&far(b)))?;
    if far(near) < ROOM {
        return None;
    }
    let pick = (dice(cell * 31 + 8) * 8.0) as u32;
    Some(match (earth > 0.0, near.age) {
        (true, STARS) if pick.is_multiple_of(2) => format!("healed{}", pick / 2),
        (true, _) => format!("tended{pick}"),
        // Ni bidon ni flaque d'huile avant le pétrole : des scories et du bois brûlé.
        (false, age) if age < ATOM && LATE.contains(&pick) => format!("sooted{}", pick / 6),
        (false, _) => format!("sooted{pick}"),
    })
}

/// Chaque chose sort de terre, ou s'y enfonce quand la terre change, que l'on bâtit ou que l'on y passe trop.
#[allow(clippy::too_many_arguments)]
fn dress(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (session, isle, veil): (Res<Session>, Res<Isle>, Res<Veil>),
    (mut library, mut meshes, paints): (ResMut<Library>, ResMut<Assets<Mesh>>, Res<Paints>),
    mut places: Query<&mut Transform>,
    mut plots: Local<Plots>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        plots.all.drain().for_each(|(_, plot)| commands.entity(plot.entity).despawn());
        return;
    };
    let anew = plots.game != session.games;
    if anew {
        plots.all.drain().for_each(|(_, plot)| commands.entity(plot.entity).despawn());
        *plots = Plots { game: session.games, ..default() };
    }
    let dt = time.delta_secs().min(0.1);
    plots.wait -= dt;
    let look = plots.wait <= 0.0;
    let map = &play.world.map;
    let grid = &map.terrain.grid;
    let spot = |cell: u32| {
        let (x, z) = grid.center(cell as usize);
        place(map, x, z) + (vec2(dice(cell * 31 + 9), dice(cell * 31 + 10)) - 0.5) * 1.2
    };
    if look {
        plots.wait = 0.5;
        for cell in 0..grid.len() as u32 {
            let p = spot(cell);
            let name = wanted(play, &veil, relief, cell, p);
            match (name, plots.all.get_mut(&cell)) {
                (None, None) => {}
                (Some(name), None) => {
                    let mesh = library.mesh(&name, &mut meshes);
                    let turn = Quat::from_rotation_y(dice(cell * 31 + 11) * TAU);
                    let at = Transform::from_xyz(p.x, relief.height(p), p.y).with_rotation(turn).with_scale(Vec3::ZERO);
                    let full = SIZE * (1.2 + dice(cell * 31 + 12) * 0.4);
                    let entity = commands.spawn((piece(&paints, mesh, 0xff_ffff, 0xff_ffff), at, NotShadowCaster)).id();
                    plots.all.insert(cell, Plot { name, entity, full, size: 0.0 });
                }
                // Ce qui n'a plus sa place s'en va d'abord ; l'autre viendra ensuite.
                (name, Some(plot)) => {
                    plot.full = if name.as_ref() == Some(&plot.name) { plot.full.abs() } else { -plot.full.abs() }
                }
            }
        }
    }
    plots.all.retain(|_, plot| {
        let to = plot.full.max(0.0);
        let was = plot.size;
        plot.size += (to - was).clamp(-dt * SIZE / GROWS, dt * SIZE / GROWS);
        if plot.size != was
            && let Ok(mut at) = places.get_mut(plot.entity)
        {
            at.scale = Vec3::splat(plot.size);
        }
        let gone = to == 0.0 && plot.size <= 0.0;
        if gone {
            commands.entity(plot.entity).despawn();
        }
        !gone
    });
}

pub struct EarthPlugin;

impl Plugin for EarthPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, dress.after(veil::lift));
    }
}
