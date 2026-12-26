//! Le héraut : ce qui arrive loin des yeux, et pourquoi un ordre n'est pas suivi.

use bevy::prelude::*;
use sim::{Act, Band, Building, Dam, End, Event, Good, Kind, Make, Stock, Target, Task, Unit, World};

use crate::about::{self, Sign};
use crate::bustle;
use crate::camp;
use crate::eye::Eye;
use crate::game::{Play, Ran, Session, live};
use crate::guardian;
use crate::hud::WARN;
use crate::look::studio::{Order, Shot, Token};
use crate::mind;
use crate::port::{self, Doing};
use crate::relics::{ruins, title};
use crate::relief::place;
use crate::renown;
use crate::settings::Settings;
use crate::sound::{Fray, Noise, Sound, Who, nearby};
use crate::text::{Lang, T};
use crate::town::tall;
use crate::trade::posts;
use crate::ui::{BAD, GOOD, INK};

/// Le temps qu'une nouvelle reste affichée, et combien on en montre.
const SHOWN: f32 = 6.0;
const MOST: usize = 5;
/// Tant que l'on nous frappe au même endroit, on ne le redit pas avant ce délai.
const AGAIN: f32 = 12.0;
const SAME: f32 = 14.0;
/// Jusqu'où une case brûlante atteint le milieu de ce qu'elle touche.
const SCALD: f32 = 2.7;
/// La dernière minute d'une Merveille, en pas de simulation.
const SOON: u16 = 1200;
/// Un port que l'on n'assiège plus depuis ce temps : un autre siège se redira.
const CALMER: u32 = 1200;
/// Une partie qui a déjà duré tant de pas est une partie que l'on reprend.
const SETTLED: u32 = 200;
/// Jusqu'où, autour d'un de ses bâtiments, on est encore chez soi.
const HOME: f32 = 9.0;
/// Jusqu'où une vague qui passe explique un coup que personne n'a porté.
const WASH: f32 = 4.0;
/// Le temps que l'endroit clignote sur la petite carte.
pub const PULSE: f32 = 4.0;

#[derive(Clone, PartialEq, Debug)]
pub struct Notice {
    pub id: u32,
    pub sign: Sign,
    pub text: String,
    pub color: u32,
    pub place: Option<Vec2>,
    pub age: f32,
}

/// Est-il dans le lit que ce barrage tient à sec ?
fn wades(world: &World, dam: &Dam, u: &Unit) -> bool {
    world.land.cell(u.x, u.z).is_some_and(|c| dam.bed.contains(&(c as u32)))
}

#[derive(Resource, Default)]
pub struct Herald {
    pub notices: Vec<Notice>,
    /// La dernière nouvelle qui avait un lieu.
    pub last: Option<Vec2>,
    /// Les endroits qui clignotent, et depuis quand.
    pub pulses: Vec<(Vec2, f32)>,
    alarms: Vec<(Vec2, f32)>,
    count: u32,
    game: u32,
    refused: bool,
    /// Quand on a dit pour la dernière fois que la fumée salissait un champ.
    soot: Option<u32>,
    /// Et que la lave brûlait un bâtiment.
    lava: Option<u32>,
    /// Les adversaires dont on a annoncé l'assaut en cours.
    marching: Vec<u8>,
    /// Ceux dont un éclaireur a trouvé notre foyer. `None` : on n'a pas encore regardé.
    found: Option<Vec<u8>>,
    /// Les Merveilles dont on a dit qu'elles s'ouvrent dans une minute.
    soon: Vec<u32>,
    /// Nos ports assiégés, et quand ils l'étaient encore.
    sieges: Vec<(u32, u32)>,
    /// On a dit qu'une bande est à notre portée ; et les contrats, comptoir et fin, dont on a dit qu'ils s'achèvent.
    offered: bool,
    /// Les ruines que l'on a déjà trouvées. `None` : on n'a pas encore regardé.
    ruins: Option<Vec<u32>>,
    /// Et le gardien.
    giant: Option<bool>,
    /// On a dit que l'armée marche en rang.
    ranked: bool,
    ending: Vec<(u32, u32)>,
    /// La partie se jouait à plusieurs, à l'image d'avant.
    online: bool,
}

impl Herald {
    pub fn say(&mut self, sign: impl Into<Sign>, text: String, color: u32, place: Option<Vec2>) {
        // Répétée, une nouvelle ne prend pas une ligne de plus.
        if let Some(old) = self.notices.iter_mut().find(|n| n.text == text && n.place.is_none() && place.is_none()) {
            old.age = 0.0;
            return;
        }
        self.count += 1;
        self.notices.push(Notice { id: self.count, sign: sign.into(), text, color, place, age: 0.0 });
        if self.notices.len() > MOST {
            self.notices.remove(0);
        }
        if let Some(place) = place {
            self.last = Some(place);
        }
    }

