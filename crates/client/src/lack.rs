//! Ce qui manque à un bâtiment pour servir : une bulle au-dessus de son toit, où l'on voit quoi. Quand ce sont des bras,
//! un clic y envoie quelqu'un ; sinon il ouvre le bâtiment, qui dit la suite.

use std::collections::BTreeMap;

use bevy::prelude::*;
use bevy::ui::UiSystems;
use sim::works::Recipe;
use sim::{Building, Good, Kind, Lesson, Make, Task};

use crate::about::Sign;
use crate::eye::{Eye, Lens};
use crate::game::{Isle, Play, Session};
use crate::guide::Guide;
use crate::hand::{Ask, Do, Hand, Mode, Picked};
use crate::hud::{Hint, WARN, draw};
use crate::look::studio::{Shot, Studio};
use crate::mind;
use crate::relief::place;
use crate::text::T;
use crate::town::tall;
use crate::trade;
use crate::ui::*;

/// Tous les combien de pas on fait le tour du village.
const ROUND: u32 = 10;
/// Ce qui manque moins longtemps que cela, en pas, ne se dit pas : on va chercher de quoi, on revient.
const PATIENCE: u32 = 80;
/// La bulle, sa photo, et sa taille vue de loin.
const SIZE: f32 = 64.0;
const PHOTO: f32 = 60.0;
const SMALL: f32 = 0.6;
/// De combien elle flotte au-dessus du toit ; plus haut quand les premiers pas y montrent déjà quelque chose.
const LIFT: f32 = 0.45;
const ABOVE: f32 = 1.15;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Lack {
    /// Personne n'y travaille.
    Hands,
    /// Les ouvriers attendent ceci.
    Goods(Good),
    /// Un marché sans caravane, ou des caravanes sans route.
    Caravan,
    Route(usize),
    /// Une maison du savoir où l'on n'étudie rien, alors que l'on aurait de quoi.
    Study(Lesson),
}

impl Lack {
    fn sign(self, team: usize) -> Sign {
        match self {
            Self::Hands => Sign::Photo(Shot::Folk(Kind::Settler), team),
            Self::Goods(good) => Sign::Good(good),
            Self::Caravan => Sign::Photo(Shot::Folk(Kind::Caravan), team),
            Self::Route(stall) => Sign::Stall(stall),
            Self::Study(lesson) => Sign::Photo(Shot::Lesson(lesson), team),
        }
    }

    fn words(self) -> (T, T) {
        match self {
            Self::Hands => (T::NoWorkers, T::NoWorkersHint),
            Self::Goods(_) => (T::Short, T::ShortHint),
            Self::Caravan => (T::NoCaravan, T::NoCaravanHint),
            Self::Route(_) => (T::RouteLess, T::RouteLessHint),
            Self::Study(_) => (T::StudyLess, T::StudyLessHint),
        }
    }

    fn remedy(self, id: u32) -> Do {
        if self == Self::Hands { Do::Staff(Some(id)) } else { Do::Show(id) }
    }
}

/// La matière qu'attendent les ouvriers, si aucun n'a de quoi travailler.
pub fn short(play: &Play, b: &Building, recipe: &Recipe) -> Option<Good> {
    let ready = |load: &sim::Stock| load.iter().zip(&recipe.takes).all(|(have, need)| have >= need);
    let crew = play.world.units.iter().filter(|u| u.task == Task::Work(b.id));
    if crew.into_iter().any(|u| ready(&u.load)) {
        return None;
    }
    let stock = &play.world.stock[usize::from(play.me)];
    Good::ALL.into_iter().find(|g| stock[*g as usize] < recipe.takes[*g as usize])
}

/// Ce qui manque à ce bâtiment. Rien pour celui qui se repose exprès : un champ l'hiver, une réserve pleine, un métier
/// qui n'a plus cours.
pub fn lack(play: &Play, b: &Building) -> Option<Lack> {
    let (world, me) = (&play.world, play.me);
    if b.owner != me || !b.open() || b.hp <= 0 {
        return None;
    }
    let useful = |r: &&Recipe| r.gives.0.current(world.age(me)) && !world.asleep(b) && !world.full(me, r.gives.0);
    if let Some(recipe) = b.recipe().filter(useful) {
        if world.staff(b.id) == 0 {
            return Some(Lack::Hands);
        }
        if let Some(good) = short(play, b, recipe) {
            return Some(Lack::Goods(good));
        }
    }
    match b.make {
        // Un port a son navire, qui n'attend personne.
        Make::Market if b.harbor.is_some() => None,
        Make::Market if world.caravans(b.id) + b.queue.len() == 0 => Some(Lack::Caravan),
        Make::Market if b.route.is_none() => trade::posts(play).next().map(|(_, post)| Lack::Route(trade::stall(post.ground))),
        Make::Lore if world.studious(b) => {
            mind::shelf(play, b.make).into_iter().find(|l| world.may_learn(me, *l).is_ok()).map(Lack::Study)
        }
        _ => None,
    }
}

