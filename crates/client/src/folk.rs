//! Les gens, assemblés comme dans Petit Peuple : un buste, des membres, une grosse tête, une coiffe, un outil. Vus d'en
//! haut, on les reconnaît à leur forme : le colon est rond, le chasseur pointu, le guerrier large derrière son bouclier.
//!
//! Chacun garde son visage et sa carrure d'une époque à l'autre ; sa tenue, sa coiffe, ses outils et ses armes changent. Au
//! bronze, ce sont `garb:warrior0@2`, `hat:warrior0@2`, `blade0@2`… : voir `tools/models/folk/`.

use std::borrow::Cow;
use std::f32::consts::{FRAC_PI_2, PI, TAU};

use bevy::prelude::*;
use sim::{Fame, Good, Kind};

use crate::look::library::{Library, Model};

/// La pose zéro est celle du repos ; viennent ensuite les images d'une foulée, puis celles d'un geste : on arme, on
/// frappe (le coup porte à la pose `1 + WALK + 5`), on revient.
pub const WALK: usize = 12;
pub const WORK: usize = 8;
/// Après la marche et le travail, ce que l'on fait quand on n'a rien à faire, chaque geste en autant d'images : appeler,
/// parler, écouter, rester assis ; puis l'instant où l'on s'assied, et la joie des jours de fête.
pub const LEISURE: usize = 8;
pub const WAVE: usize = 1 + WALK + WORK;
pub const TALK: usize = WAVE + LEISURE;
pub const HEED: usize = TALK + LEISURE;
pub const SIT: usize = HEED + LEISURE;
pub const SQUAT: usize = SIT + LEISURE;
pub const CHEER: usize = SQUAT + 1;
/// Une légende qui vient de se faire un nom brandit son arme : quatre images pour la lever, quatre pour la tenir haut. Puis
/// la pose de sa statue, une par exploit, et celle de qui se recueille devant.
pub const BRANDISH: usize = CHEER + LEISURE;
pub const HEROIC: usize = BRANDISH + LEISURE;
pub const BOWED: usize = HEROIC + 3;
/// Combien d'allures différentes par métier.
pub const LOOKS: usize = 4;

/// Les poses de qui est en selle : arrêté, en route, lancé la lance en avant, puis les images du coup, et à terre.
pub const SEATED: usize = 0;
pub const RIDING: usize = 1;
pub const COUCHED: usize = 2;
pub const THRUST: usize = 3;
pub const THROWN: usize = THRUST + WORK;
/// La lance brandie, et les poses de sa statue.
pub const LIFTED: usize = THROWN + 1;
pub const EQUESTRIAN: usize = LIFTED + LEISURE;

pub const SKINS: [u32; 4] = [0xffd9b8, 0xf3c29b, 0xd9a074, 0xa8744f];
const NECK: f32 = 0.25;
const SHOULDER: f32 = 0.2;
/// Où tombe la main, bras le long du corps, et jusqu'où elle peut aller : un bras de dessin s'étire un peu.
const HAND: Vec3 = Vec3::new(0.012, -0.172, 0.02);
const REACH: f32 = 0.25;

const BROWN: u32 = 0x5a3a22;
const BLACK: u32 = 0x2e2a28;
const HONEY: u32 = 0xc98a3a;
const BLOND: u32 = 0xe8c66a;
const RED: u32 = 0xa9482a;
const GREY: u32 = 0x9a9aa6;

/// Ce que la personne a en main, dans les bras ou sur l'épaule.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Gear {
    /// Ce que son métier porte d'habitude.
    Usual,
    Axe,
    Pick,
    Hoe,
    Hammer,
    Load(Good),
}

/// Quelqu'un : sa tenue, sa coiffe, son visage, sa carrure.
struct Someone {
    garb: &'static str,
    /// Prend la couleur de ses cheveux.
    hair: &'static [&'static str],
    hue: u32,
    /// Coiffe et traits du visage.
    face: &'static [&'static str],
    /// Dans son dos.
    back: &'static str,
    wide: f32,
    tall: f32,
}

const SETTLER: Someone =
    Someone { garb: "garb:apron", hair: &["hair0"], hue: BROWN, face: &["hat:sun"], back: "", wide: 1.0, tall: 1.0 };
const HUNTER: Someone = Someone { hair: &["fringe"], back: "javelins", wide: 0.95, ..SETTLER };
const WARRIOR: Someone = Someone { hair: &["mane"], back: "cape", wide: 1.18, tall: 1.05, ..SETTLER };

/// Une caravane ou un engin n'est pas quelqu'un, et un cavalier s'habille autrement : ils n'ont pas de ligne ici.
const CAST: [[Someone; LOOKS]; 3] = [
    [
        Someone { wide: 1.06, ..SETTLER },
        Someone {
            garb: "torso1",
            hair: &["fringe"],
            hue: RED,
            face: &["hat:kerchief", "lashes"],
            wide: 0.97,
            tall: 0.96,
            ..SETTLER
        },
        Someone { garb: "torso2", hair: &["mane", "beard"], hue: GREY, face: &["hat:bonnet"], wide: 1.1, tall: 0.94, ..SETTLER },
        Someone {
            garb: "garb:satchel",
            hair: &["hair0", "braids"],
            hue: BLACK,
            face: &["hat:sun", "lashes"],
            wide: 0.94,
            tall: 1.02,
            ..SETTLER
        },
    ],
    [
        Someone { garb: "garb:hunter0", hue: BROWN, face: &["hood:plain"], tall: 1.02, ..HUNTER },
        Someone {
            garb: "garb:hunter1",
            hair: &["fringe", "braids"],
            hue: BLACK,
            face: &["hood:wolf", "lashes", "paint"],
            back: "bow",
            tall: 0.98,
            ..HUNTER
        },
        Someone { garb: "garb:hunter1", hair: &["fringe", "beard"], hue: RED, face: &["hood:russet"], wide: 1.02, ..HUNTER },
        Someone {
            garb: "garb:hunter0",
            hair: &["fringe", "braids"],
            hue: BLOND,
            face: &["hood:fox", "lashes", "paint"],
            back: "bow",
            wide: 0.92,
            tall: 0.97,
        },
    ],
    [
        Someone { garb: "garb:warrior0", hair: &["mane", "beard", "brows"], hue: BROWN, face: &["helm0"], ..WARRIOR },
        Someone {
            garb: "garb:warrior1",
            hair: &["mane", "braids", "brows"],
            hue: HONEY,
            face: &["helm1", "lashes", "paint"],
            wide: 1.1,
            tall: 1.03,
            ..WARRIOR
        },
        Someone {
            garb: "garb:warrior0",
            hair: &["mane", "beard", "brows"],
            hue: RED,
            face: &["helm2"],
            wide: 1.26,
            tall: 1.02,
            ..WARRIOR
        },
        Someone {
            garb: "garb:warrior1",
            hair: &["mane", "brows"],
            hue: BLACK,
            face: &["helm3", "lashes", "paint"],
            wide: 1.14,
            tall: 1.06,
            ..WARRIOR
        },
    ],
];
/// L'arme du guerrier, selon son allure.
const ARMS: [&str; LOOKS] = ["sword", "broadaxe", "club", "sword"];

/// Ce que portent les colons à Noël, selon leur allure. Le dernier, un serre-tête, laisse voir les cheveux.
const FEAST: [&str; LOOKS] = ["noel:hat0", "noel:hat1", "noel:hat2", ANTLERS];
const ANTLERS: &str = "noel:hat3";

