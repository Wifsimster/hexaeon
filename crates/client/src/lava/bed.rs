//! Le lit d'une coulée : une langue qui serpente du cratère à la dernière case, et rien d'un hexagone.
//!
//! Il se mesure une fois. Ensuite, quelques nombres disent où en est la lave, et les shaders refont le même calcul : voir
//! `melt` dans `common.wesl`.

use bevy::asset::RenderAssetUsages;
use bevy::mesh::{Indices, PrimitiveTopology};
use bevy::prelude::*;
use sim::GameMap;

use crate::land::lies;
use crate::relief::{CROWN, FINE, Relief, place, smooth, value};

/// Le milieu est noté tant de fois par case, depuis celui du cratère, une demi-case avant le bord de la première.
const NOTES: usize = 8;
const FIRST: f32 = -0.5;
/// De combien la langue dépasse le milieu de la dernière case, en cases.
const TIP: f32 = 0.9;
/// D'une case à la suivante, en rayons.
pub const STRIDE: f32 = 1.732;
/// Un carreau de la nappe.
const CELL: f32 = 0.1;
/// La demi-largeur : dans une ravine, puis étalée sur le plat ; et ce qu'il en faut autour du milieu d'une case.
const NARROW: f32 = 0.66;
const WIDE: f32 = 1.22;
const HELD: f32 = 0.4;
/// Son épaisseur : là où elle dévale, puis là où elle s'étale.
const THIN: f32 = 0.2;
const THICK: f32 = 0.34;
/// Le lac déborde : jusqu'où il va dans la couronne.
const CUP: f32 = 1.02 * CROWN;
/// Jusqu'où, au-delà de son bord, le sol s'en ressent.
pub const REACHES: f32 = 2.2;

/// Un endroit, vu de la coulée.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Near {
    /// Où il est le long du courant, en cases depuis le bord du cratère ; de combien à côté du milieu, à droite en positif ; à
    /// quelle distance du bord, dedans en positif ; et la demi-largeur, là.
    pub along: f32,
    pub across: f32,
    pub edge: f32,
    pub half: f32,
}

pub struct Bed {
    pub crater: Vec2,
    path: Vec<Vec2>,
    /// La demi-largeur à gauche et à droite.
    half: Vec<[f32; 2]>,
    /// À quel point elle dévale.
    steep: Vec<f32>,
    pub area: Rect,
}

/// Une liste adoucie, ses deux bouts fixés.
fn ease<T: Copy>(all: &mut [T], rounds: usize, mean: impl Fn(T, T, T) -> T) {
    for _ in 0..rounds {
        let was = all.to_vec();
        for k in 1..all.len().saturating_sub(1) {
            all[k] = mean(was[k - 1], was[k], was[k + 1]);
        }
    }
}

fn soft(a: f32, b: f32, c: f32) -> f32 {
    (a + b * 2.0 + c) / 4.0
}

fn turned(a: Vec2, b: Vec2) -> Vec2 {
    (b - a).normalize_or(Vec2::Y)
}

