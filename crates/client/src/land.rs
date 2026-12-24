//! L'île à l'écran : le sol, la mer, les bois, les fleurs, les gisements, et ce qu'il en reste quand on s'est servi.

use std::collections::{HashMap, HashSet};
use std::f32::consts::{FRAC_PI_2, TAU};
use std::sync::Arc;

use bevy::asset::RenderAssetUsages;
use bevy::camera::visibility::{NoFrustumCulling, VisibilityRange};
use bevy::light::NotShadowCaster;
use bevy::mesh::{Indices, PrimitiveTopology, VertexAttributeValues};
use bevy::prelude::*;
use sim::terrain::{Biome, Deposit, MOUNTAIN, Water};
use sim::works::{BERRY_CELL, PEAT_CELL, ROCK_CELL};
use sim::{Building, Event, Fog, GameMap};

use crate::game::{Isle, Session};
use crate::look::library::{Library, Model, SIZE, piece, tag};
use crate::look::{Paint, Paints, Sky};
use crate::palette::TEAMS;
use crate::relief::{CROWN, FOOT, Relief, dice, place, seed_at, value};
use crate::settings::Settings;
use crate::town::radius;
use crate::trade;
use crate::volcano;

/// Un carré du sol fait un seul maillage ; le sol a tant de mailles par rayon d'hexagone.
const PATCH: f32 = 16.0;
const MESH: usize = 3;
/// Combien de bosquets différents par région.
const GROVES: u32 = 7;
/// Ce qui flotte dépasse à peine de l'eau.
pub const FLOATS: f32 = 0.015;
/// Un arbre a trois versions : de près, à mi-distance, et de loin.
const TREES: [f32; 2] = [34.0, 70.0];
/// Fleurs et champignons ne se voient que de près.
const SMALL: f32 = 48.0;
/// Ce que les réglages en font : la part des petites choses que l'on garde, et ces distances étirées ou réduites.
const SHARE: [f32; 4] = [0.0, 0.35, 0.7, 1.0];
const STRETCH: [f32; 3] = [0.6, 1.0, 1.4];

const OAKS: [u32; 3] = [0x68b548, 0x57a645, 0x7cbd4c];
const BIRCHES: [u32; 3] = [0x8ecb58, 0x82c254, 0x9ed464];
const PINES: [u32; 3] = [0x4d9668, 0x43895f, 0x5aa06c];
/// En forêt, les cimes serrées sont plus sombres.
const DEEP_OAKS: [u32; 3] = [0x4b9440, 0x3f8639, 0x5ba043];
const DEEP_PINES: [u32; 3] = [0x3a7f58, 0x336f4f, 0x478a5e];
const WILLOWS: [u32; 3] = [0x86a15e, 0x759355, 0x98ad69];
/// Au bord de mer, le sel les a pâlis.
const SHORE_PINES: [u32; 3] = [0x7fa878, 0x729a70, 0x8fb283];
const BUSHES: [u32; 3] = [0x64ad4a, 0x589f48, 0x74b850];

/// En dessous de cette part, un gisement a l'air entamé.
const LOW: f32 = 0.45;

/// Le sol et la mer.
#[derive(Component)]
struct Land;

/// Un morceau du sol, et son coin.
#[derive(Component)]
struct Turf(Vec2);

/// Ce qui pousse ou traîne dessus, refait à neuf à chaque partie.
#[derive(Component)]
struct Grown;

/// Ce que l'on ôte pour bâtir.
#[derive(Component)]
struct Loose;

/// Ce qui flotte monte et descend avec la mer.
#[derive(Component)]
pub struct Afloat;

/// Une souche, et sa case.
#[derive(Component)]
struct Stump(u32);

/// Un arbre que l'on vient d'abattre : comment il se tenait, l'axe autour duquel il bascule, et son avancée.
#[derive(Component)]
struct Felled(Quat, Vec3, f32);

/// Une flamme qui danse : son rythme, et sa taille.
#[derive(Component)]
pub struct Flame(f32, f32);

impl Flame {
    pub fn new(beat: f32, size: f32) -> Self {
        Self(beat, size)
    }
}

/// Ce qui se récolte dans chaque case, et si on le montre déjà entamé.
#[derive(Resource, Default)]
struct Crops(HashMap<u32, (Vec<Entity>, bool)>);

/// Ce qui ne se voit qu'entre deux distances, et son rang quand les réglages éclaircissent les petites choses.
#[derive(Component)]
struct Seen {
    from: f32,
    to: f32,
    rank: f32,
}

/// Les modèles composés d'avance ; les autres viennent de la bibliothèque.
#[derive(Resource)]
struct Props {
    /// Les bosquets de chaque région, chacun dans ses trois versions.
    groves: [Vec<[Handle<Mesh>; 3]>; Biome::ALL.len()],
    /// Les pics d'une région de cendres.
    dark: Vec<Handle<Mesh>>,
    berries: Vec<Handle<Mesh>>,
    /// Des buissons presque nus.
    picked: Vec<Handle<Mesh>>,
}

fn at(x: f32, y: f32, z: f32, turn: f32, size: f32) -> Transform {
    Transform::from_xyz(x, y, z).with_rotation(Quat::from_rotation_y(turn)).with_scale(Vec3::splat(size))
}

/// Les arbres d'une région : combien par case, à quelle distance du milieu, leur taille, et de combien ils penchent.
struct Stand {
    count: u32,
    far: (f32, f32),
    size: (f32, f32),
    lean: f32,
}

