// L'écume d'un navire : sillage, vague d'étrave, ronds dans l'eau. Le ruban est déjà dans le monde, à quelques cheveux de la
// surface ; il monte avec la marée, comme elle.

struct Foam {
    @location(0) position: vec3<f32>,
    @location(2) uv: vec2<f32>,      // en travers du ruban, de -1 à 1 ; ce qu'il a de laiteux
    @location(5) color: vec4<f32>,   // sa force, dans le dernier
}

struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
    @location(1) at: vec2<f32>,
    @location(2) force: f32,
}

@vertex
fn vertex(v: Foam) -> Out {
    var out: Out;
    out.pos = v.position + vec3(0.0, sky.tide.x, 0.0);
    out.at = v.uv;
    out.force = v.color.a;
    out.clip = position_world_to_clip(out.pos);
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let P = in.pos;
    let p = P.xz * TILE;
    let t = globals.time;
    let edge = 1.0 - smoothstep(0.35, 1.0, abs(in.at.x));
    let force = clamp(in.force, 0.0, 1.0) * edge;
    // La dentelle reste sur l'eau où on l'a laissée ; elle se troue en s'effaçant.
    let lace = noise(p * 0.95 + vec2(t * 0.013, -t * 0.009)).a * 0.55 + noise(p * 2.6 - vec2(t * 0.021, t * 0.017)).r * 0.45;
    let foam = smoothstep(lace - 0.1, lace + 0.17, force * 1.12) * smoothstep(0.0, 0.12, force);
    let sh = shadow_at(P, vec3(0.0, 1.0, 0.0), in.clip.xy) * cloud_at(P.xz);
    let white = vec3(0.95, 0.98, 1.0) * (sky.sun_col.rgb * sh * 0.55 + sky.top.rgb * 0.9);
    // Sous l'écume, l'eau battue est plus claire.
    let milk = mix(sky.shallow.rgb, vec3(1.0), 0.12) * (sky.sun_col.rgb * sh * 0.62 + sky.top.rgb * 0.85);
    let haze = force * in.at.y;
    let a = max(foam * 0.94, haze);
    if (a < 0.004) { discard; }
    return vec4(hazed(mix(milk, white, foam / max(foam + haze * (1.0 - foam), 0.001)), P), a);
}
