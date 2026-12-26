//! L'eau que l'on détourne, à l'écran : un lac qui gagne, un lit qui se vide, et la vague qui redescend.
//!
//! On dit seulement quelles cases se noient, lesquelles s'assèchent, et où en est l'eau (`Waters`) ; le reste est affaire d'œil.
//! Le lac façonne le sol, en arrière-plan ; le lit et la vague tiennent en quelques nombres, que les shaders prolongent
//! d'eux-mêmes d'un envoi à l'autre. Voir `course.rs`, et `flow_at` dans `common.wesl`.

use std::f32::consts::{FRAC_PI_2, TAU};
use std::sync::Arc;

use bevy::asset::RenderAssetUsages;
use bevy::camera::visibility::{NoFrustumCulling, VisibilityRange};
use bevy::light::NotShadowCaster;
use bevy::mesh::{Indices, PrimitiveTopology};
use bevy::prelude::*;
use bevy::tasks::{AsyncComputeTaskPool, Task, block_on, poll_once};
use sim::GameMap;
use sim::dam::{FULL, HALF, PACE};
use sim::terrain::{Biome, Water};

use crate::bustle;
use crate::course::{Course, Phase, Stream};
use crate::eye::Eye;
use crate::game::{Isle, Session};
use crate::land::{self, Afloat, FLOATS, Grown, PATCH, Turf};
use crate::look::library::{Library, Model, SIZE, piece};
use crate::look::textures::{chart, plan};
use crate::look::veil::{self, Veil};
use crate::look::{BROOKS, Paint, Paints, Sky};
use crate::puff::{Fluff, Puffs};
use crate::relief::{FINE, Relief, dice, smooth};
use crate::sound::{Craft, Hum, Noise, Sound, nearby};

/// Une rivière que l'on détourne.
#[derive(Clone, Default, Debug)]
pub struct Reach {
    /// Les cases que le lac noie, de la rivière vers les bords, dans l'ordre où il les prend. Toutes, dès le début : les deux
    /// listes ne changent pas tant que le barrage est là, et la première case du lit dit de quelle rivière il s'agit.
    pub lake: Vec<usize>,
    /// Le lit que l'on vide, rivière et gués, dans l'ordre du courant, jusqu'à la mer.
    pub bed: Vec<usize>,
    /// Où en est le lac, de 0 à 1, et jusqu'où le lit s'est vidé. La k-ième case d'une liste de n est noyée, ou à sec, à k / n.
    pub fill: f32,
    pub dry: f32,
    /// Où est la tête de la vague le long du lit, en cases ; rien tant que tout tient. Lâchée, elle finit sa course toute seule.
    pub wave: Option<f32>,
    /// Le gué où est le barrage, et s'il est encore debout : son pied y est creusé.
    pub dam: usize,
    pub stands: bool,
}

/// Toutes celles du moment, pour l'œil seulement : aucune règle ne les lit.
#[derive(Resource, Default)]
pub struct Waters(pub Vec<Reach>);

/// Le lac ne monte ni ne descend plus vite que cela, en part par seconde ; le lit ne se vide pas plus vite, en cases.
const RISES: f32 = 0.17;
const FALLS: f32 = 0.4;
const RUNS: f32 = 3.0;
/// Et le gué se creuse, ou se comble, à cette vitesse.
const DIGS: f32 = 0.6;
/// Le sol n'est pas façonné plus souvent, en secondes.
const MOLDS: f32 = 0.16;
/// On regarde ce que l'on voit d'une rivière à cet intervalle ; perdue de vue plus longtemps, on la retrouve telle qu'elle est.
const LOOKS: f32 = 0.2;
const FORGETS: f32 = 2.0;
/// Une maille de la carte des cours d'eau couvre tant de points du relief ; un carreau de leur nappe, en rayons.
const COARSE: i32 = 2;
const CELL: f32 = 1.0 / 10.0;
/// La vague passée, ses remous durent encore autant de cases.
const CALMS: f32 = 9.0;
/// Les débris qu'elle emporte dès le barrage.
const FLOTSAM: u32 = 16;

/// Ce que le courant a laissé au fond.
#[derive(Clone, Debug)]
struct Stray {
    name: &'static str,
    form: Transform,
    /// Où il est le long du courant ; et si la vague l'emporte.
    along: f32,
    light: bool,
}

/// Un cours d'eau mesuré, sa nappe, et ce qu'il y a au fond.
struct Site {
    course: Course,
    sheet: Option<Mesh>,
    strays: Vec<Stray>,
}

/// Une rivière à l'écran.
#[derive(Default)]
struct Flow {
    id: u32,
    lake: Vec<usize>,
    bed: Vec<usize>,
    dam: usize,
    /// Ce qu'on nous en a dit, la dernière fois qu'on l'a vue ; et si on ne la détourne plus.
    fill: f32,
    dry: f32,
    wave: Option<f32>,
    stands: bool,
    gone: bool,
    /// La voit-on, et depuis combien de secondes on ne la voyait plus.
    seen: bool,
    lost: f32,
    coming: Option<Task<Site>>,
    course: Option<Arc<Course>>,
    /// Là où on la montre, et à quelle vitesse vont l'assèchement, le retour de l'eau et la vague.
    now: Phase,
    speed: [f32; 3],
    /// La rivière revient d'elle-même : d'où elle est partie. Et ce qu'il faut de lit à sec pour qu'il se vide de nouveau.
    falls: Option<f32>,
    rests: Option<f32>,
    /// Le sol, tel qu'on l'a façonné pour elle.
    molded: Phase,
    /// La vague vient de partir.
    bursts: bool,
    sheet: Option<Mesh>,
    strays: Vec<Stray>,
    /// Combien en sont déjà posés.
    strewn: usize,
}

