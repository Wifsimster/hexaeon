//! Où un géant pose les pieds. Un pied posé ne bouge plus d'un cheveu, où que le corps aille ; les autres le rattrapent.
//! Quand il marche, c'est le chemin parcouru qui dit lequel se lève ; à l'arrêt, ou s'il tourne sur place, celui qui est
//! le plus mal placé.

use std::f32::consts::PI;

use bevy::prelude::*;

use crate::relief::smooth;

/// Sa foulée, en rayons d'hexagone, la part où un pied reste posé, et de combien il le lève.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Stride {
    pub long: f32,
    pub stand: f32,
    pub lift: f32,
}

/// Un pas hors de la foulée dure autant de secondes.
const SHIFT: f32 = 0.55;

#[derive(Clone, Copy, PartialEq, Debug)]
enum State {
    Down,
    /// En l'air depuis ce moment de la foulée.
    Swing(f32),
    /// Un pas pour se replacer : la part déjà faite.
    Shift(f32),
}

/// Un pied : où il est, vers où il pointe, de combien il est levé et penché, et d'où il est parti.
#[derive(Clone, Copy, Debug)]
pub struct Foot {
    pub at: Vec2,
    pub turn: f32,
    pub high: f32,
    pub pitch: f32,
    from: Vec2,
    state: State,
}

#[derive(Clone, Default, Debug)]
pub struct Feet {
    pub all: Vec<Foot>,
    /// 1 lancé, 0 arrêté.
    pub pace: f32,
    /// Où il en était : sa place, son chemin ; et depuis combien de secondes il n'avance plus.
    was: Option<(Vec2, f32)>,
    still: f32,
}

/// De son corps au monde.
pub fn turned(p: Vec2, turn: f32) -> Vec2 {
    let (s, c) = turn.sin_cos();
    vec2(p.x * c + p.y * s, p.y * c - p.x * s)
}

impl Feet {
    /// Un instant passe. `homes` : la place de chaque pied sous lui, et son moment dans la foulée. Rend ceux qui se posent.
    pub fn go(&mut self, (at, turn, walked): (Vec2, f32, f32), homes: &[(Vec2, f32)], stride: &Stride, dt: f32) -> Vec<usize> {
        let place = |p: Vec2| at + turned(p, turn);
        let (was, before) = self.was.unwrap_or((at, walked));
        if self.all.len() != homes.len() || was.distance(at) > 1.5 {
            let foot = |(p, _): &(Vec2, f32)| {
                let at = place(*p);
                Foot { at, turn, high: 0.0, pitch: 0.0, from: at, state: State::Down }
            };
            self.all = homes.iter().map(foot).collect();
        }
        self.was = Some((at, walked));
        self.still = if (walked - before).abs() > 1e-5 { 0.0 } else { self.still + dt };
        // Entre deux pas du jeu, il ne s'arrête pas.
        let going = self.still < 0.12;
        self.pace += (f32::from(u8::from(going)) - self.pace) * (1.0 - (-5.0 * dt).exp());
        let ahead = turned(Vec2::Y, turn);
        let reach = stride.long * stride.stand;
        let mut busy = self.all.iter().filter(|f| f.state != State::Down).count();
        let most = self.all.len() / 2;
        let mut landed = Vec::new();
        for (k, (foot, (home, when))) in self.all.iter_mut().zip(homes).enumerate() {
            let home = place(*home);
            let step = (walked / stride.long + when).rem_euclid(1.0);
            let planted = step < stride.stand;
            // Trop tard dans la foulée, il n'aurait plus le temps de lever le pied.
            let early = !planted && step < stride.stand + (1.0 - stride.stand) * 0.6;
            // Où il devrait être à ce moment de la foulée ; en l'air, là où il se posera.
            let due = match (going, planted) {
                (false, _) => home,
                (true, true) => home + ahead * reach * (0.5 - step / stride.stand),
                (true, false) => home + ahead * ((1.0 - step) * stride.long + reach * 0.5),
            };
            let along = match foot.state {
                State::Down => {
                    // En partant de l'arrêt, celui qui serait à la traîne se replace avant de traîner.
                    let (off, late) = (foot.at.distance(due), (due - foot.at).dot(ahead));
                    if going && !planted {
                        if early {
                            (foot.from, foot.state) = (foot.at, State::Swing(step));
                        }
                    } else if off > stride.long * 0.36
                        || (late > stride.long * 0.16 && busy < most)
                        || (busy == 0 && self.still > 0.3 && off > 0.12)
                    {
                        (foot.from, foot.state) = (foot.at, State::Shift(0.0));
                        busy += 1;
                    }
                    continue;
                }
                State::Swing(_) if !going => {
                    (foot.from, foot.state) = (foot.at, State::Shift(0.25));
                    0.25
                }
                State::Swing(_) if planted => 1.0,
                State::Swing(from) => (step - from) / (1.0 - from),
                // C'est à son tour : ce pas-là devient un pas de sa foulée.
                State::Shift(_) if going && early => {
                    (foot.from, foot.state) = (foot.at, State::Swing(step));
                    0.0
                }
                State::Shift(t) => {
                    foot.state = State::Shift(t + dt / SHIFT);
                    t + dt / SHIFT
                }
            };
            if along >= 1.0 {
                (foot.at, foot.turn, foot.high, foot.pitch, foot.state) = (due, turn, 0.0, 0.0, State::Down);
                landed.push(k);
            } else {
                foot.at = foot.from.lerp(due, smooth(0.0, 1.0, along));
                foot.turn += (turn - foot.turn) * smooth(0.0, 0.8, along);
                foot.air(along, stride.lift);
            }
        }
        landed
    }
}

impl Foot {
    /// Il monte vite, et retombe de tout son poids. Il se casse en quittant le sol, et se relève avant de le toucher.
    fn air(&mut self, t: f32, lift: f32) {
        let high = lift * (t.powf(0.8) * PI).sin().max(0.0);
        // Un pas interrompu ne saute pas d'une hauteur à l'autre.
        self.high += (high - self.high).clamp(-lift * 0.25, lift * 0.25);
        self.pitch = 0.6 * (t * PI).sin() * (1.0 - t) - 0.2 * smooth(0.6, 0.85, t) * (1.0 - smooth(0.85, 1.0, t));
    }
}
