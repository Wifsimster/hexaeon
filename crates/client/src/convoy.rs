//! Les convois : un traîneau et son renne, un char à bœuf, une charrette, une locomotive routière, un camion, un porteur
//! volant. Aucun n'est d'un bloc. Chaque pièce a son pivot et son geste : les pattes plient, les roues roulent sans
//! glisser, la bielle suit le volant, la remorque tourne après la machine, et la caisse descend au bout de ses filins.
//!
//! Le dessin dit ce qui bouge et autour de quoi (voir `tools/models/rig.ts`) ; ici, on ne dit que comment. Les engins de
//! siège se montent de la même façon : voir `engines`.

pub mod engines;

use std::collections::HashMap;
use std::f32::consts::{PI, TAU};
use std::sync::Arc;

use bevy::prelude::*;
use sim::{Event, Kind, TICK_MS, Unit};

use crate::camp::{self, Bearer, livery};
use crate::eye::{Eye, Lens, Posed};
use crate::folk::SKINS;
use crate::game::{Isle, Session};
use crate::hand::{Hand, Picked};
use crate::look::Paints;
use crate::look::library::{Library, Model, SIZE, piece};
use crate::look::snow::Weather;
use crate::marks::{Ink, Marks};
use crate::palette::TEAMS;
use crate::puff::{Fluff, Puffs};
use crate::relief::{Relief, dice, smooth};
use crate::settings::Settings;
use crate::units::{DETAIL, health_bar, seen, spot, to_turn};
use engines::Shot;

/// La vitesse à partir de laquelle un convoi est tout à fait lancé, en rayons d'hexagone par seconde.
const CRUISE: f32 = 1.2;
/// Une foulée, ou un cahot de la route, selon l'époque.
const STRIDE: [f32; 6] = [0.62, 0.54, 0.7, 0.55, 0.62, 1.0];
/// Celles des bêtes.
const HOOVES: Legs = Legs { stand: 0.45, open: 0.55, fold: 1.4 };
/// De combien descend la caisse d'un porteur que l'on décharge.
const DROP: f32 = 0.325;
/// Hors des routes, chacun tient sa droite, pour que deux convois se croisent sans se toucher.
const ASIDE: f32 = 0.32;
/// Plus loin que cela, on ne verrait plus ni poussière ni fumée.
pub(crate) const CLOUDY: f32 = 32.0;
/// Une épave reste là un moment, puis la terre la reprend.
const WRECK: (f32, f32) = (4.0, 6.0);

/// Comment on marche : la part de la foulée où le pied est posé, de combien la patte s'ouvre, et de combien le genou plie en
/// l'air.
pub struct Legs {
    stand: f32,
    open: f32,
    fold: f32,
}

/// Le geste d'une pièce.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Way {
    /// L'attelage, l'avant-train, la remorque : ils tournent avant ou après le reste.
    Lead,
    Steer,
    Tow,
    /// Les caisses, chacune avec sa façon de cahoter.
    Sled,
    Cart,
    Engine,
    Truck,
    Drone,
    /// Ce qui roule, et ce qui roule en tournant.
    Wheel,
    Front,
    /// Ce que l'on transporte.
    Load,
    Cloth,
    Swing,
    /// Les bêtes.
    Thigh,
    Shin,
    Trunk,
    Neck,
    Head,
    Jaw,
    Ear,
    Tail,
    /// Les machines.
    Stack,
    Crank,
    Rod,
    Slide,
    Pipe,
    Whip,
    Brake,
    Blink,
    Eye,
    Duct,
    Rotor,
    Cable,
    Crate,
    /// Les engins de siège.
    Still,
    Ram,
    Rope,
    Arm,
    Weight,
    Sling,
    Stone,
    Winch,
    Barrel,
    Needle,
    Lever,
    Tread,
    Turret,
    Rack,
    Rocket,
    Radar,
    Foot,
    Lid,
    Prism,
}

const WAYS: [(&str, Way); 54] = {
    use Way::*;
    [
        ("lead", Lead),
        ("steer", Steer),
        ("tow", Tow),
        ("sled", Sled),
        ("cart", Cart),
        ("engine", Engine),
        ("truck", Truck),
        ("drone", Drone),
        ("wheel", Wheel),
        ("front", Front),
        ("load", Load),
        ("cloth", Cloth),
        ("swing", Swing),
        ("thigh", Thigh),
        ("shin", Shin),
        ("trunk", Trunk),
        ("neck", Neck),
        ("head", Head),
        ("jaw", Jaw),
        ("ear", Ear),
        ("tail", Tail),
        ("stack", Stack),
        ("crank", Crank),
        ("rod", Rod),
        ("slide", Slide),
        ("pipe", Pipe),
        ("whip", Whip),
        ("brake", Brake),
        ("blink", Blink),
        ("eye", Eye),
        ("duct", Duct),
        ("rotor", Rotor),
        ("cable", Cable),
        ("crate", Crate),
        ("belt", Still),
        ("cog", Wheel),
        ("ram", Ram),
        ("rope", Rope),
        ("arm", Arm),
        ("weight", Weight),
        ("sling", Sling),
        ("stone", Stone),
        ("winch", Winch),
        ("barrel", Barrel),
        ("needle", Needle),
        ("lever", Lever),
        ("tread", Tread),
        ("turret", Turret),
        ("rack", Rack),
        ("rocket", Rocket),
        ("radar", Radar),
        ("foot", Foot),
        ("lid", Lid),
        ("prism", Prism),
    ]
};

/// Une pièce : son geste, celle qui la porte, son pivot dans le modèle, et deux nombres propres à ce geste. Le second est
/// le plus souvent son retard sur les autres. Les navires ont leurs propres gestes : voir `ships`.
#[derive(Clone, PartialEq, Debug)]
pub(crate) struct Joint<W = Way> {
    pub way: W,
    pub on: Option<usize>,
    pub at: Vec3,
    pub much: f32,
    pub when: f32,
}

