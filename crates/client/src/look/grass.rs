//! L'herbe : elle pousse là où l'on regarde, et disparaît quand on s'éloigne.

use std::collections::HashMap;
use std::sync::Arc;

use bevy::asset::RenderAssetUsages;
use bevy::light::NotShadowCaster;
use bevy::mesh::{Indices, PrimitiveTopology};
use bevy::prelude::*;
use bevy::tasks::{AsyncComputeTaskPool, Task, block_on, poll_once};

use super::Paints;
use crate::eye::Eye;
use crate::game::Isle;
use crate::relief::{Relief, dice, smooth, value};
use crate::settings::Settings;

const SIDE: f32 = 8.0;
/// Jusqu'où elle pousse autour du regard, et à quelle distance de l'œil elle s'efface, selon le réglage.
const REACH: [(f32, f32); 3] = [(20.0, 30.0), (30.0, 44.0), (38.0, 58.0)];
/// Touffes par carré de côté 1.
const DENSE: [f32; 4] = [0.0, 8.0, 16.0, 24.0];

pub enum Patch {
    Growing(Task<Option<Mesh>>),
    There(Option<Entity>),
}

#[allow(clippy::too_many_arguments)]
pub fn grow(
    mut commands: Commands,
    (paints, settings): (Res<Paints>, Res<Settings>),
    isle: Res<Isle>,
    eye: Res<Eye>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut patches: Local<HashMap<IVec2, Patch>>,
    mut grown: Local<Option<(Arc<Relief>, [u8; 2])>>,
) {
    let Some(relief) = &isle.relief else { return };
    let look = [settings.details.grass, settings.details.reach];
    let (dense, (reach, fade)) = (DENSE[usize::from(look[0])], REACH[usize::from(look[1])]);
    let reach = if eye.playing && eye.far < fade && dense > 0.0 { reach } else { -SIDE * 2.0 };
    // Le même sol, où l'on vient peut-être de bâtir : l'herbe se refait là où il a bougé, sur-le-champ.
    let cut = grown.as_ref().filter(|(_, was)| *was == look).and_then(|(g, _)| relief.since(g));
    for (c, patch) in patches.iter_mut().filter(|_| cut.is_some_and(|pads| !pads.is_empty())) {
        let lo = c.as_vec2() * SIDE;
        if !cut.is_some_and(|pads| pads.iter().any(|pad| pad.touches(Rect::from_corners(lo, lo + SIDE)))) {
            continue;
        }
        if let Patch::There(Some(e)) = patch
            && let Some(mesh) = sow(relief, *c, dense, fade)
        {
            commands.entity(*e).insert(Mesh3d(meshes.add(mesh)));
        } else if let Patch::Growing(task) = patch {
            let (relief, c) = (relief.clone(), *c);
            *task = AsyncComputeTaskPool::get().spawn(async move { sow(&relief, c, dense, fade) });
        }
    }
    let other = cut.is_none();
    if grown.as_ref().is_none_or(|(g, was)| !Arc::ptr_eq(g, relief) || *was != look) {
        *grown = Some((relief.clone(), look));
    }
    let near = |c: IVec2| {
        let lo = c.as_vec2() * SIDE;
        eye.at.distance(eye.at.clamp(lo, lo + SIDE))
    };
    patches.retain(|c, p| {
        let keep = !other && near(*c) < reach + SIDE;
        if !keep && let Patch::There(Some(e)) = p {
            commands.entity(*e).despawn();
        }
        keep
    });
    let (lo, hi) = (((eye.at - reach) / SIDE).floor().as_ivec2(), ((eye.at + reach) / SIDE).floor().as_ivec2());
    for c in (lo.y..=hi.y).flat_map(|j| (lo.x..=hi.x).map(move |i| IVec2::new(i, j))) {
        if near(c) < reach && !patches.contains_key(&c) {
            let relief = relief.clone();
            patches.insert(c, Patch::Growing(AsyncComputeTaskPool::get().spawn(async move { sow(&relief, c, dense, fade) })));
        }
    }
    let mut budget = 6;
    for p in patches.values_mut() {
        if let Patch::Growing(task) = p
            && budget > 0
            && let Some(done) = block_on(poll_once(task))
        {
            budget -= 1;
            *p = Patch::There(done.map(|mesh| {
                commands.spawn((Mesh3d(meshes.add(mesh)), MeshMaterial3d(paints.grass.clone()), NotShadowCaster)).id()
            }));
        }
    }
}

fn sow(relief: &Relief, c: IVec2, dense: f32, fade: f32) -> Option<Mesh> {
    // Un lac que l'on retient la noie sans la refaire : voir `grass.wesl`.
    let relief = &relief.undammed();
    let mut seed = (c.x as u32).wrapping_mul(7919) ^ (c.y as u32).wrapping_mul(104_729);
    let mut next = || {
        seed = seed.wrapping_add(1);
        dice(seed)
    };
    let (mut pos, mut nrm, mut uv, mut idx) = (vec![], vec![], vec![], vec![]);
    let corner = c.as_vec2() * SIDE;
    for _ in 0..(SIDE * SIDE * dense) as usize {
        let p = corner + vec2(next(), next()) * SIDE;
        let (roll, own, size) = (next(), next(), next());
        if relief.coast(p) < 0.25 {
            continue;
        }
        let [shore, worn, peak, ford] = relief.way(p);
        let [marsh, ash, rock, wood] = relief.soil(p);
        let clump = value(p * 0.9, 91);
        let mut thick = 1.0 - smooth(0.25, 0.5, relief.sandy(p));
        // Des oyats, par touffes, jusque sur le sable sec ; rien où passe la mer.
        thick = thick.max(shore * smooth(0.56, 0.72, clump) * smooth(0.7, 1.5, relief.coast(p)) * 0.8);
        // Rien ne pousse sur la cendre. La montagne et le sous-bois laissent voir leur sol.
        thick *= (1.0 - smooth(0.1, 0.6, ash)) * (1.0 - 0.5 * rock) * (1.0 - 0.45 * wood) * (1.0 - 0.25 * marsh);
        thick *= 1.0 - smooth(0.25, 0.75, worn);
        thick *= 1.0 - smooth(0.2, 0.5, peak);
        thick *= 1.0 - smooth(0.2, 0.5, ford);
        thick *= smooth(0.72, 0.86, relief.normal(p).y);
        thick *= 0.45 + 0.55 * smooth(0.25, 0.6, clump);
        if roll > thick {
            continue;
        }
        let foot = [p.x, relief.height(p), p.y];
        // Plus loin, il reste moins de touffes, mais chacune garde sa taille.
        let fade = fade * (0.4 + 0.6 * size.powf(0.8));
        for b in 0..3 {
            let first = pos.len() as u32;
            for v in [[-1.0, 0.0], [1.0, 0.0], [-0.55, 0.55], [0.55, 0.55], [0.0, 1.0]] {
                pos.push(foot);
                nrm.push([v[0], v[1], b as f32]);
                uv.push([own, fade]);
            }
            idx.extend([first, first + 1, first + 2, first + 1, first + 3, first + 2, first + 2, first + 3, first + 4]);
        }
    }
    (!pos.is_empty()).then(|| {
        Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD)
            .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, pos)
            .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, nrm)
            .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, uv)
            .with_inserted_indices(Indices::U32(idx))
    })
}