    pub fn refuse(&mut self, text: String) {
        self.refused = true;
        self.say(Sign::Photo(Shot::Order(Order::Stop), 0), text, BAD, None);
    }

    /// On nous frappe, ou l'on frappe un allié.
    fn alarm(&mut self, at: Vec2, (text, color): (String, u32), sound: &mut Sound) {
        if let Some((_, age)) = self.alarms.iter_mut().find(|(p, age)| p.distance(at) < SAME && *age < AGAIN) {
            // Un combat qui dure repousse sa propre alarme.
            *age = age.min(AGAIN / 2.0);
            return;
        }
        self.alarms.push((at, 0.0));
        self.pulses.push((at, 0.0));
        sound.play(Noise::Alert);
        self.say(Token::Bell, text, color, Some(at));
    }

    fn hear(&mut self, (session, play): (&Session, &Play), event: &Event, lang: Lang, sound: &mut Sound) {
        let (world, me) = (&play.world, play.me);
        let at = |x, z| place(&world.map, x, z);
        let photo = |b: &Building| Sign::Photo(Shot::House(b.make, b.ground, b.age), usize::from(b.owner));
        // Ce qui s'écroule sous nos yeux s'entend, à qui que ce soit : voir `town::Falling`.
        if let Event::Fell(b) = event
            && b.done()
            && play.watches(b)
        {
            sound.crumble(bustle::matter(b) != Who::Wood, at(b.x, b.z), tall(b.make, b.ground, b.age));
        }
        match event {
            Event::Hurt { owner, x, z, by, .. } => {
                // Le feu, lui, crépite déjà.
                if by.is_some() && (*owner == me || play.sees(*x, *z)) {
                    let by = by.and_then(|by| if let Target::Unit(id) = by { world.unit(id) } else { None });
                    let noise = by.map_or(Noise::Hit, |u| match u.kind {
                        Kind::Warrior | Kind::Rider => Noise::blow(u.age),
                        Kind::Engine if u.shoots() => Noise::Blast,
                        Kind::Engine => Noise::Ram,
                        _ => Noise::Hit,
                    });
                    sound.play_at(noise, at(*x, *z));
                }
                if *owner == me {
                    // Le feu du volcan n'est la faute de personne.
                    let near = |e: &Event| matches!(e, Event::Blast { x: bx, z: bz } if at(*bx, *bz).distance(at(*x, *z)) < 4.0);
                    let wave = |h: sim::Held| {
                        let head = h.dam.head().map(|k| world.map.terrain.grid.center(h.dam.bed[k] as usize));
                        head.is_some_and(|(hx, hz)| at(hx, hz).distance(at(*x, *z)) < WASH)
                    };
                    let lava = || {
                        let hot = world.lavas().into_iter().flat_map(|l| l.path).filter(|&c| world.molten(c as usize));
                        let mut hot = hot.map(|c| world.map.terrain.grid.center(c as usize));
                        hot.any(|(cx, cz)| at(cx, cz).distance(at(*x, *z)) < SCALD)
                    };
                    let text = match by {
                        _ if play.events.iter().any(near) => T::Burned,
                        None if world.waters().any(wave) => match event {
                            Event::Hurt { on: Target::Building(_), .. } => T::WaveHits,
                            _ => T::WaveTakes,
                        },
                        None if lava() => match event {
                            Event::Hurt { on: Target::Building(_), .. } => T::LavaBurns,
                            _ => T::LavaTakes,
                        },
                        Some(Target::Beast(_)) => T::Mauled,
                        Some(Target::Giant) => T::Trampled,
                        // Personne n'a frappé : des flammèches, d'un toit à l'autre.
                        None => T::Caught,
                        _ => T::Attacked,
                    };
                    self.alarm(at(*x, *z), (lang.get(text).into(), BAD), sound);
                } else if play.ours(*owner) && matches!(by, Some(Target::Unit(_) | Target::Building(_))) {
                    // D'un allié, on n'annonce que ce qui touche à son village.
                    let near = |b: &Building| b.owner == *owner && at(b.x, b.z).distance(at(*x, *z)) < HOME;
                    if world.buildings.iter().any(near) {
                        let text = lang.with(T::AllyAttacked, session.name(*owner, lang));
                        self.alarm(at(*x, *z), (text, WARN), sound);
                    }
                }
            }
            // Une fois toutes les dix secondes, même quand tout le village y passe.
            Event::Scorched { building } if self.lava.is_none_or(|was| world.tick.abs_diff(was) > 200) => {
                if let Some(b) = world.building(*building).filter(|b| b.owner == me) {
                    self.lava = Some(world.tick);
                    let here = at(b.x, b.z);
                    self.alarms.push((here, 0.0));
                    self.pulses.push((here, 0.0));
                    sound.play(Noise::Alert);
                    self.say(photo(b), lang.get(T::LavaBurns).into(), BAD, Some(here));
                }
            }
            Event::Loosed { age, heavy, x, z } if play.sees(*x, *z) => sound.play_at(Noise::shot(*age, *heavy), at(*x, *z)),
            Event::Died(u) if u.owner == me || play.sees(u.x, u.z) => match u.kind {
                // Un engin ou un convoi ne tombe pas comme quelqu'un : il se disloque.
                Kind::Engine | Kind::Caravan => sound.crumble(u.age >= 3, at(u.x, u.z), 0.8),
                _ => sound.play_at(Noise::Fall, at(u.x, u.z)),
            },
            Event::Struck(id) | Event::Downed(id) => {
                if let Some(b) = play.beast(*id) {
                    let noise = if b.dead() { Noise::Fall } else { Noise::Hit };
                    sound.play_at(noise, at(b.x, b.z));
                }
            }
            Event::Placed(id) => {
                if let Some(b) = play.building(*id) {
                    sound.play_at(Noise::Placed, at(b.x, b.z));
                }
            }
            Event::Trained(id) if world.unit(*id).is_some_and(|u| u.owner == me) => sound.play(Noise::Ready),
            // Celle-là, tout le monde l'apprend.
            Event::Built(id) if world.building(*id).is_some_and(|b| b.make == Make::Wonder) => {
                let Some(b) = world.building(*id) else { return };
                let (noise, color) = if play.ours(b.owner) { (Noise::Epoch, GOOD) } else { (Noise::Alert, BAD) };
                let theirs = || lang.with(T::WonderTheirs, session.name(b.owner, lang));
                let (text, then) = match b.owner {
                    who if who == me => (lang.get(T::WonderMine).into(), T::WonderHold),
                    who if play.ours(who) => (theirs(), T::WonderGuard),
                    _ => (theirs(), T::WonderRaze),
                };
                sound.play(noise);
                self.pulses.push((at(b.x, b.z), 0.0));
                self.say(photo(b), format!("{text}, {}", lang.get(then)), color, Some(at(b.x, b.z)));
            }
            Event::Built(id) => {
                if let Some(b) = world.building(*id).filter(|b| b.owner == me) {
                    let text = lang.with(T::Finished, lang.get(about::make(b.make, b.ground, b.age).name));
                    sound.play(Noise::Built);
                    self.say(photo(b), text, GOOD, Some(at(b.x, b.z)));
                }
            }
            // Une fois par minute suffit, même quand tout le village y passe.
            Event::Sooted(id) if self.soot.is_none_or(|was| world.tick.abs_diff(was) > 1200) => {
                if let Some(b) = world.building(*id).filter(|b| b.owner == me) {
                    self.soot = Some(world.tick);
                    let text = lang.with(T::FieldSooted, lang.get(about::make(b.make, b.ground, b.age).name));
                    self.say(photo(b), text, WARN, Some(at(b.x, b.z)));
                }
            }
            Event::Rising(id) => {
                if let Some(b) = play.building(*id) {
                    sound.play_at(Noise::Placed, at(b.x, b.z));
                }
            }
            // Le foyer a sa propre annonce.
            Event::Risen(id) => {
                if let Some(b) = world.building(*id).filter(|b| b.owner == me && b.make != Make::Hearth) {
                    let mut text = lang.with(T::Renewed, lang.get(about::make(b.make, b.ground, b.age).name));
                    sound.play_at(Noise::Built, at(b.x, b.z));
                    // Et ceux que l'on y forme ont pris la tenue de l'époque.
                    let dressed = play.events.iter().find_map(|e| match e {
                        Event::Outfitted { house, count, .. } if house == id => Some(count),
                        _ => None,
                    });
                    if let Some(count) = dressed {
                        text = format!("{text} · {}", lang.with(T::Outfitted, count));
                    } else if world.renews(me) {
                        // Tout suit de soi-même : on ne dit que la fin.
                        let left = |b: &Building| b.owner == me && (b.rise.is_some() || world.next_age(b).is_some());
                        if world.buildings.iter().any(|b| b.make != Make::Hearth && left(b)) {
                            return;
                        }
                        text = lang.get(T::AllRenewed).into();
                    }
                    self.say(photo(b), text, GOOD, Some(at(b.x, b.z)));
                }
            }
            Event::Epoch(who) if *who == me => {
                sound.play(Noise::Epoch);
                // Ce avec quoi l'on bâtit désormais, et d'où cela sort.
                let age = world.age(me);
                if let Some(good) = Good::staple(age) {
                    let plant = world.buildings.iter().find(|b| b.owner == me && b.make == Make::Factory);
                    let name = lang.get(about::make(Make::Factory, play.home(), age).name);
                    let text = lang.with(T::NewStaple, lang.get(about::good(good)).to_lowercase());
                    let sign = Sign::Photo(Shot::House(Make::Factory, play.home(), age), usize::from(me));
                    self.say(sign, format!("{text} · {name}"), GOOD, plant.map(|b| at(b.x, b.z)));
                }
                if let Some(b) = world.stale(me).first().filter(|_| !world.renews(me)) {
                    let sign = Sign::Photo(Shot::House(b.make, b.ground, age), usize::from(me));
                    self.say(sign, lang.with(T::RenewLeft, lang.get(T::RenewAll)), INK, None);
                }
                if age == Make::Wonder.since() {
                    let name = lang.get(about::make(Make::Wonder, play.home(), age).name);
                    let sign = Sign::Photo(Shot::House(Make::Wonder, play.home(), age), usize::from(me));
                    self.say(sign, lang.with(T::WonderCalls, name), GOOD, None);
                }
            }
            // On ne le voit pas forcément, mais cela se sait.
            Event::Epoch(who) => {
                let sign =
                    Sign::Photo(Shot::House(Make::Hearth, world.map.home(usize::from(*who)), world.age(*who)), usize::from(*who));
                let text = lang.with(T::TheyRise, session.name(*who, lang));
                let text = format!("{text} · {}", lang.get(T::AGES[usize::from(world.age(*who))]));
                sound.play(Noise::Rival);
                self.say(sign, text, INK, None);
            }
            Event::Learned { player, house, lesson } if *player == me => {
                let home = play.home();
                let text = lang.with(T::Learned, lang.get(mind::name(*lesson, home)));
                let text = format!("{text} · {}", mind::gift(world.rules.given(lesson.find(home).gift), lang));
                sound.play(Noise::Idea);
                self.say(Sign::Photo(Shot::Lesson(*lesson), 0), text, GOOD, world.building(*house).map(|b| at(b.x, b.z)));
            }
            Event::Unearthed { player, ruin, lesson } if *player == me => {
                let home = play.home();
                let (sign, text) = match lesson {
                    Some(lesson) => {
                        let text = lang.with(T::Unearthed, lang.get(mind::name(*lesson, home)));
                        let gift = mind::gift(world.rules.given(lesson.find(home).gift), lang);
                        (Shot::Lesson(*lesson), format!("{text} · {gift}"))
                    }
                    None => (Shot::Ruin, lang.get(T::UnearthedAll).into()),
                };
                sound.play(Noise::Idea);
                let site = world.ruins.get(*ruin as usize).map(|r| at(r.x, r.z));
                self.say(Sign::Photo(sign, 0), text, GOOD, site);
            }
            Event::Giant(act, who) => self.rouse((session, play), *act, *who, lang, sound),
            Event::Famed(id) => {
                let Some(l) = world.legend(*id) else { return };
                let (name, sign) = (renown::whose((session, play), l, lang), Sign::Photo(renown::shot(l), usize::from(l.owner)));
                let text = format!("{} · {}", lang.with(T::LegendBorn, name), lang.get(renown::feat(l.fame)));
                let here = play.unit(*id).map(|u| at(u.x, u.z));
                sound.play(if l.owner == me { Noise::Famed } else { Noise::Rival });
                self.say(sign, text, if l.owner == me { GOOD } else { INK }, here);
            }
            Event::Mourned(k) => {
                let Some(l) = world.legends.get(*k) else { return };
                let (name, sign) = (renown::whose((session, play), l, lang), Sign::Photo(renown::shot(l), usize::from(l.owner)));
                let stone = l.statue.filter(|s| play.knows(s.x, s.z)).map(|s| at(s.x, s.z));
                let (text, ink) = match l.owner {
                    who if who == me => (if stone.is_some() { T::LegendStone } else { T::LegendGone }, WARN),
                    who => (T::LegendGone, if play.ours(who) { WARN } else { GOOD }),
                };
                sound.play(if play.ours(l.owner) { Noise::Mourned } else { Noise::Ready });
                self.say(sign, lang.with(text, name), ink, stone.filter(|_| l.owner == me));
            }
            Event::Followed(who, creed) => {
                let (sign, name) = (Sign::Photo(Shot::Creed(*creed), 0), lang.get(mind::creed(*creed)));
                if *who == me {
                    sound.play(Noise::Idea);
                    self.say(sign, lang.with(T::CreedKept, name), GOOD, None);
                } else {
                    self.say(sign, format!("{} · {name}", session.name(*who, lang)), INK, None);
                }
            }
            Event::Wares(good) => {
                let name = lang.get(about::good(*good)).to_lowercase();
                self.say(Sign::Good(*good), lang.with(T::NewWares, name), GOOD, None);
            }
            Event::Fell(b) if b.owner != me && b.make == Make::Wonder && b.done() => {
                let (noise, color) = if play.ours(b.owner) { (Noise::Alert, BAD) } else { (Noise::Triumph, GOOD) };
                sound.play(noise);
                self.say(photo(b), lang.with(T::WonderFell, session.name(b.owner, lang)), color, Some(at(b.x, b.z)));
            }
            Event::Brimmed(id) => {
                if let Some(b) = world.building(*id).filter(|b| b.owner == me) {
                    self.say(photo(b), lang.get(T::LakeFull).into(), GOOD, Some(at(b.x, b.z)));
                }
            }
            // Nos propres vannes, on sait que l'on vient de les ouvrir.
            Event::Burst { dam, owner, x, z, broke } => {
                let sign = Sign::Photo(Shot::Sluice, usize::from(*owner));
                let ours = |u: &Unit| play.ours(u.owner) && world.waters().any(|h| h.id == *dam && wades(world, h.dam, u));
                if *owner == me && *broke {
                    sound.play(Noise::Alert);
                    self.say(sign, lang.get(T::DamBroke).into(), BAD, Some(at(*x, *z)));
                } else if *owner != me && world.units.iter().any(ours) {
                    sound.play(Noise::Alert);
                    self.pulses.push((at(*x, *z), 0.0));
                    self.say(sign, lang.get(T::WaveComes).into(), BAD, Some(at(*x, *z)));
                }
            }
            // Celui que l'on démolit soi-même n'est pas une nouvelle.
            Event::Fell(b) if b.owner == me && b.done() && self.near_fight(at(b.x, b.z)) => {
                let text = lang.with(T::Lost, lang.get(about::name(b)));
                self.say(Token::Fallen, text, BAD, Some(at(b.x, b.z)));
            }
            Event::Out(who) if *who != me => {
                let name = session.name(*who, lang);
                self.say(Token::Banner, lang.with(T::Defeated, name), if play.ours(*who) { BAD } else { INK }, None);
            }
            Event::Out(who) if *who == me && play.fallen() => {
                sound.play(Noise::Defeat);
                self.say(Token::Fallen, lang.get(T::Fallen).into(), BAD, None);
            }
            Event::Sent { from, to, good, n } if *to == me || *from == me => {
                sound.play(Noise::Coin);
                if *to == me {
                    let name = lang.get(about::good(*good));
                    let text = lang.with(T::Gave, session.name(*from, lang));
                    self.say(Sign::Good(*good), format!("{text} · +{n} {name}"), GOOD, None);
                }
            }
            Event::Called { player, x, z } if *player == me => sound.play_at(Noise::Offer, at(*x, *z)),
            Event::Called { player, x, z } if play.ours(*player) => {
                sound.play(Noise::Alert);
                let sign = Sign::Photo(Shot::Order(Order::Rally), usize::from(*player));
                self.say(sign, lang.with(T::Called, session.name(*player, lang)), WARN, Some(at(*x, *z)));
            }
            Event::Led { player, on } if *player != me => {
                let name = session.name(*player, lang);
                let (token, text, color) = if *on { (Token::Solo, T::Away, WARN) } else { (Token::Multi, T::Returned, GOOD) };
                sound.play(Noise::Ready);
                self.say(token, lang.with(text, name), color, None);
            }
            Event::Charted(who) if *who == me => {
                let sign = Sign::Photo(Shot::Order(Order::Explore), usize::from(me));
                self.say(sign, lang.get(T::Charted).into(), INK, None);
            }
            Event::Traded { unit, .. } => {
                if let Some(u) = world.unit(*unit).filter(|u| u.owner == me) {
                    sound.play_at(Noise::Coin, at(u.x, u.z));
                }
            }
            Event::Landed { port, .. } => {
                if let Some(b) = world.building(*port).filter(|b| b.owner == me) {
                    sound.play_at(Noise::Coin, at(b.x, b.z));
                }
            }
            Event::Offer { from, to } => {
                let Some((from, to)) = world.building(*from).zip(world.building(*to)).filter(|(_, b)| b.owner == me) else {
                    return;
                };
                let text = if world.open(to) { T::Agreed } else { T::Offered };
                sound.play(Noise::Offer);
                self.say(photo(from), lang.with(text, session.name(from.owner, lang)), GOOD, Some(at(to.x, to.z)));
            }
            Event::Hired { player, post, more } => {
                let Some((sign, at)) = band(play, *post, *player) else { return };
                if *player == me {
                    let text = if *more { T::BandStay } else { T::BandHired };
                    sound.play(Noise::Coin);
                    self.say(sign, lang.with(text, camp::left(play, *post).0), GOOD, Some(at));
                    self.offered = true;
                } else if !more {
                    let color = if play.ours(*player) { INK } else { WARN };
                    self.say(sign, lang.with(T::BandTheirs, session.name(*player, lang)), color, Some(at));
                }
            }
            Event::Dismissed { player, post } if *player == me => {
                if let Some((sign, at)) = band(play, *post, *player) {
                    sound.play(Noise::Offer);
                    self.say(sign, lang.get(T::BandLeft).into(), INK, Some(at));
                }
            }
            Event::Looted { from, to, x, z, load } => {
                // Un navire coule avec son port : on dit lequel des deux on a perdu.
                let sunk = play
                    .events
                    .iter()
                    .any(|e| matches!(e, Event::Fell(b) if b.harbor.as_ref().is_some_and(|h| h.lane[0] == (*x, *z))));
                let (shot, lost) = if sunk { (Shot::Ship, T::Sunk) } else { (Shot::Folk(Kind::Caravan), T::Robbed) };
                let caravan = Sign::Photo(shot, usize::from(*from));
                if *from == me {
                    self.say(caravan, lang.get(lost).into(), BAD, Some(at(*x, *z)));
                } else if *to == Some(me) {
                    self.say(caravan, lang.with(T::Loot, gains(load, lang)), GOOD, Some(at(*x, *z)));
                }
            }
            _ => {}
        }
    }

