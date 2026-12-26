//! La vitrine : des modèles posés sur l'île, sous la vraie lumière, et une photo. Pour qui dessine les modèles.
//!
//! `hexaeon --vitrine "hut0 forge person:warrior:1:14:axe" [--loin 9] [--tourne 40] [--ecart 2.6] [--rang 6] [--teinte 0] [--photo nom]`
//! enregistre `captures/nom.png` puis se ferme. `person:métier:allure:pose:outil@époque` assemble quelqu'un, et
//! `beast:deer:0:walk:3` une bête : l'animal, l'allure, le mouvement, l'image. `rider:marsh:walk:3:0@4` la fait monter :
//! le terrain, le mouvement, l'image, le visage. Un exploit au bout en fait une légende : `person:warrior:1:0:-:battle@4`,
//! `rider:marsh:walk:3:0:trail@4`. Et `statue:battle:warrior@4`, `statue:hunt:marsh@4` pour un cavalier.
//!
//! `--ile BRAISE` choisit l'île, `--saute 330` avance de tant de secondes : l'hiver commence à la trois centième.
//!
//! `convoy1` à `convoy6`, et les engins `engine2` à `engine6`, sont montés et marchent sur place ;
//! `--geste route|virage|quai|arret|tir|chute|tour` dit ce qu'ils font, et
//! `--film 90` enregistre autant d'images de suite, `captures/nom-000.png` et les suivantes, à trente par seconde.
//!
//! `ship1` à `ship6` et les pontons `quay1` à `quay6` vont à la mer, au bord d'une plage ouverte du côté que dit `--tourne`. Un
//! navire dont le ponton est là aussi s'y amarre : `--geste quai` le décharge puis le recharge, `depart` le fait partir. Seul,
//! il navigue, et l'œil le suit : `route`, `vide`, `virage`, `arret`, `chute`. `--geste photo` les montre d'un bloc.

use std::sync::Arc;
use std::time::Duration;

use bevy::prelude::*;
use bevy::time::TimeUpdateStrategy;
use sim::terrain::{Deposit, Water};
use sim::{Biome, Fame, Fog, GameMap, Good, Kind};

use crate::beasts::{self, Beast, beast};
use crate::convoy::{self, Convoy, Gait, Rigs};
use crate::eye::{Eye, Posed};
use crate::folk::{Gear, Role, SKINS, carried, deed, person};
use crate::game::{Isle, Session};
use crate::look::Paints;
use crate::look::library::{Library, Model, SIZE, piece};
use crate::noel::Noel;
use crate::palette::TEAMS;
use crate::puff::Puff;
use crate::relief::{Relief, place};
use crate::riders;
use crate::script::{FILM, snap};
use crate::settings::option;
use crate::ships::{self, Sailing, Ship, Voyage};
use crate::statue;
use crate::units::DETAIL;

#[derive(Resource)]
pub struct Vitrine(pub String);

fn number(name: &str, usual: f32) -> f32 {
    option(name).and_then(|v| v.parse().ok()).unwrap_or(usual)
}

/// Un coin d'herbe sans arbre ni caillou, assez loin du foyer pour n'avoir personne dans le champ.
fn clearing(map: &GameMap) -> Vec2 {
    let land = &map.terrain;
    let (home, reach) = (map.starts[0], 5);
    let flat = |i: usize| land.level[i] == 2 && land.water[i] == Water::Land && land.biome[i] == Biome::Meadow;
    let bare = |i: usize| flat(i) && !land.forest[i] && land.deposit[i] == Deposit::None;
    let rough = |i: usize| land.grid.within(i, reach).into_iter().filter(|&j| !bare(j)).count();
    let around = land.grid.within(home, 40).into_iter().filter(|&i| land.grid.distance(i, home) > 8 && bare(i));
    let (x, z) = land.grid.center(around.min_by_key(|&i| rough(i)).unwrap_or(home));
    place(map, x, z)
}

