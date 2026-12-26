//! Le caractère de l'île à l'écran : son nom et ses mots, ce qui annonce chaque événement, la mer qui monte, le volcan.
//!
//! Les pousses sont dans `land`, avec les autres arbres ; la brume qui revient, dans `look::veil`.

use std::f32::consts::TAU;

use bevy::asset::RenderAssetUsages;
use bevy::light::NotShadowCaster;
use bevy::mesh::{PrimitiveTopology, VertexAttributeValues};
use bevy::prelude::*;
use sim::grid::HEX;
use sim::math::{Rng, hash_text};
use sim::temper::{ASHES, BLAST, FERTILE, FLOOD, RUMBLE, SALVO, SWELL, TIDE};
use sim::{Event, GameMap, Make, Rules, Temper, World};

use crate::about;
use crate::eye::{Eye, Posed};
use crate::fire::{Heat, Tinder};
use crate::game::{Isle, Session, Status};
use crate::giant::Tremor;
use crate::hand::Hand;
use crate::herald::Herald;
use crate::hud::Paused;
use crate::land::{Afloat, FLOATS};
use crate::lava::Torch;
use crate::look::library::{Library, Model, SIZE, piece};
use crate::look::studio::{Shot, Studio, Token};
use crate::look::veil::Veil;
use crate::look::{Paints, Sky};
use crate::marks::{Ink, Marks};
use crate::palette::rgb;
use crate::puff::{Fluff, Puffs};
use crate::relief::{HIGH, Relief, dice, place, seed_at, smooth, unplace};
use crate::settings::Settings;
use crate::sound::{Noise, Sound};
use crate::text::{Lang, T, clock};
use crate::ui::{BAD, INK, Look, NIGHT, Rise, SOFT, column, row};
use crate::volcano;

pub const SECOND: u32 = 20;
/// Le temps que la carte de l'île reste à l'écran en arrivant.
const STAY: f32 = 13.0;
/// La mer se retire en ce temps-là, à cheval sur la fin de la marée haute.
const EBB: f32 = 200.0;
/// Le vol d'une bombe, en pas, et jusqu'où elle monte.
const FLIGHT: f32 = 46.0;
const ARC: f32 = 6.5;
/// Le temps qu'un sol brûlé reste noir.
const BURNT: f32 = 70.0;
/// Le volcan se remet à gronder tant que rien n'est tombé.
const GROWL: f32 = 8.0;
/// Entre deux rappels que la brume revient.
const REMIND: f32 = 240.0;

// ------------------------------------------------------------ les mots

/// Le nom de l'île, tiré de sa graine : il se prononce pareil en français, en anglais et en espagnol.
pub fn christen(seed: &str) -> String {
    const FIRST: [&str; 24] = [
        "Al", "Bal", "Bel", "Bor", "Cal", "Dal", "Dor", "El", "Fal", "Gal", "Il", "Kal", "Lan", "Lor", "Mar", "Ner", "Nor", "Or",
        "Pal", "Ral", "Sol", "Tal", "Tor", "Val",
    ];
    const MIDDLE: [&str; 14] = ["a", "a", "e", "i", "o", "o", "u", "ama", "ava", "ena", "ila", "ora", "una", "ano"];
    const LAST: [&str; 18] =
        ["dor", "ran", "lis", "mar", "nia", "ro", "ta", "va", "ren", "lan", "dia", "ria", "na", "mir", "ros", "tis", "vel", "mo"];
    let mut rng = Rng::new(hash_text(&format!("{seed}:name")));
    [&FIRST[..], &MIDDLE, &LAST].map(|part| part[rng.below(part.len())]).concat()
}

/// Son signe, son nom, et ce qu'il change en deux phrases.
pub fn words(temper: Temper) -> (Token, T, T) {
    match temper {
        Temper::Calm => (Token::Calm, T::CalmName, T::CalmHint),
        Temper::Tides => (Token::Tides, T::TidesName, T::TidesHint),
        Temper::Wild => (Token::Wild, T::WildName, T::WildHint),
        Temper::Mist => (Token::Mist, T::MistName, T::MistHint),
        Temper::Fire => (Token::Fire, T::FireName, T::FireHint),
        Temper::Long => (Token::Long, T::LongName, T::LongHint),
    }
}

/// L'île que l'on regarde, et ce que l'on en dit.
pub struct Isleland<'a> {
    pub map: &'a GameMap,
    pub rules: &'a Rules,
    pub me: usize,
}

impl Isleland<'_> {
    /// Le terrain où l'on naît, puis le caractère de l'île : une image, un nom, deux phrases.
    fn lines(
        &self,
        p: &mut ChildSpawnerCommands,
        (look, studio): (&Look, &Studio),
        lang: Lang,
        (size, title, text): (f32, f32, f32),
    ) {
        let home = self.map.home(self.me);
        let (land, soil) = about::ground(home);
        let (sign, name, hint) = words(self.map.temper.under(self.rules));
        let born = lang.with(T::BornIn, lang.get(land).to_lowercase());
        for (k, name, hint) in [(0, born.as_str(), soil), (1, lang.get(name), hint)] {
            p.spawn((row(size * 0.24), Pickable::IGNORE)).with_children(|p| {
                let cell = Node { width: px(size), flex_shrink: 0.0, justify_content: JustifyContent::Center, ..default() };
                p.spawn((cell, Pickable::IGNORE)).with_children(|p| match k {
                    0 => _ = p.spawn(studio.photo(Shot::House(Make::Hearth, home, 0), self.me, size, 1.0)),
                    _ => _ = p.spawn(studio.token(sign, size)),
                });
                p.spawn((Node { flex_grow: 1.0, flex_basis: px(0), ..column(2.0) }, Pickable::IGNORE)).with_children(|p| {
                    p.spawn(look.strong(name, title, INK));
                    p.spawn(look.text(lang.get(hint), text, SOFT));
                });
            });
        }
    }
}