impl Bed {
    pub fn new(map: &GameMap, relief: &Relief, crater: usize, cells: &[usize]) -> Self {
        let middle = |i: usize| {
            let (x, z) = map.terrain.grid.center(i);
            place(map, x, z)
        };
        let middles: Vec<Vec2> = cells.iter().map(|&c| middle(c)).collect();
        let crater = middle(crater);
        let mut marks: Vec<Vec2> = [crater].into_iter().chain(middles.iter().copied()).collect();
        let last = marks[marks.len() - 1];
        let out = turned(marks[marks.len().saturating_sub(2)], last);
        marks.extend([last + out * STRIDE * 0.5, last + out * STRIDE]);
        // Pas de zigzags d'une case à l'autre ; puis une courbe qui passe près de chacune.
        ease(&mut marks, 1, |a, b, c| (a + b * 2.0 + c) / 4.0);
        let spline = |t: f32| {
            let (k, f) = (t as usize, t.fract());
            let at = |k: usize| marks[k.clamp(1, marks.len()) - 1];
            let [a, b, c, d] = [at(k), at(k + 1), at(k + 2), at(k + 3)];
            let (f2, f3) = (f * f, f * f * f);
            (a * (1.0 - f).powi(3) + b * (3.0 * f3 - 6.0 * f2 + 4.0) + c * (3.0 * (f + f2 - f3) + 1.0) + d * f3) / 6.0
        };
        let count = ((cells.len() as f32 - 0.5 + TIP - FIRST) * NOTES as f32) as usize + 1;
        // Après la dernière case, les deux marques de plus sont deux fois plus serrées.
        let long = cells.len() as f32;
        let mut path: Vec<Vec2> = (0..count)
            .map(|k| k as f32 / NOTES as f32)
            .map(|t| spline(if t > long { long + (t - long) * 2.0 } else { t }))
            .collect();
        path[0] = crater;
        // Elle cherche les creux, et serpente un peu là où il n'y en a pas.
        let far = |k: usize| smooth(1.0, 2.2, k as f32 / NOTES as f32) * smooth(0.0, 6.0, (count - 1 - k) as f32);
        let seed = cells.iter().fold(7, |h: u32, &c| h.wrapping_mul(31).wrapping_add(c as u32)) % 9973;
        for round in 0..3 {
            let way = |k: usize| turned(path[k.saturating_sub(2)], path[(k + 2).min(count - 1)]).perp();
            let mut aside: Vec<f32> = (0..count)
                .map(|k| {
                    let (p, side) = (path[k], way(k));
                    let lean = relief.height(p + side * 0.55) - relief.height(p - side * 0.55);
                    let bend =
                        if round == 0 { (value(vec2(k as f32 / NOTES as f32 * 0.62, 3.7), seed) - 0.5) * 0.62 } else { 0.0 };
                    ((-lean * 0.22).clamp(-0.14, 0.14) + bend) * far(k)
                })
                .collect();
            ease(&mut aside, 10, soft);
            path = (0..count).map(|k| path[k] + way(k) * aside[k]).collect();
        }
        ease(&mut path, 6, |a, b, c| (a + b * 2.0 + c) / 4.0);

        // Là où elle dévale, elle est mince et étroite ; là où elle s'arrête, elle s'étale jusqu'à ce que le sol la retienne.
        let ways: Vec<Vec2> = (0..count).map(|k| turned(path[k.saturating_sub(1)], path[(k + 1).min(count - 1)])).collect();
        let mut steep: Vec<f32> = (0..count)
            .map(|k| {
                let (a, b) = (path[k.saturating_sub(4)], path[(k + 4).min(count - 1)]);
                smooth(0.08, 0.7, (relief.height(a) - relief.height(b)) / a.distance(b).max(0.1))
            })
            .collect();
        ease(&mut steep, 8, soft);
        let most: Vec<f32> = steep.iter().map(|s| WIDE.lerp(0.86, *s)).collect();
        // Elle ne prend le milieu d'aucune autre case : ce qui y pousse n'a rien.
        let grid = &map.terrain.grid;
        let beside = |c: usize| grid.near(c).filter(|n| !cells.contains(n)).map(middle).filter(|p| p.distance(crater) > 0.5);
        let others: Vec<Vec2> = cells.iter().flat_map(|&c| beside(c)).collect();
        let room = |k: usize, side: f32| {
            let there = others.iter().map(|q| *q - path[k]).filter(|to| to.dot(ways[k].perp()) * side > 0.0);
            there.map(|to| to.length() - HELD).fold(WIDE, f32::min)
        };
        let mut half: Vec<[f32; 2]> = (0..count)
            .map(|k| {
                [-1.0, 1.0].map(|side| {
                    let (p, way) = (path[k], ways[k].perp() * side);
                    let held = |far: &f32| relief.height(p + way * *far) > relief.height(p) + 0.3;
                    let free = (1..=12).map(|n| n as f32 * 0.12).find(held).unwrap_or(1.5);
                    let wave = (value(vec2(k as f32 / NOTES as f32 * 0.9, 11.0 + side * 5.0), seed) - 0.5) * 0.44;
                    (free.min(most[k]) + wave).clamp(NARROW, WIDE).min(room(k, side))
                })
            })
            .collect();
        ease(&mut half, 6, |a, b, c| [0, 1].map(|n| soft(a[n], b[n], c[n])));
        for (k, one) in half.iter_mut().enumerate() {
            *one = [one[0].min(room(k, -1.0)), one[1].min(room(k, 1.0))];
        }
        // Elle prend toujours le milieu de chaque case : c'est ce que dit la règle.
        for middle in &middles {
            let near = (0..count).min_by(|a, b| path[*a].distance(*middle).total_cmp(&path[*b].distance(*middle))).unwrap_or(0);
            let off = (*middle - path[near]).dot(ways[near].perp());
            for (k, one) in half.iter_mut().enumerate() {
                let here = (off.abs() + HELD) * smooth(9.0, 2.0, (k as f32 - near as f32).abs());
                let side = usize::from(off > 0.0);
                one[side] = one[side].max(here);
            }
        }
        let area = path.iter().fold(Rect::from_center_half_size(crater, Vec2::splat(CUP)), |area, p| area.union_point(*p));
        let area = area.inflate(WIDE + 0.3);
        Self { crater, path, half, steep, area }
    }