/// `03:shin:2:0.046,0.071,0.315:0:0.5`
fn joint<W: Copy>(name: &str, ways: &[(&str, W)]) -> Option<Joint<W>> {
    let mut parts = name.split(':').skip(1);
    let way = parts.next()?;
    let way = ways.iter().find(|(n, _)| *n == way)?.1;
    let on = usize::try_from(parts.next()?.parse::<i32>().ok()?).ok();
    let mut at = parts.next()?.split(',').map(|v| v.parse().ok());
    let at = vec3(at.next()??, at.next()??, at.next()??);
    Some(Joint { way, on, at, much: parts.next()?.parse().ok()?, when: parts.next()?.parse().ok()? })
}

/// Les pièces de ce modèle, dans l'ordre : celle qui porte vient toujours avant ce qu'elle porte.
pub(crate) fn parts<W: Copy>(library: &Library, what: &str, light: bool, ways: &[(&str, W)]) -> Vec<(String, Joint<W>)> {
    let of = format!("{what}{}/", if light { "~" } else { "" });
    let mut all: Vec<String> = library.names().filter(|n| n.starts_with(&of)).map(Into::into).collect();
    all.sort();
    all.into_iter()
        .map(|name| {
            let joint = joint(&name[of.len()..], ways).unwrap_or_else(|| panic!("pièce illisible : {name}"));
            (name, joint)
        })
        .collect()
}

/// Celles d'un convoi ou d'un engin.
fn joints(library: &Library, (war, age): (bool, usize), light: bool) -> Vec<(String, Joint)> {
    // Personne n'a d'engin à l'âge de pierre : ce serait celui du bronze.
    let (what, age) = if war { ("engine", age.max(1)) } else { ("convoy", age) };
    parts(library, &format!("{what}{}", age + 1), light, &WAYS)
}

/// Un convoi ou un engin au repos, d'un bloc : pour sa photo.
pub fn whole(library: &Library, war: bool, age: usize) -> Model {
    let mut model = Model::default();
    for (name, joint) in joints(library, (war, age), false) {
        model.add(&library.copy(&name), Transform::from_translation(joint.at), None);
    }
    model
}

/// Ce que fait un convoi en ce moment. Le geste de chaque pièce s'en déduit.
#[derive(Clone, Copy, Default, Debug)]
pub struct Gait {
    /// Un engin de siège, et non un convoi.
    war: bool,
    age: usize,
    time: f32,
    /// Le chemin parcouru, en rayons d'hexagone.
    walked: f32,
    /// 0 arrêté, 1 lancé ; et la même chose en retard, pour savoir s'il démarre ou s'il freine.
    pace: f32,
    slow: f32,
    /// 1 quand il ne bouge plus depuis un moment.
    still: f32,
    /// Ce qu'il lui reste à tourner : vers sa gauche si c'est positif.
    bend: f32,
    /// 1 quand on le charge ou le décharge.
    work: f32,
    /// L'arbre de la machine, en radians. Elle tourne aussi à l'arrêt, plus lentement.
    crank: f32,
    /// Depuis combien de temps il est tombé.
    pub wreck: f32,
    shot: Shot,
}

impl Gait {
    pub fn new((war, age): (bool, usize), seed: u32) -> Self {
        // Deux convois côte à côte ne remuent jamais l'oreille ensemble.
        Self { war, age, time: dice(seed) * 60.0, crank: dice(seed + 1) * TAU, ..default() }
    }

    /// Un instant passe : tant de chemin fait, et tant qu'il reste à tourner.
    pub fn go(&mut self, dt: f32, gone: f32, gap: f32, busy: bool) {
        if dt <= 0.0 {
            return;
        }
        let to = |rate: f32| 1.0 - (-rate * dt).exp();
        let aim = (gone / dt / CRUISE).min(1.0);
        self.time += dt;
        self.walked += gone;
        self.pace += (aim - self.pace) * to(7.0);
        self.slow += (aim - self.slow) * to(2.4);
        self.still += (f32::from(u8::from(aim == 0.0)) - self.still) * to(3.5);
        self.bend += (gap.clamp(-0.9, 0.9) - self.bend) * to(7.0);
        self.work += (f32::from(u8::from(busy)) - self.work) * to(4.0);
        self.crank += dt * (3.2 + 8.5 * self.pace);
    }

    /// Un instant de plus devant sa cible, s'il en a une : voir `Shot::go`.
    pub fn shoot(&mut self, dt: f32, aim: Option<f32>, when: (f32, f32)) {
        let ram = self.war && self.age < 2;
        self.shot.go(dt, ram, aim, when);
    }

    /// Renversé, les roues tournent encore dans le vide.
    fn fall(&mut self, dt: f32) {
        let on = (-1.3 * self.wreck).exp();
        self.wreck += dt;
        self.go(dt, 0.0, 0.0, false);
        self.walked += on * CRUISE * dt;
    }

    /// Démarre si c'est positif, freine sinon.
    fn push(&self) -> f32 {
        self.pace - self.slow
    }

    /// Les foulées, ou les cahots, depuis le départ.
    fn step(&self) -> f32 {
        self.walked / if self.walks() { engines::STRIDE } else { STRIDE[self.age] }
    }

    /// Le colosse va sur ses jambes.
    fn walks(&self) -> bool {
        self.war && self.age == 5
    }

    /// Le porteur, lui, ne touche pas le sol.
    fn flies(&self) -> bool {
        !self.war && self.age == 5
    }

