//! L'écran de jeu : les ressources, ce qui est choisi, ce que l'on peut ordonner, les nouvelles, la pause et la fin.
//!
//! Chaque zone n'est refaite que si ce qu'elle montre change de forme. Les chiffres et les jauges, eux, vivent sur
//! place : un bouton ne disparaît jamais sous la souris parce qu'un compteur a bougé.

use bevy::ecs::system::SystemParam;
use bevy::picking::hover::Hovered;
use bevy::prelude::*;
use bevy::ui::UiGlobalTransform;
use bevy::ui_widgets::Activate;
use bevy::window::PrimaryWindow;
use sim::dam::{self, POWER, WHEELS};
use sim::giant::FULL;
use sim::soil::{POOR, RICH};
use sim::wonder::AWAKEN;
use sim::works::{ENOUGH_STEP, Recipe};
use sim::{
    AGES, Biome, Building, Command, Fog, Gift, Good, Kind, Lesson, Make, No, Soil, Species, Stock, Target, Task, Twist, Unit,
    Walk,
};

use crate::about::{self, Sign};
use crate::camp;
use crate::epoch::{Frieze, Unroll, hearth};
use crate::film::Roll;
use crate::game::{Isle, Play, Session, Status, live};
use crate::guardian;
use crate::guide::{Guide, teaches};
use crate::hand::{Ask, CLICK, Do, Face, Hand, Mode, Picked, vacant};
use crate::herald::{Herald, Notice};
use crate::icons::Icon;
use crate::keys::{Action, Keymap, Keys};
use crate::lack;
use crate::look::studio::{Order, Shot, Studio, Token};
use crate::menu::{Fresher, Menu, Page, update_chip};
use crate::mind;
use crate::options::{Listened, Options};
use crate::palette::{TEAMS, rgb};
use crate::pose;
use crate::relics;
use crate::relief::place;
use crate::renown;
use crate::saves::Shelf;
use crate::season;
use crate::settings::Settings;
use crate::sound::{Noise, Sound};
use crate::tale::{Curve, Show};
use crate::temper::{Isleland, plate};
use crate::text::{Lang, T, clock};
use crate::trade;
use crate::twists;
use crate::ui::*;

const SPEEDS: [u8; 3] = [1, 2, 3];
pub const WARN: u32 = 0xffc04a;
/// Sous le panneau de l'époque et de la saison : les premiers pas, puis les nouvelles.
pub const UNDER: f32 = 154.0;
/// Un bouton de la grille en bas à droite : sa largeur, sa hauteur et celle de sa photo. Un ordre, puis ce qui se paie :
/// il faut la place du prix, et un nom parfois plus long.
const KEY: (f32, f32, f32) = (80.0, 76.0, 50.0);
const TALL: (f32, f32, f32) = (108.0, 106.0, 58.0);
/// Celle d'une matière dans la barre du haut.
const GOOD_SIZE: f32 = 50.0;
/// À partir de tant de matières, la barre se serre pour rester entre les deux panneaux du haut.
const CROWD: usize = 9;
/// Et à partir de tant, elle se serre encore : aux étoiles, il y en a onze.
const THRONG: usize = 11;
const TIP: f32 = 330.0;
/// Sous la vitesse et la pause.
const BELOW: f32 = 92.0;

/// La pause est ouverte.
#[derive(Resource, Default)]
pub struct Paused(pub bool);

/// On a choisi de regarder la suite : la fin ne se remontre pas.
#[derive(Resource, Default)]
struct Watching(u32);

/// L'allié dont on a ouvert la réserve pour lui envoyer des matières, et dans quelle partie.
#[derive(Resource, Default)]
struct Giving(Option<(u32, u8)>);

/// Ce qui ne regarde que l'écran ; les ordres, eux, sont des `Do`.
#[derive(Component, Clone, Copy, PartialEq, Debug)]
enum Act {
    Speed(u8),
    Hold,
    Open,
    Resume,
    Settings,
    Save,
    GiveUp,
    Leave,
    Watch,
    /// Revoir le bilan.
    Tale,
    Again,
    /// Sorti de l'école, préparer une vraie partie.
    Next,
    Visit(Vec2),
    /// Ouvrir la réserve de cet allié, ou la refermer.
    Give(u8),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Zone {
    Age,
    Goods,
    Game,
    Chosen,
    Card,
    Advice,
    News,
    Omen,
    Trouble,
    Tip,
    Tag,
    Overlay,
}

#[derive(Component)]
struct Part(Zone);

#[derive(Component)]
struct Band;

/// Un chiffre ou une jauge qui se tient à jour tout seul.
#[derive(Component, Clone, Copy, PartialEq, Eq, Debug)]
pub enum Live {
    Clock,
    Stock(Good),
    Crew(Good),
    People,
    Idle,
    /// De la seule chose choisie.
    Hp,
    /// La colère du gardien.
    Wrath,
    Site,
    /// Des travaux qui le changent d'époque.
    Works,
    /// Jusqu'où est monté le lac de ce barrage.
    Lake,
    Training,
    /// L'étude de cette découverte, où qu'on la mène.
    Study(Lesson),
    Load,
    Staff,
    /// La réserve de ce que l'on fabrique ici, et là où l'on s'arrête.
    Reserve(Good),
    Left,
    /// L'éveil de cette Merveille.
    Awakening(u32),
    /// Ce que coûterait encore la remise à neuf des bâtiments choisis.
    Owed(Good),
    /// Ce qu'il reste du contrat de cette bande, ou avant son retour.
    Contract(u32),
    /// Ce que cet allié a de cette matière.
    Kin(u8, Good),
}

/// Ce que dit la bulle au survol.
#[derive(Component, Clone)]
pub struct Hint {
    pub title: T,
    pub text: T,
    /// Ce que cela change, une ligne pour chaque don.
    pub gives: Vec<(Gift, i32)>,
    pub key: String,
    pub cost: Stock,
    /// Ce que l'on y fera, et de quoi.
    pub makes: Option<&'static Recipe>,
    /// Son bon voisin, et ce qu'il apporte.
    pub tie: Option<(Shot, String)>,
    /// Celui que l'on y forme : contre qui il vaut, et qui il craint.
    pub drill: Option<Drill>,
    pub warn: String,
}

/// Un combattant, son époque et le sol où on le forme.
#[derive(Clone, Copy)]
pub struct Drill {
    kind: Kind,
    ground: Biome,
    age: u8,
    /// C'est de son école que l'on parle : il faut encore dire qui il est.
    school: bool,
}

impl Hint {
    pub fn new(title: T, text: T) -> Self {
        let (gives, key, cost) = (Vec::new(), String::new(), Stock::default());
        Self { title, text, gives, key, cost, makes: None, tie: None, drill: None, warn: String::new() }
    }
}

/// Le panneau au-dessus duquel la bulle se pose, pour ne rien cacher.
#[derive(Component)]
pub struct Tray;

/// De quoi dessiner une zone, et savoir s'il le faut.
#[derive(SystemParam)]
struct Canvas<'w, 's> {
    commands: Commands<'w, 's>,
    look: Res<'w, Look>,
    studio: Res<'w, Studio>,
    settings: Res<'w, Settings>,
    session: Res<'w, Session>,
    old: Query<'w, 's, (Entity, &'static Part)>,
    last: Local<'s, Option<String>>,
}

impl Canvas<'_, '_> {
    /// Vrai si la zone doit être redessinée ; l'ancienne vient alors d'être effacée. Sans état, elle disparaît.
    fn stale(&mut self, zone: Zone, state: Option<String>) -> bool {
        let state = state.map(|s| format!("{s}{:?}{:?}", self.settings.lang, (self.look.age, self.studio.prints)));
        if *self.last == state {
            return false;
        }
        *self.last = state;
        for (e, _) in self.old.iter().filter(|(_, p)| p.0 == zone) {
            self.commands.entity(e).despawn();
        }
        self.last.is_some()
    }

