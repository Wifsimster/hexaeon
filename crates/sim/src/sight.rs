//! Le brouillard de guerre : ce que chacun voit de l'île, et ce qu'il se rappelle en avoir vu.
//!
//! Tout se déduit de la partie : rien ici n'entre dans son empreinte.

use crate::dam::Dam;
use crate::giant::LOOMS;
use crate::grid::{Grid, HALF_X, STEP_X, STEP_Z};
use crate::land::No;
use crate::lore::Gift;
use crate::mapgen::{Fog, Rules};
use crate::sea::Harbor;
use crate::temper::{FADE, Temper};
use crate::terrain::Water;
use crate::wonder::SHINES;
use crate::works::Make;
use crate::world::{Building, Task, Unit, World};

/// On regarde autour de soi tous les combien de pas.
const WATCH: u32 = 5;
const SECOND: u32 = 20;
/// Ce que l'on connaît des environs d'un endroit dont on nous parle.
const TOLD: i32 = 4000;

pub struct Sight {
    /// Un bit par joueur et par case : ce qu'il voit en ce moment, et ce qu'il a déjà vu.
    now: Vec<u8>,
    pub(crate) ever: Vec<u8>,
    /// Par joueur, les bâtiments des autres tels qu'il les a vus la dernière fois.
    pub(crate) memory: Vec<Vec<Building>>,
    /// Joueur après joueur, depuis combien de secondes il ne voit plus chaque case. Vide si la brume ne revient pas.
    pub(crate) unseen: Vec<u8>,
}

impl Sight {
    pub(crate) fn new(cells: usize, players: usize, rules: &Rules, temper: Temper) -> Self {
        let all = |yes| vec![if yes { u8::MAX } else { 0 }; cells];
        let unseen = if temper.under(rules) == Temper::Mist { vec![0; cells * players] } else { vec![] };
        Self { now: all(rules.fog == Fog::Clear), ever: all(rules.fog != Fog::Full), memory: vec![Vec::new(); players], unseen }
    }

    /// Une seconde de plus : la brume recouvre ce que l'on a quitté des yeux depuis trop longtemps, bâtiments compris.
    fn fade(&mut self, grid: &Grid, known: &[usize]) {
        for (p, unseen) in self.unseen.chunks_mut(grid.len()).enumerate() {
            known.iter().for_each(|&c| unseen[c] = 0);
            let bit = 1 << p;
            let mut lost = false;
            for ((unseen, now), ever) in unseen.iter_mut().zip(&self.now).zip(&mut self.ever) {
                *unseen = if now & bit != 0 || *ever & bit == 0 { 0 } else { *unseen + 1 };
                if *unseen >= FADE {
                    (*unseen, lost) = (0, true);
                    *ever &= !bit;
                }
            }
            if lost {
                self.memory[p].retain(|b| spotted(grid, &self.ever, p as u8, b));
            }
        }
    }
}

/// Les cases dont le milieu est à cette distance ou moins, ligne par ligne.
fn disc(grid: &Grid, (x, z): (i32, i32), r: i32, mut each: impl FnMut(usize)) {
    let first = (z - r + STEP_Z - 1).div_euclid(STEP_Z).max(0);
    let last = (z + r).div_euclid(STEP_Z).min(grid.h - 1);
    for row in first..=last {
        let away = row * STEP_Z - z;
        let half = (r * r - away * away).isqrt();
        let from = x - (row & 1) * HALF_X;
        let left = (from - half + STEP_X - 1).div_euclid(STEP_X).max(0);
        let right = (from + half).div_euclid(STEP_X).min(grid.w - 1);
        for c in left..=right {
            each((row * grid.w + c) as usize);
        }
    }
}

impl World {
    pub(crate) fn watch(&mut self) {
        if self.tick.is_multiple_of(WATCH) {
            self.chart();
            self.look_around();
        }
        if self.tick.is_multiple_of(SECOND) {
            // Un comptoir que l'on connaît reste sur la carte.
            let grid = self.land.grid();
            let known = self.posts.iter().filter_map(|p| grid.cell_at(p.x, p.z)).flat_map(|c| grid.within(c, 1));
            self.sight.fade(grid, &known.collect::<Vec<_>>());
        }
    }

