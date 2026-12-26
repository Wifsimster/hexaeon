//! Les barrages : trente modèles, cinq époques sur six terrains, et ce qui bouge dessus. Ici, on montre ce que dit `Weir`,
//! que les règles remplissent ; on n'y décide rien, et l'on n'y dessine pas l'eau du lac ni celle du lit.
//!
//! Un barrage se pose au milieu d'un gué, à la hauteur de l'eau (y = 0) : sa longueur suit x, d'une rive à l'autre, le lac est
//! du côté de -z, le lit à sec du côté de +z. On passe dessus à la hauteur que donne `crest`.
//!
//! Les pièces portent dans leur nom leur geste et leur pivot, comme celles des convois : `dam:marsh@3/04:gate:-1:0,0,-0.3:0.4:0`.

use std::collections::HashMap;
use std::f32::consts::{PI, TAU};
use std::sync::Arc;

use bevy::prelude::*;
use sim::{Biome, Building, GameMap, Make};

use crate::convoy::{CLOUDY, Joint, Rig, meshed, parts, passed, rest, wave};
use crate::eye::{Eye, Posed};
use crate::game::{Isle, Session};
use crate::hand::facing;
use crate::look::Paints;
use crate::look::lamps::HOME;
use crate::look::library::{Library, Model, SIZE, piece, tag};
use crate::palette::TEAMS;
use crate::puff::{Fluff, Puffs};
use crate::relief::{Relief, dice, place, smooth};
use crate::units::DETAIL;

/// Un barrage tel qu'on doit le montrer à cette image. Posé sur une entité qui a sa place (`Transform`), il se monte seul.
#[derive(Component, Clone, Copy, PartialEq, Debug)]
pub struct Weir {
    /// L'époque, comptée comme celle des bâtiments : 1 pour le bronze, 5 pour les étoiles.
    pub age: u8,
    pub ground: Biome,
    /// 0 : vannes fermées ; 1 : grandes ouvertes. Elles y vont à leur pas, même si cela change d'un coup.
    pub open: f32,
    /// Ce que le lac a monté, de 0 à 1.
    pub fill: f32,
    pub owner: u8,
    /// La part du chantier déjà faite ; à 1, il est fini.
    pub built: f32,
}

/// La hauteur de la crête au-dessus de l'eau, et jusqu'où elle est plate de part et d'autre du milieu, puis où sa rampe
/// est tout à fait descendue. En tuiles, comme dans `tools/models/dams/kit.ts`.
const CREST: f32 = 0.5;
const FLAT: f32 = 1.26;
const TIP: f32 = 1.78;
const RAMP: f32 = 0.4;
/// La demi-largeur du passage.
pub const PATH: f32 = 0.21 * SIZE;
/// Le fond du lit à sec : c'est là que l'eau tombe quand une vanne commence à s'ouvrir.
const BED: f32 = -0.72;
/// Ce que met une vanne à s'ouvrir, en secondes, et ce que met une roue à prendre ou perdre sa vitesse.
const OPENS: f32 = 2.4;
const GATHERS: f32 = 1.8;
/// Ce que met l'eau à suivre un lac qui monte ou se vide d'un coup.
const POURS: f32 = 0.9;
/// Les tours d'une roue en une seconde, et ceux d'une goutte d'écume, de la vanne au lit.
const TURNS: f32 = 0.16;
const FALLS: f32 = 1.15;
/// Le temps des vagues reprend à zéro après tant de secondes : chaque geste y fait un nombre entier de tours.
const ROUND: f32 = 1000.0;

/// La hauteur où l'on marche sur un barrage, au-dessus de l'eau du lac, à `p` de son milieu : `x` d'une rive à l'autre, `y`
/// vers l'aval, en unités du monde. La même à toutes les époques et sur tous les terrains : une rampe descend à chaque bout,
/// et là où le sol est plus haut, c'est lui que l'on suit.
pub fn crest(p: Vec2) -> f32 {
    (CREST - RAMP * smooth(FLAT, TIP, p.x.abs() / SIZE)) * SIZE
}

/// Un barrage sur lequel on passe : où il est, et son angle.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Deck {
    pub at: Vec2,
    pub turn: f32,
}

