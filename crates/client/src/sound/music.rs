//! La musique : un thème, et l'habit que chaque époque lui donne. Le menu a le sien.
//!
//! Deux mélodies sur les mêmes accords. Une époque change les instruments, le pas et le tapis, jamais les notes : on
//! reconnaît l'air de la tribu quand il revient parmi les étoiles.

use std::collections::HashMap;
use std::f32::consts::TAU;

use super::synth::{Clip, Dice, RATE, Room, Wave, breath, ears, hz, knock, level, ping, string, swell, tune};
use Wave::{Reed, Sine, Tri};

const BARS: usize = 16;
/// Combien d'airs par époque.
pub const AIRS: usize = 2;
/// La force entendue de tous les airs, celle du menu, et celle des tambours de la bataille.
const FORCE: f32 = -22.6;
const FRAY: f32 = -28.0;

/// Les accords, un par mesure : la basse, puis ce que l'on égrène.
const CHORDS: [[f32; 5]; 6] = [
    [45.0, 57.0, 60.0, 64.0, 71.0],
    [41.0, 57.0, 60.0, 64.0, 69.0],
    [48.0, 55.0, 62.0, 64.0, 67.0],
    [43.0, 55.0, 59.0, 62.0, 69.0],
    [38.0, 57.0, 60.0, 65.0, 69.0],
    [40.0, 55.0, 59.0, 64.0, 66.0],
];
/// Deux airs sur les mêmes accords : la suite des mesures, puis la mélodie en (temps, durée, note).
const PATHS: [[usize; BARS]; AIRS] =
    [[0, 1, 2, 3, 0, 1, 4, 3, 1, 2, 0, 5, 1, 3, 0, 0], [2, 3, 0, 1, 2, 3, 4, 1, 0, 5, 1, 2, 4, 3, 2, 2]];
const LINES: [&[(f32, f32, f32)]; AIRS] = [
    &[
        (8.0, 1.5, 76.0),
        (9.5, 0.5, 74.0),
        (10.0, 2.0, 72.0),
        (12.0, 1.0, 71.0),
        (13.0, 1.0, 74.0),
        (14.0, 2.0, 67.0),
        (16.0, 3.0, 69.0),
        (20.0, 1.0, 72.0),
        (21.0, 1.0, 76.0),
        (22.0, 2.0, 81.0),
        (24.0, 1.5, 77.0),
        (25.5, 0.5, 76.0),
        (26.0, 2.0, 74.0),
        (28.0, 3.0, 71.0),
        (36.0, 1.0, 76.0),
        (37.0, 1.0, 79.0),
        (38.0, 2.0, 76.0),
        (40.0, 1.5, 81.0),
        (41.5, 0.5, 79.0),
        (42.0, 2.0, 76.0),
        (44.0, 3.0, 71.0),
        (48.0, 1.0, 69.0),
        (49.0, 1.0, 72.0),
        (50.0, 2.0, 77.0),
        (52.0, 1.0, 74.0),
        (53.0, 1.0, 71.0),
        (54.0, 2.0, 67.0),
        (56.0, 4.0, 69.0),
    ],
    &[
        (9.0, 1.0, 72.0),
        (10.0, 1.0, 76.0),
        (11.0, 1.0, 74.0),
        (12.0, 3.0, 72.0),
        (18.0, 1.0, 67.0),
        (19.0, 1.0, 72.0),
        (20.0, 2.0, 74.0),
        (22.0, 2.0, 71.0),
        (24.0, 1.0, 77.0),
        (25.0, 1.0, 76.0),
        (26.0, 2.0, 74.0),
        (28.0, 3.0, 76.0),
        (33.0, 1.0, 76.0),
        (34.0, 2.0, 79.0),
        (36.0, 2.0, 78.0),
        (38.0, 2.0, 74.0),
        (40.0, 1.5, 76.0),
        (41.5, 0.5, 74.0),
        (42.0, 2.0, 72.0),
        (44.0, 3.0, 74.0),
        (48.0, 1.0, 72.0),
        (49.0, 1.0, 74.0),
        (50.0, 2.0, 69.0),
        (52.0, 1.0, 71.0),
        (53.0, 1.0, 74.0),
        (54.0, 2.0, 71.0),
        (56.0, 4.0, 72.0),
    ],
];

fn smooth(from: f32, to: f32, x: f32) -> f32 {
    let u = ((x - from) / (to - from)).clamp(0.0, 1.0);
    u * u * (3.0 - 2.0 * u)
}

/// L'air naît et s'éteint peu à peu.
fn arc(bar: usize) -> f32 {
    smooth(-1.0, 3.0, bar as f32) * (1.0 - 0.45 * smooth(13.0, 15.5, bar as f32))
}

/// Un air, en stéréo. Sans époque, celui du menu.
pub fn song(age: Option<usize>, which: usize) -> Vec<f32> {
    let mut all = match age {
        None => menu(which),
        Some(0) => tribe(which),
        Some(1) => bronze(which),
        Some(2) => castle(which),
        Some(3) => steam(which),
        Some(4) => atom(which),
        Some(_) => stars(which),
    };
    // Le dernier écho s'en va tout à fait.
    let fade = (RATE * 2.5) as usize * 2;
    let n = all.len();
    for (k, v) in all[n - fade..].iter_mut().enumerate() {
        *v *= 1.0 - smooth(0.0, 1.0, k as f32 / fade as f32);
    }
    tune(&mut all, 2, true, FORCE);
    all
}

