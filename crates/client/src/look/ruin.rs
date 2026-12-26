//! Ce qu'il reste d'un bâtiment abandonné : des murs rongés, un toit tombé dedans, et la verdure qui a repris le dessus.
//! Tout part du vrai modèle : on reconnaît ce que c'était.

use std::collections::HashMap;
use std::f32::consts::TAU;

use bevy::prelude::*;
use sim::{Biome, Creed};

use super::library::{Library, Model};
use crate::relief::{dice, smooth, value};

/// La finesse d'une cassure, en tuiles, de près et de loin, et combien de fois on coupe un triangle en deux pour y arriver.
const FINE: [f32; 2] = [0.13, 0.4];
const DEEP: u32 = 10;
/// Plus petit, on ne montre pas l'envers d'un triangle.
const THIN: [f32; 2] = [0.09, 0.24];
/// Le pied des murs ne s'en va jamais.
const FOOT: f32 = 0.11;
/// Deux morceaux qui passent à moins que cela l'un de l'autre se tiennent, en tuiles.
const HOLD: f32 = 0.035;
/// Feuilles de lierre par tuile carrée de mur, de près ; de loin, bien moins, et plus grandes.
const IVY: f32 = 190.0;
const FAR_IVY: (f32, f32) = (0.22, 1.9);
/// Ce qui reste des couleurs d'un peuple.
const FADED: u32 = 0xa3937c;
const SHADE: f32 = 0.42;

/// Un bâtiment d'autrefois.
pub struct Wreck<'a> {
    pub shape: &'a str,
    pub ground: Biome,
    /// Sa hauteur et son rayon, en tuiles.
    pub high: f32,
    pub wide: f32,
    /// La part de sa hauteur où ses murs s'arrêtent, au plus bas et au plus haut.
    pub left: (f32, f32),
    pub seed: u32,
    /// Vu de loin.
    pub light: bool,
    pub totems: &'a [Creed],
}

#[derive(Clone, Copy)]
struct Corner {
    pos: Vec3,
    nrm: Vec3,
    col: Vec4,
    mat: [u8; 4],
}

impl Corner {
    fn between(self, other: Self, t: f32) -> Self {
        Self {
            pos: self.pos.lerp(other.pos, t),
            nrm: self.nrm.lerp(other.nrm, t).normalize_or(self.nrm),
            col: self.col.lerp(other.col, t),
            mat: self.mat,
        }
    }
}

fn hue(hex: u32) -> Vec3 {
    let [_, r, g, b] = hex.to_be_bytes().map(f32::from);
    vec3(r, g, b)
}

/// Ce qui pousse sur les pierres de ce terrain, à l'ombre et au soleil.
fn moss(ground: Biome) -> [Vec3; 2] {
    let [dark, bright] = match ground {
        Biome::Meadow | Biome::Forest => [0x4e6e2c, 0x86a344],
        Biome::Marsh => [0x4a6433, 0x8a9a4a],
        Biome::Mountain => [0x5d6c44, 0x98a061],
        Biome::Coast => [0x6a7a48, 0xa9a868],
        // Rien ne verdit près des laves : c'est la cendre qui s'y pose.
        Biome::Volcano => [0x3d3733, 0x5c534c],
    };
    [hue(dark), hue(bright)]
}

/// Ce qui pousse au pied des murs : le nom, la teinte et la taille.
fn weeds(ground: Biome) -> &'static [(&'static str, u32, f32)] {
    match ground {
        Biome::Meadow => {
            &[("bramble", 0, 0.75), ("fern", 0x5f9c4a, 0.9), ("foxglove", 0, 0.9), ("bush0", 0, 0.55), ("grass1", 0, 1.0)]
        }
        Biome::Forest => {
            &[("fern", 0x4f8a40, 1.1), ("bramble", 0, 0.8), ("moss", 0, 0.8), ("sapling1", 0, 0.7), ("fern", 0x5f9c4a, 0.8)]
        }
        Biome::Marsh => {
            &[("reeds", 0, 0.9), ("fern", 0x5b7f3c, 0.9), ("moss", 0, 0.8), ("cottongrass", 0, 1.0), ("reeds", 0, 0.7)]
        }
        Biome::Mountain => {
            &[("stonepile0", 0, 0.8), ("moss", 0, 0.8), ("bush1", 0, 0.5), ("grass2", 0, 0.9), ("stonepile2", 0, 0.7)]
        }
        Biome::Volcano => &[("emberfern", 0, 1.0), ("stonepile1", 0, 0.9), ("emberfern", 0, 0.8), ("stonepile0", 0, 0.7)],
        Biome::Coast => {
            &[("dunegrass0", 0, 1.0), ("stonepile1", 0, 0.7), ("dunegrass1", 0, 0.9), ("bush0", 0, 0.45), ("grass0", 0, 0.9)]
        }
    }
}

