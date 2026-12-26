struct Puff {
    @builtin(instance_index) instance_index: u32,
    @location(0) ball: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) uv: vec2<f32>,
}

struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
    @location(1) nrm: vec3<f32>,
    @location(2) life: f32,
    @location(3) thick: f32,
    @location(4) white: f32,
}

// L'étiquette d'une fumerolle dit son épaisseur, puis à quel point c'est de la vapeur. Un volcan n'en a pas.
// uv.x : où en est la bouffée quand le temps commence, ou 2 pour la lueur qui ne monte pas ; uv.y : sa graine.
@vertex
fn vertex(v: Puff) -> Out {
    var out: Out;
    let m = mesh_functions::get_world_from_local(v.instance_index);
    let size = length(m[0].xyz);
    let t = globals.time;
    let s = v.uv.y;
    let tag = mesh_functions::get_tag(v.instance_index);
    out.white = f32((tag >> 8u) & 255u) / 255.0;
    if (v.uv.x > 1.5) {
        let beat = 1.0 + 0.06 * sin(t * 1.3 + m[3].x) + 0.04 * sin(t * 2.9);
        out.pos = m[3].xyz + v.ball * vec3(1.0, 0.75, 1.0) * beat * size;
        out.life = -1.0;
        out.thick = 0.1 * beat;
    } else {
        // Elle monte vite, puis s'étale et se couche dans le vent.
        let life = fract(t * 0.055 / sqrt(size) + v.uv.x);
        let up = 6.0 * (1.0 - exp(-life * 1.5));
        let side = vec2(sin(life * 8.0 + s * 40.0), cos(life * 6.0 + s * 31.0)) * (0.12 + 0.35 * life);
        let away = sky.wind.xy * 4.2 * pow(life, 1.7) + side;
        let wide = mix(0.34, 1.35, pow(life, 0.75)) * (0.75 + 0.5 * s);
        out.pos = m[3].xyz + (vec3(away.x, up, away.y) + v.ball * wide) * size;
        out.life = life;
        out.thick = 0.6 * smoothstep(0.0, 0.1, life) * pow(1.0 - life, 1.2);
    }
    // On ne voit pas fumer un volcan que l'on n'a pas encore découvert.
    let known = veil_at(m[3].xz);
    out.thick *= select(smoothstep(0.1, 0.8, known.x) * f32(tag & 255u) / 255.0, smoothstep(0.55, 0.95, known.y), tag == 0u);
    out.nrm = v.normal;
    out.clip = position_world_to_clip(out.pos);
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let N = normalize(in.nrm);
    let V = normalize(view.world_position.xyz - in.pos);
    let face = clamp(dot(N, V), 0.0, 1.0);
    if (in.life < 0.0) { return vec4(hazed(vec3(1.9, 0.5, 0.09), in.pos), in.thick * pow(face, 3.5) * (1.0 - in.white)); }
    // Des bords fondus, un côté au soleil, et le feu qui l'éclaire encore par-dessous.
    let sun = clamp(dot(N, sky.sun.xyz) * 0.6 + 0.4, 0.0, 1.0);
    let puff = mix(mix(vec3(0.13, 0.115, 0.115), vec3(0.36, 0.34, 0.34), in.life), vec3(0.5, 0.52, 0.55), in.white);
    var c = puff * (sky.sun_col.rgb * 0.5 * sun + sky.top.rgb);
    c += vec3(1.5, 0.42, 0.08) * pow(1.0 - in.life, 7.0) * (0.7 - 0.5 * N.y) * (1.0 - 0.75 * in.white);
    // La nuit, la lave la rougit par-dessous, et plus haut.
    if (sky.lamps.x > 0.0) { c += puff * lamp_at(vec3(in.pos.x, 0.0, in.pos.z), vec3(0.0, 1.0, 0.0), 0.0) * (0.75 - 0.5 * N.y) * pow(1.0 - in.life, 2.0); }
    return vec4(hazed(c, in.pos), in.thick * pow(face, 1.4));
}
