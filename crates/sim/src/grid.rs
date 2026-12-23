pub const HEX: i32 = 1024;
pub const STEP_X: i32 = 1774;
pub const HALF_X: i32 = 887;
pub const STEP_Z: i32 = 1536;

const EVEN: [(i32, i32); 6] = [(1, 0), (0, -1), (-1, -1), (-1, 0), (-1, 1), (0, 1)];
const ODD: [(i32, i32); 6] = [(1, 0), (1, -1), (0, -1), (-1, 0), (0, 1), (1, 1)];
const NOWHERE: u32 = u32::MAX;

fn round_div(a: i32, b: i32) -> i32 {
    (2 * a + b).div_euclid(2 * b)
}

/// Hexagones pointe en haut, rangés ligne par ligne. Toutes les longueurs sont entières : un rayon vaut `HEX`.
#[derive(Clone)]
pub struct Grid {
    pub w: i32,
    pub h: i32,
    near: Vec<[u32; 6]>,
}

impl Grid {
    pub fn new(w: i32, h: i32) -> Self {
        let mut grid = Self { w, h, near: Vec::new() };
        let sides = |i| {
            let (c, r) = grid.place(i);
            let off = if r & 1 == 1 { ODD } else { EVEN };
            off.map(|(dc, dr)| grid.index(c + dc, r + dr).map_or(NOWHERE, |i| i as u32))
        };
        let near = (0..grid.len()).map(sides).collect();
        grid.near = near;
        grid
    }

    pub fn len(&self) -> usize {
        (self.w * self.h) as usize
    }

    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    pub fn place(&self, i: usize) -> (i32, i32) {
        (i as i32 % self.w, i as i32 / self.w)
    }

    pub fn index(&self, c: i32, r: i32) -> Option<usize> {
        (c >= 0 && r >= 0 && c < self.w && r < self.h).then(|| (r * self.w + c) as usize)
    }

    pub fn center(&self, i: usize) -> (i32, i32) {
        let (c, r) = self.place(i);
        (c * STEP_X + (r & 1) * HALF_X, r * STEP_Z)
    }

    pub fn span(&self) -> (i32, i32) {
        ((self.w - 1) * STEP_X + HALF_X, (self.h - 1) * STEP_Z)
    }

    /// Les voisines, dans l'ordre est, nord-est, nord-ouest, ouest, sud-ouest, sud-est.
    pub fn sides(&self, i: usize) -> [Option<usize>; 6] {
        self.near[i].map(|j| (j != NOWHERE).then_some(j as usize))
    }

    pub fn near(&self, i: usize) -> impl Iterator<Item = usize> + '_ {
        self.near[i].iter().filter(|j| **j != NOWHERE).map(|j| *j as usize)
    }

    pub fn cell_at(&self, x: i32, z: i32) -> Option<usize> {
        let r0 = round_div(z, STEP_Z);
        let mut best = (i64::MAX, None);
        for r in r0 - 1..=r0 + 1 {
            let shift = (r & 1) * HALF_X;
            let c = round_div(x - shift, STEP_X);
            let dx = i64::from(x - shift - c * STEP_X);
            let dz = i64::from(z - r * STEP_Z);
            let d = dx * dx + dz * dz;
            if d < best.0 {
                best = (d, self.index(c, r));
            }
        }
        best.1
    }

    pub fn distance(&self, a: usize, b: usize) -> i32 {
        let ((ac, ar), (bc, br)) = (self.place(a), self.place(b));
        let aq = ac - ((ar - (ar & 1)) >> 1);
        let bq = bc - ((br - (br & 1)) >> 1);
        let (dq, dr) = (aq - bq, ar - br);
        dq.abs().max(dr.abs()).max((dq + dr).abs())
    }

    /// Les cases à cette distance ou moins, de la plus proche à la plus lointaine.
    pub fn within(&self, center: usize, radius: i32) -> Vec<usize> {
        let mut out = vec![center];
        let mut from = 0;
        for _ in 0..radius {
            let to = out.len();
            for i in from..to {
                for j in self.near(out[i]) {
                    if !out.contains(&j) {
                        out.push(j);
                    }
                }
            }
            from = to;
        }
        out
    }
}
