//! Ce qui éclaire la nuit : les lampes le long des routes, les feux, et le seuil des maisons habitées.
//!
//! Une lampe n'est pas une lumière de Bevy : il en faudrait des centaines. Tout ce qui éclaire est noté sur une seule carte vue
//! du dessus, comme les routes ; en chaque point, sa force, sa couleur, et de quel côté elle vient. Le sol, l'herbe et les choses
//! la lisent : voir `lamp_at` dans `common.wesl`.
//!
//! La place d'une lampe ne dépend que de la route : les mêmes à chaque image, et d'une partie reprise à l'autre.

use std::collections::{BTreeMap, HashSet};

use bevy::light::NotShadowCaster;
use bevy::mesh::MeshTag;
use bevy::prelude::*;
use sim::grid::HEX;
use sim::roads::{End, Way};
use sim::terrain::Deposit;
use sim::trails::{BEFORE, MESH};
use sim::{Building, Kind, Make};

use super::library::{Library, SIZE, piece, tag};
use super::night::Night;
use super::streets::{Streets, widest};
use super::veil::{Veil, cell};
use super::{Paints, textures};
use crate::eye::Eye;
use crate::game::{Isle, Play, Session};
use crate::hand::facing;
use crate::relief::{Relief, dice, place, seed_at, smooth, unplace};
use crate::settings::Settings;
use crate::town::{self, burning, radius};
use crate::units::seen;
use crate::{port, statue, trade};

/// D'une lampe à la suivante, dans une rue, puis sur une route qui va au loin. Rien ne tient plus près que cette part-là.
const EVERY: f32 = 3.1;
const FARTHER: f32 = 4.6;
const APART: f32 = 0.72;
/// La première, depuis le bout de la route.
const FIRST: f32 = 1.2;
/// Du bord de la chaussée à son pied, et ce qu'il lui faut autour.
const BESIDE: f32 = 0.11;
const ROOM: f32 = 0.05;
/// Devant une porte, on passe.
const DOOR: f32 = 0.5;
/// Au-delà, elles sont dessinées plus simplement.
const DETAIL: f32 = 20.0;
/// La seconde teinte d'une maison habitée, et celle d'une lampe allumée : presque blanches, seul le shader des choses les
/// reconnaît. Voir aussi `snow::coat`.
pub const HOME: u32 = 0xff_fbff;
/// Celle d'une maison dont le four n'est qu'à moitié chaud, de 0 à 1 : seul le bleu change, d'un seizième à la fois.
fn warm(heat: f32) -> u32 {
    let step = 16 + (heat.clamp(0.0, 1.0) * 15.0).round() as u32;
    (HOME & 0xff_ff00) | ((step * 255 + 15) / 31)
}
const LIT: u32 = 0xf7_ffff;
const WHITE: u32 = 0xff_ffff;
/// Ce que montre le verre allumé d'une lampe, par époque.
const GLASS: [u32; 6] = [WHITE, WHITE, 0xff_a838, 0xff_c458, 0xff_d884, 0xdc_f6ff];
/// Là où brûle la torche, puis le brasero, dans leur modèle ; et la hauteur où flotte la balise.
const HEADS: [Vec3; 2] = [Vec3::new(0.012, 0.44, 0.034), Vec3::new(0.0, 0.385, 0.0)];
const FLOATS: f32 = 0.5;
/// De combien la lumière est en avant du pied, vers la chaussée, en rayons d'hexagone.
const REACHES: [f32; 6] = [0.05, 0.0, 0.24, 0.0, 0.3, 0.0];

/// Une lampe au bord d'une route : son pied, son époque, et l'endroit de la chaussée qu'elle regarde. C'est lui que l'on doit
/// avoir vu pour qu'elle existe.
#[derive(Clone, Copy, PartialEq, Debug)]
struct Stand {
    at: Vec2,
    root: Vec2,
    age: usize,
    /// Le chemin depuis le départ de la route : on les allume de proche en proche.
    far: f32,
    /// Au bord d'une route, ou près d'un foyer.
    road: bool,
}

impl Stand {
    fn same(&self, other: &Self) -> bool {
        self.age == other.age && self.at.distance(other.at) < 0.03
    }
}