    fn legs(&self) -> &'static Legs {
        if self.walks() { &engines::LEGS } else { &HOOVES }
    }

    /// Où est cette pièce, à partir de sa place au repos.
    fn pose(&self, j: &Joint) -> Transform {
        if let Some(at) = engines::pose(self, j).filter(|_| self.war) {
            return at;
        }
        let (much, when, t) = (j.much, j.when, self.time);
        let (pace, idle, push, bend, work) = (self.pace, 1.0 - self.pace, self.push(), self.bend, self.work);
        let step = self.step();
        let turned = |x: f32, y: f32, z: f32| Transform::from_rotation(Quat::from_euler(EulerRot::YXZ, y, x, z));
        let moved = Transform::from_xyz;
        match j.way {
            Way::Lead => turned(0.0, (bend * 0.55).clamp(-0.38, 0.38), 0.0),
            Way::Steer => turned(0.0, (bend * 0.9).clamp(-0.5, 0.5), 0.0),
            Way::Tow => turned(0.012 * pace * wave(step + 0.3), -bend * 0.55, 0.015 * pace * wave(step * 0.7)),
            // Il glisse : l'arrière chasse dans les virages, et chaque traction de la bête le tire d'un coup.
            Way::Sled => {
                let mut at = turned(
                    0.025 * pace * wave(step * 0.5) - push * 0.05,
                    0.035 * pace * wave(step * 0.23) - bend * 0.4,
                    0.03 * pace * wave(step * 0.37 + 0.2) + bend * 0.12,
                );
                at.translation = vec3(0.0, 0.004 * pace * (1.0 + wave(step * 0.5)), 0.007 * pace * wave(step * 2.0));
                at
            }
            // Les roues de bois ne sont jamais tout à fait rondes.
            Way::Cart => {
                let mut at = turned(
                    0.02 * pace * wave(step * 0.9 + 0.3) - push * 0.06 + 0.012 * work * wave(t * 1.6),
                    0.0,
                    0.032 * pace * wave(step * 0.55) + bend * 0.07,
                );
                at.translation.y = 0.005 * pace * wave(step * 1.7).abs();
                at
            }
            // Elle tremble toujours, et chaque coup de piston la secoue.
            Way::Engine => {
                let mut at = turned(
                    0.007 * (self.crank * 2.0).sin() - push * 0.035,
                    0.004 * self.crank.sin(),
                    0.014 * pace * wave(step * 0.6) + bend * 0.04,
                );
                at.translation.y = 0.0022 * wave(t * 11.0) + 0.003 * pace * wave(step * 1.3).abs();
                at
            }
            // Sur ses ressorts : il se cabre au départ, pique du nez en freinant, penche dans les virages.
            Way::Truck => {
                let mut at = turned(
                    -push * 0.1 + 0.012 * pace * wave(step * 0.8),
                    0.0,
                    bend * 0.13 + 0.006 * wave(t * 9.0) * (0.4 + 0.6 * idle) + 0.012 * pace * wave(step * 0.5),
                );
                at.translation.y = 0.006 * pace * wave(step * 1.4) + 0.0012 * wave(t * 13.0);
                at
            }
            // Il se penche pour avancer, s'incline dans les virages et flotte sur place. Abattu, il tombe en vrille.
            Way::Drone => {
                let down = (self.wreck * 2.4).powi(2).min(0.56);
                let spin = smooth(0.0, 0.5, self.wreck);
                let mut at = turned(
                    0.15 * pace + push * 0.35 + 0.015 * wave(t * 0.37) + 0.5 * spin,
                    0.05 * idle * wave(t * 0.13) + 2.4 * spin,
                    -bend * 0.5 + 0.02 * wave(t * 0.29 + 0.3) + 0.7 * spin,
                );
                at.translation = vec3(0.012 * wave(t * 0.21) * idle, 0.018 * wave(t * 0.45) - down, 0.0);
                at
            }
            Way::Wheel => turned(self.walked / (much * SIZE), 0.0, 0.0),
            Way::Front => turned(self.walked / (much * SIZE), (bend * 0.9).clamp(-0.5, 0.5), 0.0),
            Way::Load => {
                // Une pierre de temps en temps, puis les mains qui soulèvent chaque chose à son tour.
                let jolt = (wave(step * 2.0 + when) * wave(step * 0.37 + when)).max(0.0) * pace;
                let hand = ((t * 0.7 + when).fract() * 3.0).min(1.0);
                let lift = work * (hand * PI).sin();
                let mut at = turned(0.07 * jolt + 0.12 * lift, 0.15 * lift, 0.06 * jolt * wave(when));
                at.translation.y = 0.016 * jolt + 0.05 * lift;
                if self.wreck > 0.0 {
                    // Renversé : tout roule par terre, du côté où le plateau s'ouvre.
                    let out = 1.0 - (-3.0 * self.wreck).exp();
                    let side = j.at.x + 0.1;
                    at = turned(2.0 * out * (when + 0.4), 1.5 * out, 0.0);
                    at.translation = vec3(-side * out, (0.16 + 0.3 * when) * out, (when - 0.5) * 0.3 * out);
                }
                at
            }
            // La toile se gonfle au vent, et claque un peu quand on roule.
            Way::Cloth => {
                let swell = 0.014 * wave(t * 0.4) + 0.016 * pace * wave(step * 1.1);
                turned(0.0, 0.0, 0.02 * pace * wave(step * 0.55 + 0.15)).with_scale(vec3(1.0 - swell * 0.5, 1.0 + swell, 1.0))
            }
            Way::Swing => turned(
                0.05 * wave(t * 0.55) + 0.3 * pace * wave(step * 0.9) + push * 0.7,
                0.0,
                bend * 0.7 + 0.14 * pace * wave(step * 0.45 + 0.2),
            ),
            Way::Thigh => turned(self.legs().at(step + when).0 * pace, 0.0, 0.0),
            Way::Shin => turned(self.legs().at(step + when).1 * pace, 0.0, 0.0),
            Way::Trunk => {
                let beat = step + when;
                let mut at = turned(
                    0.03 * pace * wave(beat * 2.0 + 0.2) - push * 0.06,
                    0.02 * pace * wave(beat),
                    0.035 * pace * wave(beat),
                );
                at.translation.y = pace * 0.009 * wave(beat * 2.0);
                // À l'arrêt, on la voit respirer.
                let breath = 0.014 * idle * wave(t * 0.4 + when);
                at.with_scale(vec3(1.0 + breath, 1.0 + breath, 1.0))
            }
            // Le col accompagne chaque pas ; à quai, il descend brouter.
            Way::Neck => {
                let nod = pace * 0.09 * wave((step + when) * 2.0 - 0.1) + push * 0.15;
                turned(nod + much * self.graze(when), 0.3 * idle * (1.0 - self.graze(when)) * glance(t, when), 0.0)
            }
            Way::Head => {
                let nod = -0.07 * pace * wave((step + when) * 2.0 - 0.2);
                let munch = 0.09 * self.graze(when) * wave(t * 1.4 + when);
                turned(
                    nod + munch - 0.35 * self.graze(when),
                    0.2 * idle * glance(t, when + 0.03),
                    0.05 * pace * wave(step + when),
                )
            }
            Way::Jaw => moved(0.006 * idle.max(0.4) * wave(t * 1.1), 0.003 * wave(t * 1.1 + 0.25), 0.0),
            Way::Ear => {
                let flick = twitch(t * 0.31 + when);
                turned(0.0, 0.5 * flick * much, much * (0.45 * flick + 0.12 * pace * wave(step * 2.0 + 0.4)))
            }
            Way::Tail => {
                let flick = twitch(t * 0.23 + when) + 0.35 * wave(t * 0.5 + when);
                turned(-0.18 * pace, 0.7 * much * flick, much * (0.4 * flick * idle + 0.22 * pace * wave(step + when)))
            }
            // Elle se resserre puis se gonfle à chaque bouffée.
            Way::Stack => {
                let blow = self.crank.sin().max(0.0).powi(4);
                Transform::from_scale(vec3(1.0 + 0.09 * blow, 1.0 - 0.06 * blow, 1.0 + 0.09 * blow))
            }
            Way::Crank => turned(self.crank, 0.0, 0.0),
            // `much` est le rayon de la manivelle, `when` la longueur de la bielle.
            Way::Rod => {
                let (sin, cos) = self.crank.sin_cos();
                let mut at = turned(-(much * sin / when).asin(), 0.0, 0.0);
                at.translation = vec3(0.0, -much * sin, much * (cos - 1.0));
                at
            }
            Way::Slide => {
                let (sin, cos) = self.crank.sin_cos();
                moved(0.0, 0.0, much * (cos - 1.0) + (when * when - much * much * sin * sin).sqrt() - when)
            }
            Way::Pipe => turned(0.012 * wave(t * 10.0), 0.0, 0.014 * wave(t * 8.3)),
            Way::Whip => {
                turned(0.16 * pace * wave(step * 1.2) - 0.1 * pace - push * 0.7, 0.0, 0.1 * pace * wave(step * 0.7) + bend * 0.4)
            }
            Way::Brake => {
                Transform::from_scale(Vec3::splat(1.0 + 0.9 * smooth(-0.08, -0.25, push).max(smooth(0.3, 0.0, pace) * 0.6)))
            }
            // De côté, un clignotant ; au milieu, un feu à éclats.
            Way::Blink => {
                let on =
                    if much == 0.0 { (t * 0.8 + when).fract() < 0.12 } else { bend * much > 0.1 && (t * 2.6).fract() < 0.55 };
                Transform::from_scale(Vec3::splat(if on { 1.0 } else { 0.001 }))
            }
            Way::Eye => turned(0.12 * work, (0.55 * idle + 0.12) * glance(t * 1.6, when) + bend * 0.5, 0.0),
            // Les anneaux de devant et de derrière poussent chacun de leur côté pour tourner.
            Way::Duct => turned(0.32 * pace + push * 0.6 + 0.02 * wave(t * 0.7 + when * 0.2), 0.0, -0.45 * bend * when),
            Way::Rotor => {
                let spent = 1.0 / (1.0 + 2.0 * self.wreck);
                turned(0.0, (self.crank * 3.0 + t * 12.0) * much * spent, 0.0)
            }
            Way::Cable if self.wreck > 0.0 => Transform::from_scale(vec3(1.0, 0.3, 1.0)),
            Way::Cable => Transform::from_scale(vec3(1.0, 1.0 + DROP * self.lowered() / much, 1.0)),
            // Elle pend : elle reste en arrière quand on part, et revient en se balançant.
            Way::Crate => {
                let hang = 1.0 - self.lowered();
                let mut at = turned(
                    (-0.13 * pace + push * 0.35 + 0.03 * wave(t * 0.5)) * hang,
                    0.04 * wave(t * 0.17) * hang,
                    (bend * 0.75 + 0.025 * wave(t * 0.41)) * hang,
                );
                at.translation.y = -DROP * self.lowered();
                at
            }
            _ => Transform::IDENTITY,
        }
    }

    /// La caisse descend, reste posée, puis remonte.
    fn lowered(&self) -> f32 {
        smooth(0.1, 0.9, self.work)
    }

    /// Broute-t-elle ? Quand on décharge, et de temps en temps quand on l'oublie à l'arrêt.
    fn graze(&self, when: f32) -> f32 {
        let rest = smooth(0.35, 0.75, wave(self.time * 0.06 + when * 0.5));
        self.work.max(rest * self.still)
    }
}

