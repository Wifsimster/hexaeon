//! La matière du monde, celle de Petit Peuple : une lumière d'après-midi, des coups de pinceau, de l'herbe et du vent.

pub mod cast;
mod detail;
pub mod gale;
pub mod grass;
pub mod lamps;
pub mod library;
pub mod night;
pub mod ruin;
pub mod snow;
pub mod streets;
pub mod studio;
pub mod textures;
pub mod veil;

use bevy::core_pipeline::fullscreen_material::{FullscreenMaterial, FullscreenMaterialPlugin};
use bevy::mesh::MeshVertexBufferLayoutRef;
use bevy::pbr::{MaterialPipeline, MaterialPipelineKey};
use bevy::prelude::*;
use bevy::render::RenderApp;
use bevy::render::extract_component::ExtractComponent;
use bevy::render::render_resource::{AsBindGroup, RenderPipelineDescriptor, ShaderType, SpecializedMeshPipelineError};
use bevy::shader::ShaderRef;

use crate::palette::rgb;
use crate::relief::Relief;

/// Le ciel, tel que le lisent tous les shaders. Mêmes champs que `Sky` dans `common.wesl`.
#[derive(Clone, Copy, ShaderType, Resource, Debug)]
pub struct Sky {
    /// Vers la lumière, et si plus rien n'est caché, même au large.
    pub sun: Vec4,
    sun_col: Vec4,
    top: Vec4,
    gnd: Vec4,
    haze: Vec4,
    zenith: Vec4,
    wind: Vec4,
    grass_a: Vec4,
    grass_b: Vec4,
    grass_c: Vec4,
    sand: Vec4,
    earth: Vec4,
    shallow: Vec4,
    deep: Vec4,
    trail: Vec4,
    wash: Vec4,
    frost: Vec4,
    /// La hauteur de la mer, et jusqu'où elle monte ici ; zéro là où elle ne bouge pas.
    pub tide: Vec4,
    /// Les volcans : leur place, la force de leurs cendres, et jusqu'où elles vont.
    pub ash: [Vec4; 4],
    /// La nuit : la force des lampes, et combien de fenêtres sont allumées. Zéro le jour.
    lamps: Vec4,
    /// Un géant qui marche : sa place, jusqu'où les arbres se couchent devant lui, et à quel point.
    pub giant: Vec4,
    /// Ce que le vent a déjà emporté, et quand on l'a compté ; puis où il allait un peu plus tôt. Voir `gale.rs`.
    drift: Vec4,
    last: Vec4,
    /// Les rivières que l'on détourne : où commence leur carte, puis une unité dans cette carte ; zéro s'il n'y en a pas.
    pub brook: Vec4,
    /// Où en est l'eau de chacune, et à quelle vitesse. Voir `brook::Flow::told`.
    pub flows: [Vec4; 3 * BROOKS],
    /// Les coulées de lave : où commence leur carte, puis une unité dans cette carte ; zéro s'il n'y en a pas.
    pub lava: Vec4,
    /// Où en est chacune. Voir `lava::Flow::told`.
    pub melts: [Vec4; 3 * MELTS],
}

/// Combien de rivières détournées on montre à la fois, au plus.
pub const BROOKS: usize = 8;
/// Et combien de coulées de lave.
pub const MELTS: usize = 3;

/// Une couleur de la palette, en lumière.
fn tone(hex: u32, k: f32, w: f32) -> Vec4 {
    (LinearRgba::from(rgb(hex)).to_vec3() * k).extend(w)
}

pub fn haze() -> Color {
    let c = tone(0xc6e6f6, 0.95, 1.0);
    Color::linear_rgb(c.x, c.y, c.z)
}

/// Vers le soleil.
const SUN: Vec3 = Vec3::new(-0.56, 0.66, 0.36);

/// Ce qu'il donne en plein jour.
const FULL: f32 = 10_000.0;

/// Le soleil, sans ce qui décide de la finesse de ses ombres.
pub fn sunlight() -> impl Bundle {
    (
        DirectionalLight {
            illuminance: FULL,
            shadow_maps_enabled: true,
            shadow_depth_bias: 0.04,
            shadow_normal_bias: 1.4,
            ..default()
        },
        Transform::default().looking_to(-SUN, Vec3::Y),
    )
}

