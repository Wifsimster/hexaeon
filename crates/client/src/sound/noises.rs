//! Les bruitages, un par un : du bois, de la corde, de la terre, jamais rien de criard.

use std::f32::consts::PI;

use sim::Biome;

use super::Bus;
use super::synth::{Clip, Dice, RATE, Wave, breath, hz, knock, ping, swell, tune};
use crate::relief::smooth;
use Wave::{Reed, Sine, Tri};

/// Ce que le jeu fait entendre. Pour jouer un bruit : `Sound::play`.
// La partie branchera les siens au fur et à mesure : ordres, chantiers, combats, victoire.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Noise {
    /// Un bouton.
    Click,
    /// Un curseur.
    Tick,
    /// Ce n'est pas possible.
    Refused,
    /// Un ordre est donné.
    Order,
    /// Un bâtiment est posé, puis fini.
    Placed,
    Built,
    /// Quelqu'un sort du foyer.
    Ready,
    /// Un coup porte, quelqu'un tombe.
    Hit,
    Fall,
    /// On nous attaque.
    Alert,
    Victory,
    Defeat,
    /// L'hiver approche, ou s'en va.
    Season,
    /// On nous paie.
    Coin,
    /// Le volcan gronde, puis ses bombes éclatent.
    Rumble,
    Blast,
    /// La mer monte ou se retire.
    Surf,
    /// Un nouvel âge commence.
    Epoch,
    /// On vient de comprendre quelque chose.
    Idea,
    /// Une corde qui claque, un carreau, un coup de fusil, une carabine, un rayon.
    Arrow,
    Bolt,
    Shot,
    Rifle,
    Beam,
    /// Le fer sur le fer, puis une lame de lumière.
    Clash,
    Zap,
    /// Les engins : une charpente qui fouette, un canon, une fusée, un grand rayon, et le bois du bélier contre un mur.
    Heave,
    Cannon,
    Rocket,
    Lance,
    Ram,
    /// Les grelots d'un traîneau.
    Bells,
    /// Un bâtiment s'écroule : en bois, puis en pierre.
    Collapse,
    Rubble,
    /// Un autre change d'âge ; on nous propose une route ; notre Merveille s'ouvre dans une minute ; la leur est tombée.
    Rival,
    Offer,
    Soon,
    Triumph,
    /// Les géants : le souffle de celui qui dort, la terre qui gronde quand il remue, son pas, son coup, puis leurs cris.
    Slumber,
    Stir,
    Tread,
    Slam,
    Bison,
    Stag,
    Turtle,
    Bear,
    Salamander,
    Crab,
    /// L'un des nôtres se fait un nom ; une légende est tombée.
    Famed,
    Mourned,
    /// Un barrage cède : la rivière revient d'un coup.
    Burst,
}

/// Une très grosse gorge : `rate(u)` battements par seconde, jamais tout à fait réguliers, de force `shape(u)`. Lents, on
/// les compte ; plus vite, c'est une voix.
fn throat(seconds: f32, seed: u32, rate: impl Fn(f32) -> f32, shape: impl Fn(f32) -> f32) -> Vec<f32> {
    let (n, mut dice) = ((seconds * RATE) as usize, Dice::new(seed + 900));
    let (mut p, mut was, mut stray, mut loud) = (0.0_f32, 0.0, 1.0, 1.0);
    (0..n)
        .map(|k| {
            let u = k as f32 / n as f32;
            p += rate(u) * stray / RATE;
            if p >= 1.0 {
                (p, stray, loud) = (p - 1.0, dice.range(0.93, 1.07), dice.range(0.6, 1.0));
            }
            // Elle s'ouvre peu à peu, et se ferme d'un coup.
            let gap = if p < 0.55 { 0.5 - 0.5 * (PI * p / 0.55).cos() } else { (1.0 - (p - 0.55) / 0.12).max(0.0) };
            let push = gap - was + (dice.next() - 0.5) * 0.05 * gap;
            was = gap;
            push * loud * shape(u)
        })
        .collect()
}

impl Noise {
    pub const ALL: [Self; 51] = [
        Self::Click,
        Self::Tick,
        Self::Refused,
        Self::Order,
        Self::Placed,
        Self::Built,
        Self::Ready,
        Self::Hit,
        Self::Fall,
        Self::Alert,
        Self::Victory,
        Self::Defeat,
        Self::Season,
        Self::Coin,
        Self::Rumble,
        Self::Blast,
        Self::Surf,
        Self::Epoch,
        Self::Idea,
        Self::Arrow,
        Self::Bolt,
        Self::Shot,
        Self::Rifle,
        Self::Beam,
        Self::Clash,
        Self::Zap,
        Self::Heave,
        Self::Cannon,
        Self::Rocket,
        Self::Lance,
        Self::Ram,
        Self::Bells,
        Self::Collapse,
        Self::Rubble,
        Self::Rival,
        Self::Offer,
        Self::Soon,
        Self::Triumph,
        Self::Slumber,
        Self::Stir,
        Self::Tread,
        Self::Slam,
        Self::Bison,
        Self::Stag,
        Self::Turtle,
        Self::Bear,
        Self::Salamander,
        Self::Crab,
        Self::Famed,
        Self::Mourned,
        Self::Burst,
    ];

    /// Le cri d'un géant qui s'éveille.
    pub fn roar(ground: Biome) -> Self {
        match ground {
            Biome::Meadow => Self::Bison,
            Biome::Forest => Self::Stag,
            Biome::Marsh => Self::Turtle,
            Biome::Mountain => Self::Bear,
            Biome::Volcano => Self::Salamander,
            Biome::Coast => Self::Crab,
        }
    }

    /// Ce que fait une arme de cette époque quand on tire.
    pub fn shot(age: u8, heavy: bool) -> Self {
        if heavy {
            return [Self::Ram, Self::Ram, Self::Heave, Self::Cannon, Self::Rocket, Self::Lance][usize::from(age)];
        }
        [Self::Arrow, Self::Arrow, Self::Bolt, Self::Shot, Self::Rifle, Self::Beam][usize::from(age)]
    }

