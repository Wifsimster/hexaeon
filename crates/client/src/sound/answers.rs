//! On répond quand on est choisi, et autrement quand on reçoit un ordre : une syllabe ou deux, à mi-voix. Un engin et une
//! maison répondent avec ce dont ils sont faits.

use super::synth::{Clip, Wave, hz, knock, ping, swell, tune};
use Wave::Reed;

/// Qui répond.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Who {
    Settler,
    Hunter,
    Warrior,
    Rider,
    Engine,
    /// Un bâtiment, par sa matière.
    Wood,
    Stone,
    Metal,
    Glass,
}

/// Ce que dit une voix : la syllabe, sa note, sa durée. Voir `Clip::sing`.
type Say = &'static [(&'static str, f32, f32)];

/// Pour chaque métier : quand on le choisit, puis quand on lui donne un ordre. La voix monte pour demander, et tombe pour
/// dire oui.
const SETTLER: [&[Say]; 2] = [
    &[&[("mm?", 69.0, 0.24)], &[("o", 67.0, 0.11), ("la?", 72.0, 0.2)], &[("wi?", 70.0, 0.2)], &[("mya?", 69.0, 0.22)]],
    &[
        &[("mm", 67.0, 0.12), ("mm.", 72.0, 0.2)],
        &[("ya", 72.0, 0.12), ("ya.", 69.0, 0.18)],
        &[("da", 69.0, 0.1), ("lo.", 74.0, 0.22)],
    ],
];
const HUNTER: [&[Say]; 2] = [
    &[&[("hm?", 60.0, 0.24)], &[("yo?", 62.0, 0.2)], &[("hu", 57.0, 0.1), ("o?", 62.0, 0.18)], &[("hu?", 64.0, 0.2)]],
    &[&[("hm.", 62.0, 0.2)], &[("lo", 60.0, 0.11), ("yo.", 64.0, 0.2)], &[("fu", 62.0, 0.1), ("o.", 60.0, 0.2)]],
];
const WARRIOR: [&[Say]; 2] = [
    &[&[("ho?", 53.0, 0.2)], &[("mo?", 50.0, 0.24)], &[("go", 48.0, 0.11), ("wo?", 52.0, 0.2)], &[("wa?", 52.0, 0.2)]],
    &[&[("ho-", 52.0, 0.12), ("ho.", 55.0, 0.2)], &[("mo", 48.0, 0.11), ("ya.", 55.0, 0.2)], &[("go.", 53.0, 0.22)]],
];
const RIDER: [&[Say]; 2] = [
    &[&[("wo", 57.0, 0.2)], &[("la?", 60.0, 0.2)], &[("yo?", 57.0, 0.2)], &[("mm?", 59.0, 0.22)]],
    &[&[("ya-", 60.0, 0.11), ("la.", 64.0, 0.18)], &[("hu", 57.0, 0.1), ("ya.", 62.0, 0.2)], &[("ya.", 62.0, 0.2)]],
];

impl Who {
    pub const ALL: [Self; 9] = [
        Self::Settler,
        Self::Hunter,
        Self::Warrior,
        Self::Rider,
        Self::Engine,
        Self::Wood,
        Self::Stone,
        Self::Metal,
        Self::Glass,
    ];

    /// Une maison ne reçoit pas d'ordre : elle n'a qu'une réponse.
    pub fn listens(self) -> bool {
        !matches!(self, Self::Wood | Self::Stone | Self::Metal | Self::Glass)
    }

