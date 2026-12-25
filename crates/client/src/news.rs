//! Ce qui a changé : la page s'ouvre d'elle-même la première fois après une mise à jour. La liste est à gauche, un petit film
//! du jeu à droite.
//!
//! Une PR que l'on remarque en jouant ajoute sa note en tête de `NOTES`, et son film par `tools/nouvelle.py`.

use std::io::Cursor;
use std::sync::Mutex;
use std::sync::mpsc::{Receiver, SyncSender, TryRecvError, sync_channel};

use bevy::asset::RenderAssetUsages;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};
use image_webp::{DecodingError, WebPDecoder};
use sim::{Kind, Make, Species, terrain::Biome};

use crate::look::studio::{Shot, Studio, Token};
use crate::settings::{Settings, option};
use crate::text::{Lang, T};
use crate::ui::*;

pub struct Note {
    /// Un de plus que la précédente : les réglages retiennent la dernière que l'on a vue.
    pub id: u16,
    /// Un défaut corrigé, et non une nouveauté.
    pub fix: bool,
    pub title: T,
    text: T,
    pub shot: Shot,
    film: &'static [u8],
}

macro_rules! film {
    ($name:literal) => {
        include_bytes!(concat!("../news/", $name, ".webp"))
    };
}

/// La plus récente d'abord. Les plus vieilles s'en vont avec leur film : huit suffisent.
pub static NOTES: [Note; 8] = [
    Note {
        id: 17,
        fix: false,
        title: T::NoteParty,
        text: T::NotePartyText,
        shot: Shot::Token(Token::Solo),
        film: film!("partie"),
    },
    Note {
        id: 16,
        fix: false,
        title: T::NoteArmy,
        text: T::NoteArmyText,
        shot: Shot::Rider(Biome::Meadow),
        film: film!("armee"),
    },
    Note {
        id: 15,
        fix: false,
        title: T::NoteNature,
        text: T::NoteNatureText,
        shot: Shot::Beast(Species::Deer),
        film: film!("nature"),
    },
    Note {
        id: 14,
        fix: false,
        title: T::NoteSchool,
        text: T::NoteSchoolText,
        shot: Shot::House(Make::Lore, Biome::Meadow, 0),
        film: film!("ecole"),
    },
    Note {
        id: 13,
        fix: false,
        title: T::NoteScouts,
        text: T::NoteScoutsText,
        shot: Shot::Folk(Kind::Hunter),
        film: film!("eclaireurs"),
    },
    Note {
        id: 12,
        fix: false,
        title: T::NoteIdle,
        text: T::NoteIdleText,
        shot: Shot::Folk(Kind::Settler),
        film: film!("colons"),
    },
    Note {
        id: 11,
        fix: true,
        title: T::NoteFauna,
        text: T::NoteFaunaText,
        shot: Shot::Beast(Species::Hare),
        film: film!("faune"),
    },
    Note {
        id: 10,
        fix: false,
        title: T::NoteThings,
        text: T::NoteThingsText,
        shot: Shot::Token(Token::Eon),
        film: film!("objets"),
    },
];

/// Retient que tout est vu, et rend la dernière note que l'on connaissait s'il y a du neuf à montrer. Qui vient d'installer le
/// jeu n'a rien manqué, et un scénario ne veut pas de surprise (sauf `--nouveautes`).
pub fn due(settings: &mut Settings) -> Option<u16> {
    let was = std::mem::replace(&mut settings.news, NOTES[0].id);
    let asked = std::env::args().any(|a| a == "--nouveautes");
    let quiet = settings.first || (option("--script").is_some() && !asked);
    (was < NOTES[0].id && !quiet).then_some(was)
}

/// Le film que l'on voit, et de quoi le suivre.
#[derive(Component)]
struct Showing(u16);

/// Une image du film, et le temps qu'elle reste. Zéro : pour toujours.
struct Frame {
    data: Vec<u8>,
    size: (u32, u32),
    lasts: f32,
}

/// Le projecteur. Un fil déplie les images une à une : on n'en garde jamais que trois.
#[derive(Resource, Default)]
pub struct Reel {
    image: Handle<Image>,
    on: Option<(u16, Mutex<Receiver<Frame>>)>,
    left: f32,
}

/// Le film et ce qu'il montre, à droite de la liste.
pub fn screen(
    p: &mut ChildSpawnerCommands,
    (look, studio, lang): (&Look, &Studio, Lang),
    (note, reel): (&Note, &Reel),
    turned: bool,
) {
    let place = Node {
        position_type: PositionType::Absolute,
        left: px(756),
        right: px(88),
        top: px(0),
        bottom: px(0),
        justify_content: JustifyContent::Center,
        ..column(0.0)
    };
    p.spawn((place, Pickable::IGNORE)).with_children(|p| {
        let node = Node { width: percent(100), max_width: px(1040), padding: px(12).all(), ..column(14.0) };
        let mut panel = p.spawn(look.panel(node));
        if turned {
            panel.insert(Rise::from(26.0, 0.0));
        }
        panel.with_children(|p| {
            let node = Node { width: percent(100), aspect_ratio: Some(16.0 / 9.0), ..default() };
            let node = Node { border_radius: look.theme().corners(0.7), overflow: Overflow::clip(), ..node };
            p.spawn((Showing(note.id), ImageNode::new(reel.image.clone()), node, Pickable::IGNORE));
            let node = Node { padding: UiRect::new(px(12), px(12), px(2), px(10)), align_items: AlignItems::Center, ..row(18.0) };
            p.spawn(node).with_children(|p| {
                p.spawn(studio.photo(note.shot, 0, 84.0, 1.0));
                p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..column(4.0) }).with_children(|p| {
                    p.spawn(look.title(lang.get(note.title), 28.0));
                    p.spawn(look.text(lang.get(note.text), 19.0, INK));
                });
            });
        });
    });
}

