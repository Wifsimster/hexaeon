//! Le bilan : ce que chacun a fait, et comment la partie a tourné.

use bevy::asset::RenderAssetUsages;
use bevy::color::Luminance;
use bevy::picking::hover::Hovered;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};
use bevy::ui::RelativeCursorPosition;
use bevy::ui_widgets::Activate;
use sim::{Mark, TICK_MS, Tale};

use crate::game::{Play, Session};
use crate::hud::Hint;
use crate::look::studio::{Order, Shot, Studio, Token};
use crate::mind;
use crate::palette::{TEAMS, rgb};
use crate::renown;
use crate::text::{Lang, T, clock};
use crate::ui::*;

/// Ce que montre la courbe.
#[derive(Component, Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Tab {
    #[default]
    People,
    Soldiers,
    Gathered,
}

impl Tab {
    const ALL: [(Self, T); 3] = [(Self::People, T::People), (Self::Soldiers, T::Soldiers), (Self::Gathered, T::Gathered)];

    fn of(self, mark: &Mark) -> f32 {
        let n = match self {
            Self::People => mark.people,
            Self::Soldiers => mark.soldiers,
            Self::Gathered => mark.gathered,
        };
        n as f32
    }
}

/// La courbe à l'écran : ses points, en secondes, un trait par joueur.
#[derive(Resource, Default)]
pub struct Curve {
    pub tab: Tab,
    end: f32,
    lines: Vec<Vec<Vec2>>,
}

#[derive(Component)]
struct Plot;

/// Le trait sous la souris, l'instant qu'il montre, et ce que chacun avait alors.
#[derive(Component)]
struct Needle;
#[derive(Component)]
struct When;
#[derive(Component)]
struct Reading(usize);

/// La taille de la courbe à l'écran, et combien de points l'image met dans un pixel.
const PLOT: Vec2 = vec2(796.0, 170.0);
const FINE: f32 = 2.0;
/// La demi-épaisseur d'un trait, dans l'image.
const HALF: f32 = 1.25 * FINE;
const CELL: f32 = 85.0;
/// Combien de légendes on y nomme au plus, par joueur.
const HEROES: usize = 6;
/// L'aplat sous sa propre courbe.
const WASH: f32 = 0.035;

fn seconds(tick: u32) -> f32 {
    tick as f32 * TICK_MS as f32 / 1000.0
}

/// Un pas rond, pour qu'une échelle ait au plus tant de traits.
fn pace(top: f32, most: f32, rounds: &[f32]) -> f32 {
    rounds.iter().copied().find(|s| top / s <= most).unwrap_or(top)
}

/// Une couleur de joueur assez claire pour se lire en trait fin sur le panneau.
fn bright(color: u32) -> Color {
    let (mut color, floor) = (rgb(color), rgb(0x3a2a20).luminance());
    while (color.luminance() + 0.05) / (floor + 0.05) < 3.0 {
        color = color.mix(&Color::WHITE, 0.1);
    }
    color
}

/// Les traits, sur une image transparente. Le dernier passe devant, et colore ce qu'il a dessous.
fn paint(lines: &[(Vec<Vec2>, Color)], (end, top): (f32, f32)) -> Image {
    let (w, h) = ((PLOT.x * FINE) as usize, (PLOT.y * FINE) as usize);
    let at = |p: &Vec2| {
        let y = h as f32 - HALF - p.y / top * (h as f32 - 2.0 * HALF);
        vec2(p.x / end * w as f32, y)
    };
    let mut all = vec![Vec4::ZERO; w * h];
    let blend = |under: &mut Vec4, color: Vec3, a: f32| {
        let whole = a + under.w * (1.0 - a);
        if whole > 0.0 {
            *under = ((color * a + under.xyz() * under.w * (1.0 - a)) / whole).extend(whole);
        }
    };
    for (k, (line, color)) in lines.iter().enumerate() {
        let mut ink = vec![0.0f32; w * h];
        for pair in line.windows(2) {
            let (a, b) = (at(&pair[0]), at(&pair[1]));
            let (low, high) = (a.min(b) - HALF - 1.0, a.max(b) + HALF + 1.0);
            for y in low.y.max(0.0) as usize..(high.y.max(0.0) as usize).min(h) {
                for x in low.x.max(0.0) as usize..(high.x.max(0.0) as usize).min(w) {
                    let p = vec2(x as f32, y as f32) + 0.5;
                    let t = ((p - a).dot(b - a) / (b - a).length_squared().max(1e-6)).clamp(0.0, 1.0);
                    let cover = (HALF - p.distance(a.lerp(b, t)) + 0.5).clamp(0.0, 1.0);
                    let old = &mut ink[y * w + x];
                    *old = old.max(cover);
                }
            }
            if k + 1 == lines.len() {
                for x in a.x as usize..(b.x as usize).min(w) {
                    let y = a.lerp(b, (x as f32 - a.x) / (b.x - a.x).max(1e-6)).y as usize;
                    (y.min(h)..h).for_each(|y| ink[y * w + x] = ink[y * w + x].max(WASH));
                }
            }
        }
        let c = color.to_srgba();
        for (under, a) in all.iter_mut().zip(&ink).filter(|(_, a)| **a > 0.0) {
            blend(under, vec3(c.red, c.green, c.blue), *a);
        }
    }
    let data = all.iter().flat_map(|c| (*c * 255.0).to_array().map(|v| v.round() as u8)).collect();
    let size = Extent3d { width: w as u32, height: h as u32, depth_or_array_layers: 1 };
    Image::new(size, TextureDimension::D2, data, TextureFormat::Rgba8UnormSrgb, RenderAssetUsages::RENDER_WORLD)
}