impl Deck {
    pub fn of(map: &GameMap, b: &Building) -> Self {
        Self { at: place(map, b.x, b.z), turn: facing(b.turn) }
    }

    /// Ce qui pousse là gênerait : le barrage y est, ou l'on a creusé à son pied.
    pub fn covers(&self, p: Vec2) -> bool {
        let q = self.local(p).abs() / SIZE;
        q.x < TIP + 0.1 && q.y < 0.75
    }

    /// Vu depuis son milieu : `x` d'une rive à l'autre, `y` vers l'aval.
    fn local(&self, p: Vec2) -> Vec2 {
        Vec2::from_angle(self.turn).rotate(p - self.at)
    }

    /// Tout le gué mène au passage : on s'y resserre en approchant.
    pub fn funnel(&self, p: Vec2) -> Vec2 {
        let q = self.local(p);
        let far = q.abs() / SIZE;
        let grip = smooth(TIP + 0.55, TIP - 0.25, far.x) * smooth(1.15, 0.75, far.y);
        if grip == 0.0 {
            return p;
        }
        let room = PATH * 0.7;
        let to = vec2(q.x, q.y + (room * (q.y / room).tanh() - q.y) * grip);
        self.at + Vec2::from_angle(-self.turn).rotate(to)
    }

    /// La hauteur où l'on y marche, là où il y a de quoi marcher. `ground` : le sol, ou l'eau.
    pub fn floor(&self, p: Vec2, ground: f32) -> f32 {
        let q = self.local(p);
        let on = smooth(TIP + 0.12, TIP, q.x.abs() / SIZE) * smooth(PATH + 0.22, PATH + 0.06, q.y.abs());
        ground.max(ground.lerp(crest(q), on))
    }
}