/// Le corps à un instant. Tout se lit dans le repère du buste : y monte, z va devant, et la droite est du côté des x
/// négatifs.
#[derive(Clone, Copy)]
struct Stance {
    /// Le buste : tourné vers sa gauche, penché en avant, incliné sur sa droite.
    trunk: Vec3,
    /// La tête, de même, par-dessus le buste.
    head: Vec3,
    /// De combien chaque jambe part en avant, et de combien son pied quitte le sol : la droite, puis la gauche.
    legs: Vec2,
    lift: Vec2,
    right: Vec3,
    left: Vec3,
    /// Où pointe le haut de l'outil, et de quel côté il frappe.
    tip: Vec3,
    edge: Vec3,
}

impl Stance {
    /// Debout, une hanche un peu relâchée.
    const REST: Self = Self {
        trunk: vec3(-0.06, 0.02, 0.0),
        head: vec3(0.12, 0.0, 0.05),
        legs: vec2(0.1, -0.08),
        lift: Vec2::ZERO,
        right: vec3(-0.172, 0.035, 0.035),
        left: vec3(0.172, 0.035, 0.03),
        tip: vec3(-0.3, 0.88, 0.28),
        edge: Vec3::Z,
    };

    fn to(self, other: Self, t: f32) -> Self {
        Self {
            trunk: self.trunk.lerp(other.trunk, t),
            head: self.head.lerp(other.head, t),
            legs: self.legs.lerp(other.legs, t),
            lift: self.lift.lerp(other.lift, t),
            right: self.right.lerp(other.right, t),
            left: self.left.lerp(other.left, t),
            tip: self.tip.lerp(other.tip, t),
            edge: self.edge.lerp(other.edge, t),
        }
    }
}

/// Prêt, armé, frappé : les trois moments d'un geste, et ce qui se passe entre eux. L'élan est lent, le coup part vite.
fn gesture([ready, armed, struck]: [Stance; 3], f: f32) -> Stance {
    let ease = |t: f32| t * t * (3.0 - 2.0 * t);
    match f {
        f if f < 0.3 => ready.to(armed, ease(f / 0.3)),
        f if f < 0.44 => ready.to(armed, 1.06),
        f if f < 0.6 => armed.to(struck, (f - 0.44) / 0.16),
        f if f < 0.7 => armed.to(struck, 1.05),
        f if f < 0.8 => armed.to(struck, 0.95),
        f => struck.to(ready, ease((f - 0.8) / 0.2)),
    }
}

/// Où en est un saut de joie, de 0 à 1 : à quelle hauteur sont les pieds.
fn leap(pose: usize) -> f32 {
    if !(CHEER..BRANDISH).contains(&pose) {
        0.0
    } else {
        (((pose - CHEER) % LEISURE) as f32 / LEISURE as f32 * TAU).sin().max(0.0)
    }
}

/// Les gestes de qui n'a rien à faire, à cet instant de leur boucle. `hold` : comment il se tient d'ordinaire.
fn idling(pose: usize, hold: Stance) -> Stance {
    let first = if pose < CHEER { WAVE } else { CHEER };
    let a = ((pose - first) % LEISURE) as f32 / LEISURE as f32 * TAU;
    let (s, c) = a.sin_cos();
    match pose {
        SQUAT => Stance {
            trunk: vec3(0.0, 0.42, 0.0),
            head: vec3(0.0, -0.3, 0.0),
            legs: vec2(1.05, 0.95),
            right: vec3(-0.2, 0.0, 0.1),
            ..hold
        },
        // La tête basse, les mains jointes.
        p if p >= BOWED => Stance {
            trunk: vec3(0.0, 0.14 + 0.02 * s, 0.0),
            head: vec3(0.0, 0.3 + 0.03 * s, 0.03),
            legs: vec2(0.03, -0.03),
            right: vec3(-0.045, 0.055, 0.19),
            left: vec3(0.045, 0.045, 0.19),
            ..hold
        },
        // Il plie les genoux, puis saute les deux bras en l'air.
        p if p >= CHEER => {
            let (up, dip) = (leap(p), (-s).max(0.0));
            Stance {
                trunk: vec3(0.1 * c, 0.2 * dip - 0.08 * up, 0.05 * c),
                head: vec3(-0.06 * c, -0.14 - 0.08 * up, 0.08 * c),
                legs: vec2(0.34 * up + 0.3 * dip, -0.3 * up + 0.3 * dip),
                right: vec3(-0.25 - 0.05 * up, 0.3 + 0.09 * up - 0.06 * dip, 0.06),
                left: vec3(0.25 + 0.05 * up, 0.3 + 0.09 * up - 0.06 * dip, 0.06),
                lift: Vec2::ZERO,
                ..hold
            }
        }
        // Le bras en l'air, à côté de la tête pour qu'on le voie, et un petit saut à chaque balancement.
        p if p < TALK => Stance {
            trunk: vec3(0.05 * s, -0.05, -0.09 * s),
            head: vec3(0.0, -0.12, -0.12 + 0.09 * s),
            right: vec3(-0.31 + 0.07 * s, 0.355 + 0.055 * s, 0.05),
            lift: Vec2::splat(-0.05 * c.max(0.0)),
            ..hold
        },
        p if p < HEED => Stance {
            trunk: vec3(0.09 * s, 0.05, 0.0),
            head: vec3(0.08 * s, 0.05 * (2.0 * a).sin(), 0.06 * c),
            right: vec3(-0.15 + 0.06 * s, 0.13 + 0.06 * (2.0 * a).cos(), 0.17),
            ..hold
        },
        // Il hoche la tête, deux fois, puis attend.
        p if p < SIT => {
            let nod = if a < PI { (2.0 * a).sin().abs() } else { 0.0 };
            Stance { trunk: vec3(-0.04, 0.03, 0.0), head: vec3(0.04 * s, 0.14 * nod - 0.02, 0.08), ..hold }
        }
        // Les jambes devant, appuyé sur une main, à regarder autour de soi.
        _ => Stance {
            trunk: vec3(0.06 * s, -0.2 + 0.015 * c, 0.05),
            head: vec3(0.45 * s, 0.14, 0.04),
            legs: vec2(1.42, 1.5 - 0.05 * c),
            lift: Vec2::ZERO,
            right: vec3(-0.22, -0.02, -0.1),
            left: vec3(0.1, 0.03, 0.18),
            ..hold
        },
    }
}

/// Comment on tient son arme, selon ce qu'elle est.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Grip {
    /// Dans la main droite, dressée.
    Hilt,
    /// Un arc, dans la gauche.
    Bow,
    /// Une arme à canon, dans la droite.
    Stock,
}

/// L'arme à bout de bras vers le ciel, les pieds bien plantés.
fn aloft(hold: Stance, grip: Grip) -> Stance {
    let up = Stance {
        trunk: vec3(-0.1, -0.13, 0.05),
        head: vec3(0.08, -0.16, 0.03),
        legs: vec2(-0.3, 0.32),
        right: vec3(-0.3, 0.385, 0.06),
        left: vec3(0.25, 0.12, 0.1),
        tip: vec3(-0.2, 1.0, 0.08),
        edge: Vec3::Z,
        ..hold
    };
    match grip {
        Grip::Hilt => up,
        Grip::Bow => Stance {
            right: vec3(-0.22, 0.04, 0.05),
            left: vec3(0.3, 0.385, 0.06),
            tip: vec3(0.16, 1.0, 0.06),
            edge: vec3(0.7, 0.0, 0.7),
            ..up
        },
        Grip::Stock => Stance { tip: vec3(-1.0, -0.1, 0.25), edge: vec3(-0.14, 1.0, 0.1), ..up },
    }
}

