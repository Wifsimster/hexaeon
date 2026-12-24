//! Les icônes : quelques traits dans un carré de 24, dessinés une fois au lancement. Blanches, donc teintables.

use std::f32::consts::TAU;

use bevy::asset::RenderAssetUsages;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Icon {
    Back,
    Next,
    Dice,
    Copy,
    All,
    Pause,
    Play,
    Download,
    Menu,
    Plus,
    Eon,
    Trash,
    Grow,
    Shrink,
    Screen,
    Speaker,
    Keyboard,
    Sliders,
    Undo,
    Check,
    Close,
}

const EVERY: [Icon; 21] = [
    Icon::Back,
    Icon::Next,
    Icon::Dice,
    Icon::Copy,
    Icon::All,
    Icon::Pause,
    Icon::Play,
    Icon::Download,
    Icon::Menu,
    Icon::Plus,
    Icon::Eon,
    Icon::Trash,
    Icon::Grow,
    Icon::Shrink,
    Icon::Screen,
    Icon::Speaker,
    Icon::Keyboard,
    Icon::Sliders,
    Icon::Undo,
    Icon::Check,
    Icon::Close,
];
const SIDE: usize = 96;
const STROKE: f32 = 1.0;

type Line = Vec<Vec2>;

fn line(points: &[(f32, f32)]) -> Line {
    points.iter().map(|&(x, y)| vec2(x, y)).collect()
}

/// Un arc, en tours, dans le sens des aiguilles d'une montre depuis le haut.
fn arc(x: f32, y: f32, r: f32, from: f32, to: f32) -> Line {
    (0..=24)
        .map(|k| {
            let a = (from + (to - from) * k as f32 / 24.0) * TAU;
            vec2(x + a.sin() * r, y - a.cos() * r)
        })
        .collect()
}

fn frame(x: f32, y: f32, w: f32, h: f32) -> Line {
    line(&[(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y)])
}

