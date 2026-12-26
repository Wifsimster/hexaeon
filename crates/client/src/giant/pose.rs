//! Les gestes d'un géant : comment il dort, se lève, marche, frappe et s'épuise. Tout se déduit de ce que l'on en sait
//! et de l'heure ; les jambes, elles, vont là où sont ses pieds.

use std::f32::consts::{PI, TAU};

use bevy::prelude::*;
use sim::Biome;

use super::feet::Stride;
use super::{Giant, HITS};
use crate::convoy::{Joint, glance, twitch, wave};
use crate::relief::smooth;

/// Le geste d'une pièce.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Way {
    Trunk,
    Neck,
    Head,
    Jaw,
    Lid,
    /// Une oreille, ou les branchies de la salamandre.
    Ear,
    /// Ce qui pousse sur son dos.
    Plant,
    Thigh,
    Shin,
    Foot,
    /// D'une pièce, ou de cinq qui s'enroulent.
    Tail,
    /// Le crabe : ses yeux au bout d'une tige, et ses bras.
    Stalk,
    Arm,
    Fore,
    Claw,
    Pinch,
    /// Une plaque du nid.
    Slab,
}

pub const WAYS: [(&str, Way); 17] = [
    ("trunk", Way::Trunk),
    ("neck", Way::Neck),
    ("head", Way::Head),
    ("jaw", Way::Jaw),
    ("lid", Way::Lid),
    ("ear", Way::Ear),
    ("plant", Way::Plant),
    ("thigh", Way::Thigh),
    ("shin", Way::Shin),
    ("foot", Way::Foot),
    ("tail", Way::Tail),
    ("stalk", Way::Stalk),
    ("arm", Way::Arm),
    ("fore", Way::Fore),
    ("claw", Way::Claw),
    ("pinch", Way::Pinch),
    ("slab", Way::Slab),
];

/// Comment chacun est bâti.
#[derive(Clone, Copy, Debug)]
pub struct Frame {
    pub stride: Stride,
    /// Entre quels moments du lever montent l'avant, puis l'arrière : un bison se met d'abord sur ses jambes de derrière.
    rise: [(f32, f32); 2],
    /// De combien ils descendent quand il se couche, et de combien il se penche alors sur le côté.
    lie: [f32; 2],
    side: f32,
    /// Le cou de celui qui dort : baissé, tourné, rentré ; puis sa tête : baissée, tournée, penchée ; et sa queue : baissée,
    /// enroulée.
    neck: [f32; 3],
    head: [f32; 3],
    tail: [f32; 2],
    /// De combien il plie les jambes, debout.
    low: f32,
}

impl Frame {
    pub fn of(ground: Biome) -> Self {
        let stride = |long: f32, stand: f32, lift: f32| Stride { long, stand, lift };
        match ground {
            Biome::Meadow => Self {
                stride: stride(1.5, 0.68, 0.3),
                rise: [(0.5, 0.9), (0.22, 0.6)],
                lie: [0.84, 0.8],
                side: 0.05,
                neck: [0.12, 0.12, 0.0],
                head: [-0.55, 0.1, 0.06],
                tail: [0.0, 0.0],
                low: 0.06,
            },
            Biome::Forest => Self {
                stride: stride(1.75, 0.66, 0.36),
                rise: [(0.5, 0.9), (0.22, 0.6)],
                lie: [0.92, 0.9],
                side: 0.05,
                neck: [1.3, 0.15, 0.0],
                head: [-1.2, 0.15, 0.08],
                tail: [0.0, 0.0],
                low: 0.07,
            },
            Biome::Marsh => Self {
                stride: stride(1.0, 0.74, 0.2),
                rise: [(0.3, 0.72), (0.42, 0.85)],
                lie: [0.56, 0.54],
                side: 0.03,
                neck: [0.62, 0.0, 0.34],
                head: [-0.5, 0.08, 0.0],
                tail: [0.0, 0.5],
                low: 0.03,
            },
            Biome::Mountain => Self {
                stride: stride(1.3, 0.7, 0.28),
                rise: [(0.25, 0.62), (0.5, 0.88)],
                lie: [0.84, 0.8],
                side: 0.05,
                neck: [0.5, 0.1, 0.0],
                head: [-0.42, 0.1, 0.05],
                tail: [0.0, 0.0],
                low: 0.05,
            },
            Biome::Volcano => Self {
                stride: stride(1.3, 0.68, 0.24),
                rise: [(0.28, 0.66), (0.42, 0.82)],
                lie: [0.62, 0.56],
                side: 0.0,
                neck: [0.9, 0.12, 0.0],
                head: [-0.85, 0.1, 0.0],
                tail: [0.12, 0.42],
                low: 0.0,
            },
            Biome::Coast => Self {
                stride: stride(1.15, 0.62, 0.3),
                rise: [(0.3, 0.72), (0.38, 0.8)],
                lie: [0.62, 0.62],
                side: 0.0,
                neck: [0.0; 3],
                head: [0.0; 3],
                tail: [0.0; 2],
                low: 0.0,
            },
        }
    }
}