/// Il plie les genoux, se redresse d'un coup l'arme au ciel, et la secoue.
fn brandish(frame: usize, hold: Stance, up: Stance) -> Stance {
    let dip = Stance { trunk: vec3(-0.2, 0.3, 0.0), head: vec3(0.15, -0.05, 0.0), legs: vec2(0.36, -0.34), ..hold };
    match frame {
        0 => hold.to(dip, 0.6),
        1 => dip,
        2 => dip.to(up, 0.7),
        3 => dip.to(up, 1.07),
        k => {
            let s = (k as f32 * FRAC_PI_2).sin();
            Stance { trunk: up.trunk + vec3(0.03 * s, 0.0, 0.03 * s), tip: up.tip + vec3(0.1 * s, 0.0, 0.0), ..up }
        }
    }
}

/// L'outil tenu en travers du corps, à deux mains, prêt à servir.
const PORT: Stance = Stance {
    trunk: vec3(-0.1, 0.1, 0.0),
    head: vec3(0.08, 0.0, 0.0),
    legs: vec2(-0.15, 0.2),
    right: vec3(-0.12, 0.15, 0.18),
    left: vec3(0.02, 0.075, 0.15),
    tip: vec3(-0.75, 0.5, 0.25),
    ..Stance::REST
};
/// La hache part de derrière l'épaule et entre de côté dans le tronc.
const CHOP: [Stance; 3] = [
    PORT,
    Stance {
        trunk: vec3(-0.65, -0.06, 0.1),
        head: vec3(0.5, 0.02, 0.0),
        legs: vec2(-0.35, 0.35),
        right: vec3(-0.27, 0.3, 0.02),
        left: vec3(0.0, 0.22, 0.21),
        tip: vec3(-0.4, 0.85, -0.45),
        edge: vec3(0.3, 0.5, 0.8),
        ..PORT
    },
    Stance {
        trunk: vec3(0.42, 0.24, -0.08),
        head: vec3(-0.3, -0.06, 0.0),
        legs: vec2(0.42, -0.35),
        right: vec3(-0.01, 0.1, 0.23),
        left: vec3(0.05, 0.115, 0.14),
        tip: vec3(-0.4, 0.06, 0.9),
        edge: vec3(1.0, -0.35, 0.2),
        ..PORT
    },
];
/// Le pic monte au-dessus de la tête et retombe au pied de la roche.
const DIG: [Stance; 3] = [
    PORT,
    Stance {
        trunk: vec3(-0.28, -0.24, 0.08),
        head: vec3(0.2, 0.08, 0.0),
        legs: vec2(-0.3, 0.3),
        right: vec3(-0.27, 0.32, 0.04),
        left: vec3(0.08, 0.25, 0.2),
        tip: vec3(-0.2, 0.85, -0.5),
        edge: vec3(0.0, 0.5, 0.9),
        ..PORT
    },
    Stance {
        trunk: vec3(0.38, 0.5, 0.0),
        head: vec3(-0.25, -0.2, 0.0),
        legs: vec2(0.4, -0.42),
        right: vec3(-0.05, 0.06, 0.24),
        left: vec3(0.01, 0.085, 0.155),
        tip: vec3(-0.42, -0.2, 0.88),
        edge: vec3(0.0, -1.0, -0.2),
        ..PORT
    },
];
/// Le marteau, plus court, s'arrête à hauteur de charpente.
const POUND: [Stance; 3] = [
    PORT,
    Stance { trunk: vec3(-0.35, -0.14, 0.06), left: vec3(0.1, 0.22, 0.2), ..DIG[1] },
    Stance { trunk: vec3(0.36, 0.26, 0.0), head: vec3(-0.25, -0.1, 0.0), tip: vec3(-0.4, -0.02, 0.9), ..DIG[2] },
];
/// La houe se lève peu, mord la terre et tire à soi.
const TILL: [Stance; 3] = [
    Stance {
        trunk: vec3(0.3, 0.3, 0.0),
        head: vec3(-0.2, -0.05, 0.0),
        legs: vec2(0.2, -0.3),
        right: vec3(-0.09, 0.05, 0.19),
        left: vec3(0.0, 0.1, 0.155),
        tip: vec3(-0.4, -0.1, 0.8),
        edge: vec3(0.0, -1.0, 0.0),
        ..PORT
    },
    Stance {
        trunk: vec3(-0.12, 0.02, 0.05),
        head: vec3(0.05, 0.1, 0.0),
        legs: vec2(-0.1, 0.2),
        right: vec3(-0.21, 0.25, 0.14),
        left: vec3(0.0, 0.18, 0.21),
        tip: vec3(-0.25, 0.9, 0.1),
        edge: vec3(0.0, 0.0, 1.0),
        ..PORT
    },
    Stance {
        trunk: vec3(0.34, 0.46, 0.0),
        head: vec3(-0.25, -0.15, 0.0),
        legs: vec2(0.36, -0.38),
        right: vec3(-0.05, 0.07, 0.24),
        left: vec3(0.01, 0.11, 0.16),
        tip: vec3(-0.42, -0.22, 0.85),
        edge: vec3(0.0, -1.0, -0.2),
        ..PORT
    },
];
/// La main cueille au ras du sol et revient au panier.
const PLUCK: [Stance; 3] = [
    Stance {
        trunk: vec3(0.0, 0.24, 0.0),
        head: vec3(0.05, 0.05, 0.0),
        legs: vec2(0.12, -0.15),
        right: vec3(-0.12, 0.09, 0.19),
        left: vec3(0.15, 0.05, 0.14),
        ..Stance::REST
    },
    Stance {
        trunk: vec3(0.22, 0.1, 0.0),
        head: vec3(0.2, 0.12, 0.0),
        legs: vec2(0.05, -0.05),
        right: vec3(0.03, 0.1, 0.22),
        left: vec3(0.14, 0.06, 0.15),
        ..Stance::REST
    },
    Stance {
        trunk: vec3(0.28, 0.72, 0.0),
        head: vec3(-0.2, -0.3, 0.0),
        legs: vec2(0.4, -0.4),
        right: vec3(-0.13, 0.03, 0.2),
        left: vec3(0.2, 0.07, 0.06),
        ..Stance::REST
    },
];
/// La lance recule au-dessus de l'épaule, l'autre bras vise, et tout le corps la jette.
const HURL: [Stance; 3] = [
    Stance { right: vec3(-0.2, 0.09, 0.08), tip: vec3(-0.05, 0.9, 0.3), legs: vec2(-0.1, 0.2), ..Stance::REST },
    Stance {
        trunk: vec3(-0.4, -0.2, 0.12),
        head: vec3(0.38, 0.1, -0.06),
        legs: vec2(-0.5, 0.42),
        right: vec3(-0.32, 0.36, -0.06),
        left: vec3(0.05, 0.25, 0.22),
        tip: vec3(0.36, 0.4, 0.88),
        edge: Vec3::Y,
        ..Stance::REST
    },
    Stance {
        trunk: vec3(0.5, 0.42, -0.05),
        head: vec3(-0.4, -0.2, 0.0),
        legs: vec2(-0.55, 0.6),
        right: vec3(-0.06, 0.19, 0.25),
        left: vec3(0.22, 0.08, -0.1),
        tip: vec3(-0.3, 0.12, 0.95),
        edge: Vec3::Y,
        ..Stance::REST
    },
];
/// En garde derrière le bouclier, puis un grand coup de taille, de l'épaule droite au genou gauche.
const SLASH: [Stance; 3] = [
    GUARD,
    Stance {
        trunk: vec3(-0.6, -0.12, 0.1),
        head: vec3(0.5, 0.05, 0.0),
        legs: vec2(-0.42, 0.36),
        right: vec3(-0.31, 0.31, -0.02),
        left: vec3(0.17, 0.15, 0.2),
        tip: vec3(-0.35, 0.8, -0.45),
        edge: vec3(0.2, 0.5, 0.8),
        ..GUARD
    },
    Stance {
        trunk: vec3(0.55, 0.3, -0.1),
        head: vec3(-0.42, -0.12, 0.0),
        legs: vec2(0.58, -0.5),
        right: vec3(-0.02, 0.07, 0.24),
        left: vec3(0.27, 0.1, 0.03),
        tip: vec3(0.05, -0.28, 0.9),
        edge: vec3(0.8, -0.6, 0.0),
        ..GUARD
    },
];
/// L'arc : on se met de profil, on tire la corde à la joue, on lâche. L'arc est dans la main gauche.
const DRAW: [Stance; 3] = [
    Stance {
        trunk: vec3(-0.5, 0.04, 0.0),
        head: vec3(0.45, 0.0, 0.0),
        legs: vec2(-0.2, 0.22),
        right: vec3(-0.03, 0.13, 0.2),
        left: vec3(0.17, 0.12, 0.2),
        tip: vec3(0.35, 0.85, 0.1),
        edge: vec3(0.5, -0.1, 0.85),
        ..Stance::REST
    },
    Stance {
        trunk: vec3(-0.95, -0.06, 0.05),
        head: vec3(0.9, 0.02, 0.0),
        legs: vec2(-0.34, 0.34),
        right: vec3(-0.08, 0.22, 0.17),
        left: vec3(0.3, 0.22, 0.16),
        tip: vec3(-0.12, 1.0, 0.06),
        edge: vec3(0.81, 0.06, 0.58),
        ..Stance::REST
    },
    Stance {
        trunk: vec3(-1.02, -0.1, 0.05),
        head: vec3(0.96, 0.0, 0.0),
        legs: vec2(-0.34, 0.34),
        right: vec3(-0.24, 0.25, 0.05),
        left: vec3(0.31, 0.21, 0.17),
        tip: vec3(-0.05, 1.0, 0.1),
        edge: vec3(0.85, 0.02, 0.52),
        ..Stance::REST
    },
];
/// L'arbalète et le fusil : portés en travers, épaulés, et le recul au départ du coup.
const SHOULDERED: Stance = Stance {
    trunk: vec3(-0.12, 0.04, 0.0),
    head: vec3(0.12, 0.0, 0.0),
    legs: vec2(-0.12, 0.16),
    right: vec3(-0.14, 0.05, 0.17),
    left: vec3(0.07, 0.15, 0.2),
    tip: vec3(-0.45, 0.8, 0.3),
    edge: vec3(0.72, 0.5, 0.4),
    ..Stance::REST
};
const AIM: [Stance; 3] = [
    SHOULDERED,
    Stance {
        trunk: vec3(-0.42, 0.06, 0.0),
        head: vec3(0.4, 0.06, -0.08),
        legs: vec2(-0.36, 0.38),
        right: vec3(-0.09, 0.15, 0.17),
        left: vec3(0.12, 0.165, 0.24),
        tip: vec3(0.0, 1.0, -0.02),
        edge: vec3(0.41, 0.02, 0.91),
        ..SHOULDERED
    },
    Stance {
        trunk: vec3(-0.46, -0.1, 0.0),
        head: vec3(0.42, 0.1, -0.08),
        legs: vec2(-0.38, 0.4),
        right: vec3(-0.1, 0.17, 0.12),
        left: vec3(0.11, 0.2, 0.2),
        tip: vec3(-0.05, 1.0, -0.25),
        edge: vec3(0.42, 0.24, 0.88),
        ..SHOULDERED
    },
];
/// La lance debout contre l'étrier, une main aux rênes.
const MOUNTED: Stance = Stance {
    trunk: vec3(0.0, 0.04, 0.0),
    head: vec3(0.0, 0.0, 0.03),
    legs: Vec2::ZERO,
    right: vec3(-0.26, 0.08, 0.1),
    left: REINS,
    tip: vec3(-0.1, 0.98, 0.16),
    ..Stance::REST
};
/// En selle : on lève la lance au-dessus de l'épaule, puis tout le poids passe dedans. Elle reste à côté de la bête.
const LUNGE: [Stance; 3] = [
    Stance {
        trunk: vec3(-0.05, 0.16, 0.0),
        head: vec3(0.05, -0.1, 0.0),
        right: vec3(-0.29, 0.11, 0.08),
        tip: vec3(-0.06, 0.34, 0.95),
        edge: Vec3::Y,
        ..MOUNTED
    },
    Stance {
        trunk: vec3(-0.42, -0.12, 0.06),
        head: vec3(0.38, 0.12, 0.0),
        right: vec3(-0.29, 0.33, -0.03),
        tip: vec3(0.18, 0.02, 0.95),
        edge: Vec3::Y,
        ..MOUNTED
    },
    Stance {
        trunk: vec3(0.2, 0.34, -0.04),
        head: vec3(-0.18, -0.24, 0.0),
        right: vec3(-0.3, 0.3, 0.13),
        tip: vec3(-0.38, -0.05, 0.95),
        edge: Vec3::Y,
        ..MOUNTED
    },
];
/// Là où une main tient les rênes, devant qui est en selle.
const REINS: Vec3 = Vec3::new(0.05, 0.05, 0.2);
const GUARD: Stance = Stance {
    trunk: vec3(-0.14, 0.05, 0.0),
    head: vec3(0.14, 0.0, 0.0),
    legs: vec2(-0.16, 0.18),
    right: vec3(-0.26, 0.095, 0.11),
    left: vec3(0.215, 0.1, 0.13),
    tip: vec3(-0.42, 0.85, 0.2),
    edge: vec3(-0.75, 0.0, 0.65),
    ..Stance::REST
};