impl Flow {
    /// Ce qu'on nous en dit maintenant.
    fn hear(&mut self, told: Option<&Reach>) {
        self.gone = told.is_none();
        let told = told.map_or(Reach::default(), |r| Reach { lake: vec![], bed: vec![], ..*r });
        let dry = told.dry.clamp(0.0, 1.0);
        if dry > self.dry + 1e-4 {
            self.falls = None;
        } else if dry < self.dry - 1e-4 && self.falls.is_none() {
            self.falls = Some(self.dry);
        }
        (self.fill, self.dry, self.wave, self.stands) = (told.fill.clamp(0.0, 1.0), dry, told.wave, told.stands);
    }

    /// D'un coup, là où elle en est.
    fn leap(&mut self) {
        let long = self.bed.len() as f32;
        let pit = f32::from(u8::from(self.stands));
        self.now = Phase { fill: self.fill, front: self.dry * long, back: 0.0, wave: self.wave.filter(|head| *head < long), pit };
        (self.speed, self.falls, self.rests) = ([0.0, 0.0, RUNS], None, None);
    }

    /// Un instant plus tard.
    fn step(&mut self, dt: f32) {
        let (was, long) = (self.now, self.bed.len() as f32);
        let now = &mut self.now;
        now.fill += (self.fill - now.fill).clamp(-FALLS * dt, RISES * dt);
        now.pit = (now.pit + if self.stands { DIGS } else { -DIGS } * dt).clamp(0.0, 1.0);
        now.wave = match (now.wave, self.wave) {
            (None, Some(head)) if head < long => {
                (self.bursts, self.speed[2]) = (true, RUNS);
                Some(head)
            }
            (None, _) => None,
            // Elle suit ce qu'on lui dit sans à-coups, et finit sa course toute seule.
            (Some(head), told) => {
                let head = head + self.speed[2] * dt;
                let gap = told.map_or(0.0, |told| told - head);
                self.speed[2] = (self.speed[2] + gap * dt * 6.0).clamp(1.2, 9.0);
                Some(head + gap * (dt * 4.0).min(1.0))
            }
        };
        let mut over = false;
        if let Some(head) = now.wave {
            over = head > long + CALMS;
        } else if let Some(from) = self.falls {
            // Le lac se vide sans vague : la rivière revient d'elle-même.
            let whole = Phase::whole(self.bed.len());
            let to = (1.0 - self.dry / from.max(0.01)) * whole;
            now.back = now.back.max(to.min(now.back + RUNS * dt));
            over = now.front <= 0.0 || now.back >= whole - 0.01;
        } else {
            now.back = (now.back - RUNS * dt).max(0.0);
            if self.rests.is_none_or(|low| self.dry > low + 0.01) {
                self.rests = None;
                now.front = now.front.max((self.dry * long).min(now.front + RUNS * dt));
            }
        }
        if over {
            // Le lit est plein : tout y est comme avant.
            *now = Phase { fill: now.fill, pit: now.pit, ..default() };
            (self.falls, self.rests, self.speed) = (None, Some(self.dry), [0.0; 3]);
        } else if dt > 0.0 {
            self.speed[0] = (now.front - was.front) / dt;
            self.speed[1] = (now.back - was.back) / dt;
        }
    }

    /// Son lit n'est pas comme avant.
    fn runs(&self) -> bool {
        self.now.front > 0.0 || self.now.wave.is_some()
    }

    fn stream(&self) -> Option<Stream> {
        self.course.clone().map(|course| Stream { course, phase: self.now })
    }

    /// Ce qu'en lisent les shaders. Voir `flow_at`.
    fn told(&self, t: f32) -> [Vec4; 3] {
        let (now, long) = (self.now, self.bed.len() as f32);
        let weir = self.course.as_ref().map_or(0.0, |c| c.weir);
        [
            vec4(now.front, self.speed[0], now.back, self.speed[1]),
            vec4(now.wave.unwrap_or(-99.0), self.speed[2], t, f32::from(u8::from(now.wave.is_some()))),
            vec4(long, weir, 0.0, 0.0),
        ]
    }
}

/// Le sol que l'on façonne en arrière-plan : d'où il part (si l'on bâtit entre-temps, tout est à refaire), où en était l'eau.
struct Work {
    base: Arc<Relief>,
    phases: Vec<(u32, Phase)>,
    areas: Vec<Rect>,
    task: Task<Done>,
}

struct Done {
    relief: Relief,
    shape: Image,
    /// La carte des cours d'eau, et où elle est.
    lay: Option<(Image, Vec4)>,
    turfs: Vec<(Entity, Mesh)>,
}

#[derive(Resource, Default)]
struct Brooks {
    island: Option<(Arc<GameMap>, u32)>,
    flows: Vec<Flow>,
    /// Celles de la carte des cours d'eau, dans l'ordre.
    laid: Vec<u32>,
    work: Option<Work>,
    rest: f32,
    look: f32,
    last: u32,
    /// Les matières montrent un sol qui n'est peut-être plus celui d'origine.
    molded: bool,
}

impl Brooks {
    fn live(&self) -> impl Iterator<Item = &Flow> {
        self.laid.iter().filter_map(|id| self.flows.iter().find(|f| f.id == *id))
    }
}

/// Ce que l'on a posé pour cette rivière.
#[derive(Component)]
struct Ours(u32);

#[derive(Component)]
struct Sheet;

