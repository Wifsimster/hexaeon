//! La bande : un son sorti de l'atelier, et de quel côté on l'entend.
//!
//! Le son dans l'espace de Bevy ne convient pas : sa force change avec l'angle, et il garde en mémoire une copie de tout ce
//! qui tourne en boucle. Ici, le côté est la seule chose qui bouge, et il peut bouger pendant que le son joue.

use std::sync::Arc;
use std::sync::atomic::{AtomicU32, Ordering::Relaxed};
use std::time::Duration;

use bevy::audio::{ChannelCount, Decodable, Sample, SampleRate, Source};
use bevy::prelude::*;

use super::synth::{RATE, ears};

/// Les échantillons, partagés par tous ceux qui les jouent. En stéréo, gauche et droite alternent.
#[derive(Clone)]
pub struct Reel {
    data: Arc<[i16]>,
    wide: bool,
}

impl Reel {
    pub fn new(data: &[f32], wide: bool) -> Self {
        Self { data: data.iter().map(|v| (v.clamp(-1.0, 1.0) * 32_767.0) as i16).collect(), wide }
    }

    pub fn bytes(&self) -> usize {
        self.data.len() * 2
    }

    /// Un fichier WAV en mémoire, pour écouter les essais.
    #[cfg(test)]
    pub fn wav(&self) -> Vec<u8> {
        let (bytes, rate, channels) = (self.bytes() as u32, RATE as u32, if self.wide { 2_u16 } else { 1 });
        let mut out = Vec::with_capacity(44 + self.bytes());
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
        out.extend(self.data.iter().flat_map(|v| v.to_le_bytes()));
        out
    }
}

/// D'où vient un son : -1 à gauche, 0 au milieu, 1 à droite. Qui en garde une copie peut le déplacer.
#[derive(Clone, Default)]
pub struct Side(Arc<AtomicU32>);

impl Side {
    pub fn new(side: f32) -> Self {
        Self(Arc::new(AtomicU32::new(side.to_bits())))
    }
    pub fn turn(&self, side: f32) {
        self.0.store(side.to_bits(), Relaxed);
    }
    fn get(&self) -> f32 {
        f32::from_bits(self.0.load(Relaxed)).clamp(-1.0, 1.0)
    }
}

/// Une bande prête à tourner.
#[derive(Asset, TypePath, Clone)]
pub struct Tape {
    pub reel: Reel,
    pub side: Side,
    pub speed: f32,
    pub looped: bool,
}

/// La tête de lecture. Elle rend toujours deux voies.
pub struct Head {
    tape: Tape,
    frame: usize,
    right: Option<f32>,
    side: f32,
    ears: [f32; 2],
}

impl Head {
    /// On ne regarde où tourner la tête que toutes les 32 images de son, et l'on y va en douceur.
    const TURN: usize = 32;
}

impl Iterator for Head {
    type Item = Sample;

    fn next(&mut self) -> Option<Sample> {
        if let Some(right) = self.right.take() {
            return Some(right);
        }
        let (data, step) = (&self.tape.reel.data, if self.tape.reel.wide { 2 } else { 1 });
        if (self.frame + 1) * step > data.len() {
            if !self.tape.looped || data.is_empty() {
                return None;
            }
            self.frame = 0;
        }
        if self.frame.is_multiple_of(Self::TURN) {
            self.side += (self.tape.side.get() - self.side) * 0.02;
            self.ears = ears(self.side);
        }
        let at = |k: usize| f32::from(data[self.frame * step + k]) / 32_767.0;
        let (left, right) = (at(0) * self.ears[0], at(step - 1) * self.ears[1]);
        self.frame += 1;
        self.right = Some(right);
        Some(left)
    }
}

impl Source for Head {
    fn current_span_len(&self) -> Option<usize> {
        None
    }
    fn channels(&self) -> ChannelCount {
        ChannelCount::MIN.saturating_add(1)
    }
    /// Jouer plus vite, c'est dire que la bande tourne plus vite.
    fn sample_rate(&self) -> SampleRate {
        SampleRate::new((RATE * self.tape.speed) as u32).unwrap_or(SampleRate::MIN)
    }
    fn total_duration(&self) -> Option<Duration> {
        None
    }
}

impl Decodable for Tape {
    type Decoder = Head;

    fn decoder(&self) -> Head {
        let side = self.side.get();
        Head { tape: self.clone(), frame: 0, right: None, side, ears: ears(side) }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tape(side: f32, looped: bool) -> Tape {
        let data: Vec<f32> = (0..4410).map(|k| 0.5 * (k as f32 * 0.0626).sin()).collect();
        Tape { reel: Reel::new(&data, false), side: Side::new(side), speed: 1.0, looped }
    }

    /// La force de chaque oreille.
    fn both(samples: &[f32]) -> [f32; 2] {
        [0, 1].map(|ear| samples.iter().skip(ear).step_by(2).map(|v| v * v).sum::<f32>())
    }

    #[test]
    fn what_happens_on_the_left_is_heard_on_the_left() {
        let [left, mid, right] = [-0.6, 0.0, 0.6].map(|side| both(&tape(side, false).decoder().collect::<Vec<_>>()));
        assert!(left[0] > 3.0 * left[1] && right[1] > 3.0 * right[0]);
        assert!((mid[0] - mid[1]).abs() < 1e-3);
        // De quelque côté que ce soit, la force est la même.
        for side in [left, right] {
            assert!(((side[0] + side[1]) / (mid[0] + mid[1]) - 1.0).abs() < 1e-3);
        }
    }

    #[test]
    fn a_sound_can_cross_the_screen() {
        let tape = tape(-0.6, true);
        let mut head = tape.decoder();
        let before = both(&head.by_ref().take(8820).collect::<Vec<_>>());
        tape.side.turn(0.6);
        let after = both(&head.by_ref().skip(44_100).take(8820).collect::<Vec<_>>());
        assert!(before[0] > 3.0 * before[1] && after[1] > 3.0 * after[0]);
    }

    #[test]
    fn a_tape_ends_unless_it_loops() {
        assert_eq!(tape(0.0, false).decoder().count(), 8820);
        assert_eq!(tape(0.0, true).decoder().take(100_000).count(), 100_000);
        let fast = Tape { speed: 1.5, ..tape(0.0, false) };
        assert_eq!(fast.decoder().sample_rate().get(), 66_150);
        // En stéréo, chaque oreille garde sa voie.
        let wide = Tape { reel: Reel::new(&[0.5, -0.5, 0.5, -0.5], true), ..tape(0.0, false) };
        let all: Vec<f32> = wide.decoder().collect();
        assert!(all.len() == 4 && all[0] > 0.49 && all[1] < -0.49);
    }
}