    fn says(self, order: bool) -> Option<&'static [Say]> {
        let all = match self {
            Self::Settler => &SETTLER,
            Self::Hunter => &HUNTER,
            Self::Warrior => &WARRIOR,
            Self::Rider => &RIDER,
            _ => return None,
        };
        Some(all[usize::from(order)])
    }

    pub fn takes(self, order: bool) -> Vec<Vec<f32>> {
        let count = self.says(order).map_or(3, <[Say]>::len);
        (0..count).map(|take| self.make(order, take).data).collect()
    }

    fn make(self, order: bool, take: usize) -> Clip {
        let k = [1.0, 1.07, 0.94][take % 3];
        let c = |seconds: f32| Clip::new(seconds, self as u32 * 71 + take as u32 * 13 + u32::from(order) * 5 + 900);
        // Un corps qui sonne : ses hauteurs, et le temps du choc.
        let body = |c: Clip, at: f32, loud: f32, push: f32, modes: [(f32, f32, f32); 4]| {
            c.ring(at, 0.05 * loud, &knock(push), &modes.map(|(hz, force, life)| (hz * k, force, life)))
        };
        let (mut clip, force) = match self {
            Self::Engine => {
                // Une poutre qui travaille, puis le loquet ; en route, le loquet d'abord.
                let (creak, latch) = if order { (0.14, 0.0) } else { (0.0, 0.2) };
                let c = c(0.62).tone((creak, 0.22), 0.2, Reed, move |u| k * (84.0 + 46.0 * u), swell).hiss(
                    (creak, 0.2),
                    0.12,
                    |u| (700.0 + 500.0 * u, 2.0),
                    swell,
                );
                let c = body(
                    c,
                    latch,
                    0.5,
                    0.0005,
                    [(610.0, 1.0, 0.12), (1130.0, 0.6, 0.16), (1710.0, 0.35, 0.1), (250.0, 0.8, 0.08)],
                );
                let wood = [(185.0, 1.0, 0.13), (310.0, 0.7, 0.1), (520.0, 0.4, 0.06), (900.0, 0.2, 0.03)];
                (body(c, creak + 0.02, if order { 1.2 } else { 0.7 }, 0.0014, wood).dark(2800.0).room(0.12, 0.4), -28.0)
            }
            // La main frappe deux petits coups au montant de la porte.
            Self::Wood => {
                let post = [(255.0, 1.0, 0.1), (415.0, 0.7, 0.08), (700.0, 0.4, 0.05), (1150.0, 0.15, 0.03)];
                let c = body(body(c(0.34), 0.0, 0.8, 0.0012, post), 0.095, 1.0, 0.0012, post.map(|(f, a, l)| (f * 1.12, a, l)));
                (c.dark(2400.0).room(0.12, 0.3), -30.0)
            }
            Self::Stone => {
                let slab = [(640.0, 1.0, 0.05), (980.0, 0.8, 0.04), (1630.0, 0.4, 0.03), (300.0, 0.9, 0.06)];
                let c = body(body(c(0.3), 0.0, 1.0, 0.0008, slab), 0.07, 0.5, 0.001, slab.map(|(f, a, l)| (f * 0.9, a, l)));
                (c.grains((0.02, 0.14), 0.05, 8, 0.012, (900.0, 2200.0)).dark(2800.0).room(0.12, 0.3), -30.0)
            }
            // Un doigt ganté sur une tôle, puis sur un verre : cela tient à peine.
            Self::Metal => {
                let sheet = [(392.0, 1.0, 0.32), (787.0, 0.5, 0.26), (1190.0, 0.3, 0.18), (196.0, 0.5, 0.12)];
                (body(c(0.5), 0.0, 1.0, 0.0011, sheet).dark(2600.0).room(0.15, 0.4), -30.0)
            }
            Self::Glass => {
                let c = c(0.6).tone((0.0, 0.5), 0.5, Wave::Sine, move |_| k * hz(76.0), ping).tone(
                    (0.05, 0.5),
                    0.3,
                    Wave::Sine,
                    move |_| k * hz(83.0),
                    ping,
                );
                (c.room(0.25, 0.7), -31.0)
            }
            _ => {
                let say = self.says(order).map_or(&[][..], |all| all[take % all.len()]);
                let long: f32 = say.iter().map(|s| s.2).sum();
                let beast = if self == Self::Rider { 0.34 } else { 0.0 };
                let mut c = c(long + beast + 0.16);
                let mut at = 0.0;
                for (syllable, note, seconds) in say {
                    c = c.sing((at, *seconds), syllable, *note);
                    at += seconds;
                }
                if beast > 0.0 {
                    // La bête souffle par les naseaux : les lèvres battent.
                    let flap = |u: f32| (1.0 - u) * (u * 12.0).min(1.0) * (0.55 + 0.45 * (u * 0.32 * 170.0).sin());
                    c = c.hiss((at + 0.03, 0.32), 0.17, move |u| (k * (620.0 - 180.0 * u), 1.0), flap).hiss(
                        (at + 0.03, 0.3),
                        0.06,
                        |_| (1900.0, 0.8),
                        flap,
                    );
                }
                (c.dark(3400.0).room(0.1, 0.35), -27.0)
            }
        };
        clip = clip.closed();
        tune(&mut clip.data, 1, false, force);
        clip
    }
}

#[cfg(test)]
mod tests {
    use super::super::synth::{RATE, heard};
    use super::*;

    #[test]
    fn answers_are_short_and_soft() {
        assert!(Who::ALL.iter().enumerate().all(|(k, who)| *who as usize == k));
        for who in Who::ALL {
            for order in [false, true] {
                let takes = who.takes(order);
                assert!(takes.len() >= 3);
                for (k, data) in takes.iter().enumerate() {
                    let long = data.len() as f32 / RATE;
                    assert!(long < 0.85, "{who:?} {order} {k} : {long} s");
                    assert!((-33.0..-25.0).contains(&heard(data, 1, false)), "{who:?} {order} {k}");
                    assert!(data[0].abs() < 0.02 && data[data.len() - 1].abs() < 0.02, "{who:?} {order} {k} claque");
                }
            }
        }
    }
}
