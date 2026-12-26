// Partagé par toutes les matières : le ciel du moment, les cartes de l'île et la lumière.
// Porté de Petit Peuple (GLSL) par Sacripants ; une « tuile » de là-bas vaut 1,4 rayon d'hexagone ici.

import bevy_pbr::render::{
    mesh_functions,
    mesh_view_bindings::{view, globals, lights},
    view_transformations::position_world_to_clip,
    shadows::fetch_directional_shadow,
};

struct Sky {
    sun: vec4<f32>,       // vers la lumière, et si plus rien n'est caché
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
    trail: vec4<f32>,     // où commence la carte des pas et du brouillard, puis une unité dans cette carte
    wash: vec4<f32>,      // un voile de couleur sur les choses, et sa force
    frost: vec4<f32>,     // neige, automne, flocons
    tide: vec4<f32>,      // la hauteur de la mer, et jusqu'où elle monte
    ash: array<vec4<f32>, 4>, // un volcan : sa place, la force de ses cendres, et jusqu'où elles vont
    lamps: vec4<f32>,     // la nuit : la force des lampes, et combien de fenêtres sont allumées
    giant: vec4<f32>,     // un géant qui marche : x, z, jusqu'où les arbres se couchent devant lui, et à quel point
    drift: vec4<f32>,     // ce que le vent a déjà emporté : x, z, et quand on l'a compté
    last: vec4<f32>,      // vers où il allait il y a un moment : x, z
    brook: vec4<f32>,     // les rivières détournées : où commence leur carte, puis une unité dans cette carte
    flows: array<vec4<f32>, 24>, // où en est chacune, trois par trois : voir `flow_at`
    lava: vec4<f32>,      // les coulées de lave : où commence leur carte, puis une unité dans cette carte
    melts: array<vec4<f32>, 9>, // où en est chacune, trois par trois : voir `melt`
}

@group(constants::MATERIAL_BIND_GROUP) @binding(0) var<uniform> sky: Sky;
@group(constants::MATERIAL_BIND_GROUP) @binding(1) var noise_map: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(2) var tiled: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(3) var shape_map: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(4) var clamped: sampler;
@group(constants::MATERIAL_BIND_GROUP) @binding(5) var ways_map: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(6) var cobble_map: texture_2d<f32>;
@group(constants::MATERIAL_BIND_GROUP) @binding(7) var trail_map: texture_2d<f32>; // tassé, vu, connu, et ce qu'est devenue la terre
@group(constants::MATERIAL_BIND_GROUP) @binding(8) var soil_map: texture_2d<f32>;  // marais, cendre, roche, sous-bois
@group(constants::MATERIAL_BIND_GROUP) @binding(9) var kerb_map: texture_2d<f32>;  // les routes : la distance à leur bord, négative dedans, et leur époque
@group(constants::MATERIAL_BIND_GROUP) @binding(10) var lay_map: texture_2d<u32>;  // et de quoi y ranger les pierres
@group(constants::MATERIAL_BIND_GROUP) @binding(11) var glow_map: texture_2d<f32>; // les lampes et les feux : leur force, leur couleur, et de quel côté ils sont
@group(constants::MATERIAL_BIND_GROUP) @binding(12) var brook_map: texture_2d<f32>; // les cours détournés : voir `flow_at`
@group(constants::MATERIAL_BIND_GROUP) @binding(13) var lava_map: texture_2d<f32>; // les coulées : voir `lava_at`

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
// Ce que le vent a emporté jusqu'ici. Il tourne, et rien ne saute.
fn blown() -> vec2<f32> { return sky.drift.xy + sky.wind.xy * (globals.time - sky.drift.z); }
fn map_at(p: vec2<f32>) -> vec2<f32> { return (p + sky.deep.w) / (2.0 * sky.deep.w); }
// À quel point le sol est tassé par les pas, de 0 à 1.
fn trail_at(p: vec2<f32>) -> f32 { return sqrt(textureSampleLevel(trail_map, clamped, (p - sky.trail.xy) * sky.trail.zw, 0.0).r); }
// La route la plus proche : à quelle distance de son bord on est, dedans en positif, et son époque.
fn street_at(p: vec2<f32>) -> vec2<f32> {
    let v = textureSampleLevel(kerb_map, clamped, (p - sky.trail.xy) * sky.trail.zw, 0.0).rg;
    return vec2(-v.x, v.y);
}
// À quel point plus rien ne pousse ici, sous les pas ou sur une route.
fn trod_at(p: vec2<f32>) -> f32 { return max(trail_at(p), smoothstep(-0.12, 0.03, street_at(p).x)); }
fn noise(p: vec2<f32>) -> vec4<f32> { return textureSample(noise_map, tiled, p); }
fn noise0(p: vec2<f32>) -> vec4<f32> { return textureSampleLevel(noise_map, tiled, p, 0.0); }
// La neige de l'hiver à cet endroit, de 0 à 1 : elle vient et repart par plaques, et ne tient pas sur une terre chaude.
fn snow_at(p: vec2<f32>) -> f32 {
    if (sky.frost.x <= 0.0) { return 0.0; }
    let cold = (1.0 - 0.9 * min(soil_at(p).y, 1.0)) * (1.0 - thaw(lava_at(p)));
    let n = noise0(p * TILE * 0.045).r * 0.5 + noise0(p * TILE * 0.23 + 0.3).g * 0.5;
    return smoothstep(n - 0.17, n + 0.17, sky.frost.x * cold * 1.3 - 0.15);
}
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
    let q = p * TILE * 0.021 - blown() * 0.006;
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