/// Un tour complet par unité.
pub(crate) fn wave(x: f32) -> f32 {
    (x * TAU).sin()
}

/// Un regard qui va d'un côté à l'autre, s'arrête, revient.
pub(crate) fn glance(t: f32, when: f32) -> f32 {
    (wave(t * 0.09 + when) + wave(t * 0.053 + when * 2.0) * 0.8).clamp(-1.0, 1.0)
}

/// Deux petits coups secs, puis plus rien pendant un moment.
pub(crate) fn twitch(t: f32) -> f32 {
    let t = t.fract() / 0.16;
    if t < 1.0 { (t * PI * 2.0).sin().abs() * (1.0 - t * 0.4) } else { 0.0 }
}

impl Legs {
    /// Une patte à ce moment de la foulée : l'angle de la cuisse, et celui du genou. Posée, elle recule avec le sol ; levée,
    /// elle plie et revient devant.
    fn at(&self, at: f32) -> (f32, f32) {
        let (at, Self { stand, open, fold }) = (at.rem_euclid(1.0), self);
        if at < *stand {
            return (open * (at / stand * 2.0 - 1.0), 0.0);
        }
        let t = (at - stand) / (1.0 - stand);
        (open * (1.0 - 2.0 * smooth(0.0, 1.0, t)) - 0.25 * (t * PI).sin(), fold * (t * PI).sin())
    }
}

/// A-t-on passé un tour entre ces deux moments ?
pub(crate) fn passed(was: f32, now: f32) -> bool {
    now.floor() > was.floor()
}

/// Les pièces d'un convoi, et le maillage de chacune.
pub(crate) type Rig<W = Way> = Arc<Vec<(Joint<W>, Handle<Mesh>)>>;

/// Le maillage de chaque pièce, prêt à servir à tous ceux qui se ressemblent.
pub(crate) fn meshed<W>(parts: Vec<(String, Joint<W>)>, library: &Library, meshes: &mut Assets<Mesh>) -> Rig<W> {
    Arc::new(parts.into_iter().map(|(name, joint)| (joint, meshes.add(library.copy(&name).mesh()))).collect())
}