fn at(p: Vec3) -> Transform {
    Transform::from_translation(p)
}

fn turned(a: Vec3) -> Quat {
    Quat::from_rotation_y(a.x) * Quat::from_rotation_x(a.y) * Quat::from_rotation_z(a.z)
}

/// Tourne un objet : son y vers `tip`, et son z au mieux vers `edge`.
fn aim(tip: Vec3, edge: Vec3) -> Quat {
    let y = tip.normalize();
    let x = y.cross(edge).normalize();
    Quat::from_mat3(&Mat3::from_cols(x, y, x.cross(y)))
}

/// Tourne une arme de tir : son z, le canon, vers `edge`, et son y au mieux vers `tip`.
fn level(tip: Vec3, edge: Vec3) -> Quat {
    let z = edge.normalize();
    let x = tip.cross(z).normalize();
    Quat::from_mat3(&Mat3::from_cols(x, z.cross(x), z))
}

/// Un bras parti de l'épaule, qui se tend ou se ramasse pour que la main soit là où il faut.
fn arm(shoulder: Vec3, hand: Vec3, wide: f32) -> Transform {
    let way = hand - shoulder;
    let far = way.length().clamp(0.13, REACH) / HAND.length();
    let turn = Quat::from_rotation_arc(HAND.normalize(), way.normalize());
    at(shoulder).with_rotation(turn).with_scale(vec3(wide, far, wide))
}

/// À quelle hauteur la hanche doit être pour que le pied d'une jambe penchée de `a` touche le sol.
fn tread(a: f32, lift: f32) -> f32 {
    let (s, c) = a.sin_cos();
    0.218 * c + 0.02 * s.abs() + (0.034 * c).hypot(0.08 * s) - lift
}

/// Ce qui se porte dans les bras ; le reste se charge sur l'épaule, d'où on le voit de tous les côtés.
fn hugged(good: Good) -> bool {
    matches!(
        good,
        Good::Food
            | Good::Tools
            | Good::Metal
            | Good::Brick
            | Good::Coal
            | Good::Plastic
            | Good::Crystal
            | Good::Prism
            | Good::Uranium
    )
}