/// Le modèle que l'on ronge : ce qu'il en reste, et où l'on a déjà rangé ses sommets, à l'endroit puis à l'envers.
struct Gnawed<'a> {
    from: &'a Model,
    light: bool,
    out: Model,
    /// L'envers des murs.
    inner: Vec<u32>,
    kept: [Vec<u32>; 2],
}

impl Gnawed<'_> {
    fn corner(&self, k: u32) -> Corner {
        let (from, k) = (self.from, k as usize);
        let col = Vec4::from(from.col[k].map(f32::from));
        Corner { pos: from.pos[k].into(), nrm: from.nrm[k].into(), col, mat: from.mat[k] }
    }

    fn push(&mut self, c: Corner) -> u32 {
        self.out.pos.push(c.pos.to_array());
        self.out.nrm.push(c.nrm.to_array());
        self.out.col.push(c.col.to_array().map(|v| v.clamp(0.0, 255.0) as u8));
        self.out.mat.push(c.mat);
        self.out.pos.len() as u32 - 1
    }

    /// Un triangle de ce qui reste, et son envers s'il est assez grand pour que l'on y voie : les murs sont creux.
    fn keep(&mut self, tri: [Corner; 3], was: Option<[u32; 3]>, worn: &impl Fn(Corner) -> Corner) {
        let long = longest(&tri).0;
        for (side, back) in [false, true].into_iter().enumerate().take(if long > THIN[usize::from(self.light)] { 2 } else { 1 }) {
            let ids = [0, 1, 2].map(|i| {
                if let Some(old) = was.map(|w| self.kept[side][w[i] as usize]).filter(|id| *id != u32::MAX) {
                    return old;
                }
                let mut c = if back { tri[i] } else { worn(tri[i]) };
                if back {
                    (c.nrm, c.col, c.mat) = (-c.nrm, c.col * vec4(SHADE, SHADE, SHADE, 0.7), [0, 0, 0, c.mat[3]]);
                }
                let new = self.push(c);
                if let Some(w) = was {
                    self.kept[side][w[i] as usize] = new;
                }
                new
            });
            if back {
                self.inner.extend([ids[0], ids[2], ids[1]]);
            } else {
                self.out.idx.extend(ids);
            }
        }
    }

    /// Garde de ce triangle ce qui est sous la cassure.
    fn cut(
        &mut self,
        tri: [Corner; 3],
        was: Option<[u32; 3]>,
        over: &impl Fn(Vec3) -> f32,
        worn: &impl Fn(Corner) -> Corner,
        deep: u32,
    ) {
        let gap = tri.map(|c| over(c.pos));
        if gap.iter().all(|g| *g <= 0.0) {
            return self.keep(tri, was, worn);
        }
        let (long, side) = longest(&tri);
        let fine = FINE[usize::from(self.light)];
        // Un grand pan peut dépasser de partout sans que son milieu le fasse.
        if gap.iter().all(|g| *g > 0.0) && (long < 3.0 * fine || deep == DEEP) {
            return;
        }
        if long > fine && deep < DEEP {
            // Par son plus long côté : les morceaux restent trapus.
            let [a, b, c] = [tri[side], tri[(side + 1) % 3], tri[(side + 2) % 3]];
            let m = a.between(b, 0.5);
            self.cut([a, m, c], None, over, worn, deep + 1);
            self.cut([m, b, c], None, over, worn, deep + 1);
            return;
        }
        // Un bord net entre deux points de la cassure.
        let mut left: Vec<Corner> = Vec::with_capacity(4);
        for i in 0..3 {
            let (a, b, ga, gb) = (tri[i], tri[(i + 1) % 3], gap[i], gap[(i + 1) % 3]);
            if ga <= 0.0 {
                left.push(a);
            }
            if (ga <= 0.0) != (gb <= 0.0) {
                left.push(a.between(b, ga / (ga - gb)));
            }
        }
        for k in 1..left.len().saturating_sub(1) {
            self.keep([left[0], left[k], left[k + 1]], None, worn);
        }
    }
}