/// Une jambe au repos, dans l'espace du modèle.
#[derive(Clone, Copy, Debug)]
pub struct Leg {
    /// Ses trois pièces, de la hanche au pied.
    pub on: [usize; 3],
    pub hip: Vec3,
    knee: Vec3,
    pub ankle: Vec3,
    pub when: f32,
}

/// Les jambes d'un géant, dans l'ordre de ses pièces.
pub fn legs<'a>(joints: impl Iterator<Item = &'a Joint<Way>>) -> Vec<Leg> {
    let joints: Vec<_> = joints.collect();
    let feet = joints.iter().enumerate().filter(|(_, j)| j.way == Way::Foot);
    feet.map(|(foot, j)| {
        let shin = j.on.expect("un pied sans jambe");
        let thigh = joints[shin].on.expect("une jambe sans cuisse");
        Leg { on: [thigh, shin, foot], hip: joints[thigh].at, knee: joints[shin].at, ankle: j.at, when: j.when }
    })
    .collect()
}

/// Où va un pied, dans l'espace du modèle : sa cheville, et comment il est posé.
#[derive(Clone, Copy, Debug)]
pub struct Goal {
    pub ankle: Vec3,
    pub tilt: Quat,
}

/// Une base droite, d'après la direction d'un os et l'axe de son genou.
fn basis(bone: Vec3, axis: Vec3) -> Quat {
    let bone = bone.normalize();
    Quat::from_mat3(&Mat3::from_cols(bone, axis, bone.cross(axis)))
}

/// La pointe du pied, devant la cheville.
pub const TOE: f32 = 0.2;

impl Leg {
    /// Sa pointe, vue de la cheville.
    pub fn toe(&self) -> Vec3 {
        vec3(0.0, -self.ankle.y, TOE)
    }

    /// Au bout de sa foulée, la jambe ne va plus jusqu'au sol : le talon se lève, et la pointe reste où elle est.
    fn heel(&self, ankle: Vec3, tilt: Quat) -> (Vec3, Quat) {
        let reach = (self.knee.distance(self.hip) + self.ankle.distance(self.knee)) * 0.995;
        let raised = |by: f32| {
            let turned = tilt * Quat::from_rotation_x(by);
            (ankle + tilt * self.toe() - turned * self.toe(), turned)
        };
        if ankle.distance(self.hip) <= reach {
            return (ankle, tilt);
        }
        let (mut low, mut high) = (0.0, 1.1);
        for _ in 0..7 {
            let half = (low + high) / 2.0;
            if raised(half).0.distance(self.hip) > reach { low = half } else { high = half }
        }
        raised(high)
    }

    /// Plie la jambe pour que la cheville arrive là : ce que tournent la cuisse et le jarret, dans l'espace du tronc.
    fn bend(&self, goal: Vec3) -> (Quat, Quat) {
        let (thigh, shin) = (self.knee - self.hip, self.ankle - self.knee);
        let (a, b) = (thigh.length(), shin.length());
        let line = (self.ankle - self.hip).normalize();
        let pole = (thigh - line * thigh.dot(line)).normalize_or(Vec3::Z);
        let to = goal - self.hip;
        let far = to.length().clamp((a - b).abs() + 0.02, (a + b) * 0.999);
        let way = to.normalize_or(Vec3::NEG_Y);
        // Le genou garde son côté.
        let out = Quat::from_rotation_arc(line, way) * pole;
        let along = (a * a + far * far - b * b) / (2.0 * far);
        let knee = way * along + out * (a * a - along * along).max(0.0).sqrt();
        let (rest, now) = (line.cross(pole), way.cross(out).normalize());
        let turn = |was: Vec3, is: Vec3| basis(is, now) * basis(was, rest).inverse();
        (turn(thigh, knee), turn(shin, way * far - knee))
    }
}

