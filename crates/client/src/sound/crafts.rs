//! Les bruits des métiers, que l'on entend quand on s'approche : chaque outil a sa matière, chaque matière sa voix.
//!
//! Un coup se fabrique comme il se produit : l'outil pousse un instant, et le corps frappé vibre à ses propres hauteurs,
//! plus ou moins longtemps. Le bois s'étouffe, la pierre claque, le métal tient.

use std::f32::consts::{PI, TAU};

use super::synth::{Clip, Dice, Mode, RATE, Wave, breath, level, ping, swell};
use Wave::Sine;

/// Le bruit d'un métier, que l'on entend de près.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Craft {
    /// La hache entre dans le bois ; de temps en temps, le tronc craque.
    Chop,
    Crack,
    /// Le pic, sur la pierre et sur le minerai.
    Stone,
    Ore,
    /// Une main dans le feuillage, la houe dans la terre, le filet qui sort de l'eau.
    Berries,
    Hoe,
    Net,
    /// L'artisan taille et frotte, le forgeron bat le métal chaud.
    Carve,
    Forge,
    /// On bâtit et l'on répare, en bois ou en pierre.
    Mallet,
    Mason,
    /// Deux bâtons à l'entraînement, et l'arc.
    Spar,
    Bow,
    /// On dépose des bûches, des pierres, un panier.
    LoadWood,
    LoadStone,
    LoadSoft,
    /// Un pas dans l'herbe, un pas dans la neige.
    Step,
    Snow,
    Goat,
    /// Ce qui dure.
    Fire,
    Bees,
    Bellows,
    /// Une source chaude.
    Spring,
    Water,
    /// La lave qui coule, et celle qui entre dans l'eau.
    Lava,
    Hiss,
    /// Une monture passe : sabots, pattes, pinces. Le dernier engin, lui, marche.
    Hoof,
    Paw,
    Claw,
    Stomp,
    /// Ce qui roule : des roues de bois, la vapeur, un moteur, des chenilles, des rotors.
    Cart,
    Steam,
    Motor,
    Tracks,
    Rotor,
}

/// La main qui frappe. D'une prise à l'autre tout change, et deux prises voisines ne se ressemblent jamais.
struct Hand {
    take: f32,
    turn: usize,
    dice: Dice,
}

impl Hand {
    /// Une valeur entre les deux, bien étalée d'une prise à l'autre.
    fn pick(&mut self, from: f32, to: f32) -> f32 {
        const STEPS: [f32; 7] = [0.618_034, 0.414_214, 0.732_051, 0.381_966, 0.645_751, 0.316_625, 0.605_551];
        self.turn += 1;
        let u = (self.take * STEPS[self.turn % STEPS.len()] + self.turn as f32 * 0.37).fract();
        from + (to - from) * u
    }

    fn count(&mut self, from: usize, to: usize) -> usize {
        (self.pick(from as f32, to as f32 + 1.0) as usize).min(to)
    }

    /// L'outil pousse pendant `contact` secondes : plus c'est long, plus le coup est mat. `grit` : ce qui s'écrase dessous.
    fn hit(&mut self, contact: f32, grit: f32) -> Vec<f32> {
        let n = ((contact * RATE) as usize).max(3) as f32;
        let crush = n * 6.0;
        (0..(crush * 5.0) as usize)
            .map(|k| {
                let k = k as f32;
                let push = if k < n { (PI * (k + 0.5) / n).sin() * PI / 2.0 / n } else { 0.0 };
                push + grit * self.dice.range(-1.7, 1.7) * (-k / crush).exp() * (k / 12.0).min(1.0) * (2.0 / crush).sqrt()
            })
            .collect()
    }

    /// Un corps plein, sans note à lui : `count` façons de vibrer semées de `from` à `to`, les hautes plus vite éteintes.
    fn body(&mut self, (from, to): (f32, f32), count: usize, life: f32, tilt: f32) -> Vec<Mode> {
        (0..count)
            .map(|k| {
                let stray = if k == 0 { 0.0 } else { self.dice.range(-0.35, 0.35) };
                let up = (to / from).powf((k as f32 + stray) / (count - 1) as f32);
                (from * up, up.powf(-tilt) * self.dice.range(0.45, 1.0), life * up.powf(-0.65) * self.dice.range(0.7, 1.2))
            })
            .collect()
    }

    /// Ce qui accroche et lâche, `rate(u)` fois par seconde, jamais régulièrement : un frottement, un grincement.
    fn rub(&mut self, seconds: f32, rate: impl Fn(f32) -> f32, shape: impl Fn(f32) -> f32) -> Vec<f32> {
        let mut push = vec![0.0; (seconds * RATE) as usize];
        let long = push.len() as f32;
        let mut at = 0.0;
        while at < long {
            let u = at / long;
            push[at as usize] += shape(u) * self.dice.range(0.3, 1.0);
            at += (RATE / rate(u) * self.dice.range(0.45, 1.55)).max(1.0);
        }
        push
    }

    /// La gorge d'une chèvre : une note tendue qui tremble, et qui finit à `rise` fois sa hauteur.
    fn bleat(&mut self, seconds: f32, hz: f32, rise: f32, shake: f32) -> Vec<f32> {
        let n = (seconds * RATE) as usize;
        let (mut p, mut was) = (0.0_f32, 0.0);
        (0..n)
            .map(|k| {
                let (t, u) = (k as f32 / RATE, k as f32 / n as f32);
                // Le tremblement s'installe après le « m ».
                let open = ((t - 0.05) / 0.05).clamp(0.0, 1.0);
                let wave = (t * shake * TAU).sin() * open;
                p = (p + hz * (1.0 + (rise - 1.0) * u + 0.05 * wave) / RATE).fract();
                // Elle s'ouvre peu à peu, et se ferme d'un coup.
                let gap = match p {
                    p if p < 0.5 => 0.5 - 0.5 * (PI * p / 0.5).cos(),
                    p if p < 0.62 => (PI / 2.0 * (p - 0.5) / 0.12).cos(),
                    _ => 0.0,
                };
                let v = gap - was + (self.dice.next() - 0.5) * 0.06 * gap;
                was = gap;
                let loud = (0.25 + 0.75 * open) * (1.0 - 0.45 * open * (0.5 - 0.5 * wave));
                v * loud * (t / 0.02).min(1.0) * ((1.0 - u) * 6.0).min(1.0)
            })
            .collect()
    }
}

/// Ce que l'on ajoute à une boucle pour en recoller les bouts, en secondes.
const SEAM: f32 = 0.5;