/// Quelques arbres autour du milieu de la case, que l'on traverse à pied.
fn grove(library: &Library, land: Biome, variant: u32, detail: usize) -> Model {
    let stand = |count, far, size, lean| Stand { count, far, size, lean };
    let Stand { count, far, size, lean } = match land {
        Biome::Meadow => stand(3, (0.5, 0.72), (0.78, 1.2), 0.0),
        Biome::Forest => stand(4, (0.52, 0.86), (0.85, 1.32), 0.0),
        Biome::Marsh => stand(2, (0.42, 0.66), (0.85, 1.2), 0.05),
        Biome::Mountain => stand(3, (0.45, 0.78), (0.6, 1.08), 0.0),
        Biome::Volcano => stand(2, (0.35, 0.75), (0.85, 1.3), 0.08),
        Biome::Coast => stand(2, (0.35, 0.7), (0.62, 0.95), 0.3),
    };
    let mut all = Model::default();
    for k in 0..count {
        let s = variant * 41 + k * 7 + land as u32 * 577;
        let a = (k as f32 + dice(s) * 0.7) / count as f32 * TAU;
        let far = far.0 + dice(s + 1) * (far.1 - far.0);
        let size = SIZE * (size.0 + dice(s + 2) * (size.1 - size.0));
        let mut foot = at(a.sin() * far, -0.04, a.cos() * far, dice(s + 3) * TAU, size);
        // Le vent du large les couche tous du même côté, chacun plus ou moins.
        foot.rotation = Quat::from_rotation_z(-lean * (0.5 + 0.7 * dice(s + 7))) * foot.rotation;
        let h = (dice(s + 4) * 0.55 + dice(variant * 5) * 0.45).clamp(0.0, 1.0);
        let (name, forms, colors) = match land {
            Biome::Meadow if h > 0.46 => ("birch", 2, BIRCHES),
            Biome::Meadow => ("oak", 3, OAKS),
            Biome::Forest if h > 0.56 => ("pine", 2, DEEP_PINES),
            Biome::Forest => ("oak", 3, DEEP_OAKS),
            Biome::Marsh => ("willow", 2, WILLOWS),
            Biome::Mountain => ("pine", 2, PINES),
            Biome::Volcano => ("snag", 3, [0xff_ffff; 3]),
            Biome::Coast => ("pine", 2, SHORE_PINES),
        };
        let form = (dice(s + 6) * forms as f32) as usize;
        let color = Some(colors[(dice(s + 5) * 3.0) as usize]);
        if let Some(light) = ["", "~"].get(detail) {
            // Un arbre brûlé n'a plus de feuilles : il tient en un seul modèle.
            if name != "snag" {
                all.add(library.model(&format!("{name}Trunk{form}{light}")), foot, None);
            }
            all.add(library.model(&format!("{name}{form}{light}")), foot, color);
        } else {
            let far = match name {
                "pine" => "speckPine",
                "willow" => "speckWillow",
                "snag" => "speckSnag",
                _ => ["speckOak0", "speckOak1"][form % 2],
            };
            all.add(library.model(far), foot, color);
        }
    }
    all
}

/// Le même maillage, noirci : la roche d'un volcan.
fn charred(mut mesh: Mesh) -> Mesh {
    if let Some(VertexAttributeValues::Float32x4(colors)) = mesh.attribute_mut(Mesh::ATTRIBUTE_COLOR) {
        for c in colors {
            *c = [c[0] * 0.36, c[1] * 0.31, c[2] * 0.32, c[3]];
        }
    }
    mesh
}

/// Le bosquet de cette case, dans ses trois versions.
fn thicket(
    commands: &mut Commands,
    (props, paints): (&Props, &Paints),
    land: Biome,
    (cell, foot): (u32, Transform),
) -> Vec<Entity> {
    let kinds = &props.groves[land as usize][(dice(cell) * GROVES as f32) as usize];
    let ranges = [(0.0, TREES[0]), (TREES[0], TREES[1]), (TREES[1], 1e5)];
    let one = |(mesh, (from, to)): (&Handle<Mesh>, (f32, f32))| {
        let look = piece(paints, mesh.clone(), 0xff_ffff, 0xff_ffff);
        commands.spawn((Grown, look, foot, Seen { from, to, rank: 0.0 })).id()
    };
    kinds.iter().zip(ranges).map(one).collect()
}

/// Trois buissons couverts de baies, ou presque nus.
fn berries(library: &Library, variant: u32, full: bool) -> Model {
    let mut all = Model::default();
    for k in 0..3 {
        let s = variant * 23 + k * 5 + 400;
        let a = (k as f32 + dice(s) * 0.5) / 3.0 * TAU;
        let foot = at(a.sin() * 0.45, -0.03, a.cos() * 0.45, dice(s + 1) * TAU, SIZE * (0.95 + dice(s + 2) * 0.3));
        let color = BUSHES[(dice(s + 3) * 3.0) as usize];
        all.add(library.model(&format!("bush{}", k % 2)), foot, Some(color));
        for j in (0..4).filter(|j| full || (j + k + variant).is_multiple_of(7)) {
            all.add(library.model(&format!("berries{j}")), foot, None);
        }
    }
    all
}

