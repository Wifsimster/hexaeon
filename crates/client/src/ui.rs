//! Les briques de l'interface, dans l'habit de l'époque.
//! Tout est dessiné pour 1920 × 1080, puis mis à l'échelle de la fenêtre.

use bevy::clipboard::Clipboard;
use bevy::input::ButtonState;
use bevy::input::keyboard::{Key, KeyboardInput};
use bevy::picking::hover::Hovered;
use bevy::prelude::*;
use bevy::text::{FontWeight, FontWidth};
use bevy::ui::{Pressed, UiGlobalTransform, UiSystems};
use bevy::ui_widgets::{
    Activate, Button, ControlOrientation, ScrollArea, ScrollIntoView, Scrollbar, ScrollbarThumb, Slider, SliderRange, SliderStep,
    SliderValue, ValueChange,
};
use bevy::window::PrimaryWindow;

use crate::icons::{Icon, Icons};
use crate::palette::rgb;
use crate::settings::{Settings, option};
use crate::theme::{THEMES, Theme};

pub const INK: u32 = 0xf1f6fa;
pub const SOFT: u32 = 0xa3b3c1;
pub const NIGHT: u32 = 0x0a1018;
pub const BAD: u32 = 0xff6b6b;
pub const GOOD: u32 = 0x5fe0a0;

#[derive(Resource)]
pub struct Look {
    font: Handle<Font>,
    icons: Icons,
    /// L'époque dont l'interface porte l'habit, de 0 à 5 : celle de son foyer.
    pub age: usize,
    /// `--age 1` à `--age 6` : pour voir l'habit d'une époque sans y être.
    asked: Option<usize>,
}

impl FromWorld for Look {
    fn from_world(world: &mut World) -> Self {
        let font = world.resource::<AssetServer>().load("fonts/Saira.ttf");
        let asked = option("--age").and_then(|a| a.parse::<usize>().ok()).map(|a| a.clamp(1, THEMES.len()) - 1);
        Self { font, icons: Icons::new(&mut world.resource_mut::<Assets<Image>>()), age: asked.unwrap_or(0), asked }
    }
}

impl Look {
    /// Prend l'habit de cette époque, sauf si l'on a demandé à en voir une autre.
    pub fn wear(&mut self, age: usize) {
        self.age = self.asked.unwrap_or(age);
    }