    /// Un assaut qui se met en route contre nous ou un allié, d'un adversaire qui prévient. L'endroit d'où il part clignote.
    fn warn(&mut self, (session, play): (&Session, &Play), lang: Lang, sound: &mut Sound) {
        let world = &play.world;
        let whose = |id: u32| world.building(id).map(|b| b.owner).filter(|owner| play.ours(*owner));
        let foes = world.bots.iter().filter(|bot| !play.ours(bot.player));
        let coming = foes.filter_map(|bot| {
            let (target, squad) = bot.heralded()?;
            Some((bot.player, whose(target)?, squad))
        });
        let mut now = Vec::new();
        for (player, whose, squad) in coming {
            now.push(player);
            let Some(first) = squad.iter().find_map(|id| world.unit(*id)).filter(|_| !self.marching.contains(&player)) else {
                continue;
            };
            let at = place(&world.map, first.x, first.z);
            self.pulses.push((at, 0.0));
            sound.play(Noise::Alert);
            let sign = Sign::Photo(Shot::of(first.kind, first.ground), usize::from(player));
            let (text, color) = if whose == play.me { (T::Marching, BAD) } else { (T::AllyMarched, WARN) };
            self.say(sign, lang.with(text, session.name(player, lang)), color, None);
        }
        self.marching = now;
    }