/// Un point du rivage devant la pleine mer, sable derrière, et de quel côté est le large : au plus près de celui demandé.
fn strand(relief: &Relief, wanted: Vec2) -> (Vec2, Vec2) {
    let n = (relief.half / 0.8) as i32;
    let mut best = (f32::MAX, Vec2::ZERO, wanted);
    for (i, j) in (-n..=n).flat_map(|j| (-n..=n).map(move |i| (i, j))) {
        let mut p = vec2(i as f32, j as f32) * 0.8;
        if relief.coast(p).abs() > 0.8 {
            continue;
        }
        let slope = |p: Vec2| {
            let far = |d: Vec2| relief.coast(p + d) - relief.coast(p - d);
            -vec2(far(Vec2::X * 0.6), far(Vec2::Y * 0.6)).normalize_or(wanted)
        };
        p += slope(p) * relief.coast(p);
        let out = slope(p);
        // Rien que de l'eau devant, sur une bonne largeur, et une plage basse derrière.
        let open = (1..=11)
            .all(|k| [-1.6, 0.0, 1.6].iter().all(|s| relief.coast(p + out * k as f32 + out.perp() * s) < 0.25 - 0.55 * k as f32));
        let beach =
            (1..=3).all(|k| relief.coast(p - out * k as f32 * 0.5) > 0.0 && relief.height(p - out * k as f32 * 0.5) < 0.55);
        let off = out.angle_to(wanted).abs() + p.length() / relief.half * 0.1;
        if open && beach && off < best.0 {
            best = (off, p, out);
        }
    }
    (best.1, best.2)
}

/// Un navire que la vitrine conduit.
#[derive(Component)]
struct Helm {
    spot: Vec2,
    turn: f32,
    speed: f32,
    /// À son ponton.
    moored: bool,
}

/// `ship3` : un navire de la troisième époque ; `quay3` : son ponton.
fn afloat(name: &str) -> Option<(bool, usize)> {
    [("ship", false), ("quay", true)].into_iter().find_map(|(what, quay)| {
        let age = name.strip_prefix(what)?.parse::<usize>().ok()?;
        (1..=6).contains(&age).then(|| (quay, age - 1))
    })
}

fn gesture() -> String {
    option("--geste").unwrap_or("route".into())
}

fn famed(name: Option<&str>) -> Option<Fame> {
    Fame::ALL.into_iter().find(|fame| Some(deed(*fame)) == name)
}

fn someone(library: &Library, what: &str, (light, merry): (bool, bool)) -> Model {
    let (what, age) = what.split_once('@').map_or((what, 0), |(what, n)| (what, n.parse::<u8>().unwrap_or(1).max(1) - 1));
    let mut parts = what.split(':').skip(1);
    let kind = match parts.next() {
        Some("hunter") => Kind::Hunter,
        Some("warrior") => Kind::Warrior,
        _ => Kind::Settler,
    };
    let mut number = || parts.next().and_then(|n| n.parse().ok()).unwrap_or(0);
    let (look, pose) = (number(), number());
    let gear = match parts.next() {
        Some("axe") => Gear::Axe,
        Some("pick") => Gear::Pick,
        Some("hoe") => Gear::Hoe,
        Some("hammer") => Gear::Hammer,
        // Une matière, du nom de ce que l'on en porte.
        Some(name) => Good::ALL.into_iter().find(|g| carried(*g).ends_with(name)).map_or(Gear::Usual, Gear::Load),
        None => Gear::Usual,
    };
    let fame = famed(parts.next());
    person(library, Role { kind, age, look, gear, merry, fame }, pose, light)
}

fn moves(name: Option<&str>) -> beasts::Gait {
    match name {
        Some("graze") => beasts::Gait::Graze,
        Some("walk") => beasts::Gait::Walk,
        Some("run") => beasts::Gait::Run,
        Some("strike") => beasts::Gait::Strike,
        Some("fall") => beasts::Gait::Fall,
        Some("fly") => beasts::Gait::Fly,
        Some("glide") => beasts::Gait::Glide,
        _ => beasts::Gait::Rest,
    }
}

fn mounted(library: &Library, what: &str, light: bool) -> Option<Model> {
    let (what, age) = what.strip_prefix("rider:")?.split_once('@')?;
    let mut parts = what.split(':');
    let land = parts.next()?;
    let ground = Biome::ALL.into_iter().find(|b| format!("{b:?}").eq_ignore_ascii_case(land))?;
    let gait = moves(parts.next());
    let mut number = || parts.next().and_then(|n| n.parse().ok()).unwrap_or(0);
    let (frame, look) = (number(), number());
    let face = (look, famed(parts.next()));
    Some(riders::posed(library, (ground, age.parse::<u8>().ok()?.clamp(1, 6) - 1, face), gait, frame, light))
}