fn turned(pitch: f32, yaw: f32, roll: f32) -> Transform {
    Transform::from_rotation(Quat::from_euler(EulerRot::YXZ, yaw, pitch, roll))
}

/// Monte de `a` à `b`, puis redescend de `c` à `d`.
fn bump([a, b, c, d]: [f32; 4], x: f32) -> f32 {
    smooth(a, b, x) * (1.0 - smooth(c, d, x))
}

/// Ce que l'on sait de lui à cet instant.
#[derive(Clone, Copy, Debug)]
pub struct Mood {
    pub giant: Giant,
    /// L'heure, en secondes.
    pub time: f32,
    /// 1 quand il marche, 0 à l'arrêt : adouci.
    pub pace: f32,
    /// 1 s'il se lève, 0 s'il se couche.
    pub rising: f32,
    /// La pente sous lui, dans son repère.
    pub slope: Quat,
}

/// Ce qu'un coup fait à chaque partie du corps.
#[derive(Clone, Copy, Default, Debug)]
struct Blow {
    /// Il se cabre, avance, s'écrase, se tourne et se penche.
    rear: f32,
    ahead: f32,
    down: f32,
    yaw: f32,
    pitch: f32,
    neck: Vec2,
    head: Vec2,
    jaw: f32,
    /// La queue qui fouette.
    whip: f32,
}

impl Mood {
    /// La part du lever de l'avant (0) ou de l'arrière (1).
    fn up(&self, frame: &Frame, end: usize) -> f32 {
        smooth(frame.rise[end].0, frame.rise[end].1, self.giant.awake)
    }

    /// La tête se lève avant tout le reste.
    fn alert(&self) -> f32 {
        smooth(0.08, 0.42, self.giant.awake)
    }

    /// Debout pour de bon.
    fn stands(&self) -> f32 {
        smooth(0.75, 1.0, self.giant.awake)
    }

    /// Le cri du réveil.
    pub fn roar(&self) -> f32 {
        self.rising * bump([0.52, 0.62, 0.86, 0.98], self.giant.awake)
    }

    /// Il s'ébroue.
    fn shake(&self) -> f32 {
        let a = self.giant.awake;
        self.rising * bump([0.82, 0.86, 0.95, 1.0], a) * (a * TAU * 24.0).sin()
    }

    fn step(&self, frame: &Frame) -> f32 {
        self.giant.walked / frame.stride.long
    }

    /// Un souffle : très lent quand il dort, court quand il n'en peut plus.
    pub fn breath(&self) -> f32 {
        let own = self.giant.id as f32 * 0.37;
        let [calm, live, spent] = [0.105, 0.24, 0.62].map(|rate| wave(self.time * rate + own));
        calm.lerp(live.lerp(spent, self.giant.weary), smooth(0.1, 0.4, self.giant.awake))
    }

