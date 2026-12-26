//! Les navires et leurs pontons : une pirogue à balancier, une nef à rames, une caravelle, un vapeur à aubes, un cargo côtier
//! et un voilier à foils. Comme les convois, ils sont faits de pièces articulées (voir `tools/models/ships.ts`), rangées dans
//! `sea.bin` ; ici, on dit comment chacune bouge, et ce que la mer en garde : sillage, vague d'étrave, remous.
//!
//! Pour s'en servir :
//! - `spawn(commands, (library, meshes, paints), rigs, (voyage, light), team, at)` monte un navire (`Voyage::new(age, seed)`)
//!   ou un ponton (`Voyage::quay(age, seed)`) et rend son entité, qui porte `Ship`. Les époques vont de 0 à 5.
//! - À chaque image, avant l'étape `Sailing`, on place l'entité (x, z et le cap ; la hauteur d'un navire est à lui : il suit la
//!   marée) et on dit ce qu'elle fait : `ship.voyage.go(dt, gone, gap, busy, laden)`, soit le chemin fait en rayons d'hexagone,
//!   ce qu'il reste à tourner, si l'on travaille à quai, et si la cale doit être pleine. Le ponton reçoit le même appel :
//!   `busy` fait marcher sa grue, `laden` dit qu'elle charge au lieu de décharger. La cale se vide ou se remplit caisse après
//!   caisse, en `LADING` secondes. `dt` vient de `Time` : la pause arrête tout.
//! - `ship.voyage.founder()` le fait couler. Il ne faut plus y toucher : il s'incline, s'enfonce et disparaît tout seul.
//! - Pour le retirer sans naufrage, `commands.entity(e).despawn()` ; son sillage s'efface de lui-même.
//! - `berth(age)` : où est le milieu d'un navire amarré, dans le repère de son ponton (x, z, en rayons ; même cap). Le ponton part
//!   du trait de côte, à son origine, et va vers +z ; le navire est à sa droite, la proue au large.
//! - `whole(library, age)` et `quay(library, age)` : d'un bloc, pour une photo. `high(age)` : la hauteur du navire, en rayons.

use std::collections::{HashMap, VecDeque};
use std::f32::consts::{PI, TAU};

use bevy::asset::RenderAssetUsages;
use bevy::camera::visibility::NoFrustumCulling;
use bevy::light::{NotShadowCaster, NotShadowReceiver};
use bevy::math::Affine3A;
use bevy::mesh::{Indices, PrimitiveTopology};
use bevy::prelude::*;

use crate::convoy::{self, CLOUDY, Joint, glance, meshed, passed, wave};
use crate::eye::{Eye, Posed};
use crate::folk::SKINS;
use crate::game::Session;
use crate::hand::Hand;
use crate::look::library::{Library, Model, SIZE, piece};
use crate::look::{Paint, Paints, Sky};
use crate::palette::TEAMS;
use crate::puff::{Fluff, Puffs};
use crate::relief::{dice, smooth};
use crate::units::DETAIL;

/// La vitesse à partir de laquelle un navire est tout à fait lancé, en rayons d'hexagone par seconde.
pub const CRUISE: f32 = 1.2;
/// Ce qu'il faut pour vider ou remplir la cale, en secondes.
pub const LADING: f32 = 5.0;
/// Combien de temps il met à couler.
const SUNK: f32 = 6.5;
/// Un tour de grue : descendre au navire, hisser, tourner, poser, revenir.
const HOIST: f32 = 3.6;
/// De combien le dernier navire se lève sur ses foils, en unités du modèle.
const FLY: f32 = 0.2;

/// Une rame : la part du coup où la pale est dans l'eau, son débattement de part et d'autre, et sa longueur hors du bord.
const STAND: f32 = 0.46;
const SWEEP: f32 = 0.6;
const BLADE: f32 = 0.4;
/// Une pagaie : de combien elle va devant et derrière celui qui la tient.
const REACH: f32 = 0.18;

/// Ce qui dépend du navire : ses mesures en unités du modèle, et comment la mer le porte.
struct Form {
    /// Sa demi-longueur et sa demi-largeur à la flottaison, de combien son milieu est devant son origine, et ce que sa poupe
    /// perd de largeur.
    half: f32,
    beam: f32,
    mid: f32,
    stern: f32,
    /// La houle : une pirogue danse, un cargo à peine.
    swell: f32,
    /// De combien il penche dans un virage : vers l'extérieur, sauf sur des foils.
    heel: f32,
    /// Ce qu'il soulève d'eau.
    wash: f32,
    high: f32,
    berth: Vec2,
}

const fn form(
    (half, beam, mid, stern): (f32, f32, f32, f32),
    (swell, heel, wash): (f32, f32, f32),
    high: f32,
    berth: (f32, f32),
) -> Form {
    Form { half, beam, mid, stern, swell, heel, wash, high, berth: Vec2::new(berth.0, berth.1) }
}

const FORMS: [Form; 6] = [
    form((0.52, 0.09, 0.0, 0.97), (1.3, 0.05, 0.6), 0.85, (-0.48, 0.85)),
    form((0.66, 0.185, 0.02, 0.8), (1.15, 0.07, 0.8), 1.2, (-0.56, 1.1)),
    form((0.84, 0.25, -0.08, 0.35), (1.0, 0.12, 0.9), 1.5, (-0.6, 1.25)),
    form((0.97, 0.2, -0.02, 0.45), (0.6, 0.05, 1.0), 1.2, (-0.76, 1.3)),
    form((1.12, 0.23, -0.04, 0.45), (0.45, 0.05, 1.0), 0.95, (-0.58, 1.4)),
    form((1.0, 0.13, 0.04, 0.4), (0.7, -0.2, 0.7), 1.25, (-0.68, 1.3)),
];

/// Où se tient un navire amarré, dans le repère de son ponton, en rayons d'hexagone.
pub fn berth(age: usize) -> Vec2 {
    FORMS[age.min(5)].berth * SIZE
}

/// Sa hauteur au-dessus de l'eau, en rayons d'hexagone : une jauge de vie passe au-dessus.
#[allow(dead_code)] // Pour qui dessine cette jauge.
pub fn high(age: usize) -> f32 {
    FORMS[age.min(5)].high * SIZE
}

/// Le geste d'une pièce.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Way {
    /// La coque, et tout ce qu'elle porte.
    Hull,
    /// Le ponton, qui ne bouge pas.
    Quay,
    /// La vergue tourne autour du mât ; la voile se creuse et se cargue.
    Yard,
    Brail,
    Cloth,
    Square,
    Wing,
    /// Un segment de flamme ou de pavillon.
    Flag,
    Swing,
    Rudder,
    Load,
    /// Les gens : le buste, la tête, et ce bras ou cette corde qui va jusqu'à ce qu'il tient, là où est `Hold`.
    Crew,
    Rower,
    Paddler,
    Head,
    Reach,
    Hold,
    /// Une corde s'étire dans sa longueur seulement : la première pièce la vise, la seconde la remet droite.
    Sheet,
    Laid,
    Oar,
    Paddle,
    /// Les machines.
    Wheel,
    Crank,
    Rod,
    Beam,
    Piston,
    Stack,
    Screw,
    Radar,
    Blink,
    Foil,
    Jet,
    /// Les grues.
    Jib,
    Cord,
    Hook,
    Parcel,
    Tread,
}

const WAYS: [(&str, Way); 37] = {
    use Way::*;
    [
        ("hull", Hull),
        ("quay", Quay),
        ("yard", Yard),
        ("brail", Brail),
        ("cloth", Cloth),
        ("square", Square),
        ("wing", Wing),
        ("flag", Flag),
        ("swing", Swing),
        ("rudder", Rudder),
        ("load", Load),
        ("crew", Crew),
        ("rower", Rower),
        ("paddler", Paddler),
        ("head", Head),
        ("reach", Reach),
        ("hold", Hold),
        ("sheet", Sheet),
        ("laid", Laid),
        ("oar", Oar),
        ("paddle", Paddle),
        ("wheel", Wheel),
        ("crank", Crank),
        ("rod", Rod),
        ("beam", Beam),
        ("piston", Piston),
        ("stack", Stack),
        ("screw", Screw),
        ("radar", Radar),
        ("blink", Blink),
        ("foil", Foil),
        ("jet", Jet),
        ("jib", Jib),
        ("cord", Cord),
        ("hook", Hook),
        ("parcel", Parcel),
        ("tread", Tread),
    ]
};

type Rig = convoy::Rig<Way>;

fn joints(library: &Library, (quay, age): (bool, usize), light: bool) -> Vec<(String, Joint<Way>)> {
    convoy::parts(library, &format!("{}{}", if quay { "quay" } else { "ship" }, age.min(5) + 1), light, &WAYS)
}

fn block(library: &Library, of: (bool, usize)) -> Model {
    let mut model = Model::default();
    for (name, joint) in joints(library, of, false) {
        model.add(&library.copy(&name), Transform::from_translation(joint.at), None);
    }
    model
}

/// Un navire d'un bloc, voiles dehors : pour sa photo.
pub fn whole(library: &Library, age: usize) -> Model {
    block(library, (false, age))
}

/// Un ponton d'un bloc.
pub fn quay(library: &Library, age: usize) -> Model {
    block(library, (true, age))
}

