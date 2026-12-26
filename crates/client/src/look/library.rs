//! Les modèles fabriqués par `tools/models`, et de quoi en assembler plusieurs en un seul.

use std::borrow::Cow;
use std::collections::HashMap;
use std::sync::OnceLock;

use bevy::asset::RenderAssetUsages;
use bevy::mesh::{Indices, MeshTag, PrimitiveTopology};
use bevy::prelude::*;
use sim::Biome;

use super::{Paint, Paints};
use crate::dam;
use crate::settings::option;

/// Une tuile de Petit Peuple, en rayons.
pub const SIZE: f32 = 1.4;

#[derive(Clone, Default)]
pub struct Model {
    pub(super) pos: Vec<[f32; 3]>,
    pub(super) nrm: Vec<[f32; 3]>,
    /// Couleur sRGB, puis l'ouverture vers le ciel.
    pub(super) col: Vec<[u8; 4]>,
    /// Balancement au vent, neige, lueur, teinte.
    pub(super) mat: Vec<[u8; 4]>,
    pub(super) idx: Vec<u32>,
}

/// La couleur d'un sommet blanc, une fois teinté.
fn dyed(c: [u8; 4], tint: u32) -> [u8; 4] {
    let [_, r, g, b] = tint.to_be_bytes();
    let k = |a: u8, b: u8| {
        let lin = |v: u8| Srgba::gamma_function(f32::from(v) / 255.0);
        (Srgba::gamma_function_inverse(lin(a) * lin(b)) * 255.0).round() as u8
    };
    [k(c[0], r), k(c[1], g), k(c[2], b), c[3]]
}

impl Model {
    /// La hauteur de son point le plus bas.
    pub fn low(&self) -> f32 {
        self.pos.iter().map(|p| p[1]).fold(f32::MAX, f32::min)
    }

    /// Ajoute une pièce. `dye` fixe la première teinte ; sans elle, c'est l'étiquette de l'instance qui la donne.
    pub fn add(&mut self, part: &Model, at: Transform, dye: Option<u32>) {
        let first = self.pos.len() as u32;
        self.pos.extend(part.pos.iter().map(|p| at.transform_point(Vec3::from(*p)).to_array()));
        self.nrm.extend(part.nrm.iter().map(|n| (at.rotation * (Vec3::from(*n) / at.scale)).normalize_or(Vec3::Y).to_array()));
        for (c, m) in part.col.iter().zip(&part.mat) {
            // 127 : la première teinte ; 254 : la seconde.
            let first_tint = (64..191).contains(&m[3]);
            match dye {
                Some(tint) if first_tint => {
                    self.col.push(dyed(*c, tint));
                    self.mat.push([m[0], m[1], m[2], 0]);
                }
                _ => {
                    self.col.push(*c);
                    self.mat.push(*m);
                }
            }
        }
        self.idx.extend(part.idx.iter().map(|i| i + first));
    }

    /// Aplatit tout ce qui descend plus bas.
    pub fn trim(&mut self, floor: f32) {
        self.pos.iter_mut().for_each(|p| p[1] = p[1].max(floor));
    }

    /// Déplace chacun de ses points : pour épouser un relief, ou tenir dans un cadre.
    pub fn bend(&mut self, to: impl Fn(Vec3) -> Vec3) {
        self.pos.iter_mut().for_each(|p| *p = to(Vec3::from(*p)).into());
    }

    /// Les points de sa surface.
    pub fn points(&self) -> impl Iterator<Item = Vec3> {
        self.pos.iter().copied().map(Vec3::from)
    }

    /// Ses triangles, dans l'ordre où ils se regardent.
    pub fn faces(&self) -> impl Iterator<Item = [Vec3; 3]> {
        self.idx.chunks_exact(3).map(|f| [f[0], f[1], f[2]].map(|i| Vec3::from(self.pos[i as usize])))
    }

    /// Ce qu'il en reste si l'on n'en garde que ces triangles.
    pub fn only(&self, keep: impl Fn([Vec3; 3]) -> bool) -> Model {
        let (mut new, mut moved) = (Model::default(), HashMap::new());
        for (face, _) in self.idx.chunks_exact(3).zip(self.faces()).filter(|(_, at)| keep(*at)) {
            for &i in face {
                let next = new.pos.len() as u32;
                let to = *moved.entry(i).or_insert(next);
                if to == next {
                    let i = i as usize;
                    new.pos.push(self.pos[i]);
                    new.nrm.push(self.nrm[i]);
                    new.col.push(self.col[i]);
                    new.mat.push(self.mat[i]);
                }
                new.idx.push(to);
            }
        }
        new
    }

    /// Rien à dessiner : un point, pour ce qui n'est que le support de ses pièces.
    pub fn nothing() -> Self {
        Self {
            pos: vec![[0.0; 3]; 3],
            nrm: vec![[0.0, 1.0, 0.0]; 3],
            col: vec![[0; 4]; 3],
            mat: vec![[0; 4]; 3],
            idx: vec![0, 1, 2],
        }
    }

