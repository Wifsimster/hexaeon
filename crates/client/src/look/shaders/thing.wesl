struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
    @location(1) nrm: vec3<f32>,
    @location(2) col: vec4<f32>,
    @location(3) own: vec3<f32>,
    @location(4) sway_glow: vec2<f32>,
    @location(5) snow: f32,
    @location(6) heat: f32,
    @location(7) rise: f32,         // la hauteur au-dessus de son pied
    @location(8) lamp: vec4<f32>,   // une vitre allumée : sa couleur, et à quel point
    @location(9) ember: f32,        // à quel point ce qui luit de lui-même est éveillé
}

// La seconde teinte d'un géant. La première ne dit alors plus une couleur, mais son terrain, à quel point il dort, et combien
// ses yeux et sa lave luisent. Voir `library::giant`.
const GIANT: u32 = 0xfffbu;

// La cendre d'un volcan, sans son détail : voir `ground.wesl`.
fn cinders(p: vec2<f32>) -> vec3<f32> {
    let dust = mix(vec3(0.036, 0.031, 0.033), vec3(0.098, 0.079, 0.07), smoothstep(0.3, 0.72, noise0(p * 0.11).r));
    let rust = noise0(vec2(p.x * 0.3 + p.y * 0.17, p.y * 0.09 - p.x * 0.15)).g;
    return mix(dust, vec3(0.142, 0.058, 0.036), smoothstep(0.54, 0.78, rust) * 0.6);
}

// La terre et l'herbe d'un géant : endormi, celles du sol où il est ; debout, celles de son terrain, qu'il emporte avec lui.
fn mantle(P: vec2<f32>, own: vec2<f32>, land: u32, rest: f32) -> vec3<f32> {
    var c = vec3(0.0);
    if (rest < 1.0) {
        let soil = vec4(f32(land == 2u), f32(land == 4u), f32(land == 3u), f32(land == 1u));
        c = select(turf(own + f32(land) * 37.0, soil, 0.0), sky.sand.rgb * (0.86 + 0.2 * noise0(own * 0.3).r), land == 5u);
        c = select(c, cinders(own), land == 4u);
    }
    if (rest > 0.0) {
        let here = lands(shore_at(P), soil_at(P), 0.0);
        let care = care_at(P, 0.0);
        var g = turf(P, here.soil, here.shore);
        g = mix(g, meadow(P) * vec3(0.78, 1.08, 0.66), care.x * 0.55);
        g = mix(g, vec3(0.105, 0.088, 0.05), care.y * 0.85);
        g = mix(g, cinders(P), min(here.soil.y, 1.0));
        g = mix(g, sky.sand.rgb * (0.86 + 0.2 * noise0(P * 0.3).r), smoothstep(0.42, 0.58, textureSampleLevel(shape_map, clamped, map_at(P), 0.0).g));
        c = mix(c, g, rest);
    }
    // Les brins qui poussent alentour éclaircissent le sol.
    return c * 1.1;
}

// Ce qui tenait debout penche vers `to`, d'un angle `a`.
fn bowed(v: vec3<f32>, to: vec3<f32>, a: f32) -> vec3<f32> {
    let along = dot(v, to);
    return v + to * (along * (cos(a) - 1.0) + v.y * sin(a)) + vec3(0.0, v.y * (cos(a) - 1.0) - along * sin(a), 0.0);
}