fn prepare(mut commands: Commands, library: Res<Library>, mut meshes: ResMut<Assets<Mesh>>) {
    let groves =
        Biome::ALL.map(|b| (0..GROVES).map(|v| [0, 1, 2].map(|d| meshes.add(grove(&library, b, v, d).mesh()))).collect());
    let dark = (0..3).map(|k| meshes.add(charred(library.model(&format!("crag{k}")).mesh()))).collect();
    let [berries, picked] = [true, false].map(|full| (0..3).map(|v| meshes.add(berries(&library, v, full).mesh())).collect());
    commands.insert_resource(Props { groves, dark, berries, picked });
}

/// Un morceau de sol, ou rien s'il est au fond de l'eau.
fn turf(relief: &Relief, corner: Vec2) -> Option<Mesh> {
    let side = PATCH as usize * MESH;
    let row = side as u32 + 1;
    let (mut pos, mut nrm, mut idx) = (vec![], vec![], vec![]);
    let mut high = f32::MIN;
    for j in 0..=side {
        for i in 0..=side {
            let p = corner + vec2(i as f32, j as f32) / MESH as f32;
            let y = relief.height(p);
            high = high.max(y);
            pos.push([p.x, y, p.y]);
            nrm.push(relief.normal(p).to_array());
            if i < side && j < side {
                let k = j as u32 * row + i as u32;
                idx.extend([k, k + row, k + 1, k + 1, k + row, k + row + 1]);
            }
        }
    }
    (high > -1.2).then(|| {
        Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD)
            .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, pos)
            .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, nrm)
            .with_inserted_indices(Indices::U32(idx))
    })
}

/// Ce qui pousse ou traîne sur chaque case, posé en une fois.
struct Gardener<'a, 'w, 's> {
    commands: Commands<'w, 's>,
    library: &'a mut Library,
    meshes: &'a mut Assets<Mesh>,
    paints: &'a Paints,
    props: &'a Props,
    relief: &'a Relief,
}