/// Au menu et dans la pause : tout, en petit. Sa place reste prise pendant que l'île se dessine.
pub fn story(p: &mut ChildSpawnerCommands, look: &Look, studio: &Studio, lang: Lang, isle: Option<Isleland>) {
    p.spawn((Node { min_height: px(130), flex_shrink: 0.0, ..column(5.0) }, Pickable::IGNORE)).with_children(|p| {
        if let Some(isle) = isle {
            isle.lines(p, (look, studio), lang, (58.0, 17.0, 15.0));
        }
    });
}

/// La même chose dans son cadre, sous le nom de l'île.
pub fn plate(p: &mut ChildSpawnerCommands, look: &Look, studio: &Studio, lang: Lang, isle: Isleland) {
    let node =
        Node { padding: UiRect::axes(px(14), px(9)), border_radius: look.theme().corners(0.6), flex_shrink: 0.0, ..column(5.0) };
    p.spawn((node, BackgroundColor(rgb(NIGHT).with_alpha(0.55)), Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.title(&christen(&isle.map.setup.seed), 23.0));
        story(p, look, studio, lang, Some(isle));
    });
}

#[derive(Component)]
struct Card;

/// En arrivant : l'île se présente, puis laisse la place. On clique au travers.
fn welcome(
    mut commands: Commands,
    time: Res<Time<Real>>,
    (session, look, studio, settings, paused): (Res<Session>, Res<Look>, Res<Studio>, Res<Settings>, Res<Paused>),
    old: Query<Entity, With<Card>>,
    (mut since, mut last): (Local<(u32, f32)>, Local<Option<(Lang, usize)>>),
) {
    let play = session.play.as_ref().filter(|play| play.world.tick < STAY as u32 * SECOND * u32::from(play.speed));
    if since.0 != session.games {
        *since = (session.games, 0.0);
    }
    since.1 += time.delta_secs().min(0.1);
    let play = play.filter(|_| since.1 < STAY && !paused.0);
    let now = play.map(|_| (settings.lang, look.age));
    if *last == now {
        return;
    }
    let first = last.is_none();
    *last = now;
    old.iter().for_each(|e| commands.entity(e).despawn());
    let (Some(play), lang) = (play, settings.lang) else { return };
    let isle = Isleland { map: &play.world.map, rules: &play.world.rules, me: usize::from(play.me) };
    let across = Node {
        position_type: PositionType::Absolute,
        top: percent(15),
        width: percent(100),
        justify_content: JustifyContent::Center,
        ..default()
    };
    commands.spawn((Card, across, Pickable::IGNORE)).with_children(|p| {
        let node = Node { width: px(610), padding: UiRect::axes(px(30), px(22)), ..column(14.0) };
        let rise = Rise::from(0.0, if first { 30.0 } else { 0.0 });
        p.spawn((look.theme().panel(node), rise, Pickable::IGNORE)).with_children(|p| {
            p.spawn(look.title(&christen(&isle.map.setup.seed), 46.0));
            let line = Node { height: px(1), ..default() };
            p.spawn((line, BackgroundColor(rgb(look.accent()).with_alpha(0.45)), Pickable::IGNORE));
            isle.lines(p, (&look, &studio), lang, (84.0, 22.0, 17.0));
        });
    });
}

// ------------------------------------------------------------ les annonces

/// Ce qui se prépare ou se passe sur l'île.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
enum Omen {
    #[default]
    None,
    Swell,
    Flood,
    Rumble,
    Salvo,
    Cold,
}

impl Omen {
    /// Et dans combien de pas cela change.
    fn of(world: &World) -> (Self, u32) {
        if let Some(tide) = world.tide() {
            return match tide.high {
                true => (Self::Flood, tide.left),
                false if tide.left <= SWELL => (Self::Swell, tide.left),
                false => (Self::None, 0),
            };
        }
        let (year, deep) = (world.year(), world.deep());
        if deep > 0 && year.winter() && (deep + 1..=deep + SWELL).contains(&year.left) {
            return (Self::Cold, year.left - deep);
        }
        match world.eruption() {
            Some(e) if world.tick < e.start + RUMBLE => (Self::Rumble, e.start + RUMBLE - world.tick),
            Some(e) if world.tick < e.end() => (Self::Salvo, e.end() - world.tick),
            _ => (Self::None, 0),
        }
    }

    fn words(self) -> Option<(Token, T, u32)> {
        Some(match self {
            Self::None => return None,
            Self::Swell => (Token::Tides, T::TideComes, BAD),
            Self::Flood => (Token::Tides, T::TideHigh, INK),
            Self::Rumble => (Token::Fire, T::FireWakes, BAD),
            Self::Salvo => (Token::Fire, T::FireFalls, BAD),
            Self::Cold => (Token::Long, T::DeepComes, BAD),
        })
    }
}

#[derive(Component)]
struct Banner;

#[derive(Component)]
struct Countdown;

