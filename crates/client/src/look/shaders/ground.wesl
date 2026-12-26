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

// La distance au bord de la route, dedans en positif, lue sur une courbe qui passe entre les points : ses bordures sont lisses.
fn kerb_at(p: vec2<f32>) -> f32 {
    let size = vec2<f32>(textureDimensions(kerb_map));
    let q = (p - sky.trail.xy) * sky.trail.zw * size - 0.5;
    let i = floor(q);
    let f = q - i;
    let g = 1.0 - f;
    let one = g * g * g / 6.0;
    let two = 2.0 / 3.0 - f * f * (2.0 - f) * 0.5;
    let four = f * f * f / 6.0;
    let near = one + two;
    let a = (i - 0.5 + two / near) / size;
    let b = (i + 1.5 + four / (1.0 - near)) / size;
    let low = mix(textureSampleLevel(kerb_map, clamped, vec2(b.x, a.y), 0.0).r, textureSampleLevel(kerb_map, clamped, a, 0.0).r, near.x);
    let high = mix(textureSampleLevel(kerb_map, clamped, b, 0.0).r, textureSampleLevel(kerb_map, clamped, vec2(a.x, b.y), 0.0).r, near.x);
    return -mix(high, low, near.y);
}

// Où l'on est sur la route : de combien à côté du milieu, à quelle distance de son départ, et si l'on est loin de tout carrefour.
fn lay_of(i: vec2<i32>, p: vec2<f32>, size: vec2<i32>) -> vec3<f32> {
    let v = textureLoad(lay_map, clamp(i, vec2(0), size - 1), 0);
    let a = f32(v.b) / 65536.0 * 6.2831853;
    let d = p - sky.trail.xy - (vec2<f32>(i) + 0.5) / (sky.trail.zw * vec2<f32>(size));
    let way = vec2(cos(a), sin(a));
    return vec3((f32(v.r) - 32768.0) / 1024.0 + dot(d, vec2(-way.y, way.x)), f32(v.g) / 256.0 + dot(d, way), f32(v.a) / 65535.0);
}
fn lay_at(p: vec2<f32>) -> vec3<f32> {
    let size = vec2<i32>(textureDimensions(lay_map));
    let q = (p - sky.trail.xy) * sky.trail.zw * vec2<f32>(size) - 0.5;
    let i = vec2<i32>(floor(q));
    let f = fract(q);
    let near = lay_of(i + vec2<i32>(round(f)), p, size);
    var all = vec3(0.0);
    var clear = 0.0;
    for (var k = 0; k < 4; k++) {
        let c = vec2(k & 1, k >> 1u);
        let one = lay_of(i + c, p, size);
        let part = mix(1.0 - f, f, vec2<f32>(c));
        let w = part.x * part.y;
        var off = one.xy - near.xy;
        off.y -= 256.0 * round(off.y / 256.0);
        clear += one.z * w;
        // Une autre route : ses pierres ne sont pas dans le même sens.
        if (max(abs(off.x), abs(off.y)) < 0.3) { all += vec3(off, 1.0) * w; }
    }
    return vec3(near.xy + all.xy / max(all.z, 1e-3), clear);
}

struct Tile { edge: f32, tone: f32, tilt: vec2<f32> }

// Des pierres taillées en rangs, décalés d'un rang sur l'autre : la distance au joint, un ton par pierre, son dévers.
fn tiles(at: vec2<f32>, size: vec2<f32>) -> Tile {
    let r = at / size;
    let row = floor(r.y);
    let x = r.x + row * 0.5;
    let f = vec2(fract(x), fract(r.y));
    let cell = vec2(floor(x), row);
    let one = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.547);
    let two = fract(one * 91.37);
    let near = min(f, 1.0 - f) * size;
    return Tile(min(near.x, near.y), one, vec2(one, two) - 0.5);
}

// Ce que couvre un pixel sur le sol. Les branches ci-dessous ne se suivent pas d'un pixel à l'autre : on le leur dit.
var<private> foot: mat2x2<f32>;
fn stones(at: vec2<f32>, k: f32, by: vec2<f32>) -> vec4<f32> { return textureSampleGrad(cobble_map, tiled, at * k + by, foot[0] * k, foot[1] * k); }
fn grain(at: vec2<f32>, k: f32) -> vec4<f32> { return textureSampleGrad(noise_map, tiled, at * k, foot[0] * k, foot[1] * k); }

struct Paved { tone: vec3<f32>, tilt: vec2<f32>, shine: f32, glow: vec3<f32> }