/// Une épave au fond.
#[derive(Component)]
struct Sunk(Stray);

/// Un poisson, là où il est échoué, et depuis combien de temps il est au sec.
#[derive(Component)]
struct Fish(Transform, f32);

/// Ce que la vague emporte : où, de combien il s'écarte du milieu, sa taille, et depuis quand elle ne le porte plus.
#[derive(Component)]
struct Adrift {
    along: f32,
    side: f32,
    size: f32,
    seed: u32,
    spent: f32,
}

/// Ce qui traîne au fond, selon la région : le modèle, combien par case, sa taille, et si le courant l'emporte.
type Wreck = (&'static str, f32, f32, bool);

fn wrecks(land: Biome, salty: bool) -> &'static [Wreck] {
    match land {
        Biome::Volcano => &[
            ("cinder0", 0.9, 0.8, false),
            ("cinder1", 0.9, 0.8, false),
            ("obsidian0", 0.35, 0.7, false),
            ("obsidian1", 0.35, 0.8, false),
            ("snag1", 0.12, 0.6, true),
            (FISH, 0.3, 1.0, true),
        ],
        Biome::Marsh => &[
            ("log1", 0.4, 0.75, true),
            ("driftwood1", 0.5, 0.8, true),
            ("sunken1", 0.2, 0.6, true),
            ("lilypads", 0.9, 0.8, true),
            ("moss", 0.35, 0.7, false),
            ("rock2", 0.2, 0.35, false),
            (FISH, 0.6, 0.9, true),
        ],
        _ if salty => &[
            ("shells", 1.6, 1.0, true),
            ("seaweed", 0.7, 0.8, true),
            ("driftwood0", 0.3, 0.8, true),
            ("rock0", 0.4, 0.4, false),
            (FISH, 0.7, 1.0, true),
        ],
        Biome::Mountain => &[
            ("rock0", 0.9, 0.45, false),
            ("rock1", 0.6, 0.6, false),
            ("rock2", 0.8, 0.4, false),
            ("scree", 0.7, 0.9, false),
            ("driftwood1", 0.25, 0.8, true),
            (FISH, 0.45, 1.0, true),
        ],
        Biome::Forest => &[
            ("log0", 0.3, 0.75, true),
            ("log1", 0.25, 0.7, true),
            ("driftwood0", 0.35, 0.8, true),
            ("driftwood1", 0.35, 0.8, true),
            ("rock0", 0.5, 0.4, false),
            ("rock2", 0.4, 0.45, false),
            ("moss", 0.2, 0.7, false),
            (FISH, 0.6, 1.0, true),
        ],
        Biome::Meadow | Biome::Coast => &[
            ("driftwood0", 0.3, 0.8, true),
            ("driftwood1", 0.35, 0.8, true),
            ("log1", 0.15, 0.7, true),
            ("rock0", 0.6, 0.4, false),
            ("rock1", 0.3, 0.45, false),
            ("rock2", 0.5, 0.42, false),
            ("shells", 0.3, 0.8, true),
            (FISH, 0.65, 1.0, true),
        ],
    }
}

/// Ces deux-là n'ont pas de modèle à eux : on les tire d'un galet et d'une pile de bois.
const FISH: &str = "brook:fish";
const PLANK: &str = "brook:plank";

fn fish(library: &Library) -> Model {
    let mut body = library.copy("rock1~");
    let (low, high) = body.points().fold((Vec3::MAX, Vec3::MIN), |(low, high), p| (low.min(p), high.max(p)));
    body.bend(|p| {
        let u = ((p - low) / (high - low)) * 2.0 - 1.0;
        // Couché sur le flanc : plat, le museau rond, et la queue qui s'ouvre.
        let body = (1.0 - ((u.x - 0.25) / 1.25).powi(2)).max(0.0).sqrt();
        let tail = smooth(-0.55, -1.0, u.x);
        vec3(u.x * 0.15, 0.022 + u.y * 0.024 * body, u.z * (0.05 * body + 0.05 * tail))
    });
    body
}

fn plank(library: &Library) -> Model {
    // La première bûche de la pile, aplatie ; les autres rentrent dedans.
    let mut board = library.copy("woodpile0~");
    let from = board.points().fold(f32::MAX, |low, p| low.min(p.x));
    board.bend(|p| if p.x - from < 0.09 { (p - Vec3::X * (from + 0.045)) * vec3(1.3, 0.45, 1.5) } else { Vec3::Y * 0.015 });
    board
}

/// Mesure ce cours d'eau, et prépare ce qu'il faudra poser.
fn survey(map: &Arc<GameMap>, relief: &Arc<Relief>, flow: &Flow) -> Task<Site> {
    let (map, relief, dam, lake, bed) = (map.clone(), relief.clone(), flow.dam, flow.lake.clone(), flow.bed.clone());
    AsyncComputeTaskPool::get().spawn(async move {
        let relief = relief.undammed();
        let course = Course::new(&map, &relief, dam, &lake, &bed);
        Site { sheet: sheet(&course, &relief), strays: strays(&course, &map, &relief), course }
    })
}