/// En haut, au milieu : ce qui vient, et dans combien de temps.
fn announce(
    mut commands: Commands,
    (session, look, studio, settings): (Res<Session>, Res<Look>, Res<Studio>, Res<Settings>),
    old: Query<Entity, With<Banner>>,
    mut counts: Query<&mut Text, With<Countdown>>,
    mut last: Local<Option<(Omen, bool, Lang, usize)>>,
) {
    // Une connexion perdue prend cette place.
    let calm = |s: &Session| s.status != Status::Reconnecting;
    let play = session.play.as_ref().filter(|play| calm(&session) && !play.desync && play.behind() <= 30 && !play.over());
    let (omen, left) = play.map_or_else(Default::default, |play| Omen::of(&play.world));
    let shown = clock(left.div_ceil(SECOND));
    // Le bandeau de la faim et du froid garde sa place : on se met dessous.
    let below = play.is_some_and(|play| play.world.weary(play.me));
    let now = omen.words().map(|_| (omen, below, settings.lang, look.age));
    if *last == now {
        for mut text in counts.iter_mut().filter(|t| t.0 != shown) {
            text.0.clone_from(&shown);
        }
        return;
    }
    let first = last.is_none();
    *last = now;
    old.iter().for_each(|e| commands.entity(e).despawn());
    let Some((sign, text, color)) = omen.words() else { return };
    let across = Node {
        position_type: PositionType::Absolute,
        top: px(if below { 150 } else { 104 }),
        width: percent(100),
        justify_content: JustifyContent::Center,
        ..default()
    };
    commands.spawn((Banner, across, Pickable::IGNORE)).with_children(|p| {
        let node = Node { padding: UiRect::new(px(12), px(20), px(4), px(4)), ..row(12.0) };
        let rise = Rise::from(0.0, if first { -20.0 } else { 0.0 });
        p.spawn((look.theme().panel(node), rise, Pickable::IGNORE)).with_children(|p| {
            p.spawn(studio.token(sign, 62.0));
            p.spawn(look.strong(settings.lang.get(text), 19.0, INK));
            let room = Node { min_width: px(46), ..default() };
            p.spawn((Countdown, look.strong(&shown, 21.0, color), room));
        });
    });
}

/// Ce que l'on a déjà annoncé dans cette partie.
#[derive(Default)]
struct Told {
    game: u32,
    omen: Omen,
    growl: f32,
    mist: f32,
    wild: bool,
    /// L'éruption dont on a dit que la lave passerait sur notre village.
    lava: Option<u32>,
}

/// Le bruit de chaque événement, et ce que l'on apprend quand il finit.
fn tell(
    time: Res<Time>,
    (session, settings, veil): (Res<Session>, Res<Settings>, Res<Veil>),
    mut herald: ResMut<Herald>,
    mut sound: Sound,
    mut told: Local<Told>,
) {
    let Some(play) = session.play.as_ref().filter(|play| !play.over()) else { return };
    let (world, lang) = (&play.world, settings.lang);
    let (omen, left) = Omen::of(world);
    if told.game != session.games {
        *told = Told { game: session.games, omen, ..default() };
    }
    let dt = time.delta_secs();
    let grid = &world.map.terrain.grid;
    let spot = |cell: usize| {
        let (x, z) = grid.center(cell);
        place(&world.map, x, z)
    };
    let craters = world.map.terrain.craters.iter().map(|&c| spot(c));
    let was = std::mem::replace(&mut told.omen, omen);
    match (was, omen) {
        (a, b) if a == b => {}
        (_, Omen::Swell) => sound.play(Noise::Surf),
        (_, Omen::Cold) => sound.play(Noise::Season),
        (_, Omen::Rumble) => {
            told.growl = 0.0;
            herald.last = craters.clone().next().or(herald.last);
            herald.pulses.extend(craters.map(|at| (at, 0.0)));
        }
        (Omen::Flood, _) => {
            sound.play(Noise::Surf);
            herald.say(Token::Tides, lang.get(T::TideGone).into(), INK, None);
        }
        (Omen::Salvo, _) => herald.say(Token::Fire, lang.get(T::AshLies).into(), INK, craters.clone().next()),
        _ => {}
    }
    if omen == Omen::Rumble && left > 3 * SECOND {
        told.growl -= dt;
        if told.growl <= 0.0 {
            told.growl = GROWL;
            sound.play(Noise::Rumble);
        }
    }
    // Le trajet est déjà connu : on prévient qui a bâti dessus.
    let rumbling = world.eruption().map(|e| e.start).filter(|_| omen == Omen::Rumble);
    if rumbling.is_some()
        && told.lava != rumbling
        && let Some(b) = world.buildings.iter().find(|b| b.owner == play.me && world.doomed(b))
    {
        told.lava = rumbling;
        let at = place(&world.map, b.x, b.z);
        sound.play(Noise::Alert);
        herald.pulses.push((at, 0.0));
        herald.say(Token::Fire, lang.get(T::LavaComes).into(), BAD, Some(at));
    }
    told.mist -= dt;
    if veil.closing && told.mist <= 0.0 {
        told.mist = REMIND;
        herald.say(Token::Mist, lang.get(T::MistComes).into(), INK, None);
    }
    if !told.wild && world.temper() == Temper::Wild {
        let seen = |s: &sim::temper::Sapling| {
            let (x, z) = grid.center(s.cell as usize);
            s.grown(world.tick) > 250 && play.sees(x, z)
        };
        if let Some(young) = world.saplings.iter().find(|s| seen(s)) {
            told.wild = true;
            herald.say(Token::Wild, lang.get(T::WildGains).into(), INK, Some(spot(young.cell as usize)));
        }
    }
}

