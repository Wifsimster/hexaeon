//! L'atelier des sons, repris de Sacripants : tout est calculé au démarrage, il n'y a aucun fichier audio.

use std::f32::consts::{FRAC_PI_2, PI, TAU};

pub const RATE: f32 = 44_100.0;

/// Un hasard toujours le même : un son ne change pas d'un démarrage à l'autre.
pub struct Dice(u32);

impl Dice {
    pub fn new(seed: u32) -> Self {
        Self(seed.wrapping_mul(0x9e37_79b9) | 1)
    }
    /// De 0 à 1.
    pub fn next(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        (self.0 >> 8) as f32 / (1 << 24) as f32
    }
    pub fn range(&mut self, from: f32, to: f32) -> f32 {
        from + (to - from) * self.next()
    }
}

#[derive(Clone, Copy, PartialEq)]
pub enum Wave {
    Sine,
    Tri,
    /// Une anche : le cor, la corne.
    Reed,
}

impl Wave {
    /// `p` : la phase, de 0 à 1.
    fn at(self, p: f32) -> f32 {
        let a = p * TAU;
        match self {
            Wave::Sine => a.sin(),
            Wave::Tri => 1.0 - 4.0 * (p - 0.5).abs(),
            Wave::Reed => {
                (a.sin() + 0.62 * (2.0 * a).sin() + 0.5 * (3.0 * a).sin() + 0.26 * (4.0 * a).sin() + 0.2 * (5.0 * a).sin()) * 0.45
            }
        }
    }
}

/// La fréquence d'une note MIDI.
pub fn hz(note: f32) -> f32 {
    440.0 * ((note - 69.0) / 12.0).exp2()
}

/// Un filtre à deux pôles : ce qu'il garde en bas, et au milieu.
#[derive(Clone, Copy, Default)]
struct Sieve {
    low: f32,
    band: f32,
}

impl Sieve {
    fn pass(&mut self, x: f32, hz: f32, q: f32) -> (f32, f32) {
        let f = (PI * hz.clamp(10.0, RATE * 0.22) / RATE).sin();
        // Deux passes : stable même dans l'aigu.
        for _ in 0..2 {
            self.low += f * self.band;
            let high = x - self.low - self.band / q;
            self.band += f * high;
        }
        (self.low, self.band)
    }
}

/// Enveloppes : `u` va de 0 à 1 sur la durée du son.
pub fn ping(u: f32) -> f32 {
    (1.0 - u) * (-4.5 * u).exp()
}
pub fn swell(u: f32) -> f32 {
    (PI * u).sin()
}
/// Naît doucement, tient, s'éteint doucement.
pub fn breath(u: f32) -> f32 {
    (u * 7.0).min(1.0) * ((1.0 - u) * 3.5).min(1.0)
}

pub struct Clip {
    pub data: Vec<f32>,
    dice: Dice,
}

impl Clip {
    pub fn new(seconds: f32, seed: u32) -> Self {
        Self { data: vec![0.0; (seconds * RATE) as usize], dice: Dice::new(seed) }
    }

    fn spread(&self, at: f32, seconds: f32) -> (usize, usize) {
        let from = ((at * RATE) as usize).min(self.data.len());
        (from, ((seconds * RATE) as usize).min(self.data.len() - from))
    }

    /// Une note : hauteur et force suivent `u`, de 0 à 1.
    pub fn tone(
        mut self,
        (at, seconds): (f32, f32),
        amp: f32,
        wave: Wave,
        pitch: impl Fn(f32) -> f32,
        shape: impl Fn(f32) -> f32,
    ) -> Self {
        let (from, n) = self.spread(at, seconds);
        let mut p = 0.0;
        for k in 0..n {
            let u = k as f32 / n as f32;
            p = (p + pitch(u) / RATE).fract();
            // Deux millièmes de seconde pour naître sans claquer.
            let soft = (k as f32 / (RATE * 0.002)).min(1.0) * ((n - k) as f32 / (RATE * 0.004)).min(1.0);
            self.data[from + k] += wave.at(p) * shape(u) * amp * soft;
        }
        self
    }

    /// Un souffle : du bruit passé au tamis autour de `band(u)` = (fréquence, finesse).
    pub fn hiss(
        mut self,
        (at, seconds): (f32, f32),
        amp: f32,
        band: impl Fn(f32) -> (f32, f32),
        shape: impl Fn(f32) -> f32,
    ) -> Self {
        let (from, n) = self.spread(at, seconds);
        let mut sieve = Sieve::default();
        for k in 0..n {
            let u = k as f32 / n as f32;
            let (hz, q) = band(u);
            let x = self.dice.next() * 2.0 - 1.0;
            let soft = (k as f32 / (RATE * 0.001)).min(1.0) * ((n - k) as f32 / (RATE * 0.004)).min(1.0);
            self.data[from + k] += sieve.pass(x, hz, q).1 * shape(u) * amp * soft;
        }
        self
    }