    fn write(&self, text: &str, size: f32, (weight, width): (u16, f32), color: u32) -> impl Bundle + use<> {
        (
            // Une espace insécable avant la ponctuation : elle ne passe jamais seule à la ligne.
            Text::new(text.replace(" :", "\u{a0}:").replace(" %", "\u{a0}%")),
            TextFont {
                font: self.font.clone().into(),
                font_size: FontSize::Px(size),
                weight: FontWeight(weight),
                width: FontWidth(width),
                ..default()
            },
            TextColor(rgb(color)),
            TextLayout::new(Justify::Left, LineBreak::WordBoundary),
            Pickable::IGNORE,
        )
    }
    pub fn theme(&self) -> &'static Theme {
        &THEMES[self.age]
    }
    pub fn accent(&self) -> u32 {
        self.theme().accent
    }
    /// Un panneau dans la matière de l'époque.
    pub fn panel(&self, node: Node) -> impl Bundle + use<> {
        (self.theme().panel(node), Solid)
    }
    /// Une lueur derrière une photo, pour qu'elle se détache.
    pub fn halo(&self) -> BackgroundGradient {
        let glow = |a: f32| rgb(self.accent()).mix(&Color::WHITE, 0.5).with_alpha(a);
        let stops = [(0.32, 0), (0.24, 35), (0.07, 75), (0.0, 100)].map(|(a, at)| ColorStop::new(glow(a), percent(at))).to_vec();
        RadialGradient::new(UiPosition::CENTER, RadialGradientShape::ClosestSide, stops).into()
    }
    /// Le choix principal de l'écran.
    pub fn main(&self) -> Tone {
        let accent = rgb(self.accent());
        Tone::new(accent, accent.mix(&Color::WHITE, 0.2), accent, Color::WHITE.with_alpha(0.7))
    }
    pub fn quiet(&self) -> Tone {
        let t = self.theme();
        Tone::new(rgb(t.button).with_alpha(0.92), rgb(t.button_lit), t.edge().with_alpha(0.55), t.edge())
    }
    /// Un choix parmi d'autres, retenu ou non.
    pub fn choice(&self, on: bool) -> Tone {
        let (chosen, accent) = (rgb(self.theme().chosen), rgb(self.accent()));
        if on { Tone::new(chosen, chosen.mix(&accent, 0.2), accent, accent) } else { self.quiet() }
    }
    /// Ce qui réclame que l'on s'en occupe : clair, pour se voir de loin sur l'herbe comme sur la neige.
    pub fn calling(&self, color: u32) -> Tone {
        let (edge, pale) = (rgb(color), |k: f32| rgb(color).mix(&Color::WHITE, k));
        Tone::new(pale(0.62), pale(0.85), edge, edge)
    }
    pub fn button<A: Component>(&self, node: Node, tone: Tone, act: A) -> impl Bundle + use<A> {
        (
            Button,
            Hovered::default(),
            act,
            tone,
            Solid,
            Node {
                justify_content: match node.justify_content {
                    JustifyContent::DEFAULT => JustifyContent::Center,
                    other => other,
                },
                align_items: AlignItems::Center,
                border: px(1).all(),
                border_radius: self.theme().corners(0.6),
                ..node
            },
            BackgroundColor(tone.rest),
            BorderColor::all(tone.edge),
            UiTransform::IDENTITY,
            RING,
        )
    }
    /// Un champ où l'on écrit : le brouillon et son trait, sinon la valeur, sinon un exemple.
    pub fn field<A: Component>(&self, p: &mut ChildSpawnerCommands, act: A, draft: Option<&str>, value: &str, empty: &str) {
        const SHOWN: usize = 34;
        let node = Node {
            height: px(50),
            flex_grow: 1.0,
            flex_basis: px(0),
            justify_content: JustifyContent::FlexStart,
            padding: UiRect::axes(px(16), px(0)),
            overflow: Overflow::clip(),
            ..default()
        };
        // Un texte trop long se voit par la fin quand on l'écrit, par le début quand on le relit.
        let text = draft.unwrap_or(value);
        let over = text.chars().count().saturating_sub(SHOWN);
        let shown = match draft {
            _ if over == 0 => text.into(),
            Some(_) => format!("…{}", text.chars().skip(over).collect::<String>()),
            None => format!("{}…", text.chars().take(SHOWN).collect::<String>()),
        };
        p.spawn(self.button(node, self.choice(draft.is_some()), act)).with_children(|p| {
            let line = TextLayout::new(Justify::Left, LineBreak::NoWrap);
            if text.is_empty() && draft.is_none() {
                p.spawn(self.text(empty, 20.0, SOFT)).insert(line);
            } else {
                p.spawn(self.strong(&shown, 20.0, INK)).insert(line);
            }
            if draft.is_some() {
                let bar = Node { width: px(2), height: px(24), margin: UiRect::left(px(3)), flex_shrink: 0.0, ..default() };
                p.spawn((Caret, bar, BackgroundColor(rgb(self.accent()))));
            }
        });
    }
    /// Un interrupteur : ce qui glisse dedans est son seul enfant.
    pub fn switch<A: Component>(&self, p: &mut ChildSpawnerCommands, on: bool, act: A) {
        let node = Node { width: px(66), height: px(36), flex_shrink: 0.0, ..default() };
        p.spawn(self.button(node, self.choice(on), act)).with_children(|p| self.slide(p, on));
    }
    fn slide(&self, p: &mut ChildSpawnerCommands, on: bool) {
        let (left, face) = self.knob(on);
        let node = Node {
            position_type: PositionType::Absolute,
            left,
            width: px(28),
            height: px(28),
            border_radius: self.theme().corners(0.45),
            ..default()
        };
        p.spawn((node, BackgroundColor(face), Pickable::IGNORE));
    }
    /// Le même, qui ne fait que montrer : c'est ce qui le porte que l'on presse.
    pub fn lever(&self, p: &mut ChildSpawnerCommands, on: bool) {
        let tone = self.choice(on);
        let node = Node {
            width: px(66),
            height: px(36),
            flex_shrink: 0.0,
            align_items: AlignItems::Center,
            border: px(1).all(),
            border_radius: self.theme().corners(0.6),
            ..default()
        };
        p.spawn((node, BackgroundColor(tone.rest), BorderColor::all(tone.edge), Pickable::IGNORE))
            .with_children(|p| self.slide(p, on));
    }
    /// Où est ce qui glisse dans un interrupteur, et sa couleur.
    pub fn knob(&self, on: bool) -> (Val, Color) {
        if on { (px(33), rgb(self.accent())) } else { (px(3), rgb(SOFT)) }
    }
    /// Un choix parmi d'autres sur la même ligne : ils se partagent la place.
    pub fn segment<A: Component>(&self, p: &mut ChildSpawnerCommands, text: &str, on: bool, act: A) -> Entity {
        let node = Node { height: px(42), flex_grow: 1.0, flex_basis: px(0), padding: UiRect::axes(px(8), px(0)), ..default() };
        let mut button = p.spawn(self.button(node, self.choice(on), act));
        button.with_children(|p| {
            p.spawn(self.strong(text, 17.0, INK)).insert(TextLayout::new(Justify::Center, LineBreak::NoWrap));
        });
        button.id()
    }
    /// Une colonne qui défile quand elle déborde, avec sa barre. `at` : où elle en était.
    pub fn scroll(
        &self,
        p: &mut ChildSpawnerCommands,
        (gap, at): (f32, f32),
        tag: impl Bundle,
        fill: impl FnOnce(&mut ChildSpawnerCommands),
    ) {
        let bar = rgb(self.accent()).with_alpha(0.55);
        p.spawn(Node { min_height: px(0), flex_shrink: 1.0, ..default() }).with_children(|p| {
            let node = Node {
                overflow: Overflow::scroll_y(),
                flex_grow: 1.0,
                min_width: px(0),
                // Le trait autour du choix visé dépasse un peu.
                padding: px(6).all(),
                margin: UiRect::axes(px(-6), px(0)),
                ..column(gap)
            };
            let area = p.spawn((tag, ScrollArea, ScrollPosition(vec2(0.0, at)), node)).with_children(fill).id();
            // Dans la marge : que la barre soit là ou non, rien ne bouge.
            let node = Node {
                position_type: PositionType::Absolute,
                width: px(7),
                right: px(-19),
                top: px(6),
                bottom: px(6),
                ..default()
            };
            p.spawn((Scrollbar::new(area, ControlOrientation::Vertical, 40.0), node, Visibility::Hidden)).with_children(|p| {
                let border_radius = BorderRadius::all(px(4));
                p.spawn((ScrollbarThumb { border_radius, ..default() }, BackgroundColor(bar)));
            });
        });
    }
    pub fn title(&self, text: &str, size: f32) -> impl Bundle + use<> {
        self.write(text, size, (self.theme().weight, self.theme().width), INK)
    }
    pub fn strong(&self, text: &str, size: f32, color: u32) -> impl Bundle + use<> {
        self.write(text, size, (600, 1.0), color)
    }
    pub fn text(&self, text: &str, size: f32, color: u32) -> impl Bundle + use<> {
        self.write(text, size, (450, 1.0), color)
    }
    pub fn icon(&self, icon: Icon, size: f32, color: u32) -> impl Bundle + use<> {
        (
            ImageNode { image: self.icons.get(icon), color: rgb(color), ..default() },
            Node { width: px(size), height: px(size), flex_shrink: 0.0, ..default() },
            Pickable::IGNORE,
        )
    }
}