/// Ce que fait un navire, ou un ponton, en ce moment. Le geste de chaque pièce s'en déduit.
#[derive(Clone, Copy, Default, Debug)]
pub struct Voyage {
    quay: bool,
    age: usize,
    time: f32,
    /// Le chemin parcouru, en rayons d'hexagone.
    sailed: f32,
    /// 0 arrêté, 1 lancé ; et la même chose en retard, pour savoir s'il part ou s'il s'arrête.
    pace: f32,
    slow: f32,
    /// 1 quand il ne bouge plus depuis un moment.
    still: f32,
    /// Ce qu'il lui reste à tourner : vers sa gauche si c'est positif.
    bend: f32,
    /// 1 quand on travaille à quai, et depuis combien de temps en tout.
    work: f32,
    labor: f32,
    /// Ce qu'il y a dans la cale, de 0 à 1, et si elle doit être pleine.
    load: f32,
    laden: bool,
    /// La grue charge (1) ou décharge (0) ; de l'un à l'autre, la caisse au bout du crochet fond ou grossit, sans surgir.
    lade: f32,
    /// Les voiles, de carguées à établies ; les foils, de l'eau au vol.
    set: f32,
    fly: f32,
    /// L'arbre des machines, en radians.
    crank: f32,
    /// Les battements de la toile : plus serrés quand le vent forcit, sans jamais sauter.
    beat: f32,
    /// Depuis combien de temps il coule.
    wreck: f32,
    /// De quel côté il se couche.
    side: f32,
}

impl Voyage {
    /// Un navire à l'arrêt, la cale pleine.
    pub fn new(age: usize, seed: u32) -> Self {
        // Deux navires côte à côte ne dansent jamais ensemble.
        let side = if dice(seed + 2) < 0.5 { -1.0 } else { 1.0 };
        Self {
            age: age.min(5),
            time: dice(seed) * 60.0,
            beat: dice(seed) * 9.0,
            crank: dice(seed + 1) * TAU,
            load: 1.0,
            laden: true,
            lade: 1.0,
            still: 1.0,
            side,
            ..default()
        }
    }

    pub fn quay(age: usize, seed: u32) -> Self {
        Self { quay: true, ..Self::new(age, seed) }.with_load(false)
    }

    /// La cale est tout de suite dans cet état : un navire qui paraît déjà chargé, ou vide.
    pub fn with_load(mut self, laden: bool) -> Self {
        (self.laden, self.load, self.lade) = (laden, f32::from(u8::from(laden)), f32::from(u8::from(laden)));
        self
    }

    pub fn is_quay(&self) -> bool {
        self.quay
    }

    /// Un instant passe : tant de chemin fait, tant qu'il reste à tourner, à l'ouvrage ou non, et ce que doit être la cale.
    pub fn go(&mut self, dt: f32, gone: f32, gap: f32, busy: bool, laden: bool) {
        if dt <= 0.0 || self.wreck > 0.0 {
            return;
        }
        let to = |rate: f32| 1.0 - (-rate * dt).exp();
        let aim = (gone / dt / CRUISE).min(1.0);
        self.time += dt;
        self.sailed += gone;
        self.pace += (aim - self.pace) * to(3.2);
        self.slow += (aim - self.slow) * to(1.2);
        self.still += (f32::from(u8::from(aim < 0.04)) - self.still) * to(2.2);
        self.bend += (gap.clamp(-0.9, 0.9) - self.bend) * to(2.6);
        self.work += (f32::from(u8::from(busy)) - self.work) * to(3.0);
        self.labor += dt * self.work;
        self.laden = laden;
        // Reparti trop tôt, on finit de ranger en chemin.
        let aim = f32::from(u8::from(laden));
        self.lade += (aim - self.lade) * to(5.0);
        let step = dt / LADING * if busy { 1.0 } else { 2.0 };
        self.load += (aim - self.load).clamp(-step, step);
        self.set += (1.0 - self.still - self.set) * to(1.6);
        self.fly += (smooth(0.45, 0.95, self.pace) - self.fly) * to(1.5);
        self.crank += dt * (2.0 + 14.0 * self.pace);
        self.beat += dt * (1.0 + 0.6 * self.pace);
    }

    /// Il coule.
    pub fn founder(&mut self) {
        self.wreck = self.wreck.max(0.001);
    }

    /// Coule-t-il ?
    pub fn lost(&self) -> bool {
        self.wreck > 0.0
    }

    /// Il s'enfonce : ses voiles tombent, son erre s'en va.
    fn sink(&mut self, dt: f32) {
        let to = |rate: f32| 1.0 - (-rate * dt).exp();
        self.wreck += dt;
        self.time += dt;
        self.pace -= self.pace * to(1.6);
        self.slow -= self.slow * to(1.6);
        self.bend -= self.bend * to(1.0);
        self.work -= self.work * to(4.0);
        self.set -= self.set * to(0.5);
        self.fly -= self.fly * to(3.0);
        self.sailed += self.pace * CRUISE * dt;
        self.crank += dt * 6.0 / (1.0 + 2.0 * self.wreck);
        self.beat += dt;
    }

