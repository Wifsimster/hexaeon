//! Les bâtiments à l'écran : leurs chantiers, leurs ruines, celui que l'on s'apprête à poser, et les traits qui volent.

use std::collections::HashMap;
use std::f32::consts::TAU;

use bevy::light::NotShadowCaster;
use bevy::mesh::MeshTag;
use bevy::prelude::*;
use sim::dam::FULL;
use sim::grid::HEX;
use sim::ties::{NEAR, beside};
use sim::wonder::AWAKEN;
use sim::{AGES, Biome, Building, Event, Make, TICK_MS, Target};

use crate::convoy::engines;
use crate::dam::Weir;
use crate::eye::{Eye, Lens, Posed};
use crate::fire::{self, BLAZE, Fire, Tinder};
use crate::folk::dart;
use crate::game::{Isle, Play, Session};
use crate::hand::{Hand, Mode, Picked, facing};
use crate::look::lamps::Lamps;
use crate::look::library::{Library, Model, SIZE, piece, tag};
use crate::look::snow::coat;
use crate::look::{Paint, Paints};
use crate::marks::{Ink, Marks, health};
use crate::mill::{self, Sails};
use crate::palette::TEAMS;
use crate::pose;
use crate::puff::{Fluff, Puff, Puffs};
use crate::relief::{Relief, dice, place, unplace};
use crate::settings::{Bars, Settings};
use crate::units::spot;

/// Au-delà, les bâtiments sont dessinés plus simplement.
const DETAIL: f32 = 30.0;
/// Le foyer brûle à cet endroit de son modèle, en tuiles. Voir `HEARTH_FIRE` dans `tools/models/buildings.ts`.
pub const FIRE: Vec3 = Vec3::new(0.43, 0.04, 0.37);
/// Ce qu'il faut à un échafaudage, dessiné pour un rayon d'une tuile, pour entourer un bâtiment et monter le long de ses murs.
const SCAFFOLD: (f32, f32) = (0.72, 0.46);
/// Ce qui est bâti d'une Merveille quand elle est sortie de terre, puis quand on en est à ses hauteurs.
const FOUNDED: f32 = 0.12;
const RAISED: f32 = 0.5;
/// De combien se balance le cœur d'une Merveille, en tuiles : à plus, il toucherait ce qui l'entoure.
const SWAY: f32 = 0.09;
/// Combien de temps restent des ruines.
const RUIN: f32 = 24.0;
const WHITE: u32 = 0xff_ffff;

/// Le rayon d'un bâtiment, en rayons d'hexagone.
pub fn radius(make: Make) -> f32 {
    make.plan().radius as f32 / HEX as f32
}

/// Sa hauteur, pour le désigner et pour poser sa barre de vie. Celles de la prairie, de la forêt, du marais, de la montagne,
/// du volcan et de la côte, relevées sur les modèles, fanions à part ; puis celles du bronze au stellaire.
pub fn tall(make: Make, ground: Biome, age: u8) -> f32 {
    let age = age.max(make.since());
    let later = match make {
        Make::Hearth => [2.2, 2.7, 2.4, 2.4, 2.3],
        Make::Hut => [1.6, 1.7, 1.6, 1.5, 1.6],
        Make::Store => [1.4, 1.7, 1.1, 1.6, 1.4],
        Make::Field => [0.9, 1.2, 0.9, 1.1, 1.6],
        Make::Workshop => [2.0, 1.9, 1.7, 1.8, 1.7],
        Make::Smelter => [1.8, 2.1, 2.0, 1.9, 1.9],
        Make::Camp => [2.0, 2.5, 3.3, 2.6, 2.2],
        Make::Barracks => [1.6, 2.3, 1.5, 1.5, 1.6],
        Make::Tower => [3.9, 4.0, 3.8, 4.0, 3.7],
        Make::Market => [1.5, 1.6, 1.5, 1.7, 1.5],
        Make::Lore => [1.6, 2.0, 2.0, 2.0, 1.8],
        Make::Factory => [1.9, 2.1, 1.7, 2.0, 1.8],
        Make::Wonder => return [6.0, 6.0, 6.0, 6.0, 6.0, 6.3][ground as usize],
        Make::Den => [1.7, 1.9, 2.4, 1.8, 2.3],
        Make::Arsenal => [2.0, 2.4, 2.4, 2.6, 2.5],
        Make::Dam => [2.0, 1.9, 1.7, 1.9, 2.0],
    };
    if age > 0 {
        return later[usize::from(age).min(later.len()) - 1];
    }
    let all = match make {
        Make::Hearth => [2.4, 3.1, 2.4, 2.7, 2.4, 2.4],
        Make::Hut => [1.7, 1.7, 1.7, 1.5, 1.5, 1.7],
        Make::Store => [1.5, 1.9, 1.7, 1.5, 1.3, 1.4],
        Make::Field => [0.7, 0.8, 0.7, 0.8, 0.8, 0.8],
        Make::Workshop => [1.5, 1.9, 1.7, 1.6, 1.7, 1.7],
        Make::Smelter => [1.9, 1.6, 1.6, 2.2, 1.6, 1.5],
        Make::Camp => [1.9, 2.5, 1.7, 1.7, 1.6, 1.7],
        Make::Barracks => [1.7, 1.6, 1.7, 1.8, 1.6, 1.7],
        Make::Tower => [3.1, 4.1, 3.5, 3.5, 3.3, 3.5],
        Make::Market => [1.6, 1.9, 1.5, 1.5, 1.5, 1.7],
        Make::Lore => [1.6, 2.0, 1.6, 1.3, 1.3, 1.6],
        Make::Den => [1.5, 1.5, 1.6, 1.9, 1.5, 1.8],
        Make::Factory | Make::Wonder | Make::Arsenal | Make::Dam => return later[0],
    };
    all[ground as usize]
}

