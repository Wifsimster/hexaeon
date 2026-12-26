//! Le studio : une photo de chaque bâtiment, de chaque métier, de chaque matière, de chaque ordre, de chaque découverte et de
//! chaque signe, et de chaque géant, prise sur les vrais modèles.
//!
//! Dans un coin que l'œil du jeu ne voit pas, les modèles attendent en rang devant un fond vide. On les prend dans les
//! couleurs de chaque joueur, puis le studio ferme : ensuite, ce ne sont plus que des images. Ce qui n'est à personne
//! n'est tiré qu'une fois.

use bevy::asset::RenderAssetUsages;
use bevy::camera::visibility::RenderLayers;
use bevy::camera::{Hdr, RenderTarget, ScalingMode};
use bevy::core_pipeline::tonemapping::{DebandDither, Tonemapping};
use bevy::light::{CascadeShadowConfig, CascadeShadowConfigBuilder};
use bevy::mesh::MeshTag;
use bevy::prelude::*;
use bevy::render::gpu_readback::{Readback, ReadbackComplete};
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat, TextureUsages};
use sim::lore::{CREEDS, LESSONS};
use sim::{AGES, Biome, Creed, Fame, Good, Kind, Lesson, Make, Species};

use super::library::{self, Library, Model, SIZE, tag};
use super::{Grade, Paints, sunlight, textures};
use crate::beasts::{Gait, beast};
use crate::folk::{Role, SKINS, person};
use crate::game::{Play, Session};
use crate::palette::{CREAM, TEAMS};
use crate::relics;
use crate::trade::{self, STALLS};
use crate::ui::Look;
use crate::{convoy, dam, giant, riders, ships, statue, town, wild};

/// Le côté d'une photo, en points.
const CELL: usize = 192;
const ACROSS: usize = 28;
/// Un bâtiment a une photo par terrain à l'époque du moment, puis une par époque sur le terrain de chez soi.
const EACH: usize = Biome::ALL.len() + AGES;
const HOUSES: usize = Make::ALL.len() * EACH;
const RIDERS: usize = HOUSES + Kind::ALL.len();
const PEOPLE: usize = RIDERS + Biome::ALL.len();
const SHIP: usize = PEOPLE + Order::ALL.len();
const SLUICE: usize = SHIP + 1;
const LEGENDS: usize = SLUICE + 1;
/// Une légende se bat à pied, de près ou de loin, ou monte la bête de l'un des terrains.
const MANNERS: usize = 2 + Biome::ALL.len();
const STATUES: usize = LEGENDS + Fame::ALL.len() * MANNERS;
/// Ceux qui portent les couleurs d'un joueur. Les autres attendent la rangée suivante.
const OWNED: usize = STATUES + Fame::ALL.len();
const COMMON: usize = OWNED.next_multiple_of(ACROSS);
const GOODS: usize = COMMON + Good::ALL.len();
const BEASTS: usize = GOODS + Species::ALL.len();
const POSTS: usize = BEASTS + STALLS;
/// Des ruines.
const RUINS: usize = POSTS + 1;
const FINDS: usize = RUINS + LESSONS;
const RITES: usize = FINDS + CREEDS;
const SIGNS: usize = RITES + Token::ALL.len();
const FACES: usize = SIGNS + Biome::ALL.len();
const DOWN: usize = FACES.div_ceil(ACROSS);
/// Une pellicule : tout le monde, dans les couleurs d'un joueur. On ne garde en entier que la première.
const FILM: (usize, usize) = (ACROSS * CELL, DOWN * CELL);
/// Ce que l'on garde des suivantes, en rangées.
const TEAM: usize = COMMON / ACROSS;
const SHEET: usize = DOWN + TEAM * (TEAMS.len() - 1);
/// La photo est encore nette jusqu'à seize fois plus petite.
const LEVELS: u32 = 5;