// ------------------------------------------------------------ la mer

/// La hauteur de la mer : elle monte tout le temps qu'on l'annonce, et se retire autour de la fin.
fn level(world: &World, part: f32) -> f32 {
    let Some(tide) = world.tide() else { return 0.0 };
    let left = tide.left as f32 - part;
    let (high, low) = (FLOOD as f32, (TIDE - FLOOD) as f32);
    // Depuis la fin de la dernière marée haute, en pas ; négatif juste avant.
    let since = if tide.high { -left } else { low - left };
    let ebb = if tide.high || world.tick >= TIDE { 1.0 - smooth(-EBB / 2.0, EBB / 2.0, since) } else { 0.0 };
    let rise = if tide.high { smooth(0.0, 40.0, high - left).max(0.96) } else { smooth(SWELL as f32, 0.0, left) * 0.96 };
    HIGH * if tide.high { rise.min(ebb) } else { rise.max(ebb) }
}

fn sea(session: Res<Session>, isle: Res<Isle>, mut sky: ResMut<Sky>, mut afloat: Query<&mut Transform, With<Afloat>>) {
    let tides = isle.map.as_ref().is_some_and(|map| map.temper == Temper::Tides);
    let level = session.play.as_ref().map_or(0.0, |play| level(&play.world, play.part));
    // Par marches trop petites pour l'œil : la matière n'est pas renvoyée à chaque image.
    let to = vec4((level * 800.0).round() / 800.0, if tides { HIGH } else { 0.0 }, 0.0, 0.0);
    if sky.tide != to {
        sky.tide = to;
        afloat.iter_mut().for_each(|mut at| at.translation.y = FLOATS + to.x);
    }
}

// ------------------------------------------------------------ le volcan

/// De quoi montrer le feu et la fumée.
#[derive(Resource)]
pub struct Forge {
    ball: Handle<Mesh>,
    rock: Handle<Mesh>,
    pub plume: Handle<Mesh>,
    pub ember: Handle<StandardMaterial>,
    pub blaze: Handle<StandardMaterial>,
    pub clod: Handle<StandardMaterial>,
    magma: Handle<StandardMaterial>,
    burnt: Handle<StandardMaterial>,
    hot: Handle<StandardMaterial>,
    zone: Handle<StandardMaterial>,
}

/// Tout ce que le volcan crache, à ôter quand la partie change.
#[derive(Component)]
struct Fiery;

/// Une bouffée ou une braise : sa vitesse, sa chute, son âge et sa vie, sa taille au début et à la fin.
#[derive(Component, Clone, Copy)]
pub struct Puff {
    pub push: Vec3,
    pub fall: f32,
    pub age: f32,
    pub life: f32,
    pub size: (f32, f32),
}

/// La fumée d'une éruption, et sa taille quand elle est au plus fort.
#[derive(Component)]
struct Column(f32);

const COLUMN: [f32; 2] = [1.55, 2.2];

#[derive(Component)]
struct Bolide;

/// Là où une bombe va tomber.
#[derive(Component)]
struct Zone((i32, i32));

/// Ce qu'une bombe laisse là où elle est tombée : depuis combien de temps, sa taille, le temps qu'il met à venir, et celui
/// qu'il reste.
#[derive(Component)]
struct Scorch {
    age: f32,
    size: f32,
    grows: f32,
    long: f32,
}

/// Une bombe en l'air : sa grosseur, et celle de ses braises.
const BOLIDE: f32 = 0.36;
/// Au-delà, chacune fume un peu moins.
const CROWD: usize = 10;

/// Le bord d'un petit cratère : ce que le choc a soulevé, penché vers le dehors.
fn pit(library: &Library) -> Model {
    let mut all = Model::default();
    for k in 0..13 {
        let a = (k as f32 + 0.7 * dice(k * 5 + 1)) / 13.0 * TAU;
        let way = vec3(a.sin(), 0.0, a.cos());
        let far = 0.4 + 0.09 * dice(k * 5 + 2) + if k % 4 == 3 { 0.22 } else { 0.0 };
        let size = SIZE * (0.65 + 0.4 * dice(k * 5 + 3)) * if k % 4 == 3 { 0.6 } else { 1.0 };
        let lean = Quat::from_axis_angle(Vec3::Y.cross(way), 0.35 + 0.5 * dice(k * 5 + 4)) * Quat::from_rotation_y(a * 3.0);
        let at =
            Transform::from_translation(way * far - Vec3::Y * 0.03).with_rotation(lean).with_scale(vec3(size, size * 0.8, size));
        all.add(library.model(["cinder0", "cinder1"][k as usize % 2]), at, None);
    }
    all
}

/// Un rond qui épouse le sol, bosses comprises.
fn drape(relief: &Relief, middle: Vec2, radius: f32) -> Mesh {
    const SIDES: usize = 28;
    const RINGS: usize = 6;
    let spot = |ring: usize, side: usize| {
        let a = side as f32 / SIDES as f32 * TAU;
        let p = middle + vec2(a.sin(), a.cos()) * radius * ring as f32 / RINGS as f32;
        [p.x, relief.floor(p) + 0.09, p.y]
    };
    let piece = |(r, k)| [spot(r, k), spot(r + 1, k), spot(r + 1, k + 1), spot(r, k), spot(r + 1, k + 1), spot(r, k + 1)];
    let at: Vec<[f32; 3]> = (0..RINGS).flat_map(|r| (0..SIDES).map(move |k| (r, k))).flat_map(piece).collect();
    Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::default())
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, vec![[0.0, 1.0, 0.0]; at.len()])
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, at)
}

