// Une coulée de lave : une langue bombée, au cœur liquide sous des plaques qui dérivent, et des bords de roche noire en cordes.
// Son lit est mesuré d'avance (`lava/bed.rs`) ; où elle en est, `melt` le dit.

struct Slab {
    @builtin(instance_index) instance_index: u32,
    @location(0) position: vec3<f32>, // sur le sol tel qu'il est dessiné
    @location(1) normal: vec3<f32>,
    @location(2) uv: vec2<f32>,       // le long du courant, et à côté de son milieu
    @location(3) uv_b: vec2<f32>,     // la distance au bord du lit, et sa demi-largeur
    @location(4) own: vec4<f32>,      // l'épaisseur, la part du lac qui déborde, ce qui est sous l'eau, le haut du cratère
    @location(5) way: vec4<f32>,      // vers le milieu, et vers l'aval
}

struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
    @location(1) nrm: vec3<f32>,
    @location(2) place: vec4<f32>,
    @location(3) own: vec2<f32>,
    @location(4) way: vec2<f32>,
    @location(5) @interpolate(flat) rank: u32,
}

// Ce qu'il en reste, par plaques, quand la terre la reprend.
fn left_of(p: vec2<f32>, age: f32) -> f32 {
    let slow = noise0(p * 0.14 + 0.2).r * 0.6 + noise0(p * 0.4).g * 0.4;
    return 1.0 - smoothstep(50.0 + 56.0 * slow, 88.0 + 56.0 * slow, age);
}

// Sa hauteur au-dessus du sol, en épaisseurs.
fn swell(m: Melt) -> f32 {
    let u = clamp(m.cover / 0.46, 0.0, 1.0);
    let round = sqrt(u * (2.0 - u));
    // Le front est bombé ; derrière lui, le cœur se creuse entre deux levées.
    let bulge = 0.6 * smoothstep(0.1, 0.7, m.behind) * smoothstep(2.8, 0.9, m.behind);
    let sunk = 0.3 * smoothstep(0.26, 0.6, m.cover) * smoothstep(1.4, 3.4, m.behind);
    return round * (1.0 + bulge - sunk);
}

@vertex
fn vertex(v: Slab) -> Out {
    var out: Out;
    let rank = mesh_functions::get_tag(v.instance_index);
    let k = i32(rank);
    let p = v.position.xz;
    // Trois points voisins : leur pente donne la vraie forme de ses lobes.
    let e = 0.09;
    var high = vec3(0.0);
    var cover = vec3(0.0);
    for (var j = 0; j < 3; j++) {
        let d = vec2(select(0.0, e, j == 1), select(0.0, e, j == 2));
        let m = melt(k, p + d, v.uv.x + dot(v.way.zw, d) / 1.732, v.uv.y, v.uv_b.x + dot(v.way.xy, d), v.uv_b.y);
        let here = swell(m) * v.own.x * left_of(p + d, m.age);
        cover[j] = m.cover;
        // Hors de ce qu'elle a pris, la nappe passe sous le sol.
        high[j] = here - 0.09 * (1.0 - smoothstep(0.0, 0.07, here));
    }
    let slope = v.normal.xz / max(v.normal.y, 0.2) - (high.yz - high.x) / e;
    // Ce qui touche presque son bord y vient tout à fait : sans cela, il serait en dents de scie.
    let steep = (cover.yz - cover.x) / e;
    let off = -steep * cover.x / max(dot(steep, steep), 0.2);
    let slide = off * step(length(off), 0.062);
    let sill = v.position.y - dot(v.normal.xz, slide) / max(v.normal.y, 0.2) - 0.015;
    out.pos = vec3(p.x + slide.x, select(v.position.y + high.x, sill, any(slide != vec2(0.0))), p.y + slide.y);
    out.nrm = normalize(vec3(slope.x, 1.0, slope.y));
    // Le lac monte dans le cratère, jusqu'à passer par-dessus bord.
    let rise = sky.melts[k * 3 + 2].z * smoothstep(0.1, 0.9, veil_at(p).x);
    let brim = v.own.w - 0.6 + 0.74 * rise;
    let lake = mix(v.position.y - 0.1, brim, smoothstep(0.0, 0.45, v.own.y));
    out.own = vec2(0.0, v.own.z);
    if (v.own.y > 0.0 && rise > 0.0 && lake > out.pos.y) {
        out.nrm = normalize(mix(out.nrm, vec3(0.0, 1.0, 0.0), smoothstep(0.0, 0.1, lake - out.pos.y)));
        out.own.x = smoothstep(0.0, 0.14, lake - out.pos.y);
        out.pos.y = lake;
    }
    out.place = vec4(v.uv.x + dot(v.way.zw, slide) / 1.732, v.uv.y, v.uv_b.x + dot(v.way.xy, slide), v.uv_b.y);
    out.way = v.way.zw;
    out.rank = rank;
    out.clip = position_world_to_clip(out.pos);
    return out;
}