/// L'air du menu : une harpe qui égrène les accords, une flûte ou un bois pour la mélodie, une nappe, un tambour lointain.
fn menu(which: usize) -> Vec<f32> {
    const BEAT: f32 = 60.0 / 66.0;
    let long = (BARS as f32 * 4.0 + 7.0) * BEAT;
    let mut dice = Dice::new(which as u32 + 41);
    // Ce qui est à gauche, au milieu, à droite, et ce qui part dans la salle.
    let mut left = Clip::new(long, 1);
    let mut mid = Clip::new(long, 2);
    let mut right = Clip::new(long, 3);
    for (bar, chord) in PATHS[which].iter().map(|c| CHORDS[*c]).enumerate() {
        let start = bar as f32 * 4.0;
        let full = arc(bar);
        let mut harp = |beat: f32, note: f32, amp: f32| {
            let at = (start + beat) * BEAT + dice.range(0.0, 0.018);
            let side = if note > 62.0 { &mut right.data } else { &mut left.data };
            let from = (at * RATE) as usize;
            let amp = amp * full * dice.range(0.82, 1.0);
            let n = ((3.2 * RATE) as usize).min(side.len().saturating_sub(from));
            string(&mut dice, note, 0.28, n, |k, v| side[from + k] += v * amp);
        };
        harp(0.0, chord[0], 1.7);
        harp(2.0, chord[0] + 12.0, 0.9);
        let last = bar + 2 > BARS;
        let steps: &[(f32, usize)] = match bar % 4 {
            _ if last => &[(0.0, 1), (0.5, 2), (1.0, 3), (1.5, 4)],
            1 => &[(0.5, 1), (1.0, 2), (1.5, 3), (2.5, 4), (3.0, 3)],
            3 => &[(0.5, 2), (1.0, 3), (2.0, 4), (3.0, 2), (3.5, 3)],
            _ => &[(0.5, 1), (1.0, 2), (1.5, 3), (2.0, 4), (2.5, 3), (3.0, 2)],
        };
        for (beat, k) in steps {
            harp(*beat, chord[*k], 1.15);
        }
        // La nappe déborde un peu sur la mesure suivante.
        for (k, note) in chord.iter().enumerate() {
            let f = hz(*note);
            let side = if k % 2 == 0 { &mut left } else { &mut right };
            let old = std::mem::replace(side, Clip::new(0.0, 0));
            let place = (start * BEAT, 5.0 * BEAT);
            *side = old.tone(place, 0.035 * full, Tri, move |u| f * (1.0 + 0.002 * (u * 21.0).sin()), swell);
        }
        if bar % 2 == 0 && bar > 1 && !last {
            mid = mid.tone((start * BEAT, 0.7), 0.16, Sine, |u| 74.0 * 0.62_f32.powf(u), ping);
        }
    }
    for &(beat, beats, note) in LINES[which] {
        let (at, long, f) = (beat * BEAT, (beats * 1.08) * BEAT, hz(note));
        mid =
            if which == 0 {
                // Le vibrato ne vient qu'une fois la note posée.
                let pitch = move |u: f32| f * (1.0 + 0.0045 * smooth(0.25, 0.7, u) * (u * long * 31.0).sin());
                mid.tone((at, long), 0.105, Sine, pitch, breath)
                    .tone((at, long), 0.018, Sine, move |u| pitch(u) * 2.0, breath)
                    .hiss((at, long), 0.026, move |_| (f * 2.0, 3.0), breath)
            } else {
                mid.wood(at, 0.1, note - 12.0).pluck((at, 2.6), 0.95, note, 0.3)
            };
    }
    let mut room = Room::new(2.8);
    let mut all = Vec::with_capacity(mid.data.len() * 2);
    for ((l, m), r) in left.data.iter().zip(&mid.data).zip(&right.data) {
        let (a, b) = room.pass(m * 0.8 + (l + r) * 0.4);
        all.extend([l + r * 0.35 + m + a * 0.34, r + l * 0.35 + m + b * 0.34]);
    }
    all
}

/// Où quelqu'un joue : de quel côté, et ce qu'il envoie dans la salle.
type Seat = (f32, f32);

/// La scène, où chacun vient poser ses notes, et la salle autour.
struct Stage {
    dry: Vec<f32>,
    hall: Vec<f32>,
    beat: f32,
    /// Où tombe le demi-temps : au milieu, ou plus tard quand l'air balance.
    lilt: f32,
    dice: Dice,
}

impl Stage {
    fn new(tempo: f32, lilt: f32, bars: usize, seed: usize) -> Self {
        let beat = 60.0 / tempo;
        let n = ((bars as f32 * 4.0 + 6.0) * beat * RATE) as usize;
        Self { dry: vec![0.0; n * 2], hall: vec![0.0; n], beat, lilt, dice: Dice::new(seed as u32 + 61) }
    }

    /// L'instant d'un temps de la partition.
    fn when(&self, beat: f32) -> f32 {
        let (whole, part) = (beat.floor(), beat.fract());
        let part = if part < 0.5 { part * 2.0 * self.lilt } else { self.lilt + (part - 0.5) * 2.0 * (1.0 - self.lilt) };
        (whole + part) * self.beat
    }

    fn put(&mut self, at: f32, (side, far): Seat, amp: f32, sound: &[f32]) {
        let from = (at.max(0.0) * RATE) as usize;
        let [l, r] = ears(side).map(|ear| ear * amp);
        let far = far * amp;
        for (k, v) in sound.iter().take(self.hall.len().saturating_sub(from)).enumerate() {
            let k = from + k;
            self.dry[k * 2] += v * l;
            self.dry[k * 2 + 1] += v * r;
            self.hall[k] += v * far;
        }
    }

    /// Une main n'est jamais une horloge.
    fn hand(&mut self, at: f32, seat: Seat, amp: f32, sound: &[f32]) {
        let (late, loud) = (self.dice.range(0.0, 0.014), self.dice.range(0.84, 1.0));
        self.put(at + late, seat, amp * loud, sound);
    }

    /// La salle répond, pendant tant de secondes.
    fn mix(mut self, seconds: f32) -> Vec<f32> {
        let mut room = Room::new(seconds);
        for (both, far) in self.dry.chunks_exact_mut(2).zip(&self.hall) {
            let (l, r) = room.pass(*far);
            both[0] += l;
            both[1] += r;
        }
        self.dry
    }
}

/// Un instrument dont chaque note ne se fabrique qu'une fois.
struct Kit {
    make: fn(f32) -> Vec<f32>,
    done: HashMap<i32, Vec<f32>>,
}

impl Kit {
    fn new(make: fn(f32) -> Vec<f32>) -> Self {
        Self { make, done: HashMap::new() }
    }
    fn note(&mut self, note: f32) -> &[f32] {
        self.done.entry(note as i32).or_insert_with(|| (self.make)(note))
    }
}

/// Un son prêt à poser, sa crête à 1.
fn ready(mut clip: Clip) -> Vec<f32> {
    level(&mut clip.data, 1.0);
    clip.data
}

