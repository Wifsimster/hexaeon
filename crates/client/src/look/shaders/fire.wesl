// Le feu : une tache de suie, de la fumée, une lueur, des langues de flamme qui se lèchent, des flammèches et des braises.
// Tout tient dans un maillage, et tout bouge ici. Voir `fire.rs`.

struct Lick {
    @builtin(instance_index) instance_index: u32,
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) uv: vec2<f32>,    // ce que c'est, et où il en est quand le temps commence ; sa graine
    @location(3) uv_b: vec2<f32>,  // son pied
    @location(5) color: vec4<f32>, // pour une langue : la hauteur du point, de 0 à 1, et la taille de la langue
}

struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
    @location(1) nrm: vec3<f32>,
    @location(2) @interpolate(flat) kind: u32,
    @location(3) high: f32,   // de la braise à la pointe, ou de la naissance à la fin
    @location(4) thick: f32,
    @location(5) grain: vec2<f32>,
}

const SOOT: u32 = 0u;
const SMOKE: u32 = 1u;
const GLOW: u32 = 2u;
const TONGUE: u32 = 3u;
const SPIT: u32 = 4u;

@vertex
fn vertex(v: Lick) -> Out {
    var out: Out;
    let m = mesh_functions::get_world_from_local(v.instance_index);
    let tag = mesh_functions::get_tag(v.instance_index);
    let smoke = f32(tag & 255u) / 255.0;
    let light = f32((tag >> 8u) & 255u) / 255.0;
    let soot = f32((tag >> 16u) & 255u) / 255.0;
    let size = length(m[0].xyz);
    let root = m[3].xyz;
    let t = globals.time;
    let kind = u32(v.uv.x);
    let phase = fract(v.uv.x);
    let s = fract(v.uv.y + root.x * 0.37 + root.z * 0.71);
    let foot = (m * vec4(v.uv_b.x, 0.0, v.uv_b.y, 0.0)).xyz;
    let spin = vec2(sin(s * 40.0), cos(s * 31.0));
    out.kind = kind;
    out.nrm = v.normal;
    out.high = 0.0;
    out.thick = 1.0;
    out.grain = vec2(s * 7.0, 0.0);
    if (kind == SOOT) {
        out.pos = root + v.position * size * step(0.02, soot);
        out.thick = 0.8 * soot;
    } else if (kind == GLOW) {
        let beat = 0.92 + 0.3 * noise0(vec2(t * 0.55, s)).r;
        out.pos = root + vec3(0.0, 0.35, 0.0) * size + v.position * beat * size * step(0.02, light);
        out.thick = 0.17 * light * beat;
    } else if (kind == SMOKE) {
        // Elle sort des flammes, s'étale et se couche dans le vent.
        let life = fract(t * 0.13 / sqrt(size) + phase);
        let up = 0.6 + 5.4 * (1.0 - exp(-life * 1.3));
        let side = spin.yx * vec2(sin(life * 7.0 + s * 40.0), cos(life * 6.0 + s * 31.0)) * (0.08 + 0.3 * life);
        let away = sky.wind.xy * 2.6 * pow(life, 1.6) + side;
        let wide = mix(0.15, 0.95, pow(life, 0.85)) * (0.75 + 0.5 * s) * smoothstep(0.0, 0.12, life);
        // Étirée en hauteur, chaque bouffée se fond dans la suivante.
        out.pos = root + (vec3(away.x, up, away.y) + v.position * vec3(wide, wide * 1.45, wide)) * size * step(0.02, smoke);
        out.high = life;
        out.thick = 0.85 * smoke * smoothstep(0.0, 0.12, life) * pow(1.0 - life, 1.25);
    } else if (kind == TONGUE) {
        let y = v.color.x;
        let gust = noise0(vec2(t * 0.23 + s * 5.0, s * 3.7)).r;
        let tall = v.color.z * (0.62 + 0.85 * gust);
        let lick = noise0(vec2(s * 7.0 + y * 0.12, y * 0.22 - t * 0.42)).rg - 0.5;
        let bulge = 1.0 + (noise0(vec2(s * 11.0, y * 0.3 - t * 0.6)).g - 0.5) * 1.5 * smoothstep(0.0, 0.4, y);
        // Son pied est pris dans le toit : on ne le voit pas s'arrondir.
        let p = vec3(v.position.x * bulge, y * tall - 0.07, v.position.z * bulge);
        let sway = lick * 1.05 * pow(y, 1.2) * tall + sky.wind.xy * 0.24 * y * y;
        out.pos = root + (m * vec4(p, 0.0)).xyz + foot * (1.0 - 0.4 * y) + vec3(sway.x, 0.0, sway.y) * size;
        out.nrm = normalize((m * vec4(v.normal, 0.0)).xyz);
        out.high = y;
        out.grain = vec2(v.color.w * 0.35 + s * 7.0, y * v.color.z * 0.42 - t * 0.5);
    } else {
        // Des bouts de flamme qui se détachent, et des braises qui montent plus haut et tournoient.
        let spark = kind != SPIT;
        let life = fract(t * select(0.95, 0.4, spark) * (0.8 + 0.4 * s) + phase);
        let up = select(0.62 + 0.75 * life, 0.35 + 2.9 * life, spark);
        let turn = vec2(sin(life * 9.0 + s * 40.0), cos(life * 8.0 + s * 31.0)) * select(0.07, 0.24 * life + 0.05, spark);
        let away = sky.wind.xy * select(0.2, 1.4, spark) * pow(life, 1.5) + turn;
        let left = smoothstep(0.0, 0.12, life) * (1.0 - life);
        out.pos = root + foot * 0.7 + (vec3(away.x, up, away.y) + v.position * left) * size;
        out.high = select(0.35 + 0.6 * life, life, spark);
        out.grain = vec2(s * 7.0, -t * 0.5 + life);
    }
    out.clip = position_world_to_clip(out.pos);
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let N = normalize(in.nrm);
    let V = normalize(view.world_position.xyz - in.pos);
    let face = clamp(dot(N, V), 0.0, 1.0);
    if (in.kind == SOOT) {
        return vec4(hazed(vec3(0.012, 0.009, 0.008), in.pos), in.thick * smoothstep(0.1, 0.85, face));
    }
    if (in.kind == GLOW) {
        return vec4(hazed(vec3(2.4, 0.5, 0.03), in.pos), in.thick * pow(face, 3.5));
    }
    if (in.kind == SMOKE) {
        // Noire à la sortie, et rougie par-dessous tant que le feu est près.
        let sun = clamp(dot(N, sky.sun.xyz) * 0.6 + 0.4, 0.0, 1.0);
        var c = mix(vec3(0.028, 0.024, 0.024), vec3(0.3, 0.29, 0.29), in.high) * (sky.sun_col.rgb * 0.5 * sun + sky.top.rgb);
        c += vec3(1.7, 0.45, 0.06) * pow(1.0 - in.high, 6.0) * clamp(0.55 - 0.6 * N.y, 0.0, 1.0);
        // Des volutes, plutôt que des boules.
        let curl = noise(vec2(in.pos.x + in.pos.z, in.pos.y - globals.time * 0.5) * 0.3 + in.grain).r;
        return vec4(hazed(c, in.pos), clamp(in.thick * pow(face, 1.7) * (0.25 + 1.6 * curl), 0.0, 1.0));
    }
    if (in.kind > SPIT) {
        return vec4(hazed(mix(vec3(3.4, 1.5, 0.12), vec3(2.0, 0.2, 0.01), in.high), in.pos), 1.0 - in.high * in.high);
    }
    // Quatre couleurs franches, du cœur à la pointe : c'est peint, comme le reste.
    let n = noise(in.grain).r;
    let heat = 1.22 - in.high * 1.12 + (face - 0.6) * 0.75 + (n - 0.5) * 1.1;
    var c = vec3(0.75, 0.03, 0.004);
    c = mix(c, vec3(1.75, 0.17, 0.004), smoothstep(0.24, 0.36, heat));
    c = mix(c, vec3(1.95, 0.56, 0.012), smoothstep(0.58, 0.72, heat));
    c = mix(c, vec3(2.1, 1.35, 0.16), smoothstep(1.0, 1.14, heat));
    return vec4(hazed(c, in.pos), smoothstep(0.06, 0.2, heat) * 0.97);
}