    /// Un adversaire a trouvé notre village : jusque-là, il ne pouvait pas l'attaquer. Dit une fois, et pas à la reprise
    /// d'une partie.
    fn spot(&mut self, (session, play): (&Session, &Play), lang: Lang, sound: &mut Sound) {
        let world = &play.world;
        let us = |b: &&Building| b.owner == play.me && b.make == Make::Hearth;
        let knows = |p: &u8| !play.ours(*p) && world.recalls(*p).iter().any(|b| us(&b));
        let now: Vec<u8> = world.bots.iter().map(|bot| bot.player).filter(knows).collect();
        let was = self.found.replace(now.clone()).unwrap_or_else(|| now.clone());
        // Des alliés l'apprennent ensemble : on ne le dit qu'une fois.
        let told = |p: u8| was.iter().chain(now.iter().take_while(|q| **q < p)).any(|q| world.allied(*q, p));
        for player in now.iter().copied().filter(|p| !told(*p)) {
            let scout = play.units().find(|u| u.owner == player && matches!(u.task, Task::Scout(_)));
            let at = scout.map(|u| place(&world.map, u.x, u.z));
            self.pulses.extend(at.map(|at| (at, 0.0)));
            sound.play(Noise::Alert);
            let sign = Sign::Photo(Shot::Folk(Kind::Hunter), usize::from(player));
            self.say(sign, lang.with(T::Spotted, session.name(player, lang)), WARN, at);
        }
    }