/// La souris qui est dessus ne touche pas au monde derrière.
#[derive(Component)]
pub struct Solid;

/// Vrai quand la souris est sur l'interface.
#[derive(Resource, Default)]
pub struct OverUi(pub bool);

/// Les couleurs d'un bouton, au repos puis visé.
#[derive(Component, Clone, Copy)]
pub struct Tone {
    rest: Color,
    lit: Color,
    edge: Color,
    edge_lit: Color,
    age: f32,
    /// Ses couleurs viennent de changer.
    fresh: bool,
}

impl Tone {
    fn new(rest: Color, lit: Color, edge: Color, edge_lit: Color) -> Self {
        Self { rest, lit, edge, edge_lit, age: 0.0, fresh: true }
    }

    /// Ce que l'on ne peut pas presser ne s'éclaire pas.
    pub fn still(self) -> Self {
        Self { lit: self.rest, edge_lit: self.edge, ..self }
    }

    /// Prend d'autres couleurs, sans perdre le survol en cours.
    pub fn turn(&mut self, to: Self) {
        *self = Self { age: self.age, ..to };
    }
}

/// Le trait autour du choix visé au clavier : là d'avance, invisible.
pub const RING: Outline = Outline::new(Val::Px(2.0), Val::Px(3.0), Color::NONE);