    fn lang(&self) -> Lang {
        self.settings.lang
    }
}

fn act(
    on: On<Activate>,
    acts: Query<&Act>,
    does: Query<&Do>,
    mut asks: MessageWriter<Ask>,
    mut session: ResMut<Session>,
    mut eye: ResMut<crate::eye::Eye>,
    (mut paused, mut options, mut watching, mut giving): (ResMut<Paused>, ResMut<Options>, ResMut<Watching>, ResMut<Giving>),
    (mut shelf, picked): (ResMut<Shelf>, Res<Picked>),
    (mut menu, mut isle, settings): (ResMut<Menu>, ResMut<Isle>, Res<Settings>),
) {
    if let Ok(what) = does.get(on.entity) {
        asks.write(Ask(*what));
        return;
    }
    let Ok(&act) = acts.get(on.entity) else { return };
    let games = session.games;
    let Some(play) = &mut session.play else { return };
    match act {
        Act::Speed(s) => (play.speed, play.paused) = (s, false),
        Act::Hold => play.paused = !play.paused,
        Act::Open => paused.0 = true,
        Act::Resume => paused.0 = false,
        Act::Settings => options.0 = true,
        Act::Save => shelf.put(play, &eye, &picked, true),
        Act::GiveUp => {
            paused.0 = false;
            session.command(Command::GiveUp);
        }
        Act::Leave => {
            paused.0 = false;
            shelf.put(play, &eye, &picked, false);
            session.leave();
        }
        Act::Watch => watching.0 = games,
        Act::Tale => (paused.0, watching.0) = (false, 0),
        Act::Again => {
            let map = play.world.map.clone();
            session.solo(relics::bring(map));
        }
        Act::Next => menu.go(Page::Party, (&mut session, &shelf), &mut isle, &settings),
        Act::Visit(at) => eye.go(at),
        Act::Give(to) => giving.0 = Some((games, to)).filter(|new| giving.0 != Some(*new)),
    }
}

fn keys(
    keys: Keys,
    options: Res<Options>,
    (mut session, mut picked, mut paused): (ResMut<Session>, ResMut<Picked>, ResMut<Paused>),
    (mut shelf, eye, settings, mut herald): (ResMut<Shelf>, Res<crate::eye::Eye>, Res<Settings>, ResMut<Herald>),
    mut frieze: ResMut<Frieze>,
    mut was: Local<bool>,
) {
    let Some(play) = &mut session.play else {
        paused.0 = false;
        *was = false;
        return;
    };
    if options.0 {
        return;
    }
    if keys.places.just_pressed(KeyCode::Escape) {
        // Échap revient d'abord en arrière, puis ouvre la pause.
        if !paused.0 && picked.mode != Mode::None {
            picked.mode = Mode::None;
        } else if !paused.0 && frieze.open {
            frieze.open = false;
        } else if !paused.0 && frieze.ready {
            frieze.later = true;
        } else {
            paused.0 = !paused.0;
        }
    } else if keys.just(Action::Menu) {
        paused.0 = !paused.0;
    }
    if play.online() {
        return;
    }
    // Seul, ouvrir la pause arrête le temps, et la fermer le relance.
    if paused.0 != *was {
        *was = paused.0;
        play.paused = paused.0;
    }
    if paused.0 {
        return;
    }
    if keys.just(Action::Save) && !play.over() {
        shelf.put(play, &eye, &picked, true);
        herald.say(Token::Save, settings.lang.get(T::Saved).into(), GOOD, None);
    }
    if keys.just(Action::Pause) {
        play.paused = !play.paused;
    }
    if keys.just(Action::Faster) {
        play.speed = (play.speed + 1).min(3);
    }
    if keys.just(Action::Slower) {
        play.speed = (play.speed - 1).max(1);
    }
}

// ------------------------------------------------------------ ce que l'on montre

/// La seule chose choisie ou regardée.
fn one(picked: &Picked) -> Option<Target> {
    match (picked.units.as_slice(), picked.buildings.as_slice()) {
        ([id], []) => Some(Target::Unit(*id)),
        ([], [id]) => Some(Target::Building(*id)),
        ([], []) => picked.look,
        _ => None,
    }
}

/// Ce que produit cette personne, qu'elle y soit ou qu'elle y retourne après un détour.
fn makes(play: &Play, u: &Unit) -> Option<Good> {
    [Some(u.task), u.habit].into_iter().flatten().find_map(|task| match task {
        Task::Gather(_, good) => Some(good),
        Task::Work(shop) => play.building(shop)?.recipe().map(|r| r.gives.0),
        _ => None,
    })
}

fn mine(play: &Play) -> impl Iterator<Item = &Unit> {
    play.world.units.iter().filter(|u| u.owner == play.me)
}

fn idle(play: &Play) -> usize {
    mine(play).filter(|u| u.kind == Kind::Settler && u.idle()).count()
}

/// L'époque que mon foyer peut viser, et ce qu'elle demande.
fn passage(play: &Play) -> Option<(u8, Stock)> {
    let hearth = hearth(play)?;
    let to = hearth.age + 1;
    (usize::from(to) < AGES).then(|| (to, hearth.ascent(to)))
}

/// L'uranium que demande la Merveille.
fn light(play: &Play) -> i32 {
    Make::Wonder.price(play.home(), Make::Wonder.since())[Good::Uranium as usize]
}

/// Le prix de ce qu'il reste à réparer parmi les bâtiments choisis.
fn owed(play: &Play, picked: &Picked) -> Stock {
    let hurt = picked.buildings.iter().filter_map(|id| play.world.building(*id)).filter(|b| b.hurt());
    hurt.fold(Stock::default(), |sum, b| {
        let more = b.repairs(b.full());
        std::array::from_fn(|g| sum[g] + more[g])
    })
}

/// Le texte, la part de sa jauge, et sa couleur quand elle compte.
fn value(play: &Play, picked: &Picked, lang: Lang, live: Live) -> (String, f32, Option<u32>) {
    let world = &play.world;
    let on = one(picked);
    let unit = on.and_then(|on| if let Target::Unit(id) = on { play.unit(id) } else { None });
    let house = on.and_then(|on| if let Target::Building(id) = on { play.building(id) } else { None });
    let beast = on.and_then(|on| if let Target::Beast(id) = on { play.beast(id) } else { None });
    let giant = play.giant().filter(|_| on == Some(Target::Giant));
    let plain = |text: String| (text, 0.0, None);
    match live {
        Live::Wrath => (String::new(), giant.map_or(0.0, |g| g.wrath as f32 / FULL as f32), None),
        Live::Clock => plain(clock(play.seconds())),
        // Le savoir se compte jusqu'à la prochaine époque.
        Live::Stock(Good::Lore) => {
            let have = world.stock[usize::from(play.me)][Good::Lore as usize];
            let need = passage(play).map(|(_, cost)| cost[Good::Lore as usize]);
            let ink = if need.is_some_and(|need| have >= need) { GOOD } else { INK };
            (need.map_or(have.to_string(), |need| format!("{have}/{need}")), 0.0, Some(ink))
        }
        // L'uranium ne sert qu'à la Merveille : on voit ce qu'il en faut.
        Live::Stock(Good::Uranium) => {
            let have = world.stock[usize::from(play.me)][Good::Uranium as usize];
            let need = world.wonder(play.me).is_none().then(|| light(play));
            let ink = if need.is_some_and(|need| have >= need) { GOOD } else { INK };
            (need.map_or(have.to_string(), |need| format!("{have}/{need}")), 0.0, Some(ink))
        }
        Live::Stock(good) => (world.stock[usize::from(play.me)][good as usize].to_string(), 0.0, Some(season::alarm(play, good))),
        Live::Crew(Good::Coin) => {
            let n = mine(play).filter(|u| u.kind == Kind::Caravan).count();
            plain(if n > 0 { format!("+{n}") } else { "–".into() })
        }
        // Ce que le village consomme : gagne-t-on plus que l'on ne mange ou ne brûle ?
        Live::Crew(good) if season::net(play, good).is_some() => {
            let alarm = season::alarm(play, good);
            let color = if alarm == INK { SOFT } else { alarm };
            (season::rate(season::net(play, good).unwrap_or_default(), lang), 0.0, Some(color))
        }
        Live::Crew(good) => {
            let n = mine(play).filter(|u| makes(play, u) == Some(good)).count();
            (if n > 0 { format!("+{n}") } else { "–".into() }, 0.0, Some(SOFT))
        }
        Live::People => {
            let (here, coming, room) = world.people(play.me);
            (format!("{here}/{room}"), 0.0, Some(if here + coming >= room { WARN } else { INK }))
        }
        Live::Idle => plain(idle(play).to_string()),
        Live::Hp => {
            let hp = unit.map(|u| (u.hp, u.full())).or(house.map(|b| (b.hp, b.full())));
            let hp = hp.or(beast.map(|b| (b.hp.max(0), b.species.nature().hp)));
            let hp = hp.or(giant.map(|g| (g.hp, g.full)));
            let Some((hp, full)) = hp else { return plain(String::new()) };
            let part = hp as f32 / full as f32;
            (
                format!("{hp}/{full}"),
                part,
                Some(if part > 0.55 {
                    GOOD
                } else if part > 0.28 {
                    WARN
                } else {
                    BAD
                }),
            )
        }
        Live::Site => {
            let part = house.map_or(0.0, |b| b.built as f32 / b.whole() as f32);
            (format!("{:.0}\u{a0}%", part * 100.0), part, None)
        }
        Live::Works => {
            let part = house
                .filter(|b| b.rise.is_some())
                .or_else(|| hearth(play))
                .and_then(Building::renewed)
                .map_or(0.0, |n| n as f32 / 1000.0);
            (format!("{:.0}\u{a0}%", part * 100.0), part, None)
        }
        Live::Lake => {
            let part = house.and_then(|b| b.dam.as_ref()).map_or(0.0, |d| f32::from(d.fill) / f32::from(dam::FULL));
            (format!("{:.0}\u{a0}%", part * 100.0), part, None)
        }
        Live::Training => {
            let part = house.map_or(0.0, |b| b.progress() as f32 / 1000.0);
            (format!("{:.0}\u{a0}%", part * 100.0), part, None)
        }
        Live::Study(lesson) => {
            let study = world.studied(play.me, lesson).and_then(|b| b.study);
            let part = study.map_or(0.0, |s| s.progress() as f32 / 1000.0);
            (format!("{:.0}\u{a0}%", part * 100.0), part, None)
        }
        Live::Awakening(id) => {
            let left = world.building(id).and_then(Building::slumber).unwrap_or(AWAKEN);
            (clock(u32::from(left).div_ceil(20)), 1.0 - f32::from(left) / f32::from(AWAKEN), None)
        }
        Live::Contract(post) => {
            let (text, left) = camp::left(play, post);
            (text, 0.0, Some(if camp::ours(play, post) && left <= camp::SOON { WARN } else { INK }))
        }
        Live::Kin(who, good) => plain(world.stock[usize::from(who)][good as usize].to_string()),
        Live::Load => plain(unit.and_then(Unit::carried).map_or(String::new(), |(_, n)| n.to_string())),
        Live::Staff => {
            let seats = house.map_or(0, |b| b.form().seats);
            let n = house.map_or(0, |b| world.staff(b.id));
            // L'hiver, les places d'un champ sont gardées : personne n'y travaille.
            let word = if house.is_some_and(|b| world.asleep(b)) { T::BackInSpring } else { T::Workers };
            let text = lang.with(word, format!("{n}/{seats}"));
            (text, 0.0, Some(if n == 0 { WARN } else { INK }))
        }
        Live::Reserve(good) => {
            let (me, g) = (usize::from(play.me), good as usize);
            plain(format!("{}/{}", world.stock[me][g], world.enough[me][g]))
        }
        Live::Owed(good) => plain(owed(play, picked)[good as usize].to_string()),
        Live::Left => {
            let left = match on {
                Some(Target::Node(cell)) => Some(world.land.left[cell as usize].to_string()),
                Some(Target::Ruin(k)) => world.ruins.get(k as usize).map(|r| r.left.to_string()),
                _ => beast.map(|b| b.meat.to_string()),
            };
            plain(left.unwrap_or_default())
        }
    }
}

type Fresh<'a> =
    (&'a Live, Option<&'a mut Text>, Option<&'a mut TextColor>, Option<&'a mut Node>, Option<&'a mut BackgroundColor>);

fn tell(session: Res<Session>, picked: Res<Picked>, settings: Res<Settings>, mut all: Query<Fresh>) {
    let Some(play) = &session.play else { return };
    for (live, text, ink, node, face) in &mut all {
        let (new, part, color) = value(play, &picked, settings.lang, *live);
        if let Some(mut text) = text {
            if text.0 != new {
                text.0 = new;
            }
            if let (Some(mut ink), Some(color)) = (ink, color) {
                ink.set_if_neq(TextColor(rgb(color)));
            }
        } else if let Some(mut node) = node {
            let width = percent((part.clamp(0.0, 1.0) * 1000.0).round() / 10.0);
            if node.width != width {
                node.width = width;
            }
            if let (Some(mut face), Some(color)) = (face, color) {
                face.set_if_neq(BackgroundColor(rgb(color)));
            }
        }
    }
}

// ------------------------------------------------------------ les briques

fn corner(left: bool, top: bool) -> Node {
    let gap = |on: bool| if on { px(20) } else { auto() };
    Node {
        position_type: PositionType::Absolute,
        left: gap(left),
        right: gap(!left),
        top: gap(top),
        bottom: gap(!top),
        ..default()
    }
}

/// Une bande invisible sur toute la largeur, pour centrer un panneau.
fn centered(top: Val, bottom: Val) -> Node {
    let (width, justify_content) = (percent(100), JustifyContent::Center);
    Node { position_type: PositionType::Absolute, top, bottom, width, justify_content, ..default() }
}

pub fn gauge(p: &mut ChildSpawnerCommands, width: Val, height: f32, color: u32, live: Live) {
    let round = BorderRadius::all(px(height / 2.0));
    let node = Node { width, height: px(height), border_radius: round, overflow: Overflow::clip(), ..default() };
    p.spawn((node, BackgroundColor(Color::BLACK.with_alpha(0.45)), Pickable::IGNORE)).with_children(|p| {
        let node = Node { width: percent(0), height: percent(100), border_radius: round, ..default() };
        p.spawn((live, node, BackgroundColor(rgb(color)), Pickable::IGNORE));
    });
}

/// Un prix, en petites photos ; ce qui manque est en rouge.
pub fn price(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), cost: &Stock, have: Option<&Stock>, size: f32) {
    let node =
        Node { column_gap: px(size * 0.36), flex_wrap: FlexWrap::Wrap, justify_content: JustifyContent::Center, ..row(0.0) };
    p.spawn((node, Pickable::IGNORE)).with_children(|p| {
        for good in Good::ALL.into_iter().filter(|g| cost[*g as usize] > 0) {
            let n = cost[good as usize];
            let short = have.is_some_and(|have| have[good as usize] < n);
            p.spawn((row(size * 0.18), Pickable::IGNORE)).with_children(|p| {
                p.spawn(studio.good(good, size * 1.45));
                p.spawn(look.strong(&n.to_string(), size, if short { BAD } else { INK }));
            });
        }
    });
}

fn square(p: &mut ChildSpawnerCommands, look: &Look, icon: Icon, on: bool, act: Act) {
    p.spawn(look.button(Node { width: px(42), height: px(42), ..default() }, look.choice(on), act)).with_children(|p| {
        p.spawn(look.icon(icon, 20.0, INK));
    });
}

pub fn draw(p: &mut ChildSpawnerCommands, studio: &Studio, sign: Sign, size: f32) {
    match sign {
        Sign::Photo(shot, team) => p.spawn(studio.photo(shot, team, size, 1.0)),
        Sign::Good(good) => p.spawn(studio.good(good, size)),
        Sign::Stall(k) => p.spawn(studio.stall(k, size)),
    };
}

// ------------------------------------------------------------ en haut

fn age(mut canvas: Canvas, isle: Res<Isle>) {
    let year = canvas.session.play.as_ref().map(|play| play.world.year());
    let state = year.map(|year| format!("{}{}", isle.wanted.seed, year.long));
    if !canvas.stale(Zone::Age, state) {
        return;
    }
    let lang = canvas.lang();
    let Canvas { commands, look, studio, session, .. } = &mut canvas;
    let (Some(year), Some(play)) = (year, &session.play) else { return };
    let pad = UiRect::axes(px(12), px(10));
    let node =
        Node { padding: pad, row_gap: px(5), flex_direction: FlexDirection::Column, min_width: px(292), ..corner(true, true) };
    commands.spawn((Part(Zone::Age), Tray, look.panel(node))).with_children(|p| {
        // Son foyer, tel qu'il est : un clic déroule la frise des époques.
        let node = Node { padding: UiRect::axes(px(8), px(3)), justify_content: JustifyContent::FlexStart, ..row(12.0) };
        p.spawn((look.button(node, look.quiet(), Unroll::Ages), Hint::new(T::Ages, T::AgesOpen))).with_children(|p| {
            let shot = Shot::House(Make::Hearth, play.home(), look.age as u8);
            p.spawn(studio.photo(shot, usize::from(play.me), 50.0, 1.0));
            p.spawn((column(0.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn(look.title(lang.get(T::AGES[look.age]), 24.0));
                p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
                    p.spawn(studio.token(Token::Clock, 22.0));
                    p.spawn((Live::Clock, look.strong("0:00", 16.0, SOFT)));
                    p.spawn(look.text(&isle.wanted.seed, 16.0, SOFT));
                });
            });
        });
        let node = Node { padding: UiRect::left(px(3)), ..row(13.0) };
        p.spawn((node, Hovered::default(), Hint::new(T::Seasons, if year.cold() { T::SeasonsHint } else { T::SeasonsMild })))
            .with_children(|p| {
                season::wheel(p, look, year);
            });
    });
}

/// Une matière n'apparaît que lorsqu'elle sert : celles des autres époques n'encombrent pas la barre.
pub fn known(play: &Play, good: Good) -> bool {
    let has = |make: Make| play.world.buildings.iter().any(|b| b.owner == play.me && b.make == make);
    let some = play.world.stock[usize::from(play.me)][good as usize] > 0;
    let digs = || mine(play).any(|u| makes(play, u) == Some(good));
    match good {
        _ if !good.current(play.world.age(play.me)) => false,
        Good::Food | Good::Wood | Good::Stone => true,
        Good::Tools => some || has(Make::Workshop),
        Good::Ore => some || has(Make::Smelter) || digs(),
        Good::Metal => some || has(Make::Smelter),
        Good::Coin => some || has(Make::Market),
        Good::Lore => some || has(Make::Lore),
        Good::Coal | Good::Oil | Good::Crystal | Good::Uranium => some || play.world.useful(play.me, good) || digs(),
        // On ne bâtit rien sans : on voit d'emblée qu'il en manque.
        Good::Brick | Good::Cloth | Good::Steel | Good::Plastic | Good::Prism => true,
    }
}

fn goods(mut canvas: Canvas, map: Res<Keymap>) {
    let state = canvas.session.play.as_ref().map(|play| {
        let shown = Good::ALL.map(|g| known(play, g));
        format!("{shown:?}{}{}", idle(play) > 0, map.label(Action::IdleWorker, canvas.settings.lang))
    });
    if !canvas.stale(Zone::Goods, state) {
        return;
    }
    let lang = canvas.lang();
    let Canvas { commands, look, studio, session, .. } = &mut canvas;
    let Some(play) = &session.play else { return };
    commands.spawn((Part(Zone::Goods), centered(px(20), auto()), Pickable::IGNORE)).with_children(|p| {
        let shown: Vec<Good> = Good::ALL.into_iter().filter(|g| known(play, *g)).collect();
        let tight = shown.len() >= CROWD;
        let pad = UiRect::axes(px(if tight { 7 } else { 12 }), px(5));
        p.spawn((Tray, look.panel(Node { padding: pad, min_height: px(62), ..row(2.0) }))).with_children(|p| {
            let last = usize::from(play.world.age(play.me)) + 1 == AGES;
            let (size, digits, pad, gap, less) = match shown.len() {
                THRONG.. => (34.0, 16.5, 1, 4.0, 6),
                CROWD.. => (40.0, 19.5, 2, 5.0, 3),
                _ => (GOOD_SIZE, 21.0, 5, 7.0, 0),
            };
            let cell = Node { padding: UiRect::axes(px(pad), px(2)), ..row(gap) };
            for good in shown {
                // Ce qui se consomme montre un nombre plus large : la barre garde sa place quand il change.
                let (hint, wide) = match good {
                    Good::Food => (T::FoodHint, 58),
                    Good::Wood => (T::WoodHint, 58),
                    Good::Coin => (T::CoinHint, 40),
                    // Le savoir se lit avec ce qu'il en faut au prochain passage, tant qu'il y en a un.
                    Good::Lore => (T::KnowledgeHint, if last { 40 } else { 74 }),
                    Good::Uranium => (T::UraniumHint, 70),
                    _ if good.age() > 0 => (if good.crafted() { T::StapleHint } else { T::FuelHint }, 40),
                    _ => (T::GoodHint, 40),
                };
                p.spawn((cell.clone(), Hovered::default(), Hint::new(about::good(good), hint))).with_children(|p| {
                    p.spawn(studio.good(good, size));
                    let number = Node { min_width: px(wide - less), ..column(-3.0) };
                    p.spawn((number, Pickable::IGNORE)).with_children(|p| {
                        p.spawn((Live::Stock(good), look.title("0", digits)));
                        p.spawn((Live::Crew(good), look.strong("", 13.0, SOFT)));
                    });
                });
            }
            let edge = if tight { 2 } else { 6 };
            let line = Node { width: px(1), height: px(34), margin: UiRect::axes(px(edge), px(0)), ..default() };
            p.spawn((line, BackgroundColor(Color::WHITE.with_alpha(0.18)), Pickable::IGNORE));
            p.spawn((cell, Hovered::default(), Hint::new(T::People, T::PeopleHint))).with_children(|p| {
                p.spawn(studio.photo(Shot::Folk(Kind::Settler), usize::from(play.me), size, 1.0));
                p.spawn((Live::People, look.title("0/0", digits)));
            });
            if idle(play) > 0 {
                let (side, gap) = if tight { (6, 4) } else { (11, 8) };
                let node = Node { padding: UiRect::axes(px(side), px(0)), height: px(42), column_gap: px(gap), ..default() };
                let hint = Hint { key: map.label(Action::IdleWorker, lang), ..Hint::new(T::Idle, T::IdleHint) };
                p.spawn((look.button(node, look.choice(true), Do::IdleWorker), hint)).with_children(|p| {
                    p.spawn(studio.photo(Shot::Order(Order::Sleep), usize::from(play.me), 34.0, 1.0));
                    p.spawn((Live::Idle, look.title("0", 21.0)));
                });
            }
        });
    });
}

/// La vitesse, les joueurs, la pause.
fn game(mut canvas: Canvas) {
    let state = canvas.session.play.as_ref().map(|play| {
        let seats = canvas.session.room.as_ref().map(|r| &r.seats);
        format!("{}{}{seats:?}{:?}{}", play.speed, play.paused, play.world.out, play.online())
    });
    if !canvas.stale(Zone::Game, state) {
        return;
    }
    let Canvas { commands, look, session, .. } = &mut canvas;
    let Some(play) = &session.play else { return };
    let pad = UiRect::axes(px(12), px(10));
    let node = Node { padding: pad, column_gap: px(8), align_items: AlignItems::Center, ..corner(false, true) };
    commands.spawn((Part(Zone::Game), look.panel(node))).with_children(|p| {
        if play.online() {
            // Deux par colonne, ceux d'un même camp ensemble, et les longs noms coupés : la barre des matières a besoin de la
            // place.
            let mut seats: Vec<_> = session.room.iter().flat_map(|r| r.seats.iter().enumerate()).collect();
            seats.sort_by_key(|(k, _)| (play.world.lead(*k as u8), *k));
            for pair in seats.chunks(2) {
                p.spawn(Node { padding: UiRect::axes(px(4), px(0)), ..column(1.0) }).with_children(|p| {
                    for (k, seat) in pair {
                        let here = seat.online && !play.world.out.get(*k).copied().unwrap_or(true);
                        p.spawn(row(7.0)).with_children(|p| {
                            p.spawn(dot(if here { TEAMS[*k] } else { SOFT }, 11.0));
                            p.spawn(Node { max_width: px(82), overflow: Overflow::clip_x(), ..default() })
                                .with_child(look.strong(&seat.name, 15.0, if here { INK } else { SOFT }));
                        });
                    }
                });
            }
        } else {
            // Un camp par ligne, les siens dans le même médaillon ; deux par colonne, pour laisser sa place à la barre.
            let world = &play.world;
            let leads: Vec<u8> = (0..world.out.len() as u8).filter(|k| world.lead(*k) == *k).collect();
            for pair in leads.chunks(2) {
                p.spawn(column(2.0)).with_children(|p| {
                    for lead in pair {
                        let camp: Vec<u8> = (0..world.out.len() as u8).filter(|k| world.allied(*lead, *k)).collect();
                        let face = Color::WHITE.with_alpha(if camp.len() > 1 { 0.12 } else { 0.0 });
                        let pill = Node { height: px(20), border_radius: BorderRadius::MAX, ..row(0.0) };
                        p.spawn((pill, BackgroundColor(face))).with_children(|p| {
                            for k in camp {
                                let node = Node { width: px(18), justify_content: JustifyContent::Center, ..row(0.0) };
                                p.spawn(node).with_children(|p| {
                                    let size = if k == play.me { 14.0 } else { 11.0 };
                                    let out = world.out[usize::from(k)];
                                    let seen = if out { Visibility::Hidden } else { Visibility::Inherited };
                                    p.spawn(dot(TEAMS[usize::from(k)], size)).insert(seen);
                                });
                            }
                        });
                    }
                });
            }
            square(p, look, if play.paused { Icon::Play } else { Icon::Pause }, play.paused, Act::Hold);
            for s in SPEEDS {
                let node = Node { width: px(42), height: px(42), ..default() };
                let on = play.speed == s && !play.paused;
                p.spawn(look.button(node, look.choice(on), Act::Speed(s))).with_children(|p| {
                    p.spawn(look.strong(&format!("×{s}"), 17.0, INK));
                });
            }
        }
        square(p, look, Icon::Menu, false, Act::Open);
    });
}

// ------------------------------------------------------------ ce qui est choisi

/// Une recette : ce qui entre, une flèche, ce qui sort.
fn recipe(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), recipe: &Recipe) {
    p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
        if recipe.takes.iter().any(|n| *n > 0) {
            price(p, (look, studio), &recipe.takes, None, 15.0);
            p.spawn(look.icon(Icon::Next, 16.0, SOFT));
        }
        let mut gives = Stock::default();
        gives[recipe.gives.0 as usize] = recipe.gives.1;
        price(p, (look, studio), &gives, None, 15.0);
    });
}

