//! Les réglages avancés : ce qui rend l'île vivante et la partie plus rude, chacun avec son image et son interrupteur.

use sim::{Biome, Cuts, Fame, Good, Kind, Make, Temper, Twist};

use crate::look::studio::{Shot, Token};
use crate::temper;
use crate::text::{Lang, T};

/// Son nom, et ce que l'on perd en le coupant.
pub fn words(twist: Twist) -> (T, T) {
    match twist {
        Twist::Guardian => (T::TwistGuardian, T::TwistGuardianHint),
        Twist::Temper => (T::TwistTemper, T::TwistTemperHint),
        Twist::Winter => (T::TwistWinter, T::TwistWinterHint),
        Twist::Hunger => (T::TwistHunger, T::TwistHungerHint),
        Twist::Soot => (T::TwistSoot, T::TwistSootHint),
        Twist::Bands => (T::TwistBands, T::TwistBandsHint),
        Twist::Legends => (T::TwistLegends, T::TwistLegendsHint),
        Twist::Wind => (T::TwistWind, T::TwistWindHint),
        Twist::Dams => (T::TwistDams, T::TwistDamsHint),
    }
}

/// Ce qui le montre. `own` : le caractère de l'île que l'on regarde ; si elle en a un, c'est lui.
pub fn shot(twist: Twist, own: Option<Temper>) -> Shot {
    match twist {
        Twist::Guardian => Shot::Giant(Biome::Meadow),
        Twist::Temper => match own.filter(|t| *t != Temper::Calm) {
            Some(own) => Shot::Token(temper::words(own).0),
            None => Shot::Token(Token::Tides),
        },
        Twist::Winter => Shot::Token(Token::Cold),
        Twist::Hunger => Shot::Good(Good::Food),
        Twist::Soot => Shot::House(Make::Factory, Biome::Meadow, 3),
        Twist::Bands => Shot::of(Kind::Rider, Biome::Meadow),
        Twist::Legends => Shot::Statue(Fame::Battle),
        Twist::Wind => Shot::House(Make::Field, Biome::Meadow, 2),
        Twist::Dams => Shot::House(Make::Dam, Biome::Meadow, 2),
    }
}

/// Ce dont une partie se passe, à la suite.
pub fn missing(cuts: Cuts, lang: Lang) -> Option<String> {
    let names = Twist::ALL.into_iter().filter(|t| cuts.has(*t)).map(|t| lang.get(words(t).0).to_lowercase());
    cuts.any().then(|| lang.with(T::Without, names.collect::<Vec<_>>().join(", ")))
}