/// Un écran dont les choix se prennent au clavier : flèches ou Tab pour aller de l'un à l'autre, Entrée pour choisir.
/// Quand il y en a plusieurs, le plus haut prend tout.
#[derive(Component, Clone, Copy)]
pub struct Modal(pub usize);

/// Le choix visé d'abord, quand on prend le clavier.
#[derive(Component)]
pub struct Lead;

/// Le trait qui clignote dans un champ. Tant qu'il est là, les flèches et Entrée sont au champ.
#[derive(Component)]
pub struct Caret;

/// Arrive en glissant de là, en pixels.
#[derive(Component)]
pub struct Rise(pub Vec2, f32);

impl Rise {
    pub fn from(x: f32, y: f32) -> Self {
        Self(vec2(x, y), 0.0)
    }
}

/// Le choix visé au clavier.
#[derive(Resource, Default)]
pub struct Focus {
    on: Option<Entity>,
    /// Où il était dans chaque étage : un écran refait retrouve ainsi le sien.
    at: [Option<Vec2>; 4],
    /// On joue du clavier, pas de la souris.
    pub shown: bool,
}

impl Focus {
    /// Une autre page s'ouvre à cet étage : on repart de son premier choix.
    pub fn forget(&mut self, floor: usize) {
        (self.on, self.at[floor]) = (None, None);
    }
}

/// Ce que cette touche change au texte que l'on écrit ; rien si elle n'écrit pas.
pub fn write(draft: &str, key: &Key, ctrl: bool, clipboard: &mut Clipboard) -> Option<String> {
    let mut draft = draft.to_owned();
    match key {
        Key::Backspace => {
            draft.pop();
        }
        Key::Character(c) if ctrl => {
            if c.eq_ignore_ascii_case("v")
                && let Some(Ok(text)) = clipboard.fetch_text().poll_result()
            {
                draft.push_str(text.trim());
            }
        }
        Key::Character(c) => draft.push_str(c),
        Key::Space => draft.push(' '),
        _ => return None,
    }
    Some(draft)
}

pub fn column(gap: f32) -> Node {
    Node { flex_direction: FlexDirection::Column, row_gap: px(gap), ..default() }
}

pub fn row(gap: f32) -> Node {
    Node { align_items: AlignItems::Center, column_gap: px(gap), ..default() }
}

/// Une touche de clavier.
pub fn key(p: &mut ChildSpawnerCommands, look: &Look, text: &str) {
    cap(p, look, text, 14.0, (SOFT, Color::WHITE.with_alpha(0.1)));
}

/// La même, à la taille de ce qui est écrit dessus, avec son encre et son fond.
pub fn cap(p: &mut ChildSpawnerCommands, look: &Look, text: &str, size: f32, (ink, back): (u32, Color)) {
    let node = Node {
        padding: UiRect::axes(px(size / 2.0), px(1)),
        border: px(1).all(),
        border_radius: BorderRadius::all(px(size * 0.42)),
        ..default()
    };
    p.spawn((node, BackgroundColor(back), BorderColor::all(Color::WHITE.with_alpha(0.2)), Pickable::IGNORE)).with_children(|p| {
        p.spawn(look.strong(text, size, ink));
    });
}

/// Une pastille à la couleur d'un joueur.
pub fn dot(color: u32, size: f32) -> impl Bundle {
    (
        Node { width: px(size), height: px(size), border_radius: BorderRadius::MAX, flex_shrink: 0.0, ..default() },
        BackgroundColor(rgb(color)),
        Pickable::IGNORE,
    )
}