/// Une hauteur qui glisse.
fn slide(from: f32, to: f32) -> impl Fn(f32) -> f32 {
    move |u| from * (to / from).powf(u)
}

/// Naît d'un coup, s'en va doucement.
fn burst(u: f32) -> f32 {
    (u * 25.0).min(1.0) * (1.0 - u).powi(2)
}

/// Les outils qui manquent à l'atelier pour travailler la matière.
trait Bench: Sized {
    fn bits(self, h: &mut Hand, place: (f32, f32), count: usize, amp: f32, hz: (f32, f32), life: f32) -> Self;
    fn bubble(self, at: f32, amp: f32, hz: f32) -> Self;
    fn hum(self, place: (f32, f32), amp: f32, pitch: impl Fn(f32) -> f32, shape: impl Fn(f32) -> f32) -> Self;
}

impl Bench for Clip {
    /// Des éclats qui retombent, de plus en plus rares et de plus en plus doux.
    fn bits(mut self, h: &mut Hand, place: (f32, f32), count: usize, amp: f32, hz: (f32, f32), life: f32) -> Self {
        for _ in 0..count {
            let u = h.dice.next().powf(1.4);
            let (f, long) = (h.dice.range(hz.0, hz.1), life * h.dice.range(0.7, 1.5));
            let loud = amp * (1.0 - 0.75 * u) * h.dice.range(0.35, 1.0);
            self = self.ring(place.0 + u * place.1, loud, &h.hit(0.0002, 0.5), &h.body((f, f * 2.6), 3, long, 0.6));
        }
        self
    }

    /// Une bulle : sa taille fait sa hauteur, qui monte un peu quand elle crève la surface.
    fn bubble(self, at: f32, amp: f32, hz: f32) -> Self {
        let fade = 12.0 + 0.06 * hz + 0.0016 * hz.powf(1.5);
        self.tone((at, 6.0 / fade), amp, Sine, move |u| hz * (1.0 + 0.55 * u), |u| (-6.0 * u).exp())
    }

    /// Une abeille : des ailes qui battent, d'une note qui flotte.
    fn hum(mut self, place: (f32, f32), amp: f32, pitch: impl Fn(f32) -> f32, shape: impl Fn(f32) -> f32) -> Self {
        // La note et la force ne bougent que deux mille fois par seconde : l'oreille n'y perd rien.
        const STEP: usize = 22;
        let (from, n) = ((place.0 * RATE) as usize, (place.1 * RATE) as usize);
        let (mut p, mut loud) = (0.0_f32, 0.0);
        let to = (from + n).min(self.data.len());
        for (k, part) in self.data[from..to].chunks_mut(STEP).enumerate() {
            let u = (k * STEP) as f32 / n as f32;
            let (step, slope) = (pitch(u) / RATE, (shape(u) * amp - loud) / STEP as f32);
            for v in part {
                p = (p + step).fract();
                loud += slope;
                *v += loud * if p < 0.86 { p / 0.43 - 1.0 } else { 1.0 - (p - 0.86) / 0.07 };
            }
        }
        self
    }
}

impl Craft {
    pub const ALL: [Self; 35] = [
        Self::Chop,
        Self::Crack,
        Self::Stone,
        Self::Ore,
        Self::Berries,
        Self::Hoe,
        Self::Net,
        Self::Carve,
        Self::Forge,
        Self::Mallet,
        Self::Mason,
        Self::Spar,
        Self::Bow,
        Self::LoadWood,
        Self::LoadStone,
        Self::LoadSoft,
        Self::Step,
        Self::Snow,
        Self::Goat,
        Self::Fire,
        Self::Bees,
        Self::Bellows,
        Self::Spring,
        Self::Water,
        Self::Lava,
        Self::Hiss,
        Self::Hoof,
        Self::Paw,
        Self::Claw,
        Self::Stomp,
        Self::Cart,
        Self::Steam,
        Self::Motor,
        Self::Tracks,
        Self::Rotor,
    ];

    /// Ce qui dure tourne en boucle : ce qui roule, le feu, les ruches, le soufflet, la source, l'eau, la lave.
    pub fn lasts(self) -> bool {
        let flows = matches!(self, Self::Spring | Self::Water | Self::Lava | Self::Hiss);
        flows || self.rolls() || matches!(self, Self::Fire | Self::Bees | Self::Bellows)
    }

    fn rolls(self) -> bool {
        matches!(self, Self::Cart | Self::Steam | Self::Motor | Self::Tracks | Self::Rotor)
    }

    /// Les prises. Plus on entend un bruit, plus il en a.
    pub fn takes(self) -> Vec<Vec<f32>> {
        (0..self.count()).map(|take| self.make(take).data).collect()
    }

    fn count(self) -> u32 {
        match self {
            Self::Chop | Self::Stone | Self::Step | Self::Snow | Self::Hoof => 6,
            Self::Ore
            | Self::Hoe
            | Self::Carve
            | Self::Forge
            | Self::Mallet
            | Self::Mason
            | Self::Spar
            | Self::Paw
            | Self::Claw => 5,
            Self::Berries | Self::Net | Self::Bow | Self::Goat | Self::LoadWood | Self::LoadStone | Self::LoadSoft => 4,
            Self::Crack | Self::Stomp => 3,
            _ => 1,
        }
    }

    pub fn make(self, take: u32) -> Clip {
        let (clip, peak) = self.recipe(take);
        self.done(clip, peak)
    }