/// Là où une lampe n'a rien à faire.
struct Site<'a> {
    /// Chaque bout de route, et sa demi-largeur au plus large.
    legs: Vec<([Vec2; 2], f32)>,
    /// Murs, portes, places, comptoirs, sapins.
    shut: Vec<(Vec2, f32)>,
    /// Au sec, et sur un sol où l'on tient debout.
    dry: &'a dyn Fn(Vec2) -> bool,
}

/// La distance d'un point à un bout de droite.
fn aside(p: Vec2, [a, b]: [Vec2; 2]) -> f32 {
    let t = ((p - a).dot(b - a) / a.distance_squared(b).max(1e-6)).clamp(0.0, 1.0);
    a.lerp(b, t).distance(p)
}

impl Site<'_> {
    fn free(&self, p: Vec2) -> bool {
        let clear = self.shut.iter().all(|(at, r)| at.distance(p) > r + ROOM);
        clear && self.legs.iter().all(|(leg, half)| aside(p, *leg) > half + ROOM) && (self.dry)(p)
    }
}

/// Un point du chemin, à cette distance de son départ, et vers où l'on y va.
fn along(path: &[Vec2], far: f32) -> Option<(Vec2, Vec2)> {
    let mut from = 0.0;
    for w in path.windows(2) {
        let long = w[0].distance(w[1]);
        if (from..=from + long).contains(&far) && long > 0.0 {
            let way = (w[1] - w[0]) / long;
            return Some((w[0] + way * (far - from), way));
        }
        from += long;
    }
    None
}

/// Les lampes de toutes les routes : d'un côté, puis de l'autre. Celles qui se rejoignent ont les mêmes points, donc les mêmes
/// lampes, qui ne comptent qu'une fois.
fn stands(ways: &[Way], mut all: Vec<Stand>, site: &Site, to: impl Fn((i32, i32)) -> Vec2) -> Vec<Stand> {
    let mut ways: Vec<&Way> = ways.iter().filter(|w| w.path.len() > 1).collect();
    ways.sort_by_key(|w| (w.end != End::Street, w.owner, w.from, w.end));
    for w in ways {
        let path: Vec<Vec2> = w.path.iter().map(|p| to(*p)).collect();
        let (long, age) = (path.windows(2).map(|w| w[0].distance(w[1])).sum::<f32>(), usize::from(w.age));
        let every = if w.end == End::Street { EVERY } else { FARTHER };
        let off = widest(age) + BESIDE;
        for k in 0..((long - FIRST) / every).ceil().max(0.0) as usize {
            let far = FIRST + k as f32 * every;
            let side = if k % 2 == 0 { 1.0 } else { -1.0 };
            // S'il n'y a pas la place, en face, ou un peu plus loin.
            let tries = [0.0, 0.5, -0.5, 0.9].into_iter().flat_map(|by| [(side, by), (-side, by)]);
            let found = tries.into_iter().find_map(|(side, by)| {
                let (root, way) = along(&path, far + by)?;
                let at = root + way.perp() * side * off;
                Some(Stand { at, root, age, far: far + by, road: true }).filter(|s| site.free(s.at))
            });
            all.extend(found.filter(|s| all.iter().all(|o| o.at.distance(s.at) > every * APART)));
        }
    }
    all
}

/// Le pas de la porte. Voir `porch` dans `sim::roads`.
fn door(play: &Play, b: &Building) -> Vec2 {
    let turn = facing(b.turn);
    place(&play.world.map, b.x, b.z) + vec2(turn.sin(), turn.cos()) * (radius(b.make) + 0.37)
}