    /// Combien de cases de terre ferme cette personne est la première des siens à voir.
    pub(crate) fn novel(&self, u: &Unit) -> usize {
        let far = u.view() * (100 + self.gift(u.owner, Gift::Sight)) / 100;
        let (ever, water, mut new) = (&self.sight.ever, &self.land.terrain.water, 0);
        disc(self.land.grid(), (u.x, u.z), far, |c| new += usize::from(ever[c] & 1 << u.owner == 0 && water[c] == Water::Land));
        new
    }

    /// Les yeux font le tour de l'île. Un bâtiment que l'on revoit est tel qu'il est ; s'il n'est plus là, on l'oublie.
    pub(crate) fn look_around(&mut self) {
        if self.rules.fog == Fog::Clear {
            return;
        }
        let grid = self.land.grid();
        let eyes: Vec<i32> = self.gifts.iter().map(|g| 100 + g[Gift::Sight as usize]).collect();
        // Des alliés voient par les mêmes yeux.
        let players = 0..self.out.len() as u8;
        let team = |p: u8| players.clone().filter(|q| self.allied(p, *q)).fold(0, |all, q| all | 1 << q);
        let teams: Vec<u8> = players.clone().map(team).collect();
        let Sight { now, ever, memory, .. } = &mut self.sight;
        now.fill(0);
        let folk = self.units.iter().map(|u| (u.owner, (u.x, u.z), u.view()));
        let houses = self.buildings.iter().map(|b| (b.owner, (b.x, b.z), b.view()));
        let ports = self.buildings.iter().filter(|b| b.done());
        let ships = ports.flat_map(|b| b.harbor.iter().flat_map(Harbor::lookouts).map(|(at, r)| (b.owner, at, r)));
        for (owner, at, r) in folk.chain(houses).chain(ships) {
            disc(grid, at, r * eyes[usize::from(owner)] / 100, |cell| now[cell] |= teams[usize::from(owner)]);
        }
        // Une Merveille qui s'éveille se voit de partout.
        for b in self.buildings.iter().filter(|b| b.slumber().is_some()) {
            disc(grid, (b.x, b.z), SHINES, |cell| now[cell] = u8::MAX);
        }
        // Un géant debout aussi.
        for g in self.giant.iter().filter(|g| !g.asleep()) {
            disc(grid, (g.x, g.z), LOOMS, |cell| now[cell] = u8::MAX);
        }
        ever.iter_mut().zip(&*now).for_each(|(ever, now)| *ever |= now);
        for (p, memory) in memory.iter_mut().enumerate() {
            let p = p as u8;
            let clear = |b: &Building| spotted(grid, now, p, b);
            memory.retain(|b| !clear(b));
            let seen = self.buildings.iter().filter(|b| b.owner != p && clear(b));
            // De loin, on ne sait rien de ce qui s'y prépare.
            let hidden = |b: &Building| {
                let (harbor, dam) = (b.harbor.as_ref().map(Harbor::glimpsed), b.dam.as_ref().map(Dam::glimpsed));
                Building { queue: Vec::new(), made: 0, rally: None, route: None, study: None, harbor, dam, ..b.clone() }
            };
            memory.extend(seen.map(hidden));
            memory.sort_unstable_by_key(|b| b.id);
        }
    }

    /// A-t-il encore cette case en tête ? Quand la brume revient, il faut y repasser avant qu'elle ne la reprenne.
    pub(crate) fn fresh(&self, player: u8, cell: usize) -> bool {
        let unseen = self.sight.unseen.get(usize::from(player) * self.land.grid().len() + cell);
        self.sight.ever[cell] & 1 << player != 0 && unseen.is_none_or(|n| *n < FADE / 2)
    }

    /// On lui a dit ce qu'il y a là.
    pub(crate) fn reveal(&mut self, player: u8, at: (i32, i32)) {
        let ever = &mut self.sight.ever;
        disc(self.land.grid(), at, TOLD, |cell| ever[cell] |= 1 << player);
    }

