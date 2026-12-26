//! Le brouillard de guerre à l'écran, et le sol tassé par les pas tel qu'on l'a vu la dernière fois.
//!
//! La simulation compte par cases ; ici, un cercle suit chacun au fil de sa marche, et ses bords sont flous.

use bevy::prelude::*;
use sim::giant::LOOMS;
use sim::grid::HEX;
use sim::sea::Harbor;
use sim::temper::FADE;
use sim::trails::{BEFORE, MESH};
use sim::wonder::SHINES;
use sim::{Fog, Temper};

use super::lamps::Lamps;
use super::streets::Streets;
use super::{Paint, Paints, Sky, textures};
use crate::game::{Play, Session};
use crate::giant::Scars;
use crate::relics;
use crate::relief::{place, smooth, unplace};
use crate::units::seen;

/// Le voile est redessiné à cet intervalle, en secondes.
const EVERY: f32 = 0.07;
/// Le temps de s'ouvrir devant quelqu'un, et de se refermer derrière.
const OPENS: f32 = 0.3;
const SHUTS: f32 = 1.1;
/// L'épaisseur du bord d'un cercle, en mailles, et de combien il déborde.
const EDGE: f32 = 3.4;
const OVER: f32 = 0.8;
/// La partie a sauté en avant de plus que cela : on relit tout ce que l'on connaît.
const LEAP: u32 = 40;
/// Là où la brume revient : tout pâlit ces dernières secondes, puis se couvre en ce temps-là.
const WANES: f32 = 25.0;
const CLOSES: f32 = 3.5;
/// On le dit ces secondes-là avant.
const SOON: u8 = 15;

#[derive(Resource, Default)]
pub struct Veil {
    game: u32,
    tick: u32,
    age: f32,
    w: usize,
    h: usize,
    /// Par maille de sol, de 0 à 1 : ce que l'on devrait voir, ce que l'on voit, ce que l'on connaît.
    aim: Vec<f32>,
    now: Vec<f32>,
    ever: Vec<f32>,
    worn: Vec<u8>,
    /// Ce qui reste des pas d'autrefois autour des ruines.
    old: Vec<u8>,
    /// La case sous chaque maille, ce qu'y est la terre en vrai, relue à ce pas, et telle qu'on l'a vue.
    cells: Vec<Option<usize>>,
    soil: Vec<f32>,
    dug: Option<u32>,
    pub earth: Vec<f32>,
    /// Là où la brume revient, ce qu'elle laisse encore, et le pas où on l'a relu.
    left: Vec<f32>,
    read: u32,
    /// Elle va reprendre quelque chose que l'on ne regarde plus.
    pub closing: bool,
    pub streets: Streets,
}

impl Veil {
    /// Le voile va-t-il se redessiner à cette image ? Toutes les matières sont alors relues : ce qui les change aussi attend ce
    /// moment, et ne coûte rien de plus.
    pub fn ripe(&self, dt: f32) -> bool {
        self.w == 0 || self.age + dt >= EVERY
    }

    /// Ce que l'on voit et ce que l'on connaît de cette maille. Au large, il n'y en a pas.
    pub fn at(&self, k: usize) -> Option<(f32, f32)> {
        Some((*self.now.get(k)?, *self.ever.get(k)?))
    }

    fn start(&mut self, play: &Play, game: u32) {
        let (w, h) = (play.world.trails.w, play.world.trails.h);
        let known = if play.world.rules.fog == Fog::Full { 0.0 } else { 1.0 };
        *self = Self { game, w, h, ..default() };
        (self.aim, self.now, self.ever, self.worn) = (vec![0.0; w * h], vec![0.0; w * h], vec![known; w * h], vec![0; w * h]);
        self.cells = (0..w * h).map(|k| self.middle(k)).map(|(x, z)| play.world.land.grid().cell_at(x, z)).collect();
        self.earth = vec![0.0; w * h];
        self.streets = Streets::new(play);
        self.old = relics::worn(play);
    }

