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

/// Un choc qui dure tant de secondes : plus il est long, plus le son est rond. Pour `Clip::ring`.
pub fn knock(seconds: f32) -> Vec<f32> {
    let n = (seconds * RATE).max(3.0);
    (0..n as usize).map(|k| (PI * (k as f32 + 0.5) / n).sin()).collect()
}

/// Ce que la bouche amplifie quand elle dit cette voyelle, chez quelqu'un de petit.
fn lips(vowel: char) -> [f32; 3] {
    match vowel {
        'a' => [880.0, 1450.0, 2950.0],
        'e' => [480.0, 2250.0, 3050.0],
        'i' => [320.0, 2650.0, 3500.0],
        'o' => [530.0, 980.0, 2800.0],
        'u' => [370.0, 860.0, 2600.0],
        _ => [270.0, 1100.0, 2300.0],
    }
}

/// Une façon de vibrer : la hauteur, la force, et le temps qu'elle met à se taire.
pub type Mode = (f32, f32, f32);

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

    /// Un corps que `push` met en mouvement vibre à toutes ses hauteurs à la fois.
    pub fn ring(mut self, at: f32, amp: f32, push: &[f32], modes: &[Mode]) -> Self {
        let from = ((at * RATE) as usize).min(self.data.len());
        for &(hz, force, life) in modes {
            let turn = TAU * hz / RATE;
            let keep = 0.001_f32.powf(1.0 / (life * RATE));
            let (a, b, g) = (2.0 * keep * turn.cos(), keep * keep, amp * force * turn.sin());
            let (mut was, mut old) = (0.0, 0.0);
            let long = push.len() + (life * 1.3 * RATE) as usize;
            for (k, out) in self.data[from..].iter_mut().take(long).enumerate() {
                let v = a * was - b * old + g * push.get(k).copied().unwrap_or(0.0);
                (old, was) = (was, v);
                *out += v;
            }
        }
        self
    }

    /// Une syllabe : une consonne ou non, une voyelle, puis `?` si la voix monte, `.` si elle tombe, `!` si elle claque,
    /// `-` si elle tient sa note. `mm` : bouche fermée.
    pub fn sing(mut self, (at, seconds): (f32, f32), say: &str, note: f32) -> Self {
        let mood = say.chars().last().filter(|c| "?.!-".contains(*c)).unwrap_or(' ');
        let said: Vec<char> = say.trim_end_matches(mood).chars().collect();
        let (Some(&last), first) = (said.last(), said.first().filter(|_| said.len() > 1)) else { return self };
        let to = lips(last);
        // D'où part la bouche, combien de temps elle y reste, combien elle met à s'ouvrir, et la voix en attendant.
        let (from, stay, open, voiced) = match first {
            Some('w') => (lips('u'), 0.03, 0.07, 0.7),
            Some('y') => (lips('i'), 0.03, 0.06, 0.7),
            Some('m' | 'n') => (lips('m'), 0.05, 0.03, 0.4),
            Some('l' | 'r') => ([360.0, 1300.0, 2700.0], 0.03, 0.05, 0.45),
            Some('b' | 'g') => ([300.0, 900.0, 2300.0], 0.025, 0.04, 0.2),
            Some('d') => ([300.0, 2000.0, 2900.0], 0.025, 0.04, 0.2),
            Some('h' | 'f' | 's') => (to, 0.04, 0.02, 0.0),
            Some('p' | 't' | 'k') => (to, 0.035, 0.01, 0.0),
            _ => (to, 0.0, 0.02, 1.0),
        };
        let hard = if voiced > 0.0 { 0.45 } else { 1.0 };
        self = match first {
            Some('h') => self.hiss((at, 0.07), 0.17, |_| (to[1], 1.6), swell),
            Some('f') => self.hiss((at, 0.08), 0.2, |_| (3800.0, 1.0), swell),
            Some('s') => self.hiss((at, 0.08), 0.2, |_| (6500.0, 2.0), swell),
            Some('p' | 'b') => self.hiss((at + stay - 0.012, 0.022), 0.22 * hard, |_| (900.0, 1.0), ping),
            Some('t' | 'd') => self.hiss((at + stay - 0.012, 0.025), 0.26 * hard, |_| (4200.0, 1.4), ping),
            Some('k' | 'g') => self.hiss((at + stay - 0.012, 0.03), 0.26 * hard, |_| (2100.0, 2.0), ping),
            _ => self,
        };
        // Un `y` ou un `w` après une autre consonne : la bouche passe aussi par là.
        let from = said
            .get(1)
            .filter(|c| said.len() > 2 && "yw".contains(**c))
            .map_or(from, |c| lips(if *c == 'y' { 'i' } else { 'u' }));
        let (start, n) = self.spread(at, seconds);
        let (mut p, mut was) = (0.0_f32, 0.0);
        let mut mouth = [Sieve::default(); 3];
        for k in 0..n {
            let (t, u) = (k as f32 / RATE, k as f32 / n as f32);
            let late = ((u - 0.35) / 0.65).max(0.0);
            let bend = match mood {
                '?' => 6.0 * late,
                '.' => -7.0 * late,
                '!' => 4.0 * (-t * 14.0).exp() - 2.0 * late,
                '-' => 0.0,
                _ => 0.8 * swell(u),
            };
            let shiver = 0.22 * (t * 5.6 * TAU).sin() * (t * 2.5 - 0.4).clamp(0.0, 1.0);
            p = (p + hz(note + bend + shiver) / RATE).fract();
            // Le souffle que laissent passer les cordes vocales, qui se ferment d'un coup.
            let gap = match p {
                p if p < 0.55 => 0.5 - 0.5 * (PI * p / 0.55).cos(),
                p if p < 0.75 => (FRAC_PI_2 * (p - 0.55) / 0.2).cos(),
                _ => 0.0,
            };
            let voice = (gap - was) * 12.0 + (self.dice.next() - 0.5) * 0.05 * gap;
            was = gap;
            let opened = ((t - stay) / open).clamp(0.0, 1.0);
            let loud = voiced + (1.0 - voiced) * opened;
            let shape = (t / 0.012).min(1.0) * ((seconds - t) / 0.05).clamp(0.0, 1.0) * if mood == '!' { 1.25 } else { 1.0 };
            let mut out = 0.0;
            for (f, (sieve, amp)) in mouth.iter_mut().zip([1.0, 0.62, 0.3]).enumerate() {
                let hz = from[f] + (to[f] - from[f]) * opened;
                out += sieve.pass(voice, hz, 7.0).1 / 7.0 * amp;
            }
            self.data[start + k] += out * loud * shape;
        }
        self
    }

    /// Coupe ce qui dépasse cette fréquence.
    pub fn dark(mut self, hz: f32) -> Self {
        let mut sieve = Sieve::default();
        for v in &mut self.data {
            *v = sieve.pass(*v, hz, 0.8).0;
        }
        self
    }

    /// Coupe ce qui descend sous cette fréquence.
    pub fn thin(mut self, hz: f32) -> Self {
        let pull = 1.0 - (-TAU * hz / RATE).exp();
        let mut low = 0.0;
        for v in &mut self.data {
            low += (*v - low) * pull;
            *v -= low;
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

    /// S'éteint tout à fait avant la fin, quoi qu'il en reste.
    pub fn closed(mut self) -> Self {
        let n = self.data.len();
        let fade = n / 8;
        for k in 0..fade {
            self.data[n - 1 - k] *= k as f32 / fade as f32;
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
    // Le tamis avance d'un demi-échantillon : on accorde la corde en conséquence. La fraction reste loin de zéro, où le
    // passe-tout sonnerait de lui-même.
    let len = (period + 0.4).floor().max(2.0) as usize;
    let part = period + 0.5 - len as f32;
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

/// La part de chaque oreille, de -1 à gauche à 1 à droite : ce que l'une perd, l'autre le gagne, et la force du tout ne
/// change pas.
pub fn ears(side: f32) -> [f32; 2] {
    [(1.0 - side).sqrt(), (1.0 + side).sqrt()]
}

/// Ce que l'oreille retient d'un son : peu de grave, tout du milieu. La courbe A, en filtres d'un pôle.
#[derive(Clone, Copy, Default)]
struct Ear {
    low: [f32; 4],
    high: [f32; 2],
}

impl Ear {
    fn pass(&mut self, x: f32) -> f32 {
        // 20,6 Hz deux fois, 107,7, 737,9 : ce qui est retenu en bas ; 12 194 Hz deux fois, en haut.
        const LOW: [f32; 4] = [0.002_931, 0.002_931, 0.015_227, 0.099_818];
        let mut v = x * 1.2589;
        for (low, pull) in self.low.iter_mut().zip(LOW) {
            *low += (v - *low) * pull;
            v -= *low;
        }
        for high in &mut self.high {
            *high += (v - *high) * 0.824;
            v = *high;
        }
        v
    }
}

/// La force entendue, en décibels : le passage de 400 millisecondes le plus fort, ou le son entier avec `whole`.
pub fn heard(data: &[f32], channels: usize, whole: bool) -> f32 {
    const STEP: usize = 441;
    let mut ears = [Ear::default(); 2];
    let mut parts: Vec<f32> = data
        .chunks(STEP * channels)
        .map(|part| part.iter().enumerate().map(|(k, v)| ears[k % channels].pass(*v).powi(2)).sum::<f32>())
        .collect();
    let (span, size) = if whole { (parts.len(), data.len()) } else { (40, 40 * STEP * channels) };
    parts.resize(parts.len().max(span), 0.0);
    let most = parts.windows(span.max(1)).map(|w| w.iter().sum::<f32>()).fold(0.0_f32, f32::max);
    10.0 * (most / size.max(1) as f32 + 1e-12).log10()
}

/// Ce qui dépasse s'arrondit au lieu de saturer : la crête reste sous `top`.
fn rounded(x: f32, top: f32) -> f32 {
    let knee = top * 0.6;
    let over = (x.abs() - knee).max(0.0);
    x.signum() * (x.abs().min(knee) + (top - knee) * (over / (top - knee)).tanh())
}

/// Ramène un son à cette force entendue, en décibels.
pub fn tune(data: &mut [f32], channels: usize, whole: bool, force: f32) {
    let up = 10_f32.powf((force - heard(data, channels, whole)) / 20.0);
    let top = if whole { 0.7 } else { 0.6 };
    data.iter_mut().for_each(|v| *v = rounded(*v * up, top));
}

#[cfg(test)]
mod tests {
    use super::*;

    /// La fréquence d'un son simple, comptée à ses passages par zéro.
    fn pitch(data: &[f32]) -> f32 {
        // Du premier au dernier passage, au dixième d'échantillon près.
        let rises = data.windows(2).enumerate().filter(|(_, w)| w[0] <= 0.0 && w[1] > 0.0);
        let ups: Vec<f32> = rises.map(|(k, w)| k as f32 - w[0] / (w[1] - w[0])).collect();
        (ups.len() - 1) as f32 * RATE / (ups[ups.len() - 1] - ups[0])
    }

    #[test]
    fn notes_are_in_tune() {
        assert!((hz(69.0) - 440.0).abs() < 0.01);
        let a = Clip::new(1.0, 1).tone((0.0, 1.0), 1.0, Wave::Sine, |_| 440.0, |_| 1.0);
        assert!((pitch(&a.data) - 440.0).abs() < 2.0);
        // Une corde sans ses harmoniques, une fois le bruit du départ passé. À un dixième de demi-ton près.
        for note in [48.0, 60.0, 67.0, 76.0, 81.0] {
            let cut = hz(note) * 1.1;
            let s = Clip::new(1.2, 1).pluck((0.0, 1.2), 1.0, note, 0.9).dark(cut).dark(cut).dark(cut);
            let got = pitch(&s.data[(RATE * 0.3) as usize..(RATE * 0.9) as usize]);
            assert!((got / hz(note) - 1.0).abs() < 0.003, "note {note} : {got} au lieu de {}", hz(note));
        }
    }

    #[test]
    fn the_ear_weighs_like_the_curve() {
        // Une pleine note : 3 dB sous la crête, et la courbe A par-dessus.
        for (note, curve) in [(100.0, -19.1), (250.0, -8.6), (1000.0, 0.0), (4000.0, 1.0), (8000.0, -1.1)] {
            let a = Clip::new(1.0, 1).tone((0.0, 1.0), 1.0, Wave::Sine, |_| note, |_| 1.0);
            let got = heard(&a.data, 1, false) + 3.01;
            assert!((got - curve).abs() < 0.8, "{note} Hz : {got} au lieu de {curve}");
            let mut quiet = a.data;
            tune(&mut quiet, 1, false, -30.0);
            assert!((heard(&quiet, 1, false) + 30.0).abs() < 0.3);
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