fn name(make: Make) -> &'static str {
    match make {
        Make::Hearth => "hearth",
        Make::Hut => "hut",
        Make::Store => "store",
        Make::Field => "field",
        Make::Workshop => "workshop",
        Make::Smelter => "smelter",
        Make::Camp => "camp",
        Make::Barracks => "barracks",
        Make::Tower => "tower",
        Make::Market => "market",
        Make::Lore => "lore",
        Make::Factory => "factory",
        Make::Wonder => "wonder",
        Make::Den => "den",
        Make::Arsenal => "arsenal",
        Make::Dam => "dam",
    }
}

/// Ce qui distingue le nom d'un modèle sur ce terrain. Ceux de la prairie n'ont pas de suffixe.
fn land(make: Make, ground: Biome) -> &'static str {
    match ground {
        // On ne naît pas au bord de l'eau : ce foyer-là n'a pas été dessiné.
        Biome::Coast if make == Make::Hearth => "",
        Biome::Meadow => "",
        Biome::Forest => ".forest",
        Biome::Marsh => ".marsh",
        Biome::Mountain => ".mountain",
        Biome::Volcano => ".volcano",
        Biome::Coast => ".coast",
    }
}

/// Le modèle d'un bâtiment fini, tel qu'on le fait sur ce terrain à cette époque. Seul l'âge de pierre a plusieurs formes.
pub fn shape(make: Make, ground: Biome, age: u8, form: u32) -> String {
    let (name, land, age) = (name(make), land(make, ground), age.max(make.since()));
    if age == 0 { format!("make:{name}{land}{form}") } else { format!("make:{name}{land}@{}", age + 1) }
}

/// Le cœur d'une Merveille, au même endroit que dans son modèle. Il ne bat qu'une fois finie.
pub fn heart(ground: Biome) -> String {
    format!("heart:wonder{}@6", land(Make::Wonder, ground))
}

/// Un village n'a pas deux huttes pareilles côte à côte.
fn form(make: Make, id: u32) -> u32 {
    if make == Make::Hut { id % 3 } else { 0 }
}

/// Ce qui est bâti, de zéro à un.
fn part(b: &Building) -> f32 {
    b.built as f32 / b.whole() as f32
}

fn model(b: &Building) -> String {
    if b.make == Make::Dam && part(b) < 1.0 {
        return format!("site{}:dam", if part(b) < 0.5 { 1 } else { 2 });
    }
    if b.make == Make::Wonder && part(b) < 1.0 {
        return step(b.ground, if part(b) < RAISED { 1 } else { 2 });
    }
    if part(b) >= 1.0 || b.age > 0 {
        return shape(b.make, b.ground, b.age, form(b.make, b.id));
    }
    site(b.make, b.ground, u32::from(part(b) >= 0.4))
}

/// Une étape d'un chantier de l'âge de pierre.
fn site(make: Make, ground: Biome, step: u32) -> String {
    format!("site:{}{}{step}", name(make), land(make, ground))
}

/// Une étape du chantier d'une Merveille.
fn step(ground: Biome, step: u32) -> String {
    format!("rise{step}:wonder{}@6", land(Make::Wonder, ground))
}

/// De combien il est encore sous terre : après l'âge de pierre, un chantier monte entre ses échafaudages. Une Merveille a
/// les siens : elle sort de terre, puis grandit sur place.
fn sunk(b: &Building) -> f32 {
    let high = tall(b.make, b.ground, b.age);
    match b.make {
        _ if b.age == 0 || b.make == Make::Dam => 0.0,
        Make::Wonder => (1.0 - part(b) / FOUNDED).max(0.0) * high * 0.6,
        _ => (1.0 - part(b)) * high * 0.92,
    }
}

/// L'époque de ses échafaudages, s'il en faut. Un barrage a les siens.
fn scaffolding(b: &Building) -> Option<u8> {
    let site = !b.done() && b.make != Make::Wonder;
    b.rise.map(|r| r.to).or(site.then_some(b.age)).filter(|age| *age > 0 && b.make != Make::Dam)
}

/// Un barrage, tel que `dam` le montre : en travaux, c'est déjà le suivant que l'on bâtit.
fn weir(b: &Building) -> Option<Weir> {
    let dam = b.dam.as_ref()?;
    Some(Weir {
        age: b.rise.map_or(b.age, |r| r.to),
        ground: b.ground,
        open: if dam.open || dam.wave.is_some() { 1.0 } else { 0.0 },
        fill: f32::from(dam.fill) / f32::from(FULL),
        owner: b.owner,
        built: if b.rise.is_some() { 0.75 } else { part(b) },
    })
}

/// Où il pose le pied : sur le sol, ou sur l'eau si c'est un barrage.
fn foot(relief: &Relief, play: &Play, b: &Building) -> Transform {
    let mut at = stand(relief, play, (b.x, b.z), b.turn);
    if b.make == Make::Dam {
        at.translation.y = 0.0;
    }
    at
}

/// Son corps, sans ce qui bouge : les ailes d'un moulin, et tout un barrage.
fn body(library: &mut Library, meshes: &mut Assets<Mesh>, make: Make, model: &str, light: bool) -> Handle<Mesh> {
    if make == Make::Dam {
        return library.built("rien", meshes, |_| Model::nothing());
    }
    mill::body(library, meshes, model, &format!("{model}{}", if light { "~" } else { "" }))
}