    fn marked(&self, cells: &[u8], player: u8, x: i32, z: i32) -> bool {
        self.land.grid().cell_at(x, z).is_some_and(|c| cells[c] & 1 << player != 0)
    }

    /// Ce joueur voit-il cet endroit en ce moment ?
    pub fn sees(&self, player: u8, x: i32, z: i32) -> bool {
        self.marked(&self.sight.now, player, x, z)
    }

    /// L'a-t-il déjà vu ?
    pub fn explored(&self, player: u8, x: i32, z: i32) -> bool {
        self.marked(&self.sight.ever, player, x, z)
    }

    /// Depuis combien de secondes il ne voit plus cet endroit, là où la brume revient : à `FADE`, elle l'a repris.
    pub fn unseen(&self, player: u8, x: i32, z: i32) -> u8 {
        let grid = self.land.grid();
        let known = |c: usize| self.sight.unseen.get(usize::from(player) * grid.len() + c).copied();
        grid.cell_at(x, z).and_then(known).unwrap_or(0)
    }

    /// Ce qu'il connaît de la terre ferme, en centièmes.
    pub fn charted(&self, player: u8) -> usize {
        let water = &self.land.terrain.water;
        let ever = self.sight.ever.iter().zip(water).filter(|(_, water)| **water == Water::Land);
        let (known, all) = ever.fold((0, 0), |(known, all), (ever, _)| (known + usize::from(ever >> player & 1), all + 1));
        known * 100 / all.max(1)
    }

    /// Voit-il ce bâtiment, au moins par un côté ?
    pub fn watches(&self, player: u8, b: &Building) -> bool {
        b.owner == player || spotted(self.land.grid(), &self.sight.now, player, b)
    }

    /// Les bâtiments des autres tels qu'il les a vus la dernière fois, par identifiant.
    pub fn recalls(&self, player: u8) -> &[Building] {
        &self.sight.memory[usize::from(player)]
    }

    /// Les bâtiments de ses adversaires, pour ce qu'il en sait. Ceux d'un vaincu ne comptent plus : tout le monde l'a appris.
    pub(crate) fn rumored(&self, player: u8) -> impl Iterator<Item = &Building> {
        let all = if self.rules.fog == Fog::Clear { &self.buildings[..] } else { self.recalls(player) };
        all.iter().filter(move |b| !self.allied(b.owner, player) && !self.out[usize::from(b.owner)])
    }

    pub fn recall(&self, player: u8, id: u32) -> Option<&Building> {
        let all = self.recalls(player);
        all.binary_search_by_key(&id, |b| b.id).ok().map(|k| &all[k])
    }

    /// Le terrain s'y prête-t-il ? On ne bâtit pas sur ce que l'on n'a jamais vu.
    pub fn fits(&self, player: u8, make: Make, x: i32, z: i32) -> Result<(), No> {
        match make {
            _ if !self.explored(player, x, z) => Err(No::Unknown),
            Make::Dam => self.spans(x, z),
            _ => self.land.fits(make, x, z),
        }
    }

    /// Un premier avis, bien plus vite rendu : on ne sait pas encore si cela fermerait un passage.
    pub fn stands(&self, player: u8, make: Make, x: i32, z: i32) -> Result<(), No> {
        match make {
            _ if !self.explored(player, x, z) => Err(No::Unknown),
            Make::Dam => self.spans(x, z),
            _ => self.land.stands(make, x, z),
        }
    }

    /// La cible est sortie de notre vue : on va voir là où elle était.
    pub(crate) fn lose(&mut self, k: usize, (x, z): (i32, i32)) {
        let u = &self.units[k];
        let to = self.land.region(u.x, u.z).and_then(|region| self.land.landing(x, z, region));
        match to {
            Some((cell, x, z)) => self.begin(k, Task::march(u.kind, x, z, cell)),
            None => self.finish(k),
        }
    }
}

fn spotted(grid: &Grid, now: &[u8], player: u8, b: &Building) -> bool {
    let Some(cell) = grid.cell_at(b.x, b.z) else { return false };
    std::iter::once(cell).chain(grid.near(cell)).any(|c| now[c] & 1 << player != 0)
}