    /// Des soldats tiennent le rivage d'un de nos ports : son navire attend. Dit une fois par siège.
    fn besieged(&mut self, play: &Play, lang: Lang, sound: &mut Sound) {
        let world = &play.world;
        let now = world.tick;
        self.sieges.retain(|(_, last)| now.abs_diff(*last) < CALMER);
        for b in world.buildings.iter().filter(|b| b.owner == play.me && b.done() && port::doing(play, b) == Some(Doing::Kept)) {
            if let Some((_, last)) = self.sieges.iter_mut().find(|(port, _)| *port == b.id) {
                *last = now;
                continue;
            }
            self.sieges.push((b.id, now));
            let at = place(&world.map, b.x, b.z);
            sound.play(Noise::Alert);
            self.pulses.push((at, 0.0));
            self.say(Sign::Photo(Shot::Ship, usize::from(play.me)), lang.get(T::ShipKept).into(), WARN, Some(at));
        }
    }

    /// La dernière minute d'une Merveille, dite une fois.
    fn hasten(&mut self, play: &Play, lang: Lang, sound: &mut Sound) {
        for b in play.world.wonders().filter(|b| b.slumber().is_some_and(|left| left > 0 && left <= SOON)) {
            if self.soon.contains(&b.id) {
                continue;
            }
            self.soon.push(b.id);
            let (at, ours) = (place(&play.world.map, b.x, b.z), play.ours(b.owner));
            let text = lang.with(T::WonderSoon, lang.get(about::make(b.make, b.ground, b.age).name));
            sound.play(if ours { Noise::Soon } else { Noise::Alert });
            self.pulses.push((at, 0.0));
            self.say(
                Sign::Photo(Shot::House(b.make, b.ground, b.age), usize::from(b.owner)),
                text,
                if ours { GOOD } else { BAD },
                Some(at),
            );
        }
    }