fn stat(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), token: Token, n: i32) {
    p.spawn((row(3.0), Pickable::IGNORE)).with_children(|p| {
        p.spawn(studio.token(token, 27.0));
        p.spawn(look.strong(&n.to_string(), 16.0, INK));
    });
}

struct Portrait {
    sign: Sign,
    name: T,
    team: Option<usize>,
}

fn portrait(play: &Play, on: Target) -> Option<Portrait> {
    let world = &play.world;
    Some(match on {
        Target::Unit(id) => {
            let (u, team) = play.unit(id).map(|u| (u, usize::from(u.owner)))?;
            let name = about::kind(u.kind, u.age, u.ground).name;
            let shot = renown::living(play, id).map_or(Shot::of(u.kind, u.ground), renown::shot);
            Portrait { sign: Sign::Photo(shot, team), name, team: (!u.leaving()).then_some(team) }
        }
        Target::Building(id) => {
            let (b, team) = play.building(id).map(|b| (b, usize::from(b.owner)))?;
            Portrait { sign: Sign::Photo(Shot::House(b.make, b.ground, b.age), team), name: about::name(b), team: Some(team) }
        }
        Target::Node(cell) => {
            let good = world.land.good(cell as usize)?;
            Portrait { sign: Sign::Good(good), name: about::good(good), team: None }
        }
        Target::Beast(id) => {
            let species = play.beast(id)?.species;
            Portrait { sign: Sign::Photo(Shot::Beast(species), usize::from(play.me)), name: about::beast(species), team: None }
        }
        Target::Post(k) => {
            let post = world.posts.get(k as usize)?;
            Portrait { sign: Sign::Stall(trade::stall(post.ground)), name: T::Outpost, team: None }
        }
        Target::Ruin(_) => Portrait { sign: Sign::Photo(Shot::Ruin, 0), name: T::Relics, team: None },
        Target::Giant => {
            let ground = play.giant()?.ground;
            Portrait { sign: Sign::Photo(Shot::Giant(ground), 0), name: guardian::name(ground), team: None }
        }
    })
}

/// Contre qui il vaut, et qui il craint, en photo. Rien pour qui ne se bat pas.
fn duel(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, (kind, age): (Kind, u8), team: usize) {
    // Personne n'a encore croisé d'engin à l'âge de pierre.
    let met = |k: &Kind| *k != Kind::Engine || age > 0;
    let sides =
        [(T::Beats, GOOD, kind.beats().filter(met).collect::<Vec<_>>()), (T::Fears, WARN, kind.fears().filter(met).collect())];
    if sides.iter().all(|(.., who)| who.is_empty()) {
        return;
    }
    p.spawn((row(14.0), Pickable::IGNORE)).with_children(|p| {
        for (text, ink, who) in sides.into_iter().filter(|(.., who)| !who.is_empty()) {
            p.spawn((row(5.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn(look.strong(lang.get(text), 15.0, ink));
                for k in who {
                    p.spawn(studio.photo(Shot::Folk(k), team, 32.0, 1.0));
                }
            });
        }
    });
}

/// Un bon voisin : sa photo, et ce qu'il apporte.
fn neighbour(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), tie: &(Shot, String), team: usize, ink: u32) {
    p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
        p.spawn(studio.photo(tie.0, team, 32.0, if ink == SOFT { 0.6 } else { 1.0 }));
        p.spawn(look.text(&tie.1, 15.0, ink));
    });
}

/// Ce que l'on dit d'un bâtiment à soi, sous son nom.
fn house(p: &mut ChildSpawnerCommands, (look, studio): (&Look, &Studio), lang: Lang, play: &Play, b: &Building) {
    let plan = b.make.plan();
    if !b.done() {
        p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
            p.spawn(look.text(lang.get(T::Site), 16.0, SOFT));
            gauge(p, px(150), 9.0, INK, Live::Site);
            p.spawn((Live::Site, look.strong("", 15.0, INK)));
        });
        return;
    }
    if let Some(rise) = b.rise {
        p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
            p.spawn(look.text(lang.get(T::AGES[usize::from(rise.to)]), 16.0, SOFT));
            gauge(p, px(150), 9.0, look.accent(), Live::Works);
            p.spawn((Live::Works, look.strong("", 15.0, INK)));
        });
    }
    if let Some(tie) = about::tie(b.make, b.ground, b.age, lang) {
        neighbour(p, (look, studio), &tie, usize::from(b.owner), if b.paired { GOOD } else { SOFT });
    }
    if let Some(r) = b.recipe() {
        p.spawn((row(16.0), Pickable::IGNORE)).with_children(|p| {
            p.spawn((Live::Staff, look.strong("", 16.0, INK)));
            recipe(p, (look, studio), r);
        });
        let good = r.gives.0;
        if !good.current(play.world.age(play.me)) {
            p.spawn(look.text(lang.get(T::OldTrade), 15.0, WARN));
        } else if play.world.asleep(b) {
            p.spawn(look.strong(lang.get(T::Asleep), 15.0, season::COLD));
        } else if play.world.staff(b.id) == 0 {
            p.spawn(look.text(lang.get(T::NoWorkers), 15.0, WARN));
        } else if play.world.full(play.me, good) {
            p.spawn(look.text(lang.get(T::ReserveFull), 15.0, SOFT));
        } else if let Some(need) = lack::short(play, b, r) {
            p.spawn((row(7.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn(look.text(lang.get(T::Waiting), 15.0, WARN));
                p.spawn(studio.good(need, 24.0));
                p.spawn(look.strong(lang.get(about::good(need)), 15.0, WARN));
            });
        } else if b.make == Make::Field && play.world.ashes(b.x, b.z) {
            p.spawn(look.text(lang.get(T::AshHere), 15.0, GOOD));
        }
        // Ce que l'on a fait de la terre alentour.
        if b.make == Make::Field {
            match Soil::of(play.world.soil(b.x, b.z)) {
                Soil::Tended => _ = p.spawn(look.text(&lang.with(T::SoilTended, RICH), 15.0, GOOD)),
                Soil::Sooted => _ = p.spawn(look.text(&lang.with(T::SoilSooted, POOR), 15.0, WARN)),
                Soil::Wild => {}
            }
            let brisk = play.world.brisk(b.ground, b.age, (b.x, b.z));
            if brisk > 0 {
                p.spawn(look.text(&lang.with(T::WindyMill, brisk), 15.0, GOOD));
            }
            if let Some((text, ink)) = watered(play, lang, (b.x, b.z)) {
                p.spawn(look.text(&text, 15.0, ink));
            }
        } else if play.world.driven(b) {
            p.spawn(look.text(&lang.with(T::WaterDrives, POWER), 15.0, GOOD));
        }
        // Tout en bas : ce qui s'écrit ou s'efface au-dessus ne déplace pas ces boutons sous la souris.
        if good.crafted() {
            p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn(look.text(lang.get(T::Reserve), 15.0, SOFT));
                p.spawn(studio.good(good, 24.0));
                p.spawn((Live::Reserve(good), look.strong("", 16.0, INK), Node { min_width: px(74), ..default() }));
                for (sign, by) in [("−", -ENOUGH_STEP), ("+", ENOUGH_STEP)] {
                    let node = Node { width: px(30), height: px(28), ..default() };
                    let hint = Hint::new(T::Reserve, T::ReserveHint);
                    p.spawn((look.button(node, look.quiet(), Do::Enough(good, by)), hint)).with_children(|p| {
                        p.spawn(look.strong(sign, 18.0, INK));
                    });
                }
            });
        }
    }
    // Une forge a déjà de quoi s'occuper : elle ne réclame pas d'étude.
    if (b.make == Make::Lore || b.study.is_some()) && b.rise.is_none() {
        p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
            let Some(study) = b.study else {
                let none = mind::shelf(play, b.make).is_empty();
                let (text, ink) = if none { (T::StudyAll, SOFT) } else { (T::StudyNone, WARN) };
                p.spawn(look.text(lang.get(text), 15.0, ink));
                return;
            };
            let name = mind::name(study.lesson, play.home());
            let node = Node { width: px(54), height: px(54), ..default() };
            let hint =
                Hint { gives: mind::gives(play, &[study.lesson.find(play.home()).gift]), ..Hint::new(name, T::ShelveHint) };
            p.spawn((look.button(node, look.choice(true), Do::Cancel), hint)).with_children(|p| {
                p.spawn(studio.photo(Shot::Lesson(study.lesson), 0, 48.0, 1.0));
            });
            p.spawn((column(5.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn(look.strong(lang.get(name), 16.0, INK));
                p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
                    gauge(p, px(130), 9.0, look.accent(), Live::Study(study.lesson));
                    p.spawn((Live::Study(study.lesson), look.strong("", 15.0, INK)));
                });
            });
        });
    }
    if b.make == Make::Market {
        trade::ledger(p, (look, studio), lang, play, b);
    }
    if b.rallies() || !b.queue.is_empty() {
        p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
            for (k, kind) in b.queue.iter().enumerate() {
                let node = Node { width: px(54), height: px(54), ..default() };
                p.spawn((
                    look.button(node, look.choice(k == 0), Do::Cancel),
                    Hint::new(about::kind(*kind, b.age, b.ground).name, T::QueueHint),
                ))
                .with_children(|p| {
                    p.spawn(studio.photo(Shot::of(*kind, b.ground), usize::from(b.owner), 48.0, 1.0));
                });
            }
            if b.queue.is_empty() {
                p.spawn(look.text(lang.get(T::QueueEmpty), 16.0, SOFT));
            } else {
                gauge(p, px(120), 9.0, look.accent(), Live::Training);
            }
        });
        if !b.queue.is_empty() && play.world.weary(play.me) {
            p.spawn(look.strong(lang.get(T::NoTraining), 15.0, BAD));
        }
    }
    if let Some(held) = &b.dam {
        let (text, ink) = match () {
            () if held.wave.is_some() => (T::LakeWave, WARN),
            () if held.open => (T::LakeOpen, SOFT),
            () if held.fill == dam::FULL => (T::LakeFull, GOOD),
            () if !play.world.fed(b.id) => (T::LakeStarved, WARN),
            () => (T::LakeRises, SOFT),
        };
        p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
            p.spawn(look.text(lang.get(text), 15.0, ink));
            gauge(p, px(130), 9.0, LAKE, Live::Lake);
            p.spawn((Live::Lake, look.strong("", 15.0, INK)));
        });
    } else if !b.make.works() && plan.trains.is_empty() {
        p.spawn(look.text(lang.get(about::make(b.make, b.ground, b.age).hint), 15.0, SOFT));
    }
}