impl Gardener<'_, '_, '_> {
    fn put(&mut self, name: &str, p: Vec2, sink: f32, turn: f32, size: f32, tint: u32) -> EntityCommands<'_> {
        let mesh = self.library.mesh(name, self.meshes);
        let place = at(p.x, self.relief.height(p) - sink, p.y, turn, size);
        self.commands.spawn((Grown, piece(self.paints, mesh, tint, 0xff_ffff), place))
    }

    /// Un détail, que l'on ne voit que de près et qui ne fait pas d'ombre.
    fn small(&mut self, name: &str, p: Vec2, turn: f32, size: f32, tint: u32) {
        // La seconde teinte noire dit au shader que les pas l'effacent.
        let fragile = tag(tint, 0);
        let rank = dice(seed_at(p));
        self.put(name, p, 0.0, turn, size * SIZE, tint).insert((fragile, Seen { from: 0.0, to: SMALL, rank }, NotShadowCaster));
    }

    /// Un caillou ou un buisson, que l'on ôte pour bâtir.
    fn lump(&mut self, name: &str, p: Vec2, turn: f32, size: f32) {
        self.put(name, p, 0.05, turn, SIZE * size, 0xff_ffff).insert(Loose);
    }

    /// Une mare : des nénuphars au milieu, des roseaux au bord.
    fn pond(&mut self, i: usize, p: Vec2) {
        for k in 0..5 {
            let s = i as u32 * 29 + k * 5 + 9000;
            let p = p + vec2(dice(s) - 0.5, dice(s + 1) - 0.5) * 2.1;
            let (coast, turn, size) = (self.relief.coast(p), dice(s + 2) * TAU, 0.7 + dice(s + 3) * 0.5);
            if coast < -0.3 && dice(s + 4) < 0.55 {
                self.float("lilypads", p, turn, size);
            } else if (-0.3..0.35).contains(&coast) {
                self.small("reeds", p, turn, size + 0.35, 0xff_ffff);
            }
        }
    }

    /// Posé sur l'eau.
    fn float(&mut self, name: &str, p: Vec2, turn: f32, size: f32) {
        let mesh = self.library.mesh(name, self.meshes);
        let look = piece(self.paints, mesh, 0xff_ffff, 0);
        let seen = Seen { from: 0.0, to: SMALL, rank: dice(seed_at(p)) };
        self.commands.spawn((Grown, Afloat, look, at(p.x, FLOATS, p.y, turn, size * SIZE), seen, NotShadowCaster));
    }

    fn cell(&mut self, map: &GameMap, i: usize, p: Vec2) {
        let t = &map.terrain;
        let seed = i as u32 * 16;
        let h = dice(seed);
        let turn = dice(seed + 1) * TAU;
        let aside = p + vec2(dice(seed + 2) - 0.5, dice(seed + 3) - 0.5) * 1.1;
        let land = t.biome[i];
        // Le cône d'un volcan reste nu : voir `mount`.
        if self.relief.on_cone(p, FOOT - 1.4) {
            return;
        }
        match (t.water[i], t.level[i]) {
            (Water::River, _) if land == Biome::Marsh => self.pond(i, p),
            (Water::Ocean, _) => {
                let coast = self.relief.coast(p);
                if (-3.0..-0.9).contains(&coast) && h > 0.94 {
                    let name = format!("seaRock{}", (h * 1000.0) as u32 % 2);
                    self.put(&name, p, -0.35, turn, SIZE * (0.8 + dice(seed + 4) * 0.8), 0xff_ffff);
                }
            }
            (Water::River, _) => {
                if h > 0.7 && self.relief.coast(aside) > -0.3 {
                    self.small("reeds", aside, turn, 1.0, 0xff_ffff);
                }
            }
            (Water::Ford, _) => {}
            (_, MOUNTAIN) => {
                if h > 0.45 {
                    let (k, size) = ((h * 1000.0) as u32 % 3, SIZE * (0.7 + dice(seed + 4) * 0.7));
                    if land == Biome::Volcano {
                        let place = at(aside.x, self.relief.height(aside) - 0.25, aside.y, turn, size);
                        let look = piece(self.paints, self.props.dark[k as usize].clone(), 0xff_ffff, 0xff_ffff);
                        self.commands.spawn((Grown, look, place));
                    } else {
                        self.put(&format!("crag{k}"), aside, 0.25, turn, size, 0xff_ffff);
                    }
                }
            }
            (_, 1) if land == Biome::Marsh => {
                if h < 0.5 {
                    self.small("reeds", aside, turn, 1.2, 0xff_ffff);
                }
            }
            (_, 1) => {
                if h > 0.86 {
                    self.small("shells", aside, turn, 1.1, 0xff_ffff);
                }
            }
            _ if self.relief.way(p)[1] > 0.3 => {}
            _ => self.ground(land, t.forest[i], (i, h), (p, aside), turn),
        }
    }

    /// Les petites choses d'une région. `h` : le tirage de cette case.
    fn ground(&mut self, land: Biome, wooded: bool, (i, h): (usize, f32), (p, aside): (Vec2, Vec2), turn: f32) {
        let other = p - (aside - p);
        // Les fleurs, la bruyère et les éboulis vont par nappes.
        let drift = (p / 7.0).floor();
        let kind = seed_at(drift) % 6;
        let patch = value(p / 5.5, 57);
        match land {
            Biome::Forest => {
                if h < 0.62 {
                    self.small("fern", aside, turn, 1.1 + h, if wooded { 0x4f8a40 } else { 0x5f9c4a });
                    if h < 0.3 {
                        self.small("fern", other, turn * 2.0, 1.5 - h, 0x558f42);
                    }
                } else if h > 0.84 {
                    self.small("mushrooms", aside, turn, 1.0, 0xff_ffff);
                } else if h > 0.8 && !wooded {
                    self.lump(&format!("rock{}", i % 3), aside, turn, 0.55);
                }
            }
            _ if wooded => {
                let name = match land {
                    Biome::Marsh => "bogflower",
                    Biome::Mountain => "heather",
                    Biome::Volcano => ["cinder0", "cinder1"][i % 2],
                    _ => "fern",
                };
                if h < 0.3 {
                    self.small(name, aside, turn, 1.0 + h, 0x5f9c4a);
                }
            }
            Biome::Meadow => {
                if h > 0.52 {
                    self.small(&format!("flowers{kind}"), aside, turn, 0.9 + h * 0.3, 0xff_ffff);
                    if h > 0.76 {
                        self.small(&format!("flowers{}", (kind + 2) % 6), other, turn * 2.0, 1.0, 0xff_ffff);
                    }
                } else if h > 0.49 {
                    self.lump(&format!("rock{}", i % 3), aside, turn, 0.5);
                }
            }
            Biome::Marsh => {
                if h < 0.34 * (0.4 + patch) {
                    self.small("bogflower", aside, turn, 0.9 + h, 0xff_ffff);
                } else if h > 0.72 {
                    self.small("reeds", aside, turn, 0.5 + h * 0.7, 0xff_ffff);
                }
            }
            Biome::Mountain => {
                if patch > 0.56 && h < 0.5 {
                    self.small("heather", aside, turn, 0.9 + h * 0.6, 0xff_ffff);
                    if h < 0.2 {
                        self.small("heather", other, turn * 2.0, 1.1, 0xff_ffff);
                    }
                } else if h > 0.8 {
                    self.lump("scree", aside, turn, 0.8 + (h - 0.8) * 3.0);
                } else if h > 0.74 {
                    self.lump(&format!("rock{}", i % 3), aside, turn, 0.7);
                }
            }
            Biome::Volcano => {
                if h < 0.36 {
                    self.lump(["cinder0", "cinder1"][i % 2], aside, turn, 0.8 + h * 2.0);
                } else if h > 0.9 && patch > 0.4 {
                    self.small("ashlily", aside, turn, 1.0, 0xff_ffff);
                }
            }
            Biome::Coast => {
                if h > 0.86 {
                    self.small(&format!("flowers{}", [1, 4][i % 2]), aside, turn, 0.9, 0xff_ffff);
                } else if h > 0.8 {
                    self.lump(&format!("rock{}", i % 3), aside, turn, 0.5);
                }
            }
        }
    }

    /// Un volcan : sa couronne, son lac de lave, sa fumée, et quelques fumerolles sur ses pentes.
    fn mount(&mut self, fire: Vec3, plume: &Handle<Mesh>) {
        let middle = fire.xz();
        // La brèche de la couronne regarde l'œil : on y voit la lave.
        let seed = seed_at(middle);
        let turn = (dice(seed) - 0.5) * 0.7 - 0.3;
        for (name, high) in [("crater", self.relief.lip()), ("lava", fire.y)] {
            let mesh = self.library.mesh(name, self.meshes);
            let look = piece(self.paints, mesh, 0xff_ffff, 0xff_ffff);
            self.commands.spawn((Grown, look, at(middle.x, high, middle.y, turn, CROWN)));
        }
        self.smoke(fire, 1.0, plume);
        for k in 0..4 {
            let s = seed + k * 17;
            let a = (k as f32 + 0.2 + dice(s) * 0.6) / 4.0 * TAU;
            let p = middle + vec2(a.sin(), a.cos()) * (3.5 + dice(s + 1) * 1.1);
            let up = Quat::from_rotation_arc(Vec3::Y, self.relief.normal(p).lerp(Vec3::Y, 0.35).normalize());
            let mut vent = self.put("vent", p, 0.02, 0.0, SIZE * (0.8 + dice(s + 2) * 0.35), 0xff_ffff);
            vent.insert(Loose).entry::<Transform>().and_modify(move |mut at| at.rotation = up);
            self.smoke(vec3(p.x, self.relief.height(p) + 0.2, p.y), 0.2, plume);
        }
    }

    fn smoke(&mut self, from: Vec3, size: f32, plume: &Handle<Mesh>) {
        let place = Transform::from_translation(from).with_scale(Vec3::splat(size));
        self.commands.spawn((Grown, volcano::plume(plume.clone(), self.paints), place));
    }

    /// Le foyer d'un peuple, pour l'île du menu : en jeu, c'est un bâtiment comme les autres.
    fn hearth(&mut self, p: Vec2, team: u32) {
        self.put("make:hearth0", p, 0.02, 0.0, SIZE, team);
        let fire = p + vec2(0.43, 0.37) * SIZE;
        let mesh = self.library.mesh("flame", self.meshes);
        let place = at(fire.x, self.relief.height(fire) + 0.05, fire.y, 0.0, SIZE);
        let look = piece(self.paints, mesh, 0xff_ffff, 0xff_ffff);
        self.commands.spawn((Grown, Flame(p.x, SIZE * 0.8), look, place, NotShadowCaster));
    }
}