    /// Ce qu'une liste vaut à cet endroit du courant.
    fn read<T>(&self, along: f32, mix: impl Fn(usize, usize, f32) -> T) -> T {
        let t = ((along - FIRST) * NOTES as f32).clamp(0.0, self.path.len() as f32 - 1.001);
        mix(t as usize, t as usize + 1, t.fract())
    }

    /// Un endroit du courant, et de quel côté il coule. `side` : de -1, le bord gauche, à 1, le bord droit.
    pub fn stream(&self, along: f32, side: f32) -> (Vec2, Vec2) {
        let on = self.read(along, |a, b, f| self.path[a].lerp(self.path[b], f));
        let way = self.read(along, |a, b, _| turned(self.path[a.saturating_sub(1)], self.path[(b + 1).min(self.path.len() - 1)]));
        let [left, right] = self.wide(along);
        (on + way.perp() * if side < 0.0 { side * left } else { side * right }, way)
    }

    fn wide(&self, along: f32) -> [f32; 2] {
        self.read(along, |a, b, f| [0, 1].map(|n| self.half[a][n].lerp(self.half[b][n], f)))
    }

    /// Où est ce point pour la coulée. Rien s'il en est loin.
    pub fn near(&self, p: Vec2) -> Option<Near> {
        let last = self.path.len() - 1;
        let far = self.path.iter().step_by(NOTES).chain([&self.path[last]]).map(|q| q.distance(p)).fold(f32::MAX, f32::min);
        if far > WIDE + REACHES + STRIDE {
            return None;
        }
        let leg = |k: usize| {
            let (a, way) = (self.path[k], self.path[k + 1] - self.path[k]);
            let part = ((p - a).dot(way) / way.length_squared().max(1e-6)).clamp(0.0, 1.0);
            (a.lerp(self.path[k + 1], part).distance_squared(p), k as f32 + part, way)
        };
        let (off, _, way) = (0..last).map(leg).min_by(|a, b| a.0.total_cmp(&b.0))?;
        // Au creux d'un coude, plusieurs endroits se valent : on passe en douceur de l'un à l'autre.
        let (sum, weight) = (0..last).map(leg).fold((0.0, 0.0), |(sum, weight), (d, at, _)| {
            let w = (-(d - off) / 0.16).exp();
            (sum + at * w, weight + w)
        });
        let along = FIRST + sum / weight / NOTES as f32;
        let on = self.read(along, |a, b, f| self.path[a].lerp(self.path[b], f));
        let across = off.sqrt() * if (p - on).dot(way.perp()) < 0.0 { -1.0 } else { 1.0 };
        let [left, right] = self.wide(along);
        let half = left.lerp(right, smooth(-0.4, 0.4, across));
        // Ses bords mordillent, par lobes.
        let frays = (value(p * 1.05, 61) - 0.5) * 0.3 + (value(p * 2.6, 62) - 0.5) * 0.13;
        Some(Near { along, across, edge: half - across.abs() + frays, half })
    }