    fn blow(&self) -> Blow {
        let Some(b) = self.giant.blow else { return Blow::default() };
        // Il s'arme, frappe, puis se reprend.
        let arm = bump([0.0, 0.3, HITS - 0.13, HITS], b);
        let hits = bump([HITS - 0.12, HITS, 0.66, 1.0], b);
        let after = bump([0.58, 0.7, 0.76, 1.0], b);
        match self.giant.ground {
            // Il se cabre un peu, retombe tête baissée, et relève les cornes.
            Biome::Meadow => Blow {
                rear: 0.34 * arm,
                ahead: 0.26 * hits - 0.08 * arm,
                down: 0.08 * hits,
                pitch: 0.1 * hits - 0.06 * after,
                neck: vec2(0.5 * hits - 0.32 * arm - 0.55 * after, 0.0),
                head: vec2(0.4 * hits + 0.25 * arm - 0.55 * after, 0.22 * after),
                jaw: 0.12 * hits,
                ..default()
            },
            Biome::Forest => Blow {
                rear: 0.42 * arm,
                ahead: 0.24 * hits - 0.08 * arm,
                down: 0.1 * hits,
                pitch: 0.1 * hits - 0.05 * after,
                neck: vec2(hits - 0.2 * arm - 0.7 * after, 0.0),
                head: vec2(0.35 * hits + 0.35 * arm - 0.2 * after, 0.28 * after),
                jaw: 0.1 * hits,
                ..default()
            },
            // Elle se dresse, et retombe de tout son poids.
            Biome::Marsh => Blow {
                rear: 0.4 * arm,
                ahead: 0.05 * hits,
                down: 0.13 * hits,
                pitch: 0.05 * hits,
                neck: vec2(0.12 * hits - 0.25 * arm, 0.0),
                head: vec2(-0.2 * arm, 0.0),
                jaw: 0.5 * bump([0.2, 0.42, 0.7, 0.9], b),
                ..default()
            },
            // Il se dresse, et abat la patte.
            Biome::Mountain => Blow {
                rear: 0.92 * bump([0.02, 0.33, 0.47, 0.72], b),
                ahead: 0.16 * hits,
                down: 0.03 * hits,
                yaw: 0.22 * arm - 0.3 * hits,
                neck: vec2(0.55 * arm + 0.35 * hits, 0.0),
                head: vec2(0.2 * arm, 0.0),
                jaw: 0.55 * bump([0.12, 0.3, 0.62, 0.85], b),
                ..default()
            },
            // Elle recule, la gueule ouverte, et mord ; sa queue fouette de l'autre côté.
            Biome::Volcano => Blow {
                rear: 0.12 * arm,
                ahead: 0.34 * hits - 0.16 * arm,
                down: 0.05 * hits + 0.05 * arm,
                yaw: 0.2 * arm - 0.22 * hits,
                pitch: 0.05 * hits,
                neck: vec2(0.35 * hits - 0.45 * arm, 0.2 * arm - 0.3 * hits),
                head: vec2(-0.1 * arm - 0.1 * hits, 0.2 * arm - 0.25 * hits),
                jaw: 0.75 * bump([0.12, 0.36, HITS - 0.06, HITS], b),
                whip: hits - arm,
            },
            // Le bras fait le reste : voir `claw`.
            Biome::Coast => Blow {
                rear: 0.16 * arm,
                ahead: 0.2 * hits - 0.1 * arm,
                down: 0.08 * hits,
                yaw: 0.25 * arm - 0.22 * hits,
                pitch: 0.12 * hits,
                ..default()
            },
        }
    }

    /// Les pattes de devant quittent le sol pendant qu'il se cabre : à quel point, et où, par rapport au tronc.
    fn paw(&self, leg: &Leg) -> (f32, Vec3) {
        let Some(b) = self.giant.blow else { return (0.0, Vec3::ZERO) };
        if leg.hip.z < 0.2 || matches!(self.giant.ground, Biome::Volcano | Biome::Coast) {
            return (0.0, Vec3::ZERO);
        }
        let off = bump([0.05, 0.24, HITS - 0.1, HITS], b);
        if self.giant.ground != Biome::Mountain {
            return (off, leg.ankle + vec3(0.0, 0.2, -0.12));
        }
        if leg.hip.x < 0.0 {
            return (off, leg.ankle + vec3(0.02, 0.28, 0.22));
        }
        // La patte armée monte au-dessus de la tête, puis s'abat devant.
        let (high, low) = (leg.hip + vec3(0.2, 0.5, 0.45), leg.hip + vec3(-0.26, -0.35, 0.72));
        (bump([0.05, 0.24, HITS, HITS + 0.12], b), high.lerp(low, smooth(HITS - 0.13, HITS, b)))
    }