/// Une peau tendue : la main la creuse, la note retombe aussitôt.
fn skin(note: f32) -> Vec<f32> {
    let f = hz(note);
    let life = (0.62 * (100.0 / f).powf(0.45)).min(0.9);
    let drop = move |u: f32| f * (1.0 + 0.6 * (-u * 26.0 * life).exp());
    ready(
        Clip::new(life + 0.1, note as u32)
            .tone((0.0, life), 1.0, Sine, drop, |u| (-5.0 * u).exp())
            .tone((0.0, life * 0.5), 0.5, Sine, move |u| drop(u) * 1.59, |u| (-5.0 * u).exp())
            .tone((0.0, life * 0.35), 0.4, Sine, move |u| drop(u) * 2.3, |u| (-5.0 * u).exp())
            .tone((0.0, life * 0.25), 0.25, Sine, move |u| drop(u) * 3.5, |u| (-5.0 * u).exp())
            .hiss((0.0, 0.05), 0.5, move |_| ((f * 6.0).min(1500.0), 0.8), ping),
    )
}

/// Un tambour de guerre, frappé d'un bâton : ses harmoniques tiennent, et l'on suit le rythme sur de petites enceintes.
fn war(note: f32) -> Vec<f32> {
    let f = hz(note);
    let drop = move |u: f32| f * (1.0 + 0.35 * (-u * 24.0).exp());
    let mut clip = Clip::new(1.1, note as u32);
    for (over, loud, life) in
        [(1.0, 0.75, 0.9), (1.59, 0.75, 0.7), (2.14, 0.6, 0.55), (2.65, 0.5, 0.45), (3.6, 0.42, 0.34), (5.1, 0.24, 0.22)]
    {
        clip = clip.tone((0.0, life), loud, Sine, move |u| drop(u * life) * over, |u| (-5.0 * u).exp());
    }
    ready(clip.hiss((0.0, 0.06), 0.9, |_| (620.0, 0.9), ping).dark(2200.0))
}

/// Une lame de bois sur sa calebasse.
fn blade(note: f32) -> Vec<f32> {
    let f = hz(note);
    let clip = Clip::new(1.2, note as u32).ring(
        0.0,
        1.0,
        &knock(0.0011),
        &[(f, 1.0, 0.95), (f * 3.93, 0.5, 0.16), (f * 9.2, 0.2, 0.05)],
    );
    ready(clip.hiss((0.0, 0.012), 0.02, |_| (1300.0, 1.0), ping).dark(4200.0))
}

/// Un souffle dans un os percé : la note se cherche un instant, puis tremble.
fn bone(note: f32, long: f32) -> Vec<f32> {
    let f = hz(note);
    let pitch = move |u: f32| {
        let t = u * long;
        f * (1.0 - 0.05 * (-t * 24.0).exp()) * (1.0 + 0.006 * smooth(0.25, 0.8, t) * (t * 32.0).sin())
    };
    Clip::new(long, note as u32)
        .tone((0.0, long), 1.0, Sine, pitch, breath)
        .tone((0.0, long), 0.14, Sine, move |u| pitch(u) * 2.0, breath)
        .tone((0.0, long), 0.05, Sine, move |u| pitch(u) * 3.0, breath)
        .hiss((0.0, long), 0.1, move |_| (f, 7.0), breath)
        .hiss((0.0, long), 0.3, move |_| (f * 2.4, 1.1), breath)
        .data
}

/// Des gens qui fredonnent, bouche fermée.
fn choir(note: f32) -> Vec<f32> {
    let one = |seed: u32, off: f32| Clip::new(3.9, seed).sing((0.0, 3.9), "mm-", note + off);
    let mut all = one(note as u32, -0.06);
    for (v, w) in all.data.iter_mut().zip(one(note as u32 + 90, 0.07).data) {
        *v += w;
    }
    let n = all.data.len() as f32;
    for (k, v) in all.data.iter_mut().enumerate() {
        *v *= swell(k as f32 / n).powf(0.6);
    }
    ready(all.dark(1200.0))
}

/// Des graines qui roulent dans leur gousse.
fn seeds(_: f32) -> Vec<f32> {
    ready(Clip::new(0.16, 5).grains((0.0, 0.09), 1.0, 26, 0.012, (2200.0, 4600.0)))
}

/// La tribu : des peaux, des lames, un os, et la tribu elle-même.
fn tribe(which: usize) -> Vec<f32> {
    let mut s = Stage::new(80.0, 0.5, BARS, which);
    let (mut drum, mut wood, mut hum, mut seed) = (Kit::new(skin), Kit::new(blade), Kit::new(choir), Kit::new(seeds));
    for (bar, chord) in PATHS[which].iter().map(|c| CHORDS[*c]).enumerate() {
        let (start, full, last) = (bar as f32 * 4.0, arc(bar), bar + 1 == BARS);
        // Un cœur qui bat, et deux mains qui lui répondent.
        let beats: &[(f32, f32, f32)] = match bar % 4 {
            _ if last => &[(0.0, 36.0, 0.38), (0.5, 36.0, 0.2)],
            _ if bar < 2 => &[(0.0, 36.0, 0.38), (0.5, 36.0, 0.2), (2.0, 36.0, 0.3)],
            3 => &[
                (0.0, 36.0, 0.38),
                (0.5, 36.0, 0.2),
                (1.5, 55.0, 0.2),
                (2.0, 43.0, 0.27),
                (2.5, 55.0, 0.17),
                (2.75, 55.0, 0.13),
                (3.0, 50.0, 0.22),
                (3.5, 43.0, 0.25),
            ],
            _ => &[(0.0, 36.0, 0.38), (0.5, 36.0, 0.2), (1.5, 55.0, 0.2), (2.0, 43.0, 0.27), (2.5, 55.0, 0.15), (3.5, 55.0, 0.2)],
        };
        for &(beat, note, amp) in beats {
            let seat = if note < 40.0 { (0.0, 0.1) } else { (if note > 52.0 { 0.35 } else { -0.3 }, 0.16) };
            s.hand(s.when(start + beat), seat, amp * full, drum.note(note));
        }
        for k in 0..if last { 0 } else { 4 } {
            s.hand(s.when(start + k as f32 + 0.5), (0.5, 0.2), 0.03 * full, seed.note(0.0));
        }
        let steps: &[(f32, usize)] = match bar % 2 {
            _ if last => &[(0.0, 1), (1.0, 3)],
            0 => &[(0.0, 1), (1.0, 3), (1.5, 2), (2.5, 4), (3.0, 3)],
            _ => &[(0.0, 2), (1.0, 1), (1.5, 3), (3.0, 2), (3.5, 1)],
        };
        for &(beat, k) in steps {
            s.hand(s.when(start + beat), (-0.4, 0.2), 0.15 * full, wood.note(chord[k]));
        }
        // La basse et sa voisine, du plus grave au plus doux.
        let low = if chord[0] < 43.0 { chord[0] + 12.0 } else { chord[0] };
        s.put(s.when(start) - 0.1, (-0.15, 0.3), 0.1 * full, hum.note(low));
        s.put(s.when(start) - 0.05, (0.25, 0.3), 0.06 * full, hum.note(chord[1]));
    }
    for &(beat, beats, note) in LINES[which] {
        let at = s.when(beat);
        let long = s.when(beat + beats) - at;
        if which == 0 || beat >= 32.0 {
            s.put(at, (0.12, 0.5), if which == 0 { 0.14 } else { 0.1 }, &bone(note, long * 1.02));
        }
        if which == 1 || beat >= 32.0 {
            s.hand(at, (-0.2, 0.25), if which == 1 { 0.3 } else { 0.12 }, wood.note(note - 12.0));
        }
    }
    s.mix(1.8)
}