    pub fn mesh(&self) -> Mesh {
        let byte = |b: u8| f32::from(b) / 255.0;
        let pairs = |a: usize, b: usize| self.mat.iter().map(|m| [byte(m[a]), byte(m[b])]).collect::<Vec<_>>();
        Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD)
            .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, self.pos.clone())
            .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, self.nrm.clone())
            .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, pairs(0, 2))
            .with_inserted_attribute(Mesh::ATTRIBUTE_UV_1, pairs(3, 1))
            .with_inserted_attribute(Mesh::ATTRIBUTE_COLOR, self.col.iter().map(|c| c.map(byte)).collect::<Vec<_>>())
            .with_inserted_indices(Indices::U32(self.idx.clone()))
    }
}

/// Un modèle tel qu'il est dans le fichier, écrit par `tools/models/pack.ts`. Il se déplie quand on en a besoin.
struct Packed {
    count: usize,
    size: usize,
    body: Cow<'static, [u8]>,
    /// Déplié, s'il sert à en assembler d'autres.
    open: OnceLock<Model>,
}

/// Coupe en deux : ce qui se lit, et la suite.
fn cut<'a>(from: &mut &'a [u8], n: usize) -> &'a [u8] {
    let (a, b) = from.split_at(n);
    *from = b;
    a
}

/// Des nombres rangés par écarts, tous les octets faibles d'abord.
fn words(from: &mut &[u8], n: usize) -> Vec<u16> {
    let (low, high) = (cut(from, n), cut(from, n));
    let gaps = low.iter().zip(high).map(|(l, h)| u16::from_le_bytes([*l, *h])).map(|f| f >> 1 ^ (f & 1).wrapping_neg());
    gaps.scan(0u16, |was, gap| {
        *was = was.wrapping_add(gap);
        Some(*was)
    })
    .collect()
}

/// Quatre octets par sommet, rangés de même. Le dernier peut manquer.
fn quads(from: &mut &[u8], n: usize, wide: usize) -> Vec<[u8; 4]> {
    let mut all = vec![[0; 4]; n];
    for k in 0..wide {
        let mut was = 0u8;
        for (q, gap) in all.iter_mut().zip(cut(from, n)) {
            was = was.wrapping_add(*gap);
            q[k] = was;
        }
    }
    all
}

impl Packed {
    fn unpack(&self) -> Model {
        let body = miniz_oxide::inflate::decompress_to_vec_zlib(&self.body).expect("models.bin abîmé");
        let (mut from, n) = (&body[..], self.count);
        let [x, y, z] = [(); 3].map(|()| words(&mut from, n));
        let far = |v: u16| f32::from(v as i16) / 4096.0;
        let pos = (0..n).map(|i| [x[i], y[i], z[i]].map(far)).collect();
        let nrm = quads(&mut from, n, 3).iter().map(|q| [q[0], q[1], q[2]].map(|b| f32::from(b as i8) / 127.0)).collect();
        let (col, mat) = (quads(&mut from, n, 4), quads(&mut from, n, 4));
        let idx = words(&mut from, self.size).into_iter().map(u32::from).collect();
        Model { pos, nrm, col, mat, idx }
    }
}

/// Tous les modèles, par nom ; `nom~` est la version allégée.
#[derive(Resource)]
pub struct Library {
    models: HashMap<String, Packed>,
    meshes: HashMap<String, Handle<Mesh>>,
}

impl Library {
    fn read() -> HashMap<String, Packed> {
        // `--modeles fichier` : pour voir des modèles que l'on dessine, sans recompiler le jeu. Ils remplacent ceux du jeu.
        let other = option("--modeles").map(|f| std::fs::read(&f).unwrap_or_else(|e| panic!("{f} : {e}")));
        let ours = [
            &include_bytes!("../../models.bin")[..],
            include_bytes!("../../noel.bin"),
            include_bytes!("../../hire.bin"),
            include_bytes!("../../sea.bin"),
            include_bytes!("../../lamps.bin"),
            include_bytes!("../../giants.bin"),
            include_bytes!("../../legends.bin"),
            include_bytes!("../../dams.bin"),
        ];
        let ours = ours.map(Cow::Borrowed);
        let mut models = HashMap::new();
        ours.into_iter().chain(other.map(Cow::Owned)).for_each(|all| Self::open(all, &mut models));
        models
    }

    fn open(all: Cow<'static, [u8]>, models: &mut HashMap<String, Packed>) {
        let mut from = &all[..];
        while !from.is_empty() {
            let long = usize::from(cut(&mut from, 1)[0]);
            let name = String::from_utf8_lossy(cut(&mut from, long)).into_owned();
            let [count, size, body] =
                [(); 3].map(|()| cut(&mut from, 4).iter().rev().fold(0, |all, b| all << 8 | usize::from(*b)));
            let at = all.len() - from.len();
            cut(&mut from, body);
            // Ceux du jeu restent dans l'exécutable : rien n'est copié.
            let body = match &all {
                Cow::Borrowed(all) => Cow::Borrowed(&all[at..at + body]),
                Cow::Owned(all) => Cow::Owned(all[at..at + body].to_vec()),
            };
            models.insert(name, Packed { count, size, body, open: OnceLock::new() });
        }
    }