    /// À quel point ce point est du lac, qui déborde.
    fn cup(&self, p: Vec2) -> f32 {
        smooth(CUP + 0.28, CUP - 0.1, p.distance(self.crater) + (value(p * 2.0, 63) - 0.5) * 0.12)
    }

    /// Son épaisseur ici, à l'arrêt : elle comble les creux, et laisse voir les bosses.
    fn thick(&self, relief: &Relief, p: Vec2, along: f32, ground: f32) -> f32 {
        let around = (0..8).map(|k| relief.height(p + Vec2::from_angle(k as f32 * 0.785) * 0.42)).sum::<f32>() / 8.0;
        let steep = self.read(along, |a, b, f| self.steep[a].lerp(self.steep[b], f));
        let all = THICK.lerp(THIN, steep) + (around - ground).clamp(-0.1, 0.3);
        // Au bord de l'eau, elle bâtit une petite langue de roche.
        let wet = (0.11 - ground - all).max(0.0) * smooth(-1.15, -0.35, relief.shore(p));
        all + wet
    }

    /// Ce qu'en lisent les shaders : où l'on est le long du courant ; de quelle coulée il s'agit, et sa demi-largeur ; la distance
    /// au bord ; de combien l'on est à côté du milieu.
    pub fn texel(&self, p: Vec2, rank: usize) -> Option<[f32; 4]> {
        let Near { along, across, edge, half } = self.near(p)?;
        Some([along, rank as f32 * 8.0 + half, edge.max(-REACHES - 1.0), across])
    }

    /// La nappe. Tout y est écrit d'avance : sa hauteur dépend de l'instant, le shader la trouve.
    pub fn sheet(&self, relief: &Relief) -> Option<Mesh> {
        let (low, high) = ((self.area.min / CELL).ceil().as_ivec2(), (self.area.max / CELL).floor().as_ivec2());
        let size = (high - low + 1).max(IVec2::ZERO);
        let spot = |k: usize| (low + IVec2::new(k as i32 % size.x, k as i32 / size.x)).as_vec2() * CELL;
        let all: Vec<Option<(Near, f32)>> = (0..(size.x * size.y) as usize)
            .map(|k| {
                let p = spot(k);
                let mut near = self.near(p)?;
                let cup = self.cup(p);
                near.edge = near.edge.max((CUP + 0.1 - p.distance(self.crater)) * smooth(0.0, 0.3, cup)).max(-0.9);
                Some((near, cup))
            })
            .collect();
        let edge = |k: usize| all[k].map_or(-0.9, |(near, _)| near.edge);
        let row = size.x as usize;
        let mut rank = vec![u32::MAX; all.len()];
        let mut idx = Vec::new();
        let (mut pos, mut nrm, mut uv, mut rim, mut own, mut way) = (vec![], vec![], vec![], vec![], vec![], vec![]);
        for (i, j) in (1..size.y as usize - 2).flat_map(|j| (1..row - 2).map(move |i| (i, j))) {
            let k = j * row + i;
            let corners = [k, k + row, k + 1, k + row + 1];
            if !corners.iter().any(|&c| edge(c) > -0.02) || corners.iter().any(|&c| all[c].is_none()) {
                continue;
            }
            let [a, b, c, d] = corners.map(|c| {
                if rank[c] == u32::MAX
                    && let Some((near, cup)) = all[c]
                {
                    rank[c] = pos.len() as u32;
                    let p = spot(c);
                    let y = lies(relief, p);
                    // Vers le milieu, et vers l'aval.
                    let slope = vec2(edge(c + 1) - edge(c - 1), edge(c + row) - edge(c - row)) / (2.0 * CELL);
                    let down = self.stream(near.along, 0.0).1;
                    pos.push([p.x, y, p.y]);
                    nrm.push(relief.normal(p).to_array());
                    uv.push([near.along, near.across]);
                    rim.push([near.edge, near.half]);
                    own.push([self.thick(relief, p, near.along, y), cup, smooth(0.06, -0.08, y), relief.lip()]);
                    way.push([slope.x, slope.y, down.x, down.y]);
                }
                rank[c]
            });
            idx.extend([a, b, c, c, b, d]);
        }
        (!pos.is_empty()).then(|| {
            Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::RENDER_WORLD)
                .with_inserted_attribute(Mesh::ATTRIBUTE_POSITION, pos)
                .with_inserted_attribute(Mesh::ATTRIBUTE_NORMAL, nrm)
                .with_inserted_attribute(Mesh::ATTRIBUTE_UV_0, uv)
                .with_inserted_attribute(Mesh::ATTRIBUTE_UV_1, rim)
                .with_inserted_attribute(Mesh::ATTRIBUTE_TANGENT, own)
                .with_inserted_attribute(Mesh::ATTRIBUTE_COLOR, way)
                .with_inserted_indices(Indices::U32(idx))
        })
    }
}

