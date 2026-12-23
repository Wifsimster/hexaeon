// Partagé par toutes les matières : le ciel du moment, les cartes de l'île et la lumière.
// Porté de Petit Peuple (GLSL) par Sacripants ; une « tuile » de là-bas vaut 1,4 rayon d'hexagone ici.

import bevy_pbr::render::{
    mesh_functions,
    mesh_view_bindings::{view, globals, lights},
    view_transformations::position_world_to_clip,
    shadows::fetch_directional_shadow,
};

struct Sky {
    sun: vec4<f32>,       // vers la lumière
    sun_col: vec4<f32>,   // couleur, force des ombres
    top: vec4<f32>,       // lumière d'en haut, hauteur de l'herbe
    gnd: vec4<f32>,       // lumière d'en bas, ombres des nuages
    haze: vec4<f32>,      // couleur, densité
    zenith: vec4<f32>,    // le haut du ciel, où la brume commence
    wind: vec4<f32>,      // x, z, force, rafales
    grass_a: vec4<f32>,
    grass_b: vec4<f32>,
    grass_c: vec4<f32>,
    sand: vec4<f32>,
    earth: vec4<f32>,
    shallow: vec4<f32>,
    deep: vec4<f32>,      // couleur, demi-côté de la carte
    trail: vec4<f32>,     // où commence la carte des chemins, puis une unité dans cette carte
}

@group(constants::MATERIAL_BIND_GROUP) @binding(0) var<uniform> sky: Sky;
@group(constants::MATERIAL_BIND_GROUP) @binding(1) var noise_map: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(2) var tiled: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(3) var shape_map: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(4) var clamped: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(5) var ways_map: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(6) var cobble_map: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(7) var trail_map: texture_2d<f32>;

const TILE: f32 = 0.7142857;

struct Vertex {
    @builtin(instance_index) instance_index: u32,
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) uv: vec2<f32>,
    @location(3) uv_b: vec2<f32>,
    @location(5) color: vec4<f32>,
}

fn lin(c: vec3<f32>) -> vec3<f32> { return c * c * (c * 0.305306 + 0.682171) + c * 0.012523; }
fn map_at(p: vec2<f32>) -> vec2<f32> { return (p + sky.deep.w) / (2.0 * sky.deep.w); }
// À quel point le sol est tassé par les pas, de 0 à 1.
fn trail_at(p: vec2<f32>) -> f32 { return sqrt(textureSampleLevel(trail_map, clamped, (p - sky.trail.xy) * sky.trail.zw, 0.0).r); }
fn noise(p: vec2<f32>) -> vec4<f32> { return textureSample(noise_map, tiled, p); }
fn noise0(p: vec2<f32>) -> vec4<f32> { return textureSampleLevel(noise_map, tiled, p, 0.0); }
fn dots(p: vec2<f32>) -> f32 { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

// La couleur du ciel à cette hauteur, sans soleil ni nuages.
fn sky_at(up: f32) -> vec3<f32> { return mix(sky.haze.rgb, sky.zenith.rgb, 1.0 - exp(-max(up, 0.0) * 4.2)); }

fn shadow_at(P: vec3<f32>, N: vec3<f32>, frag: vec2<f32>) -> f32 {
    if (lights.n_directional_lights == 0u) { return 1.0; }
    let z = dot(vec4(view.view_from_world[0].z, view.view_from_world[1].z, view.view_from_world[2].z, view.view_from_world[3].z), vec4(P, 1.0));
    return mix(1.0, fetch_directional_shadow(0u, vec4(P, 1.0), N, z, frag), sky.sun_col.w);
}

// L'ombre de nuages que personne ne voit passer.
fn cloud_at(p: vec2<f32>) -> f32 {
    let q = p * TILE * 0.021 - sky.wind.xy * globals.time * 0.006;
    let n = noise0(q).r * 0.65 + noise0(q * 2.3 + 0.37).g * 0.35;
    return 1.0 - sky.gnd.w * smoothstep(0.5, 0.72, n);
}

fn lit(albedo: vec3<f32>, N: vec3<f32>, P: vec3<f32>, ao: f32, leaf: f32, frag: vec2<f32>) -> vec3<f32> {
    let L = sky.sun.xyz;
    let V = normalize(view.world_position.xyz - P);
    let ndl = dot(N, L);
    let wrap = mix(0.16, 0.55, leaf);
    let dif = clamp((ndl + wrap) / (1.0 + wrap), 0.0, 1.0);
    var sh = 0.0;
    if (dif > 0.0 || leaf > 0.0) { sh = shadow_at(P, N, frag) * cloud_at(P.xz); }
    let sun = sky.sun_col.rgb * sh;
    var light = sun * dif;
    // La lumière traverse les feuilles placées à contre-jour.
    let through = pow(clamp(dot(-V, L) * 0.5 + 0.5, 0.0, 1.0), 3.0);
    light += sun * leaf * through * 0.55 * vec3(1.0, 0.95, 0.55);
    var amb = mix(sky.gnd.rgb, sky.top.rgb, N.y * 0.5 + 0.5);
    amb += sky.sun_col.rgb * 0.07 * clamp(-ndl * 0.5 + 0.5, 0.0, 1.0);
    // Le cœur d'un feuillage n'est jamais noir : la lumière y rebondit, verte et tiède.
    let open = mix(mix(ao * ao, 1.0, 0.12), mix(ao, 1.0, 0.4), leaf);
    amb += sky.sun_col.rgb * vec3(0.11, 0.13, 0.05) * leaf * (1.0 - ao * 0.6);
    light = light * mix(1.0, ao, 0.45) + amb * open;
    // Un liseré de ciel détache les formes du sol.
    let rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.5);
    light += (sky.top.rgb * 0.55 + sun * 0.18) * rim * ao;
    return albedo * light;
}

fn hazed(c: vec3<f32>, P: vec3<f32>) -> vec3<f32> {
    let d = length(view.world_position.xyz - P);
    let f = 1.0 - exp(-max(0.0, d - sky.zenith.w) * sky.haze.w);
    return clamp(mix(c, sky.haze.rgb, clamp(f, 0.0, 0.92)), vec3(0.0), vec3(40.0));
}

// La couleur d'un pré : de grands lavis, des taches, puis un grain fin.
fn meadow(q: vec2<f32>) -> vec3<f32> {
    // Les bords des lavis se plient : on ne devine pas la trame du bruit.
    let p = q * TILE + (noise0(q * 0.13).rg - 0.5) * 1.5;
    let a = noise0(p * 0.041).r;
    let b = noise0(p * 0.13 + 0.3).g;
    let c = noise0(p * 0.47).r;
    var g = mix(sky.grass_a.rgb, sky.grass_b.rgb, smoothstep(0.38, 0.62, a));
    g = mix(g, sky.grass_c.rgb, smoothstep(0.54, 0.74, b) * 0.6);
    return g * (0.9 + 0.2 * c);
}

