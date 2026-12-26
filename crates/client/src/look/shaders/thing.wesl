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
}

@vertex
fn vertex(v: Vertex) -> Out {
    var out: Out;
    let m = mesh_functions::get_world_from_local(v.instance_index);
    let tag = mesh_functions::get_tag(v.instance_index);
    // Fleurs et fougères (seconde teinte noire) ne poussent pas sous les pas.
    var alive = 1.0;
    let coat = tag >> 16u;
    let cover = snow_at(m[3].xz);
    if (coat == 0u) {
        alive = 1.0 - smoothstep(0.2, 0.45, trod_at(m[3].xz));
        // Et la neige les recouvre.
        alive *= 1.0 - 0.95 * cover;
        // Rien ne fleurit sur une terre salie.
        alive *= 1.0 - smoothstep(0.3, 0.8, care_at(m[3].xz, 0.0).y);
    }
    var P = (m * vec4(v.position * alive, 1.0)).xyz;
    let size = length(m[0].xyz);
    let seed = fract(m[3].x * 0.137 + m[3].z * 0.291);
    let sway = v.uv.x;
    if (sway > 0.0) {
        let t = globals.time;
        let gust = noise0(P.xz * TILE * 0.09 - sky.wind.xy * t * 0.05).r;
        let k = sky.wind.z * (0.35 + sky.wind.w * smoothstep(0.35, 0.75, gust));
        let beat = sin(t * 1.7 + seed * 40.0 + P.y * 0.2) * 0.5 + 0.5;
        let push = sky.wind.xy * sway * k * (0.55 + beat * 0.6);
        let f = v.position * 23.0 + seed * 17.0;
        let flutter = vec3(sin(t * 3.1 + f.x), sin(t * 2.7 + f.y) * 0.6, cos(t * 3.3 + f.z)) * sway * (0.018 + 0.03 * k);
        P += (vec3(push.x, 0.0, push.y) * 0.8 + flutter) * size;
    }
    out.nrm = normalize(mesh_functions::mesh_normal_local_to_world(v.normal, v.instance_index));
    out.pos = P;
    out.own = v.position * size * TILE + seed * 7.3;
    var tint = vec3(1.0);
    let which = v.uv_b.x;
    let raw = select(tag & 0xffffu, tag >> 16u, which > 0.75);
    if (which > 0.25) {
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
    }
    out.rise = P.y - m[3].y;
    out.lamp = vec4(0.0);
    // La nuit, le verre s'éclaire : celui d'une maison habitée à son heure, celui d'une lampe quand on l'allume. Le laiton et
    // le chrome brillent aussi, mais ne sont pas bleutés ; une flaque l'est, mais elle est à plat par terre. Voir `lamps.rs`.
    if (sky.lamps.y > 0.0 && (coat == 0xffdfu || coat == 0xf7ffu) && i32(v.uv.y * 3.0 + 0.5) == 1) {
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
    out.sway_glow = v.uv;
    // La neige tient en altitude, jamais sur un volcan, et partout l'hiver.
    let winter = cover * select(select(1.0, 0.12, coat == 0xfffdu), 1.35, asleep);
    var high = smoothstep(2.4, 3.0, m[3].y);
    out.heat = 0.0;
    if (m[3].y > 2.4) {
        let ash = soil_at(m[3].xz).y;
        high *= 1.0 - min(ash, 1.0);
        // Ce qui entoure la lave rougeoie du côté du feu.
        let fire = m[3].xyz - P;
        out.heat = clamp(ash - 1.0, 0.0, 1.0) * clamp(dot(out.nrm, normalize(fire)) + 0.1, 0.0, 1.0) * smoothstep(1.0, -0.3, (P.y - m[3].y) / size * 1.6);
    }
    out.snow = clamp(v.uv_b.y * max(high, winter), 0.0, 1.0);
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
        c = in.col.rgb * (1.9 + 0.6 * sky.lamps.y);
    } else if (glow == 3) {
        // Une pierre qui luit de l'intérieur, plus claire sur ses arêtes.
        let V = normalize(view.world_position.xyz - in.pos);
        c += in.col.rgb * (0.4 + 0.9 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0));
    }
    if (sky.wash.a > 0.0) {
        // Une ébauche : le voile est plus dense sur les bords.
        let V = normalize(view.world_position.xyz - in.pos);
        let rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.0);
        c = mix(c, sky.wash.rgb * (0.35 + dot(c, vec3(0.4))), sky.wash.a * mix(0.55, 1.0, rim)) + sky.wash.rgb * rim * 0.25;
    }
    return vec4(hazed(c, in.pos), 1.0);
}