    /// Des grains de bruit semés au hasard : gravier, brindilles, écume.
    pub fn grains(mut self, (at, seconds): (f32, f32), amp: f32, count: usize, size: f32, hz: (f32, f32)) -> Self {
        for _ in 0..count {
            let when = at + self.dice.next() * seconds;
            let f = self.dice.range(hz.0, hz.1);
            let (a, s) = (amp * self.dice.range(0.4, 1.0), size * self.dice.range(0.5, 1.4));
            self = self.hiss((when, s), a, move |_| (f, 2.5), ping);
        }
        self
    }

    /// Une corde pincée.
    pub fn pluck(mut self, (at, seconds): (f32, f32), amp: f32, note: f32, bright: f32) -> Self {
        let (from, n) = self.spread(at, seconds);
        let mut dice = std::mem::replace(&mut self.dice, Dice::new(0));
        string(&mut dice, note, bright, n, |k, v| self.data[from + k] += v * amp);
        self.dice = dice;
        self
    }

    /// Une lame de bois : la note, et deux harmoniques qui s'éteignent aussitôt.
    pub fn wood(mut self, at: f32, amp: f32, note: f32) -> Self {
        for (ratio, force, life) in [(1.0, 1.0, 0.55), (3.93, 0.28, 0.12), (9.2, 0.1, 0.05)] {
            let f = hz(note) * ratio;
            self = self.tone((at, life * 1.6), amp * force, Wave::Sine, move |_| f, |u| (-6.0 * u).exp());
        }
        self.hiss((at, 0.012), amp * 0.35, |_| (1900.0, 1.2), ping)
    }

    /// Coupe ce qui dépasse cette fréquence.
    pub fn dark(mut self, hz: f32) -> Self {
        let mut sieve = Sieve::default();
        for v in &mut self.data {
            *v = sieve.pass(*v, hz, 0.8).0;
        }
        self
    }

    /// Une petite pièce autour du son.
    pub fn room(mut self, wet: f32, seconds: f32) -> Self {
        let mut r = Room::new(seconds);
        for v in &mut self.data {
            let (a, b) = r.pass(*v);
            *v += (a + b) * 0.5 * wet;
        }
        self
    }

    /// Recolle la fin au début : le son peut tourner en boucle sans couture.
    pub fn looped(mut self, seam: f32) -> Self {
        let n = ((seam * RATE) as usize).min(self.data.len() / 2);
        let keep = self.data.len() - n;
        for k in 0..n {
            let u = k as f32 / n as f32 * FRAC_PI_2;
            self.data[k] = self.data[k] * u.sin() + self.data[keep + k] * u.cos();
        }
        self.data.truncate(keep);
        self
    }
}

/// Corde de Karplus et Strong : un grain de bruit qui tourne dans un tuyau et s'y use.
pub fn string(dice: &mut Dice, note: f32, bright: f32, n: usize, mut out: impl FnMut(usize, f32)) {
    let period = RATE / hz(note);
    // Le tamis retarde d'un demi-échantillon : on accorde la corde en conséquence.
    let len = (period - 0.5).floor().max(2.0) as usize;
    let part = period - 0.5 - len as f32;
    let mut turns = vec![0.0f32; len];
    let mut last = 0.0;
    for v in &mut turns {
        last += (dice.next() * 2.0 - 1.0 - last) * bright;
        *v = last;
    }
    let mean = turns.iter().sum::<f32>() / len as f32;
    let keep = 0.5_f32.powf(period / (RATE * 0.34)).min(0.9995);
    let (mut k, mut was, mut all) = (0, 0.0, 0.0);
    for i in 0..n {
        let v = turns[k] - mean;
        let next = turns[(k + 1) % len] - mean;
        // Un passe-tout pour la fraction de période.
        let mid = (v + next) * 0.5 * keep;
        let c = (1.0 - part) / (1.0 + part);
        let tuned = c * mid + was - c * all;
        (was, all) = (mid, tuned);
        turns[k] = tuned + mean;
        k = (k + 1) % len;
        out(i, v * ((n - i) as f32 / (RATE * 0.02)).min(1.0));
    }
}

/// Une réverbération simple : quatre échos inégaux qui se renvoient le son, un peu différents à gauche et à droite.
pub struct Room {
    lines: [Vec<f32>; 4],
    at: [usize; 4],
    soft: [f32; 4],
    keep: f32,
}