/// Ce qui est long se porte dans le sens de la marche.
fn long(good: Good) -> bool {
    matches!(good, Good::Wood | Good::Cloth | Good::Steel | Good::Oil)
}

/// Le modèle de ce que porte quelqu'un.
pub fn carried(good: Good) -> &'static str {
    match good {
        Good::Food => "carried:food",
        Good::Wood => "carried:wood",
        Good::Stone => "carried:stone",
        Good::Ore => "carried:ore",
        Good::Tools => "carried:tools",
        Good::Metal => "carried:metal",
        Good::Coin => "coin1",
        Good::Lore => "carried:lore",
        Good::Brick => "carried:brick",
        Good::Cloth => "carried:cloth",
        Good::Coal => "carried:coal",
        Good::Steel => "carried:steel",
        Good::Oil => "carried:oil",
        Good::Plastic => "carried:plastic",
        Good::Crystal => "carried:crystal",
        Good::Prism => "carried:prism",
        Good::Uranium => "carried:uranium",
    }
}

/// La foulée : les épaules répondent aux hanches, le poids passe d'un pied sur l'autre, la tête reste au calme.
fn stride(turn: f32, hold: Stance, busy: [bool; 2], heavy: bool) -> Stance {
    let (s, c) = turn.sin_cos();
    let wide = if heavy { 0.62 } else { 0.85 };
    let swing = |side: f32, s: f32| {
        let a = s * 0.95;
        vec3(side * 0.172, SHOULDER - 0.17 * a.cos(), 0.17 * a.sin() + 0.02)
    };
    let twist = s * if heavy { 0.12 } else { 0.26 };
    let lean = hold.trunk.y.max(0.02) + 0.1 + (2.0 * turn).cos() * 0.03;
    let bob = (2.0 * turn).sin() * 0.012;
    Stance {
        trunk: vec3(-twist, lean, c * -0.055),
        head: vec3(twist * 0.85, 0.02 - lean * 0.6 - (2.0 * turn).cos() * 0.03, c * 0.045),
        legs: vec2(s, -s) * wide,
        lift: vec2(c, -c).max(Vec2::ZERO) * 0.05,
        right: if busy[0] { hold.right + vec3(0.0, bob, -s * 0.035) } else { swing(-1.0, -s) },
        left: if busy[1] { hold.left + vec3(0.0, bob, s * 0.03) } else { swing(1.0, s) },
        tip: hold.tip + vec3(c * 0.04, 0.0, bob * 3.0),
        ..hold
    }
}

/// Quelqu'un à dessiner : son métier, l'époque de son équipement, son allure, et ce qu'il a en main.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub struct Role {
    pub kind: Kind,
    pub age: u8,
    pub look: usize,
    pub gear: Gear,
    /// C'est Noël : les colons ont mis leur bonnet.
    pub merry: bool,
    /// Une légende porte la parure de son exploit.
    pub fame: Option<Fame>,
}

/// Le nom des pièces d'un exploit.
pub fn deed(fame: Fame) -> &'static str {
    ["battle", "hunt", "trail"][fame as usize]
}

/// De combien une légende dépasse les autres.
const STATURE: f32 = 1.07;

impl Role {
    pub fn new(kind: Kind, age: u8, look: usize) -> Self {
        Self { kind, age, look, gear: Gear::Usual, merry: false, fame: None }
    }

    /// Une pièce de cette époque : `name`, puis son numéro si elle a deux formes.
    fn piece(self, name: &str) -> String {
        format!("{name}@{}", self.age + 1)
    }

    fn trade(self) -> &'static str {
        ["settler", "hunter", "warrior"][self.kind as usize]
    }

    /// Une pièce de son métier à l'âge de pierre, ou celle de son époque.
    fn part(self, first: &'static str, what: &str) -> Cow<'static, str> {
        if self.age == 0 { first.into() } else { self.piece(&format!("{what}:{}", self.trade())).into() }
    }

    /// Sa tenue, sa coiffe et ce qu'il a dans le dos. Il y a deux tenues et deux coiffes par époque, qui se croisent.
    fn dress(self, who: &'static Someone) -> [Cow<'static, str>; 3] {
        let [garb, hat, back] = self.usual(who);
        if let Some(fame) = self.fame {
            return [garb, self.piece(&format!("{}:hat", deed(fame))).into(), "".into()];
        }
        // Un chasseur et un guerrier gardent leur coiffe : c'est elle qui dit ce qu'ils sont.
        [garb, if self.merry && self.kind == Kind::Settler { FEAST[self.look % LOOKS].into() } else { hat }, back]
    }

    fn usual(self, who: &'static Someone) -> [Cow<'static, str>; 3] {
        if self.age == 0 {
            return [who.garb.into(), who.face[0].into(), who.back.into()];
        }
        let (trade, k) = (self.trade(), self.look % LOOKS);
        let back = if self.kind == Kind::Settler { "".into() } else { self.part("", "back") };
        [
            self.piece(&format!("garb:{trade}{}", k % 2)).into(),
            self.piece(&format!("hat:{trade}{}", k.div_ceil(2) % 2)).into(),
            back,
        ]
    }

    /// Ce qu'il a en main pour ce qu'il fait.
    fn tool(self) -> Cow<'static, str> {
        let k = self.look % LOOKS;
        // La plus belle arme va à qui s'en est le mieux servi.
        if let Some(own) = self.own() {
            return self.piece(own).into();
        }
        let (first, later) = match (self.gear, self.kind) {
            (Gear::Axe, _) => ("stone:axe", "axe"),
            (Gear::Pick, _) => ("stone:pick", "pick"),
            (Gear::Hoe, _) => ("stone:hoe", "hoe"),
            (Gear::Hammer, _) => ("stone:hammer", "hammer"),
            (Gear::Usual, Kind::Warrior) => (ARMS[k], ["blade0", "blade1"][k % 2]),
            (Gear::Usual, Kind::Hunter) => ("spear", "shot"),
            _ => return "".into(),
        };
        if self.age == 0 { first.into() } else { self.piece(later).into() }
    }

    /// L'arme faite pour cette légende, si son métier est celui de son exploit.
    fn own(self) -> Option<&'static str> {
        match (self.gear, self.kind, self.fame) {
            (Gear::Usual, Kind::Warrior, Some(Fame::Battle)) => Some("battle:blade"),
            (Gear::Usual, Kind::Hunter, Some(Fame::Hunt)) => Some("hunt:shot"),
            _ => None,
        }
    }

    /// Son arc, bandé.
    fn drawn(self) -> Cow<'static, str> {
        self.piece(if self.own().is_some() { "hunt:shot:drawn" } else { "shot:drawn" }).into()
    }

    fn shield(self) -> String {
        let k = self.look % LOOKS;
        if self.age == 0 { format!("shield{k}") } else { self.piece(&format!("shield{}", k.div_ceil(2) % 2)) }
    }
}

/// Ce que lance un tireur ou une tour de cette époque.
pub fn dart(age: u8) -> Cow<'static, str> {
    if age == 0 { "spear".into() } else { format!("dart@{}", age + 1).into() }
}

/// Ce que l'on assemble, et si c'est la version légère.
struct Cast<'a> {
    library: &'a Library,
    light: bool,
    all: Model,
}