/// Celle d'un chasseur, d'un guerrier, ou de qui monte la bête de ce terrain.
fn sculpture(library: &Library, what: &str, light: bool) -> Option<Model> {
    let (what, age) = what.strip_prefix("statue:")?.split_once('@')?;
    let (fame, who) = what.split_once(':')?;
    let rides = |who: &str| Biome::ALL.into_iter().find(|b| format!("{b:?}").eq_ignore_ascii_case(who));
    let (kind, ground) = match who {
        "hunter" => (Kind::Hunter, Biome::Meadow),
        "warrior" => (Kind::Warrior, Biome::Meadow),
        _ => (Kind::Rider, rides(who)?),
    };
    let age = age.parse::<u8>().ok()?.clamp(1, 6) - 1;
    Some(statue::sculpted(library, (famed(Some(fame))?, kind, age, ground), 0, light))
}

/// `None` si ce n'est pas une bête entière : ses pièces se montrent aussi, sous leur propre nom.
fn creature(library: &Library, what: &str, light: bool) -> Option<Model> {
    let mut parts = what.strip_prefix("beast:")?.split(':');
    let animal = parts.next()?;
    let who = Beast::ALL.into_iter().find(|b| format!("{b:?}").eq_ignore_ascii_case(animal))?;
    let look = parts.next().map_or(Some(0), |n| n.parse().ok())?;
    let gait = moves(parts.next());
    Some(beast(library, who, look, gait, parts.next().and_then(|n| n.parse().ok()).unwrap_or(0), light))
}

fn whole(library: &Library, name: &str, light: bool) -> Option<Model> {
    creature(library, name, light).or_else(|| mounted(library, name, light)).or_else(|| sculpture(library, name, light))
}

