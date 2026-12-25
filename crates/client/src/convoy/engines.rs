//! Les engins de siège : un bélier, un trébuchet, un canon à vapeur, un lance-missiles, un colosse. Ils se montent et
//! roulent comme les convois ; ce qu'ils ont en plus est ici : comment ils s'arment, tirent et rechargent.

use std::f32::consts::{PI, TAU};

use bevy::prelude::*;

use super::{Gait, Joint, Legs, Trail, Way, wave};
use crate::look::library::SIZE;
use crate::puff::Fluff;
use crate::relief::{dice, smooth};

/// La foulée du colosse, et ses jambes : il pose le pied longtemps et ne court jamais.
pub const STRIDE: f32 = 1.15;
pub const LEGS: Legs = Legs { stand: 0.62, open: 0.42, fold: 0.85 };

/// Le bélier part un peu avant le coup : il touche le mur quand le mur s'abîme.
const SWING: f32 = 0.14;
/// De combien on le tire en arrière, et jusqu'où il va.
const PULL: f32 = 0.62;
const PUSH: f32 = 0.38;
/// Le bras du trébuchet, debout, et le temps qu'il met à se lever.
const UP: f32 = 2.25;
const HEAVE: f32 = 0.42;
/// La pierre quitte la fronde un peu avant.
pub const RELEASE: f32 = 0.36;
/// D'une fusée à la suivante.
pub const VOLLEY: f32 = 0.12;

/// Où en est son coup.
#[derive(Clone, Copy, Debug)]
pub struct Shot {
    /// 0 au repos, 1 prêt à tirer.
    ready: f32,
    /// Secondes depuis le départ du dernier.
    gone: f32,
    /// 0 vide, 1 rechargé.
    load: f32,
    /// Vers où il regarde, à sa gauche si c'est positif.
    yaw: f32,
    /// Ce qu'il attendait à l'image d'avant, en secondes.
    left: f32,
}

impl Default for Shot {
    fn default() -> Self {
        Self { ready: 0.0, gone: 99.0, load: 1.0, yaw: 0.0, left: 0.0 }
    }
}

impl Shot {
    /// Un instant passe. `aim` : ce qu'il lui reste à tourner vers sa cible, s'il en tient une. Il tirera dans `left`
    /// secondes, et il lui en faut `rest` d'un coup au suivant.
    pub fn go(&mut self, dt: f32, ram: bool, aim: Option<f32>, (left, rest): (f32, f32)) {
        let ease = |rate: f32| 1.0 - (-rate * dt).exp();
        self.gone += dt;
        let fired = left > self.left + 0.01;
        self.left = left;
        // Le bélier s'élance avant que le coup ne porte, sauf le premier, que rien n'annonce.
        let early = ram && aim.is_some() && left > 0.0 && left <= SWING;
        if (early || fired) && self.gone > SWING * 2.5 {
            (self.gone, self.load) = (0.0, 0.0);
        }
        self.yaw += (aim.unwrap_or(0.0).clamp(-0.6, 0.6) - self.yaw) * ease(6.0);
        if !ram {
            self.ready += (f32::from(u8::from(aim.is_some())) - self.ready) * ease(3.0);
        } else if self.gone > SWING {
            if self.gone - dt <= SWING {
                self.ready = 0.0;
            }
            let pull = if aim.is_some() { smooth(0.9, SWING, left) } else { 0.0 };
            self.ready += (pull - self.ready) * ease(12.0);
        }
        // Le temps que tout retombe, puis on recharge, et l'on est prêt un peu avant de tirer.
        if self.gone < 90.0 {
            self.load = self.load.max(((self.gone - 1.0) / (rest - 1.3).max(0.2)).clamp(0.0, 1.0));
        }
    }

    /// Le balancier du bélier : tiré en arrière, lancé, puis il se calme.
    fn ram(&self, walk: f32) -> f32 {
        let back = -PULL * self.ready;
        let t = self.gone - SWING;
        if t < 0.0 {
            return back + (PUSH - back) * (self.gone / SWING).powi(2);
        }
        back + (PUSH * (-2.2 * t).exp() * (TAU * t / 1.15).cos() + walk) * (1.0 - self.ready)
    }

    /// Le bras du trébuchet : à zéro, il est armé.
    fn arm(&self) -> f32 {
        if self.gone < HEAVE {
            return (UP + 0.35) * (self.gone / HEAVE).powf(2.2);
        }
        let t = self.gone - HEAVE;
        (UP + 0.35 * (-1.8 * t).exp() * (TAU * t / 1.3).cos()) * (1.0 - smooth(0.0, 1.0, self.load))
    }