impl Cast<'_> {
    fn put(&mut self, name: &str, at: Transform, dye: Option<u32>) {
        let name = if self.light { format!("{name}~") } else { name.to_string() };
        self.all.add(self.library.model(&name), at, dye);
    }

    /// Le buste, les bras et la tête, dans la tenue et la coiffe données ; et où sont ses mains, la droite puis la gauche.
    fn bust(&mut self, who: &Someone, age: u8, trunk: Transform, stance: &Stance, [garb, hat, sleeve]: [&str; 3]) -> [Vec3; 2] {
        self.put(garb, trunk * Transform::from_scale(vec3(who.wide, 1.0, who.wide)), None);
        let shoulder = vec3(0.125 * who.wide, SHOULDER, 0.0);
        let right = arm(shoulder * vec3(-1.0, 1.0, 1.0), stance.right, who.wide.sqrt());
        let left = arm(shoulder, stance.left, who.wide.sqrt());
        self.put(sleeve, trunk * right, None);
        self.put(sleeve, trunk * left, None);

        let head = trunk * at(vec3(0.0, NECK, 0.006)) * Transform::from_rotation(turned(stance.head));
        self.put("head", head, None);
        self.put(if self.light { "dots" } else { "eyes" }, head, None);
        self.put("mouth:smile", head, None);
        self.put(hat, head, None);
        // De loin, des cils ne se voient pas, et plus personne ne se peint les joues après le bronze.
        let light = self.light;
        let worn = |name: &&&str| (!light || **name != "lashes") && (age < 2 || **name != "paint");
        who.face[1..].iter().filter(worn).for_each(|name| self.put(name, head, None));
        // Les coiffes d'après couvrent tout le crâne : seules la nuque et les tempes dépassent.
        let covered = (age > 0 || hat.contains('@')) && hat != ANTLERS;
        let grown = |name: &'static str| if covered && matches!(name, "hair0" | "fringe") { "mane" } else { name };
        who.hair.iter().for_each(|name| self.put(grown(name), head, Some(who.hue)));
        [right, left].map(|arm| arm.transform_point(HAND))
    }

    /// La parure d'une légende : ce qu'elle a sur les épaules, et ce qui vole derrière elle. `blown` : de combien, et `floor`,
    /// ce que rien ne traverse, dans le repère où se dessine le corps. `cast` : sur une statue, l'écharpe est plus courte.
    fn adorn(&mut self, (fame, age): (Fame, u8), trunk: Transform, wide: f32, (blown, floor, cast): (f32, f32, bool)) {
        let [worn, flow] = ["worn", "flow"].map(|what| format!("{}:{what}@{}", deed(fame), age + 1));
        let girth = Transform::from_scale(vec3(wide, 1.0, wide));
        self.put(&worn, trunk * girth, None);
        // Celle d'un guerrier claque au vent, même quand il ne bouge pas : sa doublure claire se voit de loin, des deux côtés.
        let (blown, girth) = match fame {
            Fame::Battle => (blown + 0.5, Transform::from_scale(vec3(wide * 1.26, 1.2, wide * 1.12))),
            Fame::Trail if cast => (blown, Transform::from_scale(vec3(wide * 0.62, 1.0, wide * 0.62))),
            _ => (blown, girth),
        };
        let hung = |a: f32| trunk * at(vec3(0.0, 0.2, -0.135 * wide)).with_rotation(Quat::from_rotation_x(a)) * girth;
        // Une grande cape se couche sur le sol plutôt que d'y entrer.
        let cloth = self.library.model(&format!("{flow}~"));
        let clear = |a: f32| cloth.points().map(|p| hung(a).transform_point(p).y).fold(f32::MAX, f32::min) >= floor;
        let turn = (0..24).map(|k| blown + 0.06 * k as f32).find(|a| clear(*a)).unwrap_or(blown);
        self.put(&flow, hung(turn), None);
    }

    /// L'arme d'une légende : un peu plus grande que celle des autres, et ce qu'elle y a noué.
    fn prize(&mut self, fame: Fame, tool: &str, grip: Grip, hand: Transform) {
        self.put(tool, hand * Transform::from_scale(Vec3::splat(1.1)), None);
        let along = if grip == Grip::Stock { Quat::from_rotation_x(FRAC_PI_2) } else { Quat::IDENTITY };
        let far = if grip == Grip::Stock { 0.2 } else { 0.1 };
        self.put(&format!("{}:charm", deed(fame)), hand * Transform::from_rotation(along) * at(Vec3::Y * far), None);
    }
}

/// La statue de qui est en selle.
fn sculpted(fame: usize) -> Stance {
    match fame {
        0 => raised(),
        1 => Stance { head: vec3(0.3, 0.05, 0.0), ..LUNGE[1] },
        _ => Stance { head: vec3(0.2, -0.12, 0.0), left: vec3(0.2, 0.31, 0.2), ..MOUNTED },
    }
}

/// La lance au ciel, en selle.
fn raised() -> Stance {
    Stance {
        trunk: vec3(-0.12, -0.14, 0.05),
        head: vec3(0.1, -0.14, 0.03),
        right: vec3(-0.31, 0.375, 0.05),
        tip: vec3(-0.16, 1.0, 0.12),
        ..MOUNTED
    }
}

/// Comment se tient qui est en selle.
fn astride(pose: usize) -> Stance {
    match pose {
        p if p >= EQUESTRIAN => sculpted(p - EQUESTRIAN),
        p if p >= LIFTED => brandish(p - LIFTED, MOUNTED, raised()),
        SEATED => MOUNTED,
        RIDING => Stance { trunk: vec3(0.0, 0.13, 0.0), head: vec3(0.0, -0.08, 0.0), tip: vec3(-0.12, 0.8, 0.5), ..MOUNTED },
        COUCHED => Stance { trunk: vec3(-0.04, 0.26, 0.0), head: vec3(0.04, -0.2, 0.0), ..LUNGE[0] },
        THROWN => Stance { trunk: Vec3::ZERO, head: vec3(0.5, -0.1, 0.1), left: vec3(0.27, 0.16, 0.05), ..MOUNTED },
        p => gesture(LUNGE, (p - THRUST) as f32 / WORK as f32),
    }
}

/// La main qui tient les rênes, comptée depuis les hanches.
pub fn reins(pose: usize) -> Vec3 {
    let stance = astride(pose);
    let left = arm(vec3(0.125, SHOULDER, 0.0), stance.left, 1.0).transform_point(HAND);
    turned(stance.trunk) * left
}

/// Quelqu'un en selle, ses hanches à l'origine. `legs` : de combien chaque cuisse, puis chaque mollet, part vers le dehors et
/// vers l'avant, selon la largeur de la bête.
pub fn rider(
    library: &Library,
    (age, look, fame): (u8, usize, Option<Fame>),
    legs: [Vec2; 2],
    pose: usize,
    light: bool,
) -> Model {
    // Les visages des chasseurs, à leur carrure près : la selle, elle, ne change pas de taille.
    let who = &CAST[Kind::Hunter as usize][look % LOOKS];
    let who = &Someone { wide: 1.0, ..*who };
    let stance = astride(pose);
    let piece = |name: &str| format!("{name}@{}", age + 1);
    let mut cast = Cast { library, light, all: Model::default() };
    let body = Transform::from_scale(Vec3::splat(if fame.is_some() { 1.05 } else { 1.0 }));
    let trunk = body * Transform::from_rotation(turned(stance.trunk));
    let hat = fame.map_or_else(|| piece("hat:rider"), |fame| piece(&format!("{}:hat", deed(fame))));
    let sleeve = if age == 0 { "arm:bronze".into() } else { piece("arm:warrior") };
    let [right, _] = cast.bust(who, age, trunk, &stance, [&piece("garb:rider"), &hat, &sleeve]);
    for side in [-1.0, 1.0] {
        let bent = |v: Vec2| Quat::from_rotation_z(side * v.x) * Quat::from_rotation_x(-v.y);
        let thigh = body * at(vec3(side * 0.066, 0.0, 0.0)).with_rotation(bent(legs[0]));
        cast.put(&piece("thigh:rider"), thigh, None);
        let knee = at(thigh * vec3(0.0, -0.125, 0.0)) * body;
        cast.put(&piece("shin:rider"), knee.with_rotation(bent(legs[1])), None);
    }
    if pose != THROWN {
        let hand = trunk * at(right).with_rotation(aim(stance.tip, stance.edge));
        match fame {
            Some(fame) => cast.prize(fame, &piece("lance"), Grip::Hilt, hand),
            None => cast.put(&piece("lance"), hand, None),
        }
    }
    if let Some(fame) = fame {
        // Elle retombe sur la croupe, et ne va pas plus bas.
        cast.adorn((fame, age), trunk, 1.0, (0.1 + 0.6 * stance.trunk.y.max(0.0), RUMP, pose >= EQUESTRIAN));
        return cast.all;
    }
    // Ce qu'il a dans le dos vole un peu quand il se penche.
    let flown = Quat::from_rotation_x(0.1 + 0.6 * stance.trunk.y.max(0.0));
    cast.put(&piece("back:rider"), trunk * at(vec3(0.0, 0.2, -0.135)).with_rotation(flown), None);
    cast.all
}