    /// Les mercenaires : une fois, qu'on a de quoi en engager ; puis, pour chaque contrat, qu'il finit bientôt.
    fn hire(&mut self, play: &Play, lang: Lang, sound: &mut Sound) {
        let (world, me) = (&play.world, play.me);
        let have = world.stock[usize::from(me)][Good::Coin as usize];
        for (post, _) in posts(play) {
            let Some((sign, at)) = band(play, post, me) else { continue };
            let (text, left) = camp::left(play, post);
            let end = (post, world.tick + left);
            match world.band(me, post) {
                Band::Ready if !self.offered && world.fee(me, post).is_some_and(|fee| fee <= have) => {
                    self.offered = true;
                    sound.play(Noise::Offer);
                    self.say(sign, lang.get(T::BandWaits).into(), GOOD, Some(at));
                }
                Band::Ours(_) if left <= camp::SOON && !self.ending.contains(&end) => {
                    self.ending.push(end);
                    sound.play(Noise::Ready);
                    let near = world.units.iter().find(|u| play.leads(u) && u.hire.is_some_and(|h| h.post == post));
                    let at = near.map_or(at, |u| place(&world.map, u.x, u.z));
                    self.say(sign, lang.with(T::BandSoon, text), WARN, Some(at));
                }
                _ => {}
            }
        }
    }