#[allow(clippy::too_many_arguments)]
fn raise(
    mut commands: Commands,
    isle: Res<Isle>,
    paints: Res<Paints>,
    old: Query<Entity, With<Land>>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut images: ResMut<Assets<Image>>,
    mut all: ResMut<Assets<Paint>>,
    mut sky: ResMut<Sky>,
    mut shown: Local<Option<Arc<GameMap>>>,
) {
    let (Some(map), Some(relief)) = (&isle.map, &isle.relief) else { return };
    if shown.as_ref().is_some_and(|s| Arc::ptr_eq(s, map)) {
        return;
    }
    *shown = Some(map.clone());
    for e in &old {
        commands.entity(e).despawn();
    }
    paints.lay(relief, &mut images, &mut all);
    sky.over(relief.half);

    let count = (relief.half * 2.0 / PATCH).ceil() as i32;
    for (i, j) in (0..count).flat_map(|j| (0..count).map(move |i| (i, j))) {
        let corner = vec2(i as f32, j as f32) * PATCH - relief.half;
        if let Some(mesh) = turf(relief, corner) {
            commands.spawn((Land, Turf(corner), Mesh3d(meshes.add(mesh)), MeshMaterial3d(paints.ground.clone())));
        }
    }
    commands.spawn((
        Land,
        Mesh3d(meshes.add(Plane3d::new(Vec3::Y, Vec2::splat(900.0)))),
        MeshMaterial3d(paints.water.clone()),
        NoFrustumCulling,
        NotShadowCaster,
    ));
}

/// Un replat sous chaque bâtiment, et ce qui poussait autour suit le sol. Une autre partie : la nature a repris ses droits.
fn settle(
    session: Res<Session>,
    mut isle: ResMut<Isle>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut turfs: Query<(&Turf, &mut Mesh3d)>,
    mut grown: Query<&mut Transform, With<Grown>>,
    mut known: Local<(u32, HashSet<u32>)>,
) {
    let Some(old) = isle.relief.clone() else { return };
    let game = if session.play.is_some() { session.games } else { 0 };
    let anew = known.0 != game;
    if anew {
        *known = (game, HashSet::new());
    }
    let mut new = if anew { old.bare() } else { Relief::clone(&old) };
    let mut fresh = Vec::new();
    if let Some(play) = &session.play {
        let world = &play.world;
        let disc = |b: &Building| (place(&world.map, b.x, b.z), radius(b.make));
        for b in play.buildings() {
            if known.1.insert(b.id) {
                let (at, r) = disc(b);
                let posts = trade::grounds(play).filter(|(id, ..)| known.1.contains(id)).map(|(_, at, r)| (at, r));
                let near = play.buildings().filter(|n| n.id != b.id && known.1.contains(&n.id)).map(disc);
                new.level(at, r, near.chain(posts));
                fresh.push(at);
            }
        }
        for (id, at, r) in trade::grounds(play) {
            if known.1.insert(id) {
                new.level(at, r, play.buildings().map(disc));
                fresh.push(at);
            }
        }
    }
    if !anew && fresh.is_empty() {
        return;
    }
    let cut = new.since(&old).filter(|_| !anew);
    let touched = |area: Rect| cut.is_none_or(|pads| pads.iter().any(|pad| pad.touches(area)));
    for (Turf(corner), mut shape) in &mut turfs {
        if touched(Rect::from_corners(*corner, *corner + PATCH))
            && let Some(mesh) = turf(&new, *corner)
        {
            shape.0 = meshes.add(mesh);
        }
    }
    for mut at in &mut grown {
        let p = at.translation.xz();
        if touched(Rect::from_corners(p, p)) {
            at.translation.y += new.height(p) - old.height(p);
        }
    }
    isle.relief = Some(Arc::new(new));
}

