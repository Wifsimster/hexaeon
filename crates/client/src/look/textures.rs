//! Les cartes que lisent les shaders, calculées au démarrage : aucun fichier image.

use bevy::asset::RenderAssetUsages;
use bevy::image::{ImageAddressMode, ImageFilterMode, ImageSampler, ImageSamplerDescriptor};
use bevy::prelude::*;
use bevy::render::render_resource::{Extent3d, TextureDimension, TextureFormat};
use half::f16;

use sim::World;
use sim::math::length;
use sim::trails::{BEFORE, FULL, MESH};

use crate::relief::dice;

/// Une suite de tirages, toujours la même.
struct Dice(u32);

impl Dice {
    fn next(&mut self) -> f32 {
        self.0 = self.0.wrapping_add(1);
        dice(self.0)
    }
}

pub fn sampler(repeat: bool) -> ImageSampler {
    let mode = if repeat { ImageAddressMode::Repeat } else { ImageAddressMode::ClampToEdge };
    ImageSampler::Descriptor(ImageSamplerDescriptor {
        address_mode_u: mode,
        address_mode_v: mode,
        mag_filter: ImageFilterMode::Linear,
        min_filter: ImageFilterMode::Linear,
        mipmap_filter: ImageFilterMode::Linear,
        anisotropy_clamp: if repeat { 8 } else { 1 },
        ..default()
    })
}

/// Une image RGBA8 carrée qui se répète, avec ses réductions pour rester propre au loin.
fn tiled(n: usize, data: Vec<u8>) -> Image {
    let mut all = data.clone();
    let (mut level, mut size, mut count) = (data, n, 1);
    while size > 1 {
        let half = size / 2;
        let mut next = vec![0_u8; half * half * 4];
        for y in 0..half {
            for x in 0..half {
                for c in 0..4 {
                    let at = |i: usize, j: usize| level[((y * 2 + j) * size + x * 2 + i) * 4 + c] as u32;
                    next[(y * half + x) * 4 + c] = ((at(0, 0) + at(1, 0) + at(0, 1) + at(1, 1)) / 4) as u8;
                }
            }
        }
        all.extend_from_slice(&next);
        (level, size, count) = (next, half, count + 1);
    }
    let mut image = Image::new_uninit(
        Extent3d { width: n as u32, height: n as u32, depth_or_array_layers: 1 },
        TextureDimension::D2,
        TextureFormat::Rgba8Unorm,
        RenderAssetUsages::RENDER_WORLD,
    );
    image.texture_descriptor.mip_level_count = count;
    image.data = Some(all);
    image.sampler = sampler(true);
    image
}

/// Grands lavis, lavis moyens, grain fin, cellules.
pub fn noise() -> Image {
    const N: usize = 256;
    let mut dice = Dice(77_000);
    let mut lattice = |cells: usize| -> (usize, Vec<f32>) { (cells, (0..cells * cells).map(|_| dice.next()).collect()) };
    let read = |l: &(usize, Vec<f32>), x: usize, y: usize| {
        let c = l.0;
        let (u, v) = (x as f32 / N as f32 * c as f32, y as f32 / N as f32 * c as f32);
        let (i, j) = (u as usize, v as usize);
        let (fu, fv) = (u - i as f32, v - j as f32);
        let (su, sv) = (fu * fu * (3.0 - 2.0 * fu), fv * fv * (3.0 - 2.0 * fv));
        let at = |a: usize, b: usize| l.1[(b % c) * c + a % c];
        (at(i, j) * (1.0 - su) + at(i + 1, j) * su) * (1.0 - sv) + (at(i, j + 1) * (1.0 - su) + at(i + 1, j + 1) * su) * sv
    };
    let a: Vec<_> = [4, 8, 16, 32, 64].into_iter().map(&mut lattice).collect();
    let b: Vec<_> = [5, 10, 20, 40].into_iter().map(&mut lattice).collect();
    let step = N as f32 / 10.0;
    let cells: Vec<Vec2> =
        (0..100).map(|k| vec2(((k % 10) as f32 + dice.next()) * step, ((k / 10) as f32 + dice.next()) * step)).collect();
    let mut out = vec![0_u8; N * N * 4];
    for y in 0..N {
        for x in 0..N {
            let sum = |set: &[(usize, Vec<f32>)]| {
                let (mut s, mut w, mut all) = (0.0, 1.0, 0.0);
                for l in set {
                    s += read(l, x, y) * w;
                    all += w;
                    w *= 0.55;
                }
                (((s / all - 0.5) * 1.75 + 0.5).clamp(0.0, 1.0) * 255.0) as u8
            };
            let k = (y * N + x) * 4;
            out[k] = sum(&a);
            out[k + 1] = sum(&b);
            out[k + 2] = (dice.next() * 255.0) as u8;
            let (ci, cj) = ((x as f32 / step) as i32, (y as f32 / step) as i32);
            let mut near = f32::MAX;
            for j in -1..=1 {
                for i in -1..=1 {
                    let c = cells[((cj + j).rem_euclid(10) * 10 + (ci + i).rem_euclid(10)) as usize];
                    let mut d = (c - vec2(x as f32, y as f32)).abs();
                    d = d.min(Vec2::splat(N as f32) - d);
                    near = near.min(d.length_squared());
                }
            }
            out[k + 3] = ((near.sqrt() / (N as f32 / 11.0)).clamp(0.0, 1.0) * 255.0) as u8;
        }
    }
    tiled(N, out)
}