/// La nappe d'une rivière : des carreaux assez fins pour qu'une vague y passe. Sa hauteur, le shader la connaît.
fn sheet(course: &Course, relief: &Relief) -> Option<Mesh> {
    let area = course.area(relief);
    let (low, high) = ((area.min / CELL).ceil().as_ivec2(), (area.max / CELL).floor().as_ivec2());
    let size = (high - low + 1).max(IVec2::ZERO);
    let at = |k: i32| (low + IVec2::new(k % size.x, k / size.x)).as_vec2() * CELL;
    let wet = |k: i32| course.at(relief, at(k)).is_some_and(|[_, on, _]| on > 0.3);
    let wet: Vec<bool> = (0..size.x * size.y).map(wet).collect();
    let mut rank = vec![u32::MAX; wet.len()];
    let (mut pos, mut idx) = (Vec::new(), Vec::new());
    for (i, j) in (0..size.y - 1).flat_map(|j| (0..size.x - 1).map(move |i| (i, j))) {
        let (k, row) = ((j * size.x + i) as usize, size.x as usize);
        let corners = [k, k + row, k + 1, k + row + 1];
        if !corners.iter().any(|&c| wet[c]) {
            continue;
        }
        let [a, b, c, d] = corners.map(|c| {
            if rank[c] == u32::MAX {
                rank[c] = pos.len() as u32;
                let p = at(c as i32);
                pos.push([p.x, 0.0, p.y]);
            }
            rank[c]
        });
        idx.extend([a, b, c, c, b, d]);
    }
    (!pos.is_empty()).then(|| {
        Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD)
            .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, vec![[0.0, 1.0, 0.0]; pos.len()])
            .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, pos)
            .with_inserted_indices(Indices::U32(idx))
    })
}

/// Ce que l'eau laissera au fond, posé d'avance.
fn strays(course: &Course, map: &GameMap, relief: &Relief) -> Vec<Stray> {
    let t = &map.terrain;
    let mut all = Vec::new();
    for (k, &cell) in course.bed.iter().enumerate().filter(|(_, c)| t.water[**c] == Water::River) {
        let salty = t.biome[cell] == Biome::Coast || k + 3 >= course.bed.len();
        for (j, &(name, share, size, light)) in (0..).zip(wrecks(t.biome[cell], salty)) {
            for twin in 0..2 {
                let s = cell as u32 * 131 + j * 17 + twin * 7;
                if dice(s) * 2.0 > share {
                    continue;
                }
                let (on, way) = course.stream(k as f32 + dice(s + 1) - 0.5);
                let p = on + way.perp() * (dice(s + 2) - 0.5) * 2.1;
                let Some([along, bed, other]) = course.at(relief, p) else { continue };
                if bed < 0.7 || other > 0.3 || !(-1.7..-0.12).contains(&relief.coast(p)) {
                    continue;
                }
                // Couché le long de la pente, un peu pris dans la vase.
                let up = Quat::from_rotation_arc(Vec3::Y, relief.normal(p));
                let lies = if name.starts_with("snag") { Quat::from_rotation_z(FRAC_PI_2 * 0.93) } else { Quat::IDENTITY };
                let sinks = if name == FISH { 0.0 } else { 0.03 };
                let form = Transform::from_xyz(p.x, relief.height(p) - sinks, p.y)
                    .with_rotation(up * Quat::from_rotation_y(dice(s + 3) * TAU) * lies)
                    .with_scale(Vec3::splat(SIZE * size * (0.8 + 0.4 * dice(s + 4))));
                all.push(Stray { name, form, along, light });
            }
        }
    }
    all
}

/// Ce que disent les règles, à cette image. Un barrage en chantier compte déjà : on mesure sa rivière d'avance.
fn tell(session: Res<Session>, mut waters: ResMut<Waters>) {
    let Some(play) = &session.play else {
        if !waters.0.is_empty() {
            waters.0.clear();
        }
        return;
    };
    let world = &play.world;
    let up = world.buildings.iter().filter_map(|b| Some((b.x, b.z, b.id, b.done(), false, b.dam.as_ref()?)));
    let down = world.breaches.iter().map(|b| (b.x, b.z, b.id, true, true, &b.dam));
    let cells = |of: &[u32]| of.iter().map(|&c| c as usize).collect::<Vec<_>>();
    let mut many = 0;
    for (x, z, id, done, broke, dam) in up.chain(down) {
        let fill = f32::from(dam.fill) / f32::from(FULL);
        let dry = match dam.wave {
            // La vague ramène l'eau elle-même.
            Some(_) => 1.0,
            None if !done => 0.0,
            None if !world.fed(id) => 1.0,
            None if dam.open => 0.0,
            None => (f32::from(dam.fill) / f32::from(HALF)).min(1.0),
        };
        let wave = dam.wave.map(|w| (f32::from(w) + play.part) / f32::from(PACE));
        if waters.0.len() == many {
            waters.0.push(Reach::default());
        }
        let reach = &mut waters.0[many];
        let same = |ours: &[usize], theirs: &[u32]| ours.iter().map(|&c| c as u32).eq(theirs.iter().copied());
        if !same(&reach.lake, &dam.lake) || !same(&reach.bed, &dam.bed) {
            (reach.lake, reach.bed) = (cells(&dam.lake), cells(&dam.bed));
        }
        (reach.fill, reach.dry, reach.wave) = (fill, dry, wave);
        (reach.dam, reach.stands) = (world.land.cell(x, z).unwrap_or(0), !broke);
        many += 1;
    }
    if waters.0.len() > many {
        waters.0.truncate(many);
    }
}