#[derive(Component)]
struct House {
    id: u32,
    model: String,
    light: bool,
    /// Depuis quand il a cette forme : il s'étire un peu en la prenant.
    age: f32,
    /// Son chantier sort encore de terre.
    low: bool,
    /// Combien de flammes le rongent.
    blaze: usize,
}

/// Un des feux qui rongent un bâtiment, enfant de celui-ci.
#[derive(Component)]
struct Blaze(usize);

/// Combien de feux le rongent : un bâtiment touché à moitié s'enflamme, et de plus en plus.
pub fn burning(b: &Building) -> usize {
    let part = b.hp as f32 / b.full() as f32;
    if !b.done() || part > 0.5 { 0 } else { (1 + ((0.5 - part) * 12.0) as usize).min(BLAZE.len()) }
}

/// La taille de ce feu, en tuiles, quand il y en a tant. Un grand bâtiment en fait de grands.
fn fierce(b: &Building, k: usize, all: usize) -> f32 {
    let own = 0.4 + 0.22 * dice(b.id * 31 + k as u32 * 7);
    if k < all { own * (0.8 + 0.1 * all as f32) * (radius(b.make) / 0.95).clamp(0.75, 1.7) } else { 0.0 }
}

/// Les échafaudages d'un bâtiment en travaux, à cette époque.
#[derive(Component)]
struct Scaffold(u32, u8);

/// Le cœur d'une Merveille finie, et de combien il a tourné.
#[derive(Component)]
struct Heart {
    id: u32,
    turn: f32,
}

#[derive(Component)]
struct Ruin(f32);

/// Un bâtiment qui s'écroule : depuis combien de temps, d'où, vers où il penche, sa hauteur et son rayon.
#[derive(Component)]
struct Falling {
    age: f32,
    from: Transform,
    lean: Vec3,
    high: f32,
    wide: f32,
}

impl Falling {
    fn of(b: &Building, from: Transform) -> Self {
        let (high, wide) = (tall(b.make, b.ground, b.age), radius(b.make));
        let side = dice(b.id * 17) * TAU;
        // Une tour verse, une maison s'affaisse.
        let much = (high / wide * 0.12).clamp(0.08, 0.4);
        Self { age: 0.0, from, lean: vec3(side.sin(), 0.0, side.cos()) * much, high, wide }
    }

    /// Le temps d'une chute : plus c'est haut, plus elle est longue.
    fn lasts(&self) -> f32 {
        0.6 + 0.25 * self.high.sqrt()
    }
}

#[derive(Component)]
struct Preview(Make, Biome, u8);

/// Jusqu'où l'on montre les bons voisinages quand on pose.
const SEEN: f32 = 14.0;

#[derive(Component)]
struct RallyFlag;

/// Un trait : l'époque de l'arme, puis, après toutes celles-là, ce que lancent les engins.
#[derive(Component)]
struct Shaft(usize);

pub fn stand(relief: &Relief, play: &Play, (x, z): (i32, i32), turn: u8) -> Transform {
    upright(relief, place(&play.world.map, x, z), facing(turn))
}

pub fn upright(relief: &Relief, p: Vec2, angle: f32) -> Transform {
    Transform::from_xyz(p.x, relief.floor(p) - 0.02, p.y)
        .with_rotation(Quat::from_rotation_y(angle))
        .with_scale(Vec3::splat(SIZE))
}