// Ce qu'une époque met sous les pas. `lane` : où l'on est sur la route ; `d` : la distance à son bord ; `px` : ce que couvre un
// pixel, pour que les joints se fondent de loin au lieu de scintiller.
fn paved(era: i32, at: vec2<f32>, lane: vec3<f32>, d: f32, px: f32, dirt: vec3<f32>, turf: vec3<f32>, soil: vec4<f32>, shore: f32, n: vec4<f32>) -> Paved {
    var out = Paved(dirt, vec2(0.0), 0.0, vec3(0.0));
    if (era <= 0) { return out; }
    // La pierre du pays : blonde sur la côte, claire en montagne, du basalte au volcan. Le marais n'a que du bois.
    let local = mix(mix(mix(vec3(1.0), vec3(1.12, 1.0, 0.8), shore), vec3(1.08, 1.08, 1.06), soil.z), vec3(0.36, 0.33, 0.35), soil.y);
    let moss = mix(turf * 0.8, turf, soil.w);
    // Les pierres se rangent en travers de la route ; sur une place ou à un carrefour, toutes dans le même sens.
    let straight = lane.z > 0.5;
    let turned = select(vec2(at.x * 0.921 - at.y * 0.389, at.x * 0.389 + at.y * 0.921), lane.xy, straight);
    if (era == 1) {
        // Empierré : de grandes pierres plates jetées dans la terre, et des petites rangées au bord.
        let big = stones(at, 0.31, vec2(0.2));
        let small = stones(at, 0.78, vec2(0.0));
        let rim = smoothstep(0.0, 0.04, d) * smoothstep(0.24, 0.17, d + (n.x - 0.5) * 0.06);
        let laid = smoothstep(0.1, 0.17, big.r) * step(0.4, big.g) * (1.0 - rim);
        let held = smoothstep(0.07, 0.2, small.r) * rim;
        let gravel = mix(dirt, vec3(0.4, 0.365, 0.31) * local, 0.38);
        let shade = fract(big.g * 7.3) * laid + small.g * held;
        var stone = mix(vec3(0.32, 0.3, 0.27), vec3(0.52, 0.48, 0.42), shade) * local;
        // Au marais, des rondelles de bois : l'écorce, puis les cernes.
        let ring = mix(fract(small.r * 5.0), fract(big.r * 6.0), laid);
        let log = mix(vec3(0.24, 0.145, 0.07), vec3(0.42, 0.28, 0.15), smoothstep(0.15, 0.6, ring)) * (0.8 + 0.35 * shade);
        stone = mix(stone, log, soil.x);
        out.tone = mix(gravel * (0.92 + 0.16 * n.y), stone * (0.9 + 0.2 * n.z), max(laid, held));
        out.tone *= 1.0 - 0.3 * smoothstep(0.03, 0.1, big.r) * step(0.4, big.g) * (1.0 - rim) * (1.0 - laid);
        // Les roues y creusent deux ornières.
        let rut = smoothstep(0.045, 0.015, abs(abs(lane.x + (n.y - 0.5) * 0.04) - 0.115)) * lane.z * smoothstep(0.3, 0.55, n.x);
        out.tone = mix(out.tone, dirt * 0.62, rut * 0.75);
        return out;
    }
    if (era == 2) {
        // Des pavés ronds, l'herbe dans leurs joints ; au marais, des planches.
        let stone = stones(at, 0.6, vec2(0.0));
        let joint = smoothstep(0.05, 0.2, stone.r);
        let rim = smoothstep(0.17, 0.13, d);
        let head = stones(at, 0.42, vec2(0.6));
        let held = smoothstep(0.05, 0.13, head.r);
        var slab = mix(vec3(0.33, 0.3, 0.26), vec3(0.51, 0.47, 0.405), stone.g) * local;
        slab = mix(vec3(0.17, 0.14, 0.105) * local, slab, joint);
        slab = mix(slab, moss, (1.0 - joint) * smoothstep(0.7, 0.1, d) * 0.75);
        slab = mix(slab, mix(vec3(0.17, 0.14, 0.105), vec3(0.56, 0.525, 0.46) * (0.82 + 0.3 * head.g), held) * local, rim);
        out.tone = slab * (0.88 + 0.22 * n.x);
        let e = vec2(1.0 / 256.0, 0.0);
        let h = vec4(stones(at, 0.6, e.xy).r, stones(at, 0.6, -e.xy).r,
            stones(at, 0.6, e.yx).r, stones(at, 0.6, -e.yx).r);
        let s = smoothstep(vec4(0.0), vec4(0.3), h);
        out.tilt = vec2(s.x - s.y, s.z - s.w) * 0.5 * (1.0 - rim);
        if (soil.x > 0.0) {
            let board = tiles(turned, vec2(1.1, 0.17));
            let gap = smoothstep(0.008 - px, 0.016 + px, board.edge);
            let grain = noise0(turned * vec2(0.35, 2.6)).r;
            let wood = mix(vec3(0.2, 0.125, 0.065), vec3(0.4, 0.27, 0.15), board.tone * 0.6 + grain * 0.4) * mix(0.35, 1.0, gap);
            out.tone = mix(out.tone, wood, soil.x);
            out.tilt = mix(out.tilt, vec2(0.0, board.tilt.x * 0.12), soil.x);
        }
        return out;
    }
    if (era == 3) {
        // Des pavés de granit en rangs serrés, un caniveau, une bordure, et des plaques de fonte.
        let sett = tiles(turned + (n.xy - 0.5) * 0.012, vec2(0.225, 0.13));
        let joint = smoothstep(0.004 - px, 0.02 + px, sett.edge);
        var block = mix(vec3(0.135, 0.138, 0.155), vec3(0.3, 0.285, 0.285), sett.tone) * mix(vec3(1.0), local, 0.6);
        block = mix(block, vec3(0.3, 0.135, 0.09), step(0.86, fract(sett.tone * 13.7)) * 0.7);
        out.tone = mix(vec3(0.06, 0.055, 0.052), block, joint) * (0.84 + 0.3 * n.x);
        out.tilt = sett.tilt * 0.22 * joint;
        out.shine = 0.16 * joint;
        let kerb = tiles(turned.yx * vec2(1.0, 0.8) + 0.3, vec2(0.62, 0.62));
        let cut = smoothstep(0.0, 0.012 + px, kerb.edge);
        let edge = mix(vec3(0.2, 0.19, 0.18), mix(vec3(0.4, 0.385, 0.36), vec3(0.5, 0.48, 0.45), kerb.tone), cut) * mix(vec3(1.0), local, 0.6);
        let on = smoothstep(0.125 + px, 0.115 - px, d);
        out.tone = mix(out.tone * mix(0.45, 1.0, smoothstep(0.12, 0.21, d)), edge, on);
        out.tilt *= 1.0 - on;
        return iron(out, at, d, px);
    }
    if (era == 4) {
        // Du goudron, repris par endroits, entre deux trottoirs de béton ; une bande blanche le borde, que les pas effacent.
        let speck = grain(at, 1.9).b;
        let mend = smoothstep(0.55, 0.57, grain(at + 3.6, 0.11).g);
        out.tone = mix(vec3(0.088, 0.09, 0.1), vec3(0.128, 0.126, 0.13), mend) * (0.86 + 0.24 * speck + 0.18 * (n.x - 0.5));
        out.tone *= mix(vec3(1.0), vec3(1.25, 0.95, 0.88), soil.y);
        let crack = abs(grain(at + 0.7, 0.19).r - 0.5) + smoothstep(0.62, 0.42, grain(at + 10.0, 0.07).g) * 0.1;
        out.tone *= mix(0.62, 1.0, smoothstep(0.002, 0.006 + px * 0.1, crack));
        // Des tirets au milieu, que les roues effacent par endroits.
        let dash = smoothstep(0.022 + px, 0.018, abs(lane.x)) * smoothstep(0.24 + px, 0.23, abs(fract(lane.y / 0.9) - 0.5) * 0.9);
        out.tone = mix(out.tone, vec3(0.74, 0.71, 0.62), dash * smoothstep(0.8, 1.0, lane.z) * smoothstep(0.28, 0.4, n.y) * 0.9);
        let flag = tiles(turned, vec2(0.4, 0.4));
        let seam = smoothstep(0.002, 0.01 + px, flag.edge);
        let side = vec3(0.47, 0.455, 0.43) * (0.9 + 0.14 * flag.tone) * mix(0.72, 1.0, seam);
        out.tone = mix(out.tone * mix(0.6, 1.0, smoothstep(0.13, 0.17, d)), side, smoothstep(0.135 + px, 0.125 - px, d));
        out.shine = 0.1;
        return iron(out, at, d - 0.06, px);
    }
    // De grandes dalles claires, sans un brin d'herbe ; un filet de lumière court le long du bord.
    let slab = tiles(turned, vec2(0.66, 0.54));
    let seam = smoothstep(0.004 - px, 0.012 + px, slab.edge);
    let bevel = smoothstep(0.012, 0.045 + px, slab.edge);
    out.tone = mix(vec3(0.31, 0.325, 0.37), vec3(0.45, 0.455, 0.475), 0.25 + 0.75 * slab.tone) * mix(0.42, mix(0.86, 1.0, bevel), seam);
    out.tone = mix(out.tone, vec3(0.14, 0.155, 0.2), step(0.88, slab.tone) * seam * 0.8);
    out.shine = 0.5 * seam;
    // Des éclats filent le long de la route, du foyer vers les bords.
    let head = fract(globals.time * 0.32 - lane.y / 6.0);
    let run = 0.34 + 1.5 * exp(-head * 7.0) * smoothstep(0.0, 0.015, head) * lane.z;
    let strip = smoothstep(0.075 - px, 0.085, d) * smoothstep(0.135 + px, 0.125, d);
    out.tone = mix(out.tone, vec3(0.1, 0.13, 0.16), smoothstep(0.06, 0.07, d) * smoothstep(0.15, 0.14, d));
    out.glow = vec3(0.08, 0.72, 0.86) * strip * run;
    return out;
}

