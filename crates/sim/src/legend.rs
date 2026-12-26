//! Les légendes : on n'en achète pas. Qui sort vivant de trois batailles, abat dix bêtes ou découvre l'île se fait un nom, et
//! reçoit un petit don. Un village n'en a qu'une de chaque sorte à la fois. Quand elle tombe, sa statue se dresse près du
//! foyer. Tous les chiffres sont ici.

use serde::{Deserialize, Serialize};

use crate::giant::HILL;
use crate::grid::HEX;
use crate::math::{around, hash_int, length};
use crate::terrain::{Biome, Water};
use crate::twist::Twist;
use crate::works::{Kind, Make};
use crate::world::{Event, Target, Task, Unit, World};

/// Ce qu'il faut avoir fait.
pub const BATTLES: u8 = 3;
pub const BEASTS: u8 = 10;
/// La part de la terre ferme que l'on a été le premier des siens à voir, en centièmes.
pub const SEEN: i32 = 50;
/// Une bataille est finie quand on n'a plus ni donné ni reçu de coup depuis ce temps. Elle ne compte que si l'on y a rendu
/// autant de points que l'on en a soi-même.
const HUSH: u32 = 400;
/// Une légende ne se remplace pas de sitôt : ce temps passe d'abord.
const GRIEF: u32 = 6000;
/// On regarde qui le mérite tous les combien de pas.
const JUDGE: u32 = 20;
/// Ce qu'elle a de plus, en centièmes : sa santé ; la force de ceux qui se battent près d'une légende de guerre, et jusqu'où ;
/// l'allonge et la force de qui chasse ; la vue et le pas de qui explore.
pub const TOUGH: i32 = 150;
pub const CHEER: i32 = 15;
pub const NEAR: i32 = 6 * HEX;
pub const AIM: i32 = 25;
pub const EYES: i32 = 50;
pub const STEP: i32 = 25;
/// En dessous de cette part de ce qu'il faut, en centièmes, il est trop tôt pour en parler.
const HOPE: i32 = 10;
/// Le socle d'une statue. On n'en dresse pas plus que cela par village.
pub const PLINTH: i32 = 420;
const STATUES: usize = 5;
/// Là où l'on passe souvent, on n'en met pas si l'on peut, ni trop près d'une autre.
const TRODDEN: i32 = 150;
const SPACED: i32 = 5 * HEX / 2;
/// Combien de noms on connaît. Les mots sont du côté de qui joue.
pub const NAMES: usize = 48;

/// Ce qui l'a rendue célèbre.
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
pub enum Fame {
    Battle,
    Hunt,
    Trail,
}

impl Fame {
    pub const ALL: [Self; 3] = [Self::Battle, Self::Hunt, Self::Trail];
}

/// Ce que quelqu'un a déjà fait dans cette partie.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Deeds {
    pub battles: u8,
    pub beasts: u8,
    /// Les cases qu'il a été le premier des siens à voir.
    pub seen: u16,
    /// La bataille en cours : ce que ses coups ont enlevé, et le dernier coup donné ou reçu.
    dealt: i32,
    last: u32,
}

#[derive(Clone, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Legend {
    /// Le même identifiant que son vivant.
    pub id: u32,
    pub owner: u8,
    pub fame: Fame,
    /// Son nom, dans la liste de qui joue.
    pub name: u8,
    pub since: u32,
    pub fell: Option<u32>,
    /// Ce dont on se souvient pour sa statue.
    pub kind: Kind,
    pub age: u8,
    pub ground: Biome,
    pub statue: Option<Statue>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Statue {
    pub x: i32,
    pub z: i32,
}

impl Legend {
    pub fn lives(&self) -> bool {
        self.fell.is_none()
    }

    pub(crate) fn digits(&self) -> [i32; 6] {
        let (x, z) = self.statue.map_or((-1, -1), |s| (s.x, s.z));
        [self.id as i32, i32::from(self.owner), i32::from(self.name), self.fell.map_or(-1, |t| t as i32), x, z]
    }
}

pub(crate) const fn statue_id(k: usize) -> u32 {
    HILL + 1 + k as u32
}

impl Deeds {
    pub(crate) fn digits(&self) -> [i32; 4] {
        [i32::from(self.battles) << 8 | i32::from(self.beasts), i32::from(self.seen), self.dealt, self.last as i32]
    }
}