    /// Le bruit tel qu'il sort de l'atelier, et la crête qu'il aura.
    fn recipe(self, take: u32) -> (Clip, f32) {
        let seed = self as u32 * 53 + take * 11 + 7;
        let c = |seconds: f32| Clip::new(seconds, seed);
        let mut h = Hand { take: take as f32, turn: self as usize, dice: Dice::new(seed + 4000) };
        match self {
            // Le fer claque, le tronc répond, aussitôt étouffé par sa sève.
            Self::Chop => {
                let (f, dry) = (h.pick(330.0, 430.0), h.pick(0.075, 0.105));
                let (blade, long) = (h.pick(1300.0, 1900.0), h.pick(0.022, 0.036));
                let chips = h.count(2, 5);
                let c = c(0.34)
                    .ring(0.0, 1.0, &h.hit(0.0004, 0.5), &h.body((f, 4200.0), 12, dry, -0.1))
                    .tone((0.0, 0.07), 0.3, Sine, slide(190.0, 105.0), ping)
                    .hiss((0.0, long), 2.2, move |_| (blade, 0.7), ping)
                    .bits(&mut h, (0.07, 0.2), chips, 0.3, (850.0, 1900.0), 0.02);
                (c.dark(5500.0), 0.5)
            }
            // Les fibres lâchent d'un coup, puis une à une, et le tronc gémit.
            Self::Crack => {
                let (f, slow) = (h.pick(230.0, 310.0), h.pick(24.0, 38.0));
                let groan = h.rub(0.4, slide(130.0, slow), |u| (1.0 - u) * (u * 9.0).min(1.0));
                let mut c = c(0.55)
                    .ring(0.0, 1.0, &h.hit(0.0003, 0.8), &h.body((f, 4600.0), 12, 0.12, 0.25))
                    .hiss((0.0, 0.035), 1.4, |_| (1700.0, 0.7), ping)
                    .ring(0.02, 0.5, &groan, &h.body((f * 1.5, 2600.0), 6, 0.035, 0.4));
                for _ in 0..h.count(6, 10) {
                    let (u, snap) = (h.dice.next(), h.dice.range(600.0, 1500.0));
                    let loud = h.dice.range(0.25, 0.8) * (1.0 - 0.7 * u);
                    c = c.ring(0.035 + 0.36 * u, loud, &h.hit(0.0003, 0.8), &h.body((snap, snap * 3.0), 4, 0.03, 0.3));
                }
                (c.dark(5200.0).room(0.12, 0.4), 0.45)
            }
            // Un claquement sec et clair, rien qui résonne, des éclats qui retombent.
            Self::Stone => {
                let (f, dry) = (h.pick(1600.0, 2200.0), h.pick(0.028, 0.042));
                let low = h.pick(560.0, 800.0);
                let bits = h.count(4, 9);
                let c = c(0.32)
                    .ring(0.0, 1.0, &h.hit(0.00016, 0.9), &h.body((f, 6000.0), 10, dry, 0.05))
                    .ring(0.0, 0.5, &h.hit(0.0004, 0.4), &[(low, 1.0, 0.04), (low * 1.7, 0.7, 0.03)])
                    .hiss((0.0, 0.014), 1.2, |_| (3100.0, 0.7), ping)
                    .bits(&mut h, (0.045, 0.22), bits, 0.45, (1700.0, 3300.0), 0.013);
                (c.dark(6500.0), 0.45)
            }
            // Le même pic, sur une veine : le fer chante, et cela traîne un peu.
            Self::Ore => {
                let (f, long) = (h.pick(1080.0, 1360.0), h.pick(0.44, 0.58));
                let song = [
                    (f, 0.2, long),
                    (f * 1.008, 0.14, long * 0.9),
                    (f * h.pick(1.53, 1.62), h.pick(0.25, 0.45), long * 0.8),
                    (f * h.pick(2.28, 2.42), h.pick(0.28, 0.45), long * 0.6),
                    (f * 3.41, 0.28, long * 0.4),
                ];
                let rock = h.pick(850.0, 1150.0);
                let (again, less) = (h.pick(0.06, 0.11), h.pick(0.15, 0.4));
                let bits = h.count(2, 4);
                let c = c(0.54)
                    .ring(0.0, 1.0, &h.hit(0.0002, 0.7), &h.body((rock, 4600.0), 8, 0.04, 0.1))
                    .ring(0.0, 2.0, &h.hit(0.0002, 0.2), &song)
                    .ring(again, less, &h.hit(0.0003, 0.3), &song)
                    .hiss((0.0, 0.014), 1.0, |_| (2500.0, 0.7), ping)
                    .bits(&mut h, (0.06, 0.2), bits, 0.3, (1500.0, 2800.0), 0.016);
                (c.dark(5000.0), 0.38)
            }
            // Deux ou trois froissements, et la tige qui cède.
            Self::Berries => {
                let mut c = c(0.52);
                let mut at = 0.0;
                for k in 0..h.count(2, 3) {
                    let (long, leaf) = (h.pick(0.1, 0.16), h.pick(1900.0, 2700.0));
                    let loud = [1.0, 0.65, 0.8][k];
                    c = c.hiss((at, long), 0.35 * loud, move |u| (leaf * (1.0 - 0.25 * u), 0.8), burst).grains(
                        (at, long * 0.8),
                        0.8 * loud,
                        18,
                        0.009,
                        (1300.0, 3900.0),
                    );
                    at += long * h.pick(0.95, 1.25);
                }
                let stem = h.pick(480.0, 720.0);
                c = c.ring(at.min(0.4), 0.55, &h.hit(0.001, 0.2), &[(stem, 1.0, 0.045), (stem * 2.1, 0.4, 0.02)]);
                (c.dark(4600.0), 0.2)
            }
            // La lame s'enfonce, la terre meuble avale le coup, les mottes roulent.
            Self::Hoe => {
                let f = h.pick(92.0, 122.0);
                let (grit, long) = (h.pick(480.0, 720.0), h.pick(0.05, 0.08));
                let (clods, roll) = (h.count(14, 22), h.pick(0.2, 0.3));
                let c = c(0.42)
                    .ring(0.0, 1.0, &h.hit(0.0025, 0.3), &[(f, 0.6, 0.12), (f * 1.9, 0.7, 0.07), (f * 2.7, 0.4, 0.05)])
                    .hiss((0.0, long), 2.4, |_| (300.0, 0.6), ping)
                    .hiss((0.0, 0.045), 1.9, move |_| (grit, 0.7), ping)
                    .grains((0.05, roll), 0.5, clods, 0.022, (260.0, 1100.0));
                (c.dark(1900.0), 0.5)
            }
            // L'eau s'écoule des mailles, puis goutte.
            Self::Net => {
                let pour = h.pick(600.0, 850.0);
                let mut c = c(0.62)
                    .hiss((0.0, 0.42), 1.1, move |u| (pour * (1.0 + 0.8 * u), 0.8), burst)
                    .hiss((0.0, 0.3), 0.25, |_| (2300.0, 0.8), burst)
                    .grains((0.0, 0.3), 0.5, 26, 0.014, (500.0, 1900.0));
                for k in 0..h.count(5, 8) {
                    let at = if k < 2 { 0.03 + 0.05 * k as f32 } else { h.dice.range(0.14, 0.5) };
                    c = c.bubble(at, h.dice.range(0.12, 0.4), h.dice.range(480.0, 1400.0));
                }
                (c.dark(4200.0), 0.15)
            }
            // Un petit coup de ciseau, puis la râpe qui accroche le fil du bois.
            Self::Carve => {
                let f = h.pick(620.0, 820.0);
                let (at, long) = (h.pick(0.06, 0.09), h.pick(0.13, 0.2));
                let (from, to) = (h.pick(240.0, 340.0), h.pick(380.0, 540.0));
                let c = c(0.36)
                    .ring(0.0, 1.0, &h.hit(0.0004, 0.4), &h.body((f, 3600.0), 6, 0.05, 0.35))
                    .hiss((0.0, 0.01), 0.8, |_| (2200.0, 0.9), ping)
                    .ring(at, 0.42, &h.rub(long, slide(from, to), breath), &h.body((f * 1.6, 3600.0), 6, 0.011, 0.1))
                    .hiss((at, long), 0.12, move |u| (1500.0 + 900.0 * u, 0.9), breath);
                (c.dark(4800.0), 0.28)
            }
            // Le métal chaud est mou : le tintement reste rond. Parfois, le marteau rebondit sur l'enclume.
            Self::Forge => {
                let (f, long) = (h.pick(590.0, 740.0), h.pick(0.48, 0.62));
                let song = [
                    (f, 0.42, long),
                    (f * 1.006, 0.28, long * 0.85),
                    (f * h.pick(1.86, 1.98), h.pick(0.5, 0.75), long * 0.85),
                    (f * h.pick(2.9, 3.1), h.pick(0.4, 0.6), long * 0.65),
                    (f * 4.3, 0.3, long * 0.4),
                ];
                let anvil = h.pick(250.0, 340.0);
                let mut c = c(0.58)
                    .ring(0.0, 1.0, &h.hit(0.0004, 0.25), &song)
                    .ring(0.0, 1.0, &h.hit(0.0006, 0.5), &h.body((anvil, 2800.0), 7, 0.05, 0.1))
                    .tone((0.0, 0.08), 0.45, Sine, slide(190.0, 105.0), ping)
                    .hiss((0.0, 0.018), 1.4, |_| (1500.0, 0.8), ping);
                if take % 2 == 1 {
                    c = c.ring(h.pick(0.11, 0.16), h.pick(0.2, 0.32), &h.hit(0.0005, 0.3), &song);
                }
                (c.dark(4200.0), 0.4)
            }
            // Bois sur bois, dans une charpente creuse. La cheville s'enfonce : chaque prise a sa hauteur.
            Self::Mallet => {
                let (f, contact) = (h.pick(245.0, 335.0), h.pick(0.001, 0.0015));
                let modes = [
                    (f, 0.8, h.pick(0.13, 0.17)),
                    (f * h.pick(0.5, 0.58), 0.3, 0.15),
                    (f * h.pick(1.42, 1.6), h.pick(0.35, 0.6), 0.1),
                    (f * h.pick(2.2, 2.45), h.pick(0.4, 0.6), 0.08),
                    (f * 3.3, 0.2, 0.06),
                    (f * 4.6, 0.14, 0.04),
                ];
                let c =
                    c(0.4).ring(0.0, 1.0, &h.hit(contact, 0.35), &modes).hiss((0.0, 0.03), 0.5, move |_| (f * 1.6, 1.2), ping);
                (c.dark(2600.0).room(0.12, 0.3), 0.42)
            }
            // Le maillet sur la broche : un « toc » court, un peu de poussière.
            Self::Mason => {
                let (f, dry) = (h.pick(880.0, 1130.0), h.pick(0.045, 0.062));
                let (iron, dust) = (h.pick(2150.0, 2600.0), h.count(8, 14));
                let c = c(0.28)
                    .ring(0.0, 1.0, &h.hit(0.0006, 0.3), &h.body((f, 4500.0), 7, dry, 0.45))
                    .ring(0.0, 0.5, &h.hit(0.0009, 0.2), &[(f * 0.56, 0.8, 0.045), (f * 1.02, 1.0, 0.06)])
                    .ring(0.0, 0.14, &h.hit(0.0003, 0.0), &[(iron, 1.0, 0.11), (iron * 1.47, 0.5, 0.06)])
                    .hiss((0.0, 0.012), 0.7, |_| (1800.0, 0.8), ping)
                    .grains((0.03, 0.17), 0.22, dust, 0.01, (1200.0, 2800.0));
                (c.dark(4000.0), 0.36)
            }
            // Deux bâtons, chacun sa note, qui se touchent deux fois.
            Self::Spar => {
                let f = h.pick(600.0, 780.0);
                let other = f * h.pick(1.16, 1.34);
                let life = h.pick(0.085, 0.12);
                let sticks = [
                    (f, 0.8, life),
                    (f * 2.76, 0.8, life * 0.55),
                    (f * 5.4, 0.35, life * 0.3),
                    (other, 0.65, life * 0.8),
                    (other * 2.76, 0.7, life * 0.45),
                    (f * 0.44, 0.35, 0.06),
                ];
                let c = c(0.3)
                    .ring(0.0, 1.0, &h.hit(0.0003, 0.35), &sticks)
                    .ring(h.pick(0.026, 0.055), h.pick(0.3, 0.6), &h.hit(0.0004, 0.35), &sticks)
                    .hiss((0.0, 0.01), 0.7, |_| (2100.0, 0.9), ping);
                (c.dark(4800.0), 0.3)
            }
            // La corde fouette, le bois de l'arc répond, le trait s'en va.
            Self::Bow => {
                let f = h.pick(132.0, 172.0);
                let string: Vec<Mode> = (1..11)
                    .map(|n| {
                        let n = n as f32;
                        (f * n * (1.0 + 0.002 * n * n), 0.6 + 0.4 * (n * 2.1).sin(), 0.22 / n.sqrt())
                    })
                    .collect();
                let (high, long) = (h.pick(1500.0, 2100.0), h.pick(0.22, 0.3));
                let c = c(0.42)
                    .ring(0.0, 1.0, &h.hit(0.0007, 0.2), &string)
                    .ring(0.003, 0.8, &h.hit(0.0006, 0.4), &h.body((f * 4.0, 2400.0), 4, 0.045, 0.3))
                    .hiss((0.02, long), 1.1, move |u| (high * (1.0 - 0.55 * u), 1.3), |u| swell(u.sqrt()) * (1.0 - u));
                (c.dark(4200.0), 0.32)
            }
            // Trois ou quatre bûches, l'une sur l'autre.
            Self::LoadWood => {
                let mut c = c(0.56).tone((0.0, 0.12), 0.5, Sine, slide(125.0, 65.0), ping);
                let mut at = 0.0;
                for k in 0..h.count(3, 4) {
                    let (f, loud) = (h.pick(190.0, 340.0), [1.0, 0.75, 0.6, 0.4][k]);
                    c = c.ring(at, loud, &h.hit(0.0007, 0.35), &h.body((f, 2600.0), 7, 0.14, 0.2)).hiss(
                        (at, 0.014),
                        0.6 * loud,
                        |_| (1200.0, 0.9),
                        ping,
                    );
                    at += h.pick(0.06, 0.13);
                }
                (c.dark(3600.0), 0.42)
            }
            // Des pierres qui roulent et se calent.
            Self::LoadStone => {
                let mut c = c(0.5).tone((0.0, 0.12), 0.35, Sine, slide(115.0, 60.0), ping);
                let mut at = 0.0;
                for k in 0..h.count(4, 5) {
                    let (f, loud) = (h.pick(640.0, 1060.0), [1.0, 0.5, 0.65, 0.4, 0.3][k]);
                    c = c.ring(at, loud, &h.hit(0.0004, 0.6), &h.body((f, 4400.0), 7, 0.05, 0.0)).hiss(
                        (at, 0.014),
                        0.7 * loud,
                        |_| (1900.0, 0.8),
                        ping,
                    );
                    at += h.pick(0.04, 0.1);
                }
                (c.grains((0.02, 0.32), 0.4, 16, 0.014, (800.0, 2600.0)).dark(4600.0), 0.42)
            }
            // Un panier plein : l'osier plie, ce qu'il contient se tasse.
            Self::LoadSoft => {
                let (f, wicker) = (h.pick(140.0, 185.0), h.pick(560.0, 800.0));
                let bend = h.rub(0.22, slide(150.0, 60.0), |u| (1.0 - u) * (u * 8.0).min(1.0));
                let c = c(0.42)
                    .ring(0.0, 1.2, &h.hit(0.003, 0.3), &[(f, 0.7, 0.09), (f * 2.1, 0.8, 0.07), (f * 3.4, 0.6, 0.05)])
                    .hiss((0.0, 0.06), 1.8, |_| (520.0, 0.8), ping)
                    .ring(0.02, 0.45, &bend, &h.body((wicker, 2600.0), 5, 0.025, 0.2))
                    .grains((0.02, 0.3), 0.45, h.count(20, 30), 0.016, (420.0, 1700.0));
                (c.dark(3400.0), 0.3)
            }
            // Le talon, puis la pointe, et l'herbe qui se couche.
            Self::Step => {
                let (toe, grass) = (h.pick(0.035, 0.055), h.pick(900.0, 1400.0));
                let c = c(0.18)
                    .ring(0.0, 0.7, &h.hit(0.003, 0.2), &[(h.pick(110.0, 145.0), 0.7, 0.05), (h.pick(260.0, 350.0), 0.5, 0.03)])
                    .hiss((0.0, 0.05), 1.1, move |_| (grass, 0.7), burst)
                    .hiss((toe, 0.1), 0.8, move |u| (grass * (1.3 - 0.4 * u), 0.7), burst)
                    .grains((0.0, 0.12), 1.0, h.count(9, 15), 0.008, (700.0, 2400.0));
                (c.dark(3000.0), 0.15)
            }
            // Mille grains qui cèdent sous la semelle, en deux temps.
            Self::Snow => {
                let (turn, f) = (h.pick(0.35, 0.5), h.pick(850.0, 1150.0));
                let press = move |u: f32| {
                    let (v, loud) = if u < turn { (u / turn, 1.0) } else { ((u - turn) / (1.0 - turn), 0.8) };
                    (v * 9.0).min(1.0) * (1.0 - v).powf(1.2) * loud
                };
                let (from, to) = (h.pick(700.0, 1000.0), h.pick(450.0, 650.0));
                let c = c(0.19).ring(0.0, 1.0, &h.rub(0.16, slide(from, to), press), &h.body((f, 3900.0), 6, 0.009, 0.0)).ring(
                    0.0,
                    0.8,
                    &h.hit(0.002, 0.3),
                    &[(h.pick(165.0, 225.0), 1.0, 0.05)],
                );
                (c.dark(4600.0), 0.16)
            }
            // La clochette d'abord, puis « mêêê ».
            Self::Goat => {
                let f = h.pick(1150.0, 1420.0);
                let bell = [(f, 1.0, 0.22), (f * 1.52, 0.6, 0.16), (f * 2.31, 0.3, 0.1), (f * 0.62, 0.4, 0.12)];
                let (long, rise) = [(0.5, 1.12), (0.36, 0.86), (0.62, 1.02), (0.44, 1.2)][take as usize % 4];
                let (note, shake) = (h.pick(290.0, 370.0), h.pick(8.5, 11.5));
                let size = h.pick(0.93, 1.09);
                let mouth = [(680.0, 0.8, 0.014), (1780.0, 1.3, 0.012), (2700.0, 0.6, 0.01), (290.0, 0.12, 0.02)]
                    .map(|(hz, force, life)| (hz * size, force, life));
                let c = c(0.74)
                    .ring(0.03, 0.8, &h.bleat(long, note, rise, shake), &mouth)
                    .ring(0.0, 0.5, &h.hit(0.0005, 0.2), &bell)
                    .ring(0.05 + long * h.pick(0.5, 0.9), 0.3, &h.hit(0.0005, 0.2), &bell);
                (c.dark(3800.0), 0.145)
            }
            // La corne sur la terre : un « tok » rond, et l'herbe dessous.
            Self::Hoof => {
                let (f, dry) = (h.pick(290.0, 390.0), h.pick(0.045, 0.06));
                let c = c(0.17)
                    .ring(0.0, 1.0, &h.hit(0.0012, 0.25), &[(f, 0.9, dry), (f * 1.83, 0.6, dry * 0.7), (f * 3.1, 0.3, 0.02)])
                    .ring(0.0, 0.6, &h.hit(0.003, 0.2), &[(h.pick(88.0, 112.0), 0.8, 0.07)])
                    .hiss((0.0, 0.05), 0.5, |_| (700.0, 0.8), ping)
                    .grains((0.01, 0.1), 0.35, h.count(5, 9), 0.01, (700.0, 2000.0));
                (c.dark(2400.0), 0.26)
            }
            // Le coussin s'écrase, les griffes grattent après.
            Self::Paw => {
                let c = c(0.2)
                    .ring(0.0, 1.0, &h.hit(0.004, 0.25), &[(h.pick(96.0, 128.0), 0.9, 0.07), (h.pick(210.0, 270.0), 0.6, 0.04)])
                    .hiss((0.0, 0.06), 0.9, |_| (420.0, 0.7), ping)
                    .grains((0.02, 0.12), 0.45, h.count(6, 10), 0.009, (900.0, 2400.0));
                (c.dark(2600.0), 0.24)
            }
            // Trois ou quatre pointes, l'une après l'autre, sur le sable dur.
            Self::Claw => {
                let mut c = c(0.18);
                let mut at = 0.0;
                for k in 0..h.count(3, 4) {
                    let (f, loud) = (h.pick(1050.0, 1650.0), [1.0, 0.7, 0.85, 0.5][k]);
                    c = c.ring(at, loud, &h.hit(0.0004, 0.4), &[(f, 0.8, 0.022), (f * 1.7, 0.5, 0.014), (f * 0.4, 0.5, 0.03)]);
                    at += h.pick(0.022, 0.038);
                }
                (c.grains((0.0, 0.12), 0.25, 8, 0.01, (600.0, 1800.0)).dark(3200.0), 0.18)
            }
            // Un pied grand comme une hutte : la terre s'enfonce, le genou se replie.
            Self::Stomp => {
                let (f, joint) = (h.pick(58.0, 68.0), h.pick(410.0, 500.0));
                let c = c(0.6)
                    .ring(0.0, 1.4, &h.hit(0.004, 0.2), &[(f, 1.0, 0.3), (f * 2.1, 0.9, 0.16), (f * 3.7, 0.5, 0.08)])
                    .hiss((0.0, 0.12), 1.6, |_| (260.0, 0.7), ping)
                    .grains((0.03, 0.22), 0.3, h.count(10, 16), 0.02, (300.0, 1200.0))
                    .ring(0.2, 0.12, &h.hit(0.0016, 0.1), &[(joint, 1.0, 0.16), (joint * 1.52, 0.5, 0.1)]);
                (c.dark(1800.0).room(0.12, 0.4), 0.5)
            }
            // L'essieu geint une fois par tour, les planches sautent sur les cailloux.
            Self::Cart => {
                let turn = 1.1;
                let long = turn * 4.0 + SEAM;
                let sway = move |u: f32| 0.7 + 0.3 * (u * long / turn * TAU).sin();
                let mut c =
                    c(long).hiss((0.0, long), 1.3, |_| (135.0, 0.8), sway).hiss((0.0, long), 0.22, |_| (420.0, 0.7), sway);
                for k in 0..5 {
                    let (at, wood) = (k as f32 * turn + 0.24, h.dice.range(520.0, 610.0));
                    let (from, to) = (h.dice.range(88.0, 104.0), h.dice.range(128.0, 150.0));
                    let creak = h.rub(0.34, slide(from, to), swell);
                    c = c.ring(at, 0.16, &creak, &[(wood, 1.0, 0.02), (wood * 1.9, 0.6, 0.014), (wood * 3.1, 0.25, 0.01)]);
                }
                for _ in 0..19 {
                    let (at, f) = (h.dice.range(0.0, long), h.dice.range(170.0, 330.0));
                    c = c.ring(at, h.dice.range(0.1, 0.42), &h.hit(0.0013, 0.3), &h.body((f, 1500.0), 5, 0.07, 0.3));
                }
                (c.dark(1900.0), 0.3)
            }
            // Quatre soupirs par tour de roue, le premier plus fort, et le fer sur la pierre.
            Self::Steam => {
                let beat = 0.275;
                let long = beat * 16.0 + SEAM;
                let mut c =
                    c(long).hiss((0.0, long), 0.8, |_| (150.0, 0.8), |_| 1.0).hiss((0.0, long), 0.1, |_| (820.0, 0.8), |_| 1.0);
                for k in 0..18 {
                    let (at, loud) = (k as f32 * beat, [1.0, 0.55, 0.75, 0.55][k % 4]);
                    c = c.hiss((at, 0.2), 0.55 * loud, |u| (760.0 - 260.0 * u, 0.8), burst).tone(
                        (at, 0.13),
                        0.55 * loud,
                        Sine,
                        slide(104.0, 62.0),
                        ping,
                    );
                    if k % 2 == 1 {
                        let iron = h.dice.range(620.0, 700.0);
                        c = c.ring(at + 0.1, 0.05, &h.hit(0.001, 0.2), &[(iron, 1.0, 0.07), (iron * 1.6, 0.5, 0.04)]);
                    }
                }
                (c.dark(2100.0), 0.3)
            }
            // Un gros moteur qui ronronne dans sa boîte.
            Self::Motor => {
                let long = 4.0 + SEAM;
                let mut push = vec![0.0; (long * RATE) as usize];
                let mut at = 0.0_f32;
                for k in 0.. {
                    let from = (at * RATE) as usize;
                    if from + 90 >= push.len() {
                        break;
                    }
                    // Quatre cylindres, jamais tout à fait égaux.
                    let loud = [1.0, 0.72, 0.9, 0.66][k % 4] * h.dice.range(0.85, 1.1);
                    for (n, v) in h.hit(0.0011, 0.3).into_iter().take(90).enumerate() {
                        push[from + n] += v * loud;
                    }
                    at += 0.0312 * h.dice.range(0.97, 1.03);
                }
                let case = [(64.0, 0.8, 0.07), (128.0, 1.0, 0.06), (236.0, 0.8, 0.04), (410.0, 0.45, 0.025), (760.0, 0.2, 0.014)];
                (c(long).ring(0.0, 1.0, &push, &case).hiss((0.0, long), 0.1, |_| (520.0, 0.7), |_| 1.0).dark(1200.0), 0.26)
            }
            // Les patins se posent l'un après l'autre : un cliquetis sourd, sans note.
            Self::Tracks => {
                let long = 4.0 + SEAM;
                let mut c = c(long).hiss((0.0, long), 0.9, |_| (180.0, 0.8), |u| 0.8 + 0.2 * (u * long * 2.3 * TAU).sin());
                let mut at = 0.0;
                while at < long - 0.1 {
                    let (f, loud) = (h.dice.range(430.0, 620.0), h.dice.range(0.35, 0.8));
                    c = c.ring(at, loud, &h.hit(0.0012, 0.35), &h.body((f, 1900.0), 5, 0.035, 0.45));
                    at += 0.104 * h.dice.range(0.94, 1.06);
                }
                (c.dark(2000.0), 0.24)
            }
            // Quatre rotors dans leur carénage : de l'air brassé, et une note que l'on devine.
            Self::Rotor => {
                let long = 4.0 + SEAM;
                let blades = move |u: f32| 0.72 + 0.28 * (u * long * 13.0 * TAU).sin();
                let drift = move |f: f32, k: f32| move |u: f32| f * (1.0 + 0.006 * (u * long * k * TAU).sin());
                let c = c(long)
                    .hiss((0.0, long), 0.6, |u| (430.0 + 60.0 * (u * TAU * 3.0).sin(), 0.9), blades)
                    .hiss((0.0, long), 0.14, |_| (1500.0, 0.8), blades)
                    .tone((0.0, long), 0.12, Sine, drift(147.0, 0.5), |_| 1.0)
                    .tone((0.0, long), 0.08, Sine, drift(220.5, 0.75), |_| 1.0);
                (c.dark(2400.0), 0.2)
            }
            // Un grondement bas, des braises qui claquent par petits paquets.
            Self::Fire => {
                let long = 5.2 + SEAM;
                let slow = |u: f32, k: f32| (u * k * TAU + k).sin();
                let mut c = c(long)
                    .hiss((0.0, long), 1.5, |_| (120.0, 0.7), move |u| 0.7 + 0.2 * slow(u, 5.0) + 0.1 * slow(u, 13.0))
                    .hiss((0.0, long), 0.5, |_| (520.0, 0.6), move |u| 0.7 + 0.3 * slow(u, 7.0));
                for _ in 0..150 {
                    let (at, f) = (h.dice.range(0.0, long), h.dice.range(900.0, 2600.0));
                    let (loud, life) = (0.07 + 0.25 * h.dice.next().powi(3), h.dice.range(0.006, 0.015));
                    c = c.ring(at, loud, &h.hit(0.0002, 0.5), &h.body((f, f * 2.2), 3, life, 0.2));
                }
                for _ in 0..10 {
                    let (at, f) = (h.dice.range(0.0, long), h.dice.range(420.0, 900.0));
                    let bits = 3 + (h.dice.next() * 6.0) as usize;
                    c = c.ring(at, h.dice.range(0.18, 0.26), &h.hit(0.0003, 0.6), &h.body((f, 3400.0), 6, 0.035, 0.2)).bits(
                        &mut h,
                        (at, 0.12),
                        bits,
                        0.5,
                        (1100.0, 2600.0),
                        0.01,
                    );
                }
                (c.dark(5000.0), 0.3)
            }
            // Une douzaine d'abeilles, chacune sa note qui flotte ; de temps en temps, une passe tout près.
            Self::Bees => {
                let long = 5.2 + SEAM;
                let mut c = c(long).hiss((0.0, long), 0.12, |_| (230.0, 2.0), |_| 1.0);
                for _ in 0..12 {
                    let f = h.dice.range(172.0, 246.0);
                    let (a, b, p) = (h.dice.range(3.0, 9.0), h.dice.range(11.0, 26.0), h.dice.range(0.0, 6.0));
                    let pitch = |u: f32| f * (1.0 + 0.03 * (u * a * TAU + p).sin() + 0.012 * (u * b * TAU + p * 2.0).sin());
                    c = c.hum((0.0, long), 0.1, pitch, |u| 0.6 + 0.4 * (u * (b - a) * TAU * 0.5 + p).sin());
                }
                for (at, f) in [(0.9, 236.0), (3.1, 214.0)] {
                    let pitch = |u: f32| f * (1.06 - 0.12 * u + 0.012 * (u * 60.0).sin());
                    c = c.hum((at, 1.5), 0.24, pitch, |u| swell(u).powi(4));
                }
                (c.dark(2200.0), 0.2)
            }
            // Le cuir pousse, le feu ronfle un peu après, puis le soufflet reprend son air. Deux fois par boucle.
            Self::Bellows => {
                let turn = 2.2;
                let long = turn * 2.0 + SEAM;
                // Une bosse entre deux instants du geste.
                let bump = move |u: f32, from: f32, to: f32| {
                    let v = ((u * long).rem_euclid(turn) - from) / (to - from);
                    if (0.0..1.0).contains(&v) { swell(v.powf(0.7)) } else { 0.0 }
                };
                let blow = move |u: f32| bump(u, 0.15, 1.25);
                let roar = move |u: f32| 0.25 + bump(u, 0.25, 1.65);
                let flap = move |u: f32| 1.0 + 0.3 * (u * long * 13.0 * TAU).sin() * (u * long * 3.7 * TAU).sin();
                let mut c = c(long)
                    .hiss((0.0, long), 0.5, move |u| (360.0 + 380.0 * blow(u), 0.9), blow)
                    .hiss((0.0, long), 0.1, move |u| (1000.0 + 400.0 * blow(u), 1.6), blow)
                    .hiss((0.0, long), 1.0, move |u| (110.0 + 60.0 * roar(u), 0.9), move |u| roar(u) * flap(u))
                    .hiss((0.0, long), 0.2, |_| (560.0, 1.5), move |u| bump(u, 1.4, 2.1));
                for start in [0.0, turn] {
                    let f = h.dice.range(300.0, 380.0);
                    c = c.ring(start + 1.33, 0.4, &h.hit(0.0012, 0.2), &[(f, 1.0, 0.07), (f * 2.4, 0.4, 0.04)]).ring(
                        start + 1.5,
                        0.12,
                        &h.rub(0.4, slide(38.0, 62.0), swell),
                        &h.body((f * 1.7, 1700.0), 4, 0.02, 0.2),
                    );
                }
                for _ in 0..26 {
                    let (at, f) = (h.dice.range(0.0, long), h.dice.range(1100.0, 2600.0));
                    c = c.ring(at, h.dice.range(0.05, 0.22), &h.hit(0.0002, 0.5), &h.body((f, f * 2.0), 3, 0.009, 0.2));
                }
                (c.dark(3000.0), 0.17)
            }
            // De grosses bulles rondes qui montent sans cesse, et un filet de vapeur.
            Self::Spring => {
                let long = 5.0 + SEAM;
                let mut c = c(long).hiss((0.0, long), 0.22, |_| (380.0, 0.7), |u| 0.8 + 0.2 * (u * 9.0 * TAU).sin()).hiss(
                    (0.0, long),
                    0.05,
                    |_| (2000.0, 0.7),
                    |u| 0.7 + 0.3 * (u * 4.0 * TAU).sin(),
                );
                for _ in 0..330 {
                    let v = h.dice.next();
                    let loud = (0.08 + 0.4 * h.dice.next().powi(2)) * (1.0 - 0.5 * v);
                    c = c.bubble(h.dice.range(0.0, long), loud, 190.0 * 4.6_f32.powf(v));
                }
                (c.dark(3400.0), 0.28)
            }
            // De petites vagues qui touchent la berge, sans hâte, et l'eau qui se reprend.
            Self::Water => {
                const LAPS: [(f32, f32, f32); 5] =
                    [(0.25, 0.9, 1.0), (1.5, 0.8, 0.6), (2.45, 1.0, 0.85), (3.9, 0.75, 0.55), (4.75, 0.9, 0.8)];
                let long = 5.6 + SEAM;
                let mut c = c(long).hiss((0.0, long), 0.12, |_| (300.0, 0.7), |_| 1.0);
                for (at, lap, loud) in LAPS {
                    let shape = |u: f32| if u < 0.25 { (u * 4.0).powi(2) } else { ((1.0 - u) / 0.75).powi(2) };
                    c = c.hiss((at, lap), 0.7 * loud, |u| (380.0 + 420.0 * swell(u), 0.8), shape);
                    for _ in 0..9 {
                        let (when, f) = (at + lap * h.dice.range(0.12, 0.9), h.dice.range(330.0, 1000.0));
                        c = c.bubble(when, h.dice.range(0.08, 0.3) * loud, f);
                    }
                }
                for _ in 0..36 {
                    c = c.bubble(h.dice.range(0.0, long), h.dice.range(0.02, 0.09), h.dice.range(420.0, 1200.0));
                }
                (c.dark(3000.0), 0.17)
            }
            // Un grondement qui roule sans fin, de grosses bulles lentes, et la croûte qui se fend.
            Self::Lava => {
                let long = 5.4 + SEAM;
                let slow = |u: f32, k: f32| (u * k * TAU + k).sin();
                let mut c = c(long)
                    .hiss((0.0, long), 2.4, |_| (62.0, 0.8), move |u| 0.72 + 0.18 * slow(u, 3.0) + 0.1 * slow(u, 8.0))
                    .hiss((0.0, long), 0.9, |_| (150.0, 0.7), move |u| 0.65 + 0.35 * slow(u, 5.0))
                    .hiss((0.0, long), 0.07, |_| (1500.0, 0.6), move |u| 0.6 + 0.4 * slow(u, 7.0));
                for _ in 0..26 {
                    c = c.bubble(h.dice.range(0.0, long), h.dice.range(0.2, 0.55), h.dice.range(58.0, 150.0));
                }
                for _ in 0..44 {
                    let (at, f) = (h.dice.range(0.0, long), h.dice.range(700.0, 2100.0));
                    let (loud, life) = (0.05 + 0.2 * h.dice.next().powi(3), h.dice.range(0.008, 0.022));
                    c = c.ring(at, loud, &h.hit(0.0003, 0.6), &h.body((f, f * 2.4), 4, life, 0.2));
                }
                (c.dark(3600.0), 0.34)
            }
            // De la vapeur sous pression, qui faiblit et reprend, et l'eau qui bout dessous.
            Self::Hiss => {
                let long = 5.0 + SEAM;
                let slow = |u: f32, k: f32| (u * k * TAU + k).sin();
                let mut c = c(long)
                    .hiss((0.0, long), 0.75, |_| (3300.0, 0.6), move |u| 0.6 + 0.25 * slow(u, 4.0) + 0.15 * slow(u, 11.0))
                    .hiss((0.0, long), 0.5, |_| (900.0, 0.6), move |u| 0.65 + 0.35 * slow(u, 6.0))
                    .hiss((0.0, long), 0.8, |_| (170.0, 0.7), move |u| 0.7 + 0.3 * slow(u, 3.0));
                for _ in 0..150 {
                    let v = h.dice.next();
                    c = c.bubble(h.dice.range(0.0, long), 0.06 + 0.22 * h.dice.next().powi(2), 120.0 * 5.0_f32.powf(v));
                }
                (c.dark(6000.0), 0.24)
            }
        }
    }