// Ce que donnent ici les lampes et les feux, la nuit. `rise` : la hauteur au-dessus du sol. Voir `lamps.rs`.
fn lamp_at(P: vec3<f32>, N: vec3<f32>, rise: f32) -> vec3<f32> {
    if (sky.lamps.x <= 0.0) { return vec3(0.0); }
    let v = textureSampleLevel(glow_map, clamped, (P.xz - sky.trail.xy) * sky.trail.zw, 0.0);
    if (v.r < 0.01) { return vec3(0.0); }
    let way = (v.ba * 255.0 - 128.0) / 127.0 * 3.0;
    let L = normalize(vec3(way.x, 0.95 - rise, way.y));
    let dif = clamp((dot(N, L) + 0.22) / 1.22, 0.0, 1.0);
    // Un feu est orange et vacille ; une lampe est dorée ; une balise des étoiles, presque blanche.
    let beat = 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.3, v.g)) * noise0(vec2(globals.time * 0.6, dot(P.xz, vec2(0.021, 0.013)))).r;
    let tint = mix(mix(vec3(5.2, 1.9, 0.4), vec3(4.8, 2.7, 0.9), min(v.g * 2.0, 1.0)), vec3(3.3, 3.2, 2.5), max(v.g * 2.0 - 1.0, 0.0));
    return tint * v.r * v.r * dif * beat * exp(-max(rise - 1.0, 0.0) * 1.3) * sky.lamps.x;
}

// Ce que l'on voit en ce moment (x) et ce que l'on connaît (y) de cet endroit, de 0 à 1.
fn veil_at(p: vec2<f32>) -> vec2<f32> {
    let uv = (p - sky.trail.xy) * sky.trail.zw;
    let v = textureSampleLevel(trail_map, clamped, uv, 0.0);
    let out = max(abs(uv - 0.5) - 0.5, vec2(0.0)) / max(sky.trail.zw, vec2(1e-6));
    return v.gb * max(1.0 - smoothstep(0.0, 7.0, length(out)), sky.sun.w);
}

// Ce que l'on a fait de la terre ici : soignée (x) ou salie (y), de 0 à 1, par plaques.
fn care_at(p: vec2<f32>, fray: f32) -> vec2<f32> {
    let v = textureSampleLevel(trail_map, clamped, (p - sky.trail.xy) * sky.trail.zw, 0.0).a * 2.0 - 1.0;
    if (abs(v) < 0.02) { return vec2(0.0); }
    return smoothstep(vec2(0.08), vec2(0.62), vec2(v, -v) * (1.0 + fray));
}