@vertex
fn vertex(v: Vertex) -> Out {
    var out: Out;
    let m = mesh_functions::get_world_from_local(v.instance_index);
    let tag = mesh_functions::get_tag(v.instance_index);
    // Fleurs et fougères (seconde teinte noire) ne poussent pas sous les pas.
    var alive = 1.0;
    let coat = tag >> 16u;
    // Une maison habitée, et ce qu'il y a de chaleur dans son four. Voir `lamps.rs`.
    let home = (coat & 0xfff0u) == 0xffd0u;
    let heat = select(1.0, f32(coat & 15u) / 15.0, home);
    let cover = snow_at(m[3].xz);
    let melt = lava_at(m[3].xz);
    if (coat == 0u) {
        alive = 1.0 - smoothstep(0.2, 0.45, trod_at(m[3].xz));
        // Et la neige les recouvre.
        alive *= 1.0 - 0.95 * cover;
        // Rien ne fleurit sur une terre salie.
        alive *= 1.0 - smoothstep(0.3, 0.8, care_at(m[3].xz, 0.0).y);
        // Ni sous la lave, tant que tout n'a pas refroidi.
        alive *= 1.0 - smoothstep(0.15, 0.5, singed(melt));
    }
    var P = (m * vec4(v.position * alive, 1.0)).xyz;
    let size = length(m[0].xyz);
    // Un géant marche : ce qui est peint sur lui ne dépend pas de l'endroit.
    let giant = coat == GIANT;
    let rest = select(0.0, f32((tag >> 3u) & 31u) / 31.0, giant);
    let seed = select(fract(m[3].x * 0.137 + m[3].z * 0.291), 0.37, giant);
    let sway = v.uv.x;
    if (sway > 0.0) {
        let t = globals.time;
        let gust = noise0(P.xz * TILE * 0.09 - blown() * 0.05).r;
        let k = sky.wind.z * (0.35 + sky.wind.w * smoothstep(0.35, 0.75, gust));
        let beat = sin(t * 1.7 + seed * 40.0 + P.y * 0.2) * 0.5 + 0.5;
        let push = sky.wind.xy * sway * k * (0.55 + beat * 0.6);
        let f = v.position * 23.0 + seed * 17.0;
        let flutter = vec3(sin(t * 3.1 + f.x), sin(t * 2.7 + f.y) * 0.6, cos(t * 3.3 + f.z)) * sway * (0.018 + 0.03 * k);
        P += (vec3(push.x, 0.0, push.y) * 0.8 + flutter) * size;
    }
    out.nrm = normalize(mesh_functions::mesh_normal_local_to_world(v.normal, v.instance_index));
    // Dans un bosquet, chaque point sait où est le pied de son arbre. Voir `land::foothold`.
    let tree = v.uv_b.x > 1.5;
    if (tree && sky.giant.w > 0.0) {
        // Un géant passe : les arbres se couchent devant lui, chacun autour de son pied, et se relèvent derrière.
        let mark = u32(v.uv_b.x) - 2u;
        let foot = (m * vec4(f32(mark & 255u) / 100.0 - 1.0, 0.0, f32(mark >> 8u) / 100.0 - 1.0, 1.0)).xyz;
        let way = foot.xz - sky.giant.xy;
        let far = length(way);
        let bow = sky.giant.w * 1.4 * smoothstep(sky.giant.z, 0.45 * sky.giant.z, far);
        let to = vec3(way.x, 0.0, way.y) / max(far, 0.01);
        P = foot + bowed(P - foot, to, bow);
        out.nrm = bowed(out.nrm, to, bow);
    }
    if (melt.near && m[3].y > 2.4 && soil_at(m[3].xz).y > 1.2) {
        // Là où la lave déborde du cratère, sa couronne s'affaisse ; elle se refait en silence, bien après.
        let gap = lava_at(P.xz);
        P.y -= 0.85 * smoothstep(-0.1, 0.4, gap.cover) * (1.0 - smoothstep(110.0, 175.0, gap.age));
    }
    // Ce que la lave a pris brûle sur pied : le feuillage se consume vers le tronc, par touffes, et rougeoie en se défaisant ;
    // puis l'arbre s'abîme dedans. D'autres y repoussent, bien après.
    var burns = 0.0;
    var spark = 0.0;
    if (melt.near && tree) {
        let mark = u32(v.uv_b.x) - 2u;
        let foot = (m * vec4(f32(mark & 255u) / 100.0 - 1.0, 0.0, f32(mark >> 8u) / 100.0 - 1.0, 1.0)).xyz;
        let own = lava_at(foot.xz);
        let caught = smoothstep(-0.08, 0.12, own.edge) * (1.0 - smoothstep(100.0, 112.0, own.age));
        if (sway > 0.0 && caught > 0.0 && own.age < 60.0) {
            let tuft = noise0(P.xz * 0.21 + P.y * 0.13);
            burns = caught * smoothstep(-0.7 + tuft.r, 0.5 + tuft.r, own.behind);
            let left = mix(P.xz, foot.xz, burns * 0.72);
            P = vec3(left.x, P.y - 0.12 * burns, left.y);
            spark = 4.0 * burns * (1.0 - burns) * smoothstep(0.4, 0.62, noise0(P.xz * 0.6 + vec2(P.y * 0.5, globals.time * 0.13)).g) + 0.25 * burns * tuft.b;
            spark *= own.fire;
        }
        P = mix(P, foot, caught * smoothstep(1.5 + seed, 2.4 + seed, own.behind));
    }
    out.pos = P;
    out.own = v.position * size * TILE + seed * 7.3;
    var tint = vec3(1.0);
    let which = select(v.uv_b.x, 0.0, tree);
    let raw = select(tag & 0xffffu, tag >> 16u, which > 0.75);
    if (which > 0.25 && !giant) {
        tint = vec3(f32(raw >> 11u) / 31.0, f32((raw >> 5u) & 63u) / 63.0, f32(raw & 31u) / 31.0);
    }
    // Un champ endormi est couvert de neige et de paille ; celui qui donne encore s'en dégage. Voir `snow::coat`.
    let asleep = coat == 0xfffeu;
    var hue = v.color.rgb;
    // Une fougère porte sa couleur dans sa teinte ; un étendard, celle de son peuple, que rien ne change.
    let wild = coat == 0u;
    if (wild) { hue *= tint; tint = vec3(1.0); }
    if ((which < 0.25 || wild) && sway > 0.0) {
        // L'automne dore les feuillages, sauf ceux des pins.
        let leafy = smoothstep(0.04, 0.12, hue.g - max(hue.r, hue.b)) * smoothstep(0.62, 0.5, hue.b / max(hue.g, 0.01));
        let gold = mix(vec3(0.98, 0.72, 0.24), vec3(0.87, 0.45, 0.2), smoothstep(0.42, 0.6, noise0(P.xz * 0.21).r));
        let faded = mix(gold, vec3(0.7, 0.52, 0.36), 0.75 * sky.frost.x);
        hue = mix(hue, faded * (0.35 + hue.g * 0.95), leafy * sky.frost.y * 0.8);
        if (asleep) { hue = mix(hue, vec3(0.74, 0.62, 0.42) * (0.4 + hue.g * 0.7), 0.85); }
        // Près des fumées, les feuillages se ternissent.
        let soot = care_at(m[3].xz, seed - 0.5).y;
        hue = mix(hue, vec3(0.44, 0.39, 0.3) * (0.35 + hue.g * 0.85), soot * 0.72);
        if (melt.near) {
            // Au bord d'une coulée, ils roussissent.
            let dried = smoothstep(-2.6, -0.9, melt.cover) * (1.0 - smoothstep(60.0, 140.0, melt.age)) * (1.0 - step(100.0, melt.age) * smoothstep(-0.6, 0.0, melt.edge));
            hue = mix(hue, mix(vec3(0.78, 0.5, 0.2), vec3(0.52, 0.31, 0.17), smoothstep(0.5, 1.0, dried)) * (0.45 + hue.g * 0.8), dried * 0.85);
            hue = mix(hue, vec3(0.15, 0.11, 0.1), burns);
        }
    }
    out.rise = P.y - m[3].y;
    out.lamp = vec4(0.0);
    // La nuit, le verre s'éclaire : celui d'une maison habitée à son heure, celui d'une lampe quand on l'allume. Le laiton et
    // le chrome brillent aussi, mais ne sont pas bleutés ; une flaque l'est, mais elle est à plat par terre. Voir `lamps.rs`.
    if (sky.lamps.y > 0.0 && (home || coat == 0xf7ffu) && i32(v.uv.y * 3.0 + 0.5) == 1) {
        let glass = step(0.1, min(v.color.g, v.color.b) - v.color.r);
        if (coat == 0xf7ffu) {
            let own = vec3(f32((tag >> 11u) & 31u) / 31.0, f32((tag >> 5u) & 63u) / 63.0, f32(tag & 31u) / 31.0);
            out.lamp = vec4(lin(own) * 2.3, glass);
        } else {
            let side = fract(dot(round(v.normal * 2.0), vec3(0.37, 0.61, 0.23)));
            let turn = fract(seed * 7.0) * 0.6 + side * 0.25;
            let warm = mix(vec3(2.0, 0.72, 0.13), vec3(2.2, 1.05, 0.26), fract(seed * 13.0 + side));
            out.lamp = vec4(warm, glass * step(v.normal.y * step(v.position.y, 0.2), 0.8) * smoothstep(turn, turn + 0.1, sky.lamps.y));
        }
    }
    out.col = vec4(lin(hue) * lin(tint), v.color.a);
    out.ember = select(heat, f32((tag >> 8u) & 31u) / 31.0, giant);
    if (giant && which > 0.25) {
        out.col = vec4(out.col.rgb * mantle(P.xz, v.position.xz * size, tag & 7u, rest), v.color.a);
    } else if (rest > 0.0 && sway <= 0.0 && v.uv.y < 0.1) {
        // Il dort depuis si longtemps que la terre l'a recouvert, partout où elle tient.
        let dust = smoothstep(0.0, 0.7, out.nrm.y + 0.7 * (noise0(v.position.xz * 1.9 + v.position.y).r - 0.5));
        out.col = vec4(mix(out.col.rgb, mantle(P.xz, vec2(0.0), 0u, 1.0) * 0.92, dust * rest * 0.88), v.color.a);
    }
    out.sway_glow = v.uv;
    // La neige tient en altitude, jamais sur un volcan, et partout l'hiver.
    let winter = cover * select(select(1.0, 0.12, coat == 0xfffdu), 1.35, asleep);
    var high = smoothstep(2.4, 3.0, m[3].y);
    out.heat = spark;
    if (giant) {
        // Lui n'a de la neige que celle du sol où il dort.
        let floor = textureSampleLevel(shape_map, clamped, map_at(P.xz), 0.0).b;
        high = smoothstep(2.6, 3.1, floor) * rest * (1.0 - min(soil_at(P.xz).y, 1.0));
    } else if (m[3].y > 2.4) {
        let ash = soil_at(m[3].xz).y;
        high *= 1.0 - min(ash, 1.0);
        // Ce qui entoure la lave rougeoie du côté du feu.
        let fire = m[3].xyz - P;
        out.heat = clamp(ash - 1.0, 0.0, 1.0) * clamp(dot(out.nrm, normalize(fire)) + 0.1, 0.0, 1.0) * smoothstep(1.0, -0.3, (P.y - m[3].y) / size * 1.6);
    }
    // Elle tient aussi sur un géant qui dort, jamais sur ce qui luit en lui.
    let holds = max(v.uv_b.y, rest * 0.95 * step(v.uv.y, 0.1));
    out.snow = clamp(holds * max(high, winter), 0.0, 1.0);
    out.clip = position_world_to_clip(P);
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let N = normalize(in.nrm);
    var albedo = in.col.rgb;
    // Des coups de pinceau : rien ici n'est d'une seule couleur.
    var w = abs(N) + 0.001;
    w /= w.x + w.y + w.z;
    let n = noise(in.own.zy * 0.55).r * w.x + noise(in.own.xz * 0.55).r * w.y + noise(in.own.xy * 0.55).r * w.z;
    let fine = noise((in.own.xy + in.own.z) * 2.1).b;
    let leaf = clamp(in.sway_glow.x * 8.0, 0.0, 1.0);
    albedo *= mix(0.78 + 0.36 * n + 0.08 * fine, 1.0, leaf * 0.7);
    if (in.snow > 0.0) {
        // Sur un feuillage, elle ne se pose que sur le dessus.
        let flat = N.y + (n - 0.5) * 0.35 - 0.3 * leaf;
        albedo = mix(albedo, vec3(0.8, 0.86, 0.95), smoothstep(0.28, 0.62, flat) * in.snow * (1.0 - 0.12 * leaf));
    }
    var c = lit(albedo, N, in.pos, in.col.a, leaf, in.clip.xy) + albedo * lamp_at(in.pos, N, in.rise) * mix(in.col.a, 1.0, 0.3);
    c += vec3(1.5, 0.36, 0.05) * in.heat;
    let glow = i32(in.sway_glow.y * 3.0 + 0.5);
    if (glow == 1) {
        let V = normalize(view.world_position.xyz - in.pos);
        c += sky.top.rgb * 0.5 * (0.2 + pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0));
        // Derrière la vitre, la lampe est quelque part : tout n'y est pas aussi clair.
        c = mix(c, in.lamp.rgb * mix(0.42, 1.35, smoothstep(0.34, 0.66, n)), in.lamp.a);
    } else if (glow == 2) {
        c = mix(c * 0.4, in.col.rgb * (1.9 + 0.6 * sky.lamps.y), in.ember);
    } else if (glow == 3) {
        // Une pierre qui luit de l'intérieur, plus claire sur ses arêtes.
        let V = normalize(view.world_position.xyz - in.pos);
        c += in.col.rgb * (0.4 + 0.9 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0)) * in.ember;
    }
    if (sky.wash.a > 0.0) {
        // Une ébauche : le voile est plus dense sur les bords.
        let V = normalize(view.world_position.xyz - in.pos);
        let rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0);
        c = mix(c, sky.wash.rgb * (0.35 + dot(c, vec3(0.4))), sky.wash.a * mix(0.55, 1.0, rim)) + sky.wash.rgb * rim * 0.25;
    }
    return vec4(hazed(c, in.pos), 1.0);
}