/// Ce que l'eau d'un barrage fait à un champ, ici.
fn watered(play: &Play, lang: Lang, (x, z): (i32, i32)) -> Option<(String, u32)> {
    match play.world.watered(x, z) {
        0 => None,
        by if by > 0 => Some((lang.with(T::LakeWaters, by), GOOD)),
        by => Some((lang.with(T::BedThirsts, -by), WARN)),
    }
}

/// Ce que changerait un barrage posé là, une ligne pour chaque chose.
fn diverted(play: &Play, lang: Lang, at: (i32, i32)) -> Vec<(String, u32)> {
    let Some(dam) = play.world.reservoir(at.0, at.1) else { return vec![] };
    let age = play.world.age(play.me);
    let mut counts = [0; 4];
    for b in play.buildings() {
        let k = match (play.world.stirs(&dam, at, b), b.make == Make::Field, b.owner == play.me) {
            (1, true, true) => 0,
            (1, false, true) if age >= WHEELS => 1,
            (-1, _, true) => 2,
            (-1, _, false) if !play.ours(b.owner) => 3,
            _ => continue,
        };
        counts[k] += 1;
    }
    let words = [(T::DamDrinks, GOOD), (T::DamWheels, GOOD), (T::DamThirst, WARN), (T::DamRivals, INK)];
    words.into_iter().zip(counts).filter(|(_, n)| *n > 0).map(|((text, ink), n)| (lang.with(text, n), ink)).collect()
}

fn chosen(mut canvas: Canvas, picked: Res<Picked>) {
    let state = canvas.session.play.as_ref().and_then(|play| {
        let world = &play.world;
        let groups: Vec<usize> = (0..10).map(|g| picked.group(play, g)).collect();
        let faces = picked.faces(play);
        let on = one(&picked);
        let about = match on {
            Some(Target::Building(id)) => {
                let b = play.building(id)?;
                let full = b.recipe().is_some_and(|r| world.full(play.me, r.gives.0));
                let halt = (world.asleep(b), !b.queue.is_empty() && world.weary(play.me));
                let ash = (b.make == Make::Field).then(|| (world.earth(b.x, b.z), world.brisk(b.ground, b.age, (b.x, b.z))));
                let study = (b.study.map(|s| s.lesson), mind::shelf(play, b.make).is_empty());
                let need = b.recipe().and_then(|r| lack::short(play, b, r));
                let when = (b.age, world.age(play.me), b.rise.map(|r| r.to), study, need);
                let lake = b.dam.as_ref().map(|d| (d.wave.is_some(), d.open, d.fill == dam::FULL, world.fed(id)));
                let water = (lake, world.driven(b));
                let states = format!("{full}{halt:?}{ash:?}{when:?}{water:?}");
                format!("{}{}{:?}{}{states}", b.done(), b.paired, b.queue, world.staff(id) == 0)
            }
            Some(Target::Unit(id)) => {
                let u = play.unit(id)?;
                format!("{:?}{}{:?}{:?}", u.carried().map(|c| c.0), u.leaving(), u.fame, renown::promise(play, u, Lang::En))
            }
            Some(Target::Node(cell)) => {
                format!("{:?}{}{}", world.land.good(cell as usize)?, world.winter(), world.age(play.me))
            }
            Some(Target::Beast(id)) => format!("{}", play.beast(id)?.dead()),
            Some(Target::Ruin(k)) => format!("{}", world.ruins.get(k as usize)?.left == 0),
            Some(Target::Giant) => guardian::state(play),
            Some(Target::Post(_)) | None => String::new(),
        };
        let about = format!("{about}{}", on.map_or(String::new(), |on| trade::state(play, on)));
        let some = on.is_some() || !faces.is_empty() || groups.iter().any(|n| *n > 0);
        some.then(|| format!("{on:?}{about}{faces:?}{:?}{groups:?}{:?}", picked.face(play), camp::contract(play, &picked)))
    });
    if !canvas.stale(Zone::Chosen, state) {
        return;
    }
    let lang = canvas.lang();
    let Canvas { commands, look, studio, session, .. } = &mut canvas;
    let Some(play) = &session.play else { return };
    let base = Node { flex_direction: FlexDirection::Column, align_items: AlignItems::Center, row_gap: px(8), ..default() };
    commands.spawn((Part(Zone::Chosen), centered(auto(), px(20)), Pickable::IGNORE)).with_children(|p| {
        p.spawn((base, Pickable::IGNORE)).with_children(|p| {
            // Les groupes, à portée de clic.
            p.spawn((row(6.0), Pickable::IGNORE)).with_children(|p| {
                for g in (1..10).chain([0]) {
                    let n = picked.group(play, g);
                    if n == 0 {
                        continue;
                    }
                    let node = Node { padding: UiRect::axes(px(10), px(4)), column_gap: px(7), ..default() };
                    p.spawn(look.button(node, look.quiet(), Do::Recall(g))).with_children(|p| {
                        p.spawn(look.strong(&g.to_string(), 15.0, look.accent()));
                        p.spawn(look.strong(&n.to_string(), 15.0, INK));
                    });
                }
            });
            let faces = picked.faces(play);
            let on = one(&picked).and_then(|on| Some((on, portrait(play, on)?)));
            if on.is_none() && faces.is_empty() {
                return;
            }
            let node = Node { padding: UiRect::axes(px(16), px(13)), min_height: px(72), ..row(14.0) };
            p.spawn((Tray, look.panel(node))).with_children(|p| {
                let Some((on, Portrait { sign, name, team })) = on else {
                    let face = picked.face(play);
                    for (kind, n) in &faces {
                        let (shot, text) = match *kind {
                            Face::Folk(k, mount) => {
                                let (ground, age) = picked.born(play, k);
                                let ground = mount.unwrap_or(ground);
                                (Shot::of(k, ground), about::kind(k, age, ground).name)
                            }
                            Face::House(make) => {
                                let (ground, age) = picked.kind_of(play, make);
                                (Shot::House(make, ground, age), about::make(make, ground, age).name)
                            }
                        };
                        let node = Node { padding: UiRect::axes(px(15), px(8)), column_gap: px(11), ..default() };
                        let tone = look.choice(faces.len() > 1 && face == Some(*kind));
                        p.spawn((look.button(node, tone, Do::Keep(*kind)), Hint::new(text, T::KeepHint))).with_children(|p| {
                            p.spawn(studio.photo(shot, usize::from(play.me), 50.0, 1.0));
                            // Six montures et leurs noms ne tiendraient pas : au-delà de quatre sortes, le portrait suffit.
                            if faces.len() <= 4 {
                                p.spawn(look.text(lang.get(text), 17.0, SOFT));
                            }
                            p.spawn(look.title(&format!("×{n}"), 22.0));
                        });
                    }
                    if let Some(post) = camp::contract(play, &picked) {
                        p.spawn((row(5.0), Pickable::IGNORE)).with_children(|p| {
                            p.spawn(studio.good(Good::Coin, 26.0));
                            p.spawn((Live::Contract(post), look.strong("", 16.0, INK)));
                        });
                    }
                    return;
                };
                let color = team.map_or(look.accent(), |k| TEAMS[k]);
                let hero = if let Target::Unit(id) = on { renown::living(play, id) } else { None };
                let disc = Node {
                    width: px(82),
                    height: px(82),
                    border: px(2).all(),
                    border_radius: look.theme().corners(0.7),
                    align_items: AlignItems::Center,
                    justify_content: JustifyContent::Center,
                    flex_shrink: 0.0,
                    ..default()
                };
                let (face, edge) = (BackgroundColor(rgb(color).with_alpha(0.22)), BorderColor::all(rgb(color)));
                p.spawn((disc, face, edge, Pickable::IGNORE)).with_children(|p| {
                    draw(p, studio, sign, 76.0);
                });
                p.spawn((Node { min_width: px(230), ..column(5.0) }, Pickable::IGNORE)).with_children(|p| {
                    p.spawn((row(12.0), Pickable::IGNORE)).with_children(|p| {
                        let title = match on {
                            Target::Ruin(k) => relics::title(play, k, lang),
                            _ => hero.map_or(lang.get(name), |l| renown::name(l.name)).into(),
                        };
                        p.spawn(look.title(&title, 21.0));
                        if let Some(k) = team.filter(|k| *k != usize::from(play.me)) {
                            p.spawn(look.strong(&lang.with(T::Rival, k + 1), 16.0, TEAMS[k]));
                        }
                        if let Target::Unit(id) = on
                            && let Some(u) = play.unit(id)
                        {
                            stat(p, (look, studio), Token::Blade, play.world.might(u));
                            stat(p, (look, studio), Token::Shield, play.world.armor(u));
                        }
                        // De quelle époque il est : ce que l'on a gardé d'avant se reconnaît.
                        let age = match on {
                            Target::Unit(id) => play.unit(id).filter(|u| u.kind.soldier()).map(|u| u.age),
                            Target::Building(id) => play.building(id).map(|b| b.age),
                            _ => None,
                        };
                        // Une légende porte son nom : son métier vient après.
                        if hero.is_some() {
                            p.spawn(look.text(lang.get(name), 15.0, SOFT));
                        } else if let Some(age) = age {
                            p.spawn(look.text(lang.get(T::AGES[usize::from(age)]), 15.0, SOFT));
                        }
                        if on == Target::Giant {
                            p.spawn(look.text(lang.get(T::Guardian), 15.0, SOFT));
                        }
                    });
                    if let Some(b) = if let Target::Beast(id) = on { play.beast(id) } else { None } {
                        p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
                            if !b.dead() {
                                gauge(p, px(110), 10.0, GOOD, Live::Hp);
                                p.spawn((Live::Hp, look.strong("", 15.0, INK)));
                                if b.species.fierce() {
                                    stat(p, (look, studio), Token::Blade, b.species.nature().damage);
                                }
                            }
                            p.spawn(look.text(lang.get(T::Meat), 16.0, SOFT));
                            p.spawn((Live::Left, look.strong("", 16.0, INK)));
                        });
                        let ink = if b.species.fierce() && !b.dead() { WARN } else { SOFT };
                        p.spawn(look.text(lang.get(about::manners(b)), 15.0, ink));
                        return;
                    }
                    if let Target::Node(cell) = on {
                        let age = play.world.age(play.me);
                        match play.world.land.good(cell as usize) {
                            Some(good) if season::frozen(play, good) => {
                                p.spawn(look.strong(lang.get(T::Asleep), 15.0, season::COLD));
                            }
                            // Le charbon, le pétrole et le cristal attendent leur époque.
                            Some(good) if good.age() > age => {
                                p.spawn(look.text(&about::no(No::Later(good.age()), lang, age), 15.0, WARN));
                            }
                            Some(good) if !good.current(age) => {
                                p.spawn(look.text(lang.get(T::Outdated), 15.0, SOFT));
                            }
                            _ => {}
                        }
                        p.spawn((row(6.0), Pickable::IGNORE)).with_children(|p| {
                            p.spawn(look.text(lang.get(T::LeftHere), 16.0, SOFT));
                            p.spawn((Live::Left, look.strong("", 16.0, INK)));
                        });
                        return;
                    }
                    if let Target::Post(k) = on {
                        return trade::board(p, (look, studio), lang, play, k);
                    }
                    if let Target::Ruin(k) = on {
                        return relics::board(p, (look, studio), lang, (session, play), k);
                    }
                    if on == Target::Giant {
                        return guardian::board(p, look, lang, (session, play));
                    }
                    let caravan =
                        |on| if let Target::Unit(id) = on { play.unit(id).filter(|u| u.kind == Kind::Caravan) } else { None };
                    p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
                        gauge(p, px(170), 10.0, GOOD, Live::Hp);
                        p.spawn((Live::Hp, look.strong("", 15.0, INK)));
                        if let Some(u) = caravan(on) {
                            trade::load(p, (look, studio), u);
                        } else if let Target::Unit(id) = on
                            && let Some((good, _)) = play.unit(id).and_then(Unit::carried)
                        {
                            p.spawn(studio.good(good, 26.0));
                            p.spawn((Live::Load, look.strong("", 15.0, INK)));
                        }
                    });
                    if let Target::Unit(id) = on
                        && let Some((u, hire)) = play.unit(id).and_then(|u| Some((u, u.hire?)))
                    {
                        p.spawn((row(6.0), Pickable::IGNORE)).with_children(|p| {
                            p.spawn(studio.good(Good::Coin, 22.0));
                            let text = if u.leaving() { T::BandGoesHome } else { T::Mercenary };
                            p.spawn(look.text(lang.get(text), 15.0, SOFT));
                            if play.leads(u) {
                                p.spawn((Live::Contract(hire.post), look.strong("", 15.0, INK)));
                            }
                        });
                    }
                    if let Target::Unit(id) = on
                        && let Some(u) = play.unit(id).filter(|u| u.kind.soldier())
                    {
                        if let Some(l) = hero {
                            p.spawn(look.strong(lang.get(renown::feat(l.fame)), 15.0, look.accent()));
                            p.spawn(look.text(&renown::gift(l.fame, lang), 15.0, GOOD));
                        } else if matches!(u.kind, Kind::Rider | Kind::Engine) {
                            p.spawn(look.text(lang.get(about::kind(u.kind, u.age, u.ground).hint), 15.0, SOFT));
                        }
                        if let Some(path) = renown::promise(play, u, lang) {
                            p.spawn(look.text(&path, 15.0, SOFT));
                        }
                        duel(p, (look, studio), lang, (u.kind, play.world.age(play.me)), usize::from(play.me));
                    }
                    if let Target::Building(id) = on
                        && play.building(id).is_some_and(|b| b.slumber().is_some())
                    {
                        p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
                            p.spawn(look.text(lang.get(T::Awakening), 16.0, SOFT));
                            gauge(p, px(150), 9.0, look.accent(), Live::Awakening(id));
                            p.spawn((Live::Awakening(id), look.strong("", 15.0, INK)));
                        });
                    }
                    if let Target::Building(id) = on
                        && let Some(b) = play.building(id).filter(|b| b.owner == play.me)
                    {
                        house(p, (look, studio), lang, play, b);
                    }
                });
            });
        });
    });
}

