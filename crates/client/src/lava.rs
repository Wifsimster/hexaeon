//! Les coulées de lave, à l'écran : le sol qui se fend, la langue qui descend, la roche qu'elle laisse, et l'herbe qui revient.
//!
//! On dit seulement par où elle passe et où elle en est (`Lavas`) ; le reste est affaire d'œil. Son lit est mesuré en
//! arrière-plan (`lava/bed.rs`), puis tient en quelques nombres que les shaders prolongent d'un envoi à l'autre : voir `melt`
//! dans `common.wesl`.

mod bed;
mod toll;

use std::collections::HashSet;
use std::sync::Arc;

use bevy::camera::visibility::NoFrustumCulling;
use bevy::light::NotShadowCaster;
use bevy::mesh::MeshTag;
use bevy::prelude::*;
use bevy::tasks::{AsyncComputeTaskPool, Task, block_on, poll_once};
use sim::temper::RUMBLE;
use sim::{GameMap, Lava};

use self::bed::Bed;
pub use self::toll::Torch;
use crate::game::{Isle, Session};
use crate::land;
use crate::look::textures::plan;
use crate::look::veil::{self, Veil};
use crate::look::{MELTS, Paint, Paints, Sky};
use crate::relief::Relief;
use crate::temper::SECOND;

/// Une coulée, pour l'œil seulement : aucune règle ne la lit.
#[derive(Clone, Default, PartialEq, Debug)]
pub struct Molten {
    /// Les cases, du bord du cratère à son bout. La liste ne change pas de toute l'éruption.
    pub path: Vec<usize>,
    pub crater: usize,
    /// Pendant le grondement, de 0 à 1 : le sol se fend et rougeoie sur tout le trajet.
    pub warn: f32,
    /// Jusqu'où elle est descendue, en cases depuis la première ; et combien elle en prendra.
    pub head: f32,
    pub reach: f32,
    /// Tant de cases derrière la tête sont encore brûlantes ; au-delà, elle a durci.
    pub trail: f32,
    /// Elle finit dans l'eau.
    pub quenched: bool,
    /// Les secondes depuis la fin : la roche noire s'efface sous l'herbe neuve.
    pub age: f32,
}

/// Toutes celles du moment, trois au plus.
#[derive(Resource, Default)]
pub struct Lavas(pub Vec<Molten>);

/// Tout a disparu après tant de secondes ; tant de fois plus vite si une autre attend sa place.
const OVER: f32 = 180.0;
const HURRIES: f32 = 12.0;
/// De combien la tête est devant ce que les règles ont pris, en cases ; et jusqu'où elle entre dans l'eau.
const AHEAD: f32 = 1.0;
const INTO: f32 = 0.8;
/// On regarde ce que l'on voit d'une coulée à cet intervalle ; perdue de vue plus longtemps, on la retrouve telle qu'elle est.
const LOOKS: f32 = 0.2;
const FORGETS: f32 = 2.0;
/// Elle rejoint ce qu'on lui dit avec cette raideur, sans jamais dépasser cette vitesse, en cases par seconde.
const PULL: f32 = 4.0;
const FASTEST: f32 = 4.0;

/// Où elle en est à l'écran.
#[derive(Clone, Copy, Default, Debug, PartialEq)]
struct Phase {
    warn: f32,
    head: f32,
    trail: f32,
    age: f32,
    /// De combien le lac de lave est monté dans le cratère.
    rise: f32,
}

/// Une coulée à l'écran.
#[derive(Default)]
struct Flow {
    id: u32,
    path: Vec<usize>,
    crater: usize,
    /// Ce qu'on nous en a dit, la dernière fois qu'on l'a vue ; et si on ne nous en dit plus rien.
    told: Phase,
    reach: f32,
    quenched: bool,
    gone: bool,
    seen: bool,
    lost: f32,
    /// Son lit, et le sol sur lequel on l'a mesuré.
    coming: Option<Task<Site>>,
    base: Option<Arc<Relief>>,
    bed: Option<Arc<Bed>>,
    sheet: Option<Mesh>,
    now: Phase,
    /// La vitesse de sa tête, en cases par seconde ; ce qui a déjà coulé, en rayons, et à quelle vitesse.
    speed: f32,
    run: f32,
    pace: f32,
    /// Ce qui l'entoure est posé ; combien de cases ont déjà brûlé, et quels bâtiments.
    strewn: bool,
    taken: usize,
    homes: HashSet<u32>,
    /// L'herbe qui prend sur ses bords, ce qu'il lui reste à jeter, par sorte, et combien de fois elle l'a fait.
    catches: f32,
    due: [f32; 5],
    count: u32,
}