    /// Ce que fait le coup d'un guerrier de cette époque.
    pub fn blow(age: u8) -> Self {
        [Self::Hit, Self::Clash, Self::Clash, Self::Clash, Self::Hit, Self::Zap][usize::from(age)]
    }

    pub fn bus(self) -> Bus {
        if matches!(self, Self::Click | Self::Tick | Self::Refused) { Bus::Clicks } else { Bus::Effects }
    }

    /// Les coups d'une bataille, qui se partagent les voix : voir `Door`.
    pub fn fights(self) -> bool {
        matches!(
            self,
            Self::Hit
                | Self::Fall
                | Self::Arrow
                | Self::Bolt
                | Self::Shot
                | Self::Rifle
                | Self::Beam
                | Self::Clash
                | Self::Zap
                | Self::Heave
                | Self::Cannon
                | Self::Rocket
                | Self::Lance
                | Self::Ram
                | Self::Blast
        )
    }

    /// Pendant ceux-là, le reste du monde baisse la voix.
    pub fn urgent(self) -> bool {
        matches!(self, Self::Alert | Self::Epoch | Self::Victory | Self::Defeat | Self::Soon | Self::Triumph)
    }

    /// La force entendue, en décibels : voir `heard`. Ce qui se répète reste bas, ce qui change la partie passe devant.
    pub fn force(self) -> f32 {
        match self {
            Self::Click | Self::Tick => -36.0,
            Self::Rumble | Self::Stir | Self::Slumber => -35.0,
            Self::Fall | Self::Placed | Self::Tread => -33.0,
            Self::Hit | Self::Arrow => -32.0,
            Self::Bolt | Self::Beam | Self::Zap | Self::Shot | Self::Rifle | Self::Refused | Self::Bells => -31.0,
            Self::Clash | Self::Ram => -30.0,
            Self::Heave | Self::Coin => -29.0,
            Self::Order | Self::Cannon | Self::Blast | Self::Slam => -28.0,
            Self::Rocket | Self::Lance => -27.0,
            Self::Ready | Self::Rival | Self::Offer | Self::Collapse | Self::Rubble => -26.0,
            Self::Season | Self::Surf | Self::Built => -25.0,
            Self::Bison | Self::Stag | Self::Turtle | Self::Bear | Self::Salamander | Self::Crab => -25.0,
            Self::Idea | Self::Mourned | Self::Burst => -24.0,
            Self::Famed => -23.0,
            Self::Soon | Self::Triumph | Self::Defeat => -22.0,
            Self::Epoch | Self::Victory => -21.0,
            Self::Alert => -20.0,
        }
    }

    /// Ceux que l'on entend sans cesse ont plusieurs prises : deux fois la même de suite sonne faux.
    pub fn takes(self) -> Vec<Vec<f32>> {
        let count = match self {
            Self::Click | Self::Order | Self::Placed | Self::Coin | Self::Blast => 3,
            Self::Hit | Self::Fall | Self::Arrow | Self::Bolt | Self::Shot | Self::Rifle | Self::Beam => 4,
            Self::Clash | Self::Zap => 4,
            Self::Heave | Self::Cannon | Self::Rocket | Self::Lance | Self::Ram | Self::Collapse | Self::Rubble => 3,
            Self::Tread | Self::Slumber => 4,
            Self::Stir | Self::Slam => 3,
            _ => 1,
        };
        (0..count).map(|take| self.make(take).data).collect()
    }