const LAYER: usize = 1;
/// La place de chacun dans la scène, et la part qu'il en remplit.
const ROOM: f32 = 3.0;
const FILL: f32 = 0.95;
/// L'appareil regarde un peu de haut, et chacun lui montre deux côtés.
const PITCH: f32 = 0.5;
const TURN: f32 = 0.62;
const AWAY: f32 = 96.0;
/// Sous l'île : en altitude, les toits se couvrent de neige.
const PLACE: Vec3 = Vec3::new(0.0, -100.0, 0.0);
/// Ce que l'on garde du sol sous un bâtiment, en tuiles. Le reste de ses fondations est fait pour les pentes.
const SOIL: f32 = 0.07;
/// Chacun est plus près de l'appareil que celui qui lui ferait de l'ombre.
const STEP: f32 = 2.2;

/// Secondes où tout le monde est là, avant d'y croire : les ombres arrivent parfois après les formes.
const STEADY: f32 = 0.5;
/// Images d'un joueur au suivant, le temps que ses couleurs fassent l'aller et retour jusqu'à la carte graphique.
const NEXT: u32 = 8;

#[derive(Resource)]
pub struct Studio {
    /// Les pellicules de tous les joueurs, l'une sous l'autre, et ce qui n'est à personne dans la première.
    sheet: Handle<Image>,
    /// Les couleurs des joueurs, et le moment que l'on photographie.
    dyes: Option<([u32; 4], Scene)>,
    /// Le moment que montre la planche, et combien on en a tiré : les cases changent de sens d'un tirage à l'autre.
    shown: Scene,
    pub prints: u32,
    taken: Vec<u8>,
    /// Depuis combien de temps, et d'images, la pose est bonne.
    steady: f32,
    count: u32,
}

impl FromWorld for Studio {
    fn from_world(world: &mut World) -> Self {
        let sheet = world.resource_mut::<Assets<Image>>().add(Image::transparent());
        Self { sheet, dyes: None, shown: Scene::default(), prints: 0, taken: Vec::new(), steady: 0.0, count: 0 }
    }
}

/// L'époque de l'interface, et le terrain de chez soi.
#[derive(Clone, Copy, PartialEq, Eq, Default)]
struct Scene {
    age: usize,
    home: Biome,
}

/// Ce que l'on photographie.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Shot {
    /// Un bâtiment, tel qu'on le fait sur ce terrain à cette époque.
    House(Make, Biome, u8),
    /// Quelqu'un de ce métier. Un cavalier monte la bête de chez soi.
    Folk(Kind),
    /// Un cavalier, sur la monture de ce sol.
    Rider(Biome),
    /// Le portrait d'une légende : son exploit, son métier, et la monture de ce sol.
    Legend(Fame, Kind, Biome),
    /// La statue que l'on dresse à qui s'est fait un nom ainsi.
    Statue(Fame),
    Good(Good),
    Order(Order),
    /// Le navire d'un port.
    Ship,
    Beast(Species),
    /// Un comptoir, selon sa forme.
    Stall(usize),
    /// Les ruines d'un village d'autrefois.
    Ruin,
    /// Une découverte, telle qu'on la fait chez soi.
    Lesson(Lesson),
    Creed(Creed),
    Token(Token),
    /// Le barrage d'ici, vannes ouvertes.
    Sluice,
    /// Le gardien d'un terrain, éveillé : sa tête et ses épaules.
    Giant(Biome),
}

impl Shot {
    /// Quelqu'un de ce métier, formé sur ce sol.
    pub fn of(kind: Kind, ground: Biome) -> Self {
        if kind == Kind::Rider { Self::Rider(ground) } else { Self::Folk(kind) }
    }
}

/// Un ordre, par ce que l'on prend en main pour le donner.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Order {
    Build,
    Repair,
    Attack,
    Move,
    Patrol,
    Explore,
    Hold,
    Stop,
    Rally,
    Raze,
    Back,
    /// Ceux qui n'ont rien à faire.
    Sleep,
    Everyone,
    Army,
}

impl Order {
    const ALL: [Self; 14] = [
        Self::Build,
        Self::Repair,
        Self::Attack,
        Self::Move,
        Self::Patrol,
        Self::Explore,
        Self::Hold,
        Self::Stop,
        Self::Rally,
        Self::Raze,
        Self::Back,
        Self::Sleep,
        Self::Everyone,
        Self::Army,
    ];