    fn form(&self) -> &'static Form {
        &FORMS[self.age]
    }

    /// Part si c'est positif, s'arrête sinon.
    fn push(&self) -> f32 {
        self.pace - self.slow
    }

    /// Les coups de rame, ou de pagaie, depuis le départ. Une pale posée dans l'eau y reste : c'est le navire qui avance.
    fn stroke(&self) -> f32 {
        let throw = if self.age == 0 { REACH } else { SWEEP * BLADE };
        self.sailed / (2.0 * throw * SIZE / STAND)
    }

    /// La houle, l'erre et les virages : de combien il monte, pique, roule. Un ponton ne sent rien.
    fn sway(&self) -> (f32, Vec3) {
        let (t, form) = (self.time, self.form());
        let calm = form.swell * (1.0 - 0.45 * self.fly);
        let heave =
            calm * (0.011 * wave(t * 0.21) + 0.007 * wave(t * 0.34 + 0.4)) + 0.006 * calm * self.pace * wave(self.sailed * 0.42);
        let pitch = calm * (0.017 * wave(t * 0.19 + 0.2) + 0.022 * self.pace * wave(self.sailed * 0.42 + 0.27));
        // Un balancier sert à cela : la pirogue ne roule presque pas, et son flotteur reste sur l'eau.
        let steady = if self.age == 0 { 0.4 } else { 1.0 };
        let roll = calm * steady * (0.026 * wave(t * 0.16 + 0.6) + 0.014 * wave(t * 0.27));
        // Il se cabre en partant, retombe en s'arrêtant ; sous voiles, le vent le couche un peu.
        let trim = -0.02 * self.pace - 0.07 * self.push();
        let wind = if self.age == 2 { 0.065 * self.set * self.pace } else { 0.0 };
        (
            heave + FLY * self.fly * f32::from(u8::from(self.age == 5)),
            vec3(pitch + trim, 0.0, roll + self.bend * form.heel + wind),
        )
    }

    /// La grue : de 0, au-dessus du navire, à 1, au-dessus du ponton ; de combien le crochet est descendu ; et s'il porte.
    fn crane(&self) -> (f32, f32, f32) {
        let u = (self.labor / HOIST).fract();
        let over = smooth(0.32, 0.54, u) - smooth(0.82, 1.0, u);
        let down = |a: f32, b: f32, c: f32, d: f32| smooth(a, b, u) * (1.0 - smooth(c, d, u));
        let drop = down(0.0, 0.13, 0.19, 0.34).max(down(0.52, 0.66, 0.72, 0.84));
        let full = smooth(0.13, 0.17, u) - smooth(0.67, 0.71, u);
        (over, drop * self.work, lerp(full, 1.0 - full, self.lade) * self.work)
    }

    /// Une pale à ce moment du coup : devant (1) ou derrière (-1), et de combien elle est sortie de l'eau.
    fn blade(&self, when: f32) -> (f32, f32) {
        let at = (self.stroke() + when).rem_euclid(1.0);
        if at < STAND {
            return (1.0 - 2.0 * at / STAND, 0.0);
        }
        let t = (at - STAND) / (1.0 - STAND);
        // Elle quitte l'eau à la vitesse où elle y reculait, puis revient devant.
        let k = 2.0 * (1.0 - STAND) / STAND;
        let back = -1.0 + 2.0 * smooth(0.0, 1.0, t) - k * t * (1.0 - t) * (1.0 - 2.0 * t);
        (back, (t * PI).sin())
    }

    /// Où est la pièce `k`, à partir de sa place au repos. `placed` : celles d'avant, dans le repère du navire.
    fn pose(&self, rig: &[&Joint<Way>], k: usize, placed: &[Affine3A]) -> Transform {
        let j = rig[k];
        let (much, when, t) = (j.much, j.when, self.time);
        let (pace, push, bend) = (self.pace, self.push(), self.bend);
        let turned = |x: f32, y: f32, z: f32| Transform::from_rotation(Quat::from_euler(EulerRot::YXZ, y, x, z));
        let moved = Transform::from_xyz;
        // Ce que tient cette pièce, ou son bout : la prochaine poignée qu'elle porte.
        let hold = || rig[k + 1..].iter().find(|h| h.way == Way::Hold && h.on == Some(k)).map_or(j.at, |h| h.at);
        let find = |way: Way| rig.iter().find(|j| j.way == way).copied();
        let mast = f32::from(u8::from(self.age != 4));
        match j.way {
            Way::Hull => {
                let (heave, lean) = self.sway();
                let mut at = turned(lean.x, lean.y, lean.z);
                at.translation.y = heave;
                if self.wreck > 0.0 {
                    // Il encaisse, se couche, pique de l'arrière, et la mer se referme.
                    let w = self.wreck;
                    let jolt = 0.05 * (-3.0 * w).exp() * (w * 13.0).sin();
                    let list = 0.95 * smooth(0.1, 3.4, w) + 0.25 * smooth(3.0, 6.0, w);
                    let nose = -0.42 * smooth(1.2, 5.0, w);
                    let down = 0.12 * smooth(0.0, 1.4, w) + 2.6 * smooth(1.2, 9.6, w);
                    at = Transform::from_xyz(0.0, heave + jolt - down, 0.0)
                        .with_rotation(Quat::from_rotation_x(nose) * Quat::from_rotation_z(self.side * list) * at.rotation);
                }
                at
            }
            // Ils tournent le dos au vent, d'un côté puis de l'autre selon le virage.
            Way::Yard => turned(0.0, -0.32 * bend - 0.07 * self.set + 0.012 * wave(t * 0.3 + when), 0.0),
            // La voile se creuse à l'allure et bat un peu quand elle faseye ; à quai, elle remonte le long de sa vergue.
            Way::Brail => {
                let (belly, drop) = self.sail(when);
                Transform::from_rotation(Quat::from_rotation_x(much)).with_scale(vec3(belly, drop, 1.0))
            }
            Way::Cloth => Transform::from_rotation(Quat::from_rotation_x(-much)),
            Way::Square => {
                let (belly, drop) = self.sail(when);
                Transform::from_scale(vec3(1.0, drop, belly))
            }
            // Une aile rigide : elle s'oriente, et rentre en elle-même à quai.
            Way::Wing => turned(0.0, 0.22 * self.set - 0.5 * bend, 0.0).with_scale(vec3(
                1.0,
                0.42 + 0.58 * smooth(0.0, 1.0, self.set),
                1.0,
            )),
            // Chaque segment suit le précédent avec un peu de retard ; sans vent, tout retombe.
            Way::Flag => {
                let wind = 0.4 + 0.6 * pace;
                let beat = self.beat + when;
                let droop = (1.0 - wind) * if much == 0.0 { 0.75 } else { 0.22 };
                turned(
                    -droop + 0.05 * wave(beat * 0.6),
                    (0.12 + 0.13 * much.min(2.0)) * wave(beat - 0.17 * much) - 0.16 * bend * mast,
                    0.0,
                )
            }
            Way::Swing => {
                let (_, lean) = self.sway();
                turned(
                    -lean.x * 1.6 + 0.05 * wave(t * 0.6 + when) + 0.5 * push,
                    0.0,
                    -lean.z * 1.5 + 0.06 * wave(t * 0.43 + when) + 0.1 * pace * wave(t * 0.8),
                )
            }
            Way::Rudder => turned(0.0, (-1.1 * bend).clamp(-0.6, 0.6) + 0.03 * pace * wave(t * 0.35), 0.0),
            // Une caisse après l'autre monte et s'en va.
            Way::Load => {
                let here = smooth(when, when + 0.16, self.load * 1.16);
                let jolt = 0.02 * pace * wave(t * 0.7 + when);
                let mut at = turned(jolt, 0.35 * (1.0 - here), 0.0).with_scale(Vec3::splat(here.max(0.001)));
                at.translation.y = 0.2 * (1.0 - here);
                at
            }
            // On tient son équilibre contre le roulis, et l'on respire.
            Way::Crew => {
                let (_, lean) = self.sway();
                let busy = self.work * wave(t * 0.8 + when).max(0.0);
                let breath = 0.012 * wave(t * 0.33 + when);
                turned(
                    -lean.x * 0.7 + 0.22 * busy,
                    0.22 * glance(t * 1.2, when) + 0.2 * bend,
                    -lean.z * 0.75 + 0.02 * wave(t * 0.27 + when),
                )
                .with_scale(vec3(1.0 + breath, 1.0 + breath, 1.0 + breath))
            }
            Way::Head => turned(
                0.04 * wave(t * 0.31 + when),
                0.55 * glance(t * 1.4, when) * (1.0 - 0.6 * pace) + 0.25 * bend,
                0.03 * wave(t * 0.23),
            ),
            // Assis dos à la proue : il se penche pour aller chercher l'eau, puis tire en se renversant.
            Way::Rower => {
                let (at, _) = self.blade(when);
                turned(-0.34 * at * (1.0 - self.tossed()) + 0.03 * wave(t * 0.3 + when), 0.0, 0.0)
            }
            Way::Paddler => {
                let (at, up) = self.blade(when);
                let go = 1.0 - self.tossed();
                turned(
                    go * (0.12 + 0.2 * at),
                    -much * go * 0.32 * at,
                    -much * go * (0.1 - 0.12 * up) + 0.02 * wave(t * 0.29 + when),
                )
            }
            Way::Oar => {
                let (at, up) = self.blade(when);
                let toss = self.tossed();
                // À quai, les rames se dressent : le ponton est à deux doigts.
                let lift = lerp(0.34 * up, 1.9 + 0.03 * wave(t * 0.4 + when), toss);
                turned(0.0, -much * (SWEEP * at).asin() * (1.0 - toss), 0.0) * turned(0.0, 0.0, much * lift)
            }
            Way::Paddle => {
                // La pale d'abord, puis la poignée ; la pagaie va de l'une à l'autre.
                let grip = hold() - j.at;
                let (at, up) = self.blade(when);
                // Au repos, elle est en travers des genoux, plutôt du côté du large.
                let go = 1.0 - self.tossed();
                let tip = vec3(-much * 0.02 * at.abs() + much * 0.07 * up, 0.24 * up, REACH * at)
                    .lerp(vec3(much * 0.1 - 0.05, 0.26, 0.02), 1.0 - go);
                let end = (grip + vec3(much * 0.02 * up, 0.02 * up, REACH * 0.45 * at))
                    .lerp(grip + vec3(-much * 0.14 - 0.05, -0.13, -0.06), 1.0 - go);
                let way = (end - tip).normalize_or(Vec3::Y);
                Transform::from_translation(tip).with_rotation(Quat::from_rotation_arc(grip.normalize_or(Vec3::Y), way))
            }
            // Un bras va jusqu'à ce qu'il tient, et s'étire un peu s'il le faut.
            Way::Reach if much >= 0.0 && (much as usize) < k => {
                let (was, to, long) = self.stretch(rig, k, placed, hold());
                Transform::from_rotation(Quat::from_rotation_arc(was, to)).with_scale(Vec3::splat(long))
            }
            Way::Sheet => {
                let end = rig[k + 1..].iter().find(|h| h.way == Way::Hold).map_or(j.at, |h| h.at);
                let (_, to, long) = self.stretch(rig, k, placed, end);
                Transform::from_rotation(Quat::from_rotation_arc(Vec3::Y, to)).with_scale(vec3(1.0, long, 1.0))
            }
            Way::Laid => Transform::from_rotation(Quat::from_rotation_arc((hold() - j.at).normalize_or(Vec3::Y), Vec3::Y)),
            // Une main libre accompagne ce que l'on dit.
            Way::Reach => {
                let busy = self.work * wave(t * 0.8 + when).max(0.0);
                turned(-0.7 * busy + 0.06 * wave(t * 0.37 + when), 0.0, 0.05 * wave(t * 0.29 + when))
            }
            Way::Wheel | Way::Crank => turned(self.sailed / (much * SIZE), 0.0, 0.0),
            // L'arbre des roues pousse la bielle, la bielle le balancier, et le balancier la tige du cylindre.
            Way::Rod => {
                let (Some((pin, end)), long) = (self.linkage(rig), (hold() - j.at)) else { return Transform::IDENTITY };
                let mut at = Transform::from_rotation(Quat::from_rotation_arc(
                    long.normalize_or(Vec3::Y),
                    (end - pin).normalize_or(Vec3::Y),
                ));
                at.translation = pin - j.at;
                at
            }
            Way::Beam => {
                let (Some((_, end)), Some(rod)) = (self.linkage(rig), find(Way::Rod)) else { return Transform::IDENTITY };
                let was = self.rod_end(rig, rod) - j.at;
                turned(rock(was) - rock(end - j.at), 0.0, 0.0)
            }
            Way::Piston => {
                let (Some((_, end)), Some(rod), Some(beam)) = (self.linkage(rig), find(Way::Rod), find(Way::Beam)) else {
                    return Transform::IDENTITY;
                };
                let was = self.rod_end(rig, rod) - beam.at;
                let turn = Quat::from_rotation_x(rock(was) - rock(end - beam.at));
                let arm = vec3(0.0, j.at.y - beam.at.y, j.at.z - beam.at.z);
                moved(0.0, (turn * arm).y - arm.y, 0.0)
            }
            Way::Stack => {
                let blow = (self.puffing() * TAU).sin().max(0.0).powi(4);
                Transform::from_scale(vec3(1.0 + 0.05 * blow, 1.0 - 0.02 * blow, 1.0 + 0.05 * blow))
            }
            Way::Screw => turned(0.0, 0.0, self.crank * 2.2 * if pace > 0.02 { 1.0 } else { 0.0 }),
            Way::Radar => turned(0.0, t * 1.9 * if much == 0.0 { 1.0 } else { much }, 0.0),
            // Un feu à éclats, ou un feu de route qui respire.
            Way::Blink => {
                let on =
                    if much == 0.0 { smooth(0.16, 0.1, (t * 0.7 + when).fract()) } else { 0.86 + 0.14 * wave(t * 0.5 + when) };
                Transform::from_scale(Vec3::splat(on.max(0.001)))
            }
            // Les foils s'enfoncent pour porter, et se braquent pour tourner.
            Way::Foil => {
                let mut at = turned(-0.12 * push - 0.03 * wave(t * 0.7 + when) * pace, 0.0, much * 0.1 * bend);
                at.translation.y = 0.07 * (1.0 - self.fly);
                at
            }
            // Un souffle de lumière, plus long quand il pousse.
            Way::Jet => {
                let long = (0.12 + 0.88 * pace + 0.5 * push.max(0.0)) * (1.0 + 0.08 * wave(t * 5.0 + when));
                Transform::from_scale(vec3(0.7 + 0.3 * pace, 0.7 + 0.3 * pace, long))
            }
            // `much` : au-dessus du navire ; `when` : au-dessus du ponton ; au repos, la flèche est comme on l'a dessinée.
            Way::Jib => {
                let (over, ..) = self.crane();
                turned(0.0, lerp(much, when, over) * smooth(0.0, 1.0, self.work), 0.0)
            }
            Way::Cord => {
                let (_, drop, _) = self.crane();
                Transform::from_scale(vec3(1.0, 1.0 + when * drop / much, 1.0))
            }
            Way::Hook => {
                let (over, drop, _) = self.crane();
                let swing = self.work * (1.0 - drop) * 0.12 * (over * PI).sin();
                let mut at = turned(0.03 * wave(t * 0.6) + swing * wave(t * 0.9), 0.5 * over, 0.02 * wave(t * 0.47) + swing);
                at.translation.y = -much * drop;
                at
            }
            Way::Parcel => {
                let (.., full) = self.crane();
                Transform::from_scale(Vec3::splat(full.max(0.001)))
            }
            // La roue d'écureuil, le treuil ou le volant qui enroule la corde.
            Way::Tread => {
                let (over, drop, _) = self.crane();
                turned(much * (drop * 5.0 + over * 2.0), 0.0, 0.0)
            }
            Way::Quay | Way::Hold => Transform::IDENTITY,
        }
    }

    /// De ce pivot à ce que la pièce `k` tient, dont la place au repos est `end` : la direction d'alors, celle de maintenant, et
    /// de combien c'est plus long.
    fn stretch(&self, rig: &[&Joint<Way>], k: usize, placed: &[Affine3A], end: Vec3) -> (Vec3, Vec3, f32) {
        let (j, on) = (rig[k], rig[k].much as usize);
        let parent = j.on.map_or(Affine3A::IDENTITY, |p| placed[p]);
        let from = j.at - j.on.map_or(Vec3::ZERO, |p| rig[p].at);
        let to = parent.inverse().transform_point3(placed[on].transform_point3(end - rig[on].at)) - from;
        let was = end - j.at;
        let long = (to.length() / was.length().max(1e-4)).clamp(0.2, 5.0);
        (was.normalize_or(Vec3::Y), to.normalize_or(Vec3::Y), long)
    }

    /// Le creux d'une voile, et de combien elle descend de sa vergue.
    fn sail(&self, when: f32) -> (f32, f32) {
        let fill = (0.3 + 0.7 * self.pace) * smooth(0.1, 0.8, self.set);
        // Mal gonflée, elle faseye.
        let luff = (0.05 + 0.13 * (1.0 - self.pace) * self.set) * wave(self.beat * 0.65 + when);
        (0.22 + 0.86 * fill + luff, 0.15 + 0.85 * smooth(0.0, 1.0, self.set))
    }

    /// Rames dressées, pagaies sur les genoux.
    fn tossed(&self) -> f32 {
        smooth(0.35, 0.95, self.still.max(smooth(0.0, 1.0, self.wreck)))
    }

    /// Les bouffées de la machine.
    fn puffing(&self) -> f32 {
        self.time * 0.35 + self.sailed * 0.9
    }

    fn rod_end(&self, rig: &[&Joint<Way>], rod: &Joint<Way>) -> Vec3 {
        let k = rig.iter().position(|j| std::ptr::eq(*j, rod)).unwrap_or(0);
        rig[k + 1..].iter().find(|h| h.way == Way::Hold && h.on == Some(k)).map_or(rod.at, |h| h.at)
    }

    /// Le maneton, et le bout du balancier qu'il pousse : la bielle ne change jamais de longueur.
    fn linkage(&self, rig: &[&Joint<Way>]) -> Option<(Vec3, Vec3)> {
        let find = |way: Way| rig.iter().find(|j| j.way == way).copied();
        let (crank, rod, beam) = (find(Way::Crank)?, find(Way::Rod)?, find(Way::Beam)?);
        let end = self.rod_end(rig, rod);
        let pin = crank.at + Quat::from_rotation_x(self.sailed / (crank.much * SIZE)) * (rod.at - crank.at);
        // Deux cercles, l'un autour du maneton, l'autre autour du pivot : ils se coupent où est le bout.
        let (a, b) = (vec2(pin.z, pin.y), vec2(beam.at.z, beam.at.y));
        let (long, arm) = ((end - rod.at).yz().length(), (end - beam.at).yz().length());
        let far = a.distance(b).max(1e-4);
        let along = (long * long - arm * arm + far * far) / (2.0 * far);
        let off = (long * long - along * along).max(0.0).sqrt();
        let way = (b - a) / far;
        let foot = a + way * along;
        let was = vec2(end.z, end.y);
        let to = [1.0, -1.0]
            .map(|s| foot + way.perp() * off * s)
            .into_iter()
            .min_by(|p, q| p.distance(was).total_cmp(&q.distance(was)))?;
        Some((vec3(rod.at.x, pin.y, pin.z), vec3(end.x, to.y, to.x)))
    }
}