/// Ceux déjà montés : convois et engins, par époque, de près et de loin.
#[derive(Resource, Default)]
pub struct Rigs(HashMap<((bool, usize), bool), Rig>);

impl Rigs {
    fn get(&mut self, of: (bool, usize), light: bool, library: &Library, meshes: &mut Assets<Mesh>) -> Rig {
        self.0.entry((of, light)).or_insert_with(|| meshed(joints(library, of, light), library, meshes)).clone()
    }
}

/// Un convoi monté.
#[derive(Component)]
pub struct Convoy {
    pub gait: Gait,
    /// Ce qu'il faisait à l'image d'avant, pour savoir ce qui vient de se passer.
    was: Gait,
    rig: Rig,
    light: bool,
    pieces: Vec<Entity>,
}

/// La caravane ou l'engin qu'il montre, et comment il est posé au sol.
#[derive(Component)]
struct Driven {
    id: u32,
    owner: u8,
    kind: Kind,
    /// Là où le jeu le met, sans son écart.
    spot: Vec2,
    aside: f32,
    turn: f32,
    up: Vec3,
}

/// Monte un convoi pièce par pièce.
pub fn spawn(
    commands: &mut Commands,
    (library, meshes, paints): (&Library, &mut Assets<Mesh>, &Paints),
    rigs: &mut Rigs,
    (gait, light): (Gait, bool),
    team: u32,
    at: Transform,
) -> Entity {
    let rig = rigs.get((gait.war, gait.age), light, library, meshes);
    let root = commands.spawn((at.with_scale(Vec3::splat(SIZE)), Visibility::default())).id();
    let mut pieces: Vec<Entity> = Vec::with_capacity(rig.len());
    for (joint, mesh) in rig.iter() {
        let on = joint.on.map_or(root, |k| pieces[k]);
        let look = piece(paints, mesh.clone(), team, SKINS[0]);
        pieces.push(commands.spawn((look, rest(&rig, joint) * gait.pose(joint), ChildOf(on))).id());
    }
    commands.entity(root).insert(Convoy { gait, was: gait, rig, light, pieces });
    root
}

/// La place d'une pièce sur celle qui la porte.
pub(crate) fn rest<W>(rig: &Rig<W>, joint: &Joint<W>) -> Transform {
    Transform::from_translation(joint.at - joint.on.map_or(Vec3::ZERO, |k| rig[k].0.at))
}

/// Ce qui se montre pièce par pièce.
pub fn rolls(kind: Kind) -> bool {
    matches!(kind, Kind::Caravan | Kind::Engine)
}

/// La hauteur d'un convoi ou d'un engin : sa jauge de vie passe au-dessus.
fn high(u: &Unit) -> f32 {
    if u.kind == Kind::Engine { [1.5, 1.5, 1.85, 1.3, 1.4, 1.9][usize::from(u.age).min(5)] } else { 1.02 }
}

/// Fait suivre à chaque convoi sa caravane ou son engin, et couche ceux que l'on vient de perdre.
#[allow(clippy::too_many_arguments)]
fn follow(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    (isle, eye, settings): (Res<Isle>, Res<Eye>, Res<Settings>),
    (picked, paints, library, puffs): (Res<Picked>, Res<Paints>, Res<Library>, Res<Puffs>),
    (mut rigs, mut meshes, mut marks): (ResMut<Rigs>, ResMut<Assets<Mesh>>, ResMut<Marks>),
    mut all: Query<(Entity, &mut Driven, &mut Convoy, &mut Transform), Without<Lens>>,
    camera: Query<&Transform, With<Lens>>,
) {
    let (Some(play), Some(relief), Ok(camera)) = (&session.play, &isle.relief, camera.single()) else {
        for (e, ..) in &all {
            commands.entity(e).despawn();
        }
        return;
    };
    let dt = time.delta_secs().min(0.1);
    let light = eye.far > DETAIL;
    let ease = |rate: f32| 1.0 - (-rate * dt).exp();
    let (mut known, mut turns) = (Vec::new(), Vec::new());
    for (e, mut c, mut convoy, mut at) in &mut all {
        // Un engin que l'on refait à la mode d'une autre époque se monte autrement.
        let same = |u: &&Unit| (livery(u), u.kind, usize::from(u.age)) == (c.owner, c.kind, convoy.gait.age);
        let Some(u) = play.someone(c.id).filter(same) else {
            turns.push((c.id, c.turn));
            let fell = play.events.iter().any(|event| matches!(event, Event::Died(u) if u.id == c.id));
            if fell {
                puffs.ring(&mut commands, Fluff::Dust, at.translation, 0.3, 10);
                convoy.gait.wreck = 0.001;
                commands.entity(e).remove::<Driven>();
            } else {
                commands.entity(e).despawn();
            }
            continue;
        };
        known.push(c.id);
        let to = seen(play, u);
        let step = to - c.spot;
        c.spot = to;
        let gone = step.length();
        let jumped = gone > 2.0;
        let moving = u.goal.is_some() && gone > 0.0005 && !jumped;
        // Devant sa cible, un engin se tourne vers elle.
        let foe = u.foe.filter(|_| u.busy && c.kind == Kind::Engine).and_then(|on| spot(play, on)).map(|p| p - to);
        let gap = match foe {
            Some(way) => to_turn(c.turn, way.x.atan2(way.y)),
            None if moving => to_turn(c.turn, step.x.atan2(step.y)),
            None => 0.0,
        };
        c.turn += gap * ease(5.0);
        convoy.gait.go(dt, if moving { gone } else { 0.0 }, gap, u.busy && c.kind == Kind::Caravan);
        if c.kind == Kind::Engine {
            let left = |n: u16| f32::from(n) * TICK_MS as f32 / 1000.0;
            convoy.gait.shoot(dt, foe.map(|_| gap), (left(u.cool), left(u.rest())));
        }
        if convoy.light != light {
            let rig = rigs.get((convoy.gait.war, convoy.gait.age), light, &library, &mut meshes);
            for (piece, (_, mesh)) in convoy.pieces.iter().zip(rig.iter()) {
                commands.entity(*piece).insert(Mesh3d(mesh.clone()));
            }
            (convoy.light, convoy.rig) = (light, rig);
        }
        // Sur une route, les règles lui donnent déjà sa voie.
        let strays = c.kind == Kind::Caravan && play.world.trails.road(u.x, u.z).is_none();
        c.aside += (if strays { ASIDE } else { 0.0 } - c.aside) * ease(2.5);
        let to = to - Vec2::from_angle(-c.turn) * c.aside * convoy.gait.slow;
        // Il suit la pente ; un porteur vole, et ne suit que la hauteur du sol, de plus loin. Un colosse se tient droit.
        let flies = convoy.gait.flies();
        let up = if flies || convoy.gait.walks() { Vec3::Y } else { relief.normal(to) };
        c.up = c.up.lerp(up, ease(9.0)).normalize();
        let floor = relief.floor(to);
        let y = if jumped { floor } else { at.translation.y + (floor - at.translation.y) * ease(if flies { 5.0 } else { 16.0 }) };
        at.translation = vec3(to.x, y, to.y);
        at.rotation = Quat::from_rotation_arc(Vec3::Y, c.up) * Quat::from_rotation_y(c.turn);

        let chosen = picked.units.contains(&u.id);
        if chosen {
            marks.ring(relief, to, 0.72, Ink::White);
        }
        health_bar(&mut marks, (camera, &settings, play), u, chosen, vec3(to.x, y + high(u), to.y));
    }
    for u in play.crowd().filter(|u| rolls(u.kind) && !known.contains(&u.id)) {
        let (to, owner) = (seen(play, u), livery(u));
        let turn = turns.iter().find(|t| t.0 == u.id).map_or_else(|| camp::stance(play, u), |t| t.1);
        let at = Transform::from_xyz(to.x, relief.floor(to), to.y).with_rotation(Quat::from_rotation_y(turn));
        let (kit, team) = ((&*library, &mut *meshes, &*paints), TEAMS[usize::from(owner)]);
        let e = spawn(
            &mut commands,
            kit,
            &mut rigs,
            (Gait::new((u.kind == Kind::Engine, usize::from(u.age)), u.id), light),
            team,
            at,
        );
        commands.entity(e).insert(Driven { id: u.id, owner, kind: u.kind, spot: to, aside: 0.0, turn, up: Vec3::Y });
        if let Some(bearer) = Bearer::of(u, vec3(0.0, high(u) / SIZE * 0.45, -0.34), 0.9) {
            commands.entity(e).insert(bearer);
        }
    }
}