fn lines(icon: Icon) -> Vec<Line> {
    match icon {
        Icon::Back => vec![line(&[(15.0, 5.0), (8.0, 12.0), (15.0, 19.0)])],
        Icon::Next => vec![line(&[(9.0, 5.0), (16.0, 12.0), (9.0, 19.0)])],
        Icon::Dice => {
            let pip = |x, y| arc(x, y, 0.5, 0.0, 1.0);
            vec![frame(4.0, 4.0, 16.0, 16.0), pip(8.5, 8.5), pip(15.5, 8.5), pip(12.0, 12.0), pip(8.5, 15.5), pip(15.5, 15.5)]
        }
        Icon::Copy => vec![frame(8.0, 8.0, 12.0, 12.0), line(&[(16.0, 4.0), (4.0, 4.0), (4.0, 16.0)])],
        Icon::All => vec![
            line(&[(4.0, 8.0), (4.0, 4.0), (8.0, 4.0)]),
            line(&[(16.0, 4.0), (20.0, 4.0), (20.0, 8.0)]),
            line(&[(20.0, 16.0), (20.0, 20.0), (16.0, 20.0)]),
            line(&[(8.0, 20.0), (4.0, 20.0), (4.0, 16.0)]),
            arc(12.0, 12.0, 3.0, 0.0, 1.0),
        ],
        Icon::Pause => vec![line(&[(8.0, 5.0), (8.0, 19.0)]), line(&[(16.0, 5.0), (16.0, 19.0)])],
        Icon::Play => vec![line(&[(7.0, 4.5), (19.0, 12.0), (7.0, 19.5), (7.0, 4.5)])],
        Icon::Download => vec![
            line(&[(12.0, 3.0), (12.0, 15.0)]),
            line(&[(7.0, 10.0), (12.0, 15.0), (17.0, 10.0)]),
            line(&[(4.0, 20.0), (20.0, 20.0)]),
        ],
        Icon::Menu => (0..3).map(|k| 6.0 + k as f32 * 6.0).map(|y| line(&[(4.0, y), (20.0, y)])).collect(),
        Icon::Plus => vec![line(&[(12.0, 5.0), (12.0, 19.0)]), line(&[(5.0, 12.0), (19.0, 12.0)])],
        // Un soleil à six rayons : un par époque.
        Icon::Eon => (0..6)
            .map(|k| k as f32 / 6.0 * TAU)
            .map(|a| vec2(a.sin(), -a.cos()))
            .map(|d| vec![vec2(12.0, 12.0) + d * 7.8, vec2(12.0, 12.0) + d * 10.6])
            .chain([arc(12.0, 12.0, 4.6, 0.0, 1.0)])
            .collect(),
        Icon::Trash => vec![
            line(&[(4.0, 7.0), (20.0, 7.0)]),
            line(&[(6.0, 7.0), (7.0, 20.5), (17.0, 20.5), (18.0, 7.0)]),
            line(&[(9.0, 7.0), (9.0, 4.0), (15.0, 4.0), (15.0, 7.0)]),
        ],
        Icon::Grow => vec![
            line(&[(13.5, 4.0), (20.0, 4.0), (20.0, 10.5)]),
            line(&[(20.0, 4.0), (13.5, 10.5)]),
            line(&[(10.5, 20.0), (4.0, 20.0), (4.0, 13.5)]),
            line(&[(4.0, 20.0), (10.5, 13.5)]),
        ],
        Icon::Shrink => vec![
            line(&[(20.0, 10.0), (14.0, 10.0), (14.0, 4.0)]),
            line(&[(14.0, 10.0), (20.5, 3.5)]),
            line(&[(4.0, 14.0), (10.0, 14.0), (10.0, 20.0)]),
            line(&[(10.0, 14.0), (3.5, 20.5)]),
        ],
        Icon::Screen => {
            vec![frame(3.0, 4.5, 18.0, 11.5), line(&[(12.0, 16.0), (12.0, 20.0)]), line(&[(8.0, 20.0), (16.0, 20.0)])]
        }
        Icon::Speaker => vec![
            line(&[(3.5, 9.5), (7.0, 9.5), (11.5, 5.5), (11.5, 18.5), (7.0, 14.5), (3.5, 14.5), (3.5, 9.5)]),
            arc(12.0, 12.0, 4.0, 0.12, 0.38),
            arc(12.0, 12.0, 8.0, 0.12, 0.38),
        ],
        Icon::Keyboard => {
            let dash = |x: f32, y: f32| line(&[(x, y), (x + 0.6, y)]);
            let keys = (0..4).map(|k| dash(6.4 + k as f32 * 3.55, 10.2));
            [frame(2.5, 6.0, 19.0, 12.0), line(&[(8.0, 14.2), (16.0, 14.2)])].into_iter().chain(keys).collect()
        }
        Icon::Sliders => [(6.0, 15.5), (12.0, 8.5), (18.0, 14.0)]
            .into_iter()
            .flat_map(|(y, x)| [line(&[(4.0, y), (x - 2.2, y)]), line(&[(x + 2.2, y), (20.0, y)]), arc(x, y, 2.2, 0.0, 1.0)])
            .collect(),
        Icon::Check => vec![line(&[(4.5, 12.5), (10.0, 18.0), (19.5, 6.5)])],
        Icon::Close => vec![line(&[(5.5, 5.5), (18.5, 18.5)]), line(&[(18.5, 5.5), (5.5, 18.5)])],
        Icon::Undo => vec![arc(12.5, 13.0, 7.0, -0.2, 0.55), line(&[(3.5, 7.0), (5.4, 11.4), (10.2, 10.4)])],
    }
}

fn draw(icon: Icon) -> Image {
    let lines = lines(icon);
    let unit = 24.0 / SIDE as f32;
    let mut data = Vec::with_capacity(SIDE * SIDE * 4);
    for y in 0..SIDE {
        for x in 0..SIDE {
            let p = (vec2(x as f32, y as f32) + 0.5) * unit;
            let gaps = lines.iter().flat_map(|l| l.windows(2)).map(|s| {
                let (a, b) = (s[0], s[1]);
                let t = ((p - a).dot(b - a) / (b - a).length_squared().max(1e-6)).clamp(0.0, 1.0);
                p.distance(a.lerp(b, t))
            });
            let ink = ((STROKE - gaps.fold(f32::MAX, f32::min)) / unit / 2.0 + 0.5).clamp(0.0, 1.0);
            data.extend([255, 255, 255, (ink * 255.0) as u8]);
        }
    }
    let size = Extent3d { width: SIDE as u32, height: SIDE as u32, depth_or_array_layers: 1 };
    Image::new(size, TextureDimension::D2, data, TextureFormat::Rgba8UnormSrgb, RenderAssetUsages::RENDER_WORLD)
}

pub struct Icons(Vec<Handle<Image>>);

impl Icons {
    pub fn new(images: &mut Assets<Image>) -> Self {
        Self(EVERY.iter().map(|&i| images.add(draw(i))).collect())
    }

    pub fn get(&self, icon: Icon) -> Handle<Image> {
        self.0[icon as usize].clone()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn icons_are_in_order() {
        for (k, icon) in EVERY.into_iter().enumerate() {
            assert_eq!(icon as usize, k);
        }
    }
}
