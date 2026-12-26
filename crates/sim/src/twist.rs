//! Ce qui rend l'île vivante, et la partie plus rude. Chacun se coupe avant de commencer, dans les réglages avancés : la partie
//! se joue alors comme s'il n'existait pas. Toute nouveauté qui durcit la partie vient s'ajouter ici.

use serde::{Deserialize, Serialize};

use crate::lore::Gift;
use crate::mapgen::Rules;

/// L'ordre est celui des bits de `Cuts`, que gardent les parties enregistrées : on ajoute à la fin.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Twist {
    /// Le géant qui dort au milieu de l'île.
    Guardian,
    /// Ce que l'île fait d'elle-même : marées, forêt, brume, éruptions, long hiver.
    Temper,
    /// La neige, et les champs qui s'arrêtent.
    Winter,
    /// Les repas, et le bois que l'on brûle l'hiver.
    Hunger,
    /// La terre que salissent les fumées.
    Soot,
    /// Les mercenaires des comptoirs.
    Bands,
    /// Ceux qui se font un nom.
    Legends,
    /// Il couche les fumées, pousse les voiles et porte le feu.
    Wind,
    /// Les barrages, leurs lacs et leurs vagues.
    Dams,
}

impl Twist {
    pub const ALL: [Self; 9] = [
        Self::Guardian,
        Self::Temper,
        Self::Winter,
        Self::Hunger,
        Self::Soot,
        Self::Bands,
        Self::Legends,
        Self::Wind,
        Self::Dams,
    ];

    const fn bit(self) -> u16 {
        1 << self as u16
    }
}

/// Ce que l'on a coupé. D'ordinaire, rien.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Cuts(u16);

impl Cuts {
    pub const NONE: Self = Self(0);
    pub const ALL: Self = Self((1 << Twist::ALL.len()) - 1);

    pub fn has(self, twist: Twist) -> bool {
        self.0 & twist.bit() != 0
    }

    pub fn flip(&mut self, twist: Twist) {
        self.0 ^= twist.bit();
    }

    pub fn any(self) -> bool {
        self != Self::NONE
    }

    /// Rien que ce que le jeu connaît.
    pub fn valid(self) -> bool {
        self.0 & !Self::ALL.0 == 0
    }

    pub fn tidy(self) -> Self {
        Self(self.0 & Self::ALL.0)
    }
}

impl FromIterator<Twist> for Cuts {
    fn from_iter<I: IntoIterator<Item = Twist>>(all: I) -> Self {
        Self(all.into_iter().fold(0, |bits, twist| bits | twist.bit()))
    }
}

impl Rules {
    /// Cela existe-t-il dans cette partie ?
    pub fn plays(&self, twist: Twist) -> bool {
        !self.cuts.has(twist)
    }

    /// Ce que donne vraiment une découverte ou une tradition : ce qui n'aurait rien à épargner, sans hiver ou sans faim, en
    /// rapporte davantage.
    pub fn given(&self, (gift, by): (Gift, i32)) -> (Gift, i32) {
        let (cold, hungry) = (self.plays(Twist::Winter), self.plays(Twist::Hunger));
        match gift {
            Gift::Meal if !hungry => (Gift::Field, by),
            Gift::Fire if !hungry || !cold => (Gift::Wood, by / 5),
            Gift::Frost if !cold => (Gift::Field, 15),
            _ => (gift, by),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lore::{Creed, GIFTS};

    #[test]
    fn a_cut_is_one_bit_and_comes_back() {
        let mut cuts = Cuts::NONE;
        for twist in Twist::ALL {
            assert!(!cuts.has(twist) && Cuts::ALL.has(twist));
            cuts.flip(twist);
            assert!(cuts.has(twist) && cuts.valid());
        }
        assert_eq!((cuts, Twist::ALL.into_iter().collect()), (Cuts::ALL, Cuts::ALL));
        cuts.flip(Twist::Winter);
        assert!(!cuts.has(Twist::Winter) && cuts.any());
        // Un réglage venu d'une version plus récente ne garde que ce que l'on connaît.
        assert!(!Cuts(u16::MAX).valid() && Cuts(u16::MAX).tidy() == Cuts::ALL);
    }

    #[test]
    fn no_gift_is_left_without_a_use() {
        let usual = Rules::default();
        let bare = Rules { cuts: Cuts::ALL, ..usual };
        let mild = Rules { cuts: [Twist::Winter].into_iter().collect(), ..usual };
        for gift in Creed::ALL.iter().flat_map(|c| c.gifts()).chain([(Gift::Frost, 1)]) {
            assert_eq!(usual.given(gift), gift);
            let (kind, by) = bare.given(gift);
            assert!(!matches!(kind, Gift::Meal | Gift::Fire | Gift::Frost) && by > 0 && (kind as usize) < GIFTS);
            assert!(!matches!(mild.given(gift).0, Gift::Fire | Gift::Frost));
        }
        assert_eq!(mild.given((Gift::Meal, 10)), (Gift::Meal, 10));
    }
}