/// La croupe d'une bête, comptée depuis les hanches de qui la monte.
const RUMP: f32 = 0.0;

/// Une rêne, de la main de qui est en selle au mors, dans le repère où l'on donne ces deux points.
pub fn rein(age: u8, hand: Vec3, bit: Vec3) -> (String, Transform) {
    let way = bit - hand;
    let turn = aim(way, vec3(0.0, 1.0, 0.01));
    (format!("rein@{}", age + 1), at(hand).with_rotation(turn).with_scale(vec3(1.0, way.length(), 1.0)))
}

/// Une personne au moment `pose` de sa marche ou de son geste. La tunique prend la couleur du joueur, la peau celle de
/// l'instance.
pub fn person(library: &Library, role: Role, pose: usize, light: bool) -> Model {
    let Role { kind, age, look, gear, fame, .. } = role;
    let who = &CAST[kind as usize][look % LOOKS];
    let load = if let Gear::Load(good) = gear { Some(good) } else { None };
    let fights = gear == Gear::Usual && kind == Kind::Warrior;
    let shoots = gear == Gear::Usual && kind == Kind::Hunter;
    // On lance un javelot, puis on bande un arc, puis on épaule.
    let (throws, bends, aims) = (shoots && age == 0, shoots && age == 1, shoots && age > 1);
    let gathers = gear == Gear::Usual && kind == Kind::Settler;
    let grip = if bends {
        Grip::Bow
    } else if aims {
        Grip::Stock
    } else {
        Grip::Hilt
    };
    let mut tool = role.tool();

    // Comment on se tient quand on ne fait rien.
    let hold = match load {
        Some(good) if hugged(good) => Stance {
            trunk: vec3(0.0, -0.06, 0.0),
            head: vec3(0.1, 0.06, 0.04),
            right: vec3(-0.125, 0.035, 0.2),
            left: vec3(0.125, 0.035, 0.2),
            ..Stance::REST
        },
        Some(_) => Stance {
            trunk: vec3(0.05, 0.08, -0.12),
            head: vec3(0.05, 0.0, 0.06),
            right: vec3(-0.27, 0.13, 0.05),
            left: vec3(0.2, 0.06, 0.05),
            ..Stance::REST
        },
        None if fights => GUARD,
        None if throws => Stance { right: vec3(-0.215, 0.09, 0.08), tip: vec3(-0.12, 1.0, 0.04), ..Stance::REST },
        None if bends => {
            Stance { left: vec3(0.215, 0.07, 0.11), tip: vec3(0.1, 0.95, 0.12), edge: vec3(0.85, 0.0, 0.5), ..Stance::REST }
        }
        None if aims => SHOULDERED,
        None if gathers => Stance { left: vec3(0.17, 0.05, 0.09), ..Stance::REST },
        None => Stance { right: vec3(-0.19, 0.05, 0.08), ..Stance::REST },
    };
    let mut thrown = false;
    let stance = match pose {
        0 => hold,
        p if p <= WALK => {
            let mut hold = hold;
            if throws {
                hold.tip = vec3(-0.14, 0.85, 0.62);
            } else if fights {
                hold.tip = vec3(-0.4, 0.75, 0.5);
            }
            let busy = [!gathers && !bends, fights || gathers || bends || aims || load.is_some_and(hugged)];
            stride((p - 1) as f32 / WALK as f32 * TAU, hold, busy, load.is_some())
        }
        p if (BRANDISH..HEROIC).contains(&p) => brandish(p - BRANDISH, hold, aloft(hold, grip)),
        p if (HEROIC..BOWED).contains(&p) => match p - HEROIC {
            0 => aloft(hold, grip),
            1 if bends => {
                tool = role.drawn();
                DRAW[1]
            }
            1 if aims => AIM[1],
            1 if throws => HURL[1],
            1 => SLASH[1],
            // Un bâton planté, et l'autre bras vers l'horizon.
            _ => {
                tool = "trail:staff".into();
                Stance {
                    trunk: vec3(0.06, 0.0, 0.0),
                    head: vec3(0.12, -0.12, 0.0),
                    legs: vec2(-0.3, 0.34),
                    right: vec3(-0.2, 0.12, 0.11),
                    left: vec3(0.2, 0.3, 0.2),
                    tip: vec3(-0.06, 1.0, 0.04),
                    edge: Vec3::Z,
                    ..Stance::REST
                }
            }
        },
        p if p >= WAVE => idling(p, hold),
        p => {
            let f = ((p - 1 - WALK) as f32 / WORK as f32).min(1.0);
            // La lance est partie avec le coup ; on en reprend une dans son dos.
            thrown = throws && (0.55..0.95).contains(&f);
            if bends && (0.1..0.56).contains(&f) {
                tool = role.drawn();
            }
            let moves = match gear {
                Gear::Axe => CHOP,
                Gear::Pick => DIG,
                Gear::Hammer => POUND,
                Gear::Hoe => TILL,
                Gear::Load(_) => {
                    let bent =
                        Stance { trunk: vec3(0.0, 0.62, 0.0), head: vec3(0.0, -0.25, 0.0), legs: vec2(0.35, -0.35), ..hold };
                    [hold, hold, bent]
                }
                Gear::Usual if fights => SLASH,
                Gear::Usual if throws => HURL,
                Gear::Usual if bends => DRAW,
                Gear::Usual if aims => AIM,
                Gear::Usual => PLUCK,
            };
            gesture(moves, f)
        }
    };

    let mut cast = Cast { library, light, all: Model::default() };
    let girth = Transform::from_scale(vec3(who.wide, 1.0, who.wide));
    let hip = tread(stance.legs.x, stance.lift.x).max(tread(stance.legs.y, stance.lift.y));
    // Penché en avant, on recule les hanches pour ne pas tomber.
    let stand = vec3(stance.trunk.z * -0.3, hip, -0.09 * stance.trunk.y);
    let tall = who.tall * if fame.is_some() { STATURE } else { 1.0 };
    let body = Transform::from_scale(Vec3::splat(tall)) * at(stand + Vec3::Y * 0.14 * leap(pose));
    let trunk = body * Transform::from_rotation(turned(stance.trunk));
    let [garb, hat, back] = role.dress(who);
    let sleeve = role.part(["arm", "arm:hide", "arm:bronze"][kind as usize], "arm");
    let [right, left] = cast.bust(who, age, trunk, &stance, [&garb, &hat, &sleeve]);
    let leg = role.part(["leg", "leg:fur", "leg:bronze"][kind as usize], "leg");
    for (side, angle, lift) in [(-1.0, stance.legs.x, stance.lift.x), (1.0, stance.legs.y, stance.lift.y)] {
        let joint = at(vec3(side * 0.066 * who.wide, lift, 0.0)).with_rotation(Quat::from_rotation_x(-angle));
        cast.put(&leg, body * joint * girth, None);
    }

    if !tool.is_empty() && !thrown {
        let (hand, turn) = match () {
            () if bends => (left, level(stance.tip, stance.edge)),
            () if aims => (right, level(stance.tip, stance.edge)),
            () => (right, aim(stance.tip, stance.edge)),
        };
        let held = trunk * at(hand).with_rotation(turn);
        match fame {
            Some(fame) if role.own().is_none() && gear == Gear::Usual && tool != "trail:staff" => {
                cast.prize(fame, &tool, grip, held)
            }
            _ => cast.put(&tool, held, None),
        }
    }
    let scouting = pose == HEROIC + Fame::Trail as usize;
    if fights && !scouting {
        cast.put(&role.shield(), trunk * at(left).with_rotation(aim(vec3(0.0, 1.0, -0.3), vec3(0.42, 0.3, 0.8))), None);
    }
    if gathers {
        // Le panier pend droit, même quand on se penche.
        let level = Quat::from_rotation_x(-stance.trunk.y);
        let basket = if age == 0 { "tool:basket".into() } else { role.piece("basket") };
        let (big, low) = (Vec3::splat(1.15), library.model(&basket).low());
        // Assis, on le pose à côté de soi.
        let set = Transform::from_xyz(0.3, -low * big.y, 0.1).with_scale(big);
        cast.put(&basket, if pose >= SIT { set } else { trunk * at(left).with_rotation(level).with_scale(big) }, None);
    }
    if let Some(fame) = fame {
        let blown = 0.06 + stance.trunk.y.max(0.0) * 0.6 + stance.legs.x.abs() * 0.24;
        cast.adorn((fame, age), trunk, who.wide, (blown, 0.02, scouting));
        return cast.all;
    }
    match load {
        Some(good) => {
            let name = carried(good);
            if hugged(good) {
                let rest = Quat::from_rotation_x(-stance.trunk.y * 0.6);
                cast.put(name, trunk * at(vec3(0.0, 0.01, 0.255)).with_rotation(rest).with_scale(Vec3::splat(1.1)), None);
            } else {
                let along = Quat::from_rotation_y(if long(good) { FRAC_PI_2 } else { 0.35 });
                let tilt = Quat::from_rotation_z(0.12) * along;
                cast.put(name, trunk * at(vec3(-0.3, 0.145, -0.1)).with_rotation(tilt).with_scale(Vec3::splat(1.15)), None);
            }
        }
        // Une cape vole ; ce qui la remplace à l'âge industriel est sanglé.
        None if kind == Kind::Warrior && age < 3 => {
            let flown = 0.1 + stance.trunk.y.max(0.0) * 0.7 + stance.legs.x.abs() * 0.22;
            cast.put(
                &back,
                trunk * at(vec3(0.0, 0.2, -0.135)).with_rotation(Quat::from_rotation_x(flown.min(FRAC_PI_2))) * girth,
                None,
            );
        }
        None if !back.is_empty() => cast.put(&back, trunk * at(vec3(0.0, 0.12, -0.165)), None),
        None => {}
    }
    cast.all
}