struct Site {
    bed: Bed,
    sheet: Option<Mesh>,
}

impl Flow {
    /// Ce qu'on nous en dit maintenant.
    fn hear(&mut self, told: Option<&Molten>) {
        self.gone = told.is_none();
        let Some(m) = told else { return };
        let told = Phase { warn: m.warn.clamp(0.0, 1.0), head: m.head.max(0.0), trail: m.trail, age: m.age.max(0.0), rise: 0.0 };
        if told.age < self.now.age - 1.0 || told.head < self.told.head - 0.5 {
            // Le même trajet, une autre éruption.
            self.lost = FORGETS;
        }
        (self.told, self.reach, self.quenched) = (told, m.reach, m.quenched);
    }

    /// Le sol reste fendu devant elle jusqu'à la fin, et le lac déborde tant qu'elle coule.
    fn aims(&self) -> (f32, f32) {
        let Phase { warn, head, age, .. } = self.told;
        match () {
            () if age > 0.0 || self.gone => (0.0, 0.0),
            () if head > 0.0 => (1.0, 1.0),
            () => (warn, 0.45 * warn),
        }
    }

    /// D'un coup, là où elle en est.
    fn leap(&mut self) {
        let (warn, rise) = self.aims();
        self.now = Phase { warn, rise, ..self.told };
        self.taken = 0;
        self.homes.clear();
        (self.speed, self.pace) = (0.0, if self.told.head > 0.0 && self.told.age <= 0.0 { 0.5 } else { 0.0 });
    }

    /// Un instant plus tard.
    fn step(&mut self, dt: f32) {
        let ((warn, rise), told) = (self.aims(), self.told);
        let now = &mut self.now;
        now.warn += (warn - now.warn).clamp(-0.12 * dt, 0.6 * dt);
        now.rise += (rise - now.rise).clamp(-0.05 * dt, 0.45 * dt);
        now.trail += (told.trail - now.trail).clamp(-1.5 * dt, 1.5 * dt);
        now.age = if self.gone { now.age + dt } else { told.age };
        // Un ressort sans rebond : elle ne recule jamais, et rien ne saute d'un envoi à l'autre.
        self.speed = (self.speed + ((told.head - now.head) * PULL * PULL - self.speed * 2.0 * PULL) * dt).clamp(0.0, FASTEST);
        now.head += self.speed * dt;
        let pours = match () {
            () if now.head <= 0.0 => 0.0,
            () if now.age > 0.0 => 0.0,
            () => 0.42 + 0.9 * self.speed,
        };
        self.pace += (pours - self.pace) * (dt * if pours > self.pace { 1.5 } else { 0.12 }).min(1.0);
        self.run += self.pace * dt;
    }

    /// Elle n'a plus rien à montrer.
    fn over(&self) -> bool {
        self.now.age >= OVER || self.gone && self.now.head <= 0.0 && self.now.warn <= 0.0 && self.now.rise <= 0.0
    }

    /// Ce qu'en lisent les shaders. Voir `melt`.
    fn told(&self, t: f32) -> [Vec4; 3] {
        let Phase { warn, head, trail, age, rise } = self.now;
        [vec4(head, self.speed, trail, warn), vec4(age, self.reach, t, 0.0), vec4(self.run, self.pace, rise, 0.0)]
    }
}

/// La carte de toutes les coulées, que l'on dessine en arrière-plan.
struct Work {
    ids: Vec<u32>,
    task: Task<(Image, Vec4)>,
}

#[derive(Resource, Default)]
struct Fires {
    island: Option<(Arc<GameMap>, u32)>,
    flows: Vec<Flow>,
    /// Celles de la carte, dans l'ordre.
    laid: Vec<u32>,
    work: Option<Work>,
    look: f32,
    last: u32,
    /// Une coulée attend qu'une ancienne lui laisse sa place.
    queue: bool,
}