impl Default for Sky {
    fn default() -> Self {
        Self {
            sun: SUN.normalize().extend(1.0),
            sun_col: tone(0xffe6b8, 2.65, 0.96),
            top: tone(0xaad0fa, 0.77, 0.17),
            gnd: tone(0xadb280, 0.45, 0.3),
            haze: tone(0xc6e6f6, 0.95, 0.0026),
            zenith: tone(0x2f86ea, 1.05, 60.0),
            wind: vec4(0.86, 0.5, 0.42, 1.0),
            grass_a: tone(0x92b350, 0.5, 0.0),
            grass_b: tone(0x699e4a, 0.5, 0.0),
            grass_c: tone(0xc2bf66, 0.5, 0.0),
            sand: tone(0xf2daa4, 0.6, 0.0),
            earth: tone(0xd2ac7a, 0.7, 0.0),
            shallow: tone(0x5bd0c4, 0.8, 0.0),
            deep: tone(0x1a72a4, 0.8, 1.0),
            trail: Vec4::ZERO,
            wash: Vec4::ZERO,
            frost: Vec4::ZERO,
            tide: Vec4::ZERO,
            ash: [Vec4::ZERO; 4],
            lamps: Vec4::ZERO,
            giant: Vec4::ZERO,
            drift: Vec4::ZERO,
            last: vec4(0.86, 0.5, 0.0, 0.0),
            brook: Vec4::ZERO,
            flows: [Vec4::ZERO; 3 * BROOKS],
            lava: Vec4::ZERO,
            melts: [Vec4::ZERO; 3 * MELTS],
        }
    }
}