/// Rapproche ce que l'on montre de ce que l'on nous dit, sans rien trahir de ce que l'on ne voit pas.
fn follow(
    mut commands: Commands,
    time: Res<Time>,
    (session, isle, waters): (Res<Session>, Res<Isle>, Res<Waters>),
    (mut brooks, mut sky): (ResMut<Brooks>, ResMut<Sky>),
    ours: Query<(Entity, &Ours)>,
    (paints, mut all, mut images): (Res<Paints>, ResMut<Assets<Paint>>, ResMut<Assets<Image>>),
) {
    if waters.0.is_empty() && brooks.flows.is_empty() && !brooks.molded {
        return;
    }
    let brooks = &mut *brooks;
    let island = session.play.as_ref().map(|play| (play.world.map.clone(), session.games));
    let same = match (&brooks.island, &island) {
        (Some((a, x)), Some((b, y))) => Arc::ptr_eq(a, b) && x == y,
        (a, b) => a.is_none() && b.is_none(),
    };
    if !same {
        // Une autre partie : `land::settle` a déjà rendu son sol à l'île.
        ours.iter().for_each(|(e, _)| commands.entity(e).despawn());
        if brooks.molded
            && let Some(relief) = &isle.relief
        {
            paints.flood(Some(images.add(chart(&relief.shape, relief.n))), None, &mut all);
        }
        sky.brook = Vec4::ZERO;
        *brooks = Brooks { island, last: brooks.last, ..default() };
    }
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let dt = time.delta_secs().min(0.1);
    brooks.look -= dt;
    let look = brooks.look <= 0.0;
    if look {
        brooks.look = LOOKS;
    }
    let grid = &play.world.map.terrain.grid;
    let sees = |lake: &[usize], bed: &[usize]| {
        lake.iter().chain(bed).any(|&c| {
            let (x, z) = grid.center(c);
            play.sees(x, z)
        })
    };
    // Même lit, ou même lac : c'est la même.
    let same = |f: &Flow, r: &Reach| {
        if r.bed.is_empty() { f.bed.is_empty() && f.lake.first() == r.lake.first() } else { f.bed.first() == r.bed.first() }
    };
    if look {
        for reach in waters.0.iter().filter(|r| !r.lake.is_empty() || !r.bed.is_empty()) {
            if brooks.flows.len() < BROOKS && !brooks.flows.iter().any(|f| same(f, reach)) && sees(&reach.lake, &reach.bed) {
                brooks.flows.push(Flow {
                    lake: reach.lake.clone(),
                    bed: reach.bed.clone(),
                    dam: reach.dam,
                    lost: FORGETS,
                    ..default()
                });
            }
        }
    }
    for flow in &mut brooks.flows {
        let told = waters.0.iter().find(|r| same(flow, r));
        if look {
            flow.seen = sees(&flow.lake, &flow.bed);
        }
        if flow.seen {
            flow.hear(told);
            let other = told.filter(|r| r.lake != flow.lake || r.bed != flow.bed);
            if let Some(reach) = other {
                (flow.lake, flow.bed) = (reach.lake.clone(), reach.bed.clone());
            }
            if other.is_some() || flow.course.is_none() && flow.coming.is_none() {
                flow.coming = Some(survey(&play.world.map, relief, flow));
            }
        } else {
            flow.lost += dt;
        }
        if let Some(site) = flow.coming.as_mut().and_then(|task| block_on(poll_once(task))) {
            ours.iter().filter(|(_, o)| o.0 == flow.id).for_each(|(e, _)| commands.entity(e).despawn());
            brooks.last += 1;
            (flow.id, flow.coming, flow.course) = (brooks.last, None, Some(Arc::new(site.course)));
            (flow.sheet, flow.strays, flow.strewn) = (site.sheet, site.strays, 0);
        }
        // Rien ne bouge tant que sa carte n'est pas là, ni ce que l'on ne voit pas.
        if flow.seen && brooks.laid.contains(&flow.id) {
            if std::mem::take(&mut flow.lost) >= FORGETS {
                flow.leap();
            } else {
                flow.step(dt);
            }
        }
    }
}

/// La carte de tous les cours d'eau, et où elle est. Voir `flow_at`.
fn lay(courses: &[Arc<Course>], relief: &Relief) -> (Image, Vec4) {
    let far = |c: &Arc<Course>| (c.span().0, c.span().0 + c.span().1);
    let (low, high) = courses.iter().map(far).fold((IVec2::MAX, IVec2::ZERO), |(a, b), (c, d)| (a.min(c), b.max(d)));
    let size = (high - low).max(IVec2::ZERO) / COARSE + 1;
    let texel = |k: i32| {
        let at = low + IVec2::new(k % size.x, k / size.x) * COARSE;
        let all = courses.iter().enumerate().filter_map(|(rank, course)| course.texel(at, rank));
        all.max_by(|a, b| a[3].abs().total_cmp(&b[3].abs())).unwrap_or_default()
    };
    let data: Vec<[f32; 4]> = (0..size.x * size.y).map(texel).collect();
    let step = COARSE as f32 / FINE;
    let from = relief.spot(low) - step * 0.5;
    let unit = 1.0 / (step * size.as_vec2());
    (plan(&data, size.as_uvec2()), vec4(from.x, from.y, unit.x, unit.y))
}