// ------------------------------------------------------------ les ordres

struct Slot {
    what: Do,
    sign: Sign,
    name: T,
    hint: T,
    gives: Vec<(Gift, i32)>,
    key: String,
    cost: Stock,
    makes: Option<&'static Recipe>,
    tie: Option<(Shot, String)>,
    drill: Option<Drill>,
    on: bool,
    /// Pourquoi on ne peut pas, pour l'instant.
    warn: String,
}

fn slot(what: Do, sign: impl Into<Sign>, (name, hint): (T, T), key: String) -> Slot {
    let (gives, cost) = (Vec::new(), Stock::default());
    Slot {
        what,
        sign: sign.into(),
        name,
        hint,
        gives,
        key,
        cost,
        makes: None,
        tie: None,
        drill: None,
        on: false,
        warn: String::new(),
    }
}

fn slots(play: &Play, picked: &Picked, map: &Keymap, lang: Lang) -> Vec<Slot> {
    let (world, me) = (&play.world, play.me);
    let label = |a: Action| map.label(a, lang);
    let photo = |shot: Shot| Sign::Photo(shot, usize::from(me));
    let order = |what: Do, order: Order, texts: (T, T), key: Action| slot(what, photo(Shot::Order(order)), texts, label(key));
    let mode = picked.mode;
    let aim = |how: Walk| {
        let (sign, texts, key) = match how {
            Walk::March => (Order::Attack, (T::Attack, T::AttackHint), Action::Attack),
            Walk::Go => (Order::Move, (T::Move, T::MoveHint), Action::Move),
            Walk::Patrol => (Order::Patrol, (T::Patrol, T::PatrolHint), Action::Patrol),
        };
        Slot { on: mode == Mode::Aim(how), ..order(Do::Aim(how), sign, texts, key) }
    };
    let repair =
        |hint: T| Slot { on: mode == Mode::Repair, ..order(Do::Repair, Order::Repair, (T::Repair, hint), Action::Repair) };
    let hurt = |b: &Building| b.owner == me && b.hurt();
    let stop = order(Do::Stop, Order::Stop, (T::Stop, T::StopHint), Action::Stop);
    let build = order(Do::Build, Order::Build, (T::Build, T::BuildHint), Action::Build);
    let poor = |cost: &Stock| if world.affords(me, cost) { String::new() } else { lang.get(T::TooPoor).into() };
    let age = world.age(me);
    if matches!(mode, Mode::Build | Mode::Place(_)) {
        let exists = |make: &Make| make.since() <= age && (*make != Make::Dam || world.dams());
        let all = Make::BUILDABLE.into_iter().filter(exists).map(|make| {
            let (about, cost) = (about::make(make, picked.ground, age), make.price(picked.ground, age));
            let warn = world.knows(me, make).map_or_else(|no| about::no(no, lang, age), |()| poor(&cost));
            let on = mode == Mode::Place(make);
            let fighter = make.plan().trains.iter().copied().find(|k| k.soldier());
            Slot {
                cost,
                on,
                warn,
                drill: fighter.map(|kind| Drill { kind, ground: picked.ground, age, school: true }),
                makes: make.recipe(picked.ground, age),
                tie: about::tie(make, picked.ground, age, lang),
                ..slot(
                    Do::Place(make),
                    photo(Shot::House(make, picked.ground, age)),
                    (about.name, about.hint),
                    about.letter.into(),
                )
            }
        });
        let back = slot(Do::Back, photo(Shot::Order(Order::Back)), (T::Back, T::BackHint), lang.get(T::KeyEscape).into());
        return all.chain([back]).collect();
    }
    // Là où vont les caravanes : le même bouton pour un marché et pour elles.
    let route = || {
        let act = slot(Do::Route, Sign::Stall(trade::stall(picked.ground)), (T::Route, T::RouteHint), label(Action::Rally));
        Slot { on: mode == Mode::Route, ..act }
    };
    // Le foyer change d'époque, les autres le suivent.
    let ascend = |b: &Building| {
        let to = world.next_age(b)?;
        let warn = world.may_rise(b).err().map_or(String::new(), |no| about::wait(no, lang));
        let texts = (T::AGES[usize::from(to)], T::AscendHint);
        let act = slot(Do::Ascend, photo(Shot::House(Make::Hearth, b.ground, to)), texts, label(Action::Rise));
        Some(Slot { cost: b.ascent(to), warn, ..act })
    };
    let renew = |all: &[&Building], hint: T| {
        let first = all.first()?;
        let costs = || all.iter().map(|b| b.ascent(age));
        let warn = if costs().any(|cost| world.affords(me, &cost)) { String::new() } else { lang.get(T::TooPoor).into() };
        let sum = costs().fold(Stock::default(), |sum, cost| std::array::from_fn(|g| sum[g] + cost[g]));
        let shot = Shot::House(first.make, first.ground, age);
        let makes = first.make.recipe(first.ground, age);
        Some(Slot { cost: sum, makes, warn, ..slot(Do::Renew, photo(shot), (T::Renew, hint), label(Action::Rise)) })
    };
    // Une bande se paie devant son comptoir ; pour la garder, il suffit d'en avoir choisi quelqu'un.
    let hire = |post: u32| {
        let texts = if camp::ours(play, post) { (T::Extend, T::ExtendHint) } else { (T::Hire, T::HireHint) };
        let at = &world.posts[post as usize];
        let act = slot(Do::Hire(post), photo(Shot::of(at.band()[0], at.ground)), texts, String::new());
        Slot { cost: camp::fee(play, post), warn: camp::refusal(play, post, lang), ..act }
    };
    match picked.face(play) {
        None => {
            // Devant un comptoir : y envoyer ses caravanes, ou d'abord bâtir de quoi.
            let here = picked.look.filter(|on| trade::trades(play, *on)).map(|on| {
                let market = about::make(Make::Market, picked.ground, age);
                if let Some(market) = trade::closest(play, on) {
                    let text =
                        if let Target::Post(_) = on { (T::TradeHere, T::TradeHereHint) } else { (T::OfferRoute, T::PactHint) };
                    let act = slot(Do::Trade(on), photo(Shot::Folk(Kind::Caravan)), text, label(Action::Rally));
                    return Slot { on: market.route.is_some_and(|r| r.to == on), ..act };
                }
                let cost = Make::Market.price(picked.ground, age);
                let warn = world.knows(me, Make::Market).map_or_else(|no| about::no(no, lang, age), |()| poor(&cost));
                Slot {
                    cost,
                    warn,
                    ..slot(
                        Do::Place(Make::Market),
                        photo(Shot::House(Make::Market, picked.ground, age)),
                        (market.name, market.hint),
                        String::new(),
                    )
                }
            });
            let everyone = order(Do::Everyone, Order::Everyone, (T::Everyone, T::EveryoneHint), Action::Everyone);
            let army = order(Do::Army, Order::Army, (T::Army, T::ArmyHint), Action::Army);
            let repair = world.buildings.iter().any(hurt).then(|| repair(T::RepairHint));
            let ready = hearth(play).filter(|b| world.may_rise(b).is_ok()).and_then(ascend);
            // Une touche, un geste : le foyer passe devant.
            let key = if ready.is_some() { String::new() } else { label(Action::Rise) };
            // Celui qui attend de quoi payer n'a rien à se reprocher.
            let texts = (T::RenewAll, T::RenewAllHint);
            let old = renew(&world.stale(me), T::RenewAllHint).map(|all| Slot {
                on: world.renews(me),
                cost: all.cost,
                ..slot(Do::RenewAll, all.sign, texts, key)
            });
            let bands = world.rules.plays(Twist::Bands);
            let band = if let Some(Target::Post(post)) = picked.look.filter(|_| bands) { Some(hire(post)) } else { None };
            here.into_iter().chain(band).chain(ready).chain([build, everyone, army]).chain(repair).chain(old).collect()
        }
        Some(Face::Folk(Kind::Settler, _)) => {
            vec![build, repair(T::RepairHint), aim(Walk::March), aim(Walk::Go), stop]
        }
        Some(Face::Folk(Kind::Caravan, _)) => vec![route(), aim(Walk::Go), stop],
        Some(Face::Folk(kind, _)) => {
            let hold = order(Do::Hold, Order::Hold, (T::Hold, T::HoldHint), Action::Hold);
            // Une île que l'on connaît d'avance n'a rien à découvrir.
            let explore = (world.rules.fog == Fog::Full && kind != Kind::Engine).then(|| Slot {
                on: picked.soldiers(world).all(|u| matches!(u.task, Task::Scout(_))),
                ..order(Do::Explore, Order::Explore, (T::Explore, T::ExploreHint), Action::Explore)
            });
            // Le gibier d'ici, en photo : c'est lui que l'on va chercher.
            let hunt = (kind == Kind::Hunter).then(|| Slot {
                on: picked.soldiers(world).all(|u| matches!(u.task, Task::Hunt(_))),
                ..slot(Do::Hunt, photo(Shot::Beast(Species::of(play.home())[0])), (T::Hunt, T::HuntHint), label(Action::Hunt))
            });
            let first = [aim(Walk::March), aim(Walk::Go)].into_iter().chain(explore).chain(hunt);
            let longer = camp::contract(play, picked).map(hire);
            first.chain([aim(Walk::Patrol), hold, stop]).chain(longer).collect()
        }
        Some(Face::House(make)) => {
            let done = |b: &Building| b.make == make && b.done();
            let ready = picked.buildings.iter().filter_map(|id| play.building(*id)).any(done);
            if !ready {
                return vec![order(Do::Cancel, Order::Raze, (T::GiveBack, T::GiveBackHint), Action::Cancel)];
            }
            let same = || picked.buildings.iter().filter_map(|id| play.building(*id)).filter(|b| b.make == make);
            let halt = slot(Do::Renounce, photo(Shot::Order(Order::Stop)), (T::Renounce, T::RenounceHint), label(Action::Cancel));
            // Tout est en travaux : il n'y a rien d'autre à en faire.
            if same().all(|b| b.rise.is_some()) {
                return vec![halt];
            }
            let halt = same().any(|b| b.rise.is_some()).then_some(halt);
            let trains = make.plan().trains;
            let old: Vec<&Building> = same().filter(|b| b.make != Make::Hearth && world.next_age(b).is_some()).collect();
            let rise = if make == Make::Hearth {
                same().next().and_then(ascend)
            } else {
                renew(&old, if trains.is_empty() { T::RenewHint } else { T::OutfitHint })
            };
            // Un bâtiment abîmé le dit d'abord.
            let cost = owed(play, picked);
            let short = Good::ALL.into_iter().any(|g| cost[g as usize] > 0 && world.stock[usize::from(me)][g as usize] == 0);
            let broken = picked.buildings.iter().filter_map(|id| world.building(*id)).any(hurt);
            let mend = broken.then(|| Slot {
                cost,
                warn: if short { lang.get(T::TooPoor).into() } else { String::new() },
                ..repair(T::MendHint)
            });
            let (here, coming, room) = world.people(me);
            let mut all: Vec<Slot> = trains
                .iter()
                .map(|&kind| {
                    let (ground, age) = picked.kind_of(play, make);
                    let (about, cost) = (about::kind(kind, age, ground), kind.trade().cost);
                    let full = kind != Kind::Caravan && here + coming >= room;
                    let enough = kind == Kind::Caravan && trade::market(play, picked).is_none_or(|b| !world.hires(b));
                    let warn = match () {
                        () if full => lang.get(T::NoRoom).into(),
                        () if enough => lang.get(T::EnoughCaravans).into(),
                        () => poor(&cost),
                    };
                    let sign = photo(Shot::of(kind, ground));
                    let drill = kind.soldier().then_some(Drill { kind, ground, age, school: false });
                    let act = slot(Do::Train(kind), sign, (about.name, about.hint), about.letter.into());
                    Slot { cost, warn, drill, ..act }
                })
                .collect();
            if let Some(market) = trade::market(play, picked) {
                all.push(route());
                // On nous propose une route : l'accepter ouvre la même dans l'autre sens.
                let offers = world.offers(market).filter(|b| market.route.map(|r| r.to) != Some(Target::Building(b.id)));
                all.extend(offers.map(|b| {
                    let sign = Sign::Photo(Shot::House(Make::Market, b.ground, b.age), usize::from(b.owner));
                    slot(Do::Trade(Target::Building(b.id)), sign, (T::AcceptRoute, T::PactHint), String::new())
                }));
            } else if !trains.is_empty() {
                let rally = order(Do::Rally, Order::Rally, (T::Rally, T::RallyHint), Action::Rally);
                all.push(Slot { on: mode == Mode::Rally, ..rally });
            }
            if matches!(make, Make::Lore | Make::Smelter) {
                all.extend(mind::shelf(play, make).into_iter().map(|lesson| {
                    let Hint { title, text, gives, cost, warn, .. } = mind::hint(play, lesson, lang);
                    let on = world.studied(me, lesson).is_some();
                    let act = slot(Do::Study(lesson), photo(Shot::Lesson(lesson)), (title, text), String::new());
                    Slot { gives, cost, warn, on, ..act }
                }));
            }
            // On ferme d'abord ce qui est ouvert.
            if make == Make::Dam {
                let open = same().any(|b| b.dam.as_ref().is_some_and(|d| d.open));
                let texts = if open { (T::CloseGates, T::CloseGatesHint) } else { (T::OpenGates, T::OpenGatesHint) };
                let (ground, age) = picked.kind_of(play, make);
                let shot = if open { Shot::House(make, ground, age) } else { Shot::Sluice };
                all.push(slot(Do::Sluice(!open), photo(shot), texts, label(Action::Hold)));
            }
            if make != Make::Hearth {
                all.push(order(Do::Cancel, Order::Raze, (T::Raze, T::RazeHint), Action::Cancel));
            }
            // Des places libres : quelqu'un y va d'un clic.
            let staff = same()
                .any(|b| vacant(play, b))
                .then(|| slot(Do::Staff(None), photo(Shot::Folk(Kind::Settler)), (T::Staff, T::StaffHint), String::new()));
            mend.into_iter().chain(staff).chain(rise).chain(halt).chain(all).collect()
        }
    }
}