fn scale(window: Query<&Window, With<PrimaryWindow>>, settings: Res<Settings>, mut ui: ResMut<UiScale>) {
    let Ok(w) = window.single() else { return };
    let k = (w.height() / 1080.0).min(w.width() / 1700.0).max(0.45) * f32::from(settings.scale) / 100.0;
    if (ui.0 - k).abs() > 0.001 {
        ui.0 = k;
    }
}

fn cover(
    window: Query<&Window, With<PrimaryWindow>>,
    solids: Query<(&ComputedNode, &UiGlobalTransform, &InheritedVisibility), With<Solid>>,
    mut over: ResMut<OverUi>,
) {
    let Some(at) = window.single().ok().and_then(Window::physical_cursor_position) else { return };
    over.0 = solids.iter().any(|(node, place, seen)| seen.get() && node.contains_point(*place, at));
}

fn paint(
    time: Res<Time<Real>>,
    mut all: Query<(&Hovered, Has<Pressed>, &mut Tone, &mut BackgroundColor, &mut BorderColor, &mut UiTransform)>,
) {
    let by = 1.0 - (-18.0 * time.delta_secs()).exp();
    for (hovered, pressed, mut tone, mut face, mut edge, mut place) in &mut all {
        let to = f32::from(u8::from(hovered.get()));
        if (tone.age - to).abs() < 0.002 && !pressed && place.scale == Vec2::ONE && !tone.fresh {
            continue;
        }
        tone.fresh = false;
        tone.age += (to - tone.age) * by;
        face.0 = tone.rest.mix(&tone.lit, tone.age);
        *edge = BorderColor::all(tone.edge.mix(&tone.edge_lit, tone.age));
        place.scale = Vec2::splat(if pressed { 0.97 } else { 1.0 });
    }
}

/// Un bouton refait sous la souris naît déjà éclairé : sinon, il clignoterait à chaque clic.
fn settle(
    window: Query<&Window, With<PrimaryWindow>>,
    mut all: Query<(&ComputedNode, &UiGlobalTransform, &mut Tone, &mut BackgroundColor, &mut BorderColor), Added<Tone>>,
) {
    let Some(at) = window.single().ok().and_then(Window::physical_cursor_position) else { return };
    for (node, place, mut tone, mut face, mut edge) in &mut all {
        if node.contains_point(*place, at) {
            tone.age = 1.0;
            (face.0, *edge) = (tone.lit, BorderColor::all(tone.edge_lit));
        }
    }
}

fn rise(time: Res<Time<Real>>, mut all: Query<(&mut Rise, &mut UiTransform)>) {
    for (mut rise, mut place) in &mut all {
        if rise.1 >= 1.0 {
            continue;
        }
        rise.1 = (rise.1 + time.delta_secs().min(0.05) / 0.22).min(1.0);
        let left = rise.0 * (1.0 - rise.1).powi(3);
        place.translation = Val2::px(left.x, left.y);
    }
}

fn blink(time: Res<Time<Real>>, look: Res<Look>, mut carets: Query<&mut BackgroundColor, With<Caret>>) {
    for mut c in &mut carets {
        c.0 = rgb(look.accent()).with_alpha(if time.elapsed_secs().fract() < 0.55 { 1.0 } else { 0.0 });
    }
}

/// Une barre de défilement ne se montre que si elle sert.
fn bars(areas: Query<&ComputedNode>, mut bars: Query<(&Scrollbar, &mut Visibility)>) {
    for (bar, mut seen) in &mut bars {
        let Ok(area) = areas.get(bar.target) else { continue };
        let need = area.content_size().y > area.size().y + 1.0;
        seen.set_if_neq(if need { Visibility::Inherited } else { Visibility::Hidden });
    }
}