/// Façonne le sol en arrière-plan, et dit aux matières où en est l'eau, quand elles sont relues de toute façon.
fn mold(
    (time, real, veil): (Res<Time>, Res<Time<Real>>, Res<Veil>),
    (mut brooks, mut isle, mut sky): (ResMut<Brooks>, ResMut<Isle>, ResMut<Sky>),
    (paints, mut all): (Res<Paints>, ResMut<Assets<Paint>>),
    (mut images, mut meshes): (ResMut<Assets<Image>>, ResMut<Assets<Mesh>>),
    mut turfs: Query<(Entity, &Turf, &mut Mesh3d)>,
    mut grown: Query<(&mut Transform, Has<NotShadowCaster>), (With<Grown>, Without<Afloat>)>,
) {
    if brooks.flows.is_empty() && !brooks.molded {
        return;
    }
    let brooks = &mut *brooks;
    brooks.rest -= real.delta_secs();
    let Some(mut relief) = isle.relief.clone().filter(|_| veil.ripe(real.delta_secs())) else { return };
    let mut fresh = false;

    let done = brooks.work.as_mut().and_then(|work| block_on(poll_once(&mut work.task)));
    if let Some((done, work)) = done.and_then(|done| Some((done, brooks.work.take()?)))
        && relief.since(&work.base).is_some_and(<[_]>::is_empty)
    {
        let map = done.lay.map(|(image, place)| {
            sky.brook = place;
            brooks.laid = work.phases.iter().map(|(id, _)| *id).collect();
            images.add(image)
        });
        paints.flood(Some(images.add(done.shape)), map, &mut all);
        for (e, mesh) in done.turfs {
            if let Ok((_, _, mut shape)) = turfs.get_mut(e) {
                shape.0 = meshes.add(mesh);
            }
        }
        // Ce qui pousse là descend et remonte avec le sol.
        for (mut at, small) in &mut grown {
            let p = at.translation.xz();
            if work.areas.iter().any(|area| area.contains(p)) {
                // Les fleurs d'un pré noyé s'enfoncent : elles ne flottent pas.
                let meadow = small && relief.untouched(relief.texel(p).round().as_ivec2())[0] > 0.0;
                let foot = |r: &Relief| r.height(p) - if meadow { 0.8 * smooth(-0.02, -0.2, r.shore(p)) } else { 0.0 };
                at.translation.y += foot(&done.relief) - foot(&relief);
            }
        }
        for (id, phase) in work.phases {
            brooks.flows.iter_mut().filter(|f| f.id == id).for_each(|f| f.molded = phase);
        }
        relief = Arc::new(done.relief);
        (fresh, brooks.molded) = (true, true);
    }

    // Une rivière rendue à elle-même ne laisse rien.
    brooks.flows.retain(|f| !(f.gone && f.seen && f.now == Phase::default() && f.molded == f.now));
    if brooks.flows.is_empty() {
        sky.brook = Vec4::ZERO;
        isle.relief = Some(Arc::new(relief.undammed()));
        (brooks.laid, brooks.work, brooks.molded) = (Vec::new(), None, false);
        return;
    }

    let mut told = [Vec4::ZERO; 3 * BROOKS];
    for (k, id) in brooks.laid.iter().enumerate() {
        if let Some(flow) = brooks.flows.iter().find(|f| f.id == *id) {
            told[k * 3..k * 3 + 3].copy_from_slice(&flow.told(time.elapsed_secs_wrapped()));
        }
    }
    // Quand rien ne bouge, l'heure de l'envoi ne compte pas.
    let still = |(a, b): (&[Vec4], &[Vec4])| a[0] == b[0] && a[1].with_z(0.0) == b[1].with_z(0.0) && a[2] == b[2];
    if !sky.flows.chunks(3).zip(told.chunks(3)).all(still) {
        (sky.flows, fresh) = (told, true);
    }
    if fresh {
        relief = Arc::new(relief.running(brooks.live().filter_map(Flow::stream).collect()));
        isle.relief = Some(relief.clone());
    }

    if brooks.work.is_some() || brooks.rest > 0.0 {
        return;
    }
    let ready: Vec<(&Flow, Stream)> = brooks.flows.iter().filter_map(|f| Some((f, f.stream()?))).collect();
    let anew = !ready.iter().map(|(f, _)| f.id).eq(brooks.laid.iter().copied());
    let moves = ready.iter().filter(|(f, s)| s.shifts(&f.molded) && !s.course.moved.is_empty());
    let areas: Vec<Rect> = moves.map(|(_, s)| s.course.moved.inflate(0.4)).collect();
    if areas.is_empty() && !anew {
        return;
    }
    let patch = |t: &Turf| Rect::from_corners(t.0, t.0 + PATCH);
    let near = turfs.iter().filter(|(_, t, _)| areas.iter().any(|a| !a.intersect(patch(t)).is_empty()));
    let near: Vec<(Entity, Vec2)> = near.map(|(e, t, _)| (e, t.0)).collect();
    let (base, phases) = (relief.clone(), ready.iter().map(|(f, _)| (f.id, f.now)).collect());
    let streams: Vec<Stream> = ready.into_iter().map(|(_, s)| s).collect();
    let task = AsyncComputeTaskPool::get().spawn(async move {
        let map = anew.then(|| lay(&streams.iter().map(|s| s.course.clone()).collect::<Vec<_>>(), &relief));
        let new = relief.dammed(streams);
        let turfs = near.into_iter().filter_map(|(e, corner)| Some((e, land::turf(&new, corner)?))).collect();
        Done { shape: chart(&new.shape, new.n), lay: map, turfs, relief: new }
    });
    (brooks.rest, brooks.work) = (MOLDS, Some(Work { base, phases, areas, task }));
}