/// Le liseré du bouton que montrent les premiers pas.
#[derive(Component)]
struct Lure;

fn glow(time: Res<Time<Real>>, mut all: Query<&mut BorderColor, With<Lure>>) {
    let k = 0.55 + 0.45 * (time.elapsed_secs() * 5.5).sin();
    all.iter_mut().for_each(|mut edge| *edge = BorderColor::all(rgb(WARN).with_alpha(k)));
}

fn card(mut canvas: Canvas, picked: Res<Picked>, map: Res<Keymap>, guide: Res<Guide>) {
    let lang = canvas.lang();
    let alive = |play: &&Play| !play.world.out[usize::from(play.me)];
    let slots = canvas.session.play.as_ref().filter(alive).map(|play| slots(play, &picked, &map, lang));
    let have = canvas.session.play.as_ref().map(|play| play.world.stock[usize::from(play.me)]).unwrap_or_default();
    let lacks = |s: &Slot| Good::ALL.map(|g| (s.cost[g as usize] > 0) as u8 + (s.cost[g as usize] > have[g as usize]) as u8);
    let tell = |s: &Slot| format!("{:?}{:?}{}{}{}{:?}", s.what, s.name, s.key, s.on, s.warn, lacks(s));
    let lure = canvas.session.play.as_ref().and_then(|play| guide.lure(play, &picked));
    // La liste montre les bâtiments tels qu'on les ferait sur le terrain que l'on regarde.
    let ground = matches!(picked.mode, Mode::Build | Mode::Place(_)).then_some(picked.ground);
    let state = slots.as_ref().map(|all| format!("{}{lure:?}{ground:?}", all.iter().map(tell).collect::<String>()));
    if !canvas.stale(Zone::Card, state) {
        return;
    }
    let Canvas { commands, look, studio, session, .. } = &mut canvas;
    let (Some(slots), Some(_)) = (slots, &session.play) else { return };
    let (width, height, photo) = if slots.iter().any(|s| s.cost.iter().any(|n| *n > 0)) { TALL } else { KEY };
    // Dans la liste des bâtiments, « Retour » tient à côté du nom du terrain : il ne prend pas une rangée.
    let (back, slots): (Vec<Slot>, Vec<Slot>) = slots.into_iter().partition(|s| ground.is_some() && s.what == Do::Back);
    let across = if ground.is_some() || slots.len() == 7 { 4 } else { slots.len().min(3) as u16 };
    let node = Node {
        display: Display::Grid,
        grid_template_columns: RepeatedGridTrack::px(across, width),
        padding: px(8).all(),
        column_gap: px(5),
        row_gap: px(5),
        ..corner(false, false)
    };
    commands.spawn((Part(Zone::Card), Tray, look.panel(node))).with_children(|p| {
        if let Some(ground) = ground {
            let (name, hint) = about::ground(ground);
            let node = Node { grid_column: GridPlacement::span(across), padding: UiRect::axes(px(4), px(1)), ..row(8.0) };
            p.spawn((node, Pickable::IGNORE)).with_children(|p| {
                let words = Node { flex_grow: 1.0, flex_basis: px(0), align_items: AlignItems::FlexStart, ..column(0.0) };
                p.spawn((words, Pickable::IGNORE)).with_children(|p| {
                    p.spawn(look.title(lang.get(name), 17.0));
                    p.spawn(look.text(lang.get(hint), 12.5, SOFT));
                });
                for s in back {
                    let node = Node { padding: UiRect::axes(px(8), px(2)), column_gap: px(6), ..default() };
                    let hint = Hint { key: s.key.clone(), ..Hint::new(s.name, s.hint) };
                    p.spawn((look.button(node, look.quiet(), s.what), hint)).with_children(|p| {
                        draw(p, studio, s.sign, 30.0);
                        cap(p, look, &s.key, 11.0, (INK, rgb(NIGHT).with_alpha(0.7)));
                    });
                }
            });
        }
        for s in slots {
            let node = Node { width: px(width), height: px(height), padding: UiRect::axes(px(3), px(2)), ..column(0.0) };
            let blocked = !s.warn.is_empty();
            let tone = if blocked { look.quiet().still() } else { look.choice(s.on) };
            let ink = if blocked { SOFT } else { INK };
            let cost = if s.what == Do::Repair { Stock::default() } else { s.cost };
            let (title, text, key) = (s.name, s.hint, s.key.clone());
            let hint = Hint { title, text, gives: s.gives, key, cost, makes: s.makes, tie: s.tie, drill: s.drill, warn: s.warn };
            p.spawn((look.button(node, tone, s.what), hint)).with_children(|p| {
                match s.sign {
                    Sign::Photo(shot, team) if blocked => {
                        p.spawn(studio.photo(shot, team, photo, 0.45));
                    }
                    Sign::Photo(shot, team) => {
                        p.spawn((studio.photo(shot, team, photo, 1.0), look.halo()));
                    }
                    Sign::Stall(k) => {
                        p.spawn((studio.stall(k, photo), look.halo()));
                    }
                    sign => draw(p, studio, sign, photo * 0.7),
                }
                p.spawn(look.strong(lang.get(s.name), 12.0, ink))
                    .insert(TextLayout::new(Justify::Center, LineBreak::WordBoundary));
                if s.what == Do::Repair {
                    // Son prix baisse à chaque coup de marteau : il vit sur place.
                    let node = Node { flex_wrap: FlexWrap::Wrap, justify_content: JustifyContent::Center, ..row(4.0) };
                    p.spawn((node, Pickable::IGNORE)).with_children(|p| {
                        for good in Good::ALL.into_iter().filter(|g| s.cost[*g as usize] > 0) {
                            p.spawn((row(2.0), Pickable::IGNORE)).with_children(|p| {
                                p.spawn(studio.good(good, 17.0));
                                p.spawn((Live::Owed(good), look.strong("", 11.0, INK)));
                            });
                        }
                    });
                } else if s.cost.iter().any(|n| *n > 0) {
                    // Un long prix ne tient pas ici : on ne montre que ce qui manque, et la bulle dit le reste.
                    let long = s.cost.iter().filter(|n| **n > 0).count() > 3;
                    let shown = std::array::from_fn(|g| if long && s.cost[g] <= have[g] { 0 } else { s.cost[g] });
                    price(p, (look, studio), &shown, Some(&have), 11.0);
                }
                if !s.key.is_empty() {
                    let corner = Node { position_type: PositionType::Absolute, left: px(3), top: px(3), ..default() };
                    // Par-dessus l'image : fond sombre et lettre claire.
                    let shade = (INK, rgb(NIGHT).with_alpha(0.7));
                    p.spawn((corner, Pickable::IGNORE)).with_children(|p| cap(p, look, &s.key, 11.0, shade));
                }
                if lure == Some(s.what) && !blocked {
                    let edge = Node {
                        position_type: PositionType::Absolute,
                        left: px(-4),
                        right: px(-4),
                        top: px(-4),
                        bottom: px(-4),
                        border: px(3).all(),
                        border_radius: look.theme().corners(0.7),
                        ..default()
                    };
                    p.spawn((Lure, edge, BorderColor::all(Color::NONE), Pickable::IGNORE));
                }
            });
        }
    });
}

/// Ce que l'on attend de la main : où cliquer, et avec quoi.
fn advice(mut canvas: Canvas, picked: Res<Picked>) {
    let lang = canvas.lang();
    let nothing = picked.units.is_empty() && picked.buildings.is_empty() && picked.look.is_none();
    let text = canvas.session.play.as_ref().and_then(|play| {
        let (shot, text) = match picked.mode {
            Mode::Aim(Walk::Go) => (Shot::Order(Order::Move), T::PickTarget),
            Mode::Aim(Walk::Patrol) => (Shot::Order(Order::Patrol), T::PickEnemy),
            Mode::Aim(Walk::March) => (Shot::Order(Order::Attack), T::PickEnemy),
            Mode::Repair => (Shot::Order(Order::Repair), T::RepairHint),
            Mode::Rally => (Shot::Order(Order::Rally), T::RallyHint),
            Mode::Route => (Shot::Stall(0), T::PickPost),
            Mode::Call => (Shot::Order(Order::Rally), T::PickCall),
            Mode::Place(make) => {
                let age = play.world.age(play.me);
                (Shot::House(make, picked.ground, age), about::make(make, picked.ground, age).name)
            }
            Mode::Build => (Shot::Order(Order::Build), T::BuildHint),
            Mode::None => return None,
        };
        Some((Sign::Photo(shot, usize::from(play.me)), lang.get(text)))
    });
    let state = text.as_ref().map(|t| format!("{t:?}{nothing}"));
    if !canvas.stale(Zone::Advice, state) {
        return;
    }
    let Canvas { commands, look, studio, .. } = &mut canvas;
    let Some((sign, text)) = text else { return };
    let up = if nothing { px(20) } else { px(168) };
    commands.spawn((Part(Zone::Advice), centered(auto(), up), Pickable::IGNORE)).with_children(|p| {
        let node = Node { padding: UiRect::new(px(10), px(18), px(4), px(4)), ..row(9.0) };
        // Un simple bandeau : on doit pouvoir viser à travers.
        p.spawn((look.theme().panel(node), Pickable::IGNORE)).with_children(|p| {
            draw(p, studio, sign, 36.0);
            p.spawn(look.strong(text, 17.0, INK));
            if !matches!(picked.mode, Mode::Place(_)) {
                return;
            }
            let turns = picked.mode != Mode::Place(Make::Dam);
            let all =
                [(T::KeyClick, T::Build), (T::KeyWheel, T::PlaceTurn), (T::KeyShift, T::PlaceMore), (T::KeyEscape, T::PlaceStop)];
            for (cap, what) in all.into_iter().filter(|(_, what)| turns || *what != T::PlaceTurn) {
                p.spawn((Node { margin: UiRect::left(px(8)), ..row(6.0) }, Pickable::IGNORE)).with_children(|p| {
                    key(p, look, lang.get(cap));
                    p.spawn(look.text(lang.get(what), 16.0, SOFT));
                });
            }
        });
    });
}

/// L'eau d'un lac.
const LAKE: u32 = 0x5fb8d6;
/// Ce qu'une fumée doit faire à la terre pour qu'un champ, qui la soigne, en souffre quand même.
const SOILS: i32 = -90;