    /// Son objet, ou ceux qu'il rassemble, du premier rang au dernier.
    fn shape(self) -> Result<&'static str, [Kind; 3]> {
        Ok(match self {
            Self::Build => "order:build",
            Self::Repair => "order:repair",
            Self::Attack => "order:attack",
            Self::Move => "order:move",
            Self::Patrol => "order:patrol",
            Self::Explore => "order:explore",
            Self::Hold => "order:hold",
            Self::Stop => "order:stop",
            Self::Rally => "order:rally",
            Self::Raze => "order:raze",
            Self::Back => "order:back",
            Self::Sleep => "order:sleep",
            Self::Everyone => return Err([Kind::Settler, Kind::Hunter, Kind::Warrior]),
            Self::Army => return Err([Kind::Warrior, Kind::Hunter, Kind::Warrior]),
        })
    }
}

/// Un signe : le caractère de l'île, le temps qu'il fait, une nouvelle, un choix du menu.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Token {
    Calm,
    Tides,
    Wild,
    Mist,
    Fire,
    Long,
    Spring,
    Bell,
    Fallen,
    Banner,
    Save,
    Clock,
    Blade,
    Shield,
    Crown,
    Cold,
    Solo,
    Multi,
    Gear,
    Door,
    Eon,
    /// L'emblème, un bonnet de Noël sur la tête.
    Merry,
}

impl Token {
    const ALL: [Self; 22] = [
        Self::Calm,
        Self::Tides,
        Self::Wild,
        Self::Mist,
        Self::Fire,
        Self::Long,
        Self::Spring,
        Self::Bell,
        Self::Fallen,
        Self::Banner,
        Self::Save,
        Self::Clock,
        Self::Blade,
        Self::Shield,
        Self::Crown,
        Self::Cold,
        Self::Solo,
        Self::Multi,
        Self::Gear,
        Self::Door,
        Self::Eon,
        Self::Merry,
    ];

    fn key(self) -> &'static str {
        match self {
            Self::Calm => "token:calm",
            Self::Tides => "token:tides",
            Self::Wild => "token:wild",
            Self::Mist => "token:mist",
            Self::Fire => "token:fire",
            Self::Long => "token:long",
            Self::Spring => "token:spring",
            Self::Bell => "token:bell",
            Self::Fallen => "token:fallen",
            Self::Banner => "token:banner",
            Self::Save => "token:save",
            Self::Clock => "token:clock",
            Self::Blade => "token:blade",
            Self::Shield => "token:shield",
            Self::Crown => "token:crown",
            Self::Cold => "token:cold",
            Self::Solo => "token:solo",
            Self::Multi => "token:multi",
            Self::Gear => "token:gear",
            Self::Door => "token:door",
            Self::Eon => "token:eon",
            Self::Merry => "noel:eon",
        }
    }
}

/// Les métiers dont on peut faire une légende, et sur quelle monture.
fn manners() -> impl Iterator<Item = (Kind, Biome)> {
    let afoot = [Kind::Hunter, Kind::Warrior].map(|kind| (kind, Biome::Meadow));
    afoot.into_iter().chain(Biome::ALL.map(|ground| (Kind::Rider, ground)))
}

/// Dans l'ordre des photos.
fn shots(now: Scene) -> impl Iterator<Item = Shot> {
    let houses = Make::ALL.into_iter().flat_map(move |make| {
        let grounds = Biome::ALL.into_iter().map(move |ground| Shot::House(make, ground, now.age as u8));
        grounds.chain((0..AGES as u8).map(move |age| Shot::House(make, now.home, age)))
    });
    houses
        .chain(Kind::ALL.map(Shot::Folk))
        .chain(Biome::ALL.map(Shot::Rider))
        .chain(Order::ALL.map(Shot::Order))
        .chain([Shot::Ship, Shot::Sluice])
        .chain(Fame::ALL.into_iter().flat_map(|fame| manners().map(move |(kind, ground)| Shot::Legend(fame, kind, ground))))
        .chain(Fame::ALL.map(Shot::Statue))
        .chain(Good::ALL.map(Shot::Good))
        .chain(Species::ALL.map(Shot::Beast))
        .chain((0..STALLS).map(Shot::Stall))
        .chain([Shot::Ruin])
        .chain(Lesson::all().map(Shot::Lesson))
        .chain(Creed::ALL.map(Shot::Creed))
        .chain(Token::ALL.map(Shot::Token))
        .chain(Biome::ALL.map(Shot::Giant))
}