/// Le choix voisin dans cette direction : le plus proche, d'abord parmi ceux qui sont en face.
fn beside(from: Rect, way: Vec2, all: &[Rect]) -> Option<usize> {
    let score = |r: &Rect| {
        let (gap, off) = (r.center() - from.center(), (r.half_size() + from.half_size()));
        let (along, across) = if way.x != 0.0 { (gap.x * way.x, gap.y.abs()) } else { (gap.y * way.y, gap.x.abs()) };
        let (deep, wide) = if way.x != 0.0 { (off.x, off.y) } else { (off.y, off.x) };
        // Il faut être franchement plus loin, pas seulement un peu décalé. Sur le côté, pas question de sauter en travers.
        let slips = way.x != 0.0 && across - wide > 0.4 * along;
        (along > 1.0 && along - deep > -4.0 && !slips)
            .then(|| (along - deep).max(0.0) + 4.0 * (across - wide).max(0.0) + 0.2 * across)
    };
    let scores = all.iter().enumerate().filter_map(|(k, r)| Some((k, score(r)?)));
    scores.min_by(|a, b| a.1.total_cmp(&b.1)).map(|(k, _)| k)
}

type Stop = Or<(With<Button>, With<Slider>)>;

/// Les menus au clavier.
#[allow(clippy::too_many_arguments)]
fn steer(
    mut commands: Commands,
    mut typed: MessageReader<KeyboardInput>,
    codes: Res<ButtonInput<KeyCode>>,
    window: Query<&Window, With<PrimaryWindow>>,
    modals: Query<(Entity, &Modal)>,
    children: Query<&Children>,
    stops: Query<(&ComputedNode, &UiGlobalTransform, &InheritedVisibility, &Hovered, Has<Lead>), Stop>,
    sliders: Query<(&SliderValue, &SliderRange, &SliderStep), With<Slider>>,
    carets: Query<(), With<Caret>>,
    mut rings: Query<(Entity, &mut Outline), Stop>,
    mut focus: ResMut<Focus>,
    (mut wrote, mut mouse): (Local<bool>, Local<Option<Vec2>>),
) {
    let writes = !carets.is_empty();
    // Entrée qui finit d'écrire ne doit pas aussi appuyer sur le champ.
    let busy = std::mem::replace(&mut *wrote, writes) || writes;
    let cursor = window.single().ok().and_then(Window::cursor_position);
    if *mouse != cursor {
        *mouse = cursor;
        focus.shown = false;
    }
    let top = modals.iter().max_by_key(|(_, m)| m.0).map(|(e, m)| (e, m.0));
    let floor = top.map_or(0, |t| t.1);
    focus.at.iter_mut().skip(floor + 1).for_each(|at| *at = None);
    let area = |e: Entity| {
        let (node, at, seen, ..) = stops.get(e).ok()?;
        (seen.get() && node.size().min_element() > 0.0).then(|| Rect::from_center_size(at.translation, node.size()))
    };
    // Dans l'ordre où ils sont écrits à l'écran.
    let all: Vec<(Entity, Rect)> = top
        .iter()
        .flat_map(|(root, _)| children.iter_descendants_depth_first(*root))
        .filter_map(|e| Some((e, area(e)?)))
        .collect();
    if all.is_empty() {
        typed.clear();
        return;
    }
    if focus.on.is_none_or(|on| !all.iter().any(|(e, _)| *e == on)) {
        let near = focus.at[floor].and_then(|at| {
            let far = |r: &Rect| r.center().distance_squared(at);
            all.iter().min_by(|a, b| far(&a.1).total_cmp(&far(&b.1)))
        });
        // Au clavier, une page qui s'ouvre montre aussitôt son premier choix.
        let lead = || all.iter().find(|(e, _)| stops.get(*e).is_ok_and(|s| s.4)).filter(|_| focus.shown);
        focus.on = near.or_else(lead).map(|(e, _)| *e);
    }
    for key in typed.read().filter(|k| k.state == ButtonState::Pressed && !busy) {
        let way = match key.key_code {
            KeyCode::ArrowLeft => Vec2::NEG_X,
            KeyCode::ArrowRight => Vec2::X,
            KeyCode::ArrowUp => Vec2::NEG_Y,
            KeyCode::ArrowDown => Vec2::Y,
            KeyCode::Tab => Vec2::ZERO,
            KeyCode::Enter | KeyCode::NumpadEnter | KeyCode::Space => {
                if let Some(on) = focus.on.filter(|on| focus.shown && !key.repeat && !sliders.contains(*on)) {
                    commands.trigger(Activate { entity: on });
                }
                continue;
            }
            _ => continue,
        };
        let now = focus.on.and_then(|on| all.iter().position(|(e, _)| *e == on));
        let to = match now {
            Some(now) if focus.shown => {
                if way.x != 0.0
                    && let Ok((value, range, step)) = sliders.get(all[now].0)
                {
                    let value = range.clamp(value.0 + way.x * step.0);
                    commands.trigger(ValueChange { source: all[now].0, value, is_final: true });
                    continue;
                }
                if way == Vec2::ZERO {
                    let back = codes.any_pressed([KeyCode::ShiftLeft, KeyCode::ShiftRight]);
                    Some((now + if back { all.len() - 1 } else { 1 }) % all.len())
                } else {
                    let rects: Vec<Rect> = all.iter().map(|(_, r)| *r).collect();
                    beside(rects[now], way, &rects)
                }
            }
            // On passe de la souris au clavier : là où elle était, sinon là où l'on en était.
            _ => {
                let is = |test: &dyn Fn(&Hovered, bool) -> bool| {
                    all.iter().position(|(e, _)| stops.get(*e).is_ok_and(|(.., hovered, first)| test(hovered, first)))
                };
                is(&|hovered, _| hovered.get()).or(now).or_else(|| is(&|_, first| first)).or(Some(0))
            }
        };
        focus.shown = true;
        if let Some(to) = to {
            focus.on = Some(all[to].0);
            commands.trigger(ScrollIntoView { entity: all[to].0 });
        }
    }
    if let Some((_, r)) = all.iter().find(|(e, _)| Some(*e) == focus.on) {
        focus.at[floor] = Some(r.center());
    }
    for (e, mut ring) in &mut rings {
        let color = if focus.shown && focus.on == Some(e) { rgb(INK) } else { Color::NONE };
        if ring.color != color {
            ring.color = color;
        }
    }
}