/// Le plus long côté d'un triangle, et son rang.
fn longest(tri: &[Corner; 3]) -> (f32, usize) {
    let side = |k: usize| (tri[k].pos.distance(tri[(k + 1) % 3].pos), k);
    [side(0), side(1), side(2)].into_iter().max_by(|a, b| a.0.total_cmp(&b.0)).unwrap_or_default()
}

/// Fait tomber ce qui ne tient plus à rien : on part du sol, et l'on suit tout ce qui se touche.
fn settle(out: &mut Model, inner: &mut Vec<u32>) {
    let cell = |p: Vec3| (p / HOLD).floor().as_ivec3();
    let faces = |idx: &[u32], out: &Model| -> Vec<[Vec3; 3]> {
        idx.chunks_exact(3).map(|f| [f[0], f[1], f[2]].map(|i| out.pos[i as usize].into())).collect()
    };
    let mut held: HashMap<IVec3, bool> = HashMap::new();
    let shell = faces(&out.idx, out);
    for [a, b, c] in &shell {
        let n = ((a.distance(*b).max(b.distance(*c)).max(c.distance(*a)) / HOLD).ceil() as i32).max(1);
        for i in 0..=n {
            for j in 0..=n - i {
                held.insert(cell(*a + (*b - *a) * (i as f32 / n as f32) + (*c - *a) * (j as f32 / n as f32)), false);
            }
        }
    }
    let mut next: Vec<IVec3> = held.keys().filter(|c| c.y <= 1).copied().collect();
    while let Some(at) = next.pop() {
        if held.insert(at, true) == Some(true) {
            continue;
        }
        for k in 0..27 {
            let near = at + ivec3(k % 3 - 1, k / 3 % 3 - 1, k / 9 - 1);
            if held.get(&near) == Some(&false) {
                next.push(near);
            }
        }
    }
    let stands = |[a, ..]: &[Vec3; 3]| held.get(&cell(*a)) == Some(&true);
    let left = |idx: &[u32], faces: Vec<[Vec3; 3]>| -> Vec<u32> {
        idx.chunks_exact(3).zip(faces).filter(|(_, f)| stands(f)).flat_map(|(ids, _)| ids.to_vec()).collect()
    };
    let back = faces(inner, out);
    (out.idx, *inner) = (left(&out.idx, shell), left(inner, back));
}

/// Des feuilles de lierre sur les murs, plus serrées vers le bas.
fn climb(out: &mut Model, wreck: &Wreck, [dark, bright]: [Vec3; 2]) {
    let (density, size) = if wreck.light { (IVY * FAR_IVY.0, FAR_IVY.1) } else { (IVY, 1.0) };
    let (mut room, mut n) = (0.5, wreck.seed);
    let faces: Vec<[usize; 3]> = out.idx.chunks_exact(3).map(|f| [f[0], f[1], f[2]].map(|i| i as usize)).collect();
    for face in faces {
        let [a, b, c] = face.map(|i| Vec3::from(out.pos[i]));
        let flat = (b - a).cross(c - a);
        let nrm = face.iter().map(|&i| Vec3::from(out.nrm[i])).sum::<Vec3>().normalize_or(Vec3::Y);
        room += flat.length() / 2.0 * density;
        while room >= 1.0 {
            room -= 1.0;
            n = n.wrapping_add(7);
            let (mut u, mut v) = (dice(n), dice(n + 1));
            if u + v > 1.0 {
                (u, v) = (1.0 - u, 1.0 - v);
            }
            let p = a + (b - a) * u + (c - a) * v;
            let high = p.y / wreck.high;
            let grows = value(vec2(p.x + p.z * 0.6, p.y * 0.7 + p.z) * 2.2, wreck.seed);
            if p.y < 0.03 || nrm.y < -0.3 || grows < 0.46 + 0.42 * high {
                continue;
            }
            let long = (0.034 + 0.034 * dice(n + 2)) * size;
            let nrm = (nrm + vec3(dice(n + 3) - 0.5, dice(n + 4) * 0.5, dice(n + 5) - 0.5) * 0.7).normalize();
            let side = nrm.cross(Vec3::Y).normalize_or(Vec3::X);
            let side = Quat::from_axis_angle(nrm, (dice(n + 6) - 0.5) * 1.6) * side;
            let down = nrm.cross(side);
            let middle = p + nrm * 0.014 * size;
            let col = dark.lerp(bright, dice(n + 8) * 0.8 + 0.2 * high).extend(200.0 + 55.0 * high.min(1.0));
            let first = out.pos.len() as u32;
            for at in [down * -1.0, side * 0.72, down * 1.15, side * -0.72] {
                out.pos.push((middle + at * long).to_array());
                out.nrm.push(nrm.to_array());
                out.col.push(col.to_array().map(|v| v.clamp(0.0, 255.0) as u8));
                out.mat.push([14, 150, 0, 0]);
            }
            let front = side.cross(down).dot(nrm) > 0.0;
            let order = if front { [0, 1, 2, 0, 2, 3] } else { [0, 2, 1, 0, 3, 2] };
            out.idx.extend(order.map(|k| first + k));
        }
    }
}

