//! Un clin d'œil aux vieux jeux de stratégie : au salon, un numéro devient une réplique que toute la tablée entend.
//! Personne ne les a enregistrées : ce sont les petites gens de l'île, dans leur langue à eux.

use super::synth::{Clip, RATE};
use crate::text::T;

pub struct Cry {
    pub number: u8,
    pub text: T,
    /// Chaque syllabe : ce que dit la bouche, sa note et sa durée. Voir `Clip::sing`. Vide : un silence.
    score: &'static [(&'static str, f32, f32)],
    /// La taille du lieu où cela résonne, de 0 à 1.
    hall: f32,
}

const fn cry(number: u8, text: T, hall: f32, score: &'static [(&'static str, f32, f32)]) -> Cry {
    Cry { number, text, score, hall }
}

pub const CRIES: [Cry; 22] = [
    cry(1, T::Cry1, 0.1, &[("ya!", 67.0, 0.32)]),
    cry(2, T::Cry2, 0.1, &[("no.", 64.0, 0.42)]),
    cry(3, T::Cry3, 0.1, &[("mya", 67.0, 0.16), ("mya", 67.0, 0.16), ("", 0.0, 0.08), ("mya?", 69.0, 0.4)]),
    cry(4, T::Cry4, 0.1, &[("to", 60.0, 0.12), ("ko", 64.0, 0.12), ("to", 60.0, 0.12), ("ko", 64.0, 0.12), ("po?", 67.0, 0.36)]),
    cry(5, T::Cry5, 0.1, &[("di", 72.0, 0.12), ("ni", 76.0, 0.12), ("di", 72.0, 0.12), ("ni", 76.0, 0.12), ("po?", 69.0, 0.36)]),
    cry(6, T::Cry6, 0.1, &[("go", 52.0, 0.16), ("ro", 55.0, 0.16), ("go", 52.0, 0.16), ("ro", 55.0, 0.16), ("po?", 60.0, 0.38)]),
    cry(7, T::Cry7, 0.2, &[("a?", 62.0, 0.3), ("a.", 71.0, 0.75)]),
    cry(8, T::Cry8, 0.6, &[("wa", 60.0, 0.24), ("la", 64.0, 0.2), ("ke", 67.0, 0.24), ("fu!", 72.0, 0.75)]),
    cry(9, T::Cry9, 0.2, &[("u?", 60.0, 0.35), ("u.", 68.0, 0.7)]),
    cry(
        10,
        T::Cry10,
        0.2,
        &[
            ("ba", 57.0, 0.13),
            ("ba", 57.0, 0.13),
            ("bo", 60.0, 0.16),
            ("no", 59.0, 0.2),
            ("", 0.0, 0.06),
            ("ga", 55.0, 0.14),
            ("ga!", 52.0, 0.4),
        ],
    ),
    // Le rire : il part haut, s'étouffe, et repart.
    cry(
        11,
        T::Cry11,
        0.25,
        &[
            ("ha!", 74.0, 0.17),
            ("ha", 73.0, 0.14),
            ("ha", 71.0, 0.13),
            ("ha", 69.0, 0.13),
            ("ha", 67.0, 0.13),
            ("hi", 64.0, 0.13),
            ("", 0.0, 0.16),
            ("hi?", 69.0, 0.24),
            ("ha!", 74.0, 0.15),
            ("ha", 72.0, 0.13),
            ("ha", 69.0, 0.13),
            ("ha.", 65.0, 0.4),
        ],
    ),
    cry(12, T::Cry12, 0.4, &[("ya", 64.0, 0.13), ("ya", 65.0, 0.13), ("ya", 67.0, 0.13), ("ya!", 74.0, 0.9)]),
    cry(13, T::Cry13, 0.1, &[("mwe", 60.0, 0.22), ("mwe", 58.0, 0.22), ("mwe", 57.0, 0.24), ("mwe.", 53.0, 0.55)]),
    cry(
        14,
        T::Cry14,
        0.15,
        &[
            ("a", 62.0, 0.12),
            ("lo", 67.0, 0.26),
            ("", 0.0, 0.18),
            ("a", 62.0, 0.12),
            ("lo", 67.0, 0.24),
            ("", 0.0, 0.1),
            ("ta", 64.0, 0.12),
            ("po", 64.0, 0.12),
            ("ta?", 69.0, 0.45),
        ],
    ),
    cry(
        15,
        T::Cry15,
        0.15,
        &[("he!", 72.0, 0.26), ("", 0.0, 0.1), ("he!", 74.0, 0.26), ("na", 67.0, 0.12), ("na", 66.0, 0.12), ("na.", 64.0, 0.3)],
    ),
    cry(
        16,
        T::Cry16,
        0.4,
        &[("o", 72.0, 0.12), ("o", 72.0, 0.12), ("o!", 72.0, 0.2), ("", 0.0, 0.05), ("wi", 76.0, 0.13), ("la!", 74.0, 0.5)],
    ),
    cry(17, T::Cry17, 0.3, &[("mm", 60.0, 0.55), ("la", 64.0, 0.22), ("la", 67.0, 0.22), ("li", 69.0, 0.22), ("la.", 67.0, 0.6)]),
    cry(
        18,
        T::Cry18,
        0.2,
        &[
            ("ba", 65.0, 0.14),
            ("ti!", 72.0, 0.34),
            ("", 0.0, 0.1),
            ("ba", 67.0, 0.12),
            ("ti", 72.0, 0.15),
            ("ba", 67.0, 0.12),
            ("ti!", 76.0, 0.45),
        ],
    ),
    cry(
        19,
        T::Cry19,
        0.15,
        &[("ne", 69.0, 0.16), ("ne", 69.0, 0.12), ("ne", 66.0, 0.16), ("ne", 71.0, 0.16), ("ne.", 69.0, 0.45)],
    ),
    cry(
        20,
        T::Cry20,
        0.15,
        &[
            ("mi", 64.0, 0.14),
            ("no", 66.0, 0.14),
            ("li", 69.0, 0.16),
            ("lo", 67.0, 0.3),
            ("", 0.0, 0.22),
            ("a", 62.0, 0.14),
            ("mi!", 55.0, 0.42),
        ],
    ),
    // Le plus célèbre de tous, chanté à la manière de chez nous.
    cry(30, T::Cry30, 1.0, &[("wo", 52.0, 0.5), ("lo", 59.0, 0.42), ("lo.", 57.0, 1.25)]),
    cry(42, T::Cry42, 1.0, &[("o", 45.0, 1.0), ("mm", 45.0, 1.4)]),
];

