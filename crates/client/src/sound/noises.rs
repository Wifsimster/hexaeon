//! Les bruitages, un par un : du bois, de la corde, de la terre, jamais rien de criard.

use super::Bus;
use super::synth::{Clip, Wave, breath, hz, level, ping, swell, wav};
use Wave::{Reed, Sine, Tri};

/// Ce que le jeu fait entendre. Pour jouer un bruit : `Sound::play`.
// La partie branchera les siens au fur et à mesure : ordres, chantiers, combats, victoire.
#[allow(dead_code)]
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
    /// Une unité sort du foyer.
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
}

impl Noise {
    pub const ALL: [Self; 32] = [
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
    ];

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

    /// Ceux que l'on entend sans cesse ont plusieurs prises : deux fois la même de suite sonne faux.
    pub fn takes(self) -> Vec<Vec<u8>> {
        let count = match self {
            Self::Click | Self::Order | Self::Placed | Self::Coin | Self::Blast => 3,
            Self::Hit | Self::Fall | Self::Arrow | Self::Bolt | Self::Shot | Self::Rifle | Self::Beam => 4,
            Self::Clash | Self::Zap => 4,
            Self::Heave | Self::Cannon | Self::Rocket | Self::Lance | Self::Ram => 3,
            _ => 1,
        };
        (0..count).map(|take| wav(&self.make(take).data, 1)).collect()
    }