impl Room {
    pub fn new(seconds: f32) -> Self {
        let lines = [1557, 1911, 2467, 3011].map(|n| vec![0.0; n]);
        Self { lines, at: [0; 4], soft: [0.0; 4], keep: 0.001_f32.powf(0.05 / seconds.max(0.1)) }
    }
    pub fn pass(&mut self, x: f32) -> (f32, f32) {
        for k in 0..4 {
            self.soft[k] += (self.lines[k][self.at[k]] - self.soft[k]) * 0.45;
        }
        let v = self.soft;
        // Mélange de Hadamard : rien ne s'amplifie, tout se diffuse.
        let h = [v[0] + v[1] + v[2] + v[3], v[0] - v[1] + v[2] - v[3], v[0] + v[1] - v[2] - v[3], v[0] - v[1] - v[2] + v[3]];
        for k in 0..4 {
            let at = self.at[k];
            self.lines[k][at] = x + h[k] * 0.5 * self.keep;
            self.at[k] = (at + 1) % self.lines[k].len();
        }
        ((v[0] + v[2]) * 0.6, (v[1] + v[3]) * 0.6)
    }
}

/// Ramène la crête à `peak`, sans décalage continu.
pub fn level(data: &mut [f32], peak: f32) {
    let mean = data.iter().sum::<f32>() / data.len().max(1) as f32;
    let top = data.iter().fold(0.0_f32, |a, v| a.max((v - mean).abs()));
    if top > 1e-6 {
        data.iter_mut().for_each(|v| *v = (*v - mean) * peak / top);
    }
}

/// Un fichier WAV en mémoire, seize bits. En stéréo, gauche et droite alternent.
pub fn wav(data: &[f32], channels: u16) -> Vec<u8> {
    let bytes = data.len() as u32 * 2;
    let rate = RATE as u32;
    let mut out = Vec::with_capacity(44 + bytes as usize);
    out.extend(b"RIFF");
    out.extend((36 + bytes).to_le_bytes());
    out.extend(b"WAVEfmt ");
    out.extend(16u32.to_le_bytes());
    out.extend(1u16.to_le_bytes());
    out.extend(channels.to_le_bytes());
    out.extend(rate.to_le_bytes());
    out.extend((rate * u32::from(channels) * 2).to_le_bytes());
    out.extend((channels * 2).to_le_bytes());
    out.extend(16u16.to_le_bytes());
    out.extend(b"data");
    out.extend(bytes.to_le_bytes());
    for v in data {
        out.extend(((v.clamp(-1.0, 1.0) * 32_767.0) as i16).to_le_bytes());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// La fréquence d'un son simple, comptée à ses passages par zéro.
    fn heard(data: &[f32]) -> f32 {
        let ups = data.windows(2).filter(|w| w[0] <= 0.0 && w[1] > 0.0).count();
        ups as f32 * RATE / data.len() as f32
    }

    #[test]
    fn notes_are_in_tune() {
        assert!((hz(69.0) - 440.0).abs() < 0.01);
        let a = Clip::new(1.0, 1).tone((0.0, 1.0), 1.0, Wave::Sine, |_| 440.0, |_| 1.0);
        assert!((heard(&a.data) - 440.0).abs() < 2.0);
        // Une corde sans ses harmoniques, une fois le bruit du départ passé.
        for note in [48.0, 60.0, 67.0, 76.0] {
            let cut = hz(note) * 1.1;
            let s = Clip::new(1.2, 1).pluck((0.0, 1.2), 1.0, note, 0.9).dark(cut).dark(cut).dark(cut);
            let got = heard(&s.data[(RATE * 0.3) as usize..(RATE * 0.9) as usize]);
            assert!((got / hz(note) - 1.0).abs() < 0.03, "note {note} : {got} au lieu de {}", hz(note));
        }
    }

    #[test]
    fn a_loop_has_no_seam() {
        let c = Clip::new(2.0, 3).hiss((0.0, 2.0), 1.0, |_| (300.0, 0.7), |_| 1.0).looped(0.5);
        let steps: Vec<f32> = c.data.windows(2).map(|w| (w[1] - w[0]).abs()).collect();
        let most = steps[steps.len() / 2..].iter().fold(0.0_f32, |a, v| a.max(*v));
        assert!((c.data[0] - c.data[c.data.len() - 1]).abs() <= most * 1.5);
    }

    #[test]
    fn the_room_calms_down() {
        let mut r = Room::new(1.5);
        r.pass(1.0);
        let mut last = 0.0_f32;
        for k in 0..(RATE * 4.0) as usize {
            let (a, b) = r.pass(0.0);
            assert!(a.abs() < 2.0 && b.abs() < 2.0);
            if k > (RATE * 3.5) as usize {
                last = last.max(a.abs());
            }
        }
        assert!(last < 0.01, "{last}");
    }
}