#[cfg(test)]
mod tests {
    use sim::AGES;

    use super::*;

    /// Six cents personnes à l'écran : chacune doit rester légère.
    #[test]
    fn nobody_is_too_heavy() {
        let library = Library::default();
        let weigh = |m: Model| m.mesh().indices().map_or(0, |i| i.len() / 3);
        // La monnaie ne voyage qu'en caravane.
        let loads = Good::ALL.into_iter().filter(|g| *g != Good::Coin).map(Gear::Load);
        let all = [Gear::Usual, Gear::Axe, Gear::Pick, Gear::Hoe, Gear::Hammer].into_iter().chain(loads);
        let folk = [Kind::Settler, Kind::Hunter, Kind::Warrior];
        let folk = folk.into_iter().flat_map(|k| (0..AGES as u8).flat_map(move |a| (0..LOOKS).map(move |l| Role::new(k, a, l))));
        for role in all.flat_map(|gear| folk.clone().map(move |role| Role { gear, ..role })) {
            // Au repos, rien ne manque : ni l'arme lancée, ni ce qu'on porte.
            for (light, most) in [(false, 9000), (true, 2600)] {
                let count = weigh(person(&library, role, 0, light));
                assert!(count <= most, "{role:?} : {count} triangles");
            }
        }
        // Personne ne s'enfonce dans le sol, ni ne flotte.
        for pose in WAVE..CHEER + LEISURE {
            for age in 0..AGES as u8 {
                let low = person(&library, Role::new(Kind::Settler, age, 0), pose, false).low();
                assert!((-0.06..0.07).contains(&low), "geste {pose}, époque {age} : {low}");
                assert!(pose < CHEER || (0.0..0.15).contains(&leap(pose)) || leap(pose) > 0.7);
            }
        }
        assert!((0..AGES as u8).all(|age| library.has(&dart(age))));
        assert!(library.has("shot:drawn@2"));
    }

    /// Trois exploits, six époques, trois métiers : chaque parure est là, de près comme de loin, et tient dans tous les gestes.
    #[test]
    fn legends_have_everything_they_wear() {
        let library = Library::default();
        let (mut pieces, mut people) = (0, 0);
        for (fame, age) in Fame::ALL.into_iter().flat_map(|fame| (0..AGES as u8).map(move |age| (fame, age))) {
            for far in ["", "~"] {
                for what in ["hat", "worn", "flow"] {
                    let name = format!("{}:{what}@{}{far}", deed(fame), age + 1);
                    assert!(library.has(&name), "{name} manque");
                    pieces += 1;
                }
            }
            for kind in [Kind::Hunter, Kind::Warrior] {
                let role = Role { fame: Some(fame), ..Role::new(kind, age, 0) };
                for (light, most) in [(false, 13_500), (true, 3700)] {
                    let count = person(&library, role, 0, light).faces().count();
                    assert!((200..=most).contains(&count), "{role:?} : {count} triangles");
                }
                let plain = Role { fame: None, ..role };
                for pose in 0..BOWED + LEISURE {
                    // Ni la cape ni les pans ne passent sous terre. Son arme y entre un peu, comme celle des autres, le temps
                    // d'un coup ou quand il s'assied.
                    let [low, usual] = [role, plain].map(|role| person(&library, role, pose, true).low());
                    let lowered = (WALK + 1..=WALK + WORK).contains(&pose) || (SIT..CHEER).contains(&pose);
                    let most = if lowered { 0.17 } else { 0.05 };
                    assert!(low > usual.min(0.0) - most, "{role:?}, geste {pose} : {low} au lieu de {usual}");
                    people += 1;
                }
            }
            let legs = [vec2(1.0, 0.4), vec2(0.7, -0.1)];
            for pose in 0..EQUESTRIAN + Fame::ALL.len() {
                let count = rider(&library, (age, 0, Some(fame)), legs, pose, true).faces().count();
                assert!((200..4200).contains(&count), "{fame:?} en selle, époque {age}, geste {pose} : {count}");
                people += 1;
            }
        }
        assert_eq!(pieces, 3 * 6 * 3 * 2);
        assert_eq!(people, 3 * 6 * (2 * (BOWED + LEISURE) + EQUESTRIAN + 3));
    }
}