/// Ce qui manque à chacun, et depuis quel pas.
#[derive(Resource, Default)]
pub struct Lacks(BTreeMap<u32, (Lack, u32)>);

/// La bulle de ce bâtiment.
#[derive(Component)]
pub struct Bubble(u32, Lack);

fn notice(session: Res<Session>, mut asks: MessageReader<Ask>, mut lacks: ResMut<Lacks>, mut last: Local<(u32, u32)>) {
    // On vient d'y envoyer quelqu'un : la bulle n'attend pas qu'il arrive pour s'en aller.
    for Ask(what) in asks.read() {
        if let Do::Staff(Some(id)) = what {
            lacks.0.remove(id);
        }
    }
    let Some(play) = session.play.as_ref().filter(|play| play.lives()) else {
        if !lacks.0.is_empty() {
            lacks.0.clear();
        }
        return;
    };
    let now = play.world.tick;
    if last.0 == session.games && now.abs_diff(last.1) < ROUND {
        return;
    }
    let old = if last.0 == session.games { std::mem::take(&mut lacks.0) } else { default() };
    *last = (session.games, now);
    let since = |id: u32, lack: Lack| old.get(&id).filter(|(was, _)| *was == lack).map_or(now, |(_, tick)| *tick);
    let all = play.world.buildings.iter().filter_map(|b| Some((b.id, lack(play, b)?)));
    lacks.0 = all.map(|(id, lack)| (id, (lack, since(id, lack)))).collect();
}

/// Les bulles suivent leur toit. Elles s'effacent quand on vise ou que l'on pose : rien ne doit gêner la souris.
#[allow(clippy::too_many_arguments)]
pub fn float(
    mut commands: Commands,
    (session, isle, lacks, picked, guide): (Res<Session>, Res<Isle>, Res<Lacks>, Res<Picked>, Res<Guide>),
    (look, studio, ui, eye): (Res<Look>, Res<Studio>, Res<UiScale>, Res<Eye>),
    lens: Query<(&Camera, &Transform), With<Lens>>,
    mut bubbles: Query<(Entity, &Bubble, &mut UiTransform, &mut Visibility)>,
    mut worn: Local<(usize, u32)>,
) {
    let habit = (look.age, studio.prints);
    let stale = std::mem::replace(&mut *worn, habit) != habit;
    let play = session.play.as_ref();
    let tick = play.map_or(0, |play| play.world.tick);
    let wanted = |id: u32| lacks.0.get(&id).filter(|(_, since)| tick - since >= PATIENCE).map(|(lack, _)| *lack);
    let mut shown = Vec::new();
    let free = picked.mode == Mode::None && picked.drag.is_none();
    for (e, &Bubble(id, lack), mut at, mut seen) in &mut bubbles {
        if stale || wanted(id) != Some(lack) {
            commands.entity(e).despawn();
            continue;
        }
        shown.push(id);
        let spot = play.zip(isle.relief.as_ref()).zip(lens.single().ok()).filter(|_| free).and_then(|((play, relief), lens)| {
            let b = play.world.building(id)?;
            let foot = place(&play.world.map, b.x, b.z);
            let lift = if guide.shows(foot) { ABOVE } else { LIFT };
            let top = vec3(foot.x, relief.ground(foot) + tall(b.make, b.ground, b.age) + lift, foot.y);
            let (camera, from) = lens;
            let spot = camera.world_to_viewport(&GlobalTransform::from(*from), top).ok()?;
            let size = camera.logical_viewport_size()?;
            Rect::from_corners(Vec2::ZERO, size).inflate(SIZE).contains(spot).then_some(spot / ui.0)
        });
        seen.set_if_neq(if spot.is_some() { Visibility::Inherited } else { Visibility::Hidden });
        if let Some(spot) = spot {
            let place = UiTransform {
                translation: Val2::px(spot.x, spot.y),
                scale: Vec2::splat(1.0.lerp(SMALL, eye.zoom())),
                ..default()
            };
            at.set_if_neq(place);
        }
    }
    let Some(play) = play else { return };
    for b in play.world.buildings.iter().filter(|b| !shown.contains(&b.id)) {
        if let Some(lack) = wanted(b.id) {
            bubble(&mut commands, (&look, &studio), b, lack);
        }
    }
}

