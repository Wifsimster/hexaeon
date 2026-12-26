
struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
}

@vertex
fn vertex(@location(0) position: vec3<f32>, @location(1) normal: vec3<f32>) -> Out {
    var out: Out;
    // Toute la nappe monte avec la marée.
    out.pos = position + vec3(0.0, sky.tide.x, 0.0);
    out.clip = position_world_to_clip(out.pos);
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let P = in.pos;
    let uv = map_at(P.xz);
    let far = length(max(abs(uv - 0.5) - 0.5, vec2(0.0))) * 2.0 * sky.deep.w;
    let flow = flow_at(P.xz);
    // Une rivière que l'on détourne a sa propre nappe : voir `brook.wesl`.
    if (runs(flow)) { discard; }
    let coast = textureSampleLevel(shape_map, clamped, uv, 0.0).r - far;
    // Autour d'une coulée qui finit là, l'eau bout.
    let melt = lava_at(P.xz);
    var boil = 0.0;
    if (melt.near) {
        let q = P.xz * 0.6;
        let seethe = noise0(q + vec2(globals.time * 0.21, 0.0)).r + noise0(q * 1.9 - vec2(0.0, globals.time * 0.33)).g;
        boil = smoothstep(-1.5, -0.1, melt.cover) * max(melt.fire, melt.ember) * smoothstep(0.85, 1.2, seethe + 0.5 * smoothstep(-0.7, 0.0, melt.cover));
    }
    return surface(P, in.clip.xy, Reach(coast, far, flow.lake, 1.0, boil, 0.0, vec2(0.0)));
}