    pub fn make(self, take: u32) -> Clip {
        let c = |seconds: f32| Clip::new(seconds, self as u32 * 31 + take * 7 + 5);
        // Un peu plus grave ou plus aigu d'une prise à l'autre.
        let k = [1.0, 1.06, 0.945, 1.025][take as usize % 4];
        let flat = |f: f32| move |_: f32| f * k;
        let slide = |a: f32, b: f32| move |u: f32| k * a * (b / a).powf(u);
        let up = 12.0 * f32::log2(k);
        let mut clip = match self {
            Self::Click => c(0.09)
                .tone((0.0, 0.05), 1.0, Tri, slide(620.0, 430.0), ping)
                .tone((0.0, 0.03), 0.35, Sine, flat(1650.0), ping)
                .hiss((0.0, 0.01), 0.7, |_| (2300.0, 1.4), ping),
            Self::Tick => {
                c(0.05).tone((0.0, 0.03), 1.0, Sine, flat(1150.0), ping).hiss((0.0, 0.006), 0.5, |_| (3000.0, 1.5), ping)
            }
            // Deux petits coups sourds, le second plus bas : non.
            Self::Refused => c(0.4)
                .tone((0.0, 0.12), 1.0, Tri, slide(215.0, 175.0), ping)
                .tone((0.13, 0.2), 1.0, Tri, slide(165.0, 128.0), ping)
                .hiss((0.0, 0.03), 0.4, |_| (600.0, 1.0), ping)
                .hiss((0.13, 0.03), 0.4, |_| (480.0, 1.0), ping),
            Self::Order => c(0.7).wood(0.0, 0.7, 74.0 + up).wood(0.075, 1.0, 81.0 + up).room(0.12, 0.5),
            // Une poutre que l'on pose, et la terre qui se tasse.
            Self::Placed => c(0.62)
                .tone((0.0, 0.3), 1.2, Sine, slide(125.0, 46.0), ping)
                .hiss((0.0, 0.09), 0.9, |_| (430.0, 0.9), ping)
                .tone((0.0, 0.07), 0.45, Tri, slide(300.0, 210.0), ping)
                .grains((0.03, 0.3), 0.32, 22, 0.022, (500.0, 1900.0))
                .room(0.12, 0.4),
            // Un dernier coup de maillet, puis trois notes qui montent.
            Self::Built => {
                let mut b =
                    c(2.0).tone((0.0, 0.16), 0.8, Sine, slide(170.0, 70.0), ping).hiss((0.0, 0.03), 0.6, |_| (900.0, 1.0), ping);
                for (at, note) in [(0.12, 67.0), (0.25, 71.0), (0.38, 74.0)] {
                    b = b.wood(at, 0.7, note).pluck((at, 1.3), 0.45, note, 0.35);
                }
                b.room(0.28, 1.1)
            }
            // Trois gouttes de givre.
            Self::Season => {
                let mut s = c(2.6);
                for (at, note) in [(0.01, 83.0), (0.25, 78.0), (0.51, 76.0)] {
                    s = s.pluck((at, 1.7), 0.5, note, 0.3).tone((at, 1.1), 0.12, Sine, move |_| hz(note + 12.0), ping);
                }
                s.room(0.4, 1.6)
            }
            // Un appel de flûte : quelqu'un arrive.
            Self::Ready => {
                let mut r = c(1.3);
                for (at, long, note) in [(0.0, 0.17, 74.0), (0.16, 0.5, 79.0)] {
                    let f = hz(note);
                    r = r
                        .tone((at, long), 0.8, Sine, move |u| f * (1.0 + 0.004 * (u * long * 34.0).sin()), breath)
                        .tone((at, long), 0.16, Sine, move |_| f * 2.0, breath)
                        .hiss((at, long), 0.22, move |_| (f * 2.0, 3.0), breath);
                }
                r.room(0.32, 1.0)
            }
            Self::Hit => c(0.24)
                .hiss((0.0, 0.035), 1.0, move |_| (1250.0 * k, 0.9), ping)
                .tone((0.0, 0.1), 0.9, Tri, slide(330.0, 150.0), ping)
                .tone((0.0, 0.15), 0.7, Sine, slide(165.0, 62.0), ping)
                .grains((0.01, 0.07), 0.4, 6, 0.014, (900.0, 2600.0)),
            // La corde fouette, et le trait siffle en s'en allant.
            Self::Arrow => c(0.34)
                .tone((0.0, 0.09), 0.8, Tri, slide(190.0, 120.0), ping)
                .hiss((0.0, 0.012), 0.7, |_| (1500.0, 1.0), ping)
                .hiss((0.02, 0.26), 0.8, move |u| (1900.0 * k * (1.0 - 0.5 * u), 1.4), |u| swell(u.sqrt()) * (1.0 - u))
                .dark(4200.0),
            // La noix se libère d'un coup sec, l'arc d'acier vibre.
            Self::Bolt => c(0.36)
                .tone((0.0, 0.06), 1.0, Tri, slide(430.0, 240.0), ping)
                .tone((0.0, 0.14), 0.18, Sine, flat(1720.0), ping)
                .hiss((0.0, 0.014), 1.0, |_| (1900.0, 0.9), ping)
                .hiss((0.02, 0.18), 0.6, move |u| (2300.0 * k * (1.0 - 0.5 * u), 1.4), |u| swell(u.sqrt()) * (1.0 - u))
                .dark(4600.0),
            // La poudre : un claquement large, un coup dans la poitrine, et la plaine qui répond.
            Self::Shot => c(1.0)
                .hiss((0.0, 0.05), 1.7, move |u| (1500.0 * k * (1.0 - 0.5 * u), 0.6), ping)
                .tone((0.0, 0.2), 1.1, Sine, slide(170.0, 48.0), ping)
                .hiss((0.03, 0.4), 0.4, |u| (560.0 - 300.0 * u, 0.7), ping)
                .dark(3600.0)
                .room(0.25, 0.9),
            // Plus sec, plus court : la culasse claque juste après.
            Self::Rifle => c(0.6)
                .hiss((0.0, 0.03), 1.7, move |u| (2300.0 * k * (1.0 - 0.4 * u), 0.7), ping)
                .tone((0.0, 0.09), 1.0, Sine, slide(230.0, 70.0), ping)
                .hiss((0.02, 0.16), 0.35, |u| (900.0 - 400.0 * u, 0.8), ping)
                .tone((0.1, 0.04), 0.16, Tri, flat(1350.0), ping)
                .dark(4400.0)
                .room(0.16, 0.5),
            // Une note qui tombe, ronde : de la lumière, pas de la poudre.
            Self::Beam => c(0.5)
                .tone((0.0, 0.2), 0.8, Tri, slide(1450.0, 330.0), ping)
                .tone((0.0, 0.14), 0.4, Sine, slide(2300.0, 700.0), ping)
                .tone((0.0, 0.22), 0.5, Sine, slide(210.0, 90.0), ping)
                .hiss((0.0, 0.06), 0.25, |_| (3000.0, 1.2), ping)
                .dark(4200.0)
                .room(0.2, 0.5),
            Self::Clash => c(0.55)
                .hiss((0.0, 0.012), 1.1, |_| (2600.0, 0.8), ping)
                .tone((0.0, 0.42), 0.4, Sine, flat(1240.0), ping)
                .tone((0.0, 0.3), 0.34, Sine, flat(2085.0), ping)
                .tone((0.0, 0.2), 0.24, Sine, flat(3370.0), ping)
                .tone((0.03, 0.2), 0.2, Sine, flat(1590.0), ping)
                .tone((0.0, 0.08), 0.8, Tri, slide(300.0, 150.0), ping)
                .dark(5000.0),
            // Un grésillement qui mord, puis se tait.
            Self::Zap => c(0.4)
                .tone((0.0, 0.2), 0.6, Reed, move |u| k * (150.0 + 40.0 * (u * 41.0).sin()), ping)
                .tone((0.0, 0.16), 0.5, Tri, slide(900.0, 260.0), ping)
                .grains((0.0, 0.22), 0.7, 26, 0.007, (1600.0, 4200.0))
                .tone((0.0, 0.12), 0.6, Sine, slide(180.0, 70.0), ping)
                .dark(4600.0),
            // Le contrepoids tombe, le bois gémit, la fronde siffle.
            Self::Heave => c(1.1)
                .tone((0.0, 0.3), 0.35, Reed, slide(96.0, 150.0), swell)
                .hiss((0.1, 0.36), 0.8, move |u| (500.0 * k + 1300.0 * u, 1.2), |u| swell(u) * u)
                .tone((0.36, 0.3), 1.2, Sine, slide(120.0, 44.0), ping)
                .hiss((0.36, 0.08), 0.8, |_| (420.0, 0.9), ping)
                .grains((0.38, 0.4), 0.3, 18, 0.03, (300.0, 1200.0))
                .dark(3000.0)
                .room(0.2, 0.7),
            // Un coup sourd qui roule sur la plaine, et la vapeur qui s'échappe.
            Self::Cannon => c(1.6)
                .hiss((0.0, 0.07), 1.5, move |u| (900.0 * k * (1.0 - 0.6 * u), 0.6), ping)
                .tone((0.0, 0.45), 1.4, Sine, slide(130.0, 36.0), ping)
                .hiss((0.04, 0.8), 0.45, |u| (330.0 - 160.0 * u, 0.7), ping)
                .hiss((0.2, 0.7), 0.16, |u| (3200.0 - 900.0 * u, 0.8), swell)
                .dark(3600.0)
                .room(0.3, 1.3),
            // Trois départs qui se suivent, comme trois fusées.
            Self::Rocket => {
                let mut r = c(1.5);
                for (k, at) in [0.0, 0.12, 0.24].into_iter().enumerate() {
                    let high = 1500.0 - 160.0 * k as f32;
                    r = r
                        .hiss((at, 0.05), 0.8, |_| (700.0, 0.8), ping)
                        .hiss((at, 0.8), 0.7, move |u| (high * (1.0 - 0.55 * u), 0.8), |u| (1.0 - u) * swell(u.sqrt()))
                        .tone((at, 0.25), 0.5, Sine, slide(150.0, 60.0), ping);
                }
                r.dark(3800.0).room(0.22, 0.9)
            }
            Self::Lance => c(0.9)
                .tone((0.0, 0.4), 0.7, Tri, slide(980.0, 190.0), ping)
                .tone((0.0, 0.5), 0.8, Sine, slide(150.0, 58.0), ping)
                .tone((0.0, 0.3), 0.25, Sine, slide(1960.0, 520.0), ping)
                .hiss((0.0, 0.1), 0.35, |_| (2600.0, 1.0), ping)
                .dark(3600.0)
                .room(0.28, 0.8),
            Self::Ram => c(0.8)
                .tone((0.0, 0.32), 1.3, Sine, slide(112.0, 42.0), ping)
                .tone((0.0, 0.1), 0.7, Tri, slide(240.0, 130.0), ping)
                .hiss((0.0, 0.07), 0.9, |_| (520.0, 0.8), ping)
                .grains((0.04, 0.4), 0.45, 20, 0.03, (400.0, 1700.0))
                .room(0.16, 0.5),
            // Un corps qui touche l'herbe, sans cri.
            Self::Fall => c(0.7)
                .hiss((0.0, 0.16), 0.35, move |u| (900.0 * k - 500.0 * u, 1.2), swell)
                .tone((0.12, 0.28), 1.1, Sine, slide(105.0, 42.0), ping)
                .hiss((0.12, 0.12), 0.8, |_| (330.0, 0.8), ping)
                .grains((0.15, 0.25), 0.22, 16, 0.024, (700.0, 2300.0)),
            // Une corne, deux appels : on tourne la tête sans sursauter.
            Self::Alert => {
                let mut a = c(2.2);
                for (at, long, note) in [(0.0, 0.34, 50.0), (0.36, 0.85, 57.0)] {
                    let f = hz(note);
                    let bend = move |u: f32| f * (1.0 - 0.05 * (-u * 22.0).exp()) * (1.0 + 0.005 * (u * long * 30.0).sin());
                    a = a.tone((at, long), 1.0, Reed, bend, breath).tone(
                        (at, long),
                        0.35,
                        Reed,
                        move |u| bend(u) * 1.004,
                        breath,
                    );
                }
                a.dark(1100.0).room(0.4, 1.4)
            }
            // Une poignée de coquillages dans la main.
            Self::Coin => {
                let mut c = c(0.6);
                for (at, note, loud) in [(0.0, 93.0, 0.7), (0.05, 98.0, 1.0), (0.12, 95.0, 0.6), (0.19, 100.0, 0.5)] {
                    c = c.wood(at, loud, note + up).hiss((at, 0.012), 0.35 * loud, |_| (4200.0, 1.6), ping);
                }
                c.room(0.14, 0.5)
            }
            Self::Victory => {
                let mut v = c(5.2);
                for (at, note) in [(0.0, 60.0), (0.16, 64.0), (0.32, 67.0), (0.48, 72.0), (0.9, 71.0), (1.08, 72.0), (1.26, 76.0)]
                {
                    v = v.pluck((at, 2.4), 0.7, note, 0.45).wood(at, 0.4, note);
                }
                for note in [48.0, 55.0, 60.0, 64.0, 67.0] {
                    let f = hz(note);
                    v = v.tone((1.26, 2.9), 0.17, Reed, move |u| f * (1.0 + 0.003 * (u * 40.0).sin()), breath);
                }
                for at in [0.0, 0.48, 1.26, 1.5] {
                    v = v.tone((at, 0.45), 0.9, Sine, |u| 92.0 * 0.5_f32.powf(u), ping);
                }
                v.dark(5200.0).room(0.35, 1.8)
            }
            // Un grand tambour, puis un accord qui s'ouvre comme une porte.
            Self::Epoch => {
                let mut e = c(5.0);
                for (at, loud) in [(0.0, 1.0), (0.42, 0.7), (0.63, 1.1)] {
                    e = e.tone((at, 0.7), loud, Sine, |u| 84.0 * 0.45_f32.powf(u), ping).hiss(
                        (at, 0.05),
                        0.35 * loud,
                        |_| (520.0, 0.9),
                        ping,
                    );
                }
                for (k, note) in [50.0, 57.0, 62.0, 66.0, 69.0, 74.0].into_iter().enumerate() {
                    let (at, f) = (0.63 + 0.11 * k as f32, hz(note));
                    e = e
                        .tone((at, 3.4 - 0.11 * k as f32), 0.2, Reed, move |u| f * (1.0 + 0.003 * (u * 46.0).sin()), swell)
                        .pluck((at, 2.6), 0.5, note, 0.4)
                        .wood(at, 0.3, note + 12.0);
                }
                e.dark(4200.0).room(0.4, 2.2)
            }
            // Cinq notes claires qui grimpent, et la dernière reste en l'air.
            Self::Idea => {
                let mut i = c(2.4);
                for (k, note) in [74.0, 78.0, 81.0, 85.0, 90.0].into_iter().enumerate() {
                    let at = 0.075 * k as f32;
                    i = i.pluck((at, 1.5), 0.5, note, 0.4).wood(at, 0.25, note).tone(
                        (at, 0.9),
                        0.1,
                        Sine,
                        move |_| hz(note + 12.0),
                        ping,
                    );
                }
                i.room(0.35, 1.4)
            }
            // Une poignée de grelots secouée au trot : chacun a sa note, aucun n'est juste.
            Self::Bells => {
                let mut b = c(1.9);
                for (stroke, loud) in [1.0, 0.55, 0.85, 0.5].into_iter().enumerate() {
                    for (n, note) in [102.3, 105.1, 107.6, 109.2, 111.7].into_iter().enumerate() {
                        let at = 0.275 * stroke as f32 + 0.011 * ((n * 3 + stroke) % 5) as f32;
                        b = b.tone((at, 0.42), 0.22 * loud, Sine, move |_| hz(note), ping);
                    }
                    b = b.hiss((0.275 * stroke as f32, 0.07), 0.3 * loud, |_| (6800.0, 1.8), ping);
                }
                b.room(0.3, 1.1)
            }
            // Pas de moquerie : quatre notes qui descendent, et le silence.
            Self::Defeat => {
                let mut d = c(5.6);
                for (at, note) in [(0.0, 69.0), (0.62, 67.0), (1.24, 64.0), (2.0, 57.0)] {
                    d = d.pluck((at, 2.8), 0.8, note, 0.3);
                }
                for note in [45.0, 52.0, 57.0, 60.0] {
                    let f = hz(note);
                    d = d.tone((2.0, 3.0), 0.16, Reed, move |_| f, breath);
                }
                d.tone((2.0, 0.7), 0.7, Sine, |u| 78.0 * 0.6_f32.powf(u), ping).dark(2600.0).room(0.45, 2.2)
            }
            // Sous les pieds : un roulement qui enfle, et des pierres qui dévalent.
            Self::Rumble => {
                let roll = |u: f32| breath(u) * (0.7 + 0.3 * (u * 61.0).sin() * (u * 23.0).cos());
                let mut r = c(5.0)
                    .hiss((0.0, 4.8), 1.0, |u| (88.0 + 30.0 * (u * 17.0).sin(), 0.8), roll)
                    .hiss((0.2, 4.4), 0.5, |u| (190.0 - 60.0 * u, 0.7), roll)
                    .grains((0.8, 3.2), 0.3, 26, 0.05, (160.0, 700.0));
                for (at, f) in [(0.1, 57.0), (0.9, 49.0), (2.0, 53.0)] {
                    r = r.tone((at, 2.6), 0.5, Tri, move |u| f * (1.0 - 0.12 * u), swell);
                }
                r.dark(900.0).room(0.3, 1.6)
            }
            Self::Blast => c(1.9)
                .tone((0.0, 0.7), 1.3, Sine, slide(118.0, 34.0), ping)
                .hiss((0.0, 0.5), 1.0, move |u| (1100.0 * k * (1.0 - 0.8 * u), 0.6), ping)
                .hiss((0.05, 1.4), 0.45, |u| (260.0 - 120.0 * u, 0.7), ping)
                .grains((0.18, 0.9), 0.35, 24, 0.03, (400.0, 2100.0))
                .dark(3200.0)
                .room(0.3, 1.4),
            // Une longue vague qui monte, se casse, et repart entre les galets.
            Self::Surf => {
                let climb = |u: f32| if u < 0.4 { (u / 0.4).powi(2) } else { (1.0 - (u - 0.4) / 0.6).powf(1.6) };
                let s = c(5.4)
                    .hiss((0.0, 5.2), 1.0, |u| (300.0 + 560.0 * swell(u), 0.6), climb)
                    .hiss((1.9, 3.2), 0.3, |u| (2700.0 - 1200.0 * u, 0.7), |u| swell(u.sqrt()) * (1.0 - u))
                    .grains((2.6, 2.2), 0.1, 40, 0.02, (1200.0, 3400.0));
                s.dark(4600.0).room(0.15, 1.0)
            }
            // Le bois lâche, un grondement monte, et l'eau roule en emportant tout.
            Self::Burst => {
                let climb = |u: f32| if u < 0.3 { (u / 0.3).powf(1.6) } else { (1.0 - (u - 0.3) / 0.7).powf(1.3) };
                let mut b = c(2.6)
                    .hiss((0.0, 0.05), 0.35, |_| (520.0, 0.8), ping)
                    .hiss((0.05, 2.4), 1.1, |u| (110.0 + 90.0 * swell(u), 0.7), climb)
                    .hiss((0.12, 2.3), 1.1, |u| (420.0 + 520.0 * swell(u.sqrt()) * (1.0 - 0.5 * u), 0.6), climb)
                    .hiss((0.45, 1.9), 0.36, |u| (2300.0 - 1100.0 * u, 0.7), |u| swell(u.sqrt()) * (1.0 - u))
                    .tone((0.05, 1.5), 0.6, Sine, |u| 74.0 - 34.0 * u, breath)
                    .grains((0.3, 1.9), 0.3, 44, 0.035, (180.0, 900.0));
                for (at, f) in [(0.0, 190.0), (0.08, 260.0), (0.19, 150.0)] {
                    b = b.tone((at, 0.16), 0.35, Tri, move |u| f * (1.0 - 0.4 * u), ping);
                }
                b.dark(3000.0).room(0.22, 1.2)
            }
            // La charpente craque, verse d'un bloc, et les planches retombent une à une.
            Self::Collapse => {
                let mut w = c(2.1)
                    .tone((0.02, 0.55), 0.16, Reed, slide(120.0, 62.0), swell)
                    .tone((0.62, 0.5), 1.2, Sine, slide(104.0, 40.0), ping)
                    .hiss((0.62, 0.16), 0.9, |_| (380.0, 0.7), ping)
                    .hiss((0.66, 0.9), 0.3, |u| (900.0 - 500.0 * u, 0.7), ping)
                    .grains((0.66, 0.9), 0.3, 30, 0.026, (420.0, 1700.0));
                // Ce qui cède d'abord, puis ce qui retombe : (quand, hauteur, force).
                let beams = [
                    (0.0, 330.0, 0.5),
                    (0.17, 260.0, 0.35),
                    (0.31, 410.0, 0.45),
                    (0.62, 150.0, 1.0),
                    (0.74, 215.0, 0.7),
                    (0.9, 290.0, 0.5),
                    (1.12, 240.0, 0.36),
                    (1.38, 350.0, 0.2),
                ];
                for (n, (at, f, loud)) in beams.into_iter().enumerate() {
                    let at = at * [1.0, 0.93, 1.08][(n + take as usize) % 3];
                    let f = f * k * [1.0, 1.13, 0.9][(n + 2 * take as usize) % 3];
                    let modes = [(f, 1.0, 0.16), (f * 1.58, 0.7, 0.12), (f * 2.4, 0.5, 0.08), (f * 4.1, 0.25, 0.04)];
                    w = w.ring(at, 0.06 * loud, &knock(0.0009), &modes).hiss((at, 0.02), 0.5 * loud, |_| (1300.0, 0.8), ping);
                }
                w.dark(3400.0).room(0.2, 0.8)
            }
            // Le mur se fend, glisse, et tout le tas roule avant de se caler.
            Self::Rubble => {
                let mut w = c(2.3)
                    .hiss((0.0, 0.7), 0.35, |u| (240.0 + 160.0 * u, 0.8), |u| u * (1.0 - u) * 4.0)
                    .tone((0.5, 0.55), 1.3, Sine, slide(92.0, 36.0), ping)
                    .hiss((0.5, 0.22), 1.1, |_| (300.0, 0.7), ping)
                    .hiss((0.52, 1.3), 0.4, |u| (620.0 - 380.0 * u, 0.6), ping)
                    .grains((0.45, 1.2), 0.32, 44, 0.03, (320.0, 1500.0));
                for n in 0..13_usize {
                    let u = n as f32 / 12.0;
                    let at = 0.05 + 1.5 * (u + 0.03 * (n as f32 * 2.7 + take as f32 * 1.9).sin()).clamp(0.0, 1.0).powf(0.85);
                    let f = k * (520.0 + 300.0 * (n as f32 * 1.7 + take as f32).sin());
                    let loud = swell((u * 0.8 + 0.15).min(1.0)) * [1.0, 0.6, 0.8][n % 3];
                    let modes = [(f, 1.0, 0.05), (f * 1.7, 0.8, 0.04), (f * 0.42, 0.9, 0.08), (f * 2.9, 0.4, 0.02)];
                    w = w.ring(at, 0.09 * loud, &knock(0.0007), &modes).hiss((at, 0.016), 0.55 * loud, |_| (1500.0, 0.8), ping);
                }
                w.dark(3000.0).room(0.22, 0.9)
            }
            // Un cor, très loin, et le tambour d'un autre village.
            Self::Rival => {
                let mut r = c(2.6);
                for (at, long, note) in [(0.0, 0.4, 57.0), (0.42, 1.0, 62.0)] {
                    let f = hz(note);
                    r = r.tone((at, long), 0.7, Reed, move |u| f * (1.0 + 0.004 * (u * long * 28.0).sin()), breath);
                }
                for at in [0.0, 0.42] {
                    r = r.tone((at, 0.5), 0.8, Sine, |u| 98.0 * 0.6_f32.powf(u), ping);
                }
                r.dark(780.0).room(0.7, 1.9)
            }
            // On frappe à la porte, deux coups polis, et une corde demande.
            Self::Offer => {
                let mut o = c(1.7);
                for (at, loud) in [(0.0, 0.8), (0.16, 1.0)] {
                    o = o.ring(at, 0.022 * loud, &knock(0.0012), &[(290.0, 1.0, 0.1), (470.0, 0.7, 0.08), (820.0, 0.4, 0.05)]);
                }
                for (at, note) in [(0.4, 67.0), (0.54, 74.0)] {
                    o = o.pluck((at, 1.1), 0.5, note, 0.3).wood(at, 0.2, note);
                }
                o.room(0.25, 0.9)
            }
            // Un cœur de pierre qui bat de plus en plus vite, et une lumière qui monte.
            Self::Soon => {
                let mut s = c(3.2);
                for (n, at) in [0.0, 0.62, 1.1, 1.46, 1.72].into_iter().enumerate() {
                    let (loud, note) = (0.5 + 0.12 * n as f32, [57.0, 57.0, 60.0, 64.0, 69.0][n]);
                    s = s
                        .tone((at, 0.4), 0.8 * loud, Sine, |u| 96.0 * 0.55_f32.powf(u), ping)
                        .pluck((at, 1.4), 0.55 * loud, note, 0.35)
                        .tone((at, 1.2), 0.16 * loud, Sine, move |_| hz(note + 12.0), ping);
                }
                s.dark(3800.0).room(0.4, 1.6)
            }
            // Loin, quelque chose de grand s'effondre ; ici, on respire.
            Self::Triumph => {
                let mut v = c(3.6).hiss((0.0, 0.9), 0.5, |u| (260.0 - 120.0 * u, 0.7), ping).tone(
                    (0.0, 0.6),
                    0.9,
                    Sine,
                    slide(80.0, 38.0),
                    ping,
                );
                for (at, note) in [(0.5, 62.0), (0.66, 67.0), (0.82, 71.0), (0.98, 74.0)] {
                    v = v.pluck((at, 2.0), 0.6, note, 0.4).wood(at, 0.3, note);
                }
                for note in [55.0, 62.0, 67.0] {
                    v = v.tone((0.98, 1.9), 0.12, Reed, move |_| hz(note), breath);
                }
                v.dark(4200.0).room(0.35, 1.5)
            }
            // Quatre notes fières sur un petit tambour, et un cor tient la dernière.
            Self::Famed => {
                let mut f = c(3.0);
                for (n, (at, note)) in [(0.0, 62.0), (0.17, 67.0), (0.34, 69.0), (0.62, 74.0)].into_iter().enumerate() {
                    let loud = 0.75 + 0.12 * n as f32;
                    f = f
                        .pluck((at, 1.5), 0.6 * loud, note, 0.45)
                        .wood(at, 0.4 * loud, note)
                        .tone((at, 0.32), 0.75 * loud, Sine, |u| 104.0 * 0.5_f32.powf(u), ping)
                        .hiss((at, 0.03), 0.25 * loud, |_| (900.0, 0.9), ping);
                }
                for (note, loud) in [(74.0, 0.2), (69.0, 0.14), (62.0, 0.16)] {
                    let hz = hz(note);
                    f = f.tone((0.62, 1.5), loud, Reed, move |u| hz * (1.0 + 0.004 * (u * 48.0).sin()), breath);
                }
                f.dark(4600.0).room(0.34, 1.3)
            }
            // Une grande cloche, deux coups très lents, et un tambour voilé dessous.
            Self::Mourned => {
                let mut m = c(5.6);
                for (at, loud) in [(0.0, 1.0), (1.7, 0.8)] {
                    let low = 146.8;
                    let modes = [
                        (low * 0.5, 0.9, 2.6),
                        (low, 1.0, 2.0),
                        (low * 1.19, 0.6, 1.5),
                        (low * 1.5, 0.35, 1.0),
                        (low * 2.0, 0.55, 0.9),
                        (low * 2.76, 0.25, 0.45),
                        (low * 4.1, 0.12, 0.2),
                    ];
                    m = m.ring(at, 0.05 * loud, &knock(0.0022), &modes).tone(
                        (at, 0.6),
                        0.7 * loud,
                        Sine,
                        |u| 70.0 * 0.6_f32.powf(u),
                        ping,
                    );
                }
                m.dark(2600.0).room(0.45, 2.0)
            }
            // L'air entre, longtemps ; un silence ; il ressort en ronflant à peine.
            Self::Slumber => {
                let snore = throat(2.6, take + 40, |u| k * (31.0 - 7.0 * u), |u| swell(u.powf(0.6)));
                c(6.4)
                    .hiss((0.1, 2.4), 0.5, |u| (260.0 + 190.0 * u, 0.8), |u| swell(u.powf(1.3)))
                    .hiss((3.0, 3.1), 0.9, |u| (330.0 - 190.0 * u, 0.7), |u| swell(u.powf(0.55)))
                    .ring(3.1, 0.05, &snore, &[(74.0 * k, 1.0, 0.06), (148.0 * k, 0.7, 0.04), (310.0 * k, 0.4, 0.02)])
                    .dark(900.0)
                    .room(0.2, 1.0)
            }
            // La terre bouge au-dessous : un roulement, des mottes qui glissent.
            Self::Stir => {
                let roll = |u: f32| swell(u.powf(0.7)) * (0.65 + 0.35 * (u * 47.0).sin() * (u * 19.0).cos());
                c(3.0)
                    .hiss((0.0, 2.7), 1.0, move |u| (96.0 * k + 34.0 * (u * 13.0).sin(), 0.8), roll)
                    .tone((0.1, 2.3), 0.7, Tri, move |u| k * (52.0 - 9.0 * u), swell)
                    .hiss((0.3, 2.0), 0.35, |u| (330.0 - 120.0 * u, 0.7), roll)
                    .grains((0.5, 1.9), 0.3, 20 + take as usize * 5, 0.04, (220.0, 900.0))
                    .dark(1100.0)
                    .room(0.25, 1.2)
            }
            // Beaucoup de poids sur un sol mou.
            Self::Tread => c(0.95)
                .tone((0.0, 0.5), 1.3, Sine, slide(78.0, 33.0), ping)
                .hiss((0.0, 0.14), 1.1, move |_| (210.0 * k, 0.7), ping)
                .hiss((0.05, 0.5), 0.3, |u| (420.0 - 220.0 * u, 0.7), ping)
                .grains((0.05, 0.42), 0.24, 12, 0.028, (260.0, 1000.0))
                .dark(1300.0)
                .room(0.22, 0.8),
            // Tout son poids d'un coup, et la terre qui retombe.
            Self::Slam => c(1.8)
                .tone((0.0, 0.8), 1.5, Sine, slide(98.0, 29.0), ping)
                .hiss((0.0, 0.24), 1.2, move |u| (520.0 * k * (1.0 - 0.6 * u), 0.6), ping)
                .hiss((0.06, 1.1), 0.4, |u| (300.0 - 170.0 * u, 0.7), ping)
                .grains((0.16, 0.95), 0.34, 34, 0.03, (300.0, 1500.0))
                .dark(2200.0)
                .room(0.3, 1.3),
            // Un mugissement qui part du ventre, et finit en grondant.
            Self::Bison => {
                let voice = throat(
                    2.3,
                    1,
                    |u| 58.0 + 22.0 * swell(u.powf(0.8)) - 12.0 * u,
                    |u| breath(u) * (0.75 + 0.25 * (u * 46.0).sin()),
                );
                c(3.4)
                    .ring(
                        0.05,
                        0.05,
                        &voice,
                        &[(150.0, 1.0, 0.03), (235.0, 1.0, 0.022), (520.0, 0.55, 0.014), (930.0, 0.2, 0.01)],
                    )
                    .hiss((0.0, 2.4), 0.25, |u| (300.0 + 160.0 * swell(u), 0.8), breath)
                    .hiss((2.45, 0.5), 0.5, |u| (520.0 - 260.0 * u, 0.7), ping)
                    .dark(1500.0)
                    .room(0.35, 1.7)
            }
            // Le brame : une plainte rauque qui monte, tient, et se casse en deux coups de gorge.
            Self::Stag => {
                let rise = |u: f32| 92.0 + 62.0 * smooth(0.0, 0.35, u) - 38.0 * smooth(0.7, 1.0, u) + 3.0 * (u * 60.0).sin();
                let voice = throat(2.2, 2, rise, |u| breath(u) * (0.8 + 0.2 * (u * 71.0).sin()));
                let modes = [(290.0, 1.0, 0.024), (640.0, 0.75, 0.015), (1080.0, 0.35, 0.01), (150.0, 0.7, 0.03)];
                let mut s = c(4.0).ring(0.05, 0.045, &voice, &modes).hiss((0.1, 2.1), 0.22, |u| (560.0 + 200.0 * u, 0.9), breath);
                for (n, at) in [2.42, 2.86].into_iter().enumerate() {
                    let bark = throat(0.3, 3 + n as u32, |u| 104.0 - 34.0 * u, |u| ping(u * 0.7));
                    s = s.ring(at, 0.05, &bark, &modes).hiss((at, 0.22), 0.3, |_| (420.0, 0.8), ping);
                }
                s.dark(1900.0).room(0.42, 2.0)
            }
            // Une vieille charpente sous l'eau : un long gémissement, des bulles.
            Self::Turtle => {
                let voice = throat(2.9, 5, |u| 41.0 - 11.0 * u + 7.0 * (u * 9.0).sin(), |u| swell(u.powf(0.7)));
                let mut s = c(4.0)
                    .ring(0.05, 0.07, &voice, &[(96.0, 1.0, 0.07), (182.0, 0.9, 0.05), (365.0, 0.6, 0.03), (700.0, 0.2, 0.015)])
                    .hiss((0.2, 2.6), 0.3, |u| (240.0 - 90.0 * u, 0.8), swell);
                for n in 0..11_usize {
                    let (at, f) = (0.9 + 0.21 * n as f32, 170.0 + 90.0 * (n as f32 * 2.3).sin());
                    s = s.tone((at, 0.09), 0.22, Sine, move |u| f * (1.0 + 0.7 * u), swell);
                }
                s.dark(1200.0).room(0.4, 1.9)
            }
            // Un grondement de pierres qui roulent dans une gorge.
            Self::Bear => {
                let voice = throat(2.3, 6, |u| 37.0 + 25.0 * swell(u.powf(0.6)), |u| breath(u) * (0.7 + 0.3 * (u * 83.0).sin()));
                c(3.4)
                    .ring(
                        0.03,
                        0.06,
                        &voice,
                        &[(175.0, 1.0, 0.025), (330.0, 0.95, 0.018), (690.0, 0.5, 0.012), (1150.0, 0.2, 0.008)],
                    )
                    .hiss((0.0, 2.4), 0.45, |u| (380.0 + 240.0 * swell(u), 0.7), breath)
                    .grains((0.25, 2.2), 0.24, 46, 0.03, (240.0, 1100.0))
                    .dark(1800.0)
                    .room(0.36, 1.8)
            }
            // La vapeur s'échappe, la lave gargouille au-dessous.
            Self::Salamander => {
                let boils = throat(2.6, 7, |u| 27.0 + 12.0 * (u * 7.0).sin(), |u| swell(u.powf(0.6)));
                c(3.6)
                    .hiss((0.0, 2.7), 0.9, |u| (260.0 + 520.0 * swell(u.powf(0.5)) - 160.0 * u, 0.7), |u| swell(u.powf(0.5)))
                    .ring(0.1, 0.06, &boils, &[(66.0, 1.0, 0.06), (128.0, 0.9, 0.04), (420.0, 0.35, 0.015)])
                    .grains((0.4, 2.4), 0.3, 40, 0.018, (300.0, 1500.0))
                    .dark(1700.0)
                    .room(0.3, 1.5)
            }
            // Pas de voix : la carapace racle, puis les pinces claquent.
            Self::Crab => {
                let rasp = throat(1.7, 8, |u| 24.0 + 34.0 * swell(u), |u| swell(u.powf(0.7)));
                let mut s = c(3.2).ring(0.0, 0.05, &rasp, &[(210.0, 1.0, 0.012), (440.0, 0.8, 0.01), (820.0, 0.45, 0.007)]).hiss(
                    (0.0, 1.8),
                    0.3,
                    |u| (330.0 + 180.0 * u, 0.8),
                    swell,
                );
                for (at, f) in [(1.72, 215.0), (1.9, 262.0), (2.3, 190.0)] {
                    let modes = [(f, 1.0, 0.12), (f * 1.9, 0.6, 0.07), (f * 3.3, 0.35, 0.04)];
                    s = s.ring(at, 0.05, &knock(0.0016), &modes).tone((at, 0.25), 0.6, Sine, |u| 88.0 * 0.5_f32.powf(u), ping);
                }
                s.dark(2000.0).room(0.34, 1.5)
            }
        };
        clip = clip.closed();
        tune(&mut clip.data, 1, false, self.force());
        clip
    }
}