/// Une corde de boyau sur une écaille de tortue.
fn lyre(note: f32) -> Vec<f32> {
    let mut clip = Clip::new(2.2, note as u32 + 7).pluck((0.0, 2.2), 1.0, note, 0.62);
    // La caisse, petite, ne rend que le milieu.
    clip = clip.thin(110.0).ring(0.0, 0.012, &knock(0.0012), &[(310.0, 1.0, 0.07), (560.0, 0.6, 0.05)]);
    ready(clip.dark(3400.0))
}

/// Un roseau, un peu pincé. Le hautbois double en a deux.
fn pipe(note: f32, long: f32) -> Vec<f32> {
    let f = hz(note);
    let pitch = move |u: f32| {
        let t = u * long;
        f * (1.0 - 0.03 * (-t * 30.0).exp()) * (1.0 + 0.004 * smooth(0.3, 0.9, t) * (t * 30.0).sin())
    };
    let shape = |u: f32| (u * long / 0.05).min(1.0) * ((1.0 - u) * long / 0.09).min(1.0);
    let clip = Clip::new(long, note as u32 + 3).tone((0.0, long), 0.75, Reed, pitch, shape).tone(
        (0.0, long),
        0.35,
        Reed,
        move |u| pitch(u) * 1.003,
        shape,
    );
    clip.dark(1900.0).data
}

/// Le bourdon du second tuyau, une mesure entière.
fn low_pipe(note: f32) -> Vec<f32> {
    ready(Clip::new(3.5, note as u32).tone((0.0, 3.5), 1.0, Reed, move |_| hz(note), breath).dark(900.0))
}

/// Deux petites cymbales au bout des doigts.
fn finger(_: f32) -> Vec<f32> {
    let modes = [(2430.0, 1.0, 0.9), (2451.0, 0.8, 0.8), (4390.0, 0.35, 0.4)];
    ready(Clip::new(1.1, 9).ring(0.0, 1.0, &knock(0.0003), &modes).dark(5200.0))
}

/// Le bronze : une lyre qui boite, trois, trois et deux, et un hautbois double.
fn bronze(which: usize) -> Vec<f32> {
    let mut s = Stage::new(72.0, 0.5, BARS, which + 10);
    let (mut strings, mut drone, mut drum, mut ting) = (Kit::new(lyre), Kit::new(low_pipe), Kit::new(skin), Kit::new(finger));
    for (bar, chord) in PATHS[which].iter().map(|c| CHORDS[*c]).enumerate() {
        let (start, full, last) = (bar as f32 * 4.0, arc(bar), bar + 1 == BARS);
        if last || bar % 8 == 0 {
            // Un accord raclé, du grave à l'aigu.
            for (k, note) in chord.into_iter().enumerate() {
                s.hand(s.when(start) + 0.045 * k as f32, (-0.3 + 0.12 * k as f32, 0.2), 0.3 * full, strings.note(note));
            }
        } else {
            let turn: [usize; 8] = if bar % 2 == 0 { [0, 1, 3, 2, 4, 3, 1, 3] } else { [0, 2, 3, 4, 2, 1, 3, 2] };
            for (k, string) in turn.into_iter().enumerate() {
                let amp = if [0, 3, 6].contains(&k) { 0.32 } else { 0.17 };
                let side = -0.35 + 0.1 * string as f32;
                s.hand(s.when(start + k as f32 * 0.5), (side, 0.2), amp * full, strings.note(chord[string]));
            }
            if bar > 1 {
                for (beat, note, amp) in [(0.0, 41.0, 0.26), (1.5, 48.0, 0.15), (3.0, 48.0, 0.18)] {
                    s.hand(s.when(start + beat), (0.3, 0.2), amp * full, drum.note(note));
                }
                if bar % 2 == 1 {
                    s.hand(s.when(start + 3.0), (0.5, 0.5), 0.022 * full, ting.note(0.0));
                }
            }
        }
        // La basse de l'accord, ramenée là où ce tuyau joue.
        let low = if chord[0] < 45.0 { chord[0] + 12.0 } else { chord[0] };
        s.put(s.when(start), (0.2, 0.25), 0.05 * full, drone.note(low));
    }
    for &(beat, beats, note) in LINES[which] {
        let at = s.when(beat);
        let long = s.when(beat + beats) - at;
        if which == 0 || beat >= 32.0 {
            s.put(at, (0.15, 0.3), if which == 0 { 0.13 } else { 0.08 }, &pipe(note, long * 0.98));
        }
        if which == 1 || beat >= 32.0 {
            let amp = if which == 1 { 0.6 } else { 0.24 };
            s.hand(at, (-0.1, 0.25), amp, strings.note(note));
            // Une note longue se double à l'octave, comme on gratte deux fois.
            if beats >= 2.0 {
                s.hand(at + s.beat, (-0.1, 0.25), amp * 0.45, strings.note(note - 12.0));
            }
        }
    }
    s.mix(1.6)
}

fn harp(note: f32) -> Vec<f32> {
    ready(Clip::new(3.0, note as u32 + 17).pluck((0.0, 3.0), 1.0, note, 0.3))
}