/// Ce que l'on a posé pour cette coulée.
#[derive(Component)]
struct Ours(u32);

#[derive(Component)]
struct Sheet;

/// Ce que disent les règles d'une coulée, à cet instant : `part` est le bout de pas déjà joué. Son trajet s'arrête à la case d'eau
/// qui l'éteint ; `long` est ce que l'on en montrait déjà, que l'on ne raccourcit pas.
fn hears(lava: &Lava, tick: u32, part: f32, long: usize) -> Molten {
    let (reach, pace, hot) = (f32::from(lava.reach), Lava::PACE as f32, Lava::HOT as f32);
    let since = (f64::from(tick) - f64::from(lava.start)) as f32 + part;
    // La tête est au milieu d'une case quand les règles la prennent ; dans l'eau, elle s'avance encore un peu.
    let end = reach + if lava.quenched { INTO } else { 0.0 };
    let done = since - hot - reach * pace;
    Molten {
        path: lava.path[..long.max(shown(lava))].iter().map(|&c| c as usize).collect(),
        crater: lava.crater as usize,
        warn: (1.0 + since / RUMBLE as f32).clamp(0.0, 1.0),
        head: (since / pace + AHEAD).clamp(0.0, end),
        reach: end,
        // De quoi couvrir toutes les cases que les règles gardent fermées, et pas une de plus.
        trail: (end - (since - hot) / pace).clamp(0.0, hot / pace),
        quenched: lava.quenched,
        age: (done / SECOND as f32).max(0.0),
    }
}

/// Les cases que l'on montre : toutes celles qu'elle prendra, et l'eau où elle finit.
fn shown(lava: &Lava) -> usize {
    (usize::from(lava.reach) + usize::from(lava.quenched)).min(lava.path.len())
}

/// Ce que disent les règles, à cette image.
fn tell(session: Res<Session>, mut lavas: ResMut<Lavas>) {
    let now: Vec<Molten> = session.play.as_ref().map_or(vec![], |play| {
        let one = |lava: &Lava| {
            let same = |m: &&Molten| lava.path.iter().map(|&c| c as usize).zip(&m.path).all(|(a, b)| a == *b);
            let was = lavas.0.iter().filter(|m| m.path.len() <= lava.path.len()).find(same).map_or(0, |m| m.path.len());
            hears(lava, play.world.tick, play.part, was)
        };
        play.world.lavas().iter().filter(|l| l.reach > 0).map(one).collect()
    });
    if lavas.0 != now {
        lavas.0 = now;
    }
}

