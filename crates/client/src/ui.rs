//! Les briques de l'interface, dans l'habit de l'époque.
//! Tout est dessiné pour 1920 × 1080, puis mis à l'échelle de la fenêtre.

use bevy::picking::hover::Hovered;
use bevy::prelude::*;
use bevy::text::{FontWeight, FontWidth};
use bevy::ui::{Pressed, UiGlobalTransform};
use bevy::ui_widgets::Button;
use bevy::window::PrimaryWindow;

use crate::icons::{Icon, Icons};
use crate::palette::rgb;
use crate::settings::option;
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
    /// L'époque dont l'interface porte l'habit, de 0 à 5.
    pub age: usize,
}

impl FromWorld for Look {
    fn from_world(world: &mut World) -> Self {
        let font = world.resource::<AssetServer>().load("fonts/Saira.ttf");
        // `--age 1` à `--age 6` : pour voir l'habit d'une époque sans y être.
        let age = option("--age").and_then(|a| a.parse::<usize>().ok()).unwrap_or(1).clamp(1, THEMES.len()) - 1;
        Self { font, icons: Icons::new(&mut world.resource_mut::<Assets<Image>>()), age }
    }
}

impl Look {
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
    pub fn button<A: Component>(&self, node: Node, tone: Tone, act: A) -> impl Bundle + use<A> {
        (
            Button,
            Hovered::default(),
            act,
            tone,
            Solid,
            Node {
                justify_content: JustifyContent::Center,
                align_items: AlignItems::Center,
                border: px(1).all(),
                border_radius: self.theme().corners(0.6),
                ..node
            },
            BackgroundColor(tone.rest),
            BorderColor::all(tone.edge),
            UiTransform::IDENTITY,
        )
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
}

impl Tone {
    fn new(rest: Color, lit: Color, edge: Color, edge_lit: Color) -> Self {
        Self { rest, lit, edge, edge_lit, age: 0.0 }
    }
}

pub fn column(gap: f32) -> Node {
    Node { flex_direction: FlexDirection::Column, row_gap: px(gap), ..default() }
}

pub fn row(gap: f32) -> Node {
    Node { align_items: AlignItems::Center, column_gap: px(gap), ..default() }
}

/// Une touche de clavier.
pub fn key(p: &mut ChildSpawnerCommands, look: &Look, text: &str) {
    let node =
        Node { padding: UiRect::axes(px(7), px(1)), border: px(1).all(), border_radius: BorderRadius::all(px(6)), ..default() };
    p.spawn((
        node,
        BackgroundColor(Color::WHITE.with_alpha(0.1)),
        BorderColor::all(Color::WHITE.with_alpha(0.2)),
        Pickable::IGNORE,
    ))
    .with_children(|p| {
        p.spawn(look.strong(text, 14.0, SOFT));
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

fn scale(window: Query<&Window, With<PrimaryWindow>>, mut ui: ResMut<UiScale>) {
    let Ok(w) = window.single() else { return };
    let k = (w.height() / 1080.0).min(w.width() / 1700.0).max(0.45);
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
        if (tone.age - to).abs() < 0.002 && !pressed && place.scale == Vec2::ONE {
            continue;
        }
        tone.age += (to - tone.age) * by;
        face.0 = tone.rest.mix(&tone.lit, tone.age);
        *edge = BorderColor::all(tone.edge.mix(&tone.edge_lit, tone.age));
        place.scale = Vec2::splat(if pressed { 0.97 } else { 1.0 });
    }
}

pub struct UiPlugin;

impl Plugin for UiPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Look>()
            .init_resource::<OverUi>()
            .add_systems(PreUpdate, cover.after(bevy::input::InputSystems))
            .add_systems(Update, (scale, paint));
    }
}