    pub fn make(self, take: u32) -> Clip {
        let c = |seconds: f32| Clip::new(seconds, self as u32 * 31 + take * 7 + 5);
        // Un peu plus grave ou plus aigu d'une prise à l'autre.
        let k = [1.0, 1.06, 0.945, 1.025][take as usize % 4];
        let flat = |f: f32| move |_: f32| f * k;
        let slide = |a: f32, b: f32| move |u: f32| k * a * (b / a).powf(u);
        let up = 12.0 * f32::log2(k);
        let (mut clip, peak) = match self {
            Self::Click => (
                c(0.09)
                    .tone((0.0, 0.05), 1.0, Tri, slide(620.0, 430.0), ping)
                    .tone((0.0, 0.03), 0.35, Sine, flat(1650.0), ping)
                    .hiss((0.0, 0.01), 0.7, |_| (2300.0, 1.4), ping),
                0.3,
            ),
            Self::Tick => {
                (c(0.05).tone((0.0, 0.03), 1.0, Sine, flat(1150.0), ping).hiss((0.0, 0.006), 0.5, |_| (3000.0, 1.5), ping), 0.2)
            }
            // Deux petits coups sourds, le second plus bas : non.
            Self::Refused => (
                c(0.4)
                    .tone((0.0, 0.12), 1.0, Tri, slide(215.0, 175.0), ping)
                    .tone((0.13, 0.2), 1.0, Tri, slide(165.0, 128.0), ping)
                    .hiss((0.0, 0.03), 0.4, |_| (600.0, 1.0), ping)
                    .hiss((0.13, 0.03), 0.4, |_| (480.0, 1.0), ping),
                0.38,
            ),
            Self::Order => (c(0.7).wood(0.0, 0.7, 74.0 + up).wood(0.075, 1.0, 81.0 + up).room(0.12, 0.5), 0.3),
            // Une poutre que l'on pose, et la terre qui se tasse.
            Self::Placed => (
                c(0.62)
                    .tone((0.0, 0.3), 1.2, Sine, slide(125.0, 46.0), ping)
                    .hiss((0.0, 0.09), 0.9, |_| (430.0, 0.9), ping)
                    .tone((0.0, 0.07), 0.45, Tri, slide(300.0, 210.0), ping)
                    .grains((0.03, 0.3), 0.32, 22, 0.022, (500.0, 1900.0))
                    .room(0.12, 0.4),
                0.5,
            ),
            // Un dernier coup de maillet, puis trois notes qui montent.
            Self::Built => {
                let mut b =
                    c(2.0).tone((0.0, 0.16), 0.8, Sine, slide(170.0, 70.0), ping).hiss((0.0, 0.03), 0.6, |_| (900.0, 1.0), ping);
                for (at, note) in [(0.12, 67.0), (0.25, 71.0), (0.38, 74.0)] {
                    b = b.wood(at, 0.7, note).pluck((at, 1.3), 0.45, note, 0.35);
                }
                (b.room(0.28, 1.1), 0.42)
            }
            // Trois gouttes de givre.
            Self::Season => {
                let mut s = c(2.6);
                for (at, note) in [(0.01, 83.0), (0.25, 78.0), (0.51, 76.0)] {
                    s = s.pluck((at, 1.7), 0.5, note, 0.3).tone((at, 1.1), 0.12, Sine, move |_| hz(note + 12.0), ping);
                }
                (s.room(0.4, 1.6), 0.3)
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
                (r.room(0.32, 1.0), 0.32)
            }
            Self::Hit => (
                c(0.24)
                    .hiss((0.0, 0.035), 1.0, move |_| (1250.0 * k, 0.9), ping)
                    .tone((0.0, 0.1), 0.9, Tri, slide(330.0, 150.0), ping)
                    .tone((0.0, 0.15), 0.7, Sine, slide(165.0, 62.0), ping)
                    .grains((0.01, 0.07), 0.4, 6, 0.014, (900.0, 2600.0)),
                0.42,
            ),
            // La corde fouette, et le trait siffle en s'en allant.
            Self::Arrow => (
                c(0.34)
                    .tone((0.0, 0.09), 0.8, Tri, slide(190.0, 120.0), ping)
                    .hiss((0.0, 0.012), 0.7, |_| (1500.0, 1.0), ping)
                    .hiss((0.02, 0.26), 0.8, move |u| (1900.0 * k * (1.0 - 0.5 * u), 1.4), |u| swell(u.sqrt()) * (1.0 - u))
                    .dark(4200.0),
                0.26,
            ),
            // La noix se libère d'un coup sec, l'arc d'acier vibre.
            Self::Bolt => (
                c(0.36)
                    .tone((0.0, 0.06), 1.0, Tri, slide(430.0, 240.0), ping)
                    .tone((0.0, 0.14), 0.18, Sine, flat(1720.0), ping)
                    .hiss((0.0, 0.014), 1.0, |_| (1900.0, 0.9), ping)
                    .hiss((0.02, 0.18), 0.6, move |u| (2300.0 * k * (1.0 - 0.5 * u), 1.4), |u| swell(u.sqrt()) * (1.0 - u))
                    .dark(4600.0),
                0.3,
            ),
            // La poudre : un claquement large, un coup dans la poitrine, et la plaine qui répond.
            Self::Shot => (
                c(1.0)
                    .hiss((0.0, 0.05), 1.7, move |u| (1500.0 * k * (1.0 - 0.5 * u), 0.6), ping)
                    .tone((0.0, 0.2), 1.1, Sine, slide(170.0, 48.0), ping)
                    .hiss((0.03, 0.4), 0.4, |u| (560.0 - 300.0 * u, 0.7), ping)
                    .dark(3600.0)
                    .room(0.25, 0.9),
                0.4,
            ),
            // Plus sec, plus court : la culasse claque juste après.
            Self::Rifle => (
                c(0.6)
                    .hiss((0.0, 0.03), 1.7, move |u| (2300.0 * k * (1.0 - 0.4 * u), 0.7), ping)
                    .tone((0.0, 0.09), 1.0, Sine, slide(230.0, 70.0), ping)
                    .hiss((0.02, 0.16), 0.35, |u| (900.0 - 400.0 * u, 0.8), ping)
                    .tone((0.1, 0.04), 0.16, Tri, flat(1350.0), ping)
                    .dark(4400.0)
                    .room(0.16, 0.5),
                0.36,
            ),
            // Une note qui tombe, ronde : de la lumière, pas de la poudre.
            Self::Beam => (
                c(0.5)
                    .tone((0.0, 0.2), 0.8, Tri, slide(1450.0, 330.0), ping)
                    .tone((0.0, 0.14), 0.4, Sine, slide(2300.0, 700.0), ping)
                    .tone((0.0, 0.22), 0.5, Sine, slide(210.0, 90.0), ping)
                    .hiss((0.0, 0.06), 0.25, |_| (3000.0, 1.2), ping)
                    .dark(4200.0)
                    .room(0.2, 0.5),
                0.28,
            ),
            Self::Clash => (
                c(0.55)
                    .hiss((0.0, 0.012), 1.1, |_| (2600.0, 0.8), ping)
                    .tone((0.0, 0.42), 0.4, Sine, flat(1240.0), ping)
                    .tone((0.0, 0.3), 0.34, Sine, flat(2085.0), ping)
                    .tone((0.0, 0.2), 0.24, Sine, flat(3370.0), ping)
                    .tone((0.03, 0.2), 0.2, Sine, flat(1590.0), ping)
                    .tone((0.0, 0.08), 0.8, Tri, slide(300.0, 150.0), ping)
                    .dark(5000.0),
                0.3,
            ),
            // Un grésillement qui mord, puis se tait.
            Self::Zap => (
                c(0.4)
                    .tone((0.0, 0.2), 0.6, Reed, move |u| k * (150.0 + 40.0 * (u * 41.0).sin()), ping)
                    .tone((0.0, 0.16), 0.5, Tri, slide(900.0, 260.0), ping)
                    .grains((0.0, 0.22), 0.7, 26, 0.007, (1600.0, 4200.0))
                    .tone((0.0, 0.12), 0.6, Sine, slide(180.0, 70.0), ping)
                    .dark(4600.0),
                0.3,
            ),
            // Le contrepoids tombe, le bois gémit, la fronde siffle.
            Self::Heave => (
                c(1.1)
                    .tone((0.0, 0.3), 0.35, Reed, slide(96.0, 150.0), swell)
                    .hiss((0.1, 0.36), 0.8, move |u| (500.0 * k + 1300.0 * u, 1.2), |u| swell(u) * u)
                    .tone((0.36, 0.3), 1.2, Sine, slide(120.0, 44.0), ping)
                    .hiss((0.36, 0.08), 0.8, |_| (420.0, 0.9), ping)
                    .grains((0.38, 0.4), 0.3, 18, 0.03, (300.0, 1200.0))
                    .dark(3000.0)
                    .room(0.2, 0.7),
                0.42,
            ),
            // Un coup sourd qui roule sur la plaine, et la vapeur qui s'échappe.
            Self::Cannon => (
                c(1.6)
                    .hiss((0.0, 0.07), 1.5, move |u| (900.0 * k * (1.0 - 0.6 * u), 0.6), ping)
                    .tone((0.0, 0.45), 1.4, Sine, slide(130.0, 36.0), ping)
                    .hiss((0.04, 0.8), 0.45, |u| (330.0 - 160.0 * u, 0.7), ping)
                    .hiss((0.2, 0.7), 0.16, |u| (3200.0 - 900.0 * u, 0.8), swell)
                    .dark(3600.0)
                    .room(0.3, 1.3),
                0.5,
            ),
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
                (r.dark(3800.0).room(0.22, 0.9), 0.4)
            }
            Self::Lance => (
                c(0.9)
                    .tone((0.0, 0.4), 0.7, Tri, slide(980.0, 190.0), ping)
                    .tone((0.0, 0.5), 0.8, Sine, slide(150.0, 58.0), ping)
                    .tone((0.0, 0.3), 0.25, Sine, slide(1960.0, 520.0), ping)
                    .hiss((0.0, 0.1), 0.35, |_| (2600.0, 1.0), ping)
                    .dark(3600.0)
                    .room(0.28, 0.8),
                0.36,
            ),
            Self::Ram => (
                c(0.8)
                    .tone((0.0, 0.32), 1.3, Sine, slide(112.0, 42.0), ping)
                    .tone((0.0, 0.1), 0.7, Tri, slide(240.0, 130.0), ping)
                    .hiss((0.0, 0.07), 0.9, |_| (520.0, 0.8), ping)
                    .grains((0.04, 0.4), 0.45, 20, 0.03, (400.0, 1700.0))
                    .room(0.16, 0.5),
                0.48,
            ),
            // Un corps qui touche l'herbe, sans cri.
            Self::Fall => (
                c(0.7)
                    .hiss((0.0, 0.16), 0.35, move |u| (900.0 * k - 500.0 * u, 1.2), swell)
                    .tone((0.12, 0.28), 1.1, Sine, slide(105.0, 42.0), ping)
                    .hiss((0.12, 0.12), 0.8, |_| (330.0, 0.8), ping)
                    .grains((0.15, 0.25), 0.22, 16, 0.024, (700.0, 2300.0)),
                0.45,
            ),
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
                (a.dark(1100.0).room(0.4, 1.4), 0.5)
            }
            // Une poignée de coquillages dans la main.
            Self::Coin => {
                let mut c = c(0.6);
                for (at, note, loud) in [(0.0, 93.0, 0.7), (0.05, 98.0, 1.0), (0.12, 95.0, 0.6), (0.19, 100.0, 0.5)] {
                    c = c.wood(at, loud, note + up).hiss((at, 0.012), 0.35 * loud, |_| (4200.0, 1.6), ping);
                }
                (c.room(0.14, 0.5), 0.24)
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
                (v.dark(5200.0).room(0.35, 1.8), 0.55)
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
                (e.dark(4200.0).room(0.4, 2.2), 0.5)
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
                (i.room(0.35, 1.4), 0.3)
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
                (b.room(0.3, 1.1), 0.2)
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
                (d.tone((2.0, 0.7), 0.7, Sine, |u| 78.0 * 0.6_f32.powf(u), ping).dark(2600.0).room(0.45, 2.2), 0.45)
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
                (r.dark(900.0).room(0.3, 1.6), 0.55)
            }
            Self::Blast => (
                c(1.9)
                    .tone((0.0, 0.7), 1.3, Sine, slide(118.0, 34.0), ping)
                    .hiss((0.0, 0.5), 1.0, move |u| (1100.0 * k * (1.0 - 0.8 * u), 0.6), ping)
                    .hiss((0.05, 1.4), 0.45, |u| (260.0 - 120.0 * u, 0.7), ping)
                    .grains((0.18, 0.9), 0.35, 24, 0.03, (400.0, 2100.0))
                    .dark(3200.0)
                    .room(0.3, 1.4),
                0.55,
            ),
            // Une longue vague qui monte, se casse, et repart entre les galets.
            Self::Surf => {
                let climb = |u: f32| if u < 0.4 { (u / 0.4).powi(2) } else { (1.0 - (u - 0.4) / 0.6).powf(1.6) };
                let s = c(5.4)
                    .hiss((0.0, 5.2), 1.0, |u| (300.0 + 560.0 * swell(u), 0.6), climb)
                    .hiss((1.9, 3.2), 0.3, |u| (2700.0 - 1200.0 * u, 0.7), |u| swell(u.sqrt()) * (1.0 - u))
                    .grains((2.6, 2.2), 0.1, 40, 0.02, (1200.0, 3400.0));
                (s.dark(4600.0).room(0.15, 1.0), 0.45)
            }
        };
        level(&mut clip.data, peak);
        clip
    }
}