/// La case du énième. Entre ceux d'un joueur et les autres, une rangée peut rester inachevée.
fn slot(k: usize) -> usize {
    if k < OWNED { k } else { k - OWNED + COMMON }
}

fn rank(shot: Shot, now: Scene) -> usize {
    match shot {
        // Une Merveille est toujours de la dernière époque : il suffit de son terrain.
        Shot::House(make @ Make::Wonder, ground, _) => make as usize * EACH + ground as usize,
        Shot::House(make, ground, age) if usize::from(age) == now.age => make as usize * EACH + ground as usize,
        Shot::House(make, _, age) => make as usize * EACH + Biome::ALL.len() + usize::from(age),
        Shot::Folk(kind) => HOUSES + kind as usize,
        Shot::Rider(ground) => RIDERS + ground as usize,
        Shot::Order(order) => PEOPLE + order as usize,
        Shot::Ship => SHIP,
        Shot::Sluice => SLUICE,
        Shot::Legend(fame, kind, ground) => {
            let manner = match kind {
                Kind::Hunter => 0,
                Kind::Rider => 2 + ground as usize,
                _ => 1,
            };
            LEGENDS + fame as usize * MANNERS + manner
        }
        Shot::Statue(fame) => STATUES + fame as usize,
        Shot::Good(good) => COMMON + good as usize,
        Shot::Beast(species) => GOODS + species as usize,
        Shot::Stall(k) => BEASTS + k,
        Shot::Ruin => POSTS,
        Shot::Lesson(lesson) => RUINS + lesson.index(),
        Shot::Creed(creed) => FINDS + creed as usize,
        Shot::Token(token) => RITES + token as usize,
        Shot::Giant(ground) => SIGNS + ground as usize,
    }
}

impl Studio {
    /// Sa photo dans les couleurs de ce joueur. `light` : 1 pour la montrer telle quelle.
    pub fn photo(&self, shot: Shot, team: usize, size: f32, light: f32) -> impl Bundle + use<> {
        let k = rank(shot, self.shown);
        let above = if team == 0 || k >= COMMON { 0 } else { DOWN + (team - 1) * TEAM };
        let at = vec2((k % ACROSS) as f32, (above + k / ACROSS) as f32) * CELL as f32;
        let rect = Some(Rect::from_corners(at, at + CELL as f32));
        let color = Color::srgb(light, light, light);
        (
            ImageNode { image: self.sheet.clone(), rect, color, ..default() },
            Node { width: px(size), height: px(size), flex_shrink: 0.0, ..default() },
            Pickable::IGNORE,
        )
    }

    /// Celle d'une matière : elle n'est à personne.
    pub fn good(&self, good: Good, size: f32) -> impl Bundle + use<> {
        self.photo(Shot::Good(good), 0, size, 1.0)
    }

    /// Celle d'un signe.
    pub fn token(&self, token: Token, size: f32) -> impl Bundle + use<> {
        self.photo(Shot::Token(token), 0, size, 1.0)
    }

    /// Celle d'un comptoir, selon sa forme.
    pub fn stall(&self, k: usize, size: f32) -> impl Bundle + use<> {
        self.photo(Shot::Stall(k), 0, size, 1.0)
    }
}

/// Tout ce que contient le studio, et parmi cela ceux qui posent, avec leur peau.
#[derive(Component)]
struct Prop;
#[derive(Component)]
struct Sitter(u32);