/// Pose la nappe de chaque rivière et ce qui traîne dans son lit, un peu à chaque image.
fn dress(
    mut commands: Commands,
    (mut brooks, isle, sky, paints): (ResMut<Brooks>, Res<Isle>, Res<Sky>, Res<Paints>),
    (mut library, mut meshes): (ResMut<Library>, ResMut<Assets<Mesh>>),
    mut sheets: Query<(&Ours, &mut Visibility), With<Sheet>>,
    sunk: Query<(Entity, &Ours), Or<(With<Sunk>, With<Adrift>)>>,
    mut afloat: Query<&mut Transform, With<Afloat>>,
) {
    if brooks.flows.is_empty() {
        return;
    }
    let Some(relief) = &isle.relief else { return };
    let brooks = &mut *brooks;
    for flow in brooks.flows.iter_mut().filter(|f| brooks.laid.contains(&f.id)) {
        if let Some(mesh) = flow.sheet.take() {
            let look = (Mesh3d(meshes.add(mesh)), MeshMaterial3d(paints.brook.clone()));
            commands.spawn((Ours(flow.id), Sheet, look, Visibility::Hidden, NoFrustumCulling, NotShadowCaster));
        }
        let shown = if flow.runs() { Visibility::Inherited } else { Visibility::Hidden };
        for (_, mut now) in sheets.iter_mut().filter(|(ours, _)| ours.0 == flow.id) {
            now.set_if_neq(shown);
        }
        if !flow.runs() {
            if std::mem::take(&mut flow.strewn) > 0 {
                sunk.iter().filter(|(_, ours)| ours.0 == flow.id).for_each(|(e, _)| commands.entity(e).despawn());
            }
            continue;
        }
        // Tant qu'une vague passe, plus rien ne se dépose.
        let many = if flow.now.wave.is_some() { 0 } else { 4 };
        for stray in flow.strays.iter().skip(flow.strewn).take(many) {
            flow.strewn += 1;
            let mesh = match stray.name {
                FISH => library.built(FISH, &mut meshes, fish),
                name => library.mesh(name, &mut meshes),
            };
            let look = piece(&paints, mesh, 0xff_ffff, 0xff_ffff);
            let seen = VisibilityRange::abrupt(0.0, 60.0);
            let mut one = commands.spawn((Ours(flow.id), Sunk(stray.clone()), look, stray.form, seen));
            if stray.name == FISH {
                one.insert((Fish(stray.form, 0.0), NotShadowCaster));
            }
        }
    }
    // Les nénuphars se posent au fond.
    for mut at in &mut afloat {
        let p = at.translation.xz();
        if brooks.live().any(|f| f.course.as_ref().is_some_and(|c| c.area(relief).contains(p))) {
            let water = relief.water(p);
            let y = if water < 0.0 { water.max(relief.height(p)) } else { sky.tide.x } + FLOATS;
            if at.translation.y != y {
                at.translation.y = y;
            }
        }
    }
}

/// La hauteur de la vague, à tant de cases derrière sa tête. La même, sans ses remous, que `swell` dans `brook.wesl`.
fn swell(behind: f32) -> f32 {
    smooth(-0.1, 0.2, behind) * (-(behind - 0.25).max(0.0) * 0.62).exp() * 0.48
}