/// Rapproche ce que l'on montre de ce que l'on nous dit, sans rien trahir de ce que l'on ne voit pas.
fn follow(
    mut commands: Commands,
    time: Res<Time>,
    (session, isle, lavas): (Res<Session>, Res<Isle>, Res<Lavas>),
    (mut fires, mut sky): (ResMut<Fires>, ResMut<Sky>),
    ours: Query<(Entity, &Ours, Has<Sheet>)>,
) {
    if lavas.0.is_empty() && fires.flows.is_empty() && fires.island.is_none() {
        return;
    }
    let fires = &mut *fires;
    let island = session.play.as_ref().map(|play| (play.world.map.clone(), session.games));
    let same = match (&fires.island, &island) {
        (Some((a, x)), Some((b, y))) => Arc::ptr_eq(a, b) && x == y,
        (a, b) => a.is_none() && b.is_none(),
    };
    if !same {
        ours.iter().for_each(|(e, ..)| commands.entity(e).despawn());
        if sky.lava != Vec4::ZERO {
            sky.lava = Vec4::ZERO;
        }
        *fires = Fires { island, last: fires.last, ..default() };
    }
    let (Some(play), Some(relief)) = (&session.play, &isle.relief) else { return };
    let dt = time.delta_secs().min(0.1);
    fires.look -= dt;
    let look = fires.look <= 0.0;
    if look {
        fires.look = LOOKS;
    }
    let map = &play.world.map;
    let sees = |path: &[usize]| {
        path.iter().any(|&c| {
            let (x, z) = map.terrain.grid.center(c);
            play.sees(x, z)
        })
    };
    let same = |f: &Flow, m: &Molten| f.crater == m.crater && f.path == m.path;
    if look {
        fires.queue = false;
        for m in lavas.0.iter().filter(|m| !m.path.is_empty() && m.age < OVER) {
            if fires.flows.iter().any(|f| same(f, m)) || !sees(&m.path) {
                continue;
            }
            if fires.flows.len() < MELTS {
                fires.flows.push(Flow { path: m.path.clone(), crater: m.crater, lost: FORGETS, ..default() });
            } else {
                fires.queue = true;
            }
        }
    }
    for flow in &mut fires.flows {
        // Le volcan se réveille avant que l'herbe n'ait fini de revenir : elle se dépêche.
        if fires.queue && flow.gone {
            flow.now.age += HURRIES * dt;
        }
        if look {
            flow.seen = sees(&flow.path);
        }
        if flow.seen || flow.gone {
            flow.hear(lavas.0.iter().find(|m| same(flow, m)));
        }
        if !flow.seen {
            flow.lost += dt;
        }
        // On a bâti sur son trajet : le sol n'y est plus le même.
        let moved = flow.base.as_ref().is_none_or(|base| match relief.since(base) {
            Some(pads) => flow.bed.as_ref().is_some_and(|bed| pads.iter().any(|pad| pad.touches(bed.area))),
            None => true,
        });
        if moved && flow.coming.is_none() {
            let (map, relief, crater, path) = (map.clone(), relief.clone(), flow.crater, flow.path.clone());
            flow.base = Some(relief.clone());
            flow.coming = Some(AsyncComputeTaskPool::get().spawn(async move {
                let bed = Bed::new(&map, &relief, crater, &path);
                Site { sheet: bed.sheet(&relief), bed }
            }));
        }
        if let Some(site) = flow.coming.as_mut().and_then(|task| block_on(poll_once(task))) {
            fires.last += 1;
            // Le sol a changé sous elle : une autre nappe, et tout le reste demeure.
            for (e, _, sheet) in ours.iter().filter(|(_, o, _)| o.0 == flow.id) {
                if sheet {
                    commands.entity(e).despawn();
                } else {
                    commands.entity(e).insert(Ours(fires.last));
                }
            }
            (flow.id, flow.coming, flow.bed, flow.sheet) = (fires.last, None, Some(Arc::new(site.bed)), site.sheet);
        }
        // Rien ne bouge tant que sa carte n'est pas là, ni ce que l'on ne voit pas.
        if fires.laid.contains(&flow.id) && (flow.seen || flow.gone) {
            if flow.lost >= FORGETS && flow.seen {
                flow.leap();
            } else {
                flow.step(dt);
            }
            if flow.seen {
                flow.lost = 0.0;
            }
        }
    }
}

/// Dit aux matières où en est la lave, quand elles sont relues de toute façon, et leur donne la carte de son cours.
fn mold(
    (time, real, veil): (Res<Time>, Res<Time<Real>>, Res<Veil>),
    (mut fires, mut sky): (ResMut<Fires>, ResMut<Sky>),
    (paints, mut all, mut images): (Res<Paints>, ResMut<Assets<Paint>>, ResMut<Assets<Image>>),
) {
    if fires.flows.is_empty() && fires.laid.is_empty() || !veil.ripe(real.delta_secs()) {
        return;
    }
    let fires = &mut *fires;
    let done = fires.work.as_mut().and_then(|work| block_on(poll_once(&mut work.task)));
    if let Some(((image, place), work)) = done.and_then(|done| Some((done, fires.work.take()?))) {
        (sky.lava, fires.laid) = (place, work.ids);
        paints.burn(&images.add(image), &mut all);
    }
    fires.flows.retain(|f| !f.over());
    if fires.flows.is_empty() {
        sky.lava = Vec4::ZERO;
        (fires.laid, fires.work) = (Vec::new(), None);
        return;
    }
    let mut told = [Vec4::ZERO; 3 * MELTS];
    for (slot, id) in told.chunks_mut(3).zip(&fires.laid) {
        if let Some(flow) = fires.flows.iter().find(|f| f.id == *id) {
            slot.copy_from_slice(&flow.told(time.elapsed_secs_wrapped()));
        }
    }
    // Quand rien ne bouge, l'heure de l'envoi ne compte pas.
    let still = |(a, b): (&[Vec4], &[Vec4])| a[0] == b[0] && a[1].with_z(0.0) == b[1].with_z(0.0) && a[2] == b[2];
    if !sky.melts.chunks(3).zip(told.chunks(3)).all(still) {
        sky.melts = told;
    }
    let ready: Vec<(u32, Arc<Bed>)> = fires.flows.iter().filter_map(|f| Some((f.id, f.bed.clone()?))).collect();
    if fires.work.is_none() && !ready.iter().map(|(id, _)| *id).eq(fires.laid.iter().copied()) {
        let (ids, beds): (Vec<u32>, Vec<Arc<Bed>>) = ready.into_iter().unzip();
        let task = AsyncComputeTaskPool::get().spawn(async move {
            let (data, size, place) = bed::lay(&beds.iter().map(|b| &**b).collect::<Vec<_>>());
            (plan(&data, size), place)
        });
        fires.work = Some(Work { ids, task });
    }
}

