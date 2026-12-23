//! La parole au salon, en attendant que la partie commence. Un numéro tout seul est une réplique, voir `sound::cries`.

use bevy::prelude::*;

use crate::game::{Said, Session};
use crate::icons::Icon;
use crate::palette::TEAMS;
use crate::sound::{Noise, Sound, asked};
use crate::text::{Lang, T};
use crate::ui::*;

/// Les plus anciennes sortent par le haut.
const SHOWN: usize = 14;

/// Le panneau, posé à droite de l'île. `write` : ce que fait un clic sur le champ, `draft` ce que l'on y écrit.
pub fn panel(
    p: &mut ChildSpawnerCommands,
    (look, lang): (&Look, Lang),
    said: &[Said],
    write: impl Component,
    draft: Option<&str>,
) {
    let node = Node {
        position_type: PositionType::Absolute,
        right: px(88),
        bottom: px(48),
        width: px(430),
        height: vh(46),
        min_height: px(260),
        padding: px(18).all(),
        ..column(14.0)
    };
    p.spawn(look.panel(node)).with_children(|p| {
        p.spawn(look.strong(lang.get(T::Talk), 19.0, INK));
        let lines = Node {
            flex_grow: 1.0,
            flex_basis: px(0),
            justify_content: JustifyContent::FlexEnd,
            overflow: Overflow::clip(),
            ..column(7.0)
        };
        p.spawn(lines).with_children(|p| {
            if said.is_empty() {
                p.spawn(look.text(lang.get(T::TalkEmpty), 17.0, SOFT));
            }
            for line in &said[said.len().saturating_sub(SHOWN)..] {
                spoken(p, look, lang, line);
            }
        });
        p.spawn(row(0.0)).with_children(|p| look.field(p, write, draft, "", lang.get(T::TalkHint)));
    });
}

fn spoken(p: &mut ChildSpawnerCommands, look: &Look, lang: Lang, said: &Said) {
    let line = Node { align_items: AlignItems::FlexStart, flex_shrink: 0.0, ..row(9.0) };
    p.spawn(line).with_children(|p| {
        p.spawn(Node { height: px(23), flex_shrink: 0.0, ..row(9.0) }).with_children(|p| {
            p.spawn(dot(TEAMS[said.seat % TEAMS.len()], 11.0));
            p.spawn(look.strong(&said.name, 17.0, INK)).insert(TextLayout::new(Justify::Left, LineBreak::NoWrap));
            if asked(&said.words).is_some() {
                p.spawn(look.icon(Icon::Speaker, 16.0, look.accent()));
            }
        });
        p.spawn(Node { flex_grow: 1.0, flex_basis: px(0), ..default() }).with_children(|p| {
            match asked(&said.words) {
                Some(cry) => p.spawn(look.strong(lang.get(cry.text), 17.0, look.accent())),
                None => p.spawn(look.text(&said.words, 17.0, INK)),
            };
        });
    });
}

/// Ce qui vient d'être dit s'entend.
fn aloud(session: Res<Session>, mut heard: Local<usize>, mut sound: Sound) {
    for said in session.said.iter().skip(*heard) {
        match asked(&said.words) {
            Some(cry) => sound.cry(cry.number, said.seat),
            None => sound.play(Noise::Order),
        }
    }
    *heard = session.said.len();
}

pub struct TalkPlugin;

impl Plugin for TalkPlugin {
    fn build(&self, app: &mut App) {
        app.add_systems(Update, aloud);
    }
}
