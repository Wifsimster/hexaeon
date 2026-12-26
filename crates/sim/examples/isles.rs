//! Des graines à essayer, caractère par caractère, et la carte d'une île en lettres.
//!
//! `cargo run --release -p sim --example isles -- [graine]`

use sim::terrain::{MOUNTAIN, Water};
use sim::{GameMap, MapSize, Setup, Temper};

fn main() {
    if let Some(seed) = std::env::args().nth(1) {
        return draw(&GameMap::generate(&Setup::new(seed, MapSize::Small, 2)));
    }
    for temper in Temper::ALL {
        let seeds = (0..200).map(|k| format!("ILE{k}"));
        let found = seeds.filter(|s| GameMap::generate(&Setup::new(s.clone(), MapSize::Small, 2)).temper == temper);
        println!("{temper:?} : {}", found.collect::<Vec<_>>().join(" "));
    }
}

fn draw(map: &GameMap) {
    let t = &map.terrain;
    println!("{} {:?}, {:?} et {:?}", map.setup.seed, map.temper, map.home(0), map.home(1));
    for r in 0..t.grid.h {
        let row = (0..t.grid.w).filter_map(|c| t.grid.index(c, r)).map(|i| match t.water[i] {
            _ if map.starts.contains(&i) => '@',
            _ if t.craters.contains(&i) => '*',
            Water::Ocean => ' ',
            Water::River | Water::Bed => '~',
            _ if t.low[i] && t.deposit[i] != sim::terrain::Deposit::None => 'o',
            Water::Ford if t.low[i] => 'x',
            Water::Ford => '=',
            Water::Land if t.low[i] => '-',
            Water::Land if t.level[i] >= MOUNTAIN => '^',
            Water::Land if t.forest[i] => 't',
            Water::Land => char::from(b'0' + t.level[i]),
        });
        println!("{}{}", if r % 2 == 1 { " " } else { "" }, row.flat_map(|c| [c, ' ']).collect::<String>());
    }
}