/// Ce qui est tombé se couche sur le flanc, rebondit, puis la terre le reprend.
fn topple(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    puffs: Res<Puffs>,
    mut all: Query<(Entity, &mut Convoy, &mut Transform), Without<Driven>>,
    mut game: Local<u32>,
) {
    let turned = session.turned(&mut game);
    let dt = time.delta_secs().min(0.05);
    for (e, mut convoy, mut at) in &mut all {
        let was = convoy.gait.wreck;
        if was == 0.0 {
            continue;
        }
        convoy.gait.fall(dt);
        let now = convoy.gait.wreck;
        if !convoy.gait.flies() {
            let lean = |t: f32| {
                let bounce = if t > 0.5 { 0.12 * (-5.0 * (t - 0.5)).exp() * ((t - 0.5) * 14.0).sin().abs() } else { 0.0 };
                (t / 0.5).min(1.0).powi(2) * 1.4 - bounce
            };
            at.rotate_local_z(lean(now) - lean(was));
            let high = |t: f32| 0.16 * SIZE * (t / 0.5).min(1.0);
            at.translation.y += high(now) - high(was);
        }
        // Une machine crache encore un peu de fumée.
        if convoy.gait.age >= 3 && now < 3.0 && passed(was * 6.0, now * 6.0) {
            let k = (now * 6.0) as u32;
            let push = vec3(dice(k) - 0.5, 1.2, dice(k + 40) - 0.5);
            puffs.one(&mut commands, Fluff::Soot, at.translation + Vec3::Y * 0.2, push, (0.34, 1.3));
        }
        if now > WRECK.0 {
            at.translation.y -= dt * 0.25;
        }
        if now > WRECK.1 || turned {
            commands.entity(e).despawn();
        }
    }
}

/// Met chaque pièce à sa place, et fait lever la poussière, la fumée et la neige là où il en faut.
fn stir(
    mut commands: Commands,
    (isle, eye, weather, puffs): (Res<Isle>, Res<Eye>, Res<Weather>, Res<Puffs>),
    mut all: Query<(&mut Convoy, &Transform)>,
    mut pieces: Query<&mut Transform, Without<Convoy>>,
) {
    let (snowy, near) = (weather.snow > 0.4, eye.far < CLOUDY);
    for (mut convoy, root) in &mut all {
        let gait = convoy.gait;
        let was = std::mem::replace(&mut convoy.was, gait);
        // La place de chaque pièce dans le monde : celle qui la porte est déjà connue.
        let mut world: Vec<Transform> = Vec::with_capacity(convoy.rig.len());
        for ((joint, _), e) in convoy.rig.iter().zip(&convoy.pieces) {
            let at = rest(&convoy.rig, joint) * gait.pose(joint);
            world.push(joint.on.map_or(*root, |k| world[k]) * at);
            if let Ok(mut piece) = pieces.get_mut(*e) {
                *piece = at;
            }
        }
        if let (true, Some(relief), true) = (near, &isle.relief, gait.wreck == 0.0) {
            let trail = Trail { gait, was, root: *root, relief, snowy, puffs: &puffs };
            for ((joint, _), at) in convoy.rig.iter().zip(&world) {
                trail.leave(&mut commands, joint, at);
                if gait.war {
                    trail.fire(&mut commands, joint, at);
                }
            }
        }
    }
}

/// Ce qu'un convoi laisse derrière lui.
struct Trail<'a> {
    gait: Gait,
    was: Gait,
    root: Transform,
    relief: &'a Relief,
    snowy: bool,
    puffs: &'a Puffs,
}