/// Qui pose, à quelle taille, et de combien il se tourne.
fn dressed(library: &Library, shot: Shot, Scene { age, home }: Scene) -> (Model, f32, f32) {
    match shot {
        Shot::Lesson(lesson) => (library.copy(&format!("find:{}", lesson.find(home).key)), SIZE, TURN),
        Shot::Creed(creed) => (library.copy(&format!("creed:{}", creed.key())), SIZE, TURN),
        Shot::Token(token) => (library.copy(token.key()), SIZE, TURN),
        Shot::Giant(ground) => {
            let way = Quat::from_rotation_y(-TURN) * vec3(0.0, PITCH.sin(), PITCH.cos());
            (giant::bust(library, ground, way), SIZE, TURN)
        }
        Shot::Folk(Kind::Caravan) => (convoy::whole(library, false, age), SIZE, TURN),
        Shot::Folk(Kind::Engine) => (convoy::whole(library, true, age), SIZE, TURN),
        Shot::Folk(Kind::Rider) => (riders::whole(library, home, age), 1.0, TURN),
        Shot::Rider(ground) => (riders::whole(library, ground, age), 1.0, TURN),
        Shot::Legend(fame, kind, ground) => {
            let way = Quat::from_rotation_y(-TURN) * vec3(0.0, PITCH.sin(), PITCH.cos());
            let mut model = if kind == Kind::Rider {
                let mut on = riders::posed(library, (ground, age as u8, (0, Some(fame))), Gait::Rest, 0, false);
                on.medal(vec3(0.0, riders::crown(ground) - 0.55, 0.12), way, (0.7, 0.98));
                return (on, 1.0, TURN);
            } else {
                person(library, Role { fame: Some(fame), ..Role::new(kind, age as u8, 0) }, 0, false)
            };
            model.medal(vec3(0.0, 0.62, 0.0), way, (0.46, 0.94));
            (model, 1.0, TURN)
        }
        Shot::Statue(fame) => {
            let kind = if fame == Fame::Battle { Kind::Warrior } else { Kind::Hunter };
            (statue::sculpted(library, (fame, kind, age as u8, home), 0, false), 1.0, TURN)
        }
        // Presque de profil : il est bien plus long que haut.
        Shot::Ship => (ships::whole(library, age), SIZE, 1.05),
        Shot::Sluice => {
            let mut model = dam::opened(library, age.max(1) as u8, home);
            model.trim(-SOIL);
            (model, SIZE, TURN)
        }
        Shot::Good(Good::Coin) => (library.copy(&trade::coin(age)), SIZE, TURN),
        Shot::Stall(k) => {
            let mut model = library.copy(&format!("outpost{k}"));
            model.trim(-SOIL);
            (model, SIZE, TURN)
        }
        Shot::Ruin => {
            let mut model = relics::sample(library);
            model.trim(-SOIL);
            (model, SIZE, TURN)
        }
        Shot::Folk(kind) => (person(library, Role::new(kind, age as u8, 0), 0, false), 1.0, TURN),
        Shot::Beast(species) => (beast(library, wild::who(species), 0, Gait::Rest, 0, false), 1.0, TURN),
        Shot::Order(order) => match order.shape() {
            Ok(name) => (library.copy(name), SIZE, TURN),
            // Un petit groupe serré, le premier devant.
            Err(all) => {
                let mut model = Model::default();
                for (k, (x, z)) in [(0.0, 0.2), (-0.3, -0.12), (0.3, -0.16)].into_iter().enumerate() {
                    let someone = person(library, Role::new(all[k], age as u8, k), 0, false);
                    model.add(&someone, Transform::from_xyz(x, 0.0, z), None);
                }
                (model, 1.0, 0.3)
            }
        },
        // Une hache et un marteau croisés, face à l'appareil.
        Shot::Good(Good::Tools) => {
            let mut model = Model::default();
            for (name, lean, near) in [("axe", -0.72, 0.0), ("hammer", 0.72, 0.06)] {
                let turn = Quat::from_rotation_z(lean);
                let name = if age == 0 { format!("stone:{name}") } else { format!("{name}@{}", age + 1) };
                model.add(library.model(&name), Transform::from_rotation(turn).with_translation(vec3(0.0, 0.0, near)), None);
            }
            (model, SIZE, 0.25)
        }
        Shot::Good(good) => {
            let name = match good {
                Good::Food => "carried:food",
                Good::Wood => "pile:wood",
                Good::Stone => "pile:stone",
                Good::Ore => "pile:ore",
                Good::Lore => &format!("lore{}", age + 1),
                Good::Tools | Good::Metal | Good::Coin => "pile:metal",
                Good::Brick => "pile:brick",
                Good::Cloth => "pile:cloth",
                Good::Coal => "pile:coal",
                Good::Steel => "pile:steel",
                Good::Oil => "pile:oil",
                Good::Plastic => "pile:plastic",
                Good::Crystal => "pile:crystal",
                Good::Prism => "pile:prism",
                Good::Uranium => "pile:uranium",
            };
            (library.copy(name), SIZE, TURN)
        }
        Shot::House(make, ground, age) => {
            let mut model = library.copy(&town::shape(make, ground, age, 0));
            model.trim(-SOIL);
            if make == Make::Hearth {
                model.add(library.model("flame"), Transform::from_translation(town::FIRE).with_scale(Vec3::splat(0.8)), None);
            }
            if make == Make::Wonder {
                model.add(library.model(&town::heart(ground)), Transform::IDENTITY, None);
            }
            (model, SIZE, TURN)
        }
    }
}