/// Toutes celles de l'île, vues ou non.
fn wanted(play: &Play, relief: &Relief) -> Vec<Stand> {
    let (world, map) = (&play.world, &play.world.map);
    let to = |p: (i32, i32)| place(map, p.0, p.1);
    let mut known = HashSet::new();
    let mut legs = Vec::new();
    for w in &world.roads.ways {
        let fresh = w.path.windows(2).filter(|p| known.insert((p[0], p[1], w.age)));
        legs.extend(fresh.map(|p| ([to(p[0]), to(p[1])], widest(usize::from(w.age)))));
    }
    let mut shut: Vec<(Vec2, f32)> = trade::grounds(play).map(|(_, p, r)| (p, r + 0.2)).collect();
    shut.extend(play.posts.iter().map(|(p, r)| (*p, r + 0.15)));
    shut.extend(statue::all(play).map(|s| (s.at, statue::WIDE + 0.12)));
    for b in &world.buildings {
        shut.push((to((b.x, b.z)), radius(b.make) + Streets::apron(b.make, b.age)));
        shut.push((door(play, b), DOOR));
    }
    let ports: Vec<&Building> = world.buildings.iter().filter(|b| b.harbor.is_some()).collect();
    let dry = |p: Vec2| {
        let (x, z) = unplace(map, p);
        let bare = world.land.cell(x, z).is_some_and(|c| map.terrain.deposit[c] == Deposit::None);
        let flat = relief.coast(p) > 0.2 && relief.way(p)[3] < 0.3 && relief.normal(p).y > 0.75;
        bare && flat && world.land.free(x, z) && !ports.iter().any(|b| port::covers(map, b, p))
    };
    let site = Site { legs, shut, dry: &dry };
    // Autour d'un foyer : trois torches à l'âge de pierre, qui n'a pas de route ; ensuite deux lampes au bord de la place.
    let mut hearths = Vec::new();
    for b in play.buildings().filter(|b| b.make == Make::Hearth && b.done()) {
        let (root, age) = (to((b.x, b.z)), usize::from(b.age));
        let round = if age == 0 { &[-1.0, 1.75, 3.5][..] } else { &[-0.8, 0.8] };
        let away = radius(b.make) + Streets::apron(b.make, b.age) + ROOM + 0.06;
        for a in round.iter().flat_map(|a| [*a, a + 0.25, a - 0.25]) {
            let turn = facing(b.turn) + a;
            let one = Stand { at: root + vec2(turn.sin(), turn.cos()) * away, root, age, far: 0.0, road: false };
            if site.free(one.at) && hearths.iter().all(|o: &Stand| o.at.distance(one.at) > 1.1) {
                hearths.push(one);
            }
        }
    }
    stands(&world.roads.ways, hearths, &site, to)
}

/// Ce qui éclaire : où, jusqu'où, combien, et sa couleur, du feu (0) aux étoiles (1).
#[derive(Clone, Copy, PartialEq, Debug)]
struct Light {
    at: Vec2,
    reach: f32,
    force: f32,
    hue: f32,
}

/// La carte : quatre points par rayon d'hexagone, comme celle des routes. Aux bords, tout est éteint.
fn bake(lights: &[Light], first: Vec2, (w, h): (usize, usize)) -> Vec<u8> {
    let unit = HEX as f32 / MESH as f32 * FINE as f32;
    let mut all = vec![[0.0_f32; 4]; w * h];
    for l in lights {
        let span = |c: f32, most: usize| {
            let at = |d: f32| ((c + d) * unit - 0.5).clamp(0.0, most as f32 - 1.0);
            at(-l.reach).ceil() as usize..=at(l.reach).floor() as usize
        };
        let from = l.at - first;
        for j in span(from.y, h) {
            for i in span(from.x, w) {
                let off = from - (vec2(i as f32, j as f32) + 0.5) / unit;
                let part = off.length_squared() / (l.reach * l.reach);
                if part >= 1.0 {
                    continue;
                }
                // Vive au pied, puis de plus en plus douce, jusqu'à rien.
                let force = l.force * (1.0 - part) * (1.0 - part) / (1.0 + off.length_squared() * 0.55);
                let spot = &mut all[j * w + i];
                let add = [force, force * l.hue, force * off.x, force * off.y];
                spot.iter_mut().zip(add).for_each(|(a, b)| *a += b);
            }
        }
    }
    let side = |v: f32| (128.0 + (v / 3.0).clamp(-1.0, 1.0) * 127.0) as u8;
    let texel = |[force, hue, x, y]: &[f32; 4]| {
        if *force <= 0.0 {
            return [0, 0, 128, 128];
        }
        [(force.min(1.0).sqrt() * 255.0) as u8, (hue / force * 255.0) as u8, side(x / force), side(y / force)]
    };
    all.iter().flat_map(texel).collect()
}