impl Trail<'_> {
    /// Au pied de ce point : la poussière de l'été, la neige de l'hiver.
    fn kick(&self, commands: &mut Commands, at: Vec3, push: Vec3, size: f32) {
        let floor = vec3(at.x, self.relief.height(at.xz()) + size * 0.4, at.z);
        // Rien ne poudroie dans l'eau.
        if floor.y > 0.05 {
            let fluff = if self.snowy { Fluff::White } else { Fluff::Trail };
            // Jamais deux pareilles : un chapelet régulier se remarquerait.
            let odd = |k: u32| dice((at.x * 977.0 + at.z * 1409.0) as i32 as u32 ^ k);
            let from = floor + vec3(odd(1) - 0.5, odd(2) * 0.3, odd(3) - 0.5) * size * 1.6;
            self.puffs.one(commands, fluff, from, push, (size * (1.3 + 1.5 * odd(4)), 0.5 + 0.4 * odd(5)));
        }
    }

    fn leave(&self, commands: &mut Commands, j: &Joint, at: &Transform) {
        let (gait, was) = (&self.gait, &self.was);
        let back = -(self.root.rotation * Vec3::Z);
        let side = self.root.rotation * Vec3::X;
        let seed = ((gait.walked * 64.0) as i32 + (j.at.z * 1000.0) as i32) as u32;
        let any = || dice(seed) - 0.5;
        let moving = gait.pace > 0.3;
        match j.way {
            // Un sabot se pose.
            Way::Thigh if moving && passed(was.step() + j.when, gait.step() + j.when) && dice(seed.wrapping_add(5)) < 0.6 => {
                self.kick(commands, at.translation - back * 0.1, back * 0.35 + Vec3::Y * 0.3 + side * any() * 0.4, 0.06);
            }
            // Derrière chaque roue, un peu de terre retombe ; les plus grandes en lèvent plus.
            Way::Wheel if moving && passed(was.walked * 2.6 + j.at.x, gait.walked * 2.6 + j.at.x) => {
                let from = at.translation + back * j.much * SIZE * 0.7;
                self.kick(commands, from, back * 0.5 + Vec3::Y * 0.35 + side * any() * 0.5, 0.05 + j.much * 0.45);
            }
            // Les patins fendent le sol ou la neige, qui s'envole de chaque côté.
            Way::Sled if moving && passed(was.walked * 4.5, gait.walked * 4.5) => {
                let wide = if self.snowy { 0.12 } else { 0.08 };
                for s in [-1.0, 1.0] {
                    let from = self.root * vec3(s * 0.138, 0.0, -0.44);
                    self.kick(
                        commands,
                        from,
                        back * 0.5 + side * s * (0.45 + any() * 0.4) + Vec3::Y * 0.45,
                        wide * (1.0 + any() * 0.5),
                    );
                }
            }
            // Une bouffée par tour de volant, au plus fort du coup.
            Way::Stack if passed(was.crank / TAU - 0.25, gait.crank / TAU - 0.25) => {
                let mouth = *at * vec3(0.0, j.much, 0.0);
                for k in 0..4 {
                    let odd = |n: u32| dice(seed.wrapping_add(17 * k + n)) - 0.5;
                    let push = Vec3::Y * (1.1 + 0.8 * gait.pace + 0.7 * odd(1)) + back * 0.9 * gait.pace * (1.0 + odd(2));
                    let from = mouth + vec3(odd(3) * 0.08, k as f32 * 0.05, odd(4) * 0.08);
                    let size = 0.24 + 0.06 * gait.pace + 0.14 * odd(5);
                    self.puffs.one(commands, Fluff::Soot, from, push + side * odd(6) * 0.5, (size, 1.5 + 0.8 * odd(7)));
                }
            }
            // La vapeur s'échappe du cylindre, sur le côté.
            Way::Slide if passed(was.crank / TAU - 0.75, gait.crank / TAU - 0.75) => {
                let push = -side * 0.7 + Vec3::Y * 0.35 + back * 0.4 * gait.pace;
                self.puffs.one(commands, Fluff::White, at.translation, push, (0.11, 0.5));
            }
            Way::Pipe if passed(was.crank * 0.32, gait.crank * 0.32) => {
                let mouth = *at * vec3(0.0, j.much, -0.02);
                let size = 0.08 + 0.13 * gait.push().max(0.0);
                self.puffs.one(commands, Fluff::Soot, mouth, Vec3::Y * 0.55 + back * (0.2 + 0.7 * gait.pace), (size, 0.8));
            }
            // En hiver, on voit leur souffle.
            Way::Head if self.snowy && passed(was.time * 0.55 + j.when, gait.time * 0.55 + j.when) => {
                let nose = *at * vec3(0.0, -0.02, j.much);
                self.puffs.one(commands, Fluff::White, nose, at.rotation * vec3(0.0, 0.05, 0.45), (0.1, 0.9));
            }
            // La caisse touche le sol, et le souffle des hélices couche la poussière autour.
            Way::Crate if was.lowered() < 0.96 && gait.lowered() >= 0.96 => {
                let foot = vec3(at.translation.x, self.relief.height(at.translation.xz()), at.translation.z);
                for k in 0..8 {
                    let way = Quat::from_rotation_y((k as f32 + dice(k)) / 8.0 * TAU) * Vec3::Z;
                    self.kick(commands, foot + way * 0.22, way * 0.9 + Vec3::Y * 0.15, 0.11);
                }
            }
            _ => {}
        }
    }
}

pub struct ConvoyPlugin;