/// Ouvre le studio au démarrage, et quand les joueurs changent de couleurs ou la personne d'époque.
fn open(
    mut commands: Commands,
    mut studio: ResMut<Studio>,
    (library, paints, look, session): (Res<Library>, Res<Paints>, Res<Look>, Res<Session>),
    (mut meshes, mut images): (ResMut<Assets<Mesh>>, ResMut<Assets<Image>>),
    old: Query<Entity, With<Prop>>,
) {
    let dyes = [0, 1, 2, 3].map(|k| TEAMS[k]);
    let home = session.play.as_ref().map_or(Biome::Meadow, Play::home);
    let now = Scene { age: look.age, home };
    // Un film traverse les époques en quelques secondes : la dernière planche suffit, elle a le foyer de chacune.
    if studio.dyes == Some((dyes, now)) || session.film().is_some() {
        return;
    }
    (studio.dyes, studio.steady, studio.count) = (Some((dyes, now)), 0.0, 0);
    studio.taken.clear();
    old.iter().for_each(|e| commands.entity(e).despawn());

    let layer = RenderLayers::layer(LAYER);
    let way = vec3(0.0, PITCH.sin(), PITCH.cos());
    let eye = Transform::from_translation(PLACE + way * AWAY).looking_at(PLACE, Vec3::Y);
    let (right, up) = (*eye.right(), *eye.up());
    for (k, shot) in shots(now).enumerate() {
        let (model, size, turn) = dressed(&library, shot, now);
        let turn = Quat::from_rotation_y(turn);
        // Ce qu'il occupe vu d'ici, pour qu'il remplisse sa case sans en sortir.
        let seen = model.points().map(|p| turn * p * size).map(|p| vec2(p.dot(right), p.dot(up)));
        let (low, high) = seen.fold((Vec2::MAX, Vec2::MIN), |(low, high), p| (low.min(p), high.max(p)));
        let scale = ROOM * FILL / (high - low).max_element();
        let (i, j) = ((slot(k) % ACROSS) as f32, (slot(k) / ACROSS) as f32);
        let spot = vec2(i + 0.5 - ACROSS as f32 / 2.0, DOWN as f32 / 2.0 - j - 0.5) * ROOM - (low + high) / 2.0 * scale;
        let at = PLACE + right * spot.x + up * spot.y + way * (i + j) * STEP;
        let skin = SKINS[k % SKINS.len()];
        // Un comptoir n'est à personne, sa bannière non plus.
        let dye = if let Shot::Stall(_) = shot { CREAM } else { dyes[0] };
        let tag = if let Shot::Giant(ground) = shot { library::giant(ground, 0.0, 0.7) } else { tag(dye, skin) };
        let mut sitter = commands.spawn((
            Prop,
            (Mesh3d(meshes.add(model.mesh())), MeshMaterial3d(paints.still.clone()), tag),
            Transform::from_translation(at).with_rotation(turn).with_scale(Vec3::splat(size * scale)),
            layer.clone(),
        ));
        if k < OWNED {
            sitter.insert(Sitter(skin));
        }
    }

    let shadows = CascadeShadowConfigBuilder {
        num_cascades: 1,
        minimum_distance: AWAY - STEP * (ACROSS + DOWN) as f32 - ROOM,
        maximum_distance: AWAY + ROOM,
        ..default()
    };
    commands.spawn((Prop, sunlight(), CascadeShadowConfig::from(shadows), layer.clone()));

    let mut film = Image::new_target_texture(FILM.0 as u32, FILM.1 as u32, TextureFormat::Rgba8UnormSrgb, None);
    film.texture_descriptor.usage |= TextureUsages::COPY_SRC;
    let film = images.add(film);
    let (width, height) = (ACROSS as f32 * ROOM, DOWN as f32 * ROOM);
    commands.spawn((
        Prop,
        Camera3d::default(),
        Camera { order: -1, clear_color: ClearColorConfig::Custom(Color::NONE), ..default() },
        RenderTarget::Image(film.clone().into()),
        Projection::Orthographic(OrthographicProjection {
            scaling_mode: ScalingMode::Fixed { width, height },
            far: AWAY * 2.0,
            ..OrthographicProjection::default_3d()
        }),
        (Hdr, Msaa::Sample4, Tonemapping::None, DebandDither::Disabled, Grade::flat()),
        eye,
        layer,
    ));
    commands.spawn((Prop, Readback::texture(film))).observe(develop);
}

