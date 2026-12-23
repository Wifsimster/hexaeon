pub struct Rng(u32);

impl Rng {
    pub fn new(seed: u32) -> Self {
        Self(seed)
    }

    pub fn draw(&mut self) -> u32 {
        self.0 = self.0.wrapping_add(0x6d2b_79f5);
        let mut t = (self.0 ^ (self.0 >> 15)).wrapping_mul(1 | self.0);
        t = t.wrapping_add((t ^ (t >> 7)).wrapping_mul(61 | t)) ^ t;
        t ^ (t >> 14)
    }

    pub fn below(&mut self, n: usize) -> usize {
        ((u64::from(self.draw()) * n as u64) >> 32) as usize
    }
}

pub const HASH: u32 = 0x811c_9dc5;

pub fn hash_text(text: &str) -> u32 {
    text.bytes().fold(HASH, |h, b| (h ^ u32::from(b)).wrapping_mul(0x0100_0193))
}

pub fn hash_int(h: u32, value: i32) -> u32 {
    let h = (h ^ value as u32).wrapping_mul(0x0100_0193);
    h ^ (h >> 15)
}

fn lattice(seed: u32, x: i32, y: i32) -> i64 {
    let mut h = seed ^ (x as u32).wrapping_mul(0x27d4_eb2d) ^ (y as u32).wrapping_mul(0x1656_67b1);
    h = (h ^ (h >> 15)).wrapping_mul(0x85eb_ca6b);
    h = (h ^ (h >> 13)).wrapping_mul(0xc2b2_ae35);
    i64::from((h ^ (h >> 16)) & 0xffff)
}

fn noise(seed: u32, x: i32, y: i32, period: i32) -> i64 {
    let (cx, cy) = (x.div_euclid(period), y.div_euclid(period));
    let ease = |v: i32| {
        let f = i64::from(v.rem_euclid(period)) * 1024 / i64::from(period);
        (f * f * (3072 - 2 * f)) >> 20
    };
    let (sx, sy) = (ease(x), ease(y));
    let (a, b) = (lattice(seed, cx, cy), lattice(seed, cx + 1, cy));
    let (c, d) = (lattice(seed, cx, cy + 1), lattice(seed, cx + 1, cy + 1));
    let top = a * 1024 + (b - a) * sx;
    let low = c * 1024 + (d - c) * sx;
    (top * 1024 + (low - top) * sy) >> 20
}

/// Un relief doux entre 0 et 65535, fait de plusieurs bruits de plus en plus fins.
pub fn fbm(seed: u32, x: i32, y: i32, period: i32, octaves: u32) -> i32 {
    let (mut sum, mut weight, mut amp, mut p) = (0i64, 0i64, 1i64 << octaves, period);
    for o in 0..octaves {
        sum += noise(seed.wrapping_add(o * 7919), x, y, p) * amp;
        weight += amp;
        amp >>= 1;
        p = (p >> 1).max(1);
    }
    (sum / weight) as i32
}

/// La distance entre deux points dont on connaît l'écart.
pub fn length(dx: i32, dz: i32) -> i32 {
    (i64::from(dx) * i64::from(dx) + i64::from(dz) * i64::from(dz)).isqrt() as i32
}

const COS: [i32; 24] = [
    1024, 989, 887, 724, 512, 265, 0, -265, -512, -724, -887, -989, -1024, -989, -887, -724, -512, -265, 0, 265, 512, 724, 887,
    989,
];

/// Un tour se fait en vingt-quatre pas ; le résultat est en 1024e.
pub fn cos(a: i32) -> i32 {
    COS[a.rem_euclid(24) as usize]
}

/// Le point à cette distance, dans cette direction.
pub fn around(x: i32, z: i32, a: i32, far: i32) -> (i32, i32) {
    (x + cos(a) * far / 1024, z + cos(a - 6) * far / 1024)
}
