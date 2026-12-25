//! La Merveille : la dernière époque permet d'en bâtir une, une seule. Finie, elle s'éveille au vu de tous ; si elle tient
//! jusqu'au bout, la partie est gagnée. Tous les chiffres sont ici, sauf son prix, qui est dans `works`.

use crate::ages::AGES;
use crate::works::{Make, Stock};
use crate::world::{Building, Event, World};

/// Le temps qu'elle met à s'éveiller, en pas de simulation : cinq minutes.
pub const AWAKEN: u16 = 6000;
/// Ce que tout le monde voit autour d'elle, une fois finie.
pub const SHINES: i32 = 5000;
/// Combien l'ordinateur y envoie de bâtisseurs.
pub(crate) const MASONS: usize = 8;

impl Building {
    /// Ce qu'il lui reste avant de s'éveiller, en pas de simulation. `None` : ce n'est pas une Merveille finie.
    pub fn slumber(&self) -> Option<u16> {
        (self.make == Make::Wonder && self.done() && self.hp > 0).then(|| AWAKEN.saturating_sub(self.made))
    }
}

impl World {
    /// Toutes celles qui s'éveillent. Personne ne l'ignore, où qu'elles soient.
    pub fn wonders(&self) -> impl Iterator<Item = &Building> {
        self.buildings.iter().filter(|b| b.slumber().is_some())
    }

    /// La sienne, finie ou non.
    pub fn wonder(&self, player: u8) -> Option<&Building> {
        self.buildings.iter().find(|b| b.owner == player && b.make == Make::Wonder && b.hp > 0)
    }

    /// Celui dont la Merveille s'est éveillée. La partie est à lui.
    pub fn crowned(&self) -> Option<u8> {
        self.crowned
    }

    /// Parmi celles de ses adversaires, celle qui presse le plus.
    pub(crate) fn omen(&self, player: u8) -> Option<&Building> {
        self.wonders().filter(|b| !self.allied(b.owner, player)).min_by_key(|b| (b.slumber(), b.id))
    }

    /// Ce que demande la suite, vue de ce foyer : la prochaine époque, puis la Merveille.
    pub(crate) fn quest(&self, hearth: &Building) -> Option<Stock> {
        let next = hearth.age + 1;
        if usize::from(next) < AGES {
            return self.next_age(hearth).map(|to| hearth.ascent(to));
        }
        self.wonder(hearth.owner).is_none().then(|| Make::Wonder.price(hearth.ground, hearth.age))
    }

    /// Chaque Merveille s'éveille un peu plus. La première qui s'ouvre emporte la partie.
    pub(crate) fn kindle(&mut self) {
        for b in self.buildings.iter_mut().filter(|b| b.slumber().is_some_and(|left| left > 0)) {
            b.made += 1;
            if b.made == AWAKEN && self.crowned.is_none() {
                self.crowned = Some(b.owner);
                self.events.push(Event::Crowned(b.owner));
            }
        }
    }
}