/// Ce que valait la courbe à cet instant.
fn value(line: &[Vec2], at: f32) -> f32 {
    let k = line.partition_point(|p| p.x <= at);
    match (k.checked_sub(1).map(|k| line[k]), line.get(k)) {
        (Some(a), Some(b)) => a.lerp(*b, (at - a.x) / (b.x - a.x).max(1e-6)).y,
        (Some(only), None) | (None, Some(&only)) => only.y,
        (None, None) => 0.0,
    }
}

/// Un nombre, par groupes de trois.
fn grouped(n: i32) -> String {
    if n < 1000 { n.to_string() } else { format!("{}\u{a0}{:03}", grouped(n / 1000), n % 1000) }
}

pub struct Show<'a> {
    pub look: &'a Look,
    pub studio: &'a Studio,
    pub lang: Lang,
    pub session: &'a Session,
    pub play: &'a Play,
}

impl Show<'_> {
    fn name(&self, k: usize) -> String {
        let me = k == usize::from(self.play.me) && !self.play.online();
        if me { self.lang.get(T::You).into() } else { self.session.name(k as u8, self.lang) }
    }

    /// Un joueur par ligne. Le meilleur de chaque colonne ressort.
    pub fn table(&self, p: &mut ChildSpawnerCommands) {
        let (look, lang, world) = (self.look, self.lang, &self.play.world);
        let columns: [(T, fn(&Tale) -> i32, bool); 7] = [
            (T::Gathered, |t| t.gathered, true),
            (T::Traded, |t| t.traded, true),
            (T::Settlers, |t| t.settlers, true),
            (T::Soldiers, |t| t.soldiers, true),
            (T::Losses, |t| t.lost, false),
            (T::Buildings, |t| t.built, true),
            (T::Ruins, |t| t.ruined, false),
        ];
        let cell = Node { width: px(CELL), justify_content: JustifyContent::FlexEnd, flex_shrink: 0.0, ..row(0.0) };
        let line = |gap: f32| Node { padding: UiRect::axes(px(14), px(gap)), ..row(0.0) };
        p.spawn((column(3.0), Pickable::IGNORE)).with_children(|p| {
            p.spawn((line(0.0), Pickable::IGNORE)).with_children(|p| {
                p.spawn((Node { flex_grow: 1.0, flex_basis: px(0), ..default() }, Pickable::IGNORE));
                for (title, ..) in columns {
                    p.spawn((cell.clone(), Pickable::IGNORE)).with_children(|p| {
                        p.spawn(look.text(lang.get(title), 14.0, SOFT));
                    });
                }
            });
            // Ceux d'un même camp se suivent, sous le même drapeau.
            let mut all: Vec<(usize, &Tale)> = world.tales.iter().enumerate().collect();
            all.sort_by_key(|(k, _)| (world.lead(*k as u8), *k));
            for (k, tale) in all {
                let node = Node { border_radius: look.theme().corners(0.5), ..line(7.0) };
                let face = Color::WHITE.with_alpha(if k == usize::from(self.play.me) { 0.09 } else { 0.03 });
                p.spawn((node, BackgroundColor(face), Pickable::IGNORE)).with_children(|p| {
                    let who = Node { align_items: AlignItems::FlexStart, ..column(2.0) };
                    let who = Node { flex_grow: 1.0, flex_basis: px(0), min_width: px(0), ..who };
                    p.spawn((who, Pickable::IGNORE)).with_children(|p| {
                        p.spawn((row(10.0), Pickable::IGNORE)).with_children(|p| {
                            p.spawn(dot(TEAMS[k], 14.0));
                            p.spawn(look.strong(&self.name(k), 18.0, INK));
                            if world.allies(k as u8).next().is_some() {
                                let flag = Shot::Order(Order::Rally);
                                p.spawn(self.studio.photo(flag, usize::from(world.lead(k as u8)), 26.0, 1.0));
                            }
                            if world.won(k as u8) == Some(true) {
                                p.spawn(self.studio.token(Token::Crown, 34.0));
                            } else if let Some(fell) = tale.fell {
                                p.spawn(look.text(&lang.with(T::FellAt, clock(seconds(fell) as u32)), 14.0, SOFT));
                            }
                        });
                        // Ce que son peuple est devenu, et ceux dont il se souvient : les derniers, sur deux lignes s'il le faut.
                        let kept =
                            Node { width: percent(100), padding: UiRect::left(px(20)), flex_wrap: FlexWrap::Wrap, ..row(4.0) };
                        p.spawn((kept, Pickable::IGNORE)).with_children(|p| {
                            for creed in &world.mind(k as u8).creeds {
                                let hint = Hint {
                                    gives: mind::gives(self.play, &creed.gifts()),
                                    ..Hint::new(mind::creed(*creed), T::CreedOnce)
                                };
                                p.spawn((Node::default(), Hovered::default(), hint)).with_children(|p| {
                                    p.spawn(self.studio.photo(Shot::Creed(*creed), 0, 32.0, 1.0));
                                });
                            }
                            let known: Vec<_> = world.legends.iter().filter(|l| usize::from(l.owner) == k).collect();
                            for l in &known[known.len().saturating_sub(HEROES)..] {
                                p.spawn((row(2.0), Pickable::IGNORE)).with_children(|p| {
                                    p.spawn(self.studio.photo(renown::shot(l), k, 32.0, 1.0));
                                    p.spawn(look.text(renown::name(l.name), 14.0, SOFT));
                                });
                            }
                        });
                    });
                    for (_, of, more) in columns {
                        let n = of(tale);
                        let best = more && n > 0 && world.tales.iter().all(|t| of(t) <= n);
                        p.spawn((cell.clone(), Pickable::IGNORE)).with_children(|p| {
                            p.spawn(look.strong(&grouped(n), 18.0, if best { INK } else { SOFT }));
                        });
                    }
                });
            }
        });
    }

    /// Un trait par joueur, du début à la fin. La souris y lit un instant.
    pub fn curve(&self, p: &mut ChildSpawnerCommands, curve: &mut Curve, images: &mut Assets<Image>) {
        let (look, lang, tales, tab) = (self.look, self.lang, &self.play.world.tales, curve.tab);
        let points = |t: &Tale| t.marks.iter().map(|m| vec2(seconds(m.tick), tab.of(m))).collect::<Vec<_>>();
        curve.lines = tales.iter().map(points).collect();
        curve.end = curve.lines.iter().flatten().map(|p| p.x).fold(1.0, f32::max);
        let most = curve.lines.iter().flatten().map(|p| p.y).fold(1.0, f32::max);
        let rounds: Vec<f32> = (0..6).flat_map(|k| [1.0, 2.0, 5.0].map(|n| n * 10f32.powi(k))).collect();
        let step = pace(most, 3.0, &rounds);
        let top = (most / step).ceil() * step;
        // Le sien par-dessus les autres.
        let mut order: Vec<usize> = (0..tales.len()).collect();
        order.sort_by_key(|k| *k == usize::from(self.play.me));
        let lines: Vec<_> = order.iter().map(|k| (curve.lines[*k].clone(), bright(TEAMS[*k]))).collect();
        let image = images.add(paint(&lines, (curve.end, top)));

        p.spawn((row(6.0), Pickable::IGNORE)).with_children(|p| {
            for (tab, name) in Tab::ALL {
                let node = Node { height: px(36), padding: UiRect::axes(px(16), px(0)), ..default() };
                p.spawn(look.button(node, look.choice(tab == curve.tab), tab)).with_children(|p| {
                    p.spawn(look.strong(lang.get(name), 16.0, INK));
                });
            }
            p.spawn((Node { flex_grow: 1.0, ..default() }, Pickable::IGNORE));
            p.spawn((When, look.text("", 16.0, SOFT)));
            for k in 0..tales.len() {
                p.spawn((Node { margin: UiRect::left(px(12)), ..row(7.0) }, Pickable::IGNORE)).with_children(|p| {
                    p.spawn(dot(TEAMS[k], 11.0));
                    p.spawn((Reading(k), look.strong("", 17.0, INK)));
                });
            }
        });
        let free = || Node { position_type: PositionType::Absolute, ..default() };
        let frame =
            Node { width: px(PLOT.x), height: px(PLOT.y), margin: UiRect::new(px(48), px(0), px(6), px(22)), ..default() };
        p.spawn((Plot, frame, RelativeCursorPosition::default())).with_children(|p| {
            let mut v = 0.0;
            while v <= top {
                let up = percent(v / top * 100.0);
                let hair = Node { bottom: up, width: percent(100), height: px(1), ..free() };
                p.spawn((hair, BackgroundColor(Color::WHITE.with_alpha(0.1)), Pickable::IGNORE));
                let place = Node { bottom: up, right: percent(100), margin: UiRect::new(auto(), px(9), px(0), px(-9)), ..free() };
                p.spawn((place, Pickable::IGNORE)).with_children(|p| {
                    p.spawn(look.text(&grouped(v as i32), 13.0, SOFT));
                });
                v += step;
            }
            let every = pace(curve.end, 7.0, &[20.0, 60.0, 120.0, 300.0, 600.0, 900.0, 1800.0, 3600.0]);
            for k in 0..=(curve.end / every) as u32 {
                let t = k as f32 * every;
                let node = Node {
                    left: percent(t / curve.end * 100.0),
                    top: percent(100),
                    width: px(60),
                    margin: UiRect::new(px(-30), px(0), px(5), px(0)),
                    justify_content: JustifyContent::Center,
                    ..free()
                };
                p.spawn((node, Pickable::IGNORE)).with_children(|p| {
                    p.spawn(look.text(&clock(t as u32), 13.0, SOFT));
                });
            }
            p.spawn((ImageNode::new(image), Node { width: percent(100), height: percent(100), ..free() }, Pickable::IGNORE));
            let line = Node { width: px(1), height: percent(100), ..free() };
            p.spawn((Needle, line, BackgroundColor(Color::WHITE.with_alpha(0.5)), Visibility::Hidden, Pickable::IGNORE));
        });
    }
}

