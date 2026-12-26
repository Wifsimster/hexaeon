//! La mémoire d'une partie : d'où elle est partie, les ordres donnés, et ses grands moments. L'île se rejoue à l'identique
//! à partir de là : c'est ce que montre le film.

use std::sync::Arc;

use net::PROTOCOL;
use serde::{Deserialize, Serialize};
use sim::giant::RISE;
use sim::{Act, Biome, Event, Fame, GameMap, Kind, Legend, Make, Order, Relic, Save, World};

use crate::game::opening;

/// Deux morts aussi proches, en pas et en rayons d'hexagone, sont de la même bataille.
const TOGETHER: u32 = 500;
const NEAR: i32 = 14 * sim::grid::HEX;

/// On regarde si souvent, en pas, si le village est plus beau qu'avant.
const GLANCE: u32 = 600;

/// Ce qui mérite que l'on s'arrête.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub enum What {
    /// Ce joueur entre dans cette époque.
    Age(u8, u8),
    /// Tant de gens y sont tombés.
    Battle(u32),
    /// Ce joueur a perdu.
    Fell(u8),
    /// Sa Merveille est debout, puis elle s'est éveillée.
    Wonder(u8),
    Crowned(u8),
    /// Le gardien se lève, à cause de ce joueur.
    Giant(u8),
    /// Quelqu'un entre dans la légende, puis n'est plus.
    Famed(Hero),
    Mourned(Hero),
}

/// Une légende, telle qu'on la montre : le film en parle un peu avant qu'elle ne le soit.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Hero {
    pub owner: u8,
    pub name: u8,
    pub fame: Fame,
    pub kind: Kind,
    pub ground: Biome,
}

impl From<&Legend> for Hero {
    fn from(l: &Legend) -> Self {
        Self { owner: l.owner, name: l.name, fame: l.fame, kind: l.kind, ground: l.ground }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
pub struct Peak {
    pub what: What,
    /// Du premier au dernier instant.
    pub from: u32,
    pub to: u32,
    pub at: (i32, i32),
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Record {
    /// Les règles qui l'ont jouée : avec d'autres, les mêmes ordres feraient une autre partie.
    rules: u32,
    /// Reprise d'un jeu plus ancien, elle repart d'ici, et non du début.
    base: Option<Box<Save>>,
    orders: Vec<(u32, Vec<Order>)>,
    pub peaks: Vec<Peak>,
    /// Quand tout était joué, et ce que valait alors la partie.
    pub end: Option<(u32, u32)>,
    /// Son village à son plus beau moment : c'est lui que l'on retrouvera ailleurs, en ruines.
    #[serde(default)]
    pub prime: Option<Relic>,
}

impl Record {
    pub fn new(base: Option<Save>) -> Self {
        Self { rules: PROTOCOL, base: base.map(Box::new), orders: Vec::new(), peaks: Vec::new(), end: None, prime: None }
    }

    /// Se rejoue-t-elle encore pareil ?
    pub fn holds(&self) -> bool {
        self.rules == PROTOCOL
    }

    /// Le premier pas que l'on puisse revoir.
    pub fn start(&self) -> u32 {
        self.base.as_ref().map_or(0, |base| base.tick)
    }

    /// Le monde tel qu'il était à ce premier pas.
    pub fn world(&self, map: Arc<GameMap>, me: u8, online: bool) -> Option<World> {
        match &self.base {
            None => Some(opening(map, me, online)),
            Some(base) => World::resume(map, Save::clone(base)),
        }
    }

    /// Ces ordres partent à ce pas.
    pub fn send(&mut self, tick: u32, orders: &[Order]) {
        if !orders.is_empty() {
            self.orders.push((tick, orders.to_vec()));
        }
    }

    /// Ceux qui étaient partis à ce pas.
    pub fn orders(&self, tick: u32) -> &[Order] {
        self.orders.binary_search_by_key(&tick, |(t, _)| *t).map_or(&[], |k| &self.orders[k].1)
    }

    /// Ce qui vient de se passer, au dernier pas.
    pub fn note(&mut self, world: &World) {
        let now = world.tick;
        let home = |p: u8| world.map.terrain.grid.center(world.map.starts[usize::from(p)]);
        let wonder = |p: u8| world.wonder(p).map_or(home(p), |b| (b.x, b.z));
        for event in &world.events {
            let (what, at) = match event {
                Event::Died(u) if u.hp <= 0 => {
                    self.fell(now, (u.x, u.z));
                    continue;
                }
                Event::Epoch(p) => (What::Age(*p, world.age(*p)), home(*p)),
                Event::Out(p) => (What::Fell(*p), home(*p)),
                Event::Built(id) => match world.building(*id).filter(|b| b.make == Make::Wonder) {
                    Some(b) => (What::Wonder(b.owner), (b.x, b.z)),
                    None => continue,
                },
                Event::Crowned(p) => (What::Crowned(*p), wonder(*p)),
                Event::Famed(id) => match world.legend(*id).zip(world.unit(*id)) {
                    Some((l, u)) => (What::Famed(l.into()), (u.x, u.z)),
                    None => continue,
                },
                Event::Mourned(k) => match world.legends.get(*k) {
                    Some(l) => (What::Mourned(l.into()), l.statue.map_or(home(l.owner), |s| (s.x, s.z))),
                    None => continue,
                },
                Event::Giant(Act::Wakes, p) => {
                    let at = world.giant.as_ref().map_or(home(*p), |g| g.nest);
                    self.peaks.push(Peak { what: What::Giant(*p), from: now, to: now + RISE, at });
                    continue;
                }
                _ => continue,
            };
            self.peaks.push(Peak { what, from: now, to: now, at });
        }
    }

    /// Garde le village de cette personne s'il n'a jamais été aussi beau.
    pub fn admire(&mut self, world: &World, me: u8) {
        if world.tick.is_multiple_of(GLANCE)
            && let Some(now) = world.relic(me)
            && self.prime.as_ref().is_none_or(|was| was.weight() <= now.weight())
        {
            self.prime = Some(now);
        }
    }

    fn fell(&mut self, now: u32, (x, z): (i32, i32)) {
        let same = |p: &&mut Peak| {
            let near = (p.at.0 - x).abs().max((p.at.1 - z).abs()) < NEAR;
            matches!(p.what, What::Battle(_)) && now - p.to < TOGETHER && near
        };
        let Some(peak) = self.peaks.iter_mut().rev().take(12).find(same) else {
            self.peaks.push(Peak { what: What::Battle(1), from: now, to: now, at: (x, z) });
            return;
        };
        let What::Battle(n) = &mut peak.what else { return };
        *n += 1;
        // Le milieu de ceux qui sont tombés.
        let n = *n as i32;
        peak.to = now;
        peak.at = (peak.at.0 + (x - peak.at.0) / n, peak.at.1 + (z - peak.at.1) / n);
    }
}