/// La flûte à bec : un petit « t » de langue, puis une note droite, presque sans souffle.
fn recorder(note: f32, long: f32) -> Vec<f32> {
    let f = hz(note);
    let pitch = move |u: f32| {
        let t = u * long;
        f * (1.0 - 0.012 * (-t * 45.0).exp()) * (1.0 + 0.0028 * smooth(0.45, 1.1, t) * (t * 29.0).sin())
    };
    let shape = |u: f32| (u * long / 0.03).min(1.0) * ((1.0 - u) * long / 0.07).min(1.0);
    Clip::new(long, note as u32 + 21)
        .tone((0.0, long), 1.0, Tri, pitch, shape)
        .tone((0.0, long), 0.1, Sine, move |u| pitch(u) * 2.0, shape)
        .hiss((0.0, 0.035), 0.55, move |_| (f * 3.0, 1.6), ping)
        .hiss((0.0, long), 0.05, move |_| (f * 2.0, 2.0), shape)
        .data
}

/// Une vielle qui tourne sans fin sur la même note.
fn wheel(note: f32) -> Vec<f32> {
    let one = |seed: u32, off: f32| {
        let f = hz(note + off);
        Clip::new(16.0, seed).tone(
            (0.0, 16.0),
            1.0,
            Reed,
            move |u| f * (1.0 + 0.0012 * (u * 90.0).sin()),
            |u| (swell(u) * 2.2).min(1.0) * (0.88 + 0.12 * (u * 16.0 * 0.9 * TAU).sin()),
        )
    };
    let mut all = one(1, -0.05);
    for (v, w) in all.data.iter_mut().zip(one(2, 0.05).data) {
        *v += w;
    }
    ready(all.dark(620.0))
}

/// La note au-dessus, sans quitter la gamme.
fn above(note: f32) -> f32 {
    note + if [4, 11].contains(&(note as i32 % 12)) { 1.0 } else { 2.0 }
}

/// Le Moyen Âge : la harpe tourne par trois, la flûte à bec brode, le bourdon ne bouge pas.
fn castle(which: usize) -> Vec<f32> {
    let mut s = Stage::new(66.0, 2.0 / 3.0, BARS, which + 20);
    let (mut strings, mut drone, mut drum) = (Kit::new(harp), Kit::new(wheel), Kit::new(skin));
    // Une seule note tient sous tous les accords de l'air.
    let pedal = [45.0, 43.0][which];
    for part in 0..5 {
        let (at, loud) = (part as f32 * 12.0 * s.beat, [0.7, 1.0, 1.0, 1.0, 0.6][part]);
        s.put(at, (-0.25, 0.2), 0.055 * loud, drone.note(pedal));
        s.put(at, (0.25, 0.2), 0.03 * loud, drone.note(pedal + 12.0));
    }
    for (bar, chord) in PATHS[which].iter().map(|c| CHORDS[*c]).enumerate() {
        let (start, full, last) = (bar as f32 * 4.0, arc(bar), bar + 1 == BARS);
        // Douze triolets par mesure, dont on laisse tomber quelques-uns.
        let turn: &[(usize, usize)] = match bar % 2 {
            _ if last => &[(0, 0), (1, 1), (2, 2), (3, 3), (4, 4)],
            0 => &[(0, 0), (1, 1), (2, 2), (3, 3), (4, 2), (5, 4), (6, 5), (7, 1), (8, 2), (9, 3), (11, 2)],
            _ => &[(0, 0), (2, 1), (3, 2), (4, 3), (5, 4), (6, 5), (8, 2), (9, 4), (10, 3), (11, 2)],
        };
        for &(third, k) in turn {
            let note = if k == 5 { chord[0] + 12.0 } else { chord[k] };
            let (at, amp) = ((start + third as f32 / 3.0) * s.beat, if third % 3 == 0 { 0.3 } else { 0.2 });
            s.hand(at, (if note > 62.0 { 0.4 } else { -0.4 }, 0.28), amp * full, strings.note(note));
        }
        if bar > 1 && !last {
            for (beat, note, amp) in [(0.0, 40.0, 0.2), (1.5, 52.0, 0.08), (2.0, 47.0, 0.13), (3.5, 52.0, 0.09)] {
                s.hand(s.when(start + beat), (0.1, 0.35), amp * full, drum.note(note));
            }
        }
    }
    for &(beat, beats, note) in LINES[which] {
        let at = s.when(beat);
        let long = s.when(beat + beats) - at;
        if which == 0 || beat >= 32.0 {
            let (seat, amp) = ((0.1, 0.4), if which == 0 { 0.13 } else { 0.085 });
            if beats >= 2.0 {
                // Une broderie avant de se poser.
                s.put(at, seat, amp, &recorder(note, 0.1));
                s.put(at + 0.095, seat, amp * 0.9, &recorder(above(note), 0.1));
                s.put(at + 0.19, seat, amp, &recorder(note, long * 0.97 - 0.19));
            } else {
                s.put(at, seat, amp, &recorder(note, long * 0.94));
            }
        }
        if which == 1 || beat >= 32.0 {
            s.hand(at, (-0.1, 0.3), if which == 1 { 0.62 } else { 0.26 }, strings.note(note));
        }
    }
    s.mix(3.2)
}

/// Une dent d'acier du peigne, et la goupille qui la lâche.
fn comb(note: f32) -> Vec<f32> {
    let f = hz(note);
    let modes = [(f, 1.0, 1.7), (f * 2.003, 0.16, 0.8), (f * 6.27, 0.16, 0.34)];
    ready(
        Clip::new(1.9, note as u32)
            .ring(0.0, 1.0, &knock(0.00012), &modes)
            .hiss((0.0, 0.006), 0.05, |_| (3800.0, 1.2), ping)
            .dark(9000.0),
    )
}

/// Un piano droit, la sourdine de feutre baissée : le marteau s'entend autant que la corde.
fn felt(note: f32) -> Vec<f32> {
    let f = hz(note);
    let life = 3.4 * (hz(57.0) / f).powf(0.4);
    let modes: Vec<_> = (1..=7)
        .map(|n| {
            let n = n as f32;
            (f * n * (1.0 + 0.0004 * n * n).sqrt(), (-0.42 * n).exp() * 1.6, life / n.powf(0.75))
        })
        .chain([(f * 1.0015, 0.7, life * 0.8)])
        .collect();
    let clip = Clip::new(2.8, note as u32 + 31).ring(0.0, 1.0, &knock(0.0021), &modes).thin(90.0);
    ready(ready_noise(clip, 0.08).dark(2800.0))
}