// Le brouillard de guerre : une mer de brume sur l'inconnu, et des couleurs éteintes là où plus personne ne regarde.
fn veiled(c: vec3<f32>, P: vec3<f32>) -> vec3<f32> {
    let puff = noise0(P.xz * 0.11 + globals.time * vec2(0.004, 0.003));
    let v = veil_at(P.xz + (puff.rg - 0.5) * 2.2);
    if (v.x > 0.996) { return c; }
    let grey = dot(c, vec3(0.3, 0.59, 0.11));
    var o = mix(mix(c, vec3(grey), 0.42) * vec3(0.5, 0.56, 0.68), c, smoothstep(0.0, 1.0, v.x));
    // La brume est une nappe : sa couleur ne dépend que de l'endroit de l'écran, rien n'y dessine de relief.
    let eye = view.world_position.xyz;
    let q = eye.xz + (P.xz - eye.xz) * (eye.y - 0.6) / max(eye.y - P.y, 0.1);
    let drift = blown();
    let n = noise0(q * 0.016 - drift * 0.0021).r * 0.62 + noise0(q * 0.047 - drift * 0.0043 + 0.4).g * 0.38;
    let mist = mix(sky.haze.rgb * vec3(0.4, 0.46, 0.56), sky.haze.rgb * vec3(0.74, 0.78, 0.82), smoothstep(0.3, 0.7, n));
    return mix(mist, o, smoothstep(0.18, 0.82, v.y + (puff.b - 0.5) * 0.24));
}

fn hazed(lit: vec3<f32>, P: vec3<f32>) -> vec3<f32> {
    let c = veiled(lit, P);
    let d = length(view.world_position.xyz - P);
    let f = 1.0 - exp(-max(0.0, d - sky.zenith.w) * sky.haze.w);
    return clamp(mix(c, sky.haze.rgb, clamp(f, 0.0, 0.92)), vec3(0.0), vec3(40.0));
}