/// Ceux que l'on voit, finis ou que l'on refait par-dessus.
fn span(mut session: ResMut<Session>, mut isle: ResMut<Isle>) {
    let Some(play) = &mut session.bypass_change_detection().play else { return };
    let up = play.buildings().filter(|b| b.make == Make::Dam && b.done());
    let decks: Vec<Deck> = up.map(|b| Deck::of(&play.world.map, b)).collect();
    if let Some(relief) = isle.relief.as_ref().filter(|r| r.decks != decks) {
        let mut relief = Relief::clone(relief);
        relief.decks.clone_from(&decks);
        isle.relief = Some(Arc::new(relief));
    }
    play.decks = decks;
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Way {
    /// Ce qui ne bouge pas.
    Still,
    /// Une vanne, qui se lève de `much`.
    Gate,
    /// La corde ou la chaîne qui la tient, plus courte de `much` une fois levée.
    Cord,
    /// Une porte d'écluse, qui tourne de `much` autour de son gond.
    Leaf,
    /// Une roue à eau, dans le plan du barrage : `much` tours quand les autres en font un.
    Wheel,
    /// Une turbine, debout.
    Fan,
    /// Un treuil couché le long du barrage, et un volant qui regarde l'aval : `much` tours pour ouvrir.
    Winch,
    Crank,
    /// Une bande du voile de lumière, qui descend de `much`, celles des bords après celles du milieu.
    Veil,
    /// Une lueur qui court le long du voile, sur `much`.
    Gleam,
    /// L'eau qui sort d'une vanne ouverte, depuis le bord où elle bascule.
    Jet,
    /// Une goutte d'écume qui tombe avec elle, `much` plus loin.
    Drop,
    /// Le bouillon au pied d'un jet large de `much`.
    Boil,
    /// Le filet qui nourrit la roue tant que le lac est plein.
    Spill,
    /// Ce qui flotte.
    Bob,
}

const WAYS: [(&str, Way); 15] = [
    ("still", Way::Still),
    ("gate", Way::Gate),
    ("cord", Way::Cord),
    ("leaf", Way::Leaf),
    ("wheel", Way::Wheel),
    ("fan", Way::Fan),
    ("winch", Way::Winch),
    ("crank", Way::Crank),
    ("veil", Way::Veil),
    ("gleam", Way::Gleam),
    ("jet", Way::Jet),
    ("drop", Way::Drop),
    ("boil", Way::Boil),
    ("spill", Way::Spill),
    ("bob", Way::Bob),
];

/// Le modèle à montrer : `site1:dam:marsh@3`, `site2:dam:marsh@3`, puis `dam:marsh@3`.
fn named(age: u8, ground: Biome, built: f32) -> String {
    let step = if built < 0.5 {
        "site1:"
    } else if built < 1.0 {
        "site2:"
    } else {
        ""
    };
    format!("{step}dam:{}@{}", format!("{ground:?}").to_lowercase(), age.clamp(1, 5) + 1)
}

/// Un barrage fini, vannes fermées, d'un bloc : pour son portrait, son ombre avant de bâtir, ou ses ruines.
pub fn whole(library: &Library, age: u8, ground: Biome, light: bool) -> Model {
    stood(library, (age, ground), light, &Flow::default())
}

/// Le même, vannes grandes ouvertes, et l'eau qui en tombe.
pub fn opened(library: &Library, age: u8, ground: Biome) -> Model {
    stood(library, (age, ground), false, &Flow { open: 1.0, gush: 1.0, ..default() })
}

fn stood(library: &Library, (age, ground): (u8, Biome), light: bool, flow: &Flow) -> Model {
    let mut model = Model::default();
    for (name, joint) in parts(library, &named(age, ground, 1.0), light, &WAYS) {
        let at = Transform::from_translation(joint.at) * flow.pose(&joint);
        if at.scale.min_element() > 0.0 {
            model.add(&library.copy(&name), at, None);
        }
    }
    model
}

/// Celui que `town` appelle `make:dam.marsh@3`, ou `make:dam.marsh@3~` de loin.
pub fn portrait(library: &Library, name: &str) -> Option<Model> {
    let (light, name) = name.strip_suffix('~').map_or((false, name), |name| (true, name));
    let (ground, age) = name.strip_prefix("make:dam")?.split_once('@')?;
    let ground = ground.strip_prefix('.').unwrap_or("meadow");
    let ground = Biome::ALL.into_iter().find(|g| format!("{g:?}").eq_ignore_ascii_case(ground))?;
    Some(whole(library, age.parse::<u8>().ok()?.checked_sub(1)?, ground, light))
}

/// Où en sont ses vannes et ses roues.
#[derive(Clone, Copy, PartialEq, Debug, Default)]
struct Flow {
    open: f32,
    /// Combien l'eau passe, une fois la vanne ouverte.
    gush: f32,
    /// L'élan des roues, de 0 à 1, et leurs tours.
    push: f32,
    spin: f32,
    /// Le temps qui passe.
    time: f32,
}

impl Flow {
    /// Tel qu'il est depuis toujours : rien ne s'ouvre parce qu'on vient de le voir.
    fn settled(weir: &Weir) -> Self {
        let mut flow = Self { open: weir.open.clamp(0.0, 1.0), ..default() };
        flow.gush = flow.runs(weir);
        flow.push = flow.drives(weir);
        flow
    }

    /// Un lac vide laisse encore passer sa rivière.
    fn runs(&self, weir: &Weir) -> f32 {
        smooth(0.04, 0.7, self.open) * (0.62 + 0.38 * weir.fill.clamp(0.0, 1.0))
    }

    /// La roue tourne quand le lac est assez haut pour elle, ou quand l'eau passe.
    fn drives(&self, weir: &Weir) -> f32 {
        if weir.built < 1.0 { 0.0 } else { smooth(0.3, 0.75, weir.fill).max(smooth(0.1, 0.6, self.open)) }
    }

    fn go(&mut self, dt: f32, weir: &Weir) {
        let step = dt / OPENS;
        self.open += (weir.open.clamp(0.0, 1.0) - self.open).clamp(-step, step);
        self.gush += (self.runs(weir) - self.gush).clamp(-dt / POURS, dt / POURS);
        let push = self.drives(weir);
        self.push += (push - self.push).clamp(-dt / GATHERS, dt / GATHERS);
        self.spin = (self.spin + self.push * TURNS * dt).rem_euclid(ROUND);
        self.time = (self.time + dt).rem_euclid(ROUND);
    }

    /// Où en est le bouillon : au fond du lit d'abord, puis il monte avec la rivière qui revient.
    fn tail(&self) -> f32 {
        BED * (1.0 - smooth(0.25, 1.0, self.open)) + 0.02
    }

    /// Le geste d'une pièce, depuis sa place au repos.
    fn pose(&self, joint: &Joint<Way>) -> Transform {
        let Joint { way, much, when, at, .. } = *joint;
        let open = smooth(0.0, 1.0, self.open);
        match way {
            Way::Still => Transform::IDENTITY,
            Way::Gate => Transform::from_translation(Vec3::Y * much * open),
            Way::Cord => Transform::from_scale(vec3(1.0, 1.0 - much * open, 1.0)),
            Way::Leaf => Transform::from_rotation(Quat::from_rotation_y(much * open)),
            Way::Wheel => Transform::from_rotation(Quat::from_rotation_z((self.spin * much).fract() * TAU)),
            Way::Fan => Transform::from_rotation(Quat::from_rotation_y((self.spin * much).fract() * TAU)),
            Way::Winch => Transform::from_rotation(Quat::from_rotation_x(much * open * TAU)),
            Way::Crank => Transform::from_rotation(Quat::from_rotation_z(much * open * TAU)),
            Way::Veil => Transform::from_translation(Vec3::NEG_Y * much * self.sunk(when)),
            Way::Gleam => {
                let t = (self.time * 0.11 + when).fract();
                let shown = (t * PI).sin().powf(0.6) * (1.0 - self.sunk(0.5));
                Transform::from_translation(Vec3::NEG_Y * much * t).with_scale(vec3(1.0, shown.max(0.0), 1.0))
            }
            Way::Jet => {
                // Une vanne à peine levée laisse passer une lame mince, qui n'atteint pas le fond tout de suite.
                let (wide, deep) = (0.55 + 0.45 * self.gush, smooth(0.0, 0.45, self.gush));
                let beat = 1.0 + 0.035 * wave(self.time * 1.7 + when);
                Transform::from_scale(vec3(wide, deep, (0.45 + 0.55 * self.gush) * beat) * smooth(0.0, 0.12, self.gush))
            }
            Way::Drop => {
                let t = (self.time * FALLS + when).fract();
                let fall = (self.tail() - at.y) * t * t;
                let size = self.gush * smooth(0.0, 0.15, t) * (1.0 - smooth(0.85, 1.0, t));
                Transform::from_xyz(0.0, fall, much * t * (0.45 + 0.55 * self.gush))
                    .with_rotation(Quat::from_rotation_x(self.time * 5.0 + when * TAU))
                    .with_scale(Vec3::splat(size))
            }
            Way::Boil => {
                let beat = 1.0 + 0.1 * wave(self.time * 0.9 + when);
                Transform::from_xyz(0.0, self.tail() - at.y, 0.0)
                    .with_rotation(Quat::from_rotation_y(wave(self.time * 0.2 + when) * 0.5))
                    .with_scale(vec3(beat, 0.8 + 0.4 * beat, beat) * self.gush)
            }
            Way::Spill => {
                Transform::from_scale(vec3(0.4 + 0.6 * self.push, 1.0, 0.4 + 0.6 * self.push) * smooth(0.0, 0.2, self.push))
            }
            Way::Bob => Transform::from_translation(Vec3::Y * much * wave(self.time * 0.21 + when))
                .with_rotation(Quat::from_rotation_z(much * 0.6 * wave(self.time * 0.17 + when))),
        }
    }

    /// Jusqu'où est descendue une bande du voile ; `when` va du milieu (0) aux bords (1).
    fn sunk(&self, when: f32) -> f32 {
        smooth(0.0, 0.6, self.open - when * 0.4)
    }

    /// Une pièce réduite à rien ne se dessine pas.
    fn shows(&self, way: Way) -> bool {
        match way {
            Way::Jet | Way::Drop | Way::Boil => self.gush > 0.01,
            Way::Spill => self.push > 0.01,
            Way::Gleam => self.open < 0.95,
            _ => true,
        }
    }
}

/// Les pièces déjà lues, par modèle, de près et de loin.
#[derive(Resource, Default)]
struct Rigs(HashMap<(String, bool), Rig<Way>>);

/// Un barrage monté.
#[derive(Component)]
struct Works {
    name: String,
    light: bool,
    flow: Flow,
    rig: Rig<Way>,
    pieces: Vec<Entity>,
}

/// Fini, ses vitres s'allument le soir ; un chantier reste éteint.
fn dye(weir: &Weir) -> (u32, u32) {
    (TEAMS[usize::from(weir.owner)], if weir.built < 1.0 { 0xff_ffff } else { HOME })
}

type Seen<'a> = (Entity, Ref<'a, Weir>, Option<&'a mut Works>);

/// Monte ce qui vient d'arriver, remonte ce qui a changé d'âge ou de chantier, allège ce que l'on voit de loin.
fn build(
    mut commands: Commands,
    (eye, paints): (Res<Eye>, Res<Paints>),
    (library, mut rigs, mut meshes): (Res<Library>, ResMut<Rigs>, ResMut<Assets<Mesh>>),
    mut all: Query<Seen>,
    mut look: Query<(&mut Mesh3d, &mut bevy::mesh::MeshTag)>,
) {
    let light = eye.far > DETAIL;
    for (e, weir, works) in &mut all {
        let settled = works.as_ref().is_some_and(|w| w.light == light);
        if settled && !weir.is_changed() {
            continue;
        }
        let name = named(weir.age, weir.ground, weir.built);
        let mut rig = |name: &str| {
            let make = || {
                let sited = weir.built < 1.0;
                let still = |name: String| (name, Joint { way: Way::Still, on: None, at: Vec3::ZERO, much: 0.0, when: 0.0 });
                let far = if light { "~" } else { "" };
                let all = if sited { vec![still(format!("{name}{far}"))] } else { parts(&library, name, light, &WAYS) };
                meshed(all, &library, &mut meshes)
            };
            rigs.0.entry((name.into(), light)).or_insert_with(make).clone()
        };
        let (team, coat) = dye(&weir);
        match works {
            Some(mut works) if works.name == name => {
                if works.light != light {
                    (works.light, works.rig) = (light, rig(&name));
                }
                for (e, (_, mesh)) in works.pieces.iter().zip(works.rig.iter()) {
                    if let Ok((mut shape, mut dye)) = look.get_mut(*e) {
                        shape.set_if_neq(Mesh3d(mesh.clone()));
                        dye.set_if_neq(tag(team, coat));
                    }
                }
            }
            old => {
                let rig = rig(&name);
                let flow = old.as_ref().map_or_else(|| Flow::settled(&weir), |w| w.flow);
                old.iter().flat_map(|w| &w.pieces).for_each(|e| commands.entity(*e).despawn());
                let pieces = rig.iter().map(|(joint, mesh)| {
                    let look = piece(&paints, mesh.clone(), team, coat);
                    commands.spawn((look, rest(&rig, joint) * flow.pose(joint), ChildOf(e))).id()
                });
                let pieces = pieces.collect();
                commands.entity(e).insert((Works { name, light, flow, rig, pieces }, Visibility::default()));
            }
        }
    }
}

/// Fait tourner et couler. Tout suit `Time` : une partie arrêtée ne laisse rien bouger.
fn run(
    mut commands: Commands,
    time: Res<Time>,
    (eye, puffs): (Res<Eye>, Res<Puffs>),
    mut all: Query<(Entity, &Weir, &mut Works, &GlobalTransform)>,
    mut places: Query<(&mut Transform, &mut Visibility), Without<Works>>,
) {
    let dt = time.delta_secs().min(0.05);
    if dt == 0.0 {
        return;
    }
    for (e, weir, mut works, here) in &mut all {
        let was = works.flow;
        works.flow.go(dt, weir);
        let flow = works.flow;
        for ((joint, _), e) in works.rig.iter().zip(&works.pieces) {
            if joint.way == Way::Still {
                continue;
            }
            let Ok((mut at, mut shown)) = places.get_mut(*e) else { continue };
            let seen = flow.shows(joint.way);
            shown.set_if_neq(if seen { Visibility::Inherited } else { Visibility::Hidden });
            if seen {
                at.set_if_neq(rest(&works.rig, joint) * flow.pose(joint));
            }
        }
        if flow.gush < 0.2 || eye.far > CLOUDY {
            continue;
        }
        // Les embruns, au pied de chaque jet, sur toute sa largeur.
        for (k, (joint, _)) in works.rig.iter().enumerate().filter(|(_, (j, _))| j.way == Way::Boil) {
            let beat = |t: f32| t * (0.8 + 4.0 * joint.much) + dice(k as u32) + joint.when;
            if passed(beat(was.time), beat(flow.time)) {
                let any = |n: u32| dice(e.to_bits() as u32 ^ (flow.time * 60.0) as u32 ^ (k as u32) << 9 ^ n << 17) - 0.5;
                let from = vec3(joint.at.x + any(1) * joint.much, flow.tail() + 0.05, joint.at.z + any(2) * 0.1);
                let push = here.rotation() * vec3(any(3) * 0.5, 0.5 + any(4) * 0.3, 0.35 + any(5) * 0.3);
                puffs.one(&mut commands, Fluff::White, here.transform_point(from), push, (0.13 + 0.1 * flow.gush, 0.8));
            }
        }
    }
}

pub struct DamPlugin;

impl Plugin for DamPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Rigs>().add_systems(Update, (span.before(Posed), (build, run).chain().after(Posed)));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DT: f32 = 1.0 / 60.0;
    /// Plus haut, un feuillage peut déborder un peu sur le chemin.
    const ROOM: f32 = CREST + 0.72;

    /// Les trente : cinq époques, du bronze aux étoiles, sur six terrains.
    fn every() -> impl Iterator<Item = (u8, Biome)> {
        (1..=5).flat_map(|age| Biome::ALL.into_iter().map(move |ground| (age, ground)))
    }

    fn weir((age, ground): (u8, Biome)) -> Weir {
        Weir { age, ground, open: 0.0, fill: 1.0, owner: 0, built: 1.0 }
    }

    /// Les triangles de toutes les pièces à cet instant, avec leur geste, en tuiles.
    fn placed(library: &Library, of: (u8, Biome), flow: &Flow) -> Vec<(Way, Vec<[Vec3; 3]>)> {
        let all = parts(library, &named(of.0, of.1, 1.0), false, &WAYS);
        let at = |j: &Joint<Way>| Transform::from_translation(j.at) * flow.pose(j);
        let faces = |name, j| library.copy(name).faces().map(|f| f.map(|p| at(j).transform_point(p))).collect();
        all.iter().map(|(name, j)| (j.way, faces(name, j))).collect()
    }

    /// La hauteur d'un triangle à la verticale de `p`, s'il y passe.
    fn height([a, b, c]: &[Vec3; 3], p: Vec2) -> Option<f32> {
        let side = |a: &Vec3, b: &Vec3| (b.xz() - a.xz()).perp_dot(p - a.xz());
        let [u, v, w] = [side(b, c), side(c, a), side(a, b)];
        let all = u + v + w;
        let within = all.abs() > 1e-9 && [u, v, w].iter().all(|s| s / all >= 0.0);
        within.then(|| (u * a.y + v * b.y + w * c.y) / all)
    }

    #[test]
    fn thirty_dams_and_their_sites_are_there_near_and_far() {
        let library = Library::default();
        let (mut count, mut used) = (0, Vec::new());
        for of in every() {
            let (near, far) = [false, true].map(|light| parts(&library, &named(of.0, of.1, 1.0), light, &WAYS)).into();
            assert!(near.len() > 5, "{of:?} : {} pièces", near.len());
            assert!(near.iter().map(|(_, j)| j).eq(far.iter().map(|(_, j)| j)), "{of:?} : pas les mêmes pièces de loin");
            // Aucune ne suit une autre qui bouge : elles sont toutes posées sur le barrage lui-même.
            assert!(near.iter().all(|(_, j)| j.on.is_none_or(|k| near[k].1.way == Way::Still)), "{of:?}");
            // Partout, une vanne à ouvrir et l'eau qui en sort.
            let has = |ways: &[Way]| near.iter().any(|(_, j)| ways.contains(&j.way));
            assert!(has(&[Way::Gate, Way::Leaf, Way::Veil]) && has(&[Way::Jet]) && has(&[Way::Boil]), "{of:?}");
            used.extend(near.iter().map(|(_, j)| j.way));
            for built in [0.0, 0.6] {
                let name = named(of.0, of.1, built);
                assert!(library.has(&name) && library.has(&format!("{name}~")), "{name}");
            }
            count += 1;
        }
        assert_eq!(count, 30);
        assert!(WAYS.iter().all(|(name, way)| used.contains(way) || panic!("aucune pièce ne fait « {name} »")));
    }

    #[test]
    fn dams_stay_light() {
        let library = Library::default();
        let mut count = 0;
        for of in every() {
            for (light, most) in [(false, 9000), (true, 5000)] {
                let all: usize = parts(&library, &named(of.0, of.1, 1.0), light, &WAYS)
                    .iter()
                    .map(|(name, _)| library.copy(name).faces().count())
                    .sum();
                assert!((600..=most).contains(&all), "{of:?}, de loin {light} : {all} triangles");
                for built in [0.0, 0.6] {
                    let name = format!("{}{}", named(of.0, of.1, built), if light { "~" } else { "" });
                    let all = library.copy(&name).faces().count();
                    assert!((200..=most).contains(&all), "{name} : {all} triangles");
                }
                count += 1;
            }
        }
        assert_eq!(count, 60);
    }

    /// On passe sur la crête à toute heure, vannes ouvertes ou fermées : rien ne dépasse du chemin, et rien n'y manque.
    #[test]
    fn nothing_stands_on_the_way_across() {
        let library = Library::default();
        let mut count = 0;
        for of in every() {
            for open in [0.0, 0.25, 0.5, 0.75, 1.0] {
                let now = Weir { open, ..weir(of) };
                let mut flow = Flow::settled(&now);
                for _ in 0..4 {
                    flow.go(1.3, &now);
                    count += 1;
                    let all = placed(&library, of, &flow);
                    for (way, faces) in &all {
                        for p in faces.iter().flatten().filter(|p| p.z.abs() < 0.208 && p.x.abs() < FLAT && p.y < ROOM) {
                            assert!(p.y < CREST + 0.035, "{of:?}, ouvert {open} : {way:?} barre la crête en {p}");
                        }
                    }
                    if open > 0.0 {
                        continue;
                    }
                    // Un pied posé n'importe où trouve le sol à la bonne hauteur ; il enjambe les joints entre deux dalles.
                    let low = |f: &&[Vec3; 3]| f.iter().any(|p| (p.y - CREST).abs() < 0.2 && p.z.abs() < 0.6);
                    let ground: Vec<_> = all.iter().flat_map(|(_, faces)| faces).filter(low).collect();
                    let floor = |x: f32, z: f32| {
                        let under = ground.iter().filter_map(|f| height(f, vec2(x, z)));
                        under.filter(|y| *y < ROOM).fold(f32::MIN, f32::max)
                    };
                    for x in (-24..=24).map(|k| k as f32 / 24.0 * (FLAT - 0.02)) {
                        for z in [-0.2, 0.0, 0.2] {
                            let y = [-0.02, 0.0, 0.02].map(|by| floor(x + by, z)).into_iter().fold(f32::MIN, f32::max);
                            assert!((y - CREST).abs() < 0.035, "{of:?} : sol à {y} en ({x}, {z})");
                        }
                    }
                }
            }
        }
        assert_eq!(count, 30 * 5 * 4);
    }

    /// Il tient dans le gué : ni trop large pour ses voisins, ni trop court pour les rives, et sa face aval va au fond.
    #[test]
    fn a_dam_spans_the_ford_and_reaches_the_bed() {
        let library = Library::default();
        let mut count = 0;
        for of in every() {
            let all = whole(&library, of.0, of.1, false);
            let (low, high) = all.points().fold((Vec3::MAX, Vec3::MIN), |(a, b), p| (a.min(p), b.max(p)));
            assert!(low.x < -1.5 && high.x > 1.5 && low.x > -2.0 && high.x < 2.0, "{of:?} : {low} {high}");
            assert!(low.z > -0.72 && high.z < 0.72, "{of:?} : {low} {high}");
            assert!(low.y < -0.7 && high.y < 2.2, "{of:?} : {low} {high}");
            count += 1;
        }
        assert_eq!(count, 30);
    }

    #[test]
    fn gates_follow_and_nothing_jumps() {
        let library = Library::default();
        let mut count = 0;
        for of in every() {
            let rig = parts(&library, &named(of.0, of.1, 1.0), true, &WAYS);
            let mut now = weir(of);
            let mut flow = Flow::settled(&now);
            let place = |flow: &Flow| rig.iter().map(|(_, j)| flow.pose(j)).collect::<Vec<_>>();
            let mut last = place(&flow);
            for k in 0..900 {
                now.open = if (200..600).contains(&k) { 1.0 } else { 0.0 };
                now.fill = if k > 400 { 0.2 } else { 1.0 };
                flow.go(DT, &now);
                let next = place(&flow);
                for ((name, j), (a, b)) in rig.iter().zip(last.iter().zip(&next)) {
                    assert!(b.is_finite(), "{name}");
                    // Une goutte et une lueur repartent d'en haut : là, elles ne se voient pas.
                    if matches!(j.way, Way::Drop | Way::Gleam) {
                        let gone = a.scale.y.min(b.scale.y) < 0.35;
                        assert!(gone || a.translation.distance(b.translation) < 0.06, "{name} saute à l'image {k}");
                        continue;
                    }
                    let far =
                        [Vec3::ZERO, Vec3::X * 0.2, Vec3::Y * 0.2].map(|p| a.transform_point(p).distance(b.transform_point(p)));
                    let far = far.into_iter().fold(0.0, f32::max);
                    assert!(far < 0.06, "{name} saute de {far} à l'image {k}");
                }
                last = next;
                count += 1;
            }
            assert_eq!(flow.open, 0.0);
        }
        assert_eq!(count, 30 * 900);
    }

    #[test]
    fn the_wheel_turns_for_a_full_lake_or_running_water() {
        let spun = |open: f32, fill: f32| {
            let weir = Weir { open, fill, ..weir((2, Biome::Marsh)) };
            let mut flow = Flow::default();
            (0..600).for_each(|_| flow.go(DT, &weir));
            flow.spin
        };
        assert_eq!(spun(0.0, 0.1), 0.0);
        assert!(spun(0.0, 1.0) > 1.0 && spun(1.0, 0.0) > 0.8);
        // Le temps arrêté, rien ne bouge.
        let mut flow = Flow::settled(&weir((2, Biome::Marsh)));
        let was = flow;
        flow.go(0.0, &Weir { open: 1.0, ..weir((2, Biome::Marsh)) });
        assert_eq!((was.spin, was.open), (flow.spin, flow.open));
    }

    #[test]
    fn everyone_on_the_ford_ends_up_on_the_path() {
        let deck = Deck { at: vec2(3.0, -2.0), turn: 0.7 };
        let world = |x: f32, z: f32| deck.at + Vec2::from_angle(-deck.turn).rotate(vec2(x, z));
        for k in 0..9 {
            let side = (k as f32 / 4.0 - 1.0) * 0.95;
            let p = deck.funnel(world(0.0, side));
            assert!(deck.local(p).y.abs() < PATH && deck.floor(p, 0.0) > CREST * SIZE - 0.01, "{side}");
            // De la rive au milieu, sans jamais sauter.
            let walk: Vec<Vec2> = (0..200).map(|k| deck.funnel(world(k as f32 * 0.02 - 4.0, side))).collect();
            assert!(walk.windows(2).all(|w| w[0].distance(w[1]) < 0.06), "{side}");
        }
        let away = world(0.0, 2.0);
        assert_eq!((deck.funnel(away), deck.floor(away, -0.4)), (away, -0.4));
    }

    #[test]
    fn the_crest_is_flat_then_goes_down_to_the_bank() {
        let at = |x: f32| crest(vec2(x, 0.1));
        assert!((at(0.0) - 0.7).abs() < 1e-6 && (at(1.7) - 0.7).abs() < 1e-6);
        assert!((1..60).all(|k| at(k as f32 * 0.05) >= at((k + 1) as f32 * 0.05) && at(k as f32 * -0.05) == at(k as f32 * 0.05)));
        assert!(at(2.6) < 0.2);
    }
}
