//! La faune : des bêtes en pièces, dessinées dans `tools/models/fauna/`, assemblées ici pour chaque image d'un mouvement.
//! Comme `folk.rs`, ce module ne connaît que des corps : ni règle, ni chasse, ni horloge.

use std::f32::consts::{FRAC_PI_2, PI, TAU};

use bevy::prelude::*;
use sim::Biome;

use crate::look::library::{Library, Model};

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Beast {
    Hare,
    Aurochs,
    Deer,
    Boar,
    Moose,
    Ibex,
    Lizard,
    Seal,
    Goat,
    Songbird,
    Crow,
    Gull,
    Eagle,
    Heron,
    Butterfly,
    Dragonfly,
    Frog,
    Crab,
    Dolphin,
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Gait {
    Rest,
    Graze,
    Walk,
    Run,
    Strike,
    Fall,
    Fly,
    Glide,
}

/// Une pièce et sa place.
pub type Part = (&'static str, Transform);

fn at(p: Vec3) -> Transform {
    Transform::from_translation(p)
}

fn spun(q: Quat) -> Transform {
    Transform::from_rotation(q)
}

/// Tourné vers sa gauche, penché en avant, incliné sur sa droite.
fn turned(a: Vec3) -> Quat {
    Quat::from_rotation_y(a.x) * Quat::from_rotation_x(a.y) * Quat::from_rotation_z(a.z)
}

/// Une onde de période 1, au plus haut quand `f` vaut `top`.
fn wave(f: f32, top: f32) -> f32 {
    ((f - top) * TAU).cos()
}

/// De 0 à 1 entre `a` et `b`, sans à-coup.
fn ease(f: f32, a: f32, b: f32) -> f32 {
    let t = ((f - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Monte à 1 au milieu de `a` et `b`, et revient.
fn bump(f: f32, a: f32, b: f32) -> f32 {
    (PI * ((f - a) / (b - a)).clamp(0.0, 1.0)).sin().powi(2)
}

// ------------------------------------------------------- les pattes

/// Une patte à deux os : l'articulation, le genou qui plie vers `knee`, la cheville. Trop loin, elle se tend sans s'étirer.
fn leg(joint: Vec3, ankle: Vec3, [upper, lower]: [f32; 2], knee: Vec3) -> [Transform; 2] {
    let way = ankle - joint;
    let far = way.length().clamp((upper - lower).abs() + 0.01, (upper + lower) * 0.999);
    let along = way.normalize_or(Vec3::NEG_Y);
    let side = (knee - along * knee.dot(along)).normalize_or(Vec3::Z);
    let half = (upper * upper - lower * lower + far * far) / (2.0 * far);
    let bend = joint + along * half + side * (upper * upper - half * half).max(0.0).sqrt();
    // La charnière est en travers de la patte ; l'avant reste devant, que le genou plie devant ou derrière.
    let hinge = side.cross(along) * if knee.z < 0.0 { -1.0 } else { 1.0 };
    let bone = |from: Vec3, to: Vec3| {
        let y = (from - to).normalize_or(Vec3::Y);
        at(from).with_rotation(Quat::from_mat3(&Mat3::from_cols(hinge, y, hinge.cross(y))))
    };
    [bone(joint, bend), bone(bend, joint + along * far)]
}

/// Une allure. Les pattes vont toujours dans le même ordre : arrière droite, arrière gauche, avant droite, avant gauche.
#[derive(Clone, Copy)]
struct Step {
    /// Ce que l'on parcourt en un cycle, en tuiles.
    stride: f32,
    /// La part du cycle où une patte porte, et le moment où chacune se pose.
    duty: f32,
    beats: [f32; 4],
    lift: f32,
    /// Le dos plie de côté, plie de haut en bas, le corps bascule, le corps décolle.
    sway: f32,
    arch: f32,
    pitch: f32,
    leap: f32,
}

/// Le pas : arrière droite, avant droite, arrière gauche, avant gauche.
const PACE: Step =
    Step { stride: 0.0, duty: 0.62, beats: [0.0, 0.5, 0.25, 0.75], lift: 0.1, sway: 0.05, arch: 0.0, pitch: 0.0, leap: 0.0 };
/// Le galop : les deux de derrière, un vol tendu, les deux de devant, un vol ramassé.
const GALLOP: Step =
    Step { duty: 0.26, beats: [0.0, 0.1, 0.45, 0.56], lift: 0.3, sway: 0.0, arch: 0.2, pitch: 0.14, leap: 0.13, ..PACE };

impl Step {
    /// Où est une patte à cet instant, par rapport à sa place : posée, elle recule à la vitesse du corps ; levée, elle
    /// continue sur sa lancée, revient, et devance sa place avant de se poser. `w` : de combien le pied pend.
    fn tread(&self, t: f32) -> Vec4 {
        let half = self.duty * self.stride / 2.0;
        let t = t.rem_euclid(1.0);
        if t < self.duty {
            return vec4(0.0, 0.0, half - self.stride * t, 0.0);
        }
        let u = (t - self.duty) / (1.0 - self.duty);
        let speed = -self.stride * (1.0 - self.duty) * (1.1 - self.duty);
        let z = half * (u * u * (6.0 - 4.0 * u) - 1.0) + speed * u * (1.0 - u) * (1.0 - 2.0 * u);
        let up = (PI * u).sin();
        vec4(0.0, self.lift * up, z, up.sqrt())
    }
}

// ------------------------------------------------------- les quadrupèdes

/// Un squelette debout. Le tronc plie à la taille, d'où tout le reste se mesure ; les longueurs sont celles de `fauna/big.ts`.
struct Bones {
    name: &'static str,
    /// Hauteur de la taille : c'est aussi l'unité des poses.
    waist: f32,
    hip: Vec3,
    shoulder: Vec3,
    /// Cuisse, canon, pied.
    hind: [f32; 3],
    fore: [f32; 3],
    neck: Vec3,
    nape: f32,
    /// L'oreille, et de combien elle penche.
    ear: Vec3,
    prick: f32,
    /// La queue, et de combien elle se lève au repos.
    tail: Vec3,
    wag: f32,
    /// L'inclinaison du cou et de la tête : debout, puis en train de brouter ; de combien le tronc se baisse alors, et le cou s'allonge.
    hold: Vec2,
    graze: Vec4,
    /// Le tronc au repos : la bête assise lève l'avant.
    sit: f32,
    /// Ce que donne la langue, si elle lèche.
    mouth: Vec3,
    /// Les pattes écartées d'un lézard.
    sprawl: f32,
    walk: Step,
    run: Step,
    /// Ce que portent sur la tête les premières allures ; couchée, elle roule d'autant pour poser la corne du dessous.
    crown: (&'static str, usize),
    lay: f32,
    /// Taille, et grosseur de la tête.
    looks: [Vec2; 3],
}

/// Le corps à un instant : des écarts avec la bête debout. Les longueurs sont en hauteurs de taille.
#[derive(Clone, Copy, Default)]
struct Pose {
    place: Vec3,
    trunk: Vec3,
    /// Le dos rond, puis plié vers la gauche.
    bend: Vec2,
    breath: f32,
    /// Le cou s'allonge pour atteindre l'herbe.
    reach: f32,
    neck: Vec3,
    head: Vec3,
    /// Tournées, la droite, la gauche, puis couchées en arrière.
    ears: Vec3,
    /// Levée, puis balancée.
    tail: Vec2,
    feet: [Vec4; 4],
    tongue: f32,
    shut: bool,
    /// De debout, 0, à couché sur le flanc, 1.
    down: f32,
}

impl Pose {
    fn to(self, other: Self, t: f32) -> Self {
        let mut feet = self.feet;
        feet.iter_mut().zip(other.feet).for_each(|(a, b)| *a = a.lerp(b, t));
        Self {
            place: self.place.lerp(other.place, t),
            trunk: self.trunk.lerp(other.trunk, t),
            bend: self.bend.lerp(other.bend, t),
            neck: self.neck.lerp(other.neck, t),
            head: self.head.lerp(other.head, t),
            ears: self.ears.lerp(other.ears, t),
            tail: self.tail.lerp(other.tail, t),
            feet,
            ..self
        }
    }
}

impl Bones {
    fn parts(&self, look: usize, p: &Pose) -> Vec<Part> {
        let unit = self.waist;
        let mut all = Vec::with_capacity(28);
        let body = at(vec3(0.0, unit, 0.0) + p.place * unit) * spun(turned(p.trunk));
        let half = |k: f32| spun(turned(vec3(p.bend.y * k, p.bend.x * k, 0.0)));
        let (chest, rump) = (body * half(1.0), body * half(-1.0));
        let full = Transform::from_scale(vec3(1.0 + p.breath, 1.0 + p.breath, 1.0));
        all.push(("trunk", chest * full));
        all.push(("rump", rump * full));

        // Le cou et la tête se règlent sur l'horizon, pas sur le tronc : le regard reste calme quand le dos ondule.
        let lean = p.trunk.y + p.bend.x;
        let (tilt, nod) = (self.hold.x + p.neck.y, self.hold.y + p.head.y);
        let neck = chest * at(self.neck) * spun(turned(vec3(p.neck.x, tilt - lean, p.neck.z)));
        let long = 1.0 + p.reach;
        all.push(("neck", neck.with_scale(vec3(1.0, long, 1.0))));
        let level = Quat::from_rotation_x(-tilt) * turned(vec3(p.head.x, nod, p.head.z));
        let head = neck * at(vec3(0.0, self.nape * long, 0.0)).with_rotation(level).with_scale(Vec3::splat(self.looks[look].y));
        all.push(("head", head));
        all.push((if p.shut { "shut" } else { "eyes" }, head));
        if look < self.crown.1 {
            all.push((self.crown.0, head));
        }
        if p.tongue > 0.05 {
            all.push(("tongue", head * at(self.mouth).with_scale(vec3(1.0, 1.0, p.tongue))));
        }
        for (side, turn) in [(-1.0, p.ears.x), (1.0, p.ears.y)] {
            if self.ear != Vec3::ZERO {
                let set = Quat::from_rotation_x(-0.2 - p.ears.z) * Quat::from_rotation_z(-side * self.prick);
                let ear = at(self.ear * vec3(side, 1.0, 1.0)).with_rotation(set * Quat::from_rotation_y(side * (0.35 + turn)));
                all.push(("ear", head * ear));
            }
        }
        if self.sprawl > 0.0 {
            // Une longue queue en trois tronçons, qui suit le dos avec un temps de retard.
            let along = at(vec3(0.0, 0.0, -0.21));
            let bend = |k: f32| spun(turned(vec3(-p.tail.y * k, p.tail.x, 0.0)));
            let root = rump * at(self.tail) * bend(0.6);
            let mid = root * along * bend(1.0);
            all.extend([("tail", root), ("tailmid", mid), ("tailtip", mid * along * bend(1.3))]);
        } else {
            let wag = Quat::from_rotation_y(p.tail.y) * Quat::from_rotation_x(self.wag + p.tail.x);
            all.push(("tail", rump * at(self.tail).with_rotation(wag)));
        }

        for (k, foot) in p.feet.iter().enumerate() {
            let side = if k % 2 == 0 { -1.0 } else { 1.0 };
            let (trunk, joint, [upper, lower, sole], knee, names) = if k < 2 {
                (rump, self.hip, self.hind, Vec3::NEG_Z, ["hindleg", "hindshin", "hindfoot"])
            } else {
                (chest, self.shoulder, self.fore, Vec3::Z, ["foreleg", "foreshin", "forefoot"])
            };
            let joint = joint * vec3(side, 1.0, 1.0);
            let ankle = vec3(joint.x + side * self.sprawl, sole, joint.z) + foot.truncate() * unit;
            let knee = if self.sprawl > 0.0 { vec3(side * 0.6, 1.0, 0.0) } else { knee };
            let [high, low] = leg(trunk * joint, ankle, [upper, lower], knee);
            let end = low * vec3(0.0, -lower, 0.0);
            let flat = Quat::from_rotation_y(side * self.sprawl * 4.0);
            all.push((names[0], high));
            all.push((names[1], low));
            all.push((names[2], at(end).with_rotation(flat.slerp(low.rotation, foot.w.clamp(0.0, 1.0)))));
        }

        // Couché : tout bascule d'un bloc sur le flanc gauche, sans trop s'éloigner de là où la bête se tenait.
        let over = FRAC_PI_2 * p.down;
        let whole = at(vec3(-0.6 * unit * over.sin().max(0.0), 0.0, 0.0)) * spun(Quat::from_rotation_z(-over));
        let whole = Transform::from_scale(Vec3::splat(self.looks[look].x)) * whole;
        all.iter_mut().for_each(|(_, t)| *t = whole * *t);
        all
    }

    /// Le petit fait deux foulées quand l'adulte en fait une : ils avancent à la même vitesse.
    fn brisk(look: usize) -> f32 {
        if look == 2 { 2.0 } else { 1.0 }
    }

    fn feet(&self, look: usize, step: &Step, f: f32) -> [Vec4; 4] {
        // Un pas mesuré en tuiles, pour des pattes mesurées en hauteurs de taille.
        let cycle = Step { stride: step.stride / Self::brisk(look) / (self.waist * self.looks[look].x), ..*step };
        step.beats.map(|beat| cycle.tread(f - beat))
    }

    /// Respire, tourne une oreille puis la tête.
    fn rest(&self, f: f32) -> Pose {
        let glance = bump(f, 0.25, 0.95);
        // Le lézard fait des pompes au soleil.
        let press = if self.sprawl > 0.0 { bump(f * 2.0, 0.0, 1.0) * 0.28 - 0.28 } else { self.sit * 0.35 };
        Pose {
            breath: 0.014 * wave(f, 0.4),
            place: vec3(0.0, 0.004 * wave(f, 0.4) + press, 0.0),
            trunk: vec3(0.0, self.sit, 0.0),
            neck: vec3(0.3 * glance, 0.03 * wave(f, 0.3), 0.0),
            head: vec3(0.35 * glance, -0.05 * glance, 0.06 * glance),
            ears: vec3(0.7 * bump(f, 0.05, 0.4), -0.6 * bump(f, 0.5, 0.8), 0.0),
            tail: vec2(0.1 * bump(f, 0.1, 0.5), 0.4 * wave(f, 0.3)),
            ..default()
        }
    }

    /// De combien le cou et la tête s'inclinent pour toucher l'herbe. Le petit a la tête grosse : il la baisse moins.
    fn dig(&self, look: usize) -> Vec2 {
        self.graze.xy() - self.hold - if look == 2 { vec2(0.16, 0.14) } else { Vec2::ZERO }
    }

    /// La tête dans l'herbe : elle arrache, mâche, et avance le museau. Qui a une langue lèche.
    fn feed(&self, look: usize, f: f32) -> Pose {
        let pull = bump(f, 0.0, 0.45);
        let lick = if self.mouth == Vec3::ZERO { 0.0 } else { bump((f * 2.0).fract(), 0.1, 0.8) };
        let bow = self.graze.z;
        let dig = self.dig(look);
        Pose {
            breath: 0.012 * wave(f, 0.6),
            trunk: vec3(0.0, bow, 0.0),
            place: vec3(0.0, -0.3 * bow, 0.01),
            reach: self.graze.w,
            bend: vec2(0.03, 0.03 * wave(f, 0.2)),
            neck: vec3(0.14 * wave(f, 0.25), dig.x - 0.05 * pull, 0.0),
            head: vec3(0.12 * wave(f, 0.3), dig.y - 0.16 * pull + 0.04 * wave(f * 3.0, 0.0), 0.1 * wave(f, 0.5)),
            ears: vec3(0.3 * bump(f, 0.5, 0.7), 0.6 * bump(f, 0.6, 0.95), 0.0),
            tail: vec2(0.12, 0.45 * wave(f * 2.0, 0.2)),
            tongue: lick,
            feet: [vec4(0.0, 0.0, -0.04, 0.0), vec4(0.0, 0.0, 0.06, 0.0), vec4(0.0, 0.0, 0.14, 0.0), vec4(0.0, 0.0, -0.05, 0.0)],
            ..default()
        }
    }

    fn walk(&self, look: usize, step: &Step, f: f32) -> Pose {
        let nod = wave(f * 2.0, 0.15);
        let sway = step.sway * wave(f, step.beats[2]);
        Pose {
            place: vec3(0.0, 0.014 * wave(f * 2.0, 0.1) - 0.012, 0.0),
            trunk: vec3(0.0, 0.015 * wave(f * 2.0, 0.4), 0.03 * wave(f, 0.3)),
            bend: vec2(0.0, sway),
            neck: vec3(-sway, 0.12 + 0.05 * nod, 0.0),
            head: vec3(0.0, 0.05 - 0.03 * nod, 0.0),
            ears: vec3(0.1 * nod, 0.1 * nod, 0.1),
            tail: vec2(
                0.05,
                if self.sprawl > 0.0 { 1.4 * step.sway * wave(f, step.beats[2] + 0.18) } else { 0.28 * wave(f, 0.2) },
            ),
            feet: self.feet(look, step, f),
            ..default()
        }
    }

    /// L'arrière se pose et pousse, le dos se tend, l'avant reçoit, le dos se ramasse et les pattes se croisent.
    fn gallop(&self, look: usize, step: &Step, f: f32) -> Pose {
        let (rock, coil) = (wave(f, 0.6), wave(f, 0.93));
        Pose {
            place: vec3(0.0, (step.leap * (0.5 * wave(f * 2.0, 0.84) + 0.35 * coil)).max(-0.2), 0.0),
            trunk: vec3(0.0, step.pitch * rock, 0.02 * wave(f, 0.3)),
            bend: vec2(step.arch * coil, 0.0),
            neck: vec3(0.0, 0.3 + 0.16 * wave(f, 0.7), 0.0),
            head: vec3(0.0, 0.02 + 0.08 * wave(f, 0.8), 0.0),
            ears: vec3(0.2, 0.2, 0.9 + 0.2 * coil),
            tail: vec2(0.9 + 0.35 * coil, 0.0),
            feet: self.feet(look, step, f),
            ..default()
        }
    }

    /// Il recule d'un appui, tête basse, puis tout le poids part en avant et la tête remonte d'un coup : il porte à la
    /// moitié du geste.
    fn strike(&self, look: usize, f: f32) -> Pose {
        let foot = |z: f32, up: f32| vec4(0.0, up, z, 0.6 * up.min(0.1) * 10.0);
        let ready = Pose { neck: vec3(0.0, 0.1, 0.0), ears: vec3(0.0, 0.0, 0.5), ..default() };
        // Qui rampe a déjà la tête basse, et une longue queue ne se dresse pas : elle toucherait qui la monte.
        let (nod, lash) = if self.sprawl > 0.0 { (0.0, 0.25) } else { (1.0, 1.1) };
        let armed = Pose {
            place: vec3(0.0, -0.09, -0.16),
            trunk: vec3(0.0, 0.1, 0.05),
            bend: vec2(0.12, 0.05),
            neck: vec3(-0.12, 0.5 * self.dig(look).x * nod, 0.0),
            head: vec3(-0.15, (0.6 - if look == 2 { 0.3 } else { 0.0 }) * nod, 0.18),
            ears: vec3(0.0, 0.0, 1.0),
            tail: vec2(0.5, 0.3),
            feet: [foot(-0.02, 0.0), foot(0.03, 0.0), foot(0.05, 0.0), foot(-0.04, 0.0)],
            ..default()
        };
        let struck = Pose {
            place: vec3(0.0, 0.0, 0.3),
            trunk: vec3(0.04, -0.12, -0.04),
            bend: vec2(-0.1, -0.05),
            neck: vec3(0.15, -0.12, 0.0),
            head: vec3(0.2, -0.55, -0.3),
            ears: vec3(0.0, 0.0, 1.0),
            tail: vec2(lash, -0.2),
            feet: [foot(-0.02, 0.0), foot(0.03, 0.0), foot(0.42, 0.0), foot(0.28, 0.12)],
            ..default()
        };
        let step = |a: Pose, b: Pose, t: f32| {
            let mut p = a.to(b, t);
            p.feet[2] += vec4(0.0, 0.12, 0.0, 0.5) * (PI * t).sin();
            p
        };
        match f {
            f if f < 0.32 => ready.to(armed, ease(f, 0.0, 0.32)),
            f if f < 0.5 => step(armed, struck, (f - 0.32) / 0.18),
            f if f < 0.65 => step(armed, struck, 1.0),
            f => step(struck, ready, ease(f, 0.65, 1.0)),
        }
    }

    /// Les genoux cèdent, la bête verse sur le flanc, le cou suit, les pattes se détendent.
    fn fall(&self, look: usize, f: f32) -> Pose {
        let (buckle, topple, limp) = (ease(f, 0.0, 0.42), ease(f, 0.22, 0.68).powf(1.4), ease(f, 0.4, 0.95));
        let bounce = 0.05 * bump(f, 0.66, 0.9);
        let lizard = self.sprawl > 0.0;
        let lay = if look < self.crown.1 { self.lay } else { 0.12 };
        // Celles du dessus retombent vers le sol, celles du dessous s'y posent.
        let foot = |over: f32, ahead: f32, up: f32| vec4(over, if lizard { 0.2 } else { up }, ahead, 1.0) * limp;
        let feet = if lizard {
            [foot(0.5, -0.5, 0.0), foot(-0.6, -0.2, 0.0), foot(0.3, 0.6, 0.0), foot(-0.5, 0.2, 0.0)]
        } else {
            [foot(0.24, -0.28, 0.2), foot(0.09, 0.0, 0.32), foot(0.26, 0.1, 0.12), foot(0.09, 0.3, 0.3)]
        };
        Pose {
            place: vec3(0.0, -0.42 * buckle * (1.0 - limp), 0.05 * buckle),
            trunk: vec3(0.0, 0.28 * bump(f, 0.05, 0.7), 0.0),
            bend: vec2(0.1 * limp, 0.06 * limp),
            neck: vec3(
                (0.3 - 0.35 * lay) * limp - 0.5 * bump(f, 0.1, 0.7),
                -0.35 * bump(f, 0.0, 0.55) + (1.2 - self.hold.x) * limp,
                0.0,
            ),
            head: vec3(0.12 * limp, -0.4 * bump(f, 0.0, 0.5) + (0.95 - self.hold.y) * limp, lay * ease(f, 0.2, 0.62)),
            ears: vec3(0.0, 0.0, 0.8 * limp),
            tail: vec2(0.35 * limp, 0.3 * limp),
            feet,
            shut: f > 0.55,
            // Le lézard finit sur le dos, le ventre clair en l'air.
            down: (topple - bounce) * if lizard { 1.94 } else { 1.0 },
            ..default()
        }
    }

    fn pose(&self, look: usize, gait: Gait, f: f32) -> Pose {
        let quick = (f * Self::brisk(look)).fract();
        let go = |step: &Step| if step.leap > 0.0 { self.gallop(look, step, quick) } else { self.walk(look, step, quick) };
        match gait {
            Gait::Graze => self.feed(look, f),
            Gait::Walk => go(&self.walk),
            Gait::Run => go(&self.run),
            Gait::Strike => self.strike(look, f),
            Gait::Fall => self.fall(look, f),
            _ => self.rest(f),
        }
    }
}

const DEER: Bones = Bones {
    name: "deer",
    waist: 0.545,
    hip: vec3(0.085, -0.02, -0.2),
    shoulder: vec3(0.085, -0.045, 0.2),
    hind: [0.25, 0.275, 0.05],
    fore: [0.23, 0.25, 0.05],
    neck: vec3(0.0, 0.075, 0.25),
    nape: 0.26,
    ear: vec3(0.052, 0.082, -0.005),
    prick: 0.95,
    tail: vec3(0.0, 0.07, -0.305),
    wag: 0.35,
    hold: vec2(0.6, 0.22),
    graze: vec4(2.5, 1.2, 0.11, 0.2),
    sit: 0.0,
    mouth: Vec3::ZERO,
    sprawl: 0.0,
    walk: Step { stride: 0.72, ..PACE },
    run: Step { stride: 1.9, ..GALLOP },
    crown: ("antlers", 1),
    lay: 0.45,
    looks: [vec2(1.0, 1.22), vec2(0.88, 1.26), vec2(0.58, 1.55)],
};
const AUROCHS: Bones = Bones {
    name: "aurochs",
    waist: 0.7,
    hip: vec3(0.13, 0.0, -0.3),
    shoulder: vec3(0.14, -0.09, 0.28),
    hind: [0.33, 0.33, 0.075],
    fore: [0.29, 0.29, 0.075],
    neck: vec3(0.0, 0.1, 0.34),
    nape: 0.23,
    ear: vec3(0.105, 0.07, -0.03),
    prick: 1.75,
    tail: vec3(0.0, 0.1, -0.44),
    wag: 0.12,
    hold: vec2(1.15, 0.5),
    graze: vec4(2.3, 1.3, 0.27, 0.35),
    walk: Step { stride: 1.05, ..PACE },
    run: Step { stride: 2.4, arch: 0.13, pitch: 0.1, leap: 0.09, lift: 0.26, ..GALLOP },
    crown: ("horns", 2),
    lay: 0.8,
    looks: [vec2(1.14, 1.1), vec2(1.0, 1.1), vec2(0.6, 1.4)],
    ..DEER
};
const BOAR: Bones = Bones {
    name: "boar",
    waist: 0.36,
    hip: vec3(0.085, -0.01, -0.15),
    shoulder: vec3(0.095, -0.04, 0.17),
    hind: [0.165, 0.165, 0.04],
    fore: [0.15, 0.15, 0.04],
    neck: vec3(0.0, 0.03, 0.24),
    nape: 0.075,
    ear: vec3(0.07, 0.09, -0.01),
    prick: 0.65,
    tail: vec3(0.0, 0.05, -0.255),
    wag: 0.3,
    hold: vec2(1.35, 0.3),
    graze: vec4(1.86, 0.72, 0.18, 0.2),
    walk: Step { stride: 0.5, ..PACE },
    run: Step { stride: 1.45, arch: 0.13, pitch: 0.12, leap: 0.12, ..GALLOP },
    crown: ("", 0),
    looks: [vec2(1.0, 1.1), vec2(0.9, 1.08), vec2(0.52, 1.35)],
    ..DEER
};
const MOOSE: Bones = Bones {
    name: "moose",
    waist: 0.9,
    hip: vec3(0.11, -0.03, -0.24),
    shoulder: vec3(0.115, -0.07, 0.24),
    hind: [0.41, 0.44, 0.07],
    fore: [0.39, 0.41, 0.07],
    neck: vec3(0.0, 0.15, 0.29),
    nape: 0.22,
    ear: vec3(0.065, 0.085, -0.02),
    prick: 1.05,
    tail: vec3(0.0, 0.08, -0.37),
    wag: 0.3,
    hold: vec2(0.95, 0.42),
    graze: vec4(2.6, 1.4, 0.36, 0.6),
    walk: Step { stride: 1.1, lift: 0.13, ..PACE },
    run: Step { stride: 2.5, arch: 0.12, pitch: 0.09, leap: 0.08, ..GALLOP },
    lay: 1.0,
    looks: [vec2(1.0, 1.12), vec2(0.9, 1.12), vec2(0.55, 1.4)],
    ..DEER
};
const IBEX: Bones = Bones {
    name: "ibex",
    waist: 0.42,
    hip: vec3(0.075, -0.01, -0.15),
    shoulder: vec3(0.08, -0.035, 0.155),
    hind: [0.2, 0.21, 0.042],
    fore: [0.185, 0.195, 0.042],
    neck: vec3(0.0, 0.07, 0.2),
    nape: 0.18,
    ear: vec3(0.045, 0.068, -0.012),
    prick: 1.3,
    tail: vec3(0.0, 0.07, -0.245),
    wag: 0.7,
    hold: vec2(0.55, 0.25),
    graze: vec4(1.9, 1.25, 0.24, 0.25),
    mouth: vec3(0.0, -0.036, 0.165),
    walk: Step { stride: 0.56, ..PACE },
    run: Step { stride: 1.6, leap: 0.17, ..GALLOP },
    crown: ("horns", 2),
    lay: 0.3,
    looks: [vec2(1.0, 1.2), vec2(0.88, 1.22), vec2(0.58, 1.5)],
    ..DEER
};
/// Montés, ils tiennent la tête plus bas et devant eux : cornes et bois laissent la place à qui est en selle.
const IBEX_RIDDEN: Bones = Bones { hold: vec2(1.2, 0.8), looks: [vec2(1.0, 1.0), vec2(0.88, 1.22), vec2(0.58, 1.5)], ..IBEX };
const DEER_RIDDEN: Bones = Bones { hold: vec2(0.85, 0.35), ..DEER };
const GOAT: Bones = Bones {
    name: "goat",
    prick: 1.75,
    wag: 2.3,
    graze: vec4(2.4, 1.15, 0.17, 0.2),
    mouth: Vec3::ZERO,
    looks: [vec2(0.76, 1.24), vec2(0.7, 1.24), vec2(0.45, 1.5)],
    ..IBEX
};
const HARE: Bones = Bones {
    name: "hare",
    waist: 0.15,
    hip: vec3(0.055, -0.015, -0.06),
    shoulder: vec3(0.04, -0.03, 0.08),
    hind: [0.1, 0.105, 0.018],
    fore: [0.062, 0.066, 0.018],
    neck: vec3(0.0, 0.04, 0.1),
    nape: 0.05,
    ear: vec3(0.026, 0.066, -0.012),
    prick: 0.28,
    tail: vec3(0.0, 0.03, -0.155),
    wag: 1.2,
    hold: vec2(0.4, 0.1),
    graze: vec4(1.5, 0.6, 0.12, 0.2),
    sit: -0.28,
    walk: Step {
        stride: 0.36,
        duty: 0.48,
        beats: [0.0, 0.03, 0.46, 0.54],
        lift: 0.25,
        arch: 0.2,
        pitch: 0.12,
        leap: 0.16,
        ..PACE
    },
    run: Step {
        stride: 1.25,
        duty: 0.2,
        beats: [0.0, 0.05, 0.48, 0.57],
        lift: 0.85,
        arch: 0.42,
        pitch: 0.24,
        leap: 1.15,
        ..GALLOP
    },
    crown: ("", 0),
    looks: [vec2(1.0, 1.15), vec2(0.95, 1.15), vec2(0.62, 1.35)],
    ..DEER
};
const LIZARD: Bones = Bones {
    name: "lizard",
    waist: 0.15,
    hip: vec3(0.09, -0.01, -0.2),
    shoulder: vec3(0.1, -0.01, 0.2),
    hind: [0.13, 0.135, 0.018],
    fore: [0.12, 0.125, 0.018],
    neck: vec3(0.0, 0.01, 0.27),
    nape: 0.1,
    ear: Vec3::ZERO,
    tail: vec3(0.0, 0.0, -0.32),
    hold: vec2(1.35, 0.0),
    graze: vec4(1.62, 0.12, 0.1, 0.2),
    mouth: vec3(0.0, -0.024, 0.225),
    sprawl: 0.12,
    walk: Step { stride: 0.42, duty: 0.6, beats: [0.0, 0.5, 0.5, 0.0], lift: 0.22, sway: 0.26, ..PACE },
    run: Step { stride: 0.8, duty: 0.45, beats: [0.0, 0.5, 0.5, 0.0], lift: 0.3, sway: 0.36, ..PACE },
    crown: ("", 0),
    looks: [vec2(1.0, 1.12), vec2(0.88, 1.12), vec2(0.5, 1.35)],
    ..DEER
};

// ------------------------------------------------------- le phoque

/// Taille, et grosseur de la tête.
const SEAL: [Vec2; 3] = [vec2(1.0, 1.12), vec2(0.86, 1.15), vec2(0.52, 1.45)];

/// Deux moitiés qui plient à la taille : une vague part du bassin, jette le poitrail en avant, et recommence.
fn seal(look: usize, gait: Gait, f: f32) -> Vec<Part> {
    let hump = wave(f, 0.0);
    // Le poitrail et le bassin plient ; le cou et la tête se règlent sur l'horizon ; le corps roule ; chaque nageoire
    // balaie et s'écarte.
    let (mut front, mut rear, mut roll, mut breath, mut fins) = (-0.12, 0.05, 0.0, 0.0, [vec2(0.25, 0.95); 2]);
    let (mut neck, mut head, mut shut) = (vec3(0.0, 0.5, 0.0), vec3(0.0, 0.05, 0.0), false);
    let tail;
    match gait {
        Gait::Walk | Gait::Run => {
            let k = if gait == Gait::Run { 1.45 } else { 1.0 };
            (front, rear) = (0.06 + 0.2 * k * hump, -0.06 - 0.24 * k * wave(f, 0.1));
            neck.y = 0.72 + 0.14 * k * wave(f, 0.45);
            head.y = 0.02 + 0.08 * k * wave(f, 0.55);
            tail = vec2(0.1 * wave(f, 0.3), -0.1 - 0.3 * k * wave(f, 0.2));
            fins = [vec2(0.2 + 0.5 * k * wave(f, 0.3), 0.95); 2];
        }
        Gait::Graze => {
            // Il se prélasse : sur le flanc, en banane, et se tapote le ventre.
            let pat = bump(f, 0.1, 0.3) + bump(f, 0.3, 0.5);
            (front, rear, roll) = (-0.2 - 0.05 * hump, 0.2 + 0.06 * hump, 1.45 + 0.1 * hump);
            neck = vec3(-0.25, 0.75, 0.0);
            head = vec3(-0.45 + 0.25 * bump(f, 0.5, 0.95), 0.1, 0.35);
            tail = vec2(0.2 * hump, 0.25 * wave(f, 0.2));
            fins = [vec2(-0.1 - 0.7 * pat, 1.2 - 0.3 * pat), vec2(1.3, -0.1)];
            shut = f > 0.05 && f < 0.55;
        }
        Gait::Fall => {
            let (slump, over) = (ease(f, 0.0, 0.45), ease(f, 0.3, 0.8));
            (front, rear) = (-0.12 + 0.17 * slump - 0.25 * bump(f, 0.0, 0.35), 0.05 - 0.02 * over);
            roll = 1.32 * over - 0.06 * bump(f, 0.8, 1.0);
            neck = vec3(0.3 * over, 0.5 + 0.72 * slump - 0.4 * bump(f, 0.0, 0.3), 0.0);
            head = vec3(0.1 * over, 0.05 + 0.2 * slump, 0.15 * over);
            fins = [vec2(0.6 * over, 0.95 + 0.3 * over), vec2(0.25 + 1.05 * over, 0.95 - 1.05 * over)];
            tail = vec2(0.15 * over, -0.05);
            shut = f > 0.55;
        }
        _ => {
            let glance = bump(f, 0.2, 0.9);
            breath = 0.016 * wave(f, 0.4);
            neck = vec3(0.35 * glance, 0.5 + 0.05 * wave(f, 0.4), 0.0);
            head = vec3(0.4 * glance, 0.05 - 0.12 * glance, 0.08 * glance);
            tail = vec2(0.12 * wave(f, 0.1), -0.05 + 0.16 * bump(f, 0.5, 0.9));
            fins[0].x += 0.2 * bump(f, 0.6, 0.85);
        }
    }
    let whole = Transform::from_scale(Vec3::splat(SEAL[look].x)) * spun(Quat::from_rotation_z(-roll));
    let full = Transform::from_scale(vec3(1.0 + breath, 1.0 + breath, 1.0));
    let chest = whole * spun(Quat::from_rotation_x(front));
    let rump = whole * spun(Quat::from_rotation_x(rear));
    let nape = chest * at(vec3(0.0, 0.07, 0.24)) * spun(turned(neck - Vec3::Y * front));
    let level = Quat::from_rotation_x(-neck.y) * turned(head);
    let face = nape * at(vec3(0.0, 0.19, 0.0)).with_rotation(level).with_scale(Vec3::splat(SEAL[look].y));
    let fin = |side: f32, v: Vec2| {
        chest * at(vec3(side * 0.165, -0.07, 0.13)) * spun(Quat::from_rotation_z(side * v.y) * Quat::from_rotation_x(v.x))
    };
    vec![
        ("trunk", chest * full),
        ("rump", rump * full),
        ("neck", nape),
        ("head", face),
        (if shut { "shut" } else { "eyes" }, face),
        ("flipper", fin(-1.0, fins[0])),
        ("flipper", fin(1.0, fins[1])),
        ("tail", rump * at(vec3(0.0, -0.05, -0.45)) * spun(turned(vec3(tail.x, tail.y, 0.0)))),
    ]
}

// ------------------------------------------------------- le dauphin

/// Ce qu'il parcourt d'un saut au suivant, et sa hauteur au plus haut et au plus bas, autour de l'eau.
const LEAP: Vec3 = vec3(2.6, 0.55, -0.75);
const DOLPHIN: [f32; 3] = [1.0, 0.92, 0.8];

/// Il sort de l'eau, à y = 0, passe par-dessus et y replonge : son corps suit la courbe, la queue après la tête.
fn dolphin(look: usize, f: f32) -> Vec<Part> {
    let half = (LEAP.y - LEAP.z) / 2.0;
    let aim = |t: f32| Quat::from_rotation_x((half * TAU * ((t - 0.5) * TAU).sin() / LEAP.x).atan());
    let body = at(vec3(0.0, LEAP.y - half + half * wave(f, 0.5), 0.0)).with_scale(Vec3::splat(DOLPHIN[look]));
    let trunk = body * spun(aim(f));
    let rump = body * spun(aim(f - 0.07));
    // Il bat de la queue sous l'eau, et la laisse filer en l'air.
    let kick = 0.4 * ((f * 3.0 * TAU).sin()) * wave(f, 0.0).max(0.0);
    let tail = rump * at(vec3(0.0, 0.014, -0.4)) * spun(aim(f - 0.07).inverse() * aim(f - 0.15) * Quat::from_rotation_x(kick));
    let head = trunk * at(vec3(0.0, 0.0, 0.31)) * spun(aim(f).inverse() * aim(f + 0.06));
    let fin = |side: f32| {
        let swing = Quat::from_rotation_z(side * 0.85) * Quat::from_rotation_x(0.55 + 0.25 * wave(f, 0.5));
        trunk * at(vec3(side * 0.12, -0.085, 0.2)).with_rotation(swing)
    };
    vec![
        ("trunk", trunk),
        ("rump", rump),
        ("tail", tail),
        ("head", head),
        ("eyes", head),
        ("flipper", fin(-1.0)),
        ("flipper", fin(1.0)),
    ]
}

// ------------------------------------------------------- les oiseaux

/// Un oiseau : son corps est posé sur ses hanches, tout le reste se mesure de là. Longueurs de `fauna/small.ts`.
struct Bird {
    name: &'static str,
    leg: f32,
    /// Les hanches, l'épaule, le bout du bras, le cou et la queue, depuis le milieu du corps.
    hip: Vec3,
    shoulder: Vec3,
    arm: Vec2,
    neck: Vec3,
    tail: Vec3,
    /// Les deux os d'un long cou.
    spine: [f32; 2],
    /// Le corps posé se redresse, puis plonge pour picorer, et le bec avec lui.
    perch: f32,
    peck: Vec2,
    /// Le battement du bras et de la main ; en plané, leur angle.
    beat: Vec2,
    soar: Vec2,
    /// La durée d'un battement, et la vitesse, en tuiles par seconde.
    pace: Vec2,
    thighs: bool,
}

impl Bird {
    fn parts(&self, gait: Gait, f: f32) -> Vec<Part> {
        let aloft = matches!(gait, Gait::Fly | Gait::Glide);
        // Un oiseau ne tourne pas la tête : il la change de côté, d'un coup, et la tient.
        let turn = |a: f32, b: f32| ease(f, a, a + 0.09) - ease(f, b, b + 0.09);
        let (mut lift, mut roll, mut tilt, mut tail) = (0.0, 0.0, self.perch, -0.12);
        let mut head = vec3(0.75 * turn(0.1, 0.38) - 0.65 * turn(0.52, 0.8), 0.06, 0.12 * turn(0.1, 0.38));
        // Le long cou en S : le bas, le haut.
        let mut spine = vec2(0.5, -0.3);
        let (mut arm, mut hand) = (self.soar.x, self.soar.y);
        match gait {
            Gait::Fly => {
                (arm, hand) = (0.12 + self.beat.x * wave(f, 0.0), -0.1 + self.beat.y * wave(f, 0.17));
                lift = -0.16 * self.arm.x * wave(f, 0.06);
                (tilt, tail, head) = (0.04 * wave(f, 0.3), 0.05 * wave(f, 0.4), vec3(0.0, 0.05, 0.0));
                spine = vec2(1.0, -1.0);
            }
            Gait::Glide => {
                arm += 0.03 * wave(f, 0.2);
                hand += 0.05 * wave(f, 0.35);
                (lift, roll) = (0.05 * self.arm.x * wave(f, 0.5), 0.09 * wave(f, 0.0));
                (tilt, tail, head) = (0.0, 0.0, vec3(0.25 * wave(f, 0.1), 0.14, 0.0));
                spine = vec2(1.0, -1.0);
            }
            Gait::Graze if self.spine[0] > 0.0 => {
                // Il guette, penché, puis harponne, relève la tête et avale.
                let (dart, gulp) = (ease(f, 0.42, 0.5) - ease(f, 0.6, 0.74), bump(f, 0.72, 1.0));
                tilt = 0.1 + 0.32 * dart - 0.12 * gulp;
                spine = vec2(0.85 + 0.75 * dart - 0.3 * gulp, 0.05 + 2.35 * dart - 0.2 * gulp);
                head = vec3(0.0, 0.55 + 0.75 * dart - 1.0 * gulp, 0.0);
            }
            Gait::Graze => {
                let peck = bump(f, 0.02, 0.32) + bump(f, 0.3, 0.6);
                tilt = self.perch + (self.peck.x - self.perch) * peck;
                head = vec3(0.7 * turn(0.64, 0.88), 0.06 + (self.peck.y - 0.06) * peck, 0.0);
                tail = -0.12 + 0.2 * peck;
            }
            _ => {
                lift = 0.004 * wave(f, 0.4);
                tail += 0.3 * bump(f, 0.42, 0.54);
            }
        }

        let hips = at(vec3(0.0, self.leg + lift, 0.0));
        let body = hips * spun(turned(vec3(0.0, tilt, roll))) * at(self.hip * vec3(0.0, -1.0, -1.0));
        let mut all = vec![("body", body), ("tail", body * at(self.tail) * spun(Quat::from_rotation_x(tail)))];
        let mut face = body * at(self.neck);
        let mut lean = tilt;
        if self.spine[0] > 0.0 {
            for (piece, bow, long) in [("neck", spine.x, self.spine[0]), ("nape", spine.y, self.spine[1])] {
                let bone = face * spun(Quat::from_rotation_x(bow - lean));
                all.push((piece, bone));
                (face, lean) = (bone * at(vec3(0.0, long, 0.0)), bow);
            }
        }
        let face = face * spun(turned(head - Vec3::Y * lean));
        all.extend([("head", face), ("eyes", face)]);
        if !aloft {
            all.push(("fold", body));
        }
        for (side, names) in [(-1.0, ["armr", "handr"]), (1.0, ["arml", "handl"])] {
            if aloft {
                let set = Quat::from_rotation_z(side * arm) * Quat::from_rotation_y(side * -0.08);
                let arm = body * at(self.shoulder * vec3(side, 1.0, 1.0)).with_rotation(set);
                let bend = Quat::from_rotation_z(side * hand) * Quat::from_rotation_y(side * 0.12);
                all.extend([(names[0], arm), (names[1], arm * at(vec3(side * self.arm.x, self.arm.y, 0.0)).with_rotation(bend))]);
            }
            // Posé, la patte tombe droit ; en vol, elle traîne derrière.
            let hip = vec3(side * self.hip.x, 0.0, 0.0);
            let leg =
                if aloft { hips * at(hip).with_rotation(Quat::from_rotation_x(1.42)) } else { at(hip + Vec3::Y * self.leg) };
            all.push(("leg", leg));
            if self.thighs {
                all.push(("thigh", leg));
            }
        }
        all
    }
}

const CROW: Bird = Bird {
    name: "crow",
    leg: 0.125,
    hip: vec3(0.036, -0.05, -0.01),
    shoulder: vec3(0.05, 0.045, 0.05),
    arm: vec2(0.2, 0.016),
    neck: vec3(0.0, 0.03, 0.135),
    tail: vec3(0.0, 0.022, -0.13),
    spine: [0.0, 0.0],
    perch: -0.42,
    peck: vec2(0.6, 1.15),
    beat: vec2(0.72, 0.55),
    soar: vec2(0.14, 0.06),
    pace: vec2(0.55, 2.6),
    thighs: false,
};
const SONGBIRD: Bird = Bird {
    name: "songbird",
    leg: 0.07,
    hip: vec3(0.026, -0.045, -0.005),
    shoulder: vec3(0.042, 0.035, 0.03),
    arm: vec2(0.11, 0.01),
    neck: vec3(0.0, 0.03, 0.085),
    tail: vec3(0.0, 0.018, -0.09),
    perch: -0.5,
    peck: vec2(0.55, 1.05),
    beat: vec2(0.95, 0.6),
    pace: vec2(0.3, 3.0),
    ..CROW
};
const GULL: Bird = Bird {
    name: "gull",
    leg: 0.11,
    hip: vec3(0.034, -0.05, -0.005),
    shoulder: vec3(0.05, 0.045, 0.045),
    arm: vec2(0.25, 0.018),
    neck: vec3(0.0, 0.035, 0.14),
    tail: vec3(0.0, 0.02, -0.14),
    perch: -0.24,
    beat: vec2(0.58, 0.5),
    soar: vec2(0.3, -0.34),
    pace: vec2(0.7, 2.6),
    ..CROW
};
const EAGLE: Bird = Bird {
    name: "eagle",
    leg: 0.17,
    hip: vec3(0.06, -0.075, -0.02),
    shoulder: vec3(0.08, 0.07, 0.06),
    arm: vec2(0.33, 0.026),
    neck: vec3(0.0, 0.055, 0.185),
    tail: vec3(0.0, 0.03, -0.18),
    perch: -0.66,
    peck: vec2(0.35, 1.2),
    beat: vec2(0.62, 0.5),
    soar: vec2(0.1, 0.1),
    pace: vec2(0.9, 3.0),
    thighs: true,
    ..CROW
};
const HERON: Bird = Bird {
    name: "heron",
    leg: 0.4,
    hip: vec3(0.036, -0.055, -0.02),
    shoulder: vec3(0.055, 0.05, 0.06),
    arm: vec2(0.29, 0.026),
    neck: vec3(0.0, 0.03, 0.165),
    tail: vec3(0.0, 0.025, -0.165),
    spine: [0.19, 0.18],
    perch: -0.35,
    peck: Vec2::ZERO,
    beat: vec2(0.6, 0.5),
    soar: vec2(0.08, -0.06),
    pace: vec2(1.0, 2.3),
    thighs: true,
};

// ------------------------------------------------------- le menu peuple

/// Les ailes d'un insecte, de part et d'autre du corps.
fn wings(body: Transform, [right, left]: [&'static str; 2], root: Vec3, up: f32) -> [Part; 2] {
    [(-1.0, right), (1.0, left)].map(|(side, name)| {
        let set = Quat::from_rotation_z(side * up);
        (name, body * at(root * vec3(side, 1.0, 1.0)).with_rotation(set))
    })
}

fn butterfly(gait: Gait, f: f32) -> Vec<Part> {
    let fly = gait == Gait::Fly;
    let up = if fly { 0.4 + 0.95 * wave(f, 0.0) } else { 0.95 + 0.38 * wave(f, 0.0) };
    let lift = if fly { -0.035 * wave(f, 0.1) } else { 0.0 };
    let body = at(vec3(0.0, 0.03 + lift, 0.0)) * spun(Quat::from_rotation_x(if fly { -0.35 } else { -0.12 }));
    let mut all = vec![("body", body)];
    all.extend(wings(body, ["wingr", "wingl"], vec3(0.01, 0.012, 0.012), up));
    all
}

/// Les deux paires d'ailes battent l'une contre l'autre.
fn dragonfly(gait: Gait, f: f32) -> Vec<Part> {
    let k = if gait == Gait::Fly { 0.55 } else { 0.05 };
    let body = at(vec3(0.0, 0.05, 0.0)) * spun(Quat::from_rotation_x(if k > 0.1 { 0.06 } else { -0.04 }));
    let mut all = vec![("body", body)];
    all.extend(wings(body, ["wingr", "wingl"], vec3(0.012, 0.03, 0.012), 0.1 + k * wave(f, 0.0)));
    all.extend(wings(body, ["hindr", "hindl"], vec3(0.012, 0.026, -0.018), 0.04 + k * wave(f, 0.5)));
    all
}

/// Ce qu'elle franchit d'un bond.
const HOP: f32 = 0.6;

/// Assise, la gorge qui bat ; ou un bond : elle se détend, vole, reçoit devant et se ramasse. Tant qu'elle touche le sol,
/// elle recule à la vitesse où la règle l'avance : elle ne glisse pas.
fn frog(gait: Gait, f: f32) -> Vec<Part> {
    let hop = gait == Gait::Run;
    let (off, land) = (0.24, 0.8);
    let air = if hop { ((f - off) / (land - off)).clamp(0.0, 1.0) } else { 0.0 };
    let slide = if hop { HOP * (air - f) } else { 0.0 };
    let crouch = if hop { bump(if f > 0.5 { f - 1.0 } else { f }, -0.2, 0.24) } else { 0.0 };
    let high = 0.3 * (PI * air).sin();
    let pulse = if hop { 0.0 } else { 0.022 * wave(f * 2.0, 0.2) };
    // Elle se cabre pour partir, pique pour arriver.
    let (rear, dive) = (ease(f, 0.12, off) - ease(air, 0.3, 0.7), ease(air, 0.3, 0.8) - ease(f, land, 0.98));
    let tilt = -0.38 + 0.2 * crouch + if hop { 0.5 * dive - 0.15 * rear } else { 0.0 };
    let look = if hop { 0.0 } else { 0.22 * (ease(f, 0.2, 0.32) - ease(f, 0.7, 0.82)) };
    let body = at(vec3(0.0, 0.092 - 0.018 * crouch + high, slide)) * spun(turned(vec3(look, tilt, 0.0)));
    let mut all = vec![("body", body.with_scale(vec3(1.0 + pulse, 1.0 - pulse, 1.0))), ("eyes", body)];
    // Les pattes : posées, puis étirées derrière le corps, puis ramenées pour recevoir.
    let (kick, tuck) = (ease(air, 0.0, 0.18) - ease(air, 0.45, 0.85), if hop { (PI * air).sin() } else { 0.0 });
    for side in [-1.0, 1.0] {
        let ahead = |p: Vec3| p * vec3(side, 1.0, 1.0);
        let hind = vec3(0.125, 0.012, -0.045).lerp(vec3(0.055, -0.06, -0.3), kick);
        let hind = ahead(hind) + vec3(0.0, high, slide);
        let [thigh, shin] = leg(body * ahead(vec3(0.058, -0.014, -0.07)), hind, [0.11, 0.11], vec3(side * 0.7, 0.35, 0.6));
        let toes = Quat::from_rotation_y(side * 0.5) * Quat::from_rotation_x(1.25 * kick);
        all.extend([("thigh", thigh), ("shin", shin), ("foot", at(shin * vec3(0.0, -0.11, 0.0)).with_rotation(toes))]);
        let fore = ahead(vec3(0.085, 0.01 + 0.03 * tuck, 0.1 + 0.03 * tuck)) + vec3(0.0, high, slide);
        let [arm, wrist] = leg(body * ahead(vec3(0.064, -0.022, 0.055)), fore, [0.06, 0.06], vec3(side, 0.2, -0.6));
        let palm = Quat::from_rotation_y(side * 0.4) * Quat::from_rotation_x(0.5 * tuck);
        all.extend([("arm", arm), ("wrist", wrist), ("hand", at(wrist * vec3(0.0, -0.06, 0.0)).with_rotation(palm))]);
    }
    all
}

/// Le crabe va de côté : son avant regarde à la droite de sa route, pour qu'il suive +z comme les autres.
fn crab(gait: Gait, f: f32) -> Vec<Part> {
    let walk = gait == Gait::Walk;
    let whole = spun(Quat::from_rotation_y(-FRAC_PI_2));
    let bob = if walk { 0.006 * wave(f * 2.0, 0.1) } else { 0.004 * wave(f, 0.3) };
    let body =
        whole * at(vec3(0.0, 0.085 + bob, 0.0)) * spun(Quat::from_rotation_z(if walk { 0.05 * wave(f, 0.2) } else { 0.0 }));
    let peek = 0.25 * wave(f * 2.0, 0.0);
    let eyes =
        body * at(vec3(0.0, 0.048, 0.062)) * spun(Quat::from_rotation_z(0.4 * peek) * Quat::from_rotation_x(0.1 + 0.3 * peek));
    let mut all = vec![("body", body), ("eyes", eyes)];
    let step = Step { stride: CRAWL, duty: 0.6, lift: 0.035, ..PACE };
    for (side, claw, wag) in [(-1.0, "clawr", 0.0), (1.0, "clawl", 0.35)] {
        // Il salue des pinces.
        let hail = if walk { 0.2 + 0.12 * wave(f, wag) } else { 0.15 + 0.6 * bump((f + wag).fract(), 0.1, 0.7) };
        let set = Quat::from_rotation_y(side * 0.35) * Quat::from_rotation_x(-hail);
        all.push((claw, body * at(vec3(side * 0.1, 0.004, 0.058)).with_rotation(set)));
        for (k, z) in [0.055, 0.0, -0.055].into_iter().enumerate() {
            let beat = k as f32 / 3.0 + if side > 0.0 { 0.5 } else { 0.0 };
            let gone = if walk { step.tread(f - beat) } else { Vec4::ZERO };
            let foot = vec3(side * (0.225 - 0.02 * k as f32) + gone.z, gone.y, z * 1.9);
            let joint = body * vec3(side * 0.1, -0.012, z * 0.85);
            let [thigh, shin] = leg(joint, whole * foot, [0.085, 0.105], Vec3::Y);
            all.extend([("thigh", thigh), ("shin", shin)]);
        }
    }
    all
}
const CRAWL: f32 = 0.17;

/// Le crabe géant, que l'on monte : il va droit devant, trois pattes puis les trois autres, et pince ce qui lui résiste.
fn bigcrab(gait: Gait, f: f32) -> Vec<Part> {
    let step = match gait {
        Gait::Walk => Step { stride: SCUTTLE.x, duty: 0.6, lift: 0.1, ..PACE },
        _ => Step { stride: SCUTTLE.y, duty: 0.5, lift: 0.13, ..PACE },
    };
    let goes = matches!(gait, Gait::Walk | Gait::Run);
    // Il lève les pinces, puis les abat en se jetant en avant.
    let (rear, snap) = if gait == Gait::Strike {
        (ease(f, 0.0, 0.35) - ease(f, 0.4, 0.5), ease(f, 0.4, 0.5) - ease(f, 0.62, 1.0))
    } else {
        (0.0, 0.0)
    };
    let sink = if gait == Gait::Fall { ease(f, 0.0, 0.7) } else { 0.0 };
    let bob = if goes { 0.014 * wave(f * 2.0, 0.1) } else { 0.008 * wave(f, 0.3) };
    let place = vec3(0.0, 0.2465 + bob + 0.05 * rear - 0.115 * sink, 0.13 * snap - 0.06 * rear);
    let lean = vec3(0.0, 0.14 * snap - 0.16 * rear + 0.1 * sink, 0.03 * wave(f, 0.2) * f32::from(u8::from(goes)) + 0.2 * sink);
    let body = at(place) * spun(turned(lean));
    let peek = 0.25 * wave(f * 2.0, 0.0) * (1.0 - sink);
    let eyes = body * at(vec3(0.0, 0.139, 0.18)) * spun(turned(vec3(0.0, 0.1 + 0.2 * peek + 0.9 * sink, 0.3 * peek)));
    let mut all = vec![("body", body), ("eyes", eyes)];
    for (side, claw, wag) in [(-1.0, "clawr", 0.0), (1.0, "clawl", 0.35)] {
        let hail = match gait {
            Gait::Rest => 0.15 + 0.5 * bump((f + wag).fract(), 0.1, 0.7),
            _ => 0.2 + 0.1 * wave(f, wag) + 0.95 * rear - 0.1 * snap - 0.4 * sink,
        };
        let turn = side * (0.35 + 0.35 * rear - 0.55 * snap);
        let set = Quat::from_rotation_y(turn) * Quat::from_rotation_x(-hail);
        all.push((claw, body * at(vec3(side * 0.29, 0.012, 0.168)).with_rotation(set)));
        for (k, z) in [0.16, 0.0, -0.16].into_iter().enumerate() {
            let beat = (k % 2) as f32 / 2.0 + if side > 0.0 { 0.5 } else { 0.0 };
            let gone = if goes { step.tread(f - beat) } else { Vec4::ZERO };
            // Mort, il s'affale : ses pattes s'écartent.
            let foot = vec3(side * (0.6525 - 0.058 * k as f32 + 0.06 * sink), gone.y, z * 1.9 + gone.z);
            let [thigh, shin] = leg(body * vec3(side * 0.29, -0.035, z * 0.85), foot, [0.2465, 0.3045], Vec3::Y);
            all.extend([("thigh", thigh), ("shin", shin)]);
        }
    }
    all
}
/// Ce qu'il parcourt en un cycle, au pas et lancé.
const SCUTTLE: Vec2 = vec2(0.5, 0.8);

// ------------------------------------------------------- celles que l'on monte

/// Une bête que l'on monte : toujours une adulte, plus grande que nature quand il le faut.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub struct Steed(pub Biome);

impl Steed {
    fn bones(self) -> Option<&'static Bones> {
        Some(match self.0 {
            Biome::Meadow => &AUROCHS,
            Biome::Forest => &DEER_RIDDEN,
            Biome::Marsh => &MOOSE,
            Biome::Mountain => &IBEX_RIDDEN,
            Biome::Volcano => &LIZARD,
            Biome::Coast => return None,
        })
    }

    pub fn name(self) -> &'static str {
        self.bones().map_or("bigcrab", |b| b.name)
    }

    /// De combien on l'agrandit.
    pub fn size(self) -> f32 {
        match self.0 {
            Biome::Mountain => 1.35,
            Biome::Volcano => 2.6,
            _ => 1.0,
        }
    }

    /// Un mouvement : ses images, la durée d'un cycle en secondes, et ce que l'on parcourt pendant ce temps, en tuiles.
    /// Toutes savent frapper, même celles qui fuient d'ordinaire : le coup porte au milieu du geste.
    pub fn pace(self, gait: Gait) -> (usize, f32, f32) {
        let slow = self.bones().map_or(0.6, |b| (b.waist * self.size()).sqrt());
        let (walk, run) = self.bones().map_or((SCUTTLE.x, SCUTTLE.y), |b| (b.walk.stride, b.run.stride));
        match gait {
            Gait::Walk => (12, 1.3 * slow, walk * self.size()),
            Gait::Run => (12, 0.72 * slow, run * self.size()),
            Gait::Strike => (10, 0.75, 0.0),
            Gait::Fall => (12, 0.7 + 0.5 * slow, 0.0),
            Gait::Graze if self.bones().is_some() => (10, 2.0, 0.0),
            _ => (10, 2.4, 0.0),
        }
    }

    /// Ses pièces à une image de son mouvement, à leur taille, les pieds à y = 0. La première porte la selle.
    pub fn parts(self, library: &Library, gait: Gait, frame: usize) -> Vec<Part> {
        let count = self.pace(gait).0;
        let last = if gait == Gait::Fall { count - 1 } else { count };
        let f = frame.min(count - 1) as f32 / last as f32;
        let mut all = self.bones().map_or_else(|| bigcrab(gait, f), |b| b.parts(0, &b.pose(0, gait, f)));
        let grown = Transform::from_scale(Vec3::splat(self.size()));
        all.iter_mut().for_each(|(_, t)| *t = grown * *t);
        if gait == Gait::Fall {
            let crest = if self.0 == Biome::Volcano { 0.09 * f * self.size() } else { 0.0 };
            let up = settle(&all, |piece| library.model(&format!("beast:{}:{piece}0", self.name())), crest);
            all.iter_mut().for_each(|(_, t)| *t = up * *t);
        }
        all
    }
}

// ------------------------------------------------------- toutes

/// Pose au sol ce qui rampe ou s'écroule : ce qui touche terre en premier y repose. Une corne ou une oreille peut s'y
/// enfoncer, et de `crest` ce que son dos écrase.
fn settle<'a>(parts: &[Part], part: impl Fn(&str) -> &'a Model, crest: f32) -> Transform {
    let firm = parts.iter().filter(|(piece, _)| !matches!(*piece, "ear" | "horns" | "antlers"));
    let low = firm.flat_map(|(piece, t)| part(piece).points().map(|p| t.transform_point(p).y).collect::<Vec<_>>());
    at(vec3(0.0, -low.fold(f32::MAX, f32::min) - crest, 0.0))
}

/// Un mouvement : ses images, la durée d'un cycle en secondes, et ce que l'on parcourt pendant ce temps, en tuiles.
type Pace = (usize, f32, f32);

impl Beast {
    pub const ALL: [Self; 19] = [
        Self::Hare,
        Self::Aurochs,
        Self::Deer,
        Self::Boar,
        Self::Moose,
        Self::Ibex,
        Self::Lizard,
        Self::Seal,
        Self::Goat,
        Self::Songbird,
        Self::Crow,
        Self::Gull,
        Self::Eagle,
        Self::Heron,
        Self::Butterfly,
        Self::Dragonfly,
        Self::Frog,
        Self::Crab,
        Self::Dolphin,
    ];
    pub const LOOKS: usize = 3;

    fn bones(self) -> Option<&'static Bones> {
        Some(match self {
            Self::Hare => &HARE,
            Self::Aurochs => &AUROCHS,
            Self::Deer => &DEER,
            Self::Boar => &BOAR,
            Self::Moose => &MOOSE,
            Self::Ibex => &IBEX,
            Self::Lizard => &LIZARD,
            Self::Goat => &GOAT,
            _ => return None,
        })
    }

    fn bird(self) -> Option<&'static Bird> {
        Some(match self {
            Self::Songbird => &SONGBIRD,
            Self::Crow => &CROW,
            Self::Gull => &GULL,
            Self::Eagle => &EAGLE,
            Self::Heron => &HERON,
            _ => return None,
        })
    }

    fn name(self) -> &'static str {
        match self {
            Self::Seal => "seal",
            Self::Butterfly => "butterfly",
            Self::Dragonfly => "dragonfly",
            Self::Frog => "frog",
            Self::Crab => "crab",
            Self::Dolphin => "dolphin",
            _ => self.bones().map(|b| b.name).or(self.bird().map(|b| b.name)).unwrap_or_default(),
        }
    }

    /// `None` quand la bête ne connaît pas ce mouvement.
    fn pace(self, gait: Gait) -> Option<Pace> {
        if let Some(b) = self.bones() {
            // Plus une bête est haute, plus son pas est lent.
            let slow = b.waist.sqrt();
            return Some(match gait {
                Gait::Rest => (10, 2.4, 0.0),
                Gait::Graze => (10, 2.0, 0.0),
                Gait::Walk => (12, 1.3 * slow, b.walk.stride),
                Gait::Run if self != Self::Goat => (12, 0.72 * slow, b.run.stride),
                Gait::Fall if self != Self::Goat => (12, 0.7 + 0.5 * slow, 0.0),
                Gait::Strike if matches!(self, Self::Aurochs | Self::Boar) => (10, 0.75, 0.0),
                _ => return None,
            });
        }
        if let Some(b) = self.bird() {
            return Some(match gait {
                Gait::Rest => (10, 2.6, 0.0),
                Gait::Graze => (10, if self == Self::Heron { 2.6 } else { 1.8 }, 0.0),
                Gait::Fly => (10, b.pace.x, b.pace.x * b.pace.y),
                Gait::Glide if self != Self::Songbird => (8, 2.4, 2.4 * b.pace.y),
                _ => return None,
            });
        }
        Some(match (self, gait) {
            (Self::Seal, Gait::Rest) => (10, 2.6, 0.0),
            (Self::Seal, Gait::Graze) => (10, 3.0, 0.0),
            (Self::Seal, Gait::Walk) => (12, 1.0, 0.36),
            (Self::Seal, Gait::Run) => (12, 0.62, 0.55),
            (Self::Seal, Gait::Fall) => (12, 1.1, 0.0),
            (Self::Butterfly, Gait::Rest) => (8, 1.8, 0.0),
            (Self::Butterfly, Gait::Fly) => (8, 0.36, 0.32),
            (Self::Dragonfly, Gait::Rest) => (8, 1.2, 0.0),
            (Self::Dragonfly, Gait::Fly) => (6, 0.12, 0.3),
            (Self::Frog, Gait::Rest) => (8, 1.6, 0.0),
            (Self::Frog, Gait::Run) => (12, 0.75, HOP),
            (Self::Crab, Gait::Rest) => (8, 1.8, 0.0),
            (Self::Crab, Gait::Walk) => (10, 0.4, CRAWL),
            (Self::Dolphin, Gait::Run) => (12, 1.3, LEAP.x),
            _ => return None,
        })
    }

    /// Le nombre d'images d'un mouvement ; 0 quand la bête ne le connaît pas.
    pub fn frames(self, gait: Gait) -> usize {
        self.pace(gait).map_or(0, |p| p.0)
    }

    /// La durée d'un cycle, en secondes. `Fall` se joue une fois et reste sur sa dernière image.
    pub fn lasts(self, gait: Gait) -> f32 {
        self.pace(gait).map_or(0.0, |p| p.1)
    }

    /// Les tuiles parcourues en un cycle, la même pour les trois allures : le petit trotte deux fois plus vite.
    pub fn stride(self, gait: Gait) -> f32 {
        self.pace(gait).map_or(0.0, |p| p.2)
    }

    /// Le rayon au sol de l'adulte, et la hauteur de chaque allure au repos, oreilles et bois compris ; pour le dauphin,
    /// ce qui sort de l'eau au plus haut de son saut.
    fn build(self) -> (f32, [f32; 3]) {
        match self {
            Self::Hare => (0.16, [0.54, 0.52, 0.33]),
            Self::Aurochs => (0.48, [1.33, 1.14, 0.64]),
            Self::Deer => (0.34, [1.4, 0.91, 0.63]),
            Self::Boar => (0.3, [0.64, 0.54, 0.34]),
            Self::Moose => (0.46, [1.72, 1.23, 0.78]),
            Self::Ibex => (0.27, [1.09, 0.78, 0.47]),
            Self::Lizard => (0.36, [0.3, 0.23, 0.12]),
            Self::Seal => (0.4, [0.62, 0.53, 0.34]),
            Self::Goat => (0.22, [0.73, 0.64, 0.35]),
            Self::Songbird => (0.09, [0.28; 3]),
            Self::Crow => (0.13, [0.36; 3]),
            Self::Gull => (0.13, [0.34; 3]),
            Self::Eagle => (0.18, [0.54; 3]),
            Self::Heron => (0.16, [0.95; 3]),
            Self::Butterfly => (0.1, [0.22; 3]),
            Self::Dragonfly => (0.12, [0.1; 3]),
            Self::Frog => (0.12, [0.2; 3]),
            Self::Crab => (0.17, [0.23; 3]),
            Self::Dolphin => (0.42, [0.9, 0.87, 0.83]),
        }
    }

    pub fn girth(self, look: usize) -> f32 {
        let look = look % Self::LOOKS;
        let size = match self {
            Self::Seal => SEAL[look].x,
            Self::Dolphin => DOLPHIN[look],
            _ => self.bones().map_or(1.0, |b| b.looks[look].x),
        };
        self.build().0 * size
    }

    pub fn tall(self, look: usize) -> f32 {
        self.build().1[look % Self::LOOKS]
    }

    fn parts(self, look: usize, gait: Gait, f: f32) -> Vec<Part> {
        if let Some(b) = self.bones() {
            return b.parts(look, &b.pose(look, gait, f));
        }
        if let Some(b) = self.bird() {
            return b.parts(gait, f);
        }
        match self {
            Self::Seal if look == 2 && matches!(gait, Gait::Walk | Gait::Run) => seal(look, gait, (f * 2.0).fract()),
            Self::Seal => seal(look, gait, f),
            Self::Butterfly => butterfly(gait, f),
            Self::Dragonfly => dragonfly(gait, f),
            Self::Frog => frog(gait, f),
            Self::Crab => crab(gait, f),
            _ => dolphin(look, f),
        }
    }
}

/// Une bête à une image de son mouvement, l'avant vers +z, les pieds à y = 0. En vol, elle garde la hauteur qu'elle a
/// posée ; pour le dauphin, y = 0 est l'eau. `light` : les pièces allégées, pour la voir de loin.
pub fn beast(library: &Library, who: Beast, look: usize, gait: Gait, frame: usize, light: bool) -> Model {
    let look = look % Beast::LOOKS;
    let count = who.frames(gait).max(1);
    // La chute se joue une fois et s'arrête sur sa dernière image ; le reste tourne en rond.
    let f =
        if gait == Gait::Fall { frame.min(count - 1) as f32 / (count - 1) as f32 } else { (frame % count) as f32 / count as f32 };
    let parts = who.parts(look, gait, f);
    let part = |piece: &str| library.model(&format!("beast:{}:{piece}{look}{}", who.name(), if light { "~" } else { "" }));
    let up = if gait == Gait::Fall || who == Beast::Seal {
        // Le lézard, sur le dos, écrase sa crête.
        settle(&parts, part, if who == Beast::Lizard { 0.09 * f * LIZARD.looks[look].x } else { 0.0 })
    } else {
        Transform::IDENTITY
    };
    let mut all = Model::default();
    parts.iter().for_each(|(piece, t)| all.add(part(piece), up * *t, None));
    all
}

/// Où sont le cou et la tête d'une bête à cette image : de quoi l'atteler.
pub fn bridle(who: Beast, look: usize, gait: Gait, frame: usize) -> [Transform; 2] {
    let parts = who.parts(look, gait, frame as f32 / who.frames(gait).max(1) as f32);
    ["neck", "head"].map(|name| parts.iter().find(|(piece, _)| *piece == name).map_or(Transform::IDENTITY, |(_, at)| *at))
}

#[cfg(test)]
mod tests {
    use super::*;

    const GAITS: [Gait; 8] = [Gait::Rest, Gait::Graze, Gait::Walk, Gait::Run, Gait::Strike, Gait::Fall, Gait::Fly, Gait::Glide];

    /// Tout ce que la faune sait faire : la bête, son allure, son mouvement.
    fn all() -> impl Iterator<Item = (Beast, usize, Gait)> {
        let known = Beast::ALL.into_iter().flat_map(|who| GAITS.into_iter().map(move |g| (who, g)));
        known.filter(|(who, gait)| who.frames(*gait) > 0).flat_map(|(who, gait)| (0..Beast::LOOKS).map(move |l| (who, l, gait)))
    }

    /// Le plus bas et le plus haut, le long de `axis`.
    fn reach(m: &Model, axis: Vec3) -> (f32, f32) {
        m.points().fold((f32::MAX, f32::MIN), |(low, top), p| (low.min(p.dot(axis)), top.max(p.dot(axis))))
    }

    /// Tous les écarts d'un coup, plutôt que le premier.
    fn none(wrong: Vec<String>) {
        assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
    }

    #[test]
    fn beasts_know_their_gaits() {
        for who in Beast::ALL {
            for gait in GAITS {
                let (n, lasts, stride) = (who.frames(gait), who.lasts(gait), who.stride(gait));
                let goes = matches!(gait, Gait::Walk | Gait::Run | Gait::Fly | Gait::Glide);
                assert_eq!((n > 0, n > 0 && goes), (lasts > 0.0, stride > 0.0), "{who:?} {gait:?}");
            }
        }
        let strikes = Beast::ALL.into_iter().filter(|b| b.frames(Gait::Strike) > 0);
        assert_eq!(strikes.collect::<Vec<_>>(), [Beast::Aurochs, Beast::Boar]);
        assert_eq!(Beast::Goat.frames(Gait::Run) + Beast::Goat.frames(Gait::Fall), 0);
    }

    /// Des troupeaux entiers à l'écran : chaque bête reste légère, et bien davantage de loin.
    #[test]
    fn no_beast_is_too_heavy() {
        let library = Library::default();
        let weigh = |m: Model| m.mesh().indices().map_or(0, |i| i.len() / 3);
        let mut wrong = vec![];
        for (who, look, gait) in all() {
            let most = match who {
                Beast::Aurochs | Beast::Deer | Beast::Boar | Beast::Moose | Beast::Ibex | Beast::Goat => 3500,
                Beast::Lizard => 2850,
                Beast::Seal | Beast::Dolphin => 2100,
                Beast::Hare | Beast::Heron => 1800,
                _ => 1650,
            };
            let [near, far] = [false, true].map(|light| weigh(beast(&library, who, look, gait, 1, light)));
            if near > most || far * 2 > near {
                wrong.push(format!("{who:?} {look} {gait:?} : {near} triangles, {far} de loin"));
            }
        }
        none(wrong);
    }

    /// Celles que l'on monte : leurs pattes posées ne glissent pas, et elles ne s'enfoncent jamais.
    #[test]
    fn steeds_go_as_well_as_wild_beasts() {
        let (library, mut wrong) = (Library::default(), vec![]);
        for steed in Biome::ALL.map(Steed) {
            for gait in [Gait::Rest, Gait::Walk, Gait::Run, Gait::Strike, Gait::Fall] {
                for frame in 0..steed.pace(gait).0 {
                    let mut all = Model::default();
                    for (piece, t) in steed.parts(&library, gait, frame) {
                        all.add(library.model(&format!("beast:{}:{piece}0", steed.name())), t, None);
                    }
                    let low = reach(&all, Vec3::Y).0;
                    let (sunk, over) = match gait {
                        Gait::Fall => (0.24, 0.02),
                        Gait::Run => (0.05, 0.3),
                        _ => (0.05, 0.05),
                    };
                    if !(-sunk..over).contains(&low) {
                        wrong.push(format!("{steed:?} {gait:?} {frame} : {low:.3}"));
                    }
                }
            }
        }
        none(wrong);
    }

    /// Ni enfoncé ni flottant : à chaque image, quelque chose touche terre, sauf en vol et en plein bond.
    #[test]
    fn they_stand_on_the_ground() {
        let library = Library::default();
        let mut wrong = vec![];
        for (who, look, gait) in all().filter(|(who, _, g)| *who != Beast::Dolphin && !matches!(g, Gait::Fly | Gait::Glide)) {
            let sunk = match (who, gait) {
                // Une corne, une oreille ou une crête s'enfonce sous la carcasse ; le héron pique dans l'eau.
                (_, Gait::Fall) => 0.1,
                (Beast::Heron, Gait::Graze) => 0.06,
                _ => 0.012,
            };
            let lows: Vec<f32> =
                (0..who.frames(gait)).map(|k| reach(&beast(&library, who, look, gait, k, false), Vec3::Y).0).collect();
            let over = if gait == Gait::Run { 0.25 } else { 0.012 };
            if lows.iter().any(|y| !(-sunk..over).contains(y)) || lows.iter().filter(|y| **y < 0.012).count() < 4 {
                wrong.push(format!("{who:?} {look} {gait:?} : {lows:.3?}"));
            }
        }
        none(wrong);
    }

    /// Qui broute a le museau dans l'herbe.
    #[test]
    fn they_graze_what_grows() {
        let (library, mut wrong) = (Library::default(), vec![]);
        for (who, look, _) in all().filter(|(who, _, g)| *g == Gait::Graze && who.bones().is_some()) {
            let parts = who.parts(look, Gait::Graze, 0.2);
            let (_, head) = parts.iter().find(|(p, _)| *p == "head").expect("une tête");
            let skull = library.model(&format!("beast:{}:head{look}", who.name()));
            let low = skull.points().map(|p| head.transform_point(p).y).fold(f32::MAX, f32::min);
            if !(-0.02..0.14).contains(&low) {
                wrong.push(format!("{who:?} {look} : {low:.3}"));
            }
        }
        none(wrong);
    }

    /// Une patte posée recule exactement à la vitesse du corps : quand il avance, elle ne glisse pas.
    #[test]
    fn planted_feet_do_not_slip() {
        let mut wrong = vec![];
        for (who, look, gait) in all().filter(|(_, _, g)| matches!(g, Gait::Walk | Gait::Run)) {
            let Some(bones) = who.bones() else { continue };
            let step = if gait == Gait::Walk { bones.walk } else { bones.run };
            let feet = |f: f32| -> Vec<Vec3> {
                let parts = who.parts(look, gait, f.rem_euclid(1.0));
                parts.iter().filter(|(p, _)| p.ends_with("foot")).map(|(_, t)| t.translation).collect()
            };
            let quick = Bones::brisk(look);
            for (k, beat) in step.beats.into_iter().enumerate() {
                let at = |t: f32| feet((beat + step.duty * t) / quick)[k];
                let gone = at(0.75) - at(0.25) + Vec3::Z * step.duty * 0.5 / quick * who.stride(gait);
                if gone.length() > 0.02 * who.stride(gait) {
                    wrong.push(format!("{who:?} {look} {gait:?} patte {k} : {gone:.3}"));
                }
            }
        }
        none(wrong);
    }

    /// La dernière image rejoint la première : pas d'à-coup quand le mouvement recommence.
    #[test]
    fn cycles_close() {
        let mut wrong = vec![];
        for (who, look, gait) in all().filter(|(_, _, g)| *g != Gait::Fall) {
            let (first, last) = (who.parts(look, gait, 0.0), who.parts(look, gait, 0.9999));
            assert_eq!(first.len(), last.len(), "{who:?} {look} {gait:?}");
            for ((name, a), (_, b)) in first.iter().zip(&last) {
                if a.translation.distance(b.translation) > 0.01 || a.rotation.angle_between(b.rotation) > 0.05 {
                    wrong.push(format!("{who:?} {look} {gait:?} {name}"));
                }
            }
        }
        none(wrong);
    }

    #[test]
    fn sizes_tell_the_truth() {
        let library = Library::default();
        let mut wrong = vec![];
        for (who, look) in Beast::ALL.into_iter().flat_map(|who| (0..Beast::LOOKS).map(move |look| (who, look))) {
            let leaps = who == Beast::Dolphin;
            let (gait, frame) = if leaps { (Gait::Run, 6) } else { (Gait::Rest, 0) };
            let model = beast(&library, who, look, gait, frame, false);
            let (low, top) = reach(&model, Vec3::Y);
            let (back, front) = reach(&model, Vec3::Z);
            let (tall, girth) = (if leaps { top } else { top - low }, who.girth(look) / (front - back));
            if (who.tall(look) - tall).abs() > 0.02 || !(0.2..0.5).contains(&girth) {
                wrong.push(format!("{who:?} {look} : {tall:.2} de haut, {girth:.2} de rayon par longueur"));
            }
        }
        none(wrong);
    }
}