/// Ce bâtiment, des années après que tout le monde est parti.
pub fn wreck(library: &Library, wreck: &Wreck) -> Model {
    let &Wreck { shape, ground, high, wide, left, seed, light, totems } = wreck;
    let model = library.copy(shape);
    let greens = moss(ground);
    // Un côté a tenu mieux que l'autre.
    let stood = Vec2::from_angle(dice(seed) * TAU);
    let over = |p: Vec3| {
        let at = p.xz();
        let side = 0.5 + 0.5 * (at / wide).dot(stood).clamp(-1.0, 1.0);
        let rough = value(at * 2.1 / wide.max(0.6) + 9.0, seed) * 0.6 + value(at * 7.0, seed + 1) * 0.16;
        let part = left.0 + (left.1 - left.0) * (0.55 * side + rough).min(1.0);
        p.y - (part * high).max(FOOT)
    };
    let worn = |mut c: Corner| {
        let old = c.col.xyz();
        let grey = Vec3::splat(old.dot(vec3(0.3, 0.6, 0.1)));
        // Le soleil et la pluie ont passé les couleurs ; le bas des murs est resté humide.
        let faded = old.lerp(grey, 0.42) * (0.8 + 0.14 * value(c.pos.xz() * 3.0 + c.pos.y * 4.0, seed + 2));
        let damp = smooth(0.34, 0.0, c.pos.y) * 0.45 * value(c.pos.xz() * 2.6, seed + 3);
        let top = smooth(0.35, 0.85, c.nrm.y) * smooth(0.3, 0.52, value(c.pos.xz() * 2.4 + c.pos.y, seed + 4));
        let green = greens[0].lerp(greens[1], value(c.pos.xz() * 5.0, seed + 5) * 0.7 + 0.3 * c.nrm.y.max(0.0));
        c.col = faded.lerp(green * 0.86, (damp + top * 0.92).min(0.95)).extend(c.col.w);
        // Plus rien ne luit, et ce qui était aux couleurs de quelqu'un ne l'est presque plus.
        c.mat = [c.mat[0], c.mat[1], 0, if top > 0.4 { 0 } else { c.mat[3] }];
        c
    };
    let mut all = Gnawed {
        from: &model,
        light,
        out: Model::default(),
        inner: Vec::new(),
        kept: [(); 2].map(|()| vec![u32::MAX; model.pos.len()]),
    };
    for face in model.idx.chunks_exact(3) {
        let ids = [face[0], face[1], face[2]];
        if shines(&model, ids[0]) {
            continue;
        }
        let tri = ids.map(|k| all.corner(k));
        all.cut(tri, Some(ids), &over, &worn, 0);
    }
    let mut walls = all.out;
    settle(&mut walls, &mut all.inner);
    climb(&mut walls, wreck, greens);
    walls.idx.extend(all.inner);

    // Les couleurs d'autrefois sont fixées, puis on ajoute ce qui est tombé dedans et ce qui pousse autour.
    let mut out = Model::default();
    out.add(&walls, Transform::IDENTITY, Some(FADED));
    let mut put = |name: &str, at: Vec3, turn: f32, size: Vec3, dye: u32| {
        let far = format!("{name}~");
        let part = library.model(if light && library.has(&far) { &far } else { name });
        let place = Transform::from_translation(at).with_rotation(Quat::from_rotation_y(turn)).with_scale(size);
        out.add(part, place, (dye != 0).then_some(dye));
    };
    let heap = wide * 1.1;
    put(["ruin0", "ruin1"][seed as usize % 2], vec3(0.0, -0.02, 0.0), dice(seed + 11) * TAU, vec3(heap, heap * 0.6, heap), FADED);
    let weeds = weeds(ground);
    let count = 5 + (wide * 4.0) as u32;
    for k in 0..count {
        let s = seed + 40 + k * 9;
        let (name, dye, size) = weeds[(dice(s) * weeds.len() as f32) as usize % weeds.len()];
        // La plupart au pied des murs, quelques-uns dedans.
        let away = if k % 4 == 3 { dice(s + 1) * 0.5 } else { 0.82 + dice(s + 1) * 0.3 };
        let p = Vec2::from_angle((k as f32 + dice(s + 2) * 0.8) / count as f32 * TAU) * wide * away;
        let size = size * (0.75 + 0.5 * dice(s + 3));
        put(name, vec3(p.x, -0.01, p.y), dice(s + 4) * TAU, Vec3::splat(size), dye);
    }
    // Un arbre a poussé au milieu des plus grands.
    if wide > 0.7 && ground != Biome::Volcano {
        let p = -stood * wide * 0.32;
        let size = 1.3 + 0.7 * dice(seed + 21);
        put(["sapling0", "sapling1"][seed as usize / 2 % 2], vec3(p.x, 0.0, p.y), dice(seed + 22) * TAU, Vec3::splat(size), 0);
    }
    // Les totems de ses traditions tiennent encore debout, ou presque.
    for (k, creed) in (0..).zip(totems) {
        let a = 0.9 + k as f32 * 0.62;
        let p = Vec2::from_angle(a) * (wide + 0.32);
        let lean =
            Quat::from_rotation_z((dice(seed + 60 + k) - 0.5) * 0.34) * Quat::from_rotation_x((dice(seed + 70 + k) - 0.5) * 0.3);
        let turn = Quat::from_rotation_y(TAU / 4.0 - a);
        let part = weathered(library.model(&format!("creed:{}", creed.key())), greens, seed + k);
        let place = Transform::from_xyz(p.x, -0.05, p.y).with_rotation(lean * turn).with_scale(Vec3::splat(0.9));
        out.add(&part, place, Some(FADED));
    }
    out
}