    /// Sa fronde fouette derrière lui, lâche, puis pend.
    fn sling(&self) -> f32 {
        let arm = self.arm();
        if self.gone < HEAVE {
            return 2.46 * (arm / UP).clamp(0.0, 1.0).powf(1.6);
        }
        let down = 1.0 - (-3.0 * (self.gone - HEAVE)).exp();
        let (hang, back) = (PI * (1.5 + down), smooth(0.0, 1.0, self.load));
        (hang - arm) * (1.0 - back) + TAU * back
    }

    /// Le recul : d'un coup, puis il revient.
    fn kick(&self) -> f32 {
        if self.gone < 0.06 { self.gone / 0.06 } else { 1.0 - smooth(0.12, 1.1, self.gone) }
    }
}

/// Ce que fait cette pièce d'un engin. Rien : elle bouge comme celle d'un convoi.
pub(super) fn pose(gait: &Gait, j: &Joint) -> Option<Transform> {
    let (shot, much, when, t) = (&gait.shot, j.much, j.when, gait.time);
    let turned = |x: f32, y: f32, z: f32| Transform::from_rotation(Quat::from_euler(EulerRot::YXZ, y, x, z));
    let moved = Transform::from_xyz;
    let hidden = Transform::from_scale(Vec3::splat(0.001));
    let sway = 0.09 * gait.pace * wave(gait.walked * 0.9);
    Some(match j.way {
        Way::Ram => {
            let a = shot.ram(sway);
            moved(0.0, much * (1.0 - a.cos()), much * a.sin())
        }
        Way::Rope => turned(-shot.ram(sway), 0.0, 0.0),
        Way::Arm => turned(shot.arm(), 0.0, 0.0),
        Way::Weight => turned(0.3 * (-1.2 * shot.gone).exp() * (shot.gone * 5.0).sin() + sway * 0.3 - shot.arm(), 0.0, 0.0),
        Way::Sling => turned(shot.sling(), 0.0, 0.0),
        Way::Stone if shot.gone > RELEASE && shot.load < 0.98 => hidden,
        Way::Stone | Way::Still => Transform::IDENTITY,
        Way::Winch => turned(-much * TAU * shot.load, 0.0, 0.0),
        Way::Barrel => moved(0.0, -when.sin() * much * shot.kick(), -when.cos() * much * shot.kick()),
        // La pression tombe avec le coup, puis remonte.
        Way::Needle => {
            let left = if shot.gone < 0.25 { 1.0 - smooth(0.0, 0.25, shot.gone) } else { shot.load };
            turned(0.0, 0.0, much * (0.25 + 0.75 * shot.ready) * left)
        }
        Way::Lever => turned(much * (1.0 - gait.pace), 0.0, 0.0),
        // `much` est l'écart de deux maillons, `when` le sens où ils vont.
        Way::Tread => moved(0.0, 0.0, when * ((gait.walked / SIZE) % much)),
        Way::Turret => turned(0.0, shot.yaw * (0.2 + 0.8 * shot.ready), 0.0),
        Way::Rack => turned(-much * smooth(0.0, 1.0, shot.ready), 0.0, 0.0),
        Way::Rocket => {
            let t = shot.gone - when * VOLLEY;
            match () {
                () if t < 0.0 || shot.load >= 1.0 => Transform::IDENTITY,
                () if t < 0.3 => moved(0.0, 0.0, 9.0 * t * t),
                () if shot.load < 0.02 => hidden,
                () => moved(0.0, 0.0, -0.12 * (1.0 - shot.load)).with_scale(Vec3::splat(shot.load)),
            }
        }
        Way::Radar => turned(0.0, t * 1.7, 0.0),
        Way::Foot => {
            let (thigh, shin) = LEGS.at(gait.step() + when);
            turned(-(thigh + shin) * gait.pace, 0.0, 0.0)
        }
        // Une machine ne respire pas : son corps suit ses pas, et recule quand elle tire.
        Way::Trunk => {
            let step = gait.step() * TAU;
            let mut at =
                turned(0.02 * gait.pace * (step * 2.0).sin() - 0.05 * shot.kick(), shot.yaw * 0.3, 0.03 * gait.pace * step.sin());
            at.translation = vec3(0.0, 0.012 * gait.pace * (step * 2.0).cos() - 0.012 * shot.ready, -0.02 * shot.kick());
            at
        }
        Way::Eye => turned(0.0, shot.yaw * 0.7, 0.0),
        Way::Lid => turned(much * 0.55 * shot.ready, 0.0, 0.0),
        // Il tourne de plus en plus vite et grossit avant le rayon.
        Way::Prism => turned(0.0, 0.0, t * (0.8 + 4.0 * shot.ready)).with_scale(Vec3::splat(1.0 + 0.35 * shot.ready * shot.load)),
        _ => return None,
    })
}

