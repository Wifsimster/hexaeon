use crate::grid::Grid;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Water {
    Land,
    Ocean,
    River,
    Ford,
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
}

impl Deposit {
    pub const ALL: [Self; 7] = [Self::Berries, Self::Stone, Self::Ore, Self::Coal, Self::Oil, Self::Uranium, Self::Crystal];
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
    pub blocked: Vec<bool>,
    /// Les passages fermés par un bâtiment, un bit par côté. Six : on ne peut pas se tenir au milieu de la case.
    pub walls: Vec<u8>,
}

/// Tous les côtés fermés.
pub const SHUT: u8 = 0x3f;

impl Terrain {
    pub fn walkable(&self, i: usize) -> bool {
        matches!(self.water[i], Water::Land | Water::Ford)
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
            (Water::Ford, _) => 18,
            (_, true) => 16,
            _ => 10,
        };
        base + if self.level[from] == self.level[to] { 0 } else { 4 }
    }

    /// Ce qu'il en coûte d'aller de chaque case jusqu'à la plus proche de celles-ci. `FAR` : impossible.
    pub fn flow_to(&self, targets: &[usize]) -> Vec<i32> {
        let mut dist = vec![FAR; self.grid.len()];
        let mut buckets: Vec<Vec<usize>> = vec![Vec::new(); RING];
        for &target in targets.iter().filter(|&&t| self.walkable(t)) {
            dist[target] = 0;
            buckets[0].push(target);
        }
        let mut open = buckets[0].len();
        let mut d = 0;
        while open > 0 {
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
}