    fn packed(&self, name: &str) -> &Packed {
        self.models.get(name).unwrap_or_else(|| panic!("modèle inconnu : {name}"))
    }

    /// Un modèle qui sert à en assembler d'autres : il reste déplié.
    pub fn model(&self, name: &str) -> &Model {
        let packed = self.packed(name);
        packed.open.get_or_init(|| packed.unpack())
    }

    /// Un modèle à soi, dont on ne garde rien ici. Un barrage s'assemble de ses pièces.
    pub fn copy(&self, name: &str) -> Model {
        dam::portrait(self, name).unwrap_or_else(|| self.packed(name).unpack())
    }

    /// Les noms de tous les modèles, dans le désordre.
    pub fn names(&self) -> impl Iterator<Item = &str> {
        self.models.keys().map(String::as_str)
    }

    pub fn has(&self, name: &str) -> bool {
        self.models.contains_key(name) || dam::portrait(self, name).is_some()
    }

    pub fn mesh(&mut self, name: &str, meshes: &mut Assets<Mesh>) -> Handle<Mesh> {
        if let Some(m) = self.meshes.get(name) {
            return m.clone();
        }
        let m = meshes.add(self.copy(name).mesh());
        self.meshes.insert(name.into(), m.clone());
        m
    }

    /// Une forme que l'on assemble soi-même, gardée sous ce nom.
    pub fn built(&mut self, name: &str, meshes: &mut Assets<Mesh>, model: impl FnOnce(&Self) -> Model) -> Handle<Mesh> {
        if !self.meshes.contains_key(name) {
            let m = meshes.add(model(self).mesh());
            self.meshes.insert(name.into(), m);
        }
        self.meshes[name].clone()
    }
}

impl Default for Library {
    fn default() -> Self {
        Self { models: Self::read(), meshes: HashMap::new() }
    }
}

/// Deux teintes serrées dans une étiquette : le shader les déplie.
pub fn tag(a: u32, b: u32) -> MeshTag {
    let short = |c: u32| {
        let [_, r, g, b] = c.to_be_bytes().map(|v| f32::from(v) / 255.0);
        ((r * 31.0).round() as u32) << 11 | ((g * 63.0).round() as u32) << 5 | (b * 31.0).round() as u32
    };
    MeshTag::new(short(a) | short(b) << 16)
}

/// Tout ce qu'il faut pour dessiner un modèle, à l'échelle de l'île.
pub fn piece(paints: &Paints, mesh: Handle<Mesh>, a: u32, b: u32) -> (Mesh3d, MeshMaterial3d<Paint>, MeshTag) {
    debug_assert!(tag(0, b) != fragile(0), "la seconde teinte noire est celle de `fragile`");
    debug_assert!(*tag(0, b) >> 16 != GIANT, "cette seconde teinte est celle des géants");
    (Mesh3d(mesh), MeshMaterial3d(paints.thing.clone()), tag(a, b))
}

/// La teinte d'une fleur ou d'une fougère : au noir de la seconde, le shader reconnaît ce que les pas, la neige et la
/// suie effacent. Une bête ne la porte pas : l'hiver n'en laisserait que l'ombre.
pub fn fragile(a: u32) -> MeshTag {
    tag(a, 0)
}

/// La seconde teinte d'un géant : le shader lit alors dans la première son terrain, à quel point il dort (`rest`), et
/// combien ses yeux et sa lave luisent (`ember`), de 0 à 1.
const GIANT: u32 = 0xfffb;

pub fn giant(ground: Biome, rest: f32, ember: f32) -> MeshTag {
    let part = |v: f32| (v.clamp(0.0, 1.0) * 31.0).round() as u32;
    MeshTag::new(ground as u32 | part(rest) << 3 | part(ember) << 8 | GIANT << 16)
}

/// Un modèle fragile.
pub fn frail(paints: &Paints, mesh: Handle<Mesh>, a: u32) -> (Mesh3d, MeshMaterial3d<Paint>, MeshTag) {
    (Mesh3d(mesh), MeshMaterial3d(paints.thing.clone()), fragile(a))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_model_is_whole() {
        let all = Library::read();
        assert!(all.len() > 200);
        for (name, packed) in &all {
            let m = packed.unpack();
            assert!(!m.idx.is_empty(), "{name}");
            assert!(m.pos.iter().flatten().all(|v| v.is_finite()), "{name}");
            assert!(m.idx.iter().all(|i| (*i as usize) < m.pos.len()), "{name}");
            assert_eq!(m.idx.len() % 3, 0, "{name}");
        }
    }
}