/// Au bout de la souris, pendant que l'on pose : pourquoi ce n'est pas possible, ou ce qu'il faut savoir de l'endroit.
fn label(
    mut canvas: Canvas,
    picked: Res<Picked>,
    ui: Res<UiScale>,
    window: Query<&Window, With<PrimaryWindow>>,
    mut parts: Query<(&Part, &mut Node)>,
) {
    let lang = canvas.lang();
    let cursor = window.single().ok().and_then(|w| Some((w.cursor_position()? / ui.0, w.size() / ui.0)));
    let ghost = picked.ghost.filter(|_| cursor.is_some()).zip(canvas.session.play.as_ref()).map(|(g, play)| {
        let at = (g.x, g.z);
        let far = || pose::haul(play, g.make, at).filter(|(_, far)| *far).map(|_| (lang.get(T::FarDepot).to_string(), WARN));
        let goods = if g.no.is_none() && g.make == Make::Store { pose::within_reach(play, at) } else { vec![] };
        // Son bon voisin, s'il est là : on voit ce que l'on y gagne.
        let mate = play.world.mate(play.me, (g.make, g.x, g.z)).filter(|_| g.no.is_none());
        let tie = mate.and_then(|b| about::tie(g.make, b.ground, play.world.age(play.me), lang));
        // Une fumée salit les champs d'à côté : on le sait avant de bâtir l'un ou l'autre.
        let smoke = || {
            let spoilt = play.world.smothers(play.me, (g.make, g.x, g.z));
            let poor = g.make == Make::Field && play.world.smoky(play.me, g.x, g.z);
            // Le vent en porte chez les autres : ce que l'on connaît de leurs champs.
            let theirs = play.buildings().filter(|b| b.make == Make::Field && !play.ours(b.owner));
            let over = theirs.filter(|b| play.world.plume(play.me, (g.make, g.x, g.z), (b.x, b.z)) <= SOILS).count();
            let text = match () {
                () if poor => (T::SmokyHere, POOR),
                () if spoilt > 0 => (T::Smothers, spoilt as i32),
                () if over > 0 => (T::SmokesOver, over as i32),
                () => return None,
            };
            Some((lang.with(text.0, text.1), WARN))
        };
        // Un moulin sur une hauteur, face au vent.
        let brisk = || {
            let more = play.world.brisk(picked.ground, play.world.age(play.me), (g.x, g.z));
            (g.make == Make::Field && more > 0).then(|| (lang.with(T::WindyHere, more), GOOD))
        };
        // Près de l'eau, un marché est un port.
        let port = || {
            let lane = (g.make == Make::Market).then(|| play.world.lane(g.x, g.z)).flatten();
            lane.map(|_| (lang.get(T::PortHere).to_string(), GOOD))
        };
        let no = g.no.map(|no| (about::no(no, lang, play.world.age(play.me)), BAD));
        let wet = || if g.make == Make::Field { watered(play, lang, at) } else { None };
        let one = no.or_else(smoke).or_else(wet).or_else(far).or_else(port).or_else(brisk);
        let water = if g.make == Make::Dam && g.no.is_none() { diverted(play, lang, at) } else { vec![] };
        (one.into_iter().chain(water).collect::<Vec<_>>(), goods, tie)
    });
    let ghost = ghost.filter(|(lines, goods, tie)| !lines.is_empty() || !goods.is_empty() || tie.is_some());
    // À droite de la souris, ou à gauche s'il n'y a plus la place.
    let spot = cursor.map_or(default(), |(at, size)| {
        let left = at.x > size.x - 380.0;
        let (near, far) = (px(at.x + 26.0), px(size.x - at.x + 18.0));
        (if left { auto() } else { near }, if left { far } else { auto() }, px((at.y + 18.0).min(size.y - 60.0)))
    });
    if !canvas.stale(Zone::Tag, ghost.as_ref().map(|g| format!("{g:?}"))) {
        for (_, mut node) in parts.iter_mut().filter(|(part, _)| part.0 == Zone::Tag) {
            (node.left, node.right, node.top) = spot;
        }
        return;
    }
    let Some((lines, goods, tie)) = ghost else { return };
    let (left, right, top) = spot;
    let node = Node { padding: UiRect::axes(px(13), px(7)), align_items: AlignItems::FlexStart, ..column(5.0) };
    let node = Node { position_type: PositionType::Absolute, left, right, top, ..node };
    let team = canvas.session.play.as_ref().map_or(0, |play| usize::from(play.me));
    let Canvas { commands, look, studio, .. } = &mut canvas;
    commands.spawn((Part(Zone::Tag), look.theme().panel(node), GlobalZIndex(3), Pickable::IGNORE)).with_children(|p| {
        for (text, color) in lines {
            p.spawn(look.strong(&text, 16.0, color));
        }
        if !goods.is_empty() {
            p.spawn((row(12.0), Pickable::IGNORE)).with_children(|p| {
                for (good, n) in goods {
                    p.spawn((row(5.0), Pickable::IGNORE)).with_children(|p| {
                        p.spawn(studio.good(good, 30.0));
                        p.spawn(look.strong(&n.to_string(), 16.0, INK));
                    });
                }
            });
        }
        if let Some(tie) = tie {
            neighbour(p, (look, studio), &tie, team, GOOD);
        }
    });
}

/// Les nouvelles, sous l'époque. Un clic y mène.
fn news(mut canvas: Canvas, herald: Res<Herald>, guide: Res<Guide>) {
    let shown: Vec<u32> = herald.notices.iter().map(|n| n.id).collect();
    let state = (!shown.is_empty()).then(|| format!("{shown:?}{}", guide.tall));
    if !canvas.stale(Zone::News, state) {
        return;
    }
    let Canvas { commands, look, studio, .. } = &mut canvas;
    let node = Node {
        position_type: PositionType::Absolute,
        left: px(20),
        top: px(UNDER + guide.tall),
        align_items: AlignItems::FlexStart,
        ..column(7.0)
    };
    commands.spawn((Part(Zone::News), node, Pickable::IGNORE)).with_children(|p| {
        for Notice { sign, text, color, place, .. } in &herald.notices {
            let node =
                Node { padding: UiRect::axes(px(14), px(8)), column_gap: px(10), align_items: AlignItems::Center, ..default() };
            let line = |p: &mut ChildSpawnerCommands| {
                // Bonne ou mauvaise, une nouvelle se reconnaît à son liseré.
                let edge = Node { width: px(4), align_self: AlignSelf::Stretch, border_radius: BorderRadius::MAX, ..default() };
                p.spawn((edge, BackgroundColor(rgb(*color)), Pickable::IGNORE));
                draw(p, studio, *sign, 40.0);
                p.spawn(look.strong(text, 16.0, INK));
            };
            if let Some(place) = place {
                p.spawn(look.button(node, look.quiet(), Act::Visit(*place))).with_children(line);
            } else {
                p.spawn((look.theme().panel(node), Pickable::IGNORE)).with_children(line);
            }
        }
    });
}

/// Ses alliés, en haut à droite : de quoi les appeler, et leur réserve d'un clic.
fn kin(
    p: &mut ChildSpawnerCommands,
    (look, studio, lang): (&Look, &Studio, Lang),
    (session, play): (&Session, &Play),
    (giving, map): (Option<u8>, &Keymap),
) {
    let world = &play.world;
    if play.fallen() {
        let node = Node { padding: UiRect::new(px(8), px(16), px(3), px(3)), ..row(9.0) };
        p.spawn((look.theme().panel(node), Hovered::default(), Hint::new(T::Fallen, T::FallenHint))).with_children(|p| {
            p.spawn(studio.token(Token::Fallen, 40.0));
            p.spawn(look.strong(lang.get(T::Fallen), 15.0, INK));
        });
    }
    let chip = |right: f32| Node { padding: UiRect::new(px(6), px(right), px(2), px(2)), column_gap: px(8), ..default() };
    for (n, who) in play.allies().filter(|k| !world.out[usize::from(*k)]).enumerate() {
        let team = usize::from(who);
        p.spawn((row(6.0), Pickable::IGNORE)).with_children(|p| {
            // Un seul appel vaut pour tous. Qui n'a plus de village n'a plus rien à demander ni à donner : il va voir.
            if n == 0 && play.lives() {
                let hint = Hint { key: map.label(Action::Call, lang), ..Hint::new(T::DoCall, T::CallHint) };
                p.spawn((look.button(chip(12.0), look.quiet(), Do::Call), hint)).with_children(|p| {
                    p.spawn(studio.photo(Shot::Order(Order::Rally), usize::from(play.me), 40.0, 1.0));
                    p.spawn(look.strong(lang.get(T::Call), 15.0, INK));
                });
            }
            let home = world.buildings.iter().find(|b| b.owner == who && b.make == Make::Hearth);
            let (act, hint) = match home.filter(|_| play.fallen()) {
                Some(b) => (Act::Visit(place(&world.map, b.x, b.z)), T::VisitHint),
                None => (Act::Give(who), T::GiveHint),
            };
            let tone = look.choice(giving == Some(who) && play.lives());
            p.spawn((look.button(chip(14.0), tone, act), Hint::new(T::Ally, hint))).with_children(|p| {
                let hearth = Shot::House(Make::Hearth, world.map.home(team), world.age(who));
                p.spawn(studio.photo(hearth, team, 40.0, 1.0));
                p.spawn(dot(TEAMS[team], 11.0));
                p.spawn(look.strong(&session.name(who, lang), 15.0, INK));
            });
        });
        if giving != Some(who) || !play.lives() {
            continue;
        }
        let node = Node { padding: px(6).all(), flex_wrap: FlexWrap::Wrap, max_width: px(330), ..row(4.0) };
        p.spawn(look.panel(node)).with_children(|p| {
            // Le savoir ne se donne pas.
            for good in Good::ALL.into_iter().filter(|good| *good != Good::Lore && known(play, *good)) {
                let node = Node { width: px(58), padding: UiRect::axes(px(2), px(4)), ..column(1.0) };
                let hint = Hint::new(about::good(good), T::SendHint);
                p.spawn((look.button(node, look.quiet(), Do::Send(who, good)), hint)).with_children(|p| {
                    p.spawn(studio.good(good, 38.0));
                    p.spawn((Live::Kin(who, good), look.strong("", 14.0, INK)));
                });
            }
        });
    }
}

/// En haut à droite : ses alliés ; puis ce qui a une fin, les Merveilles qui s'éveillent, à qui elles sont, et le temps qu'il
/// reste, et nos mercenaires. Un clic y mène, ou les choisit.
fn omen(mut canvas: Canvas, giving: Res<Giving>, map: Res<Keymap>) {
    let hired = |play: &Play| -> Vec<(u32, usize)> {
        let ours = |post: u32| mine(play).filter(|u| !u.leaving() && u.hire.is_some_and(|h| h.post == post)).count();
        (0..play.world.posts.len() as u32).map(|post| (post, ours(post))).filter(|(_, n)| *n > 0).collect()
    };
    // La réserve ouverte se refait quand une matière s'y ajoute.
    let giving = giving.0.filter(|(game, _)| *game == canvas.session.games).map(|(_, who)| who);
    let ties = |play: &Play| -> Option<String> {
        let allies: Vec<_> = play.allies().map(|k| (k, play.world.out[usize::from(k)], play.world.age(k))).collect();
        let goods = giving.map(|_| Good::ALL.map(|good| known(play, good)));
        (!allies.is_empty())
            .then(|| format!("{allies:?}{}{giving:?}{goods:?}{:?}", play.fallen(), map.label(Action::Call, Lang::En)))
    };
    let (all, bands, allies): (Vec<(u32, u8)>, _, _) = match canvas.session.play.as_ref().filter(|play| !play.over()) {
        Some(play) => (play.world.wonders().map(|b| (b.id, b.owner)).collect(), hired(play), ties(play)),
        None => (vec![], vec![], None),
    };
    let some = !all.is_empty() || !bands.is_empty() || allies.is_some();
    if !canvas.stale(Zone::Omen, some.then(|| format!("{all:?}{bands:?}{allies:?}"))) {
        return;
    }
    let lang = canvas.lang();
    let Canvas { commands, look, studio, session, .. } = &mut canvas;
    let Some(play) = &session.play else { return };
    let node = Node {
        position_type: PositionType::Absolute,
        right: px(20),
        top: px(BELOW),
        align_items: AlignItems::FlexEnd,
        ..column(6.0)
    };
    commands.spawn((Part(Zone::Omen), node, Pickable::IGNORE)).with_children(|p| {
        if allies.is_some() {
            // La bulle s'ouvre sous le tout : elle ne couvre pas la réserve.
            let node = Node { align_items: AlignItems::FlexEnd, ..column(6.0) };
            let kin = |p: &mut ChildSpawnerCommands| kin(p, (look, studio, lang), (session, play), (giving, &map));
            p.spawn((node, Tray, Pickable::IGNORE)).with_children(kin);
        }
        for b in play.world.wonders() {
            let team = usize::from(b.owner);
            let text = if b.owner == play.me {
                lang.get(T::WonderMine).into()
            } else {
                lang.with(T::WonderTheirs, session.name(b.owner, lang))
            };
            let node = Node { padding: UiRect::new(px(8), px(16), px(3), px(3)), column_gap: px(10), ..default() };
            let hint = Hint::new(about::make(b.make, b.ground, b.age).name, T::WonderHint);
            let to = Act::Visit(place(&play.world.map, b.x, b.z));
            p.spawn((look.button(node, look.quiet(), to), hint)).with_children(|p| {
                p.spawn(studio.photo(Shot::House(b.make, b.ground, b.age), team, 52.0, 1.0));
                p.spawn((Node { align_items: AlignItems::FlexStart, ..column(4.0) }, Pickable::IGNORE)).with_children(|p| {
                    p.spawn(look.strong(&text, 15.0, INK));
                    p.spawn((row(9.0), Pickable::IGNORE)).with_children(|p| {
                        gauge(p, px(180), 9.0, TEAMS[team], Live::Awakening(b.id));
                        p.spawn((Live::Awakening(b.id), look.title("", 17.0)));
                    });
                });
            });
        }
        for (post, n) in bands {
            let at = &play.world.posts[post as usize];
            let node = Node { padding: UiRect::new(px(6), px(12), px(2), px(2)), column_gap: px(7), ..default() };
            let hint = Hint::new(T::Mercenaries, T::BandHint);
            p.spawn((look.button(node, look.quiet(), Do::Band(post)), hint)).with_children(|p| {
                p.spawn(studio.photo(Shot::of(at.band()[0], at.ground), usize::from(play.me), 38.0, 1.0));
                p.spawn(look.strong(&format!("×{n}"), 15.0, INK));
                p.spawn((Live::Contract(post), look.title("", 17.0)));
            });
        }
    });
}

fn trouble(mut canvas: Canvas) {
    let text = canvas.session.play.as_ref().and_then(|play| {
        Some(if play.desync {
            (T::Desync, BAD)
        } else if canvas.session.status == Status::Reconnecting {
            (T::Reconnecting, BAD)
        } else if play.behind() > 30 {
            (T::CatchingUp, INK)
        } else {
            return None;
        })
    });
    if !canvas.stale(Zone::Trouble, text.map(|t| format!("{t:?}"))) {
        return;
    }
    let lang = canvas.lang();
    let Canvas { commands, look, .. } = &mut canvas;
    let Some((text, color)) = text else { return };
    commands.spawn((Part(Zone::Trouble), centered(px(110), auto()), Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.panel(Node { padding: UiRect::axes(px(24), px(14)), ..default() })).with_children(|p| {
            p.spawn(look.strong(lang.get(text), 20.0, color));
        });
    });
}