/// Tout le monde est-il sur la photo ? Les modèles arrivent quand la carte graphique est prête.
fn whole(film: &[u8]) -> bool {
    let shown = |k: usize| {
        let (x, y) = (k % ACROSS * CELL, k / ACROSS * CELL);
        (0..CELL).step_by(4).any(|j| (0..CELL).step_by(4).any(|i| film[((y + j) * FILM.0 + x + i) * 4 + 3] == 255))
    };
    film.len() == FILM.0 * FILM.1 * 4 && (0..OWNED).chain(COMMON..FACES).all(shown)
}

fn develop(
    film: On<ReadbackComplete>,
    mut commands: Commands,
    time: Res<Time<Real>>,
    mut studio: ResMut<Studio>,
    mut images: ResMut<Assets<Image>>,
    mut sitters: Query<(&mut MeshTag, &Sitter)>,
    props: Query<Entity, With<Prop>>,
) {
    let Some((dyes, now)) = studio.dyes.filter(|_| props.contains(film.entity)) else { return };
    if !whole(&film.data) {
        (studio.steady, studio.count) = (0.0, 0);
        return;
    }
    studio.steady += time.delta_secs();
    studio.count += 1;
    if studio.steady < STEADY || studio.count < NEXT {
        return;
    }
    studio.count = 0;
    let line = FILM.0 * CELL * 4;
    let kept = if studio.taken.is_empty() { DOWN } else { TEAM };
    studio.taken.extend_from_slice(&film.data[..kept * line]);
    let next = 1 + (studio.taken.len() / line - DOWN) / TEAM;
    if next == 1 || next == dyes.len() {
        // Les siennes d'abord : on les voit dès l'accueil, sans attendre celles des autres.
        let mut sheet = studio.taken.clone();
        sheet.resize(SHEET * line, 0);
        images.insert(studio.sheet.id(), printed(sheet)).ok();
        (studio.shown, studio.prints) = (now, studio.prints + 1);
    }
    if let Some(dye) = dyes.get(next) {
        sitters.iter_mut().for_each(|(mut t, sitter)| *t = tag(*dye, sitter.0));
        return;
    }
    studio.taken = Vec::new();
    props.iter().for_each(|e| commands.entity(e).despawn());
}