    /// Ni souffle grave, ni claquement au bout, et la crête à sa place.
    fn done(self, clip: Clip, peak: f32) -> Clip {
        let mut clip = clip.thin(35.0);
        if self.lasts() {
            clip = clip.looped(SEAM);
        } else {
            let n = clip.data.len();
            let fade = (n / 6).min((RATE * 0.04) as usize);
            for k in 0..fade {
                clip.data[n - 1 - k] *= k as f32 / fade as f32;
            }
        }
        level(&mut clip.data, peak);
        clip
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn top(data: &[f32]) -> f32 {
        data.iter().fold(0.0, |a, v| a.max(v.abs()))
    }

    #[test]
    fn all_is_complete_and_in_order() {
        assert!(Craft::ALL.iter().enumerate().all(|(k, c)| *c as usize == k));
        assert_eq!(Craft::Rotor as usize + 1, Craft::ALL.len());
    }

    #[test]
    fn takes_are_clean() {
        for craft in Craft::ALL {
            for take in 0..craft.count() {
                let data = craft.make(take).data;
                let peak = top(&data);
                assert!((0.14..=0.56).contains(&peak), "{craft:?} {take} : crête {peak}");
                let mean = data.iter().sum::<f32>() / data.len() as f32;
                assert!(mean.abs() < 1e-3, "{craft:?} {take} : décalage {mean}");
                if !craft.lasts() {
                    let (first, last) = (data[0].abs(), data[data.len() - 1].abs());
                    assert!(first < 0.02 && last < 0.02, "{craft:?} {take} : bouts {first} {last}");
                }
            }
        }
    }

    #[test]
    fn tools_strike_at_once() {
        for craft in Craft::ALL.into_iter().filter(|c| !c.lasts()) {
            // Ce qui se frappe est au plus fort aussitôt ; le reste s'entend au moins tout de suite.
            let least = match craft {
                Craft::Berries
                | Craft::Net
                | Craft::Step
                | Craft::Snow
                | Craft::Goat
                | Craft::Paw
                | Craft::Claw
                | Craft::Stomp => 0.3,
                _ => 0.999,
            };
            for take in 0..craft.count() {
                let data = craft.make(take).data;
                let early = top(&data[..(RATE * 0.01) as usize]) / top(&data);
                assert!(early >= least, "{craft:?} {take} : {early}");
            }
        }
    }

    #[test]
    fn loops_have_no_seam() {
        for craft in Craft::ALL.into_iter().filter(|c| c.lasts()) {
            let data = craft.make(0).data;
            let most = data.windows(2).fold(0.0_f32, |a, w| a.max((w[1] - w[0]).abs()));
            let seam = (data[0] - data[data.len() - 1]).abs();
            assert!((3.0..=6.0).contains(&(data.len() as f32 / RATE)));
            assert!(seam <= most, "{craft:?} : {seam} contre {most}");
        }
    }
}