// Quatre couleurs franches, comme pour le feu.
fn blaze(h: f32) -> vec3<f32> {
    var c = vec3(0.16, 0.008, 0.002);
    c = mix(c, vec3(0.85, 0.055, 0.003), smoothstep(0.16, 0.28, h));
    c = mix(c, vec3(1.4, 0.3, 0.004), smoothstep(0.38, 0.52, h));
    return mix(c, vec3(1.75, 0.98, 0.05), smoothstep(0.68, 0.84, h));
}

struct Skin {
    glow: vec3<f32>,
    rock: f32,        // la part de roche
    tone: f32,
    tilt: vec2<f32>,
}

// Ce qui coule : des filets de feu étirés par le courant, et des plaques qui dérivent dessus. `q` : en travers, puis le long du
// courant ; `crust` : la part de ce qui a déjà durci ; `heat` : ce qui le rend plus clair.
fn liquid(q: vec2<f32>, crust: f32, heat: f32) -> Skin {
    var out: Skin;
    let warp = noise(q * vec2(0.12, 0.07)).rg - 0.5;
    let thread = noise(q * vec2(0.3, 0.085) + warp * 0.3).r;
    let swirl = noise(q * vec2(0.16, 0.12) + warp * 0.55 + 0.3).g;
    let h = 0.52 + (thread - 0.5) * 1.5 + (swirl - 0.5) * 1.1 + heat;
    let raft = textureSample(cobble_map, tiled, q * vec2(0.27, 0.19) + warp * 0.32);
    let bit = textureSample(cobble_map, tiled, q * vec2(0.66, 0.5) + warp * 0.5 + 0.4);
    let gap = mix(0.17, 0.015, crust);
    let big = smoothstep(gap, gap + 0.05, raft.r + (bit.r - 0.2) * 0.1) * step(raft.g, crust * 1.15 - 0.1);
    let small = smoothstep(0.1, 0.17, bit.r) * step(bit.g, crust * 0.75 - 0.05);
    out.rock = max(big, small);
    // Le feu couve sous le bord des plaques.
    let brink = max(smoothstep(gap - 0.09, gap + 0.04, raft.r) * step(raft.g, crust * 1.15 - 0.1), smoothstep(0.03, 0.15, bit.r) * step(bit.g, crust * 0.75 - 0.05));
    out.glow = blaze(h - 0.42 * brink);
    out.tone = mix(raft.g, bit.g, small * (1.0 - big));
    let turn = out.tone * 37.0;
    out.tilt = vec2(sin(turn), cos(turn)) * 0.16;
    return out;
}

struct Crust { tone: vec3<f32>, tilt: vec2<f32>, crack: f32, deep: f32 }

