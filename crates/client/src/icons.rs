//! Les icônes : quelques traits dans un carré de 24, dessinés une fois au lancement. Blanches, donc teintables.

use std::f32::consts::TAU;

use bevy::asset::RenderAssetUsages;
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Icon {
    User,
    Users,
    Power,
    Back,
    Next,
    Dice,
    Copy,
    Move,
    Stop,
    All,
    Pause,
    Play,
    Clock,
    Download,
    Menu,
    Plus,
    Eon,
    Spear,
    Basket,
    Food,
    Wood,
    Rock,
    Ore,
    Tools,
    Metal,
    Home,
    Hearth,
    Store,
    Field,
    Workshop,
    Smelter,
    Camp,
    Barracks,
    Tower,
    Sword,
    Shield,
    Patrol,
    Hammer,
    Wrench,
    Flag,
    Trash,
    Sleep,
    Grow,
    Shrink,
    Bell,
    Bow,
    Gear,
    Screen,
    Speaker,
    Keyboard,
    Sliders,
    Undo,
    Close,
}

const EVERY: [Icon; 53] = [
    Icon::User,
    Icon::Users,
    Icon::Power,
    Icon::Back,
    Icon::Next,
    Icon::Dice,
    Icon::Copy,
    Icon::Move,
    Icon::Stop,
    Icon::All,
    Icon::Pause,
    Icon::Play,
    Icon::Clock,
    Icon::Download,
    Icon::Menu,
    Icon::Plus,
    Icon::Eon,
    Icon::Spear,
    Icon::Basket,
    Icon::Food,
    Icon::Wood,
    Icon::Rock,
    Icon::Ore,
    Icon::Tools,
    Icon::Metal,
    Icon::Home,
    Icon::Hearth,
    Icon::Store,
    Icon::Field,
    Icon::Workshop,
    Icon::Smelter,
    Icon::Camp,
    Icon::Barracks,
    Icon::Tower,
    Icon::Sword,
    Icon::Shield,
    Icon::Patrol,
    Icon::Hammer,
    Icon::Wrench,
    Icon::Flag,
    Icon::Trash,
    Icon::Sleep,
    Icon::Grow,
    Icon::Shrink,
    Icon::Bell,
    Icon::Bow,
    Icon::Gear,
    Icon::Screen,
    Icon::Speaker,
    Icon::Keyboard,
    Icon::Sliders,
    Icon::Undo,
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
        Icon::User => vec![arc(12.0, 8.0, 4.0, 0.0, 1.0), arc(12.0, 21.0, 7.5, -0.25, 0.25)],
        Icon::Users => vec![
            arc(9.0, 8.5, 3.5, 0.0, 1.0),
            arc(9.0, 20.5, 6.5, -0.25, 0.25),
            arc(16.0, 8.5, 3.5, 0.0, 0.45),
            arc(15.5, 20.5, 6.5, 0.02, 0.25),
        ],
        Icon::Power => vec![arc(12.0, 13.0, 8.0, 0.1, 0.9), line(&[(12.0, 3.0), (12.0, 12.0)])],
        Icon::Back => vec![line(&[(15.0, 5.0), (8.0, 12.0), (15.0, 19.0)])],
        Icon::Next => vec![line(&[(9.0, 5.0), (16.0, 12.0), (9.0, 19.0)])],
        Icon::Dice => {
            let pip = |x, y| arc(x, y, 0.5, 0.0, 1.0);
            vec![frame(4.0, 4.0, 16.0, 16.0), pip(8.5, 8.5), pip(15.5, 8.5), pip(12.0, 12.0), pip(8.5, 15.5), pip(15.5, 15.5)]
        }
        Icon::Copy => vec![frame(8.0, 8.0, 12.0, 12.0), line(&[(16.0, 4.0), (4.0, 4.0), (4.0, 16.0)])],
        Icon::Move => vec![line(&[(4.0, 20.0), (19.0, 5.0)]), line(&[(10.0, 5.0), (19.0, 5.0), (19.0, 14.0)])],
        Icon::Stop => vec![arc(12.0, 12.0, 9.0, 0.0, 1.0), line(&[(9.0, 9.0), (15.0, 15.0)]), line(&[(15.0, 9.0), (9.0, 15.0)])],
        Icon::All => vec![
            line(&[(4.0, 8.0), (4.0, 4.0), (8.0, 4.0)]),
            line(&[(16.0, 4.0), (20.0, 4.0), (20.0, 8.0)]),
            line(&[(20.0, 16.0), (20.0, 20.0), (16.0, 20.0)]),
            line(&[(8.0, 20.0), (4.0, 20.0), (4.0, 16.0)]),
            arc(12.0, 12.0, 3.0, 0.0, 1.0),
        ],
        Icon::Pause => vec![line(&[(8.0, 5.0), (8.0, 19.0)]), line(&[(16.0, 5.0), (16.0, 19.0)])],
        Icon::Play => vec![line(&[(7.0, 4.5), (19.0, 12.0), (7.0, 19.5), (7.0, 4.5)])],
        Icon::Clock => vec![arc(12.0, 12.0, 8.5, 0.0, 1.0), line(&[(12.0, 7.0), (12.0, 12.0), (15.5, 14.0)])],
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
        Icon::Spear => vec![line(&[(4.0, 20.0), (15.0, 9.0)]), line(&[(13.0, 7.0), (20.5, 3.5), (17.0, 11.0), (13.0, 7.0)])],
        Icon::Basket => {
            vec![line(&[(4.0, 11.0), (20.0, 11.0), (17.5, 20.0), (6.5, 20.0), (4.0, 11.0)]), arc(12.0, 11.0, 6.5, -0.25, 0.25)]
        }
        Icon::Food => vec![
            line(&[(12.0, 21.0), (12.0, 6.0)]),
            arc(12.0, 5.0, 2.2, 0.0, 1.0),
            line(&[(12.0, 12.0), (7.5, 9.0), (7.0, 6.0)]),
            line(&[(12.0, 12.0), (16.5, 9.0), (17.0, 6.0)]),
            line(&[(12.0, 17.0), (7.0, 14.0), (6.5, 11.0)]),
            line(&[(12.0, 17.0), (17.0, 14.0), (17.5, 11.0)]),
        ],
        Icon::Wood => vec![
            arc(7.0, 15.5, 3.6, 0.0, 1.0),
            arc(7.0, 15.5, 1.0, 0.0, 1.0),
            line(&[(6.0, 12.0), (15.5, 6.0)]),
            line(&[(9.6, 18.0), (19.5, 11.6)]),
            arc(17.5, 8.8, 3.4, -0.1, 0.37),
        ],
        Icon::Rock => vec![
            line(&[(3.5, 18.5), (5.5, 11.0), (11.0, 7.0), (17.5, 9.0), (20.5, 18.5), (3.5, 18.5)]),
            line(&[(11.0, 7.0), (12.5, 12.5), (20.0, 16.5)]),
            line(&[(12.5, 12.5), (8.0, 18.5)]),
        ],
        Icon::Ore => vec![
            line(&[(3.5, 18.5), (6.0, 10.0), (12.0, 5.5), (18.5, 9.0), (20.5, 18.5), (3.5, 18.5)]),
            line(&[(9.0, 12.5), (11.0, 10.5), (13.0, 12.5), (11.0, 14.5), (9.0, 12.5)]),
            line(&[(14.5, 15.5), (16.0, 14.0), (17.5, 15.5), (14.5, 15.5)]),
        ],
        Icon::Tools => vec![
            line(&[(5.0, 20.0), (15.0, 8.0)]),
            line(&[(10.5, 6.5), (15.0, 3.8), (20.0, 8.4), (17.6, 10.4), (10.5, 6.5)]),
            line(&[(12.5, 13.5), (19.0, 20.0)]),
        ],
        Icon::Metal => vec![
            line(&[(3.0, 19.0), (5.0, 13.5), (11.0, 13.5), (13.0, 19.0), (3.0, 19.0)]),
            line(&[(13.0, 19.0), (15.0, 13.5), (19.0, 13.5), (21.0, 19.0), (13.0, 19.0)]),
            line(&[(7.5, 11.0), (9.5, 5.5), (15.0, 5.5), (17.0, 11.0), (7.5, 11.0)]),
        ],
        Icon::Home => vec![
            line(&[(3.0, 12.5), (12.0, 4.0), (21.0, 12.5)]),
            line(&[(5.5, 10.5), (5.5, 20.0), (18.5, 20.0), (18.5, 10.5)]),
            line(&[(10.0, 20.0), (10.0, 14.5), (14.0, 14.5), (14.0, 20.0)]),
        ],
        Icon::Hearth => vec![
            line(&[(4.0, 20.0), (20.0, 16.5)]),
            line(&[(4.0, 16.5), (20.0, 20.0)]),
            line(&[(12.0, 15.0), (8.5, 12.0), (9.5, 7.5), (12.0, 3.0), (13.0, 7.0), (15.5, 9.5), (15.0, 13.0), (12.0, 15.0)]),
        ],
        Icon::Store => vec![
            line(&[(3.0, 9.0), (12.0, 4.0), (21.0, 9.0)]),
            line(&[(4.5, 9.0), (4.5, 20.0), (19.5, 20.0), (19.5, 9.0)]),
            frame(7.5, 14.0, 4.5, 6.0),
            frame(12.0, 14.0, 4.5, 6.0),
        ],
        Icon::Field => (0..4)
            .map(|k| 5.0 + k as f32 * 4.7)
            .flat_map(|x| [line(&[(x, 20.0), (x, 9.0)]), line(&[(x - 1.8, 9.0), (x, 11.5), (x + 1.8, 9.0)])])
            .collect(),
        Icon::Workshop => vec![
            line(&[(3.0, 15.0), (21.0, 15.0)]),
            line(&[(5.5, 15.0), (5.5, 20.5)]),
            line(&[(18.5, 15.0), (18.5, 20.5)]),
            line(&[(9.0, 12.0), (15.0, 5.5)]),
            line(&[(12.6, 3.6), (17.2, 7.8)]),
        ],
        Icon::Smelter => vec![
            line(&[(5.0, 20.5), (7.5, 8.0), (16.5, 8.0), (19.0, 20.5), (5.0, 20.5)]),
            arc(12.0, 20.5, 3.6, -0.25, 0.25),
            line(&[(10.0, 5.5), (11.0, 3.5)]),
            line(&[(14.0, 5.5), (15.0, 2.5)]),
        ],
        Icon::Camp => vec![
            line(&[(3.0, 20.0), (12.0, 5.0), (21.0, 20.0), (3.0, 20.0)]),
            line(&[(12.0, 11.0), (8.5, 20.0)]),
            line(&[(12.0, 11.0), (15.5, 20.0)]),
            line(&[(10.6, 2.8), (12.0, 5.0), (13.4, 2.8)]),
        ],
        Icon::Barracks => vec![
            frame(3.5, 10.5, 17.0, 10.0),
            line(&[(3.5, 10.5), (3.5, 6.5), (7.0, 6.5), (7.0, 10.5)]),
            line(&[(17.0, 10.5), (17.0, 6.5), (20.5, 6.5), (20.5, 10.5)]),
            line(&[(9.5, 20.5), (9.5, 15.5), (14.5, 15.5), (14.5, 20.5)]),
        ],
        Icon::Tower => vec![
            line(&[(8.0, 21.0), (9.0, 9.0), (15.0, 9.0), (16.0, 21.0)]),
            line(&[
                (6.5, 9.0),
                (6.5, 4.0),
                (9.5, 4.0),
                (9.5, 6.0),
                (14.5, 6.0),
                (14.5, 4.0),
                (17.5, 4.0),
                (17.5, 9.0),
                (6.5, 9.0),
            ]),
        ],
        Icon::Sword => vec![
            line(&[(8.5, 15.5), (18.0, 6.0), (20.0, 4.0), (18.0, 3.8), (7.0, 14.0), (8.5, 15.5)]),
            line(&[(5.0, 12.5), (10.5, 18.0)]),
            line(&[(7.5, 15.5), (4.0, 20.0)]),
        ],
        Icon::Shield => vec![line(&[
            (12.0, 3.0),
            (19.5, 6.0),
            (19.0, 13.0),
            (16.0, 17.5),
            (12.0, 21.0),
            (8.0, 17.5),
            (5.0, 13.0),
            (4.5, 6.0),
            (12.0, 3.0),
        ])],
        Icon::Patrol => vec![
            line(&[(4.0, 8.5), (19.0, 8.5)]),
            line(&[(15.0, 4.5), (19.0, 8.5), (15.0, 12.0)]),
            line(&[(20.0, 16.0), (5.0, 16.0)]),
            line(&[(9.0, 12.5), (5.0, 16.0), (9.0, 20.0)]),
        ],
        Icon::Hammer => {
            vec![line(&[(4.5, 20.0), (13.5, 10.0)]), line(&[(9.5, 6.5), (13.0, 3.5), (20.5, 11.0), (17.0, 14.0), (9.5, 6.5)])]
        }
        Icon::Wrench => vec![
            arc(16.0, 8.0, 5.0, 0.2, 1.05),
            line(&[(12.0, 11.0), (4.5, 18.5), (5.5, 19.5), (13.0, 12.0)]),
            line(&[(20.7, 6.4), (17.0, 8.4), (15.6, 7.0), (17.6, 3.3)]),
        ],
        Icon::Flag => vec![line(&[(6.0, 21.0), (6.0, 3.0)]), line(&[(6.0, 4.0), (19.0, 7.5), (6.0, 12.5)])],
        Icon::Trash => vec![
            line(&[(4.0, 7.0), (20.0, 7.0)]),
            line(&[(6.0, 7.0), (7.0, 20.5), (17.0, 20.5), (18.0, 7.0)]),
            line(&[(9.0, 7.0), (9.0, 4.0), (15.0, 4.0), (15.0, 7.0)]),
        ],
        Icon::Sleep => vec![
            line(&[(4.0, 11.0), (12.0, 11.0), (4.0, 20.0), (12.0, 20.0)]),
            line(&[(14.0, 4.0), (20.0, 4.0), (14.0, 10.5), (20.0, 10.5)]),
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
        Icon::Bell => vec![
            line(&[
                (5.0, 17.5),
                (7.0, 15.0),
                (7.0, 10.0),
                (9.0, 6.0),
                (12.0, 5.0),
                (15.0, 6.0),
                (17.0, 10.0),
                (17.0, 15.0),
                (19.0, 17.5),
                (5.0, 17.5),
            ]),
            arc(12.0, 18.5, 2.2, 0.25, 0.75),
        ],
        Icon::Bow => vec![arc(6.0, 12.0, 9.5, 0.02, 0.48), line(&[(7.0, 2.6), (7.0, 21.4)]), line(&[(3.0, 12.0), (20.5, 12.0)])],
        Icon::Gear => {
            let tooth = |k: usize| {
                let at = |turn: f32, r: f32| {
                    let a = (k as f32 + turn) / 8.0 * TAU;
                    vec2(12.0 + a.sin() * r, 12.0 - a.cos() * r)
                };
                [at(-0.27, 7.0), at(-0.18, 9.8), at(0.18, 9.8), at(0.27, 7.0)]
            };
            vec![(0..=8).flat_map(tooth).take(33).collect(), arc(12.0, 12.0, 3.0, 0.0, 1.0)]
        }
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
        Icon::Undo => vec![arc(12.5, 13.0, 7.0, -0.2, 0.55), line(&[(3.5, 7.0), (5.4, 11.4), (10.2, 10.4)])],
        Icon::Close => vec![line(&[(6.0, 6.0), (18.0, 18.0)]), line(&[(18.0, 6.0), (6.0, 18.0)])],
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