/// Combien de points par maille de sol.
const FINE: usize = 2;

/// Rien n'éclaire.
pub fn unlit() -> Image {
    textures::glow((1, 1), vec![0, 0, 128, 128])
}

/// Une lampe plantée là, et ce qu'elle porte : sa flamme, ou sa balise.
struct Post {
    stand: Stand,
    body: Entity,
    head: Option<Entity>,
    light: bool,
    /// Depuis combien de temps elle est là, et à quel point elle est allumée.
    age: f32,
    lit: f32,
}

#[derive(Resource, Default)]
pub struct Lamps {
    game: u32,
    /// Ce qui a servi à les placer : les routes, les bâtiments, les sapins et les statues.
    from: Option<(u32, Vec<(u32, u8, bool)>, usize)>,
    goal: Vec<Stand>,
    posts: Vec<Post>,
    wait: f32,
    /// Les maisons où plus personne ne dort.
    empty: HashSet<u32>,
    lights: Vec<Light>,
    due: bool,
    /// Sous les guirlandes de Noël. Voir `noel::string`.
    pub strung: Vec<Vec2>,
    /// La lave qui coule : où, jusqu'où elle éclaire, et combien. Voir `lava/toll.rs`.
    pub molten: Vec<(Vec2, f32, f32)>,
    /// La carte vient de changer : `veil::lift` la montre avec les siennes.
    pub fresh: Option<Image>,
}

impl Lamps {
    /// La seconde teinte d'un bâtiment, quand elle n'a rien d'autre à dire : habité, ses vitres s'allument le soir ; et
    /// son four rougeoie d'autant plus que l'on s'en occupe.
    pub fn coat(&self, play: &Play, b: &Building) -> u32 {
        let heat = play.kilns.get(&b.id).map_or(1.0, |heat| *heat);
        match self.from {
            Some(_) if self.lives(b) => warm(heat),
            None if heat < 1.0 && b.done() => warm(heat),
            _ => WHITE,
        }
    }

    /// Un chantier, un champ, une maison en feu ou vide restent éteints.
    fn lives(&self, b: &Building) -> bool {
        b.done() && b.make != Make::Field && burning(b) == 0 && !self.empty.contains(&b.id)
    }

    /// Chaque logement en abrite tant, le foyer d'abord. Du voisin, on ne dit rien de plus que ce que l'on voit.
    fn count(&mut self, play: &Play) {
        let world = &play.world;
        self.empty.clear();
        let mut folk: BTreeMap<u8, usize> = BTreeMap::new();
        for u in world.units.iter().filter(|u| u.hp > 0 && u.dwells()) {
            *folk.entry(u.owner).or_default() += 1;
        }
        for b in world.buildings.iter().filter(|b| play.ours(b.owner) && b.done()) {
            let left = folk.entry(b.owner).or_default();
            if *left == 0 {
                self.empty.insert(b.id);
            }
            *left = left.saturating_sub(b.make.plan().room);
        }
        // Un atelier n'est vide que si le village l'est.
        let gone: HashSet<u8> = world
            .buildings
            .iter()
            .map(|b| b.owner)
            .filter(|o| !world.units.iter().any(|u| u.owner == *o && u.dwells()))
            .collect();
        self.empty.retain(|id| world.building(*id).is_some_and(|b| b.make.plan().room > 0 || gone.contains(&b.owner)));
    }

    fn clear(&mut self, commands: &mut Commands) {
        self.posts.drain(..).for_each(|p| commands.entity(p.body).despawn());
        let shown = !self.lights.is_empty();
        let (strung, molten) = (std::mem::take(&mut self.strung), std::mem::take(&mut self.molten));
        *self = Self { strung, molten, fresh: shown.then(unlit).or(self.fresh.take()), ..default() };
    }
}

/// Le même calcul que dans `thing.wesl` : à quelle heure du soir une maison s'allume.
fn turn(p: Vec2) -> f32 {
    ((p.x * 0.137 + p.y * 0.291).rem_euclid(1.0) * 7.0).fract() * 0.6
}

