//! L'interface change de matière avec l'époque : cuir, bronze, tenture, tôle rivetée, écran, hologramme.
//! La disposition, les tailles et les raccourcis ne bougent jamais : seul l'habit change.

use bevy::ecs::spawn::SpawnIter;
use bevy::prelude::*;

use crate::palette::{AGES, rgb};

/// Ce qui est posé aux quatre coins d'un panneau.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Stud {
    None,
    /// Un petit losange, comme un clou de tapisserie.
    Diamond,
    Rivet,
    /// Une équerre de lumière.
    Bracket,
}

pub struct Theme {
    pub accent: u32,
    /// Le haut et le bas d'un panneau, et ce qu'il laisse voir du monde.
    panel: (u32, u32),
    alpha: f32,
    edge: u32,
    border: f32,
    /// Les coins, en partant d'en haut à gauche, dans le sens des aiguilles d'une montre.
    corners: [f32; 4],
    /// Un second trait, en retrait du bord.
    inlay: bool,
    stud: Stud,
    /// Le panneau éclaire autour de lui au lieu de faire de l'ombre.
    glow: bool,
    pub button: u32,
    pub button_lit: u32,
    /// Un choix retenu.
    pub chosen: u32,
    /// La chasse et la graisse des titres.
    pub width: f32,
    pub weight: u16,
}

pub const THEMES: [Theme; 6] = [
    // Pierre : du cuir tendu, taillé à la main.
    Theme {
        accent: AGES[0],
        panel: (0x3a2a20, 0x211712),
        alpha: 0.95,
        edge: 0x8a6443,
        border: 2.0,
        corners: [26.0, 15.0, 28.0, 13.0],
        inlay: false,
        stud: Stud::None,
        glow: false,
        button: 0x4a372a,
        button_lit: 0x644a37,
        chosen: 0x74371f,
        width: 1.0,
        weight: 700,
    },
    // Bronze et fer : un métal patiné, bordé d'un double trait.
    Theme {
        accent: AGES[1],
        panel: (0x1f3a37, 0x10211f),
        alpha: 0.95,
        edge: 0xb98142,
        border: 2.0,
        corners: [12.0; 4],
        inlay: true,
        stud: Stud::None,
        glow: false,
        button: 0x2a4a45,
        button_lit: 0x38625b,
        chosen: 0x66481f,
        width: 1.06,
        weight: 700,
    },
    // Médiéval : une tenture pourpre, clouée d'or.
    Theme {
        accent: AGES[2],
        panel: (0x3a1c38, 0x1e0f22),
        alpha: 0.96,
        edge: 0xc79a4b,
        border: 2.0,
        corners: [3.0; 4],
        inlay: true,
        stud: Stud::Diamond,
        glow: false,
        button: 0x4c284a,
        button_lit: 0x683863,
        chosen: 0x7d2f62,
        width: 0.88,
        weight: 800,
    },
    // Industriel : de la tôle et des rivets de laiton.
    Theme {
        accent: AGES[3],
        panel: (0x3a3c40, 0x1d1f22),
        alpha: 0.97,
        edge: 0x6d7076,
        border: 3.0,
        corners: [5.0; 4],
        inlay: false,
        stud: Stud::Rivet,
        glow: false,
        button: 0x4b4e54,
        button_lit: 0x63676e,
        chosen: 0x6a5521,
        width: 0.76,
        weight: 800,
    },
    // Atomique : un écran bombé, aux bords phosphorescents.
    Theme {
        accent: AGES[4],
        panel: (0x0c241d, 0x050f0c),
        alpha: 0.94,
        edge: 0x2a9a70,
        border: 1.0,
        corners: [20.0; 4],
        inlay: false,
        stud: Stud::None,
        glow: true,
        button: 0x12382c,
        button_lit: 0x1c5442,
        chosen: 0x146a4b,
        width: 1.0,
        weight: 600,
    },
    // Stellaire : un hologramme, presque rien.
    Theme {
        accent: AGES[5],
        panel: (0x12325a, 0x0a1730),
        alpha: 0.8,
        edge: 0x4f9fd8,
        border: 1.0,
        corners: [2.0, 24.0, 2.0, 24.0],
        inlay: false,
        stud: Stud::Bracket,
        glow: true,
        button: 0x1b4270,
        button_lit: 0x275c99,
        chosen: 0x1a6a9e,
        width: 1.22,
        weight: 550,
    },
];

impl Theme {
    /// Les coins d'une pièce ; ceux d'un bouton sont plus serrés que ceux d'un panneau.
    pub fn corners(&self, k: f32) -> BorderRadius {
        let [a, b, c, d] = self.corners.map(|r| px(r * k));
        BorderRadius::new(a, b, c, d)
    }