/// L'angle d'un bras du balancier, autour de x.
fn rock(arm: Vec3) -> f32 {
    arm.y.atan2(arm.z)
}

fn lerp(a: f32, b: f32, f: f32) -> f32 {
    a + (b - a) * f
}

/// Les navires et les pontons déjà montés, et ce qui flotte après un naufrage.
#[derive(Resource, Default)]
pub struct Rigs(HashMap<((bool, usize), bool), Rig>, Vec<Handle<Mesh>>);

impl Rigs {
    fn get(&mut self, of: (bool, usize), light: bool, library: &Library, meshes: &mut Assets<Mesh>) -> Rig {
        self.0.entry((of, light)).or_insert_with(|| meshed(joints(library, of, light), library, meshes)).clone()
    }

    fn flotsam(&mut self, k: usize, library: &Library, meshes: &mut Assets<Mesh>) -> Handle<Mesh> {
        if self.1.is_empty() {
            self.1 = ["flotsam1", "flotsam2"].map(|name| meshes.add(library.copy(name).mesh())).into();
        }
        self.1[k % self.1.len()].clone()
    }
}

/// Un navire, ou un ponton, monté.
#[derive(Component)]
pub struct Ship {
    pub voyage: Voyage,
    /// Ce qu'il faisait à l'image d'avant, pour savoir ce qui vient de se passer.
    was: Voyage,
    rig: Rig,
    light: bool,
    pieces: Vec<Entity>,
    /// L'écume qu'il laisse.
    wake: Option<Entity>,
}

/// Monte un navire ou un ponton pièce par pièce.
pub fn spawn(
    commands: &mut Commands,
    (library, meshes, paints): (&Library, &mut Assets<Mesh>, &Paints),
    rigs: &mut Rigs,
    (voyage, light): (Voyage, bool),
    team: u32,
    at: Transform,
) -> Entity {
    let rig = rigs.get((voyage.quay, voyage.age), light, library, meshes);
    let root = commands.spawn((at.with_scale(Vec3::splat(SIZE)), Visibility::default())).id();
    let mut pieces: Vec<Entity> = Vec::with_capacity(rig.len());
    // Un équipage ne se ressemble pas : chacun a sa peau, de la tête aux mains.
    let mut who: Vec<usize> = Vec::with_capacity(rig.len());
    let seed = (voyage.crank * 100.0) as usize;
    for (k, (joint, mesh)) in rig.iter().enumerate() {
        let on = joint.on.map_or(root, |k| pieces[k]);
        let someone = matches!(joint.way, Way::Crew | Way::Rower | Way::Paddler);
        who.push(if someone { k } else { joint.on.map_or(0, |k| who[k]) });
        let look = piece(paints, mesh.clone(), team, SKINS[(who[k] * 7 / 3 + seed) % SKINS.len()]);
        pieces.push(commands.spawn((look, convoy::rest(&rig, joint), ChildOf(on))).id());
    }
    let wake = (!voyage.quay).then(|| {
        let mesh = meshes.add(Foam::default().mesh());
        let look = (Mesh3d(mesh), MeshMaterial3d::<Paint>(paints.wake.clone()));
        // Le ruban est dans le monde, et change à chaque image : on ne calcule pas où il est.
        commands
            .spawn((
                Wake::new(root, voyage.age),
                look,
                Transform::default(),
                NoFrustumCulling,
                NotShadowCaster,
                NotShadowReceiver,
            ))
            .id()
    });
    commands.entity(root).insert(Ship { voyage, was: voyage, rig, light, pieces, wake });
    root
}