// La part de chaque région : marais, cendre (au-delà de 1, elle brûle), roche, sous-bois. Le reste est un pré.
fn soil_at(p: vec2<f32>) -> vec4<f32> { return textureSampleLevel(soil_map, clamped, map_at(p), 0.0); }
fn shore_at(p: vec2<f32>) -> f32 { return textureSampleLevel(ways_map, clamped, map_at(p), 0.0).r; }
// La couche de cendres à cet endroit, de 0 à 1 : par plaques, plus rares au loin.
fn ash_at(p: vec2<f32>) -> f32 {
    var all = 0.0;
    for (var k = 0; k < 4; k++) {
        let v = sky.ash[k];
        if (v.z > 0.0) { all = max(all, v.z * (1.0 - smoothstep(v.w * 0.62, v.w, distance(p, v.xy)))); }
    }
    if (all <= 0.0) { return 0.0; }
    let n = noise0(p * 0.09 + 0.6).r * 0.6 + noise0(p * 0.31).g * 0.4;
    return smoothstep(0.62, 0.3, n + 0.42 - all * 0.5) * all;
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

// Les mêmes parts, à peindre l'une après l'autre : bord de mer, sous-bois, marais, roche, puis cendre. Ainsi, entre deux
// régions, rien du pré ne transparaît.
struct Lands { shore: f32, soil: vec4<f32> }
fn lands(shore: f32, raw: vec4<f32>, fray: f32) -> Lands {
    let w = min(raw, vec4(1.0));
    // La frontière mordille de part et d'autre, sans rien ajouter ni retirer au total.
    let bite = clamp(w + fray * vec4(1.0, -1.0, 0.4, -0.4) * 4.0 * w * (1.0 - w), vec4(0.0), vec4(1.0));
    let whole = smoothstep(0.1, 0.9, clamp(w.x + w.y + w.z + w.w + shore + fray * 2.0 * shore * (1.0 - shore), 0.0, 1.0));
    let k = whole / max(bite.x + bite.y + bite.z + bite.w + shore, 0.001);
    let s = bite * k;
    let a = s.y;
    let z = s.z / max(1.0 - a, 0.001);
    let x = s.x / max(1.0 - a - s.z, 0.001);
    let u = s.w / max(1.0 - a - s.z - s.x, 0.001);
    return Lands(clamp(shore * k / max(1.0 - a - s.z - s.x - s.w, 0.001), 0.0, 1.0), clamp(vec4(x, a, z, u), vec4(0.0), vec4(1.0)));
}

// Ce qui pousse dans chaque région, d'après la couleur du pré au même endroit.
fn turf(q: vec2<f32>, soil: vec4<f32>, shore: f32) -> vec3<f32> {
    let g = meadow(q);
    let bright = dot(g, vec3(2.0, 2.2, 1.0));
    var c = mix(g, vec3(0.27, 0.285, 0.135) * (0.72 + 0.6 * bright), shore);
    c = mix(c, vec3(0.052, 0.098, 0.026) * (0.55 + bright), soil.w);
    c = mix(c, vec3(0.062, 0.082, 0.028) * (0.4 + 1.3 * bright), soil.x);
    // Le pré prend de lui-même les couleurs de l'automne ; ces deux-là, un peu.
    c = mix(c, c * vec3(2.1, 1.12, 0.7), sky.frost.y * 0.7 * max(soil.w, soil.x));
    c = mix(c, vec3(0.2, 0.185, 0.062) * (0.62 + 0.75 * bright), soil.z);
    return mix(c, vec3(0.075, 0.066, 0.046), min(soil.y, 1.0));
}

// Le fond de l'eau, à cette distance négative de la rive. Voir `relief::bottom`.
fn bottom(s: f32) -> f32 { return -1.7 * (1.0 - exp(s * 0.42)); }

// Une rivière que l'on détourne, à cet endroit.
struct Flow {
    cut: f32,    // de combien l'eau s'est retirée de ses rives ; à zéro, elle est à sa place
    was: f32,    // et sans la vague, qui la ramène
    bed: f32,    // à quel point on est dans son lit
    lake: f32,   // à quel point on est dans son lac
    along: f32,  // où l'on est, en cases le long du courant
    left: f32,   // et combien il en reste jusqu'à la mer
    dry: f32,    // combien de cases se sont vidées depuis celle-ci
    head: f32,   // à combien de cases derrière la tête de la vague on est ; négatif : elle arrive
    force: f32,  // et ce qu'il lui reste de force
}

fn flow_at(p: vec2<f32>) -> Flow {
    var out = Flow(0.0, 0.0, 0.0, 0.0, 0.0, 99.0, 0.0, -99.0, 0.0);
    if (sky.brook.z <= 0.0) { return out; }
    let uv = (p - sky.brook.xy) * sky.brook.zw;
    if (any(abs(uv - 0.5) > vec2(0.5))) { return out; }
    // Où l'on est le long du courant, de quel cours il s'agit, la part d'une autre eau, le lit ou, en négatif, le lac.
    let v = textureSampleLevel(brook_map, clamped, uv, 0.0);
    out.lake = clamp(-v.a, 0.0, 1.0);
    if (v.a <= 0.0) { return out; }
    let size = vec2<i32>(textureDimensions(brook_map));
    let k = i32(textureLoad(brook_map, clamp(vec2<i32>(uv * vec2<f32>(size)), vec2(0), size - 1), 0).g + 0.5) * 3;
    let a = sky.flows[k];
    let b = sky.flows[k + 1];
    let c = sky.flows[k + 2];
    // Entre deux envois, l'eau continue sur sa lancée.
    let t = clamp(globals.time - b.z, 0.0, 0.2);
    let rough = (noise0(p * 0.41).r - 0.5) * 0.9;
    let along = v.r;
    let front = a.x + a.y * t;
    let back = a.z + a.w * t;
    out.bed = v.a;
    out.along = along;
    out.left = c.x - along;
    out.dry = front - 1.0 - along;
    if (b.w > 0.0) {
        let head = b.x + b.y * t;
        out.force = smoothstep(-0.5, 0.8, head) * (1.0 - smoothstep(c.x - 0.3, c.x + 2.6, head));
        // Elle traîne sur les bords. Son front ondule, d'un seul tenant : il ne se détache rien devant lui.
        out.head = head - along + (noise0(p * 0.055 + 0.3).r - 0.5) * 1.5 + (noise0(p * 0.17).g - 0.5) * 0.3 - (1.0 - v.a) * 1.4;
    }
    if (front > 0.0) {
        // Le même calcul que `course::Phase::cut`.
        let at = along + rough * 0.5 * smoothstep(0.0, 1.5, front) * smoothstep(0.0, 1.0, c.x - along);
        let ebb = clamp(1.0 - (at - front + 1.0) / min(front * 3.5, 3.5), 0.0, 1.0);
        let fill = clamp((at - back + 2.5) / 1.5, 0.0, 1.0);
        out.cut = 2.4 * min(ebb, fill) * (1.0 - smoothstep(0.42, 0.5, v.b));
        out.was = out.cut;
        if (b.w > 0.0) { out.cut *= 1.0 - smoothstep(-0.1, 0.12, out.head); }
        if (sky.tide.x > 0.0) {
            // À marée haute, la mer passe par-dessus le cordon et reprend le bas du lit ; et ce qu'elle couvre toujours, gués compris.
            let land = smoothstep(0.02, 0.3, textureSampleLevel(shape_map, clamped, map_at(p), 0.0).r);
            out.cut *= 1.0 - max(smoothstep(c.y, c.y + 0.6, along), land) * smoothstep(0.0, 0.12, sky.tide.x);
        }
    }
    return out;
}
// Le niveau de l'eau à cet endroit : celui de la mer, sauf dans un lit qui se vide. Au raccord, les deux nappes se touchent.
fn level_of(f: Flow) -> f32 { return mix(sky.tide.x, bottom(-f.cut), clamp(f.cut * 5.0 - 0.6, 0.0, 1.0)); }
// La nappe lui laisse cet endroit : l'eau y est plus basse qu'elle, ou une vague y passe.
fn runs(f: Flow) -> bool { return f.bed > 0.5 && (f.cut > 0.0 || (f.force > 0.0 && f.head > -0.6 && f.head < 9.0)); }

// L'herbe drue d'une terre neuve, puis la même en fleurs.
fn fresh(p: vec2<f32>) -> vec3<f32> { return meadow(p) * vec3(0.68, 1.03, 0.52) + vec3(0.003, 0.012, 0.002); }
fn blooming(p: vec2<f32>) -> vec3<f32> {
    let q = p * TILE;
    let c = fresh(p) * (0.84 + 0.3 * noise(q * 0.9).g);
    let petal = noise(q * 1.7 + 0.33);
    let bloom = smoothstep(0.2, 0.13, petal.a) * smoothstep(0.36, 0.5, noise(q * 0.31 + 0.13).g);
    return mix(c, mix(mix(vec3(0.66, 0.62, 0.54), vec3(0.72, 0.45, 0.05), step(0.47, petal.r)), vec3(0.5, 0.12, 0.3), step(0.62, petal.g)), bloom);
}

// Une coulée de lave, à cet endroit et en ce moment.
struct Melt {
    near: bool,    // il y en a une dans les parages
    cover: f32,    // la distance au bord de ce qu'elle a pris, dedans en positif
    edge: f32,     // au bord de ce qu'elle prendra
    half: f32,     // la moitié de sa largeur
    along: f32,    // où l'on est le long du courant, en cases
    across: f32,   // et de combien à côté de son milieu
    behind: f32,   // combien de cases elle a faites depuis ici ; négatif : elle arrive
    fire: f32,     // liquide (1) ou durcie (0)
    ember: f32,    // ce qui rougeoie encore dans ses fentes
    split: f32,    // à quel point le sol se fend avant elle
    age: f32,      // les secondes depuis la fin
}

// Où en est la k-ième coulée, là où son lit dit que l'on est. Les mêmes durées que dans `lava.rs`.
fn melt(k: i32, p: vec2<f32>, along: f32, across: f32, edge: f32, half: f32) -> Melt {
    let a = sky.melts[k * 3];
    let b = sky.melts[k * 3 + 1];
    // Entre deux envois, elle continue sur sa lancée.
    let head = a.x + a.y * clamp(globals.time - b.z, 0.0, 0.2);
    var m: Melt;
    m.near = true;
    // Là où l'on ne regarde pas, on n'en sait rien.
    let seen = smoothstep(0.1, 0.9, veil_at(p).x);
    m.edge = edge;
    m.half = half;
    m.along = along;
    m.across = across;
    m.age = b.x;
    // Son front avance par lobes.
    let lobes = noise0(p * 0.1).r * 0.62 + noise0(p * 0.23 + 0.4).g * 0.38 - 0.5;
    m.behind = head - along + lobes * 2.2 * smoothstep(0.0, 1.0, head) * smoothstep(-0.4, 0.6, along);
    let nose = clamp(m.behind / 1.15, 0.0, 1.0);
    m.cover = edge - half * (1.0 - sqrt(nose * (2.0 - nose))) + min(m.behind, 0.0) * 1.73;
    m.cover = select(m.cover - 3.0 * (1.0 - seen), -9.0, head <= 0.0);
    // Elle durcit d'amont en aval, et rougeoie encore un moment.
    let hot = a.z * (1.0 - smoothstep(0.0, 34.0, b.x));
    let last = 1.0 - smoothstep(20.0, 36.0, b.x);
    m.fire = (1.0 - smoothstep(hot * 0.72, hot + 0.8, m.behind)) * last;
    m.ember = (1.0 - smoothstep(hot, hot + 6.0, m.behind)) * (1.0 - smoothstep(26.0, 74.0, b.x));
    // De fines fentes d'abord, sur tout le trajet, puis de grandes, de plus en plus loin.
    m.split = max(smoothstep(0.0, 2.2, a.w * (b.y + 2.0) - along - lobes), 0.36) * smoothstep(0.0, 0.3, a.w) * seen;
    return m;
}

// La même, lue sur la carte. Loin de toute coulée, il n'en coûte rien.
fn lava_at(p: vec2<f32>) -> Melt {
    var none: Melt;
    none.cover = -9.0;
    none.edge = -9.0;
    if (sky.lava.z <= 0.0) { return none; }
    let uv = (p - sky.lava.xy) * sky.lava.zw;
    if (any(abs(uv - 0.5) > vec2(0.5))) { return none; }
    let v = textureSampleLevel(lava_map, clamped, uv, 0.0);
    if (v.b < -2.6) { return none; }
    // Celle dont il s'agit et sa largeur ne se mélangent pas d'un point à l'autre.
    let size = vec2<i32>(textureDimensions(lava_map));
    let own = textureLoad(lava_map, clamp(vec2<i32>(uv * vec2<f32>(size)), vec2(0), size - 1), 0).g;
    let k = i32(own / 8.0);
    return melt(k, p, v.r, v.a, v.b, own - f32(k) * 8.0);
}

// Autour d'elle, la neige fond ; sur elle, il n'en tient pas tant qu'elle est chaude.
fn thaw(m: Melt) -> f32 {
    if (!m.near) { return 0.0; }
    let warm = 1.0 - smoothstep(50.0, 95.0, m.age);
    return max(smoothstep(-1.5, -0.4, m.cover) * warm, m.split * smoothstep(-0.7, 0.1, m.edge));
}
// L'herbe roussit à son approche, puis noircit ; elle repousse quand tout a refroidi.
fn singed(m: Melt) -> f32 {
    if (!m.near) { return 0.0; }
    let bare = smoothstep(-1.35, -0.2, m.cover) * (1.0 - smoothstep(30.0, 110.0, m.age));
    return max(bare, 0.75 * m.split * smoothstep(-0.35, 0.35, m.edge));
}
// Ce qui repousse après elle est plus vert qu'avant ; à la fin, il n'en reste rien.
fn renewed(m: Melt) -> f32 {
    if (!m.near) { return 0.0; }
    return smoothstep(-0.9, 0.1, m.cover) * smoothstep(28.0, 90.0, m.age) * (1.0 - smoothstep(140.0, 176.0, m.age));
}