/// Une tache aux bords déchirés, noire au milieu et rien au bord, couchée sur le sol autour de `at`.
fn blot(relief: &Relief, at: Vec3, radius: f32, seed: u32) -> Mesh {
    const SIDES: usize = 26;
    const INK: [(f32, f32); 5] = [(0.0, 0.82), (0.3, 0.8), (0.55, 0.62), (0.78, 0.3), (1.0, 0.0)];
    let spot = |ring: usize, side: usize| {
        let a = (side % SIDES) as f32 / SIDES as f32 * TAU;
        let torn = 0.72 + 0.28 * dice(seed + (side % SIDES) as u32 * 7);
        let off = vec2(a.sin(), a.cos()) * radius * INK[ring].0 * torn;
        ([off.x, relief.floor(at.xz() + off) + 0.05 - at.y, off.y], [1.0, 1.0, 1.0, INK[ring].1])
    };
    let piece = |(r, k)| [spot(r, k), spot(r + 1, k), spot(r + 1, k + 1), spot(r, k), spot(r + 1, k + 1), spot(r, k + 1)];
    let all = (0..INK.len() - 1).flat_map(|r| (0..SIDES).map(move |k| (r, k))).flat_map(piece);
    let (at, ink): (Vec<[f32; 3]>, Vec<[f32; 4]>) = all.unzip();
    Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::default())
        .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, vec![[0.0, 1.0, 0.0]; at.len()])
        .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, at)
        .with_inserted_attribute(Mesh::ATTRIBUTE_COLOR, ink)
}

fn prepare(mut commands: Commands, mut meshes: ResMut<Assets<Mesh>>, mut materials: ResMut<Assets<StandardMaterial>>) {
    let magma = materials.add(StandardMaterial {
        base_color: Color::srgb_u8(70, 40, 32),
        emissive: LinearRgba::rgb(0.62, 0.1, 0.006),
        perceptual_roughness: 1.0,
        ..default()
    });
    let mut haze = |color: Color, unlit: bool| {
        let alpha_mode = if color.alpha() < 1.0 { AlphaMode::Blend } else { AlphaMode::Opaque };
        materials.add(StandardMaterial { base_color: color, alpha_mode, unlit, perceptual_roughness: 1.0, ..default() })
    };
    // Une bombe est un caillou anguleux, encore rouge.
    let mut rock = Sphere::new(1.0).mesh().ico(1).expect("une petite boule");
    if let Some(VertexAttributeValues::Float32x3(points)) = rock.attribute_mut(Mesh::ATTRIBUTE_POSITION) {
        for p in points {
            let far = 0.78 + 0.44 * dice(seed_at(Vec3::from(*p).xz() * 9.0 + p[1] * 5.0));
            *p = p.map(|v| v * far);
        }
    }
    rock.duplicate_vertices();
    rock.compute_flat_normals();
    commands.insert_resource(Forge {
        rock: meshes.add(rock),
        magma,
        ember: haze(Color::linear_rgb(1.35, 0.27, 0.015), true),
        blaze: haze(Color::linear_rgb(2.4, 1.15, 0.16), true),
        zone: haze(Color::linear_rgba(1.5, 0.1, 0.07, 0.3), true),
        clod: haze(Color::srgb_u8(58, 46, 40), false),
        burnt: haze(Color::srgba_u8(20, 15, 13, 254), true),
        hot: haze(Color::linear_rgba(2.1, 0.42, 0.02, 0.99), true),
        ball: meshes.add(Sphere::new(1.0).mesh().ico(2).expect("une petite boule")),
        plume: meshes.add(volcano::puffs()),
    });
}

impl Forge {
    pub fn puff(&self, commands: &mut Commands, ink: &Handle<StandardMaterial>, at: Vec3, puff: Puff) {
        // Une motte est anguleuse ; une braise, non.
        let mesh = if *ink == self.clod { &self.rock } else { &self.ball };
        let look = (Mesh3d(mesh.clone()), MeshMaterial3d(ink.clone()), NotShadowCaster);
        commands.spawn((Fiery, puff, look, Transform::from_translation(at).with_scale(Vec3::splat(0.001))));
    }