/// Où sont les pièces, dans le repère du navire.
fn stand(rig: &[&Joint<Way>], voyage: &Voyage, mut each: impl FnMut(usize, Transform)) -> Vec<Affine3A> {
    let mut placed: Vec<Affine3A> = Vec::with_capacity(rig.len());
    for (k, j) in rig.iter().enumerate() {
        let from = j.at - j.on.map_or(Vec3::ZERO, |on| rig[on].at);
        let at = Transform::from_translation(from) * voyage.pose(rig, k, &placed);
        placed.push(j.on.map_or(Affine3A::IDENTITY, |on| placed[on]) * at.compute_affine());
        each(k, at);
    }
    placed
}

/// Pose chaque navire sur la mer et met chaque pièce à sa place.
#[allow(clippy::too_many_arguments)]
fn sail(
    mut commands: Commands,
    time: Res<Time>,
    (session, eye, sky, puffs): (Res<Session>, Res<Eye>, Res<Sky>, Res<Puffs>),
    (library, paints): (Res<Library>, Res<Paints>),
    (mut rigs, mut meshes): (ResMut<Rigs>, ResMut<Assets<Mesh>>),
    mut all: Query<(Entity, &mut Ship, &mut Transform)>,
    mut wakes: Query<&mut Wake>,
    mut pieces: Query<&mut Transform, (Without<Ship>, Without<Flotsam>)>,
    mut game: Local<u32>,
) {
    let turned = session.turned(&mut game);
    let dt = time.delta_secs().min(0.05);
    let (light, near) = (eye.far > DETAIL, eye.far < CLOUDY);
    for (e, mut ship, mut at) in &mut all {
        if ship.voyage.lost() {
            if ship.voyage.wreck > SUNK || turned {
                commands.entity(e).despawn();
                continue;
            }
            ship.voyage.sink(dt);
            // Il court encore un peu sur son erre.
            let on = at.rotation * Vec3::Z * ship.voyage.pace * CRUISE * dt;
            at.translation += on;
        }
        if !ship.voyage.quay && at.translation.y != sky.tide.x {
            at.translation.y = sky.tide.x;
        }
        if ship.light != light {
            let rig = rigs.get((ship.voyage.quay, ship.voyage.age), light, &library, &mut meshes);
            for (piece, (_, mesh)) in ship.pieces.iter().zip(rig.iter()) {
                commands.entity(*piece).insert(Mesh3d(mesh.clone()));
            }
            (ship.light, ship.rig) = (light, rig);
        }
        let voyage = ship.voyage;
        let was = std::mem::replace(&mut ship.was, voyage);
        let rig: Vec<&Joint<Way>> = ship.rig.iter().map(|(j, _)| j).collect();
        let placed = stand(&rig, &voyage, |k, pose| {
            if let Ok(mut piece) = pieces.get_mut(ship.pieces[k]) {
                *piece = pose;
            }
        });
        if near {
            let trail = Trail { voyage, was, root: *at, puffs: &puffs };
            for (k, joint) in rig.iter().enumerate() {
                trail.leave(&mut commands, joint, (k, &placed));
            }
        }
        let Some(mut wake) = ship.wake.and_then(|e| wakes.get_mut(e).ok()) else { continue };
        wake.follow(dt, &voyage, &at);
        for (k, joint) in rig.iter().enumerate() {
            if let Some((spot, size, force)) = splash(joint, &voyage, &was, &placed[k]) {
                wake.ripple((at.transform_point(spot)).xz(), size, 1.1, force);
            }
        }
        // À quai, l'eau clapote le long du bord.
        if voyage.still > 0.5 && !voyage.lost() && passed(was.time * 0.8, voyage.time * 0.8) {
            let (form, seed) = (voyage.form(), (voyage.time * 60.0) as u32);
            let (side, f) = (if dice(seed) < 0.5 { -1.0 } else { 1.0 }, dice(seed + 1));
            let edge = vec3(side * (form.beam * outline(f, form.stern) + 0.03), 0.0, form.mid + form.half * (f * 2.0 - 1.0));
            wake.ripple(at.transform_point(edge).xz(), 0.2 + 0.12 * dice(seed + 2), 1.9, 0.42 + 0.2 * voyage.work);
        }
        if voyage.lost() {
            wake.boil(&voyage, &was, &at);
            for (k, when) in [(0, 2.3), (1, 3.1)] {
                if was.wreck < when && voyage.wreck >= when {
                    let side = if k == 0 { -1.0 } else { 1.0 };
                    let from = at.transform_point(vec3(side * (voyage.form().beam + 0.16), 0.0, side * 0.3 - 0.05));
                    let look = piece(&paints, rigs.flotsam(k, &library, &mut meshes), TEAMS[0], SKINS[0]);
                    let afloat = Transform::from_translation(from).with_scale(Vec3::splat(0.001)).with_rotation(at.rotation);
                    commands.spawn((look, afloat, Flotsam { age: 0.0, seed: k as f32 * 0.37 + voyage.side * 0.1 }));
                }
            }
        }
    }
}

/// Ce que cette pièce vient de faire à l'eau : une rame qui entre, une roue qui bat. L'endroit, la grosseur, la force.
fn splash(j: &Joint<Way>, now: &Voyage, was: &Voyage, at: &Affine3A) -> Option<(Vec3, f32, f32)> {
    if now.lost() || now.still > 0.5 {
        return None;
    }
    let touched = |when: f32| passed(was.stroke() + when, now.stroke() + when);
    match j.way {
        Way::Oar if touched(j.when) || touched(j.when - STAND) => {
            Some((at.transform_point3(vec3(j.much * BLADE * 0.96, 0.0, 0.0)) * vec3(1.0, 0.0, 1.0), 0.13, 0.55))
        }
        Way::Paddle if touched(j.when) || touched(j.when - STAND) => {
            Some((Vec3::from(at.translation) * vec3(1.0, 0.0, 1.0), 0.14, 0.6))
        }
        _ => None,
    }
}

/// Ce qui flotte un moment, une fois le navire parti.
#[derive(Component)]
struct Flotsam {
    age: f32,
    seed: f32,
}

/// Une caisse remonte d'un coup, danse, s'alourdit, et coule à son tour.
fn drift(
    mut commands: Commands,
    time: Res<Time>,
    sky: Res<Sky>,
    session: Res<Session>,
    mut all: Query<(Entity, &mut Flotsam, &mut Transform)>,
    mut game: Local<u32>,
) {
    let turned = session.turned(&mut game);
    let dt = time.delta_secs().min(0.05);
    for (e, mut thing, mut at) in &mut all {
        thing.age += dt;
        let (t, seed) = (thing.age, thing.seed);
        if t > 9.0 || turned {
            commands.entity(e).despawn();
            continue;
        }
        let bob = 0.05 * (-1.4 * t).exp() * (t * 7.0).sin() + 0.012 * wave(t * 0.5 + seed);
        at.translation.y = sky.tide.x + SIZE * (bob - 0.3 * smooth(6.4, 9.0, t)) - 0.25 * (1.0 - smooth(0.0, 0.35, t));
        at.translation.x += 0.03 * dt * wave(seed * 3.0);
        at.translation.z += 0.05 * dt;
        at.rotation =
            Quat::from_euler(EulerRot::YXZ, seed * 9.0 + 0.12 * t, 0.22 * wave(t * 0.37 + seed), 0.26 * wave(t * 0.29 + seed));
        at.scale = Vec3::splat(SIZE * smooth(0.0, 0.25, t).max(0.001));
    }
}

/// Ce qu'un navire laisse dans l'air : fumée, embruns.
struct Trail<'a> {
    voyage: Voyage,
    was: Voyage,
    root: Transform,
    puffs: &'a Puffs,
}

impl Trail<'_> {
    fn leave(&self, commands: &mut Commands, j: &Joint<Way>, (k, placed): (usize, &[Affine3A])) {
        let (now, was) = (&self.voyage, &self.was);
        let world = |p: Vec3| self.root.transform_point(placed[k].transform_point3(p));
        let (back, side) = (-(self.root.rotation * Vec3::Z), self.root.rotation * Vec3::X);
        let seed = ((now.time * 50.0) as i32 + (j.at.z * 1000.0) as i32) as u32;
        let odd = |n: u32| dice(seed.wrapping_add(n * 31)) - 0.5;
        match j.way {
            // Une bouffée après l'autre, plus serrées quand il force.
            Way::Stack if now.wreck < 2.4 && passed(was.puffing() * 2.0, now.puffing() * 2.0) => {
                let mouth = world(vec3(0.0, j.much, 0.0));
                for k in 0..if now.age == 3 { 3 } else { 1 } {
                    let odd = |n: u32| odd(n + 5 * k);
                    let push = Vec3::Y * (1.2 + 0.7 * now.pace + 0.8 * odd(1)) + back * 0.4 * now.pace + side * odd(2) * 0.5;
                    let size = 0.24 + 0.06 * now.pace + 0.14 * odd(3);
                    self.puffs.one(commands, Fluff::Soot, mouth + side * odd(5) * 0.1, push, (size, 2.2 + 1.0 * odd(4)));
                }
            }
            // La vapeur du cylindre.
            Way::Piston if now.pace > 0.1 && !now.lost() && passed(was.sailed * 1.4, now.sailed * 1.4) => {
                self.puffs.one(
                    commands,
                    Fluff::White,
                    world(Vec3::ZERO),
                    side * 0.5 * odd(5).signum() + Vec3::Y * 0.4,
                    (0.08, 0.5),
                );
            }
            // Les aubes jettent de l'eau derrière elles.
            Way::Wheel if now.pace > 0.3 && !now.lost() && passed(was.sailed * 3.1 + j.at.x, now.sailed * 3.1 + j.at.x) => {
                let mut from = world(Vec3::ZERO) + back * j.much * SIZE * (0.9 + 0.4 * odd(6)) + side * 0.12 * odd(7);
                from.y = self.root.translation.y + 0.05;
                self.puffs.one(commands, Fluff::White, from, back * 0.6 + Vec3::Y * (0.75 + 0.3 * odd(8)), (0.09, 0.4));
            }
            // L'étrave lève quelques embruns.
            Way::Hull if now.pace > 0.75 && !now.lost() && now.fly < 0.4 && passed(was.sailed * 1.3, now.sailed * 1.3) => {
                let form = now.form();
                let s = if odd(9) > 0.0 { 1.0 } else { -1.0 };
                let from = self.root.transform_point(vec3(s * form.beam * 0.35, 0.05, form.mid + form.half * 0.9));
                self.puffs.one(
                    commands,
                    Fluff::White,
                    from,
                    side * s * 0.7 + Vec3::Y * 0.6 + back * 0.3,
                    (0.1 * form.wash, 0.45),
                );
            }
            // L'air s'échappe de la coque.
            Way::Hull if (0.4..4.5).contains(&now.wreck) && passed(was.wreck * 9.0, now.wreck * 9.0) => {
                let form = now.form();
                let mut from = self.root.transform_point(vec3(form.beam * 2.4 * odd(10), 0.0, form.half * 1.7 * odd(11)));
                from.y = self.root.translation.y + 0.06;
                self.puffs.one(
                    commands,
                    Fluff::White,
                    from,
                    Vec3::Y * (0.7 + 0.8 * odd(12).abs()) + side * odd(13),
                    (0.16 + 0.1 * odd(14), 0.6),
                );
            }
            _ => {}
        }
    }
}