/// Après les écrans : une touche qui change l'écran ne doit pas aussi agir sur le nouveau.
#[derive(SystemSet, Clone, PartialEq, Eq, Hash, Debug)]
pub struct Steered;

pub struct UiPlugin;

impl Plugin for UiPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Look>()
            .init_resource::<OverUi>()
            .init_resource::<Focus>()
            .add_systems(PreUpdate, cover.after(bevy::input::InputSystems))
            .add_systems(Update, (scale, paint, rise, blink, bars, steer.in_set(Steered)))
            .add_systems(PostUpdate, settle.after(UiSystems::Layout));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arrows_find_the_right_neighbour() {
        // Deux onglets à gauche, trois lignes à droite, dont une en deux morceaux.
        let at = |x: f32, y: f32, w: f32| Rect::new(x, y, x + w, y + 40.0);
        let all = [
            at(0.0, 0.0, 200.0),
            at(0.0, 50.0, 200.0),
            at(500.0, 0.0, 300.0),
            at(500.0, 60.0, 140.0),
            at(660.0, 60.0, 140.0),
            at(740.0, 120.0, 60.0),
        ];
        let go = |from: usize, way: Vec2| beside(all[from], way, &all);
        // Un bouton tout en haut à droite n'est pas à droite d'un bouton tout en bas à gauche.
        assert_eq!(beside(at(0.0, 700.0, 500.0), Vec2::X, &[at(1000.0, 0.0, 40.0)]), None);
        assert_eq!((go(0, Vec2::Y), go(1, Vec2::NEG_Y), go(1, Vec2::Y)), (Some(1), Some(0), Some(5)));
        assert_eq!((go(0, Vec2::X), go(1, Vec2::X), go(2, Vec2::NEG_X)), (Some(2), Some(3), Some(0)));
        assert_eq!(
            (go(3, Vec2::X), go(4, Vec2::NEG_X), go(4, Vec2::Y), go(5, Vec2::NEG_Y)),
            (Some(4), Some(3), Some(5), Some(4))
        );
        assert_eq!((go(0, Vec2::NEG_X), go(0, Vec2::NEG_Y), go(5, Vec2::Y)), (None, None, None));
    }
}