#[allow(clippy::too_many_arguments)]
fn raise(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    (isle, eye, stuff, paints, tinder, lamps): (Res<Isle>, Res<Eye>, Res<Puffs>, Res<Paints>, Res<Tinder>, Res<Lamps>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut houses: Query<(Entity, &mut House, &mut Mesh3d, &mut Transform, &mut MeshTag, Option<&mut Weir>)>,
    mut blazes: Query<(Entity, &Blaze, &ChildOf, &mut Fire)>,
    sails: Query<(Entity, &ChildOf), With<Sails>>,
    remains: Query<Entity, Or<(With<Ruin>, With<Falling>, With<Puff>)>>,
    mut game: Local<u32>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        houses.iter().map(|h| h.0).chain(&remains).for_each(|e| commands.entity(e).despawn());
        return;
    };
    let world = &play.world;
    let light = eye.far > DETAIL;
    if *game != session.games {
        *game = session.games;
        houses.iter().map(|h| h.0).chain(&remains).for_each(|e| commands.entity(e).despawn());
        return;
    }
    let mut known = Vec::with_capacity(world.buildings.len());
    for (e, mut house, mut shape, mut at, mut dye, dam) in &mut houses {
        let Some(b) = play.building(house.id) else {
            let fell = play.events.iter().find_map(|event| match event {
                Event::Fell(b) if b.id == house.id && b.done() && play.watches(b) => Some(b),
                _ => None,
            });
            match fell {
                Some(b) => _ = commands.entity(e).remove::<House>().insert(Falling::of(b, *at)),
                None => commands.entity(e).despawn(),
            }
            continue;
        };
        known.push(b.id);
        dye.set_if_neq(tag(TEAMS[usize::from(b.owner)], coat(world, &lamps, b)));
        if let Some((mut old, new)) = dam.zip(weir(b)) {
            old.set_if_neq(new);
        }
        let now = model(b);
        // Une fois de plus quand il est fini : le temps accéléré saute parfois la fin d'un chantier.
        if !b.done() || house.low {
            house.low = !b.done();
            at.translation.y = foot(relief, play, b).translation.y - sunk(b);
        }
        if now != house.model {
            stuff.ring(&mut commands, Fluff::Dust, at.translation, radius(b.make), 9);
            (house.model, house.age) = (now, 0.0);
            shape.0 = body(&mut library, &mut meshes, b.make, &house.model, light);
            sails.iter().filter(|(_, on)| on.parent() == e).for_each(|(s, _)| commands.entity(s).despawn());
            commands.entity(e).with_children(|p| mill::hoist(p, &mut library, &mut meshes, &paints, &house.model, b.id));
            house.light = light;
            // Ses toits ont changé de place : le feu y reprend.
            house.blaze = 0;
            blazes.iter().filter(|(_, _, on, _)| on.parent() == e).for_each(|(f, ..)| commands.entity(f).despawn());
            continue;
        }
        if light != house.light {
            house.light = light;
            shape.0 = body(&mut library, &mut meshes, b.make, &house.model, light);
        }
        if house.age < 1.0 {
            house.age = (house.age + time.delta_secs() / 0.5).min(1.0);
            let left = 1.0 - house.age;
            let bounce = left * left * (house.age * 11.0).cos();
            at.scale = vec3(1.0 + bounce * 0.1, 1.0 - bounce * 0.28, 1.0 + bounce * 0.1) * SIZE;
        }
        let blaze = burning(b);
        if blaze != house.blaze {
            house.blaze = blaze;
            let mut lit = [false; BLAZE.len()];
            for (_, Blaze(k), _, mut fire) in blazes.iter_mut().filter(|(_, _, on, _)| on.parent() == e) {
                (lit[*k], fire.want) = (true, fierce(b, *k, blaze));
            }
            if lit[..blaze].contains(&false) {
                let roofs = fire::roofs(&library.copy(&house.model), tall(b.make, b.ground, b.age) / SIZE, BLAZE.len(), b.id);
                commands.entity(e).with_children(|p| {
                    for (k, at) in roofs.into_iter().enumerate().take(blaze).filter(|(k, _)| !lit[*k]) {
                        p.spawn((Blaze(k), tinder.light(&paints, BLAZE[k], at, fierce(b, k, blaze))));
                    }
                });
            }
        }
    }
    for b in play.buildings().filter(|b| !known.contains(&b.id)) {
        let (mut at, model) = (foot(relief, play, b), model(b));
        let shape = body(&mut library, &mut meshes, b.make, &model, light);
        // Celui que l'on découvre était déjà là.
        let fresh = play.events.contains(&Event::Placed(b.id));
        if fresh {
            stuff.ring(&mut commands, Fluff::Dust, at.translation, radius(b.make), 12);
        }
        at.translation.y -= sunk(b);
        let house = House { id: b.id, model, light, age: if fresh { 0.0 } else { 1.0 }, low: !b.done(), blaze: 0 };
        let look = piece(&paints, shape, TEAMS[usize::from(b.owner)], coat(world, &lamps, b));
        let shape = house.model.clone();
        let mut house = commands.spawn((house, look, at));
        house.with_children(|p| mill::hoist(p, &mut library, &mut meshes, &paints, &shape, b.id));
        if let Some(weir) = weir(b) {
            house.insert(weir);
        }
        if b.make == Make::Hearth {
            house.with_children(|p| {
                p.spawn(tinder.light(&paints, fire::CAMP, FIRE, fire::CAMPFIRE));
            });
        }
    }
    for event in &play.events {
        let Event::Fell(b) = event else { continue };
        if !play.watches(b) {
            continue;
        }
        let at = stand(relief, play, (b.x, b.z), b.turn);
        stuff.ring(&mut commands, Fluff::Dust, at.translation, radius(b.make) * 0.6, 16);
        if b.done() {
            let size = SIZE * radius(b.make) / 0.95;
            let shape = library.mesh(&format!("ruin{}", b.id % 2), &mut meshes);
            commands.spawn((
                Ruin(0.0),
                piece(&paints, shape, TEAMS[usize::from(b.owner)], WHITE),
                at.with_scale(vec3(size, 0.0, size)),
            ));
        }
    }
}