/// Les feux sont éteints, les lampes cassées, et l'eau des fontaines ne coule plus.
fn shines(model: &Model, corner: u32) -> bool {
    model.mat[corner as usize][2] / 85 > 1
}

/// Un objet entier, mais vieux.
fn weathered(model: &Model, greens: [Vec3; 2], seed: u32) -> Model {
    let mut old = model.clone();
    old.idx = model.idx.chunks_exact(3).filter(|f| !shines(model, f[0])).flatten().copied().collect();
    for k in 0..old.pos.len() {
        let (p, up) = (Vec3::from(old.pos[k]), old.nrm[k][1]);
        let c = Vec4::from(old.col[k].map(f32::from));
        let grey = Vec3::splat(c.xyz().dot(vec3(0.3, 0.6, 0.1)));
        let green = smooth(0.2, 0.8, up) * 0.8 + smooth(0.3, 0.0, p.y) * 0.5 * value(p.xz() * 6.0, seed);
        let hue = (c.xyz().lerp(grey, 0.4) * 0.9).lerp(greens[0].lerp(greens[1], 0.5), green.min(0.9));
        old.col[k] = hue.extend(c.w).to_array().map(|v| v.clamp(0.0, 255.0) as u8);
        old.mat[k][2] = 0;
    }
    old
}

/// Une dalle d'une ancienne rue : quelques pavés que l'herbe a disjoints, ou une grande plaque fendue.
pub fn slab(seed: u32, paved: bool) -> Model {
    let mut out = Model::default();
    let count = if paved { 2 } else { 5 };
    for k in 0..count {
        let s = seed * 97 + k * 13 + 5;
        let a = (k as f32 + dice(s) * 0.7) / count as f32 * TAU;
        let (far, size) = if paved { (0.16, 0.17 + 0.05 * dice(s + 1)) } else { (0.17, 0.075 + 0.04 * dice(s + 1)) };
        let middle = Vec2::from_angle(a) * far * (0.7 + 0.5 * dice(s + 2));
        block(&mut out, middle, size, 4 + (dice(s + 3) * 3.0) as u32, 0.035 + 0.02 * dice(s + 4), s);
    }
    out
}