// Une plaque de fonte, de loin en loin.
fn iron(base: Paved, at: vec2<f32>, d: f32, px: f32) -> Paved {
    var out = base;
    let q = at / 3.4 + vec2(0.21, 0.67);
    let cell = floor(q);
    let one = fract(sin(dot(cell, vec2(41.3, 289.1))) * 43758.547);
    let spot = (fract(q) - 0.25 - 0.5 * vec2(one, fract(one * 57.3))) * 3.4;
    let far = length(spot);
    if (far > 0.17 || d < 0.3) { return out; }
    let stud = tiles(spot + 5.0, vec2(0.045, 0.045));
    let plate = mix(vec3(0.075, 0.072, 0.075), vec3(0.17, 0.16, 0.155), smoothstep(0.006, 0.014, stud.edge) * step(far, 0.105));
    let ring = smoothstep(0.012 + px, 0.0, abs(far - 0.125));
    let on = smoothstep(0.155 + px, 0.15, far);
    out.tone = mix(out.tone, mix(plate, vec3(0.24, 0.225, 0.21), ring), on);
    out.tilt *= 1.0 - on;
    out.shine = mix(out.shine, 0.4, on);
    return out;
}

// De combien on est sous la mer.
fn under_sea(P: vec3<f32>) -> f32 { return max(sky.tide.x - P.y, 0.0); }