/// La pierre d'une région : le volcan n'a que des orgues de basalte.
fn rock(land: Biome) -> &'static str {
    if land == Biome::Volcano { "basalt" } else { "stone" }
}

/// Ce que contient une case neuve.
fn whole(deposit: Deposit) -> u16 {
    if deposit == Deposit::Peat { PEAT_CELL } else { ROCK_CELL }
}

/// Tout ce qui pousse, à neuf : une autre île, une partie qui commence ou qui finit.
#[allow(clippy::too_many_arguments)]
fn plant(
    mut commands: Commands,
    (isle, session): (Res<Isle>, Res<Session>),
    (props, paints): (Res<Props>, Res<Paints>),
    old: Query<Entity, With<Grown>>,
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut crops: ResMut<Crops>,
    mut shown: Local<Option<(Arc<GameMap>, u32, Option<Option<usize>>)>>,
) {
    let (Some(map), Some(relief)) = (&isle.map, &isle.relief) else { return };
    // Au menu, on voit d'où l'on partira. Les autres foyers restent à découvrir, sauf sans brouillard.
    let me = session.room.as_ref().map_or(0, |r| usize::from(r.you));
    let homes = session.play.is_none().then_some((isle.wanted.rules.fog != Fog::Clear).then_some(me));
    if shown.as_ref().is_some_and(|(m, game, was)| Arc::ptr_eq(m, map) && (*game, *was) == (session.games, homes)) {
        return;
    }
    *shown = Some((map.clone(), session.games, homes));
    crops.0.clear();
    for e in &old {
        commands.entity(e).despawn();
    }
    let t = &map.terrain;
    let spot = |i: usize| {
        let (x, z) = t.grid.center(i);
        place(map, x, z)
    };
    let plume = (!relief.fires.is_empty()).then(|| meshes.add(volcano::puffs()));
    let mut gardener = Gardener {
        commands: commands.reborrow(),
        library: &mut library,
        meshes: &mut meshes,
        paints: &paints,
        props: &props,
        relief,
    };
    for (fire, plume) in relief.fires.iter().zip(plume.iter().cycle()) {
        gardener.mount(*fire, plume);
    }
    for i in 0..t.grid.len() {
        let (seed, p) = (i as u32, spot(i));
        let turn = dice(seed + 9) * TAU;
        if t.deposit[i] == Deposit::None && !map.starts.iter().any(|&s| s == i || t.grid.near(s).any(|j| j == i)) {
            gardener.cell(map, i, p);
        }
        let foot = at(p.x, relief.height(p), p.y, turn, 1.0);
        let mut all = Vec::new();
        let name = match t.deposit[i] {
            Deposit::None => {
                if t.forest[i] {
                    let wood = thicket(&mut gardener.commands, (&props, &paints), t.biome[i], (seed, foot));
                    crops.0.insert(seed, (wood, false));
                }
                continue;
            }
            Deposit::Berries => {
                let look = piece(&paints, props.berries[seed as usize % 3].clone(), 0xff_ffff, 0xff_ffff);
                all.push(gardener.commands.spawn((Grown, look, foot)).id());
                crops.0.insert(seed, (all, false));
                continue;
            }
            Deposit::Stone => rock(t.biome[i]),
            Deposit::Ore => "ore",
            Deposit::Coal => "coal",
            Deposit::Oil => "oil",
            Deposit::Uranium => "uranium",
            Deposit::Crystal => "crystal",
            Deposit::Peat => "peat",
        };
        all.push(gardener.put(&format!("{name}{}", seed % 3), p, 0.03, turn, SIZE * 1.1, 0xff_ffff).id());
        crops.0.insert(seed, (all, false));
    }
    if let Some(only) = homes {
        for (k, &s) in map.starts.iter().enumerate().filter(|(k, _)| only.is_none_or(|me| me == *k)) {
            gardener.hearth(spot(s), TEAMS[k]);
        }
    }
}