/// La carte de toutes les coulées, et où elle est : son premier coin, puis une unité dans cette carte. Voir `lava_at`.
pub fn lay(beds: &[&Bed]) -> (Vec<[f32; 4]>, UVec2, Vec4) {
    let area = beds.iter().fold(Rect::EMPTY, |area, bed| area.union(bed.area)).inflate(REACHES);
    let size = (area.size() * FINE).ceil().max(Vec2::ONE);
    let texel = |k: u32| {
        let p = area.min + (uvec2(k % size.x as u32, k / size.x as u32).as_vec2() + 0.5) / FINE;
        let all = beds.iter().enumerate().filter_map(|(rank, bed)| bed.texel(p, rank));
        all.max_by(|a, b| a[2].total_cmp(&b[2])).unwrap_or([0.0, 0.0, -REACHES - 1.0, 0.0])
    };
    let data = (0..size.x as u32 * size.y as u32).map(texel).collect();
    (data, size.as_uvec2(), vec4(area.min.x, area.min.y, FINE / size.x, FINE / size.y))
}

#[cfg(test)]
mod tests {
    use super::*;
    use sim::terrain::Water;
    use sim::{MapSize, Setup};

    /// Des coulées de toutes les longueurs, sur des îles de toutes les tailles : elles descendent d'un cratère, jusqu'à l'eau.
    fn flows() -> Vec<(GameMap, usize, Vec<usize>)> {
        let sizes = [MapSize::Small, MapSize::Medium, MapSize::Large];
        let maps = (0..24).map(|k| GameMap::generate(&Setup::new(format!("ILE{k}"), sizes[k % 3], 2)));
        let falls = |map: GameMap| {
            let t = &map.terrain;
            let crater = *t.craters.first()?;
            let (mut path, mut at) = (vec![], crater);
            while path.len() < 14 && !matches!(t.water[at], Water::Ocean | Water::River) {
                let far = |c: usize| t.grid.distance(crater, c);
                let next = t.grid.near(at).filter(|&c| far(c) >= far(at).max(1) && !path.contains(&c));
                at = next.min_by_key(|&c| (t.level[c], u32::MAX - far(c) as u32, c))?;
                path.push(at);
            }
            (path.len() > 1).then_some((map, crater, path))
        };
        maps.filter_map(falls).collect()
    }

    fn beds() -> Vec<(GameMap, Relief, Bed, Vec<usize>)> {
        let bed = |(map, crater, path): (GameMap, usize, Vec<usize>)| {
            let relief = Relief::new(&map);
            let bed = Bed::new(&map, &relief, crater, &path);
            (map, relief, bed, path)
        };
        flows().into_iter().map(bed).collect()
    }