#[allow(clippy::too_many_arguments)]
fn tend(
    mut commands: Commands,
    (time, real, session, isle, eye): (Res<Time>, Res<Time<Real>>, Res<Session>, Res<Isle>, Res<Eye>),
    (settings, night, veil, paints): (Res<Settings>, Res<Night>, Res<Veil>, Res<Paints>),
    (mut library, mut meshes): (ResMut<Library>, ResMut<Assets<Mesh>>),
    mut lamps: ResMut<Lamps>,
    mut shown: Query<(&mut Transform, &mut MeshTag, &mut Mesh3d)>,
) {
    let lamps = &mut *lamps;
    let (Some(play), Some(relief), true) = (&session.play, &isle.relief, settings.night) else {
        if lamps.from.is_some() {
            lamps.clear(&mut commands);
        }
        return;
    };
    if lamps.game != session.games {
        lamps.clear(&mut commands);
        lamps.game = session.games;
    }
    let dt = time.delta_secs();
    lamps.wait -= dt;
    let sees = |p: Vec2| veil.at(cell(play, p)).is_some_and(|(now, _)| now > 0.5);
    if lamps.wait <= 0.0 || lamps.from.is_none() {
        lamps.wait = 0.3;
        lamps.count(play);
        let built = play.world.buildings.iter().map(|b| (b.id, b.age, b.done())).collect();
        let from = Some((play.world.roads.version, built, play.posts.len() + statue::all(play).count()));
        if from != lamps.from {
            (lamps.from, lamps.goal) = (from, wanted(play, relief));
        }
        // Ce qui change dans la brume se découvre en y revenant, comme les routes.
        let gone = |p: &Post| sees(p.stand.root) && !lamps.goal.iter().any(|s| s.same(&p.stand));
        for p in lamps.posts.extract_if(.., |p| gone(p)) {
            commands.entity(p.body).despawn();
        }
        let light = eye.far > DETAIL;
        for s in &lamps.goal {
            let open = !s.road || veil.streets.edge(s.root) < 0.0;
            if !open || !sees(s.root) || lamps.posts.iter().any(|p| p.stand.same(s)) {
                continue;
            }
            let far = if light { "~" } else { "" };
            let mesh = library.mesh(&format!("lamp:{}{far}", s.age + 1), &mut meshes);
            let toward = s.root - s.at;
            let at = Transform::from_xyz(s.at.x, relief.floor(s.at) - 0.02, s.at.y)
                .with_rotation(Quat::from_rotation_y(toward.x.atan2(toward.y)))
                .with_scale(Vec3::splat(0.001));
            let body = commands.spawn((piece(&paints, mesh, GLASS[s.age], WHITE), at)).id();
            let mut hold = |name: &str, at: Transform| {
                let look = piece(&paints, library.mesh(name, &mut meshes), GLASS[s.age], WHITE);
                commands.spawn((look, at, NotShadowCaster, ChildOf(body))).id()
            };
            let head = match s.age {
                0 | 1 => {
                    let size = Vec3::splat(0.001);
                    Some(hold("lamp:flame", Transform::from_translation(HEADS[s.age]).with_scale(size)))
                }
                5 => Some(hold("lamp:beacon", Transform::from_xyz(0.0, FLOATS, 0.0))),
                _ => None,
            };
            lamps.posts.push(Post { stand: *s, body, head, light, age: 0.0, lit: 0.0 });
        }
    }
    let light = eye.far > DETAIL;
    for p in &mut lamps.posts {
        // L'allumeur part du foyer.
        let on = night.lamps > 0.08 + 0.75 * (p.stand.far / 26.0).min(1.0) + 0.08 * dice(seed_at(p.stand.at));
        let was = p.lit;
        p.lit = (p.lit + if on { dt / 0.5 } else { -dt / 0.8 }).clamp(0.0, 1.0);
        let grows = p.age < 1.0;
        p.age += dt / 0.4;
        if let Ok((mut at, mut dye, mut mesh)) = shown.get_mut(p.body) {
            if grows {
                let t = p.age.min(1.0);
                at.scale = Vec3::splat(SIZE * (t * (2.0 - t)).max(0.001));
            }
            dye.set_if_neq(tag(GLASS[p.stand.age], if p.lit > 0.4 { LIT } else { WHITE }));
            if p.light != light {
                p.light = light;
                mesh.0 = library.mesh(&format!("lamp:{}{}", p.stand.age + 1, if light { "~" } else { "" }), &mut meshes);
            }
        }
        let Some((mut at, mut dye, _)) = p.head.and_then(|head| shown.get_mut(head).ok()) else { continue };
        if p.stand.age == 5 {
            dye.set_if_neq(tag(GLASS[5], if p.lit > 0.4 { LIT } else { WHITE }));
            if !light {
                // Elle flotte, chacune à son rythme.
                let beat = time.elapsed_secs() * 1.1 + p.stand.at.x * 1.7 + p.stand.at.y;
                at.translation.y = FLOATS + beat.sin() * 0.02;
            }
        } else if p.lit != was {
            at.scale = Vec3::splat(smooth(0.0, 1.0, p.lit).max(0.001));
        }
    }
    // L'image où toutes les matières sont relues est déjà la plus lourde : la carte se prépare à la suivante.
    let heavy = veil.ripe(real.delta_secs());
    if heavy || !std::mem::replace(&mut lamps.due, heavy) {
        lamps.due |= heavy;
        return;
    }
    let lights = if night.lamps > 0.0 { gather(play, lamps, *night) } else { Vec::new() };
    if lights != lamps.lights {
        let size = (play.world.trails.w * FINE, play.world.trails.h * FINE);
        let first = place(&play.world.map, -BEFORE, -BEFORE);
        lamps.fresh = Some(if lights.is_empty() { unlit() } else { textures::glow(size, bake(&lights, first, size)) });
        lamps.lights = lights;
    }
}