/// Une pierre plate aux bords inégaux.
fn block(out: &mut Model, middle: Vec2, size: f32, sides: u32, high: f32, seed: u32) {
    let shade = 196.0 + 44.0 * dice(seed + 6);
    let turn = dice(seed + 7) * TAU;
    let rim: Vec<Vec2> = (0..sides)
        .map(|k| {
            let a = turn + (k as f32 + (dice(seed + 20 + k) - 0.5) * 0.5) / sides as f32 * TAU;
            Vec2::from_angle(a) * size * (0.85 + 0.3 * dice(seed + 30 + k))
        })
        .collect();
    let mut point = |p: Vec2, y: f32, nrm: Vec3, k: f32| {
        let at = middle + p;
        out.pos.push([at.x, y, at.y]);
        out.nrm.push(nrm.normalize().to_array());
        let c = (shade * k) as u8;
        out.col.push([c, c, (f32::from(c) * 0.96) as u8, 225]);
        out.mat.push([0, 200, 0, 127]);
        out.pos.len() as u32 - 1
    };
    let top: Vec<u32> = rim.iter().map(|p| point(*p * 0.88, high, vec3(p.x, size * 5.0, p.y), 1.0)).collect();
    let low: Vec<u32> = rim.iter().map(|p| point(*p, -0.04, vec3(p.x, size * 0.4, p.y), 0.62)).collect();
    let (n, k) = (sides as usize, |k: usize| k % sides as usize);
    // Vu d'en haut, un angle qui croît va de x vers z : à l'envers de la main droite.
    for i in 1..n - 1 {
        out.idx.extend([top[0], top[i + 1], top[i]]);
    }
    for i in 0..n {
        out.idx.extend([top[i], top[k(i + 1)], low[i], low[i], top[k(i + 1)], low[k(i + 1)]]);
    }
}

#[cfg(test)]
mod tests {
    use sim::Make;

    use super::*;
    use crate::look::library::SIZE;
    use crate::town::{radius, shape, tall};

    #[test]
    fn every_building_leaves_something_of_itself() {
        let library = Library::default();
        for (k, make) in (0..).zip(Make::ALL).filter(|(_, m)| *m != Make::Field) {
            let (ground, age) = (Biome::ALL[k as usize % 6], (k % 6) as u8);
            let (shape, high) = (shape(make, ground, age, 0), tall(make, ground, age) / SIZE);
            for light in [false, true] {
                let shape = if light { format!("{shape}~") } else { shape.clone() };
                let one = Wreck {
                    shape: &shape,
                    ground,
                    high,
                    wide: radius(make) / SIZE,
                    left: (0.2, 0.6),
                    seed: k,
                    light,
                    totems: &[],
                };
                let whole = library.copy(&shape);
                let old = wreck(&library, &one);
                let top = |m: &Model| m.points().map(|p| p.y).fold(0.0, f32::max);
                assert!(old.pos.iter().flatten().all(|v| v.is_finite()), "{shape}");
                assert!(old.idx.iter().all(|i| (*i as usize) < old.pos.len()), "{shape}");
                // Plus bas qu'avant, sans être un tas ; un arbre peut dépasser d'une hutte.
                assert!(top(&old) > high * 0.15 && top(&old) < top(&whole).max(2.0), "{shape} : {} / {}", top(&old), top(&whole));
                assert!(old.idx.len() / 3 < 90_000, "{shape} : {}", old.idx.len() / 3);
            }
        }
    }

    #[test]
    fn what_hangs_on_nothing_falls() {
        let mut out = Model::default();
        // Un mur, un linteau posé dessus, et un toit resté en l'air.
        for (low, high) in [(0.0, 1.0), (1.03, 1.2), (1.6, 1.9)] {
            let first = out.pos.len() as u32;
            out.pos.extend([[0.0, low, 0.0], [1.0, low, 0.0], [0.5, high, 0.0]]);
            out.idx.extend([first, first + 1, first + 2]);
        }
        let mut inner = vec![2, 1, 0, 8, 7, 6];
        settle(&mut out, &mut inner);
        assert_eq!((out.idx, inner), (vec![0, 1, 2, 3, 4, 5], vec![2, 1, 0]));
    }

    #[test]
    fn a_slab_looks_up() {
        for (seed, paved) in [(0, false), (1, true), (2, false)] {
            let one = slab(seed, paved);
            let up = one.faces().map(|[a, b, c]| (b - a).cross(c - a)).filter(|n| n.normalize().y > 0.9).count();
            assert!(up > 3, "{up}");
            assert!(one.faces().all(|[a, b, c]| (b - a).cross(c - a).normalize().y > -0.1));
        }
    }
}