/// Tout ce que l'eau emporte, les embruns de la vague, et les poissons qui l'attendent.
fn carry(
    mut commands: Commands,
    (time, eye, sky): (Res<Time>, Res<Eye>, Res<Sky>),
    (mut brooks, isle, session): (ResMut<Brooks>, Res<Isle>, Res<Session>),
    (paints, puffs): (Res<Paints>, Res<Puffs>),
    (mut library, mut meshes): (ResMut<Library>, ResMut<Assets<Mesh>>),
    sunk: Query<(Entity, &Ours, &Sunk), Without<Adrift>>,
    mut drift: Query<(Entity, &Ours, &mut Adrift, &mut Transform), (Without<Fish>, Without<Sunk>)>,
    mut fishes: Query<(&mut Fish, &mut Transform), Without<Adrift>>,
    (mut sound, mut hum): (Sound, ResMut<Hum>),
    mut mist: Local<(f32, u32)>,
) {
    if brooks.flows.is_empty() {
        return;
    }
    let Some(relief) = &isle.relief else { return };
    let (dt, t) = (time.delta_secs().min(0.1), time.elapsed_secs());
    let brooks = &mut *brooks;
    let awake = session.play.as_ref().is_some_and(|play| !play.paused);
    let loud = |at: Vec2| if awake { nearby(at, eye.at, eye.far) } else { 0.0 };
    for flow in brooks.flows.iter_mut().filter(|f| brooks.laid.contains(&f.id)) {
        let Some(course) = flow.course.clone() else { continue };
        let long = flow.bed.len() as f32;
        if std::mem::take(&mut flow.bursts) {
            sound.play_at(Noise::Burst, course.stream(0.5).0);
            for k in 0..FLOTSAM {
                let s = flow.id * 97 + k * 11;
                let (name, size) = match k % 6 {
                    0..4 => (PLANK, 0.75),
                    4 => ("driftwood1~", 0.6),
                    _ => ("driftwood0~", 0.5),
                };
                let mesh = if name == PLANK { library.built(PLANK, &mut meshes, plank) } else { library.mesh(name, &mut meshes) };
                let size = SIZE * size * (0.7 + 0.6 * dice(s));
                let (along, side) = (-0.4 - dice(s + 1) * 1.6, (dice(s + 2) - 0.5) * 1.7);
                let look = piece(&paints, mesh, 0xff_ffff, 0xff_ffff);
                let adrift = Adrift { along, side, size, seed: s, spent: 0.0 };
                commands.spawn((Ours(flow.id), adrift, look, Transform::from_scale(Vec3::ZERO)));
            }
        }
        if flow.falls.is_some() && flow.now.back > 0.0 {
            // Une vanne ouverte.
            let at = course.stream(0.0).0;
            hum.add(Craft::Water, loud(at), at);
        }
        let Some(head) = flow.now.wave else { continue };
        let at = course.stream(head).0;
        hum.add(Craft::Water, loud(at) * smooth(long + CALMS, long, head), at);
        let hit = |s: &Stray| s.light && head > s.along + 0.1;
        for (e, _, Sunk(Stray { form, along, .. })) in sunk.iter().filter(|(_, ours, s)| ours.0 == flow.id && hit(&s.0)) {
            let (on, way) = course.stream(*along);
            let side = (form.translation.xz() - on).dot(way.perp());
            let adrift = Adrift { along: *along, side, size: form.scale.x, seed: e.index_u32(), spent: 0.0 };
            commands.entity(e).remove::<(Sunk, Fish)>().insert(adrift);
        }
        // Les embruns sautent au-dessus du front.
        let force = smooth(-0.3, 0.8, head) * smooth(long + 1.2, long - 0.6, head);
        mist.0 += dt * 110.0 * force;
        while mist.0 >= 1.0 {
            mist.0 -= 1.0;
            mist.1 = mist.1.wrapping_add(1);
            let s = mist.1.wrapping_mul(13);
            let back = dice(s) * dice(s + 1) * 1.6 - 0.12;
            let (on, way) = course.stream(head - back);
            let p = on + way.perp() * (dice(s + 2) - 0.5) * 2.0;
            let y = sky.tide.x + swell(back.max(0.15)) * force;
            if y < relief.height(p) {
                continue;
            }
            let push = way * flow.speed[2] * (0.7 + 0.8 * dice(s + 3)) + way.perp() * (dice(s + 4) - 0.5) * 1.6;
            let push = vec3(push.x, 0.5 + 1.1 * dice(s + 5), push.y);
            // Des gouttes par milliers, et une vapeur de boue qui traîne.
            let (fluff, size) =
                if mist.1.is_multiple_of(7) { (Fluff::Trail, 0.34) } else { (Fluff::White, 0.045 + 0.13 * dice(s + 6).powi(3)) };
            puffs.one(&mut commands, fluff, vec3(p.x, y, p.y), push, (size, 0.3 + 0.4 * dice(s + 7)));
        }
    }
    for (e, ours, mut one, mut at) in &mut drift {
        let Some(flow) = brooks.flows.iter().find(|f| f.id == ours.0) else { continue };
        let Some(course) = &flow.course else { continue };
        let long = flow.bed.len() as f32;
        let behind = flow.now.wave.map_or(99.0, |head| head - one.along);
        // Porté par le front, puis distancé.
        let place = 0.35 + dice(one.seed + 6).powi(2) * 2.2;
        let pulls = smooth(place - 0.1, place + 0.25, behind) * (0.45 + 0.6 * (-(behind - place - 0.5).max(0.0) * 0.8).exp());
        one.along += flow.speed[2].max(0.5) * pulls * (0.86 + 0.2 * dice(one.seed + 5)) * dt;
        if behind > 6.0 || one.along > long + 1.4 {
            one.spent += dt;
        }
        if one.spent > 1.2 {
            commands.entity(e).despawn();
            continue;
        }
        let (on, way) = course.stream(one.along);
        let beat = t + one.seed as f32 % 97.0;
        // En mer, elles se dispersent.
        let wide = 1.0 + 1.3 * (one.along - long + 0.5).max(0.0);
        let mut p = on + way.perp() * (one.side * wide + 0.12 * (beat * 1.3).sin());
        // Elle reste dans le lit : ce qui touche la rive y est ramené.
        if relief.coast(p) > -0.12 {
            one.side *= (-3.0 * dt).exp();
            p = p.lerp(on, smooth(-0.12, 0.6, relief.coast(p)) * 0.6);
        }
        let bob = 0.05 * (beat * 5.0).sin() * smooth(5.0, 0.5, behind);
        let y = sky.tide.x + swell(behind) - 0.02 + bob - one.spent * 0.14;
        let yaw = dice(one.seed + 3) * TAU + t * (dice(one.seed + 4) - 0.5) * 3.0;
        let roll = smooth(4.0, 0.3, behind);
        let tilt = Quat::from_euler(EulerRot::XYZ, 0.5 * roll * (beat * 4.1).sin(), 0.0, 0.45 * roll * (beat * 3.3).cos());
        *at = Transform::from_xyz(p.x, y.max(relief.height(p)), p.y)
            .with_rotation(tilt * Quat::from_rotation_y(yaw))
            .with_scale(Vec3::splat(one.size * smooth(1.2, 0.5, one.spent) * smooth(-0.15, 0.1, behind)));
    }
    for (mut fish, mut at) in &mut fishes {
        let from = fish.0;
        if relief.water(from.translation.xz()) > from.translation.y + 0.02 || fish.1 > 14.0 {
            continue;
        }
        fish.1 += dt;
        // Il saute, de moins en moins haut, puis ne bouge plus.
        let seed = from.translation.x * 7.3 + from.translation.z * 3.1;
        let left = (1.0 - fish.1 / 14.0).max(0.0);
        let beat = fish.1 * (5.0 + 2.0 * left) + seed;
        let hop = beat.sin().max(0.0) * left * smooth(-0.2, 0.5, (fish.1 * 1.1 + seed).sin());
        at.translation = from.translation + Vec3::Y * hop * 0.13;
        at.rotation = Quat::from_rotation_y(hop * 1.2) * from.rotation * Quat::from_rotation_x(hop * 1.4);
    }
}

pub struct BrookPlugin;

impl Plugin for BrookPlugin {
    fn build(&self, app: &mut App) {
        let all = (tell, follow, mold, dress, carry).chain().after(land::settle).after(bustle::bustle).before(veil::lift);
        app.init_resource::<Waters>().init_resource::<Brooks>().add_systems(Update, all);
    }
}