/// Pose la nappe de chaque coulée, et l'ôte quand il n'en reste rien.
fn dress(
    mut commands: Commands,
    (mut fires, paints): (ResMut<Fires>, Res<Paints>),
    mut meshes: ResMut<Assets<Mesh>>,
    mut sheets: Query<(Entity, &Ours, &mut Visibility, &mut MeshTag), With<Sheet>>,
    others: Query<(Entity, &Ours), Without<Sheet>>,
) {
    let fires = &mut *fires;
    let gone = others.iter().filter(|(_, ours)| !fires.flows.iter().any(|f| f.id == ours.0));
    gone.for_each(|(e, _)| commands.entity(e).despawn());
    for (e, ours, mut seen, mut tag) in &mut sheets {
        let Some(flow) = fires.flows.iter().find(|f| f.id == ours.0) else {
            commands.entity(e).despawn();
            continue;
        };
        let rank = fires.laid.iter().position(|id| *id == ours.0);
        if let Some(rank) = rank.filter(|k| tag.value != *k as u32) {
            *tag = MeshTag::new(rank as u32);
        }
        let shown = rank.is_some() && (flow.now.head > 0.0 || flow.now.rise > 0.0);
        seen.set_if_neq(if shown { Visibility::Inherited } else { Visibility::Hidden });
    }
    for flow in &mut fires.flows {
        if let Some(mesh) = flow.sheet.take() {
            let look = (Mesh3d(meshes.add(mesh)), MeshMaterial3d(paints.lava.clone()), MeshTag::new(0));
            commands.spawn((Ours(flow.id), Sheet, look, Visibility::Hidden, NoFrustumCulling, NotShadowCaster));
        }
    }
}

pub struct LavaPlugin;

