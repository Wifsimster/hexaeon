#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod about;
mod beasts;
mod bench;
mod brook;
mod bustle;
mod camp;
mod convoy;
mod course;
mod critters;
mod dam;
mod earth;
mod epoch;
mod eye;
mod film;
mod fire;
mod folk;
mod game;
mod giant;
mod glory;
mod guardian;
mod guide;
mod hand;
mod herald;
mod hud;
mod icons;
mod keys;
mod lack;
mod land;
mod lava;
mod leisure;
mod look;
mod marks;
mod menu;
mod mill;
mod mind;
mod minimap;
mod news;
mod noel;
mod options;
mod palette;
mod port;
mod pose;
mod puff;
mod record;
mod relics;
mod relief;
mod renown;
mod riders;
mod saves;
mod script;
mod season;
mod settings;
mod ships;
mod sound;
mod statue;
mod tale;
mod talk;
mod temper;
mod text;
mod theme;
mod town;
mod trade;
mod twists;
mod ui;
mod units;
mod vitrine;
mod volcano;
mod wild;
mod window;

use bevy::prelude::*;
use bevy::window::WindowResolution;
use bevy_embedded_assets::{EmbeddedAssetPlugin, PluginMode};

fn main() {
    let script = script::asked();
    let resolution = WindowResolution::new(1600, 900);
    let window = Window {
        title: "Hexaeon".into(),
        // Une photo a la même taille sur tous les écrans.
        resolution: if script.is_some() { resolution.with_scale_factor_override(1.0) } else { resolution },
        // Un essai ne prend pas le clavier à qui se sert de la machine.
        focused: script.is_none(),
        ..default()
    };
    let mut app = App::new();
    app.add_plugins((
        EmbeddedAssetPlugin { mode: PluginMode::ReplaceDefault },
        DefaultPlugins.set(WindowPlugin { primary_window: Some(window), ..default() }),
        (settings::SettingsPlugin, saves::SavesPlugin, game::GamePlugin),
        look::LookPlugin,
        land::LandPlugin,
        (earth::EarthPlugin, fire::FirePlugin),
        eye::EyePlugin,
        (units::UnitsPlugin, riders::RidersPlugin, leisure::LeisurePlugin, wild::WildPlugin, critters::CrittersPlugin),
        ui::UiPlugin,
        (menu::MenuPlugin, news::NewsPlugin),
        hud::HudPlugin,
        minimap::MinimapPlugin,
        window::WindowPlugin,
        keys::KeysPlugin,
        (
            options::OptionsPlugin,
            sound::SoundPlugin,
            marks::MarksPlugin,
            hand::HandPlugin,
            guide::GuidePlugin,
            (tale::TalePlugin, film::FilmPlugin),
            (town::TownPlugin, mill::MillPlugin),
            (trade::TradePlugin, camp::CampPlugin, relics::RelicsPlugin, glory::GloryPlugin, statue::StatuePlugin),
            herald::HeraldPlugin,
            talk::TalkPlugin,
            season::SeasonPlugin,
            bustle::BustlePlugin,
            temper::TemperPlugin,
            (
                convoy::ConvoyPlugin,
                ships::ShipsPlugin,
                dam::DamPlugin,
                port::PortPlugin,
                puff::PuffPlugin,
                epoch::EpochPlugin,
                mind::MindPlugin,
                lack::LackPlugin,
                giant::GiantPlugin,
                guardian::GuardianPlugin,
                renown::RenownPlugin,
            ),
            (noel::NoelPlugin, brook::BrookPlugin, bench::BenchPlugin, lava::LavaPlugin),
        ),
    ));
    if let Some(names) = settings::option("--vitrine") {
        app.add_plugins(vitrine::Vitrine(names));
    }
    let search = script.is_none() && app.world().resource::<settings::Settings>().updates;
    app.insert_resource(menu::Fresher(net::update::update(settings::VERSION, search)));
    if let Some(script) = script {
        app.add_plugins(script);
    }
    app.run();
}