/// Tout ce qui éclaire en ce moment.
fn gather(play: &Play, lamps: &Lamps, night: Night) -> Vec<Light> {
    let mut all = Vec::new();
    for p in lamps.posts.iter().filter(|p| p.lit > 0.0) {
        let (s, k) = (&p.stand, p.stand.age);
        let at = s.at + (s.root - s.at).normalize_or_zero() * REACHES[k];
        let hue = [0.0, 0.0, 0.32, 0.5, 0.62, 1.0][k];
        all.push(Light { at, reach: [2.3, 2.3, 2.5, 2.7, 3.0, 2.8][k], force: smooth(0.0, 1.0, p.lit), hue });
    }
    for b in play.buildings().filter(|b| b.done()) {
        let at = place(&play.world.map, b.x, b.z);
        let turn = facing(b.turn);
        if b.make == Make::Hearth {
            let fire = Quat::from_rotation_y(turn) * town::FIRE * SIZE;
            all.push(Light { at: at + fire.xz(), reach: 2.8, force: 0.9, hue: 0.0 });
        }
        let blazes = burning(b);
        if blazes > 0 {
            let force = (0.45 + 0.12 * blazes as f32).min(1.0);
            all.push(Light { at, reach: radius(b.make) + 1.6 + 0.2 * blazes as f32, force, hue: 0.0 });
        } else if lamps.lives(b) && night.lamps > self::turn(at) {
            // La porte entrouverte.
            let at = at + vec2(turn.sin(), turn.cos()) * (radius(b.make) * 0.9);
            all.push(Light { at, reach: 1.5, force: 0.3 * smooth(0.0, 0.12, night.lamps - self::turn(at)), hue: 0.4 });
        }
    }
    // Le fanal d'une caravane qui passe, tant qu'on la voit.
    let carts = play.units().filter(|u| u.kind == Kind::Caravan && u.hp > 0);
    all.extend(carts.map(|u| Light { at: seen(play, u), reach: 1.6, force: 0.42 * night.lamps, hue: 0.35 }));
    // Ce qui brûle au pied des statues.
    all.extend(statue::all(play).map(|s| {
        let hue = [0.0, 0.0, 0.12, 0.35, 0.5, 1.0][usize::from(s.age)];
        Light { at: s.at + s.front() * 0.5, reach: 1.7, force: 0.42 * night.lamps, hue }
    }));
    // Les guirlandes de Noël, puis le sapin et ses bougies.
    all.extend(lamps.strung.iter().map(|at| Light { at: *at, reach: 2.0, force: 0.32, hue: 0.3 }));
    all.extend(lamps.molten.iter().map(|&(at, reach, force)| Light { at, reach, force, hue: 0.0 }));
    all.extend(play.posts.iter().filter(|p| p.1 > 0.6).map(|(at, r)| Light { at: *at, reach: r * 2.8, force: 0.55, hue: 0.45 }));
    all
}