    /// Une bombe touche le sol : un éclair, des braises et des mottes qui retombent, de la poussière chassée tout autour, et un
    /// petit cratère qui rougeoie, puis fume. Dans l'eau, une gerbe de vapeur.
    fn burst(
        &self,
        commands: &mut Commands,
        (paints, puffs, tinder, pit): (&Paints, &Puffs, &Tinder, &Handle<Mesh>),
        (relief, meshes): (&Relief, &mut Assets<Mesh>),
        (at, seed): (Vec3, u32),
    ) {
        let (up, wet) = (relief.normal(at.xz()), relief.coast(at.xz()) < 0.0);
        // Un éclair, puis des boules de feu inégales, qui s'éteignent en fumée.
        puffs.one(commands, Fluff::Flame, at + up * 0.5, Vec3::ZERO, (2.1, 0.3));
        for k in 0..18 {
            let s = seed.wrapping_mul(31) + k * 7;
            let (a, core) = ((k as f32 + dice(s)) * 2.4, k < 7);
            let way = vec3(a.sin(), 0.35 + dice(s + 1) * 1.1, a.cos());
            let (far, big) = if core { (0.25, 0.8) } else { (0.7, 0.5) };
            let puff = (big + dice(s + 3) * 0.5, 0.55 + dice(s + 2) * 0.65);
            puffs.one(commands, Fluff::Flame, at + way * far, way * (1.6 + dice(s + 4) * 2.4), puff);
        }
        for k in 0..34 {
            let s = seed.wrapping_mul(97) + k * 5;
            let a = (k as f32 + dice(s)) / 34.0 * TAU * 3.0;
            let way = vec3(a.sin(), 0.0, a.cos());
            let (ink, puff) = if k < 20 {
                let push = way * (1.6 + dice(s + 1) * 3.4) + Vec3::Y * (3.2 + dice(s + 2) * 4.4);
                let ink = if k % 3 == 0 { &self.blaze } else { &self.ember };
                (ink, Puff { push, fall: 10.0, age: 0.0, life: 0.6 + dice(s + 3) * 0.6, size: (0.14, 0.03) })
            } else {
                let push = way * (0.9 + dice(s + 1) * 2.2) + Vec3::Y * (2.6 + dice(s + 2) * 3.0);
                (&self.clod, Puff { push, fall: 9.0, age: 0.0, life: 0.7 + dice(s + 3) * 0.4, size: (0.12, 0.08) })
            };
            self.puff(commands, ink, at + way * 0.3 + Vec3::Y * 0.15, puff);
        }
        // Le souffle chasse la poussière au ras du sol, et la fumée roule vers le haut.
        puffs.ring(commands, if wet { Fluff::White } else { Fluff::Soot }, at, 0.9, 16);
        for k in 0..9 {
            let s = seed.wrapping_mul(53) + k * 11;
            let a = (k as f32 + dice(s)) * 2.4;
            let push = vec3(a.sin() * 0.55, 1.0 + 1.7 * dice(s + 1), a.cos() * 0.55);
            let from = at + vec3(a.sin(), 0.8, a.cos()) * 0.4 * dice(s + 2);
            puffs.one(
                commands,
                if wet { Fluff::White } else { Fluff::Black },
                from,
                push,
                (0.7 + 0.6 * dice(s + 3), 1.3 + 1.1 * dice(s + 4)),
            );
        }
        if wet {
            return;
        }
        let turn = Quat::from_rotation_arc(Vec3::Y, up) * Quat::from_rotation_y(dice(seed) * TAU);
        // Le noir épouse le sol, et rougeoie d'abord au milieu.
        for (radius, long, ink, above) in [(1.9, BURNT, &self.burnt, 0.0), (0.55, BURNT * 0.2, &self.hot, 0.015)] {
            let mesh = meshes.add(blot(relief, at, radius, seed));
            let spot = Transform::from_translation(at + Vec3::Y * above).with_scale(Vec3::splat(0.01));
            let mark = Scorch { age: 0.0, size: 1.0, grows: 0.01, long };
            commands.spawn((Fiery, mark, Mesh3d(mesh), MeshMaterial3d(ink.clone()), NotShadowCaster, spot));
        }
        let spot = Transform::from_translation(at).with_rotation(turn).with_scale(Vec3::splat(0.01));
        let rim = Scorch { age: 0.0, size: 1.0 + 0.25 * dice(seed + 9), grows: 0.12, long: BURNT };
        commands.spawn((Fiery, rim, piece(paints, pit.clone(), 0xff_ffff, 0xff_ffff), spot));
        // Le feu y couve un instant.
        let fire = tinder.light(paints, Heat { smoke: 0.0, glow: 0.7, soot: 0.0 }, at, 0.7 + 0.3 * dice(seed + 10));
        commands.spawn((Fiery, Torch(3.0 + 3.0 * dice(seed + 11)), fire));
        // La fumée enfle d'un coup, puis s'éteint bien avant que l'herbe revienne.
        let smoke = Scorch { age: 0.0, size: 0.42, grows: 0.8, long: BURNT * 0.34 };
        commands.spawn((Fiery, smoke, volcano::plume(self.plume.clone(), paints), spot));
    }
}