/// Un moment du passage d'un navire : où, vers où, à quelle allure.
#[derive(Clone, Copy)]
struct Crumb {
    at: Vec2,
    way: Vec2,
    age: f32,
    force: f32,
}

/// Un rond dans l'eau.
struct Ripple {
    at: Vec2,
    age: f32,
    life: f32,
    size: f32,
    force: f32,
}

/// Ce que la mer garde d'un navire. L'entité vit à part : le navire parti, l'écume met encore un moment à s'effacer.
#[derive(Component)]
struct Wake {
    ship: Entity,
    age: usize,
    crumbs: VecDeque<Crumb>,
    ripples: Vec<Ripple>,
    /// Où il est, ce qu'il fait ; `None` quand il n'est plus là.
    now: Option<(Voyage, Transform)>,
}

/// Combien de temps vit l'écume de la poupe, et celle de l'étrave.
const CHURN: f32 = 5.0;
const BOW: f32 = 2.8;

impl Wake {
    fn new(ship: Entity, age: usize) -> Self {
        Self { ship, age, crumbs: VecDeque::new(), ripples: Vec::new(), now: None }
    }

    fn follow(&mut self, dt: f32, voyage: &Voyage, at: &Transform) {
        self.now = Some((*voyage, *at));
        let (spot, way) = (at.translation.xz(), (at.rotation * Vec3::Z).xz().normalize_or(Vec2::Y));
        self.crumbs.iter_mut().for_each(|c| c.age += dt);
        self.ripples.iter_mut().for_each(|r| r.age += dt);
        self.ripples.retain(|r| r.age < r.life);
        while self.crumbs.back().is_some_and(|c| c.age > CHURN) {
            self.crumbs.pop_back();
        }
        let far = self.crumbs.front().map_or(f32::MAX, |c| c.at.distance(spot));
        // Un navire que l'on déplace d'un coup ne tire pas de trait jusque-là.
        if far > 2.0 {
            self.crumbs.clear();
        }
        if far > 0.14 && voyage.pace > 0.02 {
            self.crumbs.push_front(Crumb { at: spot, way, age: 0.0, force: voyage.pace });
        }
    }

    fn ripple(&mut self, at: Vec2, size: f32, life: f32, force: f32) {
        if self.ripples.len() < 40 {
            self.ripples.push(Ripple { at, age: 0.0, life, size, force });
        }
    }

    /// Les remous d'un naufrage : partout autour, puis au milieu, puis un dernier grand rond.
    fn boil(&mut self, now: &Voyage, was: &Voyage, at: &Transform) {
        let form = now.form();
        if now.wreck < 5.6 && passed(was.wreck * 7.0, now.wreck * 7.0) {
            let seed = (now.wreck * 700.0) as u32;
            let close = 1.0 - 0.6 * smooth(2.0, 5.5, now.wreck);
            let odd = |n: u32| (dice(seed + n * 17) - 0.5) * 2.0;
            let spot = vec3(odd(1) * form.beam * 1.6 * close, 0.0, form.mid + odd(2) * form.half * close);
            self.ripple(at.transform_point(spot).xz(), 0.28 + 0.2 * dice(seed), 1.5, 1.0);
        }
        for (when, size) in [(3.6, 1.3), (4.6, 1.0), (5.2, 0.7)] {
            if was.wreck < when && now.wreck >= when {
                self.ripple(at.transform_point(vec3(0.0, 0.0, form.mid)).xz(), size * (0.5 + 0.7 * form.half), 2.4, 0.5);
            }
        }
    }

    fn draw(&self) -> Foam {
        let mut foam = Foam::default();
        let form = &FORMS[self.age];
        let (half, beam) = (form.half * SIZE, form.beam * SIZE);
        let mid = form.mid * SIZE;
        // Où il est à cet instant, puis chaque moment d'avant.
        let head = self.now.filter(|(v, _)| v.pace > 0.02).map(|(v, at)| {
            let way = (at.rotation * Vec3::Z).xz().normalize_or(Vec2::Y);
            Crumb { at: at.translation.xz(), way, age: 0.0, force: v.pace }
        });
        let path: Vec<Crumb> = head.into_iter().chain(self.crumbs.iter().copied()).collect();
        let flown = self.now.map_or(0.0, |(v, _)| v.fly) * f32::from(u8::from(self.age == 5));
        if path.len() > 1 {
            // L'eau brassée derrière la poupe, qui s'élargit et se troue.
            let wide = if self.age == 3 { beam * 1.7 } else { beam * 0.85 } * (1.0 - 0.55 * flown);
            foam.ribbon(path.iter().map(|c| {
                let k = c.age / CHURN;
                let force = c.force * form.wash * (1.0 - k).powi(2) * smooth(0.0, 0.12, c.age + 0.05);
                (c.at + c.way * (mid - half * 0.92), c.way.perp() * wide * (0.8 + 0.9 * k.sqrt()), 0.012, 0.95 * force, 0.32)
            }));
            // Deux bras qui s'ouvrent depuis l'étrave.
            for s in [-1.0, 1.0] {
                foam.ribbon(path.iter().take_while(|c| c.age < BOW).map(|c| {
                    let k = c.age / BOW;
                    let out = beam * 0.35 + 0.42 * c.age * c.force + 0.06 * (c.age * 5.0).min(1.0);
                    let force = c.force.powf(1.4) * form.wash * (1.0 - k).powf(1.3) * (1.0 - 0.75 * flown);
                    let from = c.at + c.way * (mid + half * 0.9) - c.way.perp() * s * out;
                    (from, (c.way.perp() - c.way * s * 0.35) * (0.05 + 0.17 * k), 0.014, 0.9 * force, 0.1)
                }));
            }
        }
        if let Some((voyage, at)) = self.now.filter(|(v, _)| v.wreck < 2.6) {
            // Un ourlet d'écume autour de la coque ; à l'allure, il se soulève devant : c'est la vague d'étrave.
            let (pace, thin) = (voyage.pace, (1.0 - flown) * (1.0 - smooth(1.0, 2.6, voyage.wreck)));
            let calm = 0.44 + 0.08 * wave(voyage.time * 0.4) + 0.25 * voyage.work;
            if thin > 0.02 {
                for s in [-1.0, 1.0] {
                    const N: usize = 18;
                    foam.wall((0..=N).map(|k| {
                        let f = k as f32 / N as f32;
                        let edge = |f: f32| vec2(form.beam * outline(f, form.stern), form.mid + form.half * (f * 2.0 - 1.0));
                        let (spot, along) = (edge(f), edge((f + 0.02).min(1.0)) - edge((f - 0.02).max(0.0)));
                        // Vers le large, d'équerre avec le bord.
                        let away = if k == N { Vec2::Y } else { vec2(along.y, -along.x).normalize_or(Vec2::X) };
                        let (x, z) = (spot.x, spot.y);
                        let crest = pace
                            * form.wash
                            * (0.075 * smooth(0.62, 0.95, f) * (1.0 - 0.55 * smooth(0.96, 1.0, f)) + 0.02 * smooth(0.25, 0.0, f));
                        let out = (0.035 + 0.05 * pace * (1.0 - 0.6 * f) + 0.02 * wave(f * 2.3 + voyage.time * 0.21))
                            * (1.0 - 0.7 * smooth(0.9, 1.0, f));
                        let force = thin
                            * (calm + pace * (0.25 + 0.55 * smooth(0.45, 0.95, f) + 0.3 * smooth(0.3, 0.0, f)))
                            * (1.0 - smooth(0.8, 1.0, f));
                        let skin = at.transform_point(vec3(s * (x - 0.012), crest + 0.006, z)) - Vec3::Y * at.translation.y;
                        let hem = at.transform_point(vec3(s * (x + out * away.x), 0.007, z + out * away.y))
                            - Vec3::Y * at.translation.y;
                        (skin, hem, force)
                    }));
                }
                // Le balancier a sa propre écume.
                if self.age == 0 {
                    foam.ribbon((0..=6).map(|k| {
                        let z = -0.42 + 0.84 * k as f32 / 6.0;
                        let p = at.transform_point(vec3(-0.33, 0.0, z)).xz();
                        let side = (at.rotation * Vec3::X).xz();
                        (p, side * 0.09, 0.01, thin * (0.2 + 0.6 * pace) * (0.5 + 0.5 * smooth(-0.4, 0.4, z)), 0.05)
                    }));
                }
            }
            // En vol, seuls ses foils fendent l'eau.
            if flown > 0.05 {
                for x in [-0.34, 0.34] {
                    foam.ribbon(path.iter().take_while(|c| c.age < 1.6).map(|c| {
                        let k = c.age / 1.6;
                        let p = c.at + c.way * 0.36 * SIZE - c.way.perp() * x * SIZE;
                        (p, c.way.perp() * (0.035 + 0.1 * k), 0.013, flown * (1.0 - k).powf(1.4), 0.12)
                    }));
                }
            }
        }
        for r in &self.ripples {
            let k = r.age / r.life;
            let far = r.size * (0.25 + 0.9 * k.sqrt());
            let wide = r.size * (0.3 * (1.0 - k) + 0.06);
            foam.ring(r.at, far, wide, r.force * (1.0 - k).powf(1.5));
        }
        foam
    }
}

