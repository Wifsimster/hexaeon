
// L'eau d'une rivière que l'on détourne : elle baisse dans son lit, et y revient d'un coup.

struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
}

// La hauteur de la vague au-dessus de l'eau : un front raide, un dos long, et des remous derrière.
fn swell(f: Flow, p: vec2<f32>) -> f32 {
    if (f.force <= 0.0 || f.head < -0.6 || f.head > 9.0) { return 0.0; }
    let x = f.head;
    let t = globals.time;
    let lump = noise0(p * 0.33 - vec2(t * 0.21, t * 0.17)).g;
    let crest = smoothstep(-0.1, 0.2, x) * exp(-max(x - 0.25, 0.0) * 0.62) * (0.34 + 0.3 * lump);
    let churn = smoothstep(0.2, 1.0, x) * exp(-x * 0.42) * (noise0(p * 0.62 + vec2(t * 0.31, -t * 0.27)).r - 0.42) * 0.5;
    return max(crest + churn, 0.0) * f.force * smoothstep(0.5, 0.86, f.bed);
}
// La surface : le front roule sur le fond et s'arrondit ; il passe aussi par-dessus les gués.
fn top_at(p: vec2<f32>) -> f32 {
    let f = flow_at(p);
    let up = swell(f, p);
    if (up <= 0.0) { return level_of(f); }
    let shape = textureSampleLevel(shape_map, clamped, map_at(p), 0.0);
    let ground = shape.b;
    let low = max(smoothstep(0.85, 0.35, shape.r), smoothstep(0.87, 0.95, f.bed + (noise0(p * 0.37).g - 0.5) * 0.14));
    let over = ground - 0.1 + (up * 0.6 + 0.1) * low * smoothstep(3.5, 1.2, f.head);
    let nose = 1.0 - clamp((f.head + 0.06) / 0.55, 0.0, 1.0);
    // Là où il reste de l'eau, elle roule dessus.
    let foot = mix(sky.tide.x, min(ground, 0.0) - 0.06, min(f.was * 3.0, 1.0));
    return mix(max(sky.tide.x + up, over), foot, nose * nose);
}

@vertex
fn vertex(@location(0) position: vec3<f32>, @location(1) normal: vec3<f32>) -> Out {
    var out: Out;
    out.pos = vec3(position.x, top_at(position.xz), position.z);
    out.clip = position_world_to_clip(out.pos);
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let P = in.pos;
    let f = flow_at(P.xz);
    if (!runs(f)) { discard; }
    let shape = textureSampleLevel(shape_map, clamped, map_at(P.xz), 0.0);
    var own = Reach(shape.r + f.cut, 0.0, 0.0, 0.0, 0.0, 0.0, vec2(0.0));
    if (f.force > 0.0) {
        let e = 0.07;
        let here = top_at(P.xz);
        own.tilt = vec2(top_at(P.xz + vec2(e, 0.0)) - here, top_at(P.xz + vec2(0.0, e)) - here) / e;
        // Elle passe par-dessus ses rives.
        own.coast = min(own.coast, (shape.b - P.y) * 1.6 + 0.03);
        let p = P.xz * TILE;
        let t = globals.time;
        let x = f.head;
        // Des traînées d'écume étirées par le courant, et des bouillons par-dessus.
        let bent = noise(p * 0.45 + vec2(t * 0.05, -t * 0.04)).rg - 0.5;
        let along = vec2(x * 0.3 + bent.x * 0.35, shape.r * 0.95 + bent.y * 0.7 + p.x * 0.11);
        let streak = noise(along + vec2(t * 0.11, 0.0)).a * 0.55 + noise(along * vec2(1.7, 2.3) + vec2(t * 0.16, 0.4)).r * 0.45;
        // Sur le front, presque droit, on compte aussi la hauteur : l'écume n'y est pas étirée.
        let up = vec2(flow_at(P.xz + vec2(0.3, 0.0)).head, flow_at(P.xz + vec2(0.0, 0.3)).head) - x;
        let q = p + P.y * 0.8 * up / max(length(up), 0.02);
        let boil = noise(q * 1.3 + vec2(t * 0.13, -t * 0.1)).a * 0.6 + noise(q * 2.9 - vec2(t * 0.12, t * 0.17)).r * 0.4;
        // Le front est tout blanc, puis la boue perce de partout.
        let crest = smoothstep(-0.2, 0.0, x) * smoothstep(0.85, 0.2, x);
        let trail = smoothstep(0.0, 0.5, x) * exp(-max(x - 0.6, 0.0) * 0.42);
        let lace = min(streak, boil);
        // Au large, elle s'effiloche.
        let whole = f.force * mix(1.0, smoothstep(0.5, 0.85, f.bed + (bent.x + bent.y) * 0.7), smoothstep(0.6, 0.0, f.left));
        own.froth = whole * clamp(crest * smoothstep(0.62, 0.3, boil - 0.18 * crest) + trail * smoothstep(0.3, 0.12, lace) * 0.85, 0.0, 0.96);
        // Elle mousse : des bosses partout, que le soleil prend d'un côté.
        let knobs = noise(q * 0.9 + vec2(t * 0.09, -t * 0.07)).rg * 0.6 + noise(q * 2.3 - vec2(t * 0.1, 0.0)).gb * 0.4;
        own.tilt = mix(own.tilt, own.tilt * 0.35 + (knobs - 0.5) * 3.0, own.froth);
        own.silt = whole * smoothstep(-0.2, 0.1, x) * exp(-max(x - 2.6, 0.0) * 0.32) * 0.95;
    }
    return surface(P, in.clip.xy, own);
}