/// Rien ne passe au-dessus.
const TOP: f32 = 0.5;

/// La réplique que demandent ces mots, s'ils ne sont qu'un numéro.
pub fn asked(words: &str) -> Option<&'static Cry> {
    let number: u8 = words.trim().parse().ok()?;
    CRIES.iter().find(|c| c.number == number)
}

impl Cry {
    pub fn clip(&self) -> Clip {
        let long: f32 = self.score.iter().map(|(_, _, s)| s).sum();
        let mut clip = Clip::new(long + 0.15 + self.hall * 1.6, u32::from(self.number) * 53 + 9);
        let mut at = 0.02;
        for (say, note, seconds) in self.score {
            if !say.is_empty() {
                clip = clip.sing((at, *seconds), say, *note);
            }
            at += seconds;
        }
        let mut clip = clip.room(0.1 + self.hall * 0.3, 0.4 + self.hall * 1.4);
        // La fin de l'écho s'efface avant la fin du fichier.
        let n = clip.data.len();
        let tail = (n / 6).max(1);
        for k in 0..tail {
            clip.data[n - 1 - k] *= k as f32 / tail as f32;
        }
        // Toutes aussi fortes à l'oreille : c'est leur moment le plus fort qui compte, pas leurs claquements.
        let force = |part: &[f32]| (part.iter().map(|v| v * v).sum::<f32>() / part.len() as f32).sqrt();
        let loudest = clip.data.chunks((RATE * 0.15) as usize).map(force).fold(0.0, f32::max);
        clip.data.iter_mut().for_each(|v| *v = (*v * 0.15 / loudest / TOP).tanh() * TOP);
        clip
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_a_number_alone_is_a_cry() {
        assert_eq!(asked(" 11 ").map(|c| c.number), Some(11));
        assert_eq!(asked("30").map(|c| c.number), Some(30));
        for words in ["", "11 !", "onze", "21", "300", "-1", "1 1"] {
            assert!(asked(words).is_none(), "{words}");
        }
        assert!(CRIES.windows(2).all(|c| c[0].number < c[1].number));
    }

    #[test]
    fn cries_are_clean_and_short() {
        for cry in &CRIES {
            let data = cry.clip().data;
            let seconds = data.len() as f32 / RATE;
            let ends = data[0].abs().max(data[data.len() - 1].abs());
            assert!(data.iter().all(|v| v.is_finite()) && ends < 0.02 && seconds < 5.0, "{} : {ends} {seconds}", cry.number);
        }
    }
}
