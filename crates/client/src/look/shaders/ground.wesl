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
    let raw = textureSample(soil_map, clamped, map_at(P.xz));
    let land = lands(ways.r, raw, (n4 - 0.5) * 0.9 + (n3 - 0.5) * 0.6);
    let soil = land.soil;
    let marsh = soil.x;
    let ash = soil.y;
    let stony = soil.z;
    let heat = clamp(raw.y - 1.0, 0.0, 1.0);
    let shore = land.shore;
    let loose = (drift - 0.5) * (0.4 + 0.5 * shore);
    let sandy = smoothstep(0.42, 0.58, shape.g + (n1 - 0.5) * 0.42 + loose + (n4 - 0.5) * 0.22);

    let care = care_at(P.xz, (n1 - 0.5) * 1.6 + (n3 - 0.5) * 0.8);
    let kept = care.x;
    let soot = care.y;
    var grass = turf(P.xz, soil, shore);
    grass *= 0.9 + 0.16 * n3 + 0.06 * n2;
    grass = mix(grass, grass * vec3(0.72, 0.78, 0.62), smoothstep(0.1, 0.9, shape.a) * 0.8);

    // Le sous-bois : de la terre noire, et des feuilles mortes par plaques.
    if (soil.w > 0.01) {
        let bed = soil.w * smoothstep(0.38, 0.62, n1 * 0.6 + drift * 0.4 + shape.a * 0.16);
        let leaf = noise(p * 2.7 + 0.2);
        let fallen = smoothstep(0.34, 0.24, leaf.a) * smoothstep(0.42, 0.6, noise(p * 0.45 + 0.6).r + shape.a * 0.12);
        grass = mix(grass, vec3(0.088, 0.062, 0.03) * (0.8 + 0.5 * n3), bed * 0.62);
        grass = mix(grass, mix(vec3(0.25, 0.105, 0.03), vec3(0.3, 0.19, 0.05), leaf.r), fallen * soil.w * 0.72 * (1.0 - kept));
    }

    // Le marais : la boue luit, et l'eau affleure dans les creux.
    let low = noise(p * 0.19 + 0.71).r * 0.6 + n3 * 0.28 + n1 * 0.12;
    let edge = smoothstep(1.3, 0.1, coast);
    // Là où l'on cultive, on l'a drainé.
    let mud = marsh * smoothstep(0.47, 0.56, low + edge * 0.2 - 0.12 * kept);
    let pool = (1.0 - 0.9 * kept) * marsh * smoothstep(0.655, 0.68, low + (n1 - 0.5) * 0.1) * smoothstep(0.3, 0.5, coast) * smoothstep(0.96, 0.985, N.y) * (1.0 - smoothstep(0.1, 0.4, ways.g));
    let slime = mix(vec3(0.05, 0.036, 0.021), vec3(0.082, 0.062, 0.034), n3) * (0.9 + 0.2 * n2);
    grass = mix(grass, slime, mud * 0.86);
    grass = mix(grass, vec3(0.012, 0.019, 0.015), pool);

    // La cendre : des coulées sombres, d'autres brunes, et la rouille qui les suit.
    let cinder = noise(p * 1.35 + 0.17);
    if (ash > 0.0) {
        let flow = noise(vec2(p.x * 0.3 + p.y * 0.17, p.y * 0.09 - p.x * 0.15) + (n1 - 0.5) * 0.2);
        var dust = mix(vec3(0.036, 0.031, 0.033), vec3(0.098, 0.079, 0.07), smoothstep(0.3, 0.72, drift * 0.55 + n1 * 0.45));
        dust = mix(dust, vec3(0.142, 0.058, 0.036), smoothstep(0.54, 0.78, flow.g * 0.72 + n3 * 0.28) * 0.7);
        dust *= 0.88 + 0.24 * n3;
        // Des scories, par traînées.
        let strewn = smoothstep(0.54, 0.68, noise(p * 0.21 + 0.43).r * 0.65 + n3 * 0.35) * smoothstep(0.78, 0.93, N.y);
        let chip = (n4 - 0.5) * 0.09;
        let coal = noise(p * 0.62 + 0.29);
        dust = mix(dust, dust * mix(0.35, 1.7, step(0.62, cinder.g)), smoothstep(0.15, 0.1, cinder.a + chip) * strewn);
        dust = mix(dust, mix(vec3(0.02, 0.017, 0.02), vec3(0.13, 0.06, 0.04), step(0.6, coal.r)), smoothstep(0.12, 0.09, coal.a + chip) * strewn);
        grass = mix(grass, dust, ash);
    }

    if (kept > 0.0) {
        // Une terre soignée : l'herbe y est drue et fraîche, tondue par bandes, piquée de fleurs.
        let lush = meadow(P.xz) * vec3(0.78, 1.08, 0.66) + vec3(0.004, 0.012, 0.004);
        let band = 0.94 + 0.12 * smoothstep(-0.25, 0.25, sin(dot(p, vec2(2.1, 3.3)) + (n1 - 0.5) * 5.0));
        grass = mix(grass, lush * band * (0.86 + 0.2 * n3), kept * (0.62 - 0.22 * ash - 0.18 * stony));
        let petal = noise(p * 2.1 + 0.33);
        let bloom = smoothstep(0.1, 0.06, petal.a) * smoothstep(0.5, 0.62, noise(p * 0.27 + 0.13).g);
        grass = mix(grass, mix(vec3(0.62, 0.58, 0.5), vec3(0.66, 0.42, 0.06), step(0.5, petal.r)), bloom * kept * (1.0 - snow_at(P.xz)));
    }
    if (soot > 0.0) {
        // Une terre salie : grise et pelée, tachée de suie et d'huile.
        let bald = smoothstep(0.36, 0.6, n1 * 0.6 + n3 * 0.4 + 0.16 * soot);
        var grime = mix(vec3(0.098, 0.084, 0.05), vec3(0.075, 0.064, 0.055), bald) * (0.72 + 0.5 * n3);
        grime = mix(grime, vec3(0.022, 0.02, 0.022), smoothstep(0.6, 0.72, noise(p * 0.24 + 0.61).r * 0.7 + n3 * 0.3) * 0.9);
        let clinker = noise(p * 1.6 + 0.47);
        grime = mix(grime, mix(vec3(0.03, 0.028, 0.03), vec3(0.17, 0.15, 0.14), step(0.55, clinker.g)), smoothstep(0.14, 0.1, clinker.a) * bald);
        grass = mix(grass, grime, soot * 0.88);
    }

    var sand = sky.sand.rgb * (0.86 + 0.2 * n1 + 0.1 * n2);
    sand = mix(sand, slime * 1.25, marsh);
    sand = mix(sand, vec3(0.05, 0.043, 0.044) * (0.8 + 0.4 * n1), ash);
    sand = mix(sand, vec3(0.36, 0.34, 0.31) * (0.8 + 0.3 * n3), stony * 0.8);
    let ripple = sin(coast * 26.0 + n1 * 9.0) * 0.5 + 0.5;
    sand *= 1.0 - 0.05 * ripple * smoothstep(0.9, 0.2, coast);
    let tide = smoothstep(0.5, 0.75, noise(p * 0.33 + 0.9).r) * smoothstep(2.6, 0.6, coast);
    let pebble = noise(p * 1.05 + 0.4).a;
    sand = mix(sand, mix(vec3(0.26, 0.24, 0.23), vec3(0.5, 0.43, 0.36), n4), tide * smoothstep(0.17, 0.14, pebble));
    sand = mix(sand, sand * vec3(0.52, 0.49, 0.48), soot * 0.8);
    var c = mix(grass, sand, sandy);

    let wear = smoothstep(0.35, 0.75, ways.g + (n1 - 0.5) * 0.5) * 0.75;
    // Chaque région a sa terre battue.
    var clay = mix(sky.earth.rgb, vec3(0.36, 0.33, 0.28), stony * 0.75);
    clay = mix(clay, vec3(0.3, 0.2, 0.105), soil.w * 0.6);
    clay = mix(clay, vec3(0.2, 0.142, 0.078), marsh);
    clay = mix(clay, vec3(0.17, 0.134, 0.115), ash);
    let earth = clay * (0.84 + 0.26 * n3 + 0.08 * n2);
    c = mix(c, mix(earth, c, 0.35), wear * (1.0 - sandy));

    // La roche affleure là où c'est raide, en gros blocs.
    let steep = smoothstep(0.8, 0.6, N.y);
    // En montagne, des dalles percent partout l'herbe rase.
    let slab = stony * smoothstep(0.4, 0.66, drift * 0.35 + n1 * 0.4 + n3 * 0.25) * 0.78 * (1.0 - sandy);
    let rock_edge = smoothstep(0.42, 0.56, max(max(ways.b, steep * (1.0 - 0.6 * ash) * (1.0 - 0.9 * marsh)), slab) + (n3 - 0.5) * 0.22 + (n4 - 0.5) * 0.14);
    if (rock_edge > 0.0) {
        let side = pow(abs(N.xz), vec2(4.0)) + 1e-4;
        let k = side / (side.x + side.y);
        let one = blocks(vec2(P.z, P.y) * 3.4);
        let two = blocks(vec2(P.x, P.y) * 3.4);
        let flat = smoothstep(0.78, 0.93, N.y);
        var rock = (one.tone * k.x + two.tone * k.y) * (0.86 + 0.24 * n3);
        // La mousse gagne ce qui est presque plat, sauf en montagne et sur la cendre.
        rock = mix(rock, grass * 0.8, flat * 0.75 * smoothstep(2.4, 1.2, P.y) * (1.0 - stony) * (1.0 - ash));
        var lean = vec3(two.tilt.x * k.y, one.tilt.y * k.x + two.tilt.y * k.y, one.tilt.x * k.x) * smoothstep(0.92, 0.7, N.y);
        if (stony * flat > 0.0) {
            let top = blocks(P.xz * 1.9);
            rock = mix(rock, top.tone * vec3(1.12, 1.1, 1.06) * (0.9 + 0.2 * n3), stony * flat);
            lean += vec3(top.tilt.x, 0.0, top.tilt.y) * 0.3 * stony * flat;
        }
        // Du basalte, que la rouille prend par endroits.
        let lava = rock * mix(vec3(0.2, 0.175, 0.18), vec3(0.62, 0.23, 0.13), smoothstep(0.6, 0.78, drift * 0.4 + n3 * 0.6));
        c = mix(c, mix(rock, lava, max(ash, smoothstep(0.05, 0.35, raw.y))), rock_edge);
        N = normalize(N + lean * rock_edge);
    }
    // Des éclats de pierre claire sur l'herbe rase.
    c = mix(c, mix(vec3(0.3, 0.285, 0.26), vec3(0.5, 0.47, 0.42), n4), stony * (1.0 - sandy) * smoothstep(0.15, 0.1, cinder.a) * smoothstep(0.45, 0.6, n1) * 0.9);

    // Les chemins naissent des pas : l'herbe s'use par plaques, puis la terre battue gagne.
    let street = trail_at(P.xz);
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
    var snow = smoothstep(2.75, 3.15, P.y + (n1 - 0.5) * 0.9) * (1.0 - ash);
    // L'hiver, partout, mais fondue au bord de l'eau et tassée là où l'on passe.
    let thin = (1.0 - 0.6 * way) * (1.0 - 0.3 * shape.a) * smoothstep(0.12, 0.55, coast + (n1 - 0.5) * 0.4) * (1.0 - 0.75 * pool);
    let white = snow_at(P.xz);
    var winter = white * thin;
    // La marée emporte la neige des plages : on voit toujours où ne pas bâtir.
    if (sky.tide.y > 0.0) { winter *= smoothstep(-0.02, 0.1, P.y - sky.tide.y + (n1 - 0.5) * 0.08); }
    // Les flaques gèlent.
    c = mix(c, vec3(0.3, 0.42, 0.52), pool * white);
    // Sur les pentes, des creux bleus ; sur la plaine, de grandes ondes à peine teintées.
    let hollow = mix(smoothstep(0.25, 0.65, n3), 0.45 + 0.75 * (drift - 0.5) + 0.5 * (n1 - 0.5) + 0.2 * (n3 - 0.5), clamp(winter, 0.0, 1.0));
    snow = max(snow, winter) * smoothstep(0.45, 0.75, N.y + (n3 - 0.5) * 0.25);
    c = mix(c, mix(vec3(0.5, 0.61, 0.8), vec3(0.68, 0.72, 0.78), clamp(hollow, 0.0, 1.0)) * mix(vec3(1.0), vec3(0.5, 0.49, 0.5) * (0.7 + 0.6 * n3), soot * 0.75), snow);

    // Les cendres d'une éruption : grises, plus épaisses dans les creux, et par-dessus la neige.
    let fell = ash_at(P.xz);
    if (fell > 0.0) { c = mix(c, vec3(0.115, 0.108, 0.112) * (0.75 + 0.7 * n3), fell * (0.5 + 0.35 * n4) * smoothstep(0.35, 0.8, N.y)); }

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
    if (sky.tide.y > 0.0) {
        // Ce que la marée recouvre reste sombre et humide, bordé d'algues : on voit où ne pas bâtir.
        let brink = sky.tide.y - P.y + (n1 - 0.5) * 0.08 + (n4 - 0.5) * 0.04;
        c *= mix(vec3(1.0), vec3(0.74, 0.72, 0.7), smoothstep(-0.01, 0.05, brink) * smoothstep(-0.1, 0.1, coast));
        let wrack = smoothstep(0.05, 0.015, abs(brink - 0.02)) * smoothstep(0.42, 0.6, noise(p * 0.83).g) * sandy;
        c = mix(c, vec3(0.1, 0.11, 0.05) * (0.7 + 0.8 * n2), wrack * 0.8);
    }
    let under = max((sky.tide.x - P.y) * 0.55, 0.0);
    if (under > 0.0) {
        let deep = clamp(under, 0.0, 1.0);
        c = mix(c, sand, 0.6) * mix(vec3(0.82, 0.92, 0.86), vec3(0.3, 0.66, 0.66), smoothstep(0.02, 0.4, deep));
        let k = p * 0.42;
        let t = globals.time * 0.045;
        let caustic = min(noise(k + vec2(t, t * 0.7)).a, noise(k * 1.13 - vec2(t * 0.8, t)).a);
        c *= 1.0 + pow(1.0 - caustic, 6.0) * 1.1 * (1.0 - deep) * (1.0 - marsh) * (0.25 + 0.75 * land.shore);
    }
    let ao = mix(1.0, 0.82, smoothstep(0.2, 1.0, shape.a));
    N = normalize(mix(N, vec3(0.0, 1.0, 0.0), pool));
    var o = lit(c, N, P, ao, 0.0, in.clip.xy);
    let V = normalize(view.world_position.xyz - P);
    let H = normalize(V + sky.sun.xyz);
    o += sky.sun_col.rgb * wet * 0.25 * pow(clamp(dot(N, H), 0.0, 1.0), 60.0) * 1.5 * (1.0 - 0.9 * marsh);
    if (marsh > 0.0) {
        // La boue prend un reflet gras, les flaques le ciel entier.
        let slick = normalize(N + vec3(n4 - 0.5, 0.0, n3 - 0.5) * 0.35);
        o += sky.top.rgb * mud * (1.0 - pool) * 0.13 * pow(clamp(dot(slick, H), 0.0, 1.0), 14.0) * 2.0;
        let glass = mix(vec3(0.1, 0.125, 0.075), sky.haze.rgb * vec3(0.38, 0.38, 0.26), smoothstep(0.35, 0.7, noise(p * 0.12 - V.xz * 0.2).r));
        o = mix(o, glass, pool * (1.0 - 0.75 * white) * (0.4 + 0.5 * pow(1.0 - clamp(V.y, 0.0, 1.0), 2.0)));
    }
    if (heat > 0.0) {
        // Près de la lave, le feu se voit par des veines qui serpentent dans la croûte.
        let vein = abs(noise(p * 0.34 + (vec2(n3, n4) - 0.5) * 0.1).r - 0.5);
        let open = smoothstep(0.035, 0.006, vein) * smoothstep(0.35, 0.65, n3 * 0.6 + heat * 0.6);
        o += vec3(2.2, 0.46, 0.05) * open * smoothstep(0.1, 0.8, heat) + vec3(0.2, 0.042, 0.007) * heat * heat;
    }
    return vec4(hazed(o, P), 1.0);
}