/// Les pavés : la distance au joint, et un ton par pierre.
pub fn cobble() -> Image {
    const N: usize = 256;
    const SIDE: usize = 11;
    let mut dice = Dice(5_000_000);
    let unit = N as f32 / SIDE as f32;
    let stones: Vec<Vec3> = (0..SIDE * SIDE)
        .map(|k| {
            let (i, j) = ((k % SIDE) as f32, k / SIDE);
            vec3(
                (i + 0.5 + (j % 2) as f32 * 0.5 + (dice.next() - 0.5) * 0.4) * unit,
                (j as f32 + 0.5 + (dice.next() - 0.5) * 0.35) * unit,
                dice.next(),
            )
        })
        .collect();
    let mut out = vec![255_u8; N * N * 4];
    for y in 0..N {
        for x in 0..N {
            let (mut one, mut two, mut tone) = (f32::MAX, f32::MAX, 0.0);
            for s in &stones {
                let mut d = (s.truncate() - vec2(x as f32, y as f32)).abs();
                d = d.min((Vec2::splat(N as f32) - d).abs());
                let d = d.length();
                if d < one {
                    (two, one, tone) = (one, d, s.z);
                } else if d < two {
                    two = d;
                }
            }
            let k = (y * N + x) * 4;
            out[k] = (((two - one) / unit).clamp(0.0, 1.0) * 255.0) as u8;
            out[k + 1] = (tone * 255.0) as u8;
        }
    }
    tiled(N, out)
}

/// Une carte de l'île en demi-flottants.
pub fn chart(data: &[[f32; 4]], n: usize) -> Image {
    plan(data, UVec2::splat(n as u32))
}

/// La même, qui n'est pas carrée.
pub fn plan(data: &[[f32; 4]], size: UVec2) -> Image {
    let bytes = data.iter().flatten().flat_map(|v| f16::from_f32(*v).to_le_bytes()).collect();
    let mut image = Image::new(
        Extent3d { width: size.x, height: size.y, depth_or_array_layers: 1 },
        TextureDimension::D2,
        bytes,
        TextureFormat::Rgba16Float,
        RenderAssetUsages::RENDER_WORLD,
    );
    image.sampler = sampler(false);
    image
}

/// Les chemins, de l'herbe intacte à la terre battue, par maille de sol. Au pied des bâtiments, plus rien ne pousse.
pub fn trodden(world: &World) -> Vec<u8> {
    let trails = &world.trails;
    let mut worn: Vec<u8> = trails.worn.iter().map(|&v| (u32::from(v) * 255 / u32::from(FULL)) as u8).collect();
    for b in &world.buildings {
        let r = b.make.plan().radius;
        // Le milieu d'une maille, compté depuis le premier point des mesures.
        let cell = |v: i32| (v + BEFORE - MESH / 2) / MESH;
        for (i, j) in (cell(b.z - r)..=cell(b.z + r) + 1).flat_map(|j| (cell(b.x - r)..=cell(b.x + r) + 1).map(move |i| (i, j))) {
            let away = length(i * MESH + MESH / 2 - BEFORE - b.x, j * MESH + MESH / 2 - BEFORE - b.z);
            if away < r && (0..trails.w as i32).contains(&i) && (0..trails.h as i32).contains(&j) {
                let at = &mut worn[j as usize * trails.w + i as usize];
                *at = (*at).max(200);
            }
        }
    }
    worn
}

/// Par maille de sol : tassé, vu en ce moment, déjà vu, et ce qu'est devenue la terre, sauvage au milieu.
pub fn veil(size: (usize, usize), texels: Vec<u8>) -> Image {
    plain(size, texels, TextureFormat::Rgba8Unorm)
}

/// Une carte du sol sans réductions, dans le format donné.
fn plain((w, h): (usize, usize), texels: Vec<u8>, format: TextureFormat) -> Image {
    let size = Extent3d { width: w as u32, height: h as u32, depth_or_array_layers: 1 };
    let mut image = Image::new(size, TextureDimension::D2, texels, format, RenderAssetUsages::RENDER_WORLD);
    image.sampler = sampler(false);
    image
}

/// Les routes : la distance à leur bord, négative dedans, et leur époque.
pub fn kerbs(size: (usize, usize), texels: Vec<u8>) -> Image {
    plain(size, texels, TextureFormat::Rg16Float)
}

/// Comment y ranger les pierres. Voir `streets`.
pub fn lays(size: (usize, usize), texels: Vec<u8>) -> Image {
    plain(size, texels, TextureFormat::Rgba16Uint)
}

/// La lumière des lampes et des feux. Voir `lamps`.
pub fn glow(size: (usize, usize), texels: Vec<u8>) -> Image {
    plain(size, texels, TextureFormat::Rgba8Unorm)
}

/// L'île du menu : personne n'y a marché, et rien n'y est caché.
pub fn unveiled() -> Image {
    veil((1, 1), vec![0, 255, 255, 128])
}