/// La bulle au survol. Elle attend un peu, et se pose hors du panneau.
#[allow(clippy::too_many_arguments)]
fn tip(
    mut canvas: Canvas,
    time: Res<Time<Real>>,
    ui: Res<UiScale>,
    window: Query<&Window, With<PrimaryWindow>>,
    hints: Query<(Entity, &Hint, &Hovered, &ComputedNode, &UiGlobalTransform)>,
    parents: Query<&ChildOf>,
    trays: Query<(&ComputedNode, &UiGlobalTransform), With<Tray>>,
    mut since: Local<(String, f32)>,
) {
    let over = hints.iter().find(|(_, _, hovered, ..)| hovered.get());
    let what = over.map_or(String::new(), |(_, h, ..)| format!("{:?}{}", h.title, h.key));
    if since.0 != what {
        // D'une bulle à sa voisine, on n'attend pas de nouveau.
        let warm = since.1 > 0.35 && !since.0.is_empty() && !what.is_empty();
        *since = (what.clone(), if warm { 0.36 } else { 0.0 });
    }
    since.1 += time.delta_secs();
    let over = over.filter(|_| since.1 > 0.35);
    let state = over.map(|(e, h, ..)| format!("{e:?}{what}{}", h.warn));
    if !canvas.stale(Zone::Tip, state) {
        return;
    }
    let (Some((e, hint, _, node, at)), Ok(window)) = (over, window.single()) else { return };
    let lang = canvas.lang();
    let Canvas { commands, look, studio, session, .. } = &mut canvas;
    let k = ui.0 * window.scale_factor();
    let rect = |node: &ComputedNode, at: &UiGlobalTransform| Rect::from_center_size(at.translation / k, node.size() / k);
    let near = rect(node, at);
    let tray = parents.iter_ancestors(e).find_map(|e| trays.get(e).ok()).map_or(near, |(n, t)| rect(n, t));
    let size = window.size() / ui.0;
    let above = near.center().y > size.y / 2.0;
    // En jeu, la bulle s'ouvre au-dessus ou au-dessous ; au menu, à côté : rien n'y couvre ce que l'on règle.
    let (left, y) = match session.play {
        Some(_) => (near.center().x - TIP / 2.0, if above { tray.min.y - 10.0 } else { tray.max.y + 10.0 }),
        None => {
            let left = if tray.center().x < size.x / 2.0 { tray.max.x + 14.0 } else { tray.min.x - TIP - 14.0 };
            (left, if above { near.max.y } else { near.min.y })
        }
    };
    let node = Node {
        position_type: PositionType::Absolute,
        left: px(left.clamp(20.0, (size.x - TIP - 20.0).max(20.0))),
        width: px(TIP),
        top: if above { auto() } else { px(y) },
        bottom: if above { px(size.y - y) } else { auto() },
        padding: UiRect::axes(px(16), px(12)),
        ..column(6.0)
    };
    let have = session.play.as_ref().map(|play| play.world.stock[usize::from(play.me)]);
    // Opaque : une annonce qui passe dessous ne s'y lit pas.
    let panel = (look.theme().panel(node), look.theme().back());
    commands.spawn((Part(Zone::Tip), panel, GlobalZIndex(4), Pickable::IGNORE)).with_children(|p| {
        p.spawn((Node { justify_content: JustifyContent::SpaceBetween, ..row(10.0) }, Pickable::IGNORE)).with_children(|p| {
            p.spawn(look.title(lang.get(hint.title), 19.0));
            if !hint.key.is_empty() {
                key(p, look, &hint.key);
            }
        });
        for by in &hint.gives {
            p.spawn(look.strong(&mind::gift(*by, lang), 16.0, GOOD));
        }
        // Celui que l'on forme là, avant ce qu'il sait faire.
        let team = session.play.as_ref().map_or(0, |play| usize::from(play.me));
        if let Some(d) = hint.drill.filter(|d| d.school) {
            p.spawn((row(8.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn(studio.photo(Shot::of(d.kind, d.ground), team, 44.0, 1.0));
                p.spawn(look.strong(lang.get(about::kind(d.kind, d.age, d.ground).name), 16.0, INK));
            });
        }
        p.spawn(look.text(lang.get(hint.text), 16.0, SOFT));
        if let Some(d) = hint.drill {
            duel(p, (look, studio), lang, (d.kind, d.age), team);
        }
        if let Some(r) = hint.makes.filter(|r| r.takes.iter().any(|n| *n > 0)) {
            recipe(p, (look, studio), r);
        }
        if let (Some(tie), Some(play)) = (&hint.tie, &session.play) {
            neighbour(p, (look, studio), tie, usize::from(play.me), INK);
        }
        if hint.cost.iter().any(|n| *n > 0) {
            // Aligné sur le texte, et sur la recette au-dessus.
            p.spawn((row(0.0), Pickable::IGNORE)).with_children(|p| price(p, (look, studio), &hint.cost, have.as_ref(), 16.0));
        }
        if !hint.warn.is_empty() {
            p.spawn(look.strong(&hint.warn, 16.0, BAD));
        }
    });
}

// ------------------------------------------------------------ la pause et la fin

/// Ce qui prend tout l'écran.
fn overlay(
    mut canvas: Canvas,
    (paused, options): (Res<Paused>, Res<Options>),
    watching: Res<Watching>,
    (fresh, shelf, map): (Res<Fresher>, Res<Shelf>, Res<Keymap>),
    (mut curve, mut images): (ResMut<Curve>, ResMut<Assets<Image>>),
    mut sound: Sound,
    mut told: Local<u64>,
) {
    let update = fresh.0.now();
    let end = canvas.session.play.as_ref().filter(|_| watching.0 != canvas.session.games).and_then(Play::end);
    let game = canvas.session.play.as_ref().map_or(0, |play| play.game);
    if let Some(won) = end.filter(|_| *told != game) {
        *told = game;
        sound.play(if won { Noise::Victory } else { Noise::Defeat });
    }
    // Les réglages s'ouvrent par-dessus : la carte de pause se verrait au travers.
    let shown = canvas.session.play.is_some() && !options.0 && (paused.0 || end.is_some());
    let kept = canvas.session.play.as_ref().is_some_and(|play| shelf.holds(play));
    let state = shown.then(|| {
        let more = if paused.0 { format!("{update:?}{kept}{map:?}") } else { format!("{:?}", curve.tab) };
        format!("{}{end:?}{more}", paused.0)
    });
    let first = canvas.last.is_none();
    if !canvas.stale(Zone::Overlay, state) {
        return;
    }
    let lang = canvas.lang();
    let Canvas { commands, look, studio, session, .. } = &mut canvas;
    let Some(play) = &session.play else { return };
    let veil = Node {
        position_type: PositionType::Absolute,
        width: percent(100),
        height: percent(100),
        justify_content: JustifyContent::Center,
        align_items: AlignItems::Center,
        ..default()
    };
    let dark = BackgroundColor(rgb(NIGHT).with_alpha(0.55));
    let choice = |p: &mut ChildSpawnerCommands, first: bool, text: T, act: Act| {
        let (tone, color) = if first { (look.main(), NIGHT) } else { (look.quiet(), INK) };
        let mut button = p.spawn(look.button(Node { height: px(54), flex_grow: 1.0, ..default() }, tone, act));
        button.with_children(|p| {
            p.spawn(look.strong(lang.get(text), 21.0, color));
        });
        if first {
            button.insert(Lead);
        }
    };
    commands.spawn((Part(Zone::Overlay), Modal(1), veil, dark, Solid, GlobalZIndex(5))).with_children(|p| {
        let end = end.filter(|_| !paused.0);
        let node = Node { width: px(if end.is_some() { 900 } else { 500 }), padding: px(28).all(), ..column(12.0) };
        // Changer de courbe refait le panneau : il ne remonte pas pour autant.
        p.spawn((look.panel(node), Rise::from(0.0, if first { 26.0 } else { 0.0 }))).with_children(|p| {
            if let Some(won) = end {
                let (title, hint, sign) =
                    if won { (T::Victory, T::VictoryHint, Token::Crown) } else { (T::Defeat, T::DefeatHint, Token::Cold) };
                // Une Merveille s'est éveillée : c'est elle que l'on montre.
                let learned = won && teaches(&play.world.map.setup);
                let crown = play.world.crowned().filter(|_| play.world.survives(play.me));
                let hint = match crown {
                    Some(who) if who == play.me => lang.get(T::VictoryWonder).into(),
                    Some(who) => lang.with(if won { T::VictoryAlly } else { T::DefeatWonder }, session.name(who, lang)),
                    None if learned => lang.get(T::SchoolDone).into(),
                    None if play.allies().next().is_some() => {
                        lang.get(if won { T::VictoryAllies } else { T::DefeatAllies }).into()
                    }
                    None => lang.get(hint).to_string(),
                };
                p.spawn((row(20.0), Pickable::IGNORE)).with_children(|p| {
                    if let Some(who) = crown {
                        let home = play.world.map.home(usize::from(who));
                        let ground = play.world.wonder(who).map_or(home, |b| b.ground);
                        let shot = Shot::House(Make::Wonder, ground, Make::Wonder.since());
                        p.spawn(studio.photo(shot, usize::from(who), 120.0, 1.0));
                    } else {
                        p.spawn(studio.token(sign, 120.0));
                    }
                    p.spawn((column(0.0), Pickable::IGNORE)).with_children(|p| {
                        p.spawn(look.title(lang.get(title), 40.0));
                        p.spawn(look.text(&hint, 18.0, SOFT));
                        if play.legacy().is_some() {
                            p.spawn(look.text(lang.get(T::WillRemain), 16.0, SOFT));
                        }
                    });
                });
                p.spawn(Node { height: px(4), ..default() });
                let show = Show { look, studio, lang, session, play };
                show.table(p);
                p.spawn(Node { height: px(4), ..default() });
                show.curve(p, &mut curve, &mut images);
                p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
                    if !play.online() {
                        let (text, act) = if learned { (T::SchoolNext, Act::Next) } else { (T::Again, Act::Again) };
                        choice(p, true, text, act);
                    }
                    let node = Node { height: px(54), flex_grow: 1.0, column_gap: px(10), ..default() };
                    p.spawn(look.button(node, look.quiet(), Roll)).with_children(|p| {
                        p.spawn(look.icon(Icon::Play, 19.0, INK));
                        p.spawn(look.strong(lang.get(T::Film), 21.0, INK));
                    });
                    choice(p, play.online(), T::Watch, Act::Watch);
                    choice(p, false, T::Leave, Act::Leave);
                });
                return;
            }
            // En ligne, la partie continue.
            p.spawn(look.title(lang.get(if play.online() { T::Menu } else { T::Pause }), 34.0));
            let world = &play.world;
            let isle = Isleland { map: &world.map, rules: &world.rules, me: usize::from(play.me) };
            plate(p, look, studio, lang, isle);
            if let Some(text) = twists::missing(world.rules.cuts, lang) {
                p.spawn(look.text(&text, 15.0, SOFT));
            }
            choice(p, true, T::Resume, Act::Resume);
            choice(p, false, T::Settings, Act::Settings);
            if play.over() {
                choice(p, false, T::Tale, Act::Tale);
            }
            if !play.online() && !play.over() {
                choice(p, false, if kept { T::Saved } else { T::SaveGame }, Act::Save);
            }
            if play.lives() {
                choice(p, false, T::GiveUp, Act::GiveUp);
            }
            choice(p, false, T::Leave, Act::Leave);
            if !play.online() && !play.over() {
                p.spawn(look.text(lang.get(T::SavesItself), 16.0, SOFT));
            }
            p.spawn(Node { height: px(4), ..default() });
            p.spawn(look.strong(lang.get(T::Controls), 16.0, SOFT));
            let camera = [Action::CameraUp, Action::CameraLeft, Action::CameraDown, Action::CameraRight];
            let camera = camera.map(|a| map.label(a, lang)).join(" ");
            for text in [T::HelpSelect, T::HelpMove, T::HelpTrade, T::HelpCamera, T::HelpZoom, T::HelpGroups] {
                p.spawn(look.text(&lang.with(text, &camera), 18.0, INK));
            }
            update_chip(p, look, lang, &update);
        });
    });
}

/// Le cadre de sélection, tant que la souris le tire.
fn band(
    mut commands: Commands,
    (picked, look): (Res<Picked>, Res<Look>),
    window: Query<&Window, With<PrimaryWindow>>,
    ui: Res<UiScale>,
    mut bands: Query<(Entity, &mut Node), With<Band>>,
) {
    let end = window.single().ok().and_then(Window::cursor_position);
    let area = picked.drag.zip(end).filter(|(a, b)| a.distance(*b) > CLICK).map(|(a, b)| Rect::from_corners(a / ui.0, b / ui.0));
    let Some(area) = area else {
        for (e, _) in &bands {
            commands.entity(e).despawn();
        }
        return;
    };
    let node = Node {
        position_type: PositionType::Absolute,
        left: px(area.min.x),
        top: px(area.min.y),
        width: px(area.width()),
        height: px(area.height()),
        border: px(2).all(),
        border_radius: BorderRadius::all(px(4)),
        ..default()
    };
    if let Ok((_, mut old)) = bands.single_mut() {
        *old = node;
    } else {
        let face = BackgroundColor(rgb(look.accent()).with_alpha(0.12));
        commands.spawn((Band, node, face, BorderColor::all(rgb(look.accent())), Pickable::IGNORE));
    }
}

pub struct HudPlugin;

impl Plugin for HudPlugin {
    fn build(&self, app: &mut App) {
        let zones = (age, goods, game, chosen, card, advice, label, news, omen, trouble, tip, overlay);
        app.init_resource::<Paused>().init_resource::<Watching>().init_resource::<Giving>().add_observer(act).add_systems(
            Update,
            (keys.before(Listened).before(Hand), (zones, tell).chain().after(Hand).before(Steered), band, glow).run_if(live),
        );
    }
}