    /// La première fois que l'on part en rang, comment faire autrement.
    fn ranks(&mut self, play: &Play, lang: Lang) {
        if !self.ranked && play.world.units.iter().any(|u| u.owner == play.me && u.ranked()) {
            self.ranked = true;
            self.say(Sign::Photo(Shot::Order(Order::Move), 0), lang.get(T::Ranked).into(), INK, None);
        }
    }

    /// Des ruines que l'on vient de trouver. À la reprise d'une partie, on les connaissait déjà.
    fn unveil(&mut self, play: &Play, lang: Lang, sound: &mut Sound) {
        let known: Vec<u32> = ruins(play).map(|(k, _)| k).collect();
        let was = self.ruins.replace(known.clone()).unwrap_or_else(|| if play.world.tick > SETTLED { known } else { Vec::new() });
        // La partie finie, toute l'île se montre : ce n'est plus une trouvaille.
        for (k, ruin) in ruins(play).filter(|(k, r)| !was.contains(k) && r.left > 0 && !play.over()) {
            let at = place(&play.world.map, ruin.x, ruin.z);
            sound.play(Noise::Offer);
            self.pulses.push((at, 0.0));
            self.say(Sign::Photo(Shot::Ruin, 0), lang.with(T::RuinsFound, title(play, k, lang)), GOOD, Some(at));
        }
    }

    /// Ce qui arrive au gardien : toute l'île le sent, et l'on dit à cause de qui, ou grâce à qui.
    fn rouse(&mut self, (session, play): (&Session, &Play), act: Act, who: u8, lang: Lang, sound: &mut Sound) {
        let Some(g) = &play.world.giant else { return };
        let (mine, ours) = (who == play.me, play.ours(who));
        let at = play.giant().map(|g| place(&play.world.map, g.x, g.z));
        let (me, them, ink, noise) = match act {
            Act::Stirs => {
                (T::StirsYou, T::StirsThem, if mine { WARN } else { INK }, if mine { Noise::Alert } else { Noise::Rival })
            }
            Act::Wakes => (T::WakesYou, T::WakesThem, if ours { BAD } else { WARN }, Noise::Alert),
            Act::Goes(End::Sated) => (T::GoesSated, T::GoesSated, INK, Noise::Ready),
            Act::Goes(End::Beaten) => (T::BeatenYou, T::BeatenThem, if ours { GOOD } else { INK }, Noise::Triumph),
            Act::Goes(End::Soothed) => (T::SoothedYou, T::SoothedThem, if ours { GOOD } else { INK }, Noise::Triumph),
            Act::Settles => (T::SettlesYou, T::SettlesThem, if ours { GOOD } else { INK }, Noise::Ready),
        };
        let text = match act {
            Act::Goes(End::Beaten) if mine => lang.with(me, gains(&g.spoils(), lang)),
            _ if mine => lang.get(me).into(),
            _ => lang.with(them, session.name(who, lang)),
        };
        sound.play(noise);
        if matches!(act, Act::Stirs | Act::Wakes) {
            self.pulses.extend(at.map(|at| (at, 0.0)));
        }
        self.say(Sign::Photo(Shot::Giant(g.ground), 0), text, ink, at);
    }