/// Moitié plus petite. Le vide autour n'assombrit pas les bords.
fn halved(from: &[u8], wide: usize) -> Vec<u8> {
    let (w, h) = (wide / 2, from.len() / wide / 8);
    let mut out = Vec::with_capacity(w * h * 4);
    for y in 0..h {
        for x in 0..w {
            let four = [(0, 0), (1, 0), (0, 1), (1, 1)].map(|(i, j)| {
                let at = ((y * 2 + j) * wide + x * 2 + i) * 4;
                [0, 1, 2, 3].map(|c| u32::from(from[at + c]))
            });
            let full: u32 = four.iter().map(|p| p[3]).sum();
            let mix = |c: usize| (four.iter().map(|p| p[c] * p[3]).sum::<u32>() / full.max(1)) as u8;
            out.extend([mix(0), mix(1), mix(2), (full / 4) as u8]);
        }
    }
    out
}

/// La planche, avec ses réductions pour rester propre dans un petit bouton.
fn printed(whole: Vec<u8>) -> Image {
    let size = Extent3d { width: FILM.0 as u32, height: (whole.len() / FILM.0 / 4) as u32, depth_or_array_layers: 1 };
    let mut image = Image::new_uninit(size, TextureDimension::D2, TextureFormat::Rgba8UnormSrgb, RenderAssetUsages::RENDER_WORLD);
    let (mut all, mut last) = (whole.clone(), whole);
    for level in 0..LEVELS as usize - 1 {
        last = halved(&last, FILM.0 >> level);
        all.extend_from_slice(&last);
    }
    image.texture_descriptor.mip_level_count = LEVELS;
    // Sans `COPY_DST` : Bevy réécrirait la planche sur place, et seulement en grand. Les réductions resteraient vides.
    image.texture_descriptor.usage = TextureUsages::TEXTURE_BINDING;
    image.data = Some(all);
    image.sampler = textures::sampler(false);
    image
}

pub struct StudioPlugin;

impl Plugin for StudioPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Studio>().add_systems(Update, open);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn everyone_has_their_own_photo() {
        let now = Scene { age: 2, home: Biome::Forest };
        // Chez soi à l'époque du moment, le même bâtiment est photographié deux fois : on montre la première.
        // Les Merveilles, elles, ne changent pas d'une époque à l'autre.
        let twice = |shot: Shot| matches!(shot, Shot::House(_, Biome::Forest, 2) | Shot::House(Make::Wonder, Biome::Forest, _));
        assert!(shots(now).enumerate().all(|(k, shot)| rank(shot, now) == slot(k) || twice(shot)));
        assert_eq!(slot(shots(now).count()), FACES);
        // Aucune carte graphique n'accepte à coup sûr une image plus haute.
        const { assert!(SHEET * CELL <= 8192) };
        // La première rangée ne doit pas passer derrière l'appareil.
        assert!(STEP * (ACROSS + DOWN) as f32 + ROOM < AWAY);
    }

    #[test]
    fn every_find_has_its_model() {
        let library = Library::default();
        for home in Biome::INLAND {
            let now = Scene { age: 0, home };
            for shot in Lesson::all().map(Shot::Lesson).chain(Creed::ALL.map(Shot::Creed)).chain(Biome::ALL.map(Shot::Giant)) {
                assert!(dressed(&library, shot, now).0.points().count() > 0, "{shot:?}, {home:?}");
            }
        }
    }

    #[test]
    fn a_smaller_photo_keeps_its_colours() {
        // Deux points orange, deux points vides : à moitié transparent, et toujours orange.
        let four = [[200, 100, 0, 255], [0; 4], [200, 100, 0, 255], [0; 4]].concat();
        assert_eq!(halved(&four, 2), [200, 100, 0, 127]);
        let sheet = printed(vec![255; FILM.0 * SHEET * CELL * 4]);
        let points: usize = (0..LEVELS).map(|l| (FILM.0 >> l) * ((SHEET * CELL) >> l)).sum();
        assert_eq!(sheet.data.map(|d| d.len()), Some(points * 4));
        assert!(!sheet.texture_descriptor.usage.contains(TextureUsages::COPY_DST));
    }
}