    /// Le tronc, dans l'espace du modèle.
    fn trunk(&self, frame: &Frame, at: Vec3, legs: &[Leg]) -> Transform {
        let (g, blow) = (&self.giant, self.blow());
        let (fore, hind) = legs.iter().fold((f32::MIN, f32::MAX), |(a, b), l| (a.max(l.hip.z), b.min(l.hip.z)));
        // De combien l'avant et l'arrière sont encore couchés.
        let (front, back) = (frame.lie[0] * (1.0 - self.up(frame, 0)), frame.lie[1] * (1.0 - self.up(frame, 1)));
        let share = (at.z - hind) / (fore - hind);
        let stands = self.stands();
        let (step, pace, spent) = (self.step(frame), self.pace * stands, g.weary * stands);
        // Il pèse d'un côté, puis de l'autre ; à bout de forces, il s'affaisse sur une patte.
        let weigh = wave(step + 0.12);
        let limp = spent * pace * wave(step + 0.25).max(0.0);
        // La terre tremble quand il remue, et quand il commence à se lever.
        let quake = (g.stir + 0.35 * bump([0.0, 0.08, 0.2, 0.35], g.awake)) * (1.0 - stands);
        let shiver = |rate: f32| wave(self.time * rate) * (0.6 + 0.4 * wave(self.time * 0.7)) * quake;
        let pitch = (front - back).atan2(fore - hind)
            + 0.018 * pace * wave(step * 2.0 + 0.1)
            + 0.05 * spent
            + 0.06 * limp
            + 0.012 * shiver(2.3)
            - 0.05 * self.roar()
            + blow.pitch;
        let roll = frame.side * (1.0 - self.up(frame, 1))
            + 0.045 * pace * weigh * (1.0 + g.weary)
            + 0.022 * shiver(1.7)
            + 0.075 * self.shake();
        let yaw = 0.035 * pace * wave(step + 0.3) + 0.03 * self.shake() + blow.yaw;
        let drop = front * share + back * (1.0 - share) + (frame.low + blow.down) * stands + 0.05 * spent + 0.05 * limp;
        let bob = 0.022 * pace * wave(step * 2.0) + 0.02 * shiver(3.1).abs();
        let mut to = turned(pitch, yaw, roll);
        to.translation = at + vec3(0.05 * pace * weigh, bob - drop, blow.ahead);
        // Il se cabre autour de ses hanches de derrière.
        if blow.rear > 0.0 {
            to.rotate_around(vec3(0.0, at.y - 0.02, hind), Quat::from_rotation_x(-blow.rear));
        }
        // Couché, il est à plat sur la pente ; debout, il s'y tient à moitié droit.
        let lean = Quat::IDENTITY.slerp(self.slope, 1.0 - 0.45 * stands);
        to.translation = (lean * to.translation).lerp(to.translation, stands);
        to.rotation = lean * to.rotation;
        let swell = 0.016f32.lerp(0.008 + 0.01 * g.weary, stands);
        to.with_scale(Vec3::splat(1.0 + swell * self.breath()))
    }