    /// Sa colline, que l'on vient de trouver.
    fn unearth(&mut self, play: &Play, lang: Lang, sound: &mut Sound) {
        let known = play.giant().is_some();
        let was = self.giant.replace(known).unwrap_or(known && play.world.tick > SETTLED);
        if let Some(g) = play.giant().filter(|g| !was && g.asleep() && !play.over()) {
            let at = place(&play.world.map, g.x, g.z);
            sound.play(Noise::Offer);
            self.pulses.push((at, 0.0));
            let text = lang.with(T::GiantFound, lang.get(guardian::name(g.ground)));
            self.say(Sign::Photo(Shot::Giant(g.ground), 0), text, INK, Some(at));
        }
    }

    fn near_fight(&self, at: Vec2) -> bool {
        self.alarms.iter().any(|(p, _)| p.distance(at) < SAME)
    }
}

/// Ce que l'on gagne d'un coup : +400 nourriture, +100 bois.
fn gains(load: &Stock, lang: Lang) -> String {
    let got = Good::ALL.into_iter().filter(|g| load[*g as usize] > 0);
    let got: Vec<String> = got.map(|g| format!("+{} {}", load[g as usize], lang.get(about::good(g)))).collect();
    got.join(", ")
}

/// La photo d'une bande aux couleurs de ce joueur, et son comptoir, si on le connaît.
fn band(play: &Play, post: u32, player: u8) -> Option<(Sign, Vec2)> {
    let (_, at) = posts(play).find(|(k, _)| *k == post)?;
    let shot = Shot::of(at.band()[0], at.ground);
    Some((Sign::Photo(shot, usize::from(player)), place(&play.world.map, at.x, at.z)))
}

/// Un coup entre joueurs, à l'écran ou près de chez soi. Une chasse n'en est pas un, ni le feu du volcan.
fn fought(play: &Play, eye: &Eye, event: &Event) -> bool {
    let Event::Hurt { owner, x, z, by: Some(Target::Unit(_) | Target::Building(_) | Target::Giant), .. } = event else {
        return false;
    };
    let at = place(&play.world.map, *x, *z);
    let ours = |b: &&Building| b.owner == play.me && b.done();
    let home = || play.world.buildings.iter().filter(ours).any(|b| place(&play.world.map, b.x, b.z).distance(at) < HOME);
    let known = *owner == play.me || play.sees(*x, *z);
    known && (nearby(at, eye.at, eye.far) > 0.3 || home())
}

fn listen(
    time: Res<Time<Real>>,
    (session, settings, eye): (Res<Session>, Res<Settings>, Res<Eye>),
    mut herald: ResMut<Herald>,
    mut fray: ResMut<Fray>,
    mut sound: Sound,
) {
    let herald = herald.bypass_change_detection();
    if herald.game != session.games || session.play.is_none() {
        *herald = Herald { game: session.games, count: herald.count, ..default() };
    }
    let Some(play) = &session.play else { return };
    let dt = time.delta_secs();
    if std::mem::take(&mut herald.refused) {
        sound.play(Noise::Refused);
    }
    herald.notices.iter_mut().for_each(|n| n.age += dt);
    herald.notices.retain(|n| n.age < SHOWN);
    herald.pulses.iter_mut().for_each(|p| p.1 += dt);
    herald.pulses.retain(|p| p.1 < PULSE);
    herald.alarms.iter_mut().for_each(|a| a.1 += dt);
    herald.alarms.retain(|a| a.1 < 3.0 * AGAIN);
    if std::mem::replace(&mut herald.online, play.online()) && !play.online() {
        herald.say(Token::Solo, settings.lang.get(T::Alone).into(), WARN, None);
    }
    for event in &play.events {
        herald.hear((&session, play), event, settings.lang, &mut sound);
    }
    fray.blows(play.events.iter().filter(|e| fought(play, &eye, e)).count());
    herald.warn((&session, play), settings.lang, &mut sound);
    herald.spot((&session, play), settings.lang, &mut sound);
    if !play.over() {
        herald.hasten(play, settings.lang, &mut sound);
        herald.besieged(play, settings.lang, &mut sound);
        herald.hire(play, settings.lang, &mut sound);
        herald.ranks(play, settings.lang);
        herald.unveil(play, settings.lang, &mut sound);
        herald.unearth(play, settings.lang, &mut sound);
    }
}

pub struct HeraldPlugin;

impl Plugin for HeraldPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Herald>().add_systems(PreUpdate, listen.after(Ran).run_if(live));
    }
}