/// Le feutre qui touche, et la mécanique du clavier.
fn ready_noise(mut clip: Clip, amp: f32) -> Clip {
    level(&mut clip.data, 1.0);
    clip.hiss((0.0, 0.05), amp * 4.0, |_| (260.0, 0.9), ping).hiss((0.0, 0.02), amp, |_| (1100.0, 1.0), ping)
}

/// La machine, à l'autre bout de la ville : le piston, puis la vapeur.
fn piston(note: f32) -> Vec<f32> {
    let clip = Clip::new(0.7, note as u32);
    let clip = if note < 1.0 {
        clip.tone((0.0, 0.3), 1.0, Sine, |u| 78.0 * 0.6_f32.powf(u), ping).hiss((0.0, 0.1), 0.5, |_| (210.0, 1.0), ping)
    } else {
        clip.hiss((0.0, 0.6), 1.0, |u| (620.0 + 500.0 * u, 0.8), |u| swell(u.sqrt()) * (1.0 - u))
    };
    ready(clip.dark(900.0))
}

/// L'industrie : une boîte à musique, un piano étouffé, et la machine qui ne s'arrête jamais.
fn steam(which: usize) -> Vec<f32> {
    let mut s = Stage::new(76.0, 0.5, BARS, which + 30);
    let (mut tines, mut keys, mut engine) = (Kit::new(comb), Kit::new(felt), Kit::new(piston));
    let beat = s.beat;
    // Le ressort est au bout : les dernières mesures ralentissent.
    let slow = move |at: f32| at + (at / beat - 56.0).max(0.0).powi(2) * 0.011 * beat;
    for (bar, chord) in PATHS[which].iter().map(|c| CHORDS[*c]).enumerate() {
        let (start, full, last) = (bar as f32 * 4.0, arc(bar), bar + 1 == BARS);
        for (k, note) in [0.0, 1.0, 0.0, 1.0].into_iter().enumerate() {
            let amp = [0.05, 0.03, 0.038, 0.03][k] * (0.35 + 0.65 * full);
            s.put(slow(s.when(start + k as f32)), (0.45, 0.12), amp, engine.note(note));
        }
        let steps: &[(f32, &[usize], f32)] = match bar % 2 {
            _ if last => &[(0.0, &[0], 0.24), (0.5, &[1], 0.16), (1.0, &[3], 0.16)],
            0 => &[(0.0, &[0], 0.25), (1.0, &[1, 3], 0.14), (2.0, &[5], 0.19), (3.0, &[2, 4], 0.13)],
            _ => &[
                (0.0, &[0], 0.25),
                (1.0, &[2, 3], 0.14),
                (2.0, &[1], 0.18),
                (2.5, &[3], 0.13),
                (3.0, &[4], 0.14),
                (3.5, &[2], 0.12),
            ],
        };
        for &(beat, fingers, amp) in steps {
            for &k in fingers {
                let note = if k == 5 { chord[0] + 12.0 } else { chord[k] };
                let side = -0.3 + (note - 45.0) * 0.012;
                s.hand(slow(s.when(start + beat)), (side, 0.16), amp * full, keys.note(note));
            }
        }
        // La boîte seule ouvre l'air : deux dents qui se répondent.
        if bar < 2 {
            for (beat, k) in [(1.0, 3), (2.5, 4), (3.0, 3)] {
                s.put(s.when(start + beat), (0.3, 0.3), 0.09, tines.note(chord[k] + 12.0));
            }
        }
    }
    for &(beat, beats, note) in LINES[which] {
        let at = slow(s.when(beat));
        if which == 0 || beat >= 32.0 {
            let amp = if which == 0 { 0.24 } else { 0.14 };
            s.put(at, (0.25, 0.35), amp, tines.note(note + 12.0));
            // La boîte n'a pas de souffle : pour tenir une note, elle la rejoue à l'octave.
            if beats >= 2.0 {
                s.put(slow(s.when(beat + 1.0)), (0.3, 0.35), amp * 0.4, tines.note(note));
            }
        }
        if which == 1 || beat >= 32.0 {
            s.hand(at, (-0.05, 0.2), if which == 1 { 0.46 } else { 0.2 }, keys.note(note));
        }
    }
    s.mix(1.5)
}

/// Une lame de métal, son tube, et l'éventail qui tourne dedans.
fn vibes(note: f32) -> Vec<f32> {
    let f = hz(note);
    let modes = [(f, 1.0, 3.6), (f * 3.99, 0.3, 0.7), (f * 9.9, 0.08, 0.1)];
    let mut clip = Clip::new(3.2, note as u32).ring(0.0, 1.0, &knock(0.0012), &modes);
    for (k, v) in clip.data.iter_mut().enumerate() {
        *v *= 0.84 + 0.16 * (k as f32 / RATE * 4.6 * TAU).cos();
    }
    ready(clip.dark(5000.0))
}

/// Une corde grave que l'on tire du doigt, et le ventre de la contrebasse.
fn bass(note: f32) -> Vec<f32> {
    let f = hz(note);
    let clip = Clip::new(1.5, note as u32).pluck((0.0, 1.5), 0.7, note, 0.24);
    let clip = clip.tone((0.0, 1.1), 0.35, Sine, move |u| f * (1.0 + 0.02 * (-u * 30.0).exp()), |u| (-3.6 * u).exp());
    ready(clip.hiss((0.0, 0.03), 0.25, |_| (420.0, 1.0), ping).dark(800.0))
}

/// Un balai sur une peau : il tourne, ou il tape.
fn brush(note: f32) -> Vec<f32> {
    let clip = Clip::new(0.75, note as u32 + 2);
    ready(if note < 1.0 {
        clip.hiss((0.0, 0.7), 1.0, |u| (2600.0 + 1500.0 * swell(u), 0.7), |u| swell(u).powf(1.5))
    } else {
        clip.hiss((0.0, 0.14), 1.0, |_| (3200.0, 0.7), ping).tone((0.0, 0.06), 0.25, Sine, |_| 190.0, ping)
    })
}

