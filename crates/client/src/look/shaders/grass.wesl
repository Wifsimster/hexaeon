struct Out {
    @builtin(position) clip: vec4<f32>,
    @location(0) pos: vec3<f32>,
    @location(1) col: vec3<f32>,
    @location(2) up: f32,
}

// position : le pied ; normal : travers, hauteur, numéro du brin ; uv.x : graine.
@vertex
fn vertex(@location(0) foot3: vec3<f32>, @location(1) blade: vec3<f32>, @location(2) uv: vec2<f32>) -> Out {
    var out: Out;
    let s = uv.x;
    let eye = distance(view.world_position.xyz, foot3);
    let shape = textureSampleLevel(shape_map, clamped, map_at(foot3.xz), 0.0);
    // Un lac gagne : elle descend avec la rive, et se noie. Au pied d'un barrage, on a creusé sous elle.
    let flow = flow_at(foot3.xz);
    let drowned = flow.lake > 0.0 || (flow.bed > 0.0 && foot3.y > shape.b + 0.06);
    let dry = select(1.0, smoothstep(0.02, 0.35, shape.r), drowned);
    // La lave la brûle, puis elle revient plus verte.
    let melt = lava_at(foot3.xz);
    let burnt = singed(melt);
    let green = renewed(melt);
    let near = dry * (1.0 - smoothstep(0.45, 0.8, burnt + (fract(s * 29.3) - 0.5) * 0.4)) * (1.0 - smoothstep(0.22, 0.55, trod_at(foot3.xz) + (fract(s * 17.3) - 0.5) * 0.2)) * (1.0 - smoothstep(uv.y * 0.72, uv.y, eye + fract(s * 91.7) * 6.0));
    let land = lands(shore_at(foot3.xz), soil_at(foot3.xz), 0.0);
    let soil = land.soil;
    let shore = land.shore;
    // Rase en montagne, haute au bord de mer ; au marais, un brin sur trois est un jonc.
    let rush = soil.x * step(0.62, fract(s * 43.1));
    let reach = (1.0 - 0.42 * soil.z) * (1.0 + 0.55 * shore) * (1.0 + 0.25 * soil.x + 1.5 * rush);
    // Rien ne dépasse de la brume.
    let snow = snow_at(foot3.xz);
    // Sous la neige, elle se couche : il n'en dépasse que des pointes, et les joncs.
    // Drue là où l'on soigne la terre, pelée là où on la salit.
    let care = care_at(foot3.xz, fract(s * 57.7) - 0.5);
    let tall = (1.0 + 0.3 * green) * (1.0 + 0.18 * care.x) * (1.0 - 0.72 * care.y) * (1.0 - (0.55 - 0.3 * rush) * snow) * sky.top.w * (0.5 + 0.8 * fract(s * 7.31)) * reach * near * smoothstep(0.02, 0.3, veil_at(foot3.xz).y);
    let a = s * 6.2831853 * 13.0 + blade.z * 2.1;
    let dir = vec2(cos(a), sin(a));
    let foot = foot3.xz + vec2(cos(a * 1.7), sin(a * 2.3)) * 0.06 * blade.z;
    let up = blade.y;
    let t = globals.time;
    let gust = noise0(foot * TILE * 0.09 - blown() * 0.05).r;
    let k = sky.wind.z * (0.3 + sky.wind.w * smoothstep(0.35, 0.75, gust));
    let bend = dir * mix(0.35 + 0.5 * snow, 0.12, rush) + sky.wind.xy * k * 1.5 + vec2(sin(t * 2.3 + s * 50.0), cos(t * 1.9 + s * 70.0)) * 0.08;
    var P = vec3(foot.x, select(foot3.y, min(foot3.y, shape.b), drowned) - 0.012, foot.y);
    let across = vec2(-dir.y, dir.x) * blade.x * 0.024 * near;
    P += vec3(across.x, 0.0, across.y);
    P += vec3(bend.x * up * up, up * (1.0 - 0.15 * dot(bend, bend)), bend.y * up * up) * tall;
    var base = turf(foot, soil, shore);
    base = mix(base, base * vec3(0.72, 0.78, 0.62), smoothstep(0.1, 0.9, shape.a) * 0.8);
    base = mix(base, meadow(foot) * vec3(0.78, 1.08, 0.66), care.x * 0.55);
    base = mix(base, vec3(0.105, 0.088, 0.05), care.y * 0.85);
    base = mix(mix(base, fresh(foot), green), vec3(0.15, 0.09, 0.04), smoothstep(0.05, 0.5, burnt));
    let fell = ash_at(foot);
    base = mix(base, vec3(0.1, 0.096, 0.092), fell * 0.6);
    var tip = base * 1.42 + vec3(0.012, 0.016, 0.0);
    tip = mix(tip, sky.grass_c.rgb * mix(vec3(1.35), vec3(0.5, 0.55, 0.45), soil.x), step(0.8, fract(s * 31.7)) * 0.7 * (1.0 - 0.8 * soil.w));
    tip = mix(mix(tip, vec3(0.16, 0.13, 0.07), care.y * 0.85), vec3(0.2, 0.11, 0.04), smoothstep(0.05, 0.5, burnt));
    // Quelques brins fleurissent.
    let petal = mix(vec3(0.62, 0.6, 0.52), mix(vec3(0.72, 0.42, 0.04), vec3(0.4, 0.13, 0.42), step(0.6, fract(s * 23.9))), step(0.45, fract(s * 11.3)));
    tip = mix(tip, petal, max(care.x, green) * step(0.93 - 0.05 * green, fract(s * 67.1)) * (1.0 - rush));
    // Un jonc finit en épi brun.
    tip = mix(tip, vec3(0.13, 0.075, 0.035), rush * step(0.5, fract(s * 71.9)));
    out.col = mix(mix(base * 0.96, tip, up), vec3(0.62, 0.68, 0.77), snow * (1.0 - 0.8 * fell) * mix(0.95, 0.72 - 0.4 * rush, up));
    out.pos = P;
    out.up = up;
    out.clip = position_world_to_clip(P);
    return out;
}

@fragment
fn fragment(in: Out) -> @location(0) vec4<f32> {
    let up = vec3(0.0, 1.0, 0.0);
    let c = lit(in.col, up, in.pos, mix(0.86, 1.0, in.up), 0.25, in.clip.xy) + in.col * lamp_at(in.pos, up, 0.0);
    return vec4(hazed(c, in.pos), 1.0);
}