impl Trail<'_> {
    /// Vient-on de passer cet instant du coup ?
    fn just(&self, at: f32) -> bool {
        let (was, now) = (self.was.shot.gone, self.gait.shot.gone);
        now >= at && (was < at || was > now)
    }

    /// La fumée d'un coup, la terre qu'il soulève.
    pub(super) fn fire(&self, commands: &mut Commands, j: &Joint, at: &Transform) {
        let ahead = self.root.rotation * Vec3::Z;
        let side = self.root.rotation * Vec3::X;
        let odd = |k: u32| dice((self.gait.time * 60.0) as u32 * 31 + k) - 0.5;
        match j.way {
            Way::Ram if self.just(SWING) => {
                let nose = self.root * vec3(0.0, 0.3, 0.72);
                for k in 0..6 {
                    let push = side * odd(k) * 1.6 + Vec3::Y * (0.5 + odd(k + 20)) - ahead * 0.4;
                    self.puffs.one(commands, Fluff::Dust, nose + side * odd(k + 40) * 0.2, push, (0.16, 0.6));
                }
            }
            // Le contrepoids retombe, et toute la charpente saute.
            Way::Weight if self.just(HEAVE) => {
                for k in 0..8 {
                    let way = Quat::from_rotation_y((k as f32 + odd(k)) / 8.0 * TAU) * Vec3::Z;
                    self.kick(commands, self.root.translation + way * 0.45, way * 0.8 + Vec3::Y * 0.2, 0.09);
                }
            }
            Way::Barrel if self.gait.age == 3 && self.just(0.0) => {
                let mouth = self.root * vec3(0.0, 0.46, 0.62);
                for k in 0..9 {
                    let push = ahead * (2.4 - 0.22 * k as f32) + side * odd(k) * 0.9 + Vec3::Y * (0.35 + 0.5 * odd(k + 20));
                    let from = mouth + ahead * 0.05 * k as f32;
                    let fluff = if k % 3 == 0 { Fluff::Soot } else { Fluff::White };
                    self.puffs.one(commands, fluff, from, push, (0.26 + 0.12 * odd(k + 40), 1.1 + 0.6 * odd(k + 60)));
                }
            }
            // Le souffle de chaque fusée, derrière elle.
            Way::Rocket if self.just(j.when * VOLLEY) => {
                for k in 0..4 {
                    let push = -ahead * (1.3 + odd(k)) + side * odd(k + 20) * 0.7 + Vec3::Y * (0.3 * odd(k + 30) - 0.2);
                    self.puffs.one(commands, Fluff::White, at.translation, push, (0.2 + 0.1 * odd(k + 40), 0.9));
                }
            }
            _ => {}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Un duel contre un mur : un coup toutes les `rest` secondes.
    fn siege(ram: bool, rest: f32) -> Vec<(f32, Shot)> {
        let (mut shot, mut all) = (Shot::default(), Vec::new());
        for k in 0..600 {
            let t = k as f32 / 60.0;
            let left = if t < 1.0 { 0.0 } else { rest - (t - 1.0) % rest };
            shot.go(1.0 / 60.0, ram, Some(0.0), (left, rest));
            all.push((left, shot));
        }
        all
    }

    #[test]
    fn a_ram_meets_the_wall_when_the_blow_lands() {
        let all = siege(true, 2.2);
        for pair in all.windows(2).skip(120) {
            let ((was, _), (now, shot)) = (pair[0], pair[1]);
            if now > was {
                let a = shot.ram(0.0);
                assert!(a > PUSH * 0.6, "au moment du coup, le bélier est à {a}");
            }
            let gap = (pair[1].1.ram(0.0) - pair[0].1.ram(0.0)).abs();
            assert!(gap < 0.25, "le bélier saute de {gap}");
        }
        assert!(all.iter().skip(120).any(|(_, s)| s.ram(0.0) < -PULL * 0.8), "on ne le tire jamais en arrière");
    }

    #[test]
    fn a_trebuchet_is_loaded_again_before_it_shoots() {
        let all = siege(false, 4.5);
        for pair in all.windows(2).skip(120) {
            if pair[1].0 > pair[0].0 {
                let before = pair[0].1;
                assert!(before.load == 1.0 && before.arm().abs() < 0.01, "{before:?}");
            }
            let gap = (pair[1].1.arm() - pair[0].1.arm()).abs();
            assert!(gap < 0.3, "le bras saute de {gap}");
        }
    }
}