impl Plugin for LavaPlugin {
    fn build(&self, app: &mut App) {
        let all = (tell, follow, mold, dress, toll::strew, toll::burn, toll::spit).chain().after(land::settle).before(veil::lift);
        app.init_resource::<Lavas>().init_resource::<Fires>().add_systems(Update, all);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn told(head: f32, age: f32) -> Molten {
        Molten { path: (0..12).collect(), reach: 12.0, trail: 6.0, warn: 1.0, quenched: true, head, age, ..default() }
    }

    fn started(told: &Molten) -> Flow {
        let mut flow = Flow { path: told.path.clone(), ..default() };
        flow.hear(Some(told));
        flow.leap();
        flow
    }

    #[test]
    fn what_burns_is_what_the_rules_close() {
        for (reach, quenched) in [(14, false), (8, true), (1, true)] {
            let lava = Lava { path: (0..14).collect(), crater: 99, start: 6000, reach, quenched };
            let at = |tick: u32| hears(&lava, tick, 0.0, 0);
            assert_eq!(at(6000).path.len(), usize::from(reach) + usize::from(quenched), "l'eau où elle finit est du trajet");
            assert_eq!(hears(&lava, 6000, 0.0, 12).path.len(), 12.max(at(6000).path.len()), "on ne le raccourcit pas");
            assert!(at(6000 - RUMBLE).warn == 0.0 && at(6000 - RUMBLE).head == 0.0 && at(6000).warn == 1.0);
            for k in 0..u32::from(reach) {
                // Prise : on voit la tête dessus, et pas encore sur la suivante.
                let due = 6000 + k * Lava::PACE;
                let head = at(due).head;
                assert!((k as f32 + 0.5..k as f32 + 1.3).contains(&head), "{head} quand elle prend la case {k}");
                // Fermée : on la voit brûler jusqu'au bout.
                for tick in (due + 1..=due + Lava::HOT).step_by(7) {
                    let now = at(tick);
                    assert!(now.age <= 0.0 && now.head - (k as f32 + 0.5) < now.trail, "la case {k} est éteinte à {tick}");
                }
                let open = at(due + Lava::HOT + Lava::PACE);
                assert!(open.head - (k as f32 + 0.5) + 1e-3 > open.trail, "la case {k} brûle encore");
            }
            let last = 6000 + u32::from(reach) * Lava::PACE + Lava::HOT;
            assert!(at(last).age <= 0.0 && (at(last + 200).age - 10.0).abs() < 0.01);
        }
    }

    #[test]
    fn it_glides_between_two_words() {
        // Les règles n'en parlent que deux fois par seconde, par à-coups.
        for frames in [20, 60, 144] {
            let dt = 1.0 / frames as f32;
            let mut flow = started(&told(0.0, 0.0));
            let mut fastest = 0.0_f32;
            for k in 0..frames * 40 {
                let beat = k / (frames / 2);
                flow.hear(Some(&told((beat as f32 * 0.25).min(12.0), 0.0)));
                let was = flow.now;
                flow.step(dt);
                assert!(flow.now.head >= was.head, "elle recule à {}", was.head);
                fastest = fastest.max((flow.now.head - was.head) / dt);
                assert!(flow.now.head <= flow.told.head + 0.1, "elle devance ce que l'on en dit");
            }
            assert!(fastest > 0.3 && fastest < 1.5, "{fastest} cases par seconde");
            assert!((flow.now.head - 12.0).abs() < 0.05, "elle s'arrête à {}", flow.now.head);
        }
    }

    #[test]
    fn it_cools_from_its_source_and_leaves_nothing() {
        let mut flow = started(&told(12.0, 0.0));
        assert!(flow.fire(11.0).0 > 0.9 && flow.fire(1.0).0 < 0.1, "le bout est encore liquide, le haut a durci");
        let embers = |flow: &Flow| (0..12).map(|k| flow.fire(k as f32 + 0.5).1).collect::<Vec<_>>();
        let mut was = embers(&flow);
        for age in 1..180 {
            flow.hear(Some(&told(12.0, age as f32)));
            (0..20).for_each(|_| flow.step(0.05));
            let now = embers(&flow);
            assert!(now.iter().zip(&was).all(|(a, b)| *a <= b + 1e-4), "elle se rallume à {age} s");
            assert!(now.windows(2).all(|w| w[0] <= w[1] + 1e-4), "elle s'éteint d'abord en bas à {age} s");
            assert!(!flow.over(), "{age}");
            was = now;
        }
        assert!(was.iter().all(|e| *e == 0.0) && flow.now.warn == 0.0 && flow.now.rise == 0.0 && flow.boils() == 0.0);
        flow.hear(Some(&told(12.0, OVER)));
        flow.step(0.05);
        assert!(flow.over());
    }

    #[test]
    fn one_we_no_longer_hear_of_ends_all_the_same() {
        // Un grondement qui s'arrête là, et une coulée dont on ne dit plus rien.
        for (head, most) in [(0.0, 12.0), (5.0, OVER + 1.0)] {
            let mut flow = started(&told(head, 0.0));
            flow.hear(None);
            let mut spent = 0.0;
            while !flow.over() && spent < 500.0 {
                flow.step(0.1);
                spent += 0.1;
            }
            assert!(spent > 1.0 && spent < most, "{spent} s depuis {head}");
        }
    }
}