/// Un orgue discret, derrière tout le monde.
fn organ(note: f32) -> Vec<f32> {
    let f = hz(note);
    ready(Clip::new(3.3, 1).tone((0.0, 3.3), 1.0, Sine, move |u| f * (1.0 + 0.002 * (u * 3.3 * 33.0).sin()), swell).tone(
        (0.0, 3.3),
        0.25,
        Sine,
        move |_| f * 2.0,
        swell,
    ))
}

/// L'atome : un trio de fin de soirée. Le vibraphone, la contrebasse, les balais.
fn atom(which: usize) -> Vec<f32> {
    let mut s = Stage::new(88.0, 0.64, BARS, which + 40);
    let (mut bars, mut low, mut sweep, mut back) = (Kit::new(vibes), Kit::new(bass), Kit::new(brush), Kit::new(organ));
    for (bar, chord) in PATHS[which].iter().map(|c| CHORDS[*c]).enumerate() {
        let (start, full, last) = (bar as f32 * 4.0, arc(bar), bar + 1 == BARS);
        // Quand la contrebasse a la mélodie, elle ne marche plus : elle pose la première note.
        let solo = which == 1 && (2..8).contains(&bar);
        let walk: &[(f32, f32)] = match bar % 4 {
            _ if last || solo => &[(0.0, 0.0)],
            3 => &[(0.0, 0.0), (1.0, 7.0), (2.0, 12.0), (3.0, 7.0)],
            1 => &[(0.0, 0.0), (1.5, 0.0), (2.0, 7.0)],
            _ => &[(0.0, 0.0), (2.0, 7.0), (3.5, 12.0)],
        };
        for &(beat, up) in walk {
            // Pour l'accord de mi, la quinte est un si, comme il se doit.
            s.hand(s.when(start + beat), (0.0, 0.08), 0.2 * full * if solo { 0.7 } else { 1.0 }, low.note(chord[0] + up));
        }
        for (k, note) in [0.0, 1.0, 0.0, 1.0].into_iter().enumerate() {
            if last && k > 0 {
                break;
            }
            s.hand(s.when(start + k as f32), (0.35, 0.1), [0.06, 0.09][k % 2] * full.max(0.4), sweep.note(note));
        }
        if !last {
            s.hand(s.when(start + 1.5), (0.35, 0.1), 0.035 * full, sweep.note(1.0));
            s.hand(s.when(start + 3.5), (0.35, 0.1), 0.045 * full, sweep.note(1.0));
        }
        // Deux baguettes de plus, à contretemps.
        let stabs: &[(f32, [usize; 2])] = match bar % 2 {
            _ if last => &[(0.0, [1, 3]), (0.5, [2, 4])],
            0 => &[(1.5, [2, 3]), (3.0, [1, 4])],
            _ => &[(0.5, [1, 3]), (2.5, [2, 4])],
        };
        for &(beat, pair) in stabs {
            for k in pair {
                s.hand(s.when(start + beat), (-0.4, 0.2), 0.085 * full, bars.note(chord[k]));
            }
        }
        for (k, note) in chord[1..4].iter().enumerate() {
            s.put(s.when(start) - 0.12, ([-0.5, 0.5, 0.0][k], 0.12), 0.028 * full, back.note(*note));
        }
    }
    for &(beat, beats, note) in LINES[which] {
        let at = s.when(beat);
        if which == 1 && beat < 32.0 {
            s.hand(at, (0.0, 0.1), 0.4, low.note(note - 24.0));
            continue;
        }
        s.hand(at, (-0.1, 0.28), 0.27, bars.note(note));
        if beat >= 32.0 && beats >= 2.0 {
            s.hand(at + s.beat, (-0.1, 0.28), 0.09, bars.note(note - 12.0));
        }
    }
    s.mix(1.7)
}

/// Une nappe : la même note deux fois, à peine désaccordée.
fn pad(note: f32) -> Vec<f32> {
    let f = hz(note);
    let long = 7.0;
    ready(
        Clip::new(long, 1)
            .tone((0.0, long), 1.0, Tri, move |_| f * 0.9985, swell)
            .tone((0.0, long), 1.0, Tri, move |_| f * 1.0017, swell)
            .dark(1700.0),
    )
}

/// Un grain de lumière.
fn spark(note: f32) -> Vec<f32> {
    let f = hz(note);
    let shape = |u: f32| (u * 90.0).min(1.0) * (-5.5 * u).exp();
    ready(Clip::new(1.3, 1).tone((0.0, 1.3), 1.0, Sine, move |_| f, shape).tone((0.0, 0.5), 0.12, Sine, move |_| f * 2.0, shape))
}

/// Un doigt mouillé sur le bord d'un verre.
fn glass(note: f32, long: f32) -> Vec<f32> {
    let f = hz(note);
    let shape = move |u: f32| smooth(0.0, 0.16, u * long) * (1.0 - smooth(0.45, 1.0, u)).powi(2);
    let pitch = move |u: f32| f * (1.0 + 0.003 * smooth(0.4, 1.2, u * long) * (u * long * 27.0).sin());
    Clip::new(long, note as u32)
        .tone((0.0, long), 1.0, Sine, pitch, shape)
        .tone((0.0, long), 0.09, Sine, move |u| pitch(u) * 2.0, shape)
        .tone((0.0, long * 0.7), 0.05, Sine, move |_| f * 2.76, shape)
        .data
}