struct Dry { tone: vec3<f32>, tilt: vec2<f32>, puddle: f32 }

// Le lit d'une rivière dont l'eau est partie : de la vase qui se craquelle en séchant, des galets par bancs, des flaques.
// `s` : la distance à la rive d'autrefois, négative ; `n` : les grains du sol, du plus large au plus fin.
fn riverbed(at: vec2<f32>, s: f32, flow: Flow, soil: vec4<f32>, shore: f32, n: vec4<f32>) -> Dry {
    var out: Dry;
    let deep = smoothstep(-0.1, -0.75, s + (n.x - 0.5) * 0.5);
    let aged = smoothstep(0.2, 4.5, flow.dry + (n.x - 0.5) * 2.0);
    let ash = min(soil.y, 1.0);
    let wide = noise(at * 0.17 + 0.43);
    // Le sable gagne près de la mer, et sur la côte.
    let salty = max(shore, smoothstep(3.4, 0.6, flow.left + (n.y - 0.5) * 1.6)) * (1.0 - soil.x) * (1.0 - ash);
    var silt = mix(vec3(0.2, 0.142, 0.088), vec3(0.32, 0.25, 0.17), n.y * 0.6 + n.x * 0.4);
    silt = mix(silt, vec3(0.17, 0.12, 0.068) * (0.75 + 0.5 * n.y), soil.w * 0.7);
    silt = mix(silt, vec3(0.25, 0.24, 0.225) * (0.75 + 0.5 * n.y), soil.z * 0.75);
    silt = mix(silt, vec3(0.066, 0.045, 0.028) * (0.7 + 0.7 * n.y), soil.x);
    silt = mix(silt, vec3(0.17, 0.15, 0.14) * (0.7 + 0.6 * n.y), ash);
    silt = mix(silt, sky.sand.rgb * (0.7 + 0.24 * n.x), salty);

    // La vase : des plaques qui se fendent et se relèvent sur leurs bords à mesure qu'elles sèchent.
    let warp = (noise(at * 0.21).rg - 0.5) * 0.1;
    let plate = textureSample(cobble_map, tiled, at * 0.56 + warp * 1.6);
    let open = aged * smoothstep(0.42, 0.6, wide.r * 0.6 + n.x * 0.4 + 0.12 * deep) * (1.0 - salty) * (1.0 - 0.7 * soil.z);
    out.tone = silt * (1.0 + (plate.g - 0.5) * 0.28 * open);
    out.tone *= mix(1.0, mix(0.42, 1.0, smoothstep(0.01, 0.045, plate.r)), open);
    out.tone *= 1.0 + 0.3 * open * smoothstep(0.05, 0.1, plate.r) * smoothstep(0.2, 0.1, plate.r);
    // Le sable garde les rides du courant.
    let ripple = sin(flow.along * 15.0 + n.x * 9.0 + s * 4.0) * 0.5 + 0.5;
    out.tone *= 1.0 - 0.15 * ripple * max(salty, 0.3) * (1.0 - open);

    // Des bancs de galets, ronds et clairs, plus gros en montagne ; de la scorie au volcan.
    let big = textureSample(cobble_map, tiled, at * 0.58 + 0.17);
    let small = textureSample(cobble_map, tiled, at * 1.12 + 0.53);
    let bank = smoothstep(0.44, 0.66, wide.g * 0.62 + n.x * 0.38 + 0.16 * soil.z + 0.1 * ash - 0.12 * salty - 0.16 * soil.x);
    let few = 1.0 - 0.3 * bank - 0.18 * soil.z;
    let many = 0.94 - 0.5 * bank;
    // Chacun sa taille, et de la vase entre eux : jamais un pavage.
    let girth = vec2(fract(big.g * 7.31), fract(small.g * 5.77)) * vec2(0.16, 0.2);
    let one = smoothstep(0.07, 0.15, big.r - girth.x) * step(few, big.g);
    let two = smoothstep(0.06, 0.14, small.r - girth.y) * step(many, small.g);
    let shade = mix(fract(small.g * 17.7), fract(big.g * 19.3), one);
    var stone = mix(vec3(0.25, 0.24, 0.235), vec3(0.55, 0.51, 0.45), shade * 0.8 + 0.2 * n.y);
    stone = mix(stone, mix(vec3(0.05, 0.046, 0.054), vec3(0.2, 0.085, 0.055), shade * shade), ash);
    stone = mix(stone, vec3(0.1, 0.085, 0.055) + 0.09 * shade, soil.x);
    let on = max(one, two);
    let round = smoothstep(0.08, 0.3, mix(small.r - girth.y, big.r - girth.x, one));
    let foot = max(smoothstep(-0.02, 0.07, big.r - girth.x) * step(few, big.g), smoothstep(-0.02, 0.06, small.r - girth.y) * step(many, small.g));
    out.tone *= 1.0 - 0.45 * foot * (1.0 - on);
    out.tone = mix(out.tone, stone * mix(0.62, 1.1, round), on);
    let turn = mix(small.g, big.g, one) * 40.0;
    out.tilt = vec2(sin(turn), cos(turn)) * on * (1.0 - round) * 0.35;

    // L'eau a laissé ses niveaux sur les bords, et tout reste sombre là où elle vient de partir.
    let mark = smoothstep(0.7, 1.0, sin(s * 26.0 + n.x * 5.0)) * smoothstep(-0.7, -0.2, s);
    out.tone *= 1.0 - 0.22 * mark * (1.0 - on);
    let damp = max(1.0 - aged, 0.8 * deep * (1.0 - 0.5 * aged));
    out.tone *= mix(1.0, 0.54, damp);
    let hole = n.x * 0.45 + wide.b * 0.1 + wide.r * 0.45;
    out.puddle = smoothstep(0.4 + 0.16 * aged, 0.43 + 0.17 * aged, hole) * smoothstep(-0.42, -0.62, s) * (1.0 - 0.8 * one);
    out.tone *= 1.0 - 0.35 * smoothstep(0.31 + 0.18 * aged, 0.42 + 0.16 * aged, hole) * smoothstep(-0.3, -0.55, s);
    out.tone = mix(out.tone, mix(vec3(0.02, 0.075, 0.075), silt * 0.3, 0.3), out.puddle * 0.92);
    out.tilt *= 1.0 - out.puddle;
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let P = in.pos;
    let p = P.xz * TILE;
    var N = normalize(in.nrm);
    let shape = textureSample(shape_map, clamped, map_at(P.xz));
    let ways = textureSample(ways_map, clamped, map_at(P.xz));
    // Là où l'on détourne une rivière, l'eau s'est retirée de ses rives.
    let flow = flow_at(P.xz);
    let coast = (shape.r + flow.cut) * TILE;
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
    var mud = marsh * smoothstep(0.47, 0.56, low + edge * 0.2 - 0.12 * kept);
    var pool = (1.0 - 0.9 * kept) * marsh * smoothstep(0.655, 0.68, low + (n1 - 0.5) * 0.1) * smoothstep(0.3, 0.5, coast) * smoothstep(0.96, 0.985, N.y) * (1.0 - smoothstep(0.1, 0.4, ways.g));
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
    // Un lac que l'on retient n'a pas encore de plage : de la terre détrempée.
    if (flow.lake > 0.0) { sand = mix(sand, mix(vec3(0.24, 0.175, 0.11), vec3(0.36, 0.28, 0.185), n1) * (0.8 + 0.3 * n3) * mix(1.0, 0.4, max(marsh, ash)), flow.lake * 0.75); }
    var c = mix(grass, sand, sandy);
    let bare = smoothstep(0.1, -0.14, shape.r + (n3 - 0.5) * 0.16) * smoothstep(0.0, 0.3, flow.cut) * smoothstep(0.5, 0.56, flow.bed);
    var puddle = 0.0;
    if (bare > 0.0) {
        let dry = riverbed(P.xz, shape.r, flow, soil, shore, vec4(n1, n3, n4, n2));
        c = mix(c, dry.tone, bare);
        N = normalize(N + vec3(dry.tilt.x, 0.0, dry.tilt.y) * bare);
        puddle = dry.puddle * bare;
        N = normalize(mix(N, vec3(0.0, 1.0, 0.0), puddle));
    }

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
    let rock_edge = smoothstep(0.42, 0.56, max(max(ways.b, steep * (1.0 - 0.6 * ash) * (1.0 - 0.9 * marsh) * (1.0 - flow.lake) * (1.0 - smoothstep(0.1, 0.4, flow.bed) * smoothstep(0.0, 0.4, flow.cut))), slab) + (n3 - 0.5) * 0.22 + (n4 - 0.5) * 0.14);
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

    // Les chemins naissent des pas : l'herbe s'use par plaques, puis la terre battue gagne. Les routes passent par-dessus.
    let street = trail_at(P.xz);
    let ragged = street + (n3 - 0.5) * 0.34 + (n4 - 0.5) * 0.16;
    let way = smoothstep(0.44, 0.56, ragged);
    let route = street_at(P.xz);
    let ax = dpdx(P.xz);
    let ay = dpdy(P.xz);
    var on = 0.0;
    var glow = vec3(0.0);
    var shine = 0.0;
    if (way > 0.0 || street > 0.3 || route.x > -0.4) {
        var dirt = earth * (1.02 + 0.12 * n1);
        dirt = mix(dirt, dirt * 1.22, smoothstep(0.72, 0.9, n2) * 0.6);
        // Poussière claire là où l'on marche, terre plus sombre au bord, et des cailloux partout où l'on ne marche pas.
        dirt *= mix(0.82, 1.06, smoothstep(0.5, 0.95, street + (n1 - 0.5) * 0.3));
        let grit = noise(p * 1.9 + 0.7).a;
        let strewn = smoothstep(0.4, 0.62, noise(p * 0.37 + 0.31).g + (0.8 - street) * 0.25);
        let chip = strewn * smoothstep(0.17, 0.13, grit);
        dirt = mix(dirt, dirt * 0.62, strewn * smoothstep(0.23, 0.16, grit));
        dirt = mix(dirt, mix(vec3(0.34, 0.3, 0.27), vec3(0.56, 0.5, 0.43), n4), chip);
        c = mix(c, dirt, way);
        c *= 1.0 - 0.22 * smoothstep(0.36, 0.47, ragged) * smoothstep(0.6, 0.5, ragged);
        if (route.x > -0.4) {
            // À chaque époque son sol ; le nouveau gagne par plaques, et son bord est de plus en plus net.
            let neat = clamp(route.y - 1.0, 0.0, 1.0) * 0.7 + clamp(route.y - 2.0, 0.0, 1.0) * 0.3;
            let px = max(length(ax), length(ay)) * 0.5;
            let brink = kerb_at(P.xz) + ((n3 - 0.5) * 0.12 + (n4 - 0.5) * 0.06) * (1.0 - neat);
            // Elle s'arrête au bord de l'eau : on passe à gué.
            on = smoothstep(-mix(0.05, px, neat), mix(0.05, px, neat), brink) * smoothstep(0.02, 0.12, coast);
            // Un peu de terre battue de part et d'autre, tant qu'il n'y a pas de bordure.
            let worn = smoothstep(-0.2, -0.02, brink + (n1 - 0.5) * 0.16) * (1.0 - 0.8 * neat) * (1.0 - sandy);
            c = mix(c, dirt * 0.92, worn * 0.75 * (1.0 - way));
            c *= 1.0 - 0.4 * neat * smoothstep(-0.1, 0.0, brink) * (1.0 - on);
            if (on > 0.0) {
                foot = mat2x2(ax, ay);
                let n = vec4(n1, n3, n4, n2);
                let lane = lay_at(P.xz);
                let era = route.y + (n1 - 0.5) * 0.4 + (n3 - 0.5) * 0.4;
                let next = smoothstep(0.42, 0.58, fract(era));
                let age = min(i32(floor(era)) + i32(step(1.0, next)), 5);
                var lay = paved(age, P.xz, lane, brink, px, dirt, grass, soil, shore, n);
                if (next > 0.0 && next < 1.0 && age < 5) {
                    let new_lay = paved(age + 1, P.xz, lane, brink, px, dirt, grass, soil, shore, n);
                    lay = Paved(mix(lay.tone, new_lay.tone, next), mix(lay.tilt, new_lay.tilt, next), mix(lay.shine, new_lay.shine, next), mix(lay.glow, new_lay.glow, next));
                }
                c = mix(c, lay.tone, on);
                let tilt = select(lay.tilt, vec2(0.0), age < 1);
                N = normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.5 * on) - vec3(tilt.x, 0.0, tilt.y) * on);
                glow = lay.glow * on;
                shine = lay.shine * on;
                pool *= 1.0 - on;
                mud *= 1.0 - on;
            }
        }
    }

    // Une coulée de lave s'annonce, passe, puis se fait oublier.
    let melt = lava_at(P.xz);
    var rift = vec3(0.0);
    if (melt.near) {
        let fresher = renewed(melt) * (1.0 - 0.3 * ash);
        if (fresher > 0.0) { c = mix(c, blooming(P.xz), smoothstep(0.1, 0.75, fresher + (n3 - 0.5) * 0.4)); }
        // L'herbe roussit, puis il n'en reste que du charbon.
        let burnt = singed(melt) * (1.0 - smoothstep(0.0, 0.2, under_sea(P)));
        let brown = smoothstep(0.05, 0.4, burnt + (n3 - 0.5) * 0.24);
        c = mix(c, mix(vec3(0.2, 0.125, 0.055), vec3(0.11, 0.07, 0.04), n1) * (0.7 + 0.6 * n3), brown * 0.8 * (1.0 - 0.6 * ash));
        c = mix(c, vec3(0.022, 0.018, 0.018) * (0.6 + 0.9 * n3), smoothstep(0.42, 0.78, burnt + (n3 - 0.5) * 0.4 + (n4 - 0.5) * 0.2) * 0.92);
        if (melt.split > 0.0) {
            // Une grande fente serpente au milieu de son trajet, et le sol se brise en plaques de part et d'autre.
            let bend = noise(P.xz * 0.12).rg - 0.5;
            let slab = textureSample(cobble_map, tiled, P.xz * 0.15 + bend * 0.3);
            let chip = textureSample(cobble_map, tiled, P.xz * 0.37 + bend * 0.4 + 0.6);
            let open = melt.split;
            let inside = smoothstep(-0.1, 0.55, melt.edge + (n3 - 0.5) * 0.7 + 0.35 * (open - 1.0));
            let main = abs(melt.across + (noise(P.xz * 0.17 + 0.4).r - 0.5) * 1.5 + (n3 - 0.5) * 0.12);
            let wide = open * open * (0.45 + 0.55 * noise(P.xz * 0.1 + 0.8).g * 1.4);
            // Loin de son lit, là où une autre coulée est plus proche, le milieu ne veut plus rien dire.
            let gap = min(min(main * 0.62 + smoothstep(0.15, -0.25, melt.edge), slab.r + 0.3 * (1.0 - inside)), chip.r * 1.6 + 0.05 + 0.4 * (1.0 - inside * open));
            c *= mix(1.0, 0.3, smoothstep(0.06 + 0.13 * wide, 0.02 * wide, gap));
            N = normalize(N + vec3(sin(slab.g * 40.0), 0.0, cos(slab.g * 40.0)) * 0.2 * inside * open);
            let hot = smoothstep(0.1 * wide + 0.004, 0.02 * wide, gap) * smoothstep(0.0, 0.25, open);
            let beat = 0.86 + 0.28 * noise0(vec2(globals.time * 0.11, melt.along * 0.09)).r;
            rift = mix(vec3(0.95, 0.07, 0.005), mix(vec3(1.95, 0.42, 0.012), vec3(2.2, 1.15, 0.1), smoothstep(0.75, 1.0, hot * open)), smoothstep(0.25, 0.7, hot)) * hot * beat;
            rift += vec3(0.42, 0.06, 0.006) * smoothstep(0.3, 0.0, gap) * open * open * beat;
        }
        // Tout ce qui la borde prend sa couleur.
        rift += (c * 4.0 + 0.02) * vec3(2.0, 0.46, 0.05) * pow(smoothstep(-0.8, 0.0, melt.cover), 2.0) * melt.fire * smoothstep(0.0, 0.8, melt.behind + 0.6);
    }

    // La neige tient sur les sommets, bleue dans les creux.
    var snow = smoothstep(2.75, 3.15, P.y + (n1 - 0.5) * 0.9) * (1.0 - ash);
    // L'hiver, partout, mais fondue au bord de l'eau et tassée là où
    // l'on passe ; plus la rue est moderne, mieux on la déneige.
    let thin = (1.0 - max(0.6 * way, (0.74 + 0.26 * smoothstep(2.0, 4.6, route.y)) * on)) * (1.0 - 0.3 * shape.a) * smoothstep(0.12, 0.55, coast + (n1 - 0.5) * 0.4) * (1.0 - 0.75 * pool);
    let white = snow_at(P.xz);
    var winter = white * thin;
    // Dans un lit à sec elle ne tient que par plaques : on le voit toujours.
    winter *= 1.0 - bare * (0.35 + 0.6 * smoothstep(0.3, 0.62, n1 * 0.55 + n3 * 0.45 - 0.18 * shape.r));
    // La marée emporte la neige des plages : on voit toujours où ne pas bâtir.
    if (sky.tide.y > 0.0) { winter *= smoothstep(-0.02, 0.1, P.y - sky.tide.y + (n1 - 0.5) * 0.08); }
    // Les flaques gèlent.
    c = mix(c, vec3(0.3, 0.42, 0.52), max(pool, puddle) * white);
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
        let brink = (sky.tide.y - P.y) * (1.0 - bare) + (n1 - 0.5) * 0.08 + (n4 - 0.5) * 0.04;
        c *= mix(vec3(1.0), vec3(0.74, 0.72, 0.7), smoothstep(-0.01, 0.05, brink) * smoothstep(-0.1, 0.1, coast));
        let wrack = smoothstep(0.05, 0.015, abs(brink - 0.02)) * smoothstep(0.42, 0.6, noise(p * 0.83).g) * sandy;
        c = mix(c, vec3(0.1, 0.11, 0.05) * (0.7 + 0.8 * n2), wrack * 0.8);
    }
    let under = max((level_of(flow) - P.y) * 0.55, 0.0);
    if (under > 0.0) {
        let deep = clamp(under, 0.0, 1.0);
        c = mix(c, sand, 0.6 * (1.0 - bare)) * mix(vec3(0.82, 0.92, 0.86), vec3(0.3, 0.66, 0.66), smoothstep(0.02, 0.4, deep));
        let k = p * 0.42;
        let t = globals.time * 0.045;
        let caustic = min(noise(k + vec2(t, t * 0.7)).a, noise(k * 1.13 - vec2(t * 0.8, t)).a);
        c *= 1.0 + pow(1.0 - caustic, 6.0) * 1.1 * (1.0 - deep) * (1.0 - marsh) * (0.25 + 0.75 * land.shore);
    }
    let ao = mix(1.0, 0.82, smoothstep(0.2, 1.0, shape.a));
    N = normalize(mix(N, vec3(0.0, 1.0, 0.0), pool));
    var o = lit(c, N, P, ao, 0.0, in.clip.xy) + c * lamp_at(P, N, 0.0);
    let V = normalize(view.world_position.xyz - P);
    let H = normalize(V + sky.sun.xyz);
    o += (sky.sun_col.rgb * pow(clamp(dot(N, H), 0.0, 1.0), 24.0) * 0.3 + sky.top.rgb * pow(1.0 - clamp(V.y, 0.0, 1.0), 2.0) * 0.4) * shine * (1.0 - snow) + glow + rift;
    o += sky.sun_col.rgb * wet * 0.25 * pow(clamp(dot(N, H), 0.0, 1.0), 60.0) * 1.5 * (1.0 - 0.9 * marsh);
    if (puddle > 0.0 && white < 1.0) {
        // Ce qui reste d'eau rend un peu du ciel.
        let sheen = mix(sky.haze.rgb * 0.5, sky.zenith.rgb * vec3(0.3, 0.42, 0.44), clamp(V.y, 0.0, 1.0));
        o = mix(o, sheen, puddle * (1.0 - white) * (0.22 + 0.6 * pow(1.0 - clamp(V.y, 0.0, 1.0), 2.0)));
        o += sky.sun_col.rgb * puddle * (1.0 - white) * smoothstep(0.35, 0.75, pow(clamp(dot(N, H), 0.0, 1.0), 220.0));
    }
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