impl Unit {
    /// Quelqu'un dont on peut se souvenir : ni une machine, ni qui n'est là que pour l'argent.
    fn someone(&self) -> bool {
        self.kind.soldier() && self.kind != Kind::Engine && self.hire.is_none()
    }

    /// Ce qu'une légende tient de plus.
    pub(crate) fn tough(&self) -> i32 {
        if self.fame.is_some() { TOUGH } else { 100 }
    }

    pub(crate) fn famed(&self, fame: Fame, more: i32) -> i32 {
        if self.fame == Some(fame) { more } else { 0 }
    }

    /// Où il en est, sur ce qu'il faut.
    fn worth_of(&self, fame: Fame, land: i32) -> (i32, i32) {
        match fame {
            Fame::Battle => (i32::from(self.deeds.battles), i32::from(BATTLES)),
            Fame::Hunt => (i32::from(self.deeds.beasts), i32::from(BEASTS)),
            Fame::Trail => (i32::from(self.deeds.seen), land * SEEN / 100),
        }
    }
}

impl World {
    pub fn legend(&self, id: u32) -> Option<&Legend> {
        self.legends.iter().find(|l| l.id == id)
    }

    /// Une légende de guerre est là : les siens se battent mieux autour d'elle.
    pub(crate) fn cheer(&self, u: &Unit) -> i32 {
        let near = |id: u32| self.unit(id).is_some_and(|v| length(v.x - u.x, v.z - u.z) < NEAR);
        let roused =
            |l| matches!(l, &Legend { fame: Fame::Battle, fell: None, id, owner, .. } if self.allied(owner, u.owner) && near(id));
        if u.kind.soldier() && self.legends.iter().any(roused) { CHEER } else { 0 }
    }

    /// Un coup donné, ou reçu.
    pub(crate) fn clash(&mut self, who: Option<Target>, dealt: i32) {
        let Some(Target::Unit(id)) = who else { return };
        let Ok(k) = self.units.binary_search_by_key(&id, |u| u.id) else { return };
        let (tick, u) = (self.tick, &mut self.units[k]);
        if u.someone() {
            (u.deeds.dealt, u.deeds.last) = (u.deeds.dealt.saturating_add(dealt), tick);
        }
    }

    pub(crate) fn felled(&mut self, by: Option<Target>) {
        let Some(Target::Unit(id)) = by else { return };
        if let Ok(k) = self.units.binary_search_by_key(&id, |u| u.id)
            && self.units[k].someone()
        {
            let beasts = &mut self.units[k].deeds.beasts;
            *beasts = beasts.saturating_add(1);
        }
    }

    /// Ce que les éclaireurs voient les premiers, juste avant que tous les yeux ne fassent le tour de l'île.
    pub(crate) fn chart(&mut self) {
        for k in 0..self.units.len() {
            let u = &self.units[k];
            if matches!(u.task, Task::Scout(_)) && u.someone() {
                let new = self.novel(u) as u16;
                let seen = &mut self.units[k].deeds.seen;
                *seen = seen.saturating_add(new);
            }
        }
    }

    /// Combien il y a de terre ferme sur l'île, en cases.
    pub(crate) fn ground(&self) -> i32 {
        self.land.terrain.water.iter().filter(|w| **w == Water::Land).count() as i32
    }

    /// Cette place est prise : celle qui l'a est en vie, ou l'on s'en souvient encore trop bien.
    fn held(&self, owner: u8, fame: Fame) -> bool {
        let recalled = |l: &Legend| l.fell.is_none_or(|t| self.tick < t + GRIEF);
        self.legends.iter().any(|l| (l.owner, l.fame) == (owner, fame) && recalled(l))
    }

    /// Par quoi il a le plus de chances de se faire un nom, où il en est, et sur combien.
    pub fn promise(&self, u: &Unit) -> Option<(Fame, i32, i32)> {
        if u.fame.is_some() || !u.someone() || !self.rules.plays(Twist::Legends) {
            return None;
        }
        let land = self.ground();
        let paths = Fame::ALL.into_iter().filter(|f| !self.held(u.owner, *f)).map(|f| (f, u.worth_of(f, land)));
        let paths = paths.map(|(f, (done, need))| (done * 100 / need.max(1), (f, done, need)));
        paths.filter(|(part, _)| *part >= HOPE).max_by_key(|(part, _)| *part).map(|(_, path)| path)
    }

