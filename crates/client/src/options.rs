//! La page des réglages, ouverte depuis le menu comme depuis la pause.

use bevy::prelude::*;

/// Les réglages sont ouverts, par-dessus tout le reste. Échap les ferme, et ne fait rien d'autre alors.
#[derive(Resource, Default)]
pub struct Options(pub bool);

pub struct OptionsPlugin;

impl Plugin for OptionsPlugin {
    fn build(&self, app: &mut App) {
        app.init_resource::<Options>();
    }
}