/// Les étoiles : des nappes, des grains de sinus et leurs échos, et beaucoup d'air.
fn stars(which: usize) -> Vec<f32> {
    let mut s = Stage::new(60.0, 0.5, BARS, which + 50);
    let (mut cloud, mut dust) = (Kit::new(pad), Kit::new(spark));
    // Le souffle du dehors, plus ample au milieu de l'air.
    let long = BARS as f32 * 4.0;
    for side in [-0.8, 0.8] {
        let wave = move |u: f32| swell(u) * (0.65 + 0.35 * (u * 5.0 * TAU + side).sin());
        let air =
            Clip::new(long, (side * 10.0) as i32 as u32).hiss((0.0, long), 1.0, |u| (3200.0 + 1800.0 * swell(u), 0.6), wave);
        s.put(0.0, (side, 0.2), 0.08, &air.data);
    }
    // Un grain, et trois échos qui passent d'un côté à l'autre.
    let mut echo = |s: &mut Stage, at: f32, amp: f32, note: f32| {
        for k in 0..4 {
            let side = [0.1, 0.65, -0.65, 0.4][k];
            s.put(at + 0.75 * s.beat * k as f32, (side, 0.3), amp * 0.5_f32.powi(k as i32), dust.note(note));
        }
    };
    let s_beat = s.beat;
    for (bar, chord) in PATHS[which].iter().map(|c| CHORDS[*c]).enumerate() {
        let (start, full, last) = (bar as f32 * 4.0, arc(bar), bar + 1 == BARS);
        for (k, note) in chord.iter().enumerate() {
            let amp = [0.05, 0.05, 0.055, 0.055, 0.05][k];
            s.put(s.when(start) - 1.2, ([0.0, -0.6, 0.6, -0.3, 0.3][k], 0.3), amp * (0.3 + 0.7 * full), cloud.note(*note));
        }
        let turn: &[(f32, usize)] = match bar % 4 {
            _ if last => &[(0.0, 1), (1.0, 3), (2.0, 4)],
            0 => &[(0.0, 1), (0.5, 2), (1.0, 3), (1.5, 4), (2.5, 3), (3.0, 2)],
            1 => &[(0.5, 4), (1.0, 3), (2.0, 2), (3.0, 3)],
            2 => &[(0.0, 2), (0.5, 3), (1.0, 4), (2.0, 3), (2.5, 2), (3.0, 1)],
            _ => &[(1.0, 1), (1.5, 2), (2.0, 3), (3.0, 4)],
        };
        for &(beat, k) in turn {
            let at = s.when(start + beat);
            echo(&mut s, at, 0.05 * full, chord[k] + 12.0);
            // Et un reflet, si haut qu'on le devine.
            echo(&mut s, at + 0.25 * s_beat, 0.022 * full, chord[k] + 24.0);
        }
    }
    for &(beat, beats, note) in LINES[which] {
        let at = s.when(beat);
        if which == 0 || beat >= 32.0 {
            // La note reste dans l'air bien après la suivante.
            s.put(at, (0.0, 0.6), if which == 0 { 0.13 } else { 0.09 }, &glass(note, beats * s.beat + 1.2));
        }
        if which == 1 || beat >= 32.0 {
            echo(&mut s, at, if which == 1 { 0.17 } else { 0.05 }, note);
        }
    }
    s.mix(5.5)
}

/// La bataille : de grands tambours, au loin, qui ne finissent jamais. La queue du dernier coup revient sous le premier.
pub fn fray() -> Vec<f32> {
    // Quatre mesures : (temps, peau, force). La dernière roule vers le début.
    const LOW: f32 = 38.0;
    const MID: f32 = 45.0;
    const TOP: f32 = 52.0;
    const BEATS: [&[(f32, f32, f32)]; 4] = [
        &[
            (0.0, LOW, 1.0),
            (0.75, MID, 0.4),
            (1.5, LOW, 0.7),
            (2.0, TOP, 0.34),
            (2.5, MID, 0.5),
            (3.0, LOW, 0.6),
            (3.5, TOP, 0.34),
        ],
        &[
            (0.0, LOW, 1.0),
            (0.75, MID, 0.4),
            (1.5, LOW, 0.7),
            (2.5, MID, 0.5),
            (2.75, MID, 0.34),
            (3.25, TOP, 0.4),
            (3.5, MID, 0.4),
        ],
        &[
            (0.0, LOW, 1.0),
            (0.75, MID, 0.4),
            (1.5, LOW, 0.7),
            (2.0, TOP, 0.34),
            (2.5, MID, 0.5),
            (3.0, LOW, 0.6),
            (3.5, TOP, 0.34),
        ],
        &[
            (0.0, LOW, 1.0),
            (0.5, MID, 0.3),
            (1.0, LOW, 0.7),
            (1.5, MID, 0.4),
            (2.0, TOP, 0.24),
            (2.25, TOP, 0.28),
            (2.5, MID, 0.36),
            (2.75, TOP, 0.32),
            (3.0, MID, 0.46),
            (3.25, MID, 0.5),
            (3.5, LOW, 0.7),
        ],
    ];
    let mut s = Stage::new(96.0, 0.5, BEATS.len(), 70);
    let turn = (16.0 * s.beat * RATE) as usize * 2;
    let mut drum = Kit::new(war);
    for (bar, beats) in BEATS.iter().enumerate() {
        for &(beat, note, amp) in *beats {
            let seat = (
                if note == TOP {
                    0.4
                } else if note == MID {
                    -0.35
                } else {
                    0.0
                },
                0.22,
            );
            s.hand(s.when(bar as f32 * 4.0 + beat), seat, amp * 0.4, drum.note(note));
        }
    }
    let mut all = s.mix(1.4);
    for k in turn..all.len().min(turn * 2) {
        all[k - turn] += all[k];
    }
    all.truncate(turn);
    tune(&mut all, 2, true, FRAY);
    all
}

#[cfg(test)]
mod tests {
    use super::super::synth::heard;
    use super::*;

    #[test]
    fn songs_stay_in_their_bars() {
        for line in LINES {
            assert!(line.windows(2).all(|w| w[0].0 + w[0].1 <= w[1].0 + 1e-3));
            assert!(line.last().is_some_and(|l| l.0 + l.1 <= BARS as f32 * 4.0));
        }
    }

    #[test]
    fn every_age_plays_at_the_same_force() {
        // Un air du menu, et un de chaque époque ; les autres se fabriquent de même.
        let airs = std::iter::once(song(None, 0)).chain((0..6).map(|age| song(Some(age), age % AIRS)));
        for (k, air) in airs.enumerate() {
            let force = heard(&air, 2, true);
            assert!((force - FORCE).abs() < 0.7, "air {k} : {force}");
            assert!((40.0..75.0).contains(&(air.len() as f32 / 2.0 / RATE)), "air {k}");
            let top = air.iter().fold(0.0_f32, |a, v| a.max(v.abs()));
            assert!(top <= 0.7 && air[air.len() - 1].abs() < 1e-3, "air {k} : crête {top}");
        }
    }

    #[test]
    fn the_drums_turn_without_a_seam() {
        let all = fray();
        let most = all.windows(3).fold(0.0_f32, |a, w| a.max((w[2] - w[0]).abs()));
        assert!((all[0] - all[all.len() - 2]).abs() <= most && (all[1] - all[all.len() - 1]).abs() <= most);
        assert!((9.0..12.0).contains(&(all.len() as f32 / 2.0 / RATE)));
    }
}