#[allow(clippy::too_many_arguments)]
fn show(
    mut commands: Commands,
    names: Res<Vitrine>,
    mut isle: ResMut<Isle>,
    mut session: ResMut<Session>,
    (library, paints, noel): (Res<Library>, Res<Paints>, Res<Noel>),
    (mut meshes, mut rigs, mut fleet): (ResMut<Assets<Mesh>>, ResMut<Rigs>, ResMut<ships::Rigs>),
    mut eye: ResMut<Eye>,
    mut quit: MessageWriter<AppExit>,
    (mut frames, mut middle): (Local<u32>, Local<Option<Vec2>>),
    mut panels: Query<&mut Visibility, (With<Node>, Without<ChildOf>)>,
) {
    if let Some(seed) = option("--ile").filter(|seed| isle.wanted.seed != *seed) {
        isle.wanted.seed = seed;
    }
    let (Some(map), Some(relief)) = (isle.ready(), &isle.relief) else { return };
    *frames += 1;
    let turn = number("--tourne", 0.0).to_radians();
    let wet = names.0.split_whitespace().any(|name| afloat(name).is_some());
    let middle = *middle.get_or_insert_with(|| if wet { strand(relief, Vec2::from_angle(turn).yx()).0 } else { clearing(map) });
    let light = number("--loin", 9.0) > DETAIL;
    let film = number("--film", 0.0) as u32;
    // Les panneaux arrivent quand leurs portraits sont prêts : on les cache jusqu'au bout.
    panels.iter_mut().for_each(|mut v| *v = Visibility::Hidden);
    match *frames {
        1 => {
            let mut map = GameMap::clone(map);
            map.setup.rules.fog = Fog::Clear;
            session.solo(Arc::new(map));
        }
        2 => session.play.iter_mut().for_each(|play| play.skip(number("--saute", 0.0))),
        3 => {
            let names: Vec<&str> = names.0.split_whitespace().collect();
            let gap = number("--ecart", 2.6);
            let across = number("--rang", (names.len() as f32).sqrt().ceil().max(1.0)) as usize;
            let team = TEAMS[number("--teinte", 0.0) as usize % TEAMS.len()];
            if wet {
                let (foot, out) = strand(relief, Vec2::from_angle(turn).yx());
                let far = vec2(gap.max(4.5), 0.0);
                for (k, (quay, age)) in names.iter().filter_map(|name| afloat(name)).enumerate() {
                    // Chaque ponton a sa place le long de la plage ; un navire seul va au large, dans la direction demandée.
                    let rank = names.iter().filter(|n| afloat(n).is_some_and(|(q, a)| q && a < age)).count() as f32;
                    let docked = names.contains(&format!("quay{}", age + 1).as_str());
                    let shore = strand(relief, out).0 + out.perp() * far.x * rank;
                    let land = shore + out * relief.coast(shore);
                    let way = if docked || quay { out.x.atan2(out.y) } else { turn };
                    let side = Vec2::from_angle(-way);
                    let berth = ships::berth(age);
                    let spot = match (quay, docked) {
                        (true, _) => land,
                        (false, true) => land + side * berth.x + out * berth.y,
                        (false, false) => {
                            let (i, j) = ((k % across) as f32 - (across as f32 - 1.0) / 2.0, (k / across) as f32);
                            foot + out * number("--large", 7.0) + side * i * gap - out * j * gap
                        }
                    };
                    let at = Transform::from_xyz(spot.x, 0.0, spot.y).with_rotation(Quat::from_rotation_y(way));
                    if gesture() == "photo" {
                        let model = if quay { ships::quay(&library, age) } else { ships::whole(&library, age) };
                        let look = piece(&paints, meshes.add(model.mesh()), team, SKINS[0]);
                        commands.spawn((look, at.with_scale(Vec3::splat(SIZE))));
                        continue;
                    }
                    let voyage = if quay {
                        Voyage::quay(age, k as u32)
                    } else {
                        Voyage::new(age, k as u32).with_load(gesture() != "vide")
                    };
                    let kit = (&*library, &mut *meshes, &*paints);
                    let e = ships::spawn(&mut commands, kit, &mut fleet, (voyage, light), team, at);
                    commands.entity(e).insert(Helm { spot, turn: way, speed: 0.0, moored: docked || quay });
                }
                return;
            }
            for (k, name) in names.iter().enumerate() {
                let (i, j) = ((k % across) as f32, (k / across) as f32);
                let at = middle + (vec2(i, j) - vec2(across as f32 - 1.0, 0.0) / 2.0) * gap;
                let spot = Transform::from_xyz(at.x, relief.height(at), at.y).with_rotation(Quat::from_rotation_y(turn));
                let rig = [("convoy", false), ("engine", true)].into_iter().find_map(|(what, war)| {
                    let age = name.strip_prefix(what)?.parse::<usize>().ok()?;
                    Some((war, age - 1))
                });
                if let Some(of) = rig {
                    let (kit, gait) = ((&*library, &mut *meshes, &*paints), Gait::new(of, k as u32));
                    convoy::spawn(&mut commands, kit, &mut rigs, (gait, light), team, spot);
                    continue;
                }
                let (model, size) = if name.starts_with("person") {
                    (someone(&library, name, (light, noel.on)), 1.0)
                } else if let Some(model) = whole(&library, name, light) {
                    (model, 1.0)
                } else {
                    (library.copy(name), SIZE)
                };
                let mesh = model.mesh();
                info!("{name} : {} triangles", mesh.indices().map_or(0, |i| i.len() / 3));
                let look = piece(&paints, meshes.add(mesh), team, SKINS[k % SKINS.len()]);
                commands.spawn((look, spot.with_scale(Vec3::splat(size))));
            }
        }
        // En mer, c'est `steer` qui mène l'œil, sauf quand rien ne bouge.
        4..60 if !wet || gesture() == "photo" => {
            let far = number("--loin", 9.0);
            (eye.at, eye.to, eye.far, eye.to_far) = (middle, middle, far, far);
        }
        89 => commands.insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_secs_f32(1.0 / FILM))),
        n if n >= 90 && n < 90 + film.max(1) => {
            let name = option("--photo").unwrap_or("vitrine".into());
            snap(&mut commands, &if film > 0 { format!("{name}-{:03}", n - 90) } else { name });
        }
        n if n == 150 + film => {
            quit.write(AppExit::Success);
        }
        _ => {}
    }
}

