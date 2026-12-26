use serde::{Deserialize, Serialize};

use crate::grid::Grid;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Water {
    Land,
    Ocean,
    River,
    Ford,
    /// Une rivière qu'un barrage a mise à sec : on y marche. Une île n'en a jamais en naissant : voir `dam`.
    Bed,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Hash)]
pub enum Deposit {
    None,
    Berries,
    Stone,
    Ore,
    Coal,
    Oil,
    Uranium,
    Crystal,
    /// La tourbe : le bois du marais.
    Peat,
}

impl Deposit {
    pub const ALL: [Self; 8] =
        [Self::Berries, Self::Stone, Self::Ore, Self::Coal, Self::Oil, Self::Uranium, Self::Crystal, Self::Peat];
}

/// Le terrain d'une case. Il change ce que l'on y trouve, et la façon dont on y bâtit : voir `docs/terrains.md`.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Debug, Default, Serialize, Deserialize)]
pub enum Biome {
    #[default]
    Meadow,
    Forest,
    Marsh,
    Mountain,
    Volcano,
    /// Le bord de mer, tout autour de l'île. On n'y naît pas.
    Coast,
}

impl Biome {
    pub const ALL: [Self; 6] = [Self::Meadow, Self::Forest, Self::Marsh, Self::Mountain, Self::Volcano, Self::Coast];
    /// Ceux où l'on peut naître.
    pub const INLAND: [Self; 5] = [Self::Meadow, Self::Forest, Self::Marsh, Self::Mountain, Self::Volcano];

    /// On y bâtit surtout en pierre.
    pub fn stony(self) -> bool {
        matches!(self, Self::Mountain | Self::Volcano)
    }
}

/// Le niveau d'un sommet : infranchissable. En dessous, 1 est la plage, 2 la plaine, 3 la colline.
pub const MOUNTAIN: u8 = 4;
pub const FAR: i32 = 0x3fff_ffff;

/// Plus que ne coûte jamais un pas d'une case à l'autre.
const RING: usize = 32;

#[derive(Clone)]
pub struct Terrain {
    pub grid: Grid,
    pub level: Vec<u8>,
    pub water: Vec<Water>,
    pub forest: Vec<bool>,
    pub deposit: Vec<Deposit>,
    pub biome: Vec<Biome>,
    /// Le milieu de chaque volcan.
    pub craters: Vec<usize>,
    /// De chaque case de rivière, gués compris, la suivante vers la mer. Les étangs n'en ont pas.
    pub down: Vec<Option<u32>>,
    /// Les plages et les bancs de sable que la mer couvre à marée haute.
    pub low: Vec<bool>,
    pub blocked: Vec<bool>,
    /// Les passages fermés par un bâtiment, un bit par côté. Six : on ne peut pas se tenir au milieu de la case.
    pub walls: Vec<u8>,
}

/// Tous les côtés fermés.
pub const SHUT: u8 = 0x3f;

impl Terrain {
    pub fn walkable(&self, i: usize) -> bool {
        matches!(self.water[i], Water::Land | Water::Ford | Water::Bed)
            && self.level[i] < MOUNTAIN
            && self.deposit[i] == Deposit::None
            && !self.blocked[i]
    }

    /// Passe-t-on à pied de l'une à sa voisine ? Deux niveaux d'écart font une falaise.
    pub fn linked(&self, a: usize, b: usize) -> bool {
        self.walkable(a) && self.walkable(b) && self.level[a].abs_diff(self.level[b]) <= 1
    }

    /// Les voisines où un chemin peut mener : ni falaise, ni bâtiment en travers.
    pub fn open(&self, i: usize) -> impl Iterator<Item = usize> + '_ {
        let sides = self.grid.sides(i).into_iter().enumerate();
        sides.filter_map(move |(k, j)| j.filter(|&j| self.walls[i] >> k & 1 == 0 && self.linked(i, j)))
    }

    fn cost(&self, from: usize, to: usize) -> i32 {
        let base = match (self.water[to], self.forest[to]) {
            (Water::Ford | Water::Bed, _) => 18,
            (_, true) => 16,
            _ if self.biome[to] == Biome::Marsh => 12,
            _ => 10,
        };
        base + if self.level[from] == self.level[to] { 0 } else { 4 }
    }

    /// Ce qu'il en coûte d'aller de chaque case jusqu'à la plus proche de celles-ci. `FAR` : impossible.
    pub fn flow_to(&self, targets: &[usize]) -> Vec<i32> {
        self.flow_within(targets, FAR)
    }

    /// Le même calcul, arrêté à cette distance.
    pub fn flow_within(&self, targets: &[usize], limit: i32) -> Vec<i32> {
        let mut dist = vec![FAR; self.grid.len()];
        let mut buckets: Vec<Vec<usize>> = vec![Vec::new(); RING];
        for &target in targets.iter().filter(|&&t| self.walkable(t)) {
            dist[target] = 0;
            buckets[0].push(target);
        }
        let mut open = buckets[0].len();
        let mut d = 0;
        while open > 0 && d <= limit {
            for i in std::mem::take(&mut buckets[d as usize % RING]) {
                open -= 1;
                if dist[i] != d {
                    continue;
                }
                for j in self.open(i) {
                    let next = d + self.cost(j, i);
                    if next < dist[j] {
                        dist[j] = next;
                        buckets[next as usize % RING].push(j);
                        open += 1;
                    }
                }
            }
            d += 1;
        }
        dist
    }

    /// Un numéro par région que l'on parcourt entièrement à pied ; zéro là où l'on ne marche pas.
    pub fn regions(&self) -> Vec<u32> {
        let mut label = vec![0; self.grid.len()];
        let mut id = 0;
        for s in 0..self.grid.len() {
            if label[s] != 0 || !self.walkable(s) || self.walls[s] == SHUT {
                continue;
            }
            id += 1;
            label[s] = id;
            let mut stack = vec![s];
            while let Some(i) = stack.pop() {
                for j in self.open(i) {
                    if label[j] == 0 {
                        label[j] = id;
                        stack.push(j);
                    }
                }
            }
        }
        label
    }

    /// Combien de cases de cette région restent d'un seul tenant avec ces murs-là.
    pub fn spread(&self, region: u32, regions: &[u32], walls: &[u8]) -> usize {
        let mut seen: Vec<bool> = (0..self.grid.len()).map(|i| regions[i] != region || walls[i] == SHUT).collect();
        let mut best = 0;
        for s in 0..seen.len() {
            if std::mem::replace(&mut seen[s], true) {
                continue;
            }
            let (mut count, mut stack) = (0, vec![s]);
            while let Some(i) = stack.pop() {
                count += 1;
                for (k, j) in self.grid.sides(i).into_iter().enumerate() {
                    if let Some(j) = j
                        && walls[i] >> k & 1 == 0
                        && !seen[j]
                        && self.linked(i, j)
                    {
                        seen[j] = true;
                        stack.push(j);
                    }
                }
            }
            best = best.max(count);
        }
        best
    }
}
