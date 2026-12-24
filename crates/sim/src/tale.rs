//! Ce que chacun a fait, pour le raconter quand la partie est finie. Rien, dans le jeu, n'en dépend.

use serde::{Deserialize, Serialize};

use crate::works::Kind;
use crate::world::{Event, World};

/// Entre deux relevés, en pas de simulation : vingt secondes.
const SPAN: u32 = 400;

#[derive(Clone, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Tale {
    /// Tout ce qui est arrivé aux dépôts.
    pub gathered: i32,
    /// Ceux que l'on a formés. Les premiers habitants n'en sont pas.
    pub settlers: i32,
    pub soldiers: i32,
    /// Ceux qui sont tombés au combat, et les bâtiments que l'on nous a pris.
    pub lost: i32,
    pub built: i32,
    pub ruined: i32,
    /// Les pièces que les caravanes ont gagnées.
    pub traded: i32,
    /// Le moment où l'on a perdu.
    pub fell: Option<u32>,
    pub marks: Vec<Mark>,
}

/// Où l'on en était à ce moment.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
pub struct Mark {
    pub tick: u32,
    pub people: i32,
    pub soldiers: i32,
    pub gathered: i32,
}

impl World {
    /// Écrit au bilan de ce joueur. La partie gagnée, il n'y a plus rien à raconter.
    pub(crate) fn note(&mut self, player: u8, by: impl FnOnce(&mut Tale)) {
        if self.winner().is_none() {
            by(&mut self.tales[usize::from(player)]);
        }
    }

    /// Un relevé de temps en temps, et chaque fois que quelqu'un perd.
    pub(crate) fn tell(&mut self) {
        let mut someone = false;
        for event in &self.events {
            if let Event::Out(player) = event {
                self.tales[*player as usize].fell = Some(self.tick);
                someone = true;
            }
        }
        if !someone && (!self.tick.is_multiple_of(SPAN) || self.winner().is_some()) {
            return;
        }
        for (p, tale) in self.tales.iter_mut().enumerate() {
            let mine = || self.units.iter().filter(|u| usize::from(u.owner) == p && u.kind != Kind::Caravan);
            let (people, soldiers) = (mine().count() as i32, mine().filter(|u| u.kind.soldier()).count() as i32);
            tale.marks.push(Mark { tick: self.tick, people, soldiers, gathered: tale.gathered });
        }
    }
}