/// Les échafaudages montent autour de ce qui est en travaux, et tombent avec eux.
#[allow(clippy::too_many_arguments)]
fn prop(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    (isle, paints, stuff, lamps): (Res<Isle>, Res<Paints>, Res<Puffs>, Res<Lamps>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut all: Query<(Entity, &Scaffold, &mut Transform, &mut MeshTag)>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        all.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    let mut there = Vec::new();
    for (e, &Scaffold(id, age), mut at, mut dye) in &mut all {
        let Some(b) = play.building(id).filter(|b| scaffolding(b) == Some(age)) else {
            commands.entity(e).despawn();
            continue;
        };
        there.push(id);
        dye.set_if_neq(tag(TEAMS[usize::from(b.owner)], coat(&play.world, &lamps, b)));
        // Ils se dressent en un instant.
        let to = raised(b, age).y;
        if at.scale.y < to {
            at.scale.y = (at.scale.y + to * time.delta_secs() * 2.5).min(to);
        }
    }
    for b in play.buildings().filter(|b| !there.contains(&b.id)) {
        let Some(age) = scaffolding(b) else { continue };
        let at = stand(relief, play, (b.x, b.z), b.turn);
        let look = piece(
            &paints,
            library.mesh(&format!("scaffold{}", age + 1), &mut meshes),
            TEAMS[usize::from(b.owner)],
            coat(&play.world, &lamps, b),
        );
        // Ceux que l'on découvre étaient déjà là.
        let fresh = play.events.iter().any(|e| matches!(e, Event::Rising(id) | Event::Placed(id) if *id == b.id));
        if fresh {
            stuff.ring(&mut commands, Fluff::Dust, at.translation, radius(b.make), 12);
        }
        let scale = raised(b, age) * if fresh { vec3(1.0, 0.05, 1.0) } else { Vec3::ONE };
        commands.spawn((Scaffold(b.id, age), look, at.with_scale(scale)));
    }
}

/// Le cœur des Merveilles tourne et se balance, de plus en plus vite à mesure qu'elles s'éveillent.
fn beat(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    (isle, paints, lamps): (Res<Isle>, Res<Paints>, Res<Lamps>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut all: Query<(Entity, &mut Heart, &mut Transform, &mut MeshTag)>,
) {
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else {
        all.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    let mut there = Vec::new();
    for (e, mut heart, mut at, mut dye) in &mut all {
        let Some((b, left)) = play.building(heart.id).and_then(|b| Some((b, b.slumber()?))) else {
            commands.entity(e).despawn();
            continue;
        };
        there.push(b.id);
        dye.set_if_neq(tag(TEAMS[usize::from(b.owner)], coat(&play.world, &lamps, b)));
        let awake = 1.0 - f32::from(left) / f32::from(AWAKEN);
        heart.turn += time.delta_secs() * (0.35 + awake * awake * 3.0);
        let stand = stand(relief, play, (b.x, b.z), b.turn);
        let bob = (heart.turn * 2.4).sin() * SWAY;
        at.translation = stand.translation + Vec3::Y * bob * SIZE;
        at.rotation = stand.rotation * Quat::from_rotation_y(heart.turn);
        // Il s'allume en un instant.
        at.scale = Vec3::splat((at.scale.x + SIZE * time.delta_secs()).min(SIZE));
    }
    for b in play.buildings().filter(|b| b.slumber().is_some() && !there.contains(&b.id)) {
        let look = piece(
            &paints,
            library.mesh(&heart(b.ground), &mut meshes),
            TEAMS[usize::from(b.owner)],
            coat(&play.world, &lamps, b),
        );
        let at = stand(relief, play, (b.x, b.z), b.turn).with_scale(Vec3::splat(0.2));
        commands.spawn((Heart { id: b.id, turn: 0.0 }, look, at));
    }
}

/// La taille des échafaudages autour de ce bâtiment : ils entourent son pied, et lui arrivent aux trois quarts.
fn raised(b: &Building, age: u8) -> Vec3 {
    let wide = SIZE * radius(b.make) * SCAFFOLD.0;
    let high = tall(b.make, b.ground, b.age).max(tall(b.make, b.ground, age));
    vec3(wide, SIZE * high.max(1.2) * SCAFFOLD.1, wide)
}

/// Ce qui n'a plus de murs tremble, verse et s'enfonce dans sa poussière.
fn fall(
    mut commands: Commands,
    time: Res<Time>,
    stuff: Res<Puffs>,
    mut all: Query<(Entity, &mut Falling, &mut Transform)>,
    mut puffs: Local<u32>,
) {
    for (e, mut fall, mut at) in &mut all {
        let was = fall.age;
        fall.age += time.delta_secs();
        let t = fall.age / fall.lasts();
        if t >= 1.0 {
            commands.entity(e).despawn();
            continue;
        }
        let shake = (fall.age * 70.0).sin() * 0.02 * (1.0 - t);
        at.rotation = Quat::from_scaled_axis(fall.lean * (t * t + shake)) * fall.from.rotation;
        at.translation = fall.from.translation - Vec3::Y * fall.high * t * t;
        // La poussière monte tant qu'il tombe.
        if (was / 0.07) as u32 != (fall.age / 0.07) as u32 {
            for _ in 0..2 {
                *puffs = puffs.wrapping_add(1);
                let (a, up) = (dice(*puffs * 13) * TAU, dice(*puffs * 29));
                let way = vec3(a.sin(), 0.0, a.cos());
                let from = fall.from.translation + way * fall.wide * 0.8 + Vec3::Y * (0.1 + up * fall.high * (1.0 - t) * 0.5);
                stuff.one(&mut commands, Fluff::Dust, from, way * 0.9 + Vec3::Y * 0.5, (0.45 + 0.3 * fall.wide, 1.0));
            }
        }
    }
}

/// Les ruines sortent de la poussière, puis la terre les reprend.
fn crumble(mut commands: Commands, time: Res<Time>, mut all: Query<(Entity, &mut Ruin, &mut Transform)>) {
    for (e, mut ruin, mut at) in &mut all {
        ruin.0 += time.delta_secs();
        at.scale.y = at.scale.x * (ruin.0 / 0.8).min(1.0);
        if ruin.0 > RUIN - 4.0 {
            at.translation.y -= time.delta_secs() * 0.16;
        }
        if ruin.0 > RUIN {
            commands.entity(e).despawn();
        }
    }
}

/// Ce que l'on marque autour des bâtiments : choisis, abîmés, en chantier, ou sur le point d'être posés.
fn mark(
    session: Res<Session>,
    isle: Res<Isle>,
    settings: Res<Settings>,
    picked: Res<Picked>,
    mut marks: ResMut<Marks>,
    camera: Query<&Transform, With<Lens>>,
) {
    let (Some(play), Some(relief), Ok(camera)) = (&session.play, &isle.relief, camera.single()) else { return };
    let world = &play.world;
    for b in play.buildings() {
        let at = place(&world.map, b.x, b.z);
        let chosen = picked.buildings.contains(&b.id);
        if chosen {
            marks.circle(relief, at, radius(b.make) + 0.12, Ink::White);
            if let Some(guard) = b.guard().filter(|_| b.make == Make::Tower) {
                marks.circle(relief, at, guard.range as f32 / HEX as f32, Ink::Team(b.owner));
            }
        }
        let part = b.hp as f32 / b.full() as f32;
        let bar = match settings.bars {
            Bars::Always => true,
            Bars::Hurt => part < 1.0,
            Bars::Picked => false,
        };
        let over = vec3(at.x, relief.ground(at) + tall(b.make, b.ground, b.age) + 0.25, at.y);
        let wide = (radius(b.make) * 1.1).min(1.4);
        if !b.done() && b.owner == play.me {
            marks.bar(camera, over, (wide, 0.1), self::part(b), Ink::White);
        } else if let Some(done) = b.renewed().filter(|_| b.owner == play.me && part >= 1.0) {
            marks.bar(camera, over, (wide, 0.1), done as f32 / 1000.0, Ink::White);
        } else if chosen || bar || picked.look == Some(Target::Building(b.id)) {
            let ink = if b.owner == play.me { health(part) } else { Ink::Team(b.owner) };
            marks.bar(camera, over, (wide, 0.1), part, ink);
        }
    }
    let Some(ghost) = picked.ghost else { return };
    let at = ghost.at;
    let (r, ink) = (radius(ghost.make), if ghost.no.is_some() { Ink::Bad } else { Ink::Good });
    marks.disc(relief, at, r, ink);
    marks.circle(relief, at, r, ink);
    let front = vec2(ghost.angle.sin(), ghost.angle.cos());
    marks.arrow(relief, at + front * (r + 0.42), ghost.angle, 0.42, if ghost.no.is_some() { ink } else { Ink::White });
    if ghost.held {
        marks.line(relief, at + front * (r + 0.7), at + front * (r + 0.7).max(ghost.aim.distance(at)), Ink::White);
    } else if ghost.aim.distance(at) > r {
        // L'aimant l'a emmené plus loin : un fil le relie à la souris.
        marks.ring(relief, ghost.aim, 0.16, Ink::White);
        marks.line(relief, ghost.aim, at + (ghost.aim - at).normalize_or_zero() * r, Ink::White);
    }
    if let Some((depot, far)) = pose::haul(play, ghost.make, (ghost.x, ghost.z)).filter(|_| ghost.no.is_none()) {
        let to = place(&world.map, depot.x, depot.z);
        let way = (to - at).normalize_or_zero();
        let ink = if far { Ink::Warn } else { Ink::Good };
        marks.line(relief, at + way * r, to - way * radius(depot.make), ink);
        marks.circle(relief, to, radius(depot.make) + 0.12, ink);
    }
    neighbourhood(play, relief, &mut marks, (ghost.make, ghost.x, ghost.z));
    if let Some(guard) = ghost.make.guard(world.age(play.me)) {
        marks.circle(relief, at, guard.range as f32 / HEX as f32, ink);
    }
    // Les voisins : on voit d'où vient la gêne.
    for b in play.buildings() {
        let p = place(&world.map, b.x, b.z);
        if p.distance(at) < r + radius(b.make) + 1.4 {
            marks.circle(relief, p, radius(b.make), Ink::White);
        }
    }
}

/// Les compagnons les plus proches de ce que l'on pose : jusqu'où s'étend leur bon voisinage, et un fil quand on y est.
fn neighbourhood(play: &Play, relief: &Relief, marks: &mut Marks, on: (Make, i32, i32)) {
    let (world, at) = (&play.world, place(&play.world.map, on.1, on.2));
    let mates = world.mates(play.me, on.0).map(|b| (place(&world.map, b.x, b.z), b));
    let mut mates: Vec<(Vec2, &Building)> = mates.filter(|(p, _)| p.distance(at) < SEEN).collect();
    mates.sort_by(|a, b| a.0.distance(at).total_cmp(&b.0.distance(at)));
    for (p, b) in mates.into_iter().take(3) {
        let (r, far) = (radius(b.make), radius(b.make) + radius(on.0) + NEAR as f32 / HEX as f32);
        if beside(on, b) {
            let way = (p - at).normalize_or_zero();
            marks.line(relief, at + way * radius(on.0), p - way * r, Ink::Good);
            marks.circle(relief, p, r + 0.12, Ink::Good);
            return;
        }
        marks.circle(relief, p, far, Ink::Sand);
    }
}

/// Le bâtiment que l'on tient au bout de la souris.
#[allow(clippy::too_many_arguments)]
fn haunt(
    mut commands: Commands,
    session: Res<Session>,
    (isle, picked, paints): (Res<Isle>, Res<Picked>, Res<Paints>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut shown: Query<(Entity, &Preview, &mut Transform, &mut MeshMaterial3d<Paint>)>,
) {
    let ghost = picked.ghost.filter(|_| matches!(picked.mode, Mode::Place(_)));
    let (Some(play), Some(relief), Some(ghost)) = (&session.play, &isle.relief, ghost) else {
        shown.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        return;
    };
    let mut at = upright(relief, ghost.at, ghost.angle);
    at.translation.y = 0.06 + if ghost.make == Make::Dam { 0.0 } else { at.translation.y };
    let paint = &paints.ghost[usize::from(ghost.no.is_some())];
    // Il prend la forme du terrain que l'on survole.
    let (ground, age) = (picked.ground, play.world.age(play.me));
    let mut there = false;
    for (e, preview, mut old, mut worn) in &mut shown {
        if (preview.0, preview.1, preview.2) == (ghost.make, ground, age) {
            there = true;
            old.set_if_neq(at);
            if worn.0 != *paint {
                worn.0 = paint.clone();
            }
        } else {
            commands.entity(e).despawn();
        }
    }
    if !there {
        let shape = shape(ghost.make, ground, age, 0);
        let shape = library.mesh(&shape, &mut meshes);
        let look = (Mesh3d(shape), MeshMaterial3d(paint.clone()), tag(TEAMS[usize::from(play.me)], WHITE));
        commands.spawn((Preview(ghost.make, ground, age), look, at, NotShadowCaster));
    }
}

/// Le fanion de ralliement des bâtiments choisis.
#[allow(clippy::too_many_arguments)]
fn rally(
    mut commands: Commands,
    session: Res<Session>,
    (isle, picked, paints): (Res<Isle>, Res<Picked>, Res<Paints>),
    mut marks: ResMut<Marks>,
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut flags: Query<(Entity, &mut Transform), With<RallyFlag>>,
) {
    let mut wanted: Vec<Vec2> = Vec::new();
    if let (Some(play), Some(relief)) = (&session.play, &isle.relief) {
        for b in picked.buildings.iter().filter_map(|id| play.world.building(*id)) {
            let Some(to) = b.rally else { continue };
            let from = place(&play.world.map, b.x, b.z);
            let to = to.on.and_then(|on| spot(play, on)).unwrap_or(place(&play.world.map, to.x, to.z));
            let way = (to - from).normalize_or_zero();
            marks.line(relief, from + way * radius(b.make), to, Ink::White);
            if !wanted.contains(&to) {
                wanted.push(to);
            }
        }
        let mut left = wanted.iter();
        let stand = |p: Vec2| Transform::from_xyz(p.x, relief.floor(p), p.y).with_scale(Vec3::splat(SIZE * 0.8));
        for (e, mut at) in &mut flags {
            match left.next() {
                Some(p) => *at = stand(*p),
                None => commands.entity(e).despawn(),
            }
        }
        for p in left {
            let look = piece(&paints, library.mesh("banner", &mut meshes), TEAMS[usize::from(play.me)], WHITE);
            commands.spawn((RallyFlag, look, stand(*p)));
        }
    } else {
        flags.iter().for_each(|(e, _)| commands.entity(e).despawn());
    }
}

/// La bosse que fait un trait en vol, par époque : un javelot se lance en l'air, un rayon va tout droit. Puis celle de ce que
/// lancent les engins : la pierre monte haut, les fusées aussi.
const ARC: [f32; 2 * AGES] = [0.5, 0.42, 0.15, 0.02, 0.01, 0.0, 0.0, 0.0, 0.45, 0.1, 0.35, 0.0];

/// D'où part ce que lance un engin de cette époque, vu de lui, et au bout de combien de temps. Trois fusées pour un coup.
fn mouths(age: usize) -> &'static [(Vec3, f32)] {
    const RACK: [(Vec3, f32); 3] = [
        (vec3(0.0, 0.66, -0.145), 0.0),
        (vec3(-0.125, 0.66, -0.145), engines::VOLLEY),
        (vec3(0.125, 0.66, -0.145), 2.0 * engines::VOLLEY),
    ];
    const ONES: [(Vec3, f32); 3] =
        [(vec3(0.0, 1.57, -0.64), engines::RELEASE), (vec3(0.0, 0.46, 0.6), 0.0), (vec3(0.0, 1.03, 0.66), 0.0)];
    match age {
        2 => &ONES[..1],
        3 => &ONES[1..2],
        4 => &RACK,
        _ => &ONES[2..],
    }
}

/// Ce que lance un engin : d'où il est parti et quand, où il va, et l'époque.
type Bomb = ((i32, i32), u32, Vec3, usize);

/// Les traits en vol, du bras ou de la tour jusqu'à leur cible.
#[allow(clippy::too_many_arguments)]
fn fly(
    mut commands: Commands,
    session: Res<Session>,
    (isle, paints, puffs): (Res<Isle>, Res<Paints>, Res<Puffs>),
    mut library: ResMut<Library>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut shafts: Query<(&Shaft, &mut Transform, &mut Visibility)>,
    mut ends: Local<HashMap<Target, Vec2>>,
    (mut last, mut bombs): (Local<u32>, Local<Vec<Bomb>>),
) {
    let mut flying: [Vec<Transform>; 2 * AGES] = default();
    let mut now = Vec::new();
    if let (Some(play), Some(relief)) = (&session.play, &isle.relief) {
        let world = &play.world;
        // Une autre partie commence plus tôt.
        *last = (*last).min(world.tick);
        for a in &world.arrows {
            // La cible peut tomber avant que le trait n'arrive : il finit là où elle était.
            if let Some(at) = spot(play, a.on) {
                ends.insert(a.on, at);
            }
            let Some(&to) = ends.get(&a.on) else { continue };
            let (from, age) = (place(&world.map, a.from.0, a.from.1), usize::from(a.age));
            let ticks = world.tick.saturating_sub(a.start) as f32 - 1.0 + play.part;
            let long = (a.land - a.start).max(1) as f32;
            if a.heavy {
                let end = vec3(to.x, relief.floor(to) + if let Target::Building(_) = a.on { 0.7 } else { 0.3 }, to.y);
                let turn = Quat::from_rotation_y((to.x - from.x).atan2(to.y - from.y));
                now.push((a.from, a.start, end, age));
                for (k, (mouth, wait)) in mouths(age).iter().enumerate() {
                    // Il part un peu après le coup, et arrive avec lui.
                    let wait = (wait * 1000.0 / TICK_MS as f32).min(long * 0.6);
                    let t = ((ticks - wait) / (long - wait)).min(1.0);
                    let from = vec3(from.x, relief.floor(from), from.y) + turn * *mouth * SIZE;
                    let end = end + turn * Vec3::X * [0.0, -0.3, 0.3][k];
                    let far = from.distance(end);
                    let point = |t: f32| from.lerp(end, t) + Vec3::Y * far * ARC[AGES + age] * t * (1.0 - t);
                    let (x, z) = unplace(&world.map, point(t).xz());
                    if t < 0.0 || !play.sees(x, z) {
                        continue;
                    }
                    let way = (point(t + 0.02) - point(t - 0.02)).normalize_or(Vec3::Y);
                    if age == 4 && world.tick != *last {
                        puffs.one(&mut commands, Fluff::White, point(t) - way * 0.25, -way * 0.4, (0.16, 0.8));
                    }
                    let turn = Quat::from_rotation_arc(Vec3::Z, way);
                    flying[AGES + age]
                        .push(Transform::from_translation(point(t)).with_rotation(turn).with_scale(Vec3::splat(SIZE)));
                }
                continue;
            }
            // Une arme d'épaule tire du bout de son canon.
            let muzzle = if age < 2 { 0.0 } else { 0.45_f32.min(from.distance(to) / 2.0) };
            let from = from + (to - from).normalize_or_zero() * muzzle;
            let high = match a.by {
                Target::Building(id) => world.building(id).map_or(1.5, |b| tall(b.make, b.ground, b.age) * 0.75),
                _ => 0.6,
            };
            let deep = match a.on {
                Target::Building(_) => 0.7,
                Target::Beast(_) => 0.25,
                _ => 0.4,
            };
            let point = |t: f32| {
                let p = from.lerp(to, t);
                let y = (relief.floor(from) + high).lerp(relief.floor(to) + deep, t);
                vec3(p.x, y + from.distance(to) * ARC[age] * t * (1.0 - t), p.y)
            };
            let t = (ticks / long).clamp(0.0, 1.0);
            let (x, z) = unplace(&world.map, point(t).xz());
            if !play.sees(x, z) {
                continue;
            }
            let way = point(t + 0.02) - point(t - 0.02);
            // La poudre fume, la carabine à peine.
            if a.start >= *last && matches!(age, 3 | 4) {
                let (push, size) = (way.normalize_or_zero() * 0.7 + Vec3::Y * 0.25, if age == 3 { 0.26 } else { 0.13 });
                puffs.one(&mut commands, Fluff::White, point(0.0), push, (size, size * 2.6));
            }
            let turn = Quat::from_rotation_arc(Vec3::Y, way.normalize_or(Vec3::Y));
            let at = Transform::from_translation(point(t)).with_rotation(turn);
            flying[age].push(at.with_scale(Vec3::splat(SIZE * 0.8)));
        }
        // Celles qui ne volent plus viennent d'arriver : la terre ou les murs sautent.
        for (.., end, age) in bombs.iter().filter(|b| world.tick >= *last && !now.iter().any(|n| (n.0, n.1) == (b.0, b.1))) {
            let (x, z) = unplace(&world.map, end.xz());
            if play.sees(x, z) {
                puffs.ring(&mut commands, Fluff::Dust, *end, 0.15, if *age == 5 { 5 } else { 10 });
                for k in 0..if matches!(age, 3 | 4) { 5 } else { 0 } {
                    let push = vec3(dice(k) - 0.5, 0.9 + dice(k + 9), dice(k + 20) - 0.5) * 1.3;
                    puffs.one(&mut commands, Fluff::Soot, *end, push, (0.34 + 0.2 * dice(k + 30), 1.2));
                }
            }
        }
        *last = world.tick;
        if world.arrows.is_empty() {
            ends.clear();
        }
    }
    *bombs = now;
    let mut left = flying.map(Vec::into_iter);
    for (Shaft(age), mut at, mut seen) in &mut shafts {
        if let Some(place) = left[*age].next() {
            *at = place;
            seen.set_if_neq(Visibility::Inherited);
        } else {
            seen.set_if_neq(Visibility::Hidden);
        }
    }
    for (k, places) in left.into_iter().enumerate() {
        for place in places {
            let name = if k < AGES { dart(k as u8) } else { format!("shot:engine@{}", k - AGES + 1).into() };
            let look = piece(&paints, library.mesh(&name, &mut meshes), WHITE, WHITE);
            commands.spawn((Shaft(k), look, place, NotShadowCaster));
        }
    }
}

pub struct TownPlugin;

impl Plugin for TownPlugin {
    fn build(&self, app: &mut App) {
        let after = (raise, prop, beat, (fall, crumble), mark, haunt, rally, fly).after(Hand).after(Posed);
        app.add_systems(Update, after);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_building_is_drawn_on_every_ground() {
        let library = Library::default();
        assert!((2..=AGES).all(|age| library.has(&format!("scaffold{age}"))));
        for (make, ground) in Make::ALL.into_iter().flat_map(|m| Biome::ALL.map(|g| (m, g))) {
            let forms = (0..6).map(|id| shape(make, ground, 0, form(make, id)));
            let later = (1..AGES as u8).map(|age| shape(make, ground, age, 0));
            // Ce qui naît plus tard n'a pas de chantier de l'âge de pierre.
            let sites = [0, 1].map(|step| site(make, ground, step)).into_iter().filter(|_| make.since() == 0);
            for model in forms.chain(later).chain(sites) {
                assert!(library.has(&model) && library.has(&format!("{model}~")), "{model}");
            }
        }
        for model in Biome::ALL.into_iter().flat_map(|g| [heart(g), step(g, 1), step(g, 2)]) {
            assert!(library.has(&model), "{model}");
        }
    }
}