    /// Qui s'est fait un nom ? S'ils sont plusieurs, celui qui en a fait le plus.
    pub(crate) fn exalt(&mut self) {
        if !self.tick.is_multiple_of(JUDGE) || !self.rules.plays(Twist::Legends) {
            return;
        }
        let tick = self.tick;
        for u in &mut self.units {
            let full = u.full();
            let deeds = &mut u.deeds;
            if deeds.dealt > 0 && tick - deeds.last >= HUSH {
                deeds.battles = deeds.battles.saturating_add(u8::from(deeds.dealt >= full));
                deeds.dealt = 0;
            }
        }
        let land = self.ground();
        for (player, fame) in (0..self.out.len() as u8).flat_map(|p| Fame::ALL.map(|f| (p, f))) {
            if self.held(player, fame) {
                continue;
            }
            let ready = |u: &&Unit| {
                let (done, need) = u.worth_of(fame, land);
                u.owner == player && u.hp > 0 && u.fame.is_none() && u.someone() && done >= need
            };
            let best = self.units.iter().filter(ready).max_by_key(|u| (u.worth_of(fame, land).0, u32::MAX - u.id));
            if let Some(id) = best.map(|u| u.id) {
                self.crown(id, fame);
            }
        }
    }

    /// Il a maintenant un nom. Un essai peut le donner à qui il veut.
    pub fn crown(&mut self, id: u32, fame: Fame) {
        let Ok(k) = self.units.binary_search_by_key(&id, |u| u.id) else { return };
        let taken = |name: usize| self.legends.iter().any(|l| usize::from(l.name) == name);
        let first = hash_int(self.map.luck(), id as i32) as usize % NAMES;
        let name = (0..NAMES).map(|n| (first + n) % NAMES).find(|n| !taken(*n)).unwrap_or(first) as u8;
        let u = &mut self.units[k];
        let before = u.full();
        u.fame = Some(fame);
        u.hp += u.full() - before;
        let (owner, kind, age, ground) = (u.owner, u.kind, u.age, u.ground);
        self.legends.push(Legend { id, owner, fame, name, since: self.tick, fell: None, kind, age, ground, statue: None });
        self.events.push(Event::Famed(id));
    }

    /// Elle est tombée : les siens lui dressent une statue près du foyer.
    pub(crate) fn mourn(&mut self, u: &Unit) {
        let Some(k) = self.legends.iter().position(|l| l.id == u.id && l.lives()) else { return };
        let raised = self.legends.iter().filter(|l| l.owner == u.owner && l.statue.is_some()).count();
        let at = if self.out[usize::from(u.owner)] || raised >= STATUES { None } else { self.plinth(u.owner) };
        let l = &mut self.legends[k];
        (l.fell, l.kind, l.age, l.ground) = (Some(self.tick), u.kind, u.age, u.ground);
        l.statue = at.map(|(x, z)| Statue { x, z });
        if let Some(at) = at {
            self.land.raise(statue_id(k), at);
        }
        self.events.push(Event::Mourned(k));
    }

    /// Une place en vue du foyer, plutôt à l'écart des chemins.
    fn plinth(&self, player: u8) -> Option<(i32, i32)> {
        let home = self.buildings.iter().find(|b| b.owner == player && b.make == Make::Hearth)?;
        let ring = |far: i32| (0..24).map(move |a| around(home.x, home.z, a, far));
        let places: Vec<(i32, i32)> = (7..20).flat_map(|r| ring(r * HEX / 2)).collect();
        let still = |&(x, z): &(i32, i32)| {
            let all = (0..8).map(|a| around(x, z, 3 * a, PLINTH)).chain([(x, z)]);
            all.map(|(x, z)| self.trails.at(x, z)).max().unwrap_or(0) < TRODDEN
        };
        let stones: Vec<Statue> = self.legends.iter().filter_map(|l| l.statue).collect();
        let apart = |&(x, z): &(i32, i32)| stones.iter().all(|s| length(s.x - x, s.z - z) >= SPACED);
        let fits = |at: &&(i32, i32)| self.land.rests(PLINTH, **at, false) && self.land.rests(PLINTH, **at, true);
        places.iter().filter(|at| still(at) && apart(at)).find(fits).or_else(|| places.iter().find(fits)).copied()
    }
}