pub struct LampsPlugin;

impl Plugin for LampsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Lamps>().add_systems(Update, tend.before(super::veil::lift));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn way(from: u32, age: u8, path: &[(i32, i32)]) -> Way {
        Way { from, end: End::Street, owner: 0, age, path: path.iter().map(|(x, z)| (x * MESH, z * MESH)).collect() }
    }

    fn to((x, z): (i32, i32)) -> Vec2 {
        vec2(x as f32, z as f32) / HEX as f32
    }

    /// Le shader des choses lit la chaleur d'un four dans les quatre derniers bits, et reconnaît le reste.
    #[test]
    fn a_kiln_cools_by_sixteenths() {
        let coat = |heat| *tag(0, warm(heat)) >> 16;
        assert_eq!((coat(0.0), coat(1.0), coat(1.0)), (0xffd0, 0xffdf, *tag(0, HOME) >> 16));
        assert!((0..=15).all(|k| coat(k as f32 / 15.0) == 0xffd0 + k));
    }

    #[test]
    fn lamps_stand_beside_the_road_and_out_of_the_way() {
        let main: Vec<(i32, i32)> = (0..60).map(|x| (x, 0)).collect();
        let mut side = main[..30].to_vec();
        side.extend((1..30).map(|z| (30, z)));
        // Une maison serre la route, et de l'eau en borde un bout.
        let house = (vec2(8.0, 1.6), 0.95);
        let water = |p: Vec2| !(p.x > 20.0 && p.y > 0.0 && p.y < 3.0);
        let mut seen = 0;
        for age in 1..6 {
            let ways = [way(1, age, &main), way(2, age, &side)];
            let half = widest(usize::from(age));
            let legs = ways.iter().flat_map(|w| w.path.windows(2).map(|p| ([to(p[0]), to(p[1])], half)));
            let site = Site { legs: legs.collect(), shut: vec![house], dry: &water };
            let all = stands(&ways, vec![], &site, to);
            for (k, s) in all.iter().enumerate() {
                seen += 1;
                assert!(s.at.distance(house.0) > house.1, "dans la maison : {s:?}");
                assert!(site.legs.iter().all(|(leg, half)| aside(s.at, *leg) > *half), "sur la route : {s:?}");
                assert!(s.at.distance(s.root) < half + 0.3, "loin de la route : {s:?}");
                assert!(water(s.at), "dans l'eau : {s:?}");
                assert!(all[..k].iter().all(|o| o.at.distance(s.at) > 2.0), "l'une sur l'autre : {s:?}");
            }
            assert!(all.iter().any(|s| s.at.y > 0.0) && all.iter().any(|s| s.at.y < 0.0), "des deux côtés");
            // La même route, et une de plus : celles qui y étaient ne bougent pas.
            let alone = stands(&ways[..1], vec![], &site, to);
            assert!(alone.len() > 6 && alone.iter().all(|s| all.contains(s)), "époque {age}");
        }
        assert!(seen > 50, "{seen} lampes");
    }

    #[test]
    fn a_lamp_lights_around_it_and_no_further() {
        let (w, h) = (60, 60);
        let light = Light { at: vec2(7.0, 7.0), reach: 2.0, force: 1.0, hue: 0.5 };
        let map = bake(&[light], Vec2::ZERO, (w, h));
        let at = |x: usize, y: usize| &map[(y * w + x) * 4..][..4];
        assert!(at(28, 28)[0] > 230 && at(33, 28)[0] < at(30, 28)[0]);
        assert_eq!((at(37, 28), at(0, 0)), (&[0, 0, 128, 128][..], &[0, 0, 128, 128][..]));
        // À droite d'elle, la lumière vient de la gauche.
        assert!(at(32, 28)[2] < 100 && at(24, 28)[2] > 156, "{:?} {:?}", at(32, 28), at(24, 28));
        assert_eq!(bake(&[], Vec2::ZERO, (1, 1)), vec![0, 0, 128, 128]);
    }
}