/// Une photo dans une pastille cerclée, dont la pointe touche le toit.
fn bubble(commands: &mut Commands, (look, studio): (&Look, &Studio), b: &Building, lack: Lack) {
    let foot = Node { position_type: PositionType::Absolute, width: px(0), height: px(0), ..default() };
    let root = (Bubble(b.id, lack), foot, UiTransform::IDENTITY, Visibility::Hidden, GlobalZIndex(-1), Pickable::IGNORE);
    commands.spawn(root).with_children(|p| {
        let tone = look.calling(WARN);
        let tip = Node {
            position_type: PositionType::Absolute,
            left: px(-9),
            bottom: px(4),
            width: px(18),
            height: px(18),
            ..default()
        };
        p.spawn((tip, BackgroundColor(crate::palette::rgb(WARN)), UiTransform::from_rotation(Rot2::FRAC_PI_4), Pickable::IGNORE));
        let round = Node {
            position_type: PositionType::Absolute,
            left: px(-SIZE / 2.0),
            bottom: px(10),
            width: px(SIZE),
            height: px(SIZE),
            border: px(3).all(),
            border_radius: BorderRadius::MAX,
            justify_content: JustifyContent::Center,
            align_items: AlignItems::Center,
            ..default()
        };
        let (title, text) = lack.words();
        let makes = matches!(lack, Lack::Goods(_)).then(|| b.recipe()).flatten();
        let hint = Hint { makes, ..Hint::new(title, text) };
        p.spawn((look.button(Node::default(), tone, lack.remedy(b.id)), hint)).insert(round).with_children(|p| {
            draw(p, studio, lack.sign(usize::from(b.owner)), PHOTO);
        });
    });
}

pub struct LackPlugin;

impl Plugin for LackPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Lacks>()
            .add_systems(Update, notice.after(Hand))
            // La caméra ne bougera plus d'ici l'image.
            .add_systems(PostUpdate, float.before(UiSystems::Prepare));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sim::works::GOODS;
    use sim::{GameMap, MapSize, Setup};

    fn play() -> Play {
        Play::new(GameMap::generate(&Setup::new("PRAIRIE", MapSize::Small, 2)).into(), 0, false)
    }

    /// Un bâtiment fini de cette sorte, posé là sans rien demander.
    fn put(play: &mut Play, make: Make) -> u32 {
        let hearth = play.world.buildings.iter().find(|b| b.owner == play.me).unwrap().clone();
        let id = 9000 + play.world.buildings.len() as u32;
        play.world.buildings.push(Building { id, make, built: u32::MAX / 2, hp: 100, ..hearth });
        id
    }

    fn told(play: &Play, id: u32) -> Option<Lack> {
        lack(play, play.world.building(id).unwrap())
    }

    #[test]
    fn a_workshop_asks_for_hands_then_for_goods() {
        let mut play = play();
        let shop = put(&mut play, Make::Workshop);
        play.world.stock[0] = [500; GOODS];
        play.world.stock[0][Good::Tools as usize] = 0;
        assert_eq!(told(&play, shop), Some(Lack::Hands));
        let settler = play.world.units.iter_mut().find(|u| u.owner == 0 && u.kind == Kind::Settler).unwrap();
        settler.task = Task::Work(shop);
        assert_eq!(told(&play, shop), None);
        let recipe = play.world.building(shop).unwrap().recipe().unwrap();
        let need = Good::ALL.into_iter().find(|g| recipe.takes[*g as usize] > 0).unwrap();
        play.world.stock[0][need as usize] = 0;
        assert_eq!(told(&play, shop), Some(Lack::Goods(need)));
        // Celui qui a déjà de quoi en main travaille.
        play.world.units.iter_mut().find(|u| u.task == Task::Work(shop)).unwrap().load = recipe.takes;
        assert_eq!(told(&play, shop), None);
        // Et l'on ne réclame rien quand la réserve est pleine.
        play.world.units.iter_mut().for_each(|u| u.task = Task::Idle);
        play.world.stock[0][Good::Tools as usize] = play.world.enough[0][Good::Tools as usize];
        assert_eq!(told(&play, shop), None);
    }

    #[test]
    fn a_market_asks_for_a_caravan_and_a_lore_house_for_a_subject() {
        let mut play = play();
        let (market, lore, hut) = (put(&mut play, Make::Market), put(&mut play, Make::Lore), put(&mut play, Make::Hut));
        assert_eq!((told(&play, market), told(&play, lore)), (Some(Lack::Caravan), Some(Lack::Hands)));
        assert_eq!(told(&play, hut), None);
        play.world.units.iter_mut().find(|u| u.owner == 0 && u.kind == Kind::Settler).unwrap().task = Task::Work(lore);
        play.world.stock[0] = play.world.building(lore).unwrap().recipe().unwrap().takes;
        assert_eq!(told(&play, lore), None, "rien à dire à qui n'a pas de quoi");
        play.world.stock[0] = [500; GOODS];
        assert!(matches!(told(&play, lore), Some(Lack::Study(_))));
    }
}