impl Plugin for ConvoyPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Rigs>().add_systems(Update, (follow, topple, stir).chain().after(Hand).after(Posed));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Où est chaque pièce, le convoi posé à l'origine.
    fn stand(rig: &[(String, Joint)], gait: &Gait) -> Vec<Transform> {
        let mut all: Vec<Transform> = Vec::new();
        for (_, j) in rig {
            let from = j.on.map_or(Vec3::ZERO, |k| rig[k].1.at);
            let on = j.on.map_or(Transform::IDENTITY, |k| all[k]);
            all.push(on * Transform::from_translation(j.at - from) * gait.pose(j));
        }
        all
    }

    /// Les convois de chaque époque, puis les engins.
    const EVERY: [(bool, usize); 11] = [
        (false, 0),
        (false, 1),
        (false, 2),
        (false, 3),
        (false, 4),
        (false, 5),
        (true, 1),
        (true, 2),
        (true, 3),
        (true, 4),
        (true, 5),
    ];

    /// Lancé depuis assez longtemps pour que plus rien ne change que sa foulée.
    fn cruising(of: (bool, usize)) -> Gait {
        let mut gait = Gait::new(of, 3);
        (0..240).for_each(|_| gait.go(1.0 / 60.0, 1.7 / 60.0, 0.0, false));
        gait
    }

    #[test]
    fn every_convoy_comes_apart_and_back_together() {
        let library = Library::default();
        for (war, age) in EVERY {
            let of = (war, age);
            let (near, far) = (joints(&library, of, false), joints(&library, of, true));
            assert!(near.len() > if war { 8 } else { 12 }, "{of:?}");
            // De près et de loin, ce sont les mêmes pièces dans le même ordre.
            assert!(near.iter().map(|(_, j)| j).eq(far.iter().map(|(_, j)| j)), "{of:?}");
            for (k, (name, joint)) in near.iter().enumerate() {
                assert!(joint.on.is_none_or(|on| on < k), "{name} : ce qui la porte vient après elle");
            }
            let model = whole(&library, war, age);
            let (low, high) = model.points().fold((Vec3::MAX, Vec3::MIN), |(a, b), p| (a.min(p), b.max(p)));
            // Un engin est plus haut qu'un convoi, et le bras armé d'un trébuchet dépasse derrière lui.
            let (top, long) = if war { (1.35, 0.9) } else { (0.9, 0.6) };
            assert!(low.y > -0.03 && high.y < top && high.z < long && low.z > -long, "{of:?} : {low} {high}");
        }
        let used: Vec<Way> = EVERY.into_iter().flat_map(|of| joints(&library, of, false)).map(|(_, j)| j.way).collect();
        assert!(WAYS.iter().all(|(name, way)| used.contains(way) || panic!("aucune pièce ne fait « {name} »")));
    }

    #[test]
    fn hooves_hold_the_ground_and_never_dig_into_it() {
        let library = Library::default();
        for of in [(false, 0), (false, 1), (false, 2), (true, 5)] {
            let rig = joints(&library, of, false);
            let mut gait = cruising(of);
            let planted = gait.legs().stand;
            let mut slips = Vec::new();
            for _ in 0..180 {
                let was = (gait, stand(&rig, &gait));
                gait.go(1.0 / 60.0, 1.7 / 60.0, 0.0, false);
                let now = stand(&rig, &gait);
                for (k, (_, j)) in rig.iter().enumerate().filter(|(_, (_, j))| j.way == Way::Shin) {
                    let foot = |all: &[Transform]| all[k] * vec3(0.0, -j.at.y, 0.0);
                    assert!(foot(&now).y > -0.012, "{of:?} : {}", foot(&now).y);
                    let phase = (was.0.step() + j.when).rem_euclid(1.0);
                    if phase < planted * 0.9 {
                        // Le sol défile sous lui : posé, il devrait reculer d'autant.
                        slips.push((foot(&now).z - foot(&was.1).z) * SIZE / (1.7 / 60.0));
                    } else if (planted + 0.15..0.75).contains(&phase) {
                        assert!(foot(&now).y > 0.02, "{of:?} : il traîne la patte, {} à {phase}", foot(&now).y);
                    }
                }
            }
            let mean = slips.iter().sum::<f32>() / slips.len() as f32;
            assert!((-1.15..-0.8).contains(&mean), "{of:?} : le pied recule de {mean:.2} fois le chemin");
        }
    }

    #[test]
    fn the_crank_drives_the_rod_and_the_rod_the_piston() {
        let library = Library::default();
        let rig = joints(&library, (false, 3), false);
        let find = |way: Way| rig.iter().position(|(_, j)| j.way == way).unwrap();
        let (rod, slide, crank) = (find(Way::Rod), find(Way::Slide), find(Way::Crank));
        let long = rig[rod].1.when;
        let mut gait = cruising((false, 3));
        for _ in 0..60 {
            gait.go(1.0 / 60.0, 0.02, 0.0, false);
            let all = stand(&rig, &gait);
            // Un bout de la bielle est sur le maneton, l'autre sur la tige.
            let pin = all[crank] * vec3(rig[rod].1.at.x, 0.0, rig[rod].1.much);
            assert!(pin.distance(all[rod].translation) < 1e-3);
            assert!((all[rod] * vec3(0.0, 0.0, long)).distance(all[slide].translation) < 1e-3);
        }
    }

    #[test]
    fn a_carrier_sets_its_crate_down_and_takes_it_back() {
        let library = Library::default();
        let rig = joints(&library, (false, 5), false);
        let box_ = rig.iter().position(|(_, j)| j.way == Way::Crate).unwrap();
        let low = library.copy(&rig[box_].0).points().map(|p| p.y).fold(0.0, f32::min);
        let foot = |gait: &Gait| stand(&rig, gait)[box_].translation.y + low;
        let mut gait = Gait::new((false, 5), 1);
        let wait = |gait: &mut Gait, busy| (0..180).for_each(|_| gait.go(1.0 / 60.0, 0.0, 0.0, busy));
        wait(&mut gait, false);
        assert!(foot(&gait) > 0.3);
        wait(&mut gait, true);
        assert!((-0.01..0.06).contains(&foot(&gait)), "{}", foot(&gait));
        wait(&mut gait, false);
        assert!(foot(&gait) > 0.3);
    }

    #[test]
    fn nothing_jumps_from_one_image_to_the_next() {
        let library = Library::default();
        for of in EVERY {
            let rig = joints(&library, of, false);
            let mut gait = Gait::new(of, 9);
            let mut last = stand(&rig, &gait);
            for k in 0..900 {
                // Il attend, part, tourne, freine, décharge.
                let (gone, gap) =
                    if (60..500).contains(&k) { (1.7 / 60.0, if k % 200 < 40 { 0.5 } else { 0.0 }) } else { (0.0, 0.0) };
                gait.go(1.0 / 60.0, gone, gap, k > 560 && k < 760);
                let now = stand(&rig, &gait);
                for ((name, j), (a, b)) in rig.iter().zip(last.iter().zip(&now)) {
                    assert!(b.translation.is_finite() && b.rotation.is_finite(), "{name}");
                    let far = a.translation.distance(b.translation);
                    assert!(far < 0.045 || matches!(j.way, Way::Blink | Way::Tread), "{name} saute de {far} à l'image {k}");
                }
                last = now;
            }
        }
    }
}