impl Sky {
    /// La brume commence à cette distance de l'œil.
    pub fn clear_until(&mut self, far: f32) {
        self.zenith.w = far;
    }
    /// Ni vent, ni nuages, ni brume.
    fn still(mut self) -> Self {
        (self.wind.z, self.gnd.w, self.haze.w) = (0.0, 0.0, 0.0);
        self
    }
    /// Vers où il souffle, et avec quelle force.
    pub fn blows(&self) -> Vec2 {
        self.wind.xy() * self.wind.z
    }
    /// Les cartes de l'île couvrent un carré de ce demi-côté.
    pub fn over(&mut self, half: f32) {
        self.deep.w = half;
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Kind {
    Thing,
    Ground,
    Grass,
    Water,
    Smoke,
    Fire,
    /// Les flocons, et la fumée des toits.
    Air,
    /// L'écume que laisse un navire.
    Wake,
    /// L'eau d'une rivière que l'on détourne.
    Brook,
    /// La lave qui descend d'un volcan.
    Lava,
}

#[derive(Asset, TypePath, AsBindGroup, Clone)]
#[bind_group_data(Kind)]
pub struct Paint {
    #[uniform(0)]
    sky: Sky,
    #[texture(1)]
    #[sampler(2)]
    noise: Handle<Image>,
    #[texture(3)]
    #[sampler(4)]
    shape: Handle<Image>,
    #[texture(5)]
    ways: Handle<Image>,
    #[texture(6)]
    cobble: Handle<Image>,
    #[texture(7)]
    trail: Handle<Image>,
    #[texture(8)]
    soil: Handle<Image>,
    #[texture(9)]
    kerbs: Handle<Image>,
    #[texture(10, sample_type = "u_int")]
    lays: Handle<Image>,
    #[texture(11)]
    glow: Handle<Image>,
    #[texture(12)]
    brook: Handle<Image>,
    #[texture(13)]
    lava: Handle<Image>,
    kind: Kind,
}

impl From<&Paint> for Kind {
    fn from(p: &Paint) -> Self {
        p.kind
    }
}

fn shader_of(kind: Kind) -> Handle<Shader> {
    // Un identifiant fixe par matière : `specialize` ne peut rien aller chercher ailleurs.
    let id = 0x6e8a_e0b1_0000_4000_8000_0000_0000_0000_u128 + kind as u128;
    Handle::Uuid(bevy::asset::uuid::Uuid::from_u128(id), std::marker::PhantomData)
}

impl Material for Paint {
    fn vertex_shader() -> ShaderRef {
        ShaderRef::Handle(shader_of(Kind::Thing))
    }
    fn fragment_shader() -> ShaderRef {
        ShaderRef::Handle(shader_of(Kind::Thing))
    }
    fn alpha_mode(&self) -> AlphaMode {
        if matches!(self.kind, Kind::Water | Kind::Smoke | Kind::Fire | Kind::Air | Kind::Wake | Kind::Brook) {
            AlphaMode::Blend
        } else {
            AlphaMode::Opaque
        }
    }
    /// Feux, fumées et flocons se dessinent après la mer, dont le milieu est parfois plus près de l'œil.
    fn depth_bias(&self) -> f32 {
        match self.kind {
            Kind::Smoke | Kind::Fire | Kind::Air => 4000.0,
            // Sur l'eau, et sous tout ce qui fume.
            Kind::Wake => 2000.0,
            Kind::Brook => 1000.0,
            _ => 0.0,
        }
    }
    fn specialize(
        _: &MaterialPipeline,
        descriptor: &mut RenderPipelineDescriptor,
        _: &MeshVertexBufferLayoutRef,
        key: MaterialPipelineKey<Self>,
    ) -> Result<(), SpecializedMeshPipelineError> {
        let shadow = descriptor.label.as_ref().is_some_and(|l| l.contains("prepass") || l.contains("shadow"));
        if !shadow {
            descriptor.vertex.shader = shader_of(key.bind_group_data);
            if let Some(f) = &mut descriptor.fragment {
                f.shader = shader_of(key.bind_group_data);
            }
            if matches!(key.bind_group_data, Kind::Grass | Kind::Air | Kind::Wake) {
                descriptor.primitive.cull_mode = None;
            }
            // La crête d'une vague cache ce qui est derrière elle.
            if key.bind_group_data == Kind::Brook
                && let Some(depth) = &mut descriptor.depth_stencil
            {
                depth.depth_write_enabled = Some(true);
            }
        }
        Ok(())
    }
}

/// L'étalonnage final, porté par la caméra.
#[derive(Component, ExtractComponent, Clone, Copy, ShaderType)]
#[extract_app(RenderApp)]
pub struct Grade {
    /// Couleur des ombres et exposition ; couleur des lumières et saturation ; vignette, gris, rien, temps.
    tint: Vec4,
    warm: Vec4,
    lens: Vec4,
}

const EXPOSURE: f32 = 0.72;

impl Grade {
    /// Éclaircit ou assombrit toute l'image ; 1 : telle qu'elle est faite.
    fn brighten(&mut self, k: f32) {
        self.tint.w = EXPOSURE * k;
    }

    /// Sans assombrir les coins.
    fn flat() -> Self {
        Self { lens: Vec4::ZERO, ..default() }
    }
}

impl Default for Grade {
    fn default() -> Self {
        Self { tint: vec4(0.94, 0.97, 1.11, EXPOSURE), warm: vec4(1.03, 1.0, 0.95, 1.03), lens: vec4(0.24, 0.0, 0.0, 0.0) }
    }
}

impl FullscreenMaterial for Grade {
    fn fragment_shader() -> ShaderRef {
        "shaders/grade.wesl".into()
    }
}

/// Une matière par sorte de chose.
#[derive(Resource)]
pub struct Paints {
    pub thing: Handle<Paint>,
    pub ground: Handle<Paint>,
    pub grass: Handle<Paint>,
    pub water: Handle<Paint>,
    pub smoke: Handle<Paint>,
    pub fire: Handle<Paint>,
    pub air: Handle<Paint>,
    pub wake: Handle<Paint>,
    pub brook: Handle<Paint>,
    pub lava: Handle<Paint>,
    /// Le bâtiment que l'on s'apprête à poser : là où il tient, et là où il ne tient pas.
    pub ghost: [Handle<Paint>; 2],
    /// Celle des choses, sans vent ni nuages ni brouillard, où que l'on soit : pour les photos.
    still: Handle<Paint>,
}

impl Paints {
    fn all(&self) -> [&Handle<Paint>; 12] {
        let [good, bad] = &self.ghost;
        let Self { thing, ground, grass, water, smoke, fire, air, wake, brook, lava, .. } = self;
        [thing, ground, grass, water, smoke, fire, air, wake, brook, lava, good, bad]
    }

    /// Une autre île : toutes les matières lisent ses cartes.
    pub fn lay(&self, relief: &Relief, images: &mut Assets<Image>, paints: &mut Assets<Paint>) {
        let [shape, ways, soil] =
            [&relief.shape, &relief.ways, &relief.soil].map(|data| images.add(textures::chart(data, relief.n)));
        for handle in self.all() {
            if let Some(mut p) = paints.get_mut(handle) {
                (p.shape, p.ways, p.soil) = (shape.clone(), ways.clone(), soil.clone());
            }
        }
    }

    /// L'eau a changé de place : le sol qu'elle façonne, et la carte de son cours.
    pub fn flood(&self, shape: Option<Handle<Image>>, brook: Option<Handle<Image>>, paints: &mut Assets<Paint>) {
        for handle in self.all() {
            if let Some(mut p) = paints.get_mut(handle) {
                shape.iter().for_each(|shape| p.shape = shape.clone());
                brook.iter().for_each(|brook| p.brook = brook.clone());
            }
        }
    }

    /// Une coulée de plus : la carte de toutes celles du moment.
    pub fn burn(&self, lava: &Handle<Image>, paints: &mut Assets<Paint>) {
        for handle in self.all() {
            if let Some(mut p) = paints.get_mut(handle) {
                p.lava = lava.clone();
            }
        }
    }
}

fn mix(mut commands: Commands, sky: Res<Sky>, mut images: ResMut<Assets<Image>>, mut paints: ResMut<Assets<Paint>>) {
    let (noise, cobble) = (images.add(textures::noise()), images.add(textures::cobble()));
    let (blank, bare) = (images.add(textures::chart(&[[0.0; 4]], 1)), images.add(textures::unveiled()));
    let unlit = images.add(lamps::unlit());
    let roads = streets::Streets::none().map(|image| images.add(image));
    let mut make = |sky, kind| {
        let (shape, ways, soil) = (blank.clone(), blank.clone(), blank.clone());
        let (noise, cobble, trail) = (noise.clone(), cobble.clone(), bare.clone());
        let ([kerbs, lays], glow, brook, lava) = (roads.clone(), unlit.clone(), blank.clone(), blank.clone());
        paints.add(Paint { sky, noise, shape, ways, cobble, trail, soil, kerbs, lays, glow, brook, lava, kind })
    };
    let still = make(sky.still(), Kind::Thing);
    let [thing, ground, grass, water, smoke] =
        [Kind::Thing, Kind::Ground, Kind::Grass, Kind::Water, Kind::Smoke].map(|kind| make(*sky, kind));
    let [fire, air, wake, brook, lava] =
        [Kind::Fire, Kind::Air, Kind::Wake, Kind::Brook, Kind::Lava].map(|kind| make(*sky, kind));
    let ghost = [vec4(0.72, 1.0, 0.76, 0.2), vec4(1.0, 0.13, 0.07, 0.8)].map(|wash| make(Sky { wash, ..*sky }, Kind::Thing));
    commands.insert_resource(Paints { thing, ground, grass, water, smoke, fire, air, wake, brook, lava, ghost, still });
}

fn spread(sky: Res<Sky>, paints: Res<Paints>, mut all: ResMut<Assets<Paint>>) {
    if sky.is_changed() {
        for handle in paints.all() {
            if let Some(mut p) = all.get_mut(handle) {
                p.sky = Sky { wash: p.sky.wash, ..*sky };
            }
        }
    }
}

pub struct LookPlugin;

impl Plugin for LookPlugin {
    fn build(&self, app: &mut App) {
        app.add_plugins((MaterialPlugin::<Paint>::default(), FullscreenMaterialPlugin::<Grade>::default()));
        let mut shaders = app.world_mut().resource_mut::<Assets<Shader>>();
        for (kind, name, own) in [
            (Kind::Thing, "thing", include_str!("shaders/thing.wesl")),
            (Kind::Ground, "ground", include_str!("shaders/ground.wesl")),
            (Kind::Grass, "grass", include_str!("shaders/grass.wesl")),
            (Kind::Water, "water", concat!(include_str!("shaders/water.wesl"), include_str!("shaders/sheet.wesl"))),
            (Kind::Smoke, "smoke", include_str!("shaders/smoke.wesl")),
            (Kind::Fire, "fire", include_str!("shaders/fire.wesl")),
            (Kind::Air, "air", include_str!("shaders/air.wesl")),
            (Kind::Wake, "wake", include_str!("shaders/wake.wesl")),
            (Kind::Brook, "brook", concat!(include_str!("shaders/water.wesl"), include_str!("shaders/brook.wesl"))),
            (Kind::Lava, "lava", include_str!("shaders/lava.wesl")),
        ] {
            let source = format!("{}\n{own}", include_str!("shaders/common.wesl"));
            let _ = shaders.insert(&shader_of(kind), Shader::from_wesl(source, format!("embedded://hexaeon/{name}.wesl")));
        }
        app.init_resource::<Sky>()
            .init_resource::<library::Library>()
            .init_resource::<veil::Veil>()
            .add_systems(PreStartup, mix)
            .add_plugins((
                detail::DetailPlugin,
                studio::StudioPlugin,
                snow::SnowPlugin,
                gale::GalePlugin,
                night::NightPlugin,
                lamps::LampsPlugin,
            ))
            .add_systems(Update, (grass::grow, veil::lift))
            .add_systems(PostUpdate, spread);
    }
}