    /// Ce qu'est devenue la terre, adouci : rien ne laisse deviner les cases.
    fn dig(&mut self, play: &Play) {
        let tick = play.world.tick;
        if self.dug.is_some_and(|was| tick.abs_diff(was) < 20) {
            return;
        }
        self.dug = Some(tick);
        let (w, h) = (self.w, self.h);
        let mut all: Vec<f32> = self.cells.iter().map(|c| c.map_or(0.0, |c| play.world.soil_in(c) as f32 / 100.0)).collect();
        for step in [1, w, 1, w, 1, w] {
            let was = all.clone();
            for k in step..w * h - step {
                all[k] = (was[k - step] + was[k] * 2.0 + was[k + step]) / 4.0;
            }
        }
        self.soil = all;
    }

    fn middle(&self, k: usize) -> (i32, i32) {
        let middle = |k: usize| k as i32 * MESH + MESH / 2 - BEFORE;
        (middle(k % self.w), middle(k / self.w))
    }

    /// Ce que l'on connaît, relu case par case, puis adouci. Ce que la brume va reprendre pâlit d'abord.
    fn known(&self, play: &Play) -> Vec<f32> {
        let (w, h) = (self.w, self.h);
        let known = |k: usize| {
            let (x, z) = self.middle(k);
            if !play.world.explored(play.me, x, z) {
                return 0.0;
            }
            let left = f32::from(FADE.saturating_sub(play.world.unseen(play.me, x, z)));
            0.72 + 0.28 * (left / WANES).min(1.0)
        };
        let mut all: Vec<f32> = (0..w * h).map(known).collect();
        for step in [1, w, 1, w] {
            let was = all.clone();
            for k in step..w * h - step {
                all[k] = (was[k - step] + was[k] * 2.0 + was[k + step]) / 4.0;
            }
        }
        // Le bord d'une case dépasse du cercle d'où on l'a vue.
        all.iter_mut().for_each(|v| *v = (*v * 1.6 - 0.6).max(0.0));
        all
    }

    /// Après un saut ou un retour en ligne.
    fn recollect(&mut self, play: &Play) {
        let (all, back) = (self.known(play), play.world.temper() == Temper::Mist);
        self.ever.iter_mut().zip(all).for_each(|(ever, all)| *ever = if back { all } else { ever.max(all) });
    }

    /// La brume se referme derrière soi, jamais là où l'on regarde.
    fn close(&mut self, play: &Play, dt: f32) {
        let tick = play.world.tick;
        if self.left.is_empty() || tick.abs_diff(self.read) >= 15 {
            (self.left, self.read) = (self.known(play), tick);
            self.closing = (0..self.left.len()).any(|k| {
                let (x, z) = self.middle(k);
                play.world.unseen(play.me, x, z) >= FADE - SOON && play.world.explored(play.me, x, z)
            });
        }
        for (ever, (now, left)) in self.ever.iter_mut().zip(self.now.iter().zip(&self.left)) {
            let least = now.max(*left);
            if *ever > least {
                *ever = (*ever - dt / CLOSES).max(least);
            }
        }
    }

    fn look_from(&mut self, (x, z): (f32, f32), view: i32) {
        let (r, unit) = (view as f32 / MESH as f32, HEX as f32 / MESH as f32);
        let (x, z) = (x * unit - 0.5, z * unit - 0.5);
        let (inside, outside) = (r + OVER - EDGE, r + OVER);
        let span =
            |c: f32, most: usize| ((c - outside).ceil().max(0.0) as usize, (c + outside).floor().min(most as f32 - 1.0) as usize);
        let ((i0, i1), (j0, j1)) = (span(x, self.w), span(z, self.h));
        for j in j0..=j1 {
            for i in i0..=i1 {
                let away = (i as f32 - x).powi(2) + (j as f32 - z).powi(2);
                if away < outside * outside {
                    let light = if away < inside * inside { 1.0 } else { (outside - away.sqrt()) / EDGE };
                    let at = &mut self.aim[j * self.w + i];
                    *at = at.max(light * light * (3.0 - 2.0 * light));
                }
            }
        }
    }