/// Le contour d'une coque à la flottaison, de la poupe à la proue : sa largeur, de 0 à 1.
fn outline(f: f32, stern: f32) -> f32 {
    let (aft, fore) = ((1.0 - 2.0 * f).max(0.0), (2.0 * f - 1.0).max(0.0));
    1.0 - stern * aft.powi(4) - fore.powf(2.6) * 0.97
}

/// Des rubans d'écume, tous dans le même maillage.
#[derive(Default)]
struct Foam {
    pos: Vec<[f32; 3]>,
    uv: Vec<[f32; 2]>,
    col: Vec<[f32; 4]>,
    idx: Vec<u32>,
}

impl Foam {
    fn put(&mut self, at: Vec3, across: f32, force: f32, milk: f32) {
        self.pos.push(at.to_array());
        self.uv.push([across, milk]);
        self.col.push([1.0, 1.0, 1.0, force.clamp(0.0, 1.0)]);
    }

    fn pairs(&mut self, first: u32) {
        let last = self.pos.len() as u32;
        for k in (first..last.saturating_sub(2)).step_by(2) {
            self.idx.extend([k, k + 1, k + 3, k, k + 3, k + 2]);
        }
    }

    /// Un ruban à plat : son milieu, sa demi-largeur, sa hauteur, sa force, et ce qu'il a de laiteux.
    fn ribbon(&mut self, rows: impl Iterator<Item = (Vec2, Vec2, f32, f32, f32)>) {
        let first = self.pos.len() as u32;
        for (at, side, y, force, milk) in rows {
            for s in [-1.0, 1.0] {
                let p = at + side * s;
                self.put(vec3(p.x, y, p.y), s, force, milk);
            }
        }
        self.pairs(first);
    }

    /// Un ourlet contre une coque : plein du côté du bois, effacé vers le large.
    fn wall(&mut self, rows: impl Iterator<Item = (Vec3, Vec3, f32)>) {
        let first = self.pos.len() as u32;
        for (skin, hem, force) in rows {
            self.put(skin, 0.2, force, 0.1);
            self.put(hem, 1.0, force, 0.1);
        }
        self.pairs(first);
    }

    fn ring(&mut self, at: Vec2, far: f32, wide: f32, force: f32) {
        const N: usize = 14;
        self.ribbon((0..=N).map(|k| {
            let way = Vec2::from_angle(k as f32 / N as f32 * TAU);
            (at + way * far, way * wide, 0.016, force, 0.08)
        }));
    }

    fn mesh(self) -> Mesh {
        let mut mesh =
            Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::MAIN_WORLD | RenderAssetUsages::RENDER_WORLD);
        self.fill(&mut mesh);
        mesh
    }

    fn fill(mut self, mesh: &mut Mesh) {
        if self.idx.is_empty() {
            // Un maillage n'est jamais vide.
            (0..3).for_each(|_| self.put(Vec3::ZERO, 1.0, 0.0, 0.0));
            self.idx = vec![0, 1, 2];
        }
        mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, self.pos);
        mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, self.uv);
        mesh.insert_attribute(Mesh::ATTRIBUTE_COLOR, self.col);
        mesh.insert_indices(Indices::U32(self.idx));
    }
}

/// Redessine l'écume de chacun. De loin, celle d'un navire immobile ne vaut pas la peine.
fn foam(
    mut commands: Commands,
    time: Res<Time>,
    session: Res<Session>,
    ships: Query<(), With<Ship>>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut all: Query<(Entity, &mut Wake, &Mesh3d)>,
) {
    let dt = time.delta_secs().min(0.05);
    if dt == 0.0 {
        return;
    }
    for (e, mut wake, mesh) in &mut all {
        if !ships.contains(wake.ship) {
            wake.now = None;
            wake.crumbs.iter_mut().for_each(|c| c.age += dt);
            wake.ripples.iter_mut().for_each(|r| r.age += dt);
            wake.crumbs.retain(|c| c.age < CHURN);
            wake.ripples.retain(|r| r.age < r.life);
            if session.play.is_none() || (wake.crumbs.is_empty() && wake.ripples.is_empty()) {
                commands.entity(e).despawn();
                continue;
            }
        }
        if let Some(mut mesh) = meshes.get_mut(&mesh.0) {
            wake.draw().fill(&mut mesh);
        }
    }
}

/// L'étape où les navires prennent leur place : qui les conduit passe avant.
#[derive(SystemSet, Clone, PartialEq, Eq, Hash, Debug)]
pub struct Sailing;

pub struct ShipsPlugin;