    /// Une pièce qui n'est ni le tronc ni une jambe, autour de son pivot.
    fn piece(&self, frame: &Frame, j: &Joint<Way>) -> Transform {
        let (g, blow, t) = (&self.giant, self.blow(), self.time + self.giant.id as f32 * 7.3);
        let (much, when) = (j.much, j.when);
        let (alert, stands, roar, breath) = (self.alert(), self.stands(), self.roar(), self.breath());
        let asleep = 1.0 - alert;
        let (step, pace, spent) = (self.step(frame), self.pace * stands, g.weary * stands);
        // Ce qu'il fait quand il n'a rien à faire.
        let idle =
            (1.0 - pace) * alert * (1.0 - 0.6 * g.weary) * (1.0 - 0.8 * g.blow.map_or(0.0, |b| bump([0.0, 0.15, 0.8, 1.0], b)));
        match j.way {
            Way::Neck => {
                let [low, side, back] = frame.neck.map(|v| v * asleep);
                let nod = 0.05 * pace * wave(step * 2.0 - 0.1) + 0.012 * breath;
                let mut to = turned(
                    low + nod + 0.36 * spent - 0.3 * roar + blow.neck.x,
                    side + 0.3 * idle * glance(t, 0.0) + blow.neck.y,
                    0.04 * self.shake(),
                );
                to.translation.z = 0.004 * breath - back;
                to
            }
            Way::Head => {
                let [low, side, roll] = frame.head.map(|v| v * asleep);
                turned(
                    low - 0.04 * pace * wave(step * 2.0 - 0.2) - 0.12 * spent - 0.2 * roar + blow.head.x,
                    side + 0.22 * idle * glance(t, 0.05) + 0.03 * g.stir * asleep * wave(self.time * 1.9) + blow.head.y,
                    roll + 0.1 * self.shake() + 0.05 * idle * glance(t * 0.7, 0.4),
                )
            }
            // Les deux mandibules du crabe s'écartent de côté.
            Way::Jaw if much != 0.0 => turned(0.0, 0.0, much * (0.1 * alert * wave(t * 0.7 + much * 0.1) + 0.45 * roar)),
            Way::Jaw => {
                let pants = spent * (0.14 + 0.06 * breath);
                let chews = 0.05 * idle * smooth(0.5, 0.8, wave(t * 0.05)) * wave(t * 0.9).max(0.0);
                turned(0.5 * roar + blow.jaw + pants + chews + 0.012 * asleep * breath.max(0.0), 0.0, 0.0)
            }
            // Elle tourne autour de l'œil : `much` dit vers où il regarde.
            Way::Lid => {
                let axis = vec3(much.cos(), 0.0, -much.sin());
                Transform::from_rotation(Quat::from_axis_angle(axis, -1.15 * self.gaze()))
            }
            Way::Ear => {
                let flick = twitch(t * 0.13 + when) * (0.35 + 0.65 * alert);
                let hang = 0.35 * asleep + 0.3 * spent;
                turned(
                    0.1 * wave(t * 0.21 + when) * alert,
                    much * (0.4 * flick - 0.25 * roar),
                    0.1 * self.shake() - much * (hang - 0.35 * flick),
                )
            }
            Way::Plant => {
                let rises = bump([0.05, 0.3, 0.6, 0.9], g.awake);
                let jolt = 0.6 * g.stir + 0.5 * pace + 1.4 * self.shake().abs() + rises;
                let sway = |rate: f32, k: f32| wave(t * rate + when * k) * much * (0.02 + 0.055 * jolt);
                turned(sway(1.3, 1.0), 0.0, sway(1.7, 3.0))
            }
            Way::Tail if much == 0.0 => {
                let flick = twitch(t * 0.11 + when);
                turned(-0.12 * pace - 0.25 * roar, 0.3 * wave(t * 0.19) * alert + 0.5 * flick, 0.25 * flick)
            }
            Way::Tail => {
                let first = f32::from(u8::from(much < 1.5));
                let swing = 0.13 * alert * wave(t * 0.17 - when * 0.5) + 0.1 * pace * wave(step - when * 0.45);
                let whip = 0.34 * blow.whip * (1.0 - 0.1 * much);
                let lift = frame.tail[0] * asleep * first + 0.05 * roar + 0.03 * alert * wave(t * 0.13 + when);
                turned(lift, frame.tail[1] * asleep + swing + whip, 0.0)
            }
            Way::Stalk => {
                let look = 0.3 * idle * glance(t * 1.3, when * 0.2);
                turned(1.05 * asleep + 0.1 * wave(t * 0.3 + when) * alert + 0.4 * spent, look, -0.1 * much * alert)
            }
            Way::Arm => {
                let (arm, hits) = self.claw(much);
                turned(
                    0.25 * hits - 0.5 * arm + 0.06 * alert * breath - 0.3 * roar + 0.05 * pace * wave(step * 2.0 + much * 0.25),
                    much * (0.25 * arm + 0.2 * roar - 0.2 * hits - 0.62 * asleep),
                    much * (0.75 * arm + 0.45 * roar - 0.15 * asleep - 0.18 * spent),
                )
            }
            Way::Fore => {
                let (arm, hits) = self.claw(much);
                turned(0.35 * hits - 0.7 * arm, much * (0.35 * arm - 0.35 * hits - 0.55 * asleep), 0.0)
            }
            Way::Claw => {
                let (arm, hits) = self.claw(much);
                turned(0.1 * asleep - 0.35 * arm + 0.3 * hits + 0.15 * spent, much * 0.25 * asleep, 0.0)
            }
            Way::Pinch => {
                let snap = 0.3 * alert * twitch(t * 0.09 + much * 0.27);
                turned(0.0, much * (0.55 * self.claw(much).0 + 0.4 * roar + snap), 0.0)
            }
            _ => Transform::IDENTITY,
        }
    }

    /// Le bras droit du crabe : armé, puis abattu.
    fn claw(&self, side: f32) -> (f32, f32) {
        match self.giant.blow {
            Some(b) if side > 0.0 => (bump([0.0, 0.32, HITS - 0.12, HITS], b), bump([HITS - 0.12, HITS, 0.68, 1.0], b)),
            _ => (0.0, 0.0),
        }
    }

    /// Ses yeux : 0 fermés, 1 grands ouverts.
    fn gaze(&self) -> f32 {
        let g = &self.giant;
        let open = smooth(0.03, 0.2, g.awake) * (1.0 - 0.45 * g.weary);
        // Il cligne, souvent deux fois.
        let t = (self.time * 0.19 + g.id as f32 * 0.31).fract() / 0.05;
        let blink = if t < 1.0 { (t * TAU).sin().abs() } else { 0.0 };
        open * (1.0 - blink)
    }

