//! Ce que l'on tire d'un modèle déjà assemblé : sa statue, d'une seule matière, et son portrait, coupé comme sur une médaille.

use bevy::prelude::*;

use super::library::Model;
use crate::relief::{smooth, value};

/// Ce dont on fait les statues : la pierre taillée, le bronze que le temps a verdi, la lumière.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Matter {
    Stone,
    Bronze,
    Light,
}

impl Matter {
    pub fn of(age: u8) -> Self {
        match age {
            0 | 1 => Self::Stone,
            2..=4 => Self::Bronze,
            _ => Self::Light,
        }
    }

    /// Son ton le plus sombre, le plus clair, et ce que le temps y a laissé.
    fn tones(self) -> [Vec3; 3] {
        match self {
            Self::Stone => [vec3(132.0, 125.0, 114.0), vec3(224.0, 217.0, 201.0), vec3(126.0, 150.0, 74.0)],
            Self::Bronze => [vec3(62.0, 45.0, 33.0), vec3(172.0, 122.0, 68.0), vec3(92.0, 156.0, 136.0)],
            Self::Light => [vec3(34.0, 120.0, 142.0), vec3(176.0, 240.0, 236.0), vec3(96.0, 196.0, 204.0)],
        }
    }
}

impl Model {
    /// Le coule tout entier dans cette matière. Ce qui était clair le reste un peu, pour que l'on y lise encore un visage.
    pub fn cast(&mut self, matter: Matter) {
        let [dark, bright, old] = matter.tones();
        for k in 0..self.pos.len() {
            let (p, up, mat) = (Vec3::from(self.pos[k]), self.nrm[k][1], self.mat[k]);
            let [r, g, b, open] = self.col[k];
            // Ce qu'une teinte colore est presque blanc : la peau reste claire, l'étoffe l'est moins.
            let part = match mat[3] {
                0..64 => 1.0,
                64..191 => 0.62,
                _ => 0.86,
            };
            let clear = (f32::from(r) * 0.3 + f32::from(g) * 0.55 + f32::from(b) * 0.15) / 255.0 * part;
            let tone = dark.lerp(bright, clear.powf(0.8));
            // Le vert vient d'en haut, par plaques, et dans ce qui était creux et sombre.
            let patch = value(vec2(p.x * 5.0 + p.y * 3.0, p.z * 5.0 - p.y * 4.0) + 40.0, 9);
            let aged = match matter {
                Matter::Stone => smooth(0.5, 0.8, patch) * smooth(0.25, 0.9, up) * 0.75,
                Matter::Bronze => (smooth(0.42, 0.75, patch) * smooth(-0.5, 0.9, up) + (0.35 - clear).max(0.0)).min(0.85),
                Matter::Light => smooth(0.4, 0.7, patch) * 0.5,
            };
            let [r, g, b] = tone.lerp(old, aged).to_array().map(|v| v.round() as u8);
            self.col[k] = [r, g, b, open];
            // Une lueur, pas un phare : on doit encore lire son visage.
            let glow = if matter == Matter::Light { 90 } else { 0 };
            self.mat[k] = [0, if matter == Matter::Light { 60 } else { 200 }, glow, 0];
        }
    }

    /// Ne garde que ce qui tient dans un cercle autour de `face`, vu dans cette direction. Au-dessus, coiffes et ramures ont
    /// plus de place : `high` au lieu de `wide`, mais sans rapetisser le visage.
    pub fn medal(&mut self, face: Vec3, way: Vec3, (wide, high): (f32, f32)) {
        let off = |p: Vec3| (p - face).reject_from_normalized(way);
        let reach = |p: Vec3| wide + (high - wide) * smooth(0.0, 0.8, off(p).normalize_or_zero().y);
        let out = |p: Vec3| off(p).length() > reach(p);
        let old = std::mem::take(&mut self.idx);
        let at = |k: u32| Vec3::from(self.pos[k as usize]);
        self.idx = old.chunks_exact(3).filter(|f| !f.iter().all(|k| out(at(*k)))).flatten().copied().collect();
        // Ce qui ne sert plus à aucun triangle ne compte pas dans le cadre.
        let mut used = vec![false; self.pos.len()];
        self.idx.iter().for_each(|k| used[*k as usize] = true);
        for (p, used) in self.pos.iter_mut().zip(used) {
            let q = Vec3::from(*p);
            if !used {
                *p = face.into();
            } else if out(q) {
                *p = (q - off(q) * (1.0 - reach(q) / off(q).length())).into();
            }
        }
    }
}