    pub fn edge(&self) -> Color {
        rgb(self.edge)
    }

    /// De quoi rendre un panneau tout à fait opaque.
    pub fn back(&self) -> BackgroundColor {
        BackgroundColor(rgb(self.panel.0))
    }

    pub fn panel(&self, node: Node) -> impl Bundle + use<> {
        let face = |c: u32| rgb(c).with_alpha(self.alpha);
        let shade = LinearGradient::to_bottom(vec![
            ColorStop::new(face(self.panel.0), percent(0)),
            ColorStop::new(face(self.panel.1), percent(100)),
        ]);
        let shadow = if self.glow {
            BoxShadow::new(rgb(self.accent).with_alpha(0.3), px(0), px(0), px(0), px(22))
        } else {
            BoxShadow::new(Color::BLACK.with_alpha(0.4), px(0), px(10), px(0), px(28))
        };
        (
            Node { border: px(self.border).all(), border_radius: self.corners(1.0), ..node },
            BackgroundGradient(vec![shade.into()]),
            BorderColor::all(self.edge()),
            shadow,
            Children::spawn(SpawnIter(self.trim().into_iter())),
        )
    }

    /// Les ornements d'un panneau, posés par-dessus sans rien déplacer.
    fn trim(&self) -> Vec<impl Bundle + use<>> {
        let mut all = Vec::new();
        let accent = rgb(self.accent);
        if self.inlay {
            let node = Node { left: px(4), right: px(4), top: px(4), bottom: px(4), border: px(1).all(), ..default() };
            let round = self.corners.map(|r| (r - 5.0).max(0.0));
            all.push((node, round, Color::NONE, self.edge().with_alpha(0.45), 0.0));
        }
        // Le bord gauche ou droit, haut ou bas, à tant de pixels.
        let corner = |k: usize, gap: f32, size: f32| {
            let at = |on: bool| if on { px(gap) } else { auto() };
            let (right, low) = (k == 1 || k == 2, k >= 2);
            Node {
                left: at(!right),
                right: at(right),
                top: at(!low),
                bottom: at(low),
                width: px(size),
                height: px(size),
                ..default()
            }
        };
        for k in 0..4 {
            match self.stud {
                Stud::None => {}
                Stud::Diamond => all.push((corner(k, -6.0, 9.0), [0.0; 4], accent.mix(&self.edge(), 0.6), Color::NONE, 45.0)),
                Stud::Rivet => all.push((corner(k, 3.0, 6.0), [3.0; 4], accent, Color::BLACK.with_alpha(0.5), 0.0)),
                // Sur les deux coins vifs seulement.
                Stud::Bracket if k == 0 || k == 2 => {
                    let mut node = corner(k, -3.0, 16.0);
                    node.border = if k == 0 {
                        UiRect { left: px(3), top: px(3), ..default() }
                    } else {
                        UiRect { right: px(3), bottom: px(3), ..default() }
                    };
                    all.push((node, [0.0; 4], Color::NONE, accent, 0.0));
                }
                Stud::Bracket => {}
            }
        }
        all.into_iter()
            .map(|(node, round, face, edge, turn)| {
                let [a, b, c, d] = round.map(px);
                (
                    Node { position_type: PositionType::Absolute, border_radius: BorderRadius::new(a, b, c, d), ..node },
                    BackgroundColor(face),
                    BorderColor::all(edge),
                    UiTransform::from_rotation(Rot2::degrees(turn)),
                    Pickable::IGNORE,
                )
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ui::{INK, NIGHT, SOFT};

    fn light(c: u32) -> f32 {
        let c = LinearRgba::from(rgb(c));
        0.2126 * c.red + 0.7152 * c.green + 0.0722 * c.blue
    }

    fn contrast(a: u32, b: u32) -> f32 {
        let (a, b) = (light(a) + 0.05, light(b) + 0.05);
        (a / b).max(b / a)
    }

    #[test]
    fn every_age_stays_readable() {
        for (k, t) in THEMES.iter().enumerate() {
            for face in [t.panel.0, t.panel.1, t.button, t.chosen] {
                assert!(contrast(INK, face) >= 4.5, "époque {k}, texte sur {face:06x}");
            }
            for face in [t.panel.0, t.panel.1] {
                assert!(contrast(SOFT, face) >= 4.5, "époque {k}, texte discret sur {face:06x}");
                assert!(contrast(t.accent, face) >= 3.0, "époque {k}, accent sur {face:06x}");
            }
            assert!(contrast(NIGHT, t.accent) >= 4.5, "époque {k}, texte sur l'accent");
        }
    }
}
