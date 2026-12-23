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
    let p = P.xz * TILE;
    let uv = map_at(P.xz);
    let edge = max(abs(uv - 0.5) - 0.5, vec2(0.0)) * 2.0 * sky.deep.w;
    let shape = textureSampleLevel(shape_map, clamped, uv, 0.0);
    let coast = (shape.r - length(edge)) * TILE;
    let t = globals.time;
    // L'eau d'un marais dort : ni vague, ni écume, ni fond.
    let inside = step(length(edge), 0.0);
    // Une plage couverte par la marée, c'est encore la mer ; une mare qui déborde reste une mare.
    let near = shore_at(P.xz);
    let sea = max(smoothstep(0.3, 0.7, near), smoothstep(0.0, 0.05, sky.tide.x) * step(0.0, coast) * smoothstep(0.08, 0.3, near));
    let still = smoothstep(0.3, 0.6, soil_at(P.xz).x) * inside * (1.0 - sea);
    // Une rivière n'a qu'un mince liseré, et l'eau y paraît tout de suite profonde.
    let brook = (1.0 - sea) * (1.0 - still) * inside;
    let n1 = noise(p * 0.11 + vec2(t * 0.008, t * 0.005)).r;
    let n2 = noise(p * 0.27 - vec2(t * 0.013, -t * 0.009)).g;
    let swash = sin(t * 0.55 + n1 * 5.0) * 0.09 * (1.0 - still);
    var d = -coast + swash - 0.06;
    if (sky.tide.x > 0.0) {
        // À marée haute, l'eau gagne tout ce qui est plus bas qu'elle. La pente dit à quelle distance est le bord : sur une
        // plage presque plate, l'écume ne couvre pas tout.
        let step = 0.25 / sky.deep.w * 0.5;
        let hx = textureSampleLevel(shape_map, clamped, uv + vec2(step, 0.0), 0.0).b;
        let hz = textureSampleLevel(shape_map, clamped, uv + vec2(0.0, step), 0.0).b;
        let slope = length(vec2(hx, hz) - shape.b) / 0.25;
        let over = (sky.tide.x - max(shape.b, 0.0)) / clamp(slope, 0.16, 0.6) * TILE + swash * 0.7 - 0.05;
        d = mix(d, max(d, over), smoothstep(0.0, 0.05, sky.tide.x));
    }

    let e = vec2(0.012, 0.0);
    let qa = p * 0.19 + vec2(t * 0.017, t * 0.011);
    let qb = p * 0.43 + vec2(-t * 0.021, t * 0.016);
    let h0 = noise(qa).r + noise(qb).g * 0.6;
    let hx = noise(qa + e.xy).r + noise(qb + e.xy).g * 0.6;
    let hz = noise(qa + e.yx).r + noise(qb + e.yx).g * 0.6;
    let far_eye = distance(view.world_position.xyz, P);
    // Au loin, les vagues se fondent en grands plis au lieu de grésiller.
    let away = smoothstep(30.0, 190.0, far_eye);
    let calm = mix(1.0, 0.16, away) * (1.0 - 0.88 * still);
    let q3 = p * 1.7 + vec2(t * 0.045, -t * 0.03);
    let chop = (vec2(noise(q3).r, noise(q3 + 0.5).r) - 0.5) * 0.12 * (1.0 - smoothstep(12.0, 50.0, far_eye)) * (1.0 - 0.8 * still);
    let N = normalize(vec3((h0 - hx) * 2.4 * calm + chop.x, 1.0, (h0 - hz) * 2.4 * calm + chop.y));
    let lace = noise(p * 0.34 + vec2(t * 0.014, 0.0)).a;
    let sparkle = noise(p * 1.9 + vec2(t * 0.05, -t * 0.03)).b;
    if (d < 0.0) { discard; }

    let deep = 1.0 - exp(-d * mix(0.62, 2.6, brook));
    let far = smoothstep(2.5, 11.0, d + (n1 - 0.5) * 3.0);
    var body = mix(sky.shallow.rgb, sky.deep.rgb, smoothstep(0.0, 0.95, deep));
    body = mix(body, sky.deep.rgb * 0.72, far);
    // L'hiver, l'eau pâlit près des terres.
    let ice = sky.frost.x * (1.0 - 0.9 * min(soil_at(P.xz).y, 1.0)) * (1.0 - far);
    body = mix(body, vec3(0.44, 0.6, 0.68), ice * 0.55);
    body *= 0.93 + 0.18 * smoothstep(0.45, 0.7, n1) * (1.0 - deep * 0.4);
    // De larges courants, plus clairs ou plus sombres.
    let stream = noise(p * vec2(0.021, 0.034) + vec2(t * 0.0011, 0.0)).g;
    body *= 0.84 + 0.36 * smoothstep(0.3, 0.7, stream) * (0.4 + 0.6 * far);

    // Brune au bord, presque noire au milieu, avec des voiles de lentilles d'eau.
    let weed = smoothstep(0.56, 0.66, noise(p * 0.5 + 0.2).r * 0.7 + noise(p * 1.9).b * 0.3 + smoothstep(0.7, 0.1, d) * 0.1);
    let bog = mix(mix(vec3(0.075, 0.07, 0.03), vec3(0.016, 0.028, 0.021), smoothstep(0.0, 0.7, d)), vec3(0.1, 0.15, 0.03), weed * 0.8);
    body = mix(body, bog, still);
    // L'hiver, l'eau qui dort prend depuis les bords : de la glace bleue, et de la neige par plaques.
    let frozen = still * smoothstep(0.25, 0.6, ice * 1.3 - 0.35 * smoothstep(0.3, 2.0, d) + (n2 - 0.5) * 0.3);
    let drifts = smoothstep(0.46, 0.6, noise(p * 0.4 + 0.7).r * 0.65 + noise(p * 1.3).g * 0.35);
    body = mix(body, mix(vec3(0.3, 0.44, 0.54), vec3(0.6, 0.68, 0.79), drifts), frozen);

    let V = normalize(view.world_position.xyz - P);
    let sh = shadow_at(P, vec3(0.0, 1.0, 0.0), in.clip.xy) * cloud_at(P.xz);
    let light = sky.sun_col.rgb * sh * 0.62 + sky.top.rgb * 0.85;
    var c = body * light;
    let fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
    let mirror = sky_at(reflect(-V, N).y) * mix(vec3(1.0), vec3(0.62, 0.62, 0.36), still - frozen);
    c = mix(c, mirror * 0.95, clamp(fres * 0.8 + 0.04, 0.0, mix(0.72, 0.5, away)));
    let H = normalize(V + sky.sun.xyz);
    let spec = smoothstep(0.35, 0.75, pow(clamp(dot(N, H), 0.0, 1.0), 260.0)) * 0.8;
    let spark = step(0.8, sparkle) * pow(clamp(dot(N, H), 0.0, 1.0), 22.0);
    c += sky.sun_col.rgb * sh * (spec + spark * 0.5) * calm;

    // L'écume : un trait qui respire au bord, et deux rouleaux qui arrivent et s'effacent.
    let brim = smoothstep(0.13 + 0.06 * n2, 0.05, d);
    var wave = 0.0;
    for (var k = 0; k < 2; k++) {
        let f = fract(t * 0.085 + f32(k) * 0.5 + n1 * 0.25);
        let at = mix(1.55, 0.1, f);
        let band = smoothstep(0.1, 0.0, abs(d - at)) * smoothstep(0.0, 0.25, f) * (1.0 - f * 0.35);
        wave = max(wave, band * smoothstep(0.7, 0.34, lace));
    }
    // Des moutons, au large : un trait d'écume naît sur une crête, s'étire et s'éteint.
    let life = noise(p * 0.06 + vec2(t * 0.006, 3.0)).r;
    let ridge = noise(p * vec2(0.16, 0.5) + vec2(t * 0.02, t * 0.008)).g;
    let sheep = smoothstep(0.79, 0.815, ridge + (life - 0.5) * 0.3) * smoothstep(1.6, 3.0, d) * (1.0 - smoothstep(45.0, 90.0, far_eye)) * smoothstep(0.62, 0.4, lace);
    // Un liseré de glace le long des autres rives.
    let rim = ice * (1.0 - still) * smoothstep(0.3, 0.16, d + (n2 - 0.5) * 0.3 + (lace - 0.5) * 0.1) * 0.75;
    let foam = max(clamp(brim + wave * 0.85 + sheep * 0.8, 0.0, 1.0) * (1.0 - still) * (1.0 - 0.72 * brook), rim);
    c = mix(c, vec3(0.95, 0.98, 1.0) * (sky.sun_col.rgb * sh * 0.55 + sky.top.rgb * 0.9), foam);
    var a = clamp(mix(0.3, 1.0, smoothstep(0.0, 0.62, deep)) + foam + fres * 0.4 + still * 0.6, 0.0, 1.0);
    a *= smoothstep(0.0, 0.035, d);
    return vec4(hazed(c, P), a);
}
