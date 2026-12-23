struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
    @location(1) nrm: vec3<f32>,
}

@vertex
fn vertex(@location(0) position: vec3<f32>, @location(1) normal: vec3<f32>) -> Out {
    var out: Out;
    out.pos = position;
    out.nrm = normal;
    out.clip = position_world_to_clip(position);
    return out;
}

struct Crag {
    tone: vec3<f32>,
    tilt: vec2<f32>,
}

// Une paroi vue de face : de grands blocs, chacun son ton et son inclinaison, fendus en blocs plus petits.
fn blocks(at: vec2<f32>) -> Crag {
    var out: Crag;
    let warp = (noise(at * 0.013).rg - 0.5) * 0.16 + (noise(at * 0.06).gr - 0.5) * 0.035;
    let q = at * vec2(0.019, 0.026) + warp;
    let big = textureSample(cobble_map, tiled, q);
    let small = textureSample(cobble_map, tiled, q * 2.7 + 0.37);
    // La même fente, un peu plus haut : son bord supérieur accroche la lumière.
    let above = textureSample(cobble_map, tiled, q + vec2(0.0, 0.0075));
    let seam = smoothstep(0.0, 0.07, big.r);
    let crack = smoothstep(0.0, 0.08, small.r);
    let shade = big.g * 0.68 + small.g * 0.32;
    out.tone = mix(vec3(0.23, 0.22, 0.235), vec3(0.44, 0.41, 0.375), smoothstep(0.15, 0.85, shade));
    out.tone *= mix(0.6, 1.0, seam) * mix(0.84, 1.0, crack);
    out.tone *= 1.0 + 0.3 * (1.0 - smoothstep(0.02, 0.09, above.r)) * seam;
    out.tilt = vec2(sin(big.g * 6.2831853), cos(big.g * 6.2831853)) * 0.42 * seam + vec2(sin(small.g * 6.2831853), cos(small.g * 6.2831853)) * 0.2 * crack;
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let P = in.pos;
    let p = P.xz * TILE;
    var N = normalize(in.nrm);
    let shape = textureSample(shape_map, clamped, map_at(P.xz));
    let ways = textureSample(ways_map, clamped, map_at(P.xz));
    let coast = shape.r * TILE;
    let n1 = noise(p * 0.31).r;
    let n2 = noise(p * 1.7).b;
    let n3 = noise(p * 0.9 + 0.5).g;
    let n4 = noise(p * 2.3 + 0.1).g;
    let drift = noise(p * 0.09 + 0.2).g;
    let sandy = smoothstep(0.42, 0.58, shape.g + (n1 - 0.5) * 0.42 + (drift - 0.5) * 0.4 + (n4 - 0.5) * 0.22);

    var grass = meadow(P.xz);
    grass *= 0.9 + 0.16 * n3 + 0.06 * n2;
    grass = mix(grass, grass * vec3(0.72, 0.78, 0.62), smoothstep(0.1, 0.9, shape.a) * 0.8);
    var sand = sky.sand.rgb * (0.86 + 0.2 * n1 + 0.1 * n2);
    let ripple = sin(coast * 26.0 + n1 * 9.0) * 0.5 + 0.5;
    sand *= 1.0 - 0.05 * ripple * smoothstep(0.9, 0.2, coast);
    let tide = smoothstep(0.5, 0.75, noise(p * 0.33 + 0.9).r) * smoothstep(2.6, 0.6, coast);
    let pebble = noise(p * 1.05 + 0.4).a;
    sand = mix(sand, mix(vec3(0.26, 0.24, 0.23), vec3(0.5, 0.43, 0.36), n4), tide * smoothstep(0.17, 0.14, pebble));
    var c = mix(grass, sand, sandy);

    let wear = smoothstep(0.35, 0.75, ways.g + (n1 - 0.5) * 0.5) * 0.75;
    let earth = sky.earth.rgb * (0.84 + 0.26 * n3 + 0.08 * n2);
    c = mix(c, mix(earth, c, 0.35), wear * (1.0 - sandy));

    // La roche affleure là où c'est raide, en gros blocs.
    let steep = smoothstep(0.8, 0.6, N.y);
    let rock_edge = smoothstep(0.42, 0.56, max(ways.b, steep) + (n3 - 0.5) * 0.22 + (n4 - 0.5) * 0.14);
    if (rock_edge > 0.0) {
        let side = pow(abs(N.xz), vec2(4.0)) + 1e-4;
        let k = side / (side.x + side.y);
        let one = blocks(vec2(P.z, P.y) * 3.4);
        let two = blocks(vec2(P.x, P.y) * 3.4);
        var rock = (one.tone * k.x + two.tone * k.y) * (0.86 + 0.24 * n3);
        // La mousse gagne ce qui est presque plat.
        rock = mix(rock, grass * 0.8, smoothstep(0.78, 0.93, N.y) * 0.75 * smoothstep(2.4, 1.2, P.y));
        c = mix(c, rock, rock_edge);
        let lean = vec3(two.tilt.x * k.y, one.tilt.y * k.x + two.tilt.y * k.y, one.tilt.x * k.x);
        N = normalize(N + lean * rock_edge * smoothstep(0.92, 0.7, N.y));
    }

    // Les chemins naissent des pas : l'herbe s'use par plaques, puis la terre battue gagne.
    let street = max(ways.r, trail_at(P.xz));
    let paved = sky.earth.w;
    let ragged = street + (n3 - 0.5) * mix(0.34, 0.1, paved) + (n4 - 0.5) * 0.16;
    let way = smoothstep(0.44, 0.56, ragged);
    let q = P.xz * 0.6;
    let stone = textureSample(cobble_map, tiled, q);
    let e = vec2(1.0 / 256.0, 0.0);
    let hx = smoothstep(0.0, 0.3, textureSample(cobble_map, tiled, q + e.xy).r) - smoothstep(0.0, 0.3, textureSample(cobble_map, tiled, q - e.xy).r);
    let hz = smoothstep(0.0, 0.3, textureSample(cobble_map, tiled, q + e.yx).r) - smoothstep(0.0, 0.3, textureSample(cobble_map, tiled, q - e.yx).r);
    if (way > 0.0 || street > 0.3) {
        var dirt = earth * (1.02 + 0.12 * n1);
        dirt = mix(dirt, dirt * 1.22, smoothstep(0.72, 0.9, n2) * 0.6);
        // Poussière claire là où l'on marche, terre plus sombre au bord, et des cailloux partout où l'on ne marche pas.
        dirt *= mix(0.82, 1.06, smoothstep(0.5, 0.95, street + (n1 - 0.5) * 0.3));
        let grit = noise(p * 1.9 + 0.7).a;
        let strewn = smoothstep(0.4, 0.62, noise(p * 0.37 + 0.31).g + (0.8 - street) * 0.25);
        let chip = strewn * smoothstep(0.17, 0.13, grit);
        dirt = mix(dirt, dirt * 0.62, strewn * smoothstep(0.23, 0.16, grit));
        dirt = mix(dirt, mix(vec3(0.34, 0.3, 0.27), vec3(0.56, 0.5, 0.43), n4), chip);
        let joint = smoothstep(0.05, 0.2, stone.r);
        var slab = mix(vec3(0.2, 0.165, 0.125), mix(vec3(0.36, 0.33, 0.285), vec3(0.5, 0.46, 0.4), stone.g), joint);
        slab *= 0.86 + 0.22 * n1;
        slab = mix(slab, grass * 0.7, (1.0 - joint) * smoothstep(0.75, 0.5, street) * 0.8);
        c = mix(c, mix(dirt, slab, paved), way);
        c *= 1.0 - 0.22 * smoothstep(0.36, 0.47, ragged) * smoothstep(0.6, 0.5, ragged);
        N = normalize(N - vec3(hx, 0.0, hz) * 0.5 * way * paved);
    }

    // La neige tient sur les sommets, bleue dans les creux.
    let snow = smoothstep(2.75, 3.15, P.y + (n1 - 0.5) * 0.9) * smoothstep(0.45, 0.75, N.y + (n3 - 0.5) * 0.25);
    c = mix(c, mix(vec3(0.5, 0.61, 0.8), vec3(0.68, 0.72, 0.78), smoothstep(0.25, 0.65, n3)), snow);

    // Un gué : des galets ronds sur du sable mouillé.
    let bank = smoothstep(0.42, 0.62, ways.a + (n3 - 0.5) * 0.3);
    if (bank > 0.0) {
        let pave = textureSample(cobble_map, tiled, P.xz * 0.34);
        let round = smoothstep(0.08, 0.3, pave.r);
        c = mix(c, mix(sky.sand.rgb * 0.5, mix(vec3(0.33, 0.33, 0.33), vec3(0.56, 0.54, 0.5), pave.g), round), bank * 0.85);
    }

    // Le rivage : sable mouillé, puis le fond de l'eau.
    let wet = smoothstep(0.55, 0.02, coast + (n1 - 0.5) * 0.12);
    c *= mix(vec3(1.0), vec3(0.68, 0.64, 0.6), wet * smoothstep(-0.3, 0.1, coast));
    let under = max(-P.y * 0.55, 0.0);
    if (under > 0.0) {
        let deep = clamp(under, 0.0, 1.0);
        c = mix(c, sky.sand.rgb, 0.6) * mix(vec3(0.82, 0.92, 0.86), vec3(0.3, 0.66, 0.66), smoothstep(0.02, 0.4, deep));
        let k = p * 0.42;
        let t = globals.time * 0.045;
        let caustic = min(noise(k + vec2(t, t * 0.7)).a, noise(k * 1.13 - vec2(t * 0.8, t)).a);
        c *= 1.0 + pow(1.0 - caustic, 6.0) * 1.1 * (1.0 - deep);
    }
    let ao = mix(1.0, 0.82, smoothstep(0.2, 1.0, shape.a));
    var o = lit(c, N, P, ao, 0.0, in.clip.xy);
    let V = normalize(view.world_position.xyz - P);
    let H = normalize(V + sky.sun.xyz);
    o += sky.sun_col.rgb * wet * 0.25 * pow(clamp(dot(N, H), 0.0, 1.0), 60.0) * 1.5;
    return vec4(hazed(o, P), 1.0);
}