    /// La terre qu'un géant a mise à nu : rien ne le dit dans les règles, on l'ajoute à celle que les pas ont tassée.
    fn scar(&self, play: &Play, scars: &Scars, trodden: &mut [u8]) {
        let first = place(&play.world.map, -BEFORE, -BEFORE);
        let unit = HEX as f32 / MESH as f32;
        for &(at, wide, bare) in scars.0.iter().filter(|scar| scar.2 > 0.0) {
            let (p, r) = ((at - first) * unit - 0.5, wide * unit);
            let (low, high) = ((p - r).ceil().max(Vec2::ZERO).as_uvec2(), (p + r).floor().max(Vec2::ZERO).as_uvec2());
            for j in low.y..=high.y.min(self.h as u32 - 1) {
                for i in low.x..=high.x.min(self.w as u32 - 1) {
                    let soft = smooth(r, r * 0.55, vec2(i as f32, j as f32).distance(p));
                    let worn = &mut trodden[j as usize * self.w + i as usize];
                    *worn = (*worn).max((255.0 * bare * soft) as u8);
                }
            }
        }
    }

    fn update(&mut self, play: &Play, scars: &Scars, dt: f32) -> Option<[Image; 2]> {
        let (world, open) = (&play.world, play.open());
        self.aim.fill(if open { 1.0 } else { 0.0 });
        if !open {
            let first = place(&world.map, -BEFORE, -BEFORE);
            // Les siens, et ceux de ses alliés.
            for u in world.units.iter().filter(|u| play.ours(u.owner)) {
                let p = seen(play, u) - first;
                self.look_from((p.x, p.y), world.eyes(u.owner, u.kind.trade().view));
            }
            for b in world.buildings.iter().filter(|b| play.ours(b.owner)) {
                let p = place(&world.map, b.x, b.z) - first;
                self.look_from((p.x, p.y), world.eyes(b.owner, b.view()));
                // Un port voit de son quai, et du pont de son navire.
                for ((x, z), view) in b.harbor.iter().filter(|_| b.done()).flat_map(Harbor::lookouts) {
                    let p = place(&world.map, x, z) - first;
                    self.look_from((p.x, p.y), world.eyes(b.owner, view));
                }
            }
            // Une Merveille qui s'éveille se voit de partout.
            for b in world.wonders() {
                let p = place(&world.map, b.x, b.z) - first;
                self.look_from((p.x, p.y), SHINES);
            }
            // Un géant debout aussi.
            for g in world.giant.iter().filter(|g| !g.asleep()) {
                let p = place(&world.map, g.x, g.z) - first;
                self.look_from((p.x, p.y), LOOMS);
            }
        }
        let leapt = world.tick > self.tick + LEAP;
        if leapt {
            self.recollect(play);
        }
        self.tick = world.tick;
        let (up, down) = (dt / OPENS, dt / SHUTS);
        let mut trodden = textures::trodden(world);
        self.scar(play, scars, &mut trodden);
        self.dig(play);
        for k in 0..self.now.len() {
            let now = &mut self.now[k];
            *now += (self.aim[k] - *now).clamp(-down, up);
            self.ever[k] = self.ever[k].max(*now);
            if *now > 0.5 {
                self.worn[k] = trodden[k].max(self.old[k]);
                self.earth[k] = self.soil[k];
            }
        }
        if world.temper() == Temper::Mist && !open {
            self.close(play, dt);
        }
        self.streets.update(play, &self.now, leapt, dt)
    }