impl Plugin for ShipsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Rigs>().add_systems(Update, (sail, drift, foam).chain().in_set(Sailing).after(Hand).after(Posed));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const DT: f32 = 1.0 / 60.0;

    /// Les six navires, puis les six pontons.
    fn every() -> impl Iterator<Item = (bool, usize)> {
        (0..12).map(|k| (k > 5, k % 6))
    }

    fn voyage((quay, age): (bool, usize)) -> Voyage {
        if quay { Voyage::quay(age, 3) } else { Voyage::new(age, 3) }
    }

    fn placed(rig: &[(String, Joint<Way>)], voyage: &Voyage) -> Vec<Affine3A> {
        stand(&rig.iter().map(|(_, j)| j).collect::<Vec<_>>(), voyage, |_, _| {})
    }

    /// Tous les points d'un navire, là où ils sont à cet instant.
    fn points(library: &Library, rig: &[(String, Joint<Way>)], voyage: &Voyage) -> Vec<Vec3> {
        let at = placed(rig, voyage);
        rig.iter()
            .zip(at)
            .flat_map(|((name, _), at)| library.copy(name).points().map(|p| at.transform_point3(p)).collect::<Vec<_>>())
            .collect()
    }

    /// Lancé depuis assez longtemps pour que plus rien ne change que ses coups de rame.
    fn cruising(age: usize) -> Voyage {
        let mut voyage = Voyage::new(age, 3);
        (0..400).for_each(|_| voyage.go(DT, CRUISE * DT, 0.0, false, true));
        voyage
    }

    #[test]
    fn every_ship_comes_apart_and_back_together() {
        let library = Library::default();
        let mut used = Vec::new();
        for of in every() {
            let (near, far) = (joints(&library, of, false), joints(&library, of, true));
            assert!(near.len() > 12, "{of:?}");
            // De près et de loin, ce sont les mêmes pièces dans le même ordre.
            assert!(near.iter().map(|(_, j)| j).eq(far.iter().map(|(_, j)| j)), "{of:?}");
            for (k, (name, joint)) in near.iter().enumerate() {
                assert!(joint.on.is_none_or(|on| on < k), "{name} : ce qui la porte vient après elle");
            }
            used.extend(near.iter().map(|(_, j)| j.way));
            // La carène descend dans l'eau et les pieux jusqu'au fond, mais ni l'un ni l'autre ne sort de l'image.
            let (low, high) = block(&library, of).points().fold((Vec3::MAX, Vec3::MIN), |(a, b), p| (a.min(p), b.max(p)));
            assert!(
                low.y < if of.0 { -0.4 } else { -0.03 } && high.y < 1.9 && low.z > -1.5 && high.z < 1.6,
                "{of:?} : {low} {high}"
            );
        }
        assert!(WAYS.iter().all(|(name, way)| used.contains(way) || panic!("aucune pièce ne fait « {name} »")));
    }

    #[test]
    fn ships_stay_light() {
        let library = Library::default();
        for of in every() {
            for (light, most) in [(false, if of.0 { 3500 } else { 9000 }), (true, if of.0 { 1200 } else { 2600 })] {
                let all: usize = joints(&library, of, light).iter().map(|(name, _)| library.copy(name).faces().count()).sum();
                assert!((500..=most).contains(&all), "{of:?}, de loin {light} : {all} triangles");
            }
        }
    }

    #[test]
    fn blades_hold_the_water() {
        let library = Library::default();
        for (age, way) in [(0, Way::Paddle), (1, Way::Oar)] {
            let rig = joints(&library, (false, age), false);
            let mut voyage = cruising(age);
            let mut slips = Vec::new();
            for _ in 0..240 {
                let (was, before) = (voyage, placed(&rig, &voyage));
                voyage.go(DT, CRUISE * DT, 0.0, false, true);
                let after = placed(&rig, &voyage);
                for (k, (name, j)) in rig.iter().enumerate().filter(|(_, (_, j))| j.way == way) {
                    let end = if way == Way::Oar { vec3(j.much * BLADE, -j.at.y, 0.0) } else { Vec3::ZERO };
                    let tip = |all: &[Affine3A]| all[k].transform_point3(end);
                    let phase = (was.stroke() + j.when).rem_euclid(1.0);
                    if phase < STAND * 0.95 {
                        // La mer défile sous lui : dans l'eau, la pale devrait reculer d'autant.
                        slips.push((tip(&after).z - tip(&before).z) * SIZE / (CRUISE * DT));
                        assert!(tip(&after).y < 0.06, "{name} : la pale est à {} de l'eau", tip(&after).y);
                    } else if (STAND + 0.2..0.8).contains(&phase) {
                        assert!(tip(&after).y > 0.07, "{name} : la pale traîne dans l'eau, {} à {phase}", tip(&after).y);
                    }
                }
            }
            let mean = slips.iter().sum::<f32>() / slips.len() as f32;
            assert!((-1.1..-0.9).contains(&mean), "navire {age} : la pale recule de {mean:.2} fois le chemin");
        }
    }

    #[test]
    fn hands_never_let_go() {
        let library = Library::default();
        for of in every() {
            let rig = joints(&library, of, false);
            let mut voyage = voyage(of);
            for k in 0..600 {
                voyage.go(
                    DT,
                    if k > 200 { CRUISE * DT } else { 0.0 },
                    if k % 200 > 150 { 0.6 } else { 0.0 },
                    k < 200,
                    k % 2 == 0,
                );
                let all = placed(&rig, &voyage);
                for (n, (name, j)) in rig.iter().enumerate() {
                    if !(matches!(j.way, Way::Reach | Way::Sheet) && j.much >= 0.0 && (j.much as usize) < n) {
                        continue;
                    }
                    let (on, held) = (j.much as usize, rig[n + 1..].iter().find(|(_, h)| h.way == Way::Hold).unwrap());
                    let to = all[on].transform_point3(held.1.at - rig[on].1.at);
                    let end = all[rig.iter().position(|r| std::ptr::eq(r, held)).unwrap()].translation;
                    assert!(to.distance(end.into()) < 2e-3, "{name} lâche prise de {} à l'image {k}", to.distance(end.into()));
                }
            }
        }
    }

    #[test]
    fn the_wheels_drive_the_rod_and_the_rod_the_beam() {
        let library = Library::default();
        let rig = joints(&library, (false, 3), false);
        let find = |way: Way| rig.iter().position(|(_, j)| j.way == way).unwrap();
        let (crank, rod, beam) = (find(Way::Crank), find(Way::Rod), find(Way::Beam));
        let end = rig[rod + 1..].iter().find(|(_, j)| j.way == Way::Hold).unwrap().1.at;
        let mut voyage = cruising(3);
        for _ in 0..200 {
            voyage.go(DT, CRUISE * DT, 0.0, false, true);
            let all = placed(&rig, &voyage);
            let at = |k: usize, p: Vec3| all[k].transform_point3(p - rig[k].1.at);
            // Un bout de la bielle est sur le maneton, l'autre sur le balancier.
            assert!(at(crank, rig[rod].1.at).distance(at(rod, rig[rod].1.at)) < 1e-3);
            assert!(at(rod, end).distance(at(beam, end)) < 1e-3);
        }
    }

    #[test]
    fn a_moored_ship_never_rubs_its_quay() {
        let library = Library::default();
        for age in 0..6 {
            let (ship, quay) = (joints(&library, (false, age), true), joints(&library, (true, age), true));
            let edge = |z: f32| if (-0.1..1.5).contains(&z) { -0.25 } else { f32::MAX };
            let still = Voyage::quay(age, 3);
            assert!(points(&library, &quay, &still).iter().all(|p| p.y > 0.3 || p.x > -0.36 || p.z < 0.0), "ponton {age}");
            let mut voyage = Voyage::new(age, 7);
            for k in 0..900 {
                voyage.go(DT, 0.0, 0.0, k > 300, false);
                if k < 120 || k % 60 != 0 {
                    continue;
                }
                let side = FORMS[age].berth;
                // Sous la rambarde, rien du navire ne passe le bord du ponton ; au-dessus, une vergue peut le survoler.
                let near = points(&library, &ship, &voyage).into_iter().map(|p| p + vec3(side.x, 0.0, side.y));
                let over = near.filter(|p| p.y < 0.6 && p.x > edge(p.z)).map(|p| p.x + 0.25).fold(0.0, f32::max);
                assert!(over == 0.0, "navire {age} : il mord le ponton de {over} à l'image {k}");
            }
        }
    }

    #[test]
    fn the_hold_empties_at_the_quay_and_fills_again() {
        let library = Library::default();
        for age in 0..6 {
            let rig = joints(&library, (false, age), false);
            let mut voyage = Voyage::new(age, 1);
            let aboard = |voyage: &Voyage| {
                let all = placed(&rig, voyage);
                rig.iter().zip(all).filter(|((_, j), at)| j.way == Way::Load && at.matrix3.x_axis.length() > 0.5).count()
            };
            let full = aboard(&voyage);
            assert!(full >= 2, "navire {age} : {full} caisses");
            let mut last = full;
            for _ in 0..(LADING / DT) as usize + 2 {
                voyage.go(DT, 0.0, 0.0, true, false);
                // L'une après l'autre, jamais toutes d'un coup.
                let now = aboard(&voyage);
                assert!(now <= last && last - now <= 1.max(full / 3), "navire {age} : de {last} à {now}");
                last = now;
            }
            assert_eq!(last, 0, "navire {age}");
            (0..(LADING / DT) as usize + 2).for_each(|_| voyage.go(DT, 0.0, 0.0, true, true));
            assert_eq!(aboard(&voyage), full);
        }
    }

    #[test]
    fn a_lost_ship_goes_all_the_way_down() {
        let library = Library::default();
        for age in 0..6 {
            let rig = joints(&library, (false, age), true);
            let mut voyage = cruising(age);
            voyage.founder();
            assert!(voyage.lost());
            while voyage.wreck < SUNK {
                voyage.sink(DT);
            }
            let top = points(&library, &rig, &voyage).iter().map(|p| p.y).fold(f32::MIN, f32::max);
            assert!(top < 0.0, "navire {age} : il dépasse encore de {top} quand on l'enlève");
        }
    }

    #[test]
    fn nothing_jumps_from_one_image_to_the_next() {
        let library = Library::default();
        for of in every() {
            let rig = joints(&library, of, false);
            let mut voyage = voyage(of);
            let mut last = placed(&rig, &voyage);
            for k in 0..1500 {
                // Il attend, part, tourne, freine, décharge, recharge, repart, et coule.
                let sails = (60..500).contains(&k) || k > 1100;
                let (gone, gap) = if sails && !of.0 { (CRUISE * DT, if k % 200 < 40 { 0.5 } else { 0.0 }) } else { (0.0, 0.0) };
                voyage.go(DT, gone, gap, (560..1000).contains(&k), !(560..800).contains(&k));
                if k > 1250 && !of.0 {
                    voyage.founder();
                    voyage.sink(DT);
                }
                let now = placed(&rig, &voyage);
                for ((name, j), (a, b)) in rig.iter().zip(last.iter().zip(&now)) {
                    assert!(b.is_finite(), "{name}");
                    // Un feu s'allume d'un coup, une hélice tourne trop vite pour qu'on la suive.
                    let turns = matches!(j.way, Way::Blink | Way::Screw);
                    let far =
                        [Vec3::ZERO, Vec3::Y * 0.1, Vec3::Z * 0.1].map(|p| a.transform_point3(p).distance(b.transform_point3(p)));
                    let far = far.into_iter().fold(0.0, f32::max);
                    assert!(far < 0.06 || turns, "{name} saute de {far} à l'image {k}");
                }
                last = now;
            }
        }
    }

    #[test]
    fn foam_stays_flat_and_fades_away() {
        let mut wake = Wake::new(Entity::PLACEHOLDER, 2);
        let mut voyage = cruising(2);
        let mut at = Transform::from_scale(Vec3::splat(SIZE));
        for _ in 0..600 {
            voyage.go(DT, CRUISE * DT, 0.0, false, true);
            at.translation.z += CRUISE * DT;
            wake.follow(DT, &voyage, &at);
        }
        let foam = wake.draw();
        assert!(foam.idx.len() / 3 < 900, "{}", foam.idx.len() / 3);
        assert!(foam.idx.iter().all(|k| (*k as usize) < foam.pos.len()));
        assert!(foam.pos.iter().all(|p| p.iter().all(|v| v.is_finite()) && (0.0..0.2).contains(&p[1])));
        // Le premier point est sous la poupe, le dernier loin derrière et tout effacé.
        assert!(foam.col.iter().any(|c| c[3] > 0.6));
        assert!(wake.crumbs.back().is_some_and(|c| c.age > CHURN * 0.9 && at.translation.z - c.at.y > CRUISE * CHURN * 0.8));
    }
}