/// Déplie le film en boucle, tant que quelqu'un le regarde.
fn unroll(film: &'static [u8], out: &SyncSender<Frame>) -> Option<()> {
    let mut film = WebPDecoder::new(Cursor::new(film)).ok()?;
    let mut raw = vec![0; film.output_buffer_size()?];
    let (size, deep) = (film.dimensions(), if film.has_alpha() { 4 } else { 3 });
    loop {
        let lasts = if film.is_animated() {
            match film.read_frame(&mut raw) {
                Ok(ms) => ms.max(20) as f32 / 1000.0,
                Err(DecodingError::NoMoreFrames) => {
                    film.reset_animation();
                    continue;
                }
                Err(_) => return None,
            }
        } else {
            film.read_image(&mut raw).ok()?;
            0.0
        };
        let data = raw.chunks_exact(deep).flat_map(|p| [p[0], p[1], p[2], 255]).collect();
        out.send(Frame { data, size, lasts }).ok()?;
        if lasts == 0.0 {
            return Some(());
        }
    }
}

fn roll(time: Res<Time<Real>>, mut reel: ResMut<Reel>, mut images: ResMut<Assets<Image>>, screens: Query<&Showing>) {
    let Some(&Showing(id)) = screens.iter().next() else {
        // Le fil s'arrête à la prochaine image, que plus personne n'attend.
        if reel.on.is_some() {
            reel.on = None;
        }
        return;
    };
    if reel.on.as_ref().is_none_or(|on| on.0 != id) {
        let Some(note) = NOTES.iter().find(|n| n.id == id) else { return };
        let (out, frames) = sync_channel(2);
        std::thread::spawn(move || unroll(note.film, &out));
        (reel.on, reel.left) = (Some((id, Mutex::new(frames))), 0.0);
    }
    reel.left -= time.delta_secs();
    if reel.left > 0.0 {
        return;
    }
    let next = reel.on.as_mut().and_then(|on| on.1.get_mut().ok()).map(|frames| frames.try_recv());
    match next {
        Some(Ok(Frame { data, size: (width, height), lasts })) => {
            // Une machine à la peine ralentit le film au lieu de courir après.
            reel.left = if lasts == 0.0 { f32::MAX } else { (reel.left + lasts).max(0.0) };
            let size = Extent3d { width, height, depth_or_array_layers: 1 };
            let format = TextureFormat::Rgba8UnormSrgb;
            let image = Image::new(size, TextureDimension::D2, data, format, RenderAssetUsages::RENDER_WORLD);
            images.insert(reel.image.id(), image).ok();
        }
        Some(Err(TryRecvError::Disconnected)) => reel.left = f32::MAX,
        _ => {}
    }
}

pub struct NewsPlugin;

impl Plugin for NewsPlugin {
    fn build(&self, app: &mut App) {
        // Noir, le temps que la première image arrive.
        let size = Extent3d { width: 1, height: 1, depth_or_array_layers: 1 };
        let night = Image::new(
            size,
            TextureDimension::D2,
            vec![10, 16, 24, 255],
            TextureFormat::Rgba8UnormSrgb,
            RenderAssetUsages::RENDER_WORLD,
        );
        let image = app.world_mut().resource_mut::<Assets<Image>>().add(night);
        app.insert_resource(Reel { image, ..default() }).add_systems(Update, roll);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_film_plays() {
        for (k, note) in NOTES.iter().enumerate() {
            assert_eq!(usize::from(note.id) + k, usize::from(NOTES[0].id), "les notes se suivent, la plus récente d'abord");
            let (out, frames) = sync_channel(0);
            let film = std::thread::spawn(move || unroll(note.film, &out));
            let first = frames.recv().unwrap_or_else(|_| panic!("le film {} ne s'ouvre pas", note.id));
            assert_eq!(first.size, (960, 540), "note {}", note.id);
            assert_eq!(first.data.len(), 960 * 540 * 4);
            drop(frames);
            assert_eq!(film.join().unwrap().is_some(), first.lasts == 0.0);
        }
    }

    #[test]
    fn what_is_new_shows_once() {
        let mut settings = Settings { news: NOTES[0].id - 2, ..default() };
        assert_eq!(due(&mut settings), Some(NOTES[0].id - 2));
        assert_eq!(due(&mut settings), None);
        // À la toute première ouverture, il n'y a rien à rattraper.
        assert_eq!(due(&mut Settings { first: true, ..default() }), None);
    }
}