    #[test]
    fn a_flow_takes_its_cells_and_no_other() {
        let (mut taken, mut spared) = (0, 0);
        for (map, _, bed, path) in beds() {
            let (seed, t) = (&map.setup.seed, &map.terrain);
            let middle = |c: usize| {
                let (x, z) = t.grid.center(c);
                place(&map, x, z)
            };
            for (k, &c) in path.iter().enumerate() {
                let near = bed.near(middle(c)).unwrap();
                assert!(near.edge > 0.0, "{seed} : la case {k} n'est pas prise, {near:?}");
                assert!((near.along - k as f32 - 0.5).abs() < 0.8, "{seed} : la case {k} est ailleurs, {near:?}");
                taken += 1;
                for n in t.grid.near(c).filter(|n| !path.contains(n) && middle(*n).distance(bed.crater) > 0.5) {
                    // Son front s'arrête au bord de la dernière case.
                    let near = bed.near(middle(n));
                    assert!(
                        near.is_none_or(|n| n.edge < 0.0 || n.along > path.len() as f32),
                        "{seed} : une voisine de la case {k} est prise, {near:?}"
                    );
                    spared += 1;
                }
            }
        }
        assert!(taken > 40 && spared > 100, "{taken} cases prises, {spared} épargnées");
    }

    #[test]
    fn its_bed_never_breaks() {
        let mut seen = 0;
        for (map, relief, bed, path) in beds() {
            let seed = &map.setup.seed;
            let long = path.len() as f32;
            let steps = (0..(long * 20.0) as u32).map(|k| k as f32 / 20.0);
            for along in steps {
                let ((a, way), (b, on)) = (bed.stream(along, 0.0), bed.stream(along + 0.05, 0.0));
                assert!(a.distance(b) < 0.2, "{seed} : elle saute à {along}");
                assert!(way.dot(on) > 0.7, "{seed} : elle se casse à {along}");
                let near = bed.near(a).unwrap();
                assert!((near.along - along).abs() < 0.45, "{seed} : {along} se lit {}", near.along);
                let [left, right] = bed.wide(along);
                assert!(left.min(right) > 0.25 && left.max(right) < 1.7, "{seed} : large de {left} et {right} à {along}");
                // D'un point de la carte à l'autre, le courant ne saute pas, là où la lave passe.
                for side in [-0.9, -0.5, 0.5, 0.9] {
                    let p = bed.stream(along, side).0;
                    let [here, there] = [p, p + vec2(0.7, 0.7) / FINE].map(|p| bed.near(p).unwrap());
                    assert!((here.along - there.along).abs() < 0.9, "{seed} : le courant saute à {along}, {side}");
                    seen += 1;
                }
            }
            let mesh = bed.sheet(&relief).unwrap();
            assert!(mesh.count_vertices() > 100, "{seed} : pas de nappe");
        }
        assert!(seen > 5_000, "{seen}");
    }

    #[test]
    fn the_map_says_which_flow_it_is() {
        let all = beds();
        let two: Vec<&Bed> = all.iter().take(2).map(|b| &b.2).collect();
        let (data, size, place) = lay(&two[..1]);
        assert_eq!(data.len(), (size.x * size.y) as usize);
        let mut inside = 0;
        for along in 0..all[0].3.len() {
            let p = two[0].stream(along as f32, 0.0).0;
            let at = ((p - place.xy()) * place.zw() * size.as_vec2()).as_uvec2();
            let [_, own, edge, _] = data[(at.y * size.x + at.x) as usize];
            assert!(edge > 0.0 && own < 8.0);
            inside += 1;
        }
        assert!(inside > 1);
        let p = two[1].stream(1.0, 0.0).0;
        assert_eq!((two[1].texel(p, 2).unwrap()[1] / 8.0) as u32, 2);
    }
}