// La roche noire : des dalles fendues, et des cordes que le courant a plissées avant qu'elles ne figent.
fn frozen(p: vec2<f32>, place: vec4<f32>, way: vec2<f32>) -> Crust {
    var out: Crust;
    let warp = noise(p * 0.11).rg - 0.5;
    let slab = textureSample(cobble_map, tiled, p * 0.16 + warp * 0.34);
    let chip = textureSample(cobble_map, tiled, p * 0.43 + warp * 0.5 + 0.21);
    let wide = place.y / max(place.w, 0.3);
    // Les cordes font des arcs, le ventre vers l'aval.
    let ply = place.x * 1.732 * 13.0 + wide * wide * 7.0 + (noise(p * 0.17 + 0.6).r - 0.5) * 26.0 + slab.g * 9.0;
    let ropy = smoothstep(0.32, 0.5, fract(slab.g * 5.3)) * smoothstep(0.03, 0.12, slab.r);
    let cord = sin(ply);
    out.crack = slab.r;
    out.deep = chip.r;
    let shade = slab.g * 0.55 + chip.g * 0.25 + 0.2 * noise(p * 0.6).b;
    out.tone = mix(vec3(0.02, 0.018, 0.021), vec3(0.066, 0.06, 0.067), shade);
    out.tone = mix(out.tone, vec3(0.1, 0.05, 0.04), smoothstep(0.62, 0.8, noise(p * 0.13 + 0.7).g) * 0.6);
    out.tone *= mix(1.0, 0.72 + 0.5 * smoothstep(-0.7, 0.9, cord), ropy);
    out.tone *= mix(0.4, 1.0, smoothstep(0.0, 0.05, slab.r)) * mix(0.75, 1.0, smoothstep(0.0, 0.07, chip.r));
    let turn = slab.g * 31.0;
    out.tilt = vec2(sin(turn), cos(turn)) * 0.2 + way * cos(ply) * 0.5 * ropy + (vec2(sin(chip.g * 23.0), cos(chip.g * 23.0)) * 0.16) * (1.0 - ropy);
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let P = in.pos;
    let p = P.xz;
    let k = i32(in.rank);
    let m = melt(k, p, in.place.x, in.place.y, in.place.z, in.place.w);
    let c = sky.melts[k * 3 + 2];
    let t = clamp(globals.time - sky.melts[k * 3 + 1].z, 0.0, 0.2);
    let run = c.x + c.y * t;
    let n = noise(p * 0.19 + 0.13).r;
    let rough = noise(p * 0.47).g;
    let lake = in.own.x * smoothstep(34.0, 20.0, m.age);

    // Les bords durcissent les premiers, puis tout ce que le feu a quitté.
    let wide = clamp(m.cover / max(m.half, 0.4), 0.0, 1.0);
    let levee = smoothstep(0.34, 0.2, m.cover + (n - 0.5) * 0.34 + (rough - 0.5) * 0.16) * smoothstep(0.5, 2.0, m.behind + (n - 0.5));
    let chill = smoothstep(0.62, 0.38, m.fire + (n - 0.5) * 0.5 + (rough - 0.5) * 0.3);
    let under = smoothstep(0.1, -0.03, P.y - sky.tide.x + (rough - 0.5) * 0.14);
    let still = max(max(levee, chill) * (1.0 - lake), under);

    let crust = frozen(p, in.place, in.way);
    var tone = crust.tone;
    var tilt = crust.tilt;
    var glow = vec3(0.0);
    // Ses fentes rougeoient, de moins en moins.
    let ember = m.ember * (1.0 - under);
    let seam = smoothstep(0.012 + 0.045 * ember, 0.0, crust.crack) + 0.55 * smoothstep(0.02 + 0.03 * ember, 0.0, crust.deep) * smoothstep(0.4, 0.75, n + 0.5 * (ember - 0.6));
    glow = blaze(0.2 + 0.6 * ember * min(seam, 1.0) + (n - 0.5) * 0.3) * min(seam, 1.0) * smoothstep(0.03, 0.55, ember);
    glow += vec3(0.05, 0.004, 0.001) * ember * ember * (0.4 + n);
    if (still < 1.0) {
        // Plus elle est loin de son front et de sa source, plus elle porte de plaques.
        let cold = clamp(1.0 - m.fire, 0.0, 1.0);
        let load = clamp(0.3 + 0.18 * smoothstep(1.0, 5.0, m.behind) + 0.55 * cold + 0.35 * smoothstep(0.55, 0.1, wide) - 0.25 * smoothstep(0.9, 0.2, m.behind), 0.0, 1.0);
        let heat = 0.2 * wide - 0.12 + 0.2 * smoothstep(1.3, 0.2, m.behind) - 0.5 * cold;
        var skin = liquid(vec2(m.across, m.along * 1.732 - run), load, heat);
        if (lake > 0.0) {
            let slow = globals.time * 0.07;
            let own = liquid(p + vec2(sin(slow * 0.7), slow) * 0.9, 0.42, 0.12);
            skin = Skin(mix(skin.glow, own.glow, lake), mix(skin.rock, own.rock, lake), mix(skin.tone, own.tone, lake), mix(skin.tilt, own.tilt, lake));
        }
        let warm = 1.0 - still;
        let raft = mix(vec3(0.03, 0.024, 0.026), vec3(0.085, 0.066, 0.064), skin.tone);
        tone = mix(tone, raft, warm);
        tilt = mix(tilt, skin.tilt, warm);
        glow = mix(glow, mix(skin.glow, vec3(0.05, 0.005, 0.001), skin.rock), warm);
    }

    // La terre la reprend : de la mousse dans les fentes, puis de l'herbe et des fleurs partout.
    let own = 0.35 * smoothstep(0.0, 0.2, crust.crack) + 0.4 * n + 0.25 * rough;
    let grown = smoothstep(own * 60.0 + 34.0, own * 60.0 + 58.0, m.age);
    if (grown > 0.0) {
        tone = mix(tone, blooming(p), grown);
        tilt *= 1.0 - grown;
    }
    let N = normalize(normalize(in.nrm) + vec3(tilt.x, 0.0, tilt.y));
    let white = snow_at(p) * smoothstep(0.4, 0.75, N.y + (rough - 0.5) * 0.3) * smoothstep(60.0, 90.0, m.age);
    tone = mix(tone, mix(vec3(0.5, 0.61, 0.8), vec3(0.68, 0.72, 0.78), n), white);
    let fell = ash_at(p) * chill;
    tone = mix(tone, vec3(0.1, 0.094, 0.098), fell * 0.4);
    tone *= mix(1.0, 0.6, in.own.y);
    let ao = mix(0.6, 1.0, smoothstep(0.0, 0.16, m.cover + lake));
    var o = lit(tone, N, P, ao, 0.0, in.clip.xy) + tone * lamp_at(P, N, 0.0) * 0.25;
    // Le verre volcanique accroche un peu le soleil.
    let V = normalize(view.world_position.xyz - P);
    let H = normalize(V + sky.sun.xyz);
    o += sky.sun_col.rgb * 0.05 * pow(clamp(dot(N, H), 0.0, 1.0), 18.0) * (1.0 - grown) * (1.0 - white) * max(still, 0.3);
    o += glow * (1.0 - grown) * (0.94 + 0.12 * noise(vec2(globals.time * 0.09, m.along * 0.11)).r);
    return vec4(hazed(o, P), 1.0);
}