    fn image(&self) -> Image {
        let byte = |v: f32| (v * 255.0) as u8;
        let soil = |k: usize| (128.0 + self.earth[k] * 127.0) as u8;
        let texel = |k: usize| [self.worn[k], byte(self.now[k]), byte(self.ever[k]), soil(k)];
        textures::veil((self.w, self.h), (0..self.w * self.h).flat_map(texel).collect())
    }
}

/// Relit la partie plusieurs fois par seconde, et le montre à toutes les matières.
pub fn lift(
    time: Res<Time<Real>>,
    (session, scars): (Res<Session>, Res<Scars>),
    paints: Res<Paints>,
    (mut images, mut all, mut sky): (ResMut<Assets<Image>>, ResMut<Assets<Paint>>, ResMut<Sky>),
    (mut veil, mut lamps): (ResMut<Veil>, ResMut<Lamps>),
) {
    let (image, roads) = match &session.play {
        None if veil.w == 0 => return,
        None => {
            *veil = Veil::default();
            (sky.trail, sky.sun.w) = (Vec4::ZERO, 1.0);
            (textures::unveiled(), Some(Streets::none()))
        }
        Some(play) => {
            let anew = veil.w == 0 || veil.game != session.games;
            if anew {
                veil.start(play, session.games);
            }
            veil.age += time.delta_secs();
            if veil.age < EVERY && !anew {
                return;
            }
            let dt = std::mem::take(&mut veil.age).min(0.25);
            let roads = veil.update(play, &scars, dt);
            let first = place(&play.world.map, -BEFORE, -BEFORE);
            let unit = HEX as f32 / MESH as f32;
            let to = vec4(first.x, first.y, unit / veil.w as f32, unit / veil.h as f32);
            if sky.trail != to {
                sky.trail = to;
            }
            // Le large ne se couvre que tant que l'île reste à découvrir.
            let open = f32::from(u8::from(play.open() || play.world.rules.fog != Fog::Full));
            if sky.sun.w != open {
                sky.sun.w = open;
            }
            (veil.image(), roads)
        }
    };
    let (image, roads) = (images.add(image), roads.map(|all| all.map(|image| images.add(image))));
    let glow = lamps.fresh.take().map(|image| images.add(image));
    for handle in paints.all() {
        if let Some(mut p) = all.get_mut(handle) {
            p.trail = image.clone();
            if let Some([kerbs, lays]) = &roads {
                (p.kerbs, p.lays) = (kerbs.clone(), lays.clone());
            }
            if let Some(glow) = &glow {
                p.glow = glow.clone();
            }
        }
    }
}

/// La maille où tombe ce point. Au large, un numéro que n'a aucune maille.
pub fn cell(play: &Play, p: Vec2) -> usize {
    let ((x, z), trails) = (unplace(&play.world.map, p), &play.world.trails);
    let (i, j) = ((x + BEFORE).div_euclid(MESH), (z + BEFORE).div_euclid(MESH));
    let inside = (0..trails.w as i32).contains(&i) && (0..trails.h as i32).contains(&j);
    if inside { j as usize * trails.w + i as usize } else { usize::MAX }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_circle_opens_softly_and_leaves_a_memory() {
        let mut veil = Veil { w: 60, h: 60, aim: vec![0.0; 3600], now: vec![0.0; 3600], ever: vec![0.0; 3600], ..default() };
        veil.look_from((15.0, 15.0), 8 * HEX);
        let at = |i: usize, j: usize| veil.aim[j * 60 + i];
        assert_eq!((at(30, 30), at(30, 42), at(2, 2)), (1.0, 1.0, 0.0));
        let rim: Vec<f32> = (40..50).map(|j| at(30, j)).collect();
        assert!(rim.is_sorted_by(|a, b| a >= b), "{rim:?}");
        assert!(rim.iter().filter(|v| (0.05..0.95).contains(*v)).count() >= 2, "{rim:?}");
        // Au coin de l'île, le cercle est coupé sans déborder.
        veil.look_from((0.0, 0.0), 8 * HEX);
        assert_eq!(veil.aim[0], 1.0);
    }
}