    /// Ce qui luit en lui, de 0 à 1 : la braise couve quand il dort, et prend quand il se met en colère.
    pub fn ember(&self) -> f32 {
        let g = &self.giant;
        let sleeps = 0.2 + 0.07 * self.breath() + 0.25 * g.stir;
        let wakes = 0.72 + 0.05 * self.breath() - 0.3 * g.weary;
        let rage = g.blow.map_or(0.0, |b| bump([0.0, 0.35, 0.7, 1.0], b)).max(self.roar());
        sleeps.lerp(wakes, smooth(0.05, 0.6, g.awake)).lerp(1.0, rage)
    }

    /// Chaque pièce sur celle qui la porte. `goals` : où vont ses pieds, dans l'ordre de `legs`.
    pub fn stand(&self, frame: &Frame, joints: &[&Joint<Way>], legs: &[Leg], goals: &[Goal]) -> Vec<Transform> {
        let from = |j: &Joint<Way>| j.at - j.on.map_or(Vec3::ZERO, |k| joints[k].at);
        let mut all: Vec<Transform> =
            joints.iter().map(|j| Transform::from_translation(from(j)) * self.piece(frame, j)).collect();
        let root = joints[0].at;
        let trunk = self.trunk(frame, root, legs);
        all[0] = trunk;
        // Tout se calcule dans l'espace du tronc : c'est lui qui porte les jambes.
        let inverse = trunk.compute_affine().inverse();
        for (leg, goal) in legs.iter().zip(goals) {
            let mut ankle = inverse.transform_point3(goal.ankle) + root;
            let mut tilt = trunk.rotation.inverse() * goal.tilt;
            // Couché, il a les jambes repliées sous lui.
            let (start, stop) = frame.rise[usize::from(leg.hip.z < 0.0)];
            let out = smooth(start - 0.1, start + (stop - start) * 0.45, self.giant.awake);
            if out < 1.0 {
                let tuck = vec3(leg.ankle.x * 0.92, leg.hip.y - 0.42, leg.hip.z - leg.hip.z.signum() * 0.22);
                ankle = tuck.lerp(ankle, out) + Vec3::Y * 0.12 * (out * PI).sin();
                tilt = Quat::from_rotation_x(0.9).slerp(tilt, out);
            }
            let (off, paw) = self.paw(leg);
            ankle = ankle.lerp(paw, off);
            tilt = tilt.slerp(Quat::from_rotation_x(0.7), off);
            (ankle, tilt) = leg.heel(ankle, tilt);
            let (thigh, shin) = leg.bend(ankle);
            all[leg.on[0]].rotation = thigh;
            all[leg.on[1]].rotation = thigh.inverse() * shin;
            all[leg.on[2]].rotation = shin.inverse() * tilt;
        }
        all
    }
}

/// Une plaque du nid. `open` : 0 fermée sur lui, 1 renversée. `shut` : au coucher, c'est la terre qui se referme.
pub fn slab(j: &Joint<Way>, open: f32, shut: bool, stir: f32, time: f32) -> Transform {
    let (out, axis) = (vec3(j.much.sin(), 0.0, j.much.cos()), vec3(j.much.cos(), 0.0, -j.much.sin()));
    let mut at = Transform::from_translation(j.at);
    if shut {
        // Elle remonte autour de lui, et se tasse.
        let gone = smooth(0.0, 0.85, open - 0.15 * j.when);
        at.translation += out * 0.12 * gone - Vec3::Y * 0.85 * gone;
        return at.with_rotation(Quat::from_axis_angle(axis, 0.12 * gone));
    }
    // Chacune cède à son tour.
    let one = smooth(0.12 + 0.22 * j.when, 0.5 + 0.35 * j.when, open);
    let heave = bump([0.02, 0.2, 0.3, 0.6], open);
    // Son dos la soulève, puis elle glisse et s'écroule sur le bord.
    let lifts = bump([0.1 + 0.2 * j.when, 0.36 + 0.2 * j.when, 0.5 + 0.2 * j.when, 0.8 + 0.2 * j.when], open);
    let shiver = stir * wave(time * (2.1 + j.when)) * 0.02;
    at.translation += out * (0.42 * one + 0.02 * heave) + Vec3::Y * (0.05 * heave + 0.5 * shiver.abs() - 0.2 * one);
    at.scale.y = 1.0 - 0.5 * one;
    at.with_rotation(
        Quat::from_axis_angle(axis, 0.1 * one + 0.2 * lifts + 0.08 * heave + shiver)
            * Quat::from_rotation_y((j.when - 0.5) * 0.35 * one),
    )
}