/// Le volcan fume, gronde, puis crache : les cercles d'abord, les bombes ensuite.
#[allow(clippy::too_many_arguments)]
fn erupt(
    mut commands: Commands,
    time: Res<Time>,
    (session, isle, forge, paints): (Res<Session>, Res<Isle>, Res<Forge>, Res<Paints>),
    (mut marks, mut meshes, mut library): (ResMut<Marks>, ResMut<Assets<Mesh>>, ResMut<Library>),
    (mut sound, puffs, tinder, eye, mut tremor): (Sound, Res<Puffs>, Res<Tinder>, Res<Eye>, ResMut<Tremor>),
    (old, zones): (Query<Entity, With<Fiery>>, Query<(Entity, &Zone)>),
    mut bolides: Query<(&mut Transform, &mut Visibility), With<Bolide>>,
    mut columns: Query<(&Column, &mut Transform, &mut Visibility), Without<Bolide>>,
    (mut game, mut beat, mut count): (Local<u32>, Local<f32>, Local<u32>),
) {
    let now = if session.play.is_some() { session.games } else { 0 };
    if *game != now {
        *game = now;
        old.iter().for_each(|e| commands.entity(e).despawn());
        return;
    }
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let world = &play.world;
    if world.temper() != Temper::Fire {
        return;
    }
    let dt = time.delta_secs().min(0.05);
    let spot = |x: i32, z: i32| {
        let p = place(&world.map, x, z);
        (p, vec3(p.x, relief.floor(p), p.y))
    };
    let craters = &relief.fires;
    // Il fume toujours un peu ; quand il se réveille, c'est une grande colonne, et des braises.
    let (every, force) = match Omen::of(world).0 {
        Omen::Rumble => (0.14, 0.75_f32),
        Omen::Salvo => (0.05, 1.0),
        _ => (f32::MAX, 0.0),
    };
    if columns.is_empty() && force > 0.0 {
        for (at, size) in craters.iter().flat_map(|at| COLUMN.map(|size| (*at, size))) {
            let place = Transform::from_translation(at).with_scale(Vec3::splat(0.001));
            commands.spawn((Fiery, Column(size), volcano::plume(forge.plume.clone(), &paints), place));
        }
    }
    for (column, mut at, mut seen) in &mut columns {
        let (now, to) = (at.scale.x / column.0, force.max(0.001));
        at.scale = Vec3::splat(column.0 * (now + (to - now).clamp(-dt / 9.0, dt / 6.0)));
        seen.set_if_neq(if now < 0.05 { Visibility::Hidden } else { Visibility::Inherited });
    }
    *beat += dt;
    if *beat > every {
        *beat = 0.0;
        let known = |at: &&Vec3| {
            let (x, z) = unplace(&world.map, at.xz());
            play.knows(x, z)
        };
        for at in craters.iter().filter(known) {
            *count = count.wrapping_add(1);
            let s = *count * 11;
            let a = dice(s) * TAU;
            let from = *at + vec3(a.cos() * 0.8, 0.1, a.sin() * 0.8);
            let push = vec3(a.sin() * 1.9, 4.5 + dice(s + 4) * 3.5, a.cos() * 1.9);
            forge.puff(&mut commands, &forge.ember, from, Puff { push, fall: 9.0, age: 0.0, life: 1.2, size: (0.15, 0.05) });
        }
    }
    // Où cela va tomber : un cercle, et un second qui se resserre jusqu'à la chute.
    let bombs = world.bombs();
    for (e, zone) in &zones {
        if !bombs.iter().any(|b| (b.x, b.z) == zone.0) {
            commands.entity(e).despawn();
        }
    }
    let mut flying = Vec::new();
    let crowd = 1 + (bombs.len() / CROWD) as u32;
    let start = world.eruption().map_or(0, |e| e.start);
    for bomb in &bombs {
        let (p, at) = spot(bomb.x, bomb.z);
        let left = (bomb.land as f32 - world.tick as f32 - play.part).max(0.0);
        if play.knows(bomb.x, bomb.z) {
            let far = BLAST as f32 / HEX as f32;
            marks.circle(relief, p, far, Ink::Bad);
            if !zones.iter().any(|(_, zone)| zone.0 == (bomb.x, bomb.z)) {
                let look = (Mesh3d(meshes.add(drape(relief, p, far * 0.97))), MeshMaterial3d(forge.zone.clone()));
                commands.spawn((Fiery, Zone((bomb.x, bomb.z)), look, NotShadowCaster));
            }
            let part = left / (bomb.land - start).max(1) as f32;
            marks.circle(relief, p, (far * part).max(0.12), Ink::Warn);
        }
        let from = craters.iter().copied().min_by(|a, b| a.distance(at).total_cmp(&b.distance(at)));
        if let Some(from) = from.filter(|_| left < FLIGHT) {
            let t = 1.0 - left / FLIGHT;
            let path = |t: f32| from.lerp(at, t) + Vec3::Y * ARC * 4.0 * t * (1.0 - t);
            let (here, own) = (path(t), (bomb.x ^ bomb.z) as u32 % 4096);
            let big = BOLIDE * (0.8 + 0.5 * dice(own));
            let turn = Quat::from_euler(EulerRot::XYZ, t * 7.0 + dice(own + 1) * TAU, t * 4.0, 0.0);
            flying.push(Transform::from_translation(here).with_scale(Vec3::splat(big)).with_rotation(turn));
            // Une chevelure de feu, puis une traînée noire où s'égrènent des braises : serrées pareil, qu'elle aille vite ou non.
            let was = path((t - dt * SECOND as f32 / FLIGHT).max(0.0));
            let steps = if dt > 0.0 { (here.distance(was) / 0.2).ceil().min(8.0) as u32 } else { 0 };
            for k in 0..steps {
                *count = count.wrapping_add(1);
                let s = count.wrapping_mul(7);
                let off = (vec3(dice(s), dice(s + 1), dice(s + 2)) - 0.5) * big;
                let (at, back) = (here.lerp(was, k as f32 / steps as f32), (was - here).normalize_or_zero());
                let burns = (big * (1.5 + 0.5 * dice(s + 5)), 0.55 + 0.3 * dice(s + 6));
                puffs.one(&mut commands, Fluff::Flame, at + back * big * 0.3 + off * 0.4, off * 0.8, burns);
                if count.is_multiple_of(crowd) {
                    let puff = (0.36 + 0.3 * dice(s + 3), 0.9 + 0.8 * dice(s + 4));
                    puffs.one(&mut commands, Fluff::Black, at + back * big * 1.5 + off, vec3(off.x, 0.35, off.z), puff);
                }
                if count.is_multiple_of(3 + crowd) {
                    let spark = Puff { push: off * 5.0 + back * 1.5, fall: 5.0, age: 0.0, life: 0.9, size: (0.06, 0.03) };
                    forge.puff(&mut commands, &forge.ember, at, spark);
                }
            }
        }
    }
    let mut left = flying.into_iter();
    for (mut at, mut seen) in &mut bolides {
        let next = left.next();
        seen.set_if_neq(if next.is_some() { Visibility::Inherited } else { Visibility::Hidden });
        *at = next.unwrap_or(*at);
    }
    for at in left {
        commands.spawn((Fiery, Bolide, Mesh3d(forge.rock.clone()), MeshMaterial3d(forge.magma.clone()), at, NotShadowCaster));
    }
    for event in &play.events {
        let Event::Blast { x, z } = event else { continue };
        let (p, at) = spot(*x, *z);
        if play.knows(*x, *z) {
            sound.play_at(Noise::Blast, p);
            let pit = library.built("bomb:pit", &mut meshes, pit);
            let seed = (*x ^ *z) as u32 % 65_536;
            forge.burst(&mut commands, (&paints, &puffs, &tinder, &pit), (relief, &mut meshes), (at, seed));
            tremor.0 = tremor.0.max(0.9 * (1.0 - eye.at.distance(p) / 16.0).max(0.0));
        }
    }
}