/// On s'est servi : l'arbre tombe, le gisement s'amenuise puis disparaît. Et l'on dégage le terrain où l'on bâtit.
#[allow(clippy::too_many_arguments)]
fn harvest(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (session, isle): (Res<Session>, Res<Isle>),
    (props, paints): (Res<Props>, Res<Paints>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut crops: ResMut<Crops>,
    loose: Query<(Entity, &Transform), With<Loose>>,
    mut shapes: Query<(&mut Mesh3d, &Transform)>,
    (mut wait, mut later, mut cleared): (Local<f32>, Local<Vec<u32>>, Local<(u32, HashSet<u32>)>),
    mut frozen: Local<bool>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let world = &play.world;
    let t = &world.map.terrain;
    let covers = |b: &Building, p: Vec2| place(&world.map, b.x, b.z).distance(p) < radius(b.make) + 0.2;
    let anew = cleared.0 != session.games;
    if anew {
        // Une partie que l'on reprend a déjà ses souches et ses trous.
        let bare = (0..t.grid.len()).filter(|&c| world.land.left[c] == 0 && (t.forest[c] || t.deposit[c] != Deposit::None));
        (*cleared, *later) = ((session.games, HashSet::new()), bare.map(|c| c as u32).collect());
    }
    // Ce que l'on ne voit pas disparaître, on le constate en y revenant.
    let spent = play.events.iter().filter_map(|e| if let Event::Spent(cell) = e { Some(*cell) } else { None });
    later.extend(spent);
    // Coupé puis repoussé sans que l'on en voie rien.
    later.retain(|&cell| world.land.left[cell as usize] == 0);
    let seen = |cell: u32| {
        let (x, z) = t.grid.center(cell as usize);
        if anew { play.knows(x, z) } else { play.sees(x, z) }
    };
    for cell in later.extract_if(.., |cell| seen(*cell)) {
        let Some((all, _)) = crops.0.remove(&cell) else { continue };
        let (tree, a) = (t.deposit[cell as usize] == Deposit::None, dice(cell * 5) * TAU);
        for e in all {
            if tree && !anew {
                let was = shapes.get(e).map_or(Quat::IDENTITY, |(_, at)| at.rotation);
                commands.entity(e).insert(Felled(was, vec3(a.cos(), 0.0, a.sin()), 0.0));
            } else {
                commands.entity(e).despawn();
            }
        }
        // Un tronc brûlé ne laisse pas de souche d'où repartiraient des pousses.
        if !tree || t.biome[cell as usize] == Biome::Volcano {
            continue;
        }
        let (x, z) = t.grid.center(cell as usize);
        let p = place(&world.map, x, z);
        for k in 0..3 {
            let a = (k as f32 + dice(cell * 3 + k) * 0.6) / 3.0 * TAU;
            let p = p + vec2(a.sin(), a.cos()) * (0.4 + dice(cell * 7 + k) * 0.2);
            if play.buildings().any(|b| covers(b, p)) {
                continue;
            }
            let foot = at(p.x, relief.height(p) - 0.02, p.y, a * 3.0, SIZE * (0.6 + dice(cell + k) * 0.3));
            let look = piece(&paints, library.mesh(&format!("stump{k}"), &mut meshes), 0xff_ffff, 0);
            commands.spawn((Grown, Loose, Stump(cell), look, foot, Seen { from: 0.0, to: SMALL, rank: 0.0 }));
        }
    }
    for b in play.buildings() {
        if cleared.1.insert(b.id) {
            loose.iter().filter(|(_, at)| covers(b, at.translation.xz())).for_each(|(e, _)| commands.entity(e).despawn());
        }
    }
    for (id, p, r) in trade::grounds(play) {
        if cleared.1.insert(id) {
            let under = loose.iter().filter(|(_, at)| at.translation.xz().distance(p) < r + 0.2);
            under.for_each(|(e, _)| commands.entity(e).despawn());
        }
    }
    *wait -= time.delta_secs();
    if *wait > 0.0 {
        return;
    }
    *wait = 0.5;
    // L'hiver, les buissons sont nus.
    if *frozen != world.winter() || anew {
        *frozen = world.winter();
        for (&cell, (all, _)) in crops.0.iter().filter(|(c, (_, low))| t.deposit[**c as usize] == Deposit::Berries && !low) {
            let kinds = if *frozen { &props.picked } else { &props.berries };
            for e in all {
                if let Ok((mut shape, _)) = shapes.get_mut(*e) {
                    shape.0 = kinds[cell as usize % 3].clone();
                }
            }
        }
    }
    for (&cell, (all, low)) in crops.0.iter_mut().filter(|(cell, (_, low))| !low && seen(**cell)) {
        let (deposit, left) = (t.deposit[cell as usize], f32::from(world.land.left[cell as usize]));
        let mesh = match deposit {
            Deposit::Berries if left < f32::from(BERRY_CELL) * LOW => props.picked[cell as usize % 3].clone(),
            Deposit::Stone | Deposit::Ore | Deposit::Peat if left < f32::from(whole(deposit)) * LOW => {
                let name = match deposit {
                    Deposit::Stone => rock(t.biome[cell as usize]),
                    Deposit::Ore => "ore",
                    _ => "peat",
                };
                library.mesh(&format!("{name}Low{}", cell % 3), &mut meshes)
            }
            // Ceux-là n'ont pas de second modèle : ils se tassent.
            Deposit::Coal | Deposit::Oil | Deposit::Crystal if left < f32::from(whole(deposit)) * LOW => {
                *low = true;
                for (e, (_, at)) in all.iter().filter_map(|e| Some((*e, shapes.get(*e).ok()?))) {
                    commands.entity(e).insert(at.with_scale(at.scale * vec3(0.8, 0.62, 0.8)));
                }
                continue;
            }
            _ => continue,
        };
        *low = true;
        for e in all {
            if let Ok((mut shape, _)) = shapes.get_mut(*e) {
                shape.0 = mesh.clone();
            }
        }
    }
}

/// Les pousses que l'on voit, case par case, et leur taille du moment.
#[derive(Default)]
struct Sprouts {
    game: u32,
    wait: f32,
    all: HashMap<u32, (Vec<Entity>, f32)>,
}

/// La taille d'une pousse qui vient de sortir, puis celle qu'elle a juste avant de compter comme un bois.
const SHOOT: (f32, f32) = (0.16, 0.6);

/// La forêt revient : une pousse grandit, se fait piétiner, ou devient un bois comme les autres.
#[allow(clippy::too_many_arguments)]
fn sprout(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (session, isle): (Res<Session>, Res<Isle>),
    (props, paints): (Res<Props>, Res<Paints>),
    mut crops: ResMut<Crops>,
    stumps: Query<(Entity, &Stump)>,
    mut places: Query<&mut Transform, With<Grown>>,
    mut sprouts: Local<Sprouts>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let (world, dt) = (&play.world, time.delta_secs().min(0.1));
    let anew = sprouts.game != session.games;
    if anew {
        *sprouts = Sprouts { game: session.games, ..default() };
    }
    let grid = &world.map.terrain.grid;
    let stands = |cell: u32| world.land.terrain.forest[cell as usize] && world.land.left[cell as usize] > 0;
    let sees = |cell: u32| {
        let (x, z) = grid.center(cell as usize);
        if anew { play.knows(x, z) } else { play.sees(x, z) }
    };
    let foot = |cell: u32, size: f32| {
        let (x, z) = grid.center(cell as usize);
        let p = place(&world.map, x, z);
        at(p.x, relief.height(p), p.y, dice(cell + 9) * TAU, size)
    };
    sprouts.wait -= dt;
    if sprouts.wait <= 0.0 {
        sprouts.wait = 0.5;
        let young = world.saplings.iter().map(|s| (s.cell, SHOOT.0 * 0.4));
        let wild = (0..grid.len() as u32).filter(|&c| stands(c)).map(|c| (c, if anew { 1.0 } else { SHOOT.1 }));
        for (cell, size) in young.chain(wild) {
            if !crops.0.contains_key(&cell) && !sprouts.all.contains_key(&cell) && sees(cell) {
                // Sur la cendre, ce qui repousse est vert : seuls les vieux troncs ont brûlé.
                let land = match world.map.terrain.biome[cell as usize] {
                    Biome::Volcano => Biome::Mountain,
                    land => land,
                };
                let wood = thicket(&mut commands, (&props, &paints), land, (cell, foot(cell, size)));
                sprouts.all.insert(cell, (wood, size));
            }
        }
    }
    let fate = |cell: u32| {
        let known = world.saplings.binary_search_by_key(&cell, |s| s.cell);
        match known {
            _ if stands(cell) => 1.0,
            Ok(k) => SHOOT.0 + (SHOOT.1 - SHOOT.0) * world.saplings[k].grown(world.tick) as f32 / 1000.0,
            Err(_) => 0.0,
        }
    };
    sprouts.all.retain(|&cell, (entities, size)| {
        if !sees(cell) {
            return true;
        }
        let to = fate(cell);
        let step = (to - *size).clamp(-dt * 0.9, dt * 0.35);
        if step != 0.0 {
            *size += step;
            for &e in entities.iter() {
                if let Ok(mut at) = places.get_mut(e) {
                    at.scale = Vec3::splat(*size);
                }
            }
        }
        if *size <= 0.0 {
            entities.iter().for_each(|&e| commands.entity(e).despawn());
            return false;
        }
        if *size >= 1.0 {
            stumps.iter().filter(|(_, s)| s.0 == cell).for_each(|(e, _)| commands.entity(e).despawn());
            crops.0.insert(cell, (std::mem::take(entities), false));
            return false;
        }
        true
    });
}

/// L'arbre bascule de plus en plus vite, puis on l'emporte.
fn topple(mut commands: Commands, time: Res<Time<Real>>, mut all: Query<(Entity, &mut Felled, &mut Transform)>) {
    for (e, mut felled, mut at) in &mut all {
        felled.2 += time.delta_secs() / 0.9;
        let t = felled.2;
        at.rotation = Quat::from_axis_angle(felled.1, t.min(1.0).powi(3) * FRAC_PI_2) * felled.0;
        at.scale = Vec3::splat(1.0 - ((t - 1.0) / 0.4).clamp(0.0, 1.0));
        if t > 1.4 {
            commands.entity(e).despawn();
        }
    }
}

/// Règle les distances et la densité : tout quand les réglages changent, sinon ce qui vient de pousser.
fn tend(
    mut commands: Commands,
    settings: Res<Settings>,
    fresh: Query<(Entity, &Seen), Added<Seen>>,
    all: Query<(Entity, &Seen)>,
    mut last: Local<[u8; 2]>,
) {
    let now = [settings.details.grass, settings.details.reach];
    let (share, k) = (SHARE[usize::from(now[0])], STRETCH[usize::from(now[1])]);
    let mut set = |(e, s): (Entity, &Seen)| {
        let seen = if s.rank < share || s.rank == 0.0 { Visibility::Inherited } else { Visibility::Hidden };
        commands.entity(e).insert((VisibilityRange::abrupt(s.from * k, s.to * k), seen));
    };
    if *last == now {
        fresh.iter().for_each(&mut set);
    } else {
        *last = now;
        all.iter().for_each(&mut set);
    }
}

fn flicker(time: Res<Time>, mut flames: Query<(&Flame, &mut Transform)>) {
    let t = time.elapsed_secs();
    for (Flame(k, size), mut at) in &mut flames {
        let beat = (t * 9.0 + k * 2.0).sin() * 0.12 + (t * 17.0 + k).sin() * 0.08;
        at.scale = vec3(1.0 - beat * 0.4, 1.0 + beat, 1.0 - beat * 0.4) * *size;
        at.rotation = Quat::from_rotation_y(t * 1.7);
    }
}

pub struct LandPlugin;

impl Plugin for LandPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Crops>()
            .add_systems(Startup, prepare)
            .add_systems(Update, ((raise, settle, plant, harvest, sprout, tend).chain(), topple, flicker));
    }
}