fn pick(on: On<Activate>, tabs: Query<&Tab>, mut curve: ResMut<Curve>) {
    if let Ok(tab) = tabs.get(on.entity) {
        curve.tab = *tab;
    }
}

fn read(
    curve: Res<Curve>,
    plot: Query<&RelativeCursorPosition, With<Plot>>,
    mut needle: Query<(&mut Node, &mut Visibility), With<Needle>>,
    mut when: Query<&mut Text, (With<When>, Without<Reading>)>,
    mut readings: Query<(&Reading, &mut Text)>,
) {
    let Ok(cursor) = plot.single() else { return };
    let part = cursor.normalized.filter(|_| cursor.cursor_over()).map(|at| (at.x + 0.5).clamp(0.0, 1.0));
    let at = part.unwrap_or(1.0) * curve.end;
    for (mut node, mut seen) in &mut needle {
        node.left = percent(part.unwrap_or(0.0) * 100.0);
        seen.set_if_neq(if part.is_some() { Visibility::Inherited } else { Visibility::Hidden });
    }
    let write = |text: &mut Text, new: String| {
        if text.0 != new {
            text.0 = new;
        }
    };
    when.iter_mut().for_each(|mut text| write(&mut text, clock(at as u32)));
    for (Reading(k), mut text) in &mut readings {
        write(&mut text, grouped(curve.lines.get(*k).map_or(0.0, |line| value(line, at)).round() as i32));
    }
}

pub struct TalePlugin;

impl Plugin for TalePlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Curve>().add_observer(pick).add_systems(Update, read);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn numbers_and_scales_are_round() {
        assert_eq!([7, 1000, 12_045, 1_000_009].map(grouped), ["7", "1\u{a0}000", "12\u{a0}045", "1\u{a0}000\u{a0}009"]);
        assert_eq!([pace(38.0, 3.0, &[1.0, 5.0, 20.0]), pace(900.0, 3.0, &[1.0, 5.0])], [20.0, 900.0]);
    }

    #[test]
    fn the_curve_is_read_between_two_marks() {
        let line = [vec2(0.0, 8.0), vec2(20.0, 12.0), vec2(40.0, 0.0)];
        assert_eq!([-5.0, 0.0, 10.0, 30.0, 99.0].map(|t| value(&line, t)), [8.0, 8.0, 10.0, 6.0, 0.0]);
        assert_eq!(value(&[], 3.0), 0.0);
    }
}