/// Bouffées et braises montent, retombent, puis se défont ; le sol noirci reprend ses couleurs.
fn waft(
    mut commands: Commands,
    time: Res<Time>,
    mut puffs: Query<(Entity, &mut Puff, &mut Transform), Without<Scorch>>,
    mut scorches: Query<(Entity, &mut Scorch, &mut Transform)>,
) {
    let dt = time.delta_secs().min(0.05);
    for (e, mut puff, mut at) in &mut puffs {
        puff.age += dt / puff.life;
        let fall = puff.fall;
        puff.push.y -= fall * dt;
        at.translation += puff.push * dt;
        let t = puff.age;
        let size = puff.size.0.lerp(puff.size.1, 1.0 - (1.0 - t).max(0.0).powi(2));
        at.scale = Vec3::splat(size * (t * 9.0).min(1.0) * ((1.0 - t) / 0.4).clamp(0.0, 1.0).sqrt());
        if t >= 1.0 {
            commands.entity(e).despawn();
        }
    }
    for (e, mut scorch, mut at) in &mut scorches {
        scorch.age += dt;
        let Scorch { age, size, grows, long } = *scorch;
        let part = smooth(0.0, grows, age) * (1.0 - smooth(long * 0.6, long, age));
        at.scale = Vec3::splat(size * part.max(0.01));
        if age > long {
            commands.entity(e).despawn();
        }
    }
}

/// Le sol se couvre de cendres pendant l'éruption, et les boit peu à peu. Ce qui est gris est ce qui nourrit les champs.
fn ashes(session: Res<Session>, mut sky: ResMut<Sky>) {
    let mut all = [Vec4::ZERO; 4];
    if let Some(play) = &session.play
        && let Some(eruption) = play.world.eruption()
    {
        let (now, end) = (play.world.tick as f32, eruption.end() as f32);
        let gone = end + FERTILE as f32;
        let force = smooth(end - SALVO as f32, end, now) * (1.0 - smooth(gone - 500.0, gone, now));
        let map = &play.world.map;
        for (slot, &crater) in all.iter_mut().zip(&map.terrain.craters) {
            let (x, z) = map.terrain.grid.center(crater);
            *slot = place(map, x, z).extend((force * 60.0).round() / 60.0).extend(ASHES as f32 / HEX as f32);
        }
    }
    if sky.ash != all {
        sky.ash = all;
    }
}

pub struct TemperPlugin;

impl Plugin for TemperPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Startup, prepare)
            .add_systems(Update, (welcome, announce, tell, sea, ashes, (erupt, waft).chain()).after(Hand).after(Posed));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::game::{Play, new_seed};
    use sim::{MapSize, Setup};
    use std::sync::Arc;

    #[test]
    fn names_are_easy_to_say() {
        for _ in 0..500 {
            let name = christen(&new_seed());
            assert!((4..=9).contains(&name.len()) && name.is_ascii(), "{name}");
            let vowel = |c: &char| "aeiouAEIOU".contains(*c);
            let letters: Vec<char> = name.chars().collect();
            assert!(!letters.windows(3).any(|w| w.iter().all(|c| !vowel(c)) || w.iter().all(vowel)), "{name}");
        }
        assert_eq!(christen("BRAISE"), christen("BRAISE"));
    }

    #[test]
    fn the_sea_rises_before_it_covers_and_leaves_after() {
        let mut maps = (0..60).map(|k| GameMap::generate(&Setup::new(format!("ILE{k}"), MapSize::Small, 2)));
        let map = maps.find(|map| map.temper == Temper::Tides).expect("une île à marées");
        let mut play = Play::new(Arc::new(map), 0, false);
        play.world.bots.clear();
        let mut was = 0.0;
        for tick in 0..2 * TIDE {
            let now = level(&play.world, 0.0);
            assert!((0.0..=HIGH).contains(&now) && (now - was).abs() < 0.01, "au pas {tick} : de {was} à {now}");
            let tide = play.world.tide().unwrap();
            if tide.high && tide.left > EBB as u32 {
                assert!(now > HIGH * 0.94, "au pas {tick} : {now}");
            } else if !tide.high && tide.left > SWELL && tide.left < TIDE - FLOOD - EBB as u32 {
                assert_eq!(now, 0.0, "au pas {tick}");
            }
            was = now;
            play.world.step(&[]);
        }
    }
}