/// Les convois marchent sur place : arrêtés, lancés, dans un virage, à quai, ou tout cela à la suite en huit secondes.
fn tread(
    (time, beat): (Res<Time<Real>>, Res<TimeUpdateStrategy>),
    mut all: Query<&mut Convoy>,
    mut puffs: Query<&mut Transform, With<Puff>>,
    mut spent: Local<f32>,
) {
    let dt = time.delta_secs().min(0.1);
    // Le compte part avec la première image du film.
    if matches!(*beat, TimeUpdateStrategy::ManualDuration(_)) {
        *spent += dt;
    }
    let what = option("--geste").unwrap_or("route".into());
    let now = match what.as_str() {
        "tour" => ["arret", "route", "route", "virage", "route", "arret", "quai", "quai"][*spent as usize % 8],
        other => other,
    };
    let (speed, gap) = match now {
        "route" => (1.72, 0.0),
        "virage" => (1.72, 0.6),
        _ => (0.0, 0.0),
    };
    for mut convoy in &mut all {
        if now != "chute" || *spent < 0.5 {
            convoy.gait.go(dt, if now == "chute" { 1.72 * dt } else { speed * dt }, gap, now == "quai");
            // Un coup toutes les trois secondes, et le premier au bout d'une.
            let left = (4.0 - *spent % 3.0) % 3.0;
            convoy.gait.shoot(dt, (now == "tir").then_some(gap), (left, 3.0));
        } else if convoy.gait.wreck == 0.0 {
            convoy.gait.wreck = 0.001;
        }
    }
    // C'est le sol qui défile : il emporte ce que l'on a soulevé.
    let back = Quat::from_rotation_y(number("--tourne", 0.0).to_radians()) * Vec3::NEG_Z;
    if !all.is_empty() {
        puffs.iter_mut().for_each(|mut at| at.translation += back * speed * dt);
    }
}

/// Conduit les navires, et l'œil avec eux : seuls, ils font vraiment leur chemin, pour que leur sillage soit le vrai.
fn steer(
    (time, beat): (Res<Time>, Res<TimeUpdateStrategy>),
    mut eye: ResMut<Eye>,
    mut all: Query<(&mut Ship, &mut Helm, &mut Transform)>,
    mut spent: Local<f32>,
) {
    let dt = time.delta_secs().min(0.05);
    if matches!(*beat, TimeUpdateStrategy::ManualDuration(_)) {
        *spent += dt;
    }
    let what = gesture();
    let (mut sum, mut count) = (Vec2::ZERO, 0.0);
    for (mut ship, mut helm, mut at) in &mut all {
        let (goal, rate) = match what.as_str() {
            "quai" | "arret" => (0.0, 0.0),
            "depart" if helm.moored => (if *spent > 0.4 { 1.7 } else { 0.0 }, 0.0),
            "virage" => (1.55, 0.5),
            _ if helm.moored => (0.0, 0.0),
            _ => (1.7, 0.0),
        };
        let quay = ship.voyage.is_quay();
        if what == "chute" && *spent > 0.4 && !quay {
            ship.voyage.founder();
        }
        let goal = if quay { 0.0 } else { goal };
        helm.speed += (goal - helm.speed).clamp(-0.9 * dt, 0.9 * dt);
        if helm.speed.abs() < 1e-4 && goal == 0.0 {
            helm.speed = 0.0;
        }
        helm.turn += rate * dt;
        let gone = helm.speed * dt;
        if !ship.voyage.lost() {
            let way = vec2(helm.turn.sin(), helm.turn.cos());
            helm.spot += way * gone;
            (at.translation.x, at.translation.z) = (helm.spot.x, helm.spot.y);
            at.rotation = Quat::from_rotation_y(helm.turn);
        }
        // On décharge, puis on recharge.
        let busy = what == "quai" && *spent > 0.4;
        let full = if busy { (*spent / (ships::LADING + 1.0)) as u32 % 2 == 1 } else { what != "vide" };
        ship.voyage.go(dt, gone, rate * 1.2, busy, full);
        if !quay {
            (sum, count) = (sum + at.translation.xz(), count + 1.0);
        } else if !matches!(what.as_str(), "route" | "virage" | "chute") {
            (sum, count) = (sum + at.translation.xz() + (at.rotation * Vec3::Z).xz() * 1.1, count + 1.0);
        }
    }
    if count > 0.0 {
        let (to, far) = (sum / count, number("--loin", 9.0));
        (eye.at, eye.to, eye.far, eye.to_far) = (to, to, far, far);
    }
}

impl Plugin for Vitrine {
    fn build(&self, app: &mut App) {
        app.insert_resource(Self(self.0.clone())).add_systems(Update, (show, tread, steer.before(Posed).before(Sailing)));
    }
}
